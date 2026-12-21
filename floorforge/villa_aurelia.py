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
from .villa_tirumala_heritage import (
    MAT_BRASS_ANTIQUE,
    MAT_STEP_LIMESTONE,
    MAT_STEP_RISER,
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
    view('west_gully_walk', 'North garden alley & living frontage', pt(1.5, 2.0, 1.55), pt(15.5, 2.0, 1.30), 62)
    view('south_gully_walk', 'Full-width South rear garden gully', pt(3.5, 38.75, 1.55), pt(34.0, 38.75, 1.35), 62)

    # 3. GROUND-FLOOR LUXURY INTERIORS (NO ICU / NO CAREGIVER!)
    view('drawing_room', 'Expanded 138 sq ft formal NE drawing room', pt(25.2, 18.6, 1.54), pt(35.0, 11.8, 1.18), 64,
         openSliders=['drawing_north_slider'])
    view('drawing_to_living', 'Drawing to grand living (sliders open)', pt(31.5, 16.0, 1.54), pt(11.5, 16.5, 1.15), 66,
         openSliders=['drawing_west_slider', 'drawing_north_slider'])
    view('pooja_mandir', 'Sacred Pooja Mandir (Dining/Kitchen entry)', pt(34.75, 20.1, 1.48), pt(38.4, 18.2, 1.25), 64)
    view('living_hall', 'Grand 336 sq ft living hall (sofa against north wall)', pt(16.8, 19.6, 1.56), pt(13.2, 6.8, 1.15), 68, openMain=True)
    view('living_media', 'Grand 12.5 ft TV wall & flush west gallery', pt(19.6, 10.6, 1.56), pt(11.8, 22.8, 1.25), 68)
    view('dining_atrium', 'Double-height dining atrium & wide portal', pt(19.5, 22.8, 1.55), pt(28.5, 26.5, 2.35), 70)
    view('kitchen', 'Widened modular kitchen, island & Pooja foyer', pt(31.2, 26.2, 1.55), pt(44.5, 23.0, 1.18), 66)
    view('master_bedroom', 'Grand 259 sq ft ground master suite', pt(2.2, 26.8, 1.52), pt(16.8, 31.2, 1.12), 66)
    view('ground_master_bath', 'Ground master spa bath (54 sq ft)', pt(2.90, 22.6, 1.50), pt(2.90, 15.8, 1.05), 70)
    view('gold_stairs', 'Jaisalmer gold staircase', pt(30.5, 29.0, 1.95), pt(24.0, 36.2, 1.20), 68, 'solid')
    view('stairs_closeup', 'Clean monolithic white staircase & Flight-3 soffit', pt(19.6, 22.8, 1.56), pt(20.4, 33.2, 2.30), 60, 'solid')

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


def _clamp_va_box_node(
    node: dict,
    *,
    x0_min: float | None = None,
    x1_max: float | None = None,
    y0_min: float | None = None,
    y1_max: float | None = None,
    z0_min: float | None = None,
    set_bounds: tuple[float, float, float, float] | None = None,
) -> None:
    """Resize an axis-aligned box node in-place."""
    px, py, pz = node['position']
    sx, sy, sz = node['scale']
    nz0, nz1 = pz - 0.5 * sz, pz + 0.5 * sz
    if z0_min is not None:
        nz0 = max(nz0, z0_min)
    if set_bounds is not None:
        nx0, ny0, nx1, ny1 = set_bounds
    else:
        nx0, nx1 = px - 0.5 * sx, px + 0.5 * sx
        ny0, ny1 = py - 0.5 * sy, py + 0.5 * sy
        if x0_min is not None:
            nx0 = max(nx0, x0_min)
        if x1_max is not None:
            nx1 = min(nx1, x1_max)
        if y0_min is not None:
            ny0 = max(ny0, y0_min)
        if y1_max is not None:
            ny1 = min(ny1, y1_max)
    if nx1 <= nx0 + 0.004 or ny1 <= ny0 + 0.004 or nz1 <= nz0 + 0.004:
        return
    node['position'] = [round(0.5 * (nx0 + nx1), 4), round(0.5 * (ny0 + ny1), 4), round(0.5 * (nz0 + nz1), 4)]
    node['scale'] = [round(nx1 - nx0, 4), round(ny1 - ny0, 4), round(nz1 - nz0, 4)]


def _clean_va_stair_and_step_list(nodes: list[dict]) -> list[dict]:
    """Keep Villa Aurelia's stair carriages clean architectural white (zero side gold triangles,
    zero golden undersides, zero Flight-3 top Z-fighting) and harmonize porch/verandah steps to warm limestone."""
    cleaned: list[dict] = []
    for n in nodes:
        nid = str(n.get('id') or '')
        # Harmonize Verandah, East Gully & NE Pedestrian steps to warm-cream limestone + taupe risers (zero orange clash!)
        if nid in (
            'verandah/porch-step', 'verandah/east-coping', 'east_setback/porch-step',
            'va-ped-step-0', 'va-ped-step-1', 'va-ped-step-2',
        ):
            n['material'] = MAT_STEP_LIMESTONE
            cleaned.append(n)
            continue
        if nid in (
            'verandah/porch-step-face', 'verandah/east-coping-face',
            'va-ped-step-riser-0', 'va-ped-step-riser-1', 'va-ped-step-riser-2',
        ):
            n['material'] = MAT_STEP_RISER
            cleaned.append(n)
            continue
        if nid in ('verandah/porch-step-reveal', 'verandah/east-coping-reveal'):
            n['material'] = MAT_BRASS_ANTIQUE
            cleaned.append(n)
            continue
        # Keep North Verandah & F1 terrace column shoes/caps crisp architectural white (zero black dashes on facade!)
        owner = str(n.get('owner') or '')
        if n.get('role') == 'post' and n.get('material') == 'bp2-charcoal' and owner.startswith(('verandah/col-', 'u_large_terrace/col-')):
            n['material'] = 't12-whitewash'
            if owner.startswith('verandah/col-') and n.get('position', [0])[0] > 12.0:
                _clamp_va_box_node(n, x1_max=12.205)
            cleaned.append(n)
            continue
        if not nid.startswith(('stair-0/', 'stair-1/')):
            cleaned.append(n)
            continue
        if nid.endswith('-body-return'):
            continue
        suffix = nid.split('/', 1)[1]
        if suffix in ('f1-waist-slab', 'f2-waist-slab', 'f3-waist-slab'):
            n['material'] = 't12-whitewash'
            cleaned.append(n)
            continue
        is_body = suffix.endswith('-body')
        is_tread = suffix.endswith('-tread')
        is_led = suffix.endswith('-led')
        if not (is_body or is_tread or is_led):
            cleaned.append(n)
            continue
        if is_body:
            n['material'] = 't12-whitewash'
        if suffix.startswith('f1-tread-'):
            _clamp_va_box_node(n, y1_max=6.165)
        elif suffix.startswith('se-landing-'):
            if is_body:
                _clamp_va_box_node(n, set_bounds=(0.7620, 5.1856, 1.8288, 6.2444))
            else:
                _clamp_va_box_node(n, x1_max=1.816, y1_max=6.234)
        elif suffix.startswith('f2-tread-'):
            _clamp_va_box_node(n, x1_max=1.746)
        elif suffix.startswith('sw-landing-'):
            if is_body:
                _clamp_va_box_node(n, x1_max=1.8288, y0_min=8.526)
            else:
                _clamp_va_box_node(n, x1_max=1.8288, y0_min=8.616)
        elif suffix.startswith('f3-tread-'):
            x_lim = 2.880 if suffix.startswith('f3-tread-4-') else None
            _clamp_va_box_node(n, x1_max=x_lim, y0_min=8.616)
        cleaned.append(n)
    return cleaned


def _clean_va_stairs_and_steps(scene: dict, H: float) -> None:
    """Apply Villa Tirumala's clean white staircase carriage & harmonized limestone step polish to Villa Aurelia."""
    scene['nodes'] = _clean_va_stair_and_step_list(scene['nodes'])
    for grp in scene.get('finishOptions', []):
        for opt in grp.get('options', []):
            if 'nodes' in opt:
                opt['nodes'] = _clean_va_stair_and_step_list(opt['nodes'])

    k_st = SceneKit(random.Random(2409))
    # Flight-3 clean white top risers & ceiling soffit seals at X = 2.8956 m (y_ft = 30.5', zero Z-fighting!)
    # 17 risers/floor -> top of f3-tread-4 = 16/17 * H = 2.9647 m (stair-0) and H + 2.9647 = 6.1147 m (stair-1)
    f3_top_0 = 16.0 * H / 17.0
    f3_top_1 = H + f3_top_0
    k_st.rect((2.880, 8.536, f3_top_0, 2.8950, 9.598, H + 0.004), 't12-whitewash', 0, 'stair', 'stair-0/f3-top-riser', 'stair-0')
    k_st.rect((2.884, 8.536, f3_top_0 + 0.010, 2.8956, 9.598, 2.9990), 't12-whitewash', 0, 'stair', 'stair-0/f3-ceiling-seal', 'stair-0')
    k_st.rect((2.880, 8.536, f3_top_1, 2.8950, 9.598, 2.0 * H + 0.004), 't12-whitewash', 1, 'stair', 'stair-1/f3-top-riser', 'stair-1')
    k_st.rect((2.884, 8.536, f3_top_1 + 0.010, 2.8956, 9.598, 6.1490), 't12-whitewash', 1, 'stair', 'stair-1/f3-ceiling-seal', 'stair-1')
    # Warm 2700K concealed under-tread LED strips under Verandah upper step & East Gully step
    vy0, vy1 = sorted((local_m(39.32, 2.80)[0], local_m(39.32, 8.20)[0]))
    vx_step = local_m(39.32, 2.80)[1]
    k_st.rect((vy0 + 0.05, vx_step - 0.018, -0.018, vy1 - 0.05, vx_step + 0.004, -0.004), 'cove_led_warm', 0, 'cove', 'va/verandah-upper-step-led', 'verandah')
    es_x = local_m(47.18, 20.68)[0]
    es_y0, es_y1 = sorted((local_m(47.18, 20.68)[1], local_m(49.45, 20.68)[1]))
    k_st.rect((es_x - 0.018, es_y0 + 0.04, -0.118, es_x + 0.004, es_y1 - 0.04, -0.104), 'cove_led_warm', 0, 'cove', 'va/east-gully-step-led', 'east_setback')
    scene['assets'].update(k_st.assets)
    scene['nodes'].extend(k_st.nodes)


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
    _clean_va_stairs_and_steps(scene, H)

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
