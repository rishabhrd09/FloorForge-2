"""Villa Tirumala Part 3: Main Scene Composer & Camera Menu."""
from __future__ import annotations

import copy
import math
import random

from .part2_themes import (
    MAT_SLIDER_FRAME,
    MAT_STEP_LIMESTONE,
    MAT_STEP_RISER,
    _clamp_box_node,
    recolor_exterior_windows_to_part2_theme,
    register_part2_materials,
    register_part2_theme_controls,
)
from .scene_kit import Kit as SceneKit
from .tirumala_7 import FLOOR_H_MM, FT, PLINTH_MM, PORCH_DROP_MM, WALL_MM, box_m, local_m
from .villa_tirumala_part3_exterior import build_villa_tirumala_part3_exterior
from .villa_tirumala_part3_interiors import (
    apply_vt_p3_finishes,
    build_atrium_and_skylight_vt_p3,
    build_vt_p3_lift,
    build_vt_p3_stair,
    furnish_first_floor_vt_p3,
    furnish_ground_floor_vt_p3,
    furnish_second_floor_vt_p3,
)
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


def _clean_vt_p3_stairs(scene: dict, H: float) -> None:
    """Keep Part 3's 14' x 7' monolithic white 3-flight U-stair (x=22..36', y=33..40',
    3'3" East/West flights & 3'6" South flight, 5 Flight-3 treads) razor-crisp with
    seamless white top-riser and ceiling-transition seals."""
    ox0, oy0, ox1, oy1 = box_m(22.0, 33.0, 36.0, 40.0)
    fw_ns = 3.5 * (FT / 1000.0)
    fw_ew = 3.25 * (FT / 1000.0)
    ix0, ix1 = ox0 + fw_ns, ox1
    iy0, iy1 = oy0 + fw_ew, oy1 - fw_ew

    def _clean(nodes: list[dict]) -> list[dict]:
        out: list[dict] = []
        for n in nodes:
            nid = str(n.get('id') or '')
            if not nid.startswith(('stair-0/', 'stair-1/')):
                if n.get('role') == 'step' and n.get('material') not in (MAT_STEP_LIMESTONE, MAT_STEP_RISER, 'cove_led_warm'):
                    n['material'] = MAT_STEP_LIMESTONE
                out.append(n)
                continue
            if nid.endswith('-body-return'):
                continue
            suffix = nid.split('/', 1)[1]
            if suffix in ('f1-waist-slab', 'f2-waist-slab', 'f3-waist-slab'):
                n['material'] = 't12-whitewash'
                out.append(n)
                continue
            is_body = suffix.endswith('-body')
            is_tread = suffix.endswith('-tread')
            is_led = suffix.endswith('-led')
            if not (is_body or is_tread or is_led):
                out.append(n)
                continue
            if is_body:
                n['material'] = 't12-whitewash'
            if suffix.startswith('f1-tread-'):
                _clamp_box_node(n, y1_max=iy0 - 0.016)
            elif suffix.startswith('se-landing-'):
                if is_body:
                    _clamp_box_node(n, set_bounds=(ox0, oy0, ix0, iy0))
                else:
                    _clamp_box_node(n, x1_max=ix0 - 0.008, y1_max=iy0 - 0.008)
            elif suffix.startswith('f2-tread-'):
                _clamp_box_node(n, x1_max=ix0 - 0.016)
            elif suffix.startswith('sw-landing-'):
                if is_body:
                    _clamp_box_node(n, x1_max=ix0, y0_min=iy1)
                else:
                    _clamp_box_node(n, x1_max=ix0, y0_min=iy1 + 0.008)
            elif suffix.startswith('f3-tread-'):
                x_lim = ix1 - 0.015 if suffix.startswith('f3-tread-5-') else None
                _clamp_box_node(n, x1_max=x_lim, y0_min=iy1 + 0.008)
            out.append(n)
        return out

    scene['nodes'] = _clean(scene['nodes'])
    for grp in scene.get('finishOptions', []):
        for opt in grp.get('options', []):
            if 'nodes' in opt:
                opt['nodes'] = _clean(opt['nodes'])

    k_st = SceneKit(random.Random(2707))
    f3_top = 17.0 * H / 18.0
    for f_idx, z_top_floor, f_off in ((0, H, 0.0), (1, 2.0 * H, H)):
        k_st.rect((ix1 - 0.015, iy1, f_off + f3_top, ix1 - 0.001, oy1, z_top_floor + 0.004),
                  't12-whitewash', f_idx, 'stair', f'stair-{f_idx}/f3-top-riser', f'stair-{f_idx}')
        k_st.rect((ix1 - 0.011, iy1, f_off + f3_top + 0.010, ix1, oy1, z_top_floor - 0.151),
                  't12-whitewash', f_idx, 'stair', f'stair-{f_idx}/f3-ceiling-seal', f'stair-{f_idx}')
        k_st.rect((ox0 - 0.02, oy0 - 0.02, z_top_floor - 0.18, ox0 + 0.18, oy1 + 0.02, z_top_floor + 0.02),
                  't12-whitewash', f_idx, 'wall', f'stair-{f_idx}/south-slab-seal', f'stair-{f_idx}')
    scene['assets'].update(k_st.assets)
    scene['nodes'].extend(k_st.nodes)


def _recolor_slider_door_leaves(scene: dict, slider_ids: set[str]) -> int:
    """Also map moving sliding-glass-door panel frames onto `p2-slider-frame` so switching
    between Peacock Blue, Monsoon Blue, Lake Teal, Warm Teak & Original updates BOTH fixed
    window frames AND sliding glass door leaves live!"""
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
    scene['presentation']['title'] = 'Villa Tirumala Part 3 · First-floor Home ICU, Lift & Peacock Blue glass'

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
    view('east_front_elevation', 'East grand front elevation & portal', [6.8, -7.8, 4.2], [6.8, 4.8, 4.1], 58, 'solid')
    view('east_arrival', 'East arrival & Warm Limestone car porch', [16.8, -8.2, 2.3], [7.4, 4.6, 3.9], 54, 'solid')
    view('colony_overview', 'House & Tirumala Colony park', [28.0, -14.4, 32.0], [13.0, -1.8, 3.2], 55, 'solid')
    view('verandah', 'Ground Raj Niwas verandah & lotus inlay', pt(22.2, 6.4, 1.55), pt(34.5, 4.4, 1.12), 66)
    view('east_verandah', 'East entrance verandah & grand teak doors', pt(38.1, 11.8, 1.54), pt(34.8, 16.5, 1.26), 68)
    view('car_porch', 'Warm Limestone NE car porch', pt(44.5, 1.8, 1.56), pt(44.5, 15.0, 0.85), 62, 'solid')

    # 2. GROUND FLOOR — NW DRAWING ROOM, CENTRAL LIVING & NE POOJA MANDIR, GRAND MASTER WING, KITCHEN, EXPANDED STORE & LIFT
    view('drawing_room', 'NW separate formal drawing room (245 sf)', pt(15.2, 10.6, 1.55), pt(4.5, 4.8, 1.15), 66)
    view('living_hall', 'Central living hall & verandah slider (307 sf)', pt(20.0, 17.8, 1.56), pt(29.8, 9.5, 1.25), 68, openSliders=['living_verandah_slider'])
    view('puja_mandir', 'Northeast Pooja Mandir & grand East entry', pt(28.2, 12.2, 1.54), pt(34.6, 11.2, 1.25), 64)
    view('dining_atrium', 'Open connected living, dining & chef kitchen', pt(20.2, 27.6, 1.56), pt(35.8, 24.4, 1.45), 68)
    view('kitchen', 'Open 156 sf olive granite & wood kitchen', pt(33.2, 26.8, 1.56), pt(44.2, 24.2, 1.15), 68)
    view('store_room', 'Expanded 52 sf walk-in pantry & store room', pt(39.4, 33.4, 1.54), pt(39.2, 38.6, 1.18), 68)
    view('master_bedroom', 'Very grand 256 sf ground master suite', pt(4.0, 27.6, 1.54), pt(13.8, 34.4, 1.08), 66)
    view('master_dressing', 'Ground master walk-in dressing', pt(13.2, 23.4, 1.54), pt(13.2, 18.8, 1.22), 66)
    view('ground_master_bath', 'Grand 58 sf ground master spa bath', pt(9.2, 20.8, 1.52), pt(2.2, 21.4, 1.08), 68)
    view('lift_foyer_g', 'Ground floor 6x7 lift & stair core', pt(19.0, 26.8, 1.56), pt(19.0, 33.4, 1.32), 64)

    # 3. FIRST FLOOR — GRAND HOME ICU HALL, MATCHING RAJ NIWAS TERRACE, ENLARGED SW SUITE & GUEST/STUDY ROOM
    view('f1_home_icu', 'Grand 331.5 sf First-Floor Home ICU hall', pt(14.5, 18.5, H + 1.54), pt(30.0, 14.5, H + 1.12), 68, floor=1, openSliders=['f1_icu_north_slider', 'f1_icu_east_slider'])
    view('f1_icu_care_zone', 'F1 Home ICU profiling bed & OLED TV wall', pt(24.5, 11.8, H + 1.54), pt(30.0, 20.8, H + 1.12), 66, floor=1)
    view('f1_icu_verandah', 'F1 Raj Niwas lotus verandah & ICU slider', pt(25.2, 6.4, H + 1.56), pt(31.5, 13.5, H + 1.15), 68, floor=1, openSliders=['f1_icu_north_slider'])
    view('f1_open_terrace', 'F1 East open botanical terrace & pergola', pt(42.5, 4.5, H + 1.56), pt(39.5, 17.5, H + 1.15), 66, floor=1, openSliders=['f1_icu_east_slider'])
    view('f1_icu_bath', 'Barrier-free Home ICU spa bath (68 sf)', pt(9.2, 16.2, H + 1.52), pt(2.2, 16.2, H + 1.08), 68, floor=1)
    view('lift_foyer_f1', 'First-floor lift foyer & atrium gallery', pt(19.2, 26.8, H + 1.56), pt(19.0, 33.4, H + 1.32), 64, floor=1)
    view('f1_sw_suite', 'Enlarged 240 sf SW master suite', pt(4.0, 28.0, H + 1.54), pt(13.8, 34.8, H + 1.08), 66, floor=1)
    view('f1_guest_study', 'SE guest & study bedroom (single bed + desk, no bath)', pt(40.2, 25.8, H + 1.54), pt(39.4, 35.0, H + 1.04), 68, floor=1)
    view('atrium_gallery', 'First-floor double-height atrium gallery', pt(21.0, 24.4, H + 1.56), pt(30.0, 29.8, H - 0.50), 66, floor=1)

    # 4. SECOND FLOOR — COASTAL STUDIO, LIFT HALL & ROOFTOP TERRACES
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
        method='Illustrative morning light highlighting dual Raj Niwas verandahs, First-Floor Home ICU & Peacock Blue glass',
    )
    scene.setdefault('presentation', {}).setdefault('exterior', {}).update(contrast=1.10, punch=0.31, warmth=0.16)
    scene['presentation'].setdefault('interior', {}).update(dayLampLevel=0.42, daylightExposureScale=0.50, exposureScale=1.13, warmth=0.06)
    scene['presentation'].setdefault('lighting', {}).setdefault('day', {}).update(
        sun=5.4, sunColor='#fff1dd', skyBounceColor='#f5f9ff', env=0.32, bounceColor='#fff5e8', bounce=0.67,
    )
    scene['presentation']['lighting']['dusk'] = dict(bounce=0.20, exposure=1.32, bloom=0.25)

    # Register Peacock Blue (default), Monsoon Blue, Lake Teal, Warm Teak & Original window/glass-door themes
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

    apply_vt_p3_finishes(scene, H)
    _clean_vt_p3_stairs(scene, H)

    # Recolor ALL exterior windows AND glass sliding doors (including moving slider leaves!) to live theme materials
    recolor_exterior_windows_to_part2_theme(scene, slider_ids=_VT3_SLIDER_IDS)
    _recolor_slider_door_leaves(scene, _VT3_SLIDER_IDS)
    register_part2_theme_controls(scene, default_window_theme='peacock_blue')
    # Update label clearly to reflect BOTH glass doors & windows!
    for grp in scene.get('finishOptions', []):
        if grp.get('id') == 'windows_theme':
            grp['label'] = 'Glass doors & windows'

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
