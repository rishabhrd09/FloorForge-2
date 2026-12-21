"""Villa Tirumala Part 2: 3-Floor Architectural Plan Compiler (50' x 40' NE Corner Plot).

Built directly on top of Villa Tirumala with Central East Arrival & Peacock Blue theme:
  - Ground Floor (exact 2,000.00 sq ft partition, flush North Road y=0' utilization):
      * NE Home ICU / Home Office Suite (228 sq ft, x=26..45', y=0..12') with direct
        interactive 3-panel ultra-clear sliding glass doors South onto the Central
        Verandah (`icu_verandah_slider`) AND West into the Living Hall (`icu_west_slider`),
        plus a 3-bay East panoramic window overlooking the 5'0" NE Water Tank Court.
      * Mandatory 5'0" open-to-sky NE Underground Water Tank / Borewell Court
        (60 sq ft, x=45..50', y=0..12') open across all 3 storeys.
      * Central East Raj Niwas Verandah (114 sq ft, x=24..33.5', y=12..24') with paired
        fluted-teak Main Double Doors on x=24.0' opening straight into the unified
        Drawing + Living Great Room (469 sq ft, 593 sq ft with Double-Height Dining).
      * Central East Warm Limestone Car Porch (198 sq ft, x=33.5..50', y=12..24') with
        East Pedestrian & Sliding Vehicle gates and sedan disabled by default.
      * Preserved South Core: SW Ground Master Suite (216 sq ft) + 66 sq ft Spa Bath,
        Dining Atrium (124 sq ft), SE Modular Kitchen (132 sq ft, with Car Porch end
        glass window!), Store (35 sq ft), Wash/Utility (35 sq ft), 3' East Gully,
        and South 3-flight clean monolithic white U-Stair (zero South stair windows).
  - First Floor (1,856.00 sq ft outline keeping 5' NE court open-to-sky):
      * Grand NW Master Suite (260 sq ft) + Walk-in Dressing (49.5 sq ft) + Spa Bath
        (94.5 sq ft), pure cupboard-free SW Guest Suite (204 sq ft) + tucked Guest
        En-Suite Bath (57 sq ft), expanded SE Zen Meditation Sanctuary (199.5 sq ft,
        zero wet-over-kitchen), pure rectangular 114 sq ft Double-Height Dining Atrium
        with glass-and-teak gallery & East sky-bridge, and Central East Elevated
        Covered Verandah & Botanical Open Terrace (336.5 sq ft, 2 chairs, no swing).
  - Second Floor: Coastal Executive Computer Studio & TV Lounge (292.5 sq ft),
      Upper Arrival Hall, L-shaped Stair Lobby, 147.25 sq ft raised louvered outdoor
      sunroof, West Shaded Pergola Terrace (317.5 sq ft), and wrap-around rooftop terrace.
"""
from __future__ import annotations

import copy
import math

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

from .custom_plan import regions
from .part2_themes import porch_recess_mm
from .spaces import SPACE_REGISTRY
from .tirumala_7 import (
    FLOOR_H_MM,
    FT,
    HALF_WALL_MM,
    PLINTH_MM,
    PORCH_DROP_MM,
    WALL_MM,
    box_mm,
    local_mm,
    poly_coords_mm,
)

EDITION = 'villa-tirumala-part-2-peacock-central'

PORCH_CUT_VT2_FT = (34.77, 13.70, 50.00, 24.80)
TANK_STEP_NOTCH_VT2_FT = (45.35, 12.70, 48.55, 13.70)
EAST_GULLY_STEP_NOTCH_VT2_FT = (47.15, 24.80, 49.05, 25.75)
SLIDING_GATE_POCKET_VT2_FT = (49.24, 24.80, 49.53, 33.65)
CAR_CENTER_VT2_FT = (42.35, 21.10)

ICU_WEST_SLIDER_SPAN_FT = (7.20, 13.00)       # 5'9.6" on x=24.5' (Home ICU <-> Living Hall)
ICU_WEST_SLIDER_WIDTH_FT = 5.80
ICU_VERANDAH_SLIDER_SPAN_FT = (24.90, 32.10)  # 7'2.4" on y=13.5' (Home ICU <-> Central Verandah wheelchair bay)
ICU_VERANDAH_SLIDER_WIDTH_FT = 7.20
ICU_EAST_WINDOW_SPAN_FT = (2.20, 11.20)       # 9'0" 3-bay panoramic onto 5' NE Water Tank Court
SLIDER_HEIGHT_MM = 2550

ATRIUM_VOID_FT = (20.0, 21.0, 29.5, 33.0)     # 9'6" x 12'0" = 114.0 sf pure rectangle
SUNROOF_VOID_FT = (20.0, 21.0, 29.5, 36.5)    # 9'6" x 15'6" = 147.25 sf outdoor sunroof
STAIR_WELL_FT = (17.0, 33.0, 33.0, 40.0)      # 16'0" x 7'0" = 112.0 sf

FINISHES = {
    'source': 'villa-tirumala-part-2-peacock-central',
    'default_window_theme': 'peacock_blue',
    'walls': {'reference': 'Lake City Whitewash · Peacock Blue Window Themes', 'color': '#f7f5f0', 'coping': '#fbfaf7'},
    'verandah': 'Central East colonnaded Raj Niwas lotus marble inlay, slatted teak soffit, jhoola, 2 minimal chairs & ceramic pots',
    'ne_court': "5'0\" open-to-sky NE underground water tank & borewell garden court",
    'car_porch': 'Warm Limestone (flagstone) 4x4 pavers on Central East car porch & sloped East ramp (car hidden by default)',
    'interiors': '1,200 mm pearl marble in Drawing/Living/Studio, 1,600 mm warm ivory in dining/kitchen/bedrooms, Sage & Cream modular kitchen, boutique Home ICU suite, clean monolithic white stairs',
}


def void_f1_mm() -> Polygon:
    return box_mm(*ATRIUM_VOID_FT)


def void_f2_mm() -> Polygon:
    return box_mm(*SUNROOF_VOID_FT)


def f1_outline_mm() -> Polygon:
    return unary_union([box_mm(0.0, 0.0, 45.0, 13.5), box_mm(0.0, 13.5, 47.0, 40.0)])


def f2_outline_mm() -> Polygon:
    return box_mm(2.0, 2.0, 44.0, 40.0)


def room_kind_map() -> dict[str, str]:
    return {
        # Ground floor (exact 2,000.00 sq ft)
        'caregiver': 'bedroom',
        'drawing_room': 'drawing-room',
        'living_hall': 'living',
        'home_icu': 'care-room',
        'ne_water_tank_court': 'courtyard',
        'caregiver_bath': 'bathroom',
        'master_bath': 'bathroom',
        'verandah': 'veranda',
        'car_porch': 'outer-lobby',
        'master_bedroom': 'bedroom',
        'bedroom_entry': 'inner-lobby',
        'dining_hall': 'dining',
        'kitchen': 'kitchen',
        'stair': 'stair',
        'store': 'store',
        'wash_area': 'utility',
        'east_setback': 'courtyard',
        # First floor
        'u_master_bedroom': 'bedroom',
        'u_en_suite': 'bathroom',
        'u_dressing': 'dress',
        'u_guest_bath': 'bathroom',
        'u_medium_bedroom': 'bedroom',
        'u_stair': 'stair',
        'u_open_to_below': 'void',
        'u_east_bridge': 'inner-lobby',
        'u_study_meditation': 'study',
        'u_family_gallery': 'inner-lobby',
        'u_large_terrace': 'terrace',
        # Second floor
        's_office_tv_hall': 'family',
        's_lobby_passage': 'inner-lobby',
        's_stair_lobby': 'stair',
        's_raised_rooflight': 'void',
        's_sunset_balcony': 'terrace',
        's_open_terrace': 'terrace',
    }


def _space_polygon_mm(sid: str, x0_ft: float, y0_ft: float, x1_ft: float, y1_ft: float) -> Polygon:
    if sid == 'living_hall':
        return unary_union([
            box_mm(19.0, 0.0, 24.5, 13.5),
            box_mm(5.5, 12.0, 8.5, 13.5),
            box_mm(5.5, 13.5, 22.5, 26.0),
        ])
    if sid == 'master_bedroom':
        return unary_union([box_mm(0.0, 30.0, 17.0, 40.0), box_mm(5.5, 26.0, 17.0, 30.0)])
    if sid == 'dining_hall':
        return unary_union([
            box_mm(22.5, 25.0, 35.0, 33.0),
            box_mm(21.0, 26.0, 22.5, 33.0),
            box_mm(33.0, 33.0, 35.0, 35.0),
        ])
    if sid == 'u_open_to_below':
        return void_f1_mm()
    if sid == 'u_family_gallery':
        return unary_union([
            box_mm(20.0, 0.0, 33.0, 21.0),
            box_mm(16.0, 13.0, 20.0, 22.0),
            box_mm(9.5, 22.0, 20.0, 28.0),
            box_mm(17.0, 28.0, 20.0, 33.0),
        ])
    if sid == 'u_large_terrace':
        return unary_union([
            box_mm(33.0, 0.0, 45.0, 13.5),
            box_mm(33.0, 13.5, 47.0, 21.0),
            box_mm(43.5, 21.0, 47.0, 40.0),
        ])
    if sid == 's_stair_lobby':
        return unary_union([box_mm(17.0, 33.0, 20.0, 40.0), box_mm(20.0, 36.5, 29.5, 40.0)])
    if sid == 's_raised_rooflight':
        return void_f2_mm()
    if sid == 's_sunset_balcony':
        return unary_union([box_mm(2.0, 8.0, 10.5, 40.0), box_mm(10.5, 33.0, 17.0, 40.0)])
    if sid == 's_open_terrace':
        occupied = unary_union([
            box_mm(10.5, 8.0, 33.0, 21.0),
            box_mm(10.5, 21.0, 20.0, 33.0),
            box_mm(17.0, 33.0, 20.0, 40.0),
            box_mm(20.0, 36.5, 29.5, 40.0),
            void_f2_mm(),
            box_mm(2.0, 8.0, 10.5, 40.0),
            box_mm(10.5, 33.0, 17.0, 40.0),
        ])
        return f2_outline_mm().difference(occupied)
    return box_mm(x0_ft, y0_ft, x1_ft, y1_ft)


def build_villa_tirumala_part2_plan_reference() -> dict:
    """Authoritative 3-floor coordinate specification for Villa Tirumala Part 2."""
    return {
        'sample_id': 'villa-tirumala-part-2',
        'title': 'Villa Tirumala Part 2',
        'based_on': 'villa-tirumala',
        'inspired_by': ['villa-tirumala', 'tirumala-10', 'bungalow-lake-city'],
        'villa_tirumala_part2_aesthetics': copy.deepcopy(FINISHES),
        'coordinate_system': {
            'plot_width_x_ft': 50.0,
            'plot_depth_y_ft': 40.0,
            'plot_width_x_mm': round(50.0 * FT, 2),
            'plot_depth_y_mm': round(40.0 * FT, 2),
            'floorforge_local_transform': 'X_mm = (40 - y_ft) * 304.8 (+X north), Y_mm = (50 - x_ft) * 304.8 (+Y west)',
        },
        'wall_thickness_mm': {
            'external_mm': int(WALL_MM),
            'internal_mm': int(WALL_MM),
            'parapet_mm': int(WALL_MM),
            'slab_depth_mm': 180,
            'parapet_height_mm': 1050,
            'guard_height_mm': 1080,
        },
        'vertical_alignment': {
            'storeys': 3,
            'plinth_height_mm': int(PLINTH_MM),
            'car_porch_drop_mm': int(PORCH_DROP_MM),
            'floor_to_floor_height_mm': int(FLOOR_H_MM),
            'slab_thickness_mm': 180,
            'clear_room_height_mm': int(FLOOR_H_MM - 180),
            'default_car_visible': False,
            'default_window_theme': 'peacock_blue',
            'ne_water_tank_setback_ft': 5.0,
            'double_height_atrium': {
                'atrium_void_ft': list(ATRIUM_VOID_FT),
                'f1_void_area_sqft': 114.0,
                'f2_skylight_area_sqft': 147.25,
            },
            'stair': {
                'type': 'U-turn 3-flight clean monolithic white stair',
                'well_x_ft': [17.0, 33.0],
                'well_y_ft': [33.0, 40.0],
                'flight_width_ft': 3.5,
                'tread_sequence': [2, 9, 4],
            },
        },
        'floors': {
            'ground': {
                'level': 0,
                'name': 'Ground Floor',
                'rooms': {
                    'caregiver': {'name': 'Caregiver room', 'x_ft': [0.0, 8.5], 'y_ft': [0.0, 12.0], 'area_sqft': 102.0},
                    'drawing_room': {'name': 'Open drawing room', 'x_ft': [8.5, 19.0], 'y_ft': [0.0, 13.5], 'area_sqft': 141.75},
                    'living_hall': {'name': 'Grand open living hall', 'x_ft': [5.5, 24.5], 'y_ft': [0.0, 26.0], 'area_sqft': 291.25},
                    'home_icu': {'name': 'NE boutique home ICU suite', 'x_ft': [24.5, 45.0], 'y_ft': [0.0, 13.5], 'area_sqft': 276.75},
                    'ne_water_tank_court': {'name': 'NE water tank & borewell court (5′)', 'x_ft': [45.0, 50.0], 'y_ft': [0.0, 13.5], 'area_sqft': 67.5},
                    'caregiver_bath': {'name': 'Caregiver bath', 'x_ft': [0.0, 5.5], 'y_ft': [12.0, 18.0], 'area_sqft': 33.0},
                    'master_bath': {'name': 'Ground master spa bath', 'x_ft': [0.0, 5.5], 'y_ft': [18.0, 30.0], 'area_sqft': 66.0},
                    'verandah': {'name': 'Central Raj Niwas verandah', 'x_ft': [22.5, 34.25], 'y_ft': [13.5, 25.0], 'area_sqft': 135.125},
                    'car_porch': {'name': 'Central east car porch (warm limestone)', 'x_ft': [34.25, 50.0], 'y_ft': [13.5, 25.0], 'area_sqft': 181.125},
                    'master_bedroom': {'name': 'SW ground master suite', 'x_ft': [0.0, 17.0], 'y_ft': [26.0, 40.0], 'area_sqft': 216.0},
                    'bedroom_entry': {'name': 'Master foyer', 'x_ft': [17.0, 21.0], 'y_ft': [26.0, 33.0], 'area_sqft': 28.0},
                    'dining_hall': {'name': 'Double-height dining atrium', 'x_ft': [21.0, 35.0], 'y_ft': [25.0, 35.0], 'area_sqft': 114.5},
                    'kitchen': {'name': 'SE modular kitchen', 'x_ft': [35.0, 47.0], 'y_ft': [25.0, 35.0], 'area_sqft': 120.0},
                    'stair': {'name': 'Monolithic white staircase', 'x_ft': [17.0, 33.0], 'y_ft': [33.0, 40.0], 'area_sqft': 112.0},
                    'store': {'name': 'Pantry & store', 'x_ft': [33.0, 40.0], 'y_ft': [35.0, 40.0], 'area_sqft': 35.0},
                    'wash_area': {'name': 'Wash & utility', 'x_ft': [40.0, 47.0], 'y_ft': [35.0, 40.0], 'area_sqft': 35.0},
                    'east_setback': {'name': 'East garden gully (3′)', 'x_ft': [47.0, 50.0], 'y_ft': [25.0, 40.0], 'area_sqft': 45.0},
                },
                'walls_ft': [
                    # Outer house perimeter (flush North y=0.0' + flush West x=0.0' + 5' NE court + 3' East gully)
                    [[0.0, 0.0], [45.0, 0.0]],
                    [[45.0, 0.0], [45.0, 13.5]],
                    [[22.5, 13.5], [45.0, 13.5]],
                    [[22.5, 13.5], [22.5, 25.0]],
                    [[22.5, 25.0], [47.0, 25.0]],
                    [[47.0, 25.0], [47.0, 40.0]],
                    [[0.0, 40.0], [47.0, 40.0]],
                    [[0.0, 0.0], [0.0, 40.0]],
                    # Interior partitions
                    [[8.5, 0.0], [8.5, 12.0]],       # Caregiver / Drawing Room (solid unbroken feature wall!)
                    [[0.0, 12.0], [8.5, 12.0]],      # Caregiver south wall (bath door + living-side entry door!)
                    [[0.0, 18.0], [5.5, 18.0]],      # Caregiver bath / Master bath
                    [[5.5, 12.0], [5.5, 30.0]],      # Straight West wet wall stack
                    [[0.0, 30.0], [5.5, 30.0]],      # Master bath south wall
                    [[24.5, 0.0], [24.5, 13.5]],     # Home ICU west wall (opaque TV wall + glass slider)
                    [[5.5, 26.0], [17.0, 26.0]],     # Master bedroom north TV feature wall
                    [[17.0, 26.0], [17.0, 40.0]],    # Master bedroom / Stair west wall
                    [[33.0, 35.0], [47.0, 35.0]],    # Kitchen south wall
                    [[33.0, 35.0], [33.0, 40.0]],    # Stair / Store wall
                    [[40.0, 35.0], [40.0, 40.0]],    # Store / Wash wall
                ],
                'doors': [
                    {'id': 'caregiver_bath_door', 'wall': 'y=12.0', 'span_ft': [0.50, 3.00], 'type': 'door', 'width_ft': 2.5},
                    {'id': 'caregiver_living_door', 'wall': 'y=12.0', 'span_ft': [5.65, 8.25], 'type': 'door', 'width_ft': 2.6},
                    {'id': 'main_double_doors', 'wall': 'x=22.5', 'span_ft': [17.20, 21.70], 'type': 'double_door', 'width_ft': 4.5},
                    {'id': 'icu_west_slider', 'wall': 'x=24.5', 'span_ft': list(ICU_WEST_SLIDER_SPAN_FT), 'type': 'sliding_glass_door', 'width_ft': ICU_WEST_SLIDER_WIDTH_FT},
                    {'id': 'icu_verandah_slider', 'wall': 'y=13.5', 'span_ft': list(ICU_VERANDAH_SLIDER_SPAN_FT), 'type': 'sliding_glass_door', 'width_ft': ICU_VERANDAH_SLIDER_WIDTH_FT},
                    {'id': 'master_bath_door', 'wall': 'x=5.5', 'span_ft': [26.80, 29.40], 'type': 'door', 'width_ft': 2.6},
                    {'id': 'master_bedroom_door', 'wall': 'x=17.0', 'span_ft': [27.20, 30.60], 'type': 'door', 'width_ft': 3.4},
                    {'id': 'store_door', 'wall': 'y=35.0', 'span_ft': [35.40, 38.20], 'type': 'door', 'width_ft': 2.8},
                    {'id': 'wash_area_door', 'wall': 'y=35.0', 'span_ft': [40.80, 43.60], 'type': 'door', 'width_ft': 2.8},
                    {'id': 'wash_east_door', 'wall': 'x=47.0', 'span_ft': [36.25, 39.00], 'type': 'door', 'width_ft': 2.75},
                ],
                'windows': [
                    # Curated North Colony Road frontage: 2 grand symmetrical feature bays (decluttered!)
                    {'id': 'drawing_north_window', 'wall': 'y=0.0', 'span_ft': [10.40, 17.40], 'width_ft': 7.0},
                    {'id': 'icu_north_window', 'wall': 'y=0.0', 'span_ft': [29.50, 38.00], 'width_ft': 8.5},
                    # Home ICU 3-bay modern panoramic East window overlooking 5' NE Water Tank Court
                    {'id': 'icu_east_window_1', 'wall': 'x=45.0', 'span_ft': list(ICU_EAST_WINDOW_SPAN_FT), 'width_ft': 9.0},
                    # High frosted clerestory blocking car headlights from ICU bed
                    {'id': 'icu_south_clerestory', 'wall': 'y=13.5', 'span_ft': [36.80, 43.20], 'width_ft': 6.4},
                    # Tall French bay pulling Central Verandah daylight into Double-Height Dining Atrium
                    {'id': 'verandah_dining_french_bay', 'wall': 'y=25.0', 'span_ft': [24.60, 32.00], 'width_ft': 7.4},
                    # Kitchen Car Porch end glass window + 2 East gully windows
                    {'id': 'kitchen_porch_window', 'wall': 'y=25.0', 'span_ft': [36.80, 44.80], 'width_ft': 8.0},
                    {'id': 'kitchen_east_window_1', 'wall': 'x=47.0', 'span_ft': [26.00, 29.20], 'width_ft': 3.2},
                    {'id': 'kitchen_east_window_2', 'wall': 'x=47.0', 'span_ft': [31.00, 34.20], 'width_ft': 3.2},
                    # Flush West wet-wall high frosted NBC ventilation windows + expanded Caregiver West + SW Master
                    {'id': 'caregiver_west_window', 'wall': 'x=0.0', 'span_ft': [3.40, 8.00], 'width_ft': 4.6},
                    {'id': 'caregiver_bath_high_window', 'wall': 'x=0.0', 'span_ft': [13.80, 16.40], 'width_ft': 2.6},
                    {'id': 'master_bath_high_window', 'wall': 'x=0.0', 'span_ft': [20.50, 23.50], 'width_ft': 3.0},
                    {'id': 'master_bath_west_window_s', 'wall': 'x=0.0', 'span_ft': [25.50, 28.20], 'width_ft': 2.7},
                    {'id': 'master_west_window', 'wall': 'x=0.0', 'span_ft': [32.00, 38.00], 'width_ft': 6.0},
                    {'id': 'master_south_window', 'wall': 'y=40.0', 'span_ft': [4.00, 11.50], 'width_ft': 7.5},
                ],
            },
            'first': {
                'level': 1,
                'name': 'First Floor',
                'rooms': {
                    'master_bedroom': {'name': 'Grand upper master suite', 'x_ft': [0.0, 20.0], 'y_ft': [0.0, 13.0], 'area_sqft': 260.0},
                    'en_suite': {'name': 'Grand master spa bath', 'x_ft': [0.0, 10.5], 'y_ft': [13.0, 22.0], 'area_sqft': 94.5},
                    'dressing': {'name': 'Walk-in dressing', 'x_ft': [10.5, 16.0], 'y_ft': [13.0, 22.0], 'area_sqft': 49.5},
                    'guest_bath': {'name': 'Guest en-suite spa bath', 'x_ft': [0.0, 9.5], 'y_ft': [22.0, 28.0], 'area_sqft': 57.0},
                    'medium_bedroom': {'name': 'SW guest suite', 'x_ft': [0.0, 17.0], 'y_ft': [28.0, 40.0], 'area_sqft': 204.0},
                    'stair': {'name': 'Staircase', 'x_ft': [17.0, 33.0], 'y_ft': [33.0, 40.0], 'area_sqft': 112.0},
                    'open_to_below': {'name': 'Double-height dining atrium (114 sf)', 'x_ft': [20.0, 29.5], 'y_ft': [21.0, 33.0], 'area_sqft': 114.0},
                    'east_bridge': {'name': 'East sky-gallery', 'x_ft': [29.5, 33.0], 'y_ft': [21.0, 33.0], 'area_sqft': 42.0},
                    'study_meditation': {'name': 'SE meditation sanctuary', 'x_ft': [33.0, 43.5], 'y_ft': [21.0, 40.0], 'area_sqft': 199.5},
                    'family_gallery': {'name': 'Upper family hall & atrium gallery', 'x_ft': [9.5, 33.0], 'y_ft': [0.0, 33.0], 'area_sqft': 387.0},
                    'large_terrace': {'name': 'Central east elevated terrace', 'x_ft': [33.0, 47.0], 'y_ft': [0.0, 40.0], 'area_sqft': 336.5},
                },
                'walls_ft': [
                    [[0.0, 0.0], [33.0, 0.0]],
                    [[33.0, 0.0], [33.0, 40.0]],
                    [[0.0, 40.0], [43.5, 40.0]],
                    [[0.0, 0.0], [0.0, 40.0]],
                    [[33.0, 21.0], [43.5, 21.0]],
                    [[43.5, 21.0], [43.5, 40.0]],
                    [[20.0, 0.0], [20.0, 13.0]],
                    [[0.0, 13.0], [20.0, 13.0]],
                    [[10.5, 13.0], [10.5, 22.0]],
                    [[16.0, 13.0], [16.0, 22.0]],
                    [[0.0, 22.0], [16.0, 22.0]],
                    [[9.5, 22.0], [9.5, 28.0]],
                    [[0.0, 28.0], [17.0, 28.0]],
                    [[17.0, 28.0], [17.0, 40.0]],
                ],
                'doors': [
                    {'id': 'ff_master_door', 'wall': 'x=20.0', 'span_ft': [8.00, 11.25], 'type': 'door', 'width_ft': 3.25},
                    {'id': 'ff_dressing_opening', 'wall': 'y=13.0', 'span_ft': [11.00, 13.90], 'type': 'clear_opening_no_door', 'width_ft': 2.9},
                    {'id': 'ff_ensuite_door', 'wall': 'x=10.5', 'span_ft': [16.20, 19.00], 'type': 'door', 'width_ft': 2.8},
                    {'id': 'ff_guest_bath_door', 'wall': 'y=28.0', 'span_ft': [3.55, 6.05], 'type': 'door', 'width_ft': 2.5},
                    {'id': 'ff_medium_bedroom_door', 'wall': 'y=28.0', 'span_ft': [11.50, 14.70], 'type': 'door', 'width_ft': 3.2},
                    {'id': 'ff_gallery_east_slider', 'wall': 'x=33.0', 'span_ft': [10.00, 18.50], 'type': 'sliding_glass_door', 'width_ft': 8.5},
                    {'id': 'ff_study_door', 'wall': 'x=33.0', 'span_ft': [24.60, 27.85], 'type': 'door', 'width_ft': 3.25},
                    {'id': 'ff_study_north_slider', 'wall': 'y=21.0', 'span_ft': [36.85, 42.65], 'type': 'sliding_glass_door', 'width_ft': 5.8},
                    {'id': 'ff_study_east_slider', 'wall': 'x=43.5', 'span_ft': [24.00, 35.50], 'type': 'sliding_glass_door', 'width_ft': 11.5},
                ],
                'windows': [
                    # Curated F1 North frontage: 2 calm, vertically stacked grand bays (decluttered!)
                    {'id': 'ff_master_north_window', 'wall': 'y=0.0', 'span_ft': [9.80, 17.60], 'width_ft': 7.8},
                    {'id': 'ff_gallery_north_window', 'wall': 'y=0.0', 'span_ft': [24.20, 31.20], 'width_ft': 7.0},
                    {'id': 'ff_gallery_east_window_n', 'wall': 'x=33.0', 'span_ft': [2.50, 7.80], 'width_ft': 5.3},
                    {'id': 'ff_master_west_window', 'wall': 'x=0.0', 'span_ft': [5.80, 11.40], 'width_ft': 5.6},
                    {'id': 'ff_ensuite_west_window_n', 'wall': 'x=0.0', 'span_ft': [14.50, 17.20], 'width_ft': 2.7},
                    {'id': 'ff_ensuite_west_window_s', 'wall': 'x=0.0', 'span_ft': [18.60, 21.20], 'width_ft': 2.6},
                    {'id': 'ff_guest_bath_west_window', 'wall': 'x=0.0', 'span_ft': [23.80, 26.60], 'width_ft': 2.8},
                    {'id': 'ff_medium_west_window', 'wall': 'x=0.0', 'span_ft': [31.50, 37.50], 'width_ft': 6.0},
                    {'id': 'ff_medium_south_window', 'wall': 'y=40.0', 'span_ft': [4.00, 11.50], 'width_ft': 7.5},
                    {'id': 'ff_stair_east_window', 'wall': 'x=33.0', 'span_ft': [34.00, 38.80], 'width_ft': 4.8},
                    {'id': 'ff_study_south_window', 'wall': 'y=40.0', 'span_ft': [35.50, 41.00], 'width_ft': 5.5},
                ],
            },
            'second': {
                'level': 2,
                'name': 'Second Floor',
                'rooms': {
                    'office_tv_hall': {'name': 'Executive office & coastal TV lounge', 'x_ft': [10.5, 33.0], 'y_ft': [8.0, 21.0], 'area_sqft': 292.5},
                    'lobby_passage': {'name': 'Upper arrival hall', 'x_ft': [10.5, 20.0], 'y_ft': [21.0, 33.0], 'area_sqft': 114.0},
                    'stair_lobby': {'name': 'Stair lobby', 'x_ft': [17.0, 29.5], 'y_ft': [33.0, 40.0], 'area_sqft': 54.25},
                    'raised_rooflight': {'name': 'Raised louvered glazed sunroof', 'x_ft': [20.0, 29.5], 'y_ft': [21.0, 36.5], 'area_sqft': 147.25},
                    'sunset_balcony': {'name': 'West shaded pergola sun terrace', 'x_ft': [2.0, 17.0], 'y_ft': [8.0, 40.0], 'area_sqft': 317.5},
                    'open_terrace': {'name': 'North & east rooftop terrace', 'x_ft': [2.0, 44.0], 'y_ft': [2.0, 40.0], 'area_sqft': 670.5},
                },
                'walls_ft': [
                    [[10.5, 8.0], [33.0, 8.0]],
                    [[33.0, 8.0], [33.0, 21.0]],
                    [[10.5, 21.0], [33.0, 21.0]],
                    [[10.5, 8.0], [10.5, 33.0]],
                    [[10.5, 33.0], [17.0, 33.0]],
                    [[20.0, 21.0], [20.0, 36.5]],
                    [[20.0, 36.5], [29.5, 36.5]],
                    [[17.0, 33.0], [17.0, 40.0]],
                    [[17.0, 40.0], [29.5, 40.0]],
                    [[29.5, 36.5], [29.5, 40.0]],
                ],
                'doors': [
                    {'id': 'sf_hall_portal', 'wall': 'y=21.0', 'span_ft': [11.50, 19.20], 'type': 'clear_opening_no_door', 'width_ft': 7.7},
                    {'id': 'sf_hall_west_slider', 'wall': 'x=10.5', 'span_ft': [9.60, 19.40], 'type': 'sliding_glass_door', 'width_ft': 9.8},
                    {'id': 'sf_lobby_west_slider', 'wall': 'x=10.5', 'span_ft': [23.80, 30.80], 'type': 'sliding_glass_door', 'width_ft': 7.0},
                    {'id': 'sf_hall_north_slider', 'wall': 'y=8.0', 'span_ft': [22.00, 30.50], 'type': 'sliding_glass_door', 'width_ft': 8.5},
                ],
                'windows': [
                    {'id': 'sf_hall_north_window', 'wall': 'y=8.0', 'span_ft': [12.50, 19.50], 'width_ft': 7.0},
                    {'id': 'sf_hall_east_window', 'wall': 'x=33.0', 'span_ft': [12.00, 18.80], 'width_ft': 6.8},
                    {'id': 'sf_lobby_atrium_window', 'wall': 'x=20.0', 'span_ft': [24.20, 31.20], 'width_ft': 7.0},
                    {'id': 'sf_stair_east_window', 'wall': 'x=29.5', 'span_ft': [37.00, 39.50], 'width_ft': 2.5},
                ],
            },
        },
    }


def coordinate_levels(b: dict, plan: dict) -> None:
    """Populate Villa Tirumala Part 2's exact 3-floor geometry into building dict `b`."""
    meta = plan.get('tirumalaMeta', {})
    ref = meta.get('planReference') or build_villa_tirumala_part2_plan_reference()

    b['projectId'] = 'villa-tirumala-part-2'
    b['brief']['title'] = 'Villa Tirumala Part 2'
    b['brief']['floor_height_mm'] = int(FLOOR_H_MM)
    b['brief']['plinth_mm'] = int(PLINTH_MM)
    b['brief']['storeys'] = 3
    b['brief']['bedrooms'] = 3
    b['storeys'] = 3
    b['planning']['tirumala7'] = False
    b['planning']['villaTirumala'] = False
    b['planning']['villaAurelia'] = False
    b['planning']['villaTirumalaPart2'] = True
    b['planning']['villaTirumalaPart2Spec'] = {
        'basedOn': 'villa-tirumala',
        'edition': EDITION,
        'defaultCarVisible': False,
        'defaultWindowTheme': 'peacock_blue',
        'neWaterTankSetbackFt': 5.0,
        'centralEastArrivalYFt': [13.5, 25.0],
        'icuWestSlider': {'id': 'icu_west_slider', 'wall': 'x=24.5', 'spanFt': list(ICU_WEST_SLIDER_SPAN_FT), 'widthFt': ICU_WEST_SLIDER_WIDTH_FT},
        'icuVerandahSlider': {'id': 'icu_verandah_slider', 'wall': 'y=13.5', 'spanFt': list(ICU_VERANDAH_SLIDER_SPAN_FT), 'widthFt': ICU_VERANDAH_SLIDER_WIDTH_FT},
    }

    kind_map = room_kind_map()
    spaces: list[dict] = []
    walls: list[dict] = []
    openings: list[dict] = []
    space_polys_by_floor: dict[int, dict[str, Polygon]] = {0: {}, 1: {}, 2: {}}
    outdoor_ids = {'ne_water_tank_court', 'verandah', 'car_porch', 'east_setback', 'u_large_terrace', 's_open_terrace', 's_sunset_balcony'}
    floor_keys = (('ground', 0, 'floor-0', ''), ('first', 1, 'floor-1', 'u_'), ('second', 2, 'floor-2', 's_'))

    for fkey, f_idx, fl_id, prefix in floor_keys:
        for raw_id, r in ref['floors'][fkey]['rooms'].items():
            sid = prefix + raw_id if not raw_id.startswith(prefix) else raw_id
            x0, x1 = float(r['x_ft'][0]), float(r['x_ft'][1])
            y0, y1 = float(r['y_ft'][0]), float(r['y_ft'][1])
            poly = _space_polygon_mm(sid, x0, y0, x1, y1)
            space_polys_by_floor[f_idx][sid] = poly
            kind = kind_map[sid]
            spec = SPACE_REGISTRY[kind]
            is_open_sky = sid in {'ne_water_tank_court', 'east_setback', 'u_large_terrace', 's_open_terrace', 's_sunset_balcony'}
            spaces.append({
                'id': sid,
                'floorId': fl_id,
                'name': r['name'],
                'kind': kind,
                'floor': f_idx,
                'polygon': poly_coords_mm(poly),
                'clear': poly_coords_mm(poly),
                'area_m2': round(poly.area / 1e6, 6),
                'area_sqft': round(poly.area / (FT * FT), 2),
                'enclosed': spec['enclosed'] and sid not in outdoor_ids,
                'roofed': spec['roofed'] and not is_open_sky,
                'walkable': spec['floor'],
                'wet': spec['wet'],
                'drain': sid in {'caregiver_bath', 'master_bath', 'u_en_suite', 'u_guest_bath', 'wash_area', 'ne_water_tank_court'},
                'openToSky': is_open_sky,
                'furnishedBySample': True,
            })

    wall_height = int(FLOOR_H_MM - 150)
    for fkey, f_idx, fl_id, _ in floor_keys:
        by_axis: dict[tuple[str, float], list[tuple[float, float]]] = {}
        for seg in ref['floors'][fkey]['walls_ft']:
            (x0, y0), (x1, y1) = seg[0], seg[1]
            if abs(x0 - x1) < 0.01:
                by_axis.setdefault(('x', round(x0, 2)), []).append((min(y0, y1), max(y0, y1)))
            elif abs(y0 - y1) < 0.01:
                by_axis.setdefault(('y', round(y0, 2)), []).append((min(x0, x1), max(x0, x1)))
        raw_segments = []
        for (ax, val), intervals in sorted(by_axis.items()):
            intervals.sort()
            merged: list[list[float]] = []
            for lo, hi in intervals:
                if merged and lo <= merged[-1][1] + 0.05:
                    merged[-1][1] = max(merged[-1][1], hi)
                else:
                    merged.append([lo, hi])
            for lo, hi in merged:
                raw_segments.append([[val, round(lo, 3)], [val, round(hi, 3)]] if ax == 'x' else [[round(lo, 3), val], [round(hi, 3), val]])

        sp_map = space_polys_by_floor[f_idx]
        for w_idx, (a_ft, b_ft) in enumerate(raw_segments):
            p0, p1 = local_mm(*a_ft), local_mm(*b_ft)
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
                or any(c in (0.0, 45.0, 47.0) for c in (a_ft[0], b_ft[0]))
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

    opening_connects_override = {
        'caregiver_bath_door': (['caregiver_bath', 'caregiver'], 'caregiver'),
        'caregiver_living_door': (['caregiver', 'living_hall'], 'caregiver'),
        'main_double_doors': (['verandah', 'living_hall'], 'living_hall'),
        'icu_west_slider': (['home_icu', 'living_hall'], None),
        'icu_verandah_slider': (['home_icu', 'verandah'], None),
        'master_bath_door': (['master_bath', 'master_bedroom'], 'master_bath'),
        'master_bedroom_door': (['master_bedroom', 'bedroom_entry'], 'master_bedroom'),
        'store_door': (['store', 'kitchen'], 'store'),
        'wash_area_door': (['wash_area', 'kitchen'], 'wash_area'),
        'wash_east_door': (['wash_area', 'east_setback'], 'wash_area'),
        'drawing_north_window': (['drawing_room', 'outside'], None),
        'icu_north_window': (['home_icu', 'outside'], None),
        'icu_east_window_1': (['home_icu', 'ne_water_tank_court'], None),
        'icu_south_clerestory': (['home_icu', 'car_porch'], None),
        'verandah_dining_french_bay': (['dining_hall', 'verandah'], None),
        'kitchen_porch_window': (['kitchen', 'car_porch'], None),
        'kitchen_east_window_1': (['kitchen', 'east_setback'], None),
        'kitchen_east_window_2': (['kitchen', 'east_setback'], None),
        'caregiver_west_window': (['caregiver', 'outside'], None),
        'caregiver_bath_high_window': (['caregiver_bath', 'outside'], None),
        'master_bath_high_window': (['master_bath', 'outside'], None),
        'master_bath_west_window_s': (['master_bath', 'outside'], None),
        'master_west_window': (['master_bedroom', 'outside'], None),
        'master_south_window': (['master_bedroom', 'outside'], None),
        # First floor
        'ff_master_door': (['u_master_bedroom', 'u_family_gallery'], 'u_master_bedroom'),
        'ff_dressing_opening': (['u_master_bedroom', 'u_dressing'], None),
        'ff_ensuite_door': (['u_en_suite', 'u_dressing'], 'u_en_suite'),
        'ff_guest_bath_door': (['u_guest_bath', 'u_medium_bedroom'], 'u_guest_bath'),
        'ff_medium_bedroom_door': (['u_medium_bedroom', 'u_family_gallery'], 'u_medium_bedroom'),
        'ff_gallery_east_slider': (['u_family_gallery', 'u_large_terrace'], None),
        'ff_study_door': (['u_study_meditation', 'u_east_bridge'], 'u_study_meditation'),
        'ff_study_north_slider': (['u_study_meditation', 'u_large_terrace'], None),
        'ff_study_east_slider': (['u_study_meditation', 'u_large_terrace'], None),
        'ff_master_north_window': (['u_master_bedroom', 'outside'], None),
        'ff_master_west_window': (['u_master_bedroom', 'outside'], None),
        'ff_ensuite_west_window_n': (['u_en_suite', 'outside'], None),
        'ff_ensuite_west_window_s': (['u_en_suite', 'outside'], None),
        'ff_guest_bath_west_window': (['u_guest_bath', 'outside'], None),
        'ff_medium_west_window': (['u_medium_bedroom', 'outside'], None),
        'ff_medium_south_window': (['u_medium_bedroom', 'outside'], None),
        'ff_gallery_north_window': (['u_family_gallery', 'outside'], None),
        'ff_gallery_east_window_n': (['u_family_gallery', 'u_large_terrace'], None),
        'ff_study_south_window': (['u_study_meditation', 'outside'], None),
        'ff_stair_east_window': (['u_stair', 'u_study_meditation'], None),
        # Second floor
        'sf_hall_portal': (['s_office_tv_hall', 's_lobby_passage'], None),
        'sf_hall_west_slider': (['s_office_tv_hall', 's_sunset_balcony'], None),
        'sf_lobby_west_slider': (['s_lobby_passage', 's_sunset_balcony'], None),
        'sf_hall_north_slider': (['s_office_tv_hall', 's_open_terrace'], None),
        'sf_hall_north_window': (['s_office_tv_hall', 's_open_terrace'], None),
        'sf_hall_east_window': (['s_office_tv_hall', 's_open_terrace'], None),
        'sf_lobby_atrium_window': (['s_lobby_passage', 's_raised_rooflight'], None),
        'sf_stair_east_window': (['s_stair_lobby', 's_open_terrace'], None),
    }

    for fkey, f_idx, _, _ in floor_keys:
        f_walls = [w for w in walls if w['floor'] == f_idx]
        raw_openings = []
        for d in ref['floors'][fkey].get('doors', []):
            otype = d.get('type', 'door')
            kind = (
                'entry' if d['id'] == 'main_double_doors'
                else 'glazed' if otype == 'sliding_glass_door'
                else 'cased' if otype == 'clear_opening_no_door'
                else 'door'
            )
            raw_openings.append({**d, 'kind': kind, 'double_leaf': otype == 'double_door', 'sliding': otype == 'sliding_glass_door'})
        for w_item in ref['floors'][fkey].get('windows', []):
            raw_openings.append({**w_item, 'kind': 'window', 'fixed': 'atrium' in w_item['id']})

        for o in raw_openings:
            oid = o['id']
            w_axis, w_val_str = o['wall'].split('=')
            w_val = float(w_val_str)
            s0, s1 = float(o['span_ft'][0]), float(o['span_ft'][1])
            a_ft, b_ft = ([s0, w_val], [s1, w_val]) if w_axis == 'y' else ([w_val, s0], [w_val, s1])
            p0, p1 = local_mm(*a_ft), local_mm(*b_ft)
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
            offset = round(max(20.0, w_line.project(Point(span_start))), 2)
            width = round(span_line.length, 2)
            if offset + width > w_line.length - 20.0:
                offset = max(10.0, round(w_line.length - width - 20.0, 2))
            kind = o['kind']
            connects, swing = opening_connects_override.get(oid, ([host['rooms'][0], 'outside'], host['rooms'][0]))
            if len(connects) == 1:
                connects = [connects[0], 'outside']

            if kind == 'window':
                if any(k in oid for k in ('high_window', 'bath', 'clerestory')):
                    sill, height = 1650, 750
                elif oid in ('ff_stair_east_window', 'sf_stair_east_window'):
                    sill, height = 550, 1950
                elif oid == 'icu_east_window_1':
                    sill, height = 550, 2000
                elif 'kitchen_porch' in oid:
                    sill, height = 1000, 1450
                elif 'kitchen' in oid:
                    sill, height = 1000, 1350
                elif oid == 'verandah_dining_french_bay':
                    sill, height = 150, 2350
                elif 'north_window' in oid or 'east_window' in oid:
                    sill, height = 650, 1850
                else:
                    sill, height = 750, 1650
            elif kind == 'glazed':
                sill, height = 0, SLIDER_HEIGHT_MM
            elif kind == 'entry':
                sill, height = 0, 2400
            elif kind == 'cased':
                sill, height = 0, 2500
            else:
                sill, height = 0, 2150

            rec = {
                'id': oid,
                'floor': f_idx,
                'wall_id': host['id'],
                'kind': kind,
                'offset': offset,
                'width': width,
                'sill': sill,
                'height': height,
                'connects': list(connects),
                'swing': swing if kind in ('door', 'entry') else None,
                'hinge': 'start',
                'a_ft': a_ft,
                'b_ft': b_ft,
                'wall_ref': o['wall'],
                'span_ft': [s0, s1],
                'nominal_width_ft': float(o.get('width_ft', round(abs(s1 - s0), 2))),
            }
            if o.get('sliding') or kind == 'glazed':
                rec.update(sliding=True, slidingPanels=2 if oid == 'sf_lobby_west_slider' else 3, transparent=True)
            if oid in ('sf_hall_north_window', 'sf_hall_east_window'):
                rec['style'] = 'coastal-picture-window'
            if oid == 'icu_east_window_1':
                rec['style'] = 'modern-panoramic'
            if oid in ('ff_stair_east_window', 'sf_stair_east_window'):
                rec['style'] = 'stair-east-luxury'
            if o.get('double_leaf'):
                rec['doubleLeaf'] = True
            if o.get('fixed'):
                rec['fixed'] = True
            openings.append(rec)

    # 3-flight clean monolithic white U-stair (x=17..33', y=33..40', 18 risers)
    stair_box = box_mm(*STAIR_WELL_FT)
    def _stair_flights(f_idx: int) -> list[dict]:
        rects = []
        if f_idx < 2:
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
        s_box = box_mm(17.0, 33.0, 29.5, 40.0) if f_idx == 2 else stair_box
        bx0, by0, bx1, by1 = s_box.bounds
        stairs.append({
            'id': f'stair-{f_idx}',
            'shape': 'three-flight-c-stair',
            'linkId': 'main-stair',
            'roomId': room_id,
            'floor': f_idx,
            'to_floor': next_f,
            'x': bx0,
            'y': by0,
            'width': round(bx1 - bx0, 2),
            'depth': round(by1 - by0, 2),
            'flight_width': round(3.5 * FT, 2),
            'well': 0,
            'landing_mm': round(3.5 * FT, 2),
            'riser_count': 18,
            'riser_mm': round(float(FLOOR_H_MM) / 18.0, 2),
            'tread_mm': 304.8,
            'headroom_mm': 2550.0,
            'tread_sequence': [2, 9, 4],
            'direction': 'east-south-west-north',
            'flights': _stair_flights(f_idx),
        })

    void_f1, void_f2 = void_f1_mm(), void_f2_mm()
    plate0_outline = box_mm(0.0, 0.0, 50.0, 40.0)
    plate1_outline = f1_outline_mm()
    plate2_outline = f2_outline_mm()
    stair_well_f1 = box_mm(*STAIR_WELL_FT)
    stair_well_f2 = unary_union([box_mm(17.0, 33.0, 20.0, 40.0), box_mm(20.0, 36.5, 29.5, 40.0)])
    porch_cut_mm = porch_recess_mm(
        porch_cut_ft=PORCH_CUT_VT2_FT,
        tank_step_notch_ft=TANK_STEP_NOTCH_VT2_FT,
        east_gully_step_notch_ft=EAST_GULLY_STEP_NOTCH_VT2_FT,
        sliding_gate_pocket_ft=SLIDING_GATE_POCKET_VT2_FT,
    )
    plates = [
        {'id': 'plate-floor-0', 'floor': 0, 'floorId': 'floor-0', 'outline': regions(plate0_outline),
         'regions': regions(plate0_outline.difference(porch_cut_mm.buffer(5.0, join_style=2))),
         'openings': [{'id': 'car-porch-step-down', 'regions': regions(porch_cut_mm)}]},
        {'id': 'plate-floor-1', 'floor': 1, 'floorId': 'floor-1', 'outline': regions(plate1_outline),
         'regions': regions(plate1_outline.difference(unary_union([void_f1, stair_well_f1]))),
         'openings': [{'id': 'u-void-opening', 'regions': regions(void_f1)},
                      {'id': 'main-stair-void-1', 'stairId': 'main-stair', 'regions': regions(stair_well_f1)}]},
        {'id': 'plate-floor-2', 'floor': 2, 'floorId': 'floor-2', 'outline': regions(plate2_outline),
         'regions': regions(plate2_outline.difference(unary_union([void_f2, stair_well_f2]))),
         'openings': [{'id': 's-rooflight-opening', 'regions': regions(void_f2)},
                      {'id': 'main-stair-void-2', 'stairId': 'main-stair', 'regions': regions(stair_well_f2)}]},
    ]

    g_open = unary_union([box_mm(45.0, 0.0, 50.0, 13.5), box_mm(47.0, 25.0, 50.0, 40.0)])
    roof0_cov = plate0_outline.difference(unary_union([g_open, void_f1, stair_well_f1]))
    u_enc = unary_union([space_polys_by_floor[1][s] for s in space_polys_by_floor[1] if s not in ('u_large_terrace', 'u_open_to_below')]).difference(void_f2)
    roof1_cov = u_enc.difference(unary_union([void_f2, stair_well_f2]))
    roof2_cov = unary_union([space_polys_by_floor[2][s] for s in ('s_office_tv_hall', 's_lobby_passage', 's_stair_lobby')])
    roofs = [
        {'id': 'roof-floor-0', 'floor': 0, 'regions': regions(roof0_cov.difference(plate1_outline)), 'ceiling': regions(roof0_cov)},
        {'id': 'roof-floor-1', 'floor': 1, 'regions': regions(roof1_cov.difference(plate2_outline)), 'ceiling': regions(roof1_cov)},
        {'id': 'roof-floor-2', 'floor': 2, 'regions': regions(roof2_cov), 'ceiling': regions(roof2_cov), 'rooflight': regions(void_f2)},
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
        for tag, pa, pb in (
            ('west-atrium', (20.0, 33.0), (20.0, 21.0)),
            ('north-atrium', (20.0, 21.0), (29.5, 21.0)),
            ('east-atrium', (29.5, 21.0), (29.5, 33.0)),
        )
    ]

    b.update(
        spaces=spaces,
        walls=walls,
        openings=openings,
        stairs=stairs,
        floor_plates=plates,
        roofs=roofs,
        guards=guards,
        footprint=regions(plate0_outline)[0]['polygon'],
        footprint_holes=[],
        levels=[
            {'id': 'floor-0', 'index': 0, 'elevation_mm': 0, 'height_mm': int(FLOOR_H_MM)},
            {'id': 'floor-1', 'index': 1, 'elevation_mm': int(FLOOR_H_MM), 'height_mm': int(FLOOR_H_MM)},
            {'id': 'floor-2', 'index': 2, 'elevation_mm': int(2 * FLOOR_H_MM), 'height_mm': int(FLOOR_H_MM)},
        ],
    )


def compile_villa_tirumala_part2_plan(intent: dict) -> dict:
    """Entry point called from `floorforge.custom_plan.compile_custom_plan`."""
    from shapely.geometry import box as shp_box
    from .custom_plan import SCHEMA, normalize
    v = intent['values']
    plan = normalize(intent['customPlan'], v['storeys'])
    meta = plan.get('tirumalaMeta', {})
    b = {
        'schema': 'floorforge.building/0.4',
        'units': 'mm',
        'up': 'Z',
        'id': 'villa-tirumala-part-2',
        'projectId': 'villa-tirumala-part-2',
        'brief': v,
        'storeys': v['storeys'],
        'planning': {
            'method': 'authoritative custom plan',
            'custom': True,
            'schema': SCHEMA,
            'dimensions': 'exact clear space in mm',
            'projectId': 'villa-tirumala-part-2',
            'villaTirumalaPart2': True,
            'designEdition': EDITION,
            'colonyContext': 'tirumala-colony',
            'colony': meta.get('colony'),
            'colonyMaterials': meta.get('colonyMaterials'),
            'eastGates': meta.get('eastGates', []),
        },
        'footprint': [],
        'footprint_holes': [],
        'plot': regions(shp_box(-v['left_mm'], -v['front_mm'], v['width_mm'] - v['left_mm'], v['depth_mm'] - v['front_mm']))[0]['polygon'],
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
    b['planning'].pop('tirumalaMeta', None)
    sequence = meta.get('roomOrder', [])
    if sequence:
        order = {key: i for i, key in enumerate(sequence)}
        b['spaces'].sort(key=lambda s: (s['floor'], order.get(s['id'], len(order))))
    return b
