"""Build the Dream Lake City residents' photographed face skins from MakeHuman's CC0 system assets.

Usage:
    .venv/bin/python scripts/build_dream_cast_skins.py --pack <unpacked makehuman_system_assets_cc0.zip> \
        --base <mpfb2>/src/mpfb/data/3dobjs/base.obj [--preview out.png]

Sources (CC0 1.0, see licenses/viewer-js/makehuman-assets/NOTICE.md):
  - the system assets pack's ``skins/<age>_<family>_<sex>/*_diffuse*.png`` (2048x2048 photographed diffuse maps on
    the hm08 UV layout, which the people kit's skin meshes keep unchanged);
  - ``base.obj`` (the hm08 base mesh, used only to know which texels belong to the head and where the brows, mouth
    and hairline sit; nothing of it is written out).

CROP RULE: the source maps are whole-body textures. This script reads ONLY the face box of the head island
(u 0.74-1.00, v 0.28-0.72, the kit's FACE_UV_BOX) and keeps only texels that the base mesh's head triangles cover
(checked: every kept texel lies above the neck); every other texel is replaced by neutral skin. No other region of
a source map is decoded into an output, a preview or the bundle.

Output: ``web/viewer/src/dream-city/cast-skins.generated.js`` with, per variant (age x sex x complexion family), a
greyscale WebP of the photograph's luminance relative to its own median skin tone (sqrt-encoded ratio / 2.25) at
LUMA_W x LUMA_H, and one small WebP atlas of the photographs' colour relative to the same tone (CHROMA_W x CHROMA_H
per tile, same encoding). The runtime (cast-head.js) multiplies these ratios onto each resident's own skin colour,
so the city's complexions are kept and the photographs only add their detail, lips, cheeks and shading.
"""
from __future__ import annotations

import argparse
import base64
import io
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'web/viewer/src/dream-city/cast-skins.generated.js'
BOX = (0.74, 1.00, 0.28, 0.72)       # u0, u1, v0, v1 (FACE_UV_BOX)
LUMA_W, LUMA_H = 512, 868            # per-variant luminance (u across, v down the image); ~0.96 of the source's texels
CHROMA_W, CHROMA_H = 64, 109         # per-variant colour (soft: only the blush of cheeks, lips and sockets)
RANGE = 2.25                         # stored value = sqrt(ratio / RANGE)
AGES = ('young', 'middleage', 'old')
SEXES = ('female', 'male')
# complexion families in the pack: caucasian (light), asian (light-medium, warmer); african is available with
# --families but no Dream resident is dark enough to need it
FAMILIES = ('caucasian', 'asian')
# kit rest-space landmarks (people kit / cast-head.js): eye centres
KIT_EYE = (0.029, 1.667, -0.135)


def srgb_to_lin(a: np.ndarray) -> np.ndarray:
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def box_blur(a: np.ndarray, r: int, axis: int) -> np.ndarray:
    if r < 1:
        return a
    pad = [(0, 0)] * a.ndim
    pad[axis] = (r + 1, r)
    c = np.cumsum(np.pad(a, pad, mode='edge'), axis=axis)
    n = a.shape[axis]
    hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis)
    lo = np.take(c, np.arange(0, n), axis=axis)
    return (hi - lo) / (2 * r + 1)


def blur(a: np.ndarray, sigma: float) -> np.ndarray:
    """Gaussian-ish blur (three box passes per axis)."""
    r = max(1, int(round(np.sqrt(12 * sigma * sigma / 3 + 1) / 2)))
    for axis in (0, 1):
        for _ in range(3):
            a = box_blur(a, r, axis)
    return a


def mblur(a: np.ndarray, m: np.ndarray, sigma: float) -> np.ndarray:
    """Masked (normalised) blur: the mean of the covered texels only."""
    mm = m if a.ndim == 2 else m[..., None]
    return blur(a * mm, sigma) / np.maximum(blur(mm * np.ones_like(a), sigma), 1e-4)


def smooth(e0: float, e1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def read_base(path: Path):
    """hm08 base mesh: body faces (as triangles) with positions and UVs; eye centres from the eye helpers."""
    vs, vts, faces, group = [], [], [], None
    eyes: dict[str, list[int]] = {'helper-l-eye': [], 'helper-r-eye': []}
    for line in path.read_text().splitlines():
        if line.startswith('v '):
            vs.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('vt '):
            vts.append([float(x) for x in line.split()[1:3]])
        elif line.startswith('g '):
            group = line[2:].strip()
        elif line.startswith('f '):
            ids = [p.split('/') for p in line.split()[1:]]
            if group == 'body':
                v = [int(p[0]) - 1 for p in ids]
                t = [int(p[1]) - 1 for p in ids]
                for k in range(1, len(v) - 1):
                    faces.append((v[0], v[k], v[k + 1], t[0], t[k], t[k + 1]))
            elif group in eyes:
                eyes[group] += [int(p[0]) - 1 for p in ids]
    P = np.array(vs)
    eye_c = [P[np.unique(ix)].mean(0) for ix in eyes.values()]
    return P, np.array(vts), np.array(faces), eye_c


def position_map(P, UV, F, eye_c, w: int, h: int):
    """Rest position (kit space) of every texel of the face box that a head triangle covers, and the coverage."""
    el, er = eye_c
    s = 2 * KIT_EYE[0] / abs(el[0] - er[0])
    mid = (el + er) / 2
    kit = np.empty_like(P)
    kit[:, 0] = (P[:, 0] - mid[0]) * s
    kit[:, 1] = KIT_EYE[1] + (P[:, 1] - mid[1]) * s
    kit[:, 2] = KIT_EYE[2] - (P[:, 2] - mid[2]) * s          # the base mesh faces +z, the kit faces -z
    u0, u1, v0, v1 = BOX
    pos = np.zeros((h, w, 3))
    cov = np.zeros((h, w))
    for f in F:
        uv = UV[list(f[3:])]
        if uv[:, 0].max() < u0 or uv[:, 1].max() < v0 or uv[:, 1].min() > v1:
            continue
        # texel coordinates: x along u, y down the image (v1 at the top)
        x = (uv[:, 0] - u0) / (u1 - u0) * w - 0.5
        y = (v1 - uv[:, 1]) / (v1 - v0) * h - 0.5
        xa, xb = int(np.floor(x.min())), int(np.ceil(x.max()))
        ya, yb = int(np.floor(y.min())), int(np.ceil(y.max()))
        xa, ya, xb, yb = max(xa, 0), max(ya, 0), min(xb, w - 1), min(yb, h - 1)
        if xa > xb or ya > yb:
            continue
        gx, gy = np.meshgrid(np.arange(xa, xb + 1), np.arange(ya, yb + 1))
        d = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if abs(d) < 1e-12:
            continue
        a = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / d
        b = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / d
        c = 1 - a - b
        inside = (a >= -1e-3) & (b >= -1e-3) & (c >= -1e-3)
        if not inside.any():
            continue
        kp = kit[list(f[:3])]
        p = a[..., None] * kp[0] + b[..., None] * kp[1] + c[..., None] * kp[2]
        pos[gy[inside], gx[inside]] = p[inside]
        cov[gy[inside], gx[inside]] = 1
    return pos, cov


def skin_file(pack: Path, age: str, family: str, sex: str) -> Path:
    d = pack / 'skins' / f'{age}_{family}_{sex}'
    files = sorted(d.glob('*_diffuse*.png'))
    if not files:
        raise SystemExit(f'no diffuse map in {d}')
    return files[0]


def face_crop(path: Path, w: int, h: int) -> np.ndarray:
    """The face box only, resampled to w x h, linear RGB."""
    im = Image.open(path).convert('RGB')
    W, H = im.size
    u0, u1, v0, v1 = BOX
    box = (u0 * W, (1 - v1) * H, u1 * W, (1 - v0) * H)
    c = im.resize((w, h), Image.LANCZOS, box=box, reducing_gap=3.0)
    return srgb_to_lin(np.asarray(c, dtype=np.float64) / 255.0)


def masks(pos: np.ndarray, cov: np.ndarray):
    x, y, z = np.abs(pos[..., 0]), pos[..., 1], pos[..., 2]
    # where the photographs' shaved scalp stubble may be (the hair meshes cover it): not the face's core, not the ear
    face = smooth(1.712, 1.698, y) * smooth(0.058, 0.048, x)
    ear = smooth(0.064, 0.07, x) * smooth(1.694, 1.682, y) * smooth(1.598, 1.61, y)
    hair_ok = (1 - face) * (1 - ear)
    # cheeks / forehead: the reference tone
    ref = (G(x - 0.045, 0.016) * G(y - 1.635, 0.02) + G(x, 0.025) * G(y - 1.705, 0.012)) * smooth(-0.08, -0.11, z)
    mouth = G(x, 0.02) * G(y - 1.6085, 0.0026) * smooth(-0.09, -0.115, z)
    lips = G(x, 0.022) * G(y - 1.609, 0.008) * smooth(-0.09, -0.115, z)
    return hair_ok * cov, ref * cov, mouth * cov, lips * cov


def G(d, s):
    return np.exp(-(d / s) ** 2)


def lum(a: np.ndarray) -> np.ndarray:
    return a @ np.array([0.2126, 0.7152, 0.0722])


def build_variant(path: Path, pos, cov, w: int, h: int):
    img = face_crop(path, w, h)
    hair_ok, ref, mouth, lips = masks(pos, cov)
    keep = cov > 0.5
    # the stubble: dense fine speckle (high local energy of the log-luminance's finest band) where hair may be
    logl = np.log(np.maximum(lum(img), 1e-4))
    band = logl - blur(logl, 1.2 * w / 512)
    energy = np.sqrt(blur(band * band, 6 * w / 512))
    hair = smooth(0.045, 0.085, blur(energy, 10 * w / 512)) * hair_ok
    hair = np.clip(blur(hair, 3 * w / 512) * 1.3, 0, 1) * cov
    # reference tone: the median of cheeks and forehead
    sel = (ref > 0.3) & keep & (hair < 0.2)
    M = np.array([np.median(img[..., k][sel]) for k in range(3)])
    ratio = img / M
    # flatten the photograph's broad lighting a little (keep cheeks, sockets and lips)
    L = lum(ratio)
    skin = cov * (1 - hair)
    broad = mblur(L, skin, h * 0.09)
    ratio = ratio * (np.clip(broad, 0.5, 2.0) ** -0.3)[..., None]
    # the parted lips of some photographs (a line of teeth): no brighter than the lips around them
    L = lum(ratio)
    lipL = mblur(L, lips * (1 - mouth), h * 0.02)
    over = np.clip(L / np.maximum(lipL, 1e-4), 1, 4)
    ratio = ratio / (1 + (over - 1) * np.clip(mouth * 3, 0, 1))[..., None]
    # stubble -> the surrounding skin (its soft colour, no speckle); outside the head island -> neutral skin
    fill = mblur(ratio, skin, h * 0.03)
    far = mblur(ratio, skin, h * 0.12)
    fill = np.where((blur(skin, h * 0.03) > 0.05)[..., None], fill, far)
    ratio = ratio * (1 - hair[..., None]) + fill * hair[..., None]
    edge = blur(cov, 2.0)
    neutral = np.clip(1 - smooth(0.5, 0.95, edge), 0, 1)
    ratio = ratio * (1 - neutral[..., None]) + neutral[..., None]
    assert np.all(pos[keep][:, 1] > 1.45), 'a kept texel is below the head'
    return np.clip(ratio, 0, RANGE)


def encode(ratio: np.ndarray) -> np.ndarray:
    return np.round(np.sqrt(np.clip(ratio / RANGE, 0, 1)) * 255).astype(np.uint8)


def webp(arr: np.ndarray, q: int) -> bytes:
    buf = io.BytesIO()
    Image.fromarray(arr).save(buf, 'WEBP', quality=q, method=6)
    return buf.getvalue()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--pack', type=Path, required=True)
    ap.add_argument('--base', type=Path, required=True)
    ap.add_argument('--families', default=','.join(FAMILIES))
    ap.add_argument('--preview', type=Path)
    ap.add_argument('--luma-q', type=int, default=86)
    args = ap.parse_args()
    families = args.families.split(',')
    P, UV, F, eye_c = read_base(args.base)
    pos, cov = position_map(P, UV, F, eye_c, LUMA_W, LUMA_H)
    names, lumas, chroma_tiles, sources = [], [], [], []
    for age in AGES:
        for family in families:
            for sex in SEXES:
                path = skin_file(args.pack, age, family, sex)
                ratio = build_variant(path, pos, cov, LUMA_W, LUMA_H)
                names.append(f'{age}-{family}-{sex}')
                sources.append(path.relative_to(args.pack).as_posix())
                lumas.append(encode(lum(ratio)))
                small = np.asarray(Image.fromarray(encode(ratio)).resize((CHROMA_W, CHROMA_H), Image.LANCZOS))
                chroma_tiles.append(small)
    cols = 2 * len(families)
    rows = len(AGES)
    atlas = np.zeros((rows * CHROMA_H, cols * CHROMA_W, 3), np.uint8)
    for i, t in enumerate(chroma_tiles):
        r, c = divmod(i, cols)
        atlas[r * CHROMA_H:(r + 1) * CHROMA_H, c * CHROMA_W:(c + 1) * CHROMA_W] = t
    chroma = webp(atlas, 92)
    luma_bytes = [webp(np.repeat(l[..., None], 3, 2), args.luma_q) for l in lumas]
    uri = lambda b: 'data:image/webp;base64,' + base64.b64encode(b).decode('ascii')  # noqa: E731
    lines = [
        '// GENERATED by scripts/build_dream_cast_skins.py from MakeHuman\'s CC0 system assets (face box of the head',
        '// island only; see licenses/viewer-js/makehuman-assets/NOTICE.md). Do not edit.',
        f'// Sources: {", ".join(sources)}',
        'export const CAST_SKINS = {',
        f'  box: [{BOX[0]}, {BOX[1]}, {BOX[2]}, {BOX[3]}], range: {RANGE},',
        f'  luma: {{ w: {LUMA_W}, h: {LUMA_H} }}, chroma: {{ w: {CHROMA_W}, h: {CHROMA_H}, cols: {cols}, rows: {rows} }},',
        f'  variants: [{", ".join(repr(n) for n in names)}],',
        f'  chromaUri: \'{uri(chroma)}\',',
        '  lumaUris: [',
        *[f'    \'{uri(b)}\',' for b in luma_bytes],
        '  ],',
        '};',
        '',
    ]
    OUT.write_text('\n'.join(lines))
    total = len(chroma) + sum(len(b) for b in luma_bytes)
    print(f'wrote {OUT}: {len(names)} variants, webp {total} bytes (chroma {len(chroma)}), module {OUT.stat().st_size} bytes')
    if args.preview:
        # what the runtime reconstructs, on a neutral tone, upright faces (u runs down the face)
        tiles = []
        for i, l in enumerate(lumas):
            r, c = divmod(i, cols)
            ch = atlas[r * CHROMA_H:(r + 1) * CHROMA_H, c * CHROMA_W:(c + 1) * CHROMA_W].astype(np.float64) / 255
            ch = np.asarray(Image.fromarray((ch * 255).astype(np.uint8)).resize((LUMA_W, LUMA_H), Image.BILINEAR)) / 255.0
            cr = ch ** 2 * RANGE
            lr = (l.astype(np.float64) / 255) ** 2 * RANGE
            rgb = cr / np.maximum(lum(cr), 1e-3)[..., None] * lr[..., None] * srgb_to_lin(np.array([0.93, 0.80, 0.70]))
            s = np.clip(rgb, 0, 1) ** (1 / 2.2)
            tiles.append(Image.fromarray((s * 255).astype(np.uint8)).rotate(-90, expand=True).resize((LUMA_H // 2, LUMA_W // 2)))
        sheet = Image.new('RGB', (cols * tiles[0].width, rows * tiles[0].height))
        for i, t in enumerate(tiles):
            r, c = divmod(i, cols)
            sheet.paste(t, (c * t.width, r * t.height))
        sheet.save(args.preview)


if __name__ == '__main__':
    main()
