import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../context/theme-context';
import { StatusPage } from './status-page';
import type { StatusDay, StatusReport } from './status-model';

function days(overrides: Record<number, Partial<StatusDay>> = {}): StatusDay[] {
  return Array.from({ length: 90 }, (_, index) => {
    const date = new Date(Date.UTC(2026, 8, 12 + index)).toISOString().slice(0, 10);
    return { date, uptime: 100, downMinutes: 0, ...overrides[index] };
  });
}

const report: StatusReport = {
  checkedAt: '2026-12-10T14:32:00.000Z',
  overall: 'degraded',
  components: [
    {
      id: 'keycloak',
      name: 'Autenticação (Keycloak)',
      status: 'operational',
      uptime: 100,
      parts: [{ part: 'service', status: 'up', latencyMs: 20 }],
      days: days(),
    },
    {
      id: 'supplies',
      name: 'Estoque e insumos',
      status: 'degraded',
      uptime: 99.98,
      parts: [
        { part: 'frontend', status: 'up', latencyMs: 12 },
        { part: 'backend', status: 'down', latencyMs: null },
        { part: 'database', status: 'unknown', latencyMs: null },
      ],
      days: days({ 53: { uptime: 97.36, downMinutes: 38 } }),
    },
  ],
  incidents: [
    {
      componentId: 'supplies',
      componentName: 'Estoque e insumos',
      part: 'backend',
      startedAt: '2026-12-10T14:20:00.000Z',
      endedAt: null,
      durationMinutes: 12,
    },
    {
      componentId: 'supplies',
      componentName: 'Estoque e insumos',
      part: 'frontend',
      startedAt: '2026-11-04T10:00:00.000Z',
      endedAt: '2026-11-04T10:38:00.000Z',
      durationMinutes: 38,
    },
  ],
};

function renderStatusPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <MemoryRouter initialEntries={['/status']}>
          <StatusPage />
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('StatusPage', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(report), { status: 200 })),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('busca o status público e mostra o estado geral', async () => {
    renderStatusPage();

    expect(await screen.findByText('Alguns sistemas instáveis')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith('/api/v1/status', expect.anything());
    expect(screen.getByText(/Verificado às \d{2}:\d{2}/)).toBeInTheDocument();
  });

  it('mostra cada componente com selo, uptime e partes', async () => {
    renderStatusPage();

    const supplies = await screen.findByRole('region', { name: 'Estoque e insumos' });
    expect(within(supplies).getByText('Instável')).toBeInTheDocument();
    expect(within(supplies).getByText('99,98% disponível')).toBeInTheDocument();
    expect(within(supplies).getByText('Frontend')).toBeInTheDocument();
    expect(within(supplies).getByText('Backend')).toBeInTheDocument();
    expect(within(supplies).getByText('Banco de dados')).toBeInTheDocument();
    expect(within(supplies).getAllByRole('img', { name: /^\d+ \w+ · / })).toHaveLength(90);

    const keycloak = screen.getByRole('region', { name: 'Autenticação (Keycloak)' });
    expect(within(keycloak).getByText('Normal')).toBeInTheDocument();
    expect(within(keycloak).getByText('Serviço')).toBeInTheDocument();
  });

  it('mostra o tooltip do dia ao focar a barra pelo teclado', async () => {
    renderStatusPage();

    const supplies = await screen.findByRole('region', { name: 'Estoque e insumos' });
    const bar = within(supplies).getByRole('img', { name: '4 nov · Fora do ar por 38 min' });
    fireEvent.focus(bar);

    expect(within(supplies).getByRole('tooltip')).toHaveTextContent('4 nov · Fora do ar por 38 min');
  });

  it('lista incidentes abertos e resolvidos', async () => {
    renderStatusPage();

    const incidents = await screen.findByRole('region', { name: 'Incidentes recentes' });
    expect(within(incidents).getByText('Estoque e insumos: Backend fora do ar')).toBeInTheDocument();
    expect(within(incidents).getByText('Em andamento')).toBeInTheDocument();
    expect(within(incidents).getByText('Resolvido em 38 min')).toBeInTheDocument();
  });
});
