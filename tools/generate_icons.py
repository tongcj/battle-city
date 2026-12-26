#!/usr/bin/env python3
"""Regenerate the PWA/Home Screen icons (icons/icon-192.png, icon-512.png).

Requires Pillow:  pip install pillow
Run from the repository root:  python3 tools/generate_icons.py
The PNGs are generated rather than checked in through the GitHub connector,
which only pushes UTF-8 text files.
"""

import os

from PIL import Image, ImageDraw


def draw_icon(size: int) -> Image.Image:
    s = size / 512
    img = Image.new("RGB", (size, size), (16, 19, 28))
    d = ImageDraw.Draw(img)
    # Brick backdrop rows at the bottom.
    for row in range(3):
        y = size - (row + 1) * int(46 * s)
        for col in range(-1, 6):
            x = col * int(104 * s) + (int(52 * s) if row % 2 else 0)
            d.rounded_rectangle(
                [x + 3 * s, y + 3 * s, x + 100 * s, y + 42 * s],
                radius=6 * s,
                fill=(168, 82, 48),
            )
    # Treads.
    for side in (-1, 1):
        cx = size / 2 + side * 118 * s
        d.rounded_rectangle(
            [cx - 42 * s, 150 * s, cx + 42 * s, 392 * s],
            radius=36 * s,
            fill=(34, 38, 46),
        )
        for i in range(6):
            y = 172 * s + i * 38 * s
            d.rectangle([cx - 30 * s, y, cx + 30 * s, y + 16 * s], fill=(74, 81, 96))
    # Hull.
    d.rounded_rectangle(
        [size / 2 - 92 * s, 168 * s, size / 2 + 92 * s, 398 * s],
        radius=30 * s,
        fill=(232, 195, 60),
    )
    d.rectangle([size / 2 - 92 * s, 348 * s, size / 2 + 92 * s, 398 * s], fill=(154, 122, 20))
    # Barrel.
    d.rectangle([size / 2 - 17 * s, 62 * s, size / 2 + 17 * s, 190 * s], fill=(154, 122, 20))
    d.rounded_rectangle(
        [size / 2 - 27 * s, 48 * s, size / 2 + 27 * s, 82 * s],
        radius=8 * s,
        fill=(232, 195, 60),
    )
    # Turret.
    d.ellipse(
        [size / 2 - 76 * s, 196 * s, size / 2 + 76 * s, 348 * s],
        fill=(232, 195, 60),
        outline=(154, 122, 20),
        width=max(2, int(10 * s)),
    )
    d.ellipse([size / 2 - 30 * s, 242 * s, size / 2 + 30 * s, 302 * s], fill=(154, 122, 20))
    d.ellipse([size / 2 - 13 * s, 259 * s, size / 2 + 13 * s, 285 * s], fill=(255, 243, 214))
    return img


def main() -> None:
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    icons_dir = os.path.join(root, "icons")
    os.makedirs(icons_dir, exist_ok=True)
    for size in (192, 512):
        path = os.path.join(icons_dir, f"icon-{size}.png")
        draw_icon(size).save(path)
        print(f"wrote {path}")


if __name__ == "__main__":
    main()
