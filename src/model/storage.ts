import {
  createDefaultColorSets,
  normalizeRangeThreshold,
  PRIMARY_COMPARE_OPS,
  SECONDARY_COMPARE_OPS,
} from './colorSets';
import { PARAM_CATALOG } from './paramCatalog';
import type {
  ActiveColorSetMeta,
  AppMode,
  ColorSetConfig,
  ColorThreshold,
  LeftTab,
  LogFolder,
  LogGridPanelState,
  PlaySpeed,
  PlotParamKey,
  PrimaryCompareOp,
  SavedColorSetPreset,
  SecondaryCompareOp,
  WorkspaceView,
} from './types';

const STORAGE_KEYS = {
  colorSets: 'dt_analyzer:color_sets:v1',
  colorSetPresets: 'dt_analyzer:color_set_presets:v1',
  activeColorSetMeta: 'dt_analyzer:active_color_set_meta:v1',
  nrLegendSyncFlag: 'dt_analyzer:nr_legend_sync:v1',
  rulePaletteMigrationV2: 'dt_analyzer:rule_palette_migration:v2',
  folders: 'dt_analyzer:folders:v1',
  basemap: 'dt_analyzer:basemap:v1',
  workspaceView: 'dt_analyzer:workspace_view:v1',
  sampleNotes: 'dt_analyzer:sample_notes:v1',
  sessionActivity: 'dt_analyzer:session_activity:v1',
  mapState: 'dt_analyzer:map_state:v1',
} as const;

const VALID_PRIMARY_OPS = new Set<string>(PRIMARY_COMPARE_OPS);
const VALID_SECONDARY_OPS = new Set<string>(SECONDARY_COMPARE_OPS);

export interface SessionActivityState {
  mode: AppMode;
  leftTab: LeftTab;
  selectedFolderId: string | null;
  activeLogfileId: string | null;
  activeParam: PlotParamKey | null;
  selectedSampleIndex: number | null;
  playSpeed: PlaySpeed;
  hasLogfiles: boolean;
  logGridState: LogGridPanelState;
}

export interface SavedMapState {
  center?: [number, number];
  zoom?: number;
  btsBandFilter: string;
  showNeighborLines: boolean;
  showLegend: boolean;
}

function readJson<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Abaikan error kuota / mode privat browser
  }
}

function sanitizeThreshold(
  raw: unknown,
  fallbackId: string,
  mode: ColorSetConfig['mode']
): ColorThreshold | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const color = typeof item.color === 'string' && item.color.trim() ? item.color : '#64748B';
  const label = typeof item.label === 'string' ? item.label : '';
  const id = typeof item.id === 'string' && item.id.trim() ? item.id : fallbackId;
  const threshold: ColorThreshold = { id, label, color };

  if (typeof item.description === 'string' && item.description.trim().length > 0) {
    threshold.description = item.description.trim();
  }
  if (typeof item.op1 === 'string' && VALID_PRIMARY_OPS.has(item.op1)) {
    threshold.op1 = item.op1 as PrimaryCompareOp;
  }
  if (typeof item.val1 === 'number' && Number.isFinite(item.val1)) {
    threshold.val1 = item.val1;
  }
  if (typeof item.hasAnd === 'boolean') {
    threshold.hasAnd = item.hasAnd;
  }
  if (typeof item.op2 === 'string' && VALID_SECONDARY_OPS.has(item.op2)) {
    threshold.op2 = item.op2 as SecondaryCompareOp;
  }
  if (typeof item.val2 === 'number' && Number.isFinite(item.val2)) {
    threshold.val2 = item.val2;
  }
  if (typeof item.min === 'number' && Number.isFinite(item.min)) {
    threshold.min = item.min;
  }
  if (typeof item.max === 'number' && Number.isFinite(item.max)) {
    threshold.max = item.max;
  }
  if (typeof item.categoryValue === 'string') {
    threshold.categoryValue = item.categoryValue;
  }

  return mode === 'range' ? normalizeRangeThreshold(threshold) : threshold;
}

function unwrapColorSetsSource(parsed: unknown): Record<string, unknown> | null {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  if (obj.colorSets && typeof obj.colorSets === 'object' && !Array.isArray(obj.colorSets)) {
    return obj.colorSets as Record<string, unknown>;
  }
  return obj;
}

export function extractColorSetImportPayload(
  parsed: unknown
): { name?: string; colorSets: Record<PlotParamKey, ColorSetConfig> } | null {
  const source = unwrapColorSetsSource(parsed);
  if (!source) return null;

  const defaults = createDefaultColorSets();
  let matchedCount = 0;
  for (const key of Object.keys(defaults) as PlotParamKey[]) {
    const saved = source[key];
    if (!saved || typeof saved !== 'object') continue;
    const cfg = saved as Record<string, unknown>;
    if (cfg.paramKey === key && cfg.mode === defaults[key].mode && Array.isArray(cfg.thresholds)) {
      matchedCount++;
    }
  }
  if (matchedCount === 0) return null;

  const rawObj = parsed as Record<string, unknown>;
  const name =
    typeof rawObj.name === 'string' && rawObj.name.trim().length > 0
      ? rawObj.name.trim()
      : undefined;

  return {
    name,
    colorSets: sanitizeColorSetsRecord(source),
  };
}

export function sanitizeColorSetsRecord(
  parsed: unknown
): Record<PlotParamKey, ColorSetConfig> {
  const defaults = createDefaultColorSets();
  const record = unwrapColorSetsSource(parsed);
  if (!record) return defaults;

  const result = structuredClone(defaults);
  for (const key of Object.keys(defaults) as PlotParamKey[]) {
    const saved = record[key];
    if (!saved || typeof saved !== 'object') continue;
    const cfg = saved as Record<string, unknown>;
    if (cfg.paramKey !== key || cfg.mode !== defaults[key].mode) continue;
    if (!Array.isArray(cfg.thresholds)) continue;

    const validThresholds = cfg.thresholds
      .map((t, idx) => sanitizeThreshold(t, `${key}-saved-${idx}`, defaults[key].mode))
      .filter((t): t is ColorThreshold => t !== null);

    result[key] = {
      ...defaults[key],
      thresholds: validThresholds,
    };
  }
  return result;
}

export function sanitizeSavedColorSetPresets(raw: unknown): SavedColorSetPreset[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedColorSetPreset[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!name) continue;
    const rawId = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `cs-${i + 1}`;
    if (seenIds.has(rawId)) continue;
    seenIds.add(rawId);

    const nowIso = new Date().toISOString();
    const createdAt =
      typeof obj.createdAt === 'string' && obj.createdAt.trim() ? obj.createdAt : nowIso;
    const updatedAt =
      typeof obj.updatedAt === 'string' && obj.updatedAt.trim() ? obj.updatedAt : createdAt;

    out.push({
      id: rawId,
      name,
      colorSets: sanitizeColorSetsRecord(obj.colorSets),
      createdAt,
      updatedAt,
    });
  }
  return out;
}

export function hasSavedColorSetsInLocalStorage(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return Boolean(window.localStorage.getItem(STORAGE_KEYS.colorSets));
  } catch {
    return false;
  }
}

export function cloneThresholdsWithPrefix(
  thresholds: ColorThreshold[],
  prefix: string
): ColorThreshold[] {
  return thresholds.map((t, idx) => ({
    ...t,
    id: `${prefix}-${idx + 1}`,
  }));
}

export function applyNrLegendSyncFrom4g(
  sets: Record<PlotParamKey, ColorSetConfig>
): Record<PlotParamKey, ColorSetConfig> {
  const defaults = createDefaultColorSets();
  const next = structuredClone(sets);
  next.nr_rsrp = {
    ...next.nr_rsrp,
    thresholds: cloneThresholdsWithPrefix(next.rsrp.thresholds, 'nrrsrp'),
  };
  next.nr_rsrp_nth_best = {
    ...next.nr_rsrp_nth_best,
    thresholds: cloneThresholdsWithPrefix(next.rsrp.thresholds, 'nrrsrpnb'),
  };
  next.nr_rsrp_ss = {
    ...next.nr_rsrp_ss,
    thresholds: cloneThresholdsWithPrefix(next.rsrp.thresholds, 'nrrsrpss'),
  };
  next.nr_sinr = {
    ...next.nr_sinr,
    thresholds: cloneThresholdsWithPrefix(next.sinr.thresholds, 'nrsinr'),
  };
  next.nr_thp_dl_app = structuredClone(defaults.nr_thp_dl_app);
  return next;
}

const RULE_PALETTE_MIGRATION_KEYS: PlotParamKey[] = [
  'rsrp',
  'nr_rsrp',
  'nr_rsrp_nth_best',
  'nr_rsrp_ss',
  'sinr',
  'nr_sinr',
  'thp_dl_app',
  'thp_dl_phy',
  'nr_thp_dl_app',
];

function isRulePaletteV2Migrated(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return true;
    return window.localStorage.getItem(STORAGE_KEYS.rulePaletteMigrationV2) === '1';
  } catch {
    return true;
  }
}

function markRulePaletteV2Migrated(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEYS.rulePaletteMigrationV2, '1');
    window.localStorage.setItem(STORAGE_KEYS.nrLegendSyncFlag, '1');
  } catch {
    // Abaikan error penyimpanan
  }
}

export function applyRulePaletteV2Defaults(
  sets: Record<PlotParamKey, ColorSetConfig>
): Record<PlotParamKey, ColorSetConfig> {
  const defaults = createDefaultColorSets();
  const next = structuredClone(sets);
  for (const key of RULE_PALETTE_MIGRATION_KEYS) {
    next[key] = structuredClone(defaults[key]);
  }
  return next;
}

export function loadSavedColorSets(): Record<PlotParamKey, ColorSetConfig> {
  const parsed = readJson<Record<string, unknown>>(STORAGE_KEYS.colorSets);
  if (!parsed) {
    return createDefaultColorSets();
  }

  let sets = sanitizeColorSetsRecord(parsed);
  if (!isRulePaletteV2Migrated()) {
    sets = applyRulePaletteV2Defaults(sets);
    writeJson(STORAGE_KEYS.colorSets, sets);
    const prevMeta = loadActiveColorSetMeta();
    saveActiveColorSetMeta({
      activePresetId: prevMeta.activePresetId,
      activePresetName: prevMeta.activePresetName,
      updatedAt: Date.now(),
    });
    markRulePaletteV2Migrated();
  }
  return sets;
}

export function saveColorSets(colorSets: Record<PlotParamKey, ColorSetConfig>): void {
  writeJson(STORAGE_KEYS.colorSets, colorSets);
  markRulePaletteV2Migrated();
}

export function loadSavedColorSetPresets(): SavedColorSetPreset[] {
  const parsed = readJson<unknown>(STORAGE_KEYS.colorSetPresets);
  return sanitizeSavedColorSetPresets(parsed);
}

export function saveColorSetPresets(presets: SavedColorSetPreset[]): void {
  writeJson(STORAGE_KEYS.colorSetPresets, presets);
}

export function loadActiveColorSetMeta(): ActiveColorSetMeta {
  const fallback: ActiveColorSetMeta = {
    activePresetId: null,
    activePresetName: null,
    updatedAt: 0,
  };
  const parsed = readJson<Record<string, unknown>>(STORAGE_KEYS.activeColorSetMeta);
  if (!parsed || typeof parsed !== 'object') return fallback;

  return {
    activePresetId:
      typeof parsed.activePresetId === 'string' && parsed.activePresetId.trim().length > 0
        ? parsed.activePresetId.trim()
        : null,
    activePresetName:
      typeof parsed.activePresetName === 'string' && parsed.activePresetName.trim().length > 0
        ? parsed.activePresetName.trim()
        : null,
    updatedAt:
      typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
        ? parsed.updatedAt
        : 0,
  };
}

export function saveActiveColorSetMeta(meta: ActiveColorSetMeta): void {
  writeJson(STORAGE_KEYS.activeColorSetMeta, meta);
}

export function loadSavedFolders(fallback: LogFolder[]): LogFolder[] {
  const parsed = readJson<unknown>(STORAGE_KEYS.folders);
  if (!Array.isArray(parsed)) return fallback;
  const valid = parsed.filter(
    (item): item is LogFolder =>
      !!item &&
      typeof item === 'object' &&
      typeof (item as LogFolder).id === 'string' &&
      typeof (item as LogFolder).name === 'string' &&
      (item as LogFolder).id.trim().length > 0 &&
      (item as LogFolder).name.trim().length > 0
  );
  return valid.length > 0 ? valid : fallback;
}

export function saveFolders(folders: LogFolder[]): void {
  writeJson(STORAGE_KEYS.folders, folders);
}

export function loadSavedBasemapId(validIds: string[], fallback: string): string {
  const parsed = readJson<unknown>(STORAGE_KEYS.basemap);
  if (typeof parsed === 'string' && validIds.includes(parsed)) {
    return parsed;
  }
  return fallback;
}

export function saveBasemapId(basemapId: string): void {
  writeJson(STORAGE_KEYS.basemap, basemapId);
}

export function loadSavedWorkspaceView(fallback: WorkspaceView): WorkspaceView {
  const parsed = readJson<unknown>(STORAGE_KEYS.workspaceView);
  if (parsed === 'split' || parsed === 'grid' || parsed === 'map-chart') {
    return parsed;
  }
  return fallback;
}

export function saveWorkspaceView(view: WorkspaceView): void {
  writeJson(STORAGE_KEYS.workspaceView, view);
}

function buildFileNotesKey(fileName: string, fileSize: number): string {
  return `${fileName}::${fileSize}`;
}

export function loadSampleNotesForFile(
  fileName: string,
  fileSize: number
): Record<number, string> {
  const all = readJson<Record<string, Record<string, string>>>(STORAGE_KEYS.sampleNotes);
  if (!all || typeof all !== 'object') return {};
  const fileNotes = all[buildFileNotesKey(fileName, fileSize)];
  if (!fileNotes || typeof fileNotes !== 'object') return {};

  const out: Record<number, string> = {};
  for (const [idxStr, note] of Object.entries(fileNotes)) {
    const idx = Number(idxStr);
    if (Number.isInteger(idx) && typeof note === 'string' && note.length > 0) {
      out[idx] = note;
    }
  }
  return out;
}

export function saveSampleNoteForFile(
  fileName: string,
  fileSize: number,
  sampleIndex: number,
  note: string
): void {
  const all = readJson<Record<string, Record<string, string>>>(STORAGE_KEYS.sampleNotes) ?? {};
  const fileKey = buildFileNotesKey(fileName, fileSize);
  const current = { ...(all[fileKey] ?? {}) };

  if (note.length === 0) {
    delete current[String(sampleIndex)];
  } else {
    current[String(sampleIndex)] = note;
  }

  if (Object.keys(current).length === 0) {
    delete all[fileKey];
  } else {
    all[fileKey] = current;
  }

  writeJson(STORAGE_KEYS.sampleNotes, all);
}

const VALID_PARAM_KEYS = new Set<string>(PARAM_CATALOG.map((p) => p.key));
const VALID_PLAY_SPEEDS = new Set<PlaySpeed>(['-4x', '-2x', '1x', '2x', '4x']);

export function loadSessionActivity(): SessionActivityState {
  const fallback: SessionActivityState = {
    mode: 'analyze',
    leftTab: 'logfile',
    selectedFolderId: null,
    activeLogfileId: null,
    activeParam: null,
    selectedSampleIndex: null,
    playSpeed: '1x',
    hasLogfiles: false,
    logGridState: 'expanded',
  };
  const parsed = readJson<Record<string, unknown>>(STORAGE_KEYS.sessionActivity);
  if (!parsed || typeof parsed !== 'object') return fallback;

  const mode: AppMode = parsed.mode === 'edited' ? 'edited' : 'analyze';
  const leftTab: LeftTab =
    parsed.leftTab === 'bts' || parsed.leftTab === 'map' ? parsed.leftTab : 'logfile';
  const selectedFolderId =
    typeof parsed.selectedFolderId === 'string' ? parsed.selectedFolderId : null;
  const activeLogfileId =
    typeof parsed.activeLogfileId === 'string' ? parsed.activeLogfileId : null;
  const activeParam: PlotParamKey | null =
    typeof parsed.activeParam === 'string' && VALID_PARAM_KEYS.has(parsed.activeParam)
      ? (parsed.activeParam as PlotParamKey)
      : null;
  const selectedSampleIndex =
    typeof parsed.selectedSampleIndex === 'number' &&
    Number.isInteger(parsed.selectedSampleIndex) &&
    parsed.selectedSampleIndex > 0
      ? parsed.selectedSampleIndex
      : null;
  const playSpeed: PlaySpeed =
    typeof parsed.playSpeed === 'string' && VALID_PLAY_SPEEDS.has(parsed.playSpeed as PlaySpeed)
      ? (parsed.playSpeed as PlaySpeed)
      : '1x';
  const hasLogfiles = parsed.hasLogfiles === true;
  const logGridState: LogGridPanelState =
    parsed.logGridState === 'minimized' || parsed.logGridState === 'closed'
      ? parsed.logGridState
      : 'expanded';

  return {
    mode,
    leftTab,
    selectedFolderId,
    activeLogfileId,
    activeParam,
    selectedSampleIndex,
    playSpeed,
    hasLogfiles,
    logGridState,
  };
}

export function saveSessionActivity(state: SessionActivityState): void {
  writeJson(STORAGE_KEYS.sessionActivity, state);
}

export function loadSavedMapState(): SavedMapState {
  const fallback: SavedMapState = {
    btsBandFilter: 'ALL',
    showNeighborLines: true,
    showLegend: true,
  };
  const parsed = readJson<Record<string, unknown>>(STORAGE_KEYS.mapState);
  if (!parsed || typeof parsed !== 'object') return fallback;

  let center: [number, number] | undefined;
  if (
    Array.isArray(parsed.center) &&
    parsed.center.length === 2 &&
    typeof parsed.center[0] === 'number' &&
    typeof parsed.center[1] === 'number' &&
    Number.isFinite(parsed.center[0]) &&
    Number.isFinite(parsed.center[1])
  ) {
    center = [parsed.center[0], parsed.center[1]];
  }

  const zoom =
    typeof parsed.zoom === 'number' && Number.isFinite(parsed.zoom) ? parsed.zoom : undefined;

  return {
    center,
    zoom,
    btsBandFilter:
      typeof parsed.btsBandFilter === 'string' && parsed.btsBandFilter.trim().length > 0
        ? parsed.btsBandFilter
        : 'ALL',
    showNeighborLines:
      typeof parsed.showNeighborLines === 'boolean' ? parsed.showNeighborLines : true,
    showLegend: typeof parsed.showLegend === 'boolean' ? parsed.showLegend : true,
  };
}

export function saveMapState(patch: Partial<SavedMapState>): void {
  const current = loadSavedMapState();
  writeJson(STORAGE_KEYS.mapState, { ...current, ...patch });
}

