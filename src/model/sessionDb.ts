import type {
  ActiveColorSetMeta,
  BtsCell,
  ColorSetConfig,
  LoadedLogFile,
  PlotParamKey,
  SavedColorSetPreset,
} from './types';

const DB_NAME = 'dt_analyzer_workspace_db';
const DB_VERSION = 1;
const STORE_NAME = 'workspace';

const LOGFILES_KEY = 'logfiles';
const BTS_KEY = 'bts';
const COLOR_SETS_KEY = 'colorSets';
const COLOR_SET_PRESETS_KEY = 'colorSetPresets';
const ACTIVE_COLOR_SET_META_KEY = 'activeColorSetMeta';

interface StoredBtsPayload {
  cells: BtsCell[];
  fileName: string | null;
}

function openWorkspaceDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readStoreValue<T>(key: string): Promise<T | null> {
  const db = await openWorkspaceDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as T | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function writeStoreValue<T>(key: string, value: T): Promise<void> {
  const db = await openWorkspaceDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadWorkspaceLogfiles(): Promise<LoadedLogFile[]> {
  const stored = await readStoreValue<LoadedLogFile[]>(LOGFILES_KEY);
  return Array.isArray(stored) ? stored : [];
}

export async function saveWorkspaceLogfiles(logfiles: LoadedLogFile[]): Promise<void> {
  await writeStoreValue(LOGFILES_KEY, logfiles);
}

export async function loadWorkspaceBts(): Promise<StoredBtsPayload> {
  const stored = await readStoreValue<StoredBtsPayload>(BTS_KEY);
  if (stored && Array.isArray(stored.cells)) {
    return {
      cells: stored.cells,
      fileName: typeof stored.fileName === 'string' ? stored.fileName : null,
    };
  }
  return { cells: [], fileName: null };
}

export async function saveWorkspaceBts(
  cells: BtsCell[],
  fileName: string | null
): Promise<void> {
  await writeStoreValue<StoredBtsPayload>(BTS_KEY, { cells, fileName });
}

export async function loadWorkspaceColorSets(): Promise<Record<PlotParamKey, ColorSetConfig> | null> {
  const stored = await readStoreValue<Record<PlotParamKey, ColorSetConfig>>(COLOR_SETS_KEY);
  return stored && typeof stored === 'object' ? stored : null;
}

export async function saveWorkspaceColorSets(
  colorSets: Record<PlotParamKey, ColorSetConfig>
): Promise<void> {
  await writeStoreValue(COLOR_SETS_KEY, colorSets);
}

export async function loadWorkspaceColorSetPresets(): Promise<SavedColorSetPreset[] | null> {
  const stored = await readStoreValue<SavedColorSetPreset[]>(COLOR_SET_PRESETS_KEY);
  return Array.isArray(stored) ? stored : null;
}

export async function saveWorkspaceColorSetPresets(
  presets: SavedColorSetPreset[]
): Promise<void> {
  await writeStoreValue(COLOR_SET_PRESETS_KEY, presets);
}

export async function loadWorkspaceActiveColorSetMeta(): Promise<ActiveColorSetMeta | null> {
  const stored = await readStoreValue<ActiveColorSetMeta>(ACTIVE_COLOR_SET_META_KEY);
  return stored && typeof stored === 'object' ? stored : null;
}

export async function saveWorkspaceActiveColorSetMeta(
  meta: ActiveColorSetMeta
): Promise<void> {
  await writeStoreValue(ACTIVE_COLOR_SET_META_KEY, meta);
}
