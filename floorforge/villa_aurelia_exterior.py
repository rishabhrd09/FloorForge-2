"""Villa Aurelia: All-Four-Sides Exterior Architecture, Verandah, Warm Limestone Porch & 360-Degree Gullies.

Evolves Tirumala 12's Lake City whitewashed modern-traditional villa language across
all four elevations (North, East, South, and West):
  - Lake City whitewash (#f7f5f0), bright coping (#fbfaf7), honed limestone trim (#e8dfce),
    continuous 600 mm stone plinth, horizontal string courses with matte-charcoal shadow drips,
    and fluted-teak architectural louver fins on the West and South elevations.
  - Upgraded French-casement windows with limestone architraves, corbeled sills, bronze mullions,
    brushed-brass diamond transoms, and warm-teak cornice hoods on ALL four sides, plus a
    3-storey vertical South staircase feature window spine and brass-jali NE Pooja windows.
  - Widened 17'6" x 9'0" colonnaded Raj Niwas Verandah with Makrana marble, 16 lotus pietra-dura
    inlay tiles, twin velvet lawns, golden rounded entry steps, brass crook lanterns, rolled
    chik blinds, hanging cushioned jhoola, and minimal teak lounge chairs.
  - Stepped-down NE Car Porch & both outside vehicle slopes paved in Villa Azure Coastal Warm
    Limestone (flagstone 4x4 paver shader) with #d7c9b4 bedded stone ramp cheeks, plus North &
    East slatted teak vehicle gates and NE pedestrian gate.
  - 360-degree walkable perimeter gullies (North 4', West 2.5', South 2.5', East 3') paved in
    terracotta red-hex with honed limestone stepping stones, modern whitewashed slatted compound
    walls, wall sconces on all four sides, cascading bougainvillea flower boxes, and Tirumala
    Colony garden frontage.
"""
from __future__ import annotations

import json
import math
import random

import numpy as np
import trimesh
from shapely.affinity import scale as shp_scale
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

from .bp2_verandah_style import (
    _beam_owned,
    _lathe,
    add_bp2_main_double_door,
    add_coffee_table,
    add_jhoola,
    add_lounge_chair,
    add_recessed_downlights,
    add_slatted_soffit,
    add_veranda_bench,
    add_wall_sconce,
    register_bp2_verandah_materials,
)
from .custom_plan import geometry
from .scene_kit import Kit as SceneKit, extrude
from .spaces import NON_WALKABLE, OUTDOOR
from .tirumala_7 import (
    PLINTH_M,
    PORCH_Z,
    _build_honda_city_sedan,
    _build_sloped_ramp_mesh,
    _register_video_materials,
    box_m,
    box_mm,
    local_m,
    local_mm,
)
from .tirumala_9 import (
    T9_MATERIALS,
    WET_ROOMS,
    _add_bp2_column,
    _add_bp2_louvered_pergola,
    _add_elevated_jhoola,
    _build_bypass_4panel_glass_slider,
)
from .porch_frontage_craft import (
    add_vertical_teak_louver_panel,
    build_crafted_gallery_window,
)
from .tirumala_11 import T11_MATERIALS
from .tirumala_12 import COPING, WHITEWASH
from .tirumala_12_garden import _COLOURS as GARDEN_COLOURS, _FLOWERS as GARDEN_FLOWERS, _cascade
from .tirumala_12_paving import (
    FLAGSTONE,
    FLAGSTONE_ALT,
    FLAGSTONE_COLOR,
    FLAGSTONE_PLINTH,
    _lotus_tile,
    finish_paving,
)
from .tirumala_12_shared import (
    BRASS,
    CANE,
    CHALK,
    CREAM,
    JADE,
    MATERIALS as T12_SHARED_MATERIALS,
    PEACOCK,
    ROSE,
    RUG,
    SAGE,
    TEAK,
)
from .tirumala_12_verandah import BLUE, DARK, IRON, OPAL, _lantern
from .villa_aurelia_plan import (
    CAR_CENTER_FT,
    EAST_GULLY_STEP_NOTCH_FT,
    PORCH_CUT_FT,
    _porch_recess_mm,
)

FT_M = 0.3048


def register_villa_aurelia_materials(scene: dict) -> None:
    """Register unified Lake City Whitewash + Warm Limestone + Tirumala 12 PBR material library."""
    mats = scene['materials']
    _register_video_materials(scene)
    register_bp2_verandah_materials(mats)
    mats.update(T9_MATERIALS)
    mats.update(T11_MATERIALS)
    mats.update(T12_SHARED_MATERIALS)

    plaster = dict(color=WHITEWASH, alt='#f2f0eb', texture='plaster', kind='render', roughness=0.88, normal=0.055, seed=12)
    for name in ('wall', 'bp2-wall-ivory', 't11-stucco-white', 't12-whitewash'):
        mats[name] = plaster.copy()
    mats['t12-coping'] = {**plaster, 'color': COPING, 'alt': WHITEWASH}
    mats['ceiling'] = dict(mats['t12-coping'])
    mats['t12-limestone'] = dict(color='#e8dfce', alt='#d5c8b4', kind='stone', texture='stone', seed=132, roughness=0.52, normal=0.17)
    mats['bp2-window-stone'] = dict(mats['t12-limestone'])
    mats['bp2-jodhpur-trim'] = dict(color='#e4dac8', alt='#d2c4ad', kind='stone', texture='stone', seed=134, roughness=0.50, normal=0.16)
    mats['bp2-plinth-stone'] = dict(color='#cab89b', alt='#b5a182', kind='stoneclad', texture='stone', tile_m=[1.4, 1.4], params=[6.0], roughness=0.66, seed=119)
    mats['bp2-veranda-stone'] = dict(color='#e7dfd1', alt='#d9cfbe', kind='tile', tile_m=[1.2, 1.2], params=[2.0, 0.005, 0.16, 0.44], roughness=0.46, seed=142)
    mats[OPAL] = dict(color='#ffdf9e', roughness=0.28, emission=1.4, lumen_scale=6)
    mats[BLUE] = dict(color='#285880', roughness=0.44, clearcoat=0.18)
    mats[FLAGSTONE] = dict(kind='paver', texture='paver', color=FLAGSTONE_COLOR, alt=FLAGSTONE_ALT, roughness=0.68, tile_m=[1.4, 1.4], seed=57)
    mats[FLAGSTONE_PLINTH] = dict(kind='stone', texture='stone', color='#d7c9b4', alt='#bfb09a', roughness=0.76, seed=61)
    mats['va-jaali-brass'] = dict(color='#cca964', alt='#ae8a44', roughness=0.30, metallic=0.78, kind='brushed', params=[0.30], seed=211)
    mats['va-frosted-sanctuary'] = dict(color='#fff4dc', roughness=0.26, alpha=0.48, glassOpacity=0.42, emission=0.18)
    mats['glass_frosted'] = dict(color='#dde6e8', roughness=0.38, alpha=0.58, glassOpacity=0.54)
    mats['va-skylight-glass'] = dict(color='#d6e6ea', roughness=0.06, alpha=0.22, glassOpacity=0.18, glassReflectivity=0.52, glassEnv=1.35)
    mats['t12_garden_clay'] = dict(color='#bd6a4c', roughness=0.81, kind='render', seed=82)
    mats['t12_garden_celadon'] = dict(color='#42807a', roughness=0.26, clearcoat=0.40)
    mats['t12_garden_chalk'] = dict(color='#f9f7ef', roughness=0.56, kind='render', seed=13)
    for name, color in GARDEN_COLOURS.items():
        mats['t12_garden_' + name] = dict(color=color, roughness=0.76, double_sided=True)
    mats['va-lawn-soil'] = dict(color='#4b3b2b', roughness=0.95)
    mats['va-lawn-turf'] = dict(color='#4f7c3c', alt='#3d652e', roughness=0.88, kind='grass', seed=77)
    # Second-floor coastal pavilion & executive studio palette (inspired by Villa Azure Coastal screenshots)
    mats['va-coastal-slate'] = dict(color='#31617b', alt='#264e64', roughness=0.42, metallic=0.14)
    mats['va-coastal-ceiling'] = dict(color='#c6baa4', alt='#bab09a', texture='plaster', kind='render', roughness=0.88, normal=0.04, seed=41)
    mats['va-sheer-drape'] = dict(color='#f6f4ee', roughness=0.86, alpha=0.84, double_sided=True)
    mats['va-rug-border'] = dict(color='#7e9888', roughness=0.92)
    mats['va-aluminum'] = dict(color='#cfd5da', kind='brushed', params=[0.30], roughness=0.30, metallic=0.78)
    mats['va-desk-mat'] = dict(color='#2b3036', roughness=0.62)
    mats['va-monitor-screen'] = dict(color='#263a4f', roughness=0.18, emission=0.42)
    mats['va-monitor-accent'] = dict(color='#395d75', roughness=0.16, emission=0.52)
    mats['va-mirror'] = dict(color='#e4e7e8', roughness=0.26, metallic=0.35)


def _add_honda_city_facing_north(k: SceneKit, materials: dict, cx: float, cy: float, z_porch: float) -> None:
    """Place the detailed sedan in the NE car porch facing North (+X), using owner='parked-car'
    so FloorForge's native Hide car button & hideCar camera views toggle it cleanly."""
    before = len(k.nodes)
    _build_honda_city_sedan(k, materials, 0.0, 0.0, z_porch)
    for node in k.nodes[before:]:
        node['position'] = [round(node['position'][0] + cx, 4), round(node['position'][1] + cy, 4), node['position'][2]]
        node['owner'] = 'parked-car'
    k.obstacle(box(cx - 2.28, cy - 0.94, cx + 2.28, cy + 0.94), 0, 'parked-car')


def upgrade_all_windows(k: SceneKit, scene: dict, building: dict, H: float) -> int:
    """Upgrade every window across Ground, First & Second Floors on ALL FOUR FACADES to
    modern-traditional French-casement craftsmanship, plus 3-storey South staircase feature
    glazing, sacred NE Pooja brass-jali windows, and Drawing Room panoramic east glazing."""
    hosts = {w['id']: w for w in building['walls']}
    space_poly = {s['id']: Polygon(np.array(s['clear'], dtype=float) / 1000.0) for s in building['spaces']}
    space_kind = {s['id']: s['kind'] for s in building['spaces']}

    window_ids = {o['id'] for o in building['openings'] if o['kind'] == 'window'}
    scene['nodes'][:] = [
        n for n in scene['nodes']
        if not (
            (n.get('owner') in window_ids and n.get('role') in ('window', 'glazing', 'joinery', 'glass', 'sill', 'window-hood', 'window-surround', 'blind'))
            or n.get('role') == 'window-surround'
        )
    ]

    upgraded = 0
    for o in building['openings']:
        if o['kind'] != 'window':
            continue
        oid = o['id']
        w = hosts[o['wall_id']]
        a = np.array(w['a'], dtype=float) / 1000.0
        b_pt = np.array(w['b'], dtype=float) / 1000.0
        uv = (b_pt - a) / float(np.linalg.norm(b_pt - a))
        nv = np.array([-uv[1], uv[0]])
        p = a + uv * (o['offset'] / 1000.0)
        ow = o['width'] / 1000.0
        zh = o['height'] / 1000.0
        f = o['floor']
        z0 = f * H + o['sill'] / 1000.0
        t_half = w['thickness'] / 2000.0
        ang = math.atan2(uv[1], uv[0])

        indoor = next(
            (space_poly[r] for r in list(o.get('connects', [])) + list(w['rooms'])
             if r in space_poly and space_kind.get(r) not in OUTDOOR and space_kind.get(r) not in NON_WALKABLE),
            None,
        )
        mid_pt = p + uv * (ow / 2.0)
        if indoor is not None and not indoor.covers(Point(*(mid_pt + nv * 0.25))):
            nv = -nv

        connects = set(o.get('connects', []))
        room_kinds = [space_kind.get(r, 'secondary') for r in connects if r in space_kind]
        wet = bool(set(room_kinds) & WET_ROOMS) or any(t in oid for t in ('bath', 'ensuite', 'powder', 'store_south'))
        is_pooja = 'pooja' in oid
        is_stair_bay = 'stair_south' in oid
        is_stair_east = o.get('style') == 'stair-east-luxury' or oid in ('ff_stair_east_window', 'sf_stair_east_window')
        is_interior_win = is_stair_east and not bool(connects & (OUTDOOR | {'outside'}))
        modern_panoramic = oid == 'drawing_east_window'
        is_coastal_pic = o.get('style') == 'coastal-picture-window'
        is_atrium_win = oid in ('sf_hall_atrium_window', 'sf_lobby_atrium_window')
        is_covered = bool(connects & {'verandah', 'covered_entry', 'car_porch'})
        headroom_above = (f * H + (H - 0.20)) - (z0 + zh)
        open_air_hood = (not is_covered) and (not is_atrium_win) and (not is_stair_bay) and (not is_coastal_pic) and (not is_interior_win) and (headroom_above >= 0.22)
        grand = (not wet) and (not is_atrium_win) and (not is_pooja) and (not is_coastal_pic) and zh >= 1.50

        is_kitchen_feature = oid in ('kitchen_porch_window', 'kitchen_east_window_1', 'kitchen_east_window_2')
        if is_kitchen_feature:
            is_porch_end = oid == 'kitchen_porch_window'
            build_crafted_gallery_window(
                k, scene, building, o, H,
                include_hood=True,
                shaded_cove=is_porch_end,
                include_planter=False,
                add_sconces=is_porch_end,
                sconce_power=9.5,
            )
            upgraded += 1
            continue

        def part(x: float, depth: float, z: float, sx: float, sy: float, sz: float,
                 mat: str, role: str = 'joinery', name: str | None = None):
            q = p + uv * x + nv * depth
            return k.node(k.cube, mat, (q[0], q[1], z), (sx, sy, sz), (0.0, 0.0, ang),
                          f, role, name=name, owner=oid)

        if modern_panoramic:
            # Tall 2,550 mm floor-to-lintel 3-panel bronze-and-brass architectural glass doors
            # elevated with stepped honed-limestone portal pilasters, teak-soffit brow hood with
            # warm hidden cove LED, and brushed-brass diamond-lattice upper transom across all 3 bays!
            jamb_w = 0.030
            frame_d = 2.0 * t_half + 0.032
            part(jamb_w / 2.0, 0.0, z0 + zh / 2.0, jamb_w, frame_d, zh, 'bp2-window-bronze')
            part(ow - jamb_w / 2.0, 0.0, z0 + zh / 2.0, jamb_w, frame_d, zh, 'bp2-window-bronze')
            part(ow / 2.0, 0.0, z0 + zh - 0.005, ow + 0.024, frame_d, 0.062, 'bp2-window-bronze', 'door-portal')
            part(ow / 2.0, 0.0, z0 + zh - 0.034, ow - 2.0 * jamb_w, frame_d + 0.004, 0.008, 'bp2-brass', 'door-portal')
            part(ow / 2.0, 0.0, z0 + 0.012, ow, frame_d + 0.012, 0.024, 'bp2-window-bronze', 'sill')
            # Stepped honed limestone outer portal pilasters, keystone lintel & teak-soffit valance hood (outward = -nv)
            part(-0.044, -t_half - 0.024, z0 + zh / 2.0, 0.092, 0.052, zh + 0.04, 't12-limestone', 'door-portal')
            part(ow + 0.044, -t_half - 0.024, z0 + zh / 2.0, 0.092, 0.052, zh + 0.04, 't12-limestone', 'door-portal')
            part(ow / 2.0, -t_half - 0.032, z0 + zh + 0.052, ow + 0.24, 0.068, 0.088, 't12-limestone', 'door-portal')
            part(ow / 2.0, -t_half - 0.044, z0 + zh + 0.052, 0.145, 0.088, 0.115, 't12-coping', 'door-portal')
            part(ow / 2.0, -t_half - 0.085, z0 + zh + 0.122, ow + 0.30, 0.175, 0.050, 't12-coping', 'window-hood')
            part(ow / 2.0, -t_half - 0.080, z0 + zh + 0.092, ow + 0.24, 0.155, 0.018, TEAK, 'window-hood')
            part(ow / 2.0, -t_half - 0.168, z0 + zh + 0.150, ow + 0.32, 0.022, 0.016, IRON, 'window-hood')
            part(ow / 2.0, -t_half - 0.086, z0 + zh + 0.081, ow * 0.88, 0.016, 0.010, 'cove_led_warm', 'cove')
            n_pan = 3
            bay_w = ow - 2.0 * jamb_w
            pw = bay_w / n_pan
            stile_w = 0.032
            rail_h = 0.042
            z_p0 = z0 + 0.020
            z_p1 = z0 + zh - 0.038
            ph = z_p1 - z_p0
            tr_z = z_p1 - 0.36
            for pi_g in range(n_pan):
                px0 = jamb_w + pi_g * pw
                pxc = px0 + pw / 2.0
                part(pxc, 0.0, z_p0 + rail_h / 2.0, pw, 0.036, rail_h, 'bp2-window-bronze')
                part(pxc, 0.0, z_p1 - rail_h / 2.0, pw, 0.036, rail_h, 'bp2-window-bronze')
                part(pxc, 0.0, tr_z, pw - stile_w, 0.034, 0.028, 'bp2-window-bronze')
                part(pxc, -0.020, tr_z, pw - 2.0 * stile_w, 0.008, 0.008, 'bp2-brass', 'detail')
                part(px0 + stile_w / 2.0, 0.0, z_p0 + ph / 2.0, stile_w, 0.036, ph, 'bp2-window-bronze')
                part(px0 + pw - stile_w / 2.0, 0.0, z_p0 + ph / 2.0, stile_w, 0.036, ph, 'bp2-window-bronze')
                part(pxc, 0.0, z_p0 + ph / 2.0, pw - 2.0 * stile_w, 0.012, ph - 2.0 * rail_h, 't9-clear-glass', 'glass')
                part(px0 + stile_w + 0.008, 0.0, z_p0 + ph / 2.0, 0.008, 0.042, ph - 2.0 * rail_h, 'bp2-brass', 'detail')
                zm = 0.5 * (tr_z + z_p1 - rail_h)
                hw = max(0.055, 0.43 * (pw - 2.0 * stile_w))
                hh = max(0.055, 0.40 * (z_p1 - rail_h - tr_z))
                for pa_d, pb_d in (
                    ((pxc, zm + hh), (pxc + hw, zm)),
                    ((pxc + hw, zm), (pxc, zm - hh)),
                    ((pxc, zm - hh), (pxc - hw, zm)),
                    ((pxc - hw, zm), (pxc, zm + hh)),
                ):
                    q0 = p + uv * pa_d[0]
                    q1 = p + uv * pb_d[0]
                    _beam_owned(k, (q0[0], q0[1], pa_d[1]), (q1[0], q1[1], pb_d[1]), 0.008, BRASS, f, 'joinery', oid)
            upgraded += 1
            continue

        if is_coastal_pic:
            # Crisp 3x2 Coastal Steel-Blue/Slate Picture Window (exact Villa Azure Coastal F2 aesthetic!)
            fw = 0.052
            fd = 0.145
            frame_mat = 'va-coastal-slate'
            part(ow / 2.0, 0.0, z0 + fw / 2.0, ow, fd, fw, frame_mat)
            part(ow / 2.0, 0.0, z0 + zh - fw / 2.0, ow, fd, fw, frame_mat)
            part(fw / 2.0, 0.0, z0 + zh / 2.0, fw, fd, zh, frame_mat)
            part(ow - fw / 2.0, 0.0, z0 + zh / 2.0, fw, fd, zh, frame_mat)
            # 3 vertical bays x 2 horizontal rows (exact clean 3x2 grid!)
            for bi in (1, 2):
                part(ow * bi / 3.0, 0.0, z0 + zh / 2.0, 0.032, fd * 0.72, zh - fw, frame_mat)
            part(ow / 2.0, 0.0, z0 + zh * 0.50, ow - fw, fd * 0.68, 0.030, frame_mat)
            part(ow / 2.0, 0.0, z0 + zh / 2.0, ow - fw, 0.014, zh - fw, 'bp2-window-glass', 'glass')
            # Slim white stone exterior drip sill
            part(ow / 2.0, -t_half - 0.024, z0 - 0.018, ow + 0.08, 0.068, 0.036, 't12-coping', 'sill')
            upgraded += 1
            continue

        # A. Honed Limestone Architrave Surround (double-sided for interior luxury East stair window!)
        surr_w = 0.082 if grand else 0.066
        surr_d = 0.032 if is_interior_win else (0.044 if grand else 0.034)
        ext_d = -t_half - surr_d / 2.0 + 0.004
        top_surr_h = min(surr_w, max(0.045, headroom_above - 0.02))
        surround_faces = (-1, 1) if is_interior_win else (-1,)
        for f_sign in surround_faces:
            fd_pos = f_sign * (t_half + surr_d / 2.0 - 0.004)
            part(-surr_w / 2.0 + 0.008, fd_pos, z0 + zh / 2.0, surr_w, surr_d, zh + surr_w * 0.35, 't12-limestone')
            part(ow + surr_w / 2.0 - 0.008, fd_pos, z0 + zh / 2.0, surr_w, surr_d, zh + surr_w * 0.35, 't12-limestone')
            part(ow / 2.0, fd_pos, z0 + zh + top_surr_h / 2.0 - 0.006, ow + 2.0 * surr_w - 0.010, surr_d + 0.008, top_surr_h,
                 't12-limestone', name=f'va-win-{oid}-lintel' if f_sign < 0 else None)
            if grand and not modern_panoramic and not is_stair_bay and top_surr_h >= 0.065:
                part(ow / 2.0, fd_pos + f_sign * 0.008, z0 + zh + top_surr_h * 0.50, 0.125, surr_d + 0.014, top_surr_h + 0.024, 't12-coping')

        # B. Moulded Limestone Sill with Corbels + Interior Sill (clean symmetric ledge for interior stair window)
        narrow_gully = f == 0 and bool(connects & {'west_gully', 'south_gully'})
        if is_interior_win:
            part(ow / 2.0, 0.0, z0 - 0.022, ow + 0.14, 2.0 * t_half + 0.08, 0.044, 't12-limestone', 'sill')
        else:
            sill_proj = 0.036 if narrow_gully else (0.102 if grand else 0.078)
            sill_ext = 0.045 if narrow_gully else (0.095 if grand else 0.070)
            part(ow / 2.0, -t_half - sill_proj / 2.0 + 0.008, z0 - 0.028, ow + 2.0 * sill_ext, sill_proj + 0.016, 0.054, 't12-limestone', 'sill')
            part(ow / 2.0, -t_half - sill_proj * 0.34, z0 - 0.070, ow + 2.0 * (sill_ext - 0.028), sill_proj * 0.62, 0.034, 't12-coping', 'sill')
            if grand and not modern_panoramic and not is_stair_bay and not narrow_gully:
                for sx_c in (0.06, ow - 0.06):
                    part(sx_c, -t_half - 0.040, z0 - 0.116, 0.078, 0.072, 0.060, 't12-limestone', 'sill')
            part(ow / 2.0, t_half - 0.028, z0 - 0.015, ow + 0.04, 0.095, 0.030, 't12-limestone', 'sill')

        # C. Sculpted Cornice Hood (Chhajja) with Warm Teak Soffit on all 4 open-air elevations!
        if open_air_hood:
            hood_proj = 0.24 if grand else 0.18
            hood_z = z0 + zh + top_surr_h + 0.038
            part(ow / 2.0, -t_half - hood_proj / 2.0 + 0.01, hood_z, ow + 0.30, hood_proj + 0.02, 0.056, 't12-coping', 'window-hood')
            part(ow / 2.0, -t_half - hood_proj * 0.46, hood_z - 0.036, ow + 0.24, hood_proj * 0.88, 0.018, TEAK, 'window-hood')
            part(ow / 2.0, -t_half - hood_proj + 0.004, hood_z + 0.034, ow + 0.32, 0.022, 0.016, IRON, 'window-hood')
            for sx_c in (0.04, ow - 0.04):
                part(sx_c, -t_half - hood_proj * 0.36, hood_z - 0.092, 0.064, hood_proj * 0.66, 0.100, 't12-limestone', 'window-hood')

        # D. Matte-Bronze Perimeter Frame, Mullions, Diamond Brass Transom / Sanctuary Jaali & Glazing
        fw = 0.042
        fd = 0.068
        part(ow / 2.0, 0.0, z0 + fw / 2.0, ow, fd, fw, IRON)
        part(ow / 2.0, 0.0, z0 + zh - fw / 2.0, ow, fd, fw, IRON)
        part(fw / 2.0, 0.0, z0 + zh / 2.0, fw, fd, zh, IRON)
        part(ow - fw / 2.0, 0.0, z0 + zh / 2.0, fw, fd, zh, IRON)

        n_bays = 4 if (is_stair_bay or ow >= 2.20) else (3 if (modern_panoramic or ow >= 1.55) else (2 if ow >= 0.88 else 1))
        for bi in range(1, n_bays):
            bx = ow * bi / n_bays
            part(bx, 0.0, z0 + zh / 2.0, 0.032, fd * 0.88, zh - fw, IRON)

        if is_pooja:
            # Sacred NE Pooja brass diamond-filigree jaali over warm translucent sanctuary glass + teak-soffit brow hood
            part(ow / 2.0, 0.0, z0 + zh / 2.0, ow - fw, 0.016, zh - fw, 'va-frosted-sanctuary', 'glass')
            part(ow / 2.0, -t_half - 0.085, z0 + zh + top_surr_h + 0.032, ow + 0.24, 0.165, 0.048, 't12-coping', 'window-hood')
            part(ow / 2.0, -t_half - 0.080, z0 + zh + top_surr_h + 0.002, ow + 0.18, 0.145, 0.016, TEAK, 'window-hood')
            tr_z = z0 + zh - 0.30
            part(ow / 2.0, -0.018, tr_z, ow - fw, 0.016, 0.018, 'va-jaali-brass')
            for hi in (0.28, 0.56):
                part(ow / 2.0, -0.018, z0 + zh * hi, ow - fw, 0.014, 0.015, 'va-jaali-brass')
            for bi in range(1, 4):
                part(ow * bi / 4.0, -0.018, z0 + zh / 2.0, 0.014, 0.014, zh - fw, 'va-jaali-brass')
            for bi in range(2):
                xm = ow * (bi + 0.5) / 2.0
                zm = 0.5 * (tr_z + z0 + zh - fw)
                hw = max(0.05, 0.40 * (ow / 2.0 - 0.06))
                hh = max(0.05, 0.38 * (z0 + zh - fw - tr_z))
                for pa_d, pb_d in (
                    ((xm, zm + hh), (xm + hw, zm)),
                    ((xm + hw, zm), (xm, zm - hh)),
                    ((xm, zm - hh), (xm - hw, zm)),
                    ((xm - hw, zm), (xm, zm + hh)),
                ):
                    q0 = p + uv * pa_d[0]
                    q1 = p + uv * pb_d[0]
                    _beam_owned(k, (q0[0], q0[1], pa_d[1]), (q1[0], q1[1], pb_d[1]), 0.008, 'va-jaali-brass', f, 'joinery', oid)
        elif is_stair_bay:
            # Dramatic 3-storey vertical South staircase feature glazing with clean horizontal transoms
            part(ow / 2.0, 0.0, z0 + zh / 2.0, ow - fw, 0.016, zh - fw, 'bp2-window-glass', 'glass')
            for hi in (0.35, 0.72):
                part(ow / 2.0, 0.0, z0 + zh * hi, ow - fw, fd * 0.72, 0.028, IRON)
        else:
            gmat = 'glass_frosted' if wet else 'bp2-window-glass'
            part(ow / 2.0, 0.0, z0 + zh / 2.0, ow - fw, 0.014, zh - fw, gmat, 'glass')
            if grand and not modern_panoramic:
                # Modern-traditional upper transom bar + brushed-brass diamond lattice
                tr_z = z0 + zh - 0.36
                part(ow / 2.0, 0.0, tr_z, ow - fw, fd * 0.84, 0.034, IRON)
                part(ow / 2.0, 0.0, z0 + (tr_z - z0) * 0.50, ow - fw, 0.022, 0.018, IRON)
                for bi in range(n_bays):
                    x_a = ow * bi / n_bays + 0.04
                    x_b = ow * (bi + 1) / n_bays - 0.04
                    xm = 0.5 * (x_a + x_b)
                    zm = 0.5 * (tr_z + z0 + zh - fw)
                    half_w = max(0.06, 0.45 * (x_b - x_a))
                    half_h = max(0.06, 0.42 * (z0 + zh - fw - tr_z))
                    for pa_d, pb_d in (
                        ((xm, zm + half_h), (xm + half_w, zm)),
                        ((xm + half_w, zm), (xm, zm - half_h)),
                        ((xm, zm - half_h), (xm - half_w, zm)),
                        ((xm - half_w, zm), (xm, zm + half_h)),
                    ):
                        q0 = p + uv * pa_d[0]
                        q1 = p + uv * pb_d[0]
                        _beam_owned(k, (q0[0], q0[1], pa_d[1]), (q1[0], q1[1], pb_d[1]), 0.008, BRASS, f, 'joinery', oid)
            elif not wet and zh >= 1.15:
                part(ow / 2.0, 0.0, z0 + zh * 0.62, ow - fw, 0.022, 0.018, IRON)

        upgraded += 1
    return upgraded


def build_terraces_parapets_and_all_sides_facade(k: SceneKit, b: dict, H: float) -> None:
    """Build honed limestone terrace pavers, dwarf parapets with frameless glass & teak top rails,
    ALL-FOUR-SIDES architectural string courses/shadow drips, fluted-teak West & South accent fins,
    upper verandah colonnade + elevated jhoola, louvered teak pavilion pergolas, and facade sconces."""
    # 1. Terrace floor pavers (u_large_terrace, s_open_terrace, s_sunset_balcony)
    for sid, z_b, pname in (
        ('u_large_terrace', H, 'u-terrace-pavers'),
        ('s_open_terrace', 2 * H, 's-terrace-pavers'),
        ('s_sunset_balcony', 2 * H, 's-sunset-pavers'),
    ):
        sp = next(s for s in b['spaces'] if s['id'] == sid)
        poly = Polygon(np.array(sp['polygon']) / 1000.0)
        k.poly_mesh(poly, z_b + 0.010, z_b + 0.028, 'bp2-veranda-stone', sp['floor'], 'floor', pname, sid)

    # 2. Whitewashed dwarf parapets + frameless glass guards + warm teak handrails
    #    (plus clean solid whitewashed coastal parapet walls around F2's West Shaded Pergola Terrace!)
    for f_idx, z_b, edges_ft in (
        (1, H, [
            ((21.15, 0.0), (47.0, 0.0), 3),
            ((47.0, 0.0), (47.0, 37.5), 3),
            ((43.70, 37.5), (47.0, 37.5), 2),
        ]),
        (2, 2 * H, [
            ((2.5, 2.0), (44.0, 2.0), 3),
            ((44.0, 2.0), (44.0, 37.5), 3),
            ((29.70, 37.5), (44.0, 37.5), 2),
            ((2.5, 2.0), (2.5, 7.50), 2),
        ]),
    ):
        for ei, (pa, pb, cap) in enumerate(edges_ft):
            line = LineString([local_m(*pa), local_m(*pb)])
            k.poly_mesh(line.buffer(0.072, cap_style=cap, join_style=2), z_b, z_b + 0.42,
                        't12-whitewash', f_idx, 'parapet', f'va-parapet-f{f_idx}-{ei}', f'terrace-{f_idx}')
            k.poly_mesh(line.buffer(0.088, cap_style=cap, join_style=2), z_b + 0.42, z_b + 0.456,
                        't12-coping', f_idx, 'coping', f'va-coping-f{f_idx}-{ei}', f'terrace-{f_idx}')
            k.poly_mesh(line.buffer(0.010, cap_style=2, join_style=2), z_b + 0.456, z_b + 1.06,
                        't9-clear-glass', f_idx, 'railing', f'va-glass-f{f_idx}-{ei}', f'terrace-{f_idx}')
            k.poly_mesh(line.buffer(0.028, cap_style=2, join_style=2), z_b + 1.06, z_b + 1.105,
                        TEAK, f_idx, 'railing', f'va-rail-f{f_idx}-{ei}', f'terrace-{f_idx}')

    # F2 West Shaded Pergola Terrace solid whitewashed coastal parapet walls (matching reference screenshots!)
    for ei, (pa, pb, cap) in enumerate((
        ((2.5, 7.5), (2.5, 37.5), 3),
        ((2.5, 37.5), (18.30, 37.5), 2),
    )):
        line = LineString([local_m(*pa), local_m(*pb)])
        k.poly_mesh(line.buffer(0.076, cap_style=cap, join_style=2), 2 * H, 2 * H + 1.02,
                    't12-whitewash', 2, 'parapet', f'va-coastal-parapet-f2-{ei}', 's_sunset_balcony')
        k.poly_mesh(line.buffer(0.092, cap_style=cap, join_style=2), 2 * H + 1.02, 2 * H + 1.065,
                    't12-coping', 2, 'coping', f'va-coastal-coping-f2-{ei}', 's_sunset_balcony')

    # Corner & rhythmic parapet pilasters
    for f_idx, z_b, pts_ft in (
        (1, H, [(21.0, 0.0), (39.0, 0.0), (47.0, 0.0), (47.0, 12.0), (47.0, 25.0), (47.0, 37.5)]),
        (2, 2 * H, [(2.5, 2.0), (18.0, 2.0), (33.0, 2.0), (44.0, 2.0), (44.0, 19.0), (44.0, 37.5)]),
    ):
        for pi_c, (px_ft, py_ft) in enumerate(pts_ft):
            px_m, py_m = local_m(px_ft, py_ft)
            k.rect((px_m - 0.105, py_m - 0.105, z_b, px_m + 0.105, py_m + 0.105, z_b + 0.46),
                   't12-whitewash', f_idx, 'parapet', f'va-pilaster-f{f_idx}-{pi_c}', f'terrace-{f_idx}')
            k.rect((px_m - 0.118, py_m - 0.118, z_b + 0.46, px_m + 0.118, py_m + 0.118, z_b + 0.50),
                   't12-coping', f_idx, 'coping', owner=f'terrace-{f_idx}')

    # 3. ALL-FOUR-SIDES Slab Fascias, Honed Limestone Cornice Bands & Matte-Charcoal Shadow Drips!
    for f_idx, z_sl, runs in (
        (1, H, [
            ('north', (2.5, 2.0), (21.0, 2.0)),
            ('north', (21.0, 0.0), (47.0, 0.0)),
            ('east', (47.0, 0.0), (47.0, 37.5)),
            ('south', (2.5, 37.5), (47.0, 37.5)),
            ('west', (2.5, 2.0), (2.5, 37.5)),
        ]),
        (2, 2 * H, [
            ('north', (2.5, 2.0), (44.0, 2.0)),
            ('east', (44.0, 2.0), (44.0, 37.5)),
            ('south', (2.5, 37.5), (44.0, 37.5)),
            ('west', (2.5, 2.0), (2.5, 37.5)),
        ]),
    ):
        for ei, (side, pa, pb) in enumerate(runs):
            ax, ay = local_m(*pa)
            bx, by = local_m(*pb)
            xlo, xhi = min(ax, bx), max(ax, bx)
            ylo, yhi = min(ay, by), max(ay, by)
            if side == 'north':
                bp = box(xlo - 0.048, ylo - 0.088, xhi + 0.092, yhi + 0.088)
                dp = box(xlo - 0.048, ylo - 0.102, xhi + 0.104, yhi + 0.102)
            elif side == 'south':
                bp = box(xlo - 0.092, ylo - 0.088, xhi + 0.048, yhi + 0.088)
                dp = box(xlo - 0.104, ylo - 0.102, xhi + 0.048, yhi + 0.102)
            elif side == 'east':
                bp = box(xlo - 0.088, ylo - 0.092, xhi + 0.088, yhi + 0.048)
                dp = box(xlo - 0.102, ylo - 0.104, xhi + 0.102, yhi + 0.048)
            else:  # west (+Y outward)
                bp = box(xlo - 0.088, ylo - 0.048, xhi + 0.088, yhi + 0.092)
                dp = box(xlo - 0.102, ylo - 0.048, xhi + 0.102, yhi + 0.104)
            k.poly_mesh(bp, z_sl - 0.19, z_sl - 0.03, 't12-whitewash', f_idx, 'band', f'va-fascia-f{f_idx}-{ei}', 'va/facade-bands')
            k.poly_mesh(dp, z_sl - 0.03, z_sl + 0.012, IRON, f_idx, 'band', f'va-drip-f{f_idx}-{ei}', 'va/facade-bands')
            k.poly_mesh(dp, z_sl - 0.22, z_sl - 0.19, 't12-limestone', f_idx, 'band', owner='va/facade-bands')

    # Top roof slab parapet & coping over Floor 2 enclosed rooms ONLY (leaves ALL 97.5 sf of F2 sunroof open to sky!)
    z_top = 3.0 * H
    top_roof_poly = shp_scale(
        unary_union([
            box_mm(11.5, 7.5, 36.0, 21.0),
            box_mm(11.5, 21.0, 22.0, 30.5),
            box_mm(18.5, 30.5, 22.0, 37.5),
            box_mm(22.0, 34.0, 29.5, 37.5),
        ]),
        xfact=0.001, yfact=0.001, origin=(0, 0),
    )
    ring = top_roof_poly.buffer(0.085, join_style=2).difference(top_roof_poly.buffer(-0.075, join_style=2))
    k.poly_mesh(ring, z_top, z_top + 0.42, 't12-whitewash', 2, 'parapet', 'va-roof-parapet', 'va/roof')
    k.poly_mesh(top_roof_poly.buffer(0.115, join_style=2).difference(top_roof_poly.buffer(-0.090, join_style=2)),
                z_top + 0.42, z_top + 0.47, 't12-coping', 2, 'coping', 'va-roof-coping', 'va/roof')
    k.poly_mesh(top_roof_poly.buffer(0.125, join_style=2).difference(top_roof_poly.buffer(-0.095, join_style=2)),
                z_top - 0.03, z_top + 0.01, IRON, 2, 'band', 'va-roof-drip', 'va/roof')

    # 4. Architectural Vertical Fluted-Teak Louver Accent Fins on WEST & SOUTH Elevations!
    #    Breaks blank masonry spans between windows with tactile luxury resort depth.
    west_y_outer = (50.0 - 2.5) * FT_M + 0.064
    for f_idx, y_ft_spans in (
        (0, [(11.20, 12.40), (22.40, 24.05)]),
        (1, [(12.30, 14.30), (27.10, 29.10)]),
    ):
        zb = f_idx * H + 0.40
        zt = (f_idx + 1) * H - 0.25
        for span_i, (ya, yb) in enumerate(y_ft_spans):
            x_a = (40.0 - yb) * FT_M
            x_b = (40.0 - ya) * FT_M
            n_fins = max(4, int(round((x_b - x_a) / 0.13)))
            fin_d = 0.030 if f_idx == 0 else 0.068
            for fi in range(n_fins):
                fx = x_a + (fi + 0.5) * (x_b - x_a) / n_fins
                k.rect((fx - 0.018, west_y_outer, zb, fx + 0.018, west_y_outer + fin_d, zt),
                       TEAK, f_idx, 'fin', f'va-west-fin-f{f_idx}-{span_i}-{fi}', 'va/west-facade')

    south_x_outer = (40.0 - 37.5) * FT_M - 0.064
    for f_idx, x_ft_spans in (
        (0, [(15.5, 18.0), (30.5, 33.0)]),
        (1, [(15.2, 17.8), (30.5, 32.8)]),
        (2, [(18.9, 20.6), (28.1, 29.3)]),
    ):
        zb = f_idx * H + 0.40
        zt = (f_idx + 1) * H - 0.25
        for span_i, (xa, xb) in enumerate(x_ft_spans):
            y_a = (50.0 - xb) * FT_M
            y_b = (50.0 - xa) * FT_M
            n_fins = max(4, int(round((y_b - y_a) / 0.13)))
            fin_d = 0.030 if f_idx == 0 else 0.068
            for fi in range(n_fins):
                fy = y_a + (fi + 0.5) * (y_b - y_a) / n_fins
                k.rect((south_x_outer - fin_d, fy - 0.018, zb, south_x_outer, fy + 0.018, zt),
                       TEAK, f_idx, 'fin', f'va-south-fin-f{f_idx}-{span_i}-{fi}', 'va/south-facade')

    # 4b. Refined Vertical Fluted-Teak Architectural Louver Accents on North & East Front Elevations
    add_vertical_teak_louver_panel(k, 'y', 2.0, 11.40, 13.30, 1.0, H + 0.45, 2.0 * H - 0.28, 1, 'va-frontage/f1-north-fin-w', panel_depth=0.036)
    add_vertical_teak_louver_panel(k, 'y', 2.0, 15.20, 17.10, 1.0, H + 0.45, 2.0 * H - 0.28, 1, 'va-frontage/f1-north-fin-e', panel_depth=0.036)
    add_vertical_teak_louver_panel(k, 'x', 47.0, 21.15, 21.95, -1.0, 0.35, H - 0.25, 0, 'va-frontage/f0-east-corner-fin', panel_depth=0.042)
    add_vertical_teak_louver_panel(k, 'x', 36.0, 17.45, 18.15, -1.0, H + 0.45, 2.0 * H - 0.28, 1, 'va-frontage/f1-east-fin', panel_depth=0.042)

    # 5. First-Floor Open Botanical North Verandah Colonnade (x=26.5..38.8', y=0.0..7.5', ZERO hanging swing!)
    uf0, ufy0, uf1, ufy1 = box_m(26.70, 0.22, 38.80, 7.30)
    add_slatted_soffit(k, uf0, ufy0, uf1, ufy1, 2 * H - 0.18, slat_run_axis='y', floor=1, owner='u_large_terrace/soffit')
    add_recessed_downlights(k, [(uf0 + 1.05, local_m(cx, 3.8)[1]) for cx in (28.6, 32.8, 37.0)],
                            2 * H - 0.215, floor=1, power=14.0, owner='u_large_terrace')
    f1_col_xs = (26.7, 32.8, 38.7)
    for ci, cx_ft in enumerate(f1_col_xs):
        cx_m, cy_m = local_m(cx_ft, 0.35)
        _add_bp2_column(k, cx_m, cy_m, H, 2 * H - 0.18, 1, f'u_large_terrace/col-{ci}', width=0.28)
        _lantern(k, cx_m + 0.16, cy_m, H + 2.09, 1, f'u_large_terrace/col-{ci}/lantern')
    # Rolled bamboo chik blinds between F1 verandah columns
    for ca, cb in zip(f1_col_xs, f1_col_xs[1:]):
        xm = local_m(ca, 0.35)[0]
        y_hi = local_m(ca, 0.35)[1] - 0.16
        y_lo = local_m(cb, 0.35)[1] + 0.16
        top_z, bot_z = H + 2.85, H + 2.61
        k.rect((xm - 0.027, y_lo, bot_z, xm + 0.027, y_hi, top_z), CANE, 1, 'blind', owner='u_large_terrace/chik')
        _beam_owned(k, (xm, y_lo, bot_z), (xm, y_hi, bot_z), 0.052, TEAK, 1, 'blind', 'u_large_terrace/chik')

    # 6. First-Floor Airy Open Terrace Lounge (ONLY 2 chairs + sleek round table under compact East pergola!)
    #    Compact louvered pergola (x=39.8..46.4', y=7.4..15.4') leaves 3'1" open sky before expanded Meditation Sanctuary!
    p1x0, p1y0, p1x1, p1y1 = box_m(39.8, 7.4, 46.4, 15.4)
    _add_bp2_louvered_pergola(k, p1x0, p1y0, p1x1, p1y1, H + 0.028, 2.72, 1, 'u_large_terrace/east-pavilion', louver_axis='x')
    for ci, (lx_ft, ly_ft, yaw) in enumerate(((43.0, 9.05, math.pi), (43.0, 13.75, 0.0))):
        add_lounge_chair(k, local_m(lx_ft, ly_ft), yaw, floor=1, owner=f'u_large_terrace/pav-chair-{ci}', z_offset=H + 0.028)
    add_coffee_table(k, local_m(43.0, 11.4), radius=0.30, floor=1, owner='u_large_terrace/pav-table', z_offset=H + 0.028)

    # 6b. Curated First-Floor Open Terrace Botanical Plantation (sculptural stone planter beds, urns, palms, strelitzia & bougainvillea!)
    z1_top = H + 0.028
    f1_seed = 2160

    def _f1_grow(ident: str, x_ft: float, y_ft: float, z: float, species: str, scale: float, colour: str | None = None):
        nonlocal f1_seed
        px_m, py_m = local_m(x_ft, y_ft)
        rec = dict(id='va_f1_ter_' + ident, species=species, floor=1, scale=scale, seed=f1_seed,
                   position=[round(px_m, 4), round(py_m, 4), round(z, 4)])
        if colour:
            rec['options'] = {'color': colour}
        k.vegetation.append(rec)
        f1_seed += 1

    # i) Freed North Verandah low honed-limestone planter trough (x=33.55..36.55', y=1.10..2.20', clear of column plinths!)
    nt0, nty0, nt1, nty1 = box_m(33.55, 1.10, 36.55, 2.20)
    k.rect((nt0, nty0, z1_top, nt1, nty1, z1_top + 0.34), 't12-limestone', 1, 'landscape', 'u_large_terrace/n-planter-body', 'u_large_terrace/planter-north')
    k.rect((nt0 - 0.02, nty0 - 0.02, z1_top + 0.34, nt1 + 0.02, nty1 + 0.02, z1_top + 0.38), 't12-coping', 1, 'landscape', 'u_large_terrace/n-planter-lip', 'u_large_terrace/planter-north')
    k.rect((nt0 + 0.04, nty0 + 0.04, z1_top + 0.34, nt1 - 0.04, nty1 - 0.04, z1_top + 0.365), 'va-lawn-soil', 1, 'landscape', owner='u_large_terrace/planter-north')
    k.obstacle(box(nt0 - 0.04, nty0 - 0.04, nt1 + 0.04, nty1 + 0.04), 1, 'u_large_terrace/n-planter')
    _f1_grow('n_trough_croton', 35.05, 1.65, z1_top + 0.35, 'croton', 0.62)
    _f1_grow('n_trough_rose_w', 34.05, 1.65, z1_top + 0.35, 'rose_bush', 0.44, 'white')
    _f1_grow('n_trough_rose_e', 36.05, 1.65, z1_top + 0.35, 'rose_bush', 0.44, 'pink')
    _f1_grow('n_trough_grass_w', 34.55, 1.65, z1_top + 0.35, 'grass_ornamental', 0.34)
    _f1_grow('n_trough_grass_e', 35.55, 1.65, z1_top + 0.35, 'grass_ornamental', 0.34)

    # ii) Hero NE Open Sky-Terrace L-Shaped Raised Limestone Corner Garden Bed (x=41.8..46.2', y=1.0..5.8')
    ne_bed = unary_union([box(*box_m(41.8, 1.0, 46.2, 2.3)), box(*box_m(44.8, 2.3, 46.2, 5.8))])
    k.poly_mesh(ne_bed, z1_top, z1_top + 0.38, 't12-limestone', 1, 'landscape', 'u_large_terrace/ne-bed-body', 'u_large_terrace/planter-ne')
    k.poly_mesh(ne_bed.buffer(0.022, join_style=2), z1_top + 0.38, z1_top + 0.42, 't12-coping', 1, 'landscape', 'u_large_terrace/ne-bed-lip', 'u_large_terrace/planter-ne')
    k.poly_mesh(ne_bed.buffer(-0.05, join_style=2), z1_top + 0.38, z1_top + 0.405, 'va-lawn-soil', 1, 'landscape', owner='u_large_terrace/planter-ne')
    k.obstacle(ne_bed.buffer(0.04, join_style=2), 1, 'u_large_terrace/ne-bed')
    _f1_grow('ne_corner_palm', 45.45, 1.65, z1_top + 0.39, 'areca', 0.78)
    _f1_grow('ne_strelitzia', 43.20, 1.65, z1_top + 0.39, 'strelitzia', 0.66)
    _f1_grow('ne_amaryllis', 42.30, 1.65, z1_top + 0.39, 'amaryllis', 0.46, 'pink')
    _f1_grow('ne_croton', 45.50, 3.30, z1_top + 0.39, 'croton', 0.68)
    _f1_grow('ne_rose', 45.50, 4.55, z1_top + 0.39, 'rose_bush', 0.48, 'white')
    _f1_grow('ne_grass', 45.50, 5.40, z1_top + 0.39, 'grass_ornamental', 0.36)

    # iii) Sculptural Glazed Celadon & Terracotta Botanical Urns across North Verandah, Pergola & Meditation Approach
    urn_prof = [(0, 0), (0.13, 0), (0.13, 0.028), (0.115, 0.048), (0.17, 0.13),
                (0.195, 0.228), (0.18, 0.30), (0.144, 0.355), (0.162, 0.41), (0.134, 0.41), (0, 0.365)]
    urn_asset = k.asset(trimesh.creation.revolve(urn_prof, sections=24), 'va_f1_terrace_urn', smooth=True)
    for ui, (ux_ft, uy_ft, sp, sc, fin) in enumerate((
        (28.0, 1.65, 'areca', 0.68, 'celadon'),
        (37.5, 1.65, 'monstera', 0.50, 'clay'),
        (45.4, 27.0, 'monstera', 0.50, 'celadon'),
        (45.4, 17.2, 'areca', 0.66, 'clay'),
        (45.4, 35.8, 'monstera', 0.52, 'celadon'),
    )):
        ux_m, uy_m = local_m(ux_ft, uy_ft)
        k.node(urn_asset, 't12_garden_' + fin, (ux_m, uy_m, z1_top), (0.95, 0.95, 0.95), floor=1, role='landscape', owner=f'u_large_terrace/urn-{ui}')
        k.obstacle(box(ux_m - 0.22, uy_m - 0.22, ux_m + 0.22, uy_m + 0.22), 1, f'u_large_terrace/urn-{ui}')
        _f1_grow(f'urn_{ui}_{sp}', ux_ft, uy_ft, z1_top + 0.36, sp, sc)

    # 7. Second-Floor WEST SHADED COASTAL PERGOLA SUN TERRACE (exact Villa Azure Coastal terrace style!)
    #    Whitewashed columns & beams supporting rhythmic slatted warm-teak rafters over x=2.7..11.4', y=8.2..29.6'
    #    casting crisp sunlit diagonal shadow bars onto the terrace outside BOTH the 3-panel Lounge & 2-panel Hall sliders!
    z2 = 2 * H
    pz_top = z2 + 2.78
    wp_x0, wp_y0, wp_x1, wp_y1 = box_m(2.85, 8.4, 11.35, 29.4)
    # Whitewashed columns along West parapet edge (x=2.95') supporting a clean white beam
    for ci, cy_ft in enumerate((8.6, 15.6, 22.4, 29.2)):
        cx_m, cy_m = local_m(2.95, cy_ft)
        k.rect((cx_m - 0.11, cy_m - 0.11, z2 + 0.028, cx_m + 0.11, cy_m + 0.11, pz_top),
               't12-whitewash', 2, 'pergola', f's_sunset_balcony/pergola-col-{ci}', 's_sunset_balcony/pergola')
    # Longitudinal whitewashed outer beam (along x=2.95') + ledger beam on house wall (x=11.35')
    k.rect((wp_x0 - 0.12, wp_y1 - 0.12, pz_top - 0.18, wp_x1 + 0.12, wp_y1 + 0.12, pz_top),
           't12-whitewash', 2, 'pergola', 's_sunset_balcony/pergola-beam-w', 's_sunset_balcony/pergola')
    k.rect((wp_x0 - 0.12, wp_y0 - 0.04, pz_top - 0.16, wp_x1 + 0.12, wp_y0 + 0.08, pz_top),
           't12-whitewash', 2, 'pergola', 's_sunset_balcony/pergola-beam-e', 's_sunset_balcony/pergola')
    # Crisp overhead slatted warm-teak pergola rafters (28 evenly-spaced rafters casting dramatic sunlight bars!)
    for ri in range(28):
        rx = wp_x0 + 0.08 + ri * (wp_x1 - wp_x0 - 0.16) / 27.0
        k.rect((rx - 0.026, wp_y0, pz_top - 0.04, rx + 0.026, wp_y1 + 0.06, pz_top + 0.095),
               TEAK, 2, 'pergola', f's_sunset_balcony/rafter-{ri}', 's_sunset_balcony/pergola')
    # Warm brass hanging pendant lanterns under West Coastal Pergola (matching Image 2!)
    for ly_ft in (13.8, 25.6):
        lx_m, ly_m = local_m(7.0, ly_ft)
        _lantern(k, lx_m, ly_m, pz_top - 0.48, 2, 's_sunset_balcony/lantern', pendant=True)

    # Two serene coastal lounge groups on West Pergola Terrace (visible through BOTH F2 glass sliders!)
    for gi, (gy_c, chair_a, chair_b) in enumerate((
        (13.8, (6.8, 11.4, math.pi / 2), (6.8, 16.2, -math.pi / 2)),
        (25.8, (6.8, 23.35, math.pi / 2), (6.8, 28.25, -math.pi / 2)),
    )):
        rg0, rgy0, rg1, rgy1 = box_m(4.4, gy_c - 3.0, 9.2, gy_c + 3.0)
        k.rect((rg0, rgy0, z2 + 0.028, rg1, rgy1, z2 + 0.036), 'va-rug-border', 2, 'rug', f's_sunset_balcony/rug-b-{gi}', 's_sunset_balcony')
        k.rect((rg0 + 0.08, rgy0 + 0.08, z2 + 0.030, rg1 - 0.08, rgy1 - 0.08, z2 + 0.038), RUG, 2, 'rug', f's_sunset_balcony/rug-{gi}', 's_sunset_balcony')
        add_lounge_chair(k, local_m(chair_a[0], chair_a[1]), chair_a[2], floor=2, owner=f's_sunset_balcony/chair-{gi}-a', z_offset=z2 + 0.038)
        add_lounge_chair(k, local_m(chair_b[0], chair_b[1]), chair_b[2], floor=2, owner=f's_sunset_balcony/chair-{gi}-b', z_offset=z2 + 0.038)
        add_coffee_table(k, local_m(6.8, gy_c), radius=0.36, floor=2, owner=f's_sunset_balcony/table-{gi}', z_offset=z2 + 0.038)

    # Second-Floor East Hero Rooftop Terrace sun bench (parallel to east parapet!) & minimal chairs (uncluttered!)
    add_veranda_bench(k, local_m(41.8, 15.5), 0.0, width=1.80, depth=0.50, floor=2, owner='s_open_terrace/sun-bench', z_offset=z2 + 0.028)
    for ci, (lx_ft, ly_ft, yaw) in enumerate(((39.2, 24.5, math.pi / 2), (39.2, 29.2, -math.pi / 2))):
        add_lounge_chair(k, local_m(lx_ft, ly_ft), yaw, floor=2, owner=f's_open_terrace/east-chair-{ci}', z_offset=z2 + 0.028)
    add_coffee_table(k, local_m(39.2, 26.8), radius=0.34, floor=2, owner='s_open_terrace/east-table', z_offset=z2 + 0.028)

    # 8. Warm Matte-Bronze Architectural Up/Down Wall Sconces on ALL FOUR ELEVATIONS
    #    Positioned strictly on clear solid masonry piers (ZERO overlap with fins, windows, or return corners!).
    sconce_list = [
        # West facade (+Y outward, normal=(0, 1))
        (0, (2.5, 16.25), (0.0, 1.0)), (0, (2.5, 28.25), (0.0, 1.0)), (0, (2.5, 36.65), (0.0, 1.0)),
        (1, (2.5, 3.15), (0.0, 1.0)), (1, (2.5, 18.50), (0.0, 1.0)), (1, (2.5, 22.75), (0.0, 1.0)), (1, (2.5, 36.75), (0.0, 1.0)),
        (2, (11.5, 8.05), (0.0, 1.0)), (2, (11.5, 20.85), (0.0, 1.0)), (2, (11.5, 29.85), (0.0, 1.0)),
        # South rear facade (-X outward, normal=(-1, 0))
        (0, (4.5, 37.5), (-1.0, 0.0)), (0, (20.0, 37.5), (-1.0, 0.0)), (0, (39.6, 37.5), (-1.0, 0.0)), (0, (46.2, 37.5), (-1.0, 0.0)),
        (1, (3.7, 37.5), (-1.0, 0.0)), (1, (19.9, 37.5), (-1.0, 0.0)), (1, (34.15, 37.5), (-1.0, 0.0)), (1, (42.3, 37.5), (-1.0, 0.0)),
        # East facade (-Y outward, normal=(0, -1))
        (0, (39.0, 14.15), (0.0, -1.0)), (0, (47.0, 26.88), (0.0, -1.0)), (0, (47.0, 32.45), (0.0, -1.0)),
        (1, (36.0, 8.25), (0.0, -1.0)), (1, (43.5, 19.9), (0.0, -1.0)), (1, (43.5, 35.6), (0.0, -1.0)),
        (2, (36.0, 8.8), (0.0, -1.0)), (2, (36.0, 13.8), (0.0, -1.0)), (2, (29.5, 35.75), (0.0, -1.0)),
        # North facade (+X outward, normal=(1, 0))
        (0, (10.0, 4.0), (1.0, 0.0)), (0, (21.1, 9.0), (1.0, 0.0)),
        (1, (10.0, 2.0), (1.0, 0.0)), (1, (14.25, 2.0), (1.0, 0.0)), (1, (18.50, 2.0), (1.0, 0.0)),
        (2, (12.2, 7.5), (1.0, 0.0)), (2, (22.8, 7.5), (1.0, 0.0)), (2, (34.8, 7.5), (1.0, 0.0)),
    ]
    for si, (f_idx, pt_ft, nrm) in enumerate(sconce_list):
        px, py = local_m(*pt_ft)
        z_sc = f_idx * H + (1.82 if (f_idx == 0 and pt_ft == (47.0, 26.88)) else 2.05)
        add_wall_sconce(k, px + nrm[0] * 0.066, py + nrm[1] * 0.066, z_sc, nrm[0], nrm[1], floor=f_idx, power=8.5, owner=f'va/sconce-{si}')


def _add_name_plaque(k: SceneKit) -> None:
    """Ceramic blue-and-brass Villa Aurelia plaque inset on the NE pedestrian gate pier."""
    x, y, z = local_m(50.0, 5.20)[0], -0.022, 1.00
    owner = 'va-east-gate-pier/plaque'
    k.rb((x, y - 0.011, z), (0.34, 0.022, 0.22), BRASS, role='detail', owner=owner)
    k.rb((x, y - 0.024, z), (0.32, 0.009, 0.20), BLUE, role='detail', owner=owner)
    # Stylized 'VA' monogram in porcelain chalk
    for stroke in (
        [(-0.10, 0.055), (-0.055, -0.055), (-0.01, 0.055)],
        [(0.02, -0.055), (0.065, 0.055), (0.11, -0.055)],
        [(0.038, -0.012), (0.092, -0.012)],
    ):
        mesh = extrude(LineString(stroke).buffer(0.007, quad_segs=4), 0, 0.006)
        k.node(k.asset(mesh), CHALK, (x, y - 0.028, z), rot=(math.pi / 2, 0, 0), floor=0, owner=owner)


def build_site_porch_verandah_and_gullies(k: SceneKit, scene: dict, building: dict, H: float) -> None:
    """Build 600 mm plinth, NE Warm Limestone Car Porch & both outside vehicle slopes,
    widened 17'6" Raj Niwas Verandah (Makrana marble + 16 lotus tiles + twin lawns + jhoola),
    360-degree walkable red-hex & limestone gullies, modern slatted compound walls on ALL 4 sides,
    North & East vehicle gates, cascading flower boxes, and photorealistic Tirumala Colony context."""
    planning = building['planning']
    if planning.get('colonyMaterials'):
        scene['materials'].update(planning['colonyMaterials'])
    if planning.get('colony'):
        clean_colony = json.loads(json.dumps(planning['colony']))
        clean_colony.pop('north_frontage_utilities', None)
        clean_colony.pop('northwest_feeder_cabinets', None)
        scene['context'] = {
            **clean_colony,
            'project_id': 'villa-aurelia',
            'detailLevel': 'reference',
            'lakeCitySurroundings': False,
            'gardenFrontage': True,
            'redHexPaths': True,
        }

    for n in scene['nodes']:
        if n.get('role') == 'terrain':
            n['material'] = 't4-colony-road' if 't4-colony-road' in scene['materials'] else 'bp2-veranda-stone'

    g = -PLINTH_M  # -0.600 m road datum
    W_m = 40.0 * FT_M  # 12.192 m (north plot line X_m)

    # 1. Raised 600 mm Stone-Clad Plinth (wrapping ALL FOUR SIDES) + Car Porch Lowered Plinth
    porch_recess_mm = _porch_recess_mm()
    porch_outer_mm = unary_union([
        porch_recess_mm,
        box_mm(40.25, -0.10, 48.85, 0.30),
        box_mm(49.70, 0.90, 50.10, 19.70),
    ])
    main_plinth_mm = geometry(building['floor_plates'][0]['outline']).buffer(14.0, join_style=2).difference(porch_outer_mm)
    porch_plinth_mm = porch_recess_mm.difference(main_plinth_mm)
    k.poly_mesh(shp_scale(main_plinth_mm, xfact=0.001, yfact=0.001, origin=(0, 0)),
                g, 0.002, 'bp2-plinth-stone', -1, 'plinth', 'va-house-plinth', 'villa-aurelia')
    k.poly_mesh(shp_scale(porch_plinth_mm, xfact=0.001, yfact=0.001, origin=(0, 0)),
                g, PORCH_Z - 0.022, 'bp2-plinth-stone', -1, 'plinth', 'va-porch-plinth', 'car_porch')

    # 2. NE Car Porch Paving (`car_porch/paving`) + Both Outside Vehicle Slopes!
    #    Note: tirumala_12_finishes._porch_and_steps() picks up `car_porch/paving`,
    #    `north-vehicle-ramp`, and `east-vehicle-ramp` to apply Warm Limestone (`flagstone`)
    #    by default plus interactive Raj Mahal / Kota / Jaisalmer Gold / Red Hex options!
    px0, py0, px1, py1 = box_m(*PORCH_CUT_FT)
    k.rect((px0, py0, PORCH_Z - 0.022, px1, py1, PORCH_Z), FLAGSTONE, 0, 'floor', 'car_porch/paving', 'car_porch')
    # Porch transition bed inside east gully step notch
    es0, esy0, es1, esy1 = box_m(*EAST_GULLY_STEP_NOTCH_FT)
    k.rect((es0, esy0, PORCH_Z - 0.022, es1, esy1, PORCH_Z), FLAGSTONE, 0, 'floor', 'east_setback/step-bed', 'car_porch')
    k.rect((es0, esy0, PORCH_Z, es1, esy1, -0.098), 'bp2-step-stone', 0, 'step', 'east_setback/porch-step', 'east_setback')

    # Sloped North Vehicle Ramp (y=0.0' outward to north road, x=40.35..48.75' -> nry0 < nry1!)
    nry0, nry1 = sorted((local_m(40.35, 0.0)[1], local_m(48.75, 0.0)[1]))
    _build_sloped_ramp_mesh(
        k,
        [(W_m, nry0, PORCH_Z), (W_m, nry1, PORCH_Z), (W_m + 1.38, nry1, g + 0.015), (W_m + 1.38, nry0, g + 0.015)],
        'north-vehicle-ramp',
        'north-vehicle-gate',
    )

    # Sloped East Vehicle Ramp (x=50.0' outward to east road, y=6.20..16.20' -> erx0 < erx1!)
    erx0, erx1 = sorted((local_m(50.0, 6.20)[0], local_m(50.0, 16.20)[0]))
    _build_sloped_ramp_mesh(
        k,
        [(erx0, 0.14, PORCH_Z), (erx1, 0.14, PORCH_Z), (erx1, -1.25, g + 0.015), (erx0, -1.25, g + 0.015)],
        'east-vehicle-ramp',
        'east-vehicle-gate',
    )

    # Parked Sedan inside Car Porch (facing North, toggleable via Hide car!)
    car_cx, car_cy = local_m(*CAR_CENTER_FT)
    _add_honda_city_facing_north(k, scene['materials'], car_cx, car_cy, PORCH_Z)

    # 3. Widened Colonnaded North Verandah (x=21.5..39.0', y=0.0..9.0', 17'6" x 9'0") + Covered Entry
    #    Raj Niwas lotus marble inlay on cream Makrana marble, twin recessed velvet lawns,
    #    golden rounded verandah steps down to the car porch, colonnade columns, brass lanterns,
    #    rolled chik blinds, slatted warm-teak soffit, hanging jhoola & 2 minimal teak chairs!
    marble = 't12-makrana'
    scene['materials'][marble] = dict(kind='marble', color='#ddd5c6', alt='#c7bda9', roughness=0.44, normal=0.13, seed=99104)

    vx0, vy0, vx1, vy1 = box_m(21.5, 0.20, 39.0, 9.0)
    k.rect((vx0, vy0, 0.001, vx1, vy1, 0.028), marble, 0, 'floor', 'verandah/wood-deck', 'verandah')
    cx0, cy0, cx1, cy1 = box_m(16.0, 2.0, 21.5, 9.0)
    k.rect((cx0, cy0, 0.001, cx1, cy1, 0.028), marble, 0, 'floor', 'verandah/central-entry-pad', 'covered_entry')

    # 16 Raj Niwas lotus pietra-dura marble inlay tiles (2 x 6 main run + 2 x 2 north court run)
    deck_mid_x = 0.5 * (vx0 + vx1)
    deck_mid_y = 0.5 * (vy0 + vy1)
    pitch = 0.80
    centres = [
        (deck_mid_x + (col - 0.5) * pitch, deck_mid_y + (row - 2.5) * pitch)
        for col in (-1, 0, 1)
        for row in (range(6) if col < 1 else (2, 3))
    ]
    for layer, (colour, shape) in _lotus_tile().items():
        key = 't12-lotus-' + layer
        scene['materials'][key] = dict(color=colour, roughness=0.40)
        stone = shp_scale(shape, xfact=pitch / 512.0, yfact=pitch / 512.0, origin=(0, 0))
        asset = k.asset(extrude(stone, 0, 0.0014), key)
        for lx, ly in centres:
            k.node(asset, key, (lx, ly, 0.028), floor=0, role='detail', owner='verandah/raj-niwas')

    # Twin Recessed Velvet Lawn Courts along North Verandah edge (flanking the central lotus landing!)
    scene['lawns'] = []
    for li, (la_ft, lb_ft) in enumerate(((22.0, 27.6), (32.4, 38.0))):
        lx0, ly0, lx1, ly1 = box_m(la_ft, 0.48, lb_ft, 2.35)
        # Limestone kerb frame
        k.rect((lx0 - 0.055, ly0 - 0.055, 0.004, lx1 + 0.055, ly1 + 0.055, 0.044), 't12-limestone', 0, 'detail', f'verandah/lawn-kerb-{li}', 'verandah')
        k.rect((lx0, ly0, 0.004, lx1, ly1, 0.046), 'va-lawn-turf', 0, 'floor', f'verandah/lawn-{li}', 'verandah')
        scene['lawns'].append({
            'id': f'verandah-lawn-{li}',
            'bounds': [round(lx0, 4), round(ly0, 4), round(lx1, 4), round(ly1, 4)],
            'z': 0.046,
            'density': 1.0,
        })

    # Golden Rounded Verandah Steps (Car Porch -0.220 m -> Verandah +0.028 m, x=38.9..39.32', y=2.6..8.2')
    st0, sty0, st1, sty1 = box_m(39.32, 2.80, 40.30, 8.20)
    k.rect((st0, sty0, PORCH_Z, st1, sty1, -0.096), 'bp2-step-stone', 0, 'step', 'verandah/porch-step', 'verandah')
    ec0, ecy0, ec1, ecy1 = box_m(38.92, 2.80, 39.32, 8.20)
    k.rect((ec0, ecy0, -0.096, ec1, ecy1, 0.028), 'bp2-step-stone', 0, 'step', 'verandah/east-coping', 'verandah')

    # Slatted Warm-Teak Soffit strictly outside house walls (Verandah, Covered Entry & Car Porch) + Downlights!
    sf0, sfy0, sf1, sfy1 = box_m(16.20, 0.22, 46.85, 8.80)
    add_slatted_soffit(k, sf0, sfy0, sf1, sfy1, H - 0.18, slat_run_axis='y', floor=0, owner='verandah/soffit')
    cp_sf0, cp_sfy0, cp_sf1, cp_sfy1 = box_m(39.20, 8.80, 46.85, 20.80)
    add_slatted_soffit(k, cp_sf0, cp_sfy0, cp_sf1, cp_sfy1, H - 0.18, slat_run_axis='x', floor=0, owner='car_porch/soffit')
    add_recessed_downlights(
        k,
        [(local_m(cx, 4.5)[0], local_m(cx, 4.5)[1]) for cx in (18.8, 24.5, 30.2, 36.0, 43.0)]
        + [(local_m(43.0, cy)[0], local_m(43.0, cy)[1]) for cy in (12.0, 17.5)],
        H - 0.215, floor=0, power=14.0, owner='verandah',
    )

    # Colonnade Columns along North Verandah (y=0.35') + Blown-Opal Brass Crook Lanterns + Rolled Chik Blinds
    g_col_xs = (21.8, 27.5, 33.2, 38.7)
    for ci, cx_ft in enumerate(g_col_xs):
        cx_m, cy_m = local_m(cx_ft, 0.35)
        _add_bp2_column(k, cx_m, cy_m, 0.028, H - 0.18, 0, f'verandah/col-{ci}', width=0.28)
        _lantern(k, cx_m + 0.16, cy_m, 2.09, 0, f'verandah/col-{ci}/lantern')
    for ca, cb in zip(g_col_xs, g_col_xs[1:]):
        xm = local_m(ca, 0.35)[0]
        y_hi = local_m(ca, 0.35)[1] - 0.16
        y_lo = local_m(cb, 0.35)[1] + 0.16
        k.rect((xm - 0.027, y_lo, 2.65, xm + 0.027, y_hi, 2.85), CANE, 0, 'blind', owner='verandah/chik')
        _beam_owned(k, (xm, y_lo, 2.65), (xm, y_hi, 2.65), 0.052, TEAK, 0, 'blind', 'verandah/chik')
    # Two brass verandah pendants + 3 north alley crook lanterns
    for py_ft in (25.5, 34.5):
        px_m, py_m = local_m(py_ft, 4.4)
        _lantern(k, px_m, py_m, 2.36, 0, 'verandah/pendant', pendant=True)
    for gx_ft in (4.0, 9.5, 14.8):
        px_m, py_m = local_m(gx_ft, 4.0)
        _lantern(k, px_m + 0.06, py_m, 2.22, 0, 'north_gully/lantern')

    # Grand Paired Vertical-Fluted Teak Main Double Doors on Covered Entry (y=9.0', x=16.75..20.75')
    # Wall at y_ft=9.0 has normal along X_scene (+X is outward north); door spans Y_scene!
    md_x = local_m(18.75, 9.0)[0]
    md_y0, md_y1 = sorted((local_m(16.75, 9.0)[1], local_m(20.75, 9.0)[1]))
    add_bp2_main_double_door(k, scene, 'main_double_doors', 'x', md_x, md_y0, md_y1, 2.55, ext_sign=1.0, wall_thickness=0.12, floor=0)

    # Minimal Luxury Verandah Furniture (1 cushioned hanging jhoola + 2 slatted teak chairs + drinks stand)
    # Apply Tirumala 12 Lake City rose/peacock/sage textile accents on verandah cushions!
    f_start = len(k.nodes)
    jh_x, jh_y = local_m(35.2, 5.2)
    add_jhoola(k, (jh_x, jh_y), -math.pi / 2, H - 0.18, floor=0, owner='verandah/jhoola')
    add_lounge_chair(k, local_m(24.2, 5.2), -math.pi / 2 + 0.32, floor=0, owner='verandah/chair-w', z_offset=0.028)
    add_lounge_chair(k, local_m(28.8, 5.2), -math.pi / 2 - 0.32, floor=0, owner='verandah/chair-e', z_offset=0.028)
    for n in k.nodes[f_start:]:
        if n['material'] == 'bp2-cushion-sand':
            n['material'] = ROSE if 'jhoola' in n['owner'] else PEACOCK
        elif n['material'] == 'bp2-cushion-sage':
            n['material'] = PEACOCK
        elif n['material'] == 'bp2-cushion-ivory':
            n['material'] = SAGE if 'chair' in n['owner'] else CREAM
    # Turned marble drinks stand centered cleanly between chairs (>= 12 cm air gap on both sides!)
    dx, dy = local_m(26.5, 4.9)
    _lathe(k, (dx, dy, 0.028), [(0, 0), (0.12, 0), (0.12, 0.036), (0.04, 0.13), (0.04, 0.38), (0.14, 0.47), (0, 0.47)],
           TEAK, 0, 'furniture', 24, 'verandah/drinks-stand')
    k.node(k.cyl, CHALK, (dx, dy, 0.51), (0.15, 0.15, 0.024), floor=0, role='furniture', owner='verandah/drinks-stand')

    # 4. 360-DEGREE WALKABLE PERIMETER GULLIES (Terracotta Red-Hex + Honed Limestone Stepping Stones!)
    #    North Alley (4'), West Gully (2.5'), South Rear Gully (2.5'), East Gully (3')
    gully_polys = {
        'north_gully': unary_union([box(*box_m(0.0, 0.0, 16.0, 4.0)), box(*box_m(16.0, 0.0, 21.5, 2.0))]),
        'west_gully': box(*box_m(0.0, 4.0, 2.5, 40.0)),
        'south_gully': box(*box_m(2.5, 37.5, 47.0, 40.0)),
        'east_setback': box(*box_m(47.0, 21.0, 50.0, 40.0)).difference(box(*box_m(*EAST_GULLY_STEP_NOTCH_FT))),
    }
    for gid, gpoly in gully_polys.items():
        k.poly_mesh(gpoly, 0.001, 0.024, 't11-hex-red', 0, 'floor', f'{gid}/paving', gid)

    # Honed limestone garden stepping slabs along ALL 4 gullies for a refined resort walk!
    step_pads = (
        # North alley
        [(gx, 2.0, 1.35, 1.35) for gx in (3.0, 6.2, 9.4, 12.6, 15.2)]
        # West garden gully
        + [(1.25, gy, 1.35, 1.35) for gy in (6.5, 10.5, 14.5, 18.5, 22.5, 26.5, 30.5, 34.5, 38.2)]
        # South rear garden gully
        + [(gx, 38.75, 1.45, 1.25) for gx in (5.5, 9.5, 13.5, 17.5, 21.5, 25.5, 29.5, 33.5, 37.5, 41.5, 45.2)]
        # East garden gully
        + [(48.5, gy, 1.35, 1.45) for gy in (23.5, 26.8, 30.2, 33.6, 37.0)]
    )
    for si, (sx_ft, sy_ft, sw_ft, sd_ft) in enumerate(step_pads):
        sp0, spy0, sp1, spy1 = box_m(sx_ft - sw_ft / 2.0, sy_ft - sd_ft / 2.0, sx_ft + sw_ft / 2.0, sy_ft + sd_ft / 2.0)
        k.rect((sp0, spy0, 0.024, sp1, spy1, 0.038), 't12-limestone', 0, 'finish', f'va-gully-pad-{si}', 'va/gullies')

    # 5. Modern Whitewashed & Slatted-Teak Architectural Boundary Walls on ALL FOUR PLOT EDGES!
    def boundary_segment(ident: str, x0_ft: float, y0_ft: float, x1_ft: float, y1_ft: float, slatted: bool = True, z_top: float = 1.24):
        bx0, by0, bx1, by1 = box_m(x0_ft, y0_ft, x1_ft, y1_ft)
        if slatted:
            # Lower solid whitewashed base + upper horizontal oiled-teak louver screen in matte-bronze frame
            k.rect((bx0, by0, 0.002, bx1, by1, 0.72), 't12-whitewash', 0, 'wall', ident, ident)
            k.rect((bx0 - 0.015, by0 - 0.015, 0.72, bx1 + 0.015, by1 + 0.015, 0.755), 't12-coping', 0, 'coping', owner=ident)
            for sz in (0.83, 0.94, 1.05, 1.16):
                k.rect((bx0 + 0.01, by0 + 0.01, sz, bx1 - 0.01, by1 - 0.01, sz + 0.068), TEAK, 0, 'detail', owner=ident)
            k.rect((bx0 - 0.012, by0 - 0.012, z_top - 0.036, bx1 + 0.012, by1 + 0.012, z_top), 't12-coping', 0, 'coping', f'{ident}-cap', ident)
        else:
            k.rect((bx0, by0, 0.002, bx1, by1, z_top - 0.04), 't12-whitewash', 0, 'wall', ident, ident)
            k.rect((bx0 - 0.018, by0 - 0.018, z_top - 0.04, bx1 + 0.018, by1 + 0.018, z_top), 't12-coping', 0, 'coping', f'{ident}-cap', ident)

    def gate_pier(ident: str, x0_ft: float, y0_ft: float, x1_ft: float, y1_ft: float, z_top: float = 1.48):
        pxa, pya, pxb, pyb = box_m(x0_ft, y0_ft, x1_ft, y1_ft)
        if pya < 0.05:
            pya -= 0.022
        if pxb > W_m - 0.05:
            pxb += 0.022
        k.rect((pxa, pya, g, pxb, pyb, z_top), 't12-whitewash', 0, 'wall', ident, ident)
        k.rect((pxa - 0.022, pya - 0.022, z_top, pxb + 0.022, pyb + 0.022, z_top + 0.048), IRON, 0, 'coping', f'{ident}-cap', ident)
        # Warm glowing pillar lantern
        cx_p, cy_p = 0.5 * (pxa + pxb), 0.5 * (pya + pyb)
        k.rect((cx_p - 0.065, cy_p - 0.065, z_top + 0.048, cx_p + 0.065, cy_p + 0.065, z_top + 0.23), OPAL, 0, 'fixture', owner=ident)
        k.rect((cx_p - 0.082, cy_p - 0.082, z_top + 0.23, cx_p + 0.082, cy_p + 0.23, z_top + 0.265), IRON, 0, 'fixture', owner=ident)
        k.light((cx_p, cy_p, z_top + 0.16), 5.0, '#ffe1a6', 'exterior')

    # North boundary wall (modern slatted bays from x=0..39.0', open for North Vehicle Gate x=40.35..48.75')
    boundary_segment('va-boundary-north-w', 0.0, 0.0, 21.5, 0.45, slatted=True)
    boundary_segment('va-boundary-north-ver', 21.5, 0.0, 39.2, 0.45, slatted=False, z_top=1.18)
    # East boundary wall (south of East Vehicle Gate, x=49.55..50.0', y=17.2..40.0')
    boundary_segment('va-boundary-east-s', 49.55, 17.2, 50.0, 40.0, slatted=True)
    # West & South boundary walls (slim 85 mm modern architectural screen walls preserving clear walkable 2.5' gullies!)
    boundary_segment('va-boundary-west', 0.0, 0.45, 0.28, 40.0, slatted=True, z_top=1.38)
    boundary_segment('va-boundary-south', 0.28, 39.72, 49.55, 40.0, slatted=True, z_top=1.38)

    # Sculpted Gate Piers (North Vehicle Gate, NE Corner, Pedestrian Gate, East Vehicle Gate)
    gate_pier('va-pier-n-west', 39.20, 0.0, 40.35, 0.90)
    gate_pier('va-pier-ne-corner', 48.75, 0.0, 50.0, 1.50)
    gate_pier('va-pier-ped-s', 49.10, 4.80, 50.0, 6.20)
    gate_pier('va-pier-e-south', 49.10, 16.20, 50.0, 17.30)
    _add_name_plaque(k)

    # Golden NE Pedestrian Steps from East footpath into Car Porch (x=50.0..51.8', y=1.60..4.75')
    for step_i, (sx0_ft, sx1_ft, zt) in enumerate(((50.0, 50.85, -0.34), (50.85, 51.65, -0.47))):
        ps0, psy0, ps1, psy1 = box_m(sx0_ft, 1.65, sx1_ft, 4.75)
        k.rect((ps0, psy0, g, ps1, psy1, zt), 'bp2-step-stone', 0, 'step', f'va-ped-step-{step_i}', 'car_porch')

    # 6. Interactive North & East Slatted-Teak Vehicle Gates + NE Pedestrian Gate (registered in `scene['gate_model']`!)
    gate_model = scene.setdefault('gate_model', [])

    def _build_slatted_gate(gate_id: str, label: str, x0_ft: float, y0_ft: float, x1_ft: float, y1_ft: float,
                            z_bot: float, z_top: float, slide_axis: str, slide_dist: float, start_open: bool = False):
        gx0, gy0, gx1, gy1 = box_m(x0_ft, y0_ft, x1_ft, y1_ft)
        ids = []
        t = 0.048
        along_x = abs(gx1 - gx0) >= abs(gy1 - gy0)
        if along_x:
            for name_s, bnd in (
                ('bot', (gx0, gy0, z_bot, gx1, gy1, z_bot + t)),
                ('top', (gx0, gy0, z_top - t, gx1, gy1, z_top)),
                ('l', (gx0, gy0, z_bot, gx0 + t, gy1, z_top)),
                ('r', (gx1 - t, gy0, z_bot, gx1, gy1, z_top)),
            ):
                nid = f'{gate_id}/{name_s}'
                k.rect(bnd, IRON, 0, 'door', nid, gate_id)
                ids.append(nid)
            for si, sz in enumerate(np.linspace(z_bot + 0.11, z_top - 0.11, 9)):
                nid = f'{gate_id}/slat-{si}'
                k.rect((gx0 + t, gy0 + 0.012, sz - 0.032, gx1 - t, gy1 - 0.012, sz + 0.032), TEAK, 0, 'door', nid, gate_id)
                ids.append(nid)
            start_pt = [round(gx0, 4), round(0.5 * (gy0 + gy1), 4), round(z_bot, 4)]
            axis_vec = [1.0, 0.0, 0.0]
            gate_w = round(gx1 - gx0, 4)
        else:
            for name_s, bnd in (
                ('bot', (gx0, gy0, z_bot, gx1, gy1, z_bot + t)),
                ('top', (gx0, gy0, z_top - t, gx1, gy1, z_top)),
                ('l', (gx0, gy0, z_bot, gx1, gy0 + t, z_top)),
                ('r', (gx0, gy1 - t, z_bot, gx1, gy1, z_top)),
            ):
                nid = f'{gate_id}/{name_s}'
                k.rect(bnd, IRON, 0, 'door', nid, gate_id)
                ids.append(nid)
            for si, sz in enumerate(np.linspace(z_bot + 0.11, z_top - 0.11, 9)):
                nid = f'{gate_id}/slat-{si}'
                k.rect((gx0 + 0.012, gy0 + t, sz - 0.032, gx1 - 0.012, gy1 - t, sz + 0.032), TEAK, 0, 'door', nid, gate_id)
                ids.append(nid)
            start_pt = [round(0.5 * (gx0 + gx1), 4), round(gy0, 4), round(z_bot, 4)]
            axis_vec = [0.0, 1.0, 0.0]
            gate_w = round(gy1 - gy0, 4)
        vec = [slide_dist, 0.0, 0.0] if slide_axis == 'x' else [0.0, slide_dist, 0.0]
        gate_model.append({
            'id': gate_id,
            'label': label,
            'kind': 'gate',
            'floor': 0,
            'start': start_pt,
            'axis': axis_vec,
            'width': gate_w,
            'height': round(z_top - z_bot, 4),
            'initial': 1.0 if start_open else 0.0,
            'parts': [{'ids': ids, 'slide': vec}],
        })

    _build_slatted_gate('north-vehicle-gate', 'North car gate', 40.40, 0.12, 48.70, 0.36, PORCH_Z + 0.03, 1.28, 'y', 2.40, start_open=False)
    _build_slatted_gate('east-vehicle-gate', 'East car gate', 49.68, 6.25, 49.92, 16.15, PORCH_Z + 0.03, 1.28, 'x', -2.80, start_open=False)
    _build_slatted_gate('ne-pedestrian-gate', 'Pedestrian gate', 49.68, 1.60, 49.92, 4.75, PORCH_Z + 0.03, 1.28, 'x', -0.92, start_open=True)

    # 7. Cascading Bougainvillea Flower Boxes & Glazed Celadon/Clay Urns (Lake City garden richness!)
    vines = [_cascade(k, i) for i in range(2)]
    plants = scene.setdefault('vegetation', [])
    seed = 2100

    def grow(ident: str, f: int, x: float, y: float, z: float, species: str, size: float, colour: str | None = None):
        nonlocal seed
        p_rec = dict(id='va_garden_' + ident, species=species, floor=f, scale=size, seed=seed,
                     position=[round(v, 4) for v in (x, y, z)])
        if colour:
            p_rec['options'] = {'color': colour}
        plants.append(p_rec)
        seed += 1

    def flower_box(label: str, f: int, x: float, y: float, base: float, angle: float, width: float, drop: float, palette: int = 0, variant: int = 0, finish: str = 'chalk'):
        ident = 'va_garden_' + label
        for part, size, lift, mat in (
            ('body', (width, 0.20, 0.13), 0.065, 't12_garden_' + finish),
            ('lip', (width + 0.02, 0.215, 0.028), 0.145, 't12_garden_' + finish),
            ('soil', (width - 0.03, 0.17, 0.007), 0.162, 'va-lawn-soil'),
        ):
            k.node(k.cube, mat, (x, y, base + lift), size, (0, 0, angle), floor=f, role='landscape', name=f'{ident}_{part}', owner=ident)
        if drop > 0:
            petal, highlight = GARDEN_FLOWERS[palette % len(GARDEN_FLOWERS)]
            for layer, key in vines[variant % 2].items():
                mat = {'petal': petal, 'highlight': highlight}.get(layer, layer)
                k.node(key, 't12_garden_' + mat, (x, y, base + 0.166), (width, 1.0, drop), (0, 0, angle),
                       floor=f, role='landscape', name=f'{ident}_{layer}', owner=ident)
            # Slender upright flowering stems & ornamental grass (zero spherical green-balloon clumps!)
            for gi, u in enumerate((-0.28, 0.28)):
                ox = x + math.cos(angle) * width * u
                oy = y + math.sin(angle) * width * u
                grow(f'{label}_rose_{gi}', f, ox, oy, base + 0.155, 'rose_bush', 0.40, ('pink', 'white', 'red')[palette % 3])
            grow(f'{label}_spray', f, x, y, base + 0.155, 'grass_ornamental', 0.28)
        else:
            # Sleek architectural ornamental grass tufts in eye-level terracotta verandah boxes (matching Tirumala 12!)
            for gi, u in enumerate((-0.30, 0.0, 0.30)):
                ox = x + math.cos(angle) * width * u
                oy = y + math.sin(angle) * width * u
                grow(f'{label}_grass_{gi}', f, ox, oy, base + 0.155, 'grass_ornamental', 0.28)

    # North boundary & verandah flower boxes + East boundary flower boxes + F1/F2 corner terrace boxes
    for i, gx_ft in enumerate((4.5, 11.5, 18.0)):
        px, py = local_m(gx_ft, 0.20)
        flower_box(f'n_alley_{i}', 0, px, py, 1.24, math.pi / 2, 1.15, 0.78, i, i % 2, 'chalk')
    for i, gx_ft in enumerate((24.6, 30.2, 35.8)):
        px, py = local_m(gx_ft, 0.22)
        flower_box(f'n_ver_{i}', 0, px, py, 1.18, math.pi / 2, 0.82, 0.70 if i == 2 else 0.0, i, i % 2, 'clay')
    for i, gy_ft in enumerate((21.5, 26.5, 31.5, 36.5)):
        px, py = local_m(49.82, gy_ft)
        flower_box(f'e_wall_{i}', 0, px, py, 1.24, 0.0, 0.85, 0.72, i + 1, i % 2, 'chalk')
    # Corner cascading terrace boxes on F1 & F2 (North-East & North-West hero corners)
    for f_idx, (bx_ft, by_ft) in ((1, (36.0, 0.0)), (1, (47.0, 5.5)), (1, (47.0, 16.8)), (2, (34.0, 2.0)), (2, (12.0, 2.0))):
        px, py = local_m(bx_ft, by_ft)
        ang = math.pi / 2 if by_ft <= 2.1 else 0.0
        flower_box(f'ter_f{f_idx}_{int(bx_ft)}_{int(by_ft)}', f_idx, px + (0.12 if ang else 0.0), py - (0.0 if ang else 0.12),
                   f_idx * H + 0.45, ang, 0.90, 0.82, f_idx, f_idx % 2, 'chalk')

    # Glazed ceramic celadon & terracotta urns on verandah, gullies & F2 terraces (F1 urns curated in botanical terrace builder!)
    profile = [(0, 0), (0.13, 0), (0.13, 0.028), (0.115, 0.048), (0.17, 0.13),
               (0.195, 0.228), (0.18, 0.30), (0.144, 0.355), (0.162, 0.41), (0.134, 0.41), (0, 0.365)]
    urn_asset = k.asset(trimesh.creation.revolve(profile, sections=24), 'va_garden_urn', smooth=True)
    urn_spots = [
        (0, 16.8, 2.8, 'areca', 0.52, 'celadon'),
        (0, 38.2, 3.3, 'croton', 0.85, 'clay'),
        (0, 0.85, 0.85, 'areca', 0.56, 'clay'),
        (0, 15.2, 1.0, 'rose_bush', 0.55, 'celadon'),
        (2, 16.2, 3.8, 'areca', 0.68, 'chalk'),
        (2, 3.7, 9.6, 'areca', 0.56, 'chalk'),
        (2, 3.7, 20.6, 'monstera', 0.52, 'chalk'),
        (2, 41.5, 8.5, 'strelitzia', 0.70, 'clay'),
        (2, 4.5, 35.5, 'areca', 0.66, 'celadon'),
    ]
    for ui, (f_idx, ux_ft, uy_ft, sp, sc, fin) in enumerate(urn_spots):
        ux, uy = local_m(ux_ft, uy_ft)
        zb = f_idx * H + 0.028
        k.node(urn_asset, 't12_garden_' + fin, (ux, uy, zb), (0.95, 0.95, 0.95), floor=f_idx, role='landscape', owner=f'va_urn_{ui}')
        grow(f'urn_p_{ui}', f_idx, ux, uy, zb + 0.36, sp, sc)

    # Border flowers along the north & east exterior road verges + west/south gully beds
    for bi, gx_ft in enumerate(np.linspace(2.0, 37.5, 16)):
        px, py = local_m(gx_ft, -0.8)
        grow(f'verge_n_{bi}', 0, px, py, g + 0.046, ('flower_clump', 'rose_bush', 'croton', 'amaryllis')[bi % 4], 0.62, ('pink', 'white', 'red')[bi % 3])
    for bi, gy_ft in enumerate(np.linspace(18.5, 38.5, 10)):
        px, py = local_m(50.8, gy_ft)
        grow(f'verge_e_{bi}', 0, px, py, g + 0.046, ('flower_clump', 'rose_bush', 'grass_ornamental')[bi % 3], 0.58, ('white', 'pink')[bi % 2])
    for bi, gy_ft in enumerate((5.5, 13.0, 21.0, 29.0, 36.0)):
        px, py = local_m(0.85, gy_ft)
        grow(f'west_bed_{bi}', 0, px, py, 0.024, 'rose_bush' if bi % 2 else 'flower_clump', 0.46, 'pink' if bi % 2 else 'white')
    for bi, gx_ft in enumerate((7.5, 16.0, 24.5, 33.0, 41.5)):
        px, py = local_m(gx_ft, 39.20)
        grow(f'south_bed_{bi}', 0, px, py, 0.024, 'flower_clump' if bi % 2 else 'amaryllis', 0.48, 'white' if bi % 2 else 'pink')
