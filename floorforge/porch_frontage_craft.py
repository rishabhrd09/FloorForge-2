"""Shared Car-Porch Kitchen Window, Signature Glazing & North/East Frontage Craft.

Used across Tirumala 12, Villa Tirumala, and Villa Aurelia to:
  1. Cut and craft an aesthetic 3-bay glass window (`kitchen_porch_window`) at the end of the
     Car Porch so the kitchen looks directly out onto the Warm Limestone Car Porch & gates.
  2. Upgrade Home ICU East (`icu_east_window_1`) and Kitchen East (`kitchen_east_window_1/2`)
     windows with stepped honed limestone surrounds, carved sill corbels, projecting teak-soffit
     cornice brow hoods, matte-bronze frames, warm brushed-brass diamond-lattice upper transoms,
     and ultra-clear architectural glazing.
  3. Elevate the North & East street elevations with balanced vertical fluted-teak architectural
     louver panels, crisp matte-charcoal/limestone fascia shadow drips, and flanking bronze up/down
     wall sconces.
"""
from __future__ import annotations

import math

import numpy as np
from shapely.geometry import Point, Polygon, box

from .bp2_verandah_style import _beam_owned, add_wall_sconce
from .scene_kit import Kit as SceneKit
from .tirumala_7 import FT, local_m
from .tirumala_12_garden import _COLOURS as GARDEN_COLOURS
from .tirumala_12_shared import BRASS, TEAK
from .tirumala_12_verandah import IRON

FT_M = 0.3048


def _ensure_frontage_materials(scene: dict) -> None:
    mats = scene['materials']
    mats.setdefault('t12-limestone', dict(color='#e8dfce', alt='#d5c8b4', kind='stone', texture='stone', seed=132, roughness=0.52, normal=0.17))
    mats.setdefault('t12-coping', dict(color='#fbfaf7', alt='#f7f5f0', texture='plaster', kind='render', roughness=0.88, normal=0.055, seed=12))
    mats.setdefault('t9-clear-glass', dict(color='#dce7ea', roughness=0.05, alpha=0.18, glassOpacity=0.16, glassReflectivity=0.55, glassEnv=1.40))
    mats.setdefault('cove_led_warm', dict(color='#ffe6bc', roughness=0.25, emission=1.6, lumen_scale=4))
    mats.setdefault(TEAK, dict(color='#7c4b28', alt='#5c351a', kind='wood', texture='wood', roughness=0.52, seed=44))
    mats.setdefault(IRON, dict(color='#262b2e', roughness=0.42, metallic=0.35))
    mats.setdefault(BRASS, dict(color='#cca964', alt='#ae8a44', roughness=0.30, metallic=0.78, kind='brushed', params=[0.30], seed=211))
    mats.setdefault('t12_garden_clay', dict(color='#bd6a4c', roughness=0.81, kind='render', seed=82))
    mats.setdefault('t12_garden_soil', dict(color='#4b3b2b', roughness=0.95))
    mats.setdefault('t12_garden_leaf', dict(color='#3f6b3a', roughness=0.78, double_sided=True))
    mats.setdefault('t12_garden_pink', dict(color='#df688f', roughness=0.76, double_sided=True))
    mats.setdefault('t12_garden_coral', dict(color='#e67e66', roughness=0.76, double_sided=True))
    mats.setdefault('t12_garden_cream', dict(color='#f9f4e6', roughness=0.76, double_sided=True))
    for cname, col in GARDEN_COLOURS.items():
        mats.setdefault('t12_garden_' + cname, dict(color=col, roughness=0.76, double_sided=True))


def add_vertical_teak_louver_panel(
    k: SceneKit,
    wall_axis: str,
    wall_val_ft: float,
    span_a_ft: float,
    span_b_ft: float,
    outward_sign: float,
    z_bot: float,
    z_top: float,
    floor: int,
    owner: str,
    *,
    panel_depth: float = 0.052,
    wall_half_m: float = 0.062,
) -> None:
    """Add a refined vertical fluted-teak architectural louver accent panel framed by slim
    matte-bronze top/bottom channels on an exterior North (+X) or East (-Y) masonry pier."""
    sa, sb = min(span_a_ft, span_b_ft), max(span_a_ft, span_b_ft)
    if wall_axis == 'y':
        # North or South wall (runs along Y_m, outward along +/-X_m)
        x_face = (40.0 - wall_val_ft) * FT_M + outward_sign * wall_half_m
        y_lo = (50.0 - sb) * FT_M
        y_hi = (50.0 - sa) * FT_M
        x0, x1 = (x_face, x_face + panel_depth) if outward_sign > 0 else (x_face - panel_depth, x_face)
        # Subtle recessed plaster/dark backing strip + top/bottom matte-bronze channels
        bx0, bx1 = (x_face, x_face + 0.012) if outward_sign > 0 else (x_face - 0.012, x_face)
        k.rect((bx0, y_lo, z_bot, bx1, y_hi, z_top), IRON, floor, 'fin', f'{owner}/back', owner)
        k.rect((x0, y_lo - 0.01, z_bot, x1, y_hi + 0.01, z_bot + 0.028), IRON, floor, 'fin', f'{owner}/bot-rail', owner)
        k.rect((x0, y_lo - 0.01, z_top - 0.028, x1, y_hi + 0.01, z_top), IRON, floor, 'fin', f'{owner}/top-rail', owner)
        n_slats = max(5, int(round((y_hi - y_lo) / 0.095)))
        for i in range(n_slats):
            yc = y_lo + (i + 0.5) * (y_hi - y_lo) / n_slats
            k.rect((x0, yc - 0.019, z_bot + 0.028, x1, yc + 0.019, z_top - 0.028),
                   TEAK, floor, 'fin', f'{owner}/slat-{i}', owner)
    else:
        # East or West wall (runs along X_m, outward along +/-Y_m)
        y_face = (50.0 - wall_val_ft) * FT_M + outward_sign * wall_half_m
        x_lo = (40.0 - sb) * FT_M
        x_hi = (40.0 - sa) * FT_M
        y0, y1 = (y_face, y_face + panel_depth) if outward_sign > 0 else (y_face - panel_depth, y_face)
        by0, by1 = (y_face, y_face + 0.012) if outward_sign > 0 else (y_face - 0.012, y_face)
        k.rect((x_lo, by0, z_bot, x_hi, by1, z_top), IRON, floor, 'fin', f'{owner}/back', owner)
        k.rect((x_lo - 0.01, y0, z_bot, x_hi + 0.01, y1, z_bot + 0.028), IRON, floor, 'fin', f'{owner}/bot-rail', owner)
        k.rect((x_lo - 0.01, y0, z_top - 0.028, x_hi + 0.01, y1, z_top), IRON, floor, 'fin', f'{owner}/top-rail', owner)
        n_slats = max(5, int(round((x_hi - x_lo) / 0.095)))
        for i in range(n_slats):
            xc = x_lo + (i + 0.5) * (x_hi - x_lo) / n_slats
            k.rect((xc - 0.019, y0, z_bot + 0.028, xc + 0.019, y1, z_top - 0.028),
                   TEAK, floor, 'fin', f'{owner}/slat-{i}', owner)


def build_crafted_gallery_window(
    k: SceneKit,
    scene: dict,
    building: dict,
    opening: dict,
    H: float,
    *,
    include_hood: bool = True,
    shaded_cove: bool = False,
    include_planter: bool = False,
    add_sconces: bool = False,
    sconce_power: float = 9.0,
) -> None:
    """Build a bespoke modern-traditional matte-bronze & brushed-brass gallery window with
    stepped honed limestone architrave, carved sill corbels, teak-soffit cornice brow hood,
    diamond-lattice brushed-brass upper transom, and ultra-clear glass."""
    _ensure_frontage_materials(scene)
    hosts = {w['id']: w for w in building['walls']}
    space_poly = {s['id']: Polygon(np.array(s['clear'], dtype=float) / 1000.0) for s in building['spaces']}
    outdoor_ids = {'outside', 'outside_gully', 'north_gully', 'west_gully', 'south_gully', 'east_setback',
                   'verandah', 'covered_entry', 'car_porch', 'u_large_terrace', 's_open_terrace', 's_sunset_balcony'}

    oid = opening['id']
    w = hosts[opening['wall_id']]
    a = np.array(w['a'], dtype=float) / 1000.0
    b_pt = np.array(w['b'], dtype=float) / 1000.0
    uv = (b_pt - a) / float(np.linalg.norm(b_pt - a))
    nv = np.array([-uv[1], uv[0]])
    p = a + uv * (opening['offset'] / 1000.0)
    ow = opening['width'] / 1000.0
    zh = opening['height'] / 1000.0
    f = opening['floor']
    z0 = f * H + opening['sill'] / 1000.0
    t_half = w['thickness'] / 2000.0
    ang = math.atan2(uv[1], uv[0])

    # Determine inward normal (+nv points inside the room; -nv points toward exterior/car porch)
    indoor = next(
        (space_poly[r] for r in list(opening.get('connects', [])) + list(w['rooms'])
         if r in space_poly and r not in outdoor_ids),
        None,
    )
    mid_pt = p + uv * (ow / 2.0)
    if indoor is not None and not indoor.covers(Point(*(mid_pt + nv * 0.25))):
        nv = -nv
    nv_out = -nv

    headroom_above = (f * H + (H - 0.18)) - (z0 + zh)

    def part(x: float, depth: float, z: float, sx: float, sy: float, sz: float,
             mat: str, role: str = 'joinery', name: str | None = None):
        q = p + uv * x + nv * depth
        return k.node(k.cube, mat, (q[0], q[1], z), (sx, sy, sz), (0.0, 0.0, ang),
                      f, role, name=name, owner=oid)

    # A. Stepped Honed Limestone Architrave Surround + Center Keystone on Exterior Face (-nv)
    surr_w = 0.084
    surr_d = 0.046
    ext_d = -t_half - surr_d / 2.0 + 0.004
    part(-surr_w / 2.0 + 0.008, ext_d, z0 + zh / 2.0, surr_w, surr_d, zh + surr_w * 0.35, 't12-limestone', 'window-surround')
    part(ow + surr_w / 2.0 - 0.008, ext_d, z0 + zh / 2.0, surr_w, surr_d, zh + surr_w * 0.35, 't12-limestone', 'window-surround')
    top_surr_h = min(0.084, max(0.048, headroom_above - 0.03))
    part(ow / 2.0, ext_d, z0 + zh + top_surr_h / 2.0 - 0.006, ow + 2.0 * surr_w - 0.010, surr_d + 0.008, top_surr_h,
         't12-limestone', 'window-surround', name=f'pf-win-{oid}-lintel')
    part(ow / 2.0, ext_d - 0.009, z0 + zh + top_surr_h * 0.50, 0.130, surr_d + 0.020, top_surr_h + 0.030, 't12-coping', 'window-surround')
    # Slim crisp interior casing frame around inside reveal (+nv)
    int_d = t_half + 0.010
    part(-0.022, int_d, z0 + zh / 2.0, 0.044, 0.022, zh + 0.03, 't12-coping', 'window-surround')
    part(ow + 0.022, int_d, z0 + zh / 2.0, 0.044, 0.022, zh + 0.03, 't12-coping', 'window-surround')
    part(ow / 2.0, int_d, z0 + zh + 0.020, ow + 0.088, 0.022, 0.044, 't12-coping', 'window-surround')

    # B. Moulded Projecting Limestone Sill + Carved Under-Sill Corbels + Interior Stone Ledge
    sill_proj = 0.105
    sill_ext = 0.095
    part(ow / 2.0, -t_half - sill_proj / 2.0 + 0.008, z0 - 0.028, ow + 2.0 * sill_ext, sill_proj + 0.016, 0.054, 't12-limestone', 'sill')
    part(ow / 2.0, -t_half - sill_proj * 0.34, z0 - 0.070, ow + 2.0 * (sill_ext - 0.026), sill_proj * 0.64, 0.034, 't12-coping', 'sill')
    for sx_c in (0.06, ow - 0.06):
        part(sx_c, -t_half - 0.042, z0 - 0.116, 0.080, 0.074, 0.060, 't12-limestone', 'sill')
    part(ow / 2.0, t_half - 0.024, z0 - 0.016, ow + 0.06, 0.098, 0.032, 't12-limestone', 'sill')

    # C. Sculpted Cornice Brow Hood (Chhajja) with Warm Burma-Teak Soffit & Matte-Bronze Drip
    if include_hood and headroom_above >= 0.18:
        hood_proj = 0.16 if shaded_cove else 0.23
        hood_z = z0 + zh + top_surr_h + 0.034
        part(ow / 2.0, -t_half - hood_proj / 2.0 + 0.01, hood_z, ow + 0.28, hood_proj + 0.02, 0.054, 't12-coping', 'window-hood')
        part(ow / 2.0, -t_half - hood_proj * 0.46, hood_z - 0.034, ow + 0.22, hood_proj * 0.88, 0.018, TEAK, 'window-hood')
        part(ow / 2.0, -t_half - hood_proj + 0.004, hood_z + 0.032, ow + 0.30, 0.022, 0.016, IRON, 'window-hood')
        for sx_c in (0.04, ow - 0.04):
            part(sx_c, -t_half - hood_proj * 0.36, hood_z - 0.088, 0.064, hood_proj * 0.66, 0.096, 't12-limestone', 'window-hood')
        if shaded_cove:
            # Subtle warm down-wash LED hidden inside the car-porch brow soffit!
            part(ow / 2.0, -t_half - hood_proj * 0.50, hood_z - 0.045, ow * 0.86, 0.016, 0.010, 'cove_led_warm', 'cove')

    # D. Matte-Bronze Perimeter Frame, Mullions, Brushed-Brass Inner Fillet & Diamond-Lattice Transom
    fw = 0.044
    fd = 0.072
    part(ow / 2.0, 0.0, z0 + fw / 2.0, ow, fd, fw, IRON)
    part(ow / 2.0, 0.0, z0 + zh - fw / 2.0, ow, fd, fw, IRON)
    part(fw / 2.0, 0.0, z0 + zh / 2.0, fw, fd, zh, IRON)
    part(ow - fw / 2.0, 0.0, z0 + zh / 2.0, fw, fd, zh, IRON)
    # Warm brushed-brass inner perimeter hairline fillet (visible from both inside & outside!)
    part(ow / 2.0, 0.0, z0 + fw + 0.004, ow - 2.0 * fw, fd + 0.006, 0.008, BRASS, 'detail')
    part(ow / 2.0, 0.0, z0 + zh - fw - 0.004, ow - 2.0 * fw, fd + 0.006, 0.008, BRASS, 'detail')

    n_bays = 3 if ow >= 1.48 else (2 if ow >= 0.86 else 1)
    for bi in range(1, n_bays):
        bx = ow * bi / n_bays
        part(bx, 0.0, z0 + zh / 2.0, 0.034, fd * 0.90, zh - fw, IRON)
        part(bx, -fd * 0.46, z0 + zh / 2.0, 0.009, 0.008, zh - 2.0 * fw, BRASS, 'detail')

    # Ultra-clear architectural glass pane (crystal-clear two-way sightline!)
    part(ow / 2.0, 0.0, z0 + zh / 2.0, ow - fw, 0.012, zh - fw, 't9-clear-glass', 'glass')

    # Signature upper transom bar + brushed-brass diamond-lattice muntins across every bay!
    transom_h = min(0.36, max(0.28, zh * 0.23))
    tr_z = z0 + zh - transom_h
    part(ow / 2.0, 0.0, tr_z, ow - fw, fd * 0.86, 0.032, IRON)
    part(ow / 2.0, -fd * 0.44, tr_z, ow - 2.0 * fw, 0.008, 0.008, BRASS, 'detail')
    # Slim horizontal casement bar splitting lower glass cleanly for refined proportion
    if (tr_z - z0) >= 0.96:
        part(ow / 2.0, 0.0, z0 + (tr_z - z0) * 0.50, ow - fw, 0.022, 0.016, IRON)
    for bi in range(n_bays):
        x_a = ow * bi / n_bays + 0.04
        x_b = ow * (bi + 1) / n_bays - 0.04
        xm = 0.5 * (x_a + x_b)
        zm = 0.5 * (tr_z + z0 + zh - fw)
        half_w = max(0.055, 0.45 * (x_b - x_a))
        half_h = max(0.055, 0.42 * (z0 + zh - fw - tr_z))
        for pa_d, pb_d in (
            ((xm, zm + half_h), (xm + half_w, zm)),
            ((xm + half_w, zm), (xm, zm - half_h)),
            ((xm, zm - half_h), (xm - half_w, zm)),
            ((xm - half_w, zm), (xm, zm + half_h)),
        ):
            q0 = p + uv * pa_d[0]
            q1 = p + uv * pb_d[0]
            _beam_owned(k, (q0[0], q0[1], pa_d[1]), (q1[0], q1[1], pb_d[1]), 0.008, BRASS, f, 'joinery', oid)

    # E. Exterior sill planter intentionally omitted (no green-sphere balloon planters on any villa).
    _ = include_planter

    # F. Optional Twin Flanking Matte-Bronze Architectural Up/Down Wall Sconces
    #    Placed cleanly outside the limestone architrave (surr_w=0.084m) & clear of adjacent corner walls.
    if add_sconces:
        wall_len = float(np.linalg.norm(b_pt - a))
        off_m = opening['offset'] / 1000.0
        left_room = off_m
        right_room = wall_len - off_m - ow
        sz = z0 + zh * 0.56
        sconce_offsets = []
        if left_room >= 0.22:
            sconce_offsets.append(-min(0.175, max(0.145, left_room - 0.095)))
        if right_room >= 0.22:
            sconce_offsets.append(ow + min(0.175, max(0.145, right_room - 0.095)))
        for side_i, sx_off in enumerate(sconce_offsets):
            sq = p + uv * sx_off + nv_out * (t_half + 0.006)
            add_wall_sconce(k, float(sq[0]), float(sq[1]), sz, float(nv_out[0]), float(nv_out[1]),
                            floor=f, power=sconce_power, owner=f'{oid}/sconce-{side_i}')


def upgrade_tirumala_12_porch_and_frontage(k: SceneKit, scene: dict, building: dict, H: float) -> None:
    """Apply the new Car-Porch Kitchen Window, upgraded Home ICU & Kitchen East gallery windows,
    and refined North & East facade accents to Tirumala 12 (Ground Floor automatically inherited
    by Villa Tirumala!)."""
    _ensure_frontage_materials(scene)
    target_ids = {'kitchen_porch_window', 'icu_east_window_1', 'kitchen_east_window_1', 'kitchen_east_window_2'}
    # Strip legacy window nodes for all 4 upgraded windows cleanly
    scene['nodes'][:] = [
        n for n in scene['nodes']
        if not (
            n.get('owner') in target_ids
            and n.get('role') in ('window', 'glazing', 'joinery', 'glass', 'sill', 'window-hood', 'window-surround', 'blind', 'detail', 'cove')
        )
    ]
    openings_by_id = {o['id']: o for o in building['openings']}
    for oid, kwargs in (
        ('kitchen_porch_window', dict(include_hood=True, shaded_cove=True, include_planter=False, add_sconces=True, sconce_power=9.5)),
        ('icu_east_window_1', dict(include_hood=True, shaded_cove=True, include_planter=False, add_sconces=False)),
        ('kitchen_east_window_1', dict(include_hood=True, shaded_cove=False, include_planter=False, add_sconces=False)),
        ('kitchen_east_window_2', dict(include_hood=True, shaded_cove=False, include_planter=False, add_sconces=False)),
    ):
        if oid in openings_by_id:
            build_crafted_gallery_window(k, scene, building, openings_by_id[oid], H, **kwargs)

    # Ground Floor East arrival corner vertical fluted-teak louver accent (x=47.0', y=22.10..22.80', between car porch & kitchen win 1)
    add_vertical_teak_louver_panel(k, 'x', 47.0, 22.08, 22.82, -1.0, 0.35, H - 0.25, 0, 't12-frontage/east-corner-fin')

    # Upper Floor (F1 & F2) North & East Frontage Upgrades for Tirumala 12:
    # 1. Crisp matte-charcoal shadow drips + honed-limestone cornice bands along North & East F1/F2 slabs
    for f_idx, z_sl, runs in (
        (1, H, [
            ('north', (0.0, 2.0), (23.0, 2.0)),
            ('north', (23.0, 0.0), (47.0, 0.0)),
            ('east', (47.0, 0.0), (47.0, 40.0)),
        ]),
        (2, 2.0 * H, [
            ('north', (0.0, 2.0), (23.0, 2.0)),
            ('north', (23.0, 0.0), (44.0, 0.0)),
            ('east', (44.0, 0.0), (44.0, 40.0)),
        ]),
    ):
        for ei, (side, pa, pb) in enumerate(runs):
            ax, ay = local_m(*pa)
            bx, by = local_m(*pb)
            xlo, xhi = min(ax, bx), max(ax, bx)
            ylo, yhi = min(ay, by), max(ay, by)
            if side == 'north':
                dp = box(xlo - 0.048, ylo - 0.102, xhi + 0.106, yhi + 0.102)
                lp = box(xlo - 0.048, ylo - 0.094, xhi + 0.096, yhi + 0.094)
            else:
                dp = box(xlo - 0.102, ylo - 0.106, xhi + 0.102, yhi + 0.048)
                lp = box(xlo - 0.094, ylo - 0.096, xhi + 0.094, yhi + 0.048)
            k.poly_mesh(dp, z_sl - 0.032, z_sl + 0.012, IRON, f_idx, 'band', f't12-frontage-drip-f{f_idx}-{ei}', 't12-frontage/bands')
            k.poly_mesh(lp, z_sl - 0.215, z_sl - 0.185, 't12-limestone', f_idx, 'band', f't12-frontage-trim-f{f_idx}-{ei}', 't12-frontage/bands')

    # 2. Symmetrical vertical fluted-teak louver accent panels flanking Tirumala 12's existing F1 NW North sconce (x=14.2')
    add_vertical_teak_louver_panel(k, 'y', 2.0, 10.85, 13.40, 1.0, H + 0.42, 2.0 * H - 0.26, 1, 't12-frontage/f1-north-pier-fin-w', panel_depth=0.044)
    add_vertical_teak_louver_panel(k, 'y', 2.0, 14.95, 16.95, 1.0, H + 0.42, 2.0 * H - 0.26, 1, 't12-frontage/f1-north-pier-fin-e', panel_depth=0.044)

    # Guarantee 100% globally unique node IDs across fresh Kit instances (required for GLB re-import!)
    used_ids = {n['id'] for n in scene['nodes']}
    for idx, n in enumerate(k.nodes):
        nid = n.get('id') or f'pf_{idx}'
        if not nid.startswith(('pf-', 't12-frontage-')) or nid in used_ids:
            nid = f't12_frontage_{idx}_{nid}'
            while nid in used_ids:
                nid += '_x'
        n['id'] = nid
        used_ids.add(nid)


def add_upper_north_east_facade_accents(k: SceneKit, scene: dict, H: float, *, is_villa_aurelia: bool) -> None:
    """Add refined vertical fluted-teak louver accent panels on First Floor North & East piers
    for Villa Aurelia & Villa Tirumala, unifying ground slatted gates with upper teak pergolas."""
    _ensure_frontage_materials(scene)
    if is_villa_aurelia:
        # Slim vertical fluted-teak backdrop behind center North sconce (x=10.0') + East corner/gallery fins
        add_vertical_teak_louver_panel(k, 'y', 2.0, 9.25, 10.75, 1.0, H + 0.45, 2.0 * H - 0.28, 1, 'va-frontage/f1-north-fin', panel_depth=0.036)
        add_vertical_teak_louver_panel(k, 'x', 47.0, 21.15, 21.90, -1.0, 0.35, H - 0.25, 0, 'va-frontage/f0-east-corner-fin', panel_depth=0.042)
        add_vertical_teak_louver_panel(k, 'x', 36.0, 17.60, 19.60, -1.0, H + 0.45, 2.0 * H - 0.28, 1, 'va-frontage/f1-east-fin', panel_depth=0.042)
    else:
        add_vertical_teak_louver_panel(k, 'y', 2.0, 9.25, 10.75, 1.0, H + 0.45, 2.0 * H - 0.28, 1, 'vt-frontage/f1-north-fin', panel_depth=0.036)
        add_vertical_teak_louver_panel(k, 'x', 36.0, 17.90, 19.80, -1.0, H + 0.45, 2.0 * H - 0.28, 1, 'vt-frontage/f1-east-fin', panel_depth=0.042)
