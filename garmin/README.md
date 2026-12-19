# solvarv for Garmin

The solvarv clock as a Connect IQ watch face, drawn after the web clock. It's a 24-hour dial with noon at the top and midnight at the bottom, and the day runs clockwise.

- **Rim:** a thin line in the dark band between two bevelled bronze rings is the day's light. It's orange near the horizon, gold toward noon and violet at night, coloured every ten minutes by how high the sun is then.
- **Lamp:** a bloom on that line at the current hour. In twilight it is a hollow ring, and at night the moon takes its place, with its phase and seas, as on the web clock. The bronze rings and the band are lit toward it.
- **Light in the glass:** a glow round the lamp spills over the rim into the glass, the glass edge facing it glints, and the light comes out on the far side as a thin split ring. All of it goes round with the sun.
- **Seconds:** while the watch is awake, a light runs round the glass edge once a minute.
- **Labels:** the sunrise and sunset times are written along the band where they fall, as on the web clock, with the hours 6, 12, 18 and 24 where those leave room.
- **Glass:** the sky overhead, taken from the web clock's own shader, with N, E, S and W around it.
- **Time and line:** the date sits over the time. The time is set in Familjen Grotesk, the web page's font, raised off the glass by a soft shadow. Under it, one line says what the sun does next: "sunset in 1 h 33 min", or in polar winter "no sun for 23 days".

| High power | Always on |
| --- | --- |
| ![](screenshots/venu3-high-power.png) | ![](screenshots/venu3-always-on.png) |

## What comes from the web clock, and how

The web clock's glass is a live GPU shader, which a watch can't run. Instead, the glass is one of seven pictures of it: night, dusk, golden hour, low sun and high sun, and morning versions of dusk and golden hour with the light from the other side. The face picks one by the sun's height. They were taken from the web clock held at set times in Stockholm, on days of new moon so that no moon is baked in, and with the shader's lamp light turned off: the watch adds that light itself, where the sun is at the moment. A soft lens shading is added on top. `tools/make_assets.py` makes them, together with the sun bloom and the fonts. Its docstring says how to take the captures.

The rest is drawn on the watch:

- **The sun is worked out on the watch** (`source/Sun.mc`). It uses the same Astronomical Almanac formula as `src/sun.ts`, at the watch's last known position, so it works without the phone or the weather feed. Sunrise and sunset come from the hour angle, refined a few times. Checked against `src/sun.ts` for every day of 2026 at eight places from the equator to Svalbard and McMurdo, they agree within 0.6 min. The exception is one grazing night a year far north or south, where the sun only just dips under the horizon around midnight. There a sunset can fall at 23:59 on the web and 00:10 here, which is within the formula's own precision.
- **The text line** is `sunAhead` from `src/clock.ts`, including "sun back tomorrow", "no sun for N days" and "sun up for N more days".
- **Position**: the watch's last known position first (from the current activity, or from the last GPS fix of any activity, which needs the Positioning permission), then the weather feed's, then the last one it saved. It is saved again only when it moves. Until it has one, the line says "waiting for a position". Debug builds fall back to Stockholm, so the simulator shows a face before a position is set.
- **Cost:** the rim, labels and glass are drawn once a minute into an off-screen bitmap. Each redraw only adds the light, the sun, the seconds and the text. The glow and the time's shadow are see-through pictures, not layers of faint shapes: the 16-bit screen rounds a pile of faint layers off toward green, and draws a box round each figure of a blurred font.
- **Always-on mode** (AMOLED): the day's light as a thin line, the sun as a small dot, the date, the time in outline and the line under it. It redraws once a minute and moves everything 3 px in a four-minute round, so no pixel stays lit for long. In the simulator it lights about 4 % of the screen (Garmin's limit is 10 %), and Garmin's 24-hour burn-in check reports no burn-in.
- **Font:** Familjen Grotesk is under the SIL Open Font License 1.1. The bitmap fonts in `resources/fonts` are made from it.
- **Not carried over:** clouds that move, stars that turn, and pointing at the glass to name what is there.

## Watches

Built and run for the **Venu 3** and **fenix 8 47 mm**, both 454 × 454 AMOLED. It needs Connect IQ API 4.2 or newer, for the off-screen bitmap and the curved labels. Other round AMOLED watches should work after adding them to `manifest.xml`, but check them in the simulator first: the layout is in pixels for a 454 px screen.

## Build

You need the Connect IQ SDK and the device files from Garmin's SDK Manager (signing in to a Garmin account is required to download device files), Java 17 or newer, and a developer key. To make a key:

```powershell
openssl genrsa -out devkey.pem 4096
openssl pkcs8 -topk8 -inform PEM -outform DER -in devkey.pem -out developer_key.der -nocrypt
```

Keep the key out of the repository. On this machine the JRE and key are in `C:\Users\9914k\ConnectIQ`, and the SDK and device files are in `%APPDATA%\Garmin\ConnectIQ`.

```powershell
$sdk = "$env:APPDATA\Garmin\ConnectIQ\Sdks\connectiq-sdk-win-9.3.1-2026-12-07-7ab200325"
& "$sdk\bin\monkeyc.bat" -f monkey.jungle -d venu3 -o bin\solvarv.prg -y C:\Users\9914k\ConnectIQ\developer_key.der
```

Add `-r` for a release build. A release build has no Stockholm fallback: until the watch knows its position, it shows the dial and the time with "waiting for a position".

## Run in the simulator

```powershell
Start-Process "$sdk\bin\simulator.exe"
& "$sdk\bin\monkeydo.bat" bin\solvarv.prg venu3
```

- **Always-on mode:** Settings → Display Mode → Always-On.
- **Burn-in check:** File → View Screen Heat Map.
- **Another position:** Settings → Set Position (try somewhere north of the Arctic Circle in December).

## Sideload onto a watch

1. Build a release `.prg` for your watch (`-d` with its device id, plus `-r`).
2. Connect the watch to the computer with its USB cable.
3. Copy the `.prg` into `GARMIN\Apps` on the watch.
4. Unplug the watch and choose solvarv as its face.

## Put it on the Connect IQ Store

1. Export the store package, signed with the same key (it must sign every later update too, so keep a copy of it somewhere safe):

   ```powershell
   & "$sdk\bin\monkeyc.bat" -f monkey.jungle -e -o bin\solvarv.iq -y C:\Users\9914k\ConnectIQ\developer_key.der -r
   ```

2. Sign in at the Connect IQ developer site (apps.garmin.com/developer) with a Garmin account, and accept the developer agreement the first time.
3. Upload `bin\solvarv.iq`, and fill in the store page from `store/listing.md`, with the pictures in `store/`.
4. Garmin reviews it before it shows up in the store. A new version later is the same steps with a higher `version` in `manifest.xml`.
