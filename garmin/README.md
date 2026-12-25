# solvarv for Garmin

The solvarv clock as a Connect IQ watch face, drawn after the web clock. It's a 24-hour dial with noon at the top and midnight at the bottom, and the day runs clockwise.

- **Glass:** the whole face is the sky overhead, out to the screen's edge, with no rings round it. Near the edge the sky goes dark, as toward a horizon.
- **The day's light:** a thin line at the screen's edge, on the darker outermost rim of the sky. It's orange near the horizon, gold toward noon and violet at night, coloured every ten minutes by how high the sun is then. Through twilight, from 6° below the horizon to 2° above, it fades from the thin violet night line into the full orange, in colour and thickness alike.
- **Sun:** a bloom on that line at the current hour. After sunset it is gone (on the web clock it stays as a dark ball, because there it is the handle you drag to change the time); its light lingers in the sky through dusk. Always-on mode shows it as a small dot while it is up.
- **Moon:** in the sky, where it really stands over you, as on the web clock: straight up is the middle of the glass and the horizon is near its edge, with east on the left, and it turns with the compass. It is lit from the side the sun is on, at today's phase. At night it is part of the sky, not laid on it: its dark side is the sky itself, its edge is soft, it lights the air round it (a thin moon hardly at all), and thin streaks of cloud cross it, lit by it. By day it is a pale shape in the blue. Behind cloud it isn't seen. In always-on mode it is a thin outline of its lit part.
- **Light in the sky:** a glow round the sun spills into the sky and goes round with it; after dark the moon has its own.
- **Seconds:** while the watch is awake, a light runs round just inside the day's light once a minute.
- **No labels on the rim:** the web clock writes the sunrise and sunset times and the hours 6, 12, 18 and 24 round its edge. The watch leaves them out so that the sky gets the room: the bezel has the hours, and the line under the time says what the sun does next.
- **Sky:** taken from the web clock's own shader, with N, E, S and W around it. While the watch is awake the letters turn with its compass, so N points north; the face is given the heading once a second, so they move in steps. Without a heading they stand with N at the top. It follows the weather the watch has from the phone: clear or partly cloudy, cloudy, rain, snow or mist, by day, at dusk and at night. Behind cloud the sun's light comes through soft.
- **Time and line:** the date sits over the time, with the temperature when the watch has the weather. The time is set in Familjen Grotesk, the web page's font, in plain white with no shadow: on the small sharp screen any shadow round the figures reads as a rim. The date and the line under it keep a very faint one. Under it, one line says what the sun does next: "sunset in 1 h 33 min", or in polar winter "no sun for 23 days".

| Midday | Dusk | Night |
| --- | --- | --- |
| ![](screenshots/venu3-day.png) | ![](screenshots/venu3-dusk.png) | ![](screenshots/venu3-night.png) |
| **Overcast** | **Rain** | **Snow** |
| ![](screenshots/venu3-overcast.png) | ![](screenshots/venu3-rain.png) | ![](screenshots/venu3-snow.png) |
| **Mist** | **Cloudy night** | **Always on** |
| ![](screenshots/venu3-fog.png) | ![](screenshots/venu3-night-cloudy.png) | ![](screenshots/venu3-always-on.png) |

## What comes from the web clock, and how

The web clock's glass is a live GPU shader, which a watch can't run. Instead, the glass is one of five pictures of it: night, dusk, golden hour, low sun and high sun. In the morning the light comes from the other side, so the watch draws the dusk and golden-hour pictures turned over. The face picks one by the sun's height. They were taken from the web clock held at set times in Stockholm, on days of new moon so that no moon is baked in, and with the shader's lamp light turned off: the watch adds that light itself, where the sun is at the moment. They are scaled to fill the screen, and a soft lens shading is added on top, darkest at the very rim where the day's light runs. The web clock has no weather of its own, so the cloudy skies are made from the same pictures: a warped noise lit on the side toward the light and shaded under, as the web clock draws its clouds, over each of the five. Rain, snow and mist are see-through pictures laid over a cloudy sky. `tools/make_assets.py` makes all of them, together with the sun bloom, the moon's phases and the fonts, from the captures in `tools/captures`, once for each size of screen. Its docstring says how they were taken.

The glass is packed by the compiler, which turns it into the watch's 16-bit colours when the app is built. The see-through pictures (the sun, the glows, the moons, the weather) are packed as png, and the watch turns them into its colours as it loads them; the compiler would coarsen their soft edges. Packed as png, the glass would make the store package five times bigger, since each watch's app carries its own copy and png does not compress further. `GLASS_PACKING` in `make_assets.py` switches it back.

The rest is drawn on the watch:

- **The sun is worked out on the watch** (`source/Sun.mc`). It uses the same Astronomical Almanac formula as `src/sun.ts`, at the watch's last known position, so it works without the phone or the weather feed. Sunrise and sunset come from the hour angle, refined a few times. Checked against `src/sun.ts` for every day of 2026 at eight places from the equator to Svalbard and McMurdo, they agree within 0.6 min. The exception is one grazing night a year far north or south, where the sun only just dips under the horizon around midnight. There a sunset can fall at 23:59 on the web and 00:10 here, which is within the formula's own precision.
- **The text line** is `sunAhead` from `src/clock.ts`, including "sun back tomorrow", "no sun for N days" and "sun up for N more days".
- **Position**: the watch's last known position first (from the current activity, or from the last GPS fix of any activity, which needs the Positioning permission), then the weather feed's, then the last one it saved. It is saved again only when it moves. Until it has one, the line says "waiting for a position". Debug builds use Stockholm (see `source/Debug.mc`), so the simulator shows the same face wherever it says it is.
- **Cost:** the glass and the day's light are drawn once a minute into an off-screen bitmap. Each redraw only adds the light, the sun, the seconds and the text. The glow is a see-through picture, not layers of faint shapes: the 16-bit screen rounds a pile of faint layers off toward green.
- **Always-on mode** (AMOLED): the day's light as a thin line, the sun as a small dot, the date, the time in outline and the line under it. It redraws once a minute and moves everything 3 px in a four-minute round, so no pixel stays lit for long. In the simulator it lights about 5 % of the round screen on the Venu 3 and 6.6 % on a 360 px one, where the text takes more of the screen (Garmin's limit is 10 %), and Garmin's 24-hour burn-in check reports no burn-in on the Venu 3.
- **Font:** Familjen Grotesk is under the SIL Open Font License 1.1. The bitmap fonts in `resources-round-*/fonts` are made from it.
- **Weather:** `Weather.getCurrentConditions()`, read once a minute. Its condition picks the sky. A reading older than three hours is left out, and the face shows a clear sky.
- **Not carried over:** clouds that move, stars that turn, and pointing at the glass to name what is there. The compass letters turn once a second, not smoothly. Nor does the face lean with the watch: a watch face may not read the accelerometer (Connect IQ gives the Sensor module to apps, widgets and data fields only).

## Watches

Every round AMOLED watch with Connect IQ 4.2 or newer that can take png pictures, 44 of them, in five screen sizes: 360 px (Forerunner 265S, Venu 2S), 390 px (Venu 3S, vívoactive 5 and 6, Venu 4 41 mm, epix Pro 42 mm, Forerunner 170 and 570 42 mm, MARQ 2 and others), 416 px (Venu 2 and 2 Plus, epix 2, fēnix 8 and 9 43 mm, Forerunner 265 and others), 454 px (Venu 3, Venu 4 45 mm, fēnix 8 and 9 47 mm, Forerunner 965 and 970, MARQ 3 and others) and 466 px (fēnix 9 Pro 51 mm). `manifest.xml` has the full list. The face needs API 4.2 or newer, for the off-screen bitmap and the turned moon.

Seven are left out for now: the Forerunner 70, 165 and 165 Music, the Descent G2, the Instinct 3 AMOLED 45 and 50 mm and the Instinct Crossover AMOLED. They cannot take png pictures, and in the simulator their see-through pictures draw wrongly, with a box round the sun's glow and a dark disc round the moon. The Instinct Crossover also has real hands over its screen. They build and run, and adding their lines to `manifest.xml` brings them back.

### How the face follows the screen

The Venu 3's 454 px screen is the one everything was drawn for, and every other size is worked out from it, in `onLayout()` in `source/SolvarvView.mc` and in `screen()` in `tools/make_assets.py`. There are two measures. The sky grows with the screen (`scale`, the screen's width over 454): the glass, the moon, the light round the sun and the moon, and where the moon stands. The details grow only with the square root of that (`fine`): the size of the time, the date and the line under it and how far apart they are, the compass letters, the widths of the day's light and the seconds and how far they keep from the edge, the sun's bloom, the raindrops and snowflakes, and the always-on shift. All these screens have about 326 pixels to the inch, so a smaller screen is a smaller watch, and letters shrunk as much as the sky would be too small to read at a glance. On a 360 px screen the time is set at 82 px instead of 92, and the line under it at 20 px instead of 22. On 454 px both measures are 1 and the face is the Venu 3's, to the pixel.

Each size has its own pictures and fonts in `resources-round-<side>x<side>`, which Connect IQ picks by the watch's screen, and `make_assets.py <captures> <font> [side ...]` makes them from the captures at that size. A new round size needs only its side added to `SIDES` there. The glass is dithered into the screens' 16-bit colours, which would otherwise show its fall into dark toward the edge as rings. The sun, the glow and the moon are placed by their pictures' own size, so the code has no picture sizes in it.

## Build

You need the Connect IQ SDK and the device files from Garmin's SDK Manager (signing in to a Garmin account is required to download device files), Java 17 or newer, and a developer key. To make a key:

```powershell
openssl genrsa -out devkey.pem 4096
openssl pkcs8 -topk8 -inform PEM -outform DER -in devkey.pem -out developer_key.der -nocrypt
```

Keep the key out of the repository. On this machine the JRE and key are in `%USERPROFILE%\ConnectIQ`, and the SDK and device files are in `%APPDATA%\Garmin\ConnectIQ`.

```powershell
$sdk = "$env:APPDATA\Garmin\ConnectIQ\Sdks\connectiq-sdk-win-9.3.1-2026-12-07-7ab200325"
& "$sdk\bin\monkeyc.bat" -f monkey.jungle -d venu3 -o bin\solvarv.prg -y $env:USERPROFILE\ConnectIQ\developer_key.der
```

Add `-r` for a release build. A release build has no Stockholm fallback: until the watch knows its position, it shows the dial and the time with "waiting for a position".

## Run in the simulator

```powershell
Start-Process "$sdk\bin\simulator.exe"
& "$sdk\bin\monkeydo.bat" bin\solvarv.prg venu3
```

- **Always-on mode:** Settings → Display Mode → Always-On.
- **Burn-in check:** File → View Screen Heat Map.
- **Another position:** Settings → Set Position (try somewhere north of the Arctic Circle in December), with `STOCKHOLM` in `source/Debug.mc` set to false.
- **Another time, weather or heading:** set `AT` (minutes past midnight), `SKY`, `DAYS` (to move the date, for other phases of the moon) and `HEADING` in `source/Debug.mc` and build again. `DIM` shows always-on mode without waiting for the simulator to sleep. Release builds leave that file out.

## Checking a change

Two pictures of the same code are the same to the pixel when every scene is held at the same moment. So a change is checked by taking the same scenes before and after it and looking only at the ones that differ. `boat/local/compare.ps1` does that on this PC, and `boat/compare.sh` in a boat sandbox. Each copies both sides to a temporary folder, sets `Debug.mc` there for each scene (19 December 2026 in Stockholm), and takes every picture with a fresh simulator, so neither checkout is touched.

```powershell
powershell -File garmin\boat\local\compare.ps1                                   # origin/main against this checkout
powershell -File garmin\boat\local\compare.ps1 -Devices venu3 -Scenes day,aod     # fewer pictures
```

It takes six scenes (day, dusk, night, rain, always-on and always-on at night) on one watch of each size: the Forerunner 265S, vívoactive 5, Venu 2, Venu 3 and fēnix 9 Pro 51 mm. That is about 15 s a picture on this PC and 25 s in a sandbox, and pictures of a commit are kept, so `origin/main` is taken only once. The report says for each picture whether it is the same, differs or is new, and for each that differs it makes a picture of before, after and the changed pixels in red, dark red where the change is too faint to see. It also gives the share of lit pixels in each always-on picture, against Garmin's limit of 10 %. When all of them are the same, nothing needs looking at.

What the first round of sizes settled, with the measurements to check against:

- **Always-on:** 4.7 to 6.6 % of the screen is lit, most at 360 px.
- **App memory:** about 30 KB of the 124 KB a face gets, on every size (the simulator's status line).
- **Graphics pool:** the 416 px watches with 2 MB (Venu 2 and 2 Plus, D2 Air X10) are the tightest. Rain by day draws completely on them in the simulator.
- **Store package:** 40 MB for the 44 watches. Garmin gives no limit, but uploads over about 50 MB are said to fail.
- **Pictures and fonts:** `make_assets.py` makes the 454 px ones exactly as they are committed.

So a change needs only the checks it can touch:

| The change | Check |
|---|---|
| Any change | The store package builds (`-e`, about 3 minutes for all 44 watches). The comparison, which shows anything changed on the Venu 3 or another size by mistake. |
| Text, numbers or wording | The comparison with day and always-on. Look at the pictures that differ. |
| The sky, its light or its colours | The whole comparison. Look at the pictures that differ. |
| Always-on drawing | The comparison with both always-on scenes. Its lit share must stay under 10 %, and the simulator's heat map (File → View Screen Heat Map) should show nothing held in one place. |
| Pictures or fonts (`make_assets.py`) | The whole comparison, the store package's size, and the memory on the Venu 2 with rain by day. |
| A watch added to the manifest, at a size already there | The store package builds. One picture on that watch, as its own picture can cover the screen's edge. |
| A new screen size | Everything the first round did: its pictures and fonts, every scene, always-on, memory and the package's size. |

## Sideload onto a watch

1. Build a release `.prg` for your watch (`-d` with its device id, plus `-r`).
2. Connect the watch to the computer with its USB cable.
3. Copy the `.prg` into `GARMIN\Apps` on the watch.
4. Unplug the watch and choose solvarv as its face.

## Put it on the Connect IQ Store

1. Export the store package, signed with the same key (it must sign every later update too, so keep a copy of it somewhere safe):

   ```powershell
   & "$sdk\bin\monkeyc.bat" -f monkey.jungle -e -o bin\solvarv.iq -y $env:USERPROFILE\ConnectIQ\developer_key.der -r
   ```

2. Sign in at the Connect IQ developer site (apps.garmin.com/developer) with a Garmin account, and accept the developer agreement the first time.
3. Upload `bin\solvarv.iq`, and fill in the store page from `store/listing.md`, with the pictures in `store/`.
4. Garmin reviews it before it shows up in the store. A new version later is the same steps with a higher `version` in `manifest.xml`.
