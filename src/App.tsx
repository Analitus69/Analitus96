import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { matchSampleServingAndNeighbors } from './bts/btsMatcher';
import {
  buildBtsCellsFromTable,
  parseBtsFile,
  parseBtsText,
  type BtsColumnMapping,
  type RawBtsTable,
} from './bts/btsParser';
import { AlatPlayToolbar } from './components/AlatPlayToolbar';
import { BtsMappingDialog } from './components/BtsMappingDialog';
import { ColorSetDialog } from './components/ColorSetDialog';
import { DebugRecordModal } from './components/DebugRecordModal';
import { LeftSidebar } from './components/LeftSidebar';
import { LogGridTable } from './components/LogGridTable';
import { ServingInfoPanel } from './components/ServingInfoPanel';
import { TopHeader } from './components/TopHeader';
import { DriveTestMap } from './map/DriveTestMap';
import { getParamDefinition, MAP_BASEMAPS } from './model/paramCatalog';
import {
  loadWorkspaceActiveColorSetMeta,
  loadWorkspaceBts,
  loadWorkspaceColorSetPresets,
  loadWorkspaceColorSets,
  loadWorkspaceLogfiles,
  saveWorkspaceActiveColorSetMeta,
  saveWorkspaceBts,
  saveWorkspaceColorSetPresets,
  saveWorkspaceColorSets,
  saveWorkspaceLogfiles,
} from './model/sessionDb';
import {
  cloneThresholdsWithPrefix,
  hasSavedColorSetsInLocalStorage,
  loadActiveColorSetMeta,
  loadSampleNotesForFile,
  loadSavedBasemapId,
  loadSavedColorSetPresets,
  loadSavedColorSets,
  loadSavedFolders,
  loadSavedWorkspaceView,
  loadSessionActivity,
  sanitizeColorSetsRecord,
  sanitizeSavedColorSetPresets,
  saveActiveColorSetMeta,
  saveBasemapId,
  saveColorSetPresets,
  saveColorSets,
  saveFolders,
  saveSampleNoteForFile,
  saveSessionActivity,
  saveWorkspaceView,
} from './model/storage';
import type {
  ActiveColorSetMeta,
  AppMode,
  BtsCell,
  ColorSetConfig,
  LeftTab,
  LoadedLogFile,
  LogFolder,
  LogGridPanelState,
  PlaySpeed,
  PlayState,
  PlotParamKey,
  SavedColorSetPreset,
  WorkspaceView,
} from './model/types';
import { DEFAULT_NMF_FIELD_MAP } from './parser/fieldMap';
import type { NmfWorkerRequest, NmfWorkerResponse } from './parser/nmfWorker';
import {
  generateHalfMarathonFixtureNmf,
  SAMPLE_GORONTALO_BTS_CSV,
} from './parser/sampleNmfGenerator';

const INITIAL_FOLDERS: LogFolder[] = [
  { id: 'folder-default', name: 'drive-test/' },
];

export default function App() {
  // Pulihkan kondisi aktivitas terakhir dari sesi sebelumnya
  const initialActivityRef = useRef(loadSessionActivity());
  const initialActivity = initialActivityRef.current;

  const [mode, setMode] = useState<AppMode>(initialActivity.mode);
  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>(() =>
    loadSavedWorkspaceView('split')
  );
  const [logGridState, setLogGridState] = useState<LogGridPanelState>(
    initialActivity.logGridState
  );
  const [isMobileRailOpen, setIsMobileRailOpen] = useState(false);

  const [leftTab, setLeftTab] = useState<LeftTab>(initialActivity.leftTab);
  const [folders, setFolders] = useState<LogFolder[]>(() => loadSavedFolders(INITIAL_FOLDERS));
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(
    initialActivity.selectedFolderId
  );

  const [logfiles, setLogfiles] = useState<LoadedLogFile[]>([]);
  const [activeLogfileId, setActiveLogfileId] = useState<string | null>(
    initialActivity.activeLogfileId
  );
  const [activeParam, setActiveParam] = useState<PlotParamKey | null>(initialActivity.activeParam);

  const [btsCells, setBtsCells] = useState<BtsCell[]>([]);
  const [btsFileName, setBtsFileName] = useState<string | null>(null);
  const [pendingBtsTable, setPendingBtsTable] = useState<RawBtsTable | null>(null);

  const [isSessionHydrated, setIsSessionHydrated] = useState<boolean>(false);
  const isRestoringSession = !isSessionHydrated && initialActivity.hasLogfiles;

  const [activeBasemapId, setActiveBasemapId] = useState<string>(() =>
    loadSavedBasemapId(
      MAP_BASEMAPS.map((b) => b.id),
      MAP_BASEMAPS[0].id
    )
  );
  // Cek status penyimpanan Color Set lokal SEBELUM inisialisasi agar fallback IndexedDB tidak terblokir
  const hadLocalColorSetsRef = useRef<boolean>(hasSavedColorSetsInLocalStorage());
  const userModifiedColorSetsRef = useRef<boolean>(false);

  const [colorSets, setColorSets] = useState<Record<PlotParamKey, ColorSetConfig>>(() =>
    loadSavedColorSets()
  );
  // Baca meta SETELAH loadSavedColorSets agar timestamp migrasi v2 langsung terbaca
  const initialColorSetMetaRef = useRef<ActiveColorSetMeta>(loadActiveColorSetMeta());
  const [savedColorSetPresets, setSavedColorSetPresets] = useState<SavedColorSetPreset[]>(() =>
    loadSavedColorSetPresets()
  );
  const [activeColorSetPresetId, setActiveColorSetPresetId] = useState<string | null>(
    () => initialColorSetMetaRef.current.activePresetId
  );

  const savedPresetsRef = useRef(savedColorSetPresets);
  savedPresetsRef.current = savedColorSetPresets;
  const activePresetIdRef = useRef(activeColorSetPresetId);
  activePresetIdRef.current = activeColorSetPresetId;

  // Playback & sampel terpilih
  const [selectedSampleIndex, setSelectedSampleIndex] = useState<number | null>(
    initialActivity.selectedSampleIndex
  );
  const [playState, setPlayState] = useState<PlayState>('Siap');
  const [playSpeed, setPlaySpeed] = useState<PlaySpeed>(initialActivity.playSpeed);

  // Pulihkan logfile, BTS, Color Set terakhir dipakai, & daftar Color Set tersimpan dari IndexedDB
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [
          savedLogfiles,
          savedBts,
          savedDbColorSets,
          savedDbPresets,
          savedDbMeta,
        ] = await Promise.all([
          loadWorkspaceLogfiles(),
          loadWorkspaceBts(),
          loadWorkspaceColorSets(),
          loadWorkspaceColorSetPresets(),
          loadWorkspaceActiveColorSetMeta(),
        ]);
        if (cancelled) return;

        // 1. Reconcile daftar Color Set tersimpan (localStorage + IndexedDB)
        let mergedPresets = savedPresetsRef.current;
        if (savedDbPresets && savedDbPresets.length > 0) {
          const cleanDbPresets = sanitizeSavedColorSetPresets(savedDbPresets);
          if (mergedPresets.length === 0) {
            mergedPresets = cleanDbPresets;
          } else {
            const byId = new Map<string, SavedColorSetPreset>();
            for (const p of mergedPresets) byId.set(p.id, p);
            for (const p of cleanDbPresets) {
              const existing = byId.get(p.id);
              if (!existing || p.updatedAt > existing.updatedAt) {
                byId.set(p.id, p);
              }
            }
            mergedPresets = Array.from(byId.values()).sort((a, b) =>
              b.updatedAt.localeCompare(a.updatedAt)
            );
          }
          setSavedColorSetPresets(mergedPresets);
          saveColorSetPresets(mergedPresets);
          void saveWorkspaceColorSetPresets(mergedPresets);
        }

        // 2. Pulihkan Color Set terakhir dipakai bila localStorage kosong atau IndexedDB lebih baru
        if (!userModifiedColorSetsRef.current && savedDbColorSets) {
          const dbUpdatedAt = savedDbMeta?.updatedAt ?? 0;
          const localUpdatedAt = initialColorSetMetaRef.current.updatedAt;
          const shouldRestoreFromDb =
            !hadLocalColorSetsRef.current || dbUpdatedAt > localUpdatedAt;

          if (shouldRestoreFromDb) {
            const restored = sanitizeColorSetsRecord(savedDbColorSets);
            const restoredPresetId =
              savedDbMeta?.activePresetId &&
              mergedPresets.some((p) => p.id === savedDbMeta.activePresetId)
                ? savedDbMeta.activePresetId
                : null;
            const restoredPresetName =
              restoredPresetId !== null
                ? (mergedPresets.find((p) => p.id === restoredPresetId)?.name ?? null)
                : null;
            const restoredMeta: ActiveColorSetMeta = {
              activePresetId: restoredPresetId,
              activePresetName: restoredPresetName,
              updatedAt: Math.max(dbUpdatedAt, Date.now()),
            };
            setColorSets(restored);
            setActiveColorSetPresetId(restoredPresetId);
            saveColorSets(restored);
            saveActiveColorSetMeta(restoredMeta);
            void saveWorkspaceColorSets(restored);
            void saveWorkspaceActiveColorSetMeta(restoredMeta);
          } else if (
            activePresetIdRef.current &&
            !mergedPresets.some((p) => p.id === activePresetIdRef.current)
          ) {
            setActiveColorSetPresetId(null);
          }
        } else if (
          activePresetIdRef.current &&
          !mergedPresets.some((p) => p.id === activePresetIdRef.current)
        ) {
          setActiveColorSetPresetId(null);
        }

        if (savedLogfiles.length > 0 && latestLogfilesRef.current.length === 0) {
          const hydratedLogfiles = savedLogfiles.map((lf) => {
            const savedNotes = loadSampleNotesForFile(lf.name, lf.fileSize);
            if (Object.keys(savedNotes).length === 0) return lf;
            return {
              ...lf,
              samples: lf.samples.map((s) =>
                savedNotes[s.index] !== undefined ? { ...s, note: savedNotes[s.index] } : s
              ),
            };
          });
          setLogfiles(hydratedLogfiles);

          const savedActive = hydratedLogfiles.find(
            (lf) => lf.id === initialActivity.activeLogfileId
          );
          const resolvedActive = savedActive ?? hydratedLogfiles[0];
          setActiveLogfileId(resolvedActive.id);

          const hasSavedSample =
            initialActivity.selectedSampleIndex !== null &&
            resolvedActive.samples.some((s) => s.index === initialActivity.selectedSampleIndex);
          setSelectedSampleIndex(
            hasSavedSample
              ? initialActivity.selectedSampleIndex
              : resolvedActive.samples.length > 0
                ? resolvedActive.samples[0].index
                : null
          );
        } else if (latestLogfilesRef.current.length === 0) {
          setActiveLogfileId(null);
          setSelectedSampleIndex(null);
        }

        if (savedBts.cells.length > 0) {
          setBtsCells((prev) => (prev.length > 0 ? prev : savedBts.cells));
          setBtsFileName((prev) => prev ?? savedBts.fileName);
        }
      } finally {
        if (!cancelled) {
          setIsSessionHydrated(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialActivity]);

  // Simpan otomatis semua threshold parameter ke localStorage + IndexedDB saat sesi sudah siap
  useEffect(() => {
    if (!isSessionHydrated) return;
    saveColorSets(colorSets);
    void saveWorkspaceColorSets(colorSets);
  }, [colorSets, isSessionHydrated]);

  useEffect(() => {
    if (!isSessionHydrated) return;
    saveColorSetPresets(savedColorSetPresets);
    void saveWorkspaceColorSetPresets(savedColorSetPresets);
  }, [savedColorSetPresets, isSessionHydrated]);

  useEffect(() => {
    saveFolders(folders);
  }, [folders]);

  useEffect(() => {
    saveBasemapId(activeBasemapId);
  }, [activeBasemapId]);

  useEffect(() => {
    saveWorkspaceView(workspaceView);
  }, [workspaceView]);

  useEffect(() => {
    if (!isSessionHydrated) return;
    saveSessionActivity({
      mode,
      leftTab,
      selectedFolderId,
      activeLogfileId,
      activeParam,
      selectedSampleIndex,
      playSpeed,
      hasLogfiles: logfiles.length > 0,
      logGridState,
    });
  }, [
    isSessionHydrated,
    mode,
    leftTab,
    selectedFolderId,
    activeLogfileId,
    activeParam,
    selectedSampleIndex,
    playSpeed,
    logfiles.length,
    logGridState,
  ]);

  // Simpan otomatis logfile & BTS ke IndexedDB (debounced + flush saat pagehide)
  const latestLogfilesRef = useRef(logfiles);
  latestLogfilesRef.current = logfiles;

  useEffect(() => {
    if (!isSessionHydrated) return;
    const timer = window.setTimeout(() => {
      void saveWorkspaceLogfiles(latestLogfilesRef.current);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [logfiles, isSessionHydrated]);

  useEffect(() => {
    if (!isSessionHydrated) return;
    const flushLogfiles = () => {
      void saveWorkspaceLogfiles(latestLogfilesRef.current);
    };
    window.addEventListener('pagehide', flushLogfiles);
    return () => window.removeEventListener('pagehide', flushLogfiles);
  }, [isSessionHydrated]);

  useEffect(() => {
    if (!isSessionHydrated) return;
    void saveWorkspaceBts(btsCells, btsFileName);
  }, [btsCells, btsFileName, isSessionHydrated]);

  const persistActiveColorSetNow = useCallback(
    (
      nextColorSets: Record<PlotParamKey, ColorSetConfig>,
      presetId: string | null,
      presetName: string | null
    ) => {
      userModifiedColorSetsRef.current = true;
      const meta: ActiveColorSetMeta = {
        activePresetId: presetId,
        activePresetName: presetName,
        updatedAt: Date.now(),
      };
      saveColorSets(nextColorSets);
      saveActiveColorSetMeta(meta);
      void saveWorkspaceColorSets(nextColorSets);
      void saveWorkspaceActiveColorSetMeta(meta);
    },
    []
  );

  const handleUpdateParamColorSet = useCallback(
    (paramKey: PlotParamKey, config: ColorSetConfig) => {
      setColorSets((prev) => {
        const next: Record<PlotParamKey, ColorSetConfig> = {
          ...prev,
          [paramKey]: structuredClone(config),
        };
        // Samakan otomatis range legend 5G RSRP & SINR saat pengaturan 4G RSRP / SINR diubah
        if (paramKey === 'rsrp') {
          next.nr_rsrp = {
            ...next.nr_rsrp,
            thresholds: cloneThresholdsWithPrefix(config.thresholds, 'nrrsrp'),
          };
          next.nr_rsrp_nth_best = {
            ...next.nr_rsrp_nth_best,
            thresholds: cloneThresholdsWithPrefix(config.thresholds, 'nrrsrpnb'),
          };
          next.nr_rsrp_ss = {
            ...next.nr_rsrp_ss,
            thresholds: cloneThresholdsWithPrefix(config.thresholds, 'nrrsrpss'),
          };
        } else if (paramKey === 'sinr') {
          next.nr_sinr = {
            ...next.nr_sinr,
            thresholds: cloneThresholdsWithPrefix(config.thresholds, 'nrsinr'),
          };
        }
        const currentPreset = savedPresetsRef.current.find(
          (p) => p.id === activePresetIdRef.current
        );
        persistActiveColorSetNow(
          next,
          currentPreset ? currentPreset.id : null,
          currentPreset ? currentPreset.name : null
        );
        return next;
      });
    },
    [persistActiveColorSetNow]
  );

  // Parsing Web Worker & dialog
  const [parsingStatus, setParsingStatus] = useState<{
    fileName: string;
    percent: number;
  } | null>(null);
  const [isColorSetOpen, setIsColorSetOpen] = useState(false);
  const [isDebugModalOpen, setIsDebugModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const nmfInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const handleSaveColorSetPreset = useCallback(
    (name: string, setsToSave: Record<PlotParamKey, ColorSetConfig>): SavedColorSetPreset => {
      const cleanName = name.trim();
      const nowIso = new Date().toISOString();
      const clonedSets = structuredClone(setsToSave);
      const existing = savedPresetsRef.current.find(
        (p) => p.name.trim().toLowerCase() === cleanName.toLowerCase()
      );

      let savedPreset: SavedColorSetPreset;
      let nextPresets: SavedColorSetPreset[];

      if (existing) {
        savedPreset = {
          ...existing,
          name: cleanName,
          colorSets: clonedSets,
          updatedAt: nowIso,
        };
        nextPresets = [
          savedPreset,
          ...savedPresetsRef.current.filter((p) => p.id !== existing.id),
        ];
      } else {
        savedPreset = {
          id: `cs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: cleanName,
          colorSets: clonedSets,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        nextPresets = [savedPreset, ...savedPresetsRef.current];
      }

      setSavedColorSetPresets(nextPresets);
      saveColorSetPresets(nextPresets);
      void saveWorkspaceColorSetPresets(nextPresets);

      setColorSets(clonedSets);
      setActiveColorSetPresetId(savedPreset.id);
      persistActiveColorSetNow(clonedSets, savedPreset.id, savedPreset.name);
      showToast(`Color Set "${savedPreset.name}" tersimpan & aktif.`);
      return savedPreset;
    },
    [persistActiveColorSetNow, showToast]
  );

  const handleLoadColorSetPreset = useCallback(
    (presetId: string) => {
      const target = savedPresetsRef.current.find((p) => p.id === presetId);
      if (!target) return;
      const clonedSets = structuredClone(target.colorSets);
      setColorSets(clonedSets);
      setActiveColorSetPresetId(target.id);
      persistActiveColorSetNow(clonedSets, target.id, target.name);
      showToast(`Color Set "${target.name}" berhasil dimuat.`);
    },
    [persistActiveColorSetNow, showToast]
  );

  const handleDeleteColorSetPreset = useCallback(
    (presetId: string) => {
      const target = savedPresetsRef.current.find((p) => p.id === presetId);
      if (!target) return;
      const nextPresets = savedPresetsRef.current.filter((p) => p.id !== presetId);
      setSavedColorSetPresets(nextPresets);
      saveColorSetPresets(nextPresets);
      void saveWorkspaceColorSetPresets(nextPresets);

      if (activePresetIdRef.current === presetId) {
        setActiveColorSetPresetId(null);
        const meta: ActiveColorSetMeta = {
          activePresetId: null,
          activePresetName: null,
          updatedAt: Date.now(),
        };
        saveActiveColorSetMeta(meta);
        void saveWorkspaceActiveColorSetMeta(meta);
      }
      showToast(`Color Set "${target.name}" dihapus.`);
    },
    [showToast]
  );

  const handleImportColorSets = useCallback(
    (imported: Record<PlotParamKey, ColorSetConfig>, importedName?: string) => {
      const next = structuredClone(imported);
      setColorSets(next);
      setActiveColorSetPresetId(null);
      persistActiveColorSetNow(next, null, importedName ?? null);
      showToast(
        importedName
          ? `Color Set "${importedName}" dari file berhasil dimuat & disimpan.`
          : 'Semua pengaturan Color Set dari file berhasil dimuat & disimpan.'
      );
    },
    [persistActiveColorSetNow, showToast]
  );

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  // Inisialisasi Web Worker untuk parsing .nmf non-blocking
  const getWorker = useCallback((): Worker => {
    if (!workerRef.current) {
      workerRef.current = new Worker(
        new URL('./parser/nmfWorker.ts', import.meta.url),
        { type: 'module' }
      );
    }
    return workerRef.current;
  }, []);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  const parseViaWorker = useCallback(
    (payload: { file?: File; rawText?: string; fileName: string; folderId: string }) => {
      return new Promise<LoadedLogFile>((resolve, reject) => {
        const worker = getWorker();
        const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const logfileId = `lf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

        setParsingStatus({ fileName: payload.fileName, percent: 2 });

        const handleMessage = (event: MessageEvent<NmfWorkerResponse>) => {
          const msg = event.data;
          if (msg.requestId !== requestId) return;

          if (msg.type === 'progress') {
            setParsingStatus({ fileName: payload.fileName, percent: msg.percent });
          } else if (msg.type === 'complete') {
            worker.removeEventListener('message', handleMessage);
            setParsingStatus(null);
            const savedNotes = loadSampleNotesForFile(msg.result.fileName, msg.result.fileSize);
            const hasSavedNotes = Object.keys(savedNotes).length > 0;
            const samplesWithNotes = hasSavedNotes
              ? msg.result.samples.map((s) =>
                  savedNotes[s.index] !== undefined ? { ...s, note: savedNotes[s.index] } : s
                )
              : msg.result.samples;
            const loaded: LoadedLogFile = {
              id: logfileId,
              name: msg.result.fileName,
              folderId: payload.folderId,
              fileSize: msg.result.fileSize,
              visibleOnMap: true,
              stats: msg.result.stats,
              samples: samplesWithNotes,
              debugSamples: msg.result.debugSamples,
              stage2RecordCounts: msg.result.stage2RecordCounts,
            };
            resolve(loaded);
          } else if (msg.type === 'error') {
            worker.removeEventListener('message', handleMessage);
            setParsingStatus(null);
            reject(new Error(msg.message));
          }
        };

        worker.addEventListener('message', handleMessage);

        const req: NmfWorkerRequest = {
          requestId,
          logfileId,
          file: payload.file,
          rawText: payload.rawText,
          fileName: payload.fileName,
          fieldMap: DEFAULT_NMF_FIELD_MAP,
        };
        worker.postMessage(req);
      });
    },
    [getWorker]
  );

  // Upload satu atau lebih file .nmf (tombol + atau drag & drop)
  const handleUploadNmfFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const targetFolderId = selectedFolderId ?? folders[0].id;
      let lastLoaded: LoadedLogFile | null = null;

      for (const file of files) {
        try {
          const loaded = await parseViaWorker({
            file,
            fileName: file.name,
            folderId: targetFolderId,
          });
          setLogfiles((prev) => [...prev, loaded]);
          lastLoaded = loaded;
        } catch (err) {
          showToast(
            `Gagal mem-parse ${file.name}: ${err instanceof Error ? err.message : 'Kesalahan tidak diketahui'}`
          );
        }
      }

      if (lastLoaded) {
        setActiveLogfileId(lastLoaded.id);
        setSelectedSampleIndex(lastLoaded.samples.length > 0 ? 1 : null);
        setPlayState('Siap');
        setPlaySpeed('1x');
        showToast(
          `Berhasil memuat ${lastLoaded.name} (${lastLoaded.samples.length.toLocaleString('id-ID')} sampel dalam ${lastLoaded.stats.parseDurationMs} ms)`
        );
      }
    },
    [folders, selectedFolderId, parseViaWorker, showToast]
  );

  // Upload file BTS (CSV / XLSX / Nemo .nbf)
  const handleUploadBtsFile = useCallback(
    async (file: File) => {
      try {
        const rawTable = await parseBtsFile(file);
        if (rawTable.headers.length === 0 || rawTable.rows.length === 0) {
          showToast(`File BTS ${file.name} kosong atau format tidak terbaca.`);
          return;
        }
        if (rawTable.missingRequired.length > 0) {
          setPendingBtsTable(rawTable);
          return;
        }
        const cells = buildBtsCellsFromTable(rawTable, rawTable.detectedMapping);
        setBtsCells(cells);
        setBtsFileName(file.name);
        showToast(`Database BTS dimuat: ${cells.length.toLocaleString('id-ID')} sektor dari ${file.name}`);
      } catch (err) {
        showToast(
          `Gagal membaca file BTS: ${err instanceof Error ? err.message : 'Format tidak didukung'}`
        );
      }
    },
    [showToast]
  );

  const handleConfirmBtsMapping = useCallback(
    (mapping: BtsColumnMapping) => {
      if (!pendingBtsTable) return;
      const cells = buildBtsCellsFromTable(pendingBtsTable, mapping);
      setBtsCells(cells);
      setBtsFileName(pendingBtsTable.fileName);
      setPendingBtsTable(null);
      showToast(`Database BTS diimpor: ${cells.length.toLocaleString('id-ID')} sektor`);
    },
    [pendingBtsTable, showToast]
  );

  const handleLoadSampleBts = useCallback(() => {
    const rawTable = parseBtsText(SAMPLE_GORONTALO_BTS_CSV, 'bts_sample_gorontalo.csv');
    const cells = buildBtsCellsFromTable(rawTable, rawTable.detectedMapping);
    setBtsCells(cells);
    setBtsFileName('bts_sample_gorontalo.csv');
    showToast(`Contoh BTS Gorontalo dimuat (${cells.length} sektor)`);
  }, [showToast]);

  // Satu tombol opsional untuk memuat fixture uji coba DT_HALF_MARATHON + BTS CSV
  const handleLoadDemoDataset = useCallback(async () => {
    try {
      const rawNmf = generateHalfMarathonFixtureNmf();
      const loaded = await parseViaWorker({
        rawText: rawNmf,
        fileName: 'DT_HALF_MARATHON_BEFORE_26Dec04_101106_1.nmf',
        folderId: folders[0].id,
      });
      setLogfiles((prev) => [...prev, loaded]);
      setActiveLogfileId(loaded.id);
      setActiveParam('rsrp');
      setSelectedSampleIndex(1);

      const rawBts = parseBtsText(SAMPLE_GORONTALO_BTS_CSV, 'bts_sample_gorontalo.csv');
      const cells = buildBtsCellsFromTable(rawBts, rawBts.detectedMapping);
      setBtsCells(cells);
      setBtsFileName('bts_sample_gorontalo.csv');
      showToast(
        `Data uji coba dimuat: ${loaded.samples.length} sampel GPS, ${loaded.stats.cellmeasLteCount} CELLMEAS LTE, ${cells.length} sektor BTS`
      );
    } catch (err) {
      showToast(
        `Gagal memuat data uji coba: ${err instanceof Error ? err.message : 'Error'}`
      );
    }
  }, [folders, parseViaWorker, showToast]);

  // Derived data
  const activeLogfile = useMemo(
    () => logfiles.find((lf) => lf.id === activeLogfileId) ?? null,
    [logfiles, activeLogfileId]
  );

  const visibleLogfiles = useMemo(
    () => logfiles.filter((lf) => lf.visibleOnMap),
    [logfiles]
  );

  const activeBasemap = useMemo(
    () => MAP_BASEMAPS.find((b) => b.id === activeBasemapId) ?? MAP_BASEMAPS[0],
    [activeBasemapId]
  );

  const activeSamples = activeLogfile?.samples ?? [];
  const totalTracks = activeSamples.length;

  const selectedSample = useMemo(() => {
    if (!activeLogfile || selectedSampleIndex === null) return null;
    return activeLogfile.samples.find((s) => s.index === selectedSampleIndex) ?? null;
  }, [activeLogfile, selectedSampleIndex]);

  // Pencocokan Serving BTS & Detected Set (4G & 5G) untuk sampel aktif
  const selectedSampleBtsInfo = useMemo(() => {
    if (!selectedSample) {
      return {
        servingMatch: undefined,
        nrServingMatch: undefined,
        neighborsWithBts: [],
        nrNeighborsWithBts: [],
        isPciUnmatched: false,
        isNrPciUnmatched: false,
      };
    }
    return matchSampleServingAndNeighbors(selectedSample, btsCells);
  }, [selectedSample, btsCells]);

  // Daftar ID sampel yang PCI-nya tidak ada di database BTS
  const unmatchedSampleIds = useMemo(() => {
    const set = new Set<string>();
    if (btsCells.length === 0 || activeSamples.length === 0) return set;
    const knownPcis = new Set(btsCells.map((c) => c.pci));
    for (const s of activeSamples) {
      if (s.pci !== undefined && !knownPcis.has(s.pci)) {
        set.add(s.id);
      }
    }
    return set;
  }, [activeSamples, btsCells]);

  // Playback timer
  useEffect(() => {
    const isPlaying =
      playState === 'Memutar' || playState === 'Maju Cepat' || playState === 'Mundur Cepat';
    if (!isPlaying || totalTracks <= 1) return;

    const speedMs: Record<PlaySpeed, number> = {
      '1x': 700,
      '2x': 350,
      '4x': 160,
      '-2x': 350,
      '-4x': 160,
    };
    const isReverse = playState === 'Mundur Cepat' || playSpeed.startsWith('-');

    const timer = window.setInterval(() => {
      setSelectedSampleIndex((prev) => {
        const cur = prev ?? 1;
        if (isReverse) {
          if (cur <= 1) {
            setPlayState('Dijeda');
            setPlaySpeed('1x');
            return 1;
          }
          return cur - 1;
        }
        if (cur >= totalTracks) {
          setPlayState('Dijeda');
          setPlaySpeed('1x');
          return totalTracks;
        }
        return cur + 1;
      });
    }, speedMs[playSpeed] ?? 700);

    return () => window.clearInterval(timer);
  }, [playState, playSpeed, totalTracks]);

  const handleTogglePlay = () => {
    if (totalTracks === 0) return;
    const isPlaying =
      playState === 'Memutar' || playState === 'Maju Cepat' || playState === 'Mundur Cepat';
    if (isPlaying) {
      setPlayState('Dijeda');
    } else {
      if ((selectedSampleIndex ?? 1) >= totalTracks) setSelectedSampleIndex(1);
      if (playSpeed.startsWith('-')) setPlaySpeed('1x');
      setPlayState('Memutar');
    }
  };

  const handleStop = () => {
    setPlayState('Siap');
    setPlaySpeed('1x');
    if (totalTracks > 0) setSelectedSampleIndex(1);
  };

  const handlePrevTrack = () => {
    if (totalTracks === 0) return;
    setPlayState('Dijeda');
    setSelectedSampleIndex((prev) => Math.max(1, (prev ?? 1) - 1));
  };

  const handleNextTrack = () => {
    if (totalTracks === 0) return;
    setPlayState('Dijeda');
    setSelectedSampleIndex((prev) => Math.min(totalTracks, (prev ?? 1) + 1));
  };

  const handleFastRewind = () => {
    if (totalTracks === 0) return;
    setPlaySpeed((prev) => (prev === '-2x' ? '-4x' : '-2x'));
    setPlayState('Mundur Cepat');
  };

  const handleFastForward = () => {
    if (totalTracks === 0) return;
    setPlaySpeed((prev) => (prev === '2x' ? '4x' : '2x'));
    setPlayState('Maju Cepat');
  };

  // Sinkronisasi pilihan dari peta (bisa lintas logfile jika beberapa logfile tampil bersamaan)
  const handleSelectSampleFromMap = useCallback((logfileId: string, sampleIndex: number) => {
    setActiveLogfileId(logfileId);
    setSelectedSampleIndex(sampleIndex);
    setPlayState('Dijeda');
  }, []);

  const handleSelectLogfile = useCallback(
    (id: string) => {
      // Pastikan logfile yang diklik juga dicentang agar terlihat di peta
      setLogfiles((prev) =>
        prev.map((lf) => (lf.id === id ? { ...lf, visibleOnMap: true } : lf))
      );
      if (id === activeLogfileId) return;
      setActiveLogfileId(id);
      const target = logfiles.find((l) => l.id === id);
      setSelectedSampleIndex(target && target.samples.length > 0 ? 1 : null);
      setPlayState('Siap');
      setPlaySpeed('1x');
    },
    [logfiles, activeLogfileId]
  );

  const handleToggleLogfileVisibility = useCallback((id: string) => {
    setLogfiles((prev) =>
      prev.map((lf) => (lf.id === id ? { ...lf, visibleOnMap: !lf.visibleOnMap } : lf))
    );
  }, []);

  const handleRemoveLogfile = useCallback(
    (id: string) => {
      setLogfiles((prev) => {
        const next = prev.filter((lf) => lf.id !== id);
        if (activeLogfileId === id) {
          const fallback = next[0] ?? null;
          setActiveLogfileId(fallback?.id ?? null);
          setSelectedSampleIndex(fallback && fallback.samples.length > 0 ? 1 : null);
        }
        return next;
      });
    },
    [activeLogfileId]
  );

  const handleUpdateSampleNote = useCallback(
    (sampleId: string, note: string) => {
      if (!activeLogfileId) return;
      setLogfiles((prev) =>
        prev.map((lf) => {
          if (lf.id !== activeLogfileId) return lf;
          const target = lf.samples.find((s) => s.id === sampleId);
          if (target) {
            saveSampleNoteForFile(lf.name, lf.fileSize, target.index, note);
          }
          return {
            ...lf,
            hasUnsavedChanges: false,
            samples: lf.samples.map((s) => (s.id === sampleId ? { ...s, note } : s)),
          };
        })
      );
    },
    [activeLogfileId]
  );

  // Ekspor CSV tabel sampel gabungan
  const handleExportCsv = useCallback(() => {
    if (!activeLogfile || activeLogfile.samples.length === 0) return;

    const headers = [
      'Trek',
      'Date',
      'Time',
      'Latitude',
      'Longitude',
      'Valid_GPS',
      'Serving_Band',
      'EARFCN',
      'PCI',
      'RSRP_dBm',
      'RSRQ_dB',
      'SINR_dB',
      'NR_Band',
      'NR_ARFCN',
      'NR_PCI',
      'NR_SS_RSRP_Serving_Beam_dBm',
      'NR_SS_RSRP_Nth_Best_dBm',
      'NR_SS_RSRP_dBm',
      'NR_SS_RSRQ_dB',
      'NR_SS_SINR_dB',
      'App_THP_DL_Mbps',
      'PHY_THP_DL_Mbps',
      'TA',
      'Serving_Site_BTS',
      'Serving_Cell_Name',
      'Serving_Cell_ID',
      'Distance_to_BTS_m',
      'Neighbor_Count',
      'Catatan',
    ];

    const escapeCsv = (val: unknown) => {
      const s = val === undefined || val === null ? '' : String(val);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const rows = activeLogfile.samples.map((s) => {
      const match =
        btsCells.length > 0 && s.hasValidGps
          ? matchSampleServingAndNeighbors(s, btsCells).servingMatch
          : undefined;
      return [
        s.index,
        s.dateStr,
        s.timeStr,
        s.hasValidGps ? s.lat.toFixed(6) : '',
        s.hasValidGps ? s.lon.toFixed(6) : '',
        s.hasValidGps ? '1' : '0',
        s.servingBand ?? '',
        s.earfcn ?? '',
        s.pci ?? '',
        s.rsrp !== undefined ? s.rsrp.toFixed(1) : '',
        s.rsrq !== undefined ? s.rsrq.toFixed(1) : '',
        s.sinr !== undefined ? s.sinr.toFixed(1) : '',
        s.nrBand ?? '',
        s.nrArfcn ?? '',
        s.nrPci ?? '',
        s.nrRsrp !== undefined ? s.nrRsrp.toFixed(1) : '',
        s.nrRsrpNthBest !== undefined ? s.nrRsrpNthBest.toFixed(1) : '',
        s.nrRsrpSs !== undefined ? s.nrRsrpSs.toFixed(1) : '',
        s.nrRsrq !== undefined ? s.nrRsrq.toFixed(1) : '',
        s.nrSinr !== undefined ? s.nrSinr.toFixed(1) : '',
        s.appThroughputDlMbps !== undefined ? s.appThroughputDlMbps.toFixed(3) : '',
        s.phyThroughputDlMbps !== undefined ? s.phyThroughputDlMbps.toFixed(3) : '',
        s.ta ?? '',
        match?.cell.siteId ?? '',
        match?.cell.cellName ?? '',
        match?.cell.cellId ?? '',
        match ? Math.round(match.distanceMeters) : '',
        s.neighbors.length,
        s.note ?? '',
      ]
        .map(escapeCsv)
        .join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeLogfile.name.replace(/\.[^.]+$/, '')}_merged.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Berhasil mengekspor ${activeLogfile.samples.length.toLocaleString('id-ID')} baris ke CSV`);
  }, [activeLogfile, btsCells, showToast]);

  const handleMinimizeLogGrid = useCallback(() => {
    setWorkspaceView((prev) => (prev === 'grid' ? 'split' : prev));
    setLogGridState('minimized');
  }, []);

  const handleCloseLogGrid = useCallback(() => {
    setWorkspaceView((prev) => (prev === 'grid' ? 'split' : prev));
    setLogGridState('closed');
  }, []);

  const handleRestoreLogGrid = useCallback(() => {
    setWorkspaceView((prev) => (prev === 'map-chart' ? 'split' : prev));
    setLogGridState('expanded');
  }, []);

  const isLogGridVisible = workspaceView !== 'map-chart' && logGridState !== 'closed';
  const isLogGridExpanded = isLogGridVisible && logGridState === 'expanded';

  const activeParamLabel = activeParam
    ? getParamDefinition(activeParam).label
    : 'Belum dipilih';

  const activeColorSetPresetName = useMemo(
    () => savedColorSetPresets.find((p) => p.id === activeColorSetPresetId)?.name ?? null,
    [savedColorSetPresets, activeColorSetPresetId]
  );

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-light-surface text-light-on-surface">
      {/* 1. Header Atas */}
      <TopHeader
        mode={mode}
        onModeChange={setMode}
        activeFileName={activeLogfile?.name ?? null}
        hasUnsavedChanges={!!activeLogfile?.hasUnsavedChanges}
        canExportCsv={!!activeLogfile && activeLogfile.samples.length > 0}
        onExportCsv={handleExportCsv}
        onToggleMobileRail={() => setIsMobileRailOpen((p) => !p)}
        isMobileRailOpen={isMobileRailOpen}
      />

      {/* 2. Toolbar Playback & Alat */}
      <AlatPlayToolbar
        activeParamLabel={activeParamLabel}
        activeColorSetPresetName={activeColorSetPresetName}
        savedColorSetPresets={savedColorSetPresets}
        activeColorSetPresetId={activeColorSetPresetId}
        playState={playState}
        currentTrack={selectedSampleIndex ?? 0}
        totalTracks={totalTracks}
        playSpeed={playSpeed}
        hasSamples={totalTracks > 0}
        onTogglePlay={handleTogglePlay}
        onStop={handleStop}
        onPrevTrack={handlePrevTrack}
        onNextTrack={handleNextTrack}
        onFastRewind={handleFastRewind}
        onFastForward={handleFastForward}
        onOpenColorSetDialog={() => setIsColorSetOpen(true)}
        onLoadColorSetPreset={handleLoadColorSetPreset}
        onOpenDebugModal={() => setIsDebugModalOpen(true)}
      />

      {/* 3. Area Utama: Sidebar Kiri + Ruang Kerja Tengah/Kanan/Bawah */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <LeftSidebar
          isMobileOpen={isMobileRailOpen}
          activeTab={leftTab}
          onTabChange={setLeftTab}
          folders={folders}
          selectedFolderId={selectedFolderId}
          onSelectFolder={setSelectedFolderId}
          onAddFolder={(name) =>
            setFolders((prev) => [...prev, { id: `folder-${Date.now()}`, name }])
          }
          logfiles={logfiles}
          activeLogfileId={activeLogfileId}
          onSelectLogfile={handleSelectLogfile}
          onToggleLogfileVisibility={handleToggleLogfileVisibility}
          onRemoveLogfile={handleRemoveLogfile}
          onUploadNmfFiles={handleUploadNmfFiles}
          parsingStatus={parsingStatus}
          activeParam={activeParam}
          onSelectParam={(param) => setActiveParam(param)}
          btsCells={btsCells}
          btsFileName={btsFileName}
          onUploadBtsFile={handleUploadBtsFile}
          onClearBts={() => {
            setBtsCells([]);
            setBtsFileName(null);
          }}
          onLoadSampleBts={handleLoadSampleBts}
          onLoadDemoDataset={handleLoadDemoDataset}
          basemaps={MAP_BASEMAPS}
          activeBasemapId={activeBasemapId}
          onSelectBasemap={setActiveBasemapId}
          nmfInputRef={nmfInputRef}
        />

        {/* Ruang Kerja Utama */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {/* Konten Ruang Kerja */}
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* Bagian Atas: Peta (Tengah) + Grafik Profil & Serving Info Panel (Kanan) */}
            {workspaceView !== 'grid' && (
              <div
                className={`flex flex-col lg:flex-row min-h-0 overflow-hidden ${
                  isLogGridExpanded
                    ? 'flex-[3] border-b border-light-outline-variant'
                    : isLogGridVisible
                      ? 'flex-1 border-b border-light-outline-variant'
                      : 'flex-1'
                }`}
              >
                {/* Peta Leaflet OpenStreetMap */}
                <div className="flex-1 min-w-0 min-h-[280px] border-b lg:border-b-0 lg:border-r border-light-outline-variant">
                  <DriveTestMap
                    visibleLogfiles={visibleLogfiles}
                    activeLogfileId={activeLogfileId}
                    activeParam={activeParam}
                    colorSets={colorSets}
                    btsCells={btsCells}
                    activeBasemap={activeBasemap}
                    selectedSample={selectedSample}
                    servingMatch={selectedSampleBtsInfo.servingMatch}
                    nrServingMatch={selectedSampleBtsInfo.nrServingMatch}
                    neighborsWithBts={selectedSampleBtsInfo.neighborsWithBts}
                    nrNeighborsWithBts={selectedSampleBtsInfo.nrNeighborsWithBts}
                    onSelectSample={handleSelectSampleFromMap}
                    onOpenUploadNmf={() => nmfInputRef.current?.click()}
                    onLoadDemoDataset={handleLoadDemoDataset}
                    isSessionHydrated={isSessionHydrated}
                    isRestoringSession={isRestoringSession}
                  />
                </div>

                {/* Kolom Kanan: Info Serving Cell & Detected Set */}
                <div className="w-full lg:w-[390px] xl:w-[430px] shrink-0 flex flex-col min-h-0 overflow-hidden bg-light-surface-container-lowest">
                  <div className="flex-1 min-h-0 overflow-hidden">
                    <ServingInfoPanel
                      sample={selectedSample}
                      servingMatch={selectedSampleBtsInfo.servingMatch}
                      nrServingMatch={selectedSampleBtsInfo.nrServingMatch}
                      neighborsWithBts={selectedSampleBtsInfo.neighborsWithBts}
                      nrNeighborsWithBts={selectedSampleBtsInfo.nrNeighborsWithBts}
                      isPciUnmatched={selectedSampleBtsInfo.isPciUnmatched}
                      isNrPciUnmatched={selectedSampleBtsInfo.isNrPciUnmatched}
                      hasBtsLoaded={btsCells.length > 0}
                      colorSets={colorSets}
                      activeParam={activeParam}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Bagian Bawah: Tabel LogGrid (bisa di-minimize, tutup, atau munculkan kembali) */}
            {isLogGridVisible && (
              <div
                className={
                  logGridState === 'minimized'
                    ? 'shrink-0 overflow-hidden'
                    : workspaceView === 'split'
                      ? 'flex-[2] min-h-[190px] overflow-hidden'
                      : 'flex-1 min-h-0 overflow-hidden'
                }
              >
                <LogGridTable
                  samples={activeSamples}
                  selectedSampleIndex={selectedSampleIndex}
                  onSelectSampleIndex={(idx) => {
                    setSelectedSampleIndex(idx);
                    setPlayState('Dijeda');
                  }}
                  unmatchedSampleIds={unmatchedSampleIds}
                  colorSets={colorSets}
                  activeParam={activeParam}
                  mode={mode}
                  onUpdateSampleNote={handleUpdateSampleNote}
                  panelState={logGridState}
                  onMinimize={handleMinimizeLogGrid}
                  onRestore={handleRestoreLogGrid}
                  onClose={handleCloseLogGrid}
                />
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Notifikasi Ringan */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-[900] max-w-md bg-light-inverse-surface text-light-inverse-on-surface px-3.5 py-2.5 rounded shadow-elev-2 font-body text-body-sm flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-body-md text-light-inverse-primary shrink-0">
            info
          </span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Dialog Color Set */}
      {isColorSetOpen && (
        <ColorSetDialog
          isOpen={isColorSetOpen}
          initialParam={activeParam ?? 'rsrp'}
          colorSets={colorSets}
          savedPresets={savedColorSetPresets}
          activePresetId={activeColorSetPresetId}
          onUpdateParamColorSet={handleUpdateParamColorSet}
          onSavePreset={handleSaveColorSetPreset}
          onLoadPreset={handleLoadColorSetPreset}
          onDeletePreset={handleDeleteColorSetPreset}
          onImportColorSets={handleImportColorSets}
          onClose={() => setIsColorSetOpen(false)}
        />
      )}

      {/* Dialog Pemetaan Kolom BTS */}
      <BtsMappingDialog
        rawTable={pendingBtsTable}
        onConfirm={handleConfirmBtsMapping}
        onCancel={() => setPendingBtsTable(null)}
      />

      {/* Modal Debug Record (.nmf) */}
      <DebugRecordModal
        isOpen={isDebugModalOpen}
        activeLogfile={activeLogfile}
        onClose={() => setIsDebugModalOpen(false)}
      />
    </div>
  );
}
