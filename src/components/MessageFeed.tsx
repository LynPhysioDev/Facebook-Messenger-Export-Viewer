import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ArrowDown,
  ExternalLink,
  FileText,
  FolderOpen,
  MessageSquare,
  Package,
  X
} from 'lucide-react';
import type {
  ArchiveFileEntry,
  ChatMessage,
  Conversation,
  ExportSource,
  LightboxState
} from '../types/chat';
import {
  escapeRegExp,
  formatDateTimePill,
  formatTime,
  isSameDay,
  tokenizeMessageLinks
} from '../utils/encoding';
import { isVideoUri } from '../utils/parsers';
import { Avatar } from './Avatar';
import { VoiceNotePlayer } from './VoiceNotePlayer';

// The web view ignores `download` on asset URLs and would replace the app with the file.
function revealOnDisk(e: React.MouseEvent, diskPath: string) {
  const { opener } =
    (window as unknown as {
      __TAURI__?: { opener?: { revealItemInDir: (path: string) => Promise<void> } };
    }).__TAURI__ ?? {};
  if (!opener) return;
  e.preventDefault();
  opener.revealItemInDir(diskPath).catch(console.error);
}

const GROUP_WINDOW_MS = 3 * 60 * 1000; // 3-minute consecutive sender stack window
const PILL_GAP_MS = 30 * 60 * 1000; // 30-minute gap triggers centered date/time pill

type FeedRow =
  | {
      kind: 'pill';
      key: string;
      label: string;
    }
  | {
      kind: 'message';
      key: string;
      msg: ChatMessage;
      msgIndex: number;
      isOutgoing: boolean;
      isGroupStart: boolean;
      isGroupEnd: boolean;
    };

export interface MessageFeedHandle {
  scrollToMessageIndex: (msgIndex: number) => void;
  scrollToBottom: () => void;
  scrollToTop: () => void;
}

interface MessageFeedProps {
  conversation: Conversation | null;
  hasAnyExports: boolean;
  myName: string;
  dateFilterStart: number | null;
  dateFilterEnd: number | null;
  highlightTerm: string;
  activeMatchMsgIndex: number | null;
  resolveUrl: (uri: string | undefined, source: ExportSource) => { url: string | null; file: ArchiveFileEntry | null };
  onOpenLightbox: (state: LightboxState) => void;
  onRequestLoad: (source: ExportSource) => void;
  onDropOnButton: (source: ExportSource, files: File[]) => void;
  onFocusNameInput: () => void;
}

function renderFormattedText(text: string, highlightTerm: string) {
  const tokens = tokenizeMessageLinks(text);
  const cleanHl = highlightTerm.trim();
  const hlRe = cleanHl ? new RegExp(`(${escapeRegExp(cleanHl)})`, 'gi') : null;

  const renderSegment = (str: string, baseKey: string) => {
    if (!hlRe) return <React.Fragment key={baseKey}>{str}</React.Fragment>;
    const parts = str.split(hlRe);
    return (
      <React.Fragment key={baseKey}>
        {parts.map((part, idx) =>
          idx % 2 === 1 ? (
            <mark
              key={idx}
              className="bg-[#ffd400] text-[#18191a] rounded-[3px] px-[1px]"
            >
              {part}
            </mark>
          ) : (
            <React.Fragment key={idx}>{part}</React.Fragment>
          )
        )}
      </React.Fragment>
    );
  };

  return tokens.map((tok, i) =>
    tok.type === 'link' ? (
      <a
        key={i}
        href={tok.value}
        target="_blank"
        rel="noopener noreferrer"
        className="underline break-all text-inherit hover:opacity-85"
      >
        {renderSegment(tok.value, `l-${i}`)}
      </a>
    ) : (
      renderSegment(tok.value, `t-${i}`)
    )
  );
}

interface MessageRowCardProps {
  msg: ChatMessage;
  msgIndex: number;
  source: ExportSource;
  isOutgoing: boolean;
  isGroupStart: boolean;
  isGroupEnd: boolean;
  highlightTerm: string;
  isActiveSearchMatch: boolean;
  resolveUrl: (uri: string | undefined, source: ExportSource) => { url: string | null; file: ArchiveFileEntry | null };
  onOpenLightbox: (state: LightboxState) => void;
}

const MessageRowCard = React.memo(function MessageRowCard({
  msg,
  msgIndex,
  source,
  isOutgoing,
  isGroupStart,
  isGroupEnd,
  highlightTerm,
  isActiveSearchMatch,
  resolveUrl,
  onOpenLightbox
}: MessageRowCardProps) {
  const visualItems = [...(msg.photos || []), ...(msg.videos || []), ...(msg.gifs || [])];
  const hasShareCard = Boolean(msg.share && (msg.share.link || msg.share.share_text));

  // Corner radius geometry: 4px inner edges inside stacked groups, 18px outer corners
  let bubbleRadius = 'rounded-[18px]';
  if (isOutgoing) {
    if (isGroupStart && isGroupEnd) bubbleRadius = 'rounded-[18px] rounded-br-[4px]';
    else if (isGroupStart) bubbleRadius = 'rounded-[18px] rounded-br-[4px]';
    else if (isGroupEnd) bubbleRadius = 'rounded-[18px] rounded-tr-[4px]';
    else bubbleRadius = 'rounded-[18px] rounded-tr-[4px] rounded-br-[4px]';
  } else {
    if (isGroupStart && isGroupEnd) bubbleRadius = 'rounded-[18px] rounded-bl-[4px]';
    else if (isGroupStart) bubbleRadius = 'rounded-[18px] rounded-bl-[4px]';
    else if (isGroupEnd) bubbleRadius = 'rounded-[18px] rounded-tl-[4px]';
    else bubbleRadius = 'rounded-[18px] rounded-tl-[4px] rounded-bl-[4px]';
  }

  const stickerResolved = msg.sticker?.uri
    ? resolveUrl(msg.sticker.uri, source)
    : null;

  return (
    <div
      className={`flex flex-col w-full px-5 ${isGroupStart ? 'pt-2.5' : 'pt-[2px]'} ${
        isGroupEnd ? 'pb-1.5' : 'pb-[1px]'
      } ${isOutgoing ? 'items-end' : 'items-start'}`}
    >
      {isGroupStart && !isOutgoing && (
        <div className="text-[11px] font-medium text-[var(--text-sub)] mb-1 ml-9 px-1">
          {msg.sender_name || 'Participant'}
        </div>
      )}

      <div
        className={`flex items-end gap-2 max-w-[72%] ${
          isOutgoing ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        {/* Show sender avatar only on the final bubble of each incoming group */}
        {!isOutgoing && (
          <div className="w-7 shrink-0 flex items-end justify-center">
            {isGroupEnd ? (
              <Avatar name={msg.sender_name || '?'} size={28} />
            ) : null}
          </div>
        )}

        <div
          className={`flex flex-col gap-1 min-w-0 ${
            isOutgoing ? 'items-end' : 'items-start'
          }`}
        >
          {/* Text Bubble */}
          {msg.content && (
            <div
              title={formatTime(msg.timestamp_ms)}
              style={{ fontSize: 'var(--msg-font-size)' }}
              className={`px-3.5 py-2 leading-[1.42] break-words whitespace-pre-wrap ${bubbleRadius} ${
                isOutgoing
                  ? 'bg-[#0084FF] text-white'
                  : 'bg-[var(--bubble-in)] text-[var(--text-main)]'
              } ${isActiveSearchMatch ? 'ring-2 ring-[#ffd400]' : ''}`}
            >
              {renderFormattedText(msg.content, highlightTerm)}
            </div>
          )}

          {/* Share / Link Preview Card */}
          {hasShareCard && msg.share && (
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] px-3 py-2 max-w-[320px] flex flex-col gap-1">
              {msg.share.share_text && (
                <p className="text-[12.5px] text-[var(--text-main)] leading-snug line-clamp-3">
                  {msg.share.share_text}
                </p>
              )}
              {msg.share.link && (
                <a
                  href={msg.share.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--accent)] hover:underline break-all"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{msg.share.link}</span>
                </a>
              )}
            </div>
          )}

          {/* Sticker */}
          {stickerResolved?.url && (
            <button
              type="button"
              onClick={() =>
                onOpenLightbox({
                  url: stickerResolved.url!,
                  isVideo: false,
                  msgIndex,
                  file: stickerResolved.file
                })
              }
              className="cursor-pointer bg-transparent border-0 p-0"
            >
              <img
                src={stickerResolved.url}
                alt="Sticker"
                loading="lazy"
                className="max-w-[120px] max-h-[120px] object-contain rounded-lg"
              />
            </button>
          )}

          {/* Photos / Videos / GIFs (Lazy Loaded via convertFileSrc or Blob) */}
          {visualItems.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {visualItems.map((m, idx) => {
                const { url, file } = resolveUrl(m.uri, source);
                if (!url) return null;
                const video = isVideoUri(m.uri);
                return video ? (
                  <video
                    key={`${m.uri}-${idx}`}
                    src={url}
                    controls
                    preload="metadata"
                    onClick={() =>
                      onOpenLightbox({ url, isVideo: true, msgIndex, file })
                    }
                    className="max-w-[280px] max-h-[260px] rounded-xl cursor-pointer bg-black"
                  />
                ) : (
                  <img
                    key={`${m.uri}-${idx}`}
                    src={url}
                    alt="Shared media"
                    loading="lazy"
                    onClick={() =>
                      onOpenLightbox({ url, isVideo: false, msgIndex, file })
                    }
                    className="max-w-[280px] max-h-[280px] object-cover rounded-xl cursor-pointer"
                  />
                );
              })}
            </div>
          )}

          {/* Voice Notes */}
          {msg.audio_files?.map((a, idx) => {
            const { url } = resolveUrl(a.uri, source);
            if (!url) return null;
            return <VoiceNotePlayer key={`${a.uri}-${idx}`} url={url} />;
          })}

          {/* File Attachments */}
          {msg.files?.map((f, idx) => {
            const { url, file } = resolveUrl(f.uri, source);
            const fileName = f.uri ? f.uri.split('/').pop() || 'Attached File' : 'Attached File';
            return (
              <div
                key={`${f.uri}-${idx}`}
                className={`px-3 py-2 rounded-xl border border-[var(--border-color)] flex items-center gap-2 text-[12.5px] font-medium ${
                  isOutgoing
                    ? 'bg-[#0084FF] text-white border-transparent'
                    : 'bg-[var(--bg-secondary)] text-[var(--text-main)]'
                }`}
              >
                <FileText className="w-4 h-4 shrink-0" />
                {url ? (
                  <a
                    href={url}
                    download={fileName}
                    onClick={(e) => file?.diskPath && revealOnDisk(e, file.diskPath)}
                    className="underline truncate max-w-[220px] text-inherit"
                  >
                    {fileName}
                  </a>
                ) : (
                  <span className="truncate max-w-[220px]">{fileName}</span>
                )}
              </div>
            );
          })}

          {/* Reactions Strip */}
          {msg.reactions && msg.reactions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 -mt-0.5 px-1.5 py-0.5 rounded-full bg-[var(--bg-secondary)] border border-[var(--border-color)] text-[11px] text-[var(--text-main)]">
              {msg.reactions.slice(0, 6).map((r, i) => (
                <span key={i} title={r.actor}>
                  {r.reaction}
                </span>
              ))}
              {msg.reactions.length > 1 && (
                <span className="text-[10.5px] font-semibold text-[var(--text-sub)] tabular-nums">
                  {msg.reactions.length}
                </span>
              )}
            </div>
          )}

          {isGroupEnd && (
            <span className="text-[10.5px] text-[var(--text-sub)] px-1 tabular-nums">
              {formatTime(msg.timestamp_ms)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
});

export const MessageFeed = React.forwardRef<MessageFeedHandle, MessageFeedProps>(
  function MessageFeed(
    {
      conversation,
      hasAnyExports,
      myName,
      dateFilterStart,
      dateFilterEnd,
      highlightTerm,
      activeMatchMsgIndex,
      resolveUrl,
      onOpenLightbox,
      onRequestLoad,
      onDropOnButton,
      onFocusNameInput
    },
    ref
  ) {
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);
    const [bannerDismissed, setBannerDismissed] = useState(false);
    const [showScrollLatest, setShowScrollLatest] = useState(false);
    const [hoverBtn, setHoverBtn] = useState<ExportSource | null>(null);

    const feedRows = useMemo<FeedRow[]>(() => {
      if (!conversation) return [];
      const cleanMyName = myName.trim().toLowerCase();

      const visibleMessages: Array<{ msg: ChatMessage; msgIndex: number }> = [];
      for (let i = 0; i < conversation.messages.length; i++) {
        const msg = conversation.messages[i];
        if (dateFilterStart && msg.timestamp_ms < dateFilterStart) continue;
        if (dateFilterEnd && msg.timestamp_ms > dateFilterEnd) continue;
        const hasBody =
          Boolean(msg.content) ||
          Boolean(msg.share?.link || msg.share?.share_text) ||
          Boolean(msg.sticker) ||
          msg.photos.length > 0 ||
          msg.videos.length > 0 ||
          msg.audio_files.length > 0 ||
          msg.files.length > 0 ||
          msg.gifs.length > 0;
        if (!hasBody) continue;
        visibleMessages.push({ msg, msgIndex: i });
      }

      const rows: FeedRow[] = [];
      let lastPillTs: number | null = null;

      for (let i = 0; i < visibleMessages.length; i++) {
        const current = visibleMessages[i];
        const prev = i > 0 ? visibleMessages[i - 1] : null;
        const next = i + 1 < visibleMessages.length ? visibleMessages[i + 1] : null;

        const needsPill =
          lastPillTs === null ||
          !isSameDay(lastPillTs, current.msg.timestamp_ms) ||
          (prev !== null &&
            current.msg.timestamp_ms - prev.msg.timestamp_ms >= PILL_GAP_MS);

        if (needsPill) {
          rows.push({
            kind: 'pill',
            key: `pill-${current.msgIndex}-${current.msg.timestamp_ms}`,
            label: formatDateTimePill(current.msg.timestamp_ms)
          });
          lastPillTs = current.msg.timestamp_ms;
        }

        const senderLower = (current.msg.sender_name || '').trim().toLowerCase();
        const isOutgoing = cleanMyName !== '' && senderLower === cleanMyName;

        const samePrev =
          !needsPill &&
          prev !== null &&
          (prev.msg.sender_name || '').trim().toLowerCase() === senderLower &&
          current.msg.timestamp_ms - prev.msg.timestamp_ms <= GROUP_WINDOW_MS;

        const nextNeedsPill =
          next === null ||
          !isSameDay(current.msg.timestamp_ms, next.msg.timestamp_ms) ||
          next.msg.timestamp_ms - current.msg.timestamp_ms >= PILL_GAP_MS;

        const sameNext =
          !nextNeedsPill &&
          next !== null &&
          (next.msg.sender_name || '').trim().toLowerCase() === senderLower &&
          next.msg.timestamp_ms - current.msg.timestamp_ms <= GROUP_WINDOW_MS;

        rows.push({
          kind: 'message',
          key: `msg-${current.msgIndex}`,
          msg: current.msg,
          msgIndex: current.msgIndex,
          isOutgoing,
          isGroupStart: !samePrev,
          isGroupEnd: !sameNext
        });
      }

      return rows;
    }, [conversation, myName, dateFilterStart, dateFilterEnd]);

    const msgIndexToRowIndex = useMemo(() => {
      const map = new Map<number, number>();
      feedRows.forEach((r, idx) => {
        if (r.kind === 'message') map.set(r.msgIndex, idx);
      });
      return map;
    }, [feedRows]);

    const virtualizer = useVirtualizer({
      count: feedRows.length,
      getScrollElement: () => scrollContainerRef.current,
      estimateSize: (index) => (feedRows[index]?.kind === 'pill' ? 40 : 62),
      overscan: 10
    });

    // Scroll to bottom when switching conversations
    useEffect(() => {
      if (!conversation || feedRows.length === 0) {
        setShowScrollLatest(false);
        return;
      }
      const raf = requestAnimationFrame(() => {
        virtualizer.scrollToIndex(feedRows.length - 1, { align: 'end' });
        setShowScrollLatest(false);
      });
      return () => cancelAnimationFrame(raf);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [conversation?.signature, dateFilterStart, dateFilterEnd]);

    useImperativeHandle(
      ref,
      () => ({
        scrollToMessageIndex(targetMsgIdx: number) {
          const rowIdx = msgIndexToRowIndex.get(targetMsgIdx);
          if (rowIdx !== undefined) {
            virtualizer.scrollToIndex(rowIdx, { align: 'center' });
          }
        },
        scrollToBottom() {
          if (feedRows.length > 0) {
            virtualizer.scrollToIndex(feedRows.length - 1, { align: 'end' });
          }
        },
        scrollToTop() {
          if (feedRows.length > 0) {
            virtualizer.scrollToIndex(0, { align: 'start' });
          }
        }
      }),
      [msgIndexToRowIndex, virtualizer, feedRows.length]
    );

    const handleScroll = () => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      setShowScrollLatest(distFromBottom > 280);
    };

    if (!conversation) {
      return (
        <div className="flex-1 flex items-center justify-center p-6 overflow-y-auto">
          <div className="max-w-[480px] w-full flex flex-col items-center text-center gap-3">
            <div className="w-16 h-16 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-color)] text-[var(--accent)] flex items-center justify-center mb-1">
              <MessageSquare className="w-8 h-8" />
            </div>
            <h3 className="text-[19px] font-bold text-[var(--text-main)]">
              Select a conversation
            </h3>
            <p className="text-[13.5px] text-[var(--text-sub)] leading-relaxed max-w-[400px]">
              {hasAnyExports
                ? 'Choose a conversation from the sidebar to read messages, or load another export folder or .zip archive.'
                : 'Load an extracted export folder or raw .zip archive to browse your Facebook and Messenger history locally.'}
            </p>
            <div className="flex flex-wrap gap-2.5 justify-center mt-2">
              <button
                type="button"
                onClick={() => onRequestLoad('facebook')}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setHoverBtn('facebook');
                }}
                onDragLeave={() => setHoverBtn(null)}
                onDrop={async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setHoverBtn(null);
                  const { extractDroppedFiles } = await import('../utils/parsers');
                  const files = await extractDroppedFiles(e.dataTransfer);
                  if (files.length) onDropOnButton('facebook', files);
                }}
                className={`px-4 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  hoverBtn === 'facebook' ? 'ring-2 ring-offset-2 ring-[var(--accent)]' : ''
                }`}
              >
                <FolderOpen className="w-4 h-4" />
                <span>Load Facebook Export</span>
              </button>

              <button
                type="button"
                onClick={() => onRequestLoad('messenger')}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setHoverBtn('messenger');
                }}
                onDragLeave={() => setHoverBtn(null)}
                onDrop={async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setHoverBtn(null);
                  const { extractDroppedFiles } = await import('../utils/parsers');
                  const files = await extractDroppedFiles(e.dataTransfer);
                  if (files.length) onDropOnButton('messenger', files);
                }}
                className={`px-4 py-2.5 rounded-lg bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] text-[var(--text-main)] border border-[var(--border-color)] text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  hoverBtn === 'messenger' ? 'ring-2 ring-offset-2 ring-[var(--accent)]' : ''
                }`}
              >
                <Package className="w-4 h-4" />
                <span>Load Messenger Export</span>
              </button>
            </div>
            <p className="text-[12px] text-[var(--text-sub)] mt-1">
              Drag and drop a folder or <code>.zip</code> anywhere on the window for automatic detection.
            </p>
          </div>
        </div>
      );
    }

    const showNameBanner = !myName.trim() && !bannerDismissed;

    return (
      <div className="relative flex-1 flex flex-col min-h-0">
        {showNameBanner && (
          <div className="px-4 py-2 bg-[var(--bg-secondary)] border-b border-[var(--border-color)] flex items-center justify-between gap-3 text-[12.5px] text-[var(--text-sub)]">
            <span className="truncate">
              No user name selected — all messages are shown with sender labels. Pick your name to align your replies.
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onFocusNameInput}
                className="px-2.5 py-1 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12px] font-semibold cursor-pointer"
              >
                Select Name
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Dismiss name prompt"
                className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-sub)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto scroll-clean py-3"
        >
          {feedRows.length === 0 ? (
            <div className="text-center text-[13px] text-[var(--text-sub)] mt-10 px-4">
              No messages found within the active date filter.
            </div>
          ) : (
            <div
              style={{
                height: `${virtualizer.getTotalSize()}px`,
                width: '100%',
                position: 'relative'
              }}
            >
              {virtualizer.getVirtualItems().map((virtualRow) => {
                const row = feedRows[virtualRow.index];
                if (!row) return null;

                return (
                  <div
                    key={row.key}
                    data-index={virtualRow.index}
                    ref={virtualizer.measureElement}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      transform: `translateY(${virtualRow.start}px)`
                    }}
                  >
                    {row.kind === 'pill' ? (
                      <div className="flex justify-center py-3">
                        <span className="text-[11.5px] font-semibold text-[var(--text-sub)] bg-[var(--bg-secondary)] border border-[var(--border-color)] px-3 py-1 rounded-full tabular-nums">
                          {row.label}
                        </span>
                      </div>
                    ) : (
                      <MessageRowCard
                        msg={row.msg}
                        msgIndex={row.msgIndex}
                        source={conversation.source}
                        isOutgoing={row.isOutgoing}
                        isGroupStart={row.isGroupStart}
                        isGroupEnd={row.isGroupEnd}
                        highlightTerm={highlightTerm}
                        isActiveSearchMatch={activeMatchMsgIndex === row.msgIndex}
                        resolveUrl={resolveUrl}
                        onOpenLightbox={onOpenLightbox}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Floating Scroll to Latest Pill */}
        {showScrollLatest && (
          <button
            type="button"
            onClick={() =>
              virtualizer.scrollToIndex(feedRows.length - 1, { align: 'end' })
            }
            className="animate-surface-enter absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] text-[var(--text-main)] border border-[var(--border-color)] shadow-lg text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer z-20"
          >
            <span>Scroll to Latest</span>
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }
);
