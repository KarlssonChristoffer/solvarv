#!/usr/bin/env bash
# Builds the face for one watch, runs it in the simulator and takes a picture of the window.
#
#   shot.sh <device id> <out.png>
#
# The scene (time, weather, always-on) is whatever garmin/source/Debug.mc says. The picture is the
# simulator's whole window, with the memory the face uses in its status bar; crop it to the screen if
# a comparison needs that, and improve this script if it helps.
set -euo pipefail
. ~/.ciqrc
dev=$1
out=$2
# GARMIN: another copy of the garmin folder to build, as compare.sh uses.
cd "${GARMIN:-$HOME/solvarv/garmin}"

monkeyc -f monkey.jungle -d "$dev" -o "/tmp/shot-$dev.prg" -y "$CIQ_KEY" -w >"/tmp/shot-$dev.build.log" 2>&1 || {
  cat "/tmp/shot-$dev.build.log"
  exit 1
}

# A fresh simulator for every picture. A running one clears its window only for a moment when it
# swaps faces, often too short to catch, and then there is no telling the new face from the old one.
# A fresh one starts with an empty window, and that is reliable. It costs about 25 s a picture.
# (Patterns with [] so that pkill cannot match its own command line.)
pkill -x simulator 2>/dev/null || true
pkill -f "[M]onkeyDoDeux" 2>/dev/null || true
for _ in $(seq 20); do
  pgrep -x simulator >/dev/null || break
  sleep 0.5
done
nohup "$CIQ_SDK/bin/simulator" >/tmp/simulator.log 2>&1 &
# monkeydo reaches the simulator on port 1234, which it opens a while after its window shows. When
# the last simulator has only just closed, 1234 can still be taken and it opens the next one up, which
# monkeydo also tries. So wait for any port from 1234 up that the simulator listens on.
for _ in $(seq 60); do
  # Not grep -q: it stops reading early, ss then fails, and with pipefail so does the test.
  if ss -ltnp 2>/dev/null | grep '"simulator"' | grep -E ':123[4-9] ' >/dev/null; then break; fi
  sleep 1
done
sleep 2

snap() {
  local win
  win=$(xdotool search --name "CIQ Simulator" 2>/dev/null | tail -1 || true)
  import -window "${win:-root}" "$1"
}
# How much the middle of the window varies: nothing at all while it is empty, a lot with a watch on it.
busy() { convert "$1" -gravity center -crop 50%x50%+0+0 -format "%[fx:standard_deviation]" info:; }
empty() { awk "BEGIN { exit !($(busy "$1") < 0.01) }"; }
full() { awk "BEGIN { exit !($(busy "$1") > 0.05) }"; }

# Wait for the window to be empty once, then for a watch on it, then a little longer for the face to
# draw. SHOT_WAIT is the most seconds to wait (default 90).
log="/tmp/shot-$dev.run.log"
start() {
  monkeydo "/tmp/shot-$dev.prg" "$dev" >"$log" 2>&1 &
  run=$!
}
start
attempt=1
cleared=no
shown=no
t0=$SECONDS
while (( SECONDS - t0 < ${SHOT_WAIT:-90} )); do
  if grep -q "Unable to connect" "$log" && (( attempt < 3 )); then
    echo "monkeydo could not reach the simulator (try $attempt)" >&2
    kill "$run" 2>/dev/null || true
    sleep 3
    attempt=$(( attempt + 1 ))
    start
    continue
  fi
  snap /tmp/shot-now.png
  if [ "$cleared" = no ]; then
    empty /tmp/shot-now.png && cleared=yes
  elif full /tmp/shot-now.png; then
    shown=yes
    break
  fi
  sleep 0.5
done
sleep 3
snap "$out"
# With SHOT_SCREEN=<file.png>, also save the simulator's own capture of the screen (File > Save
# Screen Capture): the screen's pixels alone, without the watch's picture round it, which on some
# watches covers the screen's edge.
if [ -n "${SHOT_SCREEN:-}" ] && [ "$shown" = yes ]; then
  rm -f "$SHOT_SCREEN"
  win=$(xdotool search --name "CIQ Simulator" | tail -1)
  wx=$(xwininfo -id "$win" | awk '/Absolute upper-left X/ {print $4}')
  wy=$(xwininfo -id "$win" | awk '/Absolute upper-left Y/ {print $4}')
  xdotool mousemove $((wx + 18)) $((wy + 12)) click 1
  sleep 1
  xdotool mousemove $((wx + 80)) $((wy + 37)) click 1
  # The file dialog does not always take the keyboard by itself.
  dialog=""
  for _ in $(seq 10); do
    dialog=$(xdotool search --name "Save Screenshot" 2>/dev/null | tail -1 || true)
    [ -n "$dialog" ] && break
    sleep 0.5
  done
  [ -n "$dialog" ] && xdotool windowactivate --sync "$dialog" 2>/dev/null || true
  sleep 0.5
  xdotool type --delay 20 "$SHOT_SCREEN"
  # A moment for the dialog's completion to settle, or it takes the Return for itself.
  sleep 1
  xdotool key Return
  # Wait until the picture is whole: the simulator writes it a while after the dialog closes.
  for _ in $(seq 20); do identify "$SHOT_SCREEN" >/dev/null 2>&1 && break; sleep 0.5; done
  sleep 0.5
  [ -s "$SHOT_SCREEN" ] || echo "no screen capture saved" >&2
fi
kill "$run" 2>/dev/null || true
pkill -x simulator 2>/dev/null || true
if [ "$shown" = no ]; then
  echo "no new face within ${SHOT_WAIT:-90} s (window cleared: $cleared): $log says:" >&2
  cat "$log" >&2
  exit 1
fi
echo "$out"
