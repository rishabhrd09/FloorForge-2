"""Bungalow Part 2 verandah & main entrance door aesthetic components.

Shared styling helpers used exclusively by Tirumala 6 and Tirumala 7 to match
the Bungalow Part 2 open verandah (crisp warm off-white walls, honed ivory stone
floor, slatted teak soffit with flush recessed downlights, teak-and-brass jhoola,
slatted-teak lounge chairs, honed travertine coffee table, bench, woven rugs,
ribbed matte stone planters, and matte-charcoal up/down sconces) and bespoke
paired vertical-fluted teak double main entrance door in a matte-charcoal portal.
"""
from __future__ import annotations

import math

import numpy as np
import trimesh
from shapely.geometry import Point, Polygon

from .scene_kit import Kit, rounded_box


BP2_VERANDAH_MATERIALS: dict[str, dict] = {
    'bp2-wall-ivory': {'color': '#f4f1ea', 'roughness': 0.88, 'texture': 'plaster', 'kind': 'render', 'seed': 23},
    'bp2-charcoal': {'color': '#33373c', 'roughness': 0.36, 'metallic': 0.38, 'kind': 'metal', 'params': [0.38]},
    'bp2-soffit-wood': {'color': '#a87d54', 'roughness': 0.54, 'texture': 'wood', 'kind': 'wood', 'seed': 71},
    'bp2-soffit-back': {'color': '#2e2a27', 'roughness': 0.85},
    'bp2-veranda-stone': {
        'color': '#e7e1d5', 'alt': '#d9d1c3', 'roughness': 0.36, 'texture': 'tile', 'kind': 'tile',
        'tile_m': 1.2, 'params': [2, 0.004, 0.06, 0.65], 'normal': 0.28, 'clearcoat': 0.12,
    },
    'bp2-step-stone': {'color': '#cdc7bc', 'alt': '#bdb7ac', 'roughness': 0.48, 'texture': 'stone', 'kind': 'stone', 'seed': 73},
    'bp2-teak': {'color': '#885b37', 'roughness': 0.44, 'texture': 'wood', 'kind': 'wood', 'seed': 75},
    'bp2-teak-dark': {'color': '#5a3a21', 'roughness': 0.46, 'texture': 'wood', 'kind': 'wood', 'seed': 77},
    'bp2-travertine': {
        'color': '#eee8dc', 'alt': '#ded6c6', 'roughness': 0.30, 'texture': 'stone', 'kind': 'marble', 'clearcoat': 0.14,
    },
    'bp2-cushion-ivory': {'color': '#f4efe5', 'roughness': 0.94, 'texture': 'fabric', 'kind': 'fabric', 'seed': 79, 'params': [130]},
    'bp2-cushion-sand': {'color': '#c4b39c', 'roughness': 0.95, 'texture': 'fabric', 'kind': 'fabric', 'seed': 81, 'params': [110]},
    'bp2-cushion-sage': {'color': '#87947e', 'roughness': 0.95, 'texture': 'fabric', 'kind': 'fabric', 'seed': 83, 'params': [110]},
    'bp2-rug': {'color': '#d9ceb9', 'alt': '#c6b89e', 'roughness': 0.98, 'texture': 'fabric', 'kind': 'rug', 'seed': 85},
    'bp2-planter-ivory': {'color': '#ebe5da', 'roughness': 0.62, 'texture': 'plaster', 'kind': 'render', 'seed': 87},
    'bp2-planter-charcoal': {'color': '#45494e', 'roughness': 0.56, 'texture': 'stone', 'kind': 'stone', 'seed': 89},
    'bp2-brass': {'color': '#bfa062', 'roughness': 0.26, 'metallic': 0.85, 'kind': 'brushed', 'params': [0.26]},
    'bp2-warm-light': {'color': '#ffe7b8', 'roughness': 0.25, 'emission': 1.1, 'lumen_scale': 8},
    'bp2-ceramic': {'color': '#f1ede4', 'roughness': 0.28, 'clearcoat': 0.2},
    'bp2-foliage': {'color': '#3f5f36', 'roughness': 0.68},
    'bp2-foliage-stem': {'color': '#557343', 'roughness': 0.74},
}


def register_bp2_verandah_materials(materials: dict) -> None:
    """Register the Bungalow Part 2 verandah & main-door materials without mutating other materials."""
    for key, spec in BP2_VERANDAH_MATERIALS.items():
        materials[key] = dict(spec)


def _lathe(kit: Kit, center, profile, mat: str, floor: int = 0, role: str = 'detail',
           sections: int = 28, owner: str | None = None):
    mesh = trimesh.creation.revolve(np.array(profile, float), sections=sections)
    return kit.node(kit.asset(mesh, smooth=True), mat, center, floor=floor, role=role, owner=owner)


def _rbox(kit: Kit, center, size, mat: str, floor: int = 0, role: str = 'furniture',
          r: float = 0.03, rot: float = 0.0, tilt: float = 0.0, owner: str | None = None):
    key = kit.asset(rounded_box(size, min(r, min(size) * 0.35)), smooth=True)
    return kit.node(key, mat, center, rot=(tilt, 0.0, rot), floor=floor, role=role, owner=owner)


def _beam_owned(kit: Kit, p, q, r: float, mat: str, floor: int = 0, role: str = 'detail',
                owner: str | None = None):
    p_arr = np.array(p, dtype=float)
    q_arr = np.array(q, dtype=float)
    d = q_arr - p_arr
    length = float(np.linalg.norm(d))
    if length < 1e-4:
        return None
    theta = math.acos(np.clip(d[2] / length, -1.0, 1.0))
    phi = math.atan2(d[1], d[0])
    return kit.node(kit.cyl, mat, (p_arr + q_arr) / 2.0, (r, r, length), (0.0, theta, phi),
                    floor=floor, role=role, owner=owner)


class _LocalFrame:
    """2D rotated frame (u along local X, v along local Y, z up) for furniture composition."""

    def __init__(self, kit: Kit, origin, rot: float, z: float = 0.0, floor: int = 0, owner: str | None = None):
        self.k = kit
        self.ox, self.oy = float(origin[0]), float(origin[1])
        self.rot = float(rot)
        self.c, self.s = math.cos(rot), math.sin(rot)
        self.z = float(z)
        self.floor = floor
        self.owner = owner

    def at(self, u: float, v: float) -> tuple[float, float]:
        return (self.ox + u * self.c - v * self.s, self.oy + u * self.s + v * self.c)

    def box(self, u: float, v: float, z: float, size, mat: str, role: str = 'furniture'):
        x, y = self.at(u, v)
        return self.k.node(self.k.cube, mat, (x, y, self.z + z), size, (0.0, 0.0, self.rot),
                           floor=self.floor, role=role, owner=self.owner)

    def rbox(self, u: float, v: float, z: float, size, mat: str, r: float = 0.025,
             role: str = 'furniture', tilt: float = 0.0):
        x, y = self.at(u, v)
        return _rbox(self.k, (x, y, self.z + z), size, mat, floor=self.floor, role=role,
                     r=r, rot=self.rot, tilt=tilt, owner=self.owner)

    def cyl(self, u: float, v: float, z: float, radius: float, height: float, mat: str, role: str = 'furniture'):
        x, y = self.at(u, v)
        return self.k.node(self.k.cyl, mat, (x, y, self.z + z), (radius, radius, height),
                           floor=self.floor, role=role, owner=self.owner)

    def rod(self, u0: float, v0: float, z0: float, u1: float, v1: float, z1: float,
            radius: float, mat: str, role: str = 'furniture'):
        x0, y0 = self.at(u0, v0)
        x1, y1 = self.at(u1, v1)
        return _beam_owned(self.k, (x0, y0, self.z + z0), (x1, y1, self.z + z1),
                           radius, mat, floor=self.floor, role=role, owner=self.owner)

    def poly(self, u0: float, u1: float, v0: float, v1: float) -> Polygon:
        return Polygon([self.at(u0, v0), self.at(u1, v0), self.at(u1, v1), self.at(u0, v1)])


def add_wall_sconce(kit: Kit, x: float, y: float, z: float, nx: float, ny: float,
                    floor: int = 0, power: float = 9.0, owner: str = 'bp2-verandah-lights') -> None:
    """Minimal matte-charcoal architectural up/down wall sconce with warm amber glow."""
    ang = math.atan2(ny, nx) - math.pi / 2.0
    cx, cy = x + nx * 0.045, y + ny * 0.045
    kit.node(kit.cube, 'bp2-charcoal', (cx, cy, z), (0.085, 0.085, 0.26), (0.0, 0.0, ang),
             floor=floor, role='fixture', owner=owner)
    for dz in (-0.132, 0.132):
        kit.node(kit.cube, 'bp2-warm-light', (cx, cy, z + dz), (0.068, 0.068, 0.008), (0.0, 0.0, ang),
                 floor=floor, role='fixture', owner=owner)
    kit.light((x + nx * 0.22, y + ny * 0.22, z - 0.12), power, color='#ffdfa8', kind='wall')


def add_slatted_soffit(kit: Kit, x0: float, y0: float, x1: float, y1: float, z_slat_bot: float,
                       slat_run_axis: str = 'x', floor: int = 0, owner: str = 'bp2-verandah-soffit') -> None:
    """Continuous warm teak wood-tone slatted timber soffit over dark acoustic backing.

    `slat_run_axis`: 'x' means each slat runs along X (stepped along Y);
                     'y' means each slat runs along Y (stepped along X).
    """
    z_slat_top = z_slat_bot + 0.042
    z_back_top = z_slat_top + 0.022
    kit.rect((x0, y0, z_slat_top, x1, y1, z_back_top), 'bp2-soffit-back', floor, 'ceiling', owner=owner)
    slat_w = 0.056
    pitch = 0.096
    if slat_run_axis == 'y':
        cur = x0 + 0.02
        while cur + slat_w <= x1 - 0.01:
            kit.rect((cur, y0, z_slat_bot, cur + slat_w, y1, z_slat_top),
                     'bp2-soffit-wood', floor, 'ceiling', owner=owner)
            cur += pitch
    else:
        cur = y0 + 0.02
        while cur + slat_w <= y1 - 0.01:
            kit.rect((x0, cur, z_slat_bot, x1, cur + slat_w, z_slat_top),
                     'bp2-soffit-wood', floor, 'ceiling', owner=owner)
            cur += pitch


def add_recessed_downlights(kit: Kit, coords: list[tuple[float, float]], z_soffit_bot: float,
                            floor: int = 0, power: float = 16.0, owner: str = 'bp2-verandah-lights') -> None:
    """Flush circular recessed ceiling downlights with matte-charcoal rims & warm 2800K glow."""
    for lx, ly in coords:
        kit.node(kit.cyl, 'bp2-charcoal', (lx, ly, z_soffit_bot - 0.002), (0.080, 0.080, 0.018),
                 floor=floor, role='fixture', owner=owner)
        kit.node(kit.cyl, 'bp2-warm-light', (lx, ly, z_soffit_bot - 0.009), (0.060, 0.060, 0.010),
                 floor=floor, role='fixture', owner=owner)
        kit.light((lx, ly, z_soffit_bot - 0.15), power, color='#ffdfa6', kind='downlight')


def add_bp2_main_double_door(
    kit: Kit,
    scene: dict,
    opening_id: str,
    wall_axis: str,
    wall_coord: float,
    span0: float,
    span1: float,
    height: float,
    ext_sign: float,
    wall_thickness: float = 0.12,
    floor: int = 0,
    n_slats_per_leaf: int | None = None,
) -> None:
    """Replace an auto-generated entry door with Bungalow Part 2's bespoke paired
    vertical-fluted teak double entrance doors in a proud matte-charcoal portal surround.

    Parameters
    ----------
    wall_axis : 'x' if wall normal is along X (door spans along Y),
                'y' if wall normal is along Y (door spans along X).
    wall_coord : center coordinate of the wall along `wall_axis` (metres).
    span0, span1 : opening start/end along the perpendicular axis (metres, span0 < span1).
    height : opening height in metres.
    ext_sign : +1.0 if exterior verandah/porch is on the +wall_axis side, -1.0 if on -wall_axis side.
    """
    # Remove any auto-generated joinery/door nodes for this opening from both scene and kit.
    scene['nodes'][:] = [n for n in scene['nodes'] if n.get('owner') != opening_id]
    kit.nodes[:] = [n for n in kit.nodes if n.get('owner') != opening_id]

    owner = opening_id
    half_t = wall_thickness / 2.0
    # Wall face coordinates along wall_axis: exterior face and interior face.
    if ext_sign > 0:
        p_lo, p_hi = wall_coord - half_t - 0.02, wall_coord + half_t + 0.055
        t_lo, t_hi = wall_coord - half_t - 0.015, wall_coord + half_t + 0.04
    else:
        p_lo, p_hi = wall_coord - half_t - 0.055, wall_coord + half_t + 0.02
        t_lo, t_hi = wall_coord - half_t - 0.04, wall_coord + half_t + 0.015

    def _wrect(n0: float, n1: float, s0: float, s1: float, z0: float, z1: float,
               mat: str, role: str = 'door'):
        if wall_axis == 'x':
            return kit.rect((n0, s0, z0, n1, s1, z1), mat, floor, role, owner=owner)
        return kit.rect((s0, n0, z0, s1, n1, z1), mat, floor, role, owner=owner)

    def _wpt(n: float, s: float, z: float) -> tuple[float, float, float]:
        return (n, s, z) if wall_axis == 'x' else (s, n, z)

    # 1. Proud matte-charcoal portal surround (left jamb, right jamb, top lintel) + stone threshold.
    _wrect(p_lo, p_hi, span0 - 0.075, span0 + 0.052, 0.0, height + 0.075, 'bp2-charcoal', 'door-portal')
    _wrect(p_lo, p_hi, span1 - 0.052, span1 + 0.075, 0.0, height + 0.075, 'bp2-charcoal', 'door-portal')
    _wrect(p_lo, p_hi, span0 - 0.075, span1 + 0.075, height - 0.052, height + 0.075, 'bp2-charcoal', 'door-portal')
    _wrect(t_lo, t_hi, span0, span1, 0.0, 0.016, 'bp2-step-stone', 'sill')

    # 2. Paired balanced vertical-fluted satin teak leaves with tall matte-charcoal bar pulls.
    inner0 = span0 + 0.055
    inner1 = span1 - 0.055
    leaf_w = (inner1 - inner0) / 2.0 - 0.004
    leaf_h = height - 0.072
    if n_slats_per_leaf is None:
        n_slats_per_leaf = 7 if leaf_w >= 0.78 else (6 if leaf_w >= 0.64 else 5)

    # Handle vertical span scaled cleanly to door height (matches Bungalow 2 proportions).
    h_bot = max(0.68, height * 0.295)
    h_top = min(leaf_h - 0.22, height * 0.64)
    h_pin_bot = h_bot + 0.09
    h_pin_top = h_top - 0.09

    layers = []
    for side in (0, 1):
        mark = len(kit.nodes)
        ls0 = inner0 if side == 0 else inner1 - leaf_w
        ls1 = ls0 + leaf_w
        lsc = (ls0 + ls1) / 2.0

        # Core warm satin teak leaf (rounded box).
        leaf_center = _wpt(wall_coord, lsc, 0.018 + leaf_h / 2.0)
        leaf_size = (0.054, leaf_w, leaf_h) if wall_axis == 'x' else (leaf_w, 0.054, leaf_h)
        _rbox(kit, leaf_center, leaf_size, 'bp2-teak', floor=floor, role='door', r=0.006, owner=owner)

        # Recessed vertical-fluted teak detailing on BOTH exterior and interior faces.
        stile = min(0.072, leaf_w * 0.11)
        for face in (-1.0, 1.0):
            fn = wall_coord + face * 0.029
            _wrect(fn - 0.004, fn + 0.004, ls0 + stile, ls1 - stile, 0.12, leaf_h - 0.09,
                   'bp2-teak-dark', 'door')
            slat_span = (ls1 - ls0) - 2.0 * (stile + 0.008)
            pitch = slat_span / n_slats_per_leaf
            for j in range(n_slats_per_leaf):
                ss0 = ls0 + stile + 0.008 + j * pitch + 0.007
                ss1 = ss0 + pitch - 0.014
                if ss1 > ss0 + 0.005:
                    _wrect(fn + face * 0.002 - 0.004, fn + face * 0.002 + 0.004,
                           ss0, ss1, 0.14, leaf_h - 0.11, 'bp2-teak', 'door')

        # Long sleek matte-charcoal architectural pull handles near the meeting stile.
        hs = (ls1 - 0.09) if side == 0 else (ls0 + 0.09)
        for face in (-1.0, 1.0):
            pn = wall_coord + face * 0.070
            _beam_owned(kit, _wpt(pn, hs, h_bot), _wpt(pn, hs, h_top), 0.011,
                        'bp2-charcoal', floor=floor, role='door', owner=owner)
            for hz in (h_pin_bot, h_pin_top):
                _beam_owned(kit, _wpt(wall_coord + face * 0.026, hs, hz), _wpt(pn, hs, hz), 0.008,
                            'bp2-charcoal', floor=floor, role='door', owner=owner)

        # Compute inward-swinging pivot & angle (leaves swing toward -ext_sign, i.e. into the house).
        pivot_s = inner0 if side == 0 else inner1
        # In XY plane:
        #   if wall_axis == 'x' (leaf runs along +Y from pivot_s for side 0, -Y for side 1):
        #     rotating +Y by +pi/2 sends it to -X; rotating +Y by -pi/2 sends it to +X.
        #     So for inward = -ext_sign * X: side 0 needs +ext_sign * (pi/2), side 1 needs -ext_sign * (pi/2).
        #   if wall_axis == 'y' (leaf runs along +X from pivot_s for side 0, -X for side 1):
        #     rotating +X by +pi/2 sends it to +Y; rotating +X by -pi/2 sends it to -Y.
        #     So for inward = -ext_sign * Y: side 0 needs -ext_sign * (pi/2), side 1 needs +ext_sign * (pi/2).
        if wall_axis == 'x':
            angle = (ext_sign * math.pi / 2.0) if side == 0 else (-ext_sign * math.pi / 2.0)
        else:
            angle = (-ext_sign * math.pi / 2.0) if side == 0 else (ext_sign * math.pi / 2.0)

        layers.append({
            'id': f"{owner}/leaf-{'left' if side == 0 else 'right'}",
            'label': f"Main teak entrance · {'left' if side == 0 else 'right'} leaf",
            'ids': [n['id'] for n in kit.nodes[mark:]],
            'pivot': [float(v) for v in _wpt(wall_coord, pivot_s, 0.0)],
            'angle': float(angle),
            'handle': [float(v) for v in _wpt(wall_coord, hs, (h_bot + h_top) / 2.0)],
        })

    scene.setdefault('door_motion', {})[owner] = {
        'layers': layers,
        'clearWidth': round(inner1 - inner0 - 0.04, 3),
    }


def add_lounge_chair(kit: Kit, origin, rot: float, floor: int = 0,
                     owner: str = 'verandah/lounge-chair', z_offset: float = 0.012) -> Polygon:
    """Bungalow Part 2 slatted-teak lounge armchair with plush warm-ivory linen cushions."""
    F = _LocalFrame(kit, origin, rot, z=z_offset, floor=floor, owner=owner)
    for su in (-1, 1):
        u = su * 0.31
        F.box(u, -0.29, 0.35, (0.046, 0.050, 0.70), 'bp2-teak')
        F.box(u, 0.29, 0.27, (0.046, 0.050, 0.54), 'bp2-teak')
        F.rbox(u, 0.00, 0.57, (0.072, 0.66, 0.030), 'bp2-teak', r=0.012)
        F.box(u, 0.00, 0.21, (0.038, 0.56, 0.044), 'bp2-teak')
        for v in (-0.17, -0.06, 0.06, 0.17):
            F.box(u, v, 0.39, (0.020, 0.026, 0.31), 'bp2-teak')
    F.box(0.0, 0.00, 0.27, (0.60, 0.58, 0.044), 'bp2-teak')
    F.rbox(0.0, -0.30, 0.71, (0.66, 0.044, 0.052), 'bp2-teak', r=0.012)
    for u in (-0.21, -0.105, 0.0, 0.105, 0.21):
        F.box(u, -0.29, 0.50, (0.034, 0.020, 0.39), 'bp2-teak')
    F.rbox(0.0, 0.02, 0.37, (0.56, 0.56, 0.145), 'bp2-cushion-ivory', r=0.042)
    F.rbox(0.0, -0.19, 0.60, (0.54, 0.145, 0.38), 'bp2-cushion-ivory', r=0.048, tilt=0.18)
    F.rbox(0.0, -0.10, 0.53, (0.36, 0.105, 0.21), 'bp2-cushion-sand', r=0.042, tilt=0.20)
    return F.poly(-0.36, 0.36, -0.35, 0.35)


def add_coffee_table(kit: Kit, center, radius: float = 0.30, floor: int = 0,
                     owner: str = 'verandah/coffee-table', z_offset: float = 0.012) -> Polygon:
    """Round honed-travertine and slatted-teak veranda coffee table with minimal ceramic accents."""
    cx, cy = float(center[0]), float(center[1])
    z = z_offset
    r_top = radius
    h_top = 0.44
    kit.node(kit.cyl, 'bp2-travertine', (cx, cy, z + h_top), (r_top, r_top, 0.032),
             floor=floor, role='furniture', owner=owner)
    kit.node(kit.cyl, 'bp2-teak', (cx, cy, z + h_top - 0.026), (r_top * 0.90, r_top * 0.90, 0.022),
             floor=floor, role='furniture', owner=owner)
    leg_r = r_top * 0.66
    for i in range(4):
        a = i * math.pi / 2.0 + math.pi / 4.0
        lx, ly = cx + math.cos(a) * leg_r, cy + math.sin(a) * leg_r
        _beam_owned(kit, (lx, ly, z), (cx + math.cos(a) * (leg_r * 0.86), cy + math.sin(a) * (leg_r * 0.86), z + h_top - 0.025),
                    0.021, 'bp2-teak', floor=floor, role='furniture', owner=owner)
    kit.node(kit.cyl, 'bp2-teak', (cx, cy, z + 0.14), (r_top * 0.63, r_top * 0.63, 0.018),
             floor=floor, role='furniture', owner=owner)
    # Matte teak tray, fluted ceramic vase, two ceramic cups.
    kit.node(kit.cyl, 'bp2-teak-dark', (cx - 0.04, cy + 0.02, z + h_top + 0.022), (0.13, 0.13, 0.012),
             floor=floor, role='detail', owner=owner)
    _lathe(kit, (cx - 0.06, cy + 0.04, z + h_top + 0.028),
           [[0, 0], [0.032, 0], [0.050, 0.06], [0.046, 0.12], [0.025, 0.16], [0.029, 0.18], [0.001, 0.18]],
           'bp2-ceramic', floor=floor, role='detail', owner=owner)
    for dx, dy in ((0.055, -0.04), (0.01, -0.085)):
        _lathe(kit, (cx + dx, cy + dy, z + h_top + 0.028),
               [[0, 0], [0.023, 0], [0.029, 0.058], [0.025, 0.058], [0.001, 0.01]],
               'bp2-ceramic', floor=floor, role='detail', owner=owner)
    return Point(cx, cy).buffer(r_top + 0.03, 16)


def add_jhoola(kit: Kit, center, rot: float, ceiling_z: float, length: float = 1.28, depth: float = 0.58,
               floor: int = 0, owner: str = 'verandah/jhoola') -> Polygon:
    """Hanging slatted-teak jhoola / veranda swing suspended on brushed-brass rods.

    Local +v is the direction the swing faces.
    """
    F = _LocalFrame(kit, center, rot, z=0.0, floor=floor, owner=owner)
    seat_z = 0.48
    F.rbox(0.0, 0.0, seat_z, (length, depth, 0.054), 'bp2-teak', r=0.014)
    F.box(0.0, 0.0, seat_z - 0.040, (length - 0.08, depth - 0.08, 0.034), 'bp2-teak-dark')
    for su in (-1, 1):
        u = su * (length / 2.0 - 0.03)
        F.rbox(u, 0.0, seat_z + 0.22, (0.060, depth + 0.02, 0.035), 'bp2-teak', r=0.012)
        for v in (-depth * 0.40, depth * 0.40):
            F.box(u, v, seat_z + 0.11, (0.040, 0.040, 0.21), 'bp2-teak')
        for v in (-depth * 0.20, 0.0, depth * 0.20):
            F.box(u, v, seat_z + 0.11, (0.020, 0.026, 0.18), 'bp2-teak')
    F.rbox(0.0, -depth / 2.0 + 0.04, seat_z + 0.46, (length - 0.04, 0.045, 0.054), 'bp2-teak', r=0.014)
    for su in (-1, 1):
        F.box(su * (length / 2.0 - 0.03), -depth / 2.0 + 0.04, seat_z + 0.24, (0.044, 0.044, 0.45), 'bp2-teak')
    for u in np.linspace(-length / 2.0 + 0.14, length / 2.0 - 0.14, 10):
        F.box(float(u), -depth / 2.0 + 0.045, seat_z + 0.25, (0.034, 0.020, 0.39), 'bp2-teak')

    # Brushed-brass suspension rods from the wood-slat soffit with turned mounts & collars.
    for su in (-1, 1):
        for sv in (-1, 1):
            ru = su * (length / 2.0 - 0.045)
            rv = sv * (depth / 2.0 - 0.055)
            F.rod(ru, rv, seat_z + 0.02, ru, rv, ceiling_z - 0.01, 0.0085, 'bp2-brass', role='furniture')
            F.cyl(ru, rv, ceiling_z - 0.02, 0.036, 0.030, 'bp2-brass', role='fixture')
            F.cyl(ru, rv, seat_z + 0.28, 0.017, 0.052, 'bp2-brass', role='detail')
            F.cyl(ru, rv, seat_z + 0.84, 0.015, 0.042, 'bp2-brass', role='detail')

    # Tailored warm-ivory seat mattress + sand, ivory, and sage throw pillows.
    F.rbox(0.0, 0.02, seat_z + 0.066, (length - 0.14, depth - 0.10, 0.082), 'bp2-cushion-ivory', r=0.030)
    pill_off = length * 0.275
    F.rbox(-pill_off, -depth / 2.0 + 0.14, seat_z + 0.27, (0.37, 0.125, 0.34), 'bp2-cushion-sand', r=0.048, tilt=0.22)
    F.rbox(pill_off, -depth / 2.0 + 0.14, seat_z + 0.27, (0.37, 0.125, 0.34), 'bp2-cushion-sage', r=0.048, tilt=0.22)
    F.rbox(0.0, -depth / 2.0 + 0.13, seat_z + 0.25, (0.32, 0.105, 0.29), 'bp2-cushion-ivory', r=0.042, tilt=0.20)
    return F.poly(-length / 2.0 - 0.05, length / 2.0 + 0.05, -depth / 2.0 - 0.08, depth / 2.0 + 0.08)


def add_veranda_bench(kit: Kit, origin, rot: float, width: float = 1.18, depth: float = 0.42,
                      floor: int = 0, owner: str = 'verandah/bench', z_offset: float = 0.012) -> Polygon:
    """Slatted-teak & warm-ivory upholstered veranda bench with sand & sage cushions."""
    F = _LocalFrame(kit, origin, rot, z=z_offset, floor=floor, owner=owner)
    F.rbox(0.0, 0.0, 0.42, (width, depth, 0.095), 'bp2-cushion-ivory', r=0.032)
    F.box(0.0, 0.0, 0.35, (width - 0.04, depth - 0.04, 0.045), 'bp2-teak')
    for su in (-1, 1):
        for sv in (-1, 1):
            F.box(su * (width / 2.0 - 0.07), sv * (depth / 2.0 - 0.06), 0.175, (0.044, 0.044, 0.35), 'bp2-teak')
        F.box(su * (width / 2.0 - 0.07), 0.0, 0.10, (0.030, depth - 0.14, 0.030), 'bp2-brass')
    c_off = width * 0.28
    F.rbox(-c_off, -0.06, 0.56, (0.34, 0.115, 0.27), 'bp2-cushion-sand', r=0.042, tilt=0.16)
    F.rbox(c_off, -0.06, 0.56, (0.34, 0.115, 0.27), 'bp2-cushion-sage', r=0.042, tilt=0.16)
    return F.poly(-width / 2.0 - 0.03, width / 2.0 + 0.03, -depth / 2.0 - 0.03, depth / 2.0 + 0.03)


def add_planter(kit: Kit, x: float, y: float, z: float, radius: float, height: float,
                mat: str, species: str, scale: float, floor: int = 0,
                owner: str = 'verandah/planter') -> Polygon:
    """Sculpted contemporary ribbed matte-stone planter with soil bed and botanical plant."""
    r, h = radius, height
    profile = np.array([
        [0.0, 0.0], [r * 0.72, 0.0], [r * 0.76, h * 0.08], [r * 0.96, h * 0.45],
        [r * 1.00, h * 0.88], [r * 1.02, h], [r * 0.90, h], [r * 0.88, h * 0.88],
        [r * 0.68, h * 0.10], [0.001, h * 0.10],
    ])
    _lathe(kit, (x, y, z), profile, mat, floor=floor, role='planter', sections=28, owner=owner)
    kit.node(kit.cyl, mat, (x, y, z + h - 0.025), (r * 1.025, r * 1.025, 0.022),
             floor=floor, role='planter', owner=owner)
    kit.node(kit.cyl, 'soil', (x, y, z + h * 0.88), (r * 0.88, r * 0.88, 0.015),
             floor=floor, role='landscape', owner=owner)
    kit.plant(x, y, z + h * 0.88, species, scale=scale, f=floor)
    return Point(x, y).buffer(r + 0.04, 12)


def add_sculpted_planter(kit: Kit, x: float, y: float, z: float, radius: float, height: float,
                         mat: str, style: str = 'areca', floor: int = 0,
                         owner: str = 'verandah/planter') -> Polygon:
    """Ribbed matte-stone planter with clean geometric palm/monstera foliage (no proxy spheres)."""
    r, h = radius, height
    profile = np.array([
        [0.0, 0.0], [r * 0.72, 0.0], [r * 0.76, h * 0.08], [r * 0.96, h * 0.45],
        [r * 1.00, h * 0.88], [r * 1.02, h], [r * 0.90, h], [r * 0.88, h * 0.88],
        [r * 0.68, h * 0.10], [0.001, h * 0.10],
    ])
    _lathe(kit, (x, y, z), profile, mat, floor=floor, role='decor', sections=28, owner=owner)
    kit.node(kit.cyl, mat, (x, y, z + h - 0.025), (r * 1.025, r * 1.025, 0.022),
             floor=floor, role='decor', owner=owner)
    kit.node(kit.cyl, 'soil', (x, y, z + h * 0.88), (r * 0.88, r * 0.88, 0.015),
             floor=floor, role='decor', owner=owner)

    z_soil = z + h * 0.88
    if style == 'areca':
        # Multi-cane tall architectural palm with slender arching fronds.
        for i in range(6):
            ang = i * (2.0 * math.pi / 6.0) + 0.25
            spread = 0.06 + (i % 2) * 0.03
            cane_h = 0.88 + (i % 3) * 0.14
            tx = x + math.cos(ang) * spread
            ty = y + math.sin(ang) * spread
            tz = z_soil + cane_h
            _beam_owned(kit, (x + math.cos(ang) * 0.02, y + math.sin(ang) * 0.02, z_soil),
                        (tx, ty, tz), 0.011, 'bp2-foliage-stem', floor=floor, role='decor', owner=owner)
            # Arching palm frond rib + slender leaf blades.
            for df, lift in ((0.0, 0.18), (0.35, 0.10), (-0.35, 0.10)):
                fa = ang + df
                fx = tx + math.cos(fa) * 0.34
                fy = ty + math.sin(fa) * 0.34
                fz = tz + lift
                _beam_owned(kit, (tx, ty, tz - 0.06), (fx, fy, fz), 0.006,
                            'bp2-foliage', floor=floor, role='decor', owner=owner)
                kit.node(kit.cube, 'bp2-foliage',
                         ((tx + fx) / 2.0, (ty + fy) / 2.0, (tz + fz) / 2.0),
                         (0.32, 0.075, 0.008), (0.0, -0.32, fa),
                         floor=floor, role='decor', owner=owner)
    else:
        # Compact architectural monstera / broadleaf tropical plant.
        for i in range(7):
            ang = i * (2.0 * math.pi / 7.0) + 0.18
            reach = 0.22 + (i % 2) * 0.06
            stem_h = 0.24 + (i % 3) * 0.07
            lx = x + math.cos(ang) * reach
            ly = y + math.sin(ang) * reach
            lz = z_soil + stem_h
            _beam_owned(kit, (x, y, z_soil), (lx, ly, lz), 0.008,
                        'bp2-foliage-stem', floor=floor, role='decor', owner=owner)
            kit.node(kit.cyl, 'bp2-foliage', (lx, ly, lz), (0.11, 0.085, 0.009),
                     (0.35 * math.sin(ang), -0.35 * math.cos(ang), ang),
                     floor=floor, role='decor', owner=owner)
    return Point(x, y).buffer(r + 0.04, 12)

