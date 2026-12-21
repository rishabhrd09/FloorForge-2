"""Villa Tirumala Part 2: Exterior Terraces, Parapets, Pergolas & Peacock Blue Windows."""
from __future__ import annotations

import numpy as np
from shapely.geometry import LineString, Polygon

from .part2_themes import (
    MAT_WIN_FRAME,
    add_part2_terrace_pots,
    build_central_east_arrival_and_colony,
)
from .scene_kit import Kit as SceneKit
from .tirumala_7 import box_m, local_m
from .tirumala_9 import _add_bp2_louvered_pergola
from .tirumala_12_shared import TEAK
from .villa_aurelia_exterior import upgrade_all_windows
from .villa_tirumala_heritage import (
    MAT_BRASS_ANTIQUE,
    MAT_SANDSTONE,
    _add_heritage_wall_lantern,
)
from .villa_tirumala_part2_plan import CAR_CENTER_VT2_FT


def _add_coastal_teak_pergola(
    k: SceneKit,
    x0: float,
    y0: float,
    x1: float,
    y1: float,
    z_floor: float,
    height: float,
    floor: int,
    owner: str,
) -> None:
    """Crisp luxury whitewashed + warm Burma-teak + antique-brass pergola for F1 Central East Terrace."""
    z_top = z_floor + height
    beam_h = 0.17
    col_hw = 0.085
    # 4 slender whitewashed square columns with honed sandstone shoes/caps & thin antique-brass collars
    for ci, (px, py) in enumerate(((x0, y0), (x1, y0), (x0, y1), (x1, y1))):
        k.rect((px - 0.115, py - 0.115, z_floor, px + 0.115, py + 0.115, z_floor + 0.095),
               't12-coping', floor, 'pergola', f'{owner}-plinth-{ci}', owner)
        k.rect((px - 0.092, py - 0.092, z_floor + 0.095, px + 0.092, py + 0.092, z_floor + 0.115),
               MAT_BRASS_ANTIQUE, floor, 'detail', f'{owner}-collar-b-{ci}', owner)
        k.rect((px - col_hw, py - col_hw, z_floor + 0.115, px + col_hw, py + col_hw, z_top - beam_h - 0.055),
               't12-whitewash', floor, 'pergola', f'{owner}-col-{ci}', owner)
        k.rect((px - 0.092, py - 0.092, z_top - beam_h - 0.055, px + 0.092, py + 0.092, z_top - beam_h - 0.035),
               MAT_BRASS_ANTIQUE, floor, 'detail', f'{owner}-collar-t-{ci}', owner)
        k.rect((px - 0.110, py - 0.110, z_top - beam_h - 0.035, px + 0.110, py + 0.110, z_top - beam_h),
               't12-coping', floor, 'pergola', f'{owner}-cap-{ci}', owner)
    # Crisp whitewashed perimeter crown beam wrapped in subtle warm Burma-teak inner fascia
    b_t = 0.090
    k.rect((x0 - 0.12, y0 - 0.12, z_top - beam_h, x1 + 0.12, y0 + b_t, z_top), 't12-whitewash', floor, 'pergola', f'{owner}-beam-s', owner)
    k.rect((x0 - 0.12, y1 - b_t, z_top - beam_h, x1 + 0.12, y1 + 0.12, z_top), 't12-whitewash', floor, 'pergola', f'{owner}-beam-n', owner)
    k.rect((x0 - 0.12, y0 - 0.02, z_top - beam_h, x0 + b_t, y1 + 0.02, z_top), 't12-whitewash', floor, 'pergola', f'{owner}-beam-e', owner)
    k.rect((x1 - b_t, y0 - 0.02, z_top - beam_h, x1 + 0.12, y1 + 0.02, z_top), 't12-whitewash', floor, 'pergola', f'{owner}-beam-w', owner)
    # Subtle warm sandstone top lip
    k.rect((x0 - 0.14, y0 - 0.14, z_top, x1 + 0.14, y0 + b_t + 0.02, z_top + 0.04), MAT_SANDSTONE, floor, 'coping', f'{owner}-lip-s', owner)
    k.rect((x0 - 0.14, y1 - b_t - 0.02, z_top, x1 + 0.14, y1 + 0.14, z_top + 0.04), MAT_SANDSTONE, floor, 'coping', f'{owner}-lip-n', owner)
    k.rect((x0 - 0.14, y0 - 0.02, z_top, x0 + b_t + 0.02, y1 + 0.02, z_top + 0.04), MAT_SANDSTONE, floor, 'coping', f'{owner}-lip-e', owner)
    k.rect((x1 - b_t - 0.02, y0 - 0.02, z_top, x1 + 0.14, y1 + 0.02, z_top + 0.04), MAT_SANDSTONE, floor, 'coping', f'{owner}-lip-w', owner)
    # Warm Burma-teak overhead louver slats spanning E-W
    n_slats = max(14, int(round((x1 - x0) / 0.15)))
    for si in range(n_slats):
        fx = x0 + 0.08 + si * (x1 - x0 - 0.16) / max(1, n_slats - 1)
        k.rect((fx - 0.024, y0 + 0.06, z_top - beam_h + 0.02, fx + 0.024, y1 - 0.06, z_top - 0.03),
               TEAK, floor, 'pergola', owner=owner)
    # 2 warm antique-brass hanging pendant lanterns along pergola ridge
    mid_x = 0.5 * (x0 + x1)
    for li, ly in enumerate((y0 + (y1 - y0) * 0.30, y0 + (y1 - y0) * 0.70)):
        k.node(k.cyl, MAT_BRASS_ANTIQUE, (mid_x, ly, z_top - 0.06), (0.045, 0.045, 0.02), floor=floor, role='fixture', owner=owner)
        k.node(k.cyl, MAT_BRASS_ANTIQUE, (mid_x, ly, z_top - 0.32), (0.008, 0.008, 0.50), floor=floor, role='fixture', owner=owner)
        k.node(k.cyl, MAT_BRASS_ANTIQUE, (mid_x, ly, z_top - 0.56), (0.095, 0.095, 0.025), floor=floor, role='fixture', owner=owner)
        k.node(k.cyl, 'cove_led_warm', (mid_x, ly, z_top - 0.65), (0.072, 0.072, 0.16), floor=floor, role='cove', owner=owner)
        k.node(k.cyl, MAT_BRASS_ANTIQUE, (mid_x, ly, z_top - 0.74), (0.095, 0.095, 0.022), floor=floor, role='fixture', owner=owner)
        k.light((mid_x, ly, z_top - 0.68), 11.0, '#ffe7c2', 'pendant')


def _add_north_teak_louver_panel(
    k: SceneKit,
    x0_ft: float,
    x1_ft: float,
    z0: float,
    z1: float,
    floor: int,
    owner: str,
) -> None:
    """Recessed vertical fluted Burma-teak louver screen inside a honed Jodhpur sandstone frame on y=0'."""
    nx_m = local_m(0.5 * (x0_ft + x1_ft), 0.0)[0] + 0.060  # outer face of North wall (y=0')
    ya, yb = sorted((local_m(x0_ft, 0.0)[1], local_m(x1_ft, 0.0)[1]))
    # Sandstone outer shadow frame
    t_f = 0.055
    k.rect((nx_m, ya - t_f, z0, nx_m + 0.095, yb + t_f, z0 + t_f), MAT_SANDSTONE, floor, 'detail', f'{owner}-sill', owner)
    k.rect((nx_m, ya - t_f, z1 - t_f, nx_m + 0.115, yb + t_f, z1), MAT_SANDSTONE, floor, 'detail', f'{owner}-hood', owner)
    k.rect((nx_m, ya - t_f, z0, nx_m + 0.090, ya, z1), MAT_SANDSTONE, floor, 'detail', f'{owner}-jamb-e', owner)
    k.rect((nx_m, yb, z0, nx_m + 0.090, yb + t_f, z1), MAT_SANDSTONE, floor, 'detail', f'{owner}-jamb-w', owner)
    # Recessed dark-bronze shadow backer + vertical fluted Burma-teak ribs
    k.rect((nx_m, ya, z0 + t_f, nx_m + 0.020, yb, z1 - t_f), 't12-whitewash', floor, 'detail', owner=owner)
    n_fins = max(7, int(round((yb - ya) / 0.11)))
    for fi in range(n_fins):
        fy = ya + 0.045 + fi * (yb - ya - 0.090) / max(1, n_fins - 1)
        k.rect((nx_m + 0.020, fy - 0.018, z0 + t_f, nx_m + 0.072, fy + 0.018, z1 - t_f),
               TEAK, floor, 'detail', owner=owner)
    # Concealed warm grazing LED wash under the sandstone hood
    k.rect((nx_m + 0.055, ya + 0.04, z1 - t_f - 0.022, nx_m + 0.088, yb - 0.04, z1 - t_f),
           'cove_led_warm', floor, 'cove', f'{owner}-led', owner)


def _add_luxury_north_east_articulation(k: SceneKit, H: float) -> None:
    """Elevate North Road (y=0') & East Arrival (x=45'/47') facades into a calm, gallery-grade luxury composition."""
    # 1. Vertical fluted Burma-teak louver accent bays on the solid central North piers (Ground & F1)
    _add_north_teak_louver_panel(k, 19.80, 23.00, 0.42, 2.58, 0, 'north-facade/louver-g')
    _add_north_teak_louver_panel(k, 19.80, 22.60, H + 0.42, H + 2.58, 1, 'north-facade/louver-f1')

    # 2. Subtle honed sandstone vertical reveals & warm antique-brass wall lanterns on North solid piers
    n_wall_x = local_m(20.0, 0.0)[0] + 0.062
    for lx_ft, z_lan, owner_tag in (
        (5.20, 1.88, 'north-facade/lantern-nw-g'),
        (41.80, 1.88, 'north-facade/lantern-ne-g'),
        (5.20, H + 1.88, 'north-facade/lantern-nw-f1'),
    ):
        _, ly = local_m(lx_ft, 0.0)
        # Subtle recessed vertical sandstone reveal strip behind lantern for architectural discipline
        k.rect((n_wall_x - 0.002, ly - 0.14, z_lan - 0.90, n_wall_x + 0.026, ly + 0.14, z_lan + 0.72),
               't12-coping', 0 if z_lan < H else 1, 'detail', owner=owner_tag)
        _add_heritage_wall_lantern(k, n_wall_x + 0.024, ly, z_lan, 1.0, 0.0, owner_tag, power=6.5)

    # 3. East Arrival Facade: honed sandstone vertical pilaster frames flanking ICU & Kitchen East bays
    for wall_x_ft, y_pts, z_lo, z_hi, f_idx, tag in (
        (45.0, (1.85, 11.55), 0.42, 2.66, 0, 'east-facade/icu-pilaster'),
        (47.0, (25.75, 34.45), 0.85, 2.50, 0, 'east-facade/kitchen-pilaster'),
    ):
        ey = local_m(wall_x_ft, y_pts[0])[1] - 0.060
        for pi, py_ft in enumerate(y_pts):
            ex = local_m(wall_x_ft, py_ft)[0]
            k.rect((ex - 0.085, ey - 0.068, z_lo, ex + 0.085, ey + 0.004, z_hi),
                   MAT_SANDSTONE, f_idx, 'detail', f'{tag}-{pi}', 'east-facade')
    # Warm antique-brass arrival lanterns flanking East Kitchen bays (aligned symmetrically with NE Court lanterns!)
    for ly_ft in (25.40, 34.80):
        ex, ey = local_m(47.0, ly_ft)
        _add_heritage_wall_lantern(k, ex, ey - 0.060, 1.88, 0.0, -1.0, 'east-facade/kitchen-lanterns', power=6.5)


def build_terraces_and_parapets_vt_p2(k: SceneKit, b: dict, H: float) -> None:
    """Build F1/F2 terrace pavers, crisp bright-white dwarf parapets + glass guards,
    Central East F1 luxury whitewashed & Burma-teak pergola (2 chairs, NO swing),
    F2 West shaded coastal pergola, and restrained small colorful ceramic pots."""
    for sid, z_b, pname in (
        ('u_large_terrace', H, 'u-terrace-pavers'),
        ('s_open_terrace', 2 * H, 's-terrace-pavers'),
        ('s_sunset_balcony', 2 * H, 's-sunset-pavers'),
    ):
        sp = next(s for s in b['spaces'] if s['id'] == sid)
        poly = Polygon(np.array(sp['polygon']) / 1000.0)
        k.poly_mesh(poly, z_b + 0.010, z_b + 0.028, 'bp2-veranda-stone', sp['floor'], 'floor', pname, sid)

    # F1 parapets keeping 5'0" NE Water Tank Court (x=45..50', y=0..13.5') 100% open-to-sky!
    for f_idx, z_b, edges_ft in (
        (1, H, [
            ((33.0, 0.0), (45.0, 0.0), 3),
            ((45.0, 0.0), (45.0, 13.5), 3),
            ((45.0, 13.5), (47.0, 13.5), 3),
            ((47.0, 13.5), (47.0, 40.0), 3),
            ((43.5, 40.0), (47.0, 40.0), 2),
        ]),
        (2, 2 * H, [
            ((2.0, 2.0), (44.0, 2.0), 3),
            ((44.0, 2.0), (44.0, 40.0), 3),
            ((29.5, 40.0), (44.0, 40.0), 2),
            ((2.0, 2.0), (2.0, 8.0), 2),
        ]),
    ):
        for ei, (pa, pb, cap) in enumerate(edges_ft):
            line = LineString([local_m(*pa), local_m(*pb)])
            k.poly_mesh(line.buffer(0.072, cap_style=cap, join_style=2), z_b, z_b + 0.42,
                        't12-whitewash', f_idx, 'parapet', f'vtp2-parapet-f{f_idx}-{ei}', f'terrace-{f_idx}')
            k.poly_mesh(line.buffer(0.088, cap_style=cap, join_style=2), z_b + 0.42, z_b + 0.456,
                        't12-coping', f_idx, 'coping', f'vtp2-coping-f{f_idx}-{ei}', f'terrace-{f_idx}')
            k.poly_mesh(line.buffer(0.010, cap_style=2, join_style=2), z_b + 0.456, z_b + 1.06,
                        't9-clear-glass', f_idx, 'railing', f'vtp2-glass-f{f_idx}-{ei}', f'terrace-{f_idx}')
            k.poly_mesh(line.buffer(0.028, cap_style=2, join_style=2), z_b + 1.06, z_b + 1.105,
                        TEAK, f_idx, 'railing', f'vtp2-rail-f{f_idx}-{ei}', f'terrace-{f_idx}')

    # F2 West Shaded Coastal Pergola solid whitewashed parapet walls
    for ei, (pa, pb, cap) in enumerate((
        ((2.0, 8.0), (2.0, 40.0), 3),
        ((2.0, 40.0), (17.0, 40.0), 2),
    )):
        line = LineString([local_m(*pa), local_m(*pb)])
        k.poly_mesh(line.buffer(0.076, cap_style=cap, join_style=2), 2 * H, 2 * H + 1.02,
                    't12-whitewash', 2, 'parapet', f'vtp2-coastal-parapet-f2-{ei}', 's_sunset_balcony')
        k.poly_mesh(line.buffer(0.092, cap_style=cap, join_style=2), 2 * H + 1.02, 2 * H + 1.065,
                    't12-coping', 2, 'coping', f'vtp2-coastal-coping-f2-{ei}', 's_sunset_balcony')

    # Clean honed-sandstone string-course slab fascias with subtle Peacock-accent inlay lip
    for f_idx, z_slab, outline_segs in (
        (1, H - 0.16, [((0.0, 0.0), (45.0, 0.0)), ((0.0, 0.0), (0.0, 40.0))]),
        (2, 2 * H - 0.16, [((2.0, 2.0), (44.0, 2.0)), ((44.0, 2.0), (44.0, 40.0)), ((2.0, 2.0), (2.0, 40.0))]),
    ):
        for si, (pa, pb) in enumerate(outline_segs):
            line = LineString([local_m(*pa), local_m(*pb)])
            k.poly_mesh(line.buffer(0.052, cap_style=2), z_slab, z_slab + 0.16,
                        't12-coping', f_idx, 'fascia', f'vtp2-fascia-f{f_idx}-{si}', f'fascia-{f_idx}')
            k.poly_mesh(line.buffer(0.068, cap_style=2), z_slab + 0.135, z_slab + 0.165,
                        MAT_SANDSTONE, f_idx, 'coping', f'vtp2-sandstone-ledge-f{f_idx}-{si}', f'fascia-{f_idx}')
            k.poly_mesh(line.buffer(0.056, cap_style=2), z_slab + 0.115, z_slab + 0.134,
                        MAT_WIN_FRAME, f_idx, 'trim', f'vtp2-accent-f{f_idx}-{si}', f'fascia-{f_idx}')

    # Central East Elevated Luxury Whitewashed + Warm Burma-Teak Pergola over F1 Central Terrace
    px0, py0, px1, py1 = box_m(33.4, 13.8, 46.4, 20.6)
    _add_coastal_teak_pergola(k, px0, py0, px1, py1, H + 0.028, 2.72, 1, 'u_large_terrace/pergola')

    # F2 West Shaded Coastal Pergola over Sunset Balcony (x=2.2..10.4', y=8.5..39.0')
    sx0, sy0, sx1, sy1 = box_m(2.2, 8.5, 10.4, 39.0)
    _add_bp2_louvered_pergola(k, sx0, sy0, sx1, sy1, 2 * H + 0.028, 2.72, 2, 's_sunset_balcony/pergola', louver_axis='y')

    # Small colorful glazed ceramic terrace pots (NO outer hanging flower boxes, NO oversized palms!)
    add_part2_terrace_pots(k, 1, H + 0.028, [
        ('u_large_terrace/pot-ne', 43.8, 1.4, 'vt-pot-cobalt', 'rose_bush', 0.34, '#d95370'),
        ('u_large_terrace/pot-e1', 45.6, 14.5, 'vt-pot-ochre', 'croton', 0.32, None),
        ('u_large_terrace/pot-e2', 45.6, 19.6, 't12_garden_celadon', 'rose_bush', 0.32, '#f0a642'),
        ('u_large_terrace/pot-se', 45.6, 38.2, 't12_garden_clay', 'rose_bush', 0.34, '#d95370'),
    ])
    add_part2_terrace_pots(k, 2, 2 * H + 0.028, [
        ('s_open_terrace/pot-ne', 42.4, 3.6, 'vt-pot-cobalt', 'rose_bush', 0.34, '#d95370'),
        ('s_open_terrace/pot-e', 42.4, 21.0, 't12_garden_celadon', 'croton', 0.32, None),
        ('s_open_terrace/pot-se', 42.4, 38.2, 'vt-pot-ochre', 'rose_bush', 0.32, '#f0a642'),
        ('s_sunset_balcony/pot-nw', 3.4, 10.2, 't12_garden_clay', 'rose_bush', 0.32, '#d95370'),
    ])


def build_villa_tirumala_part2_exterior(k: SceneKit, scene: dict, b: dict, H: float) -> None:
    """Build complete exterior architecture for Villa Tirumala Part 2."""
    upgrade_all_windows(k, scene, b, H)
    build_terraces_and_parapets_vt_p2(k, b, H)
    _add_luxury_north_east_articulation(k, H)
    build_central_east_arrival_and_colony(
        k,
        scene,
        b,
        H,
        car_center_ft=CAR_CENTER_VT2_FT,
        nameplate_text='VT2',
        band_y=(13.5, 25.0),
        verandah_x=(22.5, 34.25),
        main_door_y=(17.20, 21.70),
        wheelchair_minimal_verandah=True,
    )
    # Keep the SW colony mango crown from poking through the flush SW bedroom corner (G + F1 guest suite)
    if isinstance(scene.get('context'), dict):
        scene['context']['treeClearZones'] = [[-5.0, 12.0, 1.5, 19.5]]
