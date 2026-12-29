import { getInitials } from './encoding';
import { buildMediaIndex, resolveMediaEntry } from './parsers';

function check(name: string, actual: unknown, expected: unknown) {
  if (actual !== expected) throw new Error(`${name}: expected ${expected}, got ${actual}`);
}

const file = (relPath: string) => ({ name: relPath.split('/').pop()!, relPath });
const facebook = buildMediaIndex([
  file('inbox/bob_2/photos/1.jpg'),
  file('inbox/jane_1/photos/1.jpg'),
  file('inbox/jane_1/files/résumé.pdf'.normalize('NFD'))
]);
const find = (uri: string) =>
  resolveMediaEntry(uri, 'facebook', { facebook, messenger: new Map() })?.relPath.normalize('NFC');

const root = 'your_facebook_activity/messages/inbox/jane_1';
check('same photo name in two chats', find(`${root}/photos/1.jpg`), 'inbox/jane_1/photos/1.jpg');
check('garbled accent in uri', find(`${root}/files/rÃ©sumÃ©.pdf`), 'inbox/jane_1/files/résumé.pdf');
check('missing file', find(`${root}/photos/2.jpg`), undefined);
check('emoji initials', getInitials('🎉 Party'), '🎉P');
console.log('ok');
