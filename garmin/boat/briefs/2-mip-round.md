# Session 2: round MIP watches

Read `~/boat/briefs/common.md` first. This sandbox is a copy of session 1's, which made the layout
follow the screen's size for the round AMOLED watches. Read its report, `~/out/REPORT.md`, then move
it to `~/out/REPORT-amoled-round.md` so that your own report can take its place. Your branch is
`garmin-mip-round`, from session 1's: `cd ~/solvarv && git switch garmin-amoled-round && git switch -c garmin-mip-round`.
Delete session 1's pictures and bundle from `~/out` once you have read them; they are kept on the PC.

Your watches are the `mip-round` lines of `~/boat/devices.txt`: 19 watches (fenix 7, 8 and 9 Solar,
Forerunner 255 and 955, Enduro 3 and 4) with four screen sizes, 218, 240, 260 and 280 px.

## How these screens differ

Read `compiler.json` and `simulator.json` for each size. What matters most:

- **64 colours** (`bitsPerPixel` 8). The sky's soft gradients, the glows and the dusk will band.
- **No alpha blending** (`alphaBlendingSupport` false). The face lays see-through pictures over the
  sky: the glow round the sun and the moon, rain, snow and mist, the lens shading. Those do not blend
  here.
- **A graphics pool of 1 MB**, a quarter of the Venu 3's.
- **Always on by nature.** A MIP screen does not burn in, and the face is shown all the time. In low
  power it is drawn once a minute; the seconds can only be drawn with `onPartialUpdate`, within a
  tight budget, or left out.
- **Sunlight makes it readable.** These screens are lit by daylight, so contrast matters more than
  depth.

## What to do

1. Make the face work and read well on these screens, keeping what it is: the sky overhead with the
   day's light round the edge, the sun and the moon where they are, the time and the line under it.
2. The pictures are made by `tools/make_assets.py`. Make them for the 64-colour palette there,
   dithered or not, whichever looks better on the screen, rather than letting the watch round them.
   Where a see-through picture does not work without alpha blending, bake it into the sky picture,
   draw it another way, or leave it out, and say which in the report.
3. Decide what the seconds do here: drawn in `onPartialUpdate` within its budget, or left out in low
   power. Check it against the budget with the simulator's watch face diagnostics, which report the
   time `onPartialUpdate` takes.
4. Add the 19 watches to `manifest.xml`. The AMOLED watches must look exactly as session 1 left them:
   check the Venu 3 and one 390 px watch before and after.
5. Pictures and report as in `common.md`. For the choices about how it looks (dithered or flat sky,
   what to leave out without alpha blending), show both ways in pictures next to each other.
