import { describe, expect, it, vi } from 'vitest';
import { checkAll } from './status.checker';

function fakeFetch(statuses: Record<string, number>) {
  return vi.fn(async (url: string) => {
    if (!(url in statuses)) throw new Error('ECONNREFUSED');
    return new Response(null, { status: statuses[url] });
  }) as unknown as typeof fetch;
}

const keycloakUrl = 'http://kc/realms/r/.well-known/openid-configuration';

function partsOf(result: Awaited<ReturnType<typeof checkAll>>, id: string) {
  return result.find((component) => component.id === id)!.parts.map(({ part, status }) => ({ part, status }));
}

describe('checkAll', () => {
  it('checks every module part through its internal urls', async () => {
    const result = await checkAll({
      targets: { bpa: { web: 'http://bpa_web', api: 'http://bpa_api' } },
      keycloakUrl,
      pingDatabase: async () => undefined,
      fetchFn: fakeFetch({
        [keycloakUrl]: 200,
        'http://bpa_web/remoteEntry.js': 200,
        'http://bpa_api/health/live': 200,
        'http://bpa_api/health/ready': 503,
      }),
    });

    expect(partsOf(result, 'keycloak')).toEqual([{ part: 'service', status: 'up' }]);
    expect(partsOf(result, 'bpa')).toEqual([
      { part: 'frontend', status: 'up' },
      { part: 'backend', status: 'up' },
      { part: 'database', status: 'down' },
    ]);
    expect(result.map((component) => component.id)).toHaveLength(10);
  });

  it('marks the database unknown when the backend is down and absent modules unknown', async () => {
    const result = await checkAll({
      targets: { bpa: { web: 'http://bpa_web', api: 'http://bpa_api' } },
      keycloakUrl,
      pingDatabase: async () => undefined,
      fetchFn: fakeFetch({ 'http://bpa_web/remoteEntry.js': 200 }),
    });

    expect(partsOf(result, 'keycloak')).toEqual([{ part: 'service', status: 'down' }]);
    expect(partsOf(result, 'bpa')).toEqual([
      { part: 'frontend', status: 'up' },
      { part: 'backend', status: 'down' },
      { part: 'database', status: 'unknown' },
    ]);
    expect(partsOf(result, 'records').every((part) => part.status === 'unknown')).toBe(true);
  });

  it('checks the portal web, assumes its backend up and pings its database', async () => {
    const result = await checkAll({
      targets: { portal: { web: 'http://shell_web' } },
      keycloakUrl,
      pingDatabase: async () => {
        throw new Error('down');
      },
      fetchFn: fakeFetch({ 'http://shell_web/': 200 }),
    });

    expect(partsOf(result, 'portal')).toEqual([
      { part: 'frontend', status: 'up' },
      { part: 'backend', status: 'up' },
      { part: 'database', status: 'down' },
    ]);
  });
});
