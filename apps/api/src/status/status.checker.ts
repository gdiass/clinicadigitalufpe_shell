import { STATUS_COMPONENTS, type ComponentId, type PartName, type PartStatus } from './status.catalog';
import type { StatusTargets } from './status.logic';

const TIMEOUT_MS = 5_000;

export interface PartCheck {
  part: PartName;
  status: PartStatus;
  latencyMs: number | null;
}

export interface ComponentCheck {
  id: ComponentId;
  parts: PartCheck[];
}

export interface CheckDeps {
  targets: StatusTargets;
  keycloakUrl: string;
  pingDatabase: () => Promise<unknown>;
  fetchFn: typeof fetch;
}

const unknown = (part: PartName): PartCheck => ({ part, status: 'unknown', latencyMs: null });

async function timed(part: PartName, probe: () => Promise<boolean>): Promise<PartCheck> {
  const started = performance.now();
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), TIMEOUT_MS);
  });
  const up = await Promise.race([probe().catch(() => false), timeout]);
  clearTimeout(timer);
  return { part, status: up ? 'up' : 'down', latencyMs: Math.round(performance.now() - started) };
}

function httpCheck(fetchFn: typeof fetch, part: PartName, url: string): Promise<PartCheck> {
  return timed(part, async () => {
    const response = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'manual' });
    await response.body?.cancel();
    return response.status === 200;
  });
}

async function checkModule(fetchFn: typeof fetch, target: StatusTargets[ComponentId]): Promise<PartCheck[]> {
  const [frontend, backend] = await Promise.all([
    target?.web ? httpCheck(fetchFn, 'frontend', `${target.web}/remoteEntry.js`) : unknown('frontend'),
    target?.api ? httpCheck(fetchFn, 'backend', `${target.api}/health/live`) : unknown('backend'),
  ]);
  const database =
    backend.status === 'up' && target?.api
      ? await httpCheck(fetchFn, 'database', `${target.api}/health/ready`)
      : unknown('database');
  return [frontend, backend, database];
}

async function checkPortal({ targets, pingDatabase, fetchFn }: CheckDeps): Promise<PartCheck[]> {
  const web = targets.portal?.web;
  return Promise.all([
    web ? httpCheck(fetchFn, 'frontend', `${web}/`) : unknown('frontend'),
    { part: 'backend', status: 'up', latencyMs: 0 } satisfies PartCheck,
    timed('database', async () => {
      await pingDatabase();
      return true;
    }),
  ]);
}

/** Checa todos os componentes em paralelo, na ordem do catálogo. */
export function checkAll(deps: CheckDeps): Promise<ComponentCheck[]> {
  return Promise.all(
    STATUS_COMPONENTS.map(async ({ id }) => {
      if (id === 'keycloak') return { id, parts: [await httpCheck(deps.fetchFn, 'service', deps.keycloakUrl)] };
      if (id === 'portal') return { id, parts: await checkPortal(deps) };
      return { id, parts: await checkModule(deps.fetchFn, deps.targets[id]) };
    }),
  );
}
