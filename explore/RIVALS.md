# Rival versions of the day view's controls

Read this whole file first. Then read `explore/base/main.ts` and `explore/base/index.html` in full.

The working directory for everything is `D:/Dev/solvarv/.claude/worktrees/practical-kowalevski-4b670b`.

## What this is

solvarv is a web component library. `<solvarv-day>` paints a lake under the real sky of a place: the
sun's path, the light, the weather and, when it is dark, the northern lights. A visitor can change the
time of day, the date, and how strong the solar storm is.

Several of you are each building your own version of the controls around that picture. Judges will
compare the versions and the best parts will be merged. Build one complete, working version in your own
direction. Do not hedge towards the other directions.

## Who it is for, and what is wrong today

A first-time visitor on a website, with nobody there to explain anything. The owner's words:

- "I don't think the viewer instantly recognizes this as like the year and like the months."
- "If I'm in the middle of summer and I'm spamming Northern Lights, like where are they? They don't
  understand that they have to go to the night and actually to a month that displays them."
- "None of my friends who tested it found it intuitive and self-explanatory. I've always had to explain
  it to them."
- About the last attempt (the year ring in the base, which also had a green line for dark nights and a
  legend): "I don't like it at all. I don't like the new green colors. We have to make it 10 times
  better. You can change the form. It doesn't have to be a wheel. You can do whatever you want."

What the owner likes and wants kept:

- "I think this Sun solution is the best yet": the sun in the picture is the thing you hold to change
  the time of day.
- "When you're grabbing the sun, you should be able to hold and just hold to the right and it follows.
  You don't have to drag it the entire way." The base already does this. Keep it working.

## Definition of done

1. A stranger can change the date without being told how, and can tell what the control is at a glance.
2. A stranger who wants northern lights gets them, from any date and time, including a summer afternoon,
   without knowing they need night and a dark month. What happened must be plain to see.
3. The sun handle and its hold-to-run still work.
4. It looks like it belongs to the picture: calm, few elements, nothing that reads as a dashboard.
5. It works at 1360 px wide and at 390 px wide (a phone), with touch.
6. `prefers-reduced-motion` is respected (the base has `still()`).
7. It type-checks with the command below, with no errors.

## Rejected, do not bring back

- The year ring as it is in the base, and single-letter month labels.
- Green lines, green legends, colour keys that need a caption to be understood. The only green allowed
  is a small dot that marks "now", if you keep one.
- Legends and captions that explain a visual code. If it needs a key, change the design.
- A row of four storm buttons as the main way to the northern lights. Storm strength may stay as a
  secondary control, in whatever form you think is clearest.
- Uppercase tracked labels, emoji, glows, gradients on text, pulsing elements, badges.

## Facts you may use, and nothing may be invented

- Everything in `src/index.ts` is the library's public surface. `explore/base/main.ts` shows what is
  used: `altitudes`, `sunDay`, `lightAt`, `summerTime`, `wallClock`, `clockTime`, `duration`, `isoDay`.
- The element: `el.date` (ISO day), `el.minute` (wall minute, or null before the first draw),
  `el.hold(minute?, pulled?)`, `el.play(seconds, rounds)`, `el.pause()`, `el.playing`, `el.kp`
  (a number as a string, or `"live"`), `el.sight` (`{ seen, dark, above, facing, kp, needs }`),
  `el.sunSpot` (`{ x, y, altitude }` in parts of the picture, or null).
  Events: `solvarv-time`, `solvarv-aurora`.
- Northern lights show when the sun is more than 8 degrees under the horizon (`sight.dark`) and the
  storm `kp` is at least `sight.needs`. `needs` depends on the place: over 9 means too far from the pole.
- Helpers already in the base: `info(day)`, `darkOn(day, under)`, `toDark()`, `showLights()`,
  `setStorm(kp)`, `glideYear(to, done)`, `setDay(d)`, `toNow()`, `stopAll()`, `runSun()`.
- Do not invent astronomy, numbers or API. If you need something the library does not give, work it
  out from `altitudes` as the base does.

## Limits

- Work only in your own folder, `explore/rival-<your name>/`. Start by copying `explore/base/` there.
- Do not edit anything in `src/`, `explore/base/`, or another rival's folder. Never touch
  `node_modules` (it is a link to a shared folder) and never write outside this worktree.
- Two files only unless you truly need more: `index.html` and `main.ts`. No new dependencies, no
  installs, no images from the network.
- No browsers, no dev servers, no test suites. A dev server is already running and the lead will look
  at your page at `http://localhost:5199/explore/rival-<your name>/`. Because you cannot see it, write
  layout you can reason about, and keep sizes and positions simple.
- No git commands that change anything: no commit, no stash, no checkout, no push.
- Do not start other agents.

## How to check

```
npx tsc --noEmit --target es2022 --moduleResolution bundler --module esnext --strict --skipLibCheck --lib es2022,dom,dom.iterable explore/rival-<your name>/main.ts
```

## Style of the existing work

- Font Familjen Grotesk Variable, white text on the picture with a soft dark text-shadow, controls as
  dark translucent pills (`rgb(16 17 29 / .72)`), pressed state white with dark text.
- Comments say what the thing is for a reader of the code, in plain English, as in the base.
- Plain words in the interface: "Play the day", "Now", "Northern lights to the north".

## What to return

A short report: what you built and why a stranger will understand it, the exact wording of every label,
anything you are unsure will look right, and what you did not finish. Do not claim it works in a
browser: you have not seen it.
