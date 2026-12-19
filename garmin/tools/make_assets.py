"""Makes the watch face's bitmaps and fonts from the web clock.

    python garmin/tools/make_assets.py <captures> <font.woff2>

<captures> holds night.png, dusk.png, golden.png, low.png and high.png: the web clock at
1100 px in a 1200 x 1200 window, centred, held at a time with `time`, without `live`, and
with its figures hidden (`::part(time)` and `::part(next)` at font-size 0). They were taken
on days of new moon, so no moon is baked into the glass:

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
    side = round(2 * GLASS * SCALE)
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
        mask = Image.new("L", (side * 4, side * 4), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, side * 4 - 1, side * 4 - 1), fill=255)
        disc.putalpha(mask.resize((side, side), Image.LANCZOS))
        disc.save(OUT / "drawables" / f"glass_{name}.png")
        # The morning light comes from the other side.
        if name in ("dusk", "golden"):
            disc.transpose(Image.FLIP_LEFT_RIGHT).save(OUT / "drawables" / f"glass_{name}_am.png")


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

    def face(size: int, weight: int) -> ImageFont.FreeTypeFont:
        f = ImageFont.truetype(BytesIO(data.getvalue()), size)
        f.set_variation_by_axes([weight])
        return f

    # The time, as on the web: weight 600, letters 0.045 em closer. 19 % of the clock's width there.
    size = round(0.178 * 1100 * SCALE)
    digits = "0123456789:"
    bmfont(face(size, 600), digits, "time", spacing=-0.045 * size)
    # Its shadow, the same figures blurred, drawn first in a deep blue.
    bmfont(face(size, 600), digits, "time_shadow", spacing=-0.045 * size, blur=size * 0.16, pad=round(size * 0.4))
    # The line under it and the compass, weight 500.
    letters = "abcdefghijklmnopqrstuvwxyz0123456789 :NESW"
    bmfont(face(round(0.041 * 1100 * SCALE) + 1, 500), letters, "line")
    bmfont(face(round(0.041 * 1100 * SCALE) + 1, 500), letters, "line_shadow", blur=2.2, pad=5)
    bmfont(face(15, 600), "NESW", "compass")


if __name__ == "__main__":
    (OUT / "fonts").mkdir(exist_ok=True)
    glass(Path(sys.argv[1]))
    sun()
    fonts(Path(sys.argv[2]))
