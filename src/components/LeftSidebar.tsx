import React, { useMemo, useRef, useState } from 'react';
import { PARAM_CATALOG } from '../model/paramCatalog';
import type {
  BtsCell,
  LeftTab,
  LoadedLogFile,
  LogFolder,
  MapBasemapOption,
  PlotParamKey,
  TechGroup,
} from '../model/types';

interface ParsingStatus {
  fileName: string;
  percent: number;
}

interface LeftSidebarProps {
  isMobileOpen: boolean;
  activeTab: LeftTab;
  onTabChange: (tab: LeftTab) => void;
  folders: LogFolder[];
  selectedFolderId: string | null;
  onSelectFolder: (folderId: string | null) => void;
  onAddFolder: (name: string) => void;
  logfiles: LoadedLogFile[];
  activeLogfileId: string | null;
  onSelectLogfile: (id: string) => void;
  onToggleLogfileVisibility: (id: string) => void;
  onRemoveLogfile: (id: string) => void;
  onUploadNmfFiles: (files: FileList | File[]) => void;
  parsingStatus: ParsingStatus | null;
  activeParam: PlotParamKey | null;
  onSelectParam: (param: PlotParamKey) => void;
  btsCells: BtsCell[];
  btsFileName: string | null;
  onUploadBtsFile: (file: File) => void;
  onClearBts: () => void;
  onLoadSampleBts: () => void;
  onLoadDemoDataset: () => void;
  basemaps: MapBasemapOption[];
  activeBasemapId: string;
  onSelectBasemap: (id: string) => void;
  nmfInputRef: React.RefObject<HTMLInputElement | null>;
}

const TECH_ORDER: TechGroup[] = ['4G', '3G', '2G', '5G'];

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  isMobileOpen,
  activeTab,
  onTabChange,
  folders,
  selectedFolderId,
  onSelectFolder,
  onAddFolder,
  logfiles,
  activeLogfileId,
  onSelectLogfile,
  onToggleLogfileVisibility,
  onRemoveLogfile,
  onUploadNmfFiles,
  parsingStatus,
  activeParam,
  onSelectParam,
  btsCells,
  btsFileName,
  onUploadBtsFile,
  onClearBts,
  onLoadSampleBts,
  onLoadDemoDataset,
  basemaps,
  activeBasemapId,
  onSelectBasemap,
  nmfInputRef,
}) => {
  const [searchLog, setSearchLog] = useState('');
  const [searchBts, setSearchBts] = useState('');
  const [isDraggingNmf, setIsDraggingNmf] = useState(false);
  const [isDraggingBts, setIsDraggingBts] = useState(false);
  const [addingFolder, setAddingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    folder: true,
    logfile: true,
    param: true,
    tech_4G: true,
    tech_3G: false,
    tech_2G: false,
    tech_5G: true,
  });

  const btsInputRef = useRef<HTMLInputElement>(null);

  const toggleSection = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const filteredLogfiles = useMemo(() => {
    return logfiles.filter((lf) => {
      const matchFolder = !selectedFolderId || lf.folderId === selectedFolderId;
      const matchSearch =
        !searchLog.trim() ||
        lf.name.toLowerCase().includes(searchLog.trim().toLowerCase());
      return matchFolder && matchSearch;
    });
  }, [logfiles, selectedFolderId, searchLog]);

  const groupedBtsSites = useMemo(() => {
    const map = new Map<
      string,
      { siteId: string; bands: Set<string>; cellCount: number; pcis: number[] }
    >();
    const q = searchBts.trim().toLowerCase();
    for (const c of btsCells) {
      if (
        q &&
        !c.siteId.toLowerCase().includes(q) &&
        !c.cellName.toLowerCase().includes(q) &&
        !String(c.pci).includes(q)
      ) {
        continue;
      }
      const existing = map.get(c.siteId);
      if (existing) {
        existing.bands.add(c.band);
        existing.cellCount += 1;
        existing.pcis.push(c.pci);
      } else {
        map.set(c.siteId, {
          siteId: c.siteId,
          bands: new Set([c.band]),
          cellCount: 1,
          pcis: [c.pci],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.siteId.localeCompare(b.siteId));
  }, [btsCells, searchBts]);

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newFolderName.trim();
    if (!cleaned) return;
    onAddFolder(cleaned.endsWith('/') ? cleaned : `${cleaned}/`);
    setNewFolderName('');
    setAddingFolder(false);
  };

  const handleNmfDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingNmf(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadNmfFiles(e.dataTransfer.files);
    }
  };

  const handleBtsDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingBts(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onUploadBtsFile(file);
  };

  return (
    <aside
      aria-label="Sidebar Sumber Data dan Parameter"
      className={`${
        isMobileOpen ? 'flex' : 'hidden md:flex'
      } w-full md:w-72 shrink-0 min-h-0 bg-light-surface-container-low border-b md:border-b-0 md:border-r border-light-outline-variant flex-col overflow-hidden`}
    >
      {/* Hidden input untuk upload multiple .nmf */}
      <input
        ref={nmfInputRef}
        type="file"
        accept=".nmf,.txt,.csv,.log"
        multiple
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadNmfFiles(e.target.files);
            e.target.value = '';
          }
        }}
        className="hidden"
      />

      {/* Tab Logfile | BTS | MAP */}
      <div className="p-2.5 border-b border-light-outline-variant bg-light-surface-container/60 shrink-0">
        <div
          role="tablist"
          aria-label="Kategori panel kiri"
          className="grid grid-cols-3 gap-1 p-0.5 rounded bg-light-surface-container border border-light-outline-variant"
        >
          {(['logfile', 'bts', 'map'] as LeftTab[]).map((tab) => {
            const isSelected = activeTab === tab;
            const label =
              tab === 'logfile'
                ? 'Logfile'
                : tab === 'bts'
                  ? `BTS${btsCells.length > 0 ? ` (${btsCells.length})` : ''}`
                  : 'MAP';
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onTabChange(tab)}
                className={`px-2 py-1 rounded-sm font-label text-label-md transition-colors whitespace-nowrap truncate ${
                  isSelected
                    ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant/60'
                    : 'text-light-on-surface-variant hover:text-light-on-surface border border-transparent'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Konten Sidebar (Scrollable dengan scrollbar vertikal jelas) */}
      <div className="sidebar-scroll flex-1 min-h-0 overflow-y-scroll p-2.5 pb-4 flex flex-col gap-2.5">
        {/* TAB 1: LOGFILE */}
        {activeTab === 'logfile' && (
          <>
            {/* Bagian Folder */}
            <div className="shrink-0 border border-light-outline-variant rounded bg-light-surface-container-lowest overflow-hidden">
              <div className="px-2.5 py-1.5 flex items-center justify-between bg-light-surface-container/50">
                <button
                  type="button"
                  onClick={() => toggleSection('folder')}
                  aria-expanded={openSections.folder}
                  className="flex-1 flex items-center gap-1.5 text-left py-0.5 hover:text-light-primary transition-colors"
                >
                  <span className="material-symbols-outlined text-body-md text-light-primary" aria-hidden="true">
                    folder
                  </span>
                  <span className="font-label text-label-md text-light-on-surface">Folder</span>
                </button>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenSections((p) => ({ ...p, folder: true }));
                      setAddingFolder((p) => !p);
                    }}
                    title="Tambah folder baru"
                    aria-label="Tambah folder baru"
                    className="w-6 h-6 rounded inline-flex items-center justify-center text-light-primary hover:bg-light-surface-container transition-colors"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      add
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSection('folder')}
                    aria-label="Toggle folder"
                    className="w-6 h-6 rounded inline-flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container transition-colors"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      {openSections.folder ? 'expand_more' : 'chevron_right'}
                    </span>
                  </button>
                </div>
              </div>

              {openSections.folder && (
                <div className="p-2 flex flex-col gap-1 border-t border-light-outline-variant max-h-36 overflow-y-auto">
                  {addingFolder && (
                    <form onSubmit={handleCreateFolder} className="flex items-center gap-1 mb-1">
                      <input
                        type="text"
                        value={newFolderName}
                        onChange={(e) => setNewFolderName(e.target.value)}
                        placeholder="nama-folder"
                        autoFocus
                        className="min-w-0 flex-1 px-2 py-1 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="px-2 py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm whitespace-nowrap"
                      >
                        Simpan
                      </button>
                    </form>
                  )}

                  {selectedFolderId !== null && (
                    <button
                      type="button"
                      onClick={() => onSelectFolder(null)}
                      className="w-full text-left px-2 py-1 rounded text-body-sm text-light-primary hover:bg-light-surface-container flex items-center justify-between"
                    >
                      <span>Semua folder</span>
                      <span className="font-mono text-label-sm tabular-nums">{logfiles.length}</span>
                    </button>
                  )}

                  {folders.map((folder) => {
                    const isSelected = selectedFolderId === folder.id;
                    const count = logfiles.filter((lf) => lf.folderId === folder.id).length;
                    return (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => onSelectFolder(isSelected ? null : folder.id)}
                        className={`w-full text-left px-2 py-1 rounded flex items-center justify-between gap-2 transition-colors ${
                          isSelected
                            ? 'bg-light-surface-variant/60 text-light-on-surface'
                            : 'hover:bg-light-surface-container text-light-on-surface-variant'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span className="material-symbols-outlined text-body-md text-light-primary" aria-hidden="true">
                            {isSelected ? 'folder_open' : 'folder'}
                          </span>
                          <span className="font-mono text-mono-sm truncate">{folder.name}</span>
                        </span>
                        <span className="font-mono text-label-sm tabular-nums">{count}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Bagian Daftar Logfile + Drag & Drop */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingNmf(true);
              }}
              onDragLeave={() => setIsDraggingNmf(false)}
              onDrop={handleNmfDrop}
              className={`shrink-0 border rounded bg-light-surface-container-lowest overflow-hidden transition-colors ${
                isDraggingNmf
                  ? 'border-light-primary bg-light-surface-variant/30'
                  : 'border-light-outline-variant'
              }`}
            >
              <div className="px-2.5 py-1.5 flex items-center justify-between bg-light-surface-container/50">
                <button
                  type="button"
                  onClick={() => toggleSection('logfile')}
                  aria-expanded={openSections.logfile}
                  className="flex-1 flex items-center gap-1.5 text-left py-0.5 hover:text-light-primary transition-colors"
                >
                  <span className="material-symbols-outlined text-body-md text-light-primary" aria-hidden="true">
                    description
                  </span>
                  <span className="font-label text-label-md text-light-on-surface">
                    Logfile ({logfiles.length})
                  </span>
                </button>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => nmfInputRef.current?.click()}
                    title="Tambah satu atau lebih logfile .nmf"
                    aria-label="Tambah logfile .nmf"
                    className="w-6 h-6 rounded inline-flex items-center justify-center bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      add
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSection('logfile')}
                    aria-label="Toggle logfile"
                    className="w-6 h-6 rounded inline-flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container transition-colors"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      {openSections.logfile ? 'expand_more' : 'chevron_right'}
                    </span>
                  </button>
                </div>
              </div>

              {openSections.logfile && (
                <div className="p-2 flex flex-col gap-2 border-t border-light-outline-variant">
                  {/* Progress Bar Parsing Web Worker */}
                  {parsingStatus && (
                    <div className="p-2 rounded bg-light-surface-container-low border border-light-outline-variant">
                      <div className="flex items-center justify-between text-label-sm font-mono mb-1">
                        <span className="truncate text-light-on-surface">
                          Mem-parse {parsingStatus.fileName}
                        </span>
                        <span className="text-light-primary font-semibold tabular-nums">
                          {parsingStatus.percent}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded bg-light-surface-container overflow-hidden">
                        <div
                          className="h-full bg-light-primary transition-all duration-150"
                          style={{ width: `${parsingStatus.percent}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {logfiles.length > 0 && (
                    <div className="relative flex items-center">
                      <span
                        aria-hidden="true"
                        className="material-symbols-outlined text-body-md text-light-on-surface-variant absolute left-2 pointer-events-none"
                      >
                        search
                      </span>
                      <input
                        type="search"
                        value={searchLog}
                        onChange={(e) => setSearchLog(e.target.value)}
                        placeholder="Cari logfile..."
                        aria-label="Cari logfile"
                        className="w-full pl-7 pr-2 py-1 rounded bg-light-surface-container-low border border-light-outline-variant text-body-sm font-body text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    </div>
                  )}

                  {filteredLogfiles.length === 0 ? (
                    <div
                      onClick={() => nmfInputRef.current?.click()}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') nmfInputRef.current?.click();
                      }}
                      className="px-2.5 py-4 rounded border border-dashed border-light-outline text-center cursor-pointer hover:bg-light-surface-container-low transition-colors"
                    >
                      <span className="material-symbols-outlined text-title-md text-light-primary mb-1" aria-hidden="true">
                        upload_file
                      </span>
                      <div className="font-label text-label-sm text-light-on-surface">
                        Klik + atau seret file .nmf ke sini
                      </div>
                      <div className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                        Mendukung file 100+ MB (Web Worker)
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1 max-h-48 overflow-y-auto">
                      {filteredLogfiles.map((lf) => {
                        const isActive = lf.id === activeLogfileId;
                        return (
                          <div
                            key={lf.id}
                            className={`px-2 py-1.5 rounded flex items-start justify-between gap-1.5 border transition-colors ${
                              isActive
                                ? 'bg-light-surface-container border-light-primary/60'
                                : 'hover:bg-light-surface-container-low border-transparent'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={lf.visibleOnMap}
                              onChange={() => onToggleLogfileVisibility(lf.id)}
                              title="Tampilkan logfile ini di peta"
                              aria-label={`Tampilkan ${lf.name} di peta`}
                              className="mt-0.5 rounded-sm border-light-outline text-light-primary focus:ring-light-primary shrink-0 cursor-pointer"
                            />
                            <button
                              type="button"
                              onClick={() => onSelectLogfile(lf.id)}
                              className="flex-1 min-w-0 text-left"
                            >
                              <div
                                className={`font-mono text-label-sm break-all leading-tight ${
                                  isActive
                                    ? 'text-light-primary font-semibold'
                                    : 'text-light-on-surface'
                                }`}
                              >
                                {lf.name}
                              </div>
                              <div className="font-mono text-[11px] text-light-on-surface-variant tabular-nums mt-0.5">
                                {lf.samples.length.toLocaleString('id-ID')} baris · {lf.stats.startDate}
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveLogfile(lf.id)}
                              title="Hapus logfile"
                              aria-label={`Hapus ${lf.name}`}
                              className="w-5 h-5 rounded inline-flex items-center justify-center text-light-on-surface-variant hover:text-light-error hover:bg-light-surface-container shrink-0"
                            >
                              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                                close
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bagian Pohon Parameter (2G / 3G / 4G / 5G) */}
            <div className="shrink-0 border border-light-outline-variant rounded bg-light-surface-container-lowest overflow-hidden">
              <button
                type="button"
                onClick={() => toggleSection('param')}
                aria-expanded={openSections.param}
                className="w-full px-2.5 py-2 flex items-center justify-between bg-light-surface-container/50 hover:bg-light-surface-container transition-colors"
              >
                <span className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-body-md text-light-primary" aria-hidden="true">
                    tune
                  </span>
                  <span className="font-label text-label-md text-light-on-surface">Param</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="font-mono text-label-sm text-light-primary tabular-nums">
                    {PARAM_CATALOG.length}
                  </span>
                  <span className="material-symbols-outlined text-body-md text-light-on-surface-variant" aria-hidden="true">
                    {openSections.param ? 'expand_more' : 'chevron_right'}
                  </span>
                </span>
              </button>

              {openSections.param && (
                <div className="p-2 flex flex-col gap-1.5 border-t border-light-outline-variant">
                  {TECH_ORDER.map((tech) => {
                    const techParams = PARAM_CATALOG.filter((p) => p.tech === tech);
                    const secKey = `tech_${tech}`;
                    const isOpen = !!openSections[secKey];
                    return (
                      <div
                        key={tech}
                        className="rounded border border-light-outline-variant/80 bg-light-surface-container-low/40 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => toggleSection(secKey)}
                          aria-expanded={isOpen}
                          className="w-full px-2 py-1.5 flex items-center justify-between hover:bg-light-surface-container transition-colors"
                        >
                          <span className="flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-body-md text-light-primary" aria-hidden="true">
                              {isOpen ? 'folder_open' : 'folder'}
                            </span>
                            <span className="font-label text-label-md font-semibold text-light-on-surface">
                              {tech}
                            </span>
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                              {techParams.length}
                            </span>
                            <span className="material-symbols-outlined text-body-md text-light-on-surface-variant" aria-hidden="true">
                              {isOpen ? 'expand_more' : 'chevron_right'}
                            </span>
                          </span>
                        </button>

                        {isOpen && (
                          <div className="p-1 flex flex-col gap-0.5 border-t border-light-outline-variant/70 bg-light-surface-container-lowest">
                            {techParams.map((param, idx) => {
                              const isSelected = activeParam === param.key;
                              const prevCategory = idx > 0 ? techParams[idx - 1].category : undefined;
                              const showCategoryHeader =
                                Boolean(param.category) && param.category !== prevCategory;
                              return (
                                <React.Fragment key={param.key}>
                                  {showCategoryHeader && (
                                    <div
                                      className={`px-2 pt-1.5 pb-0.5 font-label text-[10px] font-semibold uppercase tracking-wider text-light-on-surface-variant ${
                                        idx > 0 ? 'mt-1 border-t border-light-outline-variant/50' : ''
                                      }`}
                                    >
                                      {param.category}
                                    </div>
                                  )}
                                  <button
                                    type="button"
                                    disabled={param.experimental}
                                    onClick={() => onSelectParam(param.key)}
                                    title={param.sourceHint}
                                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded text-left transition-colors ${
                                      param.experimental
                                        ? 'opacity-45 cursor-not-allowed'
                                        : isSelected
                                          ? 'bg-light-primary text-light-on-primary font-medium'
                                          : 'hover:bg-light-surface-container text-light-on-surface'
                                    }`}
                                  >
                                    <span className="font-body text-body-sm truncate">
                                      {param.label}
                                    </span>
                                    <span
                                      className={`font-mono text-[10px] shrink-0 ${
                                        isSelected
                                          ? 'text-light-on-primary/90'
                                          : 'text-light-on-surface-variant'
                                      }`}
                                    >
                                      {param.unit || (param.dataType === 'categorical' ? 'CAT' : 'NUM')}
                                    </span>
                                  </button>
                                </React.Fragment>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* TAB 2: BTS */}
        {activeTab === 'bts' && (
          <div className="shrink-0 flex flex-col gap-2.5">
            <input
              ref={btsInputRef}
              type="file"
              accept=".csv,.xlsx,.xls,.nbf,.txt,.tsv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onUploadBtsFile(file);
                  e.target.value = '';
                }
              }}
              className="hidden"
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingBts(true);
              }}
              onDragLeave={() => setIsDraggingBts(false)}
              onDrop={handleBtsDrop}
              className={`p-3 rounded border border-dashed text-center transition-colors ${
                isDraggingBts
                  ? 'border-light-primary bg-light-surface-variant/30'
                  : 'border-light-outline bg-light-surface-container-lowest'
              }`}
            >
              <span className="material-symbols-outlined text-title-md text-light-primary mb-1" aria-hidden="true">
                cell_tower
              </span>
              <div className="font-label text-label-md text-light-on-surface mb-1">
                Import File BTS
              </div>
              <p className="font-body text-label-sm text-light-on-surface-variant mb-2.5">
                Format <span className="font-mono">.csv</span>, <span className="font-mono">.xlsx</span>, atau Nemo <span className="font-mono">.nbf</span>
              </p>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => btsInputRef.current?.click()}
                  className="w-full px-3 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm transition-colors"
                >
                  Pilih File BTS
                </button>
                <button
                  type="button"
                  onClick={onLoadSampleBts}
                  className="w-full px-3 py-1.5 rounded bg-light-surface-container-low border border-light-outline-variant hover:bg-light-surface-container font-label text-label-sm text-light-on-surface transition-colors"
                >
                  Muat Contoh BTS CSV
                </button>
                <a
                  href="/samples/bts_sample_gorontalo.csv"
                  download="bts_sample_gorontalo.csv"
                  className="font-body text-label-sm text-light-primary hover:underline pt-0.5"
                >
                  Unduh template bts_sample_gorontalo.csv
                </a>
              </div>
            </div>

            {btsCells.length > 0 && (
              <div className="border border-light-outline-variant rounded bg-light-surface-container-lowest overflow-hidden">
                <div className="px-2.5 py-2 bg-light-surface-container/50 border-b border-light-outline-variant flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-label text-label-md text-light-on-surface truncate">
                      {btsFileName ?? 'Database BTS'}
                    </div>
                    <div className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                      {groupedBtsSites.length} site · {btsCells.length} sektor
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClearBts}
                    title="Hapus database BTS"
                    className="text-label-sm font-label text-light-error hover:underline shrink-0"
                  >
                    Hapus
                  </button>
                </div>

                <div className="p-2 flex flex-col gap-1.5">
                  <input
                    type="search"
                    value={searchBts}
                    onChange={(e) => setSearchBts(e.target.value)}
                    placeholder="Cari Site ID / PCI..."
                    aria-label="Cari site BTS"
                    className="w-full px-2.5 py-1 rounded bg-light-surface-container-low border border-light-outline-variant text-body-sm font-body text-light-on-surface focus:border-light-primary focus:outline-none"
                  />

                  <div className="max-h-72 overflow-y-auto divide-y divide-light-outline-variant/60">
                    {groupedBtsSites.map((site) => (
                      <div key={site.siteId} className="py-1.5 px-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-mono-sm font-semibold text-light-on-surface">
                            {site.siteId}
                          </span>
                          <span className="font-mono text-label-sm text-light-primary tabular-nums">
                            {site.cellCount} sel
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-light-on-surface-variant truncate">
                          {Array.from(site.bands).join(', ')} · PCI {site.pcis.slice(0, 4).join(', ')}
                          {site.pcis.length > 4 ? '…' : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: MAP */}
        {activeTab === 'map' && (
          <div className="shrink-0 border border-light-outline-variant rounded bg-light-surface-container-lowest overflow-hidden">
            <div className="px-2.5 py-2 bg-light-surface-container/50 border-b border-light-outline-variant flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-body-md text-light-primary" aria-hidden="true">
                  public
                </span>
                <span className="font-label text-label-md text-light-on-surface">Peta Dasar (Online)</span>
              </span>
            </div>
            <div className="p-2 flex flex-col gap-1">
              {basemaps.map((bm) => (
                <label
                  key={bm.id}
                  className="flex items-start gap-2 px-2 py-1.5 rounded hover:bg-light-surface-container cursor-pointer transition-colors"
                >
                  <input
                    type="radio"
                    name="dt-basemap"
                    checked={activeBasemapId === bm.id}
                    onChange={() => onSelectBasemap(bm.id)}
                    className="mt-1 border-light-outline text-light-primary focus:ring-light-primary"
                  />
                  <span className="min-w-0">
                    <span className="block font-body text-body-sm text-light-on-surface font-medium">
                      {bm.name}
                    </span>
                    <span className="block font-mono text-[11px] text-light-on-surface-variant">
                      {bm.meta}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer Sidebar: Aksi Cepat */}
      <div className="p-2.5 border-t border-light-outline-variant flex flex-col gap-1.5 shrink-0 bg-light-surface-container-low">
        <button
          type="button"
          onClick={() => nmfInputRef.current?.click()}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container font-label text-label-md transition-colors"
        >
          <span className="material-symbols-outlined text-body-md text-light-primary" aria-hidden="true">
            upload_file
          </span>
          <span>Muat Logfile .nmf</span>
        </button>

        {logfiles.length === 0 && (
          <button
            type="button"
            onClick={onLoadDemoDataset}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-light-primary hover:bg-light-surface-container font-label text-label-sm transition-colors"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              science
            </span>
            <span>Muat Contoh DT Marathon</span>
          </button>
        )}
      </div>
    </aside>
  );
};
