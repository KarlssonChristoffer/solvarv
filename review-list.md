# Solvarv: what to review, in order

As of 23 December 2026. Preview with everything below: http://localhost:5186
Live: https://solvarv.xyz (main, commit 498a9c2)

## How it goes to main (Christoffer, 22 December)

- Branch claude/north-and-south holds PRs 16, 19, 23, 28 and 29, the sky, clouds, islets and the date fixes, and all of main. Checked against GitHub at c3dccfe.
- When the mountains are done: tell him what to look at, in what order, and whether to merge as one PR or several.
- Loading is measured in Firefox before anything goes live, beside the live version.
- Nothing is merged to main without his yes. PR 26 is closed once 29 is on main.
- None of the open PRs shows a run of the automatic checks on GitHub. What goes to main has to have one.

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
- **The headline and the picture had a date each** (third recording, 22 December). After a change of place the headline went back to today while the picture stayed in August, and Now did not help. Now there is one date. The weather of the place before is no longer said either. In demo/lake.ts and demo/demo.ts, tests in test/lake.test.ts
- **Now looked broken in Kiruna** (second recording, 22 December). The camera stood at northern lights that clouds hid, so the picture was black fog with the handle at the edge. Now it goes to the moon or the sun unless the lights can be seen. The page says "foggy", Now says so when it is already now, and Now and Northern lights are only lit when true. In src/day.ts, demo/lake.ts, demo/out.ts; tests in test/gaze.test.ts and test/out.test.ts. Belongs with PR 29, whose camera it builds on.

## The new sky: what Christoffer has asked for

Made by three sessions and combined on the preview (branches claude/sky-moon-sun-tincan, claude/sky-clouds-tincan and claude/south-islets).

On the preview:
- The black sky under full cloud with a low sun is fixed, and so is the see-through hammock in the morning mist.
- The moon has no ring, keeps its face in thin cloud and glows through thick cloud.
- Low hills, so the sun sets at the horizon and Kiruna's midnight sun is never behind land.
- Mountains due north, two peaks with a wide valley. In Kiruna they are mostly behind the trees.
- Soft low clouds, overcast in lumps, and the first high streaks back. Keep the streaks as they are.
- The far shore closer: points with trees and stones in front of hazy bays, and the low sun shining through the trees.
- Six low granite islets to the south, with wind-bent pines and a gap due south. Nature only.
- Clouds, third round: layers in the overcast, no dark heap beside the moon, a taller thunder tower, and rain that dims the sun.

Seen on the way, small, for Christoffer to judge:

- The shadow a spruce throws up through the morning mist is a bit hard and dark (October, about 08:40).
- The thunder tower ends bluntly on one side, and its rain ends in a hard line at the water. A dark bar of cloud can cross the moon.
- The biggest islet looks a little put together from slabs, and the islets are much the same size.

North and south (branch claude/north-and-south, on the preview since 23 December, ab3fe1d):
- North: one great peak behind the camp, snow, a waterfall and a wider bay that mirrors it. In Kiruna the midsummer sun goes behind it for up to 114 minutes.
- South: the lake goes on through a gap in the forest to a distant mountain. At Stockholm it cannot be higher without hiding the midwinter sun.
- The sun behind the northern mountain: the ridge now cuts the disc, the last of it throws rays, and the glow follows it behind the ridge.

The water and its shores (on the preview since 23 December, 2d8eb78). Look at, in this order:
1. Kiruna, 22 June, about 19:30, mouse left and right: the light stays under the sun and rides on the waves, and the bank slides as one piece.
2. Kiruna, 21 June, 00:50 to 01:10: the sun going behind the mountain.
3. Stockholm, 10 July, about 21:20, a calm sunset.
4. A gale, rain, and the moon over still water.
For him to judge: little glitter at noon in a light breeze; glints like scribbles on calm water under a high sun; the bank's mirror image is simple dark patches; the sun's path is brighter in front of the northern mountain than beside it (it was before too).
Speed in Firefox at 3440x1400: first picture 12.3 s (12.2 before the water, about 10 on the live site), longest freeze 0.42 s, 88 pictures a second.
Weak: the tests of the water mostly read its text and would miss much of what could break. Mirror images are a little too sharp on dense screens such as phones.

After his review of that (49431a1): crows fly in a ring and land on the treetops without floating sideways, livelier water at the shore, and no sun on the trees from behind a mountain.

The empty directions, filled (on the preview since 23 December, branch fill-the-horizon). Look at, in this order:
1. Kiruna, 22 June, 17:10: the shore to the west-south-west, with a fallen silver pine, a rock with moss, reeds and water lilies. Wait half a minute for the swans with four young, and the diver that goes under.
2. Kiruna, 22 June, 06:20: the marsh to the east, cotton grass, and an osprey on its nest. In spring and autumn mist lies there at dawn (Stockholm, 14 April, 06:25).
3. Stockholm, 10 February, 12:00: drifts, a ridge of broken ice, and a fox about every two and a half minutes, in its own tracks.
4. Stockholm, 20 September, 18:10, and 14 April, 06:25: the sunset and the sunrise are still open.
Not built: a higher mountain to the south in Kiruna. Even a low one would hide the sun for 20 to 30 days a year, soon after it comes back in January.
Also fixed: parts of the picture could blink away for up to half a second while another part was being made ready.
Speed in Firefox at 3440x1400, same run: first picture 9.7 to 9.9 s, against 12.3 to 12.5 for the preview before. The camp, the islets, the shores and the birds fill in during the 3 seconds or so after it, and the picture is jerky then.
Weak: the reeds and the tussocks are drawn blade by blade and look a little drawn up close; no moose; the tracks lie there also right after a snowfall.

After his review on 23 December (branch campfire, on the preview the same day). Look at, in this order:
1. Kiruna, 24 June, 05:20: mountains in the east, after his sketch. On 21 September at 06:35 the sun comes up in the valley between them. They stand in the far north only: from 66.5 degrees north they are whole, and from 61.5 and south there are none, so the sunrise in Stockholm stays open.
2. Kiruna, 24 June, 00:51 to 01:35: the sun goes behind the northern mountain. The ground lies in the light of the sky and is no longer black, and the clouds and the sky keep the sun's colour.
3. Stockholm, 8 January, 01:16: the new camp fire. It is a program of its own now.
4. Kiruna, 22 June, 17:10: the fallen pine is rebuilt, and the rocks are dry down to a thin wet edge, where the water laps.
Speed in Firefox at 3440x1400: first picture 10.3 to 10.6 s, against 9.9 to 10.0 for the preview before.

Everything in one place (on the preview since the evening of 23 December, branch all-together). It adds the camera (claude/look-around-camera), the true sun (PR 32), the black hole (PR 31) and the brighter northern lights. Look at, in this order:
1. The front page: hold the sun for two seconds, or tap it twice. The page falls into a black hole and comes back.
2. The day view in Quito, over a whole day: the sun and the moon stand as high as they do out of doors, and the camera tilts up after them.
3. The day view in Stockholm, 21 June, 13:00: only sky is seen for about five hours round midday. For him to judge.
4. Kiruna, the Northern lights button: a calm night can be seen now, and the button gives a show.
Zooming in and looking round (docs/look-around-plan.md) are in the code, but have no button before session 2 has made the controls.
Speed in Firefox at 3440x1400: first picture 10.5 s, against 10.0 to 10.8 for the preview before. Ordinary frames cost the same or less. The camp zoomed in 8 times costs a fifth more than not zoomed.

Queued, not to be started until Christoffer says so:
- The fog. It looks like one flat layer over the picture, hardly changes and has little depth (seen in Kiruna, 22 December, 11:38). It should lie between things: thick in the distance and thin close by, in banks that drift, thin out and close again, round the trees and over the water, and take the light of the sun, the moon and the camp fire. The horizon shows through it now as a straight line. Best after the closer shore, which gives it trees to lie among.
- Snow and rain that follow the real weather, hour by hour, from real data and not only from this moment. Snow builds up while it falls, stays while it is cold, and thaws and slides off the trees when it is mild, gradually over the day. What fell the day before still lies there. Rain leaves things wet and dries up. Today the picture uses only the weather of this moment, for all of today and a day or so round it, and fades to made-up weather four days off. The clouds of the coming 24 hours are fetched, but the day view does not use them. Nothing is fetched of what has been. The first step is to fetch the days round today hour by hour, and to let the time one slides to decide which hour is shown.
- After that, a sweep of the water: go through how the lake looks in all weathers, lights and seasons, and improve it.

Before any of it goes live:
- Loading. Measured on 23 December in Firefox on Christoffer's PC: first picture after 9.7 to 9.9 s, live 10.1 s (live measured earlier the same day).
- Northern lights cost 1.95 ms per megapixel a frame, live 0.59. On his screen that is about 9 ms against 3; 165 Hz allows 6.
- The measuring tool (tools/perf.mjs) can miss programs when one is very slow: it waits only 3 s for the next. 7 s finds them all.
- Speed in each kind of weather, Chrome and WebKit, and a real phone: not measured or tried yet.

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

- The lake's dock with values on the handles (claude/zealous-mcclintock-0cce0f)
- Northern lights and clouds as one sky (claude/day-view-smooth-a5c70b)
- Time control sketches, not saved in git (worktrees eloquent-wozniak-a1f85a and frosty-jackson-339cab)
- Day view as a desktop wallpaper (docs/wallpaper-plan.md)

## Changed after your two recordings (23 December)

- **The black hole forms inside the ring.** Hold the sun on the front page. The sun's light reddens and goes out from the
  middle, what is behind bends round the hole, and the near side of the ring passes in front of it.
- **The light around the hole stays lit on the way back.** It used to go out for half a second before the ring returned.
- **The light on the clouds no longer flips.** Kiruna, 23 December, drag from 23:30 to 23:45: the moon passes straight behind you there.
  The same for the trees and the camp with the sun behind you.
- **Bushes and ferns at the camp.** They are lit from the side the sun is on, shine along the top against it, and throw shadows
  away from it. Try June 24 at 04:31 and 05:15, and September 20 at 07:40.
- **Look around.** The button at the bottom right of the day view stops the time. Drag to turn and look up, scroll or pinch to zoom,
  point at an animal when zoomed in and it is named. Done or Escape goes back.
- **The rocks and the log to the west.** One shelf of rock that you stand on, with one edge to the lake, two boulders that stand
  clear of the water, and the old pine, now snapped and hollow, lying on the rock. Look west in summer, by moonlight and in winter.
- **The sun follows your hand.** Day view, Quito: pull the sun to the right and it goes to the right.
- **Phone width: touching the sun no longer breaks the page.** Only the built site had this fault, not the preview.
