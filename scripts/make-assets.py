"""Generate the static image assets: app icon set, splash marks, favicon and a small-size preview.

The mark is Mochi, the mascot the user picked on 16 Dec 2026: a round protein-lava blob with pixel
eyes, blush and a little drip (docs/DESIGN.md, "Mascot"). An earlier dot-matrix "A" was replaced. Run: python scripts/make-assets.py   (needs Pillow). Output is committed, so this
only needs re-running when the look changes. Deterministic.
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
IMAGES = ROOT / "assets" / "images"
PREVIEW = ROOT / "docs" / "screenshots" / "icon-preview.png"

NIGHT = (10, 10, 10)  # Night bg #0A0A0A
NIGHT_INK = (237, 237, 237)  # Night ink #EDEDED
PAPER = (243, 240, 232)  # Paper bg #F3F0E8
INK = (17, 17, 17)  # Paper ink #111111
RED = (255, 45, 45)  # the one red signal #FF2D2D
WHITE = (255, 255, 255)
CLEAR = (0, 0, 0, 0)

LAVA = (255, 90, 31)  # Paper protein lava #FF5A1F
BLUSH = (255, 180, 200)  # habit pink #FFB4C8
SS = 4  # supersample for smooth edges

# Mochi, the mascot, in a 120-unit design box (same geometry as the approved mockup SVG).
BODY = [((30, 62), (30, 38), (46, 26), (60, 26)), ((60, 26), (74, 26), (90, 38), (90, 62)),
        ((90, 62), (90, 80), (78, 90), (60, 90)), ((60, 90), (42, 90), (30, 80), (30, 62))]
DRIP = [((65, 86), (65, 95), (69, 98), (71.5, 98)), ((71.5, 98), (75, 98), (78, 94), (77, 83))]
DROPLET = (72, 104, 2.8)  # a bead falling off the drip: reads as 'dripping', not 'balloon string'
EYES = [(46, 52), (67, 52)]  # top-left of each 7x10 eye
BLUSHES = [(42, 68), (78, 68)]
CENTRE, EXTENT = (60, 66), 80  # bounding box centre and height of the drawing, in units


def _bez(pts, n=24):
    """Sample a quadratic or cubic Bezier segment into points."""
    out = []
    for i in range(n + 1):
        t = i / n
        if len(pts) == 3:
            (a, b, c) = pts
            out.append(tuple((1 - t) ** 2 * a[k] + 2 * (1 - t) * t * b[k] + t * t * c[k] for k in (0, 1)))
        else:
            (a, b, c, d) = pts
            out.append(tuple((1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k]
                             + 3 * (1 - t) * t * t * c[k] + t ** 3 * d[k] for k in (0, 1)))
    return out


def mark(size: int, height_frac: float, bg, mono: bool = False) -> Image.Image:
    """Mochi centred on `bg` (RGBA), `height_frac` of the canvas tall. `mono` = white silhouette
    with the face cut out, for Android's themed icon (it tints the alpha only)."""
    big = size * SS
    img = Image.new("RGBA", (big, big), bg)
    d = ImageDraw.Draw(img)
    u = big * height_frac / EXTENT
    ox, oy = big / 2 - CENTRE[0] * u, big / 2 - CENTRE[1] * u
    P = lambda x, y: (ox + x * u, oy + y * u)  # noqa: E731
    body = WHITE if mono else LAVA
    face = CLEAR if mono else INK + (255,)
    d.polygon([P(*q) for seg in BODY for q in _bez(seg)], fill=body + (255,))
    d.polygon([P(*q) for seg in DRIP for q in _bez(seg, 12)], fill=body + (255,))
    dx, dy, dr = DROPLET
    d.ellipse((*P(dx - dr, dy - dr), *P(dx + dr, dy + dr)), fill=body + (255,))
    if not mono:
        for bx, by in BLUSHES:
            d.ellipse((*P(bx - 5, by - 3), *P(bx + 5, by + 3)), fill=BLUSH + (230,))
    for ex, ey in EYES:
        d.rounded_rectangle((*P(ex, ey), *P(ex + 7, ey + 10)), radius=2 * u, fill=face)
    smile = [P(*q) for q in _bez(((55, 70), (60, 75), (65, 70)), 16)]
    d.line(smile, fill=face, width=max(1, round(3 * u)), joint="curve")
    for end in (smile[0], smile[-1]):  # round caps
        r = 1.5 * u
        d.ellipse((end[0] - r, end[1] - r, end[0] + r, end[1] + r), fill=face)
    return img.resize((size, size), Image.LANCZOS)


def launcher(fg: Image.Image, plate, px: int, shape: str) -> Image.Image:
    """What a launcher shows: the centre 72 of the 108 dp adaptive canvas, under a mask."""
    full = Image.new("RGBA", fg.size, plate + (255,))
    full.alpha_composite(fg)
    crop = round(fg.size[0] * 18 / 108)
    full = full.crop((crop, crop, fg.size[0] - crop, fg.size[0] - crop)).resize(
        (px, px), Image.LANCZOS
    )
    m = Image.new("L", (px * SS, px * SS), 0)
    d = ImageDraw.Draw(m)
    if shape == "circle":
        d.ellipse((0, 0, px * SS - 1, px * SS - 1), fill=255)
    else:
        d.rounded_rectangle((0, 0, px * SS - 1, px * SS - 1), radius=px * SS * 0.3, fill=255)
    out = Image.new("RGBA", (px, px), CLEAR)
    out.paste(full, (0, 0), m.resize((px, px), Image.LANCZOS))
    return out


def preview(fg: Image.Image, mono: Image.Image) -> None:
    """48 px launcher renders (circle, squircle, Android 13 themed) on dark and light wallpapers,
    at 1:1 and blown up 4× with nearest-neighbour so the real pixels show."""
    themed = Image.new("RGBA", mono.size, CLEAR)
    themed.paste(Image.new("RGBA", mono.size, (36, 52, 30, 255)), (0, 0), mono.getchannel("A"))
    cells = [
        launcher(fg, NIGHT, 48, "circle"),
        launcher(fg, NIGHT, 48, "squircle"),
        launcher(themed, (214, 227, 205), 48, "circle"),
    ]
    pad, zoom = 24, 4
    w = pad + len(cells) * (48 + pad) + len(cells) * (48 * zoom + pad)
    band = 48 * zoom + 2 * pad
    sheet = Image.new("RGB", (w, 2 * band))
    for i, wall in enumerate([(32, 32, 34), (226, 222, 212)]):
        y = i * band
        sheet.paste(wall, (0, y, w, y + band))
        x = pad
        for c in cells:
            sheet.paste(c, (x, y + pad), c)
            x += 48 + pad
        for c in cells:
            z = c.resize((48 * zoom, 48 * zoom), Image.NEAREST)
            sheet.paste(z, (x, y + pad), z)
            x += 48 * zoom + pad
    PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(PREVIEW)


def main() -> None:
    IMAGES.mkdir(parents=True, exist_ok=True)
    # iOS / legacy square icon (the OS rounds the corners)
    mark(1024, 0.66, NIGHT + (255,)).save(IMAGES / "icon.png")
    # adaptive: Mochi stays inside the 66 dp safe circle of the 108 dp canvas
    fg = mark(1024, 0.5, CLEAR)
    fg.save(IMAGES / "android-icon-foreground.png")
    Image.new("RGB", (1024, 1024), NIGHT).save(IMAGES / "android-icon-background.png")
    mono = mark(1024, 0.5, CLEAR, mono=True)
    mono.save(IMAGES / "android-icon-monochrome.png")
    # splash: the same Mochi on cream (light) and black (dark); bg comes from app.json
    mark(512, 0.62, CLEAR).save(IMAGES / "splash-icon.png")
    mark(512, 0.62, CLEAR).save(IMAGES / "splash-icon-dark.png")
    mark(48, 0.78, NIGHT + (255,)).save(IMAGES / "favicon.png")
    preview(fg, mono)


if __name__ == "__main__":
    main()
    print("assets written to", IMAGES, "and", PREVIEW)
