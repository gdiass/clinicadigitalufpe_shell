import { useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, CheckCircle2, CircleHelp, XCircle } from 'lucide-react';
import { clsx } from 'clsx';
import { BrandAssetSlot } from '../components/brand/brand-asset-slot';
import { Badge, type BadgeProps } from '../components/ui/badge';
import { ErrorState, LoadingState } from '../components/ui/state-feedback';
import { ThemeToggle } from '../components/ui/theme-toggle';
import {
  PART_LABELS,
  componentStatusLabel,
  dayBarTone,
  dayTooltip,
  formatUptime,
  incidentResolution,
  overallBannerText,
  type ComponentStatus,
  type DayBarTone,
  type PartStatus,
  type StatusComponent,
  type StatusIncident,
  type StatusReport,
} from './status-model';

const REFRESH_MS = 60_000;

async function fetchStatus(): Promise<StatusReport> {
  const response = await fetch('/api/v1/status', { headers: { Accept: 'application/json' } });
  if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status });
  return response.json();
}

const BAR_TONE: Record<DayBarTone, string> = {
  empty: 'bg-surface-strong',
  ok: 'bg-success',
  warn: 'bg-warning',
  bad: 'bg-danger',
};

const BADGE_VARIANT: Record<ComponentStatus, BadgeProps['variant']> = {
  operational: 'success',
  degraded: 'warning',
  down: 'destructive',
  unknown: 'secondary',
};

const BANNER: Record<ComponentStatus, { icon: typeof CheckCircle2; className: string }> = {
  operational: { icon: CheckCircle2, className: 'bg-success-subtle text-success-text border-success-line' },
  degraded: { icon: AlertTriangle, className: 'bg-warning-subtle text-warning-text border-warning-line' },
  down: { icon: XCircle, className: 'bg-danger-subtle text-danger-text border-danger-line' },
  unknown: { icon: CircleHelp, className: 'bg-surface-muted text-body border-line' },
};

const PART_DOT: Record<PartStatus, string> = {
  up: 'bg-success',
  down: 'bg-danger',
  unknown: 'bg-line-strong',
};

const PART_TEXT: Record<PartStatus, string> = {
  up: 'no ar',
  down: 'fora do ar',
  unknown: 'sem dados',
};

const timeFormat = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dateTimeFormat = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export function StatusPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['public-status'],
    queryFn: fetchStatus,
    refetchInterval: REFRESH_MS,
  });

  return (
    <div className="min-h-screen bg-surface-muted/70 font-sans antialiased">
      <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:py-10">
        <header className="flex items-center justify-between gap-3 mb-6">
          <Link to="/" className="flex items-center gap-2 rounded-md text-heading min-w-0">
            <BrandAssetSlot variant="header" className="hidden sm:inline-flex" />
            <BrandAssetSlot variant="compact" className="sm:hidden" />
            <span className="text-lg font-bold tracking-tight">Status</span>
          </Link>
          <ThemeToggle />
        </header>

        <main className="space-y-6">
          <h1 className="sr-only">Status do sistema</h1>
          {isLoading && <LoadingState message="Verificando os sistemas..." />}
          {isError && (
            <ErrorState
              title="Não foi possível carregar o status"
              message="Tente novamente em instantes."
              onRetry={() => refetch()}
            />
          )}
          {data && <StatusReportView report={data} />}
        </main>

        <footer className="mt-8 text-center text-xs text-muted">
          <Link to="/" className="inline-flex items-center gap-1 hover:text-brand-text underline-offset-2 hover:underline">
            <ArrowLeft className="h-3 w-3" aria-hidden="true" />
            Voltar ao portal
          </Link>
        </footer>
      </div>
    </div>
  );
}

function StatusReportView({ report }: { report: StatusReport }) {
  const banner = BANNER[report.overall];
  const BannerIcon = banner.icon;

  return (
    <>
      <section className="rounded-xl border border-line bg-surface shadow-sm overflow-hidden">
        <div
          className={clsx('flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-6', banner.className)}
          aria-live="polite"
        >
          <p className="flex items-center gap-2 font-semibold">
            <BannerIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
            {overallBannerText(report.overall)}
          </p>
          <time dateTime={report.checkedAt} className="text-xs opacity-90">
            {`Verificado às ${timeFormat.format(new Date(report.checkedAt))}`}
          </time>
        </div>

        <ul className="divide-y divide-line">
          {report.components.map((component) => (
            <li key={component.id}>
              <ComponentRow component={component} />
            </li>
          ))}
        </ul>
      </section>

      <IncidentList incidents={report.incidents} />
    </>
  );
}

function ComponentRow({ component }: { component: StatusComponent }) {
  const headingId = `status-${component.id}`;

  return (
    <section aria-labelledby={headingId} className="px-4 py-4 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <h2 id={headingId} className="font-semibold text-heading truncate">
            {component.name}
          </h2>
          <Badge variant={BADGE_VARIANT[component.status]}>{componentStatusLabel(component.status)}</Badge>
        </div>
        <span className="text-xs text-muted">{formatUptime(component.uptime)}</span>
      </div>

      <DayBars component={component} />

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-body" aria-label="Partes">
        {component.parts.map((part) => (
          <li
            key={part.part}
            className="flex items-center gap-1.5"
            title={part.latencyMs !== null ? `${part.latencyMs} ms` : undefined}
          >
            <span className={clsx('h-2 w-2 rounded-full', PART_DOT[part.status])} aria-hidden="true" />
            <span>{PART_LABELS[part.part]}</span>
            <span className="text-muted">({PART_TEXT[part.status]})</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Faixa de 90 dias. Um único ponto de tabulação (roving tabindex): as setas,
 * Home e End movem o foco entre os dias e o tooltip acompanha foco e mouse.
 */
function DayBars({ component }: { component: StatusComponent }) {
  const { days } = component;
  const [focusIndex, setFocusIndex] = useState(days.length - 1);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const tooltipId = `status-tooltip-${component.id}`;

  const moveFocus = (index: number) => {
    const next = Math.max(0, Math.min(days.length - 1, index));
    setFocusIndex(next);
    barRefs.current[next]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const moves: Record<string, number> = {
      ArrowLeft: focusIndex - 1,
      ArrowRight: focusIndex + 1,
      Home: 0,
      End: days.length - 1,
    };
    if (event.key in moves) {
      event.preventDefault();
      moveFocus(moves[event.key]);
    }
  };

  const active = activeIndex !== null ? days[activeIndex] : null;
  const anchor = activeIndex !== null ? ((activeIndex + 0.5) / days.length) * 100 : 0;
  const shift = anchor < 15 ? '0%' : anchor > 85 ? '-100%' : '-50%';

  return (
    <div className="relative">
      <div
        role="group"
        aria-label={`Disponibilidade diária de ${component.name} nos últimos 90 dias. Use as setas para navegar.`}
        className="flex h-8 items-stretch gap-px sm:gap-0.5"
        onKeyDown={onKeyDown}
        onMouseLeave={() => setActiveIndex(null)}
      >
        {days.map((day, index) => (
          <span
            key={day.date}
            ref={(element) => {
              barRefs.current[index] = element;
            }}
            role="img"
            aria-label={dayTooltip(day)}
            aria-describedby={activeIndex === index ? tooltipId : undefined}
            tabIndex={index === focusIndex ? 0 : -1}
            className={clsx(
              'min-w-0 flex-1 rounded-[1px] sm:rounded-sm transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-1',
              BAR_TONE[dayBarTone(day.uptime)],
            )}
            onMouseEnter={() => setActiveIndex(index)}
            onFocus={() => {
              setFocusIndex(index);
              setActiveIndex(index);
            }}
            onBlur={() => setActiveIndex(null)}
          />
        ))}
      </div>

      {active && (
        <div
          id={tooltipId}
          role="tooltip"
          className="pointer-events-none absolute bottom-full z-10 mb-2 whitespace-nowrap rounded-md bg-brand-dark px-2.5 py-1.5 text-xs font-medium text-white shadow-lg"
          style={{ left: `${anchor}%`, transform: `translateX(${shift})` }}
        >
          {dayTooltip(active)}
        </div>
      )}

      <div className="mt-1.5 flex justify-between text-[11px] text-muted" aria-hidden="true">
        <span>90 dias atrás</span>
        <span>Hoje</span>
      </div>
    </div>
  );
}

function IncidentList({ incidents }: { incidents: StatusIncident[] }) {
  return (
    <section aria-labelledby="status-incidents" className="rounded-xl border border-line bg-surface shadow-sm">
      <h2 id="status-incidents" className="border-b border-line px-4 py-3 font-semibold text-heading sm:px-6">
        Incidentes recentes
      </h2>
      {incidents.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted sm:px-6">Nenhum incidente nos últimos 90 dias.</p>
      ) : (
        <ul className="divide-y divide-line">
          {incidents.map((incident) => {
            const open = incident.endedAt === null;
            return (
              <li
                key={`${incident.componentId}-${incident.part}-${incident.startedAt}`}
                className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-heading">
                    {incident.componentName}: {PART_LABELS[incident.part]} fora do ar
                  </p>
                  <time dateTime={incident.startedAt} className="text-xs text-muted">
                    {dateTimeFormat.format(new Date(incident.startedAt))}
                  </time>
                </div>
                <span
                  className={clsx(
                    'inline-flex items-center gap-1 text-xs font-medium shrink-0',
                    open ? 'text-danger-text' : 'text-success-text',
                  )}
                >
                  {open ? (
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {incidentResolution(incident)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
