import React, { useMemo, useState } from 'react';
import { ChevronDown, FileText, Link2, Music, X } from 'lucide-react';
import type {
  ArchiveFileEntry,
  Conversation,
  ExportSource,
  LightboxState,
  MediaGalleryFilter
} from '../types/chat';
import { formatShortDate } from '../utils/encoding';
import { Avatar } from './Avatar';

interface MediaDrawerProps {
  open: boolean;
  conversation: Conversation | null;
  displayName: string;
  onClose: () => void;
  resolveUrl: (
    uri: string | undefined,
    source: ExportSource
  ) => { url: string | null; file: ArchiveFileEntry | null };
  onOpenLightbox: (state: LightboxState) => void;
  onJumpToMessage: (msgIndex: number) => void;
  dateStart: string;
  dateEnd: string;
  onChangeDateStart: (val: string) => void;
  onChangeDateEnd: (val: string) => void;
  onApplyDateFilter: () => void;
  onResetDateFilter: () => void;
}

const FILTER_TABS: Array<{ id: MediaGalleryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'images', label: 'Images' },
  { id: 'videos', label: 'Videos' },
  { id: 'audio', label: 'Voice Notes' },
  { id: 'files', label: 'Files' },
  { id: 'links', label: 'Links' }
];

export const MediaDrawer = React.memo(function MediaDrawer({
  open,
  conversation,
  displayName,
  onClose,
  resolveUrl,
  onOpenLightbox,
  onJumpToMessage,
  dateStart,
  dateEnd,
  onChangeDateStart,
  onChangeDateEnd,
  onApplyDateFilter,
  onResetDateFilter
}: MediaDrawerProps) {
  const [filter, setFilter] = useState<MediaGalleryFilter>('all');
  const [mediaOpen, setMediaOpen] = useState(true);
  const [timelineOpen, setTimelineOpen] = useState(false);

  const items = useMemo(() => {
    if (!open || !conversation) return [];
    const list: Array<
      | { kind: 'image'; key: string; url: string; file: ArchiveFileEntry | null; msgIndex: number }
      | { kind: 'video'; key: string; url: string; file: ArchiveFileEntry | null; msgIndex: number }
      | { kind: 'audio'; key: string; name: string; ts: number; msgIndex: number }
      | { kind: 'file'; key: string; name: string; ts: number; msgIndex: number }
      | { kind: 'link'; key: string; url: string; host: string; ts: number; msgIndex: number }
    > = [];

    for (let idx = conversation.messages.length - 1; idx >= 0; idx--) {
      const msg = conversation.messages[idx];

      if (filter === 'all' || filter === 'images') {
        msg.photos.forEach((p, i) => {
          const { url, file } = resolveUrl(p.uri, conversation.source);
          if (url) {
            list.push({ kind: 'image', key: `img-${idx}-${i}`, url, file, msgIndex: idx });
          }
        });
      }

      if (filter === 'all' || filter === 'videos') {
        msg.videos.forEach((v, i) => {
          const { url, file } = resolveUrl(v.uri, conversation.source);
          if (url) {
            list.push({ kind: 'video', key: `vid-${idx}-${i}`, url, file, msgIndex: idx });
          }
        });
      }

      if (filter === 'all' || filter === 'audio') {
        msg.audio_files.forEach((a, i) => {
          const name = a.uri ? a.uri.split('/').pop() || 'Voice Message' : 'Voice Message';
          list.push({ kind: 'audio', key: `aud-${idx}-${i}`, name, ts: msg.timestamp_ms, msgIndex: idx });
        });
      }

      if (filter === 'all' || filter === 'files') {
        msg.files.forEach((f, i) => {
          const name = f.uri ? f.uri.split('/').pop() || 'Attached File' : 'Attached File';
          list.push({ kind: 'file', key: `fil-${idx}-${i}`, name, ts: msg.timestamp_ms, msgIndex: idx });
        });
      }

      if (filter === 'all' || filter === 'links') {
        msg.links.forEach((url, i) => {
          let host = url;
          try {
            host = new URL(url).hostname;
          } catch {
            // keep full url
          }
          list.push({ kind: 'link', key: `lnk-${idx}-${i}`, url, host, ts: msg.timestamp_ms, msgIndex: idx });
        });
      }

      // Cap rendered drawer items at 240 for snappy responsiveness
      if (list.length >= 240) break;
    }

    return list;
  }, [open, conversation, filter, resolveUrl]);

  if (!open || !conversation) return null;

  return (
    <aside className="animate-drawer-enter w-[330px] bg-[var(--bg-secondary)] border-l border-[var(--border-color)] flex flex-col shrink-0 h-full">
      <div className="px-4 py-3.5 border-b border-[var(--border-color)] flex items-center justify-between">
        <h3 className="text-[15px] font-bold text-[var(--text-main)]">Media &amp; Links</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close drawer"
          className="p-1.5 rounded-lg text-[var(--text-main)] hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 overflow-y-auto scroll-clean flex-1 flex flex-col items-center">
        <Avatar name={displayName} size={72} className="mb-2.5" />
        <h3 className="text-[16px] font-bold text-[var(--text-main)] text-center">
          {displayName}
        </h3>
        <p className="text-[12px] text-[var(--text-sub)] text-center mb-4">
          {conversation.participants.join(', ')}
        </p>

        {/* Media, Files & Links Section */}
        <div className="w-full border-t border-[var(--border-color)] pt-2.5">
          <button
            type="button"
            onClick={() => setMediaOpen((p) => !p)}
            className="w-full py-2 px-1 flex items-center justify-between text-[13.5px] font-semibold text-[var(--text-main)] cursor-pointer"
          >
            <span>Media, Files &amp; Links</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-150 ${
                mediaOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {mediaOpen && (
            <div className="flex flex-col gap-2.5 pt-1">
              <div className="flex flex-wrap gap-1.5">
                {FILTER_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                      filter === tab.id
                        ? 'bg-[var(--accent)] text-white'
                        : 'bg-[var(--bg-hover)] text-[var(--text-main)] hover:bg-[var(--border-color)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {items.length === 0 ? (
                <p className="text-[12.5px] text-[var(--text-sub)] text-center py-4">
                  No items found in this category.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-1.5 pb-3 w-full">
                  {items.map((item) => {
                    if (item.kind === 'image') {
                      return (
                        <img
                          key={item.key}
                          src={item.url}
                          alt="Shared photo"
                          loading="lazy"
                          onClick={() =>
                            onOpenLightbox({
                              url: item.url,
                              isVideo: false,
                              msgIndex: item.msgIndex,
                              file: item.file
                            })
                          }
                          className="w-full h-[84px] object-cover rounded-md cursor-pointer bg-[var(--bg-hover)]"
                        />
                      );
                    }
                    if (item.kind === 'video') {
                      return (
                        <video
                          key={item.key}
                          src={item.url}
                          muted
                          preload="metadata"
                          onClick={() =>
                            onOpenLightbox({
                              url: item.url,
                              isVideo: true,
                              msgIndex: item.msgIndex,
                              file: item.file
                            })
                          }
                          className="w-full h-[84px] object-cover rounded-md cursor-pointer bg-black"
                        />
                      );
                    }
                    if (item.kind === 'audio' || item.kind === 'file') {
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => onJumpToMessage(item.msgIndex)}
                          className="col-span-3 p-2.5 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--border-color)] border border-[var(--border-color)] text-left flex flex-col gap-0.5 cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--text-main)] truncate w-full">
                            {item.kind === 'audio' ? (
                              <Music className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span className="truncate">{item.name}</span>
                          </div>
                          <span className="text-[11px] text-[var(--text-sub)] tabular-nums">
                            {formatShortDate(item.ts)} · Jump to message
                          </span>
                        </button>
                      );
                    }
                    return (
                      <div
                        key={item.key}
                        className="col-span-3 p-2.5 rounded-lg bg-[var(--bg-hover)] border border-[var(--border-color)] flex flex-col gap-1"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--accent)]">
                          <Link2 className="w-3 h-3 shrink-0" />
                          <span className="truncate">{item.host}</span>
                        </div>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[12px] text-[var(--text-main)] underline break-all line-clamp-2"
                        >
                          {item.url}
                        </a>
                        <div className="flex items-center justify-between text-[10.5px] text-[var(--text-sub)] mt-0.5">
                          <span className="tabular-nums">{formatShortDate(item.ts)}</span>
                          <button
                            type="button"
                            onClick={() => onJumpToMessage(item.msgIndex)}
                            className="text-[var(--accent)] font-semibold hover:underline cursor-pointer"
                          >
                            Jump to message
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Date Range Filter */}
        <div className="w-full border-t border-[var(--border-color)] pt-2.5 mt-2">
          <button
            type="button"
            onClick={() => setTimelineOpen((p) => !p)}
            className="w-full py-2 px-1 flex items-center justify-between text-[13.5px] font-semibold text-[var(--text-main)] cursor-pointer"
          >
            <span>Date Range Filter</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-150 ${
                timelineOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {timelineOpen && (
            <div className="flex flex-col gap-2.5 pt-1 pb-2">
              <div className="flex flex-col gap-1">
                <label className="text-[12px] text-[var(--text-sub)]">From:</label>
                <input
                  type="date"
                  value={dateStart}
                  onChange={(e) => onChangeDateStart(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-[var(--border-color)] bg-[var(--bg-hover)] text-[var(--text-main)] text-[13px] outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] text-[var(--text-sub)]">To:</label>
                <input
                  type="date"
                  value={dateEnd}
                  onChange={(e) => onChangeDateEnd(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-[var(--border-color)] bg-[var(--bg-hover)] text-[var(--text-main)] text-[13px] outline-none"
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={onApplyDateFilter}
                  className="flex-1 py-1.5 px-3 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12px] font-semibold cursor-pointer"
                >
                  Apply Filter
                </button>
                <button
                  type="button"
                  onClick={onResetDateFilter}
                  className="py-1.5 px-3 rounded-md border border-[var(--border-color)] bg-[var(--bg-hover)] hover:bg-[var(--border-color)] text-[var(--text-main)] text-[12px] font-semibold cursor-pointer"
                >
                  Reset
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
});
