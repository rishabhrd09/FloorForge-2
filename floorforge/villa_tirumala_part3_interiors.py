"""Villa Tirumala Part 3: Luxury Interiors, 3-Floor Residential Lift, First-Floor Grand Home ICU Hall,
Expanded Ground Grand Master Wing, Expanded Store Room, Enlarged SW Suite & SE Single-Bed Guest/Study Room."""
from __future__ import annotations

from math import cos, pi, radians, sin
from random import Random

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
    _add_curtains_and_pelmet,
    _add_tv_wall_assembly,
    _build_raked_prism,
    _build_raked_white_balustrade,
    box_m,
    local_m,
)
from .tirumala_9 import _build_bypass_4panel_glass_slider
from .tirumala_12_care import (
    IVORY as CARE_IVORY,
    TEAL as CARE_TEAL,
    _chassis as _care_chassis,
    _profile as _care_profile,
)
from .tirumala_12_finishes import (
    BRONZE,
    CANE as ARCH_CANE,
    CREAM as CREAM_PLAT,
    GRAPHITE,
    SAGE as ARCH_SAGE,
    STEEL,
    TILES,
    _floor_polygon,
    _register,
    _sage_doors,
    _take,
    _tile_room,
)
from .tirumala_12_paving import (
    CHESTNUT,
    FLAGSTONE_COLOR,
    HONEY,
    KOTA_GREYS,
    _clay_porch,
    flagstone_porch,
    gold_porch,
    kota_porch,
    mahal_porch,
    ramp_paving,
)
from .tirumala_12_private import (
    DARK,
    GLAZE,
    LAKE,
    ROSE as PRIV_ROSE,
    SAGE as PRIV_SAGE,
    WHITE,
    _MATERIALS as PRIV_MATERIALS,
    _bed as _t12_dress_bed,
    _cabinet,
    _soft_forms,
)
from .tirumala_12_shared import (
    BRASS,
    CHALK,
    CREAM,
    JADE,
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
    _add_pleated_curtains,
    _build_ceiling_fan,
    _build_coastal_sofa,
    _build_glass_teak_balustrade,
    _build_luxury_spa_bath,
    _build_sofa,
    _register_furniture_box,
)
from .villa_tirumala_heritage import MAT_BRASS_ANTIQUE
from .villa_tirumala_part3_plan import (
    ATRIUM_VOID_FT,
    F1_GUEST_NORTH_SLIDER_SPAN_FT,
    F1_ICU_EAST_SLIDER_SPAN_FT,
    F1_ICU_NORTH_SLIDER_SPAN_FT,
    F1_ICU_SOUTH_SLIDER_SPAN_FT,
    G_VERANDAH_SLIDER_SPAN_FT,
    LIFT_SHAFT_FT,
    SLIDER_HEIGHT_MM,
    STAIR_WELL_FT,
    SUNROOF_VOID_FT,
)

FT_M = 0.3048


def build_vt_p3_stair(k: SceneKit, H: float) -> None:
    """Build 18-riser 3-flight clean monolithic white U-stair inside x=[22..36'], y=[33..40']."""
    ix0, iy0, ix1, iy1 = box_m(25.25, 33.0, 32.75, 36.5)
    ox0, oy0, ox1, oy1 = box_m(*STAIR_WELL_FT)
    guard_h = 0.98
    for f_idx in (0, 1):
        z0 = f_idx * H
        owner = f'stair-{f_idx}'
        n_risers = 18
        riser = H / float(n_risers)

        def step_block(x0_ft, y0_ft, x1_ft, y1_ft, r_idx, name, is_landing=False, bot_override=None):
            bx0, by0, bx1, by1 = box_m(x0_ft, y0_ft, x1_ft, y1_ft)
            top_z = z0 + r_idx * riser
            bot_z = bot_override if bot_override is not None else (max(z0, top_z - 0.22) if is_landing else max(z0, top_z - riser - 0.015))
            k.rect((bx0 + 0.012, by0 + 0.012, bot_z, bx1 - 0.012, by1 - 0.012, top_z - 0.032), 't12-whitewash', f_idx, 'stair', f'{owner}/{name}-body', owner)
            k.rect((bx0 + 0.004, by0 + 0.004, top_z - 0.032, bx1 - 0.004, by1 - 0.004, top_z), 'cladding_fluted_teak', f_idx, 'stair', f'{owner}/{name}-tread', owner)
            if not is_landing:
                k.rect((bx0 + 0.04, by0 + 0.04, top_z - 0.042, bx1 - 0.04, by1 - 0.04, top_z - 0.032), 'cove_led_warm', f_idx, 'cove', f'{owner}/{name}-led', owner)

        # Flight 1 (East leg going South): 2 treads -> SE landing (riser 3)
        dy1 = 3.5 / 2.0
        for i in range(2):
            ya = 33.0 + i * dy1
            step_block(32.75, ya, 36.0, ya + dy1, i + 1, f'f1-tread-{i+1}', bot_override=z0 if f_idx == 0 else None)
        r_se = 3
        se_bot = z0 if f_idx == 0 else (z0 + r_se * riser - 0.34)
        step_block(32.75, 36.5, 36.0, 40.0, r_se, 'se-landing', is_landing=True, bot_override=se_bot)
        if f_idx == 1:
            _build_raked_prism(k, (ix1, 0.5 * (oy0 + iy0)), (ix0, 0.5 * (oy0 + iy0)), 0.5 * (iy0 - oy0) - 0.004,
                               z0 - 0.14, z0 - 0.01, se_bot, z0 + riser + 0.01, 't12-whitewash', f_idx, 'stair', f'{owner}/f1-waist-slab', owner)
        # Flight 2 (South leg going West): 8 treads -> SW landing (riser 12)
        step_w = 7.5 / 8.0
        for i in range(8):
            xb = 32.75 - i * step_w
            step_block(xb - step_w, 36.5, xb, 40.0, (r_se + 1) + i, f'f2-tread-{i+1}')
        r_sw = r_se + 9
        sw_bot = z0 + (r_se + 7) * riser - 0.24
        step_block(22.0, 36.5, 25.25, 40.0, r_sw, 'sw-landing', is_landing=True, bot_override=sw_bot)
        _build_raked_prism(k, (0.5 * (ox0 + ix0), iy0), (0.5 * (ox0 + ix0), iy1), 0.5 * (ix0 - ox0) + 0.008,
                           max(z0, z0 + (r_se - 1) * riser - 0.24), z0 + r_se * riser + 0.010,
                           sw_bot, z0 + (r_se + 8) * riser + 0.010, 't12-whitewash', f_idx, 'stair', f'{owner}/f2-waist-slab', owner)
        # Flight 3 (West leg going North): 5 treads (risers 13..17 -> top floor riser 18)
        dy3 = 3.5 / 5.0
        for i in range(5):
            yb = 36.5 - i * dy3
            step_block(22.0, yb - dy3, 25.25, yb, (r_sw + 1) + i, f'f3-tread-{i+1}')
        _build_raked_prism(k, (ix0, 0.5 * (iy1 + oy1)), (ix1, 0.5 * (iy1 + oy1)), 0.5 * (oy1 - iy1) + 0.008,
                           sw_bot, z0 + r_sw * riser + 0.010, z0 + H - 0.42, z0 + (r_sw + 5) * riser + 0.010,
                           't12-whitewash', f_idx, 'stair', f'{owner}/f3-waist-slab', owner)
        inset = 0.052
        _build_raked_white_balustrade(k, (ix1, iy0 - inset), (ix0 - inset, iy0 - inset), z0 + 0.15, z0 + r_se * riser, z0, guard_h, f_idx, f'{owner}/f1-white-guard', owner, start_post=True, end_post=True, post_z_bot_a=z0, post_z_bot_b=se_bot, post_z_top_b=z0 + (r_se + 1) * riser + guard_h + 0.02)
        _build_raked_white_balustrade(k, (ix0 - inset, iy0 - inset), (ix0 - inset, iy1 + inset), z0 + (r_se + 0.85) * riser, z0 + r_sw * riser, z0, guard_h, f_idx, f'{owner}/f2-white-guard', owner, start_post=False, end_post=True, post_z_bot_b=sw_bot, post_z_top_b=z0 + (r_sw + 1) * riser + guard_h + 0.02)
        _build_raked_white_balustrade(k, (ix0 - inset, iy1 + inset), (ix1 - 0.068, iy1 + inset), z0 + (r_sw + 0.85) * riser, z0 + H, z0, guard_h, f_idx, f'{owner}/f3-white-guard', owner, start_post=False, end_post=True, post_z_bot_b=z0 + H - 0.34, post_z_top_b=z0 + H + 1.08)


def build_vt_p3_lift(k: SceneKit, scene: dict, H: float) -> None:
    """Build a 100% openable & travelable 3-floor wheelchair/stretcher Residential Lift inside x=[16..22'], y=[33..40']:
    - Real 3'6" x 7'4" open landing portal on Floors 0, 1, 2 (whitewashed transom above z=2.24m)
    - Center-opening brushed-steel automatic sliding landing doors on every floor (slide cleanly into jamb pockets!)
    - Digital illuminated floor indicator header + backlit antique-brass call button console on every landing
    - Moving luxury Burma-teak, Makrana marble & antique-brass elevator cabin starting on Ground Floor (z=0),
      wired into `scene['lift_model']` so LiftController opens doors and smoothly rides visitors across Floors 0/1/2!"""
    scene['materials']['vt3-lift-steel'] = dict(color='#cbc9c2', kind='brushed', params=[0.30], roughness=0.28, metallic=0.68, normal=0.08)
    scene['materials']['vt3-lift-jamb'] = dict(color='#59493a', roughness=0.34, metallic=0.45)
    scene['materials']['vt3-lift-display'] = dict(color='#ffdf9e', roughness=0.20, emission=0.85)

    lx0, ly0, lx1, ly1 = box_m(*LIFT_SHAFT_FT)
    dx_wall = local_m(19.0, 33.0)[0]  # North shaft face X_m (facing +X North into Lift Foyer!)
    dy0, dy1 = sorted((local_m(17.5, 33.0)[1], local_m(20.5, 33.0)[1]))
    d_mid = 0.5 * (dy0 + dy1)
    door_h = 2.24
    slide_dist = round(0.5 * (dy1 - dy0) - 0.015, 3)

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

        # Moving center-opening twin brushed-steel landing door leaves (retract 100% cleanly inside the 6'0" shaft pockets!)
        left_ids: list[str] = []
        right_ids: list[str] = []
        for side_tag, y_lo, y_hi, id_list in (
            ('e', dy0 + 0.002, d_mid + 0.001, left_ids),
            ('w', d_mid - 0.001, dy1 - 0.002, right_ids),
        ):
            y_v = 0.5 * (y_lo + y_hi)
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
        add_recessed_downlights(k, [(dx_wall + 0.55, d_mid)], z0 + H - 0.20, floor=f_idx, power=12.0, owner=f'{owner}/light')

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
    # Solid Burma-teak interior cabin back (South), East & West walls + front return piers framing the 3'6" entry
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

    cx, cy = local_m(28.2, 26.8)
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
        # Modular shutter reveal grooves & brushed-brass horizontal bar pulls on exposed faces
        if face == 'west':
            n_bays = 5
            bx_span = (cx1 - cx0) / n_bays
            for bi in range(n_bays):
                ba = cx0 + bi * bx_span
                bb = ba + bx_span
                if bi > 0:
                    k.rect((ba - 0.006, cy1 - 0.004, 0.11, ba + 0.006, cy1 + 0.008, 0.81), 'vt3-wood-groove', 0, 'detail', owner=owner)
                k.rect((0.5 * (ba + bb) - 0.11, cy1 + 0.004, 0.745, 0.5 * (ba + bb) + 0.11, cy1 + 0.022, 0.762), BRASS, 0, 'detail', owner=owner)
        else:
            n_bays = 4
            by_span = (cy1 - cy0) / n_bays
            for bi in range(n_bays):
                ba = cy0 + bi * by_span
                bb = ba + by_span
                if bi > 0:
                    k.rect((cx0 - 0.008, ba - 0.006, 0.11, cx0 + 0.004, ba + 0.006, 0.81), 'vt3-wood-groove', 0, 'detail', owner=owner)
                k.rect((cx0 - 0.022, 0.5 * (ba + bb) - 0.11, 0.745, cx0 - 0.004, 0.5 * (ba + bb) + 0.11, 0.762), BRASS, 0, 'detail', owner=owner)
        # Thick polished Dark Olive-Green Granite platform countertop + matching stone upstand
        k.rect((cx0 - 0.022, cy0 - 0.022, 0.825, cx1 + 0.022, cy1 + 0.022, 0.870), 'vt3-olive-granite', 0, 'furniture', f'{owner}/{tag}-top', owner)
        _register_furniture_box(k, cx0, cy0, cx1, cy1, 0, 'kitchen', 'kitchen-counter', f'{owner}/{tag}')

    # Sleek upper wall cabinets on North-West kitchen wall pier (`x=35.8..39.8'`, strictly clear of Car Porch window `40.2..45.6'`)
    uc0, ucy0, uc1, ucy1 = box_m(35.8, 20.22, 39.8, 21.35)
    k.rect((uc0, ucy0, 1.56, uc1, ucy1, 2.38), 'vt3-upper-cab', 0, 'furniture', f'{owner}/upper-nw', owner)
    k.rect((uc0 - 0.01, ucy0 + 0.02, 1.54, uc1 - 0.01, ucy1 - 0.02, 1.565), 'vt3-wood-cabinet', 0, 'detail', owner=owner)
    k.rect((uc0 + 0.06, ucy0 + 0.06, 1.535, uc1 - 0.06, ucy1 - 0.06, 1.548), 'cove_led_warm', 0, 'cove', owner=owner)

    # Undermount stainless sink + brushed-brass gooseneck faucet on North run (`x=42.6'`) + 4-burner hob & sculptural chimney on East run
    skx, sky = local_m(42.6, 21.25)
    k.rect((skx - 0.22, sky - 0.34, 0.865, skx + 0.22, sky + 0.34, 0.880), STEEL, 0, 'detail', f'{owner}/sink', owner)
    _beam_owned(k, (skx + 0.24, sky, 0.870), (skx + 0.24, sky, 1.18), 0.014, BRASS, 0, 'detail', owner)
    _beam_owned(k, (skx + 0.24, sky, 1.18), (skx + 0.06, sky, 1.14), 0.012, BRASS, 0, 'detail', owner)
    hx0, hy0, hx1, hy1 = box_m(44.95, 25.1, 46.55, 27.7)
    k.rect((hx0, hy0, 0.870, hx1, hy1, 0.890), 'blackglass', 0, 'detail', f'{owner}/hob', owner)
    k.rect((hx0 + 0.04, hy0 - 0.04, 1.84, hx1 + 0.04, hy1 + 0.04, 2.02), GRAPHITE, 0, 'fixture', f'{owner}/chimney', owner)
    k.rect((hx0 + 0.04, hy0 - 0.04, 1.832, hx1 + 0.04, hy1 + 0.04, 1.844), BRASS, 0, 'detail', owner=owner)
    k.rect((hx0 + 0.22, hy0 - 0.04, 2.02, hx1 - 0.04, hy1 - 0.14, H - 0.20), GRAPHITE, 0, 'fixture', owner=owner)

    # 2. Showstopper Open Breakfast & Serving Island (`x=36.0..39.8', y=24.4..28.8'`) connecting Kitchen to Dining & Living!
    #    Warm aesthetic fluted-wood lower cupboard + cantilevered Dark Olive-Green Granite counter overhang + 3 teak bar stools!
    ix0, iy0, ix1, iy1 = box_m(36.7, 24.5, 39.8, 28.7)
    k.rect((ix0 + 0.04, iy0 + 0.04, 0.008, ix1 - 0.04, iy1 - 0.04, 0.095), DARK, 0, 'furniture', owner=owner)
    k.rect((ix0 + 0.06, iy0 + 0.06, 0.088, ix1 - 0.06, iy1 - 0.06, 0.098), 'cove_led_warm', 0, 'cove', owner=owner)
    k.rect((ix0, iy0, 0.095, ix1, iy1, 0.825), 'vt3-wood-cabinet', 0, 'furniture', f'{owner}/prep-island-base', owner)
    # Vertical architectural wood flutes on the Dining-facing West side (`iy1`) of the island!
    n_flutes = 15
    for fi in range(n_flutes):
        fx = ix0 + (fi + 0.5) * (ix1 - ix0) / n_flutes
        k.rect((fx - 0.018, iy1 - 0.002, 0.105, fx + 0.018, iy1 + 0.016, 0.820), 'vt3-wood-groove', 0, 'detail', owner=owner)
    # Brushed-brass pulls on Chef-facing East side (`iy0`)
    for bi in range(2):
        bx = ix0 + (bi + 0.5) * (ix1 - ix0) * 0.5
        k.rect((bx - 0.12, iy0 - 0.022, 0.745, bx + 0.12, iy0 - 0.004, 0.762), BRASS, 0, 'detail', owner=owner)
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
        _beam_owned(k, (rx, icy, 2.055), (rx, icy, H - 0.20), 0.005, BRASS, 0, 'fixture', owner)
    k.light((icx, icy, 1.92), 18.0, '#ffebd0', 'pendant')

    # Stainless fridge framed in matching warm-wood surround along South kitchen wall (wide walkway to Store & Wash doors!)
    fx0, fy0, fx1, fy1 = box_m(40.7, 29.8, 42.5, 31.8)
    k.rect((fx0, fy0, 0.02, fx1, fy1, 1.82), STEEL, 0, 'furniture', f'{owner}/fridge', owner)
    k.rect((fx0, fy0, 1.86, fx1, fy1, 2.34), 'vt3-wood-cabinet', 0, 'furniture', f'{owner}/fridge-loft', owner)
    _register_furniture_box(k, fx0, fy0, fx1, fy1, 0, 'kitchen', 'kitchen-fridge', f'{owner}/fridge')
    add_recessed_downlights(k, [local_m(36.0, 22.8), local_m(40.5, 22.8), local_m(44.2, 24.0), local_m(42.2, 28.0)], H - 0.20, floor=0, power=14.0, owner='kitchen/lights')

    # EXPANDED 52.0 sq ft Walk-In Pantry & Store Room (x=36.0..42.5', y=32.0..40.0', 6'6" x 8'0"!)
    st_own = 'store/pantry-shelving'
    for tag, (sx0_ft, sy0_ft, sx1_ft, sy1_ft) in (
        ('west-rack', (36.25, 33.0, 37.55, 39.6)),
        ('south-rack', (37.55, 38.3, 42.25, 39.6)),
        ('east-rack', (41.05, 33.4, 42.25, 38.3)),
    ):
        rx0, ry0, rx1, ry1 = box_m(sx0_ft, sy0_ft, sx1_ft, sy1_ft)
        k.rect((rx0, ry0, 0.02, rx1, ry1, 0.78), LACQUER, 0, 'furniture', f'store/{tag}-base', st_own)
        k.rect((rx0 - 0.01, ry0 - 0.01, 0.78, rx1 + 0.01, ry1 + 0.01, 0.82), 't11-kitchen-quartzite', 0, 'furniture', f'store/{tag}-counter', st_own)
        for sz in (1.22, 1.62, 2.02, 2.40):
            k.rect((rx0 + 0.02, ry0 + 0.02, sz, rx1 - 0.02, ry1 - 0.02, sz + 0.032), TEAK, 0, 'furniture', owner=st_own)
        _register_furniture_box(k, rx0, ry0, rx1, ry1, 0, 'store', 'pantry-rack', f'store/{tag}')
    # Organized pantry jars & wicker baskets on shelves
    for ji, (jx_ft, jy_ft, jz, mat) in enumerate((
        (36.9, 34.4, 1.32, CHALK), (36.9, 35.8, 1.32, SAGE), (36.9, 37.2, 1.32, CREAM),
        (36.9, 35.0, 1.72, PEACOCK), (36.9, 36.8, 1.72, CHALK),
        (39.4, 38.9, 1.32, CHALK), (40.6, 38.9, 1.32, SAGE),
    )):
        jx, jy = local_m(jx_ft, jy_ft)
        k.node(k.cyl, mat, (jx, jy, jz), (0.11, 0.11, 0.18), floor=0, role='decor', owner=st_own)
    add_recessed_downlights(k, [local_m(39.25, 36.0)], H - 0.20, floor=0, power=12.0, owner='store/lights')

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
    b_ring = box(px0 + 0.08, py0 + 0.08, px1 - 0.08, py1 - 0.08).difference(box(px0 + 0.11, py0 + 0.11, px1 - 0.11, py1 - 0.11))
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
    mx0, my0, mx1, my1 = box_m(31.95, 9.95, 33.30, 12.35)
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
    _build_sofa(k, (8.2, 2.3), pi / 2.0, 2.55, 0.90, SAGE, (CREAM, ROSE), 0, 'drawing_room', 'drawing_room/sofa')
    add_lounge_chair(k, local_m(3.4, 7.2), -0.45, floor=0, owner='drawing_room/chair-w', z_offset=0.009)
    add_lounge_chair(k, local_m(12.6, 7.2), 0.45, floor=0, owner='drawing_room/chair-e', z_offset=0.009)
    add_coffee_table(k, local_m(8.0, 6.8), radius=0.48, floor=0, owner='drawing_room/coffee-table', z_offset=0.009)
    dr0, dry0, dr1, dry1 = box_m(2.4, 2.0, 13.4, 10.6)
    k.rect((dr0, dry0, 0.009, dr1, dry1, 0.017), RUG, 0, 'rug', 'drawing_room/rug', 'drawing_room')
    _build_ceiling_fan(k, (8.2, 6.8), H - 0.20, 0, 'drawing_room/fan')
    #    Slim Burma-teak & quartzite console + botanical triptych along the solid South Drawing Room wall (`y=14.0'`)
    dc0, dcy0, dc1, dcy1 = box_m(5.4, 12.65, 10.8, 13.72)
    k.rect((dc0, dcy0, 0.02, dc1, dcy1, 0.78), TEAK, 0, 'furniture', 'drawing_room/console', 'drawing_room')
    k.rect((dc0 - 0.01, dcy0 - 0.01, 0.78, dc1 + 0.01, dcy1 + 0.01, 0.82), 't11-kitchen-quartzite', 0, 'furniture', owner='drawing_room/console')
    _bouquet(k, bouquet, (0.5 * (dc0 + dc1), 0.5 * (dcy0 + dcy1), 0.82), 'drawing_room/console', size=0.82, floor=0)
    _register_furniture_box(k, dc0, dcy0, dc1, dcy1, 0, 'drawing_room', 'console', 'drawing_room/console')
    for ti, tx_ft in enumerate((6.4, 8.1, 9.8)):
        add_part2_framed_art(k, relief, tx_ft, 13.74, 1.72, 'south', 0.44, 0.58, (SAGE, ROSE, PEACOCK)[ti], 0, f'drawing_room/art-{ti}')
    _add_pleated_curtains(k, 1.7, 0.22, 7.9, 0.44, 0, H, 'drawing_room/north-curtain-w', WHITE)
    _add_pleated_curtains(k, 9.5, 0.22, 15.7, 0.44, 0, H, 'drawing_room/north-curtain-e', WHITE)
    _add_pleated_curtains(k, 0.24, 3.5, 0.46, 10.5, 0, H, 'drawing_room/west-curtain', PRIV_SAGE)
    add_recessed_downlights(k, [local_m(4.8, 4.5), local_m(12.2, 4.5), local_m(4.8, 10.2), local_m(12.2, 10.2)], H - 0.20, floor=0, power=14.0, owner='drawing_room/lights')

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
    add_recessed_downlights(k, [local_m(4.8, 16.2)], H - 0.20, floor=0, power=12.0, owner='powder_room/lights')

    # 4. Central Living Hall (307.25 sq ft) + Sacred NE Pooja Mandir + Grand East Double-Door Arrival Foyer!
    _build_vt_p3_ne_pooja_mandir(k, scene, H)
    #    55" OLED TV media console cleanly mounted on the solid Master-Wing East wall (`x=16.0', y=18.8..23.6'`)
    _add_tv_wall_assembly(k, 'west', 16.0, 18.8, 23.6, 0, H, 'living_hall', 'tv-55in', 1.38, 0.78)
    #    Central Living Sofa Suite pulled neatly to `y=12.6..19.2'` so Living -> Dining -> Open Kitchen AND North Verandah slider all have wide aisles!
    _build_sofa(k, (25.8, 17.9), -pi / 2.0, 2.35, 0.88, CREAM, (PEACOCK, ROSE), 0, 'living_hall', 'living_hall/verandah-sofa')
    add_lounge_chair(k, local_m(22.2, 14.5), -pi / 2.0 + 0.50, floor=0, owner='living_hall/chair-w', z_offset=0.009)
    add_lounge_chair(k, local_m(29.2, 14.5), -pi / 2.0 - 0.50, floor=0, owner='living_hall/chair-e', z_offset=0.009)
    add_coffee_table(k, local_m(25.8, 14.5), radius=0.44, floor=0, owner='living_hall/coffee-table', z_offset=0.009)
    lr0, lry0, lr1, lry1 = box_m(21.0, 12.2, 30.4, 19.4)
    k.rect((lr0, lry0, 0.009, lr1, lry1, 0.017), RUG, 0, 'rug', 'living_hall/rug', 'living_hall')
    _build_ceiling_fan(k, (25.8, 15.0), H - 0.20, 0, 'living_hall/fan')
    #    Welcoming slim console & botanical art in the Common-Bath vestibule (`y=14.0'`, clear wide aisle to `powder_room_door`!)
    vc0, vcy0, vc1, vcy1 = box_m(11.4, 14.22, 15.4, 15.25)
    k.rect((vc0, vcy0, 0.02, vc1, vcy1, 0.78), TEAK, 0, 'furniture', 'living_hall/vestibule-console', 'living_hall')
    k.rect((vc0 - 0.01, vcy0 - 0.01, 0.78, vc1 + 0.01, vcy1 + 0.01, 0.82), 't11-kitchen-quartzite', 0, 'furniture', owner='living_hall/vestibule-console')
    _bouquet(k, bouquet, (0.5 * (vc0 + vc1), 0.5 * (vcy0 + vcy1), 0.82), 'living_hall/vestibule-console', size=0.80, floor=0)
    add_part2_framed_art(k, relief, 13.4, 14.22, 1.72, 'north', 0.84, 1.04, PEACOCK, 0, 'living_hall/vestibule-art')
    _register_furniture_box(k, vc0, vcy0, vc1, vcy1, 0, 'living_hall', 'console', 'living_hall/vestibule-console')
    add_recessed_downlights(k, [local_m(13.0, 16.4), local_m(21.5, 14.5), local_m(26.5, 14.5), local_m(32.8, 16.2), local_m(26.0, 21.0)], H - 0.20, floor=0, power=14.0, owner='living_hall/lights')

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
    # Upgraded warm teak & cream-linen dining chairs cleanly matching the open Kitchen & Living palette!
    for side_x, sign_x in ((tx0 - 0.22, -1), (tx1 + 0.22, 1)):
        bx_a, bx_b = sorted((side_x + sign_x * 0.175, side_x + sign_x * 0.215))
        px_a, px_b = sorted((side_x + sign_x * 0.155, side_x + sign_x * 0.185))
        for dy_off in (-0.54, 0.0, 0.54):
            k.rect((side_x - 0.20, tcy + dy_off - 0.20, 0.44, side_x + 0.20, tcy + dy_off + 0.20, 0.49), CREAM, 0, 'furniture', owner='dining_hall')
            k.rect((side_x - 0.20, tcy + dy_off - 0.20, 0.415, side_x + 0.20, tcy + dy_off + 0.20, 0.44), TEAK, 0, 'furniture', owner='dining_hall')
            k.rect((bx_a, tcy + dy_off - 0.19, 0.44, bx_b, tcy + dy_off + 0.19, 0.89), TEAK, 0, 'furniture', owner='dining_hall')
            k.rect((px_a, tcy + dy_off - 0.15, 0.62, px_b, tcy + dy_off + 0.15, 0.84), CREAM, 0, 'furniture', owner='dining_hall')
            for dx_l in (-0.16, 0.16):
                for dy_l in (-0.16, 0.16):
                    k.rect((side_x + dx_l - 0.018, tcy + dy_off + dy_l - 0.018, 0.01, side_x + dx_l + 0.018, tcy + dy_off + dy_l + 0.018, 0.415), DARK, 0, 'furniture', owner='dining_hall')
    _register_furniture_box(k, tx0 - 0.40, ty0 - 0.40, tx1 + 0.40, ty1 + 0.40, 0, 'dining_hall', 'dining-set', 'dining_hall/table')

    # 6. Widened 156 sq ft Open SE Modular Kitchen (Dark Olive Granite + Aesthetic Wood Lower Cupboards) + Expanded 52 sq ft Store Room + Wash
    _build_vt_p3_kitchen_and_store(k, scene, H)

    # 7. VERY GRAND SW Ground Master Suite Wing (352.0 sq ft total: 256 sf Suite + 33 sf Dressing + 63 sf Spa Bath!)
    #    Grand 16' x 16' Master Suite (`x=0..16', y=24..40'`): King bed against East wall facing bright 8' West window
    _add_bed_assembly(k, 9.6, 30.8, 15.78, 37.0, 'east', 0, H, 'master_bedroom')
    _add_pleated_curtains(k, 0.24, 27.6, 0.46, 36.4, 0, H, 'master_bedroom/west-curtain', PRIV_SAGE)
    _add_pleated_curtains(k, 3.6, 39.50, 12.4, 39.72, 0, H, 'master_bedroom/south-curtain', PRIV_ROSE)
    for ti, ty_ft in enumerate((32.1, 33.9, 35.7)):
        add_part2_framed_art(k, relief, 15.74, ty_ft, 1.88, 'east', 0.46, 0.62, (ROSE, SAGE, PEACOCK)[ti], 0, f'master_bedroom/art-{ti}')
    #    Generous West & South Master Sitting Lounge (2 chairs + coffee table + rug!)
    add_lounge_chair(k, local_m(2.8, 30.2), pi / 2 - 0.25, floor=0, owner='master_bedroom/reading-chair-n', z_offset=0.009)
    add_lounge_chair(k, local_m(2.8, 35.4), -pi / 2 + 0.25, floor=0, owner='master_bedroom/reading-chair-s', z_offset=0.009)
    add_coffee_table(k, local_m(4.0, 32.8), radius=0.32, floor=0, owner='master_bedroom/reading-table', z_offset=0.009)
    mr0, mry0, mr1, mry1 = box_m(1.3, 28.8, 6.2, 36.8)
    k.rect((mr0, mry0, 0.009, mr1, mry1, 0.015), 'va-rug-border', 0, 'rug', 'master_bedroom/lounge-rug-b', 'master_bedroom')
    k.rect((mr0 + 0.08, mry0 + 0.08, 0.011, mr1 - 0.08, mry1 - 0.08, 0.017), RUG, 0, 'rug', 'master_bedroom/lounge-rug', 'master_bedroom')
    #    Media console & 55" OLED TV on North wall (x=2.4..9.4', y=24.0', clear of dressing portal x=11.75..14.75'!)
    _add_tv_wall_assembly(k, 'north', 24.0, 3.0, 9.2, 0, H, 'master_bedroom', 'tv-55in', 1.38, 0.78)
    add_recessed_downlights(k, [local_m(4.0, 29.0), local_m(4.0, 35.5), local_m(11.5, 29.0), local_m(11.5, 35.5)], H - 0.20, floor=0, power=14.0, owner='master_bedroom/lights')

    #    Walk-In Master Dressing (`x=10.5..16.0', y=18.5..24.0'`, 30.25 sq ft)
    md0, mdy0, md1, mdy1 = box_m(14.3, 18.9, 15.75, 23.6)
    k.rect((md0, mdy0, 0.01, md1, mdy1, 2.40), DARK, 0, 'furniture', 'master_dressing/wardrobe-0', 'master_dressing')
    _register_furniture_box(k, md0, mdy0, md1, mdy1, 0, 'master_dressing', 'wardrobe', 'master_dressing/wardrobe-0')
    add_recessed_downlights(k, [local_m(13.2, 21.2)], H - 0.20, floor=0, power=11.0, owner='master_dressing/lights')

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


def _build_f1_care_bed_options(scene: dict, kit: SceneKit, H: float) -> dict:
    """Build Tirumala 12's exact 3-position profiling care bed (Raised / Gentle recline / Flat) on FIRST FLOOR (`z = H`),
    aligned facing South toward the 55\" OLED TV wall in the 331.5 sq ft Grand First-Floor Home ICU Hall."""
    owner = 'u_home_icu/reclining-bed'
    nodes = {n['id']: n for n in scene['nodes']}
    scene['nodes'][:] = [n for n in scene['nodes'] if n.get('owner') != 'u_home_icu/bed' and n.get('id') != 'u_home_icu/bed-base']
    for tbl in ('furniture', 'colliders'):
        scene[tbl][:] = [row for row in scene[tbl] if row.get('id') != 'u_home_icu/bed']
    scene['materials'][CARE_IVORY] = dict(color='#f5f3e9', roughness=0.44)
    scene['materials'][CARE_TEAL] = dict(color='#49857e', roughness=0.45)

    rug = nodes['u_home_icu/area-rug']
    tv = nodes['u_home_icu/tv-55in']
    # Local +Y of _LocalFrame at yaw = pi/2 points along -X (South in FloorForge coords -> facing TV on y=22.0'!)
    centre = (nodes['u_home_icu/bed-base']['position'][0], tv['position'][1])
    z_rug_top = rug['position'][2] + rug['scale'][2] / 2.0
    f = _LocalFrame(kit, centre, pi / 2.0, z_rug_top, floor=1, owner=owner)
    kit.furnishing('reclining-bed', {'id': 'u_home_icu', 'floor': 1}, f.poly(-0.565, 0.565, -1.112, 1.112))
    scene['furniture'].append(kit.furniture[-1])
    scene['colliders'].append(kit.colliders[-1])

    start = len(kit.nodes)
    _care_chassis(f)
    for i, n in enumerate(kit.nodes[start:]):
        n['id'] = f'{owner}-frame-{i}'
        n['floor'] = 1
        # `_panel()` in tirumala_12_care.py hardcodes rot=(pi/2, 0, pi/2|0) without adding f.rot;
        # rotate its Z-Euler by f.rot so head/foot boards & side rails align cleanly with the bed!
        r = n.get('rotation')
        if r and abs(float(r[0]) - pi / 2.0) < 0.02 and abs(float(r[1])) < 0.02:
            n['rotation'] = [r[0], r[1], round(float(r[2]) + f.rot, 6)]
        scene['nodes'].append(n)

    options = {}
    for key, label, back, knee, colour in (
        ('raised', 'Raised', 53, 17, '#49857e'),
        ('relaxed', 'Gentle recline', 28, 9, '#91a991'),
        ('original', 'Flat', 0, 0, '#f5f3e9'),
    ):
        start = len(kit.nodes)
        _care_profile(f, radians(back), radians(knee))
        parts = kit.nodes[start:]
        for i, n in enumerate(parts):
            n['floor'] = 1
            if n['id'].startswith('object-') or n['id'].startswith('home_icu/'):
                n['id'] = f'{owner}-{key}-{i}'
        options[key] = (label, colour, parts)
    return options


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
    ncx, ncy = 0.5 * (nt0 + nt1), 0.5 * (nty0 + nty1)
    k.node(k.cyl, PEACOCK, (ncx, ncy, H + 0.70), (0.09, 0.09, 0.22), floor=1, role='fixture', owner='u_home_icu')
    k.node(k.cyl, CREAM, (ncx, ncy, H + 0.90), (0.15, 0.15, 0.22), floor=1, role='fixture', owner='u_home_icu')
    k.light((ncx, ncy, H + 0.90), 8.0, '#ffe8be', 'lamp')
    _register_furniture_box(k, nt0, nty0, nt1, nty1, 1, 'u_home_icu', 'nightstand', 'u_home_icu/nightstand')
    #    Medical wellness cabinet + tilted patient monitor console on East side of TV wall
    wc0, wcy0, wc1, wcy1 = box_m(33.7, 19.6, 35.4, 21.7)
    k.rect((wc0, wcy0, H + 0.02, wc1, wcy1, H + 0.80), TEAK, 1, 'furniture', 'u_home_icu/wellness-cabinet', 'u_home_icu')
    k.rect((wc0 - 0.01, wcy0 - 0.01, H + 0.80, wc1 + 0.01, wcy1 + 0.01, H + 0.84), 't11-kitchen-quartzite', 1, 'furniture', owner='u_home_icu')
    wcx, wcy = 0.5 * (wc0 + wc1), 0.5 * (wcy0 + wcy1)
    k.node(k.cyl, 'va-aluminum', (wcx, wcy, H + 0.94), (0.022, 0.022, 0.20), floor=1, role='detail', owner='u_home_icu')
    k.node(k.cube, IRON, (wcx, wcy + 0.02, H + 1.12), (0.36, 0.032, 0.24), (0.0, 0.0, 0.30), 1, 'detail', 'u_home_icu/patient-monitor', 'u_home_icu')
    k.node(k.cube, 'va-monitor-accent', (wcx, wcy + 0.038, H + 1.12), (0.33, 0.008, 0.21), (0.0, 0.0, 0.30), 1, 'detail', owner='u_home_icu')
    _register_furniture_box(k, wc0, wcy0, wc1, wcy1, 1, 'u_home_icu', 'wellness-cabinet', 'u_home_icu/wellness-cabinet')
    #    West Family Sitting Lounge right inside the 331.5 sq ft Home ICU Hall (leaving wide >= 3'6" corridor to Caregiver & Bath!)
    _build_sofa(k, (17.8, 12.6), pi / 2.0, 2.15, 0.88, CREAM, (SAGE, PEACOCK), 1, 'u_home_icu', 'u_home_icu/family-sofa', z0=H + 0.009)
    add_lounge_chair(k, local_m(14.6, 16.6), -0.45, floor=1, owner='u_home_icu/companion-chair-w', z_offset=H + 0.009)
    add_lounge_chair(k, local_m(21.6, 16.6), 0.45, floor=1, owner='u_home_icu/companion-chair-e', z_offset=H + 0.009)
    add_coffee_table(k, local_m(18.0, 16.2), radius=0.44, floor=1, owner='u_home_icu/lounge-table', z_offset=H + 0.009)
    lr0, lry0, lr1, lry1 = box_m(13.2, 11.6, 22.8, 18.6)
    k.rect((lr0, lry0, H + 0.009, lr1, lry1, H + 0.017), RUG, 1, 'rug', 'u_home_icu/lounge-rug', 'u_home_icu')
    _build_ceiling_fan(k, (17.2, 15.2), 2 * H - 0.20, 1, 'u_home_icu/fan-west')
    _build_ceiling_fan(k, (29.5, 15.2), 2 * H - 0.20, 1, 'u_home_icu/fan-east')
    _add_pleated_curtains(k, 12.0, 9.22, 21.5, 9.44, 1, H, 'u_home_icu/north-curtain', WHITE)
    add_recessed_downlights(k, [local_m(14.5, 12.5), local_m(20.5, 12.5), local_m(29.5, 12.5), local_m(14.5, 19.5), local_m(29.5, 19.5)], 2 * H - 0.20, floor=1, power=14.0, owner='u_home_icu/lights')

    # 3. Caregiver / Nurse Suite (`x=0..10.5', y=2..13'`, 115.5 sq ft) & Barrier-Free Home ICU Spa Bath (`x=0..10.5', y=13..19.5'`, 68.25 sq ft)
    cb0, cby0, cb1, cby1 = box_m(0.5, 4.0, 4.0, 10.6)
    k.rect((cb0, cby0, H + 0.02, cb1, cby1, H + 0.42), TEAK, 1, 'furniture', 'u_caregiver/bed-base', 'u_caregiver')
    k.rect((cb0 + 0.04, cby0 + 0.04, H + 0.42, cb1 - 0.04, cby1 - 0.04, H + 0.56), CREAM, 1, 'furniture', 'u_caregiver/mattress', 'u_caregiver')
    k.rect((cb1 - 0.52, cby0 + 0.08, H + 0.56, cb1 - 0.08, cby1 - 0.08, H + 0.70), SAGE, 1, 'furniture', 'u_caregiver/pillow', 'u_caregiver')
    _register_furniture_box(k, cb0, cby0, cb1, cby1, 1, 'u_caregiver', 'single-bed', 'u_caregiver/bed')
    cw0, cwy0, cw1, cwy1 = box_m(8.5, 2.3, 10.2, 6.8)
    k.rect((cw0, cwy0, H + 0.01, cw1, cwy1, H + 2.25), TEAK, 1, 'furniture', 'u_caregiver/wardrobe', 'u_caregiver')
    _register_furniture_box(k, cw0, cwy0, cw1, cwy1, 1, 'u_caregiver', 'wardrobe', 'u_caregiver/wardrobe')
    add_recessed_downlights(k, [local_m(5.2, 7.5)], 2 * H - 0.20, floor=1, power=12.0, owner='u_caregiver/lights')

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
    _add_pleated_curtains(k, 0.24, 28.0, 0.46, 37.2, 1, H, 'u_medium_bedroom/west-curtain', PRIV_SAGE)
    _add_pleated_curtains(k, 3.0, 39.52, 12.2, 39.74, 1, H, 'u_medium_bedroom/south-curtain', PRIV_SAGE)
    for ti, ty_ft in enumerate((32.5, 34.3, 36.1)):
        add_part2_framed_art(k, assets['relief'], 15.74, ty_ft, H + 1.84, 'east', 0.46, 0.62, (SAGE, ROSE, PEACOCK)[ti], 1, f'u_medium_bedroom/art-{ti}')
    add_lounge_chair(k, local_m(2.8, 30.8), pi / 2 - 0.25, floor=1, owner='u_medium_bedroom/reading-chair-n', z_offset=H + 0.009)
    add_lounge_chair(k, local_m(2.8, 36.0), -pi / 2 + 0.25, floor=1, owner='u_medium_bedroom/reading-chair-s', z_offset=H + 0.009)
    add_coffee_table(k, local_m(4.0, 33.4), radius=0.30, floor=1, owner='u_medium_bedroom/reading-table', z_offset=H + 0.009)
    gr0, gry0, gr1, gry1 = box_m(1.3, 29.4, 6.0, 37.4)
    k.rect((gr0, gry0, H + 0.009, gr1, gry1, H + 0.015), 'va-rug-border', 1, 'rug', 'u_medium_bedroom/lounge-rug-b', 'u_medium_bedroom')
    k.rect((gr0 + 0.07, gry0 + 0.07, H + 0.011, gr1 - 0.07, gry1 - 0.07, H + 0.017), RUG, 1, 'rug', 'u_medium_bedroom/lounge-rug', 'u_medium_bedroom')
    #    Console + wardrobe niche on solid North-East wall (`x=6.8..10.4', y=25.25'`)
    sc0, scy0, sc1, scy1 = box_m(6.8, 25.25, 10.4, 26.55)
    k.rect((sc0, scy0, H + 0.02, sc1, scy1, H + 0.78), TEAK, 1, 'furniture', 'u_medium_bedroom/console', 'u_medium_bedroom')
    k.rect((sc0 - 0.01, scy0 - 0.01, H + 0.78, sc1 + 0.01, scy1 + 0.01, H + 0.82), 't11-kitchen-quartzite', 1, 'furniture', owner='u_medium_bedroom/console')
    _bouquet(k, assets['bouquet'], (0.5 * (sc0 + sc1), 0.5 * (scy0 + scy1), H + 0.82), 'u_medium_bedroom/console', size=0.80, floor=1)
    _register_furniture_box(k, sc0, scy0, sc1, scy1, 1, 'u_medium_bedroom', 'console', 'u_medium_bedroom/console')
    add_recessed_downlights(k, [local_m(4.2, 30.0), local_m(4.2, 36.2), local_m(11.8, 30.0), local_m(11.8, 36.2)], 2 * H - 0.20, floor=1, power=14.0, owner='u_medium_bedroom/lights')

    # 5. CONVERTED SE SMALL GUEST & STUDY BEDROOM (`x=36.0..44.5', y=24.0..40.0'`, 136.0 sq ft, NO attached bathroom!)
    #    a) Tailored Single Bed (`3'4" x 6'6"`, headboard against West wall `x=36.25..42.85', y=34.2..37.6'`)
    gs_own = 'u_guest_study/single-bed'
    sb0, sby0, sb1, sby1 = box_m(36.35, 34.4, 42.95, 37.8)
    k.rect((sb0, sby1 - 0.10, H + 0.02, sb1, sby1, H + 1.08), TEAK, 1, 'furniture', 'u_guest_study/headboard', gs_own)
    k.rect((sb0, sby0, H + 0.04, sb1, sby1 - 0.06, H + 0.42), TEAK, 1, 'furniture', 'u_guest_study/bed-base', gs_own)
    k.rect((sb0 + 0.04, sby0 + 0.04, H + 0.42, sb1 - 0.04, sby1 - 0.10, H + 0.58), WHITE, 1, 'furniture', 'u_guest_study/mattress', gs_own)
    k.rect((sb0 + 0.06, sby0 + 0.06, H + 0.54, sb1 - 0.06, sby0 + 1.25, H + 0.61), SAGE, 1, 'furniture', 'u_guest_study/duvet', gs_own)
    k.rect((sb0 + 0.14, sby1 - 0.52, H + 0.58, sb1 - 0.14, sby1 - 0.14, H + 0.72), CREAM, 1, 'furniture', 'u_guest_study/pillow', gs_own)
    _register_furniture_box(k, sb0, sby0, sb1, sby1, 1, 'u_guest_study', 'single-bed', gs_own)
    #    Bedside nightstand + warm lamp (`x=36.35..38.0', y=32.4..34.0'`)
    gn0, gny0, gn1, gny1 = box_m(36.35, 32.4, 38.0, 34.0)
    k.rect((gn0, gny0, H + 0.02, gn1, gny1, H + 0.54), TEAK, 1, 'furniture', 'u_guest_study/nightstand', 'u_guest_study')
    gncx, gncy = 0.5 * (gn0 + gn1), 0.5 * (gny0 + gny1)
    k.node(k.cyl, PEACOCK, (gncx, gncy, H + 0.65), (0.08, 0.08, 0.18), floor=1, role='fixture', owner='u_guest_study')
    k.node(k.cyl, CREAM, (gncx, gncy, H + 0.82), (0.13, 0.13, 0.18), floor=1, role='fixture', owner='u_guest_study')
    k.light((gncx, gncy, H + 0.82), 7.5, '#ffe8be', 'lamp')
    _register_furniture_box(k, gn0, gny0, gn1, gny1, 1, 'u_guest_study', 'nightstand', 'u_guest_study/nightstand')
    #    b) Dedicated Computer Table / Workstation along the sunlit East Window (`x=41.6..43.9', y=27.8..32.6'`, clear of curtains!)
    dk_own = 'u_guest_study/computer-table'
    dk0, dky0, dk1, dky1 = box_m(41.6, 27.8, 43.9, 32.6)
    dcx, dcy = 0.5 * (dk0 + dk1), 0.5 * (dky0 + dky1)
    tz = H + 0.76
    k.rect((dk0, dky0, H + 0.72, dk1, dky1, tz), TEAK, 1, 'furniture', 'u_guest_study/computer-desk-top', dk_own)
    for lx in (dk0 + 0.08, dk1 - 0.08):
        k.rect((lx - 0.024, dky0 + 0.06, H + 0.01, lx + 0.024, dky1 - 0.06, H + 0.72), DARK, 1, 'furniture', owner=dk_own)
    #    27" Monitor + Keyboard + Mouse + Brass Desk Lamp facing East window
    k.rect((dcx - 0.34, dky0 + 0.08, tz + 0.14, dcx + 0.34, dky0 + 0.12, tz + 0.50), IRON, 1, 'detail', 'u_guest_study/monitor-bezel', dk_own)
    k.rect((dcx - 0.32, dky0 + 0.12, tz + 0.16, dcx + 0.32, dky0 + 0.13, tz + 0.48), 'va-monitor-screen', 1, 'detail', 'u_guest_study/monitor-screen', dk_own)
    k.rect((dcx - 0.04, dky0 + 0.06, tz, dcx + 0.04, dky0 + 0.14, tz + 0.18), 'va-aluminum', 1, 'detail', owner=dk_own)
    k.rect((dcx - 0.22, dcy + 0.04, tz, dcx + 0.22, dcy + 0.18, tz + 0.018), IRON, 1, 'detail', owner=dk_own)
    k.node(k.cyl, BRASS, (dk1 - 0.14, dky0 + 0.16, tz + 0.18), (0.04, 0.04, 0.34), floor=1, role='fixture', owner=dk_own)
    k.node(k.sphere, 'cove_led_warm', (dk1 - 0.14, dky0 + 0.22, tz + 0.34), (0.04, 0.04, 0.03), floor=1, role='cove', owner=dk_own)
    _register_furniture_box(k, dk0, dky0, dk1, dky1, 1, 'u_guest_study', 'computer-table', dk_own)
    #    Ergonomic Study Chair tucked cleanly in front of the computer table (`x=40.4', y=30.2'`)
    chx, chy = local_m(40.4, 30.2)
    k.node(k.cyl, IRON, (chx, chy, H + 0.24), (0.026, 0.026, 0.40), floor=1, role='furniture', owner=dk_own)
    k.rect((chx - 0.22, chy - 0.22, H + 0.44, chx + 0.22, chy + 0.22, H + 0.50), IRON, 1, 'furniture', 'u_guest_study/desk-chair', dk_own)
    k.rect((chx - 0.20, chy + 0.18, H + 0.50, chx + 0.20, chy + 0.24, H + 1.00), DARK, 1, 'furniture', owner=dk_own)
    #    Framed botanical art + rug + pleated curtains + downlights
    add_part2_framed_art(k, assets['relief'], 36.26, 36.1, H + 1.72, 'west', 0.80, 1.00, PEACOCK, 1, 'u_guest_study/art')
    _add_pleated_curtains(k, 44.04, 27.6, 44.28, 35.6, 1, H, 'u_guest_study/east-curtain', WHITE)
    add_recessed_downlights(k, [local_m(40.2, 28.0), local_m(40.2, 35.5)], 2 * H - 0.20, floor=1, power=13.0, owner='u_guest_study/lights')

    # 6. First-Floor Lift & Atrium Foyer Console along x=10.5' (concealing SW Bath cleanly)
    fc0, fcy0, fc1, fcy1 = box_m(10.74, 22.4, 11.74, 24.7)
    k.rect((fc0, fcy0, H + 0.02, fc1, fcy1, H + 0.78), TEAK, 1, 'furniture', 'u_family_gallery/foyer-console', 'u_family_gallery')
    k.rect((fc0 - 0.01, fcy0 - 0.02, H + 0.78, fc1 + 0.01, fcy1 + 0.02, H + 0.82), 't11-kitchen-quartzite', 1, 'furniture', owner='u_family_gallery/foyer-console')
    _bouquet(k, assets['bouquet'], (0.5 * (fc0 + fc1), 0.5 * (fcy0 + fcy1), H + 0.82), 'u_family_gallery/foyer-console', size=0.78, floor=1)
    _register_furniture_box(k, fc0, fcy0, fc1, fcy1, 1, 'u_family_gallery', 'console', 'u_family_gallery/foyer-console')
    add_recessed_downlights(k, [local_m(19.0, 28.5), local_m(22.5, 23.6), local_m(34.3, 28.8)], 2 * H - 0.20, floor=1, power=13.0, owner='u_family_gallery/lights')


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
    add_recessed_downlights(k, [local_m(dx, dy) for dx in (15.0, 22.0, 29.0, 34.0) for dy in (12.5, 20.5)], z_ceil - 0.01, floor=2, power=14.0, owner='s_office_tv_hall/lights')

    # Coastal Family TV Lounge + Executive Dual-Monitor Studio
    _build_coastal_sofa(k, (17.2, 11.2), pi / 2.0, 2.35, 0.90, 2, 's_office_tv_hall', 's_office_tv_hall/sofa', z2)
    add_coffee_table(k, local_m(17.2, 14.8), radius=0.44, floor=2, owner='s_office_tv_hall/coffee-table', z_offset=z2 + 0.009)
    rg0, rgy0, rg1, rgy1 = box_m(13.4, 12.2, 21.0, 17.8)
    k.rect((rg0, rgy0, z2 + 0.009, rg1, rgy1, z2 + 0.017), RUG, 2, 'rug', 's_office_tv_hall/rug', 's_office_tv_hall')
    _add_tv_wall_assembly(k, 'east', 35.9, 9.8, 15.8, 2, H, 's_office_tv_hall', 'tv-65in', 1.48, 0.84)

    dx0, dy0, dx1, dy1 = box_m(26.2, 17.6, 32.4, 20.2)
    k.rect((dx0, dy0, z2 + 0.72, dx1, dy1, z2 + 0.765), TEAK, 2, 'furniture', 's_office_tv_hall/desk-top', 's_office_tv_hall')
    for lx in (dx0 + 0.10, dx1 - 0.10):
        k.rect((lx - 0.025, dy0 + 0.08, z2 + 0.02, lx + 0.025, dy1 - 0.08, z2 + 0.72), DARK, 2, 'furniture', owner='s_office_tv_hall')
    dcx, dcy = 0.5 * (dx0 + dx1), 0.5 * (dy0 + dy1)
    for off in (-0.30, 0.30):
        k.rect((dcx + off - 0.24, dcy - 0.02, z2 + 0.88, dcx + off + 0.24, dcy + 0.015, z2 + 1.18), IRON, 2, 'detail', owner='s_office_tv_hall')
        k.rect((dcx + off - 0.22, dcy - 0.026, z2 + 0.90, dcx + off + 0.22, dcy - 0.020, z2 + 1.16), 'va-monitor-screen', 2, 'detail', owner='s_office_tv_hall')
    _register_furniture_box(k, dx0, dy0, dx1, dy1, 2, 's_office_tv_hall', 'desk', 's_office_tv_hall/desk')

    # Upper Lift & Arrival Hall Console & Art
    c0, cy0, c1, cy1 = box_m(12.2, 31.6, 15.6, 32.7)
    k.rect((c0, cy0, z2 + 0.78, c1, cy1, z2 + 0.82), DARK, 2, 'furniture', 's_lobby_passage/console', 's_lobby_passage')
    add_part2_framed_art(k, assets['relief'], 13.9, 32.74, z2 + 1.66, 'south', 0.88, 1.10, PEACOCK, 2, 's_lobby_passage/art')
    add_recessed_downlights(k, [local_m(15.5, 28.5), local_m(21.5, 28.5)], z_ceil - 0.01, floor=2, power=13.0, owner='s_lobby_passage/lights')


def apply_vt_p3_finishes(scene: dict, H: float) -> None:
    """Register Tirumala 12 floor/kitchen/wardrobe/porch finish options, dress master beds,
    and mount the 3-position interactive profiling care bed on FIRST FLOOR (`u_home_icu`)."""
    kit = SceneKit(Random(2727))
    nodes_by_id = {n['id']: n for n in scene['nodes']}
    for room, rot, trim, extra in (
        ('master_bedroom', 0.0, PRIV_ROSE, {}),
        ('u_medium_bedroom', 0.0, LAKE, {}),
    ):
        if room + '/headboard' in nodes_by_id:
            _t12_dress_bed(kit, nodes_by_id, room, rot, trim, **extra)
    scene['assets'].update(kit.assets)
    scene['nodes'].extend(kit.nodes)
    scene['lights'].extend(kit.lights)

    fkit = SceneKit(Random(1327))
    scene['finishOptions'] = []
    if 'u_home_icu/bed-base' in nodes_by_id:
        _register(scene, 'bed', 'Care bed (F1 ICU)', 'raised', _build_f1_care_bed_options(scene, fkit, H))

    scene['materials'].update({
        CREAM_PLAT: dict(kind='quartzite', color='#eed7b5', alt='#bc894e', tile_m=[2.88, 1.81], roughness=0.22, clearcoat=0.17, clearcoat_roughness=0.17, seed=991),
        't12-olive': dict(scene['materials'][LACQUER], color='#575839'),
        ARCH_SAGE: dict(color='#82937b', roughness=0.52),
        't12-sage-trim': dict(color='#91a18a', roughness=0.45),
        't12-sage-panel': dict(color='#7c8d75', roughness=0.56),
        ARCH_CANE: dict(color='#edc58e', alt='#653f24', kind='cane', roughness=0.71, tile_m=[0.30, 0.30], seed=89),
        BRONZE: dict(color='#a06c38', metallic=0.72, roughness=0.32),
        STEEL: dict(color='#c3c9cb', kind='brushed', params=[0.36], roughness=0.36, metallic=0.56, normal=0.12),
        GRAPHITE: dict(color='#24292b', roughness=0.41, metallic=0.18),
        't12-display': dict(color='#c6f1ff', roughness=0.32, emission=0.32),
    })
    for style, (_, _, _, grout, palette) in TILES.items():
        warm = style == 'ivory'
        scene['materials'][f't12-{style}-grout'] = dict(color=grout, roughness=0.84)
        for i, shade in enumerate(palette):
            scene['materials'][f't12-{style}-{i}'] = dict(
                kind='stone' if warm else 'marble', color=shade, alt='#c09c67' if warm else '#b7aaa0',
                seed=235 + i, roughness=0.34 if warm else 0.28, roughness_scale=0.54 if warm else 1.8,
                tile_m=[2.58 + i * 0.28, 2.11 + i * 0.4] if warm else [3.56 + i * 0.43, 3.04 + i * 0.39],
                normal=0.13, clearcoat=0.11, clearcoat_roughness=0.29,
            )

    for group, title, default, target_rooms in (
        ('lounge', 'Living, dining & kitchen', 'pearl', {'living_hall', 'dining_hall', 'bedroom_entry', 'kitchen', 'drawing_room', 'u_home_icu', 's_office_tv_hall', 's_lobby_passage'}),
        ('floors', 'Bedrooms & other dry rooms', 'ivory', {'store', 'master_bedroom', 'master_dressing', 'u_caregiver', 'u_medium_bedroom', 'u_guest_study', 'u_family_gallery', 'u_east_bridge'}),
    ):
        originals = _take(scene, lambda n, tr=target_rooms: n['id'].endswith('/floor') and n['owner'] in tr)
        if originals:
            panels = {style: [] for style in TILES}
            for n in originals:
                shape, top = _floor_polygon(scene['assets'][n['asset']])
                for style in TILES:
                    panels[style].extend(_tile_room(fkit, n, shape, top, style))
            _register(scene, group, title, default, {
                'ivory': ('Ivory · 1,600 mm', '#e9d7ba', panels['ivory']),
                'pearl': ('Pearl · 1,200 mm', '#eeede9', panels['pearl']),
                'original': ('Original', '#d0b794', originals),
            })

    kitchen_owner = 'kitchen/modular-kitchen'
    for group, title, is_island in (('platform', 'Kitchen platform', False), ('island', 'Kitchen island top', True)):
        originals = _take(scene, lambda n, isl=is_island: n['owner'] == kitchen_owner and n['material'] == 'vt3-olive-granite' and ('/prep-' in n['id']) == isl)
        if originals:
            _register(scene, group, title, 'olive_granite', {
                'olive_granite': ('Olive dark granite', '#243127', originals),
                'cream': ('Cream quartzite', '#e4ca9e', [dict(n, material=CREAM_PLAT) for n in originals]),
                'original': ('Warm marble', '#f1eadc', [dict(n, material='t11-kitchen-quartzite') for n in originals]),
            })
    fronts = _take(scene, lambda n: n['owner'] == kitchen_owner and n['material'] == 'vt3-wood-cabinet')
    if fronts:
        _register(scene, 'cabinets', 'Kitchen cupboards', 'warm_wood', {
            'warm_wood': ('Warm fluted wood', '#875c3a', fronts),
            'olive': ('Deep olive', '#575839', [dict(n, material='t12-olive') for n in fronts]),
            'sage': ('Sage green', scene['materials'][LACQUER]['color'], [dict(n, material=LACQUER) for n in fronts]),
        })

    wardrobe_specs = [('master_dressing', 14.28, 21.25, 0.0, 4.70 * FT_M, 4, 0)]
    w_choices = {}
    for value, title, colour, builder in (('sage', 'Sage arches', '#82937b', _sage_doors), ('original', 'Original cane', '#d6b68f', _cabinet)):
        start = len(fkit.nodes)
        for room, wx_ft, wy_ft, yaw, width_m, count, level in wardrobe_specs:
            frame = _LocalFrame(fkit, local_m(wx_ft, wy_ft), yaw, level * H, level, room + '/doors')
            builder(frame, width_m, count)
        wnodes = fkit.nodes[start:]
        for i, n in enumerate(wnodes):
            n['id'] = f"vt3_{value}_{n['owner']}_{i}"
        w_choices[value] = (title, colour, wnodes)
    _register(scene, 'wardrobes', 'Wardrobes', 'sage', w_choices)

    slab_list = _take(scene, lambda n: n['id'] == 'car_porch/paving')
    if slab_list:
        slab = slab_list[0]
        ramps = _take(scene, lambda n: n['id'] in ('north-vehicle-ramp', 'east-vehicle-ramp'))
        clay_start = len(fkit.nodes)
        clay_slab = dict(slab)
        _clay_porch(fkit, scene, clay_slab)
        original_porch_nodes = [clay_slab, *fkit.nodes[clay_start:]]
        paving = {
            'flagstone': ('Warm limestone', FLAGSTONE_COLOR, flagstone_porch(fkit, scene, slab)),
            'mahal': ('Raj Mahal brown', CHESTNUT[0], mahal_porch(fkit, scene, slab)),
            'kota': ('Kota grey', KOTA_GREYS[0], kota_porch(fkit, scene, slab)),
            'gold': ('Jaisalmer gold', HONEY[0], gold_porch(fkit, scene, slab)),
            'original': ('Red hexagons', '#903d30', original_porch_nodes),
        }
        for finish_key, (_, _, pnodes) in paving.items():
            pnodes.extend(ramp_paving(fkit, scene, slab, ramps, finish_key))
        _register(scene, 'porch', 'Car porch', 'flagstone', paving)

    scene['assets'].update(fkit.assets)
