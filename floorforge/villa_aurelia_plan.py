"""Villa Aurelia: 3-Floor Architectural Plan Compiler (50' x 40' NE Corner Plot).

Evolved directly on Tirumala 12's Lake City whitewash & Warm Limestone aesthetic
foundation, reimagined for a luxury family residence without Home ICU or Caregiver
quarters:
  - 360-degree walkable landscaped perimeter gullies (4'0" North Garden Alley,
    2'6" West Garden Gully, 2'6" South Rear Garden Gully, 3'0" East Utility Gully)
    so ALL FOUR exterior elevations carry rhythmic French windows, cornice hoods,
    shadow-reveal string courses, sconces, and border gardens.
  - Right half (NE, replacing Home ICU): Formal 177 sq ft Drawing Room with
    interactive 3-panel ultra-clear glass sliders to both Front Verandah and Grand
    Living Hall + dedicated 33 sq ft Sacred NE Ishanya Pooja Mandir + widened
    157.5 sq ft colonnaded Raj Niwas Verandah + 231 sq ft Warm Limestone Car Porch.
  - Left & Center: Expansive 269.25 sq ft Open Living Hall sweeping continuously
    from the Dining Atrium & Staircase all the way to the NW garden wall (407 sq ft
    Living+Dining, 584 sq ft with Drawing Room slider open), discreet Guest Powder
    Room (24 sq ft), and enlarged 224 sq ft Ground Master Suite + 42.25 sq ft Spa Bath.
  - South-East: Widened 14'0" x 11'6" (161 sq ft) Luxury Modular Kitchen, widened
    14'6" x 9'6" (137.75 sq ft) Double-Height Dining Hall, compact 14'6" x 7'0"
    Jaisalmer-gold U-stair, Store (32.5 sq ft), and Wash/Utility (37.5 sq ft).
  - First Floor: Expanded 140.75 sq ft merged Double-Height Living-Dining Great
    Atrium (1.76x Tirumala 12) encircled by a continuous 3'6"-4'0" glass-and-teak
    indoor mezzanine gallery & East sky-bridge, NW Master Suite + Dressing + En-suite,
    SW Guest Suite, NE Study/Meditation Lounge, SE Shared Bath (strictly over Store/Wash,
    zero wet-over-kitchen), and Covered North Verandah + East Pavilion Terrace.
  - Second Floor: Expanded 149.75 sq ft raised louvered glazed sunroof skylight,
    441.25 sq ft Executive Home Office & Family TV Lounge, SW Sunset Balcony, and
    575.75 sq ft North & East Rooftop Hero Pavilion Terrace.
"""
from __future__ import annotations

import copy
import math

from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

from .custom_plan import regions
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

EDITION = 'villa-aurelia-lake-city-luxury'

# Ground-floor Drawing Room interactive ultra-clear 3-panel glass sliders
DRAWING_NORTH_SLIDER_SPAN_FT = (24.75, 32.75)   # 8'0" on y=9.0 (Verandah <-> Drawing Room)
DRAWING_NORTH_SLIDER_WIDTH_FT = 8.0
DRAWING_WEST_SLIDER_SPAN_FT = (13.00, 19.50)    # 6'6" on x=24.0 (Living Hall <-> Drawing Room)
DRAWING_WEST_SLIDER_WIDTH_FT = 6.5
SLIDER_HEIGHT_MM = 2550

# Car porch step-down opening (leaving 120+ mm bearing under boundary & house walls)
PORCH_CUT_FT = (39.32, 0.24, 49.76, 20.68)
# North & East sliding/swing vehicle gate openings + verandah/east gully step notches
NORTH_GATE_NOTCH_FT = (40.35, 0.0, 48.75, 0.24)
EAST_GATE_NOTCH_FT = (49.76, 1.00, 50.0, 19.60)
EAST_GULLY_STEP_NOTCH_FT = (47.18, 20.68, 49.45, 21.60)

# Pure crisp rectangular Double-Height Dining Atrium on F1 (71.25 sq ft) + Extended F2 Sunroof (97.50 sq ft)
# covering BOTH the Dining Atrium AND the 3-floor inner Stair Well outside on the rooftop terrace!
ATRIUM_VOID_FT = (22.0, 21.0, 29.5, 30.5)       # 7'6" x 9'6" = 71.25 sf pure rectangle on F1
SUNROOF_VOID_FT = (22.0, 21.0, 29.5, 34.0)      # 7'6" x 13'0" = 97.50 sf outdoor louvered sunroof on F2!

# Staircase well (exact vertical alignment on all 3 floors: 14'6" x 7'0")
STAIR_WELL_FT = (18.5, 30.5, 33.0, 37.5)

# Parked sedan center inside NE Car Porch (facing North, clear of gates & steps)
CAR_CENTER_FT = (44.50, 11.20)

FINISHES = {
    'source': 'tirumala-12-bungalow-lake-city',
    'walls': {'reference': 'Lake City Whitewash · All-4-Sides Articulated Facades', 'color': '#f7f5f0', 'coping': '#fbfaf7'},
    'verandah': 'Widened 17.5 ft colonnaded Raj Niwas lotus marble inlay on cream Makrana, teak blinds, brass lanterns, twin velvet lawns and cushioned jhoola',
    'garden': '360-degree walkable landscaped perimeter gullies with terracotta red-hex paths, stepped limestone pavers, cascading flower boxes and Tirumala colony park',
    'car_porch': 'Warm Limestone (flagstone) 4x4 stretcher-bond paver slabs on the car porch and both outside slopes with bedded limestone ramp cheeks (optional Raj Mahal, Kota, Jaisalmer gold, Red hexagons)',
    'steps': 'Soft gold rounded verandah steps and Jaisalmer gold treads, risers and landings on the 3-floor staircase',
    'interiors': '1,200 mm pearl marble in Grand Living & NE Drawing Room, 1,600 mm warm ivory tiles across dining, kitchen & bedrooms, carved Makrana marble NE Pooja Mandir, cream quartzite kitchen & island, sage cabinetry and arched cane wardrobes',
}


def _porch_recess_mm() -> Polygon:
    return unary_union([
        box_mm(*PORCH_CUT_FT),
        box_mm(*NORTH_GATE_NOTCH_FT),
        box_mm(*EAST_GATE_NOTCH_FT),
        box_mm(*EAST_GULLY_STEP_NOTCH_FT),
    ])


def void_f1_mm() -> Polygon:
    return box_mm(*ATRIUM_VOID_FT)


def void_f2_mm() -> Polygon:
    return box_mm(*SUNROOF_VOID_FT)


def f1_outline_mm() -> Polygon:
    return unary_union([
        box_mm(2.5, 2.0, 26.5, 37.5),
        box_mm(26.5, 0.0, 47.0, 37.5),
    ])


def f2_outline_mm() -> Polygon:
    return box_mm(2.5, 2.0, 44.0, 37.5)


def room_kind_map() -> dict[str, str]:
    return {
        # Ground floor (exact 2,000.00 sq ft partition)
        'north_gully': 'courtyard',
        'covered_entry': 'outer-lobby',
        'verandah': 'veranda',
        'car_porch': 'outer-lobby',
        'east_setback': 'courtyard',
        'south_gully': 'courtyard',
        'pooja_room': 'pooja',
        'drawing_room': 'drawing-room',
        'living_hall': 'living',
        'powder_room': 'powder-room',
        'master_bath': 'bathroom',
        'master_bedroom': 'bedroom',
        'dining_hall': 'dining',
        'stair': 'stair',
        'kitchen': 'kitchen',
        'store': 'store',
        'wash_area': 'utility',
        # First floor (continuous indoor gallery ring around 71.25 sq ft Dining Atrium;
        # SE toilet removed, Meditation Sanctuary moved to SE, expanded Master Suite & Spa Bath + Guest En-Suite Bath!)
        'u_master_bedroom': 'bedroom',
        'u_dressing': 'dress',
        'u_en_suite': 'bathroom',
        'u_guest_bath': 'bathroom',
        'u_medium_bedroom': 'bedroom',
        'u_study_meditation': 'study',
        'u_stair': 'stair',
        'u_open_to_below': 'void',
        'u_family_gallery': 'inner-lobby',
        'u_east_bridge': 'inner-lobby',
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
    if sid == 'north_gully':
        return unary_union([box_mm(0.0, 0.0, 16.0, 4.0), box_mm(16.0, 0.0, 21.5, 2.0)])
    if sid == 'drawing_room':
        return unary_union([box_mm(24.0, 9.0, 39.0, 15.5), box_mm(24.0, 15.5, 33.0, 20.0)])
    if sid == 'living_hall':
        return unary_union([
            box_mm(0.0, 4.0, 16.0, 10.5),
            box_mm(6.0, 10.5, 18.5, 23.5),
            box_mm(16.0, 9.0, 24.0, 10.5),
            box_mm(18.5, 10.5, 24.0, 21.0),
        ])
    if sid == 'dining_hall':
        return unary_union([
            box_mm(18.5, 21.0, 33.0, 30.5),
            box_mm(24.0, 20.0, 33.0, 21.0),
        ])
    if sid == 'u_open_to_below':
        return void_f1_mm()
    if sid == 'u_medium_bedroom':
        return box_mm(2.5, 27.5, 18.5, 37.5)
    if sid == 'u_family_gallery':
        return unary_union([
            box_mm(18.5, 14.0, 22.0, 22.5),
            box_mm(11.5, 22.5, 22.0, 27.5),
            box_mm(18.5, 27.5, 22.0, 30.5),
            box_mm(22.0, 14.0, 26.5, 21.0),
            box_mm(26.5, 7.5, 36.0, 18.5),
            box_mm(26.5, 18.5, 33.0, 21.0),
        ])
    if sid == 'u_east_bridge':
        return box_mm(29.5, 21.0, 33.0, 30.5)
    if sid == 's_lobby_passage':
        return box_mm(11.5, 21.0, 22.0, 30.5)
    if sid == 's_office_tv_hall':
        return box_mm(11.5, 7.5, 36.0, 21.0)
    if sid == 's_stair_lobby':
        return unary_union([
            box_mm(18.5, 30.5, 22.0, 37.5),
            box_mm(22.0, 34.0, 29.5, 37.5),
        ])
    if sid == 's_raised_rooflight':
        return void_f2_mm()
    if sid == 's_sunset_balcony':
        return unary_union([
            box_mm(2.5, 7.5, 11.5, 37.5),
            box_mm(11.5, 30.5, 18.5, 37.5),
        ])
    return box_mm(x0_ft, y0_ft, x1_ft, y1_ft)


def build_villa_aurelia_plan_reference() -> dict:
    """Authoritative 3-floor coordinate specification for Villa Aurelia."""
    return {
        'sample_id': 'villa-aurelia',
        'title': 'Villa Aurelia',
        'based_on': 'tirumala-12',
        'inspired_by': ['tirumala-12', 'bungalow-lake-city', 'coastal-mediterranean-villa'],
        'villa_aurelia_aesthetics': copy.deepcopy(FINISHES),
        'coordinate_system': {
            'plot_width_x_ft': 50.0,
            'plot_depth_y_ft': 40.0,
            'plot_width_x_mm': round(50.0 * FT, 2),
            'plot_depth_y_mm': round(40.0 * FT, 2),
            'pdf_x_axis': 'feet east of west plot line (0..50)',
            'pdf_y_axis': 'feet south of north plot line (0..40)',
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
            'double_height_atrium': {
                'atrium_void_ft': list(ATRIUM_VOID_FT),
                'f1_void_area_sqft': 71.25,
                'f1_combined_atrium_stair_void_sqft': 97.5,
                'f2_skylight_area_sqft': 97.5,
            },
            'perimeter_gullies_ft': {
                'north_gully_width_ft': 4.0,
                'west_gully_width_ft': 0.0,
                'south_gully_width_ft': 2.5,
                'east_gully_width_ft': 3.0,
            },
            'stair': {
                'type': 'U-turn 3-flight Jaisalmer gold stair climbing south, west, north',
                'well_x_ft': [18.5, 33.0],
                'well_y_ft': [30.5, 37.5],
                'flight_width_ft': 3.5,
                'tread_sequence': [2, 8, 4],
            },
        },
        'floors': {
            'ground': {
                'level': 0,
                'name': 'Ground Floor',
                'rooms': {
                    'north_gully': {'name': 'North garden alley (4′)', 'x_ft': [0.0, 21.5], 'y_ft': [0.0, 4.0], 'area_sqft': 75.0},
                    'covered_entry': {'name': 'Covered entry portico', 'x_ft': [16.0, 21.5], 'y_ft': [2.0, 9.0], 'area_sqft': 38.5},
                    'verandah': {'name': 'Colonnaded verandah & lawn court', 'x_ft': [21.5, 39.0], 'y_ft': [0.0, 9.0], 'area_sqft': 157.5},
                    'car_porch': {'name': 'Warm limestone car porch (21′)', 'x_ft': [39.0, 50.0], 'y_ft': [0.0, 21.0], 'area_sqft': 231.0},
                    'east_setback': {'name': 'East garden gully (3′)', 'x_ft': [47.0, 50.0], 'y_ft': [21.0, 40.0], 'area_sqft': 57.0},
                    'south_gully': {'name': 'South rear garden gully (2.5′)', 'x_ft': [0.0, 47.0], 'y_ft': [37.5, 40.0], 'area_sqft': 117.5},
                    'pooja_room': {'name': 'Pooja mandir', 'x_ft': [33.0, 39.0], 'y_ft': [15.5, 21.0], 'area_sqft': 33.0},
                    'drawing_room': {'name': 'Formal drawing room', 'x_ft': [24.0, 39.0], 'y_ft': [9.0, 20.0], 'area_sqft': 138.0},
                    'living_hall': {'name': 'Grand open living hall', 'x_ft': [0.0, 24.0], 'y_ft': [4.0, 23.5], 'area_sqft': 336.25},
                    'powder_room': {'name': 'Guest powder room', 'x_ft': [0.0, 6.0], 'y_ft': [10.5, 14.5], 'area_sqft': 24.0},
                    'master_bath': {'name': 'Master spa en-suite bath', 'x_ft': [0.0, 6.0], 'y_ft': [14.5, 23.5], 'area_sqft': 54.0},
                    'master_bedroom': {'name': 'Ground master suite', 'x_ft': [0.0, 18.5], 'y_ft': [23.5, 37.5], 'area_sqft': 259.0},
                    'dining_hall': {'name': 'Double-height dining hall', 'x_ft': [18.5, 33.0], 'y_ft': [20.0, 30.5], 'area_sqft': 146.75},
                    'stair': {'name': 'Jaisalmer gold staircase', 'x_ft': [18.5, 33.0], 'y_ft': [30.5, 37.5], 'area_sqft': 101.5},
                    'kitchen': {'name': 'Widened modular kitchen', 'x_ft': [33.0, 47.0], 'y_ft': [21.0, 32.5], 'area_sqft': 161.0},
                    'store': {'name': 'Pantry & store room', 'x_ft': [33.0, 39.5], 'y_ft': [32.5, 37.5], 'area_sqft': 32.5},
                    'wash_area': {'name': 'Wash & utility', 'x_ft': [39.5, 47.0], 'y_ft': [32.5, 37.5], 'area_sqft': 37.5},
                },
                'walls_ft': [
                    # Outer house perimeter (flush x=0.0' West wall reclaiming 2'6" into Living/Baths/Master; North/East/South gullies intact!)
                    [[0.0, 4.0], [16.0, 4.0]],      # Expanded 16'0" NW Living north facade
                    [[16.0, 4.0], [16.0, 9.0]],     # Covered entry west return
                    [[16.0, 9.0], [39.0, 9.0]],     # Main entry, Drawing & Pooja north wall facing Verandah
                    [[39.0, 9.0], [39.0, 21.0]],    # Pooja & Drawing east wall facing Car Porch
                    [[39.0, 21.0], [47.0, 21.0]],   # Kitchen north wall facing Car Porch
                    [[47.0, 21.0], [47.0, 37.5]],   # Kitchen & Wash east facade facing 3' East Gully
                    [[0.0, 37.5], [47.0, 37.5]],    # Full 47'0" South rear facade facing 2.5' South Rear Gully
                    [[0.0, 4.0], [0.0, 37.5]],      # Flush West exterior wall (reclaims 90 sf into Ground Living & Master!)
                    # Interior partitions (wide 5'6" x 3'6" = 6'6" diagonal Living <-> Dining portal; flush straight x=6.0' wet wall!)
                    [[24.0, 9.0], [24.0, 20.0]],    # Living <-> Drawing wall (north 4'0" pier + 6'6" glass slider, clear of entry doors!)
                    [[24.0, 20.0], [33.0, 20.0]],   # Extended Drawing Room south wall (15'0" x 11'0" = 138 sf; wide Dining flow!)
                    [[33.0, 15.5], [33.0, 21.0]],   # Pooja west wall dividing Drawing Room & Pooja
                    [[33.0, 15.5], [39.0, 15.5]],   # Pooja north wall dividing Drawing Room & Pooja
                    [[33.0, 21.0], [39.0, 21.0]],   # Pooja south wall (hosts carved Pooja door from Dining/Kitchen foyer!)
                    [[0.0, 10.5], [6.0, 10.5]],     # Powder room north wall
                    [[0.0, 14.5], [6.0, 14.5]],     # Powder / Master spa bath shared wall
                    [[6.0, 10.5], [6.0, 23.5]],     # Single flush straight West wet wall shifted 2'6" WEST (expands TV wall to 12'6"!)
                    [[0.0, 23.5], [18.5, 23.5]],    # Master bedroom north wall (grand 12'6" clear TV feature wall x=6.0..18.5'!)
                    [[18.5, 23.5], [18.5, 37.5]],   # Master bedroom east wall / Stair west wall
                    [[33.0, 30.5], [33.0, 37.5]],   # Stair / Store dividing wall
                    [[33.0, 32.5], [47.0, 32.5]],   # Kitchen south wall to Store & Wash
                    [[39.5, 32.5], [39.5, 37.5]],   # Store / Wash dividing wall
                ],
                'doors': [
                    {'id': 'main_double_doors', 'wall': 'y=9.0', 'span_ft': [17.25, 21.25], 'type': 'double_door', 'width_ft': 4.0},
                    {'id': 'drawing_north_slider', 'wall': 'y=9.0', 'span_ft': list(DRAWING_NORTH_SLIDER_SPAN_FT), 'type': 'sliding_glass_door', 'width_ft': DRAWING_NORTH_SLIDER_WIDTH_FT},
                    {'id': 'drawing_west_slider', 'wall': 'x=24.0', 'span_ft': list(DRAWING_WEST_SLIDER_SPAN_FT), 'type': 'sliding_glass_door', 'width_ft': DRAWING_WEST_SLIDER_WIDTH_FT},
                    {'id': 'pooja_door', 'wall': 'y=21.0', 'span_ft': [33.40, 36.90], 'type': 'double_door', 'width_ft': 3.5},
                    {'id': 'powder_room_door', 'wall': 'x=6.0', 'span_ft': [11.25, 13.75], 'type': 'door', 'width_ft': 2.5},
                    {'id': 'master_bedroom_door', 'wall': 'x=18.5', 'span_ft': [24.25, 27.50], 'type': 'door', 'width_ft': 3.25},
                    {'id': 'master_bath_door', 'wall': 'y=23.5', 'span_ft': [1.25, 4.00], 'type': 'door', 'width_ft': 2.75},
                    {'id': 'master_south_gully_door', 'wall': 'y=37.5', 'span_ft': [1.50, 4.50], 'type': 'door', 'width_ft': 3.0},
                    {'id': 'store_door', 'wall': 'y=32.5', 'span_ft': [36.00, 38.75], 'type': 'door', 'width_ft': 2.75},
                    {'id': 'wash_area_door', 'wall': 'y=32.5', 'span_ft': [41.50, 44.25], 'type': 'door', 'width_ft': 2.75},
                    {'id': 'wash_east_door', 'wall': 'x=47.0', 'span_ft': [33.75, 36.50], 'type': 'door', 'width_ft': 2.75},
                ],
                'windows': [
                    # North facade (expanded 16'0" NW Living bay overlooking 4'0" North Garden Alley!)
                    {'id': 'living_north_window_w', 'wall': 'y=4.0', 'span_ft': [2.25, 7.75], 'width_ft': 5.5},
                    {'id': 'living_north_window_e', 'wall': 'y=4.0', 'span_ft': [9.50, 14.75], 'width_ft': 5.25},
                    {'id': 'living_covered_window', 'wall': 'x=16.0', 'span_ft': [4.75, 8.25], 'width_ft': 3.5},
                    {'id': 'drawing_north_window', 'wall': 'y=9.0', 'span_ft': [34.00, 38.00], 'width_ft': 4.0},
                    # East & Car-Porch End facade
                    {'id': 'drawing_east_window', 'wall': 'x=39.0', 'span_ft': [9.75, 15.00], 'width_ft': 5.25},
                    {'id': 'pooja_east_window', 'wall': 'x=39.0', 'span_ft': [16.75, 19.75], 'width_ft': 3.0},
                    {'id': 'kitchen_porch_window', 'wall': 'y=21.0', 'span_ft': [40.20, 45.80], 'width_ft': 5.6},
                    {'id': 'kitchen_east_window_1', 'wall': 'x=47.0', 'span_ft': [22.25, 26.25], 'width_ft': 4.0},
                    {'id': 'kitchen_east_window_2', 'wall': 'x=47.0', 'span_ft': [27.50, 31.25], 'width_ft': 3.75},
                    # West flush wall high frosted ventilation windows (NBC 2016 >= 0.3 m2 bath ventilation, sill=1650 mm!)
                    {'id': 'powder_west_high_window', 'wall': 'x=0.0', 'span_ft': [11.30, 13.70], 'width_ft': 2.4},
                    {'id': 'master_bath_west_high_window', 'wall': 'x=0.0', 'span_ft': [16.50, 21.25], 'width_ft': 4.75},
                    # South rear facade (overlooking 2'6" South Rear Garden Gully — zero South stair windows!)
                    {'id': 'master_south_window', 'wall': 'y=37.5', 'span_ft': [6.50, 14.50], 'width_ft': 8.0},
                    {'id': 'store_south_window', 'wall': 'y=37.5', 'span_ft': [34.75, 37.75], 'width_ft': 3.0},
                    {'id': 'wash_south_window', 'wall': 'y=37.5', 'span_ft': [41.50, 45.25], 'width_ft': 3.75},
                ],
            },
            'first': {
                'level': 1,
                'name': 'First Floor',
                'rooms': {
                    'master_bedroom': {'name': 'Upper master suite', 'x_ft': [2.5, 26.5], 'y_ft': [2.0, 14.0], 'area_sqft': 288.0},
                    'en_suite': {'name': 'Grand master spa bath', 'x_ft': [2.5, 14.0], 'y_ft': [14.0, 22.5], 'area_sqft': 97.75},
                    'dressing': {'name': 'Walk-in dressing', 'x_ft': [14.0, 18.5], 'y_ft': [14.0, 22.5], 'area_sqft': 38.25},
                    'guest_bath': {'name': 'SW guest en-suite spa bath', 'x_ft': [2.5, 11.5], 'y_ft': [22.5, 27.5], 'area_sqft': 45.0},
                    'medium_bedroom': {'name': 'SW guest suite', 'x_ft': [2.5, 18.5], 'y_ft': [27.5, 37.5], 'area_sqft': 160.0},
                    'study_meditation': {'name': 'SE meditation sanctuary', 'x_ft': [33.0, 43.5], 'y_ft': [18.5, 37.5], 'area_sqft': 199.5},
                    'stair': {'name': 'Staircase', 'x_ft': [18.5, 33.0], 'y_ft': [30.5, 37.5], 'area_sqft': 101.5},
                    'open_to_below': {'name': 'Double-height dining atrium (pure rectangle)', 'x_ft': [22.0, 29.5], 'y_ft': [21.0, 30.5], 'area_sqft': 71.25},
                    'family_gallery': {'name': 'Upper family hall & atrium foyer', 'x_ft': [11.5, 36.0], 'y_ft': [7.5, 30.5], 'area_sqft': 245.0},
                    'east_bridge': {'name': 'Atrium promenade & east sky-gallery', 'x_ft': [29.5, 33.0], 'y_ft': [21.0, 30.5], 'area_sqft': 33.25},
                },
                'walls_ft': [
                    # Clean rectilinear F1 envelope: tucked Guest Bath north of pure rectangular Guest Suite,
                    # straight x=18.5 gallery spine, and generously expanded 199.5 sf SE Meditation Sanctuary!
                    [[2.5, 2.0], [26.5, 2.0]],      # Grand expanded NW-North Master Suite facade (24'0" wide!)
                    [[26.5, 2.0], [26.5, 7.5]],     # Master Suite east terrace wall facing Covered North Verandah
                    [[26.5, 7.5], [36.0, 7.5]],     # Sunlit Upper Family Hall north wall facing Covered North Verandah
                    [[36.0, 7.5], [36.0, 18.5]],    # Straight East terrace glass wall (Family Hall)
                    [[33.0, 18.5], [43.5, 18.5]],   # Expanded SE Meditation Sanctuary north terrace wall (+8'0" North = 199.5 sf!)
                    [[43.5, 18.5], [43.5, 37.5]],   # Expanded SE Meditation Sanctuary east morning-sun wall
                    [[2.5, 37.5], [43.5, 37.5]],    # Full South rear facade (SW Guest Suite + Stair + SE Meditation)
                    [[2.5, 2.0], [2.5, 37.5]],      # Full West facade (Master Suite + Grand Spa Bath + Guest Bath + Guest Suite)
                    # Clean rectilinear interior partitions
                    [[2.5, 14.0], [26.5, 14.0]],    # Grand Master Suite south wall (12'0" N-S depth!)
                    [[26.5, 7.5], [26.5, 14.0]],    # Master Suite / NE Family Hall Lounge dividing wall
                    [[14.0, 14.0], [14.0, 22.5]],   # Enlarged 97.75 sf Grand Master Spa Bath / Walk-in Dressing wall
                    [[18.5, 14.0], [18.5, 22.5]],   # Walk-in Dressing / Upper Family Hall wall (flush with x=18.5 spine!)
                    [[2.5, 22.5], [18.5, 22.5]],    # Master Bath / Dressing south wall separating Guest Bath & Atrium Foyer
                    [[11.5, 22.5], [11.5, 27.5]],   # Guest Bath solid East gallery wall (hides bath from lobby & bedroom!)
                    [[2.5, 27.5], [18.5, 27.5]],    # Pure rectangular SW Guest Suite north wall (tucked NW bath door + East entry door!)
                    [[18.5, 27.5], [18.5, 37.5]],   # SW Guest Suite / Stair & Atrium Gallery east wall
                    [[33.0, 18.5], [33.0, 37.5]],   # Expanded SE Meditation west wall / Stair east wall
                ],
                'doors': [
                    {'id': 'ff_master_door', 'wall': 'y=14.0', 'span_ft': [19.25, 22.50], 'type': 'door', 'width_ft': 3.25},
                    {'id': 'ff_master_terrace_door', 'wall': 'x=26.5', 'span_ft': [2.65, 5.90], 'type': 'door', 'width_ft': 3.25},
                    {'id': 'ff_dressing_opening', 'wall': 'y=14.0', 'span_ft': [14.80, 17.50], 'type': 'clear_opening_no_door', 'width_ft': 2.7},
                    {'id': 'ff_ensuite_door', 'wall': 'x=14.0', 'span_ft': [16.70, 19.45], 'type': 'door', 'width_ft': 2.75},
                    {'id': 'ff_guest_bath_door', 'wall': 'y=27.5', 'span_ft': [5.90, 8.40], 'type': 'door', 'width_ft': 2.5},
                    {'id': 'ff_medium_bedroom_door', 'wall': 'y=27.5', 'span_ft': [12.20, 15.20], 'type': 'door', 'width_ft': 3.0},
                    {'id': 'ff_gallery_north_verandah_doors', 'wall': 'y=7.5', 'span_ft': [28.00, 34.50], 'type': 'sliding_glass_door', 'width_ft': 6.5},
                    {'id': 'ff_gallery_east_slider', 'wall': 'x=36.0', 'span_ft': [9.00, 17.00], 'type': 'sliding_glass_door', 'width_ft': 8.0},
                    {'id': 'ff_study_door', 'wall': 'x=33.0', 'span_ft': [22.20, 25.45], 'type': 'door', 'width_ft': 3.25},
                    {'id': 'ff_study_north_slider', 'wall': 'y=18.5', 'span_ft': [36.85, 42.65], 'type': 'sliding_glass_door', 'width_ft': 5.8},
                    {'id': 'ff_study_east_slider', 'wall': 'x=43.5', 'span_ft': [21.50, 33.00], 'type': 'sliding_glass_door', 'width_ft': 11.5},
                ],
                'windows': [
                    # North (symmetrical twin grand French windows flanking solid Master Suite headboard pier!)
                    {'id': 'ff_master_north_window_w', 'wall': 'y=2.0', 'span_ft': [3.60, 8.60], 'width_ft': 5.0},
                    {'id': 'ff_master_north_window_e', 'wall': 'y=2.0', 'span_ft': [19.90, 24.90], 'width_ft': 5.0},
                    # West (Master Suite + Enlarged Master Spa Bath + Tucked Guest En-Suite Bath + Pure-Rect Guest Suite)
                    {'id': 'ff_master_west_window', 'wall': 'x=2.5', 'span_ft': [4.25, 11.75], 'width_ft': 7.5},
                    {'id': 'ff_ensuite_west_window_n', 'wall': 'x=2.5', 'span_ft': [15.00, 17.70], 'width_ft': 2.7},
                    {'id': 'ff_ensuite_west_window_s', 'wall': 'x=2.5', 'span_ft': [19.30, 21.80], 'width_ft': 2.5},
                    {'id': 'ff_guest_bath_west_window', 'wall': 'x=2.5', 'span_ft': [23.70, 26.30], 'width_ft': 2.6},
                    {'id': 'ff_medium_west_window', 'wall': 'x=2.5', 'span_ft': [30.00, 35.80], 'width_ft': 5.8},
                    # South & East Staircase (zero South stair windows; luxury East stair window!)
                    {'id': 'ff_medium_south_window', 'wall': 'y=37.5', 'span_ft': [5.00, 12.60], 'width_ft': 7.6},
                    {'id': 'ff_stair_east_window', 'wall': 'x=33.0', 'span_ft': [31.50, 36.30], 'width_ft': 4.8},
                    {'id': 'ff_study_south_window', 'wall': 'y=37.5', 'span_ft': [35.50, 41.00], 'width_ft': 5.5},
                ],
            },
            'second': {
                'level': 2,
                'name': 'Second Floor',
                'rooms': {
                    'office_tv_hall': {'name': 'Executive office & coastal TV lounge', 'x_ft': [11.5, 36.0], 'y_ft': [7.5, 21.0], 'area_sqft': 330.75},
                    'lobby_passage': {'name': 'Upper arrival hall', 'x_ft': [11.5, 22.0], 'y_ft': [21.0, 30.5], 'area_sqft': 99.75},
                    'stair_lobby': {'name': 'Stair lobby', 'x_ft': [18.5, 29.5], 'y_ft': [30.5, 37.5], 'area_sqft': 50.75},
                    'raised_rooflight': {'name': 'Raised louvered glazed sunroof (atrium + stair well)', 'x_ft': [22.0, 29.5], 'y_ft': [21.0, 34.0], 'area_sqft': 97.5},
                    'sunset_balcony': {'name': 'West shaded pergola sun terrace', 'x_ft': [2.5, 18.5], 'y_ft': [7.5, 37.5], 'area_sqft': 319.0},
                },
                'walls_ft': [
                    # Crisp rectilinear Second Floor coastal pavilion (aligned dead-on with F1 structural walls!)
                    [[11.5, 7.5], [36.0, 7.5]],     # Office & TV Lounge north wall (over F1 y=7.5 wall!)
                    [[36.0, 7.5], [36.0, 21.0]],    # Office & TV Lounge east wall (over F1 x=36.0 wall!)
                    [[11.5, 21.0], [36.0, 21.0]],   # Lounge south wall (over G/F1 y=21.0 line; hosts wide 8'6" open portal!)
                    [[11.5, 7.5], [11.5, 30.5]],    # Straight West wall of Lounge + Upper Hall facing West Pergola Terrace
                    [[11.5, 30.5], [18.5, 30.5]],   # Upper Hall south art/console wall
                    [[22.0, 21.0], [22.0, 34.0]],   # Continuous East wall enclosing Upper Hall & Stair Flight 3 from outdoor Sunroof!
                    [[22.0, 34.0], [29.5, 34.0]],   # Full-height solid North wall enclosing Stair Flight 2 from outdoor Sunroof (ZERO dead pocket!)
                    [[18.5, 30.5], [18.5, 37.5]],   # Stair lobby west wall
                    [[18.5, 37.5], [29.5, 37.5]],   # Stair lobby south facade
                    [[29.5, 34.0], [29.5, 37.5]],   # Stair lobby east end wall facing SE terrace
                ],
                'doors': [
                    {'id': 'sf_hall_portal', 'wall': 'y=21.0', 'span_ft': [12.50, 21.00], 'type': 'clear_opening_no_door', 'width_ft': 8.5},
                    {'id': 'sf_hall_west_slider', 'wall': 'x=11.5', 'span_ft': [8.75, 19.25], 'type': 'sliding_glass_door', 'width_ft': 10.5},
                    {'id': 'sf_lobby_west_slider', 'wall': 'x=11.5', 'span_ft': [22.50, 29.00], 'type': 'sliding_glass_door', 'width_ft': 6.5},
                    {'id': 'sf_hall_north_slider', 'wall': 'y=7.5', 'span_ft': [25.00, 33.50], 'type': 'sliding_glass_door', 'width_ft': 8.5},
                ],
                'windows': [
                    {'id': 'sf_hall_north_window', 'wall': 'y=7.5', 'span_ft': [13.25, 20.75], 'width_ft': 7.5},
                    {'id': 'sf_hall_east_window', 'wall': 'x=36.0', 'span_ft': [14.75, 19.75], 'width_ft': 5.0},
                    {'id': 'sf_lobby_atrium_window', 'wall': 'x=22.0', 'span_ft': [22.50, 29.00], 'width_ft': 6.5},
                    {'id': 'sf_stair_east_window', 'wall': 'x=29.5', 'span_ft': [34.35, 37.05], 'width_ft': 2.7},
                ],
            },
        },
    }


def coordinate_levels(b: dict, plan: dict) -> None:
    """Populate Villa Aurelia's exact 3-floor geometry into building dict `b`."""
    meta = plan.get('tirumalaMeta', {})
    ref = meta.get('planReference') or build_villa_aurelia_plan_reference()

    b['brief']['floor_height_mm'] = int(FLOOR_H_MM)
    b['brief']['plinth_mm'] = int(PLINTH_MM)
    b['brief']['storeys'] = 3
    b['brief']['bedrooms'] = 3
    b['storeys'] = 3
    b['planning']['tirumala7'] = True
    b['planning']['villaAurelia'] = True
    b['planning']['designEdition'] = EDITION
    b['planning']['villaAureliaFinishes'] = copy.deepcopy(FINISHES)
    b['planning']['villaAureliaSpec'] = {
        'basedOn': 'tirumala-12',
        'doubleHeightAtriumSqFt': 71.25,
        'combinedAtriumStairSqFt': 97.5,
        'skylightSqFt': 97.5,
        'livingDiningOpenSqFt': 483.0,
        'livingDiningDrawingSqFt': 621.0,
        'perimeterGulliesFt': {'north': 4.0, 'west': 0.0, 'south': 2.5, 'east': 3.0},
        'drawingNorthSlider': {
            'id': 'drawing_north_slider',
            'wall': 'y=9.0',
            'spanFt': list(DRAWING_NORTH_SLIDER_SPAN_FT),
            'widthFt': DRAWING_NORTH_SLIDER_WIDTH_FT,
            'panels': 3,
            'heightMm': SLIDER_HEIGHT_MM,
        },
        'drawingWestSlider': {
            'id': 'drawing_west_slider',
            'wall': 'x=24.0',
            'spanFt': list(DRAWING_WEST_SLIDER_SPAN_FT),
            'widthFt': DRAWING_WEST_SLIDER_WIDTH_FT,
            'panels': 3,
            'heightMm': SLIDER_HEIGHT_MM,
        },
    }

    kind_map = room_kind_map()
    spaces: list[dict] = []
    walls: list[dict] = []
    openings: list[dict] = []

    void_f1 = void_f1_mm()
    void_f2 = void_f2_mm()
    plate1_outline = f1_outline_mm()
    plate2_outline = f2_outline_mm()

    floor_keys = [('ground', 0, 'floor-0', ''), ('first', 1, 'floor-1', 'u_'), ('second', 2, 'floor-2', 's_')]
    space_polys_by_floor: dict[int, dict[str, Polygon]] = {0: {}, 1: {}, 2: {}}

    for fkey, f_idx, fl_id, prefix in floor_keys:
        f_data = ref['floors'][fkey]
        for raw_id, r in f_data['rooms'].items():
            sid = prefix + raw_id if not raw_id.startswith(prefix) else raw_id
            kind = kind_map.get(sid, 'foyer')
            spec = SPACE_REGISTRY[kind]
            x0_ft, x1_ft = float(r['x_ft'][0]), float(r['x_ft'][1])
            y0_ft, y1_ft = float(r['y_ft'][0]), float(r['y_ft'][1])
            poly = _space_polygon_mm(sid, x0_ft, y0_ft, x1_ft, y1_ft)
            assert poly.geom_type == 'Polygon' and len(poly.interiors) == 0, f'Space {sid} must be a simple Polygon'
            space_polys_by_floor[f_idx][sid] = poly

            open_sky_space = raw_id in ('north_gully', 'west_gully', 'south_gully', 'east_setback')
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
                'x_ft': [x0_ft, x1_ft],
                'y_ft': [y0_ft, y1_ft],
                'size_ft': [round(x1_ft - x0_ft, 3), round(y1_ft - y0_ft, 3)],
                'size_mm': [round((x1_ft - x0_ft) * FT, 2), round((y1_ft - y0_ft) * FT, 2)],
                'enclosed': spec['enclosed'] and not open_sky_space and raw_id not in ('wash_area', 'sunset_balcony'),
                'roofed': spec['roofed'] and not open_sky_space and raw_id != 'sunset_balcony',
                'walkable': spec['floor'] and raw_id not in ('open_to_below', 'raised_rooflight'),
                'wet': spec['wet'],
                'drain': kind in ('bathroom', 'powder-room', 'utility') or open_sky_space or raw_id == 'sunset_balcony',
            }
            if open_sky_space:
                rec['openToSky'] = True
            if raw_id in ('open_to_below', 'raised_rooflight'):
                rec['openToBelow'] = True
            if raw_id == 'raised_rooflight':
                rec['glassCover'] = True
            spaces.append(rec)

        if f_idx == 1:
            f1_taken = unary_union(list(space_polys_by_floor[1].values()))
            t1_poly = plate1_outline.difference(f1_taken)
            assert t1_poly.geom_type == 'Polygon' and len(t1_poly.interiors) == 0
            space_polys_by_floor[1]['u_large_terrace'] = t1_poly
            spaces.append({
                'id': 'u_large_terrace',
                'pdf_id': 'large_terrace',
                'floorId': 'floor-1',
                'name': 'Upper verandah & east pavilion terrace',
                'kind': 'terrace',
                'floor': 1,
                'polygon': poly_coords_mm(t1_poly),
                'clear': poly_coords_mm(t1_poly),
                'area_m2': round(t1_poly.area / 1e6, 6),
                'nominal_area_sqft': round(t1_poly.area / (FT * FT), 4),
                'x_ft': [26.5, 47.0],
                'y_ft': [0.0, 37.5],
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
                'name': 'North & east hero rooftop terrace',
                'kind': 'terrace',
                'floor': 2,
                'polygon': poly_coords_mm(t2_poly),
                'clear': poly_coords_mm(t2_poly),
                'area_m2': round(t2_poly.area / 1e6, 6),
                'nominal_area_sqft': round(t2_poly.area / (FT * FT), 4),
                'x_ft': [2.5, 44.0],
                'y_ft': [2.0, 37.5],
                'east_edge_x_ft': 44.0,
                'enclosed': False,
                'roofed': False,
                'walkable': True,
                'wet': False,
                'drain': True,
            })

    # 2. Build orthogonal walls per floor
    wall_height = int(FLOOR_H_MM - 150)  # 3000 mm
    outdoor_ids = {
        'north_gully', 'covered_entry', 'verandah', 'car_porch', 'east_setback',
        'west_gully', 'south_gully', 'u_large_terrace', 's_open_terrace', 's_sunset_balcony',
    }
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
                or any(c in (2.5, 47.0) for c in (a_ft[0], b_ft[0]))
                or any(c in (2.0, 4.0, 37.5) for c in (a_ft[1], b_ft[1]))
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
        # Ground doors & sliders
        'main_double_doors': (['covered_entry', 'living_hall'], 'living_hall'),
        'drawing_north_slider': (['drawing_room', 'verandah'], None),
        'drawing_west_slider': (['drawing_room', 'living_hall'], None),
        'pooja_door': (['pooja_room', 'kitchen'], 'pooja_room'),
        'powder_room_door': (['powder_room', 'living_hall'], 'powder_room'),
        'master_bedroom_door': (['master_bedroom', 'dining_hall'], 'master_bedroom'),
        'master_bath_door': (['master_bath', 'master_bedroom'], 'master_bath'),
        'master_south_gully_door': (['master_bedroom', 'south_gully'], 'master_bedroom'),
        'store_door': (['store', 'kitchen'], 'store'),
        'wash_area_door': (['wash_area', 'kitchen'], 'wash_area'),
        'wash_east_door': (['wash_area', 'east_setback'], 'wash_area'),
        # Ground windows
        'living_north_window_w': (['living_hall', 'north_gully'], None),
        'living_north_window_e': (['living_hall', 'north_gully'], None),
        'living_covered_window': (['living_hall', 'covered_entry'], None),
        'drawing_north_window': (['drawing_room', 'verandah'], None),
        'pooja_east_window': (['pooja_room', 'car_porch'], None),
        'drawing_east_window': (['drawing_room', 'car_porch'], None),
        'kitchen_porch_window': (['kitchen', 'car_porch'], None),
        'kitchen_east_window_1': (['kitchen', 'east_setback'], None),
        'kitchen_east_window_2': (['kitchen', 'east_setback'], None),
        'powder_west_high_window': (['powder_room', 'outside'], None),
        'master_bath_west_high_window': (['master_bath', 'outside'], None),
        'master_south_window': (['master_bedroom', 'south_gully'], None),
        'store_south_window': (['store', 'south_gully'], None),
        'wash_south_window': (['wash_area', 'south_gully'], None),
        # First floor doors & sliders
        'ff_master_door': (['u_master_bedroom', 'u_family_gallery'], 'u_master_bedroom'),
        'ff_master_terrace_door': (['u_master_bedroom', 'u_large_terrace'], 'u_master_bedroom'),
        'ff_dressing_opening': (['u_master_bedroom', 'u_dressing'], None),
        'ff_ensuite_door': (['u_en_suite', 'u_dressing'], 'u_en_suite'),
        'ff_guest_bath_door': (['u_guest_bath', 'u_medium_bedroom'], 'u_guest_bath'),
        'ff_medium_bedroom_door': (['u_medium_bedroom', 'u_family_gallery'], 'u_medium_bedroom'),
        'ff_gallery_north_verandah_doors': (['u_family_gallery', 'u_large_terrace'], None),
        'ff_gallery_east_slider': (['u_family_gallery', 'u_large_terrace'], None),
        'ff_study_door': (['u_study_meditation', 'u_east_bridge'], 'u_study_meditation'),
        'ff_study_north_slider': (['u_study_meditation', 'u_large_terrace'], None),
        'ff_study_east_slider': (['u_study_meditation', 'u_large_terrace'], None),
        # First floor windows
        'ff_master_north_window_w': (['u_master_bedroom', 'outside'], None),
        'ff_master_north_window_e': (['u_master_bedroom', 'outside'], None),
        'ff_master_west_window': (['u_master_bedroom', 'outside'], None),
        'ff_ensuite_west_window_n': (['u_en_suite', 'outside'], None),
        'ff_ensuite_west_window_s': (['u_en_suite', 'outside'], None),
        'ff_guest_bath_west_window': (['u_guest_bath', 'outside'], None),
        'ff_medium_west_window': (['u_medium_bedroom', 'outside'], None),
        'ff_medium_south_window': (['u_medium_bedroom', 'outside'], None),
        'ff_stair_east_window': (['u_stair', 'u_study_meditation'], None),
        'ff_study_south_window': (['u_study_meditation', 'outside'], None),
        # Second floor doors & windows (Coastal Pavilion — wide open portal + panoramic terrace sliders + 3x2 picture windows)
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
                else 'cased' if otype in ('clear_opening_no_door', 'sliding_or_open')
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
            connects, swing = opening_connects_override.get(oid, (host['rooms'][:2], host['rooms'][0]))
            if len(connects) == 1:
                connects = [connects[0], 'outside']

            # Dimensions by opening type
            if kind == 'window':
                if any(k in oid for k in ('high_window', 'bath', 'powder', 'store_south')):
                    sill, height = 1650, 750
                elif 'pooja' in oid or 'ensuite' in oid:
                    sill, height = 1150, 1250
                elif oid in ('ff_stair_east_window', 'sf_stair_east_window'):
                    sill, height = 550, 1950
                elif 'stair_south' in oid:
                    sill, height = 450, 2250
                elif 'kitchen_porch' in oid:
                    sill, height = 1000, 1450
                elif 'kitchen' in oid or 'wash_south' in oid:
                    sill, height = 1000, 1400
                elif 'drawing_east' in oid:
                    sill, height = 0, SLIDER_HEIGHT_MM
                elif 'atrium' in oid:
                    sill, height = 550, 2000
                else:
                    sill, height = 600, 1850
            elif kind == 'entry':
                sill, height = 0, 2550
            elif kind == 'glazed':
                sill, height = 0, SLIDER_HEIGHT_MM
            elif kind == 'cased':
                sill, height = 0, (2450 if oid == 'sf_hall_portal' else 2350)
            else:
                sill, height = 0, 2250

            # Pick hinge away from closer wall end (override tucked Guest Suite & Bath doors for clean inward swing)
            best_hinge = 'start' if offset <= (w_line.length - offset - width) else 'end'
            if oid == 'ff_medium_bedroom_door':
                best_hinge = 'start'  # east jamb x=15.20 -> opens wide West into room center & tucked bath!
            elif oid == 'ff_guest_bath_door':
                best_hinge = 'end'  # west jamb x=5.90 -> swings inward away from vanity/WC!
            elif oid == 'pooja_door':
                best_hinge = 'end'  # west jamb x=33.40 -> swings cleanly against West wall, unobstructed view to East Mandir!
            elif oid == 'master_bath_door':
                best_hinge = 'end'  # west jamb x=3.60 -> swings clear of WC & shower into open west corner!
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
                'hinge': best_hinge,
                'a_ft': a_ft,
                'b_ft': b_ft,
                'wall_ref': o['wall'],
                'span_ft': [s0, s1],
                'nominal_width_ft': float(o.get('width_ft', round(abs(s1 - s0), 2))),
            }
            if oid in ('drawing_north_slider', 'drawing_west_slider') or o.get('sliding') or kind == 'glazed':
                n_pan = 2 if oid == 'sf_lobby_west_slider' else 3
                rec.update(sliding=True, slidingPanels=n_pan, transparent=True)
            if oid in ('sf_hall_north_window', 'sf_hall_east_window'):
                rec['style'] = 'coastal-picture-window'
            if oid == 'drawing_east_window':
                rec['style'] = 'modern-panoramic'
            if oid in ('ff_stair_east_window', 'sf_stair_east_window'):
                rec['style'] = 'stair-east-luxury'
            if 'stair_south' in oid:
                rec['style'] = 'stair-feature-bay'
            if 'pooja' in oid and kind == 'window':
                rec['style'] = 'sanctuary-jali'
            if o.get('double_leaf'):
                rec['doubleLeaf'] = True
            if o.get('fixed'):
                rec['fixed'] = True
            openings.append(rec)

    # 4. Compact 18-riser Jaisalmer Gold U-turn staircase (x=18.5..33.0', y=30.5..37.5', 14'6" x 7'0")
    stair_box = box_mm(*STAIR_WELL_FT)
    sx0, sy0, sx1, sy1 = stair_box.bounds

    def _stair_flight_rects_mm(f_idx: int) -> list[dict]:
        rects = []
        if f_idx < 2:
            for i in range(2):
                rects.append({'bounds': [round(v, 2) for v in box_mm(29.5, 30.5 + i * 1.75, 33.0, 30.5 + (i + 1) * 1.75).bounds]})
            rects.append({'bounds': [round(v, 2) for v in box_mm(29.5, 34.0, 33.0, 37.5).bounds]})
        for i in range(8):
            xb = 29.5 - i * 0.9375
            rects.append({'bounds': [round(v, 2) for v in box_mm(xb - 0.9375, 34.0, xb, 37.5).bounds]})
        rects.append({'bounds': [round(v, 2) for v in box_mm(18.5, 34.0, 22.0, 37.5).bounds]})
        for i in range(4):
            yb = 34.0 - i * 0.875
            rects.append({'bounds': [round(v, 2) for v in box_mm(18.5, yb - 0.875, 22.0, yb).bounds]})
        return rects

    stairs = []
    for f_idx, room_id, next_f in ((0, 'stair', 1), (1, 'u_stair', 2), (2, 's_stair_lobby', None)):
        s_box = box_mm(18.5, 30.5, 29.5, 37.5) if f_idx == 2 else stair_box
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
            'riser_count': 17,
            'riser_mm': round(float(FLOOR_H_MM) / 17.0, 2),
            'tread_mm': 285.75,
            'headroom_mm': 2550.0,
            'tread_sequence': [2, 8, 4],
            'direction': 'east-south-west-north',
            'flights': _stair_flight_rects_mm(f_idx),
        })

    # 5. Floor plates & roofs
    stair_well_f1 = box_mm(*STAIR_WELL_FT)
    stair_well_f2 = unary_union([
        box_mm(18.5, 30.5, 22.0, 37.5),
        box_mm(22.0, 34.0, 29.5, 37.5),
    ])
    plate0_outline = box_mm(0.0, 0.0, 50.0, 40.0)
    porch_cut_mm = _porch_recess_mm()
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

    # Floor 0 ceiling excludes open-to-sky perimeter gullies, 3' east strip, atrium void & stair well
    g_open_sky = unary_union([
        box_mm(0.0, 0.0, 2.5, 40.0),
        box_mm(0.0, 37.5, 50.0, 40.0),
        box_mm(47.0, 0.0, 50.0, 40.0),
        box_mm(0.0, 0.0, 21.0, 2.0),
    ])
    roof0_covered = plate0_outline.difference(unary_union([g_open_sky, void_f1, stair_well_f1]))
    roof0_exposed = roof0_covered.difference(plate1_outline)

    # Floor 1 ceiling covers F1 enclosed rooms + covered Upper North Verandah (x=26.5..36.0, y=2.0..7.5)
    u_enclosed = unary_union([
        space_polys_by_floor[1][sid]
        for sid in (
            'u_master_bedroom', 'u_dressing', 'u_en_suite', 'u_guest_bath', 'u_medium_bedroom',
            'u_study_meditation', 'u_stair', 'u_family_gallery', 'u_east_bridge',
        )
    ]).difference(void_f2)
    roof1_covered = unary_union([u_enclosed, box_mm(26.5, 2.0, 36.0, 7.5)]).difference(unary_union([void_f2, stair_well_f2]))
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

    # 6. Guards metadata (drawings / IFC / review) — ONLY 3 CRISP STRAIGHT ATRIUM EDGES!
    f1_void_edges = [
        ('west-atrium', (22.0, 30.5), (22.0, 21.0)),
        ('north-atrium', (22.0, 21.0), (29.5, 21.0)),
        ('east-atrium', (29.5, 21.0), (29.5, 30.5)),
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
        {'id': 'u-terrace-guard-n', 'owner': 'u_large_terrace', 'floor': 1, 'points': [local_mm(26.5, 0.0), local_mm(47.0, 0.0)], 'height': 1080},
        {'id': 'u-terrace-guard-e', 'owner': 'u_large_terrace', 'floor': 1, 'points': [local_mm(47.0, 0.0), local_mm(47.0, 37.5)], 'height': 1080},
        {'id': 'u-terrace-guard-s', 'owner': 'u_large_terrace', 'floor': 1, 'points': [local_mm(43.5, 37.5), local_mm(47.0, 37.5)], 'height': 1080},
        {'id': 's-terrace-guard-n', 'owner': 's_open_terrace', 'floor': 2, 'points': [local_mm(2.5, 2.0), local_mm(44.0, 2.0)], 'height': 1080},
        {'id': 's-terrace-guard-e', 'owner': 's_open_terrace', 'floor': 2, 'points': [local_mm(44.0, 2.0), local_mm(44.0, 37.5)], 'height': 1080},
        {'id': 's-terrace-guard-s-e', 'owner': 's_open_terrace', 'floor': 2, 'points': [local_mm(29.5, 37.5), local_mm(44.0, 37.5)], 'height': 1080},
        {'id': 's-sunset-guard-w', 'owner': 's_sunset_balcony', 'floor': 2, 'points': [local_mm(2.5, 7.5), local_mm(2.5, 37.5)], 'height': 1080},
        {'id': 's-sunset-guard-s', 'owner': 's_sunset_balcony', 'floor': 2, 'points': [local_mm(2.5, 37.5), local_mm(18.5, 37.5)], 'height': 1080},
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


def compile_villa_aurelia_plan(intent: dict) -> dict:
    """Compile Villa Aurelia's custom plan directly from its plan reference."""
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
            'villaAurelia': True,
            'designEdition': EDITION,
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
    sequence = meta.get('roomOrder', [])
    if sequence:
        order = {key: i for i, key in enumerate(sequence)}
        b['spaces'].sort(key=lambda s: (s['floor'], order.get(s['id'], len(order))))
    return b
