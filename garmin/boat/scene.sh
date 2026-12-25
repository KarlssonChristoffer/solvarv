#!/usr/bin/env bash
# Takes one scene of the face on one watch, cropped to its screen.
#
#   scene.sh <device id> <scene> [out dir]
#
# Scenes: day, dusk, dawn, morning, dawn-cloudy, night, rain, snow, fog, overcast, cloudy-night, aod (always-on at midday),
# aod-night (always-on at night). The date is held at DATE (default 2026-12-19) so that the moon is
# the same in every picture, whatever day it is taken. Writes <out dir>/<scene>.png (the screen) and
# <out dir>/<scene>.window.png (the whole simulator window, with the memory in its status bar).
set -euo pipefail
dev=$1
scene=$2
out=${3:-$HOME/out/shots/$dev}
mkdir -p "$out"
DATE=${DATE:-2026-12-19}
days=$(( ( $(date -ud "$DATE" +%s) - $(date -ud "$(date -u +%F)" +%s) ) / 86400 ))

case $scene in
  day) at=720 sky=:clear dim=false ;;
  dusk) at=870 sky=:clear dim=false ;;
  dawn) at=420 sky=:clear dim=false ;;
  morning) at=480 sky=:clear dim=false ;;
  dawn-cloudy) at=420 sky=:cloudy dim=false ;;
  night) at=1320 sky=:clear dim=false ;;
  rain) at=720 sky=:rain dim=false ;;
  snow) at=720 sky=:snow dim=false ;;
  fog) at=720 sky=:fog dim=false ;;
  overcast) at=720 sky=:cloudy dim=false ;;
  cloudy-night) at=1320 sky=:partly dim=false ;;
  aod) at=720 sky=:clear dim=true ;;
  aod-night) at=1320 sky=:clear dim=true ;;
  *) echo "unknown scene $scene" >&2; exit 2 ;;
esac

src=${GARMIN:-$HOME/solvarv/garmin}/source/Debug.mc
cp "$src" /tmp/Debug.mc.keep
trap 'cp /tmp/Debug.mc.keep "$src"' EXIT
sed -i -E "s/const AT = [^;]*;/const AT = $at;/; s/const SKY = [^;]*;/const SKY = $sky;/; s/const DIM = [^;]*;/const DIM = $dim;/; s/const DAYS = [^;]*;/const DAYS = $days;/" "$src"

SHOT_SCREEN="$out/$scene.png" bash ~/boat/shot.sh "$dev" "$out/$scene.window.png" >/dev/null
if [ ! -s "$out/$scene.png" ]; then
  # No capture from the simulator: cut the screen out of the window instead. It is where
  # simulator.json puts it on the watch's picture, plus the window's menu bar (26 px) and left
  # border (1 px).
  read -r x y w h < <(python3 -c "
import json
d = json.load(open('$HOME/.Garmin/ConnectIQ/Devices/$dev/simulator.json'))['display']['location']
print(d['x'] + 1, d['y'] + 26, d['width'], d['height'])")
  convert "$out/$scene.window.png" -crop "${w}x${h}+${x}+${y}" +repage "$out/$scene.png"
fi
echo "$out/$scene.png"
