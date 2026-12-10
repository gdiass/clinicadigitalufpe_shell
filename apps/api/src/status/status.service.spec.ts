import { describe, expect, it, vi } from 'vitest';
import type { AuthConfig } from '../config/auth.config';
import { STATUS_COMPONENTS } from './status.catalog';
import type { ComponentCheck } from './status.checker';
import { StatusService } from './status.service';

const config = { nodeEnv: 'test', keycloakInternalUrl: 'http://kc/auth', realm: 'clinicadigital' } as AuthConfig;

function createPrisma({ daily = [], incidents = [] }: { daily?: any[]; incidents?: any[] } = {}) {
  let nextId = 0;
  return {
    $transaction: vi.fn(async (operations: Promise<unknown>[]) => Promise.all(operations)),
    statusDaily: {
      upsert: vi.fn(async () => ({})),
      findMany: vi.fn(async () => daily),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
    statusIncident: {
      create: vi.fn(async () => ({ id: `incident-${++nextId}` })),
      update: vi.fn(async () => ({})),
      findMany: vi.fn(async ({ where }: any) =>
        incidents.filter((incident) => (where.endedAt === null ? incident.endedAt === null : incident.endedAt !== null)),
      ),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
  } as any;
}

function checks(overrides: Partial<Record<string, ComponentCheck['parts']>>): ComponentCheck[] {
  return STATUS_COMPONENTS.map(({ id, parts }) => ({
    id,
    parts: overrides[id] ?? parts.map((part) => ({ part, status: 'unknown' as const, latencyMs: null })),
  }));
}

describe('StatusService', () => {
  it('counts checked parts, opens an incident on failure and closes it on recovery', async () => {
    const prisma = createPrisma();
    const service = new StatusService(prisma, config);
    const now = new Date('2026-12-10T14:00:00Z');

    await service.record(
      checks({
        bpa: [
          { part: 'frontend', status: 'up', latencyMs: 3 },
          { part: 'backend', status: 'down', latencyMs: 5000 },
          { part: 'database', status: 'unknown', latencyMs: null },
        ],
      }),
      now,
    );

    expect(prisma.statusDaily.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.statusDaily.upsert.mock.calls[1][0]).toEqual({
      where: { componentId_part_day: { componentId: 'bpa', part: 'backend', day: new Date('2026-12-10T00:00:00Z') } },
      create: { componentId: 'bpa', part: 'backend', day: new Date('2026-12-10T00:00:00Z'), okCount: 0, totalCount: 1 },
      update: { okCount: { increment: 0 }, totalCount: { increment: 1 } },
    });
    expect(prisma.statusIncident.create).toHaveBeenCalledWith({
      data: { componentId: 'bpa', part: 'backend', startedAt: now },
    });
    expect(prisma.statusDaily.deleteMany).toHaveBeenCalledWith({ where: { day: { lt: new Date('2026-09-12T00:00:00Z') } } });

    const later = new Date('2026-12-10T14:01:00Z');
    await service.record(checks({ bpa: [{ part: 'backend', status: 'up', latencyMs: 4 }] }), later);

    expect(prisma.statusIncident.update).toHaveBeenCalledWith({ where: { id: 'incident-1' }, data: { endedAt: later } });
    expect(prisma.statusDaily.deleteMany).toHaveBeenCalledTimes(1);
  });

  it('builds the public response from the latest check and the stored history', async () => {
    const prisma = createPrisma({
      daily: [{ componentId: 'keycloak', part: 'service', day: new Date('2026-12-10T00:00:00Z'), okCount: 59, totalCount: 60 }],
      incidents: [
        { componentId: 'keycloak', part: 'service', startedAt: new Date('2026-12-10T13:00:00Z'), endedAt: new Date('2026-12-10T13:38:00Z') },
        { componentId: 'bpa', part: 'database', startedAt: new Date('2026-12-10T13:50:00Z'), endedAt: null },
      ],
    });
    const service = new StatusService(prisma, config);
    const now = new Date('2026-12-10T14:00:00Z');
    await service.record(checks({ keycloak: [{ part: 'service', status: 'up', latencyMs: 8 }] }), now);

    const status = await service.getStatus(now);

    expect(status.checkedAt).toBe('2026-12-10T14:00:00.000Z');
    expect(status.overall).toBe('operational');
    expect(status.components.map((component) => component.id)).toEqual(STATUS_COMPONENTS.map(({ id }) => id));
    expect(status.components[0]).toMatchObject({
      id: 'keycloak',
      name: 'Autenticação (Keycloak)',
      status: 'operational',
      uptime: 98.33,
      parts: [{ part: 'service', status: 'up', latencyMs: 8 }],
    });
    expect(status.components[0].days[89]).toEqual({ date: '2026-12-10', uptime: 98.33, downMinutes: 1 });
    expect(status.components[1].uptime).toBeNull();
    expect(status.incidents).toEqual([
      {
        componentId: 'bpa',
        componentName: 'Produção e BPA',
        part: 'database',
        startedAt: '2026-12-10T13:50:00.000Z',
        endedAt: null,
        durationMinutes: 10,
      },
      {
        componentId: 'keycloak',
        componentName: 'Autenticação (Keycloak)',
        part: 'service',
        startedAt: '2026-12-10T13:00:00.000Z',
        endedAt: '2026-12-10T13:38:00.000Z',
        durationMinutes: 38,
      },
    ]);
  });

  it('reports everything unknown before the first check', async () => {
    const status = await new StatusService(createPrisma(), config).getStatus(new Date('2026-12-10T14:00:00Z'));

    expect(status.checkedAt).toBeNull();
    expect(status.overall).toBe('unknown');
  });
});
