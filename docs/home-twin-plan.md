# Home twin: project plan

Working name: **home twin**. A side project grown out of `<solvarv-window>`.

## 1. The product

Home twin turns a real home into an explorable 3D model, starting from its floor plan and later from photos and video, and runs plug-in "engines" on it. The first engine shows true sunlight in every room for any date. Later engines handle remodelling and a live link to the real home.

**Who it is for, in order:**

1. **The housing market.** Estate agents get a sunlit 3D plan to embed in a listing. Buyers can see for themselves which rooms get sun in December, and whether the balcony gets the evening sun. People planning a remodel can see what moving a wall or adding a window does to the light.
2. **Homeowners with smart homes**, later. The twin mirrors the home live: lights and sensors from Home Assistant, and where the robot vacuum is right now.

The product starts in the browser, so a listing can link to it. A desktop "PC simulator" build (Tauri or Electron around the same web app) comes later, when local hardware access matters for the live link.

## 2. The home format

Everything acts on one JSON document. The pipeline writes it, the editor corrects it, and the engines read it and leave their results beside it, never inside it. All lengths are in metres. Plan space is 2D (x right, y up on the drawing), and `north` says how plan space turns against true north. Each element records where it came from and how sure the pipeline is, so the editor knows what to ask the user to check.

```jsonc
{
  "format": "hometwin/0.1",
  "site": {
    "lat": 59.3293, "lon": 18.0686, "timeZone": "Europe/Stockholm",
    "north": 12.5,               // degrees clockwise from plan +y to true north
    "address": "…"               // optional, never required by an engine
  },
  "levels": [
    { "id": "L3", "name": "3rd floor", "elevation": 7.8, "height": 2.6 }
  ],
  "walls": [
    { "id": "w1", "level": "L3", "a": [0, 0], "b": [5.2, 0],
      "thickness": 0.3, "height": 2.6, "exterior": true,
      "source": "plan", "confidence": 0.92 }
  ],
  "openings": [
    { "id": "o1", "wall": "w1", "kind": "window",          // window | door | balcony-door | opening
      "offset": 1.1, "width": 1.4, "sill": 0.8, "head": 2.2,
      "facing": 182.5,           // derived: outward normal, degrees from true north
      "glazing": { "panes": 3, "transmittance": 0.7 },
      "source": "plan", "confidence": 0.8 }
  ],
  "rooms": [
    { "id": "r1", "level": "L3", "name": "Living room", "kind": "living",
      "outline": [[0, 0], [5.2, 0], [5.2, 4.1], [0, 4.1]],
      "walls": ["w1", "w2", "w3", "w4"] }
  ],
  "furniture": [
    { "id": "f1", "room": "r1", "kind": "sofa", "model": "catalog:sofa-3",
      "at": [2.0, 3.4], "rotation": 180, "size": [2.1, 0.9, 0.8] }
  ],
  "devices": [
    { "id": "d1", "room": "r1", "kind": "light", "at": [2.6, 2.0, 2.5],
      "link": { "system": "home-assistant", "entity": "light.living_room" } },
    { "id": "d2", "kind": "vacuum",
      "link": { "system": "valetudo", "map": "plan-transform:t1" } }
  ],
  "transforms": [
    { "id": "t1", "from": "vacuum-map", "matrix": [[a, b, tx], [c, d, ty]] }   // fitted from point pairs
  ],
  "surroundings": { "obstructions": [], "horizon": null },     // filled by later milestones
  "assets": { "textures": [], "splats": [] }                   // URIs, filled by the capture pipeline
}
```

An opening's `facing` can be derived from its wall, `north` and the side of the wall that faces outdoors. It is stored anyway, because it is the one number the sun engine needs and the one a user is most likely to want to check. Import and export go through IFC (IfcOpenShell) and glTF, so the twin can be handed to architects and other viewers.

## 3. The capture pipeline

Four stages. Each one writes the home format, so any stage can be done by hand instead.

**a. Floor plan → walls and openings.**

| Input | Tool | Maturity |
|---|---|---|
| CAD (DWG/DXF) | `ezdxf`, ODA File Converter for DWG | Mature. Layers vary by office, so wall and window layers have to be mapped. |
| BIM (IFC) | IfcOpenShell | Mature. Rare for flats on sale. |
| PDF or image (the usual listing plan) | Raster to vector: CubiCasa5k-trained models, RoomFormer (CVPR 2023) for room polygons; OpenCV for wall lines | Research grade. Good on clean plans, weak on stylised agent plans. Licences need checking per model. |
| Any plan | Vision LLM (Claude) reads room names, the scale bar or a written dimension, the north arrow, door swings | Good at reading, poor at exact geometry. Use it to label and to set scale, not to draw walls. |

In practice the first version is an **assisted trace**: the user drops the plan in as a background, the walls snap to detected lines, and the agent fills in names, scale and north.

**b. Photos or video → scale and textures.**

| Need | Tool | Maturity |
|---|---|---|
| iPhone or iPad with LiDAR | Apple RoomPlan (walls, doors, windows, furniture boxes as USDZ/JSON) | Mature, iOS only. The best single input there is: true scale, with openings already classified. |
| Camera poses from photos or video | COLMAP; GLOMAP for speed | Mature (BSD). Indoor white walls with little texture can fail. |
| Poses without COLMAP | DUSt3R/MASt3R, VGGT | Research. Strong on hard scenes. Non-commercial licences on some weights. |
| Gaussian splats | `gsplat` / Nerfstudio `splatfacto` (Apache 2.0) | Usable, moving fast. Avoid the original Inria code in the product: its licence is non-commercial. |
| Splats in the browser | Spark (three.js), GaussianSplats3D; SPZ format for compression | Usable. A whole flat costs a lot of memory on low-end laptops. |
| Phone apps that already do it | Polycam, Scaniverse, Luma | Mature consumer apps. Useful for import (PLY/SPZ/glTF) instead of building capture. |
| Planes and alignment | Open3D (RANSAC planes, ICP) | Mature. |

Splats are for looks. The geometry that engines use always comes from the walls in the home format. The splat is fitted to that geometry, not the other way round.

**c. The agent reconciles the two.** A Claude agent with tools: fit the photo point cloud to the traced walls (plane detection, then ICP); read the scale from a known dimension, a door (about 0.9 m) or the LiDAR; match photos to rooms; find windows the plan missed or got wrong. It never edits the model directly. It proposes changes with reasons and confidence scores ("window in the bedroom is 1.2 m wide in photos, 1.0 m on plan"), and the editor shows them as a list to accept or reject. Every proposal is logged, so a run can be reviewed and replayed.

**d. Correction editor.** A 2D plan editor, with a 3D view beside it: drag walls, place openings, set north by turning a compass over the plan or by aligning to a satellite view, and accept or reject the agent's proposals. Elements with low confidence are highlighted until a person has checked them.

## 4. Engines as plug-ins

An engine is a module that reads the home format and a time, and returns two things: layers to draw (light, heat, a path) and figures to show (a table, a chart). Engines never change the model; they only add to the result beside it. Each engine declares which fields it needs, so the editor can say "set north to see sunlight" instead of failing silently.

**Engine 1: true sun and moon light.** Built on the existing solvarv maths:

- `src/sun.ts`: the sun's position (the Astronomical Almanac's low-precision formula, about one arc minute), `solarDay`, sunrise and sunset, time zones and summer time. It has no dependencies and also runs on a server.
- `src/window.ts` (on the branch that adds `<solvarv-window>`, not yet on `main`): `compass()` reads a direction, `seen()` turns the sun's declination and hour angle into a direction relative to a window facing any way, `sunIn()` gives the spans of a day when the sun stands in front of a window, `patches()` gives the sunlit patch the glass throws on the floor, and `moonSky()` gives the moon's position.
- `src/scene-window.ts`: the shader. It traces one fixed box room analytically, which does not stretch to a whole flat. The home twin keeps the maths and the look (inks, sky, warm low sun) but draws on a general mesh renderer with shadow maps.

What the engine computes for each room and date:

- **Hours of direct sun**: sample the sun every 5 minutes; a minute counts when the sun is above the horizon, in front of at least one of the room's windows (`sunIn`) and not blocked by its reveal, a balcony above or the surroundings. Windows into the same room are merged, so overlapping minutes count once.
- **Sunlit floor area over time**, from the patch through each opening, clipped to the room outline. This tells "a slice of sun on the sill" apart from "the whole floor lit".
- **A year view**: hours of sun per room for each week, and the first and last day of the year when each room gets sun.
- Moonlight and twilight for the night view, already handled by the solvarv inks.

Engines planned after it: remodel (move walls and furniture, compare before and after), heat gain from the sun, live home (section 5), and the vacuum's path.

## 5. The live link via Home Assistant

**Reading first.**

- **Entity states**: the Home Assistant WebSocket API through `home-assistant-js-websocket` (mature, used by HA's own frontend): `subscribe_entities` gives lights, sensors, covers and media players as they change. Each device in the home format points to an entity id. The twin lights the lamps that are on, draws blinds as they are, and shows temperatures in rooms.
- **The vacuum**:
  - **Valetudo** (local firmware on rooted Roborock and Dreame robots): a REST API with a JSON map in layers (floor, walls, segments) and entities for the robot and the dock, plus MQTT. It is local, documented and stable. This is the best target.
  - **Stock Roborock**: Home Assistant's core Roborock integration (built on `python-roborock`) gives state and a map image. The community Xiaomi Cloud Map Extractor gives the map with calibration points. This goes through the cloud and is more fragile.
  - Alignment: the user clicks three or more pairs of points (dock, room corners) on the vacuum map and on the plan. The twin fits a 2D similarity transform and stores it in `transforms`. After that, the robot moves on the plan live.

**Control later**, behind these cautions:

- A Home Assistant long-lived token carries all the rights of its user, and HA has no scoped tokens. So the twin asks for a dedicated non-admin HA user, and control goes through an allowlist of entities and services that the owner sets.
- The token stays on the owner's machine (the desktop build or a local add-on), never on our servers. A twin shared for a listing never carries a live link.
- Locks, garage doors, alarms and ovens are left out by default. Every action that can be seen from outside needs a confirm step, and all of them go to a log the owner can read.
- Live data says when people are home, so it stays local and is not stored in the twin.

## 6. First milestone: the sunlit floor plan

**Scope.** Draw a floor plan or upload one and trace it; set north and the place; mark the windows; then see every room lit with true sunlight for any date and time, with a summary of hours of sun per room for that day and for the year. One level, no photos, no surroundings beyond an optional flat horizon. A result can be shared as a read-only link.

**Tech choices.**

- **Rendering**: three.js with WebGL2 (mature; WebGPU later), with shadow maps from the sun and the moon. The maths comes from `solvarv` as an npm dependency, and the solvarv inks are ported into the materials. Low-poly extruded walls in an isometric camera, so it looks like `<solvarv-window>` grown into a flat.
- **Editor**: a custom 2D editor in SVG, in TypeScript like the rest of the repo, with snapping, a compass to turn and an opening tool. tldraw and Konva were considered. tldraw needs a commercial licence, and both are general drawing tools, not plan tools. react-planner is unmaintained. The plan trace uses OpenCV.js in the browser to snap to wall lines; the agent's labelling is added in the next milestone.
- **Hosting**: a static site (Vite build on Cloudflare Pages). Plans are kept in the browser (IndexedDB) and shared links are stored as JSON in R2. No accounts and no server compute in milestone 1.

**Risks.**

- **Surroundings rule the real answer.** A south-facing flat on the second floor behind a seven-storey block gets little sun. Without obstructions the figure is "open sky" sun, which flatters the home. It must be labelled as such until milestone 2, or a listing would mislead buyers. There is a legal risk for agents too.
- **North and scale are often wrong on listing plans.** A satellite overlay to set north helps, and so does checking scale against a known door or a written area.
- **Plan reading** is the weakest link in the pipeline. Plan for a manual trace and treat detection as help.
- **Licences**: the original 3DGS code, MASt3R/DUSt3R weights and some plan-reading models are non-commercial. Use `gsplat` and COLMAP. Listing photos and plans belong to the photographer or agency.
- **Competition**: Matterport, Giraffe360 and the like own capture. The edge here is the engines (true light, remodel, live link), not the scan. Import their outputs rather than compete with them.
- **Scope**: the live home is the exciting part, and it is also the part that can swallow the project. It stays out until the light engine is in real use.

**Next three milestones.**

1. **Listing-ready sun.** Add surroundings: building footprints and heights from OpenStreetMap or national data (Lantmäteriet in Sweden), terrain from Copernicus DEM, balconies and the floor above. The agent reads uploaded plan PDFs (names, scale, north). The result can be embedded in a listing, with a printable sun summary.
2. **Photos and video.** RoomPlan and Polycam/Scaniverse import, COLMAP + `gsplat` on a GPU job service (Modal or RunPod), agent reconciliation, and splat textures in the viewer. Remodel v1: move furniture and walls and compare the light before and after.
3. **Live home, read-only.** A Home Assistant link (states on the twin), the Valetudo vacuum on the plan with point-pair alignment, and the desktop build to hold the token locally. Control with an allowlist comes after this, once the security model has been reviewed.
