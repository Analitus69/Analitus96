import { getBandColor } from './bandUtils';
import type {
  ColorSetConfig,
  ColorThreshold,
  LegendBucket,
  MergedSample,
  PlotParamKey,
  PrimaryCompareOp,
  SecondaryCompareOp,
} from './types';

export const PRIMARY_COMPARE_OPS: PrimaryCompareOp[] = ['<', '<=', '=', '>', '>='];
export const SECONDARY_COMPARE_OPS: SecondaryCompareOp[] = ['<', '<='];

export const PCI_PALETTE = [
  '#2563EB', '#DC2626', '#16A34A', '#EA580C', '#9333EA',
  '#0891B2', '#CA8A04', '#DB2777', '#4F46E5', '#0D9488',
  '#B91C1C', '#15803D', '#C2410C', '#7C3AED', '#0369A1',
  '#A16207', '#BE185D', '#1D4ED8', '#047857', '#B45309',
];

export function getPciColor(pci?: number | null): string {
  if (pci == null || !Number.isFinite(pci)) return '#94A3B8';
  const idx = Math.abs(Math.floor(pci)) % PCI_PALETTE.length;
  return PCI_PALETTE[idx];
}

export function formatThresholdLimits(t: ColorThreshold): string {
  if (t.op1 !== undefined && t.val1 !== undefined && Number.isFinite(t.val1)) {
    const first = `${t.op1} ${t.val1}`;
    if (t.hasAnd && t.op2 !== undefined && t.val2 !== undefined && Number.isFinite(t.val2)) {
      return `${first} and ${t.op2} ${t.val2}`;
    }
    return first;
  }
  if (t.min !== undefined && t.max !== undefined) {
    return `>= ${t.min} and < ${t.max}`;
  }
  if (t.min !== undefined) {
    return `>= ${t.min}`;
  }
  if (t.max !== undefined) {
    return `< ${t.max}`;
  }
  return t.label || '';
}

export function normalizeRangeThreshold(t: ColorThreshold): ColorThreshold {
  let op1 = t.op1;
  let val1 = t.val1;
  let hasAnd = Boolean(t.hasAnd);
  let op2 = t.op2;
  let val2 = t.val2;

  // Konversi format lama (min / max) ke format rule operator (op1 / val1 + And op2 / val2)
  if (op1 === undefined || val1 === undefined || !Number.isFinite(val1)) {
    if (t.min !== undefined && Number.isFinite(t.min) && t.max !== undefined && Number.isFinite(t.max)) {
      op1 = '>=';
      val1 = t.min;
      hasAnd = true;
      op2 = '<';
      val2 = t.max;
    } else if (t.min !== undefined && Number.isFinite(t.min)) {
      op1 = '>=';
      val1 = t.min;
      hasAnd = false;
      op2 = undefined;
      val2 = undefined;
    } else if (t.max !== undefined && Number.isFinite(t.max)) {
      op1 = '<';
      val1 = t.max;
      hasAnd = false;
      op2 = undefined;
      val2 = undefined;
    }
  }

  if (!hasAnd) {
    op2 = undefined;
    val2 = undefined;
  } else {
    op2 = op2 === '<=' ? '<=' : '<';
    if (val2 === undefined || !Number.isFinite(val2)) {
      val2 = 0;
    }
  }

  // Sinkronkan juga min/max lama untuk kompatibilitas mundur
  let min: number | undefined;
  let max: number | undefined;
  if (op1 === '>=' || op1 === '>') {
    min = val1;
  } else if (op1 === '<' || op1 === '<=') {
    max = val1;
  }
  if (hasAnd && val2 !== undefined) {
    max = val2;
  }

  const normalized: ColorThreshold = {
    id: t.id,
    label: t.label,
    color: t.color,
  };
  if (t.description && t.description.trim().length > 0) {
    normalized.description = t.description.trim();
  }
  if (op1 !== undefined && val1 !== undefined && Number.isFinite(val1)) {
    normalized.op1 = op1;
    normalized.val1 = val1;
    normalized.hasAnd = hasAnd;
    if (hasAnd && op2 !== undefined && val2 !== undefined && Number.isFinite(val2)) {
      normalized.op2 = op2;
      normalized.val2 = val2;
    }
  }
  if (min !== undefined) normalized.min = min;
  if (max !== undefined) normalized.max = max;

  const autoLimits = formatThresholdLimits(normalized);
  normalized.label = normalized.description || autoLimits || t.label;
  return normalized;
}

function evalCompare(value: number, op: PrimaryCompareOp, target: number): boolean {
  switch (op) {
    case '<':
      return value < target;
    case '<=':
      return value <= target;
    case '=':
      return value === target;
    case '>':
      return value > target;
    case '>=':
      return value >= target;
    default:
      return false;
  }
}

export function matchesNumericThreshold(value: number, t: ColorThreshold): boolean {
  if (t.op1 !== undefined && t.val1 !== undefined && Number.isFinite(t.val1)) {
    if (!evalCompare(value, t.op1, t.val1)) return false;
    if (t.hasAnd && t.op2 !== undefined && t.val2 !== undefined && Number.isFinite(t.val2)) {
      if (!evalCompare(value, t.op2, t.val2)) return false;
    }
    return true;
  }
  const minOk = t.min === undefined || value >= t.min;
  const maxOk = t.max === undefined || value < t.max;
  return minOk && maxOk;
}

function makeRangeRule(
  id: string,
  color: string,
  op1: PrimaryCompareOp,
  val1: number,
  second?: { op2: SecondaryCompareOp; val2: number },
  description?: string
): ColorThreshold {
  return normalizeRangeThreshold({
    id,
    label: '',
    description,
    color,
    op1,
    val1,
    hasAnd: Boolean(second),
    op2: second?.op2,
    val2: second?.val2,
  });
}

function buildRsrpThresholds(prefix: string): ColorThreshold[] {
  return [
    makeRangeRule(`${prefix}-1`, '#0000FF', '>=', -85),
    makeRangeRule(`${prefix}-2`, '#008000', '>=', -95, { op2: '<', val2: -85 }),
    makeRangeRule(`${prefix}-3`, '#00FF00', '>=', -105, { op2: '<', val2: -95 }),
    makeRangeRule(`${prefix}-4`, '#FFFF00', '>=', -115, { op2: '<', val2: -105 }),
    makeRangeRule(`${prefix}-5`, '#FF0000', '>=', -150, { op2: '<', val2: -115 }),
  ];
}

function buildSinrThresholds(prefix: string): ColorThreshold[] {
  return [
    makeRangeRule(`${prefix}-1`, '#0000FF', '>=', 10),
    makeRangeRule(`${prefix}-2`, '#00FF00', '>=', 0, { op2: '<', val2: 10 }),
    makeRangeRule(`${prefix}-3`, '#FFFF00', '>=', -5, { op2: '<', val2: 0 }),
    makeRangeRule(`${prefix}-4`, '#FF0000', '<', -5),
  ];
}

function buildLteThpThresholds(prefix: string): ColorThreshold[] {
  return [
    makeRangeRule(`${prefix}-1`, '#0000FF', '>=', 15),
    makeRangeRule(`${prefix}-2`, '#008000', '>=', 5, { op2: '<', val2: 15 }),
    makeRangeRule(`${prefix}-3`, '#00FF00', '>=', 3, { op2: '<', val2: 5 }),
    makeRangeRule(`${prefix}-4`, '#FFFF00', '>=', 1.5, { op2: '<', val2: 3 }),
    makeRangeRule(`${prefix}-5`, '#FF0000', '<', 1.5),
  ];
}

function buildNrThpThresholds(prefix: string): ColorThreshold[] {
  return [
    makeRangeRule(`${prefix}-1`, '#0000FF', '>=', 80),
    makeRangeRule(`${prefix}-2`, '#008000', '>=', 50, { op2: '<', val2: 80 }),
    makeRangeRule(`${prefix}-3`, '#00FF00', '>=', 30, { op2: '<', val2: 50 }),
    makeRangeRule(`${prefix}-4`, '#FFFF00', '>=', 20, { op2: '<', val2: 30 }),
    makeRangeRule(`${prefix}-5`, '#FF0000', '<', 20),
  ];
}

export function createDefaultColorSets(): Record<PlotParamKey, ColorSetConfig> {
  return {
    rsrp: {
      paramKey: 'rsrp',
      title: 'RSRP (dBm)',
      unit: 'dBm',
      mode: 'range',
      thresholds: buildRsrpThresholds('rsrp'),
    },
    rsrq: {
      paramKey: 'rsrq',
      title: 'RSRQ (dB)',
      unit: 'dB',
      mode: 'range',
      thresholds: [
        makeRangeRule('rsrq-1', '#0000FF', '>=', -10),
        makeRangeRule('rsrq-2', '#008000', '>=', -14, { op2: '<', val2: -10 }),
        makeRangeRule('rsrq-3', '#FFFF00', '>=', -18, { op2: '<', val2: -14 }),
        makeRangeRule('rsrq-4', '#FF0000', '<', -18),
      ],
    },
    sinr: {
      paramKey: 'sinr',
      title: 'SINR / SNR (dB)',
      unit: 'dB',
      mode: 'range',
      thresholds: buildSinrThresholds('sinr'),
    },
    thp_dl_app: {
      paramKey: 'thp_dl_app',
      title: 'App Throughput DL (Mbps)',
      unit: 'Mbps',
      mode: 'range',
      thresholds: buildLteThpThresholds('thpa'),
    },
    thp_dl_phy: {
      paramKey: 'thp_dl_phy',
      title: 'PHY/PDSCH Throughput DL (Mbps)',
      unit: 'Mbps',
      mode: 'range',
      thresholds: buildLteThpThresholds('thpp'),
    },
    serving_band: {
      paramKey: 'serving_band',
      title: 'Serving Band',
      unit: '',
      mode: 'category',
      thresholds: [
        { id: 'band-900', label: 'L900', categoryValue: 'L900', color: '#9333EA' },
        { id: 'band-1800', label: 'L1800', categoryValue: 'L1800', color: '#F97316' },
        { id: 'band-2100', label: 'L2100', categoryValue: 'L2100', color: '#0D9488' },
        { id: 'band-2300', label: 'L2300', categoryValue: 'L2300', color: '#2563EB' },
      ],
    },
    pci: {
      paramKey: 'pci',
      title: 'PCI / Serving Cell',
      unit: '',
      mode: 'dynamic-pci',
      thresholds: [],
    },
    rscp: {
      paramKey: 'rscp',
      title: '3G RSCP (dBm)',
      unit: 'dBm',
      mode: 'range',
      thresholds: [
        makeRangeRule('rscp-1', '#0000FF', '>=', -75),
        makeRangeRule('rscp-2', '#008000', '>=', -85, { op2: '<', val2: -75 }),
        makeRangeRule('rscp-3', '#00FF00', '>=', -95, { op2: '<', val2: -85 }),
        makeRangeRule('rscp-4', '#FFFF00', '>=', -105, { op2: '<', val2: -95 }),
        makeRangeRule('rscp-5', '#FF0000', '<', -105),
      ],
    },
    ecno: {
      paramKey: 'ecno',
      title: '3G Ec/No (dB)',
      unit: 'dB',
      mode: 'range',
      thresholds: [
        makeRangeRule('ecno-1', '#0000FF', '>=', -8),
        makeRangeRule('ecno-2', '#00FF00', '>=', -12, { op2: '<', val2: -8 }),
        makeRangeRule('ecno-3', '#FFFF00', '>=', -16, { op2: '<', val2: -12 }),
        makeRangeRule('ecno-4', '#FF0000', '<', -16),
      ],
    },
    thp_dl_3g: {
      paramKey: 'thp_dl_3g',
      title: '3G RLC Throughput DL (Mbps)',
      unit: 'Mbps',
      mode: 'range',
      thresholds: [
        makeRangeRule('thp3-1', '#0000FF', '>=', 10),
        makeRangeRule('thp3-2', '#008000', '>=', 3, { op2: '<', val2: 10 }),
        makeRangeRule('thp3-3', '#FFFF00', '>=', 1, { op2: '<', val2: 3 }),
        makeRangeRule('thp3-4', '#FF0000', '<', 1),
      ],
    },
    rxlev: {
      paramKey: 'rxlev',
      title: '2G RxLev (dBm)',
      unit: 'dBm',
      mode: 'range',
      thresholds: [
        makeRangeRule('rxl-1', '#0000FF', '>=', -75),
        makeRangeRule('rxl-2', '#008000', '>=', -85, { op2: '<', val2: -75 }),
        makeRangeRule('rxl-3', '#FFFF00', '>=', -95, { op2: '<', val2: -85 }),
        makeRangeRule('rxl-4', '#FF0000', '<', -95),
      ],
    },
    nr_rsrp: {
      paramKey: 'nr_rsrp',
      title: '5G SS-RSRP Serving Beam (dBm)',
      unit: 'dBm',
      mode: 'range',
      thresholds: buildRsrpThresholds('nrrsrp'),
    },
    nr_rsrp_nth_best: {
      paramKey: 'nr_rsrp_nth_best',
      title: '5G SS-RSRP Nth Best (dBm)',
      unit: 'dBm',
      mode: 'range',
      thresholds: buildRsrpThresholds('nrrsrpnb'),
    },
    nr_rsrp_ss: {
      paramKey: 'nr_rsrp_ss',
      title: '5G SS-RSRP (dBm)',
      unit: 'dBm',
      mode: 'range',
      thresholds: buildRsrpThresholds('nrrsrpss'),
    },
    nr_sinr: {
      paramKey: 'nr_sinr',
      title: '5G SS-SINR (dB)',
      unit: 'dB',
      mode: 'range',
      thresholds: buildSinrThresholds('nrsinr'),
    },
    nr_thp_dl_app: {
      paramKey: 'nr_thp_dl_app',
      title: '5G APP THP DL (Mbps)',
      unit: 'Mbps',
      mode: 'range',
      thresholds: buildNrThpThresholds('nrthpa'),
    },
  };
}

export function getSampleParamValue(
  sample: MergedSample,
  paramKey: PlotParamKey
): number | string | undefined {
  switch (paramKey) {
    case 'rsrp':
      return sample.rsrp;
    case 'rsrq':
      return sample.rsrq;
    case 'sinr':
      return sample.sinr;
    case 'thp_dl_app':
      return sample.appThroughputDlMbps;
    case 'thp_dl_phy':
      return sample.phyThroughputDlMbps;
    case 'serving_band':
      return sample.servingBand;
    case 'pci':
      return sample.pci;
    case 'rscp':
      return sample.rscp;
    case 'ecno':
      return sample.ecno;
    case 'thp_dl_3g':
      return sample.thpDl3gMbps;
    case 'rxlev':
      return sample.rxlev;
    case 'nr_rsrp':
      return sample.nrRsrp;
    case 'nr_rsrp_nth_best':
      return sample.nrRsrpNthBest;
    case 'nr_rsrp_ss':
      return sample.nrRsrpSs;
    case 'nr_sinr':
      return sample.nrSinr;
    case 'nr_thp_dl_app':
      return sample.nrAppThroughputDlMbps ?? sample.appThroughputDlMbps;
    default:
      return undefined;
  }
}

export function getColorForNumericValue(
  value: number | undefined,
  config: ColorSetConfig
): string {
  if (value == null || !Number.isFinite(value)) return '#94A3B8';
  for (const t of config.thresholds) {
    if (matchesNumericThreshold(value, t)) return t.color;
  }
  return '#94A3B8';
}

export function getSampleColor(
  sample: MergedSample,
  paramKey: PlotParamKey,
  colorSets: Record<PlotParamKey, ColorSetConfig>
): string {
  const config = colorSets[paramKey];
  const val = getSampleParamValue(sample, paramKey);
  if (val === undefined || val === null) return '#94A3B8';

  if (config.mode === 'dynamic-pci') {
    return getPciColor(typeof val === 'number' ? val : Number(val));
  }
  if (config.mode === 'category') {
    const strVal = String(val).toUpperCase();
    const matched = config.thresholds.find(
      (t) => t.categoryValue?.toUpperCase() === strVal
    );
    return matched ? matched.color : getBandColor(strVal);
  }
  return getColorForNumericValue(typeof val === 'number' ? val : Number(val), config);
}

export function computeLegendBuckets(
  samples: MergedSample[],
  paramKey: PlotParamKey,
  colorSets: Record<PlotParamKey, ColorSetConfig>
): LegendBucket[] {
  const config = colorSets[paramKey];
  const validValues = samples
    .map((s) => getSampleParamValue(s, paramKey))
    .filter((v) => v !== undefined && v !== null);

  const total = validValues.length;
  if (total === 0) {
    return config.thresholds.map((t) => ({
      id: t.id,
      label:
        config.mode === 'range'
          ? t.description?.trim() || formatThresholdLimits(t) || t.label
          : t.label,
      color: t.color,
      count: 0,
      percentage: 0,
    }));
  }

  if (config.mode === 'dynamic-pci') {
    const counts = new Map<number, number>();
    for (const v of validValues) {
      const pci = Number(v);
      if (Number.isFinite(pci)) {
        counts.set(pci, (counts.get(pci) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([pci, count]) => ({
        id: `pci-${pci}`,
        label: `PCI ${pci}`,
        color: getPciColor(pci),
        count,
        percentage: (count / total) * 100,
      }));
  }

  if (config.mode === 'category') {
    const counts = new Map<string, number>();
    for (const v of validValues) {
      const key = String(v).toUpperCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const buckets: LegendBucket[] = [];
    for (const t of config.thresholds) {
      const key = (t.categoryValue ?? t.label).toUpperCase();
      const count = counts.get(key) ?? 0;
      buckets.push({
        id: t.id,
        label: t.label,
        color: t.color,
        count,
        percentage: (count / total) * 100,
      });
      counts.delete(key);
    }
    for (const [key, count] of counts.entries()) {
      buckets.push({
        id: `cat-${key}`,
        label: key,
        color: getBandColor(key),
        count,
        percentage: (count / total) * 100,
      });
    }
    return buckets;
  }

  // Range mode
  return config.thresholds.map((t) => {
    let count = 0;
    for (const v of validValues) {
      const num = Number(v);
      if (matchesNumericThreshold(num, t)) count++;
    }
    return {
      id: t.id,
      label: t.description?.trim() || formatThresholdLimits(t) || t.label,
      color: t.color,
      count,
      percentage: (count / total) * 100,
    };
  });
}

export function formatParamValue(
  value: number | string | undefined,
  paramKey: PlotParamKey
): string {
  if (value === undefined || value === null || value === '') return '—';
  if (typeof value === 'string') return value;
  switch (paramKey) {
    case 'rsrp':
    case 'rscp':
    case 'rxlev':
    case 'nr_rsrp':
    case 'nr_rsrp_nth_best':
    case 'nr_rsrp_ss':
      return `${value.toFixed(1)} dBm`;
    case 'rsrq':
    case 'sinr':
    case 'ecno':
    case 'nr_sinr':
      return `${value.toFixed(1)} dB`;
    case 'thp_dl_app':
    case 'thp_dl_phy':
    case 'thp_dl_3g':
    case 'nr_thp_dl_app':
      return `${value.toFixed(2)} Mbps`;
    case 'pci':
      return `PCI ${value}`;
    default:
      return String(value);
  }
}
