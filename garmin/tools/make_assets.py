"""Makes the watch face's bitmaps and fonts from the web clock, for each size of screen.

    python garmin/tools/make_assets.py garmin/tools/captures <font.woff2> [side ...]

Each side (the screen's width in px; all of SIDES if none is given) gets its own pictures and
fonts in garmin/resources-round-<side>x<side>, which Connect IQ picks for the watches with that
screen. Each is made from the captures at its own size, not scaled down from another. The sky
grows with the screen; the text, the lines and the sun grow with the square root of its size, as
they do in source/SolvarvView.mc: these screens all have about 326 pixels to the inch, so a smaller
screen is a smaller watch. A 454 px screen, the Venu 3's, is the one everything was drawn for.

garmin/tools/captures holds night.png, dusk.png, golden.png, low.png and high.png, cut to the
700 x 700 px of glass in the middle: the web clock at
1100 px in a 1200 x 1200 window, centred, held at a time with `time`, without `live`, and
with its figures hidden (`::part(time)` and `::part(next)` at font-size 0), and with the
shader's `shine` set to nothing, so no light from the lamp is baked in: the watch lays that on
itself, where the sun is at the moment. They were taken on days of new moon, so no moon is in
the glass either:

    night  2026-12-09T22:00   dusk   2026-12-09T15:30   golden 2026-12-09T14:40
    low    2026-12-09T12:00   high   2026-06-15T13:00   (Stockholm)

<font.woff2> is Familjen Grotesk Variable (SIL Open Font License), as on the web page.
"""

import math
import sys
from io import BytesIO
from pathlib import Path

from fontTools.ttLib import TTFont
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy.ndimage import map_coordinates

ROOT = Path(__file__).resolve().parent.parent
SIDES = [360, 390, 416, 454, 466]  # the round AMOLED screens in manifest.xml
CENTRE = 350  # the middle of a capture
# A 454 px watch's outer bronze ring sits where the web clock's does.
SCALE = 223 / 475
GLASS = 350  # web px: the glass, inside the lip that reflects the rim
COMPASS = 319  # web px: where N, E, S and W are written in the glass

# The screen being made, set by screen(). Lengths below are in px on a 454 px screen, and are
# multiplied by SKY or FINE for this one.
OUT = ROOT / "resources-round-454x454"
R_GLASS = 227  # watch px: the glass fills the whole face
SKY = 1.0  # the screen over 454 px: the glass, the moon and the light round them
FINE = 1.0  # its square root: the text, the lines, the sun and what falls in front of the glass
GROW = 1.0  # FINE over SKY: how much bigger the text is in the glass than on a 454 px screen


def screen(side: int) -> None:
    global OUT, R_GLASS, SKY, FINE, GROW
    OUT = ROOT / f"resources-round-{side}x{side}"
    R_GLASS = side / 2
    SKY = side / 454
    FINE = math.sqrt(SKY)
    GROW = FINE / SKY
    for sub in ("drawables", "fonts"):
        (OUT / sub).mkdir(parents=True, exist_ok=True)


def even(x: float) -> int:
    """The nearest even number of pixels, so that a picture has a middle."""
    return 2 * round(x / 2)


def glass(captures: Path) -> None:
    side = round(2 * R_GLASS)
    for name in ["night", "dusk", "golden", "low", "high"]:
        im = Image.open(captures / f"{name}.png").convert("RGB")
        px = im.load()
        # Paint the compass letters out with the ring of glass on either side of them, so the
        # glass edge's highlight runs on unbroken. The watch writes them itself.
        for k in range(4):
            a0 = k * math.pi / 2
            lx, ly = CENTRE + COMPASS * math.sin(a0), CENTRE - COMPASS * math.cos(a0)
            for y in range(int(ly) - 15, int(ly) + 16):
                for x in range(int(lx) - 15, int(lx) + 16):
                    r = math.hypot(x - CENTRE, y - CENTRE)
                    a = math.atan2(x - CENTRE, CENTRE - y)
                    shift = 24 / r
                    left = [CENTRE + r * math.sin(a - shift), CENTRE - r * math.cos(a - shift)]
                    right = [CENTRE + r * math.sin(a + shift), CENTRE - r * math.cos(a + shift)]
                    p, q = px[int(left[0]), int(left[1])], px[int(right[0]), int(right[1])]
                    px[x, y] = tuple((p[i] + q[i]) // 2 for i in range(3))
        sky = im.crop((CENTRE - GLASS, CENTRE - GLASS, CENTRE + GLASS, CENTRE + GLASS)).resize((side, side), Image.LANCZOS)
        skies = {"": sky, "_cloudy": clouded(sky, name, overcast=True)}
        if name == "night":
            skies["_partly"] = clouded(sky, name, overcast=False)
        for weather, disc in skies.items():
            disc = disc.copy()
            dome(disc)
            mask = Image.new("L", (side * 4, side * 4), 0)
            ImageDraw.Draw(mask).ellipse((0, 0, side * 4 - 1, side * 4 - 1), fill=255)
            disc.putalpha(mask.resize((side, side), Image.LANCZOS))
            if GLASS_DITHER:
                disc = dithered(disc)
            # The morning's light comes from the other side: the watch turns the evening's glass over.
            disc.save(OUT / "drawables" / f"glass_{name}{weather}.png")


# The screens have 16-bit colour: 32 steps of red and blue and 64 of green. Rounded to the nearest
# step, the glass's smooth fall into dark toward its edge shows as rings, a few pixels to a dozen
# wide. Dithered, each pixel takes the step above or below in a fine fixed pattern, and the eye
# sees the shade in between: at 326 pixels to the inch the pattern itself is too fine to see. The
# glass is then already in the watch's colours, so the compiler has nothing left to round.
GLASS_DITHER = True
BAYER = np.array([[0, 32, 8, 40, 2, 34, 10, 42], [48, 16, 56, 24, 50, 18, 58, 26],
                  [12, 44, 4, 36, 14, 46, 6, 38], [60, 28, 52, 20, 62, 30, 54, 22],
                  [3, 35, 11, 43, 1, 33, 9, 41], [51, 19, 59, 27, 49, 17, 57, 25],
                  [15, 47, 7, 39, 13, 45, 5, 37], [63, 31, 55, 23, 61, 29, 53, 21]])


def dithered(im: Image.Image) -> Image.Image:
    """The picture in the screen's 16-bit colours, ordered-dithered: each channel takes the step
    below or above it by an 8 x 8 Bayer pattern, the same for all three so the shade does not
    shimmer in colour. Each step is written as the 8-bit value the watch shows for it, which the
    compiler turns back into that same step."""
    a = np.asarray(im).astype(np.float64)
    h, w = a.shape[:2]
    t = (BAYER[np.arange(h)[:, None] % 8, np.arange(w)[None, :] % 8] + 0.5) / 64
    for c, steps in ((0, 31), (1, 63), (2, 31)):
        q = np.clip(np.floor(a[:, :, c] / 255 * steps + t), 0, steps)
        a[:, :, c] = np.round(q * 255 / steps)
    return Image.fromarray(a.astype(np.uint8), im.mode)


class Noise:
    """Smooth noise in octaves, read anywhere in [0, 1] x [0, 1]."""

    def __init__(self, seed: int, octaves: int = 6, base: int = 3, keep: float = 0.55) -> None:
        rng = np.random.default_rng(seed)
        self.keep = keep
        self.grids = [rng.random((base * 2**o + 4, base * 2**o + 4)) for o in range(octaves)]

    def __call__(self, u: np.ndarray, v: np.ndarray) -> np.ndarray:
        out, amp, total = 0.0, 1.0, 0.0
        for g in self.grids:
            k = g.shape[0] - 4
            out = out + amp * map_coordinates(g, [1 + v * k, 1 + u * k], order=3, mode="wrap")
            total += amp
            amp *= self.keep
        return out / total


# Where the light is in each captured sky (down the picture is +y), and the clouds' colours there:
# their shaded underside, their lit tops, and the sun's own colour on the side toward it.
CLOUD = {
    "night": ((0.25, -0.15), (0.045, 0.050, 0.085), (0.140, 0.135, 0.195), None),
    "dusk": ((0.78, -0.62), (0.105, 0.095, 0.190), (0.330, 0.255, 0.400), (0.85, 0.47, 0.42)),
    "golden": ((0.62, -0.78), (0.250, 0.230, 0.340), (0.600, 0.520, 0.640), (1.00, 0.68, 0.50)),
    "low": ((0.00, -1.00), (0.270, 0.300, 0.440), (0.600, 0.640, 0.760), (0.90, 0.88, 0.88)),
    "high": ((0.30, -0.95), (0.330, 0.370, 0.520), (0.680, 0.720, 0.840), (0.96, 0.96, 0.96)),
}


def clouded(sky: Image.Image, name: str, overcast: bool) -> Image.Image:
    """The sky under cloud, drawn the way the web clock draws its clouds: a warped noise, each
    cloud lit on the side toward the light and shaded under. Overcast leaves only thin gaps."""
    n = sky.width
    base = np.asarray(sky).astype(float) / 255
    y, x = np.mgrid[0:n, 0:n]
    dx, dy = (x + 0.5 - n / 2) / (n / 2), (y + 0.5 - n / 2) / (n / 2)
    e = np.minimum(1.0, np.hypot(dx, dy))
    # As through the lens: the sky drawn out toward its edge.
    stretch = 0.80 + 0.20 * e**3
    u, v = 0.5 + dx * stretch * 0.30, 0.5 + dy * stretch * 0.30
    a, b = Noise(11, 3, 2), Noise(12, 3, 2)
    u, v = u + (a(u, v) - 0.5) * 0.10, v + (b(u, v) - 0.5) * 0.10
    way, shade, lit, sun = CLOUD[name]
    body = Noise(7 if overcast else 9, 5, 2, 0.5)
    f = body(u, v)
    g = body(u + way[0] * 0.035, v + way[1] * 0.035)
    mean, spread = f.mean(), f.std()
    f, g = (f - mean) / spread, (g - mean) / spread
    face = np.clip(0.5 + (f - g) * 1.1, 0, 1)[..., None]
    if overcast:
        cover = 0.55 + 0.45 * smooth(-1.2, 0.5, f)
    else:
        cover = 0.9 * smooth(0.1, 1.2, f)
    colour = np.array(shade) + (np.array(lit) - np.array(shade)) * face
    if sun is not None:
        d = np.hypot(dx - way[0] * 1.04, dy - way[1] * 1.04) * 0.5
        near = (np.exp(-d * 3.0) * (0.35 + 0.65 * face[..., 0]))[..., None]
        colour = colour + (np.array(sun) - colour) * near * 0.75
    # A little grain in the cloud, finer than its shape.
    grain = Noise(21, 3, 12)(u, v)
    colour *= (1 + 0.035 * (grain - grain.mean()) / grain.std())[..., None]
    out = base * (1 - cover[..., None]) + colour * cover[..., None]
    # Bright cloud would swallow white figures: a soft shade where the time and the lines are.
    bright = {"high": 0.30, "low": 0.26, "golden": 0.16, "dusk": 0.08, "night": 0.0}[name] if overcast else 0.0
    # It covers as much of the glass as the text does, which on a smaller screen is more.
    out *= (1 - bright * np.exp(-((dx / (0.62 * GROW)) ** 2 + ((dy + 0.08 * GROW) / (0.40 * GROW)) ** 2)))[..., None]
    return Image.fromarray(np.uint8(np.clip(out, 0, 1) * 255 + 0.5))


def smooth(a: float, b: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def weather() -> None:
    """What falls in front of a cloudy sky, laid over the glass: rain, snow and mist. Each is one
    picture with see-through parts, the same by day and night."""
    n, k = round(2 * R_GLASS), 3
    big = n * k
    rng = np.random.default_rng(5)
    mask = Image.new("L", (big, big), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, big - 1, big - 1), fill=255)

    # Rain: thin slanting streaks, and drops on the glass, each lit at the top and dark below.
    im = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for _ in range(330):
        x, y = rng.uniform(0, big), rng.uniform(0, big)
        length = rng.uniform(14, 40) * FINE * k
        a = math.radians(rng.normal(104, 2.5))
        d.line((x, y, x + length * math.cos(a), y + length * math.sin(a)), fill=(205, 220, 245, int(rng.uniform(40, 120))), width=round(FINE * k))
    veil = Image.new("RGBA", (big, big), (4, 8, 20, 40))
    im = Image.alpha_composite(veil, im)
    drops = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    dd = ImageDraw.Draw(drops)
    for _ in range(26):
        x, y, r = rng.uniform(0.1, 0.9) * big, rng.uniform(0.1, 0.9) * big, rng.uniform(2.0, 5.5) * FINE * k
        if math.hypot(x - big / 2, y - big / 2) > big * 0.44:
            continue
        dd.ellipse((x - r, y - r * 1.1, x + r, y + r * 1.1), fill=(10, 16, 34, 70))
        dd.ellipse((x - r * 0.75, y - r * 0.8, x + r * 0.75, y + r * 0.9), fill=(150, 170, 205, 60))
        dd.ellipse((x - r * 0.55, y - r * 0.75, x - r * 0.05, y - r * 0.25), fill=(255, 255, 255, 200))
    im = Image.alpha_composite(im, drops.filter(ImageFilter.GaussianBlur(k * 0.6 * FINE)))
    save_over(im, mask, n, "rain")

    # Snow: flakes of many sizes, the nearest large and soft.
    im = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for _ in range(230):
        x, y, r = rng.uniform(0, big), rng.uniform(0, big), rng.uniform(0.7, 2.3) * FINE * k
        d.ellipse((x - r, y - r, x + r, y + r), fill=(250, 252, 255, int(rng.uniform(150, 240))))
    im = im.filter(ImageFilter.GaussianBlur(k * 0.5 * FINE))
    near = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(near)
    for _ in range(14):
        x, y, r = rng.uniform(0, big), rng.uniform(0, big), rng.uniform(4, 8) * FINE * k
        d.ellipse((x - r, y - r, x + r, y + r), fill=(240, 244, 255, 70))
    near = near.filter(ImageFilter.GaussianBlur(k * 2.5 * FINE))
    veil = Image.new("RGBA", (big, big), (200, 210, 230, 26))
    save_over(Image.alpha_composite(Image.alpha_composite(veil, near), im), mask, n, "snow")

    # Mist: soft bands lying across, thicker toward the bottom of the glass.
    y, x = np.mgrid[0:n, 0:n] / n
    bands = Noise(31, 5, 2)(x * 0.3, y * 0.9)
    bands = (bands - bands.mean()) / bands.std()
    alpha = np.clip(0.30 + 0.14 * bands + 0.22 * y, 0, 0.75)
    alpha *= 1 - 0.55 * np.exp(-(((x - 0.5) / (0.32 * GROW)) ** 2 + ((y - (0.5 - 0.04 * GROW)) / (0.20 * GROW)) ** 2))
    rgba = np.dstack([np.full((n, n), c) for c in (150, 158, 176)] + [alpha * 255]).astype(np.uint8)
    im = Image.fromarray(rgba, "RGBA").resize((big, big), Image.BICUBIC)
    save_over(im, mask, n, "fog")


def save_over(im: Image.Image, mask: Image.Image, n: int, name: str) -> None:
    alpha = np.asarray(im.getchannel("A")).astype(float) * np.asarray(mask).astype(float) / 255
    # Thinned out over the dark outer part of the sky, where the day's light is. The light keeps
    # its distance from the edge in FINE px, so the part grows with it.
    y, x = np.mgrid[0 : alpha.shape[0], 0 : alpha.shape[1]]
    e = np.hypot(x + 0.5 - alpha.shape[1] / 2, y + 0.5 - alpha.shape[0] / 2) / (alpha.shape[0] / 2)
    alpha *= 1 - 0.85 * smooth(1 - 0.11 * GROW, 1 - 0.03 * GROW, e)
    im.putalpha(Image.fromarray(np.uint8(alpha)))
    im.resize((n, n), Image.LANCZOS).save(OUT / "drawables" / f"weather_{name}.png")


# How the glass is packed into the app. "png" keeps the pictures as they are made here, and the
# watch turns them into its 16-bit colours as it loads them; that is how 1.0.9 packed them. Then
# every watch's app carries 2 MB of glass that no one can compress further, and the store package
# for the 51 AMOLED watches is about 160 MB. Left to the compiler (None), the glass is turned into 16-bit
# colours when the app is built, which the store package compresses to a sixth (to a fifth since
# the glass is dithered). The glass is dithered into those colours first (GLASS_DITHER), so the
# compiler's rounding has nothing left to change. The see-through pictures (the sun, the glows, the moons, the
# weather) stay png: the compiler would coarsen their soft edges.
GLASS_PACKING = None


def drawables() -> None:
    """drawables.xml, for the pictures made here. No picture is given a palette: the moon is turned
    as it is drawn, which a picture with a palette cannot be."""
    rows = [("Sun", "sun.png", "png")]
    tones = [("Night", "night"), ("Dusk", "dusk"), ("Golden", "golden"), ("Low", "low"), ("High", "high")]
    for rid, name in tones:
        rows.append((f"Glass{rid}", f"glass_{name}.png", GLASS_PACKING))
        rows.append((f"Glass{rid}Cloudy", f"glass_{name}_cloudy.png", GLASS_PACKING))
    rows.append(("GlassNightPartly", "glass_night_partly.png", GLASS_PACKING))
    for name in ["rain", "snow", "fog"]:
        rows.append((f"Weather{name.title()}", f"weather_{name}.png", "png"))
    for name in GLOWS:
        rows.append((f"Glow{name.title()}", f"glow_{name}.png", "png"))
    for look in ("night", "day"):
        for i in range(MOON_STEPS + 1):
            rows.append((f"Moon{look.title()}{i:02d}", f"moon_{look}_{i:02d}.png", "png"))
    xml = [f'    <bitmap id="{rid}" filename="{f}"{f" packingFormat=\"{packing}\"" if packing else ""} automaticPalette="false"/>' for rid, f, packing in rows]
    (OUT / "drawables" / "drawables.xml").write_text("<drawables>\n" + "\n".join(xml) + "\n</drawables>\n")


def dome(disc: Image.Image) -> None:
    """A thick lens over the sky: darker toward its edge, and a soft sheen across the upper left
    from the room's light, which stays put while the sun goes round."""
    px = disc.load()
    n = disc.width
    c = n / 2
    for y in range(n):
        for x in range(n):
            dx, dy = (x + 0.5 - c) / c, (y + 0.5 - c) / c
            e = min(1.0, math.hypot(dx, dy))
            r, g, b = px[x, y][:3]
            t = max(0.0, min(1.0, (e - 0.5) / 0.47))
            dark = 1 - 0.34 * t * t * (3 - 2 * t)
            # Only the outermost sky goes dark, under the day's light near the screen's edge, so
            # the line reads on it without a band of its own. It is as wide as the light needs.
            u = max(0.0, min(1.0, (e - (1 - 0.11 * GROW)) / (0.09 * GROW)))
            dark *= 1 - 0.55 * u * u * (3 - 2 * u)
            # The sheen: a broad soft crescent, brightest a little inside the rim at the upper left.
            along = max(0.0, (-dx - dy) / math.sqrt(2) / max(e, 1e-6)) if e > 0 else 0
            sheen = 0.16 * along ** 3 * math.exp(-(((e - 0.80) / 0.11) ** 2))
            sheen += 0.05 * math.exp(-(((dx + 0.38) / 0.30) ** 2 + ((dy + 0.46) / 0.16) ** 2))
            px[x, y] = tuple(round(v * dark + (255 - v * dark) * sheen) for v in (r, g, b))


def sun() -> None:
    """The sun on the edge: a white-hot core, a warm bloom and a faint flare, on transparency."""
    n, k = even(128 * FINE), 3
    big = n * k
    im = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    px = im.load()
    c = big / 2
    for y in range(big):
        for x in range(big):
            dx, dy = (x - c) / k / FINE, (y - c) / k / FINE
            d = math.hypot(dx, dy)
            core = max(0.0, min(1.0, (11 - d) / 2))
            bloom = math.exp(-((d / 13) ** 2)) * 1.0 + math.exp(-((d / 30) ** 2)) * 0.6 + math.exp(-((d / 56) ** 2)) * 0.25
            flare = math.exp(-((dy / 1.3) ** 2)) * math.exp(-((dx / 58) ** 2)) * 0.6
            flare += math.exp(-((dx / 1.0) ** 2)) * math.exp(-((dy / 26) ** 2)) * 0.3
            # Gone well before the picture's edge, or the faint flare shows a box on the band.
            glow = min(1.0, bloom + flare) * max(0.0, 1 - (max(abs(dx), abs(dy)) / (n / 2 / FINE)) ** 4)
            a = max(core, glow)
            if a <= 0.003:
                continue
            # From white in the middle to the warm gold of the web clock's rim.
            t = core / a if a else 0
            warm = (255, 196, 128)
            hot = (255, 252, 240)
            col = tuple(round(warm[i] + (hot[i] - warm[i]) * max(t, math.exp(-((d / 16) ** 2)))) for i in range(3))
            px[x, y] = col + (round(255 * a),)
    im.resize((n, n), Image.LANCZOS).save(OUT / "drawables" / "sun.png")

MOON_R = 20  # px on a 454 px screen: the moon's radius, as on the web clock (0.105 of the window)
MOON_SIDE = 100  # the picture's side: the moon and the light round it
MOON_STEPS = 12  # pictures from new (0) to full (12)


def moons() -> None:
    """The moon in the sky, as the web clock draws it: a sphere lit from the right (the watch turns
    each picture toward the sun), one per step from new to full. It is part of the sky, not laid
    on it: its dark part is the sky itself, its edge is soft, it lights the air close round it, and
    thin cloud crosses it, lit by it. By day the lit part is chalk on the blue and the rest is the
    blue itself."""
    n, k = even(MOON_SIDE * SKY), 6
    moon_r = MOON_R * SKY
    big = n * k
    y, x = np.mgrid[0:big, 0:big]
    dx = (x + 0.5 - big / 2) / (moon_r * k)
    dy = (y + 0.5 - big / 2) / (moon_r * k)
    d2 = dx**2 + dy**2
    md = np.sqrt(d2)
    reach = n / 2 / moon_r
    inside = smooth(1.0, 0.93, md)
    z = np.sqrt(np.clip(1 - d2, 0, 1))
    u = lambda f, o: np.clip(dx * f / reach / 2 + 0.5 + o, 0, 1)
    seas = smooth(0.30, 0.62, Noise(61, 5, 3, 0.55)(u(0.42 * reach, 0), np.clip(dy * 0.42 + 0.5, 0, 1)))
    grain = Noise(51, 4, 8)(np.clip(dx * 0.5 + 0.5, 0, 1), np.clip(dy * 0.5 + 0.5, 0, 1))
    grain = 1 + 0.05 * (grain - grain.mean()) / grain.std()
    stone = np.array([0.86, 0.87, 0.90])[None, None] * ((0.62 + 0.42 * seas) * (0.80 + 0.20 * z) * grain)[..., None]
    # Thin cloud in streaks, as the web clock's night sky has them.
    w = Noise(83, 5, 3, 0.5)(np.clip(dx / reach * 0.22 + 0.5, 0, 1), np.clip(dy / reach * 0.6 + 0.5, 0, 1))
    wisp = smooth(0.38, 0.78, w)
    edge = smooth(reach, reach * 0.40, md)

    def over(top, bottom):
        (tc, ta), (bc, ba) = top, bottom
        return tc + bc * (1 - ta)[..., None], ta + ba * (1 - ta)

    def layer(colour, alpha):
        alpha = np.clip(alpha, 0, 1)
        return np.asarray(colour, float).reshape(-1)[None, None] * alpha[..., None] if np.ndim(colour) == 1 else colour * alpha[..., None], alpha

    ids = {"night": [], "day": []}
    for i in range(MOON_STEPS + 1):
        e = math.pi * i / MOON_STEPS
        full = (1 - math.cos(e)) / 2
        mu = dx * math.sin(e) - z * math.cos(e)
        lit = smooth(-0.04, 0.30, mu)
        for look in ("night", "day"):
            if look == "night":
                # The air round it, brighter where there is cloud to catch the light.
                near = 0.20 * np.exp(-md * 1.15) + 0.05 * np.exp(-md * 0.5)
                halo = layer(np.array([0.58, 0.64, 0.88]), near * (0.45 + 1.0 * wisp) * full * edge)
                # The dark part is the sky, a little darker where the moon hides the stars.
                body = layer(np.array([0.025, 0.03, 0.06]), inside * (1 - lit) * 0.12)
                # Thin cloud in front lets the sky through and takes the moon's colour.
                tint = (1 - 0.35 * wisp)[..., None] * stone + (0.35 * wisp)[..., None] * np.array([0.58, 0.64, 0.88])[None, None]
                face_ = layer(tint, inside * lit * (0.94 - 0.30 * wisp))
                img = over(face_, over(body, halo))
            else:
                face_ = layer(np.clip(stone * 1.12, 0, 1), inside * 0.85 * lit * (1 - 0.35 * wisp))
                img = face_
            rgb, a = img
            rgba = np.dstack([np.clip(rgb, 0, 1), np.clip(a, 0, 1)[..., None]])
            im = Image.fromarray(np.uint8(rgba * 255 + 0.5), "RGBA").resize((n, n), Image.BOX)
            arr = np.asarray(im).astype(float)
            col = arr[..., :3] / np.maximum(arr[..., 3:], 1) * 255
            out = np.dstack([np.clip(col, 0, 255), arr[..., 3:]]).astype(np.uint8)
            Image.fromarray(out, "RGBA").save(OUT / "drawables" / f"moon_{look}_{i:02d}.png")
            ids[look].append(f"Rez.Drawables.Moon{look.title()}{i:02d}")
    code = f"""// Made by tools/make_assets.py: the moon's pictures, lit from the right, from new (0) to full ({MOON_STEPS}).
// Their size goes with the screen's: the view reads it off the picture.
import Toybox.Lang;

module Moons {{
    function night() as Array {{
        return [{", ".join(ids["night"])}];
    }}

    function day() as Array {{
        return [{", ".join(ids["day"])}];
    }}
}}
"""
    (ROOT / "source" / "Moons.mc").write_text(code)


GLOWS = {"low": (255, 137, 89), "mid": (255, 190, 130), "high": (255, 225, 175), "moon": (170, 166, 200), "moonfaint": (170, 166, 200)}


def glows() -> None:
    """The light round the lamp, one picture per colour: the watch's 16-bit screen rounds a
    pile of faint circles off toward green, a single picture with see-through edges it does not."""
    n = even(248 * SKY)
    c = n / 2
    for name, col in GLOWS.items():
        im = Image.new("RGBA", (n, n), (0, 0, 0, 0))
        px = im.load()
        for y in range(n):
            for x in range(n):
                d = math.hypot(x + 0.5 - c, y + 0.5 - c) / SKY
                edge = max(0.0, 1 - d / (c / SKY))
                a = (0.42 * math.exp(-d / 46) + 0.14 * math.exp(-d / 14)) * edge ** 0.7
                # Round the moon the light lies close, as on the web clock: half moon and less faintly.
                if name.startswith("moon"):
                    a = (0.30 * math.exp(-max(0.0, d - 20) / 11) + 0.07 * math.exp(-d / 34)) * edge ** 0.7
                    a *= 1.0 if name == "moon" else 0.45
                px[x, y] = col + (round(255 * min(1.0, a)),)
        im.save(OUT / "drawables" / f"glow_{name}.png")


def bmfont(font: ImageFont.FreeTypeFont, chars: str, name: str, spacing: float = 0, blur: float = 0, pad: int = 0) -> None:
    """A BMFont (text .fnt and one greyscale page), as Connect IQ reads them."""
    ascent, descent = font.getmetrics()
    glyphs = []
    for ch in chars:
        l, t, r, b = font.getbbox(ch)
        w, h = max(1, r - l) + 2 * pad, max(1, b - t) + 2 * pad
        g = Image.new("L", (w, h), 0)
        ImageDraw.Draw(g).text((pad - l, pad - t), ch, font=font, fill=255)
        if blur:
            g = g.filter(ImageFilter.GaussianBlur(blur))
            # A watch draws the faint tail of a blur as a box round the glyph: cut it off.
            g = g.point(lambda v: 0 if v < 48 else round((v - 48) * 255 / 207))
        advance = round(font.getlength(ch) + spacing)
        glyphs.append((ch, g, l - pad, t - pad, advance))
    width = 1024
    x = y = row = 0
    places = []
    for ch, g, *_ in glyphs:
        if x + g.width > width:
            x, y, row = 0, y + row + 1, 0
        places.append((x, y))
        x += g.width + 1
        row = max(row, g.height)
    page = Image.new("L", (width, y + row + 1), 0)
    lines = []
    for (ch, g, ox, oy, adv), (gx, gy) in zip(glyphs, places):
        page.paste(g, (gx, gy))
        lines.append(f"char id={ord(ch)} x={gx} y={gy} width={g.width} height={g.height} xoffset={ox} yoffset={oy} xadvance={adv} page=0 chnl=15")
    page.save(OUT / "fonts" / f"{name}_0.png")
    head = [
        f'info face="{name}" size={font.size} bold=0 italic=0 charset="" unicode=1 stretchH=100 smooth=1 aa=1 padding=0,0,0,0 spacing=1,1 outline=0',
        f"common lineHeight={ascent + descent} base={ascent} scaleW={page.width} scaleH={page.height} pages=1 packed=0 alphaChnl=1 redChnl=0 greenChnl=0 blueChnl=0",
        f'page id=0 file="{name}_0.png"',
        f"chars count={len(lines)}",
    ]
    (OUT / "fonts" / f"{name}.fnt").write_text("\n".join(head + lines) + "\n")


def fonts(woff2: Path) -> None:
    tt = TTFont(woff2)
    tt.flavor = None
    data = BytesIO()
    tt.save(data)

    # Pillow's basic layout, not Raqm: the two round the advances differently, and the fonts in
    # resources were made with the basic one.
    def face(size: int, weight: int) -> ImageFont.FreeTypeFont:
        f = ImageFont.truetype(BytesIO(data.getvalue()), size, layout_engine=ImageFont.Layout.BASIC)
        f.set_variation_by_axes([weight])
        return f

    # The time, as on the web: weight 600, letters 0.045 em closer. 19 % of the clock's width there.
    size = round(0.178 * 1100 * SCALE * FINE)
    digits = "0123456789:"
    bmfont(face(size, 600), digits, "time", spacing=-0.045 * size)
    # The line under it and the compass, weight 500.
    letters = "abcdefghijklmnopqrstuvwxyz0123456789 :NESW-\u00b0\u00b7"
    line = round(0.041 * 1100 * SCALE * FINE) + 1
    bmfont(face(line, 500), letters, "line")
    bmfont(face(line, 500), letters, "line_shadow", blur=3.0 * FINE, pad=round(6 * FINE))
    bmfont(face(round(15 * FINE), 600), "NESW", "compass")
    rows = [("Time", "time"), ("Line", "line"), ("LineShadow", "line_shadow"), ("Compass", "compass")]
    xml = [f'    <font id="{rid}" filename="{f}.fnt" antialias="true"/>' for rid, f in rows]
    (OUT / "fonts" / "fonts.xml").write_text("<fonts>\n" + "\n".join(xml) + "\n</fonts>\n")


if __name__ == "__main__":
    for side in [int(a) for a in sys.argv[3:]] or SIDES:
        screen(side)
        glass(Path(sys.argv[1]))
        weather()
        sun()
        glows()
        moons()
        drawables()
        fonts(Path(sys.argv[2]))
