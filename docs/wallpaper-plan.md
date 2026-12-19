# The day view as a desktop wallpaper: plan

Written 2026-12-19, before anything is built. It covers what the wallpaper would be, which apps can show it, what the day view does today that helps or gets in the way, what it costs to draw, what has to be built, and what must be tried out first. Nothing here is built yet.

## 1. In short

- **It can be done with what we have.** `<solvarv-day>` already fills a screen, follows the clock with `now`, takes live weather with `live`, and holds itself to 30 pictures a second. A wallpaper app shows a web page behind the desktop icons, so the wallpaper is a bare page with that one element on it.
- **Windows first, through two apps:** Lively Wallpaper (free) and Wallpaper Engine (about 5 euro on Steam, with a workshop to publish in). Both run the page in Chromium.
- **One page, three ways to hand it out:** a page on solvarv.xyz that an app can point at, a zip for Lively, and a Workshop item for Wallpaper Engine.
- **The cost is small on the RTX 4070:** about 2 ms of graphics time a frame on a clear day at 3440×1440, about 7 ms on a night with northern lights (section 4).
- **The work is in running all day, not in the picture:** a frame rate to choose, stopping when the app says the wallpaper is covered, coming back right after hours asleep, a clock in the shaders that jumps once an hour, and a place that has to be typed in because no wallpaper app can ask where you are.
- **Three things are not known and need a short trial each before the build** (section 7): whether Wallpaper Engine loads our module scripts from a local folder, what frame rate and pause behaviour Lively really gives at 165 Hz, and how the picture sits at 21:9 under icons and a taskbar.

## 2. The apps that can show it

| App | Platform | Engine | Takes a URL | Takes a local folder | Settings for the user | Tells the page to stop |
| --- | --- | --- | --- | --- | --- | --- |
| Lively Wallpaper | Windows | WebView2 (current Edge); CefSharp as an add-on | yes | yes, served as `https://<hash>.localhost/` | yes, local folder only | yes, if asked for |
| Wallpaper Engine | Windows | CEF (Chromium, version not published) | not found in the docs | yes, loaded as `file:///` | yes | yes |
| Plash | macOS | WebKit | yes | yes | custom CSS and JS only | no |
| Hidamari, KDE plugins, wewa | Linux | WebKitGTK or QtWebEngine | yes | yes | no | varies |
| Phones | Android, iOS | | no | no | | |

### Lively Wallpaper

- Free, GPL-3.0, about 20 000 stars. Since version 2.2.0.0 it uses WebView2, which is the Edge that is already on the PC, so WebGL2 and everything else we use is there. Lively sets no flag that turns the graphics card off.
- **A URL** works as a wallpaper as it is. A URL wallpaper gets no settings panel: in the source, settings are only handed to local wallpapers.
- **A local folder** is served from an `https://…localhost` address, so module scripts and `fetch` to the weather should work as on the site. This is read from the source, not tried.
- **Settings:** a `LivelyProperties.json` beside the page, with `slider`, `textbox`, `dropdown`, `checkbox`, `color`, `button`, `label` and `folderDropdown`. Lively calls `livelyPropertyListener(name, value)` once for each at load and again on every change.
- **Pausing:** it pauses when another app is fullscreen or covers the screen, optionally when another app has focus, on battery, over remote desktop, and always on the lock screen. It pauses by freezing the process that draws. **The page's script keeps running**, so the page has to stop its own work. Lively calls `livelyWallpaperPlaybackChanged({ IsPaused })` when the wallpaper asks for it with `--pause-event true`.
- **Frame rate:** there is no cap. The page gets whatever WebView2 gives, which at 165 Hz is not confirmed.
- **Screens:** one wallpaper for each screen, one stretched over all, or the same on all.
- **Mouse:** passed on only while the desktop has focus. The keyboard is off unless turned on, and turning it on hides the icons.
- **Handing out:** "Export Lively .zip" in the app, and drag the zip in to install. No submission process for the app's gallery was found.
- **A caution.** The author left on 2026-10-02 and handed the project to a company, Sketches srl. The build in the Microsoft Store (2.6.1.0) is now ahead of the public source (2.2.1.0), and an open issue says it sends analytics. The GitHub installer is the one whose source can be read. Worth saying which one we tested with, and worth watching.

### Wallpaper Engine

- On Steam, 4.99 euro. The Android app takes no web wallpapers: they run on Windows only.
- **Loading:** the wallpaper is a folder, loaded as `file:///`. Files outside the folder are blocked; requests to the web are not. The docs tell Vite users to import the built `dist` folder. **They say nothing about module scripts**, which an ordinary Chromium refuses to load from `file:///`. This is the first thing to try (section 7).
- **Settings:** properties defined in the editor (`slider`, `bool`, `combo`, `textinput`, `color`, `file`, `directory`), handed to `window.wallpaperPropertyListener.applyUserProperties(properties)`, read as `properties.name.value`. Only what changed is sent.
- **Frame rate:** the user's choice arrives as `properties.fps` in `applyGeneralProperties`. The docs say outright that Wallpaper Engine does not hold a web wallpaper to it: the page must.
- **Pausing:** `setPaused(true)` and `setPaused(false)`. While paused, frames and timers are held, but workers and answers from the network still arrive. "Stop (free memory)" unloads the page without a word.
- **Other limits:** `devicePixelRatio` is 1 (2 in one quality setting), no keyboard, no iframes, and `localStorage` is shared by every web wallpaper on the same screen, so our keys need a prefix.
- **Workshop:** published from the editor's menu, and published again to update. Under 1024 MB. Every file in the folder is uploaded, so the folder must hold the build and nothing else. No rule was found against a wallpaper that asks the web for weather.

### macOS, Linux and phones

- **Plash** (macOS, free, now closed source): takes a URL or a local site, on one screen. It marks the page with the class `is-plash-app`. It has no way to ask for a place and no plan for one. Its engine is WebKit, where WebGL2 exists since Safari 15; nobody has shown our page in it.
- **Linux:** Hidamari on GNOME is maintained, but says hardware acceleration does not work on Nvidia with Wayland. The KDE plugins are small or stale, and one report has WebGL drawing black because Plasma starts its web engine with the graphics card off. Not a first target.
- **Phones:** not possible on iOS. On Android only with an app of our own around a WebView.

### A host of our own

A small program that puts a WebView2 window behind the icons is still possible, but Windows 11 24H2 changed how the desktop's windows are stacked, Lively had to be rewritten for it in July 2025, and it still has open reports of failing to attach on 25H2. This is not worth owning while two apps do it for us.

## 3. What the day view does today

Read from the code on `main` at `921d3b1`.

**What already fits**

- **Full screen:** the demo's code sample already makes one with `--solvarv-height: 100svh` and `--solvarv-radius: 0` (`demo/demo.ts:651`). The shaders take the picture's width as `uWide`, so no aspect is built in.
- **The clock:** with `now` the time is read from the real clock every frame (`rest` in `src/day.ts`), and without `date` the day is today, so midnight needs nothing.
- **Weather:** with `live` it asks Open-Meteo every quarter of an hour and NOAA for the storm (`src/live.ts`), sends no referrer and no cookies, and rounds the place to about a kilometre. With no answer it draws weather made up from the date, so it works offline.
- **Frame rate:** a picture that only moves by itself (water, clouds) is held to 30 a second whatever the screen can do, and 60 while something is on its way (`Loop` in `src/gl.ts`, `REST` and `FULL` in `src/pace.ts`). So it does not draw 165 times a second today.
- **Too heavy for the card:** the picture is drawn less sharp in steps down to half, when frames are late and the card was busy (`src/pace.ts`). The canvas is at most 9 megapixels, and 3440×1440 is 4.95.
- **Graphics lost:** after sleep or a driver restart the picture builds itself again, and moves to a shared context if its own does not come back in 1.5 s (`src/picture.ts`).
- **The text on the picture** (sunrise, sunset, the time) are parts, `times` and `time`, so a page can hide them with CSS and no change to the element.

**What gets in the way**

- **The time zone** defaults to `Europe/Stockholm`, not to the computer's (`src/element.ts:145`). The wallpaper page must set it from the system.
- **The place** defaults to Stockholm. The demo asks the browser where it is (`demo/find.ts`); no wallpaper app lets a page do that.
- **Dragging** sets the time and it stays there (`#held` in `src/day.ts`). On a desktop, where Lively passes the mouse on, one stray drag would leave the wallpaper showing the wrong time for good. `touch` turns it off, but only from a subclass.
- **The clock in the shaders** starts again every hour: `uTime` is `(now / 1000) % 3600` (`src/picture.ts:319`) and the scenes use it in waves with uneven periods (`src/scene-day.ts:105-184`). So the water and rain take a small jump once an hour. Nobody sees it on a web page. On a wallpaper it happens 24 times a day.
- **How far the wind has carried the clouds** (`#drift`, `src/day.ts:507`) grows without end. After days of running it is a large number in a 32-bit float in the shader, and the clouds would start to move in steps. Not measured, but it follows from the code.
- **Stopping:** the picture stops drawing when it is scrolled out of sight, and never otherwise. It does not look at whether the page is hidden. On a wallpaper nothing scrolls, so it would draw all day, also under a maximised window, unless the app stops it or tells us to.
- **Standing still:** with `calm`, or when the system asks for less motion, it draws once and stops. Then the time stops too, since the clock is only read while drawing. A wallpaper at rest needs something that wakes it each minute.
- **After a long pause** the time glides to where it should be, on a spring, as it does when a time is asked for. After a night asleep that is a few seconds of the whole day running past. Nice once, maybe not every morning.
- **The frame rate has no setting.** 30 and 60 are constants.

## 4. What it costs to draw

Measured 2026-12-19 with `npm run perf -- --no-base --only frames`, in headless Firefox on the RTX 4070, in a window 3440 wide. Another session's headless browsers were running at the same time, so take these as rough.

| Scene | Graphics time, ms per megapixel | For one 3440×1440 frame | Share of the card's time at 30 a second | At 10 a second |
| --- | --- | --- | --- | --- |
| Clear day | 0.36 | 1.8 ms | 5 % | 2 % |
| Heaped clouds | 0.37 | 1.8 ms | 5 % | 2 % |
| Rain and gale | 0.37 | 1.8 ms | 5 % | 2 % |
| Northern lights | 1.34 | 6.6 ms | 20 % | 7 % |

The last three columns are worked out from the first, not measured. What they leave out:

- **The wallpaper apps run Chromium, not Firefox.** Both draw through the same Direct3D layer on Windows, so the card's work should be close, but it is not measured there.
- **Memory on the card:** the picture keeps four or five full-size sheets at 8 bytes a pixel, about 40 MB each at 3440×1440, so around 200 MB. Worked out, not measured.
- **A second screen** with its own copy of the wallpaper is a second picture and a second cost.
- **A weak or built-in graphics card** is another matter. The picture gets less sharp by itself, but the lowest step is half, and the northern lights at half sharpness on a laptop is not tried.
- **Starting up:** the shaders take about a second each to build. Chromium builds them on the side, so the freeze Firefox has should not show, but the picture comes a few seconds after the desktop does.

## 5. What to build

### The page

A new page, `wallpaper/index.html`, added to the demo build beside `clock/` and `lines/` (`vite.config.ts`), so it is deployed to `solvarv.xyz/wallpaper/` with the rest. It holds one `<solvarv-day now live>` over the whole window, a black background, no scrollbars, no menu, and a small script, the adapter below. The demo build already writes relative paths (`base: "./"`), so the same files work from a local folder.

### The adapter

One small module that reads settings from wherever they come and sets attributes on the element:

- **From the address**, for a URL wallpaper and for Plash: `…/wallpaper/#lat=59.33&lon=18.07`. After the `#`, not after a `?`, so the place is never sent to the server.
- **From Lively:** `livelyPropertyListener(name, value)`.
- **From Wallpaper Engine:** `wallpaperPropertyListener.applyUserProperties` and `applyGeneralProperties`.
- **The time zone** from the system, `Intl.DateTimeFormat().resolvedOptions().timeZone`.

It also takes the two apps' pause calls (`setPaused`, `livelyWallpaperPlaybackChanged`) and the page's own `visibilitychange`, and passes them to the element as one thing: stopped or not.

### The settings

| Setting | Kind | Default | Note |
| --- | --- | --- | --- |
| Latitude, longitude | text | none: asks to be set | See "The place" below |
| Live weather | on or off | on | Off draws weather made up from the date, and asks the web for nothing |
| Northern lights | live, made up, or off | live | Off also saves the heaviest scene |
| Pictures a second | slider, 5 to 60 | to be chosen by eye | Wallpaper Engine sends its own, which wins there |
| Sharpness | slider, 50 to 100 % | 100 % | For weak cards |
| Times on the picture | on or off | off | Sunrise, sunset and the clock, the `times` and `time` parts |
| Still picture | on or off | off | Draws once a minute. Follows the system's "less motion" too |

### Changes to the element

Each is small, and each is also good for a page that leaves the element open for hours.

1. **A frame rate that can be set**, in place of the constant 30, as an attribute or property on the picture.
2. **A way to stop and start from outside**, and stopping by itself while the page is hidden.
3. **A wake each minute** while it stands still with `now`, so a still picture keeps the time.
4. **Dragging that can be turned off from outside**, or that lets go and returns to now after a while. For the wallpaper: off.
5. **A shader clock that does not jump:** either a much longer round, or periods chosen so the round ends where it began.
6. **Clouds' drift kept small:** wrapped at a distance where the pattern repeats, as the camera's turn already is (`#look`).
7. **Coming back after a long stop:** past some gap, go straight to now and do not glide.

Numbers 5 and 6 touch the shaders, so they go through `npm run perf` and a look in Firefox, as `docs/performance.md` says.

### The place

No wallpaper app gives a page the user's position, and every weather wallpaper found asks for coordinates by hand. So:

- Two text fields, latitude and longitude, in the app's settings.
- Until they are set, a guess from the system's time zone (the demo already has a list of places with zones, `demo/places.ts`, which would need to grow), with a line of text on the picture saying where it thinks it is and how to change it.
- For the URL form, the demo's place search could make the link: pick a place on the site, copy the wallpaper address.

### Where things sit

Icons lie over the left side and a taskbar 48 pixels high over the bottom. The lower third of the picture is lake and shore, so the taskbar covers water. The times stand at 64 % of the height and the sun's path above that, clear of the taskbar. What to look at in the trial: whether the shore and the reeds end up behind icons, how the picture is cut at 21:9 against 16:9, and a screen turned on its side.

### Packages

- **Lively:** the built folder with `LivelyInfo.json` (title, description, author, licence, `Type` web, `FileName` `index.html`, `Arguments` `--pause-event true`) and `LivelyProperties.json`, zipped.
- **Wallpaper Engine:** the built folder imported in its editor, which writes `project.json`; the properties are then added there. A preview picture is needed.
- A script in `tools/` that makes both from one build, so the three forms never drift apart.

## 6. Risks

| Risk | How likely | What it costs | What to do |
| --- | --- | --- | --- |
| Wallpaper Engine will not load module scripts from `file:///` | not known | No Wallpaper Engine form until fixed | Try first. If so, build the wallpaper as one plain script |
| The page draws all day under other windows | certain without work | Card and battery used for nothing | Take the apps' pause calls; do not trust the browser to notice |
| The picture takes time from a game | low: both apps pause for fullscreen | Lower frame rate in the game | Check with a game running, windowed too |
| Hourly jump and stepping clouds | certain and likely | Looks broken after a while | Changes 5 and 6 |
| Lively's new owner, and a Store build that is not the public source | here now | We point people at an app we cannot read | Test and name the GitHub build; keep the URL form, which needs no particular app |
| Open-Meteo's terms | to be read | Its free service is for non-commercial use and asks to be named | Read the terms before the Workshop item; name it in the description |
| Many wallpapers asking for weather | low | Each asks from its own address, four times an hour | Nothing now. The quarter-hour rule is already in `src/live.ts` |
| Weak graphics cards | not known | A hot laptop and a bad review | The sharpness and frame rate settings; northern lights off; a trial on the built-in AMD card of this PC |
| Burn-in on OLED screens | low | The horizon and shore never move | The sky changes all day; say nothing more, but do not add fixed bright text |

## 7. To try before building

Each is an hour or two and needs no new code beyond a throwaway page. They decide the shape of the build.

1. **Lively with the page we have.** Point Lively (the GitHub installer) at the demo's full-screen day on solvarv.xyz. Look at: does it draw, how many pictures a second does the page get on the 165 Hz screen, what Task Manager says the card is doing, what happens under a maximised window and a fullscreen game, and after sleep.
2. **Wallpaper Engine with a built folder.** Import `site/` from `npm run build:demo`. Does a module script load from `file:///`? Does the weather arrive? If modules fail, build the page as one plain script and try again.
3. **The picture on the desktop.** A screenshot at 3440×1440 and one at 1920×1080 with icons and the taskbar over it, to judge where things sit.
4. **A day of running.** Leave it for 24 hours in one of the apps and look for the hourly jump, stepping clouds, growing memory, and whether it is still on time.
5. **The built-in card.** The same page with the app set to the AMD card, for a number from a weak one.

Wallpaper Engine has to be bought for the second, and both apps installed on this PC. Those are the user's to do.

## 8. Order of work

1. The trials above.
2. The changes to the element (section 5), each with its test, behind attributes so nothing else on the site changes.
3. The page and the adapter, deployed to `solvarv.xyz/wallpaper/`. From here it is usable in Lively and Plash by address.
4. The Lively zip, with settings.
5. The Wallpaper Engine item, with settings, and the Workshop page.
6. Later, if wanted: a second screen that looks another way round the horizon, so two screens make one wide view; Plash tried on a Mac; a place picker on the site that writes the wallpaper address.

## 9. For the user to decide

- **Which form first:** the address on solvarv.xyz (least work, no settings panel), Lively, or Wallpaper Engine (the widest audience, costs 5 euro to try, needs a Steam account to publish).
- **Whether the mouse does anything.** This plan says no.
- **Whether the times are written on the picture** by default. This plan says no: the desktop has a clock.
- **A name** for it in the apps' lists.

## 10. Other work that touches this

Open on other branches on 2026-12-19, none merged here: waves and small clouds (`claude/elated-mcnulty-a79b24`), storm films and the lights with the clouds (`claude/day-view-smooth-a5c70b`), one shared context and noise from a texture for Firefox (`claude/funny-swartz-16ef36`), and the lake's dock in the demo (`claude/zealous-mcclintock-0cce0f`). The Firefox branch changes how pictures share a context, which is next to the changes in section 5, so those should start from wherever it lands.

## 11. Sources

Read on 2026-12-19.

- Lively: [repository](https://github.com/lively-community/lively), [the hand-over](https://github.com/lively-community/lively/discussions/3294), [Store build and source](https://github.com/lively-community/lively/issues/3353), [web player](https://github.com/rocksdanister/lively/wiki/Web-Player), [settings and callbacks](https://github.com/rocksdanister/lively/wiki/Web-Guide-IV-:-Interaction), [system data and the pause event](https://github.com/rocksdanister/lively/wiki/Web-Guide-V-:-System-Data), [performance and pausing](https://github.com/rocksdanister/lively/wiki/Performance), [Store and installer](https://github.com/rocksdanister/lively/wiki/Differences-Between-Distributions), [the zip](https://github.com/rocksdanister/lively/wiki/Lively-Wallpaper-File). How local folders are served, the pause by freezing the process and the 24H2 change are read from the source on the `core-separation` branch.
- Wallpaper Engine: [overview](https://docs.wallpaperengine.io/en/web/overview.html), [the environment](https://docs.wallpaperengine.io/en/web/first/environment.html), [the listener](https://docs.wallpaperengine.io/en/web/api/propertylistener.html), [properties](https://docs.wallpaperengine.io/en/web/customization/properties.html), [frame rate](https://docs.wallpaperengine.io/en/web/performance/fps.html), [getting started and the Workshop](https://docs.wallpaperengine.io/en/web/first/gettingstarted.html), [Steam page](https://store.steampowered.com/app/431960/Wallpaper_Engine/).
- Plash: [site](https://sindresorhus.com/plash), [no geolocation](https://github.com/sindresorhus/Plash/issues/158). Linux: [Hidamari](https://github.com/jeffshee/hidamari), [WebGL black in Plasma](https://discuss.kde.org/t/problem-using-plasma-wallpaper-plugin-with-qtwebengine-and-webgl/15478).
- Browsers: [Chromium on covered windows](https://chromium.googlesource.com/chromium/src/+/master/docs/windows_native_window_occlusion_tracking.md), [CEF and covered windows](https://github.com/chromiumembedded/cef/issues/4377), [`requestAnimationFrame`](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame), [WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices).

**Not confirmed by anything read:** Wallpaper Engine's Chromium version, and whether it loads module scripts or gives a place; the frame rate Lively gives a page at 165 Hz; whether `localStorage` lasts in Lively; WebGL2 in Plash and in the Linux apps; whether either app ever tells the page it is hidden through the browser's own `document.hidden`.
