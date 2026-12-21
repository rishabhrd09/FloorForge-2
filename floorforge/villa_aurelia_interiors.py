"""Villa Aurelia: Luxury Interiors, NE Pooja Mandir, Expanded Double-Height Great Atrium,
Jaisalmer Gold Staircase & Interactive Tirumala 12 Finish Switcher.

Tailored specifically to Villa Aurelia's zero-ICU / zero-caregiver luxury layout:
  - Interactive 3-panel ultra-clear glass sliders:
      * `drawing_north_slider` (10'0" Drawing Room <-> Raj Niwas Verandah)
      * `drawing_west_slider` (6'0" Drawing Room <-> Grand Open Living Hall)
  - Sacred NE Pooja Mandir with carved Makrana marble altar, backlit lotus brass jaali,
    shikhara canopy, hanging brass temple bells & teak-and-brass double doors.
  - Expansive 269 sq ft Grand Living Hall + 177 sq ft Formal NE Drawing Room in 1,200 mm
    pearl marble, 138 sq ft Double-Height Dining Atrium (8-seater table + 3-ring brass
    chandelier), and 161 sq ft Widened Sage-and-Cream Modular Kitchen + Dining Prep Island.
  - Enlarged 224 sq ft Ground Master Suite + Spa Bath + Guest Powder Room.
  - Expanded 132 sq ft merged Double-Height Living-Dining Great Atrium encircled by
    frameless glass & warm-teak mezzanine balustrades, crowned by a 150 sq ft raised
    louvered glazed sunroof skylight.
  - Full interactive `Finishes` menu (Car porch Warm Limestone / Raj Mahal / Kota / Gold /
    Red hex, Pearl & Ivory large-format tiles, Cream quartzite platform & island, Sage /
    Olive cabinetry, Sage arched cane wardrobes, and Jaisalmer gold stairs & verandah steps).
"""
from __future__ import annotations

from math import cos, floor, pi, sin
from random import Random

import numpy as np
import trimesh
from shapely import union_all
from shapely.geometry import LineString, Polygon, box

from .bp2_verandah_style import (
    _LocalFrame,
    _beam_owned,
    _lathe,
    add_coffee_table,
    add_lounge_chair,
    add_recessed_downlights,
)
from .scene_kit import Kit as SceneKit, extrude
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
    GOLD,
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
    CANE as PRIV_CANE,
    DARK,
    GLAZE,
    GLOW,
    LAKE,
    LEAF,
    ROSE as PRIV_ROSE,
    RUG as PRIV_RUG,
    SAGE as PRIV_SAGE,
    TILE as PRIV_TILE,
    WHEAT,
    WHITE,
    _MATERIALS as PRIV_MATERIALS,
    _bed as _t12_dress_bed,
    _cabinet,
    _drapes,
    _lamp,
    _print,
    _rug,
    _soft_forms,
)
from .tirumala_12_shared import (
    BRASS,
    CHALK,
    CREAM,
    HONEY as SHARED_HONEY,
    JADE,
    LACQUER,
    MOSS,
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
from .villa_aurelia_plan import (
    DRAWING_NORTH_SLIDER_SPAN_FT,
    DRAWING_WEST_SLIDER_SPAN_FT,
    SLIDER_HEIGHT_MM,
    STAIR_WELL_FT,
)

FT_M = 0.3048


def _register_furniture_box(k: SceneKit, x0: float, y0: float, x1: float, y1: float, floor: int, room_id: str, kind: str, ident: str) -> None:
    poly = box(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1))
    k.obstacle(poly, floor, ident)
    k.furniture.append({
        'id': ident,
        'floor': floor,
        'kind': kind,
        'room_id': room_id,
        'footprint': list(poly.exterior.coords)[:-1],
    })


def build_aurelia_stair(k: SceneKit, H: float) -> None:
    """Build Villa Aurelia's compact 17-riser 3-flight U-turn Jaisalmer-gold staircase
    inside x=[18.5, 33.0]', y=[30.5, 37.5]' (exact alignment across all 3 floors)."""
    ix0, iy0, ix1, iy1 = box_m(22.0, 30.5, 29.5, 34.0)
    ox0, oy0, ox1, oy1 = box_m(*STAIR_WELL_FT)
    guard_h = 0.98

    for f_idx in (0, 1):
        z0 = f_idx * H
        owner = f'stair-{f_idx}'
        n_risers = 17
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
            # Inset step bodies slightly from inner well so zero gold triangles poke through white waist slabs
            k.rect((bx0 + 0.012, by0 + 0.012, bot_z, bx1 - 0.012, by1 - 0.012, top_z - 0.032), 'floor_ivory_vitrified_800', f_idx, 'stair', f'{owner}/{name}-body', owner)
            k.rect((bx0 + 0.004, by0 + 0.004, top_z - 0.032, bx1 - 0.004, by1 - 0.004, top_z), 'cladding_fluted_teak', f_idx, 'stair', f'{owner}/{name}-tread', owner)
            if not is_landing:
                k.rect((bx0 + 0.04, by0 + 0.04, top_z - 0.042, bx1 - 0.04, by1 - 0.04, top_z - 0.032), 'cove_led_warm', f_idx, 'cove', f'{owner}/{name}-led', owner)

        # Flight 1: 2 treads south (x=29.5..33.0', y=30.5 -> 34.0) + SE landing (y=34.0..37.5)
        dy1 = 3.5 / 2.0
        for i in range(2):
            ya = 30.5 + i * dy1
            step_block(29.5, ya, 33.0, ya + dy1, i + 1, f'f1-tread-{i+1}', bot_override=z0 if f_idx == 0 else None)
        r_se = 3
        se_bot = z0 if f_idx == 0 else (z0 + r_se * riser - 0.34)
        step_block(29.5, 34.0, 33.0, 37.5, r_se, 'se-landing', is_landing=True, bot_override=se_bot)
        if f_idx == 1:
            _build_raked_prism(
                k, (ix1, 0.5 * (oy0 + iy0)), (ix0, 0.5 * (oy0 + iy0)), 0.5 * (iy0 - oy0) - 0.004,
                z0 - 0.14, z0 - 0.01, se_bot, z0 + 1.0 * riser + 0.01,
                't12-whitewash', f_idx, 'stair', f'{owner}/f1-waist-slab', owner,
            )

        # Flight 2: 8 treads west along south wall (x=29.5 -> 22.0, y=34.0..37.5) + SW landing (x=18.5..22.0)
        dx2 = 7.5 / 8.0
        for i in range(8):
            xb = 29.5 - i * dx2
            step_block(xb - dx2, 34.0, xb, 37.5, (r_se + 1) + i, f'f2-tread-{i+1}')
        r_sw = r_se + 9
        sw_bot = z0 + (r_se + 7) * riser - 0.24
        step_block(18.5, 34.0, 22.0, 37.5, r_sw, 'sw-landing', is_landing=True, bot_override=sw_bot)
        _build_raked_prism(
            k, (0.5 * (ox0 + ix0), iy0), (0.5 * (ox0 + ix0), iy1), 0.5 * (ix0 - ox0) + 0.008,
            max(z0, z0 + (r_se - 1) * riser - 0.24), z0 + r_se * riser + 0.010,
            sw_bot, z0 + (r_se + 8) * riser + 0.010,
            't12-whitewash', f_idx, 'stair', f'{owner}/f2-waist-slab', owner,
        )

        # Flight 3: 4 treads north along west leg (x=18.5..22.0, y=34.0 -> 30.5)
        dy3 = 3.5 / 4.0
        for i in range(4):
            yb = 34.0 - i * dy3
            step_block(18.5, yb - dy3, 22.0, yb, (r_sw + 1) + i, f'f3-tread-{i+1}')
        _build_raked_prism(
            k, (ix0, 0.5 * (iy1 + oy1)), (ix1, 0.5 * (iy1 + oy1)), 0.5 * (oy1 - iy1) + 0.008,
            sw_bot, z0 + r_sw * riser + 0.010,
            z0 + H - 0.42, z0 + (r_sw + 4) * riser + 0.010,
            't12-whitewash', f_idx, 'stair', f'{owner}/f3-waist-slab', owner,
        )

        # Sleek white architectural balustrades along inner stair well (strictly outside tread edges!)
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

    # Floor 2 stair lobby is cleanly enclosed along x=22.0 and y=34.0 by full-height walls
    # (zero dead tiled pocket inside — the 7'6" x 3'6" stair well opens directly up into the outdoor F2 sunroof!).


def _build_glass_teak_balustrade(k: SceneKit, pa_ft: tuple[float, float], pb_ft: tuple[float, float],
                                 z_floor: float, floor: int, ident: str, owner: str) -> None:
    """Frameless ultra-clear glass balustrade with brushed-brass shoe & sculpted warm Burma-teak top rail."""
    pa, pb = local_m(*pa_ft), local_m(*pb_ft)
    line = LineString([pa, pb])
    if line.length < 0.12:
        return
    k.poly_mesh(line.buffer(0.022, cap_style=2, join_style=2), z_floor, z_floor + 0.070, BRASS, floor, 'railing', f'{ident}-shoe', owner)
    k.poly_mesh(line.buffer(0.009, cap_style=2, join_style=2), z_floor + 0.070, z_floor + 1.02, 't9-clear-glass', floor, 'railing', f'{ident}-glass', owner)
    k.poly_mesh(line.buffer(0.028, cap_style=2, join_style=2), z_floor + 1.02, z_floor + 1.075, TEAK, floor, 'railing', f'{ident}-rail', owner)
    for pt in (pa, pb):
        k.node(k.cyl, BRASS, (pt[0], pt[1], z_floor + 0.54), (0.022, 0.022, 1.06), floor=floor, role='railing', owner=owner)
    k.obstacle(line.buffer(0.05, cap_style=2), floor, owner)


def build_double_height_atrium_and_skylight(k: SceneKit, H: float) -> None:
    """Build F1's clean 3-sided frameless glass-and-teak balustrades around the pure rectangular
    Double-Height Dining Atrium (x=22.0..29.5', y=21.0..30.5'), the 3-ring brushed-brass atrium
    chandelier, and F2's matching pure rectangular raised louvered glazed skylight."""
    # 1. F1 Mezzanine Glass-and-Teak Balustrades on the 3 straight open edges (ZERO zig-zags!)
    void_edges = [
        ('west-atrium', (22.0, 30.5), (22.0, 21.0), (22.0, 30.5)),
        ('north-atrium', (22.0, 21.0), (29.5, 21.0), (29.5, 21.0)),
        ('east-atrium', (29.5, 21.0), (29.5, 30.22), (29.5, 30.5)),
    ]
    for tag, pa, pb_guard, pb_fascia in void_edges:
        _build_glass_teak_balustrade(k, pa, pb_guard, H, 1, f'va-atrium-guard-{tag}', 'u_open_to_below')
        # Warm teak slab-edge fascia lining the double-height ceiling cut
        line = LineString([local_m(*pa), local_m(*pb_fascia)])
        k.poly_mesh(line.buffer(0.024, cap_style=2, join_style=2), H - 0.185, H + 0.004, TEAK, 1, 'fascia', f'va-atrium-fascia-{tag}', 'u_open_to_below')

    # 2. Sculptural 3-Ring Brushed Champagne-Brass Atrium Chandelier (centered dead-on over Dining Table!)
    cx, cy = local_m(25.75, 25.4)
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

    # 3. Floor-2 Full 97.50 sq ft Outdoor Raised Louvered Glazed Sunroof (x=22.0..29.5', y=21.0..34.0')!
    #    Covers BOTH the Double-Height Dining Atrium AND the 3-floor inner Stair Well outside on the rooftop terrace,
    #    cleanly separated from the enclosed L-shaped staircase by full-height walls at x=22.0' & y=34.0'!
    z2 = 2 * H
    curb_h = 0.42
    roof_z = z2 + curb_h + 0.06
    sky_poly = box(*box_m(22.35, 21.35, 29.45, 33.65))
    curb_ring = sky_poly.buffer(0.08, join_style=2).difference(sky_poly.buffer(-0.07, join_style=2))
    k.poly_mesh(curb_ring, z2, z2 + curb_h, 't12-limestone', 2, 'parapet', 'va-skylight-curb', 's_raised_rooflight')
    k.poly_mesh(sky_poly.buffer(0.11, join_style=2).difference(sky_poly.buffer(-0.08, join_style=2)),
                z2 + curb_h, z2 + curb_h + 0.055, IRON, 2, 'coping', 'va-skylight-frame', 's_raised_rooflight')
    k.poly_mesh(sky_poly, roof_z, roof_z + 0.024, 'va-skylight-glass', 2, 'pergola-glass', 'va-skylight-glass', 's_raised_rooflight')
    # Continuous warm-teak sun-breaker louvers spanning the full 13'0" outdoor sunroof (atrium + stair well!)
    lx0, ly0, lx1, ly1 = box_m(22.35, 21.35, 29.35, 33.60)
    n_l = max(12, int(round((lx1 - lx0) / 0.24)))
    for li in range(n_l):
        fx = lx0 + (li + 0.5) * (lx1 - lx0) / n_l
        k.rect((fx - 0.018, ly0, roof_z - 0.095, fx + 0.018, ly1, roof_z - 0.012), TEAK, 2, 'pergola', owner='s_raised_rooflight')
    # Safety glass terrace guard along the entire exposed East terrace edge of the 13'0" raised sunroof
    _build_glass_teak_balustrade(k, (29.5, 21.0), (29.5, 33.75), z2 + curb_h, 2, 'va-sky-guard-east', 's_raised_rooflight')


def _build_pooja_mandir(k: SceneKit, H: float) -> None:
    """Build Villa Aurelia's sacred Pooja Mandir tucked cleanly between Drawing Room and Dining/Kitchen
    (x=33.0..39.0', y=15.5..21.0', entered via South double carved doors off Dining/Kitchen foyer):
    carved Makrana marble altar on East wall facing morning sun, backlit brass lotus jaali,
    stepped idol plinth, tiered shikhara canopy with kalash, hanging bells, diya lamp & prayer mat."""
    # Cream Makrana floor with subtle brass perimeter border
    px0, py0, px1, py1 = box_m(33.12, 15.62, 38.88, 20.88)
    k.rect((px0, py0, 0.002, px1, py1, 0.010), 't12-makrana', 0, 'finish', 'pooja_room/marble-floor', 'pooja_room')
    border_ring = box(px0 + 0.14, py0 + 0.14, px1 - 0.14, py1 - 0.14).difference(box(px0 + 0.17, py0 + 0.17, px1 - 0.17, py1 - 0.17))
    k.poly_mesh(border_ring, 0.010, 0.012, BRASS, 0, 'detail', 'pooja_room/brass-inlay', 'pooja_room')

    # Carved Makrana Marble Mandir against East wall (x=37.45..38.82', y=16.60..19.90')
    ax0, ay0, ax1, ay1 = box_m(37.45, 16.60, 38.82, 19.90)
    cx = 0.5 * (ax0 + ax1)
    # Base plinth + drawers
    k.rect((ax0, ay0, 0.010, ax1, ay1, 0.54), 't12-makrana', 0, 'furniture', 'pooja_room/altar-base', 'pooja_room')
    k.rect((ax0 - 0.02, ay0 - 0.02, 0.54, ax1 + 0.02, ay1 + 0.03, 0.585), 't11-kitchen-quartzite', 0, 'furniture', 'pooja_room/altar-top', 'pooja_room')
    # Brass drawer pulls on west face (+Y)
    for dx_off in (-0.26, 0.26):
        k.rect((cx + dx_off - 0.09, ay1 + 0.004, 0.34, cx + dx_off + 0.09, ay1 + 0.022, 0.365), BRASS, 0, 'detail', owner='pooja_room/mandir')
    # Stepped idol pedestal + glowing warm brass lotus halo backdrop (strictly clear of brass jaali bars!)
    k.rect((cx - 0.34, ay0 + 0.085, 0.585, cx + 0.34, ay0 + 0.30, 0.72), 't11-kitchen-quartzite', 0, 'furniture', owner='pooja_room/mandir')
    k.rect((cx - 0.22, ay0 + 0.095, 0.72, cx + 0.22, ay0 + 0.27, 0.80), BRASS, 0, 'detail', owner='pooja_room/mandir')
    # Backlit warm Makrana stone sanctuary panel framed by a 3D crafted brass lotus-lattice jaali!
    k.rect((ax0 + 0.05, ay0 + 0.015, 0.585, ax1 - 0.05, ay0 + 0.042, 2.205), 'cove_led_warm', 0, 'cove', 'pooja_room/jaali-glow', 'pooja_room')
    k.rect((ax0 + 0.04, ay0 + 0.045, 0.585, ax1 - 0.04, ay0 + 0.062, 2.208), 't12-makrana', 0, 'detail', 'pooja_room/jaali-back', 'pooja_room')
    # Crafted brass diamond-lattice jaali bars + central carved sacred halo medallion
    for z_bar in np.linspace(0.72, 2.10, 7):
        k.rect((ax0 + 0.06, ay0 + 0.062, z_bar - 0.008, ax1 - 0.06, ay0 + 0.078, z_bar + 0.008), 'va-jaali-brass', 0, 'detail', owner='pooja_room/mandir')
    for x_bar in np.linspace(ax0 + 0.14, ax1 - 0.14, 6):
        k.rect((x_bar - 0.008, ay0 + 0.062, 0.62, x_bar + 0.008, ay0 + 0.078, 2.18), 'va-jaali-brass', 0, 'detail', owner='pooja_room/mandir')
    halo = trimesh.creation.torus(major_radius=0.22, minor_radius=0.014, major_sections=32, minor_sections=10)
    k.node(k.asset(halo, smooth=True), 'va-jaali-brass', (cx, ay0 + 0.082, 1.38), rot=(pi / 2, 0, 0), floor=0, role='detail', owner='pooja_room/mandir')
    k.node(k.cyl, 'cove_led_warm', (cx, ay0 + 0.070, 1.38), (0.19, 0.19, 0.012), rot=(pi / 2, 0, 0), floor=0, role='cove', owner='pooja_room/mandir')
    # Turned marble sanctuary pillars & tiered shikhara canopy
    for sx in (ax0 + 0.07, ax1 - 0.07):
        k.node(k.cyl, 't12-makrana', (sx, ay1 - 0.06, 1.40), (0.042, 0.042, 1.62), floor=0, role='furniture', owner='pooja_room/mandir')
        k.node(k.cyl, BRASS, (sx, ay1 - 0.06, 0.62), (0.052, 0.052, 0.04), floor=0, role='detail', owner='pooja_room/mandir')
        k.node(k.cyl, BRASS, (sx, ay1 - 0.06, 2.18), (0.052, 0.052, 0.04), floor=0, role='detail', owner='pooja_room/mandir')
    k.rect((ax0 - 0.02, ay0, 2.21, ax1 + 0.02, ay1 + 0.04, 2.30), 't12-makrana', 0, 'furniture', owner='pooja_room/mandir')
    k.rect((cx - 0.26, ay0 + 0.06, 2.30, cx + 0.26, ay1 - 0.04, 2.46), 'va-jaali-brass', 0, 'detail', owner='pooja_room/mandir')
    # Turned brass kalash finial + hanging temple bells + glowing diya stand
    _lathe(k, (cx, ay0 + 0.20, 2.46), [(0, 0), (0.06, 0), (0.08, 0.06), (0.04, 0.14), (0.01, 0.22), (0, 0.24)], BRASS, 0, 'detail', 20, 'pooja_room/mandir')
    for bx in (cx - 0.24, cx + 0.24):
        _beam_owned(k, (bx, ay1 - 0.05, 2.21), (bx, ay1 - 0.05, 1.94), 0.005, BRASS, 0, 'detail', 'pooja_room/mandir')
        _lathe(k, (bx, ay1 - 0.05, 1.84), [(0, 0), (0.042, 0.0), (0.028, 0.06), (0.015, 0.10), (0, 0.10)], BRASS, 0, 'detail', 16, 'pooja_room/mandir')
    # Brass diya standing lamp + warm sanctuary light
    _lathe(k, (cx, ay0 + 0.34, 0.585), [(0, 0), (0.055, 0), (0.022, 0.08), (0.018, 0.22), (0.065, 0.26), (0, 0.27)], BRASS, 0, 'detail', 18, 'pooja_room/mandir')
    k.node(k.sphere, 'cove_led_warm', (cx, ay0 + 0.34, 0.89), (0.028, 0.028, 0.042), floor=0, role='cove', owner='pooja_room/mandir')
    k.light((cx, ay1 + 0.25, 1.65), 14.0, '#ffdfa0', 'lamp')
    # Woven cream-and-gold prayer mat (clear of inward-swinging South double doors at y=21.0!)
    mx0, my0, mx1, my1 = box_m(34.4, 16.6, 36.5, 18.8)
    k.rect((mx0, my0, 0.010, mx1, my1, 0.020), RUG, 0, 'rug', 'pooja_room/prayer-mat', 'pooja_room')
    _register_furniture_box(k, ax0, ay0, ax1, ay1, 0, 'pooja_room', 'mandir', 'pooja_room/mandir')


def _build_modular_kitchen(k: SceneKit, H: float) -> None:
    """Build Villa Aurelia's widened 14'0" x 11'6" (161 sq ft) Tirumala-12 luxury modular kitchen:
    handleless sage lacquer cabinetry, cream quartzite L-counter & splashback, fluted-teak & cream
    quartzite dining prep island with 3 bar stools, brushed-steel fridge & plaster brass range hood."""
    owner = 'kitchen/modular-kitchen'
    # 1. East Base Counter Run (x=44.8..46.85', y=21.2..32.2')
    ex0, ey0, ex1, ey1 = box_m(44.85, 21.25, 46.85, 32.20)
    k.rect((ex0, ey0, 0.01, ex1, ey1, 0.83), LACQUER, 0, 'furniture', f'{owner}/east-base', owner)
    k.rect((ex0 - 0.02, ey0 - 0.01, 0.83, ex1 + 0.02, ey1 + 0.03, 0.875), 't11-kitchen-quartzite', 0, 'furniture', f'{owner}/east-counter', owner)
    # Recessed stainless steel undermount sink + champagne-brass faucet under East Window 1
    sx, sy = local_m(45.85, 24.25)
    k.rect((sx - 0.34, sy - 0.22, 0.862, sx + 0.34, sy + 0.22, 0.880), STEEL, 0, 'detail', f'{owner}/sink', owner)
    _beam_owned(k, (sx, sy - 0.24, 0.875), (sx, sy - 0.24, 1.18), 0.014, BRASS, 0, 'detail', owner)
    _beam_owned(k, (sx, sy - 0.24, 1.18), (sx, sy - 0.06, 1.14), 0.012, BRASS, 0, 'detail', owner)
    _register_furniture_box(k, ex0, ey0, ex1, ey1, 0, 'kitchen', 'kitchen-counter', f'{owner}/east-run')

    # 2. North Base Counter Run (y=21.25..23.25', x=37.55..44.85') + Hob & Chimney Hood (x=38.60')
    #    Leaves x=33.0..37.55' wide open as the Dining/Kitchen ceremonial Pooja Mandir approach,
    #    and leaves the ENTIRE Car-Porch wall span (x=40.2..46.8') open above counter for `kitchen_porch_window`!
    nx0, ny0, nx1, ny1 = box_m(37.55, 21.25, 44.85, 23.25)
    k.rect((nx0, ny0, 0.01, nx1, ny1, 0.83), LACQUER, 0, 'furniture', f'{owner}/north-base', owner)
    k.rect((nx0 - 0.02, ny0 - 0.01, 0.83, nx1 + 0.01, ny1 + 0.02, 0.875), 't11-kitchen-quartzite', 0, 'furniture', f'{owner}/north-counter', owner)
    # Full-height cream quartzite splashback strictly behind the hob/chimney bay (x=37.55..39.95'); sleek 95 mm upstand under porch window!
    sp0, spy0, sp1, spy1 = box_m(37.55, 21.22, 39.95, 21.41)
    k.rect((sp0, spy0, 0.875, sp1, spy1, 1.56), 't11-kitchen-quartzite', 0, 'detail', f'{owner}/north-splash', owner)
    up0, upy0, up1, upy1 = box_m(39.95, 21.22, 46.85, 21.40)
    k.rect((up0, upy0, 0.875, up1, upy1, 0.970), 't11-kitchen-quartzite', 0, 'detail', f'{owner}/north-upstand', owner)
    # 4-burner black-glass hob + minimalist plaster & brass chimney hood centered cleanly at x=38.60'
    hx, hy = local_m(38.60, 22.25)
    k.rect((hx - 0.26, hy - 0.36, 0.875, hx + 0.26, hy + 0.36, 0.895), 'blackglass', 0, 'detail', f'{owner}/hob', owner)
    k.rect((hx - 0.22, hy - 0.40, 1.62, hx + 0.30, hy + 0.40, 2.95), 't12-whitewash', 0, 'furniture', f'{owner}/hood-plaster', owner)
    k.rect((hx - 0.23, hy - 0.41, 1.60, hx + 0.30, hy + 0.41, 1.635), BRASS, 0, 'detail', f'{owner}/hood-trim', owner)
    _register_furniture_box(k, nx0, ny0, nx1, ny1, 0, 'kitchen', 'kitchen-counter', f'{owner}/north-run')

    # 3. Brushed-Steel Refrigerator (tucked cleanly in SW kitchen corner x=33.25..35.45', y=30.20..32.28', facing North!) + Over-Fridge Loft
    fx0, fy0, fx1, fy1 = box_m(33.25, 30.20, 35.45, 32.28)
    k.rect((fx0, fy0, 0.02, fx1, fy1, 1.82), STEEL, 0, 'furniture', f'{owner}/compact-fridge-body', owner)
    k.rect((fx1 - 0.01, fy0 + 0.02, 0.62, fx1 + 0.025, fy1 - 0.02, 1.80), STEEL, 0, 'furniture', f'{owner}/compact-fridge-upper-door', owner)
    k.rect((fx1 - 0.01, fy0 + 0.02, 0.06, fx1 + 0.025, fy1 - 0.02, 0.59), STEEL, 0, 'furniture', f'{owner}/compact-fridge-freezer-door', owner)
    k.rect((fx1 + 0.018, fy0 + 0.14, 1.24, fx1 + 0.032, fy0 + 0.30, 1.42), 'blackglass', 0, 'detail', owner=owner)
    k.rect((fx1 + 0.031, fy0 + 0.17, 1.30, fx1 + 0.036, fy0 + 0.27, 1.36), 't12-display', 0, 'detail', owner=owner)
    k.rect((fx0, fy0, 1.88, fx1, fy1, 2.28), LACQUER, 0, 'furniture', f'{owner}/fridge-loft', owner)
    _register_furniture_box(k, fx0, fy0, fx1, fy1, 0, 'kitchen', 'kitchen-fridge', f'{owner}/fridge')

    # 4. Fluted-Teak & Cream Quartzite Dining Prep Island (x=39.20..41.60', y=26.20..29.40', 3'+ aisles on ALL 4 sides!)
    ix0, iy0, ix1, iy1 = box_m(39.20, 26.20, 41.60, 29.40)
    k.rect((ix0, iy0, 0.01, ix1, iy1, 0.86), TEAK, 0, 'furniture', f'{owner}/prep-island-base', owner)
    # Fluted teak ribs facing Dining Hall (+Y)
    for fi in range(12):
        fx = ix0 + 0.06 + fi * (ix1 - ix0 - 0.12) / 11.0
        k.rect((fx - 0.016, iy1, 0.04, fx + 0.016, iy1 + 0.022, 0.85), DARK, 0, 'detail', owner=owner)
    k.rect((ix0 - 0.04, iy0 - 0.03, 0.86, ix1 + 0.04, iy1 + 0.20, 0.91), 't11-kitchen-quartzite', 0, 'furniture', f'{owner}/prep-island-top', owner)
    # 3 Brass-and-Sage Counter Stools along Dining side of the Island
    for sy_ft in (26.7, 27.8, 28.9):
        stx, sty = local_m(38.50, sy_ft)
        k.node(k.cyl, SAGE, (stx, sty, 0.64), (0.18, 0.18, 0.065), floor=0, role='furniture', owner=owner)
        k.node(k.cyl, BRASS, (stx, sty, 0.32), (0.022, 0.022, 0.62), floor=0, role='furniture', owner=owner)
        k.node(k.cyl, BRASS, (stx, sty, 0.02), (0.17, 0.17, 0.02), floor=0, role='furniture', owner=owner)
    _register_furniture_box(k, ix0 - 0.04, iy0 - 0.03, ix1 + 0.04, iy1 + 0.42, 0, 'kitchen', 'kitchen-island', f'{owner}/island')

    # 5. Store Room Shelving (x=33.0..39.5', y=32.5..37.5') & Wash/Utility Counter + Washer (x=39.5..47.0')
    shx0, shy0, shx1, shy1 = box_m(33.25, 35.80, 39.25, 37.25)
    for sz in (0.45, 0.95, 1.45, 1.95):
        k.rect((shx0, shy0, sz, shx1, shy1, sz + 0.035), TEAK, 0, 'furniture', owner='store/shelving')
    _register_furniture_box(k, shx0, shy0, shx1, shy1, 0, 'store', 'shelving', 'store/shelving')

    wx0, wy0, wx1, wy1 = box_m(39.75, 35.75, 44.30, 37.25)
    k.rect((wx0, wy0, 0.01, wx1, wy1, 0.85), 't12-whitewash', 0, 'furniture', owner='wash_area/counter')
    k.rect((wx0, wy0, 0.85, wx1, wy1, 0.89), 't11-kitchen-quartzite', 0, 'furniture', owner='wash_area/counter')
    _register_furniture_box(k, wx0, wy0, wx1, wy1, 0, 'wash_area', 'utility-counter', 'wash_area/counter')


def _build_sofa(k: SceneKit, center_ft: tuple[float, float], yaw: float, length: float, depth: float,
                body_mat: str, pillow_mats: tuple[str, str], floor: int, room_id: str, ident: str, z0: float = 0.009) -> None:
    """Tailored modern-traditional teak-base upholstered sofa with plush cushions."""
    cx, cy = local_m(*center_ft)
    F = _LocalFrame(k, (cx, cy), yaw, z=z0, floor=floor, owner=ident)
    F.box(0.0, 0.0, 0.14, (length, depth, 0.08), TEAK)
    for su in (-1, 1):
        for sv in (-1, 1):
            F.box(su * (length / 2.0 - 0.10), sv * (depth / 2.0 - 0.09), 0.06, (0.045, 0.045, 0.12), DARK)
    F.rbox(0.0, 0.04, 0.30, (length - 0.16, depth - 0.10, 0.24), body_mat, r=0.045)
    F.rbox(0.0, -depth / 2.0 + 0.14, 0.58, (length - 0.16, 0.22, 0.42), body_mat, r=0.055, tilt=0.14)
    for su in (-1, 1):
        F.rbox(su * (length / 2.0 - 0.09), 0.0, 0.44, (0.18, depth, 0.50), body_mat, r=0.040)
    for i, pm in enumerate(pillow_mats):
        su = -1 if i == 0 else 1
        F.rbox(su * (length * 0.32), -depth / 2.0 + 0.28, 0.56, (0.38, 0.14, 0.36), pm, r=0.048, tilt=0.22)
    poly = F.poly(-length / 2.0 - 0.03, length / 2.0 + 0.03, -depth / 2.0 - 0.03, depth / 2.0 + 0.03)
    k.obstacle(poly, floor, ident)
    k.furniture.append({'id': ident, 'floor': floor, 'kind': 'sofa', 'room_id': room_id, 'footprint': list(poly.exterior.coords)[:-1]})


def _add_pleated_curtains(
    k: SceneKit,
    x0_ft: float,
    y0_ft: float,
    x1_ft: float,
    y1_ft: float,
    floor: int,
    H: float,
    owner: str,
    drape_mat: str = PRIV_SAGE,
) -> None:
    """Build tailored walnut pelmet with concealed warm cove LED, ultra-sheer cream linen veil,
    and 3D pleated wave fabric side drapes (`t12_private_drape`) strictly inside the room face."""
    bx0, by0, bx1, by1 = box_m(x0_ft, y0_ft, x1_ft, y1_ft)
    z0 = floor * H
    cx, cy = 0.5 * (bx0 + bx1), 0.5 * (by0 + by1)
    dx, dy = bx1 - bx0, by1 - by0
    # Pelmet & warm hidden cove LED tucked neatly below ceiling (z0+2.64..z0+2.85)
    k.rect((bx0, by0, z0 + 2.66, bx1, by1, z0 + 2.86), DARK, floor, 'curtain', f'{owner}/pelmet', owner)
    k.rect((bx0 + 0.015, by0 + 0.015, z0 + 2.642, bx1 - 0.015, by1 - 0.015, z0 + 2.66),
           'cove_led_warm', floor, 'cove', f'{owner}/pelmet-led', owner)
    dh = 2.62
    zc = z0 + 0.04 + dh / 2.0
    if dy >= dx:
        # Runs along North or South wall (span along Y_m); sheer sits strictly behind pleated drapes toward glass!
        glass_dir = 1.0 if y0_ft < 20.0 else -1.0  # North wall glass is +X_m; South wall glass is -X_m
        sheer_x = cx + glass_dir * 0.036
        drape_x = cx - glass_dir * 0.012
        span = dy
        pw = min(0.36, max(0.24, span * 0.16))
        k.rect((sheer_x - 0.006, by0 + 0.04, z0 + 0.05, sheer_x + 0.006, by1 - 0.04, z0 + 2.65),
               'va-sheer-drape', floor, 'curtain', f'{owner}/sheer', owner)
        for side, sy_c in (('L', by0 + pw / 2.0 + 0.02), ('R', by1 - pw / 2.0 - 0.02)):
            k.node('t12_private_drape', drape_mat, (drape_x, sy_c, zc), (pw, 0.044, dh), (0.0, 0.0, pi / 2.0),
                   floor=floor, role='curtain', name=f'{owner}/drape-{side}', owner=owner)
    else:
        # Runs along East or West wall (span along X_m); sheer sits strictly behind pleated drapes toward glass!
        glass_dir = 1.0 if x0_ft < 25.0 else -1.0  # West wall glass is +Y_m; East wall glass is -Y_m
        sheer_y = cy + glass_dir * 0.036
        drape_y = cy - glass_dir * 0.012
        span = dx
        pw = min(0.36, max(0.24, span * 0.16))
        k.rect((bx0 + 0.04, sheer_y - 0.006, z0 + 0.05, bx1 - 0.04, sheer_y + 0.006, z0 + 2.65),
               'va-sheer-drape', floor, 'curtain', f'{owner}/sheer', owner)
        for side, sx_c in (('L', bx0 + pw / 2.0 + 0.02), ('R', bx1 - pw / 2.0 - 0.02)):
            k.node('t12_private_drape', drape_mat, (sx_c, drape_y, zc), (pw, 0.044, dh), (0.0, 0.0, 0.0),
                   floor=floor, role='curtain', name=f'{owner}/drape-{side}', owner=owner)


def _add_framed_botanical(
    k: SceneKit,
    relief_asset: str,
    x_ft: float,
    y_ft: float,
    z_mid: float,
    wall_face: str,
    width: float,
    height: float,
    accent: str,
    floor: int,
    owner: str,
) -> None:
    """Mount a walnut-framed, cream-matted botanical relief artwork cleanly flush on a room wall."""
    ax, ay = local_m(x_ft, y_ft)
    hw, hh = width / 2.0, height / 2.0
    if wall_face == 'north':  # on North wall facing South (-X)
        k.rect((ax - 0.026, ay - hw, z_mid - hh, ax, ay + hw, z_mid + hh), DARK, floor, 'decor', f'{owner}-frame', owner)
        k.rect((ax - 0.028, ay - hw + 0.03, z_mid - hh + 0.03, ax - 0.020, ay + hw - 0.03, z_mid + hh - 0.03), CREAM, floor, 'decor', f'{owner}-mat', owner)
        _art(k, relief_asset, ax - 0.036, ay, z_mid, height * 0.82, pi / 2, owner, accent, floor=floor)
    elif wall_face == 'east':  # on East wall facing West (+Y)
        k.rect((ax - hw, ay, z_mid - hh, ax + hw, ay + 0.026, z_mid + hh), DARK, floor, 'decor', f'{owner}-frame', owner)
        k.rect((ax - hw + 0.03, ay + 0.020, z_mid - hh + 0.03, ax + hw - 0.03, ay + 0.028, z_mid + hh - 0.03), CREAM, floor, 'decor', f'{owner}-mat', owner)
        _art(k, relief_asset, ax, ay + 0.036, z_mid, height * 0.82, 0.0, owner, accent, floor=floor)
    elif wall_face == 'west':  # on West wall facing East (-Y)
        k.rect((ax - hw, ay - 0.026, z_mid - hh, ax + hw, ay, z_mid + hh), DARK, floor, 'decor', f'{owner}-frame', owner)
        k.rect((ax - hw + 0.03, ay - 0.028, z_mid - hh + 0.03, ax + hw - 0.03, ay - 0.020, z_mid + hh - 0.03), CREAM, floor, 'decor', f'{owner}-mat', owner)
        _art(k, relief_asset, ax, ay - 0.036, z_mid, height * 0.82, pi, owner, accent, floor=floor)
    elif wall_face == 'south':  # on South wall facing North (+X)
        k.rect((ax, ay - hw, z_mid - hh, ax + 0.026, ay + hw, z_mid + hh), DARK, floor, 'decor', f'{owner}-frame', owner)
        k.rect((ax + 0.020, ay - hw + 0.03, z_mid - hh + 0.03, ax + 0.028, ay + hw - 0.03, z_mid + hh - 0.03), CREAM, floor, 'decor', f'{owner}-mat', owner)
        _art(k, relief_asset, ax + 0.036, ay, z_mid, height * 0.82, -pi / 2, owner, accent, floor=floor)


def _build_luxury_spa_bath(
    k: SceneKit,
    f_idx: int,
    H: float,
    room_id: str,
    vanity_ft: tuple[float, float, float, float],
    shower_ft: tuple[float, float, float, float],
    wc_ft: tuple[float, float, float, float],
    tub_ft: tuple[float, float, float, float] | None = None,
    mat_ft: tuple[float, float, float, float] | None = None,
    *,
    sinks: int = 2,
    wc_wall: str = 'south',
    include_linen_tower: bool = False,
    include_shower_bench: bool = True,
    towel_wall: tuple[str, float, float] | None = None,
) -> None:
    """Build a 5-star modular luxury spa bathroom with segmented fluted-teak & sage floating
    drawer vanity, warm under-cabinet LED wash, backlit brushed-brass mirror with flanking opal
    sconces, optional modular linen storage tower, marble-clad walk-in frameless glass rain
    shower with backlit toiletry niche & cantilevered stone bench, sculpted rimless wall-hung
    WC with concealed-cistern marble ledge, optional hollow freestanding oval soaking tub,
    heated brass towel rail, and soft woven cotton bath mat."""
    z0 = f_idx * H

    # 1. Modular Floating Vanity Console (against North wall vx1) + Backlit Brass Mirror + Opal Sconces
    vx0, vy0, vx1, vy1 = box_m(*vanity_ft)
    van_y0, van_y1 = vy0, vy1
    # Optional tall modular vertical linen & illuminated towel display tower tucked cleanly at East end (vy0)
    if include_linen_tower and (vy1 - vy0) >= 1.65:
        tw_w = 0.42
        van_y0 = vy0 + tw_w + 0.03
        # Lower matte-sage modular push-to-open cupboard (0.30..1.05m) + upper lit open teak towel shelves (1.05..2.22m)
        k.rect((vx0 + 0.04, vy0, z0 + 0.30, vx1, vy0 + tw_w, z0 + 1.05), LACQUER, f_idx, 'furniture', f'{room_id}/linen-tower-base', room_id)
        k.rect((vx0 + 0.02, vy0 + 0.03, z0 + 0.28, vx1 - 0.03, vy0 + tw_w - 0.03, z0 + 0.30), 'cove_led_warm', f_idx, 'cove', owner=room_id)
        k.rect((vx0 + 0.03, vy0 + 0.14, z0 + 0.94, vx0 + 0.045, vy0 + tw_w - 0.14, z0 + 0.96), BRASS, f_idx, 'detail', owner=room_id)
        # Framed walnut vertical stiles & lit oak/teak display shelves (cleanly butt-jointed, zero overlap!)
        k.rect((vx0 + 0.06, vy0, z0 + 1.05, vx1, vy0 + 0.028, z0 + 2.24), DARK, f_idx, 'furniture', owner=room_id)
        k.rect((vx0 + 0.06, vy0 + tw_w - 0.028, z0 + 1.05, vx1, vy0 + tw_w, z0 + 2.24), DARK, f_idx, 'furniture', owner=room_id)
        k.rect((vx1 - 0.03, vy0 + 0.028, z0 + 1.05, vx1, vy0 + tw_w - 0.028, z0 + 2.24), 't12-limestone', f_idx, 'detail', owner=room_id)
        for sz in (1.05, 1.44, 1.83, 2.21):
            k.rect((vx0 + 0.06, vy0 + 0.028, z0 + sz, vx1 - 0.03, vy0 + tw_w - 0.028, z0 + sz + 0.028), TEAK, f_idx, 'furniture', owner=room_id)
            if sz < 2.20:
                k.rect((vx1 - 0.06, vy0 + 0.04, z0 + sz + 0.35, vx1 - 0.035, vy0 + tw_w - 0.04, z0 + sz + 0.365), 'cove_led_warm', f_idx, 'cove', owner=room_id)
                # Folded ivory/sage spa towels stacked neatly inside the illuminated shelves
                t_mat = SAGE if sz < 1.5 else CREAM
                k.rect((vx0 + 0.11, vy0 + 0.07, z0 + sz + 0.03, vx1 - 0.08, vy0 + tw_w - 0.07, z0 + sz + 0.12), t_mat, f_idx, 'decor', owner=room_id)
                k.rect((vx0 + 0.12, vy0 + 0.08, z0 + sz + 0.125, vx1 - 0.09, vy0 + tw_w - 0.08, z0 + sz + 0.20), CREAM, f_idx, 'decor', owner=room_id)

    span_y = van_y1 - van_y0
    # Floating dark-walnut carcass with concealed warm floor-wash LED strip
    k.rect((vx0 + 0.02, van_y0, z0 + 0.33, vx1, van_y1, z0 + 0.82), DARK, f_idx, 'furniture', f'{room_id}/vanity-cabinet', room_id)
    k.rect((vx0 + 0.05, van_y0 + 0.04, z0 + 0.312, vx1 - 0.04, van_y1 - 0.04, z0 + 0.33), 'cove_led_warm', f_idx, 'cove', owner=room_id)
    # Segmented modular drawer fronts (2 columns for double vanity or wide single, 2 stacked drawers per bay)
    n_cols = 2 if (sinks >= 2 or span_y >= 1.10) else 1
    col_w = (span_y - 0.02 * (n_cols + 1)) / n_cols
    for ci in range(n_cols):
        cy0 = van_y0 + 0.02 + ci * (col_w + 0.02)
        cy1 = cy0 + col_w
        # Upper & lower modular drawer panels separated by a crisp 14 mm dark shadow reveal
        for dz0, dz1 in ((0.345, 0.562), (0.580, 0.802)):
            k.rect((vx0 - 0.004, cy0, z0 + dz0, vx0 + 0.022, cy1, z0 + dz1), TEAK, f_idx, 'furniture', owner=room_id)
            # Subtle vertical architectural flutes across each modular drawer front
            n_flutes = max(5, int(round(col_w / 0.055)))
            for fi in range(n_flutes):
                fy = cy0 + (fi + 0.5) * col_w / n_flutes
                k.rect((vx0 - 0.011, fy - 0.009, z0 + dz0 + 0.012, vx0 - 0.003, fy + 0.009, z0 + dz1 - 0.012), DARK, f_idx, 'detail', owner=room_id)
            # Sleek horizontal brushed-brass architectural pull bar along top lip of each drawer
            k.rect((vx0 - 0.024, 0.5 * (cy0 + cy1) - min(0.14, col_w * 0.28), z0 + dz1 - 0.026,
                    vx0 - 0.008, 0.5 * (cy0 + cy1) + min(0.14, col_w * 0.28), z0 + dz1 - 0.012), BRASS, f_idx, 'detail', owner=room_id)
    # Thick mitred cream quartzite slab countertop + slim wall upstand
    k.rect((vx0 - 0.020, van_y0 - 0.012, z0 + 0.82, vx1 + 0.006, van_y1 + 0.012, z0 + 0.872), 't11-kitchen-quartzite', f_idx, 'furniture', f'{room_id}/vanity-top', room_id)
    k.rect((vx1 - 0.028, van_y0 - 0.010, z0 + 0.872, vx1, van_y1 + 0.010, z0 + 0.965), 't11-kitchen-quartzite', f_idx, 'detail', owner=room_id)

    # Sculpted hollow white ceramic vessel basin(s), zero-clipping brushed-brass mixer(s) & spa accessories
    counter_depth = vx1 - vx0
    r_bowl = min(0.182, max(0.148, 0.355 * counter_depth))
    r_scale = r_bowl / 0.220
    bowl_prof = [
        (0, 0), (0.14 * r_scale, 0), (0.20 * r_scale, 0.032), (r_bowl, 0.088),
        (r_bowl * 0.977, 0.124), (r_bowl * 0.885, 0.124), (r_bowl * 0.795, 0.048),
        (0.11 * r_scale, 0.022), (0, 0.020),
    ]
    fracs = (0.27, 0.73) if sinks >= 2 else (0.50,)
    for si, frac in enumerate(fracs):
        by = van_y0 + span_y * frac
        # Seat vessel basin cleanly forward so rear clearance to wall/faucet is strictly positive
        bx = vx0 + r_bowl + 0.042
        rear_clear = vx1 - (bx + r_bowl)
        _lathe(k, (bx, by, z0 + 0.872), bowl_prof, 'quartz_nano_white', f_idx, 'detail', 24, room_id)
        k.node(k.cyl, BRASS, (bx, by, z0 + 0.895), (0.022, 0.022, 0.008), floor=f_idx, role='detail', owner=room_id)
        if rear_clear >= 0.098:
            # Tall deck-mounted brushed-brass gooseneck mixer strictly clear of bowl (>= 2.9 cm) & mirror (>= 3.4 cm Z gap!)
            fx_stem = vx1 - 0.062
            k.node(k.cyl, BRASS, (fx_stem, by, z0 + 0.9885), (0.013, 0.013, 0.233),
                   floor=f_idx, role='detail', name=f'{room_id}/faucet-stem-{si}', owner=room_id)
            _beam_owned(k, (fx_stem, by, z0 + 1.105), (bx + 0.02, by, z0 + 1.072), 0.011, BRASS, f_idx, 'detail', room_id)
        else:
            # Sleek 5-star wall-mounted concealed brushed-brass mixer emerging cleanly below raised mirror!
            k.rect((vx1 - 0.036, by - 0.085, z0 + 1.03, vx1 - 0.024, by + 0.085, z0 + 1.105),
                   BRASS, f_idx, 'detail', f'{room_id}/faucet-escutcheon-{si}', room_id)
            _beam_owned(k, (vx1 - 0.030, by, z0 + 1.072), (bx + 0.015, by, z0 + 1.062), 0.012, BRASS, f_idx, 'detail', room_id)
            _beam_owned(k, (bx + 0.015, by, z0 + 1.065), (bx + 0.015, by, z0 + 1.035), 0.010, BRASS, f_idx, 'detail', room_id)
            k.node(k.cyl, BRASS, (vx1 - 0.048, by + 0.055, z0 + 1.068), (0.016, 0.016, 0.030), rot=(0, pi / 2, 0), floor=f_idx, role='detail', owner=room_id)
        # Celadon soap dispenser & tumbler positioned strictly clear of vessel basin rim (>= 4 cm air gap!)
        acc_off = r_bowl + 0.082
        if by - acc_off >= van_y0 + 0.055:
            k.node(k.cyl, GLAZE, (bx + 0.03, by - acc_off, z0 + 0.932), (0.030, 0.030, 0.115), floor=f_idx, role='detail', owner=room_id)
            k.node(k.cyl, BRASS, (bx + 0.03, by - acc_off, z0 + 1.005), (0.011, 0.011, 0.032), floor=f_idx, role='detail', owner=room_id)
        if by + acc_off <= van_y1 - 0.055:
            k.node(k.cyl, CHALK, (bx + 0.03, by + acc_off, z0 + 0.918), (0.030, 0.030, 0.090), floor=f_idx, role='detail', owner=room_id)

    # Full-width warm-backlit brushed-brass mirror raised cleanly above wall & deck faucets (>= 3.4 cm Z gap!)
    my_lo, my_hi = van_y0 + 0.08, van_y1 - 0.08
    k.rect((vx1 - 0.018, my_lo - 0.015, z0 + 1.15, vx1 - 0.004, my_hi + 0.015, z0 + 2.09), 'cove_led_warm', f_idx, 'cove', f'{room_id}/mirror-glow', room_id)
    k.rect((vx1 - 0.038, my_lo, z0 + 1.17, vx1 - 0.018, my_hi, z0 + 2.07), BRASS, f_idx, 'detail', f'{room_id}/mirror-frame', room_id)
    k.rect((vx1 - 0.044, my_lo + 0.028, z0 + 1.198, vx1 - 0.036, my_hi - 0.028, z0 + 2.042), 'va-mirror', f_idx, 'detail', f'{room_id}/mirror-glass', room_id)
    for sc_y in (van_y0 + 0.035, van_y1 - 0.035):
        k.node(k.cyl, BRASS, (vx1 - 0.042, sc_y, z0 + 1.62), (0.020, 0.020, 0.42), floor=f_idx, role='fixture', owner=room_id)
        k.node(k.cyl, 'cove_led_warm', (vx1 - 0.056, sc_y, z0 + 1.62), (0.018, 0.018, 0.30), floor=f_idx, role='cove', owner=room_id)
    # Soft recessed ceiling downlights high above mirror (zero circular glare reflection!)
    add_recessed_downlights(
        k, [(0.5 * (vx0 + vx1) - 0.25, 0.5 * (van_y0 + van_y1))],
        z0 + H - 0.195, floor=f_idx, power=13.0, owner=room_id,
    )
    _register_furniture_box(k, vx0, vy0, vx1, vy1, f_idx, room_id, 'vanity', f'{room_id}/vanity')

    # 2. Marble-Clad Frameless Glass Walk-In Rain Shower Enclosure (along West wall sy1, open walk-in at South sx0)
    sx0, sy0, sx1, sy1 = box_m(*shower_ft)
    # Recessed honed limestone floor tray + linear brushed-brass floor drain
    k.rect((sx0, sy0 - 0.020, z0 + 0.004, sx1, sy1, z0 + 0.024), 't12-limestone', f_idx, 'finish', f'{room_id}/shower-tray', room_id)
    k.rect((sx0 + 0.14, sy1 - 0.14, z0 + 0.024, sx1 - 0.14, sy1 - 0.08, z0 + 0.027), BRASS, f_idx, 'detail', owner=room_id)
    # Large-format honed pale travertine feature wall panel along North shower wall (sx1).
    # Side-by-side architectural composition: thermostatic brass mixer & vertical slider bar on East/entry
    # side (sy0), recessed backlit toiletry niche & quartz shelf centered cleanly on West span (>= 10.5 cm gap!).
    k.rect((sx1 - 0.028, sy0 + 0.03, z0 + 0.024, sx1 - 0.004, sy1 - 0.02, z0 + 2.52), 't12-limestone', f_idx, 'wall-panel', f'{room_id}/shower-wall', room_id)
    sh_w = sy1 - sy0
    y_mix = sy0 + (0.16 if sh_w >= 0.74 else 0.13)
    mix_half = 0.068 if sh_w >= 0.74 else 0.055
    niche_lo = y_mix + mix_half + 0.105
    niche_hi = sy1 - 0.060
    ny_mid = 0.5 * (niche_lo + niche_hi)
    nw_half = min(0.28, max(0.11, 0.5 * (niche_hi - niche_lo)))
    jamb_t = 0.014
    # Disjoint zero-overlap recessed backlit niche frame, LED bar, quartzite shelf ledge & bottles
    k.rect((sx1 - 0.100, ny_mid - nw_half, z0 + 1.175, sx1 - 0.028, ny_mid + nw_half, z0 + 1.200),
           't11-kitchen-quartzite', f_idx, 'detail', f'{room_id}/shower-niche-shelf', room_id)
    k.rect((sx1 - 0.040, ny_mid - nw_half + jamb_t, z0 + 1.200, sx1 - 0.028, ny_mid + nw_half - jamb_t, z0 + 1.495),
           DARK, f_idx, 'detail', f'{room_id}/shower-niche-back', room_id)
    k.rect((sx1 - 0.095, ny_mid - nw_half, z0 + 1.200, sx1 - 0.028, ny_mid - nw_half + jamb_t, z0 + 1.495),
           DARK, f_idx, 'detail', f'{room_id}/shower-niche-jamb-e', room_id)
    k.rect((sx1 - 0.095, ny_mid + nw_half - jamb_t, z0 + 1.200, sx1 - 0.028, ny_mid + nw_half, z0 + 1.495),
           DARK, f_idx, 'detail', f'{room_id}/shower-niche-jamb-w', room_id)
    k.rect((sx1 - 0.095, ny_mid - nw_half, z0 + 1.495, sx1 - 0.028, ny_mid + nw_half, z0 + 1.515),
           DARK, f_idx, 'detail', f'{room_id}/shower-niche-top', room_id)
    k.rect((sx1 - 0.056, ny_mid - nw_half + 0.020, z0 + 1.475, sx1 - 0.040, ny_mid + nw_half - 0.020, z0 + 1.495),
           'cove_led_warm', f_idx, 'cove', f'{room_id}/shower-niche-led', room_id)
    k.node(k.cyl, GLAZE, (sx1 - 0.070, ny_mid - nw_half * 0.40, z0 + 1.265), (0.024, 0.024, 0.130),
           floor=f_idx, role='detail', name=f'{room_id}/shower-niche-bottle-0', owner=room_id)
    k.node(k.cyl, CHALK, (sx1 - 0.070, ny_mid + nw_half * 0.40, z0 + 1.2525), (0.022, 0.022, 0.105),
           floor=f_idx, role='detail', name=f'{room_id}/shower-niche-bottle-1', owner=room_id)

    # Fixed frameless glass screen on East side (sy0) with architectural brass wall clamps (ZERO floating towel rail!)
    scr_x0 = sx0 + min(0.64, 0.38 * (sx1 - sx0))
    k.rect((scr_x0, sy0 - 0.010, z0 + 0.024, sx1, sy0 + 0.008, z0 + 2.20), 't9-clear-glass', f_idx, 'glass', f'{room_id}/shower-glass', room_id)
    k.rect((scr_x0, sy0 - 0.018, z0 + 0.024, sx1, sy0 + 0.014, z0 + 0.048), BRASS, f_idx, 'detail', owner=room_id)
    k.rect((scr_x0, sy0 - 0.016, z0 + 2.18, sx1, sy0 + 0.012, z0 + 2.212), BRASS, f_idx, 'detail', owner=room_id)
    for cz_clip in (0.55, 1.85):
        k.rect((sx1 - 0.052, sy0 - 0.018, z0 + cz_clip - 0.028, sx1 - 0.004, sy0 + 0.016, z0 + cz_clip + 0.028), BRASS, f_idx, 'detail', owner=room_id)
    # Wall-mounted 3-rung heated brushed-brass towel warmer on a solid dry wall (anchored with brackets, ZERO floating!)
    if towel_wall is not None:
        tw_side, tw_a_ft, tw_b_ft = towel_wall
        tx_m, ty_m = local_m(tw_a_ft, tw_b_ft)
        if tw_side == 'south':
            # Mounted on South dry wall facing North (+X), horizontal span along Y_m
            for uy in (-0.18, 0.18):
                k.rect((tx_m, ty_m + uy - 0.014, z0 + 0.88, tx_m + 0.075, ty_m + uy + 0.014, z0 + 0.908), BRASS, f_idx, 'fixture', owner=room_id)
                k.rect((tx_m, ty_m + uy - 0.014, z0 + 1.46, tx_m + 0.075, ty_m + uy + 0.014, z0 + 1.488), BRASS, f_idx, 'fixture', owner=room_id)
                k.rect((tx_m + 0.060, ty_m + uy - 0.010, z0 + 0.86, tx_m + 0.080, ty_m + uy + 0.010, z0 + 1.52), BRASS, f_idx, 'fixture', owner=room_id)
            for rz in (0.94, 1.18, 1.42):
                k.rect((tx_m + 0.062, ty_m - 0.18, z0 + rz - 0.009, tx_m + 0.078, ty_m + 0.18, z0 + rz + 0.009), BRASS, f_idx, 'fixture', owner=room_id)
            k.rect((tx_m + 0.052, ty_m - 0.13, z0 + 1.00, tx_m + 0.088, ty_m + 0.13, z0 + 1.19), SAGE, f_idx, 'decor', owner=room_id)
            k.rect((tx_m + 0.054, ty_m - 0.12, z0 + 1.24, tx_m + 0.086, ty_m + 0.12, z0 + 1.43), CREAM, f_idx, 'decor', owner=room_id)
        elif tw_side == 'east':
            # Mounted on East dry wall facing West (+Y), horizontal span along X_m
            for ux in (-0.16, 0.16):
                k.rect((tx_m + ux - 0.014, ty_m, z0 + 0.88, tx_m + ux + 0.014, ty_m + 0.075, z0 + 0.908), BRASS, f_idx, 'fixture', owner=room_id)
                k.rect((tx_m + ux - 0.014, ty_m, z0 + 1.46, tx_m + ux + 0.014, ty_m + 0.075, z0 + 1.488), BRASS, f_idx, 'fixture', owner=room_id)
                k.rect((tx_m + ux - 0.010, ty_m + 0.060, z0 + 0.86, tx_m + ux + 0.010, ty_m + 0.080, z0 + 1.52), BRASS, f_idx, 'fixture', owner=room_id)
            for rz in (0.94, 1.18, 1.42):
                k.rect((tx_m - 0.16, ty_m + 0.062, z0 + rz - 0.009, tx_m + 0.16, ty_m + 0.078, z0 + rz + 0.009), BRASS, f_idx, 'fixture', owner=room_id)
            k.rect((tx_m - 0.12, ty_m + 0.052, z0 + 1.00, tx_m + 0.12, ty_m + 0.088, z0 + 1.19), SAGE, f_idx, 'decor', owner=room_id)
            k.rect((tx_m - 0.11, ty_m + 0.054, z0 + 1.24, tx_m + 0.11, ty_m + 0.086, z0 + 1.43), CREAM, f_idx, 'decor', owner=room_id)

    # Ceiling-mounted wide brushed-brass rainfall shower head + East-side brass mixer & handheld slider bar
    scx, scy = 0.5 * (sx0 + sx1), 0.5 * (sy0 + sy1)
    k.node(k.cyl, BRASS, (scx, scy, z0 + 2.26), (0.175, 0.175, 0.018), floor=f_idx, role='fixture', owner=room_id)
    _beam_owned(k, (scx, scy, z0 + 2.27), (scx, scy, z0 + 2.95), 0.012, BRASS, f_idx, 'fixture', room_id)
    k.rect((sx1 - 0.055, y_mix - mix_half, z0 + 0.96, sx1 - 0.028, y_mix + mix_half, z0 + 1.08),
           BRASS, f_idx, 'fixture', f'{room_id}/shower-mixer', room_id)
    k.node(k.cyl, BRASS, (sx1 - 0.058, y_mix, z0 + 1.47), (0.010, 0.010, 0.62),
           floor=f_idx, role='fixture', name=f'{room_id}/shower-slider-bar', owner=room_id)
    for mi, bz in enumerate((1.20, 1.74)):
        k.rect((sx1 - 0.048, y_mix - 0.014, z0 + bz - 0.014, sx1 - 0.028, y_mix + 0.014, z0 + bz + 0.014),
               BRASS, f_idx, 'fixture', f'{room_id}/shower-bar-mount-{mi}', room_id)
    k.rect((sx1 - 0.088, y_mix - 0.016, z0 + 1.47, sx1 - 0.068, y_mix + 0.016, z0 + 1.53),
           BRASS, f_idx, 'fixture', f'{room_id}/shower-handheld-cradle', room_id)
    k.node(k.cyl, BRASS, (sx1 - 0.100, y_mix, z0 + 1.55), (0.012, 0.012, 0.16),
           floor=f_idx, role='fixture', name=f'{room_id}/shower-handheld-wand', owner=room_id)
    # Sleek cantilevered floating honed-limestone shower bench (thin modern architectural slab, NOT a heavy block!)
    if include_shower_bench and (sx1 - sx0) >= 1.30:
        k.rect((sx1 - 0.34, sy0 + 0.08, z0 + 0.40, sx1 - 0.03, sy1 - 0.04, z0 + 0.465), 't11-kitchen-quartzite', f_idx, 'furniture', f'{room_id}/shower-bench', room_id)
        k.rect((sx1 - 0.28, sy0 + 0.12, z0 + 0.382, sx1 - 0.05, sy1 - 0.08, z0 + 0.40), 'cove_led_warm', f_idx, 'cove', owner=room_id)

    # 3. Sculpted Rimless Wall-Hung Porcelain WC + Concealed-Cistern Marble Bulkhead + Brushed-Brass Flush Plate
    wx0, wy0, wx1, wy1 = box_m(*wc_ft)
    wcx, wcy = 0.5 * (wx0 + wx1), 0.5 * (wy0 + wy1)
    wc_prof = [(0, 0), (0.14, 0), (0.16, 0.05), (0.19, 0.14), (0.21, 0.24), (0.20, 0.29), (0, 0.29)]
    if wc_wall == 'east':
        # Mounted on East wall (wy0), projecting West (+Y)
        k.rect((wx0, wy0, z0 + 0.008, wx1, wy0 + 0.14, z0 + 1.08), 't12-limestone', f_idx, 'furniture', f'{room_id}/wc-bulkhead', room_id)
        k.rect((wx0 - 0.01, wy0, z0 + 1.08, wx1 + 0.01, wy0 + 0.155, z0 + 1.112), 't11-kitchen-quartzite', f_idx, 'detail', owner=room_id)
        k.rect((wcx - 0.10, wy0 + 0.138, z0 + 0.88, wcx + 0.10, wy0 + 0.156, z0 + 1.00), BRASS, f_idx, 'fixture', owner=room_id)
        _lathe(k, (wcx, wy0 + 0.36, z0 + 0.14), wc_prof, 'quartz_nano_white', f_idx, 'furniture', 24, room_id)
        k.node(k.cyl, 't12-coping', (wcx, wy0 + 0.37, z0 + 0.442), (0.185, 0.22, 0.024), floor=f_idx, role='furniture', name=f'{room_id}/wc-bowl', owner=room_id)
    else:
        # Mounted on South wall (wx0), projecting North (+X)
        k.rect((wx0, wy0, z0 + 0.008, wx0 + 0.14, wy1, z0 + 1.08), 't12-limestone', f_idx, 'furniture', f'{room_id}/wc-bulkhead', room_id)
        k.rect((wx0, wy0 - 0.01, z0 + 1.08, wx0 + 0.155, wy1 + 0.01, z0 + 1.112), 't11-kitchen-quartzite', f_idx, 'detail', owner=room_id)
        k.rect((wx0 + 0.138, wcy - 0.10, z0 + 0.88, wx0 + 0.156, wcy + 0.10, z0 + 1.00), BRASS, f_idx, 'fixture', owner=room_id)
        _lathe(k, (wx0 + 0.36, wcy, z0 + 0.14), wc_prof, 'quartz_nano_white', f_idx, 'furniture', 24, room_id)
        k.node(k.cyl, 't12-coping', (wx0 + 0.37, wcy, z0 + 0.442), (0.22, 0.185, 0.024), floor=f_idx, role='furniture', name=f'{room_id}/wc-bowl', owner=room_id)
    _register_furniture_box(k, wx0, wy0, wx1, wy1, f_idx, room_id, 'wc', f'{room_id}/wc')

    # 4. Optional Real Hollow Sculpted Matte-White Freestanding Oval Soaking Tub + Teak Caddy + Brass Floor Filler
    if tub_ft is not None:
        tx0, ty0, tx1, ty1 = box_m(*tub_ft)
        tcx, tcy = 0.5 * (tx0 + tx1), 0.5 * (ty0 + ty1)
        tub_rx = 0.5 * (tx1 - tx0) - 0.03
        tub_ry = 0.5 * (ty1 - ty0) - 0.03
        # Revolve a hollow double-walled curved soaking-tub profile in unit radius and scale anisotropically to oval!
        tub_prof = [
            (0.0, 0.0), (0.78, 0.0), (0.90, 0.08), (0.97, 0.24), (1.00, 0.48), (0.99, 0.58),
            (0.93, 0.59), (0.89, 0.56), (0.85, 0.22), (0.76, 0.10), (0.68, 0.07), (0.0, 0.07),
        ]
        tub_mesh = trimesh.creation.revolve(tub_prof, sections=36)
        tub_asset = k.asset(tub_mesh, smooth=True)
        k.node(tub_asset, 'quartz_nano_white', (tcx, tcy, z0 + 0.008), (tub_rx, tub_ry, 1.0),
               floor=f_idx, role='furniture', name=f'{room_id}/soaking-tub', owner=room_id)
        k.node(k.cyl, BRASS, (tcx, tcy, z0 + 0.082), (0.028, 0.028, 0.008), floor=f_idx, role='detail', owner=room_id)
        # Warm Burma-teak bath caddy tray with folded towel & glowing spa candle across center of tub
        k.rect((tcx - tub_rx * 1.01, tcy - 0.10, z0 + 0.592, tcx + tub_rx * 1.01, tcy + 0.10, z0 + 0.618), TEAK, f_idx, 'detail', owner=room_id)
        k.rect((tcx - 0.12, tcy - 0.07, z0 + 0.618, tcx + 0.05, tcy + 0.07, z0 + 0.665), SAGE, f_idx, 'decor', owner=room_id)
        k.node(k.cyl, CHALK, (tcx + 0.16, tcy, z0 + 0.652), (0.030, 0.030, 0.068), floor=f_idx, role='decor', owner=room_id)
        # Freestanding brushed-brass floor-mounted gooseneck tub filler cleanly beside tub (zero base clip!)
        fx, fy = tx1 + 0.05, tcy
        k.node(k.cyl, BRASS, (fx, fy, z0 + 0.025), (0.065, 0.065, 0.04), floor=f_idx, role='fixture', owner=room_id)
        _beam_owned(k, (fx, fy, z0 + 0.03), (fx, fy, z0 + 0.88), 0.018, BRASS, f_idx, 'fixture', room_id)
        _beam_owned(k, (fx, fy, z0 + 0.88), (fx - 0.27, fy, z0 + 0.82), 0.014, BRASS, f_idx, 'fixture', room_id)
        _register_furniture_box(k, tx0, ty0, tx1, ty1, f_idx, room_id, 'soaking-tub', f'{room_id}/soaking-tub')

    # 5. Soft Woven Cotton Bath Mat centered in the dry standing floor
    if mat_ft is not None:
        mx0, my0, mx1, my1 = box_m(*mat_ft)
        k.rect((mx0, my0, z0 + 0.008, mx1, my1, z0 + 0.017), RUG, f_idx, 'rug', f'{room_id}/bath-mat', room_id)


def furnish_ground_floor(k: SceneKit, scene: dict, b: dict, H: float) -> dict:
    """Furnish Ground Floor: interactive Drawing Room sliders, Grand Open Living Hall,
    Formal NE Drawing Room, Sacred NE Pooja Mandir, 8-Seater Double-Height Dining Atrium,
    Widened Sage & Cream Modular Kitchen, Enlarged Ground Master Suite, Spa Bath & Powder Room."""
    # Register private textile & botanical materials + soft cushion/drape/blanket assets
    scene['materials'].update(PRIV_MATERIALS)
    _soft_forms(k)
    relief = _sprigs(k, flat=True)
    bouquet = _sprigs(k, flat=False)

    # 1. Interactive 3-Panel Ultra-Clear Glass Sliders for Formal Drawing Room!
    #    a) `drawing_north_slider` (y=9.0', x=24.75..32.75', 8'0" wide -> opens Drawing Room onto Verandah!)
    dns_x = local_m(24.75, 9.0)[0]
    dns_y0, dns_y1 = sorted((local_m(DRAWING_NORTH_SLIDER_SPAN_FT[0], 9.0)[1], local_m(DRAWING_NORTH_SLIDER_SPAN_FT[1], 9.0)[1]))
    _build_bypass_4panel_glass_slider(
        k, scene, 'drawing_north_slider', 'x', dns_x, dns_y0, dns_y1, SLIDER_HEIGHT_MM / 1000.0,
        track_sign=1.0, park_dir=-1.0, park_limit=local_m(38.3, 9.0)[1],
        wall_thickness=0.12, floor=0, z_base=0.0, exterior_trim_sign=1.0, n_panels=3,
    )
    #    b) `drawing_west_slider` (x=24.0', y=13.00..19.50', 6'6" wide -> unites expanded Drawing Room with Grand Living Hall,
    #       2'9" clear east of main_double_doors so doors and glass slider NEVER collide!)
    dws_y = local_m(24.0, 13.0)[1]
    dws_x0, dws_x1 = sorted((local_m(24.0, DRAWING_WEST_SLIDER_SPAN_FT[0])[0], local_m(24.0, DRAWING_WEST_SLIDER_SPAN_FT[1])[0]))
    _build_bypass_4panel_glass_slider(
        k, scene, 'drawing_west_slider', 'y', dws_y, dws_x0, dws_x1, SLIDER_HEIGHT_MM / 1000.0,
        track_sign=1.0, park_dir=1.0, park_limit=local_m(24.0, 9.45)[0],
        wall_thickness=0.12, floor=0, z_base=0.0, exterior_trim_sign=None, n_panels=3,
    )
    # Register HUD slider controls (Ground Drawing Room + F2 Coastal Terrace sliders)!
    scene['sliderControls'] = [
        {'id': 'drawing_west_slider', 'label': 'Drawing–Living slider', 'title': 'Open or close Drawing Room to Living Hall glass slider', 'targets': ['drawing_west_slider']},
        {'id': 'drawing_north_slider', 'label': 'Verandah slider', 'title': 'Open or close Drawing Room to Verandah glass slider', 'targets': ['drawing_north_slider']},
        {'id': 'f2_terrace_sliders', 'label': 'F2 Terrace sliders', 'title': 'Open or close Second Floor coastal terrace glass sliders', 'targets': ['sf_hall_west_slider', 'sf_lobby_west_slider', 'sf_hall_north_slider']},
        {'id': 'all_sliders', 'label': 'All sliders', 'title': 'Open or close all glass sliders across Ground & Second Floors', 'targets': ['drawing_west_slider', 'drawing_north_slider', 'sf_hall_west_slider', 'sf_lobby_west_slider', 'sf_hall_north_slider']},
    ]

    # 2. Grand Open Living Hall (336.25 sq ft — Flush West Stack at x=6.0', Palatial 12'6" TV Wall & Pushed-Back Sofa!)
    #    Expanded 12'6" unbroken TV feature wall (y=23.5', x=6.0..18.5', facing North; 75" OLED centered dead-on at x=12.25'!)
    _add_tv_wall_assembly(k, 'south', 23.5, 8.25, 16.25, 0, H, 'living_hall', 'living_hall/tv-75in', 1.56, 0.88)
    #    Grand Cream-Linen 3-Seat Main Sofa pushed cleanly BACK near the sunlit North window wall (y=4.0'),
    #    opening a huge 14'2" wide clutter-free marble Great Room right inside Main Double Doors with direct TV sightline!
    _build_sofa(k, (11.65, 6.05), pi / 2, 2.35, 0.88, CREAM, (ROSE, PEACOCK), 0, 'living_hall', 'living_hall/main-sofa')
    add_coffee_table(k, local_m(11.65, 9.85), radius=0.50, floor=0, owner='living_hall/coffee-table', z_offset=0.009)
    add_lounge_chair(k, local_m(4.15, 7.60), -0.38, floor=0, owner='living_hall/nw-chair-w', z_offset=0.009)
    add_lounge_chair(k, local_m(8.10, 16.80), -0.38, floor=0, owner='living_hall/accent-chair-w', z_offset=0.009)
    lrx0, lry0, lrx1, lry1 = box_m(2.6, 5.1, 15.6, 11.9)
    k.rect((lrx0, lry0, 0.009, lrx1, lry1, 0.015), 'va-rug-border', 0, 'rug', 'living_hall/main-rug-b', 'living_hall')
    k.rect((lrx0 + 0.08, lry0 + 0.08, 0.011, lrx1 - 0.08, lry1 - 0.08, 0.017), RUG, 0, 'rug', 'living_hall/main-rug', 'living_hall')
    #    Proud walnut-framed botanical gallery artwork centered cleanly on the shifted flush x=6.0' west wall!
    _add_framed_botanical(k, relief, 6.22, 19.20, 1.66, 'west', 0.96, 1.22, JADE, 0, 'living_hall/gallery-art')
    _add_curtains_and_pelmet(k, 2.00, 4.22, 8.00, 4.46, 0, H, 'living_hall/north-curtain-w')
    #    Proud walnut-framed botanical artwork centered on Powder Room north wall (y=10.5', x=3.0', facing North!)
    _add_framed_botanical(k, relief, 3.00, 10.28, 1.58, 'south', 0.88, 1.08, ROSE, 0, 'living_hall/art')

    # 3. Expanded Formal NE Drawing Room (138.0 sq ft, 15'0" x 11'0" — South wall extended +1'0" to y=20.0'!)
    #    Main sofa faces North (+X_scene, yaw=-pi/2) toward Verandah glass slider; NE lounge chairs angle inward
    _build_sofa(k, (28.55, 18.25), -pi / 2, 2.25, 0.88, CREAM, (PEACOCK, ROSE), 0, 'drawing_room', 'drawing_room/sofa')
    add_lounge_chair(k, local_m(35.80, 10.85), 0.22, floor=0, owner='drawing_room/chair-ne', z_offset=0.009)
    add_lounge_chair(k, local_m(35.80, 13.95), -0.22, floor=0, owner='drawing_room/chair-se', z_offset=0.009)
    add_coffee_table(k, local_m(28.55, 14.20), radius=0.45, floor=0, owner='drawing_room/coffee-table', z_offset=0.009)
    drx0, dry0, drx1, dry1 = box_m(24.9, 12.1, 32.3, 18.9)
    k.rect((drx0, dry0, 0.009, drx1, dry1, 0.017), RUG, 0, 'rug', 'drawing_room/area-rug', 'drawing_room')
    #    Slim travertine & fluted-teak console on NW solid pier (x=24.22..25.18', y=9.60..12.45') + proud framed art!
    cx0, cy0, cx1, cy1 = box_m(24.22, 9.60, 25.18, 12.45)
    k.rect((cx0, cy0, 0.02, cx1, cy1, 0.78), TEAK, 0, 'furniture', 'drawing_room/console', 'drawing_room')
    k.rect((cx0 - 0.01, cy0 - 0.02, 0.78, cx1 + 0.01, cy1 + 0.02, 0.82), 't11-kitchen-quartzite', 0, 'furniture', owner='drawing_room/console')
    _bouquet(k, bouquet, (0.5 * (cx0 + cx1), 0.5 * (cy0 + cy1), 0.82), 'drawing_room/console', size=0.82, floor=0)
    _add_framed_botanical(k, relief, 24.22, 11.02, 1.62, 'west', 0.76, 0.96, JADE, 0, 'drawing_room/art')
    _register_furniture_box(k, cx0, cy0, cx1, cy1, 0, 'drawing_room', 'console', 'drawing_room/console')
    _add_curtains_and_pelmet(k, 38.55, 9.55, 38.80, 15.15, 0, H, 'drawing_room/east-curtain')

    # 4. Sacred NE Pooja Room / Mandir
    _build_pooja_mandir(k, H)

    # 5. Widened Double-Height Dining Hall (146.75 sq ft, 8-seater Burma-teak & marble dining table!)
    #    Nudged slightly South to y=24.3..27.1' so BOTH North & South dining aisles remain >= 3'2" clear!
    tx0, ty0, tx1, ty1 = box_m(23.2, 24.3, 29.8, 27.1)
    tcx, tcy = 0.5 * (tx0 + tx1), 0.5 * (ty0 + ty1)
    k.rect((tx0, ty0, 0.72, tx1, ty1, 0.765), 't11-kitchen-quartzite', 0, 'furniture', 'dining_hall/table-top', 'dining_hall')
    k.rect((tx0 + 0.06, ty0 + 0.06, 0.68, tx1 - 0.06, ty1 - 0.06, 0.72), TEAK, 0, 'furniture', owner='dining_hall')
    for lx in (tx0 + 0.14, tx1 - 0.14):
        for ly in (ty0 + 0.22, ty1 - 0.22):
            k.rect((lx - 0.032, ly - 0.032, 0.01, lx + 0.032, ly + 0.032, 0.72), DARK, 0, 'furniture', owner='dining_hall')
    _bouquet(k, bouquet, (tcx, tcy, 0.765), 'dining_hall/centerpiece', size=0.88, floor=0)
    # 6 side dining chairs + 2 head chairs (neatly tucked in to preserve generous 3'+ walkways!)
    for side_x, sign_x in ((tx0 - 0.22, -1), (tx1 + 0.22, 1)):
        for dy_off in (-0.64, 0.0, 0.64):
            k.rect((side_x - 0.20, tcy + dy_off - 0.20, 0.44, side_x + 0.20, tcy + dy_off + 0.20, 0.49), SAGE, 0, 'furniture', owner='dining_hall')
            k.rect((side_x + sign_x * 0.18, tcy + dy_off - 0.19, 0.44, side_x + sign_x * 0.22, tcy + dy_off + 0.19, 0.90), TEAK, 0, 'furniture', owner='dining_hall')
            for dx_l in (-0.16, 0.16):
                for dy_l in (-0.16, 0.16):
                    k.rect((side_x + dx_l - 0.018, tcy + dy_off + dy_l - 0.018, 0.01, side_x + dx_l + 0.018, tcy + dy_off + dy_l + 0.018, 0.44), DARK, 0, 'furniture', owner='dining_hall')
    for side_y, sign_y in ((ty0 - 0.22, -1), (ty1 + 0.22, 1)):
        k.rect((tcx - 0.20, side_y - 0.20, 0.44, tcx + 0.20, side_y + 0.20, 0.49), PEACOCK, 0, 'furniture', owner='dining_hall')
        k.rect((tcx - 0.19, side_y + sign_y * 0.18, 0.44, tcx + 0.19, side_y + sign_y * 0.22, 0.90), TEAK, 0, 'furniture', owner='dining_hall')
        for dx_l in (-0.16, 0.16):
            for dy_l in (-0.16, 0.16):
                k.rect((tcx + dx_l - 0.018, side_y + dy_l - 0.018, 0.01, tcx + dx_l + 0.018, side_y + dy_l + 0.018, 0.44), DARK, 0, 'furniture', owner='dining_hall')
    _register_furniture_box(k, tx0 - 0.40, ty0 - 0.40, tx1 + 0.40, ty1 + 0.40, 0, 'dining_hall', 'dining-set', 'dining_hall/table')

    # 6. Widened Luxury Modular Kitchen, Store & Wash/Utility
    _build_modular_kitchen(k, H)

    # 7. Grand Expanded Ground Master Suite (259.0 sq ft, x=0.0..18.5', y=23.5..37.5') + Spa Bath + Powder Room
    #    Bed shifted cleanly south to y=29.2..35.0' so East-wall entry door (x=18.5', y=24.25..27.50') opens 100% unobstructed!
    _add_bed_assembly(k, 11.4, 29.2, 18.2, 35.0, 'east', 0, H, 'master_bedroom')
    _add_pleated_curtains(k, 6.2, 37.02, 14.8, 37.24, 0, H, 'master_bedroom/south-curtain', PRIV_ROSE)
    for ti, ty_ft in enumerate((30.4, 32.1, 33.8)):
        _add_framed_botanical(k, relief, 18.26, ty_ft, 1.84, 'east', 0.44, 0.58, (ROSE, SAGE, PEACOCK)[ti], 0, f'master_bedroom/art-{ti}')
    # Sunlit South-West Reading Chair & Side Table inside the spacious 259 sq ft Ground Master Suite (clear of South gully door!)
    add_lounge_chair(k, local_m(4.2, 31.8), -0.65, floor=0, owner='master_bedroom/reading-chair', z_offset=0.009)
    add_coffee_table(k, local_m(6.8, 33.4), radius=0.28, floor=0, owner='master_bedroom/reading-table', z_offset=0.009)
    # 4-door Wardrobe Carcass on North wall of Ground Master Suite (x=8.50..14.15', y=23.7..25.55', doors finished by Finishes!)
    wx0, wy0, wx1, wy1 = box_m(8.50, 23.70, 14.15, 25.55)
    k.rect((wx0, wy0, 0.01, wx1, wy1, 2.40), DARK, 0, 'furniture', 'master_bedroom/wardrobe-case', 'master_bedroom')
    _register_furniture_box(k, wx0, wy0, wx1, wy1, 0, 'master_bedroom', 'wardrobe', 'master_bedroom/wardrobe')

    # Spacious Ground Master Spa Bath (54.0 sq ft, x=0.0..6.0', y=14.5..23.5'; flush straight x=6.0' wall!)
    _build_luxury_spa_bath(
        k, 0, H, 'master_bath',
        vanity_ft=(3.05, 14.72, 5.72, 16.36),
        shower_ft=(0.22, 14.72, 2.68, 19.50),
        wc_ft=(3.95, 18.80, 5.78, 21.00),
        tub_ft=None,
        mat_ft=(0.90, 20.20, 3.40, 22.30),
        sinks=1,
        wc_wall='east',
        include_linen_tower=False,
        include_shower_bench=True,
        towel_wall=('east', 5.78, 17.50),
    )
    # Modular Luxury Guest Powder Room (24.0 sq ft, x=0.0..6.0', y=10.5..14.5', clear entry at x=3.2..6.0')
    pvx0, pvy0, pvx1, pvy1 = box_m(0.35, 10.72, 2.95, 12.10)
    k.rect((pvx0 + 0.02, pvy0, 0.34, pvx1, pvy1, 0.82), DARK, 0, 'furniture', 'powder_room/vanity', 'powder_room')
    k.rect((pvx0 + 0.04, pvy0 + 0.04, 0.32, pvx1 - 0.04, pvy1 - 0.04, 0.34), 'cove_led_warm', 0, 'cove', owner='powder_room')
    for dz0, dz1 in ((0.355, 0.565), (0.585, 0.802)):
        k.rect((pvx0 - 0.004, pvy0 + 0.02, dz0, pvx0 + 0.022, pvy1 - 0.02, dz1), TEAK, 0, 'furniture', owner='powder_room')
        for fi in range(11):
            fy = pvy0 + 0.04 + (fi + 0.5) * (pvy1 - pvy0 - 0.08) / 11.0
            k.rect((pvx0 - 0.010, fy - 0.008, dz0 + 0.010, pvx0 - 0.002, fy + 0.008, dz1 - 0.010), DARK, 0, 'detail', owner='powder_room')
        k.rect((pvx0 - 0.022, 0.5 * (pvy0 + pvy1) - 0.13, dz1 - 0.024, pvx0 - 0.006, 0.5 * (pvy0 + pvy1) + 0.13, dz1 - 0.010), BRASS, 0, 'detail', owner='powder_room')
    k.rect((pvx0 - 0.015, pvy0 - 0.012, 0.82, pvx1 + 0.008, pvy1 + 0.012, 0.87), 't11-kitchen-quartzite', 0, 'furniture', owner='powder_room')
    k.rect((pvx1 - 0.026, pvy0 - 0.010, 0.87, pvx1, pvy1 + 0.010, 0.96), 't11-kitchen-quartzite', 0, 'detail', owner='powder_room')
    p_r = 0.150
    p_bx = pvx0 + p_r + 0.042
    p_by = 0.5 * (pvy0 + pvy1)
    p_bowl = [(0, 0), (0.095, 0), (0.138, 0.03), (p_r, 0.085), (0.146, 0.115), (0.132, 0.115), (0.116, 0.04), (0.075, 0.02), (0, 0.018)]
    _lathe(k, (p_bx, p_by, 0.87), p_bowl, 'quartz_nano_white', 0, 'detail', 22, 'powder_room')
    k.node(k.cyl, BRASS, (p_bx, p_by, 0.892), (0.020, 0.020, 0.007), floor=0, role='detail', owner='powder_room')
    # Sleek wall-mounted concealed brass mixer (ZERO overlap with ceramic vessel bowl!)
    k.rect((pvx1 - 0.036, p_by - 0.075, 1.02, pvx1 - 0.024, p_by + 0.075, 1.09), BRASS, 0, 'detail', owner='powder_room')
    _beam_owned(k, (pvx1 - 0.030, p_by, 1.055), (p_bx + 0.012, p_by, 1.045), 0.011, BRASS, 0, 'detail', 'powder_room')
    _beam_owned(k, (p_bx + 0.012, p_by, 1.048), (p_bx + 0.012, p_by, 1.020), 0.009, BRASS, 0, 'detail', 'powder_room')
    k.node(k.cyl, GLAZE, (p_bx + 0.02, p_by - 0.24, 0.925), (0.028, 0.028, 0.11), floor=0, role='detail', owner='powder_room')
    k.node(k.cyl, BRASS, (p_bx + 0.02, p_by - 0.24, 0.992), (0.010, 0.010, 0.028), floor=0, role='detail', owner='powder_room')
    k.rect((pvx1 - 0.018, pvy0 + 0.03, 1.12, pvx1 - 0.004, pvy1 - 0.03, 1.98), 'cove_led_warm', 0, 'cove', owner='powder_room')
    k.rect((pvx1 - 0.036, pvy0 + 0.05, 1.14, pvx1 - 0.018, pvy1 - 0.05, 1.96), BRASS, 0, 'detail', owner='powder_room')
    k.rect((pvx1 - 0.042, pvy0 + 0.08, 1.17, pvx1 - 0.034, pvy1 - 0.08, 1.93), 'va-mirror', 0, 'detail', owner='powder_room')
    pw0, pwy0, pw1, pwy1 = box_m(0.35, 12.80, 2.60, 14.22)
    pw_prof = [(0, 0), (0.13, 0), (0.15, 0.05), (0.18, 0.14), (0.20, 0.24), (0.19, 0.29), (0, 0.29)]
    k.rect((pw0, pwy0, 0.008, pw0 + 0.13, pwy1, 1.04), 't12-limestone', 0, 'furniture', owner='powder_room')
    k.rect((pw0 - 0.005, pwy0 - 0.01, 1.04, pw0 + 0.145, pwy1 + 0.01, 1.072), 't11-kitchen-quartzite', 0, 'detail', owner='powder_room')
    k.rect((pw0 + 0.128, 0.5 * (pwy0 + pwy1) - 0.09, 0.86, pw0 + 0.145, 0.5 * (pwy0 + pwy1) + 0.09, 0.97), BRASS, 0, 'fixture', owner='powder_room')
    _lathe(k, (pw0 + 0.34, 0.5 * (pwy0 + pwy1), 0.14), pw_prof, 'quartz_nano_white', 0, 'furniture', 22, 'powder_room')
    k.node(k.cyl, 't12-coping', (pw0 + 0.35, 0.5 * (pwy0 + pwy1), 0.44), (0.20, 0.17, 0.024), floor=0, role='furniture', name='powder_room/wc', owner='powder_room')

    return {'relief': relief, 'bouquet': bouquet}


def furnish_first_floor(k: SceneKit, b: dict, H: float, assets: dict) -> None:
    """Furnish First Floor: Grand 288 sq ft Master Suite, Walk-In Arched-Cane Dressing,
    Enlarged 97.75 sq ft Grand Master Spa Bath, Tucked Private 45 sq ft Guest En-Suite Bath
    (north of Guest Suite, concealed behind Atrium Guest Foyer art wall), Pure Rectangular
    Cupboard-Free 160 sq ft SW Guest Suite, Sunlit NE Family Hall Lounge, and Expanded
    162.75 sq ft SE Zen Meditation Sanctuary."""
    # 1. Grand NW-North Upper Master Suite (288.0 sq ft, x=2.5..26.5', y=2.0..14.0' — 24'0" x 12'0"!)
    _add_bed_assembly(k, 11.20, 2.22, 17.30, 8.95, 'north', 1, H, 'u_master_bedroom')
    _add_pleated_curtains(k, 3.35, 2.24, 8.85, 2.46, 1, H, 'u_master_bedroom/north-curtain-w', WHITE)
    _add_pleated_curtains(k, 19.65, 2.24, 25.15, 2.46, 1, H, 'u_master_bedroom/north-curtain-e', WHITE)
    _add_pleated_curtains(k, 2.74, 4.00, 2.96, 12.00, 1, H, 'u_master_bedroom/west-curtain', PRIV_SAGE)
    for ti, tx_ft in enumerate((12.40, 14.25, 16.10)):
        _add_framed_botanical(k, assets['relief'], tx_ft, 2.22, H + 1.88, 'north', 0.48, 0.64, (SAGE, ROSE, PEACOCK)[ti], 1, f'u_master_bedroom/art-{ti}')
    fb0, fby0, fb1, fby1 = box_m(11.95, 9.60, 16.55, 10.75)
    k.rect((fb0, fby0, H + 0.33, fb1, fby1, H + 0.435), SAGE, 1, 'furniture', 'u_master_bedroom/foot-bench', 'u_master_bedroom')
    add_lounge_chair(k, local_m(5.0, 6.2), pi / 2 - 0.28, floor=1, owner='u_master_bedroom/reading-chair-n', z_offset=H + 0.009)
    add_lounge_chair(k, local_m(5.0, 11.0), -pi / 2 + 0.28, floor=1, owner='u_master_bedroom/reading-chair-s', z_offset=H + 0.009)
    add_coffee_table(k, local_m(5.6, 8.6), radius=0.32, floor=1, owner='u_master_bedroom/reading-table', z_offset=H + 0.009)
    mr0, mry0, mr1, mry1 = box_m(3.8, 5.6, 7.6, 11.6)
    k.rect((mr0, mry0, H + 0.009, mr1, mry1, H + 0.015), 'va-rug-border', 1, 'rug', 'u_master_bedroom/lounge-rug-b', 'u_master_bedroom')
    k.rect((mr0 + 0.07, mry0 + 0.07, H + 0.011, mr1 - 0.07, mry1 - 0.07, H + 0.017), RUG, 1, 'rug', 'u_master_bedroom/lounge-rug', 'u_master_bedroom')
    ec0, ecy0, ec1, ecy1 = box_m(24.75, 7.90, 26.18, 12.70)
    k.rect((ec0, ecy0, H + 0.02, ec1, ecy1, H + 0.78), TEAK, 1, 'furniture', 'u_master_bedroom/east-credenza', 'u_master_bedroom')
    k.rect((ec0 - 0.01, ecy0 - 0.02, H + 0.78, ec1 + 0.01, ecy1 + 0.02, H + 0.82), 't11-kitchen-quartzite', 1, 'furniture', owner='u_master_bedroom/east-credenza')
    _bouquet(k, assets['bouquet'], (0.5 * (ec0 + ec1), 0.5 * (ecy0 + ecy1), H + 0.82), 'u_master_bedroom/east-credenza', size=0.82, floor=1)
    _add_framed_botanical(k, assets['relief'], 26.26, 10.30, H + 1.66, 'east', 0.78, 0.96, JADE, 1, 'u_master_bedroom/east-art')
    _register_furniture_box(k, ec0, ecy0, ec1, ecy1, 1, 'u_master_bedroom', 'credenza', 'u_master_bedroom/east-credenza')

    # 2. Walk-In Dressing Corridor (38.25 sq ft, x=14.0..18.5', y=14.0..22.5' — aligned flush with x=18.5' spine!)
    d0, dy0, d1, dy1 = box_m(16.92, 14.60, 18.28, 21.90)
    k.rect((d0, dy0, H + 0.01, d1, dy1, H + 2.40), DARK, 1, 'furniture', 'u_dressing/wardrobe-0', 'u_dressing')
    _register_furniture_box(k, d0, dy0, d1, dy1, 1, 'u_dressing', 'wardrobe', 'u_dressing/wardrobe-0')
    mx0, my0, mx1, my1 = box_m(14.22, 14.45, 14.30, 16.25)
    k.rect((mx0, my0, H + 0.30, mx1, my1, H + 2.15), BRASS, 1, 'detail', 'u_dressing/mirror-frame', 'u_dressing')
    k.rect((mx0 + 0.03, my0 - 0.006, H + 0.34, mx1 - 0.03, my0 + 0.004, H + 2.11), 'va-mirror', 1, 'detail', 'u_dressing/mirror-glass', 'u_dressing')

    # 3. Enlarged 97.75 sq ft Grand First-Floor Master Spa Bath (x=2.5..14.0', y=14.0..22.5' — zero compromise!)
    _build_luxury_spa_bath(
        k, 1, H, 'u_en_suite',
        vanity_ft=(6.35, 14.20, 13.72, 15.95),
        shower_ft=(2.72, 14.22, 5.85, 18.55),
        wc_ft=(11.45, 19.95, 13.75, 22.25),
        tub_ft=(2.85, 19.35, 7.95, 22.25),
        mat_ft=(7.30, 16.90, 10.60, 19.25),
        sinks=2,
        wc_wall='south',
        include_linen_tower=True,
        include_shower_bench=True,
        towel_wall=('south', 9.75, 22.28),
    )

    # 4. Private Tucked SW Guest En-Suite Spa Bath (45.0 sq ft, x=2.5..11.5', y=22.5..27.5')!
    #    Positioned NORTH of the Guest Suite with South door (y=27.5', x=5.90..8.40') opening straight onto
    #    the glowing fluted-teak vanity & mirror while the WC tucks discreetly around the East corner!
    _build_luxury_spa_bath(
        k, 1, H, 'u_guest_bath',
        vanity_ft=(5.80, 22.72, 9.25, 24.18),
        shower_ft=(2.72, 22.72, 5.40, 27.28),
        wc_ft=(9.55, 23.85, 11.28, 26.15),
        tub_ft=None,
        mat_ft=(6.15, 24.85, 8.85, 26.75),
        sinks=1,
        wc_wall='east',
        include_linen_tower=False,
        include_shower_bench=False,
        towel_wall=('south', 9.95, 27.28),
    )

    # 5. Pure Rectangular Cupboard-Free SW Guest Suite (160.0 sq ft, x=2.5..18.5', y=27.5..37.5')!
    #    ZERO cupboards! Tailored hotel bed centered on solid East wall facing West sunlit window & reading lounge;
    #    entry door at North-East (y=27.5', x=12.00..15.00') opens 100% clear of the bed & looks into airy room!
    _add_bed_assembly(k, 12.15, 30.45, 18.28, 35.65, 'east', 1, H, 'u_medium_bedroom')
    _add_pleated_curtains(k, 4.60, 37.02, 13.00, 37.24, 1, H, 'u_medium_bedroom/south-curtain', PRIV_SAGE)
    _add_pleated_curtains(k, 2.74, 29.60, 2.96, 36.20, 1, H, 'u_medium_bedroom/west-curtain', PRIV_SAGE)
    for ti, ty_ft in enumerate((31.40, 33.05, 34.70)):
        _add_framed_botanical(k, assets['relief'], 18.26, ty_ft, H + 1.84, 'east', 0.44, 0.58, (SAGE, ROSE, PEACOCK)[ti], 1, f'u_medium_bedroom/art-{ti}')
    # Sunlit West Reading Lounge overlooking BOTH panoramic West & South windows (crisp 20+ cm table & curtain air gap!)
    add_lounge_chair(k, local_m(4.9, 30.35), pi / 2 - 0.25, floor=1, owner='u_medium_bedroom/reading-chair-n', z_offset=H + 0.009)
    add_lounge_chair(k, local_m(4.9, 35.45), -pi / 2 + 0.25, floor=1, owner='u_medium_bedroom/reading-chair-s', z_offset=H + 0.009)
    add_coffee_table(k, local_m(6.3, 32.90), radius=0.25, floor=1, owner='u_medium_bedroom/reading-table', z_offset=H + 0.009)
    gr0, gry0, gr1, gry1 = box_m(3.7, 29.5, 7.8, 36.3)
    k.rect((gr0, gry0, H + 0.009, gr1, gry1, H + 0.015), 'va-rug-border', 1, 'rug', 'u_medium_bedroom/lounge-rug-b', 'u_medium_bedroom')
    k.rect((gr0 + 0.07, gry0 + 0.07, H + 0.011, gr1 - 0.07, gry1 - 0.07, H + 0.017), RUG, 1, 'rug', 'u_medium_bedroom/lounge-rug', 'u_medium_bedroom')

    # 6. Sunlit Upper Family Hall NE Lounge + Sculptural Atrium Guest Foyer Console (smart lobby use!)
    _build_sofa(k, (28.3, 10.75), pi, 1.80, 0.86, CREAM, (SAGE, PEACOCK), 1, 'u_family_gallery', 'u_family_gallery/lounge-sofa', z0=H + 0.009)
    add_coffee_table(k, local_m(31.4, 10.75), radius=0.38, floor=1, owner='u_family_gallery/coffee-table', z_offset=H + 0.009)
    fr0, fry0, fr1, fry1 = box_m(27.2, 8.0, 33.4, 13.7)
    k.rect((fr0, fry0, H + 0.009, fr1, fry1, H + 0.015), 'va-rug-border', 1, 'rug', 'u_family_gallery/rug-b', 'u_family_gallery')
    k.rect((fr0 + 0.08, fry0 + 0.08, H + 0.011, fr1 - 0.08, fry1 - 0.08, H + 0.017), RUG, 1, 'rug', 'u_family_gallery/rug', 'u_family_gallery')
    _add_framed_botanical(k, assets['relief'], 26.74, 10.75, H + 1.68, 'west', 0.78, 0.96, JADE, 1, 'u_family_gallery/art')
    # Sculptural Atrium Guest Foyer console & framed art concealing u_guest_bath along solid x=11.5' wall!
    fc0, fcy0, fc1, fcy1 = box_m(11.74, 23.35, 12.74, 26.65)
    k.rect((fc0, fcy0, H + 0.02, fc1, fcy1, H + 0.78), TEAK, 1, 'furniture', 'u_family_gallery/foyer-console', 'u_family_gallery')
    k.rect((fc0 - 0.01, fcy0 - 0.02, H + 0.78, fc1 + 0.01, fcy1 + 0.02, H + 0.82), 't11-kitchen-quartzite', 1, 'furniture', owner='u_family_gallery/foyer-console')
    _bouquet(k, assets['bouquet'], (0.5 * (fc0 + fc1), 0.5 * (fcy0 + fcy1), H + 0.82), 'u_family_gallery/foyer-console', size=0.80, floor=1)
    _add_framed_botanical(k, assets['relief'], 11.74, 25.00, H + 1.66, 'west', 0.74, 0.92, ROSE, 1, 'u_family_gallery/foyer-art')
    _register_furniture_box(k, fc0, fcy0, fc1, fcy1, 1, 'u_family_gallery', 'console', 'u_family_gallery/foyer-console')

    # 6b. Solid South Staircase Wall Luxury Fluted-Teak Architectural Feature Panel (Villa Tirumala parity!)
    sx0, sy0, sx1, sy1 = box_m(22.20, 37.22, 29.20, 37.34)
    k.rect((sx0, sy0, H + 1.12, sx1, sy1, H + 2.66), DARK, 1, 'wall-panel', 'u_stair/south-feature-back', 'u_stair')
    n_slats = 24
    for si in range(n_slats):
        fy = sy0 + (si + 0.5) * (sy1 - sy0) / n_slats
        k.rect((sx1, fy - 0.020, H + 1.15, sx1 + 0.024, fy + 0.020, H + 2.63), TEAK, 1, 'wall-panel', owner='u_stair/south-feature')
    k.rect((sx0, sy0 - 0.018, H + 1.10, sx1 + 0.028, sy1 + 0.018, H + 1.125), BRASS, 1, 'wall-panel', owner='u_stair/south-feature')
    k.rect((sx0, sy0 - 0.018, H + 2.655, sx1 + 0.028, sy1 + 0.018, H + 2.68), BRASS, 1, 'wall-panel', owner='u_stair/south-feature')
    k.rect((sx1 + 0.010, sy0 + 0.04, H + 2.68, sx1 + 0.026, sy1 - 0.04, H + 2.705), 'cove_led_warm', 1, 'wall-panel', owner='u_stair/south-feature')

    # 7. Generously Expanded South-East Zen Meditation Sanctuary (199.5 sq ft, x=33.0..43.5', y=18.5..37.5' — 10'6" x 19'0"!)
    #    Zen Altar sits cleanly on NW pier (y=26.6..30.4') between ff_study_door (22.2..25.45') & luxury ff_stair_east_window (31.5..36.3')!
    m_own = 'u_study_meditation/zen-sanctuary'
    mp0, mpy0, mp1, mpy1 = box_m(35.6, 33.8, 40.8, 36.6)
    k.rect((mp0, mpy0, H + 0.009, mp1, mpy1, H + 0.14), TEAK, 1, 'furniture', 'u_study_meditation/platform', m_own)
    k.rect((mp0 + 0.06, mpy0 + 0.06, H + 0.14, mp1 - 0.06, mpy1 - 0.06, H + 0.22), CREAM, 1, 'furniture', 'u_study_meditation/futon', m_own)
    for cx_ft, cmat in ((36.9, SAGE), (39.5, PEACOCK)):
        cx_z, cy_z = local_m(cx_ft, 35.2)
        k.node(k.cyl, cmat, (cx_z, cy_z, H + 0.275), (0.24, 0.24, 0.105), floor=1, role='furniture', owner=m_own)
        k.node(k.cyl, CREAM, (cx_z, cy_z, H + 0.332), (0.14, 0.14, 0.014), floor=1, role='detail', owner=m_own)
    _register_furniture_box(k, mp0, mpy0, mp1, mpy1, 1, 'u_study_meditation', 'meditation-deck', 'u_study_meditation/platform')

    mcx, mcy = local_m(38.4, 27.4)
    k.node(k.cyl, 'va-rug-border', (mcx, mcy, H + 0.012), (1.04, 1.04, 0.008), floor=1, role='rug', owner='u_study_meditation')
    k.node(k.cyl, RUG, (mcx, mcy, H + 0.015), (0.95, 0.95, 0.008), floor=1, role='rug', owner='u_study_meditation')
    k.node(k.cyl, SAGE, (mcx, mcy, H + 0.065), (0.24, 0.24, 0.095), floor=1, role='decor', owner=m_own)
    # Low serene Burma-teak tea table in the expanded sunlit North bay (x=37.4..39.8', y=20.9..22.7')
    tt0, tty0, tt1, tty1 = box_m(37.4, 20.9, 39.8, 22.7)
    k.rect((tt0, tty0, H + 0.30, tt1, tty1, H + 0.345), TEAK, 1, 'furniture', 'u_study_meditation/tea-table', m_own)
    for lx in (tt0 + 0.08, tt1 - 0.08):
        for ly in (tty0 + 0.08, tty1 - 0.08):
            k.rect((lx - 0.022, ly - 0.022, H + 0.01, lx + 0.022, ly + 0.022, H + 0.30), DARK, 1, 'furniture', owner=m_own)
    k.node(k.cyl, CHALK, (0.5 * (tt0 + tt1), 0.5 * (tty0 + tty1), H + 0.395), (0.065, 0.065, 0.095), floor=1, role='detail', owner=m_own)
    _register_furniture_box(k, tt0, tty0, tt1, tty1, 1, 'u_study_meditation', 'tea-table', 'u_study_meditation/tea-table')

    al0, aly0, al1, aly1 = box_m(33.28, 26.6, 34.42, 30.4)
    acx, acy = 0.5 * (al0 + al1), 0.5 * (aly0 + aly1)
    k.rect((al0, aly0, H + 0.52, al1, aly1, H + 0.57), TEAK, 1, 'furniture', 'u_study_meditation/altar-top', m_own)
    k.rect((al0 + 0.04, aly0 + 0.04, H + 0.01, al1 - 0.04, aly1 - 0.04, H + 0.52), 't12-limestone', 1, 'furniture', owner=m_own)
    _lathe(k, (acx, acy + 0.04, H + 0.57), [(0, 0), (0.07, 0), (0.11, 0.05), (0.12, 0.11), (0.105, 0.11), (0.09, 0.04), (0, 0.02)], BRASS, 1, 'detail', 20, m_own)
    _lathe(k, (acx - 0.30, acy + 0.04, H + 0.57), [(0, 0), (0.05, 0), (0.02, 0.06), (0.018, 0.16), (0.055, 0.20), (0, 0.21)], BRASS, 1, 'detail', 16, m_own)
    k.node(k.sphere, 'cove_led_warm', (acx - 0.30, acy + 0.04, H + 0.80), (0.032, 0.032, 0.042), floor=1, role='cove', owner=m_own)
    k.light((acx - 0.10, acy - 0.25, H + 1.25), 11.0, '#ffe3ab', 'lamp')
    _bouquet(k, assets['bouquet'], (acx + 0.32, acy + 0.04, H + 0.57), m_own, size=0.68, floor=1)
    wx_m, wy_m = local_m(33.32, 28.5)
    mandala_ring = trimesh.creation.torus(major_radius=0.34, minor_radius=0.014, major_sections=36, minor_sections=12)
    k.node(k.asset(mandala_ring, smooth=True), 'va-jaali-brass', (wx_m, wy_m - 0.025, H + 1.56), (1.0, 1.0, 1.0), (pi / 2, 0.0, 0.0), floor=1, role='decor', owner=m_own)
    mandala_inner = trimesh.creation.torus(major_radius=0.19, minor_radius=0.010, major_sections=28, minor_sections=10)
    k.node(k.asset(mandala_inner, smooth=True), 'va-jaali-brass', (wx_m, wy_m - 0.025, H + 1.56), (1.0, 1.0, 1.0), (pi / 2, 0.0, 0.0), floor=1, role='decor', owner=m_own)
    k.node(k.cyl, 'cove_led_warm', (wx_m, wy_m - 0.010, H + 1.56), (0.16, 0.16, 0.014), (pi / 2, 0.0, 0.0), floor=1, role='cove', owner=m_own)
    _register_furniture_box(k, al0, aly0, al1, aly1, 1, 'u_study_meditation', 'zen-altar', 'u_study_meditation/altar')


def _build_coastal_sofa(k: SceneKit, center_ft: tuple[float, float], yaw: float, length: float, depth: float,
                        floor: int, room_id: str, ident: str, z0: float) -> None:
    """Signature Villa Azure Coastal 3-seater lounge sofa: sculpted walnut plinth base, sage-linen
    side arms & accent cushions, plush cream cushions (matching user reference screenshots 1–3!)."""
    cx, cy = local_m(*center_ft)
    F = _LocalFrame(k, (cx, cy), yaw, z=z0, floor=floor, owner=ident)
    # Walnut plinth base + short tapered legs
    F.box(0.0, 0.0, 0.13, (length, depth, 0.09), TEAK)
    for su in (-1, 1):
        for sv in (-1, 1):
            F.box(su * (length / 2.0 - 0.10), sv * (depth / 2.0 - 0.09), 0.05, (0.045, 0.045, 0.10), DARK)
    # 3 tailored cream seat cushions + 3 plush cream back cushions
    seat_w = (length - 0.34) / 3.0
    for si in (-1, 0, 1):
        F.rbox(si * seat_w, 0.04, 0.29, (seat_w - 0.025, depth - 0.14, 0.22), CREAM, r=0.042)
        F.rbox(si * seat_w, -depth / 2.0 + 0.15, 0.56, (seat_w - 0.025, 0.20, 0.38), CREAM, r=0.050, tilt=0.14)
    # Sage-linen tailored bolster arms (distinctive green side panels from reference screenshots!)
    for su in (-1, 1):
        F.rbox(su * (length / 2.0 - 0.085), 0.0, 0.44, (0.17, depth, 0.50), SAGE, r=0.036)
        F.rbox(su * (length / 2.0 - 0.26), -depth / 2.0 + 0.29, 0.52, (0.30, 0.12, 0.30), SAGE, r=0.042, tilt=0.22)
    poly = F.poly(-length / 2.0 - 0.03, length / 2.0 + 0.03, -depth / 2.0 - 0.03, depth / 2.0 + 0.03)
    k.obstacle(poly, floor, ident)
    k.furniture.append({'id': ident, 'floor': floor, 'kind': 'sofa', 'room_id': room_id, 'footprint': list(poly.exterior.coords)[:-1]})


def _build_ceiling_fan(k: SceneKit, center_ft: tuple[float, float], z_ceil: float, floor: int, owner: str) -> None:
    """Modern sculptural walnut & brushed-brass 4-blade ceiling fan (matching reference screenshots 2 & 3!)."""
    cx, cy = local_m(*center_ft)
    # Brass canopy + downrod + cylindrical motor hub
    k.node(k.cyl, BRASS, (cx, cy, z_ceil - 0.025), (0.09, 0.09, 0.05), floor=floor, role='fixture', owner=owner)
    k.node(k.cyl, BRASS, (cx, cy, z_ceil - 0.20), (0.018, 0.018, 0.34), floor=floor, role='fixture', owner=owner)
    k.node(k.cyl, DARK, (cx, cy, z_ceil - 0.38), (0.11, 0.11, 0.075), floor=floor, role='fixture', owner=owner)
    k.node(k.cyl, 'cove_led_warm', (cx, cy, z_ceil - 0.422), (0.075, 0.075, 0.014), floor=floor, role='cove', owner=owner)
    # 4 sculpted dark-walnut blades
    blade_len = 0.62
    for bi in range(4):
        ang = bi * pi / 2.0 + pi / 4.0
        bx = cx + cos(ang) * (blade_len * 0.5 + 0.08)
        by = cy + sin(ang) * (blade_len * 0.5 + 0.08)
        k.node(k.cube, DARK, (bx, by, z_ceil - 0.375), (blade_len, 0.125, 0.012), (0.0, 0.0, ang), floor=floor, role='fixture', owner=owner)


def _build_executive_workstation(k: SceneKit, z2: float, assets: dict) -> None:
    """Build a detailed Executive Office Desk & Dual-Monitor Computer Environment inside F2
    (x=26.2..32.4', y=15.0..17.6', swivel chair on south side facing NORTH out the panoramic terrace slider!)."""
    owner = 's_office_tv_hall/exec-studio'
    dk0, dky0, dk1, dky1 = box_m(26.2, 15.0, 32.4, 17.6)
    dcx, dcy = 0.5 * (dk0 + dk1), 0.5 * (dky0 + dky1)
    top_z = z2 + 0.765

    # 1. Sculptural Burma-teak & matte-charcoal executive desk (tapered architectural sled legs + modesty panel)
    k.rect((dk0, dky0, z2 + 0.72, dk1, dky1, top_z), TEAK, 2, 'furniture', 's_office_tv_hall/exec-desk', owner)
    k.rect((dk0 + 0.04, dky0 + 0.04, z2 + 0.67, dk1 - 0.04, dky1 - 0.04, z2 + 0.72), DARK, 2, 'furniture', owner=owner)
    # Left & right matte-charcoal steel sled legs + under-desk drawer pedestal on east end
    for ly in (dky0 + 0.08, dky1 - 0.08):
        k.rect((dk0 + 0.06, ly - 0.025, z2 + 0.01, dk1 - 0.06, ly + 0.025, z2 + 0.055), DARK, 2, 'furniture', owner=owner)
        k.rect((dk0 + 0.08, ly - 0.025, z2 + 0.055, dk0 + 0.13, ly + 0.025, z2 + 0.72), DARK, 2, 'furniture', owner=owner)
        k.rect((dk1 - 0.13, ly - 0.025, z2 + 0.055, dk1 - 0.08, ly + 0.025, z2 + 0.72), DARK, 2, 'furniture', owner=owner)
    # Side 3-drawer walnut pedestal under east side of desk
    k.rect((dk0 + 0.08, dky0 + 0.12, z2 + 0.055, dk1 - 0.08, dky0 + 0.54, z2 + 0.68), DARK, 2, 'furniture', owner=owner)
    for hz in (0.20, 0.39, 0.57):
        k.rect((dk0 + 0.06, dky0 + 0.24, z2 + hz, dk0 + 0.08, dky0 + 0.42, z2 + hz + 0.014), BRASS, 2, 'detail', owner=owner)
    # Modesty panel along North side of desk (dk1)
    k.rect((dk1 - 0.08, dky0 + 0.12, z2 + 0.26, dk1 - 0.05, dky1 - 0.12, z2 + 0.68), TEAK, 2, 'furniture', owner=owner)

    # 2. Dark Leather Desk Mat + Wireless Mechanical Keyboard + Ergonomic Mouse
    k.rect((dcx - 0.28, dcy - 0.46, top_z, dcx + 0.16, dcy + 0.46, top_z + 0.006), 'va-desk-mat', 2, 'detail', owner=owner)
    k.rect((dcx - 0.20, dcy - 0.19, top_z + 0.006, dcx - 0.06, dcy + 0.19, top_z + 0.024), IRON, 2, 'detail', owner=owner)
    k.rect((dcx - 0.19, dcy - 0.17, top_z + 0.024, dcx - 0.07, dcy + 0.17, top_z + 0.029), 'va-aluminum', 2, 'detail', owner=owner)
    k.node(k.cyl, IRON, (dcx - 0.13, dcy - 0.30, top_z + 0.018), (0.048, 0.032, 0.024), floor=2, role='detail', owner=owner)

    # 3. 34" Ultrawide Primary Desktop Monitor (centered on north half of desk, facing South toward chair!)
    mx = dcx + 0.18
    # Brushed-aluminum base + column + ultra-thin black bezel + glowing dark-UI display
    k.rect((mx - 0.09, dcy - 0.13, top_z, mx + 0.09, dcy + 0.13, top_z + 0.012), 'va-aluminum', 2, 'detail', owner=owner)
    k.rect((mx + 0.02, dcy - 0.028, top_z + 0.012, mx + 0.055, dcy + 0.028, top_z + 0.36), 'va-aluminum', 2, 'detail', owner=owner)
    k.rect((mx - 0.022, dcy - 0.42, top_z + 0.14, mx + 0.012, dcy + 0.42, top_z + 0.52), IRON, 2, 'detail', f'{owner}/ultrawide-bezel', owner)
    k.rect((mx - 0.026, dcy - 0.405, top_z + 0.155, mx - 0.020, dcy + 0.405, top_z + 0.505), 'va-monitor-screen', 2, 'detail', f'{owner}/ultrawide-screen', owner)
    # Crisp architectural UI viewport panes on the ultrawide screen
    k.rect((mx - 0.029, dcy - 0.36, top_z + 0.19, mx - 0.025, dcy + 0.05, top_z + 0.47), 'va-monitor-accent', 2, 'detail', owner=owner)
    k.rect((mx - 0.029, dcy + 0.09, top_z + 0.22, mx - 0.025, dcy + 0.37, top_z + 0.47), 't12-display', 2, 'detail', owner=owner)

    # 4. Secondary Vertical 27" Studio Monitor (angled ergonomically inward toward executive chair on West end of desk: +Y!)
    sm_x, sm_y = dcx + 0.08, dcy + 0.56
    k.node(k.cube, 'va-aluminum', (sm_x, sm_y, top_z + 0.008), (0.14, 0.14, 0.014), (0, 0, 0.34), 2, 'detail', owner=owner)
    k.node(k.cube, 'va-aluminum', (sm_x + 0.02, sm_y, top_z + 0.18), (0.028, 0.042, 0.34), (0, 0, 0.34), 2, 'detail', owner=owner)
    k.node(k.cube, IRON, (sm_x - 0.01, sm_y, top_z + 0.35), (0.026, 0.34, 0.52), (0, 0, 0.34), 2, 'detail', f'{owner}/vertical-bezel', owner)
    k.node(k.cube, 'va-monitor-screen', (sm_x - 0.024, sm_y - 0.005, top_z + 0.35), (0.008, 0.315, 0.49), (0, 0, 0.34), 2, 'detail', f'{owner}/vertical-screen', owner)

    # 5. Open Brushed-Aluminum Laptop on Angled Riser (East end of desk: -Y!)
    lp_x, lp_y = dcx + 0.02, dcy - 0.56
    k.node(k.cube, 'va-aluminum', (lp_x, lp_y, top_z + 0.035), (0.20, 0.28, 0.012), (0.0, 0.14, 0.25), 2, 'detail', owner=owner)
    k.node(k.cube, IRON, (lp_x - 0.01, lp_y, top_z + 0.046), (0.14, 0.24, 0.006), (0.0, 0.14, 0.25), 2, 'detail', owner=owner)
    k.node(k.cube, 'va-aluminum', (lp_x + 0.11, lp_y - 0.02, top_z + 0.155), (0.010, 0.28, 0.21), (0.0, -0.22, 0.25), 2, 'detail', owner=owner)
    k.node(k.cube, 'va-monitor-accent', (lp_x + 0.104, lp_y - 0.02, top_z + 0.155), (0.006, 0.26, 0.19), (0.0, -0.22, 0.25), 2, 'detail', owner=owner)

    # 6. Brushed-Brass Articulating Architect Desk Lamp + Ceramic Mug + Notebooks
    lmx, lmy = dcx + 0.22, dcy - 0.78
    k.node(k.cyl, BRASS, (lmx, lmy, top_z + 0.012), (0.075, 0.075, 0.022), floor=2, role='fixture', owner=owner)
    _beam_owned(k, (lmx, lmy, top_z + 0.02), (lmx + 0.05, lmy - 0.04, top_z + 0.32), 0.010, BRASS, 2, 'fixture', owner)
    _beam_owned(k, (lmx + 0.05, lmy - 0.04, top_z + 0.32), (lmx - 0.10, lmy + 0.08, top_z + 0.44), 0.009, BRASS, 2, 'fixture', owner)
    k.node(k.cyl, BRASS, (lmx - 0.12, lmy + 0.09, top_z + 0.41), (0.068, 0.068, 0.085), floor=2, role='fixture', owner=owner)
    k.node(k.sphere, 'cove_led_warm', (lmx - 0.12, lmy + 0.09, top_z + 0.37), (0.036, 0.036, 0.028), floor=2, role='cove', owner=owner)
    k.light((lmx - 0.10, lmy + 0.08, top_z + 0.34), 6.5, '#ffe8be', 'lamp')
    # Ceramic mug & hardcover notebook stack
    k.node(k.cyl, CHALK, (dcx - 0.16, dcy + 0.56, top_z + 0.045), (0.038, 0.038, 0.088), floor=2, role='detail', owner=owner)
    k.rect((dcx - 0.24, dcy + 0.66, top_z, dcx - 0.02, dcy + 0.84, top_z + 0.022), SAGE, 2, 'detail', owner=owner)
    k.rect((dcx - 0.22, dcy + 0.68, top_z + 0.022, dcx - 0.04, dcy + 0.82, top_z + 0.040), CREAM, 2, 'detail', owner=owner)

    # 7. Ergonomic Matte-Charcoal & Walnut Executive Swivel Chair (on south side of desk facing NORTH!)
    chx, chy = local_m(29.3, 18.7)
    # 5-star brushed aluminum caster base + pneumatic lift
    k.node(k.cyl, IRON, (chx, chy, z2 + 0.24), (0.028, 0.028, 0.40), floor=2, role='furniture', owner=owner)
    for ci in range(5):
        ang = ci * 2 * pi / 5.0
        _beam_owned(k, (chx, chy, z2 + 0.075), (chx + 0.28 * cos(ang), chy + 0.28 * sin(ang), z2 + 0.045), 0.016, 'va-aluminum', 2, 'furniture', owner)
        k.node(k.cyl, IRON, (chx + 0.28 * cos(ang), chy + 0.28 * sin(ang), z2 + 0.024), (0.024, 0.024, 0.040), floor=2, role='furniture', owner=owner)
    # Contoured seat cushion + walnut-backed ergonomic mesh backrest + armrests (facing +X = North!)
    k.rect((chx - 0.23, chy - 0.25, z2 + 0.44, chx + 0.24, chy + 0.25, z2 + 0.51), IRON, 2, 'furniture', owner=owner)
    k.rect((chx - 0.25, chy - 0.23, z2 + 0.51, chx - 0.19, chy + 0.23, z2 + 1.06), DARK, 2, 'furniture', owner=owner)
    k.rect((chx - 0.27, chy - 0.21, z2 + 0.54, chx - 0.25, chy + 0.21, z2 + 1.02), TEAK, 2, 'furniture', owner=owner)
    for sy_a in (-0.25, 0.25):
        k.rect((chx - 0.16, chy + sy_a - 0.025, z2 + 0.65, chx + 0.16, chy + sy_a + 0.025, z2 + 0.69), IRON, 2, 'furniture', owner=owner)
        k.rect((chx - 0.04, chy + sy_a - 0.018, z2 + 0.48, chx + 0.02, chy + sy_a + 0.018, z2 + 0.65), 'va-aluminum', 2, 'furniture', owner=owner)

    # 8. Full-Height Walnut & Brushed-Brass Backlit Executive Bookshelf along South-East Wall (x=24.2..33.8', y=20.08..20.76')
    bs0, bsy0, bs1, bsy1 = box_m(24.2, 20.08, 33.8, 20.76)
    k.rect((bs0, bsy0, z2 + 0.01, bs1, bsy1, z2 + 0.72), DARK, 2, 'furniture', 's_office_tv_hall/credenza', owner)
    k.rect((bs0 - 0.01, bsy0 - 0.01, z2 + 0.72, bs1 + 0.01, bsy1 + 0.01, z2 + 0.755), 't11-kitchen-quartzite', 2, 'furniture', owner=owner)
    for sz in (1.18, 1.62, 2.06, 2.48):
        k.rect((bs0 + 0.04, bsy0 + 0.04, z2 + sz, bs1 - 0.02, bsy1 - 0.04, z2 + sz + 0.032), TEAK, 2, 'furniture', owner=owner)
        k.rect((bs0 + 0.08, bsy0 + 0.08, z2 + sz - 0.010, bs0 + 0.12, bsy1 - 0.08, z2 + sz), 'cove_led_warm', 2, 'cove', owner=owner)
    # Vertical brass uprights + curated book groups & ceramic decor on shelves
    for bi in range(4):
        uy = bsy0 + 0.06 + bi * (bsy1 - bsy0 - 0.12) / 3.0
        k.rect((bs0 + 0.05, uy - 0.012, z2 + 0.755, bs1 - 0.03, uy + 0.012, z2 + 2.50), BRASS, 2, 'detail', owner=owner)
    for bi, (by_frac, bz, bw, bmat) in enumerate((
        (0.16, 1.21, 0.24, SAGE), (0.42, 1.21, 0.28, CREAM), (0.78, 1.21, 0.22, PEACOCK),
        (0.24, 1.65, 0.26, ROSE), (0.58, 1.65, 0.30, IRON), (0.82, 2.09, 0.24, SAGE),
    )):
        by_c = bsy0 + by_frac * (bsy1 - bsy0)
        k.rect((bs0 + 0.08, by_c - bw / 2.0, z2 + bz, bs1 - 0.06, by_c + bw / 2.0, z2 + bz + 0.24), bmat, 2, 'decor', owner=owner)
    _bouquet(k, assets['bouquet'], (0.5 * (bs0 + bs1) + 0.05, 0.5 * (bsy0 + bsy1), z2 + 0.755), owner, size=0.82, floor=2)

    _register_furniture_box(k, dk0, dky0, dk1, dky1, 2, 's_office_tv_hall', 'desk', 's_office_tv_hall/exec-desk')
    _register_furniture_box(k, bs0, bsy0, bs1, bsy1, 2, 's_office_tv_hall', 'bookshelf', 's_office_tv_hall/bookshelf')


def furnish_second_floor(k: SceneKit, scene: dict, b: dict, H: float, assets: dict) -> None:
    """Furnish Second Floor in the signature Villa Azure Coastal Pavilion aesthetic (Images 1–3):
      - Crisp 330.75 sq ft rectangular Executive Office & Coastal Family TV Lounge (x=11.5..36.0', y=7.5..21.0')
        with exposed warm-teak ceiling rafters, walnut & brass 4-blade ceiling fan, coastal-slate framed
        panoramic terrace sliders, 3x2 picture windows with sheer white linen drapes, sage-and-cream coastal
        sofa, bordered woven rug, 65" OLED TV feature wall, and full Executive Dual-Monitor Computer Studio!
      - Spacious 99.75 sq ft Upper Arrival Hall (x=11.5..22.0', y=21.0..30.5') with wide 8'6" wall-free open
        portal into the Lounge, 2-panel West Pergola Terrace slider, slim console + framed art & sage rug!
    """
    z2 = 2 * H
    z_ceil = z2 + H - 0.19

    # 1. Style F2 Coastal-Slate Sliding Glass Doors (recolor base frames to va-coastal-slate + slim matte-black stiles!)
    f2_sliders = {'sf_hall_west_slider', 'sf_lobby_west_slider', 'sf_hall_north_slider'}
    for n in scene['nodes']:
        if n.get('owner') in f2_sliders:
            if n.get('role') == 'joinery':
                n['material'] = 'va-coastal-slate'
            elif n.get('role') == 'door' and n.get('material') != 'glass':
                n['material'] = IRON
    # Add crisp proud coastal-slate outer trim frames on both sides of the 3 F2 glass sliders (exact Images 1–3!)
    for sid, axis, w_ft, s0_ft, s1_ft in (
        ('sf_hall_west_slider', 'x', 11.5, 8.75, 19.25),
        ('sf_lobby_west_slider', 'x', 11.5, 22.50, 29.00),
        ('sf_hall_north_slider', 'y', 7.5, 25.00, 33.50),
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

    # 2. Warm Sand Plaster Ceiling + 15 Exposed Burma-Teak Timber Rafters + Modern Walnut/Brass Ceiling Fan!
    lx0, ly0, lx1, ly1 = box_m(11.6, 7.6, 35.9, 20.9)
    k.rect((lx0, ly0, z_ceil, lx1, ly1, z_ceil + 0.03), 'va-coastal-ceiling', 2, 'ceiling', 's_office_tv_hall/coastal-ceiling', 's_office_tv_hall')
    n_rafters = 15
    for ri in range(n_rafters):
        ry = ly0 + 0.14 + ri * (ly1 - ly0 - 0.28) / (n_rafters - 1)
        k.rect((lx0, ry - 0.034, z_ceil - 0.125, lx1, ry + 0.034, z_ceil + 0.005), TEAK, 2, 'ceiling', f's_office_tv_hall/rafter-{ri}', 's_office_tv_hall')
    _build_ceiling_fan(k, (17.8, 14.2), z_ceil - 0.02, 2, 's_office_tv_hall/ceiling-fan')
    # Warm architectural downlights tucked cleanly between ceiling rafters
    add_recessed_downlights(
        k,
        [local_m(dx, dy) for dx in (14.5, 21.0, 27.5, 33.0) for dy in (10.5, 17.5)],
        z_ceil - 0.008, floor=2, power=14.0, owner='s_office_tv_hall',
    )
    # Matching warm sand plaster ceiling in Upper Arrival Hall (matching Image 1!)
    hx0, hy0, hx1, hy1 = box_m(11.6, 21.1, 21.9, 30.4)
    k.rect((hx0, hy0, z_ceil, hx1, hy1, z_ceil + 0.03), 'va-coastal-ceiling', 2, 'ceiling', 's_lobby_passage/coastal-ceiling', 's_lobby_passage')
    add_recessed_downlights(k, [local_m(14.5, 25.5), local_m(19.2, 25.5)], z_ceil - 0.008, floor=2, power=14.0, owner='s_lobby_passage')

    # 3. West Bay (x=11.5..22.5', y=7.5..21.0') — EXACT Image 1, 2 & 3 Coastal Family Lounge!
    #    Sheer white linen side drapes on slim matte-black rod framing the 7'6" 3x2 North Picture Window
    wn_x = local_m(17.0, 7.72)[0]
    wn_y0, wn_y1 = sorted((local_m(12.8, 7.72)[1], local_m(21.2, 7.72)[1]))
    k.rect((wn_x - 0.014, wn_y0 - 0.12, z2 + 2.54, wn_x + 0.014, wn_y1 + 0.12, z2 + 2.568), IRON, 2, 'curtain', owner='s_office_tv_hall/north-drape')
    for cy_a, cy_b in ((wn_y0 - 0.06, wn_y0 + 0.34), (wn_y1 - 0.34, wn_y1 + 0.06)):
        k.rect((wn_x - 0.024, cy_a, z2 + 0.42, wn_x + 0.024, cy_b, z2 + 2.54), 'va-sheer-drape', 2, 'curtain', owner='s_office_tv_hall/north-drape')

    #    Signature Sage-and-Cream 3-Seater Coastal Sofa centered under North Picture Window (clear of sheer drapes!)
    _build_coastal_sofa(k, (17.0, 9.50), pi / 2, 2.38, 0.90, 2, 's_office_tv_hall', 's_office_tv_hall/lounge-sofa', z0=z2 + 0.009)
    add_coffee_table(k, local_m(17.0, 13.2), radius=0.45, floor=2, owner='s_office_tv_hall/coffee-table', z_offset=z2 + 0.009)
    #    Large Woven Cream Rug with Sage Border anchoring coastal sofa & coffee table (Images 1–3!)
    rg0, rgy0, rg1, rgy1 = box_m(13.2, 10.8, 20.8, 16.2)
    k.rect((rg0, rgy0, z2 + 0.009, rg1, rgy1, z2 + 0.015), 'va-rug-border', 2, 'rug', 's_office_tv_hall/rug-b', 's_office_tv_hall')
    k.rect((rg0 + 0.10, rgy0 + 0.10, z2 + 0.011, rg1 - 0.10, rgy1 - 0.10, z2 + 0.017), RUG, 2, 'rug', 's_office_tv_hall/rug', 's_office_tv_hall')
    #    Slatted-teak accent armchair on right side of portal sightline (>= 18 cm clear of coastal sofa arm!)
    add_lounge_chair(k, local_m(22.1, 13.0), 0.35, floor=2, owner='s_office_tv_hall/accent-chair', z_offset=z2 + 0.009)
    #    White ceramic indoor ficus planter tucked cleanly beside the 8'6" Open Portal (compact so zero frond clips!)
    px_f, py_f = local_m(12.85, 19.70)
    k.node(k.cyl, CHALK, (px_f, py_f, z2 + 0.19), (0.145, 0.145, 0.36), floor=2, role='decor', owner='s_office_tv_hall/portal-planter')
    scene.setdefault('vegetation', []).append(dict(
        id='va_f2_portal_ficus', species='areca', floor=2, scale=0.34, seed=2199,
        position=[round(px_f, 4), round(py_f, 4), round(z2 + 0.34, 4)],
    ))

    # 4. East Bay (x=23.0..36.0', y=7.5..21.0') — 65" OLED TV Media Wall + Executive Computer Studio!
    _add_tv_wall_assembly(k, 'east', 35.9, 8.2, 14.2, 2, H, 's_office_tv_hall', 's_office_tv_hall/tv-65in', 1.48, 0.84)
    _build_executive_workstation(k, z2, assets)

    # 5. Upper Arrival Hall (x=11.5..22.0', y=21.0..30.5') — Slim Console, Framed Art & Sage Accent Rug (Images 1 & 3!)
    c0, cy0, c1, cy1 = box_m(13.5, 29.35, 17.5, 30.25)
    k.rect((c0, cy0, z2 + 0.78, c1, cy1, z2 + 0.82), DARK, 2, 'furniture', 's_lobby_passage/console-top', 's_lobby_passage')
    for lx in (c0 + 0.06, c1 - 0.06):
        for ly in (cy0 + 0.08, cy1 - 0.08):
            k.rect((lx - 0.016, ly - 0.016, z2 + 0.01, lx + 0.016, ly + 0.016, z2 + 0.78), IRON, 2, 'furniture', owner='s_lobby_passage')
    _register_furniture_box(k, c0, cy0, c1, cy1, 2, 's_lobby_passage', 'console', 's_lobby_passage/console')
    # Proud walnut-framed botanical artwork centered over Upper Hall console (ZERO floating sprig on bare plaster!)
    _add_framed_botanical(k, assets['relief'], 15.50, 30.28, z2 + 1.66, 'south', 0.88, 1.08, ROSE, 2, 's_lobby_passage/art')
    # Soft sage woven accent rug in Upper Hall (foreground of Image 1, background of Image 3!)
    hr0, hry0, hr1, hry1 = box_m(13.2, 23.8, 17.8, 27.6)
    k.rect((hr0, hry0, z2 + 0.009, hr1, hry1, z2 + 0.016), 'va-rug-border', 2, 'rug', 's_lobby_passage/rug', 's_lobby_passage')


def apply_villa_aurelia_finishes(scene: dict, H: float) -> None:
    """Apply Tirumala 12's bespoke bedroom styling + interactive Finishes menu to Villa Aurelia:
      - Car porch & outside slopes: Warm Limestone (default) / Raj Mahal / Kota / Jaisalmer Gold / Red Hex
      - Verandah steps & 3-floor stairs: Jaisalmer Gold (default) / Original Stone
      - Drawing & Living floors: Pearl 1,200 mm (default) / Ivory 1,600 mm / Original
      - Other dry room floors: Ivory 1,600 mm (default) / Pearl 1,200 mm / Original
      - Kitchen platform & dining island: Cream quartzite (default) / Original
      - Kitchen & island cabinets: Sage green (default) / Deep olive
      - Bedroom & dressing wardrobes: Sage arched cane (default) / Original cane
    """
    kit = SceneKit(Random(2026))
    nodes_by_id = {n['id']: n for n in scene['nodes']}

    # 1. Dress all 3 luxury beds (Ground Master & Guest: head east -> rot=0.0; F1 Master Suite: head north -> rot=pi/2!)
    for room, rot, trim, extra in (
        ('master_bedroom', 0.0, PRIV_ROSE, {}),
        ('u_master_bedroom', pi / 2.0, LAKE, {}),
        ('u_medium_bedroom', 0.0, PRIV_SAGE, dict(rug_size=(2.18, 2.04), rug_v=1.20, compact_nightstands=True)),
    ):
        if room + '/headboard' in nodes_by_id:
            _t12_dress_bed(kit, nodes_by_id, room, rot, trim, **extra)

    # Flush dressed bed details into scene before Finish registration
    scene['assets'].update(kit.assets)
    scene['nodes'].extend(kit.nodes)
    scene['lights'].extend(kit.lights)

    # 2. Register interactive Finishes (exact Tirumala 12 contract!)
    fkit = SceneKit(Random(1212))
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

    # A. Large-Format Interior Tile Finishes (1,200 mm Pearl in Living+Drawing, 1,600 mm Ivory elsewhere)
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
        'dining_hall', 'kitchen', 'store', 'master_bedroom',
        'u_master_bedroom', 'u_dressing', 'u_medium_bedroom', 'u_study_meditation',
        'u_family_gallery', 'u_east_bridge',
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

    # B. Kitchen Platform, Dining Island & Cabinet Fronts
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

    # C. Sage Arched Cane Wardrobes (Ground Master & F1 Full-Wall Walk-in Dressing — ZERO cupboards in F1 Guest Suite!)
    wardrobe_specs = [
        # (room, cx_ft, cy_ft, yaw, width_m, door_count, level)
        # local +v points outward from wardrobe doors: +pi/2 -> South (-X), 0.0 -> West (+Y), pi -> East (-Y)
        ('master_bedroom', 11.325, 25.57, pi / 2, 5.60 * FT_M, 4, 0),
        ('u_dressing', 16.90, 18.25, 0.0, 7.20 * FT_M, 5, 1),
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
            n['id'] = f"va_{value}_{n['owner']}_{i}"
        w_choices[value] = (title, colour, wnodes)
    _register(scene, 'wardrobes', 'Wardrobes', 'sage', w_choices)

    # D. Car Porch & Both Outside Slopes (Warm Limestone `flagstone` DEFAULT + 4 selectable options!)
    #    Leaves the Raj Niwas Verandah 100% untouched!
    slab_list = _take(scene, lambda n: n['id'] == 'car_porch/paving')
    slab = slab_list[0]
    ramps = _take(scene, lambda n: n['id'] in ('north-vehicle-ramp', 'east-vehicle-ramp'))
    # Generate original Red Hexagons variant in an isolated scratch kit so default stays clean Warm Limestone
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

    # E. Verandah Rounded Golden Steps & 3-Floor Jaisalmer Gold Stairs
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
