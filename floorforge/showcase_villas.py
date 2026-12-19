"""Deterministic baker for real FloorForge / MyVerandah showcase villas inside Bungalow Lake City.

Extracts authentic exterior, verandah, balcony, terrace, pergola, glazing, courtyard-pool,
and each house's OWN separate compound boundary wall & gate-pier geometry directly from
the four user-approved real flagship house projects:
  1. grand-40x60-duplex          — The Grand 40x60 Limestone Villa (40x60 ft, Ivory Limestone & Teak)
  2. coastal-mediterranean-villa — Villa Azure Coastal (50x80 ft, Mediterranean White & Cobalt Pool Villa)
  3. villa-aurelia               — Villa Aurelia (40x50 ft G+2, Lake City 4-sided luxury garden villa)
  4. bungalow-part-2             — Bungalow Part 2 (Heritage G+1 Verandah Bungalow & Compound Estate)

Each showcase villa stores:
  - Base house mesh (`buckets`, `collider`) WITHOUT compound boundary walls -> used cleanly on
    center-row placements (`ownBoundary: False`) to maintain the cozy boundary-free lake heart.
  - Separate authentic compound boundary pack (`boundary`: `buckets`, `collider`, `wallPlanters`,
    `gateOpenings`, `bounds`) in the exact same local coordinate frame -> mounted on outside-row
    and newly added lakeside placements (`ownBoundary: True`) so every outside/new house displays
    its own crisp compound wall, piers, cap lamps, railing slats, plaques, and hanging flower
    planters with wide-open walk-in gate entrances.

Geometry is quantized (Uint16 positions at ~0.3 mm precision, Int8 normals, Uint8 calibrated linear
dielectric RGB, Uint16/Uint32 indices) and zlib-compressed into a compact self-contained payload
embedded in scene['lakeCityWorld']['showcaseVillas'] (and cached under
examples/gallery/bungalow-lake-city/assets/villas/showcase-villas.json).
"""
from __future__ import annotations

import base64
import gzip
import json
import math
import zlib
from collections import defaultdict
from pathlib import Path
from typing import Any

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
MYVERANDAH_SAMPLES = ROOT.parent / 'business_3dfloorplan_myverandah' / 'samples_dist'
LOCAL_GALLERY = ROOT / 'examples' / 'gallery'
CACHE_PATH = LOCAL_GALLERY / 'bungalow-lake-city' / 'assets' / 'villas' / 'showcase-villas.json'
INTERIOR_CACHE_DIR = LOCAL_GALLERY / 'bungalow-lake-city' / 'assets' / 'villas' / 'interiors'

SHOWCASE_SOURCES: dict[str, dict[str, Any]] = {
    'grand-40x60-duplex': {
        'title': 'The Grand 40×60 Limestone Villa',
        'subtitle': '40×60 ft · G+1 · Ivory Limestone & Teak Villa',
        'paths': [
            MYVERANDAH_SAMPLES / 'grand-40x60-duplex' / 'scene.json.gz',
            LOCAL_GALLERY / 'grand-40x60-duplex' / 'scene.json',
        ],
        'strip_owners_exact': {
            'main-road', 'main-road-footpath', 'site-lawn', 'roof-tank',
            'driveway-ramp', 'front-flower-bed', 'garden-pot-row', 'garden-stepping-stones',
        },
        'strip_owner_prefixes': (
            'parked-car', 'gate-', 'stair-g-stair-', 'stair-f1-stair-',
        ),
        'drop_front_fixtures_y': -5.0,
        'clip_xy_pad': (2.5, 5.2, 2.5, 2.5),
    },
    'coastal-mediterranean-villa': {
        'title': 'Villa Azure Coastal',
        'subtitle': '50×80 ft · G+1 · Mediterranean White & Cobalt Courtyard Pool Villa',
        'paths': [
            MYVERANDAH_SAMPLES / 'coastal-mediterranean-villa' / 'scene.json.gz',
            LOCAL_GALLERY / 'coastal-mediterranean-villa' / 'scene.json',
        ],
        'strip_owners_exact': {
            'main-road', 'main-road-footpath', 'site-lawn', 'roof-tank',
            'driveway-ramp', 'front-flower-bed', 'garden-pot-row', 'garden-stepping-stones',
        },
        'strip_owner_prefixes': (
            'parked-car', 'gate-', 'stair-g-stair-', 'stair-f1-stair-',
        ),
        'drop_front_fixtures_y': -5.5,
        'clip_xy_pad': (2.5, 5.8, 2.5, 3.2),
    },
    'villa-aurelia': {
        'title': 'Villa Aurelia',
        'subtitle': '40×50 ft · G+2 · Luxury 4-Sided Garden Villa',
        'paths': [
            LOCAL_GALLERY / 'villa-aurelia' / 'scene.json',
        ],
        'strip_owners_exact': {
            'north-vehicle-ramp', 'east-vehicle-ramp',
            'parked-car', 'object-00000', 'u_open_to_below', 'roof-tank',
        },
        'strip_owner_prefixes': (
            'parked-car', 'va_colony', 'colony-',
            'va-road', 'va-footpath', 'va-ramp', 'va-curb',
            'stair-0', 'stair-1',
        ),
        'strip_interior_room_prefixes': (
            'u_dressing', 'dressing', 'bath', 'wc', 'pooja', 'kitchen',
        ),
        'drop_front_fixtures_y': -1.2,
        'clip_xy_pad': (1.5, 1.5, 1.5, 1.5),
    },
    'bungalow-part-2': {
        'title': 'Bungalow Part 2',
        'subtitle': 'Heritage G+1 Verandah Bungalow & Compound Estate',
        'paths': [
            LOCAL_GALLERY / 'bungalow-part-2' / 'scene.json',
            MYVERANDAH_SAMPLES / 'bungalow-part-2' / 'scene.json.gz',
        ],
        'strip_owners_exact': {
            'parked-car', 'exterior-vehicle-gate', 'exterior-pedestrian-gate',
            'front-lawn', 'rear-lawn', 'west-lawn', 'west-rose-fence',
            'heritage-water-tank', 'heritage-side-canopy', 'roof-tank', 'tulsi',
            'front-border-bed', 'rose-bed', 'east-lily-bed', 'east-walk',
            'site-drive', 'site-drive-band', 'site-entry-path',
            'site-front-walk', 'site-front-walk-band', 'site-front-walk-part-1',
            'object-00001', 'object-00002', 'object-00003',
            'object-03478', 'object-03479', 'object-03480', 'object-03481',
            'object-03482', 'object-03483', 'object-03484', 'object-03485',
            'object-03486', 'object-03487', 'object-03488', 'object-03489',
            'object-03490', 'object-03491',
        },
        'strip_owner_prefixes': (
            'parked-car', 'exterior-vehicle-gate', 'exterior-pedestrian-gate',
            'grand-stair-', 'site-facade-bed', 'heritage-cooler-',
            'heritage-boundary', 'heritage-pillar-', 'heritage-name-plate', 'heritage-gate-sill',
        ),
        'drop_front_fixtures_y': -3.2,
        'clip_xy_pad': (2.2, 2.8, 1.5, 2.2),
        'compact_joinery': True,
        'strip_outdoor_furniture': True,
    },
}

_BOUNDARY_OWNER_PREFIXES = (
    'front-wall-', 'left-wall', 'right-wall', 'rear-wall',
    'bnd-box-', 'letterbox-pier',
    'va-boundary-', 'va-pier-', 'va-east-gate-pier',
    'va_garden_e_wall_', 'va_garden_n_alley_', 'va_garden_n_ver_',
)

_BOUNDARY_COURT_OWNERS = {
    'driveway', 'driveway-bay', 'walkway',
}

_GATE_LEAF_OWNERS = {
    'gate-pedestrian-front', 'gate-vehicle-front',
    'east-vehicle-gate', 'north-vehicle-gate', 'ne-pedestrian-gate',
    'exterior-pedestrian-gate', 'exterior-vehicle-gate',
}


def _is_boundary_owner(owner: str) -> bool:
    ow = (owner or '').lower()
    return ow in _BOUNDARY_COURT_OWNERS or any(ow.startswith(p) for p in _BOUNDARY_OWNER_PREFIXES)


def _is_boundary_wall_solid(owner: str, role: str) -> bool:
    ow = (owner or '').lower()
    if not _is_boundary_owner(ow):
        return False
    if ow in _BOUNDARY_COURT_OWNERS or ow.startswith(('bnd-box-', 'va-east-gate-pier', 'va_garden_')):
        return False
    return role in ('site', 'wall', 'fence')


_STRIP_ROLES = {
    'vehicle', 'terrain', 'gate', 'fence', 'site', 'lawn',
    'plant-proxy', 'screen-wire', 'downlight', 'cove', 'skirting',
    'art', 'mirror', 'rug', 'curtain', 'furniture', 'drain', 'pipe',
    'ceiling-feature', 'wall-panel', 'stair-rail',
}

_INTERIOR_NEVER_ROLES = {
    'vehicle', 'terrain', 'gate', 'fence', 'site', 'lawn',
    'plant-proxy', 'screen-wire', 'drain', 'pipe', 'outdoor-furniture',
}

_COLLIDER_ROLES = {
    'wall', 'floor', 'slab', 'finish', 'plinth', 'porch', 'step', 'stair',
    'roof', 'terrace', 'parapet', 'railing', 'coping', 'guard',
    'column', 'pillar', 'post', 'balustrade', 'window', 'glazing', 'glass',
}

_INTERIOR_KEEP_STAIR_PREFIXES = ('stair-g-stair', 'stair-f1-stair', 'stair-0', 'stair-1', 'grand-stair-')

_KEEP_WALL_PANEL_OWNERS = (
    'arrival-porch', 'facade', 'porch', 'exterior', 'balcony',
    'terrace', 'verandah', 'veranda',
)

_SKIP_INTERIOR_SUBSTR = (
    'wardrobe', 'bed-', 'furn-', 'kitchen', 'counter', 'toilet', 'bath', 'wc',
    'shower', 'basin', 'sink', 'fridge', 'sofa', 'dining', 'tv', 'console',
    'cabinet', 'shelf', 'desk', 'study', 'dresser', 'dressing', 'closet', 'mattress',
    'pillow', 'appliance', 'stove', 'hob', 'chimney-hood', 'vanity', 'commode',
    'icu', 'caregiver', 'pooja', 'mandap', 'mandir', 'chandelier', 'fan',
    'bed_', 'master_bedroom', 'guest_bedroom', 'medium_bedroom', 'drawing_room/',
    'living_hall/', 'dining_hall/', 'kitchen/', 'u_dressing', 'interior-',
)

_KEEP_EXTERIOR_SUBSTR = (
    'arrival', 'porch', 'veranda', 'verandah', 'facade', 'balcony', 'terrace',
    'pergola', 'pool', 'courtyard', 'court-g', 'resort', 'plinth', 'roof',
    'parapet', 'coping', 'canopy', 'sconce', 'window', 'slider', 'shutter', 'hood',
    'sill', 'step', 'stair', 'deck', 'slab', 'entry', 'portico', 'sky-gallery',
    'g-care-court', 'g-care-lawn', 'garden', 'front-tiled', 'walkway', 'flower',
    'headhouse', 'louver', 'screen', 'railing', 'balustrade',
)

BUCKET_NAMES = (
    'stucco', 'limestone', 'plinth', 'dryStone', 'teak', 'roofSlate', 'roofClay',
    'bronze', 'brass', 'glassDay', 'winWarm', 'railGlass', 'poolWater',
    'cobalt', 'fabric', 'paver', 'jaisalmer', 'lampGlow',
)

_BOX_V = np.array([
    [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
    [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1],
], dtype=np.float64)
_BOX_F = np.array([
    [0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7],
    [0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6],
    [1, 2, 6], [1, 6, 5], [3, 0, 4], [3, 4, 7],
], dtype=np.int32)


def _hex_to_srgb_rgb(h: str) -> tuple[float, float, float]:
    s = (h or '#d8d2c6').strip().lstrip('#')
    if len(s) == 3:
        s = ''.join(c * 2 for c in s)
    if len(s) != 6:
        return (0.85, 0.82, 0.78)
    try:
        return (int(s[0:2], 16) / 255.0, int(s[2:4], 16) / 255.0, int(s[4:6], 16) / 255.0)
    except ValueError:
        return (0.85, 0.82, 0.78)


def _srgb_to_lin(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _calibrate_rgb_u8(hex_col: str, is_metal: bool = False, is_emissive: bool = False) -> tuple[int, int, int]:
    sr, sg, sb = _hex_to_srgb_rgb(hex_col)
    r, g, b = _srgb_to_lin(sr), _srgb_to_lin(sg), _srgb_to_lin(sb)
    if not is_metal and not is_emissive:
        y = 0.2126 * r + 0.7152 * g + 0.0722 * b
        if y < 1e-6:
            r = g = b = 0.04
        elif y < 0.036:
            sc = 0.036 / y
            r, g, b = r * sc, g * sc, b * sc
        elif y > 0.80:
            sc = 0.80 / y
            r, g, b = r * sc, g * sc, b * sc
        hi = max(r, g, b)
        if hi > 0.96:
            yn = 0.2126 * r + 0.7152 * g + 0.0722 * b
            t = max(0.0, min(1.0, (0.96 - yn) / max(1e-5, hi - yn)))
            r = yn + (r - yn) * t
            g = yn + (g - yn) * t
            b = yn + (b - yn) * t
    return (
        max(0, min(255, round(r * 255.0))),
        max(0, min(255, round(g * 255.0))),
        max(0, min(255, round(b * 255.0))),
    )


def _rot_matrix(rx: float, ry: float, rz: float) -> np.ndarray:
    cx, sx = math.cos(rx), math.sin(rx)
    cy, sy = math.cos(ry), math.sin(ry)
    cz, sz = math.cos(rz), math.sin(rz)
    Rx = np.array([[1.0, 0.0, 0.0], [0.0, cx, -sx], [0.0, sx, cx]])
    Ry = np.array([[cy, 0.0, sy], [0.0, 1.0, 0.0], [-sy, 0.0, cy]])
    Rz = np.array([[cz, -sz, 0.0], [sz, cz, 0.0], [0.0, 0.0, 1.0]])
    return Rz @ Ry @ Rx


def _map_material_bucket(mat_name: str, mat_def: dict[str, Any], role: str, owner: str) -> tuple[str, tuple[int, int, int]]:
    mn = (mat_name or '').lower()
    kind = str(mat_def.get('kind') or mat_def.get('texture') or '').lower()
    alpha = float(mat_def.get('alpha', 1.0) or 1.0)
    emission = float(mat_def.get('emission', 0.0) or 0.0)
    metallic = float(mat_def.get('metallic', 0.0) or 0.0)
    col = str(mat_def.get('color') or '#dfd9ce')
    ow = (owner or '').lower()

    if emission > 0.05 or role == 'light-glow' or any(k in mn for k in ('lamp', 'globe', 'warm-light', 'led', 'opal')):
        return 'lampGlow', _calibrate_rgb_u8('#ffe8b6', is_emissive=True)

    if ('water' in mn and 'tank' not in mn) or 'pool_tile' in mn or ('pool' in ow and ('water' in mn or 'tile' in mn)):
        if 'water' in mn and 'tank' not in mn:
            return 'poolWater', _calibrate_rgb_u8('#16a0bc')
        return 'cobalt', _calibrate_rgb_u8('#20749c')

    if 'cobalt' in mn or 'cerulean' in mn or 'azure' in mn or 'shutter_cobalt' in mn:
        return 'cobalt', _calibrate_rgb_u8(col)

    if alpha < 0.92 or role in ('glazing', 'glass', 'pergola-glass') or 'glass' in mn:
        if 'rail' in mn or role in ('railing', 'pergola-glass') or 'canopy-glass' in mn or 'balustrade' in ow or ('terrace' in ow and role == 'railing'):
            return 'railGlass', _calibrate_rgb_u8('#a9c6cc')
        if 'blackglass' in mn or 'tint' in mn:
            return 'glassDay', _calibrate_rgb_u8('#2c3c48')
        is_warm = (sum(ord(ch) for ch in ow) & 1) == 0 and role in ('window', 'glazing', 'glass')
        return ('winWarm' if is_warm else 'glassDay'), _calibrate_rgb_u8('#ffd48e' if is_warm else '#7090a4')

    if metallic >= 0.55 or any(k in mn for k in ('brass', 'gold', 'champagne')):
        if any(k in mn for k in ('brass', 'gold', 'champagne')):
            return 'brass', _calibrate_rgb_u8(col, is_metal=True)
        return 'bronze', _calibrate_rgb_u8(col, is_metal=True)

    if kind in ('metal', 'brushed') or any(k in mn for k in ('bronze', 'charcoal', 'frame', 'iron', 'steel', 'aluminum', 'aluminium')):
        return 'bronze', _calibrate_rgb_u8(col, is_metal=metallic >= 0.35)

    if kind in ('wood', 'woodfloor', 'deck', 'chick') or any(k in mn for k in ('teak', 'wood', 'oak', 'timber', 'walnut', 'rosewood', 'cedar', 'soffit', 'chick', 'cane')):
        return 'teak', _calibrate_rgb_u8(col)

    if kind == 'hexpaver' or 'terracotta' in mn or 'brick' in mn or 'clay' in mn or 'pot' in mn:
        if role in ('roof', 'canopy'):
            return 'roofClay', _calibrate_rgb_u8(col)
        return 'paver', _calibrate_rgb_u8(col)

    if any(k in mn for k in ('jaisalmer', 'jodhpur', 'honey', 'sandstone', 'ochre')):
        return 'jaisalmer', _calibrate_rgb_u8(col)

    if kind == 'stoneclad' or any(k in mn for k in ('slate', 'basalt', 'cladding', 'granite', 'dark-stone')):
        if role == 'plinth' or 'plinth' in mn:
            return 'plinth', _calibrate_rgb_u8(col)
        if role == 'roof':
            return 'roofSlate', _calibrate_rgb_u8(col)
        return 'dryStone', _calibrate_rgb_u8(col)

    if role == 'plinth' or 'plinth' in mn:
        return 'plinth', _calibrate_rgb_u8(col)

    if kind in ('fabric', 'rug', 'leather') or any(k in mn for k in ('linen', 'fabric', 'cushion', 'velvet', 'cloth', 'cotton')):
        return 'fabric', _calibrate_rgb_u8(col)

    if kind in ('stone', 'tile', 'paver', 'marble', 'terrazzo', 'concrete') or any(k in mn for k in ('stone', 'travertine', 'limestone', 'marble', 'flagstone', 'coping', 'step', 'cobble', 'tile', 'slab', 'concrete')):
        return 'limestone', _calibrate_rgb_u8(col)

    if role == 'roof':
        return 'limestone', _calibrate_rgb_u8(col)

    return 'stucco', _calibrate_rgb_u8(col)


def _is_exterior_aperture(role: str, owner: str) -> bool:
    if role in ('cove', 'curtain', 'furniture', 'fixture', 'decor'):
        return False
    return (
        role in ('window', 'glazing', 'glass', 'sill', 'window-surround', 'window-hood', 'shutter', 'jaali')
        or 'window' in owner
        or 'slider' in owner
    )


def _is_walkable_opening_glass(role: str, owner: str) -> bool:
    if role not in ('glass', 'glazing'):
        return False
    ow = owner.lower()
    if 'window' in ow:
        return False
    return any(k in ow for k in ('slider', 'terrace', 'balcony-door', 'veranda'))


def _build_door_open_transforms(
    sc: dict[str, Any],
) -> tuple[dict[str, tuple[np.ndarray, float]], dict[str, np.ndarray], set[str]]:
    swing_map: dict[str, tuple[np.ndarray, float]] = {}
    slide_map: dict[str, np.ndarray] = {}
    omit_ids: set[str] = set()
    dm = sc.get('door_motion') or {}
    if not isinstance(dm, dict):
        return swing_map, slide_map, omit_ids

    for dv in dm.values():
        if not isinstance(dv, dict):
            continue
        kind = (dv.get('kind') or '').lower()
        if kind == 'slide' and dv.get('axis') and dv.get('travel'):
            axis = np.asarray(dv['axis'], dtype=np.float64)
            delta = axis * float(dv['travel'])
            for nid in dv.get('node_ids') or dv.get('ids') or []:
                slide_map[str(nid)] = delta
            continue
        if dv.get('parts') and isinstance(dv['parts'], list):
            for part in dv['parts']:
                if isinstance(part, dict):
                    for nid in part.get('ids') or part.get('node_ids') or []:
                        omit_ids.add(str(nid))
            continue
        if dv.get('layers') and isinstance(dv['layers'], list):
            for layer in dv['layers']:
                if not isinstance(layer, dict):
                    continue
                piv = layer.get('pivot')
                ang = layer.get('angle', layer.get('open_angle_rad'))
                ids = layer.get('ids') or layer.get('node_ids') or []
                if piv is not None and ang is not None:
                    p_arr = np.asarray(piv, dtype=np.float64)
                    for nid in ids:
                        swing_map[str(nid)] = (p_arr, float(ang))
                else:
                    for nid in ids:
                        omit_ids.add(str(nid))
            continue
        piv = dv.get('pivot')
        ang = dv.get('open_angle_rad', dv.get('angle'))
        ids = dv.get('node_ids') or dv.get('ids') or []
        if piv is not None and ang is not None and ids:
            p_arr = np.asarray(piv, dtype=np.float64)
            for nid in ids:
                swing_map[str(nid)] = (p_arr, float(ang))

    return swing_map, slide_map, omit_ids


def _should_keep_boundary_node(node: dict[str, Any], cfg: dict[str, Any]) -> bool:
    """Keep ONLY authentic compound boundary walls, piers, railing slats, plaques & planter troughs."""
    role = (node.get('role') or '').lower()
    owner = (node.get('owner') or '').lower()
    mat = (node.get('material') or '').lower()

    if owner in _GATE_LEAF_OWNERS:
        return False
    if not _is_boundary_owner(owner):
        return False
    if any(k in mat for k in ('asphalt', 'colony-road', 'car-', 'honda-', 'insect-mesh', 'shade-net', 'murram', 'vine_', 'hb-net', 'hb-wire-mesh', 'soil', 'grass', 'lawn')):
        return False
    if owner in _BOUNDARY_COURT_OWNERS:
        return role == 'court' and owner not in cfg['strip_owners_exact']
    if owner.startswith('va_garden_'):
        # Keep only the rigid chalk/clay planter trough meshes; foliage/flowers are rendered via B.bloom wallPlanters!
        return ('chalk' in mat or 'clay' in mat) and role == 'landscape'
    return role in ('site', 'wall', 'fence', 'coping', 'detail', 'fixture', 'landscape')


def _should_keep_interior_node(
    node: dict[str, Any],
    cfg: dict[str, Any],
    mat_def: dict[str, Any],
    footprint_bounds: tuple[float, float, float, float],
) -> bool:
    role = (node.get('role') or '').lower()
    owner = (node.get('owner') or '').lower()
    mat = (node.get('material') or '').lower()
    pos = node.get('position') or [0.0, 0.0, 0.0]

    if role in _INTERIOR_NEVER_ROLES:
        return False
    if owner in _GATE_LEAF_OWNERS or _is_boundary_owner(owner):
        return False
    if owner in cfg['strip_owners_exact']:
        return False
    is_stair_owner = any(owner.startswith(p) for p in _INTERIOR_KEEP_STAIR_PREFIXES)
    if not is_stair_owner and any(owner.startswith(p) for p in cfg['strip_owner_prefixes']):
        return False
    if owner.startswith('va_garden_'):
        return False
    if any(k in mat for k in ('asphalt', 'colony-road', 'car-', 'honda-', 'insect-mesh', 'shade-net', 'murram', 'vine_', 'water_tank', 'hb-net', 'hb-wire-mesh', 'hb-tank')):
        return False
    if mat in ('soil', 'grass', 'lawn') and role in ('landscape', 'site', 'lawn', 'court'):
        return False
    if role == 'planter' and owner.startswith('object-'):
        return False

    fx0, fy0, fx1, fy1 = footprint_bounds
    px0, py0, px1, py1 = cfg['clip_xy_pad']
    if pos[0] < fx0 - px0 or pos[0] > fx1 + px1 or pos[1] < fy0 - py0 or pos[1] > fy1 + py1:
        return False
    if role in ('fixture', 'detail', 'light-glow', 'landscape') and pos[1] < cfg['drop_front_fixtures_y']:
        if not any(k in owner for k in ('arrival', 'step', 'porch', 'veranda')):
            return False
    return True


def _should_keep_node(node: dict[str, Any], cfg: dict[str, Any], mat_def: dict[str, Any], footprint_bounds: tuple[float, float, float, float]) -> bool:
    """Keep pure house exterior shell (boundary walls are handled separately in _should_keep_boundary_node)."""
    role = (node.get('role') or '').lower()
    owner = (node.get('owner') or '').lower()
    mat = (node.get('material') or '').lower()
    pos = node.get('position') or [0.0, 0.0, 0.0]

    if owner in _GATE_LEAF_OWNERS:
        return False
    if _is_boundary_owner(owner):
        return False
    if owner.startswith('va_garden_'):
        return False
    if owner in cfg['strip_owners_exact']:
        return False
    if any(owner.startswith(p) for p in cfg['strip_owner_prefixes']):
        return False
    if any(k in mat for k in ('asphalt', 'colony-road', 'car-', 'honda-', 'insect-mesh', 'shade-net', 'murram', 'vine_', 'water_tank', 'hb-net', 'hb-wire-mesh', 'hb-tank', 'hb-bamboo', 'hb-hose', 'hb-plastic', 'hb-limewash')):
        return False
    if cfg.get('strip_outdoor_furniture') and role == 'outdoor-furniture':
        return False
    if role == 'planter' and owner.startswith('object-'):
        return False

    is_ext_ap = _is_exterior_aperture(role, owner)
    if not is_ext_ap and any(owner.startswith(p) for p in cfg.get('strip_interior_room_prefixes', ())):
        return False
    if role == 'wall-panel':
        if not any(k in owner for k in _KEEP_WALL_PANEL_OWNERS):
            return False
    elif role == 'furniture':
        if 'jhoola' not in owner and 'swing' not in owner:
            return False
    elif role in _STRIP_ROLES:
        return False

    fx0, fy0, fx1, fy1 = footprint_bounds
    px0, py0, px1, py1 = cfg['clip_xy_pad']
    if pos[0] < fx0 - px0 or pos[0] > fx1 + px1 or pos[1] < fy0 - py0 or pos[1] > fy1 + py1:
        return False
    if role in ('fixture', 'detail', 'light-glow', 'landscape') and pos[1] < cfg['drop_front_fixtures_y']:
        if not any(k in owner for k in ('arrival', 'step', 'porch', 'veranda', 'flower', 'garden', 'pot')):
            return False

    if role in ('joinery', 'fixture', 'detail', 'decor', 'landscape', 'court'):
        if any(k in owner for k in _SKIP_INTERIOR_SUBSTR) and not any(k in owner for k in _KEEP_EXTERIOR_SUBSTR):
            return False
        if owner.startswith('object-') and role in ('fixture', 'detail', 'joinery'):
            on_edge = (
                pos[0] < fx0 + 0.7 or pos[0] > fx1 - 0.7
                or pos[1] < fy0 + 0.7 or pos[1] > fy1 - 0.7
                or pos[2] >= 6.0
            )
            if not on_edge:
                return False

    if mat in ('soil', 'grass', 'lawn') and role in ('landscape', 'site', 'lawn', 'court'):
        return False

    return True


def _pack_buckets_binary(
    bucket_tris: dict[str, list[tuple[np.ndarray, np.ndarray, tuple[int, int, int]]]],
    offset: np.ndarray,
    lo: np.ndarray,
    span: np.ndarray,
) -> tuple[list[dict[str, Any]], bytes, int, int, int]:
    chunks = bytearray()
    buckets_meta: list[dict[str, Any]] = []
    total_verts = 0
    total_tris = 0

    for bkt_name in BUCKET_NAMES:
        parts = bucket_tris.get(bkt_name)
        if not parts:
            continue
        pos_all = np.concatenate([p[0] for p in parts], axis=0) - offset
        nor_all = np.concatenate([p[1] for p in parts], axis=0)
        col_all = np.concatenate(
            [np.broadcast_to(np.array(p[2], dtype=np.uint8), (len(p[0]), 3)) for p in parts],
            axis=0,
        )

        pos_q = np.clip(np.round(((pos_all - lo) / span) * 65535.0), 0, 65535).astype(np.uint16)
        nor_q = np.clip(np.round(nor_all * 127.0), -127, 127).astype(np.int8)

        n_raw_v = len(pos_q)
        packed = np.empty((n_raw_v, 12), dtype=np.uint8)
        packed[:, 0:6] = pos_q.view(np.uint8).reshape(n_raw_v, 6)
        packed[:, 6:9] = nor_q.view(np.uint8).reshape(n_raw_v, 3)
        packed[:, 9:12] = col_all

        row_view = np.ascontiguousarray(packed).view(np.dtype((np.void, 12))).ravel()
        uniq_rows, inv_idx = np.unique(row_view, return_inverse=True)
        uniq_bytes = uniq_rows.view(np.uint8).reshape(-1, 12)
        u_pos = np.ascontiguousarray(uniq_bytes[:, 0:6]).view(np.uint16).reshape(-1, 3)
        u_nor = np.ascontiguousarray(uniq_bytes[:, 6:9]).view(np.int8).reshape(-1, 3)
        u_col = np.ascontiguousarray(uniq_bytes[:, 9:12])

        vcount = len(u_pos)
        icount = len(inv_idx)
        idx_type = 'u16' if vcount <= 65535 else 'u32'
        idx_arr = inv_idx.astype(np.uint16 if idx_type == 'u16' else np.uint32)

        while len(chunks) % 4:
            chunks.append(0)
        pos_off = len(chunks)
        chunks.extend(u_pos.tobytes())
        nor_off = len(chunks)
        chunks.extend(u_nor.tobytes())
        col_off = len(chunks)
        chunks.extend(u_col.tobytes())
        while len(chunks) % 4:
            chunks.append(0)
        idx_off = len(chunks)
        chunks.extend(idx_arr.tobytes())

        buckets_meta.append({
            'bucket': bkt_name,
            'vcount': int(vcount),
            'icount': int(icount),
            'idxType': idx_type,
            'pos': pos_off,
            'nor': nor_off,
            'col': col_off,
            'idx': idx_off,
        })
        total_verts += vcount
        total_tris += icount // 3

    compressed = zlib.compress(bytes(chunks), level=9)
    return buckets_meta, compressed, total_verts, total_tris, len(chunks)


def _pack_collider_binary(
    coll_parts: list[np.ndarray],
    offset: np.ndarray,
    lo: np.ndarray,
    span: np.ndarray,
) -> dict[str, Any] | None:
    if not coll_parts:
        return None
    pos_all = np.concatenate(coll_parts, axis=0) - offset
    pos_q = np.clip(np.round(((pos_all - lo) / span) * 65535.0), 0, 65535).astype(np.uint16)
    row_view = np.ascontiguousarray(pos_q).view(np.dtype((np.void, 6))).ravel()
    uniq_rows, inv_idx = np.unique(row_view, return_inverse=True)
    u_pos = np.ascontiguousarray(uniq_rows.view(np.uint16).reshape(-1, 3))
    vcount = len(u_pos)
    icount = len(inv_idx)
    idx_type = 'u16' if vcount <= 65535 else 'u32'
    idx_arr = inv_idx.astype(np.uint16 if idx_type == 'u16' else np.uint32)

    buf = bytearray()
    buf.extend(u_pos.tobytes())
    while len(buf) % 4:
        buf.append(0)
    idx_off = len(buf)
    buf.extend(idx_arr.tobytes())
    compressed = zlib.compress(bytes(buf), level=9)
    return {
        'vcount': int(vcount),
        'icount': int(icount),
        'idxType': idx_type,
        'idxOff': int(idx_off),
        'gzBytes': len(compressed),
        'binZlibB64': base64.b64encode(compressed).decode('ascii'),
    }


def _append_box_tris(
    bucket_tris: dict[str, list[tuple[np.ndarray, np.ndarray, tuple[int, int, int]]]],
    coll_parts: list[np.ndarray] | None,
    x0: float, y0: float, z0: float,
    x1: float, y1: float, z1: float,
    bkt: str,
    rgb_u8: tuple[int, int, int],
    solid: bool = False,
) -> None:
    if x1 <= x0 + 1e-4 or y1 <= y0 + 1e-4 or z1 <= z0 + 1e-4:
        return
    sv = np.array([x0, y0, z0], dtype=np.float64) + _BOX_V * np.array([x1 - x0, y1 - y0, z1 - z0], dtype=np.float64)
    p0, p1, p2 = sv[_BOX_F[:, 0]], sv[_BOX_F[:, 1]], sv[_BOX_F[:, 2]]
    fn = np.cross(p1 - p0, p2 - p0)
    fn = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-10)
    tp = np.empty((len(p0) * 3, 3), dtype=np.float64)
    tp[0::3], tp[1::3], tp[2::3] = p0, p1, p2
    tn = np.repeat(fn, 3, axis=0)
    bucket_tris[bkt].append((tp, tn, rgb_u8))
    if solid and coll_parts is not None:
        coll_parts.append(tp)


def _pack_boundary_pack(
    bnd_buckets: dict[str, list[tuple[np.ndarray, np.ndarray, tuple[int, int, int]]]],
    bnd_coll: list[np.ndarray],
    offset: np.ndarray,
    wall_planters: list[list[Any]],
    gate_openings: list[list[float]],
    source_baked: bool = False,
) -> dict[str, Any] | None:
    all_pts = [p[0] for parts in bnd_buckets.values() for p in parts]
    if not all_pts:
        return None
    pts_cat = np.concatenate(all_pts, axis=0) - offset
    lo = pts_cat.min(axis=0)
    hi = pts_cat.max(axis=0)
    span = np.maximum(hi - lo, 1e-4)
    b_meta, b_comp, b_verts, b_tris, b_raw = _pack_buckets_binary(bnd_buckets, offset, lo, span)
    b_coll_meta = _pack_collider_binary(bnd_coll, offset, lo, span)
    return {
        'min': [round(float(lo[0]), 4), round(float(lo[1]), 4), round(float(lo[2]), 4)],
        'size': [round(float(span[0]), 4), round(float(span[1]), 4), round(float(span[2]), 4)],
        'bounds': [round(float(lo[0]), 3), round(float(lo[1]), 3), round(float(hi[0]), 3), round(float(hi[1]), 3)],
        'footprint': [round(float(hi[0] - lo[0]), 2), round(float(hi[1] - lo[1]), 2)],
        'verts': int(b_verts),
        'tris': int(b_tris),
        'rawBytes': int(b_raw),
        'gzBytes': len(b_comp),
        'buckets': b_meta,
        'binZlibB64': base64.b64encode(b_comp).decode('ascii'),
        'collider': b_coll_meta,
        'wallPlanters': wall_planters,
        'gateOpenings': gate_openings,
        'sourceBaked': bool(source_baked),
    }


def _build_myverandah_compound_boundary(
    spec: dict[str, Any],
    offset: np.ndarray,
) -> dict[str, Any]:
    """Build exact source-verified MyVerandah compound wall (coastal-mediterranean-villa & grand-40x60-duplex).

    Exact millimeter dimensions verified from the MyVerandah source scenes:
      - Recessed foundation plinth skirt (-0.45..0.00) + warm sand-beige plinth band (0.00..0.24)
      - Crisp stucco lower wall (0.24..1.24) + honed limestone coping (1.24..1.30)
      - Front open architectural railing (1.30..1.80): dark matte bronze vertical pickets + 3 horizontal teak slats
      - 5 capped stucco gate/corner piers (0.00..1.94) topped with bronze cap lanterns & warm glowing globes (1.94..2.14)
      - Tall honed limestone letterbox pier (0.00..2.17) with brushed brass plate on the street face
      - Terracotta clay wall-mounted planter troughs on the front railing (+ wallPlanters floral bloom anchors)
      - Solid side & rear compound walls (0.00..1.93) with architectural pilasters & limestone coping
      - Wide-open pedestrian & main entrances (zero closed gate leaves!) with solid wall colliders
    """
    bt: dict[str, list[tuple[np.ndarray, np.ndarray, tuple[int, int, int]]]] = defaultdict(list)
    coll: list[np.ndarray] = []

    c_stucco = _calibrate_rgb_u8(spec['stucco_hex'])
    c_plinth = _calibrate_rgb_u8(spec['plinth_hex'])
    c_coping = _calibrate_rgb_u8('#e6dfd2')
    c_letter = _calibrate_rgb_u8('#dfd7c8')
    c_bronze = _calibrate_rgb_u8('#333840', is_metal=True)
    c_teak = _calibrate_rgb_u8('#9c6b42')
    c_brass = _calibrate_rgb_u8('#d0ad62', is_metal=True)
    c_lamp = _calibrate_rgb_u8('#ffe8b6', is_emissive=True)
    c_clay = _calibrate_rgb_u8('#b86c52')

    z0 = float(offset[2])  # -0.60 in source world coords
    x_left = float(spec['x_left'])
    x_right = float(spec['x_right'])
    y_front = float(spec['y_front'])
    y_rear = float(spec['y_rear'])

    # 1. Front wall segments (lower stucco + plinth + coping + proud bronze pickets + 4 recessed horizontal teak slats!)
    for (sx0, sx1) in spec['front_segments']:
        _append_box_tris(bt, coll, sx0, y_front - 0.13, z0 - 0.45, sx1, y_front + 0.13, z0 + 0.28, 'plinth', c_plinth, solid=False)
        _append_box_tris(bt, coll, sx0, y_front - 0.12, z0 + 0.28, sx1, y_front + 0.12, z0 + 1.22, 'stucco', c_stucco, solid=True)
        _append_box_tris(bt, None, sx0 - 0.02, y_front - 0.14, z0 + 1.22, sx1 + 0.02, y_front + 0.14, z0 + 1.28, 'limestone', c_coping)
        # Bronze top & bottom rails + proud vertical bronze pickets (matching media_1797565323251_8d6a2481.jpg!)
        _append_box_tris(bt, None, sx0, y_front - 0.042, z0 + 1.28, sx1, y_front + 0.042, z0 + 1.32, 'bronze', c_bronze)
        _append_box_tris(bt, None, sx0, y_front - 0.044, z0 + 1.76, sx1, y_front + 0.044, z0 + 1.80, 'bronze', c_bronze)
        span_x = sx1 - sx0
        n_pk = max(2, int(round(span_x / 0.22)))
        for i in range(1, n_pk):
            px = sx0 + (i / n_pk) * span_x
            _append_box_tris(bt, None, px - 0.018, y_front - 0.046, z0 + 1.28, px + 0.018, y_front + 0.046, z0 + 1.79, 'bronze', c_bronze)
        # 4 crisp warm horizontal teak slats tucked cleanly between the proud bronze pickets (exact MyVerandah geometry!)
        for sl_z in (1.36, 1.47, 1.58, 1.69):
            _append_box_tris(bt, None, sx0 + 0.02, y_front - 0.026, z0 + sl_z - 0.028, sx1 - 0.02, y_front + 0.026, z0 + sl_z + 0.028, 'teak', c_teak)

    # 2. Capped stucco gate & corner piers with bronze cap lanterns + glowing warm globes
    for px in spec['piers']:
        _append_box_tris(bt, coll, px - 0.19, y_front - 0.19, z0 - 0.45, px + 0.19, y_front + 0.19, z0 + 0.24, 'plinth', c_plinth, solid=False)
        _append_box_tris(bt, coll, px - 0.18, y_front - 0.18, z0 + 0.24, px + 0.18, y_front + 0.18, z0 + 1.90, 'stucco', c_stucco, solid=True)
        _append_box_tris(bt, None, px - 0.22, y_front - 0.22, z0 + 1.90, px + 0.22, y_front + 0.22, z0 + 1.95, 'limestone', c_coping)
        # Pillar cap lamp (bronze base + warm glowing diffuser + bronze cap)
        _append_box_tris(bt, None, px - 0.09, y_front - 0.09, z0 + 1.95, px + 0.09, y_front + 0.09, z0 + 1.99, 'bronze', c_bronze)
        _append_box_tris(bt, None, px - 0.075, y_front - 0.075, z0 + 1.99, px + 0.075, y_front + 0.075, z0 + 2.13, 'lampGlow', c_lamp)
        _append_box_tris(bt, None, px - 0.095, y_front - 0.095, z0 + 2.13, px + 0.095, y_front + 0.095, z0 + 2.17, 'bronze', c_bronze)

    # 3. Tall honed limestone letterbox pier with brushed brass plaque on street face
    lx = float(spec['letterbox_x'])
    _append_box_tris(bt, coll, lx - 0.30, y_front - 0.22, z0 - 0.45, lx + 0.30, y_front + 0.22, z0 + 2.12, 'limestone', c_letter, solid=True)
    _append_box_tris(bt, None, lx - 0.32, y_front - 0.24, z0 + 2.12, lx + 0.32, y_front + 0.24, z0 + 2.17, 'limestone', c_coping)
    _append_box_tris(bt, None, lx - 0.13, y_front - 0.24, z0 + 1.15, lx + 0.13, y_front - 0.21, z0 + 1.35, 'brass', c_brass)

    # 4. Terracotta clay wall-mounted front planter troughs (+ wallPlanters metadata for cascading pink blossoms)
    wall_planters: list[list[Any]] = []
    for (pl_x, pl_w) in spec['planters']:
        hw = pl_w * 0.5
        _append_box_tris(bt, None, pl_x - hw, y_front - 0.28, z0 + 1.24, pl_x + hw, y_front - 0.04, z0 + 1.46, 'paver', c_clay)
        _append_box_tris(bt, None, pl_x - hw - 0.02, y_front - 0.30, z0 + 1.44, pl_x + hw + 0.02, y_front - 0.03, z0 + 1.48, 'paver', c_clay)
        wall_planters.append([
            round(float(pl_x - offset[0]), 3),
            round(float((y_front - 0.18) - offset[1]), 3),
            round(1.48, 3),
            round(float(pl_w), 2),
            'u',
        ])

    # 5. Solid Side & Rear Compound Walls with rhythmic pilasters & limestone coping
    for sx in (x_left, x_right):
        _append_box_tris(bt, None, sx - 0.13, y_front + 0.10, z0 - 0.45, sx + 0.13, y_rear - 0.10, z0 + 0.24, 'plinth', c_plinth)
        _append_box_tris(bt, coll, sx - 0.12, y_front + 0.10, z0 + 0.24, sx + 0.12, y_rear - 0.10, z0 + 1.86, 'stucco', c_stucco, solid=True)
        _append_box_tris(bt, None, sx - 0.15, y_front + 0.08, z0 + 1.86, sx + 0.15, y_rear - 0.08, z0 + 1.93, 'limestone', c_coping)
        span_y = y_rear - y_front
        n_pil = max(3, int(round(span_y / 4.2)))
        for i in range(1, n_pil):
            py = y_front + (i / n_pil) * span_y
            _append_box_tris(bt, None, sx - 0.16, py - 0.16, z0 + 0.0, sx + 0.16, py + 0.16, z0 + 1.92, 'stucco', c_stucco)
            _append_box_tris(bt, None, sx - 0.19, py - 0.19, z0 + 1.92, sx + 0.19, py + 0.19, z0 + 1.97, 'limestone', c_coping)

    _append_box_tris(bt, None, x_left - 0.13, y_rear - 0.13, z0 - 0.45, x_right + 0.13, y_rear + 0.13, z0 + 0.24, 'plinth', c_plinth)
    _append_box_tris(bt, coll, x_left - 0.12, y_rear - 0.12, z0 + 0.24, x_right + 0.12, y_rear + 0.12, z0 + 1.86, 'stucco', c_stucco, solid=True)
    _append_box_tris(bt, None, x_left - 0.15, y_rear - 0.15, z0 + 1.86, x_right + 0.15, y_rear + 0.15, z0 + 1.93, 'limestone', c_coping)
    for rx in (x_left, x_right):
        _append_box_tris(bt, None, rx - 0.18, y_rear - 0.18, z0 + 0.0, rx + 0.18, y_rear + 0.18, z0 + 1.95, 'stucco', c_stucco)
        _append_box_tris(bt, None, rx - 0.21, y_rear - 0.21, z0 + 1.95, rx + 0.21, y_rear + 0.21, z0 + 2.00, 'limestone', c_coping)

    # 6. Authentic interior courtyard cobble driveway & flagstone entry walkway (matching MyVerandah source!)
    c_cobble = _calibrate_rgb_u8('#d3ccc0')
    c_flag = _calibrate_rgb_u8('#dfd8cb')
    for (cx0, cy0, cx1, cy1, kind) in spec.get('courts', ()):
        col_c = c_flag if kind == 'flagstone' else c_cobble
        _append_box_tris(bt, None, cx0, cy0, z0 - 0.03, cx1, cy1, z0 + 0.036, 'limestone', col_c)

    gate_openings = [
        [round(float(gx0 - offset[0]), 3), round(float(gx1 - offset[0]), 3), round(float(y_front - offset[1]), 3)]
        for (gx0, gx1) in spec['gates']
    ]
    gate_openings.sort(key=lambda g: g[0])
    return _pack_boundary_pack(bt, coll, offset, wall_planters, gate_openings)


def _build_bp2_heritage_compound_boundary(offset: np.ndarray) -> dict[str, Any]:
    """Build Bungalow Part 2's authentic Heritage white-and-cream-stripe compound wall & 4 classical gate pillars.

    Compactly frames the 22.0 x 23.6 m Bungalow Part 2 house in a crisp 24.4 x 26.8 m estate compound
    (stripping green construction shade-net while keeping the signature white masonry, warm cream coping
    stripe, dark bronze decorative top rail, 4 classical gate piers with globe lanterns, brass name
    plaque, Kota stone gate sills, terracotta front planter boxes, and wide-open walk-in entrances).
    """
    bt: dict[str, list[tuple[np.ndarray, np.ndarray, tuple[int, int, int]]]] = defaultdict(list)
    coll: list[np.ndarray] = []

    c_white = _calibrate_rgb_u8('#f2efe8')
    c_stripe = _calibrate_rgb_u8('#d9c9ad')
    c_plinth = _calibrate_rgb_u8('#9a9387')
    c_coping = _calibrate_rgb_u8('#e6dfd1')
    c_bronze = _calibrate_rgb_u8('#2b2f36', is_metal=True)
    c_brass = _calibrate_rgb_u8('#cfab5e', is_metal=True)
    c_lamp = _calibrate_rgb_u8('#ffe8b6', is_emissive=True)
    c_clay = _calibrate_rgb_u8('#b5684e')
    c_kota = _calibrate_rgb_u8('#7d877f')

    z0 = float(offset[2])
    x_left, x_right = -2.60, 21.60
    y_front, y_rear = -3.90, 22.70

    # Front layout mirroring Bungalow Part 2:
    #   Corner pier (-2.60) | OPEN west main entrance [-2.25, 0.85] | Pier (1.12)
    #   | OPEN veranda pedestrian entrance [1.45, 3.75] | Name-plate Pier (4.02)
    #   | Solid heritage wall + cream stripe + bronze rail [4.25, 21.35] (mid pier 12.80) | Corner pier (21.60)
    front_segs = [(4.24, 12.55), (13.05, 21.36)]
    for (sx0, sx1) in front_segs:
        _append_box_tris(bt, None, sx0, y_front - 0.14, z0 - 0.45, sx1, y_front + 0.14, z0 + 0.26, 'plinth', c_plinth)
        _append_box_tris(bt, coll, sx0, y_front - 0.13, z0 + 0.26, sx1, y_front + 0.13, z0 + 1.06, 'stucco', c_white, solid=True)
        _append_box_tris(bt, None, sx0, y_front - 0.145, z0 + 1.06, sx1, y_front + 0.145, z0 + 1.20, 'limestone', c_stripe)
        _append_box_tris(bt, None, sx0 - 0.02, y_front - 0.16, z0 + 1.20, sx1 + 0.02, y_front + 0.16, z0 + 1.26, 'limestone', c_coping)
        # Elegant low wrought-bronze architectural top railing (replacing old green shade-net!)
        _append_box_tris(bt, None, sx0, y_front - 0.024, z0 + 1.56, sx1, y_front + 0.024, z0 + 1.60, 'bronze', c_bronze)
        _append_box_tris(bt, None, sx0, y_front - 0.020, z0 + 1.26, sx1, y_front + 0.020, z0 + 1.29, 'bronze', c_bronze)
        n_pk = max(4, int(round((sx1 - sx0) / 0.24)))
        for i in range(1, n_pk):
            px = sx0 + (i / n_pk) * (sx1 - sx0)
            _append_box_tris(bt, None, px - 0.014, y_front - 0.014, z0 + 1.26, px + 0.014, y_front + 0.014, z0 + 1.58, 'bronze', c_bronze)

    # Classical Heritage Gate & Corner Pillars
    for px in (-2.60, 1.12, 4.02, 12.80, 21.60):
        _append_box_tris(bt, None, px - 0.28, y_front - 0.28, z0 - 0.45, px + 0.28, y_front + 0.28, z0 + 0.30, 'plinth', c_plinth)
        _append_box_tris(bt, coll, px - 0.24, y_front - 0.24, z0 + 0.30, px + 0.24, y_front + 0.24, z0 + 1.92, 'stucco', c_white, solid=True)
        _append_box_tris(bt, None, px - 0.27, y_front - 0.27, z0 + 1.62, px + 0.27, y_front + 0.27, z0 + 1.72, 'limestone', c_stripe)
        _append_box_tris(bt, None, px - 0.30, y_front - 0.30, z0 + 1.92, px + 0.30, y_front + 0.30, z0 + 2.00, 'limestone', c_coping)
        # Heritage lantern atop each gate pillar
        _append_box_tris(bt, None, px - 0.09, y_front - 0.09, z0 + 2.00, px + 0.09, y_front + 0.09, z0 + 2.05, 'bronze', c_bronze)
        _append_box_tris(bt, None, px - 0.085, y_front - 0.085, z0 + 2.05, px + 0.085, y_front + 0.085, z0 + 2.21, 'lampGlow', c_lamp)
        _append_box_tris(bt, None, px - 0.11, y_front - 0.11, z0 + 2.21, px + 0.11, y_front + 0.11, z0 + 2.25, 'bronze', c_bronze)

    # Heritage brass name plate on pillar x=4.02
    _append_box_tris(bt, None, 3.80, y_front - 0.27, z0 + 1.18, 4.24, y_front - 0.24, z0 + 1.42, 'brass', c_brass)

    # Flush Kota stone gate threshold sills + neat interior stone courtyard paving from gates to veranda steps
    c_court_stone = _calibrate_rgb_u8('#d7d0c3')
    for (gx0, gx1) in ((-2.32, 0.84), (1.38, 3.74)):
        _append_box_tris(bt, None, gx0, y_front - 0.24, z0 - 0.04, gx1, y_front + 0.24, z0 + 0.03, 'plinth', c_kota)
    _append_box_tris(bt, None, -2.30, y_front + 0.20, z0 - 0.03, 0.84, 0.40, z0 + 0.036, 'limestone', c_court_stone)
    _append_box_tris(bt, None, 1.38, y_front + 0.20, z0 - 0.03, 3.74, -1.40, z0 + 0.036, 'limestone', c_court_stone)

    # Terracotta flower planter troughs on the long front heritage wall
    wall_planters: list[list[Any]] = []
    for pl_x in (6.80, 10.10, 15.60, 18.80):
        _append_box_tris(bt, None, pl_x - 0.65, y_front - 0.30, z0 + 1.22, pl_x + 0.65, y_front - 0.05, z0 + 1.44, 'paver', c_clay)
        wall_planters.append([
            round(float(pl_x - offset[0]), 3),
            round(float((y_front - 0.18) - offset[1]), 3),
            round(1.45, 3),
            1.3,
            'u',
        ])

    # Side & Rear Heritage Compound Walls with warm cream stripe & pilasters
    for sx in (x_left, x_right):
        _append_box_tris(bt, None, sx - 0.14, y_front + 0.12, z0 - 0.45, sx + 0.14, y_rear - 0.12, z0 + 0.26, 'plinth', c_plinth)
        _append_box_tris(bt, coll, sx - 0.13, y_front + 0.12, z0 + 0.26, sx + 0.13, y_rear - 0.12, z0 + 1.56, 'stucco', c_white, solid=True)
        _append_box_tris(bt, None, sx - 0.145, y_front + 0.12, z0 + 1.56, sx + 0.145, y_rear - 0.12, z0 + 1.70, 'limestone', c_stripe)
        _append_box_tris(bt, None, sx - 0.16, y_front + 0.10, z0 + 1.70, sx + 0.16, y_rear - 0.10, z0 + 1.77, 'limestone', c_coping)
        for i in range(1, 6):
            py = y_front + (i / 6.0) * (y_rear - y_front)
            _append_box_tris(bt, None, sx - 0.18, py - 0.18, z0 + 0.0, sx + 0.18, py + 0.18, z0 + 1.80, 'stucco', c_white)
            _append_box_tris(bt, None, sx - 0.21, py - 0.21, z0 + 1.80, sx + 0.21, py + 0.21, z0 + 1.86, 'limestone', c_coping)

    _append_box_tris(bt, None, x_left - 0.14, y_rear - 0.14, z0 - 0.45, x_right + 0.14, y_rear + 0.14, z0 + 0.26, 'plinth', c_plinth)
    _append_box_tris(bt, coll, x_left - 0.13, y_rear - 0.13, z0 + 0.26, x_right + 0.13, y_rear + 0.13, z0 + 1.56, 'stucco', c_white, solid=True)
    _append_box_tris(bt, None, x_left - 0.145, y_rear - 0.145, z0 + 1.56, x_right + 0.145, y_rear + 0.145, z0 + 1.70, 'limestone', c_stripe)
    _append_box_tris(bt, None, x_left - 0.16, y_rear - 0.16, z0 + 1.70, x_right + 0.16, y_rear + 0.16, z0 + 1.77, 'limestone', c_coping)
    for rx in (x_left, x_right):
        _append_box_tris(bt, None, rx - 0.22, y_rear - 0.22, z0 + 0.0, rx + 0.22, y_rear + 0.22, z0 + 1.84, 'stucco', c_white)
        _append_box_tris(bt, None, rx - 0.25, y_rear - 0.25, z0 + 1.84, rx + 0.25, y_rear + 0.25, z0 + 1.90, 'limestone', c_coping)

    gate_openings = [
        [round(float(-2.30 - offset[0]), 3), round(float(0.84 - offset[0]), 3), round(float(y_front - offset[1]), 3)],
        [round(float(1.40 - offset[0]), 3), round(float(3.74 - offset[0]), 3), round(float(y_front - offset[1]), 3)],
    ]
    return _pack_boundary_pack(bt, coll, offset, wall_planters, gate_openings)


# Exact source-verified compound wall specs for MyVerandah showcase villas (grand-40x60-duplex & coastal-mediterranean-villa)
_MYVERANDAH_BOUNDARY_SPECS: dict[str, dict[str, Any]] = {
    'coastal-mediterranean-villa': {
        'offset': [6.120, 8.257, -0.60],
        'stucco_hex': '#f3f1ec',
        'plinth_hex': '#c9ad85',
        'x_left': -1.40,
        'x_right': 13.64,
        'y_front': -3.90,
        'y_rear': 20.28,
        'front_segments': [(-1.35, 1.90), (5.00, 8.05), (9.94, 13.59)],
        'piers': [-1.35, 1.90, 5.00, 9.94, 13.59],
        'letterbox_x': 8.31,
        'planters': [(0.28, 1.08), (6.52, 1.08), (11.77, 1.08)],
        'gates': [(2.09, 4.81), (8.60, 9.76)],
        'courts': [
            (1.97, -3.86, 4.93, 0.00, 'cobble'),
            (1.33, -3.70, 5.57, -0.76, 'cobble'),
            (8.57, -3.86, 9.79, -3.02, 'flagstone'),
        ],
    },
    'grand-40x60-duplex': {
        'offset': [4.596, 5.467, -0.60],
        'stucco_hex': '#efeae0',
        'plinth_hex': '#c9ad85',
        'x_left': -1.40,
        'x_right': 10.59,
        'y_front': -2.90,
        'y_rear': 15.19,
        'front_segments': [(-1.35, 2.87), (4.80, 5.70), (9.40, 10.54)],
        'piers': [-1.35, 2.87, 5.70, 9.40, 10.54],
        'letterbox_x': 4.50,
        'planters': [(0.76, 1.07), (5.25, 0.72)],
        'gates': [(3.04, 4.21), (5.88, 9.22)],
        'courts': [
            (3.02, -2.86, 4.24, -2.44, 'flagstone'),
            (5.77, -2.86, 9.33, 0.00, 'cobble'),
            (5.43, -2.70, 9.67, -0.26, 'cobble'),
        ],
    },
}


def _simplify_asset_mesh(verts: np.ndarray, faces: np.ndarray, max_faces: int = 64) -> tuple[np.ndarray, np.ndarray]:
    if len(faces) <= max_faces:
        return verts, faces
    lo = verts.min(axis=0)
    hi = verts.max(axis=0)
    span = np.maximum(hi - lo, 1e-4)
    ratio = math.sqrt(max_faces / max(1, len(faces)))
    if max_faces >= 160:
        cells = max(14, min(28, int(round(36 * ratio))))
    else:
        cells = max(3, min(14, int(round(14 * ratio))))
    q = np.floor(((verts - lo) / span) * cells).astype(np.int32)
    cell_map: dict[tuple[int, int, int], list[int]] = defaultdict(list)
    for idx, c in enumerate(q):
        cell_map[(int(c[0]), int(c[1]), int(c[2]))].append(idx)
    new_verts = []
    old_to_new = np.empty(len(verts), dtype=np.int32)
    for new_i, (_, idxs) in enumerate(sorted(cell_map.items())):
        new_verts.append(verts[idxs].mean(axis=0))
        for oi in idxs:
            old_to_new[oi] = new_i
    nv = np.array(new_verts, dtype=np.float64)
    nf_raw = old_to_new[faces]
    keep = (nf_raw[:, 0] != nf_raw[:, 1]) & (nf_raw[:, 1] != nf_raw[:, 2]) & (nf_raw[:, 2] != nf_raw[:, 0])
    nf = nf_raw[keep]
    if len(nf) < 4:
        return verts, faces
    return nv, nf


def _unit_cylinder_mesh(sections: int = 8) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    verts, norms, faces = [], [], []
    for i in range(sections):
        a = (2.0 * math.pi * i) / sections
        ca, sa = math.cos(a), math.sin(a)
        verts.append((ca, sa, -0.5)); norms.append((ca, sa, 0.0))
        verts.append((ca, sa, 0.5)); norms.append((ca, sa, 0.0))
    for i in range(sections):
        ni = (i + 1) % sections
        b0, t0, b1, t1 = i * 2, i * 2 + 1, ni * 2, ni * 2 + 1
        faces.append((b0, b1, t1)); faces.append((b0, t1, t0))
    bc = len(verts); verts.append((0.0, 0.0, -0.5)); norms.append((0.0, 0.0, -1.0))
    for i in range(sections):
        a = (2.0 * math.pi * i) / sections
        verts.append((math.cos(a), math.sin(a), -0.5)); norms.append((0.0, 0.0, -1.0))
    for i in range(sections):
        ni = (i + 1) % sections
        faces.append((bc, bc + 1 + ni, bc + 1 + i))
    tc = len(verts); verts.append((0.0, 0.0, 0.5)); norms.append((0.0, 0.0, 1.0))
    for i in range(sections):
        a = (2.0 * math.pi * i) / sections
        verts.append((math.cos(a), math.sin(a), 0.5)); norms.append((0.0, 0.0, 1.0))
    for i in range(sections):
        ni = (i + 1) % sections
        faces.append((tc, tc + 1 + i, tc + 1 + ni))
    return (np.asarray(verts, dtype=np.float64), np.asarray(faces, dtype=np.int32), np.asarray(norms, dtype=np.float64))


def _unit_sphere_mesh(segs: int = 8, rings: int = 5) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    verts, norms, faces = [], [], []
    for r in range(rings + 1):
        phi = math.pi * r / rings
        sp, cp = math.sin(phi), math.cos(phi)
        for s in range(segs):
            th = (2.0 * math.pi * s) / segs
            x, y, z = sp * math.cos(th), sp * math.sin(th), cp
            verts.append((x, y, z)); norms.append((x, y, z))
    for r in range(rings):
        for s in range(segs):
            ns = (s + 1) % segs
            a, b, c, d = r * segs + s, r * segs + ns, (r + 1) * segs + s, (r + 1) * segs + ns
            if r > 0:
                faces.append((a, c, b))
            if r < rings - 1:
                faces.append((b, c, d))
    return (np.asarray(verts, dtype=np.float64), np.asarray(faces, dtype=np.int32), np.asarray(norms, dtype=np.float64))


_CYL_6 = _unit_cylinder_mesh(6)
_CYL_8 = _unit_cylinder_mesh(8)
_SPHERE_LOW = _unit_sphere_mesh(8, 5)


def _box_proxy(verts: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    lo = verts.min(axis=0)
    hi = verts.max(axis=0)
    return lo + _BOX_V * (hi - lo), _BOX_F


def _safe_is_file(p: Path) -> bool:
    try:
        return p.is_file()
    except OSError:
        return False


def _load_scene_file(paths: list[Path]) -> dict[str, Any] | None:
    for p in paths:
        if _safe_is_file(p):
            try:
                if p.suffix == '.gz':
                    with gzip.open(p, 'rt', encoding='utf-8') as f:
                        return json.load(f)
                return json.loads(p.read_text(encoding='utf-8'))
            except OSError:
                continue
    return None


def bake_single_showcase_villa(slug: str) -> dict[str, Any]:
    """Extract and pack one real showcase house (separate house shell + authentic boundary wall pack)."""
    cfg = SHOWCASE_SOURCES[slug]
    sc = _load_scene_file(cfg['paths'])
    if sc is None:
        raise FileNotFoundError(f'No source scene found for showcase villa {slug}: {cfg["paths"]}')

    fp = sc.get('footprint') or [[0.0, 0.0], [12.0, 15.0]]
    fx0 = min(p[0] for p in fp)
    fx1 = max(p[0] for p in fp)
    fy0 = min(p[1] for p in fp)
    fy1 = max(p[1] for p in fp)
    fp_bounds = (fx0, fy0, fx1, fy1)

    assets = sc['assets']
    materials = sc['materials']
    asset_cache: dict[str, tuple[np.ndarray, np.ndarray, np.ndarray | None]] = {}

    def get_asset(aid: str, simplify_cap: int, radial_dim: float = 1.0) -> tuple[np.ndarray, np.ndarray, np.ndarray | None]:
        if aid == 'unit-cylinder':
            return _CYL_6 if radial_dim < 0.08 else _CYL_8
        if aid == 'unit-sphere':
            return _SPHERE_LOW
        key = f'{aid}|{simplify_cap}'
        if key not in asset_cache:
            a = assets[aid]
            v = np.asarray(a['vertices'], dtype=np.float64)
            f = np.asarray(a['faces'], dtype=np.int32)
            nrm = np.asarray(a['normals'], dtype=np.float64) if a.get('normals') else None
            if simplify_cap > 0 and len(f) > simplify_cap:
                if simplify_cap <= 12:
                    v, f = _box_proxy(v)
                    nrm = None
                else:
                    v, f = _simplify_asset_mesh(v, f, max_faces=simplify_cap)
                    nrm = None
            asset_cache[key] = (v, f, nrm)
        return asset_cache[key]

    bucket_tris: dict[str, list[tuple[np.ndarray, np.ndarray, tuple[int, int, int]]]] = defaultdict(list)
    bnd_bucket_tris: dict[str, list[tuple[np.ndarray, np.ndarray, tuple[int, int, int]]]] = defaultdict(list)
    interior_tris: dict[str, list[tuple[np.ndarray, np.ndarray, tuple[int, int, int]]]] = defaultdict(list)
    coll_parts: list[np.ndarray] = []
    bnd_coll_parts: list[np.ndarray] = []
    kept_nodes = 0
    interior_nodes = 0
    raw_tris = 0

    swing_map, slide_map, omit_ids = _build_door_open_transforms(sc)

    ext_min = np.array([1e9, 1e9, 1e9], dtype=np.float64)
    ext_max = np.array([-1e9, -1e9, -1e9], dtype=np.float64)
    all_min = np.array([1e9, 1e9, 1e9], dtype=np.float64)
    all_max = np.array([-1e9, -1e9, -1e9], dtype=np.float64)
    wall_min = np.array([1e9, 1e9, 1e9], dtype=np.float64)
    wall_max = np.array([-1e9, -1e9, -1e9], dtype=np.float64)
    entry_x_ranges: list[tuple[float, float]] = []
    wall_planter_raw: list[tuple[float, float, float, float, str]] = []
    gate_boxes_by_owner: dict[str, list[tuple[float, float, float, float]]] = defaultdict(list)
    plinth_z_min = 1e9

    # Pre-scan front gate opening extents (before gate leaves are stripped) for neat connector aprons
    for node in sc['nodes']:
        o_g = (node.get('owner') or '').lower()
        r_g = (node.get('role') or '').lower()
        if o_g in ('gate-pedestrian-front', 'gate-vehicle-front', 'east-vehicle-gate', 'ne-pedestrian-gate') and r_g in ('gate', 'door'):
            aid_g = node.get('asset')
            if aid_g in assets:
                vg = np.asarray(assets[aid_g]['vertices'], dtype=np.float64)
                sg = node.get('scale') or [1.0, 1.0, 1.0]
                pg = node.get('position') or [0.0, 0.0, 0.0]
                rg = node.get('rotation') or [0.0, 0.0, 0.0]
                vwg = (vg * np.asarray(sg, dtype=np.float64)) @ _rot_matrix(*rg).T + np.asarray(pg, dtype=np.float64)
                gate_boxes_by_owner[o_g].append((
                    float(vwg[:, 0].min()), float(vwg[:, 0].max()),
                    float(vwg[:, 1].min()), float(vwg[:, 1].max()),
                ))

    # Pre-scan water basin footprints so coping rims never bury recessed pool water
    basin_water: dict[str, tuple[float, float, float, float, float, float]] = {}
    for node in sc['nodes']:
        m_name = node.get('material') or ''
        m_def = materials.get(m_name) or {}
        if not _should_keep_node(node, cfg, m_def, fp_bounds):
            continue
        aid_w = node.get('asset')
        if aid_w not in assets:
            continue
        r_w = (node.get('role') or '').lower()
        o_w = (node.get('owner') or '').lower()
        bkt_w, _ = _map_material_bucket(m_name, m_def, r_w, o_w)
        if bkt_w != 'poolWater':
            continue
        rx_w, ry_w, rz_w = node.get('rotation') or [0.0, 0.0, 0.0]
        if max(abs(rx_w), abs(ry_w), abs(rz_w)) > 1e-4:
            continue
        sx_w, sy_w, sz_w = node.get('scale') or [1.0, 1.0, 1.0]
        tx_w, ty_w, tz_w = node.get('position') or [0.0, 0.0, 0.0]
        rv_w = (
            np.asarray(assets[aid_w]['vertices'], dtype=np.float64) * np.array([sx_w, sy_w, sz_w], dtype=np.float64)
            + np.array([tx_w, ty_w, tz_w], dtype=np.float64)
        )
        lo_w, hi_w = rv_w.min(axis=0), rv_w.max(axis=0)
        basin_water[o_w] = (
            float(lo_w[0]), float(hi_w[0]),
            float(lo_w[1]), float(hi_w[1]),
            float(lo_w[2]), float(hi_w[2]),
        )

    compact_joinery = bool(cfg.get('compact_joinery'))
    va_planter_seen: set[str] = set()

    for node in sc['nodes']:
        mat_name = node.get('material') or ''
        mat_def = materials.get(mat_name) or {}
        is_bnd = _should_keep_boundary_node(node, cfg)
        is_ext = (not is_bnd) and _should_keep_node(node, cfg, mat_def, fp_bounds)
        is_int = (not is_bnd) and (not is_ext) and _should_keep_interior_node(node, cfg, mat_def, fp_bounds)
        if not is_bnd and not is_ext and not is_int:
            continue
        aid = node.get('asset')
        if aid not in assets:
            continue

        nid = str(node.get('id') or '')
        role = (node.get('role') or '').lower()
        owner = (node.get('owner') or '').lower()

        if not is_bnd:
            if nid in omit_ids:
                continue
            if role == 'door' and nid not in swing_map:
                continue
            if _is_walkable_opening_glass(role, owner):
                continue

        if aid.startswith('t12-lotus-') and aid not in ('t12-lotus-joint', 't12-lotus-jasper'):
            continue
        sx, sy, sz = node.get('scale') or [1.0, 1.0, 1.0]
        raw_v = assets[aid]['vertices']
        raw_f_cnt = len(assets[aid]['faces'])
        if not raw_v or raw_f_cnt == 0:
            continue

        vx_s = (max(p[0] for p in raw_v) - min(p[0] for p in raw_v)) * abs(sx)
        vy_s = (max(p[1] for p in raw_v) - min(p[1] for p in raw_v)) * abs(sy)
        vz_s = (max(p[2] for p in raw_v) - min(p[2] for p in raw_v)) * abs(sz)
        max_dim = max(vx_s, vy_s, vz_s)

        if max_dim < 0.045 and role in ('detail', 'fixture', 'decor', 'joinery', 'furniture'):
            continue
        if compact_joinery and is_int and max_dim < 0.16 and role in ('detail', 'decor', 'curtain', 'wall-panel', 'railing', 'fixture'):
            continue
        if 'raj-niwas' in owner and max_dim < 0.11 and role == 'detail':
            continue

        bkt, rgb_u8 = _map_material_bucket(mat_name, mat_def, role, owner)

        simplify_cap = 0
        if role in ('door', 'furniture') and aid not in ('unit-cylinder', 'unit-sphere') and raw_f_cnt > 12:
            if compact_joinery and not is_ext:
                simplify_cap = 12 if (role == 'door' or aid == 'bp2-pillow' or max_dim < 0.90) else 18
            else:
                simplify_cap = 12 if (role == 'door' or max_dim < 0.65) else 24
        elif max_dim < 0.26 and raw_f_cnt > 12:
            simplify_cap = 12
        elif bkt == 'lampGlow' and raw_f_cnt > 12:
            simplify_cap = 12
        elif 'sconce' in owner or 'lantern' in owner or 'pendant' in owner:
            simplify_cap = 12
        elif 'raj-niwas' in owner:
            simplify_cap = 12 if max_dim < 0.45 else 24
        elif role in ('detail', 'decor', 'fixture', 'outdoor-furniture', 'landscape', 'art', 'mirror', 'curtain', 'rug'):
            if compact_joinery and not is_ext:
                simplify_cap = 12
            else:
                simplify_cap = 18 if compact_joinery else 24
        elif role in ('railing', 'stair-rail', 'joinery', 'window-surround', 'window-hood', 'pergola', 'wall-panel', 'ceiling-feature'):
            if compact_joinery:
                # Keep Bungalow Part 2's iconic curved exterior window arches razor-sharp (~20-cell quantization)
                # while keeping small/interior joinery compact!
                if is_ext and role in ('joinery', 'window-surround', 'window-hood') and aid not in ('unit-cylinder', 'unit-sphere') and raw_f_cnt > 120:
                    simplify_cap = 260
                else:
                    simplify_cap = 24 if is_ext else 12
            else:
                simplify_cap = 48 if is_ext else 24
        elif compact_joinery and role in ('step', 'edging', 'planter') and raw_f_cnt > 24:
            simplify_cap = 12

        v_local, f_local, n_local = get_asset(aid, simplify_cap, radial_dim=max(abs(sx), abs(sy)))
        if len(f_local) == 0:
            continue

        rx, ry, rz = node.get('rotation') or [0.0, 0.0, 0.0]
        tx, ty, tz = node.get('position') or [0.0, 0.0, 0.0]

        R = _rot_matrix(rx, ry, rz)
        scaled = v_local * np.array([sx, sy, sz], dtype=np.float64)
        vw = (scaled @ R.T) + np.array([tx, ty, tz], dtype=np.float64)

        door_rot_mat = None
        if not is_bnd:
            if nid in swing_map:
                piv, ang = swing_map[nid]
                ca, sa = math.cos(ang), math.sin(ang)
                door_rot_mat = np.array([[ca, -sa, 0.0], [sa, ca, 0.0], [0.0, 0.0, 1.0]], dtype=np.float64)
                vw = ((vw - piv) @ door_rot_mat.T) + piv
            elif nid in slide_map:
                vw = vw + slide_map[nid]

        target_buckets = bnd_bucket_tris if is_bnd else (bucket_tris if is_ext else interior_tris)
        is_collider = (
            (not is_bnd)
            and role in _COLLIDER_ROLES
            and bkt != 'poolWater'
            and nid not in swing_map
            and nid not in slide_map
            and role != 'door'
        )
        is_bnd_collider = is_bnd and _is_boundary_wall_solid(owner, role)

        # Carve solid basin coping rims around inset water so pool/courtyard water stays 100% visible
        wb = basin_water.get(owner) if is_ext else None
        if wb is not None and bkt != 'poolWater' and aid == 'unit-box' and max(abs(rx), abs(ry), abs(rz)) < 1e-4:
            bx0, by0, bz0 = float(vw[:, 0].min()), float(vw[:, 1].min()), float(vw[:, 2].min())
            bx1, by1, bz1 = float(vw[:, 0].max()), float(vw[:, 1].max()), float(vw[:, 2].max())
            wx0, wx1, wy0, wy1, wz0, wz1 = wb
            if bx0 < wx0 - 0.01 and bx1 > wx1 + 0.01 and by0 < wy0 - 0.01 and by1 > wy1 + 0.01 and bz1 >= wz1 - 0.002:
                strips = [
                    (bx0, bx1, by0, wy0, bz0, bz1),
                    (bx0, bx1, wy1, by1, bz0, bz1),
                    (bx0, wx0, wy0, wy1, bz0, bz1),
                    (wx1, bx1, wy0, wy1, bz0, bz1),
                ]
                rim_pos_parts, rim_nor_parts = [], []
                for sx0, sx1, sy0, sy1, sz0, sz1 in strips:
                    if sx1 <= sx0 + 1e-4 or sy1 <= sy0 + 1e-4 or sz1 <= sz0 + 1e-4:
                        continue
                    sv = np.array([sx0, sy0, sz0]) + _BOX_V * np.array([sx1 - sx0, sy1 - sy0, sz1 - sz0])
                    sp0, sp1, sp2 = sv[_BOX_F[:, 0]], sv[_BOX_F[:, 1]], sv[_BOX_F[:, 2]]
                    sfn = np.cross(sp1 - sp0, sp2 - sp0)
                    sfl = np.linalg.norm(sfn, axis=1, keepdims=True)
                    sfn = sfn / np.maximum(sfl, 1e-10)
                    tp = np.empty((len(sp0) * 3, 3), dtype=np.float64)
                    tp[0::3], tp[1::3], tp[2::3] = sp0, sp1, sp2
                    rim_pos_parts.append(tp)
                    rim_nor_parts.append(np.repeat(sfn, 3, axis=0))
                if rim_pos_parts:
                    tri_pos = np.concatenate(rim_pos_parts, axis=0)
                    tri_nor = np.concatenate(rim_nor_parts, axis=0)
                    target_buckets[bkt].append((tri_pos, tri_nor, rgb_u8))
                    if is_collider:
                        coll_parts.append(tri_pos)
                    kept_nodes += 1
                    raw_tris += len(tri_pos) // 3
                    ext_min = np.minimum(ext_min, tri_pos.min(axis=0))
                    ext_max = np.maximum(ext_max, tri_pos.max(axis=0))
                    all_min = np.minimum(all_min, tri_pos.min(axis=0))
                    all_max = np.maximum(all_max, tri_pos.max(axis=0))
                    continue

        flip = (sx * sy * sz) < 0
        faces = f_local[:, [0, 2, 1]] if flip else f_local

        p0 = vw[faces[:, 0]]
        p1 = vw[faces[:, 1]]
        p2 = vw[faces[:, 2]]
        e1 = p1 - p0
        e2 = p2 - p0
        fn = np.cross(e1, e2)
        fl = np.linalg.norm(fn, axis=1)
        valid = fl > 1e-10
        if not np.any(valid):
            continue
        p0, p1, p2 = p0[valid], p1[valid], p2[valid]
        m = len(p0)

        tri_pos = np.empty((m * 3, 3), dtype=np.float64)
        tri_pos[0::3] = p0
        tri_pos[1::3] = p1
        tri_pos[2::3] = p2

        if n_local is not None and len(n_local) == len(v_local):
            inv_s = np.array([1.0 / (sx or 1.0), 1.0 / (sy or 1.0), 1.0 / (sz or 1.0)], dtype=np.float64)
            nw = (n_local * inv_s) @ R.T
            if door_rot_mat is not None:
                nw = nw @ door_rot_mat.T
            nl = np.linalg.norm(nw, axis=1, keepdims=True)
            nw = nw / np.maximum(nl, 1e-8)
            vf = faces[valid]
            tri_nor = np.empty((m * 3, 3), dtype=np.float64)
            tri_nor[0::3] = nw[vf[:, 0]]
            tri_nor[1::3] = nw[vf[:, 1]]
            tri_nor[2::3] = nw[vf[:, 2]]
        else:
            fn = fn[valid] / fl[valid, None]
            tri_nor = np.repeat(fn, 3, axis=0)

        target_buckets[bkt].append((tri_pos, tri_nor, rgb_u8))
        t_min = tri_pos.min(axis=0)
        t_max = tri_pos.max(axis=0)

        if is_collider:
            if compact_joinery and role in ('window', 'glazing', 'glass', 'step', 'parapet', 'railing', 'balustrade', 'column', 'pillar', 'post', 'coping') and m > 12:
                bv = np.array(t_min, dtype=np.float64) + _BOX_V * np.maximum(t_max - t_min, 1e-3)
                bp = np.empty((len(_BOX_F) * 3, 3), dtype=np.float64)
                bp[0::3], bp[1::3], bp[2::3] = bv[_BOX_F[:, 0]], bv[_BOX_F[:, 1]], bv[_BOX_F[:, 2]]
                coll_parts.append(bp)
            else:
                coll_parts.append(tri_pos)
        elif is_bnd_collider:
            bnd_coll_parts.append(tri_pos)

        if is_bnd:
            # Add recessed -0.45 m foundation plinth skirt beneath ground-level solid boundary walls so they NEVER float on sloped plots!
            if is_bnd_collider and float(t_min[2]) <= -0.48 and float(t_max[2]) >= -0.42:
                skirt_col = _calibrate_rgb_u8('#c9ad85') if slug in _MYVERANDAH_BOUNDARY_SPECS else _calibrate_rgb_u8('#9c968c')
                _append_box_tris(
                    bnd_bucket_tris, None,
                    float(t_min[0]) + 0.008, float(t_min[1]) + 0.008, float(t_min[2]) - 0.45,
                    float(t_max[0]) - 0.008, float(t_max[1]) - 0.008, float(t_min[2]) + 0.02,
                    'plinth', skirt_col, solid=False,
                )
            if owner.startswith('bnd-box-front-wall') and 'planter' in mat_name.lower():
                wall_planter_raw.append((
                    0.5 * float(t_min[0] + t_max[0]),
                    float(t_min[1]) - 0.02,
                    float(t_max[2]),
                    max(0.6, float(t_max[0] - t_min[0])),
                    'u',
                ))
            elif owner.startswith(('va_garden_e_wall_', 'va_garden_n_alley_', 'va_garden_n_ver_')) and owner not in va_planter_seen:
                va_planter_seen.add(owner)
                span_x = float(t_max[0] - t_min[0])
                span_y = float(t_max[1] - t_min[1])
                axis = 'u' if span_x >= span_y else 'v'
                wall_planter_raw.append((
                    0.5 * float(t_min[0] + t_max[0]),
                    0.5 * float(t_min[1] + t_max[1]),
                    float(t_max[2]) + 0.02,
                    max(0.65, max(span_x, span_y)),
                    axis,
                ))
            continue

        all_min = np.minimum(all_min, t_min)
        all_max = np.maximum(all_max, t_max)

        if is_ext:
            kept_nodes += 1
            raw_tris += m
            ext_min = np.minimum(ext_min, t_min)
            ext_max = np.maximum(ext_max, t_max)
            if role in ('plinth', 'step', 'deck', 'porch', 'floor') and not owner.startswith(('driveway', 'site-drive')):
                plinth_z_min = min(plinth_z_min, float(t_min[2]))
            if role == 'wall':
                wall_min = np.minimum(wall_min, t_min)
                wall_max = np.maximum(wall_max, t_max)
            is_front_entry = (
                any(k in owner for k in ('arrival-porch', 'arrival-steps', 'exterior-porch', 'bp2-veranda-steps', 'g-verandah-front'))
                or (owner == 'car_porch' and role == 'step')
            )
            if is_front_entry and t_min[1] < fy0 + 0.25 and t_min[2] < 1.0:
                entry_x_ranges.append((float(t_min[0]), float(t_max[0])))
        else:
            interior_nodes += 1

    if raw_tris == 0:
        raise RuntimeError(f'Showcase villa {slug} produced 0 triangles!')

    cx = 0.5 * (ext_min[0] + ext_max[0])
    cy = 0.5 * (ext_min[1] + ext_max[1])
    z_ground = plinth_z_min if plinth_z_min < 1e8 else float(ext_min[2])
    offset = np.array([cx, cy, z_ground], dtype=np.float64)

    lo = all_min - offset
    hi = all_max - offset
    span = np.maximum(hi - lo, 1e-4)

    if wall_min[0] < 1e8:
        core_u0 = max(fx0, float(wall_min[0])) - cx + 0.14
        core_v0 = max(fy0, float(wall_min[1])) - cy + 0.14
        core_u1 = min(fx1, float(wall_max[0])) - cx - 0.14
        core_v1 = min(fy1, float(wall_max[1])) - cy - 0.14
    else:
        core_u0 = fx0 - cx + 0.25
        core_v0 = fy0 - cy + 0.25
        core_u1 = fx1 - cx - 0.25
        core_v1 = fy1 - cy - 0.25
    core_bounds = [
        round(float(core_u0), 3),
        round(float(core_v0), 3),
        round(float(core_u1), 3),
        round(float(core_v1), 3),
    ]

    if entry_x_ranges:
        ent_u0 = min(r[0] for r in entry_x_ranges) - cx
        ent_u1 = max(r[1] for r in entry_x_ranges) - cx
        entry_u = 0.5 * (ent_u0 + ent_u1)
        half_open = max(1.75, 0.5 * (ent_u1 - ent_u0) + 0.35)
        entry_span = [round(float(entry_u - half_open), 3), round(float(entry_u + half_open), 3)]
    else:
        entry_u = 0.0
        entry_span = [-1.9, 1.9]

    walk_meta = sc.get('walk') or {}
    walk_floors: list[dict[str, Any]] = []
    for wf in walk_meta.get('floors') or []:
        wp = wf.get('position')
        if not wp or len(wp) < 3:
            continue
        walk_floors.append({
            'floor': int(wf.get('floor', 0)),
            'roomId': str(wf.get('room_id') or f"floor-{wf.get('floor', 0)}"),
            'pos': [
                round(float(wp[0] - cx), 3),
                round(float(wp[1] - cy), 3),
                round(float(wp[2] - z_ground), 3),
            ],
            'yawDeg': float(wf.get('yaw_deg', 0.0)),
        })
    fh = float(sc.get('floor_height') or 3.3)
    roof_z_est = 2.0 * fh - z_ground
    if not any(wf['floor'] >= 2 for wf in walk_floors) and coll_parts:
        c_all = (np.concatenate(coll_parts, axis=0) - offset).reshape(-1, 3, 3)
        cn = np.cross(c_all[:, 1] - c_all[:, 0], c_all[:, 2] - c_all[:, 0])
        cl = np.linalg.norm(cn, axis=1)
        cz = c_all[:, :, 2].mean(axis=1)
        up_roof = (cn[:, 2] / np.maximum(cl, 1e-9) > 0.85) & (cl > 4.0) & (cz > roof_z_est - 0.5) & (cz < roof_z_est + 0.8)
        if np.any(up_roof):
            rc = c_all[up_roof].mean(axis=1)
            best_i = int(np.argmin(rc[:, 1]))
            rp = rc[best_i]
            walk_floors.append({
                'floor': 2,
                'roomId': 'roof-terrace',
                'pos': [round(float(rp[0]), 3), round(float(rp[1]), 3), round(float(rp[2]), 3)],
                'yawDeg': 180.0,
            })
        else:
            walk_floors.append({
                'floor': 2,
                'roomId': 'roof-terrace',
                'pos': [round(float(entry_u), 3), round(float(core_v0 + 2.2), 3), round(float(roof_z_est), 3)],
                'yawDeg': 180.0,
            })

    buckets_meta, compressed, total_verts, total_tris, raw_bytes = _pack_buckets_binary(bucket_tris, offset, lo, span)
    b64 = base64.b64encode(compressed).decode('ascii')
    collider_meta = _pack_collider_binary(coll_parts, offset, lo, span)

    int_buckets_meta, int_compressed, int_verts, int_tris, int_raw_bytes = _pack_buckets_binary(
        interior_tris, offset, lo, span
    )
    interior_rel = f'villas/interiors/{slug}.json'
    if int_tris > 0:
        INTERIOR_CACHE_DIR.mkdir(parents=True, exist_ok=True)
        interior_payload = {
            'schema': 'vlc.showcase-interior/1',
            'id': slug,
            'min': [round(float(lo[0]), 4), round(float(lo[1]), 4), round(float(lo[2]), 4)],
            'size': [round(float(span[0]), 4), round(float(span[1]), 4), round(float(span[2]), 4)],
            'nodes': interior_nodes,
            'verts': int_verts,
            'tris': int_tris,
            'rawBytes': int_raw_bytes,
            'gzBytes': len(int_compressed),
            'buckets': int_buckets_meta,
            'binZlibB64': base64.b64encode(int_compressed).decode('ascii'),
        }
        (INTERIOR_CACHE_DIR / f'{slug}.json').write_text(
            json.dumps(interior_payload, separators=(',', ':'), sort_keys=True),
            encoding='utf-8',
        )

    # Pack the house's OWN separate compound boundary wall pack!
    if slug == 'bungalow-part-2':
        boundary_pack = _build_bp2_heritage_compound_boundary(offset)
    elif bnd_bucket_tris:
        if slug == 'villa-aurelia':
            # Add recessed -0.45 m ground plinth skirts around Villa Aurelia's 4 outer walls + matching Jaisalmer
            # 2-step ceremonial entrance stairs across the wide main gate (eliminating the 36 cm plinth drop-off!).
            c_va_plinth = _calibrate_rgb_u8('#9a948a')
            c_jais_a = _calibrate_rgb_u8('#dca05a')
            c_jais_b = _calibrate_rgb_u8('#e5ad6a')
            # Perimeter recessed skirts (strictly below z_ground = -0.60)
            _append_box_tris(bnd_bucket_tris, None, -0.01, -0.01, z_ground - 0.45, 7.26, 0.16, z_ground + 0.02, 'plinth', c_va_plinth)
            _append_box_tris(bnd_bucket_tris, None, -0.01, 0.14, z_ground - 0.45, 0.14, 15.25, z_ground + 0.02, 'plinth', c_va_plinth)
            _append_box_tris(bnd_bucket_tris, None, 0.00, 15.10, z_ground - 0.45, 12.21, 15.26, z_ground + 0.02, 'plinth', c_va_plinth)
            _append_box_tris(bnd_bucket_tris, None, 12.04, 3.25, z_ground - 0.45, 12.21, 15.25, z_ground + 0.02, 'plinth', c_va_plinth)
            # Ceremonial 2-step Jaisalmer gold entry stairs across wide main front gate (x=[7.27, 10.29], y=[-0.52, 0.08])
            # smoothly climbing z=-0.60 -> -0.47 -> -0.34 -> car_porch (-0.22)!
            _append_box_tris(bnd_bucket_tris, bnd_coll_parts, 7.27, -0.52, z_ground - 0.08, 10.29, -0.25, -0.47, 'jaisalmer', c_jais_a, solid=True)
            _append_box_tris(bnd_bucket_tris, bnd_coll_parts, 7.27, -0.25, z_ground - 0.08, 10.29, 0.08, -0.34, 'jaisalmer', c_jais_b, solid=True)
            _append_box_tris(bnd_bucket_tris, bnd_coll_parts, 7.27, 0.00, -0.36, 10.29, 0.14, -0.23, 'jaisalmer', c_jais_a, solid=True)

        wall_planters = [
            [
                round(float(px - cx), 3),
                round(float(py - cy), 3),
                round(float(pz - z_ground), 3),
                round(float(pw), 2),
                ax,
            ]
            for (px, py, pz, pw, ax) in wall_planter_raw
        ]
        gate_openings: list[list[float]] = []
        for g_boxes in gate_boxes_by_owner.values():
            gx0 = min(b[0] for b in g_boxes)
            gx1 = max(b[1] for b in g_boxes)
            gy_mid = 0.5 * (min(b[2] for b in g_boxes) + max(b[3] for b in g_boxes))
            if gx1 - gx0 >= 0.65:
                gate_openings.append([round(float(gx0 - cx), 3), round(float(gx1 - cx), 3), round(float(gy_mid - cy), 3)])
        gate_openings.sort(key=lambda g: g[0])
        boundary_pack = _pack_boundary_pack(bnd_bucket_tris, bnd_coll_parts, offset, wall_planters, gate_openings, source_baked=True)
    elif slug in _MYVERANDAH_BOUNDARY_SPECS:
        boundary_pack = _build_myverandah_compound_boundary(_MYVERANDAH_BOUNDARY_SPECS[slug], offset)
    else:
        boundary_pack = None

    return {
        'id': slug,
        'title': cfg['title'],
        'subtitle': cfg['subtitle'],
        'walkable': True,
        'hasOwnBoundary': bool(boundary_pack),
        'min': [round(float(lo[0]), 4), round(float(lo[1]), 4), round(float(lo[2]), 4)],
        'size': [round(float(span[0]), 4), round(float(span[1]), 4), round(float(span[2]), 4)],
        'footprint': [round(float(ext_max[0] - ext_min[0]), 2), round(float(ext_max[1] - ext_min[1]), 2)],
        'height': round(float(ext_max[2] - z_ground), 2),
        'coreBounds': core_bounds,
        'skirtTopZ': 0.0,
        'entryU': round(float(entry_u), 3),
        'entrySpan': entry_span,
        'boundary': boundary_pack,
        'walkFloors': walk_floors,
        'interiorAsset': interior_rel if int_tris > 0 else None,
        'interiorStats': {'verts': int_verts, 'tris': int_tris, 'gzBytes': len(int_compressed)},
        'collider': collider_meta,
        'keptNodes': kept_nodes,
        'verts': total_verts,
        'tris': total_tris,
        'rawBytes': raw_bytes,
        'gzBytes': len(compressed),
        'buckets': buckets_meta,
        'binZlibB64': b64,
    }


_CACHE_FALLBACK_BOUNDS: dict[str, dict[str, Any]] = {
    'grand-40x60-duplex': {
        'coreBounds': [-4.456, -5.327, 4.456, 7.682],
        'skirtTopZ': 0.0,
        'entryU': -0.971,
        'entrySpan': [-3.016, 1.074],
    },
    'coastal-mediterranean-villa': {
        'coreBounds': [-5.98, -8.117, 5.98, 9.487],
        'skirtTopZ': 0.0,
        'entryU': 3.062,
        'entrySpan': [0.572, 5.553],
    },
}


def _upgrade_cached_showcase_entry(slug: str, entry: dict[str, Any]) -> dict[str, Any]:
    """Idempotently ensure cached entry has flush ground, unburied pools, coreBounds, and authentic boundary pack."""
    out = dict(entry)
    m0, m1, m2 = out['min']
    s0, s1, s2 = out['size']
    raw = zlib.decompress(base64.b64decode(out['binZlibB64']))

    tank_bb = None
    for b in out['buckets']:
        if b['bucket'] == 'poolWater':
            vc, ic = b['vcount'], b['icount']
            pq = np.frombuffer(raw, dtype=np.uint16, count=vc * 3, offset=b['pos']).reshape(vc, 3)
            pos = np.column_stack([m0 + pq[:, 0] / 65535.0 * s0, m1 + pq[:, 1] / 65535.0 * s1, m2 + pq[:, 2] / 65535.0 * s2])
            idx = np.frombuffer(raw, dtype=np.uint16 if b['idxType'] == 'u16' else np.uint32, count=ic, offset=b['idx']).reshape(-1, 3)
            hi = pos[idx, 2].mean(axis=1) > 4.0
            if hi.any():
                tp = pos[idx[hi]].reshape(-1, 3)
                tank_bb = (
                    float(tp[:, 0].min()), float(tp[:, 0].max()),
                    float(tp[:, 1].min()), float(tp[:, 1].max()),
                    float(tp[:, 2].min()), float(tp[:, 2].max()),
                )

    if tank_bb is not None:
        chunks = bytearray()
        new_buckets = []
        total_verts = 0
        total_tris = 0
        max_kept_z = m2
        for b in out['buckets']:
            vc, ic = b['vcount'], b['icount']
            pq = np.frombuffer(raw, dtype=np.uint16, count=vc * 3, offset=b['pos']).reshape(vc, 3)
            nq = np.frombuffer(raw, dtype=np.int8, count=vc * 3, offset=b['nor']).reshape(vc, 3)
            cq = np.frombuffer(raw, dtype=np.uint8, count=vc * 3, offset=b['col']).reshape(vc, 3)
            idx_dt = np.uint16 if b['idxType'] == 'u16' else np.uint32
            idx = np.frombuffer(raw, dtype=idx_dt, count=ic, offset=b['idx']).reshape(-1, 3)
            pos = np.column_stack([m0 + pq[:, 0] / 65535.0 * s0, m1 + pq[:, 1] / 65535.0 * s1, m2 + pq[:, 2] / 65535.0 * s2])

            keep = np.ones(len(idx), dtype=bool)
            if b['bucket'] == 'poolWater':
                keep = pos[idx, 2].mean(axis=1) <= 4.0
            elif b['bucket'] == 'bronze':
                tpts = pos[idx]
                in_xy = (
                    (tpts[:, :, 0].min(axis=1) >= tank_bb[0] - 0.20)
                    & (tpts[:, :, 0].max(axis=1) <= tank_bb[1] + 0.20)
                    & (tpts[:, :, 1].min(axis=1) >= tank_bb[2] - 0.20)
                    & (tpts[:, :, 1].max(axis=1) <= tank_bb[3] + 0.20)
                )
                in_z = (
                    (tpts[:, :, 2].min(axis=1) >= tank_bb[4] - 0.70)
                    & (tpts[:, :, 2].max(axis=1) <= tank_bb[5] + 0.10)
                )
                keep = ~(in_xy & in_z)

            kept_idx = idx[keep]
            if len(kept_idx) == 0:
                continue
            used_v, remapped = np.unique(kept_idx.ravel(), return_inverse=True)
            u_pq = np.ascontiguousarray(pq[used_v])
            u_nq = np.ascontiguousarray(nq[used_v])
            u_cq = np.ascontiguousarray(cq[used_v])
            max_kept_z = max(max_kept_z, float(pos[used_v, 2].max()))
            n_vc = len(used_v)
            n_ic = len(remapped)
            n_it = 'u16' if n_vc <= 65535 else 'u32'
            n_idx = remapped.astype(np.uint16 if n_it == 'u16' else np.uint32)

            while len(chunks) % 4:
                chunks.append(0)
            p_off = len(chunks); chunks.extend(u_pq.tobytes())
            n_off = len(chunks); chunks.extend(u_nq.tobytes())
            c_off = len(chunks); chunks.extend(u_cq.tobytes())
            while len(chunks) % 4:
                chunks.append(0)
            i_off = len(chunks); chunks.extend(n_idx.tobytes())

            new_buckets.append({
                'bucket': b['bucket'],
                'vcount': int(n_vc),
                'icount': int(n_ic),
                'idxType': n_it,
                'pos': p_off,
                'nor': n_off,
                'col': c_off,
                'idx': i_off,
            })
            total_verts += n_vc
            total_tris += n_ic // 3

        compressed = zlib.compress(bytes(chunks), level=9)
        out['buckets'] = new_buckets
        out['verts'] = total_verts
        out['tris'] = total_tris
        out['rawBytes'] = len(chunks)
        out['gzBytes'] = len(compressed)
        out['binZlibB64'] = base64.b64encode(compressed).decode('ascii')
        out['height'] = round(max_kept_z, 2)

    if out['min'][2] < -0.02:
        dz = round(-out['min'][2], 4)
        out['min'] = [out['min'][0], out['min'][1], 0.0]
        out['height'] = round(float(out['height']) + dz, 2)

    fb = _CACHE_FALLBACK_BOUNDS.get(slug)
    if fb:
        out.setdefault('coreBounds', list(fb['coreBounds']))
        out.setdefault('skirtTopZ', fb['skirtTopZ'])
        out.setdefault('entryU', fb['entryU'])
        out.setdefault('entrySpan', list(fb['entrySpan']))

    # Attach exact source-verified MyVerandah authentic compound boundary pack only when not already fresh source-baked
    if slug in _MYVERANDAH_BOUNDARY_SPECS and not (out.get('boundary') or {}).get('sourceBaked'):
        mspec = _MYVERANDAH_BOUNDARY_SPECS[slug]
        out['boundary'] = _build_myverandah_compound_boundary(
            mspec, np.asarray(mspec['offset'], dtype=np.float64),
        )
        out['hasOwnBoundary'] = True

    return out


def build_showcase_villas_pack(use_cache_fallback: bool = True) -> dict[str, Any]:
    """Bake all 4 user-approved showcase villas; read deterministic cache if sibling repo is absent."""
    villas: dict[str, Any] = {}
    missing_sources: list[str] = []
    for slug, cfg in SHOWCASE_SOURCES.items():
        if any(_safe_is_file(p) for p in cfg['paths']):
            try:
                villas[slug] = bake_single_showcase_villa(slug)
                continue
            except OSError:
                pass
        missing_sources.append(slug)

    if missing_sources:
        if use_cache_fallback and CACHE_PATH.is_file():
            cached = json.loads(CACHE_PATH.read_text(encoding='utf-8'))
            for slug in missing_sources:
                if slug in cached.get('villas', {}):
                    villas[slug] = _upgrade_cached_showcase_entry(slug, cached['villas'][slug])
                else:
                    raise FileNotFoundError(f'Missing showcase villa source and cache entry: {slug}')
        else:
            raise FileNotFoundError(f'Missing showcase villa sources: {missing_sources}')

    pack = {
        'schema': 'vlc.showcase-villas/1',
        'villas': villas,
    }
    CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
    CACHE_PATH.write_text(json.dumps(pack, separators=(',', ':'), sort_keys=True), encoding='utf-8')
    return pack


if __name__ == '__main__':
    pack = build_showcase_villas_pack()
    tot_tris = tot_verts = tot_gz = 0
    for k, v in pack['villas'].items():
        tot_tris += v['tris']
        tot_verts += v['verts']
        tot_gz += v['gzBytes']
        bnd = v.get('boundary') or {}
        print(
            f"{k:28s} | house={v['footprint'][0]:5.2f}x{v['footprint'][1]:5.2f}m h={v['height']:4.2f}m "
            f"| ext={v['tris']:6,d}t ({v['gzBytes']/1024:5.1f}KB) "
            f"| bnd={bnd.get('tris', 0):5,d}t ({bnd.get('gzBytes', 0)/1024:4.1f}KB) fp={bnd.get('footprint')} "
            f"planters={len(bnd.get('wallPlanters', []))} gates={len(bnd.get('gateOpenings', []))}"
        )
    print(f"TOTAL: {tot_tris:,d} house tris, {tot_verts:,d} verts, {tot_gz/1024:.1f} KB zlib ({len(json.dumps(pack))/1024:.1f} KB JSON)")
