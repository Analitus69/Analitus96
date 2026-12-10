import React, { useMemo, useState } from 'react';
import type { LoadedLogFile } from '../model/types';
import { DEFAULT_NMF_FIELD_MAP } from '../parser/fieldMap';

interface DebugRecordModalProps {
  isOpen: boolean;
  activeLogfile: LoadedLogFile | null;
  onClose: () => void;
}

export const DebugRecordModal: React.FC<DebugRecordModalProps> = ({
  isOpen,
  activeLogfile,
  onClose,
}) => {
  const [selectedCode, setSelectedCode] = useState<string>('ALL');
  const [tab, setTab] = useState<'records' | 'fieldmap'>('records');

  const availableCodes = useMemo(() => {
    if (!activeLogfile) return [];
    const set = new Set(activeLogfile.debugSamples.map((d) => d.code));
    return Array.from(set).sort();
  }, [activeLogfile]);

  const filteredDebug = useMemo(() => {
    if (!activeLogfile) return [];
    if (selectedCode === 'ALL') return activeLogfile.debugSamples;
    return activeLogfile.debugSamples.filter((d) => d.code === selectedCode);
  }, [activeLogfile, selectedCode]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Debug Record Nemo NMF"
      className="fixed inset-0 z-[1000] bg-slate-900/45 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-4xl bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-elev-2 flex flex-col max-h-[90vh] overflow-hidden">
        <div className="px-4 py-3 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-title-md text-light-on-surface">
              Debug Record & Verifikasi Parser (.nmf)
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {activeLogfile
                ? `${activeLogfile.name} · ${activeLogfile.stats.totalLines.toLocaleString('id-ID')} baris · durasi parse ${activeLogfile.stats.parseDurationMs} ms`
                : 'Belum ada logfile aktif untuk diperiksa.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="w-8 h-8 rounded inline-flex items-center justify-center hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-title-md">close</span>
          </button>
        </div>

        <div className="px-4 py-2 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-2 bg-light-surface-container/40">
          <div className="inline-flex items-center p-0.5 rounded bg-light-surface-container border border-light-outline-variant gap-0.5">
            <button
              type="button"
              onClick={() => setTab('records')}
              className={`px-3 py-1 rounded-sm font-label text-label-sm ${
                tab === 'records'
                  ? 'bg-light-surface-container-lowest text-light-primary'
                  : 'text-light-on-surface-variant'
              }`}
            >
              Baris Mentah vs Hasil Parse
            </button>
            <button
              type="button"
              onClick={() => setTab('fieldmap')}
              className={`px-3 py-1 rounded-sm font-label text-label-sm ${
                tab === 'fieldmap'
                  ? 'bg-light-surface-container-lowest text-light-primary'
                  : 'text-light-on-surface-variant'
              }`}
            >
              Konfigurasi Field-Map
            </button>
          </div>

          {tab === 'records' && activeLogfile && (
            <label className="flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant">
              <span>Filter kode:</span>
              <select
                value={selectedCode}
                onChange={(e) => setSelectedCode(e.target.value)}
                className="px-2 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant font-mono text-label-sm text-light-on-surface"
              >
                <option value="ALL">Semua ({activeLogfile.debugSamples.length})</option>
                {availableCodes.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {tab === 'fieldmap' ? (
            <div className="flex flex-col gap-2">
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Definisi indeks kolom aktif dari <span className="font-mono text-light-on-surface">src/parser/fieldMap.ts</span>:
              </p>
              <pre className="p-3 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-[11px] text-light-on-surface overflow-x-auto">
                {JSON.stringify(DEFAULT_NMF_FIELD_MAP, null, 2)}
              </pre>
            </div>
          ) : !activeLogfile ? (
            <div className="py-10 text-center text-body-sm text-light-on-surface-variant">
              Muat logfile <span className="font-mono">.nmf</span> terlebih dahulu untuk melihat inspeksi record mentah dan hasil parse.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {/* Ringkasan Statistik Record */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-label-sm tabular-nums">
                <div>
                  <span className="text-light-on-surface-variant block font-label">GPS / Valid</span>
                  <span className="font-semibold text-light-on-surface">
                    {activeLogfile.stats.gpsCount} / {activeLogfile.stats.validGpsCount}
                  </span>
                </div>
                <div>
                  <span className="text-light-on-surface-variant block font-label">CELLMEAS LTE</span>
                  <span className="font-semibold text-light-on-surface">
                    {activeLogfile.stats.cellmeasLteCount}
                  </span>
                </div>
                <div>
                  <span className="text-light-on-surface-variant block font-label">CQI / PHRATE</span>
                  <span className="font-semibold text-light-on-surface">
                    {activeLogfile.stats.cqiCount} / {activeLogfile.stats.phrateCount}
                  </span>
                </div>
                <div>
                  <span className="text-light-on-surface-variant block font-label">CI / DRATE</span>
                  <span className="font-semibold text-light-on-surface">
                    {activeLogfile.stats.ciCount} / {activeLogfile.stats.drateCount}
                  </span>
                </div>
              </div>

              {/* Record Tahap 2 yang ikut terparse */}
              {Object.keys(activeLogfile.stage2RecordCounts).length > 0 && (
                <div className="font-mono text-label-sm text-light-on-surface-variant">
                  Record tahap 2 terparse:{' '}
                  {Object.entries(activeLogfile.stage2RecordCounts)
                    .map(([k, v]) => `${k} (${v})`)
                    .join(' · ')}
                </div>
              )}

              {/* Daftar Baris Mentah vs Hasil Parse */}
              <div className="flex flex-col gap-2">
                {filteredDebug.map((item, idx) => (
                  <div
                    key={`${item.lineNumber}-${idx}`}
                    className="border border-light-outline-variant rounded overflow-hidden"
                  >
                    <div className="px-2.5 py-1 bg-light-surface-container/60 border-b border-light-outline-variant flex items-center justify-between font-mono text-label-sm">
                      <span className="font-semibold text-light-primary">{item.code}</span>
                      <span className="text-light-on-surface-variant">Baris #{item.lineNumber}</span>
                    </div>
                    <div className="p-2.5 grid grid-cols-1 md:grid-cols-2 gap-2.5 bg-light-surface-container-lowest">
                      <div>
                        <div className="font-label text-[11px] text-light-on-surface-variant mb-1">
                          Baris Mentah (.nmf)
                        </div>
                        <pre className="p-2 rounded bg-light-surface-container-low font-mono text-[11px] text-light-on-surface overflow-x-auto whitespace-pre-wrap break-all">
                          {item.rawLine}
                        </pre>
                      </div>
                      <div>
                        <div className="font-label text-[11px] text-light-on-surface-variant mb-1">
                          Hasil Parse Terstruktur
                        </div>
                        <pre className="p-2 rounded bg-light-surface-container-low font-mono text-[11px] text-light-primary overflow-x-auto">
                          {JSON.stringify(item.parsed, null, 2)}
                        </pre>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
