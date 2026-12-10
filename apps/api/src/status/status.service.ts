import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AUTH_CONFIG, type AuthConfig } from '../config/auth.config';
import { PrismaService } from '../prisma/prisma.service';
import { STATUS_COMPONENTS } from './status.catalog';
import { checkAll, type ComponentCheck } from './status.checker';
import type { StatusIncidentDto, StatusResponseDto } from './status.dto';
import {
  WINDOW_DAYS,
  buildDays,
  componentStatus,
  componentUptime,
  dayKey,
  incidentKey,
  incidentTransitions,
  overallStatus,
  parseStatusTargets,
  shiftDay,
  type DailyRow,
  type StatusTargets,
} from './status.logic';

const CHECK_INTERVAL_MS = 60_000;
const INCIDENT_LIMIT = 20;
const MINUTE_MS = 60_000;

const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
const NAMES = new Map<string, string>(STATUS_COMPONENTS.map(({ id, name }) => [id, name]));

/** Checa os componentes a cada minuto e guarda o histórico. Estado atual em memória (uma réplica só). */
@Injectable()
export class StatusService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(StatusService.name);
  private readonly targets: StatusTargets;
  private timer?: NodeJS.Timeout;
  private running = false;
  private checkedAt: Date | null = null;
  private latest: ComponentCheck[] = STATUS_COMPONENTS.map(({ id, parts }) => ({
    id,
    parts: parts.map((part) => ({ part, status: 'unknown', latencyMs: null })),
  }));
  private openIncidents?: Map<string, string>;
  private lastPurgeDay?: string;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {
    this.targets = parseStatusTargets(process.env.STATUS_TARGETS, (message) => this.logger.warn(message));
  }

  onModuleInit(): void {
    if (this.config.nodeEnv === 'test') return;
    this.timer = setInterval(() => void this.check(), CHECK_INTERVAL_MS);
    this.timer.unref();
    void this.check();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async check(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const checks = await checkAll({
        targets: this.targets,
        keycloakUrl: `${this.config.keycloakInternalUrl}/realms/${encodeURIComponent(this.config.realm)}/.well-known/openid-configuration`,
        pingDatabase: () => this.prisma.$queryRawUnsafe('SELECT 1'),
        fetchFn: fetch,
      });
      await this.record(checks, new Date());
    } catch (error) {
      this.logger.warn(`Falha ao registrar checagem de status: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  /** Atualiza o estado em memória e persiste contagens, incidentes e limpeza diária. */
  async record(checks: ComponentCheck[], now: Date): Promise<void> {
    this.latest = checks;
    this.checkedAt = now;

    const today = dayKey(now);
    const day = asDate(today);
    const results = checks.flatMap(({ id, parts }) => parts.map(({ part, status }) => ({ componentId: id, part, status })));

    await this.prisma.$transaction(
      results
        .filter(({ status }) => status !== 'unknown')
        .map(({ componentId, part, status }) => {
          const ok = status === 'up' ? 1 : 0;
          return this.prisma.statusDaily.upsert({
            where: { componentId_part_day: { componentId, part, day } },
            create: { componentId, part, day, okCount: ok, totalCount: 1 },
            update: { okCount: { increment: ok }, totalCount: { increment: 1 } },
          });
        }),
    );

    const open = await this.loadOpenIncidents();
    const { opened, closed } = incidentTransitions(new Set(open.keys()), results);
    for (const incident of opened) {
      const { id } = await this.prisma.statusIncident.create({ data: { ...incident, startedAt: now } });
      open.set(incidentKey(incident), id);
    }
    for (const incident of closed) {
      const key = incidentKey(incident);
      await this.prisma.statusIncident.update({ where: { id: open.get(key)! }, data: { endedAt: now } });
      open.delete(key);
    }

    if (this.lastPurgeDay !== today) {
      const cutoff = asDate(shiftDay(today, 1 - WINDOW_DAYS));
      await this.prisma.statusDaily.deleteMany({ where: { day: { lt: cutoff } } });
      await this.prisma.statusIncident.deleteMany({ where: { endedAt: { lt: cutoff } } });
      this.lastPurgeDay = today;
    }
  }

  private async loadOpenIncidents(): Promise<Map<string, string>> {
    if (!this.openIncidents) {
      const rows = await this.prisma.statusIncident.findMany({ where: { endedAt: null } });
      this.openIncidents = new Map(rows.map((row) => [incidentKey(row), row.id]));
    }
    return this.openIncidents;
  }

  async getStatus(now = new Date()): Promise<StatusResponseDto> {
    const today = dayKey(now);
    const [daily, open, closed] = await Promise.all([
      this.prisma.statusDaily.findMany({ where: { day: { gte: asDate(shiftDay(today, 1 - WINDOW_DAYS)) } } }),
      this.prisma.statusIncident.findMany({ where: { endedAt: null }, orderBy: { startedAt: 'desc' }, take: INCIDENT_LIMIT }),
      this.prisma.statusIncident.findMany({
        where: { endedAt: { not: null } },
        orderBy: { startedAt: 'desc' },
        take: INCIDENT_LIMIT,
      }),
    ]);

    const components = this.latest.map(({ id, parts }) => {
      const rows: DailyRow[] = daily
        .filter((row) => row.componentId === id)
        .map((row) => ({ ...row, day: row.day.toISOString().slice(0, 10) }));
      return {
        id,
        name: NAMES.get(id)!,
        status: componentStatus(parts.map(({ status }) => status)),
        uptime: componentUptime(rows),
        parts,
        days: buildDays(rows, today),
      };
    });

    const incidents: StatusIncidentDto[] = [...open, ...closed].slice(0, INCIDENT_LIMIT).map((incident) => ({
      componentId: incident.componentId,
      componentName: NAMES.get(incident.componentId) ?? incident.componentId,
      part: incident.part,
      startedAt: incident.startedAt.toISOString(),
      endedAt: incident.endedAt?.toISOString() ?? null,
      durationMinutes: Math.round(((incident.endedAt ?? now).getTime() - incident.startedAt.getTime()) / MINUTE_MS),
    }));

    return {
      checkedAt: this.checkedAt?.toISOString() ?? null,
      overall: overallStatus(components.map(({ status }) => status)),
      components,
      incidents,
    };
  }
}
