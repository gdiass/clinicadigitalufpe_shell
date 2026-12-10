import { TARGET_IDS, type ComponentId, type ComponentStatus, type PartStatus } from './status.catalog';

export const WINDOW_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
const SEVERITY: Record<ComponentStatus, number> = { unknown: -1, operational: 0, degraded: 1, down: 2 };

export interface DailyRow {
  day: string;
  part: string;
  okCount: number;
  totalCount: number;
}

export interface DayStatus {
  date: string;
  uptime: number | null;
  downMinutes: number;
}

export interface PartResult {
  componentId: string;
  part: string;
  status: PartStatus;
}

export type IncidentKey = Pick<PartResult, 'componentId' | 'part'>;

export type StatusTargets = Partial<Record<ComponentId, { web?: string; api?: string }>>;

export function componentStatus(parts: PartStatus[]): ComponentStatus {
  const checked = parts.filter((status) => status !== 'unknown');
  if (checked.length === 0) return 'unknown';
  if (checked.every((status) => status === 'up')) return 'operational';
  if (checked.every((status) => status === 'down')) return 'down';
  return 'degraded';
}

export function overallStatus(statuses: ComponentStatus[]): ComponentStatus {
  return statuses.reduce<ComponentStatus>((worst, status) => (SEVERITY[status] > SEVERITY[worst] ? status : worst), 'unknown');
}

/** Dia do calendário de Recife (UTC-3, sem horário de verão), em YYYY-MM-DD. */
export function dayKey(date: Date): string {
  return date.toLocaleDateString('en-CA', { timeZone: 'America/Recife' });
}

export function shiftDay(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function percent(ok: number, total: number): number | null {
  return total === 0 ? null : Math.round((ok / total) * 10_000) / 100;
}

export function componentUptime(rows: DailyRow[]): number | null {
  return percent(
    rows.reduce((sum, row) => sum + row.okCount, 0),
    rows.reduce((sum, row) => sum + row.totalCount, 0),
  );
}

/** Série de 90 dias, do mais antigo para hoje. Tempo fora = falhas da pior parte (1 checagem = 1 min). */
export function buildDays(rows: DailyRow[], today: string): DayStatus[] {
  return Array.from({ length: WINDOW_DAYS }, (_, index) => {
    const date = shiftDay(today, index - WINDOW_DAYS + 1);
    const dayRows = rows.filter((row) => row.day === date);
    return {
      date,
      uptime: componentUptime(dayRows),
      downMinutes: Math.max(0, ...dayRows.map((row) => row.totalCount - row.okCount)),
    };
  });
}

export function incidentKey({ componentId, part }: IncidentKey): string {
  return `${componentId}:${part}`;
}

/** Abre incidente na primeira falha de uma parte e fecha quando ela volta; unknown não mexe. */
export function incidentTransitions(
  open: ReadonlySet<string>,
  results: PartResult[],
): { opened: IncidentKey[]; closed: IncidentKey[] } {
  const opened: IncidentKey[] = [];
  const closed: IncidentKey[] = [];
  for (const { componentId, part, status } of results) {
    const isOpen = open.has(incidentKey({ componentId, part }));
    if (status === 'down' && !isOpen) opened.push({ componentId, part });
    if (status === 'up' && isOpen) closed.push({ componentId, part });
  }
  return { opened, closed };
}

function cleanUrl(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim().replace(/\/+$/, '') : undefined;
}

/** Lê STATUS_TARGETS. Valor inválido vira {} com aviso, sem derrubar a API. */
export function parseStatusTargets(raw: string | undefined, warn: (message: string) => void): StatusTargets {
  if (!raw?.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    warn('STATUS_TARGETS não é JSON válido; ignorando.');
    return {};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    warn('STATUS_TARGETS deve ser um objeto { "<id>": { "web": "...", "api": "..." } }; ignorando.');
    return {};
  }

  const targets: StatusTargets = {};
  for (const [id, value] of Object.entries(parsed)) {
    if (!TARGET_IDS.includes(id as ComponentId) || !value || typeof value !== 'object') {
      warn(`STATUS_TARGETS: entrada "${id}" ignorada.`);
      continue;
    }
    const { web, api } = value as Record<string, unknown>;
    const target = { web: cleanUrl(web), api: cleanUrl(api) };
    if ((web !== undefined && !target.web) || (api !== undefined && !target.api)) {
      warn(`STATUS_TARGETS: URL inválida em "${id}" ignorada.`);
    }
    targets[id as ComponentId] = Object.fromEntries(Object.entries(target).filter(([, url]) => url));
  }
  return targets;
}
