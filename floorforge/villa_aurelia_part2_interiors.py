"""Villa Aurelia Part 2: Minimalist High-Craft Interiors, NE Formal Drawing, Pooja Mandir & Finishes."""
from __future__ import annotations

from math import cos, pi, sin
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
from .villa_aurelia_part2_plan import (
    ATRIUM_VOID_FT,
    DRAWING_VERANDAH_SLIDER_SPAN_FT,
    DRAWING_WEST_SLIDER_SPAN_FT,
    SLIDER_HEIGHT_MM,
    STAIR_WELL_FT,
    SUNROOF_VOID_FT,
)

FT_M = 0.3048


def build_va_p2_stair(k: SceneKit, H: float) -> None:
    """Build 18-riser 3-flight clean monolithic white U-stair inside x=[17.0..33.0'], y=[33.0..40.0']."""
    ix0, iy0, ix1, iy1 = box_m(20.5, 33.0, 29.5, 36.5)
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

        dy1 = 3.5 / 2.0
        for i in range(2):
            ya = 33.0 + i * dy1
            step_block(29.5, ya, 33.0, ya + dy1, i + 1, f'f1-tread-{i+1}', bot_override=z0 if f_idx == 0 else None)
        r_se = 3
        se_bot = z0 if f_idx == 0 else (z0 + r_se * riser - 0.34)
        step_block(29.5, 36.5, 33.0, 40.0, r_se, 'se-landing', is_landing=True, bot_override=se_bot)
        if f_idx == 1:
            _build_raked_prism(k, (ix1, 0.5 * (oy0 + iy0)), (ix0, 0.5 * (oy0 + iy0)), 0.5 * (iy0 - oy0) - 0.004,
                               z0 - 0.14, z0 - 0.01, se_bot, z0 + riser + 0.01, 't12-whitewash', f_idx, 'stair', f'{owner}/f1-waist-slab', owner)
        for i in range(9):
            xb = 29.5 - i * 1.0
            step_block(xb - 1.0, 36.5, xb, 40.0, (r_se + 1) + i, f'f2-tread-{i+1}')
        r_sw = r_se + 10
        sw_bot = z0 + (r_se + 8) * riser - 0.24
        step_block(17.0, 36.5, 20.5, 40.0, r_sw, 'sw-landing', is_landing=True, bot_override=sw_bot)
        _build_raked_prism(k, (0.5 * (ox0 + ix0), iy0), (0.5 * (ox0 + ix0), iy1), 0.5 * (ix0 - ox0) + 0.008,
                           max(z0, z0 + (r_se - 1) * riser - 0.24), z0 + r_se * riser + 0.010,
                           sw_bot, z0 + (r_se + 9) * riser + 0.010, 't12-whitewash', f_idx, 'stair', f'{owner}/f2-waist-slab', owner)
        dy3 = 3.5 / 4.0
        for i in range(4):
            yb = 36.5 - i * dy3
            step_block(17.0, yb - dy3, 20.5, yb, (r_sw + 1) + i, f'f3-tread-{i+1}')
        _build_raked_prism(k, (ix0, 0.5 * (iy1 + oy1)), (ix1, 0.5 * (iy1 + oy1)), 0.5 * (oy1 - iy1) + 0.008,
                           sw_bot, z0 + r_sw * riser + 0.010, z0 + H - 0.42, z0 + (r_sw + 4) * riser + 0.010,
                           't12-whitewash', f_idx, 'stair', f'{owner}/f3-waist-slab', owner)
        inset = 0.052
        _build_raked_white_balustrade(k, (ix1, iy0 - inset), (ix0 - inset, iy0 - inset), z0 + 0.15, z0 + r_se * riser, z0, guard_h, f_idx, f'{owner}/f1-white-guard', owner, start_post=True, end_post=True, post_z_bot_a=z0, post_z_bot_b=se_bot, post_z_top_b=z0 + (r_se + 1) * riser + guard_h + 0.02)
        _build_raked_white_balustrade(k, (ix0 - inset, iy0 - inset), (ix0 - inset, iy1 + inset), z0 + (r_se + 0.85) * riser, z0 + r_sw * riser, z0, guard_h, f_idx, f'{owner}/f2-white-guard', owner, start_post=False, end_post=True, post_z_bot_b=sw_bot, post_z_top_b=z0 + (r_sw + 1) * riser + guard_h + 0.02)
        _build_raked_white_balustrade(k, (ix0 - inset, iy1 + inset), (ix1 - 0.068, iy1 + inset), z0 + (r_sw + 0.85) * riser, z0 + H, z0, guard_h, f_idx, f'{owner}/f3-white-guard', owner, start_post=False, end_post=True, post_z_bot_b=z0 + H - 0.34, post_z_top_b=z0 + H + 1.08)


def build_atrium_and_skylight_va_p2(k: SceneKit, H: float) -> None:
    """Build F1 glass-and-teak balustrades around the 114 sq ft Double-Height Atrium, 3-ring brass
    chandelier, and F2 147.25 sq ft raised louvered glazed outdoor sunroof."""
    ax0, ay0, ax1, ay1 = ATRIUM_VOID_FT
    for tag, pa, pb_guard, pb_fascia in (
        ('west-atrium', (ax0, ay1), (ax0, ay0), (ax0, ay1)),
        ('north-atrium', (ax0, ay0), (ax1, ay0), (ax1, ay0)),
        ('east-atrium', (ax1, ay0), (ax1, ay1 - 0.28), (ax1, ay1)),
    ):
        _build_glass_teak_balustrade(k, pa, pb_guard, H, 1, f'vap2-atrium-guard-{tag}', 'u_open_to_below')
        line = LineString([local_m(*pa), local_m(*pb_fascia)])
        k.poly_mesh(line.buffer(0.024, cap_style=2, join_style=2), H - 0.185, H + 0.004, TEAK, 1, 'fascia', f'vap2-atrium-fascia-{tag}', 'u_open_to_below')

    cx, cy = local_m(24.75, 28.5)
    z_ceil = 2 * H + 0.35
    k.node(k.cyl, BRASS, (cx, cy, z_ceil - 0.02), (0.24, 0.24, 0.04), floor=1, role='fixture', owner='dining_hall/chandelier')
    for ri, (rad, z_ring) in enumerate(((0.62, 4.72), (0.44, 4.15), (0.28, 3.62))):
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

    z2 = 2 * H
    curb_h = 0.42
    roof_z = z2 + curb_h + 0.06
    sx0, sy0, sx1, sy1 = SUNROOF_VOID_FT
    sky_poly = box(*box_m(sx0 + 0.30, sy0 + 0.30, sx1 - 0.05, sy1 - 0.30))
    k.poly_mesh(sky_poly.buffer(0.08, join_style=2).difference(sky_poly.buffer(-0.07, join_style=2)),
                z2, z2 + curb_h, 't12-limestone', 2, 'parapet', 'vap2-skylight-curb', 's_raised_rooflight')
    k.poly_mesh(sky_poly.buffer(0.11, join_style=2).difference(sky_poly.buffer(-0.08, join_style=2)),
                z2 + curb_h, z2 + curb_h + 0.055, 't12-coping', 2, 'coping', 'vap2-skylight-frame', 's_raised_rooflight')
    k.poly_mesh(sky_poly, roof_z, roof_z + 0.024, 'va-skylight-glass', 2, 'pergola-glass', 'vap2-skylight-glass', 's_raised_rooflight')
    lx0, ly0, lx1, ly1 = box_m(sx0 + 0.32, sy0 + 0.32, sx1 - 0.12, sy1 - 0.35)
    n_l = max(14, int(round((lx1 - lx0) / 0.24)))
    for li in range(n_l):
        fx = lx0 + (li + 0.5) * (lx1 - lx0) / n_l
        k.rect((fx - 0.018, ly0, roof_z - 0.095, fx + 0.018, ly1, roof_z - 0.012), TEAK, 2, 'pergola', owner='s_raised_rooflight')
    _build_glass_teak_balustrade(k, (sx1, sy0), (sx1, sy1 - 0.25), z2 + curb_h, 2, 'vap2-sky-guard-east', 's_raised_rooflight')


def _build_va_p2_pooja_mandir(k: SceneKit) -> None:
    """Sacred Carved Makrana Marble Pooja Mandir (x=21.5..25.5', y=11.5..16.0') nestled right beside
    the Main Double Doors & Living Hall (facing East per prime Vastu, with backlit brass jaali & high East clerestory)."""
    px0, py0, px1, py1 = box_m(21.70, 11.70, 25.28, 15.78)
    k.rect((px0, py0, 0.002, px1, py1, 0.010), 't12-makrana', 0, 'finish', 'pooja_room/marble-floor', 'pooja_room')
    ax0, ay0, ax1, ay1 = box_m(24.18, 12.25, 25.24, 15.25)
    cx = 0.5 * (ax0 + ax1)
    k.rect((ax0, ay0, 0.010, ax1, ay1, 0.54), 't12-makrana', 0, 'furniture', 'pooja_room/altar-base', 'pooja_room')
    k.rect((ax0 - 0.02, ay0 + 0.004, 0.54, ax1 + 0.02, ay1 + 0.03, 0.585), 't11-kitchen-quartzite', 0, 'furniture', 'pooja_room/altar-top', 'pooja_room')
    # Backlit brass jaali reredos (z=0.585..1.90, neatly below the z=1.98m East verandah clerestory!)
    k.rect((ax0 + 0.05, ay0 + 0.015, 0.585, ax1 - 0.05, ay0 + 0.042, 1.90), 'cove_led_warm', 0, 'cove', 'pooja_room/jaali-glow', 'pooja_room')
    k.rect((ax0 + 0.04, ay0 + 0.045, 0.585, ax1 - 0.04, ay0 + 0.062, 1.91), 't12-makrana', 0, 'detail', 'pooja_room/jaali-back', 'pooja_room')
    for z_bar in np.linspace(0.70, 1.80, 6):
        k.rect((ax0 + 0.06, ay0 + 0.062, z_bar - 0.008, ax1 - 0.06, ay0 + 0.078, z_bar + 0.008), 'va-jaali-brass', 0, 'detail', owner='pooja_room/mandir')
    for x_bar in np.linspace(ax0 + 0.14, ax1 - 0.14, 5):
        k.rect((x_bar - 0.008, ay0 + 0.062, 0.62, x_bar + 0.008, ay0 + 0.078, 1.88), 'va-jaali-brass', 0, 'detail', owner='pooja_room/mandir')
    halo = trimesh.creation.torus(major_radius=0.18, minor_radius=0.013, major_sections=30, minor_sections=10)
    k.node(k.asset(halo, smooth=True), 'va-jaali-brass', (cx, ay0 + 0.082, 1.26), rot=(pi / 2, 0, 0), floor=0, role='detail', owner='pooja_room/mandir')
    _lathe(k, (cx, ay0 + 0.24, 0.585), [(0, 0), (0.055, 0), (0.022, 0.08), (0.018, 0.22), (0.065, 0.26), (0, 0.27)], BRASS, 0, 'detail', 18, 'pooja_room/mandir')
    k.node(k.sphere, 'cove_led_warm', (cx, ay0 + 0.24, 0.89), (0.028, 0.028, 0.042), floor=0, role='cove', owner='pooja_room/mandir')
    k.light((cx, ay1 + 0.25, 1.65), 14.0, '#ffdfa0', 'lamp')
    mx0, my0, mx1, my1 = box_m(22.15, 12.60, 23.85, 14.90)
    k.rect((mx0, my0, 0.010, mx1, my1, 0.020), RUG, 0, 'rug', 'pooja_room/prayer-mat', 'pooja_room')
    _register_furniture_box(k, ax0, ay0, ax1, ay1, 0, 'pooja_room', 'mandir', 'pooja_room/mandir')


def _build_va_p2_kitchen(k: SceneKit, H: float) -> None:
    """Expanded uncluttered SE L-shaped Sage & Cream modular kitchen (135 sf, x=33.5..47', y=25..35', 10' Car Porch window!)."""
    owner = 'kitchen/modular-kitchen'
    for (x0_ft, y0_ft, x1_ft, y1_ft, tag) in (
        (44.8, 25.4, 46.78, 34.75, 'east-run'),
        (34.4, 25.25, 44.8, 27.25, 'north-run'),
    ):
        cx0, cy0, cx1, cy1 = box_m(x0_ft, y0_ft, x1_ft, y1_ft)
        k.rect((cx0, cy0, 0.02, cx1, cy1, 0.82), LACQUER, 0, 'furniture', f'{owner}/{tag}-base', owner)
        k.rect((cx0 - 0.015, cy0 + 0.002, 0.82, cx1 - 0.002, cy1 + 0.015, 0.86), 't11-kitchen-quartzite', 0, 'furniture', f'{owner}/{tag}-top', owner)
        _register_furniture_box(k, cx0, cy0, cx1, cy1, 0, 'kitchen', 'kitchen-counter', f'{owner}/{tag}')
    hx0, hy0, hx1, hy1 = box_m(45.1, 29.0, 46.6, 31.4)
    k.rect((hx0, hy0, 0.86, hx1, hy1, 0.88), 'blackglass', 0, 'detail', f'{owner}/hob', owner)
    k.rect((hx0 + 0.06, hy0 - 0.04, 1.85, hx1 + 0.04, hy1 + 0.04, 2.02), STEEL, 0, 'fixture', f'{owner}/chimney', owner)
    k.rect((hx0 + 0.24, hy0 - 0.04, 2.02, hx1 - 0.04, hy1 - 0.16, H - 0.20), STEEL, 0, 'fixture', owner=owner)
    # Stainless steel fridge in a sage tall-unit niche on South wall between Store & Wash doors (zero doorway clash!)
    fx0, fy0, fx1, fy1 = box_m(38.65, 32.75, 40.75, 34.78)
    k.rect((fx0, fy0, 0.02, fx1, fy1, 1.82), STEEL, 0, 'furniture', f'{owner}/fridge', owner)
    k.rect((fx0, fy0, 1.86, fx1, fy1, 2.30), LACQUER, 0, 'furniture', f'{owner}/fridge-loft', owner)
    _register_furniture_box(k, fx0, fy0, fx1, fy1, 0, 'kitchen', 'kitchen-fridge', f'{owner}/fridge')
    add_recessed_downlights(k, [local_m(36.0, 28.2), local_m(39.8, 28.2), local_m(43.4, 28.2), local_m(40.5, 31.6)], H - 0.20, floor=0, power=14.0, owner='kitchen/lights')


def furnish_ground_floor_va_p2(k: SceneKit, scene: dict, b: dict, H: float) -> dict:
    """Furnish Ground Floor of Villa Aurelia Part 2 with a calm, minimalist, high-craft aesthetic."""
    scene['materials'].update(PRIV_MATERIALS)
    _soft_forms(k)
    relief = _sprigs(k, flat=True)
    bouquet = _sprigs(k, flat=False)

    # 1. Interactive 3-Panel Ultra-Clear Glass Sliders for NE Formal Drawing Room!
    dvs_x = local_m(DRAWING_VERANDAH_SLIDER_SPAN_FT[0], 11.5)[0]
    dvs_y0, dvs_y1 = sorted((local_m(DRAWING_VERANDAH_SLIDER_SPAN_FT[0], 11.5)[1], local_m(DRAWING_VERANDAH_SLIDER_SPAN_FT[1], 11.5)[1]))
    _build_bypass_4panel_glass_slider(
        k, scene, 'drawing_verandah_slider', 'x', dvs_x, dvs_y0, dvs_y1, SLIDER_HEIGHT_MM / 1000.0,
        track_sign=1.0, park_dir=-1.0, park_limit=local_m(40.2, 11.5)[1],
        wall_thickness=0.12, floor=0, z_base=0.0, exterior_trim_sign=1.0, n_panels=3,
    )
    dws_y = local_m(25.0, DRAWING_WEST_SLIDER_SPAN_FT[0])[1]
    dws_x0, dws_x1 = sorted((local_m(25.0, DRAWING_WEST_SLIDER_SPAN_FT[0])[0], local_m(25.0, DRAWING_WEST_SLIDER_SPAN_FT[1])[0]))
    _build_bypass_4panel_glass_slider(
        k, scene, 'drawing_west_slider', 'y', dws_y, dws_x0, dws_x1, SLIDER_HEIGHT_MM / 1000.0,
        track_sign=-1.0, park_dir=1.0, park_limit=local_m(25.0, 0.45)[0],
        wall_thickness=0.12, floor=0, z_base=0.0, exterior_trim_sign=None, n_panels=3,
    )
    scene['sliderControls'] = [
        {'id': 'drawing_west_slider', 'label': 'Drawing–Living slider', 'title': 'Open or close NE Drawing Room to Grand Living Hall glass slider', 'targets': ['drawing_west_slider']},
        {'id': 'drawing_verandah_slider', 'label': 'Verandah slider', 'title': 'Open or close NE Drawing Room to Grand Central Verandah glass slider', 'targets': ['drawing_verandah_slider']},
        {'id': 'f2_terrace_sliders', 'label': 'F2 Terrace sliders', 'title': 'Open or close Second Floor coastal terrace glass sliders', 'targets': ['sf_hall_west_slider', 'sf_lobby_west_slider', 'sf_hall_north_slider']},
        {'id': 'all_sliders', 'label': 'All sliders', 'title': 'Open or close all glass sliders across Ground & Second Floors', 'targets': ['drawing_west_slider', 'drawing_verandah_slider', 'sf_hall_west_slider', 'sf_lobby_west_slider', 'sf_hall_north_slider']},
    ]

    # 2. NE Formal Drawing Room (230.0 sq ft, x=25..45', y=0..11.5') — Minimalist, Museum-Clean Salon!
    #    1 sculpted cream 3-seater sofa + 1 marble coffee table + 1 lounge chair, leaving the entire
    #    approach to BOTH glass sliders (x=25.5..33.0', y=4.0..11.2') wide open & airy!
    _build_sofa(k, (37.2, 2.7), pi / 2.0, 2.30, 0.88, CREAM, (PEACOCK, ROSE), 0, 'drawing_room', 'drawing_room/sofa-n')
    add_lounge_chair(k, local_m(41.2, 7.6), pi + 0.55, floor=0, owner='drawing_room/chair-e', z_offset=0.009)
    add_coffee_table(k, local_m(37.2, 6.1), radius=0.45, floor=0, owner='drawing_room/coffee-table', z_offset=0.009)
    dr0, dry0, dr1, dry1 = box_m(33.2, 1.8, 42.2, 9.2)
    k.rect((dr0, dry0, 0.009, dr1, dry1, 0.017), RUG, 0, 'rug', 'drawing_room/area-rug', 'drawing_room')
    _add_curtains_and_pelmet(k, 44.38, 1.8, 44.62, 10.0, 0, H, 'drawing_room/east-curtain')
    add_part2_framed_art(k, relief, 42.0, 0.24, 1.68, 'north', 0.80, 1.04, PEACOCK, 0, 'drawing_room/art')

    # 3. Grand Open Living Hall (362.5 sq ft) — Minimalist, High-Craft, Uncluttered!
    #    75" OLED TV centered on Master North wall (y=25.0', x=9.2..16.4') + single pushed-back sofa!
    _add_tv_wall_assembly(k, 'south', 25.0, 9.2, 16.4, 0, H, 'living_hall', 'living_hall/tv-75in', 1.62, 0.91)
    _build_sofa(k, (14.2, 13.0), pi / 2.0, 2.10, 0.88, CREAM, (ROSE, PEACOCK), 0, 'living_hall', 'living_hall/main-sofa')
    add_coffee_table(k, local_m(14.2, 17.2), radius=0.44, floor=0, owner='living_hall/coffee-table', z_offset=0.009)
    add_lounge_chair(k, local_m(10.2, 20.6), -0.55, floor=0, owner='living_hall/accent-chair-w', z_offset=0.009)
    lr0, lry0, lr1, lry1 = box_m(9.6, 11.8, 18.2, 22.0)
    k.rect((lr0, lry0, 0.009, lr1, lry1, 0.017), RUG, 0, 'rug', 'living_hall/main-rug', 'living_hall')
    add_part2_framed_art(k, relief, 8.70, 19.5, 1.66, 'west', 0.92, 1.18, JADE, 0, 'living_hall/gallery-art')

    #    Serene NW Garden Gallery & Quiet Reading Nook overlooking NW & West Garden Gullies!
    #    (Fluted warm-teak console + botanical art triptych + 1 reading chair — ZERO second sofa mess!)
    add_lounge_chair(k, local_m(5.8, 6.0), -0.45, floor=0, owner='living_hall/nw-chair', z_offset=0.009)
    add_coffee_table(k, local_m(8.8, 6.2), radius=0.28, floor=0, owner='living_hall/nw-table', z_offset=0.009)
    #    Fluted teak & cream-quartzite console flush on y=11.5' wall (x=3.8..7.8', strictly clear of walls!)
    gc0, gcy0, gc1, gcy1 = box_m(3.8, 9.95, 7.8, 11.24)
    k.rect((gc0, gcy0, 0.04, gc1, gcy1, 0.80), TEAK, 0, 'furniture', 'living_hall/nw-console-body', 'living_hall/nw-console')
    for fi in range(12):
        fy_rib = gcy0 + 0.06 + fi * (gcy1 - gcy0 - 0.12) / 11.0
        k.rect((gc1 - 0.004, fy_rib - 0.016, 0.08, gc1 + 0.018, fy_rib + 0.016, 0.78), DARK, 0, 'detail', owner='living_hall/nw-console')
    k.rect((gc0 + 0.004, gcy0 - 0.018, 0.80, gc1 + 0.018, gcy1 + 0.018, 0.84), 't11-kitchen-quartzite', 0, 'furniture',
           'living_hall/nw-console-top', 'living_hall/nw-console')
    _register_furniture_box(k, gc0, gcy0, gc1, gcy1, 0, 'living_hall', 'credenza', 'living_hall/nw-console')
    _bouquet(k, bouquet, (0.5 * (gc0 + gc1), 0.5 * (gcy0 + gcy1), 0.84), 'living_hall/nw-console-vase', size=0.80, floor=0)
    for ti, tx_ft in enumerate((4.5, 5.8, 7.1)):
        add_part2_framed_art(k, relief, tx_ft, 11.26, 1.72, 'south', 0.42, 0.58, (PEACOCK, SAGE, ROSE)[ti], 0, f'living_hall/nw-art-{ti}')
    _add_curtains_and_pelmet(k, 9.8, 3.24, 19.2, 3.48, 0, H, 'living_hall/north-curtain')

    # 4. Sacred Pooja Mandir + Expanded Open Double-Height Dining Atrium + Expanded SE Modular Kitchen
    _build_va_p2_pooja_mandir(k)
    tx0, ty0, tx1, ty1 = box_m(23.0, 26.5, 29.6, 29.1)
    tcx, tcy = 0.5 * (tx0 + tx1), 0.5 * (ty0 + ty1)
    k.rect((tx0, ty0, 0.72, tx1, ty1, 0.765), 't11-kitchen-quartzite', 0, 'furniture', 'dining_hall/table-top', 'dining_hall')
    k.rect((tx0 + 0.06, ty0 + 0.06, 0.68, tx1 - 0.06, ty1 - 0.06, 0.72), TEAK, 0, 'furniture', owner='dining_hall')
    for lx in (tx0 + 0.14, tx1 - 0.14):
        for ly in (ty0 + 0.22, ty1 - 0.22):
            k.rect((lx - 0.032, ly - 0.032, 0.01, lx + 0.032, ly + 0.032, 0.72), DARK, 0, 'furniture', owner='dining_hall')
    _bouquet(k, bouquet, (tcx, tcy, 0.765), 'dining_hall/centerpiece', size=0.86, floor=0)
    for side_x, sign_x in ((tx0 - 0.14, -1), (tx1 + 0.14, 1)):
        for dy_off in (-0.54, 0.0, 0.54):
            k.rect((side_x - 0.18, tcy + dy_off - 0.19, 0.44, side_x + 0.18, tcy + dy_off + 0.19, 0.49), SAGE, 0, 'furniture', owner='dining_hall')
            k.rect((side_x + sign_x * 0.16, tcy + dy_off - 0.18, 0.44, side_x + sign_x * 0.20, tcy + dy_off + 0.18, 0.90), TEAK, 0, 'furniture', owner='dining_hall')
            for dx_l in (-0.14, 0.14):
                for dy_l in (-0.15, 0.15):
                    k.rect((side_x + dx_l - 0.018, tcy + dy_off + dy_l - 0.018, 0.01, side_x + dx_l + 0.018, tcy + dy_off + dy_l + 0.018, 0.44), DARK, 0, 'furniture', owner='dining_hall')
    _register_furniture_box(k, tx0 - 0.34, ty0 - 0.20, tx1 + 0.34, ty1 + 0.20, 0, 'dining_hall', 'dining-set', 'dining_hall/table')
    _build_va_p2_kitchen(k, H)

    # 5. SW Palatial Ground Master Suite (210 sf, x=3..17', y=25..40') + Spa Bath (52.25 sf) + Powder Room (22 sf)
    _add_bed_assembly(k, 10.6, 31.4, 16.6, 37.4, 'east', 0, H, 'master_bedroom')
    _add_pleated_curtains(k, 5.0, 39.42, 12.8, 39.66, 0, H, 'master_bedroom/south-curtain', PRIV_ROSE)
    for ti, ty_ft in enumerate((32.6, 34.4, 36.2)):
        add_part2_framed_art(k, relief, 16.70, ty_ft, 1.84, 'east', 0.44, 0.58, (ROSE, SAGE, PEACOCK)[ti], 0, f'master_bedroom/art-{ti}')
    add_lounge_chair(k, local_m(5.2, 33.4), -0.55, floor=0, owner='master_bedroom/reading-chair', z_offset=0.009)
    add_coffee_table(k, local_m(8.2, 34.4), radius=0.28, floor=0, owner='master_bedroom/reading-table', z_offset=0.009)
    wx0, wy0, wx1, wy1 = box_m(8.2, 25.25, 13.6, 27.05)
    k.rect((wx0, wy0, 0.01, wx1, wy1, 2.40), DARK, 0, 'furniture', 'master_bedroom/wardrobe-case', 'master_bedroom')
    _register_furniture_box(k, wx0, wy0, wx1, wy1, 0, 'master_bedroom', 'wardrobe', 'master_bedroom/wardrobe')
    _build_luxury_spa_bath(k, 0, H, 'master_bath', vanity_ft=(5.8, 15.75, 8.22, 17.35), shower_ft=(3.25, 15.75, 5.55, 20.4), wc_ft=(6.4, 19.6, 8.22, 21.8), tub_ft=None, mat_ft=(3.8, 21.6, 6.2, 23.6), sinks=1, wc_wall='east', include_linen_tower=False, include_shower_bench=True, towel_wall=('east', 8.25, 18.4))

    # Modular Guest Powder Room (x=3.0..8.5', y=11.5..15.5')
    pvx0, pvy0, pvx1, pvy1 = box_m(3.35, 11.75, 5.8, 13.05)
    k.rect((pvx0 + 0.02, pvy0, 0.34, pvx1, pvy1, 0.82), DARK, 0, 'furniture', 'powder_room/vanity', 'powder_room')
    k.rect((pvx0 - 0.015, pvy0 - 0.012, 0.82, pvx1 + 0.008, pvy1 + 0.012, 0.87), 't11-kitchen-quartzite', 0, 'furniture', owner='powder_room')
    _lathe(k, (pvx0 + 0.19, 0.5 * (pvy0 + pvy1), 0.87), [(0, 0), (0.09, 0), (0.14, 0.08), (0.135, 0.11), (0, 0.02)], 'quartz_nano_white', 0, 'detail', 20, 'powder_room')
    pw0, pwy0, pw1, pwy1 = box_m(3.35, 13.6, 5.5, 15.20)
    k.rect((pw0, pwy0, 0.008, pw0 + 0.13, pwy1, 1.04), 't12-limestone', 0, 'furniture', owner='powder_room')
    _lathe(k, (pw0 + 0.34, 0.5 * (pwy0 + pwy1), 0.14), [(0, 0), (0.13, 0), (0.18, 0.14), (0.19, 0.28), (0, 0.28)], 'quartz_nano_white', 0, 'furniture', 20, 'powder_room')

    return {'relief': relief, 'bouquet': bouquet}


def furnish_first_floor_va_p2(k: SceneKit, b: dict, H: float, assets: dict) -> None:
    """Furnish F1 cleanly: zero sunk upper furniture, zero wall clips, zero doorway clashes."""
    # Grand NW Master Suite (x=3..20', y=3..14.5') — bed on solid NW wall (nightstands strictly clear of x=3'!), reading nook at North picture window!
    _add_bed_assembly(k, 5.0, 3.30, 11.0, 9.60, 'north', 1, H, 'u_master_bedroom')
    _add_pleated_curtains(k, 12.35, 3.25, 19.45, 3.48, 1, H, 'u_master_bedroom/north-curtain', WHITE)
    for ti, tx_ft in enumerate((6.2, 8.0, 9.8)):
        add_part2_framed_art(k, assets['relief'], tx_ft, 3.24, H + 1.88, 'north', 0.48, 0.64, (SAGE, ROSE, PEACOCK)[ti], 1, f'u_master_bedroom/art-{ti}')
    add_lounge_chair(k, local_m(14.8, 5.8), -pi / 2 + 0.45, floor=1, owner='u_master_bedroom/chair', z_offset=H + 0.009)
    add_coffee_table(k, local_m(17.7, 5.8), radius=0.28, floor=1, owner='u_master_bedroom/table', z_offset=H + 0.009)

    # Walk-in Dressing (x=11.5..16.5', y=14.5..22.5') — wardrobe strictly clear of opening x=11.9..14.7'!
    d0, dy0, d1, dy1 = box_m(15.0, 15.0, 16.25, 21.8)
    k.rect((d0, dy0, H + 0.01, d1, dy1, H + 2.40), DARK, 1, 'furniture', 'u_dressing/wardrobe-0', 'u_dressing')
    _register_furniture_box(k, d0, dy0, d1, dy1, 1, 'u_dressing', 'wardrobe', 'u_dressing/wardrobe-0')
    _build_luxury_spa_bath(k, 1, H, 'u_en_suite', vanity_ft=(6.6, 14.75, 11.22, 16.45), shower_ft=(3.25, 14.75, 6.2, 18.5), wc_ft=(9.0, 20.0, 11.22, 22.2), tub_ft=(3.35, 19.3, 7.8, 22.2), mat_ft=(6.6, 17.6, 9.2, 19.4), sinks=2, wc_wall='south', include_linen_tower=False, include_shower_bench=True, towel_wall=('south', 8.0, 22.22))
    _build_luxury_spa_bath(k, 1, H, 'u_guest_bath', vanity_ft=(6.3, 22.75, 9.8, 24.25), shower_ft=(3.25, 22.75, 5.9, 27.6), wc_ft=(8.5, 24.8, 10.22, 26.8), tub_ft=None, mat_ft=(6.2, 25.0, 8.2, 27.0), sinks=1, wc_wall='east', include_linen_tower=False, include_shower_bench=False, towel_wall=('south', 9.55, 27.72))

    # Cupboard-free SW Guest Suite (x=3..17', y=28..40') — nightstands cleanly clear of South wall!
    _add_bed_assembly(k, 10.6, 32.1, 16.6, 37.9, 'east', 1, H, 'u_medium_bedroom')
    add_lounge_chair(k, local_m(5.4, 32.6), -0.45, floor=1, owner='u_medium_bedroom/chair', z_offset=H + 0.009)
    add_part2_framed_art(k, assets['relief'], 16.70, 35.0, H + 1.82, 'east', 0.80, 1.00, JADE, 1, 'u_medium_bedroom/art')

    # SE Zen Meditation Sanctuary
    for mi, mx_ft in enumerate((36.6, 39.2)):
        px0, py0, px1, py1 = box_m(mx_ft - 1.1, 29.0, mx_ft + 1.1, 32.6)
        k.rect((px0, py0, H + 0.01, px1, py1, H + 0.03), RUG, 1, 'rug', f'u_study_meditation/mat-{mi}', 'u_study_meditation')
        k.node(k.cyl, PEACOCK if mi == 0 else SAGE, (0.5 * (px0 + px1), 0.5 * (py0 + py1), H + 0.09), (0.28, 0.28, 0.12), floor=1, role='furniture', owner='u_study_meditation')
    add_part2_framed_art(k, assets['relief'], 33.24, 30.8, H + 1.66, 'west', 0.90, 1.12, SAGE, 1, 'u_study_meditation/art')

    # Sunlit NE Upper Family Hall Lounge — properly elevated at z0 = H + 0.009!
    _build_sofa(k, (27.4, 5.8), pi / 2.0, 2.25, 0.88, CREAM, (PEACOCK, ROSE), 1, 'u_family_gallery', 'u_family_gallery/sofa', z0=H + 0.009)
    add_coffee_table(k, local_m(27.4, 9.2), radius=0.42, floor=1, owner='u_family_gallery/coffee-table', z_offset=H + 0.009)
    add_lounge_chair(k, local_m(30.2, 10.0), 0.45, floor=1, owner='u_family_gallery/chair', z_offset=H + 0.009)

    # Central East Elevated Covered Terrace: strictly 2 minimal lounge chairs + tea table (NO swing!)
    add_lounge_chair(k, local_m(37.2, 14.8), -pi / 2.0 + 0.35, floor=1, owner='u_large_terrace/chair-n', z_offset=H + 0.029)
    add_lounge_chair(k, local_m(43.0, 14.8), -pi / 2.0 - 0.35, floor=1, owner='u_large_terrace/chair-s', z_offset=H + 0.029)
    add_coffee_table(k, local_m(40.1, 15.8), radius=0.30, floor=1, owner='u_large_terrace/coffee-table', z_offset=H + 0.029)


def furnish_second_floor_va_p2(k: SceneKit, scene: dict, b: dict, H: float, assets: dict) -> None:
    """Furnish F2 Coastal Executive Computer Studio & TV Lounge + West Pergola Terrace."""
    z2 = 2 * H
    for sid, axis, fixed_ft, a_ft, b_ft, park_dir, lim_ft in (
        ('sf_hall_west_slider', 'y', 10.5, 9.6, 19.4, 1.0, 8.2),
        ('sf_lobby_west_slider', 'y', 10.5, 23.8, 30.8, 1.0, 21.5),
        ('sf_hall_north_slider', 'x', 8.0, 22.0, 30.5, -1.0, 32.8),
    ):
        if axis == 'y':
            fy = local_m(fixed_ft, a_ft)[1]
            x0, x1 = sorted((local_m(fixed_ft, a_ft)[0], local_m(fixed_ft, b_ft)[0]))
            _build_bypass_4panel_glass_slider(k, scene, sid, 'y', fy, x0, x1, 2.55, 1.0, park_dir, local_m(fixed_ft, lim_ft)[0], 0.12, 2, z2, None, 2 if 'lobby' in sid else 3)
        else:
            fx = local_m(a_ft, fixed_ft)[0]
            y0, y1 = sorted((local_m(a_ft, fixed_ft)[1], local_m(b_ft, fixed_ft)[1]))
            _build_bypass_4panel_glass_slider(k, scene, sid, 'x', fx, y0, y1, 2.55, 1.0, park_dir, local_m(lim_ft, fixed_ft)[1], 0.12, 2, z2, 1.0, 3)

    rx0, ry0, rx1, ry1 = box_m(10.8, 8.3, 32.7, 20.7)
    for bi in range(9):
        bx = rx0 + (bi + 0.5) * (rx1 - rx0) / 9.0
        k.rect((bx - 0.036, ry0, z2 + H - 0.29, bx + 0.036, ry1, z2 + H - 0.18), TEAK, 2, 'pergola', owner='s_office_tv_hall/rafters')
    _build_ceiling_fan(k, (22.0, 14.5), z2 + H - 0.20, 2, 's_office_tv_hall/fan')

    dx0, dy0, dx1, dy1 = box_m(13.2, 10.6, 18.8, 12.8)
    k.rect((dx0, dy0, z2 + 0.72, dx1, dy1, z2 + 0.765), TEAK, 2, 'furniture', 's_office_tv_hall/desk-top', 's_office_tv_hall')
    for lx in (dx0 + 0.10, dx1 - 0.10):
        k.rect((lx - 0.025, dy0 + 0.08, z2 + 0.02, lx + 0.025, dy1 - 0.08, z2 + 0.72), DARK, 2, 'furniture', owner='s_office_tv_hall')
    dcx, dcy = 0.5 * (dx0 + dx1), 0.5 * (dy0 + dy1)
    for off in (-0.30, 0.30):
        k.rect((dcx + off - 0.24, dcy - 0.02, z2 + 0.88, dcx + off + 0.24, dcy + 0.015, z2 + 1.18), IRON, 2, 'detail', owner='s_office_tv_hall')
        k.rect((dcx + off - 0.22, dcy - 0.026, z2 + 0.90, dcx + off + 0.22, dcy - 0.020, z2 + 1.16), 'va-monitor-screen', 2, 'detail', owner='s_office_tv_hall')
    _register_furniture_box(k, dx0, dy0, dx1, dy1, 2, 's_office_tv_hall', 'desk', 's_office_tv_hall/desk')

    _add_tv_wall_assembly(k, 'south', 21.0, 21.8, 30.8, 2, H, 's_office_tv_hall', 'tv-65in', 1.44, 0.82)
    _build_coastal_sofa(k, (26.2, 13.8), pi / 2.0, 2.35, 0.90, 2, 's_office_tv_hall', 's_office_tv_hall/sofa', z2)
    add_coffee_table(k, local_m(26.2, 17.2), radius=0.44, floor=2, owner='s_office_tv_hall/coffee-table', z_offset=z2 + 0.009)
    add_part2_framed_art(k, assets['relief'], 15.2, 32.74, z2 + 1.66, 'south', 0.88, 1.10, PEACOCK, 2, 's_lobby_passage/art')
    add_lounge_chair(k, local_m(6.8, 15.4), -0.40, floor=2, owner='s_sunset_balcony/chair-n', z_offset=z2 + 0.029)
    add_lounge_chair(k, local_m(6.8, 21.6), 0.40, floor=2, owner='s_sunset_balcony/chair-s', z_offset=z2 + 0.029)
    add_coffee_table(k, local_m(6.8, 18.5), radius=0.34, floor=2, owner='s_sunset_balcony/table', z_offset=z2 + 0.029)


def apply_va_p2_finishes(scene: dict, H: float) -> None:
    """Register Tirumala 12 floor/kitchen/wardrobe/porch finish options & dress beds."""
    kit = SceneKit(Random(2727))
    nodes_by_id = {n['id']: n for n in scene['nodes']}
    for room, rot, trim, extra in (
        ('master_bedroom', 0.0, PRIV_ROSE, {}),
        ('u_master_bedroom', pi / 2.0, LAKE, dict(compact_nightstands=True)),
        ('u_medium_bedroom', 0.0, PRIV_SAGE, dict(rug_size=(2.18, 2.04), rug_v=1.20, compact_nightstands=True)),
    ):
        if room + '/headboard' in nodes_by_id:
            _t12_dress_bed(kit, nodes_by_id, room, rot, trim, **extra)
    scene['assets'].update(kit.assets)
    scene['nodes'].extend(kit.nodes)
    scene['lights'].extend(kit.lights)

    fkit = SceneKit(Random(1327))
    scene['finishOptions'] = []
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
        ('lounge', 'Drawing & living', 'pearl', {'living_hall', 'drawing_room', 's_office_tv_hall', 's_lobby_passage'}),
        ('floors', 'Other dry rooms', 'ivory', {'dining_hall', 'kitchen', 'store', 'master_bedroom', 'u_master_bedroom', 'u_dressing', 'u_medium_bedroom', 'u_study_meditation', 'u_family_gallery', 'u_east_bridge'}),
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
    originals = _take(scene, lambda n: n['owner'] == kitchen_owner and n['material'] == 't11-kitchen-quartzite')
    if originals:
        _register(scene, 'platform', 'Kitchen platform', 'cream', {
            'cream': ('Cream quartzite', '#e4ca9e', [dict(n, material=CREAM_PLAT) for n in originals]),
            'original': ('Original', '#f1eadc', originals),
        })
    fronts = _take(scene, lambda n: n['owner'] == kitchen_owner and n['material'] == LACQUER)
    if fronts:
        _register(scene, 'cabinets', 'Kitchen cabinets', 'original', {
            'original': ('Sage green', scene['materials'][LACQUER]['color'], fronts),
            'olive': ('Deep olive', '#575839', [dict(n, material='t12-olive') for n in fronts]),
        })

    wardrobe_specs = [
        ('master_bedroom', 10.90, 27.08, pi / 2.0, 5.20 * FT_M, 4, 0),
        ('u_dressing', 14.98, 18.40, 0.0, 6.60 * FT_M, 5, 1),
    ]
    w_choices = {}
    for value, title, colour, builder in (('sage', 'Sage arches', '#82937b', _sage_doors), ('original', 'Original cane', '#d6b68f', _cabinet)):
        start = len(fkit.nodes)
        for room, wx_ft, wy_ft, yaw, width_m, count, level in wardrobe_specs:
            frame = _LocalFrame(fkit, local_m(wx_ft, wy_ft), yaw, level * H, level, room + '/doors')
            builder(frame, width_m, count)
        wnodes = fkit.nodes[start:]
        for i, n in enumerate(wnodes):
            n['id'] = f"vap2_{value}_{n['owner']}_{i}"
        w_choices[value] = (title, colour, wnodes)
    _register(scene, 'wardrobes', 'Wardrobes', 'sage', w_choices)

    slab_list = _take(scene, lambda n: n['id'] == 'car_porch/paving')
    if slab_list:
        slab = slab_list[0]
        ramps = _take(scene, lambda n: n['id'] in ('east-vehicle-ramp',))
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
