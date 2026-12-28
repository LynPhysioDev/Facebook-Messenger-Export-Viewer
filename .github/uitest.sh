#!/bin/bash
# Temporary: drives the installed app on the runner. Removed before merge.
set -x
S=$RUNNER_TEMP/shots; mkdir -p "$S"; n=0
shot(){ n=$((n+1)); screencapture -x "$S/$(printf %02d $n)-$1.png"; }
P=Facebook-Messenger-Export-Viewer
swiftc -O .github/find.swift -o /tmp/find
ax(){ screencapture -x /tmp/f.png; /tmp/find /tmp/f.png "$1"; }
click(){ c=$(ax "$1"); echo "AX $1 => $c"; [ "$c" = NOTFOUND ] || cliclick "c:$c"; sleep 2; }

brew install cliclick >/dev/null
F=$HOME/fixture; I=$F/your_facebook_activity/messages/inbox/janedoe_1; mkdir -p "$I/photos" "$I/files"
sips -s format jpeg /System/Library/CoreServices/DefaultDesktop.heic --resampleWidth 400 --out "$I/photos/p.jpg" || cp src-tauri/icons/128x128.png "$I/photos/p.jpg"
echo "attached" > "$I/files/note.txt"
cat > "$I/message_1.json" <<'J'
{"participants":[{"name":"Jane Doe"},{"name":"Test User"}],"messages":[
{"sender_name":"Test User","timestamp_ms":1700000300000,"files":[{"uri":"your_facebook_activity/messages/inbox/janedoe_1/files/note.txt"}]},
{"sender_name":"Jane Doe","timestamp_ms":1700000200000,"photos":[{"uri":"your_facebook_activity/messages/inbox/janedoe_1/photos/p.jpg","creation_timestamp":1700000200}]},
{"sender_name":"Test User","timestamp_ms":1700000100000,"content":"Hello from the Mac test"}],
"title":"Jane Doe","thread_path":"inbox/janedoe_1"}
J
mkdir -p "$HOME/dropme"; (cd "$F" && zip -qr "$HOME/dropme/export.zip" .)

hdiutil attach *.dmg -mountpoint /tmp/dmg -nobrowse; cp -R /tmp/dmg/*.app /Applications/

# 2. folder picker
open /Applications/$P.app; sleep 8; shot relaunched
cliclick c:840,591; sleep 2; shot chooser
cliclick c:960,573; sleep 2; sleep 2; shot picker
osascript -e 'tell application "System Events"
keystroke "g" using {command down, shift down}
delay 2
keystroke "'"$F"'"
delay 1
key code 36
delay 2
key code 36
end tell'; sleep 6; shot imported
cliclick c:421,339; sleep 2; shot chat
cliclick c:1528,115; sleep 5; shot exported
open /Applications/$P.app; sleep 2; cliclick c:1545,521; sleep 4; shot attachment
ls -la ~/Downloads; cat ~/Downloads/*chat_log.txt
set +x
for f in "$S"/*.png; do sips -Z 900 -s format jpeg -s formatOptions 45 "$f" --out /tmp/o.jpg >/dev/null; echo "IMG $(basename "$f" .png) $(base64 -i /tmp/o.jpg | tr -d '\n')"; done
exit 0
