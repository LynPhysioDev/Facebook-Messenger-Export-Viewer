import React, { useState } from 'react';
import {
  FolderOpen,
  MapPin,
  Package,
  ShieldCheck,
  Trash2,
  X
} from 'lucide-react';
import type {
  ExportSource,
  FontSizeMode,
  LightboxState,
  ThemeMode
} from '../types/chat';

/* 1. Welcome & Step-by-Step Export Guide Modal */
interface WelcomeModalProps {
  open: boolean;
  onClose: (dontShowAgain: boolean) => void;
  onRequestLoad: (source: ExportSource) => void;
}

export function WelcomeModal({ open, onClose, onRequestLoad }: WelcomeModalProps) {
  const [screen, setScreen] = useState<1 | 2 | 3>(1);
  const [guideTab, setGuideTab] = useState<ExportSource>('facebook');
  const [dontShowAgain, setDontShowAgain] = useState(false);

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
      <div className="animate-surface-enter w-[520px] max-w-full bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl p-6 relative shadow-2xl">
        <button
          type="button"
          onClick={() => onClose(dontShowAgain)}
          aria-label="Close welcome modal"
          className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-[var(--text-sub)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {screen === 1 && (
          <div className="flex flex-col gap-3.5">
            <h2 className="text-[19px] font-bold text-center text-[var(--text-main)] px-5 leading-snug">
              Welcome to Facebook-Messenger-Export-Viewer
            </h2>
            <p className="text-[13.5px] text-[var(--text-sub)] text-center leading-relaxed">
              Browse, search, and explore your Facebook Account and Messenger E2EE chat exports through a fast, modern desktop interface.
            </p>

            <div className="rounded-xl bg-[var(--bg-hover)] border border-[var(--border-color)] p-3.5">
              <div className="flex items-center gap-2 text-[13px] font-bold text-[#4caf50] mb-1.5">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>100% Local &amp; Private</span>
              </div>
              <p className="text-[12.5px] text-[var(--text-sub)] leading-relaxed">
                Your chat logs, photos, and JSON files are processed 100% locally on your Windows PC. No personal messages or data are ever uploaded, stored, or sent to external servers.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onRequestLoad('facebook')}
                className="px-3 py-2.5 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--border-color)] border border-[var(--border-color)] text-[var(--text-main)] text-[12.5px] font-medium flex items-center gap-2 cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 shrink-0" />
                <span className="truncate">Load Facebook Export</span>
              </button>
              <button
                type="button"
                onClick={() => onRequestLoad('messenger')}
                className="px-3 py-2.5 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--border-color)] border border-[var(--border-color)] text-[var(--text-main)] text-[12.5px] font-medium flex items-center gap-2 cursor-pointer"
              >
                <Package className="w-4 h-4 shrink-0" />
                <span className="truncate">Load Messenger Export</span>
              </button>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setScreen(2)}
                className="px-4 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-semibold cursor-pointer"
              >
                View Export Guide →
              </button>
            </div>
          </div>
        )}

        {screen === 2 && (
          <div className="flex flex-col gap-3.5">
            <h3 className="text-[16px] font-bold text-[var(--text-main)]">
              Step-by-Step Export Instructions
            </h3>

            <div className="flex gap-1.5 pb-2 border-b border-[var(--border-color)]">
              <button
                type="button"
                onClick={() => setGuideTab('facebook')}
                className={`flex-1 py-2 px-2 rounded-md text-[12px] font-semibold cursor-pointer ${
                  guideTab === 'facebook'
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--bg-hover)] text-[var(--text-sub)]'
                }`}
              >
                Facebook Account Export
              </button>
              <button
                type="button"
                onClick={() => setGuideTab('messenger')}
                className={`flex-1 py-2 px-2 rounded-md text-[12px] font-semibold cursor-pointer ${
                  guideTab === 'messenger'
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--bg-hover)] text-[var(--text-sub)]'
                }`}
              >
                Messenger Encrypted Chats
              </button>
            </div>

            {guideTab === 'facebook' ? (
              <div className="flex flex-col gap-2.5 text-[12.5px] text-[var(--text-main)] leading-relaxed">
                <ol className="list-decimal pl-5 space-y-1.5">
                  <li>
                    Go to <strong>Settings &amp; Privacy</strong> → <strong>Settings</strong> →{' '}
                    <strong>Accounts Centre</strong>.
                  </li>
                  <li>
                    Select <strong>Your Information and Permissions</strong> →{' '}
                    <strong>Export Your Information</strong>.
                  </li>
                  <li>
                    Click <strong>Create Export</strong>, select your profile, and choose{' '}
                    <strong>Export to Device</strong>.
                  </li>
                  <li>
                    Set format to <strong>JSON</strong>, pick your date range, and click{' '}
                    <strong>Start Export</strong>.
                  </li>
                  <li>
                    Drop the downloaded <code>.zip</code> directly into the viewer or extract it and pick{' '}
                    <code>your_facebook_activity/messages</code>.
                  </li>
                </ol>
                <div className="rounded-lg bg-[var(--bg-hover)] border border-[var(--border-color)] px-3 py-2 text-[12px]">
                  <strong>Quick Link:</strong>{' '}
                  <a
                    href="https://accountscenter.facebook.com/info_and_permissions/dyi"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[var(--accent)] underline"
                  >
                    Meta Accounts Centre
                  </a>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2 text-[12.5px] text-[var(--text-main)] leading-relaxed">
                <p className="text-[11.5px] text-[var(--text-sub)] italic">
                  Messenger Secure Storage / End-to-End Encryption export guide:
                </p>
                <ol className="list-decimal pl-5 space-y-1.5">
                  <li>
                    Open{' '}
                    <a
                      href="https://www.messenger.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--accent)] underline"
                    >
                      Messenger.com
                    </a>{' '}
                    and click your profile picture.
                  </li>
                  <li>
                    Open <strong>Privacy &amp; Safety</strong> →{' '}
                    <strong>End-to-End Encrypted Chats</strong>.
                  </li>
                  <li>
                    Select <strong>Secure Storage</strong> →{' '}
                    <strong>Download Secure Storage Data</strong>.
                  </li>
                  <li>
                    Click <strong>Download File</strong> and confirm your password when prompted.
                  </li>
                  <li>
                    Drop the <code>.zip</code> or extracted folder anywhere onto the viewer window.
                  </li>
                </ol>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setScreen(1)}
                className="px-3.5 py-1.5 rounded-full bg-[var(--bg-hover)] hover:bg-[var(--border-color)] border border-[var(--border-color)] text-[12px] font-semibold cursor-pointer"
              >
                ← Back
              </button>
              <button
                type="button"
                onClick={() => setScreen(3)}
                className="px-4 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-semibold cursor-pointer"
              >
                Next Step →
              </button>
            </div>
          </div>
        )}

        {screen === 3 && (
          <div className="flex flex-col gap-3.5">
            <h2 className="text-[19px] font-bold text-center text-[var(--text-main)]">
              Ready to Launch
            </h2>
            <div className="rounded-xl bg-[var(--bg-hover)] border border-dashed border-[var(--border-color)] p-5 text-center flex flex-col items-center gap-2">
              <FolderOpen className="w-8 h-8 text-[var(--accent)]" />
              <div className="text-[15px] font-bold">Automatic Format Detection</div>
              <p className="text-[12.5px] text-[var(--text-sub)] leading-relaxed">
                Drag and drop any folder or <code>.zip</code> archive anywhere onto the window—or use the explicit import buttons below.
              </p>
              <div className="grid grid-cols-2 gap-2 w-full mt-2">
                <button
                  type="button"
                  onClick={() => onRequestLoad('facebook')}
                  className="px-3 py-2 rounded-lg bg-[var(--bg-secondary)] hover:bg-[var(--border-color)] border border-[var(--border-color)] text-[12.5px] font-medium cursor-pointer"
                >
                  Load Facebook Export
                </button>
                <button
                  type="button"
                  onClick={() => onRequestLoad('messenger')}
                  className="px-3 py-2 rounded-lg bg-[var(--bg-secondary)] hover:bg-[var(--border-color)] border border-[var(--border-color)] text-[12.5px] font-medium cursor-pointer"
                >
                  Load Messenger Export
                </button>
              </div>
            </div>

            <label className="flex items-center justify-center gap-2 text-[12px] text-[var(--text-sub)] cursor-pointer">
              <input
                type="checkbox"
                checked={dontShowAgain}
                onChange={(e) => setDontShowAgain(e.target.checked)}
                className="w-4 h-4 cursor-pointer"
              />
              <span>Don&apos;t show this guide on launch</span>
            </label>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setScreen(2)}
                className="px-3.5 py-1.5 rounded-full bg-[var(--bg-hover)] hover:bg-[var(--border-color)] border border-[var(--border-color)] text-[12px] font-semibold cursor-pointer"
              >
                ← Back
              </button>
              <button
                type="button"
                onClick={() => onClose(dontShowAgain)}
                className="px-5 py-2 rounded-full bg-[#2e7d32] hover:bg-[#256628] text-white text-[13px] font-semibold cursor-pointer"
              >
                Get Started
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* 2. Viewer Settings Modal with Separate Dataset Controls */
interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  fbCount: number;
  msgCount: number;
  onRequestLoad: (source: ExportSource) => void;
  onClearSource: (source: ExportSource) => void;
  onClearAll: () => void;
  theme: ThemeMode;
  fontSize: FontSizeMode;
  onApplyAppearance: (theme: ThemeMode, font: FontSizeMode) => void;
}

export function SettingsModal({
  open,
  onClose,
  fbCount,
  msgCount,
  onRequestLoad,
  onClearSource,
  onClearAll,
  theme,
  fontSize,
  onApplyAppearance
}: SettingsModalProps) {
  const [draftTheme, setDraftTheme] = useState<ThemeMode>(theme);
  const [draftFont, setDraftFont] = useState<FontSizeMode>(fontSize);

  React.useEffect(() => {
    if (open) {
      setDraftTheme(theme);
      setDraftFont(fontSize);
    }
  }, [open, theme, fontSize]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
      <div className="animate-surface-enter w-[440px] max-w-full bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-2xl flex flex-col">
        <div className="px-4 py-3.5 border-b border-[var(--border-color)] flex items-center justify-between">
          <h3 className="text-[16px] font-bold text-[var(--text-main)]">Viewer Settings</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-main)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-3 max-h-[75vh] overflow-y-auto scroll-clean">
          <div className="text-[11px] font-bold text-[var(--text-sub)] uppercase tracking-wider">
            Data Import &amp; Independent Storage
          </div>

          {/* Facebook Dataset Row */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onRequestLoad('facebook')}
                className={`flex-1 px-3 py-2.5 rounded-lg border text-[13px] font-medium flex items-center gap-2 cursor-pointer transition-colors ${
                  fbCount > 0
                    ? 'bg-[#2e7d32] border-[#2e7d32] text-white'
                    : 'bg-[var(--bg-hover)] hover:bg-[var(--border-color)] border-[var(--border-color)] text-[var(--text-main)]'
                }`}
              >
                <FolderOpen className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {fbCount > 0
                    ? `Facebook Loaded (${fbCount} chats)`
                    : 'Load Facebook Export'}
                </span>
              </button>
              {fbCount > 0 && (
                <button
                  type="button"
                  onClick={() => onClearSource('facebook')}
                  title="Clear Facebook Data"
                  aria-label="Clear Facebook Data"
                  className="px-2.5 py-2.5 rounded-lg border border-[var(--danger)]/35 bg-[var(--danger-bg)] hover:bg-[var(--danger)]/25 text-[var(--danger)] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Messenger Dataset Row */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onRequestLoad('messenger')}
                className={`flex-1 px-3 py-2.5 rounded-lg border text-[13px] font-medium flex items-center gap-2 cursor-pointer transition-colors ${
                  msgCount > 0
                    ? 'bg-[#2e7d32] border-[#2e7d32] text-white'
                    : 'bg-[var(--bg-hover)] hover:bg-[var(--border-color)] border-[var(--border-color)] text-[var(--text-main)]'
                }`}
              >
                <Package className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {msgCount > 0
                    ? `Messenger Loaded (${msgCount} chats)`
                    : 'Load Messenger Export'}
                </span>
              </button>
              {msgCount > 0 && (
                <button
                  type="button"
                  onClick={() => onClearSource('messenger')}
                  title="Clear Messenger Data"
                  aria-label="Clear Messenger Data"
                  className="px-2.5 py-2.5 rounded-lg border border-[var(--danger)]/35 bg-[var(--danger-bg)] hover:bg-[var(--danger)]/25 text-[var(--danger)] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="text-[12px] text-[var(--text-sub)] tabular-nums">
            {fbCount === 0 && msgCount === 0
              ? 'No archive currently saved.'
              : `Saved locally: Facebook (${fbCount}) · Messenger (${msgCount})`}
          </div>

          <button
            type="button"
            onClick={onClearAll}
            className="w-full px-3 py-2.5 rounded-lg border border-[var(--danger)]/35 bg-[var(--danger-bg)] hover:bg-[var(--danger)]/25 text-[var(--danger)] text-[13px] font-medium flex items-center gap-2 cursor-pointer"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>Clear All Loaded Data</span>
          </button>

          <div className="text-[11px] font-bold text-[var(--text-sub)] uppercase tracking-wider mt-2">
            Appearance &amp; Typography
          </div>

          <div className="flex items-center justify-between">
            <label htmlFor="setting-theme" className="text-[14px] font-medium">
              Theme
            </label>
            <select
              id="setting-theme"
              value={draftTheme}
              onChange={(e) => setDraftTheme(e.target.value as ThemeMode)}
              className="px-2.5 py-1.5 rounded-md border border-[var(--border-color)] bg-[var(--bg-hover)] text-[var(--text-main)] text-[13px]"
            >
              <option value="dark">Dark Mode</option>
              <option value="light">Light Mode</option>
            </select>
          </div>

          <div className="flex items-center justify-between">
            <label htmlFor="setting-font" className="text-[14px] font-medium">
              Message Font Size
            </label>
            <select
              id="setting-font"
              value={draftFont}
              onChange={(e) => setDraftFont(e.target.value as FontSizeMode)}
              className="px-2.5 py-1.5 rounded-md border border-[var(--border-color)] bg-[var(--bg-hover)] text-[var(--text-main)] text-[13px]"
            >
              <option value="small">Small (12.5px)</option>
              <option value="medium">Medium (14px)</option>
              <option value="large">Large (16px)</option>
            </select>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--border-color)] flex justify-end gap-2">
          <button
            type="button"
            onClick={() => onApplyAppearance('dark', 'medium')}
            className="px-4 py-2 rounded-md border border-[var(--border-color)] bg-[var(--bg-hover)] hover:bg-[var(--border-color)] text-[13px] font-semibold cursor-pointer"
          >
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={() => {
              onApplyAppearance(draftTheme, draftFont);
              onClose();
            }}
            className="px-4 py-2 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-semibold cursor-pointer"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}

/* 3. Folder vs .zip Format Chooser Modal */
interface ImportFormatChooserModalProps {
  targetSource: ExportSource | null;
  onClose: () => void;
  onChooseMode: (mode: 'zip' | 'folder') => void;
}

export function ImportFormatChooserModal({
  targetSource,
  onClose,
  onChooseMode
}: ImportFormatChooserModalProps) {
  if (!targetSource) return null;

  return (
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
      <div className="animate-surface-enter w-[380px] max-w-full bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-2xl">
        <div className="px-4 py-3.5 border-b border-[var(--border-color)] flex items-center justify-between">
          <h3 className="text-[15.5px] font-bold">
            {targetSource === 'facebook'
              ? 'Load Facebook Export'
              : 'Load Messenger Export'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close format picker"
            className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 flex flex-col gap-3">
          <p className="text-[13px] text-[var(--text-sub)] leading-relaxed">
            Choose an extracted export folder or select a downloaded <code>.zip</code> archive directly.
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onChooseMode('zip')}
              className="px-3.5 py-2.5 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--border-color)] border border-[var(--border-color)] text-[13px] font-medium flex items-center gap-2 cursor-pointer"
            >
              <Package className="w-4 h-4" />
              <span>Select .zip Archive</span>
            </button>
            <button
              type="button"
              onClick={() => onChooseMode('folder')}
              className="px-3.5 py-2.5 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--border-color)] border border-[var(--border-color)] text-[13px] font-medium flex items-center gap-2 cursor-pointer"
            >
              <FolderOpen className="w-4 h-4" />
              <span>Select Extracted Folder</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* 4. Ambiguous Archive Fallback Classification Modal */
interface AmbiguousFormatModalProps {
  open: boolean;
  onClose: () => void;
  onSelectFormat: (format: ExportSource) => void;
}

export function AmbiguousFormatModal({
  open,
  onClose,
  onSelectFormat
}: AmbiguousFormatModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
      <div className="animate-surface-enter w-[410px] max-w-full bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-2xl flex flex-col">
        <div className="px-4 py-3.5 border-b border-[var(--border-color)] flex items-center justify-between">
          <h3 className="text-[15.5px] font-bold text-[var(--text-main)]">
            Choose Export Format
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cancel archive import"
            className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 flex flex-col gap-3">
          <p className="text-[13px] text-[var(--text-sub)] leading-relaxed">
            We couldn&apos;t automatically determine the export format. How would you like to import this data?
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onSelectFormat('facebook')}
              className="px-3.5 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-semibold flex items-center gap-2 cursor-pointer"
            >
              <FolderOpen className="w-4 h-4" />
              <span>Import as Facebook Export</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectFormat('messenger')}
              className="px-3.5 py-2.5 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--border-color)] border border-[var(--border-color)] text-[var(--text-main)] text-[13px] font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Package className="w-4 h-4" />
              <span>Import as Messenger Export</span>
            </button>
          </div>
        </div>
        <div className="px-5 py-3 border-t border-[var(--border-color)] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-md border border-[var(--border-color)] bg-[var(--bg-hover)] hover:bg-[var(--border-color)] text-[13px] font-semibold cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

/* 5. Lightbox Preview Modal */
interface LightboxModalProps {
  lightbox: LightboxState | null;
  onClose: () => void;
  onJumpToMessage: (msgIndex: number) => void;
  onRevealFile: () => void;
}

export function LightboxModal({
  lightbox,
  onClose,
  onJumpToMessage,
  onRevealFile
}: LightboxModalProps) {
  if (!lightbox) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 bg-black/90 flex items-center justify-center z-50 p-4"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close lightbox"
        className="absolute top-5 right-6 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
      >
        <X className="w-5 h-5" />
      </button>

      <div className="max-w-[90vw] max-h-[84vh] flex items-center justify-center">
        {lightbox.isVideo ? (
          <video
            src={lightbox.url}
            controls
            autoPlay
            className="max-w-[90vw] max-h-[84vh] rounded-lg"
          />
        ) : (
          <img
            src={lightbox.url}
            alt="Media preview"
            className="max-w-[90vw] max-h-[84vh] rounded-lg object-contain"
          />
        )}
      </div>

      <div className="absolute bottom-6 flex items-center gap-2.5">
        {lightbox.msgIndex !== null && (
          <button
            type="button"
            onClick={() => {
              const idx = lightbox.msgIndex!;
              onClose();
              onJumpToMessage(idx);
            }}
            className="px-4 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-lg"
          >
            <MapPin className="w-4 h-4" />
            <span>Jump to message</span>
          </button>
        )}
        {lightbox.file && (
          <button
            type="button"
            onClick={onRevealFile}
            className="px-4 py-2 rounded-full bg-[var(--bg-hover)] hover:bg-[var(--border-color)] border border-[var(--border-color)] text-[var(--text-main)] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-lg"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Open File Location</span>
          </button>
        )}
      </div>
    </div>
  );
}
