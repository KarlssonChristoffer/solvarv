# Shared rules for the swarm of 25 December 2026

Read this first. Temporary: removed when the work is merged. CLAUDE.md / AGENTS.md also apply, except that agents do not push.

## Goal
1. `<solvarv-day>` shows a picture in under 1 s on a cold first visit in Firefox on Windows, and gets live far faster than today (about 16 s), with shorter freezes.
2. The site shows visitors everything there is. Today friends who are shown it "are heavily fascinated", "but they miss so much stuff". The owner's words: "I think the navigation, and the way we display things, is bad", "a landing page where we show everything, but smaller", "extract the day thing to make its own independent page", "you can move around stuff in the layout, in the way the navigation works, what links to what, how it looks", "make it really fucking good".

## Decided structure
| Address | What |
|---|---|
| `/` | Landing page: everything, smaller, each leading to its page. Install is here (`#install`) |
| `/year/` | The ring with its three views, settings, own dates, table, colours |
| `/day/` | The day view alone, filling the screen, with all its controls and Look around |
| `/space/` | The Earth and the moon, with the flight between them |
| `/clock/`, `/lines/` | As now |

The same navigation on every page, in the same order: solvarv, Year, Day, Space, Clock, Lines, Install, GitHub, with the current page marked. On a phone the tab bar has the same five pages. All links are relative (the build has `base: "./"`). Old links with a hash (`/#day-part`, `/#aurora-part`, `/#around-part`, `/#earth-part`, `/#moon-part`, `/#year-set`, `/#colour-part`) lead to the new place.

## The owner's taste
- Plain, short English on the site. No sales talk, no invented facts or numbers. "Swedish for one lap around the sun" is the meaning of the name.
- The day view is nature only: no cabins, boats or jetties. The camp with its olive hammock, net, rain fly and straps is the owner's own and stays; no tent.
- The pictures must look the same after the speed work. The present look is loved.
- Hidden thing to keep: holding the sun for two seconds on the year ring falls into a black hole (`demo/hole*.ts`, `demo/sun.ts`).
- Not wanted: a generic template look (purple gradients, glows, uppercase tracked labels, rows of identical feature cards).

## Limits
- Only your own worktree and the files named in your task. No push, no merge, no publishing, no npm install, no new dependency, no new agents, nothing under `garmin/`.
- Commit in your own branch after each working step. End messages with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- No personal details in files: no e-mail, no `C:\Users\...` paths.
- Shell folders reset between calls: start every command with `cd` to your worktree and use full paths.
- Never delete a folder that may hold links. Stop only processes you started, by their own process id. Never kill all of firefox.exe, chrome.exe or node.exe: the owner is using them.

## Checks
- `npm run check`, one test file with `npx vitest run test/x.test.ts`, `npm run build:demo` (writes `site/`). Read exit codes, not the end of the output. Full test runs belong to the coordinator.
- Changed behaviour gets a test that failed before.
- Output such as pictures and logs goes in `.swarm/` in your worktree (git ignores it).
- Look at your pictures yourself (Read opens images) at 1440x900 and 390x844 before you say something works.

## Heavy jobs take turns
Anything that starts a browser goes through the queue, one at a time on the whole machine, also `npm run perf`, or the speed numbers are wrong:

    python ~/.claude/skills/swarm/turn.py browser -- bash .swarm/shot.sh

Put server, browser and stop in one script, each turn under 280 s; give the call a 600 s timeout. Exit 75: no place came free, ask again the same way. Never open a visible browser. Firefox is the owner's browser and the one that counts; it is at `C:/Program Files/Mozilla Firefox/firefox.exe`. `tools/shots.mjs` and `tools/perf.mjs` show how it is driven headless.
Builds: `python ~/.claude/skills/swarm/turn.py build --at-once 2 -- npm run build:demo`

## Where it stands after round 1
The three branches are merged here. /year/, /day/, /space/, /clock/ and /lines/ are done; the landing page is a stand-in. The owner on the phone: "Not fond of the buttons layout on mobile, takes up way too much space". The day page now has one slim row. Keep controls few and small on phones, and let the pictures be seen.
`.swarm/drive.mjs` and `.swarm/jobs.mjs` drive Firefox and Chrome over the built site: `node .swarm/drive.mjs firefox shots home 1440,390`.

## Shared interfaces
- `<solvarv-day>` and every other picture take `<img slot="still" ...>`: shown at once, filling the component, and faded away when the live picture has been drawn.
- `demo/stills.ts` exports `stillFor(place: { lat: number; lon: number; timeZone: string }, day: DayNumber, minute: number | null, tall: boolean): string`, the address of the nearest ready-made picture of the day.

Time: measuring and picture scripts should finish in about a minute. Measure one scene or program at a time (`npm run -s perf -- --no-base --only builds --programs headland --scenes "clear day"`) and save the full comparison for the end. Commands that don't start a browser and don't depend on each other can run at the same time.
