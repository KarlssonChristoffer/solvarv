# Session 3: rectangular AMOLED watches

Read `~/boat/briefs/common.md` first. This sandbox is a copy of session 1's, which made the layout
follow the screen's size for the round AMOLED watches. Read its report, `~/out/REPORT.md`, then move
it to `~/out/REPORT-amoled-round.md` so that your own report can take its place. Your branch is
`garmin-rectangle`, from session 1's: `cd ~/solvarv && git switch garmin-amoled-round && git switch -c garmin-rectangle`.
Delete session 1's pictures and bundle from `~/out` once you have read them; they are kept on the PC.

Your watches are the `rectangle` lines of `~/boat/devices.txt`: the Venu Sq 2 and Venu Sq 2 Music
(320 × 360 AMOLED, 2 MB graphics pool) and the Venu X1 (448 × 486 AMOLED, 4 MB). They have 16-bit
colour and alpha blending, like the Venu 3.

## The question

The face is a round 24-hour dial: the sky overhead fills the round glass, the day's light runs round
its edge, and the sun stands on that line at the hour. A rectangle has no round edge. The face must
still read as solvarv: the day as a circle, noon at the top, the sky overhead.

Try at least these two, and take pictures of both in the same scenes:

- **A round dial on a dark face.** The glass as a circle as wide as the screen, the time and the line
  under it in the room left above and below, where they fit better than inside the circle.
- **The sky fills the screen.** The glass fills the whole rectangle, and the day's light runs round
  a circle inside it, or round the screen's own rounded edge (say which and why).

Build the one you think is best, keep the other easy to switch to, and put pictures of both in the
report.

## What to do

1. Decide the layout as above, and make the pictures for these sizes with `tools/make_assets.py`
   (a rectangular glass, if your choice needs one).
2. In always-on mode, no more than 10 % of the pixels lit, counted in the picture.
3. Add the three watches to `manifest.xml`. The round watches must look exactly as session 1 left
   them: check the Venu 3 and one 390 px watch before and after.
4. Pictures and report as in `common.md`.
