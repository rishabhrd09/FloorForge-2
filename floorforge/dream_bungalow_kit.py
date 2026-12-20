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
    def tris(self, pts: np.ndarray, bkt: str, hex_col: str, solid: bool = False, where: str | None = None) -> None:
        """pts: (3n, 3) local triangle corners, counter-clockwise seen from outside."""
        if len(pts) == 0:
            return
        tp = np.asarray(pts, dtype=np.float64) @ self._m.T + self._t
        p0, p1, p2 = tp[0::3], tp[1::3], tp[2::3]
        fn = np.cross(p1 - p0, p2 - p0)
        ln = np.linalg.norm(fn, axis=1, keepdims=True)
        keep = ln[:, 0] > 1e-9
        if not np.all(keep):
            sel = np.repeat(keep, 3)
            tp, fn, ln = tp[sel], fn[keep], ln[keep]
            if len(tp) == 0:
                return
        tn = np.repeat(fn / ln, 3, axis=0)
        w = where or self._where
        self.layers[w][bkt].append((tp, tn, colour(hex_col, bkt)))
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

    # ---- primitives ----------------------------------------------------------------------------
    def box(self, x0, y0, z0, x1, y1, z1, bkt: str, hex_col: str, solid: bool = False, where: str | None = None) -> None:
        if x1 < x0:
            x0, x1 = x1, x0
        if y1 < y0:
            y0, y1 = y1, y0
        if z1 < z0:
            z0, z1 = z1, z0
        if x1 - x0 < 1e-4 or y1 - y0 < 1e-4 or z1 - z0 < 1e-4:
            return
        sv = np.array([x0, y0, z0], dtype=np.float64) + _BOX_V * np.array([x1 - x0, y1 - y0, z1 - z0])
        tp = np.empty((len(_BOX_F) * 3, 3))
        tp[0::3], tp[1::3], tp[2::3] = sv[_BOX_F[:, 0]], sv[_BOX_F[:, 1]], sv[_BOX_F[:, 2]]
        self.tris(tp, bkt, hex_col, solid, where)

    def quad(self, a, b, c, d, bkt: str, hex_col: str, solid: bool = False, double: bool = False) -> None:
        pts = [a, b, c, a, c, d]
        if double:
            pts += [a, c, b, a, d, c]
        self.tris(np.array(pts, dtype=np.float64), bkt, hex_col, solid)

    def cyl(self, cx, cy, z0, z1, r0, r1=None, bkt: str = 'stucco', hex_col: str = '#eee', segs: int = 10,
            solid: bool = False, caps: bool = True) -> None:
        r1 = r0 if r1 is None else r1
        pts: list[list[float]] = []
        for i in range(segs):
            a0 = 2 * math.pi * i / segs
            a1 = 2 * math.pi * (i + 1) / segs
            c0, s0, c1, s1 = math.cos(a0), math.sin(a0), math.cos(a1), math.sin(a1)
            b0 = [cx + r0 * c0, cy + r0 * s0, z0]
            b1 = [cx + r0 * c1, cy + r0 * s1, z0]
            t0 = [cx + r1 * c0, cy + r1 * s0, z1]
            t1 = [cx + r1 * c1, cy + r1 * s1, z1]
            pts += [b0, b1, t1, b0, t1, t0]
            if caps:
                if r1 > 1e-4:
                    pts += [[cx, cy, z1], t0, t1]
                if r0 > 1e-4:
                    pts += [[cx, cy, z0], b1, b0]
        self.tris(np.array(pts), bkt, hex_col, solid)

    def dome(self, cx, cy, z0, r, h, bkt: str, hex_col: str, segs: int = 12, rings: int = 5, onion: float = 0.0) -> None:
        """Hemispherical (or gently bulbous, Rajput 'onion') dome sitting on z0."""
        prof = []
        for j in range(rings + 1):
            t = j / rings
            ang = t * math.pi / 2
            rr = r * math.cos(ang) * (1.0 + onion * math.sin(ang * 2.0) * (1.0 - t))
            prof.append((rr, z0 + h * math.sin(ang)))
        pts: list[list[float]] = []
        for j in range(rings):
            (ra, za), (rb, zb) = prof[j], prof[j + 1]
            for i in range(segs):
                a0 = 2 * math.pi * i / segs
                a1 = 2 * math.pi * (i + 1) / segs
                p00 = [cx + ra * math.cos(a0), cy + ra * math.sin(a0), za]
                p01 = [cx + ra * math.cos(a1), cy + ra * math.sin(a1), za]
                p10 = [cx + rb * math.cos(a0), cy + rb * math.sin(a0), zb]
                p11 = [cx + rb * math.cos(a1), cy + rb * math.sin(a1), zb]
                pts += [p00, p01, p11]
                if rb > 1e-4:
                    pts += [p00, p11, p10]
        self.tris(np.array(pts), bkt, hex_col)

    def sphere(self, cx, cy, cz, r, bkt: str, hex_col: str, segs: int = 8, rings: int = 5, sz: float = 1.0) -> None:
        pts: list[list[float]] = []
        for j in range(rings):
            t0 = -math.pi / 2 + math.pi * j / rings
            t1 = -math.pi / 2 + math.pi * (j + 1) / rings
            for i in range(segs):
                a0 = 2 * math.pi * i / segs
                a1 = 2 * math.pi * (i + 1) / segs

                def p(t, a):
                    return [cx + r * math.cos(t) * math.cos(a), cy + r * math.cos(t) * math.sin(a), cz + r * sz * math.sin(t)]
                pts += [p(t0, a0), p(t0, a1), p(t1, a1), p(t0, a0), p(t1, a1), p(t1, a0)]
        self.tris(np.array(pts), bkt, hex_col)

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

        def seg_box(a, b, za, zb, bk=bkt, hx=col, depth=t, solid=True, off=0.0, lay=None):
            lo, hi = sorted((start + sgn * a, start + sgn * b))
            if hi - lo < 1e-4 or zb - za < 1e-4:
                return
            if horiz:
                self.box(lo, fixed - depth / 2 + off, za, hi, fixed + depth / 2 + off, zb, bk, hx, solid, lay or w_layer)
            else:
                self.box(fixed - depth / 2 + off, lo, za, fixed + depth / 2 + off, hi, zb, bk, hx, solid, lay or w_layer)

        ops = sorted((dict(o) for o in ops), key=lambda o: o['at'])
        cursor = 0.0
        for o in ops:
            a, b = o['at'] - o['w'] / 2, o['at'] + o['w'] / 2
            a, b = max(0.0, a), min(length, b)
            kind = o.get('kind', 'win')
            sill = z0 + o.get('sill', 0.0 if kind in ('door', 'arch', 'open', 'slider', 'french') else 0.90)
            head = z0 + o.get('head', 2.35 if kind != 'arch' else min(z1 - z0 - 0.25, 2.9))
            head = min(head, z1)
            seg_box(cursor, a, z0, z1)
            if sill > z0 + 1e-3:
                seg_box(a, b, z0, sill)
            if kind == 'arch':
                rise = min((b - a) / 2, o.get('rise', (b - a) / 2))
                spring = head - rise
                lo, hi = sorted((start + sgn * a, start + sgn * b))
                self._arch(horiz, fixed, lo, hi, spring, z1, t, bkt, col, o.get('style', 'round'), rise, w_layer)
            else:
                seg_box(a, b, head, z1)
            mid_lo, mid_hi = sorted((start + sgn * a, start + sgn * b))
            if kind == 'win':
                self._window(horiz, fixed, mid_lo, mid_hi, sill, head, t, exterior, trim, frame, frame_bkt, o, out_dir, w_layer)
            elif kind in ('door', 'french'):
                self._door(horiz, fixed, mid_lo, mid_hi, sill, head, t, frame, frame_bkt, o, kind, w_layer, out_dir)
            elif kind == 'slider':
                self._slider(horiz, fixed, mid_lo, mid_hi, sill, head, frame, frame_bkt, w_layer)
            cursor = b
        seg_box(cursor, length, z0, z1)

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
        elif kind == 'pendant':
            self.box(x - 0.008, y - 0.008, z - 0.55, x + 0.008, y + 0.008, z, 'bronze', col)
            self.cyl(x, y, z - 0.86, z - 0.55, 0.16, 0.10, 'lampGlow', '#ffe8b6', 8)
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

    # ---- furniture (interior layer) ------------------------------------------------------------------
    def bed(self, x, y, z, yaw: float = 0.0, w: float = 1.8, l: float = 2.05, linen: str = '#efe9dd',
            accent: str = '#7c93a8', wood: str = '#6b4526') -> None:
        with self.layer('int'), self.at(x, y, z, yaw):
            self.box(-w / 2 - 0.06, -0.08, 0, w / 2 + 0.06, l, 0.30, 'teak', wood)
            self.box(-w / 2, 0, 0.30, w / 2, l - 0.04, 0.52, 'fabric', linen)
            self.box(-w / 2 - 0.08, -0.14, 0, w / 2 + 0.08, -0.04, 1.18, 'teak', wood)
            self.box(-w / 2 + 0.10, -0.03, 0.52, w / 2 - 0.10, 0.03, 1.08, 'fabric', accent)
            for sx in (-1, 1):
                self.box(sx * w / 4 - 0.33, 0.10, 0.52, sx * w / 4 + 0.33, 0.52, 0.66, 'fabric', '#faf6ee')
                self.box(sx * (w / 2 + 0.34) - 0.22, 0.04, 0, sx * (w / 2 + 0.34) + 0.22, 0.44, 0.50, 'teak', wood)
                self.cyl(sx * (w / 2 + 0.34), 0.24, 0.50, 0.58, 0.05, 0.04, 'brass', '#c9a24f', 6)
                self.cyl(sx * (w / 2 + 0.34), 0.24, 0.58, 0.86, 0.13, 0.09, 'lampGlow', '#ffe8b6', 8)
            self.box(-w / 2, l * 0.55, 0.52, w / 2, l - 0.05, 0.58, 'fabric', accent)

    def sofa(self, x, y, z, yaw: float = 0.0, w: float = 2.3, d: float = 0.92, fabric: str = '#d9cfbd',
             cushion: str = '#8b9d7a', l_return: float = 0.0) -> None:
        with self.layer('int'), self.at(x, y, z, yaw):
            self.box(-w / 2, 0, 0.10, w / 2, d, 0.42, 'fabric', fabric)
            self.box(-w / 2, 0, 0.42, w / 2, 0.22, 0.86, 'fabric', fabric)
            for sx in (-1, 1):
                self.box(sx * w / 2 - (0.2 if sx > 0 else 0), 0, 0.10, sx * w / 2 + (0.2 if sx < 0 else 0), d, 0.64, 'fabric', fabric)
            n = max(2, int(round(w / 0.8)))
            for i in range(n):
                cx = -w / 2 + 0.2 + (w - 0.4) * (i + 0.5) / n
                self.box(cx - 0.34, 0.24, 0.42, cx + 0.34, d - 0.04, 0.54, 'fabric', fabric)
                if i % 2 == 0:
                    self.box(cx - 0.20, 0.22, 0.54, cx + 0.20, 0.34, 0.90, 'fabric', cushion)
            for sx in (-1, 1):
                for sy in (0.06, d - 0.06):
                    self.box(sx * (w / 2 - 0.08) - 0.03, sy - 0.03, 0, sx * (w / 2 - 0.08) + 0.03, sy + 0.03, 0.10, 'teak', '#4a3120')
            if l_return > 0:
                self.box(w / 2 - d, d, 0.10, w / 2, d + l_return, 0.42, 'fabric', fabric)
                self.box(w / 2 - 0.22, d, 0.42, w / 2, d + l_return, 0.86, 'fabric', fabric)
                self.box(w / 2 - d + 0.04, d + 0.02, 0.42, w / 2 - 0.24, d + l_return - 0.04, 0.54, 'fabric', fabric)

    def armchair(self, x, y, z, yaw: float = 0.0, fabric: str = '#c9b79a') -> None:
        with self.layer('int'), self.at(x, y, z, yaw):
            self.box(-0.40, 0, 0.10, 0.40, 0.80, 0.42, 'fabric', fabric)
            self.box(-0.40, 0, 0.42, 0.40, 0.18, 0.84, 'fabric', fabric)
            self.box(-0.40, 0, 0.10, -0.28, 0.80, 0.60, 'teak', '#6b4526')
            self.box(0.28, 0, 0.10, 0.40, 0.80, 0.60, 'teak', '#6b4526')

    def table(self, x, y, z, w: float, d: float, h: float = 0.75, top: str = '#6b4526', top_bkt: str = 'teak',
              legs: str = '#4a3120', round_top: bool = False) -> None:
        with self.layer('int'), self.at(x, y, z):
            if round_top:
                self.cyl(0, 0, h - 0.05, h, w / 2, w / 2, top_bkt, top, 14)
                self.cyl(0, 0, 0, h - 0.05, 0.16, 0.07, 'teak', legs, 8)
                self.cyl(0, 0, 0, 0.04, 0.32, 0.30, 'teak', legs, 10)
            else:
                self.box(-w / 2, -d / 2, h - 0.05, w / 2, d / 2, h, top_bkt, top)
                for sx in (-1, 1):
                    for sy in (-1, 1):
                        self.box(sx * (w / 2 - 0.07) - 0.03, sy * (d / 2 - 0.07) - 0.03, 0,
                                 sx * (w / 2 - 0.07) + 0.03, sy * (d / 2 - 0.07) + 0.03, h - 0.05, 'teak', legs)

    def chair(self, x, y, z, yaw: float = 0.0, wood: str = '#6b4526', seat: str = '#d8ccb6') -> None:
        with self.layer('int'), self.at(x, y, z, yaw):
            self.box(-0.22, -0.22, 0.40, 0.22, 0.22, 0.46, 'fabric', seat)
            self.box(-0.22, -0.24, 0.46, 0.22, -0.20, 0.92, 'teak', wood)
            for sx in (-1, 1):
                for sy in (-1, 1):
                    self.box(sx * 0.19 - 0.02, sy * 0.19 - 0.02, 0, sx * 0.19 + 0.02, sy * 0.19 + 0.02, 0.40, 'teak', wood)

    def dining(self, x, y, z, seats: int = 6, along: str = 'x', top: str = '#6b4526', seat: str = '#d8ccb6') -> None:
        length = 0.62 * (seats // 2) + 0.5
        yaw = 0.0 if along == 'x' else math.pi / 2
        with self.at(x, y, z, yaw):
            self.table(0, 0, 0, length, 1.0, top=top)
            per = seats // 2
            for i in range(per):
                cx = -length / 2 + 0.25 + (length - 0.5) * (i + 0.5) / per
                self.chair(cx, -0.74, 0, 0.0, seat=seat)
                self.chair(cx, 0.74, 0, math.pi, seat=seat)
            with self.layer('int'):
                self.cyl(0, 0, 0.75, 0.80, 0.13, 0.10, 'brass', '#c9a24f', 8)
                self.sphere(0, 0, 0.92, 0.13, 'fabric', '#c96a5a', 6, 4)

    def kitchen(self, x0, y0, z, length: float, along: str = 'x', flip: int = 1, counter: str = '#e9e6df',
                front: str = '#56705c', island: bool = True) -> None:
        """Wall run of base + tall units with stone counter, hob, sink and a breakfast island."""
        yaw = 0.0 if along == 'x' else math.pi / 2
        with self.layer('int'), self.at(x0, y0, z, yaw):
            f = float(flip)
            ya, yb = sorted((0.0, f * 0.62))
            self.box(0, ya, 0.10, length, yb, 0.86, 'cobalt', front)
            self.box(0, ya, 0, length, yb, 0.10, 'bronze', '#3a3d42')
            self.box(-0.02, min(ya, yb) - 0.02, 0.86, length + 0.02, max(ya, yb) + 0.02, 0.90, 'limestone', counter)
            wa, wb = sorted((0.0, f * 0.36))
            self.box(0.0, wa, 1.48, length - 0.75, wb, 2.20, 'cobalt', front)
            self.box(length - 0.72, ya, 0.0, length, yb, 2.20, 'bronze', '#aeb3b6')  # tall fridge / oven tower
            self.box(length * 0.30, f * 0.12, 0.90, length * 0.30 + 0.62, f * 0.50, 0.915, 'bronze', '#1e2023')
            self.box(length * 0.62, f * 0.12, 0.84, length * 0.62 + 0.55, f * 0.50, 0.905, 'bronze', '#b9bec1')
            self.cyl(length * 0.62 + 0.27, f * 0.10, 0.90, 1.16, 0.016, 0.016, 'bronze', '#b9bec1', 6)
            self.box(length * 0.30 - 0.05, wa, 1.42, length * 0.30 + 0.67, f * 0.44, 1.50, 'bronze', '#aeb3b6')
            n = max(2, int(round(length / 0.6)))
            for i in range(1, n):
                self.box(length * i / n - 0.004, f * 0.62 - 0.004 * f, 0.12, length * i / n + 0.004, f * 0.625, 0.84, 'bronze', '#2a2c2f')
            if island:
                ia, ib = sorted((f * 1.75, f * 2.60))
                self.box(length * 0.16, ia, 0.10, length * 0.78, ib, 0.86, 'teak', '#7a5632')
                self.box(length * 0.16 - 0.06, min(ia, ib) - 0.14, 0.86, length * 0.78 + 0.06, max(ia, ib) + 0.06, 0.91, 'limestone', counter)
                for i in range(3):
                    sx = length * 0.26 + i * 0.62
                    sy = f * 3.00
                    self.cyl(sx, sy, 0, 0.62, 0.04, 0.03, 'bronze', '#3a3d42', 6)
                    self.cyl(sx, sy, 0.62, 0.68, 0.17, 0.17, 'teak', '#6b4526', 10)
                    self.cyl(sx, (ia + ib) / 2, 1.90, 2.14, 0.15, 0.06, 'lampGlow', '#ffe8b6', 8)

    def wardrobe(self, x0, y0, z, length: float, along: str = 'x', flip: int = 1, col: str = '#e9e2d3') -> None:
        yaw = 0.0 if along == 'x' else math.pi / 2
        with self.layer('int'), self.at(x0, y0, z, yaw):
            f = float(flip)
            ya, yb = sorted((0.0, f * 0.60))
            self.box(0, ya, 0, length, yb, 2.35, 'stucco', col)
            n = max(2, int(round(length / 0.55)))
            for i in range(1, n):
                self.box(length * i / n - 0.006, f * 0.60 - 0.002 * f, 0.05, length * i / n + 0.006, f * 0.607, 2.30, 'bronze', '#8d8472')
                self.box(length * i / n - 0.05, f * 0.605, 1.02, length * i / n - 0.03, f * 0.63, 1.22, 'brass', '#c9a24f')

    def shelf(self, x0, y0, z, length: float, along: str = 'x', flip: int = 1, h: float = 2.1, wood: str = '#6b4526') -> None:
        yaw = 0.0 if along == 'x' else math.pi / 2
        books = ('#8c4a3c', '#3f5d73', '#c9a24f', '#55704e', '#e8dfc8', '#7a5a86')
        with self.layer('int'), self.at(x0, y0, z, yaw):
            f = float(flip)
            ya, yb = sorted((0.0, f * 0.32))
            self.box(0, ya, 0, 0.04, yb, h, 'teak', wood)
            self.box(length - 0.04, ya, 0, length, yb, h, 'teak', wood)
            rows = int(h / 0.42)
            for r in range(rows + 1):
                zz = r * (h - 0.04) / rows
                self.box(0, ya, zz, length, yb, zz + 0.04, 'teak', wood)
                if r < rows:
                    cx = 0.08
                    k = r
                    while cx < length - 0.30:
                        bw = 0.16 + 0.09 * ((k * 7 + r * 3) % 4)
                        self.box(cx, f * 0.05 if f > 0 else f * 0.27, zz + 0.04, cx + bw, f * 0.27 if f > 0 else f * 0.05,
                                 zz + 0.04 + 0.24 + 0.03 * (k % 3), 'fabric', books[(k + r) % len(books)])
                        cx += bw + 0.03 + (0.22 if k % 5 == 4 else 0.0)
                        k += 1

    def desk(self, x, y, z, yaw: float = 0.0, w: float = 1.5) -> None:
        with self.at(x, y, z, yaw):
            self.table(0, 0, 0, w, 0.68, 0.75)
            self.chair(0, -0.62, 0, 0.0)
            with self.layer('int'):
                self.cyl(w / 2 - 0.2, 0.12, 0.75, 0.78, 0.09, 0.09, 'brass', '#c9a24f', 8)
                self.cyl(w / 2 - 0.2, 0.12, 0.78, 1.16, 0.012, 0.012, 'brass', '#c9a24f', 5)
                self.cyl(w / 2 - 0.2, 0.12, 1.12, 1.30, 0.13, 0.07, 'lampGlow', '#ffe8b6', 8)

    def rug(self, x0, y0, x1, y1, z, col: str = '#b88a6a', border: str = '#efe6d4') -> None:
        with self.layer('int'):
            self.box(x0, y0, z, x1, y1, z + 0.012, 'fabric', border)
            self.box(x0 + 0.18, y0 + 0.18, z + 0.012, x1 - 0.18, y1 - 0.18, z + 0.02, 'fabric', col)

    def floor_finish(self, x0, y0, x1, y1, z, bkt: str = 'limestone', col: str = '#e9e2d2') -> None:
        with self.layer('int'):
            self.box(x0, y0, z, x1, y1, z + 0.008, bkt, col)

    def bath(self, x0, y0, z, w: float = 2.2, d: float = 1.9, yaw: float = 0.0) -> None:
        """Compact bathroom fit-out: stone vanity, mirror light, wc and a glazed shower."""
        with self.layer('int'), self.at(x0, y0, z, yaw):
            self.box(0.08, 0.06, 0.56, 1.10, 0.56, 0.86, 'teak', '#7a5632')
            self.box(0.06, 0.04, 0.86, 1.12, 0.58, 0.90, 'limestone', '#ebe7e0')
            self.cyl(0.58, 0.30, 0.90, 0.98, 0.19, 0.16, 'limestone', '#f4f1eb', 10)
            self.box(0.20, 0.02, 1.15, 0.96, 0.04, 1.95, 'glassDay', '#93aab5')
            self.box(0.20, 0.02, 1.97, 0.96, 0.07, 2.02, 'lampGlow', '#fff0cc')
            self.box(1.45, 0.06, 0.0, 1.85, 0.66, 0.40, 'limestone', '#f4f1eb')
            self.box(1.45, 0.04, 0.40, 1.85, 0.20, 0.82, 'limestone', '#f4f1eb')
            self.box(w - 0.95, d - 0.95, 0.0, w - 0.02, d - 0.02, 0.04, 'limestone', '#d8d2c4')
            self.box(w - 0.97, d - 0.95, 0.04, w - 0.95, d - 0.02, 2.05, 'railGlass', '#a9c6cc')
            self.cyl(w - 0.48, d - 0.10, 2.0, 2.06, 0.11, 0.11, 'bronze', '#b9bec1', 8)

    def console(self, x, y, z, yaw: float = 0.0, w: float = 1.4, art: str | None = '#7c93a8') -> None:
        with self.layer('int'), self.at(x, y, z, yaw):
            self.box(-w / 2, 0.02, 0.72, w / 2, 0.40, 0.78, 'teak', '#6b4526')
            self.box(-w / 2 + 0.04, 0.05, 0, -w / 2 + 0.10, 0.37, 0.72, 'teak', '#6b4526')
            self.box(w / 2 - 0.10, 0.05, 0, w / 2 - 0.04, 0.37, 0.72, 'teak', '#6b4526')
            self.cyl(-w / 4, 0.2, 0.78, 1.06, 0.07, 0.11, 'brass', '#c9a24f', 8)
            self.cyl(w / 4, 0.2, 0.78, 0.98, 0.10, 0.06, 'cobalt', '#2f6f8f', 8)
            if art:
                self.box(-w / 2 + 0.1, 0.0, 1.20, w / 2 - 0.1, 0.035, 2.0, 'teak', '#4a3120')
                self.box(-w / 2 + 0.16, 0.035, 1.26, w / 2 - 0.16, 0.045, 1.94, 'fabric', art)

    def puja(self, x, y, z, yaw: float = 0.0) -> None:
        """Home mandir alcove: marble plinth, carved teak shrine, brass diya and bell."""
        with self.layer('int'), self.at(x, y, z, yaw):
            self.box(-0.70, 0.0, 0.0, 0.70, 0.62, 0.50, 'limestone', '#f4f0e8')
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


def pack_design(slug: str, title: str, subtitle: str, kit: Kit, core: Sequence[float], entry_u: float,
                entry_span: Sequence[float], walk_floors: list[dict[str, Any]], boundary_meta: dict[str, Any] | None,
                extra: dict[str, Any] | None = None) -> tuple[dict[str, Any], dict[str, Any] | None]:
    """Quantise a finished Kit into (showcase entry, streamed interior payload)."""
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
        'lampAnchors': [[round(p[0] - cx, 3), round(p[1] - cy, 3), p[2]] for p in kit.lamps][:24],
        'dreamDesign': True,
    }
    if extra:
        entry.update(extra)
    return entry, interior_payload


def interior_json(payload: dict[str, Any]) -> str:
    return json.dumps(payload, separators=(',', ':'), sort_keys=True)
