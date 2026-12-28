#!/bin/bash
# Temporary: drives the installed app on the runner. Removed before merge.
set -x
S=$RUNNER_TEMP/shots; mkdir -p "$S"; n=0
shot(){ n=$((n+1)); screencapture -x "$S/$(printf %02d $n)-$1.png"; }
P=Facebook-Messenger-Export-Viewer
ax(){ osascript - "$1" <<'A'
on run argv
  set want to item 1 of argv
  tell application "System Events"
    set p to first process whose bundle identifier is "com.fbmessenger.exportviewer"
    set frontmost of p to true
    repeat with e in (entire contents of window 1 of p)
      try
        set t to ""
        try
          set t to t & (name of e as text)
        end try
        try
          set t to t & "|" & (description of e as text)
        end try
        try
          set t to t & "|" & (value of e as text)
        end try
        if t contains want then
          set {x, y} to position of e
          set {w, h} to size of e
          return ((x + w div 2) as text) & "," & ((y + h div 2) as text)
        end if
      end try
    end repeat
  end tell
  return "NOTFOUND"
end run
A
}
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
open /Applications/$P.app; sleep 10; shot start

# 1. drag a zip from Finder
open "$HOME/dropme"; sleep 3
osascript -e 'tell application "Finder" to set bounds of front window to {0, 40, 420, 400}' -e 'tell application "Finder" to set current view of front window to icon view'
osascript -e "tell application \"System Events\" to tell process \"$P\"
set position of window 1 to {430, 40}
end tell"
osascript -e 'tell application "Finder" to activate'; sleep 2; shot finder
D=$(osascript -e 'tell application "System Events" to tell process "Finder"
repeat with e in (entire contents of window 1)
try
if (name of e as text) contains "export" or (value of e as text) contains "export.zip" then
set {x,y} to position of e
set {w,h} to size of e
return ((x + w div 2) as text) & "," & ((y + h div 2) as text)
end if
end try
end repeat
end tell'); echo "zip icon at $D"
cliclick -e 200 -w 150 "dd:$D" "dm:300,300" "dm:500,400" "dm:700,450" "dm:720,460"; shot dragging; cliclick "du:720,460"; sleep 6; shot dropped

# 2. folder picker
osascript -e 'quit app id "com.fbmessenger.exportviewer"'; sleep 2
open /Applications/$P.app; sleep 8; shot relaunched
click "Load Facebook Export"; shot chooser
click "Select Extracted Folder"; sleep 2; shot picker
osascript -e 'tell application "System Events"
keystroke "g" using {command down, shift down}
delay 2
keystroke "'"$F"'"
delay 1
key code 36
delay 2
key code 36
end tell'; sleep 6; shot imported
click "Jane Doe"; shot chat
click "Export Chat Log"; sleep 4; shot exported
click "note.txt"; sleep 4; shot attachment
ls -la ~/Downloads; cat ~/Downloads/*chat_log.txt
set +x
for f in "$S"/*.png; do sips -Z 900 -s format jpeg -s formatOptions 45 "$f" --out /tmp/o.jpg >/dev/null; echo "IMG $(basename "$f" .png) $(base64 -i /tmp/o.jpg | tr -d '\n')"; done
exit 0
