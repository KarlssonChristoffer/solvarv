# Keeping the pictures light

The pictures are WebGL shaders, and the browser has to build each shader before it can draw it. Firefox
builds shaders in its graphics process and cannot do it on the side, so while one is being built,
nothing on the page is drawn: the page freezes. Other browsers mostly hide this. Test changes to the
shaders in Firefox.

## Before you merge a change to a shader

Run the check:

```
npm run perf
```

It compares this checkout with `origin/main` in headless Firefox: how long every program takes to build,
how long a new picture takes to appear, how long the page freezes while the date is stepped through a
year, and the graphics card's time per frame. It warns when a program takes more than 1.5 s to build
and fails over 2 s, or when this checkout is clearly heavier than `main`. `npm run perf -- --no-base`
measures this checkout alone. Close other headless browsers first: they slow the computer and make the
numbers wrong.

## What made `<solvarv-day>` lag, and how to see it coming

- **One large program.** Every effect added to one shader makes it slower to build, on every day, also
  the days that don't show the effect. On Windows the driver copies a function into every place that
  calls it, so a large function called from two places costs twice. Keep each program under the budget;
  when one grows past it, draw the new part as a pass of its own, into a texture the next pass reads
  (see `under` and `over` in `src/picture.ts`).
- **Building variants when the content changes.** Building a program with or without some parts,
  depending on the weather, means building it again whenever the weather changes, and a freeze each time.
  A part that is only sometimes needed gets a small program of its own, built once.
- **The same work twice for a pixel.** The sky is seen and also mirrored in the lake. Draw it once and
  read it twice.
- **Work where nothing shows.** Check first whether a pixel has any cloud, rain or twilight in it
  before working out its noise and shading.

## Measuring without fooling yourself

- The browser and the driver keep built shaders, so the second build of the same source is almost free.
  Change the source a little for every timed build (`npm run perf` does).
- In Firefox the page's own frame timer keeps running while the graphics process is frozen. Ask the
  graphics process for something, such as one pixel, every frame, and time how long it takes to answer.
- Time each draw with the graphics card's timer and add up the draws of one frame. A timer around the
  whole frame also counts the time the card waits for the screen.
- Fix the weather and the northern lights in test scenes: the live feeds change from one run to the next.
- Compare with the version on `main` measured the same way, in turns, not with numbers from another day.
