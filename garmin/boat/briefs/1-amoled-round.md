# Session 1: round AMOLED watches, and a layout that follows the screen

Read `~/boat/briefs/common.md` first. Your branch is `garmin-amoled-round`, from `main`:
`cd ~/solvarv && git switch -c garmin-amoled-round`.

Your watches are the `amoled-round` lines of `~/boat/devices.txt`: 51 watches with five screen sizes,
360, 390, 416, 454 and 466 px, all round AMOLED with 16-bit colour and alpha blending, like the Venu 3.

Two other sessions start from your branch when you are done: one for round MIP watches (218 to
280 px, 64 colours, no alpha blending) and one for rectangular ones (320 × 360 and 448 × 486). So what
you build is the base for them as well. Make it work for any screen size, not only these five.

## What to do

1. **The layout follows the screen.** `source/SolvarvView.mc` places everything in pixels for a
   454 px face (`R_COMPASS`, `R_SECONDS`, `R_LINE`, `R_WINDOW`, the text, the moon, the always-on
   shift, line widths). Work them out from the screen's size instead, so that 454 px gives exactly
   what it gives now.
2. **Bitmaps and fonts for each size.** `tools/make_assets.py` makes the glass, clouds, weather,
   glows, sun, moons and fonts for 454 px. Let it make them for a given size, and give each size its
   own resources: Connect IQ picks them by screen with qualified resource folders (for example
   `resources-round-390x390`) or with paths per device family in `monkey.jungle`. Make each picture
   from the captures at its own size; do not scale the 454 px bitmaps down. Font sizes go with the
   screen too. Keep the 454 px output identical to what is committed now.
3. **Check the size of the package and the memory.** More sizes means a bigger `.iq`. Say how big it
   is now and after. Check that the face stays within each watch's graphics pool.
4. **The manifest.** Add the 51 watches to `manifest.xml`.
5. **Look at every size.** For one watch of each size, take the scenes listed in `common.md`. Look
   especially at what is near the edge (the day's light and the seconds must not be cut by the
   round screen), how big the time and the line under it are for the screen, and the moon. In
   always-on mode, check that no more than 10 % of the pixels are lit (Garmin's limit) on each size,
   by counting them in the picture.
6. **README.** Update "Watches" in `garmin/README.md`, and say in a few sentences how the layout
   follows the screen, so the next sessions and the owner know.

In the report, also say what the MIP and rectangle sessions should know about the layout code: where
the sizes come from and what to change for a screen that is not round.
