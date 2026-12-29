import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Download,
  PanelRight,
  Search,
  Star,
  X
} from 'lucide-react';
import type { Conversation } from '../types/chat';
import { toInputDateValue } from '../utils/encoding';
import { Avatar } from './Avatar';

interface ChatHeaderProps {
  conversation: Conversation | null;
  displayName: string;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onExportTxt: () => void;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  searchOpen: boolean;
  onToggleSearch: () => void;
  onCloseSearch: () => void;
  searchTerm: string;
  onSearchTermChange: (term: string) => void;
  matchCount: number;
  activeMatchPosition: number;
  onPrevMatch: () => void;
  onNextMatch: () => void;
  inChatSearchRef: React.RefObject<HTMLInputElement | null>;
  onJumpToTimestamp: (targetMs: number) => void;
  onJumpToLatest: () => void;
}

export function ChatHeader({
  conversation,
  displayName,
  isFavorite,
  onToggleFavorite,
  onExportTxt,
  drawerOpen,
  onToggleDrawer,
  searchOpen,
  onToggleSearch,
  onCloseSearch,
  searchTerm,
  onSearchTermChange,
  matchCount,
  activeMatchPosition,
  onPrevMatch,
  onNextMatch,
  inChatSearchRef,
  onJumpToTimestamp,
  onJumpToLatest
}: ChatHeaderProps) {
  const [datePopoverOpen, setDatePopoverOpen] = useState(false);
  const [monthVal, setMonthVal] = useState('');
  const [dateVal, setDateVal] = useState('');
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const minDate =
    conversation && conversation.messages.length > 0
      ? toInputDateValue(conversation.messages[0].timestamp_ms)
      : '';
  const maxDate =
    conversation && conversation.messages.length > 0
      ? toInputDateValue(conversation.messages[conversation.messages.length - 1].timestamp_ms)
      : '';

  // A list, because the Mac web view has no picker for <input type="month">
  const months = useMemo(() => {
    if (!datePopoverOpen || !conversation) return [];
    return [...new Set(conversation.messages.map((m) => toInputDateValue(m.timestamp_ms).slice(0, 7)))];
  }, [datePopoverOpen, conversation]);

  useEffect(() => {
    setDatePopoverOpen(false);
    setMonthVal('');
    setDateVal('');
  }, [conversation?.signature]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setDatePopoverOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  const executeDateJump = (overrideDate?: string) => {
    const str = overrideDate ?? (dateVal || (monthVal ? `${monthVal}-01` : ''));
    if (!str) return;
    const ms = new Date(`${str}T00:00:00`).getTime();
    setDatePopoverOpen(false);
    onJumpToTimestamp(ms);
  };

  return (
    <>
      <header className="relative px-4 py-3 bg-[var(--bg-secondary)] border-b border-[var(--border-color)] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {conversation && <Avatar name={displayName} size={36} />}
          <h3 className="text-[15px] font-bold text-[var(--text-main)] truncate">
            {conversation ? displayName : 'Select a conversation'}
          </h3>
        </div>

        {conversation && (
          <div className="flex items-center gap-1 shrink-0" ref={popoverRef}>
            <button
              type="button"
              onClick={onToggleFavorite}
              title="Toggle Favorite"
              aria-label="Toggle Favorite"
              className="p-2 rounded-lg text-[var(--text-main)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
            >
              <Star
                className={`w-[18px] h-[18px] ${
                  isFavorite ? 'text-[#ffd400] fill-[#ffd400]' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={onToggleSearch}
              title="Search in this chat (Ctrl+F)"
              aria-label="Search in chat"
              className={`p-2 rounded-lg cursor-pointer transition-colors ${
                searchOpen
                  ? 'bg-[var(--bg-hover)] text-[var(--accent)]'
                  : 'text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Search className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDatePopoverOpen((prev) => !prev);
              }}
              title="Jump to Date"
              aria-label="Jump to Date"
              className={`p-2 rounded-lg cursor-pointer transition-colors ${
                datePopoverOpen
                  ? 'bg-[var(--bg-hover)] text-[var(--accent)]'
                  : 'text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Calendar className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={onExportTxt}
              title="Export Chat Log (.txt)"
              aria-label="Export Chat Log"
              className="p-2 rounded-lg text-[var(--text-main)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
            >
              <Download className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={onToggleDrawer}
              title="Media & Links Gallery"
              aria-label="Media and Links Gallery"
              className={`p-2 rounded-lg cursor-pointer transition-colors ${
                drawerOpen
                  ? 'bg-[var(--bg-hover)] text-[var(--accent)]'
                  : 'text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <PanelRight className="w-[18px] h-[18px]" />
            </button>

            {datePopoverOpen && (
              <div className="animate-surface-enter absolute top-[calc(100%+8px)] right-4 w-[280px] bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl shadow-2xl z-50 overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-[var(--border-color)] flex items-center justify-between text-[13px] font-bold">
                  <span>Jump to Date</span>
                  <button
                    type="button"
                    onClick={() => setDatePopoverOpen(false)}
                    aria-label="Close date jumper"
                    className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-sub)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="p-3.5 flex flex-col gap-3">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="header-month-jumper"
                      className="text-[12px] text-[var(--text-sub)]"
                    >
                      Jump by Month
                    </label>
                    <select
                      id="header-month-jumper"
                      value={monthVal}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMonthVal(val);
                        if (val) setDateVal(`${val}-01`);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-md border border-[var(--border-color)] bg-[var(--bg-hover)] text-[var(--text-main)] text-[13px] outline-none"
                    >
                      <option value="">Choose a month</option>
                      {months.map((m) => (
                        <option key={m} value={m}>
                          {new Date(`${m}-01T00:00:00`).toLocaleDateString(undefined, {
                            month: 'long',
                            year: 'numeric'
                          })}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="header-date-jumper"
                      className="text-[12px] text-[var(--text-sub)]"
                    >
                      Exact Day
                    </label>
                    <input
                      id="header-date-jumper"
                      type="date"
                      min={minDate || undefined}
                      max={maxDate || undefined}
                      value={dateVal}
                      onChange={(e) => {
                        setDateVal(e.target.value);
                        // Typing a year passes through dates like 0002-03-01, which are out of range
                        if (e.target.value && e.target.validity.valid) executeDateJump(e.target.value);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-md border border-[var(--border-color)] bg-[var(--bg-hover)] text-[var(--text-main)] text-[13px] outline-none"
                    />
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => executeDateJump()}
                      className="flex-1 py-1.5 px-3 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12px] font-semibold cursor-pointer"
                    >
                      Jump to Date
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDatePopoverOpen(false);
                        onJumpToLatest();
                      }}
                      className="py-1.5 px-3 rounded-md border border-[var(--border-color)] bg-[var(--bg-hover)] hover:bg-[var(--border-color)] text-[var(--text-main)] text-[12px] font-semibold cursor-pointer"
                    >
                      Latest
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </header>

      {/* In-Chat Keyword Search Bar */}
      {conversation && searchOpen && (
        <div className="animate-surface-enter px-4 py-2 bg-[var(--bg-secondary)] border-b border-[var(--border-color)] flex items-center gap-1.5 shrink-0">
          <div className="relative flex-1 flex items-center">
            <Search className="w-3.5 h-3.5 text-[var(--text-sub)] absolute left-2.5 pointer-events-none" />
            <input
              ref={inChatSearchRef}
              type="text"
              value={searchTerm}
              onChange={(e) => onSearchTermChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  onPrevMatch();
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  onNextMatch();
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (e.shiftKey) onPrevMatch();
                  else onNextMatch();
                } else if (e.key === 'Escape') {
                  e.stopPropagation();
                  onCloseSearch();
                }
              }}
              placeholder="Search all messages in this thread... (↑/↓ to cycle, Esc to close)"
              className="w-full py-1.5 pl-8 pr-3 rounded-lg border border-[var(--border-color)] bg-[var(--bg-hover)] text-[var(--text-main)] text-[13px] outline-none focus:border-[var(--accent)]"
            />
          </div>
          {searchTerm.trim() && (
            <span className="text-[12px] text-[var(--text-sub)] px-2 tabular-nums whitespace-nowrap">
              {matchCount > 0 ? `${activeMatchPosition + 1} / ${matchCount}` : '0 / 0'}
            </span>
          )}
          <button
            type="button"
            onClick={onPrevMatch}
            title="Previous match (Up Arrow)"
            aria-label="Previous match"
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-main)] cursor-pointer"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onNextMatch}
            title="Next match (Down Arrow)"
            aria-label="Next match"
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-main)] cursor-pointer"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onCloseSearch}
            title="Close search (Esc)"
            aria-label="Close search"
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-main)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  );
}
