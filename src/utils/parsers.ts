import JSZip from 'jszip';
import type {
  ArchiveFileEntry,
  ChatMessage,
  ChatReaction,
  Conversation,
  DetectedNameStat,
  ExportSource,
  MediaIndexMap,
  MediaRef
} from '../types/chat';
import { extractLinksFromTextAndShare, fixFbEncoding } from './encoding';
import { readEntryText } from './detectExportFormat';

export const MEDIA_EXTENSIONS =
  /\.(jpeg|jpg|png|webp|gif|mp4|mov|webm|mp3|wav|ogg|m4a|aac|pdf|docx?|xlsx?|pptx?|csv|txt|zip)$/i;

// The Mac web view will not play media without a type; .zip entries have none and .ogg files lack one
const PLAYABLE_TYPES: Record<string, string> = {
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  aac: 'audio/aac'
};

function withPlayableType(blob: Blob, name: string): Blob {
  const type = PLAYABLE_TYPES[name.split('.').pop()!.toLowerCase()];
  return type ? blob.slice(0, blob.size, type) : blob;
}

export function isVideoUri(uri: string): boolean {
  return /\.(mp4|mov|webm)$/i.test(uri || '');
}

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function normalizeBrowserSelection(
  rawFiles: Array<File | ArchiveFileEntry>,
  onProgress?: (label: string, percent: number | null) => void
): Promise<ArchiveFileEntry[]> {
  const expanded: ArchiveFileEntry[] = [];

  for (let idx = 0; idx < rawFiles.length; idx++) {
    const raw = rawFiles[idx];
    const name = raw.name || '';
    const relPath =
      raw instanceof File
        ? (raw.webkitRelativePath || raw.name).replace(/\\/g, '/')
        : (raw.relPath || raw.name).replace(/\\/g, '/');

    if (/\.zip$/i.test(name)) {
      const zipBlob = raw instanceof File ? raw : raw.blob;
      if (!zipBlob) continue;
      onProgress?.(`Opening ${name}...`, 5);
      const zip = await JSZip.loadAsync(zipBlob);
      const entries: Array<{ cleanPath: string; entryName: string; entry: JSZip.JSZipObject }> = [];
      zip.forEach((relativePath, entry) => {
        if (entry.dir) return;
        const cleanPath = relativePath.replace(/\\/g, '/');
        const entryName = cleanPath.split('/').pop() || cleanPath;
        if (
          entryName.toLowerCase().endsWith('.json') ||
          (MEDIA_EXTENSIONS.test(entryName) && !/\.zip$/i.test(entryName))
        ) {
          entries.push({ cleanPath, entryName, entry });
        }
      });

      const total = entries.length || 1;
      for (let i = 0; i < entries.length; i++) {
        const { cleanPath, entryName, entry } = entries[i];
        if (entryName.toLowerCase().endsWith('.json')) {
          const content = await entry.async('string');
          expanded.push({
            name: entryName,
            relPath: cleanPath,
            text: async () => content
          });
        } else {
          const blob = withPlayableType(await entry.async('blob'), entryName);
          expanded.push({
            name: entryName,
            relPath: cleanPath,
            blob
          });
        }

        if (i % 40 === 0 || i + 1 === entries.length) {
          onProgress?.(
            `Extracting archive (${i + 1}/${entries.length})...`,
            Math.round(((i + 1) / total) * 80)
          );
          await yieldToMain();
        }
      }
    } else if (raw instanceof File) {
      expanded.push({
        name,
        relPath,
        blob: withPlayableType(raw, name),
        text: () => raw.text()
      });
    } else {
      expanded.push({ ...raw, relPath });
    }
  }

  return expanded;
}

export async function extractDroppedFiles(dataTransfer: DataTransfer): Promise<File[]> {
  const rawFiles: File[] = [];
  const items = dataTransfer.items;

  async function traverseEntry(entry: FileSystemEntry): Promise<void> {
    if (entry.isFile) {
      const fileEntry = entry as FileSystemFileEntry;
      await new Promise<void>((resolve) => {
        // An unreadable file is skipped; without the error callback the import would hang
        fileEntry.file((file) => {
          const rel = entry.fullPath.replace(/^\/+/, '');
          if (rel && !file.webkitRelativePath) {
            Object.defineProperty(file, 'webkitRelativePath', {
              value: rel,
              configurable: true
            });
          }
          rawFiles.push(file);
          resolve();
        }, () => resolve());
      });
    } else if (entry.isDirectory) {
      const dirEntry = entry as FileSystemDirectoryEntry;
      const reader = dirEntry.createReader();
      const children: FileSystemEntry[] = [];
      await new Promise<void>((resolve) => {
        const readNext = () => {
          reader.readEntries((batch) => {
            if (!batch.length) resolve();
            else {
              children.push(...batch);
              readNext();
            }
          }, () => resolve());
        };
        readNext();
      });
      for (const child of children) {
        await traverseEntry(child);
      }
    }
  }

  if (items && items.length > 0) {
    // The browser empties `items` at the first await, so read them all up front
    const dropped = Array.from(items, (item) => item.webkitGetAsEntry?.() ?? item.getAsFile());
    for (const entry of dropped) {
      if (entry instanceof File) rawFiles.push(entry);
      else if (entry) await traverseEntry(entry);
    }
  } else if (dataTransfer.files && dataTransfer.files.length > 0) {
    rawFiles.push(...Array.from(dataTransfer.files));
  }

  return rawFiles;
}

// Facebook garbles accents in media paths and macOS may store them decomposed
function normalizeMediaPath(path: string): string {
  return fixFbEncoding(path.normalize('NFC')).normalize('NFC').replace(/\\/g, '/').toLowerCase();
}

function countSharedTrailingSegments(a: string, b: string): number {
  const x = a.split('/').reverse();
  const y = b.split('/').reverse();
  let n = 0;
  while (n < x.length && x[n] === y[n]) n++;
  return n;
}

export function buildMediaIndex(files: ArchiveFileEntry[]): MediaIndexMap {
  const map: MediaIndexMap = new Map();
  for (const file of files) {
    if (!file.name || !MEDIA_EXTENSIONS.test(file.name) || /\.zip$/i.test(file.name)) {
      continue;
    }
    const path = normalizeMediaPath(file.relPath || file.name);
    const basename = normalizeMediaPath(file.name);
    let list = map.get(basename);
    if (!list) {
      list = [];
      map.set(basename, list);
    }
    if (!list.some((c) => c.path === path)) {
      list.push({ path, file });
    }
  }
  return map;
}

export function resolveMediaEntry(
  uri: string | undefined,
  source: ExportSource,
  mediaMaps: Record<ExportSource, MediaIndexMap>
): ArchiveFileEntry | null {
  if (!uri) return null;
  const cleanUri = normalizeMediaPath(uri.replace(/^\.\//, ''));
  const filename = cleanUri.split('/').pop() || '';
  if (!filename) return null;

  const primary = mediaMaps[source].get(filename);
  const candidates =
    primary && primary.length > 0
      ? primary
      : mediaMaps[source === 'facebook' ? 'messenger' : 'facebook'].get(filename);

  if (!candidates || candidates.length === 0) return null;
  // Longest matching tail, because the user may have picked a subfolder of the export
  return candidates.reduce((best, c) =>
    countSharedTrailingSegments(c.path, cleanUri) > countSharedTrailingSegments(best.path, cleanUri) ? c : best
  ).file;
}

export function getMediaUrl(
  file: ArchiveFileEntry | null,
  objectUrlCache: WeakMap<object, string>
): string | null {
  if (!file) return null;
  const win = window as unknown as {
    __TAURI__?: {
      core?: {
        convertFileSrc?: (path: string) => string;
      };
    };
  };

  // Prefer native Tauri convertFileSrc asset protocol so local disk media never touches JS heap
  if (file.diskPath && win.__TAURI__?.core?.convertFileSrc) {
    return win.__TAURI__.core.convertFileSrc(file.diskPath);
  }

  if (!file.blob) return null;
  const cached = objectUrlCache.get(file.blob);
  if (cached) return cached;
  const url = URL.createObjectURL(file.blob);
  objectUrlCache.set(file.blob, url);
  return url;
}

function normalizeReactions(rawReactions: unknown, repairEncoding: boolean): ChatReaction[] {
  if (!Array.isArray(rawReactions)) return [];
  return rawReactions
    .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
    .map((r) => {
      const rawReaction = String(r.reaction || r.emoji || '');
      const rawActor = String(r.actor || r.senderName || r.sender_name || '');
      return {
        reaction: repairEncoding ? fixFbEncoding(rawReaction) : rawReaction,
        actor: (repairEncoding ? fixFbEncoding(rawActor) : rawActor).trim()
      };
    })
    .filter((r) => Boolean(r.reaction));
}

function toMediaRefs(arr: unknown): MediaRef[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object' && typeof m.uri === 'string'))
    .map((m) => ({ uri: fixFbEncoding(m.uri) }));
}

export async function parseFacebookExport(
  files: ArchiveFileEntry[],
  onProgress?: (label: string, percent: number | null) => void
): Promise<{ conversations: Conversation[]; mediaIndex: MediaIndexMap }> {
  const mediaIndex = buildMediaIndex(files);
  const jsonEntries = files.filter((f) => f.name.toLowerCase().endsWith('.json'));
  const groups = new Map<string, ArchiveFileEntry[]>();

  for (const file of jsonEntries) {
    if (!file.name.toLowerCase().startsWith('message_')) continue;
    const relPath = (file.relPath || file.name).replace(/\\/g, '/');
    const lastSlash = relPath.lastIndexOf('/');
    const folderPath = lastSlash !== -1 ? relPath.substring(0, lastSlash) : 'root';
    let list = groups.get(folderPath);
    if (!list) {
      list = [];
      groups.set(folderPath, list);
    }
    list.push(file);
  }

  const result: Conversation[] = [];
  const entries = [...groups.entries()];
  const total = entries.length || 1;

  for (let i = 0; i < entries.length; i++) {
    const [folderPath, groupFiles] = entries[i];
    let title = '';
    const participants = new Set<string>();
    const rawMessages: Record<string, unknown>[] = [];

    for (const file of groupFiles) {
      try {
        const text = await readEntryText(file);
        const data = JSON.parse(text) as Record<string, unknown>;
        if (typeof data.title === 'string' && !title) {
          title = fixFbEncoding(data.title);
        }
        if (Array.isArray(data.participants)) {
          for (const p of data.participants) {
            if (p && typeof p === 'object' && 'name' in p) {
              const name = fixFbEncoding((p as { name?: unknown }).name).trim();
              if (name) participants.add(name);
            }
          }
        }
        if (Array.isArray(data.messages)) {
          for (const m of data.messages) {
            if (m && typeof m === 'object') rawMessages.push(m as Record<string, unknown>);
          }
        }
      } catch {
        // Skip malformed JSON
      }
    }

    if (rawMessages.length === 0) continue;

    const normalizedMessages: ChatMessage[] = rawMessages.map((m) => {
      const sender = fixFbEncoding(m.sender_name).trim();
      if (sender) participants.add(sender);
      const content = fixFbEncoding(m.content);
      const rawShare = m.share && typeof m.share === 'object' ? (m.share as Record<string, unknown>) : null;
      const share = rawShare
        ? {
            link: typeof rawShare.link === 'string' ? rawShare.link : undefined,
            share_text: typeof rawShare.share_text === 'string' ? fixFbEncoding(rawShare.share_text) : undefined
          }
        : null;
      const rawSticker = m.sticker && typeof m.sticker === 'object' ? (m.sticker as Record<string, unknown>) : null;
      const sticker = rawSticker && typeof rawSticker.uri === 'string' ? { uri: rawSticker.uri } : null;

      return {
        sender_name: sender,
        timestamp_ms: typeof m.timestamp_ms === 'number' ? m.timestamp_ms : Number(m.timestamp_ms || 0),
        content,
        share,
        sticker,
        photos: toMediaRefs(m.photos),
        videos: toMediaRefs(m.videos),
        audio_files: toMediaRefs(m.audio_files),
        files: toMediaRefs(m.files),
        gifs: toMediaRefs(m.gifs),
        reactions: normalizeReactions(m.reactions, true),
        links: extractLinksFromTextAndShare(content, share)
      };
    });

    normalizedMessages.sort((a, b) => a.timestamp_ms - b.timestamp_ms);

    const participantArr = [...participants];
    result.push({
      id: folderPath,
      signature: `fb_${folderPath}`,
      source: 'facebook',
      title: title || participantArr.join(', ') || 'Conversation',
      participants: participantArr,
      messages: normalizedMessages,
      folderPath
    });

    if (i % 15 === 0 || i + 1 === entries.length) {
      onProgress?.(
        `Parsing Facebook threads (${i + 1}/${entries.length})...`,
        80 + Math.round(((i + 1) / total) * 20)
      );
      await yieldToMain();
    }
  }

  result.sort((a, b) => (b.messages.at(-1)?.timestamp_ms || 0) - (a.messages.at(-1)?.timestamp_ms || 0));
  return { conversations: result, mediaIndex };
}

export async function parseMessengerExport(
  files: ArchiveFileEntry[],
  onProgress?: (label: string, percent: number | null) => void
): Promise<{ conversations: Conversation[]; mediaIndex: MediaIndexMap }> {
  const mediaIndex = buildMediaIndex(files);
  const jsonEntries = files.filter(
    (f) => f.name.toLowerCase().endsWith('.json') && !f.name.toLowerCase().startsWith('message_')
  );

  const result: Conversation[] = [];
  const total = jsonEntries.length || 1;

  for (let i = 0; i < jsonEntries.length; i++) {
    const file = jsonEntries[i];
    try {
      const text = await readEntryText(file);
      const data = JSON.parse(text) as Record<string, unknown> | unknown[];
      const isObj = !Array.isArray(data) && typeof data === 'object' && data !== null;
      const rawMsgs = isObj && Array.isArray(data.messages)
        ? data.messages
        : Array.isArray(data)
          ? data
          : [];

      if (rawMsgs.length === 0) continue;

      const participants = new Set<string>();
      if (isObj && Array.isArray(data.participants)) {
        for (const p of data.participants) {
          const name = typeof p === 'string' ? p : p && typeof p === 'object' ? String((p as { name?: unknown }).name || '') : '';
          if (name.trim()) participants.add(name.trim());
        }
      }

      const normalizedMessages: ChatMessage[] = rawMsgs
        .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
        .map((rawMsg) => {
          // Messenger E2EE uses native UTF-8 decoding (no Latin-1 double-decoding)
          const sender = String(rawMsg.senderName || rawMsg.sender_name || '').trim();
          if (sender) participants.add(sender);

          const rawTs = rawMsg.timestamp ?? rawMsg.timestamp_ms ?? 0;
          let ts = typeof rawTs === 'string' ? parseInt(rawTs, 10) : Number(rawTs);
          if (ts > 0 && ts < 10_000_000_000) ts = ts * 1000;

          const photos: MediaRef[] = [];
          const videos: MediaRef[] = [];
          const audio_files: MediaRef[] = [];
          const files_list: MediaRef[] = [];

          const mediaArr = [
            ...(Array.isArray(rawMsg.media) ? rawMsg.media : []),
            ...(Array.isArray(rawMsg.photos) ? rawMsg.photos : []),
            ...(Array.isArray(rawMsg.videos) ? rawMsg.videos : []),
            ...(Array.isArray(rawMsg.audio_files) ? rawMsg.audio_files : []),
            ...(Array.isArray(rawMsg.files) ? rawMsg.files : [])
          ];

          for (const m of mediaArr) {
            if (!m || typeof m !== 'object' || typeof (m as { uri?: unknown }).uri !== 'string') continue;
            const uri = String((m as { uri: string }).uri);
            if (/\.(mp4|mov|webm)$/i.test(uri)) videos.push({ uri });
            else if (/\.(mp3|wav|ogg|m4a|aac)$/i.test(uri)) audio_files.push({ uri });
            else if (/\.(jpeg|jpg|png|webp|gif)$/i.test(uri)) photos.push({ uri });
            else if (uri) files_list.push({ uri });
          }

          const content = String(rawMsg.text || rawMsg.content || '');
          const rawShare = rawMsg.share && typeof rawMsg.share === 'object' ? (rawMsg.share as Record<string, unknown>) : null;
          const share = rawShare
            ? {
                link: typeof rawShare.link === 'string' ? rawShare.link : undefined,
                share_text: typeof rawShare.share_text === 'string' ? rawShare.share_text : undefined
              }
            : null;
          const rawSticker = rawMsg.sticker && typeof rawMsg.sticker === 'object' ? (rawMsg.sticker as Record<string, unknown>) : null;
          const sticker = rawSticker && typeof rawSticker.uri === 'string' ? { uri: rawSticker.uri } : null;

          return {
            sender_name: sender,
            timestamp_ms: Number.isFinite(ts) ? ts : 0,
            content,
            share,
            sticker,
            photos,
            videos,
            audio_files,
            files: files_list,
            gifs: toMediaRefs(rawMsg.gifs),
            reactions: normalizeReactions(rawMsg.reactions, false),
            links: extractLinksFromTextAndShare(content, share)
          };
        });

      normalizedMessages.sort((a, b) => a.timestamp_ms - b.timestamp_ms);

      const rawTitle = isObj && typeof data.threadName === 'string' ? data.threadName : file.name.replace(/\.json$/i, '');
      const title = rawTitle.replace(/_[0-9]+$/, '') || 'Conversation';
      const participantArr = [...participants];

      result.push({
        id: file.relPath || file.name,
        signature: `msg_${file.relPath || file.name}`,
        source: 'messenger',
        title,
        participants: participantArr,
        messages: normalizedMessages,
        folderPath: file.relPath || file.name
      });
    } catch {
      // Skip malformed JSON
    }

    if (i % 15 === 0 || i + 1 === jsonEntries.length) {
      onProgress?.(
        `Parsing Messenger threads (${i + 1}/${jsonEntries.length})...`,
        80 + Math.round(((i + 1) / total) * 20)
      );
      await yieldToMain();
    }
  }

  result.sort((a, b) => (b.messages.at(-1)?.timestamp_ms || 0) - (a.messages.at(-1)?.timestamp_ms || 0));
  return { conversations: result, mediaIndex };
}

export function detectParticipantsFrequency(conversations: Conversation[]): DetectedNameStat[] {
  const stats = new Map<string, DetectedNameStat>();

  const ensureEntry = (name: string): DetectedNameStat | null => {
    const clean = name.trim();
    if (!clean) return null;
    let entry = stats.get(clean);
    if (!entry) {
      entry = { name: clean, threads: 0, messages: 0 };
      stats.set(clean, entry);
    }
    return entry;
  };

  for (const conv of conversations) {
    const seenInThread = new Set<string>();
    for (const p of conv.participants) {
      const clean = p.trim();
      if (!clean || seenInThread.has(clean)) continue;
      seenInThread.add(clean);
      const entry = ensureEntry(clean);
      if (entry) entry.threads += 1;
    }

    for (const m of conv.messages) {
      const sender = (m.sender_name || '').trim();
      if (!sender) continue;
      if (!seenInThread.has(sender)) {
        seenInThread.add(sender);
        const entry = ensureEntry(sender);
        if (entry) entry.threads += 1;
      }
      const entry = ensureEntry(sender);
      if (entry) entry.messages += 1;
    }
  }

  return [...stats.values()].sort(
    (a, b) => b.threads - a.threads || b.messages - a.messages || a.name.localeCompare(b.name)
  );
}
