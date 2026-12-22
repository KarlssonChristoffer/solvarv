# Solvarv: what to review, in order

As of 22 December 2026. Preview with everything below: http://localhost:5186
Live: https://solvarv.xyz (main, commit 83e012c)

## Review and merge, in this order

1. **PR 28, phones: a layout for every page.** Try on a real phone: does the gentle snap on the front page feel right? Is every control easy to reach?
2. **PR 16, Scenes menu with three entries.** Year, Day, Earth and moon. Clashes with PR 28 in one spot; already solved on the preview.
3. **PR 29, day view: trees, animals, light, camera.** Look at:
   - Northern lights: is it smooth on the big screen? This is the heaviest view.
   - Camp at night, snow, autumn, a sunset.
   - The four go-to buttons: one calm turn each. "Shortest day" sways about 5 degrees.
4. **PR 23, watch face 1.0.10.** Already uploaded to the store. Only brings the code on main up to date.
5. **PR 19, version 0.2.0 for npm.** Last, once the rest is in. npm has 0.1.2.
6. **PR 26, go-to buttons.** Replaced by PR 29. Close it when PR 29 is merged.

## Fixed on the preview, not in a PR yet

- **Day view opened on the wrong date** (Christoffer's recording, 22 December). A mouse resting on the ring sent the day under it to the day view. Now only a click, a key or Play does. In src/year.ts, tests in test/pick.test.ts. The fault is live too.
- **The picture went back to the ring's day** when the window changed size after a date was chosen in the day view, while the headline kept the chosen one. Same files.
- **Now looked broken in Kiruna** (second recording, 22 December). The camera stood at northern lights that clouds hid, so the picture was black fog with the handle at the edge. Now it goes to the moon or the sun unless the lights can be seen. The page says "foggy", Now says so when it is already now, and Now and Northern lights are only lit when true. In src/day.ts, demo/lake.ts, demo/out.ts; tests in test/gaze.test.ts and test/out.test.ts. Belongs with PR 29, whose camera it builds on.

## The new sky: what Christoffer has asked for

Made by two sessions and combined on the preview (branches claude/sky-moon-sun-tincan and claude/sky-clouds-tincan).

- Fixed: the whole sky went black under full cloud with a low sun.
- Being made: the moon keeps its face in thin cloud, and can be made out through thick cloud.
- Being made: low heap clouds that are soft and share the light of the sky, not hard, flat and brown.
- Being made: overcast that looks like cloud, not like fluid.
- Next: lower far hills, so that the sun sets at the horizon at the right time and Kiruna's midnight sun is seen all night. The light through the trees stays.
- Next: mountains due north, two peaks with a wide valley, under the northern lights. Never in the way of the sun.
- Decided, after the mountains: to the south, a chain of low, bare granite islets with a few wind-bent pines. Snow and ice round them in winter, seabirds on them in summer. A gap due south keeps the glitter open, and they never hide the low winter sun. Nature only, nothing man-made.
- Keep as they are: the long high streaks.
- Not measured yet: speed and shader build time in Firefox.

## Fix next

1. The day view takes about 10 s to appear on a first visit in Firefox, live as well as on the preview.
2. Northern lights: about 9 ms a frame at full size on a 3440 wide screen; 165 Hz allows 6 ms.
3. The camera jumps when the place is changed.
4. Dragging the picture past midnight keeps the old date, so the moon and the camera jump.
5. Phone: "Hold the sun and pull to a side" showed in the top left corner, cut off, while the picture loaded. Seen once in two loads.
6. The page and README say 103 kB gzipped. The built package file is about 180 kB. README says twenty-one components, the page twenty-two.
7. Speed tool: a forgotten test Firefox can slip past its check (reported by the cleanup session, not checked).

8. Smaller camera faults, from the camera session's notes; not measured again after the merge with main:
   - In Kiruna the camera could flip half a turn when solar activity rises. PR 29 may have cured it.
   - Dragging the picture: the land goes against the hand, and much faster on a phone. Try this when testing PR 28.
   - The Home key swings the camera too fast, and so does Quito at noon around the equinox.
   - Changing place sometimes puts the date back to today. The redraw fix above may have cured it; not tested.

## Waiting for Christoffer

- The script D:\Dev\solvarv-server-scripts\solvarv-html-no-cache.sh, meant to make solvarv.xyz show new versions at once. The cleanup session read it and its dry run passed; it has not been run for real.

- Should an example place, such as Kiruna, be remembered as the start place on the next visit? It is today.
- Fog on a dark night is nearly black. True to the weather, but there is little to see. Lighten it?

## Decide later: old work that is not on the preview

- Black hole easter egg (branch claude/frosty-gagarin-eb5078)
- The lake's dock with values on the handles (claude/zealous-mcclintock-0cce0f)
- Northern lights and clouds as one sky (claude/day-view-smooth-a5c70b)
- Time control sketches, not saved in git (worktrees eloquent-wozniak-a1f85a and frosty-jackson-339cab)
- Day view as a desktop wallpaper (docs/wallpaper-plan.md)
