import React, { useState } from 'react';
import type { MapToolId } from './mapToolsUtils';

interface MapToolsPanelProps {
  activeTool: MapToolId;
  onSelectTool: (tool: MapToolId) => void;
  hasActiveDrawPoints: boolean;
  measureCount: number;
  polygonCount: number;
  activeStatusText?: string | null;
  onFinishDraw: () => void;
  onUndoDrawPoint: () => void;
  onClearMeasurements: () => void;
  onClearPolygons: () => void;
  onCenterOnSelectedSample: () => void;
  onFitRoute: () => void;
  hasSelectedSample: boolean;
}

interface ToolButtonDef {
  id: MapToolId;
  label: string;
  hint: string;
  icon: React.ReactNode;
}

const TOOL_BUTTONS: ToolButtonDef[] = [
  {
    id: 'select',
    label: 'Arrow (Select)',
    hint: 'Klik titik plot/sampel di peta untuk memilih',
    icon: (
      <svg viewBox="0 0 20 20" className="w-4 h-4" fill="none" aria-hidden="true">
        <path
          d="M5 3.2L15.2 11.4L10.3 12.1L12.6 16.5L10.7 17.5L8.4 13.1L5 15.8V3.2Z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'pan',
    label: 'Pan',
    hint: 'Seret peta untuk menggeser tampilan',
    icon: (
      <svg viewBox="0 0 20 20" className="w-4 h-4" fill="none" aria-hidden="true">
        <path
          d="M7.5 10.5V5.3C7.5 4.7 7.9 4.2 8.5 4.2C9.1 4.2 9.5 4.7 9.5 5.3V9.5M9.5 9.5V4.2C9.5 3.6 9.9 3.1 10.5 3.1C11.1 3.1 11.5 3.6 11.5 4.2V9.5M11.5 9.5V5.1C11.5 4.5 11.9 4 12.5 4C13.1 4 13.5 4.5 13.5 5.1V10.1M13.5 10.1V7.2C13.5 6.6 13.9 6.1 14.5 6.1C15.1 6.1 15.5 6.6 15.5 7.2V12.2C15.5 15.1 13.3 17 10.6 17H9.6C7.6 17 6.3 15.8 5.4 14.2L3.9 11.6C3.6 11 3.8 10.3 4.3 10C4.9 9.7 5.6 9.9 6 10.4L7.5 12V10.5Z"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'zoom-in',
    label: 'Zoom In',
    hint: 'Klik peta atau seret kotak area untuk memperbesar',
    icon: (
      <svg viewBox="0 0 20 20" className="w-4 h-4" fill="none" aria-hidden="true">
        <circle cx="8.8" cy="8.8" r="5.3" stroke="currentColor" strokeWidth="1.6" />
        <path
          d="M8.8 6.4V11.2M6.4 8.8H11.2M12.9 12.9L16.7 16.7"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: 'zoom-out',
    label: 'Zoom Out',
    hint: 'Klik peta untuk memperkecil tampilan',
    icon: (
      <svg viewBox="0 0 20 20" className="w-4 h-4" fill="none" aria-hidden="true">
        <circle cx="8.8" cy="8.8" r="5.3" stroke="currentColor" strokeWidth="1.6" />
        <path
          d="M6.4 8.8H11.2M12.9 12.9L16.7 16.7"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: 'center',
    label: 'Center',
    hint: 'Klik titik di peta untuk memusatkan tampilan ke lokasi tersebut',
    icon: (
      <svg viewBox="0 0 20 20" className="w-4 h-4" fill="none" aria-hidden="true">
        <path
          d="M3.5 3.5L7.6 7.6M7.6 7.6H4.6M7.6 7.6V4.6M16.5 3.5L12.4 7.6M12.4 7.6H15.4M12.4 7.6V4.6M3.5 16.5L7.6 12.4M7.6 12.4H4.6M7.6 12.4V15.4M16.5 16.5L12.4 12.4M12.4 12.4H15.4M12.4 12.4V15.4"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'distance',
    label: 'Distances',
    hint: 'Klik beberapa titik untuk mengukur jarak (klik ganda untuk selesai)',
    icon: (
      <svg viewBox="0 0 20 20" className="w-4 h-4" fill="none" aria-hidden="true">
        <path
          d="M14.1 3.3L16.7 5.9L5.9 16.7L3.3 14.1L14.1 3.3Z"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
        <path
          d="M11.8 5.6L13.2 7M9.6 7.8L11.4 9.6M7.4 10L8.8 11.4M5.2 12.2L6.6 13.6"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: 'polygon',
    label: 'Draw Polygon',
    hint: 'Klik titik-titik sudut area lalu klik titik awal atau klik ganda untuk menutup poligon',
    icon: (
      <svg viewBox="0 0 20 20" className="w-4 h-4" fill="none" aria-hidden="true">
        <path
          d="M4.5 5.2L12.5 4.2L14.5 10.6L11.2 13.8L4.8 12.5L4.5 5.2Z"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <circle cx="4.5" cy="5.2" r="1.35" fill="currentColor" />
        <circle cx="12.5" cy="4.2" r="1.35" fill="currentColor" />
        <circle cx="4.8" cy="12.5" r="1.35" fill="currentColor" />
        <path
          d="M14.5 11.4V17M11.7 14.2H17.3"
          stroke="#16A34A"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
];

export const MapToolsPanel: React.FC<MapToolsPanelProps> = ({
  activeTool,
  onSelectTool,
  hasActiveDrawPoints,
  measureCount,
  polygonCount,
  activeStatusText,
  onFinishDraw,
  onUndoDrawPoint,
  onClearMeasurements,
  onClearPolygons,
  onCenterOnSelectedSample,
  onFitRoute,
  hasSelectedSample,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const activeDef = TOOL_BUTTONS.find((t) => t.id === activeTool) ?? TOOL_BUTTONS[0];

  const stopMapEvent = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <div
      onMouseDown={stopMapEvent}
      onClick={stopMapEvent}
      onDoubleClick={stopMapEvent}
      className="flex flex-col items-start gap-1 select-none"
    >
      <div className="bg-light-surface-container-lowest/95 backdrop-blur-xs border border-light-outline-variant rounded shadow-elev-2 overflow-hidden">
        {/* Header collapsible ▲ Tools */}
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="w-full px-2 py-1 bg-light-surface-container/80 hover:bg-light-surface-container border-b border-light-outline-variant/80 flex items-center justify-between gap-2 text-left transition-colors"
        >
          <span className="inline-flex items-center gap-1 font-label text-label-sm font-semibold text-light-on-surface">
            <span className="text-[10px] leading-none text-light-on-surface-variant" aria-hidden="true">
              {isExpanded ? '▲' : '▼'}
            </span>
            <span>Tools</span>
          </span>
          <span className="font-mono text-[10px] text-light-primary font-medium">
            {activeDef.label}
          </span>
        </button>

        {/* 7 tombol alat peta dari kiri ke kanan */}
        {isExpanded && (
          <div
            role="toolbar"
            aria-label="Alat interaksi peta"
            className="p-1 flex items-center gap-0.5"
          >
            {TOOL_BUTTONS.map((tool) => {
              const isActive = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => onSelectTool(tool.id)}
                  title={`${tool.label} — ${tool.hint}`}
                  aria-label={tool.label}
                  aria-pressed={isActive}
                  className={`w-8 h-8 rounded-sm border inline-flex items-center justify-center transition-colors ${
                    isActive
                      ? 'bg-light-primary text-light-on-primary border-light-primary shadow-xs'
                      : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant/80 hover:bg-light-surface-container hover:border-light-outline'
                  }`}
                >
                  {tool.icon}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Bar aksi kontekstual saat mode Center / Distances / Draw Polygon aktif atau ada hasil gambar */}
      {isExpanded &&
        (activeTool === 'center' ||
          activeTool === 'distance' ||
          activeTool === 'polygon' ||
          activeTool === 'zoom-in' ||
          activeTool === 'zoom-out' ||
          measureCount > 0 ||
          polygonCount > 0) && (
          <div className="bg-light-surface-container-lowest/95 backdrop-blur-xs border border-light-outline-variant rounded px-2 py-1 shadow-elev-2 flex flex-wrap items-center gap-1.5 text-label-sm font-label max-w-[340px]">
            <span className="text-light-on-surface-variant font-body text-[11px]">
              {activeStatusText || activeDef.hint}
            </span>

            {activeTool === 'center' && (
              <div className="inline-flex items-center gap-1">
                {hasSelectedSample && (
                  <button
                    type="button"
                    onClick={onCenterOnSelectedSample}
                    className="px-1.5 py-0.5 rounded bg-light-surface-variant text-light-primary hover:opacity-90 text-[11px] whitespace-nowrap"
                  >
                    Ke Sampel
                  </button>
                )}
                <button
                  type="button"
                  onClick={onFitRoute}
                  className="px-1.5 py-0.5 rounded border border-light-outline-variant hover:bg-light-surface-container text-light-on-surface text-[11px] whitespace-nowrap"
                >
                  Fit Rute
                </button>
              </div>
            )}

            {(activeTool === 'distance' || activeTool === 'polygon') && hasActiveDrawPoints && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={onUndoDrawPoint}
                  className="px-1.5 py-0.5 rounded border border-light-outline-variant hover:bg-light-surface-container text-light-on-surface text-[11px] whitespace-nowrap"
                >
                  Undo
                </button>
                <button
                  type="button"
                  onClick={onFinishDraw}
                  className="px-1.5 py-0.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container text-[11px] whitespace-nowrap"
                >
                  Selesai
                </button>
              </div>
            )}

            {measureCount > 0 && (
              <button
                type="button"
                onClick={onClearMeasurements}
                className="px-1.5 py-0.5 rounded border border-light-outline-variant hover:bg-light-surface-container text-light-error text-[11px] whitespace-nowrap"
              >
                Hapus Jarak ({measureCount})
              </button>
            )}

            {polygonCount > 0 && (
              <button
                type="button"
                onClick={onClearPolygons}
                className="px-1.5 py-0.5 rounded border border-light-outline-variant hover:bg-light-surface-container text-light-error text-[11px] whitespace-nowrap"
              >
                Hapus Poligon ({polygonCount})
              </button>
            )}
          </div>
        )}
    </div>
  );
};
