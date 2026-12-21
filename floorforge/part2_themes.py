"""Shared Part 2 craft, themes, clean stairs, Central East arrival & NE Water Tank Court.

Reused by BOTH `villa-tirumala-part-2` (default Peacock Blue window theme) and
`villa-aurelia-part-2` (default Monsoon Blue window theme), leaving all earlier
samples completely untouched.

Key shared elements:
  - Unified Peacock Blue / Monsoon Blue / Lake Teal / Classic Bronze / Warm Teak
    exterior window & sliding-glass-door themes via native viewer `materialMap`
    swaps (`finishOptions` + 4 curated `finishPresets`).
  - Central East colonnaded Raj Niwas Verandah (`x=24.0..33.5', y=12.0..24.0'`)
    preserving Makrana marble + 12-tile lotus pietra-dura inlay, slatted teak
    soffit, crisp bright-white column shoes/caps (ZERO black shoes), brass crook
    lanterns, rolled chik blinds, hanging jhoola, 2 minimal chairs, colorful
    glazed ceramic pots, and paired vertical-fluted teak Main Double Doors.
  - Central East Warm Limestone Car Porch (`x=33.5..50.0', y=12.0..24.0'`)
    paved in untouched `t12-flagstone` (Villa Azure Coastal Warm Limestone) with
    banded 4'3" north pedestrian lane, East Pedestrian Gate + warm-cream steps,
    East Sliding Vehicle Gate + sloped stone ramp + limestone-sandstone kerbs,
    and optional Honda City sedan facing East (`owner='parked-car'`, hidden by
    default via `scene['defaultCarVisible'] = False`).
  - Mandatory 5'0" open-to-sky NE Underground Water Tank / Borewell Court
    (`x=45.0..50.0', y=0.0..12.0'`) with honed warm-limestone apron, recessed
    tank slab with antique-brass inspection hatch, compact ventilated pump
    cabinet, warm-cream limestone entry step from Car Porch, and planters.
  - Subtle Heritage-Modern diamond-floral sandstone jaali boundary walls
    (ZERO golden square borders or dark plinth bands) + photorealistic Tirumala
    Colony context.
  - Clean monolithic white 3-flight U-staircases (zero `*-body-return` strips,
    zero side gold triangles, zero Flight-3 Z-fighting, zero interior South drip).
"""
from __future__ import annotations

import json
import math
import random

import numpy as np
from shapely.affinity import scale as shp_scale
from shapely.geometry import LineString, box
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
)
from .custom_plan import geometry
from .scene_kit import Kit as SceneKit, extrude
from .tirumala_7 import (
    PLINTH_M,
    PORCH_Z,
    _build_honda_city_sedan,
    _build_sloped_ramp_mesh,
    box_m,
    box_mm,
    local_m,
    local_mm,
)
from .tirumala_12_paving import FLAGSTONE, _lotus_tile
from .tirumala_12_private import DARK
from .tirumala_12_shared import BRASS, CANE, CHALK, CREAM, JADE, PEACOCK, ROSE, RUG, SAGE, TEAK, _art
from .tirumala_12_verandah import IRON, OPAL, _lantern
from .villa_aurelia_exterior import register_villa_aurelia_materials
from .villa_tirumala_heritage import (
    MAT_BRASS_ANTIQUE,
    MAT_RAMP_KERB,
    MAT_SANDSTONE,
    MAT_SANDSTONE_DEEP,
    MAT_STEP_LIMESTONE,
    MAT_STEP_RISER,
    MAT_URN_TERRACOTTA,
    _add_heritage_boundary_bay,
    _add_heritage_pier,
    _add_heritage_wall_lantern,
    _add_sloped_kerb,
    _build_heritage_gate_leaf,
    _make_fluted_urn_asset,
    register_vt_heritage_materials,
)

FT_M = 0.3048

# Proven Central East Car Porch step-down & recessed pocket geometry (feet)
PORCH_CUT_FT = (34.02, 12.20, 50.00, 23.80)
TANK_STEP_NOTCH_FT = (45.35, 11.20, 48.55, 12.20)
EAST_GULLY_STEP_NOTCH_FT = (47.15, 23.80, 49.05, 24.75)
SLIDING_GATE_POCKET_FT = (49.24, 23.80, 49.53, 32.65)
CAR_CENTER_FT = (41.68, 20.15)

# Dedicated live-swappable semantic material keys for ALL exterior windows & sliders
MAT_WIN_FRAME = 'p2-win-frame'
MAT_WIN_MULLION = 'p2-win-mullion'
MAT_SLIDER_FRAME = 'p2-slider-frame'
MAT_ACCENT_TRIM = 'p2-accent-trim'
MAT_TANK_HATCH = 'p2-tank-hatch'
MAT_TANK_APRON = 'p2-tank-apron'

WINDOW_THEMES: dict[str, dict[str, str]] = {
    'peacock_blue': {
        'label': 'Peacock blue',
        'color': '#1b5a6e',
        'deep': '#134454',
        'trim': '#246c80',
        'swatch': '#1b5a6e',
    },
    'monsoon_blue': {
        'label': 'Monsoon blue',
        'color': '#2a5473',
        'deep': '#1e3f59',
        'trim': '#38678a',
        'swatch': '#2a5473',
    },
    'lake_teal': {
        'label': 'Lake teal',
        'color': '#216b6b',
        'deep': '#175050',
        'trim': '#2d7d7d',
        'swatch': '#216b6b',
    },
    'original': {
        'label': 'Classic bronze',
        'color': '#2e2a25',
        'deep': '#221f1c',
        'trim': '#453e36',
        'swatch': '#2e2a25',
    },
    'warm_teak': {
        'label': 'Warm teak',
        'color': '#7c512d',
        'deep': '#5f3b1e',
        'trim': '#8f6139',
        'swatch': '#7c512d',
    },
}

_SOURCE_FRAME_MATS = {
    'bp2-window-bronze',
    't11-bronze-matte',
    'va-coastal-slate',
    't9-slider-frame',
    't10-slider-frame',
    'bp2-charcoal',
    'frame',
    'window_frame_bronze',
    'door_frame_charcoal',
}

_EXTERIOR_FRAME_ROLES = {'joinery', 'door-portal', 'frame', 'mullion', 'sill', 'window-hood'}


def porch_recess_mm(
    *,
    porch_cut_ft: tuple[float, float, float, float] = PORCH_CUT_FT,
    tank_step_notch_ft: tuple[float, float, float, float] = TANK_STEP_NOTCH_FT,
    east_gully_step_notch_ft: tuple[float, float, float, float] = EAST_GULLY_STEP_NOTCH_FT,
    sliding_gate_pocket_ft: tuple[float, float, float, float] = SLIDING_GATE_POCKET_FT,
):
    return unary_union([
        box_mm(*porch_cut_ft),
        box_mm(*tank_step_notch_ft),
        box_mm(*east_gully_step_notch_ft),
        box_mm(*sliding_gate_pocket_ft),
    ])


def register_part2_materials(scene: dict, default_window_theme: str = 'peacock_blue') -> None:
    """Register unified Part 2 materials including all 5 exterior window/trim themes."""
    register_villa_aurelia_materials(scene)
    register_vt_heritage_materials(scene)
    mats = scene['materials']

    for key, spec in WINDOW_THEMES.items():
        mats[f'p2-theme-{key}'] = dict(
            color=spec['color'], alt=spec['deep'], roughness=0.38, metallic=0.20, clearcoat=0.18,
        )
        mats[f'p2-theme-{key}-deep'] = dict(
            color=spec['deep'], roughness=0.42, metallic=0.24, clearcoat=0.14,
        )
        mats[f'p2-theme-{key}-trim'] = dict(
            color=spec['trim'], roughness=0.40, metallic=0.16, clearcoat=0.16,
        )

    active = WINDOW_THEMES.get(default_window_theme, WINDOW_THEMES['peacock_blue'])
    mats[MAT_WIN_FRAME] = dict(
        color=active['color'], alt=active['deep'], roughness=0.38, metallic=0.20, clearcoat=0.18,
    )
    mats[MAT_WIN_MULLION] = dict(
        color=active['deep'], roughness=0.42, metallic=0.24, clearcoat=0.14,
    )
    mats[MAT_SLIDER_FRAME] = dict(
        color=active['deep'], roughness=0.38, metallic=0.24, clearcoat=0.16,
    )
    mats[MAT_ACCENT_TRIM] = dict(
        color=active['trim'], roughness=0.40, metallic=0.16, clearcoat=0.16,
    )

    # Water tank court, honed limestone steps & ceramic glaze pots
    mats[MAT_TANK_HATCH] = dict(color='#595e61', alt='#454a4d', roughness=0.46, metallic=0.55)
    mats[MAT_TANK_APRON] = dict(kind='stone', color='#ded5c5', alt='#cbc0ad', roughness=0.54, normal=0.16, tile_m=1.2, seed=94)
    mats['vt-pot-cobalt'] = dict(color='#2d6794', roughness=0.26, clearcoat=0.44)
    mats['vt-pot-ochre'] = dict(color='#d19645', roughness=0.30, clearcoat=0.34)
    mats['t12_garden_celadon'] = dict(color='#42807a', roughness=0.26, clearcoat=0.40)
    mats['t12_garden_clay'] = dict(color='#bd6a4c', roughness=0.81, kind='render', seed=82)
    mats['p2-makrana'] = dict(kind='marble', color='#ddd5c6', alt='#c7bda9', roughness=0.44, normal=0.13, seed=99104)
    mats['t12-makrana'] = dict(mats['p2-makrana'])


def recolor_exterior_windows_to_part2_theme(scene: dict, slider_ids: set[str] | None = None) -> int:
    """Remap all exterior window & slider frame nodes onto `p2-win-frame`/`p2-slider-frame` so
    ALL 3 storeys share one cohesive Peacock/Monsoon Blue theme AND respond live to `windows_theme`."""
    sliders = set(slider_ids or ())
    changed = 0

    def _walk(nodes: list[dict]) -> None:
        nonlocal changed
        for n in nodes:
            mat = str(n.get('material') or '')
            if mat not in _SOURCE_FRAME_MATS:
                continue
            role = str(n.get('role') or '')
            own = str(n.get('owner') or '')
            nid = str(n.get('id') or '')
            # Keep interior furniture, fans, lamps, TV bezels, beds, gates, doors, columns & stairs intact
            if role not in _EXTERIOR_FRAME_ROLES:
                continue
            if 'main_double_doors' in own and role == 'door-portal' and mat in ('bp2-charcoal', 't11-bronze-matte', 'bp2-window-bronze'):
                n['material'] = MAT_WIN_FRAME
                changed += 1
                continue
            if any(tok in own for tok in (
                'main_double_doors', 'pooja_door', 'parked-car', 'gate', 'stair-',
                'tv-', 'bed', 'sofa', 'table', 'chair', 'vanity', 'kitchen', 'fridge',
                'wardrobe', 'cabinet', 'mirror', 'sconce', 'lantern', 'downlight',
            )):
                if 'kitchen_porch_window' not in own and 'kitchen_east_window' not in own:
                    continue
            if role == 'window-hood':
                continue  # keep teak/limestone hoods warm and natural
            is_slider = (
                any(s in own or s in nid for s in sliders)
                or 'slider' in own
                or 'slider' in nid
            )
            if is_slider:
                n['material'] = MAT_SLIDER_FRAME
            elif 'mullion' in nid or 'bar' in nid or 'transom' in nid:
                n['material'] = MAT_WIN_MULLION
            else:
                n['material'] = MAT_WIN_FRAME
            changed += 1

    _walk(scene['nodes'])
    for grp in scene.get('finishOptions', []):
        for opt in grp.get('options', []):
            if 'nodes' in opt:
                _walk(opt['nodes'])
    return changed


def register_part2_theme_controls(scene: dict, default_window_theme: str = 'peacock_blue') -> None:
    """Append native `materialMap` exterior window theme switcher + 4 curated one-click presets."""
    opts = []
    for key, spec in WINDOW_THEMES.items():
        opts.append({
            'id': key,
            'label': spec['label'],
            'color': spec['swatch'],
            'materialMap': {
                MAT_WIN_FRAME: f'p2-theme-{key}',
                MAT_WIN_MULLION: f'p2-theme-{key}-deep',
                MAT_SLIDER_FRAME: f'p2-theme-{key}-deep',
                MAT_ACCENT_TRIM: f'p2-theme-{key}-trim',
            },
        })
    scene.setdefault('finishOptions', [])
    scene['finishOptions'] = [g for g in scene['finishOptions'] if g.get('id') != 'windows_theme']
    scene['finishOptions'].append({
        'id': 'windows_theme',
        'label': 'Exterior windows',
        'default': default_window_theme,
        'options': opts,
    })

    scene.pop('finishPresets', None)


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
    px, py, pz = node['position']
    sx, sy, sz = node['scale']
    nx0, nx1 = px - sx / 2.0, px + sx / 2.0
    ny0, ny1 = py - sy / 2.0, py + sy / 2.0
    nz0, nz1 = pz - sz / 2.0, pz + sz / 2.0
    if set_bounds is not None:
        nx0, ny0, nx1, ny1 = set_bounds
    else:
        if x0_min is not None:
            nx0 = max(nx0, x0_min)
        if x1_max is not None:
            nx1 = min(nx1, x1_max)
        if y0_min is not None:
            ny0 = max(ny0, y0_min)
        if y1_max is not None:
            ny1 = min(ny1, y1_max)
        if z0_min is not None:
            nz0 = max(nz0, z0_min)
    if nx1 <= nx0 + 0.004 or ny1 <= ny0 + 0.004 or nz1 <= nz0 + 0.004:
        return
    node['position'] = [round(0.5 * (nx0 + nx1), 4), round(0.5 * (ny0 + ny1), 4), round(0.5 * (nz0 + nz1), 4)]
    node['scale'] = [round(nx1 - nx0, 4), round(ny1 - ny0, 4), round(nz1 - nz0, 4)]


def clean_part2_stairs(
    scene: dict,
    H: float,
    well_x0_ft: float,
    well_x1_ft: float,
    well_y0_ft: float = 33.0,
    well_y1_ft: float = 40.0,
    n_risers: int = 18,
) -> None:
    """Keep 3-flight U-stair carriages crisp monolithic white across BOTH Part 2 villas:
    zero `*-body-return` strips, zero gold side triangles, zero Flight-3 Z-fighting,
    and seamless white ceiling-transition seals at X = (40 - well_y0_ft) * 0.3048."""
    ox0, oy0, ox1, oy1 = box_m(well_x0_ft, well_y0_ft, well_x1_ft, well_y1_ft)
    fw_m = 3.5 * FT_M
    ix0, ix1 = ox0 + fw_m, ox1  # y_inner_south .. well_y0_ft (Flight-3 top edge!)
    iy0, iy1 = oy0 + fw_m, oy1 - fw_m  # east leg inner .. west leg inner

    def _clean_nodes(nodes: list[dict]) -> list[dict]:
        out: list[dict] = []
        for n in nodes:
            nid = str(n.get('id') or '')
            if not nid.startswith(('stair-0/', 'stair-1/')):
                # Harmonize exterior porch/verandah/gully steps cleanly to honed warm-cream limestone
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
                x_lim = ix1 - 0.015 if suffix.startswith('f3-tread-4-') else None
                _clamp_box_node(n, x1_max=x_lim, y0_min=iy1 + 0.008)
            out.append(n)
        return out

    scene['nodes'] = _clean_nodes(scene['nodes'])
    for grp in scene.get('finishOptions', []):
        for opt in grp.get('options', []):
            if 'nodes' in opt:
                opt['nodes'] = _clean_nodes(opt['nodes'])

    k_st = SceneKit(random.Random(2607))
    f3_top = (n_risers - 1) * H / float(n_risers)
    for f_idx, z_top_floor, f_off in ((0, H, 0.0), (1, 2.0 * H, H)):
        k_st.rect((ix1 - 0.015, iy1, f_off + f3_top, ix1 - 0.001, oy1, z_top_floor + 0.004),
                  't12-whitewash', f_idx, 'stair', f'stair-{f_idx}/f3-top-riser', f'stair-{f_idx}')
        k_st.rect((ix1 - 0.011, iy1, f_off + f3_top + 0.010, ix1, oy1, z_top_floor - 0.151),
                  't12-whitewash', f_idx, 'stair', f'stair-{f_idx}/f3-ceiling-seal', f'stair-{f_idx}')
        # Seal 150 mm slab thickness gap along South stairwell rear wall so ZERO sky leaks inside
        k_st.rect((ox0 - 0.02, oy0 - 0.02, z_top_floor - 0.18, ox0 + 0.18, oy1 + 0.02, z_top_floor + 0.02),
                  't12-whitewash', f_idx, 'wall', f'stair-{f_idx}/south-slab-seal', f'stair-{f_idx}')
    scene['assets'].update(k_st.assets)
    scene['nodes'].extend(k_st.nodes)


def add_part2_framed_art(
    k: SceneKit,
    relief_asset: str,
    x_ft: float,
    y_ft: float,
    z_mid: float,
    wall_face: str,
    width: float,
    height: float,
    accent: str,
    floor: int,
    owner: str,
) -> None:
    """Mount proud walnut-framed, cream-matted botanical relief artwork on any wall orientation."""
    ax, ay = local_m(x_ft, y_ft)
    hw, hh = width / 2.0, height / 2.0
    if wall_face == 'north':  # on North wall facing South (-X)
        k.rect((ax - 0.026, ay - hw, z_mid - hh, ax, ay + hw, z_mid + hh), DARK, floor, 'decor', f'{owner}-frame', owner)
        k.rect((ax - 0.028, ay - hw + 0.03, z_mid - hh + 0.03, ax - 0.020, ay + hw - 0.03, z_mid + hh - 0.03), CREAM, floor, 'decor', f'{owner}-mat', owner)
        _art(k, relief_asset, ax - 0.036, ay, z_mid, height * 0.80, math.pi / 2, owner, accent, floor=floor)
    elif wall_face == 'east':  # on East wall facing West (+Y)
        k.rect((ax - hw, ay, z_mid - hh, ax + hw, ay + 0.026, z_mid + hh), DARK, floor, 'decor', f'{owner}-frame', owner)
        k.rect((ax - hw + 0.03, ay + 0.020, z_mid - hh + 0.03, ax + hw - 0.03, ay + 0.028, z_mid + hh - 0.03), CREAM, floor, 'decor', f'{owner}-mat', owner)
        _art(k, relief_asset, ax, ay + 0.036, z_mid, height * 0.80, 0.0, owner, accent, floor=floor)
    elif wall_face == 'west':  # on West wall facing East (-Y)
        k.rect((ax - hw, ay - 0.026, z_mid - hh, ax + hw, ay, z_mid + hh), DARK, floor, 'decor', f'{owner}-frame', owner)
        k.rect((ax - hw + 0.03, ay - 0.028, z_mid - hh + 0.03, ax + hw - 0.03, ay - 0.020, z_mid + hh - 0.03), CREAM, floor, 'decor', f'{owner}-mat', owner)
        _art(k, relief_asset, ax, ay - 0.036, z_mid, height * 0.80, math.pi, owner, accent, floor=floor)
    elif wall_face == 'south':  # on South wall facing North (+X)
        k.rect((ax, ay - hw, z_mid - hh, ax + 0.026, ay + hw, z_mid + hh), DARK, floor, 'decor', f'{owner}-frame', owner)
        k.rect((ax + 0.020, ay - hw + 0.03, z_mid - hh + 0.03, ax + 0.028, ay + hw - 0.03, z_mid + hh - 0.03), CREAM, floor, 'decor', f'{owner}-mat', owner)
        _art(k, relief_asset, ax + 0.036, ay, z_mid, height * 0.80, -math.pi / 2, owner, accent, floor=floor)


def add_part2_terrace_pots(
    k: SceneKit,
    floor: int,
    z_base: float,
    spots: list[tuple[str, float, float, str, str, float, str | None]],
) -> None:
    """Place restrained small colorful glazed ceramic pots with compact ornamental plants
    (ZERO hanging outer flower boxes, ZERO oversized palms clipping indoors)."""
    urn_asset = _make_fluted_urn_asset(k)
    for ident, x_ft, y_ft, pot_mat, species, scale, colour in spots:
        px, py = local_m(x_ft, y_ft)
        s = 0.85 if scale <= 0.34 else 1.0
        k.node(urn_asset, pot_mat, (px, py, z_base), (s, s, s), floor=floor, role='decor',
               name=f'{ident}-pot', owner=ident)
        k.node(k.cyl, 'va-lawn-soil', (px, py, z_base + 0.415 * s), (0.132 * s, 0.132 * s, 0.02),
               floor=floor, role='detail', owner=ident)
        item = {
            'id': ident,
            'species': species,
            'floor': floor,
            'scale': scale,
            'seed': abs(hash(ident)) % 9000 + 300,
            'position': [round(px, 4), round(py, 4), round(z_base + 0.410 * s, 4)],
        }
        if colour:
            item['options'] = {'color': colour}
        k.vegetation.append(item)


def _add_honda_city_facing_east(k: SceneKit, materials: dict, cx: float, cy: float, z_porch: float) -> None:
    """Place the Honda City sedan rotated -90 deg about +Z facing EAST (-Y_scene) with
    `owner='parked-car'` so `defaultCarVisible = False` hides it at load AND 'Show car' toggles it."""
    ck = SceneKit(random.Random(2020))
    _build_honda_city_sedan(ck, materials, 0.0, 0.0, 0.0)
    asset_remap: dict[str, str] = {}
    for aid, adata in ck.assets.items():
        if aid in ('unit-box', 'unit-cube', 'unit-cylinder') and aid in k.assets:
            asset_remap[aid] = aid
        else:
            new_aid = f'p2-car-{aid}'
            k.assets[new_aid] = adata
            asset_remap[aid] = new_aid
    for idx, cn in enumerate(ck.nodes):
        nc = dict(cn)
        nc['asset'] = asset_remap[cn['asset']]
        px, py, pz = cn['position']
        rx, ry, rz = cn['rotation']
        nc['position'] = [round(cx + py, 5), round(cy - px, 5), round(z_porch + pz, 5)]
        nc['rotation'] = [rx, ry, round(rz - math.pi / 2.0, 6)]
        nc['owner'] = 'parked-car'
        if str(nc.get('id', '')).startswith('object-'):
            nc['id'] = f'p2-car-node-{idx}'
        k.nodes.append(nc)
    k.obstacle(box(cx - 0.94, cy - 2.28, cx + 0.94, cy + 2.28), 0, 'parked-car')


def add_ne_water_tank_court(
    k: SceneKit,
    *,
    court_y1_ft: float = 12.0,
    tank_step_notch_ft: tuple[float, float, float, float] = TANK_STEP_NOTCH_FT,
) -> None:
    """Mandatory 5'0" open-to-sky NE Underground Water Tank & Borewell Court:
    honed warm-limestone apron, recessed underground water tank inspection slab with antique-brass
    hatch, compact whitewashed & teak-louvered pump housing, warm-cream step from Car Porch,
    antique-brass sconces, and compact colorful glazed ceramic planters."""
    owner = 'ne_water_tank_court'
    bc_room = {'id': owner, 'floor': 0}

    # Honed warm-limestone inspection paving (z=0.002..0.024 m, 244 mm above car porch for sanitary drainage)
    pav_poly = box(*box_m(45.0, 0.0, 50.0, court_y1_ft)).difference(box(*box_m(*tank_step_notch_ft)))
    k.poly_mesh(pav_poly, 0.002, 0.024, 'bp2-veranda-stone', 0, 'floor',
                f'{owner}/paving', owner)

    # Recessed Underground Water Tank inspection slab + antique-brass lift hatch (x=45.55..48.10', y=3.6..7.8')
    tk0, tky0, tk1, tky1 = box_m(45.60, 3.65, 48.05, 7.65)
    k.rect((tk0, tky0, 0.024, tk1, tky1, 0.044), MAT_TANK_APRON, 0, 'finish', f'{owner}/tank-slab', owner)
    hx0, hy0, hx1, hy1 = box_m(46.20, 4.95, 47.45, 6.35)
    k.rect((hx0, hy0, 0.044, hx1, hy1, 0.056), MAT_TANK_HATCH, 0, 'detail', f'{owner}/tank-hatch', owner)
    hcx, hcy = 0.5 * (hx0 + hx1), 0.5 * (hy0 + hy1)
    k.rect((hcx - 0.08, hcy - 0.015, 0.056, hcx + 0.08, hcy + 0.015, 0.072), MAT_BRASS_ANTIQUE, 0, 'detail', owner=owner)

    # Direct warm-cream limestone step from Car Porch (-0.220 m) up to NE Water Tank Court (+0.024 m)
    st0, sty0, st1, sty1 = box_m(*tank_step_notch_ft)
    k.rect((st0, sty0, PORCH_Z, st1, sty1, -0.098), MAT_STEP_LIMESTONE, 0, 'step', f'{owner}/porch-step', owner)
    k.rect((st0 + 0.05, sty0 + 0.01, -0.114, st1 - 0.05, sty0 + 0.026, -0.100), 'cove_led_warm', 0, 'cove', owner=owner)

    # Sanitary borewell casing head & bolted flange (x=45.60..47.00', y=1.00..2.40')
    ax0, ay0, ax1, ay1 = box_m(45.60, 1.00, 47.00, 2.40)
    acx, acy = 0.5 * (ax0 + ax1), 0.5 * (ay0 + ay1)
    k.rect((ax0, ay0, 0.024, ax1, ay1, 0.112), 't12-limestone', 0, 'furniture', f'{owner}/borewell-apron', owner)
    k.node(k.cyl, IRON, (acx, acy, 0.25), (0.09, 0.09, 0.22), floor=0, role='furniture', name=f'{owner}/borewell-head', owner=owner)
    k.node(k.cyl, 'steel', (acx, acy, 0.37), (0.12, 0.12, 0.022), floor=0, role='detail', owner=owner)
    k.furnishing('borewell-head', bc_room, box(ax0, ay0, ax1, ay1))

    # Compact ventilated whitewashed & teak-louvered pump housing (x=47.45..49.25', y=0.75..2.75')
    ph0, phy0, ph1, phy1 = box_m(47.45, 0.75, 49.25, 2.75)
    k.rect((ph0, phy0, 0.024, ph1, phy1, 0.085), 't12-limestone', 0, 'furniture', owner=owner)
    k.rect((ph0 + 0.01, phy0 + 0.01, 0.085, ph1 - 0.01, phy1 - 0.01, 0.72), 't12-whitewash', 0, 'furniture',
           f'{owner}/pump-housing', owner)
    for li in range(5):
        lz = 0.20 + li * 0.092
        k.rect((ph0 - 0.012, phy0 + 0.07, lz, ph0 + 0.014, phy1 - 0.07, lz + 0.052), TEAK, 0, 'detail', owner=owner)
    k.rect((ph0 - 0.022, phy1 - 0.12, 0.44, ph0 - 0.008, phy1 - 0.08, 0.56), MAT_BRASS_ANTIQUE, 0, 'detail', owner=owner)
    k.rect((ph0 - 0.03, phy0 - 0.03, 0.72, ph1 + 0.03, phy1 + 0.03, 0.775), MAT_SANDSTONE, 0, 'furniture',
           f'{owner}/pump-housing-lid', owner)
    k.furnishing('pump-housing', bc_room, box(ph0, phy0, ph1, phy1))

    # Compact colorful glazed ceramic planters visible directly through the NE room's 3-bay East panoramic window!
    add_part2_terrace_pots(k, 0, 0.024, [
        (f'{owner}/pot-0', 48.65, 4.4, 'vt-pot-cobalt', 'rose_bush', 0.34, '#d95370'),
        (f'{owner}/pot-1', 48.65, 6.8, 't12_garden_celadon', 'croton', 0.32, None),
        (f'{owner}/pot-2', 48.65, 9.2, 'vt-pot-ochre', 'rose_bush', 0.34, '#f0a642'),
    ])
    for sy_ft in (1.30, court_y1_ft - 1.30):
        xm, ym = local_m(45.0, sy_ft)
        _add_heritage_wall_lantern(k, xm, ym - 0.06, 1.66, 0.0, -1.0, f'{owner}/lanterns', power=7.0)


def build_central_east_arrival_and_colony(
    k: SceneKit,
    scene: dict,
    building: dict,
    H: float,
    *,
    car_center_ft: tuple[float, float] = CAR_CENTER_FT,
    nameplate_text: str = 'P2',
    band_y: tuple[float, float] = (12.0, 24.0),
    verandah_x: tuple[float, float] = (24.0, 33.5),
    main_door_y: tuple[float, float] = (16.0, 20.5),
    wheelchair_minimal_verandah: bool = False,
    grand_aurelia_verandah: bool = False,
    nw_west_gullies: tuple[float, float, float] | None = None,
    verandah_nw_notch_ft: tuple[float, float, float, float] | None = None,
) -> None:
    """Build Central East Raj Niwas Verandah, Warm Limestone Car Porch, East Gates/Ramp,
    5' NE Underground Water Tank Court, Subtle Heritage-Modern jaali compound walls,
    and photorealistic Tirumala Colony context."""
    by0, by1 = band_y
    vx0_ft, vx1_ft = verandah_x
    is_default_band = (band_y == (12.0, 24.0) and verandah_x == (24.0, 33.5))

    if is_default_band:
        porch_cut_ft = PORCH_CUT_FT
        tank_step_notch_ft = TANK_STEP_NOTCH_FT
        east_gully_step_notch_ft = EAST_GULLY_STEP_NOTCH_FT
        sliding_gate_pocket_ft = SLIDING_GATE_POCKET_FT
        ped_gate_y = (12.20, 15.30)
        mid_pier_y = (15.30, 15.90)
        car_gate_y = (15.90, 23.90)
        north_pier_y = (11.40, 12.20)
        south_pier_y = (23.90, 24.70)
    else:
        porch_cut_ft = (vx1_ft + 0.52, by0 + 0.20, 50.00, by1 - 0.20)
        tank_step_notch_ft = (45.35, by0 - 0.80, 48.55, by0 + 0.20)
        east_gully_step_notch_ft = (47.15, by1 - 0.20, 49.05, by1 + 0.75)
        sliding_gate_pocket_ft = (49.24, by1 - 0.20, 49.53, by1 + 8.65)
        if (by1 - by0) > 12.2:
            # Extra-wide Grand Central arrival band: 4'0" pedestrian gate + 8'5" sliding car gate
            ped_gate_y = (by0 + 0.20, by1 - 9.20)
            mid_pier_y = (by1 - 9.20, by1 - 8.60)
            car_gate_y = (by1 - 8.60, by1 - 0.10)
        else:
            ped_gate_y = (by0 + 0.20, by0 + 3.10)
            mid_pier_y = (by0 + 3.10, by0 + 3.70)
            car_gate_y = (by0 + 3.70, by1 - 0.10)
        north_pier_y = (by0 - 0.60, by0 + 0.20)
        south_pier_y = (by1 - 0.10, by1 + 0.70)

    planning = building['planning']
    if planning.get('colonyMaterials'):
        scene['materials'].update(planning['colonyMaterials'])
    if planning.get('colony'):
        clean_colony = json.loads(json.dumps(planning['colony']))
        clean_colony.pop('north_frontage_utilities', None)
        clean_colony.pop('northwest_feeder_cabinets', None)
        if 'north_colony_garden' in clean_colony:
            clean_colony['north_colony_garden']['trees_scene'] = [
                t for t in clean_colony['north_colony_garden'].get('trees_scene', [])
                if 'shrub' not in t.get('species', '')
            ]
        if 'east_basketball_court' in clean_colony:
            clean_colony['east_basketball_court']['screening_trees_scene'] = [
                t for t in clean_colony['east_basketball_court'].get('screening_trees_scene', [])
                if 'shrub' not in t.get('species', '')
            ]
        gap_lo, gap_hi = sorted((local_mm(50.0, by1 + 0.20)[0] / 1000.0, local_mm(50.0, by0 - 0.20)[0] / 1000.0))
        scene['context'] = {
            **clean_colony,
            'project_id': building.get('projectId', 'tirumala-part-2'),
            'detailLevel': 'reference',
            'entryGaps': [[round(gap_lo, 3), round(gap_hi, 3)]],
            'eastSlidingVehicleGate': {'x_ft': 50.0, 'y_ft': list(car_gate_y)},
        }

    for n in scene['nodes']:
        if n.get('role') == 'terrain':
            n['material'] = 't4-colony-road' if 't4-colony-road' in scene['materials'] else 'bp2-veranda-stone'

    g = -PLINTH_M
    W_m = 40.0 * FT_M

    # 1. Raised 600 mm plinth + recessed Central East Car Porch cutout
    porch_rec = porch_recess_mm(
        porch_cut_ft=porch_cut_ft,
        tank_step_notch_ft=tank_step_notch_ft,
        east_gully_step_notch_ft=east_gully_step_notch_ft,
        sliding_gate_pocket_ft=sliding_gate_pocket_ft,
    )
    porch_outer = unary_union([porch_rec, box_mm(49.95, by0 + 0.20, 50.10, by1 - 0.20)])
    main_plinth_mm = geometry(building['floor_plates'][0]['outline']).buffer(14.0, join_style=2).difference(porch_outer)
    porch_plinth_mm = porch_rec.difference(main_plinth_mm)
    k.poly_mesh(shp_scale(main_plinth_mm, xfact=0.001, yfact=0.001, origin=(0, 0)),
                g, 0.002, 't12-whitewash', -1, 'plinth', 'p2-house-plinth', 'house-plinth')
    k.poly_mesh(shp_scale(porch_plinth_mm, xfact=0.001, yfact=0.001, origin=(0, 0)),
                g, PORCH_Z - 0.022, 't12-whitewash', -1, 'plinth', 'p2-porch-plinth', 'car_porch')
    for bed_id, bed_ft in (
        ('car_porch/gate-pocket-bed', sliding_gate_pocket_ft),
        ('ne_water_tank_court/step-bed', tank_step_notch_ft),
        ('east_setback/step-bed', east_gully_step_notch_ft),
    ):
        bx0_, by0_, bx1_, by1_ = box_m(*bed_ft)
        k.rect((bx0_, by0_, PORCH_Z - 0.022, bx1_, by1_, PORCH_Z), FLAGSTONE, 0, 'floor', bed_id, 'car_porch')

    # 2. Central East Car Porch (Warm Limestone `t12-flagstone` UNTOUCHED!)
    px0, py0, px1, py1 = box_m(*porch_cut_ft)
    k.rect((px0, py0, PORCH_Z - 0.022, px1, py1, PORCH_Z), FLAGSTONE, 0, 'floor',
           'car_porch/paving', 'car_porch')
    # Subtle honed limestone walkway band guiding pedestrian arrival north of car bay
    if is_default_band:
        for bi in range(6):
            bx_a = 35.15 + bi * 2.35
            wx0, wy0, wx1, wy1 = box_m(bx_a, 12.45, bx_a + 1.65, 16.05)
            k.rect((wx0, wy0, PORCH_Z - 0.001, wx1, wy1, PORCH_Z + 0.004), MAT_STEP_LIMESTONE, 0, 'finish',
                   f'car_porch/walkway-band-{bi}', 'car_porch')
    else:
        walk_x0 = vx1_ft + 1.55
        walk_span = 48.20 - walk_x0
        n_bands = 6
        pitch_w = walk_span / n_bands
        for bi in range(n_bands):
            bx_a = walk_x0 + bi * pitch_w
            wx0, wy0, wx1, wy1 = box_m(bx_a, by0 + 0.45, bx_a + min(1.65, pitch_w - 0.45), by0 + 3.65)
            k.rect((wx0, wy0, PORCH_Z - 0.001, wx1, wy1, PORCH_Z + 0.004), MAT_STEP_LIMESTONE, 0, 'finish',
                   f'car_porch/walkway-band-{bi}', 'car_porch')

    # Parked Honda City sedan facing EAST (hidden by default via `defaultCarVisible = False`)
    car_cx, car_cy = local_m(*car_center_ft)
    _add_honda_city_facing_east(k, scene['materials'], car_cx, car_cy, PORCH_Z)

    # 3. Central East Raj Niwas Verandah (Makrana marble + lotus pietra-dura inlay!)
    vx0, vy0, vx1, vy1 = box_m(vx0_ft, by0, vx1_ft + 0.52, by1)
    if verandah_nw_notch_ft is not None:
        nx0, ny0, nx1, ny1 = box_m(*verandah_nw_notch_ft)
        v_poly = box(vx0, vy0, vx1, vy1).difference(box(nx0, ny0, nx1, ny1))
        k.poly_mesh(v_poly, 0.002, 0.028, 't12-makrana', 0, 'floor', 'verandah/floor', 'verandah')
        k.poly_mesh(v_poly.buffer(-0.02, join_style=2), 0.002, 0.0285, 't12-makrana', 0, 'finish',
                    'verandah/wood-deck', 'verandah')
    else:
        k.rect((vx0, vy0, 0.002, vx1, vy1, 0.028), 't12-makrana', 0, 'floor', 'verandah/floor', 'verandah')
        k.rect((vx0 + 0.02, vy0 + 0.02, 0.002, vx1 - 0.02, vy1 - 0.02, 0.0285), 't12-makrana', 0, 'finish',
               'verandah/wood-deck', 'verandah')
    # Authentic Raj Niwas lotus pietra-dura inlay centered cleanly inside the Central Verandah
    vcx, vcy = 0.5 * (vx0 + vx1), 0.5 * (vy0 + vy1)
    if grand_aurelia_verandah and verandah_nw_notch_ft is not None:
        # Grand 4 x 3 (12-tile) lotus mosaic carpet framed in honed sandstone, strictly clear of NW Pooja alcove
        pitch = 0.64
        vcx, vcy = local_m(29.65, 17.15)
        centres = [(vcx + (col - 1.5) * pitch, vcy + (row - 1.0) * pitch) for col in range(4) for row in range(3)]
        hw_x, hw_y = 2.0 * pitch + 0.08, 1.5 * pitch + 0.08
        k.rect((vcx - hw_x - 0.05, vcy - hw_y - 0.05, 0.0282, vcx + hw_x + 0.05, vcy - hw_y, 0.0294), MAT_SANDSTONE, 0, 'detail', owner='verandah/raj-niwas')
        k.rect((vcx - hw_x - 0.05, vcy + hw_y, 0.0282, vcx + hw_x + 0.05, vcy + hw_y + 0.05, 0.0294), MAT_SANDSTONE, 0, 'detail', owner='verandah/raj-niwas')
        k.rect((vcx - hw_x - 0.05, vcy - hw_y, 0.0282, vcx - hw_x, vcy + hw_y, 0.0294), MAT_SANDSTONE, 0, 'detail', owner='verandah/raj-niwas')
        k.rect((vcx + hw_x, vcy - hw_y, 0.0282, vcx + hw_x + 0.05, vcy + hw_y, 0.0294), MAT_SANDSTONE, 0, 'detail', owner='verandah/raj-niwas')
    elif grand_aurelia_verandah:
        # Grand 4 x 4 lotus mosaic carpet with subtle honed sandstone framing border
        pitch = 0.72
        centres = [(vcx + (col - 1.5) * pitch, vcy + (row - 1.5) * pitch) for col in range(4) for row in range(4)]
        hw_b = 2.0 * pitch + 0.08
        k.rect((vcx - hw_b - 0.05, vcy - hw_b - 0.05, 0.0282, vcx + hw_b + 0.05, vcy - hw_b, 0.0294), MAT_SANDSTONE, 0, 'detail', owner='verandah/raj-niwas')
        k.rect((vcx - hw_b - 0.05, vcy + hw_b, 0.0282, vcx + hw_b + 0.05, vcy + hw_b + 0.05, 0.0294), MAT_SANDSTONE, 0, 'detail', owner='verandah/raj-niwas')
        k.rect((vcx - hw_b - 0.05, vcy - hw_b, 0.0282, vcx - hw_b, vcy + hw_b, 0.0294), MAT_SANDSTONE, 0, 'detail', owner='verandah/raj-niwas')
        k.rect((vcx + hw_b, vcy - hw_b, 0.0282, vcx + hw_b + 0.05, vcy + hw_b, 0.0294), MAT_SANDSTONE, 0, 'detail', owner='verandah/raj-niwas')
    else:
        pitch = 0.78
        centres = [(vcx + (col - 1.5) * pitch, vcy + (row - 1.0) * pitch) for col in range(4) for row in range(3)]
    for layer, (colour, shape) in _lotus_tile().items():
        key = f't12-lotus-{layer}'
        scene['materials'][key] = dict(color=colour, roughness=0.40)
        stone = shp_scale(shape, xfact=pitch / 512.0, yfact=pitch / 512.0, origin=(0, 0))
        asset = k.asset(extrude(stone, 0.0, 0.0014), key)
        for lcx, lcy in centres:
            k.node(asset, key, (lcx, lcy, 0.0285), floor=0, role='detail', owner='verandah/raj-niwas')

    # Slatted warm-teak soffit with recessed downlights under the Central Verandah ceiling
    if verandah_nw_notch_ft is not None:
        _, _, p_x1_ft, p_y1_ft = verandah_nw_notch_ft
        sx0_e, sy0_e, sx1_e, sy1_e = box_m(p_x1_ft + 0.08, by0 + 0.10, vx1_ft + 0.44, by1 - 0.10)
        add_slatted_soffit(k, sx0_e, sy0_e, sx1_e, sy1_e, H - 0.21, slat_run_axis='y', floor=0, owner='verandah/soffit')
        sx0_w, sy0_w, sx1_w, sy1_w = box_m(vx0_ft + 0.10, p_y1_ft + 0.08, p_x1_ft + 0.06, by1 - 0.10)
        add_slatted_soffit(k, sx0_w, sy0_w, sx1_w, sy1_w, H - 0.21, slat_run_axis='y', floor=0, owner='verandah/soffit')
    else:
        add_slatted_soffit(k, vx0 + 0.08, vy0 + 0.08, vx1 - 0.08, vy1 - 0.08, H - 0.21, slat_run_axis='y', floor=0, owner='verandah/soffit')
    if grand_aurelia_verandah:
        if verandah_nw_notch_ft is not None:
            dl_pts = [
                local_m(28.0, 14.0),
                local_m(32.0, 14.0),
                local_m(23.6, 20.5),
                local_m(28.0, 22.0),
                local_m(32.0, 22.0),
            ]
        else:
            dl_pts = [
                local_m(x_f, y_f)
                for x_f in (vx0_ft + 2.4, 0.5 * (vx0_ft + vx1_ft), vx1_ft - 2.4)
                for y_f in (by0 + 2.8, by1 - 2.8)
            ]
        add_recessed_downlights(k, dl_pts, H - 0.20, floor=0, power=13.0, owner='verandah/downlights')
        # Sculpted antique-brass central pavilion lantern hanging over the grand lotus carpet
        k.node(k.cyl, MAT_BRASS_ANTIQUE, (vcx, vcy, H - 0.23), (0.06, 0.06, 0.025), floor=0, role='fixture', owner='verandah/pavilion-lantern')
        k.node(k.cyl, MAT_BRASS_ANTIQUE, (vcx, vcy, H - 0.45), (0.009, 0.009, 0.44), floor=0, role='fixture', owner='verandah/pavilion-lantern')
        k.node(k.cyl, MAT_BRASS_ANTIQUE, (vcx, vcy, H - 0.67), (0.145, 0.145, 0.026), floor=0, role='fixture', owner='verandah/pavilion-lantern')
        k.node(k.cyl, 'cove_led_warm', (vcx, vcy, H - 0.78), (0.11, 0.11, 0.20), floor=0, role='cove', owner='verandah/pavilion-lantern')
        k.node(k.cyl, MAT_BRASS_ANTIQUE, (vcx, vcy, H - 0.89), (0.145, 0.145, 0.022), floor=0, role='fixture', owner='verandah/pavilion-lantern')
        k.light((vcx, vcy, H - 0.80), 16.0, '#ffe8c4', 'pendant')
    else:
        dl_x = (vx0_ft + 2.5, vx1_ft - 2.5) if not is_default_band else (26.5, 31.0)
        dl_y = (by0 + 2.8, by1 - 2.8) if not is_default_band else (15.0, 21.0)
        dl_pts = [local_m(x_f, y_f) for x_f in dl_x for y_f in dl_y]
        add_recessed_downlights(k, dl_pts, H - 0.20, floor=0, power=14.0, owner='verandah/downlights')

    # Luxury Central East Arrival Portal Canopy over outer Car Porch lip (replaces plain dark overhang!)
    if wheelchair_minimal_verandah or grand_aurelia_verandah:
        can_x0, can_y0, can_x1, can_y1 = box_m(47.0, by0 - 0.15, 50.0, by1 + 0.15)
        k.rect((can_x0, can_y0, H - 0.19, can_x1, can_y1, H + 0.01), 't12-whitewash', 0, 'fascia',
               'car_porch/arrival-canopy-fascia', 'car_porch')
        k.rect((can_x0 - 0.04, can_y0 - 0.04, H + 0.01, can_x1 + 0.04, can_y1 + 0.04, H + 0.06), MAT_SANDSTONE, 0, 'coping',
               'car_porch/arrival-canopy-coping', 'car_porch')
        # Warm Burma-teak slatted soffit underside + recessed downlights
        add_slatted_soffit(k, can_x0 + 0.10, can_y0 + 0.08, can_x1 - 0.10, can_y1 - 0.08, H - 0.195,
                           slat_run_axis='y', floor=0, owner='car_porch/arrival-soffit')
        can_dl_pts = [local_m(48.4, by0 + 2.5), local_m(48.4, 0.5 * (by0 + by1)), local_m(48.4, by1 - 2.5)]
        add_recessed_downlights(k, can_dl_pts, H - 0.185, floor=0, power=12.0, owner='car_porch/arrival-downlights')

    # 4 crisp bright-white colonnade columns along x=vx1_ft (whitewashed shoes/caps — ZERO black shoes!)
    col_ys = (12.45, 16.05, 20.00, 23.55) if is_default_band else (by0 + 0.45, by0 + 3.85, by1 - 3.85, by1 - 0.45)
    col_x_m = local_m(vx1_ft, 0.5 * (by0 + by1))[1]
    for ci, cy_ft in enumerate(col_ys):
        cx_m = local_m(vx1_ft, cy_ft)[0]
        k.rect((cx_m - 0.145, col_x_m - 0.145, 0.028, cx_m + 0.145, col_x_m + 0.145, 0.13), 't12-whitewash',
               0, 'post', f'verandah/col-{ci}-shoe', 'verandah')
        k.rect((cx_m - 0.125, col_x_m - 0.125, 0.13, cx_m + 0.125, col_x_m + 0.125, H - 0.30), 't12-whitewash',
               0, 'post', f'verandah/col-{ci}', 'verandah')
        k.rect((cx_m - 0.155, col_x_m - 0.155, H - 0.30, cx_m + 0.155, col_x_m + 0.155, H - 0.20), 't12-coping',
               0, 'post', f'verandah/col-{ci}-cap', 'verandah')
        k.obstacle(box(cx_m - 0.14, col_x_m - 0.14, cx_m + 0.14, col_x_m + 0.14), 0, f'verandah/col-{ci}')
        if ci in (0, 3):
            _add_heritage_wall_lantern(k, cx_m, col_x_m - 0.125, 2.08, 0.0, -1.0, 'verandah/lanterns', power=7.0)
    # Rolled woven bamboo chik blinds between outer columns
    chik_spans = ((12.90, 15.60), (20.45, 23.10)) if is_default_band else ((by0 + 0.90, by0 + 3.40), (by1 - 3.40, by1 - 0.90))
    for ya_ft, yb_ft in chik_spans:
        ya, yb = sorted((local_m(vx1_ft, ya_ft)[0], local_m(vx1_ft, yb_ft)[0]))
        k.rect((ya, col_x_m - 0.032, H - 0.44, yb, col_x_m + 0.032, H - 0.22), CANE, 0, 'blind', owner='verandah/chik')
        _beam_owned(k, (ya, col_x_m, H - 0.44), (yb, col_x_m, H - 0.44), 0.048, TEAK, 0, 'blind', 'verandah/chik')

    # Warm-cream limestone transition steps up from Car Porch (-0.220 m) to Central Verandah (+0.028 m)
    if is_default_band:
        vs0, vsy0, vs1, vsy1 = box_m(34.02, 12.80, 34.90, 16.45)
    else:
        vs0, vsy0, vs1, vsy1 = box_m(vx1_ft + 0.52, by0 + 0.60, vx1_ft + 1.40, by0 + 4.10)
    k.rect((vs0, vsy0, PORCH_Z, vs1, vsy1, -0.096), MAT_STEP_LIMESTONE, 0, 'step', 'verandah/porch-step', 'verandah')
    k.rect((vs0 + 0.05, vsy0 + 0.01, -0.114, vs1 - 0.05, vsy0 + 0.028, -0.099), 'cove_led_warm', 0, 'cove', owner='verandah')
    # Central Verandah East coping strip (keeps finishOptions step hook happy)
    k.rect((vs0, col_x_m - 0.06, -0.008, vs1, col_x_m + 0.06, 0.029), MAT_STEP_LIMESTONE, 0, 'step',
           'verandah/east-coping', 'verandah')

    if wheelchair_minimal_verandah:
        # Uncluttered wheelchair-friendly Raj Niwas Verandah (NO wheelchair prop modeled!):
        # - ONLY 1 hanging teak jhoola positioned neatly near the edge between Car Porch and Verandah
        # - ONLY 1 slatted-teak lounge chair tucked in SW corner (NO coffee table blocking the center!)
        # - 2 lively colorful glazed ceramic pots in corners
        # - Wide vacant sunlit Makrana lotus marble bay (x=24.5..32.5', y=14.2..20.4') directly outside Home ICU slider!
        add_jhoola(k, local_m(32.55, 21.95), 0.0, H - 0.22, floor=0, owner='verandah/jhoola')
        add_lounge_chair(k, local_m(24.8, 23.0), -math.pi * 0.72, floor=0, owner='verandah/chair-sw', z_offset=0.029)
        add_part2_terrace_pots(k, 0, 0.029, [
            ('verandah/pot-ne', 33.4, 14.3, 'vt-pot-cobalt', 'rose_bush', 0.34, '#d95370'),
            ('verandah/pot-sw', 23.4, 24.1, 'vt-pot-ochre', 'rose_bush', 0.34, '#f0a642'),
        ])
    elif grand_aurelia_verandah:
        # Grand, spacious, lively minimalist Central Raj Niwas Verandah (172+ sq ft):
        # - Wide open central lotus mosaic court (8' x 8' unobstructed walking heart!)
        # - 1 sculpted hanging teak-and-brass jhoola along the SE colonnade edge facing West
        # - 2 minimalist slatted-teak lounge chairs + 1 slim round marble tea table neatly composed on SW edge
        # - 1 carved Makrana-stone & hammered-brass lotus urli water-bowl on a low pedestal in the sunlit NE nook
        # - 3 vibrant glazed ceramic planters with blooming roses & lush foliage tucked cleanly into corners
        add_jhoola(k, local_m(vx1_ft - 1.85, by1 - 3.90), 0.0, H - 0.22, floor=0, owner='verandah/jhoola')
        chair_y = by1 - 1.90 if verandah_nw_notch_ft is not None else by1 - 2.20
        add_lounge_chair(k, local_m(vx0_ft + 2.00, chair_y), -math.pi * 0.62, floor=0, owner='verandah/chair-sw', z_offset=0.029)
        add_lounge_chair(k, local_m(vx0_ft + 7.80, chair_y), -math.pi * 0.38, floor=0, owner='verandah/chair-se', z_offset=0.029)
        add_coffee_table(k, local_m(vx0_ft + 4.90, chair_y), radius=0.28, floor=0, owner='verandah/tea-table', z_offset=0.029)
        # Carved Makrana stone & hammered antique-brass lotus urli water bowl
        if verandah_nw_notch_ft is not None:
            ux, uy = local_m(verandah_nw_notch_ft[2] + 1.45, verandah_nw_notch_ft[3] - 0.90)
            # Warm antique-brass wall lantern greeting guests on Pooja Mandir's South verandah face
            plx, ply = local_m(0.5 * (verandah_nw_notch_ft[0] + verandah_nw_notch_ft[2]), verandah_nw_notch_ft[3])
            _add_heritage_wall_lantern(k, plx - 0.062, ply, 2.06, -1.0, 0.0, 'verandah/pooja-lantern', power=6.5)
        else:
            ux, uy = local_m(vx0_ft + 1.25, by0 + 1.25)
        k.node(k.cyl, 't12-limestone', (ux, uy, 0.13), (0.28, 0.28, 0.20), floor=0, role='decor', name='verandah/urli-plinth', owner='verandah/urli')
        urli_prof = [(0, 0), (0.16, 0), (0.28, 0.05), (0.33, 0.14), (0.31, 0.17), (0.27, 0.15), (0.22, 0.07), (0, 0.06)]
        _lathe(k, (ux, uy, 0.23), urli_prof, MAT_BRASS_ANTIQUE, 0, 'decor', 28, 'verandah/urli')
        k.node(k.cyl, 't12_garden_celadon', (ux, uy, 0.345), (0.26, 0.26, 0.012), floor=0, role='detail', owner='verandah/urli')
        for pa in (0.0, 2.1, 4.2):
            k.node(k.sphere, ROSE, (ux + 0.11 * math.cos(pa), uy + 0.11 * math.sin(pa), 0.362), (0.036, 0.036, 0.020), floor=0, role='detail', owner='verandah/urli')
        k.obstacle(box(ux - 0.34, uy - 0.34, ux + 0.34, uy + 0.34), 0, 'verandah/urli')
        pot_nw_xy = (
            (verandah_nw_notch_ft[2] + 0.75, by0 + 1.45)
            if verandah_nw_notch_ft is not None
            else (vx0_ft + 3.10, by0 + 1.15)
        )
        add_part2_terrace_pots(k, 0, 0.029, [
            ('verandah/pot-nw', pot_nw_xy[0], pot_nw_xy[1], 't12_garden_celadon', 'croton', 0.33, None),
            ('verandah/pot-ne', vx1_ft - 0.85, by0 + 1.05, 'vt-pot-ochre', 'rose_bush', 0.34, '#f0a642'),
            ('verandah/pot-se', vx1_ft - 0.85, by1 - 0.80, 'vt-pot-cobalt', 'rose_bush', 0.34, '#d95370'),
        ])
    else:
        # Strictly minimal Raj Niwas Verandah seating: 1 hanging cushioned jhoola + 2 slatted-teak lounge chairs + ceramic pots
        add_jhoola(k, local_m(29.0, 21.85), math.pi / 2.0, H - 0.22, floor=0, owner='verandah/jhoola')
        add_lounge_chair(k, local_m(27.2, 14.35), -math.pi / 2.0 + 0.35, floor=0, owner='verandah/chair-n', z_offset=0.029)
        add_lounge_chair(k, local_m(31.2, 14.35), -math.pi / 2.0 - 0.35, floor=0, owner='verandah/chair-s', z_offset=0.029)
        add_coffee_table(k, local_m(29.2, 15.65), radius=0.34, floor=0, owner='verandah/coffee-table', z_offset=0.029)
        add_part2_terrace_pots(k, 0, 0.029, [
            ('verandah/pot-ne', 32.6, 13.0, 'vt-pot-cobalt', 'rose_bush', 0.34, '#d95370'),
            ('verandah/pot-se', 32.6, 22.9, 'vt-pot-ochre', 'croton', 0.32, None),
            ('verandah/pot-sw', 24.8, 22.9, 't12_garden_celadon', 'rose_bush', 0.32, '#f0a642'),
        ])

    # Grand paired vertical-fluted teak Main Double Doors centered on Verandah West wall
    md_y0, md_y1 = main_door_y
    md_s0, md_s1 = sorted((local_m(vx0_ft, md_y1)[0], local_m(vx0_ft, md_y0)[0]))
    md_y_wall = local_m(vx0_ft, 0.5 * (md_y0 + md_y1))[1]
    add_bp2_main_double_door(
        k, scene, 'main_double_doors',
        wall_axis='y', wall_coord=md_y_wall, span0=md_s0, span1=md_s1,
        height=2.38, ext_sign=-1.0, wall_thickness=0.12, floor=0,
    )

    # 4. Mandatory 5'0" NE Underground Water Tank / Borewell Court
    add_ne_water_tank_court(k, court_y1_ft=by0, tank_step_notch_ft=tank_step_notch_ft)

    # 5. East Gully Paving (3'0" utility gully south of Car Porch)
    esx0, esy0, esx1, esy1 = box_m(47.0, by1, 49.22, 40.0)
    k.poly_mesh(box(esx0, esy0, esx1, esy1).difference(box(*box_m(*east_gully_step_notch_ft))),
                0.001, 0.022, 'bp2-veranda-stone', 0, 'floor', 'east_setback/paving', 'east_setback')
    pad_ys = (25.8, 29.0, 32.2, 35.4, 38.2) if is_default_band else (by1 + 1.8, by1 + 4.8, by1 + 7.8, by1 + 10.8, 38.2)
    for s_idx, sy_ft in enumerate(pad_ys):
        st0, sty0, st1, sty1 = box_m(47.35, sy_ft - 0.72, 48.95, sy_ft + 0.72)
        k.rect((st0, sty0, 0.022, st1, sty1, 0.040), MAT_STEP_LIMESTONE, 0, 'finish', f'east_setback/step-pad-{s_idx}', 'east_setback')
    ess0, essy0, ess1, essy1 = box_m(*east_gully_step_notch_ft)
    k.rect((ess0, essy0, PORCH_Z, ess1, essy1, -0.099), MAT_STEP_LIMESTONE, 0, 'step', 'east_setback/porch-step', 'east_setback')

    # 5b. Optional Half-North Garden Gully (mid to West end) + Continuous West Garden Gully
    if nw_west_gullies is not None:
        ng_x1, ng_d, wg_w = nw_west_gullies
        # Continuous honed limestone paving across BOTH gullies
        ngx0, ngy0, ngx1, ngy1 = box_m(0.18, 0.18, ng_x1, ng_d)
        k.rect((ngx0, ngy0, 0.001, ngx1, ngy1, 0.022), 'bp2-veranda-stone', 0, 'floor', 'north_west_gully/paving', 'north_west_gully')
        wgx0, wgy0, wgx1, wgy1 = box_m(0.18, ng_d, wg_w, 39.85)
        k.rect((wgx0, wgy0, 0.001, wgx1, wgy1, 0.022), 'bp2-veranda-stone', 0, 'floor', 'west_gully/paving', 'west_gully')
        # Honed cream-limestone stepping pads along North-West gully & West gully
        for si, sx_ft in enumerate((3.6, 7.6, 11.6, 15.6, 19.6, 23.0)):
            if sx_ft + 1.0 < ng_x1:
                p0, py0, p1, py1 = box_m(sx_ft - 0.90, 0.85, sx_ft + 0.90, ng_d - 0.55)
                k.rect((p0, py0, 0.022, p1, py1, 0.040), MAT_STEP_LIMESTONE, 0, 'finish', f'north_west_gully/pad-{si}', 'north_west_gully')
        for si, sy_ft in enumerate((5.8, 9.8, 13.8, 17.8, 21.8, 25.8, 29.8, 33.8, 37.6)):
            p0, py0, p1, py1 = box_m(0.70, sy_ft - 0.90, wg_w - 0.45, sy_ft + 0.90)
            k.rect((p0, py0, 0.022, p1, py1, 0.040), MAT_STEP_LIMESTONE, 0, 'finish', f'west_gully/pad-{si}', 'west_gully')
        # Heritage-Modern diamond-floral sandstone jaali boundary wall along NW North Road frontage (y=0.20')
        _, nwb_y0, _, nwb_y1 = box_m(0.55, 0.20, ng_x1 - 0.15, 0.20)
        _add_heritage_boundary_bay(k, 'y', nwb_y0, nwb_y1, local_m(12.0, 0.20)[0], 'p2-boundary-nw-north', with_jaali=True)
        nwp_a, nwp_ya, nwp_b, nwp_yb = box_m(0.0, 0.0, 0.55, 0.55)
        _add_heritage_pier(k, nwp_a, nwp_ya, nwp_b + 0.022, nwp_yb, g, 1.50, 'p2-nw-corner-pier', with_lantern=True, lantern_power=5.5)
        # Clean low whitewashed West perimeter compound wall (x=0.14', y=0.55..39.9') + sandstone coping
        ww_x0, ww_y0, ww_x1, ww_y1 = box_m(0.0, 0.55, 0.24, 39.95)
        k.rect((ww_x0, ww_y0, g, ww_x1, ww_y1, 1.28), 't12-whitewash', -1, 'parapet', 'p2-boundary-west-wall', 'west_gully')
        k.rect((ww_x0 - 0.02, ww_y0 - 0.02, 1.28, ww_x1 + 0.02, ww_y1 + 0.02, 1.33), MAT_SANDSTONE, -1, 'coping', 'p2-boundary-west-coping', 'west_gully')
        # Low South closure dwarf wall capping the SW end of West Gully (x=0..3.0', y=39.85')
        sw_x0, sw_y0, sw_x1, sw_y1 = box_m(0.0, 39.76, wg_w, 40.0)
        k.rect((sw_x0, sw_y0, g, sw_x1, sw_y1, 1.28), 't12-whitewash', -1, 'parapet', 'p2-boundary-sw-gully', 'west_gully')
        k.rect((sw_x0 - 0.02, sw_y0 - 0.02, 1.28, sw_x1 + 0.02, sw_y1 + 0.02, 1.33), MAT_SANDSTONE, -1, 'coping', 'p2-boundary-sw-gully-coping', 'west_gully')
        # Compact glazed ceramic planters tucked strictly clear of walls/windows in NW & West gullies
        add_part2_terrace_pots(k, 0, 0.022, [
            ('north_west_gully/pot-w', 1.45, 1.45, 'vt-pot-cobalt', 'rose_bush', 0.33, '#d95370'),
            ('north_west_gully/pot-mid', 14.5, 1.35, 't12_garden_celadon', 'croton', 0.30, None),
            ('north_west_gully/pot-e', 23.6, 1.35, 'vt-pot-ochre', 'rose_bush', 0.33, '#f0a642'),
            ('west_gully/pot-mid', 1.45, 22.0, 't12_garden_clay', 'croton', 0.30, None),
            ('west_gully/pot-sw', 1.45, 38.4, 'vt-pot-cobalt', 'rose_bush', 0.33, '#d95370'),
        ])

    # 6. Subtle Heritage-Modern diamond-floral sandstone jaali boundary walls + piers (ZERO dark shoes / ZERO golden squares!)
    def _pier(ident: str, x0_ft: float, y0_ft: float, x1_ft: float, y1_ft: float, z_top: float = 1.48):
        pxa, pya, pxb, pyb = box_m(x0_ft, y0_ft, x1_ft, y1_ft)
        if pya < 0.05:
            pya -= 0.022
        if pxb > W_m - 0.05:
            pxb += 0.022
        _add_heritage_pier(k, pxa, pya, pxb, pyb, g, z_top, ident, with_lantern=True, lantern_power=5.5)

    # NE Water Tank Court perimeter (North & East jaali bays)
    _, ne_ny0, _, ne_ny1 = box_m(45.20, 0.20, 49.55, 0.20)
    _add_heritage_boundary_bay(k, 'y', ne_ny0, ne_ny1, local_m(47.0, 0.20)[0], 'p2-boundary-ne-north', with_jaali=True)
    ne_ex0, _, ne_ex1, _ = box_m(49.80, 0.55, 49.80, north_pier_y[0])
    _add_heritage_boundary_bay(k, 'x', ne_ex0, ne_ex1, 0.06, 'p2-boundary-ne-east', with_jaali=True)
    # East compound wall south of Central East Sliding Vehicle Gate
    es_a, _, es_b, _ = box_m(49.80, south_pier_y[1] + 0.05, 49.80, 39.75)
    _add_heritage_boundary_bay(k, 'x', es_a, es_b, 0.06, 'p2-boundary-east-south', with_jaali=True)

    _pier('p2-ne-corner-pier', 49.45, 0.0, 50.0, 0.55, z_top=1.50)
    _pier('p2-east-north-pier', 49.50, north_pier_y[0], 50.0, north_pier_y[1], z_top=1.50)
    _pier('p2-east-mid-pier', 49.50, mid_pier_y[0], 50.0, mid_pier_y[1], z_top=1.50)
    _pier('p2-east-south-pier', 49.54, south_pier_y[0], 50.0, south_pier_y[1], z_top=1.50)

    # 7. East Pedestrian Arrival Gate + Warm-Cream Limestone Steps
    eg_x0, _, eg_x1, _ = box_m(49.62, ped_gate_y[0], 49.92, ped_gate_y[1])
    eg_z0, eg_z1 = PORCH_Z + 0.030, 1.320
    eg_leaf_ids = _build_heritage_gate_leaf(
        k, 'x', eg_x0 + 0.02, eg_x1 - 0.02, 0.085, eg_z0, eg_z1,
        'east-walk-gate-leaf-0', 'east-walk-gate-leaf-0', with_pull=True,
    )
    k.rect((eg_x0, -0.92, g, eg_x1, -0.60, -0.465), MAT_STEP_LIMESTONE, -1, 'step', 'east-arrival-step-1', 'east-pedestrian-gate')
    k.rect((eg_x0, -0.60, g, eg_x1, -0.28, -0.342), MAT_STEP_LIMESTONE, -1, 'step', 'east-arrival-step-2', 'east-pedestrian-gate')
    k.rect((eg_x0, -0.28, g, eg_x1, 0.0, PORCH_Z), MAT_STEP_LIMESTONE, -1, 'step', 'east-arrival-step-3', 'east-pedestrian-gate')

    # 8. East Sliding Car Gate + Sloped Warm Limestone Ramp + Kerbs
    esg_x0, _, esg_x1, _ = box_m(49.30, car_gate_y[0], 49.55, car_gate_y[1])
    esg_z0, esg_z1 = PORCH_Z + 0.025, 1.320
    trk_x0, _, trk_x1, _ = box_m(49.30, car_gate_y[0], 49.55, car_gate_y[1] + 8.65)
    k.rect((trk_x0, 0.154, PORCH_Z, trk_x1, 0.206, PORCH_Z + 0.020), MAT_RAMP_KERB, 0, 'detail',
           'east-sliding-car-gate-track', 'east-sliding-car-gate')
    esg_leaf_ids = _build_heritage_gate_leaf(
        k, 'x', esg_x0, esg_x1, 0.180, esg_z0, esg_z1,
        'east-sliding-car-gate', 'east-sliding-car-gate-leaf', with_pull=False,
    )
    _build_sloped_ramp_mesh(
        k,
        [(esg_x0, 0.14, PORCH_Z), (esg_x1, 0.14, PORCH_Z), (esg_x1, -1.28, g + 0.015), (esg_x0, -1.28, g + 0.015)],
        'east-vehicle-ramp', 'east-sliding-car-gate',
    )
    k.nodes[-1]['material'] = FLAGSTONE
    _add_sloped_kerb(
        k,
        [(esg_x0 - 0.10, 0.14, PORCH_Z + 0.04), (esg_x0, 0.14, PORCH_Z + 0.04),
         (esg_x0, -1.28, g + 0.035), (esg_x0 - 0.10, -1.28, g + 0.035)],
        g + 0.015, MAT_RAMP_KERB, 'p2-east-ramp-kerb-s', 'p2-heritage/ramp-kerbs',
    )
    _add_sloped_kerb(
        k,
        [(esg_x1, 0.14, PORCH_Z + 0.04), (esg_x1 + 0.10, 0.14, PORCH_Z + 0.04),
         (esg_x1 + 0.10, -1.28, g + 0.035), (esg_x1, -1.28, g + 0.035)],
        g + 0.015, MAT_RAMP_KERB, 'p2-east-ramp-kerb-n', 'p2-heritage/ramp-kerbs',
    )

    scene['gate_model'] = [
        {
            'id': 'east-walk-gate',
            'label': 'East pedestrian gate',
            'kind': 'gate',
            'floor': 0,
            'start': [round(eg_x0, 3), 0.085, round(eg_z0, 3)],
            'axis': [1, 0, 0],
            'base': round(eg_z0, 3),
            'sill': 0,
            'width': round(eg_x1 - eg_x0, 3),
            'height': round(eg_z1 - eg_z0, 3),
            'initial': 0,
            'parts': [{'ids': eg_leaf_ids, 'pivot': [round(eg_x0 + 0.04, 3), 0.085, round(eg_z0, 3)], 'angle': math.pi / 2}],
        },
        {
            'id': 'east-sliding-car-gate',
            'label': 'East sliding car gate',
            'kind': 'gate',
            'floor': 0,
            'start': [round(esg_x0, 3), 0.180, round(esg_z0, 3)],
            'axis': [1, 0, 0],
            'base': round(esg_z0, 3),
            'sill': 0,
            'width': round(esg_x1 - esg_x0, 3),
            'height': round(esg_z1 - esg_z0, 3),
            'initial': 0,
            'parts': [{'ids': esg_leaf_ids, 'slide': [round(-(esg_x1 - esg_x0 + 0.12), 3), 0, 0]}],
        },
    ]

    # Low sculpted sandstone & brass nameplate beside East Pedestrian Gate
    cx, y_face, cz = 0.5 * (eg_x0 + eg_x1) + 0.45, -0.048, 0.96
    k.rb((cx, y_face - 0.012, cz), (0.30, 0.022, 0.20), MAT_SANDSTONE_DEEP, role='detail', owner='p2-nameplate')
    k.rb((cx, y_face - 0.024, cz), (0.26, 0.010, 0.16), MAT_SANDSTONE, role='detail', owner='p2-nameplate')
