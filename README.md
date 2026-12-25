# solvarv

Twenty-one web components that put your timestamps against the light that was outside. Five large ones drawn with WebGL 2, sixteen lines and panels in plain HTML and SVG. No dependencies, about 230 kB gzipped. *Solvarv* is Swedish for one lap around the sun.

See them move, and try them with your own dates, at [solvarv.xyz](https://solvarv.xyz).

| Component | What it shows |
| --- | --- |
| `<solvarv-year>` | Your year as a ring around the sun: noon faces in, midnight faces out, and every moment is a spark on it. The solstices and equinoxes are marked. Drag to turn it. `view="sky"` unrolls it into a flat map, `view="cells"` sums it up by week and hour. |
| `<solvarv-day>` | One day over a lake, seen by a camera that turns to follow the sun, with north, east, south and west where they really are: in winter it hardly turns, at midsummer it goes most of the way round. Drag across it to set the time. When it is dark the northern lights stand where a solar storm of a given strength puts them. Snow, leaves, clouds and birds are made up from the date and the latitude. |
| `<solvarv-moon>` | The moon as it is lit right now, with its real tilt and wobble. Drag to roll through the month. `view="year"` shows the moon of every day of the year. |
| `<solvarv-aurora>` | The northern lights over the same lake, at the darkest minute of tonight, as they would stand over a place in a solar storm of a given strength. `live` takes the strength measured last. |
| `<solvarv-earth>` | The Earth as it is lit right now, with the lights of its cities. Put people on it to see who is awake. Drag to turn it. |

The small ones:

| Component | What it shows |
| --- | --- |
| `<solvarv-when>` | A timestamp with its sky: a picture the size of the text, with the sun on its way or the moon as it was lit. Point at it, tap it or tab to it for a card with the whole day. |
| `<solvarv-daylight>` | How long the day is, to the second, how much that changed since yesterday, and the light of a whole year to drag along. |
| `<solvarv-team>` | Each person's day on your clock, with their working hours and the stretch when everybody has them. |
| `<solvarv-month>` | A month as a calendar, with each day's light, sunrise, sunset and moon. |
| `<solvarv-aurora-chip>` | One line: if the northern lights can be seen from a place tonight. |
| `<solvarv-weather-chip>` | One line: the weather right now, and how long the sun has left. |
| `<solvarv-gap>` | One line: when the sun is next up and through the clouds. |
| `<solvarv-sunset-chip>` | One line: how the next sunset will look, from the clouds high up and low down. |
| `<solvarv-stars-chip>` | One line: if tonight is a night for stars, from the dark, the clouds and the moon. |
| `<solvarv-uv>` | One line: the UV index now and where it is going today, over a small curve of the day. |
| `<solvarv-wind>` | One line: the wind by name, side and speed, with an arrow the way it blows. |
| `<solvarv-moon-chip>` | One line: the moon's name, how much of it is lit, if it is up, and when it is next full or new. |
| `<solvarv-golden>` | One line: the golden hour that is or comes next, and the blue hour next to it. |
| `<solvarv-zone-chip>` | One line: the time at another place, the light there, and how far its clock is from yours. |
| `<solvarv-theme>` | Draws nothing. Writes the light outside, and a set of page colours that go with it, onto `<html>`, so the page can dim at dusk. |
| `<solvarv-favicon>` | Draws nothing. Makes the tab's icon the sky right now. |

And `dayCard()` from `solvarv/card` writes a picture of the day of a moment as SVG, for the image a shared link shows.

## Use it

```
npm install solvarv
```

```html
<solvarv-year id="year" for="day" lat="59.33" lon="18.07" timezone="Europe/Stockholm"></solvarv-year>
<solvarv-day id="day" lat="59.33" lon="18.07" timezone="Europe/Stockholm"></solvarv-day>

<script type="module">
  import "solvarv";
  document.querySelector("#year").moments = ["2026-12-14T23:41:07+01:00", Date.now()];
</script>
```

They are ordinary HTML elements, so the same tags go in Astro, Svelte, Vue and React 19. In React, import `solvarv/react` to get types for the tags, and write `moments={dates}`.

## Settings

All of them take `lat`, `lon` and `timezone` (an IANA name). Without them they show Stockholm. A value that cannot be used, such as `lat="200"`, counts as left out, and the console says so once. The same goes for a `time` that is not a date. Those that show today or now without a `date` or `time` of their own follow the clock, over midnight too.

**`<solvarv-year>`**

| Attribute | Default | |
| --- | --- | --- |
| `from`, `to` | what the moments cover, or the last year | Days, such as `2026-12-14` |
| `view` | `orbit` | `orbit`, `sky` or `cells`. The ring is one lap, so it shows the last 365 days |
| `selected` | the last day | The picked day |
| `for` | | The id of a `<solvarv-day>` that follows the picked day |
| `field` | `0.3` | How strong the light behind is, 0 to 1 |
| `dot` | `1.4` | Dot radius in px |
| `spin` | `4` | How fast the ring turns when left alone, degrees per second |
| `calm` | | Stands still until it is touched |
| `unit` | `moment\|moments` | The words for one and for more |

Set `moments` from script: dates, ms or ISO strings. `describe` takes a function that writes the label. `selection`, `summary` (`total` and `sunDown`) and `weeks` are there to read. `play(ms)` runs through the year and `stop()` stops it. `solvarv-select` fires when the picked day changes, with the day's sun and count in `event.detail`.

**`<solvarv-day>`** takes `date` (default today) and `time` ("17:30", or "noon" for when the sun is highest), or `now` to follow the clock. Without a time it rests a little before sunset. Drag across the picture, or use the arrow keys, to set the time: it stays where it is let go, until `time` is set again. `minute` is the minute on show, and `solvarv-time` fires with it (`minute`, `playing`, `held`) when it changes. `play(seconds, rounds)` runs through the day from the time on show, once around in `seconds` and slowest at sunrise and sunset, and ends where it began; give `Infinity` rounds to go on until `pause()`. `ceiling` is how high in the picture the midsummer sun goes, 0.5 to 0.97 (default 0.93): lower it when there is text at the top.

The first live picture takes some seconds where the browser builds its shaders one at a time, as Firefox does. Until then an image of your own can stand in, in the slot `still`: `<solvarv-day><img slot="still" src="lake.webp" alt=""></solvarv-day>`. It fills the picture at once, and fades away when the live one has been drawn with all that is in sight, or at the first press or key once there is a live one. Without WebGL 2 it stays until the first press or key, and then the plain drawing is there. Give the element its size with CSS, and have the image there before the script runs, or there is nothing to see until then. `<solvarv-aurora>` takes one too.

`kp` is the strength of the solar storm, 0 to 9, or `live` for the last one NOAA measured. Without it the storm is made up from the date, as the clouds are. When the sun is far enough down, the northern lights stand where that storm puts them over the place, and `sight` and `solvarv-aurora` are as on `<solvarv-aurora>`.

With `live`, today is drawn with the weather that is there now: the clouds, low, middle and high, the rain or snow that falls, the wind on the water, the snow on the ground, and the storm. Other dates keep the weather that is made up from the date: some of the grey days have rain, or snow in winter. A date's own weather is at its noon, and it goes over into the next day's little by little, halfway at midnight. Or set `weather` from script, such as `{ cloud: 0.8, rain: 2, wind: 9, direction: 270 }`, and every date is drawn with it. A full cover of low clouds leaves the sun as a pale spot. The kind of cloud follows the weather too: heaps that tower where the air rises hard (`cape`), a thunderhead with thunder and fog over the lake with fog (`code`, a WMO weather code, or a low `visibility`), and small clouds in rows where middle clouds leave some of the sky open. `solvarv-weather` fires when there is new weather.

By day there are birds, by the date and the latitude. Skeins of geese and cranes pass in spring, toward the pole, and in autumn, away from it: about the middle of April and the start of October at 59 degrees north, later in spring and earlier in autumn farther from the equator, and never between the tropics. Swifts hunt over the water in the low sun of summer mornings and evenings, and all year where it is warm all year. A gull crosses now and then, or a raven when the ground is white. None fly at night, in fog or in thunder, and few in rain. They fly by the clock, as the waves do, whatever time the picture shows.

Animals live in the trees where pines and spruces grow. By day red squirrels run down one pine, over the ground and up the next, great tits and chaffinches (bullfinches when the ground is white) flit between the boughs, a woodpecker drums, and hooded crows have the spruces on the near point. At night there are two owls, one by the camp and one on the point. They stay away in storms, thick fog and hard rain, and go by the clock too. In the warm half of the year there are insects as well, in dry weather without much wind: butterflies and bumblebees in the bushes, dragonflies over the shore and the reeds in summer, moths round the camp fire at night, and glow-worms in the grass about midsummer. What goes on the ground follows the plants up and down, and those in front hide its feet.

**`<solvarv-earth>`** takes `people` from script, a list of `{ name, lat, lon, timezone }`. Those with a time zone count as awake from 7 to 23, or the hours in `awake="8-18"`; the rest while the sun is up. `.awake` is the list of them. `time` holds it still at a moment, `spin` is degrees per second (default 3), and `lat` and `lon` say where it looks first (without them, where there is both day and night). `face(lat, lon)` turns to a place and `play(seconds)` runs through a day. The coasts, lakes and cities come from Natural Earth (public domain) and are a file of their own, 21 kB gzipped, that only loads where there is a globe. The colour of the ground, the clouds, the suburbs and the roads are made up. `tools/map.mjs` makes the file.

**`<solvarv-moon>`** takes `time`, a date and time, and `view`, `moon` or `year`. Below the equator it is shown the other way up. `phase` is there to read (`moment`, `age`, `lit`, `name`), `roll(ms)` rolls to a moment and `roll()` back again. `solvarv-moon` fires when the text under it changes. The seas and the largest craters are where they are on the real moon. The small ones are made up.

**`<solvarv-aurora>`** takes `kp`, the strength of the storm from 0 to 9, or `live` to get the last one measured from NOAA. Without either it is 4. It is the lake of `<solvarv-day>` under a clear sky, at the darkest minute of tonight, or at `time`. `sight` is there to read (`seen`, `dark`, `facing`, `above`, `needs`), and `solvarv-aurora` fires with it when something changes. Where the lights stand is a rule of thumb, good to a few degrees. Their shapes are made up, and clouds are not counted in. The form follows the storm and the hour as it does in the sky: still arcs on a quiet night, a breakup into folds and rays every few hours, mostly round midnight, then dim patches that pulse, and tall curtains with a red top all night in a strong storm. `auroraForm(kp, hours, night)` gives the form (`arc`, `band`, `curtains`, `corona` or `patches`) for a strength, the hours after the middle of the night, and a number for the night.

**`<solvarv-when>`** takes `time`, a date and time (default now). Put the text of the date inside it: the picture goes before it. `words` writes the light after it too, such as "2 h 40 min after sunset". `sky` is there to read (`part`, `altitude`, `light`, `moon`, `text`). The card opens on pointing, tapping and focus, and closes with Escape. Several in one list share one stop for the Tab key, and the arrow keys move between them.

```html
<solvarv-when time="2026-12-14T23:41:07+01:00">14 Dec, 23:41</solvarv-when>
```

**`<solvarv-daylight>`** takes `date` (default today). `daylight` is there to read: `daylight` in minutes, `change` in seconds since yesterday, `sunrise`, `sunset`, and `solstice` (`days` to it, and if it is the `longest`). `daylightOn(day, place)` does the same from script. Point along the year, drag it or use the arrow keys to read another day.

**`<solvarv-team>`** takes `people` from script, as `<solvarv-earth>` does, and `hours`, their working hours (default `9-17`). It is drawn in the visitor's own clock, or `timezone`, for the day in `date` (default today). Point along it, or use the arrow keys, to read everybody's time. `overlap` is the list of stretches when everybody works, as `{ from, to }` in ms, and `point(ms)` moves the line.

**`<solvarv-month>`** takes `month`, such as `2026-12` (default this month), and `selected`, a day. The week starts on the day the page's language starts it. `turn(n)` steps n months. `solvarv-select` fires when a day is picked, with its light and moon in `event.detail`. In the calendar the arrow keys move by day and week, Page Up and Page Down by month, and with Shift by year.

**`<solvarv-aurora-chip>`** takes `kp` or `live`, as `<solvarv-aurora>` does, and `time`. `chance` is there to read: `now`, `later` (after `dark`, a minute of the day), `light` (it never gets dark enough tonight) or `no` (the storm is too weak; `needs` is the Kp it takes). `solvarv-chance` fires with it when the answer is known or changes. Until NOAA has answered, the line says that it is looking, and `kp` reads 4. Without `kp` and without `live` there is no storm to speak of: the line only says what Kp it takes here, and no event fires. With `live` it also counts the clouds: under a sky that is four fifths covered or more the lights are "behind clouds". `chance.cloud` is how much is covered, 0 to 1, or null when it is not known. Set `weather` from script, `{ cloud: 0.9 }`, to give the clouds yourself.

**The six weather lines** all take `live`, which asks for the weather at the place, and `time`. Or set `weather` from script, with as much as you have: `{ cloud: 0.4, temperature: 3, wind: 9, gust: 14, direction: 315, uv: 2 }`. Until the weather has come they say that they are looking at the sky. What you leave out is not made up: a line that needs the clouds or the wind says "Weather unknown" without them, and `weather.given` lists what was handed in. Each has its answer to read, fires an event with it when it is known or changes, and has the same sums as a function that runs anywhere:

| Tag | Reads as | Event | Function |
| --- | --- | --- | --- |
| `<solvarv-weather-chip>` | `weather` | `solvarv-weather` | `weatherNow(place)` |
| `<solvarv-gap>` | `gap` | `solvarv-gap` | `sunGap(weather, ms, place)` |
| `<solvarv-sunset-chip>` | `sunset` | `solvarv-sunset` | `sunsetLook(weather, ms, place)` |
| `<solvarv-stars-chip>` | `stars` | `solvarv-stars` | `starNight(weather, ms, place)` |
| `<solvarv-uv>` | `uv` | `solvarv-uv` | `uvDay(weather, ms, place)` |
| `<solvarv-wind>` | `wind` | `solvarv-wind` | `windOf(weather)` |

- `<solvarv-gap>` counts the sun as through with half the sky or less covered. `gap.sun` is `out` (until `until`, ended by `clouds` or `sunset`), `later` (at `at`), `none` (clouds for a day) or `down` (it does not rise). `at` is null while the sun is out.
- `<solvarv-sunset-chip>` goes by a rule of thumb: middle and high clouds catch the light, low ones hide it. `sunset.look` is `vivid`, `fine`, `pale`, `clear` or `grey`, and `score` 0 to 1. Where the weather does not tell the low, middle and high clouds apart, `layers` is false and the line only says "a chance of". Without weather it says when the sun sets.
- `<solvarv-stars-chip>` wants the sun 12 degrees down. `stars.stars` is `many`, `some` or `none`, and `when` is `now`, `later` (from `dark`, which is when it gets dark, or when the clouds part after that) or `never`. Without weather it answers for a clear sky.
- `<solvarv-uv>` takes the index from the weather. An index given for now holds for the line, and the rest of the day follows it. Without one it is worked out from the sun's height and the latitude, and the line says so: "if it is clear" without weather, "by the sun and the clouds" with only clouds. It is a rule of thumb, not advice on health.
- `<solvarv-wind>` takes `unit`: `ms` (default), `kmh`, `mph` or `kn`. `wind.force` is the step on Beaufort's scale, 0 to 12.

**The three lines about the sun and the moon** fetch nothing and take `time` (default now). Each has its answer to read, fires an event with it when it changes, and two have the same sums as a function that runs anywhere:

| Tag | Reads as | Event | Function |
| --- | --- | --- | --- |
| `<solvarv-moon-chip>` | `moon` | `solvarv-phase` | `moonNow(ms, place)` |
| `<solvarv-golden>` | `golden` | `solvarv-golden` | `goldenHour(ms, place)` |
| `<solvarv-zone-chip>` | `zone` | `solvarv-zone` | |

- `<solvarv-golden>` counts the golden hour with the sun from 4 degrees under the horizon to 6 over it, and the blue hour from 6 under to 4 under. A day when the sun never comes over the horizon has no golden hour.
- `<solvarv-zone-chip>` takes the other place's `timezone`, and `name` for what to call it (default the city in the zone's name). `from` is your own zone, default the browser's. Without `lat` and `lon` the light is for about where the zone is. For a zone the list of places does not have, the light is not named and `zone.part` is null. A `timezone` that does not exist reads "Unknown time zone".

Four more sums have no line of their own, and run anywhere: `solarNoon(ms, place)` is when the sun is highest and how far that is from twelve, `shadowAt(ms, place)` how long a shadow is and which way it falls, `solsticeAhead(ms, place)` the days to the next longest or shortest day (`swing` is the minutes between the two, near 0 by the equator), and `lightSince(moment, now, place)` the sunsets, full moons and winters between two moments.

All nine lines share one clock that ticks once a minute, and only those on screen work anything out: one that was off screen catches up when it is seen. They are not live regions, so a screen reader reads them where they stand and is not told of each change.

**`<solvarv-theme>`** sets `data-sun` (`day`, `dawn`, `dusk` or `night`), `--sun-altitude` (degrees) and `--sun-light` (0 to 1) on `<html>`, and checks again every minute. With `scheme` it also sets `color-scheme` to dark when the sky is mostly dark, or with `scheme="dusk"` already as the sun sets. `solvarv-sun` fires when the part of the day changes. With `live`, or a `weather` set from script, it also sets `data-weather` (`clear`, `cloudy`, `rain` or `snow`), `--sun-cloud` (0 to 1) and `--sun-temperature` (degrees Celsius), and `solvarv-weather` fires when the weather is new.

It also writes colours for the page, made from your night, dusk and day and the height of the sun right now: `--sun-page`, `--sun-card`, `--sun-ink`, `--sun-soft` and `--sun-accent`, and `--sun-sky` and `--sun-horizon` for a sky. Text in ink reads at 7:1 or better on page and card, soft and accent at 4.5:1, at every height of the sun. With `glide` they change softly. `pageTones(altitude, inks)` gives the same colours from script.

```css
body { background: var(--sun-page); color: var(--sun-ink); }
html[data-sun="night"] .stars { opacity: 1; }
.photo { filter: brightness(calc(0.6 + var(--sun-light) * 0.4)); }
```

**`<solvarv-favicon>`** puts the sky in the page's icon and checks again every five minutes. It gives the page its own icon back when it is taken away.

Without `lat` and `lon`, the theme and the favicon show the visitor's sky. Where that is, is guessed from the time zone of their browser: no permission is asked, and nothing is sent. For the larger time zones it is the city they are named for. For the rest it is the longitude of the clock.

**`dayCard()`** runs anywhere, also on a server or in a build step, and returns SVG text, 1200 by 630 unless you give `width` and `height`. Turn it into a PNG with any SVG tool, such as resvg or sharp. What it is handed may come straight from the address of a page: `width`, `height`, `lat` and `lon` are read as numbers, also when they are text, and it throws when one is none or out of range. A `title` is read to 600 letters and a `where` to 200.

```js
import { dayCard } from "solvarv/card";

const svg = dayCard({
  time: post.date,
  title: post.title,
  where: "Stockholm",
  lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm",
});
```

It takes `locale`, `font` and `colours` (`night`, `dusk`, `day`, `ground`, `ink`) as well.

Visitors who have asked for less motion get still pictures. Without WebGL 2 each large component falls back to a plain drawing of the same data.

## Styling

The components draw in six colours. Set them as CSS custom properties on the components or anywhere above them. Any CSS colour works, and the light and the drawing follow when they change. Without them the colours follow the page's light or dark scheme, or the `color-scheme` you set on a component. `refresh()` draws again by hand.

```css
solvarv-year, solvarv-day {
  --solvarv-day: gold;
  --solvarv-surface: #0b0d14;
}
```

| Property | Default (light, dark) | |
| --- | --- | --- |
| `--solvarv-night` | `#5157bd`, `#7d83ee` | The colour of night |
| `--solvarv-dusk` | `#bf5a2c`, `#f0976c` | Dusk and dawn |
| `--solvarv-day` | `#8f6508`, `#f5d391` | Day |
| `--solvarv-ink` | `#1b1d2b`, `#f1f1f6` | Text and lines |
| `--solvarv-muted` | `#5d6076`, `#a3a6ba` | Quieter text and lines |
| `--solvarv-surface` | `#ffffff`, `#14161f` | What it is drawn on |
| `--solvarv-height` | | Height of the picture, on `<solvarv-year>`, `<solvarv-day>` and `<solvarv-aurora>`. Without it, the width sets it |
| `--solvarv-radius` | `14px` | Corner radius, on `<solvarv-day>` and `<solvarv-aurora>` |
| `--solvarv-clear-right` | `0px` | Room at the right edge of the window that the names around `<solvarv-year>` keep out of, for something fixed there |

Three inks are enough for a look of its own: the small components mix every other colour from them. [The showcase](https://solvarv.xyz/lines/) has eight sets to try. These three are made for dashboards and tools at work:

| | scheme | `--solvarv-night` | `--solvarv-dusk` | `--solvarv-day` | `--solvarv-surface` |
| --- | --- | --- | --- | --- | --- |
| Slate | dark | `#5f8fe6` | `#c4a27a` | `#e9edf2` | `#16191e` |
| Steel | light | `#1c4fb8` | `#0e7f86` | `#5d6b7e` | `#ffffff` |
| Ink | light | `#23272e` | `#5c626c` | `#8a9099` | `#ffffff` |

Size a component as any block: give it a `width`, or let it fill its container.

The pieces inside can be styled with `::part()`. Every component has a `canvas` part, for the picture itself.

```css
solvarv-day::part(time) { font-size: 18px; }
solvarv-moon::part(back) { font: inherit; }
```

| Component | Parts |
| --- | --- |
| `<solvarv-year>` | `frame` everything, `plot` the area that is pointed at, `line` the picked day in `sky`, `months` the month names, `label` the label over the picked day |
| `<solvarv-day>` | `scene` the picture and its text, `times` sunrise and sunset, `time` the time on show |
| `<solvarv-moon>` | `moon` the picture, `months` the month names in `year`, `text` the text under it, `name` the phase, `more` age and how much is lit, `back` the "Back to now" button |
| `<solvarv-aurora>` | `scene` the picture |
| `<solvarv-earth>` | `earth` the globe, `people` the list of people on it |

## API reference

The package ships `custom-elements.json`, a [Custom Elements Manifest](https://github.com/webcomponents/custom-elements-manifest) with every tag, attribute, property, method, event, CSS property and part. Editors use it for autocomplete and hover help, and Storybook and doc viewers such as `api-viewer-element` build pages from it. `npm run manifest` makes it again from the comments in `src/`, and `npm run build` does too.

## What is fetched

Nothing, unless you write `live`. Then the visitor's browser asks these directly, and they see its IP address, as any site does:

- `<solvarv-aurora live>`, `<solvarv-aurora-chip live>`, `<solvarv-day live>` and `<solvarv-day kp="live">` ask [NOAA](https://www.swpc.noaa.gov/products/planetary-k-index) for the strength of the storm, once. Several on one page share one question.

- `<solvarv-day live>`, `<solvarv-aurora-chip live>`, `<solvarv-theme live>` and the six weather lines with `live` ask [Open-Meteo](https://open-meteo.com/) for the weather at the place, rounded to two decimals (about a kilometre), every quarter while they are on the page. The same place is asked for once in ten minutes, however many components show it.

`stormNow()` and `weatherNow({ lat, lon })` do the same from script.

## Content-Security-Policy

The components work on a page with a strict policy, such as `default-src 'self'`: their styles are sheets made by script, and nothing needs `'unsafe-inline'`. A browser without such sheets (before 2023) gets a `<style>` instead, which a strict policy stops. Three things ask for a line of their own:

- `live` needs `connect-src https://api.open-meteo.com https://services.swpc.noaa.gov`, or the address of your own source.
- `<solvarv-favicon>` needs `img-src data:`, as the icon is a picture written into the page.
- `<solvarv-earth>` draws its map, and `<solvarv-day>` works out its mountains, in a worker from the same place as the script, which `worker-src 'self'` allows. Loaded from another site, such as a CDN, the worker is not allowed by the browser, and it is done on the page instead.

## Weather

```js
import { weatherNow } from "solvarv";
const w = await weatherNow({ lat: 59.33, lon: 18.07 });
// { at, cloud: 0.88, temperature: 3.5, rain: 0, snowfall: 0, snow: 0, wind: 1.4, gust: 3.9, direction: 225, uv: 0.4,
//   ahead: [{ at, cloud, low, mid, high, uv }, ...] }
```

`cloud` is the share of the sky that is covered, `rain` mm an hour, `snowfall` cm an hour, `snow` metres on the ground, `wind` and `gust` metres a second, `direction` the side the wind comes from in degrees (0 north, 90 east), `uv` the UV index, and `ahead` the next 24 hours: all the clouds, the low, middle and high ones, and the UV index. `gust`, `direction` and `uv` are NaN when they are not known. `given` lists the names of what was handed in. `cloudAt(w, ms)` reads the clouds at a moment in them.

Open-Meteo's free service is for use that earns no money, and asks to be named as the source. For anything else, or when your pages may only talk to your own server, hand in a source of your own once, and every `live` component and `weatherNow` use it:

```js
import { weatherFrom } from "solvarv";
weatherFrom(async ({ lat, lon }) => {
  const r = await fetch(`/api/weather?lat=${lat}&lon=${lon}`);
  return r.json(); // any of the fields above; what is left out counts as clear and dry
});
```

Or skip `live` and set `weather` on each component, for weather you already have on the page.

## Speed

- Nothing is drawn while it is off screen.
- A day that nobody touches is drawn about 30 times a second. It goes to full speed when it is pointed at or on its way to another time.
- When a device cannot keep up, the picture gets fewer pixels, in steps, down to half as sharp. It gets them back when there is room. Only the time the graphics card spends counts: a busy page, or a screen that has slowed down to save power, changes nothing.
- A page can hold many days at once. After the first six they share one graphics context, as browsers allow about 16. Each `<solvarv-year>` needs its own, so keep to eight or fewer of those on a page.
- A component that is taken off the page gives its graphics memory back after two seconds, and can be put back at any time.

## Only the sun

`solvarv/sun` has the sun's times without the pictures, and runs on a server too:

```js
import { sunDay, parseDay } from "solvarv/sun";
sunDay(parseDay("2026-12-14"), { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" });
// { sunrise: 517.5, sunset: 886.9, daylight: 369.4 }, in minutes
```

For the places in the showcase, and for 89° north and south, sunrise and sunset are within three minutes of NOAA's equations. The tests check it on every third day of 2026. Mountains and weather are not counted in.

The year and the day are drawn in winter time all year, so the light has no jump where the clocks change. A moment at 09:00 in summer is therefore drawn at 08:00. All times that are written out are those on the wall. For the same in your own drawing, hand `solvarv/sun` a place with `steady: true`.

In the far north a summer day can have two sunsets, one just after midnight and one just before the next. `sunset` is then the later one. Every day counts as 24 hours, also the two a year when the clocks change. The phase in the day and the clock is good to about a day, `<solvarv-moon>` to within an hour of five eclipses.

An unknown time zone throws here, unlike in the components.

## Work on it

`npm run dev` opens the showcase, `npm test` checks the sun against NOAA's equations and the rules for sharpness against made-up devices, `npm run build` makes `dist/`, and `npm run build:demo` makes the showcase as a site in `site/`. Its pages are `index.html`, `year/`, `day/`, `space/`, `clock/` and `lines/`, with their scripts and styles in `demo/`.

## License

MIT. See [LICENSE](LICENSE).
