"""Tirumala 9: Modern-traditional evolution of Tirumala 7 (50' x 40' NE corner home).

Preserves Tirumala 7's verified three-floor footprint, raised 600 mm plinth, stepped-down 22'
car porch with Honda City sedan and dual car gates, widened dining atrium under the 13.5' x 8'
raised glazed sunroof, open-plan sage-teal & fluted-teak kitchen, 4 bedrooms, study/meditation
room, and second-floor office & TV hall, while introducing:

1. Authentic Bungalow Part 2 exterior aesthetics across all 3 storeys:
   - Warm off-white / ivory matte stucco, muted warm stone-grey plinth band, honed limestone
     cornice string courses, Jodhpur sandstone trim, and matte-charcoal fascia drip edges.
   - Royal modern-traditional French-casement windows with limestone architrave surrounds,
     projecting Jodhpur-stone sills with corbels, bronze-charcoal mullions, brushed-brass
     diamond-lattice top transoms, and sculpted corbeled cornice hoods with warm teak soffits.
   - Matte-charcoal architectural up/down wall sconces and light warm-brown Jodhpuri sandstone
     stair treads & landings.
2. Open colonnaded Bungalow Part 2 ground-floor north verandah:
   - Crisp ivory square columns with matte-charcoal base shoes, capital collars & sconces,
     continuous slatted warm-teak soffit & recessed downlights across verandah, covered entry,
     and car porch, central welcoming 3-step honed limestone entrance steps flanked by twin
     recessed manicured velvet lawn courts, teak-and-brass jhoola swing, lounge armchairs,
     travertine coffee table, bench, entry console, sculpted planters, and paired vertical-fluted
     teak main double doors with aligned 2.55 m transom portal.
3. Bungalow Part 2 open terrace pavilions & elevated verandah feel (First & Second floors):
   - Honed warm-ivory limestone terrace paving with warm-ivory dwarf parapets, Jodhpur-stone
     coping, corner pilasters, clear glass guards, and matte-charcoal top rails.
   - First-floor covered north verandah terrace with slatted teak soffit, colonnade columns,
     downlights, and elevated hanging teak-and-brass jhoola + lounge seating.
   - First-floor east terrace & second-floor north hero terrace architectural louvered pavilion
     pergolas (matte-charcoal steel columns with vertical teak inlays, limestone plinths, brass
     collars, diagonal corner knee braces, warm teak louvers under skylight glass, brushed-brass
     pendant lanterns, slatted-teak armchairs, travertine tables, benches, and planters with
     bougainvillea accents).
4. Completely open Drawing Room connected seamlessly to Living Hall + full-width 4' north gully:
   - Shifts BOTH Caregiver Room (x=0..8', adjusted to 8' x 8') and Drawing Room (x=8..17.5') north
     exterior walls south by +2' (y=2.0' -> 4.0') so the north side gully runs straight and flush at
     a comfortable walkable 4'0" (1.22 m) all the way to the NW corner under a continuous slatted
     warm-teak overhang soffit with recessed downlights, with the verandah-to-gully entry mouth open.
   - Removes both interior dividing walls (south y=16.0' and east interior x=17.5', y=9..16')
     and drawing_east_door, adds refined 2.74 m-clear overhead architectural soffit beams,
     unified charcoal floor border inlay, grounded marble-and-teak coffee tables in both lounges,
     and a bespoke backless dual-sided terracotta-velvet sofa shifted north toward Drawing Room
     so guests can sit on either side facing Drawing Room (north) or the 75" OLED TV (south).
5. Interconnected ultra-clear transparent modern sliding glass doors (fully openable!):
   - Home ICU <-> Living Hall (`icu_west_slider`, x=24.0', y=14.80..23.80' = 9.00' = 60.0% of 15')
     leaving the northern 40.0% (6.00' total, y=9.00..14.80' starting from the verandah corner)
     as a solid opaque wall hosting the Home ICU 55" OLED TV + fluted-teak panel & slim console
     on the east (ICU interior) face. All 4 sliding panels stack cleanly onto the living-hall
     (west) face of that solid opaque wall (stopping clear of `main_double_doors`'s 90 deg swing),
     leaving 100% of the 9'0" aperture clear and never obstructing the ICU TV.
   - Home ICU <-> Verandah (`icu_north_slider`, y=9.0', x=24.65..35.90' = 11.25' = 75.0% of 15')
     stacking behind the solid east pier.
6. Uncluttered, spacious verandah & open terraces:
   - Ground verandah & covered entry preserve full Bungalow Part 2 aesthetics while keeping strictly
     2 slatted-teak lounge chairs and 1 hanging teak-and-brass jhoola swing for effortless walking.
   - First- and second-floor terraces keep their Bungalow Part 2 louvered pergolas, soffits, and
     subtle perimeter bougainvillea troughs with minimal seating and wide open walking promenades.
"""
from __future__ import annotations

import copy
import json
import math
import random
from pathlib import Path

import numpy as np
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

from .bp2_verandah_style import (
    _LocalFrame,
    _beam_owned,
    _lathe,
    _rbox,
    add_coffee_table,
    add_jhoola,
    add_lounge_chair,
    add_recessed_downlights,
    add_sculpted_planter,
    add_slatted_soffit,
    add_veranda_bench,
    add_wall_sconce,
    register_bp2_verandah_materials,
)
from .scene_kit import Kit as SceneKit
from .spaces import NON_WALKABLE, OUTDOOR
from .tirumala_7 import (
    FLOOR_H_MM,
    FT,
    PLINTH_M,
    PLINTH_MM,
    WALL_MM,
    _add_bed_assembly,
    _add_curtains_and_pelmet,
    _add_tv_wall_assembly,
    box_m,
    box_mm,
    compile_tirumala_7_plan,
    coordinate_levels as _coordinate_levels_t7,
    local_m,
    local_mm,
    make_tirumala_7_scene,
    poly_coords_mm,
)

__all__ = [
    'DRAWING_NORTH_WALL_Y_FT',
    'FLOOR_H_MM',
    'FT',
    'ICU_NORTH_SLIDER_SPAN_FT',
    'ICU_NORTH_SLIDER_WIDTH_FT',
    'ICU_WALL_LEN_FT',
    'ICU_WEST_OPAQUE_RATIO',
    'ICU_WEST_SLIDER_RATIO',
    'ICU_WEST_SLIDER_SPAN_FT',
    'ICU_WEST_SLIDER_WIDTH_FT',
    'PLINTH_MM',
    'SLIDER_HEIGHT_MM',
    'WALL_MM',
    'build_tirumala_9_plan_reference',
    'compile_tirumala_9_plan',
    'coordinate_levels',
    'local_m',
    'local_mm',
    'make_tirumala_9_scene',
]

# Ground-floor north gully beside Drawing Room widened by +2' (2.0' -> 4.0')
DRAWING_NORTH_WALL_Y_FT = 4.0

# Exact wall-ratio constants for the two ground-floor Home ICU glass sliders (15.0' walls)
ICU_WALL_LEN_FT = 15.0
ICU_WEST_SLIDER_WIDTH_FT = 6.00   # 6.00 / 15.0 == 0.40 (40.0%, 1828.8 mm); north 60.0% (9.00') is solid opaque TV wall
ICU_WEST_SLIDER_RATIO = 0.40
ICU_WEST_OPAQUE_RATIO = 0.60
ICU_WEST_SLIDER_SPAN_FT = (17.80, 23.80)  # 8.80' opaque north wall from verandah corner + 0.20' south corner bearing = 9.00' (60%)
ICU_WEST_SLIDER_PANELS = 3
ICU_EAST_WINDOW_SPAN_FT = (11.75, 20.75)  # 9.00' (2743 mm) single modern panoramic window centered near room mid (16.25' vs 16.5')
ICU_NORTH_SLIDER_WIDTH_FT = 11.25  # 11.25 / 15.0 == 0.75 (75.0%, 3429.0 mm)
ICU_SLIDER_WIDTH_FT = ICU_NORTH_SLIDER_WIDTH_FT
ICU_NORTH_SLIDER_SPAN_FT = (24.65, 35.90)  # 3.10' solid east pier (stacks 4 panels; 0.65' west pier clears corner)
SLIDER_HEIGHT_MM = 2550

WET_ROOMS = {'bathroom', 'powder-room', 'utility', 'drying-room'}

T9_MATERIALS: dict[str, dict] = {
    # Bungalow Part 2 exterior plaster, plinth, limestone & Jodhpur sandstone palette
    'bp2-wall-ivory': {'color': '#f4f1ea', 'roughness': 0.88, 'texture': 'plaster', 'kind': 'render', 'seed': 23},
    'bp2-plinth-stone': {'color': '#8c877f', 'roughness': 0.74, 'texture': 'stone', 'kind': 'stone', 'seed': 37},
    'bp2-stripe': {'color': '#e4dfd5', 'roughness': 0.72, 'texture': 'plaster', 'kind': 'render', 'seed': 31},
    'bp2-window-bronze': {'color': '#2b2e33', 'roughness': 0.32, 'metallic': 0.44, 'kind': 'metal', 'params': [0.34]},
    'bp2-window-stone': {'color': '#ece6db', 'roughness': 0.66, 'texture': 'stone', 'kind': 'stone', 'seed': 72},
    'bp2-jodhpur-trim': {'color': '#d7c3a8', 'roughness': 0.54, 'texture': 'stone', 'kind': 'stone', 'seed': 74},
    'bp2-jodhpur-stone': {
        'color': '#c9a882', 'alt': '#b5906a', 'roughness': 0.44, 'texture': 'stone', 'kind': 'stone',
        'tile_m': 1.4, 'clearcoat': 0.14, 'clearcoat_roughness': 0.26, 'seed': 91,
    },
    'bp2-coping-trim': {'color': '#474b50', 'roughness': 0.42, 'metallic': 0.32, 'kind': 'metal', 'params': [0.42]},
    'bp2-pergola-glass': {'color': '#b8c8cc', 'roughness': 0.08, 'alpha': 0.22, 'glassOpacity': 0.19, 'metallic': 0.12},
    'bp2-window-glass': {'color': '#889faa', 'roughness': 0.05, 'alpha': 0.28, 'glassOpacity': 0.22, 'glassReflectivity': 0.48, 'glassEnv': 1.4},
    # Ultra-clear low-iron architectural glass for the 75% interconnected sliding doors
    't9-clear-glass': {
        'color': '#dde9ec', 'roughness': 0.02, 'alpha': 0.14, 'glassOpacity': 0.13,
        'glassReflectivity': 0.34, 'glassEnv': 1.15, 'metallic': 0.0, 'kind': 'glass',
    },
    # Soft matte frosted bathroom glazing
    't9-frosted-glass': {
        'color': '#dce2e4', 'roughness': 0.45, 'roughness_override': 0.38, 'alpha': 0.62,
        'glassOpacity': 0.48, 'glassReflectivity': 0.22, 'glassEnv': 0.7,
    },
    # Opaque warm ivory cotton bed linen (fixes Tirumala 7's translucent curtain_sheer_ivory mattress bug)
    't9-bed-linen': {'color': '#f4f0e6', 'roughness': 0.90, 'texture': 'fabric', 'kind': 'fabric', 'seed': 93, 'params': [140]},
    # Subtle botanical & bougainvillea accents for terrace planters (matches Bungalow Part 2 pergola close-up)
    't9-boug-magenta': {'color': '#c74a7a', 'roughness': 0.72},
    't9-boug-blush': {'color': '#e281a2', 'roughness': 0.76},
    # Subtle framed canvas wall art for open Drawing–Living wall
    't9-art-canvas': {'color': '#ebe4d6', 'roughness': 0.88, 'kind': 'fabric', 'seed': 95},
    't9-art-sage': {'color': '#6d7f6a', 'roughness': 0.84},
    't9-art-ochre': {'color': '#b88952', 'roughness': 0.84},
    't9-art-terra': {'color': '#a85a42', 'roughness': 0.84},
}


def _pt_eq(a, b, tol: float = 0.02) -> bool:
    return abs(float(a[0]) - float(b[0])) <= tol and abs(float(a[1]) - float(b[1])) <= tol


def _seg_eq(seg, p0, p1, tol: float = 0.02) -> bool:
    return (_pt_eq(seg[0], p0, tol) and _pt_eq(seg[1], p1, tol)) or (_pt_eq(seg[0], p1, tol) and _pt_eq(seg[1], p0, tol))


def build_tirumala_9_plan_reference(src_ref: dict) -> dict:
    """Transform a Tirumala 7 `plan-reference.json` dict into Tirumala 9's open connected ground layout."""
    ref = copy.deepcopy(src_ref)
    ref['sample_id'] = 'tirumala-9'
    ref['title'] = (
        'Tirumala 9 — 50′ × 40′ Modern-Traditional Corner Home '
        '(Bungalow Part 2 Aesthetic, 4′ North Gully, Open Drawing–Living Dual Sofa, '
        '40% ICU TV Wall + 60% / 75% Transparent Glass Sliders)'
    )

    gf = ref['floors']['ground']

    # 0. Widen the ENTIRE north outside gully by +2' (y=0..2' -> y=0..4') flush across BOTH
    #    Caregiver Room (x=0..8', resized to 8' x 8') and Drawing Room (x=8..17.5', 9.5' x 12')!
    if 'rooms' in gf:
        if 'caregiver' in gf['rooms']:
            gf['rooms']['caregiver']['y_ft'] = [DRAWING_NORTH_WALL_Y_FT, 12.0]
            gf['rooms']['caregiver']['note'] = 'North wall stepped south +2 ft (y=4.0, 8x8 ft) flush with Drawing Room for continuous 4 ft north gully.'
        if 'drawing_room' in gf['rooms']:
            gf['rooms']['drawing_room']['y_ft'] = [DRAWING_NORTH_WALL_Y_FT, 16.0]
            gf['rooms']['drawing_room']['note'] = 'North wall stepped south +2 ft (y=4.0) for continuous 4 ft north gully.'

    # 1. Update ground-floor walls (idempotent for both T7 and prior T9 references):
    #    - Shift the entire north exterior wall (x=0.0..17.5') south from y=2.0' -> y=4.0'
    #    - Shorten west exterior wall x=0.0' from y=2.0..26.0' -> y=4.0..26.0'
    #    - Shorten Caregiver <-> Drawing dividing wall x=8.0' from y=2.0..16.0' -> y=4.0..16.0'
    #    - Remove Drawing Room <-> Living Hall interior dividing walls:
    #      * South wall y=16.0', x=8.0..17.5' (completely removed)
    #      * East interior wall x=17.5', y=9.0..16.0' (shortened to exterior y=4.0..9.0' only)
    new_walls = []
    has_north_wall = False
    for seg in gf.get('walls_ft', []):
        if _seg_eq(seg, [8.0, 16.0], [17.5, 16.0]):
            continue
        if (
            _seg_eq(seg, [0.0, 2.0], [17.5, 2.0])
            or _seg_eq(seg, [0.0, 2.0], [8.0, 2.0])
            or _seg_eq(seg, [8.0, DRAWING_NORTH_WALL_Y_FT], [17.5, DRAWING_NORTH_WALL_Y_FT])
            or _seg_eq(seg, [0.0, DRAWING_NORTH_WALL_Y_FT], [17.5, DRAWING_NORTH_WALL_Y_FT])
        ):
            if not has_north_wall:
                new_walls.append([[0.0, DRAWING_NORTH_WALL_Y_FT], [17.5, DRAWING_NORTH_WALL_Y_FT]])
                has_north_wall = True
            continue
        if _seg_eq(seg, [0.0, 2.0], [0.0, 26.0]):
            new_walls.append([[0.0, DRAWING_NORTH_WALL_Y_FT], [0.0, 26.0]])
            continue
        if _seg_eq(seg, [8.0, 2.0], [8.0, 16.0]):
            new_walls.append([[8.0, DRAWING_NORTH_WALL_Y_FT], [8.0, 16.0]])
            continue
        if _seg_eq(seg, [17.5, 2.0], [17.5, 16.0]) or _seg_eq(seg, [17.5, 2.0], [17.5, 9.0]):
            new_walls.append([[17.5, DRAWING_NORTH_WALL_Y_FT], [17.5, 9.0]])
            continue
        new_walls.append(seg)
    if not has_north_wall:
        new_walls.append([[0.0, DRAWING_NORTH_WALL_Y_FT], [17.5, DRAWING_NORTH_WALL_Y_FT]])
    gf['walls_ft'] = new_walls

    # 2. Update ground floor doors:
    #    - Shift caregiver_north_door south from y=2.0' -> y=4.0' flush with the new north wall
    #    - Drop drawing_east_door (wall removed; Drawing Room opens directly into Living Hall)
    #    - Set icu_west_slider to 9.00' (60.0% of 15' wall, y=14.80..23.80') leaving north 40.0% opaque for TV
    #    - Keep icu_north_slider at 11.25' (75.0% of 15' verandah-side wall, x=24.65..35.90')
    new_doors = []
    has_west_slider = False
    has_north_slider = False
    for d in gf.get('doors', []):
        did = d['id']
        if did == 'caregiver_north_door':
            nd = copy.deepcopy(d)
            nd['wall'] = f'y={DRAWING_NORTH_WALL_Y_FT:.1f}'
            new_doors.append(nd)
            continue
        if did == 'drawing_east_door':
            continue
        if did in ('icu_west_clear_opening', 'icu_west_slider'):
            new_doors.append({
                'id': 'icu_west_slider',
                'type': 'sliding_glass_door',
                'wall': 'x=24.0',
                'span_ft': [ICU_WEST_SLIDER_SPAN_FT[0], ICU_WEST_SLIDER_SPAN_FT[1]],
                'width_ft': ICU_WEST_SLIDER_WIDTH_FT,
            })
            has_west_slider = True
            continue
        if did == 'icu_north_slider':
            new_doors.append({
                'id': 'icu_north_slider',
                'type': 'sliding_glass_door',
                'wall': 'y=9.0',
                'span_ft': [ICU_NORTH_SLIDER_SPAN_FT[0], ICU_NORTH_SLIDER_SPAN_FT[1]],
                'width_ft': ICU_NORTH_SLIDER_WIDTH_FT,
            })
            has_north_slider = True
            continue
        new_doors.append(d)
    if not has_west_slider:
        new_doors.append({
            'id': 'icu_west_slider',
            'type': 'sliding_glass_door',
            'wall': 'x=24.0',
            'span_ft': [ICU_WEST_SLIDER_SPAN_FT[0], ICU_WEST_SLIDER_SPAN_FT[1]],
            'width_ft': ICU_WEST_SLIDER_WIDTH_FT,
        })
    if not has_north_slider:
        new_doors.append({
            'id': 'icu_north_slider',
            'type': 'sliding_glass_door',
            'wall': 'y=9.0',
            'span_ft': [ICU_NORTH_SLIDER_SPAN_FT[0], ICU_NORTH_SLIDER_SPAN_FT[1]],
            'width_ft': ICU_NORTH_SLIDER_WIDTH_FT,
        })
    gf['doors'] = new_doors

    # 3. Update ground floor windows:
    #    - Remove icu_north_fixed_glazing_west / east (absorbed into the 75% verandah sliding door)
    #    - Shift drawing_north_window onto the stepped-south y=4.0' exterior wall, centered cleanly
    #    - Fit drawing_east_window_1/2 cleanly inside the shortened exterior wall x=17.5', y=[4.0, 9.0]
    new_windows = []
    for w in gf.get('windows', []):
        wid = w['id']
        if wid in ('icu_north_fixed_glazing_west', 'icu_north_fixed_glazing_east', 'icu_east_window_2'):
            continue
        if wid == 'icu_east_window_1':
            new_windows.append({
                'id': wid,
                'wall': 'x=39.0',
                'span_ft': [ICU_EAST_WINDOW_SPAN_FT[0], ICU_EAST_WINDOW_SPAN_FT[1]],
                'width_ft': round(ICU_EAST_WINDOW_SPAN_FT[1] - ICU_EAST_WINDOW_SPAN_FT[0], 2),
            })
            continue
        if wid == 'caregiver_west_window':
            new_windows.append({'id': wid, 'wall': 'x=0.0', 'span_ft': [5.8, 9.8], 'width_ft': 4.0})
            continue
        if wid == 'drawing_north_window':
            new_windows.append({'id': wid, 'wall': f'y={DRAWING_NORTH_WALL_Y_FT:.1f}', 'span_ft': [9.8, 15.8], 'width_ft': 6.0})
            continue
        if wid == 'drawing_east_window_1':
            new_windows.append({'id': wid, 'wall': 'x=17.5', 'span_ft': [4.45, 6.10], 'width_ft': 1.65})
            continue
        if wid == 'drawing_east_window_2':
            new_windows.append({'id': wid, 'wall': 'x=17.5', 'span_ft': [6.85, 8.50], 'width_ft': 1.65})
            continue
        new_windows.append(w)
    gf['windows'] = new_windows

    ref['tirumala_9_changes'] = {
        'caregiver_north_wall_y_ft': DRAWING_NORTH_WALL_Y_FT,
        'drawing_north_wall_y_ft': DRAWING_NORTH_WALL_Y_FT,
        'drawing_north_gully_width_ft': DRAWING_NORTH_WALL_Y_FT,
        'north_gully_full_width_ft': DRAWING_NORTH_WALL_Y_FT,
        'drawing_living_open_plan': True,
        'dual_sided_backless_sofa': True,
        'removed_walls_ft': [[[8.0, 16.0], [17.5, 16.0]], [[17.5, 9.0], [17.5, 16.0]]],
        'icu_west_opaque_ratio': ICU_WEST_OPAQUE_RATIO,
        'icu_west_slider_ratio': round(ICU_WEST_SLIDER_WIDTH_FT / ICU_WALL_LEN_FT, 4),
        'icu_west_tv_wall_span_ft': [9.0, ICU_WEST_SLIDER_SPAN_FT[0]],
        'icu_east_single_modern_window_span_ft': list(ICU_EAST_WINDOW_SPAN_FT),
        'icu_north_slider_ratio': round(ICU_NORTH_SLIDER_WIDTH_FT / ICU_WALL_LEN_FT, 4),
        'slider_height_mm': SLIDER_HEIGHT_MM,
        'minimal_verandah_furniture': ['jhoola', 'lounge-chair-1', 'lounge-chair-2'],
    }
    return ref


def _load_default_t9_reference() -> dict:
    root = Path(__file__).resolve().parents[1]
    t9_path = root / 'examples/gallery/tirumala-9/plan-reference.json'
    if t9_path.exists():
        data = json.loads(t9_path.read_text())
        if data.get('sample_id') == 'tirumala-9':
            return data
    t7_path = root / 'examples/gallery/tirumala-7/plan-reference.json'
    return build_tirumala_9_plan_reference(json.loads(t7_path.read_text()))


def _post_tune_building(b: dict) -> None:
    """Apply Tirumala 9 widened north gully polygon, opening heights, panel counts & planning flags."""
    # Expand `outside_gully` by +2' continuously across BOTH Caregiver & Drawing Room (x=0.0..17.5', y=0..4.0')
    gully_poly = unary_union([
        box_mm(0.0, 0.0, 23.0, 2.0),
        box_mm(0.0, 2.0, 17.5, DRAWING_NORTH_WALL_Y_FT),
    ])
    for sp in b['spaces']:
        if sp['floor'] == 0 and sp['id'] == 'outside_gully':
            coords = poly_coords_mm(gully_poly)
            sp['polygon'] = coords
            sp['clear'] = coords
            sp['area_m2'] = round(gully_poly.area / 1e6, 6)
            sp['nominal_area_sqft'] = round(gully_poly.area / (FT * FT), 2)
            sp['y_ft'] = [0.0, DRAWING_NORTH_WALL_Y_FT]
            sp['size_ft'] = [23.0, DRAWING_NORTH_WALL_Y_FT]
            sp['size_mm'] = [round(23.0 * FT, 2), round(DRAWING_NORTH_WALL_Y_FT * FT, 2)]
            sp['drawingGullyWidthFt'] = DRAWING_NORTH_WALL_Y_FT
            sp['caregiverGullyWidthFt'] = DRAWING_NORTH_WALL_Y_FT
            break

    # Ensure the stepped-south continuous north wall (x=0..17.5', y=4.0') is tagged external
    for w in b['walls']:
        if w['floor'] == 0 and _seg_eq([w['a_ft'], w['b_ft']], [0.0, DRAWING_NORTH_WALL_Y_FT], [17.5, DRAWING_NORTH_WALL_Y_FT]):
            w['rooms'] = ['caregiver', 'drawing_room']
            w['external'] = True

    b['planning']['tirumala7'] = True
    b['planning']['tirumala9'] = True
    b['planning']['tirumala9Spec'] = {
        'basedOn': 'tirumala-7',
        'aestheticReference': 'bungalow-part-2',
        'caregiverNorthWallYFt': DRAWING_NORTH_WALL_Y_FT,
        'drawingNorthWallYFt': DRAWING_NORTH_WALL_Y_FT,
        'drawingNorthGullyWidthFt': DRAWING_NORTH_WALL_Y_FT,
        'northGullyWidthFt': DRAWING_NORTH_WALL_Y_FT,
        'openDrawingLiving': True,
        'dualSidedBacklessSofa': True,
        'icuWestSlider': {
            'id': 'icu_west_slider',
            'wall': 'x=24.0',
            'wallLengthFt': ICU_WALL_LEN_FT,
            'spanFt': list(ICU_WEST_SLIDER_SPAN_FT),
            'widthFt': ICU_WEST_SLIDER_WIDTH_FT,
            'ratio': ICU_WEST_SLIDER_RATIO,
            'opaqueRatio': ICU_WEST_OPAQUE_RATIO,
            'opaqueNorthSpanFt': [9.0, ICU_WEST_SLIDER_SPAN_FT[0]],
            'tvMountedOnOpaqueEastFace': True,
            'panels': ICU_WEST_SLIDER_PANELS,
            'heightMm': SLIDER_HEIGHT_MM,
        },
        'icuNorthSlider': {
            'id': 'icu_north_slider',
            'wall': 'y=9.0',
            'wallLengthFt': ICU_WALL_LEN_FT,
            'spanFt': list(ICU_NORTH_SLIDER_SPAN_FT),
            'widthFt': ICU_NORTH_SLIDER_WIDTH_FT,
            'ratio': 0.75,
            'panels': 4,
            'heightMm': SLIDER_HEIGHT_MM,
        },
    }

    for o in b['openings']:
        oid = o['id']
        if oid == 'icu_west_slider':
            o['kind'] = 'glazed'
            o['connects'] = ['home_icu', 'living_hall']
            o['swing'] = None
            o['sill'] = 0
            o['height'] = SLIDER_HEIGHT_MM
            o['sliding'] = True
            o['slidingPanels'] = ICU_WEST_SLIDER_PANELS
            o['wallRatio'] = ICU_WEST_SLIDER_RATIO
            o['transparent'] = True
        elif oid == 'icu_north_slider':
            o['kind'] = 'glazed'
            o['connects'] = ['home_icu', 'verandah']
            o['swing'] = None
            o['sill'] = 0
            o['height'] = SLIDER_HEIGHT_MM
            o['sliding'] = True
            o['slidingPanels'] = 4
            o['wallRatio'] = 0.75
            o['transparent'] = True
        elif oid in ('ff_study_terrace_slider', 'sf_hall_terrace_slider'):
            o['kind'] = 'glazed'
            o['sill'] = 0
            o['height'] = 2400
            o['sliding'] = True
            o['slidingPanels'] = 3
        elif oid == 'icu_east_window_1':
            o['connects'] = ['home_icu', 'car_porch']
            o['sill'] = 800
            o['height'] = 1650
            o['style'] = 'modern-panoramic'
        elif oid == 'drawing_north_window':
            o['connects'] = ['drawing_room', 'outside_gully']
        elif oid in ('drawing_east_window_1', 'drawing_east_window_2'):
            o['connects'] = ['drawing_room', 'covered_entry']
            o['sill'] = 550
            o['height'] = 1850


def coordinate_levels(b: dict, plan: dict) -> None:
    """Coordinate three-floor geometry for Tirumala 9 (open Drawing–Living + 75% sliders)."""
    plan_copy = copy.deepcopy(plan)
    meta = plan_copy.setdefault('tirumalaMeta', {})
    raw_ref = meta.get('planReference')
    meta['planReference'] = build_tirumala_9_plan_reference(raw_ref) if raw_ref else _load_default_t9_reference()
    _coordinate_levels_t7(b, plan_copy)
    _post_tune_building(b)


def compile_tirumala_9_plan(intent: dict) -> dict:
    """Compile Tirumala 9 using Tirumala 7's exact 50' x 40' structure with T9 plan modifications."""
    intent_copy = copy.deepcopy(intent)
    cp = intent_copy.setdefault('customPlan', {})
    meta = cp.setdefault('tirumalaMeta', {})
    raw_ref = meta.get('planReference')
    meta['planReference'] = build_tirumala_9_plan_reference(raw_ref) if raw_ref else _load_default_t9_reference()
    b = compile_tirumala_7_plan(intent_copy)
    b['planHash'] = intent['planHash']
    _post_tune_building(b)
    return b


# ---------------------------------------------------------------------------
# Reusable Architectural Helpers (Bungalow Part 2 + Modern Telescoping Glass)
# ---------------------------------------------------------------------------

def _add_bp2_column(
    k: SceneKit,
    cx: float,
    cy: float,
    z0: float,
    z1: float,
    floor: int,
    owner: str,
    width: float = 0.25,
    sconce_dir: tuple[float, float] | None = None,
    sconce_z: float | None = None,
    add_obstacle: bool = True,
) -> None:
    """Crisp Bungalow Part 2 warm-ivory square veranda column with matte-charcoal base shoe & neck collar."""
    hw = width / 2.0
    sh = hw + 0.020
    # Matte-charcoal base plinth shoe
    k.rect((cx - sh, cy - sh, z0, cx + sh, cy + sh, z0 + 0.085), 'bp2-charcoal', floor, 'post', owner=owner)
    # Crisp warm off-white plaster shaft
    k.rect((cx - hw, cy - hw, z0 + 0.085, cx + hw, cy + hw, z1 - 0.055), 'bp2-wall-ivory', floor, 'post', owner=owner)
    # Subtle matte-charcoal capital shadow collar
    k.rect((cx - sh, cy - sh, z1 - 0.055, cx + sh, cy + sh, z1), 'bp2-charcoal', floor, 'post', owner=owner)
    if sconce_dir is not None:
        nx, ny = sconce_dir
        sz = sconce_z if sconce_z is not None else (z0 + 1.62)
        add_wall_sconce(k, cx + nx * hw, cy + ny * hw, sz, nx, ny, floor=floor, power=9.5, owner=f'{owner}/sconce')
    if add_obstacle:
        k.obstacle(box(cx - sh - 0.01, cy - sh - 0.01, cx + sh + 0.01, cy + sh + 0.01), floor, owner)


def _add_elevated_jhoola(
    k: SceneKit,
    center: tuple[float, float],
    rot: float,
    z_floor: float,
    ceiling_z: float,
    length: float = 1.26,
    depth: float = 0.56,
    floor: int = 1,
    owner: str = 'u_large_terrace/jhoola',
) -> Polygon:
    """Hanging slatted-teak & brushed-brass jhoola swing positioned at an elevated terrace floor `z_floor`."""
    F = _LocalFrame(k, center, rot, z=z_floor, floor=floor, owner=owner)
    seat_z = 0.48
    rel_ceil = ceiling_z - z_floor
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
    for su in (-1, 1):
        for sv in (-1, 1):
            ru = su * (length / 2.0 - 0.045)
            rv = sv * (depth / 2.0 - 0.055)
            F.rod(ru, rv, seat_z + 0.02, ru, rv, rel_ceil - 0.01, 0.0085, 'bp2-brass', role='furniture')
            F.cyl(ru, rv, rel_ceil - 0.02, 0.036, 0.030, 'bp2-brass', role='fixture')
            F.cyl(ru, rv, seat_z + 0.28, 0.017, 0.052, 'bp2-brass', role='detail')
            F.cyl(ru, rv, seat_z + 0.84, 0.015, 0.042, 'bp2-brass', role='detail')
    F.rbox(0.0, 0.02, seat_z + 0.066, (length - 0.14, depth - 0.10, 0.082), 'bp2-cushion-ivory', r=0.030)
    pill_off = length * 0.275
    F.rbox(-pill_off, -depth / 2.0 + 0.14, seat_z + 0.27, (0.37, 0.125, 0.34), 'bp2-cushion-sand', r=0.048, tilt=0.22)
    F.rbox(pill_off, -depth / 2.0 + 0.14, seat_z + 0.27, (0.37, 0.125, 0.34), 'bp2-cushion-sage', r=0.048, tilt=0.22)
    F.rbox(0.0, -depth / 2.0 + 0.13, seat_z + 0.25, (0.32, 0.105, 0.29), 'bp2-cushion-ivory', r=0.042, tilt=0.20)
    return F.poly(-length / 2.0 - 0.05, length / 2.0 + 0.05, -depth / 2.0 - 0.08, depth / 2.0 + 0.08)


def _add_entry_console(
    k: SceneKit,
    origin: tuple[float, float],
    rot: float,
    z_floor: float = 0.012,
    length: float = 1.12,
    depth: float = 0.34,
    height: float = 0.78,
    floor: int = 0,
    owner: str = 'covered_entry/console',
) -> Polygon:
    """Slender Bungalow Part 2 teak & honed-travertine console table with ceramic bowl & vase."""
    F = _LocalFrame(k, origin, rot, z=z_floor, floor=floor, owner=owner)
    F.rbox(0.0, 0.0, height, (length, depth, 0.034), 'bp2-travertine', r=0.010)
    F.box(0.0, 0.0, height - 0.038, (length - 0.06, depth - 0.05, 0.042), 'bp2-teak')
    F.box(0.0, 0.0, 0.18, (length - 0.08, depth - 0.07, 0.022), 'bp2-teak')
    for su in (-1, 1):
        for sv in (-1, 1):
            F.box(su * (length / 2.0 - 0.055), sv * (depth / 2.0 - 0.045), (height - 0.02) / 2.0,
                  (0.038, 0.038, height - 0.02), 'bp2-teak')
        F.box(su * (length / 2.0 - 0.055), 0.0, 0.06, (0.022, depth - 0.10, 0.022), 'bp2-brass')
    # Sculpted ceramic bowl & tall brass/ceramic bud vase
    bx, by = F.at(-length * 0.22, 0.0)
    _lathe(k, (bx, by, z_floor + height + 0.017),
           [[0.0, 0.0], [0.06, 0.0], [0.115, 0.045], [0.125, 0.065], [0.110, 0.068], [0.055, 0.020], [0.001, 0.015]],
           'bp2-ceramic', floor=floor, role='detail', owner=owner)
    vx, vy = F.at(length * 0.24, 0.01)
    _lathe(k, (vx, vy, z_floor + height + 0.017),
           [[0.0, 0.0], [0.038, 0.0], [0.062, 0.09], [0.050, 0.19], [0.026, 0.24], [0.031, 0.26], [0.001, 0.255]],
           'bp2-brass', floor=floor, role='detail', owner=owner)
    return F.poly(-length / 2.0 - 0.02, length / 2.0 + 0.02, -depth / 2.0 - 0.02, depth / 2.0 + 0.02)


def _add_bougainvillea_planter(
    k: SceneKit,
    x: float,
    y: float,
    z: float,
    length: float,
    width: float,
    height: float,
    rot: float = 0.0,
    mat: str = 'bp2-planter-ivory',
    floor: int = 2,
    owner: str = 'terrace/bougainvillea',
    seed: int = 1,
) -> Polygon:
    """Clean architectural matte-stone trough planter with leafy foliage & subtle bougainvillea blossoms."""
    F = _LocalFrame(k, (x, y), rot, z=z, floor=floor, owner=owner)
    F.box(0.0, 0.0, height / 2.0, (length, width, height), mat, role='decor')
    F.box(0.0, 0.0, height - 0.018, (length + 0.03, width + 0.03, 0.036), 'bp2-jodhpur-trim', role='decor')
    F.box(0.0, 0.0, height - 0.035, (length - 0.06, width - 0.06, 0.02), 'soil', role='decor')
    rng = random.Random(900 + seed)
    n_stems = max(4, int(round(length * 6.5)))
    for i in range(n_stems):
        u = -length * 0.38 + (i + 0.5) * (length * 0.76 / n_stems) + rng.uniform(-0.04, 0.04)
        v = rng.uniform(-width * 0.26, width * 0.26)
        sh = rng.uniform(0.24, 0.52)
        du = rng.uniform(-0.14, 0.14)
        dv = rng.uniform(-0.16, 0.16)
        F.rod(u, v, height - 0.03, u + du, v + dv, height + sh, 0.008, 'bp2-foliage-stem', role='decor')
        for leaf_j in range(3):
            t_l = 0.45 + leaf_j * 0.26
            ang = rng.uniform(0, math.tau)
            lx, ly = F.at(u + du * t_l + math.cos(ang) * 0.06, v + dv * t_l + math.sin(ang) * 0.06)
            k.node(k.cyl, 'bp2-foliage', (lx, ly, z + height + sh * t_l),
                   (0.068, 0.042, 0.008), (0.35, -0.25, ang), floor=floor, role='decor', owner=owner)
        # Layered delicate bougainvillea bract petals near tips (matching Bungalow Part 2 upper terrace)
        if i % 2 == 0 or n_stems <= 5:
            for b_j in range(3):
                ang = b_j * 2.1 + rng.uniform(-0.3, 0.3)
                bx, by = F.at(u + du + math.cos(ang) * 0.055, v + dv + math.sin(ang) * 0.055)
                bmat = 't9-boug-magenta' if (i + b_j) % 2 == 0 else 't9-boug-blush'
                k.node(k.cyl, bmat, (bx, by, z + height + sh + rng.uniform(-0.03, 0.05)),
                       (0.052, 0.036, 0.010), (0.42 * math.sin(ang), 0.36 * math.cos(ang), ang),
                       floor=floor, role='decor', owner=owner)
    return F.poly(-length / 2.0 - 0.02, length / 2.0 + 0.02, -width / 2.0 - 0.02, width / 2.0 + 0.02)


def _add_bp2_louvered_pergola(
    k: SceneKit,
    x0: float,
    y0: float,
    x1: float,
    y1: float,
    z_base: float,
    col_h: float,
    floor: int,
    owner: str,
    louver_axis: str = 'x',
    overhang: float = 0.22,
    n_lanterns: int = 2,
    skip_mid_sides: tuple[str, ...] = (),
) -> None:
    """Build Bungalow Part 2's signature modern-traditional louvered terrace pavilion pergola.

    Matte-charcoal steel columns with vertical warm teak inlays, honed limestone base plinths &
    brushed-brass collars, flat cantilevered charcoal perimeter fascia with limestone crown,
    diagonal charcoal + brass corner knee braces, rhythmic warm-teak roof louvers under tinted
    skylight glass, and warm brushed-brass pendant lanterns.
    """
    beam_z0 = z_base + col_h
    beam_z1 = beam_z0 + 0.20
    px0, px1 = x0 + 0.09, x1 - 0.09
    py0, py1 = y0 + 0.09, y1 - 0.09
    span_x = px1 - px0
    span_y = py1 - py0

    xs = [px0, (px0 + px1) / 2.0, px1] if span_x >= 2.8 else [px0, px1]
    ys = [py0, (py0 + py1) / 2.0, py1] if span_y >= 2.8 else [py0, py1]
    col_pts = []
    for cx in xs:
        for cy in ys:
            if not (cx in (px0, px1) or cy in (py0, py1)):
                continue
            is_mid_x = cx not in (px0, px1)
            is_mid_y = cy not in (py0, py1)
            if is_mid_x and cy == py1 and 'w' in skip_mid_sides:
                continue
            if is_mid_x and cy == py0 and 'e' in skip_mid_sides:
                continue
            if is_mid_y and cx == px0 and 's' in skip_mid_sides:
                continue
            if is_mid_y and cx == px1 and 'n' in skip_mid_sides:
                continue
            col_pts.append((cx, cy))

    for idx, (cx, cy) in enumerate(col_pts):
        k.rect((cx - 0.105, cy - 0.105, z_base, cx + 0.105, cy + 0.105, z_base + 0.10),
               'bp2-window-stone', floor, 'pergola', name=f'{owner}-plinth-{idx}', owner=owner)
        k.rect((cx - 0.076, cy - 0.076, z_base + 0.10, cx + 0.076, cy + 0.076, z_base + 0.125),
               'bp2-brass', floor, 'pergola', owner=owner)
        k.rect((cx - 0.068, cy - 0.068, z_base + 0.125, cx + 0.068, cy + 0.068, beam_z0 - 0.026),
               'bp2-charcoal', floor, 'pergola', name=f'{owner}-col-{idx}', owner=owner)
        # Warm vertical teak inlay strips on all 4 column faces
        k.rect((cx - 0.072, cy - 0.028, z_base + 0.20, cx + 0.072, cy + 0.028, beam_z0 - 0.11),
               'bp2-teak', floor, 'pergola', owner=owner)
        k.rect((cx - 0.028, cy - 0.072, z_base + 0.20, cx + 0.028, cy + 0.072, beam_z0 - 0.11),
               'bp2-teak', floor, 'pergola', owner=owner)
        k.rect((cx - 0.082, cy - 0.082, beam_z0 - 0.026, cx + 0.082, cy + 0.082, beam_z0),
               'bp2-brass', floor, 'pergola', owner=owner)
        k.obstacle(box(cx - 0.11, cy - 0.11, cx + 0.11, cy + 0.11), floor, f'{owner}-col-{idx}')

    fx0, fy0, fx1, fy1 = px0 - overhang, py0 - overhang, px1 + overhang, py1 + overhang
    bw = 0.12
    tbw = 0.068
    # Structural tie beams centered directly on column centerlines so columns & knee braces bear solidly
    k.rect((px0 - tbw, py0 - tbw, beam_z0, px1 + tbw, py0 + tbw, beam_z1 - 0.008), 'bp2-charcoal', floor, 'pergola', name=f'{owner}-tie-e', owner=owner)
    k.rect((px0 - tbw, py1 - tbw, beam_z0, px1 + tbw, py1 + tbw, beam_z1 - 0.008), 'bp2-charcoal', floor, 'pergola', name=f'{owner}-tie-w', owner=owner)
    k.rect((px0 - tbw, py0 - tbw, beam_z0, px0 + tbw, py1 + tbw, beam_z1 - 0.008), 'bp2-charcoal', floor, 'pergola', name=f'{owner}-tie-s', owner=owner)
    k.rect((px1 - tbw, py0 - tbw, beam_z0, px1 + tbw, py1 + tbw, beam_z1 - 0.008), 'bp2-charcoal', floor, 'pergola', name=f'{owner}-tie-n', owner=owner)
    # Cantilevered outer perimeter matte-charcoal fascia beams tied continuously into column beams
    k.rect((fx0, fy0, beam_z0, fx1, max(fy0 + bw, py0 + tbw), beam_z1), 'bp2-charcoal', floor, 'pergola', name=f'{owner}-frame-e', owner=owner)
    k.rect((fx0, min(fy1 - bw, py1 - tbw), beam_z0, fx1, fy1, beam_z1), 'bp2-charcoal', floor, 'pergola', name=f'{owner}-frame-w', owner=owner)
    k.rect((fx0, fy0, beam_z0, max(fx0 + bw, px0 + tbw), fy1, beam_z1), 'bp2-charcoal', floor, 'pergola', name=f'{owner}-frame-s', owner=owner)
    k.rect((min(fx1 - bw, px1 - tbw), fy0, beam_z0, fx1, fy1, beam_z1), 'bp2-charcoal', floor, 'pergola', name=f'{owner}-frame-n', owner=owner)
    # Warm honed-limestone outer crown cap
    k.rect((fx0 - 0.015, fy0 - 0.015, beam_z1, fx1 + 0.015, max(fy0 + bw, py0 + tbw) + 0.015, beam_z1 + 0.032), 'bp2-window-stone', floor, 'pergola', owner=owner)
    k.rect((fx0 - 0.015, min(fy1 - bw, py1 - tbw) - 0.015, beam_z1, fx1 + 0.015, fy1 + 0.015, beam_z1 + 0.032), 'bp2-window-stone', floor, 'pergola', owner=owner)
    k.rect((fx0 - 0.015, fy0, beam_z1, max(fx0 + bw, px0 + tbw) + 0.015, fy1, beam_z1 + 0.032), 'bp2-window-stone', floor, 'pergola', owner=owner)
    k.rect((min(fx1 - bw, px1 - tbw) - 0.015, fy0, beam_z1, fx1 + 0.015, fy1, beam_z1 + 0.032), 'bp2-window-stone', floor, 'pergola', owner=owner)

    # Diagonal charcoal & brushed-brass traditional corner knee braces terminating solidly on tie-beam soffits
    for cx, sx in ((px0, 1.0), (px1, -1.0)):
        for cy, sy in ((py0, 1.0), (py1, -1.0)):
            _beam_owned(k, (cx, cy, beam_z0 - 0.36), (cx + sx * 0.36, cy, beam_z0 + 0.01), 0.016, 'bp2-charcoal', floor, 'pergola', owner)
            _beam_owned(k, (cx, cy, beam_z0 - 0.36), (cx, cy + sy * 0.36, beam_z0 + 0.01), 0.016, 'bp2-charcoal', floor, 'pergola', owner)
            _beam_owned(k, (cx, cy, beam_z0 - 0.25), (cx + sx * 0.25, cy, beam_z0 + 0.01), 0.008, 'bp2-brass', floor, 'pergola', owner)
            _beam_owned(k, (cx, cy, beam_z0 - 0.25), (cx, cy + sy * 0.25, beam_z0 + 0.01), 0.008, 'bp2-brass', floor, 'pergola', owner)

    # Central longitudinal ridge beam + rhythmic warm teak louver rafters
    xmid = (px0 + px1) / 2.0
    ymid = (py0 + py1) / 2.0
    if louver_axis == 'x':
        # Each louver runs along X (stepped along Y); ridge beam runs along Y
        k.rect((xmid - 0.042, fy0 + bw, beam_z0 + 0.025, xmid + 0.042, fy1 - bw, beam_z1 - 0.01),
               'bp2-charcoal', floor, 'pergola', owner=owner)
        cur = fy0 + bw + 0.11
        while cur < fy1 - bw - 0.06:
            k.rect((fx0 + bw, cur, beam_z0 + 0.035, fx1 - bw, cur + 0.052, beam_z1 - 0.035),
                   'bp2-soffit-wood', floor, 'pergola', owner=owner)
            cur += 0.185
        lantern_pts = [
            (xmid, py0 + span_y * ((j + 1) / (n_lanterns + 1)))
            for j in range(n_lanterns)
        ]
    else:
        # Each louver runs along Y (stepped along X); ridge beam runs along X
        k.rect((fx0 + bw, ymid - 0.042, beam_z0 + 0.025, fx1 - bw, ymid + 0.042, beam_z1 - 0.01),
               'bp2-charcoal', floor, 'pergola', owner=owner)
        cur = fx0 + bw + 0.11
        while cur < fx1 - bw - 0.06:
            k.rect((cur, fy0 + bw, beam_z0 + 0.035, cur + 0.052, fy1 - bw, beam_z1 - 0.035),
                   'bp2-soffit-wood', floor, 'pergola', owner=owner)
            cur += 0.185
        lantern_pts = [
            (px0 + span_x * ((j + 1) / (n_lanterns + 1)), ymid)
            for j in range(n_lanterns)
        ]

    # Tinted skylight weather glass panel over louvers
    k.rect((fx0 + bw - 0.02, fy0 + bw - 0.02, beam_z1 - 0.012, fx1 - bw + 0.02, fy1 - bw + 0.02, beam_z1 + 0.006),
           'bp2-pergola-glass', floor, 'pergola-glass', name=f'{owner}-skylight', owner=owner)

    # Hanging brushed-brass & frosted warm-glow architectural pendant lanterns (role='pergola' so dollhouse hides cleanly)
    for l_idx, (lx, ly) in enumerate(lantern_pts):
        lz = beam_z0 - 0.54
        k.node(k.cyl, 'bp2-brass', (lx, ly, beam_z0 - 0.02), (0.052, 0.052, 0.032), floor=floor, role='pergola', owner=owner)
        _beam_owned(k, (lx, ly, beam_z0 - 0.03), (lx, ly, lz + 0.23), 0.007, 'bp2-brass', floor, 'pergola', owner)
        k.node(k.cyl, 'bp2-brass', (lx, ly, lz + 0.23), (0.105, 0.105, 0.024), floor=floor, role='pergola', owner=owner)
        k.node(k.cyl, 'bp2-brass', (lx, ly, lz + 0.01), (0.096, 0.096, 0.020), floor=floor, role='pergola', owner=owner)
        k.node(k.cyl, 'bp2-warm-light', (lx, ly, lz + 0.12), (0.082, 0.082, 0.20),
               floor=floor, role='pergola', name=f'{owner}-lantern-{l_idx}', owner=owner)
        for kb in range(4):
            ang = kb * math.pi / 2.0 + math.pi / 4.0
            bx, by = lx + math.cos(ang) * 0.094, ly + math.sin(ang) * 0.094
            _beam_owned(k, (bx, by, lz + 0.01), (bx, by, lz + 0.23), 0.006, 'bp2-brass', floor, 'pergola', owner)
        k.light((lx, ly, lz - 0.08), 18.0, color='#ffdfa6', kind='pendant')


def _build_bypass_4panel_glass_slider(
    k: SceneKit,
    scene: dict,
    opening_id: str,
    wall_axis: str,
    wall_coord: float,
    span0: float,
    span1: float,
    height: float,
    track_sign: float,
    park_dir: float,
    park_limit: float,
    wall_thickness: float = 0.12,
    floor: int = 0,
    z_base: float = 0.0,
    exterior_trim_sign: float | None = None,
    n_panels: int = 4,
) -> dict:
    """Build a luxury multi-panel synchronous wall-bypass clear transparent glass sliding door.

    Parameters
    ----------
    wall_axis : 'x' if wall normal runs along scene X (aperture spans along scene Y),
                'y' if wall normal runs along scene Y (aperture spans along scene X).
    wall_coord : wall centerline coordinate along `wall_axis` (metres).
    span0, span1 : aperture start & end along the perpendicular axis (metres, span0 < span1).
    height : aperture height (metres).
    track_sign : +1.0 or -1.0 specifying which side of the wall hosts the slim bypass track.
    park_dir : +1.0 to slide all panels toward > span1, -1.0 to slide toward < span0.
    park_limit : inner wall clearance stop on the parking pier (must be > span1 if park_dir>0, < span0 if park_dir<0).
    exterior_trim_sign : optional side (+1/-1) to receive Bungalow Part 2 honed-limestone portal trim.
    n_panels : number of sliding glass panels (3 or 4).
    """
    scene['nodes'][:] = [n for n in scene['nodes'] if n.get('owner') != opening_id]
    k.nodes[:] = [n for n in k.nodes if n.get('owner') != opening_id]

    half_t = wall_thickness / 2.0
    ow = span1 - span0
    jamb_w = 0.028
    bay0 = span0 + jamb_w
    bay1 = span1 - jamb_w
    bay_w = bay1 - bay0
    interlock = 0.012
    pw = (bay_w + (n_panels - 1) * interlock) / n_panels

    panel_t = 0.020
    lane_pitch = 0.026
    stile_w = 0.032
    rail_h = 0.042
    z_bot = z_base + 0.014
    z_top = z_base + height - 0.038
    panel_h = z_top - z_bot

    def _wrect(n0: float, n1: float, s0: float, s1: float, za: float, zb: float,
               mat: str, role: str, name: str | None = None) -> dict:
        na, nb = sorted((n0, n1))
        sa, sb = sorted((s0, s1))
        if wall_axis == 'x':
            k.rect((na, sa, za, nb, sb, zb), mat, floor, role, name=name, owner=opening_id)
        else:
            k.rect((sa, na, za, sb, nb, zb), mat, floor, role, name=name, owner=opening_id)
        return k.nodes[-1]

    def _wpt(n: float, s: float, z: float) -> tuple[float, float, float]:
        return (n, s, z) if wall_axis == 'x' else (s, n, z)

    # 1. Slim matte-charcoal architectural perimeter portal framing the aperture (static)
    p_lo = wall_coord - half_t - 0.016
    p_hi = wall_coord + half_t + 0.016
    _wrect(p_lo, p_hi, span0, span0 + jamb_w, z_base, z_base + height, 'bp2-window-bronze', 'joinery', f't9-{opening_id}-jamb-0')
    _wrect(p_lo, p_hi, span1 - jamb_w, span1, z_base, z_base + height, 'bp2-window-bronze', 'joinery', f't9-{opening_id}-jamb-1')
    _wrect(p_lo, p_hi, span0 - 0.012, span1 + 0.012, z_base + height - 0.036, z_base + height + 0.026,
           'bp2-window-bronze', 'door-portal', f't9-{opening_id}-head')
    # Subtle brushed-brass inner accent bead at the portal head (modern + traditional warmth)
    _wrect(p_lo - 0.002, p_hi + 0.002, span0 + jamb_w, span1 - jamb_w, z_base + height - 0.038, z_base + height - 0.030,
           'bp2-brass', 'door-portal', f't9-{opening_id}-head-brass')
    # Flush honed-limestone threshold strip across aperture
    _wrect(p_lo, p_hi, span0, span1, z_base, z_base + 0.010, 'bp2-step-stone', 'threshold', f't9-{opening_id}-threshold')

    # Optional Bungalow Part 2 honed-limestone surround on exterior verandah face
    if exterior_trim_sign is not None:
        es = exterior_trim_sign
        en0 = wall_coord + es * half_t
        en1 = wall_coord + es * (half_t + 0.044)
        sw = 0.088
        _wrect(en0, en1, span0 - sw, span0 + 0.006, z_base, z_base + height + sw, 'bp2-window-stone', 'joinery', f't9-{opening_id}-ext-j0')
        _wrect(en0, en1, span1 - 0.006, span1 + sw, z_base, z_base + height + sw, 'bp2-window-stone', 'joinery', f't9-{opening_id}-ext-j1')
        _wrect(en0, en1 + es * 0.012, span0 - sw - 0.02, span1 + sw + 0.02, z_base + height + 0.01, z_base + height + sw + 0.01,
               'bp2-window-stone', 'door-portal', f't9-{opening_id}-ext-lintel')
        _wrect(en0, en1 + es * 0.026, span0 - sw - 0.04, span1 + sw + 0.04, z_base + height + sw + 0.01, z_base + height + sw + 0.042,
               'bp2-jodhpur-trim', 'door-portal', f't9-{opening_id}-ext-crown')

    # 2. Continuous slim 4-lane floor guide rail + overhead anodized pelmet track spanning aperture + parking pier
    trk_n0 = wall_coord + track_sign * (half_t + 0.002)
    trk_n1 = wall_coord + track_sign * (half_t + 0.012 + n_panels * lane_pitch)
    trk_s0 = min(span0, park_limit)
    trk_s1 = max(span1, park_limit)
    _wrect(trk_n0, trk_n1, trk_s0, trk_s1, z_base, z_base + 0.013, 'bp2-window-bronze', 'detail', f't9-{opening_id}-floor-track')
    _wrect(trk_n0, trk_n1, trk_s0, trk_s1, z_base + height - 0.036, z_base + height + 0.055,
           'bp2-window-bronze', 'ceiling', f't9-{opening_id}-head-track')
    # Warm hidden cove graze strip tucked inside the overhead slider pelmet
    _wrect(trk_n1 - track_sign * 0.014, trk_n1, trk_s0 + 0.06, trk_s1 - 0.06,
           z_base + height - 0.040, z_base + height - 0.034, 'cove_led_warm', 'cove', f't9-{opening_id}-pelmet-led')
    # Flush track channel pinstripes (visual realism on the floor runner)
    for lane_i in range(n_panels):
        ln = wall_coord + track_sign * (half_t + 0.016 + lane_i * lane_pitch)
        _wrect(ln - 0.0025, ln + 0.0025, trk_s0 + 0.02, trk_s1 - 0.02,
               z_base + 0.0125, z_base + 0.015, 'bp2-brass', 'detail', f't9-{opening_id}-rail-{lane_i}')

    # 3. Four crystal-clear low-iron glass sliding panels with slim charcoal frames & brass-accent vertical pulls
    parts = []
    step_s = pw - interlock
    stagger_park = 0.010
    for i in range(n_panels):
        # Order panel 0 closest to the parking pier, panel 3 farthest across the aperture
        if park_dir > 0:
            s_hi = bay1 - i * step_s
            s_lo = s_hi - pw
            park_hi = park_limit - i * stagger_park
            ds = park_hi - s_hi
            handle_s = s_lo + stile_w + 0.048
        else:
            s_lo = bay0 + i * step_s
            s_hi = s_lo + pw
            park_lo = park_limit + i * stagger_park
            ds = park_lo - s_lo
            handle_s = s_hi - stile_w - 0.048

        ln = wall_coord + track_sign * (half_t + 0.016 + i * lane_pitch)
        fn0, fn1 = ln - panel_t / 2.0, ln + panel_t / 2.0
        gn0, gn1 = ln - 0.004, ln + 0.004
        pid = f't9-{opening_id}-p{i}'
        p_ids: list[str] = []

        # Ultra-clear low-iron transparent glass sheet (collides when closed; moves dynamically in OpeningController!)
        g_node = _wrect(gn0, gn1, s_lo + stile_w - 0.004, s_hi - stile_w + 0.004,
                        z_bot + rail_h - 0.004, z_top - rail_h + 0.004,
                        't9-clear-glass', 'glass', f'{pid}-glass')
        g_node['slidingPanel'] = i
        p_ids.append(g_node['id'])

        # Ultra-slim matte-charcoal architectural perimeter stiles & rails
        for suffix, bounds in (
            ('stile-lo', (fn0, fn1, s_lo, s_lo + stile_w, z_bot, z_top)),
            ('stile-hi', (fn0, fn1, s_hi - stile_w, s_hi, z_bot, z_top)),
            ('rail-bot', (fn0, fn1, s_lo + stile_w, s_hi - stile_w, z_bot, z_bot + rail_h)),
            ('rail-top', (fn0, fn1, s_lo + stile_w, s_hi - stile_w, z_top - rail_h, z_top)),
        ):
            nd = _wrect(*bounds, 'bp2-window-bronze', 'door', f'{pid}-{suffix}')
            nd['slidingPanel'] = i
            p_ids.append(nd['id'])

        # Subtle brushed-brass vertical hairline inlay along the leading stile edge
        lead_s = s_lo + 0.004 if park_dir > 0 else s_hi - 0.008
        inlay_nd = _wrect(fn0 - 0.001, fn1 + 0.001, lead_s, lead_s + 0.004,
                          z_bot + 0.08, z_top - 0.08, 'bp2-brass', 'detail', f'{pid}-brass-line')
        inlay_nd['slidingPanel'] = i
        p_ids.append(inlay_nd['id'])

        # Clearance-safe glass-bonded bypass hardware (glass at ±4 mm, frame at ±10 mm, lane pitch 26 mm):
        # - Proud vertical architectural bar pull ONLY on the unobstructed room-side face of panel `n_panels - 1`,
        #   with standoff pins anchored directly into the 8 mm glass sheet (zero floating gap)
        # - Flush recessed brushed-brass grips anchored into the glass (±3.5 mm) out to ±9.5 mm (strictly inside
        #   the ±10 mm stile envelope so full 6 mm inter-lane & wall clearance is preserved with zero floating gap)
        for side_f in (-1.0, 1.0):
            tag = 'p' if side_f > 0 else 'm'
            if i == n_panels - 1 and side_f == track_sign:
                hz0, hz1 = z_base + 0.86, z_base + 1.56
                hn = ln + side_f * (panel_t / 2.0 + 0.018)
                _beam_owned(k, _wpt(hn, handle_s, hz0), _wpt(hn, handle_s, hz1),
                            0.0075, 'bp2-window-bronze', floor, 'detail', opening_id)
                bar_nd = k.nodes[-1]
                bar_nd['id'] = f'{pid}-pull-{tag}'
                bar_nd['slidingPanel'] = i
                p_ids.append(bar_nd['id'])
                for pin_i, pz in enumerate((hz0 + 0.06, hz1 - 0.06)):
                    _beam_owned(k, _wpt(ln + side_f * 0.0035, handle_s, pz),
                                _wpt(hn, handle_s, pz), 0.0055, 'bp2-brass', floor, 'detail', opening_id)
                    pin_nd = k.nodes[-1]
                    pin_nd['id'] = f'{pid}-pin-{tag}-{pin_i}'
                    pin_nd['slidingPanel'] = i
                    p_ids.append(pin_nd['id'])
            else:
                tall = i in (0, n_panels - 1)
                hz0, hz1 = (z_base + 0.90, z_base + 1.50) if tall else (z_base + 1.02, z_base + 1.32)
                hw_pull = 0.008 if tall else 0.006
                hn0 = ln + side_f * 0.0035
                hn1 = ln + side_f * (panel_t / 2.0 - 0.0005)
                fp = _wrect(hn0, hn1, handle_s - hw_pull, handle_s + hw_pull,
                            hz0, hz1, 'bp2-brass', 'detail', f'{pid}-flush-{tag}')
                fp['slidingPanel'] = i
                p_ids.append(fp['id'])

        slide_vec = [0.0, round(ds, 4), 0.0] if wall_axis == 'x' else [round(ds, 4), 0.0, 0.0]
        parts.append({'ids': p_ids, 'slide': slide_vec})

    # Compute exact parked unobstructed clear opening width
    if park_dir > 0:
        parked_innermost = (park_limit - (n_panels - 1) * stagger_park) - pw
        clear_w = min(bay_w, max(0.0, parked_innermost - bay0))
    else:
        parked_innermost = (park_limit + (n_panels - 1) * stagger_park) + pw
        clear_w = min(bay_w, max(0.0, bay1 - parked_innermost))

    motion = {
        'initial': 0,
        'clearWidth': round(clear_w, 3),
        'parts': parts,
    }
    scene.setdefault('door_motion', {})[opening_id] = motion
    return {
        'id': opening_id,
        'aperture_m': round(ow, 4),
        'panel_width_m': round(pw, 4),
        'clear_open_m': round(clear_w, 4),
        'panels': n_panels,
    }


def _upgrade_upper_terrace_sliders(k: SceneKit, scene: dict, building: dict, H: float) -> None:
    """Rebuild upper-floor terrace sliding doors with crisp 3-panel telescoping clear glass & door_motion."""
    hosts = {w['id']: w for w in building['walls']}
    space_poly = {s['id']: Polygon(np.array(s['clear'], dtype=float) / 1000.0) for s in building['spaces']}
    space_kind = {s['id']: s['kind'] for s in building['spaces']}

    for o in building['openings']:
        oid = o['id']
        if oid not in ('ff_study_terrace_slider', 'sf_hall_terrace_slider'):
            continue
        scene['nodes'][:] = [n for n in scene['nodes'] if n.get('owner') != oid]
        k.nodes[:] = [n for n in k.nodes if n.get('owner') != oid]

        w = hosts[o['wall_id']]
        a = np.array(w['a'], dtype=float) / 1000.0
        b_pt = np.array(w['b'], dtype=float) / 1000.0
        uv = (b_pt - a) / float(np.linalg.norm(b_pt - a))
        nv = np.array([-uv[1], uv[0]])
        p = a + uv * (o['offset'] / 1000.0)
        ow = o['width'] / 1000.0
        zh = o['height'] / 1000.0
        f = o['floor']
        z0 = f * H + o['sill'] / 1000.0
        t_half = w['thickness'] / 2000.0
        ang = math.atan2(uv[1], uv[0])

        indoor = next(
            (space_poly[r] for r in list(o.get('connects', [])) + list(w['rooms'])
             if r in space_poly and space_kind.get(r) not in OUTDOOR and space_kind.get(r) not in NON_WALKABLE),
            None,
        )
        mid_pt = p + uv * (ow / 2.0)
        if indoor is not None and not indoor.covers(Point(*(mid_pt + nv * 0.25))):
            nv = -nv

        def dpart(u: float, depth: float, z: float, sx: float, sy: float, sz: float,
                  mat: str, role: str = 'joinery', name: str | None = None) -> dict:
            q = p + uv * u + nv * depth
            k.node(k.cube, mat, (q[0], q[1], z), (sx, sy, sz), (0.0, 0.0, ang),
                   f, role, name=name, owner=oid)
            return k.nodes[-1]

        # Exterior Bungalow Part 2 limestone architrave & shallow Jodhpur crown (sheltered directly under louvered pergolas)
        surr_w, surr_d = 0.086, 0.042
        ext_d = -t_half - surr_d / 2.0 + 0.004
        dpart(-surr_w / 2.0 + 0.006, ext_d, z0 + zh / 2.0, surr_w, surr_d, zh, 'bp2-window-stone')
        dpart(ow + surr_w / 2.0 - 0.006, ext_d, z0 + zh / 2.0, surr_w, surr_d, zh, 'bp2-window-stone')
        dpart(ow / 2.0, ext_d, z0 + zh + surr_w / 2.0 - 0.006, ow + 2.0 * surr_w, surr_d + 0.008, surr_w, 'bp2-window-stone', 'door-portal')
        z_crown = z0 + zh + surr_w - 0.006
        crown_proj = 0.072
        dpart(ow / 2.0, -t_half - crown_proj / 2.0 + 0.004, z_crown + 0.022, ow + 2.0 * surr_w + 0.08, crown_proj, 0.044, 'bp2-jodhpur-trim', 'door-portal')

        # Outer bronze-charcoal 3-track frame
        dpart(0.018, 0.0, z0 + zh / 2.0, 0.036, 0.115, zh, 'bp2-window-bronze')
        dpart(ow - 0.018, 0.0, z0 + zh / 2.0, 0.036, 0.115, zh, 'bp2-window-bronze')
        dpart(ow / 2.0, 0.0, z0 + zh - 0.022, ow, 0.115, 0.044, 'bp2-window-bronze')
        dpart(ow / 2.0, 0.0, z0 + 0.009, ow, 0.115, 0.018, 'bp2-window-bronze', 'threshold')

        # 3 clear telescoping glass panels (panel 0 fixed; panels 1 & 2 slide behind panel 0)
        n_pan = 3
        pw = (ow - 0.072 + 0.024) / n_pan
        step_u = pw - 0.012
        parts = []
        for pane in range(n_pan):
            u_lo = 0.036 + pane * step_u
            u_mid = u_lo + pw / 2.0
            d_lane = (pane - 1) * 0.028
            pids = []
            gn = dpart(u_mid, d_lane, z0 + zh / 2.0, pw - 0.060, 0.010, zh - 0.095,
                       't9-clear-glass', 'glass', f't9-{oid}-p{pane}-glass')
            gn['slidingPanel'] = pane
            pids.append(gn['id'])
            for suf, (uu, zz, sx, sz) in (
                ('sl', (u_lo + 0.016, z0 + zh / 2.0, 0.032, zh - 0.056)),
                ('sr', (u_lo + pw - 0.016, z0 + zh / 2.0, 0.032, zh - 0.056)),
                ('rb', (u_mid, z0 + 0.036, pw - 0.064, 0.038)),
                ('rt', (u_mid, z0 + zh - 0.058, pw - 0.064, 0.038)),
            ):
                nd = dpart(uu, d_lane, zz, sx, 0.022, sz, 'bp2-window-bronze', 'door', f't9-{oid}-p{pane}-{suf}')
                nd['slidingPanel'] = pane
                pids.append(nd['id'])
            if pane == n_pan - 1:
                hn = dpart(u_lo + pw - 0.068, d_lane, z0 + 1.15, 0.014, 0.056, 0.48,
                           'bp2-brass', 'detail', f't9-{oid}-p{pane}-pull')
                hn['slidingPanel'] = pane
                pids.append(hn['id'])
            if pane > 0:
                slide_dist = -pane * step_u + pane * 0.010
                parts.append({'ids': pids, 'slide': [round(float(uv[0] * slide_dist), 4),
                                                     round(float(uv[1] * slide_dist), 4), 0.0]})
        scene.setdefault('door_motion', {})[oid] = {
            'initial': 0,
            'clearWidth': round((ow - 0.072) * 2.0 / 3.0 - 0.04, 3),
            'parts': parts,
        }


def _upgrade_all_windows_bp2(k: SceneKit, scene: dict, building: dict, H: float) -> int:
    """Replace every window across Ground, First & Second floors with Bungalow Part 2 royal
    modern-traditional French-casement windows, limestone architraves, Jodhpur-stone projecting
    sills, brushed-brass diamond-lattice top transoms, and sculpted corbeled cornice hoods."""
    hosts = {w['id']: w for w in building['walls']}
    space_poly = {s['id']: Polygon(np.array(s['clear'], dtype=float) / 1000.0) for s in building['spaces']}
    space_kind = {s['id']: s['kind'] for s in building['spaces']}

    window_ids = {o['id'] for o in building['openings'] if o['kind'] == 'window'}
    # Strip auto-generated window frames, glass, sills, protruding black `window-surround` boxes, and old hoods
    scene['nodes'][:] = [
        n for n in scene['nodes']
        if not (
            (n.get('owner') in window_ids and n.get('role') in ('joinery', 'glass', 'sill', 'window-hood', 'window-surround', 'blind'))
            or n.get('role') == 'window-surround'
            or n.get('id', '').startswith('stair-1/east-windows-hood')
        )
    ]

    upgraded = 0
    for o in building['openings']:
        if o['kind'] != 'window':
            continue
        oid = o['id']
        w = hosts[o['wall_id']]
        a = np.array(w['a'], dtype=float) / 1000.0
        b_pt = np.array(w['b'], dtype=float) / 1000.0
        uv = (b_pt - a) / float(np.linalg.norm(b_pt - a))
        nv = np.array([-uv[1], uv[0]])
        p = a + uv * (o['offset'] / 1000.0)
        ow = o['width'] / 1000.0
        zh = o['height'] / 1000.0
        f = o['floor']
        z0 = f * H + o['sill'] / 1000.0
        t_half = w['thickness'] / 2000.0
        ang = math.atan2(uv[1], uv[0])

        indoor = next(
            (space_poly[r] for r in list(o.get('connects', [])) + list(w['rooms'])
             if r in space_poly and space_kind.get(r) not in OUTDOOR and space_kind.get(r) not in NON_WALKABLE),
            None,
        )
        mid_pt = p + uv * (ow / 2.0)
        if indoor is not None and not indoor.covers(Point(*(mid_pt + nv * 0.25))):
            nv = -nv

        connects = set(o.get('connects', []))
        room_kinds = [space_kind.get(r, 'secondary') for r in connects if r in space_kind]
        wet = bool(set(room_kinds) & WET_ROOMS) or ('bath' in oid or 'ensuite' in oid)
        is_covered_zone = bool(connects & {'covered_entry', 'verandah', 'car_porch'})
        is_west_lot_edge = o.get('wall_ref') == 'x=0.0'
        is_atrium_win = oid == 'sf_hall_atrium_window'
        headroom_above = (f * H + (H - 0.20)) - (z0 + zh)
        open_air_hood = (not is_covered_zone) and (not is_west_lot_edge) and (not is_atrium_win) and (headroom_above >= 0.22)
        grand = (not wet) and (not is_atrium_win) and zh >= 1.50

        def part(x: float, depth: float, z: float, sx: float, sy: float, sz: float,
                 mat: str, role: str = 'joinery', name: str | None = None):
            q = p + uv * x + nv * depth
            return k.node(k.cube, mat, (q[0], q[1], z), (sx, sy, sz), (0.0, 0.0, ang),
                          f, role, name=name, owner=oid)

        # A. Sculpted Limestone-Ivory Architectural Architrave Surround
        compact_pair = oid in ('drawing_east_window_1', 'drawing_east_window_2') and ow < 0.65
        modern_panoramic = oid == 'icu_east_window_1'
        surr_w = 0.054 if compact_pair else (0.086 if grand else 0.068)
        surr_d = 0.026 if is_west_lot_edge else (0.048 if grand else 0.038)
        ext_d = -t_half - surr_d / 2.0 + 0.004
        part(-surr_w / 2.0 + 0.008, ext_d, z0 + zh / 2.0, surr_w, surr_d, zh + surr_w * 0.35, 'bp2-window-stone')
        part(ow + surr_w / 2.0 - 0.008, ext_d, z0 + zh / 2.0, surr_w, surr_d, zh + surr_w * 0.35, 'bp2-window-stone')
        top_surr_h = min(surr_w, max(0.045, headroom_above - 0.02))
        part(ow / 2.0, ext_d, z0 + zh + top_surr_h / 2.0 - 0.006, ow + 2.0 * surr_w - 0.010, surr_d + 0.010, top_surr_h,
             'bp2-window-stone', name=f't9-win-{oid}-lintel')
        # Stepped inner travertine reveal bead
        part(0.013, -t_half - 0.012, z0 + zh / 2.0, 0.026, 0.024, zh, 'bp2-travertine')
        part(ow - 0.013, -t_half - 0.012, z0 + zh / 2.0, 0.026, 0.024, zh, 'bp2-travertine')
        part(ow / 2.0, -t_half - 0.012, z0 + zh - 0.013, ow, 0.024, 0.026, 'bp2-travertine')
        if grand and not is_west_lot_edge and not modern_panoramic and top_surr_h >= 0.07:
            part(ow / 2.0, ext_d - 0.009, z0 + zh + top_surr_h * 0.50, 0.13, surr_d + 0.022, top_surr_h + 0.032, 'bp2-window-stone')

        # B. Projecting Moulded Jodhpur-Sandstone Exterior Sill & Honed Interior Sill
        sill_proj = 0.045 if is_west_lot_edge else (0.072 if compact_pair else (0.112 if grand else 0.086))
        sill_ext = 0.055 if is_west_lot_edge else (0.056 if compact_pair else (0.105 if grand else 0.075))
        part(ow / 2.0, -t_half - sill_proj / 2.0 + 0.008, z0 - 0.030, ow + 2.0 * sill_ext, sill_proj + 0.018, 0.060, 'bp2-jodhpur-trim', 'sill')
        if not is_west_lot_edge:
            part(ow / 2.0, -t_half - sill_proj * 0.34, z0 - 0.076, ow + 2.0 * (sill_ext - 0.03), sill_proj * 0.64, 0.038, 'bp2-window-stone', 'sill')
            if grand and not modern_panoramic:
                for sx_c in (0.05, ow - 0.05):
                    part(sx_c, -t_half - 0.042, z0 - 0.125, 0.088, 0.078, 0.068, 'bp2-window-stone', 'sill')
        part(ow / 2.0, t_half - 0.030, z0 - 0.016, ow + 0.05, 0.10, 0.032, 'bp2-travertine', 'sill')

        # C. Glazing: Sleek 3-bay modern panoramic picture window for `icu_east_window_1`;
        #    Royal Modern-Heritage French-Casement glazing for remaining windows
        fw, fd = (0.042, 0.082) if modern_panoramic else (0.044, 0.076)
        fmat = 'bp2-window-bronze'
        part(fw / 2.0, 0.0, z0 + zh / 2.0, fw, fd, zh, fmat)
        part(ow - fw / 2.0, 0.0, z0 + zh / 2.0, fw, fd, zh, fmat)
        part(ow / 2.0, 0.0, z0 + zh - fw / 2.0, ow, fd, fw, fmat)
        part(ow / 2.0, 0.0, z0 + fw / 2.0, ow, fd, fw, fmat)
        glass_mat = 't9-frosted-glass' if wet else ('t9-clear-glass' if modern_panoramic else 'bp2-window-glass')
        part(ow / 2.0, 0.003, z0 + zh / 2.0, ow - 2.0 * fw + 0.008, 0.010, zh - 2.0 * fw + 0.008,
             glass_mat, 'glass', name=f't9-win-{oid}-glass')

        if modern_panoramic:
            # Iconic modern home 1 : 2 : 1 panoramic composition: wide unobstructed central picture glass
            # (50% width) flanked by two slender operable vertical casement bays (25% each) with slim
            # anodized bronze-charcoal mullions & brushed-brass interior lever handles (zero busy grids!)
            inner_h = zh - 2.0 * fw
            for m_frac, h_off in ((0.25, -0.030), (0.75, 0.030)):
                mx = fw + (ow - 2.0 * fw) * m_frac
                part(mx, 0.0, z0 + zh / 2.0, 0.032, fd * 0.90, inner_h, fmat, name=f't9-win-{oid}-mullion-{int(m_frac*100)}')
                # Delicate brushed-brass accent pinstripe on the interior vertical face
                part(mx, fd * 0.45 + 0.002, z0 + zh / 2.0, 0.005, 0.005, inner_h - 0.04, 'bp2-brass')
                # Slim brushed-brass vertical casement handle on flanking operable panes
                for side_d in (-0.045, 0.045):
                    pt_h = p + uv * (mx + h_off) + nv * side_d
                    _beam_owned(k, (pt_h[0], pt_h[1], z0 + zh * 0.44),
                                (pt_h[0], pt_h[1], z0 + zh * 0.44 + 0.16), 0.0055, 'bp2-brass', f, 'joinery', oid)
            # Crisp thin interior perimeter casing bead for a flush modern architectural shadow line
            part(ow / 2.0, t_half - 0.004, z0 + zh - 0.014, ow + 0.036, 0.018, 0.028, fmat)
            part(0.006, t_half - 0.004, z0 + zh / 2.0, 0.024, 0.018, zh, fmat)
            part(ow - 0.006, t_half - 0.004, z0 + zh / 2.0, 0.024, 0.018, zh, fmat)
        elif grand:
            transom_h = min(0.44, zh * 0.25)
            tz = z0 + zh - transom_h
            part(ow / 2.0, 0.0, tz, ow - 2.0 * fw, fd, 0.038, fmat)
            part(ow / 2.0, -fd / 2.0 - 0.002, tz, ow - 2.0 * fw - 0.02, 0.008, 0.011, 'bp2-brass')
            cols = max(1, min(6, int(round(ow / 0.82))))
            if ow >= 1.15 and cols < 2:
                cols = 2
            lower_h = tz - (z0 + fw)
            for i in range(1, cols):
                mx = ow * i / cols
                part(mx, 0.0, z0 + fw + lower_h / 2.0, 0.030, fd * 0.85, lower_h, fmat)
                part(mx, 0.0, tz + transom_h / 2.0 - fw / 2.0, 0.022, fd * 0.72, transom_h - fw, fmat)
            for frac in (0.35, 0.69):
                part(ow / 2.0, 0.0, z0 + fw + lower_h * frac, ow - 2.0 * fw, 0.022, 0.016, fmat)
            # Signature Bungalow Part 2 traditional diamond-lattice transom fretwork in brushed brass
            t_bot = tz + 0.020
            t_top = z0 + zh - fw - 0.004
            t_mid = (t_bot + t_top) / 2.0
            for i in range(cols):
                x_a = fw + (ow - 2.0 * fw) * (i / cols)
                x_b = fw + (ow - 2.0 * fw) * ((i + 1) / cols)
                x_m = (x_a + x_b) / 2.0
                for (u0_, v0_), (u1_, v1_) in (
                    ((x_a + 0.016, t_mid), (x_m, t_top)),
                    ((x_m, t_top), (x_b - 0.016, t_mid)),
                    ((x_b - 0.016, t_mid), (x_m, t_bot)),
                    ((x_m, t_bot), (x_a + 0.016, t_mid)),
                ):
                    pt0 = p + uv * u0_ - nv * 0.010
                    pt1 = p + uv * u1_ - nv * 0.010
                    _beam_owned(k, (pt0[0], pt0[1], v0_), (pt1[0], pt1[1], v1_), 0.006, 'bp2-brass', f, 'joinery', oid)
            hx = ow / 2.0 if cols % 2 == 0 else ow / cols
            for side_d in (-0.044, 0.044):
                pt_h = p + uv * max(0.08, hx - 0.024) + nv * side_d
                _beam_owned(k, (pt_h[0], pt_h[1], z0 + lower_h * 0.44),
                            (pt_h[0], pt_h[1], z0 + lower_h * 0.44 + 0.13), 0.0055, 'bp2-brass', f, 'joinery', oid)
        else:
            cols = max(1, min(4, int(round(ow / 0.85))))
            for i in range(1, cols):
                part(ow * i / cols, 0.0, z0 + zh / 2.0, 0.026, fd * 0.8, zh - 2.0 * fw, fmat)
            if zh >= 1.15:
                tz = z0 + zh - 0.34
                part(ow / 2.0, 0.0, tz, ow - 2.0 * fw, fd * 0.82, 0.030, fmat)
                part(ow / 2.0, -fd / 2.0 - 0.002, tz, ow - 2.0 * fw - 0.02, 0.007, 0.009, 'bp2-brass')
                part(ow / 2.0, 0.0, z0 + (tz - z0) * 0.5, ow - 2.0 * fw, 0.020, 0.016, fmat)

        # D. Sculpted Horizontal Cornice Hood / Chhajja with Warm Teak Soffit & Stepped Stone Corbels
        if open_air_hood:
            is_east_gully = o.get('wall_ref') == 'x=47.0'
            is_north_gully_recess = oid == 'drawing_north_window'
            hood_proj = 0.32 if is_north_gully_recess else (0.36 if is_east_gully else (0.50 if grand else 0.38))
            hood_ext = 0.18 if grand else 0.14
            hood_w = ow + 2.0 * hood_ext
            z_hood = z0 + zh + top_surr_h
            part(ow / 2.0, -t_half - hood_proj / 2.0 + 0.005, z_hood + 0.042, hood_w, hood_proj + 0.01, 0.084,
                 'bp2-window-stone', 'window-hood', name=f't9-hood-{oid}')
            part(ow / 2.0, -t_half - (hood_proj + 0.05) / 2.0 + 0.005, z_hood + 0.106, hood_w + 0.09, hood_proj + 0.06, 0.044,
                 'bp2-jodhpur-trim', 'window-hood')
            part(ow / 2.0, -t_half - (hood_proj + 0.022) / 2.0 + 0.005, z_hood + 0.080, hood_w + 0.03, hood_proj + 0.032, 0.013,
                 'bp2-window-bronze', 'window-hood')
            part(ow / 2.0, -t_half - (hood_proj - 0.06) / 2.0, z_hood - 0.006, hood_w - 0.12, hood_proj - 0.08, 0.018,
                 'bp2-soffit-wood', 'window-hood')
            corbel_w = 0.084 if grand else 0.068
            corbel_xs = [-hood_ext + 0.085, ow + hood_ext - 0.085]
            if ow >= 2.8:
                corbel_xs.append(ow / 2.0)
            for cx in corbel_xs:
                steps_spec = (
                    (hood_proj * 0.74, 0.068, z_hood - 0.034),
                    (hood_proj * 0.48, 0.072, z_hood - 0.104),
                    (hood_proj * 0.26, 0.076, z_hood - 0.178),
                ) if grand else (
                    (hood_proj * 0.68, 0.060, z_hood - 0.030),
                    (hood_proj * 0.36, 0.064, z_hood - 0.092),
                )
                for c_proj, c_h, c_z in steps_spec:
                    part(cx, -t_half - c_proj / 2.0 + 0.005, c_z, corbel_w, c_proj + 0.01, c_h, 'bp2-jodhpur-trim', 'window-hood')
        elif is_covered_zone and headroom_above >= 0.12:
            # Refined shallow limestone-and-Jodhpur cornice header under covered verandah / car porch
            z_hdr = z0 + zh + top_surr_h
            hdr_ext = 0.044 if compact_pair else 0.08
            part(ow / 2.0, -t_half - 0.065, z_hdr + 0.024, ow + 2.0 * surr_w + hdr_ext, 0.13, 0.048,
                 'bp2-jodhpur-trim', 'window-hood', name=f't9-hdr-{oid}')

        upgraded += 1

    # Add matching limestone surrounds & slim cornice crowns to exterior hinged terrace doors
    for o in building['openings']:
        oid = o['id']
        if oid not in ('ff_gallery_terrace_double_doors', 'sf_lobby_terrace_door', 'sf_stair_terrace_door'):
            continue
        w = hosts[o['wall_id']]
        a = np.array(w['a'], dtype=float) / 1000.0
        b_pt = np.array(w['b'], dtype=float) / 1000.0
        uv = (b_pt - a) / float(np.linalg.norm(b_pt - a))
        nv = np.array([-uv[1], uv[0]])
        p = a + uv * (o['offset'] / 1000.0)
        ow = o['width'] / 1000.0
        zh = o['height'] / 1000.0
        f = o['floor']
        z0 = f * H
        t_half = w['thickness'] / 2000.0
        ang = math.atan2(uv[1], uv[0])
        indoor = next(
            (space_poly[r] for r in list(o.get('connects', [])) + list(w['rooms'])
             if r in space_poly and space_kind.get(r) not in OUTDOOR and space_kind.get(r) not in NON_WALKABLE),
            None,
        )
        mid_pt = p + uv * (ow / 2.0)
        if indoor is not None and not indoor.covers(Point(*(mid_pt + nv * 0.25))):
            nv = -nv

        def dp(u: float, depth: float, z: float, sx: float, sy: float, sz: float, mat: str, role: str = 'joinery'):
            q = p + uv * u + nv * depth
            k.node(k.cube, mat, (q[0], q[1], z), (sx, sy, sz), (0.0, 0.0, ang), f, role, owner=oid)

        sw, sd = 0.082, 0.044
        ed = -t_half - sd / 2.0 + 0.004
        dp(-sw / 2.0 + 0.006, ed, z0 + zh / 2.0, sw, sd, zh, 'bp2-window-stone')
        dp(ow + sw / 2.0 - 0.006, ed, z0 + zh / 2.0, sw, sd, zh, 'bp2-window-stone')
        dp(ow / 2.0, ed, z0 + zh + sw / 2.0 - 0.006, ow + 2.0 * sw, sd + 0.01, sw, 'bp2-window-stone')
        dp(ow / 2.0, -t_half - 0.14, z0 + zh + sw + 0.028, ow + 2.0 * sw + 0.14, 0.28, 0.056, 'bp2-jodhpur-trim', 'window-hood')

    return upgraded


# ---------------------------------------------------------------------------
# Main Tirumala 9 Scene Builder
# ---------------------------------------------------------------------------

def make_tirumala_9_scene(building: dict, report: dict, base_scene_builder) -> dict:
    """Build the complete Tirumala 9 3D scene from Tirumala 7's verified base."""
    scene = make_tirumala_7_scene(building, report, base_scene_builder)
    H = scene['floor_height']

    if isinstance(scene.get('context'), dict):
        scene['context']['project_id'] = 'tirumala-9'

    # 1. Register Bungalow Part 2 & Tirumala 9 materials
    register_bp2_verandah_materials(scene['materials'])
    for mk, mspec in T9_MATERIALS.items():
        scene['materials'][mk] = dict(mspec)

    # Harmonize core exterior stucco, frame, roof, travertine & terrace materials to Bungalow Part 2 ivory/stone
    scene['materials']['wall'].update({'color': '#f4f1ea', 'roughness': 0.88, 'texture': 'plaster', 'kind': 'render', 'seed': 23})
    if 'ceiling' in scene['materials']:
        scene['materials']['ceiling'].update({'color': '#faf8f3', 'roughness': 0.92})
    if 'frame' in scene['materials']:
        scene['materials']['frame'].update({'color': '#2f3338', 'roughness': 0.34, 'metallic': 0.40})
    scene['materials']['travertine_warm'].update({'color': '#e6dfd2', 'roughness': 0.42})
    scene['materials']['terrace_grey_paver'] = dict(scene['materials']['bp2-veranda-stone'])

    # Retint raised plinth, terrace pavers, staircase treads (warm light-brown Jodhpuri sandstone),
    # and fix Tirumala 7's translucent mattresses/rugs
    for n in scene['nodes']:
        nid = str(n.get('id', ''))
        role = n.get('role', '')
        owner = str(n.get('owner', ''))
        if nid in ('t7-house-plinth', 't7-porch-plinth'):
            n['material'] = 'bp2-plinth-stone'
        elif nid in ('u-terrace-pavers', 's-terrace-pavers', 'outside_gully/floor'):
            n['material'] = 'bp2-veranda-stone'
        elif role == 'stair' and n.get('material') in ('cladding_fluted_teak', 'travertine_warm', 'smoked-oak'):
            n['material'] = 'bp2-jodhpur-stone'
        elif nid.endswith('/mattress') or ('bed' in owner and role == 'furniture' and n.get('material') == 'curtain_sheer_ivory'):
            n['material'] = 't9-bed-linen'
        elif nid in ('living/area-rug', 's_office_tv_hall/lounge-rug'):
            n['material'] = 'bp2-rug'
        elif nid in ('f1-top-rail-0', 'f1-top-rail-1', 'f1-top-rail-2', 'f1-top-rail-3', 'f1-top-rail-4') or nid.startswith(('f1-top-rail-', 'f2-top-rail-')):
            n['material'] = 'bp2-charcoal'
        elif nid.startswith(('f1-coping-', 'f2-coping-', 'f2-top-roof-coping')):
            n['material'] = 'bp2-jodhpur-trim'
        elif nid.startswith(('f1-glass-guard-', 'f2-glass-guard-')):
            n['material'] = 't9-clear-glass'
        elif nid.startswith('t7-boundary-') and role == 'coping':
            n['material'] = 'bp2-jodhpur-trim'
        elif nid.startswith(('t7-ne-corner-pier', 't7-east-gate-pier', 't7-east-sliding-south-pier', 'north-car-gate-west-pier')) and role == 'wall':
            n['material'] = 'bp2-window-stone'
        elif nid in ('verandah/porch-step', 'verandah/east-coping', 'east-arrival-step-1', 'east-arrival-step-2', 'east-arrival-step-3', 'east_setback/porch-step'):
            n['material'] = 'bp2-step-stone'
        elif nid in ('east-vehicle-ramp', 'north-vehicle-ramp'):
            n['material'] = 'bp2-step-stone'

    # 2. Strip replaced Tirumala 7 items cleanly:
    #    - Old Home ICU west-wall TV & equipment cart (rebuilt neatly on the new 40% opaque west wall & south bedside!)
    #    - Old Home ICU companion recliner & sheer north curtain blocking the 75% verandah slider
    #    - Old north verandah opaque wood louver fence (replaced by open colonnaded Bungalow Part 2 front + central steps!)
    #    - Old verandah furniture layout & car porch sparse slats (rebuilt minimal: ONLY 2 chairs + 1 jhoola!)
    #    - Old boxy first/second floor terrace lounge blocks (replaced with airy Bungalow Part 2 louvered pavilions!)
    #    - Old separate living/foyer floor borders (replaced with one unified Drawing–Living–Foyer border inlay!)
    #    - Old solid-back Living Hall sofa, coffee table, rug, Drawing Room sofa, coffee table & y=2.0 north curtain
    drop_id_prefixes = (
        'home_icu/bed-',
        'home_icu/mattress',
        'home_icu/headboard',
        'home_icu/duvet',
        'home_icu/pillows',
        'home_icu/tv-55in',
        'home_icu/equipment-cart',
        'home_icu/patient-monitor',
        'home_icu/companion-recliner',
        'home_icu/north-curtain',
        't7-boundary-north-verandah',
        't7-boundary-west-n',
        'caregiver/bed-',
        'caregiver/mattress',
        'caregiver/headboard',
        'caregiver/duvet',
        'caregiver/pillows',
        'verandah/north-lawn-',
        'verandah/lawn-stepping-pad-',
        'verandah/lounge-rug',
        'car_porch/soffit-slat-',
        'car_porch/soffit-led-',
        'u_large_terrace/chair-',
        'u_large_terrace/side-table',
        's_open_terrace/lounge-',
        'living/sofa-',
        'living/coffee-table-',
        'living/area-rug',
        'drawing_room/sofa-',
        'drawing_room/coffee-table',
        'drawing_room/north-curtain',
        'g-living-border',
        'g-foyer-border',
        's-rooflight-curb-coping',
    )
    drop_owners = {
        't7-boundary-north-verandah',
        't7-boundary-west-n',
        'verandah/jhoola',
        'verandah/lounge-chair-1',
        'verandah/lounge-chair-2',
        'verandah/coffee-table',
        'verandah/door-planter-east',
        'verandah/lawn-planter-east',
        'verandah/lawn-planter-west',
        'covered_entry/bench',
        'covered_entry/door-planter-west',
        'verandah/lights',
        'home_icu/north-curtain',
        'drawing_room/north-curtain',
        'icu_west_slider',
        'icu_north_slider',
        'icu_north_fixed_glazing_west',
        'icu_north_fixed_glazing_east',
    }
    scene['nodes'][:] = [
        n for n in scene['nodes']
        if not str(n.get('id', '')).startswith(drop_id_prefixes)
        and str(n.get('owner', '')) not in drop_owners
    ]

    # Purge stale colliders, furniture records & duplicated legacy verandah lights from stripped Tirumala 7 items
    drop_furn_ids = {
        'home_icu/bed',
        'home_icu/icu-bed',
        'home_icu/icu-tv-55in',
        'home_icu/large-tv',
        'home_icu/icu-equipment',
        'home_icu/icu-companion-chair',
        'home_icu/reclining-bed',
        'home_icu/care-chair-left',
        'home_icu/care-chair-right',
        'home_icu/equipment-table',
        'home_icu/care-cupboard',
        'living_hall/sofa',
        'living_hall/coffee-table',
        'living_hall/lounge-chair',
        'living_hall/floor-lamp',
        'drawing_room/sofa',
        'drawing_room/coffee-table',
        'drawing_room/drawing-sofa',
        'drawing_room/floor-lamp',
        'caregiver/single-bed',
        'u_large_terrace/terrace-seating',
        's_open_terrace/terrace-seating',
        'verandah/jhoola',
        'verandah/lounge-chair-1',
        'verandah/lounge-chair-2',
        'verandah/coffee-table',
        'verandah/door-planter-east',
        'verandah/lawn-planter-east',
        'verandah/lawn-planter-west',
        'covered_entry/entry-bench',
        'covered_entry/door-planter-west',
    }
    scene['colliders'][:] = [c for c in scene.get('colliders', []) if c.get('id') not in drop_furn_ids]
    scene['furniture'][:] = [f for f in scene.get('furniture', []) if f.get('id') not in drop_furn_ids]
    scene['lights'][:] = [
        l for l in scene.get('lights', [])
        if not (
            l.get('color') in ('#ffdfa6', '#ffdfa8')
            and l.get('position', [0, 0, 0])[0] >= 9.60
            and 3.20 <= l.get('position', [0, 0, 0])[1] <= 10.00
            and 1.40 <= l.get('position', [0, 0, 0])[2] <= 2.85
        )
    ]

    # Also drop Tirumala 7's old verandah white patch pier AND the 2 orphaned 1.0 m legacy pull bars
    # left behind by `scene.py`'s auto-generated main_double_doors (whose owner == node id!)
    scene['nodes'][:] = [
        n for n in scene['nodes']
        if not (n.get('owner') == 'verandah' and n.get('role') == 'wall-panel')
        and not (
            n.get('floor') == 0
            and n.get('role') == 'door'
            and n.get('owner') == n.get('id')
            and n.get('material') == 'frame'
            and n['scale'][2] >= 0.70
        )
    ]

    k = SceneKit(random.Random(909))

    # -----------------------------------------------------------------------
    # A. Interconnected Ultra-Clear Modern Sliding Glass Doors (Openable!)
    # -----------------------------------------------------------------------
    # 1. Home ICU <-> Living Hall (`icu_west_slider`, x=24.0', y=17.80..23.80' = 6.00' = 40.0% of 15')
    #    North 60.0% starting from verandah corner (y=9.00..17.80', + 0.20' south jamb bearing = 9.00')
    #    is an expansive SOLID OPAQUE TV FEATURE WALL hosting the centered 55" OLED TV!
    #    Wall centerline Y_scene = (50 - 24) * 0.3048 = 7.9248 m.
    #    3 sleek wide clear glass panels (pw=0.599 m) ride on the LIVING-HALL (west, +Y, track_sign=+1.0)
    #    face and slide north (park_dir=+1.0) onto the living-hall side of the opaque wall —
    #    100% of the 6'0" aperture opens clear, ZERO interference with the ICU-side 55" TV, AND
    #    `park_limit = 7.420 m` (y=15.66') leaves 1.115 m clearance to `main_double_doors`'s 90 deg swing!
    iw_sx0 = (40.0 - ICU_WEST_SLIDER_SPAN_FT[1]) * 0.3048   # 4.9378 m (1 mm inside south wall y=24' face)
    iw_sx1 = (40.0 - ICU_WEST_SLIDER_SPAN_FT[0]) * 0.3048   # 6.7666 m
    iw_y_wall = (50.0 - 24.0) * 0.3048                       # 7.9248 m
    iw_info = _build_bypass_4panel_glass_slider(
        k, scene, 'icu_west_slider',
        wall_axis='y', wall_coord=iw_y_wall,
        span0=iw_sx0, span1=iw_sx1,
        height=SLIDER_HEIGHT_MM / 1000.0,
        track_sign=1.0, park_dir=1.0,
        park_limit=7.420,  # y=15.66': stacks all 3 wide panels (pw=0.599 m) past iw_sx1 & 1.115 m clear of main entry leaf!
        wall_thickness=0.12, floor=0, z_base=0.0,
        exterior_trim_sign=None,
        n_panels=ICU_WEST_SLIDER_PANELS,
    )

    # 2. Home ICU <-> Verandah (`icu_north_slider`, y=9.0', x=24.65..35.90' = 11.25' = 75.0% of 15')
    #    Wall centerline X_scene = (40 - 9) * 0.3048 = 9.4488 m; Home ICU is at -X (track_sign = -1.0)
    #    Solid east pier x=35.90..39.0' -> -Y side (park_dir = -1.0); east wall inner face Y = 3.4128 m
    in_sy0 = (50.0 - ICU_NORTH_SLIDER_SPAN_FT[1]) * 0.3048  # 4.2977 m
    in_sy1 = (50.0 - ICU_NORTH_SLIDER_SPAN_FT[0]) * 0.3048  # 7.7267 m
    in_x_wall = (40.0 - 9.0) * 0.3048                        # 9.4488 m
    in_info = _build_bypass_4panel_glass_slider(
        k, scene, 'icu_north_slider',
        wall_axis='x', wall_coord=in_x_wall,
        span0=in_sy0, span1=in_sy1,
        height=SLIDER_HEIGHT_MM / 1000.0,
        track_sign=-1.0, park_dir=-1.0,
        park_limit=(50.0 - 39.0) * 0.3048 + 0.060 + 0.016,  # 3.4288 m (16 mm clear of east wall inner plaster!)
        wall_thickness=0.12, floor=0, z_base=0.0,
        exterior_trim_sign=1.0,
    )

    # Align decorative warm-teak & brass transom over `main_double_doors` (2.25..2.55 m) so main entrance
    # and the adjacent 75% verandah sliding glass door share one grand unified 2.55 m horizontal datum!
    # Built as a hollow 4-bar charcoal surround so the glazed brass-diamond transom is crisp and visible!
    md_s0, md_s1 = 8.047, 9.754
    tf_lo, tf_hi = in_x_wall - 0.075, in_x_wall + 0.115
    k.rect((tf_lo, md_s0 - 0.075, 2.25, tf_hi, md_s0 + 0.052, 2.635),
           'bp2-charcoal', 0, 'door-portal', name='t9-main-door-transom-frame', owner='t9/main-door-transom')
    k.rect((tf_lo, md_s1 - 0.052, 2.25, tf_hi, md_s1 + 0.075, 2.635),
           'bp2-charcoal', 0, 'door-portal', owner='t9/main-door-transom')
    k.rect((tf_lo, md_s0 - 0.075, 2.25, tf_hi, md_s1 + 0.075, 2.312),
           'bp2-charcoal', 0, 'door-portal', owner='t9/main-door-transom')
    k.rect((tf_lo, md_s0 - 0.075, 2.558, tf_hi, md_s1 + 0.075, 2.635),
           'bp2-charcoal', 0, 'door-portal', owner='t9/main-door-transom')
    # Dark teak recessed panel backdrop behind brass diamond fretwork on BOTH exterior & interior faces!
    k.rect((in_x_wall + 0.062, md_s0 + 0.050, 2.312, in_x_wall + 0.076, md_s1 - 0.050, 2.558),
           'bp2-teak-dark', 0, 'door-portal', name='t9-main-door-transom-glass', owner='t9/main-door-transom')
    k.rect((in_x_wall + 0.076, md_s0 + 0.050, 2.312, in_x_wall + 0.084, md_s1 - 0.050, 2.558),
           'bp2-window-glass', 0, 'door-portal', owner='t9/main-door-transom')
    k.rect((in_x_wall - 0.068, md_s0 + 0.050, 2.312, in_x_wall - 0.058, md_s1 - 0.050, 2.558),
           'bp2-teak-dark', 0, 'door-portal', owner='t9/main-door-transom')
    # Delicate brass diamond grille in the main door transom echoing Bungalow Part 2's royal windows
    n_td = 4
    td_span = (md_s1 - md_s0) - 0.104
    for di in range(n_td):
        ya = md_s0 + 0.052 + td_span * (di / n_td)
        yb = md_s0 + 0.052 + td_span * ((di + 1) / n_td)
        ym = 0.5 * (ya + yb)
        if di > 0:
            k.rect((in_x_wall + 0.074, ya - 0.011, 2.312, in_x_wall + 0.100, ya + 0.011, 2.558),
                   'bp2-charcoal', 0, 'door-portal', owner='t9/main-door-transom')
            k.rect((in_x_wall - 0.076, ya - 0.011, 2.312, in_x_wall - 0.058, ya + 0.011, 2.558),
                   'bp2-charcoal', 0, 'door-portal', owner='t9/main-door-transom')
        for (y_a, z_a), (y_b, z_b) in (
            ((ya + 0.015, 2.435), (ym, 2.544)),
            ((ym, 2.544), (yb - 0.015, 2.435)),
            ((yb - 0.015, 2.435), (ym, 2.326)),
            ((ym, 2.326), (ya + 0.015, 2.435)),
        ):
            _beam_owned(k, (in_x_wall + 0.094, y_a, z_a), (in_x_wall + 0.094, y_b, z_b),
                        0.0065, 'bp2-brass', 0, 'door-portal', 't9/main-door-transom')
            _beam_owned(k, (in_x_wall - 0.072, y_a, z_a), (in_x_wall - 0.072, y_b, z_b),
                        0.0060, 'bp2-brass', 0, 'door-portal', 't9/main-door-transom')
    k.rect((in_x_wall + 0.06, md_s0 - 0.14, 2.635, in_x_wall + 0.145, md_s1 + 0.14, 2.675),
           'bp2-jodhpur-trim', 0, 'door-portal', name='t9-main-door-crown', owner='t9/main-door-transom')

    # Upper terrace sliders (3-panel clear telescoping glass with door_motion)
    _upgrade_upper_terrace_sliders(k, scene, building, H)

    # -----------------------------------------------------------------------
    # A2. Elevated, Complete Boutique Home ICU Suite (15' x 15', x=24..39', y=9..24')
    # -----------------------------------------------------------------------
    icu_room = {'id': 'home_icu', 'floor': 0}

    # 1. Architectural perimeter floor border inlay & recessed warm LED tray ceiling cove
    icu_border_outer = box(*box_m(24.75, 9.85, 38.30, 23.25))
    k.poly_mesh(
        icu_border_outer.difference(icu_border_outer.buffer(-0.056, join_style=2)),
        0.001, 0.004, 'border_inlay_charcoal', 0, 'finish', 'home_icu/floor-border', 'home_icu',
    )
    ic_x0, ic_y0, ic_x1, ic_y1 = box_m(24.30, 9.35, 38.70, 23.65)
    ic_tray_outer = box(ic_x0, ic_y0, ic_x1, ic_y1)
    ic_tray_inner = box(ic_x0 + 0.42, ic_y0 + 0.42, ic_x1 - 0.42, ic_y1 - 0.42)
    k.poly_mesh(ic_tray_outer.difference(ic_tray_inner), 2.86, 2.98, 'bp2-wall-ivory', 0, 'ceiling',
                'home_icu/ceiling-tray', 'home_icu/ceiling')
    k.poly_mesh(
        ic_tray_inner.buffer(0.014, join_style=2).difference(ic_tray_inner),
        2.852, 2.864, 'bp2-brass', 0, 'ceiling', 'home_icu/ceiling-brass', 'home_icu/ceiling',
    )
    k.poly_mesh(
        ic_tray_inner.buffer(0.036, join_style=2).difference(ic_tray_inner.buffer(0.014, join_style=2)),
        2.885, 2.905, 'cove_led_warm', 0, 'cove', 'home_icu/ceiling-cove-led', 'home_icu/ceiling',
    )

    # 2. Grand 60% Opaque West TV Feature Wall (x=24.0', y=9.00..17.80', tv_xm = 8.0777 m = y=13.50'!)
    #    Centered EXACTLY between glass door edge (X=6.7666 m) and verandah wall inner plaster (X=9.3888 m)
    #    -> IDENTICAL 0.451 m (17.8") left & right feature-wall margins!
    north_wall_inner_x = in_x_wall - 0.060       # 9.3888 m (verandah wall inner plaster face)
    tv_xm = 0.5 * (iw_sx1 + north_wall_inner_x)  # 8.0777 m (y=13.50' — exact equal left/right margins!)
    tv_y_face = iw_y_wall - 0.064                # 7.8608 m (proud of ICU interior plaster face)
    tv_half_w = 0.62                             # 1.24 m (55" OLED TV)
    tv_panel_hw = 0.86                           # 1.72 m architectural feature wall: 451.1 mm left == 451.1 mm right!

    # Warm teak base backing panel + soft recessed perimeter 3000K halo LED strip
    k.rect((tv_xm - tv_panel_hw, tv_y_face - 0.022, 0.62, tv_xm + tv_panel_hw, tv_y_face, 2.48),
           'cladding_fluted_teak', 0, 'wall-panel', 'home_icu/tv-55in-panel', 'home_icu')
    k.rect((tv_xm - tv_panel_hw + 0.02, tv_y_face - 0.018, 0.60, tv_xm + tv_panel_hw - 0.02, tv_y_face, 0.62),
           'cove_led_warm', 0, 'cove', 'home_icu/tv-55in-halo', 'home_icu')
    k.rect((tv_xm - tv_panel_hw + 0.02, tv_y_face - 0.018, 2.48, tv_xm + tv_panel_hw - 0.02, tv_y_face, 2.50),
           'cove_led_warm', 0, 'cove', 'home_icu/tv-55in-halo-top', 'home_icu')
    # Honed warm-travertine central architectural slab framed by vertical brushed-brass edge trims
    stone_hw = 0.66
    k.rect((tv_xm - stone_hw, tv_y_face - 0.036, 0.72, tv_xm + stone_hw, tv_y_face - 0.022, 2.38),
           'bp2-travertine', 0, 'wall-panel', 'home_icu/tv-55in-stone', 'home_icu')
    for s_sgn in (-1.0, 1.0):
        bx_trim = tv_xm + s_sgn * (stone_hw + 0.008)
        k.rect((bx_trim - 0.008, tv_y_face - 0.040, 0.64, bx_trim + 0.008, tv_y_face - 0.020, 2.46),
               'bp2-brass', 0, 'detail', owner='home_icu/tv-wall')
        # Rhythmic 3D vertical teak fluted slats on flanking wing panels
        for si in range(4):
            sx_slat = tv_xm + s_sgn * (stone_hw + 0.044 + si * 0.042)
            k.rect((sx_slat - 0.012, tv_y_face - 0.038, 0.64, sx_slat + 0.012, tv_y_face - 0.022, 2.46),
                   'bp2-teak', 0, 'wall-panel', owner='home_icu/tv-wall')
    # Crisp 55" OLED TV + slim matte-charcoal architectural soundbar
    k.rect((tv_xm - tv_half_w - 0.015, tv_y_face - 0.068, 1.045, tv_xm + tv_half_w + 0.015, tv_y_face - 0.038, 1.795),
           'gola_matte_black', 0, 'detail', 'home_icu/tv-55in-bezel', 'home_icu')
    k.rect((tv_xm - tv_half_w, tv_y_face - 0.076, 1.06, tv_xm + tv_half_w, tv_y_face - 0.068, 1.78),
           'tv_oled_screen', 0, 'furniture', 'home_icu/tv-55in', 'home_icu')
    k.rect((tv_xm - 0.44, tv_y_face - 0.088, 0.90, tv_xm + 0.44, tv_y_face - 0.038, 0.955),
           'bp2-charcoal', 0, 'detail', 'home_icu/tv-soundbar', 'home_icu/tv-wall')
    # Wide floating warm-teak & honed-marble media console with 3 brass drawer pulls + warm under-glow + styling
    con_hw = 0.84
    k.rect((tv_xm - con_hw, tv_y_face - 0.27, 0.28, tv_xm + con_hw, tv_y_face, 0.50),
           'bp2-teak', 0, 'furniture', 'home_icu/tv-55in-console', 'home_icu')
    k.rect((tv_xm - con_hw, tv_y_face - 0.275, 0.50, tv_xm + con_hw, tv_y_face, 0.528),
           'dining_marble_top', 0, 'furniture', 'home_icu/tv-55in-console-top', 'home_icu')
    k.rect((tv_xm - con_hw + 0.06, tv_y_face - 0.20, 0.265, tv_xm + con_hw - 0.06, tv_y_face - 0.02, 0.28),
           'cove_led_warm', 0, 'cove', owner='home_icu/tv-wall')
    for di_x in (-0.54, 0.0, 0.54):
        k.rect((tv_xm + di_x - 0.09, tv_y_face - 0.284, 0.415, tv_xm + di_x + 0.09, tv_y_face - 0.270, 0.428),
               'bp2-brass', 0, 'detail', owner='home_icu/tv-wall')
    for sep_x in (-0.28, 0.28):
        k.rect((tv_xm + sep_x - 0.004, tv_y_face - 0.273, 0.295, tv_xm + sep_x + 0.004, tv_y_face - 0.268, 0.495),
               'bp2-teak-dark', 0, 'detail', owner='home_icu/tv-wall')
    # Minimal console decor: sculpted ceramic bowl, brushed-brass bud vase & stacked linen art books
    _lathe(k, (tv_xm - 0.56, tv_y_face - 0.14, 0.528),
           [[0.0, 0.0], [0.048, 0.0], [0.095, 0.036], [0.102, 0.052], [0.088, 0.055], [0.045, 0.015], [0.001, 0.012]],
           'bp2-ceramic', floor=0, role='detail', owner='home_icu/tv-wall')
    _lathe(k, (tv_xm + 0.60, tv_y_face - 0.14, 0.528),
           [[0.0, 0.0], [0.030, 0.0], [0.048, 0.07], [0.038, 0.145], [0.020, 0.185], [0.001, 0.185]],
           'bp2-brass', floor=0, role='detail', owner='home_icu/tv-wall')
    k.rect((tv_xm + 0.26, tv_y_face - 0.21, 0.528, tv_xm + 0.46, tv_y_face - 0.07, 0.552),
           'bp2-cushion-sage', 0, 'detail', owner='home_icu/tv-wall')
    k.rect((tv_xm + 0.28, tv_y_face - 0.20, 0.552, tv_xm + 0.44, tv_y_face - 0.08, 0.574),
           'bp2-cushion-sand', 0, 'detail', owner='home_icu/tv-wall')
    k.furnishing('icu-tv-55in', icu_room, box(tv_xm - con_hw, tv_y_face - 0.275, tv_xm + con_hw, tv_y_face))

    # 3. Plush Woven Warm-Sand Under-Bed Area Rug (anchors bed & both nightstands; clears icu_north_slider track!)
    ir_x0, ir_y0, ir_x1, ir_y1 = box_m(29.60, 9.85, 38.40, 17.85)
    k.rect((ir_x0, ir_y0, 0.004, ir_x1, ir_y1, 0.014), 'bp2-rug', 0, 'rug', 'home_icu/area-rug', 'home_icu')

    # 4. Bespoke Luxury Upholstered Home ICU Bed (4.5' x 7.3', x=30.90..38.20', y=11.25..15.75', center y=13.50'!)
    #    Shifted LEFT (south, toward living room) from prior 10.75..14.75' so it aligns DEAD-CENTER opposite the
    #    60%-wall 55" OLED TV (tv_xm == 8.0777 m) and gains generous 1.67 ft clearance from icu_north_slider!
    bed_yc_ft = 40.0 - tv_xm / 0.3048  # exact 13.50'
    bed_x0_ft, bed_x1_ft = 30.90, 38.20
    bed_y0_ft, bed_y1_ft = bed_yc_ft - 2.25, bed_yc_ft + 2.25
    bbx0, bby0, bbx1, bby1 = box_m(bed_x0_ft, bed_y0_ft, bed_x1_ft, bed_y1_ft)
    bb_cx = 0.5 * (bbx0 + bbx1)  # exact tv_xm = 8.0777 m
    bb_cy = 0.5 * (bby0 + bby1)
    bb_w = bbx1 - bbx0           # 1.372 m wide (4.5' luxury comfort-care bed)
    bb_l = bby1 - bby0           # 2.225 m long (7.3')

    # Recessed floating dark-teak shadow plinth + warm 3000K under-bed nightlight cove glow
    k.rect((bbx0 + 0.08, bby0 + 0.08, 0.014, bbx1 - 0.08, bby1 - 0.08, 0.115),
           'bp2-teak-dark', 0, 'furniture', 'home_icu/bed-plinth', 'home_icu/bed')
    k.rect((bbx0 + 0.06, bby0 + 0.06, 0.018, bbx1 - 0.06, bby1 - 0.06, 0.042),
           'cove_led_warm', 0, 'cove', 'home_icu/bed-under-led', 'home_icu')
    # Solid warm-teak rounded perimeter platform bed frame + brushed-brass inlay reveal line
    k.rect((bbx0, bby0, 0.115, bbx1, bby1, 0.32), 'bp2-teak', 0, 'furniture', 'home_icu/bed-base', 'home_icu')
    k.rect((bbx0 - 0.004, bby0 - 0.004, 0.295, bbx1 + 0.004, bby1 + 0.004, 0.312),
           'bp2-brass', 0, 'detail', owner='home_icu/bed')
    # Subtle brass-and-teak corner ferrule feet peeking cleanly beneath the chamfered frame
    for fx_b in (bbx0 + 0.09, bbx1 - 0.09):
        for fy_b in (bby0 + 0.10, bby1 - 0.10):
            k.node(k.cyl, 'bp2-brass', (fx_b, fy_b, 0.060), (0.024, 0.024, 0.092), floor=0, role='detail', owner='home_icu/bed')
    # Sculpted vertical-channeled upholstered bouclé headboard in solid teak border + brass edge pinstripe
    hb_y0, hb_y1 = bby0, bby0 + 0.13
    k.rect((bbx0 - 0.045, hb_y0, 0.115, bbx1 + 0.045, hb_y0 + 0.055, 1.18),
           'bp2-teak', 0, 'furniture', 'home_icu/headboard', 'home_icu')
    k.rect((bbx0 - 0.048, hb_y0 + 0.042, 1.155, bbx1 + 0.048, hb_y1 - 0.015, 1.185),
           'bp2-brass', 0, 'detail', owner='home_icu/bed')
    for hb_side_x in (bbx0 - 0.028, bbx1 + 0.028):
        k.rect((hb_side_x - 0.018, hb_y0, 0.115, hb_side_x + 0.018, hb_y1 - 0.012, 1.18),
               'bp2-teak', 0, 'furniture', owner='home_icu/bed')
    n_chan = 5
    chan_w = (bb_w - 0.012) / n_chan
    for ci_h in range(n_chan):
        ch_x = bbx0 + 0.006 + (ci_h + 0.5) * chan_w
        _rbox(k, (ch_x, hb_y0 + 0.088, 0.72), (chan_w - 0.008, 0.075, 0.85),
              'bp2-cushion-ivory', floor=0, role='furniture', r=0.026, owner='home_icu/bed')
    # Thick opaque warm-ivory cotton mattress (canonical `home_icu/mattress` uses `t9-bed-linen`)
    k.rect((bbx0 + 0.04, bby0 + 0.135, 0.32, bbx1 - 0.04, bby1 - 0.045, 0.545),
           't9-bed-linen', 0, 'furniture', 'home_icu/mattress', 'home_icu')
    _rbox(k, (bb_cx, 0.5 * (bby0 + 0.135 + bby1 - 0.045), 0.445), (bb_w - 0.06, bb_l - 0.16, 0.225),
          't9-bed-linen', floor=0, role='furniture', r=0.038, owner='home_icu/bed')
    # Plush layered taupe-sand duvet + crisp turned-down ivory top sheet cuff + terracotta knit foot throw!
    k.rect((bbx0 + 0.018, bby0 + 0.64, 0.545, bbx1 - 0.018, bby1 - 0.02, 0.605),
           'bp2-cushion-sand', 0, 'furniture', 'home_icu/duvet', 'home_icu')
    _rbox(k, (bb_cx, 0.5 * (bby0 + 0.65 + bby1 - 0.025), 0.578), (bb_w - 0.02, bb_l - 0.66, 0.072),
          'bp2-cushion-sand', floor=0, role='furniture', r=0.032, owner='home_icu/bed')
    # Crisp folded ivory linen sheet turn-down lip
    _rbox(k, (bb_cx, bby0 + 0.62, 0.580), (bb_w - 0.03, 0.15, 0.068),
          't9-bed-linen', floor=0, role='furniture', r=0.028, owner='home_icu/bed')
    # Warm terracotta woven foot-throw runner (echoes the Living Hall dual-sided sofa!)
    _rbox(k, (bb_cx, bby1 - 0.34, 0.614), (bb_w + 0.02, 0.46, 0.034),
          'sofa_terracotta_velvet', floor=0, role='furniture', r=0.015, owner='home_icu/bed')
    for dr_x in (bbx0 - 0.008, bbx1 + 0.008):
        k.rect((dr_x - 0.010, bby1 - 0.56, 0.34, dr_x + 0.010, bby1 - 0.12, 0.605),
               'sofa_terracotta_velvet', 0, 'furniture', owner='home_icu/bed')
    # Layered plump pillows: 2 ivory sleeping pillows + 2 angled sage/sand decorative cushions
    k.rect((bb_cx - 0.48, bby0 + 0.18, 0.545, bb_cx + 0.48, bby0 + 0.42, 0.66),
           'bp2-cushion-ivory', 0, 'furniture', 'home_icu/pillows', 'home_icu')
    for px_off in (-0.31, 0.31):
        _rbox(k, (bb_cx + px_off, bby0 + 0.27, 0.625), (0.55, 0.28, 0.145),
              't9-bed-linen', floor=0, role='furniture', r=0.055, owner='home_icu/bed')
    for px_off, pmat in ((-0.26, 'bp2-cushion-sage'), (0.26, 'bp2-cushion-sand')):
        _rbox(k, (bb_cx + px_off, bby0 + 0.44, 0.655), (0.40, 0.15, 0.26),
              pmat, floor=0, role='furniture', r=0.048, owner='home_icu/bed')
    _rbox(k, (bb_cx, bby0 + 0.54, 0.625), (0.36, 0.12, 0.19),
          'sofa_terracotta_velvet', floor=0, role='furniture', r=0.042, owner='home_icu/bed')
    # Refined slim brushed-brass & teak hinged wellness assist grip rails along upper bedside
    for rs_sgn in (-1.0, 1.0):
        rx_rail = bb_cx + rs_sgn * (bb_w / 2.0 + 0.016)
        _beam_owned(k, (rx_rail, bby0 + 0.34, 0.69), (rx_rail, bby0 + 0.96, 0.69),
                    0.010, 'bp2-brass', 0, 'detail', 'home_icu/bed')
        for ry_post in (bby0 + 0.36, bby0 + 0.94):
            _beam_owned(k, (rx_rail, ry_post, 0.31), (rx_rail, ry_post, 0.69),
                        0.008, 'bp2-brass', 0, 'detail', 'home_icu/bed')
    k.furnishing('bed', icu_room, box(bbx0 - 0.03, bby0, bbx1 + 0.03, bby1))

    # 5. North Fluted-Teak & Marble Bedside Nightstand + Glowing Ceramic/Brass Table Lamp
    #    (strictly inside y=9.88..11.00', clearing parked icu_north_slider handle at y=9.62' by 78 mm!)
    nnx0, nny0, nnx1, nny1 = box_m(36.85, 9.88, 38.22, 11.00)
    nn_cx, nn_cy = 0.5 * (nnx0 + nnx1), 0.5 * (nny0 + nny1)
    for lx in (nnx0 + 0.05, nnx1 - 0.05):
        for ly in (nny0 + 0.05, nny1 - 0.05):
            k.node(k.cyl, 'bp2-brass', (lx, ly, 0.095), (0.015, 0.015, 0.16), floor=0, role='detail', owner='home_icu/nightstand-n')
    k.rect((nnx0, nny0, 0.17, nnx1, nny1, 0.53), 'bp2-teak', 0, 'furniture', 'home_icu/nightstand-n', 'home_icu/nightstand-n')
    k.rect((nnx0 - 0.008, nny0 - 0.008, 0.53, nnx1 + 0.008, nny1 + 0.008, 0.558),
           'dining_marble_top', 0, 'furniture', owner='home_icu/nightstand-n')
    k.rect((nn_cx - 0.08, nny1, 0.39, nn_cx + 0.08, nny1 + 0.014, 0.405), 'bp2-brass', 0, 'detail', owner='home_icu/nightstand-n')
    # Warm turned-ceramic & brushed-brass bedside table lamp with glowing frosted linen shade
    _lathe(k, (nn_cx, nn_cy, 0.558),
           [[0.0, 0.0], [0.055, 0.0], [0.072, 0.08], [0.052, 0.18], [0.022, 0.22], [0.001, 0.22]],
           'bp2-ceramic', floor=0, role='detail', owner='home_icu/nightstand-n')
    k.node(k.cyl, 'bp2-brass', (nn_cx, nn_cy, 0.80), (0.014, 0.014, 0.08), floor=0, role='detail', owner='home_icu/nightstand-n')
    k.node(k.cyl, 'bp2-warm-light', (nn_cx, nn_cy, 0.90), (0.115, 0.115, 0.19), floor=0, role='fixture',
           name='home_icu/bedside-lamp-n', owner='home_icu/nightstand-n')
    k.light((nn_cx, nn_cy, 0.92), 11.0, color='#ffdfa6', kind='lamp')
    k.furnishing('nightstand-n', icu_room, box(nnx0, nny0, nnx1, nny1))

    # 6. South Luxury Fluted-Teak Bedside Wellness Cabinet + Slim Modern Flat-Panel Health Monitor
    #    (replaces the blocky white cube + black box with a sleek residential-grade medical nightstand!)
    eqx0, eqy0, eqx1, eqy1 = box_m(36.65, 16.05, 38.22, 17.75)
    eq_cx, eq_cy = 0.5 * (eqx0 + eqx1), 0.5 * (eqy0 + eqy1)
    for lx in (eqx0 + 0.05, eqx1 - 0.05):
        for ly in (eqy0 + 0.05, eqy1 - 0.05):
            k.node(k.cyl, 'bp2-brass', (lx, ly, 0.075), (0.016, 0.016, 0.12), floor=0, role='detail', owner='home_icu')
    k.rect((eqx0, eqy0, 0.135, eqx1, eqy1, 0.64), 'bp2-teak', 0, 'furniture', 'home_icu/equipment-cart', 'home_icu')
    k.rect((eqx0 - 0.008, eqy0 - 0.008, 0.64, eqx1 + 0.008, eqy1 + 0.008, 0.672),
           'quartz_nano_white', 0, 'furniture', owner='home_icu')
    for dz_pull in (0.29, 0.49):
        k.rect((eq_cx - 0.11, eqy1, dz_pull, eq_cx + 0.11, eqy1 + 0.014, dz_pull + 0.014),
               'bp2-brass', 0, 'detail', owner='home_icu')
    k.rect((eqx0 + 0.01, eqy1 - 0.002, 0.388, eqx1 - 0.01, eqy1 + 0.004, 0.396), 'bp2-teak-dark', 0, 'detail', owner='home_icu')
    # Slim articulated widescreen flat-panel patient monitor (only 28 mm thin!) + small ceramic bud vase
    k.node(k.cyl, 'bp2-charcoal', (eq_cx + 0.06, eq_cy - 0.05, 0.682), (0.075, 0.075, 0.018), floor=0, role='detail', owner='home_icu')
    _beam_owned(k, (eq_cx + 0.06, eq_cy - 0.05, 0.69), (eq_cx + 0.06, eq_cy - 0.02, 0.88),
                0.012, 'bp2-brass', 0, 'detail', 'home_icu')
    k.node(k.cube, 'bp2-charcoal', (eq_cx + 0.06, eq_cy + 0.01, 0.91), (0.34, 0.026, 0.22),
           (0.0, 0.0, -0.22), floor=0, role='detail', name='home_icu/patient-monitor', owner='home_icu')
    k.node(k.cube, 'tv_oled_screen', (eq_cx + 0.06, eq_cy + 0.025, 0.91), (0.31, 0.006, 0.19),
           (0.0, 0.0, -0.22), floor=0, role='detail', owner='home_icu')
    _lathe(k, (eq_cx - 0.16, eq_cy + 0.04, 0.672),
           [[0.0, 0.0], [0.028, 0.0], [0.044, 0.055], [0.032, 0.12], [0.018, 0.15], [0.001, 0.15]],
           'bp2-ceramic', floor=0, role='detail', owner='home_icu')
    k.furnishing('icu-equipment', icu_room, box(eqx0, eqy0, eqx1, eqy1))

    # 7. Soft Ceiling-to-Floor Taupe Linen Side Drapes framing the 9'0" Modern Panoramic East Window
    #    (parked strictly on outer edges y=11.15..12.00' & y=20.50..21.35' so the center picture glass stays 100% open!)
    pel_x0, pel_y0, pel_x1, pel_y1 = box_m(38.38, 11.10, 38.78, 21.40)
    k.rect((pel_x0, pel_y0, 2.66, pel_x1, pel_y1, 2.86), 'bp2-teak', 0, 'curtain', 'home_icu/east-pelmet', 'home_icu/east-curtain')
    k.rect((pel_x0 + 0.02, pel_y0 + 0.02, 2.642, pel_x1 - 0.02, pel_y1 - 0.02, 2.66),
           'cove_led_warm', 0, 'cove', owner='home_icu/east-curtain')
    for dtag, (dy0_ft, dy1_ft) in (('north', (11.15, 11.98)), ('south', (20.52, 21.35))):
        dx0, dy0, dx1, dy1 = box_m(38.45, dy0_ft, 38.76, dy1_ft)
        k.rect((dx0, dy0, 0.018, dx1, dy1, 2.65), 'curtain_taupe_drape', 0, 'curtain',
               f'home_icu/east-drape-{dtag}', 'home_icu/east-curtain')

    # 8. Calm Sunlit SE Companion Reading Corner (teak armchair + slim round travertine side table)
    rc_foot = add_lounge_chair(k, local_m(35.4, 21.0), rot=-0.68, floor=0,
                               owner='home_icu/companion-recliner', z_offset=0.006)
    k.furnishing('icu-companion-chair', icu_room, rc_foot)
    st_foot = add_coffee_table(k, local_m(37.45, 22.55), radius=0.22, floor=0,
                               owner='home_icu/side-table', z_offset=0.006)
    k.furnishing('icu-side-table', icu_room, st_foot)

    # 9. Serene South Wall Styling (y=24.0': sleek teak/travertine credenza + botanical triptych + sconces + planter)
    sc_foot = _add_entry_console(
        k, local_m(30.1, 23.12), rot=math.pi / 2.0, z_floor=0.004,
        length=1.48, depth=0.33, height=0.76, floor=0, owner='home_icu/south-console',
    )
    k.furnishing('icu-south-console', icu_room, sc_foot)
    xw_s = (40.0 - 24.0) * 0.3048 + 0.064
    for ai, (ax_ft, accent_mat) in enumerate(((28.2, 't9-art-sage'), (30.1, 't9-art-ochre'), (32.0, 't9-art-terra'))):
        ay_m = (50.0 - ax_ft) * 0.3048
        k.rect((xw_s, ay_m - 0.23, 1.24, xw_s + 0.022, ay_m + 0.23, 1.92), 'bp2-teak', 0, 'art',
               f'home_icu/south-art-{ai}', 'home_icu/art')
        k.rect((xw_s + 0.006, ay_m - 0.195, 1.275, xw_s + 0.026, ay_m + 0.195, 1.885), 't9-art-canvas', 0, 'art',
               owner='home_icu/art')
        k.rect((xw_s + 0.012, ay_m - 0.115, 1.38, xw_s + 0.029, ay_m + 0.115, 1.78), accent_mat, 0, 'art',
               owner='home_icu/art')
    for sx_ft in (26.6, 33.6):
        _, sy_s = local_m(sx_ft, 24.0)
        add_wall_sconce(k, xw_s, sy_s, 1.62, 1.0, 0.0, floor=0, power=8.5, owner='home_icu/art')
    pl_x, pl_y = local_m(26.15, 22.95)
    pl_foot = add_sculpted_planter(k, pl_x, pl_y, 0.006, 0.16, 0.42, 'bp2-planter-ivory', style='monstera',
                                   floor=0, owner='home_icu/corner-planter')
    k.furnishing('icu-corner-planter', icu_room, pl_foot)

    # Register opt-in one-click toolbar slider controls for preview.html (works in Exterior, Dollhouse & Walk modes!)
    scene['sliderControls'] = [
        {'id': 'icu_west_slider', 'label': 'ICU slider', 'title': 'Slide open/close 40% (6 ft) Home ICU–Living Hall clear glass door (beside 60% opaque TV wall)'},
        {'id': 'icu_north_slider', 'label': 'Verandah slider', 'title': 'Slide open/close 75% Home ICU–Verandah clear glass door'},
        {'id': 'all', 'label': 'All sliders', 'targets': ['icu_west_slider', 'icu_north_slider', 'ff_study_terrace_slider', 'sf_hall_terrace_slider'],
         'title': 'Open or close all sliding glass doors together'},
    ]
    scene['tirumala9Metrics'] = {
        'drawing_north_gully_width_ft': DRAWING_NORTH_WALL_Y_FT,
        'icu_west_opaque_ratio': ICU_WEST_OPAQUE_RATIO,
        'icu_west_slider_ratio': ICU_WEST_SLIDER_RATIO,
        'icu_east_window_span_ft': list(ICU_EAST_WINDOW_SPAN_FT),
        'icu_tv_center_y_ft': round(bed_yc_ft, 3),
        'icu_tv_left_margin_m': round((tv_xm - tv_panel_hw) - iw_sx1, 4),
        'icu_tv_right_margin_m': round(north_wall_inner_x - (tv_xm + tv_panel_hw), 4),
        'icu_west_slider': iw_info,
        'icu_north_slider': in_info,
        'open_drawing_living': True,
        'dual_sided_backless_sofa': True,
    }

    # -----------------------------------------------------------------------
    # B. Open Connected Drawing Room + Living Hall Refinements
    # -----------------------------------------------------------------------
    # 1. Refined overhead structural drop soffit beams (z = 2.74..2.97 m -> 9'0" clear headroom!)
    #    with warm teak center soffit inlay & brushed-brass shadow edges framing the open transition.
    for bname, (bx0_ft, by0_ft, bx1_ft, by1_ft), along in (
        ('t9-open-beam-south', (8.0, 15.65, 17.75, 16.35), 'y'),
        ('t9-open-beam-east', (17.15, 9.0, 17.85, 16.35), 'x'),
    ):
        bx0, by0, bx1, by1 = box_m(bx0_ft, by0_ft, bx1_ft, by1_ft)
        k.rect((bx0, by0, 2.755, bx1, by1, 2.97), 'bp2-wall-ivory', 0, 'ceiling', name=bname, owner='living_hall/open-beams')
        if along == 'y':
            k.rect((bx0 + 0.035, by0, 2.735, bx1 - 0.035, by1, 2.755), 'bp2-soffit-wood', 0, 'ceiling', owner='living_hall/open-beams')
            k.rect((bx0 + 0.025, by0, 2.740, bx0 + 0.035, by1, 2.755), 'bp2-brass', 0, 'ceiling', owner='living_hall/open-beams')
            k.rect((bx1 - 0.035, by0, 2.740, bx1 - 0.025, by1, 2.755), 'bp2-brass', 0, 'ceiling', owner='living_hall/open-beams')
        else:
            k.rect((bx0, by0 + 0.035, 2.735, bx1, by1 - 0.035, 2.755), 'bp2-soffit-wood', 0, 'ceiling', owner='living_hall/open-beams')
            k.rect((bx0, by0 + 0.025, 2.740, bx1, by0 + 0.035, 2.755), 'bp2-brass', 0, 'ceiling', owner='living_hall/open-beams')
            k.rect((bx0, by1 - 0.035, 2.740, bx1, by1 - 0.025, 2.755), 'bp2-brass', 0, 'ceiling', owner='living_hall/open-beams')

    # Recessed warm downlights in the open beam soffit connecting Drawing Room & Living Hall
    add_recessed_downlights(
        k,
        [local_m(10.5, 16.0), local_m(13.2, 16.0), local_m(15.9, 16.0), local_m(17.5, 11.4), local_m(17.5, 14.0)],
        z_soffit_bot=2.735, floor=0, power=14.0, owner='living_hall/open-beams',
    )

    # 2. Unified continuous charcoal perimeter floor inlay embracing Drawing Room (y=4..16') + Living Hall + Entry Foyer
    dl_union = unary_union([
        box(*box_m(8.6, 4.65, 17.0, 16.6)),
        box(*box_m(6.4, 16.6, 23.2, 25.3)),
        box(*box_m(17.0, 9.7, 23.2, 16.6)),
    ])
    dl_inlay = dl_union.difference(dl_union.buffer(-0.072, join_style=2))
    k.poly_mesh(dl_inlay, 0.001, 0.004, 'border_inlay_charcoal', 0, 'finish', 't9-drawing-living-border', 'living_hall')

    # 2b. Shaded Bungalow Part 2 slatted-teak soffit + recessed downlights over the ENTIRE continuous 4' north gully
    #     (tucked cleanly beneath u_master_bedroom's 2' north cantilever overhang x=0..17.5', y=2..4')
    ng_x0, ng_y0, ng_x1, ng_y1 = box_m(0.08, 2.08, 17.42, 3.92)
    add_slatted_soffit(k, ng_x0, ng_y0, ng_x1, ng_y1, z_slat_bot=2.928, slat_run_axis='x', floor=0, owner='outside_gully/soffit')
    add_recessed_downlights(
        k,
        [local_m(4.2, 3.0), local_m(10.8, 3.0), local_m(14.8, 3.0)],
        z_soffit_bot=2.928, floor=0, power=11.0, owner='outside_gully/lights',
    )

    # Extend NW plot-line west boundary dwarf wall from y=0..2' -> y=0..4' to seal the widened gully end cleanly
    # (height & Jodhpur coping flush with t7-boundary-north-gully at z=1.18..1.22 m!)
    wn_x0, wn_y0, wn_x1, wn_y1 = box_m(0.0, 0.0, 0.4, DRAWING_NORTH_WALL_Y_FT)
    k.rect((wn_x0, wn_y0, 0.002, wn_x1, wn_y1, 1.18), 'wall', 0, 'wall', 't7-boundary-west-n', 't7-boundary-west-n')
    k.rect((wn_x0 - 0.018, wn_y0 - 0.018, 1.18, wn_x1 + 0.018, wn_y1 + 0.018, 1.22),
           'bp2-jodhpur-trim', 0, 'coping', 't7-boundary-west-n-coping', 't7-boundary-west-n')

    # Re-orient Caregiver Room single bed N-S along the west side of the resized 8' x 8' room (x=0..8', y=4..12'),
    # leaving BOTH inward door swings (caregiver_north_door [4.2..7.2] & caregiver_hall_door [5.2..7.8])
    # and the straight passage to caregiver_bath_door [1.6..4.2] 100% clear!
    _add_bed_assembly(k, 0.42, 4.26, 3.45, 10.12, 'north', 0, H, 'caregiver', single=True)
    for kn in k.nodes:
        if kn.get('id') == 'caregiver/mattress':
            kn['material'] = 't9-bed-linen'

    # 3. Integrated Open Drawing Room <-> Living Hall Furniture Arrangement
    #    Centered on x=12.75' across ONE continuous woven sand area rug (y=4.65..22.85') linking north sofa,
    #    drawing coffee table, central BACKLESS dual-sided sofa, living coffee table & 75" OLED TV!
    _add_curtains_and_pelmet(k, 9.65, 4.28, 15.95, 4.62, 0, H, 'drawing_room/north-curtain')

    grand_rx0, grand_ry0, grand_rx1, grand_ry1 = box_m(8.75, 4.65, 16.75, 22.85)
    k.rect((grand_rx0, grand_ry0, 0.004, grand_rx1, grand_ry1, 0.015), 'bp2-rug', 0, 'rug',
           name='drawing_room/area-rug', owner='drawing_room')

    # Tailored 3-seater taupe-ivory bouclé sofa along shifted north wall (y=4.74..7.44'), facing south
    dsx0, dsy0, dsx1, dsy1 = box_m(9.55, 4.74, 15.95, 7.44)
    k.rect((dsx0 + 0.05, dsy0 + 0.05, 0.015, dsx1 - 0.05, dsy1 - 0.05, 0.11), 'bp2-teak', 0, 'furniture', 'drawing_room/sofa-plinth', 'drawing_room')
    _rbox(k, (0.5 * (dsx0 + dsx1), 0.5 * (dsy0 + dsy1), 0.275), (dsx1 - dsx0, dsy1 - dsy0, 0.33),
          'bp2-cushion-ivory', floor=0, role='furniture', r=0.04, owner='drawing_room/sofa')
    _rbox(k, (dsx1 - 0.13, 0.5 * (dsy0 + dsy1), 0.63), (0.24, dsy1 - dsy0, 0.42),
          'sofa_taupe_boucle', floor=0, role='furniture', r=0.045, owner='drawing_room/sofa')
    for sy_arm in (dsy0 + 0.11, dsy1 - 0.11):
        _rbox(k, (0.5 * (dsx0 + dsx1), sy_arm, 0.53), (dsx1 - dsx0, 0.21, 0.25),
              'sofa_taupe_boucle', floor=0, role='furniture', r=0.035, owner='drawing_room/sofa')
    for py_frac, pmat in ((0.22, 'bp2-cushion-sage'), (0.50, 'bp2-cushion-sand'), (0.78, 'bp2-cushion-sage')):
        py_c = dsy0 + 0.22 + py_frac * (dsy1 - dsy0 - 0.44)
        _rbox(k, (dsx1 - 0.30, py_c, 0.58), (0.12, 0.38, 0.34), pmat, floor=0, role='furniture', r=0.04, owner='drawing_room/sofa')
    k.furnishing('drawing-sofa', {'id': 'drawing_room', 'floor': 0}, box(dsx0, dsy0, dsx1, dsy1))

    # Drawing Room grounded marble & fluted-teak coffee table with brushed-brass trim + ceramic vase
    dct0, dcty0, dct1, dcty1 = box_m(10.75, 8.95, 14.75, 10.95)
    k.rect((dct0, dcty0, 0.36, dct1, dcty1, 0.415), 'dining_marble_top', 0, 'furniture', 'drawing_room/coffee-table-top', 'drawing_room')
    k.rect((dct0 + 0.10, dcty0 + 0.12, 0.04, dct1 - 0.10, dcty1 - 0.12, 0.36), 'bp2-teak', 0, 'furniture', 'drawing_room/coffee-table-base', 'drawing_room')
    k.rect((dct0 + 0.09, dcty0 + 0.11, 0.015, dct1 - 0.09, dcty1 - 0.11, 0.045), 'bp2-brass', 0, 'detail', 'drawing_room/coffee-table-brass', 'drawing_room')
    tcx, tcy = 0.5 * (dct0 + dct1), 0.5 * (dcty0 + dcty1)
    k.node(k.cyl, 'bp2-teak-dark', (tcx, tcy, 0.425), (0.16, 0.16, 0.014), floor=0, role='detail', owner='drawing_room')
    _lathe(k, (tcx - 0.04, tcy + 0.03, 0.432),
           [[0.0, 0.0], [0.034, 0.0], [0.054, 0.07], [0.044, 0.14], [0.025, 0.18], [0.001, 0.18]],
           'bp2-ceramic', floor=0, role='detail', owner='drawing_room')
    k.furnishing('coffee-table', {'id': 'drawing_room', 'floor': 0}, box(dct0, dcty0, dct1, dcty1))

    # Bespoke BACKLESS DUAL-SIDED SOFA / DAYBED (`living_hall/dual-sofa`), shifted north toward Drawing Room
    # (x=9.45..16.05' = 2.01 m wide, y=13.15..16.65' = 1.07 m deep, centered at y=14.90')!
    # Equal 2.20 ft (0.67 m) coffee-table legroom on BOTH sides so guests sit comfortably facing EITHER
    # the Drawing Room (north) OR the 75" OLED TV (south) with an unobstructed panoramic sightline!
    bx0, by0, bx1, by1 = box_m(9.45, 13.15, 16.05, 16.65)
    bcx, bcy = 0.5 * (bx0 + bx1), 0.5 * (by0 + by1)
    b_depth = bx1 - bx0  # ~1.067 m (north-south along scene X)
    b_width = by1 - by0  # ~2.012 m (east-west along scene Y)
    # 6 grounded teak legs with brushed-brass ferrule boots
    for lx in (bx0 + 0.11, bx1 - 0.11):
        for ly in (by0 + 0.12, bcy, by1 - 0.12):
            k.node(k.cyl, 'bp2-brass', (lx, ly, 0.036), (0.026, 0.026, 0.042), floor=0, role='detail', owner='living_hall/dual-sofa')
            k.node(k.cyl, 'bp2-teak-dark', (lx, ly, 0.100), (0.028, 0.028, 0.092), floor=0, role='furniture', owner='living_hall/dual-sofa')
    # Solid warm-teak perimeter plinth frame + recessed brass shadow reveal strip
    _rbox(k, (bcx, bcy, 0.182), (b_depth, b_width, 0.082), 'bp2-teak', floor=0, role='furniture', r=0.016, owner='living_hall/dual-sofa')
    k.rect((bx0 + 0.02, by0 + 0.02, 0.220, bx1 - 0.02, by1 - 0.02, 0.232), 'bp2-brass', 0, 'detail',
           name='living_hall/dual-sofa-trim', owner='living_hall/dual-sofa')
    # 2 x 3 = 6 plush rounded terracotta-velvet tufted seat cushions (3 north-facing + 3 south-facing, NO backrest!)
    cush_dx = (b_depth - 0.042) / 2.0
    cush_dy = (b_width - 0.080) / 3.0
    for row_i, side_tag in enumerate(('south', 'north')):
        cx_c = bx0 + 0.014 + (row_i + 0.5) * cush_dx + row_i * 0.014
        for col_i in range(3):
            cy_c = by0 + 0.024 + (col_i + 0.5) * cush_dy + col_i * 0.016
            _rbox(k, (cx_c, cy_c, 0.338), (cush_dx - 0.008, cush_dy - 0.008, 0.215),
                  'sofa_terracotta_velvet', floor=0, role='furniture', r=0.052, owner='living_hall/dual-sofa')
            # Subtle central tuft button detail in warm sand velvet
            k.node(k.cyl, 'bp2-cushion-sand', (cx_c, cy_c, 0.446), (0.018, 0.018, 0.008),
                   floor=0, role='detail', owner='living_hall/dual-sofa')
    # Slim low teak end-bolster cradle bars + cylindrical ivory-linen side bolsters at East & West ends only
    for end_tag, ey, sgn in (('east', by0 + 0.095, 1.0), ('west', by1 - 0.095, -1.0)):
        k.rect((bx0 + 0.09, ey - sgn * 0.075, 0.230, bx1 - 0.09, ey - sgn * 0.052, 0.485),
               'bp2-teak', 0, 'furniture', name=f'living_hall/dual-sofa-rail-{end_tag}', owner='living_hall/dual-sofa')
        k.node(k.cyl, 'bp2-cushion-ivory', (bcx, ey + sgn * 0.018, 0.515), (0.078, 0.078, b_depth - 0.20),
               (0.0, math.pi / 2.0, 0.0), floor=0, role='furniture', owner='living_hall/dual-sofa')
    # Two compact, low decorative midline throw bolsters (only 0.14 m above seat so sightline & dual access stay wide open!)
    for py_off, pmat in ((-0.42, 'bp2-cushion-sand'), (0.42, 'bp2-cushion-sage')):
        k.node(k.cyl, pmat, (bcx, bcy + py_off, 0.512), (0.070, 0.070, 0.44),
               (math.pi / 2.0, 0.0, 0.0), floor=0, role='furniture', owner='living_hall/dual-sofa')
    # Explicit named core anchor node for geometry tests
    k.rect((bx0 + 0.06, by0 + 0.06, 0.145, bx1 - 0.06, by1 - 0.06, 0.215), 'bp2-teak-dark', 0, 'furniture',
           name='living_hall/dual-sofa-base', owner='living_hall/dual-sofa')
    k.furnishing('dual-sofa', {'id': 'living_hall', 'floor': 0}, box(bx0, by0, bx1, by1))

    # Matching grounded Living Hall marble & fluted-teak coffee table (y=18.85..20.95', facing 75" OLED TV!)
    lct0, lcty0, lct1, lcty1 = box_m(10.65, 18.85, 14.85, 20.95)
    k.rect((lct0, lcty0, 0.36, lct1, lcty1, 0.415), 'dining_marble_top', 0, 'furniture', 'living/coffee-table-top', 'living_hall')
    k.rect((lct0 + 0.10, lcty0 + 0.12, 0.04, lct1 - 0.10, lcty1 - 0.12, 0.36), 'bp2-teak', 0, 'furniture', 'living/coffee-table-base', 'living_hall')
    k.rect((lct0 + 0.09, lcty0 + 0.11, 0.015, lct1 - 0.09, lcty1 - 0.11, 0.045), 'bp2-brass', 0, 'detail', 'living/coffee-table-brass', 'living_hall')
    ltcx, ltcy = 0.5 * (lct0 + lct1), 0.5 * (lcty0 + lcty1)
    _lathe(k, (ltcx, ltcy, 0.415),
           [[0.0, 0.0], [0.065, 0.0], [0.125, 0.045], [0.135, 0.062], [0.118, 0.065], [0.058, 0.018], [0.001, 0.014]],
           'bp2-ceramic', floor=0, role='detail', owner='living_hall')
    k.furnishing('coffee-table', {'id': 'living_hall', 'floor': 0}, box(lct0, lcty0, lct1, lcty1))

    # Pair of symmetrical angled Bungalow Part 2 slatted-teak accent chairs flanking the open Living zone
    # (wide 4.2 ft corridor preserved on east side in front of the 60% Home ICU glass slider!)
    ac_w = add_lounge_chair(k, local_m(7.55, 19.85), rot=2.88, floor=0, owner='living_hall/accent-chair-w', z_offset=0.008)
    ac_e = add_lounge_chair(k, local_m(18.00, 19.85), rot=0.26, floor=0, owner='living_hall/accent-chair-e', z_offset=0.008)
    k.furnishing('living-chair-w', {'id': 'living_hall', 'floor': 0}, ac_w)
    k.furnishing('living-chair-e', {'id': 'living_hall', 'floor': 0}, ac_e)

    # Triptych of warm modern-traditional teak-framed botanical art centered on west Drawing Room wall (x=8.0', y=4..16')
    yw_dr = (50.0 - 8.0) * 0.3048 - 0.064
    for ai, (ay_ft, accent_mat) in enumerate(((7.0, 't9-art-sage'), (9.6, 't9-art-ochre'), (12.2, 't9-art-terra'))):
        ax_m = (40.0 - ay_ft) * 0.3048
        k.rect((ax_m - 0.28, yw_dr - 0.022, 1.32, ax_m + 0.28, yw_dr, 2.04), 'bp2-teak', 0, 'art', f'drawing_room/art-frame-{ai}', 'drawing_room/art')
        k.rect((ax_m - 0.24, yw_dr - 0.026, 1.36, ax_m + 0.24, yw_dr - 0.006, 2.00), 't9-art-canvas', 0, 'art', f'drawing_room/art-mat-{ai}', 'drawing_room/art')
        k.rect((ax_m - 0.14, yw_dr - 0.029, 1.48, ax_m + 0.14, yw_dr - 0.012, 1.88), accent_mat, 0, 'art', f'drawing_room/art-motif-{ai}', 'drawing_room/art')

    # -----------------------------------------------------------------------
    # C. Bungalow Part 2 Open Colonnaded North Verandah & Car Porch Soffit
    # -----------------------------------------------------------------------
    W_m = 40.0 * 0.3048  # 12.192 m (north plot line y_ft=0)
    g = -PLINTH_M        # -0.600 m road datum

    # 1. Warm ivory pier trim between main_double_doors (x=23.6') and icu_north_slider (x=24.65')
    p_x0, p_y0, p_x1, p_y1 = box_m(23.62, 8.76, 24.63, 8.82)
    k.rect((p_x0, p_y0, 0.028, p_x1, p_y1, 2.928), 'bp2-wall-ivory', 0, 'wall-panel', name='t9-verandah-mid-pier', owner='verandah')

    # 2. Iconic Bungalow Part 2 crisp warm-ivory square veranda columns with charcoal base shoes,
    #    capital collars, and matte-charcoal up/down exterior sconces.
    #    Note: Only the 4 front-line columns remain (secondary pier at (23.15, 2.25) omitted so the
    #    verandah -> covered_entry -> widened 4' north Drawing Room gully mouth is completely wide open!).
    for c_idx, (cx_ft, cy_ft, sdir) in enumerate((
        (23.15, 0.38, (1.0, 0.0)),
        (28.25, 0.38, (1.0, 0.0)),
        (33.75, 0.38, (1.0, 0.0)),
        (38.50, 0.38, (1.0, 0.0)),
    )):
        cx_m, cy_m = local_m(cx_ft, cy_ft)
        _add_bp2_column(k, cx_m, cy_m, 0.025, 2.928, floor=0, owner=f'verandah/bp2-col-{c_idx}',
                        width=0.25, sconce_dir=sdir, sconce_z=1.62)

    # 3. Closed Bungalow Part 2 north verandah boundary wall (no street stairs or open road gap!):
    #    Warm off-white ivory solid compound wall (z=0.002..1.18 m) with Jodhpur sandstone coping
    #    (z=1.18..1.22 m), matching the exact height & profile of `t7-boundary-north-gully` (x=0..23')
    #    and `north-vehicle-gate` while letting the 4 square ivory veranda columns stand proud!
    for bay_key, (wx0_ft, wx1_ft) in (
        ('west', (23.54, 27.86)),
        ('center', (28.64, 33.36)),
        ('east', (34.14, 38.11)),
        ('east-stub', (38.89, 39.11)),
    ):
        bx0, by0, bx1, by1 = box_m(wx0_ft, 0.0, wx1_ft, 0.40)
        k.rect((bx0, by0, 0.002, bx1, by1, 1.18), 'bp2-wall-ivory', 0, 'wall',
               f't9-ver-wall-{bay_key}', 'verandah/front-wall')
        k.rect((bx0 - 0.018, by0 - 0.004, 1.18, bx1 + 0.018, by1 + 0.004, 1.22), 'bp2-jodhpur-trim', 0, 'coping',
               f't9-ver-coping-{bay_key}', 'verandah/front-wall')

    # 4. Twin symmetrical manicured velvet lawn court beds flanking the central steps (clear of columns & seating!)
    for side_l, (lx0_ft, lx1_ft) in (('west', (23.85, 27.60)), ('east', (34.40, 37.90))):
        lx0, ly0, lx1, ly1 = box_m(lx0_ft, 0.86, lx1_ft, 2.08)
        outer = box(lx0, ly0, lx1, ly1)
        inner = outer.buffer(-0.12, join_style=2)
        k.poly_mesh(outer.difference(inner), 0.002, 0.076, 'bp2-jodhpur-trim', 0, 'finish', f't9-lawn-coping-{side_l}', 'verandah')
        k.poly_mesh(inner, 0.002, 0.044, 'verandah_lawn_velvet', 0, 'finish', f't9-lawn-turf-{side_l}', 'verandah')
        k.rect((lx0 + 0.12, ly0 + 0.14, 0.048, lx0 + 0.142, ly1 - 0.14, 0.064), 'cove_led_warm', 0, 'cove', owner='verandah')
        for pi_s, frac in enumerate((0.32, 0.68)):
            px_ft = lx0_ft + frac * (lx1_ft - lx0_ft)
            sx0_p, sy0_p, sx1_p, sy1_p = box_m(px_ft - 0.34, 1.18, px_ft + 0.34, 1.76)
            k.rect((sx0_p, sy0_p, 0.044, sx1_p, sy1_p, 0.064), 'bp2-veranda-stone', 0, 'finish', f't9-lawn-pad-{side_l}-{pi_s}', 'verandah')
    # Central honed-stone arrival pad between the twin lawn courts leading straight to the 75% verandah slider
    ap_x0, ap_y0, ap_x1, ap_y1 = box_m(27.95, 0.35, 34.05, 3.12)
    k.rect((ap_x0, ap_y0, 0.002, ap_x1, ap_y1, 0.028), 'bp2-veranda-stone', 0, 'floor', 'verandah/central-entry-pad', 'verandah')

    # 5. Seamless Bungalow Part 2 slatted warm-teak soffit across the Car Porch overhang (matches verandah!)
    cpx0, cpy0, cpx1, cpy1 = box_m(39.0, 0.25, 46.85, 21.75)
    add_slatted_soffit(k, cpx0, cpy0, cpx1, cpy1, z_slat_bot=2.928, slat_run_axis='x', floor=0, owner='car_porch/soffit')
    cp_lights = [local_m(x_l, y_l) for x_l in (41.4, 44.8) for y_l in (3.5, 9.0, 14.5, 19.5)]
    add_recessed_downlights(k, cp_lights, z_soffit_bot=2.928, floor=0, power=14.0, owner='car_porch/lights')

    # Refresh verandah recessed downlights & wall sconces (aligned strictly on solid piers, clear of 75% slider!)
    dl_pts = [
        local_m(25.8, 2.2), local_m(31.0, 2.2), local_m(36.2, 2.2),
        local_m(25.8, 6.2), local_m(31.0, 6.2), local_m(36.2, 6.2),
        local_m(20.4, 4.2), local_m(20.4, 7.2),
    ]
    add_recessed_downlights(k, dl_pts, z_soffit_bot=2.928, floor=0, power=16.0, owner='verandah/t9-lights')
    for sx_ft in (17.72, 24.12, 36.45, 38.65):
        _, sy_m = local_m(sx_ft, 8.80)
        add_wall_sconce(k, 9.509, sy_m, 1.78, 1.0, 0.0, floor=0, power=10.0, owner='verandah/t9-lights')

    # 6. Spacious, uncluttered Bungalow Part 2 verandah furnishings — STRICTLY 2 lounge chairs + 1 hanging jhoola!
    #    No coffee table, no console, no bench, and no floor planters inside verandah or covered_entry so the
    #    entire front colonnade, 75% verandah glass slider, main entry doors & widened 4' north gully feel airy!
    ver_room = {'id': 'verandah', 'floor': 0}

    # Hanging teak-and-brass jhoola in sunlit east verandah bay (strictly inside solid x=35.9..39.0' east pier!)
    jh_foot = add_jhoola(k, local_m(37.45, 5.15), rot=0.0, ceiling_z=2.93,
                         length=1.18, depth=0.56, floor=0, owner='verandah/jhoola')
    k.furnishing('jhoola', ver_room, jh_foot)

    # Two refined slatted-teak lounge chairs tucked side-by-side along the NW lawn border on a slim sand rug,
    # keeping the ENTIRE y=5.1..8.9' verandah -> covered_entry -> 4' north gully promenade wide open!
    rg_x0, rg_y0, rg_x1, rg_y1 = box_m(23.35, 2.75, 28.25, 4.95)
    k.rect((rg_x0, rg_y0, 0.028, rg_x1, rg_y1, 0.035), 'bp2-rug', 0, 'rug', name='verandah/lounge-rug', owner='verandah')
    c1_foot = add_lounge_chair(k, local_m(24.15, 3.82), rot=1.96, floor=0, owner='verandah/lounge-chair-1', z_offset=0.035)
    c2_foot = add_lounge_chair(k, local_m(27.35, 3.82), rot=1.18, floor=0, owner='verandah/lounge-chair-2', z_offset=0.035)
    k.furnishing('lounge-chair-1', ver_room, c1_foot)
    k.furnishing('lounge-chair-2', ver_room, c2_foot)

    # -----------------------------------------------------------------------
    # D. Royal Bungalow Part 2 Windows, Hoods & Exterior Facade String Courses
    # -----------------------------------------------------------------------
    _upgrade_all_windows_bp2(k, scene, building, H)

    # Crisp horizontal matte-charcoal drip edges & warm Jodhpur-stone fascia bands on First, Second & Roof slabs
    slab_fascia_runs = [
        # First-floor slab outer fascia (z = H = 3.15 m)
        (1, H, [
            ((23.0, 0.0), (47.0, 0.0)),
            ((47.0, 0.0), (47.0, 40.0)),
            ((18.0, 2.0), (23.0, 2.0)),
            ((0.0, 2.0), (18.0, 2.0)),
            ((33.0, 40.0), (47.0, 40.0)),
        ]),
        # Second-floor slab outer fascia (z = 2*H = 6.30 m)
        (2, 2 * H, [
            ((23.0, 0.0), (44.0, 0.0)),
            ((44.0, 0.0), (44.0, 40.0)),
            ((0.0, 2.0), (23.0, 2.0)),
            ((34.0, 40.0), (44.0, 40.0)),
        ]),
    ]
    for f_idx, z_sl, edges in slab_fascia_runs:
        for ei, (pa, pb) in enumerate(edges):
            if f_idx == 1 and pa == (0.0, 2.0) and pb == (18.0, 2.0):
                # Keep north fascia strictly outside u_master_bedroom interior wall (X_wall = 11.5824 m, inner = 11.5224 m)
                ex_a, ey_a = local_m(*pa)
                _, ey_b = local_m(*pb)
                y_lo, y_hi = min(ey_a, ey_b) - 0.092, max(ey_a, ey_b) + 0.092
                band_poly = box(ex_a - 0.052, y_lo, ex_a + 0.092, y_hi)
                drip_poly = box(ex_a - 0.052, y_lo - 0.012, ex_a + 0.104, y_hi + 0.012)
            else:
                line = LineString([local_m(*pa), local_m(*pb)])
                band_poly = line.buffer(0.092, cap_style=3, join_style=2)
                drip_poly = line.buffer(0.104, cap_style=3, join_style=2)
            # Crisp warm-ivory outer slab fascia cover + recessed Jodhpur string-course + matte-charcoal top drip edge
            k.poly_mesh(band_poly, z_sl - 0.19, z_sl - 0.03, 'bp2-wall-ivory', f_idx, 'band', f't9-fascia-f{f_idx}-{ei}', 't9/facade-bands')
            k.poly_mesh(drip_poly, z_sl - 0.03, z_sl + 0.012, 'bp2-charcoal', f_idx, 'band', f't9-drip-f{f_idx}-{ei}', 't9/facade-bands')
            k.poly_mesh(drip_poly, z_sl - 0.22, z_sl - 0.19, 'bp2-stripe', f_idx, 'band', owner='t9/facade-bands')

    # Seal inherited 150 mm south stairwell slab-edge gaps (visible down the open Drawing->Living vista)
    k.rect((-0.060, 5.182, 3.000, 0.060, 10.058, 3.150), 'wall', 1, 'wall-panel',
           't9-south-stair-spandrel-f1', 't9/facade-bands')
    k.rect((-0.060, 6.248, 6.150, 0.060, 10.058, 6.300), 'wall', 2, 'wall-panel',
           't9-south-stair-spandrel-f2', 't9/facade-bands')

    # Signature Bungalow Part 2 horizontal recessed limestone string-course band below top roof parapet
    top_roof_edges = [
        ((3.0, 8.0), (34.0, 8.0)),
        ((34.0, 8.0), (34.0, 25.0)),
        ((3.0, 8.0), (3.0, 25.0)),
        ((3.0, 25.0), (17.0, 25.0)),
        ((17.0, 25.0), (17.0, 40.0)),
        ((34.0, 33.0), (34.0, 40.0)),
        ((17.0, 40.0), (34.0, 40.0)),
    ]
    for ei, (pa, pb) in enumerate(top_roof_edges):
        line = LineString([local_m(*pa), local_m(*pb)])
        k.poly_mesh(line.buffer(0.088, cap_style=3, join_style=2), 3 * H - 0.16, 3 * H - 0.06,
                    'bp2-jodhpur-trim', 2, 'band', f't9-roof-string-{ei}', 't9/facade-bands')
        k.poly_mesh(line.buffer(0.112, cap_style=3, join_style=2), 3 * H + 0.285, 3 * H + 0.325,
                    'bp2-charcoal', 2, 'band', f't9-roof-drip-{ei}', 't9/facade-bands')

    # Corner & rhythm ivory-and-charcoal parapet pilasters on First & Second floor terraces
    for f_idx, z_b, pts_ft in (
        (1, H, [(23.0, 0.0), (35.0, 0.0), (47.0, 0.0), (47.0, 13.3), (47.0, 26.6), (47.0, 40.0), (18.0, 2.0), (33.0, 40.0)]),
        (2, 2 * H, [(0.0, 2.0), (11.5, 2.0), (23.0, 0.0), (33.5, 0.0), (44.0, 0.0), (44.0, 13.3), (44.0, 26.6), (44.0, 40.0), (34.0, 40.0)]),
    ):
        for pi_c, (px_ft, py_ft) in enumerate(pts_ft):
            px_m, py_m = local_m(px_ft, py_ft)
            k.rect((px_m - 0.11, py_m - 0.11, z_b, px_m + 0.11, py_m + 0.11, z_b + 0.46),
                   'bp2-wall-ivory', f_idx, 'parapet', f't9-pilaster-f{f_idx}-{pi_c}', f'terrace-{f_idx}')
            k.rect((px_m - 0.125, py_m - 0.125, z_b + 0.46, px_m + 0.125, py_m + 0.125, z_b + 0.50),
                   'bp2-charcoal', f_idx, 'coping', owner=f'terrace-{f_idx}')

    # Subtle Jodhpur-stone plinth upper cap molding along north & east facade base (z = 0.0..0.04 m)
    for pi_l, (pa, pb) in enumerate((((0.0, 0.0), (39.11, 0.0)), ((49.9, 21.8), (49.9, 40.0)))):
        line = LineString([local_m(*pa), local_m(*pb)])
        k.poly_mesh(line.buffer(0.05, cap_style=3, join_style=2), -0.02, 0.025, 'bp2-jodhpur-trim', 0, 'band', owner='t9/facade-bands')

    # Exterior matte-charcoal up/down facade wall sconces across Ground, First & Second floors
    facade_sconces = [
        # Ground floor north facade (continuous shifted y=4.0' wall across Caregiver & Drawing Room)
        (0, (2.40, DRAWING_NORTH_WALL_Y_FT), 1.65, (1.0, 0.0)),
        (0, (8.90, DRAWING_NORTH_WALL_Y_FT), 1.65, (1.0, 0.0)),
        (0, (16.65, DRAWING_NORTH_WALL_Y_FT), 1.65, (1.0, 0.0)),
        # Ground floor east kitchen setback wall (between east windows)
        (0, (47.0, 28.9), 1.68, (0.0, -1.0)),
        # First floor north facade (flanking master north window & study glazing & gallery door)
        (1, (2.2, 2.0), H + 1.65, (1.0, 0.0)),
        (1, (11.4, 2.0), H + 1.65, (1.0, 0.0)),
        (1, (15.4, 2.0), H + 1.65, (1.0, 0.0)),
        (1, (25.2, 8.0), H + 1.65, (1.0, 0.0)),
        (1, (37.8, 8.0), H + 1.65, (1.0, 0.0)),
        # First floor east facade (flanking study terrace slider & shared bath)
        (1, (39.0, 10.6), H + 1.65, (0.0, -1.0)),
        (1, (39.0, 21.2), H + 1.65, (0.0, -1.0)),
        # Second floor north facade (flanking office windows & terrace slider)
        (2, (4.3, 8.0), 2 * H + 1.65, (1.0, 0.0)),
        (2, (22.3, 8.0), 2 * H + 1.65, (1.0, 0.0)),
        (2, (32.8, 8.0), 2 * H + 1.65, (1.0, 0.0)),
        # Second floor east facade
        (2, (34.0, 16.2), 2 * H + 1.65, (0.0, -1.0)),
        (2, (34.0, 22.8), 2 * H + 1.65, (0.0, -1.0)),
    ]
    for f_idx, (sx_ft, sy_ft), sz, (nx, ny) in facade_sconces:
        xm, ym = local_m(sx_ft, sy_ft)
        add_wall_sconce(k, xm + nx * 0.064, ym + ny * 0.064, sz, nx, ny, floor=f_idx, power=9.0, owner='t9/facade-sconces')

    # Subtle teak top handrail along the stair & atrium white balustrades (bridges modern & traditional!)
    for ra_ft, rb_ft in (
        ((20.5, 25.0), (30.5, 25.0)),
        ((20.5, 25.0), (20.5, 33.0)),
        ((30.5, 25.0), (30.5, 33.0)),
    ):
        rline = LineString([local_m(*ra_ft), local_m(*rb_ft)])
        k.poly_mesh(rline.buffer(0.036, cap_style=3, join_style=2), H + 1.045, H + 1.09, 'bp2-teak', 1, 'railing', owner='u_family_gallery/handrail-cap')

    # -----------------------------------------------------------------------
    # E. Bungalow Part 2 Open Terraces (First & Second Floor Verandah Feel!)
    # -----------------------------------------------------------------------
    u_room = {'id': 'u_large_terrace', 'floor': 1}
    s_room = {'id': 's_open_terrace', 'floor': 2}

    # --- 1. First-Floor Covered North Verandah Terrace (x=18..43.8', y=0.25..7.9') ---
    # Continuous warm slatted-teak soffit under the 2nd-floor cantilevered overhang + flush downlights!
    f1_soff_z = 2 * H - 0.222
    sv1_x0, sv1_y0, sv1_x1, sv1_y1 = box_m(23.1, 0.28, 43.8, 7.85)
    add_slatted_soffit(k, sv1_x0, sv1_y0, sv1_x1, sv1_y1, z_slat_bot=f1_soff_z, slat_run_axis='x', floor=1, owner='u_large_terrace/soffit')
    sv1w_x0, sv1w_y0, sv1w_x1, sv1w_y1 = box_m(18.15, 2.15, 23.1, 8.85)
    add_slatted_soffit(k, sv1w_x0, sv1w_y0, sv1w_x1, sv1w_y1, z_slat_bot=f1_soff_z, slat_run_axis='x', floor=1, owner='u_large_terrace/soffit')
    add_recessed_downlights(
        k,
        [local_m(x_l, y_l) for x_l in (26.0, 31.5, 37.0, 41.8) for y_l in (2.3, 5.7)] + [local_m(20.6, 5.2)],
        z_soffit_bot=f1_soff_z, floor=1, power=14.0, owner='u_large_terrace/lights',
    )
    # Four crisp Bungalow Part 2 ivory square veranda columns supporting the 2nd-floor north overhang
    for ci_1, (cx_ft, cy_ft) in enumerate(((23.25, 0.42), (30.10, 0.42), (36.95, 0.42), (43.55, 0.42))):
        cx_m, cy_m = local_m(cx_ft, cy_ft)
        _add_bp2_column(k, cx_m, cy_m, H + 0.028, f1_soff_z, floor=1,
                        owner=f'u_large_terrace/bp2-col-{ci_1}', width=0.24, sconce_dir=(1.0, 0.0), sconce_z=H + 1.62)

    # Elevated hanging teak-and-brass jhoola swing on the 1st-floor covered north verandah
    # (north balcony kept wide open for strolling — no extra chairs/table clutter!)
    u_jh = _add_elevated_jhoola(k, local_m(40.6, 4.25), rot=0.0, z_floor=H + 0.028,
                                ceiling_z=f1_soff_z, length=1.24, depth=0.56, floor=1, owner='u_large_terrace/north-jhoola')
    k.furnishing('f1-verandah-jhoola', u_room, u_jh)

    # --- 2. First-Floor East Terrace Louvered Pavilion Pergola (outside Study slider, clear of crown trim!) ---
    ep_x0, ep_y0, ep_x1, ep_y1 = box_m(39.85, 10.6, 46.25, 20.8)
    _add_bp2_louvered_pergola(
        k, ep_x0, ep_y0, ep_x1, ep_y1,
        z_base=H + 0.028, col_h=2.54, floor=1,
        owner='u_large_terrace/bp2-pergola', louver_axis='y', overhang=0.16, n_lanterns=2,
        skip_mid_sides=('w',),
    )
    # Minimal airy seating under 1st-floor east pergola: ONLY 2 slim lounge chairs tucked slightly east (no bench/table!)
    erg_x0, erg_y0, erg_x1, erg_y1 = box_m(41.5, 11.7, 45.4, 19.7)
    k.rect((erg_x0, erg_y0, H + 0.048, erg_x1, erg_y1, H + 0.055), 'bp2-rug', 1, 'rug', owner='u_large_terrace')
    ec1 = add_lounge_chair(k, local_m(43.35, 12.65), rot=math.pi / 2.0, floor=1, owner='u_large_terrace/east-chair-n', z_offset=H + 0.055)
    ec2 = add_lounge_chair(k, local_m(43.35, 18.75), rot=-math.pi / 2.0, floor=1, owner='u_large_terrace/east-chair-s', z_offset=H + 0.055)
    k.furnishing('f1-east-chair-n', u_room, ec1)
    k.furnishing('f1-east-chair-s', u_room, ec2)

    # Just 2 slim parapet-edge bougainvillea accent troughs (zero walkway obstruction!)
    for bi, (bx_ft, by_ft, rot_b) in enumerate((
        (33.5, 0.72, math.pi / 2.0),
        (46.20, 30.0, 0.0),
    )):
        xm, ym = local_m(bx_ft, by_ft)
        _add_bougainvillea_planter(k, xm, ym, H + 0.028, 1.05, 0.32, 0.38, rot=rot_b, floor=1,
                                   owner=f'u_large_terrace/boug-{bi}', seed=10 + bi)

    # --- 3. Second-Floor North Hero Terrace Pavilion Pergola (signature Bungalow Part 2 silhouette!) ---
    sp_x0, sp_y0, sp_x1, sp_y1 = box_m(22.6, 0.85, 36.4, 7.10)
    _add_bp2_louvered_pergola(
        k, sp_x0, sp_y0, sp_x1, sp_y1,
        z_base=2 * H + 0.028, col_h=2.58, floor=2,
        owner='s_open_terrace/bp2-pergola', louver_axis='x', overhang=0.18, n_lanterns=2,
        skip_mid_sides=('s',),
    )
    # Minimal airy seating beneath hero 2nd-floor pergola: ONLY 2 well-spaced slatted-teak lounge chairs on rug!
    srg_x0, srg_y0, srg_x1, srg_y1 = box_m(24.6, 2.15, 34.4, 5.65)
    k.rect((srg_x0, srg_y0, 2 * H + 0.048, srg_x1, srg_y1, 2 * H + 0.055), 'bp2-rug', 2, 'rug', owner='s_open_terrace')
    for cname, cpt, crot in (
        ('chair-nw', (26.25, 3.90), math.pi),
        ('chair-ne', (32.75, 3.90), 0.0),
    ):
        cf = add_lounge_chair(k, local_m(*cpt), rot=crot, floor=2, owner=f's_open_terrace/{cname}', z_offset=2 * H + 0.055)
        k.furnishing(f'f2-{cname}', s_room, cf)

    # Keep the flush warm timber deck inlay on the 2nd-floor east terrace completely open for walking (no clutter!)
    es_x0, es_y0, es_x1, es_y1 = box_m(35.8, 11.8, 42.2, 20.6)
    k.rect((es_x0, es_y0, 2 * H + 0.028, es_x1, es_y1, 2 * H + 0.042), 'terrace_wood_deck', 2, 'floor',
           's-east-terrace-deck', 's_open_terrace')

    # Minimal parapet-edge bougainvillea accents keeping Bungalow Part 2 terrace charm with maximum walking area
    xm_p, ym_p = local_m(38.4, 1.15)
    add_sculpted_planter(k, xm_p, ym_p, 2 * H + 0.028, 0.19, 0.44, 'bp2-planter-charcoal', style='areca',
                         floor=2, owner='s_open_terrace/f2-pal-ne')
    for bi, (bx_ft, by_ft, rot_b) in enumerate((
        (33.0, 0.56, math.pi / 2.0),
        (43.25, 22.0, 0.0),
    )):
        xm, ym = local_m(bx_ft, by_ft)
        _add_bougainvillea_planter(k, xm, ym, 2 * H + 0.028, 1.15, 0.32, 0.38, rot=rot_b, floor=2,
                                   owner=f's_open_terrace/boug-{bi}', seed=30 + bi)

    # Jodhpur-sandstone collar coping around the 13.5' x 8' raised glazed sunroof curb:
    # Overhangs ONLY the exposed east terrace side (-Y); held strictly inside shared wall planes on N/S/W
    # so zero coping ledge protrudes into s_office_tv_hall, s_lobby_passage, or s_stair_lobby!
    sr_x0, sr_y0, sr_x1, sr_y1 = box_m(20.5, 25.0, 34.0, 33.0)
    sr_outer = box(sr_x0 - 0.054, sr_y0 - 0.145, sr_x1 + 0.054, sr_y1 + 0.054)
    sr_inner = box(sr_x0 + 0.045, sr_y0 + 0.045, sr_x1 - 0.045, sr_y1 - 0.045)
    k.poly_mesh(sr_outer.difference(sr_inner), 2 * H + 0.34, 2 * H + 0.39, 'bp2-jodhpur-trim', 2, 'coping',
                't9-sunroof-jodhpur-cap', 's_raised_rooflight')

    # -----------------------------------------------------------------------
    # F. Named Showcase Cameras (including open connected vista & both sliders!)
    # -----------------------------------------------------------------------
    def cam(eye_ft, target_ft, z_eye, z_target, fov=54):
        ex, ey = local_m(*eye_ft)
        tx, ty = local_m(*target_ft)
        return {'position': [round(ex, 3), round(ey, 3), round(z_eye, 3)],
                'target': [round(tx, 3), round(ty, 3), round(z_target, 3)],
                'fov': fov}

    scene['cameras'].update({
        'open_drawing_living': cam((12.4, 5.4), (14.2, 23.8), 1.54, 1.12, 62),
        'living_to_drawing': cam((19.0, 22.5), (12.4, 6.2), 1.52, 1.16, 62),
        'living_to_icu': cam((15.8, 21.8), (33.5, 16.8), 1.52, 1.24, 58),
        'icu_to_living': cam((35.0, 18.6), (17.5, 14.8), 1.52, 1.24, 64),
        'north_gully': cam((21.8, 2.15), (7.5, 2.25), 1.48, 1.22, 58),
        'verandah_closeup': cam((31.0, -7.2), (29.8, 8.8), 1.72, 1.52, 50),
        'verandah': cam((37.6, 3.6), (22.0, 6.2), 1.52, 1.28, 58),
        'terrace_pergola': cam((41.5, -5.5), (28.5, 5.0), 2 * H + 2.4, 2 * H + 1.35, 48),
        'east_terrace': cam((44.5, 26.5), (41.8, 12.5), H + 1.56, H + 1.32, 56),
        'north_terrace': cam((40.0, 4.0), (22.0, 4.5), 2 * H + 1.54, 2 * H + 1.26, 56),
        'icu': cam((35.6, 17.5), (24.0, 14.5), 1.50, 1.24, 62),
        'drawing_room': cam((19.0, 14.6), (11.8, 5.8), 1.50, 1.14, 62),
    })

    # Retag overhead recessed ceiling downlights as `role='downlight'` so dollhouse cutaways hide them cleanly
    for node in k.nodes:
        if node.get('role') == 'fixture' and node.get('scale', [0, 0, 1])[2] <= 0.03:
            ow = str(node.get('owner', ''))
            if ow in ('living_hall/open-beams', 'outside_gully/lights', 'verandah/t9-lights', 'car_porch/lights', 'u_large_terrace/lights'):
                node['role'] = 'downlight'

    # Assign unique IDs to any auto-numbered `object-*` nodes while preserving explicit `t9-*` IDs used by door_motion
    id_remap: dict[str, str] = {}
    for i, node in enumerate(k.nodes):
        if node['id'].startswith('object-'):
            new_id = f't9-detail-{i}'
            id_remap[node['id']] = new_id
            node['id'] = new_id
    for m_spec in scene.get('door_motion', {}).values():
        for part in m_spec.get('parts', []):
            part['ids'] = [id_remap.get(nid, nid) for nid in part.get('ids', [])]
        for layer in m_spec.get('layers', []):
            layer['ids'] = [id_remap.get(nid, nid) for nid in layer.get('ids', [])]

    scene['nodes'].extend(k.nodes)
    scene['assets'].update(k.assets)
    scene['lights'].extend(k.lights)
    scene['vegetation'][:] = []
    scene['furniture'].extend(k.furniture)
    scene['colliders'].extend(k.colliders)
    scene['editables'].extend(k.editables)

    return scene
