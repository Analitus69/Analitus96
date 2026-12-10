import { describe, expect, it } from 'vitest';
import {
  createDefaultColorSets,
  formatThresholdLimits,
  getColorForNumericValue,
  matchesNumericThreshold,
} from './colorSets';
import type { ColorThreshold } from './types';

describe('Default Color Sets & Rule Engine (Images 1-13)', () => {
  const defaults = createDefaultColorSets();

  it('matches RSRP 4G & 5G rules and exact colors (Images 1-5)', () => {
    for (const key of ['rsrp', 'nr_rsrp', 'nr_rsrp_nth_best', 'nr_rsrp_ss'] as const) {
      const cfg = defaults[key];
      expect(cfg.thresholds.map((t) => [t.color, formatThresholdLimits(t)])).toEqual([
        ['#0000FF', '>= -85'],
        ['#008000', '>= -95 and < -85'],
        ['#00FF00', '>= -105 and < -95'],
        ['#FFFF00', '>= -115 and < -105'],
        ['#FF0000', '>= -150 and < -115'],
      ]);

      expect(getColorForNumericValue(-85, cfg)).toBe('#0000FF');
      expect(getColorForNumericValue(-85.1, cfg)).toBe('#008000');
      expect(getColorForNumericValue(-95, cfg)).toBe('#008000');
      expect(getColorForNumericValue(-105, cfg)).toBe('#00FF00');
      expect(getColorForNumericValue(-115, cfg)).toBe('#FFFF00');
      expect(getColorForNumericValue(-150, cfg)).toBe('#FF0000');
      expect(getColorForNumericValue(-151, cfg)).toBe('#94A3B8');
    }
  });

  it('matches SINR 4G & 5G rules and exact colors (Images 6-9)', () => {
    for (const key of ['sinr', 'nr_sinr'] as const) {
      const cfg = defaults[key];
      expect(cfg.thresholds.map((t) => [t.color, formatThresholdLimits(t)])).toEqual([
        ['#0000FF', '>= 10'],
        ['#00FF00', '>= 0 and < 10'],
        ['#FFFF00', '>= -5 and < 0'],
        ['#FF0000', '< -5'],
      ]);

      expect(getColorForNumericValue(10, cfg)).toBe('#0000FF');
      expect(getColorForNumericValue(9.9, cfg)).toBe('#00FF00');
      expect(getColorForNumericValue(0, cfg)).toBe('#00FF00');
      expect(getColorForNumericValue(-0.1, cfg)).toBe('#FFFF00');
      expect(getColorForNumericValue(-5, cfg)).toBe('#FFFF00');
      expect(getColorForNumericValue(-5.1, cfg)).toBe('#FF0000');
    }
  });

  it('matches THP 4G rules in Mbps and exact colors (Images 10-12)', () => {
    for (const key of ['thp_dl_app', 'thp_dl_phy'] as const) {
      const cfg = defaults[key];
      expect(cfg.thresholds.map((t) => [t.color, formatThresholdLimits(t)])).toEqual([
        ['#0000FF', '>= 15'],
        ['#008000', '>= 5 and < 15'],
        ['#00FF00', '>= 3 and < 5'],
        ['#FFFF00', '>= 1.5 and < 3'],
        ['#FF0000', '< 1.5'],
      ]);

      expect(getColorForNumericValue(15, cfg)).toBe('#0000FF');
      expect(getColorForNumericValue(14.99, cfg)).toBe('#008000');
      expect(getColorForNumericValue(5, cfg)).toBe('#008000');
      expect(getColorForNumericValue(3, cfg)).toBe('#00FF00');
      expect(getColorForNumericValue(1.5, cfg)).toBe('#FFFF00');
      expect(getColorForNumericValue(1.49, cfg)).toBe('#FF0000');
    }
  });

  it('matches THP 5G rules in Mbps and exact colors (Image 13)', () => {
    const cfg = defaults.nr_thp_dl_app;
    expect(cfg.thresholds.map((t) => [t.color, formatThresholdLimits(t)])).toEqual([
      ['#0000FF', '>= 80'],
      ['#008000', '>= 50 and < 80'],
      ['#00FF00', '>= 30 and < 50'],
      ['#FFFF00', '>= 20 and < 30'],
      ['#FF0000', '< 20'],
    ]);

    expect(getColorForNumericValue(80, cfg)).toBe('#0000FF');
    expect(getColorForNumericValue(50, cfg)).toBe('#008000');
    expect(getColorForNumericValue(30, cfg)).toBe('#00FF00');
    expect(getColorForNumericValue(20, cfg)).toBe('#FFFF00');
    expect(getColorForNumericValue(19.9, cfg)).toBe('#FF0000');
  });

  it('supports custom comparison operators (<, <=, =, >, >= and <=)', () => {
    const eqRule: ColorThreshold = {
      id: 'eq',
      label: '= 0',
      color: '#111111',
      op1: '=',
      val1: 0,
      hasAnd: false,
    };
    expect(matchesNumericThreshold(0, eqRule)).toBe(true);
    expect(matchesNumericThreshold(0.1, eqRule)).toBe(false);

    const boundedInclusive: ColorThreshold = {
      id: 'inc',
      label: '> 10 and <= 20',
      color: '#222222',
      op1: '>',
      val1: 10,
      hasAnd: true,
      op2: '<=',
      val2: 20,
    };
    expect(matchesNumericThreshold(10, boundedInclusive)).toBe(false);
    expect(matchesNumericThreshold(10.1, boundedInclusive)).toBe(true);
    expect(matchesNumericThreshold(20, boundedInclusive)).toBe(true);
    expect(matchesNumericThreshold(20.1, boundedInclusive)).toBe(false);
  });
});
