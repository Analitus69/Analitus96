import type { BtsCell, MergedSample } from '../model/types';
import type { ElevationProvider, KpiProvider } from './providers';
import type {
  BadSpot,
  BadSpotThresholds,
  EnrichedBadSpot,
  SpotClassification,
  SpotFindingReport,
} from './types';

export * from './types';
export * from './providers';

/**
 * TAHAP 2 (PLACEHOLDER INTERFACE — BELUM DIIMPLEMENTASIKAN DI TAHAP 1)
 * Mengelompokkan sampel di bawah threshold (BC = coverage, BQ = quality, BT = throughput)
 * menggunakan clustering spasial (DBSCAN) dan menghasilkan daftar BadSpot (BC1, BQ1, BT1, ...).
 */
export function detectBadSpots(
  _samples: MergedSample[],
  _thresholds: BadSpotThresholds
): BadSpot[] {
  return [];
}

/**
 * TAHAP 2 (PLACEHOLDER INTERFACE — BELUM DIIMPLEMENTASIKAN DI TAHAP 1)
 * Memperkaya BadSpot dengan jarak ke site, selisih azimuth (main/back lobe),
 * ISD rata-rata, profil elevasi & LOS, TA, PRB, payload, serta availability dari provider.
 */
export async function enrichSpot(
  spot: BadSpot,
  _bts: BtsCell[],
  _kpiProvider: KpiProvider,
  _elevationProvider: ElevationProvider
): Promise<EnrichedBadSpot> {
  return {
    ...spot,
    pollutantCandidates: [],
    nearestFacingSites: [],
  };
}

/**
 * TAHAP 2 (PLACEHOLDER INTERFACE — BELUM DIIMPLEMENTASIKAN DI TAHAP 1)
 * Mengklasifikasikan akar masalah berdasarkan aturan deterministik:
 * - Overshoot bila jarak serving > 1.5 x ISD
 * - Kandidat pollutant dari detected set
 * - Kapasitas bila PRB > 80% dan THP rendah
 */
export function classifySpot(spot: EnrichedBadSpot): SpotClassification {
  return {
    spotId: spot.id,
    rootCauses: [],
    primaryCause: 'LOW_COVERAGE_GAP',
    isOvershoot: false,
    isCapacityIssue: false,
    dominantPollutants: [],
  };
}

/**
 * TAHAP 2 (PLACEHOLDER INTERFACE — BELUM DIIMPLEMENTASIKAN DI TAHAP 1)
 * Menghasilkan bullet teks Finding dan Recommendation secara deterministik berbasis aturan
 * dengan angka yang langsung ditarik dari data spot & KPI OSS (bukan LLM).
 */
export function generateFindings(
  spot: EnrichedBadSpot,
  _classification?: SpotClassification
): SpotFindingReport {
  return {
    spotId: spot.id,
    category: spot.category,
    findings: [],
    recommendations: [],
  };
}
