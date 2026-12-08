#!/usr/bin/env python3
"""Regenerate the Vassgo app icons from the master brand mark.

Run with Pillow installed:

    pip install pillow
    python3 scripts/generate-brand-icons.py

Everything is derived from public/brand/vassgo-icon-white.png, which is the
white Vassgo arch on a transparent canvas. Two traps live in that master file:
the arch only occupies the left 169 of its 248 columns, and a single stray
opaque pixel sits in the far right column. So a naive resize scales dead space
along with the mark, and even a plain alpha bounding box is dragged 79px wide by
that one pixel — both leave the arch sitting left of centre. Every size below is
built from the *largest connected component* of the master, then centred on the
brand terracotta, so the geometry is correct by construction.

Two families are produced:

  vassgo-icon-v3-*      purpose "any" — shown whole (browser tabs, the Chrome
                        "Add to home screen" dialog, iOS). The mark fills 66% of
                        the canvas; the small favicon sizes go bolder because a
                        16px tab icon needs the extra weight to read at all.

  vassgo-maskable-v3-*  purpose "maskable" — Android crops these to the
                        launcher's own shape. Android guarantees only the centre
                        circle of 80% diameter, so the mark's half-diagonal must
                        stay inside a radius of 0.40*canvas. For this arch
                        (aspect 0.82) that caps the height at 61.8%; 56% is used
                        for margin, which survives the circle, squircle and
                        rounded-square masks with nothing clipped.

The `v3` in the filenames is deliberate. Chrome caches home screen icons by URL,
so reusing icon-192.png / icon-512.png would let a phone that already installed
the old shortcut keep serving the stale bitmap. New names force a fresh fetch.
"""

from __future__ import annotations

import pathlib

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
APP = ROOT / "src" / "app"

MASTER = PUBLIC / "brand" / "vassgo-icon-white.png"

# Brand terracotta — the same #8C2D13 used for the manifest theme_color.
TERRACOTTA = (140, 45, 19, 255)

# Fraction of the canvas the mark's height occupies, per family.
STANDARD_SCALE = 0.66
FAVICON_SCALE = 0.78  # tab-sized icons need a bolder mark to stay legible
MASKABLE_SCALE = 0.56  # keeps the whole mark inside Android's 80% safe circle


def load_mark() -> Image.Image:
    """The master mark: its largest connected component, cropped tight.

    Anything not part of that component (the stray right-edge pixel) is erased
    rather than merely cropped away, so it cannot reappear at any scale.
    """
    master = Image.open(MASTER).convert("RGBA")
    alpha = master.split()[3].load()
    width, height = master.size

    seen = [[False] * width for _ in range(height)]
    best: list[tuple[int, int]] = []

    for start_y in range(height):
        for start_x in range(width):
            if seen[start_y][start_x] or alpha[start_x, start_y] == 0:
                continue
            component: list[tuple[int, int]] = []
            stack = [(start_x, start_y)]
            seen[start_y][start_x] = True
            while stack:
                x, y = stack.pop()
                component.append((x, y))
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < width and 0 <= ny < height:
                        if not seen[ny][nx] and alpha[nx, ny] != 0:
                            seen[ny][nx] = True
                            stack.append((nx, ny))
            if len(component) > len(best):
                best = component

    if not best:
        raise SystemExit(f"{MASTER} has no visible pixels")

    xs = [x for x, _ in best]
    ys = [y for _, y in best]
    left, right, top, bottom = min(xs), max(xs), min(ys), max(ys)

    mark = Image.new("RGBA", (right - left + 1, bottom - top + 1), (255, 255, 255, 0))
    source = master.load()
    target = mark.load()
    for x, y in best:
        target[x - left, y - top] = source[x, y]

    dropped = sum(1 for row in seen for cell in row if cell) - len(best)
    print(
        f"largest component {mark.width}x{mark.height} at ({left},{top}); "
        f"dropped {dropped} stray pixel(s)"
    )
    return mark


def render(mark: Image.Image, size: int, scale: float) -> Image.Image:
    """Centre `mark` at `scale` of `size` on a full-bleed terracotta square."""
    target_h = round(size * scale)
    target_w = round(mark.width * target_h / mark.height)
    resized = mark.resize((target_w, target_h), Image.LANCZOS)

    canvas = Image.new("RGBA", (size, size), TERRACOTTA)
    canvas.alpha_composite(resized, ((size - target_w) // 2, (size - target_h) // 2))
    return canvas


def main() -> None:
    mark = load_mark()
    written: list[tuple[pathlib.Path, int]] = []

    def save(image: Image.Image, path: pathlib.Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        image.save(path, format="PNG", optimize=True)
        written.append((path, image.width))

    # purpose "any"
    for size in (48, 96, 192, 512):
        scale = FAVICON_SCALE if size <= 96 else STANDARD_SCALE
        save(render(mark, size, scale), PUBLIC / f"vassgo-icon-v3-{size}.png")

    # Apple touch icon — iOS rounds the corners itself, so it wants no padding
    # beyond the standard scale and no alpha channel.
    apple = render(mark, 180, STANDARD_SCALE).convert("RGB").convert("RGBA")
    save(apple, PUBLIC / "vassgo-apple-v3.png")

    # purpose "maskable"
    for size in (192, 512):
        save(render(mark, size, MASKABLE_SCALE), PUBLIC / f"vassgo-maskable-v3-{size}.png")

    # A real multi-resolution .ico. The previous favicon.ico was a PNG that had
    # simply been given an .ico extension, which Next.js then served as
    # image/x-icon.
    ico_path = APP / "favicon.ico"
    render(mark, 48, FAVICON_SCALE).save(
        ico_path, format="ICO", sizes=[(16, 16), (32, 32), (48, 48)]
    )
    header = ico_path.read_bytes()[:4]
    if header != b"\x00\x00\x01\x00":
        raise SystemExit(f"{ico_path} is not a real ICO (header {header!r})")
    print(f"wrote {ico_path.relative_to(ROOT)} (16/32/48, valid ICO header)")

    for path, size in written:
        print(f"wrote {path.relative_to(ROOT)} ({size}x{size})")


if __name__ == "__main__":
    main()
