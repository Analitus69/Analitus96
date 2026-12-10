import type { BtsCell, MergedSample } from '../model/types';

export type BadSpotCategory = 'BC' | 'BQ' | 'BT'; // BC=Coverage, BQ=Quality, BT=Throughput

export interface BadSpotThresholds {
  rsrpCoverageDbm: number; // default -105
  sinrQualityDb: number; // default 0
  throughputLowMbps: number; // default 3.0
  dbscanEpsilonMeters: number; // default 50
  dbscanMinSamples: number; // default 5
}

export interface BadSpot {
  id: string; // contoh: "BC1", "BQ1", "BT1"
  category: BadSpotCategory;
  lengthMeters: number;
  centerLat: number;
  centerLng: number;
  sampleIndices: number[];
  samples: MergedSample[];
  dominantServingPci?: number;
  dominantServingBand?: string;
  dominantServingCell?: BtsCell;
  avgRsrpDbm?: number;
  avgSinrDb?: number;
  avgThroughputDlMbps?: number;
}

export interface TaBucket {
  taIndex: number;
  rangeMetersLabel: string;
  sampleCount: number;
}

export interface OssKpiData {
  cellId: string;
  siteId: string;
  periodLabel: string;
  availabilityPct: number;
  prbUtilPct: number;
  payloadGbPerDay: number;
  avgNiDbm: number;
  avgCqi: number;
  qpskRatioPct?: number;
  qam256RatioPct?: number;
  rrcReestPct?: number;
  erabDropPct?: number;
  taDistribution: TaBucket[];
  ta90PercentileKm?: number;
}

export interface ElevationPoint {
  distanceKm: number;
  elevationMeters: number;
}

export interface ElevationProfileData {
  distanceKm: number;
  azimuthDeg: number;
  txHeightMeters: number;
  rxHeightMeters: number;
  losStatus: 'CLEAR' | 'OBSTRUCTED';
  minClearanceMeters: number;
  points: ElevationPoint[];
}

export interface PollutantCandidate {
  pci: number;
  cell?: BtsCell;
  avgRsrpDbm: number;
  avgRsrqDb?: number;
  distanceMeters?: number;
  isOvershoot?: boolean;
  kpi?: OssKpiData;
}

export interface EnrichedBadSpot extends BadSpot {
  distanceToServingMeters?: number;
  azimuthDeltaDeg?: number;
  lobeType?: 'MAIN_LOBE' | 'SIDE_LOBE' | 'BACK_LOBE';
  averageIsdMeters?: number;
  servingKpi?: OssKpiData;
  elevationProfile?: ElevationProfileData;
  pollutantCandidates: PollutantCandidate[];
  nearestFacingSites: Array<{
    siteId: string;
    azimuthDeg: number;
    distanceMeters: number;
    prbUtilPct?: number;
  }>;
}

export type RootCauseTag =
  | 'OVERSHOOT'
  | 'POLLUTANT_OVERLAP'
  | 'BACK_LOBE_SERVING'
  | 'CAPACITY_CONGESTION'
  | 'LOW_COVERAGE_GAP'
  | 'TERRAIN_OBSTRUCTION'
  | 'HIGH_INTERFERENCE_NI';

export interface SpotClassification {
  spotId: string;
  rootCauses: RootCauseTag[];
  primaryCause: RootCauseTag;
  isOvershoot: boolean; // jarak serving > 1.5 * ISD
  isCapacityIssue: boolean; // PRB > 80% dan THP rendah
  dominantPollutants: PollutantCandidate[];
}

export interface SpotFindingReport {
  spotId: string;
  category: BadSpotCategory;
  findings: string[];
  recommendations: string[];
}
