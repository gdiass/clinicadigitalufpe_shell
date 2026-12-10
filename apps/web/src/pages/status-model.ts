/** Contrato de `GET /api/v1/status` (público). */
export type ComponentStatus = 'operational' | 'degraded' | 'down' | 'unknown';
export type PartStatus = 'up' | 'down' | 'unknown';
export type PartName = 'frontend' | 'backend' | 'database' | 'service';

export interface StatusPart {
  part: PartName;
  status: PartStatus;
  latencyMs: number | null;
}

export interface StatusDay {
  date: string;
  uptime: number | null;
  downMinutes: number;
}

export interface StatusComponent {
  id: string;
  name: string;
  status: ComponentStatus;
  uptime: number | null;
  parts: StatusPart[];
  days: StatusDay[];
}

export interface StatusIncident {
  componentId: string;
  componentName: string;
  part: PartName;
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number;
}

export interface StatusReport {
  checkedAt: string;
  overall: ComponentStatus;
  components: StatusComponent[];
  incidents: StatusIncident[];
}

export type DayBarTone = 'empty' | 'ok' | 'warn' | 'bad';

export const PART_LABELS: Record<PartName, string> = {
  frontend: 'Frontend',
  backend: 'Backend',
  database: 'Banco de dados',
  service: 'Serviço',
};

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function dayBarTone(uptime: number | null): DayBarTone {
  if (uptime === null) return 'empty';
  if (uptime >= 100) return 'ok';
  if (uptime >= 95) return 'warn';
  return 'bad';
}

export function formatDuration(minutes: number): string {
  if (minutes < 1) return 'menos de 1 min';
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export function incidentResolution(incident: Pick<StatusIncident, 'endedAt' | 'durationMinutes'>): string {
  return incident.endedAt === null
    ? 'Em andamento'
    : `Resolvido em ${formatDuration(incident.durationMinutes)}`;
}

export function overallBannerText(overall: ComponentStatus): string {
  return {
    operational: 'Todos os sistemas funcionando',
    degraded: 'Alguns sistemas instáveis',
    down: 'Sistemas fora do ar',
    unknown: 'Sem dados de monitoramento',
  }[overall];
}

export function componentStatusLabel(status: ComponentStatus): string {
  return {
    operational: 'Normal',
    degraded: 'Instável',
    down: 'Fora do ar',
    unknown: 'Sem dados',
  }[status];
}

const percent = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

export function formatUptime(uptime: number | null): string {
  return uptime === null ? 'Sem dados' : `${percent.format(uptime)}% disponível`;
}

/** Data `YYYY-MM-DD` como "4 nov", sem passar por fuso horário. */
export function formatDay(date: string): string {
  const [, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]}`;
}

export function dayTooltip(day: StatusDay): string {
  const detail =
    day.uptime === null
      ? 'Sem dados'
      : day.downMinutes > 0
        ? `Fora do ar por ${formatDuration(day.downMinutes)}`
        : 'Sem falhas';
  return `${formatDay(day.date)} · ${detail}`;
}
