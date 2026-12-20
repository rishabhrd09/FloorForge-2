"""Parametric walk-in bungalow kit for Dream Lake City.

Builds a complete house (exterior shell, streamed interior, walk collider and its own compound
boundary) directly as coloured triangle buckets and packs them in the exact
``vlc.showcase-villas/1`` / ``vlc.showcase-interior/1`` layouts that the Lake City viewer already
decodes, streams and walks (``web/viewer/src/lake-city/villas.js``). Nothing in the four approved
flagship packs is touched: this module only *adds* new designs.

Authoring frame: metres, x = east (u), y = north (v), z = up; the front of a house faces -y and
z = 0 is the ground line of the plot.
"""
from __future__ import annotations

import base64
import contextlib
import json
import math
from collections import defaultdict
from typing import Any, Iterable, Sequence

import numpy as np

from floorforge.showcase_villas import (
    _BOX_F,
    _BOX_V,
    _calibrate_rgb_u8,
    _pack_boundary_pack,
    _pack_buckets_binary,
    _pack_collider_binary,
)

PLINTH = 0.45          # finished ground floor above the plot
FLOOR_H = 3.30         # floor to floor
SLAB = 0.15
WALL_EXT = 0.23
WALL_INT = 0.115
RISER = 0.165
TREAD = 0.27

_METAL_BUCKETS = {'bronze', 'brass'}
_GLOW_BUCKETS = {'lampGlow', 'winWarm'}

Tri = tuple[np.ndarray, np.ndarray, tuple[int, int, int]]


def colour(hex_col: str, bucket: str) -> tuple[int, int, int]:
    """Linear, albedo-calibrated vertex colour for a bucket (metals and emitters keep their punch)."""
    return _calibrate_rgb_u8(hex_col, is_metal=bucket in _METAL_BUCKETS, is_emissive=bucket in _GLOW_BUCKETS)


def mix(a: str, b: str, t: float) -> str:
    """Blend two sRGB hex colours (t = 0 -> a, 1 -> b)."""
    ca, cb = a.lstrip('#'), b.lstrip('#')
    va = [int(ca[i:i + 2], 16) for i in (0, 2, 4)]
    vb = [int(cb[i:i + 2], 16) for i in (0, 2, 4)]
    return '#' + ''.join(f'{int(round(x + (y - x) * t)):02x}' for x, y in zip(va, vb))


class Kit:
    """Triangle emitter with a small transform stack and the architectural vocabulary of the city."""

    def __init__(self) -> None:
        self.layers: dict[str, dict[str, list[Tri]]] = {
            'ext': defaultdict(list), 'int': defaultdict(list), 'bnd': defaultdict(list),
        }
        self.coll: list[np.ndarray] = []
        self.bnd_coll: list[np.ndarray] = []
        self.garden: list[dict[str, Any]] = []
        self.lamps: list[list[float]] = []
        self._m = np.eye(3)
        self._t = np.zeros(3)
        self._where = 'ext'
        self._win_n = 0
        # Interior dressing state: furniture colliders (kept apart so walk audits can tell them from the
        # shell), finished floor levels (ground-contact shading + hidden-face culling), registered floor /
        # rug surfaces (soft contact shadows blend into them) and the house's drapery palette.
        self.furn_coll: list[np.ndarray] = []
        self.levels: tuple[float, ...] = (PLINTH, PLINTH + FLOOR_H, PLINTH + 2 * FLOOR_H)
        self.surfaces: list[tuple[float, float, float, float, float, str, str]] = []
        self.lamp_int: list[tuple[float, ...]] = []
        self.drape: str | None = '#e9e1d0'
        self.drape_rod: str = '#b9975a'
        # Room finishes baked into the shell: the room-side faces of walls take the interior paint (None keeps the
        # wall's own colour), slab soffits the ceiling tone; every room-side wall run standing on a floor gets a
        # timber skirting and a soft shadow band under the ceiling (both streamed with the interior).
        self.paint: str | None = None
        self.paint_bkt: dict[str, str] = {}      # per wall material (e.g. pine-panelled timber storeys)
        self.keep_tone: set[int] = set()
        self.tone_knee: float = 0.42             # interior albedo above this linear luminance is compressed
        self.ceil: str | None = None
        self.skirt: str | None = '#4e3626'
        self.cornice: float = 0.42
        # Floors: pale stone is deepened towards a honed travertine so it no longer reads as the same cream as the
        # walls; stone floors are laid in tiles (grout lines), timber floors in boards (seams) when `board` is set.
        self.stone_deepen: float = 0.3
        self.tile: float = 0.6
        self.board: float = 0.0

    def recolour_last(self, where: str, bkt: str, direction: Sequence[float], hex_col: str, cos_min: float = 0.9,
                      first: int = -1) -> None:
        """Repaint the faces of the parts emitted into (where, bkt) from index `first` on (default: the last one)
        whose normal points along the local `direction` (room-side wall faces, slab soffits)."""
        parts = self.layers[where].get(bkt)
        if not parts:
            return
        d = self._m @ np.asarray(direction, dtype=np.float64)
        d = d / max(float(np.linalg.norm(d)), 1e-9)
        rgb = colour(hex_col, bkt)
        for i in range(first % len(parts) if first < 0 else first, len(parts)):
            tp, tn, col = parts[i]
            fn = tn.reshape(-1, 3, 3).mean(axis=1)
            fn = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-9)
            hit = np.repeat(fn @ d > cos_min, 3)
            if not hit.any():
                continue
            carr = np.array(np.broadcast_to(np.array(col, dtype=np.uint8), (len(tp), 3)))
            carr[hit] = rgb
            parts[i] = (tp, tn, carr)

    # ---- transform & layer context -------------------------------------------------------------
    @contextlib.contextmanager
    def at(self, x: float = 0.0, y: float = 0.0, z: float = 0.0, yaw: float = 0.0):
        c, s = math.cos(yaw), math.sin(yaw)
        r = np.array([[c, -s, 0.0], [s, c, 0.0], [0.0, 0.0, 1.0]])
        m0, t0 = self._m, self._t
        self._t = t0 + m0 @ np.array([x, y, z], dtype=np.float64)
        self._m = m0 @ r
        try:
            yield self
        finally:
            self._m, self._t = m0, t0

    @contextlib.contextmanager
    def layer(self, where: str):
        w0 = self._where
        self._where = where
        try:
            yield self
        finally:
            self._where = w0

    def world(self, p: Sequence[float]) -> np.ndarray:
        return self._m @ np.asarray(p, dtype=np.float64) + self._t

    # ---- raw emit ------------------------------------------------------------------------------
    def tris(self, pts: np.ndarray, bkt: str, hex_col: str | None, solid: bool = False, where: str | None = None,
             normals: np.ndarray | None = None, cols: Sequence[str] | None = None) -> None:
        """pts: (3n, 3) local triangle corners, counter-clockwise seen from outside.

        `normals` (3n, 3, local) replaces the flat face normals with smooth shading; `cols` gives one hex
        colour per corner (painterly gradients, baked contact shading) instead of a single colour.
        """
        if len(pts) == 0:
            return
        tp = np.asarray(pts, dtype=np.float64) @ self._m.T + self._t
        p0, p1, p2 = tp[0::3], tp[1::3], tp[2::3]
        fn = np.cross(p1 - p0, p2 - p0)
        ln = np.linalg.norm(fn, axis=1, keepdims=True)
        keep = ln[:, 0] > 1e-9
        if normals is not None:
            tn = np.asarray(normals, dtype=np.float64) @ self._m.T
            tn = tn / np.maximum(np.linalg.norm(tn, axis=1, keepdims=True), 1e-9)
        else:
            tn = np.repeat(fn / np.maximum(ln, 1e-12), 3, axis=0)
        col: Any = colour(hex_col, bkt) if cols is None else np.array([colour(c, bkt) for c in cols], dtype=np.uint8)
        if not np.all(keep):
            sel = np.repeat(keep, 3)
            tp, tn = tp[sel], tn[sel]
            if cols is not None:
                col = col[sel]
            if len(tp) == 0:
                return
        w = where or self._where
        self.layers[w][bkt].append((tp, tn, col))
        if solid:
            (self.bnd_coll if w == 'bnd' else self.coll).append(tp)

    def collide(self, x0, y0, z0, x1, y1, z1) -> None:
        """Invisible collider box (railing runs, glass walls)."""
        if x1 <= x0 or y1 <= y0 or z1 <= z0:
            return
        sv = np.array([x0, y0, z0]) + _BOX_V * np.array([x1 - x0, y1 - y0, z1 - z0])
        tp = np.empty((len(_BOX_F) * 3, 3))
        tp[0::3], tp[1::3], tp[2::3] = sv[_BOX_F[:, 0]], sv[_BOX_F[:, 1]], sv[_BOX_F[:, 2]]
        tp = tp @ self._m.T + self._t
        (self.bnd_coll if self._where == 'bnd' else self.coll).append(tp)

    def block(self, x0, y0, x1, y1, h: float, z0: float = 0.0) -> None:
        """Furniture collider (local footprint, floor to h) so a piece cannot be walked through."""
        x0, x1 = sorted((x0, x1))
        y0, y1 = sorted((y0, y1))
        n = len(self.coll)
        self.collide(x0, y0, z0, x1, y1, z0 + h)
        if len(self.coll) > n:
            self.furn_coll.append(self.coll[-1])

    # ---- primitives ----------------------------------------------------------------------------
    def box(self, x0, y0, z0, x1, y1, z1, bkt: str, hex_col: str, solid: bool = False, where: str | None = None,
            soft: float = 0.0, skip: str = '') -> None:
        """Axis-aligned box. `soft` (0..1) bends the corner normals outwards so upholstery, cushions and
        bevelled joinery shade as rounded forms at no triangle cost; `skip` drops hidden faces
        (b / t = bottom / top, s / n = -y / +y, w / e = -x / +x)."""
        if x1 < x0:
            x0, x1 = x1, x0
        if y1 < y0:
            y0, y1 = y1, y0
        if z1 < z0:
            z0, z1 = z1, z0
        if x1 - x0 < 1e-4 or y1 - y0 < 1e-4 or z1 - z0 < 1e-4:
            return
        if solid and skip:
            self.collide(x0, y0, z0, x1, y1, z1)
            solid = False
        sv = np.array([x0, y0, z0], dtype=np.float64) + _BOX_V * np.array([x1 - x0, y1 - y0, z1 - z0])
        faces = _BOX_F
        if skip:
            keep = np.ones(12, dtype=bool)
            for ch in skip:
                i = 'btsnew'.index(ch) * 2
                keep[i:i + 2] = False
            faces = _BOX_F[keep]
        tp = np.empty((len(faces) * 3, 3))
        tp[0::3], tp[1::3], tp[2::3] = sv[faces[:, 0]], sv[faces[:, 1]], sv[faces[:, 2]]
        normals = None
        if soft > 0.0:
            fn = np.cross(tp[1::3] - tp[0::3], tp[2::3] - tp[0::3])
            fn = np.repeat(fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12), 3, axis=0)
            corner = np.sign(tp - np.array([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2])) / math.sqrt(3.0)
            normals = fn * (1.0 - soft) + corner * soft
        self.tris(tp, bkt, hex_col, solid, where, normals=normals)

    def quad(self, a, b, c, d, bkt: str, hex_col: str, solid: bool = False, double: bool = False) -> None:
        pts = [a, b, c, a, c, d]
        if double:
            pts += [a, c, b, a, d, c]
        self.tris(np.array(pts, dtype=np.float64), bkt, hex_col, solid)

    def cyl(self, cx, cy, z0, z1, r0, r1=None, bkt: str = 'stucco', hex_col: str = '#eee', segs: int = 10,
            solid: bool = False, caps: bool | str = True, phase: float = 0.0, smooth: bool | None = None) -> None:
        """Cylinder / cone frustum. Round sections (6+ sides) are smooth-shaded; caps: True | False | 'top' | 'bottom'."""
        r1 = r0 if r1 is None else r1
        smooth = segs >= 6 if smooth is None else smooth
        slope = (r0 - r1) / max(1e-6, z1 - z0)
        pts: list[list[float]] = []
        nor: list[list[float]] = []
        for i in range(segs):
            a0 = phase + 2 * math.pi * i / segs
            a1 = phase + 2 * math.pi * (i + 1) / segs
            c0, s0, c1, s1 = math.cos(a0), math.sin(a0), math.cos(a1), math.sin(a1)
            b0 = [cx + r0 * c0, cy + r0 * s0, z0]
            b1 = [cx + r0 * c1, cy + r0 * s1, z0]
            t0 = [cx + r1 * c0, cy + r1 * s0, z1]
            t1 = [cx + r1 * c1, cy + r1 * s1, z1]
            pts += [b0, b1, t1, b0, t1, t0]
            if smooth:
                n0, n1 = [c0, s0, slope], [c1, s1, slope]
            else:
                am = (a0 + a1) / 2
                n0 = n1 = [math.cos(am), math.sin(am), slope]
            nor += [n0, n1, n1, n0, n1, n0]
            if caps in (True, 'top') and r1 > 1e-4:
                pts += [[cx, cy, z1], t0, t1]
                nor += [[0, 0, 1]] * 3
            if caps in (True, 'bottom') and r0 > 1e-4:
                pts += [[cx, cy, z0], b1, b0]
                nor += [[0, 0, -1]] * 3
        self.tris(np.array(pts), bkt, hex_col, solid, normals=np.array(nor, dtype=np.float64))

    def dome(self, cx, cy, z0, r, h, bkt: str, hex_col: str, segs: int = 12, rings: int = 5, onion: float = 0.0) -> None:
        """Hemispherical (or gently bulbous, Rajput 'onion') dome sitting on z0, smooth-shaded."""
        prof = []
        for j in range(rings + 1):
            t = j / rings
            ang = t * math.pi / 2
            rr = r * math.cos(ang) * (1.0 + onion * math.sin(ang * 2.0) * (1.0 - t))
            prof.append((rr, z0 + h * math.sin(ang)))
        pn = []
        for j in range(rings + 1):                                  # profile normals by central difference
            (ra, za), (rb, zb) = prof[max(0, j - 1)], prof[min(rings, j + 1)]
            dr, dz = rb - ra, zb - za
            ln = math.hypot(dr, dz) or 1.0
            pn.append((dz / ln, -dr / ln) if j < rings else (0.0, 1.0))
        pts: list[list[float]] = []
        nor: list[list[float]] = []
        for j in range(rings):
            (ra, za), (rb, zb) = prof[j], prof[j + 1]
            (na, ma), (nb, mb) = pn[j], pn[j + 1]
            for i in range(segs):
                a0 = 2 * math.pi * i / segs
                a1 = 2 * math.pi * (i + 1) / segs
                c0, s0, c1, s1 = math.cos(a0), math.sin(a0), math.cos(a1), math.sin(a1)
                p00, p01 = [cx + ra * c0, cy + ra * s0, za], [cx + ra * c1, cy + ra * s1, za]
                p10, p11 = [cx + rb * c0, cy + rb * s0, zb], [cx + rb * c1, cy + rb * s1, zb]
                n00, n01 = [na * c0, na * s0, ma], [na * c1, na * s1, ma]
                n10, n11 = [nb * c0, nb * s0, mb], [nb * c1, nb * s1, mb]
                pts += [p00, p01, p11]
                nor += [n00, n01, n11]
                if rb > 1e-4:
                    pts += [p00, p11, p10]
                    nor += [n00, n11, n10]
        self.tris(np.array(pts), bkt, hex_col, normals=np.array(nor, dtype=np.float64))

    def sphere(self, cx, cy, cz, r, bkt: str, hex_col: str, segs: int = 8, rings: int = 5, sz: float = 1.0) -> None:
        pts: list[list[float]] = []
        nor: list[list[float]] = []
        for j in range(rings):
            t0 = -math.pi / 2 + math.pi * j / rings
            t1 = -math.pi / 2 + math.pi * (j + 1) / rings
            for i in range(segs):
                a0 = 2 * math.pi * i / segs
                a1 = 2 * math.pi * (i + 1) / segs

                def p(t, a):
                    return [cx + r * math.cos(t) * math.cos(a), cy + r * math.cos(t) * math.sin(a), cz + r * sz * math.sin(t)]

                def n(t, a):
                    return [math.cos(t) * math.cos(a), math.cos(t) * math.sin(a), math.sin(t) / sz + 1e-9]
                pts += [p(t0, a0), p(t0, a1), p(t1, a1), p(t0, a0), p(t1, a1), p(t1, a0)]
                nor += [n(t0, a0), n(t0, a1), n(t1, a1), n(t0, a0), n(t1, a1), n(t1, a0)]
        self.tris(np.array(pts), bkt, hex_col, normals=np.array(nor, dtype=np.float64))

    def ribbon(self, lower: Sequence[Sequence[float]], upper: Sequence[Sequence[float]], bkt: str,
               col_lo: str | Sequence[str], col_hi: str | Sequence[str] | None = None, toward: Sequence[float] = (0.0, 0.0, 1.0), smooth: bool = True) -> None:
        """Single-sided smooth ribbon between two polylines (drapery folds, towels, sloped panels);
        its front faces the local direction `toward`."""
        lo, hi = np.asarray(lower, dtype=np.float64), np.asarray(upper, dtype=np.float64)
        tw = np.asarray(toward, dtype=np.float64)
        n = len(lo) - 1
        fn = np.cross(lo[1:] - lo[:-1], hi[:-1] - lo[:-1])
        fn = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
        flip = fn @ tw < 0
        fn[flip] *= -1.0
        vn = np.zeros((n + 1, 3))
        vn[:-1] += fn
        vn[1:] += fn
        pts: list[np.ndarray] = []
        nor: list[np.ndarray] = []
        cols: list[str] = []
        cl = [col_lo] * (n + 1) if isinstance(col_lo, str) else list(col_lo)
        ch = cl if col_hi is None else ([col_hi] * (n + 1) if isinstance(col_hi, str) else list(col_hi))
        for i in range(n):
            a, b, c, d = lo[i], lo[i + 1], hi[i + 1], hi[i]
            na, nb = (vn[i], vn[i + 1]) if smooth else (fn[i], fn[i])
            ca, cb, cc, cd = cl[i], cl[i + 1], ch[i + 1], ch[i]
            if flip[i]:
                pts += [a, c, b, a, d, c]
                nor += [na, nb, nb, na, na, nb]
                cols += [ca, cc, cb, ca, cd, cc]
            else:
                pts += [a, b, c, a, c, d]
                nor += [na, nb, nb, na, nb, na]
                cols += [ca, cb, cc, ca, cc, cd]
        self.tris(np.array(pts), bkt, None, normals=np.array(nor), cols=cols)

    def extrude(self, poly: Sequence[Sequence[float]], z0: float, z1: float, bkt: str, hex_col: str, solid: bool = False) -> None:
        """Extrude a convex counter-clockwise polygon."""
        n = len(poly)
        pts: list[list[float]] = []
        for i in range(1, n - 1):
            pts += [[*poly[0], z1], [*poly[i], z1], [*poly[i + 1], z1]]
            pts += [[*poly[0], z0], [*poly[i + 1], z0], [*poly[i], z0]]
        for i in range(n):
            a, b = poly[i], poly[(i + 1) % n]
            pts += [[*a, z0], [*b, z0], [*b, z1], [*a, z0], [*b, z1], [*a, z1]]
        self.tris(np.array(pts, dtype=np.float64), bkt, hex_col, solid)

    # ---- arches ---------------------------------------------------------------------------------
    @staticmethod
    def arch_profile(style: str, t: float) -> float:
        """Normalised intrados height (0 at the springing, 1 at the crown) for t in [0, 1] across the span."""
        x = 2.0 * t - 1.0
        if style == 'pointed':
            return max(0.0, 1.0 - abs(x) ** 1.55)
        if style == 'cusped':  # Rajput multifoil: scalloped lobes riding on a round arch
            base = math.sqrt(max(0.0, 1.0 - x * x))
            lobes = 0.075 * abs(math.sin(4.5 * math.pi * (t - 0.5))) * (0.35 + 0.65 * base)
            tip = 0.10 * max(0.0, 1.0 - abs(x) * 5.0)
            return min(1.0, base * 0.90 - lobes + 0.075 + tip)
        if style == 'segmental':
            return 0.55 * math.sqrt(max(0.0, 1.0 - x * x)) + 0.45 * (1.0 - x * x)
        return math.sqrt(max(0.0, 1.0 - x * x))

    def arch_head(self, axis: str, fixed: float, a0: float, a1: float, z_spring: float, z_top: float, t: float,
                  bkt: str, hex_col: str, style: str = 'round', rise: float | None = None, segs: int = 14,
                  solid: bool = True) -> None:
        """Solid spandrel above an arched opening in an axis-aligned wall.

        axis 'x': the wall runs along x at y = fixed; axis 'y': along y at x = fixed. The opening
        spans [a0, a1]; the block fills [z_spring, z_top] minus the arch void.
        """
        span = a1 - a0
        rise = min(span * 0.5, z_top - z_spring - 0.12) if rise is None else rise
        h0, h1 = fixed - t / 2, fixed + t / 2

        def P(a, depth, z):
            return [a, depth, z] if axis == 'x' else [depth, a, z]
        pts: list[list[float]] = []
        prev = (a0, z_spring)
        for i in range(1, segs + 1):
            tt = i / segs
            cur = (a0 + span * tt, z_spring + rise * self.arch_profile(style, tt))
            (pa, pz), (ca, cz) = prev, cur
            f = [P(pa, h0, pz), P(ca, h0, cz), P(ca, h0, z_top), P(pa, h0, z_top)]
            b = [P(pa, h1, pz), P(ca, h1, cz), P(ca, h1, z_top), P(pa, h1, z_top)]
            s = [P(pa, h0, pz), P(pa, h1, pz), P(ca, h1, cz), P(ca, h0, cz)]
            if axis == 'x':
                pts += [f[0], f[1], f[2], f[0], f[2], f[3]]
                pts += [b[0], b[2], b[1], b[0], b[3], b[2]]
                pts += [s[0], s[2], s[1], s[0], s[3], s[2]]
            else:
                pts += [f[0], f[2], f[1], f[0], f[3], f[2]]
                pts += [b[0], b[1], b[2], b[0], b[2], b[3]]
                pts += [s[0], s[1], s[2], s[0], s[2], s[3]]
            prev = cur
        top = [P(a0, h0, z_top), P(a1, h0, z_top), P(a1, h1, z_top), P(a0, h1, z_top)]
        if axis == 'x':
            pts += [top[0], top[1], top[2], top[0], top[2], top[3]]
        else:
            pts += [top[0], top[2], top[1], top[0], top[3], top[2]]
        self.tris(np.array(pts), bkt, hex_col, solid)

    # ---- walls with openings ----------------------------------------------------------------------
    def wall(self, p0: Sequence[float], p1: Sequence[float], z0: float, z1: float, ops: Iterable[dict] = (),
             t: float = WALL_EXT, bkt: str = 'stucco', col: str = '#f2ede2', exterior: bool = True,
             trim: str = '#e8e0d0', frame: str = '#5b3b22', frame_bkt: str = 'teak', where: str | None = None,
             out_dir: int = 0) -> None:
        """Axis-aligned wall from p0 to p1 with door / window / arch openings.

        Each op: {'at': centre distance from p0, 'w': width, 'kind': 'door'|'win'|'arch'|'open'|'slider'|'french',
                  'sill': m above z0, 'head': m above z0, 'style': arch style, 'hood': bool, 'shutter': hex}.
        out_dir (+1 / -1) names the outside face across the wall axis for sills, hoods and shutters.
        """
        (x0, y0), (x1, y1) = p0, p1
        horiz = abs(y1 - y0) < 1e-6
        length = abs(x1 - x0) if horiz else abs(y1 - y0)
        sgn = 1.0 if ((x1 - x0) if horiz else (y1 - y0)) >= 0 else -1.0
        fixed = y0 if horiz else x0
        start = x0 if horiz else y0
        w_layer = where or self._where
        # room sides of this wall: both for partitions, the inside for a facade that names its outside
        sides = [] if w_layer == 'bnd' else ([-1.0, 1.0] if not exterior else ([-float(out_dir)] if out_dir else []))
        on_floor = any(abs(z0 - lv) < 0.03 for lv in self.levels)
        paint = (self.paint_bkt.get(bkt) or self.paint or col) if exterior else col

        def seg_box(a, b, za, zb, bk=bkt, hx=col, depth=t, solid=True, off=0.0, lay=None):
            lo, hi = sorted((start + sgn * a, start + sgn * b))
            if hi - lo < 1e-4 or zb - za < 1e-4:
                return
            if horiz:
                self.box(lo, fixed - depth / 2 + off, za, hi, fixed + depth / 2 + off, zb, bk, hx, solid, lay or w_layer)
            else:
                self.box(fixed - depth / 2 + off, lo, za, fixed + depth / 2 + off, hi, zb, bk, hx, solid, lay or w_layer)
            if paint != hx and bk == bkt:
                for sd in sides:
                    self.recolour_last(lay or w_layer, bk, (0.0, sd, 0.0) if horiz else (sd, 0.0, 0.0), paint)

        ops = sorted((dict(o) for o in ops), key=lambda o: o['at'])
        floor_gaps: list[tuple[float, float]] = []
        head_gaps: list[tuple[float, float]] = []
        cursor = 0.0
        for o in ops:
            a, b = o['at'] - o['w'] / 2, o['at'] + o['w'] / 2
            a, b = max(0.0, a), min(length, b)
            kind = o.get('kind', 'win')
            sill = z0 + o.get('sill', 0.0 if kind in ('door', 'arch', 'open', 'slider', 'french') else 0.90)
            head = z0 + o.get('head', 2.35 if kind != 'arch' else min(z1 - z0 - 0.25, 2.9))
            head = min(head, z1)
            if sill <= z0 + 0.02:
                floor_gaps.append((a, b))
            if kind == 'arch' or head > z1 - self.cornice - 0.02:
                head_gaps.append((a, b))
            seg_box(cursor, a, z0, z1)
            if sill > z0 + 1e-3:
                seg_box(a, b, z0, sill)
            if kind == 'arch':
                rise = min((b - a) / 2, o.get('rise', (b - a) / 2))
                spring = head - rise
                lo, hi = sorted((start + sgn * a, start + sgn * b))
                n0 = len(self.layers[w_layer][bkt])
                self._arch(horiz, fixed, lo, hi, spring, z1, t, bkt, col, o.get('style', 'round'), rise, w_layer)
                if paint != col:
                    for sd in sides:
                        self.recolour_last(w_layer, bkt, (0.0, sd, 0.0) if horiz else (sd, 0.0, 0.0), paint, first=n0)
            else:
                seg_box(a, b, head, z1)
            mid_lo, mid_hi = sorted((start + sgn * a, start + sgn * b))
            o['_z0'] = z0
            o['_lim'] = tuple(sorted((start, start + sgn * length)))
            if kind == 'win':
                self._window(horiz, fixed, mid_lo, mid_hi, sill, head, t, exterior, trim, frame, frame_bkt, o, out_dir, w_layer)
            elif kind in ('door', 'french'):
                self._door(horiz, fixed, mid_lo, mid_hi, sill, head, t, frame, frame_bkt, o, kind, w_layer, out_dir)
            elif kind == 'slider':
                self._slider(horiz, fixed, mid_lo, mid_hi, sill, head, frame, frame_bkt, w_layer)
            cursor = b
        seg_box(cursor, length, z0, z1)
        if sides and on_floor:
            self._room_edges(horiz, fixed, start, sgn, length, t, z0, z1, sides, floor_gaps, head_gaps, bkt, paint)

    def _room_edges(self, horiz, fixed, start, sgn, length, t, z0, z1, sides, floor_gaps, head_gaps, bkt, paint) -> None:
        """Skirting along the floor and a soft shadow band under the ceiling on the room faces of a wall, broken
        at door / arch openings (streamed with the interior)."""
        def runs(gaps):
            out, cur = [], 0.0
            for a, b in sorted(gaps):
                if a - cur > 0.06:
                    out.append((cur, a))
                cur = max(cur, b)
            if length - cur > 0.06:
                out.append((cur, length))
            return out
        dark = mix(paint, '#2a2018', 0.24)
        with self.layer('int'):
            for sd in sides:
                face = fixed + sd * t / 2
                if horiz:
                    skip = 'btew' + ('s' if sd > 0 else 'n')       # a 16 mm top edge is never seen: front face only
                else:
                    skip = 'btsn' + ('w' if sd > 0 else 'e')
                if self.skirt:
                    for s0, s1 in runs(floor_gaps):
                        lo, hi = sorted((start + sgn * s0, start + sgn * s1))
                        d0, d1 = sorted((face, face + sd * 0.016))
                        if horiz:
                            self.box(lo, d0, z0, hi, d1, z0 + 0.11, 'teak', self.skirt, skip=skip)
                        else:
                            self.box(d0, lo, z0, d1, hi, z0 + 0.11, 'teak', self.skirt, skip=skip)
                if self.cornice > 0 and z1 - z0 < 3.4:
                    zb, f = z1 - self.cornice, face + sd * 0.004
                    tw = (0.0, sd, 0.0) if horiz else (sd, 0.0, 0.0)
                    for s0, s1 in runs(head_gaps):
                        lo, hi = sorted((start + sgn * s0, start + sgn * s1))
                        if horiz:
                            lower, upper = [(lo, f, zb), (hi, f, zb)], [(lo, f, z1), (hi, f, z1)]
                        else:
                            lower, upper = [(f, lo, zb), (f, hi, zb)], [(f, lo, z1), (f, hi, z1)]
                        self.ribbon(lower, upper, bkt, paint, dark, toward=tw, smooth=False)
                        self.keep_tone.add(id(self.layers['int'][bkt][-1][0]))      # must match the wall it lies on

    def _arch(self, horiz, fixed, lo, hi, spring, z_top, t, bkt, col, style, rise, lay) -> None:
        w0 = self._where
        self._where = lay
        try:
            self.arch_head('x' if horiz else 'y', fixed, lo, hi, spring, z_top, t, bkt, col, style=style, rise=rise)
        finally:
            self._where = w0

    def _hbox(self, horiz, fixed, lo, hi, d0, d1, za, zb, bkt, hx, solid=False, lay=None) -> None:
        """Box given along-wall range [lo, hi] and across-wall range [fixed + d0, fixed + d1]."""
        if horiz:
            self.box(lo, fixed + d0, za, hi, fixed + d1, zb, bkt, hx, solid, lay)
        else:
            self.box(fixed + d0, lo, za, fixed + d1, hi, zb, bkt, hx, solid, lay)

    def _window(self, horiz, fixed, lo, hi, sill, head, t, exterior, trim, frame, frame_bkt, o, out_dir, lay) -> None:
        self._win_n += 1
        fw = 0.06
        glass_bkt = o.get('glass') or ('winWarm' if self._win_n % 3 == 0 else 'glassDay')
        glass_col = '#ffd48e' if glass_bkt == 'winWarm' else '#7090a4'
        self._hbox(horiz, fixed, lo + fw, hi - fw, -0.012, 0.012, sill + fw, head - fw, glass_bkt, glass_col, True, lay)
        self._hbox(horiz, fixed, lo, lo + fw, -0.045, 0.045, sill, head, frame_bkt, frame, False, lay)
        self._hbox(horiz, fixed, hi - fw, hi, -0.045, 0.045, sill, head, frame_bkt, frame, False, lay)
        self._hbox(horiz, fixed, lo, hi, -0.045, 0.045, head - fw, head, frame_bkt, frame, False, lay)
        self._hbox(horiz, fixed, lo, hi, -0.045, 0.045, sill, sill + fw, frame_bkt, frame, False, lay)
        mullions = o.get('mullions', max(0, int(round((hi - lo) / 0.9)) - 1))
        for i in range(1, mullions + 1):
            mx = lo + (hi - lo) * i / (mullions + 1)
            self._hbox(horiz, fixed, mx - 0.022, mx + 0.022, -0.035, 0.035, sill + fw, head - fw, frame_bkt, frame, False, lay)
        if o.get('transom', head - sill > 1.7):
            zt = head - 0.48
            self._hbox(horiz, fixed, lo + fw, hi - fw, -0.035, 0.035, zt - 0.02, zt + 0.02, frame_bkt, frame, False, lay)
        if exterior and out_dir and self.drape and o.get('curtain', True) and o.get('_z0') is not None:
            full = (sill - o['_z0']) < 1.15 and (hi - lo) >= 0.95
            self.drapes(horiz, fixed - out_dir * t / 2, lo, hi, o['_z0'], head, -float(out_dir),
                        o.get('curtain_col'), o.get('_lim'), full)
        if exterior and out_dir:
            d = float(out_dir)
            a, b = sorted((d * t / 2, d * (t / 2 + 0.10)))
            self._hbox(horiz, fixed, lo - 0.10, hi + 0.10, a, b, sill - 0.07, sill, 'limestone', trim, False, lay)
            a2, b2 = sorted((d * t / 2, d * (t / 2 + 0.045)))
            self._hbox(horiz, fixed, lo - 0.10, lo, a2, b2, sill, head + 0.10, 'limestone', trim, False, lay)
            self._hbox(horiz, fixed, hi, hi + 0.10, a2, b2, sill, head + 0.10, 'limestone', trim, False, lay)
            self._hbox(horiz, fixed, lo - 0.10, hi + 0.10, a2, b2, head, head + 0.10, 'limestone', trim, False, lay)
            if o.get('hood'):
                a3, b3 = sorted((d * t / 2, d * (t / 2 + 0.42)))
                self._hbox(horiz, fixed, lo - 0.22, hi + 0.22, a3, b3, head + 0.16, head + 0.23, 'limestone', trim, False, lay)
            if o.get('shutter'):
                a4, b4 = sorted((d * (t / 2 + 0.01), d * (t / 2 + 0.05)))
                sw = min(0.46, (hi - lo) / 2)
                self._hbox(horiz, fixed, lo - sw - 0.02, lo - 0.02, a4, b4, sill, head, 'cobalt', o['shutter'], False, lay)
                self._hbox(horiz, fixed, hi + 0.02, hi + sw + 0.02, a4, b4, sill, head, 'cobalt', o['shutter'], False, lay)
            if o.get('planter'):
                a5, b5 = sorted((d * (t / 2 + 0.02), d * (t / 2 + 0.26)))
                self._hbox(horiz, fixed, lo, hi, a5, b5, sill - 0.26, sill - 0.05, 'teak', '#6e4a2c', False, lay)
                wx, wy = ((lo + hi) / 2, fixed + d * (t / 2 + 0.14)) if horiz else (fixed + d * (t / 2 + 0.14), (lo + hi) / 2)
                p = self.world([wx, wy, sill - 0.04])
                self.garden.append({'kind': 'windowbox', 'u': float(p[0]), 'v': float(p[1]), 'w': float(p[2]),
                                    'span': round(hi - lo, 2), 'axis': 'u' if horiz else 'v'})

    def _door(self, horiz, fixed, lo, hi, sill, head, t, frame, frame_bkt, o, kind, lay, out_dir) -> None:
        fw = 0.07
        self._hbox(horiz, fixed, lo, lo + fw, -t / 2 - 0.01, t / 2 + 0.01, sill, head, frame_bkt, frame, False, lay)
        self._hbox(horiz, fixed, hi - fw, hi, -t / 2 - 0.01, t / 2 + 0.01, sill, head, frame_bkt, frame, False, lay)
        self._hbox(horiz, fixed, lo, hi, -t / 2 - 0.01, t / 2 + 0.01, head - fw, head, frame_bkt, frame, False, lay)
        if o.get('leaf', True):
            # Leaves stand open at ~85 deg against the jamb so every doorway is a clear walk-in opening.
            swing = float(o.get('swing', -out_dir if out_dir else 1))
            leaves = 2 if (hi - lo) > 1.25 else 1
            lw = (hi - lo - 2 * fw) / leaves
            leaf_bkt, leaf_col = (frame_bkt, o.get('leaf_col', frame))
            for i in range(leaves):
                hinge = lo + fw if i == 0 else hi - fw
                d0, d1 = sorted((swing * 0.02, swing * (0.02 + lw)))
                a, b = (hinge, hinge + 0.045) if i == 0 else (hinge - 0.045, hinge)
                self._hbox(horiz, fixed, a, b, d0, d1, sill + 0.01, head - fw, leaf_bkt, leaf_col, False, lay)
                if kind == 'french':
                    g0, g1 = sorted((swing * 0.14, swing * (lw - 0.10)))
                    ga, gb = (a - 0.004, b + 0.004)
                    self._hbox(horiz, fixed, ga, gb, g0, g1, sill + 0.22, head - fw - 0.16, 'glassDay', '#7090a4', False, lay)
        self._hbox(horiz, fixed, lo, hi, -t / 2 - 0.02, t / 2 + 0.02, sill - 0.02, sill + 0.015, 'limestone', '#cfc6b4', False, lay)

    def _slider(self, horiz, fixed, lo, hi, sill, head, frame, frame_bkt, lay) -> None:
        """Wide glazed opening: fixed glass side lights with a clear centre walk-through."""
        fw = 0.055
        span = hi - lo
        gap = min(1.5, span * 0.42)
        ga, gb = (lo + hi) / 2 - gap / 2, (lo + hi) / 2 + gap / 2
        for a, b in ((lo, ga), (gb, hi)):
            if b - a < 0.25:
                continue
            self._hbox(horiz, fixed, a + fw, b - fw, -0.012, 0.012, sill + fw, head - fw, 'glassDay', '#7090a4', True, lay)
            self._hbox(horiz, fixed, a, a + fw, -0.04, 0.04, sill, head, frame_bkt, frame, False, lay)
            self._hbox(horiz, fixed, b - fw, b, -0.04, 0.04, sill, head, frame_bkt, frame, False, lay)
            self._hbox(horiz, fixed, a, b, -0.04, 0.04, sill, sill + fw, frame_bkt, frame, False, lay)
        self._hbox(horiz, fixed, lo, hi, -0.04, 0.04, head - fw, head, frame_bkt, frame, False, lay)
        # Parked sliding leaves stacked behind the fixed lights
        self._hbox(horiz, fixed, ga - gap * 0.46, ga - 0.02, 0.03, 0.05, sill + fw, head - fw, 'glassDay', '#7090a4', False, lay)
        self._hbox(horiz, fixed, gb + 0.02, gb + gap * 0.46, 0.03, 0.05, sill + fw, head - fw, 'glassDay', '#7090a4', False, lay)

    # ---- columns, arcades, railings -----------------------------------------------------------------
    def column(self, cx, cy, z0, z1, r: float = 0.17, bkt: str = 'limestone', col: str = '#efe8da',
               style: str = 'tuscan', solid: bool = True, segs: int = 10) -> None:
        h = z1 - z0
        if style == 'square':
            self.box(cx - r, cy - r, z0, cx + r, cy + r, z1, bkt, col, solid)
            self.box(cx - r - 0.05, cy - r - 0.05, z0, cx + r + 0.05, cy + r + 0.05, z0 + 0.14, bkt, col)
            self.box(cx - r - 0.05, cy - r - 0.05, z1 - 0.12, cx + r + 0.05, cy + r + 0.05, z1, bkt, col)
            return
        if style == 'timber':
            self.box(cx - r, cy - r, z0, cx + r, cy + r, z1, bkt, col, solid)
            self.box(cx - r - 0.06, cy - r - 0.06, z0, cx + r + 0.06, cy + r + 0.06, z0 + 0.22, 'dryStone', '#8a8478')
            return
        base_h = 0.20 if style != 'rajput' else 0.42
        cap_h = 0.16 if style != 'rajput' else 0.30
        self.box(cx - r * 1.45, cy - r * 1.45, z0, cx + r * 1.45, cy + r * 1.45, z0 + base_h * 0.55, bkt, col, solid)
        self.cyl(cx, cy, z0 + base_h * 0.55, z0 + base_h, r * 1.25, r * 1.05, bkt, col, segs, caps=False)
        if style == 'rajput':  # lotus-bud base, faceted shaft, flared bracket capital
            self.cyl(cx, cy, z0 + base_h, z0 + base_h + 0.34, r * 1.05, r * 1.22, bkt, col, 8, caps=False)
            self.cyl(cx, cy, z0 + base_h + 0.34, z1 - cap_h - 0.20, r * 0.96, r * 0.80, bkt, col, 8, solid, caps=False)
            self.cyl(cx, cy, z1 - cap_h - 0.20, z1 - cap_h, r * 0.80, r * 1.30, bkt, col, 8, caps=False)
        else:
            self.cyl(cx, cy, z0 + base_h, z1 - cap_h, r, r * 0.86, bkt, col, segs, solid, caps=False)
            self.cyl(cx, cy, z1 - cap_h, z1 - cap_h * 0.5, r * 0.86, r * 1.22, bkt, col, segs, caps=False)
        self.box(cx - r * 1.5, cy - r * 1.5, z1 - cap_h * 0.5, cx + r * 1.5, cy + r * 1.5, z1, bkt, col)
        _ = h

    def arcade(self, p0, p1, z0, z1, bays: int, bkt: str = 'limestone', col: str = '#efe8da', style: str = 'round',
               col_style: str = 'tuscan', r: float = 0.17, t: float = 0.30, beam: float = 0.42, spandrel: bool = True,
               end_cols: bool = True) -> None:
        """Colonnade between p0 and p1 (axis-aligned): columns, arch heads and a continuous entablature."""
        (x0, y0), (x1, y1) = p0, p1
        horiz = abs(y1 - y0) < 1e-6
        fixed = y0 if horiz else x0
        a0, a1 = (x0, x1) if horiz else (y0, y1)
        a0, a1 = min(a0, a1), max(a0, a1)
        step = (a1 - a0) / bays
        z_beam = z1 - beam
        bay_w = step - 2 * r * 0.9
        rise = min(bay_w / 2, (z_beam - z0) * 0.32) if spandrel else 0.0
        z_spring = z_beam - rise - (0.10 if spandrel else 0.0)
        for i in range(bays + 1):
            if not end_cols and i in (0, bays):
                continue
            a = a0 + i * step
            cx, cy = (a, fixed) if horiz else (fixed, a)
            self.column(cx, cy, z0, z_spring, r, bkt, col, col_style)
            if spandrel:
                self._hbox(horiz, fixed, a - r * 0.9, a + r * 0.9, -t * 0.4, t * 0.4, z_spring, z_beam, bkt, col)
        if spandrel:
            for i in range(bays):
                lo, hi = a0 + i * step + r * 0.9, a0 + (i + 1) * step - r * 0.9
                self.arch_head('x' if horiz else 'y', fixed, lo, hi, z_spring, z_beam, t * 0.8, bkt, col,
                               style=style, rise=rise, solid=False)
        self._hbox(horiz, fixed, a0 - r * 1.5, a1 + r * 1.5, -t / 2, t / 2, z_beam, z1, bkt, col, True)
        self._hbox(horiz, fixed, a0 - r * 1.5 - 0.06, a1 + r * 1.5 + 0.06, -t / 2 - 0.07, t / 2 + 0.07, z1 - 0.09, z1, bkt, col)

    def railing(self, p0, p1, z: float, h: float = 1.0, style: str = 'stone', col: str = '#ece4d4',
                solid: bool = True) -> None:
        """Balustrade run between two points (axis-aligned)."""
        (x0, y0), (x1, y1) = p0, p1
        horiz = abs(y1 - y0) < 1e-6
        fixed = y0 if horiz else x0
        a0, a1 = sorted((x0, x1) if horiz else (y0, y1))
        if a1 - a0 < 0.05:
            return
        if style == 'glass':
            self._hbox(horiz, fixed, a0, a1, -0.012, 0.012, z + 0.06, z + h - 0.03, 'railGlass', '#a9c6cc')
            self._hbox(horiz, fixed, a0, a1, -0.03, 0.03, z + h - 0.03, z + h + 0.02, 'bronze', '#3a3d42')
            self._hbox(horiz, fixed, a0, a1, -0.03, 0.03, z, z + 0.06, 'bronze', '#3a3d42')
            n = max(1, int(round((a1 - a0) / 1.5)))
            for i in range(n + 1):
                a = a0 + (a1 - a0) * i / n
                self._hbox(horiz, fixed, a - 0.02, a + 0.02, -0.025, 0.025, z, z + h, 'bronze', '#3a3d42')
        elif style in ('bronze', 'timber'):
            bk, rail_col = ('bronze', '#2f3238') if style == 'bronze' else ('teak', col)
            self._hbox(horiz, fixed, a0, a1, -0.035, 0.035, z + h - 0.06, z + h, bk, rail_col)
            self._hbox(horiz, fixed, a0, a1, -0.025, 0.025, z + 0.08, z + 0.13, bk, rail_col)
            n = max(2, int(round((a1 - a0) / (0.14 if style == 'bronze' else 0.16))))
            pw = 0.011 if style == 'bronze' else 0.045
            for i in range(n + 1):
                a = a0 + (a1 - a0) * i / n
                thick = 0.03 if (style == 'timber' or i % 8 == 0) else pw
                self._hbox(horiz, fixed, a - thick / 2 - (0.0 if style == 'bronze' else 0.01), a + thick / 2 + (0.0 if style == 'bronze' else 0.01),
                           -0.015, 0.015, z + 0.13, z + h - 0.06, bk, rail_col)
        else:  # turned stone balusters between a plinth rail and a moulded coping
            self._hbox(horiz, fixed, a0, a1, -0.09, 0.09, z, z + 0.12, 'limestone', col)
            self._hbox(horiz, fixed, a0, a1, -0.11, 0.11, z + h - 0.11, z + h, 'limestone', col)
            n = max(2, int(round((a1 - a0) / 0.24)))
            for i in range(n):
                a = a0 + (a1 - a0) * (i + 0.5) / n
                cx, cy = (a, fixed) if horiz else (fixed, a)
                self.cyl(cx, cy, z + 0.12, z + 0.12 + (h - 0.23) * 0.45, 0.038, 0.075, 'limestone', col, 6, caps=False)
                self.cyl(cx, cy, z + 0.12 + (h - 0.23) * 0.45, z + h - 0.11, 0.075, 0.036, 'limestone', col, 6, caps=False)
            m = max(1, int(round((a1 - a0) / 2.6)))
            for i in range(m + 1):
                a = a0 + (a1 - a0) * i / m
                self._hbox(horiz, fixed, a - 0.11, a + 0.11, -0.11, 0.11, z, z + h + 0.05, 'limestone', col)
        if solid:
            lay0 = self._where
            if horiz:
                self.collide(a0, fixed - 0.06, z, a1, fixed + 0.06, z + h)
            else:
                self.collide(fixed - 0.06, a0, z, fixed + 0.06, a1, z + h)
            self._where = lay0

    # ---- stairs -------------------------------------------------------------------------------------
    def flight(self, x: float, y: float, z0: float, z1: float, direction: str, width: float, bkt: str = 'limestone',
               col: str = '#e6dfd0', tread: float = TREAD, base: float | None = None, nosing: str | None = None) -> float:
        """Straight masonry flight starting at (x, y) = centre of the first riser; returns the run length."""
        n = max(1, int(math.ceil((z1 - z0) / RISER - 1e-6)))
        rise = (z1 - z0) / n
        dx, dy = {'+x': (1, 0), '-x': (-1, 0), '+y': (0, 1), '-y': (0, -1)}[direction]
        base = z0 if base is None else base
        for i in range(n):
            a0, a1 = i * tread, (i + 1) * tread
            zt = z0 + (i + 1) * rise
            zb = base if i < 3 else max(base, zt - rise - 0.34)
            if dx:
                xa, xb = sorted((x + dx * a0, x + dx * a1))
                self.box(xa, y - width / 2, zb, xb, y + width / 2, zt, bkt, col, True)
                if nosing:
                    self.box(xa - 0.012, y - width / 2, zt - 0.03, xb + 0.012, y + width / 2, zt + 0.004, 'teak', nosing)
            else:
                ya, yb = sorted((y + dy * a0, y + dy * a1))
                self.box(x - width / 2, ya, zb, x + width / 2, yb, zt, bkt, col, True)
                if nosing:
                    self.box(x - width / 2, ya - 0.012, zt - 0.03, x + width / 2, yb + 0.012, zt + 0.004, 'teak', nosing)
        return n * tread

    def dogleg(self, x0: float, y0: float, z0: float, z1: float, width: float = 1.05, well: float = 0.12,
               col: str = '#e6dfd0', nosing: str | None = '#6b4526', rail: str = 'bronze') -> dict[str, float]:
        """U-shaped stair in the rectangle starting at (x0, y0): flight 1 climbs +y on the east half,
        a full-width half landing, flight 2 returns -y on the west half and lands at (x0 + width / 2, y0)."""
        n = int(math.ceil((z1 - z0) / RISER - 1e-6))
        n += n % 2
        half = n // 2
        zm = z0 + (z1 - z0) * half / n
        run = half * TREAD
        xe = x0 + width + well + width / 2
        xw = x0 + width / 2
        self.flight(xe, y0, z0, zm, '+y', width, 'limestone', col, nosing=nosing)
        ly0, ly1 = y0 + run, y0 + run + width
        self.box(x0, ly0, zm - 0.18, x0 + 2 * width + well, ly1, zm, 'limestone', col, True)
        self.flight(xw, ly0, zm, z1, '-y', width, 'limestone', col, base=zm - 0.18, nosing=nosing)
        # Central spine wall doubles as the balustrade between the two flights
        self.box(x0 + width, y0 + TREAD, z0, x0 + width + well, ly0, zm + 0.95, 'stucco', '#f1ece0', True)
        self.box(x0 + width, y0, zm, x0 + width + well, ly0, z1 + 0.95, 'stucco', '#f1ece0', True)
        if rail:
            self.box(x0 + width - 0.02, y0, z1 + 0.95, x0 + width + well + 0.02, ly0, z1 + 1.0, 'teak', '#6b4526')
        return {'x0': x0, 'x1': x0 + 2 * width + well, 'y0': y0, 'y1': ly1, 'zm': zm, 'run': run,
                'arrive_x': xw, 'arrive_y': y0 - 0.45, 'start_x': xe, 'start_y': y0 - 0.5}

    # ---- roofs ----------------------------------------------------------------------------------------
    def gable_roof(self, x0, y0, x1, y1, z_eave, z_ridge, ridge_axis: str = 'x', overhang: float = 0.9,
                   thick: float = 0.16, bkt: str = 'roofSlate', col: str = '#4a4f55', fascia: str = '#5b3b22',
                   solid: bool = True) -> None:
        """Pitched roof over the rectangle; ridge runs along ridge_axis. Deep eaves with timber fascia."""
        if ridge_axis == 'x':
            ym = (y0 + y1) / 2
            ex0, ex1 = x0 - overhang, x1 + overhang
            for side in (-1, 1):
                ye = (y0 - overhang) if side < 0 else (y1 + overhang)
                slope = (z_ridge - z_eave) / (ym - (y0 if side < 0 else y1)) * (1 if side < 0 else -1)
                ze = z_eave - abs(slope) * overhang
                a, b = [ex0, ye, ze], [ex1, ye, ze]
                c, d = [ex1, ym, z_ridge], [ex0, ym, z_ridge]
                a2, b2, c2, d2 = ([p[0], p[1], p[2] + thick] for p in (a, b, c, d))
                if side < 0:
                    self.quad(a2, b2, c2, d2, bkt, col, solid)
                    self.quad(a, d, c, b, 'teak', fascia)
                    self.quad(a, b, b2, a2, 'teak', fascia)
                else:
                    self.quad(b2, a2, d2, c2, bkt, col, solid)
                    self.quad(b, c, d, a, 'teak', fascia)
                    self.quad(b, a, a2, b2, 'teak', fascia)
                for xe in (ex0, ex1):  # gable verge boards
                    p, q = [xe, ye, ze], [xe, ym, z_ridge]
                    p2, q2 = [xe, ye, ze + thick], [xe, ym, z_ridge + thick]
                    self.quad(p, q, q2, p2, 'teak', fascia, double=True)
            self.box(ex0, ym - 0.09, z_ridge + thick - 0.04, ex1, ym + 0.09, z_ridge + thick + 0.07, bkt, col)
        else:
            with self.at(0, 0, 0, 0):
                xm = (x0 + x1) / 2
                ey0, ey1 = y0 - overhang, y1 + overhang
                for side in (-1, 1):
                    xe = (x0 - overhang) if side < 0 else (x1 + overhang)
                    slope = (z_ridge - z_eave) / (xm - x0)
                    ze = z_eave - slope * overhang
                    a, b = [xe, ey0, ze], [xe, ey1, ze]
                    c, d = [xm, ey1, z_ridge], [xm, ey0, z_ridge]
                    a2, b2, c2, d2 = ([p[0], p[1], p[2] + thick] for p in (a, b, c, d))
                    if side < 0:
                        self.quad(b2, a2, d2, c2, bkt, col, solid)
                        self.quad(a, b, c, d, 'teak', fascia)
                        self.quad(b, a, a2, b2, 'teak', fascia)
                    else:
                        self.quad(a2, b2, c2, d2, bkt, col, solid)
                        self.quad(b, a, d, c, 'teak', fascia)
                        self.quad(a, b, b2, a2, 'teak', fascia)
                    for ye in (ey0, ey1):
                        p, q = [xe, ye, ze], [xm, ye, z_ridge]
                        p2, q2 = [xe, ye, ze + thick], [xm, ye, z_ridge + thick]
                        self.quad(p, q, q2, p2, 'teak', fascia, double=True)
                self.box(xm - 0.09, ey0, z_ridge + thick - 0.04, xm + 0.09, ey1, z_ridge + thick + 0.07, bkt, col)

    def gable_wall(self, axis: str, fixed: float, a0: float, a1: float, z_eave: float, z_ridge: float, t: float,
                   bkt: str, col: str, solid: bool = True) -> None:
        """Triangular gable-end infill above the eave line (wall along `axis` at the fixed coordinate)."""
        am = (a0 + a1) / 2
        h0, h1 = fixed - t / 2, fixed + t / 2

        def P(a, d, z):
            return [a, d, z] if axis == 'x' else [d, a, z]
        f = [P(a0, h0, z_eave), P(a1, h0, z_eave), P(am, h0, z_ridge)]
        b = [P(a0, h1, z_eave), P(a1, h1, z_eave), P(am, h1, z_ridge)]
        pts = (f + [b[0], b[2], b[1]]) if axis == 'x' else ([f[0], f[2], f[1]] + b)
        self.tris(np.array(pts), bkt, col, solid)

    def hip_roof(self, x0, y0, x1, y1, z_eave, z_ridge, overhang: float = 0.6, bkt: str = 'roofClay',
                 col: str = '#b0613f', solid: bool = True) -> None:
        ex0, ey0, ex1, ey1 = x0 - overhang, y0 - overhang, x1 + overhang, y1 + overhang
        w, d = ex1 - ex0, ey1 - ey0
        inset = min(w, d) / 2
        if w >= d:
            r0, r1 = [ex0 + inset, (ey0 + ey1) / 2, z_ridge], [ex1 - inset, (ey0 + ey1) / 2, z_ridge]
        else:
            r0, r1 = [(ex0 + ex1) / 2, ey0 + inset, z_ridge], [(ex0 + ex1) / 2, ey1 - inset, z_ridge]
        c00, c10, c11, c01 = [ex0, ey0, z_eave], [ex1, ey0, z_eave], [ex1, ey1, z_eave], [ex0, ey1, z_eave]
        if w >= d:
            self.quad(c00, c10, r1, r0, bkt, col, solid)
            self.quad(c11, c01, r0, r1, bkt, col, solid)
            self.tris(np.array([c10, c11, r1, c01, c00, r0]), bkt, col, solid)
        else:
            self.quad(c10, c11, r1, r0, bkt, col, solid)
            self.quad(c01, c00, r0, r1, bkt, col, solid)
            self.tris(np.array([c00, c10, r0, c11, c01, r1]), bkt, col, solid)
        self.box(ex0, ey0, z_eave - 0.14, ex1, ey1, z_eave, 'limestone', '#e9e1d2')

    def chhatri(self, cx, cy, z0, r: float = 1.15, h: float = 2.35, col: str = '#f1ebe0', posts: int = 4,
                dome_col: str | None = None) -> None:
        """Rajput roof pavilion: slender columns, deep chajja eave, onion dome and brass kalash finial."""
        self.box(cx - r - 0.12, cy - r - 0.12, z0, cx + r + 0.12, cy + r + 0.12, z0 + 0.16, 'limestone', col, True)
        for i in range(posts):
            ang = math.pi / 4 + 2 * math.pi * i / posts
            px, py = cx + r * 0.96 * math.cos(ang) * math.sqrt(2) / 1.42, cy + r * 0.96 * math.sin(ang) * math.sqrt(2) / 1.42
            self.column(px, py, z0 + 0.16, z0 + h, 0.085, 'limestone', col, 'rajput', solid=True, segs=8)
        self.box(cx - r - 0.42, cy - r - 0.42, z0 + h, cx + r + 0.42, cy + r + 0.42, z0 + h + 0.08, 'limestone', col)
        self.box(cx - r - 0.10, cy - r - 0.10, z0 + h + 0.08, cx + r + 0.10, cy + r + 0.10, z0 + h + 0.26, 'limestone', col)
        self.cyl(cx, cy, z0 + h + 0.26, z0 + h + 0.40, r * 0.98, r * 0.92, 'limestone', col, 12, caps=False)
        self.dome(cx, cy, z0 + h + 0.40, r * 0.92, r * 0.95, 'limestone', dome_col or col, 12, 5, onion=0.16)
        self.cyl(cx, cy, z0 + h + 0.40 + r * 0.93, z0 + h + 0.62 + r * 0.93, 0.10, 0.035, 'brass', '#d2ad5c', 6)
        self.sphere(cx, cy, z0 + h + 0.70 + r * 0.93, 0.075, 'brass', '#d2ad5c', 6, 4)

    def pergola(self, x0, y0, x1, y1, z0, h: float = 2.5, col: str = '#6b4a2c', posts: bool = True,
                rafters_axis: str = 'y', spacing: float = 0.55) -> None:
        if posts:
            for px in (x0 + 0.09, x1 - 0.09):
                for py in (y0 + 0.09, y1 - 0.09):
                    self.box(px - 0.08, py - 0.08, z0, px + 0.08, py + 0.08, z0 + h, 'teak', col, True)
        if rafters_axis == 'y':
            self.box(x0 - 0.2, y0, z0 + h, x1 + 0.2, y0 + 0.14, z0 + h + 0.2, 'teak', col)
            self.box(x0 - 0.2, y1 - 0.14, z0 + h, x1 + 0.2, y1, z0 + h + 0.2, 'teak', col)
            n = max(2, int(round((x1 - x0) / spacing)))
            for i in range(n + 1):
                x = x0 + (x1 - x0) * i / n
                self.box(x - 0.035, y0 - 0.32, z0 + h + 0.2, x + 0.035, y1 + 0.32, z0 + h + 0.34, 'teak', col)
        else:
            self.box(x0, y0 - 0.2, z0 + h, x0 + 0.14, y1 + 0.2, z0 + h + 0.2, 'teak', col)
            self.box(x1 - 0.14, y0 - 0.2, z0 + h, x1, y1 + 0.2, z0 + h + 0.2, 'teak', col)
            n = max(2, int(round((y1 - y0) / spacing)))
            for i in range(n + 1):
                y = y0 + (y1 - y0) * i / n
                self.box(x0 - 0.32, y - 0.035, z0 + h + 0.2, x1 + 0.32, y + 0.035, z0 + h + 0.34, 'teak', col)

    # ---- water, lamps, garden ---------------------------------------------------------------------------
    def water_court(self, x0, y0, x1, y1, z: float, depth: float = 0.32, coping: str = '#e7dfd0', lotus: bool = True,
                    fountain: bool = False, tile: str = '#20749c') -> None:
        """Recessed reflecting pool with stone coping, glazed tile lining and floating lotus pads."""
        cw = 0.28
        self.box(x0, y0, z - depth, x1, y0 + cw, z + 0.06, 'limestone', coping, True)
        self.box(x0, y1 - cw, z - depth, x1, y1, z + 0.06, 'limestone', coping, True)
        self.box(x0, y0 + cw, z - depth, x0 + cw, y1 - cw, z + 0.06, 'limestone', coping, True)
        self.box(x1 - cw, y0 + cw, z - depth, x1, y1 - cw, z + 0.06, 'limestone', coping, True)
        self.box(x0 + cw, y0 + cw, z - depth - 0.05, x1 - cw, y1 - cw, z - depth, 'cobalt', tile, True)
        self.box(x0 + cw, y0 + cw, z - depth, x1 - cw, y1 - cw, z - 0.05, 'poolWater', '#16a0bc')
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        if fountain:
            self.cyl(cx, cy, z - depth, z + 0.34, 0.16, 0.12, 'limestone', coping, 8)
            self.cyl(cx, cy, z + 0.34, z + 0.44, 0.55, 0.62, 'limestone', coping, 12)
            self.cyl(cx, cy, z + 0.44, z + 0.80, 0.07, 0.05, 'brass', '#d2ad5c', 6)
            self.sphere(cx, cy, z + 0.86, 0.09, 'brass', '#d2ad5c', 6, 4)
        if lotus:
            p = self.world([cx, cy, z - 0.04])
            self.garden.append({'kind': 'lotus', 'u': float(p[0]), 'v': float(p[1]), 'w': float(p[2]),
                                'rx': round((x1 - x0) / 2 - cw - 0.25, 2), 'ry': round((y1 - y0) / 2 - cw - 0.25, 2)})

    def lamp(self, x, y, z, kind: str = 'sconce', col: str = '#2f3238') -> None:
        if kind == 'sconce':
            self.box(x - 0.05, y - 0.05, z - 0.05, x + 0.05, y + 0.05, z + 0.02, 'bronze', col)
            self.box(x - 0.075, y - 0.075, z - 0.30, x + 0.075, y + 0.075, z - 0.05, 'lampGlow', '#ffe8b6')
        elif kind == 'pendant':  # linen drum on a fine cord, open underneath
            self.leg(x, y, z - 0.55, z, 0.006, col, 'bronze')
            self.cyl(x, y, z - 0.86, z - 0.55, 0.19, 0.11, 'lampGlow', '#ffe8b6', 8, caps='bottom')
        elif kind == 'flush':  # shallow opal ceiling dish in a brass ring
            self.cyl(x, y, z - 0.075, z, 0.17, 0.23, 'lampGlow', '#fff0cf', 8, caps='bottom')
            self.cyl(x, y, z - 0.03, z, 0.25, 0.26, 'brass', '#c9a24f', 8, caps=False)
        elif kind == 'dome':  # brass dome pendant with a glowing underside (dining tables, islands)
            self.leg(x, y, z - 0.62, z, 0.006, '#c9a24f', 'brass')
            self.cyl(x, y, z - 0.80, z - 0.62, 0.20, 0.05, 'brass', '#c9a24f', 10, caps=False)
            self.cyl(x, y, z - 0.81, z - 0.80, 0.19, 0.19, 'lampGlow', '#ffe2a8', 10, caps='bottom')
        elif kind == 'lantern':  # hanging brass lantern
            self.box(x - 0.008, y - 0.008, z - 0.42, x + 0.008, y + 0.008, z, 'brass', '#c9a24f')
            self.cyl(x, y, z - 0.70, z - 0.42, 0.10, 0.10, 'lampGlow', '#ffdca0', 6)
            self.cyl(x, y, z - 0.42, z - 0.34, 0.12, 0.03, 'brass', '#c9a24f', 6)
            self.cyl(x, y, z - 0.74, z - 0.70, 0.06, 0.11, 'brass', '#c9a24f', 6)
        elif kind == 'bollard':
            self.cyl(x, y, z, z + 0.66, 0.06, 0.06, 'bronze', col, 6)
            self.cyl(x, y, z + 0.66, z + 0.86, 0.085, 0.085, 'lampGlow', '#ffe8b6', 6)
            self.cyl(x, y, z + 0.86, z + 0.90, 0.10, 0.10, 'bronze', col, 6)
        elif kind == 'globe':
            self.sphere(x, y, z, 0.15, 'lampGlow', '#ffe8b6', 8, 5)
        p = self.world([x, y, z])
        self.lamps.append([round(float(p[0]), 3), round(float(p[1]), 3), round(float(p[2]), 3)])
        if self._where == 'int':
            self.lamp_int.append(tuple(self.lamps[-1]))

    def plant(self, kind: str, x: float, y: float, z: float = 0.0, **kw: Any) -> None:
        p = self.world([x, y, z])
        self.garden.append({'kind': kind, 'u': round(float(p[0]), 3), 'v': round(float(p[1]), 3),
                            'w': round(float(p[2]), 3), **kw})

    def urn(self, x, y, z, col: str = '#e7dfd0', bkt: str = 'limestone', s: float = 1.0, plant: str | None = 'topiary') -> None:
        self.box(x - 0.24 * s, y - 0.24 * s, z, x + 0.24 * s, y + 0.24 * s, z + 0.30 * s, bkt, col, True)
        self.cyl(x, y, z + 0.30 * s, z + 0.44 * s, 0.10 * s, 0.14 * s, bkt, col, 8, caps=False)
        self.cyl(x, y, z + 0.44 * s, z + 0.82 * s, 0.14 * s, 0.30 * s, bkt, col, 10, caps=False)
        self.cyl(x, y, z + 0.82 * s, z + 0.88 * s, 0.33 * s, 0.33 * s, bkt, col, 10)
        if plant:
            self.plant(plant, x, y, z + 0.86 * s, s=round(0.55 * s, 2))

    # ---- interior dressing helpers ------------------------------------------------------------------
    def leg(self, x, y, z0, z1, r: float = 0.022, col: str = '#4a3120', bkt: str = 'teak', r1: float | None = None) -> None:
        """Square furniture leg / rod (r1 = foot half-width for a taper): an open four-sided prism."""
        self.cyl(x, y, z0, z1, (r if r1 is None else r1) * 1.4142, r * 1.4142, bkt, col, 4, caps=False, phase=math.pi / 4)

    def _surface_at(self, wx: float, wy: float, wz: float):
        best = None
        for s in self.surfaces:
            if s[0] <= wx <= s[2] and s[1] <= wy <= s[3] and -0.05 <= s[4] - wz <= 0.12 and (best is None or s[4] > best[4]):
                best = s
        return best

    def shade(self, x0, y0, x1, y1, strength: float = 0.46, spread: float = 0.22) -> None:
        """Soft contact shadow under a legged piece: a dark core feathering out into the exact colour of the
        floor finish or rug it stands on (nothing is drawn where no finished surface is registered)."""
        c = self.world([(x0 + x1) / 2, (y0 + y1) / 2, 0.0])
        s = self._surface_at(float(c[0]), float(c[1]), float(c[2]))
        if s is None:
            return
        sx0, sy0, sx1, sy1, sz, bkt, col = s
        dark = mix(col, '#17120e', strength)
        zz = sz + 0.004

        def ring(e):
            pts = [self.world(p) for p in ((x0 - e, y0 - e, 0), (x1 + e, y0 - e, 0), (x1 + e, y1 + e, 0), (x0 - e, y1 + e, 0))]
            return [[min(max(float(p[0]), sx0), sx1), min(max(float(p[1]), sy0), sy1), zz] for p in pts]
        inner, outer = ring(-0.02), ring(spread)
        m0, t0 = self._m, self._t
        self._m, self._t = np.eye(3), np.zeros(3)
        try:
            with self.layer('int'):
                self.ribbon(inner[:2], [inner[3], inner[2]], bkt, dark, dark, smooth=False)
                for i in range(4):
                    j = (i + 1) % 4
                    self.ribbon([outer[i], outer[j]], [inner[i], inner[j]], bkt, col, dark, smooth=False)
        finally:
            self._m, self._t = m0, t0

    def picture(self, cx, y, z0, w: float, h: float, tone: str = '#7c93a8', frame: str = '#4a3120',
                frame_bkt: str = 'teak') -> None:
        """Framed abstract canvas on a wall in the local plane y, facing +y: moulded frame, ivory mat and a
        painterly field built from per-corner colour gradients."""
        self.box(cx - w / 2, y, z0, cx + w / 2, y + 0.035, z0 + h, frame_bkt, frame, soft=0.25, skip='s')
        mw = min(0.09, w * 0.11)
        a0, a1, b0, b1 = cx - w / 2 + 0.035, cx + w / 2 - 0.035, z0 + 0.035, z0 + h - 0.035
        self.ribbon([(a0, y + 0.037, b0), (a1, y + 0.037, b0)], [(a0, y + 0.037, b1), (a1, y + 0.037, b1)],
                    'stucco', '#f3eee2', toward=(0, 1, 0), smooth=False)
        a0, a1, b0, b1 = a0 + mw, a1 - mw, b0 + mw, b1 - mw
        gold = '#c9a24f'
        pal = [[mix(tone, '#241f1b', 0.50), mix(tone, '#241f1b', 0.12), mix(tone, '#241f1b', 0.34)],
               [mix(tone, '#f6efe0', 0.10), mix(tone, '#f6efe0', 0.62), mix(tone, gold, 0.55)],
               [mix(tone, '#f6efe0', 0.80), mix(tone, '#f6efe0', 0.40), mix(tone, '#f6efe0', 0.15)]]
        xs = [a0, a0 + (a1 - a0) * 0.42, a1]
        zs = [b0, b0 + (b1 - b0) * 0.38, b1]
        for j in range(2):
            self.ribbon([(xs[i], y + 0.040, zs[j]) for i in range(3)], [(xs[i], y + 0.040, zs[j + 1]) for i in range(3)],
                        'fabric', pal[j], pal[j + 1], toward=(0, 1, 0), smooth=False)

    def mirror(self, cx, y, z0, w: float, h: float, frame: str = '#c9a24f') -> None:
        """Brass-framed wall mirror in the local plane y, facing +y."""
        self.box(cx - w / 2, y, z0, cx + w / 2, y + 0.03, z0 + h, 'brass', frame, soft=0.3, skip='s')
        a0, a1 = cx - w / 2 + 0.04, cx + w / 2 - 0.04
        self.ribbon([(a0, y + 0.032, z0 + 0.04), (a1, y + 0.032, z0 + 0.04)], [(a0, y + 0.032, z0 + h - 0.04), (a1, y + 0.032, z0 + h - 0.04)],
                    'bronze', '#aab6bc', '#dfe7ea', toward=(0, 1, 0), smooth=False)

    def drapes(self, horiz: bool, fixed: float, lo: float, hi: float, z_floor: float, head: float, side: float,
               col: str | None = None, lim: tuple[float, float] | None = None, full: bool = True) -> None:
        """Curtains on the room side of a window (side = +1 / -1 across the wall): gathered full-length
        drapes with soft pleats on a brass pole, or a roman blind over small / high windows."""
        col = col or self.drape or '#e9e1d0'
        lim = lim or (lo - 1.0, hi + 1.0)

        def P(a, d, z):
            return [a, fixed + side * d, z] if horiz else [fixed + side * d, a, z]
        tw = (0, side, 0) if horiz else (side, 0, 0)
        with self.layer('int'):
            if not full:
                zt, zb = head + 0.10, head - 0.34
                a0, a1 = lo - 0.05, hi + 0.05
                self.ribbon([P(a0, 0.035, zb), P(a1, 0.035, zb)], [P(a0, 0.035, zt), P(a1, 0.035, zt)], 'fabric',
                            mix(col, '#2b2622', 0.10), col, toward=tw, smooth=False)
                self.ribbon([P(a0, 0.0, zb), P(a1, 0.0, zb)], [P(a0, 0.035, zb), P(a1, 0.035, zb)], 'fabric',
                            mix(col, '#2b2622', 0.22), toward=(0, 0, -1), smooth=False)
                return
            zt, zb = head + 0.17, z_floor + 0.02
            pw = min(0.46, max(0.26, (hi - lo) * 0.24))
            for a0, a1 in ((max(lim[0] + 0.04, lo - pw + 0.10), lo + 0.10), (hi - 0.10, min(lim[1] - 0.04, hi + pw - 0.10))):
                if a1 - a0 < 0.12:
                    continue
                prof = [(a0 + (a1 - a0) * i / 4, 0.045 + (0.055 if i % 2 else 0.0)) for i in range(5)]
                self.ribbon([P(a, d, zb) for a, d in prof], [P(a, d, zt) for a, d in prof], 'fabric',
                            mix(col, '#2b2622', 0.16), col, toward=tw)
            r0, r1 = max(lim[0] + 0.02, lo - pw), min(lim[1] - 0.02, hi + pw)
            zr = head + 0.19
            self.ribbon([P(r0, 0.115, zr - 0.018), P(r1, 0.115, zr - 0.018)], [P(r0, 0.115, zr + 0.018), P(r1, 0.115, zr + 0.018)],
                        'brass', self.drape_rod, toward=tw, smooth=False)
            self.ribbon([P(r0, 0.08, zr - 0.018), P(r1, 0.08, zr - 0.018)], [P(r0, 0.115, zr - 0.018), P(r1, 0.115, zr - 0.018)],
                        'brass', self.drape_rod, toward=(0, 0, -1), smooth=False)

    # ---- furniture (interior layer) ------------------------------------------------------------------
    def bed(self, x, y, z, yaw: float = 0.0, w: float = 1.8, l: float = 2.05, linen: str = '#efe9dd',
            accent: str = '#7c93a8', wood: str = '#6b4526', bench: bool = False, stands: str = 'lr') -> None:
        """Dressed bed (head at local y = 0, foot towards +y): upholstered headboard, duvet with a turned-back
        fold, pillows, throw, bedside tables with glowing lamps and an optional bench at the foot."""
        with self.layer('int'), self.at(x, y, z, yaw):
            self.box(-w / 2 + 0.05, 0.04, 0, w / 2 - 0.05, l - 0.05, 0.10, 'teak', '#33251b', skip='tb')
            self.box(-w / 2 - 0.05, -0.04, 0.10, w / 2 + 0.05, l + 0.02, 0.30, 'teak', wood, soft=0.18)
            self.box(-w / 2, 0, 0.30, w / 2, l - 0.03, 0.50, 'fabric', '#f4efe6', soft=0.5, skip='b')
            self.box(-w / 2 - 0.03, l * 0.30, 0.36, w / 2 + 0.03, l - 0.01, 0.56, 'fabric', linen, soft=0.6, skip='b')
            self.box(-w / 2 - 0.035, l * 0.30 - 0.03, 0.50, w / 2 + 0.035, l * 0.30 + 0.22, 0.585, 'fabric', mix(linen, '#ffffff', 0.35), soft=0.7, skip='b')
            self.box(-w / 2 - 0.04, l * 0.70, 0.40, w / 2 + 0.04, l * 0.90, 0.578, 'fabric', accent, soft=0.6, skip='b')
            self.box(-w / 2 - 0.10, -0.13, 0, w / 2 + 0.10, -0.04, 1.24, 'teak', wood, soft=0.15, skip='b')
            self.box(-w / 2 + 0.03, -0.05, 0.50, w / 2 - 0.03, 0.025, 1.16, 'fabric', mix(accent, '#efe6d6', 0.45), soft=0.6, skip='bs')
            for sx in (-1, 1):
                self.box(sx * w / 4 - 0.34, 0.07, 0.50, sx * w / 4 + 0.34, 0.47, 0.64, 'fabric', '#faf6ee', soft=0.8, skip='b')
                self.box(sx * w / 4 - 0.30, 0.03, 0.56, sx * w / 4 + 0.30, 0.15, 0.96, 'fabric', mix(linen, '#ffffff', 0.2), soft=0.85)
                if ('l' if sx < 0 else 'r') not in stands:
                    continue
                nx = sx * (w / 2 + 0.36)
                self.box(nx - 0.23, 0.0, 0.14, nx + 0.23, 0.42, 0.52, 'teak', wood, soft=0.15, skip='s')
                self.box(nx - 0.19, 0.42, 0.325, nx + 0.19, 0.424, 0.335, 'bronze', '#2a2c2f', skip='btsew')
                for lx in (-0.19, 0.19):
                    self.leg(nx + lx, 0.21, 0.0, 0.14, 0.016, wood, r1=0.011)
                self.cyl(nx, 0.21, 0.52, 0.72, 0.05, 0.03, 'brass', '#c9a24f', 6, caps=False)
                self.cyl(nx, 0.21, 0.72, 0.96, 0.14, 0.095, 'lampGlow', '#ffe8b6', 8, caps='top')
            with self.at(0.06, 0.50, 0.56, 0.22):
                self.box(-0.22, -0.06, 0.0, 0.22, 0.06, 0.30, 'fabric', accent, soft=0.85)
            side = w / 2 + (0.62 if stands else 0.10)
            self.block(-side, -0.13, side, 0.44, 1.0)
            self.block(-w / 2 - 0.05, 0.0, w / 2 + 0.05, l + 0.02, 0.56)
            if bench:
                self.box(-w / 2 + 0.18, l + 0.14, 0.30, w / 2 - 0.18, l + 0.54, 0.45, 'fabric', mix(accent, linen, 0.55), soft=0.6)
                for sx in (-1, 1):
                    for by in (l + 0.19, l + 0.49):
                        self.leg(sx * (w / 2 - 0.24), by, 0.0, 0.30, 0.018, wood, r1=0.012)
                self.block(-w / 2 + 0.18, l + 0.14, w / 2 - 0.18, l + 0.54, 0.45)

    def sofa(self, x, y, z, yaw: float = 0.0, w: float = 2.3, d: float = 0.92, fabric: str = '#d9cfbd',
             cushion: str = '#8b9d7a', l_return: float = 0.0) -> None:
        """Upholstered sofa (back along local y = 0, seat towards +y) with loose seat / back cushions."""
        arm = 0.20
        with self.layer('int'), self.at(x, y, z, yaw):
            self.box(-w / 2 + 0.07, 0.07, 0, w / 2 - 0.07, d - 0.07, 0.09, 'teak', '#33251b', skip='tb')
            self.box(-w / 2, 0, 0.09, w / 2, d, 0.32, 'fabric', fabric, soft=0.3, skip='t')
            for sx in (-1, 1):
                ext = l_return if (sx > 0 and l_return > 0) else 0.0
                xa, xb = sorted((sx * w / 2, sx * (w / 2 - arm)))
                self.box(xa, 0, 0.30, xb, d + ext, 0.62, 'fabric', fabric, soft=0.55, skip='b')
            self.box(-w / 2 + arm, 0, 0.30, w / 2 - arm, 0.20, 0.80, 'fabric', fabric, soft=0.45, skip='b')
            n = max(2, int(round((w - 2 * arm) / 0.78)))
            cw = (w - 2 * arm) / n
            pale = mix(fabric, '#ffffff', 0.10)
            for i in range(n):
                c0 = -w / 2 + arm + i * cw
                self.box(c0 + 0.012, 0.20, 0.32, c0 + cw - 0.012, d + 0.02, 0.47, 'fabric', pale, soft=0.6, skip='b')
                self.box(c0 + 0.02, 0.17, 0.45, c0 + cw - 0.02, 0.36, 0.84, 'fabric', pale, soft=0.65, skip='b')
            for sx, col in ((-1, cushion), (1, mix(cushion, '#f1e8d8', 0.45))):
                with self.at(sx * (w / 2 - arm - 0.25), 0.43, 0.47, -sx * 0.32):
                    self.box(-0.20, -0.07, 0.0, 0.20, 0.07, 0.36, 'fabric', col, soft=0.85)
            if l_return > 0:
                self.box(w / 2 - d + 0.07, d, 0, w / 2 - 0.07, d + l_return - 0.07, 0.09, 'teak', '#33251b', skip='tb')
                self.box(w / 2 - d, d, 0.09, w / 2 - arm, d + l_return, 0.32, 'fabric', fabric, soft=0.3, skip='t')
                self.box(w / 2 - d + 0.012, d + 0.02, 0.32, w / 2 - arm - 0.012, d + l_return + 0.02, 0.47, 'fabric', pale, soft=0.6, skip='b')
                self.block(w / 2 - d, d, w / 2, d + l_return, 0.62)
            self.block(-w / 2, 0, w / 2, d, 0.82)

    def armchair(self, x, y, z, yaw: float = 0.0, fabric: str = '#c9b79a') -> None:
        with self.layer('int'), self.at(x, y, z, yaw):
            self.box(-0.34, 0.07, 0, 0.34, 0.75, 0.13, 'teak', '#33251b', skip='tb')
            self.box(-0.41, 0, 0.13, 0.41, 0.82, 0.34, 'fabric', fabric, soft=0.35, skip='t')
            for sx in (-1, 1):
                xa, xb = sorted((sx * 0.41, sx * 0.27))
                self.box(xa, 0, 0.32, xb, 0.80, 0.60, 'fabric', fabric, soft=0.6, skip='b')
            self.box(-0.27, 0, 0.32, 0.27, 0.20, 0.86, 'fabric', fabric, soft=0.55, skip='b')
            self.box(-0.265, 0.19, 0.34, 0.265, 0.84, 0.48, 'fabric', mix(fabric, '#ffffff', 0.10), soft=0.65, skip='b')
            self.box(-0.20, 0.20, 0.48, 0.20, 0.32, 0.74, 'fabric', mix(fabric, '#f6efe0', 0.45), soft=0.85)
            self.block(-0.41, 0, 0.41, 0.82, 0.84)

    def table(self, x, y, z, w: float, d: float, h: float = 0.75, top: str = '#6b4526', top_bkt: str = 'teak',
              legs: str = '#4a3120', round_top: bool = False, decor: bool = True, bare: bool = False) -> None:
        """Table: round pedestal, legged (coffee / dining) or, from counter height up, a solid island block.
        Low tables are dressed with books and a bowl; `bare` leaves collider, shadow and dressing to the caller."""
        with self.layer('int'), self.at(x, y, z):
            if round_top:
                self.cyl(0, 0, h - 0.045, h, w / 2 - 0.012, w / 2, top_bkt, top, 16)
                self.cyl(0, 0, 0.03, h - 0.045, 0.10, 0.055, 'teak', legs, 8, caps=False)
                self.cyl(0, 0, 0, 0.03, 0.30, 0.26, 'teak', legs, 10, caps='top')
                if not bare:
                    self.block(-w * 0.36, -w * 0.36, w * 0.36, w * 0.36, h)
                    self.shade(-w * 0.30, -w * 0.30, w * 0.30, w * 0.30)
                if decor and not bare and h < 0.6:
                    self.cyl(0, 0, h, h + 0.06, 0.06, 0.11, 'brass', '#c9a24f', 8, caps=False)
                return
            self.box(-w / 2, -d / 2, h - 0.045, w / 2, d / 2, h, top_bkt, top, soft=0.14)
            if h >= 0.8:
                self.box(-w / 2 + 0.10, -d / 2 + 0.10, 0, w / 2 - 0.10, d / 2 - 0.10, 0.10, 'bronze', '#3a3d42', skip='tb')
                self.box(-w / 2 + 0.05, -d / 2 + 0.05, 0.10, w / 2 - 0.05, d / 2 - 0.05, h - 0.045, 'teak', '#7a5632', skip='tb')
                if decor:
                    self.cyl(0, 0, h, h + 0.07, 0.09, 0.15, 'limestone', '#f4f1ea', 8, caps=False)
                    for i, fc in enumerate(('#c9803f', '#b4553f', '#c9a24f')):
                        a = 2.1 * i
                        self.sphere(0.05 * math.cos(a), 0.05 * math.sin(a), h + 0.085, 0.045, 'fabric', fc, 5, 3)
                if not bare:
                    self.block(-w / 2, -d / 2, w / 2, d / 2, h)
                return
            self.box(-w / 2 + 0.06, -d / 2 + 0.06, h - 0.105, w / 2 - 0.06, d / 2 - 0.06, h - 0.045, 'teak', legs, skip='tb')
            for sx in (-1, 1):
                for sy in (-1, 1):
                    self.leg(sx * (w / 2 - 0.085), sy * (d / 2 - 0.085), 0.0, h - 0.045, 0.028, legs, r1=0.018)
            if bare:
                return
            if decor and h < 0.6:
                s = min(w, d)
                self.box(-s * 0.36, -s * 0.16, h, -s * 0.36 + 0.26, -s * 0.16 + 0.19, h + 0.03, 'fabric', '#3f5d73', skip='b')
                self.box(-s * 0.36 + 0.02, -s * 0.16 + 0.015, h + 0.03, -s * 0.36 + 0.23, -s * 0.16 + 0.17, h + 0.055, 'fabric', '#e8dfc8', skip='b')
                self.cyl(s * 0.22, s * 0.08, h, h + 0.07, 0.065, 0.12, 'brass', '#c9a24f', 8, caps=False)
            self.block(-w / 2, -d / 2, w / 2, d / 2, h)
            self.shade(-w / 2 + 0.05, -d / 2 + 0.05, w / 2 - 0.05, d / 2 - 0.05)

    def chair(self, x, y, z, yaw: float = 0.0, wood: str = '#6b4526', seat: str = '#d8ccb6') -> None:
        """Upholstered dining / desk chair facing local +y."""
        with self.layer('int'), self.at(x, y, z, yaw):
            for sx in (-1, 1):
                self.leg(sx * 0.19, 0.19, 0.0, 0.43, 0.02, wood, r1=0.013)
                self.cyl(sx * 0.19, -0.215, 0.0, 0.95, 0.0184, 0.0283, 'teak', wood, 4, caps=False, phase=math.pi / 4)
            self.box(-0.23, -0.22, 0.42, 0.23, 0.24, 0.49, 'fabric', seat, soft=0.55, skip='b')
            self.box(-0.185, -0.235, 0.58, 0.185, -0.19, 0.97, 'fabric', mix(seat, '#2b2622', 0.06), soft=0.6, skip='b')

    def dining(self, x, y, z, seats: int = 6, along: str = 'x', top: str = '#6b4526', seat: str = '#d8ccb6',
               dressed: bool = True) -> None:
        length = 0.62 * (seats // 2) + 0.5
        yaw = 0.0 if along == 'x' else math.pi / 2
        with self.at(x, y, z, yaw):
            self.table(0, 0, 0, length, 1.0, top=top, bare=True)
            per = seats // 2
            for i in range(per):
                cx = -length / 2 + 0.25 + (length - 0.5) * (i + 0.5) / per
                self.chair(cx, -0.72, 0, 0.0, seat=seat)
                self.chair(cx, 0.72, 0, math.pi, seat=seat)
            with self.layer('int'):
                if dressed:
                    self.box(-length / 2 + 0.22, -0.17, 0.75, length / 2 - 0.22, 0.17, 0.756, 'fabric', '#e9dfca', skip='b')
                    self.cyl(0, 0, 0.756, 0.86, 0.045, 0.085, 'brass', '#c9a24f', 8, caps=False)
                    self.cyl(0, 0, 0.86, 0.97, 0.085, 0.04, 'brass', '#c9a24f', 8, caps=False)
                    self.sphere(0, 0, 1.07, 0.15, 'fabric', '#c96a5a', 6, 3, sz=0.8)
                    for sx in (-1, 1):
                        self.cyl(sx * 0.62, 0, 0.756, 0.80, 0.07, 0.12, 'limestone', '#f4f1ea', 8, caps=False)
                self.block(-length / 2 - 0.04, -0.97, length / 2 + 0.04, 0.97, 0.92)
                self.shade(-length / 2 + 0.12, -0.42, length / 2 - 0.12, 0.42, spread=0.42)

    def stool(self, x, y, z, seat: str = '#7a5632', h: float = 0.68) -> None:
        """Counter stool: bronze disc base, slim stem with a foot ring and an upholstered seat."""
        with self.layer('int'):
            self.cyl(x, y, z, z + 0.025, 0.19, 0.17, 'bronze', '#3a3d42', 10, caps='top')
            self.leg(x, y, z + 0.025, z + h - 0.06, 0.02, '#3a3d42', 'bronze')
            self.cyl(x, y, z + h - 0.06, z + h, 0.165, 0.18, 'fabric', seat, 10, caps='top')

    def kitchen(self, x0, y0, z, length: float, along: str = 'x', flip: int = 1, counter: str = '#e9e6df',
                front: str = '#56705c', island: bool = True) -> None:
        """Wall run of base + tall units with stone counter, splashback, hob, sink and a breakfast island."""
        yaw = 0.0 if along == 'x' else math.pi / 2
        with self.layer('int'), self.at(x0, y0, z, yaw):
            f = float(flip)
            ya, yb = sorted((0.0, f * 0.62))
            fr = 'n' if f > 0 else 's'
            only = ''.join(c for c in 'btsnew' if c != fr)
            back = 's' if f > 0 else 'n'
            self.box(0, ya, 0.10, length - 0.72, yb, 0.86, 'cobalt', front, soft=0.08, skip='tb' + back)
            self.box(0, min(ya, yb) + 0.05, 0, length - 0.72, max(ya, yb) - 0.05, 0.10, 'bronze', '#3a3d42', skip='tb')
            self.box(-0.02, min(ya, yb) - 0.02, 0.86, length - 0.70, max(ya, yb) + 0.02, 0.90, 'limestone', counter, soft=0.12, skip='b')
            sa, sb = sorted((f * 0.005, f * 0.02))
            self.box(0.0, sa, 0.90, length - 0.72, sb, 1.48, 'limestone', mix(counter, '#ffffff', 0.3), skip=only)       # splashback
            wa, wb = sorted((0.0, f * 0.36))
            self.box(0.0, wa, 1.48, length - 0.72, wb, 2.20, 'cobalt', front, soft=0.08, skip=back)
            ga, gb = sorted((f * 0.30, f * 0.345))
            self.box(0.04, ga, 1.462, length - 0.78, gb, 1.48, 'lampGlow', '#ffe6b0', skip='t')                    # under-cabinet light
            self.box(length - 0.72, ya, 0.0, length, yb, 2.20, 'bronze', '#aeb3b6', soft=0.1, skip='b' + back)       # tall fridge / oven tower
            ha, hb = sorted((f * 0.62, f * 0.64))
            self.box(length - 0.66, ha, 0.9, length - 0.63, hb, 1.7, 'bronze', '#5a5e62', skip=back)
            self.box(length * 0.30, f * 0.12, 0.90, length * 0.30 + 0.62, f * 0.50, 0.912, 'bronze', '#1e2023', skip='b')
            self.box(length * 0.62, f * 0.12, 0.895, length * 0.62 + 0.55, f * 0.50, 0.905, 'bronze', '#b9bec1', skip='b')
            self.leg(length * 0.62 + 0.27, f * 0.10, 0.90, 1.16, 0.013, '#c8cdd0', 'bronze')
            self.box(length * 0.30 - 0.05, wa, 1.42, length * 0.30 + 0.67, f * 0.44, 1.50, 'bronze', '#aeb3b6', skip=back)
            n = max(2, int(round((length - 0.72) / 0.6)))
            for i in range(1, n):
                a = (length - 0.72) * i / n
                self.box(a - 0.004, f * 0.62 - 0.004 * f, 0.12, a + 0.004, f * 0.623, 0.84, 'bronze', '#2a2c2f', skip=only)
                wa2, wb2 = sorted((f * 0.36 - 0.004 * f, f * 0.363))
                self.box(a - 0.004, wa2, 1.50, a + 0.004, wb2, 2.18, 'bronze', '#2a2c2f', skip=only)
            self.cyl(length * 0.10, f * 0.30, 0.90, 1.10, 0.05, 0.06, 'brass', '#c9a24f', 8, caps='top')            # canister, board
            self.box(length * 0.16, f * 0.14, 0.90, length * 0.16 + 0.34, f * 0.40, 0.925, 'teak', '#8a6238', skip='b')
            self.block(0, ya, length, yb, 2.2)
            if island:
                ia, ib = sorted((f * 1.75, f * 2.60))
                self.box(length * 0.16 + 0.06, ia + 0.06, 0, length * 0.78 - 0.06, ib - 0.06, 0.10, 'bronze', '#3a3d42', skip='tb')
                self.box(length * 0.16, ia, 0.10, length * 0.78, ib, 0.86, 'teak', '#7a5632', soft=0.08, skip='tb')
                self.box(length * 0.16 - 0.06, min(ia, ib) - 0.14, 0.86, length * 0.78 + 0.06, max(ia, ib) + 0.06, 0.91, 'limestone', counter, soft=0.14)
                mid = (ia + ib) / 2
                self.cyl(length * 0.62, mid, 0.91, 0.98, 0.09, 0.15, 'limestone', '#f4f1ea', 8, caps=False)
                for i, fc in enumerate(('#c9803f', '#b4553f', '#c9a24f')):
                    self.sphere(length * 0.62 + 0.05 * math.cos(2.1 * i), mid + 0.05 * math.sin(2.1 * i), 0.995, 0.045, 'fabric', fc, 5, 3)
                for i in range(3):
                    sx = length * 0.26 + i * 0.62
                    self.stool(sx, f * 3.00, 0)
                    self.leg(sx, mid, 2.14, 3.15, 0.006, '#3a3d42', 'bronze')
                    self.cyl(sx, mid, 1.90, 2.14, 0.15, 0.06, 'lampGlow', '#ffe8b6', 8, caps='bottom')
                sa2, sb2 = sorted((ia - 0.14 * f, f * 3.17))
                self.block(length * 0.16 - 0.06, sa2, length * 0.78 + 0.06, sb2, 0.91)

    def wardrobe(self, x0, y0, z, length: float, along: str = 'x', flip: int = 1, col: str = '#e9e2d3') -> None:
        yaw = 0.0 if along == 'x' else math.pi / 2
        with self.layer('int'), self.at(x0, y0, z, yaw):
            f = float(flip)
            ya, yb = sorted((0.0, f * 0.60))
            fr = 'n' if f > 0 else 's'
            back = 's' if f > 0 else 'n'
            only = ''.join(c for c in 'btsnew' if c != fr)
            pa, pb = sorted((0.0, f * 0.54))
            self.box(0.02, pa, 0, length - 0.02, pb, 0.08, 'bronze', '#3a3d42', skip='tb' + back)
            self.box(0, ya, 0.08, length, yb, 2.33, 'stucco', col, soft=0.06, skip='b' + back)
            ca, cb = sorted((0.0, f * 0.63))
            self.box(-0.02, ca, 2.33, length + 0.02, cb, 2.38, 'stucco', mix(col, '#2b2622', 0.10), skip='b' + back)
            n = max(2, int(round(length / 0.55)))
            for i in range(1, n):
                a = length * i / n
                ga, gb = sorted((f * 0.60 - 0.002 * f, f * 0.604))
                self.box(a - 0.006, ga, 0.10, a + 0.006, gb, 2.31, 'bronze', '#8d8472', skip=only)
                for dx in ((-0.045,) if i % 2 else (0.045,)):
                    self.leg(a + dx, f * 0.615, 0.98, 1.26, 0.008, '#c9a24f', 'brass')
            self.block(0, ya, length, yb, 2.35)

    def shelf(self, x0, y0, z, length: float, along: str = 'x', flip: int = 1, h: float = 2.1, wood: str = '#6b4526') -> None:
        """Open bookcase against a wall: dark back panel, shelves, rows of books and a few vases."""
        yaw = 0.0 if along == 'x' else math.pi / 2
        books = ('#8c4a3c', '#3f5d73', '#c9a24f', '#55704e', '#e8dfc8', '#7a5a86', '#b4553f', '#d9cfbd')
        with self.layer('int'), self.at(x0, y0, z, yaw):
            f = float(flip)
            ya, yb = sorted((0.0, f * 0.32))
            fr = 'n' if f > 0 else 's'
            back = 's' if f > 0 else 'n'
            only = ''.join(c for c in 'btsnew' if c != fr)
            ba, bb = sorted((0.0, f * 0.012))
            self.box(0.04, ba, 0.04, length - 0.04, bb, h, 'teak', mix(wood, '#17120e', 0.35), skip=only)
            self.box(0, ya, 0, 0.04, yb, h, 'teak', wood, skip='b' + back)
            self.box(length - 0.04, ya, 0, length, yb, h, 'teak', wood, skip='b' + back)
            rows = max(1, int(h / 0.42))
            for r in range(rows + 1):
                zz = r * (h - 0.04) / rows
                self.box(0.04, ya, zz, length - 0.04, yb, zz + 0.04, 'teak', wood, skip='ew' + back)
                if r < rows:
                    cx = 0.08
                    k = r * 3
                    first = True
                    while cx < length - 0.30:
                        if k % 6 == 5 and cx < length - 0.6:        # a vase or a lying stack breaks the run
                            if k % 4 == 1:
                                self.cyl(cx + 0.14, f * 0.17, zz + 0.04, zz + 0.20, 0.045, 0.085, 'cobalt', '#2f6f8f', 6, caps=False)
                                self.cyl(cx + 0.14, f * 0.17, zz + 0.20, zz + 0.27, 0.085, 0.035, 'cobalt', '#2f6f8f', 6, caps=False)
                            else:
                                d0, d1 = sorted((f * 0.06, f * 0.26))
                                self.box(cx + 0.02, d0, zz + 0.04, cx + 0.28, d1, zz + 0.10, 'fabric', books[(k + 2) % len(books)], skip='b' + back)
                                self.cyl(cx + 0.15, f * 0.16, zz + 0.10, zz + 0.17, 0.05, 0.08, 'brass', '#c9a24f', 6, caps=False)
                            cx += 0.34
                            first = True
                            k += 1
                            continue
                        bw = 0.16 + 0.09 * ((k * 7 + r * 3) % 4)
                        bh = 0.23 + 0.035 * ((k * 5 + r) % 3)
                        d0, d1 = sorted((f * 0.05, f * 0.26 - 0.015 * f * (k % 2)))
                        self.box(cx, d0, zz + 0.04, cx + bw, d1, zz + 0.04 + bh, 'fabric', books[(k + r) % len(books)],
                                 skip='b' + back + ('' if first else 'w'))
                        cx += bw
                        first = False
                        k += 1
            self.block(0, ya, length, yb, h)

    def desk(self, x, y, z, yaw: float = 0.0, w: float = 1.5) -> None:
        """Writing desk with a drawer pedestal, chair, glowing lamp, closed laptop and books."""
        with self.at(x, y, z, yaw):
            with self.layer('int'):
                self.box(-w / 2, -0.34, 0.715, w / 2, 0.34, 0.76, 'teak', '#6b4526', soft=0.14)
                self.box(-w / 2 + 0.04, -0.30, 0.10, -w / 2 + 0.46, 0.30, 0.715, 'teak', '#5a3a22', skip='tb')
                for dz in (0.32, 0.52):
                    self.box(-w / 2 + 0.07, -0.304, dz, -w / 2 + 0.43, -0.30, dz + 0.008, 'bronze', '#2a2c2f', skip='btnew')
                for sy in (-1, 1):
                    self.leg(-w / 2 + 0.07, sy * 0.27, 0.0, 0.10, 0.02, '#4a3120')
                    self.leg(w / 2 - 0.07, sy * 0.28, 0.0, 0.715, 0.026, '#4a3120', r1=0.017)
                lx = w / 2 - 0.22
                self.cyl(lx, 0.14, 0.76, 0.78, 0.085, 0.07, 'brass', '#c9a24f', 8, caps='top')
                self.leg(lx, 0.14, 0.78, 1.14, 0.008, '#c9a24f', 'brass')
                self.cyl(lx, 0.14, 1.10, 1.30, 0.14, 0.08, 'lampGlow', '#ffe8b6', 8, caps='top')
                self.box(-0.20, -0.16, 0.76, 0.14, 0.08, 0.776, 'bronze', '#b9bec1', skip='b')
                self.box(-w / 2 + 0.10, 0.04, 0.76, -w / 2 + 0.36, 0.24, 0.80, 'fabric', '#8c4a3c', skip='b')
                self.box(-w / 2 + 0.12, 0.06, 0.80, -w / 2 + 0.33, 0.22, 0.83, 'fabric', '#e8dfc8', skip='b')
                self.block(-w / 2, -0.34, w / 2, 0.34, 0.78)
                self.block(-0.24, -0.86, 0.24, -0.40, 0.9)
                self.shade(-w / 2 + 0.05, -0.30, w / 2 - 0.05, 0.30)
            self.chair(0, -0.62, 0, 0.0)

    def rug(self, x0, y0, x1, y1, z, col: str = '#b88a6a', border: str = '#efe6d4') -> None:
        """Hand-knotted rug: pale border, coloured field and a fine inner outline (top faces only)."""
        with self.layer('int'):
            def flat(a0, b0, a1, b1, zz, c):
                self.ribbon([(a0, b0, zz), (a1, b0, zz)], [(a0, b1, zz), (a1, b1, zz)], 'fabric', c, smooth=False)
            flat(x0, y0, x1, y1, z + 0.004, border)
            flat(x0 + 0.16, y0 + 0.16, x1 - 0.16, y1 - 0.16, z + 0.008, col)
            if min(x1 - x0, y1 - y0) > 1.5:
                line = mix(col, border, 0.55)
                e, t = 0.40, 0.05
                for a0, b0, a1, b1 in ((x0 + e, y0 + e, x1 - e, y0 + e + t), (x0 + e, y1 - e - t, x1 - e, y1 - e),
                                       (x0 + e, y0 + e + t, x0 + e + t, y1 - e - t), (x1 - e - t, y0 + e + t, x1 - e, y1 - e - t)):
                    flat(a0, b0, a1, b1, z + 0.010, line)
        p, q = self.world([x0 + 0.16, y0 + 0.16, z + 0.008]), self.world([x1 - 0.16, y1 - 0.16, z + 0.008])
        self.surfaces.append((min(p[0], q[0]), min(p[1], q[1]), max(p[0], q[0]), max(p[1], q[1]), float(p[2]) + 0.003, 'fabric', col))

    def floor_finish(self, x0, y0, x1, y1, z, bkt: str = 'limestone', col: str = '#e9e2d2', edge: float = 0.2) -> None:
        """Finished floor for one room. The outer half metre darkens towards the walls (baked contact
        shading where floor meets wall); edge = 0 lays a plain inset panel."""
        zt = z + 0.008
        if bkt == 'limestone' and self.stone_deepen > 0:
            col = mix(col, '#9a8566', self.stone_deepen)
        with self.layer('int'):
            if edge > 0.0:
                if bkt in ('limestone', 'jaisalmer') and self.tile > 0:
                    self.joints(x0, y0, x1, y1, zt, self.tile, self.tile, bkt, mix(col, '#3a2e22', 0.30))
                elif bkt == 'teak' and self.board > 0:
                    along_x = (x1 - x0) >= (y1 - y0)
                    self.joints(x0, y0, x1, y1, zt, 0.0 if along_x else self.board, self.board if along_x else 0.0,
                                bkt, mix(col, '#1c140d', 0.38), w=0.006)
            if edge <= 0.0 or min(x1 - x0, y1 - y0) < 1.2:
                self.ribbon([(x0, y0, zt), (x1, y0, zt)], [(x0, y1, zt), (x1, y1, zt)], bkt, col, smooth=False)
            else:
                m = min(0.55, (x1 - x0) / 4, (y1 - y0) / 4)
                xs, ys = [x0, x0 + m, x1 - m, x1], [y0, y0 + m, y1 - m, y1]
                dark = mix(col, '#17120e', edge)
                pts: list[list[float]] = []
                cols: list[str] = []

                def c(i, j):
                    return col if (i in (1, 2) and j in (1, 2)) else dark
                for i in range(3):
                    for j in range(3):
                        a, b, cc, d = (i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)
                        order = (a, b, d, b, cc, d) if (i, j) in ((0, 2), (2, 0)) else (a, b, cc, a, cc, d)
                        for (u, v) in order:
                            pts.append([xs[u], ys[v], zt])
                            cols.append(c(u, v))
                self.tris(np.array(pts), bkt, None, cols=cols)
        p, q = self.world([x0, y0, zt]), self.world([x1, y1, zt])
        self.surfaces.append((min(p[0], q[0]), min(p[1], q[1]), max(p[0], q[0]), max(p[1], q[1]), float(p[2]), bkt, col))

    def joints(self, x0, y0, x1, y1, z, sx: float, sy: float, bkt: str, col: str, w: float = 0.01) -> None:
        """Grout lines / board seams over a floor: lines every sx along x and every sy along y (0 = none),
        centred on the room so the cut tiles at the walls match."""
        zz = z + 0.0015

        def lines(a0, a1, step):
            if step <= 0 or a1 - a0 < 2 * step:
                return []
            n = int((a1 - a0) / step)
            off = a0 + ((a1 - a0) - n * step) / 2
            return [off + i * step for i in range(0 if off - a0 > 0.08 else 1, n + 1) if a0 + 0.08 < off + i * step < a1 - 0.08]
        for xv in lines(x0, x1, sx):
            self.ribbon([(xv - w / 2, y0, zz), (xv + w / 2, y0, zz)], [(xv - w / 2, y1, zz), (xv + w / 2, y1, zz)], bkt, col, smooth=False)
        for yv in lines(y0, y1, sy):
            self.ribbon([(x0, yv - w / 2, zz), (x1, yv - w / 2, zz)], [(x0, yv + w / 2, zz), (x1, yv + w / 2, zz)], bkt, col, smooth=False)

    def bath(self, x0, y0, z, w: float = 2.2, d: float = 1.9, yaw: float = 0.0) -> None:
        """Bathroom fit-out: floating vanity with basin and back-lit mirror, towels, wc and a glazed shower."""
        with self.layer('int'), self.at(x0, y0, z, yaw):
            self.box(0.08, 0.06, 0.50, 1.10, 0.56, 0.84, 'teak', '#7a5632', soft=0.1, skip='s')
            self.box(0.06, 0.04, 0.84, 1.12, 0.58, 0.88, 'limestone', '#ebe7e0', soft=0.12, skip='b')
            self.cyl(0.58, 0.31, 0.88, 0.99, 0.15, 0.20, 'limestone', '#f7f4ee', 10, caps=False)
            self.cyl(0.58, 0.31, 0.955, 0.96, 0.185, 0.185, 'limestone', '#d9d3c7', 10, caps='top')
            self.leg(0.58, 0.11, 0.88, 1.08, 0.012, '#c8cdd0', 'bronze')
            # a honed-stone feature panel behind basin and mirror: the darker tile gives the pale room a ground
            self.box(0.0, 0.004, 0.86, 1.16, 0.01, 2.22, 'limestone', '#b5a690', skip='btsew')
            self.box(0.12, 0.02, 1.06, 1.04, 0.03, 2.0, 'lampGlow', '#fff0cc', skip='btsew')
            self.box(0.18, 0.03, 1.12, 0.98, 0.05, 1.94, 'bronze', '#c3ced3', skip='s')
            self.box(1.18, 0.03, 0.98, 1.36, 0.075, 1.50, 'fabric', '#e9e1d0', soft=0.6, skip='s')
            self.box(1.16, 0.03, 1.50, 1.38, 0.06, 1.52, 'bronze', '#c8cdd0', skip='s')
            self.cyl(1.66, 0.44, 0.0, 0.40, 0.14, 0.20, 'limestone', '#f7f4ee', 8, caps=False)
            self.cyl(1.66, 0.44, 0.40, 0.43, 0.21, 0.205, 'limestone', '#f7f4ee', 8, caps='top')
            self.box(1.45, 0.05, 0.36, 1.87, 0.23, 0.84, 'limestone', '#f7f4ee', soft=0.3, skip='s')
            self.box(0.25, 0.68, 0.009, 0.95, 1.12, 0.02, 'fabric', '#dfe6e4', skip='b')
            self.box(w - 0.95, d - 0.95, 0.0, w - 0.02, d - 0.02, 0.045, 'limestone', '#d8d2c4', skip='b')
            self.box(w - 0.97, d - 0.95, 0.045, w - 0.95, d - 0.02, 2.05, 'railGlass', '#a9c6cc', skip='b')
            self.box(w - 0.95, d - 0.97, 0.045, w - 0.55, d - 0.95, 2.05, 'railGlass', '#a9c6cc', skip='b')
            self.cyl(w - 0.48, d - 0.16, 2.0, 2.04, 0.11, 0.11, 'bronze', '#c8cdd0', 8, caps='bottom')
            self.leg(w - 0.48, d - 0.05, 1.0, 2.03, 0.01, '#c8cdd0', 'bronze')
            self.block(0.06, 0.04, 1.12, 0.58, 0.9)
            self.block(1.44, 0.05, 1.88, 0.65, 0.5)
            self.block(w - 0.98, d - 0.95, w - 0.94, d - 0.02, 2.05)
            self.block(w - 0.95, d - 0.98, w - 0.55, d - 0.94, 2.05)

    def console(self, x, y, z, yaw: float = 0.0, w: float = 1.4, art: str | None = '#7c93a8') -> None:
        """Console table against a wall (local y = 0): lamp, vase of blossoms, books and a framed canvas."""
        with self.layer('int'), self.at(x, y, z, yaw):
            self.box(-w / 2, 0.02, 0.74, w / 2, 0.40, 0.78, 'teak', '#6b4526', soft=0.14)
            for sx in (-1, 1):
                for ly in (0.07, 0.35):
                    self.leg(sx * (w / 2 - 0.06), ly, 0.0, 0.74, 0.022, '#5a3a22', r1=0.015)
            self.box(-w / 2 + 0.06, 0.07, 0.17, w / 2 - 0.06, 0.35, 0.195, 'teak', '#6b4526')
            self.cyl(-w / 3.2, 0.21, 0.78, 1.04, 0.045, 0.075, 'cobalt', '#2f6f8f', 8, caps=False)
            self.cyl(-w / 3.2, 0.21, 1.04, 1.30, 0.16, 0.11, 'lampGlow', '#ffe8b6', 10, caps='top')
            self.cyl(w / 3.6, 0.21, 0.78, 0.93, 0.045, 0.085, 'brass', '#c9a24f', 8, caps=False)
            self.cyl(w / 3.6, 0.21, 0.93, 1.02, 0.085, 0.04, 'brass', '#c9a24f', 8, caps=False)
            self.sphere(w / 3.6, 0.21, 1.14, 0.13, 'fabric', '#d9a3a0', 5, 3, sz=0.85)
            self.box(-0.13, 0.10, 0.78, 0.13, 0.30, 0.81, 'fabric', '#3f5d73', skip='b')
            self.box(-0.11, 0.12, 0.81, 0.10, 0.28, 0.835, 'fabric', '#e8dfc8', skip='b')
            if art:
                self.picture(0.0, 0.0, 1.24, max(0.7, w - 0.3), 0.80, art)
            self.block(-w / 2, 0.02, w / 2, 0.40, 0.8)

    def floor_lamp(self, x, y, z, shade: str = '#ffe8b6') -> None:
        """Brass arc-free floor lamp with a glowing drum shade."""
        with self.layer('int'):
            self.cyl(x, y, z, z + 0.03, 0.15, 0.13, 'brass', '#b9975a', 8, caps='top')
            self.leg(x, y, z + 0.03, z + 1.42, 0.011, '#b9975a', 'brass')
            self.cyl(x, y, z + 1.38, z + 1.70, 0.20, 0.15, 'lampGlow', shade, 10, caps='top')
            p = self.world([x, y, z + 1.5])
            self.lamps.append([round(float(p[0]), 3), round(float(p[1]), 3), round(float(p[2]), 3)])
            self.lamp_int.append(tuple(self.lamps[-1]))
            with self.at(x, y, z):
                self.block(-0.12, -0.12, 0.12, 0.12, 1.6)

    def side_table(self, x, y, z, top: str = '#6b4526', lamp: bool = True, r: float = 0.24, h: float = 0.55) -> None:
        """Round side table, optionally with a small glowing lamp."""
        with self.layer('int'), self.at(x, y, z):
            self.cyl(0, 0, h - 0.035, h, r - 0.01, r, 'teak', top, 10, caps='top')
            self.leg(0, 0, 0.02, h - 0.035, 0.02, '#3a3d42', 'bronze')
            self.cyl(0, 0, 0, 0.02, r * 0.7, r * 0.62, 'bronze', '#3a3d42', 8, caps='top')
            if lamp:
                self.cyl(0, 0, h, h + 0.20, 0.05, 0.03, 'brass', '#c9a24f', 6, caps=False)
                self.cyl(0, 0, h + 0.20, h + 0.42, 0.13, 0.09, 'lampGlow', '#ffe8b6', 8, caps='top')
            else:
                self.cyl(0, 0, h, h + 0.16, 0.04, 0.07, 'cobalt', '#2f6f8f', 6, caps=False)
            self.block(-r * 0.75, -r * 0.75, r * 0.75, r * 0.75, h)

    def planter(self, x, y, z, kind: str = 'palm_pot', s: float = 0.8, col: str = '#e7dfd0') -> None:
        """Indoor plant: the foliage is a garden anchor, the collider keeps it from being walked through.
        A potted palm indoors is read as a clipped bay standard or a flowering bougainvillea in turn: their leaf
        masses and leaf-spray cards hold up at arm's length, where a palm's broad leaflets read as facets."""
        if kind == 'palm_pot':
            self._pot_n = getattr(self, '_pot_n', 0) + 1
            kind, s = ('topiary', round(s * 0.82, 2)) if self._pot_n % 2 else ('bougainvillea_pot', round(s * 0.9, 2))
        self.plant(kind, x, y, z, s=s)
        with self.at(x, y, z):
            self.block(-0.2, -0.2, 0.2, 0.2, 0.9)
        _ = col

    def puja(self, x, y, z, yaw: float = 0.0) -> None:
        """Home mandir alcove: marble plinth, carved teak shrine, brass diya and bell."""
        with self.layer('int'), self.at(x, y, z, yaw):
            self.box(-0.70, 0.0, 0.0, 0.70, 0.62, 0.50, 'limestone', '#f4f0e8', soft=0.1)
            self.box(-0.56, 0.06, 0.50, 0.56, 0.52, 0.56, 'limestone', '#f4f0e8')
            for sx in (-1, 1):
                self.cyl(sx * 0.46, 0.14, 0.56, 1.42, 0.045, 0.04, 'teak', '#7a5632', 8)
            self.box(-0.58, 0.04, 1.42, 0.58, 0.54, 1.52, 'teak', '#7a5632')
            self.dome(0, 0.29, 1.52, 0.40, 0.42, 'teak', '#7a5632', 10, 4, onion=0.18)
            self.cyl(0, 0.29, 1.94, 2.10, 0.05, 0.015, 'brass', '#d2ad5c', 6)
            self.box(-0.40, 0.44, 0.56, 0.40, 0.50, 1.36, 'jaisalmer', '#e2b56c')
            self.cyl(0, 0.24, 0.56, 0.62, 0.09, 0.12, 'brass', '#d2ad5c', 8)
            self.cyl(0, 0.24, 0.62, 0.70, 0.03, 0.0, 'lampGlow', '#ffd27a', 6)
            self.cyl(-0.30, 0.20, 1.12, 1.24, 0.03, 0.07, 'brass', '#d2ad5c', 8)
            self.box(-0.304, 0.196, 1.24, -0.296, 0.204, 1.42, 'brass', '#d2ad5c')
            self.block(-0.70, 0.0, 0.70, 0.62, 1.5)

    def swing_seat(self, x, y, z_ceiling, z_floor, yaw: float = 0.0, w: float = 1.6) -> None:
        """Verandah jhoola: teak plank seat on four brass chains."""
        with self.at(x, y, 0, yaw):
            zs = z_floor + 0.46
            self.box(-w / 2, -0.28, zs - 0.05, w / 2, 0.28, zs, 'teak', '#6b4526')
            self.box(-w / 2, 0.24, zs, w / 2, 0.28, zs + 0.46, 'teak', '#6b4526')
            self.box(-w / 2 + 0.05, -0.22, zs, w / 2 - 0.05, 0.22, zs + 0.07, 'fabric', '#e6d9c2')
            for sx in (-1, 1):
                for sy in (-0.22, 0.22):
                    self.box(sx * (w / 2 - 0.05) - 0.008, sy - 0.008, zs, sx * (w / 2 - 0.05) + 0.008, sy + 0.008, z_ceiling, 'brass', '#c9a24f')

    # ---- compound boundary -----------------------------------------------------------------------------
    def compound(self, x0, y0, x1, y1, gates: Sequence[tuple[float, float]], style: dict[str, Any] | None = None) -> dict[str, Any]:
        """Architectural compound wall with glowing gate piers, wall planters and wide-open walk-in gates.

        `gates` are (u0, u1) spans on the front (south, y = y0) wall. Returns the boundary meta that the
        viewer uses for aprons and planter blooms.
        """
        st = {'wall': '#f2efe8', 'band': '#d9c9ad', 'coping': '#e6dfd1', 'plinth': '#9a9387', 'pier': '#f2efe8',
              'rail': 'bronze', 'height': 1.24, 'pier_bkt': 'stucco', 'wall_bkt': 'stucco', **(style or {})}
        h = st['height']
        planters: list[list[Any]] = []
        with self.layer('bnd'):
            def run(ax, fixed, a0, a1, front=False):
                if a1 - a0 < 0.05:
                    return
                horiz = ax == 'x'
                self._hbox(horiz, fixed, a0, a1, -0.15, 0.15, -0.45, 0.24, 'plinth', st['plinth'])
                if front:
                    self._hbox(horiz, fixed, a0, a1, -0.12, 0.12, 0.24, h * 0.62, st['wall_bkt'], st['wall'], True)
                    self._hbox(horiz, fixed, a0, a1, -0.14, 0.14, h * 0.62, h * 0.62 + 0.07, 'limestone', st['band'])
                    w0 = self._where
                    self.railing((a0, fixed) if horiz else (fixed, a0), (a1, fixed) if horiz else (fixed, a1),
                                 h * 0.62 + 0.07, h * 0.55, st['rail'], solid=False)
                    self._where = w0
                    self.collide(*((a0, fixed - 0.12, h * 0.62, a1, fixed + 0.12, h + 0.5) if horiz
                                   else (fixed - 0.12, a0, h * 0.62, fixed + 0.12, a1, h + 0.5)))
                else:
                    self._hbox(horiz, fixed, a0, a1, -0.12, 0.12, 0.24, h + 0.56, st['wall_bkt'], st['wall'], True)
                    self._hbox(horiz, fixed, a0, a1, -0.15, 0.15, h + 0.56, h + 0.63, 'limestone', st['coping'])
                    n = max(1, int(round((a1 - a0) / 4.4)))
                    for i in range(1, n):
                        a = a0 + (a1 - a0) * i / n
                        self._hbox(horiz, fixed, a - 0.17, a + 0.17, -0.17, 0.17, 0.0, h + 0.70, st['pier_bkt'], st['pier'])

            def pier(px, py, tall=False, lamp=True):
                top = h + (0.86 if tall else 0.70)
                self.box(px - 0.30, py - 0.30, -0.45, px + 0.30, py + 0.30, 0.30, 'plinth', st['plinth'])
                self.box(px - 0.25, py - 0.25, 0.30, px + 0.25, py + 0.25, top, st['pier_bkt'], st['pier'], True)
                self.box(px - 0.29, py - 0.29, top - 0.34, px + 0.29, py + 0.29, top - 0.26, 'limestone', st['band'])
                self.box(px - 0.32, py - 0.32, top, px + 0.32, py + 0.32, top + 0.09, 'limestone', st['coping'])
                if lamp:
                    self.box(px - 0.10, py - 0.10, top + 0.09, px + 0.10, py + 0.10, top + 0.14, 'bronze', '#2b2f36')
                    self.box(px - 0.12, py - 0.12, top + 0.14, px + 0.12, py + 0.12, top + 0.42, 'lampGlow', '#ffe8b6')
                    self.box(px - 0.15, py - 0.15, top + 0.42, px + 0.15, py + 0.15, top + 0.47, 'bronze', '#2b2f36')
                    self.cyl(px, py, top + 0.47, top + 0.58, 0.07, 0.0, 'bronze', '#2b2f36', 6)

            cuts = sorted(gates)
            cursor = x0
            for (g0, g1) in cuts:
                run('x', y0, cursor + 0.25, g0 - 0.25, front=True)
                seg0, seg1 = cursor + 0.6, g0 - 0.6
                if seg1 - seg0 > 2.2:
                    k = max(1, int((seg1 - seg0) / 3.4))
                    for i in range(k):
                        pu = seg0 + (seg1 - seg0) * (i + 0.5) / k
                        self.box(pu - 0.55, y0 - 0.36, h * 0.62 - 0.12, pu + 0.55, y0 - 0.13, h * 0.62 + 0.10, 'paver', '#b5684e')
                        planters.append([round(pu, 3), round(y0 - 0.245, 3), round(h * 0.62 + 0.10, 3), 1.10, 'u'])
                pier(g0, y0, tall=True)
                pier(g1, y0, tall=True)
                self.box(g0 + 0.25, y0 - 0.22, -0.10, g1 - 0.25, y0 + 0.22, 0.012, 'limestone', '#cfc6b4', True)
                cursor = g1
            run('x', y0, cursor + 0.25, x1 - 0.25, front=True)
            seg0, seg1 = cursor + 0.6, x1 - 0.6
            if seg1 - seg0 > 2.2:
                k = max(1, int((seg1 - seg0) / 3.4))
                for i in range(k):
                    pu = seg0 + (seg1 - seg0) * (i + 0.5) / k
                    self.box(pu - 0.55, y0 - 0.36, h * 0.62 - 0.12, pu + 0.55, y0 - 0.13, h * 0.62 + 0.10, 'paver', '#b5684e')
                    planters.append([round(pu, 3), round(y0 - 0.245, 3), round(h * 0.62 + 0.10, 3), 1.10, 'u'])
            pier(x0, y0)
            pier(x1, y0)
            rear_open = st.get('rear_open')
            if rear_open:  # lake-facing rear: low glass belvedere rail keeps the panorama unobstructed
                self._hbox(True, y1, x0, x1, -0.15, 0.15, -0.45, 0.42, 'plinth', st['plinth'], True)
                self._hbox(True, y1, x0, x1, -0.17, 0.17, 0.42, 0.48, 'limestone', st['coping'])
                w0 = self._where
                self.railing((x0 + 0.3, y1), (x1 - 0.3, y1), 0.48, 0.62, 'glass', solid=False)
                self._where = w0
                self.collide(x0, y1 - 0.12, 0.4, x1, y1 + 0.12, 1.5)
            else:
                run('x', y1, x0 + 0.25, x1 - 0.25)
            run('y', x0, y0 + 0.25, y1 - 0.25)
            run('y', x1, y0 + 0.25, y1 - 0.25)
            pier(x0, y1, lamp=not rear_open)
            pier(x1, y1, lamp=not rear_open)
        return {'bounds': [x0, y0, x1, y1], 'gateOpenings': [[g0 + 0.25, g1 - 0.25, y0] for (g0, g1) in cuts],
                'wallPlanters': planters}


def _finish_interior(kit: Kit) -> None:
    """Final pass over the streamed interior: drop faces nobody can see (undersides and hairline edges of
    anything lying on a finished floor) and bake a soft ground-contact gradient into the vertex colours
    so furniture sits on the floor instead of floating flat-lit above it."""
    levels = np.array(sorted(kit.levels), dtype=np.float64)
    unshaded = _GLOW_BUCKETS | {'glassDay', 'railGlass', 'poolWater'}
    for bkt in list(kit.layers['int'].keys()):
        out: list[Tri] = []
        for tp, tn, col in kit.layers['int'][bkt]:
            t = tp.reshape(-1, 3, 3)
            zmin, zmax = t[:, :, 2].min(axis=1), t[:, :, 2].max(axis=1)
            idx = np.searchsorted(levels, zmin + 0.006, side='right') - 1
            base = levels[np.clip(idx, 0, len(levels) - 1)]
            near = (idx >= 0) & (zmin >= base - 0.006) & (zmax <= base + 0.036)
            nz = tn.reshape(-1, 3, 3)[:, :, 2].mean(axis=1)
            cull = near & ((nz < -0.9) | (np.abs(nz) < 0.2))
            if cull.all():
                continue
            keep = np.repeat(~cull, 3)
            tp2, tn2 = tp[keep], tn[keep]
            carr = np.broadcast_to(np.array(col, dtype=np.uint8), (len(tp), 3))[keep]
            if bkt not in unshaded and bkt not in _METAL_BUCKETS and id(tp) not in kit.keep_tone and kit.tone_knee < 1.0:
                # Pale furnishings, linen and stone sit near the albedo ceiling and wash out under the indoor fill
                # lights: compress the top of the range so whites read as cloth and stone, not as light sources.
                c = carr.astype(np.float64) / 255.0
                y = c @ np.array([0.2126, 0.7152, 0.0722])
                yk = np.where(y > kit.tone_knee, kit.tone_knee + (y - kit.tone_knee) * 0.5, y)
                carr = np.clip(np.round(c * (yk / np.maximum(y, 1e-6))[:, None] * 255.0), 0, 255).astype(np.uint8)
            if bkt not in unshaded and float(tp2[:, 2].max() - tp2[:, 2].min()) > 0.06:
                z = tp2[:, 2]
                i2 = np.searchsorted(levels, z + 0.006, side='right') - 1
                h = np.where(i2 >= 0, z - levels[np.clip(i2, 0, None)], 9.0)
                u = np.clip(h / 0.55, 0.0, 1.0)
                f = 0.72 + 0.28 * (u * u * (3.0 - 2.0 * u))
                carr = np.round(carr * f[:, None]).astype(np.uint8)
            out.append((tp2, tn2, np.ascontiguousarray(carr)))
        kit.layers['int'][bkt] = out


def _rank_lamps(kit: Kit) -> list[list[float]]:
    """Light anchors are capped per design: room lights first (dealt floor by floor so every storey gets
    its share), then the exterior lanterns in authoring order."""
    inside = set(kit.lamp_int)
    rooms = [p for p in kit.lamps if tuple(p) in inside]
    outside = [p for p in kit.lamps if tuple(p) not in inside]
    levels = sorted(kit.levels)
    by_floor: dict[int, list[list[float]]] = defaultdict(list)
    for p in rooms:
        by_floor[max(0, int(np.searchsorted(levels, p[2] - 0.5, side='right')) - 1)].append(p)
    dealt: list[list[float]] = []
    while any(by_floor.values()):
        for fl in sorted(by_floor):
            if by_floor[fl]:
                dealt.append(by_floor[fl].pop(0))
    return dealt[:16] + outside + dealt[16:]


def pack_design(slug: str, title: str, subtitle: str, kit: Kit, core: Sequence[float], entry_u: float,
                entry_span: Sequence[float], walk_floors: list[dict[str, Any]], boundary_meta: dict[str, Any] | None,
                extra: dict[str, Any] | None = None) -> tuple[dict[str, Any], dict[str, Any] | None]:
    """Quantise a finished Kit into (showcase entry, streamed interior payload)."""
    _finish_interior(kit)
    ext, interior, bnd = kit.layers['ext'], kit.layers['int'], kit.layers['bnd']
    ext_pts = np.concatenate([p[0] for parts in ext.values() for p in parts], axis=0)
    cx = float((ext_pts[:, 0].min() + ext_pts[:, 0].max()) / 2)
    cy = float((ext_pts[:, 1].min() + ext_pts[:, 1].max()) / 2)
    offset = np.array([cx, cy, 0.0])
    groups = [ext_pts] + [p[0] for parts in interior.values() for p in parts] + list(kit.coll)
    all_pts = np.concatenate(groups, axis=0) - offset
    lo = all_pts.min(axis=0)
    lo[2] = min(lo[2], 0.0)
    hi = all_pts.max(axis=0)
    span = np.maximum(hi - lo, 1e-4)

    buckets_meta, compressed, total_verts, total_tris, raw_bytes = _pack_buckets_binary(ext, offset, lo, span)
    collider_meta = _pack_collider_binary(kit.coll, offset, lo, span)
    int_meta, int_comp, int_verts, int_tris, int_raw = _pack_buckets_binary(interior, offset, lo, span)
    interior_payload = None
    if int_tris:
        interior_payload = {
            'schema': 'vlc.showcase-interior/1', 'id': slug,
            'min': [round(float(v), 4) for v in lo], 'size': [round(float(v), 4) for v in span],
            'nodes': int_tris // 12, 'verts': int_verts, 'tris': int_tris, 'rawBytes': int_raw,
            'gzBytes': len(int_comp), 'buckets': int_meta,
            'binZlibB64': base64.b64encode(int_comp).decode('ascii'),
        }

    boundary_pack = None
    if boundary_meta and bnd:
        planters = [[round(p[0] - cx, 3), round(p[1] - cy, 3), p[2], p[3], p[4]] for p in boundary_meta['wallPlanters']]
        gates = [[round(g[0] - cx, 3), round(g[1] - cx, 3), round(g[2] - cy, 3)] for g in boundary_meta['gateOpenings']]
        boundary_pack = _pack_boundary_pack(bnd, kit.bnd_coll, offset, planters, gates, source_baked=True)

    ext_min, ext_max = ext_pts.min(axis=0), ext_pts.max(axis=0)
    entry = {
        'id': slug, 'title': title, 'subtitle': subtitle, 'walkable': True,
        'hasOwnBoundary': bool(boundary_pack),
        'min': [round(float(v), 4) for v in lo], 'size': [round(float(v), 4) for v in span],
        'footprint': [round(float(ext_max[0] - ext_min[0]), 2), round(float(ext_max[1] - ext_min[1]), 2)],
        'height': round(float(ext_max[2]), 2),
        'coreBounds': [round(core[0] - cx, 3), round(core[1] - cy, 3), round(core[2] - cx, 3), round(core[3] - cy, 3)],
        'skirtTopZ': 0.0,
        'entryU': round(entry_u - cx, 3),
        'entrySpan': [round(entry_span[0] - cx, 3), round(entry_span[1] - cx, 3)],
        'boundary': boundary_pack,
        'walkFloors': [
            {'floor': int(w['floor']), 'roomId': w['roomId'],
             'pos': [round(w['pos'][0] - cx, 3), round(w['pos'][1] - cy, 3), round(w['pos'][2], 3)],
             'yawDeg': float(w.get('yawDeg', 0.0)), **({'label': w['label']} if w.get('label') else {})}
            for w in walk_floors
        ],
        'interiorAsset': f'villas/interiors/{slug}.json' if interior_payload else None,
        'interiorStats': {'verts': int_verts, 'tris': int_tris, 'gzBytes': len(int_comp)},
        'collider': collider_meta,
        'keptNodes': total_tris // 12,
        'verts': total_verts, 'tris': total_tris, 'rawBytes': raw_bytes, 'gzBytes': len(compressed),
        'buckets': buckets_meta,
        'binZlibB64': base64.b64encode(compressed).decode('ascii'),
        'garden': [
            {**g, 'u': round(g['u'] - cx, 3), 'v': round(g['v'] - cy, 3)} for g in kit.garden
        ],
        'lampAnchors': [[round(p[0] - cx, 3), round(p[1] - cy, 3), p[2]] for p in _rank_lamps(kit)][:24],
        'dreamDesign': True,
    }
    if extra:
        entry.update(extra)
    return entry, interior_payload


def interior_json(payload: dict[str, Any]) -> str:
    return json.dumps(payload, separators=(',', ':'), sort_keys=True)
