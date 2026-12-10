/**
 * Konversi EARFCN (LTE), UARFCN (UMTS), dan ARFCN (GSM) ke label Band standar telekomunikasi Indonesia.
 */

export function earfcnToBand(earfcn?: number | null): string | undefined {
  if (earfcn == null || !Number.isFinite(earfcn)) return undefined;

  // Band 1 (2100 MHz): 0 - 599
  if (earfcn >= 0 && earfcn <= 599) return 'L2100';
  // Band 3 (1800 MHz): 1200 - 1949
  if (earfcn >= 1200 && earfcn <= 1949) return 'L1800';
  // Band 5 (850 MHz): 2400 - 2649
  if (earfcn >= 2400 && earfcn <= 2649) return 'L850';
  // Band 7 (2600 MHz): 2750 - 3449
  if (earfcn >= 2750 && earfcn <= 3449) return 'L2600';
  // Band 8 (900 MHz): 3450 - 3799
  if (earfcn >= 3450 && earfcn <= 3799) return 'L900';
  // Band 28 (700 MHz): 9210 - 9659
  if (earfcn >= 9210 && earfcn <= 9659) return 'L700';
  // Band 40 (TDD 2300 MHz): 38650 - 39649
  if (earfcn >= 38650 && earfcn <= 39649) return 'L2300';
  // Band 41 (TDD 2500 MHz): 39650 - 41589
  if (earfcn >= 39650 && earfcn <= 41589) return 'L2500';

  return `EARFCN-${earfcn}`;
}

export function nrBandFromCodeAndArfcn(
  bandCode?: number | null,
  nrarfcn?: number | null
): string | undefined {
  if (bandCode != null && Number.isFinite(bandCode) && bandCode >= 90001 && bandCode <= 90999) {
    return `n${bandCode - 90000}`;
  }
  if (nrarfcn == null || !Number.isFinite(nrarfcn)) return undefined;
  if (nrarfcn >= 460000 && nrarfcn <= 480000) return 'n40';
  if (nrarfcn >= 620000 && nrarfcn <= 653333) return 'n78';
  if (nrarfcn >= 422000 && nrarfcn <= 434000) return 'n1';
  if (nrarfcn >= 361000 && nrarfcn <= 376000) return 'n3';
  if (nrarfcn >= 151600 && nrarfcn <= 160600) return 'n28';
  return `NR-${nrarfcn}`;
}

export function normalizeBandLabel(rawBand?: string | number | null, earfcn?: number): string {
  if (rawBand !== undefined && rawBand !== null && String(rawBand).trim() !== '') {
    const s = String(rawBand).trim().toUpperCase();
    if (s === '900' || s === 'L900' || s === 'B8' || s === 'BAND 8' || s === 'LTE900') return 'L900';
    if (s === '1800' || s === 'L1800' || s === 'B3' || s === 'BAND 3' || s === 'LTE1800') return 'L1800';
    if (s === '2100' || s === 'L2100' || s === 'B1' || s === 'BAND 1' || s === 'LTE2100') return 'L2100';
    if (s === '2300' || s === 'L2300' || s === 'B40' || s === 'BAND 40' || s === 'LTE2300') return 'L2300';
    if (s === '700' || s === 'L700' || s === 'B28' || s === 'BAND 28') return 'L700';
    if (s === '850' || s === 'L850' || s === 'B5' || s === 'BAND 5') return 'L850';
    if (s === '2600' || s === 'L2600' || s === 'B7' || s === 'BAND 7') return 'L2600';
    return s;
  }
  return earfcnToBand(earfcn) ?? 'Unknown';
}

export function bandShortFrequency(band?: string): string {
  if (!band) return '—';
  const match = band.match(/\d{3,4}/);
  return match ? match[0] : band;
}

export const BAND_COLOR_MAP: Record<string, string> = {
  L900: '#9333EA',  // Ungu
  L1800: '#F97316', // Oranye
  L2100: '#0D9488', // Teal
  L2300: '#2563EB', // Biru
  L700: '#4F46E5',  // Indigo
  L850: '#EC4899',  // Pink
  L2600: '#475569', // Slate
  U2100: '#0EA5E9',
  U900: '#A855F7',
  G900: '#84CC16',
  G1800: '#EAB308',
};

export function getBandColor(band?: string): string {
  if (!band) return '#64748B';
  return BAND_COLOR_MAP[band.toUpperCase()] ?? '#64748B';
}
