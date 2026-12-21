"""Villa Aurelia Part 2: 3-Floor Architectural Plan Compiler (50' x 40' NE Corner Plot).

Built directly on top of Villa Aurelia with Grand Central East Arrival, Open-to-Sky NW/West
Garden Gullies, Minimalist Luxury Interiors & Monsoon Blue window theme:
  - NO Home ICU / NO Caregiver room — serene, uncluttered luxury family residence!
  - Ground Floor (exact 2,000.00 sq ft partition):
      * Open-to-sky Half-North Garden Gully (`x=0..25', y=0..3'`, 75.0 sf — mid to West end!)
        wrapping seamlessly into the continuous 3'0" West Garden Gully (`x=0..3', y=3..40'`,
        111.0 sf), pulling daylight & cross-breeze into every West & NW room across all 3 storeys.
      * Mandatory 5'0" open-to-sky NE Underground Water Tank / Borewell Court (57.5 sf,
        x=45..50', y=0..11.5') open across all 3 storeys + 3'0" SE East Garden Gully (45.0 sf).
      * GRAND Central East Raj Niwas Verandah (172.125 sf, 12'9" x 13'6", x=21.5..34.25',
        y=11.5..25.0') with 4x4 lotus pietra-dura marble carpet, slatted teak soffit, hanging
        brass pavilion lantern, carved stone & brass lotus urli bowl, hanging jhoola at porch edge,
        2 minimal lounge chairs, and vibrant ceramic planters around an unobstructed central court.
      * Central East Warm Limestone Car Porch (212.625 sf, x=34.25..50', y=11.5..25.0') with
        4'0" East Pedestrian Gate, 8'6" Sliding Vehicle Gate, and sedan hidden by default.
      * NE Formal Drawing Room (230.0 sf, x=25..45', y=0..11.5') with interactive 3-panel glass
        sliders onto Grand Verandah (`drawing_verandah_slider`) AND Grand Living (`drawing_west_slider`).
      * Grand Open Living Hall (362.5 sf) opening via a 4'6" boulevard straight into the 130.5 sf
        Double-Height Dining Atrium, Sacred Carved Makrana Pooja Mandir (22.5 sf), and spacious
        SE Modular Kitchen (115.0 sf, with Car Porch end glass window & wide 5'+ working aisle).
      * SW Palatial Ground Master Suite (210.0 sf, 14' x 15') + 52.25 sf Spa Bath + 22.0 sf Powder
        Room + South 16' x 7' clean monolithic white 18-riser U-Stair (ZERO South stair windows).
  - First Floor (1,671.00 sq ft outline keeping ALL 4 perimeter gullies/courts open-to-sky!):
      * Grand NW Master Suite (195.5 sf) + Walk-in Dressing (40.0 sf) + Grand Spa Bath (68.0 sf),
        cupboard-free SW Guest Suite (168.0 sf) + tucked Guest Bath (41.25 sf), SE Zen Meditation
        Sanctuary (199.5 sf), 114.0 sf pure rectangular Double-Height Dining Atrium + East
        Sky-Gallery, 353.25 sf Upper Family Hall & Gallery, and 337.5 sf Central East Elevated
        Covered Terrace with crisp whitewashed & warm Burma-teak coastal pergola.
  - Second Floor (1,517.00 sq ft outline aligned inside x>=3', y>=3' gullies):
      * Coastal Executive Computer Studio & TV Lounge (292.5 sf), Upper Arrival Hall (114.0 sf),
        L-shaped Stair Lobby (54.25 sf), 147.25 sf raised louvered outdoor sunroof, West Shaded
        Pergola Terrace (285.5 sf), and wrap-around rooftop terrace (623.5 sf).
"""
from __future__ import annotations

import copy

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

EDITION = 'villa-aurelia-part-2-monsoon-grand-central'

PORCH_CUT_VA2_FT = (34.77, 11.70, 50.00, 24.80)
TANK_STEP_NOTCH_VA2_FT = (45.35, 10.70, 48.55, 11.70)
EAST_GULLY_STEP_NOTCH_VA2_FT = (47.15, 24.80, 49.05, 25.75)
SLIDING_GATE_POCKET_VA2_FT = (49.24, 24.80, 49.53, 33.65)
CAR_CENTER_VA2_FT = (42.35, 20.85)

DRAWING_WEST_SLIDER_SPAN_FT = (4.00, 10.80)        # 6'9.6" on x=25.0' (Drawing <-> Grand Living)
DRAWING_WEST_SLIDER_WIDTH_FT = 6.80
DRAWING_VERANDAH_SLIDER_SPAN_FT = (25.80, 33.20)   # 7'4.8" on y=11.5' (Drawing <-> Grand Central Verandah)
DRAWING_VERANDAH_SLIDER_WIDTH_FT = 7.40
DRAWING_EAST_WINDOW_SPAN_FT = (1.80, 9.80)         # 8'0" 3-bay panoramic onto 5' NE Water Tank Court
SLIDER_HEIGHT_MM = 2550

ATRIUM_VOID_FT = (20.0, 21.0, 29.5, 33.0)          # 9'6" x 12'0" = 114.0 sf pure rectangle
SUNROOF_VOID_FT = (20.0, 21.0, 29.5, 36.5)         # 9'6" x 15'6" = 147.25 sf outdoor sunroof
STAIR_WELL_FT = (17.0, 33.0, 33.0, 40.0)           # 16'0" x 7'0" = 112.0 sf (18 risers)

FINISHES = {
    'source': 'villa-aurelia-part-2-monsoon-grand-central',
    'default_window_theme': 'monsoon_blue',
    'walls': {'reference': 'Lake City Whitewash · Monsoon Blue Window Themes', 'color': '#f7f5f0', 'coping': '#fbfaf7'},
    'verandah': 'Grand 172 sq ft Central East Raj Niwas Verandah with 4x4 lotus pietra-dura marble inlay, slatted teak soffit, brass pavilion lantern, stone-and-brass urli water bowl, jhoola, 2 minimal chairs & vibrant ceramic planters',
    'gullies': "Open-to-sky 3'0\" Half-North Garden Gully (mid to West end), continuous 3'0\" West Garden Gully, mandatory 5'0\" NE Water Tank Court, and 3'0\" SE East Gully",
    'car_porch': 'Warm Limestone (flagstone) 4x4 pavers on Central East car porch & sloped East ramp (car hidden by default)',
    'interiors': 'Minimalist high-craft interiors: 1,200 mm pearl marble in Grand Living/Drawing/Studio, 1,600 mm warm ivory elsewhere, carved Makrana Pooja Mandir, uncluttered Sage & Cream modular kitchen, clean monolithic white stairs',
}


def void_f1_mm() -> Polygon:
    return box_mm(*ATRIUM_VOID_FT)


def void_f2_mm() -> Polygon:
    return box_mm(*SUNROOF_VOID_FT)


def f1_outline_mm() -> Polygon:
    """F1 footprint keeping NW half-gully, full West gully, 5' NE court, and 3' SE gully open-to-sky."""
    return unary_union([
        box_mm(3.0, 3.0, 25.0, 40.0),
        box_mm(25.0, 0.0, 45.0, 11.5),
        box_mm(25.0, 11.5, 47.0, 40.0),
    ])


def f2_outline_mm() -> Polygon:
    """F2 footprint cleanly aligned inside x>=3' West gully and y>=3' North-West gully."""
    return box_mm(3.0, 3.0, 44.0, 40.0)


def room_kind_map() -> dict[str, str]:
    return {
        # Ground floor (exact 2,000.00 sq ft)
        'north_west_gully': 'courtyard',
        'west_gully': 'courtyard',
        'living_hall': 'living',
        'drawing_room': 'drawing-room',
        'ne_water_tank_court': 'courtyard',
        'powder_room': 'powder-room',
        'master_bath': 'bathroom',
        'verandah': 'veranda',
        'car_porch': 'outer-lobby',
        'master_bedroom': 'bedroom',
        'dining_hall': 'dining',
        'pooja_room': 'pooja',
        'stair': 'stair',
        'kitchen': 'kitchen',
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
        return unary_union([box_mm(3.0, 3.0, 25.0, 11.5), box_mm(8.5, 11.5, 21.5, 25.0)])
    if sid == 'verandah':
        return unary_union([
            box_mm(21.5, 16.0, 34.25, 25.0),
            box_mm(25.5, 11.5, 34.25, 16.0),
        ])
    if sid == 'dining_hall':
        return unary_union([
            box_mm(17.0, 25.0, 33.5, 33.0),
            box_mm(33.0, 33.0, 33.5, 35.0),
        ])
    if sid == 'u_open_to_below':
        return void_f1_mm()
    if sid == 'u_family_gallery':
        return unary_union([
            box_mm(20.0, 3.0, 25.0, 21.0),
            box_mm(25.0, 0.0, 33.0, 21.0),
            box_mm(16.5, 14.5, 20.0, 22.5),
            box_mm(10.5, 22.5, 20.0, 28.0),
            box_mm(17.0, 28.0, 20.0, 33.0),
        ])
    if sid == 'u_large_terrace':
        return unary_union([
            box_mm(33.0, 0.0, 45.0, 11.5),
            box_mm(33.0, 11.5, 47.0, 21.0),
            box_mm(43.5, 21.0, 47.0, 40.0),
        ])
    if sid == 's_stair_lobby':
        return unary_union([box_mm(17.0, 33.0, 20.0, 40.0), box_mm(20.0, 36.5, 29.5, 40.0)])
    if sid == 's_raised_rooflight':
        return void_f2_mm()
    if sid == 's_sunset_balcony':
        return unary_union([box_mm(3.0, 8.0, 10.5, 40.0), box_mm(10.5, 33.0, 17.0, 40.0)])
    if sid == 's_open_terrace':
        occupied = unary_union([
            box_mm(10.5, 8.0, 33.0, 21.0),
            box_mm(10.5, 21.0, 20.0, 33.0),
            box_mm(17.0, 33.0, 20.0, 40.0),
            box_mm(20.0, 36.5, 29.5, 40.0),
            void_f2_mm(),
            box_mm(3.0, 8.0, 10.5, 40.0),
            box_mm(10.5, 33.0, 17.0, 40.0),
        ])
        return f2_outline_mm().difference(occupied)
    return box_mm(x0_ft, y0_ft, x1_ft, y1_ft)


def build_villa_aurelia_part2_plan_reference() -> dict:
    """Authoritative 3-floor coordinate specification for Villa Aurelia Part 2."""
    return {
        'sample_id': 'villa-aurelia-part-2',
        'title': 'Villa Aurelia Part 2',
        'based_on': 'villa-aurelia',
        'inspired_by': ['villa-aurelia', 'tirumala-10', 'bungalow-lake-city'],
        'villa_aurelia_part2_aesthetics': copy.deepcopy(FINISHES),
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
            'default_window_theme': 'monsoon_blue',
            'ne_water_tank_setback_ft': 5.0,
            'north_west_gully_ft': [0.0, 25.0, 3.0],
            'west_gully_width_ft': 3.0,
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
                    'north_west_gully': {'name': 'North-west garden gully (3′)', 'x_ft': [0.0, 25.0], 'y_ft': [0.0, 3.0], 'area_sqft': 75.0},
                    'west_gully': {'name': 'West garden gully (3′)', 'x_ft': [0.0, 3.0], 'y_ft': [3.0, 40.0], 'area_sqft': 111.0},
                    'living_hall': {'name': 'Grand open living hall', 'x_ft': [3.0, 25.0], 'y_ft': [3.0, 25.0], 'area_sqft': 362.5},
                    'drawing_room': {'name': 'NE formal drawing room', 'x_ft': [25.0, 45.0], 'y_ft': [0.0, 11.5], 'area_sqft': 230.0},
                    'ne_water_tank_court': {'name': 'NE water tank & borewell court (5′)', 'x_ft': [45.0, 50.0], 'y_ft': [0.0, 11.5], 'area_sqft': 57.5},
                    'powder_room': {'name': 'Guest powder room', 'x_ft': [3.0, 8.5], 'y_ft': [11.5, 15.5], 'area_sqft': 22.0},
                    'master_bath': {'name': 'Ground master spa bath', 'x_ft': [3.0, 8.5], 'y_ft': [15.5, 25.0], 'area_sqft': 52.25},
                    'pooja_room': {'name': 'Sacred Pooja mandir', 'x_ft': [21.5, 25.5], 'y_ft': [11.5, 16.0], 'area_sqft': 18.0},
                    'verandah': {'name': 'Grand central Raj Niwas verandah', 'x_ft': [21.5, 34.25], 'y_ft': [11.5, 25.0], 'area_sqft': 154.125},
                    'car_porch': {'name': 'Central east car porch (warm limestone)', 'x_ft': [34.25, 50.0], 'y_ft': [11.5, 25.0], 'area_sqft': 212.625},
                    'master_bedroom': {'name': 'SW palatial master suite', 'x_ft': [3.0, 17.0], 'y_ft': [25.0, 40.0], 'area_sqft': 210.0},
                    'dining_hall': {'name': 'Double-height dining atrium', 'x_ft': [17.0, 33.5], 'y_ft': [25.0, 35.0], 'area_sqft': 133.0},
                    'stair': {'name': 'Monolithic white staircase', 'x_ft': [17.0, 33.0], 'y_ft': [33.0, 40.0], 'area_sqft': 112.0},
                    'kitchen': {'name': 'SE modular kitchen', 'x_ft': [33.5, 47.0], 'y_ft': [25.0, 35.0], 'area_sqft': 135.0},
                    'store': {'name': 'Pantry & store', 'x_ft': [33.0, 40.0], 'y_ft': [35.0, 40.0], 'area_sqft': 35.0},
                    'wash_area': {'name': 'Wash & utility', 'x_ft': [40.0, 47.0], 'y_ft': [35.0, 40.0], 'area_sqft': 35.0},
                    'east_setback': {'name': 'East garden gully (3′)', 'x_ft': [47.0, 50.0], 'y_ft': [25.0, 40.0], 'area_sqft': 45.0},
                },
                'walls_ft': [
                    # Outer house envelope (inset 3' on West and NW half-North, flush NE North, 5' NE court, 3' SE gully!)
                    [[3.0, 3.0], [25.0, 3.0]],         # NW half-North wall facing North-West Garden Gully
                    [[25.0, 0.0], [25.0, 11.5]],       # Mid-North step + Living <-> Drawing Room slider wall
                    [[25.0, 0.0], [45.0, 0.0]],        # NE Drawing North wall flush to North Colony Road
                    [[45.0, 0.0], [45.0, 11.5]],       # Drawing East wall facing 5' NE Water Tank Court
                    [[21.5, 11.5], [45.0, 11.5]],      # Drawing South wall / Grand Verandah North wall
                    [[21.5, 11.5], [21.5, 25.0]],      # Sacred Pooja Mandir + Grand Verandah West wall (Pooja + Main Double Doors!)
                    [[25.5, 11.5], [25.5, 16.0]],      # Sacred Pooja Mandir East wall facing Grand Verandah
                    [[21.5, 16.0], [25.5, 16.0]],      # Sacred Pooja Mandir South wall facing Grand Verandah
                    [[21.5, 25.0], [47.0, 25.0]],      # Grand Verandah / Car Porch South wall (Expanded Dining + Kitchen!)
                    [[47.0, 25.0], [47.0, 40.0]],      # SE East wall facing 3' East Gully
                    [[3.0, 40.0], [47.0, 40.0]],       # South boundary wall
                    [[3.0, 3.0], [3.0, 40.0]],         # Continuous West house wall facing 3' West Garden Gully
                    # Interior partitions
                    [[3.0, 11.5], [8.5, 11.5]],        # Powder north wall
                    [[3.0, 15.5], [8.5, 15.5]],        # Powder / Master spa bath
                    [[8.5, 11.5], [8.5, 25.0]],        # Straight West wet-stack wall
                    [[3.0, 25.0], [17.0, 25.0]],       # Master north 8'6" TV feature wall (with 4'6" open Living->Dining!)
                    [[17.0, 25.0], [17.0, 40.0]],      # Straight structural Master east / Stair west wall
                    [[33.0, 35.0], [47.0, 35.0]],      # Kitchen south wall
                    [[33.0, 35.0], [33.0, 40.0]],      # Stair / Store wall
                    [[40.0, 35.0], [40.0, 40.0]],      # Store / Wash wall
                ],
                'doors': [
                    {'id': 'main_double_doors', 'wall': 'x=21.5', 'span_ft': [16.60, 21.10], 'type': 'double_door', 'width_ft': 4.5},
                    {'id': 'drawing_west_slider', 'wall': 'x=25.0', 'span_ft': list(DRAWING_WEST_SLIDER_SPAN_FT), 'type': 'sliding_glass_door', 'width_ft': DRAWING_WEST_SLIDER_WIDTH_FT},
                    {'id': 'drawing_verandah_slider', 'wall': 'y=11.5', 'span_ft': list(DRAWING_VERANDAH_SLIDER_SPAN_FT), 'type': 'sliding_glass_door', 'width_ft': DRAWING_VERANDAH_SLIDER_WIDTH_FT},
                    {'id': 'pooja_door', 'wall': 'x=21.5', 'span_ft': [12.10, 15.40], 'type': 'double_door', 'width_ft': 3.3},
                    {'id': 'powder_room_door', 'wall': 'x=8.5', 'span_ft': [12.30, 14.70], 'type': 'door', 'width_ft': 2.4},
                    {'id': 'master_bath_door', 'wall': 'y=25.0', 'span_ft': [4.30, 6.90], 'type': 'door', 'width_ft': 2.6},
                    {'id': 'master_bedroom_door', 'wall': 'x=17.0', 'span_ft': [26.20, 29.50], 'type': 'door', 'width_ft': 3.3},
                    {'id': 'store_door', 'wall': 'y=35.0', 'span_ft': [35.75, 38.25], 'type': 'door', 'width_ft': 2.5},
                    {'id': 'wash_area_door', 'wall': 'y=35.0', 'span_ft': [41.20, 43.90], 'type': 'door', 'width_ft': 2.7},
                    {'id': 'wash_east_door', 'wall': 'x=47.0', 'span_ft': [36.25, 39.00], 'type': 'door', 'width_ft': 2.75},
                ],
                'windows': [
                    # Curated North elevation: ONLY 2 grand balanced bays (1 overlooking NW gully, 1 flush NE Drawing!)
                    {'id': 'living_north_window', 'wall': 'y=3.0', 'span_ft': [10.00, 19.00], 'width_ft': 9.0},
                    {'id': 'drawing_north_window', 'wall': 'y=0.0', 'span_ft': [30.20, 38.80], 'width_ft': 8.6},
                    # NE Formal Drawing Room 3-bay modern panoramic East window onto 5' NE Water Tank Court
                    {'id': 'drawing_east_window', 'wall': 'x=45.0', 'span_ft': list(DRAWING_EAST_WINDOW_SPAN_FT), 'width_ft': 8.0},
                    # High frosted clerestory on solid East Drawing south wall facing Car Porch
                    {'id': 'drawing_south_clerestory', 'wall': 'y=11.5', 'span_ft': [36.80, 43.20], 'width_ft': 6.4},
                    # Sacred Pooja Mandir high East clerestory above brass jaali looking onto Grand Verandah
                    {'id': 'pooja_east_window', 'wall': 'x=25.5', 'span_ft': [12.45, 15.05], 'width_ft': 2.6},
                    # Expanded Grand Verandah -> Double-Height Dining panoramic 9'7" French bay!
                    {'id': 'verandah_dining_french_bay', 'wall': 'y=25.0', 'span_ft': [22.40, 32.00], 'width_ft': 9.6},
                    # Expanded 10'0" Kitchen Car Porch glass window + 2 East gully windows
                    {'id': 'kitchen_porch_window', 'wall': 'y=25.0', 'span_ft': [35.40, 45.40], 'width_ft': 10.0},
                    {'id': 'kitchen_east_window_1', 'wall': 'x=47.0', 'span_ft': [26.00, 29.20], 'width_ft': 3.2},
                    {'id': 'kitchen_east_window_2', 'wall': 'x=47.0', 'span_ft': [31.00, 34.20], 'width_ft': 3.2},
                    # Continuous West Garden Gully windows (bright garden daylight & cross-ventilation!)
                    {'id': 'living_west_window', 'wall': 'x=3.0', 'span_ft': [4.60, 10.20], 'width_ft': 5.6},
                    {'id': 'powder_west_high_window', 'wall': 'x=3.0', 'span_ft': [12.30, 14.70], 'width_ft': 2.4},
                    {'id': 'master_bath_west_high_window', 'wall': 'x=3.0', 'span_ft': [17.80, 22.60], 'width_ft': 4.8},
                    {'id': 'master_west_window', 'wall': 'x=3.0', 'span_ft': [29.40, 36.20], 'width_ft': 6.8},
                    {'id': 'master_south_window', 'wall': 'y=40.0', 'span_ft': [5.20, 12.60], 'width_ft': 7.4},
                ],
            },
            'first': {
                'level': 1,
                'name': 'First Floor',
                'rooms': {
                    'master_bedroom': {'name': 'Grand upper master suite', 'x_ft': [3.0, 20.0], 'y_ft': [3.0, 14.5], 'area_sqft': 195.5},
                    'en_suite': {'name': 'Grand master spa bath', 'x_ft': [3.0, 11.5], 'y_ft': [14.5, 22.5], 'area_sqft': 68.0},
                    'dressing': {'name': 'Walk-in dressing', 'x_ft': [11.5, 16.5], 'y_ft': [14.5, 22.5], 'area_sqft': 40.0},
                    'guest_bath': {'name': 'Guest en-suite spa bath', 'x_ft': [3.0, 10.5], 'y_ft': [22.5, 28.0], 'area_sqft': 41.25},
                    'medium_bedroom': {'name': 'SW guest suite', 'x_ft': [3.0, 17.0], 'y_ft': [28.0, 40.0], 'area_sqft': 168.0},
                    'stair': {'name': 'Staircase', 'x_ft': [17.0, 33.0], 'y_ft': [33.0, 40.0], 'area_sqft': 112.0},
                    'open_to_below': {'name': 'Double-height dining atrium (114 sf)', 'x_ft': [20.0, 29.5], 'y_ft': [21.0, 33.0], 'area_sqft': 114.0},
                    'east_bridge': {'name': 'East sky-gallery', 'x_ft': [29.5, 33.0], 'y_ft': [21.0, 33.0], 'area_sqft': 42.0},
                    'study_meditation': {'name': 'SE meditation sanctuary', 'x_ft': [33.0, 43.5], 'y_ft': [21.0, 40.0], 'area_sqft': 199.5},
                    'family_gallery': {'name': 'Upper family hall & atrium gallery', 'x_ft': [10.5, 33.0], 'y_ft': [0.0, 33.0], 'area_sqft': 353.25},
                    'large_terrace': {'name': 'Central east elevated terrace', 'x_ft': [33.0, 47.0], 'y_ft': [0.0, 40.0], 'area_sqft': 337.5},
                },
                'walls_ft': [
                    [[3.0, 3.0], [25.0, 3.0]],
                    [[25.0, 0.0], [25.0, 3.0]],
                    [[25.0, 0.0], [33.0, 0.0]],
                    [[33.0, 0.0], [33.0, 40.0]],
                    [[3.0, 40.0], [43.5, 40.0]],
                    [[3.0, 3.0], [3.0, 40.0]],
                    [[33.0, 21.0], [43.5, 21.0]],
                    [[43.5, 21.0], [43.5, 40.0]],
                    [[20.0, 3.0], [20.0, 14.5]],
                    [[3.0, 14.5], [20.0, 14.5]],
                    [[11.5, 14.5], [11.5, 22.5]],
                    [[16.5, 14.5], [16.5, 22.5]],
                    [[3.0, 22.5], [16.5, 22.5]],
                    [[10.5, 22.5], [10.5, 28.0]],
                    [[3.0, 28.0], [17.0, 28.0]],
                    [[17.0, 28.0], [17.0, 40.0]],
                ],
                'doors': [
                    {'id': 'ff_master_door', 'wall': 'x=20.0', 'span_ft': [9.60, 12.85], 'type': 'door', 'width_ft': 3.25},
                    {'id': 'ff_dressing_opening', 'wall': 'y=14.5', 'span_ft': [11.90, 14.70], 'type': 'clear_opening_no_door', 'width_ft': 2.8},
                    {'id': 'ff_ensuite_door', 'wall': 'x=11.5', 'span_ft': [17.20, 19.90], 'type': 'door', 'width_ft': 2.7},
                    {'id': 'ff_guest_bath_door', 'wall': 'y=28.0', 'span_ft': [6.40, 8.90], 'type': 'door', 'width_ft': 2.5},
                    {'id': 'ff_medium_bedroom_door', 'wall': 'y=28.0', 'span_ft': [11.80, 15.00], 'type': 'door', 'width_ft': 3.2},
                    {'id': 'ff_gallery_east_slider', 'wall': 'x=33.0', 'span_ft': [10.00, 18.50], 'type': 'sliding_glass_door', 'width_ft': 8.5},
                    {'id': 'ff_study_door', 'wall': 'x=33.0', 'span_ft': [24.60, 27.85], 'type': 'door', 'width_ft': 3.25},
                    {'id': 'ff_study_north_slider', 'wall': 'y=21.0', 'span_ft': [36.85, 42.65], 'type': 'sliding_glass_door', 'width_ft': 5.8},
                    {'id': 'ff_study_east_slider', 'wall': 'x=43.5', 'span_ft': [24.00, 35.50], 'type': 'sliding_glass_door', 'width_ft': 11.5},
                ],
                'windows': [
                    # Curated F1 North frontage: ONLY 2 calm vertically aligned grand bays!
                    {'id': 'ff_master_north_window', 'wall': 'y=3.0', 'span_ft': [12.60, 19.20], 'width_ft': 6.6},
                    {'id': 'ff_gallery_north_window', 'wall': 'y=0.0', 'span_ft': [26.20, 32.00], 'width_ft': 5.8},
                    {'id': 'ff_gallery_east_window_n', 'wall': 'x=33.0', 'span_ft': [2.20, 7.60], 'width_ft': 5.4},
                    {'id': 'ff_master_west_window', 'wall': 'x=3.0', 'span_ft': [7.20, 12.60], 'width_ft': 5.4},
                    {'id': 'ff_ensuite_west_window_n', 'wall': 'x=3.0', 'span_ft': [15.50, 18.00], 'width_ft': 2.5},
                    {'id': 'ff_ensuite_west_window_s', 'wall': 'x=3.0', 'span_ft': [19.20, 21.60], 'width_ft': 2.4},
                    {'id': 'ff_guest_bath_west_window', 'wall': 'x=3.0', 'span_ft': [24.00, 26.60], 'width_ft': 2.6},
                    {'id': 'ff_medium_west_window', 'wall': 'x=3.0', 'span_ft': [31.20, 37.00], 'width_ft': 5.8},
                    {'id': 'ff_medium_south_window', 'wall': 'y=40.0', 'span_ft': [5.40, 12.60], 'width_ft': 7.2},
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
                    'sunset_balcony': {'name': 'West shaded pergola sun terrace', 'x_ft': [3.0, 17.0], 'y_ft': [8.0, 40.0], 'area_sqft': 285.5},
                    'open_terrace': {'name': 'North & east rooftop terrace', 'x_ft': [3.0, 44.0], 'y_ft': [3.0, 40.0], 'area_sqft': 623.5},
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
    """Populate Villa Aurelia Part 2's exact 3-floor geometry into building dict `b`."""
    meta = plan.get('tirumalaMeta', {})
    ref = meta.get('planReference') or build_villa_aurelia_part2_plan_reference()

    b['projectId'] = 'villa-aurelia-part-2'
    b['brief']['title'] = 'Villa Aurelia Part 2'
    b['brief']['floor_height_mm'] = int(FLOOR_H_MM)
    b['brief']['plinth_mm'] = int(PLINTH_MM)
    b['brief']['storeys'] = 3
    b['brief']['bedrooms'] = 3
    b['storeys'] = 3
    b['planning']['tirumala7'] = False
    b['planning']['villaTirumala'] = False
    b['planning']['villaAurelia'] = False
    b['planning']['villaAureliaPart2'] = True
    b['planning']['villaAureliaPart2Spec'] = {
        'basedOn': 'villa-aurelia',
        'edition': EDITION,
        'defaultCarVisible': False,
        'defaultWindowTheme': 'monsoon_blue',
        'neWaterTankSetbackFt': 5.0,
        'northWestGullyFt': [0.0, 25.0, 3.0],
        'westGullyWidthFt': 3.0,
        'centralEastArrivalYFt': [11.5, 25.0],
        'grandVerandahXFt': [21.5, 34.25],
        'drawingWestSlider': {'id': 'drawing_west_slider', 'wall': 'x=25.0', 'spanFt': list(DRAWING_WEST_SLIDER_SPAN_FT), 'widthFt': DRAWING_WEST_SLIDER_WIDTH_FT},
        'drawingVerandahSlider': {'id': 'drawing_verandah_slider', 'wall': 'y=11.5', 'spanFt': list(DRAWING_VERANDAH_SLIDER_SPAN_FT), 'widthFt': DRAWING_VERANDAH_SLIDER_WIDTH_FT},
    }

    kind_map = room_kind_map()
    spaces: list[dict] = []
    walls: list[dict] = []
    openings: list[dict] = []
    space_polys_by_floor: dict[int, dict[str, Polygon]] = {0: {}, 1: {}, 2: {}}
    outdoor_ids = {
        'north_west_gully', 'west_gully', 'ne_water_tank_court', 'verandah',
        'car_porch', 'east_setback', 'u_large_terrace', 's_open_terrace', 's_sunset_balcony',
    }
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
            is_open_sky = sid in {
                'north_west_gully', 'west_gully', 'ne_water_tank_court', 'east_setback',
                'u_large_terrace', 's_open_terrace', 's_sunset_balcony',
            }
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
                'drain': sid in {'powder_room', 'master_bath', 'u_en_suite', 'u_guest_bath', 'wash_area', 'ne_water_tank_court', 'north_west_gully', 'west_gully'},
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
                or any(c in (0.0, 3.0, 45.0, 47.0) for c in (a_ft[0], b_ft[0]))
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
        'main_double_doors': (['verandah', 'living_hall'], 'living_hall'),
        'drawing_west_slider': (['drawing_room', 'living_hall'], None),
        'drawing_verandah_slider': (['drawing_room', 'verandah'], None),
        'pooja_door': (['pooja_room', 'living_hall'], 'pooja_room'),
        'powder_room_door': (['powder_room', 'living_hall'], 'powder_room'),
        'master_bath_door': (['master_bath', 'master_bedroom'], 'master_bath'),
        'master_bedroom_door': (['master_bedroom', 'dining_hall'], 'master_bedroom'),
        'store_door': (['store', 'kitchen'], 'store'),
        'wash_area_door': (['wash_area', 'kitchen'], 'wash_area'),
        'wash_east_door': (['wash_area', 'east_setback'], 'wash_area'),
        'living_north_window': (['living_hall', 'north_west_gully'], None),
        'living_west_window': (['living_hall', 'west_gully'], None),
        'drawing_north_window': (['drawing_room', 'outside'], None),
        'drawing_east_window': (['drawing_room', 'ne_water_tank_court'], None),
        'drawing_south_clerestory': (['drawing_room', 'car_porch'], None),
        'verandah_dining_french_bay': (['dining_hall', 'verandah'], None),
        'pooja_east_window': (['pooja_room', 'verandah'], None),
        'kitchen_porch_window': (['kitchen', 'car_porch'], None),
        'kitchen_east_window_1': (['kitchen', 'east_setback'], None),
        'kitchen_east_window_2': (['kitchen', 'east_setback'], None),
        'powder_west_high_window': (['powder_room', 'west_gully'], None),
        'master_bath_west_high_window': (['master_bath', 'west_gully'], None),
        'master_west_window': (['master_bedroom', 'west_gully'], None),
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
                elif 'pooja' in oid:
                    sill, height = 1980, 560
                elif oid in ('ff_stair_east_window', 'sf_stair_east_window'):
                    sill, height = 550, 1950
                elif oid == 'drawing_east_window':
                    sill, height = 450, 2100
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
                'hinge': 'end' if oid == 'pooja_door' else 'start',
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
            if oid == 'drawing_east_window':
                rec['style'] = 'modern-panoramic'
            if oid in ('ff_stair_east_window', 'sf_stair_east_window'):
                rec['style'] = 'stair-east-luxury'
            if o.get('double_leaf'):
                rec['doubleLeaf'] = True
            if o.get('fixed'):
                rec['fixed'] = True
            openings.append(rec)

    # 18-riser clean monolithic white U-stair inside x=17..33', y=33..40' (straight line with Master East wall!)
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
        porch_cut_ft=PORCH_CUT_VA2_FT,
        tank_step_notch_ft=TANK_STEP_NOTCH_VA2_FT,
        east_gully_step_notch_ft=EAST_GULLY_STEP_NOTCH_VA2_FT,
        sliding_gate_pocket_ft=SLIDING_GATE_POCKET_VA2_FT,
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

    g_open = unary_union([
        box_mm(0.0, 0.0, 25.0, 3.0),
        box_mm(0.0, 3.0, 3.0, 40.0),
        box_mm(45.0, 0.0, 50.0, 11.5),
        box_mm(47.0, 25.0, 50.0, 40.0),
    ])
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


def compile_villa_aurelia_part2_plan(intent: dict) -> dict:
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
        'id': 'villa-aurelia-part-2',
        'projectId': 'villa-aurelia-part-2',
        'brief': v,
        'storeys': v['storeys'],
        'planning': {
            'method': 'authoritative custom plan',
            'custom': True,
            'schema': SCHEMA,
            'dimensions': 'exact clear space in mm',
            'projectId': 'villa-aurelia-part-2',
            'villaAureliaPart2': True,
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
