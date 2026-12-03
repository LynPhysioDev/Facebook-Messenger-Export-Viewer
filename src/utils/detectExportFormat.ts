import type { ArchiveFileEntry, ClassificationReport } from '../types/chat';

export async function readEntryText(file: ArchiveFileEntry): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  if (file.blob) {
    return file.blob.text();
  }
  return '';
}

function yieldFrame(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Dedicated pre-parse classification engine (`detectExportFormat`).
 * Inspects directory structure and samples JSON schemas to route exports cleanly
 * to Facebook Account vs Messenger E2EE / Secure Storage tabs.
 */
export async function detectExportFormat(
  files: ArchiveFileEntry[]
): Promise<ClassificationReport> {
  const jsonEntries = files.filter((f) => f.name.toLowerCase().endsWith('.json'));
  if (jsonEntries.length === 0) {
    return {
      format: 'ambiguous',
      reason: 'No JSON conversation files were found.',
      fbScore: 0,
      msgScore: 0
    };
  }

  let fbScore = 0;
  let msgScore = 0;
  let hasFbHierarchy = false;

  for (const f of jsonEntries) {
    const rel = (f.relPath || f.name).replace(/\\/g, '/').toLowerCase();
    if (
      rel.includes('your_facebook_activity/messages') ||
      rel.includes('messages/inbox') ||
      rel.includes('messages/e2ee_cutover') ||
      rel.includes('messages/archived_threads') ||
      rel.includes('messages/filtered_threads')
    ) {
      fbScore += 4;
      hasFbHierarchy = true;
    }

    if (
      rel.includes('secure_storage') ||
      rel.includes('encrypted_chats') ||
      rel.includes('messenger_e2ee')
    ) {
      msgScore += 4;
    }

    if (/^message_\d+\.json$/i.test(f.name)) {
      fbScore += 2;
    }
  }

  const sampleFiles = jsonEntries.slice(0, 15);
  for (let i = 0; i < sampleFiles.length; i++) {
    if (i > 0 && i % 5 === 0) {
      await yieldFrame();
    }
    try {
      const text = await readEntryText(sampleFiles[i]);
      if (!text) continue;
      const data = JSON.parse(text) as Record<string, unknown>;
      const rawMessages = Array.isArray(data.messages)
        ? data.messages
        : Array.isArray(data)
          ? data
          : [];
      if (rawMessages.length === 0) continue;

      const sampleMsg = (rawMessages[0] || {}) as Record<string, unknown>;
      const hasMetaParticipantObjects =
        Array.isArray(data.participants) &&
        data.participants.some((p) => Boolean(p && typeof p === 'object' && 'name' in p));

      const isFbJson =
        (typeof data.thread_path === 'string' && data.thread_path.length > 0) ||
        (hasMetaParticipantObjects &&
          'sender_name' in sampleMsg &&
          'timestamp_ms' in sampleMsg);

      const isMessengerJson =
        !isFbJson &&
        (typeof data.threadName === 'string' ||
          'senderName' in sampleMsg ||
          ('text' in sampleMsg && 'timestamp' in sampleMsg) ||
          Array.isArray(sampleMsg.media));

      if (isFbJson) fbScore += 4;
      if (isMessengerJson && !hasFbHierarchy) msgScore += 4;
    } catch {
      // Ignore malformed JSON during pre-parse classification
    }
  }

  if (fbScore > 0 && msgScore === 0) {
    return {
      format: 'facebook',
      reason: 'Detected Meta Facebook export path and message schema.',
      fbScore,
      msgScore
    };
  }
  if (msgScore > 0 && fbScore === 0) {
    return {
      format: 'messenger',
      reason: 'Detected Messenger E2EE / Secure Storage export schema.',
      fbScore,
      msgScore
    };
  }
  if (fbScore >= msgScore * 2 && fbScore >= 4) {
    return {
      format: 'facebook',
      reason: 'Strong match for Facebook Account JSON structure.',
      fbScore,
      msgScore
    };
  }
  if (msgScore >= fbScore * 2 && msgScore >= 4) {
    return {
      format: 'messenger',
      reason: 'Strong match for Messenger E2EE export structure.',
      fbScore,
      msgScore
    };
  }

  return {
    format: 'ambiguous',
    reason: 'Archive structure does not uniquely match Facebook or Messenger.',
    fbScore,
    msgScore
  };
}
