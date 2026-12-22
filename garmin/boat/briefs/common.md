# Porting the solvarv watch face: what every session shares

You are one of three sessions that bring the solvarv Garmin watch face, now made for the Venu 3 only,
to more watches. Your own brief says which watches are yours. Read `~/solvarv/garmin/README.md` first:
it says what the face shows, how it is drawn and why. The face is the point. On every watch it should
look like the same face, not like a smaller copy of the Venu 3's.

## This sandbox

- The repository is `~/solvarv`, a git clone. Work on your own branch, named in your brief.
- Run `. ~/.ciqrc` in each shell first. It sets `CIQ_SDK` (Connect IQ SDK 9.3.1 for Linux), `CIQ_KEY`
  (a throwaway developer key), `CIQ_FONT` (Familjen Grotesk for `tools/make_assets.py`), `DISPLAY` and
  `PATH` (`monkeyc`, `monkeydo`, the Python in `~/venv`, and the scripts in `~/boat`).
- The device files for every watch in `~/boat/devices.txt` are in `~/.Garmin/ConnectIQ/Devices`, with
  their `compiler.json` (screen, colours, memory) and `simulator.json` (fonts, graphics pool).
- Build: `monkeyc -f monkey.jungle -d <device> -o /tmp/<device>.prg -y $CIQ_KEY` in `~/solvarv/garmin`.
  Add `-r` for a release build. `monkeyc -f monkey.jungle -e -o /tmp/solvarv.iq -y $CIQ_KEY -r` builds every watch in
  the manifest at once: it must pass before you finish.
- Look: `~/boat/shot.sh <device> <out.png>` builds, runs the face in the simulator and takes a
  picture. The scene comes from `source/Debug.mc` (time with `AT`, weather with `SKY`, always-on with
  `DIM`, the moon's phase with `DAYS`). Set it, take the picture, and look at the picture yourself
  before you call anything done. Improve the script if you need to, for instance to crop to the screen.
- The simulator runs on the sandbox's desktop (`DISPLAY=:0`). `shot.sh` starts a fresh one for each
  picture, because a running simulator swaps faces without a sign that can be waited for, and closes
  it afterwards. A picture takes about 30 s, so choose the scenes you need rather than taking every
  one each time. The status bar at the bottom of the picture shows the memory the face uses.

## Rules

- Never push, and never add a remote. The work comes back as a git bundle (see "When you finish").
- The throwaway key is only for this sandbox. Do not look for, make or ask for the store key.
- Do not change the app's `version` in `manifest.xml`, `store/` (the listing and its pictures) or the
  Venu 3 pictures in `screenshots/`. Releasing is done on the PC.
- Do not change `tools/captures`: they are the web clock's pictures, taken by hand. Everything else
  the face shows is made from them by `tools/make_assets.py`, so change the script, not the bitmaps,
  and run it again.
- The Venu 3 face must stay as it is. Take its pictures before you change anything (day, dusk, night,
  rain, always-on) and compare them with the same scenes at the end. Any difference must be one you
  meant and can say why.
- Commit in small steps on your branch, with messages in the style of the repository's history:
  one plain sentence that says what the face does now ("Watch face: the layout follows the screen's
  size, not 454 px").
- Write the way `garmin/README.md` is written: plain sentences that say what the face does and why.
  Update its "Watches" section for your watches.
- Every watch here has Connect IQ 4.2 or newer and 128 KB of memory for a watch face. The bitmaps
  live in the graphics pool, whose size is `graphicsResourcePoolSize` in `simulator.json`. Keep the
  face's way of working: the glass is drawn once a minute into an off-screen bitmap, and each redraw
  only adds what moves.
- When a choice is the owner's to make (how something should look, what to leave out), do not stop
  to wait: make the choice you think is best, keep the other way easy to switch to, and put both in
  the report, with pictures.

## When you finish

1. `monkeyc -e ... -r` passes for every watch in the manifest.
2. Pictures in `~/out/shots/<device>/<scene>.png`: for every screen size of yours, at least day,
   dusk, night, rain and always-on (MIP watches have no always-on mode; show their low-power look
   instead), plus the Venu 3 before and after. Do not commit them.
3. `~/out/REPORT.md`: what changed and why, which watches you built and which you looked at, what
   still looks wrong or untested, the choices you made for the owner, and how much of the graphics
   pool the face uses on the tightest watch.
4. `cd ~/solvarv && git bundle create ~/out/<your branch>.bundle main..HEAD`.
