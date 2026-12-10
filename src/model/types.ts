export type AppMode = 'analyze' | 'edited';
export type LeftTab = 'logfile' | 'bts' | 'map';
export type WorkspaceView = 'split' | 'grid' | 'map-chart';
export type LogGridPanelState = 'expanded' | 'minimized' | 'closed';
export type PlayState = 'Siap' | 'Memutar' | 'Dijeda' | 'Mundur Cepat' | 'Maju Cepat';
export type PlaySpeed = '-4x' | '-2x' | '1x' | '2x' | '4x';
export type TechGroup = '2G' | '3G' | '4G' | '5G';
export type ThroughputSource = 'app' | 'phy';

export type SystemCode = 1 | 5 | 7 | 8 | 9; // 1=GSM, 5=UMTS, 7=LTE FDD, 8=LTE TDD, 9=5G NR

export type PlotParamKey =
  // 4G LTE
  | 'rsrp'
  | 'rsrq'
  | 'sinr'
  | 'thp_dl_app'
  | 'thp_dl_phy'
  | 'serving_band'
  | 'pci'
  // 3G UMTS
  | 'rscp'
  | 'ecno'
  | 'thp_dl_3g'
  // 2G GSM
  | 'rxlev'
  // 5G NR
  | 'nr_rsrp'
  | 'nr_rsrp_nth_best'
  | 'nr_rsrp_ss'
  | 'nr_sinr'
  | 'nr_thp_dl_app';

export interface ParamDefinition {
  key: PlotParamKey;
  label: string;
  shortLabel: string;
  tech: TechGroup;
  category?: string;
  unit: string;
  dataType: 'numeric' | 'categorical';
  sourceHint: string;
  experimental?: boolean;
}

export interface GpsRecord {
  timestampMs: number;
  timeStr: string;
  dateStr: string;
  lon: number;
  lat: number;
  altitude?: number;
  hasValidGps: boolean;
  rawLineIndex: number;
}

export interface NeighborCellMeas {
  cellType: number; // 0=serving, 1=listed/monitored, 2=detected
  carrier?: number;
  earfcn?: number;
  band?: string;
  pci: number;
  rssi?: number;
  rsrp?: number;
  rsrq?: number;
}

export interface CellMeasLteRecord {
  timestampMs: number;
  timeStr: string;
  system: 7;
  carrier?: number;
  earfcn?: number;
  band?: string;
  pci?: number;
  rssi?: number;
  rsrp?: number;
  rsrq?: number;
  neighbors: NeighborCellMeas[];
  headerCellCount?: number;
  parsedCellCount: number;
  rawLineIndex: number;
}

export interface CellMeasUmtsRecord {
  timestampMs: number;
  timeStr: string;
  system: 5;
  uarfcn?: number;
  sc?: number;
  rscp?: number;
  ecno?: number;
  rawLineIndex: number;
}

export interface CellMeasGsmRecord {
  timestampMs: number;
  timeStr: string;
  system: 1;
  arfcn?: number;
  bsic?: string;
  rxlev?: number;
  rawLineIndex: number;
}

export type NrRsrpCategory = 'SS-RSRP Serving Beam' | 'SS-RSRP Nth Best' | 'SS-RSRP';

export interface NrCellMeasBlock {
  cellType?: number; // 199=serving, 1000=neighbor/detected
  bandCode?: number;
  band?: string;
  nrarfcn?: number;
  pci?: number;
  beamSubtype?: number;
  ssRsrp?: number;
  ssRsrq?: number;
  ssSinr?: number;
  rssi?: number;
  isServingBeam: boolean;
  category: NrRsrpCategory;
}

export interface CellMeasNrRecord {
  timestampMs: number;
  timeStr: string;
  system: 9;
  band?: string;
  nrarfcn?: number;
  pci?: number;
  /** Nilai utama 5G RSRP: SS-RSRP Serving Beam (dBm) */
  ssRsrpServingBeam?: number;
  /** SS-RSRP Nth Best (dBm) */
  ssRsrpNthBest?: number;
  /** SS-RSRP (detected / neighbor cell terbaik, dBm) */
  ssRsrp?: number;
  ssRsrq?: number;
  /** SS-SINR dari blok Serving Beam (dB) */
  ssSinr?: number;
  rssi?: number;
  blocks: NrCellMeasBlock[];
  headerBlockCount?: number;
  fieldsPerBlock?: number;
  rawLineIndex: number;
}

export interface CiRecord {
  timestampMs: number;
  timeStr: string;
  system: number;
  carrierIndex?: number;
  sinr?: number;
  antennaSinrs?: number[];
  rawLineIndex: number;
}

export interface CqiRecord {
  timestampMs: number;
  timeStr: string;
  system: number;
  phyThroughputDlBps?: number;
  phyThroughputDlMbps?: number;
  cqi?: number;
  rawLineIndex: number;
}

export interface DrateRecord {
  timestampMs: number;
  timeStr: string;
  system?: number;
  appThroughputDlBps?: number;
  appThroughputDlMbps?: number;
  rawLineIndex: number;
}

export interface RlcRateRecord {
  timestampMs: number;
  timeStr: string;
  system: number;
  throughputDlBps?: number;
  throughputDlMbps?: number;
  rawLineIndex: number;
}

export interface GenericStage2Record {
  code: 'TAD' | 'HOI' | 'HOS' | 'HOA' | 'CHI' | 'MIMOMEAS' | 'PHRATE' | 'DEVI' | 'RRCSM';
  timestampMs: number;
  timeStr: string;
  system?: number;
  fields: string[];
  parsedSummary: Record<string, string | number | undefined>;
  rawLineIndex: number;
}

export interface DebugRecordSample {
  lineNumber: number;
  code: string;
  rawLine: string;
  parsed: Record<string, unknown>;
}

export interface ParsedNmfStats {
  totalLines: number;
  startDate: string;
  startTime: string;
  endTime: string;
  gpsCount: number;
  validGpsCount: number;
  minLon: number | null;
  maxLon: number | null;
  minLat: number | null;
  maxLat: number | null;
  recordCounts: Record<string, number>;
  cellmeasLteCount: number;
  cellmeasUmtsCount: number;
  cellmeasGsmCount: number;
  cellmeasNrCount: number;
  cqiCount: number;
  phrateCount: number;
  drateCount: number;
  ciCount: number;
  midnightRollovers: number;
  parseDurationMs: number;
}

export interface MergedSample {
  index: number; // 1-based trek index
  id: string;
  logfileId: string;
  logfileName: string;
  timestampMs: number;
  timestampIso: string;
  timeStr: string;
  dateStr: string;
  lon: number;
  lat: number;
  altitude?: number;
  hasValidGps: boolean;

  // 4G LTE
  earfcn?: number;
  servingBand?: string;
  pci?: number;
  rssi?: number;
  rsrp?: number;
  rsrq?: number;
  sinr?: number;
  phyThroughputDlMbps?: number;
  appThroughputDlMbps?: number;
  cqi?: number;
  ta?: number;
  neighbors: NeighborCellMeas[];

  // 3G UMTS
  uarfcn?: number;
  sc?: number;
  rscp?: number;
  ecno?: number;
  thpDl3gMbps?: number;

  // 2G GSM
  arfcn?: number;
  bsic?: string;
  rxlev?: number;

  // 5G NR
  nrBand?: string;
  nrArfcn?: number;
  nrPci?: number;
  /** Nilai utama 5G RSRP: SS-RSRP Serving Beam (dBm) */
  nrRsrp?: number;
  /** SS-RSRP Nth Best (dBm) */
  nrRsrpNthBest?: number;
  /** SS-RSRP detected / neighbor terbaik (dBm) */
  nrRsrpSs?: number;
  nrRsrq?: number;
  /** SS-SINR dari blok Serving Beam (dB) */
  nrSinr?: number;
  nrRssi?: number;
  /** APP THP 5G dari DRATE [6] (Mbps) */
  nrAppThroughputDlMbps?: number;
  nrBlocks?: NrCellMeasBlock[];

  // Editable user notes (Mode Edited)
  note?: string;
}

export interface ParsedNmfResult {
  fileName: string;
  fileSize: number;
  stats: ParsedNmfStats;
  samples: MergedSample[];
  debugSamples: DebugRecordSample[];
  stage2RecordCounts: Record<string, number>;
}

export interface LogFolder {
  id: string;
  name: string;
}

export interface LoadedLogFile {
  id: string;
  name: string;
  folderId: string;
  fileSize: number;
  visibleOnMap: boolean;
  stats: ParsedNmfStats;
  samples: MergedSample[];
  debugSamples: DebugRecordSample[];
  stage2RecordCounts: Record<string, number>;
  hasUnsavedChanges?: boolean;
}

export interface BtsCell {
  id: string;
  siteId: string;
  cellName: string;
  lat: number;
  lng: number;
  azimuth: number;
  beamWidth: number;
  antennaHeight?: number;
  tilt?: number;
  pci: number;
  earfcn?: number;
  band: string;
  tac?: string;
  enbId?: string;
  cellId: string;
  tech?: TechGroup;
}

export interface BtsMatchResult {
  cell: BtsCell;
  distanceMeters: number;
  bearingFromBts: number;
  azimuthDelta: number;
  isBackLobe: boolean;
  score: number;
  collisionCount: number;
}

export interface NeighborWithBts extends NeighborCellMeas {
  matchedBts?: BtsMatchResult;
}

export type PrimaryCompareOp = '<' | '<=' | '=' | '>' | '>=';
export type SecondaryCompareOp = '<' | '<=';

export interface ColorThreshold {
  id: string;
  label: string;
  description?: string;
  op1?: PrimaryCompareOp;
  val1?: number;
  hasAnd?: boolean;
  op2?: SecondaryCompareOp;
  val2?: number;
  min?: number; // legacy inclusive lower bound
  max?: number; // legacy exclusive upper bound
  categoryValue?: string;
  color: string;
}

export interface ColorSetConfig {
  paramKey: PlotParamKey;
  title: string;
  unit: string;
  mode: 'range' | 'category' | 'dynamic-pci';
  thresholds: ColorThreshold[];
}

export interface SavedColorSetPreset {
  id: string;
  name: string;
  colorSets: Record<PlotParamKey, ColorSetConfig>;
  createdAt: string;
  updatedAt: string;
}

export interface ActiveColorSetMeta {
  activePresetId: string | null;
  activePresetName: string | null;
  updatedAt: number;
}

export interface LegendBucket {
  id: string;
  label: string;
  color: string;
  count: number;
  percentage: number;
}

export interface MapBasemapOption {
  id: string;
  name: string;
  meta: string;
  url: string;
  attribution: string;
  maxZoom: number;
  category: 'online' | 'offline';
}
