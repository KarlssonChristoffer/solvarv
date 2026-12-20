# Connect IQ Store listing

Text and pictures for the store page. The package is `bin/solvarv-<version>.iq`, made with

    powershell -File garmin\tools\release.ps1

which signs it with `C:\Users\9914k\ConnectIQ\developer_key.der`. The same developer key has to
sign every later update.

## Name

solvarv

## Short description

A 24-hour sky clock: the sky overhead across the whole face, today's daylight round its edge, and the sun on it at the hour.

## Description

solvarv is a 24-hour dial with noon at the top and midnight at the bottom. The thin line round the edge is today's light where you are: orange at sunrise and sunset, gold toward noon, violet at night. The sun stands on it at the current hour and lights the sky around it, and after sunset it is gone. The moon is in the sky, where it really stands over you, at its real phase and lit from the sun's side.

The rest of the face is the sky overhead, from deep blue at midday through golden hour and dusk to stars at night. It follows the weather your watch gets from the phone: cloud, rain, snow and mist show in it too. Over the time is the date, and under it, what the sun does next: "sunset in 2 h 5 min", "sunrise in 8 h 34 min", or far north in winter, "no sun for 23 days".

Sunrise and sunset are worked out on the watch from its last known position, so it works without the phone. Until the watch knows where it is, the face says "waiting for a position": do one GPS activity or let the watch get weather from the phone.

Always-on mode shows the day's light as a thin line, the sun as a dot, and the time in outline, moving a few pixels each minute to protect the screen.

The time is set in Familjen Grotesk (SIL Open Font License 1.1).

## What's new (1.0.10)

On 44 round AMOLED watches now, not only the Venu 3: Venu 2, 3 and 4, vívoactive 5 and 6, fēnix 8 and 9, epix 2 and epix Pro, Forerunner 265, 570, 965 and 970, MARQ, D2 and others, from 360 to 466 px. The face is laid out for each screen, with the text a little larger on the smaller ones. The sky fades smoothly into dark toward the edge, without rings.

## What's new (1.0.9)

More sky: the hour figures and the sunrise and sunset times are gone from the rim, and the sky and the day's light reach out to the edge of the screen.

## What's new (1.0.8)

The time is plain white, with no shadow round the figures.

## What's new (1.0.7)

The moon is in the sky, where it really stands over you, as on the solvarv web clock. It is lit from the sun's side and part of the sky: its dark side is the sky itself, it lights the air round it, and thin cloud crosses it. By day it is pale on the blue. After sunset the sun leaves the rim, and the day's light fades into the night at both ends. The time's shadow is softer, with no rim round the figures.

## What's new (1.0.6)

A new moon: lit from the sun's side with a soft edge and faint seas, in 24 phases, with no outline. It lights the night sky gently.

## What's new (1.0.5)

The sky fills the whole face. The bronze rings and the dark band are gone: the day's light runs on the dark outer part of the sky.

## What's new (1.0.4)

N, E, S and W turn with the watch's compass, so N points north.

## What's new (1.0.2)

The weather is in the glass now: clear, cloudy, rain, snow or mist, by day, at dusk and at night, with the temperature after the date. The rim is polished bronze that catches the sun.

## What's new (1.0.1)

More sky and a slimmer band. The face takes the watch's last GPS fix as its position.

## What's new (1.0.0)

First release.

## Category

Watch Faces

## Screenshots

1. `1-day.png`: midday in Stockholm in December, the sun near the top.
2. `2-twilight.png`: after sunset, the moon up in the sky and the sun gone from the rim.
3. `3-always-on.png`: always-on mode.

## Watches

The 44 round AMOLED watches in `manifest.xml`, from 360 to 466 px (the README lists them by size).
The store takes them from the package. The screenshots are from the Venu 3.

## Pictures for the form

- Hero image (1440 × 720, under 2048 KB): `hero.png`
- Cover image (500 × 500, under 300 KB): `cover.png`
- Screen images (under 150 KB each): `1-day.png`, `2-twilight.png`, `3-always-on.png`

## Other answers given

Category Nature, collects no user data, no ANT+, no regional limits, no money, no
companion app. App Migration off: the face is built for each watch it lists. Version
1.0.0 was sent as a beta app first, to try on a Venu 3 before going public.

## Beta, then public

Version 1.0.0 is on the store as a beta app under the manifest's app id
`8a68b93ac2b24e0395c282c22552b164`, which only the uploader's account can install.
Garmin says a public release must be uploaded again under another app id in
`manifest.xml`.

## On the store

The face is public on the Connect IQ Store at
https://apps.garmin.com/apps/03816b07-d77e-4e7c-9217-35a1d0a91a35. Version 1.0.9
went up on 19 December 2026 (1.0.8 was built but never uploaded). Version 1.0.10 was
uploaded on 20 December 2026 and shows on the store once Garmin has reviewed it.
