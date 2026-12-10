import React, { useEffect, useRef, useState } from 'react';
import type { PlaySpeed, PlayState, SavedColorSetPreset } from '../model/types';

interface AlatPlayToolbarProps {
  activeParamLabel: string;
  activeColorSetPresetName: string | null;
  savedColorSetPresets: SavedColorSetPreset[];
  activeColorSetPresetId: string | null;
  playState: PlayState;
  currentTrack: number;
  totalTracks: number;
  playSpeed: PlaySpeed;
  hasSamples: boolean;
  onTogglePlay: () => void;
  onStop: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onFastRewind: () => void;
  onFastForward: () => void;
  onOpenColorSetDialog: () => void;
  onLoadColorSetPreset: (presetId: string) => void;
  onOpenDebugModal: () => void;
}

export const AlatPlayToolbar: React.FC<AlatPlayToolbarProps> = ({
  activeParamLabel,
  activeColorSetPresetName,
  savedColorSetPresets,
  activeColorSetPresetId,
  playState,
  currentTrack,
  totalTracks,
  playSpeed,
  hasSamples,
  onTogglePlay,
  onStop,
  onPrevTrack,
  onNextTrack,
  onFastRewind,
  onFastForward,
  onOpenColorSetDialog,
  onLoadColorSetPreset,
  onOpenDebugModal,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const isPlaying =
    playState === 'Memutar' || playState === 'Maju Cepat' || playState === 'Mundur Cepat';

  return (
    <div
      aria-label="Toolbar Alat dan Playback"
      className="bg-light-surface-container-low border-b border-light-outline-variant px-4 py-1.5 flex flex-wrap items-center justify-between gap-3 shrink-0"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Menu Alat */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="true"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container font-label text-label-md transition-colors whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-body-md text-light-primary" aria-hidden="true">
              build
            </span>
            <span>Alat</span>
            <span className="material-symbols-outlined text-body-md text-light-on-surface-variant" aria-hidden="true">
              expand_more
            </span>
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label="Menu Alat"
              className="absolute left-0 top-full mt-1 w-56 rounded border border-light-outline-variant bg-light-surface-container-lowest shadow-elev-2 p-1.5 z-[500]"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenColorSetDialog();
                }}
                className="w-full text-left px-2.5 py-1.5 rounded flex items-center gap-2 hover:bg-light-surface-container text-light-on-surface transition-colors"
              >
                <span className="material-symbols-outlined text-body-md text-light-primary" aria-hidden="true">
                  palette
                </span>
                <span className="font-body text-body-sm">Atur Color Set...</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenDebugModal();
                }}
                className="w-full text-left px-2.5 py-1.5 rounded flex items-center gap-2 hover:bg-light-surface-container text-light-on-surface transition-colors"
              >
                <span className="material-symbols-outlined text-body-md text-light-secondary" aria-hidden="true">
                  bug_report
                </span>
                <span className="font-body text-body-sm">Debug Record (.nmf)...</span>
              </button>

              {savedColorSetPresets.length > 0 && (
                <div className="mt-1.5 pt-1.5 border-t border-light-outline-variant">
                  <div className="px-2.5 py-1 font-label text-[11px] text-light-on-surface-variant">
                    Muat Color Set Tersimpan
                  </div>
                  <div className="max-h-40 overflow-y-auto sidebar-scroll flex flex-col gap-0.5">
                    {savedColorSetPresets.map((preset) => {
                      const isActive = preset.id === activeColorSetPresetId;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            onLoadColorSetPreset(preset.id);
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded flex items-center justify-between gap-2 transition-colors ${
                            isActive
                              ? 'bg-light-surface-variant/50 text-light-primary font-medium'
                              : 'hover:bg-light-surface-container text-light-on-surface'
                          }`}
                        >
                          <span className="font-body text-body-sm truncate">{preset.name}</span>
                          {isActive && (
                            <span
                              className="material-symbols-outlined text-body-sm text-light-primary shrink-0"
                              aria-hidden="true"
                            >
                              check
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <span className="w-px h-5 bg-light-outline-variant" aria-hidden="true" />

        {/* Transport Playback */}
        <div
          role="group"
          aria-label="Kontrol Playback Trek"
          className="inline-flex items-center gap-0.5 p-0.5 rounded bg-light-surface-container-lowest border border-light-outline-variant"
        >
          <button
            type="button"
            disabled={!hasSamples}
            onClick={onFastRewind}
            title="Mundur cepat"
            aria-label="Mundur cepat"
            className="px-2 py-1 rounded-sm hover:bg-light-surface-container disabled:opacity-40 text-light-on-surface-variant hover:text-light-on-surface inline-flex items-center justify-center transition-colors"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              fast_rewind
            </span>
          </button>

          <button
            type="button"
            disabled={!hasSamples}
            onClick={onPrevTrack}
            title="Sampel sebelumnya"
            aria-label="Sampel sebelumnya"
            className="px-2 py-1 rounded-sm hover:bg-light-surface-container disabled:opacity-40 text-light-on-surface-variant hover:text-light-on-surface inline-flex items-center justify-center transition-colors"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              skip_previous
            </span>
          </button>

          <button
            type="button"
            disabled={!hasSamples}
            onClick={onTogglePlay}
            aria-pressed={isPlaying}
            title="Play / Pause"
            aria-label="Play atau Pause"
            className="px-2.5 py-1 rounded-sm bg-light-primary text-light-on-primary hover:opacity-90 disabled:opacity-40 inline-flex items-center gap-1 font-label text-label-md transition-colors whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined material-symbols-filled text-body-md" aria-hidden="true">
              {isPlaying ? 'pause' : 'play_arrow'}
            </span>
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            disabled={!hasSamples}
            onClick={onStop}
            title="Stop"
            aria-label="Stop"
            className="px-2 py-1 rounded-sm hover:bg-light-surface-container disabled:opacity-40 text-light-on-surface-variant hover:text-light-error inline-flex items-center justify-center transition-colors"
          >
            <span className="material-symbols-outlined material-symbols-filled text-body-md" aria-hidden="true">
              stop
            </span>
          </button>

          <button
            type="button"
            disabled={!hasSamples}
            onClick={onNextTrack}
            title="Sampel berikutnya"
            aria-label="Sampel berikutnya"
            className="px-2 py-1 rounded-sm hover:bg-light-surface-container disabled:opacity-40 text-light-on-surface-variant hover:text-light-on-surface inline-flex items-center justify-center transition-colors"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              skip_next
            </span>
          </button>

          <button
            type="button"
            disabled={!hasSamples}
            onClick={onFastForward}
            title="Maju cepat"
            aria-label="Maju cepat"
            className="px-2 py-1 rounded-sm hover:bg-light-surface-container disabled:opacity-40 text-light-on-surface-variant hover:text-light-on-surface inline-flex items-center justify-center transition-colors"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              fast_forward
            </span>
          </button>
        </div>

        {/* Tombol pintas Edit Color Set & Debug */}
        <button
          type="button"
          onClick={onOpenColorSetDialog}
          className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded text-label-sm font-label text-light-on-surface-variant hover:text-light-primary hover:bg-light-surface-container transition-colors whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            palette
          </span>
          <span>Color Set</span>
        </button>

        <button
          type="button"
          onClick={onOpenDebugModal}
          className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded text-label-sm font-label text-light-on-surface-variant hover:text-light-primary hover:bg-light-surface-container transition-colors whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            code
          </span>
          <span>Debug Record</span>
        </button>
      </div>

      {/* Indikator Status Playback & Color Set */}
      <div className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
        {playState} · Trek {hasSamples ? currentTrack : 0}/{totalTracks} · {playSpeed} · Color Set:{' '}
        <span className="text-light-on-surface font-medium">{activeParamLabel}</span>
        {activeColorSetPresetName && (
          <>
            {' '}
            · Preset:{' '}
            <span className="text-light-primary font-medium">{activeColorSetPresetName}</span>
          </>
        )}
      </div>
    </div>
  );
};
