"""Villa Aurelia Part 2: Main Scene Composer & Camera Menu."""
from __future__ import annotations

import copy
import math
import random

from .part2_themes import (
    clean_part2_stairs,
    recolor_exterior_windows_to_part2_theme,
    register_part2_materials,
    register_part2_theme_controls,
)
from .scene_kit import Kit as SceneKit
from .tirumala_7 import FLOOR_H_MM, FT, PLINTH_MM, PORCH_DROP_MM, WALL_MM, local_m
from .villa_aurelia_part2_exterior import build_villa_aurelia_part2_exterior
from .villa_aurelia_part2_interiors import (
    apply_va_p2_finishes,
    build_atrium_and_skylight_va_p2,
    build_va_p2_stair,
    furnish_first_floor_va_p2,
    furnish_ground_floor_va_p2,
    furnish_second_floor_va_p2,
)
from .villa_aurelia_part2_plan import (
    EDITION,
    FINISHES,
    build_villa_aurelia_part2_plan_reference,
    compile_villa_aurelia_part2_plan,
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
    'build_villa_aurelia_part2_plan_reference',
    'compile_villa_aurelia_part2_plan',
    'coordinate_levels',
    'make_villa_aurelia_part2_scene',
]


def _configure_cameras_and_walk(scene: dict, H: float) -> None:
    cameras = scene['cameras']
    menu = scene.setdefault('presentation', {})['cameraMenu'] = []
    scene['presentation']['title'] = 'Villa Aurelia Part 2 · Monsoon blue central verandah'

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

    # Exterior & Arrival (car hidden by default!)
    view('exterior', 'Villa Aurelia Part 2 · NE hero', [24.8, -8.2, 6.2], [6.6, 6.8, 3.8], 44, 'solid')
    cameras['hero'] = cameras['exterior'].copy()
    view('east_arrival', 'Central east arrival & gates', [7.2, -5.8, 2.25], [6.8, 4.4, 3.2], 54, 'solid')
    view('north_frontage', 'Flush north road elevation', [24.8, 7.6, 4.4], [8.5, 7.6, 4.2], 52, 'solid')
    view('colony_overview', 'House & Tirumala Colony park', [28.0, -14.4, 32.0], [13.0, -1.8, 3.2], 55, 'solid')
    view('ne_water_tank_court', '5 ft NE water tank & borewell court', pt(47.5, 11.0, 1.55), pt(47.5, 2.2, 0.45), 62)
    view('nw_west_gullies', 'NW & West open-to-sky garden gullies', pt(1.5, 1.5, 1.56), pt(22.0, 1.5, 1.15), 66)
    view('car_porch', 'Central east car porch (warm limestone)', pt(48.6, 15.2, 1.55), pt(34.8, 17.5, 1.00), 62)
    view('car_porch_with_car', 'Central car porch (car enabled)', pt(49.2, 14.0, 1.50), pt(39.6, 20.8, 0.65), 60, 'solid', hideCar=False)
    view('verandah', 'Grand 154 sq ft Central Raj Niwas verandah', pt(32.8, 15.2, 1.56), pt(24.0, 21.2, 1.08), 68)
    view('verandah_to_drawing', 'Grand verandah to NE formal drawing', pt(29.8, 20.6, 1.55), pt(29.8, 5.2, 1.20), 66, openSliders=['drawing_verandah_slider'])
    # Ground Interiors (NO Home ICU / NO Caregiver!)
    view('drawing_room', 'NE formal drawing room (230 sq ft)', pt(27.6, 9.2, 1.54), pt(40.2, 4.4, 1.15), 66, openSliders=['drawing_verandah_slider'])
    view('drawing_to_living', 'Drawing to grand living (slider open)', pt(31.8, 7.6, 1.54), pt(12.2, 9.0, 1.18), 66, openSliders=['drawing_west_slider'])
    view('living_hall', 'Grand open living hall, Pooja Mandir & Main Doors', pt(12.2, 11.2, 1.56), pt(23.4, 16.0, 1.22), 68, openMain=True, openSliders=['drawing_west_slider'])
    view('living_media', 'Grand TV wall & clean white stairs', pt(13.6, 13.6, 1.56), pt(13.6, 27.6, 1.25), 66)
    view('pooja_mandir', 'Sacred Makrana marble Pooja Mandir', pt(18.6, 13.75, 1.50), pt(25.0, 13.75, 1.22), 64)
    view('dining_atrium', 'Expanded double-height dining atrium & open kitchen', pt(20.6, 28.4, 1.56), pt(35.0, 28.6, 1.65), 68)
    view('kitchen', 'Expanded SE modular kitchen (135 sf) & 10 ft porch window', pt(34.6, 31.6, 1.56), pt(43.8, 25.4, 1.25), 68)
    view('master_bedroom', 'SW palatial ground master suite', pt(7.0, 30.2, 1.54), pt(15.6, 34.4, 1.12), 64)
    view('ground_master_bath', 'Ground master spa bath', pt(4.6, 23.8, 1.54), pt(6.2, 16.6, 1.15), 66)
    view('white_stairs', 'Clean monolithic white staircase', pt(25.2, 33.4, 1.65), pt(22.2, 38.6, 2.40), 62)
    # Upstairs
    view('atrium_gallery', 'F1 atrium gallery & sky-bridge', pt(16.8, 25.2, H + 1.56), pt(27.8, 27.8, H + 0.90), 66)
    view('master_suite', 'F1 grand master suite', pt(5.4, 12.6, H + 1.54), pt(12.2, 4.6, H + 1.12), 64)
    view('master_spa_bath', 'F1 grand master spa bath', pt(9.8, 18.2, H + 1.54), pt(4.8, 20.4, H + 1.00), 66)
    view('guest_suite', 'F1 cupboard-free SW guest suite', pt(13.2, 30.4, H + 1.54), pt(7.2, 36.8, H + 1.12), 64)
    view('study_lounge', 'F1 SE Zen meditation sanctuary', pt(39.4, 37.2, H + 1.54), pt(37.6, 25.2, H + 1.15), 66)
    view('upper_verandah', 'F1 central east covered terrace', pt(35.0, 18.8, H + 1.56), pt(44.2, 13.8, H + 1.12), 66)
    view('office_tv_hall', 'F2 coastal executive studio & TV lounge', pt(13.2, 17.6, 2 * H + 1.56), pt(29.8, 12.6, 2 * H + 1.15), 66)
    view('rooftop_terrace', 'F2 outdoor sunroof & rooftop terrace', pt(40.8, 31.8, 2 * H + 1.62), pt(24.0, 26.8, 2 * H + 0.70), 64)
    # Plans
    view('ground', 'Ground floor plan', [6.1, 7.62, 22.8], [6.1, 7.62, 0.0], 45, 'plan', 0)
    view('first', 'First floor plan', [6.1, 7.62, 25.8], [6.1, 7.62, H], 45, 'plan', 1)
    view('second', 'Second floor plan', [6.1, 7.62, 28.8], [6.1, 7.62, 2 * H], 45, 'plan', 2)
    scene['walkStart'] = copy.deepcopy(cameras['verandah'])
    scene['walkStart']['label'] = 'Central East Verandah'


def make_villa_aurelia_part2_scene(building: dict, report: dict, base_scene_builder) -> dict:
    """Assemble Villa Aurelia Part 2's complete 3D PBR scene."""
    scene = base_scene_builder(building, report)
    H = float(scene['floor_height'])

    scene['solar'] = dict(
        azimuth_deg=38, elevation_deg=39, vector_local=[0.612, -0.479, 0.629],
        method='Illustrative morning light highlighting Central East Verandah & Monsoon Blue facade',
    )
    scene.setdefault('presentation', {}).setdefault('exterior', {}).update(contrast=1.10, punch=0.31, warmth=0.16)
    scene['presentation'].setdefault('interior', {}).update(dayLampLevel=0.42, daylightExposureScale=0.50, exposureScale=1.13, warmth=0.06)
    scene['presentation'].setdefault('lighting', {}).setdefault('day', {}).update(
        sun=5.4, sunColor='#fff1dd', skyBounceColor='#f5f9ff', env=0.32, bounceColor='#fff5e8', bounce=0.67,
    )
    scene['presentation']['lighting']['dusk'] = dict(bounce=0.20, exposure=1.32, bloom=0.25)

    # Car hidden by default — toggleable anytime via viewer 'Show car' button!
    scene['defaultCarVisible'] = False

    register_part2_materials(scene, default_window_theme='monsoon_blue')

    strip_roles = {
        'furniture', 'rug', 'decor', 'detail', 'fixture', 'curtain', 'lamp',
        'canopy', 'carport', 'pipe', 'step', 'site', 'gate', 'plinth',
        'parapet', 'coping', 'railing', 'band', 'fascia', 'roof-edge',
        'post', 'shade', 'pergola', 'soffit', 'door-portal', 'ceiling-feature',
        'landscape', 'plant-proxy', 'screen', 'fin', 'accent', 'massing',
    }
    outdoor_owners = {
        'north_west_gully', 'west_gully', 'ne_water_tank_court', 'verandah',
        'car_porch', 'east_setback', 'u_large_terrace', 's_open_terrace', 's_sunset_balcony',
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

    for n in scene['nodes']:
        if n.get('role') in ('wall', 'parapet'):
            n['material'] = 't12-whitewash'
        elif n.get('role') == 'ceiling':
            n['material'] = 't12-coping'
        elif n.get('role') == 'roof':
            n['material'] = 't12-coping' if 'finish' in str(n.get('id')) else 't12-whitewash'
        elif n.get('role') == 'floor' and n.get('owner') in ('powder_room', 'master_bath', 'u_en_suite', 'u_guest_bath'):
            n['material'] = 't11-floor-bath-stone'

    k_ext = SceneKit(random.Random(2701))
    build_villa_aurelia_part2_exterior(k_ext, scene, building, H)
    scene['assets'].update(k_ext.assets)
    for table in ('nodes', 'lights', 'furniture', 'colliders', 'editables', 'vegetation'):
        scene.setdefault(table, []).extend(getattr(k_ext, table))

    k_int = SceneKit(random.Random(2702))
    build_va_p2_stair(k_int, H)
    build_atrium_and_skylight_va_p2(k_int, H)
    assets = furnish_ground_floor_va_p2(k_int, scene, building, H)
    furnish_first_floor_va_p2(k_int, building, H, assets)
    furnish_second_floor_va_p2(k_int, scene, building, H, assets)
    scene['assets'].update(k_int.assets)
    for table in ('nodes', 'lights', 'furniture', 'colliders', 'editables', 'vegetation'):
        scene.setdefault(table, []).extend(getattr(k_int, table))

    apply_va_p2_finishes(scene, H)
    clean_part2_stairs(scene, H, 17.0, 33.0, 33.0, 40.0, n_risers=18)
    recolor_exterior_windows_to_part2_theme(
        scene,
        slider_ids={'drawing_west_slider', 'drawing_verandah_slider', 'sf_hall_west_slider', 'sf_lobby_west_slider', 'sf_hall_north_slider'},
    )
    register_part2_theme_controls(scene, default_window_theme='monsoon_blue')
    scene['nodes'][:] = _dedupe_node_ids(scene['nodes'])
    _configure_cameras_and_walk(scene, H)
    return scene


def _dedupe_node_ids(nodes: list[dict]) -> list[dict]:
    seen: dict[str, int] = {}
    for n in nodes:
        nid = str(n.get('id') or 'node')
        if nid in seen:
            seen[nid] += 1
            n['id'] = f'{nid}-u{seen[nid]}'
        else:
            seen[nid] = 0
    return nodes
