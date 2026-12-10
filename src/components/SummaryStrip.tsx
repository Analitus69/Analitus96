import React from 'react';
import type { WorkspaceView } from '../model/types';

interface SummaryStripProps {
  avgRsrp: number | null;
  avgSinr: number | null;
  avgAppThp: number | null;
  avgPhyThp: number | null;
  is5gActive?: boolean;
  totalSamples: number;
  validGpsCount: number;
  unmatchedPciCount: number;
  hasBtsLoaded: boolean;
  workspaceView: WorkspaceView;
  onChangeWorkspaceView: (view: WorkspaceView) => void;
  isLogGridHidden: boolean;
  onShowLogGrid: () => void;
}

export const SummaryStrip: React.FC<SummaryStripProps> = ({
  avgRsrp,
  avgSinr,
  avgAppThp,
  avgPhyThp,
  is5gActive = false,
  totalSamples,
  validGpsCount,
  unmatchedPciCount,
  hasBtsLoaded,
  workspaceView,
  onChangeWorkspaceView,
  isLogGridHidden,
  onShowLogGrid,
}) => {
  return (
    <div className="bg-light-surface-container-lowest border-b border-light-outline-variant px-4 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0">
      {/* Kartu Ringkasan (clean hairline metrics, tabular numerals) */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
        <div>
          <div className="font-label text-label-sm text-light-on-surface-variant">
            {is5gActive ? 'Rata-rata SS-RSRP (5G)' : 'Rata-rata RSRP'}
          </div>
          <div className="font-mono text-mono-md font-semibold text-light-on-surface tabular-nums">
            {avgRsrp !== null ? `${avgRsrp.toFixed(1)} dBm` : '—'}
          </div>
        </div>

        <span className="w-px h-7 bg-light-outline-variant/70 hidden sm:inline-block" aria-hidden="true" />

        <div>
          <div className="font-label text-label-sm text-light-on-surface-variant">
            {is5gActive ? 'Rata-rata SS-SINR (5G)' : 'Rata-rata SINR'}
          </div>
          <div className="font-mono text-mono-md font-semibold text-light-on-surface tabular-nums">
            {avgSinr !== null ? `${avgSinr.toFixed(1)} dB` : '—'}
          </div>
        </div>

        <span className="w-px h-7 bg-light-outline-variant/70 hidden sm:inline-block" aria-hidden="true" />

        <div>
          <div className="font-label text-label-sm text-light-on-surface-variant">
            {is5gActive ? 'Rata-rata APP THP (5G)' : 'App / PHY THP DL'}
          </div>
          <div className="font-mono text-mono-md font-semibold text-light-on-surface tabular-nums">
            {is5gActive ? (
              avgAppThp !== null ? `${avgAppThp.toFixed(2)} Mbps` : '—'
            ) : (
              <>
                {avgAppThp !== null ? `${avgAppThp.toFixed(2)}` : '—'}
                <span className="text-light-on-surface-variant font-normal"> / </span>
                {avgPhyThp !== null ? `${avgPhyThp.toFixed(2)} Mbps` : '—'}
              </>
            )}
          </div>
        </div>

        <span className="w-px h-7 bg-light-outline-variant/70 hidden sm:inline-block" aria-hidden="true" />

        <div>
          <div className="font-label text-label-sm text-light-on-surface-variant">Jumlah Sampel</div>
          <div className="font-mono text-mono-md font-semibold text-light-on-surface tabular-nums">
            {totalSamples.toLocaleString('id-ID')}
            <span className="text-label-sm font-normal text-light-on-surface-variant ml-1">
              ({validGpsCount.toLocaleString('id-ID')} GPS)
            </span>
          </div>
        </div>

        {hasBtsLoaded && totalSamples > 0 && (
          <>
            <span className="w-px h-7 bg-light-outline-variant/70 hidden md:inline-block" aria-hidden="true" />
            <div>
              <div className="font-label text-label-sm text-light-on-surface-variant">PCI Tanpa BTS</div>
              <div
                className={`font-mono text-mono-md font-semibold tabular-nums ${
                  unmatchedPciCount > 0 ? 'text-light-error' : 'text-success'
                }`}
              >
                {unmatchedPciCount.toLocaleString('id-ID')}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Toggle Tampilan: Tampilkan LogGrid + Split / LogGrid / Peta & Grafik */}
      <div className="flex items-center gap-2 shrink-0">
        {isLogGridHidden && (
          <button
            type="button"
            onClick={onShowLogGrid}
            title="Munculkan kembali panel LogGrid"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-primary/40 bg-light-surface-variant/60 hover:bg-light-surface-variant font-label text-label-sm text-light-primary transition-colors whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              table_rows
            </span>
            <span>Tampilkan LogGrid</span>
          </button>
        )}

        <div
          role="group"
          aria-label="Mode tampilan ruang kerja"
          className="inline-flex items-center p-0.5 rounded bg-light-surface-container border border-light-outline-variant gap-0.5 shrink-0"
        >
          {(
            [
              { id: 'split', label: 'Split' },
              { id: 'grid', label: 'LogGrid' },
              { id: 'map-chart', label: 'Peta & Info' },
            ] as Array<{ id: WorkspaceView; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeWorkspaceView(item.id)}
              className={`px-2.5 py-1 rounded-sm font-label text-label-sm transition-colors whitespace-nowrap shrink-0 ${
                workspaceView === item.id
                  ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant/60'
                  : 'text-light-on-surface-variant hover:text-light-on-surface border border-transparent'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
