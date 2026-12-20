#!/usr/bin/env bash
# The check before any session starts: does the face build here, and does the simulator show it?
# Builds the Venu 3 face as it is on main and takes one picture: ~/out/smoke.png.
#
#   bash ~/boat/smoke.sh
set -uo pipefail
. ~/.ciqrc
cd ~/solvarv/garmin

echo "== build for venu3"
if monkeyc -f monkey.jungle -d venu3 -o /tmp/smoke.prg -y "$CIQ_KEY"; then
  echo "build: ok"
else
  echo "build: FAILED"
  exit 1
fi

echo "== simulator"
if bash ~/boat/shot.sh venu3 ~/out/smoke.png; then
  echo "picture: ~/out/smoke.png"
else
  echo "simulator: FAILED"
fi
tail -20 /tmp/simulator.log 2>/dev/null
