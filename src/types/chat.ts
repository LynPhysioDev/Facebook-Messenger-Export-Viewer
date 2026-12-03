export type ExportSource = 'facebook' | 'messenger';
export type SidebarTab = ExportSource | 'favorites';
export type DetectionFormat = ExportSource | 'ambiguous';
export type ThemeMode = 'dark' | 'light';
export type FontSizeMode = 'small' | 'medium' | 'large';
export type SidebarFilterPill = 'all' | 'people' | 'messages' | 'groups';
export type MediaGalleryFilter = 'all' | 'images' | 'videos' | 'audio' | 'files' | 'links';

export interface ArchiveFileEntry {
  name: string;
  relPath: string;
  diskPath?: string;
  blob?: Blob;
  text?: () => Promise<string>;
}

export interface ChatReaction {
  reaction: string;
  actor: string;
}

export interface MediaRef {
  uri: string;
}

export interface ChatMessage {
  sender_name: string;
  timestamp_ms: number;
  content: string;
  share?: {
    link?: string;
    share_text?: string;
  } | null;
  sticker?: MediaRef | null;
  photos: MediaRef[];
  videos: MediaRef[];
  audio_files: MediaRef[];
  files: MediaRef[];
  gifs: MediaRef[];
  reactions: ChatReaction[];
  links: string[];
}

export interface Conversation {
  id: string;
  signature: string;
  source: ExportSource;
  title: string;
  participants: string[];
  messages: ChatMessage[];
  folderPath: string;
}

export interface MediaCandidate {
  path: string;
  file: ArchiveFileEntry;
}

export type MediaIndexMap = Map<string, MediaCandidate[]>;

export interface DetectedNameStat {
  name: string;
  threads: number;
  messages: number;
}

export interface ImportProgressState {
  active: boolean;
  label: string;
  percent: number | null;
}

export interface ClassificationReport {
  format: DetectionFormat;
  reason: string;
  fbScore: number;
  msgScore: number;
}

export interface LightboxState {
  url: string;
  isVideo: boolean;
  msgIndex: number | null;
  file: ArchiveFileEntry | null;
}
