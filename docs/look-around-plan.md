# Look around: hold the time, turn the camera, zoom in

Asked for by the owner on 23 December 2026: a way to lock the time in the day view, look around freely and zoom in on
things, as if one sat at the camp and watched birds. Session 1 is done and in the preview. The owner started sessions 2 and 3 the same day.

## What it is like when it is done

1. A button, "Look around", in the row under the day view. A press holds the time where it is. The water, the fire, the clouds and the
   animals go on moving.
2. Dragging then turns the camera, all the way round, and does not move the time. The picture goes with the hand and glides to rest.
3. The wheel, two fingers, or + and - zoom in, up to 8 times, towards the pointer. One can also look up and down, zoomed in or not.
4. The date, the text, the sun's handle and its path step aside. A small line says which way one looks, and there is a "Done" button.
5. Done, or Esc, zooms out, lets the camera go back softly, and dragging moves the time again. The time is still what it was.
6. Pointing at an animal while zoomed in says what it is: "Osprey", "Whooper swan". No points, no lists, no sound.

Not in the first version: walking about, and saving pictures.

## What is known

- The way the camera looks (`src/gaze.ts`, `#look` in `src/day.ts`) is already apart from the time. Dragging moves the time in `ready()` in
  `src/day.ts`.
- Zoom was tried on the branch `claude/look-around-zoom-trial`. Nearly everything is worked out for each pixel, so it is drawn anew and sharp.
  `uFrame` says which part of the picture is seen; `vAt` stays a place in the whole picture, and every read of a picture under this one goes
  through the frame. `uPixel` is divided by the zoom.
- The trial is a sketch. It does it by replacing text in the shaders, and these are wrong in it:
  - What the far shores' picture keeps at fixed places (`HIDDEN_AT`, `WATER_AT`) is outside the frame when zoomed in. The trial says the sun
    is never hidden.
  - Reflections, the sun's rays and the light of the fire read places outside the frame. They need something to fall back on.
  - Times, the sun's path, the handle and the moon's name are laid over the picture and do not follow the frame.
  - The mountains are read from a texture and are a little soft at 4 times. The nest and the osprey are too simple up close.
  - The speed of a zoomed picture and the building of the programs have not been measured.

## The work, in three sessions

### 1. The camera (first, alone; opus)
Owns `src/day.ts`, `src/gaze.ts`, `src/gl.ts`, `src/picture.ts` and the reads of pictures in `src/scene-*.ts` and `src/lights.ts`.
Its first commit is what the others build on, on `<solvarv-day>`:
- `peek(to: { turn?: number; up?: number; zoom?: number } | null)`: looks that way with the time held; `null` lets go. `turn` is 0 to 1 from north
  through east, `zoom` 1 to 8. `up` is the height of the middle of what is seen, in the whole scene and in picture heights: 0.5 has the water at
  the foot and the horizon at 0.36, and the top edge reaches 2.12 at most. It works without zoom too. A drag changes `up` by pixels / picture height / zoom.
- `peeking`: where it looks now, or null. The event `solvarv-peek` when that changes.
- `within(x, y)`: the animal at that place in the picture, or null, from the lists the birds and animals are already drawn from.
`within` answers `{ kind, x, y, size }`, and `kind` is a word such as "osprey" or "swan" (the type `Found` in `src/day.ts`).
Done when: zoom 1 draws the same picture as before, pixel for pixel; the faults above are gone; date, place and size can change while peeking;
no program takes over 1.5 s to build in Firefox; the first picture is no later than before; a frame zoomed in costs no more than 1.2 times one that is not.

### 2. Controls and names (after 1, beside 3; sonnet)
Owns `demo/lake.ts`, `index.html` and the day view's CSS, for the computer and the phone.
The button, dragging, wheel, two fingers, keys, Done and Esc, the line with the direction, and the names of animals. The page scrolls as
before when one is not looking around. Works by keyboard and with reduced motion. Tried in Firefox, Chrome and WebKit, and at a phone's size.

### 3. Animals up close (after 1, beside 2; opus)
Owns `src/birds.ts`, `src/wildlife.ts`, `src/swimmers.ts`, `src/insects.ts`, `src/scene-wild.ts`, `src/scene-swim.ts`, `src/scene-fen.ts`.
Osprey and nest first, then owl, woodpecker, swans, small birds and squirrel: feathers, eyes, feet that hold on, and movements worth watching.
The finer detail is drawn only when zoomed in. Nature only.

### The coordinating session
Merges one branch at a time, runs the full checks, measures on the owner's PC in Firefox at 3440 wide, and puts it in the preview on 5186.
Nothing goes to `main` without the owner's word.

## Rules for all three
Read `AGENTS.md`. Start from `claude/project-orchestration-prs-48175c`. Own branch, pushed after every working step, never `main`. No new dependencies. A changed
behaviour has a test that failed before. Only your own files; if another's has to change, ask the coordinating session.
Keep the camp, the hammock, the net, the rain fly and the straps.
