import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronDown, HelpCircle, Search, Settings, Star, X } from 'lucide-react';
import type {
  Conversation,
  DetectedNameStat,
  SidebarFilterPill,
  SidebarTab
} from '../types/chat';
import { escapeRegExp } from '../utils/encoding';
import { Avatar } from './Avatar';
import appLogo from '../assets/fb-messenger-viewer-icon.svg';

interface SidebarChatEntry {
  conv: Conversation;
  displayName: string;
  preview: string;
  isFavorite: boolean;
  matchCount: number;
  matchedSnippet: string | null;
}

interface SidebarChatRowProps {
  signature: string;
  displayName: string;
  preview: string;
  isActive: boolean;
  isFavorite: boolean;
  matchCount: number;
  matchedSnippet: string | null;
  searchTerm: string;
  onSelect: (signature: string) => void;
}

function HighlightText({ text, term }: { text: string; term: string }) {
  if (!term.trim()) return <>{text}</>;
  const regex = new RegExp(`(${escapeRegExp(term.trim())})`, 'gi');
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, idx) =>
        idx % 2 === 1 ? (
          <mark
            key={idx}
            className="bg-[#ffd400] text-[#18191a] rounded-[2px] px-[2px]"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

const SidebarChatRow = React.memo(function SidebarChatRow({
  signature,
  displayName,
  preview,
  isActive,
  isFavorite,
  matchCount,
  matchedSnippet,
  searchTerm,
  onSelect
}: SidebarChatRowProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(signature)}
      className={`w-[calc(100%-12px)] mx-1.5 my-0.5 px-2.5 py-2 rounded-lg flex items-center gap-2.5 text-left cursor-pointer transition-colors ${
        isActive
          ? 'bg-[var(--bg-hover)]'
          : 'bg-transparent hover:bg-[var(--bg-hover)]/75'
      }`}
    >
      <Avatar name={displayName} size={44} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-semibold text-[13.5px] text-[var(--text-main)] truncate">
            {displayName}
          </span>
          {isFavorite && (
            <Star className="w-3.5 h-3.5 text-[#ffd400] fill-[#ffd400] shrink-0" />
          )}
        </div>
        {matchCount > 0 && matchedSnippet ? (
          <>
            <div className="text-[11.5px] font-semibold text-[var(--accent)] truncate tabular-nums">
              {matchCount} matched {matchCount === 1 ? 'message' : 'messages'}
            </div>
            <div className="text-[12px] text-[var(--text-sub)] truncate">
              <HighlightText text={matchedSnippet} term={searchTerm} />
            </div>
          </>
        ) : (
          <div className="text-[12px] text-[var(--text-sub)] truncate">
            {preview || 'No messages'}
          </div>
        )}
      </div>
    </button>
  );
});

interface SidebarProps {
  width: number;
  activeTab: SidebarTab;
  onChangeTab: (tab: SidebarTab) => void;
  fbCount: number;
  msgCount: number;
  conversations: Conversation[];
  activeSignature: string | null;
  onSelectConversation: (conv: Conversation) => void;
  favoriteSignatures: Set<string>;
  myName: string;
  onChangeMyName: (name: string) => void;
  detectedNames: DetectedNameStat[];
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  nameInputRef: React.RefObject<HTMLInputElement | null>;
  onOpenGuide: () => void;
  onOpenSettings: () => void;
  getDisplayName: (conv: Conversation) => string;
  getPreviewLabel: (conv: Conversation) => string;
}

export function Sidebar({
  width,
  activeTab,
  onChangeTab,
  fbCount,
  msgCount,
  conversations,
  activeSignature,
  onSelectConversation,
  favoriteSignatures,
  myName,
  onChangeMyName,
  detectedNames,
  searchInputRef,
  nameInputRef,
  onOpenGuide,
  onOpenSettings,
  getDisplayName,
  getPreviewLabel
}: SidebarProps) {
  const [rawSearch, setRawSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [activePill, setActivePill] = useState<SidebarFilterPill>('all');
  const [searchFocused, setSearchFocused] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const listParentRef = useRef<HTMLDivElement | null>(null);
  const nameWrapRef = useRef<HTMLDivElement | null>(null);

  const hasAnyExports = fbCount > 0 || msgCount > 0;

  // Debounced 180ms search wrapped in React.startTransition so typing never drops keystrokes
  useEffect(() => {
    const timer = setTimeout(() => {
      React.startTransition(() => {
        setDebouncedSearch(rawSearch);
      });
    }, 180);
    return () => clearTimeout(timer);
  }, [rawSearch]);

  useEffect(() => {
    const handleDocClick = (e: MouseEvent) => {
      if (nameWrapRef.current && !nameWrapRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('click', handleDocClick);
    return () => document.removeEventListener('click', handleDocClick);
  }, []);

  const convLookup = useMemo(() => {
    const map = new Map<string, Conversation>();
    for (const c of conversations) {
      map.set(c.signature, c);
    }
    return map;
  }, [conversations]);

  const filteredEntries = useMemo<SidebarChatEntry[]>(() => {
    const term = debouncedSearch.trim().toLowerCase();
    const list: SidebarChatEntry[] = [];

    for (const conv of conversations) {
      const displayName = getDisplayName(conv);
      const preview = getPreviewLabel(conv);
      const isFavorite = favoriteSignatures.has(conv.signature);

      if (!term) {
        list.push({
          conv,
          displayName,
          preview,
          isFavorite,
          matchCount: 0,
          matchedSnippet: null
        });
        continue;
      }

      const matchesPerson = conv.participants.some((p) => p.toLowerCase().includes(term));
      const matchesName = displayName.toLowerCase().includes(term);
      const matchesGroup = conv.participants.length > 2 && matchesName;

      let matchedMsgsCount = 0;
      let lastSnippet: string | null = null;
      if (activePill === 'all' || activePill === 'messages') {
        for (let i = 0; i < conv.messages.length; i++) {
          const content = conv.messages[i].content;
          if (content && content.toLowerCase().includes(term)) {
            matchedMsgsCount++;
            lastSnippet = content;
          }
        }
      }

      if (activePill === 'people' && matchesPerson) {
        list.push({
          conv,
          displayName,
          preview,
          isFavorite,
          matchCount: 0,
          matchedSnippet: null
        });
      } else if (activePill === 'groups' && matchesGroup) {
        list.push({
          conv,
          displayName,
          preview,
          isFavorite,
          matchCount: 0,
          matchedSnippet: null
        });
      } else if (activePill === 'messages' && matchedMsgsCount > 0) {
        list.push({
          conv,
          displayName,
          preview,
          isFavorite,
          matchCount: matchedMsgsCount,
          matchedSnippet: lastSnippet
        });
      } else if (
        activePill === 'all' &&
        (matchesPerson || matchesName || matchedMsgsCount > 0)
      ) {
        list.push({
          conv,
          displayName,
          preview,
          isFavorite,
          matchCount: matchedMsgsCount,
          matchedSnippet: lastSnippet
        });
      }
    }

    return list;
  }, [
    conversations,
    debouncedSearch,
    activePill,
    favoriteSignatures,
    getDisplayName,
    getPreviewLabel
  ]);

  const rowVirtualizer = useVirtualizer({
    count: filteredEntries.length,
    getScrollElement: () => listParentRef.current,
    estimateSize: (index) => (filteredEntries[index]?.matchCount ? 78 : 64),
    overscan: 8
  });

  const handleSelectBySignature = useMemo(
    () => (sig: string) => {
      const found = convLookup.get(sig);
      if (found) onSelectConversation(found);
    },
    [convLookup, onSelectConversation]
  );

  const filteredNameCandidates = useMemo(() => {
    const clean = myName.trim().toLowerCase();
    return detectedNames
      .filter((n) => !clean || n.name.toLowerCase().includes(clean))
      .slice(0, 15);
  }, [detectedNames, myName]);

  const showPills = hasAnyExports && (searchFocused || rawSearch.trim().length > 0);

  return (
    <aside
      style={{ width }}
      className="min-w-[260px] max-w-[580px] bg-[var(--bg-secondary)] border-r border-[var(--border-color)] flex flex-col shrink-0 h-full"
    >
      <div className="px-4 pt-3 pb-3.5 border-b border-[var(--border-color)] flex flex-col gap-1.5">
        {/* Clean Brand Header */}
        <div className="flex items-center gap-2 min-w-0">
          <img
            src={appLogo}
            alt="App Logo"
            className="w-5 h-5 object-contain shrink-0"
          />
          <span
            className="text-[12px] font-bold text-[var(--text-sub)] truncate tracking-[-0.1px]"
            title="Facebook-Messenger-Export-Viewer"
          >
            Facebook-Messenger-Export-Viewer
          </span>
        </div>

        {/* Chats Row */}
        <div className="flex items-center justify-between">
          <h2 className="text-[20px] font-bold text-[var(--text-main)] leading-tight">
            Chats
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onOpenGuide}
              title="Export Guide & Welcome"
              aria-label="Export Guide"
              className="p-2 rounded-lg text-[var(--text-main)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
            >
              <HelpCircle className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              title="Viewer Settings"
              aria-label="Settings"
              className="p-2 rounded-lg text-[var(--text-main)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>

        {/* Dual Source & Favorites Tabs */}
        {hasAnyExports && (
          <div className="flex gap-1 mt-1 pb-2 border-b border-[var(--border-color)]">
            <button
              type="button"
              onClick={() => onChangeTab('facebook')}
              className={`flex-1 py-1.5 px-2 rounded-md text-[11.5px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                activeTab === 'facebook'
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg-hover)] text-[var(--text-sub)] hover:text-[var(--text-main)]'
              }`}
            >
              Facebook{fbCount > 0 ? ` (${fbCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('messenger')}
              className={`flex-1 py-1.5 px-2 rounded-md text-[11.5px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                activeTab === 'messenger'
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg-hover)] text-[var(--text-sub)] hover:text-[var(--text-main)]'
              }`}
            >
              Messenger{msgCount > 0 ? ` (${msgCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('favorites')}
              className={`flex-1 py-1.5 px-2 rounded-md text-[11.5px] font-semibold cursor-pointer whitespace-nowrap flex items-center justify-center gap-1 transition-colors ${
                activeTab === 'favorites'
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg-hover)] text-[var(--text-sub)] hover:text-[var(--text-main)]'
              }`}
            >
              <Star className="w-3 h-3 shrink-0" />
              <span>Favorites</span>
            </button>
          </div>
        )}

        {/* Auto-Detected Name Selector */}
        {hasAnyExports && (
          <div ref={nameWrapRef} className="relative mt-1 flex items-center">
            <input
              ref={nameInputRef}
              type="text"
              value={myName}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                onChangeMyName(e.target.value);
                setDropdownOpen(true);
              }}
              placeholder="Type your name..."
              autoComplete="off"
              className="w-full py-1.5 pl-2.5 pr-8 rounded-lg border border-[var(--border-color)] bg-[var(--bg-hover)] text-[var(--text-main)] text-[12px] outline-none focus:border-[var(--accent)]"
            />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDropdownOpen((prev) => !prev);
              }}
              title="Choose from detected names"
              aria-label="Choose from detected names"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded flex items-center justify-center text-[var(--text-sub)] hover:bg-[var(--border-color)] hover:text-[var(--text-main)] cursor-pointer"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {dropdownOpen && filteredNameCandidates.length > 0 && (
              <div className="animate-surface-enter absolute top-[calc(100%+4px)] left-0 right-0 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-lg shadow-xl max-h-[200px] overflow-y-auto z-50 p-1">
                {filteredNameCandidates.map((item, idx) => (
                  <button
                    key={item.name}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onChangeMyName(item.name);
                      setDropdownOpen(false);
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-md text-[12px] text-left flex items-center justify-between gap-2 cursor-pointer ${
                      item.name.toLowerCase() === myName.trim().toLowerCase()
                        ? 'bg-[var(--bg-hover)] text-[var(--text-main)] font-semibold'
                        : 'text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <span className="truncate">{item.name}</span>
                    {idx === 0 && !myName.trim() && (
                      <span className="text-[10.5px] font-semibold text-[var(--accent)] shrink-0">
                        Suggested
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Always-Visible Full-Width Conversation Search */}
        <div className="relative mt-1 flex items-center">
          <Search className="w-4 h-4 text-[var(--text-sub)] absolute left-3 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={rawSearch}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 120)}
            onChange={(e) => setRawSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && rawSearch) {
                e.stopPropagation();
                setRawSearch('');
                setDebouncedSearch('');
              }
            }}
            placeholder="Search conversations... (Ctrl+K)"
            autoComplete="off"
            className="w-full py-2 pl-9 pr-8 rounded-full border border-transparent bg-[var(--bg-hover)] text-[var(--text-main)] placeholder:text-[var(--text-sub)] text-[13px] outline-none focus:border-[var(--accent)]"
          />
          {rawSearch && (
            <button
              type="button"
              onClick={() => {
                setRawSearch('');
                setDebouncedSearch('');
                searchInputRef.current?.focus();
              }}
              title="Clear search"
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center text-[var(--text-sub)] hover:bg-[var(--border-color)] hover:text-[var(--text-main)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Search Category Pills */}
        {showPills && (
          <div className="flex gap-1.5 mt-1 overflow-x-auto pb-0.5">
            {(['all', 'people', 'messages', 'groups'] as SidebarFilterPill[]).map(
              (pill) => (
                <button
                  key={pill}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() =>
                    React.startTransition(() => setActivePill(pill))
                  }
                  className={`px-3 py-1 rounded-full text-[11.5px] font-semibold capitalize cursor-pointer whitespace-nowrap transition-colors ${
                    activePill === pill
                      ? 'bg-[#e7f3ff] text-[#1877f2] dark:bg-[#263951] dark:text-[#4599ff]'
                      : 'bg-[var(--bg-hover)] text-[var(--text-main)] hover:bg-[var(--border-color)]'
                  }`}
                >
                  {pill}
                </button>
              )
            )}
          </div>
        )}
      </div>

      {/* Virtualized Chat List */}
      <div
        ref={listParentRef}
        className="flex-1 overflow-y-auto scroll-clean py-1"
      >
        {!hasAnyExports ? (
          <p className="text-[13px] text-[var(--text-sub)] text-center px-4 mt-6 leading-relaxed">
            Load a Facebook or Messenger export folder or <code>.zip</code> file to begin.
          </p>
        ) : filteredEntries.length === 0 ? (
          <p className="text-[13px] text-[var(--text-sub)] text-center px-4 mt-6 leading-relaxed">
            No conversations match your current filter.
          </p>
        ) : (
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative'
            }}
          >
            {rowVirtualizer.getVirtualItems().map((virtualRow) => {
              const entry = filteredEntries[virtualRow.index];
              if (!entry) return null;
              return (
                <div
                  key={entry.conv.signature}
                  data-index={virtualRow.index}
                  ref={rowVirtualizer.measureElement}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualRow.start}px)`
                  }}
                >
                  <SidebarChatRow
                    signature={entry.conv.signature}
                    displayName={entry.displayName}
                    preview={entry.preview}
                    isActive={activeSignature === entry.conv.signature}
                    isFavorite={entry.isFavorite}
                    matchCount={entry.matchCount}
                    matchedSnippet={entry.matchedSnippet}
                    searchTerm={debouncedSearch}
                    onSelect={handleSelectBySignature}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
