"""Villa Aurelia: Main Scene Composer & Camera Menu.

Combines Villa Aurelia's zero-ICU / zero-caregiver 3-floor family villa plan
(`villa_aurelia_plan.py`), all-four-sides exterior craft (`villa_aurelia_exterior.py`),
and luxury Tirumala 12–inspired interiors & Finishes engine (`villa_aurelia_interiors.py`)
into a single self-contained FloorForge sample scene (`villa-aurelia`).
"""
from __future__ import annotations

import copy
import math
import random

from .scene_kit import Kit as SceneKit
from .tirumala_7 import FLOOR_H_MM, FT, PLINTH_MM, PORCH_DROP_MM, WALL_MM, local_m
from .villa_aurelia_exterior import (
    build_site_porch_verandah_and_gullies,
    build_terraces_parapets_and_all_sides_facade,
    register_villa_aurelia_materials,
    upgrade_all_windows,
)
from .villa_aurelia_interiors import (
    apply_villa_aurelia_finishes,
    build_aurelia_stair,
    build_double_height_atrium_and_skylight,
    furnish_first_floor,
    furnish_ground_floor,
    furnish_second_floor,
)
from .villa_aurelia_plan import (
    EDITION,
    FINISHES,
    build_villa_aurelia_plan_reference,
    compile_villa_aurelia_plan,
    coordinate_levels,
)

__all__ = [
    'EDITION',
    'FINISHES',
    'FLOOR_H_MM',
    'FT',
    'PLINTH_MM',
    'PORCH_DROP_MM',
    'WALL_MM',
    'build_villa_aurelia_plan_reference',
    'compile_villa_aurelia_plan',
    'coordinate_levels',
    'make_villa_aurelia_scene',
]


def _configure_cameras_and_walk(scene: dict, H: float) -> None:
    """Configure rich camera presets covering ALL FOUR EXTERIOR SIDES, Warm Limestone car porch
    & slopes, Raj Niwas verandah, NE Pooja Mandir, Drawing Room, Grand Living Hall, expanded
    Double-Height Atrium, Widened Kitchen, Ground Master Suite, Upper Suites, Terraces & Plans."""
    cameras = scene['cameras']
    menu = scene.setdefault('presentation', {})['cameraMenu'] = []
    scene['presentation']['title'] = 'Villa Aurelia · White garden villa'

    def pt(x_ft: float, y_ft: float, z: float) -> list[float]:
        mx, my = local_m(x_ft, y_ft)
        return [round(mx, 3), round(my, 3), round(z, 3)]

    def view(key: str, label: str, position: list[float], target: list[float], fov: float,
             mode: str = 'walk', floor: int = 0, **extra) -> None:
        cam = dict(position=list(position), target=list(target), label=label, fov=fov,
                   mode=mode, floor=floor, **extra)
        if mode == 'walk':
            dx, dy, dz = (t - p for p, t in zip(position, target))
            cam.update(
                enter_walk=True,
                eye_height_above_ffl_m=round(position[2] - floor * H, 3),
                walker=dict(
                    position=list(position),
                    yaw_rad=round(math.atan2(-dx, dy), 5),
                    pitch_rad=round(math.atan2(dz, math.hypot(dx, dy)), 5),
                ),
            )
        cameras[key] = cam
        menu.append(key)

    # 1. ALL FOUR EXTERIOR ELEVATIONS + ARRIVAL + COLONY
    view('exterior', 'Villa Aurelia · NE hero', [25.8, -6.8, 6.2], [7.2, 7.2, 3.8], 43, 'solid')
    cameras['hero'] = cameras['exterior'].copy()
    view('north_frontage', 'North elevation & verandah', [24.8, 7.6, 4.4], [8.5, 7.6, 4.2], 52, 'solid')
    view('east_arrival', 'East elevation & arrival', [16.8, -8.2, 2.3], [7.4, 4.6, 3.9], 54, 'solid')
    view('west_elevation', 'West garden elevation', [6.2, 24.8, 4.6], [6.2, 13.5, 4.1], 50, 'solid')
    view('south_elevation', 'South rear elevation & stair spine', [-10.8, 7.6, 4.7], [1.4, 7.6, 4.2], 50, 'solid')
    view('sw_corner', 'South-West exterior corner', [-8.4, 23.2, 5.4], [5.8, 10.6, 4.0], 46, 'solid')
    view('colony_overview', 'House, park & basketball court', [28.0, -14.4, 32.0], [13.0, -1.8, 3.2], 55, 'solid')
    view('evening', 'Evening glow on the verandah', [18.5, 2.0, 2.6], [10.4, 7.0, 2.4], 46, 'solid', grade='dusk')

    # 2. WARM LIMESTONE CAR PORCH, SLOPES, VERANDAH & 360 GULLIES
    view('north_gate', 'Warm limestone gates & slopes', [17.4, -2.8, 1.25], [10.1, 3.8, 1.35], 48,
         'solid', hideCar=True, openGates=['north-vehicle-gate'])
    view('porch_arrival', 'Warm limestone driveway & slope', [15.8, 1.55, 1.05], [10.4, 1.75, 0.0], 52,
         'solid', hideCar=True, openGates=['north-vehicle-gate'])
    view('car_porch', 'Inside the car porch', [11.6, 1.45, 1.55], [7.2, 1.75, -0.55], 58,
         'solid', hideCar=True)
    view('verandah_step', 'Verandah golden steps & inlay', [11.6, 0.85, 1.05], [10.2, 4.2, 0.12], 55,
         'solid', hideCar=True, openGates=['north-vehicle-gate'])
    view('verandah', 'Colonnaded Raj Niwas verandah', pt(23.2, 4.4, 1.55), pt(36.0, 5.2, 1.20), 64)
    view('lotus_inlay', 'Raj Niwas lotus marble inlay', pt(27.0, 6.8, 1.55), pt(31.0, 3.8, 0.08), 62, hideCar=True)
    view('west_gully_walk', 'West landscaped garden gully', pt(1.25, 6.0, 1.55), pt(1.25, 26.0, 1.30), 62)
    view('south_gully_walk', 'South rear garden gully', pt(6.5, 38.75, 1.55), pt(34.0, 38.75, 1.35), 62)

    # 3. GROUND-FLOOR LUXURY INTERIORS (NO ICU / NO CAREGIVER!)
    view('drawing_room', 'Formal NE drawing room', pt(23.5, 11.2, 1.54), pt(33.5, 18.0, 1.15), 64,
         openSliders=['drawing_north_slider'])
    view('drawing_to_living', 'Drawing to grand living (sliders open)', pt(31.5, 16.8, 1.54), pt(13.0, 18.2, 1.15), 66,
         openSliders=['drawing_west_slider', 'drawing_north_slider'])
    view('pooja_mandir', 'Sacred NE Pooja Mandir', pt(33.5, 11.8, 1.50), pt(38.5, 11.75, 1.25), 58)
    view('living_hall', 'Grand open living hall (NW & central)', pt(19.6, 13.0, 1.56), pt(7.2, 9.2, 1.15), 68)
    view('living_media', 'Living hall TV lounge & double-height dining', pt(19.6, 11.2, 1.56), pt(14.5, 22.8, 1.25), 68)
    view('dining_atrium', 'Double-height dining atrium', pt(19.5, 22.8, 1.55), pt(28.5, 26.5, 2.35), 70)
    view('kitchen', 'Widened modular kitchen & island', pt(31.0, 26.5, 1.55), pt(45.5, 24.2, 1.18), 64)
    view('master_bedroom', 'Enlarged ground master suite', pt(4.8, 26.5, 1.52), pt(16.8, 31.2, 1.12), 64)
    view('ground_master_bath', 'Ground master spa bath (64 sq ft)', pt(7.6, 22.2, 1.50), pt(5.4, 16.5, 1.05), 68)
    view('gold_stairs', 'Jaisalmer gold staircase', pt(30.5, 29.0, 1.95), pt(24.0, 36.2, 1.20), 68, 'solid')

    # 4. FIRST & SECOND FLOORS + CLEAN RECTILINEAR ATRIUM GALLERY & COASTAL F2 PAVILION
    view('atrium_gallery', 'First floor family hall & atrium', pt(18.5, 17.5, H + 1.55), pt(26.5, 25.5, H - 0.55), 68, floor=1)
    view('east_bridge', 'East sky-gallery overlooking dining', pt(31.2, 23.2, H + 1.55), pt(22.0, 26.8, H - 0.65), 66, floor=1)
    view('master_suite', 'Grand 288 sq ft North Master Suite', pt(21.2, 9.6, H + 1.54), pt(11.4, 6.2, H + 1.05), 68, floor=1)
    view('master_spa_bath', 'Enlarged 98 sq ft Master Spa Bath', pt(10.2, 18.8, H + 1.48), pt(5.8, 15.8, H + 0.98), 74, floor=1)
    view('guest_suite', 'Pure-Rect Cupboard-Free SW Guest Suite (160 sq ft)', pt(5.6, 28.8, H + 1.54), pt(15.6, 33.2, H + 0.96), 68, floor=1)
    view('guest_bath', 'Tucked Private SW Guest En-Suite Bath (45 sq ft)', pt(8.6, 26.3, H + 1.48), pt(6.5, 22.9, H + 1.04), 70, floor=1)
    view('study_lounge', 'Expanded SE Zen Meditation Sanctuary (199.5 sq ft)', pt(41.8, 20.5, H + 1.48), pt(35.8, 32.8, H + 0.96), 68, floor=1)
    view('upper_verandah', 'Open botanical terrace & 2-chair lounge', pt(28.0, 4.2, H + 1.55), pt(43.2, 11.4, H + 1.12), 66, floor=1)
    view('f2_upper_hall_portal', 'Second floor upper hall & open portal', pt(16.6, 28.6, 2 * H + 1.56), pt(15.8, 8.5, 2 * H + 1.28), 66, floor=2)
    view('f2_coastal_lounge', 'Coastal family lounge & pergola slider', pt(23.5, 18.8, 2 * H + 1.56), pt(12.2, 9.8, 2 * H + 1.42), 68, floor=2)
    view('f2_lounge_to_portal', 'Lounge looking back to upper hall', pt(22.4, 9.6, 2 * H + 1.56), pt(13.2, 23.0, 2 * H + 1.38), 68, floor=2)
    view('office_tv_hall', 'Executive computer studio & 65" TV', pt(19.5, 13.8, 2 * H + 1.56), pt(34.5, 14.4, 2 * H + 1.18), 66, floor=2)
    view('rooftop_terrace', 'West shaded coastal pergola terrace', pt(5.6, 29.8, 2 * H + 1.56), pt(8.2, 11.5, 2 * H + 1.32), 64, floor=2)
    view('f2_east_terrace', 'East rooftop terrace & enclosed stair pavilion', pt(40.2, 23.5, 2 * H + 1.56), pt(27.5, 32.5, 2 * H + 1.35), 66, floor=2)

    # 5. DOLLHOUSE FLOOR PLANS (GROUND, FIRST, SECOND)
    for fl_idx, key, label in ((0, 'ground', 'Ground floor plan'), (1, 'first', 'First floor plan'), (2, 'second', 'Second floor plan')):
        z = fl_idx * H
        view(key, label, [14.8, 7.62, 19.2 + z], [6.1, 7.62, 0.45 + z], 38, 'dollhouse', fl_idx)

    # Exact FloorForge Walk-in spawn contract ({arrival, eye_height, floors})
    scene['walk'] = {
        'arrival': {'position': pt(44.5, 4.0, -0.22), 'yaw_deg': 270},
        'eye_height': 1.63,
        'floors': [
            {'floor': 0, 'position': pt(19.6, 15.0, 0.0), 'yaw_deg': 180},
            {'floor': 1, 'position': pt(19.5, 20.5, H), 'yaw_deg': 0},
            {'floor': 2, 'position': pt(16.8, 26.8, 2 * H), 'yaw_deg': 0},
        ],
    }


def make_villa_aurelia_scene(building: dict, report: dict, base_scene_builder) -> dict:
    """Assemble Villa Aurelia's complete 3D PBR scene from its compiled building model."""
    scene = base_scene_builder(building, report)
    H = float(scene['floor_height'])

    # Warm Lake City morning light + crisp architectural contrast (exact Tirumala 12 tuning!)
    scene['solar'] = dict(
        azimuth_deg=38, elevation_deg=39, vector_local=[0.612, -0.479, 0.629],
        method='Illustrative morning light highlighting North, East, West and South facades',
    )
    scene.setdefault('presentation', {}).setdefault('exterior', {}).update(contrast=1.10, punch=0.31, warmth=0.16)
    scene['presentation'].setdefault('interior', {}).update(dayLampLevel=0.42, daylightExposureScale=0.50, exposureScale=1.13, warmth=0.06)
    scene['presentation'].setdefault('lighting', {}).setdefault('day', {}).update(
        sun=5.4, sunColor='#fff1dd', skyBounceColor='#f5f9ff', env=0.32, bounceColor='#fff5e8', bounce=0.67,
    )
    scene['presentation']['lighting']['dusk'] = dict(bounce=0.20, exposure=1.32, bloom=0.25)

    register_villa_aurelia_materials(scene)

    # Strip auto-generated base_scene_builder exterior clutter (canopies, drainpipes, generic boundary walls,
    # footpath steps, generic fences/gates, generic plants) & indoor furniture so our bespoke architecture shines cleanly!
    strip_roles = {
        'furniture', 'rug', 'decor', 'detail', 'fixture', 'curtain', 'lamp',
        'canopy', 'carport', 'pipe', 'step', 'site', 'gate', 'plinth',
        'parapet', 'coping', 'railing', 'band', 'fascia', 'roof-edge',
        'post', 'shade', 'pergola', 'soffit', 'door-portal', 'ceiling-feature',
        'landscape', 'plant-proxy', 'screen', 'fin', 'accent', 'massing',
    }
    outdoor_owners = {
        'north_gully', 'covered_entry', 'verandah', 'car_porch', 'east_setback',
        'west_gully', 'south_gully', 'u_large_terrace', 's_open_terrace', 's_sunset_balcony',
    }
    scene['nodes'][:] = [
        n for n in scene['nodes']
        if not (
            n.get('role') in strip_roles
            or (n.get('owner') in outdoor_owners and n.get('role') in ('floor', 'finish', 'threshold'))
            or n.get('owner') in ('u_open_to_below', 's_raised_rooflight', 'main_double_doors', 'sf_hall_portal')
            or (n.get('role') == 'door' and n.get('owner') == n.get('id') and min(n['scale'][:2]) <= 0.025 and n['scale'][2] >= 0.5)
        )
    ]
    scene['furniture'] = []
    scene['editables'] = []
    scene['vegetation'] = []
    scene['gate_model'] = []
    scene['colliders'] = [c for c in scene.get('colliders', []) if c.get('role') not in ('furniture', 'site', 'gate', 'step')]

    # Normalize walls, ceilings & parapets to Lake City whitewash
    for n in scene['nodes']:
        if n.get('role') in ('wall', 'parapet'):
            n['material'] = 't12-whitewash'
        elif n.get('role') == 'ceiling':
            n['material'] = 't12-coping'
        elif n.get('role') == 'floor' and n.get('owner') in ('master_bath', 'powder_room', 'u_en_suite', 'u_guest_bath', 'wash_area'):
            n['material'] = 't11-floor-bath-stone'

    # 1. All-Four-Sides Exterior, Verandah, Warm Limestone Porch & 360-Degree Gullies
    k_ext = SceneKit(random.Random(2101))
    upgrade_all_windows(k_ext, scene, building, H)
    build_terraces_parapets_and_all_sides_facade(k_ext, building, H)
    build_site_porch_verandah_and_gullies(k_ext, scene, building, H)
    scene['assets'].update(k_ext.assets)
    for table in ('nodes', 'lights', 'furniture', 'colliders', 'editables', 'vegetation'):
        scene.setdefault(table, []).extend(getattr(k_ext, table))

    # 2. Jaisalmer Gold Staircase, Expanded Double-Height Great Atrium & Luxury Interiors
    k_int = SceneKit(random.Random(2102))
    build_aurelia_stair(k_int, H)
    build_double_height_atrium_and_skylight(k_int, H)
    shared_assets = furnish_ground_floor(k_int, scene, building, H)
    furnish_first_floor(k_int, building, H, shared_assets)
    furnish_second_floor(k_int, scene, building, H, shared_assets)
    scene['assets'].update(k_int.assets)
    for table in ('nodes', 'lights', 'furniture', 'colliders', 'editables', 'vegetation'):
        scene.setdefault(table, []).extend(getattr(k_int, table))

    # 3. Ensure unique node IDs across all generated kits before Finish registration
    seen_ids: set[str] = set()
    for i, n in enumerate(scene['nodes']):
        nid = n.get('id') or f'va-node-{i}'
        if nid in seen_ids:
            suffix = 1
            while f'{nid}-{suffix}' in seen_ids:
                suffix += 1
            nid = f'{nid}-{suffix}'
        n['id'] = nid
        seen_ids.add(nid)

    # 4. Interactive Tirumala 12 Finishes Switcher + Dressed Cane/Cotton Bedrooms
    apply_villa_aurelia_finishes(scene, H)

    # Final unique ID sweep after finishes
    seen_ids = set()
    for i, n in enumerate(scene['nodes']):
        nid = n.get('id') or f'va-fin-{i}'
        if nid in seen_ids:
            suffix = 1
            while f'{nid}-{suffix}' in seen_ids:
                suffix += 1
            nid = f'{nid}-{suffix}'
        n['id'] = nid
        seen_ids.add(nid)

    # 5. Cameras, Walk-in start & Metrics
    _configure_cameras_and_walk(scene, H)
    scene['villaAureliaMetrics'] = {
        'based_on': 'tirumala-12',
        'edition': EDITION,
        'finishes': copy.deepcopy(FINISHES),
        'double_height_atrium_sqft': 71.25,
        'combined_atrium_stair_sqft': 97.5,
        'skylight_sqft': 97.5,
        'living_dining_open_sqft': 387.5,
        'living_dining_drawing_sqft': 564.5,
        'vegetation_count': len(scene.get('vegetation', [])),
        'lawn_courts': len(scene.get('lawns', [])),
    }
    return scene
