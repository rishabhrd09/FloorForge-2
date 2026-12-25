"""Villa Tirumala Part 3: lift-and-stair core, atrium structure and the skylit olive court.

Everything vertical is set out from one place so the parts meet exactly:

- 18 risers of 175 mm per storey in three flights of 3, 8 and 4 goings (257 to 267 mm), two quarter
  landings, solid concrete flights with a true sloping soffit and oak treads with a 22 mm nosing;
- glass guards with a timber handrail, only along the open well. There is no guard, newel or rail
  beside any wall. Where the second-floor stair walls begin, the flight is closed by the wall itself;
- two slim columns at the inner corners of the well, tied by edge beams under the second-floor walls.
"""
from __future__ import annotations

import math

import numpy as np
import trimesh
from shapely.geometry import LineString, Polygon, box
from shapely import constrained_delaunay_triangles, get_parts

from .bp2_verandah_style import _lathe
from .scene_kit import Kit as SceneKit
from .tirumala_7 import box_m, local_m
from .tirumala_12_shared import BRASS
from .villa_tirumala_part3_plan import (
    STAIR_END_GOING_FT,
    STAIR_INNER_FT,
    STAIR_LONG_GOING_FT,
    STAIR_START_Y_FT,
    STAIR_TREADS,
    STAIR_WELL_FT,
)

FT_M = 0.3048
RISERS = 18
SLAB = 0.18
TREAD_T = 0.032
NOSING = 0.022
CURB_W = 0.055          # closed string that carries the glass
RAIL_H = 0.90           # handrail above the line of nosings
WALL_HALF = 0.060
COLUMN = 0.20
EDGE_BEAM = 0.22        # below the second-floor level

PLASTER = 't12-whitewash'
GLASS = 't9-clear-glass'
LED = 'cove_led_warm'
WOOD = 'vt3-wood'
WOOD_DEEP = 'vt3-wood-deep'
TREAD = 'vt3-stair-oak'
STONE = 'vt3-stone-cream'


def section_mesh(points) -> trimesh.Trimesh:
    """Extrude a closed (run, height) section one unit along +Y; run is +X and height is +Z."""
    poly = Polygon(points).buffer(0)
    verts: list = []
    faces: list = []

    def tri(a, b, c):
        k = len(verts)
        verts.extend((a, b, c))
        faces.append((k, k + 1, k + 2))

    for part in get_parts(poly):
        for t in get_parts(constrained_delaunay_triangles(part)):
            a, b, c = list(t.exterior.coords)[:3]
            if (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0:
                b, c = c, b
            tri((a[0], 0, a[1]), (b[0], 0, b[1]), (c[0], 0, c[1]))
            tri((c[0], 1, c[1]), (b[0], 1, b[1]), (a[0], 1, a[1]))
        ring = list(part.exterior.coords)
        if not part.exterior.is_ccw:
            ring = ring[::-1]
        for a, b in zip(ring, ring[1:]):
            tri((b[0], 0, b[1]), (a[0], 0, a[1]), (a[0], 1, a[1]))
            tri((b[0], 0, b[1]), (a[0], 1, a[1]), (b[0], 1, b[1]))
    mesh = trimesh.Trimesh(np.array(verts), np.array(faces), process=True)
    mesh.fix_normals()
    return mesh


class _Run:
    """One flight in its own (along, across) frame. ``across`` runs from the open well to the wall."""

    def __init__(self, k, origin, along, across, floor, owner):
        self.k, self.o, self.a, self.c, self.floor, self.owner = k, np.array(origin), np.array(along), np.array(across), floor, owner

    def box(self, s0, s1, c0, c1, z0, z1, mat, role, name=None):
        p, q = self.o + self.a * s0 + self.c * c0, self.o + self.a * s1 + self.c * c1
        lo, hi = np.minimum(p, q), np.maximum(p, q)
        return self.k.rect((lo[0], lo[1], z0, hi[0], hi[1], z1), mat, self.floor, role, name and f'{self.owner}/{name}', self.owner)

    def section(self, points, c0, c1, mat, role, name=None):
        """Section in (along, height), spread from c0 to c1 across the flight."""
        mesh = section_mesh(points)
        v = mesh.vertices
        across = c0 + v[:, 1] * (c1 - c0)
        xy = self.o + np.outer(v[:, 0], self.a) + np.outer(across, self.c)
        mesh = trimesh.Trimesh(np.column_stack([xy, v[:, 2]]), mesh.faces, process=True)
        mesh.fix_normals()
        return self.k.node(self.k.asset(mesh), mat, floor=self.floor, role=role, name=name and f'{self.owner}/{name}', owner=self.owner)


def _flight(run: _Run, tag: str, n: int, going: float, zb: float, riser: float, width: float, *, solid_to=None):
    """Concrete flight, oak treads, lit nosings and the plaster string on the wall side."""
    length = n * going
    pitch = riser / going
    drop = SLAB
    embed = 0.030
    # Stepped top, then down the far riser and back along the soffit. The soffit runs on below the upper
    # landing until it meets that slab's own underside, as the reinforcement does.
    pts = [(0.0, zb)]
    for i in range(n):
        z = zb + (i + 1) * riser - TREAD_T
        pts += [(i * going, z), ((i + 1) * going, z)]
    top = zb + (n + 1) * riser
    if solid_to is None:
        pts += [(length, top - 0.05), (length + 0.002, top - 0.05), (length + 0.002, top - drop + 0.02),
                (length + going, top - drop + 0.02), (length + going, top - drop), (length, zb + n * riser - drop), (0.0, zb - drop)]
    else:
        pts += [(length, top - 0.05), (length + 0.002, top - 0.05), (length + 0.002, solid_to), (0.0, solid_to)]
    run.section(pts, 0.0, width + embed, PLASTER, 'stair', f'{tag}-body')
    for i in range(n):
        z = zb + (i + 1) * riser
        run.box(i * going - NOSING, (i + 1) * going, 0.0, width + 0.008, z - TREAD_T, z, TREAD, 'stair', f'{tag}-tread-{i + 1}')
        run.box(i * going - 0.010, i * going - 0.002, 0.10, width - 0.10, z - TREAD_T - 0.007, z - TREAD_T + 0.001, LED, 'cove', f'{tag}-led-{i + 1}')
    # Raked wall string: 90 mm above the nosing line, planted 14 mm proud of the plaster.
    line = lambda s: zb + riser + s * pitch
    run.section([(0.0, zb + 0.002), (0.0, line(0) + 0.09), (length, line(length) + 0.09), (length, line(length) - riser)],
                width - 0.014, width + 0.004, PLASTER, 'detail', f'{tag}-wall-string')
    return line


def _guard(run: _Run, tag: str, line, s0: float, s1: float, zb_soffit, *, newel_start=None, newel_end=None):
    """Closed string, frameless glass and handrail standing in the well, clear of the flight."""
    c0, c1 = -CURB_W, 0.0
    mid = 0.5 * (c0 + c1)
    below = zb_soffit
    run.section([(s0, below(s0)), (s0, line(s0) + 0.045), (s1, line(s1) + 0.045), (s1, below(s1))], c0, c1, PLASTER, 'stair', f'{tag}-string')
    g0, g1 = s0 + 0.012, s1 - 0.012
    run.section([(g0, line(g0) + 0.030), (g0, line(g0) + RAIL_H - 0.038), (g1, line(g1) + RAIL_H - 0.038), (g1, line(g1) + 0.030)],
                mid - 0.006, mid + 0.006, GLASS, 'railing', f'{tag}-glass')
    run.section([(s0, line(s0) + RAIL_H - 0.045), (s0, line(s0) + RAIL_H), (s1, line(s1) + RAIL_H), (s1, line(s1) + RAIL_H - 0.045)],
                mid - 0.029, mid + 0.029, WOOD, 'railing', f'{tag}-handrail')
    for s, zf, zt, name in ((newel_start or (None, 0, 0)) + ('newel-start',), (newel_end or (None, 0, 0)) + ('newel-end',)):
        if s is None:
            continue
        run.box(s - 0.034, s + 0.034, mid - 0.034, mid + 0.034, zf, zt - 0.030, WOOD, 'railing', f'{tag}-{name}')
        run.box(s - 0.041, s + 0.041, mid - 0.041, mid + 0.041, zt - 0.030, zt, WOOD_DEEP, 'railing', f'{tag}-{name}-cap')


def build_vt_p3_stair(k: SceneKit, H: float) -> None:
    west, east, south = STAIR_INNER_FT
    x0, y0, x1, y1 = STAIR_WELL_FT
    n1, n2, n3 = STAIR_TREADS
    riser = H / RISERS
    g_end, g_long = STAIR_END_GOING_FT * FT_M, STAIR_LONG_GOING_FT * FT_M
    w_side = (west - x0) * FT_M - WALL_HALF      # clear between plaster and the open edge
    w_long = (y1 - south) * FT_M - WALL_HALF
    north, up_west = np.array([1.0, 0.0]), np.array([0.0, 1.0])
    # Pitch of the soffit below the line of nosings.
    for f in (0, 1):
        z0 = f * H
        own = f'stair-{f}'
        ground = f == 0
        f1 = _Run(k, local_m(east, STAIR_START_Y_FT), -north, -up_west, f, own)
        f2 = _Run(k, local_m(east, south), up_west, -north, f, own)
        f3 = _Run(k, local_m(west, south), north, up_west, f, own)
        z_se, z_sw = z0 + (n1 + 1) * riser, z0 + (n1 + n2 + 2) * riser

        l1 = _flight(f1, 'f1', n1, g_end, z0, riser, w_side, solid_to=z0 if ground else None)
        l2 = _flight(f2, 'f2', n2, g_long, z_se, riser, w_long)
        l3 = _flight(f3, 'f3', n3, g_end, z_sw, riser, w_side)

        # Quarter landings: concrete slab with an oak board finish running with the next flight.
        for name, (a, b, c, d), z in (('se-landing', (east, south, x1, y1), z_se), ('sw-landing', (x0, south, west, y1), z_sw)):
            lx0, ly0, lx1, ly1 = box_m(a, b, c, d)
            e = 0.030 - WALL_HALF
            se = name.startswith('se')
            bx = (lx0 - e, (ly0 - e) if se else ly0, lx1, ly1 if se else ly1 + e)
            solid = ground and se
            k.rect((bx[0], bx[1], z0 if solid else z - SLAB, bx[2], bx[3], z - TREAD_T), PLASTER, f, 'stair', f'{own}/{name}-body', own)
            t = 0.008 - WALL_HALF
            nose_n = NOSING if se else 0.0      # nosing over the riser that arrives here
            nose_e = NOSING if not se else 0.0
            k.rect((lx0 - t, (ly0 - t) if se else ly0 - nose_e, z - TREAD_T, lx1 + nose_n, ly1 if se else ly1 + t, z), TREAD, f, 'stair', f'{own}/{name}-tread', own)
            # Skirting on the two wall sides of the landing.
            k.rect((lx0 + WALL_HALF - 0.004, (ly0 + WALL_HALF) if se else ly0, z, lx0 + WALL_HALF + 0.014, ly1 if se else ly1 - WALL_HALF, z + 0.10), PLASTER, f, 'detail', f'{own}/{name}-skirting-s', own)
            ys = ly0 + WALL_HALF if se else ly1 - WALL_HALF
            k.rect((lx0 + WALL_HALF, ys - (0.004 if se else 0.014), z, lx1, ys + (0.014 if se else 0.004), z + 0.10), PLASTER, f, 'detail', f'{own}/{name}-skirting-w', own)

        # Trimmer beam that receives the top flight, and its last riser.
        z_top = z0 + H
        bx0, by0, bx1, by1 = box_m(x0, y0 - 0.49, west, y0)
        k.rect((bx0 - 0.006, by0 + 0.002, z_top - SLAB - riser, bx1, by1 - 0.02, z_top - SLAB + 0.004), PLASTER, f, 'stair', f'{own}/trimmer-beam', own)
        k.rect((bx0 - 0.007, by0 + 0.002, z_top - SLAB - 0.01, bx0 + 0.06, by1 - 0.02, z_top - 0.034), PLASTER, f, 'stair', f'{own}/top-riser', own)
        k.rect((bx0 - NOSING, by0 + 0.002, z_top - 0.034, bx0 + 0.075, by1 - 0.02, z_top + 0.0125), TREAD, f, 'stair', f'{own}/top-nosing', own)

        # Guards on the open well only.
        soffit = lambda ln: (lambda s: ln(s) - riser - SLAB)
        inner1 = (south - STAIR_START_Y_FT) * FT_M - COLUMN
        low1 = (lambda s: z0) if ground else soffit(l1)
        _guard(f1, 'f1-guard', l1, 0.0, inner1, low1, newel_start=(0.0, z0, z0 + 1.105))
        run2 = (east - west) * FT_M - COLUMN
        _guard(f2, 'f2-guard', l2, COLUMN, run2, lambda s: max(z0, soffit(l2)(s)) if ground else soffit(l2)(s))
        run3 = (south - y0) * FT_M
        if ground:
            _guard(f3, 'f3-guard', l3, COLUMN, run3, soffit(l3), newel_end=(run3, H - 0.30, H + 1.105))
        else:
            # The second-floor wall comes down to the flight, so the stair is closed by plaster, not a railing.
            pts = [(COLUMN - 0.002, soffit(l3)(COLUMN)), (COLUMN - 0.002, z_top), (run3, z_top), (run3, soffit(l3)(run3))]
            f3.section(pts, -2 * WALL_HALF, -0.001, PLASTER, 'wall', 'f3-stair-wall')
            # Second-floor walls stand 15 mm behind the flight; a plaster lining keeps one flush face.
            back, skin = WALL_HALF / FT_M, 0.001 / FT_M
            turn = [(west + skin, y0), (west + skin, south - skin), (east - back + skin, south - skin), (east - back + skin, south - 0.25 + back - skin),
                    (west + 0.25 - back + skin, south - 0.25 + back - skin), (west + 0.25 - back + skin, y0)]
            k.poly_mesh(Polygon([local_m(*p) for p in turn]), z_top - 0.002, z_top + H - 0.008, PLASTER, 2, 'wall', 'stair-core/f2-lining', 'stair-core')

    # The hall paving runs on under the top flight to the back wall.
    face = WALL_HALF / FT_M
    k.poly_mesh(box(*box_m(x0 + face, y0, x1 - face, y1 - face)), 0.002, 0.009, 'ivory-vitrified', 0, 'finish', 'stair/floor', 'stair')

    # Columns at the inner corners, ground to roof, and edge beams that carry the second-floor stair walls.
    for name, cx, cy in (('west', west, south), ('east', east, south)):
        px, py = local_m(cx, cy)
        a = (px, py - COLUMN, px + COLUMN, py) if name == 'west' else (px, py, px + COLUMN, py + COLUMN)
        for f in (0, 1):
            z_a, z_b = f * H, (H if f == 0 else 2 * H - 0.001)
            k.rect((a[0], a[1], z_a, a[2], a[3], z_b), PLASTER, f, 'stair', f'stair-core/column-{name}-f{f}', 'stair-core')
        k.rect((a[0] - 0.006, a[1] - 0.006, 0.012, a[2] + 0.006, a[3] + 0.006, 0.10), PLASTER, 0, 'detail', f'stair-core/column-{name}-base', 'stair-core')
    bx, by = local_m(west, south)
    ex = local_m(east, south)[1]
    k.rect((bx + 0.001, ex + COLUMN, 2 * H - EDGE_BEAM, bx + 2 * WALL_HALF, by - COLUMN, 2 * H), PLASTER, 1, 'stair', 'stair-core/edge-beam-south', 'stair-core')
    _wall_bands(k, H)
    _under_stair(k, H)
    _olive_court(k, H)
    _terrace_olives(k, H)


def _wall_bands(k: SceneKit, H: float) -> None:
    """Carry the wall plaster across the slab edge wherever a well or shaft leaves it in view."""
    x0, y0, x1, y1 = STAIR_WELL_FT
    walls = [((x0, y0), (x0, y1)), ((x1, y0), (x1, y1)), ((x0, y1), (x1, y1))]
    for i, (p, q) in enumerate(walls):
        poly = LineString([local_m(*p), local_m(*q)]).buffer(WALL_HALF, cap_style=3, join_style=2)
        for f in (0, 1):
            k.poly_mesh(poly, (f + 1) * H - 0.152, (f + 1) * H + 0.002, PLASTER, f, 'wall', f'stair-core/slab-band-{f}-{i}', 'stair-core')


def _under_stair(k: SceneKit, H: float) -> None:
    """Panelled store below the long ground flight, closing the dark wedge under the steps."""
    west, east, south = STAIR_INNER_FT
    riser = H / RISERS
    n1, n2, _ = STAIR_TREADS
    g = STAIR_LONG_GOING_FT * FT_M
    z_se = (n1 + 1) * riser
    X, Y_e = local_m(east, south)
    run = _Run(k, (X, Y_e), np.array([0.0, 1.0]), np.array([-1.0, 0.0]), 0, 'stair-store')
    soffit = lambda s: z_se + (s / g) * riser - SLAB
    s1 = (east - west) * FT_M - COLUMN
    run.section([(COLUMN, 0.010), (COLUMN, max(0.05, soffit(COLUMN) + 0.03)), (s1, soffit(s1) + 0.03), (s1, 0.010)], 0.012, 0.040, WOOD_DEEP, 'furniture', 'carcass')
    doors = np.linspace(COLUMN + 0.004, s1 - 0.004, 5)
    for i, (a, b) in enumerate(zip(doors, doors[1:])):
        a, b = a + 0.003, b - 0.003
        run.section([(a, 0.09), (a, soffit(a) - 0.012), (b, soffit(b) - 0.012), (b, 0.09)], -0.008, 0.013, WOOD, 'furniture', f'door-{i}')
        if soffit(a) > 0.55:
            zk = min(1.02, soffit(a) - 0.16)
            run.box(a + 0.030, a + 0.042, -0.030, -0.018, zk - 0.11, zk + 0.05, BRASS, 'detail', f'pull-{i}')
            for z in (zk - 0.09, zk + 0.03):
                run.box(a + 0.032, a + 0.040, -0.019, -0.007, z - 0.004, z + 0.004, BRASS, 'detail')
    # Closing panel at the tall end, between the store and the hall.
    run.section([(s1, 0.010), (s1, soffit(s1) + 0.02), (s1 + 0.02, soffit(s1) + 0.02), (s1 + 0.02, 0.010)], 0.012, (40.0 - south) * FT_M - WALL_HALF, WOOD, 'furniture', 'end-panel')


POT = [(0, 0), (0.17, 0), (0.225, 0.10), (0.262, 0.28), (0.268, 0.42), (0.248, 0.54), (0.262, 0.575), (0.262, 0.60),
       (0.228, 0.60), (0.222, 0.55), (0, 0.55)]


def _terrace_olives(k: SceneKit, H: float) -> None:
    """One small potted olive at the north-east corner of each open terrace, seen from the street above the glass."""
    for floor, x, y, turn in ((1, 44.9, 1.95, 2.1), (2, 41.9, 3.95, 4.3)):
        own = f"{('u_large', 's_open')[floor - 1]}_terrace/olive"
        X, Y = local_m(x, y)
        z = floor * H + 0.028
        r = 0.78
        _lathe(k, (X, Y, z), [(a * r, b * r) for a, b in POT], 'vt3-pot-glaze', floor, 'decor', 32, own)
        k.node(k.cyl, 'soil', (X, Y, z + 0.561 * r), (0.222 * r, 0.222 * r, 0.02), floor=floor, role='decor', owner=own)
        k.obstacle(box(X - 0.2, Y - 0.2, X + 0.2, Y + 0.2), floor, own)
        _olive_tree(k, (X, Y, z + 0.565 * r), own, 0.62, turn, floor)


def _olive_court(k: SceneKit, H: float) -> None:
    """A potted olive on a pebble bed in the open well, standing in the light of the roof glazing."""
    west, east, south = STAIR_INNER_FT
    own = 'dining_hall/olive-court'
    cx, cy = 0.5 * (west + east) + 0.15, south - 1.62
    X, Y = local_m(cx, cy)
    bed = box(*box_m(west + 1.05, south - 2.75, east - 1.05, south - 0.42))
    k.poly_mesh(bed.buffer(0.045, join_style=2).difference(bed), 0.004, 0.075, STONE, 0, 'furniture', f'{own}/kerb', own)
    k.poly_mesh(bed, 0.004, 0.046, 'vt3-pebbles', 0, 'furniture', f'{own}/pebbles', own)
    k.obstacle(bed.buffer(0.05, join_style=2), 0, own)
    _lathe(k, (X, Y, 0.044), POT, 'vt3-pot-glaze', 0, 'furniture', 40, own)
    k.node(k.cyl, 'soil', (X, Y, 0.605), (0.222, 0.222, 0.02), floor=0, role='decor', owner=own)
    _olive_tree(k, (X, Y, 0.61), own)
    k.light((X + 0.3, Y, 2.6), 6.0, '#ffedd2', 'downlight')


def _tube(points, radii, sections=8) -> trimesh.Trimesh:
    points = np.asarray(points, float)
    verts, faces = [], []
    ref = np.array([0.31, 0.87, 0.21])
    for i, (p, r) in enumerate(zip(points, radii)):
        d = points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]
        d /= np.linalg.norm(d)
        u = np.cross(d, ref); u /= np.linalg.norm(u)
        v = np.cross(d, u)
        for j in range(sections):
            a = 2 * math.pi * j / sections
            verts.append(p + r * (math.cos(a) * u + math.sin(a) * v))
        if i:
            for j in range(sections):
                q = (j + 1) % sections
                a0, a1, b0, b1 = (i - 1) * sections + j, (i - 1) * sections + q, i * sections + j, i * sections + q
                faces += [(a0, b0, a1), (a1, b0, b1)]
    c0, c1 = len(verts), len(verts) + 1
    verts += [points[0], points[-1]]
    last = (len(points) - 1) * sections
    for j in range(sections):
        q = (j + 1) % sections
        faces += [(c0, j, q), (c1, last + q, last + j)]
    m = trimesh.Trimesh(np.array(verts), np.array(faces), process=False)
    m.fix_normals()
    return m


def olive_tree_meshes(seed: int = 10, height: float = 2.35, leaves: int = 5200):
    """Gnarled trunk, forking branches and narrow silver-green leaves; returns (wood, leaf_a, leaf_b, fruit)."""
    rng = np.random.default_rng(seed)
    woods, tips = [], []

    def grow(p, d, length, r, level):
        n = 6 if level < 2 else 4
        pts, rad, q, dd = [p], [r], np.array(p, float), np.array(d, float)
        for i in range(n):
            dd = dd + rng.normal(0, 0.15 if level else 0.09, 3) + np.array([0, 0, 0.05])
            dd /= np.linalg.norm(dd)
            q = q + dd * length / n
            pts.append(q.copy())
            rad.append(r * (1 - 0.42 * (i + 1) / n))
        woods.append(_tube(pts, rad, 10 if level == 0 else 6))
        if level >= 3:
            tips.append((np.array(pts), dd))
            return
        kids = 4 if level == 0 else rng.integers(3, 6)
        for j in range(kids):
            t = rng.uniform(0.62, 1.0) if level else rng.uniform(0.58, 1.0)
            b = pts[min(int(round(t * n)), n)]
            a = 2 * math.pi * (j + rng.uniform(-0.25, 0.25)) / kids
            out = np.array([0.60 * math.cos(a), 0.86 * math.sin(a), rng.uniform(0.45, 1.15)])
            grow(b, out / np.linalg.norm(out), length * rng.uniform(0.50, 0.68), rad[-1] * rng.uniform(0.62, 0.82), level + 1)

    grow((0, 0, 0), (0.05, -0.04, 1), height * 0.40, 0.046, 0)
    va, fa, vb, fb, fruit = [], [], [], [], []
    base = np.array([[0, 0, 0], [0.5, 0.115, 0.015], [0.5, -0.115, 0.015], [1, 0, -0.02]])
    per = max(1, leaves // len(tips))
    for pts, d in tips:
        for _ in range(per):
            i = rng.integers(1, len(pts))
            t = rng.random()
            p = pts[i - 1] * (1 - t) + pts[i] * t
            dirn = rng.normal(0, 1, 3) + d * 1.3
            dirn /= np.linalg.norm(dirn)
            side = np.cross(dirn, rng.normal(0, 1, 3)); side /= np.linalg.norm(side)
            up = np.cross(side, dirn)
            L = rng.uniform(0.052, 0.088)
            q = p + L * (np.outer(base[:, 0], dirn) + np.outer(base[:, 1], side) + np.outer(base[:, 2], up))
            v, f = (va, fa) if rng.random() < 0.62 else (vb, fb)
            n = len(v)
            v.extend(q)
            f += [(n, n + 1, n + 2), (n + 1, n + 3, n + 2)]
        if rng.random() < 0.35:
            fruit.append(pts[-1] + rng.normal(0, 0.02, 3))
    mk = lambda v, f: trimesh.Trimesh(np.array(v), np.array(f), process=False)
    return trimesh.util.concatenate(woods), mk(va, fa), mk(vb, fb), fruit


def _olive_tree(k: SceneKit, pos, owner: str, size: float = 1.0, turn: float = 0.0, floor: int = 0) -> None:
    wood, la, lb, fruit = olive_tree_meshes()
    k.node(k.asset(wood, 'vt3-olive-wood', True), 'vt3-olive-bark', pos, (size,) * 3, (0, 0, turn), floor=floor, role='decor', name=f'{owner}/tree', owner=owner)
    for i, (m, mat) in enumerate(((la, 'vt3-olive-leaf'), (lb, 'vt3-olive-leaf-pale'))):
        k.node(k.asset(m, f'vt3-olive-leaves-{i}', True), mat, pos, (size,) * 3, (0, 0, turn), floor=floor, role='decor', name=f'{owner}/leaves-{i}', owner=owner)
    c, s = math.cos(turn), math.sin(turn)
    for p in fruit[:26 if size == 1.0 else 12]:
        q = size * np.array([c * p[0] - s * p[1], s * p[0] + c * p[1], p[2]])
        k.node(k.sphere, 'vt3-olive-fruit', np.array(pos) + q, (0.009, 0.009, 0.013), floor=floor, role='decor', owner=owner)
