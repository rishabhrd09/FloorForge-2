"""Tirumala 11: Serene, Minimalist & Photorealistic Warm Jaisalmer/Jodhpur Stone
Luxury Villa Evolution of Tirumala 9.

Preserves 100.0% of Tirumala 9's exact three-floor layout, room polygons, structural walls,
openings, dimensions, widened 4' north gully, wall-free connected Drawing–Living grand hall,
backless dual-sided sofa, 60/40 Home ICU west TV wall & 3-panel glass slider, 75% verandah
glass slider, 9'0" panoramic east window, stepped-down car porch, open-plan kitchen, widened
dining atrium, and upper terraces — while elevating the entire residence into a calm, spacious,
photorealistic modern Indian luxury home:

1. Photorealistic Outer Colony + Signature Terracotta Red Hex Paths:
   - Uses FloorForge's photorealistic Tirumala Colony neighborhood (concrete carriageways with
     precast storm-drain slabs, realistic multi-storey neighboring residences, mature colony
     trees, landscaped opposite colony park & pergola, and working `Site: Existing plot` toggle)
     enhanced with opt-in `redHexPaths = True` terracotta red hexagonal pavers across all street
     verges, the 4' north gully walkway, car porch, east arrival setback, and west gully.
2. Modern Architectural Boundary Wall & Quiet-Luxury Exterior:
   - Sunlit warm-ivory architectural lime plaster paired with honed Jaisalmer / Jodhpur
     golden-ochre muted sandstone plinths, cantilevered copings, recessed shadow reveals,
     and sleek warm oiled-teak horizontal louver inserts across the north gully & east-south
     compound walls; monolithic sandstone-clad gate piers with bronze reveal accents and
     minimalist architectural LED pillar lamps; clean slim matte-bronze window frames with
     Jaisalmer sandstone sills & understated chhajjas (zero garish blue shutters or domes);
     warm Burma-teak exterior & interior doors; and minimalist up/down matte-bronze sconces.
3. Warm Muted Jaisalmer / Jodhpur Golden-Ochre Stone Flooring (Inside & Out):
   - Seamless large-format honed pale-golden Jaisalmer stone across Drawing Room, Living Hall,
     Dining Atrium, Kitchen, and upper galleries with whisper-thin muted golden-sandstone
     perimeter borders; warm honed Jodhpur golden sandstone on the North Verandah, terraces,
     stairs, and roof deck; calm pale honed Jaisalmer limestone in the Home ICU; natural warm
     Burma-teak wide-plank hardwood in all bedrooms, dressing, study, and office; and twin
     Bungalow Central front verandah velvet lawn courts with valid 3D curved grass blades.
4. Elegant, Spacious & Minimalist Luxury Modular Kitchen & Calm Interiors:
   - Handleless matte cashmere-sand cabinetry, oiled Burma-teak fluted waterfall island,
     seamless honed Taj Mahal cream-gold quartzite worktops & full-height slab backsplash,
     brushed champagne-brass Gola profiles & faucet, matte-champagne built-in fridge, and a
     sleek plaster-and-champagne-brass range hood with uncluttered sightlines (no heavy hanging
     kitchen lanterns). Calm neutral linen, oatmeal, taupe & muted terracotta upholstery,
     minimalist bookmatched Jaisalmer stone 75" TV feature wall, fluted warm sandstone dining
     relief panels, solid teak & honed-marble dining set with cane chairs, ultra-clear glass
     & teak atrium bridge railings, and a minimalist 3-ring brushed champagne-brass chandelier.
"""
from __future__ import annotations

import copy
import json
import math
import random
from pathlib import Path

import numpy as np
import trimesh
from shapely.geometry import LineString, Point, Polygon, box

from .bp2_verandah_style import (
    _beam_owned,
    _lathe,
    _rbox,
)
from .scene_kit import Kit as SceneKit
from .spaces import NON_WALKABLE, OUTDOOR
from .tirumala_7 import (
    FLOOR_H_MM,
    FT,
    PLINTH_M,
    PLINTH_MM,
    WALL_MM,
    box_m,
    local_m,
)
from .tirumala_9 import (
    DRAWING_NORTH_WALL_Y_FT,
    ICU_NORTH_SLIDER_SPAN_FT,
    ICU_NORTH_SLIDER_WIDTH_FT,
    ICU_WALL_LEN_FT,
    ICU_WEST_OPAQUE_RATIO,
    ICU_WEST_SLIDER_RATIO,
    ICU_WEST_SLIDER_SPAN_FT,
    ICU_WEST_SLIDER_WIDTH_FT,
    SLIDER_HEIGHT_MM,
    build_tirumala_9_plan_reference,
    compile_tirumala_9_plan,
    coordinate_levels as _coordinate_levels_t9,
    make_tirumala_9_scene,
)

__all__ = [
    'DRAWING_NORTH_WALL_Y_FT',
    'FLOOR_H_MM',
    'FT',
    'ICU_NORTH_SLIDER_SPAN_FT',
    'ICU_NORTH_SLIDER_WIDTH_FT',
    'ICU_WALL_LEN_FT',
    'ICU_WEST_OPAQUE_RATIO',
    'ICU_WEST_SLIDER_RATIO',
    'ICU_WEST_SLIDER_SPAN_FT',
    'ICU_WEST_SLIDER_WIDTH_FT',
    'PLINTH_MM',
    'SLIDER_HEIGHT_MM',
    'WALL_MM',
    'build_tirumala_11_plan_reference',
    'compile_tirumala_11_plan',
    'coordinate_levels',
    'local_m',
    'make_tirumala_11_scene',
]

FT_M = 0.3048  # Metres per foot (note: tirumala_7.FT is 304.8 mm)

# ---------------------------------------------------------------------------
# Curated Minimalist Warm Jaisalmer / Jodhpur Stone & Quiet-Luxury Palette
# ---------------------------------------------------------------------------

T11_MATERIALS: dict[str, dict] = {
    # Exterior & interior warm architectural lime-plaster stucco
    't11-stucco-white': {
        'color': '#f4efe6', 'alt': '#eae2d4', 'roughness': 0.86,
        'texture': 'plaster', 'kind': 'render', 'seed': 111,
    },
    't11-interior-plaster': {
        'color': '#f5f0e7', 'alt': '#ebe3d5', 'roughness': 0.88,
        'texture': 'plaster', 'kind': 'render', 'seed': 112,
    },
    # Honed Jaisalmer / Jodhpur golden-ochre muted warm sandstone family
    't11-jaisalmer-clad': {
        'color': '#d2b68a', 'alt': '#bc9d6f', 'roughness': 0.68,
        'texture': 'stone', 'kind': 'stoneclad', 'tile_m': [1.35, 1.35], 'params': [7.0], 'seed': 113,
    },
    't11-jaisalmer-trim': {
        'color': '#d8be93', 'alt': '#c3a578', 'roughness': 0.54,
        'texture': 'stone', 'kind': 'stone', 'tile_m': [1.4, 1.4], 'seed': 115,
    },
    't11-jaisalmer-stair': {
        'color': '#d3b686', 'alt': '#be9f6e', 'roughness': 0.44,
        'texture': 'stone', 'kind': 'stone', 'tile_m': [1.4, 1.4], 'clearcoat': 0.14, 'clearcoat_roughness': 0.26, 'seed': 116,
    },
    't11-jaisalmer-honed': {
        'color': '#e8dac0', 'alt': '#d9c7a6', 'roughness': 0.28,
        'kind': 'tile', 'tile_m': [1.50, 1.50], 'params': [2.0, 0.005, 0.18, 0.46],
        'clearcoat': 0.16, 'clearcoat_roughness': 0.22, 'seed': 131,
    },
    't11-jaisalmer-outdoor': {
        'color': '#d9c39b', 'alt': '#c5ac80', 'roughness': 0.54,
        'kind': 'tile', 'tile_m': [1.20, 1.20], 'params': [2.0, 0.007, 0.22, 0.50],
        'clearcoat': 0.08, 'clearcoat_roughness': 0.34, 'seed': 132,
    },
    't11-jaisalmer-pale': {
        'color': '#ede4d3', 'alt': '#dfd3bd', 'roughness': 0.26,
        'texture': 'stone', 'kind': 'marble', 'tile_m': [1.5, 1.5], 'clearcoat': 0.18, 'clearcoat_roughness': 0.20, 'seed': 134,
    },
    't11-jaisalmer-inlay': {
        'color': '#c5a574', 'alt': '#ad8d5d', 'roughness': 0.36,
        'texture': 'stone', 'kind': 'stone', 'tile_m': [1.2, 1.2], 'clearcoat': 0.16, 'clearcoat_roughness': 0.22, 'seed': 137,
    },
    't11-jaisalmer-panel': {
        'color': '#dec9a4', 'alt': '#c8af84', 'roughness': 0.50,
        'texture': 'stone', 'kind': 'stone', 'tile_m': [1.4, 1.4], 'seed': 117,
    },
    't11-roof-stone': {
        'color': '#dfd0b4', 'alt': '#cdbba0', 'roughness': 0.68,
        'kind': 'paver', 'tile_m': [2.0, 2.0], 'params': [4.0, 4.0, 0.005, 0.0], 'seed': 139,
    },
    # Terracotta Red Hexagonal Footpaths (used wherever possible outdoors)
    't11-hex-red': {
        'color': '#9e594b', 'alt': '#84483c', 'roughness': 0.78,
        'kind': 'hexpaver', 'tile_m': [1.0, 0.866], 'params': [4.0, 2.0, 0.06, 0.0], 'seed': 127,
    },
    # Natural warm Burma teak hardwood, metals & bathroom stone
    't11-floor-teak-plank': {
        'color': '#a47a52', 'alt': '#8a633f', 'roughness': 0.40,
        'kind': 'woodfloor', 'tile_m': [2.4, 1.14], 'params': [6.0, 0.016], 'seed': 135,
    },
    't11-floor-bath-stone': {
        'color': '#ddd0b9', 'alt': '#c8b89c', 'roughness': 0.62,
        'kind': 'stone', 'tile_m': [1.2, 1.2], 'seed': 136,
    },
    't11-teak-warm': {
        'color': '#8b5f3a', 'alt': '#6f492a', 'roughness': 0.46,
        'texture': 'wood', 'kind': 'wood', 'tile_m': [1.2, 1.2], 'seed': 124,
    },
    't11-teak-dark': {
        'color': '#543722', 'alt': '#3e2818', 'roughness': 0.48,
        'texture': 'wood', 'kind': 'wood', 'tile_m': [1.2, 1.2], 'seed': 125,
    },
    't11-cane-weave': {
        'color': '#ceb182', 'alt': '#aa8856', 'roughness': 0.72,
        'kind': 'chick', 'tile_m': [0.55, 0.55], 'params': [48.0, 4.0], 'seed': 126,
    },
    't11-brass-champagne': {
        'color': '#c5a66c', 'alt': '#ae8f54', 'roughness': 0.30, 'metallic': 0.76,
        'kind': 'brushed', 'params': [0.30], 'seed': 121,
    },
    't11-bronze-matte': {
        'color': '#32302d', 'roughness': 0.36, 'metallic': 0.42, 'kind': 'metal', 'params': [0.36], 'seed': 122,
    },
    # Minimalist, Spacious Luxury Modular Kitchen Materials (Zero loud color!)
    't11-kitchen-cashmere': {
        'color': '#cabfad', 'roughness': 0.34, 'clearcoat': 0.18, 'clearcoat_roughness': 0.24,
    },
    't11-kitchen-quartzite': {
        'color': '#f1eadc', 'alt': '#d5c19f', 'roughness': 0.20,
        'kind': 'marble', 'tile_m': [1.6, 1.6], 'clearcoat': 0.28, 'clearcoat_roughness': 0.14, 'seed': 141,
    },
    't11-chimney-plaster': {
        'color': '#f2ebde', 'alt': '#e4d9c6', 'roughness': 0.80,
        'kind': 'render', 'seed': 143,
    },
    't11-fridge-champagne': {
        'color': '#cbc4b7', 'alt': '#b4ac9d', 'roughness': 0.28, 'metallic': 0.64,
        'kind': 'brushed', 'params': [0.28], 'seed': 144,
    },
    # Calm Minimalist Upholstery, Rugs, Stone Planters & Gallery Art
    't11-velvet-terracotta': {
        'color': '#b56548', 'roughness': 0.78, 'kind': 'fabric', 'params': [120.0], 'sheen': 0.72, 'seed': 151,
    },
    't11-linen-ivory': {
        'color': '#f2ece0', 'roughness': 0.88, 'kind': 'fabric', 'params': [135.0], 'sheen': 0.42, 'seed': 153,
    },
    't11-linen-oatmeal': {
        'color': '#d8cab4', 'roughness': 0.86, 'kind': 'fabric', 'params': [130.0], 'sheen': 0.45, 'seed': 154,
    },
    't11-linen-taupe': {
        'color': '#a99a86', 'roughness': 0.84, 'kind': 'fabric', 'params': [125.0], 'sheen': 0.50, 'seed': 152,
    },
    't11-rug-sand': {
        'color': '#e3d7c3', 'alt': '#ccbba0', 'roughness': 0.94,
        'kind': 'rug', 'tile_m': [1.4, 1.4], 'seed': 155,
    },
    't11-bed-linen': {
        'color': '#f6f1e6', 'roughness': 0.88, 'kind': 'fabric', 'params': [140.0], 'seed': 156,
    },
    't11-art-canvas': {'color': '#efe8da', 'roughness': 0.88, 'kind': 'fabric', 'seed': 157},
    't11-art-ochre': {'color': '#c7a471', 'roughness': 0.80},
    't11-art-terracotta': {'color': '#b46a4e', 'roughness': 0.80},
    't11-art-warm-stone': {'color': '#9f9280', 'roughness': 0.80},
    't11-art-charcoal': {'color': '#494540', 'roughness': 0.82},
    # Velvet 3D lawns, natural sandstone & clay planters, warm architectural LED glow
    't11-lawn-velvet': {
        'color': '#567b38', 'alt': '#6f9347', 'roughness': 0.90,
        'kind': 'grass', 'tile_m': [2.2, 2.2], 'seed': 161,
    },
    't11-terracotta-pot': {'color': '#b76d4b', 'roughness': 0.78},
    't11-planter-sandstone': {
        'color': '#e4d8c3', 'alt': '#d0c0a4', 'roughness': 0.68,
        'texture': 'stone', 'kind': 'stone', 'tile_m': [0.9, 0.9], 'seed': 162,
    },
    't11-warm-glow': {
        'color': '#ffe6b3', 'roughness': 0.22, 'emission': 1.35, 'lumen_scale': 7.5,
    },
    't11-boug-magenta': {'color': '#cf3673', 'roughness': 0.70},
    't11-boug-blush': {'color': '#e989ab', 'roughness': 0.74},
    't11-clear-glass': {
        'color': '#dfecee', 'roughness': 0.02, 'alpha': 0.14, 'glassOpacity': 0.13,
        'glassReflectivity': 0.36, 'glassEnv': 1.2, 'metallic': 0.0, 'kind': 'glass',
    },
}


# ---------------------------------------------------------------------------
# Plan Reference & Compilation (100% Exact Tirumala 9 Geometry Preserved)
# ---------------------------------------------------------------------------

def build_tirumala_11_plan_reference(src_ref: dict) -> dict:
    """Derive Tirumala 11's plan-reference strictly from Tirumala 9 with zero layout edits."""
    ref = build_tirumala_9_plan_reference(src_ref)
    ref['sample_id'] = 'tirumala-11'
    ref['based_on'] = 'tirumala-9'
    ref['inspired_by'] = ['tirumala-9', 'tirumala-10', 'bungalow-part-2', 'jaisalmer-minimal-luxury']
    ref['tirumala_11_aesthetics'] = {
        'layout_invariant': '100% exact Tirumala 9 rooms, walls, openings, sliders & 4 ft north gully preserved',
        'exterior': 'Warm ivory lime plaster, honed Jaisalmer golden-ochre muted sandstone plinths/sills/copings, slim matte-bronze frames, oiled Burma-teak doors & soffits, minimalist up/down bronze sconces',
        'boundary_wall': 'Modern architectural compound wall with honed Jaisalmer sandstone base & pilasters, warm ivory recessed bays, oiled-teak horizontal louver inserts, bronze shadow reveals & LED gate-pier pillar lamps',
        'verandah_and_paths': 'Terracotta red hexagonal footpaths across street verges, 4 ft north gully, car porch, east setback & west gully; honed golden Jaisalmer sandstone verandah with twin Bungalow Central 3D velvet lawn courts',
        'flooring': 'Seamless large-format honed pale-golden Jaisalmer stone in grand hall, dining, kitchen & galleries; honed Jodhpur sandstone outdoors & on stairs; pale limestone in Home ICU; warm Burma-teak hardwood in bedrooms/office',
        'kitchen': 'Minimalist handleless matte cashmere-sand cabinetry, oiled Burma-teak fluted waterfall island, seamless Taj Mahal cream-gold quartzite worktop & slab backsplash, brushed champagne-brass Gola profiles & minimalist plaster hood',
        'surroundings': 'Photorealistic Tirumala Colony residential neighborhood (concrete roads, drain slabs, neighboring Indian homes, opposite park & trees) enhanced with terracotta red hexagonal footpaths & lush 3D grass verges',
    }
    return ref


def _load_default_t11_reference() -> dict:
    root = Path(__file__).resolve().parents[1]
    t9_path = root / 'examples/gallery/tirumala-9/plan-reference.json'
    if t9_path.exists():
        return build_tirumala_11_plan_reference(json.loads(t9_path.read_text()))
    t7_path = root / 'examples/gallery/tirumala-7/plan-reference.json'
    return build_tirumala_11_plan_reference(json.loads(t7_path.read_text()))


def coordinate_levels(b: dict, plan: dict) -> None:
    """Coordinate three-floor geometry using Tirumala 9's exact coordinates and tag tirumala11."""
    _coordinate_levels_t9(b, plan)
    b['planning']['tirumala11'] = True
    b['planning']['designEdition'] = 'tirumala-11-jaisalmer-minimal-villa'


def compile_tirumala_11_plan(intent: dict) -> dict:
    """Compile Tirumala 11 using Tirumala 9's exact 50' x 40' rooms, walls & openings."""
    cp = copy.deepcopy(intent['customPlan'])
    meta = cp.setdefault('tirumalaMeta', {})
    raw_ref = meta.get('planReference')
    meta['planReference'] = build_tirumala_11_plan_reference(raw_ref) if raw_ref else _load_default_t11_reference()
    meta['projectId'] = 'tirumala-11'
    patched_intent = {**intent, 'customPlan': cp}
    b = compile_tirumala_9_plan(patched_intent)
    b['planning']['tirumala11'] = True
    b['planning']['designEdition'] = 'tirumala-11-jaisalmer-minimal-villa'
    return b


# ---------------------------------------------------------------------------
# Architectural & Aesthetic Geometry Helpers
# ---------------------------------------------------------------------------

def _add_modern_wall_sconce(
    k: SceneKit,
    wx: float,
    wy: float,
    wz: float,
    nx: float,
    ny: float,
    floor: int,
    owner: str,
    power: float = 9.0,
) -> None:
    """Sleek modern matte-bronze architectural up/down cylinder wall sconce with champagne-brass trim."""
    # Flush mounting backplate
    k.node(k.cube, 't11-bronze-matte', (wx + nx * 0.012, wy + ny * 0.012, wz),
           (0.024 if abs(nx) > 0.5 else 0.064, 0.064 if abs(nx) > 0.5 else 0.024, 0.16),
           floor=floor, role='fixture', owner=owner)
    # Compact cylindrical matte-bronze diffuser housing projecting cleanly 7 cm from wall
    lx, ly = wx + nx * 0.068, wy + ny * 0.068
    k.node(k.cyl, 't11-bronze-matte', (lx, ly, wz), (0.044, 0.044, 0.24),
           floor=floor, role='fixture', owner=owner)
    # Brushed champagne-brass top & bottom aperture rings + warm recessed lens glow
    for dz in (-0.118, 0.118):
        k.node(k.cyl, 't11-brass-champagne', (lx, ly, wz + dz), (0.046, 0.046, 0.014),
               floor=floor, role='fixture', owner=owner)
    for dz in (-0.124, 0.124):
        k.node(k.cyl, 't11-warm-glow', (lx, ly, wz + dz), (0.036, 0.036, 0.008),
               floor=floor, role='fixture', owner=owner)
    if power > 0:
        k.light((lx + nx * 0.05, ly + ny * 0.05, wz - 0.02), power, color='#ffe0a8', kind='exterior')


def _add_minimal_planter(
    k: SceneKit,
    x: float,
    y: float,
    z: float,
    floor: int,
    owner: str,
    sandstone: bool = True,
    scale: float = 1.0,
    seed: int = 1,
    veg_out: list[dict] | None = None,
    bloom_color: str = 'white',
) -> None:
    """Tasteful honed sandstone or natural clay architectural planter pot with restrained 3D greenery."""
    mat_pot = 't11-planter-sandstone' if sandstone else 't11-terracotta-pot'
    r = 0.165 * scale
    h = 0.36 * scale
    _lathe(k, (x, y, z),
           [[0.0, 0.0], [r * 0.68, 0.0], [r * 0.94, h * 0.56], [r * 1.00, h * 0.92],
            [r * 0.90, h], [r * 0.78, h * 0.94], [r * 0.70, h * 0.85], [0.001, h * 0.85]],
           mat_pot, floor=floor, role='decor', owner=owner)
    k.node(k.cyl, 't11-teak-dark', (x, y, z + h * 0.86), (r * 0.74, r * 0.74, 0.024),
           floor=floor, role='decor', owner=owner)
    if veg_out is not None:
        veg_out.append({
            'id': f'{owner}/bloom',
            'species': 'flower_clump' if sandstone else 'rose_bush',
            'position': [round(x, 3), round(y, 3), round(z + h * 0.84, 3)],
            'scale': round(0.40 * scale, 3),
            'floor': floor,
            'options': {'color': bloom_color},
            'seed': seed + 700,
        })


def _upgrade_modern_boundary_wall(k: SceneKit, scene: dict) -> None:
    """Transform Tirumala 9's plain perimeter compound walls & gate piers into a sleek modern
    Indian luxury architectural boundary wall with honed Jaisalmer golden sandstone, horizontal
    shadow reveals, oiled Burma-teak louver inserts, and minimalist LED gate-pier pillar lights."""
    # 1. Restyle gate piers & existing east-south boundary masonry in warm Jaisalmer sandstone + matte bronze
    for n in scene['nodes']:
        nid = str(n.get('id', ''))
        own = str(n.get('owner', ''))
        if own in ('t7-ne-corner-pier', 't7-east-gate-pier', 't7-east-sliding-south-pier', 'north-car-gate-west-pier'):
            if n.get('role') == 'wall':
                n['material'] = 't11-jaisalmer-clad'
            elif n.get('role') == 'coping':
                n['material'] = 't11-bronze-matte'
        elif nid == 't7-boundary-east-south':
            n['material'] = 't11-jaisalmer-clad'
        elif nid == 't7-boundary-east-south-coping':
            n['material'] = 't11-jaisalmer-trim'
        elif own == 't7-boundary-east-south' and 'post-' in nid:
            n['material'] = 't11-bronze-matte'
        elif own == 't7-boundary-east-south' and 'slat-' in nid:
            n['material'] = 't11-teak-warm'
        elif nid in ('t7-boundary-north-gully-coping', 't7-boundary-west-s-coping', 't7-boundary-south-w-coping'):
            n['material'] = 't11-jaisalmer-trim'
        elif own == 'verandah/front-wall' and n.get('role') == 'coping':
            n['material'] = 't11-jaisalmer-trim'

    # 2. Modernize the 7.0 m North Gully Compound Wall (`t7-boundary-north-gully`: X=12.131, Y=8.23..15.24, Z=0..1.18)
    #    - Continuous honed Jaisalmer sandstone base dado (z=0.0..0.46 m) on both street & gully faces
    #    - 4 articulated vertical Jaisalmer sandstone pilasters dividing the wall into 3 modern bays
    #    - Crisp matte-bronze horizontal shadow-reveal bands & recessed oiled-teak louver accents on street face
    #    - Slim bronze under-coping drip shadow reveal along the entire north wall
    nw_x = 12.131
    k.rect((nw_x - 0.072, 8.23, 0.0, nw_x + 0.072, 15.24, 0.46),
           't11-jaisalmer-clad', 0, 'detail', 't11-bound-north-dado', 't11/boundary-wall')
    k.rect((nw_x - 0.076, 8.23, 0.455, nw_x + 0.076, 15.24, 0.482),
           't11-bronze-matte', 0, 'detail', 't11-bound-north-reveal-low', 't11/boundary-wall')
    k.rect((nw_x - 0.076, 8.23, 1.158, nw_x + 0.076, 15.24, 1.180),
           't11-bronze-matte', 0, 'detail', 't11-bound-north-reveal-top', 't11/boundary-wall')
    # 4 monolithic Jaisalmer sandstone pilasters framing 3 rhythmic bays (Y = 8.36, 10.62, 12.88, 15.10)
    pil_ys = (8.36, 10.62, 12.88, 15.10)
    for pi, py in enumerate(pil_ys):
        k.rect((nw_x - 0.088, py - 0.13, 0.0, nw_x + 0.088, py + 0.13, 1.185),
               't11-jaisalmer-clad', 0, 'detail', f't11-bound-north-pier-{pi}', 't11/boundary-wall')
        k.rect((nw_x - 0.104, py - 0.15, 1.185, nw_x + 0.104, py + 0.15, 1.242),
               't11-jaisalmer-trim', 0, 'coping', f't11-bound-north-pier-cap-{pi}', 't11/boundary-wall')
        # Subtle warm architectural downlight sconce on the middle street-facing pilasters
        if pi in (1, 2):
            _add_modern_wall_sconce(k, nw_x + 0.088, py, 0.84, 1.0, 0.0, floor=0,
                                    owner='t11/boundary-lights', power=6.5)
    # Recessed matte-bronze & oiled-teak horizontal louver inlay panels on the 3 north-gully street bays!
    for bi in range(len(pil_ys) - 1):
        y0 = pil_ys[bi] + 0.24
        y1 = pil_ys[bi + 1] - 0.24
        # Dark bronze recessed shadow backing frame on street face (+X)
        k.rect((nw_x + 0.056, y0, 0.64, nw_x + 0.072, y1, 1.04),
               't11-bronze-matte', 0, 'detail', f't11-bound-north-louver-box-{bi}', 't11/boundary-wall')
        # 5 crisp horizontal warm oiled-teak architectural louver blades
        for si in range(5):
            sz = 0.685 + si * 0.078
            k.rect((nw_x + 0.068, y0 + 0.025, sz - 0.020, nw_x + 0.092, y1 - 0.025, sz + 0.020),
                   't11-teak-warm', 0, 'detail', owner='t11/boundary-wall')

    # 3. Modernize the 3 North Verandah Dwarf-Wall Bays (`t9-ver-wall-west/center/east` at X=12.131)
    #    Clean honed Jaisalmer sandstone base dado + sleek horizontal grooved sandstone relief panel + bronze shadow lines!
    for bay_key, (wx0_ft, wx1_ft) in (
        ('west', (23.95, 27.45)),
        ('center', (29.05, 32.95)),
        ('east', (34.55, 37.70)),
    ):
        bx0, by0, bx1, by1 = box_m(wx0_ft, 0.02, wx1_ft, 0.38)
        # Matching Jaisalmer sandstone base dado & horizontal shadow groove
        k.rect((nw_x - 0.070, by0 + 0.01, 0.0, nw_x + 0.070, by1 - 0.01, 0.46),
               't11-jaisalmer-clad', 0, 'detail', f't11-ver-dado-{bay_key}', 'verandah/t11-modern-wall')
        k.rect((nw_x - 0.074, by0 + 0.01, 0.455, nw_x + 0.074, by1 - 0.01, 0.480),
               't11-bronze-matte', 0, 'detail', owner='verandah/t11-modern-wall')
        # Clean honed Jaisalmer sandstone architectural relief panel with 4 slim horizontal teak louver accents
        k.rect((nw_x - 0.068, by0 + 0.08, 0.60, nw_x + 0.074, by1 - 0.08, 1.04),
               't11-jaisalmer-panel', 0, 'detail', f't11-ver-panel-{bay_key}', 'verandah/t11-modern-wall')
        for si in range(3):
            sz = 0.68 + si * 0.135
            k.rect((nw_x + 0.070, by0 + 0.12, sz - 0.012, nw_x + 0.084, by1 - 0.12, sz + 0.012),
                   't11-bronze-matte', 0, 'detail', owner='verandah/t11-modern-wall')
        # Sleek warm teak top rail floating 4 cm above the coping for a crisp modern verandah look
        k.rect((nw_x - 0.026, by0 + 0.02, 1.245, nw_x + 0.026, by1 - 0.02, 1.290),
               't11-teak-warm', 0, 'detail', owner='verandah/t11-modern-wall')
        for post_y in (by0 + 0.10, by1 - 0.10):
            k.rect((nw_x - 0.018, post_y - 0.018, 1.22, nw_x + 0.018, post_y + 0.018, 1.255),
                   't11-bronze-matte', 0, 'detail', owner='verandah/t11-modern-wall')

    # 4. East-South Boundary Wall modern vertical sandstone pilasters & clean bronze reveal
    for px in (0.107, 2.807, 5.507):
        k.rect((px - 0.09, -0.02, 0.0, px + 0.09, 0.145, 1.32),
               't11-jaisalmer-clad', 0, 'detail', owner='t11/boundary-wall')
        k.rect((px - 0.11, -0.04, 1.32, px + 0.11, 0.165, 1.37),
               't11-bronze-matte', 0, 'coping', owner='t11/boundary-wall')

    # 5. Monolithic Gate Piers — slim vertical warm champagne-brass reveal & minimalist architectural LED pillar lamps
    for pi, (gx_ft, gy_ft, norm_x, norm_y) in enumerate((
        (39.25, 0.20, 1.0, 0.0),
        (49.75, 0.20, 0.0, -1.0),
        (49.75, 6.40, 0.0, -1.0),
        (49.75, 20.95, 0.0, -1.0),
    )):
        xm, ym = local_m(gx_ft, gy_ft)
        # Compact minimalist square matte-bronze bollard lantern atop pier cap (z = 1.425..1.66 m)
        k.rect((xm - 0.068, ym - 0.068, 1.424, xm + 0.068, ym + 0.068, 1.454),
               't11-bronze-matte', 0, 'fixture', f't11-pier-lamp-base-{pi}', 't11/gate-lamps')
        k.rect((xm - 0.052, ym - 0.052, 1.454, xm + 0.052, ym + 0.052, 1.594),
               't11-warm-glow', 0, 'fixture', f't11-pier-lamp-glow-{pi}', 't11/gate-lamps')
        # Slim corner mullions & flat architectural hood cap
        for sx in (-0.056, 0.056):
            for sy in (-0.056, 0.056):
                k.rect((xm + sx - 0.009, ym + sy - 0.009, 1.454, xm + sx + 0.009, ym + sy + 0.009, 1.598),
                       't11-bronze-matte', 0, 'fixture', owner='t11/gate-lamps')
        k.rect((xm - 0.082, ym - 0.082, 1.596, xm + 0.082, ym + 0.082, 1.630),
               't11-bronze-matte', 0, 'fixture', f't11-pier-lamp-cap-{pi}', 't11/gate-lamps')
        k.light((xm + norm_x * 0.06, ym + norm_y * 0.06, 1.54), 11.0, color='#ffe0a8', kind='exterior')


def _upgrade_doors_and_minimal_portals(k: SceneKit, scene: dict, building: dict, H: float) -> None:
    """Restyle all exterior & interior doors in warm natural oiled Burma teak with matte-bronze
    architectural frames and brushed champagne-brass hardware (zero neon blue doors!)."""
    exterior_doors = {
        'caregiver_north_door',
        'master_west_gully_door',
        'ff_gallery_terrace_double_doors',
        'sf_lobby_terrace_door',
        'sf_stair_terrace_door',
    }
    hosts = {w['id']: w for w in building['walls']}
    space_poly = {s['id']: Polygon(np.array(s['clear'], dtype=float) / 1000.0) for s in building['spaces']}
    space_kind = {s['id']: s['kind'] for s in building['spaces']}

    # Retint existing door leaves cleanly (preserves all interactive door_motion IDs & swings!)
    for n in scene['nodes']:
        own = str(n.get('owner', ''))
        role = n.get('role', '')
        mat = n.get('material', '')
        if role == 'door':
            if own in exterior_doors and mat == 'oak':
                n['material'] = 't11-teak-warm'
            elif own == 'main_double_doors':
                if mat == 'bp2-charcoal':
                    n['material'] = 't11-bronze-matte'
                elif mat == 'bp2-teak':
                    n['material'] = 't11-teak-warm'
                elif mat == 'bp2-teak-dark':
                    n['material'] = 't11-teak-dark'
            elif mat == 'oak':
                n['material'] = 't11-teak-warm'
            elif mat == 'frame':
                n['material'] = 't11-brass-champagne'
        elif role == 'joinery' and own in exterior_doors:
            if mat in ('frame', 'oak', 'doorframe'):
                n['material'] = 't11-bronze-matte'
        elif role == 'gate':
            if mat == 'cladding_fluted_teak':
                n['material'] = 't11-teak-warm'
            elif mat == 'gola_matte_black':
                n['material'] = 't11-bronze-matte'

    # Clean honed Jaisalmer golden-sandstone portal surrounds & minimal chhajjas on exterior ground doors
    for o in building['openings']:
        oid = o['id']
        if oid not in ('caregiver_north_door', 'master_west_gully_door'):
            continue
        w = hosts[o['wall_id']]
        a = np.array(w['a'], dtype=float) / 1000.0
        b_pt = np.array(w['b'], dtype=float) / 1000.0
        uv = (b_pt - a) / float(np.linalg.norm(b_pt - a))
        nv = np.array([-uv[1], uv[0]])
        p = a + uv * (o['offset'] / 1000.0)
        ow = o['width'] / 1000.0
        zh = o['height'] / 1000.0
        f = o['floor']
        z0 = f * H
        t_half = w['thickness'] / 2000.0
        ang = math.atan2(uv[1], uv[0])
        indoor = next(
            (space_poly[r] for r in list(o.get('connects', [])) + list(w['rooms'])
             if r in space_poly and space_kind.get(r) not in OUTDOOR and space_kind.get(r) not in NON_WALKABLE),
            None,
        )
        if indoor is not None and not indoor.covers(Point(*(p + uv * (ow * 0.5) + nv * 0.25))):
            nv = -nv

        def dp(u: float, d: float, z: float, sx: float, sy: float, sz: float, mat: str, role: str = 'joinery'):
            q = p + uv * u + nv * d
            k.node(k.cube, mat, (q[0], q[1], z), (sx, sy, sz), (0.0, 0.0, ang), f, role, owner=f't11/portal-{oid}')

        sw, sd = 0.075, 0.036
        ed = -t_half - sd * 0.5 + 0.004
        dp(-sw * 0.5 + 0.006, ed, z0 + zh * 0.5, sw, sd, zh, 't11-jaisalmer-trim')
        dp(ow + sw * 0.5 - 0.006, ed, z0 + zh * 0.5, sw, sd, zh, 't11-jaisalmer-trim')
        dp(ow * 0.5, ed, z0 + zh + sw * 0.5 - 0.006, ow + 2.0 * sw, sd + 0.01, sw, 't11-jaisalmer-trim')
        dp(ow * 0.5, -t_half - 0.12, z0 + zh + sw + 0.024, ow + 2.0 * sw + 0.10, 0.24, 0.048, 't11-jaisalmer-trim', 'window-hood')

    # Clean honed Jaisalmer stone architectural portal trim framing main_double_doors (x=18..23.6', y=9.0')
    in_x_wall = (40.0 - 9.0) * FT_M  # 9.4488 m
    md_s0, md_s1 = 8.047, 9.754
    for sy_jamb in (md_s0 - 0.115, md_s1 + 0.115):
        k.rect((in_x_wall + 0.058, sy_jamb - 0.042, 0.028, in_x_wall + 0.120, sy_jamb + 0.042, 2.635),
               't11-jaisalmer-trim', 0, 'door-portal', owner='t11/main-door-portal')
        k.rect((in_x_wall + 0.056, sy_jamb - 0.050, 0.028, in_x_wall + 0.126, sy_jamb + 0.050, 0.16),
               't11-jaisalmer-clad', 0, 'door-portal', owner='t11/main-door-portal')
    k.rect((in_x_wall + 0.062, md_s0 - 0.145, 2.675, in_x_wall + 0.140, md_s1 + 0.145, 2.710),
           't11-jaisalmer-trim', 0, 'door-portal', name='t11-main-door-crown-trim', owner='t11/main-door-portal')


def _upgrade_minimal_dining_and_atrium(k: SceneKit, scene: dict, H: float) -> None:
    """Replace boxy dining furniture & legacy atrium balusters with refined minimalist Burma-teak
    & Taj-Mahal-stone dining furniture, calm honed Jaisalmer fluted architectural wall reliefs,
    ultra-clear glass + teak atrium bridge railings, and a clean 3-ring champagne-brass chandelier."""
    drop_prefixes = (
        'dining/',
        'u-void-guard-',
        'void-chandelier-',
        'double-height-shaft/north-travertine',
        'double-height-shaft/north-teak-inset',
        'double-height-shaft/north-cove-',
    )
    scene['nodes'][:] = [
        n for n in scene['nodes']
        if not str(n.get('id', '')).startswith(drop_prefixes)
        and not (n.get('owner') == 'u_family_gallery/handrail-cap')
        and not (
            n.get('floor') == 0
            and n.get('role') == 'cove'
            and n.get('material') == 'cove_led_warm'
            and abs(n.get('position', [0, 0, 0])[2] - (H - 0.185)) < 0.015
        )
    ]
    old_ch_x, old_ch_y = local_m(27.6, 28.5)
    scene['nodes'][:] = [
        n for n in scene['nodes']
        if not (
            n.get('material') == 'chandelier_gold_ring'
            and math.hypot(n.get('position', [0, 0, 0])[0] - old_ch_x, n.get('position', [0, 0, 0])[1] - old_ch_y) < 1.3
        )
    ]

    # 1. Refined Solid Burma-Teak & Honed Taj Mahal Quartzite Dining Table (exact pos: [3.703, 6.523])
    tx, ty = 3.703, 6.523
    tw_x, tw_y = 0.84, 1.76
    k.rect((tx - tw_x * 0.5, ty - tw_y * 0.5, 0.715, tx + tw_x * 0.5, ty + tw_y * 0.5, 0.756),
           't11-teak-warm', 0, 'furniture', 'dining/table-frame', 'dining_hall')
    k.rect((tx - tw_x * 0.44, ty - tw_y * 0.46, 0.728, tx + tw_x * 0.44, ty + tw_y * 0.46, 0.764),
           't11-kitchen-quartzite', 0, 'furniture', 'dining/table-top', 'dining_hall')
    for ly in (ty - 0.56, ty + 0.56):
        k.rect((tx - 0.28, ly - 0.052, 0.012, tx + 0.28, ly + 0.052, 0.075), 't11-teak-dark', 0, 'furniture', owner='dining_hall')
        for lx in (tx - 0.21, tx + 0.21):
            k.node(k.cyl, 't11-brass-champagne', (lx, ly, 0.042), (0.028, 0.028, 0.058), floor=0, role='detail', owner='dining_hall')
            k.node(k.cyl, 't11-teak-warm', (lx, ly, 0.395), (0.035, 0.035, 0.65), floor=0, role='furniture', owner='dining_hall')
        k.rect((tx - 0.24, ly - 0.034, 0.65, tx + 0.24, ly + 0.034, 0.715), 't11-teak-warm', 0, 'furniture', owner='dining_hall')
    k.rect((tx - 0.028, ty - 0.56, 0.20, tx + 0.028, ty + 0.56, 0.242), 't11-teak-dark', 0, 'furniture', owner='dining_hall')
    # Minimalist sculpted honed stone bowl centerpiece (clean & understated!)
    _lathe(k, (tx, ty, 0.764),
           [[0.0, 0.0], [0.075, 0.0], [0.155, 0.048], [0.165, 0.082], [0.145, 0.086], [0.068, 0.024], [0.001, 0.020]],
           't11-planter-sandstone', floor=0, role='detail', owner='dining_hall')

    # 2. Calm Minimalist Built-in North Banquette (pos [4.554, 6.431]) in teak + warm ivory & taupe-linen cushions
    bx, by = 4.554, 6.431
    k.rect((bx - 0.215, by - 0.80, 0.012, bx + 0.215, by + 0.80, 0.43), 't11-teak-warm', 0, 'furniture', 'dining/banquette-base', 'dining_hall')
    k.rect((bx - 0.220, by - 0.805, 0.012, bx + 0.220, by + 0.805, 0.042), 't11-brass-champagne', 0, 'detail', owner='dining_hall')
    _rbox(k, (bx - 0.01, by, 0.485), (0.41, 1.56, 0.105), 't11-linen-ivory', floor=0, role='furniture', r=0.032, owner='dining_hall')
    _rbox(k, (bx + 0.145, by, 0.735), (0.12, 1.56, 0.40), 't11-linen-ivory', floor=0, role='furniture', r=0.035, owner='dining_hall')
    for py_off, pmat in ((-0.52, 't11-linen-taupe'), (0.0, 't11-linen-oatmeal'), (0.52, 't11-linen-taupe')):
        _rbox(k, (bx + 0.06, by + py_off, 0.67), (0.09, 0.30, 0.25), pmat, floor=0, role='furniture', r=0.035, owner='dining_hall')

    # 3. Sculpted Burma-Teak & Woven-Cane Dining Chairs (exact same positions!)
    def _add_cane_dining_chair(cx: float, cy: float, facing: str, cid: str) -> None:
        for dx in (-0.19, 0.19):
            for dy in (-0.19, 0.19):
                k.node(k.cyl, 't11-brass-champagne', (cx + dx, cy + dy, 0.030), (0.013, 0.013, 0.038), floor=0, role='detail', owner='dining_hall')
                k.node(k.cyl, 't11-teak-warm', (cx + dx, cy + dy, 0.238), (0.016, 0.016, 0.39), floor=0, role='furniture', owner='dining_hall')
        k.rect((cx - 0.21, cy - 0.21, 0.405, cx + 0.21, cy + 0.21, 0.44), 't11-teak-warm', 0, 'furniture', cid, 'dining_hall')
        _rbox(k, (cx, cy, 0.468), (0.40, 0.40, 0.056), 't11-linen-ivory', floor=0, role='furniture', r=0.022, owner='dining_hall')
        if facing == 'north':
            for dy in (-0.19, 0.19):
                k.node(k.cyl, 't11-teak-warm', (cx - 0.19, cy + dy, 0.66), (0.015, 0.015, 0.45), floor=0, role='furniture', owner='dining_hall')
            k.rect((cx - 0.205, cy - 0.19, 0.85, cx - 0.175, cy + 0.19, 0.892), 't11-teak-warm', 0, 'furniture', owner='dining_hall')
            k.rect((cx - 0.198, cy - 0.17, 0.54, cx - 0.182, cy + 0.17, 0.85), 't11-cane-weave', 0, 'furniture', owner='dining_hall')
        elif facing == 'east':
            for dx in (-0.19, 0.19):
                k.node(k.cyl, 't11-teak-warm', (cx + dx, cy + 0.19, 0.66), (0.015, 0.015, 0.45), floor=0, role='furniture', owner='dining_hall')
            k.rect((cx - 0.19, cy + 0.175, 0.85, cx + 0.19, cy + 0.205, 0.892), 't11-teak-warm', 0, 'furniture', owner='dining_hall')
            k.rect((cx - 0.17, cy + 0.182, 0.54, cx + 0.17, cy + 0.198, 0.85), 't11-cane-weave', 0, 'furniture', owner='dining_hall')
        elif facing == 'west':
            for dx in (-0.19, 0.19):
                k.node(k.cyl, 't11-teak-warm', (cx + dx, cy - 0.19, 0.66), (0.015, 0.015, 0.45), floor=0, role='furniture', owner='dining_hall')
            k.rect((cx - 0.19, cy - 0.205, 0.85, cx + 0.19, cy - 0.175, 0.892), 't11-teak-warm', 0, 'furniture', owner='dining_hall')
            k.rect((cx - 0.17, cy - 0.198, 0.54, cx + 0.17, cy - 0.182, 0.85), 't11-cane-weave', 0, 'furniture', owner='dining_hall')

    for i, cy_c in enumerate((7.071, 6.523, 5.974)):
        _add_cane_dining_chair(3.018, cy_c, 'north', f'dining/chair-s-{i}')
    _add_cane_dining_chair(3.703, 7.658, 'east', 'dining/chair-west')
    _add_cane_dining_chair(3.703, 5.387, 'west', 'dining/chair-east')

    # 4. Minimalist Honed Jaisalmer Sandstone Architectural Feature Panels on Atrium North Wall (clean & uncluttered!)
    nx_face = 4.775
    for idx, (ay0, ay1) in enumerate(((4.80, 5.64), (5.76, 6.64), (6.76, 7.60))):
        k.rect((nx_face - 0.022, ay0, 1.08, nx_face, ay1, 2.74), 't11-jaisalmer-panel', 0, 'wall-panel',
               f't11-atrium-panel-{idx}', 'double-height-shaft')
        # Whisper-thin brushed champagne-brass vertical shadow reveal along each panel edge
        k.rect((nx_face - 0.028, ay0 - 0.009, 1.08, nx_face - 0.016, ay0 + 0.009, 2.74),
               't11-brass-champagne', 0, 'detail', owner='double-height-shaft')
        # Soft recessed warm top grazing LED line
        k.rect((nx_face - 0.030, ay0 + 0.04, 2.725, nx_face - 0.014, ay1 - 0.04, 2.742),
               't11-warm-glow', 0, 'cove', owner='double-height-shaft')

    # 5. Ultra-Clear Glass + Matte-Bronze + Oiled Burma-Teak Atrium Bridge Balustrades (First Floor!)
    bridge_runs = (
        ('north', (20.5, 25.0), (30.5, 25.0)),
        ('west', (20.5, 25.0), (20.5, 33.0)),
        ('east', (30.5, 25.0), (30.5, 33.0)),
    )
    for tag, pa_ft, pb_ft in bridge_runs:
        pa, pb = local_m(*pa_ft), local_m(*pb_ft)
        line = LineString([pa, pb])
        k.poly_mesh(line.buffer(0.048, cap_style=3, join_style=2), H, H + 0.082,
                    't11-jaisalmer-trim', 1, 'railing', f't11-void-curb-{tag}', 'u_open_to_below')
        k.poly_mesh(line.buffer(0.010, cap_style=3, join_style=2), H + 0.082, H + 1.02,
                    't11-clear-glass', 1, 'glass', f't11-void-glass-{tag}', 'u_open_to_below')
        k.poly_mesh(line.buffer(0.020, cap_style=3, join_style=2), H + 1.01, H + 1.036,
                    't11-bronze-matte', 1, 'railing', owner='u_open_to_below')
        k.poly_mesh(line.buffer(0.034, cap_style=3, join_style=2), H + 1.036, H + 1.084,
                    't11-teak-warm', 1, 'railing', f't11-void-rail-{tag}', 'u_open_to_below')
        for frac in (0.0, 0.5, 1.0):
            px = pa[0] + (pb[0] - pa[0]) * frac
            py = pa[1] + (pb[1] - pa[1]) * frac
            k.node(k.cyl, 't11-bronze-matte', (px, py, H + 0.55), (0.020, 0.020, 1.02),
                   floor=1, role='railing', owner='u_open_to_below')

    # 6. Minimalist 3-Ring Brushed Champagne-Brass Architectural Halo Chandelier beneath the Skylight!
    ch_x, ch_y = local_m(25.5, 29.0)
    z_roof = 2 * H + 0.34
    k.node(k.cyl, 't11-brass-champagne', (ch_x, ch_y, z_roof), (0.18, 0.18, 0.04), floor=2, role='fixture', owner='t11/chandelier')
    for idx, (rad, rz, tilt) in enumerate(((0.74, H + 1.55, 0.018), (0.54, H + 0.78, -0.018), (0.36, H + 0.06, 0.014))):
        tg = trimesh.creation.torus(major_radius=rad, minor_radius=0.019, major_sections=48, minor_sections=14)
        tl = trimesh.creation.torus(major_radius=rad - 0.015, minor_radius=0.011, major_sections=48, minor_sections=10)
        k.node(k.asset(tg, smooth=True), 't11-brass-champagne', (ch_x, ch_y, rz), rot=(tilt, -tilt, 0),
               floor=1, role='fixture', name=f't11-chandelier-ring-{idx}', owner='double-height-shaft')
        k.node(k.asset(tl, smooth=True), 't11-warm-glow', (ch_x, ch_y, rz - 0.011), rot=(tilt, -tilt, 0),
               floor=1, role='fixture', name=f't11-chandelier-glow-{idx}', owner='double-height-shaft')
        for c_i in range(3):
            ang = c_i * 2.0 * math.pi / 3.0 + idx * 0.45
            _beam_owned(k, (ch_x + rad * math.cos(ang), ch_y + rad * math.sin(ang), rz),
                        (ch_x + 0.13 * math.cos(ang), ch_y + 0.13 * math.sin(ang), z_roof),
                        0.0035, 't11-brass-champagne', 1, 'fixture', 'double-height-shaft')
    k.light((ch_x, ch_y, H + 0.40), 24.0, color='#ffe2b0', kind='lamp')


def _upgrade_kitchen_minimal_luxury(k: SceneKit, scene: dict, H: float) -> None:
    """Transform the kitchen into an elegant, spacious, minimalist bespoke modular kitchen:
    handleless matte cashmere-sand cabinetry, oiled Burma-teak fluted waterfall island,
    seamless Taj Mahal cream-gold quartzite counters & full-height slab backsplash,
    brushed champagne-brass Gola profiles & faucet, and clean recessed task lighting
    (zero loud blue color, zero clunky hanging pendants)."""
    for n in scene['nodes']:
        nid = str(n.get('id', ''))
        own = str(n.get('owner', ''))
        mat = n.get('material', '')
        if own == 'kitchen/modular-kitchen' or nid.startswith('kitchen/modular-kitchen/'):
            if mat == 'kitchen_sage_teal_gloss':
                n['material'] = 't11-kitchen-cashmere'
            elif mat == 'quartz_nano_white':
                n['material'] = 't11-kitchen-quartzite'
            elif mat == 'backsplash_fluted_ivory':
                # Seamless slab backsplash matching the honed Taj Mahal quartzite counter!
                n['material'] = 't11-kitchen-quartzite'
            elif mat == 'cladding_fluted_teak':
                n['material'] = 't11-teak-warm'
            elif mat == 'gola_matte_black':
                if 'chimney' in nid:
                    n['material'] = 't11-chimney-plaster'
                elif 'fridge-body' in nid or 'fridge-plinth' in nid:
                    n['material'] = 't11-fridge-champagne'
                else:
                    n['material'] = 't11-brass-champagne'
            elif mat == 'steel' and 'fridge' in nid:
                n['material'] = 't11-fridge-champagne'
            elif mat == 'blackglass' and 'chimney' in nid:
                n['material'] = 't11-brass-champagne'
            elif mat == 'brass':
                n['material'] = 't11-brass-champagne'
        elif nid == 'wash_area/utility-sink' and mat == 'kitchen_sage_teal_gloss':
            n['material'] = 't11-jaisalmer-pale'
        elif mat == 'kitchen_sage_teal_gloss':
            # Eliminate any remaining legacy sage-teal surfaces (e.g., FF u_dressing/wardrobe-south)
            n['material'] = 't11-teak-warm'

        # Clean micro-clearance & anti-Z-fighting fixes inside Tirumala 11 (keeps Tirumala 9 untouched!)
        if nid in ('kitchen/modular-kitchen/minimal-floating-shelf-0', 'kitchen/modular-kitchen/minimal-floating-shelf-1'):
            n['position'] = [3.705, 1.070, n['position'][2]]
            n['scale'] = [0.290, 0.190, n['scale'][2]]
        elif nid in ('kitchen/modular-kitchen/minimal-shelf-led-0', 'kitchen/modular-kitchen/minimal-shelf-led-1'):
            n['position'] = [3.705, 1.026, n['position'][2]]
            n['scale'] = [0.250, 0.024, n['scale'][2]]
        elif nid == 'kitchen/modular-kitchen/sink-rim':
            n['position'] = [n['position'][0], n['position'][1], n['position'][2] + 0.004]
        elif nid.startswith('kitchen/modular-kitchen/prep-flute-'):
            n['position'] = [n['position'][0], n['position'][1], 0.440]
            n['scale'] = [n['scale'][0], n['scale'][1], 0.800]

    # Sleek minimalist architectural plaster hood box centered cleanly on solid east pier (x=2.845..3.485)
    cx, cy = 3.165, 1.20
    k.rect((cx - 0.315, cy - 0.22, 1.495, cx + 0.315, cy + 0.25, 1.535),
           't11-brass-champagne', 0, 'detail', 't11-kitchen-hood-brass-trim', 'kitchen/modular-kitchen')
    k.rect((cx - 0.21, cy - 0.21, 1.535, cx + 0.21, cy + 0.14, 2.94),
           't11-chimney-plaster', 0, 'detail', 't11-kitchen-hood-plaster', 'kitchen/modular-kitchen')
    # Subtle warm architectural ceiling wash over the unobstructed waterfall prep island (no bulky pendants!)
    for px in (3.72, 4.44):
        k.node(k.cyl, 't11-bronze-matte', (px, 4.138, H - 0.155), (0.052, 0.052, 0.018),
               floor=0, role='fixture', owner='kitchen/t11-downlights')
        k.node(k.cyl, 't11-warm-glow', (px, 4.138, H - 0.162), (0.040, 0.040, 0.008),
               floor=0, role='fixture', owner='kitchen/t11-downlights')
        k.light((px, 4.138, H - 0.25), 14.0, color='#ffe3b0', kind='lamp')


def _upgrade_floors_jaisalmer_and_red_paths(k: SceneKit, scene: dict, H: float) -> None:
    """Overhaul ALL interior & exterior floors into a calm, luminous warm Jaisalmer/Jodhpur
    golden-ochre muted stone palette paired with terracotta red hexagonal outdoor paths."""
    floor_map = {
        # Ground floor interior — Seamless large-format honed pale-golden Jaisalmer stone
        'drawing_room/floor': 't11-jaisalmer-honed',
        'living_hall/floor': 't11-jaisalmer-honed',
        'hall_entry/floor': 't11-jaisalmer-honed',
        'bedroom_entry/floor': 't11-jaisalmer-honed',
        'dining_hall/floor': 't11-jaisalmer-honed',
        'kitchen/floor': 't11-jaisalmer-honed',
        'work_bay/floor': 't11-jaisalmer-honed',
        'store/floor': 't11-floor-bath-stone',
        'home_icu/floor': 't11-jaisalmer-pale',
        'master_bedroom/floor': 't11-floor-teak-plank',
        'caregiver/floor': 't11-floor-teak-plank',
        'caregiver_bath/floor': 't11-floor-bath-stone',
        'master_bath/floor': 't11-floor-bath-stone',
        # Ground exterior — Warm honed Jodhpur/Jaisalmer verandah + Terracotta Red Hex paths everywhere possible!
        'verandah/floor': 't11-jaisalmer-outdoor',
        'verandah/wood-deck': 't11-jaisalmer-outdoor',
        'verandah/west-pad': 't11-jaisalmer-outdoor',
        'verandah/east-pad': 't11-jaisalmer-outdoor',
        'verandah/central-entry-pad': 't11-jaisalmer-honed',
        'covered_entry/floor': 't11-jaisalmer-outdoor',
        'outside_gully/floor': 't11-hex-red',
        'car_porch/paving': 't11-hex-red',
        'east_setback/paving': 't11-hex-red',
        'east_setback/floor': 't11-hex-red',
        'west_gully/floor': 't11-hex-red',
        # First floor — Warm Burma teak bedrooms/study + honed Jaisalmer gallery & golden sandstone terraces
        'u_master_bedroom/floor': 't11-floor-teak-plank',
        'u_dressing/floor': 't11-floor-teak-plank',
        'u_study_meditation/floor': 't11-floor-teak-plank',
        'u_medium_bedroom/floor': 't11-floor-teak-plank',
        'u_family_gallery/floor': 't11-jaisalmer-honed',
        'u_en_suite/floor': 't11-floor-bath-stone',
        'u_shared_bath/floor': 't11-floor-bath-stone',
        'u-terrace-pavers': 't11-jaisalmer-outdoor',
        'u_large_terrace/floor': 't11-jaisalmer-outdoor',
        # Second floor — Warm Burma teak office/TV hall + Jaisalmer lobbies, outdoor stone terraces & sunlit roof
        's_office_tv_hall/floor': 't11-floor-teak-plank',
        's_lobby_passage/floor': 't11-jaisalmer-honed',
        's_stair_lobby/floor': 't11-jaisalmer-pale',
        's-terrace-pavers': 't11-jaisalmer-outdoor',
        's_open_terrace/floor': 't11-jaisalmer-outdoor',
        'custom-roof-finish-2': 't11-roof-stone',
        'roof-floor-2': 't11-roof-stone',
    }
    # Strip tiny micro stepping-stone stripes from the narrow front verandah lawn courts so real 3D grass shines cleanly
    scene['nodes'][:] = [n for n in scene['nodes'] if not str(n.get('id', '')).startswith('t9-lawn-pad-')]
    for n in scene['nodes']:
        nid = str(n.get('id', ''))
        if nid in floor_map:
            n['material'] = floor_map[nid]
        elif nid in ('t9-drawing-living-border', 'g-dining-border', 'g-kitchen-border', 'home_icu/floor-border'):
            n['material'] = 't11-jaisalmer-inlay'
            # Ensure subtle perimeter floor inlays sit cleanly proud (+2.0 mm) of the 0.009 m base room stone tile!
            asset = scene['assets'].get(n.get('asset'))
            if asset and asset.get('vertices'):
                max_vz = max(v[2] for v in asset['vertices']) * n['scale'][2] + n['position'][2]
                if max_vz < 0.0102:
                    n['position'] = [n['position'][0], n['position'][1], n['position'][2] + (0.0112 - max_vz)]
        elif nid in ('t9-lawn-turf-west', 't9-lawn-turf-east'):
            n['material'] = 't11-lawn-velvet'
        elif nid.startswith('t9-lawn-coping-'):
            n['material'] = 't11-jaisalmer-trim'
        elif nid.startswith('east_setback/step-pad-'):
            n['material'] = 't11-jaisalmer-trim'
        elif nid in ('u-study-terrace-deck', 's-north-terrace-deck', 's-east-terrace-deck'):
            n['material'] = 't11-floor-teak-plank'
        elif n.get('role') == 'stair' and n.get('material') in ('bp2-jodhpur-stone', 'cladding_fluted_teak', 'travertine_warm', 'smoked-oak'):
            n['material'] = 't11-jaisalmer-stair'

    # Clean honed Jaisalmer golden-sandstone threshold apron band framing the car-porch red hex paving edge
    cp_x0, cp_y0, cp_x1, cp_y1 = box_m(39.20, 0.25, 49.70, 1.35)
    k.rect((cp_x0, cp_y0, -PLINTH_M + 0.020, cp_x1, cp_y1, -PLINTH_M + 0.036),
           't11-jaisalmer-outdoor', 0, 'floor', 't11-car-porch-stone-trim', 'car_porch')


def _upgrade_verandah_gully_and_lawns(k: SceneKit, scene: dict, H: float, veg_out: list[dict]) -> None:
    """Elevate Ground & First-Floor Verandahs with crisp minimalist warm-sandstone lintel reveals,
    Bungalow Central real 3D curved grass courts, subtle red-path gully planters, and sleek modern
    architectural up/down matte-bronze wall sconces."""
    # 1. Clean straight architectural honed Jaisalmer lintel trim & subtle bronze reveal on front verandah bays
    #    (replaces busy scalloped arches with crisp, timeless, spacious modern proportions!)
    g_col_x = (40.0 - 0.38) * FT_M  # 12.0762 m
    for bay_i, (xa_ft, xb_ft) in enumerate(((23.56, 27.84), (28.66, 33.34), (34.16, 38.09))):
        ya = (50.0 - xb_ft) * FT_M
        yb = (50.0 - xa_ft) * FT_M
        k.rect((g_col_x - 0.115, ya, 2.865, g_col_x + 0.115, yb, 2.928),
               't11-jaisalmer-trim', 0, 'detail', f't11-ver-lintel-g-{bay_i}', 'verandah/t11-lintels')
        k.rect((g_col_x - 0.120, ya, 2.852, g_col_x + 0.120, yb, 2.865),
               't11-bronze-matte', 0, 'detail', owner='verandah/t11-lintels')

    f1_col_x = (40.0 - 0.42) * FT_M
    f1_soff_z = 2 * H - 0.222
    for bay_i, (xa_ft, xb_ft) in enumerate(((23.66, 29.69), (30.51, 36.54), (37.36, 43.14))):
        ya = (50.0 - xb_ft) * FT_M
        yb = (50.0 - xa_ft) * FT_M
        k.rect((f1_col_x - 0.110, ya, f1_soff_z - 0.062, f1_col_x + 0.110, yb, f1_soff_z),
               't11-jaisalmer-trim', 1, 'detail', f't11-ver-lintel-f1-{bay_i}', 'u_large_terrace/t11-lintels')
        k.rect((f1_col_x - 0.114, ya, f1_soff_z - 0.074, f1_col_x + 0.114, yb, f1_soff_z - 0.062),
               't11-bronze-matte', 1, 'detail', owner='u_large_terrace/t11-lintels')

    # 2. Restrained natural clay & sandstone planters tucked neatly along the 4' red-path North Gully (walk stays open!)
    for pi, (px_ft, is_stone, bcol) in enumerate((
        (1.8, False, 'white'),
        (7.8, True, 'marigold'),
        (13.8, False, 'white'),
    )):
        px_m, py_m = local_m(px_ft, 0.72)
        _add_minimal_planter(k, px_m, py_m, 0.008, floor=0, owner=f'outside_gully/t11-pot-{pi}',
                             sandstone=is_stone, scale=0.82, seed=70 + pi, veg_out=veg_out, bloom_color=bcol)

    # Warm minimalist architectural sconces along the 4' north gully (strictly clear of openings & hoods!)
    xm_w, ym_w = local_m(1.95, DRAWING_NORTH_WALL_Y_FT)
    _add_modern_wall_sconce(k, xm_w + 0.064, ym_w, 1.84, 1.0, 0.0, floor=0, owner='outside_gully/t11-sconces', power=9.5)
    for gx_ft in (8.2, 16.2):
        xm_b, ym_b = local_m(gx_ft, 0.42)
        _add_modern_wall_sconce(k, xm_b - 0.035, ym_b, 0.96, -1.0, 0.0, floor=0, owner='outside_gully/t11-sconces', power=7.0)

    # 3. Sleek architectural up/down matte-bronze facade sconces on clean solid stucco piers (zero collisions!)
    sconce_mounts = [
        # Ground verandah columns (street-facing +X) & solid inner verandah piers
        (0, (23.15, 0.25), 1.64, (1.0, 0.0), 8.5),
        (0, (28.25, 0.25), 1.64, (1.0, 0.0), 8.5),
        (0, (33.75, 0.25), 1.64, (1.0, 0.0), 8.5),
        (0, (38.50, 0.25), 1.64, (1.0, 0.0), 8.5),
        (0, (24.25, 8.80), 1.78, (1.0, 0.0), 9.0),
        (0, (36.50, 8.80), 1.78, (1.0, 0.0), 9.0),
        (0, (38.65, 8.80), 1.78, (1.0, 0.0), 8.5),
        # Ground east kitchen solid center pier
        (0, (47.0, 28.9), 1.72, (0.0, -1.0), 9.0),
        # First floor north & east solid piers
        (1, (0.85, 2.0), H + 1.66, (1.0, 0.0), 7.5),
        (1, (14.2, 2.0), H + 1.66, (1.0, 0.0), 7.5),
        (1, (23.25, 0.30), H + 1.64, (1.0, 0.0), 7.5),
        (1, (30.10, 0.30), H + 1.64, (1.0, 0.0), 7.5),
        (1, (36.95, 0.30), H + 1.64, (1.0, 0.0), 7.5),
        (1, (43.55, 0.30), H + 1.64, (1.0, 0.0), 7.5),
        (1, (39.0, 9.2), H + 1.66, (0.0, -1.0), 7.5),
        (1, (39.0, 22.8), H + 1.66, (0.0, -1.0), 7.5),
        # Second floor north & east solid piers
        (2, (32.8, 8.0), 2 * H + 1.66, (1.0, 0.0), 7.5),
        (2, (34.0, 17.8), 2 * H + 1.66, (0.0, -1.0), 7.5),
        (2, (34.0, 23.6), 2 * H + 1.66, (0.0, -1.0), 7.5),
    ]
    for f_idx, (sx_ft, sy_ft), sz, (nx, ny), pwr in sconce_mounts:
        xm, ym = local_m(sx_ft, sy_ft)
        _add_modern_wall_sconce(k, xm + nx * 0.068, ym + ny * 0.068, sz, nx, ny, floor=f_idx,
                                owner='t11/facade-sconces', power=pwr)

    # 4. Valid Positive-Area REAL 3D Curved Instanced Grass Blades (`scene['lawns']`):
    #    (a) Twin manicured Bungalow Central front verandah velvet lawn courts
    #    (b) Lush natural grass edge ribbons softening the 4' north gully red-path boundary wall
    lawns = list(scene.get('lawns') or [])
    for lx0_ft, lx1_ft in ((23.85, 27.60), (34.40, 37.90)):
        lx0, ly0, lx1, ly1 = box_m(lx0_ft, 0.86, lx1_ft, 2.08)
        inner = box(lx0, ly0, lx1, ly1).buffer(-0.075, join_style=2)
        coords = [[round(float(x), 4), round(float(y), 4)] for x, y in list(inner.exterior.coords)[:-1]]
        lawns.append({'polygon': coords, 'holes': [], 'z': 0.046, 'heightScale': 0.56})
    for gx0_ft, gx1_ft in ((2.6, 6.8), (8.6, 12.8), (14.6, 16.8)):
        gx0, gy0, gx1, gy1 = box_m(gx0_ft, 0.36, gx1_ft, 0.72)
        g_coords = [[round(gx0, 4), round(gy0, 4)], [round(gx1, 4), round(gy0, 4)],
                    [round(gx1, 4), round(gy1, 4)], [round(gx0, 4), round(gy1, 4)]]
        lawns.append({'polygon': g_coords, 'holes': [], 'z': 0.012, 'heightScale': 0.46})
    scene['lawns'] = lawns


def _upgrade_living_tv_wall_and_terrace_details(k: SceneKit, scene: dict, H: float, veg_out: list[dict]) -> None:
    """Elevate the Living Hall 75" OLED TV wall into a serene minimalist bookmatched warm stone
    feature wall, add calm neutral gallery art, and dress terraces with uncluttered honed sandstone
    planters & restrained 3D greenery (no brass dome finials or over-decorated clutter)."""
    # 1. Minimalist Bookmatched Honed Taj Mahal / Jaisalmer Stone 75" OLED TV Feature Wall
    tx = 4.356
    ty = 11.339
    k.rect((tx - 0.008, ty - 0.94, 0.84, tx + 0.012, ty + 0.94, 2.38),
           't11-kitchen-quartzite', 0, 'wall-panel', 't11-living-tv-stone', 'living_hall')
    # Slim brushed champagne-brass vertical & horizontal architectural frame lines (zero scalloped arch!)
    for sy in (ty - 0.955, ty + 0.955):
        k.rect((tx - 0.006, sy - 0.009, 0.80, tx + 0.018, sy + 0.009, 2.40),
               't11-brass-champagne', 0, 'detail', owner='living_hall')
    k.rect((tx - 0.006, ty - 0.96, 2.382, tx + 0.020, ty + 0.96, 2.402),
           't11-brass-champagne', 0, 'detail', 't11-living-tv-top-rail', 'living_hall')
    # Subtle warm perimeter halo LED behind the stone slab
    k.rect((tx - 0.006, ty - 0.92, 2.368, tx + 0.014, ty + 0.92, 2.380),
           't11-warm-glow', 0, 'cove', owner='living_hall')
    # Slim brushed champagne-brass pulls on floating teak console
    for dy_p in (-0.72, 0.0, 0.72):
        k.rect((4.69, ty + dy_p - 0.11, 0.42, 4.705, ty + dy_p + 0.11, 0.435),
               't11-brass-champagne', 0, 'detail', owner='living_hall')

    # Calm neutral minimalist diptych wall art on the broad west Living Hall wall (y=12.71 m)
    for ax_c, inner_m in ((5.65, 't11-art-warm-stone'), (6.55, 't11-art-ochre')):
        k.rect((ax_c - 0.34, 12.695, 1.24, ax_c + 0.34, 12.725, 2.12), 't11-teak-warm', 0, 'art', owner='living_hall/t11-art')
        k.rect((ax_c - 0.29, 12.688, 1.29, ax_c + 0.29, 12.718, 2.07), 't11-art-canvas', 0, 'art', owner='living_hall/t11-art')
        k.rect((ax_c - 0.20, 12.682, 1.40, ax_c + 0.20, 12.712, 1.96), inner_m, 0, 'art', owner='living_hall/t11-art')

    # Replace crude inherited geometric stick-and-disk flowers on terrace troughs & duplicate low-poly foliage
    # with clean natural 3D roses & white blooms inside warm honed-sandstone troughs!
    crude_trough_owners = {'u_large_terrace/boug-0', 'u_large_terrace/boug-1', 's_open_terrace/boug-0', 's_open_terrace/boug-1'}
    crude_mats = {'t9-boug-blush', 't9-boug-magenta', 'bp2-foliage', 'bp2-foliage-stem'}
    scene['nodes'][:] = [
        n for n in scene['nodes']
        if not (str(n.get('owner', '')) in crude_trough_owners and n.get('material') in crude_mats)
        and not (str(n.get('owner', '')) in ('home_icu/corner-planter', 's_open_terrace/f2-pal-ne') and n.get('material') in ('bp2-foliage', 'bp2-foliage-stem'))
    ]
    for tid, tx_m, ty_m, tz_m, fl_i, sd in (
        ('t11-veg-trough-f1-0a', 11.97, 4.78, H + 0.36, 1, 1141),
        ('t11-veg-trough-f1-0b', 11.97, 5.28, H + 0.36, 1, 1142),
        ('t11-veg-trough-f1-1a', 3.05, 0.92, H + 0.36, 1, 1143),
        ('t11-veg-trough-f1-1b', 3.05, 1.40, H + 0.36, 1, 1144),
        ('t11-veg-trough-f2-0a', 12.02, 4.90, 2 * H + 0.36, 2, 1145),
        ('t11-veg-trough-f2-0b', 12.02, 5.46, 2 * H + 0.36, 2, 1146),
        ('t11-veg-trough-f2-1a', 5.49, 1.78, 2 * H + 0.36, 2, 1147),
        ('t11-veg-trough-f2-1b', 5.49, 2.34, 2 * H + 0.36, 2, 1148),
    ):
        veg_out.append({
            'id': tid, 'species': 'flower_clump' if sd % 2 else 'rose_bush',
            'position': [round(tx_m, 3), round(ty_m, 3), round(tz_m, 3)],
            'scale': 0.42, 'floor': fl_i, 'options': {'color': 'white' if sd % 2 else 'pink'}, 'seed': sd,
        })

    # Minimalist honed sandstone & clay terrace planters strictly >= 0.55 m clear of ALL pergola columns & doors!
    for f_idx, z_fl, pts in (
        (1, H + 0.028, [(45.8, 7.6, True, 'white'), (45.8, 22.8, False, 'marigold'), (40.0, 22.8, True, 'white')]),
        (2, 2 * H + 0.028, [(20.8, 1.4, True, 'white'), (42.4, 1.8, False, 'marigold'), (42.4, 7.2, True, 'white')]),
    ):
        for pi, (px_ft, py_ft, is_stone, bcol) in enumerate(pts):
            xm, ym = local_m(px_ft, py_ft)
            _add_minimal_planter(k, xm, ym, z_fl, floor=f_idx,
                                 owner=f't11/terrace-pot-f{f_idx}-{pi}', sandstone=is_stone, scale=0.92,
                                 seed=200 + f_idx * 10 + pi, veg_out=veg_out, bloom_color=bcol)

    # Restrained, realistic 3D botanicals keeping every terrace, verandah & walkway spacious and open
    def add_veg(vid: str, species: str, x_ft: float, y_ft: float, z: float, scale: float = 1.0,
                floor: int = 0, options: dict | None = None, seed: int = 1):
        xm, ym = local_m(x_ft, y_ft)
        item = {
            'id': vid, 'species': species,
            'position': [round(xm, 3), round(ym, 3), round(z, 3)],
            'scale': scale, 'floor': floor, 'seed': seed,
        }
        if options:
            item['options'] = options
        veg_out.append(item)

    # Subtle framing greenery tucked neatly at outer corners (never obstructing paths or vistas)
    add_veg('t11-veg-gully-boug-nw', 'bougainvillea_cascade', 1.35, 0.88, 0.08, 0.50, 0, seed=1101)
    add_veg('t11-veg-ver-flower-w', 'flower_clump', 24.15, 1.05, 0.045, 0.48, 0, {'color': 'white'}, seed=1104)
    add_veg('t11-veg-ver-flower-e', 'flower_clump', 37.55, 1.05, 0.045, 0.48, 0, {'color': 'white'}, seed=1105)
    add_veg('t11-veg-f1-boug-nw', 'bougainvillea_cascade', 23.6, 0.95, H + 0.08, 0.54, 1, seed=1111)
    add_veg('t11-veg-f1-boug-se', 'bougainvillea_cascade', 46.1, 35.5, H + 0.08, 0.58, 1, seed=1113)
    add_veg('t11-veg-f2-boug-w', 'bougainvillea_cascade', 22.3, 1.15, 2 * H + 0.08, 0.56, 2, seed=1121)
    add_veg('t11-veg-f2-boug-se', 'bougainvillea_cascade', 43.1, 32.0, 2 * H + 0.08, 0.58, 2, seed=1122)
    add_veg('t11-veg-f2-areca-ne', 'areca', 38.4, 1.15, 2 * H + 0.40, 0.66, 2, seed=1123)
    add_veg('t11-veg-icu-monstera', 'monstera', 26.15, 22.95, 0.42, 0.64, 0, seed=1131)
    scene['vegetation'] = veg_out


# ---------------------------------------------------------------------------
# Main Tirumala 11 Scene Builder
# ---------------------------------------------------------------------------

def make_tirumala_11_scene(building: dict, report: dict, base_scene_builder) -> dict:
    """Build the complete Tirumala 11 3D scene by refactoring Tirumala 9 into a photorealistic,
    serene, minimalist warm Jaisalmer/Jodhpur stone luxury residence while preserving 100% of
    Tirumala 9's exact layout."""
    scene = make_tirumala_9_scene(building, report, base_scene_builder)
    H = float(scene.get('floor_height', FLOOR_H_MM / 1000.0))

    # 1. Photorealistic Outer Colony (matching Tirumala 10/9) + Terracotta Red Hex Footpaths!
    #    ZERO blue-domed tombs, ZERO fake Greek chapel walls; omits cluttered NW utility boxes.
    if isinstance(scene.get('context'), dict):
        scene['context']['project_id'] = 'tirumala-11'
        scene['context']['lakeCitySurroundings'] = False
        scene['context']['redHexPaths'] = True
        scene['context'].pop('northwest_feeder_cabinets', None)

    # 2. Natural Golden-Morning Architectural Sunlight (photorealistic warm natural balance)
    scene['solar'] = {
        'azimuth_deg': 60.0,
        'elevation_deg': 41.0,
        'inputs': {
            'latitude': 24.58,
            'longitude': 73.68,
            'solar_date': '2026-03-21',
            'solar_hour': 9.6,
            'timezone_hours': 5.5,
        },
        'method': 'NOAA-style morning sun illuminating NE corner facade, Jaisalmer stone & red hex paths',
        'source': 'https://gml.noaa.gov/grad/solcalc/solareqns.PDF',
        'vector_local': [0.38, -0.66, 0.65],
    }
    scene['presentation'] = {
        'exterior': {'contrast': 1.04, 'punch': 0.22, 'warmth': 0.13},
        'interior': {
            'contrast': 1.06,
            'dayLampLevel': 0.34,
            'daylightExposureScale': 0.42,
            'exposureScale': 1.06,
            'punch': 0.24,
            'vignette': 0.030,
            'warmth': 0.10,
        },
        'lighting': {
            'day': {
                'sun': 4.80,
                'sunColor': '#fff0d6',
                'bounce': 0.60,
                'bounceColor': '#e7d5b8',
                'skyBounceColor': '#eef4fa',
                'env': 0.42,
                'turbidity': 2.1,
                'lamps': 0.36,
            },
        },
    }

    # 3. Register Tirumala 11 Minimalist Warm Stone Palette & Harmonize Inherited Materials
    mats = scene['materials']
    for mk, mspec in T11_MATERIALS.items():
        mats[mk] = dict(mspec)

    mats['wall'].update(T11_MATERIALS['t11-stucco-white'])
    if 'ceiling' in mats:
        mats['ceiling'].update({'color': '#faf6ee', 'roughness': 0.90})
    if 'frame' in mats:
        mats['frame'].update(T11_MATERIALS['t11-bronze-matte'])
    mats['bp2-wall-ivory'].update(T11_MATERIALS['t11-stucco-white'])
    mats['bp2-plinth-stone'].update(T11_MATERIALS['t11-jaisalmer-clad'])
    mats['bp2-window-stone'].update(T11_MATERIALS['t11-jaisalmer-trim'])
    mats['bp2-jodhpur-trim'].update(T11_MATERIALS['t11-jaisalmer-trim'])
    mats['bp2-jodhpur-stone'].update(T11_MATERIALS['t11-jaisalmer-stair'])
    mats['bp2-travertine'].update(T11_MATERIALS['t11-jaisalmer-pale'])
    mats['bp2-veranda-stone'].update(T11_MATERIALS['t11-jaisalmer-outdoor'])
    mats['bp2-step-stone'].update(T11_MATERIALS['t11-jaisalmer-trim'])
    mats['bp2-charcoal'].update(T11_MATERIALS['t11-bronze-matte'])
    mats['bp2-window-bronze'].update(T11_MATERIALS['t11-bronze-matte'])
    mats['bp2-brass'].update(T11_MATERIALS['t11-brass-champagne'])
    mats['bp2-teak'].update(T11_MATERIALS['t11-teak-warm'])
    mats['bp2-teak-dark'].update(T11_MATERIALS['t11-teak-dark'])
    mats['bp2-soffit-wood'].update(T11_MATERIALS['t11-teak-warm'])
    mats['bp2-rug'].update(T11_MATERIALS['t11-rug-sand'])
    mats['bp2-cushion-ivory'].update(T11_MATERIALS['t11-linen-ivory'])
    mats['bp2-cushion-sand'].update(T11_MATERIALS['t11-linen-oatmeal'])
    mats['bp2-cushion-sage'].update(T11_MATERIALS['t11-linen-taupe'])
    mats['bp2-ceramic'].update(T11_MATERIALS['t11-planter-sandstone'])
    mats['bp2-planter-ivory'].update(T11_MATERIALS['t11-planter-sandstone'])
    mats['bp2-planter-charcoal'].update(T11_MATERIALS['t11-terracotta-pot'])
    mats['bp2-warm-light'].update(T11_MATERIALS['t11-warm-glow'])
    mats['sofa_terracotta_velvet'].update(T11_MATERIALS['t11-velvet-terracotta'])
    mats['sofa_taupe_boucle'].update(T11_MATERIALS['t11-linen-ivory'])
    mats['dining_marble_top'].update(T11_MATERIALS['t11-kitchen-quartzite'])
    mats['cladding_fluted_teak'].update(T11_MATERIALS['t11-teak-warm'])
    mats['travertine_warm'].update(T11_MATERIALS['t11-jaisalmer-pale'])
    mats['t9-bed-linen'].update(T11_MATERIALS['t11-bed-linen'])
    mats['t9-boug-magenta'].update(T11_MATERIALS['t11-boug-magenta'])
    mats['t9-boug-blush'].update(T11_MATERIALS['t11-boug-blush'])
    mats['t9-art-canvas'].update(T11_MATERIALS['t11-art-canvas'])
    mats['t9-art-sage'].update(T11_MATERIALS['t11-art-warm-stone'])
    mats['t9-art-ochre'].update(T11_MATERIALS['t11-art-ochre'])
    mats['t9-art-terra'].update(T11_MATERIALS['t11-art-terracotta'])
    mats['verandah_lawn_velvet'].update(T11_MATERIALS['t11-lawn-velvet'])
    mats['terrace_wood_deck'].update(T11_MATERIALS['t11-floor-teak-plank'])
    mats['terrace_grey_paver'].update(T11_MATERIALS['t11-hex-red'])
    if 'grass' in mats:
        mats['grass'].update(T11_MATERIALS['t11-lawn-velvet'])
    else:
        mats['grass'] = dict(T11_MATERIALS['t11-lawn-velvet'])

    # 4. Strip inherited exterior sconces (replaced by our sleek architectural up/down matte-bronze sconces)
    drop_sconce_owners = {'t9/facade-sconces', 'verandah/t9-lights'}
    scene['nodes'][:] = [
        n for n in scene['nodes']
        if not (
            str(n.get('owner', '')) in drop_sconce_owners
            and n.get('role') == 'fixture'
        )
        and not (
            str(n.get('owner', '')).startswith(('verandah/bp2-col-', 'u_large_terrace/bp2-col-'))
            and n.get('role') == 'fixture'
        )
    ]

    # Harmonize facade drips, verandah columns, terrace rails & serene bedroom textiles
    for n in scene['nodes']:
        nid = str(n.get('id', ''))
        own = str(n.get('owner', ''))
        role = n.get('role', '')
        mat = n.get('material', '')
        if nid.startswith(('t9-drip-', 't9-roof-drip-')):
            n['material'] = 't11-bronze-matte'
        elif own.startswith(('verandah/bp2-col-', 'u_large_terrace/bp2-col-')):
            if mat == 'bp2-wall-ivory':
                n['material'] = 't11-stucco-white'
            elif mat == 'bp2-charcoal':
                n['material'] = 't11-jaisalmer-trim'
        elif own in ('terrace-1', 'terrace-2') and role == 'coping' and mat == 'bp2-charcoal':
            n['material'] = 't11-jaisalmer-trim'
        elif nid.startswith(('f1-top-rail-', 'f2-top-rail-')):
            n['material'] = 't11-teak-warm'
        elif nid in ('living_hall/tv-75in-console-top', 'home_icu/tv-55in-console-top'):
            n['material'] = 't11-kitchen-quartzite'
        elif nid.startswith(('s_office_tv_hall/desk-leg-', 's_office_tv_hall/coffee-table-base')):
            n['material'] = 't11-brass-champagne'
        elif nid in ('master_bedroom/duvet', 'u_master_bedroom/duvet', 'u_medium_bedroom/duvet'):
            n['material'] = 't11-linen-oatmeal'
        elif nid in ('master_bedroom/headboard', 'u_master_bedroom/headboard', 'u_medium_bedroom/headboard'):
            n['material'] = 't11-teak-warm'
        elif nid in ('master_bedroom/pillows', 'u_master_bedroom/pillows', 'u_medium_bedroom/pillows'):
            n['material'] = 't11-linen-taupe'
        elif nid == 'u_master_bedroom/foot-bench':
            n['material'] = 't11-linen-taupe'

    # 5. Build All Tirumala 11 Minimalist Architectural & Material Upgrades
    k = SceneKit(random.Random(1109))
    veg_out: list[dict] = []

    _upgrade_floors_jaisalmer_and_red_paths(k, scene, H)
    _upgrade_modern_boundary_wall(k, scene)
    _upgrade_kitchen_minimal_luxury(k, scene, H)
    _upgrade_minimal_dining_and_atrium(k, scene, H)
    _upgrade_verandah_gully_and_lawns(k, scene, H, veg_out)
    _upgrade_doors_and_minimal_portals(k, scene, building, H)
    _upgrade_living_tv_wall_and_terrace_details(k, scene, H, veg_out)

    # 6. Tag Tirumala 11 metrics
    scene['tirumala11Metrics'] = {
        'based_on': 'tirumala-9',
        'layout_preserved': True,
        'photorealistic_colony': True,
        'red_hex_paths': True,
        'modern_boundary_wall': True,
        'lawn_3d_courts': len(scene.get('lawns', [])),
        'vegetation_count': len(scene.get('vegetation', [])),
        'flooring_palette': ['t11-jaisalmer-honed', 't11-jaisalmer-outdoor', 't11-jaisalmer-pale',
                             't11-jaisalmer-stair', 't11-floor-teak-plank', 't11-hex-red'],
        'kitchen_palette': ['t11-kitchen-cashmere', 't11-kitchen-quartzite', 't11-teak-warm',
                            't11-brass-champagne', 't11-fridge-champagne'],
    }

    # Remap auto-generated `object-*` IDs uniquely to `t11-detail-*` (never touches existing `door_motion` IDs)
    for i, node in enumerate(k.nodes):
        if node['id'].startswith('object-'):
            node['id'] = f't11-detail-{i}'

    scene['nodes'].extend(k.nodes)
    scene['assets'].update(k.assets)
    scene['lights'].extend(k.lights)
    scene['furniture'].extend(k.furniture)
    scene['colliders'].extend(k.colliders)
    scene['editables'].extend(k.editables)

    return scene
