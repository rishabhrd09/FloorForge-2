"""Tirumala 10: Modern-traditional NE corner home with Central East Arrival,
flush North-Boundary Utilization (y=0'), mandatory 5'0" NE Water Boring Court,
connected 469 sq ft open Drawing–Living great room (593 sq ft with Dining),
NE Boutique Home ICU suite with interactive 3-panel ultra-clear glass sliders,
expanded 190.0 sq ft merged double-height Living–Dining Great Atrium with
cantilevered glass-and-teak mezzanine sky-bridges (Permutation B), and a
216.25 sq ft raised louvered glazed sunroof skylight.

Evolved from Tirumala 9's Bungalow Part 2 modern-traditional material palette
(warm off-white ivory stucco, stone-grey plinth, honed limestone, Jodhpur
sandstone trim, matte-charcoal fascia/sconces, fluted warm teak soffits &
louvered pavilions, and uncluttered minimal verandahs/terraces).
"""
from __future__ import annotations

import json
import math
import random

import numpy as np
import trimesh
from shapely.affinity import scale as shp_scale
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

from .bp2_verandah_style import (
    _beam_owned,
    _lathe,
    _rbox,
    add_bp2_main_double_door,
    add_coffee_table,
    add_jhoola,
    add_lounge_chair,
    add_recessed_downlights,
    add_sculpted_planter,
    add_slatted_soffit,
    add_wall_sconce,
    register_bp2_verandah_materials,
)
from .custom_plan import geometry, regions
from .modular_kitchen import straight_run_kitchen
from .scene_kit import Kit as SceneKit
from .spaces import NON_WALKABLE, OUTDOOR, SPACE_REGISTRY
from .tirumala_7 import (
    FLOOR_H_MM,
    FT,
    HALF_WALL_MM,
    PLINTH_M,
    PLINTH_MM,
    PORCH_DROP_MM,
    PORCH_Z,
    WALL_MM,
    _add_bath_fittings,
    _add_bed_assembly,
    _add_curtains_and_pelmet,
    _add_tv_wall_assembly,
    _build_honda_city_sedan,
    _build_sloped_ramp_mesh,
    _build_stair_294,
    _register_video_materials,
    box_m,
    box_mm,
    local_m,
    local_mm,
    poly_coords_mm,
)
from .tirumala_9 import (
    T9_MATERIALS,
    WET_ROOMS,
    _add_bougainvillea_planter,
    _add_bp2_column,
    _add_bp2_louvered_pergola,
    _add_elevated_jhoola,
    _add_entry_console,
    _build_bypass_4panel_glass_slider,
    _upgrade_upper_terrace_sliders,
)

__all__ = [
    'FLOOR_H_MM',
    'FT',
    'ICU_VERANDAH_SLIDER_SPAN_FT',
    'ICU_VERANDAH_SLIDER_WIDTH_FT',
    'ICU_WEST_OPAQUE_RATIO',
    'ICU_WEST_SLIDER_RATIO',
    'ICU_WEST_SLIDER_SPAN_FT',
    'ICU_WEST_SLIDER_WIDTH_FT',
    'ICU_WEST_WALL_LEN_FT',
    'NE_BORING_SETBACK_FT',
    'PLINTH_MM',
    'PORCH_DROP_MM',
    'SLIDER_HEIGHT_MM',
    'WALL_MM',
    'build_tirumala_10_plan_reference',
    'compile_tirumala_10_plan',
    'coordinate_levels',
    'local_m',
    'local_mm',
    'make_tirumala_10_scene',
]

# Mandatory NE open-to-sky water boring setback strip (x=45..50', y=0..12' = 60 sq ft)
NE_BORING_SETBACK_FT = 5.0

# Ground-floor Home ICU interactive sliding glass door dimensions
# 1. West wall (x=26.0', y=0.0..12.0', 12.0' long):
#    North 55.0% opaque (y=0.00..6.36' + 0.24' south corner bearing = 6.60')
#    + South 45.0% ultra-clear 3-panel sliding glass door (y=6.36..11.76' = 5.40' = 1645.9 mm)
ICU_WEST_WALL_LEN_FT = 12.0
ICU_WEST_SLIDER_SPAN_FT = (6.36, 11.76)
ICU_WEST_SLIDER_WIDTH_FT = 5.40
ICU_WEST_SLIDER_RATIO = 0.45
ICU_WEST_OPAQUE_RATIO = 0.55
ICU_WEST_SLIDER_PANELS = 3

# 2. Verandah-facing south wall (y=12.0', x=26.0..33.5', 7.5' shared with Central Verandah):
#    3-panel ultra-clear sliding glass door (x=26.22..33.22' = 7.00' = 2133.6 mm)
#    Stacking east onto solid x=33.5..45.0' wall separating Home ICU from Car Porch.
ICU_VERANDAH_SLIDER_SPAN_FT = (26.22, 33.22)
ICU_VERANDAH_SLIDER_WIDTH_FT = 7.00
ICU_VERANDAH_SLIDER_PANELS = 3

# Single centered modern 3-bay panoramic east window facing the 5' NE boring/garden court
ICU_EAST_WINDOW_SPAN_FT = (2.00, 10.00)  # 8.00' (2438 mm), centered on y=6.0'
SLIDER_HEIGHT_MM = 2550

# Car porch step-down opening (leaving 120+ mm bearing under verandah colonnade at x=33.63' & walls y=12/24')
PORCH_CUT_FT = (34.02, 12.20, 50.00, 23.80)
# Recessed transition-step notches & south sliding-car-gate track pocket (keeps steps & gate unburied while car porch stays flush!)
BORING_STEP_NOTCH_FT = (45.35, 11.20, 48.55, 12.20)
EAST_GULLY_STEP_NOTCH_FT = (47.15, 23.80, 49.05, 24.75)
SLIDING_GATE_POCKET_FT = (49.24, 23.80, 49.53, 32.65)


def _porch_recess_mm() -> Polygon:
    return unary_union([
        box_mm(*PORCH_CUT_FT),
        box_mm(*BORING_STEP_NOTCH_FT),
        box_mm(*EAST_GULLY_STEP_NOTCH_FT),
        box_mm(*SLIDING_GATE_POCKET_FT),
    ])

# Double-height atrium voids (exact Permutation B merged L-shaped Living–Dining Great Atrium)
# Living bay: [12.0, 23.0] x [15.5, 25.5] = 110.0 sq ft
# Dining bay F1: [20.5, 30.0] x [24.25, 33.0] = 83.125 sq ft (overlap 3.125 -> net 190.0 sq ft)
# Dining skylight F2: [20.5, 33.0] x [24.25, 33.0] = 109.375 sq ft (overlap 3.125 -> net 216.25 sq ft)
LIVING_VOID_FT = (12.0, 15.5, 23.0, 25.5)
DINING_VOID_F1_FT = (20.5, 24.25, 30.0, 33.0)
DINING_VOID_F2_FT = (20.5, 24.25, 33.0, 33.0)

# Central East Honda City sedan parked facing EAST (-Y_scene) in south bay beside 4'3" north walkway
CAR_CENTER_FT = (41.68, 20.15)


def _room_kind_map_t10() -> dict[str, str]:
    return {
        # Ground floor (exact 2,000.0 sq ft partition)
        'caregiver': 'bedroom',
        'drawing_room': 'drawing-room',
        'living_hall': 'living',
        'home_icu': 'care-room',
        'ne_boring_court': 'courtyard',
        'caregiver_bath': 'bathroom',
        'master_bath': 'bathroom',
        'verandah': 'veranda',
        'car_porch': 'outer-lobby',
        'west_gully': 'courtyard',
        'master_bedroom': 'bedroom',
        'bedroom_entry': 'foyer',
        'dining_hall': 'dining',
        'kitchen': 'kitchen',
        'stair': 'stair',
        'store': 'store',
        'wash_area': 'utility',
        'east_setback': 'courtyard',
        # First floor (Permutation B — split simple-polygon gallery ring, zero interior holes)
        'u_master_bedroom': 'bedroom',
        'u_dressing': 'dress',
        'u_en_suite': 'bathroom',
        'u_study_meditation': 'study',
        'u_family_gallery': 'inner-lobby',
        'u_east_bridge': 'inner-lobby',
        'u_open_to_below': 'void',
        'u_shared_bath': 'bathroom',
        'u_medium_bedroom': 'bedroom',
        'u_stair': 'stair',
        'u_large_terrace': 'terrace',
        # Second floor
        's_office_tv_hall': 'family',
        's_lobby_passage': 'inner-lobby',
        's_stair_lobby': 'stair',
        's_raised_rooflight': 'void',
        's_open_terrace': 'terrace',
    }


def _void_f1_mm() -> Polygon:
    return unary_union([box_mm(*LIVING_VOID_FT), box_mm(*DINING_VOID_F1_FT)])


def _void_f2_mm() -> Polygon:
    return unary_union([box_mm(*LIVING_VOID_FT), box_mm(*DINING_VOID_F2_FT)])


def _f1_outline_mm() -> Polygon:
    return unary_union([
        box_mm(0.0, 0.0, 45.0, 12.0),   # Leaves 5'0" NE boring court (x=45..50, y=0..12) open-to-sky
        box_mm(0.0, 12.0, 47.0, 26.0),  # Central east elevated terrace overhangs car porch to x=47'
        box_mm(2.0, 26.0, 47.0, 40.0),  # Leaves 2' west gully & 3' east kitchen gully open-to-sky
    ])


def _f2_outline_mm() -> Polygon:
    return unary_union([
        box_mm(0.0, 0.0, 44.0, 12.0),   # NE hero terrace steps back to x=44' (6' east setback; boring court open)
        box_mm(0.0, 12.0, 37.0, 24.0),  # Steps back at x=37' so F1 East pergola (x=37.4..46.2') is open-to-sky!
        box_mm(0.0, 24.0, 44.0, 26.0),  # South return to x=44' SE sun terrace
        box_mm(2.0, 26.0, 44.0, 40.0),  # Leaves 2' west gully & 6' east setback open-to-sky
    ])


def build_tirumala_10_plan_reference() -> dict:
    """Return the authoritative 3-floor `plan-reference.json` specification for Tirumala 10."""
    return {
        'sample_id': 'tirumala-10',
        'title': (
            'Tirumala 10 — 50′ × 40′ Modern-Traditional NE Corner Home '
            '(Central East Arrival, Flush North Facade, 5′ NE Boring Court, '
            '469 sq ft Open Drawing–Living, Boutique Home ICU & 190 sq ft Double-Height Atrium)'
        ),
        'inspired_by': ['tirumala-9', 'bungalow-part-2'],
        'coordinate_system': {
            'plot_width_x_ft': 50.0,
            'plot_depth_y_ft': 40.0,
            'plot_width_x_mm': 15240.0,
            'plot_depth_y_mm': 12192.0,
            'plot_area_sqft': 2000.0,
            'pdf_x_axis': 'feet east of west plot line (0..50)',
            'pdf_y_axis': 'feet south of north plot line (0..40)',
            'floorforge_local_transform': 'X_mm = (40 - y_ft) * 304.8 (+X north), Y_mm = (50 - x_ft) * 304.8 (+Y west)',
        },
        'wall_thickness_mm': {
            'external_mm': 120,
            'internal_mm': 120,
            'parapet_mm': 120,
            'slab_depth_mm': 180,
            'parapet_height_mm': 1080,
            'guard_height_mm': 1080,
        },
        'vertical_alignment': {
            'storeys': 3,
            'plinth_height_mm': int(PLINTH_MM),
            'car_porch_drop_mm': int(PORCH_DROP_MM),
            'floor_to_floor_height_mm': int(FLOOR_H_MM),
            'slab_thickness_mm': 180,
            'clear_room_height_mm': 2970,
            'level_elevations_mm': {
                'colony_road_ngl': -600,
                'car_porch': -220,
                'ground': 0,
                'first': 3150,
                'second': 6300,
                'second_roof_slab': 9450,
            },
            'ne_boring_court': {
                'x_ft': [45.0, 50.0],
                'y_ft': [0.0, 12.0],
                'size_ft': [5.0, 12.0],
                'area_sqft': 60.0,
                'open_to_sky_all_storeys': True,
            },
            'light_shaft': {
                'chosen_permutation': 'B',
                'living_void_ft': {'x_ft': [12.0, 23.0], 'y_ft': [15.5, 25.5], 'area_sqft': 110.0},
                'dining_void_f1_ft': {'x_ft': [20.5, 30.0], 'y_ft': [24.25, 33.0], 'area_sqft': 83.125},
                'merged_f1_area_sqft': 190.0,
                'ratio_vs_tirumala_9': 2.375,
                'dining_skylight_f2_ft': {'x_ft': [20.5, 33.0], 'y_ft': [24.25, 33.0], 'area_sqft': 109.375},
                'merged_f2_skylight_area_sqft': 216.25,
                'sun_breaker_louvers': True,
                'mezzanine_gallery_widths': {
                    'note': 'Nominal structural width is wall-centerline to void edge; finished clear width deducts 60 mm plaster half-wall and 74 mm balustrade offset+teak handrail cap (plus 42 mm fluted-teak panel along the south half of the east dining bridge).',
                    'north_bridge': {'nominal_ft': 3.50, 'clear_m': 0.933, 'clear_ft': 3.06},
                    'west_gallery_north': {'nominal_ft': 4.00, 'clear_m': 1.085, 'clear_ft': 3.56},
                    'west_gallery_south': {'nominal_ft': 6.50, 'clear_m': 1.847, 'clear_ft': 6.06},
                    'sw_corridor': {'nominal_ft': 3.50, 'clear_m': 0.933, 'clear_ft': 3.06},
                    'stair_arrival_bridge': {'nominal_ft': 3.50, 'clear_m': 0.933, 'clear_ft': 3.06},
                    'east_living_bridge': {'nominal_ft': 3.50, 'clear_m': 0.933, 'clear_ft': 3.06},
                    'se_verandah_bridge': {'nominal_ft': 3.75, 'clear_m': 1.009, 'clear_ft': 3.31},
                    'east_dining_bridge': {'nominal_ft': 4.00, 'clear_m': 1.085, 'clear_ft': 3.56, 'clear_beside_fluted_wall_m': 1.043},
                },
            },
            'stair': {
                'type': 'Three-flight U-turn stair (south, west, north)',
                'well_x_ft': [17.0, 33.0],
                'well_y_ft': [33.0, 40.0],
                'flight_width_ft': 3.5,
                'flight_width_mm': 1066.8,
                'ground_to_first_tread_sequence': [1, 9, 4],
                'first_to_second_tread_sequence': [2, 9, 4],
                'risers_f0': 17,
                'risers_f1': 18,
            },
        },
        'structural_column_grid': {
            'x_axes_ft': [0.0, 5.5, 8.5, 17.0, 24.0, 26.0, 33.5, 45.0, 47.0],
            'y_axes_ft': [0.0, 12.0, 18.0, 24.0, 26.0, 33.0, 35.0, 40.0],
            'plumbing_wet_stack_x_ft': [0.0, 5.5],
            'transfer_beams': [
                'y=12.0 ft (x=8.5..24.0 ft) — supports F1 u_master_bedroom south wall & North Sky-Bridge',
                'x=20.0 ft (y=0.0..12.0 ft) — supports F1 u_master_bedroom east wall over open Drawing/Living North Bay',
                'Perimeter double-height atrium ring girders along x=12.0, 20.5, 23.0, 30.0 ft and y=15.5, 24.25, 25.5, 33.0 ft',
                'Short 2 ft collector beam at y=12.0 ft between x=24.0 (verandah pier) and x=26.0 (ICU west wall)',
            ],
            'disclaimer': (
                'Conceptual layout grid only. Exact column sections, steel reinforcement, footings, transfer beam '
                'depths, cantilever slabs, wide slider lintels, and borewell clearance isolation must be engineered '
                'by a licensed structural engineer prior to construction.'
            ),
        },
        'municipal_setback_note': (
            'The flush north facade (y=0.0 ft) and modest projecting cornice hoods (0.36 m) align directly along '
            'the North Colony Road plot line. Zero front/side road setback and any chhajja projection require '
            'explicit local municipal development-control / building-bye-law verification and approval before construction.'
        ),
        'floor_1_permutations': [
            {
                'id': 'A',
                'name': 'Split-Bar Dual Voids',
                'void_sqft': 128.0,
                'summary': 'Separate Dining (72 sq ft) and Living (56 sq ft) slots split by a solid bridge at y=22..25 ft.',
                'verdict': 'Rejected — fragments the double-height spatial volume and shadows the mid-hall transition.',
            },
            {
                'id': 'B',
                'name': 'Merged Diagonal L-Shaped Living–Dining Great Atrium + 360° Cantilevered Glass Mezzanine',
                'void_sqft': 190.0,
                'summary': (
                    'Seamlessly joins Living Void (12..23 x 15.5..25.5) and Dining Void (20.5..30 x 24.25..33) = 190.0 sq ft '
                    '(2.38x Tirumala 9), ringed by an uninterrupted indoor glass-and-teak gallery loop '
                    '(3\'6"–4\'0" nominal centerline width; 0.93–1.09 m / 3\'1"–3\'7" finished clear between plaster and teak handrail, 1.85 m along SW bay), '
                    'corner-separated bedrooms, 100% stacked x=5.5 ft wet wall, and open-to-sky 5\' NE boring court + F1 east pergola.'
                ),
                'verdict': 'CHOSEN — best balance of structural load path, daylight penetration, acoustic bedroom privacy, full indoor loop, and double-height drama.',
            },
            {
                'id': 'C',
                'name': 'Wide Transverse E–W Living Slot',
                'void_sqft': 176.0,
                'summary': 'Single 22 ft wide slot (x=9..31, y=19..27) spanning east-west across the house center.',
                'verdict': 'Rejected — requires excessive long-span drop beams (>550 mm), cuts indoor circulation to NE suite, and loses direct skylight over the dining table.',
            },
        ],
        'floors': {
            'ground': {
                'level_index': 0,
                'elevation_mm': 0,
                'rooms': {
                    'caregiver': {'name': 'Caregiver room', 'x_ft': [0.0, 8.5], 'y_ft': [0.0, 12.0]},
                    'drawing_room': {'name': 'Drawing room', 'x_ft': [8.5, 20.0], 'y_ft': [0.0, 12.0]},
                    'living_hall': {
                        'name': 'Living hall',
                        'x_ft': [5.5, 24.0],
                        'y_ft': [12.0, 26.0],
                        'extra_boxes_ft': [[20.0, 0.0, 26.0, 12.0]],
                        'note': 'Merged seamlessly with living_north_bay (x=20..26, y=0..12 = 72 sq ft) for 331 sq ft (469 sq ft with open Drawing Room; 593 sq ft with Dining Hall).',
                    },
                    'home_icu': {'name': 'Home ICU', 'x_ft': [26.0, 45.0], 'y_ft': [0.0, 12.0]},
                    'ne_boring_court': {'name': 'NE boring court (5′)', 'x_ft': [45.0, 50.0], 'y_ft': [0.0, 12.0]},
                    'caregiver_bath': {'name': 'Caregiver bath', 'x_ft': [0.0, 5.5], 'y_ft': [12.0, 18.0]},
                    'master_bath': {'name': 'Master bath', 'x_ft': [0.0, 5.5], 'y_ft': [18.0, 26.0]},
                    'verandah': {'name': 'Central verandah', 'x_ft': [24.0, 33.5], 'y_ft': [12.0, 24.0]},
                    'car_porch': {'name': 'East car porch', 'x_ft': [33.5, 50.0], 'y_ft': [12.0, 24.0]},
                    'west_gully': {'name': 'West gully', 'x_ft': [0.0, 2.0], 'y_ft': [26.0, 40.0]},
                    'master_bedroom': {'name': 'Master bedroom', 'x_ft': [2.0, 17.0], 'y_ft': [26.0, 40.0]},
                    'bedroom_entry': {'name': 'Bedroom entry', 'x_ft': [17.0, 21.0], 'y_ft': [26.0, 33.0]},
                    'dining_hall': {
                        'name': 'Dining atrium',
                        'x_ft': [24.0, 35.0],
                        'y_ft': [24.0, 33.0],
                        'extra_boxes_ft': [[21.0, 26.0, 24.0, 33.0], [33.0, 33.0, 35.0, 35.0]],
                    },
                    'kitchen': {'name': 'Kitchen', 'x_ft': [35.0, 47.0], 'y_ft': [24.0, 35.0]},
                    'stair': {'name': 'Staircase', 'x_ft': [17.0, 33.0], 'y_ft': [33.0, 40.0]},
                    'store': {'name': 'Store room', 'x_ft': [33.0, 40.0], 'y_ft': [35.0, 40.0]},
                    'wash_area': {'name': 'Wash & utility', 'x_ft': [40.0, 47.0], 'y_ft': [35.0, 40.0]},
                    'east_setback': {'name': 'East gully (3′)', 'x_ft': [47.0, 50.0], 'y_ft': [24.0, 40.0]},
                },
                'walls_ft': [
                    # Flush north facade wall along y=0.0' (x=0..45', stopping at 5' NE boring court)
                    [[0.0, 0.0], [45.0, 0.0]],
                    # West exterior wall (x=0.0', y=0..26')
                    [[0.0, 0.0], [0.0, 26.0]],
                    # Caregiver room partitions (east x=8.5', south y=12.0')
                    [[8.5, 0.0], [8.5, 12.0]],
                    [[0.0, 12.0], [8.5, 12.0]],
                    # Continuous straight West Plumbing Stack (x=5.5', y=12..26') + bath divider y=18.0'
                    [[5.5, 12.0], [5.5, 26.0]],
                    [[0.0, 18.0], [5.5, 18.0]],
                    # Home ICU enclosure (west x=26.0' with 45% slider, east x=45.0' facing boring court, south y=12.0' from x=24..45')
                    [[26.0, 0.0], [26.0, 12.0]],
                    [[45.0, 0.0], [45.0, 12.0]],
                    [[24.0, 12.0], [45.0, 12.0]],
                    # Central Verandah west wall (x=24.0', y=12..24') with paired main double doors
                    [[24.0, 12.0], [24.0, 24.0]],
                    # Central Verandah / Car Porch south wall (y=24.0', x=24..47') separating Dining & Kitchen
                    [[24.0, 24.0], [47.0, 24.0]],
                    # Preserved exact South Core walls (Tirumala 9 footprint)
                    [[47.0, 24.0], [47.0, 35.0]],
                    [[0.0, 26.0], [17.0, 26.0]],
                    [[2.0, 26.0], [2.0, 40.0]],
                    [[17.0, 26.0], [17.0, 40.0]],
                    [[2.0, 40.0], [49.8, 40.0]],
                    [[33.0, 35.0], [47.0, 35.0]],
                    [[33.0, 35.0], [33.0, 40.0]],
                    [[40.0, 35.0], [40.0, 40.0]],
                ],
                'doors': [
                    {'id': 'caregiver_bath_door', 'type': 'door', 'wall': 'y=12.0', 'span_ft': [1.8, 4.4], 'width_ft': 2.6},
                    {'id': 'caregiver_hall_door', 'type': 'door', 'wall': 'y=12.0', 'span_ft': [5.7, 8.3], 'width_ft': 2.6},
                    {'id': 'main_double_doors', 'type': 'double_door', 'wall': 'x=24.0', 'span_ft': [14.6, 20.2], 'width_ft': 5.6},
                    {
                        'id': 'icu_west_slider',
                        'type': 'sliding_glass_door',
                        'wall': 'x=26.0',
                        'span_ft': list(ICU_WEST_SLIDER_SPAN_FT),
                        'width_ft': ICU_WEST_SLIDER_WIDTH_FT,
                    },
                    {
                        'id': 'icu_verandah_slider',
                        'type': 'sliding_glass_door',
                        'wall': 'y=12.0',
                        'span_ft': list(ICU_VERANDAH_SLIDER_SPAN_FT),
                        'width_ft': ICU_VERANDAH_SLIDER_WIDTH_FT,
                    },
                    {'id': 'master_bath_door', 'type': 'door', 'wall': 'y=26.0', 'span_ft': [2.3, 5.0], 'width_ft': 2.7},
                    {'id': 'master_west_gully_door', 'type': 'door', 'wall': 'x=2.0', 'span_ft': [27.0, 29.8], 'width_ft': 2.8},
                    {'id': 'master_bedroom_door', 'type': 'door', 'wall': 'x=17.0', 'span_ft': [27.2, 30.6], 'width_ft': 3.4},
                    {'id': 'store_door', 'type': 'door', 'wall': 'y=35.0', 'span_ft': [35.4, 38.2], 'width_ft': 2.8},
                    {'id': 'wash_area_door', 'type': 'door', 'wall': 'y=35.0', 'span_ft': [40.8, 43.6], 'width_ft': 2.8},
                ],
                'windows': [
                    # Flush North Colony Road frontage windows (aligned vertically with First Floor!)
                    {'id': 'caregiver_north_window', 'wall': 'y=0.0', 'span_ft': [2.2, 6.2], 'width_ft': 4.0},
                    {'id': 'drawing_north_window', 'wall': 'y=0.0', 'span_ft': [10.6, 17.8], 'width_ft': 7.2},
                    {'id': 'living_north_bay_window', 'wall': 'y=0.0', 'span_ft': [21.2, 24.8], 'width_ft': 3.6},
                    {'id': 'icu_north_window', 'wall': 'y=0.0', 'span_ft': [30.2, 37.8], 'width_ft': 7.6},
                    # Home ICU 3-bay modern panoramic east window onto 5' NE boring/garden court
                    {'id': 'icu_east_window_1', 'wall': 'x=45.0', 'span_ft': list(ICU_EAST_WINDOW_SPAN_FT), 'width_ft': 8.0},
                    # High frosted clerestory strip blocking parked-car headlights from shining onto ICU bed
                    {'id': 'icu_south_clerestory', 'wall': 'y=12.0', 'span_ft': [36.8, 43.2], 'width_ft': 6.4},
                    # Tall French-casement glazed bay pulling Central Verandah daylight into Double-Height Dining Atrium
                    {'id': 'verandah_dining_french_bay', 'wall': 'y=24.0', 'span_ft': [25.2, 32.4], 'width_ft': 7.2},
                    # West wet-wall & bedroom windows
                    {'id': 'caregiver_west_window', 'wall': 'x=0.0', 'span_ft': [4.0, 7.6], 'width_ft': 3.6},
                    {'id': 'caregiver_bath_high_window', 'wall': 'x=0.0', 'span_ft': [13.8, 16.4], 'width_ft': 2.6},
                    {'id': 'master_bath_high_window', 'wall': 'x=0.0', 'span_ft': [20.5, 23.5], 'width_ft': 3.0},
                    {'id': 'master_west_window', 'wall': 'x=2.0', 'span_ft': [31.5, 37.0], 'width_ft': 5.5},
                    # Preserved Kitchen east windows over the 840 mm quartz platform (y=24..35')
                    {'id': 'kitchen_east_window_1', 'wall': 'x=47.0', 'span_ft': [24.7, 28.0], 'width_ft': 3.3},
                    {'id': 'kitchen_east_window_2', 'wall': 'x=47.0', 'span_ft': [31.3, 34.4], 'width_ft': 3.1},
                ],
            },
            'first': {
                'level_index': 1,
                'elevation_mm': int(FLOOR_H_MM),
                'rooms': {
                    'master_bedroom': {'name': 'Master suite (FF)', 'x_ft': [0.0, 20.0], 'y_ft': [0.0, 12.0]},
                    'dressing': {'name': 'Dressing', 'x_ft': [0.0, 8.0], 'y_ft': [12.0, 18.0]},
                    'en_suite': {'name': 'Master en-suite', 'x_ft': [0.0, 5.5], 'y_ft': [18.0, 26.0]},
                    'study_meditation': {'name': 'NE study & guest suite', 'x_ft': [26.0, 45.0], 'y_ft': [0.0, 12.0]},
                    'shared_bath': {'name': 'Shared bath', 'x_ft': [34.0, 39.0], 'y_ft': [24.0, 33.0]},
                    'medium_bedroom': {'name': 'SW medium bedroom', 'x_ft': [2.0, 17.0], 'y_ft': [29.0, 40.0]},
                    'stair': {'name': 'Staircase', 'x_ft': [17.0, 33.0], 'y_ft': [33.0, 40.0]},
                    'open_to_below': {'name': 'Atrium void (190 sf)', 'x_ft': [12.0, 30.0], 'y_ft': [15.5, 33.0]},
                    'family_gallery': {'name': 'Mezzanine gallery', 'x_ft': [2.0, 26.0], 'y_ft': [0.0, 33.0]},
                    'east_bridge': {'name': 'East sky-bridge', 'x_ft': [23.0, 34.0], 'y_ft': [12.0, 33.0]},
                },
                'walls_ft': [
                    # Flush north facade wall y=0.0' (x=0..45', NE boring court x=45..50 open-to-sky)
                    [[0.0, 0.0], [45.0, 0.0]],
                    # West exterior wall (x=0.0', y=0..26'; step-in to x=2.0' for y=26..40')
                    [[0.0, 0.0], [0.0, 26.0]],
                    [[0.0, 26.0], [2.0, 26.0]],
                    [[2.0, 26.0], [2.0, 40.0]],
                    # NW Master Suite, Dressing & En-suite (stacked over x=5.5' wet wall!)
                    [[20.0, 0.0], [20.0, 12.0]],
                    [[0.0, 12.0], [20.0, 12.0]],
                    [[8.0, 12.0], [8.0, 18.0]],
                    [[0.0, 18.0], [8.0, 18.0]],
                    [[5.5, 18.0], [5.5, 26.0]],
                    [[2.0, 26.0], [5.5, 26.0]],
                    # NE Study / Guest Suite right over Home ICU (x=26..45', y=0..12')
                    [[26.0, 0.0], [26.0, 12.0]],
                    [[45.0, 0.0], [45.0, 12.0]],
                    [[26.0, 12.0], [45.0, 12.0]],
                    # Indoor East Atrium Sky-Bridge glazed enclosure bordering Central East Elevated Terrace
                    [[26.5, 12.0], [26.5, 20.5]],
                    [[26.5, 20.5], [34.0, 20.5]],
                    [[34.0, 20.5], [34.0, 33.0]],
                    # SE Shared Bath (x=34..39', y=24..33')
                    [[34.0, 24.0], [39.0, 24.0]],
                    [[39.0, 24.0], [39.0, 33.0]],
                    [[33.0, 33.0], [39.0, 33.0]],
                    # SW Medium Bedroom (15' x 11', x=2..17', y=29..40')
                    [[2.0, 29.0], [17.0, 29.0]],
                    [[17.0, 29.0], [17.0, 40.0]],
                    # Stairwell enclosure (x=17..33', y=33..40')
                    [[33.0, 33.0], [33.0, 40.0]],
                    [[2.0, 40.0], [33.0, 40.0]],
                ],
                'doors': [
                    {'id': 'ff_master_door', 'type': 'door', 'wall': 'x=20.0', 'span_ft': [7.8, 11.0], 'width_ft': 3.2},
                    {'id': 'ff_dressing_opening', 'type': 'clear_opening_no_door', 'wall': 'y=12.0', 'span_ft': [3.4, 6.4], 'width_ft': 3.0},
                    {'id': 'ff_ensuite_door', 'type': 'door', 'wall': 'y=18.0', 'span_ft': [1.6, 4.2], 'width_ft': 2.6},
                    {'id': 'ff_study_door', 'type': 'door', 'wall': 'x=26.0', 'span_ft': [7.8, 11.0], 'width_ft': 3.2},
                    {'id': 'ff_study_terrace_slider', 'type': 'sliding_glass_door', 'wall': 'y=12.0', 'span_ft': [37.4, 43.4], 'width_ft': 6.0},
                    {'id': 'ff_gallery_terrace_double_doors', 'type': 'sliding_glass_door', 'wall': 'x=26.5', 'span_ft': [14.2, 19.6], 'width_ft': 5.4},
                    {'id': 'ff_shared_bath_door', 'type': 'door', 'wall': 'x=34.0', 'span_ft': [25.0, 27.6], 'width_ft': 2.6},
                    {'id': 'ff_medium_bedroom_door', 'type': 'door', 'wall': 'y=29.0', 'span_ft': [12.4, 15.6], 'width_ft': 3.2},
                ],
                'windows': [
                    # Aligned North Colony Road windows (y=0.0')
                    {'id': 'ff_master_north_window_w', 'wall': 'y=0.0', 'span_ft': [2.2, 6.2], 'width_ft': 4.0},
                    {'id': 'ff_master_north_window', 'wall': 'y=0.0', 'span_ft': [10.2, 17.8], 'width_ft': 7.6},
                    {'id': 'ff_gallery_north_window', 'wall': 'y=0.0', 'span_ft': [21.2, 24.8], 'width_ft': 3.6},
                    {'id': 'ff_study_north_window', 'wall': 'y=0.0', 'span_ft': [30.2, 37.8], 'width_ft': 7.6},
                    # NE Study east window over boring court & south window over covered jhoola verandah
                    {'id': 'ff_study_east_window', 'wall': 'x=45.0', 'span_ft': [2.5, 9.5], 'width_ft': 7.0},
                    {'id': 'ff_study_south_window', 'wall': 'y=12.0', 'span_ft': [28.6, 33.8], 'width_ft': 5.2},
                    # Panoramic sky-bridge window overlooking Central East Elevated Terrace
                    {'id': 'ff_gallery_terrace_window', 'wall': 'y=20.5', 'span_ft': [27.4, 33.0], 'width_ft': 5.6},
                    # West & East side windows
                    {'id': 'ff_master_west_window', 'wall': 'x=0.0', 'span_ft': [3.6, 8.2], 'width_ft': 4.6},
                    {'id': 'ff_ensuite_west_high_window', 'wall': 'x=0.0', 'span_ft': [20.5, 23.5], 'width_ft': 3.0},
                    {'id': 'ff_medium_west_window', 'wall': 'x=2.0', 'span_ft': [31.5, 37.0], 'width_ft': 5.5},
                    {'id': 'ff_shared_bath_east_window', 'wall': 'x=39.0', 'span_ft': [27.0, 30.2], 'width_ft': 3.2},
                    # Tall vertical stairwell east sunlight windows
                    {'id': 'ff_stair_east_window_1', 'wall': 'x=33.0', 'span_ft': [33.55, 36.15], 'width_ft': 2.6},
                    {'id': 'ff_stair_east_window_2', 'wall': 'x=33.0', 'span_ft': [36.85, 39.45], 'width_ft': 2.6},
                ],
            },
            'second': {
                'level_index': 2,
                'elevation_mm': int(2 * FLOOR_H_MM),
                'rooms': {
                    'office_tv_hall': {'name': 'Office & TV lounge hall', 'x_ft': [3.5, 26.0], 'y_ft': [3.5, 15.5]},
                    'lobby_passage': {'name': 'Gallery passage', 'x_ft': [8.0, 20.5], 'y_ft': [15.5, 33.0]},
                    'stair_lobby': {'name': 'Stair lobby', 'x_ft': [17.0, 34.0], 'y_ft': [33.0, 40.0]},
                    'raised_rooflight': {'name': 'Skylight (216 sq ft)', 'x_ft': [12.0, 33.0], 'y_ft': [15.5, 33.0]},
                },
                'walls_ft': [
                    # Office & TV Lounge Hall (22.5' x 12.0' = 270 sq ft, stepped 3.5' from N & W for wrap-around terrace)
                    [[3.5, 3.5], [26.0, 3.5]],
                    [[3.5, 3.5], [3.5, 15.5]],
                    [[26.0, 3.5], [26.0, 15.5]],
                    [[3.5, 15.5], [26.0, 15.5]],
                    # Enclosed Skylight Gallery Passage linking Stair-1 arrival to Office & TV Hall
                    [[8.0, 15.5], [8.0, 29.0]],
                    [[12.0, 15.5], [12.0, 25.5]],
                    [[12.0, 25.5], [20.5, 25.5]],
                    [[20.5, 25.5], [20.5, 33.0]],
                    [[8.0, 29.0], [17.0, 29.0]],
                    [[17.0, 29.0], [17.0, 40.0]],
                    # Stair Lobby enclosure
                    [[20.5, 33.0], [34.0, 33.0]],
                    [[34.0, 33.0], [34.0, 40.0]],
                    [[17.0, 40.0], [34.0, 40.0]],
                ],
                'doors': [
                    {'id': 'sf_hall_lobby_door', 'type': 'door', 'wall': 'y=15.5', 'span_ft': [8.6, 11.4], 'width_ft': 2.8},
                    {'id': 'sf_hall_terrace_slider', 'type': 'sliding_glass_door', 'wall': 'x=26.0', 'span_ft': [7.4, 13.8], 'width_ft': 6.4},
                    {'id': 'sf_lobby_terrace_door', 'type': 'door', 'wall': 'y=29.0', 'span_ft': [11.6, 14.4], 'width_ft': 2.8},
                    {'id': 'sf_stair_terrace_door', 'type': 'door', 'wall': 'x=34.0', 'span_ft': [34.0, 36.8], 'width_ft': 2.8},
                ],
                'windows': [
                    {'id': 'sf_hall_north_window_w', 'wall': 'y=3.5', 'span_ft': [6.2, 12.8], 'width_ft': 6.6},
                    {'id': 'sf_hall_north_window_e', 'wall': 'y=3.5', 'span_ft': [16.2, 23.6], 'width_ft': 7.4},
                    {'id': 'sf_hall_atrium_window', 'wall': 'y=15.5', 'span_ft': [14.2, 21.6], 'width_ft': 7.4},
                    {'id': 'sf_lobby_west_window', 'wall': 'x=8.0', 'span_ft': [18.2, 24.4], 'width_ft': 6.2},
                ],
            },
        },
    }


# ---------------------------------------------------------------------------
# Three-Floor Building Compiler (`floor-0`, `floor-1`, `floor-2`)
# ---------------------------------------------------------------------------

def coordinate_levels(b: dict, plan: dict) -> None:
    """Populate Tirumala 10's exact 3-floor geometry into building dict `b`."""
    meta = plan.get('tirumalaMeta', {})
    ref = meta.get('planReference') or build_tirumala_10_plan_reference()

    b['brief']['floor_height_mm'] = int(FLOOR_H_MM)
    b['brief']['plinth_mm'] = int(PLINTH_MM)
    b['brief']['storeys'] = 3
    b['brief']['bedrooms'] = 4
    b['storeys'] = 3
    b['planning']['tirumala7'] = True
    b['planning']['tirumala10'] = True
    b['planning']['tirumala10Spec'] = {
        'basedOn': 'tirumala-9',
        'aestheticReference': 'bungalow-part-2',
        'flushNorthBoundaryYFt': 0.0,
        'neBoringSetbackFt': NE_BORING_SETBACK_FT,
        'centralEastArrivalYFt': [12.0, 24.0],
        'floor1Permutation': 'B',
        'doubleHeightAtriumSqFt': 190.0,
        'skylightSqFt': 216.25,
        'openDrawingLivingSqFt': 469.0,
        'openDrawingLivingDiningSqFt': 593.0,
        'icuWestSlider': {
            'id': 'icu_west_slider',
            'wall': 'x=26.0',
            'wallLengthFt': ICU_WEST_WALL_LEN_FT,
            'spanFt': list(ICU_WEST_SLIDER_SPAN_FT),
            'widthFt': ICU_WEST_SLIDER_WIDTH_FT,
            'ratio': ICU_WEST_SLIDER_RATIO,
            'opaqueRatio': ICU_WEST_OPAQUE_RATIO,
            'panels': ICU_WEST_SLIDER_PANELS,
            'heightMm': SLIDER_HEIGHT_MM,
        },
        'icuVerandahSlider': {
            'id': 'icu_verandah_slider',
            'wall': 'y=12.0',
            'sharedWallLengthFt': 7.5,
            'spanFt': list(ICU_VERANDAH_SLIDER_SPAN_FT),
            'widthFt': ICU_VERANDAH_SLIDER_WIDTH_FT,
            'panels': ICU_VERANDAH_SLIDER_PANELS,
            'heightMm': SLIDER_HEIGHT_MM,
        },
    }

    kind_map = _room_kind_map_t10()
    spaces: list[dict] = []
    walls: list[dict] = []
    openings: list[dict] = []

    void_f1 = _void_f1_mm()
    void_f2 = _void_f2_mm()
    plate1_outline = _f1_outline_mm()
    plate2_outline = _f2_outline_mm()

    floor_keys = [('ground', 0, 'floor-0', ''), ('first', 1, 'floor-1', 'u_'), ('second', 2, 'floor-2', 's_')]
    space_polys_by_floor: dict[int, dict[str, Polygon]] = {0: {}, 1: {}, 2: {}}

    for fkey, f_idx, fl_id, prefix in floor_keys:
        f_data = ref['floors'][fkey]
        for raw_id, r in f_data['rooms'].items():
            sid = prefix + raw_id if not raw_id.startswith(prefix) else raw_id
            kind = kind_map.get(sid, 'foyer')
            spec = SPACE_REGISTRY[kind]

            x0_ft, x1_ft = r['x_ft']
            y0_ft, y1_ft = r['y_ft']
            if sid == 'living_hall':
                poly = unary_union([box_mm(5.5, 12.0, 24.0, 26.0), box_mm(20.0, 0.0, 26.0, 12.0)])
            elif sid == 'dining_hall':
                poly = unary_union([
                    box_mm(24.0, 24.0, 35.0, 33.0),
                    box_mm(21.0, 26.0, 24.0, 33.0),
                    box_mm(33.0, 33.0, 35.0, 35.0),
                ])
            elif sid == 'u_open_to_below':
                poly = void_f1
            elif sid == 'u_family_gallery':
                poly = unary_union([
                    box_mm(20.0, 0.0, 26.0, 12.0),     # North sunlight gallery bay
                    box_mm(8.0, 12.0, 23.0, 15.5),     # North cantilevered sky-bridge (3'6")
                    box_mm(8.0, 15.5, 12.0, 25.5),     # West mezzanine gallery (4'0")
                    box_mm(5.5, 18.0, 8.0, 26.0),      # En-suite vestibule lounge pocket
                    box_mm(2.0, 26.0, 8.0, 29.0),      # SW gallery west alcove
                    box_mm(8.0, 25.5, 20.5, 29.0),     # SW gallery corridor (3'6")
                    box_mm(17.0, 29.0, 20.5, 33.0),    # Stair-0 arrival bridge (3'6")
                ])
            elif sid == 'u_east_bridge':
                poly = unary_union([
                    box_mm(23.0, 12.0, 26.5, 24.25),   # East living sky-bridge (3'6")
                    box_mm(26.5, 20.5, 34.0, 24.25),   # SE verandah overlook sky-bridge (3'9")
                    box_mm(30.0, 24.25, 34.0, 33.0),   # East dining sky-lit bridge (4'0")
                ])
            elif sid == 's_lobby_passage':
                poly = unary_union([
                    box_mm(8.0, 15.5, 12.0, 29.0),
                    box_mm(12.0, 25.5, 20.5, 29.0),
                    box_mm(17.0, 29.0, 20.5, 33.0),
                ])
            elif sid == 's_raised_rooflight':
                poly = void_f2
            else:
                poly = box_mm(x0_ft, y0_ft, x1_ft, y1_ft)

            assert poly.geom_type == 'Polygon' and len(poly.interiors) == 0, f'Space {sid} must be a simple Polygon without holes'
            space_polys_by_floor[f_idx][sid] = poly

            open_sky_space = raw_id in ('ne_boring_court', 'west_gully', 'east_setback')
            area_sqft = round(poly.area / (FT * FT), 4)
            rec = {
                'id': sid,
                'pdf_id': raw_id,
                'floorId': fl_id,
                'name': r.get('name') or raw_id,
                'kind': kind,
                'floor': f_idx,
                'polygon': poly_coords_mm(poly),
                'clear': poly_coords_mm(poly),
                'area_m2': round(poly.area / 1e6, 6),
                'nominal_area_sqft': area_sqft,
                'x_ft': [float(x0_ft), float(x1_ft)],
                'y_ft': [float(y0_ft), float(y1_ft)],
                'size_ft': [round(x1_ft - x0_ft, 3), round(y1_ft - y0_ft, 3)],
                'size_mm': [round((x1_ft - x0_ft) * FT, 2), round((y1_ft - y0_ft) * FT, 2)],
                'enclosed': spec['enclosed'] and not open_sky_space and raw_id != 'wash_area',
                'roofed': spec['roofed'] and not open_sky_space,
                'walkable': spec['floor'] and raw_id not in ('open_to_below', 'raised_rooflight'),
                'wet': spec['wet'],
                'drain': kind in ('bathroom', 'drying-room', 'utility') or open_sky_space,
            }
            if kind == 'bathroom':
                rec['mechanicalVentilation'] = True
            if open_sky_space:
                rec['openToSky'] = True
            if raw_id == 'caregiver':
                rec['bedType'] = 'single'
            if raw_id == 'car_porch':
                rec['openSkyStripFt'] = {'x_ft': [47.0, 50.0], 'y_ft': [12.0, 24.0]}
                rec['pedestrianWalkwayYFt'] = [12.20, 16.45]
            if raw_id == 'ne_boring_court':
                rec['borewellSetbackFt'] = NE_BORING_SETBACK_FT
            if raw_id in ('open_to_below', 'raised_rooflight'):
                rec['openToBelow'] = True
            if raw_id == 'raised_rooflight':
                rec['glassCover'] = True
            spaces.append(rec)

        if f_idx == 1:
            t_poly = unary_union([
                box_mm(26.5, 12.0, 47.0, 20.5),
                box_mm(34.0, 20.5, 47.0, 24.0),
                box_mm(39.0, 24.0, 47.0, 40.0),
                box_mm(33.0, 33.0, 39.0, 40.0),
            ])
            assert t_poly.geom_type == 'Polygon' and len(t_poly.interiors) == 0
            space_polys_by_floor[1]['u_large_terrace'] = t_poly
            spaces.append({
                'id': 'u_large_terrace',
                'pdf_id': 'large_terrace',
                'floorId': 'floor-1',
                'name': 'East verandah',
                'kind': 'terrace',
                'floor': 1,
                'polygon': poly_coords_mm(t_poly),
                'clear': poly_coords_mm(t_poly),
                'area_m2': round(t_poly.area / 1e6, 6),
                'nominal_area_sqft': round(t_poly.area / (FT * FT), 4),
                'x_ft': [26.5, 47.0],
                'y_ft': [12.0, 40.0],
                'east_edge_x_ft': 47.0,
                'enclosed': False,
                'roofed': False,
                'walkable': True,
                'wet': False,
                'drain': True,
            })

        if f_idx == 2:
            f2_taken = unary_union(list(space_polys_by_floor[2].values()))
            t2_poly = plate2_outline.difference(f2_taken)
            assert t2_poly.geom_type == 'Polygon' and len(t2_poly.interiors) == 0
            space_polys_by_floor[2]['s_open_terrace'] = t2_poly
            spaces.append({
                'id': 's_open_terrace',
                'pdf_id': 'open_terrace',
                'floorId': 'floor-2',
                'name': 'Wrap-around open terrace',
                'kind': 'terrace',
                'floor': 2,
                'polygon': poly_coords_mm(t2_poly),
                'clear': poly_coords_mm(t2_poly),
                'area_m2': round(t2_poly.area / 1e6, 6),
                'nominal_area_sqft': round(t2_poly.area / (FT * FT), 4),
                'x_ft': [0.0, 44.0],
                'y_ft': [0.0, 40.0],
                'east_edge_x_ft': 44.0,
                'enclosed': False,
                'roofed': False,
                'walkable': True,
                'wet': False,
                'drain': True,
            })

    # 2. Build orthogonal walls per floor
    wall_height = int(FLOOR_H_MM - 150)  # 3000 mm
    outdoor_ids = {'ne_boring_court', 'west_gully', 'east_setback', 'car_porch', 'verandah', 'u_large_terrace', 's_open_terrace'}
    for fkey, f_idx, fl_id, _ in floor_keys:
        by_axis: dict[tuple[str, float], list[tuple[float, float, bool]]] = {}
        for seg in ref['floors'][fkey]['walls_ft']:
            (x0, y0), (x1, y1) = seg[0], seg[1]
            if abs(x0 - x1) < 0.01:
                by_axis.setdefault(('x', round(x0, 2)), []).append((min(y0, y1), max(y0, y1), True))
            elif abs(y0 - y1) < 0.01:
                by_axis.setdefault(('y', round(y0, 2)), []).append((min(x0, x1), max(x0, x1), True))
        raw_segments = []
        for (ax, val), intervals in sorted(by_axis.items()):
            intervals.sort()
            merged: list[list] = []
            for lo, hi, is_w in intervals:
                if merged and lo <= merged[-1][1] + 0.05:
                    merged[-1][1] = max(merged[-1][1], hi)
                    merged[-1][2] = merged[-1][2] or is_w
                else:
                    merged.append([lo, hi, is_w])
            for lo, hi, has_w in merged:
                if not has_w:
                    continue
                if ax == 'x':
                    raw_segments.append([[val, round(lo, 3)], [val, round(hi, 3)]])
                else:
                    raw_segments.append([[round(lo, 3), val], [round(hi, 3), val]])

        sp_map = space_polys_by_floor[f_idx]
        for w_idx, (a_ft, b_ft) in enumerate(raw_segments):
            p0 = local_mm(*a_ft)
            p1 = local_mm(*b_ft)
            a, b_pt = sorted((p0, p1))
            line = LineString([a, b_pt])
            if line.length < 50.0:
                continue
            wpoly = line.buffer(HALF_WALL_MM, cap_style=3, join_style=2)
            adj = sorted([
                sid for sid, sp in sp_map.items()
                if sp.buffer(HALF_WALL_MM + 5.0).intersects(line)
                and sp.buffer(HALF_WALL_MM + 5.0).intersection(line).length >= 100.0
            ])
            if not adj:
                adj = [next(iter(sp_map.keys()))]
            is_ext = (
                len(adj) == 1
                or any(s in outdoor_ids for s in adj)
                or any(c in (0.0, 45.0, 47.0, 50.0) for c in (a_ft[0], b_ft[0]))
                or any(c in (0.0, 40.0) for c in (a_ft[1], b_ft[1]))
            )
            walls.append({
                'id': f'{fkey[0]}-wall-{w_idx}',
                'floor': f_idx,
                'floorId': fl_id,
                'a': list(a),
                'b': list(b_pt),
                'a_ft': a_ft,
                'b_ft': b_ft,
                'thickness': int(WALL_MM),
                'height': wall_height,
                'rooms': adj[:2],
                'external': bool(is_ext),
                'polygon': regions(wpoly)[0]['polygon'],
            })

    # 3. Build openings across all 3 floors
    opening_connects_override = {
        # Ground doors
        'caregiver_bath_door': (['caregiver_bath', 'caregiver'], 'caregiver_bath'),
        'caregiver_hall_door': (['caregiver', 'living_hall'], 'caregiver'),
        'main_double_doors': (['verandah', 'living_hall'], 'living_hall'),
        'icu_west_slider': (['home_icu', 'living_hall'], None),
        'icu_verandah_slider': (['home_icu', 'verandah'], None),
        'master_bath_door': (['master_bath', 'master_bedroom'], 'master_bath'),
        'master_west_gully_door': (['master_bedroom', 'west_gully'], 'master_bedroom'),
        'master_bedroom_door': (['master_bedroom', 'bedroom_entry'], 'master_bedroom'),
        'store_door': (['store', 'kitchen'], 'store'),
        'wash_area_door': (['wash_area', 'kitchen'], 'wash_area'),
        # Ground windows
        'caregiver_north_window': (['caregiver', 'outside'], None),
        'drawing_north_window': (['drawing_room', 'outside'], None),
        'living_north_bay_window': (['living_hall', 'outside'], None),
        'icu_north_window': (['home_icu', 'outside'], None),
        'icu_east_window_1': (['home_icu', 'ne_boring_court'], None),
        'icu_south_clerestory': (['home_icu', 'car_porch'], None),
        'verandah_dining_french_bay': (['dining_hall', 'verandah'], None),
        'caregiver_west_window': (['caregiver', 'outside'], None),
        'caregiver_bath_high_window': (['caregiver_bath', 'outside'], None),
        'master_bath_high_window': (['master_bath', 'outside'], None),
        'master_west_window': (['master_bedroom', 'west_gully'], None),
        'kitchen_east_window_1': (['kitchen', 'east_setback'], None),
        'kitchen_east_window_2': (['kitchen', 'east_setback'], None),
        # First floor doors
        'ff_master_door': (['u_master_bedroom', 'u_family_gallery'], 'u_master_bedroom'),
        'ff_dressing_opening': (['u_master_bedroom', 'u_dressing'], None),
        'ff_ensuite_door': (['u_en_suite', 'u_dressing'], 'u_en_suite'),
        'ff_study_door': (['u_study_meditation', 'u_family_gallery'], 'u_study_meditation'),
        'ff_study_terrace_slider': (['u_study_meditation', 'u_large_terrace'], None),
        'ff_gallery_terrace_double_doors': (['u_east_bridge', 'u_large_terrace'], None),
        'ff_shared_bath_door': (['u_shared_bath', 'u_east_bridge'], 'u_shared_bath'),
        'ff_medium_bedroom_door': (['u_medium_bedroom', 'u_family_gallery'], 'u_medium_bedroom'),
        # First floor windows
        'ff_master_north_window_w': (['u_master_bedroom', 'outside'], None),
        'ff_master_north_window': (['u_master_bedroom', 'outside'], None),
        'ff_gallery_north_window': (['u_family_gallery', 'outside'], None),
        'ff_study_north_window': (['u_study_meditation', 'outside'], None),
        'ff_study_east_window': (['u_study_meditation', 'outside'], None),
        'ff_study_south_window': (['u_study_meditation', 'u_large_terrace'], None),
        'ff_gallery_terrace_window': (['u_east_bridge', 'u_large_terrace'], None),
        'ff_master_west_window': (['u_master_bedroom', 'outside'], None),
        'ff_ensuite_west_high_window': (['u_en_suite', 'outside'], None),
        'ff_medium_west_window': (['u_medium_bedroom', 'outside'], None),
        'ff_shared_bath_east_window': (['u_shared_bath', 'u_large_terrace'], None),
        'ff_stair_east_window_1': (['u_stair', 'u_large_terrace'], None),
        'ff_stair_east_window_2': (['u_stair', 'u_large_terrace'], None),
        # Second floor doors & windows
        'sf_hall_lobby_door': (['s_office_tv_hall', 's_lobby_passage'], 's_office_tv_hall'),
        'sf_hall_terrace_slider': (['s_office_tv_hall', 's_open_terrace'], None),
        'sf_lobby_terrace_door': (['s_lobby_passage', 's_open_terrace'], 's_open_terrace'),
        'sf_stair_terrace_door': (['s_stair_lobby', 's_open_terrace'], 's_stair_lobby'),
        'sf_hall_north_window_w': (['s_office_tv_hall', 's_open_terrace'], None),
        'sf_hall_north_window_e': (['s_office_tv_hall', 's_open_terrace'], None),
        'sf_hall_atrium_window': (['s_office_tv_hall', 's_raised_rooflight'], None),
        'sf_lobby_west_window': (['s_lobby_passage', 's_open_terrace'], None),
    }

    for fkey, f_idx, _, _ in floor_keys:
        f_walls = [w for w in walls if w['floor'] == f_idx]
        raw_openings = []
        for d in ref['floors'][fkey].get('doors', []):
            otype = d.get('type', 'door')
            kind = (
                'entry' if d['id'] == 'main_double_doors'
                else 'glazed' if otype == 'sliding_glass_door'
                else 'cased' if otype in ('clear_opening_no_door', 'sliding_or_open')
                else 'door'
            )
            raw_openings.append({**d, 'kind': kind, 'double_leaf': otype == 'double_door', 'sliding': otype == 'sliding_glass_door'})
        for w_item in ref['floors'][fkey].get('windows', []):
            raw_openings.append({
                **w_item,
                'kind': 'window',
                'fixed': any(tok in w_item['id'] for tok in ('fixed', 'atrium', 'clerestory')),
            })

        for o in raw_openings:
            oid = o['id']
            w_axis, w_val_str = o['wall'].split('=')
            w_val = float(w_val_str)
            s0, s1 = float(o['span_ft'][0]), float(o['span_ft'][1])
            a_ft, b_ft = ([s0, w_val], [s1, w_val]) if w_axis == 'y' else ([w_val, s0], [w_val, s1])
            p0 = local_mm(*a_ft)
            p1 = local_mm(*b_ft)
            span_start, span_end = sorted((p0, p1))
            span_line = LineString([span_start, span_end])
            mid = span_line.centroid

            horiz = abs(span_start[1] - span_end[1]) < 1.0
            candidates = [
                w for w in f_walls
                if (abs(w['a'][1] - w['b'][1]) < 1.0) == horiz
                and LineString([w['a'], w['b']]).distance(mid) < 150.0
            ]
            host = min(candidates, key=lambda w: LineString([w['a'], w['b']]).distance(mid))
            w_line = LineString([host['a'], host['b']])
            offset = round(max(15.0, w_line.project(Point(span_start))), 2)
            width = round(span_line.length, 2)
            if offset + width > w_line.length - 15.0:
                offset = max(10.0, round(w_line.length - width - 15.0, 2))

            kind = o['kind']
            connects, swing = opening_connects_override[oid]

            sill = 0
            height = 2250
            if oid in ('icu_west_slider', 'icu_verandah_slider'):
                sill, height = 0, SLIDER_HEIGHT_MM
            elif oid in ('ff_study_terrace_slider', 'ff_gallery_terrace_double_doors', 'sf_hall_terrace_slider'):
                sill, height = 0, 2400
            elif kind == 'window':
                if oid in ('kitchen_east_window_1', 'kitchen_east_window_2'):
                    sill, height = 960, 1340
                elif oid == 'icu_east_window_1':
                    sill, height = 750, 1750
                elif oid == 'icu_south_clerestory':
                    sill, height = 2120, 420
                elif oid == 'verandah_dining_french_bay':
                    sill, height = 320, 2230  # Aligns 2.55 m head with main door transom & verandah slider!
                elif oid in ('ff_stair_east_window_1', 'ff_stair_east_window_2'):
                    sill, height = 620, 2230
                elif oid == 'sf_hall_atrium_window':
                    sill, height = 1050, 1450
                elif oid in ('drawing_north_window', 'living_north_bay_window', 'ff_master_north_window', 'ff_gallery_north_window'):
                    sill, height = 680, 1770
                elif oid in ('icu_north_window', 'ff_study_north_window', 'ff_study_east_window'):
                    sill, height = 750, 1700
                elif oid == 'ff_gallery_terrace_window':
                    sill, height = 450, 1950
                elif 'bath' in oid or 'ensuite' in oid:
                    sill, height = 1080, 1180
                else:
                    sill, height = 750, 1650

            perp_lines = [
                LineString([pw['a'], pw['b']])
                for pw in f_walls
                if (abs(pw['a'][1] - pw['b'][1]) < 1.0) != horiz
            ]
            if perp_lines and kind in ('door', 'entry') and not o.get('double_leaf'):
                d_start = min(pl.distance(w_line.interpolate(offset)) for pl in perp_lines)
                d_end = min(pl.distance(w_line.interpolate(offset + width)) for pl in perp_lines)
                best_hinge = 'start' if d_start <= d_end else 'end'
            else:
                best_hinge = 'start'
            best_hinge = {
                'sf_hall_lobby_door': 'end',      # Hinge at west jamb x=8.6' so open leaf clears 4' promenade east to slider
                'master_west_gully_door': 'start',  # Hinge at south jamb y=29.8' so open leaf clears master_bath_door
            }.get(oid, best_hinge)

            rec = {
                'id': oid,
                'wall_id': host['id'],
                'floor': f_idx,
                'kind': kind,
                'offset': offset,
                'width': width,
                'sill': sill,
                'height': height,
                'connects': list(connects),
                'swing': swing if kind in ('door', 'entry') else None,
                'hinge': best_hinge,
                'a_ft': a_ft,
                'b_ft': b_ft,
                'wall_ref': o['wall'],
                'span_ft': [s0, s1],
                'nominal_width_ft': float(o.get('width_ft', round(abs(s1 - s0), 2))),
            }
            if oid == 'icu_west_slider':
                rec.update(sliding=True, slidingPanels=ICU_WEST_SLIDER_PANELS, wallRatio=ICU_WEST_SLIDER_RATIO, transparent=True)
            elif oid == 'icu_verandah_slider':
                rec.update(sliding=True, slidingPanels=ICU_VERANDAH_SLIDER_PANELS, wallRatio=round(ICU_VERANDAH_SLIDER_WIDTH_FT / 7.5, 4), transparent=True)
            elif o.get('sliding') or kind == 'glazed':
                rec.update(sliding=True, slidingPanels=3, transparent=True)
            if oid == 'icu_east_window_1':
                rec['style'] = 'modern-panoramic'
            if oid == 'icu_south_clerestory':
                rec['style'] = 'frosted-clerestory'
            if oid == 'verandah_dining_french_bay':
                rec['style'] = 'tall-french-bay'
            if o.get('double_leaf'):
                rec['doubleLeaf'] = True
            if o.get('fixed'):
                rec['fixed'] = True
            openings.append(rec)

    # 4. Exact preserved U-turn staircase (x=17..33', y=33..40', 16' x 7')
    stair_box = box_mm(17.0, 33.0, 33.0, 40.0)
    sx0, sy0, sx1, sy1 = stair_box.bounds

    def _stair_flight_rects_mm(f_idx: int) -> list[dict]:
        rects = []
        if f_idx < 2:
            if f_idx == 0:
                rects.append({'bounds': [round(v, 2) for v in box_mm(29.5, 34.85, 33.0, 36.5).bounds]})
            else:
                for i in range(2):
                    rects.append({'bounds': [round(v, 2) for v in box_mm(29.5, 33.0 + i * 1.75, 33.0, 33.0 + (i + 1) * 1.75).bounds]})
            rects.append({'bounds': [round(v, 2) for v in box_mm(29.5, 36.5, 33.0, 40.0).bounds]})
        for i in range(9):
            xb = 29.5 - i * 1.0
            rects.append({'bounds': [round(v, 2) for v in box_mm(xb - 1.0, 36.5, xb, 40.0).bounds]})
        rects.append({'bounds': [round(v, 2) for v in box_mm(17.0, 36.5, 20.5, 40.0).bounds]})
        for i in range(4):
            yb = 36.5 - i * 0.875
            rects.append({'bounds': [round(v, 2) for v in box_mm(17.0, yb - 0.875, 20.5, yb).bounds]})
        return rects

    stairs = []
    for f_idx, room_id, next_f in ((0, 'stair', 1), (1, 'u_stair', 2), (2, 's_stair_lobby', None)):
        r_cnt = 17 if f_idx == 0 else 18
        stairs.append({
            'id': f'stair-{f_idx}',
            'shape': 'three-flight-c-stair',
            'linkId': 'main-stair',
            'roomId': room_id,
            'floor': f_idx,
            'to_floor': next_f,
            'x': sx0,
            'y': sy0,
            'width': round(sx1 - sx0, 2),
            'depth': round(sy1 - sy0, 2),
            'flight_width': round(3.5 * FT, 2),
            'well': 0,
            'landing_mm': round(3.5 * FT, 2),
            'riser_count': r_cnt,
            'riser_mm': round(float(FLOOR_H_MM) / r_cnt, 2),
            'tread_mm': 304.8,
            'headroom_mm': 2475.0 if f_idx == 1 else 2775.0,
            'tread_sequence': [1, 9, 4] if f_idx == 0 else [2, 9, 4],
            'direction': 'east-south-west-north',
            'flights': _stair_flight_rects_mm(f_idx),
        })

    # 5. Floor plates & roofs
    stair_well_f1 = box_mm(17.0, 33.0, 33.0, 40.0)
    stair_well_f2 = unary_union([
        box_mm(17.0, 33.0, 20.5, 40.0),
        box_mm(20.5, 36.5, 29.5, 40.0),
    ])
    plate0_outline = box_mm(0.0, 0.0, 50.0, 40.0)
    porch_cut_mm = _porch_recess_mm()
    # Expand F0-floor cutout 5 mm relative to t10-house-plinth so stone-grey plinth riser is cleanly proud (zero Z-fighting!)
    plate0_slab = plate0_outline.difference(porch_cut_mm.buffer(5.0, join_style=2))
    plate1_slab = plate1_outline.difference(unary_union([void_f1, stair_well_f1]))
    plate2_slab = plate2_outline.difference(unary_union([void_f2, stair_well_f2]))

    plates = [
        {
            'id': 'plate-floor-0',
            'floor': 0,
            'floorId': 'floor-0',
            'outline': regions(plate0_outline),
            'regions': regions(plate0_slab),
            'openings': [{'id': 'car-porch-step-down', 'regions': regions(porch_cut_mm)}],
        },
        {
            'id': 'plate-floor-1',
            'floor': 1,
            'floorId': 'floor-1',
            'outline': regions(plate1_outline),
            'regions': regions(plate1_slab),
            'openings': [
                {'id': 'u-void-opening', 'regions': regions(void_f1)},
                {'id': 'main-stair-void-1', 'stairId': 'main-stair', 'regions': regions(stair_well_f1)},
            ],
        },
        {
            'id': 'plate-floor-2',
            'floor': 2,
            'floorId': 'floor-2',
            'outline': regions(plate2_outline),
            'regions': regions(plate2_slab),
            'openings': [
                {'id': 's-rooflight-opening', 'regions': regions(void_f2)},
                {'id': 'main-stair-void-2', 'stairId': 'main-stair', 'regions': regions(stair_well_f2)},
            ],
        },
    ]

    # Floor 0 ceiling excludes 5' NE boring court, 2' west gully, 3' east strip (x=47..50, y=12..40), 190 sq ft atrium & stair well
    g_open_sky = unary_union([
        box_mm(45.0, 0.0, 50.0, 12.0),
        box_mm(47.0, 12.0, 50.0, 40.0),
        box_mm(0.0, 26.0, 2.0, 40.0),
    ])
    roof0_covered = plate0_outline.difference(unary_union([g_open_sky, void_f1, stair_well_f1]))
    roof0_exposed = roof0_covered.difference(plate1_outline)

    # Floor 1 ceiling covers F1 enclosed spaces PLUS covered part of Central East Verandah (x=26.5..37', y=12..20.5)
    # minus the 216.25 sq ft skylight & stair well
    u_enclosed = unary_union([
        space_polys_by_floor[1][sid]
        for sid in (
            'u_master_bedroom', 'u_dressing', 'u_en_suite', 'u_study_meditation',
            'u_family_gallery', 'u_east_bridge', 'u_shared_bath', 'u_medium_bedroom', 'u_stair',
        )
    ]).difference(void_f2)
    roof1_covered = unary_union([u_enclosed, box_mm(26.5, 12.0, 37.0, 20.5), box_mm(34.0, 20.5, 37.0, 24.0)]).difference(unary_union([void_f2, stair_well_f2]))
    roof1_exposed = roof1_covered.difference(plate2_outline)

    # Floor 2 roof covers enclosed second-floor rooms
    roof2_covered = unary_union([
        space_polys_by_floor[2]['s_office_tv_hall'],
        space_polys_by_floor[2]['s_lobby_passage'],
        space_polys_by_floor[2]['s_stair_lobby'],
    ])

    roofs = [
        {'id': 'roof-floor-0', 'floor': 0, 'regions': regions(roof0_exposed), 'ceiling': regions(roof0_covered)},
        {'id': 'roof-floor-1', 'floor': 1, 'regions': regions(roof1_exposed), 'ceiling': regions(roof1_covered)},
        {
            'id': 'roof-floor-2',
            'floor': 2,
            'regions': regions(roof2_covered),
            'ceiling': regions(roof2_covered),
            'rooflight': regions(void_f2),
        },
    ]

    # 6. Guards metadata (for drawings / IFC / review)
    f1_void_edges = [
        ('west-dining', (20.5, 33.0), (20.5, 25.5)),
        ('south-living', (20.5, 25.5), (12.0, 25.5)),
        ('west-living', (12.0, 25.5), (12.0, 15.5)),
        ('north-living', (12.0, 15.5), (23.0, 15.5)),
        ('east-living', (23.0, 15.5), (23.0, 24.25)),
        ('north-dining', (23.0, 24.25), (30.0, 24.25)),
        ('east-dining', (30.0, 24.25), (30.0, 33.0)),
        ('south-return', (30.0, 33.0), (29.5, 33.0)),
    ]
    guards = [
        {
            'id': f'u-void-guard-{tag}',
            'owner': 'u_open_to_below',
            'floor': 1,
            'edge': tag,
            'points': [local_mm(*pa), local_mm(*pb)],
            'height': 1080,
        }
        for tag, pa, pb in f1_void_edges
    ] + [
        {'id': 's-stair-well-west', 'owner': 's_stair_lobby', 'floor': 2, 'points': [local_mm(20.5, 33.0), local_mm(20.5, 36.5)], 'height': 1100},
        {'id': 's-stair-well-south', 'owner': 's_stair_lobby', 'floor': 2, 'points': [local_mm(20.5, 36.5), local_mm(29.5, 36.5)], 'height': 1100},
        {'id': 's-stair-well-east', 'owner': 's_stair_lobby', 'floor': 2, 'points': [local_mm(29.5, 36.5), local_mm(29.5, 40.0)], 'height': 1100},
        {'id': 'u-terrace-guard-n', 'owner': 'u_large_terrace', 'floor': 1, 'points': [local_mm(45.0, 12.0), local_mm(47.0, 12.0)], 'height': 1080},
        {'id': 'u-terrace-guard-e', 'owner': 'u_large_terrace', 'floor': 1, 'points': [local_mm(47.0, 12.0), local_mm(47.0, 40.0)], 'height': 1080},
        {'id': 'u-terrace-guard-s', 'owner': 'u_large_terrace', 'floor': 1, 'points': [local_mm(33.0, 40.0), local_mm(47.0, 40.0)], 'height': 1080},
        {'id': 's-terrace-guard-n', 'owner': 's_open_terrace', 'floor': 2, 'points': [local_mm(0.0, 0.0), local_mm(44.0, 0.0)], 'height': 1080},
        {'id': 's-terrace-guard-ne', 'owner': 's_open_terrace', 'floor': 2, 'points': [local_mm(44.0, 0.0), local_mm(44.0, 12.0)], 'height': 1080},
        {'id': 's-terrace-guard-step-n', 'owner': 's_open_terrace', 'floor': 2, 'points': [local_mm(37.0, 12.0), local_mm(44.0, 12.0)], 'height': 1080},
        {'id': 's-terrace-guard-mid-e', 'owner': 's_open_terrace', 'floor': 2, 'points': [local_mm(37.0, 12.0), local_mm(37.0, 24.0)], 'height': 1080},
        {'id': 's-terrace-guard-step-s', 'owner': 's_open_terrace', 'floor': 2, 'points': [local_mm(37.0, 24.0), local_mm(44.0, 24.0)], 'height': 1080},
        {'id': 's-terrace-guard-se', 'owner': 's_open_terrace', 'floor': 2, 'points': [local_mm(44.0, 24.0), local_mm(44.0, 40.0)], 'height': 1080},
        {'id': 's-terrace-guard-s-e', 'owner': 's_open_terrace', 'floor': 2, 'points': [local_mm(34.0, 40.0), local_mm(44.0, 40.0)], 'height': 1080},
        {'id': 's-terrace-guard-w', 'owner': 's_open_terrace', 'floor': 2, 'points': [local_mm(0.0, 0.0), local_mm(0.0, 26.0)], 'height': 1080},
        {'id': 's-terrace-guard-sw', 'owner': 's_open_terrace', 'floor': 2, 'points': [local_mm(2.0, 26.0), local_mm(2.0, 40.0)], 'height': 1080},
        {'id': 's-terrace-guard-s-w', 'owner': 's_open_terrace', 'floor': 2, 'points': [local_mm(2.0, 40.0), local_mm(17.0, 40.0)], 'height': 1080},
    ]

    meta_pop = b['planning'].pop('tirumalaMeta', None) or plan.get('tirumalaMeta', {})
    b['planning']['colonyContext'] = 'tirumala-colony'
    b['planning']['colony'] = meta_pop.get('colony')
    b['planning']['colonyMaterials'] = meta_pop.get('colonyMaterials')
    b['planning']['eastGates'] = meta_pop.get('eastGates', [])
    b['spaces'] = spaces
    b['walls'] = walls
    b['openings'] = openings
    b['stairs'] = stairs
    b['floor_plates'] = plates
    b['roofs'] = roofs
    b['guards'] = guards
    b['footprint'] = regions(plate0_outline)[0]['polygon']
    b['footprint_holes'] = []


def compile_tirumala_10_plan(intent: dict) -> dict:
    """Compile the Tirumala 10 custom plan directly from `plan-reference.json`."""
    from .custom_plan import SCHEMA, normalize
    v = intent['values']
    plan = normalize(intent['customPlan'], v['storeys'])
    meta = plan.get('tirumalaMeta', {})
    b = {
        'schema': 'floorforge.building/0.4',
        'units': 'mm',
        'up': 'Z',
        'brief': v,
        'storeys': v['storeys'],
        'planning': {
            'method': 'authoritative custom plan',
            'custom': True,
            'schema': SCHEMA,
            'dimensions': 'exact clear space in mm',
            'tirumala7': True,
            'tirumala10': True,
            'colonyContext': 'tirumala-colony',
            'colony': meta.get('colony'),
            'colonyMaterials': meta.get('colonyMaterials'),
            'eastGates': meta.get('eastGates', []),
            **({'frontCourt': plan['frontCourt']} if 'frontCourt' in plan else {}),
        },
        'footprint': [],
        'footprint_holes': [],
        'plot': regions(box(-v['left_mm'], -v['front_mm'], v['width_mm'] - v['left_mm'], v['depth_mm'] - v['front_mm']))[0]['polygon'],
        'floors': [{'id': fl['id'], 'index': f} for f, fl in enumerate(plan['floors'])],
        'spaces': [],
        'walls': [],
        'openings': [],
        'stairs': [],
        'floor_plates': [],
        'roofs': [],
        'guards': [],
        'planHash': intent['planHash'],
        'draftRevision': intent.get('draftRevision', 0),
        'banner': __import__('floorforge').BANNER,
    }
    for k_name in ('doorsClosed', 'sceneSeed', 'interiorFloor', 'parkedCar', 'facadeStyle', 'entranceStyle', 'colonyContext', 'tirumalaMeta'):
        if k_name in plan:
            b['planning'][k_name] = plan[k_name]
    coordinate_levels(b, plan)
    return b


# ---------------------------------------------------------------------------
# Architectural 3D Sub-Builders
# ---------------------------------------------------------------------------

def _build_glass_teak_balustrade(
    k: SceneKit,
    p_a: tuple[float, float],
    p_b: tuple[float, float],
    z_base: float,
    height: float,
    floor_idx: int,
    ident: str,
    owner: str,
    start_post: bool = True,
    end_post: bool = True,
    start_post_z_bot: float | None = None,
    end_post_z_bot: float | None = None,
) -> None:
    """Build a cantilevered ultra-clear tempered glass & warm solid-teak handrail mezzanine balustrade."""
    xa, ya = p_a
    xb, yb = p_b
    L = math.hypot(xb - xa, yb - ya)
    if L < 0.04:
        return
    tx, ty = (xb - xa) / L, (yb - ya) / L
    line = LineString([p_a, p_b])

    # Slim matte-charcoal extruded base shoe channel + brushed-brass inlay strip
    k.poly_mesh(line.buffer(0.032, cap_style=3, join_style=2), z_base, z_base + 0.095,
                'bp2-charcoal', floor_idx, 'railing', f'{ident}-shoe', owner)
    k.poly_mesh(line.buffer(0.035, cap_style=2, join_style=2), z_base + 0.088, z_base + 0.104,
                'bp2-brass', floor_idx, 'railing', f'{ident}-shoe-brass', owner)
    # Ultra-clear tempered safety glass panel (collides cleanly so Walker never drops into atrium)
    k.poly_mesh(line.buffer(0.009, cap_style=2, join_style=2), z_base + 0.102, z_base + height - 0.046,
                't9-clear-glass', floor_idx, 'railing', f'{ident}-glass', owner)
    # Matte-charcoal under-channel + warm solid-teak architectural top handrail cap
    k.poly_mesh(line.buffer(0.022, cap_style=3, join_style=2), z_base + height - 0.056, z_base + height - 0.038,
                'bp2-charcoal', floor_idx, 'railing', f'{ident}-rail-sub', owner)
    k.poly_mesh(line.buffer(0.038, cap_style=3, join_style=2), z_base + height - 0.038, z_base + height,
                'bp2-teak', floor_idx, 'railing', f'{ident}-rail-teak', owner)

    def _post(px: float, py: float, zb: float, pname: str) -> None:
        k.rect((px - 0.030, py - 0.030, zb, px + 0.030, py + 0.030, z_base + height - 0.034),
               'bp2-charcoal', floor_idx, 'railing', pname, owner)
        k.rect((px - 0.036, py - 0.036, z_base + 0.092, px + 0.036, py + 0.036, z_base + 0.118),
               'bp2-brass', floor_idx, 'railing', f'{pname}-collar-b', owner)
        k.rect((px - 0.034, py - 0.034, z_base + height - 0.062, px + 0.034, py + 0.034, z_base + height - 0.040),
               'bp2-brass', floor_idx, 'railing', f'{pname}-collar-t', owner)

    if start_post:
        _post(xa, ya, z_base if start_post_z_bot is None else start_post_z_bot, f'{ident}-post-start')
    if end_post:
        _post(xb, yb, z_base if end_post_z_bot is None else end_post_z_bot, f'{ident}-post-end')
    n_bays = max(1, math.ceil(L / 1.45))
    for bi in range(1, n_bays):
        sm = bi * L / n_bays
        _post(xa + tx * sm, ya + ty * sm, z_base, f'{ident}-post-mid-{bi}')


def _build_double_height_atrium_and_skylight(k: SceneKit, H: float) -> None:
    """Build Tirumala 10's 190.0 sq ft merged L-shaped Living–Dining Great Atrium (Permutation B),
    cantilevered glass-and-teak mezzanine sky-bridge balustrades, dual sculptural ring chandeliers,
    and 216.25 sq ft raised glazed sunroof skylight with warm-teak sun-breaker louvers."""
    owner = 'double-height-shaft'
    inset = 0.036
    _, iy0, ix1, iy1 = box_m(20.5, 33.0, 29.5, 36.5)

    # First-floor fluted-teak slab fascia & recessed linear warm LED cove tracing the exact L-void edge
    void_pts_ft = [
        (20.5, 33.0),
        (20.5, 25.5),
        (12.0, 25.5),
        (12.0, 15.5),
        (23.0, 15.5),
        (23.0, 24.25),
        (30.0, 24.25),
        (30.0, 33.0),
        (29.5, 33.0),
    ]
    slab_edge_pts = [local_m(*pt) for pt in void_pts_ft]
    slab_edge_line = LineString(slab_edge_pts)
    k.poly_mesh(slab_edge_line.buffer(0.038, cap_style=2, join_style=2), H - 0.18, H + 0.030,
                'bp2-teak', 1, 'fascia', f'{owner}/f1-void-fascia', owner)
    k.poly_mesh(slab_edge_line.buffer(0.015, cap_style=2, join_style=2), H - 0.195, H - 0.175,
                'cove_led_warm', 1, 'cove', f'{owner}/f1-void-cove', owner)

    # Exact cantilevered glass-and-teak mezzanine balustrades (offset 36 mm onto walkable slab side!)
    # Scene +X = north (-y_ft), +Y = west (-x_ft)
    def lm_off(x_ft: float, y_ft: float, dx_m: float, dy_m: float) -> tuple[float, float]:
        mx, my = local_m(x_ft, y_ft)
        return (mx + dx_m, my + dy_m)

    guard_pts = [
        (ix1 + inset, iy1 + inset),                  # 0: (20.5, 33.0) meets stair-0 Flight 3 arrival
        lm_off(20.5, 25.5, -inset, inset),           # 1: inner SW reflex corner -> sits inside SW gallery
        lm_off(12.0, 25.5, -inset, inset),           # 2: SW corner of Living Void
        lm_off(12.0, 15.5, inset, inset),            # 3: NW corner of Living Void
        lm_off(23.0, 15.5, inset, -inset),           # 4: NE corner of Living Void
        lm_off(23.0, 24.25, inset, -inset),          # 5: inner NE reflex corner -> sits inside East Bridge
        lm_off(30.0, 24.25, inset, -inset),          # 6: NE corner of Dining Void
        lm_off(30.0, 33.0, 0.0, -inset),             # 7: SE corner of Dining Void
        (ix1, iy0 - inset),                          # 8: (29.5, 33.0) meets stair-1 Flight 1 start
    ]
    seg_tags = [
        'west-dining', 'south-living', 'west-living', 'north-living',
        'east-living', 'north-dining', 'east-dining', 'south-return',
    ]
    for si, tag in enumerate(seg_tags):
        _build_glass_teak_balustrade(
            k, guard_pts[si], guard_pts[si + 1], H, 1.08, 1,
            f'u-void-guard-{tag}', 'u_open_to_below',
            start_post=(si == 0),
            end_post=True,
            start_post_z_bot=(H - 0.22) if si == 0 else None,
            end_post_z_bot=(H - 0.18) if si == len(seg_tags) - 1 else None,
        )

    # First-floor vertical fluted-teak accent wall on u_shared_bath west face (x=34.0', y=27.8..32.6', south of door)
    bw_x0, bw_y0, bw_x1, bw_y1 = box_m(34.0, 27.85, 34.0, 32.75)
    wy_face = (50.0 - 34.0) * 0.3048 + 0.064
    k.rect((bw_x0, wy_face, H + 0.02, bw_x1, wy_face + 0.024, 2 * H - 0.02),
           'cladding_fluted_teak', 1, 'wall-panel', f'{owner}/east-fluted-wall', owner)
    n_ribs = int((bw_x1 - bw_x0 - 0.10) / 0.060)
    for ri in range(n_ribs):
        rx_i = bw_x0 + 0.05 + ri * 0.060
        k.rect((rx_i, wy_face + 0.024, H + 0.05, rx_i + 0.024, wy_face + 0.038, 2 * H - 0.05),
               'bp2-teak', 1, 'detail', owner=owner)
    k.rect((bw_x0 + 0.03, wy_face + 0.024, H + 0.06, bw_x0 + 0.052, wy_face + 0.040, 2 * H - 0.06),
           'cove_led_warm', 1, 'cove', owner=owner)

    # Second-floor Expanded L-Shaped Raised Glazed Sunroof Skylight (216.25 sq ft) with Warm-Teak Sun-Breaker Louvers!
    # Inset strictly 65 mm from adjacent indoor wall centerlines (y=15.5', x=12.0', y=25.5', x=20.5', y=33.0')
    # so ZERO curb masonry or Jodhpur coping ever protrudes into s_office_tv_hall, s_lobby_passage, or s_stair_lobby!
    z_roof = 2 * H
    lv_box_m = box(*box_m(*LIVING_VOID_FT))
    dv_box_m = box(*box_m(*DINING_VOID_F2_FT))
    full_void_m = unary_union([lv_box_m, dv_box_m])

    # Clear skylight aperture inset slightly inside slab opening
    lv_x0, lv_y0, lv_x1, lv_y1 = lv_box_m.bounds
    dv_x0, dv_y0, dv_x1, dv_y1 = dv_box_m.bounds
    lv_ap = box(lv_x0 + 0.12, lv_y0 + 0.06, lv_x1 - 0.12, lv_y1 - 0.12)
    dv_ap = box(dv_x0 + 0.12, dv_y0 + 0.06, dv_x1 - 0.06, dv_y1 - 0.12)
    inner_ap = unary_union([lv_ap, dv_ap])
    outer_curb_raw = inner_ap.buffer(0.12, join_style=2)
    # Clip curb strictly inside indoor wall plane boundaries (60 mm half-wall clearance!)
    indoor_clip_mask = unary_union([
        box(*box_m(3.5, 3.5, 26.0, 15.5)).buffer(-0.054, join_style=2),
        box(*box_m(8.0, 15.5, 12.0, 29.0)).buffer(-0.054, join_style=2),
        box(*box_m(12.0, 25.5, 20.5, 29.0)).buffer(-0.054, join_style=2),
        box(*box_m(17.0, 29.0, 20.5, 33.0)).buffer(-0.054, join_style=2),
        box(*box_m(17.0, 33.0, 34.0, 40.0)).buffer(-0.054, join_style=2),
    ])
    outer_curb = outer_curb_raw.difference(indoor_clip_mask)
    curb_wall = outer_curb.difference(inner_ap)
    k.poly_mesh(curb_wall, z_roof - 0.16, z_roof + 0.36, 'bp2-wall-ivory', 2, 'parapet',
                's-rooflight-upstand-curb', 's_raised_rooflight')

    # Jodhpur-sandstone collar coping overhanging ONLY exposed terrace edges (clipped clean of indoor rooms!)
    coping_raw = outer_curb_raw.buffer(0.045, join_style=2).difference(inner_ap.buffer(-0.015, join_style=2))
    coping_clean = coping_raw.difference(indoor_clip_mask)
    k.poly_mesh(coping_clean, z_roof + 0.36, z_roof + 0.405, 'bp2-jodhpur-trim', 2, 'coping',
                't10-sunroof-jodhpur-cap', 's_raised_rooflight')

    # Matte-charcoal anodized aluminum skylight perimeter frame & laminated solar glass
    frame_ring = outer_curb.buffer(-0.015, join_style=2).difference(inner_ap)
    k.poly_mesh(frame_ring, z_roof + 0.405, z_roof + 0.475, 'bp2-window-bronze', 2, 'joinery',
                's-rooflight-frame', 's_raised_rooflight')
    k.poly_mesh(inner_ap.buffer(0.02, join_style=2), z_roof + 0.430, z_roof + 0.456, 'bp2-pergola-glass', 2, 'glass',
                's-rooflight-glass', 's_raised_rooflight')

    # Matte-charcoal structural mullion grid across BOTH skylight bays
    for bay_tag, bx0, by0, bx1, by1, nx_m, ny_m in (
        ('living', *lv_ap.bounds, 2, 4),
        ('dining', *dv_ap.bounds, 2, 4),
    ):
        for i in range(1, ny_m):
            my = by0 + i * (by1 - by0) / ny_m
            k.rect((bx0 - 0.02, my - 0.022, z_roof + 0.39, bx1 + 0.02, my + 0.022, z_roof + 0.482),
                   'bp2-window-bronze', 2, 'joinery', f's-rooflight-{bay_tag}-my-{i}', 's_raised_rooflight')
        for j in range(1, nx_m):
            mx = bx0 + j * (bx1 - bx0) / nx_m
            k.rect((mx - 0.024, by0 - 0.02, z_roof + 0.39, mx + 0.024, by1 + 0.02, z_roof + 0.488),
                   'bp2-window-bronze', 2, 'joinery', f's-rooflight-{bay_tag}-mx-{j}', 's_raised_rooflight')
    # Single unified-pitch warm-teak sun-breaker louver grid clipped cleanly to the merged L-aperture
    # (zero stepped/overlapping louver ends at the Living-Dining void junction!)
    ap_clip = inner_ap.buffer(-0.015, join_style=2)
    ap_x0, ap_y0, ap_x1, ap_y1 = ap_clip.bounds
    cur_y = ap_y0 + 0.16
    li = 0
    while cur_y < ap_y1 - 0.12:
        slat = box(ap_x0, cur_y, ap_x1, cur_y + 0.044).intersection(ap_clip)
        if not slat.is_empty:
            geoms = list(slat.geoms) if hasattr(slat, 'geoms') else [slat]
            for gi_s, sg in enumerate(geoms):
                if sg.area > 1e-4:
                    k.poly_mesh(sg, z_roof + 0.25, z_roof + 0.355,
                                'bp2-soffit-wood', 2, 'pergola',
                                f't10-skylight-louver-{li}' if gi_s == 0 else f't10-skylight-louver-{li}-{gi_s}',
                                's_raised_rooflight')
        cur_y += 0.28
        li += 1

    # Perimeter recessed warm LED graze ribbon strictly inside the skylight shaft well (clear of F1-ceiling soffit -> zero Z-fighting)
    shaft_ring = full_void_m.buffer(0.004, join_style=2).difference(full_void_m.buffer(-0.028, join_style=2))
    k.poly_mesh(shaft_ring, z_roof - 0.138, z_roof - 0.105, 'cove_led_warm', 2, 'cove',
                't10-skylight-shaft-led', 's_raised_rooflight')

    # Frameless clear glass safety balustrade wrapping ALL exposed Floor 2 terrace sides of the skylight
    # (east edge of living bay x=23.0, north edge of dining bay y=24.25, east edge of dining bay x=33.0).
    # Wall-abutment start/end posts offset +/-0.090 m from wall centerlines (+/-60 mm half-wall +/-30 mm half-post)
    # so both 60x60 mm charcoal posts stand cleanly visible and flush against the exterior faces of s-wall-8 & s-wall-11.
    sky_guard_pts = [
        lm_off(23.0, 15.5, -0.090, -0.14),
        lm_off(23.0, 24.25, 0.14, -0.14),
        lm_off(33.0, 24.25, 0.14, -0.14),
        lm_off(33.0, 33.0, 0.090, -0.14),
    ]
    for gi in range(len(sky_guard_pts) - 1):
        _build_glass_teak_balustrade(
            k, sky_guard_pts[gi], sky_guard_pts[gi + 1], z_roof, 1.08, 2,
            f's-rooflight-safety-{gi}', 's_raised_rooflight',
            start_post=(gi == 0), end_post=True,
        )

    # Sculptural Brushed-Gold & Warm-LED Chandeliers suspended down BOTH lobes of the Great Atrium!
    # Structural bronze hanger cross-bars tie each canopy cleanly into the flanking skylight mullions.
    # 1. 3-Ring Dining Atrium Chandelier over the marble dining table
    dcx, dcy = local_m(28.0, 28.0)
    dv_my1 = dv_ap.bounds[1] + 1 * (dv_ap.bounds[3] - dv_ap.bounds[1]) / 4.0
    dv_my2 = dv_ap.bounds[1] + 2 * (dv_ap.bounds[3] - dv_ap.bounds[1]) / 4.0
    k.rect((dcx - 0.020, dv_my1 - 0.015, z_roof + 0.375, dcx + 0.020, dv_my2 + 0.015, z_roof + 0.415),
           'bp2-window-bronze', 2, 'joinery', 's-rooflight-dining-chand-bar', 's_raised_rooflight')
    k.cylinder((dcx, dcy, z_roof + 0.36), 0.19, 0.04, 'chandelier_gold_ring', 2, 'fixture')
    for idx, (rad, rz, tilt) in enumerate(((0.72, H + 1.45, 0.03), (0.52, H + 0.65, -0.03), (0.35, H - 0.12, 0.02))):
        tg = trimesh.creation.torus(major_radius=rad, minor_radius=0.020, major_sections=48, minor_sections=14)
        tl = trimesh.creation.torus(major_radius=rad - 0.016, minor_radius=0.012, major_sections=48, minor_sections=10)
        k.node(k.asset(tg, smooth=True), 'chandelier_gold_ring', (dcx, dcy, rz), rot=(tilt, -tilt, 0),
               floor=1, role='fixture', name=f'void-chandelier-ring-{idx}', owner=owner)
        k.node(k.asset(tl, smooth=True), 'cove_led_warm', (dcx, dcy, rz - 0.012), rot=(tilt, -tilt, 0),
               floor=1, role='fixture', name=f'void-chandelier-glow-{idx}', owner=owner)
        for ci in range(3):
            ang = ci * 2.0 * math.pi / 3.0 + idx * 0.42
            k.beam((dcx + rad * math.cos(ang), dcy + rad * math.sin(ang), rz),
                   (dcx + 0.13 * math.cos(ang), dcy + 0.13 * math.sin(ang), z_roof + 0.36),
                   0.0045, 'chandelier_gold_ring', 1, 'fixture')

    # 2. Companion 2-Ring Living Atrium Chandelier centered in the Living double-height void
    lcx, lcy = local_m(17.2, 20.2)
    lv_my2 = lv_ap.bounds[1] + 2 * (lv_ap.bounds[3] - lv_ap.bounds[1]) / 4.0
    lv_my3 = lv_ap.bounds[1] + 3 * (lv_ap.bounds[3] - lv_ap.bounds[1]) / 4.0
    k.rect((lcx - 0.020, lv_my2 - 0.015, z_roof + 0.375, lcx + 0.020, lv_my3 + 0.015, z_roof + 0.415),
           'bp2-window-bronze', 2, 'joinery', 's-rooflight-living-chand-bar', 's_raised_rooflight')
    k.cylinder((lcx, lcy, z_roof + 0.36), 0.18, 0.04, 'chandelier_gold_ring', 2, 'fixture')
    for idx, (rad, rz, tilt) in enumerate(((0.80, H + 1.35, -0.025), (0.56, H + 0.48, 0.025))):
        tg = trimesh.creation.torus(major_radius=rad, minor_radius=0.020, major_sections=48, minor_sections=14)
        tl = trimesh.creation.torus(major_radius=rad - 0.016, minor_radius=0.012, major_sections=48, minor_sections=10)
        k.node(k.asset(tg, smooth=True), 'chandelier_gold_ring', (lcx, lcy, rz), rot=(tilt, tilt, 0),
               floor=1, role='fixture', name=f'living-chandelier-ring-{idx}', owner=owner)
        k.node(k.asset(tl, smooth=True), 'cove_led_warm', (lcx, lcy, rz - 0.012), rot=(tilt, tilt, 0),
               floor=1, role='fixture', name=f'living-chandelier-glow-{idx}', owner=owner)
        for ci in range(3):
            ang = ci * 2.0 * math.pi / 3.0 + idx * 0.55
            k.beam((lcx + rad * math.cos(ang), lcy + rad * math.sin(ang), rz),
                   (lcx + 0.12 * math.cos(ang), lcy + 0.12 * math.sin(ang), z_roof + 0.36),
                   0.0045, 'chandelier_gold_ring', 1, 'fixture')

    # Balanced zenithal skylight daylight shafts & warm chandelier glows across BOTH voids
    k.light((dcx, dcy, z_roof - 0.15), 72.0, kind='daylight-shaft')
    k.light((dcx, dcy, H + 0.85), 48.0, kind='chandelier')
    k.light((dcx, dcy, 2.35), 40.0, kind='chandelier')
    k.light((lcx, lcy, z_roof - 0.15), 76.0, kind='daylight-shaft')
    k.light((lcx, lcy, H + 0.85), 46.0, kind='chandelier')
    k.light((lcx, lcy, 2.50), 38.0, kind='chandelier')


def _upgrade_all_windows_t10(k: SceneKit, scene: dict, building: dict, H: float) -> int:
    """Upgrade every window across Ground, First & Second Floors to Bungalow Part 2 modern-traditional
    French-casement craftsmanship, with custom 3-bay modern panoramic glazing for `icu_east_window_1`,
    frosted high clerestory for `icu_south_clerestory`, and tall 4-bay clear French glazing for
    `verandah_dining_french_bay`."""
    hosts = {w['id']: w for w in building['walls']}
    space_poly = {s['id']: Polygon(np.array(s['clear'], dtype=float) / 1000.0) for s in building['spaces']}
    space_kind = {s['id']: s['kind'] for s in building['spaces']}

    window_ids = {o['id'] for o in building['openings'] if o['kind'] == 'window'}
    scene['nodes'][:] = [
        n for n in scene['nodes']
        if not (
            (n.get('owner') in window_ids and n.get('role') in ('joinery', 'glass', 'sill', 'window-hood', 'window-surround', 'blind'))
            or n.get('role') == 'window-surround'
            or str(n.get('id', '')).startswith('stair-1/east-windows-hood')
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
        clerestory = oid == 'icu_south_clerestory'
        modern_panoramic = oid == 'icu_east_window_1'
        french_bay = oid == 'verandah_dining_french_bay'
        is_covered_zone = bool(connects & {'verandah', 'car_porch'}) or oid in ('ff_study_south_window', 'ff_gallery_terrace_window')
        is_west_lot_edge = o.get('wall_ref') == 'x=0.0'
        is_north_lot_edge = o.get('wall_ref') == 'y=0.0'
        is_atrium_win = oid == 'sf_hall_atrium_window'
        headroom_above = (f * H + (H - 0.20)) - (z0 + zh)
        open_air_hood = (
            (not is_covered_zone)
            and (not is_west_lot_edge)
            and (not is_atrium_win)
            and (not clerestory)
            and (headroom_above >= 0.22)
        )
        grand = (not wet) and (not is_atrium_win) and (not clerestory) and zh >= 1.50

        def part(x: float, depth: float, z: float, sx: float, sy: float, sz: float,
                 mat: str, role: str = 'joinery', name: str | None = None):
            q = p + uv * x + nv * depth
            return k.node(k.cube, mat, (q[0], q[1], z), (sx, sy, sz), (0.0, 0.0, ang),
                          f, role, name=name, owner=oid)

        # A. Limestone-Ivory Architectural Architrave Surround
        surr_w = 0.056 if clerestory else (0.086 if grand else 0.068)
        surr_d = 0.026 if is_west_lot_edge else (0.048 if grand else 0.036)
        ext_d = -t_half - surr_d / 2.0 + 0.004
        part(-surr_w / 2.0 + 0.008, ext_d, z0 + zh / 2.0, surr_w, surr_d, zh + surr_w * 0.35, 'bp2-window-stone')
        part(ow + surr_w / 2.0 - 0.008, ext_d, z0 + zh / 2.0, surr_w, surr_d, zh + surr_w * 0.35, 'bp2-window-stone')
        top_surr_h = min(surr_w, max(0.045, headroom_above - 0.02))
        part(ow / 2.0, ext_d, z0 + zh + top_surr_h / 2.0 - 0.006, ow + 2.0 * surr_w - 0.010, surr_d + 0.010, top_surr_h,
             'bp2-window-stone', name=f't10-win-{oid}-lintel')
        part(0.013, -t_half - 0.012, z0 + zh / 2.0, 0.026, 0.024, zh, 'bp2-travertine')
        part(ow - 0.013, -t_half - 0.012, z0 + zh / 2.0, 0.026, 0.024, zh, 'bp2-travertine')
        part(ow / 2.0, -t_half - 0.012, z0 + zh - 0.013, ow, 0.024, 0.026, 'bp2-travertine')
        if grand and not is_west_lot_edge and not modern_panoramic and top_surr_h >= 0.07:
            part(ow / 2.0, ext_d - 0.009, z0 + zh + top_surr_h * 0.50, 0.13, surr_d + 0.022, top_surr_h + 0.032, 'bp2-window-stone')

        # B. Moulded Jodhpur-Sandstone Exterior Sill & Honed Interior Sill
        sill_proj = 0.045 if (is_west_lot_edge or clerestory) else (0.105 if grand else 0.082)
        sill_ext = 0.052 if (is_west_lot_edge or clerestory) else (0.100 if grand else 0.074)
        part(ow / 2.0, -t_half - sill_proj / 2.0 + 0.008, z0 - 0.030, ow + 2.0 * sill_ext, sill_proj + 0.018, 0.058, 'bp2-jodhpur-trim', 'sill')
        if not is_west_lot_edge and not clerestory:
            part(ow / 2.0, -t_half - sill_proj * 0.34, z0 - 0.074, ow + 2.0 * (sill_ext - 0.03), sill_proj * 0.64, 0.036, 'bp2-window-stone', 'sill')
            if grand and not modern_panoramic and not french_bay:
                for sx_c in (0.05, ow - 0.05):
                    part(sx_c, -t_half - 0.042, z0 - 0.122, 0.084, 0.076, 0.064, 'bp2-window-stone', 'sill')
        part(ow / 2.0, t_half - 0.030, z0 - 0.016, ow + 0.05, 0.10, 0.032, 'bp2-travertine', 'sill')

        # C. Glazing & Mullions
        fw, fd = (0.040, 0.082) if modern_panoramic else (0.042, 0.076)
        fmat = 'bp2-window-bronze'
        part(fw / 2.0, 0.0, z0 + zh / 2.0, fw, fd, zh, fmat)
        part(ow - fw / 2.0, 0.0, z0 + zh / 2.0, fw, fd, zh, fmat)
        part(ow / 2.0, 0.0, z0 + zh - fw / 2.0, ow, fd, fw, fmat)
        part(ow / 2.0, 0.0, z0 + fw / 2.0, ow, fd, fw, fmat)
        glass_mat = 't9-frosted-glass' if (wet or clerestory) else ('t9-clear-glass' if (modern_panoramic or french_bay) else 'bp2-window-glass')
        part(ow / 2.0, 0.003, z0 + zh / 2.0, ow - 2.0 * fw + 0.008, 0.010, zh - 2.0 * fw + 0.008,
             glass_mat, 'glass', name=f't10-win-{oid}-glass')

        if modern_panoramic:
            # 1 : 2 : 1 3-bay modern panoramic picture window looking onto the 5' NE boring/garden court
            inner_h = zh - 2.0 * fw
            for m_frac, h_off in ((0.25, -0.030), (0.75, 0.030)):
                mx = fw + (ow - 2.0 * fw) * m_frac
                part(mx, 0.0, z0 + zh / 2.0, 0.032, fd * 0.90, inner_h, fmat, name=f't10-win-{oid}-mullion-{int(m_frac*100)}')
                part(mx, fd * 0.45 + 0.002, z0 + zh / 2.0, 0.005, 0.005, inner_h - 0.04, 'bp2-brass')
                for side_d in (-0.045, 0.045):
                    pt_h = p + uv * (mx + h_off) + nv * side_d
                    _beam_owned(k, (pt_h[0], pt_h[1], z0 + zh * 0.44),
                                (pt_h[0], pt_h[1], z0 + zh * 0.44 + 0.16), 0.0055, 'bp2-brass', f, 'joinery', oid)
            part(ow / 2.0, t_half - 0.004, z0 + zh - 0.014, ow + 0.036, 0.018, 0.028, fmat)
            part(0.006, t_half - 0.004, z0 + zh / 2.0, 0.024, 0.018, zh, fmat)
            part(ow - 0.006, t_half - 0.004, z0 + zh / 2.0, 0.024, 0.018, zh, fmat)
        elif clerestory:
            for ci in range(1, 3):
                part(ow * ci / 3.0, 0.0, z0 + zh / 2.0, 0.028, fd * 0.85, zh - 2.0 * fw, fmat)
        elif grand:
            transom_h = min(0.42, zh * 0.22)
            tz = z0 + zh - transom_h
            part(ow / 2.0, 0.0, tz, ow - 2.0 * fw, fd, 0.036, fmat)
            part(ow / 2.0, -fd / 2.0 - 0.002, tz, ow - 2.0 * fw - 0.02, 0.008, 0.011, 'bp2-brass')
            cols = 4 if french_bay else max(1, min(5, int(round(ow / 0.80))))
            if ow >= 1.15 and cols < 2:
                cols = 2
            lower_h = tz - (z0 + fw)
            for i in range(1, cols):
                mx = ow * i / cols
                part(mx, 0.0, z0 + fw + lower_h / 2.0, 0.028, fd * 0.85, lower_h, fmat)
                part(mx, 0.0, tz + transom_h / 2.0 - fw / 2.0, 0.022, fd * 0.72, transom_h - fw, fmat)
            for frac in ((0.33, 0.67) if not french_bay else (0.28, 0.62)):
                part(ow / 2.0, 0.0, z0 + fw + lower_h * frac, ow - 2.0 * fw, 0.020, 0.015, fmat)
            t_bot, t_top = tz + 0.020, z0 + zh - fw - 0.004
            t_mid = 0.5 * (t_bot + t_top)
            for i in range(cols):
                xa = fw + (ow - 2.0 * fw) * (i / cols)
                xb = fw + (ow - 2.0 * fw) * ((i + 1) / cols)
                xm = 0.5 * (xa + xb)
                for (u0_, v0_), (u1_, v1_) in (
                    ((xa + 0.016, t_mid), (xm, t_top)),
                    ((xm, t_top), (xb - 0.016, t_mid)),
                    ((xb - 0.016, t_mid), (xm, t_bot)),
                    ((xm, t_bot), (xa + 0.016, t_mid)),
                ):
                    pt0 = p + uv * u0_ - nv * 0.010
                    pt1 = p + uv * u1_ - nv * 0.010
                    _beam_owned(k, (pt0[0], pt0[1], v0_), (pt1[0], pt1[1], v1_), 0.0058, 'bp2-brass', f, 'joinery', oid)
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

        # D. Sculpted Horizontal Cornice Hood / Chhajja with Warm Teak Soffit & Stepped Stone Corbels
        if open_air_hood:
            is_east_gully = o.get('wall_ref') == 'x=47.0'
            hood_proj = 0.36 if (is_north_lot_edge or is_east_gully) else (0.46 if grand else 0.36)
            hood_ext = 0.16 if grand else 0.13
            hood_w = ow + 2.0 * hood_ext
            z_hood = z0 + zh + top_surr_h
            part(ow / 2.0, -t_half - hood_proj / 2.0 + 0.005, z_hood + 0.042, hood_w, hood_proj + 0.01, 0.084,
                 'bp2-window-stone', 'window-hood', name=f't10-hood-{oid}')
            part(ow / 2.0, -t_half - (hood_proj + 0.05) / 2.0 + 0.005, z_hood + 0.104, hood_w + 0.08, hood_proj + 0.06, 0.042,
                 'bp2-jodhpur-trim', 'window-hood')
            part(ow / 2.0, -t_half - (hood_proj + 0.022) / 2.0 + 0.005, z_hood + 0.079, hood_w + 0.03, hood_proj + 0.032, 0.013,
                 'bp2-window-bronze', 'window-hood')
            part(ow / 2.0, -t_half - (hood_proj - 0.06) / 2.0, z_hood - 0.006, hood_w - 0.12, hood_proj - 0.08, 0.018,
                 'bp2-soffit-wood', 'window-hood')
            corbel_w = 0.080 if grand else 0.064
            corbel_xs = [-hood_ext + 0.085, ow + hood_ext - 0.085]
            if ow >= 2.2:
                corbel_xs.append(ow / 2.0)
            for cx in corbel_xs:
                steps_spec = (
                    (hood_proj * 0.74, 0.064, z_hood - 0.032),
                    (hood_proj * 0.46, 0.068, z_hood - 0.098),
                )
                for c_proj, c_h, c_z in steps_spec:
                    part(cx, -t_half - c_proj / 2.0 + 0.005, c_z, corbel_w, c_proj + 0.01, c_h, 'bp2-jodhpur-trim', 'window-hood')
        elif is_covered_zone and not clerestory and headroom_above >= 0.12:
            z_hdr = z0 + zh + top_surr_h
            part(ow / 2.0, -t_half - 0.062, z_hdr + 0.022, ow + 2.0 * surr_w + 0.08, 0.125, 0.044,
                 'bp2-jodhpur-trim', 'window-hood', name=f't10-hdr-{oid}')

        upgraded += 1

    # Add matching limestone surrounds & crowns to exterior hinged terrace doors
    for o in building['openings']:
        oid = o['id']
        if oid not in ('sf_lobby_terrace_door', 'sf_stair_terrace_door'):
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
        dp(ow / 2.0, -t_half - 0.13, z0 + zh + sw + 0.026, ow + 2.0 * sw + 0.12, 0.26, 0.052, 'bp2-jodhpur-trim', 'window-hood')

    return upgraded


def _add_honda_city_facing_east(k: SceneKit, materials: dict, cx: float, cy: float, z_porch: float) -> None:
    """Reuse Tirumala 7's PCHIP-lofted 5th-Gen Honda City sedan rotated -90 deg about +Z
    so it parks East-West facing EAST (-Y_scene) toward East Colony Road with zero duplication."""
    ck = SceneKit(random.Random(1010))
    _build_honda_city_sedan(ck, materials, 0.0, 0.0, 0.0)
    asset_remap: dict[str, str] = {}
    for aid, adata in ck.assets.items():
        if aid in ('unit-box', 'unit-cube', 'unit-cylinder') and aid in k.assets:
            asset_remap[aid] = aid
        else:
            new_aid = f't10-car-{aid}'
            k.assets[new_aid] = adata
            asset_remap[aid] = new_aid

    # Exact sxyz left-multiplication by Rz(-pi/2): (x, y, z) -> (y, -x, z), rz -> rz - pi/2
    for idx, cn in enumerate(ck.nodes):
        nc = dict(cn)
        nc['asset'] = asset_remap[cn['asset']]
        px, py, pz = cn['position']
        rx, ry, rz = cn['rotation']
        nc['position'] = [round(cx + py, 5), round(cy - px, 5), round(z_porch + pz, 5)]
        nc['rotation'] = [rx, ry, round(rz - math.pi / 2.0, 6)]
        if str(nc.get('id', '')).startswith('object-'):
            nc['id'] = f't10-car-node-{idx}'
        k.nodes.append(nc)


def _add_ne_boring_court(k: SceneKit) -> None:
    """Build the mandatory 5'0" x 12'0" (60 sq ft) open-to-sky NE Water Boring Court:
    sanitary raised borewell apron, steel casing head & bolted flange cap, riser elbow & gauge,
    compact ventilated ivory-and-teak louvered pump housing, paved inspection path,
    lush east-wall planters visible through the Home ICU panoramic window, and direct step from car porch."""
    owner = 'ne_boring_court'
    bc_room = {'id': 'ne_boring_court', 'floor': 0}

    # Honed warm-ivory limestone inspection paving (z=0.002..0.024 m, 220 mm above car porch for sanitary drainage!)
    # Recessed south step notch leaves ne_boring_court/porch-step 100% open and visible while keeping car porch flush.
    bc_pav_poly = box(*box_m(45.0, 0.0, 50.0, 12.0)).difference(box(*box_m(*BORING_STEP_NOTCH_FT)))
    k.poly_mesh(bc_pav_poly, 0.002, 0.024, 'bp2-veranda-stone', 0, 'floor',
                'ne_boring_court/paving', owner)

    # Travertine stepping pads along the clear inspection path (x=45.4..48.2', y=3.8..10.8')
    for si, sy_ft in enumerate((4.6, 6.8, 9.0)):
        px0, py0, px1, py1 = box_m(45.65, sy_ft - 0.72, 47.75, sy_ft + 0.72)
        k.rect((px0, py0, 0.024, px1, py1, 0.040), 'bp2-jodhpur-trim', 0, 'finish',
               f'ne_boring_court/step-pad-{si}', owner)

    # Direct transition step from Car Porch (z=-0.220 m) up onto NE Boring Court (z=0.024 m)
    # Recessed cleanly inside BORING_STEP_NOTCH_FT (y=11.20..12.20') so the 4'3" walkway stays 100% flush & step is unburied!
    st0, sty0, st1, sty1 = box_m(*BORING_STEP_NOTCH_FT)
    k.rect((st0, sty0, PORCH_Z, st1, sty1, -0.098), 'bp2-step-stone', 0, 'step',
           'ne_boring_court/porch-step', owner)

    # Raised sanitary concrete borewell apron & bolted steel casing head (x=45.55..47.15', y=0.95..2.55')
    ax0, ay0, ax1, ay1 = box_m(45.60, 1.00, 47.10, 2.50)
    acx, acy = 0.5 * (ax0 + ax1), 0.5 * (ay0 + ay1)
    k.rect((ax0, ay0, 0.024, ax1, ay1, 0.115), 'bp2-plinth-stone', 0, 'furniture',
           'ne_boring_court/borewell-apron', owner)
    k.rect((ax0 - 0.015, ay0 - 0.015, 0.115, ax1 + 0.015, ay1 + 0.015, 0.140), 'bp2-jodhpur-trim', 0, 'detail',
           owner=owner)
    # Steel borewell casing pipe, bolted flange cap, delivery riser elbow & pressure gauge
    k.node(k.cyl, 'bp2-charcoal', (acx, acy, 0.255), (0.095, 0.095, 0.23), floor=0, role='furniture',
           name='ne_boring_court/borewell-head', owner=owner)
    k.node(k.cyl, 'steel', (acx, acy, 0.378), (0.125, 0.125, 0.024), floor=0, role='detail', owner=owner)
    for bi in range(6):
        ang = bi * math.pi / 3.0
        k.node(k.cyl, 'bp2-brass', (acx + 0.10 * math.cos(ang), acy + 0.10 * math.sin(ang), 0.394),
               (0.010, 0.010, 0.016), floor=0, role='detail', owner=owner)
    # Delivery elbow piping running neatly east into the compact covered pump housing
    _beam_owned(k, (acx, acy, 0.39), (acx, acy, 0.50), 0.022, 'steel', 0, 'detail', owner)
    _beam_owned(k, (acx, acy, 0.50), (acx, acy - 0.42, 0.50), 0.022, 'steel', 0, 'detail', owner)
    _beam_owned(k, (acx, acy - 0.42, 0.50), (acx, acy - 0.42, 0.34), 0.022, 'steel', 0, 'detail', owner)
    k.node(k.cyl, 'bp2-brass', (acx, acy - 0.16, 0.545), (0.032, 0.032, 0.018),
           rot=(math.pi / 2.0, 0.0, 0.0), floor=0, role='detail', owner=owner)
    k.furnishing('borewell-head', bc_room, box(ax0, ay0, ax1, ay1))

    # Compact ventilated ivory-stucco & teak-louvered pump housing cabinet (x=47.45..49.25', y=0.75..2.75')
    ph0, phy0, ph1, phy1 = box_m(47.45, 0.75, 49.25, 2.75)
    k.rect((ph0, phy0, 0.024, ph1, phy1, 0.085), 'bp2-plinth-stone', 0, 'furniture', owner=owner)
    k.rect((ph0 + 0.01, phy0 + 0.01, 0.085, ph1 - 0.01, phy1 - 0.01, 0.72), 'bp2-wall-ivory', 0, 'furniture',
           'ne_boring_court/pump-housing', owner)
    # Ventilated warm-teak horizontal louver door on the south face (X = ph0) facing the inspection path
    for li in range(5):
        lz = 0.20 + li * 0.092
        k.rect((ph0 - 0.012, phy0 + 0.07, lz, ph0 + 0.014, phy1 - 0.07, lz + 0.052),
               'bp2-teak', 0, 'detail', owner=owner)
    k.rect((ph0 - 0.022, phy1 - 0.12, 0.44, ph0 - 0.008, phy1 - 0.08, 0.56), 'bp2-brass', 0, 'detail', owner=owner)
    k.rect((ph0 - 0.03, phy0 - 0.03, 0.72, ph1 + 0.03, phy1 + 0.03, 0.775), 'bp2-jodhpur-trim', 0, 'furniture',
           'ne_boring_court/pump-housing-lid', owner)
    k.furnishing('pump-housing', bc_room, box(ph0, phy0, ph1, phy1))

    # Slim manicured planter troughs with bougainvillea & areca along the east boundary wall
    # (framed beautifully directly outside the Home ICU's 8'0" 3-bay panoramic east window!)
    for bi, by_ft in enumerate((6.10, 9.45)):
        xm, ym = local_m(48.52, by_ft)
        pf = _add_bougainvillea_planter(k, xm, ym, 0.024, 0.86, 0.30, 0.42, rot=0.0,
                                        floor=0, owner=f'ne_boring_court/planter-{bi}', seed=70 + bi)
        k.furnishing(f'planter-{bi}', bc_room, pf)
    ap_x, ap_y = local_m(48.75, 3.65)
    ap_f = add_sculpted_planter(k, ap_x, ap_y, 0.024, 0.17, 0.40, 'bp2-planter-charcoal', style='areca',
                                floor=0, owner='ne_boring_court/palm')
    k.furnishing('palm', bc_room, ap_f)

    # Warm exterior wall sconces illuminating the NE boring garden court from Home ICU east piers
    for sy_ft in (1.15, 10.85):
        xm, ym = local_m(45.0, sy_ft)
        add_wall_sconce(k, xm, ym - 0.064, 1.68, 0.0, -1.0, floor=0, power=9.0, owner='ne_boring_court/lights')


def _furnish_ground_floor_t10(k: SceneKit, scene: dict, b: dict, H: float) -> dict:
    """Furnish all Tirumala 10 Ground Floor rooms, interactive sliders, boutique Home ICU,
    open 469 sq ft Drawing–Living great room, uncluttered Central Verandah, and preserved South Core."""
    metrics: dict = {}

    # -----------------------------------------------------------------------
    # 1. Interactive Ultra-Clear 3-Panel Glass Sliders (Home ICU <-> Living & Verandah)
    # -----------------------------------------------------------------------
    # 1a. `icu_west_slider` on x=26.0', y=6.36..11.76' (5.40' = 45.0% of 12' wall)
    #     Rides on LIVING-HALL (+Y, west, track_sign=+1.0) face of x=26.0', slides NORTH (park_dir=+1.0)
    #     onto living-hall face of the 55% solid opaque TV feature wall (y=0.0..6.36')!
    iw_sx0 = (40.0 - ICU_WEST_SLIDER_SPAN_FT[1]) * 0.3048   # 8.6076 m (13 mm north of y=12' inner face 8.5944 m)
    iw_sx1 = (40.0 - ICU_WEST_SLIDER_SPAN_FT[0]) * 0.3048   # 10.2535 m
    iw_y_wall = (50.0 - 26.0) * 0.3048                      # 7.3152 m
    iw_bay_w = (iw_sx1 - iw_sx0) - 0.056
    iw_pw = (iw_bay_w + (ICU_WEST_SLIDER_PANELS - 1) * 0.012) / ICU_WEST_SLIDER_PANELS
    iw_park_limit = round(iw_sx1 + iw_pw + (ICU_WEST_SLIDER_PANELS - 1) * 0.010 + 0.024, 4)  # ~10.835 m (1.30 m south of north wall!)
    iw_info = _build_bypass_4panel_glass_slider(
        k, scene, 'icu_west_slider',
        wall_axis='y', wall_coord=iw_y_wall,
        span0=iw_sx0, span1=iw_sx1,
        height=SLIDER_HEIGHT_MM / 1000.0,
        track_sign=1.0, park_dir=1.0,
        park_limit=iw_park_limit,
        wall_thickness=0.12, floor=0, z_base=0.0,
        exterior_trim_sign=None,
        n_panels=ICU_WEST_SLIDER_PANELS,
    )

    # 1b. `icu_verandah_slider` on y=12.0', x=26.22..33.22' (7.00' = 2133.6 mm)
    #     Rides on HOME ICU (+X, north, track_sign=+1.0) face of y=12.0', slides EAST (park_dir=-1.0)
    #     onto the solid x=33.5..45.0' exterior wall (clear of car porch clerestory x=36.8..43.2'!).
    iv_sy0 = (50.0 - ICU_VERANDAH_SLIDER_SPAN_FT[1]) * 0.3048  # 5.1145 m (x=33.22')
    iv_sy1 = (50.0 - ICU_VERANDAH_SLIDER_SPAN_FT[0]) * 0.3048  # 7.2481 m (x=26.22', 7 mm east of x=26' inner face 7.2552 m)
    iv_x_wall = (40.0 - 12.0) * 0.3048                         # 8.5344 m
    iv_bay_w = (iv_sy1 - iv_sy0) - 0.056
    iv_pw = (iv_bay_w + (ICU_VERANDAH_SLIDER_PANELS - 1) * 0.012) / ICU_VERANDAH_SLIDER_PANELS
    iv_park_limit = round(iv_sy0 - iv_pw - (ICU_VERANDAH_SLIDER_PANELS - 1) * 0.010 - 0.028, 4)  # ~4.366 m (x=35.68', 340 mm west of clerestory!)
    iv_info = _build_bypass_4panel_glass_slider(
        k, scene, 'icu_verandah_slider',
        wall_axis='x', wall_coord=iv_x_wall,
        span0=iv_sy0, span1=iv_sy1,
        height=SLIDER_HEIGHT_MM / 1000.0,
        track_sign=1.0, park_dir=-1.0,
        park_limit=iv_park_limit,
        wall_thickness=0.12, floor=0, z_base=0.0,
        exterior_trim_sign=-1.0,
        n_panels=ICU_VERANDAH_SLIDER_PANELS,
    )
    # Keep slider threshold strictly between room tile (0.009 m) and floor-track (0.013 m) so zero layers are coplanar,
    # and scribe east exterior trim of `icu_verandah_slider` flush against `verandah/bp2-col-0` (x=33.63', Y_max=5.085 / shoe 5.105 m).
    for _th_id in ('t9-icu_west_slider-threshold', 't9-icu_verandah_slider-threshold'):
        _th = next((n for n in k.nodes if n.get('id') == _th_id), None)
        if _th is not None:
            _th['scale'][2] = 0.0115
            _th['position'][2] = 0.00575
    # Trim east (-Y) edge of `icu_west_slider` threshold 2 mm clear of `icu_verandah_slider` floor-track at SW corner
    _iw_th = next((n for n in k.nodes if n.get('id') == 't9-icu_west_slider-threshold'), None)
    if _iw_th is not None:
        _ty1 = _iw_th['position'][1] + 0.5 * _iw_th['scale'][1]
        _ty0_lim = iv_sy1 + 0.002
        if _iw_th['position'][1] - 0.5 * _iw_th['scale'][1] < _ty0_lim < _ty1:
            _iw_th['scale'][1] = round(_ty1 - _ty0_lim, 5)
            _iw_th['position'][1] = round(0.5 * (_ty0_lim + _ty1), 5)
    _iv_col_shaft_ymax = (50.0 - 33.63) * 0.3048 + 0.095 + 0.004  # 5.0886 m (4 mm reveal to column shaft)
    _iv_col_shoe_ymax = (50.0 - 33.63) * 0.3048 + 0.115 + 0.004   # 5.1086 m (4 mm reveal to column shoe)
    for _trim_id, _ymin_lim in (
        ('t9-icu_verandah_slider-ext-j0', _iv_col_shoe_ymax),
        ('t9-icu_verandah_slider-ext-lintel', _iv_col_shaft_ymax),
        ('t9-icu_verandah_slider-ext-crown', _iv_col_shaft_ymax),
    ):
        _tn = next((n for n in k.nodes if n.get('id') == _trim_id), None)
        if _tn is not None:
            _y0 = _tn['position'][1] - 0.5 * _tn['scale'][1]
            _y1 = _tn['position'][1] + 0.5 * _tn['scale'][1]
            if _y0 < _ymin_lim < _y1:
                _tn['scale'][1] = round(_y1 - _ymin_lim, 5)
                _tn['position'][1] = round(0.5 * (_ymin_lim + _y1), 5)
    # Upper return of ext-j0 above base shoe (z=0.114..2.638 m) meets column shaft cleanly with 4 mm reveal
    _j0 = next((n for n in k.nodes if n.get('id') == 't9-icu_verandah_slider-ext-j0'), None)
    if _j0 is not None:
        _jx0 = _j0['position'][0] - 0.5 * _j0['scale'][0]
        _jx1 = _j0['position'][0] + 0.5 * _j0['scale'][0]
        k.rect((_jx0, _iv_col_shaft_ymax, 0.114, _jx1, _iv_col_shoe_ymax, 2.638),
               _j0['material'], 0, 'joinery', 't9-icu_verandah_slider-ext-j0-upper', 'icu_verandah_slider')

    # 1c. Paired Vertical-Fluted Teak Main Double Entry Doors on Central Verandah west wall (x=24.0', y=14.6..20.2')
    #     + aligned glazed brass-diamond transom matching the 2.55 m slider head datum!
    md_s0 = (40.0 - 20.2) * 0.3048   # 6.0350 m
    md_s1 = (40.0 - 14.6) * 0.3048   # 7.7419 m
    md_y_wall = (50.0 - 24.0) * 0.3048  # 7.9248 m
    add_bp2_main_double_door(
        k, scene, 'main_double_doors',
        wall_axis='y', wall_coord=md_y_wall, span0=md_s0, span1=md_s1,
        height=2.25, ext_sign=-1.0, wall_thickness=0.12, floor=0, n_slats_per_leaf=7,
    )
    tf_lo, tf_hi = md_y_wall - 0.115, md_y_wall + 0.075
    k.rect((md_s0 - 0.075, tf_lo, 2.25, md_s0 + 0.052, tf_hi, 2.635),
           'bp2-charcoal', 0, 'door-portal', name='t10-main-door-transom-frame', owner='t10/main-door-transom')
    k.rect((md_s1 - 0.052, tf_lo, 2.25, md_s1 + 0.075, tf_hi, 2.635),
           'bp2-charcoal', 0, 'door-portal', owner='t10/main-door-transom')
    k.rect((md_s0 - 0.075, tf_lo, 2.25, md_s1 + 0.075, tf_hi, 2.312),
           'bp2-charcoal', 0, 'door-portal', owner='t10/main-door-transom')
    k.rect((md_s0 - 0.075, tf_lo, 2.558, md_s1 + 0.075, tf_hi, 2.635),
           'bp2-charcoal', 0, 'door-portal', owner='t10/main-door-transom')
    k.rect((md_s0 + 0.050, md_y_wall - 0.076, 2.312, md_s1 - 0.050, md_y_wall - 0.062, 2.558),
           'bp2-teak-dark', 0, 'door-portal', name='t10-main-door-transom-glass', owner='t10/main-door-transom')
    k.rect((md_s0 + 0.050, md_y_wall - 0.084, 2.312, md_s1 - 0.050, md_y_wall - 0.076, 2.558),
           'bp2-window-glass', 0, 'door-portal', owner='t10/main-door-transom')
    k.rect((md_s0 + 0.050, md_y_wall + 0.058, 2.312, md_s1 - 0.050, md_y_wall + 0.068, 2.558),
           'bp2-teak-dark', 0, 'door-portal', owner='t10/main-door-transom')
    td_span = (md_s1 - md_s0) - 0.104
    for di in range(4):
        xa = md_s0 + 0.052 + td_span * (di / 4.0)
        xb = md_s0 + 0.052 + td_span * ((di + 1) / 4.0)
        xm = 0.5 * (xa + xb)
        if di > 0:
            k.rect((xa - 0.011, md_y_wall - 0.100, 2.312, xa + 0.011, md_y_wall - 0.074, 2.558),
                   'bp2-charcoal', 0, 'door-portal', owner='t10/main-door-transom')
            k.rect((xa - 0.011, md_y_wall + 0.058, 2.312, xa + 0.011, md_y_wall + 0.076, 2.558),
                   'bp2-charcoal', 0, 'door-portal', owner='t10/main-door-transom')
        for (x_a, z_a), (x_b, z_b) in (
            ((xa + 0.015, 2.435), (xm, 2.544)),
            ((xm, 2.544), (xb - 0.015, 2.435)),
            ((xb - 0.015, 2.435), (xm, 2.326)),
            ((xm, 2.326), (xa + 0.015, 2.435)),
        ):
            _beam_owned(k, (x_a, md_y_wall - 0.094, z_a), (x_b, md_y_wall - 0.094, z_b),
                        0.0065, 'bp2-brass', 0, 'door-portal', 't10/main-door-transom')
            _beam_owned(k, (x_a, md_y_wall + 0.072, z_a), (x_b, md_y_wall + 0.072, z_b),
                        0.0060, 'bp2-brass', 0, 'door-portal', 't10/main-door-transom')
    k.rect((md_s0 - 0.14, md_y_wall - 0.145, 2.635, md_s1 + 0.14, md_y_wall - 0.060, 2.675),
           'bp2-jodhpur-trim', 0, 'door-portal', name='t10-main-door-crown', owner='t10/main-door-transom')

    # -----------------------------------------------------------------------
    # 2. Complete Boutique Home ICU Suite (19' x 12' = 228 sq ft, x=26..45', y=0..12')
    # -----------------------------------------------------------------------
    icu_room = {'id': 'home_icu', 'floor': 0}

    # Architectural charcoal perimeter floor inlay (flush proud of 9 mm ivory-vitrified tile, clipped cleanly at rug edge)
    # & recessed brass-lipped LED tray ceiling
    icu_b_out = box(*box_m(26.70, 0.70, 44.30, 11.20))
    icu_rug_cut = box(*box_m(35.20, 0.50, 44.35, 7.65))
    icu_border_poly = icu_b_out.difference(icu_b_out.buffer(-0.056, join_style=2)).difference(icu_rug_cut)
    k.poly_mesh(icu_border_poly,
                0.0092, 0.0114, 'border_inlay_charcoal', 0, 'finish', 'home_icu/floor-border', 'home_icu')
    ic_x0, ic_y0, ic_x1, ic_y1 = box_m(26.28, 0.30, 44.72, 11.70)
    ic_t_out = box(ic_x0, ic_y0, ic_x1, ic_y1)
    ic_t_in = box(ic_x0 + 0.42, ic_y0 + 0.42, ic_x1 - 0.42, ic_y1 - 0.42)
    k.poly_mesh(ic_t_out.difference(ic_t_in), 2.86, 2.98, 'bp2-wall-ivory', 0, 'ceiling',
                'home_icu/ceiling-tray', 'home_icu/ceiling')
    k.poly_mesh(ic_t_in.buffer(0.014, join_style=2).difference(ic_t_in), 2.852, 2.864,
                'bp2-brass', 0, 'ceiling', 'home_icu/ceiling-brass', 'home_icu/ceiling')
    k.poly_mesh(ic_t_in.buffer(0.036, join_style=2).difference(ic_t_in.buffer(0.014, join_style=2)),
                2.885, 2.905, 'cove_led_warm', 0, 'cove', 'home_icu/ceiling-cove-led', 'home_icu/ceiling')

    # Grand 55% Opaque West TV Feature Wall (x=26.0', y=0.00..6.36'):
    # Exact equal left (slider edge iw_sx1 = 10.2535 m) & right (north wall inner plaster 12.1320 m) drywall margins!
    north_wall_inner_x = (40.0 - 0.0) * 0.3048 - 0.060  # 12.1320 m
    tv_xm = 0.5 * (iw_sx1 + north_wall_inner_x)         # 11.1927 m (y_ft = 3.278')
    tv_y_face = iw_y_wall - 0.064                       # 7.2512 m (proud of ICU interior plaster face)
    tv_half_w = 0.62                                    # 1.24 m (55" OLED TV)
    tv_panel_hw = 0.76                                  # 1.52 m architectural fluted-teak + travertine panel
    # Exact drywall margins: (12.1320 - 10.2535)/2 - 0.76 = 0.1792 m LEFT == 0.1792 m RIGHT!

    k.rect((tv_xm - tv_panel_hw, tv_y_face - 0.022, 0.62, tv_xm + tv_panel_hw, tv_y_face, 2.48),
           'cladding_fluted_teak', 0, 'wall-panel', 'home_icu/tv-55in-panel', 'home_icu')
    k.rect((tv_xm - tv_panel_hw + 0.02, tv_y_face - 0.018, 0.60, tv_xm + tv_panel_hw - 0.02, tv_y_face, 0.62),
           'cove_led_warm', 0, 'cove', 'home_icu/tv-55in-halo', 'home_icu')
    k.rect((tv_xm - tv_panel_hw + 0.02, tv_y_face - 0.018, 2.48, tv_xm + tv_panel_hw - 0.02, tv_y_face, 2.50),
           'cove_led_warm', 0, 'cove', 'home_icu/tv-55in-halo-top', 'home_icu')
    stone_hw = 0.64
    k.rect((tv_xm - stone_hw, tv_y_face - 0.036, 0.72, tv_xm + stone_hw, tv_y_face - 0.022, 2.38),
           'bp2-travertine', 0, 'wall-panel', 'home_icu/tv-55in-stone', 'home_icu')
    for s_sgn in (-1.0, 1.0):
        bx_t = tv_xm + s_sgn * (stone_hw + 0.008)
        k.rect((bx_t - 0.007, tv_y_face - 0.040, 0.64, bx_t + 0.007, tv_y_face - 0.020, 2.46),
               'bp2-brass', 0, 'detail', owner='home_icu/tv-wall')
        for si in range(3):
            sx_s = tv_xm + s_sgn * (stone_hw + 0.036 + si * 0.034)
            k.rect((sx_s - 0.010, tv_y_face - 0.038, 0.64, sx_s + 0.010, tv_y_face - 0.022, 2.46),
                   'bp2-teak', 0, 'wall-panel', owner='home_icu/tv-wall')
    k.rect((tv_xm - tv_half_w - 0.015, tv_y_face - 0.068, 1.045, tv_xm + tv_half_w + 0.015, tv_y_face - 0.038, 1.795),
           'gola_matte_black', 0, 'detail', 'home_icu/tv-55in-bezel', 'home_icu')
    k.rect((tv_xm - tv_half_w, tv_y_face - 0.076, 1.06, tv_xm + tv_half_w, tv_y_face - 0.068, 1.78),
           'tv_oled_screen', 0, 'furniture', 'home_icu/tv-55in', 'home_icu')
    k.rect((tv_xm - 0.44, tv_y_face - 0.088, 0.90, tv_xm + 0.44, tv_y_face - 0.038, 0.955),
           'bp2-charcoal', 0, 'detail', 'home_icu/tv-soundbar', 'home_icu/tv-wall')
    # Styled floating 3-drawer teak & marble console with brass pulls & warm under-glow
    con_hw = 0.74
    k.rect((tv_xm - con_hw, tv_y_face - 0.27, 0.28, tv_xm + con_hw, tv_y_face, 0.50),
           'bp2-teak', 0, 'furniture', 'home_icu/tv-55in-console', 'home_icu')
    k.rect((tv_xm - con_hw, tv_y_face - 0.275, 0.50, tv_xm + con_hw, tv_y_face, 0.528),
           'dining_marble_top', 0, 'furniture', 'home_icu/tv-55in-console-top', 'home_icu')
    k.rect((tv_xm - con_hw + 0.05, tv_y_face - 0.20, 0.265, tv_xm + con_hw - 0.05, tv_y_face - 0.02, 0.28),
           'cove_led_warm', 0, 'cove', owner='home_icu/tv-wall')
    for di_x in (-0.48, 0.0, 0.48):
        k.rect((tv_xm + di_x - 0.085, tv_y_face - 0.284, 0.415, tv_xm + di_x + 0.085, tv_y_face - 0.270, 0.428),
               'bp2-brass', 0, 'detail', owner='home_icu/tv-wall')
    for sep_x in (-0.25, 0.25):
        k.rect((tv_xm + sep_x - 0.004, tv_y_face - 0.273, 0.295, tv_xm + sep_x + 0.004, tv_y_face - 0.268, 0.495),
               'bp2-teak-dark', 0, 'detail', owner='home_icu/tv-wall')
    _lathe(k, (tv_xm - 0.50, tv_y_face - 0.14, 0.528),
           [[0.0, 0.0], [0.045, 0.0], [0.088, 0.034], [0.095, 0.050], [0.082, 0.052], [0.042, 0.014], [0.001, 0.011]],
           'bp2-ceramic', floor=0, role='detail', owner='home_icu/tv-wall')
    _lathe(k, (tv_xm + 0.52, tv_y_face - 0.14, 0.528),
           [[0.0, 0.0], [0.028, 0.0], [0.045, 0.068], [0.036, 0.14], [0.018, 0.18], [0.001, 0.18]],
           'bp2-brass', floor=0, role='detail', owner='home_icu/tv-wall')
    k.rect((tv_xm + 0.22, tv_y_face - 0.21, 0.528, tv_xm + 0.40, tv_y_face - 0.07, 0.552),
           'bp2-cushion-sage', 0, 'detail', owner='home_icu/tv-wall')
    k.rect((tv_xm + 0.24, tv_y_face - 0.20, 0.552, tv_xm + 0.38, tv_y_face - 0.08, 0.574),
           'bp2-cushion-sand', 0, 'detail', owner='home_icu/tv-wall')
    k.furnishing('icu-tv-55in', icu_room, box(tv_xm - con_hw, tv_y_face - 0.275, tv_xm + con_hw, tv_y_face))

    # Plush woven warm-sand under-bed area rug
    ir_x0, ir_y0, ir_x1, ir_y1 = box_m(35.2, 0.50, 44.35, 7.65)
    k.rect((ir_x0, ir_y0, 0.004, ir_x1, ir_y1, 0.014), 'bp2-rug', 0, 'rug', 'home_icu/area-rug', 'home_icu')

    # Bespoke 5-panel vertical-channeled upholstered ivory bouclé comfort-care bed
    # Aligned DEAD-CENTER opposite the 55" OLED TV (bb_cx == tv_xm, y_ft = 3.278'), HEAD EAST per moderate Vastu!
    bed_yc_ft = 40.0 - tv_xm / 0.3048
    bed_x0_ft, bed_x1_ft = 36.85, 44.15  # 7.3' long
    bed_half_w_ft = 2.00                 # 4.0' (1.22 m) wide -> y=[1.28, 5.28], leaving room for slim north nightstand!
    bbx0, bby0, bbx1, bby1 = box_m(bed_x0_ft, bed_yc_ft - bed_half_w_ft, bed_x1_ft, bed_yc_ft + bed_half_w_ft)
    bb_cx, bb_cy = 0.5 * (bbx0 + bbx1), 0.5 * (bby0 + bby1)
    bb_w, bb_l = bbx1 - bbx0, bby1 - bby0

    k.rect((bbx0 + 0.08, bby0 + 0.08, 0.014, bbx1 - 0.08, bby1 - 0.08, 0.115),
           'bp2-teak-dark', 0, 'furniture', 'home_icu/bed-plinth', 'home_icu/bed')
    k.rect((bbx0 + 0.06, bby0 + 0.06, 0.018, bbx1 - 0.06, bby1 - 0.06, 0.042),
           'cove_led_warm', 0, 'cove', 'home_icu/bed-under-led', 'home_icu')
    k.rect((bbx0, bby0, 0.115, bbx1, bby1, 0.32), 'bp2-teak', 0, 'furniture', 'home_icu/bed-base', 'home_icu')
    k.rect((bbx0 - 0.004, bby0 - 0.004, 0.295, bbx1 + 0.004, bby1 + 0.004, 0.312),
           'bp2-brass', 0, 'detail', owner='home_icu/bed')
    for fx_b in (bbx0 + 0.09, bbx1 - 0.09):
        for fy_b in (bby0 + 0.10, bby1 - 0.10):
            k.node(k.cyl, 'bp2-brass', (fx_b, fy_b, 0.060), (0.024, 0.024, 0.092), floor=0, role='detail', owner='home_icu/bed')
    # 5-panel vertical-channeled upholstered ivory bouclé headboard (head EAST -> bby0)
    hb_y0, hb_y1 = bby0, bby0 + 0.13
    k.rect((bbx0 - 0.042, hb_y0, 0.115, bbx1 + 0.042, hb_y0 + 0.055, 1.15),
           'bp2-teak', 0, 'furniture', 'home_icu/headboard', 'home_icu')
    k.rect((bbx0 - 0.045, hb_y0 + 0.042, 1.125, bbx1 + 0.045, hb_y1 - 0.015, 1.155),
           'bp2-brass', 0, 'detail', owner='home_icu/bed')
    for hb_sx in (bbx0 - 0.026, bbx1 + 0.026):
        k.rect((hb_sx - 0.016, hb_y0, 0.115, hb_sx + 0.016, hb_y1 - 0.012, 1.15),
               'bp2-teak', 0, 'furniture', owner='home_icu/bed')
    chan_w = (bb_w - 0.012) / 5.0
    for ci_h in range(5):
        ch_x = bbx0 + 0.006 + (ci_h + 0.5) * chan_w
        _rbox(k, (ch_x, hb_y0 + 0.088, 0.70), (chan_w - 0.008, 0.075, 0.82),
              'bp2-cushion-ivory', floor=0, role='furniture', r=0.024, owner='home_icu/bed')
    # Thick opaque warm-ivory cotton mattress
    k.rect((bbx0 + 0.04, bby0 + 0.135, 0.32, bbx1 - 0.04, bby1 - 0.045, 0.545),
           't9-bed-linen', 0, 'furniture', 'home_icu/mattress', 'home_icu')
    _rbox(k, (bb_cx, 0.5 * (bby0 + 0.135 + bby1 - 0.045), 0.445), (bb_w - 0.06, bb_l - 0.16, 0.225),
          't9-bed-linen', floor=0, role='furniture', r=0.036, owner='home_icu/bed')
    # Folded taupe duvet + ivory turn-down sheet + terracotta velvet foot throw
    k.rect((bbx0 + 0.018, bby0 + 0.64, 0.545, bbx1 - 0.018, bby1 - 0.02, 0.605),
           'bp2-cushion-sand', 0, 'furniture', 'home_icu/duvet', 'home_icu')
    _rbox(k, (bb_cx, 0.5 * (bby0 + 0.65 + bby1 - 0.025), 0.578), (bb_w - 0.02, bb_l - 0.66, 0.072),
          'bp2-cushion-sand', floor=0, role='furniture', r=0.030, owner='home_icu/bed')
    _rbox(k, (bb_cx, bby0 + 0.62, 0.580), (bb_w - 0.03, 0.15, 0.068),
          't9-bed-linen', floor=0, role='furniture', r=0.026, owner='home_icu/bed')
    _rbox(k, (bb_cx, bby1 - 0.34, 0.614), (bb_w + 0.02, 0.46, 0.034),
          'sofa_terracotta_velvet', floor=0, role='furniture', r=0.015, owner='home_icu/bed')
    for dr_x in (bbx0 - 0.008, bbx1 + 0.008):
        k.rect((dr_x - 0.010, bby1 - 0.56, 0.34, dr_x + 0.010, bby1 - 0.12, 0.605),
               'sofa_terracotta_velvet', 0, 'furniture', owner='home_icu/bed')
    # Layered pillows
    k.rect((bb_cx - 0.44, bby0 + 0.18, 0.545, bb_cx + 0.44, bby0 + 0.42, 0.66),
           'bp2-cushion-ivory', 0, 'furniture', 'home_icu/pillows', 'home_icu')
    for px_off in (-0.28, 0.28):
        _rbox(k, (bb_cx + px_off, bby0 + 0.27, 0.625), (0.50, 0.28, 0.145),
              't9-bed-linen', floor=0, role='furniture', r=0.052, owner='home_icu/bed')
    for px_off, pmat in ((-0.23, 'bp2-cushion-sage'), (0.23, 'bp2-cushion-sand')):
        _rbox(k, (bb_cx + px_off, bby0 + 0.44, 0.655), (0.37, 0.15, 0.25),
              pmat, floor=0, role='furniture', r=0.046, owner='home_icu/bed')
    _rbox(k, (bb_cx, bby0 + 0.54, 0.625), (0.34, 0.12, 0.18),
          'sofa_terracotta_velvet', floor=0, role='furniture', r=0.040, owner='home_icu/bed')
    # Brushed-brass upper wellness assist grip rails
    for rs_sgn in (-1.0, 1.0):
        rx_rail = bb_cx + rs_sgn * (bb_w / 2.0 + 0.015)
        _beam_owned(k, (rx_rail, bby0 + 0.34, 0.69), (rx_rail, bby0 + 0.96, 0.69),
                    0.010, 'bp2-brass', 0, 'detail', 'home_icu/bed')
        for ry_post in (bby0 + 0.36, bby0 + 0.94):
            _beam_owned(k, (rx_rail, ry_post, 0.31), (rx_rail, ry_post, 0.69),
                        0.008, 'bp2-brass', 0, 'detail', 'home_icu/bed')
    k.furnishing('bed', icu_room, box(bbx0 - 0.03, bby0, bbx1 + 0.03, bby1))

    # Slim North Teak & Marble Nightstand + Glowing Ceramic/Brass Lamp (fits cleanly inside y=0.28..1.14'!)
    nnx0, nny0, nnx1, nny1 = box_m(42.75, 0.28, 44.15, 1.12)
    nn_cx, nn_cy = 0.5 * (nnx0 + nnx1), 0.5 * (nny0 + nny1)
    for lx in (nnx0 + 0.04, nnx1 - 0.04):
        for ly in (nny0 + 0.04, nny1 - 0.04):
            k.node(k.cyl, 'bp2-brass', (lx, ly, 0.095), (0.013, 0.013, 0.16), floor=0, role='detail', owner='home_icu/nightstand-n')
    k.rect((nnx0, nny0, 0.17, nnx1, nny1, 0.53), 'bp2-teak', 0, 'furniture', 'home_icu/nightstand-n', 'home_icu/nightstand-n')
    k.rect((nnx0 - 0.006, nny0 - 0.006, 0.53, nnx1 + 0.006, nny1 + 0.006, 0.556),
           'dining_marble_top', 0, 'furniture', owner='home_icu/nightstand-n')
    k.rect((nn_cx - 0.06, nny1, 0.39, nn_cx + 0.06, nny1 + 0.012, 0.405), 'bp2-brass', 0, 'detail', owner='home_icu/nightstand-n')
    _lathe(k, (nn_cx, nn_cy, 0.556),
           [[0.0, 0.0], [0.048, 0.0], [0.064, 0.075], [0.046, 0.165], [0.020, 0.205], [0.001, 0.205]],
           'bp2-ceramic', floor=0, role='detail', owner='home_icu/nightstand-n')
    k.node(k.cyl, 'bp2-brass', (nn_cx, nn_cy, 0.785), (0.013, 0.013, 0.075), floor=0, role='detail', owner='home_icu/nightstand-n')
    k.node(k.cyl, 'bp2-warm-light', (nn_cx, nn_cy, 0.88), (0.095, 0.095, 0.17), floor=0, role='fixture',
           name='home_icu/bedside-lamp-n', owner='home_icu/nightstand-n')
    k.light((nn_cx, nn_cy, 0.90), 11.0, color='#ffdfa6', kind='lamp')
    k.furnishing('nightstand-n', icu_room, box(nnx0, nny0, nnx1, nny1))

    # South 2-Drawer Teak & Quartz Wellness Cabinet + Slim Tilted Flat-Panel Patient Monitor
    eqx0, eqy0, eqx1, eqy1 = box_m(42.55, 5.60, 44.15, 7.30)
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

    # Ceiling-to-floor taupe linen side drapes & teak LED pelmet framing the 8'0" panoramic east window
    pel_x0, pel_y0, pel_x1, pel_y1 = box_m(44.36, 1.35, 44.78, 10.65)
    k.rect((pel_x0, pel_y0, 2.66, pel_x1, pel_y1, 2.86), 'bp2-teak', 0, 'curtain', 'home_icu/east-pelmet', 'home_icu/east-curtain')
    k.rect((pel_x0 + 0.02, pel_y0 + 0.02, 2.642, pel_x1 - 0.02, pel_y1 - 0.02, 2.66),
           'cove_led_warm', 0, 'cove', owner='home_icu/east-curtain')
    for dtag, (dy0_ft, dy1_ft) in (('north', (1.40, 2.08)), ('south', (9.92, 10.60))):
        dx0, dy0, dx1, dy1 = box_m(44.44, dy0_ft, 44.76, dy1_ft)
        k.rect((dx0, dy0, 0.018, dx1, dy1, 2.65), 'curtain_taupe_drape', 0, 'curtain',
               f'home_icu/east-drape-{dtag}', 'home_icu/east-curtain')

    # Soft curtains framing the north window (x=30.2..37.8')
    _add_curtains_and_pelmet(k, 29.85, 0.28, 38.15, 0.58, 0, H, 'home_icu/north-curtain')

    # Companion reading zone calibrated to ~13.0 ft TV viewing distance!
    # Distance from (37.8, 8.7) to TV center (26.3, 3.28) = hypot(11.5, 5.42) = 12.71 ft!
    rc_foot = add_lounge_chair(k, local_m(37.80, 8.70), rot=-0.42, floor=0,
                               owner='home_icu/companion-recliner', z_offset=0.006)
    k.furnishing('icu-companion-chair', icu_room, rc_foot)
    st_foot = add_coffee_table(k, local_m(40.15, 9.75), radius=0.22, floor=0,
                               owner='home_icu/side-table', z_offset=0.006)
    k.furnishing('icu-side-table', icu_room, st_foot)

    # South solid wall styling (east of parked icu_verandah_slider at x=35.68'!):
    # Sleek credenza (x=38.2..42.4', y=11.15'), botanical triptych below high frosted clerestory, sconces & planter
    sc_foot = _add_entry_console(
        k, local_m(40.1, 11.15), rot=math.pi / 2.0, z_floor=0.004,
        length=1.24, depth=0.30, height=0.74, floor=0, owner='home_icu/south-console',
    )
    k.furnishing('icu-south-console', icu_room, sc_foot)
    xw_s = iv_x_wall + 0.064
    for ai, (ax_ft, accent_mat) in enumerate(((38.5, 't9-art-sage'), (40.1, 't9-art-ochre'), (41.7, 't9-art-terra'))):
        ay_m = (50.0 - ax_ft) * 0.3048
        k.rect((xw_s, ay_m - 0.21, 1.16, xw_s + 0.022, ay_m + 0.21, 1.82), 'bp2-teak', 0, 'art',
               f'home_icu/south-art-{ai}', 'home_icu/art')
        k.rect((xw_s + 0.006, ay_m - 0.175, 1.195, xw_s + 0.026, ay_m + 0.175, 1.785), 't9-art-canvas', 0, 'art',
               owner='home_icu/art')
        k.rect((xw_s + 0.012, ay_m - 0.105, 1.29, xw_s + 0.029, ay_m + 0.105, 1.69), accent_mat, 0, 'art',
               owner='home_icu/art')
    for sx_ft in (37.0, 43.2):
        _, sy_s = local_m(sx_ft, 12.0)
        add_wall_sconce(k, xw_s, sy_s, 1.56, 1.0, 0.0, floor=0, power=8.5, owner='home_icu/art')
    pl_x, pl_y = local_m(43.00, 9.95)
    pl_foot = add_sculpted_planter(k, pl_x, pl_y, 0.009, 0.16, 0.42, 'bp2-planter-ivory', style='monstera',
                                   floor=0, owner='home_icu/corner-planter')
    k.furnishing('icu-corner-planter', icu_room, pl_foot)

    metrics.update({
        'ne_boring_setback_ft': NE_BORING_SETBACK_FT,
        'icu_west_opaque_ratio': ICU_WEST_OPAQUE_RATIO,
        'icu_west_slider_ratio': ICU_WEST_SLIDER_RATIO,
        'icu_east_window_span_ft': list(ICU_EAST_WINDOW_SPAN_FT),
        'icu_tv_center_y_ft': round(bed_yc_ft, 3),
        'icu_tv_left_margin_m': round((tv_xm - tv_panel_hw) - iw_sx1, 4),
        'icu_tv_right_margin_m': round(north_wall_inner_x - (tv_xm + tv_panel_hw), 4),
        'icu_companion_tv_dist_ft': round(math.hypot(37.80 - 26.25, 8.70 - bed_yc_ft), 2),
        'icu_west_slider': iw_info,
        'icu_verandah_slider': iv_info,
        'double_height_atrium_sqft': 190.0,
        'skylight_sqft': 216.25,
    })

    # -----------------------------------------------------------------------
    # 3. Unified Wall-Free Drawing Room + Living Hall (469 sq ft, 593 w/ Dining)
    # -----------------------------------------------------------------------
    # Sleek overhead architectural soffit beams (z=2.74..2.97 m -> 9'0" clear headroom!)
    for bname, (bx0_ft, by0_ft, bx1_ft, by1_ft), along in (
        ('t10-open-beam-y12', (8.5, 11.65, 24.0, 12.35), 'y'),
        ('t10-open-beam-x20', (19.65, 0.0, 20.35, 11.65), 'x'),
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
    add_recessed_downlights(
        k,
        [local_m(11.0, 12.0), local_m(14.5, 12.0), local_m(18.0, 12.0), local_m(21.8, 12.0),
         local_m(20.0, 3.8), local_m(20.0, 8.2)],
        z_soffit_bot=2.735, floor=0, power=14.0, owner='living_hall/open-beams',
    )

    # Perimeter floor-inlay charcoal borders set cleanly proud of the 9 mm ivory-vitrified floor tile (z=0.0092..0.0114 m),
    # staying strictly inside each room's clear floor polygon with zero overlap against walls, rugs, plinths, or porch deck.
    dl_union = unary_union([
        box(*box_m(8.95, 0.70, 25.25, 11.25)),
        box(*box_m(8.95, 11.25, 23.25, 12.60)),
        box(*box_m(6.25, 12.60, 23.25, 25.30)),
    ])
    k.poly_mesh(dl_union.difference(dl_union.buffer(-0.070, join_style=2)),
                0.0092, 0.0114, 'border_inlay_charcoal', 0, 'finish', 't10-drawing-living-border', 'living_hall')
    dining_border_outer = box(*box_m(24.25, 24.75, 34.35, 32.35))
    k.poly_mesh(dining_border_outer.difference(dining_border_outer.buffer(-0.066, join_style=2)),
                0.0092, 0.0114, 'border_inlay_charcoal', 0, 'finish', 'g-dining-border', 'dining_hall')
    kitchen_border_outer = unary_union([
        box(*box_m(40.00, 24.75, 43.65, 34.35)),
        box(*box_m(37.90, 26.55, 43.65, 34.35)),
    ])
    k.poly_mesh(kitchen_border_outer.difference(kitchen_border_outer.buffer(-0.066, join_style=2)),
                0.0092, 0.0114, 'border_inlay_charcoal', 0, 'finish', 'g-kitchen-border', 'kitchen')

    # Drawing Room north & living_north_bay soft linen curtains
    _add_curtains_and_pelmet(k, 10.25, 0.28, 18.15, 0.60, 0, H, 'drawing_room/north-curtain')
    _add_curtains_and_pelmet(k, 20.95, 0.28, 25.05, 0.56, 0, H, 'living_hall/north-bay-curtain')

    # Unified continuous woven warm-sand area rug linking Drawing Sofa -> Dual-Sided Sofa -> 75" Living TV
    # (symmetric around x=13.25', leaving a crisp 61 mm ivory tile reveal inside the west charcoal floor inlay!)
    grx0, gry0, grx1, gry1 = box_m(9.38, 1.10, 17.12, 22.80)
    k.rect((grx0, gry0, 0.004, grx1, gry1, 0.015), 'bp2-rug', 0, 'rug', 'drawing_room/area-rug', 'drawing_room')

    # 3-seater taupe-ivory bouclé sofa along flush north wall (y=1.15..3.85', facing south)
    dsx0, dsy0, dsx1, dsy1 = box_m(10.05, 1.15, 16.45, 3.85)
    k.rect((dsx0 + 0.05, dsy0 + 0.05, 0.015, dsx1 - 0.05, dsy1 - 0.05, 0.11), 'bp2-teak', 0, 'furniture',
           'drawing_room/sofa-plinth', 'drawing_room')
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

    # Drawing Room marble & fluted-teak coffee table
    dct0, dcty0, dct1, dcty1 = box_m(11.20, 5.75, 15.30, 7.85)
    k.rect((dct0, dcty0, 0.36, dct1, dcty1, 0.415), 'dining_marble_top', 0, 'furniture', 'drawing_room/coffee-table-top', 'drawing_room')
    k.rect((dct0 + 0.10, dcty0 + 0.12, 0.04, dct1 - 0.10, dcty1 - 0.12, 0.36), 'bp2-teak', 0, 'furniture', 'drawing_room/coffee-table-base', 'drawing_room')
    k.rect((dct0 + 0.09, dcty0 + 0.11, 0.015, dct1 - 0.09, dcty1 - 0.11, 0.045), 'bp2-brass', 0, 'detail', 'drawing_room/coffee-table-brass', 'drawing_room')
    tcx, tcy = 0.5 * (dct0 + dct1), 0.5 * (dcty0 + dcty1)
    k.node(k.cyl, 'bp2-teak-dark', (tcx, tcy, 0.425), (0.16, 0.16, 0.014), floor=0, role='detail', owner='drawing_room')
    _lathe(k, (tcx - 0.04, tcy + 0.03, 0.432),
           [[0.0, 0.0], [0.034, 0.0], [0.054, 0.07], [0.044, 0.14], [0.025, 0.18], [0.001, 0.18]],
           'bp2-ceramic', floor=0, role='detail', owner='drawing_room')
    k.furnishing('coffee-table', {'id': 'drawing_room', 'floor': 0}, box(dct0, dcty0, dct1, dcty1))

    # Bespoke BACKLESS DUAL-SIDED Terracotta-Velvet Sofa centered at the Drawing–Living open threshold (y=10.35..13.95')!
    # Occupants face EITHER Drawing Room (north) OR 75" Living OLED TV (south) beneath the soaring void!
    bx0, by0, bx1, by1 = box_m(9.85, 10.35, 16.65, 13.95)
    bcx, bcy = 0.5 * (bx0 + bx1), 0.5 * (by0 + by1)
    b_depth, b_width = bx1 - bx0, by1 - by0
    for lx in (bx0 + 0.11, bx1 - 0.11):
        for ly in (by0 + 0.12, bcy, by1 - 0.12):
            k.node(k.cyl, 'bp2-brass', (lx, ly, 0.036), (0.026, 0.026, 0.042), floor=0, role='detail', owner='living_hall/dual-sofa')
            k.node(k.cyl, 'bp2-teak-dark', (lx, ly, 0.100), (0.028, 0.028, 0.092), floor=0, role='furniture', owner='living_hall/dual-sofa')
    _rbox(k, (bcx, bcy, 0.182), (b_depth, b_width, 0.082), 'bp2-teak', floor=0, role='furniture', r=0.016, owner='living_hall/dual-sofa')
    k.rect((bx0 + 0.02, by0 + 0.02, 0.220, bx1 - 0.02, by1 - 0.02, 0.232), 'bp2-brass', 0, 'detail',
           'living_hall/dual-sofa-trim', 'living_hall/dual-sofa')
    cush_dx = (b_depth - 0.042) / 2.0
    cush_dy = (b_width - 0.080) / 3.0
    for row_i in range(2):
        cx_c = bx0 + 0.014 + (row_i + 0.5) * cush_dx + row_i * 0.014
        for col_i in range(3):
            cy_c = by0 + 0.024 + (col_i + 0.5) * cush_dy + col_i * 0.016
            _rbox(k, (cx_c, cy_c, 0.338), (cush_dx - 0.008, cush_dy - 0.008, 0.215),
                  'sofa_terracotta_velvet', floor=0, role='furniture', r=0.052, owner='living_hall/dual-sofa')
            k.node(k.cyl, 'bp2-cushion-sand', (cx_c, cy_c, 0.446), (0.018, 0.018, 0.008),
                   floor=0, role='detail', owner='living_hall/dual-sofa')
    for end_tag, ey, sgn in (('east', by0 + 0.095, 1.0), ('west', by1 - 0.095, -1.0)):
        k.rect((bx0 + 0.09, ey - sgn * 0.075, 0.230, bx1 - 0.09, ey - sgn * 0.052, 0.485),
               'bp2-teak', 0, 'furniture', f'living_hall/dual-sofa-rail-{end_tag}', 'living_hall/dual-sofa')
        k.node(k.cyl, 'bp2-cushion-ivory', (bcx, ey + sgn * 0.018, 0.515), (0.078, 0.078, b_depth - 0.20),
               (0.0, math.pi / 2.0, 0.0), floor=0, role='furniture', owner='living_hall/dual-sofa')
    for py_off, pmat in ((-0.44, 'bp2-cushion-sand'), (0.44, 'bp2-cushion-sage')):
        k.node(k.cyl, pmat, (bcx, bcy + py_off, 0.512), (0.070, 0.070, 0.44),
               (math.pi / 2.0, 0.0, 0.0), floor=0, role='furniture', owner='living_hall/dual-sofa')
    k.rect((bx0 + 0.06, by0 + 0.06, 0.145, bx1 - 0.06, by1 - 0.06, 0.215), 'bp2-teak-dark', 0, 'furniture',
           'living_hall/dual-sofa-base', 'living_hall/dual-sofa')
    k.furnishing('dual-sofa', {'id': 'living_hall', 'floor': 0}, box(bx0, by0, bx1, by1))

    # Living Hall marble & fluted-teak coffee table beneath the double-height Living Atrium
    lct0, lcty0, lct1, lcty1 = box_m(11.10, 16.75, 15.40, 18.95)
    k.rect((lct0, lcty0, 0.36, lct1, lcty1, 0.415), 'dining_marble_top', 0, 'furniture', 'living/coffee-table-top', 'living_hall')
    k.rect((lct0 + 0.10, lcty0 + 0.12, 0.04, lct1 - 0.10, lcty1 - 0.12, 0.36), 'bp2-teak', 0, 'furniture', 'living/coffee-table-base', 'living_hall')
    k.rect((lct0 + 0.09, lcty0 + 0.11, 0.015, lct1 - 0.09, lcty1 - 0.11, 0.045), 'bp2-brass', 0, 'detail', 'living/coffee-table-brass', 'living_hall')
    ltcx, ltcy = 0.5 * (lct0 + lct1), 0.5 * (lcty0 + lcty1)
    _lathe(k, (ltcx, ltcy, 0.415),
           [[0.0, 0.0], [0.065, 0.0], [0.125, 0.045], [0.135, 0.062], [0.118, 0.065], [0.058, 0.018], [0.001, 0.014]],
           'bp2-ceramic', floor=0, role='detail', owner='living_hall')
    k.furnishing('coffee-table', {'id': 'living_hall', 'floor': 0}, box(lct0, lcty0, lct1, lcty1))

    # Symmetrical slatted-teak accent chairs (keeping wide arrival path clear of main_double_doors swing x=21.2..24.0'!)
    ac_w = add_lounge_chair(k, local_m(8.65, 18.00), rot=2.86, floor=0, owner='living_hall/accent-chair-w', z_offset=0.008)
    ac_e = add_lounge_chair(k, local_m(17.85, 18.00), rot=0.28, floor=0, owner='living_hall/accent-chair-e', z_offset=0.008)
    k.furnishing('living-chair-w', {'id': 'living_hall', 'floor': 0}, ac_w)
    k.furnishing('living-chair-e', {'id': 'living_hall', 'floor': 0}, ac_e)

    # Feature 75" OLED TV wall on south Living Hall wall (y=26.0', centered dead opposite dual-sided sofa at x=13.25'!)
    tv_poly = _add_tv_wall_assembly(k, 'south', 26.0, 10.25, 16.25, 0, H, 'living_hall', 'tv-75in', width_m=1.66, height_m=0.95)
    k.furnishing('tv-75in', {'id': 'living_hall', 'floor': 0}, tv_poly)

    # Framed botanical triptych along Drawing Room west wall (x=8.5', y=3.0..9.2') & west living sconces
    yw_dr = (50.0 - 8.5) * 0.3048 - 0.064
    for ai, (ay_ft, accent_mat) in enumerate(((3.4, 't9-art-sage'), (6.0, 't9-art-ochre'), (8.6, 't9-art-terra'))):
        ax_m = (40.0 - ay_ft) * 0.3048
        k.rect((ax_m - 0.28, yw_dr - 0.022, 1.32, ax_m + 0.28, yw_dr, 2.04), 'bp2-teak', 0, 'art', f'drawing_room/art-frame-{ai}', 'drawing_room/art')
        k.rect((ax_m - 0.24, yw_dr - 0.026, 1.36, ax_m + 0.24, yw_dr - 0.006, 2.00), 't9-art-canvas', 0, 'art', owner='drawing_room/art')
        k.rect((ax_m - 0.14, yw_dr - 0.029, 1.48, ax_m + 0.14, yw_dr - 0.012, 1.88), accent_mat, 0, 'art', owner='drawing_room/art')
    yw_lv = (50.0 - 5.5) * 0.3048 - 0.064
    for sy_ft in (15.5, 22.0):
        xm_s, _ = local_m(5.5, sy_ft)
        add_wall_sconce(k, xm_s, yw_lv, 1.72, 0.0, -1.0, floor=0, power=9.5, owner='living_hall/sconces')

    # False ceiling recessed cove ONLY over the solid-covered Drawing Room (leaves 190 sq ft Living–Dining void 100% open!)
    dc_x0, dc_y0, dc_x1, dc_y1 = box_m(9.0, 0.65, 19.3, 11.2)
    dc_out = box(dc_x0, dc_y0, dc_x1, dc_y1)
    dc_in = box(dc_x0 + 0.42, dc_y0 + 0.42, dc_x1 - 0.42, dc_y1 - 0.42)
    k.poly_mesh(dc_out.difference(dc_in), 2.86, 2.97, 'bp2-wall-ivory', 0, 'ceiling', 'drawing_room/ceiling-tray', 'drawing_room')
    k.poly_mesh(dc_in.buffer(0.022, join_style=2).difference(dc_in), 2.875, 2.895, 'cove_led_warm', 0, 'cove', owner='drawing_room')

    # -----------------------------------------------------------------------
    # 4. Central Colonnaded Verandah (x=24.0..33.5', y=12.0..24.0' = 114 sq ft)
    #    STRICTLY minimal furniture: 1 hanging jhoola + 2 slatted-teak lounge chairs!
    # -----------------------------------------------------------------------
    ver_room = {'id': 'verandah', 'floor': 0}
    vx0, vy0, vx1, vy1 = box_m(24.0, 12.0, 34.02, 24.0)
    # Notch wall-cavity threshold recesses at icu_verandah_slider (y=12') and main_double_doors (x=24')
    # so the 28 mm stone deck preserves its outer bounds while keeping threshold & door leaves unburied.
    ver_deck_poly = box(vx0, vy0, vx1, vy1).difference(unary_union([
        box(iv_x_wall - 0.080, iv_sy0 - 0.004, vx1 + 0.01, iv_sy1 + 0.004),
        box(md_s0 - 0.01, md_y_wall - 0.068, md_s1 + 0.01, vy1 + 0.01),
    ]))
    k.poly_mesh(ver_deck_poly, 0.002, 0.028, 'bp2-veranda-stone', 0, 'floor', 'verandah/stone-deck', 'verandah')

    # Continuous Bungalow Part 2 slatted warm-teak soffit across Central Verandah + covered Car Porch (x=24.1..46.85')
    svx0, svy0, svx1, svy1 = box_m(24.10, 12.12, 33.65, 23.88)
    add_slatted_soffit(k, svx0, svy0, svx1, svy1, z_slat_bot=2.928, slat_run_axis='y', floor=0, owner='verandah/soffit')
    cpx0, cpy0, cpx1, cpy1 = box_m(33.65, 12.12, 46.85, 23.88)
    add_slatted_soffit(k, cpx0, cpy0, cpx1, cpy1, z_slat_bot=2.928, slat_run_axis='y', floor=0, owner='car_porch/soffit')

    add_recessed_downlights(
        k,
        [local_m(x_l, y_l) for x_l in (26.6, 30.8) for y_l in (14.4, 18.0, 21.6)],
        z_soffit_bot=2.928, floor=0, power=16.0, owner='verandah/lights',
    )
    add_recessed_downlights(
        k,
        [local_m(x_l, y_l) for x_l in (36.8, 41.2, 45.0) for y_l in (14.4, 20.2)],
        z_soffit_bot=2.928, floor=0, power=14.0, owner='car_porch/lights',
    )

    # 3 crisp Bungalow Part 2 ivory square veranda columns along x=33.63' (100% seated on verandah stone deck x<=34.02',
    # clear of y=12/24' walls AND clear of icu_verandah_slider at x=33.22'!)
    for ci_v, (cx_ft, cy_ft) in enumerate(((33.63, 12.60), (33.63, 17.70), (33.63, 23.40))):
        cx_m, cy_m = local_m(cx_ft, cy_ft)
        _add_bp2_column(k, cx_m, cy_m, 0.026, 2.928, floor=0, owner=f'verandah/bp2-col-{ci_v}',
                        width=0.19, sconce_dir=(0.0, -1.0), sconce_z=1.64)

    # Flanking matte-charcoal up/down sconces beside main_double_doors & verandah corners
    for sy_ft in (13.65, 21.15):
        xm_s, ym_s = local_m(24.0, sy_ft)
        add_wall_sconce(k, xm_s, ym_s - 0.064, 1.76, 0.0, -1.0, floor=0, power=10.0, owner='verandah/lights')
    xm_n, ym_n = local_m(25.10, 12.0)
    add_wall_sconce(k, xm_n - 0.064, ym_n, 1.76, -1.0, 0.0, floor=0, power=9.5, owner='verandah/lights')

    # Recessed manicured velvet lawn / planter border strip along south colonnade bay (x=32.15..33.28', y=18.25..23.00')
    lx0, ly0, lx1, ly1 = box_m(32.18, 18.30, 33.24, 22.95)
    l_out = box(lx0, ly0, lx1, ly1)
    l_in = l_out.buffer(-0.085, join_style=2)
    k.poly_mesh(l_out.difference(l_in), 0.002, 0.076, 'bp2-jodhpur-trim', 0, 'finish', 't10-verandah-lawn-coping', 'verandah')
    k.poly_mesh(l_in, 0.002, 0.046, 'verandah_lawn_velvet', 0, 'finish', 't10-verandah-lawn-turf', 'verandah')
    k.rect((lx0 + 0.10, ly1 - 0.105, 0.050, lx1 - 0.10, ly1 - 0.085, 0.066), 'cove_led_warm', 0, 'cove', owner='verandah')

    # Strictly 3 minimal pieces on Central Verandah (1 hanging jhoola + 2 slatted-teak lounge chairs),
    # leaving the ENTIRE y=12.4..17.6' entry walkway & icu_verandah_slider approach wide open!
    # Small woven sand rug tucked under south lounge pair (shifted slightly north so chair backs clear French bay sill!)
    vrg0, vrgy0, vrg1, vrgy1 = box_m(24.30, 20.60, 29.25, 23.30)
    k.rect((vrg0, vrgy0, 0.028, vrg1, vrgy1, 0.035), 'bp2-rug', 0, 'rug', 'verandah/lounge-rug', 'verandah')
    jh_foot = add_jhoola(k, local_m(30.88, 19.75), rot=0.0, ceiling_z=2.928,
                         length=1.14, depth=0.52, floor=0, owner='verandah/jhoola')
    c1_foot = add_lounge_chair(k, local_m(25.45, 21.95), rot=-1.45, floor=0, owner='verandah/lounge-chair-1', z_offset=0.035)
    c2_foot = add_lounge_chair(k, local_m(28.05, 21.95), rot=-1.68, floor=0, owner='verandah/lounge-chair-2', z_offset=0.035)
    k.furnishing('jhoola', ver_room, jh_foot)
    k.furnishing('lounge-chair-1', ver_room, c1_foot)
    k.furnishing('lounge-chair-2', ver_room, c2_foot)

    # -----------------------------------------------------------------------
    # 5. Caregiver Suite (8.5' x 12' = 102 sq ft) & West Plumbing Stack (x=0..5.5')
    # -----------------------------------------------------------------------
    _add_bed_assembly(k, 0.45, 1.85, 3.65, 8.15, 'north', 0, H, 'caregiver', single=True)
    cgw0, cgwy0, cgw1, cgwy1 = box_m(6.45, 0.45, 8.18, 5.20)
    k.rect((cgw0, cgwy0, 0.0, cgw1, cgwy1, 2.38), 'cladding_fluted_teak', 0, 'furniture', 'caregiver/wardrobe', 'caregiver')
    k.furnishing('wardrobe', {'id': 'caregiver', 'floor': 0}, box(cgw0, cgwy0, cgw1, cgwy1))
    _add_bath_fittings(k, (0.4, 13.8, 1.85, 15.4), (3.1, 16.2, 5.05, 17.55), (0.4, 15.7, 2.55, 17.65), 0, H, 'caregiver_bath')
    _add_bath_fittings(k, (0.4, 20.3, 2.0, 22.0), (0.4, 22.3, 2.4, 23.7), (0.4, 18.3, 3.2, 20.1), 0, H, 'master_bath')

    # -----------------------------------------------------------------------
    # 6. Preserved Exact South Core (Dining, Kitchen, Master Bed, Store, Wash)
    # -----------------------------------------------------------------------
    # Dining Hall (exact 124 sq ft L-poly, under 190 sq ft merged atrium & tall verandah_dining_french_bay!)
    # Sculpted 6+2 marble dining table with low open chairs on BOTH north & south so the tall French window stays unobstructed!
    dtx0, dty0, dtx1, dty1 = box_m(26.10, 26.85, 31.60, 29.35)
    k.rect((dtx0, dty0, 0.72, dtx1, dty1, 0.76), 'dining_marble_top', 0, 'furniture', 'dining/table-top', 'dining_hall')
    k.rect((dtx0 + 0.16, dty0 + 0.34, 0.0, dtx1 - 0.16, dty0 + 0.48, 0.72), 'bp2-charcoal', 0, 'furniture', 'dining/table-leg-E', 'dining_hall')
    k.rect((dtx0 + 0.16, dty1 - 0.48, 0.0, dtx1 - 0.16, dty1 - 0.34, 0.72), 'bp2-charcoal', 0, 'furniture', 'dining/table-leg-W', 'dining_hall')
    def _chair_legs(x0_: float, y0_: float, x1_: float, y1_: float, tag_: str) -> None:
        for li_x, lx in enumerate((x0_ + 0.032, x1_ - 0.068)):
            for li_y, ly in enumerate((y0_ + 0.032, y1_ - 0.068)):
                k.rect((lx, ly, 0.0, lx + 0.036, ly + 0.036, 0.42), 'bp2-charcoal', 0, 'furniture',
                       f'dining/{tag_}-leg-{li_x}{li_y}', 'dining_hall')

    for idx, cx_ft in enumerate((27.05, 28.85, 30.65)):
        # South chairs (with 4 grounded matte-charcoal legs!)
        cx0, cy0, cx1, cy1 = box_m(cx_ft - 0.68, 29.52, cx_ft + 0.68, 30.72)
        k.rect((cx0, cy0, 0.42, cx1, cy1, 0.48), 'sofa_taupe_boucle', 0, 'furniture', f'dining/chair-s-{idx}', 'dining_hall')
        k.rect((cx0, cy0, 0.48, cx0 + 0.08, cy1, 0.84), 'sofa_taupe_boucle', 0, 'furniture', f'dining/chair-s-back-{idx}', 'dining_hall')
        _chair_legs(cx0, cy0, cx1, cy1, f'chair-s-{idx}')
        # North chairs (open under the tall French window bay!)
        nx0, ny0, nx1, ny1 = box_m(cx_ft - 0.68, 25.48, cx_ft + 0.68, 26.68)
        k.rect((nx0, ny0, 0.42, nx1, ny1, 0.48), 'sofa_taupe_boucle', 0, 'furniture', f'dining/chair-n-{idx}', 'dining_hall')
        k.rect((nx1 - 0.08, ny0, 0.48, nx1, ny1, 0.84), 'sofa_taupe_boucle', 0, 'furniture', f'dining/chair-n-back-{idx}', 'dining_hall')
        _chair_legs(nx0, ny0, nx1, ny1, f'chair-n-{idx}')
    for side, (cx0_ft, cx1_ft) in (('west', (24.55, 25.85)), ('east', (31.85, 33.15))):
        cx0, cy0, cx1, cy1 = box_m(cx0_ft, 27.35, cx1_ft, 28.85)
        k.rect((cx0, cy0, 0.42, cx1, cy1, 0.48), 'sofa_taupe_boucle', 0, 'furniture', f'dining/chair-{side}', 'dining_hall')
        by_a = cy1 - 0.08 if side == 'west' else cy0
        by_b = cy1 if side == 'west' else cy0 + 0.08
        k.rect((cx0, by_a, 0.48, cx1, by_b, 0.84), 'sofa_taupe_boucle', 0, 'furniture', f'dining/chair-{side}-back', 'dining_hall')
        _chair_legs(cx0, cy0, cx1, cy1, f'chair-{side}')
    k.furnishing('dining-set', {'id': 'dining_hall', 'floor': 0}, box(*box_m(24.55, 25.48, 33.15, 30.72)))

    # Open-plan Kitchen (12' x 11' = 132 sq ft, x=35..47', y=24..35'; work_bay dropped for full 12' central east arrival!)
    kitchen_room = next(s for s in b['spaces'] if s['id'] == 'kitchen')
    kx0 = (40.0 - 35.0) * 0.3048 + 0.062
    kx1 = (40.0 - 24.0) * 0.3048 - 0.062
    sx0, _, sx1, _ = box_m(44.5, 25.05, 46.6, 27.15)
    pier_x0, _, pier_x1, _ = box_m(46.0, 28.05, 46.8, 31.25)
    hx0, _, hx1, _ = box_m(44.5, 28.85, 46.6, 30.85)
    cf_x0, cf_y0, cf_x1, cf_y1 = box_m(37.75, 24.28, 39.65, 26.05)  # Compact fridge tucked cleanly along solid y=24' north wall
    px0, py0, px1, py1 = box_m(35.30, 24.35, 37.35, 29.15)          # Parallel N-S waterfall quartz island counter
    y_east_wall_inner = (50.0 - 47.0) * 0.3048 + 0.060
    ctx = {'room': kitchen_room, 'floor': 0, 'clear': Polygon(np.array(kitchen_room['clear']) / 1000.0), 'placed': []}
    finishes = {
        'fronts': 'kitchen_sage_teal_gloss',
        'loft': 'kitchen_sage_teal_loft',
        'gola': 'gola_matte_black',
        'counter': 'quartz_nano_white',
        'backsplash': 'backsplash_fluted_ivory',
        'casework': 'cladding_fluted_teak',
        'led': 'cove_led_warm',
        'smoked_glass': 'glass_smoked_fluted',
    }
    straight_run_kitchen(k, ctx, H, finishes, spec={
        'x_south': kx0, 'x_north': kx1, 'y_wall': y_east_wall_inner, 'depth': 0.840,
        'sink_x0': sx0, 'sink_x1': sx1, 'pier_x0': pier_x0, 'pier_x1': pier_x1,
        'hob_x0': hx0, 'hob_x1': hx1,
        'fridge_x0': cf_x0, 'fridge_x1': cf_x1, 'fridge_y0': cf_y0, 'fridge_y1': cf_y1,
        'prep_x0': px0, 'prep_x1': px1, 'prep_y0': py0, 'prep_y1': py1,
    })

    # Ground Master Bedroom (15' x 14', x=2..17', y=26..40') — wardrobe kept clear of open master_bedroom_door & master_bath_door
    _add_bed_assembly(k, 6.75, 33.10, 12.75, 39.55, 'south', 0, H, 'master_bedroom')
    mwx0, mwy0, mwx1, mwy1 = box_m(5.3, 26.3, 13.5, 28.2)
    k.rect((mwx0, mwy0, 0.0, mwx1, mwy1, 2.40), 'cladding_fluted_teak', 0, 'furniture', 'master_bedroom/wardrobe', 'master_bedroom')
    k.furnishing('wardrobe', {'id': 'master_bedroom', 'floor': 0}, box(mwx0, mwy0, mwx1, mwy1))

    # Store (7' x 5') & Wash/Utility (7' x 5') — grounded steel shelving uprights + shelves flush to west wall
    stx0, sty0, stx1, sty1 = box_m(33.22, 35.3, 35.0, 39.7)
    for ux_i, ux in enumerate((stx0, stx1 - 0.036)):
        for uy_i, uy in enumerate((sty0, sty1 - 0.036)):
            k.rect((ux, uy, 0.0, ux + 0.036, uy + 0.036, 2.02), 'bp2-charcoal', 0, 'furniture',
                   f'store/rack-post-{ux_i}{uy_i}', 'store')
    for sz in (0.45, 0.95, 1.45, 1.95):
        k.rect((stx0, sty0, sz, stx1, sty1, sz + 0.04), 'cladding_fluted_teak', 0, 'furniture', f'store/shelf-{sz}', 'store')
    k.furnishing('store-shelves', {'id': 'store', 'floor': 0}, box(stx0, sty0, stx1, sty1))

    wmx0, wmy0, wmx1, wmy1 = box_m(41.30, 37.92, 43.35, 39.74)
    k.rect((wmx0, wmy0, 0.022, wmx1, wmy1, 0.85), 'quartz_nano_white', 0, 'furniture', 'wash_area/washer', 'wash_area')
    k.cylinder((wmx1 + 0.01, 0.5 * (wmy0 + wmy1), 0.45), 0.21, 0.02, 'blackglass', 0, 'detail', rot=(0, math.pi / 2, 0))
    usx0, usy0, usx1, usy1 = box_m(43.45, 37.92, 45.55, 39.74)
    k.rect((usx0, usy0, 0.022, usx1, usy1, 0.85), 'kitchen_sage_teal_gloss', 0, 'furniture', 'wash_area/utility-sink', 'wash_area')
    wcx0, wcy0, wcx1, wcy1 = box_m(41.25, 37.86, 45.60, 39.76)
    k.rect((wcx0, wcy0, 0.85, wcx1, wcy1, 0.885), 'quartz_nano_white', 0, 'furniture', 'wash_area/laundry-countertop', 'wash_area')
    utap_x, utap_y = wcx0 + 0.08, 0.5 * (usy0 + usy1)
    k.beam((utap_x, utap_y, 0.885), (utap_x, utap_y, 1.02), 0.015, 'gola_matte_black', 0, 'detail')
    k.beam((utap_x, utap_y, 1.02), (utap_x + 0.16, utap_y, 1.02), 0.015, 'gola_matte_black', 0, 'detail')
    k.furnishing('washer', {'id': 'wash_area', 'floor': 0}, box(wmx0, wmy0, wmx1, wmy1))
    k.furnishing('utility-sink', {'id': 'wash_area', 'floor': 0}, box(usx0, usy0, usx1, usy1))

    # NE Water Boring Court (mandatory 5'0" open-to-sky strip)
    _add_ne_boring_court(k)
    return metrics


def _furnish_first_floor_t10(k: SceneKit, b: dict, H: float) -> None:
    """Furnish First Floor (Permutation B): NW Master Suite, Walk-in Dressing, stacked En-Suite,
    SW Medium Bedroom, NE Study & Guest Suite, SE Shared Bath, North Gallery Nook,
    and Central East Elevated Covered Verandah + Open-to-Sky Louvered Pergola Terrace."""
    z1 = H

    # 1. NW Master Suite (20' x 12' = 240 sq ft, flush to y=0.0'!) — head SOUTH per moderate Vastu facing north colony garden!
    _add_bed_assembly(k, 8.60, 5.15, 14.80, 11.55, 'south', 1, H, 'u_master_bedroom')
    for side_t, (sx0_f, sx1_f) in (('w', (6.75, 8.30)), ('e', (15.10, 16.65))):
        tx0, ty0, tx1, ty1 = box_m(sx0_f, 9.85, sx1_f, 11.55)
        k.rect((tx0 + 0.035, ty0 + 0.035, z1, tx1 - 0.035, ty1 - 0.035, z1 + 0.04), 'bp2-teak-dark', 1, 'furniture',
               f'u_master_bedroom/nightstand-{side_t}-plinth', 'u_master_bedroom')
        k.rect((tx0, ty0, z1 + 0.04, tx1, ty1, z1 + 0.54), 'bp2-teak', 1, 'furniture',
               f'u_master_bedroom/nightstand-{side_t}', 'u_master_bedroom')
        k.rect((tx0, ty0, z1 + 0.54, tx1, ty1, z1 + 0.568), 'dining_marble_top', 1, 'furniture', owner='u_master_bedroom')
        k.furnishing(f'nightstand-{side_t}', {'id': 'u_master_bedroom', 'floor': 1}, box(tx0, ty0, tx1, ty1))
    mbx0, mby0, mbx1, mby1 = box_m(9.40, 3.65, 14.00, 4.85)
    k.rect((mbx0 + 0.04, mby0 + 0.06, z1, mbx1 - 0.04, mby1 - 0.06, z1 + 0.04), 'bp2-teak-dark', 1, 'furniture',
           'u_master_bedroom/foot-bench-plinth', 'u_master_bedroom')
    k.rect((mbx0, mby0, z1 + 0.04, mbx1, mby1, z1 + 0.44), 'sofa_taupe_boucle', 1, 'furniture',
           'u_master_bedroom/foot-bench', 'u_master_bedroom')
    k.furnishing('master-bench', {'id': 'u_master_bedroom', 'floor': 1}, box(mbx0, mby0, mbx1, mby1))
    m_rc = add_lounge_chair(k, local_m(2.85, 5.80), rot=2.55, floor=1, owner='u_master_bedroom/reading-chair', z_offset=z1 + 0.006)
    k.furnishing('reading-chair', {'id': 'u_master_bedroom', 'floor': 1}, m_rc)
    _add_curtains_and_pelmet(k, 9.85, 0.28, 18.15, 0.58, 1, H, 'u_master_bedroom/north-curtain')

    # 2. Walk-in Dressing (8' x 6' = 48 sq ft) & Stacked En-Suite Bath (5.5' x 8' = 44 sq ft)
    dwx0, dwy0, dwx1, dwy1 = box_m(0.30, 12.35, 2.00, 17.55)
    k.rect((dwx0, dwy0, z1, dwx1, dwy1, z1 + 2.40), 'cladding_fluted_teak', 1, 'furniture', 'u_dressing/wardrobe-west', 'u_dressing')
    dwx2, dwy2, dwx3, dwy3 = box_m(6.15, 12.40, 7.72, 17.55)
    k.rect((dwx2, dwy2, z1, dwx3, dwy3, z1 + 2.40), 'kitchen_sage_teal_gloss', 1, 'furniture', 'u_dressing/wardrobe-east', 'u_dressing')
    k.furnishing('dressing-wardrobe-w', {'id': 'u_dressing', 'floor': 1}, box(dwx0, dwy0, dwx1, dwy1))
    k.furnishing('dressing-wardrobe-e', {'id': 'u_dressing', 'floor': 1}, box(dwx2, dwy2, dwx3, dwy3))

    _add_bath_fittings(k, (0.35, 20.2, 1.85, 22.0), (3.1, 23.8, 5.05, 25.4), (0.35, 23.2, 2.65, 25.65), 1, H, 'u_en_suite')
    _add_bath_fittings(k, (37.0, 27.0, 38.65, 28.9), (36.8, 30.3, 38.65, 31.8), (34.35, 30.2, 36.5, 32.65), 1, H, 'u_shared_bath')

    # 3. NE Study & Guest Suite (19' x 12' = 228 sq ft, directly over Home ICU!)
    #    - NW Convertible Guest Daybed (x=26.4..29.6', y=0.6..6.8', clear of ff_study_door y=7.8..11.0')
    #    - Sunlit North Executive Desk (x=31.5..36.8', y=0.6..2.6')
    #    - Auspicious NE Backlit Meditation Platform (x=39.4..44.3', y=0.6..5.4')
    _add_bed_assembly(k, 26.45, 0.70, 29.65, 6.70, 'north', 1, H, 'u_study_meditation', single=True)
    sdx0, sdy0, sdx1, sdy1 = box_m(31.55, 0.70, 36.85, 2.65)
    k.rect((sdx0, sdy0, z1 + 0.72, sdx1, sdy1, z1 + 0.76), 'bp2-teak', 1, 'furniture', 'u_study_meditation/desk-top', 'u_study_meditation')
    k.rect((sdx0 + 0.08, sdy0 + 0.08, z1, sdx1 - 0.08, sdy0 + 0.15, z1 + 0.72), 'bp2-charcoal', 1, 'furniture', owner='u_study_meditation')
    k.rect((sdx0 + 0.08, sdy1 - 0.15, z1, sdx1 - 0.08, sdy1 - 0.08, z1 + 0.72), 'bp2-charcoal', 1, 'furniture', owner='u_study_meditation')
    scx0, scy0, scx1, scy1 = box_m(33.4, 2.95, 35.0, 4.45)
    k.rect((scx0, scy0, z1 + 0.44, scx1, scy1, z1 + 0.50), 'sofa_taupe_boucle', 1, 'furniture', 'u_study_meditation/desk-chair', 'u_study_meditation')
    k.rect((scx0, scy0, z1 + 0.50, scx0 + 0.08, scy1, z1 + 0.88), 'sofa_taupe_boucle', 1, 'furniture', owner='u_study_meditation')
    for lx in (scx0 + 0.04, scx1 - 0.08):
        for ly in (scy0 + 0.04, scy1 - 0.08):
            k.rect((lx, ly, z1, lx + 0.04, ly + 0.04, z1 + 0.44), 'bp2-charcoal', 1, 'furniture', owner='u_study_meditation')
    k.furnishing('study-desk', {'id': 'u_study_meditation', 'floor': 1}, box(sdx0, sdy0, sdx1, sdy1))
    k.furnishing('study-chair', {'id': 'u_study_meditation', 'floor': 1}, box(scx0, scy0, scx1, scy1))

    mpx0, mpy0, mpx1, mpy1 = box_m(39.45, 0.75, 44.30, 5.35)
    k.rect((mpx0, mpy0, z1 + 0.02, mpx1, mpy1, z1 + 0.22), 'cladding_fluted_teak', 1, 'furniture',
           'u_study_meditation/meditation-platform', 'u_study_meditation')
    k.rect((mpx0 + 0.04, mpy0 + 0.04, z1, mpx1 - 0.04, mpy1 - 0.04, z1 + 0.025), 'cove_led_warm', 1, 'cove', owner='u_study_meditation')
    k.cylinder((0.5 * (mpx0 + mpx1), 0.5 * (mpy0 + mpy1), z1 + 0.22), 0.38, 0.09, 'bp2-cushion-ivory', 1, 'furniture')
    k.furnishing('meditation-platform', {'id': 'u_study_meditation', 'floor': 1}, box(mpx0, mpy0, mpx1, mpy1))

    # 4. SW Medium Bedroom (15' x 11', x=2..17', y=29..40')
    _add_bed_assembly(k, 2.45, 31.30, 8.95, 36.80, 'west', 1, H, 'u_medium_bedroom')
    uwx0, uwy0, uwx1, uwy1 = box_m(10.2, 37.8, 16.65, 39.65)
    k.rect((uwx0, uwy0, z1, uwx1, uwy1, z1 + 2.40), 'cladding_fluted_teak', 1, 'furniture', 'u_medium_bedroom/wardrobe', 'u_medium_bedroom')
    k.furnishing('medium-wardrobe', {'id': 'u_medium_bedroom', 'floor': 1}, box(uwx0, uwy0, uwx1, uwy1))

    # 5. Subtle gallery reading bench in the bright North Gallery Bay (x=20..26', y=0..12')
    #    (Leaves full 100% clear loop along y=12..15.5' and door approaches y=7.8..11.0'!)
    n_rc = add_lounge_chair(k, local_m(23.0, 2.55), rot=math.pi / 2.0, floor=1, owner='u_family_gallery/north-chair', z_offset=z1 + 0.006)
    k.furnishing('north-chair', {'id': 'u_family_gallery', 'floor': 1}, n_rc)

    # 6. Central East Elevated Covered Verandah & Open-to-Sky Louvered Pergola Terrace (u_large_terrace)
    #    - West bay (x=26.5..36.8', y=12.0..20.5'): covered under F2 slab with warm slatted-teak soffit,
    #      downlights, ivory columns at x=36.75', and 1 elevated hanging teak-and-brass jhoola!
    #    - East bay (x=37.4..46.2', y=12.8..23.2'): 100% OPEN-TO-SKY (F2 slab steps back to x=37.0'!),
    #      crowned by a Bungalow Part 2 louvered teak pavilion pergola & ONLY 2 minimal slatted-teak chairs!
    u_room = {'id': 'u_large_terrace', 'floor': 1}
    f1_soff_z = 2 * H - 0.222
    sv1_x0, sv1_y0, sv1_x1, sv1_y1 = box_m(26.62, 12.12, 36.85, 20.38)
    add_slatted_soffit(k, sv1_x0, sv1_y0, sv1_x1, sv1_y1, z_slat_bot=f1_soff_z, slat_run_axis='y', floor=1, owner='u_large_terrace/soffit')
    sv1s_x0, sv1s_y0, sv1s_x1, sv1s_y1 = box_m(34.12, 20.38, 36.85, 23.88)
    add_slatted_soffit(k, sv1s_x0, sv1s_y0, sv1s_x1, sv1s_y1, z_slat_bot=f1_soff_z, slat_run_axis='y', floor=1, owner='u_large_terrace/soffit')
    add_recessed_downlights(
        k,
        [local_m(29.2, 14.5), local_m(33.8, 14.5), local_m(29.2, 18.2), local_m(33.8, 18.2), local_m(35.5, 22.1)],
        z_soffit_bot=f1_soff_z, floor=1, power=14.0, owner='u_large_terrace/lights',
    )
    # Columns shifted to x=36.42' & cy=12.62/23.38' so shaft, shoe & east sconce completely clear y=12/24' walls AND ff_study_terrace_slider!
    for ci_1, (cx_ft, cy_ft) in enumerate(((36.42, 12.62), (36.42, 18.20), (36.42, 23.38))):
        cx_m, cy_m = local_m(cx_ft, cy_ft)
        _add_bp2_column(k, cx_m, cy_m, z1 + 0.028, f1_soff_z, floor=1,
                        owner=f'u_large_terrace/bp2-col-{ci_1}', width=0.22, sconce_dir=(0.0, -1.0), sconce_z=z1 + 1.62)

    # Positioned slightly south (y=17.55') facing east toward the pergola, keeping a wide >3'0" clear north walkway (y=12.5..15.55')!
    u_jh = _add_elevated_jhoola(k, local_m(32.15, 17.55), rot=0.0, z_floor=z1 + 0.028,
                                ceiling_z=f1_soff_z, length=1.22, depth=0.54, floor=1, owner='u_large_terrace/east-jhoola')
    k.furnishing('f1-verandah-jhoola', u_room, u_jh)

    # Flush warm timber deck pad & OPEN-TO-SKY Bungalow Part 2 louvered teak pavilion pergola (x=37.45..46.15', y=13.10..23.10')
    # Leaves generous clearance past ff_study_terrace_slider (y=12.0', x=37.4..43.4') with `skip_mid_sides=('n',)`!
    ep_x0, ep_y0, ep_x1, ep_y1 = box_m(37.60, 13.15, 46.10, 23.05)
    k.rect((ep_x0 - 0.05, ep_y0 - 0.05, z1 + 0.028, ep_x1 + 0.05, ep_y1 + 0.05, z1 + 0.046),
           'terrace_wood_deck', 1, 'floor', 'u-east-pergola-deck', 'u_large_terrace')
    _add_bp2_louvered_pergola(
        k, ep_x0, ep_y0, ep_x1, ep_y1,
        z_base=z1 + 0.046, col_h=2.52, floor=1,
        owner='u_large_terrace/bp2-pergola', louver_axis='y', overhang=0.14, n_lanterns=2,
        skip_mid_sides=('n',),
    )
    erg0, ergy0, erg1, ergy1 = box_m(39.4, 15.0, 44.3, 21.3)
    k.rect((erg0, ergy0, z1 + 0.046, erg1, ergy1, z1 + 0.054), 'bp2-rug', 1, 'rug', owner='u_large_terrace')
    ec1 = add_lounge_chair(k, local_m(41.85, 16.05), rot=math.pi / 2.0, floor=1, owner='u_large_terrace/east-chair-n', z_offset=z1 + 0.054)
    ec2 = add_lounge_chair(k, local_m(41.85, 20.30), rot=-math.pi / 2.0, floor=1, owner='u_large_terrace/east-chair-s', z_offset=z1 + 0.054)
    k.furnishing('f1-east-chair-n', u_room, ec1)
    k.furnishing('f1-east-chair-s', u_room, ec2)

    # Subtle parapet-edge bougainvillea troughs (inset clear of parapet/coping/glass guard; wide open walking space!)
    for bi, (bx_ft, by_ft, rot_b) in enumerate(((45.60, 28.5, 0.0), (45.60, 35.5, 0.0))):
        xm, ym = local_m(bx_ft, by_ft)
        _add_bougainvillea_planter(k, xm, ym, z1 + 0.028, 1.05, 0.30, 0.38, rot=rot_b, floor=1,
                                   owner=f'u_large_terrace/boug-{bi}', seed=101 + bi)


def _furnish_second_floor_t10(k: SceneKit, b: dict, H: float) -> None:
    """Furnish Second Floor: Office & TV Lounge Hall (22.5' x 12.0' = 270 sq ft) and
    uncluttered 945 sq ft wrap-around open terrace with Hero NE louvered pergola & bougainvillea."""
    z2 = 2 * H

    # 1. West TV Lounge inside s_office_tv_hall (x=3.5..14.5', y=3.5..15.5'):
    #    75" OLED TV mounted on solid west wall x=3.5', terracotta lounge sofa facing west!
    srx0, sry0, srx1, sry1 = box_m(5.8, 4.5, 14.3, 12.1)
    k.rect((srx0, sry0, z2 + 0.004, srx1, sry1, z2 + 0.014), 'bp2-rug', 2, 'rug',
           's_office_tv_hall/lounge-rug', 's_office_tv_hall')
    ssx0, ssy0, ssx1, ssy1 = box_m(11.4, 5.1, 14.0, 11.5)
    k.rect((ssx0 + 0.06, ssy0 + 0.05, z2 + 0.014, ssx1 - 0.06, ssy1 - 0.05, z2 + 0.04), 'bp2-teak-dark', 2, 'furniture',
           's_office_tv_hall/sofa-plinth', 's_office_tv_hall')
    k.rect((ssx0, ssy0, z2 + 0.04, ssx1, ssy1, z2 + 0.43), 'sofa_terracotta_velvet', 2, 'furniture',
           's_office_tv_hall/sofa-seat', 's_office_tv_hall')
    k.rect((ssx0, ssy0, z2 + 0.43, ssx1, ssy0 + 0.22, z2 + 0.84), 'sofa_terracotta_velvet', 2, 'furniture',
           's_office_tv_hall/sofa-back', 's_office_tv_hall')
    k.rect((ssx0, ssy0, z2 + 0.43, ssx0 + 0.20, ssy1, z2 + 0.66), 'sofa_terracotta_velvet', 2, 'furniture', owner='s_office_tv_hall')
    k.rect((ssx1 - 0.20, ssy0, z2 + 0.43, ssx1, ssy1, z2 + 0.66), 'sofa_terracotta_velvet', 2, 'furniture', owner='s_office_tv_hall')
    sctx0, scty0, sctx1, scty1 = box_m(7.6, 6.5, 9.7, 10.2)
    k.rect((sctx0, scty0, z2 + 0.36, sctx1, scty1, z2 + 0.415), 'dining_marble_top', 2, 'furniture',
           's_office_tv_hall/coffee-table', 's_office_tv_hall')
    k.rect((sctx0 + 0.10, scty0 + 0.12, z2 + 0.014, sctx1 - 0.10, scty1 - 0.12, z2 + 0.36), 'bp2-teak', 2, 'furniture', owner='s_office_tv_hall')
    stv_poly = _add_tv_wall_assembly(k, 'west', 3.5, 5.4, 11.4, 2, H, 's_office_tv_hall', 'tv-75in', width_m=1.66, height_m=0.95)
    k.furnishing('office-sofa', {'id': 's_office_tv_hall', 'floor': 2}, box(ssx0, ssy0, ssx1, ssy1))
    k.furnishing('office-coffee-table', {'id': 's_office_tv_hall', 'floor': 2}, box(sctx0, scty0, sctx1, scty1))
    k.furnishing('office-tv-75in', {'id': 's_office_tv_hall', 'floor': 2}, stv_poly)

    # 2. East Executive Office Zone along north window wall (x=15.6..25.0', y=3.95..5.95', clear of slider y=7.4..13.8'!)
    for idx, (dx0_ft, dx1_ft) in enumerate(((15.6, 19.9), (20.6, 24.9))):
        bx0, by0, bx1, by1 = box_m(dx0_ft, 3.98, dx1_ft, 5.92)
        k.rect((bx0, by0, z2 + 0.72, bx1, by1, z2 + 0.76), 'bp2-teak', 2, 'furniture',
               f's_office_tv_hall/desk-{idx+1}', 's_office_tv_hall')
        k.rect((bx0 + 0.06, by0 + 0.06, z2, bx1 - 0.06, by0 + 0.14, z2 + 0.72), 'bp2-charcoal', 2, 'furniture', owner='s_office_tv_hall')
        k.rect((bx0 + 0.06, by1 - 0.14, z2, bx1 - 0.06, by1 - 0.06, z2 + 0.72), 'bp2-charcoal', 2, 'furniture', owner='s_office_tv_hall')
        k.rect((bx1 - 0.24, 0.5 * (by0 + by1) - 0.34, z2 + 0.76, bx1 - 0.18, 0.5 * (by0 + by1) + 0.34, z2 + 1.15),
               'blackglass', 2, 'detail', f's_office_tv_hall/monitor-{idx+1}', 's_office_tv_hall')
        cx0, cy0, cx1, cy1 = box_m(0.5 * (dx0_ft + dx1_ft) - 0.80, 6.18, 0.5 * (dx0_ft + dx1_ft) + 0.80, 7.45)
        k.rect((cx0, cy0, z2 + 0.44, cx1, cy1, z2 + 0.50), 'bp2-charcoal', 2, 'furniture', f's_office_tv_hall/chair-{idx+1}', 's_office_tv_hall')
        k.rect((cx0, cy0, z2 + 0.50, cx0 + 0.10, cy1, z2 + 0.94), 'bp2-charcoal', 2, 'furniture', owner='s_office_tv_hall')
        for lx in (cx0 + 0.04, cx1 - 0.08):
            for ly in (cy0 + 0.04, cy1 - 0.08):
                k.rect((lx, ly, z2, lx + 0.04, ly + 0.04, z2 + 0.44), 'bp2-charcoal', 2, 'furniture', owner='s_office_tv_hall')
        k.furnishing(f'office-desk-{idx+1}', {'id': 's_office_tv_hall', 'floor': 2}, box(bx0, by0, bx1, by1))
        k.furnishing(f'office-chair-{idx+1}', {'id': 's_office_tv_hall', 'floor': 2}, box(cx0, cy0, cx1, cy1))

    # 3. Hero Second-Floor NE Terrace Louvered Pavilion Pergola (x=29.2..42.3', y=1.25..10.55')
    #    Generous 3'2" clear exit landing outside sf_hall_terrace_slider (x=26.0'); strictly 2 minimal chairs!
    s_room = {'id': 's_open_terrace', 'floor': 2}
    sp_x0, sp_y0, sp_x1, sp_y1 = box_m(29.2, 1.25, 42.3, 10.55)
    k.rect((sp_x0 - 0.08, sp_y0 - 0.08, z2 + 0.028, sp_x1 + 0.08, sp_y1 + 0.08, z2 + 0.046),
           'terrace_wood_deck', 2, 'floor', 's-ne-terrace-deck', 's_open_terrace')
    _add_bp2_louvered_pergola(
        k, sp_x0, sp_y0, sp_x1, sp_y1,
        z_base=z2 + 0.046, col_h=2.58, floor=2,
        owner='s_open_terrace/bp2-pergola', louver_axis='x', overhang=0.16, n_lanterns=2,
        skip_mid_sides=('w',),
    )
    srg0, srgy0, srg1, srgy1 = box_m(31.1, 3.0, 40.3, 8.8)
    k.rect((srg0, srgy0, z2 + 0.046, srg1, srgy1, z2 + 0.054), 'bp2-rug', 2, 'rug', owner='s_open_terrace')
    for cname, cpt, crot in (('chair-nw', (32.85, 5.90), math.pi), ('chair-ne', (38.55, 5.90), 0.0)):
        cf = add_lounge_chair(k, local_m(*cpt), rot=crot, floor=2, owner=f's_open_terrace/{cname}', z_offset=z2 + 0.054)
        k.furnishing(f'f2-{cname}', s_room, cf)

    # Flush open SE timber deck inlay (uncluttered!)
    sdx0, sdy0, sdx1, sdy1 = box_m(35.8, 25.8, 42.2, 33.8)
    k.rect((sdx0, sdy0, z2 + 0.028, sdx1, sdy1, z2 + 0.042), 'terrace_wood_deck', 2, 'floor',
           's-se-terrace-deck', 's_open_terrace')

    # Perimeter bougainvillea accent troughs & corner palm (inset clear of parapets, copings, glass guards & pergola columns!)
    xm_p, ym_p = local_m(27.35, 1.80)
    add_sculpted_planter(k, xm_p, ym_p, z2 + 0.028, 0.18, 0.42, 'bp2-planter-charcoal', style='areca',
                         floor=2, owner='s_open_terrace/palm-ne')
    for bi, (bx_ft, by_ft, rot_b) in enumerate((
        (14.5, 1.02, math.pi / 2.0),
        (35.60, 18.0, 0.0),
        (42.90, 30.0, 0.0),
        (9.5, 39.00, math.pi / 2.0),
    )):
        xm, ym = local_m(bx_ft, by_ft)
        _add_bougainvillea_planter(k, xm, ym, z2 + 0.028, 1.15, 0.30, 0.38, rot=rot_b, floor=2,
                                   owner=f's_open_terrace/boug-{bi}', seed=130 + bi)


def _build_terraces_parapets_and_fascia_t10(k: SceneKit, b: dict, H: float) -> None:
    """Build honed-ivory limestone terrace paving, dwarf parapets with Jodhpur coping, clear glass guards,
    matte-charcoal top rails, corner pilasters, crisp slab fascias/drip edges, and facade sconces."""
    paver_recesses = {
        'u_large_terrace': unary_union([
            # Flush recessed track channel for exterior 3-panel bypass slider `ff_gallery_terrace_double_doors` (x=26.5')
            box(6.205, 7.000, 8.445, 7.170),
            # Wall-cavity threshold recess for `ff_study_terrace_slider` (y=12.0')
            box(8.468, 1.925, 8.545, 3.927),
        ]),
        's_open_terrace': box(7.900, 7.250, 10.022, 7.325),  # wall-cavity recess for `sf_hall_terrace_slider` (x=26.0')
    }
    for sid, z_b, pname in (('u_large_terrace', H, 'u-terrace-pavers'), ('s_open_terrace', 2 * H, 's-terrace-pavers')):
        sp = next(s for s in b['spaces'] if s['id'] == sid)
        poly = Polygon(np.array(sp['polygon']) / 1000.0).difference(paver_recesses[sid])
        k.poly_mesh(poly, z_b + 0.010, z_b + 0.028, 'bp2-veranda-stone', sp['floor'], 'floor', pname, sid)

    # Wall-abutting parapet edges use flat end-caps (cap_style=2) & inset 0.20' from indoor wall centerlines
    # so zero masonry or Jodhpur coping protrudes into u_study_meditation, u_stair, or s_stair_lobby!
    for f_idx, z_b, edges_ft in (
        (1, H, [
            ((45.20, 12.0), (47.0, 12.0), 2),
            ((47.0, 12.0), (47.0, 40.0), 3),
            ((33.20, 40.0), (47.0, 40.0), 2),
        ]),
        (2, 2 * H, [
            ((0.0, 0.0), (44.0, 0.0), 3),
            ((44.0, 0.0), (44.0, 12.0), 3),
            ((37.0, 12.0), (44.0, 12.0), 3),
            ((37.0, 12.0), (37.0, 24.0), 3),
            ((37.0, 24.0), (44.0, 24.0), 3),
            ((44.0, 24.0), (44.0, 40.0), 3),
            ((34.20, 40.0), (44.0, 40.0), 2),
            ((0.0, 0.0), (0.0, 26.0), 3),
            ((0.0, 26.0), (2.0, 26.0), 3),
            ((2.0, 26.0), (2.0, 40.0), 3),
            ((2.0, 40.0), (16.80, 40.0), 2),
        ]),
    ):
        for ei, (pa, pb, cap) in enumerate(edges_ft):
            line = LineString([local_m(*pa), local_m(*pb)])
            k.poly_mesh(line.buffer(0.072, cap_style=cap, join_style=2), z_b, z_b + 0.42,
                        'bp2-wall-ivory', f_idx, 'parapet', f'f{f_idx}-parapet-{ei}', f'terrace-{f_idx}')
            k.poly_mesh(line.buffer(0.088, cap_style=cap, join_style=2), z_b + 0.42, z_b + 0.455,
                        'bp2-jodhpur-trim', f_idx, 'coping', f'f{f_idx}-coping-{ei}', f'terrace-{f_idx}')
            k.poly_mesh(line.buffer(0.010, cap_style=2, join_style=2), z_b + 0.455, z_b + 1.06,
                        't9-clear-glass', f_idx, 'railing', f'f{f_idx}-glass-guard-{ei}', f'terrace-{f_idx}')
            k.poly_mesh(line.buffer(0.024, cap_style=2, join_style=2), z_b + 1.06, z_b + 1.10,
                        'bp2-charcoal', f_idx, 'railing', f'f{f_idx}-top-rail-{ei}', f'terrace-{f_idx}')

    # Corner & rhythm ivory-and-charcoal parapet pilasters (omitting solid stairwell wall junctions so nothing pokes inside!)
    for f_idx, z_b, pts_ft in (
        (1, H, [(47.0, 12.0), (47.0, 24.0), (47.0, 32.0), (47.0, 40.0)]),
        (2, 2 * H, [(0.0, 0.0), (15.0, 0.0), (29.0, 0.0), (44.0, 0.0), (44.0, 12.0),
                    (37.0, 12.0), (37.0, 24.0), (44.0, 24.0), (44.0, 40.0),
                    (0.0, 13.0), (0.0, 26.0), (2.0, 40.0)]),
    ):
        for pi_c, (px_ft, py_ft) in enumerate(pts_ft):
            px_m, py_m = local_m(px_ft, py_ft)
            k.rect((px_m - 0.105, py_m - 0.105, z_b, px_m + 0.105, py_m + 0.105, z_b + 0.46),
                   'bp2-wall-ivory', f_idx, 'parapet', f't10-pilaster-f{f_idx}-{pi_c}', f'terrace-{f_idx}')
            k.rect((px_m - 0.120, py_m - 0.120, z_b + 0.46, px_m + 0.120, py_m + 0.120, z_b + 0.50),
                   'bp2-charcoal', f_idx, 'coping', owner=f'terrace-{f_idx}')

    # Horizontal ivory slab fascias + matte-charcoal drip bands (kept strictly proud of exterior faces!)
    for f_idx, z_sl, runs in (
        (1, H, [
            # Flush north slab edge: strictly outward (+X >= X_wall - 0.052) so zero drip protrudes into interior rooms!
            ('north', (0.0, 0.0), (45.0, 0.0)),
            ('east', (45.0, 0.0), (45.0, 12.0)),
            ('north', (45.22, 12.0), (47.0, 12.0)),
            ('east', (47.0, 12.0), (47.0, 40.0)),
            ('south', (33.0, 40.0), (47.0, 40.0)),
        ]),
        (2, 2 * H, [
            ('north', (0.0, 0.0), (44.0, 0.0)),
            ('east', (44.0, 0.0), (44.0, 12.0)),
            ('south', (37.0, 12.0), (44.0, 12.0)),
            ('east', (37.0, 12.0), (37.0, 24.0)),
            ('north', (37.0, 24.0), (44.0, 24.0)),
            ('east', (44.0, 24.0), (44.0, 40.0)),
            ('south', (34.0, 40.0), (44.0, 40.0)),
        ]),
    ):
        for ei, (side, pa, pb) in enumerate(runs):
            ax, ay = local_m(*pa)
            bx, by = local_m(*pb)
            xlo, xhi = min(ax, bx), max(ax, bx)
            ylo, yhi = min(ay, by), max(ay, by)
            if side == 'north':
                bp = box(xlo - 0.048, ylo - 0.088, xhi + 0.088, yhi + 0.088)
                dp = box(xlo - 0.048, ylo - 0.100, xhi + 0.100, yhi + 0.100)
            elif side == 'south':
                bp = box(xlo - 0.088, ylo - 0.088, xhi + 0.048, yhi + 0.088)
                dp = box(xlo - 0.100, ylo - 0.100, xhi + 0.048, yhi + 0.100)
            else:  # east (-Y outward)
                bp = box(xlo - 0.088, ylo - 0.088, xhi + 0.088, yhi + 0.048)
                dp = box(xlo - 0.100, ylo - 0.100, xhi + 0.100, yhi + 0.048)
            k.poly_mesh(bp, z_sl - 0.19, z_sl - 0.03, 'bp2-wall-ivory', f_idx, 'band', f't10-fascia-f{f_idx}-{ei}', 't10/facade-bands')
            k.poly_mesh(dp, z_sl - 0.03, z_sl + 0.012, 'bp2-charcoal', f_idx, 'band', f't10-drip-f{f_idx}-{ei}', 't10/facade-bands')
            k.poly_mesh(dp, z_sl - 0.22, z_sl - 0.19, 'bp2-stripe', f_idx, 'band', owner='t10/facade-bands')

    # Seal 150 mm south stairwell slab-edge spandrel bands across Floors 1 & 2 (y=40.0')
    k.rect((-0.060, 5.182, 3.000, 0.060, 10.058, 3.150), 'wall', 1, 'wall-panel',
           't10-south-stair-spandrel-f1', 't10/facade-bands')
    k.rect((-0.060, 5.020, 6.150, 0.060, 10.058, 6.300), 'wall', 2, 'wall-panel',
           't10-south-stair-spandrel-f2', 't10/facade-bands')

    # Top roof slab parapet, Jodhpur string-course & matte-charcoal drip cap (z = 3*H)
    top_roof_poly = shp_scale(
        unary_union([
            box_mm(3.5, 3.5, 26.0, 15.5),
            box_mm(8.0, 15.5, 12.0, 29.0),
            box_mm(12.0, 25.5, 20.5, 29.0),
            box_mm(17.0, 29.0, 20.5, 33.0),
            box_mm(17.0, 33.0, 34.0, 40.0),
        ]),
        xfact=0.001, yfact=0.001, origin=(0, 0),
    )
    top_ring = top_roof_poly.buffer(0.08, join_style=2).difference(top_roof_poly.buffer(-0.10, join_style=2))
    k.poly_mesh(top_ring, 3 * H, 3 * H + 0.25, 'bp2-wall-ivory', 2, 'roof', 'f2-top-roof-parapet', 'roof-floor-2')
    k.poly_mesh(top_ring.buffer(0.02, join_style=2), 3 * H + 0.25, 3 * H + 0.295, 'bp2-jodhpur-trim', 2, 'roof', 'f2-top-roof-coping', 'roof-floor-2')
    k.poly_mesh(top_ring.buffer(0.032, join_style=2), 3 * H + 0.295, 3 * H + 0.330, 'bp2-charcoal', 2, 'band', 't10-roof-drip', 't10/facade-bands')
    k.poly_mesh(top_ring.buffer(0.015, join_style=2), 3 * H - 0.16, 3 * H - 0.06, 'bp2-jodhpur-trim', 2, 'band', 't10-roof-string', 't10/facade-bands')

    # Subtle Jodhpur plinth upper cap molding along north & east facade bases
    for pa, pb in (((0.0, 0.0), (50.0, 0.0)), ((49.9, 0.0), (49.9, 11.4)), ((49.9, 24.6), (49.9, 40.0))):
        line = LineString([local_m(*pa), local_m(*pb)])
        k.poly_mesh(line.buffer(0.05, cap_style=3, join_style=2), -0.02, 0.025, 'bp2-jodhpur-trim', 0, 'band', owner='t10/facade-bands')

    # Exterior matte-charcoal architectural up/down wall sconces across all 3 storeys
    sconces = [
        # Ground floor flush north frontage (aligned on solid piers between windows!)
        (0, (1.10, 0.0), 1.65, (1.0, 0.0)),
        (0, (8.40, 0.0), 1.65, (1.0, 0.0)),
        (0, (19.60, 0.0), 1.65, (1.0, 0.0)),
        (0, (27.60, 0.0), 1.65, (1.0, 0.0)),
        (0, (41.40, 0.0), 1.65, (1.0, 0.0)),
        # Ground floor east kitchen setback pier
        (0, (47.0, 29.6), 1.68, (0.0, -1.0)),
        # First floor flush north frontage
        (1, (1.10, 0.0), H + 1.65, (1.0, 0.0)),
        (1, (8.40, 0.0), H + 1.65, (1.0, 0.0)),
        (1, (19.60, 0.0), H + 1.65, (1.0, 0.0)),
        (1, (27.60, 0.0), H + 1.65, (1.0, 0.0)),
        (1, (41.40, 0.0), H + 1.65, (1.0, 0.0)),
        # First floor east facade
        (1, (45.0, 1.25), H + 1.65, (0.0, -1.0)),
        (1, (45.0, 10.75), H + 1.65, (0.0, -1.0)),
        (1, (39.0, 25.4), H + 1.65, (0.0, -1.0)),
        (1, (39.0, 31.8), H + 1.65, (0.0, -1.0)),
        # Second floor north & east facade
        (2, (4.8, 3.5), 2 * H + 1.65, (1.0, 0.0)),
        (2, (14.5, 3.5), 2 * H + 1.65, (1.0, 0.0)),
        (2, (24.9, 3.5), 2 * H + 1.65, (1.0, 0.0)),
        (2, (26.0, 5.4), 2 * H + 1.65, (0.0, -1.0)),
    ]
    for f_idx, (sx_ft, sy_ft), sz, (nx, ny) in sconces:
        xm, ym = local_m(sx_ft, sy_ft)
        add_wall_sconce(k, xm + nx * 0.064, ym + ny * 0.064, sz, nx, ny, floor=f_idx, power=9.0, owner='t10/facade-sconces')


def _add_site_context_and_central_east_gates(k: SceneKit, scene: dict, building: dict) -> None:
    """Build Tirumala 10's 600 mm stone-grey raised plinth, Central East stepped-down Car Porch
    (-220 mm) with banded 4'3" north pedestrian walkway, East-facing Honda City sedan,
    East Pedestrian Gate (y=12.2..15.3'), 8'0" East Sliding Car Gate (y=15.9..23.9') + sloped stone ramp,
    and clean colony context free of clipping northwest feeder props along the flush y=0' facade."""
    planning = building['planning']
    if planning.get('colonyMaterials'):
        scene['materials'].update(planning['colonyMaterials'])
    if planning.get('colony'):
        clean_colony = json.loads(json.dumps(planning['colony']))
        clean_colony.pop('north_frontage_utilities', None)
        # Keep northwest feeder cabinets/wall strictly west of our flush y=0' facade (Y > 15.6 m) so zero props clip!
        clean_colony.pop('northwest_feeder_cabinets', None)
        if 'north_colony_garden' in clean_colony:
            clean_colony['north_colony_garden']['trees_scene'] = [
                t for t in clean_colony['north_colony_garden'].get('trees_scene', [])
                if 'shrub' not in t.get('species', '')
            ]
        if 'east_basketball_court' in clean_colony:
            clean_colony['east_basketball_court']['screening_trees_scene'] = [
                t for t in clean_colony['east_basketball_court'].get('screening_trees_scene', [])
                if 'shrub' not in t.get('species', '')
            ]
        gap_lo, gap_hi = sorted((local_mm(50.0, 24.2)[0] / 1000.0, local_mm(50.0, 11.8)[0] / 1000.0))
        scene['context'] = {
            **clean_colony,
            'project_id': 'tirumala-10',
            'detailLevel': 'reference',
            'entryGaps': [[round(gap_lo, 3), round(gap_hi, 3)]],
            'eastSlidingVehicleGate': {'x_ft': 50.0, 'y_ft': [15.9, 23.9]},
        }

    for n in scene['nodes']:
        if n.get('role') == 'terrain':
            n['material'] = 't4-colony-road' if 't4-colony-road' in scene['materials'] else 'bp2-veranda-stone'

    g = -PLINTH_M  # -0.600 m road datum
    W_m = 40.0 * 0.3048  # 12.192 m

    # 1. Raised 600 mm Stone-Grey Main Plinth + Lowered Car Porch / Step-Notch / Sliding-Gate-Pocket Plinth
    #    Buffer outer plot outline FIRST before subtracting cutouts so zero 14 mm bloat intrudes into porch, steps, or gate track!
    porch_recess_mm = _porch_recess_mm()
    porch_recess_outer_mm = unary_union([porch_recess_mm, box_mm(49.95, 12.20, 50.10, 23.80)])
    main_plinth_mm = geometry(building['floor_plates'][0]['outline']).buffer(14.0, join_style=2).difference(porch_recess_outer_mm)
    porch_plinth_mm = porch_recess_mm.difference(main_plinth_mm)
    k.poly_mesh(shp_scale(main_plinth_mm, xfact=0.001, yfact=0.001, origin=(0, 0)),
                g, 0.002, 'bp2-plinth-stone', -1, 'plinth', 't10-house-plinth', 'tirumala-10')
    k.poly_mesh(shp_scale(porch_plinth_mm, xfact=0.001, yfact=0.001, origin=(0, 0)),
                g, PORCH_Z - 0.022, 'bp2-plinth-stone', -1, 'plinth', 't10-porch-plinth', 'car_porch')
    # Solid paving bed lining the recessed south sliding-gate pocket & step notches at z=[PORCH_Z-0.022, PORCH_Z]
    for bed_id, bed_ft in (
        ('car_porch/gate-pocket-bed', SLIDING_GATE_POCKET_FT),
        ('ne_boring_court/step-bed', BORING_STEP_NOTCH_FT),
        ('east_setback/step-bed', EAST_GULLY_STEP_NOTCH_FT),
    ):
        bx0_, by0_, bx1_, by1_ = box_m(*bed_ft)
        k.rect((bx0_, by0_, PORCH_Z - 0.022, bx1_, by1_, PORCH_Z), 'bp2-veranda-stone', 0, 'floor', bed_id, 'car_porch')

    # 2. Central East Car Porch Paving (x=33.90..50.0', y=12.20..23.80' at z=-0.220 m)
    #    + Banded 4'3" North Pedestrian Arrival Walkway (y=12.20..16.45')
    px0, py0, px1, py1 = box_m(*PORCH_CUT_FT)
    k.rect((px0, py0, PORCH_Z - 0.022, px1, py1, PORCH_Z), 'bp2-veranda-stone', 0, 'floor',
           'car_porch/paving', 'car_porch')
    # Flush charcoal divider inlay separating the 4'3" north pedestrian lane from south car bay (stops cleanly before porch step)
    ln0, lny0, ln1, lny1 = box_m(34.96, 16.38, 49.45, 16.58)
    k.rect((ln0, lny0, PORCH_Z - 0.001, ln1, lny1, PORCH_Z + 0.005), 'border_inlay_charcoal', 0, 'finish',
           'car_porch/walkway-divider', 'car_porch')
    # Rhythm honed Jodhpur-stone pedestrian arrival bands across y=12.35..16.35' (flush walkable finish!)
    for bi in range(6):
        bx_a = 35.15 + bi * 2.35
        wx0, wy0, wx1, wy1 = box_m(bx_a, 12.40, bx_a + 1.65, 16.25)
        k.rect((wx0, wy0, PORCH_Z - 0.001, wx1, wy1, PORCH_Z + 0.005), 'bp2-jodhpur-trim', 0, 'finish',
               f'car_porch/walkway-band-{bi}', 'car_porch')

    # Welcoming wide pedestrian transition step up from Car Porch (-0.220 m) to Central Verandah (0.028 m)
    # Serves the north arrival lane (y=12.60..16.65'), keeping the entire south car bay (y>=16.88') 100% clear!
    vs0, vsy0, vs1, vsy1 = box_m(34.02, 12.60, 34.90, 16.65)
    k.rect((vs0, vsy0, PORCH_Z, vs1, vsy1, -0.096), 'bp2-step-stone', 0, 'step', 'verandah/porch-step', 'verandah')
    k.rect((vs0 + 0.05, vsy0 + 0.01, -0.112, vs1 - 0.05, vsy0 + 0.03, -0.098), 'cove_led_warm', 0, 'cove', owner='verandah')

    # Honda City Sedan parked East-West facing EAST in the south bay (x=41.68', y=20.15', z=-0.220 m)
    car_cx, car_cy = local_m(*CAR_CENTER_FT)
    _add_honda_city_facing_east(k, scene['materials'], car_cx, car_cy, PORCH_Z)

    # 3. Seamless Merged Wash/Utility + 3' East Kitchen Gully Paving (leaving east pocket for sliding gate track & step notch!)
    wux0, wuy0, wux1, wuy1 = box_m(40.0, 35.0, 49.22, 40.0)
    esx0, esy0, esx1, esy1 = box_m(47.0, 24.0, 49.22, 40.0)
    merged_gully = unary_union([box(wux0, wuy0, wux1, wuy1), box(esx0, esy0, esx1, esy1)]).difference(box(*box_m(*EAST_GULLY_STEP_NOTCH_FT)))
    k.poly_mesh(merged_gully, 0.001, 0.022, 'bp2-veranda-stone', 0, 'floor', 'east_setback/paving', 'east_setback')
    for s_idx, sy_ft in enumerate((25.8, 28.6, 31.4, 34.2, 36.8)):
        st0, sty0, st1, sty1 = box_m(47.35, sy_ft - 0.78, 48.95, sy_ft + 0.78)
        k.rect((st0, sty0, 0.022, st1, sty1, 0.040), 'bp2-jodhpur-trim', 0, 'finish', f'east_setback/step-pad-{s_idx}', 'east_setback')
    # Step down from East Kitchen Gully into Car Porch recessed cleanly inside EAST_GULLY_STEP_NOTCH_FT (unburied & clear of car!)
    ess0, essy0, ess1, essy1 = box_m(*EAST_GULLY_STEP_NOTCH_FT)
    k.rect((ess0, essy0, PORCH_Z, ess1, essy1, -0.099), 'bp2-step-stone', 0, 'step', 'east_setback/porch-step', 'east_setback')

    # 4. Architectural Perimeter Boundary Walls & Sculpted Limestone Gate Piers
    def wall_run(ident: str, x0_ft: float, y0_ft: float, x1_ft: float, y1_ft: float, z_top: float = 1.22):
        bx0, by0, bx1, by1 = box_m(x0_ft, y0_ft, x1_ft, y1_ft)
        k.rect((bx0, by0, 0.002, bx1, by1, z_top - 0.04), 'bp2-wall-ivory', 0, 'wall', ident, ident)
        k.rect((bx0 - 0.018, by0 - 0.018, z_top - 0.04, bx1 + 0.018, by1 + 0.018, z_top),
               'bp2-jodhpur-trim', 0, 'coping', f'{ident}-coping', ident)

    def gate_pier(ident: str, x0_ft: float, y0_ft: float, x1_ft: float, y1_ft: float, z_top: float = 1.44):
        pxa, pya, pxb, pyb = box_m(x0_ft, y0_ft, x1_ft, y1_ft)
        if pya < 0.05:
            pya -= 0.022
        if pxb > W_m - 0.05:
            pxb += 0.022
        k.rect((pxa, pya, g, pxb, pyb, z_top), 'bp2-window-stone', 0, 'wall', ident, ident)
        k.rect((pxa - 0.022, pya - 0.022, z_top, pxb + 0.022, pyb + 0.022, z_top + 0.048),
               'bp2-charcoal', 0, 'coping', f'{ident}-cap', ident)

    # NE Boring Court enclosure (x=45..50', y=0..12')
    wall_run('t10-boundary-ne-north', 45.0, 0.0, 50.0, 0.40, z_top=1.22)
    wall_run('t10-boundary-ne-east', 49.60, 0.40, 50.0, 11.40, z_top=1.22)
    # East boundary south of Central East Sliding Car Gate (y=24.7..39.8')
    wall_run('t10-boundary-east-south', 49.60, 24.70, 50.0, 39.78, z_top=1.28)
    # West gully boundary runs (x=0..2', y=26..40')
    wall_run('t10-boundary-west-s', 0.0, 26.0, 0.40, 40.0, z_top=1.35)
    wall_run('t10-boundary-south-w', 0.0, 39.60, 1.85, 40.0, z_top=1.35)

    # Sculpted Limestone Gate Piers framing Central East Arrival (y=11.4..24.7')
    gate_pier('t10-east-north-pier', 49.50, 11.40, 50.0, 12.20, z_top=1.46)
    gate_pier('t10-east-mid-pier', 49.50, 15.30, 50.0, 15.90, z_top=1.46)
    gate_pier('t10-east-south-pier', 49.54, 23.90, 50.0, 24.70, z_top=1.46)
    for py_s in (11.80, 15.60, 24.30):
        xm_g, _ = local_m(50.0, py_s)
        add_wall_sconce(k, xm_g, -0.025, 1.05, 0.0, -1.0, floor=0, power=8.5, owner='t10/gate-sconces')

    # 5. East Pedestrian Arrival Gate (y=12.2..15.3', 3.1' = 0.945 m clear, swings inward-south on y=15.3' pier!)
    #    Aligned dead-straight with the banded 4'3" north pedestrian arrival walkway!
    eg_x0, _, eg_x1, _ = box_m(49.62, 12.20, 49.92, 15.30)
    eg_z0, eg_z1 = PORCH_Z + 0.030, 1.320
    eg_leaf_ids = []
    for suf, bnd in (
        ('foot', (eg_x0 + 0.02, 0.06, eg_z0, eg_x1 - 0.02, 0.11, eg_z0 + 0.045)),
        ('head', (eg_x0 + 0.02, 0.06, eg_z1 - 0.045, eg_x1 - 0.02, 0.11, eg_z1)),
        ('left', (eg_x0 + 0.02, 0.06, eg_z0 + 0.045, eg_x0 + 0.06, 0.11, eg_z1 - 0.045)),
        ('right', (eg_x1 - 0.06, 0.06, eg_z0 + 0.045, eg_x1 - 0.02, 0.11, eg_z1 - 0.045)),
    ):
        nid = f'east-walk-gate-leaf-0-{suf}'
        k.rect(bnd, 'bp2-charcoal', 0, 'gate', nid, 'east-walk-gate-leaf-0')
        eg_leaf_ids.append(nid)
    zb_p, rp = eg_z0 + 0.065, 0
    while zb_p + 0.056 <= eg_z1 - 0.055:
        nid = f'east-walk-gate-leaf-0-blade-{rp}'
        k.rect((eg_x0 + 0.06, 0.07, zb_p, eg_x1 - 0.06, 0.10, zb_p + 0.054),
               'bp2-teak', 0, 'gate', nid, 'east-walk-gate-leaf-0')
        eg_leaf_ids.append(nid)
        zb_p += 0.088
        rp += 1
    k.rect((eg_x0, -0.92, g, eg_x1, -0.60, -0.465), 'bp2-step-stone', -1, 'step', 'east-arrival-step-1', 'east-pedestrian-gate')
    k.rect((eg_x0, -0.60, g, eg_x1, -0.28, -0.342), 'bp2-step-stone', -1, 'step', 'east-arrival-step-2', 'east-pedestrian-gate')
    k.rect((eg_x0, -0.28, g, eg_x1, 0.0, PORCH_Z), 'bp2-step-stone', -1, 'step', 'east-arrival-step-3', 'east-pedestrian-gate')

    # 6. East Sliding Car Gate (y=15.9..23.9', 8.0' = 2.438 m clear vehicle opening!) + Sloped Stone Vehicle Ramp
    esg_x0, _, esg_x1, _ = box_m(49.30, 15.90, 49.55, 23.90)
    esg_xm = 0.5 * (esg_x0 + esg_x1)
    esg_z0, esg_z1 = PORCH_Z + 0.025, 1.320
    # Surface-mounted steel ground track resting cleanly on PORCH_Z inside the recessed SLIDING_GATE_POCKET_FT (y=15.9..32.55')
    trk_x0, _, trk_x1, _ = box_m(49.30, 15.90, 49.55, 32.55)
    k.rect((trk_x0, 0.154, PORCH_Z, trk_x1, 0.206, PORCH_Z + 0.020), 'bp2-charcoal', 0, 'detail',
           'east-sliding-car-gate-track', 'east-sliding-car-gate')
    esg_leaf_ids = []
    for suf, bnd in (
        ('foot', (esg_x0, 0.155, esg_z0, esg_x1, 0.205, esg_z0 + 0.050)),
        ('head', (esg_x0, 0.155, esg_z1 - 0.050, esg_x1, 0.205, esg_z1)),
        ('left', (esg_x0, 0.155, esg_z0 + 0.050, esg_x0 + 0.055, 0.205, esg_z1 - 0.050)),
        ('mid', (esg_xm - 0.025, 0.155, esg_z0 + 0.050, esg_xm + 0.025, 0.205, esg_z1 - 0.050)),
        ('right', (esg_x1 - 0.055, 0.155, esg_z0 + 0.050, esg_x1, 0.205, esg_z1 - 0.050)),
    ):
        nid = f'east-sliding-car-gate-{suf}'
        k.rect(bnd, 'bp2-charcoal', 0, 'gate', nid, 'east-sliding-car-gate-leaf')
        esg_leaf_ids.append(nid)
    zb_e, re_i = esg_z0 + 0.068, 0
    while zb_e + 0.056 <= esg_z1 - 0.055:
        nid = f'east-sliding-car-gate-blade-{re_i}'
        k.rect((esg_x0 + 0.055, 0.165, zb_e, esg_x1 - 0.055, 0.195, zb_e + 0.054),
               'bp2-teak', 0, 'gate', nid, 'east-sliding-car-gate-leaf')
        esg_leaf_ids.append(nid)
        zb_e += 0.088
        re_i += 1

    # Sloped stone East Vehicle Ramp rising from road datum (-0.600 m) to car porch (-0.220 m)
    _build_sloped_ramp_mesh(
        k,
        [(esg_x0, 0.14, PORCH_Z), (esg_x1, 0.14, PORCH_Z), (esg_x1, -1.28, g + 0.015), (esg_x0, -1.28, g + 0.015)],
        'east-vehicle-ramp', 'east-sliding-car-gate',
    )
    k.nodes[-1]['material'] = 'bp2-step-stone'

    scene['gate_model'] = [
        {
            'id': 'east-walk-gate',
            'label': 'East pedestrian gate',
            'kind': 'gate',
            'floor': 0,
            'start': [round(eg_x0, 3), 0.085, round(eg_z0, 3)],
            'axis': [1, 0, 0],
            'base': round(eg_z0, 3),
            'sill': 0,
            'width': round(eg_x1 - eg_x0, 3),
            'height': round(eg_z1 - eg_z0, 3),
            'initial': 0,
            'parts': [{'ids': eg_leaf_ids, 'pivot': [round(eg_x0 + 0.04, 3), 0.085, round(eg_z0, 3)], 'angle': math.pi / 2}],
        },
        {
            'id': 'east-sliding-car-gate',
            'label': 'East sliding car gate',
            'kind': 'gate',
            'floor': 0,
            'start': [round(esg_x0, 3), 0.180, round(esg_z0, 3)],
            'axis': [1, 0, 0],
            'base': round(esg_z0, 3),
            'sill': 0,
            'width': round(esg_x1 - esg_x0, 3),
            'height': round(esg_z1 - esg_z0, 3),
            'initial': 0,
            'parts': [{'ids': esg_leaf_ids, 'slide': [round(-(esg_x1 - esg_x0 + 0.12), 3), 0, 0]}],
        },
    ]


def _configure_cameras_and_walk_t10(scene: dict, H: float) -> None:
    def cam(eye_ft, target_ft, z_eye, z_target, fov=54):
        ex, ey = local_m(*eye_ft)
        tx, ty = local_m(*target_ft)
        return {'position': [round(ex, 3), round(ey, 3), round(z_eye, 3)],
                'target': [round(tx, 3), round(ty, 3), round(z_target, 3)],
                'fov': fov}

    scene['cameras'].update({
        'hero': cam((82.5, -22.5), (25.5, 19.0), 10.8, 3.6, 42),
        'exterior': cam((82.5, -22.5), (25.5, 19.0), 10.8, 3.6, 42),
        'east_arrival': cam((72.0, 18.2), (34.0, 18.0), 2.85, 2.75, 48),
        'north_frontage': cam((23.0, -33.5), (23.0, 10.0), 4.7, 4.3, 56),
        'colony_overview': {'position': [28.0, -16.0, 14.5], 'target': [6.0, 7.6, 3.0], 'fov': 45},
        'roof_terraces': cam((64.0, -8.0), (25.0, 18.0), 16.8, 6.4, 42),
        'ne_boring_court': cam((47.2, 14.8), (47.3, 1.8), 1.62, 0.72, 60),
        'verandah_closeup': cam((47.0, 14.4), (24.0, 17.5), 1.68, 1.38, 54),
        'verandah': cam((32.8, 15.2), (24.0, 17.6), 1.52, 1.25, 62),
        'verandah_to_icu': cam((28.1, 20.6), (29.8, 5.5), 1.52, 1.25, 62),
        'open_drawing_living': cam((13.2, 2.6), (13.2, 24.5), 1.56, 1.15, 64),
        'living_to_drawing': cam((13.5, 23.0), (13.2, 2.5), 1.54, 1.18, 62),
        'living_to_icu': cam((19.8, 10.2), (38.0, 5.8), 1.52, 1.22, 60),
        'icu_to_living': cam((36.2, 8.8), (22.0, 5.2), 1.52, 1.22, 64),
        'icu': cam((37.5, 5.4), (26.0, 3.3), 1.48, 1.20, 62),
        'living_hall': cam((22.0, 16.5), (12.5, 21.8), 1.52, 1.25, 60),
        'atrium_up': cam((18.5, 22.8), (23.0, 26.5), 1.40, H + 2.30, 66),
        'dining_double_height': cam((21.8, 28.5), (29.0, 27.8), 1.42, H + 1.80, 64),
        'skybridge_down': cam((24.8, 14.2), (18.5, 24.5), H + 1.62, 0.90, 66),
        'gallery_void': cam((10.0, 21.5), (26.5, 27.5), H + 1.58, 1.05, 64),
        'kitchen_from_dining': cam((23.8, 28.8), (44.8, 28.6), 1.50, 1.15, 60),
        'kitchen_run': cam((37.5, 33.6), (45.8, 26.8), 1.48, 1.10, 58),
        'master_bedroom': cam((14.6, 30.2), (8.8, 37.2), 1.46, 0.98, 56),
        'master_suite': cam((4.8, 3.6), (12.8, 10.0), H + 1.48, H + 1.02, 58),
        'study_meditation': cam((29.2, 9.8), (40.5, 2.8), H + 1.48, H + 1.02, 58),
        'east_terrace': cam((44.6, 28.8), (35.8, 16.2), H + 1.85, H + 1.25, 58),
        'terrace_pergola': cam((48.0, -4.5), (34.5, 5.8), 2 * H + 2.4, 2 * H + 1.25, 48),
        'skylight_roof': cam((36.2, 18.5), (22.0, 25.5), 2 * H + 2.15, 2 * H + 0.15, 58),
        'office_tv_hall': cam((23.5, 11.2), (5.0, 9.6), 2 * H + 1.50, 2 * H + 1.18, 60),
    })

    arr_x, arr_y = local_m(47.2, 14.0)   # On the 4'3" banded north pedestrian walkway inside Central East gate
    f0_x, f0_y = local_m(21.2, 16.5)     # Inside Living Hall facing soaring double-height atrium
    f1_x, f1_y = local_m(10.0, 20.5)     # On West Mezzanine Gallery overlooking 190 sq ft atrium
    f2_x, f2_y = local_m(20.5, 10.8)     # Inside Office & TV Lounge Hall
    scene['walk'] = {
        'eye_height': 1.63,
        'arrival': {'position': [round(arr_x, 3), round(arr_y, 3), round(PORCH_Z, 3)], 'yaw_deg': 270},
        'floors': [
            {'floor': 0, 'position': [round(f0_x, 3), round(f0_y, 3), 0.0], 'yaw_deg': 180},
            {'floor': 1, 'position': [round(f1_x, 3), round(f1_y, 3), round(H, 3)], 'yaw_deg': 90},
            {'floor': 2, 'position': [round(f2_x, 3), round(f2_y, 3), round(2 * H, 3)], 'yaw_deg': 270},
        ],
    }


# ---------------------------------------------------------------------------
# Main Tirumala 10 Scene Builder
# ---------------------------------------------------------------------------

def make_tirumala_10_scene(building: dict, report: dict, base_scene_builder) -> dict:
    """Build the complete Tirumala 10 3D scene directly from its native 3-floor building model."""
    scene = base_scene_builder(building, report)
    H = scene['floor_height']

    # Strip generic auto-generated clutter & legacy floor slabs replaced by custom multi-datum assemblies
    drop_roles = {
        'furniture', 'stair', 'railing', 'curtain', 'canopy', 'band', 'pipe',
        'carport', 'skirting', 'post', 'detail', 'rug', 'ceiling-feature',
        'cove', 'plant', 'plant-proxy', 'pot', 'planter', 'landscape',
        'parapet', 'coping', 'vehicle', 'gate', 'site', 'plinth', 'step',
    }
    def _is_f0_open_hall_auto_tray(n: dict) -> bool:
        """Drop auto-generated F0 ceiling tray rings over Drawing/Living/Dining so nothing floats across the 190 sq ft void."""
        if n.get('floor') != 0 or n.get('role') != 'ceiling' or not str(n.get('id', '')).startswith('object-'):
            return False
        asset = scene.get('assets', {}).get(n.get('asset', ''))
        if not asset or not asset.get('vertices'):
            return False
        xs = [v[0] for v in asset['vertices']]
        ys = [v[1] for v in asset['vertices']]
        # Drawing (x=8.5..20, y=0..12), Living (x=5.5..26, y=0..26), Dining (x=24..35, y=24..35)
        x_ft_min, x_ft_max = 50.0 - max(ys) / 0.3048, 50.0 - min(ys) / 0.3048
        y_ft_min, y_ft_max = 40.0 - max(xs) / 0.3048, 40.0 - min(xs) / 0.3048
        return x_ft_max > 8.6 and x_ft_min < 34.5 and y_ft_min < 34.5 and not (x_ft_max <= 17.2 and y_ft_min >= 25.8)

    scene['nodes'][:] = [
        n for n in scene['nodes']
        if n.get('role') not in drop_roles
        and not _is_f0_open_hall_auto_tray(n)
        and n.get('id') not in ('car_porch/floor', 'wash_area/floor', 'ne_boring_court/floor', 'east_setback/floor', 'verandah/floor')
        and not (n.get('role') == 'fixture' and not str(n.get('id', '')).endswith('/exhaust-grille'))
        and not str(n.get('owner', '')).startswith('stair-')
        and not (
            n.get('floor') == 0 and n.get('role') == 'door'
            and n.get('owner') == n.get('id') and n.get('scale', [0, 0, 0])[2] >= 0.70
        )
    ]
    # Finish the narrow 1' exposed ledge on roof-floor-1 (x=44..45', y=0..12') in warm ivory & sandstone instead of dark roof
    for n in scene['nodes']:
        if n.get('id') == 'roof-floor-1':
            n['material'] = 'bp2-wall-ivory'
        elif n.get('id') == 'custom-roof-finish-1':
            n['material'] = 'bp2-jodhpur-trim'
    scene['furniture'][:] = []
    scene['colliders'][:] = []
    scene['editables'][:] = []
    scene['vegetation'][:] = []
    scene['lawns'][:] = []

    # 1. Register unified Bungalow Part 2 + Tirumala 9 luxury materials
    _register_video_materials(scene)
    register_bp2_verandah_materials(scene['materials'])
    for mk, mspec in T9_MATERIALS.items():
        scene['materials'][mk] = dict(mspec)
    scene['materials']['wall'].update({'color': '#f4f1ea', 'roughness': 0.88, 'texture': 'plaster', 'kind': 'render', 'seed': 23})
    if 'ceiling' in scene['materials']:
        scene['materials']['ceiling'].update({'color': '#faf8f3', 'roughness': 0.92})
    if 'frame' in scene['materials']:
        scene['materials']['frame'].update({'color': '#2f3338', 'roughness': 0.34, 'metallic': 0.40})
    scene['materials']['travertine_warm'].update({'color': '#e6dfd2', 'roughness': 0.42})
    scene['materials']['terrace_grey_paver'] = dict(scene['materials']['bp2-veranda-stone'])

    k = SceneKit(random.Random(1010))

    # 2. Build core architectural systems
    _build_stair_294(k, H)
    # Remove inherited boxy stair window hood so _upgrade_all_windows_t10 supplies matching royal cornice hoods
    k.nodes[:] = [n for n in k.nodes if not str(n.get('id', '')).startswith('stair-1/east-windows-hood')]
    # Upgrade stair treads/landings to warm light-brown Jodhpuri sandstone (Bungalow Part 2 signature!)
    for n in k.nodes:
        if n.get('role') == 'stair' and n.get('material') in ('cladding_fluted_teak', 'travertine_warm', 'smoked-oak'):
            n['material'] = 'bp2-jodhpur-stone'

    _build_double_height_atrium_and_skylight(k, H)
    _build_terraces_parapets_and_fascia_t10(k, building, H)
    t10_metrics = _furnish_ground_floor_t10(k, scene, building, H)
    _furnish_first_floor_t10(k, building, H)
    _furnish_second_floor_t10(k, building, H)
    _upgrade_upper_terrace_sliders(k, scene, building, H)
    # Trim proud inter-panel side of telescoping upper-slider p2 pulls so p2 clears p1-glass by >= 15 mm at t=1.0
    for _sl_id, _ax_idx in (('ff_study_terrace_slider', 0), ('sf_hall_terrace_slider', 1)):
        _p_pull = next((n for n in k.nodes if n.get('id') == f't9-{_sl_id}-p2-pull'), None)
        if _p_pull is not None and _p_pull['scale'][1] > 0.038:
            _old_t = _p_pull['scale'][1]
            _new_t = 0.036
            _p_pull['scale'][1] = _new_t
            _p_pull['position'][_ax_idx] = round(_p_pull['position'][_ax_idx] + 0.5 * (_old_t - _new_t), 4)
    # Also rebuild `ff_gallery_terrace_double_doors` (x=26.5', y=14.2..19.6') as a sleek 3-panel clear glass slider
    # so zero hinged door leaf ever protrudes into the 3'6" indoor East Atrium Sky-Bridge!
    _gt_s0 = (40.0 - 19.6) * 0.3048
    _gt_s1 = (40.0 - 14.2) * 0.3048
    _gt_y = (50.0 - 26.5) * 0.3048
    _gt_bay = (_gt_s1 - _gt_s0) - 0.056
    _gt_pw = (_gt_bay + 2 * 0.012) / 3.0
    _build_bypass_4panel_glass_slider(
        k, scene, 'ff_gallery_terrace_double_doors',
        wall_axis='y', wall_coord=_gt_y,
        span0=_gt_s0, span1=_gt_s1,
        height=2.40,
        track_sign=-1.0, park_dir=1.0,
        park_limit=round(_gt_s1 + _gt_pw + 0.032, 4),
        wall_thickness=0.12, floor=1, z_base=H,
        exterior_trim_sign=None, n_panels=3,
    )
    _gt_th = next((n for n in k.nodes if n.get('id') == 't9-ff_gallery_terrace_double_doors-threshold'), None)
    if _gt_th is not None:
        _gt_th['scale'][2] = 0.0115
        _gt_th['position'][2] = H + 0.00575
    _upgrade_all_windows_t10(k, scene, building, H)
    _add_site_context_and_central_east_gates(k, scene, building)
    _configure_cameras_and_walk_t10(scene, H)

    # Ensure every single bedroom/study mattress uses opaque warm-ivory cotton linen (`t9-bed-linen`)
    for n in k.nodes:
        nid = str(n.get('id', ''))
        if nid.endswith('/mattress') or ('bed' in str(n.get('owner', '')) and n.get('material') == 'curtain_sheer_ivory'):
            n['material'] = 't9-bed-linen'
        # Retag overhead recessed ceiling downlights so dollhouse cutaways hide them cleanly
        if n.get('role') == 'fixture' and n.get('scale', [0, 0, 1])[2] <= 0.03:
            if str(n.get('owner', '')).endswith(('/lights', '/open-beams')):
                n['role'] = 'downlight'

    # Undercut outward-swinging F2 terrace door leaf 5 mm above the 28 mm stone terrace paver (z = 2*H + 0.028)
    for n in scene['nodes']:
        if n.get('owner') == 'sf_lobby_terrace_door' and n.get('role') == 'door':
            _av = scene['assets'][n['asset']]['vertices']
            _zv_lo = min(v[2] for v in _av) * n['scale'][2]
            _zv_hi = max(v[2] for v in _av) * n['scale'][2]
            _span_z = _zv_hi - _zv_lo
            if _span_z > 1.0 and n['position'][2] + _zv_lo < 2 * H + 0.033:
                _new_bot = 2 * H + 0.033
                _cur_top = n['position'][2] + _zv_hi
                _ratio = (_cur_top - _new_bot) / _span_z
                n['scale'][2] = round(n['scale'][2] * _ratio, 6)
                n['position'][2] = round(_cur_top - _zv_hi * _ratio, 6)

    # Strip any remaining orphaned legacy 1.0 m pull bars on Floor 0 doors
    scene['nodes'][:] = [
        n for n in scene['nodes']
        if not (
            n.get('floor') == 0 and n.get('role') == 'door'
            and n.get('owner') == n.get('id') and n.get('material') == 'frame'
            and n.get('scale', [0, 0, 0])[2] >= 0.70
        )
    ]

    # Interactive HUD slider controls for preview.html & web/app.js (`F` / tap + toolbar toggles)
    scene['sliderControls'] = [
        {'id': 'icu_west_slider', 'label': 'ICU slider',
         'title': 'Slide open/close 45% (5′5″) Home ICU–Living Hall 3-panel clear glass door (beside 55% opaque TV wall)'},
        {'id': 'icu_verandah_slider', 'label': 'Verandah slider',
         'title': 'Slide open/close 7′0″ Home ICU–Central Verandah 3-panel clear glass door'},
        {'id': 'all', 'label': 'All sliders',
         'targets': ['icu_west_slider', 'icu_verandah_slider', 'ff_study_terrace_slider', 'ff_gallery_terrace_double_doors', 'sf_hall_terrace_slider'],
         'title': 'Open or close all sliding glass doors together'},
    ]
    scene['tirumala10Metrics'] = t10_metrics

    # Assign unique IDs to any auto-numbered `object-*` nodes while remapping door_motion/gate_model refs
    id_remap: dict[str, str] = {}
    for i, node in enumerate(k.nodes):
        if str(node['id']).startswith('object-'):
            new_id = f't10-detail-{i}'
            id_remap[node['id']] = new_id
            node['id'] = new_id
    for m_spec in scene.get('door_motion', {}).values():
        for part in m_spec.get('parts', []):
            part['ids'] = [id_remap.get(nid, nid) for nid in part.get('ids', [])]
        for layer in m_spec.get('layers', []):
            layer['ids'] = [id_remap.get(nid, nid) for nid in layer.get('ids', [])]
    for g_spec in scene.get('gate_model', []):
        for part in g_spec.get('parts', []):
            part['ids'] = [id_remap.get(nid, nid) for nid in part.get('ids', [])]

    # Note: verify all node IDs are unique when merging into scene['nodes']
    existing_ids = {n['id'] for n in scene['nodes']}
    for i, node in enumerate(k.nodes):
        if node['id'] in existing_ids:
            old_id = node['id']
            new_id = f'{old_id}-u{i}'
            node['id'] = new_id
            for m_spec in scene.get('door_motion', {}).values():
                for part in m_spec.get('parts', []):
                    part['ids'] = [new_id if x == old_id else x for x in part.get('ids', [])]
                for layer in m_spec.get('layers', []):
                    layer['ids'] = [new_id if x == old_id else x for x in layer.get('ids', [])]
        existing_ids.add(node['id'])

    scene['nodes'].extend(k.nodes)
    scene['assets'].update(k.assets)
    scene['lights'].extend(k.lights)
    scene['vegetation'][:] = []
    scene['furniture'].extend(k.furniture)
    scene['colliders'].extend(k.colliders)
    scene['editables'].extend(k.editables)

    return scene
