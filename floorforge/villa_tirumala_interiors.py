"""Villa Tirumala: Luxury Interiors — Tirumala 12 Home ICU Ground Floor + Villa Aurelia First & Second Floors.

Highlights:
  - Ground Floor: Complete Tirumala 12 boutique Home ICU suite (3-position interactive profiling
    care bed aligned dead-on opposite the wall-mounted OLED TV, interactive `icu_west_slider` &
    `icu_north_slider` 3-panel ultra-clear glass doors, wellness cabinet with tilted patient
    monitor, companion reading zone, tall 2,550 mm East covered glass doors), Caregiver suite,
    open Drawing & Living Hall, 8-seater Dining Atrium, Sage & Cream Modular Kitchen with island,
    Ground Master Suite + upgraded Spa Bath.
  - First Floor: Pure rectangular 81 sq ft Double-Height Dining Atrium encircled by straight
    glass-and-teak galleries, 3-ring brass chandelier, expanded 273 sq ft NW Master Suite with
    private terrace door, 50 sq ft 6-door Arched-Cane Walk-In Dressing, Grand 80 sq ft Master Spa
    Bath (soaking tub, double vanity, rain shower), expanded 210 sq ft SW Guest Suite, compact
    85 sq ft NE Zen Meditation Sanctuary, and 40 sq ft SE Shared Bath (strictly over Store/Wash).
  - Second Floor: Villa Aurelia's Coastal Pavilion — 367.5 sq ft Executive Computer Studio &
    Family TV Lounge (exposed warm-teak rafters, walnut ceiling fan, dual-monitor studio, 65" TV,
    coastal-slate 3x2 picture windows, wide 8' open portal from Upper Arrival Hall), L-shaped
    enclosed stairwell (zero dead pocket), and 112.5 sq ft extended outdoor louvered sunroof!
"""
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
from .scene_kit import Kit as SceneKit
from .tirumala_7 import (
    _add_bath_fittings,
    _add_bed_assembly,
    _add_curtains_and_pelmet,
    _add_tv_wall_assembly,
    _build_raked_prism,
    _build_raked_white_balustrade,
    box_m,
    local_m,
)
from .tirumala_9 import _build_bypass_4panel_glass_slider
from .tirumala_12_care import care_bed as _t12_care_bed
from .tirumala_12_finishes import (
    BRONZE,
    CANE as ARCH_CANE,
    CREAM as CREAM_PLAT,
    GRAPHITE,
    SAGE as ARCH_SAGE,
    STEEL,
    TILES,
    _floor_polygon,
    _jaisalmer_steps,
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
    verandah_step,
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
    _art,
    _bouquet,
    _sprigs,
)
from .tirumala_12_verandah import IRON
from .villa_aurelia_interiors import (
    _add_framed_botanical,
    _add_pleated_curtains,
    _build_ceiling_fan,
    _build_coastal_sofa,
    _build_glass_teak_balustrade,
    _build_luxury_spa_bath,
    _build_sofa,
    _register_furniture_box,
)
from .villa_tirumala_plan import (
    ICU_NORTH_SLIDER_SPAN_FT,
    ICU_WEST_SLIDER_SPAN_FT,
    SLIDER_HEIGHT_MM,
    STAIR_WELL_FT,
)

FT_M = 0.3048


def build_tirumala_stair(k: SceneKit, H: float) -> None:
    """Build Villa Tirumala's 18-riser 3-flight U-turn Jaisalmer-gold staircase
    inside x=[17.0, 33.0]', y=[33.0, 40.0]' (exact vertical alignment across all 3 floors;
    Floor 2 is enclosed tightly by full-height walls along x=20.5 and y=36.5 with zero dead pocket)."""
    ix0, iy0, ix1, iy1 = box_m(20.5, 33.0, 29.5, 36.5)
    ox0, oy0, ox1, oy1 = box_m(*STAIR_WELL_FT)
    guard_h = 0.98

    for f_idx in (1,):
        z0 = f_idx * H
        owner = f'stair-{f_idx}'
        n_risers = 18
        riser = H / float(n_risers)

        def step_block(x0_ft: float, y0_ft: float, x1_ft: float, y1_ft: float, r_idx: int, name: str,
                       is_landing: bool = False, bot_override: float | None = None):
            bx0, by0, bx1, by1 = box_m(x0_ft, y0_ft, x1_ft, y1_ft)
            top_z = z0 + r_idx * riser
            if bot_override is not None:
                bot_z = bot_override
            elif is_landing:
                bot_z = max(z0, top_z - 0.22)
            else:
                bot_z = max(z0, top_z - riser - 0.015)
            body_mat = 't12-whitewash' if f_idx == 1 else 'floor_ivory_vitrified_800'
            k.rect((bx0 + 0.012, by0 + 0.012, bot_z, bx1 - 0.012, by1 - 0.012, top_z - 0.032), body_mat, f_idx, 'stair', f'{owner}/{name}-body', owner)
            k.rect((bx0 + 0.004, by0 + 0.004, top_z - 0.032, bx1 - 0.004, by1 - 0.004, top_z), 'cladding_fluted_teak', f_idx, 'stair', f'{owner}/{name}-tread', owner)
            if not is_landing:
                k.rect((bx0 + 0.04, by0 + 0.04, top_z - 0.042, bx1 - 0.04, by1 - 0.04, top_z - 0.032), 'cove_led_warm', f_idx, 'cove', f'{owner}/{name}-led', owner)

        # Flight 1: 2 treads south (x=29.5..33.0', y=33.0 -> 36.5) + SE landing (y=36.5..40.0)
        dy1 = 3.5 / 2.0
        for i in range(2):
            ya = 33.0 + i * dy1
            step_block(29.5, ya, 33.0, ya + dy1, i + 1, f'f1-tread-{i+1}', bot_override=z0 if f_idx == 0 else None)
        r_se = 3
        se_bot = z0 if f_idx == 0 else (z0 + r_se * riser - 0.34)
        step_block(29.5, 36.5, 33.0, 40.0, r_se, 'se-landing', is_landing=True, bot_override=se_bot)
        if f_idx == 1:
            _build_raked_prism(
                k, (ix1, 0.5 * (oy0 + iy0)), (ix0, 0.5 * (oy0 + iy0)), 0.5 * (iy0 - oy0) - 0.004,
                z0 - 0.14, z0 - 0.01, se_bot, z0 + 1.0 * riser + 0.01,
                't12-whitewash', f_idx, 'stair', f'{owner}/f1-waist-slab', owner,
            )

        # Flight 2: 9 treads west along south wall (x=29.5 -> 20.5, y=36.5..40.0) + SW landing (x=17.0..20.5)
        dx2 = 9.0 / 9.0
        for i in range(9):
            xb = 29.5 - i * dx2
            step_block(xb - dx2, 36.5, xb, 40.0, (r_se + 1) + i, f'f2-tread-{i+1}')
        r_sw = r_se + 10
        sw_bot = z0 + (r_se + 8) * riser - 0.24
        step_block(17.0, 36.5, 20.5, 40.0, r_sw, 'sw-landing', is_landing=True, bot_override=sw_bot)
        _build_raked_prism(
            k, (0.5 * (ox0 + ix0), iy0), (0.5 * (ox0 + ix0), iy1), 0.5 * (ix0 - ox0) + 0.008,
            max(z0, z0 + (r_se - 1) * riser - 0.24), z0 + r_se * riser + 0.010,
            sw_bot, z0 + (r_se + 9) * riser + 0.010,
            't12-whitewash', f_idx, 'stair', f'{owner}/f2-waist-slab', owner,
        )

        # Flight 3: 4 treads north along west leg (x=17.0..20.5, y=36.5 -> 33.0)
        dy3 = 3.5 / 4.0
        for i in range(4):
            yb = 36.5 - i * dy3
            step_block(17.0, yb - dy3, 20.5, yb, (r_sw + 1) + i, f'f3-tread-{i+1}')
        _build_raked_prism(
            k, (ix0, 0.5 * (iy1 + oy1)), (ix1, 0.5 * (iy1 + oy1)), 0.5 * (oy1 - iy1) + 0.008,
            sw_bot, z0 + r_sw * riser + 0.010,
            z0 + H - 0.42, z0 + (r_sw + 4) * riser + 0.010,
            't12-whitewash', f_idx, 'stair', f'{owner}/f3-waist-slab', owner,
        )

        inset = 0.052
        p_f1_start = (ix1, iy0 - inset)
        p_se_corner = (ix0 - inset, iy0 - inset)
        p_sw_corner = (ix0 - inset, iy1 + inset)
        p_f3_end = (ix1 - 0.068, iy1 + inset)
        _build_raked_white_balustrade(
            k, p_f1_start, p_se_corner, z0 + 0.15, z0 + r_se * riser, z0, guard_h, f_idx,
            f'{owner}/f1-white-guard', owner, start_post=True, end_post=True,
            post_z_bot_a=z0, post_z_bot_b=se_bot, post_z_top_b=z0 + (r_se + 1) * riser + guard_h + 0.02,
        )
        _build_raked_white_balustrade(
            k, p_se_corner, p_sw_corner, z0 + (r_se + 0.85) * riser, z0 + r_sw * riser, z0, guard_h, f_idx,
            f'{owner}/f2-white-guard', owner, start_post=False, end_post=True,
            post_z_bot_b=sw_bot, post_z_top_b=z0 + (r_sw + 1) * riser + guard_h + 0.02,
        )
        _build_raked_white_balustrade(
            k, p_sw_corner, p_f3_end, z0 + (r_sw + 0.85) * riser, z0 + H, z0, guard_h, f_idx,
            f'{owner}/f3-white-guard', owner, start_post=False, end_post=True,
            post_z_bot_b=z0 + H - 0.34, post_z_top_b=z0 + H + 1.08,
        )


def build_double_height_atrium_and_skylight(k: SceneKit, H: float) -> None:
    """Build F1's 3-sided frameless glass-and-teak balustrades around the 9'x9' pure rectangular
    Double-Height Dining Atrium, the 3-ring brushed-brass chandelier, and F2's extended 112.5 sq ft
    outdoor raised louvered glazed sunroof covering BOTH the Dining Atrium and 3-floor inner Stair Well!"""
    void_edges = [
        ('west-atrium', (20.5, 33.0), (20.5, 24.0), (20.5, 33.0)),
        ('north-atrium', (20.5, 24.0), (29.5, 24.0), (29.5, 24.0)),
        ('east-atrium', (29.5, 24.0), (29.5, 32.72), (29.5, 33.0)),
    ]
    for tag, pa, pb_guard, pb_fascia in void_edges:
        _build_glass_teak_balustrade(k, pa, pb_guard, H, 1, f'vt-atrium-guard-{tag}', 'u_open_to_below')
        line = LineString([local_m(*pa), local_m(*pb_fascia)])
        k.poly_mesh(line.buffer(0.024, cap_style=2, join_style=2), H - 0.185, H + 0.004, TEAK, 1, 'fascia', f'vt-atrium-fascia-{tag}', 'u_open_to_below')

    # Sculptural 3-Ring Brushed Champagne-Brass Atrium Chandelier centered over Dining Table
    cx, cy = local_m(26.2, 28.5)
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
    k.light((cx, cy, 3.55), 32.0, '#ffebd0', 'pendant')
    k.light((cx, cy, 4.85), 24.0, '#fff2df', 'pendant')

    # Floor-2 Full 112.50 sq ft Outdoor Raised Louvered Glazed Sunroof (x=20.5..29.5', y=24.0..36.5')
    z2 = 2 * H
    curb_h = 0.42
    roof_z = z2 + curb_h + 0.06
    sky_poly = box(*box_m(20.85, 24.35, 29.45, 36.15))
    curb_ring = sky_poly.buffer(0.08, join_style=2).difference(sky_poly.buffer(-0.07, join_style=2))
    k.poly_mesh(curb_ring, z2, z2 + curb_h, 't12-limestone', 2, 'parapet', 'vt-skylight-curb', 's_raised_rooflight')
    k.poly_mesh(sky_poly.buffer(0.11, join_style=2).difference(sky_poly.buffer(-0.08, join_style=2)),
                z2 + curb_h, z2 + curb_h + 0.055, IRON, 2, 'coping', 'vt-skylight-frame', 's_raised_rooflight')
    k.poly_mesh(sky_poly, roof_z, roof_z + 0.024, 'va-skylight-glass', 2, 'pergola-glass', 'vt-skylight-glass', 's_raised_rooflight')
    lx0, ly0, lx1, ly1 = box_m(20.85, 24.35, 29.35, 36.10)
    n_l = max(12, int(round((lx1 - lx0) / 0.24)))
    for li in range(n_l):
        fx = lx0 + (li + 0.5) * (lx1 - lx0) / n_l
        k.rect((fx - 0.018, ly0, roof_z - 0.095, fx + 0.018, ly1, roof_z - 0.012), TEAK, 2, 'pergola', owner='s_raised_rooflight')
    _build_glass_teak_balustrade(k, (29.5, 24.0), (29.5, 36.25), z2 + curb_h, 2, 'vt-sky-guard-east', 's_raised_rooflight')


def _build_modular_kitchen(k: SceneKit, H: float) -> None:
    """Build Villa Tirumala's 132 sq ft Tirumala-12 Sage & Cream Modular Kitchen + Prep Island."""
    owner = 'kitchen/modular-kitchen'
    # East Base Counter Run (x=44.85..46.85', y=24.2..34.7')
    ex0, ey0, ex1, ey1 = box_m(44.85, 24.20, 46.85, 34.70)
    k.rect((ex0, ey0, 0.01, ex1, ey1, 0.83), LACQUER, 0, 'furniture', f'{owner}/east-base', owner)
    k.rect((ex0 - 0.02, ey0 - 0.01, 0.83, ex1 + 0.02, ey1 + 0.03, 0.875), 't11-kitchen-quartzite', 0, 'furniture', f'{owner}/east-counter', owner)
    sx, sy = local_m(45.85, 25.40)
    k.rect((sx - 0.34, sy - 0.22, 0.862, sx + 0.34, sy + 0.22, 0.880), STEEL, 0, 'detail', f'{owner}/sink', owner)
    _beam_owned(k, (sx, sy - 0.24, 0.875), (sx, sy - 0.24, 1.18), 0.014, BRASS, 0, 'detail', owner)
    _beam_owned(k, (sx, sy - 0.24, 1.18), (sx, sy - 0.06, 1.14), 0.012, BRASS, 0, 'detail', owner)
    _register_furniture_box(k, ex0, ey0, ex1, ey1, 0, 'kitchen', 'kitchen-counter', f'{owner}/east-run')

    # North Base & Upper Counter Run (inside work_bay y=22.2..24.2', x=39.2..46.8') + Hob & Plaster Chimney
    nx0, ny0, nx1, ny1 = box_m(39.25, 22.25, 46.80, 24.20)
    k.rect((nx0, ny0, 0.01, nx1, ny1, 0.83), LACQUER, 0, 'furniture', f'{owner}/north-base', owner)
    k.rect((nx0 - 0.02, ny0 - 0.01, 0.83, nx1 + 0.01, ny1 + 0.02, 0.875), 't11-kitchen-quartzite', 0, 'furniture', f'{owner}/north-counter', owner)
    k.rect((nx1 - 0.05, ny0, 0.875, nx1 + 0.01, ny1, 1.48), 't11-kitchen-quartzite', 0, 'detail', f'{owner}/north-splash', owner)
    hx, hy = local_m(42.8, 23.22)
    k.rect((hx - 0.26, hy - 0.38, 0.875, hx + 0.26, hy + 0.38, 0.895), 'blackglass', 0, 'detail', f'{owner}/hob', owner)
    k.rect((hx - 0.22, hy - 0.44, 1.62, hx + 0.30, hy + 0.44, 2.95), 't12-whitewash', 0, 'furniture', f'{owner}/hood-plaster', owner)
    k.rect((hx - 0.23, hy - 0.45, 1.60, hx + 0.30, hy + 0.45, 1.635), BRASS, 0, 'detail', f'{owner}/hood-trim', owner)
    for ui, (ux0_ft, ux1_ft) in enumerate(((39.30, 41.20), (44.40, 46.70))):
        ux0, uy0, ux1, uy1 = box_m(ux0_ft, 22.22, ux1_ft, 23.40)
        k.rect((ux0, uy0, 1.50, ux1, uy1, 2.28), LACQUER, 0, 'furniture', f'{owner}/upper-{ui}', owner)
        k.rect((ux0 + 0.03, uy0 + 0.03, 1.485, ux1 - 0.03, uy1 - 0.03, 1.50), 'cove_led_warm', 0, 'cove', owner=owner)
    _register_furniture_box(k, nx0, ny0, nx1, ny1, 0, 'kitchen', 'kitchen-counter', f'{owner}/north-run')

    # Brushed-Steel Refrigerator (x=36.0..38.4', y=24.25..26.35') + Over-Fridge Loft
    fx0, fy0, fx1, fy1 = box_m(36.00, 24.25, 38.30, 26.35)
    k.rect((fx0, fy0, 0.02, fx1, fy1, 1.82), STEEL, 0, 'furniture', f'{owner}/compact-fridge-body', owner)
    k.rect((fx0 - 0.025, fy0 + 0.02, 0.62, fx0 + 0.01, fy1 - 0.02, 1.80), STEEL, 0, 'furniture', f'{owner}/compact-fridge-upper-door', owner)
    k.rect((fx0 - 0.025, fy0 + 0.02, 0.06, fx0 + 0.01, fy1 - 0.02, 0.59), STEEL, 0, 'furniture', f'{owner}/compact-fridge-freezer-door', owner)
    k.rect((fx0, fy0, 1.88, fx1, fy1, 2.28), LACQUER, 0, 'furniture', f'{owner}/fridge-loft', owner)
    _register_furniture_box(k, fx0, fy0, fx1, fy1, 0, 'kitchen', 'kitchen-fridge', f'{owner}/fridge')

    # Fluted-Teak & Cream Quartzite Dining Prep Island (x=37.6..40.0', y=28.2..31.8')
    ix0, iy0, ix1, iy1 = box_m(37.60, 28.20, 40.00, 31.80)
    k.rect((ix0, iy0, 0.01, ix1, iy1, 0.86), TEAK, 0, 'furniture', f'{owner}/prep-island-base', owner)
    for fi in range(10):
        fx = ix0 + 0.06 + fi * (ix1 - ix0 - 0.12) / 9.0
        k.rect((fx - 0.016, iy1, 0.04, fx + 0.016, iy1 + 0.022, 0.85), DARK, 0, 'detail', owner=owner)
    k.rect((ix0 - 0.04, iy0 - 0.03, 0.86, ix1 + 0.04, iy1 + 0.18, 0.91), 't11-kitchen-quartzite', 0, 'furniture', f'{owner}/prep-island-top', owner)
    for sy_ft in (29.0, 30.8):
        stx, sty = local_m(36.90, sy_ft)
        k.node(k.cyl, SAGE, (stx, sty, 0.64), (0.18, 0.18, 0.065), floor=0, role='furniture', owner=owner)
        k.node(k.cyl, BRASS, (stx, sty, 0.32), (0.022, 0.022, 0.62), floor=0, role='furniture', owner=owner)
        k.node(k.cyl, BRASS, (stx, sty, 0.02), (0.17, 0.17, 0.02), floor=0, role='furniture', owner=owner)
    _register_furniture_box(k, ix0 - 0.04, iy0 - 0.03, ix1 + 0.04, iy1 + 0.40, 0, 'kitchen', 'kitchen-island', f'{owner}/island')

    # Store & Wash counters
    shx0, shy0, shx1, shy1 = box_m(33.25, 38.20, 39.75, 39.70)
    for sz in (0.45, 0.95, 1.45, 1.95):
        k.rect((shx0, shy0, sz, shx1, shy1, sz + 0.035), TEAK, 0, 'furniture', owner='store/shelving')
    _register_furniture_box(k, shx0, shy0, shx1, shy1, 0, 'store', 'shelving', 'store/shelving')

    wx0, wy0, wx1, wy1 = box_m(40.25, 38.20, 44.80, 39.70)
    k.rect((wx0, wy0, 0.01, wx1, wy1, 0.85), 't12-whitewash', 0, 'furniture', owner='wash_area/counter')
    k.rect((wx0, wy0, 0.85, wx1, wy1, 0.89), 't11-kitchen-quartzite', 0, 'furniture', owner='wash_area/counter')
    _register_furniture_box(k, wx0, wy0, wx1, wy1, 0, 'wash_area', 'utility-counter', 'wash_area/counter')


def furnish_ground_floor(k: SceneKit, scene: dict, b: dict, H: float) -> dict:
    """Furnish Ground Floor (exact Tirumala 12 program with Boutique Home ICU & Caregiver Suite!)."""
    scene['materials'].update(PRIV_MATERIALS)
    _soft_forms(k)
    relief = _sprigs(k, flat=True)
    bouquet = _sprigs(k, flat=False)

    # 1. Interactive 3-Panel Ultra-Clear Glass Sliders for Boutique Home ICU!
    ins_x = local_m(24.65, 9.0)[0]
    ins_y0, ins_y1 = sorted((local_m(ICU_NORTH_SLIDER_SPAN_FT[0], 9.0)[1], local_m(ICU_NORTH_SLIDER_SPAN_FT[1], 9.0)[1]))
    _build_bypass_4panel_glass_slider(
        k, scene, 'icu_north_slider', 'x', ins_x, ins_y0, ins_y1, SLIDER_HEIGHT_MM / 1000.0,
        track_sign=1.0, park_dir=-1.0, park_limit=local_m(38.3, 9.0)[1],
        wall_thickness=0.12, floor=0, z_base=0.0, exterior_trim_sign=1.0, n_panels=3,
    )
    iws_y = local_m(24.0, 17.8)[1]
    iws_x0, iws_x1 = sorted((local_m(24.0, ICU_WEST_SLIDER_SPAN_FT[0])[0], local_m(24.0, ICU_WEST_SLIDER_SPAN_FT[1])[0]))
    _build_bypass_4panel_glass_slider(
        k, scene, 'icu_west_slider', 'y', iws_y, iws_x0, iws_x1, SLIDER_HEIGHT_MM / 1000.0,
        track_sign=1.0, park_dir=1.0, park_limit=local_m(24.0, 9.55)[0],
        wall_thickness=0.12, floor=0, z_base=0.0, exterior_trim_sign=None, n_panels=3,
    )
    scene['sliderControls'] = [
        {'id': 'icu_west_slider', 'label': 'ICU–Living slider', 'title': 'Open or close Home ICU to Living Hall glass slider', 'targets': ['icu_west_slider']},
        {'id': 'icu_north_slider', 'label': 'Verandah slider', 'title': 'Open or close Home ICU to Verandah glass slider', 'targets': ['icu_north_slider']},
        {'id': 'f2_terrace_sliders', 'label': 'F2 Terrace sliders', 'title': 'Open or close Second Floor coastal terrace glass sliders', 'targets': ['sf_hall_west_slider', 'sf_lobby_west_slider', 'sf_hall_north_slider']},
        {'id': 'all_sliders', 'label': 'All sliders', 'title': 'Open or close all glass sliders across Ground & Second Floors', 'targets': ['icu_west_slider', 'icu_north_slider', 'sf_hall_west_slider', 'sf_lobby_west_slider', 'sf_hall_north_slider']},
    ]

    # 2. Boutique Home ICU Suite (225 sq ft, x=24.0..39.0', y=9.0..24.0')
    #    Centered OLED TV on opaque north half of x=24.0' (y=9.0..17.8', exact equal margins at y_mid=13.4'!)
    _add_tv_wall_assembly(k, 'west', 24.0, 10.6, 16.2, 0, H, 'home_icu', 'tv-55in', 1.44, 0.82)
    #    Plush sand area rug + placeholder bed-base aligned dead-on at y=13.4' (swapped by `_t12_care_bed` into 3-position profiling care bed!)
    irx0, iry0, irx1, iry1 = box_m(29.8, 10.2, 37.8, 16.6)
    k.rect((irx0, iry0, 0.009, irx1, iry1, 0.017), RUG, 0, 'rug', 'home_icu/area-rug', 'home_icu')
    bb0, bby0, bb1, bby1 = box_m(31.2, 11.6, 38.2, 15.2)
    k.rect((bb0, bby0, 0.02, bb1, bby1, 0.45), TEAK, 0, 'furniture', 'home_icu/bed-base', 'home_icu/bed')
    #    North bedside teak & marble nightstand + glowing lamp (x=36.1..38.1', y=9.6..11.2')
    nt0, nty0, nt1, nty1 = box_m(36.1, 9.6, 38.1, 11.2)
    k.rect((nt0, nty0, 0.02, nt1, nty1, 0.56), TEAK, 0, 'furniture', 'home_icu/nightstand', 'home_icu')
    k.rect((nt0 - 0.01, nty0 - 0.01, 0.56, nt1 + 0.01, nty1 + 0.01, 0.59), 't11-kitchen-quartzite', 0, 'furniture', owner='home_icu')
    ncx, ncy = 0.5 * (nt0 + nt1), 0.5 * (nty0 + nty1)
    k.node(k.cyl, PEACOCK, (ncx, ncy, 0.70), (0.09, 0.09, 0.22), floor=0, role='fixture', owner='home_icu')
    k.node(k.cyl, CREAM, (ncx, ncy, 0.90), (0.15, 0.15, 0.22), floor=0, role='fixture', owner='home_icu')
    k.light((ncx, ncy, 0.90), 8.0, '#ffe8be', 'lamp')
    _register_furniture_box(k, nt0, nty0, nt1, nty1, 0, 'home_icu', 'nightstand', 'home_icu/nightstand')
    #    South 2-drawer teak & quartz wellness cabinet + slim tilted flat-panel patient monitor (x=36.0..38.2', y=15.8..18.6')
    wc0, wcy0, wc1, wcy1 = box_m(36.0, 15.8, 38.2, 18.6)
    k.rect((wc0, wcy0, 0.02, wc1, wcy1, 0.80), TEAK, 0, 'furniture', 'home_icu/wellness-cabinet', 'home_icu')
    k.rect((wc0 - 0.01, wcy0 - 0.01, 0.80, wc1 + 0.01, wcy1 + 0.01, 0.84), 't11-kitchen-quartzite', 0, 'furniture', owner='home_icu')
    wcx, wcy = 0.5 * (wc0 + wc1), 0.5 * (wcy0 + wcy1)
    k.node(k.cyl, 'va-aluminum', (wcx, wcy, 0.94), (0.022, 0.022, 0.20), floor=0, role='detail', owner='home_icu')
    k.node(k.cube, IRON, (wcx, wcy + 0.02, 1.12), (0.36, 0.032, 0.24), (0.0, 0.0, 0.22), 0, 'detail', 'home_icu/patient-monitor', 'home_icu')
    k.node(k.cube, 'va-monitor-accent', (wcx, wcy + 0.038, 1.12), (0.33, 0.008, 0.21), (0.0, 0.0, 0.22), 0, 'detail', owner='home_icu')
    _register_furniture_box(k, wc0, wcy0, wc1, wcy1, 0, 'home_icu', 'wellness-cabinet', 'home_icu/wellness-cabinet')
    #    Companion reading armchair & side table in sunlit SE corner (clear viewing line to TV & East tall glass!)
    add_lounge_chair(k, local_m(33.2, 21.4), -0.55, floor=0, owner='home_icu/companion-chair', z_offset=0.009)
    add_coffee_table(k, local_m(35.8, 22.0), radius=0.30, floor=0, owner='home_icu/companion-table', z_offset=0.009)
    #    Framed botanical art on south wall + ceiling-height drapes framing the tall 2,550 mm East covered glass doors
    iax, iay = local_m(29.8, 23.86)
    _art(k, relief, iax - 0.02, iay, 1.58, 1.15, pi / 2, 'home_icu/art', JADE, floor=0)
    _add_curtains_and_pelmet(k, 38.55, 11.4, 38.80, 21.1, 0, H, 'home_icu/east-curtain')

    # 3. Open Drawing Room (114 sq ft) & Living Hall (231.5 sq ft) — Seamless Unified Great Room!
    #    65" OLED TV feature wall on Master Bath east wall (x=5.5', y=18.2..24.4', facing East!)
    _add_tv_wall_assembly(k, 'west', 5.5, 18.2, 24.4, 0, H, 'living_hall', 'living_hall/tv-65in', 1.44, 0.82)
    _build_sofa(k, (13.4, 21.2), 0.0, 2.25, 0.88, SAGE, (PEACOCK, CREAM), 0, 'living_hall', 'living_hall/main-sofa')
    add_coffee_table(k, local_m(10.0, 21.2), radius=0.45, floor=0, owner='living_hall/coffee-table', z_offset=0.009)
    lr0, lry0, lr1, lry1 = box_m(8.2, 17.8, 15.2, 24.4)
    k.rect((lr0, lry0, 0.009, lr1, lry1, 0.015), 'va-rug-border', 0, 'rug', 'living_hall/rug-b', 'living_hall')
    k.rect((lr0 + 0.08, lry0 + 0.08, 0.011, lr1 - 0.08, lry1 - 0.08, 0.017), RUG, 0, 'rug', 'living_hall/rug', 'living_hall')
    #    Drawing Room Sunlit Conversation Lounge (x=8.0..17.5', y=4.0..16.0', wall-free to Living Hall!)
    _build_sofa(k, (12.8, 6.2), pi / 2, 2.20, 0.88, CREAM, (ROSE, PEACOCK), 0, 'drawing_room', 'drawing_room/sofa')
    add_lounge_chair(k, local_m(10.0, 10.6), -pi / 2 - 0.35, floor=0, owner='drawing_room/chair-w', z_offset=0.009)
    add_lounge_chair(k, local_m(15.4, 10.6), -pi / 2 + 0.35, floor=0, owner='drawing_room/chair-e', z_offset=0.009)
    add_coffee_table(k, local_m(12.8, 9.6), radius=0.42, floor=0, owner='drawing_room/coffee-table', z_offset=0.009)
    dr0, dry0, dr1, dry1 = box_m(9.4, 5.8, 16.2, 11.8)
    k.rect((dr0, dry0, 0.009, dr1, dry1, 0.017), RUG, 0, 'rug', 'drawing_room/rug', 'drawing_room')
    _add_curtains_and_pelmet(k, 9.5, 4.22, 16.1, 4.46, 0, H, 'drawing_room/north-curtain')

    # 4. Caregiver Suite (64 sq ft, x=0..8', y=4..12') & Caregiver Bath (30 sq ft, x=0..5', y=12..18')
    #    Single bed along NW wall (x=0.35..3.45', y=4.25..10.15') leaving caregiver_bath_door (y=12, x=1.6..4.2),
    #    caregiver_north_door (y=4, x=4.2..7.2) and caregiver_hall_door (y=12, x=5.2..7.8) 100% clear!
    cb0, cby0, cb1, cby1 = box_m(0.35, 4.25, 3.45, 10.15)
    k.rect((cb0, cby0, 0.02, cb1, cby1, 0.42), TEAK, 0, 'furniture', 'caregiver/single-bed-base', 'caregiver')
    k.rect((cb0 + 0.04, cby0 + 0.04, 0.42, cb1 - 0.04, cby1 - 0.04, 0.56), CREAM, 0, 'furniture', 'caregiver/single-mattress', 'caregiver')
    k.rect((cb1 - 0.52, cby0 + 0.08, 0.56, cb1 - 0.08, cby1 - 0.08, 0.70), SAGE, 0, 'furniture', 'caregiver/pillow', 'caregiver')
    _register_furniture_box(k, cb0, cby0, cb1, cby1, 0, 'caregiver', 'single-bed', 'caregiver/bed')
    cw0, cwy0, cw1, cwy1 = box_m(6.65, 7.15, 7.85, 9.25)
    k.rect((cw0, cwy0, 0.01, cw1, cwy1, 2.20), TEAK, 0, 'furniture', 'caregiver/wardrobe', 'caregiver')
    _register_furniture_box(k, cw0, cwy0, cw1, cwy1, 0, 'caregiver', 'wardrobe', 'caregiver/wardrobe')
    _add_bath_fittings(k, (0.3, 15.8, 2.8, 17.6), (3.0, 15.8, 4.8, 17.6), (0.3, 12.3, 2.2, 15.2), 0, H, 'caregiver_bath')

    # 5. Double-Height Dining Hall (124 sq ft, 8-seater Burma-teak & marble dining table under 3-ring chandelier!)
    #    Positioned at y=28.2..30.8' so the north aisle (y=24.0..26.9') stays a spacious 2.75 ft walkway to Kitchen!
    tx0, ty0, tx1, ty1 = box_m(23.2, 28.2, 29.6, 30.8)
    tcx, tcy = 0.5 * (tx0 + tx1), 0.5 * (ty0 + ty1)
    k.rect((tx0, ty0, 0.72, tx1, ty1, 0.765), 't11-kitchen-quartzite', 0, 'furniture', 'dining_hall/table-top', 'dining_hall')
    k.rect((tx0 + 0.06, ty0 + 0.06, 0.68, tx1 - 0.06, ty1 - 0.06, 0.72), TEAK, 0, 'furniture', owner='dining_hall')
    for lx in (tx0 + 0.14, tx1 - 0.14):
        for ly in (ty0 + 0.22, ty1 - 0.22):
            k.rect((lx - 0.032, ly - 0.032, 0.01, lx + 0.032, ly + 0.032, 0.72), DARK, 0, 'furniture', owner='dining_hall')
    _bouquet(k, bouquet, (tcx, tcy, 0.765), 'dining_hall/centerpiece', size=0.88, floor=0)
    for side_x, sign_x in ((tx0 - 0.17, -1), (tx1 + 0.17, 1)):
        for dy_off in (-0.64, 0.0, 0.64):
            k.rect((side_x - 0.19, tcy + dy_off - 0.19, 0.44, side_x + 0.19, tcy + dy_off + 0.19, 0.49), SAGE, 0, 'furniture', owner='dining_hall')
            k.rect((side_x + sign_x * 0.17, tcy + dy_off - 0.18, 0.44, side_x + sign_x * 0.21, tcy + dy_off + 0.18, 0.90), TEAK, 0, 'furniture', owner='dining_hall')
            for dx_l in (-0.15, 0.15):
                for dy_l in (-0.15, 0.15):
                    k.rect((side_x + dx_l - 0.018, tcy + dy_off + dy_l - 0.018, 0.01, side_x + dx_l + 0.018, tcy + dy_off + dy_l + 0.018, 0.44), DARK, 0, 'furniture', owner='dining_hall')
    for side_y, sign_y in ((ty0 - 0.18, -1), (ty1 + 0.18, 1)):
        k.rect((tcx - 0.19, side_y - 0.19, 0.44, tcx + 0.19, side_y + 0.19, 0.49), PEACOCK, 0, 'furniture', owner='dining_hall')
        k.rect((tcx - 0.18, side_y + sign_y * 0.17, 0.44, tcx + 0.18, side_y + sign_y * 0.21, 0.90), TEAK, 0, 'furniture', owner='dining_hall')
    _register_furniture_box(k, tx0 - 0.36, ty0 - 0.36, tx1 + 0.36, ty1 + 0.36, 0, 'dining_hall', 'dining-set', 'dining_hall/table')

    # 6. Modular Kitchen, Store & Wash
    _build_modular_kitchen(k, H)

    # 7. Ground Master Suite (210 sq ft, x=2.0..17.0', y=26.0..40.0') + Upgraded Master Spa Bath (44 sq ft)
    _add_bed_assembly(k, 10.0, 31.6, 16.7, 37.4, 'east', 0, H, 'master_bedroom')
    _add_curtains_and_pelmet(k, 5.7, 39.55, 13.8, 39.80, 0, H, 'master_bedroom/south-curtain')
    _add_curtains_and_pelmet(k, 2.22, 31.2, 2.46, 37.8, 0, H, 'master_bedroom/west-curtain')
    add_lounge_chair(k, local_m(5.0, 36.2), -0.65, floor=0, owner='master_bedroom/reading-chair', z_offset=0.009)
    add_coffee_table(k, local_m(7.0, 37.4), radius=0.28, floor=0, owner='master_bedroom/reading-table', z_offset=0.009)
    wx0, wy0, wx1, wy1 = box_m(6.8, 26.20, 12.8, 28.05)
    k.rect((wx0, wy0, 0.01, wx1, wy1, 2.40), DARK, 0, 'furniture', 'master_bedroom/wardrobe-case', 'master_bedroom')
    _register_furniture_box(k, wx0, wy0, wx1, wy1, 0, 'master_bedroom', 'wardrobe', 'master_bedroom/wardrobe')
    _build_luxury_spa_bath(
        k, 0, H, 'master_bath',
        vanity_ft=(0.35, 18.20, 5.15, 19.70),
        shower_ft=(0.25, 22.45, 2.25, 25.60),
        wc_ft=(3.85, 20.30, 5.30, 21.95),
        tub_ft=None,
        mat_ft=(2.55, 22.60, 4.65, 24.80),
    )

    return {'relief': relief, 'bouquet': bouquet}


def _build_ground_master_spa_bath(k: SceneKit, H: float) -> None:
    """Build Villa Tirumala's enlarged 71.5 sq ft Ground Master Spa Bath (x=0.0..5.5', y=18.0..31.0'):
    full-width North walk-in rain shower with cantilevered limestone bench & backlit niche,
    solid East-wall 4'6" floating modular fluted-teak vanity with backlit brass mirror & opal sconces,
    SW rimless wall-hung porcelain WC with marble bulkhead, and West-wall heated brass towel warmer."""
    room_id = 'master_bath'
    f_idx = 0
    z0 = 0.0

    # 1. Full-width North Walk-In Frameless Glass Rain Shower (x=0.22..5.28', y=18.22..22.00')
    sx0, sy0, sx1, sy1 = box_m(0.22, 18.22, 5.28, 22.00)
    k.rect((sx0 - 0.015, sy0, z0 + 0.004, sx1, sy1, z0 + 0.024), 't12-limestone', f_idx, 'finish', f'{room_id}/shower-tray', room_id)
    k.rect((sx0 + 0.14, sy1 - 0.14, z0 + 0.024, sx1 - 0.14, sy1 - 0.08, z0 + 0.027), BRASS, f_idx, 'detail', owner=room_id)
    # Large-format travertine North feature wall (sx1)
    k.rect((sx1 - 0.028, sy0 + 0.03, z0 + 0.024, sx1 - 0.004, sy1 - 0.02, z0 + 2.52), 't12-limestone', f_idx, 'wall-panel', f'{room_id}/shower-wall', room_id)
    # Wall-anchored brass thermostatic mixer & handheld slider bar on East side (y_mix = sy0 + 0.28)
    y_mix = sy0 + 0.28
    k.rect((sx1 - 0.055, y_mix - 0.075, z0 + 0.96, sx1 - 0.028, y_mix + 0.075, z0 + 1.08), BRASS, f_idx, 'fixture', f'{room_id}/shower-mixer', room_id)
    for mi, z_m in enumerate((1.21, 1.73)):
        k.rect((sx1 - 0.058, y_mix - 0.011, z0 + z_m - 0.011, sx1 - 0.028, y_mix + 0.011, z0 + z_m + 0.011), BRASS, f_idx, 'fixture', f'{room_id}/shower-bar-mount-{mi}', room_id)
    _beam_owned(k, (sx1 - 0.068, y_mix, z0 + 1.18), (sx1 - 0.068, y_mix, z0 + 1.76), 0.010, BRASS, f_idx, 'fixture', room_id)
    k.nodes[-1]['id'] = f'{room_id}/shower-slider-bar'
    k.rect((sx1 - 0.078, y_mix - 0.044, z0 + 1.46, sx1 - 0.056, y_mix - 0.016, z0 + 1.495), BRASS, f_idx, 'fixture', f'{room_id}/shower-handheld-cradle', room_id)
    k.node(k.cyl, BRASS, (sx1 - 0.072, y_mix - 0.048, z0 + 1.54), (0.014, 0.014, 0.19), floor=f_idx, role='fixture', name=f'{room_id}/shower-handheld-wand', owner=room_id)
    # Recessed backlit shampoo niche strictly West of slider bar (>= 30 cm clear, zero butt-joint overlaps!)
    ny_lo, ny_hi = sy0 + 0.62, sy1 - 0.16
    ny_mid = 0.5 * (ny_lo + ny_hi)
    k.rect((sx1 - 0.044, ny_lo + 0.024, z0 + 1.198, sx1 - 0.028, ny_hi - 0.024, z0 + 1.474), DARK, f_idx, 'detail', f'{room_id}/shower-niche-back', room_id)
    k.rect((sx1 - 0.064, ny_lo, z0 + 1.172, sx1 - 0.028, ny_hi, z0 + 1.198), 't11-kitchen-quartzite', f_idx, 'detail', f'{room_id}/shower-niche-shelf', room_id)
    k.rect((sx1 - 0.064, ny_lo, z0 + 1.495, sx1 - 0.028, ny_hi, z0 + 1.518), 't11-kitchen-quartzite', f_idx, 'detail', f'{room_id}/shower-niche-top', room_id)
    k.rect((sx1 - 0.064, ny_lo, z0 + 1.198, sx1 - 0.028, ny_lo + 0.024, z0 + 1.495), 't11-kitchen-quartzite', f_idx, 'detail', f'{room_id}/shower-niche-jamb-e', room_id)
    k.rect((sx1 - 0.064, ny_hi - 0.024, z0 + 1.198, sx1 - 0.028, ny_hi, z0 + 1.495), 't11-kitchen-quartzite', f_idx, 'detail', f'{room_id}/shower-niche-jamb-w', room_id)
    k.rect((sx1 - 0.058, ny_lo + 0.024, z0 + 1.474, sx1 - 0.028, ny_hi - 0.024, z0 + 1.495), 'cove_led_warm', f_idx, 'cove', f'{room_id}/shower-niche-led', room_id)
    k.node(k.cyl, GLAZE, (sx1 - 0.072, ny_mid - 0.14, z0 + 1.264), (0.024, 0.024, 0.13), floor=f_idx, role='detail', name=f'{room_id}/shower-niche-bottle-0', owner=room_id)
    k.node(k.cyl, CHALK, (sx1 - 0.072, ny_mid + 0.14, z0 + 1.251), (0.022, 0.022, 0.105), floor=f_idx, role='detail', name=f'{room_id}/shower-niche-bottle-1', owner=room_id)
    # Cantilevered floating honed-limestone shower bench + under-bench LED
    k.rect((sx1 - 0.34, sy0 + 0.60, z0 + 0.40, sx1 - 0.028, sy1 - 0.04, z0 + 0.465), 't11-kitchen-quartzite', f_idx, 'furniture', f'{room_id}/shower-bench', room_id)
    k.rect((sx1 - 0.28, sy0 + 0.66, z0 + 0.382, sx1 - 0.05, sy1 - 0.08, z0 + 0.40), 'cove_led_warm', f_idx, 'cove', owner=room_id)
    # Ceiling rainfall showerhead
    scx, scy = 0.5 * (sx0 + sx1), 0.5 * (sy0 + sy1)
    k.node(k.cyl, BRASS, (scx, scy, z0 + 2.26), (0.175, 0.175, 0.018), floor=f_idx, role='fixture', owner=room_id)
    _beam_owned(k, (scx, scy, z0 + 2.27), (scx, scy, z0 + 2.95), 0.012, BRASS, f_idx, 'fixture', room_id)
    # Fixed frameless glass screen along South shower edge (sx0), generous 3'1" walk-in gap on East side (sy0..sy0+0.94)!
    scr_y0 = sy0 + 0.94
    k.rect((sx0 - 0.008, scr_y0, z0 + 0.024, sx0 + 0.010, sy1, z0 + 2.20), 't9-clear-glass', f_idx, 'glass', f'{room_id}/shower-glass', room_id)
    k.rect((sx0 - 0.014, scr_y0, z0 + 0.024, sx0 + 0.016, sy1, z0 + 0.048), BRASS, f_idx, 'detail', owner=room_id)
    k.rect((sx0 - 0.012, scr_y0, z0 + 2.18, sx0 + 0.014, sy1, z0 + 2.212), BRASS, f_idx, 'detail', owner=room_id)
    for cz_clip in (0.55, 1.85):
        k.rect((sx0 - 0.016, sy1 - 0.052, z0 + cz_clip - 0.028, sx0 + 0.018, sy1 - 0.004, z0 + cz_clip + 0.028), BRASS, f_idx, 'detail', owner=room_id)

    # 2. Floating Modular Fluted-Teak Vanity along Solid East Wall (x=3.78..5.28', y=23.25..27.15', generous shower entry!)
    vx0, vy0, vx1, vy1 = box_m(3.78, 23.25, 5.28, 27.15)
    span_x = vx1 - vx0
    k.rect((vx0, vy0, z0 + 0.33, vx1, vy1 - 0.02, z0 + 0.82), DARK, f_idx, 'furniture', f'{room_id}/vanity-cabinet', room_id)
    k.rect((vx0 + 0.04, vy0 + 0.04, z0 + 0.312, vx1 - 0.04, vy1 - 0.05, z0 + 0.33), 'cove_led_warm', f_idx, 'cove', owner=room_id)
    col_w = (span_x - 0.06) / 2.0
    for ci in range(2):
        cx0 = vx0 + 0.02 + ci * (col_w + 0.02)
        cx1 = cx0 + col_w
        for dz0, dz1 in ((0.345, 0.562), (0.580, 0.802)):
            k.rect((cx0, vy1 - 0.022, z0 + dz0, cx1, vy1 + 0.004, z0 + dz1), TEAK, f_idx, 'furniture', owner=room_id)
            n_flutes = max(6, int(round(col_w / 0.055)))
            for fi in range(n_flutes):
                fx = cx0 + (fi + 0.5) * col_w / n_flutes
                k.rect((fx - 0.009, vy1 + 0.003, z0 + dz0 + 0.012, fx + 0.009, vy1 + 0.011, z0 + dz1 - 0.012), DARK, f_idx, 'detail', owner=room_id)
            k.rect((0.5 * (cx0 + cx1) - 0.14, vy1 + 0.008, z0 + dz1 - 0.026,
                    0.5 * (cx0 + cx1) + 0.14, vy1 + 0.024, z0 + dz1 - 0.012), BRASS, f_idx, 'detail', owner=room_id)
    k.rect((vx0 - 0.012, vy0 - 0.006, z0 + 0.82, vx1 + 0.012, vy1 + 0.020, z0 + 0.872), 't11-kitchen-quartzite', f_idx, 'furniture', f'{room_id}/vanity-top', room_id)
    k.rect((vx0 - 0.010, vy0, z0 + 0.872, vx1 + 0.010, vy0 + 0.028, z0 + 0.965), 't11-kitchen-quartzite', f_idx, 'detail', owner=room_id)
    r_bowl = 0.168
    r_scale = r_bowl / 0.220
    bowl_prof = [
        (0, 0), (0.14 * r_scale, 0), (0.20 * r_scale, 0.032), (r_bowl, 0.088),
        (r_bowl * 0.977, 0.124), (r_bowl * 0.885, 0.124), (r_bowl * 0.795, 0.048),
        (0.11 * r_scale, 0.022), (0, 0.020),
    ]
    bx = 0.5 * (vx0 + vx1)
    by = vy1 - r_bowl - 0.042
    _lathe(k, (bx, by, z0 + 0.872), bowl_prof, 'quartz_nano_white', f_idx, 'detail', 24, room_id)
    k.node(k.cyl, BRASS, (bx, by, z0 + 0.895), (0.022, 0.022, 0.008), floor=f_idx, role='detail', owner=room_id)
    fy_stem = vy0 + 0.058
    _beam_owned(k, (bx, fy_stem, z0 + 0.872), (bx, fy_stem, z0 + 1.105), 0.013, BRASS, f_idx, 'detail', room_id)
    k.nodes[-1]['id'] = f'{room_id}/faucet-stem-0'
    _beam_owned(k, (bx, fy_stem, z0 + 1.105), (bx, by - 0.02, z0 + 1.072), 0.011, BRASS, f_idx, 'detail', room_id)
    k.nodes[-1]['id'] = f'{room_id}/faucet-spout-0'
    acc_off = r_bowl + 0.105
    k.node(k.cyl, GLAZE, (bx - acc_off, by - 0.03, z0 + 0.932), (0.030, 0.030, 0.115), floor=f_idx, role='detail', owner=room_id)
    k.node(k.cyl, BRASS, (bx - acc_off, by - 0.03, z0 + 1.005), (0.011, 0.011, 0.032), floor=f_idx, role='detail', owner=room_id)
    k.node(k.cyl, CHALK, (bx + acc_off, by - 0.03, z0 + 0.918), (0.030, 0.030, 0.090), floor=f_idx, role='detail', owner=room_id)
    # Full-width warm-backlit brushed-brass mirror + twin flanking vertical frosted-opal sconces (4.5+ cm above mixer!)
    mx_lo, mx_hi = vx0 + 0.08, vx1 - 0.08
    k.rect((mx_lo - 0.015, vy0 + 0.004, z0 + 1.15, mx_hi + 0.015, vy0 + 0.018, z0 + 2.09), 'cove_led_warm', f_idx, 'cove', f'{room_id}/mirror-glow', room_id)
    k.rect((mx_lo, vy0 + 0.018, z0 + 1.17, mx_hi, vy0 + 0.038, z0 + 2.07), BRASS, f_idx, 'detail', f'{room_id}/mirror-frame', room_id)
    k.rect((mx_lo + 0.028, vy0 + 0.036, z0 + 1.198, mx_hi - 0.028, vy0 + 0.044, z0 + 2.042), 'va-mirror', f_idx, 'detail', f'{room_id}/mirror-glass', room_id)
    for sc_x in (vx0 + 0.035, vx1 - 0.035):
        k.node(k.cyl, BRASS, (sc_x, vy0 + 0.042, z0 + 1.62), (0.020, 0.020, 0.42), floor=f_idx, role='fixture', owner=room_id)
        k.node(k.cyl, 'cove_led_warm', (sc_x, vy0 + 0.056, z0 + 1.62), (0.018, 0.018, 0.30), floor=f_idx, role='cove', owner=room_id)
    add_recessed_downlights(
        k, [(0.5 * (vx0 + vx1), 0.5 * (vy0 + vy1) + 0.25), local_m(2.8, 28.5)],
        z0 + H - 0.195, floor=f_idx, power=13.0, owner=room_id,
    )
    _register_furniture_box(k, vx0, vy0, vx1, vy1, f_idx, room_id, 'vanity', f'{room_id}/vanity')

    # 3. SW Rimless Wall-Hung Porcelain WC + Concealed-Cistern Marble Bulkhead (South wall y=30.78' facing North!)
    wx0, wy0, wx1, wy1 = box_m(0.24, 28.40, 2.30, 30.78)
    wcy = 0.5 * (wy0 + wy1)
    wc_prof = [(0, 0), (0.14, 0), (0.16, 0.05), (0.19, 0.14), (0.21, 0.24), (0.20, 0.29), (0, 0.29)]
    k.rect((wx0, wy0, z0 + 0.008, wx0 + 0.14, wy1, z0 + 1.08), 't12-limestone', f_idx, 'furniture', f'{room_id}/wc-bulkhead', room_id)
    k.rect((wx0, wy0 - 0.01, z0 + 1.08, wx0 + 0.155, wy1 + 0.01, z0 + 1.112), 't11-kitchen-quartzite', f_idx, 'detail', owner=room_id)
    k.rect((wx0 + 0.138, wcy - 0.10, z0 + 0.88, wx0 + 0.156, wcy + 0.10, z0 + 1.00), BRASS, f_idx, 'fixture', owner=room_id)
    _lathe(k, (wx0 + 0.36, wcy, z0 + 0.14), wc_prof, 'quartz_nano_white', f_idx, 'furniture', 24, room_id)
    k.node(k.cyl, 't12-coping', (wx0 + 0.37, wcy, z0 + 0.442), (0.22, 0.185, 0.024), floor=f_idx, role='furniture', name=f'{room_id}/wc-bowl', owner=room_id)
    _register_furniture_box(k, wx0, wy0, wx1, wy1, f_idx, room_id, 'wc', f'{room_id}/wc')

    # 4. Wall-Mounted 3-Rung Heated Brushed-Brass Towel Warmer on Solid West Wall (y=22.8..24.0', clear of window!)
    tw_x, tw_y = local_m(0.22, 23.40)
    for ux in (-0.16, 0.16):
        k.rect((tw_x + ux - 0.014, tw_y - 0.075, z0 + 0.88, tw_x + ux + 0.014, tw_y, z0 + 0.908), BRASS, f_idx, 'fixture', owner=room_id)
        k.rect((tw_x + ux - 0.014, tw_y - 0.075, z0 + 1.46, tw_x + ux + 0.014, tw_y, z0 + 1.488), BRASS, f_idx, 'fixture', owner=room_id)
        k.rect((tw_x + ux - 0.010, tw_y - 0.080, z0 + 0.86, tw_x + ux + 0.010, tw_y - 0.060, z0 + 1.52), BRASS, f_idx, 'fixture', owner=room_id)
    for rz in (0.94, 1.18, 1.42):
        k.rect((tw_x - 0.16, tw_y - 0.078, z0 + rz - 0.009, tw_x + 0.16, tw_y - 0.062, z0 + rz + 0.009), BRASS, f_idx, 'fixture', owner=room_id)
    k.rect((tw_x - 0.12, tw_y - 0.088, z0 + 1.00, tw_x + 0.12, tw_y - 0.052, z0 + 1.19), SAGE, f_idx, 'decor', owner=room_id)
    k.rect((tw_x - 0.11, tw_y - 0.086, z0 + 1.24, tw_x + 0.11, tw_y - 0.054, z0 + 1.43), CREAM, f_idx, 'decor', owner=room_id)

    # 5. Soft Woven Cotton Bath Mat
    mx0, my0, mx1, my1 = box_m(1.45, 23.45, 3.30, 26.55)
    k.rect((mx0, my0, z0 + 0.008, mx1, my1, z0 + 0.017), RUG, f_idx, 'rug', f'{room_id}/bath-mat', room_id)


def furnish_ground_master_wing(k: SceneKit, H: float, assets: dict) -> None:
    """Furnish Villa Tirumala's upgraded Ground Floor Master Wing (zero west gully!):
    - Enlarged 71.5 sq ft Ground Master Spa Bath (x=0.0..5.5', y=18.0..31.0')
    - Reclaimed 210.5 sq ft full-17'-wide Ground Master Suite with bright 6'0" diamond-brass West window,
      sunlit West reading lounge, tailored matte hotel King bed, and 4-door wardrobe strictly clear of door swing."""
    # 1. Ground Master Suite (x=0.0..17.0', y=26.0..40.0', 210.5 sq ft)
    _add_bed_assembly(k, 6.80, 33.25, 13.00, 39.76, 'south', 0, H, 'master_bedroom')
    _add_pleated_curtains(k, 0.24, 31.90, 0.46, 39.10, 0, H, 'master_bedroom/west-curtain', PRIV_SAGE)
    for ti, tx_ft in enumerate((8.10, 9.90, 11.70)):
        _add_framed_botanical(k, assets['relief'], tx_ft, 39.74, 1.88, 'south', 0.46, 0.62, (SAGE, ROSE, PEACOCK)[ti], 0, f'master_bedroom/art-{ti}')
    # Sunlit West Reading Nook directly beside the new 6'0" diamond-brass master_west_window!
    add_lounge_chair(k, local_m(2.50, 34.40), -0.35, floor=0, owner='master_bedroom/reading-chair', z_offset=0.009)
    add_coffee_table(k, local_m(2.70, 37.30), radius=0.28, floor=0, owner='master_bedroom/reading-table', z_offset=0.009)
    # 4-door Built-In Wardrobe on North wall (x=6.40..12.80', y=26.22..28.05' — 4'2" clear of master_bedroom_door!)
    mw0, mwy0, mw1, mwy1 = box_m(6.40, 26.22, 12.80, 28.05)
    k.rect((mw0, mwy0, 0.01, mw1, mwy1, 2.40), DARK, 0, 'furniture', 'master_bedroom/wardrobe-case', 'master_bedroom')
    _register_furniture_box(k, mw0, mwy0, mw1, mwy1, 0, 'master_bedroom', 'wardrobe', 'master_bedroom/wardrobe')
    # Recessed warm downlights across the full-width Ground Master Suite
    add_recessed_downlights(
        k, [local_m(3.5, 35.5), local_m(9.9, 31.0), local_m(9.9, 36.5), local_m(14.8, 31.0)],
        H - 0.195, floor=0, power=14.0, owner='master_bedroom',
    )

    # 2. Enlarged 71.5 sq ft Ground Master Spa Bath
    _build_ground_master_spa_bath(k, H)


def furnish_first_floor(k: SceneKit, b: dict, H: float, assets: dict) -> None:
    """Furnish Villa Tirumala's First Floor: Grand 299 sq ft North Master Suite, Walk-In Dressing,
    Enlarged 103.5 sq ft Grand Master Spa Bath, Tucked Private 47.5 sq ft Guest En-Suite Bath
    (north of Guest Suite, hidden behind Atrium Guest Foyer console wall), Pure Rectangular
    Cupboard-Free 187 sq ft SW Guest Suite, Sunlit NE Family Hall Lounge, Expanded 162.75 sq ft
    SE Zen Meditation Sanctuary, and South Staircase Fluted-Teak Feature Wall."""
    # 1. Grand Expanded North Upper Master Suite (299.0 sq ft, x=0.0..23.0', y=2.0..15.0' — 23'0" x 13'0"!)
    _add_bed_assembly(k, 8.45, 2.22, 14.55, 8.95, 'north', 1, H, 'u_master_bedroom')
    _add_pleated_curtains(k, 1.45, 2.24, 6.45, 2.46, 1, H, 'u_master_bedroom/north-curtain-w', WHITE)
    _add_pleated_curtains(k, 16.55, 2.24, 21.55, 2.46, 1, H, 'u_master_bedroom/north-curtain-e', WHITE)
    _add_pleated_curtains(k, 0.24, 4.20, 0.46, 12.50, 1, H, 'u_master_bedroom/west-curtain', PRIV_SAGE)
    for ti, tx_ft in enumerate((9.65, 11.50, 13.35)):
        _add_framed_botanical(k, assets['relief'], tx_ft, 2.22, H + 1.88, 'north', 0.48, 0.64, (SAGE, ROSE, PEACOCK)[ti], 1, f'u_master_bedroom/art-{ti}')
    fb0, fby0, fb1, fby1 = box_m(9.20, 9.75, 13.80, 10.90)
    k.rect((fb0, fby0, H + 0.33, fb1, fby1, H + 0.435), SAGE, 1, 'furniture', 'u_master_bedroom/foot-bench', 'u_master_bedroom')
    add_lounge_chair(k, local_m(2.6, 6.6), pi / 2 - 0.28, floor=1, owner='u_master_bedroom/reading-chair-n', z_offset=H + 0.009)
    add_lounge_chair(k, local_m(2.6, 11.4), -pi / 2 + 0.28, floor=1, owner='u_master_bedroom/reading-chair-s', z_offset=H + 0.009)
    add_coffee_table(k, local_m(3.3, 9.0), radius=0.32, floor=1, owner='u_master_bedroom/reading-table', z_offset=H + 0.009)
    mr0, mry0, mr1, mry1 = box_m(1.4, 5.8, 5.4, 12.2)
    k.rect((mr0, mry0, H + 0.009, mr1, mry1, H + 0.015), 'va-rug-border', 1, 'rug', 'u_master_bedroom/lounge-rug-b', 'u_master_bedroom')
    k.rect((mr0 + 0.07, mry0 + 0.07, H + 0.011, mr1 - 0.07, mry1 - 0.07, H + 0.017), RUG, 1, 'rug', 'u_master_bedroom/lounge-rug', 'u_master_bedroom')
    ec0, ecy0, ec1, ecy1 = box_m(21.25, 8.30, 22.68, 13.20)
    k.rect((ec0, ecy0, H + 0.02, ec1, ecy1, H + 0.78), TEAK, 1, 'furniture', 'u_master_bedroom/east-credenza', 'u_master_bedroom')
    k.rect((ec0 - 0.01, ecy0 - 0.02, H + 0.78, ec1 + 0.01, ecy1 + 0.02, H + 0.82), 't11-kitchen-quartzite', 1, 'furniture', owner='u_master_bedroom/east-credenza')
    _bouquet(k, assets['bouquet'], (0.5 * (ec0 + ec1), 0.5 * (ecy0 + ecy1), H + 0.82), 'u_master_bedroom/east-credenza', size=0.82, floor=1)
    _add_framed_botanical(k, assets['relief'], 22.76, 10.75, H + 1.66, 'east', 0.78, 0.96, JADE, 1, 'u_master_bedroom/east-art')
    _register_furniture_box(k, ec0, ecy0, ec1, ecy1, 1, 'u_master_bedroom', 'credenza', 'u_master_bedroom/east-credenza')

    # 2. Walk-In Arched-Cane Dressing Corridor (45.0 sq ft, x=11.5..16.5', y=15.0..24.0' — 4'0" straight west lobby!)
    d0, dy0, d1, dy1 = box_m(14.92, 15.60, 16.28, 23.40)
    k.rect((d0, dy0, H + 0.01, d1, dy1, H + 2.40), DARK, 1, 'furniture', 'u_dressing/wardrobe-0', 'u_dressing')
    _register_furniture_box(k, d0, dy0, d1, dy1, 1, 'u_dressing', 'wardrobe', 'u_dressing/wardrobe-0')
    mx0, my0, mx1, my1 = box_m(11.72, 15.55, 11.80, 17.55)
    k.rect((mx0, my0, H + 0.30, mx1, my1, H + 2.15), BRASS, 1, 'detail', 'u_dressing/mirror-frame', 'u_dressing')
    k.rect((mx0 + 0.03, my0 - 0.006, H + 0.34, mx1 - 0.03, my0 + 0.004, H + 2.11), 'va-mirror', 1, 'detail', 'u_dressing/mirror-glass', 'u_dressing')

    # 3. Enlarged 103.5 sq ft Grand First-Floor Master Spa Bath (x=0.0..11.5', y=15.0..24.0' — zero compromise!)
    _build_luxury_spa_bath(
        k, 1, H, 'u_en_suite',
        vanity_ft=(4.05, 15.20, 11.22, 16.95),
        shower_ft=(0.24, 15.22, 3.60, 19.75),
        wc_ft=(8.90, 21.40, 11.25, 23.75),
        tub_ft=(0.35, 20.65, 5.75, 23.72),
        mat_ft=(5.10, 18.00, 8.60, 20.45),
        sinks=2,
        wc_wall='south',
        include_linen_tower=True,
        include_shower_bench=True,
        towel_wall=('south', 7.35, 23.78),
    )

    # 4. Private Tucked SW Guest En-Suite Spa Bath (47.5 sq ft, x=0.0..9.5', y=24.0..29.0')!
    #    Positioned NORTH of Guest Suite with South door (y=29.0', x=3.55..6.05') facing the floating vanity & mirror!
    _build_luxury_spa_bath(
        k, 1, H, 'u_guest_bath',
        vanity_ft=(3.50, 24.22, 7.15, 25.68),
        shower_ft=(0.24, 24.22, 3.05, 28.78),
        wc_ft=(7.55, 25.35, 9.28, 27.65),
        tub_ft=None,
        mat_ft=(3.85, 26.35, 6.75, 28.25),
        sinks=1,
        wc_wall='east',
        include_linen_tower=False,
        include_shower_bench=False,
        towel_wall=('south', 7.75, 28.78),
    )

    # 5. Pure Rectangular Cupboard-Free SW Guest Suite (187.0 sq ft, x=0.0..17.0', y=29.0..40.0')!
    #    ZERO cupboards! Tailored hotel bed centered on solid East wall facing West sunlit window & reading lounge;
    #    entry door at North-East (y=29.0', x=10.60..13.80') looks straight into airy bedroom (ZERO bath visible!).
    _add_bed_assembly(k, 10.45, 32.10, 16.78, 37.50, 'east', 1, H, 'u_medium_bedroom')
    _add_pleated_curtains(k, 3.10, 39.52, 11.90, 39.74, 1, H, 'u_medium_bedroom/south-curtain', PRIV_SAGE)
    _add_pleated_curtains(k, 0.24, 31.40, 0.46, 38.60, 1, H, 'u_medium_bedroom/west-curtain', PRIV_SAGE)
    for ti, ty_ft in enumerate((33.10, 34.80, 36.50)):
        _add_framed_botanical(k, assets['relief'], 16.76, ty_ft, H + 1.84, 'east', 0.46, 0.60, (SAGE, ROSE, PEACOCK)[ti], 1, f'u_medium_bedroom/art-{ti}')
    # Sunlit West Reading Lounge overlooking BOTH panoramic West & South windows (crisp 20+ cm table air gap!)
    add_lounge_chair(k, local_m(2.7, 32.35), pi / 2 - 0.25, floor=1, owner='u_medium_bedroom/reading-chair-n', z_offset=H + 0.009)
    add_lounge_chair(k, local_m(2.7, 37.65), -pi / 2 + 0.25, floor=1, owner='u_medium_bedroom/reading-chair-s', z_offset=H + 0.009)
    add_coffee_table(k, local_m(3.9, 35.00), radius=0.26, floor=1, owner='u_medium_bedroom/reading-table', z_offset=H + 0.009)
    gr0, gry0, gr1, gry1 = box_m(1.3, 31.4, 5.6, 38.6)
    k.rect((gr0, gry0, H + 0.009, gr1, gry1, H + 0.015), 'va-rug-border', 1, 'rug', 'u_medium_bedroom/lounge-rug-b', 'u_medium_bedroom')
    k.rect((gr0 + 0.07, gry0 + 0.07, H + 0.011, gr1 - 0.07, gry1 - 0.07, H + 0.017), RUG, 1, 'rug', 'u_medium_bedroom/lounge-rug', 'u_medium_bedroom')

    # 6. Sunlit Upper Family Hall NE Lounge + Sculptural Atrium Guest Foyer Console (smart lobby use!)
    _build_sofa(k, (25.0, 12.35), pi, 1.75, 0.86, CREAM, (SAGE, PEACOCK), 1, 'u_family_gallery', 'u_family_gallery/lounge-sofa', z0=H + 0.009)
    add_coffee_table(k, local_m(28.2, 12.35), radius=0.38, floor=1, owner='u_family_gallery/coffee-table', z_offset=H + 0.009)
    fr0, fry0, fr1, fry1 = box_m(24.0, 9.5, 30.8, 15.1)
    k.rect((fr0, fry0, H + 0.009, fr1, fry1, H + 0.015), 'va-rug-border', 1, 'rug', 'u_family_gallery/rug-b', 'u_family_gallery')
    k.rect((fr0 + 0.08, fry0 + 0.08, H + 0.011, fr1 - 0.08, fry1 - 0.08, H + 0.017), RUG, 1, 'rug', 'u_family_gallery/rug', 'u_family_gallery')
    _add_framed_botanical(k, assets['relief'], 23.24, 12.35, H + 1.68, 'west', 0.76, 0.94, JADE, 1, 'u_family_gallery/art')
    # Sculptural Atrium Guest Foyer console & framed art concealing u_guest_bath along solid x=9.5' wall!
    fc0, fcy0, fc1, fcy1 = box_m(9.74, 24.85, 10.74, 28.15)
    k.rect((fc0, fcy0, H + 0.02, fc1, fcy1, H + 0.78), TEAK, 1, 'furniture', 'u_family_gallery/foyer-console', 'u_family_gallery')
    k.rect((fc0 - 0.01, fcy0 - 0.02, H + 0.78, fc1 + 0.01, fcy1 + 0.02, H + 0.82), 't11-kitchen-quartzite', 1, 'furniture', owner='u_family_gallery/foyer-console')
    _bouquet(k, assets['bouquet'], (0.5 * (fc0 + fc1), 0.5 * (fcy0 + fcy1), H + 0.82), 'u_family_gallery/foyer-console', size=0.80, floor=1)
    _add_framed_botanical(k, assets['relief'], 9.74, 26.50, H + 1.66, 'west', 0.74, 0.92, ROSE, 1, 'u_family_gallery/foyer-art')
    _register_furniture_box(k, fc0, fcy0, fc1, fcy1, 1, 'u_family_gallery', 'console', 'u_family_gallery/foyer-console')

    # 7. Solid South Staircase Wall Luxury Fluted-Teak Architectural Feature Panel (replaces removed South stair window!)
    sx0, sy0, sx1, sy1 = box_m(21.40, 39.72, 28.60, 39.84)
    k.rect((sx0, sy0, H + 1.12, sx1, sy1, H + 2.66), DARK, 1, 'wall-panel', 'u_stair/south-feature-back', 'u_stair')
    n_slats = 24
    for si in range(n_slats):
        fy = sy0 + (si + 0.5) * (sy1 - sy0) / n_slats
        k.rect((sx1, fy - 0.020, H + 1.15, sx1 + 0.024, fy + 0.020, H + 2.63), TEAK, 1, 'wall-panel', owner='u_stair/south-feature')
    k.rect((sx0, sy0 - 0.018, H + 1.10, sx1 + 0.028, sy1 + 0.018, H + 1.125), BRASS, 1, 'detail', owner='u_stair/south-feature')
    k.rect((sx0, sy0 - 0.018, H + 2.655, sx1 + 0.028, sy1 + 0.018, H + 2.68), BRASS, 1, 'detail', owner='u_stair/south-feature')
    k.rect((sx1 + 0.010, sy0 + 0.04, H + 2.68, sx1 + 0.026, sy1 - 0.04, H + 2.705), 'cove_led_warm', 1, 'cove', owner='u_stair/south-feature')

    # 8. Generously Expanded South-East Zen Meditation Sanctuary (199.5 sq ft, x=33.0..43.5', y=21.0..40.0' — 10'6" x 19'0"!)
    #    Zen Altar sits cleanly on NW pier (y=29.0..33.0') between ff_study_door (24.6..27.85') and ff_stair_east_window (34.0..38.8')!
    m_own = 'u_study_meditation/zen-sanctuary'
    mp0, mpy0, mp1, mpy1 = box_m(35.6, 36.2, 40.8, 39.0)
    k.rect((mp0, mpy0, H + 0.009, mp1, mpy1, H + 0.14), TEAK, 1, 'furniture', 'u_study_meditation/platform', m_own)
    k.rect((mp0 + 0.06, mpy0 + 0.06, H + 0.14, mp1 - 0.06, mpy1 - 0.06, H + 0.22), CREAM, 1, 'furniture', 'u_study_meditation/futon', m_own)
    for cx_ft, cmat in ((36.9, SAGE), (39.5, PEACOCK)):
        cx_z, cy_z = local_m(cx_ft, 37.6)
        k.node(k.cyl, cmat, (cx_z, cy_z, H + 0.275), (0.24, 0.24, 0.105), floor=1, role='furniture', owner=m_own)
        k.node(k.cyl, CREAM, (cx_z, cy_z, H + 0.332), (0.14, 0.14, 0.014), floor=1, role='detail', owner=m_own)
    _register_furniture_box(k, mp0, mpy0, mp1, mpy1, 1, 'u_study_meditation', 'meditation-deck', 'u_study_meditation/platform')
    mcx, mcy = local_m(38.4, 29.6)
    k.node(k.cyl, 'va-rug-border', (mcx, mcy, H + 0.012), (1.04, 1.04, 0.008), floor=1, role='rug', owner='u_study_meditation')
    k.node(k.cyl, RUG, (mcx, mcy, H + 0.015), (0.95, 0.95, 0.008), floor=1, role='rug', owner='u_study_meditation')
    k.node(k.cyl, SAGE, (mcx, mcy, H + 0.065), (0.24, 0.24, 0.095), floor=1, role='decor', owner=m_own)
    # Low serene Burma-teak tea table & floor cushion in the expanded sunlit North bay (x=37.4..39.8', y=23.2..25.4')
    tt0, tty0, tt1, tty1 = box_m(37.4, 23.4, 39.8, 25.2)
    k.rect((tt0, tty0, H + 0.30, tt1, tty1, H + 0.345), TEAK, 1, 'furniture', 'u_study_meditation/tea-table', m_own)
    for lx in (tt0 + 0.08, tt1 - 0.08):
        for ly in (tty0 + 0.08, tty1 - 0.08):
            k.rect((lx - 0.022, ly - 0.022, H + 0.01, lx + 0.022, ly + 0.022, H + 0.30), DARK, 1, 'furniture', owner=m_own)
    k.node(k.cyl, CHALK, (0.5 * (tt0 + tt1), 0.5 * (tty0 + tty1), H + 0.395), (0.065, 0.065, 0.095), floor=1, role='detail', owner=m_own)
    _register_furniture_box(k, tt0, tty0, tt1, tty1, 1, 'u_study_meditation', 'tea-table', 'u_study_meditation/tea-table')
    al0, aly0, al1, aly1 = box_m(33.28, 29.0, 34.42, 33.0)
    acx, acy = 0.5 * (al0 + al1), 0.5 * (aly0 + aly1)
    k.rect((al0, aly0, H + 0.52, al1, aly1, H + 0.57), TEAK, 1, 'furniture', 'u_study_meditation/altar-top', m_own)
    k.rect((al0 + 0.04, aly0 + 0.04, H + 0.01, al1 - 0.04, aly1 - 0.04, H + 0.52), 't12-limestone', 1, 'furniture', owner=m_own)
    _lathe(k, (acx, acy + 0.04, H + 0.57), [(0, 0), (0.07, 0), (0.11, 0.05), (0.12, 0.11), (0.105, 0.11), (0.09, 0.04), (0, 0.02)], BRASS, 1, 'detail', 20, m_own)
    _lathe(k, (acx - 0.30, acy + 0.04, H + 0.57), [(0, 0), (0.05, 0), (0.02, 0.06), (0.018, 0.16), (0.055, 0.20), (0, 0.21)], BRASS, 1, 'detail', 16, m_own)
    k.node(k.sphere, 'cove_led_warm', (acx - 0.30, acy + 0.04, H + 0.80), (0.032, 0.032, 0.042), floor=1, role='cove', owner=m_own)
    k.light((acx - 0.10, acy - 0.25, H + 1.25), 11.0, '#ffe3ab', 'lamp')
    _bouquet(k, assets['bouquet'], (acx + 0.32, acy + 0.04, H + 0.57), m_own, size=0.68, floor=1)
    wx_m, wy_m = local_m(33.32, 31.0)
    mandala_ring = trimesh.creation.torus(major_radius=0.34, minor_radius=0.014, major_sections=36, minor_sections=12)
    k.node(k.asset(mandala_ring, smooth=True), 'va-jaali-brass', (wx_m, wy_m - 0.025, H + 1.56), (1.0, 1.0, 1.0), (pi / 2, 0.0, 0.0), floor=1, role='decor', owner=m_own)
    mandala_inner = trimesh.creation.torus(major_radius=0.19, minor_radius=0.010, major_sections=28, minor_sections=10)
    k.node(k.asset(mandala_inner, smooth=True), 'va-jaali-brass', (wx_m, wy_m - 0.025, H + 1.56), (1.0, 1.0, 1.0), (pi / 2, 0.0, 0.0), floor=1, role='decor', owner=m_own)
    k.node(k.cyl, 'cove_led_warm', (wx_m, wy_m - 0.010, H + 1.56), (0.16, 0.16, 0.014), (pi / 2, 0.0, 0.0), floor=1, role='cove', owner=m_own)
    _register_furniture_box(k, al0, aly0, al1, aly1, 1, 'u_study_meditation', 'zen-altar', 'u_study_meditation/altar')


def _build_executive_workstation(k: SceneKit, z2: float, assets: dict) -> None:
    """Villa Aurelia Executive Dual-Monitor + Laptop Computer Studio inside F2 (`y=17.5..20.1'`, shifted cleanly with y=9..24 room)."""
    owner = 's_office_tv_hall/exec-studio'
    dk0, dky0, dk1, dky1 = box_m(26.2, 17.4, 32.4, 20.0)
    dcx, dcy = 0.5 * (dk0 + dk1), 0.5 * (dky0 + dky1)
    top_z = z2 + 0.765

    k.rect((dk0, dky0, z2 + 0.72, dk1, dky1, top_z), TEAK, 2, 'furniture', 's_office_tv_hall/exec-desk', owner)
    k.rect((dk0 + 0.04, dky0 + 0.04, z2 + 0.67, dk1 - 0.04, dky1 - 0.04, z2 + 0.72), DARK, 2, 'furniture', owner=owner)
    for ly in (dky0 + 0.08, dky1 - 0.08):
        k.rect((dk0 + 0.06, ly - 0.025, z2 + 0.01, dk1 - 0.06, ly + 0.025, z2 + 0.055), DARK, 2, 'furniture', owner=owner)
        k.rect((dk0 + 0.08, ly - 0.025, z2 + 0.055, dk0 + 0.13, ly + 0.025, z2 + 0.72), DARK, 2, 'furniture', owner=owner)
        k.rect((dk1 - 0.13, ly - 0.025, z2 + 0.055, dk1 - 0.08, ly + 0.025, z2 + 0.72), DARK, 2, 'furniture', owner=owner)
    k.rect((dk0 + 0.08, dky0 + 0.12, z2 + 0.055, dk1 - 0.08, dky0 + 0.54, z2 + 0.68), DARK, 2, 'furniture', owner=owner)
    for hz in (0.20, 0.39, 0.57):
        k.rect((dk0 + 0.06, dky0 + 0.24, z2 + hz, dk0 + 0.08, dky0 + 0.42, z2 + hz + 0.014), BRASS, 2, 'detail', owner=owner)
    k.rect((dk1 - 0.08, dky0 + 0.12, z2 + 0.26, dk1 - 0.05, dky1 - 0.12, z2 + 0.68), TEAK, 2, 'furniture', owner=owner)

    # Desk mat, mechanical keyboard & mouse
    k.rect((dcx - 0.28, dcy - 0.46, top_z, dcx + 0.16, dcy + 0.46, top_z + 0.006), 'va-desk-mat', 2, 'detail', owner=owner)
    k.rect((dcx - 0.20, dcy - 0.19, top_z + 0.006, dcx - 0.06, dcy + 0.19, top_z + 0.024), IRON, 2, 'detail', owner=owner)
    k.rect((dcx - 0.19, dcy - 0.17, top_z + 0.024, dcx - 0.07, dcy + 0.17, top_z + 0.029), 'va-aluminum', 2, 'detail', owner=owner)
    k.node(k.cyl, IRON, (dcx - 0.13, dcy - 0.30, top_z + 0.018), (0.048, 0.032, 0.024), floor=2, role='detail', owner=owner)

    # 34" Ultrawide Primary Monitor + Secondary Vertical 27" Monitor + Laptop on Riser
    mx = dcx + 0.18
    k.rect((mx - 0.09, dcy - 0.13, top_z, mx + 0.09, dcy + 0.13, top_z + 0.012), 'va-aluminum', 2, 'detail', owner=owner)
    k.rect((mx + 0.02, dcy - 0.028, top_z + 0.012, mx + 0.055, dcy + 0.028, top_z + 0.36), 'va-aluminum', 2, 'detail', owner=owner)
    k.rect((mx - 0.022, dcy - 0.42, top_z + 0.14, mx + 0.012, dcy + 0.42, top_z + 0.52), IRON, 2, 'detail', f'{owner}/ultrawide-bezel', owner)
    k.rect((mx - 0.026, dcy - 0.405, top_z + 0.155, mx - 0.020, dcy + 0.405, top_z + 0.505), 'va-monitor-screen', 2, 'detail', f'{owner}/ultrawide-screen', owner)
    k.rect((mx - 0.029, dcy - 0.36, top_z + 0.19, mx - 0.025, dcy + 0.05, top_z + 0.47), 'va-monitor-accent', 2, 'detail', owner=owner)
    k.rect((mx - 0.029, dcy + 0.09, top_z + 0.22, mx - 0.025, dcy + 0.37, top_z + 0.47), 't12-display', 2, 'detail', owner=owner)

    sm_x, sm_y = dcx + 0.08, dcy + 0.56
    k.node(k.cube, 'va-aluminum', (sm_x, sm_y, top_z + 0.008), (0.14, 0.14, 0.014), (0, 0, 0.34), 2, 'detail', owner=owner)
    k.node(k.cube, 'va-aluminum', (sm_x + 0.02, sm_y, top_z + 0.18), (0.028, 0.042, 0.34), (0, 0, 0.34), 2, 'detail', owner=owner)
    k.node(k.cube, IRON, (sm_x - 0.01, sm_y, top_z + 0.35), (0.026, 0.34, 0.52), (0, 0, 0.34), 2, 'detail', f'{owner}/vertical-bezel', owner)
    k.node(k.cube, 'va-monitor-screen', (sm_x - 0.024, sm_y - 0.005, top_z + 0.35), (0.008, 0.315, 0.49), (0, 0, 0.34), 2, 'detail', f'{owner}/vertical-screen', owner)

    lp_x, lp_y = dcx + 0.02, dcy - 0.56
    k.node(k.cube, 'va-aluminum', (lp_x, lp_y, top_z + 0.035), (0.20, 0.28, 0.012), (0.0, 0.14, 0.25), 2, 'detail', owner=owner)
    k.node(k.cube, IRON, (lp_x - 0.01, lp_y, top_z + 0.046), (0.14, 0.24, 0.006), (0.0, 0.14, 0.25), 2, 'detail', owner=owner)
    k.node(k.cube, 'va-aluminum', (lp_x + 0.11, lp_y - 0.02, top_z + 0.155), (0.010, 0.28, 0.21), (0.0, -0.22, 0.25), 2, 'detail', owner=owner)
    k.node(k.cube, 'va-monitor-accent', (lp_x + 0.104, lp_y - 0.02, top_z + 0.155), (0.006, 0.26, 0.19), (0.0, -0.22, 0.25), 2, 'detail', owner=owner)

    # Brass architect desk lamp, mug & notebooks
    lmx, lmy = dcx + 0.22, dcy - 0.78
    k.node(k.cyl, BRASS, (lmx, lmy, top_z + 0.012), (0.075, 0.075, 0.022), floor=2, role='fixture', owner=owner)
    _beam_owned(k, (lmx, lmy, top_z + 0.02), (lmx + 0.05, lmy - 0.04, top_z + 0.32), 0.010, BRASS, 2, 'fixture', owner)
    _beam_owned(k, (lmx + 0.05, lmy - 0.04, top_z + 0.32), (lmx - 0.10, lmy + 0.08, top_z + 0.44), 0.009, BRASS, 2, 'fixture', owner)
    k.node(k.cyl, BRASS, (lmx - 0.12, lmy + 0.09, top_z + 0.41), (0.068, 0.068, 0.085), floor=2, role='fixture', owner=owner)
    k.node(k.sphere, 'cove_led_warm', (lmx - 0.12, lmy + 0.09, top_z + 0.37), (0.036, 0.036, 0.028), floor=2, role='cove', owner=owner)
    k.light((lmx - 0.10, lmy + 0.08, top_z + 0.34), 6.5, '#ffe8be', 'lamp')
    k.node(k.cyl, CHALK, (dcx - 0.16, dcy + 0.56, top_z + 0.045), (0.038, 0.038, 0.088), floor=2, role='detail', owner=owner)
    k.rect((dcx - 0.24, dcy + 0.66, top_z, dcx - 0.02, dcy + 0.84, top_z + 0.022), SAGE, 2, 'detail', owner=owner)
    k.rect((dcx - 0.22, dcy + 0.68, top_z + 0.022, dcx - 0.04, dcy + 0.82, top_z + 0.040), CREAM, 2, 'detail', owner=owner)

    # Ergonomic Executive Swivel Chair
    chx, chy = local_m(29.3, 21.2)
    k.node(k.cyl, IRON, (chx, chy, z2 + 0.24), (0.028, 0.028, 0.40), floor=2, role='furniture', owner=owner)
    for ci in range(5):
        ang = ci * 2 * pi / 5.0
        _beam_owned(k, (chx, chy, z2 + 0.075), (chx + 0.28 * cos(ang), chy + 0.28 * sin(ang), z2 + 0.045), 0.016, 'va-aluminum', 2, 'furniture', owner)
        k.node(k.cyl, IRON, (chx + 0.28 * cos(ang), chy + 0.28 * sin(ang), z2 + 0.024), (0.024, 0.024, 0.040), floor=2, role='furniture', owner=owner)
    k.rect((chx - 0.23, chy - 0.25, z2 + 0.44, chx + 0.24, chy + 0.25, z2 + 0.51), IRON, 2, 'furniture', owner=owner)
    k.rect((chx - 0.25, chy - 0.23, z2 + 0.51, chx - 0.19, chy + 0.23, z2 + 1.06), DARK, 2, 'furniture', owner=owner)
    k.rect((chx - 0.27, chy - 0.21, z2 + 0.54, chx - 0.25, chy + 0.21, z2 + 1.02), TEAK, 2, 'furniture', owner=owner)
    for sy_a in (-0.25, 0.25):
        k.rect((chx - 0.16, chy + sy_a - 0.025, z2 + 0.65, chx + 0.16, chy + sy_a + 0.025, z2 + 0.69), IRON, 2, 'furniture', owner=owner)
        k.rect((chx - 0.04, chy + sy_a - 0.018, z2 + 0.48, chx + 0.02, chy + sy_a + 0.018, z2 + 0.65), 'va-aluminum', 2, 'furniture', owner=owner)

    # Full-Height Walnut & Brass Backlit Executive Bookshelf along South-East Wall (x=24.2..33.8', y=23.08..23.76')
    bs0, bsy0, bs1, bsy1 = box_m(24.2, 23.08, 33.8, 23.76)
    k.rect((bs0, bsy0, z2 + 0.01, bs1, bsy1, z2 + 0.72), DARK, 2, 'furniture', 's_office_tv_hall/credenza', owner)
    k.rect((bs0 - 0.01, bsy0 - 0.01, z2 + 0.72, bs1 + 0.01, bsy1 + 0.01, z2 + 0.755), 't11-kitchen-quartzite', 2, 'furniture', owner=owner)
    for sz in (1.18, 1.62, 2.06, 2.48):
        k.rect((bs0 + 0.04, bsy0 + 0.04, z2 + sz, bs1 - 0.02, bsy1 - 0.04, z2 + sz + 0.032), TEAK, 2, 'furniture', owner=owner)
        k.rect((bs0 + 0.08, bsy0 + 0.08, z2 + sz - 0.010, bs0 + 0.12, bsy1 - 0.08, z2 + sz), 'cove_led_warm', 2, 'cove', owner=owner)
    for bi in range(4):
        uy = bsy0 + 0.06 + bi * (bsy1 - bsy0 - 0.12) / 3.0
        k.rect((bs0 + 0.05, uy - 0.012, z2 + 0.755, bs1 - 0.03, uy + 0.012, z2 + 2.50), BRASS, 2, 'detail', owner=owner)
    for by_frac, bz, bw, bmat in (
        (0.16, 1.21, 0.24, SAGE), (0.42, 1.21, 0.28, CREAM), (0.78, 1.21, 0.22, PEACOCK),
        (0.24, 1.65, 0.26, ROSE), (0.58, 1.65, 0.30, IRON), (0.82, 2.09, 0.24, SAGE),
    ):
        by_c = bsy0 + by_frac * (bsy1 - bsy0)
        k.rect((bs0 + 0.08, by_c - bw / 2.0, z2 + bz, bs1 - 0.06, by_c + bw / 2.0, z2 + bz + 0.24), bmat, 2, 'decor', owner=owner)
    _bouquet(k, assets['bouquet'], (0.5 * (bs0 + bs1) + 0.05, 0.5 * (bsy0 + bsy1), z2 + 0.755), owner, size=0.82, floor=2)

    _register_furniture_box(k, dk0, dky0, dk1, dky1, 2, 's_office_tv_hall', 'desk', 's_office_tv_hall/exec-desk')
    _register_furniture_box(k, bs0, bsy0, bs1, bsy1, 2, 's_office_tv_hall', 'bookshelf', 's_office_tv_hall/bookshelf')


def furnish_second_floor(k: SceneKit, scene: dict, b: dict, H: float, assets: dict) -> None:
    """Furnish Second Floor in Villa Aurelia's signature Coastal Pavilion aesthetic."""
    z2 = 2 * H
    z_ceil = z2 + H - 0.19

    # 1. Style F2 Coastal-Slate Sliding Glass Doors
    f2_sliders = {'sf_hall_west_slider', 'sf_lobby_west_slider', 'sf_hall_north_slider'}
    for n in scene['nodes']:
        if n.get('owner') in f2_sliders:
            if n.get('role') == 'joinery':
                n['material'] = 'va-coastal-slate'
            elif n.get('role') == 'door' and n.get('material') != 'glass':
                n['material'] = IRON
    for sid, axis, w_ft, s0_ft, s1_ft in (
        ('sf_hall_west_slider', 'x', 11.5, 10.50, 22.00),
        ('sf_lobby_west_slider', 'x', 11.5, 25.25, 31.75),
        ('sf_hall_north_slider', 'y', 9.0, 25.00, 33.50),
    ):
        sl_h = SLIDER_HEIGHT_MM / 1000.0
        if axis == 'x':
            x0, y0, x1, y1 = box_m(w_ft - 0.30, s0_ft, w_ft + 0.30, s1_ft)
            yc = local_m(w_ft, s0_ft)[1]
            k.rect((x0 - 0.04, yc - 0.095, z2 + sl_h - 0.02, x1 + 0.04, yc + 0.095, z2 + sl_h + 0.055), 'va-coastal-slate', 2, 'joinery', owner=sid)
            for ex in (x0 - 0.04, x1 - 0.01):
                k.rect((ex, yc - 0.095, z2, ex + 0.05, yc + 0.095, z2 + sl_h + 0.055), 'va-coastal-slate', 2, 'joinery', owner=sid)
        else:
            x0, y0, x1, y1 = box_m(s0_ft, w_ft - 0.30, s1_ft, w_ft + 0.30)
            xc = local_m(s0_ft, w_ft)[0]
            k.rect((xc - 0.095, y0 - 0.04, z2 + sl_h - 0.02, xc + 0.095, y1 + 0.04, z2 + sl_h + 0.055), 'va-coastal-slate', 2, 'joinery', owner=sid)
            for ey in (y0 - 0.04, y1 - 0.01):
                k.rect((xc - 0.095, ey, z2, xc + 0.095, ey + 0.05, z2 + sl_h + 0.055), 'va-coastal-slate', 2, 'joinery', owner=sid)

    # 2. Warm Sand Plaster Ceiling + 15 Exposed Burma-Teak Timber Rafters + Walnut/Brass Ceiling Fan
    lx0, ly0, lx1, ly1 = box_m(11.6, 9.1, 35.9, 23.9)
    k.rect((lx0, ly0, z_ceil, lx1, ly1, z_ceil + 0.03), 'va-coastal-ceiling', 2, 'ceiling', 's_office_tv_hall/coastal-ceiling', 's_office_tv_hall')
    for ri in range(15):
        ry = ly0 + 0.14 + ri * (ly1 - ly0 - 0.28) / 14.0
        k.rect((lx0, ry - 0.034, z_ceil - 0.125, lx1, ry + 0.034, z_ceil + 0.005), TEAK, 2, 'ceiling', f's_office_tv_hall/rafter-{ri}', 's_office_tv_hall')
    _build_ceiling_fan(k, (17.8, 16.5), z_ceil - 0.02, 2, 's_office_tv_hall/ceiling-fan')
    add_recessed_downlights(
        k, [local_m(dx, dy) for dx in (14.5, 21.0, 27.5, 33.0) for dy in (12.5, 20.5)],
        z_ceil - 0.008, floor=2, power=14.0, owner='s_office_tv_hall',
    )
    hx0, hy0, hx1, hy1 = box_m(11.6, 24.1, 20.4, 32.9)
    k.rect((hx0, hy0, z_ceil, hx1, hy1, z_ceil + 0.03), 'va-coastal-ceiling', 2, 'ceiling', 's_lobby_passage/coastal-ceiling', 's_lobby_passage')
    add_recessed_downlights(k, [local_m(14.0, 28.5), local_m(18.0, 28.5)], z_ceil - 0.008, floor=2, power=14.0, owner='s_lobby_passage')

    # 3. West Bay Coastal Family Lounge
    wn_x = local_m(17.0, 9.22)[0]
    wn_y0, wn_y1 = sorted((local_m(12.8, 9.22)[1], local_m(21.2, 9.22)[1]))
    k.rect((wn_x - 0.014, wn_y0 - 0.12, z2 + 2.54, wn_x + 0.014, wn_y1 + 0.12, z2 + 2.568), IRON, 2, 'curtain', owner='s_office_tv_hall/north-drape')
    for cy_a, cy_b in ((wn_y0 - 0.06, wn_y0 + 0.34), (wn_y1 - 0.34, wn_y1 + 0.06)):
        k.rect((wn_x - 0.024, cy_a, z2 + 0.42, wn_x + 0.024, cy_b, z2 + 2.54), 'va-sheer-drape', 2, 'curtain', owner='s_office_tv_hall/north-drape')

    _build_coastal_sofa(k, (17.0, 11.05), pi / 2, 2.38, 0.90, 2, 's_office_tv_hall', 's_office_tv_hall/lounge-sofa', z0=z2 + 0.009)
    add_coffee_table(k, local_m(17.0, 14.7), radius=0.45, floor=2, owner='s_office_tv_hall/coffee-table', z_offset=z2 + 0.009)
    rg0, rgy0, rg1, rgy1 = box_m(13.2, 12.3, 20.8, 17.7)
    k.rect((rg0, rgy0, z2 + 0.009, rg1, rgy1, z2 + 0.015), 'va-rug-border', 2, 'rug', 's_office_tv_hall/rug-b', 's_office_tv_hall')
    k.rect((rg0 + 0.10, rgy0 + 0.10, z2 + 0.011, rg1 - 0.10, rgy1 - 0.10, z2 + 0.017), RUG, 2, 'rug', 's_office_tv_hall/rug', 's_office_tv_hall')
    add_lounge_chair(k, local_m(22.1, 14.6), 0.35, floor=2, owner='s_office_tv_hall/accent-chair', z_offset=z2 + 0.009)
    px_f, py_f = local_m(12.75, 22.8)
    k.node(k.cyl, CHALK, (px_f, py_f, z2 + 0.19), (0.145, 0.145, 0.36), floor=2, role='decor', owner='s_office_tv_hall/portal-planter')
    scene.setdefault('vegetation', []).append(dict(
        id='vt_f2_portal_ficus', species='areca', floor=2, scale=0.46, seed=2399,
        position=[round(px_f, 4), round(py_f, 4), round(z2 + 0.34, 4)],
    ))

    # 4. East Bay — 65" OLED TV Media Wall + Executive Computer Studio
    _add_tv_wall_assembly(k, 'east', 35.9, 9.8, 15.8, 2, H, 's_office_tv_hall', 's_office_tv_hall/tv-65in', 1.48, 0.84)
    _build_executive_workstation(k, z2, assets)

    # 5. Upper Arrival Hall Console, Framed Art & Sage Accent Rug
    c0, cy0, c1, cy1 = box_m(12.6, 31.85, 16.4, 32.75)
    k.rect((c0, cy0, z2 + 0.78, c1, cy1, z2 + 0.82), DARK, 2, 'furniture', 's_lobby_passage/console-top', 's_lobby_passage')
    for lx in (c0 + 0.06, c1 - 0.06):
        for ly in (cy0 + 0.08, cy1 - 0.08):
            k.rect((lx - 0.016, ly - 0.016, z2 + 0.01, lx + 0.016, ly + 0.016, z2 + 0.78), IRON, 2, 'furniture', owner='s_lobby_passage')
    _register_furniture_box(k, c0, cy0, c1, cy1, 2, 's_lobby_passage', 'console', 's_lobby_passage/console')
    arx, ary = local_m(14.5, 32.86)
    _art(k, assets['relief'], arx + 0.02, ary, z2 + 1.66, 1.12, -pi / 2, 's_lobby_passage/art', ROSE, floor=2)
    hr0, hry0, hr1, hry1 = box_m(13.0, 26.5, 17.4, 30.2)
    k.rect((hr0, hry0, z2 + 0.009, hr1, hry1, z2 + 0.016), 'va-rug-border', 2, 'rug', 's_lobby_passage/rug', 's_lobby_passage')


def build_upper_shared_assets(k: SceneKit, scene: dict) -> dict:
    """Create shared sculptural relief and floral bouquet assets used on Floors 1 & 2."""
    scene['materials'].update(PRIV_MATERIALS)
    _soft_forms(k)
    return {'relief': _sprigs(k, flat=True), 'bouquet': _sprigs(k, flat=False)}


def apply_villa_tirumala_upper_finishes(scene: dict, H: float) -> list[dict]:
    """Dress First Floor bedrooms and build Floor 1 & 2 Finish Options (Floors, Lounge, Wardrobes, Steps)
    for seamless merging with Tirumala 12's Ground Floor Finishes."""
    kit = SceneKit(Random(2026))
    nodes_by_id = {n['id']: n for n in scene['nodes']}

    for room, rot, trim, extra in (
        ('master_bedroom', -pi / 2.0, PRIV_SAGE, {}),
        ('u_master_bedroom', pi / 2.0, LAKE, {}),
        ('u_medium_bedroom', 0.0, PRIV_SAGE, dict(rug_size=(2.20, 2.04), rug_v=1.20, compact_nightstands=True)),
    ):
        if room + '/headboard' in nodes_by_id:
            _t12_dress_bed(kit, nodes_by_id, room, rot, trim, **extra)

    scene['assets'].update(kit.assets)
    scene['nodes'].extend(kit.nodes)
    scene['lights'].extend(kit.lights)

    fkit = SceneKit(Random(1214))
    scene['finishOptions'] = []
    scene['materials'].update({
        CREAM_PLAT: dict(kind='quartzite', color='#eed7b5', alt='#bc894e', tile_m=[2.88, 1.81],
                         roughness=0.22, clearcoat=0.17, clearcoat_roughness=0.17, seed=991),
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

    lounge_rooms = {'s_office_tv_hall', 's_lobby_passage'}
    dry_rooms = {
        'master_bedroom', 'u_master_bedroom', 'u_dressing', 'u_medium_bedroom',
        'u_study_meditation', 'u_family_gallery', 'u_east_bridge',
    }
    for group, title, default, target_rooms in (
        ('lounge', 'Drawing & living', 'pearl', lounge_rooms),
        ('floors', 'Other dry rooms', 'ivory', dry_rooms),
    ):
        originals = _take(scene, lambda n, tr=target_rooms: n['id'].endswith('/floor') and n['owner'] in tr and (n.get('floor', 0) > 0 or n['owner'] == 'master_bedroom'))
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

    wardrobe_specs = [
        ('master_bedroom', 9.60, 28.07, pi / 2, 6.35 * FT_M, 4, 0),
        ('u_dressing', 14.90, 19.50, 0.0, 7.75 * FT_M, 5, 1),
    ]
    w_choices = {}
    for value, title, colour, builder in (('sage', 'Sage arches', '#82937b', _sage_doors),
                                          ('original', 'Original cane', '#d6b68f', _cabinet)):
        start = len(fkit.nodes)
        for room, wx_ft, wy_ft, yaw, width_m, count, level in wardrobe_specs:
            wx, wy = local_m(wx_ft, wy_ft)
            frame = _LocalFrame(fkit, (wx, wy), yaw, level * H, level, room + '/doors')
            builder(frame, width_m, count)
        wnodes = fkit.nodes[start:]
        for i, n in enumerate(wnodes):
            n['id'] = f"vt_{value}_{n['owner']}_{i}"
        w_choices[value] = (title, colour, wnodes)
    _register(scene, 'wardrobes', 'Wardrobes', 'sage', w_choices)

    upper_stairs = _take(scene, lambda n: n.get('floor', 0) > 0 and n['role'] == 'stair' and n['id'].endswith(('-tread', '-body')))
    if upper_stairs:
        _register(scene, 'steps', 'Stairs & steps', 'gold', {
            'gold': ('Jaisalmer gold', HONEY[0], _jaisalmer_steps(scene, fkit, upper_stairs)),
            'original': ('Original stone', '#d3b686', upper_stairs),
        })

    scene['assets'].update(fkit.assets)
    return scene['finishOptions']


def apply_villa_tirumala_finishes(scene: dict, H: float) -> None:
    """Apply bespoke bedroom dressing, 3-position Home ICU profiling care bed, and complete Finishes menu."""
    kit = SceneKit(Random(2026))
    nodes_by_id = {n['id']: n for n in scene['nodes']}

    for room, rot, trim, extra in (
        ('master_bedroom', 0.0, PRIV_ROSE, {}),
        ('u_master_bedroom', pi / 2.0, LAKE, {}),
        ('u_medium_bedroom', 0.0, PRIV_SAGE, dict(rug_size=(1.92, 1.64), rug_v=0.92, compact_nightstands=True)),
    ):
        if room + '/headboard' in nodes_by_id:
            _t12_dress_bed(kit, nodes_by_id, room, rot, trim, **extra)

    scene['assets'].update(kit.assets)
    scene['nodes'].extend(kit.nodes)
    scene['lights'].extend(kit.lights)

    fkit = SceneKit(Random(1214))
    scene['finishOptions'] = []
    scene['materials'].update({
        CREAM_PLAT: dict(kind='quartzite', color='#eed7b5', alt='#bc894e', tile_m=[2.88, 1.81],
                         roughness=0.22, clearcoat=0.17, clearcoat_roughness=0.17, seed=991),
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

    # A. 3-Position Interactive Home ICU Profiling Care Bed (Tirumala 12!)
    _register(scene, 'bed', 'Care bed', 'relaxed', _t12_care_bed(scene, fkit))

    # B. Large-Format Interior Tile Finishes (1,200 mm Pearl in Lounge/Drawing/F2, 1,600 mm Ivory elsewhere)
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

    lounge_rooms = {'living_hall', 'drawing_room', 's_office_tv_hall', 's_lobby_passage'}
    dry_rooms = {
        'home_icu', 'caregiver', 'hall_entry', 'bedroom_entry', 'dining_hall', 'kitchen', 'work_bay',
        'store', 'master_bedroom', 'u_master_bedroom', 'u_dressing', 'u_medium_bedroom',
        'u_study_meditation', 'u_family_gallery', 'u_east_bridge',
    }
    for group, title, default, target_rooms in (
        ('lounge', 'Drawing & living', 'pearl', lounge_rooms),
        ('floors', 'Other dry rooms', 'ivory', dry_rooms),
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

    # C. Kitchen Platform, Dining Island & Cabinet Fronts
    kitchen_owner = 'kitchen/modular-kitchen'
    for group, title, is_island in (('platform', 'Kitchen platform', False), ('island', 'Dining island', True)):
        originals = _take(
            scene,
            lambda n, isl=is_island: n['owner'] == kitchen_owner
            and n['material'] == 't11-kitchen-quartzite'
            and ('/prep-' in n['id']) == isl,
        )
        if originals:
            slabs = [dict(n, material=CREAM_PLAT) for n in originals]
            _register(scene, group, title, 'cream', {
                'cream': ('Cream quartzite', '#e4ca9e', slabs),
                'original': ('Original', '#f1eadc', originals),
            })
    fronts = _take(scene, lambda n: n['owner'] == kitchen_owner and n['material'] == LACQUER)
    if fronts:
        _register(scene, 'cabinets', 'Kitchen cabinets', 'original', {
            'original': ('Sage green', scene['materials'][LACQUER]['color'], fronts),
            'olive': ('Deep olive', '#575839', [dict(n, material='t12-olive') for n in fronts]),
        })

    # D. Sage Arched Cane Wardrobes
    wardrobe_specs = [
        ('master_bedroom', 9.80, 28.07, pi / 2, 5.95 * FT_M, 4, 0),
        ('u_dressing', 13.78, 20.75, 0.0, 9.20 * FT_M, 6, 1),
        ('u_medium_bedroom', 5.55, 33.52, pi / 2, 6.05 * FT_M, 4, 1),
    ]
    w_choices = {}
    for value, title, colour, builder in (('sage', 'Sage arches', '#82937b', _sage_doors),
                                          ('original', 'Original cane', '#d6b68f', _cabinet)):
        start = len(fkit.nodes)
        for room, wx_ft, wy_ft, yaw, width_m, count, level in wardrobe_specs:
            wx, wy = local_m(wx_ft, wy_ft)
            frame = _LocalFrame(fkit, (wx, wy), yaw, level * H, level, room + '/doors')
            builder(frame, width_m, count)
        wnodes = fkit.nodes[start:]
        for i, n in enumerate(wnodes):
            n['id'] = f"vt_{value}_{n['owner']}_{i}"
        w_choices[value] = (title, colour, wnodes)
    _register(scene, 'wardrobes', 'Wardrobes', 'sage', w_choices)

    # E. Car Porch & Both Outside Slopes (Warm Limestone default!)
    slab = _take(scene, lambda n: n['id'] == 'car_porch/paving')[0]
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

    # F. Verandah Rounded Golden Steps & 3-Floor Jaisalmer Gold Stairs
    entry_steps = {n['id']: n for n in _take(scene, lambda n: n['id'] in ('verandah/porch-step', 'verandah/east-coping'))}
    v_step, v_coping = entry_steps['verandah/porch-step'], entry_steps['verandah/east-coping']
    stairs_and_steps = _take(scene, lambda n: n['role'] == 'step' or (
        n['role'] == 'stair' and n['id'].endswith(('-tread', '-body'))))
    _register(scene, 'steps', 'Stairs & steps', 'gold', {
        'gold': ('Jaisalmer gold', HONEY[0],
                 _jaisalmer_steps(scene, fkit, stairs_and_steps) + verandah_step(fkit, scene, v_step, v_coping, True)),
        'original': ('Original stone', '#d3b686',
                     stairs_and_steps + verandah_step(fkit, scene, v_step, v_coping, False)),
    })

    scene['assets'].update(fkit.assets)
