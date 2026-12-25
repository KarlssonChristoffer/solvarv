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
measures this checkout alone. `--only first` measures how a picture opens: when the still picture and the live one are
seen, and the longest freeze. With `--trace` it says which program each freeze is. Close other headless browsers first: they slow the computer and make the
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

## What is built when

The first picture waits only for what it shows. What each layer in `under()` and `over()` says about itself
decides the order (`nextPart` in `src/pace.ts`, with tests):

- `need`: the picture is not whole without it. The first picture waits for it, unless it is `idle`.
- `idle`: out of sight now, as `sight(from, to)` in `src/day.ts` works out from where the camera looks. It is not
  drawn, and is built when everything has been at rest for a while.
- `passing`: it comes and goes by itself, as birds do, or is a sliver at the edge. Nothing waits for it.
- `group`: layers that are only shown together.
- `soft`: it has nothing sharp in it and is drawn on a smaller sheet, as the northern lights are, at 0.6 of the width and
  height. That halves what they cost, and half of what was saved went to finer steps, so that folds are drawn whole.

What nobody waits for is built one at a time, and each only after six times as long as the last one took. Built closer together,
seven of the first twelve seconds of a picture left alone were pauses. Now it is about two.

Under a still picture the programs come right after one another, and nothing is drawn until all that is in sight is there:
each drawing would hold up the next program. Whoever presses gets the live picture as soon as the program under way is
done, once the first picture has been drawn. What comes later fades in.

In Firefox on Windows the programs get a check (`strict` in `src/gl.ts`) that makes Direct3D build them about a fifth faster and
rounds numbers another way. The graphics card then takes 8 to 20 % longer for a frame. Where things drawn by chance would be seen to change, the program is listed in `STEADY` in
`src/day.ts` and does not get it.

What does not help, tried on 25 December 2026: handing over many programs at once (Firefox builds them in a row, and between
two there were only some ms to save), and building them in workers (all share one queue in the graphics process, and what
one context has built is not kept for another).

A question to WebGL, such as `getUniformLocation`, waits until all programs under way are built, and the page with
it. Ask before the first program is started (`early()` in `src/day.ts`), or not at all.

The site shows a ready-made picture first, from `public/stills/`. `node tools/stills.mjs` makes them anew from the
list in `demo/stills.ts`, in about ten minutes. Do that when the picture has changed so much that they no longer look like it.

## Measuring without fooling yourself

- The browser and the driver may keep built shaders, so the second build of the same source can be faster.
  Change the source a little for every timed build (`npm run perf` does).
- In Firefox the page's own frame timer keeps running while the graphics process is frozen. Ask the
  graphics process for something, such as one pixel, every frame, and time how long it takes to answer.
- Time each draw with the graphics card's timer and add up the draws of one frame. A timer around the
  whole frame also counts the time the card waits for the screen.
- Fix the weather and the northern lights in test scenes: the live feeds change from one run to the next.
- In a brand new browser profile Firefox takes 2 to 6 s to answer the page's first question to `localStorage`, and nothing
  else happens meanwhile. A visitor's browser has been used before, so ask it something on another address first.
- Compare with the version on `main` measured the same way, in turns, not with numbers from another day.
