"""Villa Tirumala: Main Scene Composer & Camera Menu.

Combines Tirumala 12's 100% authentic 2,000 sq ft Ground Floor (exact Drawing & Living Hall with
75" OLED TV on the Master Bedroom north wall and backless dual-sided sage sofa, Dining Hall with
3-panel botanical triptych, built-in banquette & cane chairs, Sage & Cream Modular Kitchen with
rattan pendants, Boutique Home ICU with 3-position profiling care bed & twin sliders, Caregiver
Suite, Moroccan-tile baths, Ground Master Suite, Raj Niwas lotus Verandah, Warm Limestone Car
Porch & both outside slopes, slatted gates & Tirumala Colony park) with Villa Aurelia's First &
Second Floors (expanded 273 sq ft NW Master Suite with private terrace door, 80 sq ft Grand
Master Spa Bath, Zen Meditation Sanctuary, 81 sq ft Double-Height Dining Atrium, Coastal F2
Executive Studio & TV Lounge, West Pergola Terrace, and extended 112.5 sq ft outdoor sunroof).
"""
from __future__ import annotations

import copy
import math
import random
from functools import lru_cache

from .scene_kit import Kit as SceneKit
from .tirumala_7 import FLOOR_H_MM, FT, PLINTH_MM, PORCH_DROP_MM, WALL_MM, local_m
from .villa_tirumala_exterior import (
    build_terraces_parapets_and_all_sides_facade,
    register_villa_tirumala_materials,
    upgrade_villa_tirumala_windows,
)
from .villa_tirumala_heritage import (
    build_vt_heritage_ground_exterior,
    is_t12_replaced_heritage_light,
    is_t12_replaced_heritage_node,
    is_t12_replaced_heritage_veg,
)
from .villa_tirumala_interiors import (
    apply_villa_tirumala_upper_finishes,
    build_double_height_atrium_and_skylight,
    build_tirumala_stair,
    build_upper_shared_assets,
    furnish_first_floor,
    furnish_ground_master_wing,
    furnish_second_floor,
)
from .villa_tirumala_plan import (
    EDITION,
    FINISHES,
    build_villa_tirumala_plan_reference,
    compile_villa_tirumala_plan,
    coordinate_levels,
    load_tirumala_12_building,
)

__all__ = [
    'EDITION',
    'FINISHES',
    'FLOOR_H_MM',
    'FT',
    'PLINTH_MM',
    'PORCH_DROP_MM',
    'WALL_MM',
    'build_villa_tirumala_plan_reference',
    'compile_villa_tirumala_plan',
    'coordinate_levels',
    'make_villa_tirumala_scene',
]

_T12_F0_DOOR_MOTION_KEYS = {'icu_north_slider', 'icu_west_slider', 'main_double_doors'}
_T12_SW_WALL_IDS = {'g-wall-0', 'g-wall-1', 'g-wall-3', 'g-wall-5', 'g-wall-15', 'g-wall-18', 'g-wall-20'}
_T12_SW_OWNERS = _T12_SW_WALL_IDS | {
    't7-boundary-west-s', 't7-boundary-south-w', 'west_gully', 'master_bath', 'master_bath_door', 'master_bath_high_window',
    'master_bedroom', 'master_bedroom/doors', 'master_bedroom_door', 'master_west_gully_door',
    't11/portal-master_west_gully_door', 'master_west_window', 'caregiver_west_window',
}


def _is_t12_sw_owner(owner: str) -> bool:
    if not owner:
        return False
    if owner in _T12_SW_OWNERS:
        return True
    return owner.startswith(('master_bedroom/', 'master_bath/', 'west_gully/'))


def _is_t12_sw_orphan(node: dict) -> bool:
    """Exclude orphaned T12 door handles, old showerhead & ceiling downlights inside the replaced SW Master Wing."""
    if node.get('floor', 0) != 0:
        return False
    own = str(node.get('owner') or '')
    nid = str(node.get('id') or '')
    if own == nid or own.startswith('object-') or nid == 't7-detail-760':
        if node.get('role') in ('door', 'downlight', 'detail', 'fixture'):
            x, y, _ = node['position']
            # Strictly inside master_bedroom (x_ft < 16.85, y_ft > 26.15) or master_bath (x_ft < 5.38, y_ft > 18.15)
            if (x < 4.22 and y > 10.10) or (x < 6.66 and y > 13.60):
                return True
    return False


def _is_vt_sw_base_node(node: dict) -> bool:
    if node.get('floor', 0) != 0:
        return False
    own = str(node.get('owner') or '')
    role = node.get('role')
    if own.startswith('vt-sw-wall-') and role in ('wall', 'trim', 'molding', 'baseboard', 'joinery'):
        return True
    if own in ('master_bedroom', 'master_bath') and role == 'floor':
        return True
    if own in ('master_bath_door', 'master_bedroom_door') and role in ('door', 'joinery', 'threshold'):
        if role == 'door' and own == node.get('id') and min(node['scale'][:2]) <= 0.025 and node['scale'][2] >= 0.5:
            return False
        return True
    return False


def _is_t12_sw_light(light: dict) -> bool:
    x, y, _ = light['position']
    # Ground master_bedroom (x_ft<=17, y_ft>=26 -> X<=4.28, Y>=10.05) or master_bath (x_ft<=5.5, y_ft>=18 -> X<=6.72, Y>=13.55)
    return (x <= 4.28 and y >= 10.05) or (x <= 6.72 and y >= 13.55)


_ICU_EQUIP_IDS = {
    'home_icu/equipment-cart', 'home_icu/patient-monitor',
    *(f't9-detail-{i}' for i in range(262, 276)),
}


def _icu_shift_delta_m(node: dict) -> tuple[float, float] | None:
    """Return local (dX_m, dY_m) shift to center Villa Tirumala's Home ICU care bed ensemble cleanly in the room."""
    if node.get('floor', 0) != 0:
        return None
    ow = str(node.get('owner') or '')
    nid = str(node.get('id') or '')
    # dx_ft < 0 -> West (+Y_m); dy_ft > 0 -> South (-X_m)
    if ow == 'home_icu/reclining-bed':
        return (-1.15 * FT / 1000.0, 2.00 * FT / 1000.0)
    if nid == 'home_icu/area-rug':
        return (-0.90 * FT / 1000.0, 1.50 * FT / 1000.0)
    if ow == 'home_icu/nightstand-n':
        return (-1.15 * FT / 1000.0, 1.40 * FT / 1000.0)
    if nid in _ICU_EQUIP_IDS:
        return (-0.90 * FT / 1000.0, 1.10 * FT / 1000.0)
    return None


def _shift_poly_xy(pts: list, dx_m: float, dy_m: float) -> list:
    return [[round(p[0] + dx_m, 4), round(p[1] + dy_m, 4)] for p in pts]


def _clamp_box_node(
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


def _clean_vt_stair_node_list(nodes: list[dict]) -> list[dict]:
    """Keep Villa Tirumala's stair carriages clean, simple architectural white with zero side gold
    triangles, zero golden underside slabs, and zero coplanar Flight 3 top Z-fighting strips."""
    cleaned: list[dict] = []
    for n in nodes:
        nid = str(n.get('id') or '')
        if not nid.startswith(('stair-0/', 'stair-1/')):
            cleaned.append(n)
            continue
        # Remove every thin golden return sliver (especially f3-tread-4-body-return that Z-fought at ceiling)
        if nid.endswith('-body-return'):
            continue
        is_s0 = nid.startswith('stair-0/')
        suffix = nid.split('/', 1)[1]
        # Crisp bright white waist slabs across both stair-0 and stair-1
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
        # Clean, simple monolithic white step risers, carriage blocks & landing undersides
        if is_body:
            n['material'] = 't12-whitewash'
        # Tuck treads, bodies & LEDs cleanly inside white guard shoes & waist slabs so ZERO gold peeks on sides
        if suffix.startswith('f1-tread-'):
            _clamp_box_node(n, y1_max=6.182 if is_s0 else 6.165)
        elif suffix.startswith('se-landing-'):
            if is_s0:
                _clamp_box_node(n, x1_max=1.0668 if is_tread else 1.0620, y1_max=6.245)
            elif is_body:
                _clamp_box_node(n, set_bounds=(0.000, 5.1856, 1.0668, 6.2444))
            else:
                _clamp_box_node(n, x1_max=1.056, y1_max=6.234)
        elif suffix.startswith('f2-tread-'):
            _clamp_box_node(n, x1_max=0.998 if is_s0 else 0.984)
        elif suffix.startswith('sw-landing-'):
            if is_body:
                _clamp_box_node(n, x1_max=1.060 if is_s0 else 1.0668, y0_min=8.996 if is_s0 else 8.984)
            else:
                _clamp_box_node(n, x1_max=1.0668, y0_min=9.058 if is_s0 else 9.074)
        elif suffix.startswith('f3-tread-'):
            x_lim = 2.118 if suffix.startswith('f3-tread-4-') else None
            z_lim = 2.778 if (is_s0 and suffix == 'f3-tread-4-body') else None
            _clamp_box_node(n, x1_max=x_lim, y0_min=9.058 if is_s0 else 9.074, z0_min=z_lim)
        cleaned.append(n)
    return cleaned


def _clean_vt_stairs(scene: dict, H: float) -> None:
    """Clean stair-0 & stair-1 geometry in both main scene nodes and finishOptions, and add seamless
    pure-white top-riser / ceiling-transition closures at X = 2.1336."""
    scene['nodes'] = _clean_vt_stair_node_list(scene['nodes'])
    for grp in scene.get('finishOptions', []):
        for opt in grp.get('options', []):
            if 'nodes' in opt:
                opt['nodes'] = _clean_vt_stair_node_list(opt['nodes'])

    k_st = SceneKit(random.Random(2407))
    # Floor 0 -> Floor 1 Flight-3 clean white top riser & ceiling soffit seal (zero Z-fighting at X = 2.1336)
    k_st.rect((2.118, 8.996, 2.9647, 2.1330, 10.054, H + 0.004), 't12-whitewash', 0, 'stair', 'stair-0/f3-top-riser', 'stair-0')
    k_st.rect((2.122, 8.996, 2.9697, 2.1336, 10.054, 2.9990), 't12-whitewash', 0, 'stair', 'stair-0/f3-ceiling-seal', 'stair-0')
    # Floor 1 -> Floor 2 Flight-3 clean white top riser & ceiling soffit seal
    k_st.rect((2.118, 8.984, 6.1250, 2.1330, 10.066, 2.0 * H + 0.004), 't12-whitewash', 1, 'stair', 'stair-1/f3-top-riser', 'stair-1')
    k_st.rect((2.122, 8.984, 6.1350, 2.1336, 10.066, 6.1490), 't12-whitewash', 1, 'stair', 'stair-1/f3-ceiling-seal', 'stair-1')
    scene['assets'].update(k_st.assets)
    scene['nodes'].extend(k_st.nodes)


def _apply_home_icu_bed_centering(
    nodes: list[dict],
    lights: list[dict],
    furniture: list[dict],
    colliders: list[dict],
    finish_options: list[dict],
) -> None:
    """Shift Villa Tirumala's Home ICU care bed, rug, bedside nightstand & monitor cart toward room center
    (including all 3 interactive `careBed` finish poses) without modifying Tirumala 12."""
    for n in nodes:
        delta = _icu_shift_delta_m(n)
        if delta:
            px, py, pz = n['position']
            n['position'] = [round(px + delta[0], 4), round(py + delta[1], 4), pz]
    for grp in finish_options:
        if grp.get('id') == 'careBed':
            for opt in grp.get('options', []):
                for n in opt.get('nodes', []):
                    delta = _icu_shift_delta_m(n)
                    if delta:
                        px, py, pz = n['position']
                        n['position'] = [round(px + delta[0], 4), round(py + delta[1], 4), pz]
    # Shift nightstand lamp light (original x_ft~37.53, y_ft~10.44 -> X~9.01, Y~3.80, z~0.90)
    ns_dx, ns_dy = -1.15 * FT / 1000.0, 1.40 * FT / 1000.0
    for lt in lights:
        lx, ly, lz = lt['position']
        if 8.65 <= lx <= 9.35 and 3.45 <= ly <= 4.15 and 0.60 <= lz <= 1.25:
            lt['position'] = [round(lx + ns_dx, 4), round(ly + ns_dy, 4), lz]
    item_deltas = {
        'home_icu/reclining-bed': (-1.15 * FT / 1000.0, 2.00 * FT / 1000.0),
        'home_icu/nightstand-n': (-1.15 * FT / 1000.0, 1.40 * FT / 1000.0),
        'home_icu/icu-equipment': (-0.90 * FT / 1000.0, 1.10 * FT / 1000.0),
    }
    for tbl in (furniture, colliders):
        for it in tbl:
            d = item_deltas.get(it.get('id'))
            if not d:
                continue
            if 'footprint' in it:
                it['footprint'] = _shift_poly_xy(it['footprint'], d[0], d[1])
            if 'polygon' in it:
                it['polygon'] = _shift_poly_xy(it['polygon'], d[0], d[1])
            if 'bounds' in it and len(it['bounds']) == 4:
                b0, b1, b2, b3 = it['bounds']
                it['bounds'] = [round(b0 + d[0], 4), round(b1 + d[1], 4), round(b2 + d[0], 4), round(b3 + d[1], 4)]


@lru_cache(maxsize=1)
def _build_tirumala_12_scene() -> dict:
    """Build Tirumala 12's authoritative scene in-memory once per process for exact Ground Floor grafting."""
    from .review import reports, validate
    from .scene import make_scene

    t12_building = load_tirumala_12_building()
    rep = reports(t12_building, validate(t12_building))
    return make_scene(t12_building, rep)


def _is_vt_base_f0_ceiling(node: dict) -> bool:
    """Return True for base-scene Ground Floor ceiling slabs/trays cut around Villa Tirumala's F1 atrium."""
    if node.get('floor') != 0 or node.get('role') != 'ceiling':
        return False
    nid = str(node.get('id') or '')
    return nid == 'F0-ceiling' or nid.startswith('object-')


def _configure_cameras_and_walk(scene: dict, H: float) -> None:
    cameras = scene['cameras']
    menu = scene.setdefault('presentation', {})['cameraMenu'] = []
    scene['presentation']['title'] = 'Villa Tirumala · Tirumala 12 ground & Villa Aurelia uppers'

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
    view('exterior', 'Villa Tirumala · NE hero', [25.8, -6.8, 6.2], [7.2, 7.2, 3.8], 43, 'solid')
    cameras['hero'] = cameras['exterior'].copy()
    view('north_frontage', 'North elevation & verandah', [24.8, 7.6, 4.4], [8.5, 7.6, 4.2], 52, 'solid')
    view('east_arrival', 'East arrival & Warm Limestone car porch', [16.8, -8.2, 2.3], [7.4, 4.6, 3.9], 54, 'solid')
    view('west_elevation', 'West garden elevation', [6.2, 25.5, 4.6], [6.2, 14.5, 4.1], 50, 'solid')
    view('south_elevation', 'South rear elevation & stair spine', [-10.8, 7.6, 4.7], [1.4, 7.6, 4.2], 50, 'solid')
    view('colony_overview', 'House, park & basketball court', [28.0, -14.4, 32.0], [13.0, -1.8, 3.2], 55, 'solid')
    view('evening', 'Evening glow on the verandah', [18.5, 2.0, 2.6], [10.4, 7.0, 2.4], 46, 'solid', grade='dusk')

    # 2. WARM LIMESTONE CAR PORCH & RAJ NIWAS VERANDAH (Exact Tirumala 12 framings)
    view('north_gate', 'Warm limestone gates & slopes', [17.4, -2.74, 1.18], [10.11, 3.8, 1.44], 48,
         'solid', hideCar=True, openGates=['north-vehicle-gate'])
    view('car_porch', 'Inside the Warm Limestone car porch', [11.9, 1.36, 1.56], [7.46, 1.82, -0.68], 58,
         'solid', hideCar=True)
    view('verandah', 'Colonnaded Raj Niwas verandah', [11.22, 4.36, 1.55], [10.38, 8.26, 1.29], 66)
    view('lotus_inlay', 'Raj Niwas lotus marble inlay', [10.32, 6.72, 1.53], [10.38, 5.23, 0.08], 62, hideCar=True)

    # 3. GROUND FLOOR — 100% EXACT TIRUMALA 12 LIVING, DRAWING, DINING, KITCHEN, HOME ICU & MASTER SUITE
    view('home_icu', 'Boutique Home ICU suite (225 sq ft)', [5.85, 7.56, 1.48], [7.90, 4.45, 1.10], 64)
    view('icu_to_living', 'Home ICU to living hall (sliders open)', [6.52, 4.57, 1.52], [7.68, 9.91, 1.24], 66,
         openSliders=['icu_west_slider', 'icu_north_slider'])
    view('living_hall', 'Drawing & living hall (T12 dual sofa & TV wall)', [9.74, 11.52, 1.56], [5.18, 10.97, 1.12], 64)
    view('dining_atrium', 'Double-height dining court & botanical triptych', [2.39, 8.48, 1.54], [4.10, 6.03, 1.39], 68)
    view('kitchen', 'Sage & cream modular kitchen & island', [3.414, 8.08, 1.53], [3.59, 1.98, 1.14], 61)
    view('master_bedroom', 'Reclaimed 17 ft wide Ground Master Suite', pt(15.2, 29.5, 1.52), pt(5.8, 36.2, 1.06), 66)
    view('ground_master_bath', 'Enlarged 71.5 sq ft Ground Master Spa Bath', pt(2.6, 28.6, 1.48), pt(3.2, 22.0, 1.08), 72)
    view('gold_stairs', 'Jaisalmer gold staircase', [0.56, 5.40, 1.95], [0.52, 7.84, 1.23], 72, 'solid')

    # 4. FIRST & SECOND FLOORS (REDESIGNED FIRST FLOOR SUITES + COASTAL F2 PAVILION!)
    view('atrium_gallery', 'First floor family hall & atrium', pt(17.5, 18.5, H + 1.55), pt(26.0, 28.5, H - 0.55), 68, floor=1)
    view('east_bridge', 'East sky-gallery overlooking dining', pt(31.2, 25.0, H + 1.55), pt(21.5, 28.5, H - 0.75), 66, floor=1)
    view('master_suite', 'Grand 299 sq ft North Master Suite', pt(18.8, 10.2, H + 1.54), pt(9.2, 6.2, H + 1.05), 68, floor=1)
    view('master_spa_bath', 'Enlarged 103.5 sq ft Master Spa Bath', pt(7.8, 20.0, H + 1.48), pt(3.8, 16.8, H + 0.98), 74, floor=1)
    view('guest_suite', 'Pure-Rect Cupboard-Free SW Guest Suite (187 sq ft)', pt(3.2, 30.4, H + 1.54), pt(14.2, 35.0, H + 0.96), 68, floor=1)
    view('guest_bath', 'Tucked Private SW Guest En-Suite Bath (47.5 sq ft)', pt(6.3, 27.8, H + 1.48), pt(4.1, 24.4, H + 1.04), 70, floor=1)
    view('study_lounge', 'Expanded SE Zen Meditation Sanctuary (199.5 sq ft)', pt(41.8, 22.8, H + 1.48), pt(35.8, 35.2, H + 0.96), 68, floor=1)
    view('upper_verandah', 'Open botanical terrace & 2-chair lounge', pt(25.2, 4.4, H + 1.55), pt(43.2, 13.4, H + 1.12), 66, floor=1)
    view('f2_upper_hall_portal', 'Second floor upper hall & open portal', pt(16.0, 31.2, 2 * H + 1.56), pt(15.8, 10.5, 2 * H + 1.28), 66, floor=2)
    view('f2_coastal_lounge', 'Coastal family lounge & pergola slider', pt(23.5, 21.2, 2 * H + 1.56), pt(12.2, 11.5, 2 * H + 1.42), 68, floor=2)
    view('office_tv_hall', 'Executive computer studio & 65" TV', pt(19.5, 16.2, 2 * H + 1.56), pt(34.5, 16.6, 2 * H + 1.18), 66, floor=2)
    view('rooftop_terrace', 'West shaded coastal pergola terrace', pt(5.5, 32.0, 2 * H + 1.56), pt(8.0, 13.5, 2 * H + 1.32), 64, floor=2)
    view('f2_east_terrace', 'East rooftop terrace & 112.5 sf sunroof', pt(40.2, 25.5, 2 * H + 1.56), pt(26.5, 34.5, 2 * H + 1.35), 66, floor=2)

    # 5. DOLLHOUSE FLOOR PLANS
    for fl_idx, key, label in ((0, 'ground', 'Ground floor plan'), (1, 'first', 'First floor plan'), (2, 'second', 'Second floor plan')):
        z = fl_idx * H
        view(key, label, [14.8, 7.62, 19.2 + z], [6.1, 7.62, 0.45 + z], 38, 'dollhouse', fl_idx)

    scene['walk'] = {
        'arrival': {'position': pt(44.5, 4.0, -0.22), 'yaw_deg': 270},
        'eye_height': 1.63,
        'floors': [
            {'floor': 0, 'position': pt(19.5, 15.0, 0.0), 'yaw_deg': 180},
            {'floor': 1, 'position': pt(18.0, 21.5, H), 'yaw_deg': 0},
            {'floor': 2, 'position': pt(16.0, 29.0, 2 * H), 'yaw_deg': 0},
        ],
    }


def make_villa_tirumala_scene(building: dict, report: dict, base_scene_builder) -> dict:
    """Assemble Villa Tirumala: 100% Tirumala 12 Ground Floor + 100% Villa Aurelia First & Second Floors."""
    scene = base_scene_builder(building, report)
    H = float(scene['floor_height'])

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

    register_villa_tirumala_materials(scene)

    # Keep ONLY Floor 1 & 2 base nodes + Villa Tirumala's Ground Floor base ceiling slabs/trays
    # (cut cleanly around our 9'x9' F1 atrium void); all other Ground Floor geometry will be grafted
    # 100% verbatim from Tirumala 12!
    strip_roles = {
        'furniture', 'rug', 'decor', 'detail', 'fixture', 'curtain', 'lamp',
        'canopy', 'carport', 'pipe', 'step', 'site', 'gate', 'plinth',
        'parapet', 'coping', 'railing', 'band', 'fascia', 'roof-edge',
        'post', 'shade', 'pergola', 'soffit', 'door-portal', 'ceiling-feature',
        'landscape', 'plant-proxy', 'screen', 'fin', 'accent', 'massing',
    }
    upper_outdoor_owners = {'u_large_terrace', 's_open_terrace', 's_sunset_balcony'}
    scene['nodes'][:] = [
        n for n in scene['nodes']
        if (
            _is_vt_base_f0_ceiling(n)
            or _is_vt_sw_base_node(n)
            or (
                n.get('floor', 0) > 0
                and not (
                    n.get('role') in strip_roles
                    or (n.get('owner') in upper_outdoor_owners and n.get('role') in ('floor', 'finish', 'threshold'))
                    or n.get('owner') in ('u_open_to_below', 's_raised_rooflight', 'sf_hall_portal')
                    or (n.get('role') == 'door' and n.get('owner') == n.get('id') and min(n['scale'][:2]) <= 0.025 and n['scale'][2] >= 0.5)
                )
            )
        )
    ]
    scene['lights'] = [l for l in scene.get('lights', []) if l['position'][2] >= H - 0.05]
    scene['furniture'] = []
    scene['editables'] = []
    scene['vegetation'] = []
    scene['gate_model'] = []
    scene['colliders'] = [
        c for c in scene.get('colliders', [])
        if (
            (c.get('floor', 0) > 0 and c.get('role') not in ('furniture', 'site', 'gate', 'step'))
            or (c.get('floor', 0) == 0 and (str(c.get('owner', '')).startswith('vt-sw-wall-') or c.get('owner') in ('master_bath_door', 'master_bedroom_door')))
        )
    ]

    for n in scene['nodes']:
        if n.get('role') in ('wall', 'parapet'):
            n['material'] = 't12-whitewash'
        elif n.get('role') == 'ceiling':
            n['material'] = 't12-coping'
        elif n.get('role') == 'floor' and n.get('owner') in ('master_bath', 'u_en_suite', 'u_guest_bath'):
            n['material'] = 't11-floor-bath-stone'

    # 1. Build Villa Aurelia First & Second Floors + Villa Tirumala's Upgraded Ground SW Master Wing
    k_ext = SceneKit(random.Random(2301))
    upgrade_villa_tirumala_windows(k_ext, scene, building, H)
    build_terraces_parapets_and_all_sides_facade(k_ext, building, H)
    scene['assets'].update(k_ext.assets)
    for table in ('nodes', 'lights', 'furniture', 'colliders', 'editables', 'vegetation'):
        scene.setdefault(table, []).extend(getattr(k_ext, table))

    k_int = SceneKit(random.Random(2302))
    build_tirumala_stair(k_int, H)
    build_double_height_atrium_and_skylight(k_int, H)
    shared_assets = build_upper_shared_assets(k_int, scene)
    furnish_ground_master_wing(k_int, H, shared_assets)
    furnish_first_floor(k_int, building, H, shared_assets)
    furnish_second_floor(k_int, scene, building, H, shared_assets)
    scene['assets'].update(k_int.assets)
    for table in ('nodes', 'lights', 'furniture', 'colliders', 'editables', 'vegetation'):
        scene.setdefault(table, []).extend(getattr(k_int, table))

    # Deduplicate upper node IDs before upper finish registration
    seen_upper: set[str] = set()
    for i, n in enumerate(scene['nodes']):
        nid = n.get('id') or f'vt-up-{i}'
        if nid in seen_upper:
            suffix = 1
            while f'{nid}-{suffix}' in seen_upper:
                suffix += 1
            nid = f'{nid}-{suffix}'
        n['id'] = nid
        seen_upper.add(nid)

    upper_finish_options = apply_villa_tirumala_upper_finishes(scene, H)

    # 2. Graft 100% Authentic Tirumala 12 Ground Floor (floor <= 0)
    t12 = copy.deepcopy(_build_tirumala_12_scene())

    # Merge materials: preserve all Tirumala 12 ground materials AND all Villa Aurelia `va-*` upper materials
    va_mats = {k: v for k, v in scene['materials'].items() if k.startswith('va-')}
    scene['materials'].update(t12['materials'])
    scene['materials'].update(va_mats)

    # Remap all Tirumala 12 assets under `t12g_` prefix to guarantee zero geometry asset collision
    asset_remap: dict[str, str] = {}
    for akey, aval in t12['assets'].items():
        new_key = f't12g_{akey}'
        scene['assets'][new_key] = aval
        asset_remap[akey] = new_key

    def remap_node(node: dict) -> dict:
        out = dict(node)
        if out.get('asset') in asset_remap:
            out['asset'] = asset_remap[out['asset']]
        return out

    t12_f0_nodes = [
        remap_node(n) for n in t12['nodes']
        if n.get('floor', 0) <= 0
        and not _is_vt_base_f0_ceiling(n)
        and not _is_t12_sw_owner(str(n.get('owner') or ''))
        and not _is_t12_sw_orphan(n)
        and not is_t12_replaced_heritage_node(n)
    ]
    t12_ids = {n['id'] for n in t12_f0_nodes}

    # Disambiguate ONLY colliding upper-floor VT node IDs so every T12 Ground Floor node keeps its exact T12 ID!
    upper_id_remap: dict[str, str] = {}
    all_used_ids = set(t12_ids)
    for n in scene['nodes']:
        old_id = n['id']
        if old_id in all_used_ids:
            new_id = f'vt-u-{old_id}'
            k_i = 1
            while new_id in all_used_ids:
                new_id = f'vt-u-{old_id}-{k_i}'
                k_i += 1
            n['id'] = new_id
            upper_id_remap[old_id] = new_id
        all_used_ids.add(n['id'])

    # Update any upper-floor door_motion or upper finishOptions references if their node ID was remapped
    if upper_id_remap:
        for dm_key, dm_val in list(scene.get('door_motion', {}).items()):
            for part in dm_val.get('parts', []) + dm_val.get('layers', []):
                if 'ids' in part:
                    part['ids'] = [upper_id_remap.get(x, x) for x in part['ids']]
        for grp in upper_finish_options:
            for opt in grp.get('options', []):
                for onode in opt.get('nodes', []):
                    if onode.get('id') in upper_id_remap:
                        onode['id'] = upper_id_remap[onode['id']]

    # Assemble final node list (T12 Ground Floor first + VT F0-ceiling + VT First & Second Floors!)
    scene['nodes'] = t12_f0_nodes + scene['nodes']

    # Splice Ground Floor lights, furniture, colliders, editables, vegetation, lawns, gate_model & context
    t12_f0_lights = [
        l for l in t12.get('lights', [])
        if l['position'][2] < H - 0.05
        and not _is_t12_sw_light(l)
        and not is_t12_replaced_heritage_light(l)
    ]
    scene['lights'] = t12_f0_lights + scene['lights']

    for table in ('furniture', 'colliders', 'editables', 'vegetation'):
        t12_items = [
            item for item in t12.get(table, [])
            if item.get('floor', 0) <= 0
            and not _is_t12_sw_owner(str(item.get('owner') or ''))
            and item.get('room_id') not in ('master_bedroom', 'master_bath', 'west_gully')
            and (table != 'vegetation' or not is_t12_replaced_heritage_veg(item))
        ]
        vt_items = list(scene.get(table, []))
        scene[table] = t12_items + vt_items

    scene['lawns'] = t12.get('lawns', [])
    scene['gate_model'] = t12.get('gate_model', [])
    scene['context'] = {
        **t12.get('context', {}),
        'project_id': 'villa-tirumala',
    }

    # 2b. Build Villa Tirumala's Subtle Heritage-Modern North & East Outer Walls, Gates, Steps & Car-Porch Craft
    k_her = SceneKit(random.Random(2399))
    build_vt_heritage_ground_exterior(k_her, scene, H)
    scene['assets'].update(k_her.assets)
    for table in ('nodes', 'lights', 'furniture', 'colliders', 'editables', 'vegetation'):
        scene.setdefault(table, []).extend(getattr(k_her, table))

    # Splice door_motion: exact T12 Ground Floor sliders & double door + VT First & Second Floor sliders
    upper_dm = {k: v for k, v in scene.get('door_motion', {}).items() if k not in _T12_F0_DOOR_MOTION_KEYS}
    ground_dm = {k: v for k, v in t12.get('door_motion', {}).items() if k in _T12_F0_DOOR_MOTION_KEYS}
    scene['door_motion'] = {**ground_dm, **upper_dm}

    scene['sliderControls'] = [
        {'id': 'icu_west_slider', 'label': 'ICU–Living slider', 'targets': ['icu_west_slider']},
        {'id': 'icu_north_slider', 'label': 'Verandah slider', 'targets': ['icu_north_slider']},
        {'id': 'f2_terrace_sliders', 'label': 'F2 Terrace sliders', 'targets': ['sf_hall_west_slider', 'sf_lobby_west_slider', 'sf_hall_north_slider']},
        {'id': 'all_sliders', 'label': 'All sliders', 'targets': ['icu_west_slider', 'icu_north_slider', 'sf_hall_west_slider', 'sf_lobby_west_slider', 'sf_hall_north_slider']},
    ]

    # Merge Finishes menu cleanly: T12 Ground Floor finishes + VT Upper Floor finishes (lounge, floors, wardrobes, steps)
    upper_fin_by_id = {g['id']: g for g in upper_finish_options}
    merged_finishes: list[dict] = []
    for t12_grp in t12.get('finishOptions', []):
        gid = t12_grp['id']
        up_grp = upper_fin_by_id.get(gid)
        up_opts_by_id = {o['id']: o for o in (up_grp.get('options', []) if up_grp else [])}
        new_opts = []
        for opt in t12_grp.get('options', []):
            oid = opt['id']
            new_opt = {k: v for k, v in opt.items() if k != 'nodes'}
            f0_nodes = [
                remap_node(n) for n in opt.get('nodes', [])
                if n.get('floor', 0) <= 0
                and not _is_vt_base_f0_ceiling(n)
                and not _is_t12_sw_owner(str(n.get('owner') or ''))
                and not _is_t12_sw_orphan(n)
            ]
            up_nodes = [
                dict(n) for n in up_opts_by_id.get(oid, {}).get('nodes', [])
                if n.get('floor', 0) > 0 or str(n.get('owner') or '') in ('master_bedroom', 'master_bedroom/doors')
            ]
            combined = f0_nodes + up_nodes
            if combined or 'nodes' in opt or oid in up_opts_by_id and 'nodes' in up_opts_by_id[oid]:
                new_opt['nodes'] = combined
            new_opts.append(new_opt)
        merged_finishes.append({**t12_grp, 'options': new_opts})
    scene['finishOptions'] = merged_finishes
    _clean_vt_stairs(scene, H)
    _apply_home_icu_bed_centering(
        scene['nodes'], scene['lights'], scene['furniture'], scene['colliders'], scene['finishOptions'],
    )

    # Prune any unused assets to keep scene.json & preview.html lean
    used_assets = {n['asset'] for n in scene['nodes'] if 'asset' in n}
    for grp in scene['finishOptions']:
        for opt in grp.get('options', []):
            for n in opt.get('nodes', []):
                if 'asset' in n:
                    used_assets.add(n['asset'])
    scene['assets'] = {k: v for k, v in scene['assets'].items() if k in used_assets}

    # Final unique node ID guarantee
    seen_final: set[str] = set()
    for i, n in enumerate(scene['nodes']):
        nid = n.get('id') or f'vt-node-{i}'
        if nid in seen_final:
            suffix = 1
            while f'{nid}-{suffix}' in seen_final:
                suffix += 1
            nid = f'{nid}-{suffix}'
        n['id'] = nid
        seen_final.add(nid)

    # 3. Cameras, Walk-in Spawn & Metrics
    _configure_cameras_and_walk(scene, H)
    scene['villaTirumalaMetrics'] = {
        'based_on': 'tirumala-12',
        'upper_floors_based_on': 'villa-aurelia',
        'edition': EDITION,
        'finishes': copy.deepcopy(FINISHES),
        'home_icu_sqft': 225.0,
        'double_height_atrium_sqft': 81.0,
        'skylight_sqft': 112.5,
        'vegetation_count': len(scene.get('vegetation', [])),
        'lawn_courts': len(scene.get('lawns', [])),
    }
    return scene
