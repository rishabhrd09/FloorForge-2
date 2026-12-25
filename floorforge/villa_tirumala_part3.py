"""Villa Tirumala Part 3: Main Scene Composer & Camera Menu."""
from __future__ import annotations

import copy
import math
import random
from zlib import crc32

from .part2_themes import (
    MAT_SLIDER_FRAME,
    recolor_exterior_windows_to_part2_theme,
    register_part2_materials,
)
from .scene_kit import Kit as SceneKit
from .tirumala_7 import FLOOR_H_MM, FT, PLINTH_MM, PORCH_DROP_MM, WALL_MM, box_m, local_m
from .villa_tirumala_part3_core import build_vt_p3_stair
from .villa_tirumala_part3_exterior import build_villa_tirumala_part3_exterior
from .villa_tirumala_part3_interiors import (
    build_atrium_and_skylight_vt_p3,
    build_vt_p3_lift,
    furnish_first_floor_vt_p3,
    furnish_ground_floor_vt_p3,
    furnish_second_floor_vt_p3,
)
from .villa_tirumala_part3_detail import refine_vt_p3_details
from .villa_tirumala_part3_themes import apply_vt_p3_finishes, apply_vt_p3_themes, register_vt3_materials
from .villa_tirumala_part3_plan import (
    EDITION,
    FINISHES,
    build_villa_tirumala_part3_plan_reference,
    compile_villa_tirumala_part3_plan,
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
    'build_villa_tirumala_part3_plan_reference',
    'compile_villa_tirumala_part3_plan',
    'coordinate_levels',
    'make_villa_tirumala_part3_scene',
]

_VT3_SLIDER_IDS = {
    'living_verandah_slider',
    'f1_icu_north_slider',
    'f1_icu_east_slider',
    'f1_icu_south_slider',
    'f1_guest_north_slider',
    'sf_hall_west_slider',
    'sf_lobby_west_slider',
    'sf_hall_north_slider',
}

_SLIDER_FRAME_SOURCE_MATS = {
    't9-slider-frame',
    't10-slider-frame',
    'bp2-window-bronze',
    't11-bronze-matte',
    'va-coastal-slate',
    'bp2-charcoal',
    'frame',
    'window_frame_bronze',
    'door_frame_charcoal',
}


def _recolor_slider_door_leaves(scene: dict, slider_ids: set[str]) -> int:
    """Also map moving sliding-glass-door panel frames onto `p2-slider-frame` so switching
    window themes updates both the fixed window frames and the sliding glass door leaves live."""
    changed = 0
    for n in scene['nodes']:
        own = str(n.get('owner') or '')
        if own in slider_ids and n.get('role') == 'door' and str(n.get('material') or '') in _SLIDER_FRAME_SOURCE_MATS:
            n['material'] = MAT_SLIDER_FRAME
            changed += 1
    return changed


def _configure_cameras_and_walk(scene: dict, H: float) -> None:
    cameras = scene['cameras']
    menu = scene.setdefault('presentation', {})['cameraMenu'] = []
    scene['presentation']['title'] = 'Villa Tirumala Part 3 · Olive, oak & ivory home with lift & first-floor Home ICU'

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

    # 1. EXTERIOR & ARRIVAL
    view('exterior', 'Villa Tirumala Part 3 · NE hero', [25.8, -6.8, 6.2], [7.2, 7.2, 3.8], 43, 'solid')
    cameras['hero'] = cameras['exterior'].copy()
    view('north_frontage', 'North elevation & dual Raj Niwas verandahs', [24.8, 7.6, 4.6], [8.5, 7.6, 4.4], 52, 'solid')
    view('east_front_elevation', 'East grand front elevation & portal', [7.4, -8.7, 2.3], [6.6, 3.0, 3.75], 62, 'solid')
    view('east_arrival', 'East arrival & Warm Limestone car porch', [16.8, -8.2, 2.3], [7.4, 4.6, 3.9], 54, 'solid')
    view('colony_overview', 'House & Tirumala Colony park', [28.0, -14.4, 32.0], [13.0, -1.8, 3.2], 55, 'solid')
    view('verandah', 'Ground Raj Niwas verandah & lotus inlay', pt(22.2, 6.4, 1.55), pt(34.5, 4.4, 1.12), 66)
    view('east_verandah', 'East entrance verandah & grand oak doors', pt(38.1, 11.8, 1.54), pt(34.8, 16.5, 1.26), 68)
    view('car_porch', 'Warm Limestone NE car porch', pt(44.5, 1.8, 1.56), pt(44.5, 15.0, 0.85), 62, 'solid')

    # 2. GROUND FLOOR — NW DRAWING ROOM, CENTRAL LIVING & NE POOJA MANDIR, GRAND MASTER WING, KITCHEN, EXPANDED STORE & LIFT
    view('drawing_room', 'NW separate formal drawing room (245 sf)', pt(15.2, 10.6, 1.55), pt(4.5, 4.8, 1.15), 66)
    view('living_hall', 'Central living hall & verandah slider (307 sf)', pt(20.0, 17.8, 1.56), pt(29.8, 9.5, 1.25), 68, openSliders=['living_verandah_slider'])
    view('puja_mandir', 'Northeast Pooja Mandir & grand East entry', pt(28.2, 12.2, 1.54), pt(34.6, 11.2, 1.25), 64)
    view('dining_atrium', 'Open connected living, dining & chef kitchen', pt(20.2, 27.6, 1.56), pt(35.8, 24.4, 1.45), 68)
    view('kitchen', 'Open 156 sf kitchen · cream quartzite, olive & oak', pt(33.2, 26.8, 1.56), pt(44.2, 24.2, 1.15), 68)
    view('store_room', 'Expanded 52 sf walk-in pantry & store room', pt(39.4, 33.4, 1.54), pt(39.2, 38.6, 1.18), 68)
    view('master_bedroom', 'Very grand 256 sf ground master suite', pt(4.0, 27.6, 1.54), pt(13.8, 34.4, 1.08), 66)
    view('master_dressing', 'Ground master walk-in dressing', pt(11.75, 25.9, 1.55), pt(12.95, 19.6, 1.16), 66)
    view('ground_master_bath', 'Grand 58 sf ground master spa bath', pt(9.2, 20.8, 1.52), pt(2.2, 21.4, 1.08), 68)
    view('lift_foyer_g', 'Ground floor lift & stair foyer', pt(19.0, 26.8, 1.56), pt(19.0, 33.4, 1.32), 64)

    view('stair_court', 'Oak staircase & olive court', pt(33.8, 28.4, 1.55), pt(26.6, 37.0, 1.55), 72)

    # 3. FIRST FLOOR — GRAND HOME ICU HALL, MATCHING RAJ NIWAS TERRACE, ENLARGED SW SUITE & GUEST/STUDY ROOM
    view('f1_home_icu', 'Grand 331.5 sf First-Floor Home ICU hall', pt(14.5, 18.5, H + 1.54), pt(30.0, 14.5, H + 1.12), 68, floor=1, openSliders=['f1_icu_north_slider', 'f1_icu_east_slider'])
    view('f1_icu_care_zone', 'F1 Home ICU profiling bed & OLED TV wall', pt(24.5, 11.8, H + 1.54), pt(30.0, 20.8, H + 1.12), 66, floor=1)
    view('f1_icu_verandah', 'F1 Raj Niwas lotus verandah & ICU slider', pt(25.2, 6.4, H + 1.56), pt(31.5, 13.5, H + 1.15), 68, floor=1, openSliders=['f1_icu_north_slider'])
    view('f1_open_terrace', 'F1 East open botanical terrace & pergola', pt(42.5, 4.5, H + 1.56), pt(39.5, 17.5, H + 1.15), 66, floor=1, openSliders=['f1_icu_east_slider'])
    view('f1_icu_bath', 'Barrier-free Home ICU spa bath (68 sf)', pt(9.2, 16.2, H + 1.52), pt(2.2, 16.2, H + 1.08), 68, floor=1)
    view('lift_foyer_f1', 'First-floor lift foyer & atrium gallery', pt(19.2, 26.8, H + 1.56), pt(19.0, 33.4, H + 1.32), 64, floor=1)
    view('f1_sw_suite', 'Enlarged 240 sf SW master suite', pt(4.0, 28.0, H + 1.54), pt(13.8, 34.8, H + 1.08), 66, floor=1)
    view('f1_guest_study', 'SE guest & study bedroom (single bed + desk, no bath)', pt(40.2, 25.8, H + 1.54), pt(39.4, 35.0, H + 1.04), 68, floor=1)
    view('atrium_gallery', 'First-floor double-height atrium gallery', pt(19.6, 23.4, H + 1.58), pt(31.0, 32.0, H + 0.30), 70, floor=1)

    # 4. SECOND FLOOR — COASTAL STUDIO, LIFT HALL & ROOFTOP TERRACES
    view('stair_top', 'Second-floor stair head, clear plaster on both sides', pt(24.5, 31.9, 2 * H + 1.60), pt(24.3, 38.2, 2 * H - 1.35), 72, floor=2)
    view('office_tv_hall', 'F2 coastal executive studio & TV lounge', pt(14.5, 17.6, 2 * H + 1.56), pt(30.5, 13.2, 2 * H + 1.18), 66, floor=2)
    view('rooftop_terrace', 'F2 West coastal pergola & rooftop terrace', pt(6.7, 34.8, 2 * H + 1.58), pt(6.7, 16.0, 2 * H + 1.25), 64, floor=2)

    # 5. FLOOR PLANS
    view('ground', 'Ground floor plan', [6.1, 7.62, 22.8], [6.1, 7.62, 0.0], 45, 'plan', 0)
    view('first', 'First floor plan', [6.1, 7.62, 25.8], [6.1, 7.62, H], 45, 'plan', 1)
    view('second', 'Second floor plan', [6.1, 7.62, 28.8], [6.1, 7.62, 2 * H], 45, 'plan', 2)

    # Start Walk-In squarely on the open marble entry portico facing the main fluted-teak double doors (zero chairs underfoot!)
    ws_pos = pt(20.5, 6.2, 1.55)
    ws_tgt = pt(20.5, 10.5, 1.32)
    dx, dy, dz = (t - p for p, t in zip(ws_pos, ws_tgt))
    scene['walkStart'] = dict(
        position=list(ws_pos), target=list(ws_tgt), label='Main Entrance Portico', fov=66,
        mode='walk', floor=0, enter_walk=True, eye_height_above_ffl_m=1.55,
        walker=dict(
            position=list(ws_pos),
            yaw_rad=round(math.atan2(-dx, dy), 5),
            pitch_rad=round(math.atan2(dz, math.hypot(dx, dy)), 5),
        ),
    )
    # Also set `scene['walk']` (used directly by `viewer.enterWalk()` / `spawn()`) for arrival + all 3 floors!
    scene['walk'] = {
        'arrival': {'position': pt(20.5, 6.2, 0.028), 'yaw_deg': 90},
        'eye_height': 1.63,
        'floors': [
            {'floor': 0, 'position': pt(20.5, 6.2, 0.028), 'yaw_deg': 90},
            {'floor': 1, 'position': pt(19.5, 25.0, H + 0.02), 'yaw_deg': 270},
            {'floor': 2, 'position': pt(18.0, 27.5, 2 * H + 0.02), 'yaw_deg': 270},
        ],
    }


def make_villa_tirumala_part3_scene(building: dict, report: dict, base_scene_builder) -> dict:
    """Assemble Villa Tirumala Part 3's complete 3D PBR scene."""
    scene = base_scene_builder(building, report)
    H = float(scene['floor_height'])

    scene['solar'] = dict(
        azimuth_deg=38, elevation_deg=39, vector_local=[0.612, -0.479, 0.629],
        method='Illustrative morning light on the ivory plaster, olive joinery and dual Raj Niwas verandahs',
    )

    # The window and glass-door slots; `apply_vt_p3_themes` gives them their olive default and keeps every earlier colour.
    register_part2_materials(scene, default_window_theme='peacock_blue')

    strip_roles = {
        'furniture', 'rug', 'decor', 'detail', 'fixture', 'curtain', 'lamp',
        'canopy', 'carport', 'pipe', 'step', 'site', 'gate', 'plinth',
        'parapet', 'coping', 'railing', 'band', 'fascia', 'roof-edge',
        'post', 'shade', 'pergola', 'soffit', 'door-portal', 'ceiling-feature',
        'landscape', 'plant-proxy', 'screen', 'fin', 'accent', 'massing',
    }
    outdoor_owners = {'covered_entry', 'verandah', 'east_verandah', 'car_porch', 'east_setback', 'u_large_terrace', 's_open_terrace', 's_sunset_balcony'}
    scene['nodes'][:] = [
        n for n in scene['nodes']
        if not (
            n.get('role') in strip_roles
            or (n.get('owner') in outdoor_owners and n.get('role') in ('floor', 'finish', 'threshold'))
            or n.get('owner') in ('u_open_to_below', 's_raised_rooflight', 'main_double_doors', 'east_grand_doors', 'sf_hall_portal', 'master_dressing_portal', 'kitchen_dining_portal')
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
        elif n.get('role') == 'floor' and n.get('owner') in ('powder_room', 'master_bath', 'u_icu_bath', 'u_guest_bath'):
            n['material'] = 't11-floor-bath-stone'

    k_ext = SceneKit(random.Random(2701))
    build_villa_tirumala_part3_exterior(k_ext, scene, building, H)
    scene['assets'].update(k_ext.assets)
    for table in ('nodes', 'lights', 'furniture', 'colliders', 'editables', 'vegetation'):
        scene.setdefault(table, []).extend(getattr(k_ext, table))

    k_int = SceneKit(random.Random(2702))
    build_vt_p3_stair(k_int, H)
    build_vt_p3_lift(k_int, scene, H)
    build_atrium_and_skylight_vt_p3(k_int, H)
    assets = furnish_ground_floor_vt_p3(k_int, scene, building, H)
    furnish_first_floor_vt_p3(k_int, scene, building, H, assets)
    furnish_second_floor_vt_p3(k_int, scene, building, H, assets)
    scene['assets'].update(k_int.assets)
    for table in ('nodes', 'lights', 'furniture', 'colliders', 'editables', 'vegetation'):
        scene.setdefault(table, []).extend(getattr(k_int, table))

    register_vt3_materials(scene)
    apply_vt_p3_finishes(scene, H)

    # Exterior windows and glass sliding doors, moving leaves included, use the live theme materials.
    recolor_exterior_windows_to_part2_theme(scene, slider_ids=_VT3_SLIDER_IDS)
    _recolor_slider_door_leaves(scene, _VT3_SLIDER_IDS)
    apply_vt_p3_themes(scene)

    refine_vt_p3_details(scene)
    scene['nodes'][:] = _dedupe_node_ids(scene['nodes'])
    for plant in scene['vegetation']:
        plant['seed'] = crc32(plant['id'].encode()) % 9000 + 300   # the same plants in every build
    _compact_meshes(scene['assets'])
    _set_daylight(scene)
    _configure_cameras_and_walk(scene, H)
    return scene


def _set_daylight(scene: dict) -> None:
    """Warm morning light that keeps ivory plaster ivory, outside and in. Runs last: shared builders set their own profile."""
    show = scene.setdefault('presentation', {})
    show.setdefault('exterior', {}).update(contrast=1.10, punch=0.30, warmth=0.40)
    show.setdefault('interior', {}).update(
        dayLampLevel=0.42, daylightExposureScale=0.45, exposureScale=0.88, warmth=0.09, contrast=1.04, punch=0.21, vignette=0.10,
    )
    lighting = show.setdefault('lighting', {})
    lighting.setdefault('day', {}).update(
        sun=6.0, sunColor='#fff1dd', skyBounceColor='#fff1d8', env=0.085, bounceColor='#fff5e8', bounce=1.9, rayleigh=1.2,
    )
    # Warm-white 3500 K fittings: close enough to daylight that lamp-lit and window-lit plaster read as one colour.
    for lamp in scene['lights']:
        if lamp.get('kind') != 'exterior' and lamp.get('color') in ('#ffdfae', '#ffdfa6', '#ffdfa8'):
            lamp['color'] = '#ffe5bf'
    lighting['dusk'] = dict(bounce=0.20, exposure=1.32, bloom=0.25)


def _compact_meshes(assets: dict) -> None:
    """Store this villa's own meshes to a tenth of a millimetre; the extra digits only make the page heavier."""
    for key, mesh in assets.items():
        if key.startswith('vt3-'):
            mesh['vertices'] = [[round(c, 4) for c in p] for p in mesh['vertices']]
            if mesh.get('normals'):
                mesh['normals'] = [[round(c, 3) for c in p] for p in mesh['normals']]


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
