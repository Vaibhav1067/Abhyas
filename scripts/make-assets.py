"""Generate the static image assets: app icon set, empty splash, favicon and a small-size preview.

The mark is "Raise the bar": the ā of Abhyās, a round a under the bar you keep raising. Its numbers
are the ones in src/ui/logo.ts, which the app draws when it starts. (Mochi, the icon before it, stays
the mascot inside the app.) Run: python scripts/make-assets.py   (needs Pillow). Output is committed,
so this only needs re-running when the look changes. Deterministic.
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
IMAGES = ROOT / "assets" / "images"
PREVIEW = ROOT / "docs" / "screenshots" / "icon-preview.png"

NIGHT = (10, 10, 10)  # Night bg #0A0A0A
PAPER = (243, 240, 232)  # Paper bg #F3F0E8
WHITE = (255, 255, 255)
CLEAR = (0, 0, 0, 0)

LAVA = (255, 90, 31)  # Paper protein lava #FF5A1F
SS = 4  # supersample for smooth edges

# the mark on a 256 grid, as in src/ui/logo.ts
DISC = (117.65, 156, 74)
HOLE = (129.65, 149, 29)
STEM = (167.35, 82, 45, 148)
BAR = (43.65, 27, 168.7, 38)
CENTRE, EXTENT = (128, 128.5), 203


def mark(size: int, height_frac: float, bg, mono: bool = False) -> Image.Image:
    """The mark centred on `bg` (RGBA), `height_frac` of the canvas tall. `mono` = all white, for
    Android's themed icon (it tints the alpha only)."""
    big = size * SS
    u = big * height_frac / EXTENT
    P = lambda x, y: (big / 2 + (x - CENTRE[0]) * u, big / 2 + (y - CENTRE[1]) * u)  # noqa: E731
    disc = lambda x, y, r: (*P(x - r, y - r), *P(x + r, y + r))  # noqa: E731
    rect = lambda x, y, w, h: (*P(x, y), *P(x + w, y + h))  # noqa: E731
    letter = Image.new("L", (big, big), 0)
    d = ImageDraw.Draw(letter)
    d.ellipse(disc(*DISC), fill=255)
    d.rectangle(rect(*STEM), fill=255)
    d.ellipse(disc(*HOLE), fill=0)
    bar = Image.new("L", (big, big), 0)
    ImageDraw.Draw(bar).rectangle(rect(*BAR), fill=255)
    img = Image.new("RGBA", (big, big), bg)
    img.paste((WHITE if mono else LAVA) + (255,), (0, 0), letter)
    img.paste((WHITE if mono else PAPER) + (255,), (0, 0), bar)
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
    mark(1024, 0.6, NIGHT + (255,)).save(IMAGES / "icon.png")
    # adaptive: the corners stay inside the 66 dp safe circle of the 108 dp canvas
    fg = mark(1024, 0.43, CLEAR)
    fg.save(IMAGES / "android-icon-foreground.png")
    Image.new("RGB", (1024, 1024), NIGHT).save(IMAGES / "android-icon-background.png")
    mono = mark(1024, 0.43, CLEAR, mono=True)
    mono.save(IMAGES / "android-icon-monochrome.png")
    # splash: an empty plate (app.json has its colour); Android would show the launcher icon without
    # an image, and the logo has to drop in from nothing (src/ui/LaunchIntro.tsx)
    Image.new("RGBA", (512, 512), CLEAR).save(IMAGES / "splash-icon.png")
    mark(48, 0.78, NIGHT + (255,)).save(IMAGES / "favicon.png")
    preview(fg, mono)


if __name__ == "__main__":
    main()
    print("assets written to", IMAGES, "and", PREVIEW)
