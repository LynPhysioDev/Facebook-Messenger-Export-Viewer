import type { Conversation, ExportSource, MediaIndexMap, SidebarTab } from '../types/chat';

const IDB_NAME = 'fb-messenger-export-viewer-db';
const IDB_VERSION = 2;
const IDB_STORE = 'archives';

export const TAURI_PATH_KEYS: Record<ExportSource, string> = {
  facebook: 'fb-viewer-tauri-path-facebook',
  messenger: 'fb-viewer-tauri-path-messenger'
};

// Deletes media unpacked from .zip files that are no longer loaded
function pruneExtractedMedia(): void {
  const { core } =
    (window as unknown as {
      __TAURI__?: { core?: { invoke: (cmd: string, args: object) => Promise<void> } };
    }).__TAURI__ ?? {};
  const keep = Object.values(TAURI_PATH_KEYS).map((k) => localStorage.getItem(k)).filter(Boolean);
  core?.invoke('prune_extracted_media', { keep }).catch(console.warn);
}

interface PersistedMediaEntry {
  path: string;
  name: string;
  blob: Blob;
}

interface PersistedArchivePayload {
  conversations: Conversation[];
  mediaEntries: PersistedMediaEntry[];
  savedAt: number;
}

export interface LoadedArchiveState {
  facebook: PersistedArchivePayload | null;
  messenger: PersistedArchivePayload | null;
  lastActiveTab: SidebarTab | null;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function collectMediaBlobs(mediaIndex: MediaIndexMap): PersistedMediaEntry[] {
  const entries: PersistedMediaEntry[] = [];
  const seenPaths = new Set<string>();
  for (const candidates of mediaIndex.values()) {
    for (const item of candidates) {
      if (seenPaths.has(item.path)) continue;
      seenPaths.add(item.path);
      if (item.file.blob instanceof Blob) {
        entries.push({
          path: item.path,
          name: item.file.name,
          blob: item.file.blob
        });
      }
    }
  }
  return entries;
}

export function hydrateMediaIndex(entries: PersistedMediaEntry[]): MediaIndexMap {
  const map: MediaIndexMap = new Map();
  for (const entry of entries || []) {
    const basename = entry.path.split('/').pop();
    if (!basename) continue;
    let list = map.get(basename);
    if (!list) {
      list = [];
      map.set(basename, list);
    }
    list.push({
      path: entry.path,
      file: {
        name: entry.name,
        relPath: entry.path,
        blob: entry.blob
      }
    });
  }
  return map;
}

export async function saveArchiveSource(
  source: ExportSource,
  conversations: Conversation[],
  mediaIndex: MediaIndexMap,
  activeTab: SidebarTab,
  tauriPath?: string
): Promise<void> {
  if (tauriPath) localStorage.setItem(TAURI_PATH_KEYS[source], tauriPath);
  else localStorage.removeItem(TAURI_PATH_KEYS[source]);
  pruneExtractedMedia();
  try {
    const db = await openDB();
    const key = source === 'facebook' ? 'facebookArchive' : 'messengerArchive';
    const payload: PersistedArchivePayload = {
      conversations,
      mediaEntries: collectMediaBlobs(mediaIndex),
      savedAt: Date.now()
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(payload, key);
      store.put(activeTab, 'lastActiveTab');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn(`Could not save ${source} archive:`, err);
  }
}

export async function loadArchiveState(): Promise<LoadedArchiveState | null> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const fbReq = store.get('facebookArchive');
      const msgReq = store.get('messengerArchive');
      const tabReq = store.get('lastActiveTab');

      tx.oncomplete = () => {
        resolve({
          facebook: (fbReq.result as PersistedArchivePayload) || null,
          messenger: (msgReq.result as PersistedArchivePayload) || null,
          lastActiveTab: (tabReq.result as SidebarTab) || null
        });
      };
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return null;
  }
}

export async function clearPersistedSource(source: ExportSource): Promise<void> {
  localStorage.removeItem(TAURI_PATH_KEYS[source]);
  pruneExtractedMedia();
  try {
    const db = await openDB();
    const key = source === 'facebook' ? 'facebookArchive' : 'messengerArchive';
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage cleanup failures
  }
}

export async function clearAllPersistedArchives(): Promise<void> {
  localStorage.removeItem(TAURI_PATH_KEYS.facebook);
  localStorage.removeItem(TAURI_PATH_KEYS.messenger);
  pruneExtractedMedia();
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage cleanup failures
  }
}
