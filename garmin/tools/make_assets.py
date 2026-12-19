"""Makes the watch face's bitmaps and fonts from the web clock.

    python garmin/tools/make_assets.py <captures> <font.woff2>

<captures> holds night.png, dusk.png, golden.png, low.png and high.png: the web clock at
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

OUT = Path(__file__).resolve().parent.parent / "resources"
CENTRE = 600
# The watch is 454 px across; its outer bronze ring sits where the web clock's does.
SCALE = 223 / 475
GLASS = 350  # web px: the glass, inside the lip that reflects the rim
COMPASS = 319  # web px: where N, E, S and W are written in the glass


def glass(captures: Path) -> None:
    side = 372  # the glass on the watch: 186 px across the middle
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
            disc.save(OUT / "drawables" / f"glass_{name}{weather}.png")
            # The morning light comes from the other side.
            if name in ("dusk", "golden"):
                disc.transpose(Image.FLIP_LEFT_RIGHT).save(OUT / "drawables" / f"glass_{name}_am{weather}.png")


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
    out *= (1 - bright * np.exp(-((dx / 0.62) ** 2 + ((dy + 0.08) / 0.40) ** 2)))[..., None]
    return Image.fromarray(np.uint8(np.clip(out, 0, 1) * 255 + 0.5))


def smooth(a: float, b: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def weather() -> None:
    """What falls in front of a cloudy sky, laid over the glass: rain, snow and mist. Each is one
    picture with see-through parts, the same by day and night."""
    n, k = 372, 3
    big = n * k
    rng = np.random.default_rng(5)
    mask = Image.new("L", (big, big), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, big - 1, big - 1), fill=255)

    # Rain: thin slanting streaks, and drops on the glass, each lit at the top and dark below.
    im = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for _ in range(330):
        x, y = rng.uniform(0, big), rng.uniform(0, big)
        length = rng.uniform(14, 40) * k
        a = math.radians(rng.normal(104, 2.5))
        d.line((x, y, x + length * math.cos(a), y + length * math.sin(a)), fill=(205, 220, 245, int(rng.uniform(40, 120))), width=k)
    veil = Image.new("RGBA", (big, big), (4, 8, 20, 40))
    im = Image.alpha_composite(veil, im)
    drops = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    dd = ImageDraw.Draw(drops)
    for _ in range(26):
        x, y, r = rng.uniform(0.1, 0.9) * big, rng.uniform(0.1, 0.9) * big, rng.uniform(2.0, 5.5) * k
        if math.hypot(x - big / 2, y - big / 2) > big * 0.44:
            continue
        dd.ellipse((x - r, y - r * 1.1, x + r, y + r * 1.1), fill=(10, 16, 34, 70))
        dd.ellipse((x - r * 0.75, y - r * 0.8, x + r * 0.75, y + r * 0.9), fill=(150, 170, 205, 60))
        dd.ellipse((x - r * 0.55, y - r * 0.75, x - r * 0.05, y - r * 0.25), fill=(255, 255, 255, 200))
    im = Image.alpha_composite(im, drops.filter(ImageFilter.GaussianBlur(k * 0.6)))
    save_over(im, mask, n, "rain")

    # Snow: flakes of many sizes, the nearest large and soft.
    im = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for _ in range(230):
        x, y, r = rng.uniform(0, big), rng.uniform(0, big), rng.uniform(0.7, 2.3) * k
        d.ellipse((x - r, y - r, x + r, y + r), fill=(250, 252, 255, int(rng.uniform(150, 240))))
    im = im.filter(ImageFilter.GaussianBlur(k * 0.5))
    near = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(near)
    for _ in range(14):
        x, y, r = rng.uniform(0, big), rng.uniform(0, big), rng.uniform(4, 8) * k
        d.ellipse((x - r, y - r, x + r, y + r), fill=(240, 244, 255, 70))
    near = near.filter(ImageFilter.GaussianBlur(k * 2.5))
    veil = Image.new("RGBA", (big, big), (200, 210, 230, 26))
    save_over(Image.alpha_composite(Image.alpha_composite(veil, near), im), mask, n, "snow")

    # Mist: soft bands lying across, thicker toward the bottom of the glass.
    y, x = np.mgrid[0:n, 0:n] / n
    bands = Noise(31, 5, 2)(x * 0.3, y * 0.9)
    bands = (bands - bands.mean()) / bands.std()
    alpha = np.clip(0.30 + 0.14 * bands + 0.22 * y, 0, 0.75)
    alpha *= 1 - 0.55 * np.exp(-(((x - 0.5) / 0.32) ** 2 + ((y - 0.46) / 0.20) ** 2))
    rgba = np.dstack([np.full((n, n), c) for c in (150, 158, 176)] + [alpha * 255]).astype(np.uint8)
    im = Image.fromarray(rgba, "RGBA").resize((big, big), Image.BICUBIC)
    save_over(im, mask, n, "fog")


def save_over(im: Image.Image, mask: Image.Image, n: int, name: str) -> None:
    alpha = np.asarray(im.getchannel("A")).astype(float) * np.asarray(mask).astype(float) / 255
    im.putalpha(Image.fromarray(np.uint8(alpha)))
    im.resize((n, n), Image.LANCZOS).save(OUT / "drawables" / f"weather_{name}.png")


def rim() -> None:
    """The rim, a ring of cast bronze in two parts with a dark band between: bevelled, brushed
    round, lit by the room from the upper left, and shadowed where the band meets the metal. The
    sun's own light is laid on by the watch, where the sun is."""
    n, k = 454, 3
    big = n * k
    y, x = np.mgrid[0:big, 0:big]
    dx, dy = (x + 0.5 - big / 2) / k, (y + 0.5 - big / 2) / k
    r = np.hypot(dx, dy)
    ux, uy = dx / np.maximum(r, 1e-6), dy / np.maximum(r, 1e-6)
    out = np.zeros((big, big, 3))
    light = np.array([-0.55, -0.62, 0.56])
    light /= np.linalg.norm(light)
    half = light + np.array([0, 0, 1.0])
    half /= np.linalg.norm(half)
    grain = Noise(41, 3, 48)
    brushed = grain(np.clip(r / 240, 0, 1), np.full_like(r, 0.5))
    brushed = (brushed - brushed.mean()) / brushed.std()
    angle = np.arctan2(dx, -dy)

    def ring(a: float, b: float, tall: float) -> np.ndarray:
        t = np.clip((r - a) / (b - a), 0, 1)
        # A rounded bevel: steep at both edges, flat on top.
        slope = tall * math.pi * np.cos(math.pi * t) / (b - a)
        nx, ny, nz = -slope * ux, -slope * uy, np.ones_like(r)
        size = np.sqrt(nx**2 + ny**2 + nz**2)
        nx, ny, nz = nx / size, ny / size, nz / size
        diffuse = np.clip(nx * light[0] + ny * light[1] + nz * light[2], 0, 1)
        spec = np.clip(nx * half[0] + ny * half[1] + nz * half[2], 0, 1) ** 30
        # Metal shows its surroundings more than its own colour: dark bronze, warm where it
        # turns to the light, and a pale highlight.
        dark, mid, pale = np.array([0.16, 0.105, 0.075]), np.array([0.78, 0.57, 0.37]), np.array([1.0, 0.92, 0.78])
        # Polished: even the top, facing straight out, shows a good deal of warm metal.
        c = dark + (mid - dark) * (0.30 + 0.70 * diffuse**1.2)[..., None]
        c = c + (pale - c) * (spec * 0.9)[..., None]
        # A cool light thrown back from below right, so the shaded side is not dead.
        back = np.clip(nx * 0.6 + ny * 0.6 + nz * 0.2, 0, 1)
        c = c + np.array([0.10, 0.11, 0.15]) * (back**2)[..., None]
        # Brushed round: fine lines that follow the ring, and a broad sheen where the room is.
        c *= (1 + 0.07 * brushed + 0.10 * np.cos(angle * 2 + 0.8) * 0.5)[..., None]
        # Dark at the very edges, where the bevel meets the band.
        c *= (0.30 + 0.70 * smooth(0, 0.10, t) * smooth(1, 0.90, t))[..., None]
        return c

    band = (r >= 195.5) & (r < 217.0)
    near = np.minimum(r - 195.5, 217.0 - r)
    tone = np.array([0.060, 0.055, 0.066]) * (1 + 0.04 * brushed)[..., None]
    tone = tone * (1 - 0.65 * np.exp(-near / 2.6))[..., None]
    out[band] = tone[band]
    inner = (r >= 184.0) & (r < 195.5)
    out[inner] = ring(184.0, 195.5, 3.2)[inner]
    outer = r >= 217.0
    out[outer] = ring(217.0, 228.5, 3.4)[outer]
    im = Image.fromarray(np.uint8(np.clip(out, 0, 1) * 255 + 0.5)).resize((n, n), Image.LANCZOS)
    im.save(OUT / "drawables" / "rim.png", optimize=True)


def drawables() -> None:
    """drawables.xml, for the pictures made here."""
    rows = [("LauncherIcon", "launcher_icon.png", False), ("Rim", "rim.png", True), ("Sun", "sun.png", True)]
    tones = [("Night", "night"), ("Dusk", "dusk"), ("DuskAm", "dusk_am"), ("Golden", "golden"), ("GoldenAm", "golden_am"), ("Low", "low"), ("High", "high")]
    for rid, name in tones:
        rows.append((f"Glass{rid}", f"glass_{name}.png", True))
        rows.append((f"Glass{rid}Cloudy", f"glass_{name}_cloudy.png", True))
    rows.append(("GlassNightPartly", "glass_night_partly.png", True))
    for name in ["rain", "snow", "fog"]:
        rows.append((f"Weather{name.title()}", f"weather_{name}.png", True))
    for name in GLOWS:
        rows.append((f"Glow{name.title()}", f"glow_{name}.png", True))
    xml = [f'    <bitmap id="{rid}" filename="{f}"{" packingFormat=\"png\"" if png else ""}/>' for rid, f, png in rows]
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
            # The sheen: a broad soft crescent, brightest a little inside the rim at the upper left.
            along = max(0.0, (-dx - dy) / math.sqrt(2) / max(e, 1e-6)) if e > 0 else 0
            sheen = 0.16 * along ** 3 * math.exp(-(((e - 0.80) / 0.11) ** 2))
            sheen += 0.05 * math.exp(-(((dx + 0.38) / 0.30) ** 2 + ((dy + 0.46) / 0.16) ** 2))
            px[x, y] = tuple(round(v * dark + (255 - v * dark) * sheen) for v in (r, g, b))


def sun() -> None:
    """The sun on the rim: a white-hot core, a warm bloom and a faint flare, on transparency."""
    n, k = 128, 3
    big = n * k
    im = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    px = im.load()
    c = big / 2
    for y in range(big):
        for x in range(big):
            dx, dy = (x - c) / k, (y - c) / k
            d = math.hypot(dx, dy)
            core = max(0.0, min(1.0, (11 - d) / 2))
            bloom = math.exp(-((d / 13) ** 2)) * 1.0 + math.exp(-((d / 30) ** 2)) * 0.6 + math.exp(-((d / 56) ** 2)) * 0.25
            flare = math.exp(-((dy / 1.3) ** 2)) * math.exp(-((dx / 58) ** 2)) * 0.6
            flare += math.exp(-((dx / 1.0) ** 2)) * math.exp(-((dy / 26) ** 2)) * 0.3
            # Gone well before the picture's edge, or the faint flare shows a box on the band.
            glow = min(1.0, bloom + flare) * max(0.0, 1 - (max(abs(dx), abs(dy)) / (n / 2)) ** 4)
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


GLOWS = {"low": (255, 137, 89), "mid": (255, 190, 130), "high": (255, 225, 175), "moon": (170, 166, 200)}


def glows() -> None:
    """The light round the lamp, one picture per colour: the watch's 16-bit screen rounds a
    pile of faint circles off toward green, a single picture with see-through edges it does not."""
    n = 248
    c = n / 2
    for name, col in GLOWS.items():
        im = Image.new("RGBA", (n, n), (0, 0, 0, 0))
        px = im.load()
        for y in range(n):
            for x in range(n):
                d = math.hypot(x + 0.5 - c, y + 0.5 - c)
                edge = max(0.0, 1 - d / c)
                a = (0.42 * math.exp(-d / 46) + 0.14 * math.exp(-d / 14)) * edge ** 0.7
                if name == "moon":
                    a *= 0.95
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


def shadows(font: ImageFont.FreeTypeFont, chars: str, blur: float, pad: int) -> None:
    rows = []
    xml = []
    for ch in chars:
        l, t, r, b = font.getbbox(ch)
        w, h = r - l + 2 * pad, b - t + 2 * pad
        g = Image.new("L", (w, h), 0)
        ImageDraw.Draw(g).text((pad - l, pad - t), ch, font=font, fill=255)
        g = g.filter(ImageFilter.GaussianBlur(blur)).point(lambda v: round(v * 0.62))
        im = Image.new("RGBA", (w, h), (0, 10, 40, 0))
        im.putalpha(g)
        name = "colon" if ch == ":" else ch
        im.save(OUT / "drawables" / f"shadow_{name}.png")
        rows.append(f"        [{l - pad}, {t - pad}]")
        rid = "ShadowColon" if ch == ":" else f"Shadow{ch}"
        xml.append(f'    <bitmap id="{rid}" filename="shadow_{name}.png" packingFormat="png" />')
    (OUT / "drawables" / "shadows.xml").write_text("<drawables>\n" + "\n".join(xml) + "\n</drawables>\n")
    ids = ", ".join(f"Rez.Drawables.Shadow{c}" for c in chars[:-1]) + ", Rez.Drawables.ShadowColon"
    code = f"""// Made by tools/make_assets.py: where each figure's shadow sits against the pen, for 0-9 and ':'.
import Toybox.Lang;

module Shadow {{
    const AT = [
{",\n".join(rows)},
    ];

    function ids() as Array {{
        return [{ids}];
    }}
}}
"""
    (OUT.parent / "source" / "Shadow.mc").write_text(code)


def fonts(woff2: Path) -> None:
    tt = TTFont(woff2)
    tt.flavor = None
    data = BytesIO()
    tt.save(data)

    def face(size: int, weight: int) -> ImageFont.FreeTypeFont:
        f = ImageFont.truetype(BytesIO(data.getvalue()), size)
        f.set_variation_by_axes([weight])
        return f

    # The time, as on the web: weight 600, letters 0.045 em closer. 19 % of the clock's width there.
    size = round(0.178 * 1100 * SCALE)
    digits = "0123456789:"
    bmfont(face(size, 600), digits, "time", spacing=-0.045 * size)
    # Its shadow, the same figures blurred in the web clock's deep blue, one picture each: a
    # watch font has one alpha step too few for a soft shadow and shows the box round each figure.
    shadows(face(size, 600), digits, blur=size * 0.11, pad=round(size * 0.36))
    # The line under it and the compass, weight 500.
    letters = "abcdefghijklmnopqrstuvwxyz0123456789 :NESW-\u00b0\u00b7"
    bmfont(face(round(0.041 * 1100 * SCALE) + 1, 500), letters, "line")
    bmfont(face(round(0.041 * 1100 * SCALE) + 1, 500), letters, "line_shadow", blur=2.2, pad=5)
    bmfont(face(15, 600), "NESW", "compass")


if __name__ == "__main__":
    (OUT / "fonts").mkdir(exist_ok=True)
    glass(Path(sys.argv[1]))
    weather()
    rim()
    sun()
    glows()
    drawables()
    fonts(Path(sys.argv[2]))
