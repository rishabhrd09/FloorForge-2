"""Villa Tirumala Part 3: sculpted soft furnishings, fluted panels, drapes and botanical art.

All meshes are authored in metres. Soft pieces use local X = width, Y = depth, Z = height.
"""
from __future__ import annotations

import math

import numpy as np
import trimesh
from shapely.geometry import Polygon

from .bp2_verandah_style import _LocalFrame
from .model import sha
from .scene_kit import Kit as SceneKit, extrude


def _mesh(v, f) -> trimesh.Trimesh:
    """Merge shared vertices. Every builder here winds its faces outward already."""
    return trimesh.Trimesh(np.asarray(v, float), np.asarray(f, int), process=True)


def form(k: SceneKit, build, *args, smooth: bool = True, **options) -> str:
    """Asset key for a sculpted form; each distinct shape is modelled only once."""
    key = f"vt3-{build.__name__.removesuffix('_mesh')}-{sha([args, options])[:14]}"
    if key not in k.assets:
        if key not in _FORMS:
            _FORMS[key] = build(*args, **options)
        k.asset(_FORMS[key], key, smooth)
    return key


_FORMS: dict = {}


def ripple(x, y, seed: float = 0.0):
    """Smooth pseudo-random relief in about -1..1; the same field is shared by layers of one bed."""
    s = seed
    return 0.40 * np.sin(5.1 * x + 1.7 * np.sin(2.3 * y + s) + s) + 0.34 * np.sin(6.7 * y - 2.1 * np.sin(1.9 * x + 1.3 * s) + 2 * s) \
        + 0.26 * np.sin(9.3 * x + 7.7 * y + 3 * s)


def soft_block(size, radius, div=(24, 24, 6), shape=None) -> trimesh.Trimesh:
    """Rounded block with fine faces. ``shape(p, n)`` returns displaced points."""
    half = np.array(size, float) / 2
    r = min(radius, half.min() * 0.98)
    core = half - r
    verts, faces, norms = [], [], []
    for axis in range(3):
        a, b = [i for i in range(3) if i != axis]
        ta, tb = (_edge_spaced(half[i], r, div[i]) for i in (a, b))
        for sign in (-1, 1):
            base = len(verts)
            for u in ta:
                for w in tb:
                    p = np.zeros(3)
                    p[axis], p[a], p[b] = sign * half[axis], u, w
                    q = np.clip(p, -core, core)
                    d = p - q
                    n = d / max(np.linalg.norm(d), 1e-9)
                    verts.append(q + r * n)
                    norms.append(n)
            m = len(tb)
            flip = (sign > 0) != (axis == 1)
            for i in range(len(ta) - 1):
                for j in range(m - 1):
                    k = base + i * m + j
                    quad = [[k, k + 1, k + m + 1], [k, k + m + 1, k + m]]
                    faces += [t[::-1] for t in quad] if flip else quad
    v, n = np.array(verts), np.array(norms)
    if shape is not None:
        v = shape(v, n)
    return _mesh(np.round(v, 6), faces)


def _edge_spaced(half, r, n):
    inner = np.linspace(-(half - r), half - r, max(2, n - 5))
    edge = half - r + r * np.sin(np.linspace(0, math.pi / 2, 4))[1:]
    return np.concatenate([-edge[::-1], inner, edge])


def cushion_mesh(crown=0.028, seed=0.0, size=(0.8, 0.7, 0.16)) -> trimesh.Trimesh:
    """Seat or back cushion: crowned faces, soft piped edge and faint sitting creases."""
    w, d, h = size

    def shape(p, n):
        x, y = p[:, 0] / (w / 2), p[:, 1] / (d / 2)
        bulge = np.clip(1 - x ** 2, 0, 1) ** 0.7 * np.clip(1 - y ** 2, 0, 1) ** 0.7
        up = np.sign(p[:, 2]) * np.clip(np.abs(p[:, 2]) / (h / 2), 0, 1) ** 2
        q = p.copy()
        q[:, 2] += up * (crown * bulge + 0.004 * ripple(p[:, 0] * 2.2, p[:, 1] * 2.2, seed) * bulge)
        return q

    return soft_block(size, min(0.045, h * 0.42), (18, 16, 5), shape)


def pillow_mesh(w=0.68, h=0.46, t=0.18, seed=0.0) -> trimesh.Trimesh:
    """Down pillow standing in the XZ plane: full centre, pinched edge, drawn-in sides, ears at the corners."""
    nu, nv = 25, 19
    a = np.sin(np.linspace(-math.pi / 2, math.pi / 2, nu))
    b = np.sin(np.linspace(-math.pi / 2, math.pi / 2, nv))
    verts, faces = [], []
    for side in (-1, 1):
        base = len(verts)
        for x in a:
            for z in b:
                ex = w / 2 * x * (1 - 0.060 * (1 - z * z))
                ez = h / 2 * z * (1 - 0.075 * (1 - x * x))
                full = max(0.0, (1 - x ** 4)) ** 0.62 * max(0.0, (1 - z ** 4)) ** 0.62
                crease = 0.05 * math.sin(7 * x * (1 - abs(z)) + 5 * z + seed) * full * (abs(x * z) ** 0.5)
                verts.append((ex, side * (0.0035 + t / 2 * (full + crease)), ez))
        for i in range(nu - 1):
            for j in range(nv - 1):
                k = base + i * nv + j
                q = [[k, k + 1, k + nv + 1], [k, k + nv + 1, k + nv]]
                faces += q if side > 0 else [c[::-1] for c in q]
    # A 7 mm welt closes the seam, so the edge keeps a true thickness and well-defined normals.
    ring = [i * nv for i in range(nu)] + [(nu - 1) * nv + j for j in range(1, nv)] + [i * nv + nv - 1 for i in range(nu - 2, -1, -1)] + [j for j in range(nv - 2, 0, -1)]
    o = nu * nv
    for p, q in zip(ring, ring[1:] + ring[:1]):
        faces += [[p, q + o, q], [p, p + o, q + o]]
    return _mesh(np.round(verts, 6), faces)


def bed_layer_mesh(width, length, height, y0, crown=0.020, folds=0.010, seed=1.0, div=(28, 34, 8)) -> trimesh.Trimesh:
    """Duvet, cuff or throw as a soft block that shares one relief field in bed coordinates.

    The block spans y0..y0+length along the bed; its top is z=0 and it hangs to z=-height."""
    def shape(p, n):
        x, y = p[:, 0], p[:, 1] + y0 + length / 2
        z = p[:, 2] - height / 2
        q = np.column_stack([x, y, z])
        top = np.clip(1 + z / max(height, 1e-6), 0, 1)
        q[:, 2] += np.where(p[:, 2] > 0, top ** 3, 0) * crown * (0.55 + 0.45 * ripple(x * 1.15, y * 1.15, seed)) * np.clip(1.15 - (np.abs(x) / (width / 2)) ** 6, 0, 1)
        hang = np.clip(-z / height, 0, 1) ** 1.3
        side = np.sign(x) * (np.abs(x) > width / 2 - 0.05)
        q[:, 0] += side * hang * folds * (0.7 + ripple(y * 2.6, x * 0.3, seed + 2))
        foot = (p[:, 1] > length / 2 - 0.05)
        q[:, 1] += foot * hang * folds * (0.7 + ripple(x * 2.6, y * 0.3, seed + 4))
        q[:, 2] += (hang > 0.97) * 0.006 * np.sin(9 * y + 7 * x + seed)
        return q

    return soft_block((width, length, height), 0.055, div, shape)


def relief_panel(width, height, depth_fn, us, zs) -> trimesh.Trimesh:
    """Closed panel with its flat back on Y=0 and a sculpted face at Y=depth_fn(u, z)."""
    us, zs = np.asarray(us, float), np.asarray(zs, float)
    U, Z = np.meshgrid(us, zs, indexing='ij')
    D = depth_fn(U, Z)
    nu, nz = U.shape
    front = np.column_stack([U.ravel(), D.ravel(), Z.ravel()])
    faces = []
    idx = lambda i, j: i * nz + j
    for i in range(nu - 1):
        for j in range(nz - 1):
            a, b, c, d = idx(i, j), idx(i + 1, j), idx(i + 1, j + 1), idx(i, j + 1)
            faces += [[a, c, b], [a, d, c]]
    # The returns own their vertices, so the edge stays crisp against the sculpted face.
    ring = [idx(i, 0) for i in range(nu)] + [idx(nu - 1, j) for j in range(1, nz)] + [idx(i, nz - 1) for i in range(nu - 2, -1, -1)] + [idx(0, j) for j in range(nz - 2, 0, -1)]
    verts = [front]
    o = U.size
    for a, b in zip(ring, ring[1:] + ring[:1]):
        pa, pb = front[a], front[b]
        verts.append(np.array([pa, pb, [pb[0], 0, pb[2]], [pa[0], 0, pa[2]]]))
        faces += [[o, o + 1, o + 2], [o, o + 2, o + 3]]
        o += 4
    (u0, u1), (z0, z1) = (us[0], us[-1]), (zs[0], zs[-1])
    verts.append(np.array([[u0, 0, z0], [u1, 0, z0], [u1, 0, z1], [u0, 0, z1]]))
    faces += [[o, o + 1, o + 2], [o, o + 2, o + 3]]
    return trimesh.Trimesh(np.vstack(verts), np.array(faces), process=False)


def fluted_mesh(width, height, depth=0.026, pitch=0.034, base=0.45) -> trimesh.Trimesh:
    """Half-round timber flutes, flat back at Y=0, spanning 0..height."""
    n = max(4, int(round(width / pitch)))
    p = width / n
    us = []
    for i in range(n):
        us += [-width / 2 + p * (i + t) for t in (0.0, 0.07, 0.24, 0.5, 0.76, 0.93)]
    us.append(width / 2)

    def d(u, z):
        f = ((u + width / 2) / p) % 1.0
        f = np.where(np.isclose(f, 1.0) | np.isclose(f, 0.0), 0.0, f)
        return depth * (base + (1 - base) * np.sqrt(np.clip(1 - (2 * f - 1) ** 2, 0, 1)))

    return relief_panel(width, height, d, us, (0.0, height))


def channel_headboard_mesh(width, height, channels=9, depth=0.085) -> trimesh.Trimesh:
    """Upholstered headboard with deep vertical channels and a rounded top and sides."""
    us = []
    for i in range(channels):
        us += [-width / 2 + width / channels * (i + t) for t in np.linspace(0, 1, 9)[:-1]]
    us.append(width / 2)
    zs = np.concatenate([[0, 0.012, 0.03], np.linspace(0.06, height - 0.07, 6), height - 0.07 + 0.07 * np.sin(np.linspace(0, math.pi / 2, 6))[1:]])

    def d(u, z):
        f = ((u + width / 2) / width * channels) % 1.0
        f = np.where(np.isclose(u, width / 2), 1.0, f)
        puff = np.sqrt(np.clip(1 - (2 * f - 1) ** 2, 0, 1)) ** 0.8
        e = np.clip((height - z) / 0.07, 0, 1)
        top = np.sqrt(np.clip(1 - (1 - e) ** 2, 0, 1))
        low = np.clip(z / 0.03, 0.35, 1)
        side = np.clip((width / 2 - np.abs(u)) / 0.035, 0, 1) ** 0.5
        return depth * (0.10 + 0.90 * (0.52 + 0.48 * puff) * top * low * (0.25 + 0.75 * side))

    return relief_panel(width, height, d, us, zs)


def drape_mesh(width, height, pleats=6, amp=0.045, seed=0.0, thickness=0.007) -> trimesh.Trimesh:
    """Pinch-pleated curtain panel hanging from Z=0 to Z=-height, centred on X, folding along Y."""
    nu, nz = pleats * 8 + 1, 9
    s = np.linspace(0, 1, nu)
    verts = []
    for side in (-1, 1):
        for i, t in enumerate(s):
            for j in range(nz):
                q = j / (nz - 1)
                a = amp * (0.62 + 0.38 * q ** 0.6)
                ph = 2 * math.pi * pleats * t
                wob = 0.30 * math.sin(2.1 * ph / pleats + 3.1 * q + seed) + 0.16 * math.sin(5 * q + i * 0.37 + seed)
                x = width * (t - 0.5) * (1 + 0.035 * q) + 0.24 * a * math.sin(2 * ph + seed)
                y = a * (math.cos(ph + 0.35 * wob * q) + 0.18 * wob * q)
                verts.append((x, y + side * thickness / 2, -height * q))
    faces = []
    o = nu * nz
    for i in range(nu - 1):
        for j in range(nz - 1):
            a, b, c, d = i * nz + j, (i + 1) * nz + j, (i + 1) * nz + j + 1, i * nz + j + 1
            faces += [[a, c, b], [a, d, c], [o + a, o + b, o + c], [o + a, o + c, o + d]]
    ring = [i * nz for i in range(nu)] + [(nu - 1) * nz + j for j in range(1, nz)] + [i * nz + nz - 1 for i in range(nu - 2, -1, -1)] + [j for j in range(nz - 2, 0, -1)]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        faces += [[a, o + b, o + a], [a, b, o + b]]
    return trimesh.Trimesh(np.array(verts), np.array(faces), process=False)


def olive_branch_meshes(seed=7, sway=0.32, leaves=15):
    """Pressed olive branch in the XZ plane about 1 unit tall; returns (stem, leaves, fruit)."""
    rng = np.random.default_rng(seed)
    ts = np.linspace(0, 1, 13)
    spine = np.column_stack([sway * (np.sin(1.9 * ts) - 0.42), np.zeros(13), ts - 0.5])
    stems, lv, lf, fruit = [_ribbon(spine, 0.0075, 0.0025)], [], [], []

    def leaf(p, ang, L):
        n = 7
        d = np.array([math.cos(ang), 0, math.sin(ang)])
        q = np.array([-d[2], 0, d[0]])
        bend = rng.uniform(-0.10, 0.10)
        base = len(lv)
        for i in range(n):
            t = i / (n - 1)
            c = p + d * L * t + q * bend * L * math.sin(math.pi * t)
            w = 0.115 * L * math.sin(math.pi * min(1, t * 0.96 + 0.02)) ** 0.8
            lv.extend([c + q * w, c + [0, 0.004, 0], c - q * w])
        for i in range(n - 1):
            a = base + 3 * i
            for x in (0, 1):
                lf.extend([[a + x, a + x + 3, a + x + 4], [a + x, a + x + 4, a + x + 1]])

    for i in range(leaves):
        t = 0.10 + 0.88 * i / (leaves - 1)
        p = np.array([np.interp(t, ts, spine[:, k]) for k in range(3)])
        h = math.atan2(np.interp(min(1, t + .05), ts, spine[:, 2]) - np.interp(t - .05, ts, spine[:, 2]),
                       np.interp(min(1, t + .05), ts, spine[:, 0]) - np.interp(t - .05, ts, spine[:, 0]))
        for side in (-1, 1):
            leaf(p, h + side * rng.uniform(0.55, 0.95), rng.uniform(0.20, 0.27) * (1 - 0.35 * t))
        if i % 4 == 1:
            fruit.append(p + [0.05 * (-1) ** i, 0.003, -0.03])
    leaf(spine[-1], math.pi / 2 - 0.2, 0.17)
    lm = trimesh.Trimesh(np.array(lv), np.array(lf), process=False)
    fr = []
    for p in fruit:
        s = trimesh.creation.icosphere(subdivisions=1)
        s.apply_scale((0.020, 0.006, 0.028)).apply_translation(p)
        fr.append(s)
    return trimesh.util.concatenate(stems), lm, trimesh.util.concatenate(fr)


def _ribbon(points, w, d):
    v, f = [], []
    for i, p in enumerate(points):
        t = points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]
        t = t / np.linalg.norm(t)
        q = np.array([-t[2], 0, t[0]]) * w * (1 - 0.55 * i / len(points)) / 1.0
        v += [p + q, p + [0, d, 0], p - q]
        if i:
            a = 3 * (i - 1)
            for x in (0, 1):
                f += [[a + x, a + x + 3, a + x + 4], [a + x, a + x + 4, a + x + 1]]
    return trimesh.Trimesh(np.array(v), np.array(f), process=False)


class Frame(_LocalFrame):
    """Local frame that also places authored meshes, turned by an extra yaw or tilt."""

    def mesh(self, key, u, v, z, mat, *, tilt=0.0, yaw=0.0, scale=(1, 1, 1), role='furniture', name=None):
        x, y = self.at(u, v)
        return self.k.node(key, mat, (x, y, self.z + z), scale, (tilt, 0.0, self.rot + yaw), floor=self.floor, role=role, name=name, owner=self.owner)

    def named_box(self, name, *args, **kw):
        ident = self.box(*args, **kw)
        self.k.nodes[-1]['id'] = name
        return ident


def sofa(k: SceneKit, center, yaw, length, depth, body, pillows, floor, room, ident, z0=0.009, wood='vt3-wood', seats=None):
    """Low upholstered sofa: oak plinth on turned feet, crowned seat and back cushions, down pillows."""
    f = Frame(k, center, yaw, z0, floor, ident)
    seats = seats or max(2, round((length - 0.36) / 0.86))
    arm, inner = 0.17, length - 0.34
    f.rbox(0, 0.0, 0.155, (length - 0.03, depth - 0.05, 0.055), wood, r=0.012)
    for su in (-1, 1):
        for sv in (-1, 1):
            f.rod(su * (length / 2 - 0.12), sv * (depth / 2 - 0.10), 0.135, su * (length / 2 - 0.09), sv * (depth / 2 - 0.075), 0.0, 0.019, wood)
    f.rbox(0, -0.01, 0.255, (length - 0.05, depth - 0.07, 0.15), body, r=0.035)
    f.rbox(0, -depth / 2 + 0.095, 0.50, (length - 0.05, 0.15, 0.50), body, r=0.055)
    arm_key = form(k, cushion_mesh, 0.010, 2.0, (arm, depth - 0.02, 0.40))
    for su in (-1, 1):
        f.mesh(arm_key, su * (length / 2 - arm / 2), 0.0, 0.375, body)
    w = inner / seats
    seat = form(k, cushion_mesh, 0.026, 1.0, (w - 0.008, depth - 0.24, 0.17))
    back = form(k, cushion_mesh, 0.045, 3.0, (w - 0.016, 0.42, 0.15))
    for i in range(seats):
        u = -inner / 2 + (i + 0.5) * w
        f.mesh(seat, u, 0.095, 0.415, body)
        f.mesh(back, u, -depth / 2 + 0.255, 0.685, body, tilt=math.pi / 2 - 0.20)
    key = form(k, pillow_mesh, 0.46, 0.46, 0.17, 1.0)
    slim = form(k, pillow_mesh, 0.52, 0.32, 0.14, 2.0)
    spots = ((-1, inner / 2 - 0.25, key, pillows[0]), (1, inner / 2 - 0.25, key, pillows[1]), (1, inner / 2 - 0.60, slim, pillows[-1]))
    for su, off, asset, mat in spots:
        f.mesh(asset, su * off, -depth / 2 + 0.43, 0.70 if asset == key else 0.635, mat, tilt=0.30, yaw=-su * 0.10)
    poly = f.poly(-length / 2 - 0.02, length / 2 + 0.02, -depth / 2 - 0.02, depth / 2 + 0.02)
    k.obstacle(poly, floor, ident)
    k.furniture.append({'id': ident, 'floor': floor, 'kind': 'sofa', 'room_id': room, 'footprint': list(poly.exterior.coords)[:-1]})


def dining_chair(k: SceneKit, x, y, yaw, floor, owner, z0=0.0, wood='vt3-wood', fabric='vt3-fab-linen'):
    """Curved-back dining chair with a padded seat; local +Y faces the table."""
    f = Frame(k, (x, y), yaw, z0, floor, owner)
    seat = form(k, cushion_mesh, 0.018, 4.0, (0.46, 0.45, 0.065))
    f.mesh(seat, 0, 0.0, 0.452, fabric)
    f.rbox(0, 0.0, 0.405, (0.43, 0.42, 0.045), wood, r=0.012)
    for su in (-1, 1):
        f.rod(su * 0.185, 0.175, 0.40, su * 0.200, 0.200, 0.0, 0.016, wood)
        f.rod(su * 0.185, -0.175, 0.40, su * 0.200, -0.215, 0.0, 0.016, wood)
        f.rod(su * 0.200, -0.185, 0.39, su * 0.212, -0.245, 0.80, 0.014, wood)
    n, R = 13, 0.42

    def bent(width, height, thick, z_crown):
        us = np.linspace(-width / 2, width / 2, n)
        v, fc = [], []
        for side in (0, 1):
            for u in us:
                a = u / R
                r = R + (thick / 2 if side else -thick / 2)
                for z in (0, 1):
                    v.append((r * math.sin(a), -(r * math.cos(a)) + R, z * height + (z_crown * (1 - (2 * u / width) ** 2) if z else 0)))
        o = 2 * n
        for i in range(n - 1):
            a, b = 2 * i, 2 * (i + 1)
            fc += [[a, b, b + 1], [a, b + 1, a + 1], [o + a, o + b + 1, o + b], [o + a, o + a + 1, o + b + 1],
                   [a + 1, b + 1, o + b + 1], [a + 1, o + b + 1, o + a + 1], [a, o + b, b], [a, o + a, o + b]]
        for a in (0, 2 * (n - 1)):
            fc += [[a, a + 1, o + a + 1], [a, o + a + 1, o + a]]
        m = _mesh(v, fc)
        return m

    rail = k.asset(bent(0.49, 0.30, 0.026, 0.018), 'vt3-chair-rail', False)
    pad = k.asset(bent(0.40, 0.235, 0.030, 0.012), 'vt3-chair-pad', False)
    f.mesh(rail, 0, -0.262, 0.545, wood, tilt=0.10)
    f.mesh(pad, 0, -0.238, 0.575, fabric, tilt=0.10)


def drapes(k: SceneKit, bounds, floor, z_top, z_floor, owner, mat, sheer='vt3-cur-sheer', room_side=1.0, stack=None):
    """Two gathered drapes with sheers beside them, on a slim track box; the middle of the window stays clear.

    ``bounds`` is the metric rectangle (x0, y0, x1, y1) of the old pelmet; ``room_side`` is the sign of the room."""
    x0, y0, x1, y1 = bounds
    along_y = (y1 - y0) >= (x1 - x0)
    span = max(y1 - y0, x1 - x0)
    cx, cy = 0.5 * (x0 + x1), 0.5 * (y0 + y1)
    rot = math.pi / 2 if along_y else 0.0
    f = Frame(k, (cx, cy), rot, 0.0, floor, owner)
    k.rect((x0, y0, z_top - 0.095, x1, y1, z_top + 0.004), 't12-whitewash', floor, 'curtain', f'{owner}/pelmet', owner)
    f.box(0, 0, z_top - 0.100, (span - 0.06, 0.020, 0.010), 'cove_led_warm', 'cove')
    stack = stack or min(0.52, max(0.30, span * 0.155))
    h = z_top - 0.095 - z_floor - 0.012
    # Frame +v is the room side for a positive sign.
    sgn = room_side * (-1.0 if along_y else 1.0)
    key = form(k, drape_mesh, round(stack, 3), round(h, 3), max(4, round(stack / 0.085)), 0.034, 1.0)
    veil = form(k, drape_mesh, round(stack * 0.62, 3), round(h, 3), 5, 0.017, 2.0, 0.003)
    for su in (-1, 1):
        f.mesh(key, su * (span / 2 - stack / 2 - 0.015), sgn * 0.006, z_top - 0.095, mat, role='curtain', yaw=0.0 if su < 0 else math.pi)
        f.mesh(veil, su * (span / 2 - stack - stack * 0.27), -sgn * 0.026, z_top - 0.095, sheer, role='curtain')


def arch_mesh(width, height, depth, border=0.0) -> trimesh.Trimesh:
    """Round-headed panel standing in the XZ plane (foot at Z=0, thickness along Y); ``border`` leaves only the frame."""
    def outline(w, h, foot):
        r = w / 2
        a = np.linspace(0, math.pi, 41)
        return Polygon([(-r, foot), (r, foot), *zip(r * np.cos(a), h - r + r * np.sin(a))])

    shape = outline(width, height, 0.0)
    if border:
        shape = shape.difference(outline(width - 2 * border, height - border, border))
    m = extrude(shape, 0.0, depth)
    v = np.asarray(m.vertices)
    return trimesh.Trimesh(np.column_stack([v[:, 0], depth / 2 - v[:, 2], v[:, 1]]), m.faces, process=False)


def dressing_mirror(k: SceneKit, x, y, yaw, width, height, z, floor, owner):
    """Full-length arched mirror hung on a wall: local +Y faces the room and the back touches the wall plane."""
    f = Frame(k, (x, y), yaw, z, floor, owner)
    f.mesh(form(k, arch_mesh, width, height, 0.030, 0.034, smooth=False), 0, 0.015, 0, 'vt3-wood', role='detail', name=f'{owner}/mirror-frame')
    f.mesh(form(k, arch_mesh, width - 0.052, height - 0.052, 0.012, smooth=False), 0, 0.009, 0.026, 'va-mirror', role='detail', name=f'{owner}/mirror-glass')
    f.mesh(form(k, arch_mesh, width - 0.062, height - 0.060, 0.007, 0.006, smooth=False), 0, 0.0240, 0.030, 't11-brass-champagne', role='detail', name=f'{owner}/mirror-bead')


def branch_art(k: SceneKit, x, y, z, yaw, width, height, floor, owner, pal, stems=1):
    """Framed pressed-olive print. Local +Y faces the room and the back touches the wall plane."""
    f = Frame(k, (x, y), yaw, z, floor, owner)
    f.box(0, 0.010, 0, (width - 0.02, 0.020, height - 0.02), pal['mat'], 'decor')
    t = 0.022
    for su in (-1, 1):
        f.box(su * (width / 2 - t / 2), 0.016, 0, (t, 0.032, height), pal['wood'], 'decor')
        f.box(0, 0.016, su * (height / 2 - t / 2), (width - 2 * t, 0.032, t), pal['wood'], 'decor')
    f.box(0, 0.0212, 0, (width * 0.80, 0.0022, height - 0.22 * min(width, height) - 0.02), pal['paper'], 'decor')
    s = min(height * 0.62, 1.05)
    for i in range(stems):
        parts = olive_branch_meshes(7 + 4 * i, 0.32 if i % 2 == 0 else -0.28)
        u = 0.0 if stems == 1 else (i - (stems - 1) / 2) * width * 0.74 / stems
        for part, mat in zip(parts, (pal['stem'], pal['leaf'] if i % 2 == 0 else pal['leaf2'], pal['fruit'])):
            f.mesh(k.asset(part, smooth=True), u, 0.0226, 0, mat, scale=(s, 1, s), role='decor')
