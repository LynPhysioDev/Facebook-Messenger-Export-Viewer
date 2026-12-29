const utf8FatalDecoder = new TextDecoder('utf-8', { fatal: true });
const URL_REGEX = /https?:\/\/[^\s<>"')\]}]+/gi;

/**
 * Decodes Meta/Facebook's Latin-1 double-encoded UTF-8 strings
 * (e.g., "â€™" -> "'", emojis, accents, Tagalog) while leaving
 * valid native Unicode strings untouched.
 */
export function fixFbEncoding(str: unknown): string {
  if (typeof str !== 'string' || !str) return '';
  let hasHighAscii = false;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code > 255) return str;
    if (code >= 0x80) hasHighAscii = true;
  }
  if (!hasHighAscii) return str;

  try {
    const bytes = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) {
      bytes[i] = str.charCodeAt(i);
    }
    return utf8FatalDecoder.decode(bytes);
  } catch {
    return str;
  }
}

export function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function extractLinksFromTextAndShare(
  content: string,
  share?: { link?: string; share_text?: string } | null
): string[] {
  const found = new Set<string>();
  if (content) {
    const matches = content.match(URL_REGEX);
    if (matches) {
      for (const raw of matches) {
        found.add(raw.replace(/[.,;!?]+$/, ''));
      }
    }
  }
  if (share && typeof share.link === 'string' && /^https?:\/\//i.test(share.link)) {
    found.add(share.link);
  }
  return [...found];
}

export interface TextToken {
  type: 'text' | 'link';
  value: string;
}

export function tokenizeMessageLinks(text: string): TextToken[] {
  const tokens: TextToken[] = [];
  let lastIdx = 0;
  URL_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = URL_REGEX.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push({ type: 'text', value: text.slice(lastIdx, match.index) });
    }
    const rawUrl = match[0];
    const cleanUrl = rawUrl.replace(/[.,;!?]+$/, '');
    const trailing = rawUrl.slice(cleanUrl.length);
    tokens.push({ type: 'link', value: cleanUrl });
    if (trailing) tokens.push({ type: 'text', value: trailing });
    lastIdx = match.index + rawUrl.length;
  }
  if (lastIdx < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIdx) });
  }
  return tokens;
}

export function formatTime(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit'
  });
}

export function formatShortDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

export function formatDateTimePill(ms: number): string {
  const d = new Date(ms);
  const datePart = d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
  const timePart = d.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit'
  });
  return `${datePart} • ${timePart}`;
}

export function formatAudioDuration(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function toInputDateValue(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isSameDay(ms1: number, ms2: number): boolean {
  const d1 = new Date(ms1);
  const d2 = new Date(ms2);
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

export function stringToAvatarColor(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return `hsl(${Math.abs(hash) % 360}, 55%, 42%)`;
}

export function getInitials(name: string): string {
  const clean = (name || '').trim();
  if (!clean || clean === '?') return '?';
  // Spread by code point so an emoji is not cut in half
  const parts = clean.split(/\s+/).map((word) => [...word][0]);
  return ((parts[0] || '') + (parts[1] || '')).toUpperCase() || '?';
}
