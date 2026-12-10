import React, { useMemo, useState } from 'react';
import { getColorForNumericValue } from '../model/colorSets';
import type {
  AppMode,
  ColorSetConfig,
  LogGridPanelState,
  MergedSample,
  PlotParamKey,
} from '../model/types';

interface LogGridTableProps {
  samples: MergedSample[];
  selectedSampleIndex: number | null;
  onSelectSampleIndex: (index: number) => void;
  unmatchedSampleIds: Set<string>;
  colorSets: Record<PlotParamKey, ColorSetConfig>;
  activeParam: PlotParamKey | null;
  mode: AppMode;
  onUpdateSampleNote: (sampleId: string, note: string) => void;
  panelState: LogGridPanelState;
  onMinimize: () => void;
  onRestore: () => void;
  onClose: () => void;
}

type SortColumn =
  | 'index'
  | 'timeStr'
  | 'servingBand'
  | 'pci'
  | 'rsrp'
  | 'rsrq'
  | 'sinr'
  | 'nrPci'
  | 'nrRsrp'
  | 'nrRsrpNthBest'
  | 'nrRsrpSs'
  | 'nrSinr'
  | 'appThroughputDlMbps'
  | 'phyThroughputDlMbps'
  | 'lat';

const PAGE_SIZE = 100;

export const LogGridTable: React.FC<LogGridTableProps> = ({
  samples,
  selectedSampleIndex,
  onSelectSampleIndex,
  unmatchedSampleIds,
  colorSets,
  activeParam,
  mode,
  onUpdateSampleNote,
  panelState,
  onMinimize,
  onRestore,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [gpsFilter, setGpsFilter] = useState<'all' | 'valid' | 'invalid'>('all');
  const [sortCol, setSortCol] = useState<SortColumn>('index');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(0);

  const hasNrData = useMemo(
    () =>
      samples.some(
        (s) =>
          s.nrRsrp !== undefined ||
          s.nrSinr !== undefined ||
          s.nrRsrpNthBest !== undefined ||
          s.nrRsrpSs !== undefined
      ),
    [samples]
  );
  const show5gCols = hasNrData || (activeParam?.startsWith('nr_') ?? false);
  const hasLteData = useMemo(
    () => samples.some((s) => s.rsrp !== undefined || s.pci !== undefined),
    [samples]
  );
  const showLteCols = !show5gCols || hasLteData;

  const handleSort = (col: SortColumn) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
    setPage(0);
  };

  const processedSamples = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = samples.filter((s) => {
      if (gpsFilter === 'valid' && !s.hasValidGps) return false;
      if (gpsFilter === 'invalid' && s.hasValidGps) return false;
      if (!q) return true;
      return (
        String(s.index).includes(q) ||
        s.timeStr.toLowerCase().includes(q) ||
        String(s.pci ?? '').includes(q) ||
        String(s.nrPci ?? '').includes(q) ||
        (s.servingBand ?? '').toLowerCase().includes(q) ||
        (s.nrBand ?? '').toLowerCase().includes(q) ||
        (s.note ?? '').toLowerCase().includes(q)
      );
    });

    const sorted = [...filtered].sort((a, b) => {
      const av = a[sortCol];
      const bv = b[sortCol];
      if (av === undefined && bv === undefined) return 0;
      if (av === undefined) return 1;
      if (bv === undefined) return -1;
      let cmp = 0;
      if (typeof av === 'number' && typeof bv === 'number') {
        cmp = av - bv;
      } else {
        cmp = String(av).localeCompare(String(bv));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [samples, search, gpsFilter, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(processedSamples.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageRows = processedSamples.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const renderSortIcon = (col: SortColumn) => {
    if (sortCol !== col) return null;
    return (
      <span className="material-symbols-outlined text-label-sm ml-0.5" aria-hidden="true">
        {sortDir === 'asc' ? 'arrow_upward' : 'arrow_downward'}
      </span>
    );
  };

  const windowControls = (
    <div className="inline-flex items-center gap-0.5 ml-1 pl-1.5 border-l border-light-outline-variant shrink-0">
      <button
        type="button"
        onClick={onMinimize}
        title="Minimize LogGrid"
        aria-label="Minimize LogGrid"
        className="w-7 h-7 rounded inline-flex items-center justify-center text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container transition-colors"
      >
        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
          minimize
        </span>
      </button>
      <button
        type="button"
        onClick={onClose}
        title="Tutup LogGrid"
        aria-label="Tutup LogGrid"
        className="w-7 h-7 rounded inline-flex items-center justify-center text-light-on-surface-variant hover:text-light-error hover:bg-light-surface-container transition-colors"
      >
        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
          close
        </span>
      </button>
    </div>
  );

  if (panelState === 'minimized') {
    return (
      <div className="px-3 py-1.5 bg-light-surface-container-low flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onRestore}
          title="Klik untuk memunculkan kembali LogGrid"
          className="flex items-center gap-2 text-left hover:text-light-primary transition-colors min-w-0"
        >
          <span className="material-symbols-outlined text-body-md text-light-primary" aria-hidden="true">
            table_rows
          </span>
          <span className="font-label text-label-md font-semibold text-light-on-surface">
            LogGrid
          </span>
          <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums truncate">
            {samples.length > 0
              ? `${processedSamples.length.toLocaleString('id-ID')} baris${
                  selectedSampleIndex !== null ? ` · Trek #${selectedSampleIndex}` : ''
                }`
              : 'Kosong'}
          </span>
        </button>

        <div className="inline-flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onRestore}
            title="Munculkan kembali LogGrid"
            aria-label="Munculkan kembali LogGrid"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-label text-label-sm text-light-primary transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              keyboard_arrow_up
            </span>
            <span>Tampilkan</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Tutup LogGrid"
            aria-label="Tutup LogGrid"
            className="w-7 h-7 rounded inline-flex items-center justify-center text-light-on-surface-variant hover:text-light-error hover:bg-light-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      </div>
    );
  }

  if (samples.length === 0) {
    return (
      <div className="h-full flex flex-col bg-light-surface-container-lowest overflow-hidden">
        <div className="px-3 py-1.5 border-b border-light-outline-variant bg-light-surface-container-low/70 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <span className="font-label text-label-md font-semibold text-light-on-surface">
              LogGrid
            </span>
            <span className="font-mono text-label-sm text-light-on-surface-variant">
              0 baris
            </span>
          </div>
          {windowControls}
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <span className="material-symbols-outlined text-headline-md text-light-outline mb-1" aria-hidden="true">
            table_rows
          </span>
          <div className="font-label text-label-md text-light-on-surface">LogGrid Kosong</div>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
            Muat dan pilih logfile <span className="font-mono">.nmf</span> di sidebar kiri untuk melihat tabel sampel gabungan.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-light-surface-container-lowest overflow-hidden">
      {/* Bar Kontrol LogGrid */}
      <div className="px-3 py-1.5 border-b border-light-outline-variant bg-light-surface-container-low/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <span className="font-label text-label-md font-semibold text-light-on-surface">
            LogGrid
          </span>
          <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
            {processedSamples.length.toLocaleString('id-ID')} baris
            {mode === 'edited' ? ' · Mode Edit Catatan Aktif' : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="Filter waktu, PCI, band..."
            aria-label="Filter baris LogGrid"
            className="w-44 px-2.5 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant text-body-sm font-body text-light-on-surface focus:border-light-primary focus:outline-none"
          />

          <div className="inline-flex items-center p-0.5 rounded bg-light-surface-container border border-light-outline-variant gap-0.5">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'valid', label: 'GPS Valid' },
                { id: 'invalid', label: 'Tanpa GPS' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setGpsFilter(opt.id);
                  setPage(0);
                }}
                className={`px-2 py-0.5 rounded-sm font-label text-label-sm whitespace-nowrap transition-colors ${
                  gpsFilter === opt.id
                    ? 'bg-light-surface-container-lowest text-light-primary'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="inline-flex items-center gap-1 font-mono text-label-sm tabular-nums">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="px-1.5 py-0.5 rounded border border-light-outline-variant hover:bg-light-surface-container disabled:opacity-40"
              >
                ‹
              </button>
              <span className="text-light-on-surface-variant">
                {safePage + 1}/{totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="px-1.5 py-0.5 rounded border border-light-outline-variant hover:bg-light-surface-container disabled:opacity-40"
              >
                ›
              </button>
            </div>
          )}

          {windowControls}
        </div>
      </div>

      {/* Tabel Data */}
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse font-mono text-label-sm tabular-nums">
          <thead className="sticky top-0 z-10 bg-light-surface-container border-b border-light-outline-variant text-light-on-surface-variant font-label">
            <tr>
              <th className="px-2.5 py-1.5 text-left whitespace-nowrap">
                <button type="button" onClick={() => handleSort('index')} className="inline-flex items-center hover:text-light-primary">
                  Trek {renderSortIcon('index')}
                </button>
              </th>
              <th className="px-2.5 py-1.5 text-left whitespace-nowrap">
                <button type="button" onClick={() => handleSort('timeStr')} className="inline-flex items-center hover:text-light-primary">
                  Waktu {renderSortIcon('timeStr')}
                </button>
              </th>
              {show5gCols && (
                <>
                  <th className="px-2.5 py-1.5 text-right whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('nrPci')} className="inline-flex items-center hover:text-light-primary">
                      5G PCI {renderSortIcon('nrPci')}
                    </button>
                  </th>
                  <th className="px-2.5 py-1.5 text-right whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('nrRsrp')} className="inline-flex items-center hover:text-light-primary">
                      SS-RSRP Serving (dBm) {renderSortIcon('nrRsrp')}
                    </button>
                  </th>
                  <th className="px-2.5 py-1.5 text-right whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('nrRsrpNthBest')} className="inline-flex items-center hover:text-light-primary">
                      SS-RSRP Nth Best {renderSortIcon('nrRsrpNthBest')}
                    </button>
                  </th>
                  <th className="px-2.5 py-1.5 text-right whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('nrRsrpSs')} className="inline-flex items-center hover:text-light-primary">
                      SS-RSRP {renderSortIcon('nrRsrpSs')}
                    </button>
                  </th>
                  <th className="px-2.5 py-1.5 text-right whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('nrSinr')} className="inline-flex items-center hover:text-light-primary">
                      SS-SINR (dB) {renderSortIcon('nrSinr')}
                    </button>
                  </th>
                </>
              )}
              {showLteCols && (
                <>
                  <th className="px-2.5 py-1.5 text-left whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('servingBand')} className="inline-flex items-center hover:text-light-primary">
                      Band {renderSortIcon('servingBand')}
                    </button>
                  </th>
                  <th className="px-2.5 py-1.5 text-right whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('pci')} className="inline-flex items-center hover:text-light-primary">
                      PCI {renderSortIcon('pci')}
                    </button>
                  </th>
                  <th className="px-2.5 py-1.5 text-right whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('rsrp')} className="inline-flex items-center hover:text-light-primary">
                      RSRP (dBm) {renderSortIcon('rsrp')}
                    </button>
                  </th>
                  <th className="px-2.5 py-1.5 text-right whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('rsrq')} className="inline-flex items-center hover:text-light-primary">
                      RSRQ (dB) {renderSortIcon('rsrq')}
                    </button>
                  </th>
                  <th className="px-2.5 py-1.5 text-right whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('sinr')} className="inline-flex items-center hover:text-light-primary">
                      SINR (dB) {renderSortIcon('sinr')}
                    </button>
                  </th>
                </>
              )}
              <th className="px-2.5 py-1.5 text-right whitespace-nowrap">
                <button type="button" onClick={() => handleSort('appThroughputDlMbps')} className="inline-flex items-center hover:text-light-primary">
                  APP THP (Mbps) {renderSortIcon('appThroughputDlMbps')}
                </button>
              </th>
              {showLteCols && (
                <th className="px-2.5 py-1.5 text-right whitespace-nowrap">
                  <button type="button" onClick={() => handleSort('phyThroughputDlMbps')} className="inline-flex items-center hover:text-light-primary">
                    PHY THP (Mbps) {renderSortIcon('phyThroughputDlMbps')}
                  </button>
                </th>
              )}
              <th className="px-2.5 py-1.5 text-right whitespace-nowrap">
                <button type="button" onClick={() => handleSort('lat')} className="inline-flex items-center hover:text-light-primary">
                  Lat / Lon {renderSortIcon('lat')}
                </button>
              </th>
              <th className="px-2.5 py-1.5 text-left whitespace-nowrap">Catatan / Status</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-light-outline-variant/60">
            {pageRows.map((s) => {
              const isSelected = s.index === selectedSampleIndex;
              const isUnmatched = unmatchedSampleIds.has(s.id);
              const rsrpHex = getColorForNumericValue(s.rsrp, colorSets.rsrp);
              const nrRsrpHex = getColorForNumericValue(s.nrRsrp, colorSets.nr_rsrp);
              const nrSinrHex = getColorForNumericValue(s.nrSinr, colorSets.nr_sinr);
              return (
                <tr
                  key={s.id}
                  onClick={() => onSelectSampleIndex(s.index)}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-light-surface-variant/75 text-light-on-surface font-medium'
                      : 'hover:bg-light-surface-container-low/80 text-light-on-surface'
                  }`}
                >
                  <td className="px-2.5 py-1.5 text-light-primary font-semibold">#{s.index}</td>
                  <td className="px-2.5 py-1.5 whitespace-nowrap">
                    {s.timeStr}
                  </td>
                  {show5gCols && (
                    <>
                      <td className="px-2.5 py-1.5 text-right whitespace-nowrap">
                        {s.nrPci ?? '—'}
                      </td>
                      <td className="px-2.5 py-1.5 text-right whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 justify-end">
                          {s.nrRsrp !== undefined && (
                            <span
                              className="inline-block w-2.5 h-2.5 rounded-[2px] border border-black/15 shrink-0"
                              style={{ backgroundColor: nrRsrpHex }}
                            />
                          )}
                          <span>{s.nrRsrp !== undefined ? s.nrRsrp.toFixed(1) : '—'}</span>
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5 text-right whitespace-nowrap">
                        {s.nrRsrpNthBest !== undefined ? s.nrRsrpNthBest.toFixed(1) : '—'}
                      </td>
                      <td className="px-2.5 py-1.5 text-right whitespace-nowrap">
                        {s.nrRsrpSs !== undefined ? s.nrRsrpSs.toFixed(1) : '—'}
                      </td>
                      <td className="px-2.5 py-1.5 text-right whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 justify-end">
                          {s.nrSinr !== undefined && (
                            <span
                              className="inline-block w-2.5 h-2.5 rounded-[2px] border border-black/15 shrink-0"
                              style={{ backgroundColor: nrSinrHex }}
                            />
                          )}
                          <span>{s.nrSinr !== undefined ? s.nrSinr.toFixed(1) : '—'}</span>
                        </span>
                      </td>
                    </>
                  )}
                  {showLteCols && (
                    <>
                      <td className="px-2.5 py-1.5 whitespace-nowrap">
                        {s.servingBand ?? '—'}
                      </td>
                      <td className="px-2.5 py-1.5 text-right whitespace-nowrap">
                        <span className={isUnmatched ? 'text-light-error font-semibold' : ''}>
                          {s.pci ?? '—'}
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5 text-right whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 justify-end">
                          {s.rsrp !== undefined && (
                            <span
                              className="inline-block w-2.5 h-2.5 rounded-[2px] border border-black/15 shrink-0"
                              style={{ backgroundColor: rsrpHex }}
                            />
                          )}
                          <span>{s.rsrp !== undefined ? s.rsrp.toFixed(1) : '—'}</span>
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5 text-right">
                        {s.rsrq !== undefined ? s.rsrq.toFixed(1) : '—'}
                      </td>
                      <td className="px-2.5 py-1.5 text-right">
                        {s.sinr !== undefined ? s.sinr.toFixed(1) : '—'}
                      </td>
                    </>
                  )}
                  <td className="px-2.5 py-1.5 text-right">
                    {s.appThroughputDlMbps !== undefined ? s.appThroughputDlMbps.toFixed(2) : '—'}
                  </td>
                  {showLteCols && (
                    <td className="px-2.5 py-1.5 text-right">
                      {s.phyThroughputDlMbps !== undefined ? s.phyThroughputDlMbps.toFixed(2) : '—'}
                    </td>
                  )}
                  <td className="px-2.5 py-1.5 text-right whitespace-nowrap text-light-on-surface-variant">
                    {s.hasValidGps
                      ? `${s.lat.toFixed(5)}, ${s.lon.toFixed(5)}`
                      : 'GPS tidak valid'}
                  </td>
                  <td className="px-2.5 py-1.5 min-w-[140px]">
                    {mode === 'edited' ? (
                      <input
                        type="text"
                        value={s.note ?? ''}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => onUpdateSampleNote(s.id, e.target.value)}
                        placeholder="Tambah catatan..."
                        className="w-full px-1.5 py-0.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    ) : (
                      <span className="font-body text-label-sm text-light-on-surface-variant">
                        {s.note ||
                          (isUnmatched
                            ? 'PCI tidak di BTS'
                            : !s.hasValidGps
                              ? 'Tanpa koordinat GPS'
                              : `${s.neighbors.length} neighbor`)}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
