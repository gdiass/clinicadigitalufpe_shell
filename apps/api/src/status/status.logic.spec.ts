import { describe, expect, it, vi } from 'vitest';
import {
  buildDays,
  componentStatus,
  componentUptime,
  dayKey,
  incidentTransitions,
  overallStatus,
  parseStatusTargets,
} from './status.logic';

describe('componentStatus', () => {
  it('is operational when every part is up', () => {
    expect(componentStatus(['up', 'up', 'up'])).toBe('operational');
  });

  it('is degraded when some parts are down and some up', () => {
    expect(componentStatus(['up', 'down', 'unknown'])).toBe('degraded');
  });

  it('is down when every checked part is down, ignoring unknown', () => {
    expect(componentStatus(['down', 'down', 'unknown'])).toBe('down');
  });

  it('is unknown when no part was checked', () => {
    expect(componentStatus(['unknown', 'unknown'])).toBe('unknown');
  });
});

describe('overallStatus', () => {
  it('takes the worst status, ignoring unknown', () => {
    expect(overallStatus(['operational', 'unknown', 'degraded'])).toBe('degraded');
    expect(overallStatus(['degraded', 'down', 'operational'])).toBe('down');
    expect(overallStatus(['operational', 'unknown'])).toBe('operational');
  });

  it('is unknown when nothing was checked', () => {
    expect(overallStatus(['unknown', 'unknown'])).toBe('unknown');
  });
});

describe('dayKey', () => {
  it('uses the Recife calendar day', () => {
    expect(dayKey(new Date('2026-12-10T02:00:00Z'))).toBe('2026-12-09');
    expect(dayKey(new Date('2026-12-10T03:00:00Z'))).toBe('2026-12-10');
  });
});

describe('buildDays', () => {
  it('returns 90 days from oldest to today with null uptime when there is no data', () => {
    const days = buildDays([], '2026-12-10');

    expect(days).toHaveLength(90);
    expect(days[0]).toEqual({ date: '2026-09-12', uptime: null, downMinutes: 0 });
    expect(days[89]).toEqual({ date: '2026-12-10', uptime: null, downMinutes: 0 });
  });

  it('sums all parts for the day uptime and counts down minutes by the worst part', () => {
    const days = buildDays(
      [
        { day: '2026-12-10', part: 'frontend', okCount: 60, totalCount: 60 },
        { day: '2026-12-10', part: 'backend', okCount: 50, totalCount: 60 },
        { day: '2026-12-10', part: 'database', okCount: 48, totalCount: 50 },
      ],
      '2026-12-10',
    );

    expect(days[89]).toEqual({ date: '2026-12-10', uptime: 92.94, downMinutes: 10 });
  });

  it('ignores rows outside the window', () => {
    const days = buildDays([{ day: '2026-09-11', part: 'service', okCount: 0, totalCount: 10 }], '2026-12-10');

    expect(days.every((day) => day.uptime === null)).toBe(true);
  });
});

describe('componentUptime', () => {
  it('is null without data', () => {
    expect(componentUptime([])).toBeNull();
  });

  it('is the ok ratio over all rows, rounded to 2 decimals', () => {
    expect(
      componentUptime([
        { day: '2026-12-09', part: 'service', okCount: 1440, totalCount: 1440 },
        { day: '2026-12-10', part: 'service', okCount: 1439, totalCount: 1440 },
      ]),
    ).toBe(99.97);
  });
});

describe('incidentTransitions', () => {
  it('opens on the first failure and closes when the part recovers', () => {
    const open = new Set(['bpa:backend', 'records:frontend']);

    const result = incidentTransitions(open, [
      { componentId: 'bpa', part: 'backend', status: 'up' },
      { componentId: 'records', part: 'frontend', status: 'down' },
      { componentId: 'records', part: 'backend', status: 'down' },
    ]);

    expect(result).toEqual({
      opened: [{ componentId: 'records', part: 'backend' }],
      closed: [{ componentId: 'bpa', part: 'backend' }],
    });
  });

  it('leaves incidents untouched while the part is unknown', () => {
    const result = incidentTransitions(new Set(['bpa:database']), [
      { componentId: 'bpa', part: 'database', status: 'unknown' },
    ]);

    expect(result).toEqual({ opened: [], closed: [] });
  });
});

describe('parseStatusTargets', () => {
  it('reads known modules and trims trailing slashes', () => {
    const warn = vi.fn();
    const targets = parseStatusTargets(
      '{"bpa":{"web":"http://bpa_web/","api":"http://bpa_api:3000"},"portal":{"web":"http://shell_web"},"x":{"web":"http://x"}}',
      warn,
    );

    expect(targets).toEqual({
      bpa: { web: 'http://bpa_web', api: 'http://bpa_api:3000' },
      portal: { web: 'http://shell_web' },
    });
    expect(warn).toHaveBeenCalledOnce();
  });

  it('treats a missing value as empty without warning', () => {
    const warn = vi.fn();

    expect(parseStatusTargets(undefined, warn)).toEqual({});
    expect(parseStatusTargets('  ', warn)).toEqual({});
    expect(warn).not.toHaveBeenCalled();
  });

  it('warns and treats invalid JSON or a non-object as empty', () => {
    const warn = vi.fn();

    expect(parseStatusTargets('{bpa', warn)).toEqual({});
    expect(parseStatusTargets('[1]', warn)).toEqual({});
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('drops non-string urls with a warning', () => {
    const warn = vi.fn();

    expect(parseStatusTargets('{"bpa":{"web":1,"api":"http://bpa_api"}}', warn)).toEqual({
      bpa: { api: 'http://bpa_api' },
    });
    expect(warn).toHaveBeenCalledOnce();
  });
});
