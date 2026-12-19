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
from PIL import Image, ImageDraw, ImageFilter, ImageFont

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
        disc = im.crop((CENTRE - GLASS, CENTRE - GLASS, CENTRE + GLASS, CENTRE + GLASS)).resize((side, side), Image.LANCZOS)
        dome(disc)
        mask = Image.new("L", (side * 4, side * 4), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, side * 4 - 1, side * 4 - 1), fill=255)
        disc.putalpha(mask.resize((side, side), Image.LANCZOS))
        disc.save(OUT / "drawables" / f"glass_{name}.png")
        # The morning light comes from the other side.
        if name in ("dusk", "golden"):
            disc.transpose(Image.FLIP_LEFT_RIGHT).save(OUT / "drawables" / f"glass_{name}_am.png")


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
            glow = min(1.0, bloom + flare)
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
    letters = "abcdefghijklmnopqrstuvwxyz0123456789 :NESW"
    bmfont(face(round(0.041 * 1100 * SCALE) + 1, 500), letters, "line")
    bmfont(face(round(0.041 * 1100 * SCALE) + 1, 500), letters, "line_shadow", blur=2.2, pad=5)
    bmfont(face(15, 600), "NESW", "compass")


if __name__ == "__main__":
    (OUT / "fonts").mkdir(exist_ok=True)
    glass(Path(sys.argv[1]))
    sun()
    glows()
    fonts(Path(sys.argv[2]))
