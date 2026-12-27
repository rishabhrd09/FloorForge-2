"""Build the sculpted heads of the Vrindavan / Gokul / Krishna's World people from MakeHuman's CC0 data.

Usage:
    .venv/bin/python scripts/build_vrindavan_heads_mh.py --mpfb <unpacked mpfb2 plugin zip> --skins <folder of skins>

Sources (CC0 1.0, see licenses/viewer-js/makehuman-assets/NOTICE.md): MPFB 2's ``data/3dobjs/base.obj`` (hm08 base
mesh), ``data/targets/**`` (age, face shape and expression units), ``data/rigs/standard/weights.default.json``; the
system assets pack's ``skins/`` (only the face box of the head island is read).

Why: the people kit's head is a light re-topology with its features painted on: no lids that close, no eyeball, one
face for everybody. Here every character group has a face of its own (a chubby four year old, a youth with full cheeks
and long lotus eyes, women, men, elders), at the base mesh's full detail, with
  - an eyeball (cornea and all) turned by a bone, upper lids that slide over it (weights from the eye-closure unit),
    a jaw (weights of the rig's jaw) and the two corners of a smile (weights from the corner-puller unit);
  - a face texture per age and sex: the photographed skin as a ratio to its own tone, with brows, kajal line, lips and
    the blush of the cheeks painted in the head's own front view (every texel knows its point on the head).
The heads share one topology, UV layout and one set of weights. Children's heads are written at the adult skull's size
(the figures' child map scales them), so hair, crowns and ornaments fit all of them.

Output: ``web/viewer/src/dream-city/vrindavan-heads.generated.js``.
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import re
import sys
import zlib
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_vrindavan_bodies_mh import KIT_JS, KIT_SCALE, KIT_Y0, read_base, read_target, smooth  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'web/viewer/src/dream-city/vrindavan-heads.generated.js'
RACE = (('caucasian', 0.62), ('asian', 0.28), ('african', 0.10))
LR = ('l', 'r')
# the face box of the head island in UV: what the face texture covers
BOX = (0.74, 0.28, 0.26, 0.44)
TILE = (640, 1088)      # texels across u, v


def pair(name, w):
    return [(f'{name.replace("*", s)}', w) for s in LR]


EYES_BIG = lambda w: pair('eyes/*-eye-scale-incr', w)                                    # noqa: E731
EYES_OPEN = lambda w: pair('eyes/*-eye-height2-incr', w) + pair('eyes/*-eye-height1-incr', w * 0.6) + pair('eyes/*-eye-height3-incr', w * 0.6)  # noqa: E731
CHEEKS = lambda w: pair('cheek/*-cheek-volume-incr', w)                                  # noqa: E731
EARS_IN = lambda w: pair('ears/*-ear-wing-decr', w)                                      # noqa: E731
SMILE = lambda w: [('expression/units/caucasian/mouth-corner-puller', w)]               # noqa: E731
# (the face bones' weights are read off this one, whatever the heads themselves become)
RIG_SPEC = dict(age={'child': 0.42, 'young': 0.58}, female=0.62, weight=0.6, tile='youth', details=[
    *EYES_BIG(1.35), *pair('eyes/*-eye-corner2-up', 0.6), *CHEEKS(0.5), *pair('cheek/*-cheek-inner-incr', 0.2), *EARS_IN(0.7), *SMILE(0.34), ('mouth/mouth-lowerlip-volume-incr', 0.5),
    ('mouth/mouth-upperlip-volume-incr', 0.25), ('mouth/mouth-cupidsbow-incr', 0.6), ('mouth/mouth-scale-horiz-decr', 0.15), ('nose/nose-scale-horiz-decr', 0.75), ('nose/nose-volume-decr', 0.5),
    ('nose/nose-hump-decr', 0.4), ('nose/nose-point-width-decr', 0.4), ('head/head-oval', 0.45), ('chin/chin-width-decr', 0.4), ('mouth/mouth-dimples-in', 0.25), ('chin/chin-prominent-incr', 0.15)])
SPECS = {
    # Bal Krishna: a well fed little one of three, all eyes and cheeks; the lips at rest, only just turned up
    'bal': dict(age={'baby': 0.5, 'child': 0.5}, female=0.7, weight=0.5, tile='child', details=[
        *EYES_BIG(1.85), *EYES_OPEN(0.22), *pair('eyes/*-eye-corner2-up', 0.3), *pair('eyes/*-eye-trans-down', 0.25), *CHEEKS(0.62), *pair('cheek/*-cheek-trans-up', 0.35), *EARS_IN(0.9), *SMILE(0.36),
        ('mouth/mouth-upperlip-volume-incr', 0.15), ('mouth/mouth-lowerlip-volume-incr', 0.3), ('mouth/mouth-cupidsbow-incr', 0.15), ('mouth/mouth-philtrum-volume-decr', 0.4), ('mouth/mouth-scale-horiz-decr', 0.75), ('mouth/mouth-dimples-in', 0.3), *pair('eyes/*-eye-bag-decr', 0.8), *pair('eyes/*-eye-bag-in', 0.4),
        ('nose/nose-volume-decr', 0.45), ('nose/nose-scale-horiz-decr', 0.4), ('nose/nose-scale-depth-decr', 0.6), ('nose/nose-point-width-incr', 0.5), ('nose/nose-curve-concave', 0.4), ('nose/nose-point-up', 0.15),
        ('chin/chin-prominent-incr', 0.3), ('chin/chin-width-decr', 0.9), ('head/head-round', 0.4), ('head/head-fat-decr', 0.25), ('head/head-invertedtriangular', 0.3)]),
    # Balram and the gwal-bal: boys of four to seven
    'boy': dict(age={'baby': 0.38, 'child': 0.62}, female=0.35, weight=0.5, tile='child', details=[
        *EYES_BIG(1.6), *EYES_OPEN(0.1), *pair('eyes/*-eye-corner2-up', 0.25), *CHEEKS(0.5), *pair('cheek/*-cheek-trans-up', 0.3), *EARS_IN(0.7), *SMILE(0.36), ('mouth/mouth-lowerlip-volume-incr', 0.3), ('mouth/mouth-upperlip-volume-incr', 0.15),
        ('mouth/mouth-cupidsbow-incr', 0.1), ('mouth/mouth-philtrum-volume-decr', 0.3), ('mouth/mouth-scale-horiz-decr', 0.5), *pair('eyes/*-eye-bag-decr', 0.7), *pair('eyes/*-eye-bag-in', 0.3), ('nose/nose-volume-decr', 0.4), ('nose/nose-scale-horiz-decr', 0.25), ('nose/nose-scale-depth-decr', 0.35), ('nose/nose-point-up', 0.2), ('chin/chin-width-decr', 0.6), ('head/head-invertedtriangular', 0.25), ('mouth/mouth-dimples-in', 0.3)]),
    'girl': dict(age={'baby': 0.3, 'child': 0.7}, female=1.0, weight=0.38, tile='child', details=[
        *EYES_BIG(1.4), *pair('eyes/*-eye-corner2-up', 0.4), *CHEEKS(0.5), *EARS_IN(0.7), *SMILE(0.28), ('mouth/mouth-lowerlip-volume-incr', 0.5), ('mouth/mouth-scale-horiz-decr', 0.4),
        ('mouth/mouth-upperlip-volume-incr', 0.4), ('nose/nose-volume-decr', 0.4), ('nose/nose-scale-horiz-decr', 0.2), ('chin/chin-width-decr', 0.35)]),
    # Kishor Krishna: a youth of sixteen, long lotus eyes under strong brows, a straight fine nose, a firm oval jaw and
    # the hint of a smile that never quite leaves the corners of the mouth
    'kishor': dict(age={'child': 0.33, 'young': 0.67}, female=0.52, weight=0.2, tile='youth', fill=0.0021, details=[
        *EYES_BIG(2.0), *EYES_OPEN(0.05), *pair('eyes/*-eye-corner2-up', 0.5), *pair('eyes/*-eye-bag-decr', 0.3), *pair('eyes/*-eye-bag-out', 0.35), *pair('cheek/*-cheek-inner-incr', 0.3), *CHEEKS(0.24), *pair('cheek/*-cheek-bones-incr', 0.22), *EARS_IN(0.8), *SMILE(0.52), ('mouth/mouth-angles-up', 0.12),
        ('mouth/mouth-lowerlip-volume-incr', 0.45), ('mouth/mouth-upperlip-volume-incr', 0.22), ('mouth/mouth-cupidsbow-incr', 0.6), ('mouth/mouth-philtrum-volume-decr', 0.2), ('mouth/mouth-dimples-in', 0.3),
        ('nose/nose-scale-horiz-decr', 0.7), ('nose/nose-scale-depth-decr', 0.55), ('nose/nose-volume-decr', 0.5), ('nose/nose-width3-decr', 0.25), ('nose/nose-hump-decr', 0.5), ('nose/nose-point-width-decr', 0.3), ('nose/nose-scale-vert-decr', 0.15),
        ('head/head-oval', 0.55), ('head/head-fat-decr', 0.22), ('head/head-scale-horiz-decr', 0.12), ('chin/chin-width-decr', 0.4), ('chin/chin-prominent-incr', 0.3), ('chin/chin-bones-decr', 0.15)]),
    # Shri Radha: a slender oval face, high soft cheekbones over a small chin, wide lotus eyes drawn out and up at the
    # corners, a delicate nose, a full small mouth on the edge of a smile
    'radha': dict(age={'child': 0.27, 'young': 0.73}, female=1.0, weight=0.08, tile='radha', fill=0.0021, details=[
        *EYES_BIG(2.2), *EYES_OPEN(0.05), *pair('eyes/*-eye-corner2-up', 0.65), *pair('eyes/*-eye-trans-out', 0.12), *pair('eyes/*-eye-bag-decr', 0.3), *pair('eyes/*-eye-bag-out', 0.35), *pair('cheek/*-cheek-inner-incr', 0.3), *CHEEKS(0.24), *pair('cheek/*-cheek-bones-incr', 0.26), *pair('cheek/*-cheek-trans-up', 0.35), *EARS_IN(0.8), *SMILE(0.46), ('mouth/mouth-angles-up', 0.12),
        ('mouth/mouth-lowerlip-volume-incr', 0.22), ('mouth/mouth-upperlip-volume-incr', 0.2), ('mouth/mouth-cupidsbow-incr', 0.35), ('mouth/mouth-scale-horiz-decr', 0.10), ('mouth/mouth-scale-depth-decr', 0.35), ('mouth/mouth-philtrum-volume-decr', 0.25), ('mouth/mouth-dimples-in', 0.25),
        ('nose/nose-scale-horiz-decr', 0.8), ('nose/nose-scale-depth-decr', 0.7), ('nose/nose-volume-decr', 0.65), ('nose/nose-width3-decr', 0.4), ('nose/nose-hump-decr', 0.5), ('nose/nose-point-width-decr', 0.2), ('nose/nose-scale-vert-decr', 0.18), ('nose/nose-point-up', 0.08),
        ('head/head-oval', 0.6), ('head/head-invertedtriangular', 0.3), ('head/head-fat-decr', 0.42), ('head/head-scale-horiz-decr', 0.34), ('chin/chin-width-decr', 0.7), ('chin/chin-bones-decr', 0.42), ('chin/chin-triangle', 0.12), ('chin/chin-prominent-incr', 0.12)]),
    'woman': dict(age={'child': 0.08, 'young': 0.92}, female=1.0, weight=0.45, tile='woman', details=[
        *EYES_BIG(1.05), *pair('eyes/*-eye-corner2-up', 0.4), *CHEEKS(0.42), *EARS_IN(0.6), *SMILE(0.3), ('mouth/mouth-lowerlip-volume-incr', 0.5),
        ('mouth/mouth-upperlip-volume-incr', 0.4), ('nose/nose-scale-horiz-decr', 0.2), ('nose/nose-volume-decr', 0.15), ('head/head-round', 0.2), ('chin/chin-width-decr', 0.2)]),
    'man': dict(age={'young': 0.85, 'old': 0.15}, female=0.05, weight=0.4, tile='man', details=[
        *EYES_BIG(0.5), *EYES_OPEN(0.15), *CHEEKS(0.12), *EARS_IN(0.4), *SMILE(0.3), ('mouth/mouth-lowerlip-volume-incr', 0.25), ('nose/nose-volume-decr', 0.1)]),
    'elder': dict(age={'young': 0.52, 'old': 0.48}, female=0.05, weight=0.6, tile='elder', details=[
        *EYES_BIG(0.5), *EYES_OPEN(0.25), *CHEEKS(0.4), *EARS_IN(0.4), *SMILE(0.42), ('mouth/mouth-lowerlip-volume-incr', 0.3)]),
    # Raja Kansa: a broad, strong face
    'raja': dict(age={'young': 0.75, 'old': 0.25}, female=0.0, weight=0.7, tile='man', details=[
        *EYES_BIG(0.55), *EYES_OPEN(0.1), *CHEEKS(0.2), *EARS_IN(0.5), ('head/head-square', 0.4), ('chin/chin-prominent-incr', 0.4), ('chin/chin-width-incr', 0.3), ('nose/nose-hump-incr', 0.25),
        ('eyebrows/eyebrows-angle-down', 0.3), ('expression/units/caucasian/mouth-corner-puller', 0.12)]),
}
TILES = {      # skin photograph, softness (gaussian px of detail removed), brow (thickness, arch, density, lift of the inner end), lip colour, blush
    'child': dict(skins=['young_asian_female__young_lightskinned_female_diffuse3', 'young_caucasian_female2__young_lightskinned_female_diffuse2'], head='bal', keep=0.35, brow=(0.0023, 0.0040, 0.85, 0.0085), lip=0.75, blush=1.0, kajal=0.9),
    'youth': dict(skins=['young_asian_female__young_lightskinned_female_diffuse3', 'young_asian_male__young_lightskinned_male_diffuse3'], head='kishor', keep=0.6, brow=(0.0037, 0.0054, 1.9, 0.0012), lip=0.8, blush=0.8, kajal=1.0, under=0.16),
    'woman': dict(skins=['young_caucasian_female__young_lightskinned_female_diffuse', 'young_asian_female__young_lightskinned_female_diffuse3'], head='woman', keep=0.6, brow=(0.0030, 0.0056, 1.0), lip=1.0, blush=0.85, kajal=1.0),
    'man': dict(skins=['young_caucasian_male__young_lightskinned_male_diffuse', 'young_asian_male__young_lightskinned_male_diffuse3'], head='man', keep=0.95, brow=(0.0044, 0.0034, 1.1), lip=0.45, blush=0.45, kajal=0.35),
    # (Shri Radha's own: a smooth fair skin, full arched brows, a longer line of kajal)
    'radha': dict(skins=['young_caucasian_female__young_lightskinned_female_diffuse', 'young_asian_female__young_lightskinned_female_diffuse3'], head='radha', keep=0.42, brow=(0.0034, 0.0060, 1.9, 0.0022), lip=1.0, blush=1.0, kajal=1.25, wing=1.35, under=0.16),
    'elder': dict(skins=['middleage_caucasian_male__middleage_lightskinned_male_diffuse', 'old_asian_male__old_lightskinned_male_diffuse2'], head='elder', keep=1.0, brow=(0.0047, 0.0030, 0.95), lip=0.4, blush=0.5, kajal=0.2),
}
ORDER = ['child', 'youth', 'woman', 'man', 'elder', 'radha']


def groups_of(path: Path, names):
    vid = {n: set() for n in names}
    g = None
    for line in path.read_text().splitlines():
        if line.startswith('g '):
            g = line[2:].strip()
        elif line.startswith('f ') and g in vid:
            vid[g].update(int(p.split('/')[0]) - 1 for p in line.split()[1:])
    return {k: sorted(v) for k, v in vid.items()}


class Sculptor:
    def __init__(self, data: Path):
        self.data = data
        self.P0, self.VT, self.faces, self.joints = read_base(data / '3dobjs/base.obj')
        self.eye = groups_of(data / '3dobjs/base.obj', ('helper-l-eye', 'helper-r-eye'))
        self.n = len(self.P0)
        self.cache = {}

    def t(self, name):
        if name not in self.cache:
            self.cache[name] = read_target(self.data / f'targets/{name}.target.gz', self.n)
        return self.cache[name]

    def shape(self, age, female, weight, details=()):
        P = self.P0.copy()
        for a, wa in age.items():
            for sex, ws in (('male', 1 - female), ('female', female)):
                if ws <= 0:
                    continue
                for r, wr in RACE:
                    P = P + self.t(f'macrodetails/{r}-{sex}-{a}') * (wa * ws * wr)
                for k, wk in (('maxweight', weight), ('averageweight', 1 - weight)):
                    P = P + self.t(f'macrodetails/universal-{sex}-{a}-averagemuscle-{k}') * (wa * ws * wk)
        for name, w in details:
            P = P + self.t(name) * w
        K = P * KIT_SCALE
        K[:, 1] += KIT_Y0
        return K


def similarity(A, B):
    """Uniform scale and translation taking A's points onto B's (least squares)."""
    a, b = A.mean(0), B.mean(0)
    s = ((A - a) * (B - b)).sum() / ((A - a) ** 2).sum()
    return s, b - a * s


def blur(a, s):
    """Gaussian blur of a float image (separable, edges held)."""
    r = int(np.ceil(s * 3))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2)
    k /= k.sum()
    for ax in (0, 1):
        b = np.moveaxis(np.pad(a, [(r, r) if i == ax else (0, 0) for i in (0, 1)], 'edge'), ax, 0)
        o = sum(k[i] * b[i:i + a.shape[ax]] for i in range(2 * r + 1))
        a = np.moveaxis(o, 0, ax)
    return a


def raster(uv, tri, attr, w, h):
    """Attribute image over UV triangles (nearest barycentric), with a coverage mask."""
    out, cov = np.zeros((h, w, attr.shape[1])), np.zeros((h, w), bool)
    px = np.stack([uv[:, 0] * w - 0.5, uv[:, 1] * h - 0.5], 1)
    for t in tri:
        a, b, c = px[t]
        x0, x1 = int(max(0, np.floor(min(a[0], b[0], c[0])))), int(min(w - 1, np.ceil(max(a[0], b[0], c[0]))))
        y0, y1 = int(max(0, np.floor(min(a[1], b[1], c[1])))), int(min(h - 1, np.ceil(max(a[1], b[1], c[1]))))
        if x1 < x0 or y1 < y0:
            continue
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-12:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        l1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d
        l2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d
        l0 = 1 - l1 - l2
        m = (l0 > -0.02) & (l1 > -0.02) & (l2 > -0.02)
        if m.any():
            v = l0[m][:, None] * attr[t[0]] + l1[m][:, None] * attr[t[1]] + l2[m][:, None] * attr[t[2]]
            out[Y[m], X[m]] = v
            cov[Y[m], X[m]] = True
    return out, cov


def depth(p, tri, x0, y0, step, n):
    """Front depth (smallest z) of triangles on an n x n grid of the (x, y) plane."""
    out = np.full((n, n), 9.0)
    for t in tri:
        a, b, c = p[t]
        q = (np.stack([a, b, c])[:, :2] - [x0, y0]) / step
        lo, hi = np.floor(q.min(0)).astype(int), np.ceil(q.max(0)).astype(int)
        lo, hi = np.maximum(lo, 0), np.minimum(hi, n - 1)
        d = (q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (q[1, 1] - q[0, 1])
        if (hi < lo).any() or abs(d) < 1e-9:
            continue
        X, Y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
        l1 = ((X - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (Y - q[0, 1])) / d
        l2 = ((q[1, 0] - q[0, 0]) * (Y - q[0, 1]) - (X - q[0, 0]) * (q[1, 1] - q[0, 1])) / d
        m = (l1 > -0.01) & (l2 > -0.01) & (l1 + l2 < 1.01)
        z = a[2] * (1 - l1 - l2) + b[2] * l1 + c[2] * l2
        out[Y[m], X[m]] = np.minimum(out[Y[m], X[m]], z[m])
    return out


def brow_layer(lm, th, arch, density, lift=0.0, seed=5):
    """Brow hairs drawn in the front view (kit metres), one side; returns (image, scale, origin)."""
    ppm = 26000          # pixels per metre
    ex, by = lm['eye'][0], lm['browY']
    x0, y0, W, H = 0.0, by - 0.022, 0.075, 0.044
    im = Image.new('L', (int(W * ppm), int(H * ppm)), 0)
    d = ImageDraw.Draw(im)
    rng = np.random.default_rng(seed)
    a, b = ex * 0.44, ex * 1.86      # the brow's head and tail

    def centre(t):
        # (lift: the inner end carried higher and the outer end let down, the open brow of a small child)
        return by + arch * np.sin(min(1.0, t / 0.64) * np.pi / 2) - arch * 7.5 * max(0.0, t - 0.64) ** 2 + lift * (0.55 - t)

    n = int(560 * density)
    for i in range(n):
        t = rng.random() ** 0.9
        half = th * (1 - 0.72 * smooth(0.25, 1.0, t)) * (0.55 + 0.45 * smooth(-0.02, 0.14, t))
        v = np.clip(rng.normal(0, 0.5), -1, 1)
        if rng.random() < 0.55 * (1 - smooth(0.0, 0.12, t)):
            continue
        x, y = a + (b - a) * t, centre(t) + v * half
        ang = np.interp(t, [0, 0.12, 0.35, 1], [1.25, 0.85, 0.32, -0.18]) - v * 0.3 + rng.normal(0, 0.07)
        ln = np.interp(t, [0, 0.2, 0.7, 1], [0.0058, 0.0078, 0.0072, 0.005]) * rng.uniform(0.75, 1.15)
        pts = []
        for k in range(6):
            s = k / 5
            aa = ang - 0.35 * s * (1 - t * 0.5)
            pts.append(((x - x0) * ppm, (y0 + H - y) * ppm))
            x += np.cos(aa) * ln / 5
            y += np.sin(aa) * ln / 5
        for k in range(5):
            d.line([pts[k], pts[k + 1]], fill=int(255 * rng.uniform(0.75, 1)), width=max(1, int((5.2 - 3.6 * k / 5))))
    im = im.filter(ImageFilter.GaussianBlur(1.6))
    # the soft shadow of the hair mass under the strands
    base = Image.new('L', im.size, 0)
    bd = ImageDraw.Draw(base)
    for i in range(300):
        t = i / 299
        half = th * (1 - 0.72 * smooth(0.25, 1.0, t)) * (0.5 + 0.5 * smooth(-0.02, 0.2, t)) * 0.8
        cx, cy = (a + (b - a) * t - x0) * ppm, (y0 + H - centre(t)) * ppm
        bd.ellipse([cx - 30, cy - half * ppm, cx + 30, cy + half * ppm], fill=255)
    base = base.filter(ImageFilter.GaussianBlur(20))
    arr = np.asarray(im) / 255 * 0.92
    arr = 1 - (1 - arr) * (1 - np.asarray(base) / 255 * 0.62)
    return arr, ppm, x0, y0, H


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--mpfb', type=Path, required=True)
    ap.add_argument('--skins', type=Path, required=True)
    ap.add_argument('--preview', type=Path)
    a = ap.parse_args()
    data = next(p for p in (a.mpfb / 'mpfb/data', a.mpfb / 'src/mpfb/data', a.mpfb / 'data') if p.exists())
    S = Sculptor(data)
    weights = json.loads((data / 'rigs/standard/weights.default.json').read_text())['weights']
    # the frame every hair, crown and collar is fitted to: the unmorphed base head in the kit's space
    adult = S.P0 * KIT_SCALE
    adult[:, 1] += KIT_Y0
    nb = 13380
    head_w = np.zeros(S.n)
    neck_w = np.zeros(S.n)
    jaw_w = np.zeros(S.n)
    for b, ws in weights.items():
        k = b.split('.')[0]
        for v, w in ws:
            if k in ('neck03', 'head', 'jaw') or k.startswith(('eye', 'orbicularis', 'levator', 'oris', 'special', 'temporalis', 'risorius', 'tongue', 'oculi')):
                head_w[v] += w
            if k.startswith(('jaw', 'tongue')):
                jaw_w[v] += w
            if k in ('neck01', 'neck02'):
                neck_w[v] += w
    ref = adult
    # ---- the shared cut: head, neck and the root of the neck
    ax, y, z = np.abs(ref[:, 0]), ref[:, 1], ref[:, 2]
    keep = (np.arange(S.n) < nb) & (y > 1.395) & (ax < 0.142) & ((y > 1.47) | (ax < 0.136))
    F = [f for f in S.faces if all(keep[v] for v, _ in f)]
    skull = keep & (y > 1.70)
    key, vid, tid, tris = {}, [], [], []
    for f in F:
        ids = []
        for c in f:
            if c not in key:
                key[c] = len(vid)
                vid.append(c[0])
                tid.append(c[1])
            ids.append(key[c])
        for k in range(1, len(ids) - 1):
            tris.append((ids[0], ids[k], ids[k + 1]))
    vid, tid, tris = np.array(vid), np.array(tid), np.array(tris)
    uv = np.clip(S.VT[tid], 0, 1)
    pts = ref[vid]
    c = pts[tris]
    if np.einsum('ij,ij->i', np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0]), c.mean(1) - np.array([0, 1.66, -0.02])).sum() < 0:
        tris = tris[:, ::-1]
    print('topology', len(vid), 'verts', len(tris), 'tris')

    def fit(spec):
        fem = spec.get('female', 0)
        R = adult
        K = S.shape(spec['age'], fem, spec['weight'], spec['details'])
        s, o = similarity(K[skull], adult[skull])
        K = K * s + o
        # the neck stays the kit's own (necklaces, collars and the body meet it there)
        w = smooth(1.497, 1.556, R[:, 1])[:, None]
        w = np.where((R[:, 2] > 0.0)[:, None], smooth(1.50, 1.60, R[:, 1])[:, None], w)
        K = R * (1 - w) + K * w
        if spec.get('fill'):      # (no hollow between the lower lid and the cheek: the shade there would read as tiredness)
            q = np.array([(K[S.eye[f'helper-{sd}-eye']].max(0) + K[S.eye[f'helper-{sd}-eye']].min(0)) / 2 for sd in LR]); ey, ex = q[:, 1].mean(), np.abs(q[:, 0]).mean(); eye_r = 0.0152
            dx, dy = np.abs(K[:, 0]) - ex, K[:, 1] - ey
            m = np.exp(-(((dx + 0.002) / 0.0165) ** 2)) * np.exp(-(((dy + eye_r * 1.05) / 0.0085) ** 2)) * smooth(-0.0055, -0.0095, dy) * (K[:, 2] < -0.08)
            K = K + np.stack([np.zeros(len(K)), 0.12 * m * spec['fill'], -m * spec['fill']], 1)
        return K, s, R

    # ---- weights: neck / head from the rig, the face bones from the expression units
    base_K, _, _ = fit(RIG_SPEC)
    sc = KIT_SCALE
    def unit(name):
        return S.t(f'expression/units/caucasian/{name}') * sc
    eyeC = {}
    for s in LR:
        q = base_K[S.eye[f'helper-{s}-eye']]
        eyeC[s] = (q.max(0) + q.min(0)) / 2
    lid = {}
    for s, nm in (('l', 'eye-left-closure'), ('r', 'eye-right-closure')):
        D = unit(nm)
        E = eyeC[s]
        r = base_K - E
        r2 = r + D
        a0, a1 = np.arctan2(r[:, 1], -r[:, 2]), np.arctan2(r2[:, 1], -r2[:, 2])
        da = np.where((np.linalg.norm(D, axis=1) > 1e-5) & (np.abs(r[:, 0]) < 0.03) & (r[:, 2] < 0.004) & (r[:, 1] > -0.006), a0 - a1, 0)
        da = np.where(da > 0, da, 0)
        lid[s] = np.clip(da / np.percentile(da[da > 0], 97), 0, 1)
        print('lid', s, 'moves', int((lid[s] > 0.5).sum()), 'verts, angle', np.degrees(np.percentile(da[da > 0], 97)).round(1))
    D = unit('mouth-corner-puller')
    m = np.linalg.norm(D, axis=1)
    sm = np.clip(m / np.percentile(m[m > 1e-5], 98), 0, 1)
    side = {'l': smooth(-0.004, 0.008, base_K[:, 0] * np.sign(eyeC['l'][0])), 'r': smooth(-0.004, 0.008, base_K[:, 0] * np.sign(eyeC['r'][0]))}
    sel = sm > 0.7
    pull = {s: D[sel & (base_K[:, 0] * np.sign(eyeC[s][0]) > 0.01)].mean(0).round(5).tolist() for s in LR}
    # bones: 0 spine2, 1 neck, 2 head, 3 lid L, 4 lid R, 5 smile L, 6 smile R, 7 jaw   (L / R: the kit's sides, +x is the kit's left arm?)
    n = len(vid)
    W = np.zeros((n, 8))
    hw, nw, jw = head_w[vid], neck_w[vid], np.clip(jaw_w[vid], 0, 1)
    rest = np.clip(1 - hw - nw, 0, 1)
    W[:, 0], W[:, 1], W[:, 2] = rest, nw, hw
    face = np.stack([lid['l'][vid], lid['r'][vid], sm[vid] * side['l'][vid] * 0.9, sm[vid] * side['r'][vid] * 0.9, jw], 1)
    W[:, 3:] = face
    tot = face.sum(1)
    W[:, 3:] *= np.where(tot > 1, 1 / np.maximum(tot, 1e-9), 1)[:, None]
    W[:, 2] = np.clip(hw - W[:, 3:].sum(1), 0, 1)
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    order = np.argsort(-W, 1)[:, :4]
    ww = np.take_along_axis(W, order, 1)
    ww /= ww.sum(1, keepdims=True)
    q8 = np.round(ww * 255).astype(int)
    q8[:, 0] += 255 - q8.sum(1)

    heads, land, geo = {}, {}, {}
    for name, spec in SPECS.items():
        K, s, R = fit(spec)
        p = K[vid]
        E = {}
        for sd in LR:
            q = K[S.eye[f'helper-{sd}-eye']]
            E[sd] = (*((q.max(0) + q.min(0)) / 2), float((q.max(0) - q.min(0))[:2].mean() / 2))
        front = p[:, 2] < -0.05
        mid = np.abs(p[:, 0]) < 0.004
        eyes = np.array([E['l'], E['r']])
        ey, ex, er = eyes[:, 1].mean(), np.abs(eyes[:, 0]).mean(), eyes[:, 3].mean()
        nose = p[(np.abs(p[:, 0]) < 0.006) & (p[:, 1] < ey) & (p[:, 1] > ey - 0.06)]
        nose = nose[nose[:, 2].argmin()]
        cor = p[sm[vid] > 0.93]
        chin = p[mid & front & (p[:, 1] < nose[1] - 0.03)]
        chin_y = chin[chin[:, 2] < chin[:, 2].min() + 0.012][:, 1].min()
        eh = p[p[:, 1] > 1.6]
        ear = eh[np.abs(eh[:, 0]) > np.abs(eh[:, 0]).max() - 0.012]
        land[name] = {'eye': [round(float(ex), 5), round(float(ey), 5), round(float(eyes[:, 2].mean()), 5), round(float(er), 5)], 'nose': np.round(nose, 5).tolist(),
                      'mouth': [round(float(np.abs(cor[:, 0]).max()), 5), round(float(cor[:, 1].mean()), 5), round(float(cor[:, 2].min()), 5)], 'chin': round(float(chin_y), 5),
                      'ear': [round(float(np.abs(ear[:, 0]).mean()), 5), round(float(ear[:, 1].min()), 5), round(float(ear[:, 2].mean()), 5)],
                      'browY': round(float(ey + 0.0205 * (0.92 if spec['tile'] == 'child' else 1.0)), 5), 'tile': ORDER.index(spec['tile'])}
        front = {}
        for e in (E['l'], E['r']):
            near = np.linalg.norm(p - np.array(e[:3]), axis=1) < 0.034
            front[e[0]] = depth(p, tris[near[tris].all(1)], e[0] - 0.02, e[1] - 0.02, 0.00015, 268)
        # the lid margins (for lashes): y over the eye's centre along the opening, as a quartic in x / eye radius
        for part, sg in (('lidU', 1), ('lidL', -1)):
            xs, ys = [], []
            for e in (E['l'], E['r']):
                D_, step = front[e[0]], 0.00015
                N_ = D_.shape[0]
                for b in np.linspace(-0.9, 0.95, 38):
                    x_ = b * np.sign(e[0]) * e[3]
                    ci = int(round((x_ + 0.02) / step))
                    k = int(round((0.02 + 0.04 * e[3]) / step))
                    ball = lambda k: e[2] - np.sqrt(max(1e-9, (e[3] * 0.985) ** 2 - x_ ** 2 - (k * step - 0.02) ** 2))  # noqa: E731
                    if not 0 <= ci < N_ or D_[k, ci] < ball(k):
                        continue
                    while 0 < k < N_ - 1 and D_[k, ci] > ball(k):
                        k += sg
                    xs.append(b)
                    ys.append((k * step - 0.02) / e[3])
            c4 = np.polyfit(xs, ys, 4)
            r_ = ys - np.polyval(c4, xs)
            ok = np.abs(r_) < 1.5 * r_.std() + 1e-3
            c4 = np.polyfit(np.array(xs)[ok], np.array(ys)[ok], 4)
            land[name][part] = [*np.round(c4[::-1], 4).tolist(), round(float(np.percentile(xs, 2)), 3), round(float(np.percentile(xs, 98)), 3)]
        lo, hi = p.min(0), p.max(0)
        qp = np.round((p - lo) / (hi - lo) * 65535).astype('<u2')
        # (stored as steps along the vertex order: they pack far better)
        heads[name] = {'lo': lo.round(6).tolist(), 'hi': hi.round(6).tolist(), 'z': base64.b64encode(zlib.compress((np.diff(qp.astype(np.int64), axis=0, prepend=0) % 65536).astype('<u2').tobytes(), 9)).decode('ascii')}
        geo[name] = p
        print(name, 'skull scale %.3f' % s, land[name])

    # ---- face textures
    u0, v0, uw, vh = BOX
    fuv = np.stack([(uv[:, 0] - u0) / uw, (uv[:, 1] - v0) / vh], 1)
    inbox = ((fuv > -0.05) & (fuv < 1.05)).all(1)
    ft = tris[inbox[tris].all(1)]
    tiles = []
    for tn in ORDER:
        T = TILES[tn]
        p, lm = geo[T['head']], land[T['head']]
        w, h = TILE
        pos, cov = raster(fuv, ft, p, w, h)
        ims = []
        for sk in T['skins']:
            im = Image.open(a.skins / f'{sk}.png').convert('RGB')
            W0, H0 = im.size
            c = im.crop((int(W0 * u0), int(H0 * (1 - v0 - vh)), W0, int(H0 * (1 - v0)))).resize((w, h), Image.LANCZOS)
            c = np.asarray(c)[::-1] / 255.0      # row 0 = v0
            lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
            # its own tone: the cheeks and forehead
            pr = (np.abs(np.abs(pos[..., 0]) - 0.04) < 0.012) & (np.abs(pos[..., 1] - (lm['eye'][1] - 0.035)) < 0.012) & (pos[..., 2] < -0.05) & cov
            ims.append(lin / np.median(lin[pr], 0))
        R_ = np.mean(ims, 0)
        # detail kept from the photograph, its blotches evened out
        img = lambda A, s: np.stack([blur(A[..., k], s) for k in range(A.shape[2])], 2)  # noqa: E731
        low, mid_ = img(R_, 26), img(R_, 1.1)
        fine = R_ / np.maximum(mid_, 0.05)
        midb = mid_ / np.maximum(low, 0.05)
        keepd = T['keep']
        lowc = np.clip(low, 0.55, 1.35)
        lum = lowc @ np.array([0.2126, 0.7152, 0.0722])
        lowc = lowc * 0.35 + lum[..., None] * 0.65
        lowc = 1 + (lowc - 1) * 0.45
        X, Y, Z = np.abs(pos[..., 0]), pos[..., 1], pos[..., 2]
        ex, ey, ez, er = lm['eye']
        mx, my, mz = lm['mouth']
        nx = lm['nose']
        G = lambda x, y, sx, sy: np.exp(-((X - x) / sx) ** 2 - ((Y - y) / sy) ** 2)      # noqa: E731
        fr = smooth(-0.045, -0.085, Z)
        # (the photograph's painted eyes, hair stubble and lashes are not kept: only lips, nostrils, ears, creases)
        eyez = np.exp(-(((X - ex) / 0.021) ** 2 + ((Y - ey) / 0.0125) ** 2) ** 2) * fr
        lipz = np.exp(-((X / (mx * 1.15)) ** 2 + ((Y - my) / 0.0125) ** 2) ** 2) * fr
        k_mid = keepd * (1 - eyez) * (1 - 0.0 * lipz)
        k_mid = np.maximum(k_mid, lipz * 0.9)
        out = lowc * (1 + (midb - 1) * k_mid[..., None]) * (1 + (np.clip(fine, 0.6, 1.5) - 1) * (keepd * 0.9 * (1 - eyez * 0.8))[..., None])
        # lips by their redness in the photograph
        red = np.clip((R_[..., 0] / np.maximum(R_[..., 1], 0.02) - 1.10) / 0.45, 0, 1) * smooth(0.02, 0.4, lipz)
        red = blur(red, 4.0)
        lipc = np.array([0.98, 0.62, 0.60]) if tn in ('woman', 'youth', 'radha') else np.array([1.0, 0.70, 0.66])
        out = out * (1 - (red * T['lip'])[..., None] * (1 - lipc))
        # the blush: cheeks (the apple, lifted by the smile), tip of the nose, chin, ears, lids
        bl = 0.9 * G(ex * 1.32, ey - 0.030, 0.019, 0.0155) * fr + 0.45 * G(0, nx[1] + 0.001, 0.0095, 0.008) * fr + 0.22 * G(0, lm['chin'] + 0.014, 0.013, 0.01) * fr
        bl = bl + 0.5 * smooth(0.068, 0.078, X) * smooth(ey - 0.05, ey - 0.03, Y) * smooth(ey + 0.03, ey + 0.012, Y) + 0.18 * G(ex, ey + 0.009, 0.018, 0.007) * fr
        out = out * (1 - (np.clip(bl, 0, 1) * T['blush'])[..., None] * np.array([-0.05, 0.155, 0.135]))
        # soft light painted in: under the eyes and beside the nose lifted, socket corners a breath deeper
        out = out * (1 + 0.13 * G(ex * 0.92, ey - 0.017, 0.016, 0.0075) * fr + 0.05 * G(ex, ey + 0.012, 0.018, 0.006) * fr)[..., None]
        # its tone where nothing is painted: the body's own
        plain = (Z < -0.03) & cov & (np.abs(Y - (ey + 0.035)) < 0.012) | ((np.abs(X - ex) < 0.018) & (np.abs(Y - (ey - 0.045)) < 0.012) & (Z < -0.03) & cov)
        out = out / np.median(out[plain] @ np.array([0.2126, 0.7152, 0.0722])) * 1.01
        # brows
        br, ppm, bx0, by0, bh = brow_layer(lm, *T['brow'])
        ix = np.clip(((X - bx0) * ppm).astype(int), 0, br.shape[1] - 1)
        iy = np.clip(((by0 + bh - Y) * ppm).astype(int), 0, br.shape[0] - 1)
        brow = blur(br, 1.5)[iy, ix] * (Z < -0.05) * (np.abs(Y - lm['browY']) < 0.021) * cov
        if T.get('under'):      # the light, well-rested skin under the eye
            out = out * (1 + T['under'] * np.exp(-((X - ex + 0.001) / 0.017) ** 2) * np.exp(-((Y - ey + 0.0135) / 0.0075) ** 2) * fr)[..., None]
        # kajal: a fine dark line along both lid margins, drawn out a little past the outer corner
        rr = np.stack([X - ex, Y - ey, Z - ez], 2)
        dist = np.linalg.norm(rr, axis=2) - er
        lidline = smooth(0.0050, 0.0026, dist) * smooth(0.55, 0.9, 1 - np.abs(Y - ey) / 0.016) * (Z < ez) * cov
        kaj = np.clip(np.clip(lidline, 0, 1) * T['kajal'], 0, 1)
        wing = np.exp(-((Y - (ey + 0.0008 + (X - ex - 0.0155) * 0.42)) / 0.00085) ** 2) * smooth(0.0135, 0.0165, X - ex) * smooth(0.0165 + 0.008 * T.get('wing', 1.0), 0.0105 + 0.008 * T.get('wing', 1.0), X - ex) * fr * T['kajal'] * (0.8 if tn != 'child' else 0.55)
        kaj = np.clip(np.maximum(kaj, wing), 0, 1)
        kaj = blur(kaj, 0.9)
        # (alpha is not stored: hair and kajal are written as deep ratios; the shader colours what is below 0.2 as hair)
        dark = np.clip(1 - (1 - brow * 0.93) * (1 - kaj * 0.9), 0, 1)
        out = out * (1 - dark)[..., None] + np.array([0.035, 0.028, 0.026]) * dark[..., None]
        out = np.where(cov[..., None], out, 1.0)
        # bleed the island's edge
        im = np.clip(out, 0, 1.6)
        enc = np.sqrt(im / 1.6)
        tiles.append(np.round(enc * 255).astype('u1'))
    sheet = np.concatenate(tiles, 1)
    img = Image.fromarray(sheet)
    buf = io.BytesIO()
    img.save(buf, 'WEBP', quality=88, method=6)
    if a.preview:
        Image.fromarray(np.round(np.clip((sheet / 255.0) ** 2 * 1.6 * np.array([0.78, 0.55, 0.42]), 0, 1) ** (1 / 2.2) * 255).astype('u1')).save(a.preview)
    blob = zlib.compress(b''.join([np.round(uv * 65535).astype('<u2').tobytes(), order.astype('u1').tobytes(), q8.astype('u1').tobytes(), tris.astype('<u2').tobytes()]), 9)
    lines = [
        '// GENERATED by scripts/build_vrindavan_heads_mh.py from MakeHuman\'s CC0 base mesh, targets, rig weights and face',
        '// skins (see licenses/viewer-js/makehuman-assets/NOTICE.md). Do not edit.',
        f'export const HEAD_TOPO = {{ nv: {len(vid)}, nt: {len(tris)}, pull: {json.dumps(pull)}, z: \'{base64.b64encode(blob).decode("ascii")}\' }};',
        f'export const HEAD_FACE = {{ box: {json.dumps(BOX)}, cols: {len(ORDER)}, range: 1.6, url: \'data:image/webp;base64,{base64.b64encode(buf.getvalue()).decode("ascii")}\' }};',
        'export const HEADS = {',
        *[f'  {k}: {{ lo: {json.dumps(v["lo"])}, hi: {json.dumps(v["hi"])}, mark: {json.dumps(land[k])}, z: \'{v["z"]}\' }},' for k, v in heads.items()],
        '};', '']
    OUT.write_text('\n'.join(lines))
    print(f'wrote {OUT.relative_to(ROOT)}: {OUT.stat().st_size} bytes; faces {sheet.shape} {len(buf.getvalue())} bytes')


if __name__ == '__main__':
    main()
