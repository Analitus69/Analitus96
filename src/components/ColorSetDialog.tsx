import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createDefaultColorSets,
  formatThresholdLimits,
  normalizeRangeThreshold,
  PRIMARY_COMPARE_OPS,
  SECONDARY_COMPARE_OPS,
} from '../model/colorSets';
import { PARAM_CATALOG } from '../model/paramCatalog';
import { cloneThresholdsWithPrefix, extractColorSetImportPayload } from '../model/storage';
import type {
  ColorSetConfig,
  ColorThreshold,
  PlotParamKey,
  PrimaryCompareOp,
  SavedColorSetPreset,
  SecondaryCompareOp,
} from '../model/types';

interface ColorSetDialogProps {
  isOpen: boolean;
  initialParam: PlotParamKey;
  colorSets: Record<PlotParamKey, ColorSetConfig>;
  savedPresets: SavedColorSetPreset[];
  activePresetId: string | null;
  onUpdateParamColorSet: (paramKey: PlotParamKey, config: ColorSetConfig) => void;
  onSavePreset: (
    name: string,
    colorSets: Record<PlotParamKey, ColorSetConfig>
  ) => SavedColorSetPreset;
  onLoadPreset: (presetId: string) => void;
  onDeletePreset: (presetId: string) => void;
  onImportColorSets: (
    imported: Record<PlotParamKey, ColorSetConfig>,
    importedName?: string
  ) => void;
  onClose: () => void;
}

interface RangeEditorState {
  /** Index threshold yang diedit, atau null bila menambah kelas baru */
  index: number | null;
  description: string;
  color: string;
  op1: PrimaryCompareOp;
  val1Str: string;
  hasAnd: boolean;
  op2: SecondaryCompareOp;
  val2Str: string;
  error: string | null;
}

const AUTOSAVE_DEBOUNCE_MS = 350;

const QUICK_PALETTE_COLORS = [
  { hex: '#0000FF', name: 'Biru' },
  { hex: '#008000', name: 'Hijau Tua' },
  { hex: '#00FF00', name: 'Hijau Cerah' },
  { hex: '#FFFF00', name: 'Kuning' },
  { hex: '#FF0000', name: 'Merah' },
];

function formatPresetTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function slugifyFileName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return slug || 'color_set';
}

export const ColorSetDialog: React.FC<ColorSetDialogProps> = ({
  isOpen,
  initialParam,
  colorSets,
  savedPresets,
  activePresetId,
  onUpdateParamColorSet,
  onSavePreset,
  onLoadPreset,
  onDeletePreset,
  onImportColorSets,
  onClose,
}) => {
  const [selectedParam, setSelectedParam] = useState<PlotParamKey>(initialParam);
  const [draft, setDraft] = useState<Record<PlotParamKey, ColorSetConfig>>(() =>
    structuredClone(colorSets)
  );
  const [presetNameInput, setPresetNameInput] = useState('');
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    tone: 'ok' | 'error';
  } | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [rangeEditor, setRangeEditor] = useState<RangeEditorState | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const draftRef = useRef(draft);
  draftRef.current = draft;

  const onUpdateRef = useRef(onUpdateParamColorSet);
  onUpdateRef.current = onUpdateParamColorSet;

  const wasOpenRef = useRef(isOpen);
  const debounceTimerRef = useRef<number | null>(null);
  const savedFeedbackTimerRef = useRef<number | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const pendingCommitRef = useRef<{ paramKey: PlotParamKey; config: ColorSetConfig } | null>(null);

  const activePreset = useMemo(
    () => savedPresets.find((p) => p.id === activePresetId) ?? null,
    [savedPresets, activePresetId]
  );

  const trimmedPresetName = presetNameInput.trim();
  const matchingExistingPreset = useMemo(() => {
    if (!trimmedPresetName) return null;
    const lower = trimmedPresetName.toLowerCase();
    return savedPresets.find((p) => p.name.trim().toLowerCase() === lower) ?? null;
  }, [savedPresets, trimmedPresetName]);

  const showStatus = useCallback((text: string, tone: 'ok' | 'error' = 'ok') => {
    setStatusMessage({ text, tone });
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
      statusTimerRef.current = null;
    }, 3000);
  }, []);

  const triggerSavedFeedback = useCallback(() => {
    setJustSaved(true);
    if (savedFeedbackTimerRef.current !== null) {
      window.clearTimeout(savedFeedbackTimerRef.current);
    }
    savedFeedbackTimerRef.current = window.setTimeout(() => {
      setJustSaved(false);
      savedFeedbackTimerRef.current = null;
    }, 1800);
  }, []);

  const flushPendingCommit = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (pendingCommitRef.current) {
      const { paramKey, config } = pendingCommitRef.current;
      pendingCommitRef.current = null;
      onUpdateRef.current(paramKey, structuredClone(config));
      triggerSavedFeedback();
    }
  }, [triggerSavedFeedback]);

  const scheduleOrCommit = useCallback(
    (paramKey: PlotParamKey, config: ColorSetConfig, immediate: boolean) => {
      const snapshot = structuredClone(config);
      if (immediate) {
        if (debounceTimerRef.current !== null) {
          window.clearTimeout(debounceTimerRef.current);
          debounceTimerRef.current = null;
        }
        if (pendingCommitRef.current && pendingCommitRef.current.paramKey !== paramKey) {
          const prevPending = pendingCommitRef.current;
          onUpdateRef.current(prevPending.paramKey, structuredClone(prevPending.config));
        }
        pendingCommitRef.current = null;
        onUpdateRef.current(paramKey, snapshot);
        triggerSavedFeedback();
        return;
      }

      if (pendingCommitRef.current && pendingCommitRef.current.paramKey !== paramKey) {
        flushPendingCommit();
      }
      pendingCommitRef.current = { paramKey, config: snapshot };
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        flushPendingCommit();
      }, AUTOSAVE_DEBOUNCE_MS);
    },
    [flushPendingCommit, triggerSavedFeedback]
  );

  // Sinkronkan parameter & data terbaru setiap kali dialog dibuka
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setSelectedParam(initialParam);
      const fresh = structuredClone(colorSets);
      draftRef.current = fresh;
      setDraft(fresh);
      const currentActive = savedPresets.find((p) => p.id === activePresetId);
      setPresetNameInput(currentActive ? currentActive.name : '');
      setJustSaved(false);
      setStatusMessage(null);
      setRangeEditor(null);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialParam, colorSets, savedPresets, activePresetId]);

  // Pastikan perubahan tertunda tersimpan saat dialog ditutup, reload halaman, atau menekan Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (rangeEditor) {
          setRangeEditor(null);
          return;
        }
        flushPendingCommit();
        onClose();
      }
    };
    const handleBeforeUnload = () => {
      flushPendingCommit();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pagehide', handleBeforeUnload);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pagehide', handleBeforeUnload);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      flushPendingCommit();
      if (savedFeedbackTimerRef.current !== null) {
        window.clearTimeout(savedFeedbackTimerRef.current);
      }
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, [isOpen, rangeEditor, flushPendingCommit, onClose]);

  if (!isOpen) return null;

  const currentConfig = draft[selectedParam];

  const applyParamUpdate = (
    updater: (prevConfig: ColorSetConfig) => ColorSetConfig,
    immediate: boolean
  ) => {
    const targetParam = selectedParam;
    const nextConfig = updater(structuredClone(draftRef.current[targetParam]));
    const nextDraft = {
      ...draftRef.current,
      [targetParam]: nextConfig,
    };
    if (targetParam === 'rsrp') {
      nextDraft.nr_rsrp = {
        ...nextDraft.nr_rsrp,
        thresholds: cloneThresholdsWithPrefix(nextConfig.thresholds, 'nrrsrp'),
      };
      nextDraft.nr_rsrp_nth_best = {
        ...nextDraft.nr_rsrp_nth_best,
        thresholds: cloneThresholdsWithPrefix(nextConfig.thresholds, 'nrrsrpnb'),
      };
      nextDraft.nr_rsrp_ss = {
        ...nextDraft.nr_rsrp_ss,
        thresholds: cloneThresholdsWithPrefix(nextConfig.thresholds, 'nrrsrpss'),
      };
    } else if (targetParam === 'sinr') {
      nextDraft.nr_sinr = {
        ...nextDraft.nr_sinr,
        thresholds: cloneThresholdsWithPrefix(nextConfig.thresholds, 'nrsinr'),
      };
    }
    draftRef.current = nextDraft;
    setDraft(nextDraft);
    scheduleOrCommit(targetParam, nextConfig, immediate);
  };

  const updateThreshold = (
    idx: number,
    patch: Partial<ColorThreshold>,
    immediate = false
  ) => {
    applyParamUpdate((cfg) => {
      const merged = {
        ...cfg.thresholds[idx],
        ...patch,
      };
      cfg.thresholds[idx] = cfg.mode === 'range' ? normalizeRangeThreshold(merged) : merged;
      return cfg;
    }, immediate);
  };

  const openRangePropertiesForEdit = (idx: number) => {
    const raw = currentConfig.thresholds[idx];
    const norm = normalizeRangeThreshold(raw);
    setRangeEditor({
      index: idx,
      description: norm.description ?? '',
      color: norm.color,
      op1: norm.op1 ?? '>=',
      val1Str: norm.val1 !== undefined ? String(norm.val1) : '0',
      hasAnd: Boolean(norm.hasAnd),
      op2: norm.op2 ?? '<',
      val2Str: norm.val2 !== undefined ? String(norm.val2) : '0',
      error: null,
    });
  };

  const openRangePropertiesForNew = () => {
    setRangeEditor({
      index: null,
      description: '',
      color: '#00FF00',
      op1: '>=',
      val1Str: '0',
      hasAnd: true,
      op2: '<',
      val2Str: '10',
      error: null,
    });
  };

  const handleConfirmRangeEditor = () => {
    if (!rangeEditor) return;
    const val1 = Number(rangeEditor.val1Str.trim());
    if (rangeEditor.val1Str.trim() === '' || !Number.isFinite(val1)) {
      setRangeEditor((prev) => (prev ? { ...prev, error: 'Nilai batas pertama harus angka valid.' } : null));
      return;
    }

    let val2: number | undefined;
    if (rangeEditor.hasAnd) {
      const parsed2 = Number(rangeEditor.val2Str.trim());
      if (rangeEditor.val2Str.trim() === '' || !Number.isFinite(parsed2)) {
        setRangeEditor((prev) => (prev ? { ...prev, error: 'Nilai batas kedua (And) harus angka valid.' } : null));
        return;
      }
      val2 = parsed2;
    }

    const editIdx = rangeEditor.index;
    applyParamUpdate((cfg) => {
      const existingId =
        editIdx !== null && cfg.thresholds[editIdx]
          ? cfg.thresholds[editIdx].id
          : `custom-${Date.now()}`;
      const nextItem = normalizeRangeThreshold({
        id: existingId,
        label: '',
        description: rangeEditor.description.trim() || undefined,
        color: rangeEditor.color,
        op1: rangeEditor.op1,
        val1,
        hasAnd: rangeEditor.hasAnd,
        op2: rangeEditor.hasAnd ? rangeEditor.op2 : undefined,
        val2: rangeEditor.hasAnd ? val2 : undefined,
      });

      if (editIdx !== null && cfg.thresholds[editIdx]) {
        cfg.thresholds[editIdx] = nextItem;
      } else {
        cfg.thresholds.push(nextItem);
      }
      return cfg;
    }, true);

    setRangeEditor(null);
  };

  const addCategoryThreshold = () => {
    applyParamUpdate((cfg) => {
      cfg.thresholds.push({
        id: `custom-${Date.now()}`,
        label: 'BAND BARU',
        categoryValue: 'BAND',
        color: '#64748B',
      });
      return cfg;
    }, true);
  };

  const removeThreshold = (idx: number) => {
    applyParamUpdate((cfg) => {
      cfg.thresholds.splice(idx, 1);
      return cfg;
    }, true);
  };

  const handleResetParam = () => {
    const targetParam = selectedParam;
    const defaults = createDefaultColorSets();
    applyParamUpdate(() => structuredClone(defaults[targetParam]), true);
  };

  const handleParamSelectChange = (nextParam: PlotParamKey) => {
    flushPendingCommit();
    setRangeEditor(null);
    setSelectedParam(nextParam);
  };

  const handleClose = () => {
    flushPendingCommit();
    onClose();
  };

  const handleSaveCurrentPreset = () => {
    flushPendingCommit();
    const name = presetNameInput.trim();
    if (!name) {
      showStatus('Masukkan nama Color Set terlebih dahulu.', 'error');
      return;
    }
    const isUpdate = Boolean(matchingExistingPreset);
    const saved = onSavePreset(name, structuredClone(draftRef.current));
    setPresetNameInput(saved.name);
    triggerSavedFeedback();
    showStatus(
      isUpdate
        ? `Color Set "${saved.name}" diperbarui & dijadikan aktif.`
        : `Color Set "${saved.name}" tersimpan & dijadikan aktif.`,
      'ok'
    );
  };

  const handleLoadSavedPreset = (preset: SavedColorSetPreset) => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    pendingCommitRef.current = null;
    const loadedSets = structuredClone(preset.colorSets);
    draftRef.current = loadedSets;
    setDraft(loadedSets);
    setPresetNameInput(preset.name);
    onLoadPreset(preset.id);
    triggerSavedFeedback();
    showStatus(`Color Set "${preset.name}" berhasil dimuat.`, 'ok');
  };

  const handleDeleteSavedPreset = (preset: SavedColorSetPreset) => {
    onDeletePreset(preset.id);
    if (preset.id === activePresetId && presetNameInput.trim() === preset.name) {
      setPresetNameInput('');
    }
    showStatus(`Color Set "${preset.name}" dihapus.`, 'ok');
  };

  const handleExportPreset = () => {
    flushPendingCommit();
    const exportName = activePreset?.name ?? (presetNameInput.trim() || undefined);
    const payload = {
      name: exportName,
      exportedAt: new Date().toISOString(),
      colorSets: draftRef.current,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportName
      ? `color_set_${slugifyFileName(exportName)}.json`
      : 'dt_analyzer_color_set.json';
    a.click();
    URL.revokeObjectURL(url);
    showStatus('File JSON Color Set berhasil diekspor.', 'ok');
  };

  const handleImportPresetFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? '{}'));
        const extracted = extractColorSetImportPayload(parsed);
        if (!extracted) {
          showStatus('File JSON tidak berisi format Color Set yang valid.', 'error');
          return;
        }
        if (debounceTimerRef.current !== null) {
          window.clearTimeout(debounceTimerRef.current);
          debounceTimerRef.current = null;
        }
        pendingCommitRef.current = null;
        draftRef.current = structuredClone(extracted.colorSets);
        setDraft(structuredClone(extracted.colorSets));
        if (extracted.name) {
          setPresetNameInput(extracted.name);
        }
        onImportColorSets(extracted.colorSets, extracted.name);
        triggerSavedFeedback();
        showStatus(
          extracted.name
            ? `Color Set "${extracted.name}" dari file berhasil dimuat.`
            : 'Color Set dari file JSON berhasil dimuat.',
          'ok'
        );
      } catch {
        showStatus('Gagal membaca file JSON Color Set.', 'error');
      }
    };
    reader.readAsText(file);
  };

  const rangePreviewText = rangeEditor
    ? `${rangeEditor.op1} ${rangeEditor.val1Str.trim() || '?'}${
        rangeEditor.hasAnd
          ? ` and ${rangeEditor.op2} ${rangeEditor.val2Str.trim() || '?'}`
          : ''
      }`
    : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Editor Color Set"
      onClick={(e) => {
        if (e.target === e.currentTarget && !rangeEditor) handleClose();
      }}
      className="fixed inset-0 z-[1000] bg-slate-900/45 flex items-center justify-center p-4"
    >
      <div className="relative w-full max-w-2xl bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-elev-2 flex flex-col max-h-[90vh] overflow-hidden">
        <div className="px-4 py-3 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-title-md text-light-on-surface">
              Pengaturan Color Set & Ambang Batas
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Color set terakhir yang dipakai otomatis dimuat ulang saat analyzer dibuka kembali.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup dialog"
            className="w-8 h-8 rounded inline-flex items-center justify-center hover:bg-light-surface-container text-light-on-surface-variant"
          >
            <span className="material-symbols-outlined text-title-md">close</span>
          </button>
        </div>

        <div className="sidebar-scroll p-4 flex flex-col gap-3 overflow-y-auto">
          {/* Bagian Simpan & Muat Color Set Tersimpan */}
          <section
            aria-label="Simpan dan Muat Color Set"
            className="rounded border border-light-outline-variant bg-light-surface-container-low/70 p-3 flex flex-col gap-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-label text-label-md text-light-on-surface">
                <span
                  className="material-symbols-outlined text-body-md text-light-primary"
                  aria-hidden="true"
                >
                  bookmarks
                </span>
                <span>Simpan & Muat Color Set</span>
                <span className="font-mono text-label-sm text-light-on-surface-variant">
                  ({savedPresets.length})
                </span>
              </div>
              <div className="font-body text-label-sm text-light-on-surface-variant">
                Aktif saat ini:{' '}
                <span className="font-mono font-semibold text-light-primary">
                  {activePreset ? activePreset.name : 'Default / Kustom'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={presetNameInput}
                onChange={(e) => setPresetNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveCurrentPreset();
                  }
                }}
                placeholder="Nama Color Set (mis. 5G Event MCC, LTE Default)"
                aria-label="Nama Color Set yang akan disimpan"
                className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveCurrentPreset}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm whitespace-nowrap shrink-0 transition-colors"
              >
                <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                  save
                </span>
                <span>{matchingExistingPreset ? 'Perbarui Color Set' : 'Simpan Color Set'}</span>
              </button>
            </div>

            {statusMessage && (
              <div
                role="status"
                className={`font-body text-label-sm ${
                  statusMessage.tone === 'error' ? 'text-light-error' : 'text-light-primary'
                }`}
              >
                {statusMessage.text}
              </div>
            )}

            {savedPresets.length > 0 ? (
              <div className="border border-light-outline-variant rounded bg-light-surface-container-lowest max-h-36 overflow-y-auto sidebar-scroll divide-y divide-light-outline-variant/60">
                {savedPresets.map((preset) => {
                  const isActive = preset.id === activePresetId;
                  return (
                    <div
                      key={preset.id}
                      className={`px-2.5 py-1.5 flex items-center justify-between gap-2 ${
                        isActive ? 'bg-light-surface-variant/35' : 'hover:bg-light-surface-container-low/60'
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span
                          className={`w-1.5 h-4 rounded-sm shrink-0 ${
                            isActive ? 'bg-light-primary' : 'bg-light-outline-variant'
                          }`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-label text-label-md text-light-on-surface truncate">
                              {preset.name}
                            </span>
                            {isActive && (
                              <span className="font-mono text-[11px] font-semibold text-light-primary shrink-0">
                                · Aktif
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[11px] text-light-on-surface-variant">
                            Disimpan {formatPresetTimestamp(preset.updatedAt)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLoadSavedPreset(preset)}
                          title={`Muat Color Set "${preset.name}"`}
                          className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-label text-label-sm text-light-primary transition-colors"
                        >
                          Muat
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedPreset(preset)}
                          title={`Hapus Color Set "${preset.name}"`}
                          aria-label={`Hapus Color Set ${preset.name}`}
                          className="p-1 rounded hover:bg-light-surface-container text-light-on-surface-variant hover:text-light-error transition-colors"
                        >
                          <span className="material-symbols-outlined text-body-md">delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="font-body text-label-sm text-light-on-surface-variant">
                Belum ada Color Set tersimpan. Ketik nama lalu klik <strong>Simpan Color Set</strong> agar konfigurasi saat ini bisa dimuat kembali kapan saja.
              </p>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 font-label text-label-md text-light-on-surface">
              <span>Parameter:</span>
              <select
                value={selectedParam}
                onChange={(e) => handleParamSelectChange(e.target.value as PlotParamKey)}
                className="px-2.5 py-1 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
              >
                {PARAM_CATALOG.filter((p) => !p.experimental).map((p) => (
                  <option key={p.key} value={p.key}>
                    [{p.tech}] {p.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={handleResetParam}
              className="px-2.5 py-1 rounded border border-light-outline-variant hover:bg-light-surface-container font-label text-label-sm text-light-on-surface-variant"
            >
              Reset Default Parameter Ini
            </button>
          </div>

          {currentConfig.mode === 'dynamic-pci' ? (
            <div className="p-4 rounded bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface-variant">
              Parameter <span className="font-mono text-light-on-surface">PCI / Cell Kontributor</span> menggunakan palet kategorikal otomatis yang menetapkan warna unik berbeda untuk setiap PCI.
            </div>
          ) : currentConfig.mode === 'range' ? (
            <div className="border border-light-outline-variant rounded overflow-hidden">
              <table className="w-full border-collapse text-body-sm">
                <thead className="bg-light-surface-container text-light-on-surface-variant font-label text-label-sm">
                  <tr>
                    <th className="px-2.5 py-2 text-left w-24">Color</th>
                    <th className="px-2.5 py-2 text-left">
                      Limits {currentConfig.unit ? `(${currentConfig.unit})` : ''}
                    </th>
                    <th className="px-2.5 py-2 text-right w-36">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/60">
                  {currentConfig.thresholds.map((t, idx) => {
                    const limitsText = formatThresholdLimits(t);
                    return (
                      <tr
                        key={`${selectedParam}-${t.id}`}
                        onDoubleClick={() => openRangePropertiesForEdit(idx)}
                        className="hover:bg-light-surface-container-low/60 transition-colors"
                      >
                        <td className="px-2.5 py-1.5">
                          <label
                            title="Klik untuk ganti warna cepat"
                            className="block w-16 h-6 rounded-sm border border-light-outline-variant cursor-pointer overflow-hidden"
                            style={{ backgroundColor: t.color }}
                          >
                            <input
                              type="color"
                              value={t.color}
                              onChange={(e) => updateThreshold(idx, { color: e.target.value }, true)}
                              className="opacity-0 w-full h-full cursor-pointer"
                            />
                          </label>
                        </td>
                        <td className="px-2.5 py-1.5">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="font-mono text-mono-sm text-light-on-surface font-medium">
                              {limitsText}
                            </span>
                            {t.description && (
                              <span className="font-body text-label-sm text-light-on-surface-variant">
                                ({t.description})
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-2.5 py-1.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openRangePropertiesForEdit(idx)}
                              className="px-2 py-0.5 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-label text-label-sm text-light-primary"
                            >
                              Range Properties
                            </button>
                            <button
                              type="button"
                              onClick={() => removeThreshold(idx)}
                              className="text-light-error hover:underline font-label text-label-sm"
                            >
                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="p-2 bg-light-surface-container-low border-t border-light-outline-variant flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={openRangePropertiesForNew}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-label text-label-sm text-light-primary"
                >
                  <span className="material-symbols-outlined text-body-sm">add</span>
                  <span>Tambah Kelas Warna</span>
                </button>
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Klik dua kali baris atau tekan Range Properties untuk ubah rule (&lt;, &lt;=, =, &gt;, &gt;=, And).
                </span>
              </div>
            </div>
          ) : (
            <div className="border border-light-outline-variant rounded overflow-hidden">
              <table className="w-full border-collapse text-body-sm">
                <thead className="bg-light-surface-container text-light-on-surface-variant font-label text-label-sm">
                  <tr>
                    <th className="px-2.5 py-2 text-left">Color</th>
                    <th className="px-2.5 py-2 text-left">Label Legenda</th>
                    <th className="px-2.5 py-2 text-left">Nilai Kategori</th>
                    <th className="px-2.5 py-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/60">
                  {currentConfig.thresholds.map((t, idx) => (
                    <tr key={`${selectedParam}-${t.id}`}>
                      <td className="px-2.5 py-1.5">
                        <input
                          type="color"
                          value={t.color}
                          onChange={(e) => updateThreshold(idx, { color: e.target.value }, true)}
                          className="w-8 h-7 rounded border border-light-outline-variant cursor-pointer bg-transparent"
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <input
                          type="text"
                          value={t.label}
                          onChange={(e) => updateThreshold(idx, { label: e.target.value })}
                          onBlur={flushPendingCommit}
                          className="w-full px-2 py-1 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm"
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <input
                          type="text"
                          value={t.categoryValue ?? ''}
                          onChange={(e) =>
                            updateThreshold(idx, { categoryValue: e.target.value.toUpperCase() })
                          }
                          onBlur={flushPendingCommit}
                          className="w-28 px-2 py-1 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm"
                        />
                      </td>
                      <td className="px-2.5 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => removeThreshold(idx)}
                          className="text-light-error hover:underline font-label text-label-sm"
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="p-2 bg-light-surface-container-low border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={addCategoryThreshold}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-label text-label-sm text-light-primary"
                >
                  <span className="material-symbols-outlined text-body-sm">add</span>
                  <span>Tambah Kelas Warna</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  handleImportPresetFile(file);
                  e.target.value = '';
                }
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={handleExportPreset}
              title="Unduh cadangan semua threshold parameter sebagai file JSON"
              className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-label text-label-sm text-light-on-surface"
            >
              Ekspor JSON
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              title="Muat preset threshold parameter dari file JSON"
              className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-label text-label-sm text-light-on-surface"
            >
              Impor JSON
            </button>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {justSaved ? 'Color Set tersimpan.' : 'Tersimpan otomatis.'}
            </span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md"
          >
            Selesai
          </button>
        </div>

        {/* Sub-dialog Range Properties (Nemo-style rule editor) */}
        {rangeEditor && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Range Properties"
            onClick={(e) => {
              if (e.target === e.currentTarget) setRangeEditor(null);
            }}
            className="absolute inset-0 z-20 bg-slate-900/40 flex items-center justify-center p-4"
          >
            <div className="w-full max-w-sm bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-elev-2 overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
                <h3 className="font-headline text-label-lg font-semibold text-light-on-surface">
                  Range Properties
                </h3>
                <button
                  type="button"
                  onClick={() => setRangeEditor(null)}
                  aria-label="Tutup Range Properties"
                  className="w-7 h-7 rounded inline-flex items-center justify-center hover:bg-light-surface-container text-light-on-surface-variant"
                >
                  <span className="material-symbols-outlined text-body-md">close</span>
                </button>
              </div>

              <div className="p-4 flex flex-col gap-3 text-body-sm">
                {/* Description */}
                <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                  <label
                    htmlFor="range-prop-desc"
                    className="font-label text-label-sm text-light-on-surface-variant"
                  >
                    Description:
                  </label>
                  <input
                    id="range-prop-desc"
                    type="text"
                    value={rangeEditor.description}
                    onChange={(e) =>
                      setRangeEditor((prev) => (prev ? { ...prev, description: e.target.value } : null))
                    }
                    placeholder="Kosongkan untuk pakai Limits"
                    className="px-2.5 py-1 rounded bg-light-surface-container-low border border-light-outline-variant font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                {/* Color */}
                <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Color:
                  </span>
                  <div className="flex items-center gap-2">
                    <label
                      className="w-20 h-7 rounded border border-light-outline-variant cursor-pointer overflow-hidden shrink-0"
                      style={{ backgroundColor: rangeEditor.color }}
                      title="Pilih warna"
                    >
                      <input
                        type="color"
                        value={rangeEditor.color}
                        onChange={(e) =>
                          setRangeEditor((prev) => (prev ? { ...prev, color: e.target.value } : null))
                        }
                        className="opacity-0 w-full h-full cursor-pointer"
                      />
                    </label>
                    <div className="flex items-center gap-1">
                      {QUICK_PALETTE_COLORS.map((swatch) => (
                        <button
                          key={swatch.hex}
                          type="button"
                          title={swatch.name}
                          aria-label={`Pilih warna ${swatch.name}`}
                          onClick={() =>
                            setRangeEditor((prev) => (prev ? { ...prev, color: swatch.hex } : null))
                          }
                          className={`w-5 h-5 rounded-sm border ${
                            rangeEditor.color.toUpperCase() === swatch.hex
                              ? 'border-slate-900 ring-1 ring-slate-900'
                              : 'border-light-outline-variant'
                          }`}
                          style={{ backgroundColor: swatch.hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Primary Limit */}
                <div className="grid grid-cols-[90px_1fr] items-start gap-2">
                  <span className="font-label text-label-sm text-light-on-surface-variant pt-1.5">
                    Limits:
                  </span>
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Operator batas pertama"
                        value={rangeEditor.op1}
                        onChange={(e) =>
                          setRangeEditor((prev) =>
                            prev ? { ...prev, op1: e.target.value as PrimaryCompareOp, error: null } : null
                          )
                        }
                        className="w-20 px-2 py-1 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                      >
                        {PRIMARY_COMPARE_OPS.map((op) => (
                          <option key={op} value={op}>
                            {op}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="any"
                        aria-label="Nilai batas pertama"
                        value={rangeEditor.val1Str}
                        onChange={(e) =>
                          setRangeEditor((prev) =>
                            prev ? { ...prev, val1Str: e.target.value, error: null } : null
                          )
                        }
                        className="flex-1 min-w-0 px-2.5 py-1 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    </div>

                    {/* And Checkbox */}
                    <label className="inline-flex items-center gap-2 font-body text-body-sm text-light-on-surface select-none cursor-pointer w-fit">
                      <input
                        type="checkbox"
                        checked={rangeEditor.hasAnd}
                        onChange={(e) =>
                          setRangeEditor((prev) =>
                            prev ? { ...prev, hasAnd: e.target.checked, error: null } : null
                          )
                        }
                        className="rounded border-light-outline-variant accent-light-primary"
                      />
                      <span>And</span>
                    </label>

                    {/* Secondary Limit */}
                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Operator batas kedua"
                        disabled={!rangeEditor.hasAnd}
                        value={rangeEditor.op2}
                        onChange={(e) =>
                          setRangeEditor((prev) =>
                            prev ? { ...prev, op2: e.target.value as SecondaryCompareOp, error: null } : null
                          )
                        }
                        className="w-20 px-2 py-1 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface disabled:opacity-45 focus:border-light-primary focus:outline-none"
                      >
                        {SECONDARY_COMPARE_OPS.map((op) => (
                          <option key={op} value={op}>
                            {op}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="any"
                        aria-label="Nilai batas kedua"
                        disabled={!rangeEditor.hasAnd}
                        value={rangeEditor.val2Str}
                        onChange={(e) =>
                          setRangeEditor((prev) =>
                            prev ? { ...prev, val2Str: e.target.value, error: null } : null
                          )
                        }
                        className="flex-1 min-w-0 px-2.5 py-1 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface disabled:opacity-45 focus:border-light-primary focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Preview & unit */}
                <div className="px-2.5 py-1.5 rounded bg-light-surface-container-low border border-light-outline-variant/70 flex items-center justify-between gap-2 text-label-sm">
                  <span className="font-mono text-light-on-surface">
                    {rangePreviewText}
                    {currentConfig.unit ? ` ${currentConfig.unit}` : ''}
                  </span>
                  <span className="font-body text-light-on-surface-variant">Preview rule</span>
                </div>

                {rangeEditor.error && (
                  <div className="font-body text-label-sm text-light-error">
                    {rangeEditor.error}
                  </div>
                )}
              </div>

              <div className="px-3.5 py-2.5 border-t border-light-outline-variant bg-light-surface-container-low flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleConfirmRangeEditor}
                  className="px-4 py-1 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm"
                >
                  OK
                </button>
                <button
                  type="button"
                  onClick={() => setRangeEditor(null)}
                  className="px-3.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-label text-label-sm text-light-on-surface"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
