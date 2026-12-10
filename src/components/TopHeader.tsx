import React from 'react';
import type { AppMode } from '../model/types';

interface TopHeaderProps {
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  activeFileName: string | null;
  hasUnsavedChanges: boolean;
  canExportCsv: boolean;
  onExportCsv: () => void;
  onToggleMobileRail: () => void;
  isMobileRailOpen: boolean;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  mode,
  onModeChange,
  activeFileName,
  hasUnsavedChanges,
  canExportCsv,
  onExportCsv,
  onToggleMobileRail,
  isMobileRailOpen,
}) => {
  return (
    <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-4 py-2 flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-4 min-w-0">
        <button
          type="button"
          onClick={onToggleMobileRail}
          aria-expanded={isMobileRailOpen}
          aria-label="Tampilkan atau sembunyikan panel kiri"
          className="md:hidden w-8 h-8 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface inline-flex items-center justify-center hover:bg-light-surface-container transition-colors shrink-0"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            {isMobileRailOpen ? 'close' : 'menu'}
          </span>
        </button>

        {/* Logo DT ANALYZER */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded bg-light-primary text-light-on-primary flex items-center justify-center">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              cell_tower
            </span>
          </div>
          <span className="font-headline text-title-md font-bold tracking-tight text-light-on-surface whitespace-nowrap shrink-0">
            DT ANALYZER
          </span>
        </div>

        <span className="hidden sm:inline-block w-px h-5 bg-light-outline-variant shrink-0" aria-hidden="true" />

        {/* Tab Mode Edited / Analyze */}
        <nav
          aria-label="Mode aplikasi"
          className="inline-flex items-center p-0.5 rounded bg-light-surface-container border border-light-outline-variant gap-0.5 shrink-0"
        >
          <button
            type="button"
            onClick={() => onModeChange('edited')}
            aria-current={mode === 'edited' ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm font-label text-label-md transition-colors whitespace-nowrap shrink-0 ${
              mode === 'edited'
                ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant/60'
                : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low border border-transparent'
            }`}
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              edit_note
            </span>
            <span>Edited</span>
          </button>

          <button
            type="button"
            onClick={() => onModeChange('analyze')}
            aria-current={mode === 'analyze' ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm font-label text-label-md transition-colors whitespace-nowrap shrink-0 ${
              mode === 'analyze'
                ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant/60'
                : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low border border-transparent'
            }`}
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              analytics
            </span>
            <span>Analyze</span>
          </button>
        </nav>

        <span className="hidden lg:inline-block w-px h-5 bg-light-outline-variant shrink-0" aria-hidden="true" />

        {/* Nama file aktif */}
        <div className="hidden lg:flex items-center gap-2 text-body-sm text-light-on-surface-variant min-w-0">
          <span className="font-mono text-mono-sm text-light-on-surface truncate max-w-80">
            {activeFileName ?? 'Belum ada file aktif'}
          </span>
          {hasUnsavedChanges && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-warning font-label text-label-sm whitespace-nowrap">
                Diubah
              </span>
            </>
          )}
        </div>
      </div>

      {/* Tombol Ekspor CSV */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onExportCsv}
          disabled={!canExportCsv}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-45 disabled:cursor-not-allowed font-label text-label-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary"
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            download
          </span>
          <span>Ekspor CSV</span>
        </button>
      </div>
    </header>
  );
};
