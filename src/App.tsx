import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';
import type {
  ArchiveFileEntry,
  Conversation,
  DetectedNameStat,
  ExportSource,
  FontSizeMode,
  ImportProgressState,
  LightboxState,
  MediaIndexMap,
  SidebarTab,
  ThemeMode
} from './types/chat';
import { detectExportFormat } from './utils/detectExportFormat';
import {
  buildMediaIndex,
  detectParticipantsFrequency,
  extractDroppedFiles,
  getMediaUrl,
  normalizeBrowserSelection,
  parseFacebookExport,
  parseMessengerExport,
  resolveMediaEntry
} from './utils/parsers';
import {
  clearAllPersistedArchives,
  clearPersistedSource,
  hydrateMediaIndex,
  loadArchiveState,
  saveArchiveSource,
  TAURI_PATH_KEYS
} from './utils/storage';
import { Sidebar } from './components/Sidebar';
import { ChatHeader } from './components/ChatHeader';
import { MessageFeed, type MessageFeedHandle } from './components/MessageFeed';
import { MediaDrawer } from './components/MediaDrawer';
import {
  AmbiguousFormatModal,
  ImportFormatChooserModal,
  LightboxModal,
  SettingsModal,
  WelcomeModal
} from './components/Modals';

interface TauriGlobal {
  core?: {
    invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
    convertFileSrc?: (path: string) => string;
  };
  event?: {
    listen: <T>(
      event: string,
      handler: (ev: { payload: T }) => void
    ) => Promise<() => void>;
  };
  dialog?: {
    open: (opts: {
      multiple?: boolean;
      directory?: boolean;
      filters?: Array<{ name: string; extensions: string[] }>;
    }) => Promise<string | null>;
  };
  opener?: {
    revealItemInDir: (path: string) => Promise<void>;
  };
}

function getTauri(): TauriGlobal | undefined {
  return (window as unknown as { __TAURI__?: TauriGlobal }).__TAURI__;
}

export function App() {
  const [fbConversations, setFbConversations] = useState<Conversation[]>([]);
  const [msgConversations, setMsgConversations] = useState<Conversation[]>([]);
  const mediaMapsRef = useRef<Record<ExportSource, MediaIndexMap>>({
    facebook: new Map(),
    messenger: new Map()
  });
  const blobUrlCacheRef = useRef<WeakMap<object, string>>(new WeakMap());

  const [activeTab, setActiveTab] = useState<SidebarTab>('facebook');
  const [selectedSignature, setSelectedSignature] = useState<string | null>(null);
  const [myName, setMyName] = useState<string>(
    () => localStorage.getItem('fb-viewer-my-name') || ''
  );
  const [favorites, setFavorites] = useState<Set<string>>(() => {
    try {
      return new Set(
        JSON.parse(localStorage.getItem('fb-viewer-favorites') || '[]')
      );
    } catch {
      return new Set();
    }
  });

  const [theme, setTheme] = useState<ThemeMode>(
    () => (localStorage.getItem('fb-viewer-theme') as ThemeMode) || 'dark'
  );
  const [fontSize, setFontSize] = useState<FontSizeMode>(
    () => (localStorage.getItem('fb-viewer-font') as FontSizeMode) || 'medium'
  );

  const [sidebarWidth, setSidebarWidth] = useState(340);
  const resizingRef = useRef(false);

  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chooserSource, setChooserSource] = useState<ExportSource | null>(null);
  const [pendingAmbiguousFiles, setPendingAmbiguousFiles] = useState<
    { entries: ArchiveFileEntry[]; tauriPath?: string } | null
  >(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [rawChatSearch, setRawChatSearch] = useState('');
  const [debouncedChatSearch, setDebouncedChatSearch] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  const [dateInputStart, setDateInputStart] = useState('');
  const [dateInputEnd, setDateInputEnd] = useState('');
  const [dateFilterStart, setDateFilterStart] = useState<number | null>(null);
  const [dateFilterEnd, setDateFilterEnd] = useState<number | null>(null);

  const [windowDragging, setWindowDragging] = useState(false);
  const dragCounterRef = useRef(0);

  const [progress, setProgress] = useState<ImportProgressState>({
    active: false,
    label: '',
    percent: null
  });
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const sidebarSearchRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const inChatSearchRef = useRef<HTMLInputElement | null>(null);
  const feedRef = useRef<MessageFeedHandle | null>(null);

  const showToast = useCallback((msg: string, duration = 3200) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), duration);
  }, []);

  // Sync theme and font variables to document.body
  useEffect(() => {
    document.body.setAttribute('data-theme', theme);
    document.body.setAttribute('data-font', fontSize);
  }, [theme, fontSize]);

  // Debounced in-chat keyword search (180ms + startTransition)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      React.startTransition(() => {
        setDebouncedChatSearch(rawChatSearch);
        setActiveMatchIdx(0);
      });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [rawChatSearch]);

  // Subscribe to Rust archive-scan-progress events when running in Tauri
  useEffect(() => {
    const tauri = getTauri();
    if (!tauri?.event?.listen) return;
    let unlisten: (() => void) | undefined;

    tauri.event
      .listen<{ phase: string; processed: number; total: number; detail: string }>(
        'archive-scan-progress',
        (ev) => {
          const { processed, total, detail } = ev.payload;
          const pct = total > 0 ? Math.round((processed / total) * 75) : null;
          setProgress({ active: true, label: detail, percent: pct });
        }
      )
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      unlisten?.();
    };
  }, []);

  const detectedNames = useMemo<DetectedNameStat[]>(() => {
    return detectParticipantsFrequency([...fbConversations, ...msgConversations]);
  }, [fbConversations, msgConversations]);

  // Auto-detect user's own name when archives load and myName is currently blank
  const applyAutoDetectedName = useCallback(
    (fbList: Conversation[], msgList: Conversation[]) => {
      const currentStored = localStorage.getItem('fb-viewer-my-name') || '';
      if (currentStored.trim()) return;
      const ranked = detectParticipantsFrequency([...fbList, ...msgList]);
      if (ranked.length > 0) {
        const autoName = ranked[0].name;
        setMyName(autoName);
        localStorage.setItem('fb-viewer-my-name', autoName);
      }
    },
    []
  );

  const importNormalizedEntries = useCallback(
    async (
      entries: ArchiveFileEntry[],
      explicitSource?: ExportSource,
      tauriPath?: string
    ): Promise<void> => {
      try {
        let targetSource: ExportSource | undefined = explicitSource;
        if (!targetSource) {
          setProgress({
            active: true,
            label: 'Detecting archive format...',
            percent: 78
          });
          const report = await detectExportFormat(entries);
          if (report.format === 'ambiguous') {
            setProgress({ active: false, label: '', percent: null });
            setPendingAmbiguousFiles({ entries, tauriPath });
            return;
          }
          targetSource = report.format;
        }

        if (targetSource === 'facebook') {
          const parsed = await parseFacebookExport(entries, (label, percent) =>
            setProgress({ active: true, label, percent })
          );
          if (parsed.conversations.length === 0) {
            showToast(
              'No Facebook conversations (message_*.json) found in this archive.'
            );
            return;
          }
          mediaMapsRef.current.facebook = parsed.mediaIndex;
          setFbConversations(parsed.conversations);
          setActiveTab('facebook');
          applyAutoDetectedName(parsed.conversations, msgConversations);
          await saveArchiveSource(
            'facebook',
            parsed.conversations,
            parsed.mediaIndex,
            'facebook',
            tauriPath
          );
          showToast(`Loaded ${parsed.conversations.length} Facebook conversations.`);
        } else {
          const parsed = await parseMessengerExport(entries, (label, percent) =>
            setProgress({ active: true, label, percent })
          );
          if (parsed.conversations.length === 0) {
            showToast('No Messenger conversations found in this archive.');
            return;
          }
          mediaMapsRef.current.messenger = parsed.mediaIndex;
          setMsgConversations(parsed.conversations);
          setActiveTab('messenger');
          applyAutoDetectedName(fbConversations, parsed.conversations);
          await saveArchiveSource(
            'messenger',
            parsed.conversations,
            parsed.mediaIndex,
            'messenger',
            tauriPath
          );
          showToast(`Loaded ${parsed.conversations.length} Messenger conversations.`);
        }
      } finally {
        setProgress({ active: false, label: '', percent: null });
      }
    },
    [applyAutoDetectedName, fbConversations, msgConversations, showToast]
  );

  const handleBrowserFilesImport = useCallback(
    async (rawFiles: File[], explicitSource?: ExportSource) => {
      if (!rawFiles.length) return;
      setProgress({ active: true, label: 'Reading selected files...', percent: 5 });
      try {
        const normalized = await normalizeBrowserSelection(rawFiles, (label, percent) =>
          setProgress({ active: true, label, percent })
        );
        if (!normalized.length) {
          setProgress({ active: false, label: '', percent: null });
          showToast('No readable JSON or media files found.');
          return;
        }
        await importNormalizedEntries(normalized, explicitSource);
      } catch (err) {
        console.error(err);
        setProgress({ active: false, label: '', percent: null });
        showToast('Failed to read archive.');
      }
    },
    [importNormalizedEntries, showToast]
  );

  const handleTauriPathImport = useCallback(
    async (selectedPath: string, explicitSource: ExportSource): Promise<boolean> => {
      const tauri = getTauri();
      if (!tauri?.core?.invoke) return false;
      setProgress({
        active: true,
        label: 'Scanning archive on background worker...',
        percent: 10
      });
      try {
        const res = await tauri.core.invoke<{
          jsonFiles: Array<{ relPath: string; name: string; content: string }>;
          mediaFiles: Array<{ relPath: string; name: string; diskPath: string }>;
        }>('scan_export_source', { path: selectedPath });

        const virtualFiles: ArchiveFileEntry[] = [
          ...res.jsonFiles.map((j) => ({
            name: j.name,
            relPath: j.relPath,
            text: async () => j.content
          })),
          ...res.mediaFiles.map((m) => ({
            name: m.name,
            relPath: m.relPath,
            diskPath: m.diskPath
          }))
        ];

        await importNormalizedEntries(virtualFiles, explicitSource, selectedPath);
        return true;
      } catch (err) {
        console.error('Tauri scan error:', err);
        setProgress({ active: false, label: '', percent: null });
        showToast('Could not read selected folder or .zip file.');
        return false;
      }
    },
    [importNormalizedEntries, showToast]
  );

  // Startup hydration (per source: Tauri path first, else IndexedDB)
  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      const tauri = getTauri();
      const fromPath = { facebook: false, messenger: false };

      if (tauri?.core?.invoke) {
        const fbPath = localStorage.getItem(TAURI_PATH_KEYS.facebook);
        const msgPath = localStorage.getItem(TAURI_PATH_KEYS.messenger);
        if (fbPath) fromPath.facebook = await handleTauriPathImport(fbPath, 'facebook');
        if (msgPath) fromPath.messenger = await handleTauriPathImport(msgPath, 'messenger');
      }
      let restored = fromPath.facebook || fromPath.messenger;

      if (!fromPath.facebook || !fromPath.messenger) {
        const saved = await loadArchiveState();
        if (!mounted) return;
        if (saved) {
          const fbConvs = (!fromPath.facebook && saved.facebook?.conversations) || [];
          const msgConvs = (!fromPath.messenger && saved.messenger?.conversations) || [];
          if (fbConvs.length > 0 && saved.facebook) {
            mediaMapsRef.current.facebook = hydrateMediaIndex(
              saved.facebook.mediaEntries
            );
            setFbConversations(fbConvs);
          }
          if (msgConvs.length > 0 && saved.messenger) {
            mediaMapsRef.current.messenger = hydrateMediaIndex(
              saved.messenger.mediaEntries
            );
            setMsgConversations(msgConvs);
          }
          if (fbConvs.length > 0 || msgConvs.length > 0) {
            applyAutoDetectedName(fbConvs, msgConvs);
            const preferred: SidebarTab =
              saved.lastActiveTab &&
              ((saved.lastActiveTab === 'facebook' && fbConvs.length > 0) ||
                (saved.lastActiveTab === 'messenger' && msgConvs.length > 0) ||
                saved.lastActiveTab === 'favorites')
                ? saved.lastActiveTab
                : fbConvs.length > 0
                  ? 'facebook'
                  : 'messenger';
            if (!restored) setActiveTab(preferred);
            restored = true;
          }
        }
      }

      if (
        mounted &&
        !restored &&
        localStorage.getItem('fb-viewer-skip-welcome') !== 'true'
      ) {
        setWelcomeOpen(true);
      }
    }
    bootstrap();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Window-wide Drag & Drop Classification
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current += 1;
      setWindowDragging(true);
    };
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) setWindowDragging(false);
    };
    const onDrop = async (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = 0;
      setWindowDragging(false);
      if (!e.dataTransfer) return;
      const files = await extractDroppedFiles(e.dataTransfer);
      if (files.length > 0) {
        setWelcomeOpen(false);
        setSettingsOpen(false);
        await handleBrowserFilesImport(files);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleBrowserFilesImport]);

  const activeTabConversations = useMemo(() => {
    if (activeTab === 'facebook') return fbConversations;
    if (activeTab === 'messenger') return msgConversations;
    return [...fbConversations, ...msgConversations].filter((c) =>
      favorites.has(c.signature)
    );
  }, [activeTab, fbConversations, msgConversations, favorites]);

  const currentConversation = useMemo(() => {
    if (!selectedSignature) return null;
    return (
      fbConversations.find((c) => c.signature === selectedSignature) ||
      msgConversations.find((c) => c.signature === selectedSignature) ||
      null
    );
  }, [selectedSignature, fbConversations, msgConversations]);

  // Global Keyboard Shortcuts: Ctrl+K, Ctrl+F, Esc
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        sidebarSearchRef.current?.focus();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        if (currentConversation) {
          e.preventDefault();
          setInChatSearchOpen(true);
          requestAnimationFrame(() => inChatSearchRef.current?.focus());
        } else {
          e.preventDefault();
          sidebarSearchRef.current?.focus();
        }
      } else if (e.key === 'Escape') {
        if (lightbox) setLightbox(null);
        else if (pendingAmbiguousFiles) setPendingAmbiguousFiles(null);
        else if (chooserSource) setChooserSource(null);
        else if (settingsOpen) setSettingsOpen(false);
        else if (welcomeOpen) setWelcomeOpen(false);
        else if (inChatSearchOpen) {
          setInChatSearchOpen(false);
          setRawChatSearch('');
          setDebouncedChatSearch('');
        } else if (drawerOpen) {
          setDrawerOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentConversation,
    lightbox,
    pendingAmbiguousFiles,
    chooserSource,
    settingsOpen,
    welcomeOpen,
    inChatSearchOpen,
    drawerOpen
  ]);

  // Sidebar Resizer mouse handlers
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!resizingRef.current) return;
      if (e.clientX >= 260 && e.clientX <= 580) {
        setSidebarWidth(e.clientX);
      }
    };
    const onUp = () => {
      if (resizingRef.current) {
        resizingRef.current = false;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const getDisplayName = useCallback(
    (conv: Conversation) => {
      const cleanMy = myName.trim().toLowerCase();
      const others = conv.participants.filter(
        (p) => p.trim().toLowerCase() !== cleanMy
      );
      if (others.length === 1) return others[0];
      if (conv.title && conv.title !== 'Conversation') return conv.title;
      return conv.participants.join(', ') || 'Conversation';
    },
    [myName]
  );

  const getPreviewLabel = useCallback(
    (conv: Conversation) => {
      const last = conv.messages.at(-1);
      if (!last) return '';
      const cleanMy = myName.trim().toLowerCase();
      const isMe =
        cleanMy !== '' && last.sender_name.trim().toLowerCase() === cleanMy;
      const prefix = isMe ? 'You: ' : '';
      if (last.content) return prefix + last.content;
      if (last.photos.length) return prefix + 'Photo';
      if (last.videos.length) return prefix + 'Video';
      if (last.audio_files.length) return prefix + 'Voice note';
      if (last.files.length) return prefix + 'Attachment';
      return '';
    },
    [myName]
  );

  const resolveUrl = useCallback(
    (uri: string | undefined, source: ExportSource) => {
      const file = resolveMediaEntry(uri, source, mediaMapsRef.current);
      const url = getMediaUrl(file, blobUrlCacheRef.current);
      return { url, file };
    },
    []
  );

  // In-chat search matches
  const searchMatches = useMemo(() => {
    const term = debouncedChatSearch.trim().toLowerCase();
    if (!term || !currentConversation) return [];
    const indices: number[] = [];
    currentConversation.messages.forEach((m, idx) => {
      if (m.content && m.content.toLowerCase().includes(term)) {
        indices.push(idx);
      }
    });
    return indices;
  }, [debouncedChatSearch, currentConversation]);

  useEffect(() => {
    if (searchMatches.length > 0) {
      const latestIdx = searchMatches.length - 1;
      setActiveMatchIdx(latestIdx);
      feedRef.current?.scrollToMessageIndex(searchMatches[latestIdx]);
    }
  }, [searchMatches]);

  const handleStepMatch = useCallback(
    (delta: number) => {
      if (searchMatches.length === 0) return;
      const nextPos =
        (activeMatchIdx + delta + searchMatches.length) % searchMatches.length;
      setActiveMatchIdx(nextPos);
      feedRef.current?.scrollToMessageIndex(searchMatches[nextPos]);
    },
    [searchMatches, activeMatchIdx]
  );

  const handleChooseImportMode = useCallback(
    async (mode: 'zip' | 'folder') => {
      const target = chooserSource;
      setChooserSource(null);
      if (!target) return;

      const tauri = getTauri();
      if (tauri?.dialog) {
        const selected = await tauri.dialog.open({
          multiple: false,
          directory: mode === 'folder',
          filters: mode === 'zip' ? [{ name: 'ZIP Archive', extensions: ['zip'] }] : undefined
        });
        if (selected) {
          setWelcomeOpen(false);
          setSettingsOpen(false);
          await handleTauriPathImport(selected, target);
        }
        return;
      }

      const input = document.createElement('input');
      input.type = 'file';
      if (mode === 'folder') {
        input.webkitdirectory = true;
      } else {
        input.accept = '.zip,application/zip';
      }
      input.onchange = async () => {
        const files = Array.from(input.files || []);
        if (!files.length) return;
        setWelcomeOpen(false);
        setSettingsOpen(false);
        await handleBrowserFilesImport(files, target);
      };
      input.click();
    },
    [chooserSource, handleBrowserFilesImport, handleTauriPathImport]
  );

  const handleClearSource = useCallback(
    async (source: ExportSource) => {
      await clearPersistedSource(source);
      mediaMapsRef.current[source] = buildMediaIndex([]);
      if (source === 'facebook') {
        setFbConversations([]);
        if (currentConversation?.source === 'facebook') {
          setSelectedSignature(null);
        }
        if (msgConversations.length > 0) setActiveTab('messenger');
      } else {
        setMsgConversations([]);
        if (currentConversation?.source === 'messenger') {
          setSelectedSignature(null);
        }
        if (fbConversations.length > 0) setActiveTab('facebook');
      }
      showToast(
        source === 'facebook'
          ? 'Facebook archive cleared.'
          : 'Messenger archive cleared.'
      );
    },
    [
      currentConversation?.source,
      fbConversations.length,
      msgConversations.length,
      showToast
    ]
  );

  const handleClearAll = useCallback(async () => {
    await clearAllPersistedArchives();
    mediaMapsRef.current.facebook = new Map();
    mediaMapsRef.current.messenger = new Map();
    setFbConversations([]);
    setMsgConversations([]);
    setSelectedSignature(null);
    setDrawerOpen(false);
    setSettingsOpen(false);
    setRawChatSearch('');
    setDebouncedChatSearch('');
    setDateFilterStart(null);
    setDateFilterEnd(null);
    setDateInputStart('');
    setDateInputEnd('');
    showToast('All loaded chat data has been cleared.');
  }, [showToast]);

  const handleExportTxt = useCallback(() => {
    if (!currentConversation) return;
    const title = getDisplayName(currentConversation);
    let log = `Chat Log: ${title}\nExported: ${new Date().toLocaleString()}\n----------------------------------------\n\n`;
    for (const m of currentConversation.messages) {
      log += `[${new Date(m.timestamp_ms).toLocaleString()}] ${m.sender_name}: ${
        m.content || m.share?.link || m.share?.share_text || '[Media Attachment]'
      }\n`;
    }
    const blob = new Blob([log], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${title}_chat_log.txt`;
    a.click();
  }, [currentConversation, getDisplayName]);

  const handleJumpToTimestamp = useCallback(
    (targetMs: number) => {
      if (!currentConversation) return;
      const idx = currentConversation.messages.findIndex(
        (m) => m.timestamp_ms >= targetMs
      );
      if (idx !== -1) {
        feedRef.current?.scrollToMessageIndex(idx);
      } else {
        feedRef.current?.scrollToBottom();
        showToast('No messages after that date; jumped to latest.');
      }
    },
    [currentConversation, showToast]
  );

  const handleRevealLightboxFile = useCallback(() => {
    if (!lightbox?.file) return;
    const tauri = getTauri();
    if (lightbox.file.diskPath && tauri?.opener) {
      tauri.opener.revealItemInDir(lightbox.file.diskPath).catch(() => {
        showToast(`File location: ${lightbox.file!.diskPath}`);
      });
      return;
    }
    const url = getMediaUrl(lightbox.file, blobUrlCacheRef.current);
    if (url) {
      const a = document.createElement('a');
      a.href = url;
      a.download = lightbox.file.name || 'media';
      a.click();
    }
    if (lightbox.file.relPath) {
      showToast(`Archive path: ${lightbox.file.relPath}`);
    }
  }, [lightbox, showToast]);

  const activeDisplayName = currentConversation
    ? getDisplayName(currentConversation)
    : 'Select a conversation';

  return (
    <div className="flex h-screen w-screen overflow-hidden relative bg-[var(--bg-primary)] text-[var(--text-main)]">
      <Sidebar
        width={sidebarWidth}
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        fbCount={fbConversations.length}
        msgCount={msgConversations.length}
        conversations={activeTabConversations}
        activeSignature={selectedSignature}
        onSelectConversation={(conv) => {
          setSelectedSignature(conv.signature);
          setInChatSearchOpen(false);
          setRawChatSearch('');
          setDebouncedChatSearch('');
        }}
        favoriteSignatures={favorites}
        myName={myName}
        onChangeMyName={(name) => {
          setMyName(name);
          localStorage.setItem('fb-viewer-my-name', name);
        }}
        detectedNames={detectedNames}
        searchInputRef={sidebarSearchRef}
        nameInputRef={nameInputRef}
        onOpenGuide={() => setWelcomeOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        getDisplayName={getDisplayName}
        getPreviewLabel={getPreviewLabel}
      />

      {/* Sidebar Resizer */}
      <div
        onMouseDown={() => {
          resizingRef.current = true;
          document.body.style.cursor = 'col-resize';
          document.body.style.userSelect = 'none';
        }}
        className="w-[4px] bg-[var(--border-color)] hover:bg-[var(--accent)] cursor-col-resize transition-colors shrink-0 z-10"
      />

      {/* Main Conversation Pane */}
      <main className="flex-1 flex flex-col min-w-0 bg-[var(--bg-primary)]">
        <ChatHeader
          conversation={currentConversation}
          displayName={activeDisplayName}
          isFavorite={
            currentConversation
              ? favorites.has(currentConversation.signature)
              : false
          }
          onToggleFavorite={() => {
            if (!currentConversation) return;
            setFavorites((prev) => {
              const next = new Set(prev);
              if (next.has(currentConversation.signature))
                next.delete(currentConversation.signature);
              else next.add(currentConversation.signature);
              localStorage.setItem(
                'fb-viewer-favorites',
                JSON.stringify([...next])
              );
              return next;
            });
          }}
          onExportTxt={handleExportTxt}
          drawerOpen={drawerOpen}
          onToggleDrawer={() => setDrawerOpen((prev) => !prev)}
          searchOpen={inChatSearchOpen}
          onToggleSearch={() => {
            setInChatSearchOpen((prev) => {
              const next = !prev;
              if (next) {
                requestAnimationFrame(() => inChatSearchRef.current?.focus());
              } else {
                setRawChatSearch('');
                setDebouncedChatSearch('');
              }
              return next;
            });
          }}
          onCloseSearch={() => {
            setInChatSearchOpen(false);
            setRawChatSearch('');
            setDebouncedChatSearch('');
          }}
          searchTerm={rawChatSearch}
          onSearchTermChange={setRawChatSearch}
          matchCount={searchMatches.length}
          activeMatchPosition={activeMatchIdx}
          onPrevMatch={() => handleStepMatch(-1)}
          onNextMatch={() => handleStepMatch(1)}
          inChatSearchRef={inChatSearchRef}
          onJumpToTimestamp={handleJumpToTimestamp}
          onJumpToLatest={() => feedRef.current?.scrollToBottom()}
        />

        <MessageFeed
          ref={feedRef}
          conversation={currentConversation}
          hasAnyExports={fbConversations.length > 0 || msgConversations.length > 0}
          myName={myName}
          dateFilterStart={dateFilterStart}
          dateFilterEnd={dateFilterEnd}
          highlightTerm={debouncedChatSearch}
          activeMatchMsgIndex={
            searchMatches.length > 0
              ? searchMatches[activeMatchIdx] ?? null
              : null
          }
          resolveUrl={resolveUrl}
          onOpenLightbox={setLightbox}
          onRequestLoad={(src) => setChooserSource(src)}
          onDropOnButton={(src, files) => {
            dragCounterRef.current = 0;
            setWindowDragging(false);
            handleBrowserFilesImport(files, src);
          }}
          onFocusNameInput={() => nameInputRef.current?.focus()}
        />
      </main>

      {/* Toggleable Media & Links Drawer */}
      <MediaDrawer
        open={drawerOpen}
        conversation={currentConversation}
        displayName={activeDisplayName}
        onClose={() => setDrawerOpen(false)}
        resolveUrl={resolveUrl}
        onOpenLightbox={setLightbox}
        onJumpToMessage={(idx) => feedRef.current?.scrollToMessageIndex(idx)}
        dateStart={dateInputStart}
        dateEnd={dateInputEnd}
        onChangeDateStart={setDateInputStart}
        onChangeDateEnd={setDateInputEnd}
        onApplyDateFilter={() => {
          setDateFilterStart(
            dateInputStart ? new Date(`${dateInputStart}T00:00:00`).getTime() : null
          );
          setDateFilterEnd(
            dateInputEnd ? new Date(`${dateInputEnd}T23:59:59`).getTime() : null
          );
        }}
        onResetDateFilter={() => {
          setDateInputStart('');
          setDateInputEnd('');
          setDateFilterStart(null);
          setDateFilterEnd(null);
        }}
      />

      {/* Modals */}
      <WelcomeModal
        open={welcomeOpen}
        onClose={(dontShowAgain) => {
          if (dontShowAgain) {
            localStorage.setItem('fb-viewer-skip-welcome', 'true');
          }
          setWelcomeOpen(false);
        }}
        onRequestLoad={(src) => setChooserSource(src)}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        fbCount={fbConversations.length}
        msgCount={msgConversations.length}
        onRequestLoad={(src) => setChooserSource(src)}
        onClearSource={handleClearSource}
        onClearAll={handleClearAll}
        theme={theme}
        fontSize={fontSize}
        onApplyAppearance={(nextTheme, nextFont) => {
          setTheme(nextTheme);
          setFontSize(nextFont);
          localStorage.setItem('fb-viewer-theme', nextTheme);
          localStorage.setItem('fb-viewer-font', nextFont);
        }}
      />

      <ImportFormatChooserModal
        targetSource={chooserSource}
        onClose={() => setChooserSource(null)}
        onChooseMode={handleChooseImportMode}
      />

      <AmbiguousFormatModal
        open={Boolean(pendingAmbiguousFiles)}
        onClose={() => setPendingAmbiguousFiles(null)}
        onSelectFormat={async (format) => {
          const pending = pendingAmbiguousFiles;
          setPendingAmbiguousFiles(null);
          if (pending) await importNormalizedEntries(pending.entries, format, pending.tauriPath);
        }}
      />

      <LightboxModal
        lightbox={lightbox}
        onClose={() => setLightbox(null)}
        onJumpToMessage={(idx) => feedRef.current?.scrollToMessageIndex(idx)}
        onRevealFile={handleRevealLightboxFile}
      />

      {/* Window-Wide Drag & Drop Overlay */}
      {windowDragging && (
        <div className="fixed inset-0 bg-black/70 border-4 border-dashed border-[var(--accent)] flex items-center justify-center z-50 pointer-events-none">
          <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl px-8 py-6 flex flex-col items-center gap-2 text-center shadow-2xl">
            <UploadCloud className="w-10 h-10 text-[var(--accent)]" />
            <div className="text-[17px] font-bold text-[var(--text-main)]">
              Drop Facebook or Messenger Export
            </div>
            <p className="text-[13px] text-[var(--text-sub)]">
              Automatically detects folder or <code>.zip</code> format and routes to the matching tab.
            </p>
          </div>
        </div>
      )}

      {/* Non-Blocking Archive Import Progress Bar */}
      {progress.active && (
        <div className="fixed bottom-5 right-5 w-[320px] bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl p-3.5 shadow-2xl z-50 flex flex-col gap-2">
          <div className="flex items-center justify-between text-[12.5px] font-semibold text-[var(--text-main)]">
            <span className="truncate pr-2">{progress.label || 'Processing archive...'}</span>
            {progress.percent !== null && (
              <span className="tabular-nums text-[var(--accent)] shrink-0">
                {progress.percent}%
              </span>
            )}
          </div>
          <div className="w-full h-1.5 rounded-full bg-[var(--bg-hover)] overflow-hidden">
            <div
              className="h-full bg-[var(--accent)] transition-all duration-150"
              style={{ width: `${progress.percent ?? 45}%` }}
            />
          </div>
        </div>
      )}

      {/* Non-Blocking Toast Banner */}
      {toast && (
        <div className="animate-surface-enter fixed bottom-5 left-1/2 -translate-x-1/2 bg-[var(--bg-secondary)] text-[var(--text-main)] border border-[var(--border-color)] px-4 py-2.5 rounded-xl text-[13px] font-medium shadow-2xl z-50">
          {toast}
        </div>
      )}
    </div>
  );
}
export default App;
