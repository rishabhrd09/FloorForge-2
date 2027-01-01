"""Labelled picture sheets from the fixed-camera pictures of capture.mjs.

    .venv/bin/python scripts/gokul_aaa/sheets.py before tmp/gokul-aaa/before-fixed docs/gokul-aaa          # one set: faces and places, three lights
    .venv/bin/python scripts/gokul_aaa/sheets.py pairs  tmp/gokul-aaa/before-fixed tmp/gokul-aaa/after-fixed docs/gokul-aaa   # before beside after
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
CAMS = json.loads((ROOT / 'scripts/gokul_aaa/cameras.json').read_text())
LIGHTS = [('morning', 'Morning'), ('golden', 'Golden hour'), ('night', 'Night')]
INK, PAPER, GAP, BAR = (235, 232, 224), (22, 21, 20), 8, 40


def font(px):
    for f in ('/System/Library/Fonts/Supplemental/Arial.ttf', '/System/Library/Fonts/Helvetica.ttc'):
        if Path(f).exists():
            return ImageFont.truetype(f, px)
    return ImageFont.load_default()


def name(cid):
    kind, _, rest = cid.partition('-')
    return rest.replace('-', ' ').title() + {'walk': ' · on foot', 'wide': ' · wide'}.get(kind, '')


def grid(cells, cols, size, out, heads=None):
    """cells: (label, path) row by row; each picture is fitted to `size`."""
    w, h = size
    rows = -(-len(cells) // cols)
    top = BAR if heads else 0
    im = Image.new('RGB', (cols * (w + GAP) + GAP, top + rows * (h + BAR + GAP) + GAP), PAPER)
    d = ImageDraw.Draw(im)
    for i, t in enumerate(heads or []):
        d.text((GAP + i * (w + GAP) + 6, 8), t, fill=INK, font=font(24))
    for i, (label, path) in enumerate(cells):
        x, y = GAP + (i % cols) * (w + GAP), top + GAP + (i // cols) * (h + BAR + GAP)
        im.paste(Image.open(path).convert('RGB').resize((w, h), Image.LANCZOS), (x, y))
        d.text((x + 6, y + h + 7), label, fill=INK, font=font(22))
    im.save(out, quality=86, optimize=True, progressive=True)
    print(out, im.size, f'{Path(out).stat().st_size / 1e6:.2f} MB')


if __name__ == '__main__':
    faces = [c['id'] for c in CAMS['cameras'] if c['id'].startswith('face-')]
    places = [c['id'] for c in CAMS['cameras'] if not c['id'].startswith('face-')]
    if sys.argv[1] == 'before':
        src, out = Path(sys.argv[2]), Path(sys.argv[3])
        grid([(f'{name(c)} · {t}', src / f'{c}--{k}.jpg') for k, t in LIGHTS for c in faces], len(faces), (336, 420), out / 'before-faces.jpg')
        grid([(name(c), src / f'{c}--{k}.jpg') for c in places for k, _ in LIGHTS], 3, (800, 500), out / 'before-places.jpg', heads=[t for _, t in LIGHTS])
    else:
        a, b, out = map(Path, sys.argv[2:5])
        for k, t in LIGHTS:
            grid([(f'{name(c)} · {w}', p / f'{c}--{k}.jpg') for c in faces for w, p in (('before', a), ('after', b))], 4, (480, 600), out / f'pairs-faces-{k}.jpg')
            grid([(f'{name(c)} · {w}', p / f'{c}--{k}.jpg') for c in places for w, p in (('before', a), ('after', b))], 2, (960, 600), out / f'pairs-places-{k}.jpg')
