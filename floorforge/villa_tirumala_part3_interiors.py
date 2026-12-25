"""Villa Tirumala Part 3: Luxury Interiors, 3-Floor Residential Lift, First-Floor Grand Home ICU Hall,
Expanded Ground Grand Master Wing, Expanded Store Room, Enlarged SW Suite & SE Single-Bed Guest/Study Room."""
from __future__ import annotations

from math import cos, pi, sin

import numpy as np
import trimesh
from shapely.geometry import LineString, box

from .bp2_verandah_style import (
    _LocalFrame,
    _beam_owned,
    _lathe,
    add_coffee_table,
    add_lounge_chair,
    add_recessed_downlights,
)
from .part2_themes import add_part2_framed_art
from .scene_kit import Kit as SceneKit
from .tirumala_7 import (
    _add_bed_assembly,
    _add_tv_wall_assembly,
    box_m,
    local_m,
)
from .tirumala_9 import _build_bypass_4panel_glass_slider
from .tirumala_12_finishes import GRAPHITE, STEEL
from .tirumala_12_private import (
    DARK,
    ROSE as PRIV_ROSE,
    SAGE as PRIV_SAGE,
    WHITE,
    _MATERIALS as PRIV_MATERIALS,
    _soft_forms,
)
from .tirumala_12_shared import (
    BRASS,
    CHALK,
    CREAM,
    LACQUER,
    PEACOCK,
    ROSE,
    RUG,
    SAGE,
    TEAK,
    _bouquet,
    _sprigs,
)
from .tirumala_12_verandah import IRON
from .villa_aurelia_interiors import (
    _build_ceiling_fan,
    _build_glass_teak_balustrade,
    _build_luxury_spa_bath,
    _register_furniture_box,
)
from .villa_tirumala_heritage import MAT_BRASS_ANTIQUE
from .villa_tirumala_part3_forms import Frame, cushion_mesh, dining_chair, drapes, dressing_mirror, fluted_mesh, form, sofa
from .villa_tirumala_part3_plan import (
    ATRIUM_VOID_FT,
    F1_GUEST_NORTH_SLIDER_SPAN_FT,
    F1_ICU_EAST_SLIDER_SPAN_FT,
    F1_ICU_NORTH_SLIDER_SPAN_FT,
    F1_ICU_SOUTH_SLIDER_SPAN_FT,
    G_VERANDAH_SLIDER_SPAN_FT,
    LIFT_DOOR_FT,
    LIFT_SHAFT_FT,
    SLIDER_HEIGHT_MM,
    SUNROOF_VOID_FT,
)

FT_M = 0.3048
WALL_FACE = 0.060        # plaster face from the wall centre line
CEIL = 0.157             # underside of the plastered ceiling below the next floor level
LIGHT = 0.164            # recessed downlights: rim flush with that ceiling


def _sofa(k, center_ft, yaw, length, depth, body, pillows, floor, room, ident, z0=0.009):
    sofa(k, local_m(*center_ft), yaw, length, depth, body, pillows, floor, room, ident, z0=z0)


def _curtains(k, side, wall_ft, a_ft, b_ft, floor, H, owner, mat, z_top=None, run=None):
    """Hang drapes on the inside face of a wall. ``a_ft``..``b_ft`` runs along the wall.

    ``run`` carries the pelmet on to the neighbouring walls or pelmet, so no cut end shows above the ceiling cove.
    """
    d0, d1 = WALL_FACE - 0.004, WALL_FACE + 0.135
    if side in ('north', 'south'):
        xw, ya, yb = local_m(a_ft, wall_ft)[0], local_m(b_ft, wall_ft)[1], local_m(a_ft, wall_ft)[1]
        sgn = -1.0 if side == 'north' else 1.0
        lo, hi = sorted((xw + sgn * d0, xw + sgn * d1))
        bounds = (lo, ya, hi, yb)
    else:
        yw, xa, xb = local_m(wall_ft, a_ft)[1], local_m(wall_ft, b_ft)[0], local_m(wall_ft, a_ft)[0]
        sgn = -1.0 if side == 'west' else 1.0
        lo, hi = sorted((yw + sgn * d0, yw + sgn * d1))
        bounds = (xa, lo, xb, hi)
    top = z_top or (floor + 1) * H - CEIL
    drapes(k, bounds, floor, top, floor * H + 0.009, owner, mat, room_side=sgn)
    for i, (p, q) in enumerate(((run[0], a_ft), (b_ft, run[1])) if run else ()):
        if q - p < 0.02:
            continue
        if side in ('north', 'south'):
            x0, y0, x1, y1 = lo, local_m(q, wall_ft)[1], hi, local_m(p, wall_ft)[1]
        else:
            x0, y0, x1, y1 = local_m(wall_ft, q)[0], lo, local_m(wall_ft, p)[0], hi
        k.rect((x0, y0, top - 0.095, x1, y1, top + 0.004), 't12-whitewash', floor, 'curtain', f'{owner}/pelmet-return-{i}', owner)


def _console(k, rect_ft, front, floor, H, room, ident, top='t11-kitchen-quartzite', bays=3):
    """Oak sideboard on a recessed plinth: fluted doors with fine gaps and small brass pulls under a stone top."""
    x0, y0, x1, y1 = box_m(*rect_ft)
    z = floor * H + 0.009
    yaw = {'north': -pi / 2, 'south': pi / 2, 'west': 0.0, 'east': pi}[front]
    along_y = front in ('north', 'south')
    w, d = (y1 - y0, x1 - x0) if along_y else (x1 - x0, y1 - y0)
    f = Frame(k, (0.5 * (x0 + x1), 0.5 * (y0 + y1)), yaw, z, floor, ident)
    f.box(0, -0.02, 0.05, (w - 0.08, d - 0.08, 0.10), DARK)
    f.named_box(ident, 0, -0.012, 0.44, (w, d - 0.024, 0.68), TEAK)
    bw = (w - 0.036) / bays
    door = form(k, fluted_mesh, bw - 0.006, 0.63, 0.014, 0.026)
    for i in range(bays):
        u = -w / 2 + 0.018 + (i + 0.5) * bw
        f.mesh(door, u, d / 2 - 0.0245, 0.125, TEAK)
        f.box(u + (bw / 2 - 0.05) * (1 if i < bays - 1 else -1), d / 2 + 0.002, 0.60, (0.012, 0.022, 0.12), BRASS, 'detail')
    f.box(0, 0.0, 0.795, (w + 0.024, d + 0.012, 0.030), top)
    _register_furniture_box(k, x0, y0, x1, y1, floor, room, 'console', ident)
    return z + 0.81


def _lamp(k, x, y, z, floor, owner, body=PEACOCK, power=8.0):
    """Turned ceramic table lamp with a tapered linen shade."""
    _lathe(k, (x, y, z), [(0, 0), (0.060, 0), (0.062, 0.018), (0.088, 0.070), (0.092, 0.120), (0.070, 0.175), (0.030, 0.215), (0.026, 0.24), (0, 0.24)], body, floor, 'fixture', 28, owner)
    k.node(k.cyl, BRASS, (x, y, z + 0.265), (0.010, 0.010, 0.060), floor=floor, role='fixture', owner=owner)
    _lathe(k, (x, y, z), [(0.150, 0.285), (0.154, 0.285), (0.112, 0.475), (0.108, 0.475), (0.150, 0.285)], 't12_private_shade', floor, 'fixture', 32, owner)
    k.light((x, y, z + 0.37), power, '#ffe8c4', 'lamp')


def _monitor(k, f, u, v, z, w=0.60, h=0.35):
    """Thin display on a weighted stand; the screen faces +v."""
    f.box(u, v - 0.02, z + 0.006, (0.22, 0.17, 0.012), IRON, 'detail')
    f.box(u, v - 0.045, z + 0.14, (0.045, 0.018, 0.27), IRON, 'detail')
    f.box(u, v - 0.018, z + 0.135 + h / 2, (w, 0.036, h), IRON, 'detail')
    f.box(u, v + 0.0012, z + 0.138 + h / 2, (w - 0.018, 0.0024, h - 0.024), 'va-monitor-screen', 'detail')


def _task_chair(k, x, y, yaw, z, floor, owner):
    """Upholstered task chair on a five-star base; local +Y faces the desk."""
    f = Frame(k, (x, y), yaw, z, floor, owner)
    for i in range(5):
        a = 2 * pi * i / 5 + 0.3
        f.rod(0, 0, 0.085, 0.27 * cos(a), 0.27 * sin(a), 0.055, 0.014, IRON)
        f.cyl(0.27 * cos(a), 0.27 * sin(a), 0.026, 0.024, 0.052, IRON)
    f.cyl(0, 0, 0.245, 0.022, 0.34, IRON)
    f.box(0, 0, 0.415, (0.24, 0.20, 0.022), IRON)
    f.mesh(form(k, cushion_mesh, 0.018, 5.0, (0.48, 0.46, 0.085)), 0, 0.0, 0.468, 'vt3-fab-olive')
    f.mesh(form(k, cushion_mesh, 0.020, 6.0, (0.44, 0.46, 0.075)), 0, -0.235, 0.80, 'vt3-fab-olive', tilt=pi / 2 - 0.10)
    f.rod(0, -0.12, 0.415, 0, -0.262, 0.62, 0.016, IRON)
    for su in (-1, 1):
        f.rod(su * 0.24, -0.05, 0.44, su * 0.27, -0.05, 0.64, 0.010, IRON)
        f.rbox(su * 0.27, 0.02, 0.655, (0.05, 0.24, 0.028), DARK, r=0.010)


def _shaker_run(k, bounds, face, bays, z0, z1, owner, tag, mat='vt3-wood-cabinet', reveal='vt3-wood-groove', drawers=(), floor=0, tall=False):
    """Framed doors standing 18 mm proud of a dark carcass, with true 3 mm gaps and bar pulls."""
    x0, y0, x1, y1 = bounds
    yaw = {'west': 0.0, 'south': pi / 2, 'east': pi, 'north': -pi / 2}[face]
    along_y = face in ('north', 'south')
    w, d = (y1 - y0, x1 - x0) if along_y else (x1 - x0, y1 - y0)
    f = Frame(k, (0.5 * (x0 + x1), 0.5 * (y0 + y1)), yaw, 0.0, floor, owner)
    pitch = w / bays
    f.box(0.0, d / 2 - 0.004, 0.5 * (z0 + z1), (w - 0.010, 0.012, z1 - z0 - 0.006), reveal)
    for i in range(bays):
        u = -w / 2 + (i + 0.5) * pitch
        leaf = pitch - 0.003
        cuts = [(z0 + 0.0015, z1 - 0.0015)] if i not in drawers else [(z0 + 0.0015, z0 + (z1 - z0) * 0.40), (z0 + (z1 - z0) * 0.40 + 0.003, z0 + (z1 - z0) * 0.72), (z0 + (z1 - z0) * 0.72 + 0.003, z1 - 0.0015)]
        for j, (a, b) in enumerate(cuts):
            f.named_box(f'{owner}/{tag}-front-{i}-{j}', u, d / 2 + 0.006, 0.5 * (a + b), (leaf, 0.012, b - a), mat)
            rail = 0.055 if len(cuts) == 1 else 0.032
            for su in (-1, 1):
                f.box(u + su * (leaf - rail) / 2, d / 2 + 0.017, 0.5 * (a + b), (rail, 0.010, b - a), mat)
                f.box(u, d / 2 + 0.017, (b - rail / 2) if su > 0 else (a + rail / 2), (leaf - 2 * rail, 0.010, rail), mat)
            if tall:
                # A lock rail at hip height and a long vertical pull on the meeting stile
                f.box(u, d / 2 + 0.017, a + 0.86, (leaf - 2 * rail, 0.010, rail), mat)
                uh = u + (leaf / 2 - rail / 2) * (1 if i % 2 == 0 and i < bays - 1 else -1)
                f.box(uh, d / 2 + 0.036, a + 1.12, (0.011, 0.011, 0.36), BRASS, 'detail')
                for dz in (-0.15, 0.15):
                    f.box(uh, d / 2 + 0.024, a + 1.12 + dz, (0.009, 0.014, 0.009), BRASS, 'detail')
                continue
            zk = (a + 0.045 if z0 > 1.2 else b - 0.045) if len(cuts) == 1 else 0.5 * (a + b)   # wall units open from below
            f.box(u, d / 2 + 0.034, zk, (0.17, 0.010, 0.010), BRASS, 'detail')
            for su in (-1, 1):
                f.box(u + su * 0.065, d / 2 + 0.024, zk, (0.010, 0.014, 0.010), BRASS, 'detail')


def _wardrobe(k, rect_ft, face, bays, floor, H, room, ident, height=2.30):
    """Built-in wardrobe: recessed plinth, oak carcass, framed doors with brass pulls and a slim cornice."""
    x0, y0, x1, y1 = box_m(*rect_ft)
    z = floor * H + 0.009
    k.rect((x0 + 0.03, y0 + 0.03, z, x1 - 0.03, y1 - 0.03, z + 0.08), DARK, floor, 'furniture', f'{ident}-plinth', room)
    k.rect((x0, y0, z + 0.08, x1, y1, z + height - 0.05), TEAK, floor, 'furniture', ident, room)
    _shaker_run(k, (x0, y0, x1, y1), face, bays, z + 0.083, z + height - 0.053, room, ident.split('/')[-1], mat=TEAK, reveal=DARK, floor=floor, tall=True)
    k.rect((x0 - 0.022, y0 - 0.022, z + height - 0.05, x1 + 0.022, y1 + 0.022, z + height), TEAK, floor, 'furniture', f'{ident}-cornice', room)
    _register_furniture_box(k, x0, y0, x1, y1, floor, room, 'wardrobe', ident)


def build_vt_p3_lift(k: SceneKit, scene: dict, H: float) -> None:
    """Build a 100% openable & travelable 3-floor wheelchair/stretcher Residential Lift inside x=[16..22.75'], y=[33..40']:
    - 950 mm x 2.24 m clear landing portal on Floors 0, 1, 2 (whitewashed transom above z=2.24m)
    - Center-opening brushed-steel automatic sliding landing doors on every floor (slide cleanly into jamb pockets!)
    - Digital illuminated floor indicator header + backlit antique-brass call button console on every landing
    - Moving luxury Burma-teak, Makrana marble & antique-brass elevator cabin starting on Ground Floor (z=0),
      wired into `scene['lift_model']` so LiftController opens doors and smoothly rides visitors across Floors 0/1/2!"""
    scene['materials']['vt3-lift-steel'] = dict(color='#cbc9c2', kind='brushed', params=[0.30], roughness=0.28, metallic=0.68, normal=0.08)
    scene['materials']['vt3-lift-jamb'] = dict(color='#7d654c', roughness=0.34, metallic=0.45)
    scene['materials']['vt3-lift-display'] = dict(color='#ffdf9e', roughness=0.20, emission=0.85)

    lx0, ly0, lx1, ly1 = box_m(*LIFT_SHAFT_FT)
    dx_wall = local_m(19.0, 33.0)[0]  # North shaft face X_m (facing +X North into Lift Foyer!)
    dy0, dy1 = sorted((local_m(LIFT_DOOR_FT[0], 33.0)[1], local_m(LIFT_DOOR_FT[1], 33.0)[1]))
    d_mid = 0.5 * (dy0 + dy1)
    door_h = 2.24
    slide_dist = round(0.5 * (dy1 - dy0) - 0.006, 3)  # leaves park fully inside the shaft, clear of its side walls

    # Solid lift pit floor below Ground Floor shaft so the shaft is cleanly sealed at the bottom
    k.rect((lx0 + 0.04, ly0 + 0.04, -0.18, lx1 - 0.04, ly1 - 0.04, -0.02), 't12-limestone', 0, 'floor', 'lift-shaft/pit-floor', 'lift')

    floor_labels = (
        (0, 'G', 'Ground · Living & Master'),
        (1, '1', 'First · Home ICU Hall'),
        (2, '2', 'Second · Studio & Roof'),
    )
    lift_floors: list[dict] = []

    for f_idx, code, fl_label in floor_labels:
        z0 = f_idx * H
        owner = f'lift-f{f_idx}'
        # Solid whitewashed wall transom closing the North shaft wall cleanly above the 2.24 m portal
        k.rect((dx_wall - 0.06, dy0 - 0.02, z0 + door_h + 0.04, dx_wall + 0.06, dy1 + 0.02, z0 + H),
               't12-whitewash', f_idx, 'wall', f'{owner}/transom-wall', owner)
        # Surrounding honed-bronze elevator portal architraves on foyer face (clear of internal sliding door pocket!)
        k.rect((dx_wall + 0.004, dy0 - 0.13, z0, dx_wall + 0.105, dy0, z0 + door_h + 0.16), 'vt3-lift-jamb', f_idx, 'door-portal', f'{owner}/jamb-e', owner)
        k.rect((dx_wall + 0.004, dy1, z0, dx_wall + 0.105, dy1 + 0.13, z0 + door_h + 0.16), 'vt3-lift-jamb', f_idx, 'door-portal', f'{owner}/jamb-w', owner)
        k.rect((dx_wall - 0.075, dy0 - 0.13, z0 + door_h, dx_wall + 0.110, dy1 + 0.13, z0 + door_h + 0.24), 'vt3-lift-jamb', f_idx, 'door-portal', f'{owner}/header', owner)
        # Flush brushed-steel threshold sill plate (4mm running gap clear of moving cabin floor!)
        k.rect((dx_wall - 0.044, dy0 - 0.04, z0 + 0.002, dx_wall + 0.112, dy1 + 0.04, z0 + 0.018), 'vt3-lift-steel', f_idx, 'threshold', f'{owner}/sill', owner)

        # Moving center-opening twin brushed-steel landing door leaves (park fully behind the shaft piers)
        left_ids: list[str] = []
        right_ids: list[str] = []
        for side_tag, y_lo, y_hi, id_list in (
            ('e', dy0 - 0.018, d_mid, left_ids),     # 18 mm laps behind the jamb leave no light slit
            ('w', d_mid, dy1 + 0.018, right_ids),
        ):
            y_v = 0.5 * (max(y_lo, dy0) + min(y_hi, dy1))
            leaf_id = f'{owner}/leaf-{side_tag}'
            vf_id = f'{owner}/vision-frame-{side_tag}'
            vg_id = f'{owner}/vision-glass-{side_tag}'
            k.rect((dx_wall - 0.040, y_lo, z0 + 0.018, dx_wall - 0.004, y_hi, z0 + door_h - 0.004), 'vt3-lift-steel', f_idx, 'door', leaf_id, owner)
            k.rect((dx_wall - 0.004, y_v - 0.056, z0 + 0.96, dx_wall + 0.002, y_v + 0.056, z0 + 1.96), MAT_BRASS_ANTIQUE, f_idx, 'door', vf_id, owner)
            k.rect((dx_wall - 0.001, y_v - 0.042, z0 + 0.98, dx_wall + 0.004, y_v + 0.042, z0 + 1.94), 't9-clear-glass', f_idx, 'glass', vg_id, owner)
            id_list.extend([leaf_id, vf_id, vg_id])
        seam_id = f'{owner}/center-seam'
        k.rect((dx_wall - 0.004, d_mid - 0.004, z0 + 0.018, dx_wall + 0.003, d_mid + 0.004, z0 + door_h - 0.004), IRON, f_idx, 'door', seam_id, owner)
        left_ids.append(seam_id)

        # Illuminated floor-indicator transom panel + antique-brass call button plate on East landing pier
        k.rect((dx_wall + 0.105, d_mid - 0.17, z0 + door_h + 0.045, dx_wall + 0.120, d_mid + 0.17, z0 + door_h + 0.175), IRON, f_idx, 'detail', f'{owner}/indicator-bezel', owner)
        k.rect((dx_wall + 0.118, d_mid - 0.12, z0 + door_h + 0.070, dx_wall + 0.124, d_mid + 0.12, z0 + door_h + 0.150), 'vt3-lift-display', f_idx, 'cove', f'{owner}/indicator-glow', owner)
        cy_btn = dy0 - 0.24
        k.rect((dx_wall + 0.060, cy_btn - 0.045, z0 + 0.98, dx_wall + 0.080, cy_btn + 0.045, z0 + 1.24), MAT_BRASS_ANTIQUE, f_idx, 'detail', f'{owner}/call-plate', owner)
        for bz in (1.06, 1.15):
            k.node(k.cyl, 'vt3-lift-display', (dx_wall + 0.082, cy_btn, z0 + bz), (0.016, 0.016, 0.008), (0.0, pi / 2.0, 0.0), floor=f_idx, role='cove', owner=owner)
        add_recessed_downlights(k, [(dx_wall + 0.55, d_mid)], z0 + H - LIGHT, floor=f_idx, power=12.0, owner=f'{owner}/light')

        lift_floors.append({
            'floor': f_idx,
            'code': code,
            'label': fl_label,
            'z': round(z0, 4),
            'doorStart': [round(dx_wall, 4), round(dy0, 4), round(z0, 4)],
            'doorAxis': [0, 1, 0],
            'doorWidth': round(dy1 - dy0, 4),
            'doorHeight': door_h,
            'leftIds': left_ids,
            'rightIds': right_ids,
            'slideDist': slide_dist,
        })

    # Moving luxury Burma-teak, Makrana marble & antique-brass elevator cabin starting on Ground Floor (z = 0.0)!
    # ALL cabin nodes are animated vertically as one rigid assembly (including solid walkable floor!) by LiftController.
    cab_start = len(k.nodes)
    z_cab = 0.0
    cx0 = lx0 + 0.14
    cx1 = dx_wall - 0.085  # clean running clearance behind the sliding landing doors & wall cavity!
    cy0 = ly0 + 0.14
    cy1 = ly1 - 0.14
    cab_h = 2.34
    # Walkable Makrana marble cabin floor (bridging cleanly up to 4mm behind landing sill!)
    k.rect((cx0, cy0, z_cab - 0.04, dx_wall - 0.048, cy1, z_cab + 0.020), 't12-makrana', 0, 'floor', 'lift-cabin/floor', 'lift-cabin')
    # Solid Burma-teak interior cabin back (South), East & West walls + front return piers framing the 950 mm entry
    k.rect((cx0, cy0, z_cab + 0.02, cx0 + 0.055, cy1, z_cab + cab_h), TEAK, 0, 'wall', 'lift-cabin/wall-s', 'lift-cabin')
    k.rect((cx0, cy0, z_cab + 0.02, cx1, cy0 + 0.055, z_cab + cab_h), TEAK, 0, 'wall', 'lift-cabin/wall-e', 'lift-cabin')
    k.rect((cx0, cy1 - 0.055, z_cab + 0.02, cx1, cy1, z_cab + cab_h), TEAK, 0, 'wall', 'lift-cabin/wall-w', 'lift-cabin')
    k.rect((cx1 - 0.055, cy0, z_cab + 0.02, cx1, dy0 + 0.01, z_cab + cab_h), TEAK, 0, 'wall', 'lift-cabin/front-e', 'lift-cabin')
    k.rect((cx1 - 0.055, dy1 - 0.01, z_cab + 0.02, cx1, cy1, z_cab + cab_h), TEAK, 0, 'wall', 'lift-cabin/front-w', 'lift-cabin')
    # Backlit warm interior mirror panel on South rear cabin wall + 3-sided antique-brass handrails
    k.rect((cx0 + 0.055, d_mid - 0.42, z_cab + 1.05, cx0 + 0.072, d_mid + 0.42, z_cab + 2.08), 'va-mirror', 0, 'detail', 'lift-cabin/mirror', 'lift-cabin')
    k.rect((cx0 + 0.06, cy0 + 0.14, z_cab + 0.88, cx0 + 0.10, cy1 - 0.14, z_cab + 0.92), MAT_BRASS_ANTIQUE, 0, 'detail', 'lift-cabin/rail-s', 'lift-cabin')
    k.rect((cx0 + 0.14, cy0 + 0.06, z_cab + 0.88, cx1 - 0.12, cy0 + 0.10, z_cab + 0.92), MAT_BRASS_ANTIQUE, 0, 'detail', 'lift-cabin/rail-e', 'lift-cabin')
    k.rect((cx0 + 0.14, cy1 - 0.10, z_cab + 0.88, cx1 - 0.12, cy1 - 0.06, z_cab + 0.92), MAT_BRASS_ANTIQUE, 0, 'detail', 'lift-cabin/rail-w', 'lift-cabin')
    # Interior antique-brass floor-button control panel on East cabin wall (G / 1 / 2 glowing buttons!)
    k.rect((cx1 - 0.36, cy0 + 0.055, z_cab + 0.96, cx1 - 0.22, cy0 + 0.075, z_cab + 1.38), MAT_BRASS_ANTIQUE, 0, 'detail', 'lift-cabin/cop-plate', 'lift-cabin')
    for bi, bz in enumerate((1.06, 1.17, 1.28)):
        k.rect((cx1 - 0.31, cy0 + 0.073, z_cab + bz - 0.022, cx1 - 0.27, cy0 + 0.082, z_cab + bz + 0.022), 'vt3-lift-display', 0, 'cove', f'lift-cabin/cop-btn-{bi}', 'lift-cabin')
    # Solid cabin roof & glowing ceiling light panel
    k.rect((cx0, cy0, z_cab + cab_h, cx1, cy1, z_cab + cab_h + 0.08), 't12-coping', 0, 'ceiling', 'lift-cabin/roof', 'lift-cabin')
    k.rect((cx0 + 0.18, cy0 + 0.18, z_cab + cab_h - 0.025, cx1 - 0.18, cy1 - 0.18, z_cab + cab_h), 'cove_led_warm', 0, 'cove', 'lift-cabin/ceiling-led', 'lift-cabin')

    cabin_ids = [n['id'] for n in k.nodes[cab_start:]]
    scene['lift_model'] = {
        'id': 'vt3-lift',
        'label': 'Residential lift',
        'initialFloor': 0,
        'speed': 1.55,
        'shaftBounds': [round(cx0 + 0.06, 4), round(cy0 + 0.06, 4), round(dx_wall - 0.045, 4), round(cy1 - 0.06, 4)],
        'cabin': {'baseZ': 0.0, 'ids': cabin_ids},
        'floors': lift_floors,
    }


def build_atrium_and_skylight_vt_p3(k: SceneKit, H: float) -> None:
    """Build F1 glass-and-teak balustrades around the Double-Height Dining Atrium, 3-ring brass
    chandelier, and F2 raised louvered glazed outdoor sunroof."""
    ax0, ay0, ax1, ay1 = ATRIUM_VOID_FT
    for tag, pa, pb_guard, pb_fascia in (
        ('west-atrium', (ax0, ay1), (ax0, ay0), (ax0, ay0)),
        ('north-atrium', (ax0, ay0), (ax1, ay0), (ax1, ay0)),
        ('east-atrium', (ax1, ay0), (ax1, ay1 - 0.25), (ax1, ay1)),
    ):
        _build_glass_teak_balustrade(k, pa, pb_guard, H, 1, f'vt3-atrium-guard-{tag}', 'u_open_to_below')
        line = LineString([local_m(*pa), local_m(*pb_fascia)])
        k.poly_mesh(line.buffer(0.024, cap_style=2, join_style=2), H - 0.185, H + 0.004, TEAK, 1, 'fascia', f'vt3-atrium-fascia-{tag}', 'u_open_to_below')

    cx, cy = local_m(0.5 * (ax0 + ax1), 0.5 * (ay0 + ay1))
    z_ceil = 2 * H + 0.35
    k.node(k.cyl, BRASS, (cx, cy, z_ceil - 0.02), (0.24, 0.24, 0.04), floor=1, role='fixture', owner='dining_hall/chandelier')
    for ri, (rad, z_ring) in enumerate(((0.56, 4.72), (0.40, 4.15), (0.25, 3.62))):
        ring_mesh = trimesh.creation.torus(major_radius=rad, minor_radius=0.014, major_sections=36, minor_sections=12)
        k.node(k.asset(ring_mesh, smooth=True), BRASS, (cx, cy, z_ring), floor=1, role='fixture', owner='dining_hall/chandelier')
        glow_mesh = trimesh.creation.torus(major_radius=rad, minor_radius=0.008, major_sections=32, minor_sections=8)
        k.node(k.asset(glow_mesh, smooth=True), 'cove_led_warm', (cx, cy, z_ring - 0.012), floor=1, role='cove', owner='dining_hall/chandelier')
        for si in range(3):
            ang = si * 2 * pi / 3 + ri * 0.5
            _beam_owned(k, (cx + rad * cos(ang), cy + rad * sin(ang), z_ring + 0.01),
                        (cx + 0.15 * cos(ang), cy + 0.15 * sin(ang), z_ceil - 0.02),
                        0.004, BRASS, 1, 'fixture', 'dining_hall/chandelier')
    k.light((cx, cy, 3.60), 32.0, '#ffebd0', 'pendant')
    k.light((cx, cy, 4.90), 24.0, '#fff2df', 'pendant')

    # Raised louvered outdoor sunroof covering SUNROOF_VOID_FT
    z2 = 2 * H
    curb_h = 0.42
    roof_z = z2 + curb_h + 0.06
    sx0, sy0, sx1, sy1 = SUNROOF_VOID_FT
    sky_poly = box(*box_m(sx0 + 0.25, sy0 + 0.25, sx1 - 0.08, sy1 - 0.25))
    k.poly_mesh(sky_poly.buffer(0.08, join_style=2).difference(sky_poly.buffer(-0.07, join_style=2)),
                z2, z2 + curb_h, 't12-limestone', 2, 'parapet', 'vt3-skylight-curb', 's_raised_rooflight')
    k.poly_mesh(sky_poly.buffer(0.11, join_style=2).difference(sky_poly.buffer(-0.08, join_style=2)),
                z2 + curb_h, z2 + curb_h + 0.055, 't12-coping', 2, 'coping', 'vt3-skylight-frame', 's_raised_rooflight')
    k.poly_mesh(sky_poly, roof_z, roof_z + 0.024, 'va-skylight-glass', 2, 'pergola-glass', 'vt3-skylight-glass', 's_raised_rooflight')
    lx0, ly0, lx1, ly1 = box_m(sx0 + 0.28, sy0 + 0.28, sx1 - 0.12, sy1 - 0.30)
    n_l = max(12, int(round((lx1 - lx0) / 0.24)))
    for li in range(n_l):
        fx = lx0 + (li + 0.5) * (lx1 - lx0) / n_l
        k.rect((fx - 0.018, ly0, roof_z - 0.095, fx + 0.018, ly1, roof_z - 0.012), TEAK, 2, 'pergola', owner='s_raised_rooflight')
    _build_glass_teak_balustrade(k, (sx1, sy0), (sx1, sy1 - 0.25), z2 + curb_h, 2, 'vt3-sky-guard-east', 's_raised_rooflight')


def _build_vt_p3_kitchen_and_store(k: SceneKit, scene: dict, H: float) -> None:
    """Widened 156 sq ft Open SE Modular Kitchen (`x=34..47', y=20..32'`, seamlessly connected to
    Double-Height Dining & Living Hall!) with Dark Olive-Green Granite platform, warm aesthetic
    fluted-wood lower cupboards, 3-stool cantilevered breakfast island, + Expanded 52 sq ft Store Room & Wash."""
    scene['materials']['vt3-olive-granite'] = dict(
        kind='stone', color='#243127', alt='#37473a', roughness=0.20,
        clearcoat=0.34, clearcoat_roughness=0.14, normal=0.06, tile_m=[1.4, 1.4], seed=709,
    )
    scene['materials']['vt3-wood-cabinet'] = dict(
        kind='wood', color='#875c3a', alt='#684327', roughness=0.40,
        normal=0.12, tile_m=[0.95, 0.95], seed=713,
    )
    scene['materials']['vt3-wood-groove'] = dict(color='#53341d', roughness=0.52)
    scene['materials']['vt3-upper-cab'] = dict(color='#ebe5d8', roughness=0.46)

    owner = 'kitchen/modular-kitchen'

    # 1. L-shaped East + North perimeter counters with aesthetic warm fluted-wood lower cupboards & Dark Olive-Green Granite platform
    for (x0_ft, y0_ft, x1_ft, y1_ft, tag, face) in (
        (44.6, 20.3, 46.85, 29.2, 'east-run', 'west'),
        (35.8, 20.2, 44.6, 22.3, 'north-run', 'south'),
    ):
        cx0, cy0, cx1, cy1 = box_m(x0_ft, y0_ft, x1_ft, y1_ft)
        # Recessed dark toe-kick plinth + warm floor-wash LED strip
        k.rect((cx0 + 0.04, cy0 + 0.04, 0.008, cx1 - 0.04, cy1 - 0.04, 0.095), DARK, 0, 'furniture', owner=owner)
        k.rect((cx0 + 0.06, cy0 + 0.06, 0.088, cx1 - 0.06, cy1 - 0.06, 0.098), 'cove_led_warm', 0, 'cove', owner=owner)
        # Warm wooden lower cupboard carcass
        k.rect((cx0, cy0, 0.095, cx1, cy1, 0.825), 'vt3-wood-cabinet', 0, 'furniture', f'{owner}/{tag}-base', owner)
        # Framed doors, one bay of drawers beside the hob, slim brass bar pulls
        _shaker_run(k, (cx0, cy0, cx1, cy1), face, 5 if face == 'west' else 4, 0.100, 0.812, owner, tag, drawers=(1,))
        # Thick polished Dark Olive-Green Granite platform countertop + matching stone upstand
        k.rect((cx0 - (0.034 if face == 'south' else 0.0), cy0, 0.825, cx1, cy1 + (0.034 if face == 'west' else 0.0), 0.870), 'vt3-olive-granite', 0, 'furniture', f'{owner}/{tag}-top', owner)
        _register_furniture_box(k, cx0, cy0, cx1, cy1, 0, 'kitchen', 'kitchen-counter', f'{owner}/{tag}')

    # Sleek upper wall cabinets on North-West kitchen wall pier (`x=35.8..39.8'`, strictly clear of Car Porch window `40.2..45.6'`)
    uc0, ucy0, uc1, ucy1 = box_m(35.8, 20.22, 39.8, 21.35)
    k.rect((uc0, ucy0, 1.56, uc1, ucy1, 2.38), 'vt3-upper-cab', 0, 'furniture', f'{owner}/upper-nw', owner)
    _shaker_run(k, (uc0, ucy0, uc1, ucy1), 'south', 3, 1.56, 2.377, owner, 'upper', mat='vt3-upper-cab')
    k.rect((uc0 - 0.004, ucy0 + 0.004, 1.538, uc1 - 0.004, ucy1 - 0.004, 1.560), 'vt3-wood-cabinet', 0, 'detail', owner=owner)
    k.rect((uc0 + 0.06, ucy0 + 0.06, 1.532, uc1 - 0.06, ucy1 - 0.06, 1.539), 'cove_led_warm', 0, 'cove', owner=owner)

    # Undermount stainless sink + brushed-brass gooseneck faucet on North run (`x=42.6'`) + 4-burner hob & sculptural chimney on East run
    skx, sky = local_m(42.6, 21.25)
    k.rect((skx - 0.22, sky - 0.34, 0.865, skx + 0.22, sky + 0.34, 0.880), STEEL, 0, 'detail', f'{owner}/sink', owner)
    _beam_owned(k, (skx + 0.24, sky, 0.870), (skx + 0.24, sky, 1.18), 0.014, BRASS, 0, 'detail', owner)
    _beam_owned(k, (skx + 0.24, sky, 1.18), (skx + 0.06, sky, 1.14), 0.012, BRASS, 0, 'detail', owner)
    hx0, hy0, hx1, hy1 = box_m(44.95, 25.1, 46.55, 27.7)
    k.rect((hx0, hy0, 0.870, hx1, hy1, 0.890), 'blackglass', 0, 'detail', f'{owner}/hob', owner)
    k.rect((hx0 + 0.04, hy0 - 0.04, 1.84, hx1 + 0.04, hy1 + 0.04, 2.02), GRAPHITE, 0, 'fixture', f'{owner}/chimney', owner)
    k.rect((hx0 + 0.04, hy0 - 0.04, 1.832, hx1 + 0.04, hy1 + 0.04, 1.844), BRASS, 0, 'detail', owner=owner)
    k.rect((hx0 + 0.22, hy0 - 0.04, 2.02, hx1 - 0.04, hy1 - 0.14, H - CEIL + 0.004), GRAPHITE, 0, 'fixture', owner=owner)

    # 2. Showstopper Open Breakfast & Serving Island (`x=36.0..39.8', y=24.4..28.8'`) connecting Kitchen to Dining & Living!
    #    Warm aesthetic fluted-wood lower cupboard + cantilevered Dark Olive-Green Granite counter overhang + 3 teak bar stools!
    ix0, iy0, ix1, iy1 = box_m(36.7, 24.5, 39.8, 28.7)
    k.rect((ix0 + 0.04, iy0 + 0.04, 0.008, ix1 - 0.04, iy1 - 0.04, 0.097), DARK, 0, 'furniture', owner=owner)
    k.rect((ix0 + 0.06, iy0 + 0.06, 0.088, ix1 - 0.06, iy1 - 0.06, 0.098), 'cove_led_warm', 0, 'cove', owner=owner)
    k.rect((ix0, iy0, 0.095, ix1, iy1, 0.825), 'vt3-wood-cabinet', 0, 'furniture', f'{owner}/prep-island-base', owner)
    # Half-round flutes on the dining side; framed doors on the cook's side
    isl = Frame(k, (0.5 * (ix0 + ix1), iy1), 0.0, 0.0, 0, owner)
    isl.mesh(form(k, fluted_mesh, ix1 - ix0, 0.715, 0.020, 0.036), 0, -0.001, 0.105, 'vt3-wood-cabinet', name=f'{owner}/prep-island-flutes')
    _shaker_run(k, (ix0, iy0, ix1, iy1), 'east', 3, 0.100, 0.812, owner, 'prep-island')
    # Cantilevered Dark Olive-Green Granite Island Top (`x=35.8..39.9'` -> 0.28 m West breakfast bar overhang toward Dining!)
    itx0, ity0, itx1, ity1 = box_m(35.8, 24.4, 39.9, 28.8)
    k.rect((itx0, ity0, 0.825, itx1, ity1, 0.875), 'vt3-olive-granite', 0, 'furniture', f'{owner}/prep-island-top', owner)
    _register_furniture_box(k, itx0, ity0, itx1, ity1, 0, 'kitchen', 'kitchen-counter', f'{owner}/prep-island')
    # 3 Warm Teak & Ivory-Linen Breakfast Bar Stools tucked cleanly on the Dining side (`x=35.3'`)
    for sy_ft in (25.25, 26.60, 27.95):
        bsx, bsy = local_m(35.35, sy_ft)
        k.node(k.cyl, CREAM, (bsx, bsy, 0.61), (0.175, 0.175, 0.055), floor=0, role='furniture', owner=owner)
        k.node(k.cyl, TEAK, (bsx, bsy, 0.575), (0.165, 0.165, 0.022), floor=0, role='furniture', owner=owner)
        for lx_o in (-0.11, 0.11):
            for ly_o in (-0.11, 0.11):
                k.rect((bsx + lx_o - 0.014, bsy + ly_o - 0.014, 0.01, bsx + lx_o + 0.014, bsy + ly_o + 0.014, 0.575), DARK, 0, 'furniture', owner=owner)
        k.rect((bsx - 0.11, bsy - 0.11, 0.21, bsx + 0.11, bsy + 0.11, 0.228), BRASS, 0, 'detail', owner=owner)
    # Sculptural linear brushed-brass pendant lamp suspended over the Open Kitchen Island!
    icx, icy = 0.5 * (itx0 + itx1), 0.5 * (ity0 + ity1)
    k.rect((icx - 0.44, icy - 0.022, 2.02, icx + 0.44, icy + 0.022, 2.055), BRASS, 0, 'fixture', f'{owner}/island-pendant', owner)
    k.rect((icx - 0.42, icy - 0.014, 2.008, icx + 0.42, icy + 0.014, 2.022), 'cove_led_warm', 0, 'cove', owner=owner)
    for rx in (icx - 0.30, icx + 0.30):
        _beam_owned(k, (rx, icy, 2.055), (rx, icy, H - CEIL + 0.004), 0.005, BRASS, 0, 'fixture', owner)
    k.light((icx, icy, 1.92), 18.0, '#ffebd0', 'pendant')

    # Stainless fridge framed in matching warm-wood surround along South kitchen wall (wide walkway to Store & Wash doors!)
    fx0, fy0, fx1, fy1 = box_m(40.7, 29.8, 42.5, 31.8)
    k.rect((fx0, fy0, 0.02, fx1, fy1, 1.82), STEEL, 0, 'furniture', f'{owner}/fridge', owner)
    k.rect((fx0, fy0, 1.86, fx1, fy1, 2.34), 'vt3-wood-cabinet', 0, 'furniture', f'{owner}/fridge-loft', owner)
    _register_furniture_box(k, fx0, fy0, fx1, fy1, 0, 'kitchen', 'kitchen-fridge', f'{owner}/fridge')
    add_recessed_downlights(k, [local_m(36.0, 22.8), local_m(40.5, 22.8), local_m(44.2, 24.0), local_m(42.2, 28.0)], H - LIGHT, floor=0, power=14.0, owner='kitchen/lights')

    # EXPANDED 52.0 sq ft Walk-In Pantry & Store Room (x=36.0..42.5', y=32.0..40.0', 6'6" x 8'0"!)
    st_own = 'store/pantry-shelving'
    for tag, (sx0_ft, sy0_ft, sx1_ft, sy1_ft) in (
        ('west-rack', (36.25, 33.0, 37.55, 39.6)),
        ('south-rack', (37.55, 38.3, 42.25, 39.6)),
        ('east-rack', (41.05, 33.4, 42.25, 38.3)),
    ):
        rx0, ry0, rx1, ry1 = box_m(sx0_ft, sy0_ft, sx1_ft, sy1_ft)
        k.rect((rx0, ry0, 0.02, rx1, ry1, 0.78), LACQUER, 0, 'furniture', f'store/{tag}-base', st_own)
        face, bays, front = {'west-rack': ('east', 4, box_m(36.25, 33.0, 37.55, 38.3)), 'south-rack': ('north', 2, box_m(37.55, 38.3, 41.05, 39.6)),
                             'east-rack': ('west', 3, (rx0, ry0, rx1, ry1))}[tag]
        _shaker_run(k, front, face, bays, 0.10, 0.775, st_own, tag, mat=LACQUER, reveal=DARK)
        k.rect((rx0 - 0.034, ry0 - 0.034, 0.78, rx1 + 0.034, ry1 + 0.034, 0.82), 't11-kitchen-quartzite', 0, 'furniture', f'store/{tag}-counter', st_own)
        for sz in (1.22, 1.62, 2.02, 2.40):
            k.rect((rx0 + 0.02, ry0 + 0.02, sz, rx1 - 0.02, ry1 - 0.02, sz + 0.032), TEAK, 0, 'furniture', owner=st_own)
        long_x = rx1 - rx0 >= ry1 - ry0
        n_up = 3 if max(rx1 - rx0, ry1 - ry0) > 1.6 else 2
        for ui in range(n_up):
            t = ui / (n_up - 1)
            if long_x:
                ux = rx0 + 0.02 + t * (rx1 - rx0 - 0.066)
                k.rect((ux, ry0 + 0.025, 0.818, ux + 0.026, ry1 - 0.025, 2.46), TEAK, 0, 'furniture', owner=st_own)
            else:
                uy = ry0 + 0.02 + t * (ry1 - ry0 - 0.066)
                k.rect((rx0 + 0.025, uy, 0.818, rx1 - 0.025, uy + 0.026, 2.46), TEAK, 0, 'furniture', owner=st_own)
        _register_furniture_box(k, rx0, ry0, rx1, ry1, 0, 'store', 'pantry-rack', f'store/{tag}')
    # Provisions: lidded jars in the family glazes, cane baskets, a stack of plates and oil bottles on the counter
    def jar(x_ft, y_ft, z, mat, s=1.0):
        jx, jy = local_m(x_ft, y_ft)
        _lathe(k, (jx, jy, z), [(0, 0), (0.078 * s, 0), (0.088 * s, 0.02 * s), (0.088 * s, 0.15 * s), (0.066 * s, 0.18 * s), (0.066 * s, 0.19 * s), (0, 0.19 * s)], mat, 0, 'decor', 24, st_own)
        k.node(k.cyl, TEAK, (jx, jy, z + 0.200 * s), (0.070 * s, 0.070 * s, 0.022 * s), floor=0, role='decor', owner=st_own)

    def basket(x_ft, y_ft, z, s=1.0):
        jx, jy = local_m(x_ft, y_ft)
        _lathe(k, (jx, jy, z), [(0, 0), (0.105 * s, 0), (0.128 * s, 0.15 * s), (0.134 * s, 0.158 * s), (0.128 * s, 0.166 * s), (0.119 * s, 0.158 * s), (0.098 * s, 0.012), (0, 0.012)], 't12_private_cane', 0, 'decor', 28, st_own)

    lower, middle, upper = 1.252, 1.652, 2.052
    for y_ft, mat in ((33.7, CREAM), (34.4, CHALK), (35.1, SAGE), (35.8, CHALK), (37.0, CREAM), (37.7, SAGE)):
        jar(36.9, y_ft, lower, mat)
    for y_ft, mat, s in ((36.75, CHALK, 0.82), (37.35, PEACOCK, 0.82), (37.95, CHALK, 0.82)):
        jar(36.9, y_ft, middle, mat, s)
    for x_ft, y_ft, z in ((36.9, 33.8, middle), (36.9, 34.9, middle), (36.9, 34.3, upper), (36.9, 37.4, upper), (38.5, 38.95, upper), (40.2, 38.95, middle), (41.65, 35.0, upper), (41.65, 37.2, middle)):
        basket(x_ft, y_ft, z)
    for x_ft, mat in ((38.1, CHALK), (38.8, SAGE), (40.3, CHALK)):
        jar(x_ft, 38.95, lower, mat)
    for y_ft, mat in ((34.2, CREAM), (34.9, CHALK), (36.6, SAGE), (37.3, CREAM)):
        jar(41.65, y_ft, lower, mat)
    px, py = local_m(38.4, 38.95)
    for i in range(6):
        k.node(k.cyl, 't12_shared_porcelain', (px, py, middle + 0.006 + 0.011 * i), (0.125 - 0.002 * (i % 2), 0.125 - 0.002 * (i % 2), 0.008), floor=0, role='decor', owner=st_own)
    for i, (y_ft, mat) in enumerate(((34.0, 't12_private_glaze'), (34.4, 'vt-pot-ochre'), (34.8, 't12_private_glaze'))):
        _lathe(k, (*local_m(36.75, y_ft), 0.82), [(0, 0), (0.036, 0), (0.038, 0.012), (0.038, 0.17), (0.014, 0.215), (0.014, 0.262), (0, 0.262)], mat, 0, 'decor', 20, st_own)
    add_recessed_downlights(k, [local_m(39.25, 36.0)], H - LIGHT, floor=0, power=12.0, owner='store/lights')

    # Wash & Utility (x=42.5..47.0', y=32.0..40.0')
    wm0, wmy0, wm1, wmy1 = box_m(42.8, 37.2, 45.2, 39.6)
    k.rect((wm0, wmy0, 0.02, wm1, wmy1, 0.85), WHITE, 0, 'furniture', 'wash_area/washer', 'wash_area')
    k.node(k.cyl, IRON, (wm1 + 0.01, 0.5 * (wmy0 + wmy1), 0.48), (0.22, 0.22, 0.02), (0.0, pi / 2.0, 0.0), floor=0, role='detail', owner='wash_area')
    _register_furniture_box(k, wm0, wmy0, wm1, wmy1, 0, 'wash_area', 'washer', 'wash_area/washer')


def _build_vt_p3_ne_pooja_mandir(k: SceneKit, scene: dict, H: float) -> None:
    """Build a sacred Vastu-aligned Northeast (Ishanya) Pooja Mandir tucked cleanly at the
    NE corner of the Central Living Hall (`x=31.7..34.85', y=9.15..13.20'`, right between the
    North Raj Niwas Verandah slider corner and the 5'0" Grand East Double Entrance):
    carved Makrana marble altar on East wall facing West (so worshippers face East),
    backlit brass lotus-lattice jaali, glowing halo medallion, turned marble pillars,
    tiered shikhara canopy with brass Kalash finial, hanging temple bells, standing brass
    diya lamp, open carved teak-and-brass south divider screen & woven prayer mat."""
    scene['materials'].setdefault('va-jaali-brass', dict(color='#c79b44', roughness=0.28, metallic=0.82))
    owner = 'living_hall/pooja-mandir'

    # Raised cream Makrana sanctuary floor carpet + inlaid brushed-brass perimeter border
    px0, py0, px1, py1 = box_m(31.75, 9.18, 34.86, 13.15)
    k.rect((px0, py0, 0.002, px1, py1, 0.011), 't12-makrana', 0, 'finish', f'{owner}/marble-floor', owner)
    b_ring = box(px0 + 0.045, py0 + 0.045, px1 - 0.045, py1 - 0.045).difference(box(px0 + 0.067, py0 + 0.067, px1 - 0.067, py1 - 0.067))
    k.poly_mesh(b_ring, 0.011, 0.013, BRASS, 0, 'detail', f'{owner}/brass-inlay', owner)

    # Carved Makrana Marble Mandir against the East sanctuary wall (`x=33.55..34.82', y=9.55..12.80'`)
    ax0, ay0, ax1, ay1 = box_m(33.55, 9.55, 34.82, 12.80)
    cx = 0.5 * (ax0 + ax1)
    k.rect((ax0, ay0, 0.011, ax1, ay1, 0.54), 't12-makrana', 0, 'furniture', f'{owner}/altar-base', owner)
    k.rect((ax0 - 0.02, ay0 - 0.02, 0.54, ax1 + 0.02, ay1 + 0.03, 0.585), 't11-kitchen-quartzite', 0, 'furniture', f'{owner}/altar-top', owner)
    for dx_off in (-0.25, 0.25):
        k.rect((cx + dx_off - 0.09, ay1 + 0.004, 0.34, cx + dx_off + 0.09, ay1 + 0.022, 0.365), BRASS, 0, 'detail', owner=owner)

    # Stepped idol pedestal + backlit warm Makrana stone & 3D crafted brass lotus-lattice jaali
    k.rect((cx - 0.34, ay0 + 0.085, 0.585, cx + 0.34, ay0 + 0.29, 0.72), 't11-kitchen-quartzite', 0, 'furniture', owner=owner)
    k.rect((cx - 0.22, ay0 + 0.095, 0.72, cx + 0.22, ay0 + 0.26, 0.80), BRASS, 0, 'detail', owner=owner)
    k.rect((ax0 + 0.05, ay0 + 0.015, 0.585, ax1 - 0.05, ay0 + 0.042, 2.205), 'cove_led_warm', 0, 'cove', f'{owner}/jaali-glow', owner)
    k.rect((ax0 + 0.04, ay0 + 0.045, 0.585, ax1 - 0.04, ay0 + 0.062, 2.208), 't12-makrana', 0, 'detail', f'{owner}/jaali-back', owner)
    for z_bar in np.linspace(0.72, 2.10, 7):
        k.rect((ax0 + 0.06, ay0 + 0.062, float(z_bar) - 0.008, ax1 - 0.06, ay0 + 0.078, float(z_bar) + 0.008), 'va-jaali-brass', 0, 'detail', owner=owner)
    for x_bar in np.linspace(ax0 + 0.14, ax1 - 0.14, 6):
        k.rect((float(x_bar) - 0.008, ay0 + 0.062, 0.62, float(x_bar) + 0.008, ay0 + 0.078, 2.18), 'va-jaali-brass', 0, 'detail', owner=owner)
    halo = trimesh.creation.torus(major_radius=0.22, minor_radius=0.014, major_sections=32, minor_sections=10)
    k.node(k.asset(halo, smooth=True), 'va-jaali-brass', (cx, ay0 + 0.082, 1.38), rot=(pi / 2, 0, 0), floor=0, role='detail', owner=owner)
    k.node(k.cyl, 'cove_led_warm', (cx, ay0 + 0.070, 1.38), (0.19, 0.19, 0.012), rot=(pi / 2, 0, 0), floor=0, role='cove', owner=owner)

    # Turned Makrana marble pillars, tiered shikhara canopy, brass Kalash finial, hanging temple bells & standing Diya
    for sx in (ax0 + 0.07, ax1 - 0.07):
        k.node(k.cyl, 't12-makrana', (sx, ay1 - 0.06, 1.40), (0.042, 0.042, 1.62), floor=0, role='furniture', owner=owner)
        k.node(k.cyl, BRASS, (sx, ay1 - 0.06, 0.62), (0.052, 0.052, 0.04), floor=0, role='detail', owner=owner)
        k.node(k.cyl, BRASS, (sx, ay1 - 0.06, 2.18), (0.052, 0.052, 0.04), floor=0, role='detail', owner=owner)
    k.rect((ax0 - 0.02, ay0, 2.21, ax1 + 0.02, ay1 + 0.04, 2.30), 't12-makrana', 0, 'furniture', owner=owner)
    k.rect((cx - 0.26, ay0 + 0.06, 2.30, cx + 0.26, ay1 - 0.04, 2.46), 'va-jaali-brass', 0, 'detail', owner=owner)
    _lathe(k, (cx, ay0 + 0.20, 2.46), [(0, 0), (0.06, 0), (0.08, 0.06), (0.04, 0.14), (0.01, 0.22), (0, 0.24)], BRASS, 0, 'detail', 20, owner)
    for bx in (cx - 0.24, cx + 0.24):
        _beam_owned(k, (bx, ay1 - 0.05, 2.21), (bx, ay1 - 0.05, 1.94), 0.005, BRASS, 0, 'detail', owner)
        _lathe(k, (bx, ay1 - 0.05, 1.84), [(0, 0), (0.042, 0.0), (0.028, 0.06), (0.015, 0.10), (0, 0.10)], BRASS, 0, 'detail', 16, owner)
    _lathe(k, (cx, ay0 + 0.32, 0.585), [(0, 0), (0.055, 0), (0.022, 0.08), (0.018, 0.22), (0.065, 0.26), (0, 0.27)], BRASS, 0, 'detail', 18, owner)
    k.node(k.sphere, 'cove_led_warm', (cx, ay0 + 0.32, 0.89), (0.028, 0.028, 0.042), floor=0, role='cove', owner=owner)
    k.light((cx, ay1 + 0.26, 1.70), 14.0, '#ffdfa0', 'lamp')

    # Delicate open carved teak-and-brass architectural screen along South Mandir edge (`y=13.20'`) separating Mandir from East Grand Entry
    sx0, sy0, sx1, sy1 = box_m(33.15, 13.10, 34.86, 13.28)
    k.rect((sx0, sy0, 0.012, sx1, sy1, 0.08), TEAK, 0, 'furniture', f'{owner}/screen-base', owner)
    k.rect((sx0, sy0, 2.38, sx1, sy1, 2.46), TEAK, 0, 'furniture', f'{owner}/screen-top', owner)
    for sy_b in np.linspace(sy0 + 0.03, sy1 - 0.03, 5):
        k.rect((sx0 + 0.01, float(sy_b) - 0.016, 0.08, sx1 - 0.01, float(sy_b) + 0.016, 2.38), TEAK, 0, 'furniture', owner=owner)
    k.rect((sx0 + 0.018, sy0 + 0.06, 0.85, sx1 - 0.018, sy1 - 0.06, 0.88), 'va-jaali-brass', 0, 'detail', owner=owner)
    k.rect((sx0 + 0.018, sy0 + 0.06, 1.72, sx1 - 0.018, sy1 - 0.06, 1.75), 'va-jaali-brass', 0, 'detail', owner=owner)

    # Soft cream-and-gold woven prayer mat right in front of the Mandir
    mx0, my0, mx1, my1 = box_m(32.12, 10.05, 33.46, 12.25)
    k.rect((mx0, my0, 0.012, mx1, my1, 0.021), RUG, 0, 'rug', f'{owner}/prayer-mat', owner)
    _register_furniture_box(k, ax0, ay0, ax1, ay1, 0, 'living_hall', 'mandir', owner)


def furnish_ground_floor_vt_p3(k: SceneKit, scene: dict, b: dict, H: float) -> dict:
    """Furnish Ground Floor: Grand 245 sf NW Separate Formal Drawing Room touching North wall,
    315.25 sf Central Living Hall with sacred NE Pooja Mandir & 5'0" Grand East Double Entry,
    38.25 sf Common Bathroom, 344 sf Very Grand SW Master Suite Wing, 126 sf Double-Height
    Dining Hall, 132 sf SE Kitchen (solid West wall), 52 sf Expanded Store Room & Wash."""
    scene['materials'].update(PRIV_MATERIALS)
    _soft_forms(k)
    relief = _sprigs(k, flat=True)
    bouquet = _sprigs(k, flat=False)

    # 1. Ground Living Hall <-> Raj Niwas Verandah 3-panel ultra-clear glass slider (y=9.0', x=23.8..31.6')
    gvs_x = local_m(G_VERANDAH_SLIDER_SPAN_FT[0], 9.0)[0]
    gvs_y0, gvs_y1 = sorted((local_m(G_VERANDAH_SLIDER_SPAN_FT[0], 9.0)[1], local_m(G_VERANDAH_SLIDER_SPAN_FT[1], 9.0)[1]))
    _build_bypass_4panel_glass_slider(
        k, scene, 'living_verandah_slider', 'x', gvs_x, gvs_y0, gvs_y1, SLIDER_HEIGHT_MM / 1000.0,
        track_sign=-1.0, park_dir=-1.0, park_limit=local_m(31.40, 9.0)[1],
        wall_thickness=0.12, floor=0, z_base=0.0, exterior_trim_sign=1.0, n_panels=3,
    )

    # 2. Completely Separate NW Formal Drawing Room (245.0 sq ft, x=0..17.5', y=0..14' — flush to North wall!)
    #    Direct entry from Covered Entry / Verandah (x=17.5', y=4.6..8.0') + small private door from Central Living Hall (x=17.5', y=10.2..13.2')!
    _sofa(k, (8.2, 2.3), pi / 2.0, 2.55, 0.90, SAGE, (CREAM, ROSE), 0, 'drawing_room', 'drawing_room/sofa')
    add_lounge_chair(k, local_m(3.4, 7.2), -0.45, floor=0, owner='drawing_room/chair-w', z_offset=0.009)
    add_lounge_chair(k, local_m(12.6, 7.2), 0.45, floor=0, owner='drawing_room/chair-e', z_offset=0.009)
    add_coffee_table(k, local_m(8.0, 6.8), radius=0.48, floor=0, owner='drawing_room/coffee-table', z_offset=0.009)
    dr0, dry0, dr1, dry1 = box_m(2.4, 2.0, 13.4, 10.6)
    k.rect((dr0, dry0, 0.009, dr1, dry1, 0.017), RUG, 0, 'rug', 'drawing_room/rug', 'drawing_room')
    _build_ceiling_fan(k, (8.2, 6.8), H - CEIL, 0, 'drawing_room/fan')
    #    Slim Burma-teak & quartzite console + botanical triptych along the solid South Drawing Room wall (`y=14.0'`)
    dz = _console(k, (5.2, 12.45, 11.0, 13.75), 'north', 0, H, 'drawing_room', 'drawing_room/console', bays=4)
    _bouquet(k, bouquet, (*local_m(6.3, 13.05), dz), 'drawing_room/console', size=0.82, floor=0)
    _lamp(k, *local_m(10.1, 13.1), dz, 0, 'drawing_room/console')
    for ti, tx_ft in enumerate((6.4, 8.1, 9.8)):
        add_part2_framed_art(k, relief, tx_ft, 13.803, 1.72, 'south', 0.44, 0.58, (SAGE, ROSE, PEACOCK)[ti], 0, f'drawing_room/art-{ti}')
    _curtains(k, 'north', 0.0, 1.5, 8.1, 0, H, 'drawing_room/north-curtain-w', WHITE, run=(0.19, 8.70))
    _curtains(k, 'north', 0.0, 9.3, 15.9, 0, H, 'drawing_room/north-curtain-e', WHITE, run=(8.70, 17.31))
    _curtains(k, 'west', 0.0, 3.0, 11.0, 0, H, 'drawing_room/west-curtain', PRIV_SAGE, run=(0.64, 13.81))
    add_recessed_downlights(k, [local_m(4.8, 4.5), local_m(12.2, 4.5), local_m(4.8, 10.2), local_m(12.2, 10.2)], H - LIGHT, floor=0, power=14.0, owner='drawing_room/lights')

    # 3. Common Bathroom (`x=0..8.5', y=14.0..18.5'`, 38.25 sq ft — strictly between Drawing Room & Master Suite,
    #    entered directly from Central Living Hall via `powder_room_door` at `x=8.5', y=14.9..17.6'`, wide open entry!)
    _build_luxury_spa_bath(
        k, 0, H, 'powder_room',
        vanity_ft=(5.45, 14.22, 7.85, 15.35),
        shower_ft=(0.25, 14.25, 2.75, 18.25),
        wc_ft=(3.05, 16.55, 4.95, 18.25),
        tub_ft=None,
        mat_ft=(4.8, 15.65, 7.2, 16.95),
        sinks=1,
        wc_wall='south',
        include_linen_tower=False,
        include_shower_bench=False,
    )
    add_recessed_downlights(k, [local_m(4.8, 16.2)], H - LIGHT, floor=0, power=12.0, owner='powder_room/lights')

    # 4. Central Living Hall (307.25 sq ft) + Sacred NE Pooja Mandir + Grand East Double-Door Arrival Foyer!
    _build_vt_p3_ne_pooja_mandir(k, scene, H)
    #    55" OLED TV media console cleanly mounted on the solid Master-Wing East wall (`x=16.0', y=18.8..23.6'`)
    _add_tv_wall_assembly(k, 'west', 16.0, 18.8, 23.6, 0, H, 'living_hall', 'tv-55in', 1.38, 0.78)
    #    Central Living Sofa Suite pulled neatly to `y=12.6..19.2'` so Living -> Dining -> Open Kitchen AND North Verandah slider all have wide aisles!
    _sofa(k, (25.8, 17.9), -pi / 2.0, 2.35, 0.88, CREAM, (PEACOCK, ROSE), 0, 'living_hall', 'living_hall/verandah-sofa')
    add_lounge_chair(k, local_m(22.2, 14.5), -pi / 2.0 + 0.50, floor=0, owner='living_hall/chair-w', z_offset=0.009)
    add_lounge_chair(k, local_m(29.2, 14.5), -pi / 2.0 - 0.50, floor=0, owner='living_hall/chair-e', z_offset=0.009)
    add_coffee_table(k, local_m(25.8, 14.5), radius=0.44, floor=0, owner='living_hall/coffee-table', z_offset=0.009)
    lr0, lry0, lr1, lry1 = box_m(21.0, 12.2, 30.4, 19.4)
    k.rect((lr0, lry0, 0.009, lr1, lry1, 0.017), RUG, 0, 'rug', 'living_hall/rug', 'living_hall')
    _build_ceiling_fan(k, (25.8, 15.0), H - CEIL, 0, 'living_hall/fan')
    #    Welcoming slim console & botanical art in the Common-Bath vestibule (`y=14.0'`, clear wide aisle to `powder_room_door`!)
    vz = _console(k, (11.2, 14.25, 15.6, 15.45), 'south', 0, H, 'living_hall', 'living_hall/vestibule-console')
    _bouquet(k, bouquet, (*local_m(12.2, 14.85), vz), 'living_hall/vestibule-console', size=0.80, floor=0)
    add_part2_framed_art(k, relief, 13.4, 14.197, 1.72, 'north', 0.84, 1.04, PEACOCK, 0, 'living_hall/vestibule-art')
    add_recessed_downlights(k, [local_m(13.0, 16.4), local_m(21.5, 14.5), local_m(26.5, 14.5), local_m(32.8, 16.2), local_m(26.0, 21.0)], H - LIGHT, floor=0, power=14.0, owner='living_hall/lights')

    # 5. Open Connected Double-Height Dining Hall (`x=22..34'`, shifted cleanly NORTH at `y=24.2..27.2'` -> 5'0"+ wide promenade away from stairs!)
    drg0, drgy0, drg1, drgy1 = box_m(23.0, 22.6, 32.0, 28.8)
    k.rect((drg0, drgy0, 0.008, drg1, drgy1, 0.015), 'va-rug-border', 0, 'rug', 'dining_hall/rug-border', 'dining_hall')
    k.rect((drg0 + 0.08, drgy0 + 0.08, 0.010, drg1 - 0.08, drgy1 - 0.08, 0.017), RUG, 0, 'rug', 'dining_hall/rug', 'dining_hall')
    tx0, ty0, tx1, ty1 = box_m(24.5, 24.2, 30.5, 27.2)
    tcx, tcy = 0.5 * (tx0 + tx1), 0.5 * (ty0 + ty1)
    k.rect((tx0, ty0, 0.72, tx1, ty1, 0.768), 't11-kitchen-quartzite', 0, 'furniture', 'dining_hall/table-top', 'dining_hall')
    k.rect((tx0 + 0.05, ty0 + 0.05, 0.675, tx1 - 0.05, ty1 - 0.05, 0.72), TEAK, 0, 'furniture', owner='dining_hall')
    for lx in (tx0 + 0.14, tx1 - 0.14):
        for ly in (ty0 + 0.22, ty1 - 0.22):
            k.rect((lx - 0.032, ly - 0.032, 0.01, lx + 0.032, ly + 0.032, 0.72), DARK, 0, 'furniture', owner='dining_hall')
    _bouquet(k, bouquet, (tcx, tcy, 0.768), 'dining_hall/centerpiece', size=0.88, floor=0)
    # Six curved-back chairs, drawn in so the backs clear the promenade
    for side_x, yaw in ((tx0 - 0.16, -pi / 2), (tx1 + 0.16, pi / 2)):
        for dy_off in (-0.58, 0.0, 0.58):
            dining_chair(k, side_x, tcy + dy_off, yaw, 0, 'dining_hall', z0=0.017)
    _register_furniture_box(k, tx0 - 0.40, ty0 - 0.40, tx1 + 0.40, ty1 + 0.40, 0, 'dining_hall', 'dining-set', 'dining_hall/table')

    # 6. Widened 156 sq ft Open SE Modular Kitchen (Dark Olive Granite + Aesthetic Wood Lower Cupboards) + Expanded 52 sq ft Store Room + Wash
    _build_vt_p3_kitchen_and_store(k, scene, H)

    # 7. VERY GRAND SW Ground Master Suite Wing (352.0 sq ft total: 256 sf Suite + 33 sf Dressing + 63 sf Spa Bath!)
    #    Grand 16' x 16' Master Suite (`x=0..16', y=24..40'`): King bed against East wall facing bright 8' West window
    _add_bed_assembly(k, 9.6, 31.65, 15.78, 37.85, 'east', 0, H, 'master_bedroom')
    _curtains(k, 'west', 0.0, 27.0, 37.0, 0, H, 'master_bedroom/west-curtain', PRIV_SAGE, run=(24.19, 39.36))
    _curtains(k, 'south', 40.0, 3.1, 12.9, 0, H, 'master_bedroom/south-curtain', PRIV_ROSE, run=(0.19, 15.81))
    for ti, ty_ft in enumerate((32.95, 34.75, 36.55)):
        add_part2_framed_art(k, relief, 15.803, ty_ft, 1.88, 'east', 0.46, 0.62, (ROSE, SAGE, PEACOCK)[ti], 0, f'master_bedroom/art-{ti}')
    #    Generous West & South Master Sitting Lounge (2 chairs + coffee table + rug!)
    add_lounge_chair(k, local_m(2.8, 30.2), pi / 2 - 0.25, floor=0, owner='master_bedroom/reading-chair-n', z_offset=0.009)
    add_lounge_chair(k, local_m(2.8, 35.4), -pi / 2 + 0.25, floor=0, owner='master_bedroom/reading-chair-s', z_offset=0.009)
    add_coffee_table(k, local_m(4.0, 32.8), radius=0.32, floor=0, owner='master_bedroom/reading-table', z_offset=0.009)
    mr0, mry0, mr1, mry1 = box_m(1.3, 28.8, 6.2, 36.8)
    k.rect((mr0, mry0, 0.009, mr1, mry1, 0.015), 'va-rug-border', 0, 'rug', 'master_bedroom/lounge-rug-b', 'master_bedroom')
    k.rect((mr0 + 0.08, mry0 + 0.08, 0.011, mr1 - 0.08, mry1 - 0.08, 0.017), RUG, 0, 'rug', 'master_bedroom/lounge-rug', 'master_bedroom')
    #    Media console & 55" OLED TV on North wall (x=2.4..9.4', y=24.0', clear of dressing portal x=11.75..14.75'!)
    _add_tv_wall_assembly(k, 'north', 24.0, 3.0, 9.2, 0, H, 'master_bedroom', 'tv-55in', 1.38, 0.78)
    add_recessed_downlights(k, [local_m(4.0, 29.0), local_m(4.0, 35.5), local_m(11.5, 29.0), local_m(11.5, 35.5)], H - LIGHT, floor=0, power=14.0, owner='master_bedroom/lights')

    #    Walk-In Master Dressing (`x=10.5..16.0', y=18.5..24.0'`, 30.25 sq ft)
    md0, mdy0, md1, mdy1 = box_m(14.3, 18.9, 15.75, 23.6)
    k.rect((md0, mdy0, 0.01, md1, mdy1, 2.40), DARK, 0, 'furniture', 'master_dressing/wardrobe-0', 'master_dressing')
    _register_furniture_box(k, md0, mdy0, md1, mdy1, 0, 'master_dressing', 'wardrobe', 'master_dressing/wardrobe-0')
    add_recessed_downlights(k, [local_m(13.2, 21.2)], H - LIGHT, floor=0, power=11.0, owner='master_dressing/lights')
    dressing_mirror(k, local_m(12.35, 18.5)[0] - WALL_FACE, local_m(12.35, 18.5)[1], pi / 2, 0.76, 1.92, 0.17, 0, 'master_dressing')
    dr0, dry0, dr1, dry1 = box_m(11.05, 19.7, 13.75, 23.3)
    k.rect((dr0, dry0, 0.009, dr1, dry1, 0.015), 'va-rug-border', 0, 'rug', 'master_dressing/runner-b', 'master_dressing')
    k.rect((dr0 + 0.05, dry0 + 0.05, 0.011, dr1 - 0.05, dry1 - 0.05, 0.017), RUG, 0, 'rug', 'master_dressing/runner', 'master_dressing')

    #    Grand Ground Master Spa Bath (`x=0.0..10.5', y=18.5..24.0'`, 57.75 sq ft — soaking tub + double vanity + rain shower!)
    _build_luxury_spa_bath(
        k, 0, H, 'master_bath',
        vanity_ft=(4.0, 18.72, 9.2, 20.05),
        shower_ft=(0.25, 18.75, 3.6, 21.45),
        wc_ft=(5.8, 22.05, 7.8, 23.75),
        tub_ft=(0.35, 21.65, 5.4, 23.75),
        mat_ft=(4.8, 20.3, 8.8, 21.8),
        sinks=2,
        wc_wall='south',
        include_linen_tower=False,
        include_shower_bench=True,
        towel_wall=('south', 9.0, 23.75),
    )

    return {'relief': relief, 'bouquet': bouquet}


def furnish_first_floor_vt_p3(k: SceneKit, scene: dict, b: dict, H: float, assets: dict) -> None:
    """Furnish First Floor:
      1. Grand 331.5 sq ft Home ICU Hall (profiling care bed + OLED TV + family lounge + 3 glass sliders!)
      2. Barrier-Free 68.25 sq ft Home ICU Spa Bath + 115.5 sq ft Caregiver/Nurse Suite
      3. Enlarged 240.0 sq ft SW Master Suite + 57.75 sq ft Spa Bath
      4. Converted 136.0 sq ft SE Small Guest & Study Bedroom (single bed + computer table, NO attached bath!)
      5. Lift & Atrium Foyer console + art."""
    # 1. Interactive 3-panel ultra-clear glass sliders for First-Floor Home ICU Hall & Guest Room!
    #    a) North Slider onto F1 Raj Niwas Verandah (`y=9.0', x=24..35'`)
    n_x = local_m(F1_ICU_NORTH_SLIDER_SPAN_FT[0], 9.0)[0]
    n_y0, n_y1 = sorted((local_m(F1_ICU_NORTH_SLIDER_SPAN_FT[0], 9.0)[1], local_m(F1_ICU_NORTH_SLIDER_SPAN_FT[1], 9.0)[1]))
    _build_bypass_4panel_glass_slider(
        k, scene, 'f1_icu_north_slider', 'x', n_x, n_y0, n_y1, SLIDER_HEIGHT_MM / 1000.0,
        track_sign=-1.0, park_dir=-1.0, park_limit=local_m(35.6, 9.0)[1],
        wall_thickness=0.12, floor=1, z_base=H, exterior_trim_sign=1.0, n_panels=3,
    )
    #    b) East Slider onto F1 Open Botanical Terrace (`x=36.0', y=10.5..20.5'`)
    e_y = local_m(36.0, F1_ICU_EAST_SLIDER_SPAN_FT[0])[1]
    e_x0, e_x1 = sorted((local_m(36.0, F1_ICU_EAST_SLIDER_SPAN_FT[0])[0], local_m(36.0, F1_ICU_EAST_SLIDER_SPAN_FT[1])[0]))
    _build_bypass_4panel_glass_slider(
        k, scene, 'f1_icu_east_slider', 'y', e_y, e_x0, e_x1, SLIDER_HEIGHT_MM / 1000.0,
        track_sign=1.0, park_dir=1.0, park_limit=local_m(36.0, 9.5)[0],
        wall_thickness=0.12, floor=1, z_base=H, exterior_trim_sign=-1.0, n_panels=3,
    )
    #    c) South Slider into Lift & Atrium Foyer (`y=22.0', x=16.5..23.0'`)
    s_x = local_m(F1_ICU_SOUTH_SLIDER_SPAN_FT[0], 22.0)[0]
    s_y0, s_y1 = sorted((local_m(F1_ICU_SOUTH_SLIDER_SPAN_FT[0], 22.0)[1], local_m(F1_ICU_SOUTH_SLIDER_SPAN_FT[1], 22.0)[1]))
    _build_bypass_4panel_glass_slider(
        k, scene, 'f1_icu_south_slider', 'x', s_x, s_y0, s_y1, SLIDER_HEIGHT_MM / 1000.0,
        track_sign=1.0, park_dir=1.0, park_limit=local_m(11.2, 22.0)[1],
        wall_thickness=0.12, floor=1, z_base=H, exterior_trim_sign=None, n_panels=3,
    )
    #    d) SE Small Guest Room North Slider onto East Open Terrace (`y=24.0', x=37.5..43.2'`)
    g_x = local_m(F1_GUEST_NORTH_SLIDER_SPAN_FT[0], 24.0)[0]
    g_y0, g_y1 = sorted((local_m(F1_GUEST_NORTH_SLIDER_SPAN_FT[0], 24.0)[1], local_m(F1_GUEST_NORTH_SLIDER_SPAN_FT[1], 24.0)[1]))
    _build_bypass_4panel_glass_slider(
        k, scene, 'f1_guest_north_slider', 'x', g_x, g_y0, g_y1, SLIDER_HEIGHT_MM / 1000.0,
        track_sign=-1.0, park_dir=-1.0, park_limit=local_m(44.0, 24.0)[1],
        wall_thickness=0.12, floor=1, z_base=H, exterior_trim_sign=1.0, n_panels=2,
    )

    scene['sliderControls'] = [
        {'id': 'carport_gates', 'label': 'Gates', 'title': 'Open or close North & East carport and pedestrian gates', 'targets': ['east-walk-gate', 'east-sliding-car-gate', 'north-vehicle-gate']},
        {'id': 'main_doors', 'label': 'Main doors', 'title': 'Open or close both North & East grand fluted-teak double entrance doors', 'targets': ['main_double_doors', 'east_grand_doors']},
        {'id': 'living_verandah_slider', 'label': 'G Verandah slider', 'title': 'Open or close Ground Living Hall to Raj Niwas Verandah slider', 'targets': ['living_verandah_slider']},
        {'id': 'f1_icu_north_slider', 'label': 'F1 ICU Verandah slider', 'title': 'Open or close First-Floor Home ICU to Raj Niwas Verandah glass slider', 'targets': ['f1_icu_north_slider']},
        {'id': 'f1_icu_east_slider', 'label': 'F1 ICU Terrace slider', 'title': 'Open or close First-Floor Home ICU to Open East Terrace glass slider', 'targets': ['f1_icu_east_slider']},
        {'id': 'f1_icu_south_slider', 'label': 'F1 ICU Lift-Hall slider', 'title': 'Open or close First-Floor Home ICU to Lift & Atrium Hall slider', 'targets': ['f1_icu_south_slider']},
        {'id': 'f2_terrace_sliders', 'label': 'F2 Terrace sliders', 'title': 'Open or close Second Floor coastal terrace glass sliders', 'targets': ['sf_hall_west_slider', 'sf_lobby_west_slider', 'sf_hall_north_slider']},
        {'id': 'all_sliders', 'label': 'All doors & gates', 'title': 'Open or close all gates, main doors and glass sliders across all three floors', 'targets': ['east-walk-gate', 'east-sliding-car-gate', 'north-vehicle-gate', 'main_double_doors', 'east_grand_doors', 'living_verandah_slider', 'f1_icu_north_slider', 'f1_icu_east_slider', 'f1_icu_south_slider', 'f1_guest_north_slider', 'sf_hall_west_slider', 'sf_lobby_west_slider', 'sf_hall_north_slider']},
    ]

    # 2. GRAND FIRST-FLOOR HOME ICU HALL (331.5 sq ft, x=10.5..36.0', y=9.0..22.0')
    #    East Care Zone: 55" OLED TV centered on solid South wall (`y=22.0', x=25.5..33.5'`, center x=29.5')
    _add_tv_wall_assembly(k, 'south', 22.0, 25.5, 33.5, 1, H, 'u_home_icu', 'tv-55in', 1.44, 0.82)
    #    Area rug + care bed placeholder (swapped into 3-position interactive profiling care bed in apply_vt_p3_finishes!)
    irx0, iry0, irx1, iry1 = box_m(26.0, 10.8, 33.0, 19.2)
    k.rect((irx0, iry0, H + 0.009, irx1, iry1, H + 0.017), RUG, 1, 'rug', 'u_home_icu/area-rug', 'u_home_icu')
    bb0, bby0, bb1, bby1 = box_m(27.7, 11.8, 31.3, 18.2)
    k.rect((bb0, bby0, H + 0.02, bb1, bby1, H + 0.45), TEAK, 1, 'furniture', 'u_home_icu/bed-base', 'u_home_icu/bed')
    #    Bedside nightstand + lamp on East side of care bed
    nt0, nty0, nt1, nty1 = box_m(32.0, 12.6, 33.6, 14.4)
    k.rect((nt0, nty0, H + 0.02, nt1, nty1, H + 0.56), TEAK, 1, 'furniture', 'u_home_icu/nightstand', 'u_home_icu')
    k.rect((nt0 - 0.01, nty0 - 0.01, H + 0.56, nt1 + 0.01, nty1 + 0.01, H + 0.59), 't11-kitchen-quartzite', 1, 'furniture', owner='u_home_icu')
    _shaker_run(k, (nt0, nty0, nt1, nty1), 'west', 1, H + 0.06, H + 0.545, 'u_home_icu', 'bedside', mat=TEAK, reveal=DARK, floor=1, drawers=(0,))
    ncx, ncy = 0.5 * (nt0 + nt1), 0.5 * (nty0 + nty1)
    _lamp(k, ncx, ncy, H + 0.59, 1, 'u_home_icu')
    _register_furniture_box(k, nt0, nty0, nt1, nty1, 1, 'u_home_icu', 'nightstand', 'u_home_icu/nightstand')
    #    Medical wellness cabinet + tilted patient monitor console on East side of TV wall
    wc0, wcy0, wc1, wcy1 = box_m(33.7, 19.6, 35.4, 21.7)
    k.rect((wc0, wcy0, H + 0.02, wc1, wcy1, H + 0.80), TEAK, 1, 'furniture', 'u_home_icu/wellness-cabinet', 'u_home_icu')
    k.rect((wc0 - 0.01, wcy0 - 0.01, H + 0.80, wc1 + 0.01, wcy1 + 0.01, H + 0.84), 't11-kitchen-quartzite', 1, 'furniture', owner='u_home_icu')
    _shaker_run(k, (wc0, wcy0, wc1, wcy1), 'west', 2, H + 0.06, H + 0.785, 'u_home_icu', 'wellness', mat=TEAK, reveal=DARK, floor=1)
    wcx, wcy = 0.5 * (wc0 + wc1), 0.5 * (wcy0 + wcy1)
    k.node(k.cyl, 'va-aluminum', (wcx, wcy, H + 0.94), (0.022, 0.022, 0.20), floor=1, role='detail', owner='u_home_icu')
    k.node(k.cube, IRON, (wcx, wcy + 0.02, H + 1.12), (0.36, 0.032, 0.24), (0.0, 0.0, 0.30), 1, 'detail', 'u_home_icu/patient-monitor', 'u_home_icu')
    k.node(k.cube, 'va-monitor-accent', (wcx, wcy + 0.038, H + 1.12), (0.33, 0.008, 0.21), (0.0, 0.0, 0.30), 1, 'detail', owner='u_home_icu')
    _register_furniture_box(k, wc0, wcy0, wc1, wcy1, 1, 'u_home_icu', 'wellness-cabinet', 'u_home_icu/wellness-cabinet')
    #    West Family Sitting Lounge right inside the 331.5 sq ft Home ICU Hall (leaving wide >= 3'6" corridor to Caregiver & Bath!)
    _sofa(k, (17.8, 12.6), pi / 2.0, 2.15, 0.88, CREAM, (SAGE, PEACOCK), 1, 'u_home_icu', 'u_home_icu/family-sofa', z0=H + 0.009)
    add_lounge_chair(k, local_m(14.6, 16.6), -0.45, floor=1, owner='u_home_icu/companion-chair-w', z_offset=H + 0.009)
    add_lounge_chair(k, local_m(21.6, 16.6), 0.45, floor=1, owner='u_home_icu/companion-chair-e', z_offset=H + 0.009)
    add_coffee_table(k, local_m(18.0, 16.2), radius=0.44, floor=1, owner='u_home_icu/lounge-table', z_offset=H + 0.009)
    lr0, lry0, lr1, lry1 = box_m(13.2, 11.6, 22.8, 18.6)
    k.rect((lr0, lry0, H + 0.009, lr1, lry1, H + 0.017), RUG, 1, 'rug', 'u_home_icu/lounge-rug', 'u_home_icu')
    _build_ceiling_fan(k, (17.2, 15.2), 2 * H - CEIL, 1, 'u_home_icu/fan-west')
    _build_ceiling_fan(k, (29.5, 15.2), 2 * H - CEIL, 1, 'u_home_icu/fan-east')
    _curtains(k, 'north', 9.0, 11.6, 22.0, 1, H, 'u_home_icu/north-curtain', WHITE, run=(10.69, 22.0))
    add_recessed_downlights(k, [local_m(14.5, 12.5), local_m(20.5, 12.5), local_m(29.5, 12.5), local_m(14.5, 19.5), local_m(29.5, 19.5)], 2 * H - LIGHT, floor=1, power=14.0, owner='u_home_icu/lights')

    # 3. Caregiver / Nurse Suite (`x=0..10.5', y=2..13'`, 115.5 sq ft) & Barrier-Free Home ICU Spa Bath (`x=0..10.5', y=13..19.5'`, 68.25 sq ft)
    _curtains(k, 'north', 2.0, 1.9, 8.4, 1, H, 'u_caregiver/north-curtain', WHITE, run=(0.19, 10.31))
    _curtains(k, 'west', 0.0, 4.0, 10.8, 1, H, 'u_caregiver/west-curtain', PRIV_SAGE, run=(2.64, 12.81))
    _wardrobe(k, (8.42, 2.24, 10.28, 6.8), 'west', 3, 1, H, 'u_caregiver', 'u_caregiver/wardrobe')
    add_recessed_downlights(k, [local_m(5.2, 7.5)], 2 * H - LIGHT, floor=1, power=12.0, owner='u_caregiver/lights')

    _build_luxury_spa_bath(
        k, 1, H, 'u_icu_bath',
        vanity_ft=(4.4, 13.22, 9.8, 14.85),
        shower_ft=(0.25, 13.25, 4.0, 19.25),
        wc_ft=(4.8, 17.0, 7.6, 19.25),
        tub_ft=None,
        mat_ft=(5.0, 15.2, 8.8, 17.6),
        sinks=1,
        wc_wall='south',
        include_linen_tower=False,
        include_shower_bench=True,
        towel_wall=('south', 8.4, 19.25),
    )

    # 4. ENLARGED SW MASTER SUITE (240.0 sq ft, x=0..16', y=25..40') + Tucked 57.75 sq ft Spa Bath (`x=0..10.5', y=19.5..25.0'`)
    _build_luxury_spa_bath(
        k, 1, H, 'u_guest_bath',
        vanity_ft=(3.8, 19.72, 8.2, 21.25),
        shower_ft=(0.25, 19.72, 3.4, 24.75),
        wc_ft=(8.2, 21.4, 10.25, 23.8),
        tub_ft=None,
        mat_ft=(4.4, 22.0, 7.2, 24.2),
        sinks=1,
        wc_wall='east',
        include_linen_tower=False,
        include_shower_bench=False,
        towel_wall=('south', 8.4, 24.75),
    )
    _add_bed_assembly(k, 9.6, 31.2, 15.78, 37.4, 'east', 1, H, 'u_medium_bedroom')
    _curtains(k, 'west', 0.0, 27.6, 37.6, 1, H, 'u_medium_bedroom/west-curtain', PRIV_SAGE, run=(25.19, 39.36))
    _curtains(k, 'south', 40.0, 2.6, 12.6, 1, H, 'u_medium_bedroom/south-curtain', PRIV_SAGE, run=(0.19, 15.81))
    for ti, ty_ft in enumerate((32.5, 34.3, 36.1)):
        add_part2_framed_art(k, assets['relief'], 15.803, ty_ft, H + 1.84, 'east', 0.46, 0.62, (SAGE, ROSE, PEACOCK)[ti], 1, f'u_medium_bedroom/art-{ti}')
    add_lounge_chair(k, local_m(2.8, 30.8), pi / 2 - 0.25, floor=1, owner='u_medium_bedroom/reading-chair-n', z_offset=H + 0.009)
    add_lounge_chair(k, local_m(2.8, 36.0), -pi / 2 + 0.25, floor=1, owner='u_medium_bedroom/reading-chair-s', z_offset=H + 0.009)
    add_coffee_table(k, local_m(4.0, 33.4), radius=0.30, floor=1, owner='u_medium_bedroom/reading-table', z_offset=H + 0.009)
    gr0, gry0, gr1, gry1 = box_m(1.3, 29.4, 6.0, 37.4)
    k.rect((gr0, gry0, H + 0.009, gr1, gry1, H + 0.015), 'va-rug-border', 1, 'rug', 'u_medium_bedroom/lounge-rug-b', 'u_medium_bedroom')
    k.rect((gr0 + 0.07, gry0 + 0.07, H + 0.011, gr1 - 0.07, gry1 - 0.07, H + 0.017), RUG, 1, 'rug', 'u_medium_bedroom/lounge-rug', 'u_medium_bedroom')
    #    Built-in wardrobe on the solid North wall between the bath and suite doors
    _wardrobe(k, (6.55, 25.22, 11.0, 27.12), 'south', 3, 1, H, 'u_medium_bedroom', 'u_medium_bedroom/wardrobe')
    add_recessed_downlights(k, [local_m(4.2, 30.0), local_m(4.2, 36.2), local_m(11.8, 30.0), local_m(11.8, 36.2)], 2 * H - LIGHT, floor=1, power=14.0, owner='u_medium_bedroom/lights')

    # 5. CONVERTED SE SMALL GUEST & STUDY BEDROOM (`x=36.0..44.5', y=24.0..40.0'`, 136.0 sq ft, NO attached bathroom!)
    #    a) Tailored Single Bed (`3'4" x 6'6"`, headboard against West wall `x=36.25..42.85', y=34.2..37.6'`)
    #    b) Dedicated Computer Table / Workstation along the sunlit East Window (`x=41.6..43.9', y=27.8..32.6'`, clear of curtains!)
    dk_own = 'u_guest_study/computer-table'
    dk0, dky0, dk1, dky1 = box_m(41.6, 27.8, 43.9, 32.6)
    dcx, dcy = 0.5 * (dk0 + dk1), 0.5 * (dky0 + dky1)
    tz = H + 0.76
    k.rect((dk0, dky0, H + 0.72, dk1, dky1, tz), TEAK, 1, 'furniture', 'u_guest_study/computer-desk-top', dk_own)
    for lx in (dk0 + 0.08, dk1 - 0.08):
        k.rect((lx - 0.024, dky0 + 0.06, H + 0.01, lx + 0.024, dky1 - 0.06, H + 0.72), DARK, 1, 'furniture', owner=dk_own)
    #    Display, keyboard, mouse and a small task lamp; the chair faces the garden window
    df = Frame(k, (dcx, dcy), 0.0, 0.0, 1, dk_own)
    _monitor(k, df, 0.0, -0.16, tz)
    k.rect((dcx - 0.22, dcy + 0.06, tz, dcx + 0.22, dcy + 0.19, tz + 0.014), 'va-aluminum', 1, 'detail', owner=dk_own)
    k.rect((dcx - 0.34, dcy + 0.09, tz, dcx - 0.28, dcy + 0.19, tz + 0.024), IRON, 1, 'detail', owner=dk_own)
    _lamp(k, dk1 - 0.17, dky0 + 0.20, tz, 1, dk_own, power=5.0)
    _register_furniture_box(k, dk0, dky0, dk1, dky1, 1, 'u_guest_study', 'computer-table', dk_own)
    chx, chy = local_m(40.75, 30.2)
    _task_chair(k, chx, chy, pi, H + 0.009, 1, dk_own)
    #    Framed botanical art + rug + pleated curtains + downlights
    add_part2_framed_art(k, assets['relief'], 36.197, 36.10, H + 1.88, 'west', 0.80, 1.00, PEACOCK, 1, 'u_guest_study/art')
    _curtains(k, 'east', 44.5, 27.2, 36.0, 1, H, 'u_guest_study/east-curtain', WHITE, run=(24.19, 39.36))
    _curtains(k, 'south', 40.0, 37.75, 43.5, 1, H, 'u_guest_study/south-curtain', WHITE, run=(36.19, 44.31))
    add_recessed_downlights(k, [local_m(40.2, 28.0), local_m(40.2, 35.5)], 2 * H - LIGHT, floor=1, power=13.0, owner='u_guest_study/lights')

    # 6. First-Floor Lift & Atrium Foyer Console along x=10.5' (concealing SW Bath cleanly)
    fz = _console(k, (10.75, 22.30, 11.95, 24.80), 'east', 1, H, 'u_family_gallery', 'u_family_gallery/foyer-console', bays=2)
    _bouquet(k, assets['bouquet'], (*local_m(11.3, 23.55), fz), 'u_family_gallery/foyer-console', size=0.78, floor=1)
    add_recessed_downlights(k, [local_m(19.0, 28.5), local_m(22.5, 23.6), local_m(34.3, 28.8)], 2 * H - LIGHT, floor=1, power=13.0, owner='u_family_gallery/lights')


def furnish_second_floor_vt_p3(k: SceneKit, scene: dict, b: dict, H: float, assets: dict) -> None:
    """Furnish Second Floor in Villa Tirumala's signature Coastal Pavilion aesthetic."""
    z2 = 2 * H
    z_ceil = z2 + H - 0.19

    # Interactive F2 sliders (West Coastal Pergola + North Rooftop Terrace)
    for sid, axis, fixed_ft, a_ft, b_ft, park_dir, lim_ft in (
        ('sf_hall_west_slider', 'y', 11.5, 10.50, 22.00, 1.0, 9.2),
        ('sf_lobby_west_slider', 'y', 11.5, 25.25, 31.75, 1.0, 24.2),
        ('sf_hall_north_slider', 'x', 9.0, 25.00, 33.50, -1.0, 35.6),
    ):
        if axis == 'y':
            fy = local_m(fixed_ft, a_ft)[1]
            x0, x1 = sorted((local_m(fixed_ft, a_ft)[0], local_m(fixed_ft, b_ft)[0]))
            _build_bypass_4panel_glass_slider(k, scene, sid, 'y', fy, x0, x1, 2.55, 1.0, park_dir, local_m(fixed_ft, lim_ft)[0], 0.12, 2, z2, 1.0, 2 if 'lobby' in sid else 3)
        else:
            fx = local_m(a_ft, fixed_ft)[0]
            y0, y1 = sorted((local_m(a_ft, fixed_ft)[1], local_m(b_ft, fixed_ft)[1]))
            _build_bypass_4panel_glass_slider(k, scene, sid, 'x', fx, y0, y1, 2.55, -1.0, park_dir, local_m(lim_ft, fixed_ft)[1], 0.12, 2, z2, 1.0, 3)

    # Exposed Burma-teak timber rafters + walnut ceiling fan
    lx0, ly0, lx1, ly1 = box_m(11.6, 9.1, 35.9, 23.9)
    k.rect((lx0, ly0, z_ceil, lx1, ly1, z_ceil + 0.03), 'va-coastal-ceiling', 2, 'ceiling', 's_office_tv_hall/coastal-ceiling', 's_office_tv_hall')
    for ri in range(14):
        ry = ly0 + 0.14 + ri * (ly1 - ly0 - 0.28) / 13.0
        k.rect((lx0, ry - 0.034, z_ceil - 0.12, lx1, ry + 0.034, z_ceil + 0.005), TEAK, 2, 'ceiling', f's_office_tv_hall/rafter-{ri}', 's_office_tv_hall')
    _build_ceiling_fan(k, (18.2, 16.5), z_ceil - 0.02, 2, 's_office_tv_hall/fan')
    add_recessed_downlights(k, [local_m(dx, dy) for dx in (15.0, 22.0, 29.0, 34.0) for dy in (12.5, 20.5)], z_ceil - 0.007, floor=2, power=14.0, owner='s_office_tv_hall/lights')

    # Coastal Family TV Lounge + Executive Dual-Monitor Studio
    _sofa(k, (17.2, 11.2), pi / 2.0, 2.45, 0.92, SAGE, (CREAM, ROSE), 2, 's_office_tv_hall', 's_office_tv_hall/sofa', z0=z2 + 0.009)
    add_coffee_table(k, local_m(17.2, 14.8), radius=0.44, floor=2, owner='s_office_tv_hall/coffee-table', z_offset=z2 + 0.009)
    rg0, rgy0, rg1, rgy1 = box_m(13.4, 12.2, 21.0, 17.8)
    k.rect((rg0, rgy0, z2 + 0.009, rg1, rgy1, z2 + 0.017), RUG, 2, 'rug', 's_office_tv_hall/rug', 's_office_tv_hall')
    _add_tv_wall_assembly(k, 'east', 36.013, 9.8, 15.8, 2, H, 's_office_tv_hall', 'tv-65in', 1.48, 0.84)

    dx0, dy0, dx1, dy1 = box_m(26.2, 17.6, 32.4, 20.2)
    k.rect((dx0, dy0, z2 + 0.72, dx1, dy1, z2 + 0.765), TEAK, 2, 'furniture', 's_office_tv_hall/desk-top', 's_office_tv_hall')
    for lx in (dx0 + 0.10, dx1 - 0.10):
        k.rect((lx - 0.025, dy0 + 0.08, z2 + 0.02, lx + 0.025, dy1 - 0.08, z2 + 0.72), DARK, 2, 'furniture', owner='s_office_tv_hall')
    dcx, dcy = 0.5 * (dx0 + dx1), 0.5 * (dy0 + dy1)
    deskf = Frame(k, (dcx, dcy), pi / 2, 0.0, 2, 's_office_tv_hall')
    for off, turn in ((-0.33, 0.0), (0.33, 0.0)):
        _monitor(k, deskf, off, -0.18, z2 + 0.765)
    deskf.box(0.0, 0.14, z2 + 0.772, (0.44, 0.14, 0.014), 'va-aluminum', 'detail')
    deskf.box(0.34, 0.14, z2 + 0.777, (0.06, 0.10, 0.024), IRON, 'detail')
    _lamp(k, *deskf.at(0.78, -0.18), z2 + 0.765, 2, 's_office_tv_hall', power=5.0)
    _task_chair(k, *deskf.at(0.0, 0.62), pi / 2 + pi, z2 + 0.009, 2, 's_office_tv_hall')
    _register_furniture_box(k, dx0, dy0, dx1, dy1, 2, 's_office_tv_hall', 'desk', 's_office_tv_hall/desk')

    # Upper Lift & Arrival Hall Console & Art
    lz = _console(k, (11.9, 31.55, 15.7, 32.75), 'north', 2, H, 's_lobby_passage', 's_lobby_passage/console')
    _bouquet(k, assets['bouquet'], (*local_m(12.8, 32.1), lz), 's_lobby_passage/console', size=0.78, floor=2)
    add_part2_framed_art(k, assets['relief'], 13.9, 32.803, z2 + 1.66, 'south', 0.88, 1.10, PEACOCK, 2, 's_lobby_passage/art')
    add_recessed_downlights(k, [local_m(15.5, 28.5), local_m(21.5, 28.5)], z2 + H - LIGHT, floor=2, power=13.0, owner='s_lobby_passage/lights')
