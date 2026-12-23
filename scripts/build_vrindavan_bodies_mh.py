"""Build the classical-attire body meshes (bare arms, torso, calves and feet) for the Vrindavan / Gokul avatars.

Usage:
    .venv/bin/python scripts/build_vrindavan_bodies_mh.py --mpfb <unpacked mpfb2 plugin zip> [--preview out.png]

Source (CC0 1.0, see licenses/viewer-js/makehuman-assets/NOTICE.md): MPFB 2's ``data/3dobjs/base.obj`` (hm08 base
mesh), ``data/targets/macrodetails/**`` and ``data/rigs/standard/{rig,weights}.default.json``.

The people kit (bungalow-live/avatar-asset + lake-city/diwali-avatars) carries no skin under its garments: the men have
no torso and no legs. A figure in a dhoti and uttariya needs both. The base mesh shares the kit's UV layout and head, so
this script takes the same body (a man, a woman's arms and feet, a child of about eight), re-poses it joint by joint onto the kit's 30
bone rest pose (arms hanging, legs straight), and re-skins it to those bones. The head, eyes and hands stay the kit's.

Everything the clothes always cover is left out: no surface between the drape line at the waist and the lower thigh (and,
for the women, no torso at all) is written to the repository, the bundle or any image.

Output: ``web/viewer/src/dream-city/vrindavan-bodies.generated.js`` (quantised, zlib, base64).
"""
from __future__ import annotations

import argparse
import base64
import gzip
import json
import re
import zlib
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'web/viewer/src/dream-city/vrindavan-bodies.generated.js'
KIT_JS = ROOT / 'web/viewer/src/bungalow-live/avatar-asset.generated.js'
KIT_SCALE = np.array([-0.1022, 0.1058, -0.1052])     # the same fit as scripts/build_dream_cast_mh.py
KIT_Y0 = 0.8936
# kit bone <- MakeHuman default-rig bones whose weights it takes
BONES = {
    'hips': ['root', 'pelvis.L', 'pelvis.R', 'spine05'], 'spine': ['spine04'], 'spine1': ['spine03'],
    'spine2': ['spine02', 'spine01', 'breast.L', 'breast.R'], 'neck': ['neck01', 'neck02'], 'head': ['neck03', 'head', 'jaw'],
}
for s, k in (('L', 'L'), ('R', 'R')):
    BONES[f'clav{k}'] = [f'clavicle.{s}', f'shoulder01.{s}']
    BONES[f'uarm{k}'] = [f'upperarm01.{s}', f'upperarm02.{s}']
    BONES[f'farm{k}'] = [f'lowerarm01.{s}', f'lowerarm02.{s}']
    BONES[f'hand{k}'] = [f'wrist.{s}'] + [f'metacarpal{i}.{s}' for i in range(1, 5)] + [f'finger{i}-{j}.{s}' for i in range(1, 6) for j in range(1, 4)]
    BONES[f'thigh{k}'] = [f'upperleg01.{s}', f'upperleg02.{s}']
    BONES[f'shin{k}'] = [f'lowerleg01.{s}', f'lowerleg02.{s}']
    BONES[f'foot{k}'] = [f'foot.{s}'] + [f'toe{i}-{j}.{s}' for i in range(1, 6) for j in range(1, 4)]


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def read_base(path: Path):
    vs, vts, body, groups, g = [], [], [], {}, None
    for line in path.read_text().splitlines():
        if line.startswith('v '):
            vs.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('vt '):
            vts.append([float(x) for x in line.split()[1:3]])
        elif line.startswith('g '):
            g = line[2:].strip()
        elif line.startswith('f '):
            f = [(int(p.split('/')[0]) - 1, int(p.split('/')[1]) - 1) for p in line.split()[1:]]
            if g == 'body':
                body.append(f)
            elif g and g.startswith('joint-'):
                groups.setdefault(g, set()).update(v for v, _ in f)
    return np.array(vs), np.array(vts), body, {k: sorted(v) for k, v in groups.items()}


def read_target(path: Path, n: int):
    d = np.zeros((n, 3))
    with gzip.open(path, 'rt') as fh:
        for line in fh:
            a = line.split()
            if a and not a[0].startswith('#'):
                d[int(a[0])] = [float(x) for x in a[1:4]]
    return d


def frame(a, b, ref):
    """Orthonormal frame with y along a -> b and z as near `ref` as possible."""
    y = b - a
    y = y / np.linalg.norm(y)
    z = ref - y * (ref @ y)
    z /= np.linalg.norm(z)
    return np.stack([np.cross(y, z), y, z], 1)


def build(name, data, P0, VT, faces, joints, weights, kit, targets, radial, trunk=True):
    n = len(P0)
    P = P0.copy()
    for t, w in targets:
        P += read_target(data / f'targets/macrodetails/{t}.target.gz', n) * w
    K = P * KIT_SCALE
    K[:, 1] += KIT_Y0
    J = {k: K[v].mean(0) for k, v in joints.items()}
    kb = {b['name']: np.array(b['pos']) for b in kit['bones']}
    W = np.zeros((n, len(kit['bones'])))
    index = {b['name']: i for i, b in enumerate(kit['bones'])}
    for kn, src in BONES.items():
        for s in src:
            for v, w in weights.get(s, []):
                if v < n:
                    W[v, index[kn]] += w
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    # one similarity-ish transform per bone: source segment -> kit segment (length scale along it, radial scale across)
    fwd = np.array([0, 0, -1.0])
    M = {}

    def seg(bone, a, b, ka, kb_, rad, ref=fwd, kref=fwd):
        ls = np.linalg.norm(kb_ - ka) / np.linalg.norm(b - a)
        A, B_ = frame(a, b, ref), frame(ka, kb_, kref)
        M[bone] = (B_ @ np.diag([rad, ls, rad]) @ A.T, a, ka)
    sg = {'L': 'l', 'R': 'r'}
    # the trunk: hip joints -> kit hips, neck base -> kit neck; widths by the shoulder ratio
    hipc, neck = (J['joint-l-upper-leg'] + J['joint-r-upper-leg']) / 2, J['joint-neck']
    khip = (kb['thighL'] + kb['thighR']) / 2
    kneck = kb['neck']
    sy = (kneck[1] - khip[1]) / (neck[1] - hipc[1])
    sx = radial['trunk']
    for b in ('hips', 'spine', 'spine1', 'spine2', 'neck', 'head'):
        T = np.diag([sx, sy, radial['trunkz']])
        if b == 'head':
            hs = radial.get('head', 1)
            T = np.diag([hs, hs, hs])
            M[b] = (T, J['joint-head'], kb['head'] + np.array([0, 0, 0]))
        elif b == 'neck':
            nk = radial.get('neck', 1)
            M[b] = (np.diag([nk, sy, nk]), neck, kneck)
        else:
            # the trunk's own lean is kept, its axis moved onto the kit's
            M[b] = (T, np.array([0, neck[1], neck[2]]), np.array([0, kneck[1], kneck[2] + radial.get('dz', 0)]))
    for s, c in sg.items():
        sh, el, ha = J[f'joint-{c}-shoulder'], J[f'joint-{c}-elbow'], J[f'joint-{c}-hand']
        seg(f'uarm{s}', sh, el, kb[f'uarm{s}'], kb[f'farm{s}'], radial['arm'])
        seg(f'farm{s}', el, ha, kb[f'farm{s}'], kb[f'hand{s}'], radial['fore'])
        A = M[f'farm{s}'][0]
        M[f'hand{s}'] = (A / np.cbrt(abs(np.linalg.det(A))) * radial['hand'], ha, kb[f'hand{s}'])
        T = M['spine2'][0]
        # the clavicle carries the shoulder: halfway between the trunk and where the joint must land
        M[f'clav{s}'] = (T, sh, kb[f'uarm{s}'] + np.array([0, 0, 0]))
        hp, kn, an = J[f'joint-{c}-upper-leg'], J[f'joint-{c}-knee'], J[f'joint-{c}-ankle']
        seg(f'thigh{s}', hp, kn, kb[f'thigh{s}'], kb[f'shin{s}'], radial['thigh'])
        seg(f'shin{s}', kn, an, kb[f'shin{s}'], kb[f'foot{s}'], radial['calf'])
        M[f'foot{s}'] = (np.diag([radial['foot'], 1, radial['foot']]), an, kb[f'foot{s}'])
    Q = np.zeros_like(K)
    for bn, i in index.items():
        if bn in M:
            A, a, b = M[bn]
            Q += W[:, i:i + 1] * ((K - a) @ A.T + b)
        elif W[:, i].any():
            raise SystemExit(f'unmapped weights on {bn}')
    # soles on the ground: the foot flattened to the kit's ankle height
    for s in ('L', 'R'):
        w = W[:, index[f'foot{s}']]
        sel = w > 0.5
        lo = Q[sel, 1].min()
        ank = kb[f'foot{s}'][1]
        k = (ank - 0.006) / (ank - lo)
        Q[:, 1] = np.where(w > 0, Q[:, 1] * (1 - w) + (ank + (Q[:, 1] - ank) * k) * w, Q[:, 1])
    tri = np.array([(f[0], f[k], f[k + 1]) for f in faces for k in range(1, len(f) - 1)])
    # reflection in the axis map: turn the winding round where the map mirrors
    pts = Q[tri[:, :, 0]]
    nrm = np.zeros_like(Q)
    fn = np.cross(pts[:, 1] - pts[:, 0], pts[:, 2] - pts[:, 0])
    src = K[tri[:, :, 0]]
    if np.einsum('ij,ij->i', np.cross(src[:, 1] - src[:, 0], src[:, 2] - src[:, 0]), src.mean(1) - np.array([0, 1.1, 0]))[tri[:, 0, 0] < 13380].sum() < 0:
        tri = tri[:, ::-1]
        fn = -fn
    for c in range(3):
        np.add.at(nrm, tri[:, c, 0], fn)
    nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-12)
    # what is written: arms to the wrist, the trunk above the drape line, the legs below it, the feet
    y = Q[:, 1]
    armw = W[:, [index[b] for b in ('uarmL', 'farmL', 'uarmR', 'farmR')]].sum(1)
    handw = W[:, [index[b] for b in ('handL', 'handR')]].sum(1)
    legw = W[:, [index[b] for b in ('thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR')]].sum(1)
    keep = ((y > 0.93) & (y < 1.548) & (handw < 0.5)) | ((armw > 0.5) & (handw < 0.62)) | ((y < 0.60) & (legw > 0.9))
    keep &= ~((legw > 0.5) & (y > 0.60) & (y < 0.93))
    if not trunk:      # (a blouse and a long skirt: only the arms below the sleeve and the feet show)
        keep = ((armw > 0.5) & (handw < 0.62) & (y < 1.36)) | ((y < 0.36) & (legw > 0.9))
    T = tri[keep[tri[:, :, 0]].all(1)]
    # decimation-free: the base mesh is already a light quad mesh; weld by (vertex, uv)
    key, vid, tid, out = {}, [], [], []
    for t in T:
        ids = []
        for v, u in t:
            k = (v, u)
            if k not in key:
                key[k] = len(vid)
                vid.append(v)
                tid.append(u)
            ids.append(key[k])
        out.append(ids)
    vid, tid = np.array(vid), np.array(tid)
    p, nn, uv, w = Q[vid], nrm[vid], np.clip(VT[tid], 0, 1), W[vid]
    order = np.argsort(-w, 1)[:, :4]
    ww = np.take_along_axis(w, order, 1)
    ww /= ww.sum(1, keepdims=True)
    q8 = np.round(ww * 255).astype(int)
    q8[:, 0] += 255 - q8.sum(1)
    lo, hi = p.min(0), p.max(0)
    qp = np.round((p - lo) / (hi - lo) * 65535).astype('<u2')
    blob = b''.join([qp.tobytes(), np.round(nn * 127).astype('i1').tobytes(), np.round(uv * 65535).astype('<u2').tobytes(),
                     order.astype('u1').tobytes(), q8.astype('u1').tobytes(), np.array(out, dtype='<u2').tobytes()])
    print(f'{name}: {len(p)} verts, {len(out)} tris, x {lo[0]:.3f}..{hi[0]:.3f} y {lo[1]:.3f}..{hi[1]:.3f} z {lo[2]:.3f}..{hi[2]:.3f}, raw {len(blob)}')
    return {'nv': len(p), 'nt': len(out), 'lo': lo.round(6).tolist(), 'hi': hi.round(6).tolist(),
            'z': base64.b64encode(zlib.compress(blob, 9)).decode('ascii')}, (p, np.array(out), nn)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--mpfb', type=Path, required=True)
    ap.add_argument('--preview', type=Path)
    a = ap.parse_args()
    data = next(p for p in (a.mpfb / 'mpfb/data', a.mpfb / 'src/mpfb/data', a.mpfb / 'data') if p.exists())
    P0, VT, faces, joints = read_base(data / '3dobjs/base.obj')
    weights = json.loads((data / 'rigs/standard/weights.default.json').read_text())['weights']
    kit = json.loads(re.search(r'AVATAR_META\s*=\s*(\{.*?\});?\s*\n', KIT_JS.read_text(), re.S).group(1))
    specs = {
        'man': dict(targets=[('caucasian-male-young', 0.5), ('asian-male-young', 0.25), ('african-male-young', 0.25),
                             ('universal-male-young-averagemuscle-averageweight', 1)],
                    radial=dict(trunk=0.94, trunkz=0.94, arm=0.96, fore=0.96, hand=1, thigh=1, calf=1, foot=1)),
        'boy': dict(targets=[('caucasian-male-child', 0.5), ('asian-male-child', 0.25), ('african-male-child', 0.25),
                             ('universal-male-child-averagemuscle-averageweight', 1)],
                    radial=dict(trunk=1.0, trunkz=1.0, arm=1.0, fore=1.0, hand=1, thigh=1.0, calf=1.0, foot=1.0)),
        'woman': dict(targets=[('caucasian-female-young', 0.5), ('asian-female-young', 0.25), ('african-female-young', 0.25),
                               ('universal-female-young-averagemuscle-averageweight', 1)], trunk=False,
                      radial=dict(trunk=1.0, trunkz=1.0, arm=1.0, fore=1.0, hand=1, thigh=1.0, calf=1.0, foot=1.0)),
    }
    out, prev = {}, {}
    for name, s in specs.items():
        out[name], prev[name] = build(name, data, P0, VT, faces, joints, weights, kit, **s)
    lines = [
        '// GENERATED by scripts/build_vrindavan_bodies_mh.py from MakeHuman\'s CC0 base mesh, macro targets, rig and weights',
        '// (MPFB 2; see licenses/viewer-js/makehuman-assets/NOTICE.md). Do not edit.',
        'export const VRINDAVAN_BODIES = {',
        *[f'  {k}: {{ nv: {v["nv"]}, nt: {v["nt"]}, lo: {json.dumps(v["lo"])}, hi: {json.dumps(v["hi"])}, z: \'{v["z"]}\' }},' for k, v in out.items()],
        '};', '']
    OUT.write_text('\n'.join(lines))
    print(f'wrote {OUT.relative_to(ROOT)}: {OUT.stat().st_size} bytes')
    if a.preview:
        preview(prev, a.preview)


def preview(meshes, path):
    from PIL import Image, ImageDraw
    im = Image.new('RGB', (2200, 900), (238, 236, 230))
    d = ImageDraw.Draw(im)
    x0 = 190
    for p, t, _ in meshes.values():
        for view in ((1, 0, 2), (-1, 0, 2), (1, 2, 0)):
            sgn, ax, dep = view
            q = np.stack([p[:, ax] * sgn * (1 if ax == 0 else -1), p[:, 1], p[:, dep] * (1 if view != (-1, 0, 2) else -1)], 1)
            c = q[t]
            n = np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0])
            nn = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
            for i in np.argsort(-c[:, :, 2].mean(1)):
                sh = np.clip(0.35 + 0.6 * abs(nn[i] @ np.array([0.35, 0.45, -0.8])), 0, 1)
                d.polygon([(x0 + v[0] * 480, 860 - v[1] * 480) for v in c[i]], fill=(int(205 * sh), int(160 * sh), int(130 * sh)))
            x0 += 230
    im.save(path)


if __name__ == '__main__':
    main()
