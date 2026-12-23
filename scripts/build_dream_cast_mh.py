"""Build the Dream Lake City residents' head assets from MakeHuman's CC0 data: face shape targets, brows, lashes, hair.

Usage:
    .venv/bin/python scripts/build_dream_cast_mh.py --pack <unpacked makehuman_system_assets_cc0.zip> \
        --mpfb <mpfb2 checkout> [--preview out.png]

Sources (CC0 1.0, see licenses/viewer-js/makehuman-assets/NOTICE.md):
  - mpfb2 ``src/mpfb/data/3dobjs/base.obj`` (hm08 base mesh) and ``src/mpfb/data/targets/**`` (shape targets);
  - the system assets pack's ``eyebrows/``, ``eyelashes/`` and ``hair/`` (.obj meshes, .mhclo bindings to the base
    mesh, alpha textures).

The people kit's skin meshes are not the base mesh (a lighter re-topology) but keep its UV layout exactly, so
everything here is tied to the body by UV:
  - targets: the deltas of the base mesh's head vertices (kit axes and metres), with the base head's UV triangles;
    the runtime finds, for every kit head vertex, the base triangle under its UV and interpolates. The age targets
    (child, old) are the macro targets' head shape relative to the young adult's, with the overall head scale and
    position removed (the cast scales children's heads itself) and faded out down the neck;
  - cards (brows, lashes, hair strands): each vertex is the closest point of the base body surface to where the
    .mhclo places it (as a UV) plus the offset from that point (kit axes, metres); the runtime puts it on the kit
    body at that UV, so it follows each body and every later warp;
  - one atlas (4 columns of 256 px tiles; red: coverage, green: the strands' light and dark; the shader colours and
    lights the strands): the hair styles and lashes used by the cast.
Output: ``web/viewer/src/dream-city/cast-mh.generated.js``.
"""
from __future__ import annotations

import argparse
import base64
import gzip
import io
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'web/viewer/src/dream-city/cast-mh.generated.js'
# base mesh (decimetres, faces +z) -> kit rest space (metres, faces -z): fitted on the kit's own head by UV
KIT_SCALE = np.array([-0.1022, 0.1058, -0.1052])
KIT_Y0 = 0.8936
TILE, GRID = 256, 4      # tiles of TILE px, GRID columns; as many rows as the cards need
OFF_Q = 2e-5          # card offsets: metres per unit (int16)
DELTA_Q = 2e-5        # target deltas: metres per unit (int16)
HAIR = ('short01', 'short02', 'short04', 'long01', 'ponytail01')   # (the styles the cast wears)
BROWS = ()   # (the pack's brows read as thin ticks at 256 px; the shader draws the brows)
LASHES = ('eyelashes01',)
# name -> list of (target file, sign): symmetric pairs are summed
TARGETS = {
    'cheekFull': ['cheek/l-cheek-volume-incr', 'cheek/r-cheek-volume-incr'],
    'cheekThin': ['cheek/l-cheek-volume-decr', 'cheek/r-cheek-volume-decr'],
    'cheekBones': ['cheek/l-cheek-bones-incr', 'cheek/r-cheek-bones-incr'],
    'chinShort': ['chin/chin-height-decr'],
    'chinWide': ['chin/chin-width-incr'],
    'chinNarrow': ['chin/chin-width-decr'],
    'noseWide': ['nose/nose-scale-horiz-incr'],
    'noseNarrow': ['nose/nose-scale-horiz-decr'],
    'noseSmall': ['nose/nose-volume-decr'],
    'smile': ['mouth/mouth-angles-up'],
    'lipsFull': ['mouth/mouth-lowerlip-volume-incr', 'mouth/mouth-upperlip-volume-incr'],
    'mouthBack': ['mouth/mouth-trans-backward'],
    'eyesIn': ['eyes/l-eye-trans-in', 'eyes/r-eye-trans-in'],
    'eyesBig': ['eyes/l-eye-scale-incr', 'eyes/r-eye-scale-incr'],
    'headRound': ['head/head-round'],
    'headOval': ['head/head-oval'],
    'headFat': ['head/head-fat-incr'],
}


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def read_obj(path: Path, group: str | None = None):
    vs, vts, faces, g = [], [], [], None
    for line in path.read_text().splitlines():
        if line.startswith('v '):
            vs.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('vt '):
            vts.append([float(x) for x in line.split()[1:3]])
        elif line.startswith('g '):
            g = line[2:].strip()
        elif line.startswith('f ') and (group is None or g == group):
            faces.append([(int(p.split('/')[0]) - 1, int(p.split('/')[1]) - 1) for p in line.split()[1:]])
    return np.array(vs), np.array(vts), faces


def tris(faces):
    out = []
    for f in faces:
        for k in range(1, len(f) - 1):
            out.append((f[0], f[k], f[k + 1]))
    return out


def read_target(path: Path, n: int) -> np.ndarray:
    d = np.zeros((n, 3))
    with gzip.open(path, 'rt') as fh:
        for line in fh:
            if line.startswith('#') or not line.strip():
                continue
            a = line.split()
            d[int(a[0])] = [float(a[1]), float(a[2]), float(a[3])]
    return d


def read_mhclo(path: Path):
    """Vertex bindings: three base vertices, weights and an offset (or one base vertex) per proxy vertex."""
    refs, w, off, on = [], [], [], False

    def num(t):
        try:
            float(t)
            return True
        except ValueError:
            return False
    for line in path.read_text().splitlines():
        a = line.split()
        if not a:
            continue
        if a[0] == 'verts':
            on = True
            continue
        if a[0] == 'delete_verts':
            on = False
            continue
        if not on or not all(num(t) for t in a):
            continue
        if len(a) == 9:
            refs.append([int(x) for x in a[:3]])
            w.append([float(x) for x in a[3:6]])
            off.append([float(x) for x in a[6:9]])
        elif len(a) == 1:
            refs.append([int(a[0])] * 3)
            w.append([1.0, 0, 0])
            off.append([0.0, 0, 0])
    return np.array(refs), np.array(w), np.array(off)


def kit_pos(p):
    q = p * KIT_SCALE
    q[..., 1] += KIT_Y0
    return q


def closest_on_tri(p, a, b, c):
    """Closest points on triangles (vectorised, Ericson); returns points and barycentrics."""
    ab, ac, ap = b - a, c - a, p - a
    d1, d2 = (ab * ap).sum(-1), (ac * ap).sum(-1)
    bp = p - b
    d3, d4 = (ab * bp).sum(-1), (ac * bp).sum(-1)
    cp = p - c
    d5, d6 = (ab * cp).sum(-1), (ac * cp).sum(-1)
    va = d3 * d6 - d5 * d4
    vb = d5 * d2 - d1 * d6
    vc = d1 * d4 - d3 * d2
    den = np.where(np.abs(va + vb + vc) < 1e-12, 1e-12, va + vb + vc)
    v = vb / den
    w = vc / den
    bc = np.stack([1 - v - w, v, w], -1)
    # regions
    m = (d1 <= 0) & (d2 <= 0)
    bc[m] = [1, 0, 0]
    m = (d3 >= 0) & (d4 <= d3)
    bc[m] = [0, 1, 0]
    m = (d6 >= 0) & (d5 <= d6)
    bc[m] = [0, 0, 1]
    m = (vc <= 0) & (d1 >= 0) & (d3 <= 0)
    t = d1 / np.where(np.abs(d1 - d3) < 1e-12, 1e-12, d1 - d3)
    bc[m] = np.stack([1 - t, t, np.zeros_like(t)], -1)[m]
    m = (vb <= 0) & (d2 >= 0) & (d6 <= 0)
    t = d2 / np.where(np.abs(d2 - d6) < 1e-12, 1e-12, d2 - d6)
    bc[m] = np.stack([1 - t, np.zeros_like(t), t], -1)[m]
    m = (va <= 0) & ((d4 - d3) >= 0) & ((d5 - d6) >= 0)
    t = (d4 - d3) / np.where(np.abs((d4 - d3) + (d5 - d6)) < 1e-12, 1e-12, (d4 - d3) + (d5 - d6))
    bc[m] = np.stack([np.zeros_like(t), 1 - t, t], -1)[m]
    bc = np.clip(bc, 0, 1)
    bc /= bc.sum(-1, keepdims=True)
    q = bc[..., :1] * a + bc[..., 1:2] * b + bc[..., 2:] * c
    return q, bc


class Body:
    def __init__(self, base: Path):
        self.P, self.VT, faces = read_obj(base, 'body')
        self.T = np.array(tris(faces))            # (n, 3, 2): (vertex, uv) per corner
        self.vtri: dict[int, list[int]] = {}
        for i, t in enumerate(self.T):
            for v, _ in t:
                self.vtri.setdefault(v, []).append(i)
        used = np.unique(self.T[:, :, 0])
        self.used = used

    def anchor(self, X: np.ndarray, near: np.ndarray | None = None):
        """Closest body-surface point to each X: its UV and the offset X - point (base units)."""
        cand = self.used if near is None else near
        PU = self.P[cand]
        uv = np.zeros((len(X), 2))
        pt = np.zeros_like(X)
        for s in range(0, len(X), 256):
            x = X[s:s + 256]
            d = ((x[:, None, :] - PU[None]) ** 2).sum(-1)
            nn = cand[np.argsort(d, 1)[:, :4]]
            for j in range(len(x)):
                ts = sorted({t for v in nn[j] for t in self.vtri[v]})
                tt = self.T[ts]
                q, bc = closest_on_tri(np.repeat(x[j][None], len(ts), 0), self.P[tt[:, 0, 0]], self.P[tt[:, 1, 0]], self.P[tt[:, 2, 0]])
                k = int(np.argmin(((q - x[j]) ** 2).sum(-1)))
                pt[s + j] = q[k]
                uv[s + j] = (bc[k][:, None] * self.VT[tt[k, :, 1]]).sum(0)
        return uv, X - pt


def card_mesh(body: Body, folder: Path, name: str, tile: int, rows: int):
    V, VT, faces = read_obj(folder / f'{name}.obj')
    refs, w, off = read_mhclo(folder / f'{name}.mhclo')
    assert len(refs) == len(V), (name, len(refs), len(V))
    X = (body.P[refs] * w[..., None]).sum(1) + off
    # split by (vertex, uv): one card vertex per corner pairing
    key, verts, tri = {}, [], []
    for f in tris(faces):
        ids = []
        for v, t in f:
            k = (v, t)
            if k not in key:
                key[k] = len(verts)
                verts.append(k)
            ids.append(key[k])
        tri.append(ids)
    vi = np.array([v for v, _ in verts])
    ti = np.array([t for _, t in verts])
    head = body.used[body.P[body.used, 1] > 4.6]
    auv, d = body.anchor(X[vi], head)
    dk = d * KIT_SCALE
    cu = np.clip(VT[ti], 0, 1)
    col, row = tile % GRID, tile // GRID
    # atlas uv (flipY: v up); half-texel inset so tiles do not bleed
    inset = 1.5 / TILE
    au = (col + inset + cu[:, 0] * (1 - 2 * inset)) / GRID
    av = (rows - 1 - row + inset + cu[:, 1] * (1 - 2 * inset)) / rows
    return {
        'name': name, 'n': len(verts), 'tile': tile,
        'anchor': np.round(np.clip(auv, 0, 1) * 65535).astype(np.uint16),
        'off': np.clip(np.round(dk / OFF_Q), -32767, 32767).astype(np.int16),
        'uv': np.round(np.stack([au, av], -1) * 65535).astype(np.uint16),
        'tri': np.array(tri, dtype=np.uint16),
        'span': float(np.abs(dk).max()),
    }


def alpha_tile(path: Path) -> tuple[np.ndarray, np.ndarray]:
    """The texture's coverage, and its strand detail: the diffuse map's luminance over the covered texels, scaled so
    the bright strands sit near 1 (the shader colours the hair; this only carries the strands' light and dark)."""
    im = Image.open(path).convert('RGBA').resize((TILE, TILE), Image.LANCZOS)
    a = np.asarray(im.getchannel('A'), dtype=np.float64)
    rgb = np.asarray(im.convert('RGB'), dtype=np.float64) / 255
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722])
    hi = np.percentile(lum[a > 128], 92) if (a > 128).sum() > 64 else 1.0
    lum = np.clip(lum / max(hi, 1e-3), 0, 1)
    return a, lum * 255


def b64(a: np.ndarray) -> str:
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode('ascii')


def head_targets(body: Body, tdir: Path):
    P, n = body.P, len(body.P)
    kp = kit_pos(P)
    # base head: body triangles above the base of the neck
    tmask = (kp[body.T[:, :, 0], 1] > 1.43).all(1)
    T = body.T[tmask]
    hv = np.unique(T[:, :, 0])
    local = {v: i for i, v in enumerate(hv)}
    # one UV per corner (triangles keep their own uv, so seams are fine): store per-triangle uv corners
    tri_uv = body.VT[T[:, :, 1]]                        # (nt, 3, 2)
    tri_v = np.vectorize(local.get)(T[:, :, 0])         # (nt, 3) local vertex ids
    fade = smooth(1.47, 1.53, kp[hv, 1])                # nothing moves at the neck's base
    out = {}

    def to_kit(d):
        return d[hv] * KIT_SCALE * fade[:, None]

    def age_residual(age):
        res = []
        for sex in ('female', 'male'):
            y = read_target(tdir / f'macrodetails/caucasian-{sex}-young.target.gz', n)
            a = read_target(tdir / f'macrodetails/caucasian-{sex}-{age}.target.gz', n)
            Y, A = (P + y)[hv], (P + a)[hv]
            w = smooth(1.50, 1.56, kp[hv, 1])
            cy, ca = (Y * w[:, None]).sum(0) / w.sum(), (A * w[:, None]).sum(0) / w.sum()
            sy = np.sqrt((((Y - cy) ** 2).sum(1) * w).sum() / w.sum())
            sa = np.sqrt((((A - ca) ** 2).sum(1) * w).sum() / w.sum())
            R = (A - ca) / sa * sy + cy - Y               # shape change at the young head's size and place
            full = np.zeros((n, 3))
            full[hv] = R
            res.append(full)
        return (res[0] + res[1]) / 2

    out['child'] = to_kit(age_residual('child'))
    out['old'] = to_kit(age_residual('old'))
    for name, files in TARGETS.items():
        d = np.zeros((n, 3))
        for f in files:
            d += read_target(tdir / f'{f}.target.gz', n)
        out[name] = to_kit(d)
    return hv, tri_uv, tri_v, out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--pack', type=Path, required=True)
    ap.add_argument('--mpfb', type=Path, required=True)
    ap.add_argument('--preview', type=Path)
    args = ap.parse_args()
    data = args.mpfb / 'src/mpfb/data'
    body = Body(data / '3dobjs/base.obj')
    hv, tri_uv, tri_v, targets = head_targets(body, data / 'targets')
    rows = -(-(len(HAIR) + len(BROWS) + len(LASHES)) // GRID)
    atlas = np.zeros((rows * TILE, GRID * TILE, 3), np.uint8)   # (red: coverage, green: strand detail)
    cards, tile = [], 0
    for kind, names in (('hair', HAIR), ('brow', BROWS), ('lash', LASHES)):
        for name in names:
            folder = args.pack / {'hair': 'hair', 'brow': 'eyebrows', 'lash': 'eyelashes'}[kind] / name
            tex = sorted(p for p in folder.glob('*.png') if 'normal' not in p.name and 'thumb' not in p.name)[0]
            c = card_mesh(body, folder, name, tile, rows)
            c['kind'] = kind
            r, col = divmod(tile, GRID)
            a, lum = alpha_tile(tex)
            if kind == 'hair':
                for ys in (slice(0, 14), slice(-14, None)):   # (the small "makehuman.org" mark, in a corner)
                    a[ys, :80] = 0
                    a[ys, -80:] = 0
                    lum[ys, :80] = 0
                    lum[ys, -80:] = 0
                lum = lum * (a > 8)   # (strand detail only where there is hair)
            else:
                # brows and lashes: fine strands that a 256 px tile thins out; thicken and strengthen them a little
                a = np.asarray(Image.fromarray(a.astype(np.uint8)).filter(ImageFilter.MaxFilter(3)), dtype=np.float64) * 0.5 + a * 0.5
                a = np.clip(a * 1.6, 0, 255)
            atlas[r * TILE:(r + 1) * TILE, col * TILE:(col + 1) * TILE, 0] = a.astype(np.uint8)
            atlas[r * TILE:(r + 1) * TILE, col * TILE:(col + 1) * TILE, 1] = lum.astype(np.uint8) if kind == 'hair' else 255
            cards.append(c)
            print(f'{kind} {name}: {c["n"]} verts, {len(c["tri"])} tris, max offset {c["span"]:.3f} m')
            tile += 1
    buf = io.BytesIO()
    Image.fromarray(atlas).save(buf, 'WEBP', lossless=True, method=6)
    atlas_bytes = buf.getvalue()
    names = list(targets)
    stack = np.stack([targets[k] for k in names], 0)     # (nt, nv, 3)
    q = np.clip(np.round(stack / DELTA_Q), -32767, 32767).astype(np.int16)
    lines = [
        '// GENERATED by scripts/build_dream_cast_mh.py from MakeHuman\'s CC0 data (mpfb2 base mesh and targets, the',
        '// system assets pack\'s brows, lashes and hair; see licenses/viewer-js/makehuman-assets/NOTICE.md). Do not edit.',
        'export const CAST_MH = {',
        f'  offQ: {OFF_Q}, deltaQ: {DELTA_Q}, grid: {GRID}, tile: {TILE},',
        f'  head: {{ nv: {len(hv)}, nt: {len(tri_v)}, targets: {names!r},',
        f'    triUv: \'{b64(np.round(np.clip(tri_uv, 0, 1) * 65535).astype(np.uint16))}\',',
        f'    triV: \'{b64(tri_v.astype(np.uint16))}\',',
        f'    deltas: \'{b64(q)}\' }},',
        '  cards: {',
    ]
    for c in cards:
        lines.append(f'    {c["name"]}: {{ kind: \'{c["kind"]}\', n: {c["n"]}, nt: {len(c["tri"])}, anchor: \'{b64(c["anchor"])}\', '
                     f'off: \'{b64(c["off"])}\', uv: \'{b64(c["uv"])}\', tri: \'{b64(c["tri"])}\' }},')
    lines += ['  },', f'  atlasUri: \'data:image/webp;base64,{base64.b64encode(atlas_bytes).decode("ascii")}\',', '};', '']
    OUT.write_text('\n'.join(lines))
    print(f'wrote {OUT}: {OUT.stat().st_size} bytes (atlas webp {len(atlas_bytes)}), {len(hv)} head verts, {len(names)} targets')
    if args.preview:
        Image.fromarray(atlas).save(args.preview)


if __name__ == '__main__':
    main()
