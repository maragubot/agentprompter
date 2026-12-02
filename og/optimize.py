"""usage: optimize.py <in.png> <out.png> [colors]

Flattens to RGB and saves optimized. With colors, builds an octree palette and
remaps with Floyd-Steinberg dithering (Pillow only dithers when given a palette).
"""
import os
import sys

from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
colors = int(sys.argv[3]) if len(sys.argv) > 3 else 0
im = Image.open(src).convert("RGB")
if colors:
    pal = im.quantize(colors=colors, method=Image.Quantize.FASTOCTREE)
    im = im.quantize(palette=pal, dither=Image.Dither.FLOYDSTEINBERG)
im.save(dst, optimize=True)
print(dst, os.path.getsize(dst), im.size, im.mode)
