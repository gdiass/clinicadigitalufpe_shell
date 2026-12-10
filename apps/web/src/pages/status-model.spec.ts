import { describe, expect, it } from 'vitest';
import {
  componentStatusLabel,
  dayBarTone,
  dayTooltip,
  formatDuration,
  formatUptime,
  incidentResolution,
  overallBannerText,
} from './status-model';

describe('dayBarTone', () => {
  it('é vazia quando o dia não tem checagem', () => {
    expect(dayBarTone(null)).toBe('empty');
  });

  it('é verde com 100% de disponibilidade', () => {
    expect(dayBarTone(100)).toBe('ok');
  });

  it('é laranja abaixo de 100% e a partir de 95%', () => {
    expect(dayBarTone(99.9)).toBe('warn');
    expect(dayBarTone(95)).toBe('warn');
  });

  it('é vermelha abaixo de 95%', () => {
    expect(dayBarTone(94.99)).toBe('bad');
  });
});

describe('formatDuration', () => {
  it('mostra minutos abaixo de uma hora', () => {
    expect(formatDuration(38)).toBe('38 min');
  });

  it('mostra horas e minutos a partir de uma hora', () => {
    expect(formatDuration(65)).toBe('1 h 5 min');
  });

  it('omite os minutos em hora cheia', () => {
    expect(formatDuration(120)).toBe('2 h');
  });

  it('diz menos de 1 min para durações curtas', () => {
    expect(formatDuration(0)).toBe('menos de 1 min');
  });
});

describe('incidentResolution', () => {
  it('diz em andamento quando o incidente está aberto', () => {
    expect(incidentResolution({ endedAt: null, durationMinutes: 12 })).toBe('Em andamento');
  });

  it('diz quanto tempo levou para resolver', () => {
    expect(
      incidentResolution({ endedAt: '2026-12-10T14:00:00.000Z', durationMinutes: 38 }),
    ).toBe('Resolvido em 38 min');
  });
});

describe('overallBannerText', () => {
  it('traduz cada estado geral', () => {
    expect(overallBannerText('operational')).toBe('Todos os sistemas funcionando');
    expect(overallBannerText('degraded')).toBe('Alguns sistemas instáveis');
    expect(overallBannerText('down')).toBe('Sistemas fora do ar');
    expect(overallBannerText('unknown')).toBe('Sem dados de monitoramento');
  });
});

describe('componentStatusLabel', () => {
  it('traduz cada estado de componente', () => {
    expect(componentStatusLabel('operational')).toBe('Normal');
    expect(componentStatusLabel('degraded')).toBe('Instável');
    expect(componentStatusLabel('down')).toBe('Fora do ar');
    expect(componentStatusLabel('unknown')).toBe('Sem dados');
  });
});

describe('formatUptime', () => {
  it('usa vírgula decimal com até duas casas', () => {
    expect(formatUptime(99.98)).toBe('99,98% disponível');
    expect(formatUptime(100)).toBe('100% disponível');
  });

  it('indica falta de dados', () => {
    expect(formatUptime(null)).toBe('Sem dados');
  });
});

describe('dayTooltip', () => {
  it('mostra a data e o tempo fora do ar', () => {
    expect(dayTooltip({ date: '2026-11-04', uptime: 97.4, downMinutes: 38 })).toBe(
      '4 nov · Fora do ar por 38 min',
    );
  });

  it('mostra sem falhas em dia íntegro', () => {
    expect(dayTooltip({ date: '2026-12-01', uptime: 100, downMinutes: 0 })).toBe(
      '1 dez · Sem falhas',
    );
  });

  it('mostra sem dados quando não houve checagem', () => {
    expect(dayTooltip({ date: '2026-01-15', uptime: null, downMinutes: 0 })).toBe(
      '15 jan · Sem dados',
    );
  });
});
