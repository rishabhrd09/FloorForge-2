"""New state-of-the-art walk-in bungalows of Dream Lake City.

Four original traditional-meets-modern designs, each distilled from the architectural DNA of the
four approved flagship houses (Bungalow Part 2's colonnaded heritage verandah, the Grand 40x60's
ivory limestone and teak, Villa Azure's water courts and Villa Aurelia's garden terraces):

  kamal-niwas        Lotus Courtyard Haveli      - Rajput arcade verandah, open lotus courtyard, chhatri sky terrace
  villa-serenissima  Lake Como Palladian Villa   - arched loggia, piano nobile balcony, belvedere altana
  akasha-pavilion    Sky Pavilion Residence      - glass great room, floating teak-screened upper storey, water court
  alpenrose-lakehouse Swiss Alpine Lakehouse     - stone plinth, timber balconies with flower boxes, deep-eaved gable

Every design is a complete house: ground floor, upper floor and sky terrace joined by real stairs,
furnished rooms (streamed as a separate interior payload), a walk collider and its own compound wall
with glowing gate piers, wall planters and wide-open walk-in gates.
"""
from __future__ import annotations

import math
from typing import Any, Callable, Sequence

import numpy as np

from floorforge.dream_bungalow_kit import FLOOR_H, PLINTH, RISER, SLAB, TREAD, WALL_EXT, WALL_INT, Kit, mix, pack_design

PL = PLINTH
F1 = PL + FLOOR_H
F2 = F1 + FLOOR_H
CEIL = FLOOR_H - SLAB


def slab(k: Kit, rect: Sequence[float], voids: Sequence[Sequence[float]], z_top: float, bkt: str, col: str,
         thick: float = SLAB, solid: bool = True) -> None:
    """Floor plate over rect = (x0, y0, x1, y1) with rectangular voids (courtyard, stairwell) cut out."""
    x0, y0, x1, y1 = rect
    xs = sorted({x0, x1, *[v for r in voids for v in (r[0], r[2]) if x0 < v < x1]})
    ys = sorted({y0, y1, *[v for r in voids for v in (r[1], r[3]) if y0 < v < y1]})
    for i in range(len(xs) - 1):
        run_start = None
        for j in range(len(ys) - 1):
            cx, cy = (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2
            hole = any(r[0] < cx < r[2] and r[1] < cy < r[3] for r in voids)
            if not hole and run_start is None:
                run_start = ys[j]
            if run_start is not None and (hole or j == len(ys) - 2):
                end = ys[j] if hole else ys[j + 1]
                k.box(xs[i], run_start, z_top - thick, xs[i + 1], end, z_top, bkt, col, solid)
                if k.ceil and thick >= SLAB - 1e-6 and z_top > PL + 1.0:      # soffit = the ceiling of the room below
                    k.recolour_last(k._where, bkt, (0.0, 0.0, -1.0), k.ceil)
                run_start = None


def floor_plate(k: Kit, rect: Sequence[float], voids: Sequence[Sequence[float]], z: float, bkt: str, col: str) -> None:
    """Streamed floor finish (like Kit.floor_finish) that leaves stairwells and double-height voids open."""
    if bkt == 'limestone' and k.stone_deepen > 0:
        col = mix(col, '#9a8566', k.stone_deepen)
    with k.layer('int'):
        slab(k, rect, voids, z + 0.008, bkt, col, thick=0.008, solid=False)
    k.surfaces.append((rect[0], rect[1], rect[2], rect[3], z + 0.008, bkt, col))


def vprism(k: Kit, axis: str, fixed: float, poly: Sequence[Sequence[float]], t: float, bkt: str, col: str,
           solid: bool = False) -> None:
    """Convex counter-clockwise polygon [(along, z), ...] in the plane of an axis-aligned wall, extruded
    across the thickness t (gable infills, raking stair strings, sloped handrails, truss members)."""
    h0, h1 = fixed - t / 2, fixed + t / 2
    n = len(poly)
    tri: list[list[float]] = []
    for i in range(1, n - 1):
        (a0, z0), (a1, z1), (a2, z2) = poly[0], poly[i], poly[i + 1]
        tri += [[a0, h0, z0], [a1, h0, z1], [a2, h0, z2], [a0, h1, z0], [a2, h1, z2], [a1, h1, z1]]
    for i in range(n):
        (pa, pz), (qa, qz) = poly[i], poly[(i + 1) % n]
        tri += [[pa, h0, pz], [pa, h1, pz], [qa, h1, qz], [pa, h0, pz], [qa, h1, qz], [qa, h0, qz]]
    pts = np.array(tri, dtype=np.float64)
    if axis == 'y':
        pts = pts[:, [1, 0, 2]].reshape(-1, 3, 3)[:, ::-1].reshape(-1, 3)
    k.tris(pts, bkt, col, solid)


def balustrade(k: Kit, p0: Sequence[float], p1: Sequence[float], z: float, h: float = 1.0, col: str = '#ece4d4',
               pitch: float = 0.30, segs: int = 5, pier: float = 2.6, solid: bool = True) -> None:
    """Turned-stone balustrade like Kit.railing('stone') with a tunable baluster pitch / facet count, so
    long terrace runs stay inside the triangle budget without losing the silhouette."""
    (x0, y0), (x1, y1) = p0, p1
    horiz = abs(y1 - y0) < 1e-6
    fixed = y0 if horiz else x0
    a0, a1 = sorted((x0, x1) if horiz else (y0, y1))
    if a1 - a0 < 0.05:
        return

    def hb(lo, hi, d, za, zb):
        if horiz:
            k.box(lo, fixed - d, za, hi, fixed + d, zb, 'limestone', col)
        else:
            k.box(fixed - d, lo, za, fixed + d, hi, zb, 'limestone', col)
    hb(a0, a1, 0.09, z, z + 0.12)
    hb(a0, a1, 0.11, z + h - 0.11, z + h)
    n = max(2, int(round((a1 - a0) / pitch)))
    zm = z + 0.12 + (h - 0.23) * 0.45
    for i in range(n):
        a = a0 + (a1 - a0) * (i + 0.5) / n
        cx, cy = (a, fixed) if horiz else (fixed, a)
        k.cyl(cx, cy, z + 0.12, zm, 0.04, 0.078, 'limestone', col, segs, caps=False)
        k.cyl(cx, cy, zm, z + h - 0.11, 0.078, 0.038, 'limestone', col, segs, caps=False)
    m = max(1, int(round((a1 - a0) / pier))) if pier > 0 else -1
    for i in range(m + 1):
        a = a0 + (a1 - a0) * i / m
        hb(a - 0.11, a + 0.11, 0.11, z, z + h + 0.05)
    if solid:
        if horiz:
            k.collide(a0, fixed - 0.06, z, a1, fixed + 0.06, z + h)
        else:
            k.collide(fixed - 0.06, a0, z, fixed + 0.06, a1, z + h)


def bronze_rail(k: Kit, p0: Sequence[float], p1: Sequence[float], z: float, h: float = 1.0, pitch: float = 0.14,
                solid: bool = True) -> None:
    """Slim bronze picket rail with the silhouette of Kit.railing('bronze'); the pickets are open four-sided
    prisms (their ends are buried in the rails), which is a third cheaper over long courtyard guards."""
    (x0, y0), (x1, y1) = p0, p1
    horiz = abs(y1 - y0) < 1e-6
    fixed = y0 if horiz else x0
    a0, a1 = sorted((x0, x1) if horiz else (y0, y1))
    if a1 - a0 < 0.05:
        return
    col = '#2f3238'

    def hb(lo, hi, d, za, zb):
        if horiz:
            k.box(lo, fixed - d, za, hi, fixed + d, zb, 'bronze', col)
        else:
            k.box(fixed - d, lo, za, fixed + d, hi, zb, 'bronze', col)
    hb(a0, a1, 0.035, z + h - 0.06, z + h)
    hb(a0, a1, 0.025, z + 0.08, z + 0.13)
    n = max(2, int(round((a1 - a0) / pitch)))
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n
        if i % 8 == 0:
            hb(a - 0.015, a + 0.015, 0.015, z, z + h - 0.06)
        else:
            cx, cy = (a, fixed) if horiz else (fixed, a)
            k.cyl(cx, cy, z + 0.13, z + h - 0.06, 0.011, 0.011, 'bronze', col, 4, caps=False)
    if solid:
        if horiz:
            k.collide(a0, fixed - 0.06, z, a1, fixed + 0.06, z + h)
        else:
            k.collide(fixed - 0.06, a0, z, fixed + 0.06, a1, z + h)


def perimeter_rail(k: Kit, rect: Sequence[float], z: float, h: float, style: str, col: str = '#ece4d4',
                   gaps: dict[str, Sequence[tuple[float, float]]] | None = None, pitch: float | None = None,
                   segs: int = 5) -> None:
    """Balustrade around a rectangle; gaps = {'s'|'n'|'w'|'e': [(a0, a1), ...]} leaves openings.
    A stone / bronze rail with an explicit pitch uses the budget-tuned balustrade() / bronze_rail()
    instead of Kit.railing (same silhouette, fewer triangles)."""
    x0, y0, x1, y1 = rect
    gaps = gaps or {}

    def run(p0, p1):
        if style == 'stone' and pitch:
            balustrade(k, p0, p1, z, h, col, pitch, segs)
        elif style == 'bronze' and pitch:
            bronze_rail(k, p0, p1, z, h, pitch)
        else:
            k.railing(p0, p1, z, h, style, col)

    def side(tag, fixed, a0, a1, horiz):
        cur = a0
        for g0, g1 in sorted(gaps.get(tag, ())):
            if g0 - cur > 0.1:
                run((cur, fixed) if horiz else (fixed, cur), (g0, fixed) if horiz else (fixed, g0))
            cur = g1
        if a1 - cur > 0.1:
            run((cur, fixed) if horiz else (fixed, cur), (a1, fixed) if horiz else (fixed, a1))
    side('s', y0, x0, x1, True)
    side('n', y1, x0, x1, True)
    side('w', x0, y0, y1, False)
    side('e', x1, y0, y1, False)


STAIR_W = 2 * 1.05 + 0.12       # dog-leg well across the two flights
STAIR_L = 10 * TREAD + 1.05     # ... and along them (each storey takes 20 risers of 0.165)


def stair_void(x0: float, y0: float, yaw: float = 0.0) -> tuple[float, float, float, float]:
    """Plan rectangle of the well of stair_core(x0, y0, yaw); yaw must be a quarter turn."""
    c, s = round(math.cos(yaw)), round(math.sin(yaw))
    xs = sorted((x0, x0 + c * STAIR_W - s * STAIR_L))
    ys = sorted((y0, y0 + s * STAIR_W + c * STAIR_L))
    return (xs[0], ys[0], xs[1], ys[1])


def stair_core(k: Kit, x0: float, y0: float, yaw: float = 0.0, walls: dict[str, float] | None = None,
               open_ground: bool = False, top_guard: bool = True, tread: str = '#e6dfd0', nosing: str = '#6b4526',
               wall_col: str = '#f4efe4', rail: str = '#5a3a24', levels: Sequence[float] = (PL, F1, F2)) -> None:
    """Two stacked dog-leg stairs (ground -> upper -> sky terrace) with their shaft walls.

    Local frame of Kit.dogleg: flight one climbs +y on the east half from (x0, y0), the half landing is
    at the far end, flight two returns on the west half and arrives back at y0. `walls` maps the shaft
    sides 'w' / 'n' / 'e' to the height their wall rises to; with open_ground the east wall starts at the
    upper floor so the first flight stands open in the hall behind a raking handrail. The ground stair
    is built up solid (no walk-under voids) and the top landing gets a guard over the lower flight.
    """
    z0, z1, z2 = levels
    n = int(math.ceil((z1 - z0) / RISER - 1e-6))
    n += n % 2
    half = n // 2
    rise = (z1 - z0) / n
    run = half * TREAD
    zm = z0 + rise * half
    xe = 1.05 + 0.12
    with k.at(x0, y0, 0.0, yaw):
        k.dogleg(0.0, 0.0, z0, z1, col=tread, nosing=nosing)
        k.dogleg(0.0, 0.0, z1, z2, col=tread, nosing=nosing)
        for i in range(3, half):                                    # masonry under the first flight
            k.box(xe, i * TREAD, z0, STAIR_W, (i + 1) * TREAD, z0 + i * rise - 0.34, 'limestone', tread)
        k.box(0.0, run, z0, STAIR_W, run + 1.05, zm - 0.18, 'limestone', tread, True)
        for i in range(half):                                       # ... and under the return flight
            zb = zm - 0.18 if i < 3 else zm + i * rise - 0.34
            k.box(0.0, run - (i + 1) * TREAD, z0, 1.05, run - i * TREAD, zb, 'limestone', tread)
        k.collide(0.0, 0.02, z0, 1.05, run, z0 + 1.45)
        for side, top in (walls or {}).items():
            base = z1 - SLAB if (side == 'e' and open_ground) else z0
            if side == 'w':
                k.wall((-0.07, 0.0), (-0.07, STAIR_L + 0.13), base, top, [], col=wall_col, t=0.12, exterior=False)
            elif side == 'e':
                k.wall((STAIR_W + 0.07, 0.0), (STAIR_W + 0.07, STAIR_L + 0.13), base, top, [], col=wall_col, t=0.12, exterior=False)
            else:
                k.wall((-0.13, STAIR_L + 0.07), (STAIR_W + 0.13, STAIR_L + 0.07), base, top, [], col=wall_col, t=0.12, exterior=False)
        if open_ground:
            xr = STAIR_W - 0.045
            vprism(k, 'y', xr, [(0.0, z0 + 0.92), (run, zm + 0.92), (run, zm + 0.98), (0.0, z0 + 0.98)], 0.05, 'teak', rail)
            k.box(xr - 0.025, run, zm + 0.92, xr + 0.025, run + 1.05, zm + 0.98, 'teak', rail)
            for i in range(0, half, 2):
                yy = (i + 0.5) * TREAD
                k.box(xr - 0.012, yy - 0.012, z0 + (i + 1) * rise, xr + 0.012, yy + 0.012, z0 + 0.92 + yy / run * (zm - z0), 'bronze', '#2f3238')
            for yy in (run + 0.35, run + 0.95):
                k.box(xr - 0.012, yy - 0.012, zm, xr + 0.012, yy + 0.012, zm + 0.92, 'bronze', '#2f3238')
            k.collide(STAIR_W - 0.07, run, zm, STAIR_W, run + 1.05, zm + 1.0)
        if top_guard:                                               # parapet over the flight that starts a storey below
            k.box(xe - 0.06, -0.12, z2, STAIR_W + 0.13, 0.0, z2 + 1.0, 'stucco', wall_col, True)


def front_garden(k: Kit, gate_u: float, y_gate: float, y_steps: float, width: float = 2.4, paver: str = '#b9a98c',
                 edge: str = '#e7dfd0', urns: bool = True, pools: Sequence[tuple[float, float, float, float]] = ()) -> None:
    """Axial arrival walk from the gate to the entrance steps with clipped borders and optional rills."""
    k.box(gate_u - width / 2, y_gate, 0.0, gate_u + width / 2, y_steps, 0.035, 'paver', paver, True)
    for sx in (-1, 1):
        k.box(gate_u + sx * (width / 2) - 0.07, y_gate, 0.0, gate_u + sx * (width / 2) + 0.07, y_steps, 0.085, 'limestone', edge)
    n = max(2, int((y_steps - y_gate) / 2.6))
    for i in range(n):
        yy = y_gate + (y_steps - y_gate) * (i + 0.5) / n
        for sx in (-1, 1):
            k.lamp(gate_u + sx * (width / 2 + 0.38), yy, 0.0, 'bollard')
            k.plant('boxball', gate_u + sx * (width / 2 + 1.05), yy + 0.5, 0.0, s=0.42)
    if urns:
        for sx in (-1, 1):
            k.urn(gate_u + sx * (width / 2 + 0.55), y_steps - 0.55, 0.0)
    for (px0, py0, px1, py1) in pools:
        k.water_court(px0, py0, px1, py1, 0.10, depth=0.30)


def outdoor_lounge(k: Kit, x: float, y: float, z: float, yaw: float = 0.0, fabric: str = '#e9e1d0') -> None:
    """Weather-teak terrace sofa set (kept in the always-resident exterior layer)."""
    with k.at(x, y, z, yaw):
        k.box(-1.1, 0, 0.08, 1.1, 0.85, 0.30, 'teak', '#7a5632')
        k.box(-1.1, 0, 0.30, 1.1, 0.80, 0.44, 'fabric', fabric)
        k.box(-1.1, 0, 0.30, 1.1, 0.16, 0.80, 'teak', '#7a5632')
        k.box(-0.95, 0.14, 0.44, 0.95, 0.30, 0.78, 'fabric', fabric)
        k.box(-0.55, 1.35, 0.0, 0.55, 2.0, 0.36, 'teak', '#7a5632')
        k.box(-0.60, 1.30, 0.36, 0.60, 2.05, 0.40, 'limestone', '#e7dfd0')
        for sx in (-1, 1):
            k.box(sx * 1.75 - 0.38, 0.9, 0.08, sx * 1.75 + 0.38, 1.7, 0.30, 'teak', '#7a5632')
            k.box(sx * 1.75 - 0.36, 0.92, 0.30, sx * 1.75 + 0.36, 1.68, 0.44, 'fabric', fabric)
            xa, xb = sorted((sx * 2.13, sx * 1.97))
            k.box(xa, 0.9, 0.30, xb, 1.7, 0.78, 'teak', '#7a5632')


def garden_bench(k: Kit, x: float, y: float, z: float, yaw: float = 0.0, w: float = 1.7, wood: str = '#7a5632',
                 cushion: str | None = '#efe6d2') -> None:
    """Slatted teak bench facing local +y."""
    with k.at(x, y, z, yaw):
        k.box(-w / 2, 0.0, 0.38, w / 2, 0.52, 0.44, 'teak', wood, True)
        k.box(-w / 2, 0.0, 0.44, w / 2, 0.06, 0.88, 'teak', wood)
        for sx in (-1, 1):
            k.box(sx * (w / 2 - 0.04) - 0.04, 0.0, 0.0, sx * (w / 2 - 0.04) + 0.04, 0.52, 0.62, 'teak', wood)
        if cushion:
            k.box(-w / 2 + 0.1, 0.07, 0.44, w / 2 - 0.1, 0.50, 0.50, 'fabric', cushion)


# ====================================================================================================
# 1. KAMAL NIWAS - Lotus Courtyard Haveli
# ====================================================================================================
def build_kamal_niwas() -> tuple[dict[str, Any], dict[str, Any] | None]:
    k = Kit()
    k.paint, k.ceil = '#e4d4b8', '#e0d0b4'      # warm lime-plastered rooms under sandstone-toned soffits
    k.tile = 0.9                                # large Kota-style slabs
    IV, JAIS, MARBLE, TEAK = '#f1e9d8', '#dcaa62', '#f3efe6', '#6b4526'
    H = 8.0      # half core
    R = 3.9      # inner ring wall
    C = 2.5      # courtyard half
    VD = 2.4     # verandah depth
    court = (-C, -C, C, C)
    SX0, SY0 = -H + 0.12, 0.0                                   # dog-leg stair against the west wall
    well = (SX0, SY0, SX0 + 2.22, SY0 + 10 * TREAD + 1.05)
    wx1 = well[2] + 0.06

    # ---- plinth, floors -------------------------------------------------------------------------------
    k.box(-H - 0.12, -H - VD - 0.12, 0.0, H + 0.12, H + 0.12, PL - SLAB, 'plinth', '#a59d8e', True)
    slab(k, (-H, -H - VD, H, H), [court], PL, 'limestone', '#e9e1d0')
    k.box(-C, -C, PL - 0.36, C, C, PL - 0.16, 'jaisalmer', '#d9b07a', True)       # sunken courtyard floor
    for sx, sy in ((1, 0), (-1, 0), (0, 1), (0, -1)):                               # one step down on all four sides
        if sx:
            xa, xb = sorted((sx * C, sx * (C - 0.32)))
            k.box(xa, -C, PL - 0.36, xb, C, PL - 0.02, 'limestone', MARBLE, True)
        else:
            ya, yb = sorted((sy * C, sy * (C - 0.32)))
            k.box(-C, ya, PL - 0.36, C, yb, PL - 0.02, 'limestone', MARBLE, True)
    with k.at(0, 0, PL - 0.16):
        k.water_court(-1.35, -1.35, 1.35, 1.35, 0.30, depth=0.30, coping=MARBLE, fountain=True)
    slab(k, (-H, -H - VD, H, H), [court, well], F1, 'limestone', '#e9e1d0')
    slab(k, (-H - 0.35, -H - 0.35, H + 0.35, H + 0.35), [(-C - 0.05, -C - 0.05, C + 0.05, C + 0.05), well], F2, 'limestone', '#ebe3d2')
    k.box(-H - 0.55, -H - 0.55, F2 - 0.26, H + 0.55, -H - 0.35, F2 - 0.18, 'jaisalmer', JAIS)   # deep chajja shade band
    k.box(-H - 0.55, H + 0.35, F2 - 0.26, H + 0.55, H + 0.55, F2 - 0.18, 'jaisalmer', JAIS)
    k.box(-H - 0.55, -H - 0.35, F2 - 0.26, -H - 0.35, H + 0.35, F2 - 0.18, 'jaisalmer', JAIS)
    k.box(H + 0.35, -H - 0.35, F2 - 0.26, H + 0.55, H + 0.35, F2 - 0.18, 'jaisalmer', JAIS)

    # ---- entrance verandah: seven cusped Rajput bays ---------------------------------------------------------
    k.arcade((-H, -H - VD + 0.2), (H, -H - VD + 0.2), PL, F1 - SLAB, 7, 'jaisalmer', JAIS, 'cusped', 'rajput', r=0.17, t=0.34)
    k.arcade((-H + 0.2, -H - VD + 0.2), (-H + 0.2, -H), PL, F1 - SLAB, 1, 'jaisalmer', JAIS, 'cusped', 'rajput', r=0.17, t=0.34, end_cols=False)
    k.arcade((H - 0.2, -H - VD + 0.2), (H - 0.2, -H), PL, F1 - SLAB, 1, 'jaisalmer', JAIS, 'cusped', 'rajput', r=0.17, t=0.34, end_cols=False)
    for i in range(3):
        k.box(-2.0, -H - VD - 0.30 * (i + 1), 0.0, 2.0, -H - VD - 0.30 * i, PL - 0.15 * (i + 1) + 0.0, 'limestone', MARBLE, True)
    for sx in (-1, 1):
        k.box(sx * 2.0 - 0.22, -H - VD - 0.95, 0.0, sx * 2.0 + 0.22, -H - VD, PL + 0.25, 'jaisalmer', JAIS, True)
        k.urn(sx * 2.0, -H - VD - 0.5, PL + 0.25, col=MARBLE, s=0.8, plant='boxball')
        k.lamp(sx * 4.57, -H - VD + 0.2, F1 - SLAB - 0.55, 'lantern')
    k.lamp(0.0, -H - VD + 0.9, F1 - SLAB - 0.05, 'lantern')
    k.swing_seat(-5.6, -H - VD / 2, F1 - SLAB, PL, 0.0)
    with k.at(5.4, -H - VD / 2 - 0.1, PL, math.pi):
        k.box(-0.9, -0.3, 0.0, 0.9, 0.3, 0.42, 'teak', TEAK)
        k.box(-0.9, 0.24, 0.42, 0.9, 0.30, 0.90, 'teak', TEAK)
        k.box(-0.85, -0.26, 0.42, 0.85, 0.22, 0.50, 'fabric', '#b4553f')
    # First-floor balcony over the verandah
    perimeter_rail(k, (-H, -H - VD, H, -H), F1, 1.0, 'stone', MARBLE, gaps={'n': [(-H, H)]}, pitch=0.30)

    # ---- ground floor walls -------------------------------------------------------------------------------------
    W = dict(col=IV, trim=MARBLE, frame=TEAK)
    k.wall((-H, -H), (H, -H), PL, F1 - SLAB, [
        {'at': 1.9, 'w': 1.5, 'hood': True}, {'at': 4.5, 'w': 1.5, 'hood': True},
        {'at': H, 'w': 1.9, 'kind': 'door', 'head': 2.6, 'leaf_col': '#5a3620'},
        {'at': 2 * H - 4.5, 'w': 1.5, 'hood': True}, {'at': 2 * H - 1.9, 'w': 1.5, 'hood': True},
    ], out_dir=-1, **W)
    k.wall((-H, H), (H, H), PL, F1 - SLAB, [
        {'at': 3.0, 'w': 1.8, 'hood': True}, {'at': 11.6, 'w': 4.4, 'kind': 'slider', 'head': 2.6},
    ], out_dir=1, **W)
    k.wall((-H, -H), (-H, H), PL, F1 - SLAB, [
        {'at': 2.1, 'w': 1.5, 'hood': True}, {'at': 5.5, 'w': 1.4, 'hood': True},
        {'at': 9.9, 'w': 1.0, 'sill': 1.3, 'head': 2.7}, {'at': 13.9, 'w': 1.5, 'hood': True},
    ], out_dir=-1, **W)
    k.wall((H, -H), (H, H), PL, F1 - SLAB, [
        {'at': 2.1, 'w': 1.5, 'hood': True}, {'at': 6.4, 'w': 1.6, 'sill': 1.1, 'hood': True, 'curtain': False},
        {'at': 10.4, 'w': 0.9, 'sill': 1.2, 'head': 2.4}, {'at': 13.9, 'w': 1.5, 'hood': True},
    ], out_dir=1, **W)
    P = dict(col='#e4d4b8', t=WALL_INT, exterior=False, frame=TEAK)
    ARCH = {'kind': 'arch', 'style': 'cusped', 'head': 2.75}
    k.wall((-R, -R), (R, -R), PL, F1 - SLAB, [{**ARCH, 'at': R, 'w': 2.4}], **P)            # foyer -> courtyard gallery
    k.wall((-R, R), (R, R), PL, F1 - SLAB, [{**ARCH, 'at': R + 0.9, 'w': 2.4}], **P)        # lounge -> gallery
    k.wall((-R, -R), (-R, R), PL, F1 - SLAB, [
        {'kind': 'door', 'at': 1.5, 'w': 1.0, 'swing': -1}, {**ARCH, 'at': 3.35, 'w': 1.5},
        {**ARCH, 'at': 5.6, 'w': 1.5}], **P)
    k.wall((R, -R), (R, R), PL, F1 - SLAB, [
        {'kind': 'door', 'at': 2.4, 'w': 1.0, 'swing': 1}, {**ARCH, 'at': 6.3, 'w': 1.3}], **P)
    k.wall((-1.6, -H), (-1.6, -R), PL, F1 - SLAB, [{**ARCH, 'at': 2.0, 'w': 2.2}], **P)
    k.wall((1.6, -H), (1.6, -R), PL, F1 - SLAB, [{**ARCH, 'at': 2.0, 'w': 2.2}], **P)
    k.wall((-H, -R), (-R, -R), PL, F1 - SLAB, [], **P)
    k.wall((R, -R), (H, -R), PL, F1 - SLAB, [{'kind': 'door', 'at': 2.2, 'w': 0.95, 'swing': 1}], **P)
    k.wall((-H, -0.95), (-R, -0.95), PL, F1 - SLAB, [], **P)
    k.wall((R, 1.0), (H, 1.0), PL, F1 - SLAB, [], **P)
    k.wall((-H, R), (-R, R), PL, F1 - SLAB, [{'kind': 'door', 'at': 3.25, 'w': 0.95, 'swing': 1}], **P)
    k.wall((R, R), (H, R), PL, F1 - SLAB, [], **P)
    k.wall((-1.6, R), (-1.6, H), PL, F1 - SLAB, [], **P)
    k.wall((-3.9, 5.9), (-1.6, 5.9), PL, F1 - SLAB, [], **P)
    k.wall((-3.9, 5.9), (-3.9, H), PL, F1 - SLAB, [{'kind': 'door', 'at': 1.0, 'w': 0.85, 'swing': 1}], **P)
    # Stair core wall (all storeys) + both dog-leg stairs
    k.wall((wx1, SY0 + TREAD), (wx1, well[3]), PL, F2 + 2.5, [], col='#e4d4b8', t=WALL_INT, exterior=False)
    st = k.dogleg(SX0, SY0, PL, F1)
    k.dogleg(SX0, SY0, F1, F2)

    # ---- courtyard arcades (two storeys) -----------------------------------------------------------------------------
    for z0, z1 in ((PL, F1 - SLAB), (F1, F2 - SLAB)):
        k.arcade((-C, -C), (C, -C), z0, z1, 3, 'jaisalmer', JAIS, 'cusped', 'rajput', r=0.13, t=0.26, beam=0.34)
        k.arcade((-C, C), (C, C), z0, z1, 3, 'jaisalmer', JAIS, 'cusped', 'rajput', r=0.13, t=0.26, beam=0.34)
        k.arcade((-C, -C), (-C, C), z0, z1, 3, 'jaisalmer', JAIS, 'cusped', 'rajput', r=0.13, t=0.26, beam=0.34, end_cols=False)
        k.arcade((C, -C), (C, C), z0, z1, 3, 'jaisalmer', JAIS, 'cusped', 'rajput', r=0.13, t=0.26, beam=0.34, end_cols=False)
    perimeter_rail(k, (-C + 0.02, -C + 0.02, C - 0.02, C - 0.02), F1, 0.95, 'bronze', pitch=0.14)
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        k.lamp(sx * (C + 0.7), sy * (C + 0.7), F1 - SLAB - 0.05, 'lantern')
        k.plant('bougainvillea_pot' if sx == sy else 'topiary', sx * (C - 0.55), sy * (C - 0.55), PL - 0.16, s=0.85 if sx == sy else 0.75)

    # ---- first floor walls -----------------------------------------------------------------------------------------------
    JH = {'kind': 'french', 'w': 1.5, 'head': 2.45}
    k.wall((-H, -H), (H, -H), F1, F2 - SLAB, [
        {**JH, 'at': 3.2}, {'at': 5.6, 'w': 1.2, 'shutter': '#7a8f6a'},
        {'at': H, 'w': 2.6, 'kind': 'slider', 'head': 2.6},
        {'at': 2 * H - 5.6, 'w': 1.2, 'shutter': '#7a8f6a'}, {**JH, 'at': 2 * H - 3.2},
    ], out_dir=-1, **W)
    k.wall((-H, H), (H, H), F1, F2 - SLAB, [
        {'at': 3.0, 'w': 1.8, 'hood': True}, {**JH, 'at': 9.2, 'w': 1.8}, {'at': 13.2, 'w': 1.6, 'hood': True},
    ], out_dir=1, **W)
    k.wall((-H, -H), (-H, H), F1, F2 - SLAB, [
        {'at': 2.1, 'w': 1.5, 'hood': True}, {'at': 5.6, 'w': 0.9, 'sill': 1.3, 'head': 2.3},
        {'at': 9.9, 'w': 1.0, 'sill': 1.3, 'head': 2.7}, {'at': 13.9, 'w': 1.5, 'hood': True},
    ], out_dir=-1, **W)
    k.wall((H, -H), (H, H), F1, F2 - SLAB, [
        {'at': 2.1, 'w': 1.5, 'hood': True}, {'at': 5.4, 'w': 0.9, 'sill': 1.3, 'head': 2.3},
        {'at': 10.0, 'w': 1.8, 'hood': True}, {'at': 13.9, 'w': 1.5, 'hood': True},
    ], out_dir=1, **W)
    DR = {'kind': 'door', 'w': 0.95}
    k.wall((-R, -R), (R, -R), F1, F2 - SLAB, [{**DR, 'at': 1.2, 'swing': -1}, {**ARCH, 'at': R, 'w': 2.2}, {**DR, 'at': 2 * R - 1.2, 'swing': -1}], **P)
    k.wall((-R, R), (R, R), F1, F2 - SLAB, [{**DR, 'at': 1.2, 'swing': 1}, {**DR, 'at': 2 * R - 1.4, 'swing': 1}], **P)
    k.wall((-R, -R), (-R, R), F1, F2 - SLAB, [{**ARCH, 'at': 3.35, 'w': 1.5}, {**ARCH, 'at': 5.6, 'w': 1.5}], **P)
    k.wall((R, -R), (R, R), F1, F2 - SLAB, [{**DR, 'at': 1.2, 'swing': 1}, {**DR, 'at': 5.0, 'swing': 1}], **P)
    k.wall((-1.6, -H), (-1.6, -R), F1, F2 - SLAB, [], **P)
    k.wall((1.6, -H), (1.6, -R), F1, F2 - SLAB, [], **P)
    k.wall((-H, -R), (-R, -R), F1, F2 - SLAB, [{**DR, 'at': 1.4, 'swing': 1}], **P)
    k.wall((R, -R), (H, -R), F1, F2 - SLAB, [], **P)
    k.wall((-H, -0.95), (-R, -0.95), F1, F2 - SLAB, [], **P)
    k.wall((R, -1.5), (H, -1.5), F1, F2 - SLAB, [], **P)
    k.wall((-H, R), (-R, R), F1, F2 - SLAB, [], **P)
    k.wall((R, R), (H, R), F1, F2 - SLAB, [], **P)
    k.wall((-1.6, R), (-1.6, H), F1, F2 - SLAB, [], **P)
    # Jharokha balconies (front bedrooms) and rear lake balcony
    for cx in (-H + 3.2, H - 3.2):
        k.box(cx - 1.15, -H - VD + 0.0, F1, cx + 1.15, -H, F1 + 0.001, 'limestone', MARBLE)
    k.box(-0.4, H, F1 - SLAB, 3.0, H + 1.5, F1, 'limestone', MARBLE, True)
    for bx in (-0.25, 2.85):
        k.box(bx - 0.10, H, F1 - 0.62, bx + 0.10, H + 1.3, F1 - SLAB, 'jaisalmer', JAIS)
    perimeter_rail(k, (-0.4, H, 3.0, H + 1.5), F1, 1.0, 'stone', MARBLE, gaps={'s': [(-0.4, 3.0)]}, pitch=0.30)

    # ---- sky terrace ------------------------------------------------------------------------------------------------------
    perimeter_rail(k, (-H - 0.2, -H - 0.2, H + 0.2, H + 0.2), F2, 1.0, 'stone', MARBLE, pitch=0.32)
    perimeter_rail(k, (-C - 0.12, -C - 0.12, C + 0.12, C + 0.12), F2, 1.0, 'bronze', pitch=0.14)
    for sx, sy in ((-1, -1), (1, -1), (1, 1)):
        k.chhatri(sx * (H - 1.55), sy * (H - 1.55), F2, r=1.12, h=2.3, col=MARBLE)
    # Stair pavilion (mumty) crowned with the fourth chhatri dome
    mx0, my0, mx1, my1 = -H, SY0 - 1.5, wx1 + 0.05, well[3] + 0.2
    k.wall((mx0, my0), (mx1, my0), F2, F2 + 2.5, [{'kind': 'door', 'at': 0.9, 'w': 1.0, 'leaf': False}], col=IV, t=0.2)
    k.wall((mx0, my1), (mx1, my1), F2, F2 + 2.5, [], col=IV, t=0.2)
    k.wall((mx0 + 0.1, my0), (mx0 + 0.1, my1), F2, F2 + 2.5, [{'at': 2.6, 'w': 1.0, 'sill': 1.0}], col=IV, t=0.2, out_dir=-1)
    k.wall((mx1, my0), (mx1, SY0 + TREAD), F2, F2 + 2.5, [], col=IV, t=0.2)
    k.box(mx0 - 0.3, my0 - 0.3, F2 + 2.5, mx1 + 0.3, my1 + 0.3, F2 + 2.64, 'limestone', MARBLE, True)
    k.dome((mx0 + mx1) / 2, (my0 + my1) / 2, F2 + 2.64, 1.15, 1.0, 'limestone', MARBLE, 12, 5, onion=0.16)
    k.cyl((mx0 + mx1) / 2, (my0 + my1) / 2, F2 + 3.62, F2 + 3.9, 0.10, 0.03, 'brass', '#d2ad5c', 6)
    k.pergola(1.0, 3.6, 6.2, 7.2, F2, 2.45, '#6b4a2c')
    outdoor_lounge(k, 3.6, 4.2, F2, 0.0)
    for px, py in ((-2.6, 6.9), (6.9, 0.0), (0.0, -6.9), (6.9, -3.2)):
        k.urn(px, py, F2, col=MARBLE, s=0.85, plant='bougainvillea_pot')

    # ---- interiors (streamed) ------------------------------------------------------------------------------------------------
    k.drape = '#ecdfc6'
    z = PL
    zc = F1 - SLAB
    # drawing room (front west)
    k.floor_finish(-H + 0.12, -H + 0.12, -1.66, -R - 0.06, z, 'teak', '#8a6238')
    k.rug(-6.9, -7.2, -2.9, -4.7, z + 0.008, '#a8553f')
    k.sofa(-4.9, -7.5, z, 0.0, w=2.6, fabric='#e4dccb', cushion='#b4553f')
    k.armchair(-7.1, -5.6, z, -math.pi / 2)
    k.armchair(-2.7, -5.6, z, math.pi / 2, fabric='#b08a5a')
    k.table(-4.9, -5.6, z, 1.2, 0.7, 0.40, top='#f3efe6', top_bkt='limestone')
    k.console(-4.9, -R - 0.10, z, math.pi, w=1.8, art='#c9743f')
    k.side_table(-6.75, -7.1, z)
    k.floor_lamp(-2.2, -7.5, z)
    k.planter(-7.4, -4.4, z, 'palm_pot', 0.85)
    with k.layer('int'), k.at(-H + 0.12, -4.6, 0.0, -math.pi / 2):
        k.picture(0.0, 0.0, z + 1.25, 0.8, 1.0, '#7c93a8', frame='#c9a24f', frame_bkt='brass')
    # foyer
    k.floor_finish(-1.54, -H + 0.12, 1.54, -R - 0.06, z, 'limestone', '#f1ece2')
    k.floor_finish(-0.9, -7.2, 0.9, -4.7, z + 0.003, 'jaisalmer', '#dcb27a', edge=0.0)
    k.console(-1.52, -4.4, z, -math.pi / 2, w=0.9, art=None)
    with k.layer('int'), k.at(-1.54, -4.4, 0.0, -math.pi / 2):
        k.mirror(0.0, 0.0, z + 1.15, 0.7, 1.0)
    k.planter(1.2, -4.3, z, 'palm_pot', 0.8)
    with k.layer('int'), k.at(1.3, -7.55, z, math.pi / 2):                     # shoe bench by the door
        k.box(-0.32, 0.0, 0.30, 0.32, 0.36, 0.44, 'fabric', '#b4553f', soft=0.6)
        k.box(-0.30, 0.02, 0.0, 0.30, 0.34, 0.30, 'teak', TEAK, skip='t')
        k.block(-0.32, 0.0, 0.32, 0.36, 0.44)
    with k.layer('int'):
        k.lamp(0.0, -6.0, zc, 'pendant')
        k.lamp(-4.9, -6.0, zc, 'pendant')
        for dx in (-0.6, 0.6):
            k.lamp(4.9 + dx, -5.9, zc, 'dome')
        k.lamp(4.6, 5.9, zc, 'pendant')
        k.lamp(-5.6, -2.4, zc, 'flush')
        k.lamp(5.6, -1.6, zc, 'flush')
        k.lamp(-5.6, 6.0, zc, 'flush')
        k.lamp(-0.4, 6.4, zc, 'flush')
    # dining room (front east)
    k.floor_finish(1.66, -H + 0.12, H - 0.12, -R - 0.06, z, 'limestone', '#ebe5d8')
    k.rug(2.9, -7.2, 6.9, -4.6, z + 0.008, '#55704e')
    k.dining(4.9, -5.9, z, seats=8, along='x')
    k.console(4.9, -R - 0.10, z, math.pi, w=1.9, art='#55704e')
    k.planter(7.3, -4.4, z, 'palm_pot', 0.85)
    # study (west)
    k.floor_finish(-H + 0.12, -R + 0.06, -R - 0.06, -1.01, z, 'teak', '#7d5630')
    k.shelf(-7.7, -1.01, z, 2.8, 'x', -1)
    k.desk(-7.42, -2.75, z, math.pi / 2)
    k.rug(-6.5, -3.5, -4.4, -1.6, z + 0.008, '#3f5d73')
    k.armchair(-4.9, -3.8, z, 0.0, fabric='#8b9d7a')
    # kitchen (east) and mandir
    k.floor_finish(R + 0.06, -R + 0.06, H - 0.12, 0.94, z, 'limestone', '#e7e0d0')
    k.kitchen(H - 0.14, -R + 0.2, z, 4.4, 'y', flip=1, front='#5c7460', island=False)
    k.table(5.3, -1.6, z, 0.9, 1.6, 0.90, top='#ebe7e0', top_bkt='limestone')
    for sx in (5.0, 5.6):
        k.stool(sx, -0.45, z)
    k.puja(6.1, R - 0.76, z, 0.0)
    k.floor_finish(R + 0.06, 1.06, H - 0.12, R - 0.06, z, 'limestone', '#f6f2ea')
    k.rug(5.2, 1.5, 7.0, 3.0, z + 0.008, '#b4553f', border='#e2b56c')
    # garden lounge (rear) with the lake slider
    k.floor_finish(-1.54, R + 0.06, H - 0.12, H - 0.12, z, 'teak', '#8a6238')
    k.sofa(4.6, R + 0.08, z, 0.0, w=3.0, fabric='#dcd3c0', cushion='#3f5d73')
    k.rug(2.9, 4.5, 6.3, 6.9, z + 0.008, '#7c93a8')
    k.table(4.6, 5.75, z, 1.3, 0.7, 0.40)
    k.shelf(H - 0.14, 4.3, z, 2.6, 'y', 1, h=1.9)
    k.armchair(6.85, 5.75, z, math.pi / 2, fabric='#c9b79a')
    k.side_table(2.75, 4.35, z)
    k.armchair(-0.6, 7.8, z, math.pi, fabric='#8b9d7a')
    k.floor_lamp(-1.25, 7.55, z)
    k.planter(-1.15, 4.4, z, 'palm_pot', 0.9)
    with k.layer('int'), k.at(-1.54, 6.0, 0.0, -math.pi / 2):
        k.picture(0.0, 0.0, z + 1.2, 1.5, 0.95, '#3f5d73')
    # guest bedroom + bath (rear west)
    k.floor_finish(-H + 0.12, R + 0.06, -1.66, H - 0.12, z, 'teak', '#8f6a42')
    k.bed(-7.82, 6.1, z, -math.pi / 2, w=1.7, accent='#8b9d7a')
    k.rug(-6.6, 4.9, -4.5, 7.3, z + 0.008, '#c9b79a')
    k.wardrobe(-1.68, 4.02, z, 1.8, 'y', 1)
    k.bath(-3.84, 5.98, z, 2.1, 1.9)
    z = F1
    zc = F2 - SLAB
    # master suite (front west)
    k.floor_finish(-H + 0.12, -H + 0.12, -1.66, -R - 0.06, z, 'teak', '#8a6238')
    k.bed(-1.68, -6.3, z, math.pi / 2, w=1.9, accent='#b4553f', bench=True)
    k.rug(-5.6, -7.5, -2.6, -5.1, z + 0.008, '#c9a27a')
    k.armchair(-7.8, -5.9, z, -math.pi / 2)
    k.side_table(-7.5, -6.75, z, lamp=False)
    k.wardrobe(-6.0, -R - 0.06, z, 2.6, 'x', -1)
    # family lounge over the foyer, opening to the jharokha balcony
    k.floor_finish(-1.54, -H + 0.12, 1.54, -R - 0.06, z, 'teak', '#94693c')
    k.sofa(-1.5, -6.1, z, -math.pi / 2, w=2.2, fabric='#e4dccb', cushion='#55704e')
    k.table(0.05, -6.1, z, 0.8, 0.8, 0.42, round_top=True)
    k.rug(-0.95, -7.1, 1.15, -5.1, z + 0.008, '#8c4a3c', border='#e2b56c')
    k.planter(1.2, -4.5, z, 'bougainvillea_pot', 0.7)
    with k.layer('int'), k.at(1.54, -6.1, 0.0, math.pi / 2):
        k.picture(0.0, 0.0, z + 1.15, 1.3, 0.9, '#b4553f')
    # east bedroom
    k.floor_finish(1.66, -H + 0.12, H - 0.12, -R - 0.06, z, 'teak', '#8a6238')
    k.bed(4.9, -R - 0.08, z, math.pi, w=1.8, accent='#3f5d73', bench=True)
    k.rug(3.2, -7.4, 6.6, -5.3, z + 0.008, '#8fa3ad')
    k.wardrobe(H - 0.14, -7.6, z, 2.6, 'y', 1)
    k.armchair(2.3, -7.5, z, -math.pi / 4, fabric='#c9b79a')
    # baths
    k.floor_finish(-H + 0.12, -R + 0.06, -R - 0.06, -1.01, z, 'limestone', '#f1ede4')
    k.bath(-R - 0.08, -3.8, z, 2.75, 3.85, math.pi / 2)
    k.floor_finish(R + 0.06, -R + 0.06, H - 0.12, -1.56, z, 'limestone', '#f1ede4')
    k.bath(R + 0.1, -3.8, z, 3.7, 2.2)
    # study (east)
    k.floor_finish(R + 0.06, -1.44, H - 0.12, R - 0.06, z, 'teak', '#7d5630')
    k.desk(7.5, 2.0, z, -math.pi / 2)
    k.shelf(R + 0.08, 1.75, z, 2.0, 'y', -1)
    k.rug(4.9, -0.9, 7.1, 1.2, z + 0.008, '#8c4a3c')
    k.planter(6.3, -1.3, z, 'bougainvillea_pot', 0.7)
    k.floor_lamp(7.4, -1.1, z)
    # rear bedrooms
    k.floor_finish(-1.54, R + 0.06, H - 0.12, H - 0.12, z, 'teak', '#8a6238')
    k.bed(5.0, H - 0.14, z, math.pi, w=1.8, accent='#c9a24f')
    k.rug(3.4, 4.6, 6.6, 6.2, z + 0.008, '#c9b79a')
    k.wardrobe(H - 0.14, 4.1, z, 1.7, 'y', 1)
    k.desk(-1.2, 5.6, z, math.pi / 2, w=1.3)
    k.planter(-1.15, 7.5, z, 'palm_pot', 0.8)
    k.floor_finish(-H + 0.12, R + 0.06, -1.66, H - 0.12, z, 'teak', '#8f6a42')
    k.bed(-5.6, H - 0.14, z, math.pi, w=1.7, accent='#7a5a86')
    k.rug(-7.0, 4.6, -4.2, 6.1, z + 0.008, '#b9a7c0')
    k.wardrobe(-1.74, 4.4, z, 2.4, 'y', 1)
    with k.layer('int'):
        k.lamp(-4.8, -6.2, zc, 'pendant')
        k.lamp(4.9, -6.2, zc, 'pendant')
        k.lamp(0.0, -6.1, zc, 'pendant')
        k.lamp(5.9, 0.9, zc, 'flush')
        k.lamp(4.0, 6.0, zc, 'flush')
        k.lamp(-5.0, 5.8, zc, 'flush')
        k.lamp(-5.9, -2.4, zc, 'flush')
        k.lamp(5.0, -2.7, zc, 'flush')
    # sky-terrace dining on the east walk
    k.dining(5.0, -0.3, F2, seats=4, along='y', top='#7a5632', seat='#efe6d2', dressed=False)

    # ---- compound and garden -----------------------------------------------------------------------------------------------
    cb = (-11.2, -15.4, 11.2, 12.2)
    meta = k.compound(*cb, gates=[(-2.1, 2.1)], style={'pier': '#f1e9d8', 'band': JAIS, 'rear_open': True})
    front_garden(k, 0.0, cb[1] + 0.3, -H - VD - 0.9, 2.6, paver='#c9a57a', edge=MARBLE,
                 pools=[(-8.6, -14.0, -3.2, -12.0), (3.2, -14.0, 8.6, -12.0)])
    k.box(-6.0, H + 0.12, 0.0, 6.0, H + 3.2, 0.05, 'paver', '#c9a57a', True)       # rear lake terrace
    for i in range(3):
        k.box(-1.2, H + 0.12 + 0.3 * i, 0.0, 6.0, H + 0.42 + 0.3 * i, PL - 0.15 * (i + 1) + 0.15, 'limestone', MARBLE, True)
    outdoor_lounge(k, -3.4, H + 0.6, 0.05, 0.0)
    for gx, gy, kind in ((-10.2, -13.9, 'champa'), (10.2, -13.9, 'champa'), (-9.8, 10.2, 'cypress'), (9.8, 10.2, 'cypress'),
                         (-9.8, 2.0, 'cypress'), (9.8, 2.0, 'cypress'), (-9.6, -4.0, 'rosebed'), (9.6, -4.0, 'rosebed')):
        k.plant(kind, gx, gy, 0.0, s=1.0)
    walk = [
        {'floor': 0, 'roomId': 'foyer', 'label': 'Ground · Courtyard Foyer', 'pos': [0.0, -4.4, PL], 'yawDeg': 0.0},
        {'floor': 1, 'roomId': 'upper-gallery', 'label': 'Upper · Family Lounge & Courtyard Gallery', 'pos': [0.0, -5.0, F1], 'yawDeg': 0.0},
        {'floor': 2, 'roomId': 'roof-terrace', 'label': 'Sky Terrace · Chhatri Belvedere', 'pos': [3.6, 2.6, F2], 'yawDeg': 0.0},
    ]
    _ = st
    return pack_design(
        'kamal-niwas', 'Kamal Niwas', 'Lotus Courtyard Haveli · G+1 · Rajput arcade verandah & chhatri sky terrace',
        k, (-H + 0.14, -H + 0.14, H - 0.14, H - 0.14), 0.0, (-2.0, 2.0), walk, meta,
        extra={'dna': ['bungalow-part-2', 'grand-40x60-duplex'], 'bedrooms': 5, 'lakeTerrace': 'roof-terrace'},
    )


# ====================================================================================================
# 2. VILLA SERENISSIMA - Lake Como Palladian Villa
# ====================================================================================================
def _french_dress(k: Kit, cx: float, y: float, z: float, w: float, head: float, out: int, shutter: str, trim: str) -> None:
    """Shutters folded back against the wall and a stone cornice hood for a french window (wall along x)."""
    f = y + out * WALL_EXT / 2
    a, b = sorted((f + out * 0.012, f + out * 0.05))
    sw = min(0.46, w / 2)
    for sx in (-1, 1):
        xa, xb = sorted((cx + sx * (w / 2 + 0.03), cx + sx * (w / 2 + 0.03 + sw)))
        k.box(xa, a, z + 0.04, xb, b, z + head, 'cobalt', shutter)
    a, b = sorted((f, f + out * 0.05))
    k.box(cx - w / 2 - 0.08, a, z + head, cx + w / 2 + 0.08, b, z + head + 0.09, 'limestone', trim)
    a, b = sorted((f, f + out * 0.16))
    k.box(cx - w / 2 - 0.16, a, z + head + 0.09, cx + w / 2 + 0.16, b, z + head + 0.19, 'limestone', trim)


def build_villa_serenissima() -> tuple[dict[str, Any], dict[str, Any] | None]:
    k = Kit()
    k.paint, k.ceil = '#e6d8c0', '#e4d8c4'      # Lombard marmorino walls, warm stucco ceilings
    OCH, STONE, SAGE, TEAK, CLAY, FRAME = '#f0e1bd', '#f3efe5', '#8d9c84', '#5f3d25', '#b9694a', '#ece7db'
    HX, HY = 8.0, 6.5                    # main block half width / half depth (front wall y = -HY, lake wall y = +HY)
    LX, BX = 5.75, 3.45                  # loggia half width (5 bays of 2.3), central hall half width (3 bays)
    YA = 2.3                             # arcade line in front of the wall
    TX, TY0, TY1 = 2.6, -0.3, 5.2        # altana tower over the stair head
    AY = -0.85                           # lake-side edge of the hip-roofed attic
    SX, SY = STAIR_W / 2, 3.6            # stair turned half a turn: it starts and lands facing the lake
    well = stair_void(SX, SY, math.pi)

    # ---- podium, floors ---------------------------------------------------------------------------------
    k.box(-HX - 0.12, -HY - 0.12, 0.0, HX + 0.12, HY + 0.12, PL - SLAB, 'plinth', '#b1a998', True)
    slab(k, (-HX, -HY, HX, HY), [], PL, 'limestone', '#ebe4d4')
    slab(k, (-HX, -HY, HX, HY), [well], F1, 'limestone', '#ebe4d4')
    slab(k, (-HX - 0.3, -HY - 0.3, HX + 0.3, HY + 0.3), [well], F2, 'limestone', STONE, thick=0.2)
    for sy in (-1, 1):                                              # twin loggias: street front and lake front
        yw, ya, yo = sy * HY, sy * (HY + YA), sy * (HY + YA + 0.4)
        y0, y1 = sorted((yw, yo))
        k.box(-LX - 0.4, y0, 0.0, LX + 0.4, y1, PL - SLAB, 'plinth', '#b1a998', True)
        k.box(-LX - 0.4, y0, PL - SLAB, LX + 0.4, y1, PL, 'limestone', STONE, True)
        for i in range(2):
            s0, s1 = sorted((yo + sy * 0.32 * i, yo + sy * 0.32 * (i + 1)))
            k.box(-BX, s0, 0.0, BX, s1, PL - 0.15 * (i + 1), 'limestone', STONE, True)
        k.arcade((-LX, ya), (LX, ya), PL, F1 - SLAB, 5, 'limestone', STONE, 'round', 'tuscan', r=0.19, t=0.36)
        for sx in (-1, 1):
            k.arcade((sx * LX, ya), (sx * LX, yw + sy * 0.36), PL, F1 - SLAB, 1, 'limestone', STONE, 'round', 'tuscan', r=0.19, t=0.36, end_cols=False)
            k.box(sx * LX - 0.18, min(yw + sy * 0.10, yw + sy * 0.22), PL, sx * LX + 0.18, max(yw + sy * 0.10, yw + sy * 0.22), F1 - SLAB - 0.42, 'limestone', STONE)
            balustrade(k, (sx * (BX + 0.3), ya), (sx * (LX - 0.3), ya), PL, 0.85, STONE, 0.29, pier=0)
            balustrade(k, (sx * LX, ya - sy * 0.3), (sx * LX, yw + sy * 0.12), PL, 0.85, STONE, 0.29, pier=0)
            k.box(sx * BX - 0.3, min(yo, yo + sy * 0.7), 0.0, sx * BX + 0.3, max(yo, yo + sy * 0.7), PL + 0.12, 'limestone', STONE, True)
            k.urn(sx * BX, yo + sy * 0.35, PL + 0.12, col=STONE, s=0.8, plant='boxball')
        for lx in (-2.3, 0.0, 2.3):
            k.lamp(lx, sy * (HY + YA / 2), F1 - SLAB - 0.04, 'lantern')
        # piano-nobile balcony riding on the loggia
        y0, y1 = sorted((yw, sy * (HY + YA + 0.34)))
        k.box(-LX - 0.34, y0, F1 - SLAB, LX + 0.34, y1, F1, 'limestone', STONE, True)
        yr = sy * (HY + YA + 0.16)
        balustrade(k, (-LX - 0.16, yr), (LX + 0.16, yr), F1, 1.0, STONE, 0.29, pier=2.3)
        for sx in (-1, 1):
            balustrade(k, (sx * (LX + 0.16), yr), (sx * (LX + 0.16), yw), F1, 1.0, STONE, 0.29, pier=3.0)

    # ---- facades ------------------------------------------------------------------------------------------
    W = dict(col=OCH, trim=STONE, frame=FRAME, frame_bkt='stucco')
    FR = {'kind': 'french', 'w': 1.4, 'head': 2.6}
    WN = {'w': 1.3, 'hood': True, 'shutter': SAGE, 'head': 2.4}
    bays = (3.4, 5.7, 10.3, 12.6)
    for sy in (-1, 1):
        y = sy * HY
        k.wall((-HX, y), (HX, y), PL, F1 - SLAB, [
            {**WN, 'at': 1.1}, *[{**FR, 'at': a} for a in bays],
            {'kind': 'door' if sy < 0 else 'french', 'at': 8.0, 'w': 1.9, 'head': 2.7, 'leaf_col': TEAK},
            {**WN, 'at': 14.9}], out_dir=sy, **W)
        k.wall((-HX, y), (HX, y), F1, F2 - SLAB, [
            {**WN, 'at': 1.1}, *[{**FR, 'at': a} for a in (*bays, 8.0)], {**WN, 'at': 14.9}], out_dir=sy, **W)
        for a in (*bays, 8.0):
            _french_dress(k, a - HX, y, F1, 1.4, 2.6, sy, SAGE, STONE)
        for sx in (-1, 1):
            k.lamp(sx * 6.9, y + sy * 0.2, F1 - 0.55, 'sconce')
    for sx in (-1, 1):
        for z0, z1 in ((PL, F1 - SLAB), (F1, F2 - SLAB)):
            k.wall((sx * HX, -HY), (sx * HX, HY), z0, z1, [{**WN, 'at': a} for a in (2.2, 6.5, 10.8)], out_dir=sx, **W)
        for sy in (-1, 1):                                          # limestone corner pilasters
            xa, xb = sorted((sx * (HX + 0.04), sx * (HX - 0.55)))
            ya, yb = sorted((sy * (HY + 0.04), sy * (HY - 0.10)))
            k.box(xa, ya, PL, xb, yb, F2 - 0.2, 'limestone', STONE)
            xa, xb = sorted((sx * (HX + 0.04), sx * (HX - 0.10)))
            ya, yb = sorted((sy * (HY + 0.04), sy * (HY - 0.55)))
            k.box(xa, ya, PL, xb, yb, F2 - 0.2, 'limestone', STONE)
    for z0, z1, d in ((F1 - 0.24, F1 - 0.02, 0.07), (F2 - 0.36, F2 - 0.2, 0.15), (PL - 0.02, PL + 0.5, 0.03)):   # string course, cornice bed, base
        k.box(-HX - d, -HY - d, z0, HX + d, -HY, z1, 'limestone', STONE)
        k.box(-HX - d, HY, z0, HX + d, HY + d, z1, 'limestone', STONE)
        k.box(-HX - d, -HY, z0, -HX, HY, z1, 'limestone', STONE)
        k.box(HX, -HY, z0, HX + d, HY, z1, 'limestone', STONE)

    # ---- partitions ---------------------------------------------------------------------------------------
    P = dict(col='#e6d8c0', t=WALL_INT, exterior=False, frame=TEAK)
    ARCH = {'kind': 'arch', 'style': 'round', 'head': 2.75}
    DR = {'kind': 'door', 'w': 0.95}
    k.wall((-BX, -HY), (-BX, HY), PL, F1 - SLAB, [{**ARCH, 'at': 2.9, 'w': 2.2}, {**ARCH, 'at': 11.4, 'w': 1.6}], **P)
    k.wall((BX, -HY), (BX, HY), PL, F1 - SLAB, [
        {**ARCH, 'at': 2.9, 'w': 2.2}, {**DR, 'at': 7.5, 'w': 1.0, 'swing': 1}, {**ARCH, 'at': 11.4, 'w': 1.6}], **P)
    k.wall((-HX, -0.9), (-BX, -0.9), PL, F1 - SLAB, [{**ARCH, 'at': 2.3, 'w': 1.8}], **P)     # salone <-> library enfilade
    k.wall((BX, -0.9), (HX, -0.9), PL, F1 - SLAB, [], **P)
    k.wall((BX, 3.0), (HX, 3.0), PL, F1 - SLAB, [{**ARCH, 'at': 1.7, 'w': 1.7, 'head': 2.6}], **P)
    for sx in (-1, 1):
        k.wall((sx * BX, -HY), (sx * BX, HY), F1, F2 - SLAB, [{**DR, 'at': 1.2, 'swing': sx}, {**DR, 'at': 11.4, 'swing': sx}], **P)
        k.wall((sx * HX, -1.2), (sx * BX, -1.2), F1, F2 - SLAB, [{**DR, 'at': 1.7, 'w': 0.85, 'swing': -1}], **P)
        k.wall((sx * HX, 1.2), (sx * BX, 1.2), F1, F2 - SLAB, [{**DR, 'at': 3.0, 'w': 0.85, 'swing': 1}], **P)
        k.wall((sx * 5.7, -1.2), (sx * 5.7, 1.2), F1, F2 - SLAB, [], **P)
    stair_core(k, SX, SY, math.pi, walls={'w': F2 + 1.0, 'n': F2 - SLAB, 'e': F2 + 1.0}, open_ground=True)

    # ---- attic, clay hip roof and the altana ---------------------------------------------------------------
    k.box(-HX - 0.11, -HY - 0.11, F2, HX + 0.11, AY, F2 + 0.47, 'stucco', OCH, True)
    k.hip_roof(-HX, -HY, HX, AY, F2 + 0.6, F2 + 1.72, overhang=0.55, col=CLAY)
    for ax in (-6.9, -4.6, -2.3, 0.0, 2.3, 4.6, 6.9):               # little attic lights under the eave
        k.box(ax - 0.36, -HY - 0.14, F2 + 0.06, ax + 0.36, -HY - 0.10, F2 + 0.40, 'limestone', STONE)
        k.box(ax - 0.27, -HY - 0.15, F2 + 0.12, ax + 0.27, -HY - 0.11, F2 + 0.34, 'glassDay', '#5f7f92')
    for cxh in (-5.2, 5.2):
        k.box(cxh - 0.36, -4.0, F2 + 0.6, cxh + 0.36, -3.4, F2 + 2.4, 'stucco', OCH, True)
        k.box(cxh - 0.44, -4.08, F2 + 2.4, cxh + 0.44, -3.32, F2 + 2.51, 'limestone', STONE)
        k.box(cxh - 0.30, -3.94, F2 + 2.51, cxh + 0.30, -3.46, F2 + 2.70, 'roofClay', CLAY)
    T = dict(col=OCH, t=0.3, exterior=False)
    TA = {'kind': 'arch', 'style': 'round', 'head': 2.7}
    TO = {'kind': 'open', 'w': 0.8, 'head': 2.05}
    k.wall((-TX, TY0), (TX, TY0), F2, F2 + 3.1, [
        {**TO, 'at': 0.95, 'sill': 1.0}, {**TA, 'at': TX, 'w': 1.8, 'sill': 1.0}, {**TO, 'at': 2 * TX - 0.95, 'sill': 1.0}], **T)
    k.wall((-TX, TY1), (TX, TY1), F2, F2 + 3.1, [
        {**TO, 'at': 0.95}, {**TA, 'at': TX, 'w': 1.8}, {**TO, 'at': 2 * TX - 0.95}], **T)
    for sx in (-1, 1):
        k.wall((sx * TX, TY0), (sx * TX, TY1), F2, F2 + 3.1, [{**TA, 'at': 1.5, 'w': 1.7, 'sill': 1.0}, {**TA, 'at': 4.05, 'w': 1.7}], **T)
    k.box(-TX - 0.2, TY0 - 0.2, F2 + 2.86, TX + 0.2, TY1 + 0.2, F2 + 2.96, 'limestone', STONE)
    k.hip_roof(-TX, TY0, TX, TY1, F2 + 3.24, F2 + 4.35, overhang=0.6, col=CLAY)
    k.cyl(0.0, (TY0 + TY1) / 2, F2 + 4.35, F2 + 4.62, 0.12, 0.05, 'limestone', STONE, 8)
    k.sphere(0.0, (TY0 + TY1) / 2, F2 + 4.74, 0.14, 'brass', '#d2ad5c', 8, 5)
    k.lamp(0.0, 4.4, F2 + 3.1, 'lantern')
    for sx in (-1, 1):
        k.lamp(sx * (TX + 0.22), 2.78, F2 + 2.3, 'sconce')

    # ---- sky terrace ---------------------------------------------------------------------------------------
    for sx in (-1, 1):
        balustrade(k, (sx * (HX + 0.14), AY), (sx * (HX + 0.14), HY + 0.14), F2, 1.0, STONE, 0.3)
        k.box(min(sx * 3.1, sx * 7.7), AY + 0.57, F2, max(sx * 3.1, sx * 7.7), AY + 1.05, F2 + 0.46, 'limestone', STONE, True)
        for px in (3.8, 5.4, 7.0):
            k.plant('boxball', sx * px, AY + 0.81, F2 + 0.46, s=0.34)
        k.urn(sx * 7.3, 5.8, F2, col=STONE, s=0.85, plant='topiary')
        k.urn(sx * 3.5, 5.8, F2, col=STONE, s=0.85, plant='topiary')
    balustrade(k, (-HX - 0.14, HY + 0.14), (HX + 0.14, HY + 0.14), F2, 1.0, STONE, 0.3)
    outdoor_lounge(k, -5.55, 0.45, F2, 0.0, fabric='#efe6d2')
    for lx in (-6.3, -5.1):
        sun_lounger(k, lx, 3.3, F2, 0.0)

    # ---- interiors (streamed) --------------------------------------------------------------------------------
    k.drape = '#efe6d2'
    z = PL
    zc = F1 - SLAB
    # stair hall
    k.floor_finish(-BX + 0.06, -HY + 0.12, BX - 0.06, HY - 0.12, z, 'limestone', '#e4d6ba')
    k.floor_finish(-BX + 0.5, -HY + 0.55, BX - 0.5, -0.75, z + 0.004, 'limestone', '#f6f2ea', edge=0.0)
    k.table(0.0, -1.95, z, 1.25, 1.25, 0.76, top=STONE, top_bkt='limestone', round_top=True)
    with k.layer('int'):
        k.cyl(0.0, -1.95, z + 0.76, z + 1.12, 0.07, 0.15, 'cobalt', '#2f6f8f', 8, caps=False)
        k.sphere(0.0, -1.95, z + 1.30, 0.26, 'fabric', '#e9c9d2', 7, 4)
        k.lamp(0.0, -1.95, zc, 'pendant')
        k.lamp(0.0, -4.9, zc, 'flush')
        k.lamp(-5.7, -3.8, zc, 'pendant')
        for dy in (-0.85, 0.0, 0.85):
            k.lamp(5.7, -3.8 + dy, zc, 'dome')
        k.lamp(-5.7, 4.0, zc, 'pendant')
        k.lamp(0.0, 5.0, zc, 'pendant')
        k.lamp(5.8, 1.35, zc, 'flush')
        k.lamp(6.0, 4.9, zc, 'flush')
        k.lamp(-6.6, 0.3, zc, 'flush')
    k.console(0.0, -0.30, z, math.pi, w=1.9, art='#7c93a8')
    k.console(-BX + 0.07, 1.7, z, -math.pi / 2, w=1.6, art='#c9a24f')
    for sx in (-1, 1):
        with k.layer('int'), k.at(sx * (BX - 0.06), -1.3, 0.0, sx * math.pi / 2):
            k.picture(0.0, 0.0, z + 1.2, 0.95, 1.2, '#8d9c84' if sx < 0 else '#b9694a', frame='#c9a24f', frame_bkt='brass')
        k.planter(sx * 3.0, 6.0, z, 'palm_pot', 0.85)
    with k.layer('int'), k.at(BX - 0.08, -0.1, z, math.pi / 2):                  # hall bench under the picture
        k.box(-0.7, 0.0, 0.30, 0.7, 0.42, 0.46, 'fabric', '#8d9c84', soft=0.6)
        for lx in (-0.62, 0.62):
            for ly in (0.06, 0.36):
                k.leg(lx, ly, 0.0, 0.30, 0.02, TEAK, r1=0.014)
        k.block(-0.7, 0.0, 0.7, 0.42, 0.46)
    # salone
    k.floor_finish(-HX + 0.12, -HY + 0.12, -BX - 0.06, -0.96, z, 'teak', '#8a6238')
    k.rug(-7.3, -5.4, -4.4, -2.2, z + 0.008, '#8fa3ad')
    k.sofa(-7.84, -3.8, z, -math.pi / 2, w=2.7, fabric='#e8dfcd', cushion='#8d9c84')
    k.armchair(-5.0, -2.2, z, math.pi * 0.86, fabric='#c9b79a')
    k.armchair(-6.4, -6.0, z, 0.0, fabric='#c9b79a')
    k.table(-6.1, -3.8, z, 0.75, 1.25, 0.40, top=STONE, top_bkt='limestone')
    k.side_table(-7.55, -5.5, z)
    k.side_table(-7.55, -2.1, z, lamp=False)
    k.floor_lamp(-4.0, -1.35, z)
    with k.layer('int'), k.at(-4.3, -0.96, 0.0, math.pi):
        k.picture(0.0, 0.0, z + 1.2, 1.0, 1.25, '#3f5d73')
    # library
    k.floor_finish(-HX + 0.12, -0.84, -BX - 0.06, HY - 0.12, z, 'teak', '#7d5630')
    k.shelf(-BX - 0.06, -0.7, z, 4.6, 'y', 1, h=2.5)
    k.desk(-7.3, 0.55, z, math.pi / 2, w=1.5)
    k.sofa(-5.9, 3.3, z, 0.0, w=2.4, fabric='#dfd5c2', cushion='#b4553f')
    k.rug(-7.3, 3.9, -4.4, 6.1, z + 0.008, '#b88a6a')
    k.table(-5.9, 5.1, z, 1.1, 0.6, 0.40)
    k.floor_lamp(-7.5, 3.6, z)
    # dining, kitchen, breakfast room
    k.floor_finish(BX + 0.06, -HY + 0.12, HX - 0.12, -0.96, z, 'limestone', '#f1ece2')
    k.rug(4.4, -5.7, 7.0, -1.9, z + 0.008, '#8d9c84')
    k.dining(5.7, -3.8, z, seats=8, along='y')
    k.console(5.7, -0.96, z, math.pi, w=1.9, art='#b4553f')
    k.planter(7.45, -6.0, z, 'palm_pot', 0.8)
    k.floor_finish(BX + 0.06, -0.84, HX - 0.12, HY - 0.12, z, 'limestone', '#e9e2d2')
    with k.at(7.8, -0.84, 0.0, math.pi):
        k.kitchen(0.0, 0.0, z, 4.1, 'x', flip=-1, front='#6f8570', island=False)
    k.table(5.8, 1.35, z, 1.8, 0.9, 0.90, top='#ebe7e0', top_bkt='limestone')
    for sx in (5.3, 6.3):
        k.stool(sx, 2.08, z)
    k.rug(4.9, 3.8, 7.1, 6.0, z + 0.008, '#c9a27a')
    k.table(6.0, 4.9, z, 1.2, 1.2, 0.75, round_top=True)
    for cxh, cyh, yaw in ((6.0, 4.05, 0.0), (6.0, 5.75, math.pi), (5.15, 4.9, -math.pi / 2), (6.85, 4.9, math.pi / 2)):
        k.chair(cxh, cyh, z, yaw)
    with k.at(6.0, 4.9, z):
        k.block(-0.95, -1.05, 0.95, 1.05, 0.9)
    z = F1
    zc = F2 - SLAB
    floor_plate(k, (-BX + 0.06, -HY + 0.12, BX - 0.06, HY - 0.12), [well], z, 'teak', '#94693c')
    k.rug(-2.3, -4.6, 2.3, -1.5, z + 0.008, '#a8553f')
    k.sofa(0.0, -0.42, z, math.pi, w=2.8, fabric='#e8dfcd', cushion='#3f5d73')
    k.armchair(-2.5, -3.2, z, -math.pi / 2)
    k.armchair(2.5, -3.2, z, math.pi / 2)
    k.table(0.0, -2.9, z, 1.2, 0.7, 0.40, top=STONE, top_bkt='limestone')
    k.side_table(-1.75, -0.75, z)
    k.side_table(1.75, -0.75, z)
    with k.layer('int'), k.at(0.0, -0.29, 0.0, math.pi):
        k.picture(0.0, 0.0, z + 1.25, 1.7, 0.95, '#8fa3ad')
    with k.layer('int'):
        k.lamp(0.0, -3.4, zc, 'pendant')
        k.lamp(0.0, 5.0, zc, 'pendant')
    for sx in (-1, 1):
        k.planter(sx * 2.9, 6.0, z, 'palm_pot', 0.8)
        k.floor_finish(min(sx * 7.88, sx * 3.51), -HY + 0.12, max(sx * 7.88, sx * 3.51), -1.26, z, 'teak', '#8a6238')
        k.floor_finish(min(sx * 7.88, sx * 3.51), 1.26, max(sx * 7.88, sx * 3.51), HY - 0.12, z, 'teak', '#8a6238')
        k.floor_finish(min(sx * 7.88, sx * 3.51), -1.14, max(sx * 7.88, sx * 3.51), 1.14, z, 'limestone', '#f4f1ea', edge=0.0)
        k.bed(sx * 3.59, -3.0, z, -sx * math.pi / 2, w=1.8, accent='#8fa3ad' if sx < 0 else '#b4553f', bench=True)
        k.wardrobe(sx * 7.88, -3.4, z, 2.1, 'y', sx)
        k.rug(min(sx * 7.1, sx * 4.2), -5.9, max(sx * 7.1, sx * 4.2), -4.7, z + 0.008, '#c9b79a')
        k.armchair(sx * 7.3, -6.3, z, sx * math.pi * 0.2, fabric='#d9cfbd')
        k.bed(sx * 7.81, 2.75, z, sx * math.pi / 2, w=1.7, accent='#8d9c84' if sx < 0 else '#c9a24f')
        k.rug(min(sx * 6.9, sx * 4.4), 4.2, max(sx * 6.9, sx * 4.4), 5.3, z + 0.008, '#b9c4b0' if sx < 0 else '#d9c28f')
        k.wardrobe(sx * 3.51, 1.4, z, 2.6, 'y', -sx)
        k.desk(sx * 6.9, 5.9, z, 0.0, w=1.3)
        with k.layer('int'):
            k.lamp(sx * 5.7, -3.9, zc, 'flush')
            k.lamp(sx * 5.7, 3.9, zc, 'flush')
    k.bath(-5.78, 1.12, z, 2.1, 2.2, math.pi)
    k.bath(-5.64, -1.14, z, 2.1, 2.2, 0.0)
    k.bath(7.86, -1.08, z, 2.2, 2.1, math.pi / 2)
    k.bath(3.54, 1.06, z, 2.2, 2.1, -math.pi / 2)
    k.dining(5.6, 2.6, F2, seats=6, along='x', top='#7a5632', seat='#efe6d2', dressed=False)

    # ---- compound and formal garden -------------------------------------------------------------------------
    cb = (-11.2, -15.4, 11.2, 12.2)
    meta = k.compound(*cb, gates=[(-2.1, 2.1)], style={'wall': '#f3ead4', 'pier': '#f3ead4', 'band': '#dcc9a0', 'rear_open': True})
    ys = -(HY + YA + 0.4 + 0.64)
    front_garden(k, 0.0, cb[1] + 0.3, ys, 2.4, paver='#d8cbb0', edge=STONE,
                 pools=[(-4.4, -14.3, -3.0, -10.3), (3.0, -14.3, 4.4, -10.3)])
    k.box(-6.4, -ys, 0.0, 6.4, 11.2, 0.05, 'paver', '#d8cbb0', True)          # lake terrace below the rear steps
    for sx in (-1, 1):
        garden_bench(k, sx * 5.0, -ys + 0.35, 0.05, 0.0)
        for sy in (-1, 1):
            k.plant('palm_pot', sx * 3.45, sy * (HY + 0.5), PL, s=0.7)
    for sx in (-1, 1):
        for gy in (-14.3, -10.4):
            k.plant('cypress', sx * 5.4, gy, 0.0, s=1.0)
        for gy in (-12.6, -7.6, -2.6, 2.4, 7.4):
            k.plant('cypress', sx * 10.1, gy, 0.0, s=1.05)
        k.plant('rosebed', sx * 7.9, -12.4, 0.0, s=1.0)
        for gx, gy in ((6.6, -14.0), (9.2, -14.0), (6.6, -10.8), (9.2, -10.8), (8.6, 10.9), (9.9, 4.9), (9.9, -0.1)):
            k.plant('boxball', sx * gx, gy, 0.0, s=0.45)
        k.urn(sx * 6.9, -ys + 0.75, 0.05, col=STONE, s=0.9, plant='topiary')
        k.lamp(sx * 9.6, -9.2, 0.0, 'bollard')
        k.lamp(sx * 9.6, 9.6, 0.0, 'bollard')
    walk = [
        {'floor': 0, 'roomId': 'atrio', 'label': 'Ground · Stair Hall', 'pos': [0.0, -3.8, PL], 'yawDeg': 0.0},
        {'floor': 1, 'roomId': 'piano-nobile', 'label': 'Piano Nobile · Upper Salon', 'pos': [0.0, -4.9, F1], 'yawDeg': 180.0},
        {'floor': 2, 'roomId': 'altana-terrace', 'label': 'Sky Terrace · Altana Belvedere', 'pos': [5.6, 4.6, F2], 'yawDeg': 0.0},
    ]
    return pack_design(
        'villa-serenissima', 'Villa Serenissima', 'Lake Como Palladian Villa · G+1 · arched loggia, piano nobile & altana belvedere',
        k, (-HX + 0.14, -HY + 0.14, HX - 0.14, HY - 0.14), 0.0, (-BX, BX), walk, meta,
        extra={'dna': ['villa-aurelia', 'grand-40x60-duplex'], 'bedrooms': 4, 'lakeTerrace': 'altana-terrace'},
    )


# ====================================================================================================
# 3. AKASHA SKY PAVILION - modern-traditional glass pavilion
# ====================================================================================================
def jaali(k: Kit, p0: Sequence[float], p1: Sequence[float], z0: float, z1: float, bkt: str, col: str,
          cell: float = 0.24, bar: float = 0.036, t: float = 0.05, frame: float = 0.09, solid: bool = True) -> None:
    """Pierced lattice screen (framed square-grid jaali) between two axis-aligned points."""
    (x0, y0), (x1, y1) = p0, p1
    horiz = abs(y1 - y0) < 1e-6
    fixed = y0 if horiz else x0
    a0, a1 = sorted((x0, x1) if horiz else (y0, y1))

    def hb(lo, hi, d, za, zb):
        if horiz:
            k.box(lo, fixed - d, za, hi, fixed + d, zb, bkt, col)
        else:
            k.box(fixed - d, lo, za, fixed + d, hi, zb, bkt, col)
    hb(a0, a0 + frame, t * 0.8, z0, z1)
    hb(a1 - frame, a1, t * 0.8, z0, z1)
    hb(a0 + frame, a1 - frame, t * 0.8, z0, z0 + frame)
    hb(a0 + frame, a1 - frame, t * 0.8, z1 - frame, z1)
    n = max(1, int(round((a1 - a0 - 2 * frame) / cell)))
    for i in range(1, n):
        a = a0 + frame + (a1 - a0 - 2 * frame) * i / n
        hb(a - bar / 2, a + bar / 2, t / 2, z0 + frame, z1 - frame)
    m = max(1, int(round((z1 - z0 - 2 * frame) / cell)))
    for j in range(1, m):
        zz = z0 + frame + (z1 - z0 - 2 * frame) * j / m
        hb(a0 + frame, a1 - frame, t / 2 - 0.004, zz - bar / 2, zz + bar / 2)
    if solid:
        if horiz:
            k.collide(a0, fixed - t, z0, a1, fixed + t, z1)
        else:
            k.collide(fixed - t, a0, z0, fixed + t, a1, z1)


def reveals(k: Kit, axis: str, face: float, out: int, a0: float, a1: float, zs: Sequence[float], col: str,
            bkt: str = 'limestone', d: float = 0.012, h: float = 0.024) -> None:
    """Horizontal shadow-joint courses on a wall face (stone cladding / timber boarding lines)."""
    f0, f1 = sorted((face, face + out * d))
    for zz in zs:
        if axis == 'x':
            k.box(a0, f0, zz, a1, f1, zz + h, bkt, col)
        else:
            k.box(f0, a0, zz, f1, a1, zz + h, bkt, col)


def battens(k: Kit, axis: str, face: float, out: int, a0: float, a1: float, z0: float, z1: float, col: str,
            groove: str, pitch: float = 0.16, bkt: str = 'teak') -> None:
    """Vertical timber board cladding: one proud panel with dark shadow gaps."""
    f0, f1 = sorted((face, face + out * 0.02))
    g0, g1 = sorted((face + out * 0.02, face + out * 0.024))
    n = max(1, int(round((a1 - a0) / pitch)))
    if axis == 'x':
        k.box(a0, f0, z0, a1, f1, z1, bkt, col)
        for i in range(1, n):
            a = a0 + (a1 - a0) * i / n
            k.box(a - 0.008, g0, z0, a + 0.008, g1, z1, bkt, groove)
    else:
        k.box(f0, a0, z0, f1, a1, z1, bkt, col)
        for i in range(1, n):
            a = a0 + (a1 - a0) * i / n
            k.box(g0, a - 0.008, z0, g1, a + 0.008, z1, bkt, groove)


def deck(k: Kit, x0: float, y0: float, x1: float, y1: float, z0: float, z1: float, col: str = '#a17a4e',
         groove: str = '#7a5632', pitch: float = 0.42, solid: bool = True) -> None:
    """Teak boardwalk slab with plank joints running along x."""
    k.box(x0, y0, z0, x1, y1, z1, 'teak', col, solid)
    n = max(1, int(round((y1 - y0) / pitch)))
    for i in range(1, n):
        yy = y0 + (y1 - y0) * i / n
        k.box(x0 + 0.01, yy - 0.008, z1, x1 - 0.01, yy + 0.008, z1 + 0.003, 'teak', groove)


def bar_stool(k: Kit, x: float, y: float, z: float) -> None:
    k.cyl(x, y, z, z + 0.04, 0.17, 0.17, 'bronze', '#3a3d42', 8)
    k.cyl(x, y, z + 0.04, z + 0.66, 0.03, 0.03, 'bronze', '#3a3d42', 6, caps=False)
    k.cyl(x, y, z + 0.66, z + 0.72, 0.18, 0.18, 'teak', '#7a5632', 10)


def fire_bowl(k: Kit, x: float, y: float, z: float, r: float = 0.55) -> None:
    k.cyl(x, y, z, z + 0.22, r * 0.55, r * 0.45, 'limestone', '#d9ccb3', 10, solid=True)
    k.cyl(x, y, z + 0.22, z + 0.46, r * 0.5, r, 'bronze', '#3b3a38', 12, caps=False)
    k.cyl(x, y, z + 0.40, z + 0.44, r * 0.9, r * 0.9, 'bronze', '#26272a', 12)
    k.cyl(x, y, z + 0.44, z + 0.62, r * 0.42, 0.0, 'lampGlow', '#ffb35c', 8)
    k.lamps.append([round(float(v), 3) for v in k.world([x, y, z + 0.5])])


def urli(k: Kit, x: float, y: float, z: float, r: float = 0.42) -> None:
    """Brass urli bowl of floating flowers on a stone drum."""
    k.cyl(x, y, z, z + 0.42, r * 0.62, r * 0.55, 'limestone', '#e8e1d2', 10, solid=True)
    k.cyl(x, y, z + 0.42, z + 0.62, r * 0.55, r, 'brass', '#d2ad5c', 12, caps=False)
    k.cyl(x, y, z + 0.58, z + 0.595, r * 0.93, r * 0.93, 'poolWater', '#16a0bc', 12)
    k.plant('lotus', x, y, z + 0.6, rx=round(r * 0.5, 2), ry=round(r * 0.5, 2))


def grand_piano(k: Kit, x: float, y: float, z: float, yaw: float = 0.0) -> None:
    black = '#1d1d20'
    with k.layer('int'), k.at(x, y, z, yaw):
        k.extrude([(-0.75, 0.0), (0.75, 0.0), (0.75, 0.9), (0.35, 1.75), (-0.2, 1.75), (-0.75, 1.1)], 0.72, 1.0, 'bronze', black)
        k.box(-0.75, -0.32, 0.70, 0.75, 0.0, 0.80, 'bronze', black)
        k.box(-0.62, -0.30, 0.80, 0.62, -0.06, 0.815, 'limestone', '#f4f1ea')
        vprism(k, 'y', -0.72, [(0.05, 1.0), (1.7, 1.0), (1.7, 1.03), (0.05, 1.62)], 0.03, 'bronze', black)
        for lx, ly in ((-0.62, 0.15), (0.62, 0.15), (0.05, 1.5)):
            k.box(lx - 0.04, ly - 0.04, 0.0, lx + 0.04, ly + 0.04, 0.72, 'bronze', black)
        k.box(-0.42, -0.86, 0.42, 0.42, -0.52, 0.50, 'fabric', '#3a2a22')
        for lx in (-0.36, 0.36):
            k.box(lx - 0.025, -0.83, 0.0, lx + 0.025, -0.55, 0.42, 'bronze', black)
        k.block(-0.75, -0.3, 0.75, 1.75, 1.0)
        k.block(-0.42, -0.86, 0.42, -0.52, 0.5)


def sun_lounger(k: Kit, x: float, y: float, z: float, yaw: float = 0.0, fabric: str = '#efe6d2') -> None:
    with k.at(x, y, z, yaw):
        k.box(-0.36, 0.0, 0.22, 0.36, 1.95, 0.30, 'teak', '#7a5632', True)
        k.box(-0.33, 0.55, 0.30, 0.33, 1.92, 0.38, 'fabric', fabric)
        vprism(k, 'y', 0.0, [(0.55, 0.30), (0.60, 0.34), (0.08, 0.66), (0.0, 0.62)], 0.66, 'fabric', fabric)
        for sx in (-1, 1):
            for yy in (0.15, 1.8):
                k.box(sx * 0.31 - 0.03, yy - 0.03, 0.0, sx * 0.31 + 0.03, yy + 0.03, 0.22, 'teak', '#7a5632')


def build_akasha_pavilion() -> tuple[dict[str, Any], dict[str, Any] | None]:
    k = Kit()
    k.paint, k.ceil = '#ddd6ca', '#d9d0c1'      # soft greige plaster, a shade deeper overhead
    k.board = 0.19                              # oak boards: seams every 19 cm
    WHITE, LIME, TEAK, LOUVRE, BRONZE, BRASS = '#f4efe4', '#e2d6bf', '#6b4526', '#9a6a3c', '#3b3a38', '#d2ad5c'
    HX, YR = 7.5, 6.5                    # block half width, lake wall
    YG, YF, YW = -4.5, -6.5, -5.95       # ground glass line, edge of the cantilevered upper floor, its window wall
    CX = 2.0                             # great room | service core
    YP = -1.09                           # front-band partition, in line with the stair's south wall
    VX, VY = -2.2, 1.2                   # double-height living: void x < VX, y > VY
    SX, SY = CX, VY                      # dog-leg stair turned -90 deg: starts at the great room and climbs east
    well = stair_void(SX, SY, -math.pi / 2)
    void = (-HX + 0.115, VY, VX, YR - 0.115)
    G = dict(col=WHITE, trim=LIME, frame=BRONZE, frame_bkt='bronze')

    # ---- plinth, floor plates, floating roof ---------------------------------------------------------------
    k.box(-HX - 0.1, YG - 0.1, 0.0, HX + 0.1, YR + 0.1, PL - SLAB, 'plinth', '#a8a093', True)
    slab(k, (-HX, YG, HX, YR), [], PL, 'limestone', '#e8e1d2')
    slab(k, (-HX, YF, HX, YR), [well, void], F1, 'limestone', '#ece6d8')
    k.box(-HX, YF, F1 - 0.42, HX, YG - 0.13, F1 - SLAB, 'stucco', WHITE)                 # deep cantilever downstand
    k.box(-HX + 0.2, YF + 0.2, F1 - 0.45, HX - 0.2, YG - 0.13, F1 - 0.42, 'teak', LOUVRE)    # teak-lined soffit
    k.box(-HX + 0.3, YF + 0.24, F1 - 0.462, HX - 0.3, YF + 0.29, F1 - 0.45, 'lampGlow', '#ffe2a8')
    slab(k, (-HX - 0.9, YF - 0.9, HX + 0.9, YR + 0.9), [well], F2, 'stucco', WHITE, thick=0.26)
    k.box(-HX - 0.93, YF - 0.93, F2 - 0.06, HX + 0.93, YF - 0.9, F2 + 0.02, 'bronze', BRONZE)
    k.box(-HX - 0.93, YR + 0.9, F2 - 0.06, HX + 0.93, YR + 0.93, F2 + 0.02, 'bronze', BRONZE)
    k.box(-HX - 0.93, YF - 0.9, F2 - 0.06, -HX - 0.9, YR + 0.9, F2 + 0.02, 'bronze', BRONZE)
    k.box(HX + 0.9, YF - 0.9, F2 - 0.06, HX + 0.93, YR + 0.9, F2 + 0.02, 'bronze', BRONZE)

    # ---- ground floor envelope ----------------------------------------------------------------------------------
    k.wall((-HX, YG), (HX, YG), PL, F1 - SLAB, [
        {'kind': 'slider', 'at': 3.1, 'w': 4.6, 'head': 2.75},
        {'kind': 'door', 'at': 7.7, 'w': 2.2, 'head': 2.75, 'leaf_col': '#7a5230'},
        {'at': 12.4, 'w': 3.6, 'sill': 1.05, 'head': 2.35, 'transom': False}], out_dir=-1, **{**G, 'frame': TEAK, 'frame_bkt': 'teak'})
    k.wall((-HX, YR), (VX, YR), PL, PL + 2.95, [{'kind': 'slider', 'at': 2.65, 'w': 4.6, 'head': 2.75}], out_dir=1, **G)
    k.wall((-HX, YR), (VX, YR), PL + 2.95, F2 - SLAB, [
        {'at': 2.65, 'w': 4.6, 'sill': 0.12, 'head': 3.0, 'mullions': 3, 'transom': False, 'glass': 'glassDay'}], out_dir=1, **G)
    k.wall((VX, YR), (HX, YR), PL, F1 - SLAB, [
        {'kind': 'slider', 'at': 2.2, 'w': 3.6, 'head': 2.75}, {'kind': 'slider', 'at': 6.4, 'w': 2.4, 'head': 2.6}], out_dir=1, **G)
    LW = dict(col=LIME, bkt='limestone', trim=LIME, frame=BRONZE, frame_bkt='bronze')
    k.wall((-HX, YG), (-HX, VY), PL, F1 - SLAB, [{'at': 2.6, 'w': 2.6, 'sill': 1.5, 'head': 2.3, 'transom': False, 'mullions': 2}], out_dir=-1, **LW)
    k.wall((-HX, VY), (-HX, YR), PL, F2 - SLAB, [
        {'at': 0.85, 'w': 0.9, 'sill': 0.5, 'head': 5.7, 'mullions': 0, 'transom': False, 'glass': 'glassDay'}], out_dir=-1, **LW)
    k.wall((HX, YF), (HX, YR), PL, F1 - SLAB, [
        {'at': 3.7, 'w': 1.4, 'sill': 1.1, 'head': 2.3}, {'at': 6.6, 'w': 0.6, 'sill': 1.5, 'head': 2.3, 'mullions': 0, 'transom': False},
        {'at': 8.7, 'w': 0.8, 'sill': 1.4, 'head': 2.2, 'mullions': 0, 'transom': False},
        {'at': 11.5, 'w': 1.4, 'sill': 1.25, 'head': 2.35}], out_dir=1, **G)
    # limestone blade carrying the cantilever, slim bronze posts standing in the water court
    k.box(2.2, YF - 0.8, 0.0, 2.55, YG, F1 - 0.42, 'limestone', LIME, True)
    JOINT = '#cbbda2'
    zc = [PL + 0.6 * i for i in range(1, 5)]
    reveals(k, 'y', 2.2, -1, YF - 0.8, YG - 0.12, zc, JOINT)
    reveals(k, 'y', 2.55, 1, YF - 0.8, YG - 0.12, zc, JOINT)
    reveals(k, 'x', YF - 0.8, -1, 2.2, 2.55, zc, JOINT)
    reveals(k, 'y', -HX - 0.115, -1, VY + 1.5, YR + 0.11, [PL + 0.6 * i for i in range(1, 10)], JOINT)
    reveals(k, 'x', YR + 0.115, 1, -HX - 0.11, -HX + 0.34, [PL + 0.6 * i for i in range(1, 10)], JOINT)
    k.box(VX - 0.2, YR - 0.1, 0.0, VX + 0.2, YR + 0.55, F2 - 0.26, 'limestone', LIME, True)   # lake-side blade
    reveals(k, 'x', YR + 0.55, 1, VX - 0.2, VX + 0.2, [PL + 0.6 * i for i in range(1, 10)], JOINT)
    for xa, xb in ((-2.1, -0.9), (1.3, 2.2)):                       # teak-boarded entrance bay
        battens(k, 'x', YG - 0.115, -1, xa, xb, PL, F1 - 0.42, '#8a5a34', '#55361f')
    battens(k, 'x', YG - 0.115, -1, -0.9, 1.3, PL + 2.75, F1 - 0.42, '#8a5a34', '#55361f')
    for dx in range(8):                                             # soffit downlights: roof overhangs and the cantilever
        lx = -7.0 + 2.0 * dx
        k.box(lx - 0.07, YF - 0.57, F2 - 0.272, lx + 0.07, YF - 0.43, F2 - 0.26, 'lampGlow', '#ffe8b6')
        k.box(lx - 0.07, YR + 0.43, F2 - 0.272, lx + 0.07, YR + 0.57, F2 - 0.26, 'lampGlow', '#ffe8b6')
        k.box(lx - 0.07, YF + 1.0, F1 - 0.462, lx + 0.07, YF + 1.14, F1 - 0.45, 'lampGlow', '#ffe8b6')
    for sx, py in ((-1, -4.9), (1, -4.9)):
        cxp = 0.2 + sx * 1.62
        k.box(cxp - 0.26, py - 0.26, PL, cxp + 0.26, py + 0.26, PL + 0.62, 'limestone', LIME, True)
        k.plant('topiary', cxp, py, PL + 0.62, s=0.5)
    urli(k, -0.95, -7.9, PL)
    for px in (-7.25, -2.4):
        k.box(px - 0.06, YF + 0.22, 0.0, px + 0.06, YF + 0.34, F1 - 0.42, 'bronze', BRONZE, True)
    jaali(k, (2.55, YF + 0.08), (HX - 0.115, YF + 0.08), 0.0, F1 - 0.42, 'limestone', '#efe8da')
    k.box(2.55, YF, 0.0, HX - 0.115, YG - 0.1, 0.03, 'paver', '#cdbf9f', True)            # screened kitchen court
    k.plant('palm_pot', 3.6, -5.5, 0.03, s=0.9)
    k.plant('palm_pot', 6.4, -5.5, 0.03, s=0.9)
    k.plant('bougainvillea_pot', 5.0, -5.7, 0.03, s=0.8)

    # ---- upper floor: floating box behind the teak brise-soleil ----------------------------------------------------
    k.wall((-HX, YW), (HX, YW), F1, F2 - SLAB, [
        {'kind': 'slider', 'at': 2.5, 'w': 3.6, 'head': 2.6}, {'kind': 'slider', 'at': 8.0, 'w': 3.6, 'head': 2.6},
        {'at': 12.7, 'w': 2.4, 'sill': 1.0, 'head': 2.4, 'transom': False}], out_dir=-1, **G)
    k.wall((-HX, YF), (-HX, VY), F1, F2 - SLAB, [
        {'at': 4.6, 'w': 1.2, 'sill': 0.9, 'head': 2.4}, {'at': 6.7, 'w': 1.2, 'sill': 0.9, 'head': 2.4}], out_dir=-1, **G)
    k.wall((HX, YF), (HX, YR), F1, F2 - SLAB, [
        {'at': 2.2, 'w': 1.2, 'sill': 1.1, 'head': 2.3}, {'at': 6.6, 'w': 0.6, 'sill': 1.5, 'head': 2.3, 'mullions': 0, 'transom': False},
        {'at': 8.7, 'w': 0.8, 'sill': 1.4, 'head': 2.2, 'mullions': 0, 'transom': False},
        {'at': 11.5, 'w': 1.4, 'sill': 1.25, 'head': 2.35}], out_dir=1, **G)
    k.wall((VX, YR), (HX, YR), F1, F2 - SLAB, [
        {'kind': 'slider', 'at': 2.2, 'w': 3.4, 'head': 2.6}, {'kind': 'slider', 'at': 6.4, 'w': 2.4, 'head': 2.6}], out_dir=1, **G)
    FO = (-1.0, 2.0)                                                # framed picture opening in the screen
    n = int(round(2 * HX / 0.2))
    for i in range(n + 1):
        fx = -HX + 2 * HX * i / n
        if FO[0] - 0.1 < fx < FO[1] + 0.1:
            continue
        k.box(fx - 0.025, YF - 0.13, F1 - 0.40, fx + 0.025, YF + 0.09, F2 - 0.26, 'teak', LOUVRE)
    for sx in (-1, 1):
        for i in range(1, 11):
            fy = YF + 0.2 * i
            k.box(min(sx * (HX + 0.02), sx * (HX + 0.24)), fy - 0.025, F1 - 0.40, max(sx * (HX + 0.02), sx * (HX + 0.24)), fy + 0.025, F2 - 0.26, 'teak', LOUVRE)
        k.box(min(sx * (HX + 0.06), sx * (HX + 0.2)), YF - 0.1, F1 - 0.40, max(sx * (HX + 0.06), sx * (HX + 0.2)), YF + 2.1, F1 - 0.30, 'teak', TEAK)
    for xa, xb in ((-HX - 0.2, FO[0] - 0.14), (FO[1] + 0.14, HX + 0.2)):
        k.box(xa, YF - 0.09, F1 - 0.40, xb, YF + 0.05, F1 - 0.30, 'teak', TEAK)
        k.box(xa, YF - 0.09, F2 - 0.36, xb, YF + 0.05, F2 - 0.26, 'teak', TEAK)
    k.collide(-HX, YF - 0.1, F1, HX, YF + 0.06, F2 - 0.3)
    zmid = (F1 + F2) / 2 - 0.2
    for xa, xb in ((-HX - 0.2, FO[0] - 0.14), (FO[1] + 0.14, HX + 0.2)):     # tie rail + planted trough behind the fins
        k.box(xa, YF - 0.02, zmid, xb, YF + 0.03, zmid + 0.07, 'bronze', BRONZE)
    for xa, xb in ((-HX + 0.2, FO[0] - 0.2), (FO[1] + 0.2, HX - 0.2)):
        k.box(xa, YF + 0.14, F1, xb, YW - 0.16, F1 + 0.38, 'limestone', LIME, True)
        for i in range(3):
            k.plant('jasmine', xa + (xb - xa) * (i + 0.5) / 3, (YF + YW) / 2, F1 + 0.38, s=0.5, span=round((xb - xa) / 3, 2), axis='u')
    for fx in FO:                                                   # limestone picture frame + glass rail
        k.box(fx - 0.14, YF - 0.45, F1 - 0.40, fx + 0.14, YW, F2 - 0.26, 'limestone', LIME)
    k.box(FO[0] - 0.14, YF - 0.45, F1 - 0.40, FO[1] + 0.14, YW, F1 - 0.26, 'limestone', LIME)
    k.box(FO[0] - 0.14, YF - 0.45, F2 - 0.40, FO[1] + 0.14, YW, F2 - 0.26, 'limestone', LIME)
    k.railing((FO[0] + 0.14, YF - 0.3), (FO[1] - 0.14, YF - 0.3), F1, 1.05, 'glass')
    k.box(FO[0], YF - 0.45, F1 - 0.26, FO[1], YF, F1, 'limestone', LIME, True)
    # lake balcony
    k.box(VX + 0.2, YR, F1 - 0.2, HX, YR + 1.6, F1, 'stucco', WHITE, True)
    perimeter_rail(k, (VX + 0.23, YR + 0.5, HX - 0.03, YR + 1.57), F1, 1.05, 'glass', gaps={'s': [(VX, HX)], 'w': [(YR, YR + 0.56)]})
    k.railing((HX - 0.03, YR + 0.1), (HX - 0.03, YR + 0.5), F1, 1.05, 'glass')
    for lx in (0.0, 4.2):
        k.box(lx - 0.07, YR + 0.8, F1 - 0.212, lx + 0.07, YR + 0.94, F1 - 0.2, 'lampGlow', '#ffe8b6')
    # gallery rails round the double-height void
    k.railing((-HX + 0.12, VY - 0.03), (VX, VY - 0.03), F1, 1.05, 'glass')
    k.railing((VX + 0.03, VY - 0.03), (VX + 0.03, YR - 0.12), F1, 1.05, 'glass')

    # ---- partitions and stair -----------------------------------------------------------------------------------------
    P = dict(col='#ddd6ca', t=WALL_INT, exterior=False, frame=TEAK)
    DR = {'kind': 'door', 'w': 0.95}
    for z0, z1 in ((PL, F1 - SLAB), (F1, F2 - SLAB)):               # lake-side suite on both floors
        k.wall((CX, SY + 0.13), (CX, YR), z0, z1, [{**DR, 'at': 1.0, 'swing': 1}], **P)
        k.wall((5.2, SY + 0.07), (5.2, 3.4), z0, z1, [{**DR, 'at': 1.1, 'w': 0.85, 'swing': -1}], **P)
        k.wall((5.2, 3.4), (HX, 3.4), z0, z1, [], **P)
    k.wall((5.88, YP), (HX, YP), PL, F1 - SLAB, [{'kind': 'arch', 'style': 'cusped', 'at': 0.8, 'w': 1.15, 'head': 2.4}], **P)
    k.wall((-HX, YP), (CX, YP), F1, F2 - SLAB, [{**DR, 'at': 1.2, 'swing': -1}, {**DR, 'at': 6.0, 'swing': -1}], **P)
    k.wall((-2.5, YW), (-2.5, YP), F1, F2 - SLAB, [], **P)
    k.wall((-4.8, -3.3), (-4.8, YP), F1, F2 - SLAB, [{**DR, 'at': 1.1, 'w': 0.85, 'swing': -1}], **P)
    k.wall((-4.8, -3.3), (-2.5, -3.3), F1, F2 - SLAB, [], **P)
    k.wall((3.2, YW), (3.2, YP), F1, F2 - SLAB, [{**DR, 'at': 1.15, 'swing': -1}], **P)
    stair_core(k, SX, SY, -math.pi / 2, walls={'w': F2 + 2.6, 'n': F2 + 2.6, 'e': F2 + 2.6}, wall_col='#f7f3ea')
    with k.layer('int'):                                            # teak jaali between foyer and dining
        jaali(k, (-1.3, YG + 0.2), (-1.3, -2.1), PL, PL + 2.5, 'teak', '#8a5a34', cell=0.2, t=0.04)

    # ---- sky terrace ---------------------------------------------------------------------------------------------------
    perimeter_rail(k, (-HX, YF, HX, YR), F2, 1.05, 'glass')
    k.box(0.3, -2.4, F2 + 2.6, 6.9, 2.6, F2 + 2.8, 'stucco', WHITE, True)                # roof pavilion canopy
    k.box(0.27, -2.43, F2 + 2.74, 6.93, 2.63, F2 + 2.82, 'bronze', BRONZE)
    for py in (-2.2, 2.4):
        k.box(0.42, py - 0.05, F2, 0.52, py + 0.05, F2 + 2.6, 'bronze', BRONZE, True)
    k.box(0.5, -2.2, F2 + 2.58, 6.7, 2.4, F2 + 2.6, 'teak', LOUVRE)
    jaali(k, (5.95, 1.4), (5.95, 2.5), F2, F2 + 2.6, 'limestone', '#efe8da', solid=True)
    jaali(k, (5.95, -2.3), (5.95, -1.22), F2, F2 + 2.6, 'limestone', '#efe8da', solid=True)
    k.lamp(1.2, 0.0, F2 + 2.58, 'lantern', col=BRASS)
    k.box(2.3, 1.75, F2, 5.5, 2.3, F2 + 1.0, 'teak', '#8a5a34', True)                    # sky bar under the canopy
    k.box(2.24, 1.69, F2 + 1.0, 5.56, 2.42, F2 + 1.05, 'limestone', '#ebe7e0')
    for bx in (2.8, 3.6, 4.4, 5.2):
        bar_stool(k, bx, 2.78, F2)
        k.box(bx - 0.06, 1.4, F2 + 2.568, bx + 0.06, 1.52, F2 + 2.58, 'lampGlow', '#ffe8b6')
    k.cyl(2.7, 2.0, F2 + 1.05, F2 + 1.30, 0.07, 0.10, 'brass', BRASS, 8)
    k.cyl(5.1, 2.0, F2 + 1.05, F2 + 1.22, 0.12, 0.08, 'cobalt', '#2f6f8f', 8)
    garden_bench(k, 4.0, -1.16, F2, math.pi, w=2.6)
    deck(k, -7.2, 1.5, -2.1, 6.1, F2, F2 + 0.05, solid=True)
    k.pergola(-7.0, 1.7, -2.3, 5.9, F2, 2.5, '#7a5230', spacing=0.42)
    for i in range(9):                                              # slatted wind screen on the pergola's west side
        k.box(-7.02, 1.9 + 0.48 * i, F2 + 0.3, -6.97, 2.2 + 0.48 * i, F2 + 2.4, 'teak', LOUVRE)
    outdoor_lounge(k, -4.65, 2.5, F2 + 0.05, 0.0, fabric='#efe6d2')
    k.lamp(-4.65, 3.8, F2 + 2.5, 'lantern', col=BRASS)
    k.lamp(-3.2, 2.6, F2 + 2.5, 'lantern', col=BRASS)
    k.lamp(-6.1, 5.2, F2 + 2.5, 'lantern', col=BRASS)
    k.box(-6.9, -5.6, F2, -2.3, -3.3, F2 + 0.06, 'limestone', LIME, True)                 # sky reflecting pool
    with k.at(0.0, 0.0, F2 + 0.30):
        k.water_court(-6.9, -5.6, -2.3, -3.3, 0.0, depth=0.24, coping='#e8e1d2', tile='#2a6f86')
    deck(k, -6.9, -3.0, -2.3, -0.4, F2, F2 + 0.06)
    sun_lounger(k, -5.6, -2.75, F2 + 0.06, 0.0)
    sun_lounger(k, -4.5, -2.75, F2 + 0.06, 0.0)
    k.box(-3.6, -2.5, F2 + 0.06, -3.1, -2.0, F2 + 0.5, 'teak', '#7a5632', True)
    k.lamp(-3.35, -2.25, F2 + 0.5, 'globe')
    fire_bowl(k, 1.6, 4.8, F2)
    garden_bench(k, 1.6, 3.2, F2, 0.0, w=1.9)
    garden_bench(k, 3.2, 4.8, F2, math.pi / 2, w=1.9)
    for px, py, kind in ((6.3, 5.9, 'palm_pot'), (-0.2, 5.9, 'palm_pot'), (-7.0, -0.9, 'topiary'), (0.9, -5.6, 'topiary')):
        k.cyl(px, py, F2, F2 + 0.55, 0.26, 0.34, 'limestone', LIME, 10, solid=True)
        k.plant(kind, px, py, F2 + 0.55, s=0.7)
    for xa, xb in ((-7.2, -1.4), (2.4, 7.2)):
        k.box(xa, YF + 0.12, F2, xb, YF + 0.62, F2 + 0.5, 'limestone', LIME, True)
        for i in range(4):
            k.plant('boxball', xa + (xb - xa) * (i + 0.5) / 4, YF + 0.37, F2 + 0.5, s=0.32)
    k.box(HX - 0.62, -3.2, F2, HX - 0.12, 5.0, F2 + 0.5, 'limestone', LIME, True)
    for py in (-2.2, 0.0, 2.2, 4.2):
        k.plant('bougainvillea_pot', HX - 0.37, py, F2 + 0.5, s=0.5)

    # ---- interiors (streamed) ---------------------------------------------------------------------------------------------
    k.drape = '#e8e0cf'
    z = PL
    zc = F1 - SLAB
    k.floor_finish(-HX + 0.12, YG + 0.12, CX - 0.02, YR - 0.12, z, 'limestone', '#efe9dc')
    k.floor_finish(CX - 0.02, YG + 0.12, HX - 0.12, YP - 0.06, z, 'limestone', '#e3dccb')
    # dining by the water-court slider
    k.rug(-6.2, -3.6, -2.6, -1.0, z + 0.008, '#8b9d7a')
    k.dining(-4.4, -2.3, z, seats=8, along='x', top='#7a5230')
    k.console(-1.36, -3.2, z, math.pi / 2, w=1.5, art=None)
    # double-height living room
    k.rug(-7.0, 2.6, -2.5, 5.9, z + 0.008, '#b6a58c')
    k.sofa(-4.9, 2.0, z, 0.0, w=3.2, fabric='#e6ddca', cushion='#c9803f', l_return=1.5)
    k.table(-5.2, 4.2, z, 1.3, 0.8, 0.38, top='#f1ede3', top_bkt='limestone')
    k.armchair(-6.9, 5.4, z, math.pi * 0.8, fabric='#b88a5a')
    k.side_table(-6.85, 2.45, z)
    k.floor_lamp(-2.75, 5.85, z)
    k.shelf(CX - 0.06, 3.3, z, 2.9, 'y', 1, h=2.4)
    k.armchair(0.6, 4.6, z, math.pi * 0.5, fabric='#8b9d7a')
    k.armchair(-0.9, 5.6, z, math.pi, fabric='#8b9d7a')
    k.table(-0.3, 4.4, z, 0.6, 0.6, 0.5, round_top=True)
    k.drapes(True, YR - WALL_EXT / 2, -7.15, -2.55, z, 2.75, -1.0, lim=(-HX + 0.12, VX - 0.2))
    with k.layer('int'):
        k.box(-HX + 0.12, 2.9, z, -HX + 0.5, 5.9, z + 0.42, 'limestone', '#d9ccb3', soft=0.1, skip='w')    # hearth bench + linear fire
        k.box(-HX + 0.12, 3.3, z + 0.55, -HX + 0.2, 5.5, z + 0.95, 'bronze', '#26272a', skip='w')
        k.box(-HX + 0.2, 3.4, z + 0.58, -HX + 0.215, 5.4, z + 0.78, 'lampGlow', '#ffb35c', skip='btwsn')
        k.box(-HX + 0.12, 3.5, z + 1.5, -HX + 0.16, 5.3, z + 3.6, 'fabric', '#b4553f', soft=0.3, skip='w')  # tall handloom hanging
        k.box(-HX + 0.16, 3.7, z + 1.7, -HX + 0.17, 5.1, z + 3.4, 'fabric', '#e2b56c', skip='btwsn')
        with k.at(-HX + 0.12, 2.9, z):
            k.block(0.0, 0.0, 0.38, 3.0, 0.42)
        for lx, ly, drop in ((-5.4, 3.2, 2.2), (-4.6, 4.3, 2.9), (-3.9, 3.4, 1.6)):         # brass lanterns in the double height
            k.leg(lx, ly, F2 - SLAB - drop, F2 - SLAB, 0.006, BRASS, 'brass')
            k.lamp(lx, ly, F2 - SLAB - drop, 'lantern', col=BRASS)
        for dx in (-0.9, 0.0, 0.9):
            k.lamp(-4.4 + dx, -2.3, zc, 'dome')
        k.lamp(0.2, -3.0, zc, 'pendant')
        k.lamp(-0.2, 4.6, zc, 'pendant')
        k.lamp(4.0, 4.6, zc, 'flush')
        k.lamp(6.6, -2.9, zc, 'flush')
    grand_piano(k, -0.6, 2.9, z, math.pi)
    k.console(-HX + 0.13, -1.9, z, -math.pi / 2, w=2.2, art=None)
    with k.layer('int'), k.at(-HX + 0.12, -1.9, 0.0, -math.pi / 2):
        k.picture(0.0, 0.0, z + 1.5, 1.9, 0.62, '#c9803f', frame='#3b3a38', frame_bkt='bronze')
    k.console(CX - 0.02, 0.68, z, math.pi / 2, w=0.95, art='#c9803f')
    k.rug(-0.8, -3.9, 1.2, -2.4, z + 0.008, '#b8623f')
    k.planter(-1.7, -1.7, z, 'palm_pot', 0.9)
    k.planter(-7.0, 1.6, z, 'palm_pot', 1.0)
    k.planter(1.5, 6.0, z, 'palm_pot', 0.8)
    k.kitchen(2.3, YP - 0.07, z, 3.5, 'x', flip=-1, front='#4f5f58', island=True)
    k.puja(6.73, 0.5, z, 0.0)
    with k.layer('int'):
        k.lamp(6.73, 0.2, zc - 0.5, 'lantern', col=BRASS)
    for zz in (PL, F1):                                             # stacked lake suites
        k.floor_finish(CX + 0.06, SY + 0.14, HX - 0.12, YR - 0.12, zz, 'teak', '#8f6a42')
        k.bed(HX - 0.20, 5.0, zz, math.pi / 2, w=1.7, accent='#8b9d7a' if zz == PL else '#3f5d73', bench=True)
        k.wardrobe(CX + 0.06, 3.3, zz, 2.4, 'y', -1)
        k.bath(5.28, SY + 0.15, zz, 2.1, 1.9, 0.0)
        k.rug(3.0, 4.0, 4.7, 6.0, zz + 0.008, '#c9b79a')
    z = F1
    zc = F2 - SLAB
    floor_plate(k, (-HX + 0.12, YP + 0.06, CX - 0.06, YR - 0.12), [void, well], z, 'teak', '#94693c')
    # gallery lounge looking over the double-height room to the lake
    k.sofa(CX - 0.06, 4.3, z, math.pi / 2, w=2.6, fabric='#e6ddca', cushion='#3f5d73')
    k.rug(-1.3, 3.1, 1.0, 5.5, z + 0.008, '#b8623f')
    k.table(0.3, 4.3, z, 0.6, 1.1, 0.38)
    k.armchair(-1.8, 3.3, z, -math.pi / 2, fabric='#8b9d7a')
    k.side_table(1.6, 5.95, z)
    k.desk(-6.6, 0.78, z, 0.0, w=1.4)
    k.armchair(-3.4, 1.1, z, math.pi, fabric='#b88a5a')
    k.planter(1.55, 2.95, z, 'palm_pot', 0.8)
    k.console(-0.1, YP + 0.06, z, 0.0, w=1.6, art='#7c93a8')
    with k.layer('int'):
        k.lamp(0.2, 4.4, zc, 'pendant')
        k.lamp(-4.9, 0.0, zc, 'pendant')
        k.lamp(-5.2, -3.9, zc, 'pendant')
        k.lamp(1.2, -3.6, zc, 'pendant')
        k.lamp(4.0, 4.6, zc, 'flush')
        k.lamp(5.4, -3.5, zc, 'flush')
        k.box(3.9, -5.7, z, 5.0, -4.9, z + 0.58, 'limestone', '#f4f1ea', soft=0.35)              # soaking tub by the window
        k.box(3.98, -5.62, z + 0.5, 4.92, -4.98, z + 0.585, 'poolWater', '#9fd3dc', skip='bsnew')
        k.leg(3.84, -5.3, z, z + 0.9, 0.014, BRASS, 'brass')
        with k.at(3.9, -5.7, z):
            k.block(0.0, 0.0, 1.1, 0.8, 0.58)
    k.shelf(-5.6, YP + 0.06, z, 3.0, 'x', 1, h=2.1)
    # west bedroom
    k.floor_finish(-HX + 0.12, YW + 0.12, -2.56, YP - 0.06, z, 'teak', '#8f6a42')
    # bed kept short and south so the way past its foot (round the bath corner) stays a full walker wide
    k.bed(-HX + 0.20, -4.76, z, -math.pi / 2, w=1.6, l=1.9, accent='#c9803f', stands='l')
    k.rug(-6.6, -5.6, -4.2, -4.6, z + 0.008, '#c9b79a')
    k.wardrobe(-2.56, -5.8, z, 2.3, 'y', 1)
    k.bath(-4.74, -3.24, z, 2.1, 2.0, 0.0)
    # master bedroom
    k.floor_finish(-2.44, YW + 0.12, 3.14, YP - 0.06, z, 'teak', '#8f6a42')
    k.bed(1.2, YP - 0.14, z, math.pi, w=1.9, accent='#b4553f', bench=True)
    k.rug(-0.6, -5.4, 3.0, -3.3, z + 0.008, '#c9b79a')
    k.armchair(-1.9, -4.9, z, math.pi * 0.25, fabric='#c9b79a')
    k.floor_lamp(-2.1, -5.55, z)
    # dressing room and bath
    k.floor_finish(3.26, YW + 0.12, HX - 0.12, YP - 0.06, z, 'limestone', '#f1ede4')
    k.floor_finish(5.94, YP - 0.06, HX - 0.12, SY + 0.01, z, 'limestone', '#f1ede4', edge=0.0)
    k.wardrobe(3.26, -3.9, z, 2.7, 'y', -1)
    k.bath(HX - 0.14, -5.8, z, 2.2, 1.9, math.pi / 2)
    k.wardrobe(6.0, SY + 0.01, z, 1.35, 'x', -1)
    k.rug(6.2, -0.85, 7.1, 0.75, z + 0.008, '#8c4a3c', border='#e2b56c')             # runner through the dressing passage
    k.dining(-0.1, -3.9, F2, seats=8, along='x', top='#7a5632', seat='#efe6d2', dressed=False)

    # ---- water court, arrival, lake deck -----------------------------------------------------------------------------------
    px0, py0, px1, py1 = -7.3, -9.0, -1.6, YG - 0.12
    k.box(px0, py0, 0.0, px1, py1, PL - 0.38, 'plinth', '#a8a093', True)
    with k.at(0.0, 0.0, PL - 0.06):
        k.water_court(px0, py0, px1, py1, 0.0, depth=0.26, coping='#e8e1d2', tile='#2a6f86')
    ns = 5
    s0, s1 = py0 + 0.28, py1 - 0.28
    sl = (s1 - s0 - 0.11 * (ns - 1)) / ns
    for i in range(ns):                                             # stepping stones to the great-room slider
        ya = s0 + i * (sl + 0.11)
        k.box(-5.05, ya, PL - 0.32, -3.75, ya + sl, PL, 'limestone', '#ded5c2', True)
    k.collide(-5.05, py0, PL - 0.3, -3.75, py1, PL - 0.002)
    for xa, xb in ((-5.2, -3.6), (px1, 2.2)):
        for i in range(2):
            k.box(xa, py0 - 0.32 * (i + 1), 0.0, xb, py0 - 0.32 * i, PL - 0.15 * (i + 1), 'limestone', '#e8e1d2', True)
    k.box(px1, py0, 0.0, 2.2, YG - 0.1, PL, 'limestone', '#e8e1d2', True)                 # entry terrace
    for lx in (-0.9, 1.3):
        k.lamp(lx, YG - 1.0, F1 - 0.45, 'lantern', col=BRASS)
    k.lamp(2.15, YF - 0.5, 2.2, 'sconce')
    k.box(-HX - 0.1, YR + 0.1, 0.0, HX + 0.1, YR + 2.9, PL - 0.04, 'plinth', '#a8a093', True)   # lake deck
    deck(k, -HX - 0.1, YR + 0.1, HX + 0.1, YR + 2.9, PL - 0.04, PL)
    for i in range(2):
        k.box(0.8, YR + 2.9 + 0.32 * i, 0.0, 5.2, YR + 3.22 + 0.32 * i, PL - 0.15 * (i + 1), 'limestone', '#e8e1d2', True)
    ix0, iy0, ix1, iy1 = -HX - 0.1, YR + 2.9, -0.4, YR + 4.7           # infinity pool on the lake edge
    k.box(ix0, iy0, 0.0, ix1, iy1, PL - 0.38, 'plinth', '#a8a093', True)
    with k.at(0.0, 0.0, PL - 0.06):
        k.water_court(ix0, iy0, ix1, iy1, 0.0, depth=0.26, coping='#e8e1d2', tile='#1f7f9c', lotus=False)
    k.box(ix0 + 0.3, iy1 - 0.3, PL - 0.02, ix1 - 0.3, iy1 - 0.27, PL - 0.005, 'lampGlow', '#bfeaf0')
    outdoor_lounge(k, -2.2, YR + 0.65, PL, 0.0, fabric='#efe6d2')
    sun_lounger(k, -6.95, YR + 0.6, PL, 0.0)
    sun_lounger(k, -6.1, YR + 0.6, PL, 0.0)
    k.box(3.6, YR + 1.0, PL + 0.70, 5.9, YR + 1.9, PL + 0.75, 'teak', '#7a5632', True)   # deck dining under the balcony
    for lx in (3.75, 5.75):
        k.box(lx - 0.05, YR + 1.1, PL, lx + 0.05, YR + 1.8, PL + 0.70, 'teak', '#5f432a')
    garden_bench(k, 4.75, YR + 0.42, PL, 0.0, w=2.0, cushion=None)
    garden_bench(k, 4.75, YR + 2.48, PL, math.pi, w=2.0, cushion=None)
    k.box(-HX - 0.62, YR + 0.62, 0.0, -HX - 0.6, YR + 0.64, F2 - 0.26, 'brass', BRASS)       # brass rain chain
    k.cyl(-HX - 0.61, YR + 0.63, 0.0, 0.16, 0.22, 0.3, 'brass', BRASS, 8)
    cb = (-11.2, -15.4, 11.2, 12.2)
    meta = k.compound(*cb, gates=[(-1.8, 2.4)], style={'wall': '#f1ece1', 'pier': '#e9dfca', 'band': '#b99a6b', 'rear_open': True})
    front_garden(k, 0.3, cb[1] + 0.3, py0 - 0.64, 2.6, paver='#cfc3a8', edge='#e8e1d2', urns=False)
    k.box(5.3, YR + 3.54, 0.0, 9.9, 11.2, 0.04, 'paver', '#cfc3a8', True)                  # lake lawn terrace + fire bowl
    fire_bowl(k, 7.6, 10.2, 0.04)
    garden_bench(k, 7.6, 8.6, 0.04, 0.0, w=2.0)
    for i in range(4):                                              # stepping pads round to the kitchen court
        k.box(8.5, -8.6 + 1.5 * i, 0.0, 9.5, -7.6 + 1.5 * i, 0.04, 'limestone', '#ded5c2', True)
    for gx, gy, kind, s in ((-8.6, -12.6, 'champa', 1.0), (8.4, -12.2, 'sakura', 1.0), (-9.8, -6.0, 'palm', 0.9), (10.4, 9.4, 'champa', 0.85),
                            (5.6, -13.6, 'lavender', 0.9), (-5.2, -13.4, 'lavender', 0.9), (-7.4, -10.2, 'flowerbed', 0.8),
                            (-2.6, -10.4, 'flowerbed', 0.8), (5.0, -7.6, 'hydrangea', 0.9), (6.6, -9.8, 'hydrangea', 0.8),
                            (9.9, -2.0, 'bougainvillea_pot', 0.8), (9.9, 2.4, 'bougainvillea_pot', 0.8), (-9.8, 1.0, 'hedge', 0.8),
                            (-9.8, 5.0, 'hedge', 0.8), (-9.8, 9.0, 'jasmine', 0.8), (2.0, 11.0, 'lavender', 0.8)):
        k.plant(kind, gx, gy, 0.0, s=s)
    for lx, ly in ((-8.2, -9.6), (-6.2, -9.6), (4.4, -9.4), (0.2, 10.9), (4.6, 10.4), (9.9, -9.2), (-9.9, -9.2), (-9.9, 7.0)):
        k.lamp(lx, ly, 0.0, 'bollard')
    walk = [
        {'floor': 0, 'roomId': 'great-room', 'label': 'Ground · Glass Great Room', 'pos': [0.2, -1.7, PL], 'yawDeg': 0.0},
        {'floor': 1, 'roomId': 'sky-lounge', 'label': 'Upper · Gallery Lounge', 'pos': [0.4, 1.6, F1], 'yawDeg': 0.0},
        {'floor': 2, 'roomId': 'sky-terrace', 'label': 'Sky Terrace · Pergola Lounge', 'pos': [-0.6, 0.2, F2], 'yawDeg': 0.0},
    ]
    return pack_design(
        'akasha-pavilion', 'Akasha Sky Pavilion', 'Sky Pavilion Residence · G+1 · glass great room, teak-screened floating storey & water court',
        k, (-HX + 0.14, YG + 0.14, HX - 0.14, YR - 0.14), 0.2, (-0.9, 1.3), walk, meta,
        extra={'dna': ['villa-azure', 'grand-40x60-duplex'], 'bedrooms': 4, 'lakeTerrace': 'sky-terrace'},
    )


# ====================================================================================================
# 4. ALPENROSE LAKEHOUSE - Swiss alpine chalet-modern lakehouse (open plot, no compound wall)
# ====================================================================================================
def _hole_of(o: dict, z0: float) -> tuple[float, float, float, float]:
    kind = o.get('kind', 'win')
    sill = o.get('sill', 0.0 if kind != 'win' else 0.90)
    pad = 0.11 if kind == 'win' else 0.02
    return (o['at'] - o['w'] / 2 - pad, o['at'] + o['w'] / 2 + pad, z0 + sill - (0.08 if kind == 'win' else 0.0), z0 + o.get('head', 2.35) + (0.11 if kind == 'win' else 0.0))


def timber_wall(k: Kit, p0: Sequence[float], p1: Sequence[float], z0: float, z1: float, ops: Sequence[dict], out: int,
                col: str, joint: str, pitch: float = 0.3, **kw: Any) -> None:
    """Horizontally boarded timber wall: Kit.wall in the teak bucket plus shadow joints that stop at every opening."""
    k.wall(p0, p1, z0, z1, ops, bkt='teak', col=col, out_dir=out, **kw)
    (x0, y0), (x1, y1) = p0, p1
    horiz = abs(y1 - y0) < 1e-6
    start, end = (x0, x1) if horiz else (y0, y1)
    sgn = 1.0 if end >= start else -1.0
    length = abs(end - start)
    face = (y0 if horiz else x0) + out * WALL_EXT / 2
    holes = [_hole_of(o, z0) for o in ops]
    n = int((z1 - z0 - 0.05) / pitch)
    for j in range(1, n + 1):
        zz = z0 + j * pitch
        cur = 0.0
        cuts = sorted((h[0], h[1]) for h in holes if h[2] - 0.03 < zz < h[3] + 0.01)
        for lo, hi in [*cuts, (length, length)]:
            if lo - cur > 0.05:
                a, b = sorted((start + sgn * cur, start + sgn * lo))
                reveals(k, 'x' if horiz else 'y', face, out, a, b, [zz], joint, bkt='teak', d=0.01, h=0.02)
            cur = max(cur, hi)


def flower_box(k: Kit, p0: Sequence[float], p1: Sequence[float], z: float, out: int, wood: str = '#6e4a2c') -> None:
    """Geranium trough hung on the outer face of a balcony rail (axis-aligned run); `out` points away from the house."""
    (x0, y0), (x1, y1) = p0, p1
    horiz = abs(y1 - y0) < 1e-6
    fixed = y0 if horiz else x0
    a0, a1 = sorted((x0, x1) if horiz else (y0, y1))
    d0, d1 = sorted((fixed + out * 0.05, fixed + out * 0.27))
    g0, g1 = sorted((fixed + out * 0.07, fixed + out * 0.25))

    def hb(lo, hi, da, db, za, zb, bkt, col):
        if horiz:
            k.box(lo, da, za, hi, db, zb, bkt, col)
        else:
            k.box(da, lo, za, db, hi, zb, bkt, col)
    hb(a0, a1, d0, d1, z, z + 0.2, 'teak', wood)
    hb(a0 + 0.02, a1 - 0.02, g0, g1, z + 0.2, z + 0.27, 'fabric', '#4c7a45')
    n = max(1, int(round((a1 - a0) / 0.55)))
    for i in range(n):
        lo = a0 + (a1 - a0) * (i + 0.18) / n
        hi = a0 + (a1 - a0) * (i + 0.82) / n
        hb(lo, hi, g0 + 0.01, g1 - 0.01, z + 0.27, z + 0.36, 'fabric', ('#c9303e', '#e8627f', '#d6455a')[i % 3])
    c = k.world([(a0 + a1) / 2, fixed + out * 0.16, z + 0.3] if horiz else [fixed + out * 0.16, (a0 + a1) / 2, z + 0.3])
    k.garden.append({'kind': 'windowbox', 'u': round(float(c[0]), 3), 'v': round(float(c[1]), 3), 'w': round(float(c[2]), 3),
                     'span': round(a1 - a0, 2), 'axis': 'u' if horiz else 'v'})


def build_alpenrose_lakehouse() -> tuple[dict[str, Any], dict[str, Any] | None]:
    k = Kit()
    k.paint = '#e6dbc6'                         # limewashed rooms (the ceilings are timber)
    k.paint_bkt = {'teak': '#c9a06a'}           # the boarded upper storey is pine-panelled inside
    k.board = 0.19                              # oak boards: seams every 19 cm
    STONE, QUOIN, TIMBER, JOINT, DARK, SLATE, GREEN = '#c3baa8', '#e4dccb', '#a8763f', '#7a522c', '#5f3f24', '#4f545b', '#4f6f52'
    HX, HY = 6.5, 5.5                    # house core 13 x 11
    BW, BF, BR = 1.0, 1.3, 1.5           # wrap-around balcony: sides, street, lake
    ZE, RISE, OV = F2 + 0.55, 3.3, 1.2   # eave line on the wall, roof rise to the ridge (ridge along y), overhang
    ZR = ZE + RISE
    DY = 2.6                             # loft gable wall is recessed to here: the lake end of the loft is the open sky deck
    SX, SY = -STAIR_W / 2, -2.9
    well = stair_void(SX, SY)

    def zr(x: float) -> float:           # underside of the roof plane
        return ZE + RISE * (1.0 - abs(x) / HX)

    # ---- stone podium, floors ----------------------------------------------------------------------------------
    TX0, TY0, TX1, TY1 = -HX - 1.15, -HY - 1.5, HX + 1.15, HY + 2.9
    k.box(TX0, TY0, 0.0, TX1, TY1, PL - 0.05, 'dryStone', '#a9a294', True)
    k.box(TX0, TY0, PL - 0.05, TX1, TY1, PL, 'paver', '#cfc6b3', True)
    k.box(TX0 - 0.06, TY0 - 0.06, PL - 0.09, TX1 + 0.06, TY0, PL + 0.0, 'limestone', QUOIN)
    k.box(TX0 - 0.06, TY1, PL - 0.09, TX1 + 0.06, TY1 + 0.06, PL + 0.0, 'limestone', QUOIN)
    for sy, ye in ((-1, TY0), (1, TY1)):                                # steps to the street path and down to the lake lawn
        for i in range(2):
            y0, y1 = sorted((ye + sy * 0.32 * i, ye + sy * 0.32 * (i + 1)))
            k.box(-1.7, y0, 0.0, 1.7, y1, PL - 0.15 * (i + 1), 'limestone', QUOIN, True)
    slab(k, (-HX, -HY, HX, HY), [well], F1, 'limestone', '#e9e2d3')
    slab(k, (-HX, -HY, HX, HY), [well], F2, 'teak', '#9a6e40')
    k.box(-HX - BW, -HY - BF, F1 - 0.14, HX + BW, -HY, F1, 'teak', '#9a6e40', True)      # wrap-around balcony deck
    k.box(-HX - BW, HY, F1 - 0.14, HX + BW, HY + BR, F1, 'teak', '#9a6e40', True)
    for sx in (-1, 1):
        k.box(min(sx * HX, sx * (HX + BW)), -HY, F1 - 0.14, max(sx * HX, sx * (HX + BW)), HY, F1, 'teak', '#9a6e40', True)
    k.box(-HX - BW - 0.04, -HY - BF - 0.04, F1 - 0.30, HX + BW + 0.04, -HY - BF + 0.1, F1 - 0.14, 'teak', DARK)   # edge beams
    k.box(-HX - BW - 0.04, HY + BR - 0.1, F1 - 0.30, HX + BW + 0.04, HY + BR + 0.04, F1 - 0.14, 'teak', DARK)
    for sx in (-1, 1):
        xa, xb = sorted((sx * (HX + BW - 0.1), sx * (HX + BW + 0.04)))
        k.box(xa, -HY - BF, F1 - 0.30, xb, HY + BR, F1 - 0.14, 'teak', DARK)

    # ---- timber frame: posts, braces, rails, flower boxes --------------------------------------------------------
    RX, RYF, RYR = HX + BW - 0.08, -HY - BF + 0.08, HY + BR - 0.08
    zb = F1 - 0.30
    for px in (-RX, -2.3, 2.3, RX):
        for py in (RYF, RYR):
            k.column(px, py, PL, zb, 0.09, 'teak', DARK, 'timber')
            for d in (-1, 1):
                if abs(px + d * 0.6) < RX + 0.05:
                    poly = [(px + 0.09, zb - 0.55), (px + 0.64, zb), (px + 0.09, zb)] if d > 0 else [(px - 0.64, zb), (px - 0.09, zb - 0.55), (px - 0.09, zb)]
                    vprism(k, 'x', py, poly, 0.08, 'teak', DARK)
    for px in (-RX, RX):
        k.column(px, 0.0, PL, zb, 0.09, 'teak', DARK, 'timber')
        for d in (-1, 1):
            poly = [(0.09, zb - 0.55), (0.64, zb), (0.09, zb)] if d > 0 else [(-0.64, zb), (-0.09, zb - 0.55), (-0.09, zb)]
            vprism(k, 'y', px, poly, 0.08, 'teak', DARK)
        for py in (RYF, RYR):                                           # corner posts carry on up to the eave purlin
            k.box(px - 0.08, py - 0.08, F1, px + 0.08, py + 0.08, zr(RX) - 0.05, 'teak', DARK, True)
        k.box(px - 0.07, RYF, zr(RX) - 0.24, px + 0.07, RYR, zr(RX) - 0.06, 'teak', DARK)
    perimeter_rail(k, (-RX, RYF, RX, RYR), F1, 1.0, 'timber', '#7a5230')
    for xa, xb in ((-RX + 0.15, -2.45), (-2.15, 2.15), (2.45, RX - 0.15)):
        flower_box(k, (xa, RYF), (xb, RYF), F1 + 0.62, -1)
        flower_box(k, (xa, RYR), (xb, RYR), F1 + 0.62, 1)
    for sx in (-1, 1):
        for ya, yb in ((RYF + 0.15, -0.15), (0.15, RYR - 0.15)):
            flower_box(k, (sx * RX, ya), (sx * RX, yb), F1 + 0.62, sx)

    # ---- stone ground storey -------------------------------------------------------------------------------------
    SW = dict(bkt='dryStone', col=STONE, trim=QUOIN, frame=DARK)
    WIN = {'w': 1.5, 'head': 2.35, 'shutter': GREEN, 'hood': True}
    k.wall((-HX, -HY), (HX, -HY), PL, F1 - SLAB, [
        {**WIN, 'at': 2.3}, {'kind': 'door', 'at': HX, 'w': 1.7, 'head': 2.5, 'leaf_col': '#7a5230'}, {**WIN, 'at': 10.7}], out_dir=-1, **SW)
    k.wall((-HX, HY), (HX, HY), PL, F1 - SLAB, [
        {'kind': 'slider', 'at': 2.5, 'w': 3.4, 'head': 2.6}, {'kind': 'slider', 'at': HX, 'w': 2.6, 'head': 2.6},
        {'kind': 'slider', 'at': 10.5, 'w': 3.4, 'head': 2.6}], out_dir=1, **SW)
    k.wall((-HX, -HY), (-HX, HY), PL, F1 - SLAB, [{**WIN, 'at': 2.5, 'w': 1.4}, {**WIN, 'at': 8.2, 'w': 1.4}], out_dir=-1, **SW)
    k.wall((HX, -HY), (HX, HY), PL, F1 - SLAB, [{**WIN, 'at': 8.2, 'w': 1.4}], out_dir=1, **SW)
    for sx in (-1, 1):                                                  # limestone quoins
        for sy in (-1, 1):
            for i in range(7):
                long_x = i % 2 == 0
                xa, xb = sorted((sx * (HX + 0.135), sx * (HX - (0.5 if long_x else 0.28))))
                ya, yb = sorted((sy * (HY + 0.135), sy * (HY - (0.28 if long_x else 0.5))))
                k.box(xa, ya, PL + 0.02 + 0.44 * i, xb, yb, PL + 0.40 + 0.44 * i, 'limestone', QUOIN)
    for sx in (-1, 1):
        k.lamp(sx * 1.15, -HY - 0.2, PL + 2.25, 'sconce')
        k.lamp(sx * 2.3, HY + 0.2, PL + 2.45, 'sconce')
        k.lamp(sx * 6.0, HY + 0.2, PL + 2.45, 'sconce')

    # ---- timber upper storey -------------------------------------------------------------------------------------
    TW = dict(col=TIMBER, joint=JOINT, trim='#e9dcc3', frame='#efe6d2', frame_bkt='stucco')
    TWN = {'w': 1.4, 'head': 2.3, 'shutter': GREEN}
    timber_wall(k, (-HX, -HY), (HX, -HY), F1, F2 - SLAB, [
        {**TWN, 'at': 2.3}, {'kind': 'french', 'at': HX, 'w': 1.5, 'head': 2.4}, {**TWN, 'at': 10.7}], -1, **TW)
    timber_wall(k, (-HX, HY), (HX, HY), F1, F2 - SLAB, [
        {'kind': 'slider', 'at': 3.2, 'w': 2.6, 'head': 2.45}, {'kind': 'slider', 'at': 9.8, 'w': 2.6, 'head': 2.45}], 1, **TW)
    for sx in (-1, 1):
        timber_wall(k, (sx * HX, -HY), (sx * HX, HY), F1, F2 - SLAB, [
            {**TWN, 'at': 1.9, 'w': 1.2}, {'at': 5.1, 'w': 0.8, 'sill': 1.3, 'head': 2.2, 'mullions': 0, 'transom': False},
            {**TWN, 'at': 9.95, 'w': 1.1}], sx, **TW)
        k.box(min(sx * (HX - 0.115), sx * (HX + 0.115)), -HY - 0.115, F2 - SLAB, max(sx * (HX - 0.115), sx * (HX + 0.115)), HY + 0.115, ZE + 0.05, 'teak', TIMBER, True)
        reveals(k, 'y', sx * (HX + 0.115), sx, -HY, HY, [F2 + 0.02, F2 + 0.3], JOINT, bkt='teak', d=0.01, h=0.02)
        for sy in (-1, 1):                                              # dark corner boards
            xa, xb = sorted((sx * (HX + 0.14), sx * (HX - 0.12)))
            ya, yb = sorted((sy * (HY + 0.14), sy * (HY - 0.12)))
            k.box(xa, ya, F1, xb, yb, ZE, 'teak', DARK)
    k.box(-HX - 0.13, -HY - 0.13, F2 - 0.2, HX + 0.13, -HY, F2 + 0.0, 'teak', DARK)       # belt beams over the upper storey
    k.box(-HX - 0.13, HY, F2 - 0.2, HX + 0.13, HY + 0.13, F2 + 0.0, 'teak', DARK)

    # ---- loft: street gable, recessed glazed lake gable, sky deck ---------------------------------------------------
    gy = -HY
    for sx in (-1, 1):
        poly = [(-HX, F2), (-0.85, F2), (-0.85, zr(0.85)), (-HX, ZE)] if sx < 0 else [(0.85, F2), (HX, F2), (HX, ZE), (0.85, zr(0.85))]
        vprism(k, 'x', gy, poly, WALL_EXT, 'teak', TIMBER, True)
    vprism(k, 'x', gy, [(-0.85, F2), (0.85, F2), (0.85, F2 + 0.95), (-0.85, F2 + 0.95)], WALL_EXT, 'teak', TIMBER, True)
    vprism(k, 'x', gy, [(-0.85, F2 + 2.2), (0.85, F2 + 2.2), (0.85, zr(0.85)), (0.0, ZR), (-0.85, zr(0.85))], WALL_EXT, 'teak', TIMBER, True)
    k.box(-0.79, gy - 0.012, F2 + 1.01, 0.79, gy + 0.012, F2 + 2.14, 'winWarm', '#ffd48e', True)
    for xa, xb, za, zb2 in ((-0.85, -0.79, 0.95, 2.2), (0.79, 0.85, 0.95, 2.2), (-0.03, 0.03, 1.01, 2.14), (-0.85, 0.85, 0.95, 1.01), (-0.85, 0.85, 2.14, 2.2)):
        k.box(xa, gy - 0.05, F2 + za, xb, gy + 0.05, F2 + zb2, 'stucco', '#efe6d2')
    for sx in (-1, 1):
        xa, xb = sorted((sx * 0.9, sx * 1.36))
        k.box(xa, gy - 0.16, F2 + 0.95, xb, gy - 0.12, F2 + 2.2, 'cobalt', GREEN)
    flower_box(k, (-0.85, gy - 0.1), (0.85, gy - 0.1), F2 + 0.68, -1)
    for j in range(1, 12):                                              # boarding joints on the street gable
        zz = F2 + 0.3 * j
        xe = HX * (1.0 - (zz - ZE) / RISE) if zz > ZE else HX
        for xa, xb in ((-xe, -1.4), (1.4, xe)) if F2 + 0.9 < zz < F2 + 2.25 else ((-xe, xe),):
            if xb - xa > 0.1:
                reveals(k, 'x', gy - 0.115, -1, xa, xb, [zz], JOINT, bkt='teak', d=0.01, h=0.02)
    # lake gable: timber-framed glass wall with a wide walk-through
    for sx in (-1, 1):
        poly = [(-HX, F2), (-3.5, F2), (-3.5, zr(3.5)), (-HX, ZE)] if sx < 0 else [(3.5, F2), (HX, F2), (HX, ZE), (3.5, zr(3.5))]
        vprism(k, 'x', DY, poly, 0.16, 'teak', TIMBER, True)
        gl = [(-3.42, F2 + 0.1), (-1.72, F2 + 0.1), (-1.72, zr(1.72) - 0.2), (-3.42, zr(3.42) - 0.2)] if sx < 0 else \
            [(1.72, F2 + 0.1), (3.42, F2 + 0.1), (3.42, zr(3.42) - 0.2), (1.72, zr(1.72) - 0.2)]
        vprism(k, 'x', DY, gl, 0.024, 'glassDay', '#7090a4', True)
        k.box(min(sx * 1.6, sx * 1.74), DY - 0.08, F2, max(sx * 1.6, sx * 1.74), DY + 0.08, zr(1.67) - 0.02, 'teak', DARK, True)
        k.box(min(sx * 1.74, sx * 3.5), DY - 0.06, F2, max(sx * 1.74, sx * 3.5), DY + 0.06, F2 + 0.1, 'teak', DARK)
    k.box(-1.74, DY - 0.08, F2 + 2.3, 1.74, DY + 0.08, F2 + 2.44, 'teak', DARK)
    vprism(k, 'x', DY, [(-1.6, F2 + 2.44), (1.6, F2 + 2.44), (1.6, zr(1.6) - 0.2), (0.0, ZR - 0.2), (-1.6, zr(1.6) - 0.2)], 0.024, 'glassDay', '#7090a4')
    k.box(-0.04, DY - 0.06, F2 + 2.44, 0.04, DY + 0.06, ZR - 0.1, 'teak', DARK)
    k.box(-3.7, HY, F2 - 0.14, 3.7, HY + 1.1, F2, 'teak', '#9a6e40', True)                 # sky-deck balcony
    k.box(-3.74, HY + 0.96, F2 - 0.3, 3.74, HY + 1.14, F2 - 0.14, 'teak', DARK)
    DX, DYE = 3.62, HY + 1.02
    k.railing((-DX, DYE), (DX, DYE), F2, 1.0, 'timber', '#7a5230')
    for sx in (-1, 1):
        k.railing((sx * DX, DY + 0.1), (sx * DX, DYE), F2, 1.0, 'timber', '#7a5230')
        k.box(sx * DX - 0.08, HY - 0.08, F2, sx * DX + 0.08, HY + 0.08, zr(DX) - 0.2, 'teak', DARK, True)
        xa, xb = sorted((sx * (DX + 0.12), sx * (HX - 0.2)))            # alpine planters in the low eaves of the deck
        k.box(xa, DY + 0.3, F2, xb, HY - 0.2, F2 + 0.42, 'teak', DARK, True)
        for i in range(3):
            k.plant('alpenrose', (xa + xb) / 2, DY + 0.75 + 0.85 * i, F2 + 0.42, s=0.55)
    flower_box(k, (-DX + 0.1, DYE), (DX - 0.1, DYE), F2 + 0.62, 1)
    # open timber trusses of the lake gable and both flying verges, purlin ends
    for ty, full in ((HY, True), (HY + OV - 0.14, False), (-HY - OV + 0.14, False), (-2.6, True), (0.2, True)):
        xe = HX + (0.0 if full else 0.6)
        vprism(k, 'x', ty, [(-xe, zr(xe) - 0.26), (0.0, ZR - 0.26), (0.0, ZR - 0.03), (-xe, zr(xe) - 0.03)], 0.14, 'teak', DARK)
        vprism(k, 'x', ty, [(0.0, ZR - 0.26), (xe, zr(xe) - 0.26), (xe, zr(xe) - 0.03), (0.0, ZR - 0.03)], 0.14, 'teak', DARK)
        k.box(-2.05, ty - 0.06, F2 + 2.36, 2.05, ty + 0.06, F2 + 2.54, 'teak', DARK)
        k.box(-0.08, ty - 0.06, F2 + 2.54, 0.08, ty + 0.06, ZR - 0.2, 'teak', DARK)
    for px in (-4.4, -2.2, 0.0, 2.2, 4.4):
        zt = zr(px) - 0.04
        k.box(px - 0.08, -HY - OV + 0.05, zt - 0.2, px + 0.08, -HY, zt, 'teak', DARK)
        k.box(px - 0.08, DY, zt - 0.2, px + 0.08, HY + OV - 0.05, zt, 'teak', DARK)
    k.gable_roof(-HX, -HY, HX, HY, ZE, ZR, ridge_axis='y', overhang=OV, thick=0.18, col=SLATE, fascia=DARK)
    for sx in (-1, 1):                                                  # pale pine lining under the rafters (loft and sky deck)
        lin = [(-HX + 0.12, zr(HX - 0.12) - 0.035), (0.0, ZR - 0.035), (0.0, ZR - 0.005), (-HX + 0.12, zr(HX - 0.12) - 0.005)] if sx < 0 else \
            [(0.0, ZR - 0.035), (HX - 0.12, zr(HX - 0.12) - 0.035), (HX - 0.12, zr(HX - 0.12) - 0.005), (0.0, ZR - 0.005)]
        vprism(k, 'x', 0.0, lin, 2 * HY - 0.02, 'teak', '#d6b98c')
    for sx in (-1, 1):                                                  # snow-guard rails
        for fr in (0.25, 0.6):
            xg = sx * (HX * (1 - fr) + 0.6)
            k.box(xg - 0.03, -HY - 0.6, zr(xg) + 0.18, xg + 0.03, HY + 0.6, zr(xg) + 0.26, 'bronze', '#2f3238')
    # central stone chimney: hearth of the great room, stack through the ridge
    k.box(-0.75, 0.99, PL, 0.75, 1.62, F1 - SLAB, 'dryStone', STONE, True)
    k.box(-0.55, 0.99, F1 - SLAB, 0.55, 1.55, ZR + 1.15, 'dryStone', STONE, True)
    k.box(-0.66, 0.88, ZR + 1.15, 0.66, 1.66, ZR + 1.27, 'limestone', QUOIN)
    k.box(-0.42, 1.06, ZR + 1.27, 0.42, 1.48, ZR + 1.50, 'dryStone', '#a9a294')
    k.box(-0.52, 0.98, ZR + 1.50, 0.52, 1.56, ZR + 1.56, 'roofSlate', SLATE)
    k.box(-0.5, 1.62, PL, 0.5, 1.66, PL + 0.95, 'bronze', '#1e1f22')                     # firebox
    k.box(-0.4, 1.66, PL + 0.1, 0.4, 1.672, PL + 0.6, 'lampGlow', '#ffab52')
    k.box(-0.95, 1.62, PL, 0.95, 2.0, PL + 0.12, 'limestone', QUOIN, True)
    k.box(-0.85, 1.6, PL + 1.3, 0.85, 1.74, PL + 1.42, 'teak', DARK)

    # ---- partitions and stair -------------------------------------------------------------------------------------
    P = dict(col='#e6dbc6', t=WALL_INT, exterior=False, frame='#7a5230')
    DR = {'kind': 'door', 'w': 0.95}
    k.wall((-2.4, -HY), (-2.4, -0.6), PL, F1 - SLAB, [{**DR, 'at': 1.3, 'swing': -1}], **P)
    k.wall((2.4, -HY), (2.4, -0.6), PL, F1 - SLAB, [{'kind': 'arch', 'style': 'segmental', 'at': 1.5, 'w': 1.4, 'head': 2.4}], **P)
    k.wall((-HX, -0.6), (-2.4, -0.6), PL, F1 - SLAB, [], **P)
    k.wall((2.4, -0.6), (HX, -0.6), PL, F1 - SLAB, [{'kind': 'open', 'at': 2.05, 'w': 2.6, 'head': 2.5}], **P)
    for sx in (-1, 1):
        k.wall((sx * 2.4, -HY), (sx * 2.4, 0.92), F1, F2 - SLAB, [{**DR, 'at': 1.2, 'swing': sx}, {**DR, 'at': 4.6, 'w': 0.9, 'swing': sx}], **P)
        k.wall((sx * HX, -1.9), (sx * 2.4, -1.9), F1, F2 - SLAB, [], **P)
        k.wall((sx * HX, 0.92), (sx * 1.24, 0.92), F1, F2 - SLAB, [{**DR, 'at': HX - 1.8, 'w': 0.9, 'swing': 1}], **P)
    k.wall((0.0, 1.55), (0.0, HY), F1, F2 - SLAB, [], **P)
    stair_core(k, SX, SY, 0.0, walls={'w': F2 + 1.0, 'n': F2 + 1.0, 'e': F2 + 1.0}, open_ground=True,
               tread='#c9a878', nosing='#6e4a2c', wall_col='#f5efe2', rail='#6e4a2c')

    # ---- interiors (streamed) -------------------------------------------------------------------------------------
    z = PL
    k.floor_finish(-HX + 0.12, -HY + 0.12, HX - 0.12, HY - 0.12, z, 'teak', '#a67c4c')
    k.floor_finish(2.46, -HY + 0.12, HX - 0.12, -0.66, z + 0.002, 'limestone', '#e6dfd0')
    k.rug(-0.9, -5.0, 0.9, -3.3, z + 0.008, '#a8553f')
    k.console(-2.34, -3.0, z, -math.pi / 2, w=1.2, art='#55704e')
    k.sofa(-3.7, 1.25, z, 0.0, w=2.6, fabric='#e2d8c4', cushion='#b4553f')
    k.sofa(-6.3, 3.3, z, -math.pi / 2, w=2.3, fabric='#e2d8c4', cushion='#55704e')
    k.armchair(-1.6, 3.4, z, math.pi / 2, fabric='#b08a5a')
    k.rug(-5.2, 2.4, -2.2, 4.6, z + 0.008, '#8c4a3c')
    k.table(-3.8, 3.4, z, 1.2, 0.7, 0.40)
    k.shelf(-6.3, -0.54, z, 2.6, 'x', 1, h=1.9)
    k.dining(4.2, 3.3, z, seats=8, along='x', top='#8a6238')
    k.kitchen(HX - 0.12, -5.3, z, 4.4, 'y', flip=1, front='#5f7a63', island=True)
    k.bed(-4.6, -0.84, z, math.pi, w=1.6, accent='#55704e')
    k.wardrobe(-HX + 0.12, -5.3, z, 1.4, 'y', -1)
    k.desk(-4.2, -4.95, z, math.pi, w=1.3)
    with k.layer('int'):
        k.lamp(0.0, -4.2, F1 - SLAB, 'pendant')
        k.lamp(-3.8, 3.4, F1 - SLAB, 'pendant')
        k.lamp(4.2, 3.3, F1 - SLAB, 'pendant')
        k.lamp(-4.4, -3.0, F1 - SLAB, 'pendant')
    z = F1
    floor_plate(k, (-HX + 0.12, -HY + 0.12, HX - 0.12, HY - 0.12), [well], z, 'teak', '#a67c4c')
    k.planter(-1.95, -5.05, z, 'bougainvillea_pot', 0.7)          # hall corner: the bedroom doors stay clear
    k.shelf(0.95, -HY + 0.12, z, 1.3, 'x', 1, h=1.9)
    k.rug(-1.0, -5.0, 1.0, -3.4, z + 0.008, '#55704e')
    for sx in (-1, 1):
        k.bed(sx * 0.22, 3.2, z, -sx * math.pi / 2, w=1.8, accent='#b4553f' if sx < 0 else '#3f5d73')
        k.wardrobe(sx * (HX - 0.12), 1.1, z, 2.4, 'y', sx)
        k.rug(min(sx * 2.6, sx * 5.4), 4.2, max(sx * 2.6, sx * 5.4), 5.3, z + 0.008, '#c9b79a')
        k.bed(sx * 4.6, -2.1, z, math.pi, w=1.4, accent='#c9a24f' if sx < 0 else '#8b9d7a')
        k.wardrobe(min(sx * 6.3, sx * 5.1), -HY + 0.12, z, 1.2, 'x', 1)
        k.floor_finish(min(sx * 6.38, sx * 2.46), -1.84, max(sx * 6.38, sx * 2.46), 0.86, z + 0.002, 'limestone', '#f1ede4')
    k.bath(-6.3, -1.82, z, 2.6, 2.5, 0.0)
    k.bath(6.3, 0.84, z, 2.6, 2.5, math.pi)
    with k.layer('int'):
        k.lamp(0.0, -4.3, F2 - SLAB, 'pendant')
        k.lamp(-3.3, 3.2, F2 - SLAB, 'pendant')
        k.lamp(3.3, 3.2, F2 - SLAB, 'pendant')
    z = F2                                                              # loft lounge under the rafters
    for sx in (-1, 1):                                                  # pine knee walls where the headroom runs out
        xa, xb = sorted((sx * 4.25, sx * 4.31))
        k.box(xa, -HY + 0.115, F2, xb, DY - 0.08, zr(4.31) - 0.04, 'teak', '#d6b98c', True, where='ext')
    k.rug(-3.3, -5.0, -1.4, -3.3, z + 0.008, '#8c4a3c')
    k.sofa(-4.2, -1.0, z, -math.pi / 2, w=2.2, fabric='#e2d8c4', cushion='#b4553f')
    k.table(-2.85, -1.0, z, 0.6, 1.0, 0.38)
    k.sofa(2.4, -5.3, z, 0.0, w=2.0, fabric='#e2d8c4', cushion='#55704e')
    k.shelf(3.9, -3.2, z, 3.2, 'y', -1, h=0.9)
    k.armchair(2.6, 1.5, z, math.pi * 0.9, fabric='#b08a5a')
    with k.layer('int'):
        k.lamp(0.0, -4.4, ZR - 0.9, 'pendant')
        k.lamp(0.0, 2.0, ZR - 0.9, 'pendant')
    outdoor_lounge(k, 0.0, DY + 0.5, F2, 0.0, fabric='#efe6d2')
    k.lamp(0.0, 4.6, ZR - 0.3, 'lantern')

    # ---- lake terrace and open garden -------------------------------------------------------------------------------
    outdoor_lounge(k, -4.4, HY + 0.55, PL, 0.0, fabric='#efe6d2')
    k.box(3.2, HY + 0.9, PL + 0.70, 5.4, HY + 1.8, PL + 0.75, 'teak', '#7a5632', True)
    for lx in (3.35, 5.25):
        k.box(lx - 0.05, HY + 1.0, PL, lx + 0.05, HY + 1.7, PL + 0.70, 'teak', DARK)
    garden_bench(k, 4.3, HY + 0.32, PL, 0.0, w=1.9, cushion=None)
    garden_bench(k, 4.3, HY + 2.38, PL, math.pi, w=1.9, cushion=None)
    garden_bench(k, -4.6, -HY - 0.62, PL, math.pi, w=1.6)
    GX, GY = 9.0, 10.0                                                  # plot 18 x 20
    k.box(-1.2, -GY, 0.0, 1.2, TY0 - 0.64, 0.035, 'paver', '#cfc6b3', True)              # street path
    k.box(-1.0, TY1 + 0.64, 0.0, 1.0, GY - 0.3, 0.035, 'paver', '#cfc6b3', True)         # path to the lake edge
    for xa, xb in ((-GX, -1.5), (1.5, GX)):                             # low lawn edging, open at the paths
        k.box(xa, -GY, 0.0, xb, -GY + 0.16, 0.14, 'dryStone', '#a9a294')
        k.box(xa, GY - 0.16, 0.0, xb, GY, 0.14, 'dryStone', '#a9a294')
    for sx in (-1, 1):
        xa, xb = sorted((sx * GX, sx * (GX - 0.16)))
        k.box(xa, -GY, 0.0, xb, GY, 0.14, 'dryStone', '#a9a294')
        k.box(min(sx * 1.5, sx * 8.6), -GY + 0.3, 0.0, max(sx * 1.5, sx * 8.6), -GY + 1.2, 0.1, 'dryStone', '#8f8778')   # raised flower beds
        k.box(min(sx * 1.56, sx * 8.54), -GY + 0.36, 0.1, max(sx * 1.56, sx * 8.54), -GY + 1.14, 0.13, 'plinth', '#5b4a3a')
        for i, kind in enumerate(('geranium', 'alpenrose', 'lavender', 'alpenrose')):
            k.plant(kind, sx * (2.4 + 1.75 * i), -GY + 0.75, 0.13, s=0.8)
        k.plant('hydrangea', sx * 8.2, -6.0, 0.0, s=0.8)
        k.plant('alpenrose', sx * 8.2, 2.0, 0.0, s=0.8)
        k.plant('lavender', sx * 3.4, 9.2, 0.0, s=0.8)
        k.lamp(sx * 1.55, -8.6, 0.0, 'bollard')
        k.lamp(sx * 1.55, TY0 - 0.9, 0.0, 'bollard')
        k.lamp(sx * (TX1 - 0.3), TY1 - 0.3, PL, 'bollard')
        k.lamp(sx * 1.35, 9.3, 0.0, 'bollard')
        k.lamp(sx * 8.4, -8.4, 0.0, 'bollard')
    for gx, gy2, kind, s in ((-8.9, -9.3, 'birch', 1.0), (8.9, -9.2, 'maple', 0.9), (-9.3, 9.8, 'fir', 1.0), (9.3, 9.8, 'fir', 0.9), (-9.8, -2.0, 'fir', 0.8)):
        k.plant(kind, gx, gy2, 0.0, s=s)
    k.box(HX + 0.14, -4.6, PL, HX + 0.62, -1.6, PL + 1.5, 'teak', '#8a623a', True)        # log store under the east balcony
    k.box(HX + 0.1, -4.7, PL + 1.5, HX + 0.72, -1.5, PL + 1.56, 'teak', DARK)
    for i in range(6):
        for j in range(3):
            yy, zz = -4.42 + 0.5 * i + (0.12 if j % 2 else 0.0), PL + 0.22 + 0.44 * j
            k.box(HX + 0.62, yy, zz, HX + 0.632, yy + 0.3, zz + 0.3, 'teak', '#d2b083')
    walk = [
        {'floor': 0, 'roomId': 'diele', 'label': 'Ground · Entrance Hall', 'pos': [0.0, -4.4, PL], 'yawDeg': 0.0},
        {'floor': 1, 'roomId': 'upper-hall', 'label': 'Upper · Balcony Hall', 'pos': [0.0, -4.4, F1], 'yawDeg': 180.0},
        {'floor': 2, 'roomId': 'sky-deck', 'label': 'Loft · Lake Sky Deck', 'pos': [0.0, 5.9, F2], 'yawDeg': 0.0},
    ]
    return pack_design(
        'alpenrose-lakehouse', 'Alpenrose Lakehouse', 'Swiss Alpine Lakehouse · G+1+loft · stone plinth, geranium balconies & deep-eaved slate gable',
        k, (-HX + 0.14, -HY + 0.14, HX - 0.14, HY - 0.14), 0.0, (-0.75, 0.75), walk, None,
        extra={'dna': ['bungalow-part-2', 'villa-aurelia'], 'bedrooms': 5, 'lakeTerrace': 'sky-deck', 'openPlot': True},
    )


DESIGNS: dict[str, Callable[[], tuple[dict[str, Any], dict[str, Any] | None]]] = {
    'kamal-niwas': build_kamal_niwas,
    'villa-serenissima': build_villa_serenissima,
    'akasha-pavilion': build_akasha_pavilion,
    'alpenrose-lakehouse': build_alpenrose_lakehouse,
}


def build_dream_bungalow_pack() -> tuple[dict[str, Any], dict[str, dict[str, Any]]]:
    """Returns ({slug: showcase entry}, {slug: interior payload}) for every new Dream Lake City design."""
    villas: dict[str, Any] = {}
    interiors: dict[str, dict[str, Any]] = {}
    for slug, fn in DESIGNS.items():
        entry, interior = fn()
        villas[slug] = entry
        if interior:
            interiors[slug] = interior
    return villas, interiors


if __name__ == '__main__':
    import json
    import sys
    from pathlib import Path
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    villas, interiors = build_dream_bungalow_pack()
    for slug, v in villas.items():
        b = v.get('boundary') or {}
        print(f"{slug:22s} house={v['footprint'][0]:5.2f}x{v['footprint'][1]:5.2f} h={v['height']:5.2f} "
              f"ext={v['tris']:6,d}t ({v['gzBytes'] / 1024:5.1f}KB) int={v['interiorStats']['tris']:6,d}t "
              f"({v['interiorStats']['gzBytes'] / 1024:5.1f}KB) coll={v['collider']['icount'] // 3:5,d}t bnd={b.get('tris', 0):5,d}t")
        if out:
            out.mkdir(parents=True, exist_ok=True)
            (out / f'{slug}.entry.json').write_text(json.dumps(v))
            if slug in interiors:
                (out / f'{slug}.interior.json').write_text(json.dumps(interiors[slug]))
