#!/usr/bin/env bash
# Takes the same scenes of the face before and after a change, in a boat sandbox, and compares them
# pixel by pixel, so that only the pictures that changed need looking at. The twin of
# local/compare.ps1 on the PC.
#
#   bash ~/boat/compare.sh                          # origin/main against ~/solvarv as it is now
#   bash ~/boat/compare.sh origin/main my-branch    # two commits or branches
#   DEVICES="venu3" SCENES="day aod" bash ~/boat/compare.sh
#
# Neither checkout is touched: each side is copied to a folder in /tmp, and Debug.mc is set there.
# Every scene is held at the same moment, on 19 December 2026 in Stockholm, so two pictures of the
# same code are the same to the pixel. Pictures of a commit are kept in ~/out/compare-cache and
# taken only once. A watch the base does not list is "new": there is nothing to compare it with.
#
# The result goes to $OUT (~/out/compare/<time> by default): REPORT.md and, for each scene that
# differs, a picture of before, after and the changes. Exits 0 when every picture is the same and
# always-on stays under 10 % lit, 1 otherwise. About 30 s a picture; the whole set (5 watches,
# 6 scenes) is 30 pictures a side, about 15 minutes.
set -euo pipefail
base=${1:-origin/main}
head=${2:-}
DEVICES=${DEVICES:-"fr265s vivoactive5 venu2 venu3 fenix9pro51mm"}
SCENES=${SCENES:-"day dusk night rain aod aod-night"}
out=${OUT:-$HOME/out/compare/$(date +%Y-%m-%d-%H%M%S)}
repo=$HOME/solvarv
cache=$HOME/out/compare-cache
work=$(mktemp -d /tmp/ciq-compare.XXXXXX)
trap 'pkill -x simulator 2>/dev/null || true; rm -rf "$work"' EXIT

# What each scene is: minutes past midnight, the weather, and whether the watch is asleep.
scene_of() {
  case $1 in
    day) echo "720 :clear false" ;;
    dusk) echo "870 :clear false" ;;
    dawn) echo "420 :clear false" ;;
    night) echo "1320 :clear false" ;;
    rain) echo "720 :rain false" ;;
    snow) echo "720 :snow false" ;;
    fog) echo "720 :fog false" ;;
    overcast) echo "720 :cloudy false" ;;
    aod) echo "720 :clear true" ;;
    aod-night) echo "1320 :clear true" ;;
    *) echo "unknown scene $1" >&2; exit 2 ;;
  esac
}
for s in $SCENES; do scene_of "$s" >/dev/null; done

# A copy of one side's garmin folder: from git for a commit, or from ~/solvarv as it is.
side() {
  mkdir -p "$work/$1"
  if [ -n "$2" ]; then
    git -C "$repo" archive "$2" garmin | tar -x -C "$work/$1"
  else
    cp -r "$repo/garmin" "$work/$1/"
  fi
  echo "$work/$1/garmin"
}

# Takes every scene on every watch for one side, into <pics>/<device>/<scene>.png.
pictures() {
  local garmin=$1 pics=$2 debug=$1/source/Debug.mc
  cp "$debug" "$work/Debug.mc.keep"
  # The date held: 19 December 2026, as days from today.
  local days=$(( ( $(date -d "2026-12-19 12:00" +%s) - $(date -d "$(date +%F) 12:00" +%s) ) / 86400 ))
  for dev in $DEVICES; do
    grep -q "id=\"$dev\"" "$garmin/manifest.xml" || continue
    mkdir -p "$pics/$dev"
    for scene in $SCENES; do
      [ -f "$pics/$dev/$scene.png" ] && continue
      read -r at sky dim < <(scene_of "$scene")
      sed -E "s/const AT = [^;]*;/const AT = $at;/; s/const SKY = [^;]*;/const SKY = $sky;/; s/const DIM = [^;]*;/const DIM = $dim;/; s/const DAYS = [^;]*;/const DAYS = $days;/; s/const STOCKHOLM = [^;]*;/const STOCKHOLM = true;/; s/const HEADING = [^;]*;/const HEADING = null;/" \
        "$work/Debug.mc.keep" > "$debug"
      echo "  $dev $scene"
      GARMIN=$garmin bash ~/boat/shot.sh "$dev" "$pics/$dev/$scene.png.part" >/dev/null
      mv "$pics/$dev/$scene.png.part" "$pics/$dev/$scene.png"
    done
  done
}

git -C "$repo" fetch -q origin 2>/dev/null || true
base_sha=$(git -C "$repo" rev-parse "$base")
echo "Before: $base (${base_sha:0:7})"
pictures "$(side base "$base_sha")" "$cache/$base_sha"
if [ -n "$head" ]; then
  head_sha=$(git -C "$repo" rev-parse "$head")
  head_pics=$cache/$head_sha
  echo "After: $head (${head_sha:0:7})"
  pictures "$(side head "$head_sha")" "$head_pics"
else
  head_pics=$out/after
  echo "After: ~/solvarv as it is now"
  pictures "$(side head "")" "$head_pics"
fi

# Only the scenes asked for this time, whatever else the cache holds.
for pair in "before:$cache/$base_sha" "after:$head_pics"; do
  name=${pair%%:*} dir=${pair#*:}
  mkdir -p "$work/pick/$name"
  for dev in $DEVICES; do for scene in $SCENES; do
    if [ -f "$dir/$dev/$scene.png" ]; then
      mkdir -p "$work/pick/$name/$dev"
      cp "$dir/$dev/$scene.png" "$work/pick/$name/$dev/"
    fi
  done; done
done
result=0
~/venv/bin/python ~/boat/compare_shots.py "$work/pick/before" "$work/pick/after" "$out" ~/.Garmin/ConnectIQ/Devices || result=$?
echo "Report: $out/REPORT.md"
exit $result
