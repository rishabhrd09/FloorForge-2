"""Villa Tirumala Part 3: Exterior Architecture, Dual-Level Raj Niwas Verandahs, Lift Overrun & Terraces.

Preserves Villa Tirumala (Part 1)'s signature North Colonnaded Raj Niwas Verandah (Makrana marble +
16-tile lotus pietra-dura inlay + twin velvet lawns + jhoola), NE Warm Limestone Car Porch & slopes,
4' North red-hex alley, 3' East gully, Heritage-Modern sandstone jaali walls & Tirumala Colony context,
while adding:
  - Matching First-Floor Raj Niwas Makrana marble + 16-tile lotus inlay Verandah & Botanical Open Terrace
    directly outside the 331.5 sq ft First-Floor Home ICU Hall (entered via twin tall 3-panel glass sliders).
  - Clean architectural whitewashed Lift Overrun Penthouse above the South-SW RCC Lift Core (x=16..22', y=33..40').
  - Live-switchable Peacock Blue / Monsoon Blue / Lake Teal / Warm Teak / Original exterior glass doors & windows.
"""
from __future__ import annotations

import json
import math

import numpy as np
import trimesh
from shapely.affinity import scale as shp_scale
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union

from .bp2_verandah_style import (
    _beam_owned,
    _lathe,
    add_bp2_main_double_door,
    add_coffee_table,
    add_jhoola,
    add_lounge_chair,
    add_recessed_downlights,
    add_slatted_soffit,
    add_veranda_bench,
    add_wall_sconce,
)
from .custom_plan import geometry
from .part2_themes import MAT_WIN_FRAME, add_part2_terrace_pots
from .porch_frontage_craft import add_vertical_teak_louver_panel
from .scene_kit import Kit as SceneKit, extrude
from .tirumala_7 import (
    PLINTH_M,
    PORCH_Z,
    _build_sloped_ramp_mesh,
    box_m,
    box_mm,
    local_m,
)
from .tirumala_9 import _add_bp2_column, _add_bp2_louvered_pergola
from .tirumala_12_paving import FLAGSTONE, _lotus_tile
from .tirumala_12_shared import BRASS, CANE, CHALK, CREAM, PEACOCK, ROSE, RUG, SAGE, TEAK
from .tirumala_12_verandah import BLUE, IRON, _lantern
from .villa_aurelia_exterior import _add_honda_city_facing_north, upgrade_all_windows
from .villa_tirumala_heritage import (
    MAT_BRASS_ANTIQUE,
    MAT_RAMP_KERB,
    MAT_SANDSTONE,
    MAT_STEP_LIMESTONE,
    MAT_STEP_RISER,
    _add_heritage_boundary_bay,
    _add_heritage_pier,
    _add_heritage_wall_lantern,
    _add_sloped_kerb,
    _build_heritage_gate_leaf,
)
from .villa_tirumala_part2_exterior import _add_coastal_teak_pergola
from .villa_tirumala_part3_plan import (
    CAR_CENTER_VT3_FT,
    EAST_GULLY_STEP_NOTCH_VT3_FT,
    LIFT_SHAFT_FT,
    PORCH_CUT_VT3_FT,
    porch_recess_vt3_mm,
)

FT_M = 0.3048


def _add_lotus_carpet(
    k: SceneKit,
    scene: dict,
    x0_ft: float,
    y0_ft: float,
    x1_ft: float,
    y1_ft: float,
    z_top: float,
    floor: int,
    owner: str,
) -> None:
    """Place the authentic 16-tile Raj Niwas lotus pietra-dura marble inlay carpet."""
    vx0, vy0, vx1, vy1 = box_m(x0_ft, y0_ft, x1_ft, y1_ft)
    deck_mid_x = 0.5 * (vx0 + vx1)
    deck_mid_y = 0.5 * (vy0 + vy1)
    pitch = 0.72
    centres = [
        (deck_mid_x + (col - 0.15) * pitch, deck_mid_y + (row - 2.0) * pitch)
        for col in (-1, 0, 1)
        for row in (range(5) if col < 1 else (1, 2, 3))
    ]
    for layer, (colour, shape) in _lotus_tile().items():
        key = 't12-lotus-' + layer
        scene['materials'][key] = dict(color=colour, roughness=0.40)
        stone = shp_scale(shape, xfact=pitch / 512.0, yfact=pitch / 512.0, origin=(0, 0))
        asset = k.asset(extrude(stone, 0, 0.0014), f'{key}-f{floor}')
        for lx, ly in centres:
            k.node(asset, key, (lx, ly, z_top), floor=floor, role='detail', owner=owner)


def _add_vt3_nameplate(k: SceneKit) -> None:
    """Porcelain blue & antique-brass VT3 monogram plaque inset on the NE pedestrian gate pier."""
    x, y, z = local_m(50.0, 5.20)[0], -0.022, 1.00
    owner = 'vt3-east-gate-pier/plaque'
    k.rb((x, y - 0.011, z), (0.36, 0.022, 0.22), MAT_BRASS_ANTIQUE, role='detail', owner=owner)
    k.rb((x, y - 0.024, z), (0.34, 0.009, 0.20), BLUE, role='detail', owner=owner)
    for stroke in (
        [(-0.12, 0.055), (-0.08, -0.055), (-0.04, 0.055)],
        [(-0.01, 0.055), (0.06, 0.055)],
        [(0.025, 0.055), (0.025, -0.055)],
        [(0.08, 0.052), (0.125, 0.052), (0.125, 0.002), (0.09, 0.002)],
        [(0.125, 0.002), (0.125, -0.052), (0.08, -0.052)],
    ):
        mesh = extrude(LineString(stroke).buffer(0.0065, quad_segs=4), 0, 0.006)
        k.node(k.asset(mesh), CHALK, (x, y - 0.028, z), rot=(math.pi / 2, 0, 0), floor=0, owner=owner)


def build_ground_site_verandah_and_colony_vt3(k: SceneKit, scene: dict, building: dict, H: float) -> None:
    """Build Ground Floor plinth, NE Warm Limestone Car Porch + both slopes, Colonnaded Raj Niwas
    North Verandah (Makrana marble + 16-tile lotus inlay + twin velvet lawns + jhoola + chairs),
    4' North red-hex alley, 3' East gully, Heritage-Modern jaali boundary walls, gates & Colony."""
    planning = building['planning']
    if planning.get('colonyMaterials'):
        scene['materials'].update(planning['colonyMaterials'])
    if planning.get('colony'):
        clean_colony = json.loads(json.dumps(planning['colony']))
        clean_colony.pop('north_frontage_utilities', None)
        clean_colony.pop('northwest_feeder_cabinets', None)
        scene['context'] = {
            **clean_colony,
            'project_id': 'villa-tirumala-part-3',
            'detailLevel': 'reference',
            'lakeCitySurroundings': False,
            'gardenFrontage': True,
            'redHexPaths': True,
        }

    for n in scene['nodes']:
        if n.get('role') == 'terrain':
            n['material'] = 't4-colony-road' if 't4-colony-road' in scene['materials'] else 'bp2-veranda-stone'

    g = -PLINTH_M
    W_m = 40.0 * FT_M
    scene['materials'].setdefault(
        't12-makrana',
        dict(kind='marble', color='#ddd5c6', alt='#c7bda9', roughness=0.44, normal=0.13, seed=99104),
    )

    # 1. Raised 600 mm Stone-Clad Plinth + Lowered NE Car Porch Plinth
    porch_rec = porch_recess_vt3_mm()
    porch_outer = unary_union([
        porch_rec,
        box_mm(40.25, -0.10, 48.85, 0.30),
        box_mm(49.70, 0.90, 50.10, 18.70),
    ])
    main_plinth_mm = geometry(building['floor_plates'][0]['outline']).buffer(14.0, join_style=2).difference(porch_outer)
    porch_plinth_mm = porch_rec.difference(main_plinth_mm)
    k.poly_mesh(shp_scale(main_plinth_mm, xfact=0.001, yfact=0.001, origin=(0, 0)),
                g, 0.002, 't12-whitewash', -1, 'plinth', 'vt3-house-plinth', 'villa-tirumala-part-3')
    k.poly_mesh(shp_scale(porch_plinth_mm, xfact=0.001, yfact=0.001, origin=(0, 0)),
                g, PORCH_Z - 0.022, 't12-whitewash', -1, 'plinth', 'vt3-porch-plinth', 'car_porch')

    # 2. NE Car Porch Warm Limestone Paving + North & East Sloped Vehicle Ramps + Honda City
    px0, py0, px1, py1 = box_m(*PORCH_CUT_VT3_FT)
    k.rect((px0, py0, PORCH_Z - 0.022, px1, py1, PORCH_Z), FLAGSTONE, 0, 'floor', 'car_porch/paving', 'car_porch')
    es0, esy0, es1, esy1 = box_m(*EAST_GULLY_STEP_NOTCH_VT3_FT)
    k.rect((es0, esy0, PORCH_Z - 0.022, es1, esy1, PORCH_Z), FLAGSTONE, 0, 'floor', 'east_setback/step-bed', 'car_porch')
    k.rect((es0, esy0, PORCH_Z, es1, esy1, -0.098), MAT_STEP_LIMESTONE, 0, 'step', 'east_setback/porch-step', 'east_setback')

    nry0, nry1 = sorted((local_m(40.35, 0.0)[1], local_m(48.75, 0.0)[1]))
    _build_sloped_ramp_mesh(
        k,
        [(W_m, nry0, PORCH_Z), (W_m, nry1, PORCH_Z), (W_m + 1.48, nry1, g - 0.045), (W_m + 1.48, nry0, g - 0.045)],
        'north-vehicle-ramp', 'north-vehicle-gate',
    )
    _add_sloped_kerb(
        k,
        [(W_m, nry0 - 0.11, PORCH_Z + 0.03), (W_m, nry0, PORCH_Z + 0.03),
         (W_m + 1.48, nry0, g + 0.015), (W_m + 1.48, nry0 - 0.11, g + 0.015)],
        g - 0.06, MAT_RAMP_KERB, 'vt3-ramp-kerb-ne', 'north-vehicle-gate',
    )
    _add_sloped_kerb(
        k,
        [(W_m, nry1, PORCH_Z + 0.03), (W_m, nry1 + 0.11, PORCH_Z + 0.03),
         (W_m + 1.48, nry1 + 0.11, g + 0.015), (W_m + 1.48, nry1, g + 0.015)],
        g - 0.06, MAT_RAMP_KERB, 'vt3-ramp-kerb-nw', 'north-vehicle-gate',
    )

    erx0, erx1 = sorted((local_m(50.0, 5.80)[0], local_m(50.0, 18.40)[0]))
    _build_sloped_ramp_mesh(
        k,
        [(erx0, 0.14, PORCH_Z), (erx1, 0.14, PORCH_Z), (erx1, -1.40, g - 0.045), (erx0, -1.40, g - 0.045)],
        'east-vehicle-ramp', 'east-vehicle-gate',
    )
    _add_sloped_kerb(
        k,
        [(erx0 - 0.11, 0.14, PORCH_Z + 0.03), (erx0, 0.14, PORCH_Z + 0.03),
         (erx0, -1.40, g + 0.015), (erx0 - 0.11, -1.40, g + 0.015)],
        g - 0.06, MAT_RAMP_KERB, 'vt3-ramp-kerb-es', 'east-vehicle-gate',
    )
    _add_sloped_kerb(
        k,
        [(erx1, 0.14, PORCH_Z + 0.03), (erx1 + 0.11, 0.14, PORCH_Z + 0.03),
         (erx1 + 0.11, -1.40, g + 0.015), (erx1, -1.40, g + 0.015)],
        g - 0.06, MAT_RAMP_KERB, 'vt3-ramp-kerb-en', 'east-vehicle-gate',
    )

    car_cx, car_cy = local_m(*CAR_CENTER_VT3_FT)
    _add_honda_city_facing_north(k, scene['materials'], car_cx, car_cy, PORCH_Z)

    # 3. Ground Floor Wrap-Around North Raj Niwas Verandah + Grand East Entrance Verandah (Makrana marble + 16-tile lotus inlay!)
    vx0, vy0, vx1, vy1 = box_m(23.0, 0.20, 39.0, 9.0)
    k.rect((vx0, vy0, 0.001, vx1, vy1, 0.028), 't12-makrana', 0, 'floor', 'verandah/wood-deck', 'verandah')
    cx0, cy0, cx1, cy1 = box_m(17.5, 0.20, 23.0, 9.0)
    k.rect((cx0, cy0, 0.001, cx1, cy1, 0.028), 't12-makrana', 0, 'floor', 'verandah/central-entry-pad', 'covered_entry')
    # Grand recessed East Entrance Verandah (`x=35.0..39.0', y=9.0..20.0'`) directly welcoming from Car Porch & East road!
    evx0, evy0, evx1, evy1 = box_m(35.0, 9.0, 39.0, 20.0)
    k.rect((evx0, evy0, 0.001, evx1, evy1, 0.028), 't12-makrana', 0, 'floor', 'east_verandah/marble-deck', 'east_verandah')
    # Subtle brass-inlaid Makrana welcome mat border centered right in front of the 5'0" Grand East Double Doors!
    emx0, emy0, emx1, emy1 = box_m(35.45, 13.75, 38.45, 18.65)
    e_ring = box(emx0, emy0, emx1, emy1).difference(box(emx0 + 0.045, emy0 + 0.045, emx1 - 0.045, emy1 - 0.045))
    k.poly_mesh(e_ring, 0.028, 0.030, BRASS, 0, 'detail', 'east_verandah/welcome-inlay', 'east_verandah')
    _add_lotus_carpet(k, scene, 23.0, 0.20, 39.0, 9.0, 0.028, 0, 'verandah/raj-niwas')

    # Twin Recessed Velvet Lawn Courts along Ground North Verandah
    scene['lawns'] = []
    for li, (la_ft, lb_ft) in enumerate(((23.4, 28.4), (33.0, 38.0))):
        lx0, ly0, lx1, ly1 = box_m(la_ft, 0.48, lb_ft, 2.35)
        k.rect((lx0 - 0.055, ly0 - 0.055, 0.004, lx1 + 0.055, ly1 + 0.055, 0.044), 't12-limestone', 0, 'detail', f'verandah/lawn-kerb-{li}', 'verandah')
        k.rect((lx0, ly0, 0.004, lx1, ly1, 0.046), 'va-lawn-turf', 0, 'floor', f'verandah/lawn-{li}', 'verandah')
        scene['lawns'].append({
            'id': f'verandah-lawn-{li}',
            'bounds': [round(lx0, 4), round(ly0, 4), round(lx1, 4), round(ly1, 4)],
            'z': 0.046,
            'density': 1.0,
        })

    # Honed Warm-Limestone Verandah Steps (Car Porch -> North Verandah AND Illuminated Grand East Entrance Steps!)
    for tag, y_a, y_b, x_out, own in (
        ('verandah', 2.80, 8.20, 40.30, 'verandah'),
        ('east_verandah', 13.20, 19.20, 40.12, 'east_verandah'),
    ):
        st0, sty0, st1, sty1 = box_m(39.32, y_a, x_out, y_b)
        k.rect((st0, sty0, PORCH_Z, st1, sty1, -0.096), MAT_STEP_LIMESTONE, 0, 'step', f'{tag}/porch-step', own)
        ec0, ecy0, ec1, ecy1 = box_m(38.92, y_a, 39.32, y_b)
        k.rect((ec0, ecy0, -0.096, ec1, ecy1, 0.028), MAT_STEP_LIMESTONE, 0, 'step', f'{tag}/east-coping', own)
        if tag == 'east_verandah':
            # Warm recessed architectural LED under-tread wash strips announcing the Grand East Main Entry!
            k.rect((st0 + 0.06, sty0 - 0.012, -0.112, st1 - 0.06, sty0 + 0.010, -0.098), 'cove_led_warm', 0, 'cove', 'east_verandah/step-led-0', own)
            k.rect((ec0 + 0.06, ecy0 - 0.012, 0.012, ec1 - 0.06, ecy0 + 0.010, 0.026), 'cove_led_warm', 0, 'cove', 'east_verandah/step-led-1', own)

    # Slatted Warm-Teak Soffit & Recessed Downlights under Ground North Verandah, East Entrance Verandah & Car Porch
    sf0, sfy0, sf1, sfy1 = box_m(17.70, 0.22, 46.85, 8.80)
    add_slatted_soffit(k, sf0, sfy0, sf1, sfy1, H - 0.18, slat_run_axis='y', floor=0, owner='verandah/soffit')
    cp_sf0, cp_sfy0, cp_sf1, cp_sfy1 = box_m(35.15, 8.80, 46.85, 19.80)
    add_slatted_soffit(k, cp_sf0, cp_sfy0, cp_sf1, cp_sfy1, H - 0.18, slat_run_axis='x', floor=0, owner='car_porch/soffit')
    add_recessed_downlights(
        k,
        [(local_m(cx, 4.5)[0], local_m(cx, 4.5)[1]) for cx in (20.2, 25.6, 31.0, 36.4, 43.0)]
        + [(local_m(37.0, cy)[0], local_m(37.0, cy)[1]) for cy in (11.5, 16.2)]
        + [(local_m(43.0, cy)[0], local_m(43.0, cy)[1]) for cy in (12.0, 17.0)],
        H - 0.215, floor=0, power=14.0, owner='verandah',
    )

    # Wrap-Around Colonnade Columns (North Verandah y=0.35' + East Entrance Verandah x=38.7'), Brass Crook Lanterns & Rolled Chik Blinds
    g_col_xs = (17.9, 23.3, 28.4, 33.5, 38.7)
    for ci, cx_ft in enumerate(g_col_xs):
        cx_m, cy_m = local_m(cx_ft, 0.35)
        _add_bp2_column(k, cx_m, cy_m, 0.028, H - 0.18, 0, f'verandah/col-{ci}', width=0.28)
        _lantern(k, cx_m + 0.16, cy_m, 2.09, 0, f'verandah/col-{ci}/lantern')
    for ca, cb in zip(g_col_xs, g_col_xs[1:]):
        xm = local_m(ca, 0.35)[0]
        y_hi = local_m(ca, 0.35)[1] - 0.16
        y_lo = local_m(cb, 0.35)[1] + 0.16
        k.rect((xm - 0.027, y_lo, 2.65, xm + 0.027, y_hi, 2.85), CANE, 0, 'blind', owner='verandah/chik')
        _beam_owned(k, (xm, y_lo, 2.65), (xm, y_hi, 2.65), 0.052, TEAK, 0, 'blind', 'verandah/chik')
    # Matching Colonnaded East Entrance Frontage Columns (`x=38.7'`, `y=9.0', 13.0', 19.65'`) making East look like a grand front facade!
    e_col_ys = (9.0, 13.0, 19.65)
    for eci, ey_ft in enumerate(e_col_ys):
        ecx_m, ecy_m = local_m(38.7, ey_ft)
        _add_bp2_column(k, ecx_m, ecy_m, 0.028, H - 0.18, 0, f'east_verandah/col-{eci}', width=0.28)
        _lantern(k, ecx_m, ecy_m - 0.16, 2.09, 0, f'east_verandah/col-{eci}/lantern')
    for ea, eb in zip((0.35, *e_col_ys), e_col_ys):
        ym = local_m(38.7, ea)[1]
        x_lo = local_m(38.7, eb)[0] + 0.16
        x_hi = local_m(38.7, ea)[0] - 0.16
        k.rect((x_lo, ym - 0.027, 2.65, x_hi, ym + 0.027, 2.85), CANE, 0, 'blind', owner='east_verandah/chik')
        _beam_owned(k, (x_lo, ym, 2.65), (x_hi, ym, 2.65), 0.052, TEAK, 0, 'blind', 'east_verandah/chik')
    for py_ft in (26.5, 35.0):
        px_m, py_m = local_m(py_ft, 4.4)
        _lantern(k, px_m, py_m, 2.36, 0, 'verandah/pendant', pendant=True)
    # Warm pendant lantern centered in front of the Grand East Main Doors on East Entrance Verandah!
    epx_m, epy_m = local_m(37.0, 16.2)
    _lantern(k, epx_m, epy_m, 2.38, 0, 'east_verandah/pendant', pendant=True)
    # Grand sandstone-and-teak architectural portal crown over the 5'0" East Double Doors (`x=35.0', y=13.5..18.9'`)
    p_x0, p_y0, p_x1, p_y1 = box_m(35.0, 13.55, 35.42, 18.85)
    k.rect((p_x0, p_y0, 2.55, p_x1, p_y1, 2.74), MAT_SANDSTONE, 0, 'door-portal', 'east_verandah/grand-header', 'east_verandah')
    k.rect((p_x0 + 0.04, p_y0 + 0.02, 2.53, p_x1 - 0.04, p_y1 - 0.04, 2.555), 'cove_led_warm', 0, 'cove', 'east_verandah/header-led', 'east_verandah')
    # Sleek vertical fluted-teak architectural louver accent panel on the exterior East Pooja-Mandir wall (`x=35.0', y=9.4..13.0'`)
    add_vertical_teak_louver_panel(k, 'x', 35.0, 9.45, 13.05, -1.0, 0.14, H - 0.24, 0, 'east_verandah/mandir-louver', panel_depth=0.036)
    # Flanking decorative ceramic planter urns framing the East Entrance Verandah arrival (clear of steps & doors!)
    add_part2_terrace_pots(k, 0, 0.028, [
        ('east_verandah/pot-n', 37.0, 11.9, 'vt-pot-cobalt', 'croton', 0.28, None),
        ('east_verandah/pot-s', 37.0, 19.25, 'vt-pot-ochre', 'rose_bush', 0.28, '#f0a642'),
    ])

    # Grand Paired Vertical-Fluted Teak Main Double Doors (North: y=9.0', x=18.25..22.75' AND East: x=35.0', y=13.70..18.70'!)
    # Combine both paired leaves into ONE unified layer with center handle at z=1.32m so ONE F/tap swings BOTH leaves wide!
    md_x = local_m(20.50, 9.0)[0]
    md_y0, md_y1 = sorted((local_m(18.25, 9.0)[1], local_m(22.75, 9.0)[1]))
    add_bp2_main_double_door(k, scene, 'main_double_doors', 'x', md_x, md_y0, md_y1, 2.55, ext_sign=1.0, wall_thickness=0.12, floor=0)
    md_motion = scene.get('door_motion', {}).get('main_double_doors')
    if md_motion and 'layers' in md_motion:
        unified_parts = [
            {'ids': lyr['ids'], 'pivot': lyr['pivot'], 'angle': lyr['angle']}
            for lyr in md_motion['layers']
        ]
        scene['door_motion']['main_double_doors'] = {
            'layers': [{
                'id': 'main_double_doors',
                'label': 'North main double entrance doors',
                'handle': [round(md_x, 4), round(0.5 * (md_y0 + md_y1), 4), 1.32],
                'parts': unified_parts,
                'initial': 0,
            }],
            'clearWidth': md_motion.get('clearWidth', 1.24),
        }

    # Grand 5'0" East Fluted-Teak Double Main Entrance Doors (`x=35.0', y=13.70..18.70'`, facing East onto East Entrance Verandah!)
    eg_y = local_m(35.0, 16.20)[1]
    eg_x0, eg_x1 = sorted((local_m(35.0, 13.70)[0], local_m(35.0, 18.70)[0]))
    add_bp2_main_double_door(k, scene, 'east_grand_doors', 'y', eg_y, eg_x0, eg_x1, 2.55, ext_sign=-1.0, wall_thickness=0.12, floor=0)
    eg_motion = scene.get('door_motion', {}).get('east_grand_doors')
    if eg_motion and 'layers' in eg_motion:
        eg_parts = [
            {'ids': lyr['ids'], 'pivot': lyr['pivot'], 'angle': lyr['angle']}
            for lyr in eg_motion['layers']
        ]
        scene['door_motion']['east_grand_doors'] = {
            'layers': [{
                'id': 'east_grand_doors',
                'label': 'East grand double entrance doors',
                'handle': [round(0.5 * (eg_x0 + eg_x1), 4), round(eg_y, 4), 1.32],
                'parts': eg_parts,
                'initial': 0,
            }],
            'clearWidth': eg_motion.get('clearWidth', 1.38),
        }

    # Verandah Furniture neatly aligned along North colonnade side (leaving y=5.5..8.8' 100% unobstructed
    # from Car Porch steps -> Living Verandah Slider -> Main Double Entrance Doors!)
    f_start = len(k.nodes)
    jh_x, jh_y = local_m(35.2, 3.6)
    add_jhoola(k, (jh_x, jh_y), -math.pi / 2, H - 0.18, floor=0, owner='verandah/jhoola')
    add_lounge_chair(k, local_m(24.8, 3.8), -math.pi / 2 + 0.32, floor=0, owner='verandah/chair-w', z_offset=0.028)
    add_lounge_chair(k, local_m(29.4, 3.8), -math.pi / 2 - 0.32, floor=0, owner='verandah/chair-e', z_offset=0.028)
    for n in k.nodes[f_start:]:
        if n['material'] == 'bp2-cushion-sand':
            n['material'] = ROSE if 'jhoola' in n['owner'] else PEACOCK
        elif n['material'] == 'bp2-cushion-sage':
            n['material'] = PEACOCK
        elif n['material'] == 'bp2-cushion-ivory':
            n['material'] = SAGE if 'chair' in n['owner'] else CREAM
    dx, dy = local_m(27.1, 3.5)
    _lathe(k, (dx, dy, 0.028), [(0, 0), (0.12, 0), (0.12, 0.036), (0.04, 0.13), (0.04, 0.38), (0.14, 0.47), (0, 0.47)],
           TEAK, 0, 'furniture', 24, 'verandah/drinks-stand')
    k.node(k.cyl, CHALK, (dx, dy, 0.51), (0.15, 0.15, 0.024), floor=0, role='furniture', owner='verandah/drinks-stand')

    # 4. Walkable Terracotta Red-Hex 3' East Garden Gully + Stepped Limestone Pads (North gully eliminated: NW Drawing Room touches North wall!)
    gully_polys = {
        'east_setback': box(*box_m(47.0, 20.0, 50.0, 40.0)).difference(box(*box_m(*EAST_GULLY_STEP_NOTCH_VT3_FT))),
    }
    for gid, gpoly in gully_polys.items():
        k.poly_mesh(gpoly, 0.001, 0.024, 't11-hex-red', 0, 'floor', f'{gid}/paving', gid)
    step_pads = [(48.5, gy, 1.35, 1.45) for gy in (22.8, 26.4, 30.0, 33.6, 37.4)]
    for si, (sx_ft, sy_ft, sw_ft, sd_ft) in enumerate(step_pads):
        sp0, spy0, sp1, spy1 = box_m(sx_ft - sw_ft / 2.0, sy_ft - sd_ft / 2.0, sx_ft + sw_ft / 2.0, sy_ft + sd_ft / 2.0)
        k.rect((sp0, spy0, 0.024, sp1, spy1, 0.038), 't12-limestone', 0, 'finish', f'vt3-gully-pad-{si}', 'vt3/gullies')

    # 5. Subtle Heritage-Modern Diamond-Floral Sandstone Jaali Boundary Walls & Gates
    z_g = -PLINTH_M
    north_wall_x = 12.13
    east_wall_y = 0.055

    # North boundary wall across Verandah frontage (x=17.8..39.4'; NW Drawing Room x=0..17.5' forms its own grand North facade cleanly!)
    for bi, (xa, xb, jaali) in enumerate(((17.8, 22.8, True), (23.2, 39.4, False))):
        ya_m, yb_m = sorted((local_m(xa, 0.0)[1], local_m(xb, 0.0)[1]))
        _add_heritage_boundary_bay(k, 'y', ya_m, yb_m, north_wall_x, f'vt3-north-wall-{bi}', with_jaali=jaali)
    for pi_idx, px_ft in enumerate((17.8, 23.0, 39.8, 49.4)):
        _, py_m = local_m(px_ft, 0.0)
        _add_heritage_pier(
            k, 12.03, py_m - 0.16, 12.23, py_m + 0.16, z_g, 1.48,
            f'vt3-north-pier-{pi_idx}', with_lantern=(px_ft in (17.8, 39.8, 49.4)),
        )

    # East boundary wall (South of East vehicle gate: y=18.8..40.0', flush Y=-0.06..0.13) + architectural teak crest & front entry canopy!
    east_wall_y = 0.035
    for bi, (ya, yb) in enumerate(((19.2, 29.4), (29.8, 39.6))):
        xa_m, xb_m = sorted((local_m(50.0, ya)[0], local_m(50.0, yb)[0]))
        _add_heritage_boundary_bay(k, 'x', xa_m, xb_m, east_wall_y, f'vt3-east-wall-{bi}', with_jaali=True)
        # Warm architectural horizontal teak privacy rail & soft wall-wash sconces elevating East street look!
        k.rect((xa_m + 0.06, east_wall_y - 0.06, 1.44, xb_m - 0.06, east_wall_y + 0.06, 1.50), TEAK, 0, 'detail', f'vt3-east-wall-crest-{bi}', 'vt3/boundary')
    for pi_idx, py_ft in enumerate((5.2, 18.8, 29.6, 39.6)):
        px_m, _ = local_m(50.0, py_ft)
        _add_heritage_pier(
            k, px_m - 0.16, -0.06, px_m + 0.16, 0.13, z_g, 1.48,
            f'vt3-east-pier-{pi_idx}', with_lantern=(py_ft in (5.2, 18.8, 29.6, 39.6)),
        )
    # Grand Architectural East Pedestrian Entry Portal Architrave Canopy (`y=0.5..5.4'`, `z=2.36 m` with warm downlight!)
    ep_x0, ep_x1 = sorted((local_m(50.0, 0.45)[0], local_m(50.0, 5.45)[0]))
    for p_side, px_col in (('n', ep_x1 - 0.14), ('s', ep_x0 + 0.14)):
        k.rect((px_col - 0.16, -0.10, z_g, px_col + 0.16, 0.16, 2.38), 't12-whitewash', 0, 'door-portal', f'vt3-east-portal-col-{p_side}', 'east-pedestrian-gate')
    k.rect((ep_x0 - 0.04, -0.34, 2.34, ep_x1 + 0.04, 0.24, 2.50), MAT_SANDSTONE, 0, 'door-portal', 'vt3-east-portal-canopy', 'east-pedestrian-gate')
    k.rect((ep_x0 + 0.06, -0.26, 2.315, ep_x1 - 0.06, 0.16, 2.342), TEAK, 0, 'soffit', 'vt3-east-portal-soffit', 'east-pedestrian-gate')
    k.rect((0.5 * (ep_x0 + ep_x1) - 0.45, -0.08, 2.302, 0.5 * (ep_x0 + ep_x1) + 0.45, 0.02, 2.318), 'cove_led_warm', 0, 'cove', 'vt3-east-portal-led', 'east-pedestrian-gate')
    k.light((0.5 * (ep_x0 + ep_x1), -0.04, 2.22), 12.0, '#ffe3b3', 'downlight')
    _add_vt3_nameplate(k)

    # Interactive Heritage Fluted-Teak & Brass Gates (100% openable via F/tap from outside & inside + HUD button!)
    gate_z0 = PORCH_Z + 0.025
    gate_z1 = 1.38
    ny_lo, ny_hi = sorted((local_m(40.35, 0.0)[1], local_m(48.75, 0.0)[1]))
    ny_mid = 0.5 * (ny_lo + ny_hi)
    ng_e_ids = _build_heritage_gate_leaf(k, 'y', ny_lo, ny_mid - 0.02, 12.143, gate_z0, gate_z1, 'north-vehicle-gate-e', 'north-vehicle-gate-e')
    ng_w_ids = _build_heritage_gate_leaf(k, 'y', ny_mid + 0.02, ny_hi, 12.143, gate_z0, gate_z1, 'north-vehicle-gate-w', 'north-vehicle-gate-w')

    ped_x0, ped_x1 = sorted((local_m(50.0, 1.20)[0], local_m(50.0, 4.70)[0]))
    ewg_ids = _build_heritage_gate_leaf(k, 'x', ped_x0 + 0.02, ped_x1 - 0.02, 0.065, gate_z0, gate_z1, 'east-walk-gate', 'east-walk-gate', with_pull=True)
    # 3 Honed Warm-Limestone Pedestrian Arrival Steps bridging East footpath/street (-0.64 m) up to Car Porch (-0.22 m)
    for si, (ya, yb, za, zb) in enumerate((
        (-1.12, -0.70, g - 0.06, -0.49),
        (-0.74, -0.32, -0.49, -0.35),
        (-0.36, +0.10, -0.35, PORCH_Z),
    )):
        k.rect((ped_x0 + 0.02, ya + 0.036, za, ped_x1 - 0.02, yb, zb - 0.042), MAT_STEP_RISER, 0, 'step', f'vt3-ne-step-riser-{si}', 'east-pedestrian-gate')
        k.rect((ped_x0, ya, zb - 0.042, ped_x1, yb, zb), MAT_STEP_LIMESTONE, 0, 'step', f'vt3-ne-step-tread-{si}', 'east-pedestrian-gate')
        k.rect((ped_x0 + 0.05, ya + 0.014, zb - 0.052, ped_x1 - 0.05, ya + 0.034, zb - 0.042), 'cove_led_warm', 0, 'cove', f'vt3-ne-step-led-{si}', 'east-pedestrian-gate')

    # Full-width East Sliding Carport Gate (plane_c = 0.165 -> clears piers Y <= 0.13 & preserves walkable East Gully!)
    veh_x0, veh_x1 = sorted((local_m(50.0, 5.80)[0], local_m(50.0, 18.00)[0]))
    esg_ids = _build_heritage_gate_leaf(k, 'x', veh_x0 + 0.02, veh_x1 - 0.02, 0.165, gate_z0, gate_z1, 'east-sliding-car-gate', 'east-sliding-car-gate-leaf')
    k.rect((veh_x0 - (veh_x1 - veh_x0) - 0.10, 0.138, PORCH_Z, veh_x1, 0.192, PORCH_Z + 0.018), MAT_RAMP_KERB, 0, 'detail', 'east-sliding-car-gate-track', 'east-sliding-car-gate')

    # Register ALL 3 gates in scene['gate_model'] (`base = -0.28` reachable from BOTH footpath -0.64 m & porch -0.22 m!)
    scene['gate_model'] = [
        {
            'id': 'east-walk-gate',
            'label': 'East pedestrian gate',
            'kind': 'gate',
            'floor': 0,
            'start': [round(ped_x0, 3), 0.065, round(gate_z0, 3)],
            'axis': [1, 0, 0],
            'base': -0.28,
            'sill': 0,
            'width': round(ped_x1 - ped_x0, 3),
            'height': round(gate_z1 - gate_z0, 3),
            'initial': 0,
            'parts': [{'ids': ewg_ids, 'pivot': [round(ped_x1 - 0.04, 3), 0.065, round(gate_z0, 3)], 'angle': -math.pi / 2}],
        },
        {
            'id': 'east-sliding-car-gate',
            'label': 'East carport sliding gate',
            'kind': 'gate',
            'floor': 0,
            'start': [round(veh_x0, 3), 0.165, round(gate_z0, 3)],
            'axis': [1, 0, 0],
            'base': -0.28,
            'sill': 0,
            'width': round(veh_x1 - veh_x0, 3),
            'height': round(gate_z1 - gate_z0, 3),
            'initial': 0,
            'parts': [{'ids': esg_ids, 'slide': [round(-(veh_x1 - veh_x0 + 0.14), 3), 0, 0]}],
        },
        {
            'id': 'north-vehicle-gate',
            'label': 'North carport double gate',
            'kind': 'gate',
            'floor': 0,
            'start': [12.143, round(ny_lo, 3), round(gate_z0, 3)],
            'axis': [0, 1, 0],
            'base': -0.28,
            'sill': 0,
            'width': round(ny_hi - ny_lo, 3),
            'height': round(gate_z1 - gate_z0, 3),
            'initial': 0,
            'parts': [
                {'ids': ng_e_ids, 'pivot': [12.143, round(ny_lo + 0.02, 3), round(gate_z0, 3)], 'angle': -math.pi / 2},
                {'ids': ng_w_ids, 'pivot': [12.143, round(ny_hi - 0.02, 3), round(gate_z0, 3)], 'angle': math.pi / 2},
            ],
        },
    ]


def build_upper_terraces_lift_overrun_and_facades_vt3(k: SceneKit, scene: dict, b: dict, H: float) -> None:
    """Build First-Floor Raj Niwas Makrana + Lotus Inlay Verandah & Botanical Open Terrace,
    Second-Floor Coastal Pergola & Rooftop Terrace, Clean Lift Overrun Penthouse, and all-4-sides facade trim."""
    # 1. First-Floor Open Terrace & Verandah Flooring — MATCHING Ground Floor Raj Niwas Makrana Marble + 16-Tile Lotus Inlay!
    sp_u = next(s for s in b['spaces'] if s['id'] == 'u_large_terrace')
    u_poly = Polygon(np.array(sp_u['polygon']) / 1000.0)
    k.poly_mesh(u_poly, H + 0.008, H + 0.028, 't12-makrana', 1, 'floor', 'u-terrace-raj-niwas-marble', 'u_large_terrace')
    # Authentic 16-tile Raj Niwas lotus pietra-dura marble inlay carpet directly outside First-Floor Home ICU North Slider!
    _add_lotus_carpet(k, scene, 23.0, 0.20, 39.0, 9.0, H + 0.0285, 1, 'u_large_terrace/raj-niwas')

    # Second-Floor Terrace pavers
    for sid, pname in (('s_open_terrace', 's-terrace-pavers'), ('s_sunset_balcony', 's-sunset-pavers')):
        sp = next(s for s in b['spaces'] if s['id'] == sid)
        poly = Polygon(np.array(sp['polygon']) / 1000.0)
        k.poly_mesh(poly, 2 * H + 0.010, 2 * H + 0.028, 'bp2-veranda-stone', 2, 'floor', pname, sid)

    # 2. Crisp Whitewashed Dwarf Parapets + Frameless Glass Guards + Warm Teak Handrails
    for f_idx, z_b, edges_ft in (
        (1, H, [
            ((10.5, 2.0), (23.0, 2.0), 3),
            ((23.0, 0.0), (23.0, 2.0), 3),
            ((23.0, 0.0), (47.0, 0.0), 3),
            ((47.0, 0.0), (47.0, 40.0), 3),
            ((44.5, 40.0), (47.0, 40.0), 2),
        ]),
        (2, 2 * H, [
            ((2.0, 2.0), (44.0, 2.0), 3),
            ((44.0, 2.0), (44.0, 40.0), 3),
            ((32.75, 40.0), (44.0, 40.0), 2),
            ((2.0, 2.0), (2.0, 9.0), 2),
        ]),
    ):
        for ei, (pa, pb, cap) in enumerate(edges_ft):
            line = LineString([local_m(*pa), local_m(*pb)])
            k.poly_mesh(line.buffer(0.072, cap_style=cap, join_style=2), z_b, z_b + 0.42,
                        't12-whitewash', f_idx, 'parapet', f'vt3-parapet-f{f_idx}-{ei}', f'terrace-{f_idx}')
            k.poly_mesh(line.buffer(0.088, cap_style=cap, join_style=2), z_b + 0.42, z_b + 0.456,
                        't12-coping', f_idx, 'coping', f'vt3-coping-f{f_idx}-{ei}', f'terrace-{f_idx}')
            k.poly_mesh(line.buffer(0.010, cap_style=2, join_style=2), z_b + 0.456, z_b + 1.06,
                        't9-clear-glass', f_idx, 'railing', f'vt3-glass-f{f_idx}-{ei}', f'terrace-{f_idx}')
            k.poly_mesh(line.buffer(0.028, cap_style=2, join_style=2), z_b + 1.06, z_b + 1.105,
                        TEAK, f_idx, 'railing', f'vt3-rail-f{f_idx}-{ei}', f'terrace-{f_idx}')

    # F2 West Shaded Coastal Pergola solid whitewashed parapet walls
    for ei, (pa, pb, cap) in enumerate((((2.0, 9.0), (2.0, 40.0), 3), ((2.0, 40.0), (16.0, 40.0), 2))):
        line = LineString([local_m(*pa), local_m(*pb)])
        k.poly_mesh(line.buffer(0.076, cap_style=cap, join_style=2), 2 * H, 2 * H + 1.02,
                    't12-whitewash', 2, 'parapet', f'vt3-coastal-parapet-f2-{ei}', 's_sunset_balcony')
        k.poly_mesh(line.buffer(0.092, cap_style=cap, join_style=2), 2 * H + 1.02, 2 * H + 1.065,
                    't12-coping', 2, 'coping', f'vt3-coastal-coping-f2-{ei}', 's_sunset_balcony')

    # 3. Clean Honed-Sandstone Slab Fascias with Live-Themed Accent Trim Lip (including NW Ground roof slab at y=0.0'!)
    for f_idx, z_slab, outline_segs in (
        (1, H - 0.16, [
            ((0.0, 0.0), (47.0, 0.0)),
            ((47.0, 0.0), (47.0, 40.0)),
            ((0.0, 40.0), (47.0, 40.0)),
            ((0.0, 0.0), (0.0, 40.0)),
        ]),
        (2, 2 * H - 0.16, [
            ((2.0, 2.0), (44.0, 2.0)),
            ((44.0, 2.0), (44.0, 40.0)),
            ((2.0, 40.0), (44.0, 40.0)),
            ((2.0, 2.0), (2.0, 40.0)),
        ]),
    ):
        for si, (pa, pb) in enumerate(outline_segs):
            line = LineString([local_m(*pa), local_m(*pb)])
            k.poly_mesh(line.buffer(0.052, cap_style=2), z_slab, z_slab + 0.16,
                        't12-coping', f_idx, 'fascia', f'vt3-fascia-f{f_idx}-{si}', f'fascia-{f_idx}')
            k.poly_mesh(line.buffer(0.068, cap_style=2), z_slab + 0.135, z_slab + 0.165,
                        MAT_SANDSTONE, f_idx, 'coping', f'vt3-sandstone-ledge-f{f_idx}-{si}', f'fascia-{f_idx}')
            k.poly_mesh(line.buffer(0.056, cap_style=2), z_slab + 0.115, z_slab + 0.134,
                        MAT_WIN_FRAME, f_idx, 'trim', f'vt3-accent-f{f_idx}-{si}', f'fascia-{f_idx}')

    # 4. Top Roof Parapet over F2 Enclosed Volume + Clean Architectural Lift Overrun Penthouse!
    z_top = 3.0 * H
    top_roof_poly = shp_scale(
        unary_union([
            box_mm(11.5, 9.0, 36.0, 24.0),
            box_mm(11.5, 24.0, 25.25, 33.0),
            box_mm(*LIFT_SHAFT_FT),
            box_mm(22.0, 33.0, 25.25, 40.0),
            box_mm(25.25, 36.5, 32.75, 40.0),
        ]),
        xfact=0.001, yfact=0.001, origin=(0, 0),
    )
    ring = top_roof_poly.buffer(0.085, join_style=2).difference(top_roof_poly.buffer(-0.075, join_style=2))
    k.poly_mesh(ring, z_top, z_top + 0.42, 't12-whitewash', 2, 'parapet', 'vt3-roof-parapet', 'vt3/roof')
    k.poly_mesh(top_roof_poly.buffer(0.115, join_style=2).difference(top_roof_poly.buffer(-0.090, join_style=2)),
                z_top + 0.42, z_top + 0.47, 't12-coping', 2, 'coping', 'vt3-roof-coping', 'vt3/roof')

    # Architectural Lift Overrun Machine Room (clean whitewashed + sandstone coping cap above lift shaft;
    # tagged role='roof' so it crowns the 3D exterior cleanly while hiding in Floor 2's cut plan view!)
    lx0, ly0, lx1, ly1 = box_m(*LIFT_SHAFT_FT)
    overrun_h = 1.50
    k.rect((lx0 - 0.06, ly0 - 0.06, z_top, lx1 + 0.06, ly1 + 0.06, z_top + overrun_h),
           't12-whitewash', 2, 'roof', 'vt3-lift-overrun-body', 's_lift')
    k.rect((lx0 - 0.11, ly0 - 0.11, z_top + overrun_h, lx1 + 0.11, ly1 + 0.11, z_top + overrun_h + 0.08),
           MAT_SANDSTONE, 2, 'roof', 'vt3-lift-overrun-cap', 's_lift')
    k.rect((lx0 - 0.08, ly0 - 0.08, z_top + overrun_h - 0.05, lx1 + 0.08, ly1 + 0.08, z_top + overrun_h),
           MAT_WIN_FRAME, 2, 'roof', 'vt3-lift-overrun-trim', 's_lift')

    # 5. First-Floor Covered Raj Niwas North Verandah Colonnade (x=23..39', y=0..9' — mirrors Ground Floor Verandah!)
    uf0, ufy0, uf1, ufy1 = box_m(23.20, 0.22, 38.80, 8.80)
    add_slatted_soffit(k, uf0, ufy0, uf1, ufy1, 2 * H - 0.18, slat_run_axis='y', floor=1, owner='u_large_terrace/soffit')
    add_recessed_downlights(k, [local_m(cx, 4.5) for cx in (25.6, 29.8, 34.0, 37.2)],
                            2 * H - 0.215, floor=1, power=14.0, owner='u_large_terrace')
    f1_col_xs = (23.3, 28.4, 33.5, 38.7)
    for ci, cx_ft in enumerate(f1_col_xs):
        cx_m, cy_m = local_m(cx_ft, 0.35)
        _add_bp2_column(k, cx_m, cy_m, H + 0.028, 2 * H - 0.18, 1, f'u_large_terrace/col-{ci}', width=0.28)
        _lantern(k, cx_m + 0.16, cy_m, H + 2.09, 1, f'u_large_terrace/col-{ci}/lantern')
    for ca, cb in zip(f1_col_xs, f1_col_xs[1:]):
        xm = local_m(ca, 0.35)[0]
        y_hi = local_m(ca, 0.35)[1] - 0.16
        y_lo = local_m(cb, 0.35)[1] + 0.16
        k.rect((xm - 0.027, y_lo, H + 2.61, xm + 0.027, y_hi, H + 2.85), CANE, 1, 'blind', owner='u_large_terrace/chik')
        _beam_owned(k, (xm, y_lo, H + 2.61), (xm, y_hi, H + 2.61), 0.052, TEAK, 1, 'blind', 'u_large_terrace/chik')

    # Verandah sitting nook aligned along North colonnade side (leaving y=5.5..8.8' wide open outside Home ICU slider!)
    add_lounge_chair(k, local_m(25.5, 3.6), -math.pi / 2 + 0.28, floor=1, owner='u_large_terrace/north-chair-w', z_offset=H + 0.029)
    add_lounge_chair(k, local_m(30.2, 3.6), -math.pi / 2 - 0.28, floor=1, owner='u_large_terrace/north-chair-e', z_offset=H + 0.029)
    add_coffee_table(k, local_m(27.85, 3.4), radius=0.32, floor=1, owner='u_large_terrace/north-table', z_offset=H + 0.029)

    p1x0, p1y0, p1x1, p1y1 = box_m(39.2, 9.6, 46.2, 20.4)
    _add_coastal_teak_pergola(k, p1x0, p1y0, p1x1, p1y1, H + 0.028, 2.72, 1, 'u_large_terrace/east-pavilion')
    # Matching brass crook lanterns on the First-Floor East Terrace Pavilion columns so East elevation shines identically to North!
    for li, ly_ft in enumerate((9.8, 15.0, 20.2)):
        lx_m, ly_m = local_m(46.2, ly_ft)
        _lantern(k, lx_m, ly_m - 0.16, H + 2.09, 1, f'u_large_terrace/east-pav-lantern-{li}')
    add_lounge_chair(k, local_m(42.7, 12.6), math.pi, floor=1, owner='u_large_terrace/pav-chair-n', z_offset=H + 0.029)
    add_lounge_chair(k, local_m(42.7, 17.4), 0.0, floor=1, owner='u_large_terrace/pav-chair-s', z_offset=H + 0.029)
    add_coffee_table(k, local_m(42.7, 15.0), radius=0.32, floor=1, owner='u_large_terrace/pav-table', z_offset=H + 0.029)

    # Colorful Glazed Ceramic Planter Pots on F1 Open Terrace (restrained, short, clear of sliders!)
    add_part2_terrace_pots(k, 1, H + 0.028, [
        ('u_large_terrace/pot-nw', 12.2, 3.6, 'vt-pot-cobalt', 'rose_bush', 0.34, '#d95370'),
        ('u_large_terrace/pot-n1', 18.8, 3.6, 't12_garden_celadon', 'croton', 0.32, None),
        ('u_large_terrace/pot-ne', 44.8, 1.8, 'vt-pot-ochre', 'rose_bush', 0.34, '#f0a642'),
        ('u_large_terrace/pot-e1', 45.4, 21.8, 't12_garden_clay', 'monstera', 0.34, None),
        ('u_large_terrace/pot-se', 45.6, 38.2, 'vt-pot-cobalt', 'rose_bush', 0.34, '#d95370'),
    ])

    # 6. Second-Floor West Shaded Coastal Pergola Sun Terrace + East Hero Rooftop Terrace
    z2 = 2 * H
    sx0, sy0, sx1, sy1 = box_m(2.35, 9.8, 11.35, 32.0)
    _add_bp2_louvered_pergola(k, sx0, sy0, sx1, sy1, z2 + 0.028, 2.72, 2, 's_sunset_balcony/pergola', louver_axis='y')
    for gi, (gy_c, chair_a, chair_b) in enumerate((
        (15.6, (6.7, 13.2, math.pi / 2), (6.7, 18.0, -math.pi / 2)),
        (28.2, (6.7, 25.75, math.pi / 2), (6.7, 30.65, -math.pi / 2)),
    )):
        rg0, rgy0, rg1, rgy1 = box_m(4.2, gy_c - 3.0, 9.2, gy_c + 3.0)
        k.rect((rg0, rgy0, z2 + 0.028, rg1, rgy1, z2 + 0.036), 'va-rug-border', 2, 'rug', f's_sunset_balcony/rug-b-{gi}', 's_sunset_balcony')
        k.rect((rg0 + 0.08, rgy0 + 0.08, z2 + 0.030, rg1 - 0.08, rgy1 - 0.08, z2 + 0.038), RUG, 2, 'rug', f's_sunset_balcony/rug-{gi}', 's_sunset_balcony')
        add_lounge_chair(k, local_m(chair_a[0], chair_a[1]), chair_a[2], floor=2, owner=f's_sunset_balcony/chair-{gi}-a', z_offset=z2 + 0.038)
        add_lounge_chair(k, local_m(chair_b[0], chair_b[1]), chair_b[2], floor=2, owner=f's_sunset_balcony/chair-{gi}-b', z_offset=z2 + 0.038)
        add_coffee_table(k, local_m(6.7, gy_c), radius=0.36, floor=2, owner=f's_sunset_balcony/table-{gi}', z_offset=z2 + 0.038)

    add_veranda_bench(k, local_m(41.8, 16.5), 0.0, width=1.80, depth=0.50, floor=2, owner='s_open_terrace/sun-bench', z_offset=z2 + 0.028)
    add_lounge_chair(k, local_m(39.2, 26.5), math.pi / 2, floor=2, owner='s_open_terrace/east-chair-0', z_offset=z2 + 0.028)
    add_lounge_chair(k, local_m(39.2, 31.2), -math.pi / 2, floor=2, owner='s_open_terrace/east-chair-1', z_offset=z2 + 0.028)
    add_coffee_table(k, local_m(39.2, 28.8), radius=0.34, floor=2, owner='s_open_terrace/east-table', z_offset=z2 + 0.028)

    add_part2_terrace_pots(k, 2, z2 + 0.028, [
        ('s_open_terrace/pot-n1', 12.0, 3.4, 't12_garden_clay', 'rose_bush', 0.34, '#d95370'),
        ('s_open_terrace/pot-n2', 24.0, 3.4, 't12_garden_celadon', 'croton', 0.34, None),
        ('s_open_terrace/pot-ne', 42.2, 3.6, 'vt-pot-cobalt', 'rose_bush', 0.34, '#f0a642'),
        ('s_open_terrace/pot-se', 42.2, 37.8, 'vt-pot-ochre', 'rose_bush', 0.34, '#d95370'),
    ])

    # 7. Architectural Fluted-Teak Accent Louver Panels & Warm Wall Sconces (unifying BOTH North & East Front Elevations!)
    add_vertical_teak_louver_panel(k, 'y', 9.0, 21.6, 23.4, 1.0, H + 0.45, 2.0 * H - 0.28, 1, 'vt3-frontage/f1-north-fin', panel_depth=0.036)
    add_vertical_teak_louver_panel(k, 'x', 44.5, 24.5, 27.4, -1.0, H + 0.45, 2.0 * H - 0.28, 1, 'vt3-frontage/f1-east-fin-n', panel_depth=0.036)
    add_vertical_teak_louver_panel(k, 'x', 44.5, 35.8, 39.0, -1.0, H + 0.45, 2.0 * H - 0.28, 1, 'vt3-frontage/f1-east-fin-s', panel_depth=0.036)
    add_vertical_teak_louver_panel(k, 'x', 36.0, 10.0, 15.6, -1.0, 2.0 * H + 0.45, 3.0 * H - 0.28, 2, 'vt3-frontage/f2-east-fin', panel_depth=0.036)
    sconce_list = [
        (0, (0.9, 0.0), (1.0, 0.0)), (0, (8.7, 0.0), (1.0, 0.0)), (0, (16.6, 0.0), (1.0, 0.0)),
        (0, (35.0, 13.25), (0.0, -1.0)), (0, (35.0, 19.25), (0.0, -1.0)),
        (0, (47.0, 20.8), (0.0, -1.0)), (0, (47.0, 26.4), (0.0, -1.0)), (0, (47.0, 32.6), (0.0, -1.0)),
        (0, (0.0, 12.6), (0.0, 1.0)), (0, (0.0, 24.5), (0.0, 1.0)), (0, (0.0, 38.8), (0.0, 1.0)),
        (1, (0.0, 3.0), (0.0, 1.0)), (1, (0.0, 25.6), (0.0, 1.0)), (1, (0.0, 38.8), (0.0, 1.0)),
        (1, (22.6, 9.0), (1.0, 0.0)), (1, (35.5, 9.0), (1.0, 0.0)),
        (1, (44.5, 24.2), (0.0, -1.0)), (1, (44.5, 39.2), (0.0, -1.0)),
        (2, (11.5, 9.6), (0.0, 1.0)), (2, (11.5, 23.6), (0.0, 1.0)), (2, (36.0, 9.6), (0.0, -1.0)), (2, (36.0, 23.2), (0.0, -1.0)),
    ]
    for si, (f_idx, pt_ft, nrm) in enumerate(sconce_list):
        px, py = local_m(*pt_ft)
        add_wall_sconce(k, px + nrm[0] * 0.066, py + nrm[1] * 0.066, f_idx * H + 2.05, nrm[0], nrm[1], floor=f_idx, power=8.5, owner=f'vt3/sconce-{si}')


def build_villa_tirumala_part3_exterior(k: SceneKit, scene: dict, b: dict, H: float) -> None:
    """Assemble complete exterior architecture for Villa Tirumala Part 3."""
    upgrade_all_windows(k, scene, b, H)
    build_ground_site_verandah_and_colony_vt3(k, scene, b, H)
    build_upper_terraces_lift_overrun_and_facades_vt3(k, scene, b, H)
    if isinstance(scene.get('context'), dict):
        scene['context']['treeClearZones'] = [[-5.0, 12.0, 1.5, 19.5]]
