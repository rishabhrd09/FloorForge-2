"""Villa Tirumala Part 3: 3-Floor Architectural Plan Compiler (50' x 40' NE Corner Plot).

Built directly on top of Villa Tirumala (Part 1) keeping its signature NE Warm Limestone Car Porch,
North Colonnaded Raj Niwas Verandah (Makrana marble + lotus inlay + twin velvet lawns + jhoola),
4' North garden alley, 3' East gully, Double-Height Dining Atrium, and F2 Coastal Executive Studio:

  - Vertical RCC Lift Core (6'9" x 7'0" = 47.25 sq ft, x=16..22.75', y=33..40', aligned across Floors 0/1/2):
      * Placed in the Vastu-auspicious South-SW heavy zone strictly outside Brahmasthan, structurally tied
        to the 3-flight U-Staircase (x=22.75..36', y=33..40') as a single RCC shear core.
      * Clear wheelchair & patient-stretcher capable lift opening straight onto the Ground Master/Living
        Foyer, First Floor Home ICU & Atrium Gallery, and Second Floor Upper Arrival Hall.
  - Ground Floor (exact 2,000.00 sq ft partition):
      * Very Grand SW Master Suite Wing (352.0 sq ft total): pure 16' x 16' = 256.0 sq ft Master Suite,
        63.0 sq ft Grand Master Spa Bath (soaking tub, rain shower, double vanity) & 33.0 sq ft Walk-In Dressing.
      * Generous Formal Drawing Room (166.25 sq ft) + Powder Room (29.25 sq ft) + sweeping Grand Living Hall
        (369.0 sq ft) opening straight onto the Colonnaded Raj Niwas North Verandah (144.0 sq ft) via an
        11'3" 3-panel ultra-clear sliding glass door (`living_verandah_slider`).
      * Double-Height Dining Hall (126.0 sq ft), exact same 132.0 sq ft SE Modular Kitchen (11' x 12' with
        Car Porch North window & East gully windows), Expanded Walk-In Pantry & Store Room (52.0 sq ft —
        nearly 50% larger than Part 1's 35 sq ft), Wash/Utility (36.0 sq ft), NE Warm Limestone Car Porch
        (220.0 sq ft), 4' North Alley (81.0 sq ft), and 3' East Gully (60.0 sq ft).
  - First Floor (1,834.00 sq ft outline):
      * Grand First-Floor Home ICU Hall (331.5 sq ft, x=10.5..36', y=9..22' — spacious private care hall
        with 3-position profiling care bed, OLED TV wall, wellness monitor, and family lounge seating).
      * Matching Raj Niwas Verandah & Botanical Open Terrace (517.0 sq ft) paved in identical cream Makrana
        marble & 16-tile lotus pietra-dura inlay, entered from Home ICU via tall 3-panel ultra-clear glass
        sliders on both North (`f1_icu_north_slider`) and East (`f1_icu_east_slider`), plus a South slider
        (`f1_icu_south_slider`) to the Lift & Atrium Foyer.
      * Wheelchair-accessible Home ICU Spa Bath (68.25 sq ft) & Caregiver/Nurse Suite (115.5 sq ft) on West
        (strict wet-over-wet plumbing stack).
      * Enlarged SW Suite (240.0 sq ft pure 16' x 15' rectangle — +53 sq ft larger than Part 1!) with
        tucked 57.75 sq ft SW En-Suite Spa Bath.
      * Converted SE Small Guest & Study Bedroom (136.0 sq ft — single bed + computer desk + chair, NO
        attached bathroom) opening onto East Sky-Gallery & East Open Terrace.
      * Double-Height Dining Atrium (50.6 sq ft) encircled by wheelchair-wide 3'6" straight glass galleries.
  - Second Floor (1,596.00 sq ft outline):
      * Preserved 367.5 sq ft Coastal Executive Studio & TV Lounge, 132.75 sq ft Upper Lift & Arrival Hall,
        Lift landing + clean whitewashed rooftop overrun, L-shaped enclosed Stair Lobby, 70 sq ft Raised
        Louvered Glazed Sunroof, 326.0 sq ft West Shaded Coastal Pergola Sun Terrace, and 594.0 sq ft
        North & East Hero Rooftop Terrace.
  - Live Exterior Glass Door & Window Theme Switcher:
      * Olive (default), Light Oak and Sage follow the three wood-and-linen themes. Peacock Blue (the previous
        design), Monsoon Blue, Lake Teal, Warm Teak and Classic Bronze stay selectable.
"""
from __future__ import annotations

import copy
import json
from functools import lru_cache
from pathlib import Path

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

EDITION = 'villa-tirumala-part-3-first-floor-icu-lift'

# Ground-floor Living Hall <-> Raj Niwas Verandah glass slider (clear of NE Pooja Mandir!)
G_VERANDAH_SLIDER_SPAN_FT = (23.80, 31.60)   # 7'10" on y=9.0
G_VERANDAH_SLIDER_WIDTH_FT = 7.80

# First-floor Grand Home ICU Hall ultra-clear 3-panel sliding glass doors (matching Ground Verandah style!)
F1_ICU_NORTH_SLIDER_SPAN_FT = (24.00, 35.00)  # 11'0" on y=9.0 (Home ICU Hall <-> F1 Raj Niwas Verandah)
F1_ICU_EAST_SLIDER_SPAN_FT = (10.50, 20.50)   # 10'0" on x=36.0 (Home ICU Hall <-> F1 Open East Terrace)
F1_ICU_SOUTH_SLIDER_SPAN_FT = (16.50, 23.00)  # 6'6" on y=22.0 (Home ICU Hall <-> Lift & Atrium Foyer)
F1_GUEST_NORTH_SLIDER_SPAN_FT = (37.50, 43.20)  # 5'8" on y=24.0 (SE Guest Room <-> F1 East Terrace)
SLIDER_HEIGHT_MM = 2550

# NE Car Porch step-down opening (y=0..20', 220 sq ft — fits Honda City cleanly with north & east slopes + East Verandah steps!)
PORCH_CUT_VT3_FT = (39.32, 0.24, 49.76, 19.68)
NORTH_GATE_NOTCH_VT3_FT = (40.35, 0.0, 48.75, 0.24)
EAST_GATE_NOTCH_VT3_FT = (49.76, 1.00, 50.0, 18.60)
EAST_GULLY_STEP_NOTCH_VT3_FT = (47.18, 19.68, 49.45, 20.60)
CAR_CENTER_VT3_FT = (44.80, 12.10)

# Unified South-SW RCC Lift + Stair Core (100% vertically aligned across Floors 0, 1, 2!)
LIFT_SHAFT_FT = (16.0, 33.0, 22.75, 40.0)     # 6'9" x 7'0" = 47.25 sq ft (9" wider than the first edition)
LIFT_DOOR_FT = (17.8165, 20.9335)             # 950 mm clear, the widest centre-opening pair this shaft can park
STAIR_WELL_FT = (22.75, 33.0, 36.0, 40.0)     # 13'3" x 7'0" = 92.75 sq ft (3.25' + 6.75' + 3.25' U-stair)

# Stair setting-out. 18 risers of 175 mm; every going is at least 250 mm (NBC 2016 residential minimum).
STAIR_INNER_FT = (26.0, 32.75, 36.5)          # west edge, east edge, south edge of the open well
STAIR_TREADS = (3, 8, 4)                      # goings per flight, plus the two quarter landings
STAIR_END_GOING_FT = 3.5 / 4.0                # 266.7 mm goings on the two short flights
STAIR_LONG_GOING_FT = 6.75 / 8.0              # 257.2 mm goings on the long south flight
STAIR_START_Y_FT = 36.5 - 3 * STAIR_END_GOING_FT  # first riser of flight 1 (y = 33.875')

# Pure rectangular Double-Height Dining Atrium (F1) + Extended Outdoor Louvered Sunroof (F2).
# The second-floor stair walls stand half a wall outside the well, so their plaster face is
# exactly in line with the edge of the flights below: no railing is needed beside a wall.
ATRIUM_VOID_FT = (26.0, 25.5, 32.75, 33.0)    # 6'9" x 7'6" = 50.63 sq ft
SUNROOF_VOID_FT = (26.25, 25.5, 32.75, 36.25) # 6'6" x 10'9" = 69.88 sq ft outdoor louvered sunroof

FINISHES = {
    'source': 'villa-tirumala-part-3-first-floor-icu-lift',
    'default_window_theme': 'olive',
    'walls': {'reference': 'Warm whitewash · olive joinery, with the previous Peacock Blue scheme selectable', 'color': '#f7f5f0', 'coping': '#fbfaf7'},
    'verandah': 'Colonnaded Raj Niwas Makrana marble & 16-tile lotus pietra-dura inlay replicated on BOTH Ground Verandah and First Floor Home ICU Verandah/Open Terrace',
    'lift': "6'9\" x 7'0\" Vastu South-SW wheelchair & stretcher-capable residential lift (950 mm clear door) paired with an oak-and-plaster staircase around one RCC core across Floors 0, 1 & 2",
    'car_porch': 'Warm Limestone (flagstone) 4x4 stretcher-bond paver slabs on NE car porch & both outside vehicle slopes',
    'interiors': 'Grand 331.5 sq ft First-Floor Home ICU Hall (3-position profiling care bed + family lounge), 344 sq ft Ground SW Grand Master Wing, 245 sq ft NW Separate Formal Drawing Room touching North wall, open connected Living (307.25 sf) + Double-Height Dining (110 sf, shifted cleanly away from stairs) + Widened 156 sf Open Chef Kitchen (cream quartzite worktops, olive framed cupboards & fluted-oak breakfast island), NE Pooja Mandir, 5-ft Grand East Double Entry off Colonnaded East Entrance Verandah, 38.25 sq ft Common Bathroom, 52 sq ft Expanded Pantry/Store, 240 sq ft Enlarged First-Floor SW Suite, 136 sq ft SE Single-Bed Guest/Study Room, & F2 Coastal Studio',
}


def porch_recess_vt3_mm() -> Polygon:
    return unary_union([
        box_mm(*PORCH_CUT_VT3_FT),
        box_mm(*NORTH_GATE_NOTCH_VT3_FT),
        box_mm(*EAST_GATE_NOTCH_VT3_FT),
        box_mm(*EAST_GULLY_STEP_NOTCH_VT3_FT),
    ])


def void_f1_mm() -> Polygon:
    return box_mm(*ATRIUM_VOID_FT)


def void_f2_mm() -> Polygon:
    return box_mm(*SUNROOF_VOID_FT)


def stair_void_f1_mm() -> Polygon:
    """Slab opening over the ground flights: the full well less the strip the next flight starts on."""
    return box_mm(*STAIR_WELL_FT).difference(box_mm(32.75, 33.0, 36.0, STAIR_START_Y_FT))


def stair_void_f2_mm() -> Polygon:
    """L-shaped enclosed stair on the second floor, measured to the centre of its two inner walls."""
    return unary_union([
        box_mm(22.75, 33.0, 26.25, 40.0),
        box_mm(26.25, 36.25, 32.75, 40.0),
    ])


def lift_shaft_mm() -> Polygon:
    return box_mm(*LIFT_SHAFT_FT)


def f1_outline_mm() -> Polygon:
    return unary_union([
        box_mm(0.0, 2.0, 23.0, 40.0),
        box_mm(23.0, 0.0, 47.0, 40.0),
    ])


def f2_outline_mm() -> Polygon:
    return box_mm(2.0, 2.0, 44.0, 40.0)


def room_kind_map() -> dict[str, str]:
    return {
        # Ground floor (exact 2,000.00 sq ft — NW Drawing Room flush to North wall + dual North & East Entrance Verandahs!)
        'covered_entry': 'outer-lobby',
        'verandah': 'veranda',
        'east_verandah': 'veranda',
        'car_porch': 'outer-lobby',
        'east_setback': 'courtyard',
        'drawing_room': 'drawing-room',
        'powder_room': 'powder-room',
        'living_hall': 'living',
        'master_bath': 'bathroom',
        'master_dressing': 'dress',
        'master_bedroom': 'bedroom',
        'bedroom_entry': 'inner-lobby',
        'dining_hall': 'dining',
        'kitchen': 'kitchen',
        'store': 'store',
        'wash_area': 'utility',
        'lift': 'lift-shaft',
        'stair': 'stair',
        # First floor (Grand Home ICU Hall + Open Raj Niwas Terrace + Enlarged SW Suite + SE Guest/Study Room)
        'u_caregiver': 'bedroom',
        'u_icu_bath': 'bathroom',
        'u_guest_bath': 'bathroom',
        'u_medium_bedroom': 'bedroom',
        'u_home_icu': 'care-room',
        'u_family_gallery': 'inner-lobby',
        'u_open_to_below': 'void',
        'u_east_bridge': 'inner-lobby',
        'u_guest_study': 'bedroom',
        'u_lift': 'lift-shaft',
        'u_stair': 'stair',
        'u_large_terrace': 'terrace',
        # Second floor (Coastal Pavilion + Lift + L-Stair + Extended Sunroof + Rooftop Terraces)
        's_office_tv_hall': 'family',
        's_lobby_passage': 'inner-lobby',
        's_lift': 'lift-shaft',
        's_stair_lobby': 'stair',
        's_raised_rooflight': 'void',
        's_sunset_balcony': 'terrace',
        's_open_terrace': 'terrace',
    }


def _space_polygon_mm(sid: str, x0_ft: float, y0_ft: float, x1_ft: float, y1_ft: float) -> Polygon:
    if sid == 'living_hall':
        return unary_union([
            box_mm(8.5, 14.0, 17.5, 18.5),
            box_mm(17.5, 9.0, 35.0, 20.0),
            box_mm(16.0, 18.5, 35.0, 20.0),
            box_mm(16.0, 20.0, 34.0, 24.0),
        ])
    if sid == 'dining_hall':
        return unary_union([
            box_mm(22.0, 24.0, 34.0, 33.0),
            box_mm(34.0, 32.0, 36.0, 33.0),
        ])
    if sid == 'u_open_to_below':
        return void_f1_mm()
    if sid == 'u_family_gallery':
        return unary_union([
            box_mm(10.5, 22.0, 26.0, 25.0),
            box_mm(16.0, 25.0, 26.0, 33.0),
            box_mm(26.0, 22.0, 36.0, 25.5),
        ])
    if sid == 'u_east_bridge':
        return box_mm(32.75, 25.5, 36.0, STAIR_START_Y_FT)
    if sid == 'u_stair':
        return stair_void_f1_mm()
    if sid == 'u_large_terrace':
        occupied = unary_union([
            box_mm(0.0, 2.0, 10.5, 13.0),
            box_mm(0.0, 13.0, 10.5, 19.5),
            box_mm(0.0, 19.5, 10.5, 25.0),
            box_mm(0.0, 25.0, 16.0, 40.0),
            box_mm(10.5, 9.0, 36.0, 22.0),
            box_mm(10.5, 22.0, 26.0, 25.0),
            box_mm(16.0, 25.0, 26.0, 33.0),
            box_mm(26.0, 22.0, 36.0, 25.5),
            void_f1_mm(),
            box_mm(32.75, 25.5, 36.0, STAIR_START_Y_FT),
            box_mm(36.0, 24.0, 44.5, 40.0),
            box_mm(*LIFT_SHAFT_FT),
            box_mm(*STAIR_WELL_FT),
        ])
        return f1_outline_mm().difference(occupied)
    if sid == 's_stair_lobby':
        return stair_void_f2_mm()
    if sid == 's_lobby_passage':
        return box_mm(11.5, 24.0, 26.25, 33.0)
    if sid == 's_raised_rooflight':
        return void_f2_mm()
    if sid == 's_sunset_balcony':
        return unary_union([
            box_mm(2.0, 9.0, 11.5, 40.0),
            box_mm(11.5, 33.0, 16.0, 40.0),
        ])
    if sid == 's_open_terrace':
        occupied = unary_union([
            box_mm(11.5, 9.0, 36.0, 24.0),
            box_mm(11.5, 24.0, 26.25, 33.0),
            box_mm(*LIFT_SHAFT_FT),
            stair_void_f2_mm(),
            void_f2_mm(),
            box_mm(2.0, 9.0, 11.5, 40.0),
            box_mm(11.5, 33.0, 16.0, 40.0),
        ])
        return f2_outline_mm().difference(occupied)
    return box_mm(x0_ft, y0_ft, x1_ft, y1_ft)


def build_villa_tirumala_part3_plan_reference() -> dict:
    """Authoritative 3-floor coordinate specification for Villa Tirumala Part 3."""
    return {
        'sample_id': 'villa-tirumala-part-3',
        'title': 'Villa Tirumala Part 3',
        'based_on': 'villa-tirumala',
        'inspired_by': ['villa-tirumala', 'villa-tirumala-part-2', 'bungalow-lake-city'],
        'villa_tirumala_part3_aesthetics': copy.deepcopy(FINISHES),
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
            'default_window_theme': 'olive',
            'lift': {
                'shaft_x_ft': [16.0, 22.75],
                'shaft_y_ft': [33.0, 40.0],
                'area_sqft': 47.25,
                'door_wall': 'y=33.0',
                'door_span_ft': list(LIFT_DOOR_FT),
                'clear_door_mm': 950,
                'vastu_zone': 'South-SW heavy structural core (strictly outside Brahmasthan)',
                'capacity': '8-passenger / wheelchair & stretcher home lift',
            },
            'double_height_atrium': {
                'atrium_void_ft': list(ATRIUM_VOID_FT),
                'f1_void_area_sqft': 50.625,
                'f2_skylight_area_sqft': 69.875,
            },
            'stair': {
                'type': 'U-turn 3-flight stair with oak treads, paired with the RCC lift core',
                'well_x_ft': [22.75, 36.0],
                'well_y_ft': [33.0, 40.0],
                'flight_width_ft': 3.25,
                'tread_sequence': list(STAIR_TREADS),
                'riser_mm': 175.0,
                'going_mm': [round(STAIR_END_GOING_FT * FT, 1), round(STAIR_LONG_GOING_FT * FT, 1)],
                'guards': 'glass and timber on the open well side only; never beside a wall',
            },
        },
        'floors': {
            'ground': {
                'level': 0,
                'name': 'Ground Floor',
                'rooms': {
                    'covered_entry': {'name': 'Covered north entry portico', 'x_ft': [17.5, 23.0], 'y_ft': [0.0, 9.0], 'area_sqft': 49.5},
                    'verandah': {'name': 'Colonnaded Raj Niwas verandah', 'x_ft': [23.0, 39.0], 'y_ft': [0.0, 9.0], 'area_sqft': 144.0},
                    'east_verandah': {'name': 'East entrance verandah', 'x_ft': [35.0, 39.0], 'y_ft': [9.0, 20.0], 'area_sqft': 44.0},
                    'car_porch': {'name': 'Warm limestone car porch', 'x_ft': [39.0, 50.0], 'y_ft': [0.0, 20.0], 'area_sqft': 220.0},
                    'east_setback': {'name': 'East garden gully (3′)', 'x_ft': [47.0, 50.0], 'y_ft': [20.0, 40.0], 'area_sqft': 60.0},
                    'drawing_room': {'name': 'NW separate formal drawing room', 'x_ft': [0.0, 17.5], 'y_ft': [0.0, 14.0], 'area_sqft': 245.0},
                    'powder_room': {'name': 'Common bathroom', 'x_ft': [0.0, 8.5], 'y_ft': [14.0, 18.5], 'area_sqft': 38.25},
                    'living_hall': {'name': 'Central living hall & NE Pooja Mandir', 'x_ft': [8.5, 35.0], 'y_ft': [9.0, 24.0], 'area_sqft': 307.25},
                    'master_bath': {'name': 'Grand master spa bath', 'x_ft': [0.0, 10.5], 'y_ft': [18.5, 24.0], 'area_sqft': 57.75},
                    'master_dressing': {'name': 'Walk-in dressing', 'x_ft': [10.5, 16.0], 'y_ft': [18.5, 24.0], 'area_sqft': 30.25},
                    'master_bedroom': {'name': 'Very grand ground master suite', 'x_ft': [0.0, 16.0], 'y_ft': [24.0, 40.0], 'area_sqft': 256.0},
                    'bedroom_entry': {'name': 'Lift & master foyer', 'x_ft': [16.0, 22.0], 'y_ft': [24.0, 33.0], 'area_sqft': 54.0},
                    'dining_hall': {'name': 'Open double-height dining hall', 'x_ft': [22.0, 36.0], 'y_ft': [24.0, 33.0], 'area_sqft': 110.0},
                    'kitchen': {'name': 'Open SE modular kitchen & island', 'x_ft': [34.0, 47.0], 'y_ft': [20.0, 32.0], 'area_sqft': 156.0},
                    'store': {'name': 'Expanded walk-in pantry & store', 'x_ft': [36.0, 42.5], 'y_ft': [32.0, 40.0], 'area_sqft': 52.0},
                    'wash_area': {'name': 'Wash & utility', 'x_ft': [42.5, 47.0], 'y_ft': [32.0, 40.0], 'area_sqft': 36.0},
                    'lift': {'name': 'Residential lift (6′9″ × 7′)', 'x_ft': [16.0, 22.75], 'y_ft': [33.0, 40.0], 'area_sqft': 47.25},
                    'stair': {'name': 'Oak & plaster staircase', 'x_ft': [22.75, 36.0], 'y_ft': [33.0, 40.0], 'area_sqft': 92.75},
                },
                'walls_ft': [
                    # Outer Ground Floor house envelope (NW Drawing Room touching y=0.0' North wall + recessed East Entrance Verandah at x=35.0'!)
                    [[0.0, 0.0], [17.5, 0.0]],       # NW Drawing Room flush against North wall (zero gully gap!)
                    [[17.5, 0.0], [17.5, 9.0]],      # Drawing Room East wall facing North Covered Entry Portico
                    [[17.5, 9.0], [35.0, 9.0]],      # Central Living Hall North wall (Main doors + Raj Niwas slider + NE Pooja Mandir!)
                    [[35.0, 9.0], [35.0, 20.0]],     # Recessed East Entrance Wall (NE Pooja Mandir + 5'0" Grand East Double Entry!)
                    [[35.0, 20.0], [47.0, 20.0]],    # East Verandah return + Kitchen North wall (flush straight line!)
                    [[47.0, 20.0], [47.0, 40.0]],
                    [[0.0, 40.0], [47.0, 40.0]],
                    [[0.0, 0.0], [0.0, 40.0]],       # Full West facade touching North wall at (0,0)
                    # Interior partitions (completely separate NW Drawing Room + Common Bath + preserved Kitchen West wall + open Lift portal!)
                    [[0.0, 14.0], [17.5, 14.0]],     # Solid South wall separating Drawing Room from Common Bath & Living Hall
                    [[17.5, 9.0], [17.5, 14.0]],     # Solid East wall separating Drawing Room from Central Living Hall (small door!)
                    [[8.5, 14.0], [8.5, 18.5]],      # Common bathroom East wall (entry from Central Living Hall!)
                    [[0.0, 18.5], [16.0, 18.5]],     # Grand Master Wing north wall
                    [[10.5, 18.5], [10.5, 24.0]],    # Master Spa Bath / Walk-in Dressing
                    [[16.0, 18.5], [16.0, 40.0]],    # Master Wing / Lift & Master Foyer & Lift West wall
                    [[0.0, 24.0], [16.0, 24.0]],     # Master Bath & Dressing / Master Bedroom
                    [[16.0, 33.0], [17.5705, 33.0]],   # Lift shaft NW pier (its 75 mm square cap ends at the 950 mm portal)
                    [[21.1795, 33.0], [22.75, 33.0]],  # Lift shaft NE pier
                    [[22.75, 33.0], [22.75, 40.0]],    # Lift / Staircase shared RCC shear wall
                    [[36.0, 32.0], [47.0, 32.0]],    # Open Kitchen / Expanded Store & Wash wall (Kitchen-Dining completely open!)
                    [[36.0, 32.0], [36.0, 40.0]],    # Stair / Expanded Store wall
                    [[42.5, 32.0], [42.5, 40.0]],    # Store / Wash wall
                ],
                'doors': [
                    {'id': 'main_double_doors', 'wall': 'y=9.0', 'span_ft': [18.25, 22.75], 'type': 'double_door', 'width_ft': 4.5},
                    {'id': 'living_verandah_slider', 'wall': 'y=9.0', 'span_ft': list(G_VERANDAH_SLIDER_SPAN_FT), 'type': 'sliding_glass_door', 'width_ft': G_VERANDAH_SLIDER_WIDTH_FT},
                    {'id': 'east_grand_doors', 'wall': 'x=35.0', 'span_ft': [13.70, 18.70], 'type': 'double_door', 'width_ft': 5.0},
                    {'id': 'drawing_verandah_door', 'wall': 'x=17.5', 'span_ft': [4.60, 8.00], 'type': 'door', 'width_ft': 3.4},
                    {'id': 'drawing_living_door', 'wall': 'x=17.5', 'span_ft': [10.20, 13.20], 'type': 'door', 'width_ft': 3.0},
                    {'id': 'powder_room_door', 'wall': 'x=8.5', 'span_ft': [14.90, 17.60], 'type': 'door', 'width_ft': 2.7},
                    {'id': 'master_bedroom_door', 'wall': 'x=16.0', 'span_ft': [26.20, 29.60], 'type': 'door', 'width_ft': 3.4},
                    {'id': 'master_dressing_portal', 'wall': 'y=24.0', 'span_ft': [11.00, 14.00], 'type': 'clear_opening_no_door', 'width_ft': 3.0},
                    {'id': 'master_bath_door', 'wall': 'x=10.5', 'span_ft': [19.80, 22.50], 'type': 'door', 'width_ft': 2.7},
                    {'id': 'store_door', 'wall': 'y=32.0', 'span_ft': [37.60, 40.60], 'type': 'door', 'width_ft': 3.0},
                    {'id': 'wash_area_door', 'wall': 'y=32.0', 'span_ft': [43.30, 46.10], 'type': 'door', 'width_ft': 2.8},
                    {'id': 'wash_east_door', 'wall': 'x=47.0', 'span_ft': [34.50, 37.50], 'type': 'door', 'width_ft': 3.0},
                ],
                'windows': [
                    {'id': 'drawing_north_window_w', 'wall': 'y=0.0', 'span_ft': [2.00, 7.60], 'width_ft': 5.6},
                    {'id': 'drawing_north_window_e', 'wall': 'y=0.0', 'span_ft': [9.80, 15.40], 'width_ft': 5.6},
                    {'id': 'drawing_west_window', 'wall': 'x=0.0', 'span_ft': [3.80, 10.20], 'width_ft': 6.4},
                    {'id': 'powder_west_window', 'wall': 'x=0.0', 'span_ft': [15.00, 17.50], 'width_ft': 2.5},
                    {'id': 'master_bath_west_window', 'wall': 'x=0.0', 'span_ft': [19.80, 22.80], 'width_ft': 3.0},
                    {'id': 'master_west_window', 'wall': 'x=0.0', 'span_ft': [28.00, 36.00], 'width_ft': 8.0},
                    {'id': 'master_south_window', 'wall': 'y=40.0', 'span_ft': [4.00, 12.00], 'width_ft': 8.0},
                    {'id': 'kitchen_porch_window', 'wall': 'y=20.0', 'span_ft': [40.20, 45.60], 'width_ft': 5.4},
                    {'id': 'kitchen_east_window_1', 'wall': 'x=47.0', 'span_ft': [21.80, 25.40], 'width_ft': 3.6},
                    {'id': 'kitchen_east_window_2', 'wall': 'x=47.0', 'span_ft': [27.40, 30.80], 'width_ft': 3.4},
                ],
            },
            'first': {
                'level': 1,
                'name': 'First Floor',
                'rooms': {
                    'caregiver': {'name': 'ICU caregiver / nurse suite', 'x_ft': [0.0, 10.5], 'y_ft': [2.0, 13.0], 'area_sqft': 115.5},
                    'icu_bath': {'name': 'Barrier-free Home ICU spa bath', 'x_ft': [0.0, 10.5], 'y_ft': [13.0, 19.5], 'area_sqft': 68.25},
                    'guest_bath': {'name': 'Enlarged SW suite spa bath', 'x_ft': [0.0, 10.5], 'y_ft': [19.5, 25.0], 'area_sqft': 57.75},
                    'medium_bedroom': {'name': 'Enlarged SW master suite', 'x_ft': [0.0, 16.0], 'y_ft': [25.0, 40.0], 'area_sqft': 240.0},
                    'home_icu': {'name': 'Grand first-floor Home ICU hall', 'x_ft': [10.5, 36.0], 'y_ft': [9.0, 22.0], 'area_sqft': 331.5},
                    'family_gallery': {'name': 'Lift foyer & atrium gallery', 'x_ft': [10.5, 36.0], 'y_ft': [22.0, 33.0], 'area_sqft': 161.5},
                    'open_to_below': {'name': 'Double-height dining atrium', 'x_ft': [26.0, 32.75], 'y_ft': [25.5, 33.0], 'area_sqft': 50.625},
                    'east_bridge': {'name': 'East sky-gallery', 'x_ft': [32.75, 36.0], 'y_ft': [25.5, STAIR_START_Y_FT], 'area_sqft': 27.219},
                    'guest_study': {'name': 'SE guest & study bedroom (no bath)', 'x_ft': [36.0, 44.5], 'y_ft': [24.0, 40.0], 'area_sqft': 136.0},
                    'lift': {'name': 'Residential lift (6′9″ × 7′)', 'x_ft': [16.0, 22.75], 'y_ft': [33.0, 40.0], 'area_sqft': 47.25},
                    'stair': {'name': 'Oak & plaster staircase', 'x_ft': [22.75, 36.0], 'y_ft': [33.0, 40.0], 'area_sqft': 89.906},
                },
                'walls_ft': [
                    # Outer First Floor enclosed envelope (leaving 507+ sf Raj Niwas Verandah & Open Botanical Terrace!)
                    [[0.0, 2.0], [10.5, 2.0]],
                    [[10.5, 2.0], [10.5, 9.0]],
                    [[10.5, 9.0], [36.0, 9.0]],      # Grand Home ICU Hall North Verandah Glass Wall
                    [[36.0, 9.0], [36.0, 24.0]],     # Grand Home ICU Hall East Open Terrace Glass Wall + East Bridge East wall
                    [[36.0, 24.0], [44.5, 24.0]],    # SE Guest/Study Room North Terrace Wall
                    [[44.5, 24.0], [44.5, 40.0]],    # SE Guest/Study Room East Wall
                    [[0.0, 40.0], [44.5, 40.0]],     # Continuous South Rear Facade (zero South stair windows!)
                    [[0.0, 2.0], [0.0, 40.0]],       # Continuous Straight West Facade
                    # Interior partitions
                    [[0.0, 13.0], [10.5, 13.0]],     # Caregiver / ICU Spa Bath
                    [[0.0, 19.5], [10.5, 19.5]],     # ICU Spa Bath / SW Suite Spa Bath
                    [[10.5, 9.0], [10.5, 25.0]],     # Straight West wet & caregiver stack wall (aligned over Ground x=10.5!)
                    [[0.0, 25.0], [16.0, 25.0]],     # Enlarged SW Master Suite North wall
                    [[16.0, 25.0], [16.0, 40.0]],    # SW Suite East wall + Lift West wall
                    [[10.5, 22.0], [36.0, 22.0]],    # Grand Home ICU Hall South wall (slider + OLED TV wall!)
                    [[16.0, 33.0], [17.5705, 33.0]],   # Lift shaft NW pier (its 75 mm square cap ends at the 950 mm portal)
                    [[21.1795, 33.0], [22.75, 33.0]],  # Lift shaft NE pier
                    [[22.75, 33.0], [22.75, 40.0]],    # Lift / Stair shared RCC shear wall
                    [[36.0, 24.0], [36.0, 40.0]],    # SE Guest/Study Room West wall / Stair East wall
                ],
                'doors': [
                    {'id': 'ff_caregiver_icu_door', 'wall': 'x=10.5', 'span_ft': [9.75, 12.50], 'type': 'door', 'width_ft': 2.75},
                    {'id': 'ff_icu_bath_door', 'wall': 'x=10.5', 'span_ft': [14.50, 18.00], 'type': 'door', 'width_ft': 3.5},
                    {'id': 'f1_icu_north_slider', 'wall': 'y=9.0', 'span_ft': list(F1_ICU_NORTH_SLIDER_SPAN_FT), 'type': 'sliding_glass_door', 'width_ft': 11.0},
                    {'id': 'f1_icu_east_slider', 'wall': 'x=36.0', 'span_ft': list(F1_ICU_EAST_SLIDER_SPAN_FT), 'type': 'sliding_glass_door', 'width_ft': 10.0},
                    {'id': 'f1_icu_south_slider', 'wall': 'y=22.0', 'span_ft': list(F1_ICU_SOUTH_SLIDER_SPAN_FT), 'type': 'sliding_glass_door', 'width_ft': 6.5},
                    {'id': 'ff_guest_bath_door', 'wall': 'y=25.0', 'span_ft': [3.40, 6.00], 'type': 'door', 'width_ft': 2.6},
                    {'id': 'ff_medium_bedroom_door', 'wall': 'y=25.0', 'span_ft': [11.40, 14.60], 'type': 'door', 'width_ft': 3.2},
                    {'id': 'ff_guest_study_door', 'wall': 'x=36.0', 'span_ft': [26.20, 29.20], 'type': 'door', 'width_ft': 3.0},
                    {'id': 'f1_guest_north_slider', 'wall': 'y=24.0', 'span_ft': list(F1_GUEST_NORTH_SLIDER_SPAN_FT), 'type': 'sliding_glass_door', 'width_ft': 5.7},
                ],
                'windows': [
                    {'id': 'ff_caregiver_north_window', 'wall': 'y=2.0', 'span_ft': [2.40, 8.00], 'width_ft': 5.6},
                    {'id': 'ff_caregiver_west_window', 'wall': 'x=0.0', 'span_ft': [4.60, 10.20], 'width_ft': 5.6},
                    {'id': 'ff_icu_bath_west_window', 'wall': 'x=0.0', 'span_ft': [14.80, 17.80], 'width_ft': 3.0},
                    {'id': 'ff_guest_bath_west_window', 'wall': 'x=0.0', 'span_ft': [20.90, 23.60], 'width_ft': 2.7},
                    {'id': 'f1_icu_north_window', 'wall': 'y=9.0', 'span_ft': [12.25, 21.25], 'width_ft': 9.0},
                    {'id': 'ff_medium_west_window', 'wall': 'x=0.0', 'span_ft': [28.40, 36.80], 'width_ft': 8.4},
                    {'id': 'ff_medium_south_window', 'wall': 'y=40.0', 'span_ft': [3.40, 11.80], 'width_ft': 8.4},
                    {'id': 'ff_guest_study_east_window', 'wall': 'x=44.5', 'span_ft': [28.00, 35.20], 'width_ft': 7.2},
                    {'id': 'ff_guest_study_south_window', 'wall': 'y=40.0', 'span_ft': [38.00, 42.60], 'width_ft': 4.6},
                ],
            },
            'second': {
                'level': 2,
                'name': 'Second Floor',
                'rooms': {
                    'office_tv_hall': {'name': 'Executive office & coastal TV lounge', 'x_ft': [11.5, 36.0], 'y_ft': [9.0, 24.0], 'area_sqft': 367.5},
                    'lobby_passage': {'name': 'Upper lift & arrival hall', 'x_ft': [11.5, 26.25], 'y_ft': [24.0, 33.0], 'area_sqft': 132.75},
                    'lift': {'name': 'Residential lift (6′9″ × 7′)', 'x_ft': [16.0, 22.75], 'y_ft': [33.0, 40.0], 'area_sqft': 47.25},
                    'stair_lobby': {'name': 'Stair lobby', 'x_ft': [22.75, 32.75], 'y_ft': [33.0, 40.0], 'area_sqft': 48.875},
                    'raised_rooflight': {'name': 'Raised louvered glazed sunroof', 'x_ft': [26.25, 32.75], 'y_ft': [25.5, 36.25], 'area_sqft': 69.875},
                    'sunset_balcony': {'name': 'West shaded pergola sun terrace', 'x_ft': [2.0, 16.0], 'y_ft': [9.0, 40.0], 'area_sqft': 326.0},
                },
                'walls_ft': [
                    [[11.5, 9.0], [36.0, 9.0]],
                    [[36.0, 9.0], [36.0, 24.0]],
                    [[11.5, 24.0], [36.0, 24.0]],
                    [[11.5, 9.0], [11.5, 33.0]],
                    [[11.5, 33.0], [17.5705, 33.0]],   # Upper arrival South wall + Lift NW pier
                    [[21.1795, 33.0], [22.75, 33.0]],  # Lift shaft NE pier
                    [[16.0, 33.0], [16.0, 40.0]],
                    [[22.75, 33.0], [22.75, 40.0]],
                    [[26.25, 24.0], [26.25, 36.25]],  # stair walls: plaster face flush with the flights below
                    [[26.25, 36.25], [32.75, 36.25]],
                    [[16.0, 40.0], [32.75, 40.0]],
                    [[32.75, 36.25], [32.75, 40.0]],
                ],
                'doors': [
                    {'id': 'sf_hall_portal', 'wall': 'y=24.0', 'span_ft': [13.00, 21.50], 'type': 'clear_opening_no_door', 'width_ft': 8.5},
                    {'id': 'sf_hall_west_slider', 'wall': 'x=11.5', 'span_ft': [10.50, 22.00], 'type': 'sliding_glass_door', 'width_ft': 11.5},
                    {'id': 'sf_lobby_west_slider', 'wall': 'x=11.5', 'span_ft': [25.25, 31.75], 'type': 'sliding_glass_door', 'width_ft': 6.5},
                    {'id': 'sf_hall_north_slider', 'wall': 'y=9.0', 'span_ft': [25.00, 33.50], 'type': 'sliding_glass_door', 'width_ft': 8.5},
                ],
                'windows': [
                    {'id': 'sf_hall_north_window', 'wall': 'y=9.0', 'span_ft': [13.25, 20.75], 'width_ft': 7.5},
                    {'id': 'sf_hall_east_window', 'wall': 'x=36.0', 'span_ft': [16.50, 22.00], 'width_ft': 5.5},
                    {'id': 'sf_lobby_atrium_window', 'wall': 'x=26.25', 'span_ft': [26.00, 32.00], 'width_ft': 6.0},
                    {'id': 'sf_stair_east_window', 'wall': 'x=32.75', 'span_ft': [37.00, 39.50], 'width_ft': 2.5},
                ],
            },
        },
    }


@lru_cache(maxsize=1)
def _load_t12_colony_meta() -> dict:
    brief_path = Path(__file__).resolve().parent.parent / 'examples/gallery/briefs/tirumala-12.json'
    brief = json.loads(brief_path.read_text(encoding='utf-8'))
    return brief['customPlan'].get('tirumalaMeta', {})


def coordinate_levels(b: dict, plan: dict) -> None:
    """Populate Villa Tirumala Part 3's exact 3-floor geometry into building dict `b`."""
    meta = plan.get('tirumalaMeta', {})
    ref = meta.get('planReference') or build_villa_tirumala_part3_plan_reference()

    b['projectId'] = 'villa-tirumala-part-3'
    b['brief']['floor_height_mm'] = int(FLOOR_H_MM)
    b['brief']['plinth_mm'] = int(PLINTH_MM)
    b['brief']['storeys'] = 3
    b['brief']['bedrooms'] = 4
    b['storeys'] = 3
    b['planning']['tirumala7'] = True
    b['planning']['villaTirumalaPart3'] = True
    b['planning']['designEdition'] = EDITION
    b['planning']['villaTirumalaPart3Finishes'] = copy.deepcopy(FINISHES)
    b['planning']['villaTirumalaPart3Spec'] = {
        'basedOn': 'villa-tirumala',
        'defaultWindowTheme': 'olive',
        'groundMasterWingSqFt': 344.0,
        'groundDrawingRoomSqFt': 245.0,
        'groundCommonBathSqFt': 38.25,
        'groundLivingHallSqFt': 307.25,
        'groundDiningHallSqFt': 110.0,
        'groundEastVerandahSqFt': 44.0,
        'groundStoreSqFt': 52.0,
        'groundKitchenSqFt': 156.0,
        'firstFloorHomeIcuSqFt': 331.5,
        'firstFloorSwSuiteSqFt': 240.0,
        'firstFloorGuestStudySqFt': 136.0,
        'liftShaftSqFt': 47.25,
        'liftClearDoorMm': 950,
        'liftShaftFt': list(LIFT_SHAFT_FT),
        'doubleHeightAtriumSqFt': 50.625,
        'skylightSqFt': 69.875,
    }

    kind_map = room_kind_map()
    spaces: list[dict] = []
    walls: list[dict] = []
    openings: list[dict] = []

    void_f1 = void_f1_mm()
    void_f2 = void_f2_mm()
    lift_mm = lift_shaft_mm()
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

            open_sky_space = raw_id in ('outside_gully', 'east_setback')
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
                'walkable': spec['floor'] and raw_id not in ('open_to_below', 'raised_rooflight', 'lift'),
                'wet': spec['wet'],
                'drain': kind in ('bathroom', 'powder-room', 'utility') or open_sky_space or raw_id == 'sunset_balcony',
            }
            if open_sky_space:
                rec['openToSky'] = True
            if raw_id in ('caregiver', 'guest_study'):
                rec['bedType'] = 'single'
            if raw_id in ('open_to_below', 'raised_rooflight'):
                rec['openToBelow'] = True
            if raw_id == 'raised_rooflight':
                rec['glassCover'] = True
            spaces.append(rec)

        if f_idx == 1:
            t1_poly = _space_polygon_mm('u_large_terrace', 10.5, 0.0, 47.0, 40.0)
            assert t1_poly.geom_type == 'Polygon' and len(t1_poly.interiors) == 0
            space_polys_by_floor[1]['u_large_terrace'] = t1_poly
            spaces.append({
                'id': 'u_large_terrace',
                'pdf_id': 'large_terrace',
                'floorId': 'floor-1',
                'name': 'Upper Raj Niwas verandah & open terrace',
                'kind': 'terrace',
                'floor': 1,
                'polygon': poly_coords_mm(t1_poly),
                'clear': poly_coords_mm(t1_poly),
                'area_m2': round(t1_poly.area / 1e6, 6),
                'nominal_area_sqft': round(t1_poly.area / (FT * FT), 4),
                'x_ft': [10.5, 47.0],
                'y_ft': [0.0, 40.0],
                'east_edge_x_ft': 47.0,
                'enclosed': False,
                'roofed': False,
                'walkable': True,
                'wet': False,
                'drain': True,
            })

        if f_idx == 2:
            t2_poly = _space_polygon_mm('s_open_terrace', 2.0, 2.0, 44.0, 40.0)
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
                'x_ft': [2.0, 44.0],
                'y_ft': [2.0, 40.0],
                'east_edge_x_ft': 44.0,
                'enclosed': False,
                'roofed': False,
                'walkable': True,
                'wet': False,
                'drain': True,
            })

    # 2. Orthogonal walls per floor
    wall_height = int(FLOOR_H_MM - 150)  # 3000 mm
    outdoor_ids = {
        'covered_entry', 'verandah', 'east_verandah', 'car_porch', 'east_setback',
        'u_large_terrace', 's_open_terrace', 's_sunset_balcony',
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
                or any(c in (0.0, 47.0) for c in (a_ft[0], b_ft[0]))
                or any(c in (0.0, 2.0, 40.0) for c in (a_ft[1], b_ft[1]))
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

    # 3. Openings across all 3 floors
    opening_connects_override = {
        # Ground doors & sliders
        'main_double_doors': (['covered_entry', 'living_hall'], 'living_hall'),
        'living_verandah_slider': (['living_hall', 'verandah'], None),
        'east_grand_doors': (['east_verandah', 'living_hall'], 'living_hall'),
        'drawing_verandah_door': (['covered_entry', 'drawing_room'], 'drawing_room'),
        'drawing_living_door': (['drawing_room', 'living_hall'], 'drawing_room'),
        'powder_room_door': (['powder_room', 'living_hall'], 'powder_room'),
        'master_bedroom_door': (['master_bedroom', 'bedroom_entry'], 'master_bedroom'),
        'master_dressing_portal': (['master_bedroom', 'master_dressing'], None),
        'master_bath_door': (['master_bath', 'master_dressing'], 'master_bath'),
        'store_door': (['store', 'kitchen'], 'store'),
        'wash_area_door': (['wash_area', 'kitchen'], 'wash_area'),
        'wash_east_door': (['wash_area', 'east_setback'], 'wash_area'),
        # Ground windows
        'drawing_north_window_w': (['drawing_room', 'outside'], None),
        'drawing_north_window_e': (['drawing_room', 'outside'], None),
        'drawing_west_window': (['drawing_room', 'outside'], None),
        'powder_west_window': (['powder_room', 'outside'], None),
        'master_bath_west_window': (['master_bath', 'outside'], None),
        'master_west_window': (['master_bedroom', 'outside'], None),
        'master_south_window': (['master_bedroom', 'outside'], None),
        'kitchen_porch_window': (['kitchen', 'car_porch'], None),
        'kitchen_east_window_1': (['kitchen', 'east_setback'], None),
        'kitchen_east_window_2': (['kitchen', 'east_setback'], None),
        # First floor doors & sliders
        'ff_caregiver_icu_door': (['u_caregiver', 'u_home_icu'], 'u_caregiver'),
        'ff_icu_bath_door': (['u_icu_bath', 'u_home_icu'], 'u_icu_bath'),
        'f1_icu_north_slider': (['u_home_icu', 'u_large_terrace'], None),
        'f1_icu_east_slider': (['u_home_icu', 'u_large_terrace'], None),
        'f1_icu_south_slider': (['u_home_icu', 'u_family_gallery'], None),
        'ff_guest_bath_door': (['u_guest_bath', 'u_medium_bedroom'], 'u_guest_bath'),
        'ff_medium_bedroom_door': (['u_medium_bedroom', 'u_family_gallery'], 'u_medium_bedroom'),
        'ff_guest_study_door': (['u_guest_study', 'u_east_bridge'], 'u_guest_study'),
        'f1_guest_north_slider': (['u_guest_study', 'u_large_terrace'], None),
        # First floor windows
        'ff_caregiver_north_window': (['u_caregiver', 'outside'], None),
        'ff_caregiver_west_window': (['u_caregiver', 'outside'], None),
        'ff_icu_bath_west_window': (['u_icu_bath', 'outside'], None),
        'ff_guest_bath_west_window': (['u_guest_bath', 'outside'], None),
        'f1_icu_north_window': (['u_home_icu', 'u_large_terrace'], None),
        'ff_medium_west_window': (['u_medium_bedroom', 'outside'], None),
        'ff_medium_south_window': (['u_medium_bedroom', 'outside'], None),
        'ff_guest_study_east_window': (['u_guest_study', 'u_large_terrace'], None),
        'ff_guest_study_south_window': (['u_guest_study', 'outside'], None),
        # Second floor doors & windows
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
                'entry' if d['id'] in ('main_double_doors', 'east_grand_doors')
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

            if kind == 'window':
                if any(k in oid for k in ('powder_', 'bath_west')):
                    sill, height = 1150, 1250
                elif oid in ('living_east_window', 'f1_icu_north_window'):
                    sill, height = 120, SLIDER_HEIGHT_MM - 120
                elif oid == 'sf_stair_east_window':
                    sill, height = 650, 2000
                elif 'kitchen' in oid:
                    sill, height = 1050, 1300
                elif 'atrium' in oid:
                    sill, height = 550, 2000
                else:
                    sill, height = 550, 1900
            elif kind == 'entry':
                sill, height = 0, 2550
            elif kind == 'glazed':
                sill, height = 0, SLIDER_HEIGHT_MM
            elif kind == 'cased':
                sill, height = 0, (2450 if oid == 'sf_hall_portal' else 2350)
            else:
                sill, height = 0, 2250

            best_hinge = 'start' if offset <= (w_line.length - offset - width) else 'end'
            if oid == 'master_bedroom_door':
                best_hinge = 'start'
            elif oid == 'powder_room_door':
                best_hinge = 'start'
            elif oid == 'ff_medium_bedroom_door':
                best_hinge = 'start'
            elif oid == 'ff_guest_bath_door':
                best_hinge = 'end'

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
            if o.get('sliding') or kind == 'glazed':
                n_pan = 2 if oid in ('sf_lobby_west_slider', 'f1_guest_north_slider') else 3
                rec.update(sliding=True, slidingPanels=n_pan, transparent=True)
            if oid in ('sf_hall_north_window', 'sf_hall_east_window'):
                rec['style'] = 'coastal-picture-window'
            if oid in ('living_east_window', 'f1_icu_north_window'):
                rec['style'] = 'modern-panoramic'
            if oid == 'sf_stair_east_window':
                rec['style'] = 'stair-east-luxury'
            if o.get('double_leaf'):
                rec['doubleLeaf'] = True
            if o.get('fixed'):
                rec['fixed'] = True
            openings.append(rec)

    # 4. 18-riser U-staircase (x=22.75..36.0', y=33.0..40.0', paired beside the lift core)
    stair_box = box_mm(*STAIR_WELL_FT)

    def _stair_flight_rects_mm(f_idx: int) -> list[dict]:
        rects = []
        w_ft, e_ft, s_ft = STAIR_INNER_FT
        n1, n2, n3 = STAIR_TREADS

        def add(*bounds_ft):
            rects.append({'bounds': [round(v, 2) for v in box_mm(*bounds_ft).bounds]})

        if f_idx < 2:
            for i in range(n1):
                ya = STAIR_START_Y_FT + i * STAIR_END_GOING_FT
                add(e_ft, ya, 36.0, ya + STAIR_END_GOING_FT)
            add(e_ft, s_ft, 36.0, 40.0)
        for i in range(n2):
            xb = e_ft - i * STAIR_LONG_GOING_FT
            add(xb - STAIR_LONG_GOING_FT, s_ft, xb, 40.0)
        add(22.75, s_ft, w_ft, 40.0)
        for i in range(n3):
            yb = s_ft - i * STAIR_END_GOING_FT
            add(22.75, yb - STAIR_END_GOING_FT, w_ft, yb)
        return rects

    stairs = []
    for f_idx, room_id, next_f in ((0, 'stair', 1), (1, 'u_stair', 2), (2, 's_stair_lobby', None)):
        s_box = box_mm(22.75, 33.0, 32.75, 40.0) if f_idx == 2 else stair_box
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
            'flight_width': round(3.25 * FT, 2),
            'well': 0,
            'landing_mm': round(3.25 * FT, 2),
            'riser_count': 18,
            'riser_mm': round(float(FLOOR_H_MM) / 18.0, 2),
            'tread_mm': round(STAIR_LONG_GOING_FT * FT, 2),
            'headroom_mm': 2550.0,
            'tread_sequence': list(STAIR_TREADS),
            'direction': 'east-south-west-north',
            'flights': _stair_flight_rects_mm(f_idx),
        })

    # 5. Floor plates & roofs (cutting lift shaft + stair well + double-height atrium cleanly!)
    stair_well_f1 = stair_void_f1_mm()
    stair_well_f2 = stair_void_f2_mm()
    plate0_outline = box_mm(0.0, 0.0, 50.0, 40.0)
    porch_cut_mm = porch_recess_vt3_mm()
    plate0_slab = plate0_outline.difference(porch_cut_mm.buffer(5.0, join_style=2))
    plate1_slab = plate1_outline.difference(unary_union([void_f1, stair_well_f1, lift_mm]))
    plate2_slab = plate2_outline.difference(unary_union([void_f2, stair_well_f2, lift_mm]))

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
                {'id': 'lift-shaft-void-1', 'regions': regions(lift_mm)},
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
                {'id': 'lift-shaft-void-2', 'regions': regions(lift_mm)},
            ],
        },
    ]

    g_open_sky = box_mm(47.0, 0.0, 50.0, 40.0)
    roof0_covered = plate0_outline.difference(unary_union([g_open_sky, void_f1, stair_well_f1, lift_mm]))
    roof0_exposed = roof0_covered.difference(plate1_outline)

    u_enclosed = unary_union([
        space_polys_by_floor[1][sid]
        for sid in (
            'u_caregiver', 'u_icu_bath', 'u_guest_bath', 'u_medium_bedroom',
            'u_home_icu', 'u_family_gallery', 'u_east_bridge', 'u_guest_study', 'u_stair', 'u_lift',
        )
    ]).difference(void_f2)
    # Include the covered North Raj Niwas Verandah bay (`x=23..39', y=0..9'`) in F1 roof/soffit coverage!
    roof1_covered = unary_union([u_enclosed, box_mm(23.0, 0.0, 39.0, 9.0)]).difference(unary_union([void_f2, stair_well_f2, lift_mm]))
    roof1_exposed = roof1_covered.difference(plate2_outline)

    roof2_covered = unary_union([
        space_polys_by_floor[2]['s_office_tv_hall'],
        space_polys_by_floor[2]['s_lobby_passage'],
        space_polys_by_floor[2]['s_stair_lobby'],
        space_polys_by_floor[2]['s_lift'],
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

    # 6. Guards metadata (F1 Atrium + F1 & F2 Terrace perimeters)
    ax0, ay0, ax1, ay1 = ATRIUM_VOID_FT
    f1_void_edges = [
        ('west-atrium', (ax0, ay1), (ax0, ay0)),
        ('north-atrium', (ax0, ay0), (ax1, ay0)),
        ('east-atrium', (ax1, ay0), (ax1, ay1)),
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
        {'id': 'u-terrace-guard-nw', 'owner': 'u_large_terrace', 'floor': 1, 'points': [local_mm(10.5, 2.0), local_mm(23.0, 2.0)], 'height': 1080},
        {'id': 'u-terrace-guard-n', 'owner': 'u_large_terrace', 'floor': 1, 'points': [local_mm(23.0, 0.0), local_mm(47.0, 0.0)], 'height': 1080},
        {'id': 'u-terrace-guard-e', 'owner': 'u_large_terrace', 'floor': 1, 'points': [local_mm(47.0, 0.0), local_mm(47.0, 40.0)], 'height': 1080},
        {'id': 'u-terrace-guard-s', 'owner': 'u_large_terrace', 'floor': 1, 'points': [local_mm(44.5, 40.0), local_mm(47.0, 40.0)], 'height': 1080},
        {'id': 's-terrace-guard-n', 'owner': 's_open_terrace', 'floor': 2, 'points': [local_mm(2.0, 2.0), local_mm(44.0, 2.0)], 'height': 1080},
        {'id': 's-terrace-guard-e', 'owner': 's_open_terrace', 'floor': 2, 'points': [local_mm(44.0, 2.0), local_mm(44.0, 40.0)], 'height': 1080},
        {'id': 's-terrace-guard-s-e', 'owner': 's_open_terrace', 'floor': 2, 'points': [local_mm(32.75, 40.0), local_mm(44.0, 40.0)], 'height': 1080},
        {'id': 's-sunset-guard-w', 'owner': 's_sunset_balcony', 'floor': 2, 'points': [local_mm(2.0, 9.0), local_mm(2.0, 40.0)], 'height': 1080},
        {'id': 's-sunset-guard-s', 'owner': 's_sunset_balcony', 'floor': 2, 'points': [local_mm(2.0, 40.0), local_mm(16.0, 40.0)], 'height': 1080},
    ]

    meta_pop = b['planning'].pop('tirumalaMeta', None) or plan.get('tirumalaMeta', {})
    t12_meta = _load_t12_colony_meta()
    b['planning']['colonyContext'] = 'tirumala-colony'
    b['planning']['colony'] = meta_pop.get('colony') or copy.deepcopy(t12_meta.get('colony'))
    b['planning']['colonyMaterials'] = meta_pop.get('colonyMaterials') or copy.deepcopy(t12_meta.get('colonyMaterials'))
    b['planning']['eastGates'] = meta_pop.get('eastGates') or copy.deepcopy(t12_meta.get('eastGates', []))
    b['spaces'] = spaces
    b['walls'] = walls
    b['openings'] = openings
    b['stairs'] = stairs
    b['floor_plates'] = plates
    b['roofs'] = roofs
    b['guards'] = guards
    b['footprint'] = regions(plate0_outline)[0]['polygon']
    b['footprint_holes'] = []


def compile_villa_tirumala_part3_plan(intent: dict) -> dict:
    """Compile Villa Tirumala Part 3's custom plan directly from its plan reference."""
    from .custom_plan import SCHEMA, normalize
    v = intent['values']
    plan = normalize(intent['customPlan'], v['storeys'])
    meta = plan.get('tirumalaMeta', {})
    b = {
        'schema': 'floorforge.building/0.4',
        'id': 'villa-tirumala-part-3',
        'projectId': 'villa-tirumala-part-3',
        'units': 'mm',
        'up': 'Z',
        'brief': v,
        'storeys': v['storeys'],
        'planning': {
            'method': 'authoritative custom plan',
            'custom': True,
            'schema': SCHEMA,
            'dimensions': 'exact clear space in mm',
            'projectId': 'villa-tirumala-part-3',
            'tirumala7': True,
            'villaTirumalaPart3': True,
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
