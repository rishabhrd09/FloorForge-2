"""Tirumala 8 — South Indian Heritage-Contemporary Courtyard Home.

Refactors Tirumala 7's interiors and select exterior architectural accents based directly
on the attached South Indian heritage courtyard home reference video while preserving
Tirumala 7's verified 50' x 40' three-floor corner layout, 600 mm raised plinth, stepped-down
22' car porch with Honda City sedan, dual car gates, Home ICU, open-plan kitchen, 4 bedrooms,
and double-height skylit atrium — leaving Tirumala 7 itself completely untouched.

Signature video-inspired elements:
  1. Carved teak double entry + marigold & crimson rose floral toran garland + Ganesha relief
     plaque + rough-cut grey granite masonry piers + vintage matte-black hanging lantern
     sconces + turquoise wrought-iron sunburst peacock chair + striped woven welcome mat.
  2. Grand axial Jaisalmer yellow-ochre oxide floor framing a maroon-terracotta Athangudi
     diamond-floral tile entry runner leading straight to the sunlit courtyard.
  3. Stepped honed black-granite sunken indoor reflection water court (Muttram / Kund) under
     the 13.5' x 8' glazed skylight with dark Kota bed, reflective water surface, floating
     crimson/pink/marigold/white flower petals, and a central painted tiered pedestal bearing
     a terracotta & brass floral urli bowl.
  4. Four chunky stepped terracotta / red-oxide square heritage columns with triple-stepped
     molded capitals framing the atrium water court, accented by brass kuthuvilakku oil lamps,
     miniature terracotta elephants, and potted indoor ficus plants.
  5. Exposed dark-rosewood coffered ceiling beams and an open gridded teak shelf half-wall
     dividing the axial entry hall from the living lounge.
  6. Core Living Hall: maroon-terracotta Athangudi patterned living carpet floor, sculpted
     mustard-ochre tufted velvet 3-seater sofa, solid-teak framed marble coffee table, arched
     wood-grille accent window mirror, fluted dark-teak heritage media wall with 75" OLED TV,
     and saffron-mustard + sheer ivory drapery.
  7. Drawing Room (9'6" x 14'): cool lavender-grey heritage accent wall, deep emerald-green
     tufted velvet chesterfield sofa, symmetrical twin glazed dark-teak curio display cabinets,
     round teak mirror flanked by 4 framed botanical prints, teak-and-marble center table, and
     saffron-mustard + sheer drapes.
  8. Dining & Open Kitchen: emerald-green Athangudi patterned carpet-tile inlay with double
     mustard-gold border, solid-teak dining table with bench + cane-back chairs, 3 matte-black
     conical dome pendant lamps on a linear canopy bar, lavender-grey arched wood-grille north
     accent wall, honed black-granite kitchen countertop with creamy ivory & heritage olive-sage
     cabinetry, and teak breakfast barstools at the waterfall counter.
  9. First-Floor Atrium Gallery: sleek frameless clear toughened-glass balustrades with satin
     stainless-steel posts & circular handrail (opening direct vertical sightlines from the
     water court up to the skylight & gallery focal wall!).
 10. Signature Peacock-Teal Arched Wall Niche + layered woven natural wicker/bamboo wall
     baskets (tokri art) + trailing ivy vine — featured BOTH on the East Atrium focal wall
     (visible looking up from the water court) AND as the complete First-Floor Family Gallery
     seating vignette with twin deep-navy velvet barrel chairs (brass-tipped tapered black legs),
     compact solid-teak square side table, and potted snake plants.
 11. First-Floor East Terrace Heritage Veranda: sloped Mangalorean terracotta clay-tile pitched
     roof on exposed dark-walnut rafters, purlins & slender iron posts; rough-cut grey granite
     masonry accent cladding with vintage black lanterns; glossy warm terracotta red-oxide floor
     tiles; handcrafted wooden charpai/daybed with turned teak posts & black-and-cream woven
     geometric tape mat; slim black vertical iron picket railing lined with potted greenery.
 12. Second-Floor North Terrace Botanical Café Nook: pistachio-cream screen wall clad with a
     dark-wood diamond ivy trellis covered in trailing leaves, sloped clay-tile canopy with a
     matte-black hanging wire-cage pendant, round sage-draped café table, and 4 sunburst-back
     peacock chairs (2 natural rattan + 2 turquoise wrought-iron).
 13. All Bedrooms, Home ICU, Study/Meditation & 2nd-Floor Office/TV Hall: fixes Tirumala 7's
     semi-transparent mattress material glitch with crisp opaque cotton mattresses, plush duvets,
     folded throws, bolsters, solid-teak frames & fluted headboards, bedside tables with glowing
     brass lamps, and coffered dark-wood beams in the second-floor lounge.
 14. Exterior architectural refresh: Mangalorean clay-tile eaves canopies, pitched timber-gable
     north entry crown, rough-cut grey granite masonry accent bands, and charcoal-slate arrival
     steps with crisp white risers & stepped white-and-charcoal planter boxes.
"""
from __future__ import annotations

import math
import random

import numpy as np
import trimesh
from shapely.geometry import LineString, Polygon, box

from .bp2_verandah_style import (
    _LocalFrame,
    _beam_owned,
    _lathe,
    _rbox,
    add_sculpted_planter,
)
from .scene_kit import Kit as SceneKit, rounded_box
from .tirumala_7 import (
    FLOOR_H_M,
    FLOOR_H_MM,
    FT,
    PLINTH_M,
    PLINTH_MM,
    PORCH_Z,
    WALL_MM,
    box_m,
    box_mm,
    compile_tirumala_7_plan,
    coordinate_levels as _coordinate_levels_t7,
    local_m,
    local_mm,
    make_tirumala_7_scene,
)

__all__ = [
    'FLOOR_H_M',
    'FLOOR_H_MM',
    'FT',
    'PLINTH_M',
    'PLINTH_MM',
    'WALL_MM',
    'box_m',
    'box_mm',
    'compile_tirumala_8_plan',
    'coordinate_levels',
    'local_m',
    'local_mm',
    'make_tirumala_8_scene',
]


def compile_tirumala_8_plan(intent: dict) -> dict:
    """Compile Tirumala 8 using Tirumala 7's verified 50' x 40' structural layout."""
    b = compile_tirumala_7_plan(intent)
    b['planning']['tirumala7'] = True
    b['planning']['tirumala8'] = True
    return b


def coordinate_levels(b: dict, plan: dict) -> None:
    """Coordinate three-floor geometry and flag building as Tirumala 8."""
    _coordinate_levels_t7(b, plan)
    b['planning']['tirumala7'] = True
    b['planning']['tirumala8'] = True


# ---------------------------------------------------------------------------
# Palette & Procedural Materials (directly sampled from the reference video)
# ---------------------------------------------------------------------------
T8_MATERIALS: dict[str, dict] = {
    # Walls & Plaster
    't8_wall_cream': {'color': '#f1ece1', 'alt': '#e7e0d2', 'roughness': 0.72, 'kind': 'render', 'seed': 801},
    't8_wall_ext_lime': {'color': '#f2ede2', 'alt': '#e6dfd1', 'roughness': 0.78, 'kind': 'render', 'seed': 802},
    't8_wall_lavender': {'color': '#9f9cb3', 'alt': '#9490a8', 'roughness': 0.76, 'kind': 'render', 'seed': 803},
    't8_wall_pistachio': {'color': '#d7e2bd', 'alt': '#cbd7af', 'roughness': 0.78, 'kind': 'render', 'seed': 804},
    't8_arch_teal': {'color': '#18757a', 'alt': '#14666a', 'roughness': 0.68, 'kind': 'render', 'seed': 805},
    't8_arch_trim_white': {'color': '#f7f5ef', 'roughness': 0.36, 'kind': 'render'},
    't8_stone_granite_clad': {
        'color': '#7c7e76', 'alt': '#5e6059', 'roughness': 0.84, 'kind': 'stoneclad',
        'tile_m': [1.35, 1.05], 'normal': 6.8, 'seed': 806,
    },
    # Floors — Jaisalmer Ochre Oxide + Athangudi Encaustic Terracotta & Bottle-Green + Red Oxide
    't8_floor_ochre_oxide': {
        'color': '#c79b2f', 'alt': '#b48924', 'roughness': 0.24, 'clearcoat': 0.42,
        'clearcoat_roughness': 0.16, 'kind': 'tile', 'tile_m': [0.72, 0.72], 'grout': '#9e761d', 'seed': 810,
    },
    't8_floor_athangudi_maroon': {
        'color': '#782d2a', 'alt': '#c9a67c', 'roughness': 0.24, 'clearcoat': 0.38,
        'clearcoat_roughness': 0.18, 'kind': 'encaustic', 'tile_m': [0.56, 0.56], 'normal': 0.8, 'seed': 811,
    },
    't8_floor_athangudi_border': {
        'color': '#d9c39b', 'alt': '#6c2925', 'roughness': 0.28, 'kind': 'encaustic',
        'tile_m': [0.24, 0.24], 'normal': 0.6, 'seed': 812,
    },
    't8_floor_athangudi_diamond': {
        'color': '#e2cda1', 'roughness': 0.26, 'kind': 'stone', 'seed': 813,
    },
    't8_floor_athangudi_green': {
        'color': '#1e6045', 'alt': '#c5a145', 'roughness': 0.24, 'clearcoat': 0.40,
        'clearcoat_roughness': 0.16, 'kind': 'encaustic', 'tile_m': [0.54, 0.54], 'normal': 0.8, 'seed': 814,
    },
    't8_floor_gold_border': {
        'color': '#c99c35', 'alt': '#1e6045', 'roughness': 0.28, 'kind': 'encaustic',
        'tile_m': [0.22, 0.22], 'seed': 815,
    },
    't8_floor_red_oxide': {
        'color': '#a8472b', 'alt': '#8f3920', 'roughness': 0.34, 'clearcoat': 0.16,
        'kind': 'tile', 'tile_m': [0.46, 0.46], 'grout': '#6c2c18', 'seed': 816,
    },
    't8_floor_warm_ivory': {
        'color': '#ebe4d6', 'alt': '#ddd4c3', 'roughness': 0.26, 'clearcoat': 0.24,
        'kind': 'tile', 'tile_m': [0.80, 0.80], 'grout': '#cfc5b2', 'seed': 817,
    },
    # Water Court (Muttram / Kund)
    't8_black_granite': {
        'color': '#1e2022', 'alt': '#151719', 'roughness': 0.32, 'clearcoat': 0.16,
        'clearcoat_roughness': 0.20, 'kind': 'stone', 'tile_m': [0.90, 0.45], 'seed': 820,
    },
    't8_kota_slate_bed': {
        'color': '#2c3935', 'alt': '#222d2a', 'roughness': 0.30, 'kind': 'stone', 'tile_m': [0.65, 0.65], 'seed': 821,
    },
    't8_courtyard_water': {
        'color': '#557d78', 'roughness': 0.02, 'roughness_override': 0.02,
        'alpha': 0.42, 'glassOpacity': 0.32, 'glassReflectivity': 0.85, 'glassEnv': 1.8, 'kind': 'glass',
    },
    't8_petal_crimson': {'color': '#b81d38', 'roughness': 0.62, 'kind': 'fabric'},
    't8_petal_rose': {'color': '#e05880', 'roughness': 0.64, 'kind': 'fabric'},
    't8_petal_white': {'color': '#f9f6f0', 'roughness': 0.60, 'kind': 'fabric'},
    't8_petal_marigold': {'color': '#eb9d17', 'roughness': 0.62, 'kind': 'fabric'},
    't8_toran_leaf': {'color': '#2d5c2b', 'roughness': 0.68},
    # Architectural Wood, Terracotta Pillars & Mangalorean Roof Tiles
    't8_pillar_terracotta': {
        'color': '#7e3b28', 'alt': '#6b3020', 'roughness': 0.52, 'kind': 'render', 'seed': 825,
    },
    't8_beam_rosewood': {
        'color': '#4c2918', 'alt': '#3d2012', 'roughness': 0.40, 'kind': 'wood', 'seed': 826,
    },
    't8_teak_rich': {
        'color': '#6e3d20', 'alt': '#5a3018', 'roughness': 0.38, 'kind': 'wood', 'seed': 827,
    },
    't8_teak_honey': {
        'color': '#8f5932', 'alt': '#7b4926', 'roughness': 0.42, 'kind': 'wood', 'seed': 828,
    },
    't8_mangalore_tile': {
        'color': '#983f29', 'alt': '#7b301e', 'roughness': 0.68, 'kind': 'corrugated',
        'tile_m': [0.58, 0.58], 'normal': 5.0, 'seed': 829,
    },
    't8_terracotta_pot': {'color': '#a64b34', 'alt': '#8e3d28', 'roughness': 0.66, 'kind': 'render', 'seed': 830},
    't8_pot_green': {'color': '#265c42', 'roughness': 0.34, 'clearcoat': 0.35},
    # Painted Urli Pedestal
    't8_pedestal_blue': {'color': '#24739a', 'roughness': 0.38, 'clearcoat': 0.25},
    't8_pedestal_yellow': {'color': '#d8a627', 'roughness': 0.40, 'clearcoat': 0.25},
    't8_pedestal_green': {'color': '#2c7a48', 'roughness': 0.40, 'clearcoat': 0.25},
    # Signature Upholstery & Textiles (MUST be opaque where beds/sofas are concerned!)
    't8_velvet_mustard': {'color': '#c99324', 'alt': '#b5821c', 'roughness': 0.80, 'kind': 'fabric', 'seed': 835},
    't8_velvet_emerald': {'color': '#0f5c41', 'alt': '#0b4a34', 'roughness': 0.82, 'kind': 'fabric', 'seed': 836},
    't8_velvet_navy': {'color': '#132a52', 'alt': '#0e2040', 'roughness': 0.82, 'kind': 'fabric', 'seed': 837},
    't8_drape_saffron': {'color': '#d48a14', 'alt': '#be790d', 'roughness': 0.84, 'kind': 'fabric', 'seed': 838},
    't8_sheer_white': {
        'color': '#f6f3ec', 'roughness': 0.88, 'roughness_override': 0.72,
        'alpha': 0.46, 'glassOpacity': 0.38, 'glassReflectivity': 0.08, 'glassEnv': 0.35, 'kind': 'fabric',
    },
    't8_bed_linen': {'color': '#f5f1e7', 'alt': '#ece6d9', 'roughness': 0.88, 'kind': 'fabric', 'seed': 840},
    't8_duvet_cream': {'color': '#e8dfd0', 'alt': '#dcd1bf', 'roughness': 0.90, 'kind': 'fabric', 'seed': 841},
    't8_throw_sage': {'color': '#627c68', 'roughness': 0.88, 'kind': 'fabric', 'seed': 842},
    't8_throw_terracotta': {'color': '#a85239', 'roughness': 0.88, 'kind': 'fabric', 'seed': 843},
    't8_tablecloth_sage': {'color': '#7da38f', 'alt': '#6f9480', 'roughness': 0.88, 'kind': 'fabric', 'seed': 844},
    't8_charpai_dark': {'color': '#252a32', 'roughness': 0.86, 'kind': 'fabric'},
    't8_charpai_cream': {'color': '#e9e2d2', 'roughness': 0.88, 'kind': 'fabric'},
    't8_rug_jute': {'color': '#c7a471', 'alt': '#b28e5a', 'roughness': 0.96, 'kind': 'rug', 'seed': 845},
    't8_rug_stripe': {'color': '#a76f68', 'alt': '#d7cebf', 'roughness': 0.94, 'kind': 'rug', 'seed': 846},
    # Woven Baskets, Rattan, Cane & Turquoise Bistro Iron
    't8_wicker_light': {'color': '#d1a566', 'alt': '#b6894b', 'roughness': 0.78, 'kind': 'chick', 'tile_m': [0.45, 0.45], 'seed': 850},
    't8_wicker_mid': {'color': '#b07b42', 'alt': '#94622e', 'roughness': 0.78, 'kind': 'chick', 'tile_m': [0.45, 0.45], 'seed': 851},
    't8_wicker_dark': {'color': '#7c4c27', 'alt': '#643a1a', 'roughness': 0.76, 'kind': 'chick', 'tile_m': [0.45, 0.45], 'seed': 852},
    't8_rattan_honey': {'color': '#c38a46', 'alt': '#a87131', 'roughness': 0.62, 'kind': 'wood', 'seed': 853},
    't8_turquoise_iron': {'color': '#1fb0a0', 'roughness': 0.30, 'metallic': 0.48, 'clearcoat': 0.45, 'kind': 'metal', 'params': [0.30]},
    't8_ceramic_teal': {'color': '#18968f', 'roughness': 0.22, 'clearcoat': 0.65},
    # Metals, Glass, Mirror & Art
    't8_steel_brushed': {'color': '#c9cdd0', 'roughness': 0.24, 'metallic': 0.90, 'kind': 'brushed', 'params': [0.24]},
    't8_brass_antique': {'color': '#c9a048', 'roughness': 0.24, 'metallic': 0.88, 'kind': 'brushed', 'params': [0.24]},
    't8_iron_black': {'color': '#1f2326', 'roughness': 0.34, 'metallic': 0.82, 'kind': 'metal', 'params': [0.34]},
    't8_charcoal_slate': {'color': '#353a3e', 'alt': '#2a2e32', 'roughness': 0.56, 'kind': 'stone', 'tile_m': [0.90, 0.45], 'seed': 855},
    't8_portal_slate': {'color': '#26313a', 'roughness': 0.42, 'metallic': 0.18, 'kind': 'render'},
    't8_rail_glass': {
        'color': '#d9e8ea', 'roughness': 0.03, 'roughness_override': 0.025,
        'alpha': 0.28, 'glassOpacity': 0.22, 'glassReflectivity': 0.75, 'glassEnv': 1.8, 'kind': 'glass',
    },
    't8_mirror': {'color': '#d8dfe2', 'roughness': 0.04, 'metallic': 0.96, 'kind': 'metal', 'params': [0.04]},
    't8_art_botanical_1': {'color': '#c9beab', 'alt': '#4c6651', 'roughness': 0.68, 'kind': 'art', 'seed': 861},
    't8_art_botanical_2': {'color': '#d6cbb8', 'alt': '#8d5b3e', 'roughness': 0.68, 'kind': 'art', 'seed': 862},
    't8_warm_bulb': {'color': '#ffdfa0', 'roughness': 0.15, 'emission': 1.5, 'lumen_scale': 10, 'emissive': '#ffdfa0', 'emissive_strength': 5.0},
    't8_foliage_ivy': {'color': '#355e2f', 'roughness': 0.68},
    't8_foliage_bright': {'color': '#497a3a', 'roughness': 0.64},
    't8_kitchen_ivory': {'color': '#e9e1d2', 'roughness': 0.28, 'clearcoat': 0.35, 'kind': 'render'},
    't8_kitchen_olive': {'color': '#5c7260', 'roughness': 0.24, 'clearcoat': 0.40, 'kind': 'metal', 'params': [0.24]},
    't8_kitchen_granite': {'color': '#222527', 'alt': '#181a1c', 'roughness': 0.18, 'clearcoat': 0.55, 'kind': 'stone'},
}


def _register_t8_materials(scene: dict) -> None:
    mats = scene['materials']
    for k_name, spec in T8_MATERIALS.items():
        mats[k_name] = dict(spec)
    # Harmonize shared base materials so rooms feel warm, crisp & soulful (never stark clinical white or salmon!)
    mats['wall'] = dict(T8_MATERIALS['t8_wall_cream'])
    mats['floor'] = dict(T8_MATERIALS['t8_floor_warm_ivory'])
    mats['floor_ivory_vitrified_800'] = dict(T8_MATERIALS['t8_floor_warm_ivory'])
    mats['ivory-vitrified'] = dict(T8_MATERIALS['t8_floor_warm_ivory'])
    mats['cladding_fluted_teak'] = dict(T8_MATERIALS['t8_teak_rich'])
    mats['curtain_taupe_drape'] = dict(T8_MATERIALS['t8_drape_saffron'])
    mats['curtain_sheer_ivory'] = dict(T8_MATERIALS['t8_sheer_white'])
    mats['sofa_terracotta_velvet'] = dict(T8_MATERIALS['t8_velvet_mustard'])
    mats['kitchen_sage_teal_gloss'] = dict(T8_MATERIALS['t8_kitchen_ivory'])
    mats['kitchen_sage_teal_loft'] = dict(T8_MATERIALS['t8_kitchen_olive'])
    # Keep quartz_nano_white crisp ivory for bath fixtures, washer, ICU monitor cart & console tops;
    # dark honed granite is applied specifically to the kitchen worktop nodes below!
    mats['quartz_nano_white'] = {'color': '#f2ede4', 'roughness': 0.20, 'kind': 'marble', 'clearcoat': 0.25}
    mats['backsplash_fluted_ivory'] = {'color': '#dfd6c5', 'alt': '#cbbda6', 'roughness': 0.28, 'kind': 'tile', 'tile_m': [0.15, 0.30]}
    mats['doorframe'] = dict(T8_MATERIALS['t8_teak_rich'])
    mats['t5-door-teak'] = dict(T8_MATERIALS['t8_teak_rich'])
    mats['bp2-wall-ivory'] = dict(T8_MATERIALS['t8_wall_ext_lime'])

    # Balanced warm daylight exposure (no blown-out whitewash on ceilings or walls!)
    pres = scene.setdefault('presentation', {})
    pres.setdefault('exterior', {}).update(warmth=0.14, contrast=1.06, punch=0.34, vignette=0.18)
    pres.setdefault('interior', {}).update(
        daylightExposureScale=0.46,
        exposureScale=0.92,
        warmth=0.18,
        contrast=1.08,
        punch=0.32,
        vignette=0.20,
        dayLampLevel=0.58,
    )


# ---------------------------------------------------------------------------
# Reusable Sculpted Geometry Builders
# ---------------------------------------------------------------------------
def _cyl(k: SceneKit, base_or_center, radius: float, height: float, mat: str, f: int = -1, role: str = 'detail', rot=(0.0, 0.0, 0.0), owner: str | None = None):
    """Place a cylinder with owner metadata; upright cylinders rest on base_or_center[2], rotated ones center there."""
    x, y, z = float(base_or_center[0]), float(base_or_center[1]), float(base_or_center[2])
    if rot == (0.0, 0.0, 0.0) or rot == (0, 0, 0):
        z += float(height) * 0.5
    return k.node(k.cyl, mat, (x, y, z), (radius, radius, height), rot, floor=f, role=role, owner=owner)


def _add_tufted_sofa(
    k: SceneKit,
    origin: tuple[float, float],
    rot: float,
    z: float,
    width: float,
    depth: float,
    mat: str,
    leg_mat: str,
    floor: int,
    owner: str,
    n_cushions: int = 3,
    pillow_mat: str | None = None,
) -> Polygon:
    """Build a tailored tufted velvet sofa with tapered wood legs, arms, seat cushions & back tufting."""
    fr = _LocalFrame(k, origin, rot, z, floor=floor, owner=owner)
    hw, hd = width * 0.5, depth * 0.5
    leg_h = 0.14
    for lu in (-hw + 0.10, hw - 0.10):
        for lv in (-hd + 0.10, hd - 0.10):
            fr.cyl(lu, lv, leg_h * 0.5, 0.026, leg_h, leg_mat)
            fr.cyl(lu, lv, 0.02, 0.028, 0.04, 't8_brass_antique')
    # Solid under-frame + apron
    fr.rbox(0.0, 0.0, leg_h + 0.08, (width - 0.04, depth - 0.04, 0.16), mat, r=0.03)
    arm_w = 0.14
    inner_w = width - 2 * arm_w
    # Sculpted curved-top armrests
    for side in (-1.0, 1.0):
        fr.rbox(side * (hw - arm_w * 0.5), 0.0, leg_h + 0.30, (arm_w, depth - 0.02, 0.44), mat, r=0.045)
        fr.rbox(side * (hw - arm_w * 0.5), 0.0, leg_h + 0.52, (arm_w + 0.02, depth - 0.04, 0.08), mat, r=0.038)
    # Seat cushions
    cw = inner_w / n_cushions
    for i in range(n_cushions):
        cu = -inner_w * 0.5 + (i + 0.5) * cw
        fr.rbox(cu, -0.04, leg_h + 0.22, (cw - 0.018, depth - 0.18, 0.15), mat, r=0.045)
    # Tufted tall backrest (along +v side; sofa faces -v!)
    fr.rbox(0.0, hd - 0.12, leg_h + 0.44, (width - 0.04, 0.20, 0.56), mat, r=0.055)
    for i in range(n_cushions):
        cu = -inner_w * 0.5 + (i + 0.5) * cw
        fr.rbox(cu, hd - 0.20, leg_h + 0.45, (cw - 0.03, 0.09, 0.42), mat, r=0.04, tilt=0.08)
    # Optional accent bolsters / throw cushions
    if pillow_mat:
        for side in (-1.0, 1.0):
            fr.rbox(side * (inner_w * 0.5 - 0.16), hd - 0.28, leg_h + 0.41, (0.30, 0.10, 0.28), pillow_mat, r=0.04, tilt=0.18)
    return fr.poly(-hw, hw, -hd, hd)


def _add_teak_marble_coffee_table(
    k: SceneKit,
    origin: tuple[float, float],
    rot: float,
    z: float,
    width: float,
    depth: float,
    height: float,
    floor: int,
    owner: str,
    top_mat: str = 'dining_marble_top',
    wood_mat: str = 't8_teak_rich',
) -> Polygon:
    """Grounded solid-teak coffee table with 4 real legs, stretchers, apron, and marble top."""
    fr = _LocalFrame(k, origin, rot, z, floor=floor, owner=owner)
    hw, hd = width * 0.5, depth * 0.5
    top_t = 0.036
    apron_h = 0.055
    leg_h = height - top_t
    for lu in (-hw + 0.07, hw - 0.07):
        for lv in (-hd + 0.07, hd - 0.07):
            fr.cyl(lu, lv, leg_h * 0.5, 0.024, leg_h, wood_mat)
            fr.cyl(lu, lv, 0.018, 0.026, 0.036, 't8_brass_antique')
    # Perimeter apron & lower slatted magazine shelf
    fr.box(0.0, 0.0, leg_h - apron_h * 0.5, (width - 0.12, depth - 0.12, apron_h), wood_mat)
    fr.rbox(0.0, 0.0, 0.13, (width - 0.16, depth - 0.16, 0.022), wood_mat, r=0.008)
    # Teak beveled rim + marble inset top
    fr.rbox(0.0, 0.0, height - top_t * 0.5, (width, depth, top_t), top_mat, r=0.012)
    # Subtle brass tray & ceramic bowl centerpiece
    fr.cyl(0.04, 0.0, height + 0.012, 0.12, 0.022, 't8_brass_antique', role='detail')
    fr.cyl(-0.14, 0.05, height + 0.048, 0.055, 0.095, 't8_ceramic_teal', role='detail')
    return fr.poly(-hw, hw, -hd, hd)


def _add_stepped_terracotta_pillar(
    k: SceneKit,
    x_ft: float,
    y_ft: float,
    z_bot: float,
    z_top: float,
    floor: int,
    owner: str,
    shaft_w: float = 0.34,
) -> None:
    """Chunky South Indian red-oxide / terracotta square column with triple-stepped molded capital (sec_04, sec_15)."""
    cx, cy = local_m(x_ft, y_ft)
    hs = shaft_w * 0.5
    # Dark granite base plinth
    k.rect((cx - hs - 0.035, cy - hs - 0.035, z_bot, cx + hs + 0.035, cy + hs + 0.035, z_bot + 0.10), 't8_black_granite', floor, 'post', owner=owner)
    k.rect((cx - hs - 0.018, cy - hs - 0.018, z_bot + 0.10, cx + hs + 0.018, cy + hs + 0.018, z_bot + 0.16), 't8_pillar_terracotta', floor, 'post', owner=owner)
    # Main vertical square shaft
    cap_z0 = z_top - 0.44
    k.rect((cx - hs, cy - hs, z_bot + 0.16, cx + hs, cy + hs, cap_z0), 't8_pillar_terracotta', floor, 'post', owner=owner)
    # Subtle vertical groove corner moldings
    # Triple-stepped South Indian heritage square capital collars
    for dz0, dz1, pad in ((0.00, 0.09, 0.022), (0.09, 0.12, 0.006), (0.12, 0.24, 0.042), (0.24, 0.27, 0.018), (0.27, 0.44, 0.062)):
        k.rect((cx - hs - pad, cy - hs - pad, cap_z0 + dz0, cx + hs + pad, cy + hs + pad, cap_z0 + dz1), 't8_pillar_terracotta', floor, 'post', owner=owner)


def _add_brass_kuthuvilakku(k: SceneKit, cx: float, cy: float, z: float, floor: int, owner: str) -> None:
    """Traditional tall South Indian brass standing oil lamp (sec_15, sec_30)."""
    profile = [
        (0.0, 0.0), (0.105, 0.0), (0.095, 0.025), (0.045, 0.055),
        (0.022, 0.12), (0.034, 0.20), (0.018, 0.28), (0.030, 0.36),
        (0.016, 0.44), (0.088, 0.48), (0.092, 0.51), (0.032, 0.52),
        (0.018, 0.59), (0.026, 0.64), (0.005, 0.70), (0.0, 0.71),
    ]
    _lathe(k, (cx, cy, z), profile, 't8_brass_antique', floor=floor, role='detail', sections=20, owner=owner)
    _cyl(k, (cx, cy, z + 0.52), 0.022, 0.028, 't8_warm_bulb', floor, 'detail', owner=owner)


def _add_sunken_water_court(k: SceneKit, floor: int = 0) -> None:
    """Sunken/stepped honed black-granite indoor reflection water court (Muttram/Kund) directly
    under the double-height skylight, with floating rose & jasmine petals and painted urli pedestal
    (sec_04, sec_07, sec_10, sec_30)."""
    owner = 't8/water-court'
    # x_ft: 20.55..25.25 (4.7 ft), y_ft: 25.45..32.15 (6.7 ft) — directly on the axial entry sightline!
    px0, py0, px1, py1 = box_m(20.55, 25.45, 25.25, 32.15)
    outer = box(px0, py0, px1, py1)
    mid = outer.buffer(-0.20, join_style=2)
    inner = outer.buffer(-0.37, join_style=2)

    # Tier 1 outer honed black-granite seating/step curb (z = 0.00..0.145 m)
    k.poly_mesh(outer.difference(mid), 0.0, 0.145, 't8_black_granite', floor, 'finish', f'{owner}/curb-outer', owner)
    # Tier 2 inner black-granite step down toward water (z = 0.00..0.085 m)
    k.poly_mesh(mid.difference(inner), 0.0, 0.085, 't8_black_granite', floor, 'finish', f'{owner}/curb-inner', owner)
    # Dark Kota green-slate pool floor bed (z = 0.00..0.022 m)
    k.poly_mesh(inner, 0.0, 0.022, 't8_kota_slate_bed', floor, 'finish', f'{owner}/pool-bed', owner)
    # Reflective crystal water surface plane (z = 0.068..0.074 m)
    k.poly_mesh(inner, 0.068, 0.074, 't8_courtyard_water', floor, 'detail', f'{owner}/water-surface', owner)

    # Subtle granite miter coping inlays & warm recessed step graze
    ix0, iy0, ix1, iy1 = inner.bounds
    k.rect((ix0 + 0.02, iy0, 0.076, ix1 - 0.02, iy0 + 0.012, 0.083), 'cove_led_warm', floor, 'cove', owner=owner)
    k.rect((ix0 + 0.02, iy1 - 0.012, 0.076, ix1 - 0.02, iy1, 0.083), 'cove_led_warm', floor, 'cove', owner=owner)

    # Scattered floating rose, crimson, pink, marigold & white jasmine flower petals across the water
    rng = random.Random(8088)
    petal_mats = ['t8_petal_crimson', 't8_petal_crimson', 't8_petal_rose', 't8_petal_white', 't8_petal_white', 't8_petal_marigold']
    for i in range(72):
        fx = rng.uniform(ix0 + 0.07, ix1 - 0.07)
        fy = rng.uniform(iy0 + 0.06, iy1 - 0.06)
        rad = rng.uniform(0.016, 0.036)
        pm = rng.choice(petal_mats)
        _cyl(k, (fx, fy, 0.077), rad, 0.006, pm, floor, 'detail', owner=owner)
        if i % 5 == 0:
            # Small floral cluster ring
            for a_i in range(4):
                ang = a_i * math.pi * 0.5 + rng.uniform(-0.3, 0.3)
                _cyl(k, (fx + math.cos(ang) * 0.032, fy + math.sin(ang) * 0.032, 0.078), rad * 0.65, 0.006, pm, floor, 'detail', owner=owner)

    # Central painted circular heritage pedestal & terracotta-and-brass floral urli bowl (near north rim, visible from entry!)
    ux, uy = local_m(22.90, 26.85)
    _cyl(k, (ux, uy, 0.022), 0.145, 0.07, 't8_pedestal_blue', floor, 'detail', owner=owner)
    _cyl(k, (ux, uy, 0.092), 0.115, 0.09, 't8_pedestal_yellow', floor, 'detail', owner=owner)
    _cyl(k, (ux, uy, 0.182), 0.090, 0.06, 't8_pedestal_green', floor, 'detail', owner=owner)
    _cyl(k, (ux, uy, 0.242), 0.125, 0.04, 't8_brass_antique', floor, 'detail', owner=owner)
    # Terracotta urli bowl overflowing with crimson rose petals & jasmine blossoms
    urli_prof = [
        (0.0, 0.28), (0.12, 0.28), (0.19, 0.33), (0.215, 0.40),
        (0.225, 0.42), (0.195, 0.425), (0.18, 0.39), (0.0, 0.39),
    ]
    _lathe(k, (ux, uy, 0.0), urli_prof, 't8_terracotta_pot', floor=floor, role='detail', sections=28, owner=owner)
    _cyl(k, (ux, uy, 0.395), 0.185, 0.025, 't8_petal_crimson', floor, 'detail', owner=owner)
    for a_i in range(7):
        ang = a_i * 2.0 * math.pi / 7.0
        _cyl(k, (ux + math.cos(ang) * 0.085, uy + math.sin(ang) * 0.085, 0.422), 0.026, 0.012, 't8_petal_white' if a_i % 2 == 0 else 't8_petal_marigold', floor, 'detail', owner=owner)
    _cyl(k, (ux, uy, 0.426), 0.032, 0.014, 't8_petal_rose', floor, 'detail', owner=owner)

    # Four chunky stepped terracotta heritage columns framing the water court (supporting north & south atrium beams!)
    for idx, (cx_ft, cy_ft) in enumerate([(20.45, 25.00), (25.35, 25.00), (20.45, 32.98), (25.35, 32.98)]):
        _add_stepped_terracotta_pillar(k, cx_ft, cy_ft, 0.0, FLOOR_H_M - 0.17, floor, f'{owner}/pillar-{idx}')

    # Brass kuthuvilakku oil lamps & potted indoor ficus plants beside the north pillars
    lx1, ly1 = local_m(20.95, 24.75)
    lx2, ly2 = local_m(24.85, 24.75)
    _add_brass_kuthuvilakku(k, lx1, ly1, 0.0, floor, f'{owner}/lamp-w')
    _add_brass_kuthuvilakku(k, lx2, ly2, 0.0, floor, f'{owner}/lamp-e')
    for pid, (px_ft, py_ft) in (('ficus-nw', (20.00, 25.85)), ('ficus-ne', (25.80, 25.85)), ('ficus-sw', (20.00, 31.85)), ('ficus-se', (25.80, 31.85))):
        px, py = local_m(px_ft, py_ft)
        add_sculpted_planter(k, px, py, 0.0, 0.15, 0.28, 't8_terracotta_pot', style='monstera', floor=floor, owner=f'{owner}/{pid}')


def _add_peacock_arch_vignette(
    k: SceneKit,
    wall_axis: str,
    wall_coord: float,
    center_span: float,
    normal_sign: float,
    z_floor: float,
    floor: int,
    owner: str,
    with_chairs: bool = True,
    wall_span: float = 2.05,
    wall_height: float = 2.95,
) -> None:
    """Build the iconic South Indian video feature (sec_10 & sec_21):
    Soft lavender-grey wall + crisp white-molded semicircular peacock-teal arched accent panel +
    6 layered circular woven wicker/bamboo wall baskets (tokri art) + winnowing fan + trailing
    green vine, optionally paired with twin deep-navy velvet barrel chairs (brass-tipped black
    legs), compact solid-teak side table, and potted snake plants!

    wall_axis == 'y': wall lies at constant scene Y = wall_coord; span runs along scene X; normal_sign along Y.
    wall_axis == 'x': wall lies at constant scene X = wall_coord; span runs along scene Y; normal_sign along X.
    """
    def _pt(s: float, off: float, z: float) -> tuple[float, float, float]:
        if wall_axis == 'y':
            return (center_span + s, wall_coord + normal_sign * off, z_floor + z)
        return (wall_coord + normal_sign * off, center_span + s, z_floor + z)

    def _panel_rect(s0: float, s1: float, o0: float, o1: float, z0: float, z1: float, mat: str, role: str = 'wall-panel') -> None:
        if wall_axis == 'y':
            ya, yb = sorted((wall_coord + normal_sign * o0, wall_coord + normal_sign * o1))
            k.rect((center_span + min(s0, s1), ya, z_floor + z0, center_span + max(s0, s1), yb, z_floor + z1), mat, floor, role, owner=owner)
        else:
            xa, xb = sorted((wall_coord + normal_sign * o0, wall_coord + normal_sign * o1))
            k.rect((xa, center_span + min(s0, s1), z_floor + z0, xb, center_span + max(s0, s1), z_floor + z1), mat, floor, role, owner=owner)

    # 1. Soft lavender-grey backdrop wall panel
    _panel_rect(-wall_span * 0.5, wall_span * 0.5, 0.0, 0.018, 0.0, wall_height, 't8_wall_lavender')

    # 2. Semicircular arched peacock-teal painted/recessed panel + crisp white outer arch trim molding
    arch_r = 0.68
    spring_z = 1.44
    n_arc = 28
    # Build crisp pure-numpy semicircular arch panel + annular arched trim frame (no earcut dep!)
    def _build_arch_solid(r_out: float, r_in: float | None, thickness: float, off_start: float, mat: str, role: str) -> None:
        def _w(s_val: float, z_val: float, off_val: float) -> tuple[float, float, float]:
            if wall_axis == 'y':
                return (center_span + s_val, wall_coord + normal_sign * off_val, z_floor + z_val)
            return (wall_coord + normal_sign * off_val, center_span + s_val, z_floor + z_val)

        if r_in is None:
            # Lower rectangular panel
            _panel_rect(-r_out, r_out, off_start, off_start + thickness, 0.0, spring_z, mat, role)
            # Upper semicircular fan disc extruded along normal
            verts = []
            faces = []
            o0, o1 = off_start, off_start + thickness
            verts.append(_w(0.0, spring_z, o0))  # 0
            verts.append(_w(0.0, spring_z, o1))  # 1
            for i in range(n_arc + 1):
                ang = i * math.pi / n_arc
                vs, vz = r_out * math.cos(ang), spring_z + r_out * math.sin(ang)
                verts.append(_w(vs, vz, o0))
                verts.append(_w(vs, vz, o1))
            for i in range(n_arc):
                b0, f0 = 2 + 2 * i, 3 + 2 * i
                b1, f1 = 4 + 2 * i, 5 + 2 * i
                faces.extend([[0, b1, b0], [1, f0, f1], [b0, b1, f1], [b0, f1, f0]])
            mw = trimesh.Trimesh(vertices=np.array(verts, float), faces=np.array(faces, int), process=False)
            mw.fix_normals()
            k.node(k.asset(mw, smooth=False), mat, (0.0, 0.0, 0.0), floor=floor, role=role, owner=owner)
        else:
            # Left & right vertical molding legs
            _panel_rect(-r_out, -r_in, off_start, off_start + thickness, 0.0, spring_z, mat, role)
            _panel_rect(r_in, r_out, off_start, off_start + thickness, 0.0, spring_z, mat, role)
            # Upper annular semicircular arch molding ribbon
            verts = []
            faces = []
            o0, o1 = off_start, off_start + thickness
            for i in range(n_arc + 1):
                ang = i * math.pi / n_arc
                c_a, s_a = math.cos(ang), math.sin(ang)
                verts.append(_w(r_in * c_a, spring_z + r_in * s_a, o0))
                verts.append(_w(r_out * c_a, spring_z + r_out * s_a, o0))
                verts.append(_w(r_out * c_a, spring_z + r_out * s_a, o1))
                verts.append(_w(r_in * c_a, spring_z + r_in * s_a, o1))
            for i in range(n_arc):
                a = 4 * i
                b = 4 * (i + 1)
                faces.extend([
                    [a + 0, b + 1, a + 1], [a + 0, b + 0, b + 1],
                    [a + 2, b + 3, a + 3], [a + 2, b + 2, b + 3],
                    [a + 1, b + 2, a + 2], [a + 1, b + 1, b + 2],
                    [a + 3, b + 0, a + 0], [a + 3, b + 3, b + 0],
                ])
            mw = trimesh.Trimesh(vertices=np.array(verts, float), faces=np.array(faces, int), process=False)
            mw.fix_normals()
            k.node(k.asset(mw, smooth=False), mat, (0.0, 0.0, 0.0), floor=floor, role=role, owner=owner)

    _build_arch_solid(arch_r, None, 0.012, 0.018, 't8_arch_teal', 'wall-panel')
    _build_arch_solid(arch_r + 0.036, arch_r - 0.004, 0.024, 0.018, 't8_arch_trim_white', 'detail')

    # 3. Layered natural woven wicker/bamboo wall baskets (tokri art) matching sec_21's exact organic cluster!
    rot_basket = (math.pi / 2.0, 0.0, 0.0) if wall_axis == 'y' else (0.0, math.pi / 2.0, 0.0)
    baskets = [
        ( 0.02, 1.88, 0.145, 't8_wicker_dark'),
        (-0.18, 1.70, 0.130, 't8_wicker_mid'),
        ( 0.17, 1.66, 0.105, 't8_wicker_light'),
        ( 0.01, 1.48, 0.165, 't8_wicker_dark'),
        (-0.23, 1.30, 0.140, 't8_wicker_light'),
        ( 0.00, 1.07, 0.175, 't8_wicker_mid'),
        ( 0.23, 1.24, 0.115, 't8_wicker_light'),
    ]
    for bs, bz, br, bmat in baskets:
        _cyl(k, _pt(bs, 0.044, bz), br, 0.026, bmat, floor, 'detail', rot=rot_basket, owner=owner)
        _cyl(k, _pt(bs, 0.056, bz), br * 0.72, 0.014, 't8_wicker_light' if bmat == 't8_wicker_dark' else 't8_wicker_dark', floor, 'detail', rot=rot_basket, owner=owner)
    # Trailing hanging money-plant vine tumbling down right side of basket cluster
    for vi in range(10):
        vs = 0.21 + 0.03 * math.sin(vi * 0.9)
        vz = 1.60 - vi * 0.055
        _cyl(k, _pt(vs, 0.062, vz), 0.026, 0.008, 't8_foliage_ivy' if vi % 2 == 0 else 't8_foliage_bright', floor, 'detail', rot=rot_basket, owner=owner)

    if not with_chairs:
        return

    # 4. Twin sculpted deep-navy velvet barrel chairs (black legs + brass ferrules) & compact solid-teak side table
    face_rot = 0.0 if (wall_axis == 'y' and normal_sign < 0) else math.pi
    if wall_axis == 'x':
        face_rot = -math.pi / 2.0 if normal_sign < 0 else math.pi / 2.0

    # Compact solid-teak square table centered before the arch
    tx, ty, _ = _pt(0.0, 0.44, 0.0)
    fr_t = _LocalFrame(k, (tx, ty), face_rot, z_floor, floor=floor, owner=owner)
    for lu in (-0.18, 0.18):
        for lv in (-0.16, 0.16):
            fr_t.box(lu, lv, 0.22, (0.042, 0.042, 0.44), 't8_teak_rich')
    fr_t.rbox(0.0, 0.0, 0.455, (0.46, 0.42, 0.036), 't8_teak_rich', r=0.008)
    fr_t.box(0.0, 0.0, 0.41, (0.38, 0.34, 0.055), 't8_teak_rich')

    # Twin deep-navy velvet barrel accent chairs angled slightly inward toward the table
    for side in (-1.0, 1.0):
        cx, cy, _ = _pt(side * 0.58, 0.48, 0.0)
        chair_rot = face_rot + side * 0.42
        fr_c = _LocalFrame(k, (cx, cy), chair_rot, z_floor, floor=floor, owner=owner)
        # 4 slim splayed matte-black legs with brushed brass tips
        for lu in (-0.19, 0.19):
            for lv in (-0.18, 0.18):
                fr_c.rod(lu * 0.85, lv * 0.85, 0.39, lu * 1.12, lv * 1.12, 0.0, 0.015, 't8_iron_black')
                fr_c.cyl(lu * 1.10, lv * 1.10, 0.03, 0.017, 0.06, 't8_brass_antique')
        # Curved plush navy velvet seat + wraparound barrel backrest
        fr_c.rbox(0.0, 0.0, 0.42, (0.50, 0.48, 0.10), 't8_velvet_navy', r=0.045)
        fr_c.rbox(0.0, 0.20, 0.64, (0.48, 0.10, 0.40), 't8_velvet_navy', r=0.045, tilt=0.10)
        for arm_s in (-1.0, 1.0):
            fr_c.rbox(arm_s * 0.22, 0.06, 0.56, (0.08, 0.30, 0.24), 't8_velvet_navy', r=0.035)

    # Twin dark-green glazed ceramic pots with upright snake plants flanking the chairs
    for side in (-1.0, 1.0):
        px, py, _ = _pt(side * 0.94, 0.30, 0.0)
        add_sculpted_planter(k, px, py, z_floor, 0.13, 0.28, 't8_pot_green', style='areca', floor=floor, owner=f'{owner}/plant-{int(side)}')


def _add_sunburst_peacock_chair(
    k: SceneKit,
    origin: tuple[float, float],
    rot: float,
    z: float,
    mat: str,
    floor: int,
    owner: str,
) -> Polygon:
    """Sculpted sunburst / peacock-back bistro chair (turquoise wrought-iron or natural rattan, sec_22 & sec_23)."""
    fr = _LocalFrame(k, origin, rot, z, floor=floor, owner=owner)
    # 4 slim splayed curved legs + cross ring brace
    for ang_deg in (40, 140, 220, 320):
        a = math.radians(ang_deg)
        fr.rod(0.18 * math.cos(a), 0.18 * math.sin(a), 0.43, 0.23 * math.cos(a), 0.23 * math.sin(a), 0.0, 0.011, mat)
    # Circular frame seat + radiating seat ribs
    seat_ring = trimesh.creation.torus(major_radius=0.22, minor_radius=0.013, major_sections=24, minor_sections=10)
    k.node(k.asset(seat_ring, smooth=True), mat, (origin[0], origin[1], z + 0.44), floor=floor, role='furniture', owner=owner)
    fr.cyl(0.0, 0.0, 0.438, 0.205, 0.016, mat)
    # Oval/round sunburst backrest behind seat (+v) with 9 radiating spokes!
    back_cx, back_cy = fr.at(0.0, 0.20)
    back_ring = trimesh.creation.torus(major_radius=0.24, minor_radius=0.014, major_sections=28, minor_sections=10)
    k.node(k.asset(back_ring, smooth=True), mat, (back_cx, back_cy, z + 0.72), rot=(math.pi / 2.0 - 0.14, 0.0, rot), floor=floor, role='furniture', owner=owner)
    for si in range(9):
        a = -math.pi * 0.42 + si * (math.pi * 0.84 / 8.0)
        fr.rod(0.0, 0.18, 0.50, 0.22 * math.sin(a), 0.21 + 0.03 * math.cos(a), 0.72 + 0.22 * math.cos(a), 0.008, mat)
    # Curved armrests
    for side in (-1.0, 1.0):
        fr.rod(side * 0.22, 0.16, 0.62, side * 0.24, -0.06, 0.59, 0.011, mat)
        fr.rod(side * 0.24, -0.06, 0.59, side * 0.21, -0.10, 0.44, 0.011, mat)
    return fr.poly(-0.28, 0.28, -0.28, 0.28)


def _add_vintage_lantern(k: SceneKit, x: float, y: float, z: float, nx: float, ny: float, floor: int, owner: str, power: float = 12.0) -> None:
    """Vintage matte-black wrought-iron wall-mounted hurricane lantern sconce (sec_16 & sec_23)."""
    k.rect((x - 0.04, y - 0.04, z - 0.08, x + 0.04, y + 0.04, z + 0.08), 't8_iron_black', floor, 'fixture', owner=owner)
    lx, ly = x + nx * 0.14, y + ny * 0.14
    _beam_owned(k, (x, y, z + 0.05), (lx, ly, z + 0.10), 0.010, 't8_iron_black', floor, 'fixture', owner)
    _cyl(k, (lx, ly, z + 0.06), 0.082, 0.032, 't8_iron_black', floor, 'fixture', owner=owner)
    _cyl(k, (lx, ly, z - 0.12), 0.068, 0.035, 't8_iron_black', floor, 'fixture', owner=owner)
    _cyl(k, (lx, ly, z - 0.085), 0.044, 0.13, 't8_warm_bulb', floor, 'fixture', owner=owner)
    for a_i in range(4):
        ang = a_i * math.pi * 0.5
        _beam_owned(k, (lx + 0.068 * math.cos(ang), ly + 0.068 * math.sin(ang), z - 0.10),
                    (lx + 0.068 * math.cos(ang), ly + 0.068 * math.sin(ang), z + 0.06),
                    0.006, 't8_iron_black', floor, 'fixture', owner)
    k.light((lx + nx * 0.08, ly + ny * 0.08, z - 0.02), power, kind='sconce', color='#ffdfa8')


def _add_upgraded_heritage_bed(
    k: SceneKit,
    x0_ft: float,
    y0_ft: float,
    x1_ft: float,
    y1_ft: float,
    head_dir: str,
    f_idx: int,
    H: float,
    room_id: str,
    throw_mat: str = 't8_velvet_mustard',
    single: bool = False,
    with_nightstands: bool = True,
) -> None:
    """Solid-teak modern-heritage bed with OPAQUE cotton mattress, plush duvet, folded color throw,
    sculpted pillows, fluted teak accent headboard panel, warm lamps & grounded legs (fixes T7 sheer mattress!)."""
    bx0, by0, bx1, by1 = box_m(x0_ft, y0_ft, x1_ft, y1_ft)
    z0 = f_idx * H
    owner = f'{room_id}/bed'
    cx, cy = 0.5 * (bx0 + bx1), 0.5 * (by0 + by1)
    # 4 solid teak legs + recessed plinth base
    for lx in (bx0 + 0.09, bx1 - 0.09):
        for ly in (by0 + 0.09, by1 - 0.09):
            _cyl(k, (lx, ly, z0), 0.032, 0.14, 't8_teak_rich', f_idx, 'furniture', owner=owner)
    _rbox(k, (cx, cy, z0 + 0.22), (bx1 - bx0, by1 - by0, 0.18), 't8_teak_rich', floor=f_idx, r=0.02, owner=owner)
    # OPAQUE crisp cotton-ivory mattress (never transparent!)
    _rbox(k, (cx, cy, z0 + 0.42), (bx1 - bx0 - 0.06, by1 - by0 - 0.06, 0.23), 't8_bed_linen', floor=f_idx, r=0.04, owner=owner)
    # Subtle warm under-bed glow
    k.rect((bx0 + 0.08, by0 + 0.08, z0 + 0.02, bx1 - 0.08, by1 - 0.08, z0 + 0.035), 'cove_led_warm', f_idx, 'cove', owner=owner)

    # Headboard, duvet, folded throw, dual pillows & fluted teak feature panel oriented by head_dir
    if head_dir == 'north':  # +X
        bw = by1 - by0
        _rbox(k, (bx1 - 0.06, cy, z0 + 0.74), (0.11, bw + 0.14, 1.24), 't8_teak_rich', floor=f_idx, r=0.025, owner=owner)
        _rbox(k, (bx1 - 0.11, cy, z0 + 0.80), (0.06, bw - 0.04, 0.78), 't8_duvet_cream', floor=f_idx, r=0.03, owner=owner)
        # Duvet + folded foot throw
        _rbox(k, (bx0 + 0.62, cy, z0 + 0.54), (bx1 - bx0 - 0.68, bw - 0.04, 0.09), 't8_duvet_cream', floor=f_idx, r=0.035, owner=owner)
        _rbox(k, (bx0 + 0.30, cy, z0 + 0.575), (0.50, bw - 0.02, 0.055), throw_mat, floor=f_idx, r=0.025, owner=owner)
        for py_off in ([0.0] if single else [-bw * 0.24, bw * 0.24]):
            _rbox(k, (bx1 - 0.34, cy + py_off, z0 + 0.59), (0.34, bw * (0.62 if single else 0.38), 0.13), 't8_bed_linen', floor=f_idx, r=0.045, owner=owner)
            _rbox(k, (bx1 - 0.50, cy + py_off, z0 + 0.58), (0.14, bw * (0.48 if single else 0.28), 0.11), throw_mat, floor=f_idx, r=0.04, owner=owner)
        if with_nightstands and not single:
            for side in (-1.0, 1.0):
                ny = cy + side * (bw * 0.5 + 0.30)
                k.rect((bx1 - 0.44, ny - 0.21, z0 + 0.12, bx1 - 0.02, ny + 0.21, z0 + 0.50), 't8_teak_rich', f_idx, 'furniture', owner=owner)
                _cyl(k, (bx1 - 0.22, ny, z0 + 0.50), 0.055, 0.18, 't8_brass_antique', f_idx, 'detail', owner=owner)
                _cyl(k, (bx1 - 0.22, ny, z0 + 0.66), 0.11, 0.16, 't8_warm_bulb', f_idx, 'fixture', owner=owner)
    elif head_dir == 'south':  # -X
        bw = by1 - by0
        _rbox(k, (bx0 + 0.06, cy, z0 + 0.74), (0.11, bw + 0.14, 1.24), 't8_teak_rich', floor=f_idx, r=0.025, owner=owner)
        _rbox(k, (bx0 + 0.11, cy, z0 + 0.80), (0.06, bw - 0.04, 0.78), 't8_duvet_cream', floor=f_idx, r=0.03, owner=owner)
        # Vertical slatted teak accent wall behind headboard
        for ri in range(11):
            ry = by0 - 0.36 + ri * ((bw + 0.72) / 10.0)
            k.rect((bx0 - 0.06, ry - 0.025, z0 + 0.10, bx0 - 0.02, ry + 0.025, z0 + 2.45), 't8_teak_honey', f_idx, 'wall-panel', owner=owner)
        _rbox(k, (bx1 - 0.62, cy, z0 + 0.54), (bx1 - bx0 - 0.68, bw - 0.04, 0.09), 't8_duvet_cream', floor=f_idx, r=0.035, owner=owner)
        _rbox(k, (bx1 - 0.30, cy, z0 + 0.575), (0.50, bw - 0.02, 0.055), throw_mat, floor=f_idx, r=0.025, owner=owner)
        for py_off in ([0.0] if single else [-bw * 0.24, bw * 0.24]):
            _rbox(k, (bx0 + 0.34, cy + py_off, z0 + 0.59), (0.34, bw * (0.62 if single else 0.38), 0.13), 't8_bed_linen', floor=f_idx, r=0.045, owner=owner)
            _rbox(k, (bx0 + 0.50, cy + py_off, z0 + 0.58), (0.14, bw * (0.48 if single else 0.28), 0.11), throw_mat, floor=f_idx, r=0.04, owner=owner)
        if with_nightstands and not single:
            for side in (-1.0, 1.0):
                ny = cy + side * (bw * 0.5 + 0.30)
                k.rect((bx0 + 0.02, ny - 0.21, z0 + 0.12, bx0 + 0.44, ny + 0.21, z0 + 0.50), 't8_teak_rich', f_idx, 'furniture', owner=owner)
                _cyl(k, (bx0 + 0.22, ny, z0 + 0.50), 0.055, 0.18, 't8_brass_antique', f_idx, 'detail', owner=owner)
                _cyl(k, (bx0 + 0.22, ny, z0 + 0.66), 0.11, 0.16, 't8_warm_bulb', f_idx, 'fixture', owner=owner)
    elif head_dir == 'west':  # +Y
        bw = bx1 - bx0
        _rbox(k, (cx, by1 - 0.06, z0 + 0.74), (bw + 0.12, 0.11, 1.24), 't8_teak_rich', floor=f_idx, r=0.025, owner=owner)
        _rbox(k, (cx, by1 - 0.11, z0 + 0.80), (bw - 0.04, 0.06, 0.78), 't8_duvet_cream', floor=f_idx, r=0.03, owner=owner)
        _rbox(k, (cx, by0 + 0.62, z0 + 0.54), (bw - 0.04, by1 - by0 - 0.68, 0.09), 't8_duvet_cream', floor=f_idx, r=0.035, owner=owner)
        _rbox(k, (cx, by0 + 0.30, z0 + 0.575), (bw - 0.02, 0.48, 0.055), throw_mat, floor=f_idx, r=0.025, owner=owner)
        for px_off in ([0.0] if single else [-bw * 0.24, bw * 0.24]):
            _rbox(k, (cx + px_off, by1 - 0.34, z0 + 0.59), (bw * (0.62 if single else 0.38), 0.34, 0.13), 't8_bed_linen', floor=f_idx, r=0.045, owner=owner)
            _rbox(k, (cx + px_off, by1 - 0.50, z0 + 0.58), (bw * (0.48 if single else 0.28), 0.14, 0.11), throw_mat, floor=f_idx, r=0.04, owner=owner)
        if with_nightstands and not single:
            for side in (-1.0, 1.0):
                nx = cx + side * (bw * 0.5 + 0.28)
                k.rect((nx - 0.20, by1 - 0.44, z0 + 0.12, nx + 0.20, by1 - 0.02, z0 + 0.50), 't8_teak_rich', f_idx, 'furniture', owner=owner)
                _cyl(k, (nx, by1 - 0.22, z0 + 0.50), 0.052, 0.17, 't8_brass_antique', f_idx, 'detail', owner=owner)
                _cyl(k, (nx, by1 - 0.22, z0 + 0.65), 0.10, 0.15, 't8_warm_bulb', f_idx, 'fixture', owner=owner)
    elif head_dir == 'east':  # -Y (Home ICU bed)
        bw = bx1 - bx0
        _rbox(k, (cx, by0 + 0.06, z0 + 0.68), (bw + 0.08, 0.10, 1.12), 't8_teak_honey', floor=f_idx, r=0.025, owner=owner)
        _rbox(k, (cx, by1 - 0.62, z0 + 0.54), (bw - 0.04, by1 - by0 - 0.68, 0.085), 't8_bed_linen', floor=f_idx, r=0.035, owner=owner)
        _rbox(k, (cx, by1 - 0.30, z0 + 0.575), (bw - 0.02, 0.44, 0.05), throw_mat, floor=f_idx, r=0.025, owner=owner)
        for px_off in (-bw * 0.22, bw * 0.22):
            _rbox(k, (cx + px_off, by0 + 0.34, z0 + 0.59), (bw * 0.36, 0.32, 0.13), 't8_bed_linen', floor=f_idx, r=0.045, owner=owner)

    # Woven jute/warm rug beneath bedroom bed
    if not single and room_id != 'home_icu':
        k.rect((bx0 - 0.45, by0 - 0.45, z0 + 0.004, bx1 + 0.45, by1 + 0.45, z0 + 0.014), 't8_rug_jute', f_idx, 'rug', owner=owner)
    k.furnishing('bed' if not single else 'single-bed', {'id': room_id, 'floor': f_idx}, box(bx0, by0, bx1, by1))


def _add_sloped_mangalore_canopy(
    k: SceneKit,
    x0_ft: float,
    y0_ft: float,
    x1_ft: float,
    y1_ft: float,
    z_high: float,
    z_low: float,
    slope_toward: str,
    floor: int,
    owner: str,
    add_posts: bool = True,
    post_z_bot: float = 0.0,
) -> None:
    """Build a pitched Mangalorean terracotta clay-tile veranda roof with exposed dark-wood rafters,
    purlins, edge fascia, and slender steel/timber posts (sec_16 & sec_20)."""
    rx0, ry0, rx1, ry1 = box_m(x0_ft, y0_ft, x1_ft, y1_ft)
    # slope_toward: 'east' (-Y lower, +Y high), 'north' (+X lower, -X high)
    t_roof = 0.065
    if slope_toward == 'east':
        # High at ry1 (west house wall), low at ry0 (east outer parapet)
        v = np.array([
            [rx0, ry1, z_high],
            [rx1, ry1, z_high],
            [rx1, ry0, z_low],
            [rx0, ry0, z_low],
            [rx0, ry1, z_high + t_roof],
            [rx1, ry1, z_high + t_roof],
            [rx1, ry0, z_low + t_roof],
            [rx0, ry0, z_low + t_roof],
        ], dtype=float)
        faces = np.array([
            [0, 2, 1], [0, 3, 2],
            [4, 5, 6], [4, 6, 7],
            [0, 1, 5], [0, 5, 4],
            [2, 3, 7], [2, 7, 6],
            [1, 2, 6], [1, 6, 5],
            [3, 0, 4], [3, 4, 7],
        ])
        mesh = trimesh.Trimesh(vertices=v, faces=faces, process=False)
        mesh.fix_normals()
        k.node(k.asset(mesh, smooth=False), 't8_mangalore_tile', (0, 0, 0), floor=floor, role='canopy', owner=owner)
        # Exposed dark-rosewood rafters sloping west -> east beneath tiles
        n_rafters = max(5, int((rx1 - rx0) / 0.56) + 1)
        for i in range(n_rafters):
            xr = rx0 + 0.08 + i * (rx1 - rx0 - 0.16) / max(1, n_rafters - 1)
            _beam_owned(k, (xr, ry1, z_high - 0.055), (xr, ry0, z_low - 0.055), 0.036, 't8_beam_rosewood', floor, 'canopy', owner)
        # Longitudinal dark-wood purlins running north-south
        for frac in (0.12, 0.38, 0.64, 0.90):
            yp = ry1 + frac * (ry0 - ry1)
            zp = z_high + frac * (z_low - z_high) - 0.022
            _beam_owned(k, (rx0, yp, zp), (rx1, yp, zp), 0.024, 't8_beam_rosewood', floor, 'canopy', owner)
        # Outer eaves dark-timber fascia beam
        k.rect((rx0 - 0.03, ry0 - 0.04, z_low - 0.10, rx1 + 0.03, ry0 + 0.04, z_low + 0.05), 't8_beam_rosewood', floor, 'canopy', owner=owner)
        if add_posts:
            n_posts = max(3, int((rx1 - rx0) / 1.85) + 1)
            for i in range(n_posts):
                xp = rx0 + 0.12 + i * (rx1 - rx0 - 0.24) / max(1, n_posts - 1)
                k.rect((xp - 0.04, ry0 + 0.02, post_z_bot, xp + 0.04, ry0 + 0.10, z_low - 0.04), 't8_beam_rosewood', floor, 'post', owner=owner)
    else:  # slope_toward == 'north' (+X lower, -X high)
        v = np.array([
            [rx0, ry0, z_high],
            [rx0, ry1, z_high],
            [rx1, ry1, z_low],
            [rx1, ry0, z_low],
            [rx0, ry0, z_high + t_roof],
            [rx0, ry1, z_high + t_roof],
            [rx1, ry1, z_low + t_roof],
            [rx1, ry0, z_low + t_roof],
        ], dtype=float)
        faces = np.array([
            [0, 1, 2], [0, 2, 3],
            [4, 6, 5], [4, 7, 6],
            [0, 5, 1], [0, 4, 5],
            [2, 7, 3], [2, 6, 7],
            [1, 6, 2], [1, 5, 6],
            [3, 4, 0], [3, 7, 4],
        ])
        mesh = trimesh.Trimesh(vertices=v, faces=faces, process=False)
        mesh.fix_normals()
        k.node(k.asset(mesh, smooth=False), 't8_mangalore_tile', (0, 0, 0), floor=floor, role='canopy', owner=owner)
        n_rafters = max(4, int((ry1 - ry0) / 0.56) + 1)
        for i in range(n_rafters):
            yr = ry0 + 0.08 + i * (ry1 - ry0 - 0.16) / max(1, n_rafters - 1)
            _beam_owned(k, (rx0, yr, z_high - 0.055), (rx1, yr, z_low - 0.055), 0.034, 't8_beam_rosewood', floor, 'canopy', owner)
        for frac in (0.15, 0.50, 0.85):
            xp = rx0 + frac * (rx1 - rx0)
            zp = z_high + frac * (z_low - z_high) - 0.022
            _beam_owned(k, (xp, ry0, zp), (xp, ry1, zp), 0.022, 't8_beam_rosewood', floor, 'canopy', owner)
        k.rect((rx1 - 0.04, ry0 - 0.03, z_low - 0.09, rx1 + 0.04, ry1 + 0.03, z_low + 0.05), 't8_beam_rosewood', floor, 'canopy', owner=owner)
        if add_posts:
            for yp in (ry0 + 0.12, ry1 - 0.12):
                k.rect((rx1 - 0.10, yp - 0.04, post_z_bot, rx1 - 0.02, yp + 0.04, z_low - 0.04), 't8_beam_rosewood', floor, 'post', owner=owner)


def _add_arched_grille_panel(
    k: SceneKit,
    wall_axis: str,
    wall_coord: float,
    center_span: float,
    normal_sign: float,
    z_base: float,
    width: float,
    height: float,
    floor: int,
    owner: str,
) -> None:
    """Decorative dark-teak arched multi-pane mirror/window accent panel (sec_08 & sec_30)."""
    hw = width * 0.5
    r_in = hw - 0.055
    spring_h = height - hw
    n_arc = 22

    def _w(sv: float, zv: float, ov: float) -> tuple[float, float, float]:
        if wall_axis == 'y':
            return (center_span + sv, wall_coord + normal_sign * ov, z_base + zv)
        return (wall_coord + normal_sign * ov, center_span + sv, z_base + zv)

    def _wrect(s0: float, s1: float, o0: float, o1: float, z0: float, z1: float, mat: str) -> None:
        if wall_axis == 'y':
            ya, yb = sorted((wall_coord + normal_sign * o0, wall_coord + normal_sign * o1))
            k.rect((center_span + min(s0, s1), ya, z_base + z0, center_span + max(s0, s1), yb, z_base + z1), mat, floor, 'detail', owner=owner)
        else:
            xa, xb = sorted((wall_coord + normal_sign * o0, wall_coord + normal_sign * o1))
            k.rect((xa, center_span + min(s0, s1), z_base + z0, xb, center_span + max(s0, s1), z_base + z1), mat, floor, 'detail', owner=owner)

    # Mirror pane (lower rectangle + upper semicircle fan)
    _wrect(-r_in, r_in, 0.015, 0.027, 0.045, spring_h, 't8_mirror')
    mv = [_w(0.0, spring_h, 0.015), _w(0.0, spring_h, 0.027)]
    mf = []
    for i in range(n_arc + 1):
        a = i * math.pi / n_arc
        mv.append(_w(r_in * math.cos(a), spring_h + r_in * math.sin(a), 0.015))
        mv.append(_w(r_in * math.cos(a), spring_h + r_in * math.sin(a), 0.027))
    for i in range(n_arc):
        b0, f0, b1, f1 = 2 + 2 * i, 3 + 2 * i, 4 + 2 * i, 5 + 2 * i
        mf.extend([[0, b1, b0], [1, f0, f1], [b0, b1, f1], [b0, f1, f0]])
    mm = trimesh.Trimesh(vertices=np.array(mv, float), faces=np.array(mf, int), process=False)
    mm.fix_normals()
    k.node(k.asset(mm, smooth=False), 't8_mirror', (0, 0, 0), floor=floor, role='detail', owner=owner)

    # Outer dark-rosewood frame (sill, jambs & semicircular annular arch ring)
    _wrect(-hw, hw, 0.012, 0.056, 0.0, 0.055, 't8_beam_rosewood')
    _wrect(-hw, -r_in, 0.012, 0.054, 0.0, spring_h, 't8_beam_rosewood')
    _wrect(r_in, hw, 0.012, 0.054, 0.0, spring_h, 't8_beam_rosewood')
    fv = []
    ff = []
    for i in range(n_arc + 1):
        a = i * math.pi / n_arc
        ca, sa = math.cos(a), math.sin(a)
        fv.extend([
            _w(r_in * ca, spring_h + r_in * sa, 0.012),
            _w(hw * ca, spring_h + hw * sa, 0.012),
            _w(hw * ca, spring_h + hw * sa, 0.054),
            _w(r_in * ca, spring_h + r_in * sa, 0.054),
        ])
    for i in range(n_arc):
        a0, b0 = 4 * i, 4 * (i + 1)
        ff.extend([
            [a0 + 0, b0 + 1, a0 + 1], [a0 + 0, b0 + 0, b0 + 1],
            [a0 + 2, b0 + 3, a0 + 3], [a0 + 2, b0 + 2, b0 + 3],
            [a0 + 1, b0 + 2, a0 + 2], [a0 + 1, b0 + 1, b0 + 2],
            [a0 + 3, b0 + 0, a0 + 0], [a0 + 3, b0 + 3, b0 + 0],
        ])
    fm = trimesh.Trimesh(vertices=np.array(fv, float), faces=np.array(ff, int), process=False)
    fm.fix_normals()
    k.node(k.asset(fm, smooth=False), 't8_beam_rosewood', (0, 0, 0), floor=floor, role='detail', owner=owner)
    # Fine rectangular wood muntin grid bars across mirror pane
    for frac in (-0.42, 0.0, 0.42):
        ms = frac * hw
        top_z = spring_h + math.sqrt(max(0.0, (hw - 0.04) ** 2 - ms ** 2))
        if wall_axis == 'y':
            ya, yb = sorted((wall_coord + normal_sign * 0.025, wall_coord + normal_sign * 0.048))
            k.rect((center_span + ms - 0.012, ya, z_base + 0.04, center_span + ms + 0.012, yb, z_base + top_z), 't8_beam_rosewood', floor, 'detail', owner=owner)
        else:
            xa, xb = sorted((wall_coord + normal_sign * 0.025, wall_coord + normal_sign * 0.048))
            k.rect((xa, center_span + ms - 0.012, z_base + 0.04, xb, center_span + ms + 0.012, z_base + top_z), 't8_beam_rosewood', floor, 'detail', owner=owner)
    for hz in (spring_h * 0.35, spring_h * 0.70, spring_h):
        if wall_axis == 'y':
            ya, yb = sorted((wall_coord + normal_sign * 0.025, wall_coord + normal_sign * 0.048))
            k.rect((center_span - hw + 0.04, ya, z_base + hz - 0.012, center_span + hw - 0.04, yb, z_base + hz + 0.012), 't8_beam_rosewood', floor, 'detail', owner=owner)
        else:
            xa, xb = sorted((wall_coord + normal_sign * 0.025, wall_coord + normal_sign * 0.048))
            k.rect((xa, center_span - hw + 0.04, z_base + hz - 0.012, xb, center_span + hw - 0.04, z_base + hz + 0.012), 't8_beam_rosewood', floor, 'detail', owner=owner)


def _add_clear_glass_steel_balustrade(
    k: SceneKit,
    pa: tuple[float, float],
    pb: tuple[float, float],
    z_floor: float,
    height: float,
    floor: int,
    name_prefix: str,
    owner: str,
) -> None:
    """Frameless clear toughened-glass balustrade with brushed stainless-steel handrail & slim posts (sec_04, sec_10)."""
    line = LineString([pa, pb])
    length = line.length
    if length < 0.05:
        return
    # Low brushed-steel bottom channel + crisp clear toughened glass panel + circular stainless handrail
    k.poly_mesh(line.buffer(0.022, cap_style=2), z_floor, z_floor + 0.055, 't8_steel_brushed', floor, 'railing', f'{name_prefix}-shoe', owner)
    k.poly_mesh(line.buffer(0.008, cap_style=2), z_floor + 0.055, z_floor + height - 0.045, 't8_rail_glass', floor, 'railing', f'{name_prefix}-glass', owner)
    _beam_owned(k, (pa[0], pa[1], z_floor + height - 0.022), (pb[0], pb[1], z_floor + height - 0.022), 0.022, 't8_steel_brushed', floor, 'railing', owner)
    # Slim brushed stainless vertical stanchions every ~1.25 m with glass patch clamps
    n_seg = max(1, int(round(length / 1.25)))
    for i in range(n_seg + 1):
        f = i / n_seg
        px = pa[0] + f * (pb[0] - pa[0])
        py = pa[1] + f * (pb[1] - pa[1])
        _cyl(k, (px, py, z_floor), 0.019, height - 0.02, 't8_steel_brushed', floor, 'railing', owner=owner)
        _cyl(k, (px, py, z_floor), 0.036, 0.018, 't8_steel_brushed', floor, 'railing', owner=owner)
        for cz in (z_floor + 0.24, z_floor + height - 0.24):
            _cyl(k, (px, py, cz), 0.028, 0.032, 't8_steel_brushed', floor, 'detail', owner=owner)


# ---------------------------------------------------------------------------
# Main Tirumala 8 Scene Refactoring Pipeline
# ---------------------------------------------------------------------------
def make_tirumala_8_scene(building: dict, report: dict, base_scene_builder) -> dict:
    """Build Tirumala 8 by refactoring Tirumala 7's interiors & select architectural features
    with the South Indian contemporary-heritage courtyard home design from the reference video."""
    scene = make_tirumala_7_scene(building, report, base_scene_builder)
    H = float(scene.get('floor_height', FLOOR_H_M))

    if isinstance(scene.get('context'), dict):
        scene['context']['project_id'] = 'tirumala-8'

    _register_t8_materials(scene)

    # 1. Strip ONLY the boxy Tirumala 7 interior furniture / white atrium guards / stark ceiling X-bars
    #    that Tirumala 8 replaces with finely crafted South Indian heritage-contemporary elements.
    drop_id_prefixes = (
        'g-living-border', 'g-foyer-border', 'g-dining-border', 'g-kitchen-border',
        'living/sofa-', 'living/area-rug', 'living/coffee-table-', 'living/false-ceiling',
        'dining/',
        'drawing_room/sofa-', 'drawing_room/coffee-table',
        'u-void-guard-',
        'double-height-shaft/east-fluted-wall', 'double-height-shaft/east-rib-', 'double-height-shaft/east-led-',
        'double-height-shaft/north-travertine', 'double-height-shaft/north-teak-inset', 'double-height-shaft/north-cove-',
        'void-chandelier-ring-', 'void-chandelier-glow-',
        'master_bedroom/bed-', 'master_bedroom/mattress', 'master_bedroom/headboard', 'master_bedroom/duvet', 'master_bedroom/pillows',
        'u_master_bedroom/bed-', 'u_master_bedroom/mattress', 'u_master_bedroom/headboard', 'u_master_bedroom/duvet', 'u_master_bedroom/pillows', 'u_master_bedroom/foot-bench',
        'u_medium_bedroom/bed-', 'u_medium_bedroom/mattress', 'u_medium_bedroom/headboard', 'u_medium_bedroom/duvet', 'u_medium_bedroom/pillows',
        'caregiver/bed-', 'caregiver/mattress', 'caregiver/headboard', 'caregiver/duvet', 'caregiver/pillows',
        'home_icu/bed-', 'home_icu/mattress', 'home_icu/headboard', 'home_icu/duvet', 'home_icu/pillows',
        'u_large_terrace/chair-', 'u_large_terrace/side-table', 'u-study-terrace-deck',
        's_open_terrace/lounge-', 's-north-terrace-deck',
        's_office_tv_hall/sofa-', 's_office_tv_hall/lounge-rug', 's_office_tv_hall/coffee-table',
        'f1-glass-guard-0', 'f1-top-rail-0',  # Replaced on east veranda with slim black vertical iron picket railing!
    )
    old_ch_x, old_ch_y = local_m(27.6, 28.5)

    def _keep_node(n: dict) -> bool:
        nid = str(n.get('id', ''))
        if nid.startswith(drop_id_prefixes):
            return False
        pos = n.get('position') or (0.0, 0.0, 0.0)
        # Drop the diagonal X-cove LED rods on living hall ceiling (z = H - 0.185)
        if n.get('floor') == 0 and n.get('role') == 'cove' and n.get('material') == 'cove_led_warm' and abs(pos[2] - (H - 0.185)) < 0.015:
            return False
        # Drop the old chandelier canopy & cables centered at (27.6, 28.5) so we re-center over the water court
        if n.get('material') == 'chandelier_gold_ring' and math.hypot(pos[0] - old_ch_x, pos[1] - old_ch_y) < 1.1:
            return False
        return True

    scene['nodes'][:] = [n for n in scene['nodes'] if _keep_node(n)]

    # Upgrade east arrival steps to charcoal-slate treads with crisp white risers (sec_20)
    for n in scene['nodes']:
        nid = str(n.get('id', ''))
        if nid.startswith('east-arrival-step-') or nid in ('verandah/porch-step', 'east_setback/porch-step'):
            n['material'] = 't8_charcoal_slate'
        elif nid == 'double-height-shaft/f1-void-fascia':
            n['material'] = 't8_beam_rosewood'
        elif nid == 't7-house-plinth':
            n['material'] = 't8_charcoal_slate'
        elif nid in ('living_hall/floor', 'dining_hall/floor', 'kitchen/floor', 'bedroom_entry/floor', 'hall_entry/floor', 'stair/floor'):
            n['material'] = 't8_floor_ochre_oxide'
        elif nid in ('kitchen/modular-kitchen/quartz-worktop', 'kitchen/modular-kitchen/quartz-upstand', 'kitchen/modular-kitchen/prep-quartz-top', 'kitchen/modular-kitchen/prep-waterfall-south', 'kitchen/modular-kitchen/prep-waterfall-north'):
            n['material'] = 't8_kitchen_granite'
        elif nid in ('verandah/floor', 'covered_entry/floor', 'verandah/wood-deck', 'verandah/west-pad', 'verandah/east-pad'):
            n['material'] = 't8_floor_red_oxide'
        elif nid == 'master_bedroom/wardrobe' or nid == 'u_medium_bedroom/wardrobe' or nid == 'u_dressing/wardrobe-east':
            n['material'] = 't8_teak_rich'

    # Drop replaced furniture metadata footprints before re-registering upgraded footprints
    drop_furn_ids = {
        'dining_hall/dining-set', 'living_hall/sofa', 'drawing_room/drawing-sofa',
        'master_bedroom/bed', 'u_master_bedroom/bed', 'u_medium_bedroom/bed',
        'caregiver/single-bed', 'home_icu/bed', 'u_large_terrace/terrace-seating',
        's_office_tv_hall/office-sofa',
    }
    scene['furniture'][:] = [f for f in scene['furniture'] if f.get('id') not in drop_furn_ids]

    k = SceneKit(random.Random(808))

    # =========================================================================
    # A. GROUND FLOOR — ATHANGUDI ENCAUSTIC FLOOR INLAYS & GRAND AXIAL RUNNER
    #    (Base floor slabs top out at z=0.009 m, so all encaustic inlays sit cleanly above 0.010 m!)
    # =========================================================================
    # 1. Grand axial maroon-terracotta Athangudi entry runner (sec_05 & sec_08) straight from main door to water court!
    rn_x0, rn_y0, rn_x1, rn_y1 = box_m(19.35, 9.15, 22.35, 25.30)
    k.rect((rn_x0, rn_y0, 0.0095, rn_x1, rn_y1, 0.0125), 't8_floor_athangudi_border', 0, 'finish', 't8/entry-runner-border', 'living_hall')
    k.rect((rn_x0 + 0.14, rn_y0 + 0.14, 0.010, rn_x1 - 0.14, rn_y1 - 0.14, 0.0145), 't8_floor_athangudi_maroon', 0, 'finish', 't8/entry-runner-field', 'living_hall')
    # Alternating cream floral diamond motif tiles along the axial runner centerline
    for ry_ft in np.arange(10.5, 24.8, 1.85):
        for rx_ft in (20.25, 21.45):
            dx, dy = local_m(rx_ft, float(ry_ft))
            k.rect((dx - 0.052, dy - 0.052, 0.013, dx + 0.052, dy + 0.052, 0.016), 't8_floor_athangudi_diamond', 0, 'finish', owner='living_hall')
    # Striped handloom welcome mat right inside the main teak doorway (sec_05)
    im_x0, im_y0, im_x1, im_y1 = box_m(19.35, 9.25, 22.35, 10.95)
    k.rect((im_x0, im_y0, 0.0145, im_x1, im_y1, 0.024), 't8_rug_stripe', 0, 'rug', 't8/inside-welcome-mat', 'living_hall')

    # 2. Living lounge maroon-terracotta Athangudi patterned carpet tile inlay (sec_08)
    lv_x0, lv_y0, lv_x1, lv_y1 = box_m(6.40, 16.45, 17.20, 25.45)
    k.rect((lv_x0, lv_y0, 0.0095, lv_x1, lv_y1, 0.0125), 't8_floor_athangudi_border', 0, 'finish', 't8/living-tile-border', 'living_hall')
    k.rect((lv_x0 + 0.16, lv_y0 + 0.16, 0.010, lv_x1 - 0.16, lv_y1 - 0.16, 0.0145), 't8_floor_athangudi_maroon', 0, 'finish', 't8/living-tile-field', 'living_hall')

    # 3. Dining Hall emerald-green Athangudi carpet-tile inlay with double gold border (sec_08, sec_15, sec_30)
    dg_x0, dg_y0, dg_x1, dg_y1 = box_m(26.20, 24.30, 34.55, 31.80)
    k.rect((dg_x0, dg_y0, 0.0095, dg_x1, dg_y1, 0.0122), 't8_floor_athangudi_green', 0, 'finish', 't8/dining-tile-outer', 'dining_hall')
    k.rect((dg_x0 + 0.09, dg_y0 + 0.09, 0.010, dg_x1 - 0.09, dg_y1 - 0.09, 0.0136), 't8_floor_gold_border', 0, 'finish', 't8/dining-tile-gold', 'dining_hall')
    k.rect((dg_x0 + 0.21, dg_y0 + 0.21, 0.011, dg_x1 - 0.21, dg_y1 - 0.21, 0.0150), 't8_floor_athangudi_green', 0, 'finish', 't8/dining-tile-field', 'dining_hall')

    # =========================================================================
    # B. GROUND FLOOR — SUNKEN BLACK-GRANITE WATER COURT & STEPPED PILLARS
    # =========================================================================
    _add_sunken_water_court(k, floor=0)

    # Structural atrium perimeter rosewood-clad tie-beam along y=33.0' (and cross-beam at x=25.35')
    # so all 4 stepped terracotta columns cleanly carry a real continuous beam frame overhead!
    tb_x0, tb_y0, tb_x1, tb_y1 = box_m(20.1, 32.35, 30.8, 33.45)
    k.rect((tb_x0, tb_y0, H - 0.18, tb_x1, tb_y1, H + 0.01), 't8_beam_rosewood', 1, 'fascia', 't8/atrium-south-tie-beam', 'double-height-shaft')
    cb_x0, cb_y0, cb_x1, cb_y1 = box_m(24.85, 24.75, 25.85, 33.25)
    k.rect((cb_x0, cb_y0, H - 0.17, cb_x1, cb_y1, H - 0.01), 't8_beam_rosewood', 1, 'fascia', 't8/atrium-mid-tie-beam', 'double-height-shaft')
    # Solid crossbeam over the dining table connecting mid tie-beam to East Bridge slab so the 3 black pendants anchor cleanly!
    pb_x0, pb_y0, pb_x1, pb_y1 = box_m(25.35, 27.35, 34.0, 28.20)
    k.rect((pb_x0, pb_y0, H - 0.14, pb_x1, pb_y1, H - 0.01), 't8_wall_cream', 0, 'ceiling-feature', 't8/dining-pendant-beam', 'dining_hall')

    # Re-center sculptural 3-ring brushed-brass chandelier directly over the sunlit water court!
    wcx, wcy = local_m(22.90, 28.80)
    z_roof = 2 * H
    _cyl(k, (wcx, wcy, z_roof + 0.36), 0.18, 0.04, 't8_brass_antique', 2, 'fixture', owner='t8/chandelier')
    for idx, (rad, rz, tilt) in enumerate([(0.68, H + 1.50, 0.025), (0.50, H + 0.72, -0.025), (0.34, H - 0.04, 0.02)]):
        tg = trimesh.creation.torus(major_radius=rad, minor_radius=0.020, major_sections=48, minor_sections=14)
        tl = trimesh.creation.torus(major_radius=rad - 0.016, minor_radius=0.012, major_sections=48, minor_sections=10)
        k.node(k.asset(tg, smooth=True), 't8_brass_antique', (wcx, wcy, rz), rot=(tilt, -tilt, 0), floor=1, role='fixture', name=f't8-chandelier-ring-{idx}', owner='double-height-shaft')
        k.node(k.asset(tl, smooth=True), 'cove_led_warm', (wcx, wcy, rz - 0.010), rot=(tilt, -tilt, 0), floor=1, role='fixture', name=f't8-chandelier-glow-{idx}', owner='double-height-shaft')
        for c_i in range(3):
            ang = c_i * 2.0 * math.pi / 3.0 + idx * 0.42
            _beam_owned(k, (wcx + rad * math.cos(ang), wcy + rad * math.sin(ang), rz),
                        (wcx + 0.12 * math.cos(ang), wcy + 0.12 * math.sin(ang), z_roof + 0.37),
                        0.004, 't8_brass_antique', 1, 'fixture', 'double-height-shaft')

    # =========================================================================
    # C. GROUND FLOOR — LIVING HALL, COFFERED WOOD BEAMS & OPEN TEAK SCREEN
    # =========================================================================
    # 1. Exposed dark-rosewood coffered ceiling beams across Living Hall & Axial Entry Spine (sec_08, sec_28)
    bz0, bz1 = H - 0.24, H - 0.02
    # East-West primary beams across living + entry
    for y_ft in (10.5, 13.5, 16.5, 19.6, 22.8, 25.5):
        x_start = 17.55 if y_ft < 16.0 else 5.65
        bx0, by0, bx1, by1 = box_m(x_start, y_ft - 0.30, 23.85, y_ft + 0.30)
        k.rect((bx0, by0, bz0, bx1, by1, bz1), 't8_beam_rosewood', 0, 'ceiling-feature', owner='living_hall/coffers')
    # North-South cross beams creating crisp rectangular coffers
    for x_ft in (8.6, 12.8, 17.4, 20.6, 23.5):
        y_start = 9.2 if x_ft >= 17.4 else 16.2
        bx0, by0, bx1, by1 = box_m(x_ft - 0.28, y_start, x_ft + 0.28, 25.7)
        k.rect((bx0, by0, bz0 + 0.03, bx1, by1, bz1), 't8_beam_rosewood', 0, 'ceiling-feature', owner='living_hall/coffers')

    # 2. White half-wall + open gridded dark-rosewood shelf partition framing entry -> living lounge (sec_08, sec_28)
    # Placed at x=17.5, y=16.1..19.8 (leaves wide 6.2 ft open walkthrough at y=19.8..26.0!)
    hw_x0, hw_y0, hw_x1, hw_y1 = box_m(17.28, 16.10, 17.72, 19.80)
    k.rect((hw_x0, hw_y0, 0.0, hw_x1, hw_y1, 0.94), 't8_wall_cream', 0, 'wall-panel', 't8/living-halfwall', 'living_hall')
    k.rect((hw_x0 - 0.02, hw_y0 - 0.02, 0.94, hw_x1 + 0.02, hw_y1 + 0.02, 0.99), 't8_beam_rosewood', 0, 'detail', owner='living_hall')
    # 3 vertical dark-wood stiles + 3 horizontal display shelves reaching the coffered ceiling
    for sy_ft in (16.25, 17.95, 19.65):
        sx0, sy0, sx1, sy1 = box_m(17.34, sy_ft - 0.12, 17.66, sy_ft + 0.12)
        k.rect((sx0, sy0, 0.99, sx1, sy1, H - 0.20), 't8_beam_rosewood', 0, 'detail', owner='living_hall')
    for sz in (1.52, 2.08, 2.64):
        k.rect((hw_x0, hw_y0, sz, hw_x1, hw_y1, sz + 0.048), 't8_beam_rosewood', 0, 'detail', owner='living_hall')
    # Brass & terracotta curio artifacts on the open shelves
    for ay_ft, az, amat in ((17.10, 1.57, 't8_brass_antique'), (18.80, 1.57, 't8_ceramic_teal'), (17.15, 2.13, 't8_terracotta_pot'), (18.75, 2.13, 't8_brass_antique')):
        ax, ay = local_m(17.50, ay_ft)
        _cyl(k, (ax, ay, az), 0.055, 0.16, amat, 0, 'detail', owner='living_hall')

    # 3. Sculpted Mustard-Ochre Tufted Velvet 3-Seater Sofa facing South (-X -> rot = -pi/2? Wait: sofa faces -v!)
    # Verify _LocalFrame: at rot=0, +u=+X (north), +v=+Y (west), so -v=-Y (east).
    # At rot = +pi/2: +u=+Y (west), +v=-X (south), -v=+X (north).
    # At rot = -pi/2: +u=-Y (east), +v=+X (north), -v=-X (south) -> FACES SOUTH toward TV wall at y=26'!
    sofa_foot = _add_tufted_sofa(
        k, local_m(12.60, 18.00), rot=-math.pi / 2.0, z=0.008,
        width=2.16, depth=0.88, mat='t8_velvet_mustard', leg_mat='t8_beam_rosewood',
        floor=0, owner='living_hall/mustard-sofa', n_cushions=3, pillow_mat='t8_velvet_emerald',
    )
    k.furnishing('sofa', {'id': 'living_hall', 'floor': 0}, sofa_foot)
    # Warm woven jute area rug + solid-teak framed marble coffee table (above 0.0145 m maroon Athangudi carpet!)
    lr_x0, lr_y0, lr_x1, lr_y1 = box_m(9.4, 19.3, 15.8, 23.4)
    k.rect((lr_x0, lr_y0, 0.015, lr_x1, lr_y1, 0.023), 't8_rug_jute', 0, 'rug', 't8/living-jute-rug', 'living_hall')
    _add_teak_marble_coffee_table(k, local_m(12.60, 21.30), rot=-math.pi / 2.0, z=0.023, width=1.28, depth=0.66, height=0.41, floor=0, owner='living_hall/coffee-table')

    # 4. Decorative Arched Wood-Grille Wall Mirror on solid Living Hall west wall (x=5.5', sec_08 & sec_30)
    wx_m, wy_m = local_m(5.55, 21.20)
    _add_arched_grille_panel(k, 'y', wy_m - 0.06, wx_m, -1.0, 0.88, 1.06, 1.56, floor=0, owner='living_hall/west-arch-mirror')
    # Add rich dark-teak vertical fluting trim framing the existing 75" OLED TV media wall
    px, py = local_m(16.2, 25.1)
    add_sculpted_planter(k, px, py, 0.008, 0.16, 0.34, 't8_terracotta_pot', style='areca', floor=0, owner='living_hall/tv-plant-e')

    # =========================================================================
    # D. GROUND FLOOR — HERITAGE DRAWING ROOM (sec_10: Lavender Wall + Emerald Chesterfield + Twin Curio Cabinets!)
    # =========================================================================
    # Solid west wall of drawing_room: x_ft = 8.0, y_ft = 2.0..16.0 (14 ft completely clear!)
    dr_w_x, dr_w_y = local_m(8.0, 9.20)
    dr_face_y = dr_w_y - 0.068  # Inner face pointing EAST (-Y)!
    # Soft lavender-grey heritage accent wall spanning y_ft: 2.3..15.7
    dx0, _, dx1, _ = box_m(8.0, 2.35, 8.2, 15.65)
    k.rect((dx0, dr_face_y - 0.018, 0.0, dx1, dr_face_y, H - 0.04), 't8_wall_lavender', 0, 'wall-panel', 't8/drawing-lavender-wall', 'drawing_room')
    # Warm ochre oxide floor inside drawing room framed by maroon-cream Athangudi border (above z=0.009 m!)
    df_x0, df_y0, df_x1, df_y1 = box_m(8.35, 2.45, 17.15, 15.55)
    k.rect((df_x0, df_y0, 0.0095, df_x1, df_y1, 0.0125), 't8_floor_athangudi_border', 0, 'finish', 't8/drawing-floor-border', 'drawing_room')
    k.rect((df_x0 + 0.16, df_y0 + 0.16, 0.010, df_x1 - 0.16, df_y1 - 0.16, 0.0145), 't8_floor_ochre_oxide', 0, 'finish', 't8/drawing-floor-field', 'drawing_room')

    # Emerald-green tufted velvet chesterfield sofa centered at x=9.65', y=9.20', facing EAST (-Y -> rot=0!)
    em_foot = _add_tufted_sofa(
        k, local_m(9.65, 9.20), rot=0.0, z=0.008,
        width=1.84, depth=0.84, mat='t8_velvet_emerald', leg_mat='t8_beam_rosewood',
        floor=0, owner='drawing_room/emerald-sofa', n_cushions=2, pillow_mat='t8_velvet_mustard',
    )
    k.furnishing('drawing-sofa', {'id': 'drawing_room', 'floor': 0}, em_foot)

    # Symmetrical twin glazed dark-teak display curio cabinets flanking the emerald sofa (sec_10!)
    for side, cy_ft in (('north', 5.05), ('south', 13.35)):
        cx0, cy0, cx1, cy1 = box_m(8.25, cy_ft - 1.25, 9.55, cy_ft + 1.25)
        ow = f'drawing_room/curio-{side}'
        # Legs + body + glazed front doors + brass pulls + warm shelves + pottery
        k.rect((cx0 + 0.04, cy0 + 0.04, 0.008, cx1 - 0.04, cy1 - 0.04, 0.12), 't8_beam_rosewood', 0, 'furniture', owner=ow)
        k.rect((cx0, cy0 + 0.03, 0.12, cx1, cy1, 1.58), 't8_teak_rich', 0, 'furniture', owner=ow)
        k.rect((cx0 - 0.02, cy0 - 0.01, 1.58, cx1 + 0.02, cy1 + 0.01, 1.64), 't8_beam_rosewood', 0, 'furniture', owner=ow)
        # Glass showcase front facing EAST (cy0)
        k.rect((cx0 + 0.06, cy0 + 0.005, 0.44, cx1 - 0.06, cy0 + 0.026, 1.50), 't8_rail_glass', 0, 'detail', owner=ow)
        # Center stile + brass knobs
        mx = 0.5 * (cx0 + cx1)
        k.rect((mx - 0.022, cy0, 0.42, mx + 0.022, cy0 + 0.035, 1.52), 't8_beam_rosewood', 0, 'detail', owner=ow)
        for sx_off in (-0.05, 0.05):
            _cyl(k, (mx + sx_off, cy0 - 0.012, 0.96), 0.012, 0.022, 't8_brass_antique', 0, 'detail', rot=(math.pi / 2.0, 0, 0), owner=ow)
        # Decorative brass vase atop cabinet
        _cyl(k, (mx, 0.5 * (cy0 + cy1), 1.64), 0.075, 0.24, 't8_brass_antique' if side == 'north' else 't8_ceramic_teal', 0, 'detail', owner=ow)

    # Round dark-wood mirror centered above emerald sofa + 4 symmetrical framed botanical prints (sec_10!)
    mirror_y = dr_face_y - 0.032
    _cyl(k, (dr_w_x, mirror_y, 1.62), 0.44, 0.042, 't8_beam_rosewood', 0, 'detail', rot=(math.pi / 2.0, 0, 0), owner='drawing_room/mirror')
    _cyl(k, (dr_w_x, mirror_y - 0.018, 1.62), 0.36, 0.014, 't8_mirror', 0, 'detail', rot=(math.pi / 2.0, 0, 0), owner='drawing_room/mirror')
    for s_off in (-0.66, 0.66):
        for fz, am in ((1.82, 't8_art_botanical_1'), (1.40, 't8_art_botanical_2')):
            k.rect((dr_w_x + s_off - 0.14, mirror_y - 0.018, fz - 0.16, dr_w_x + s_off + 0.14, mirror_y + 0.015, fz + 0.16), 't8_teak_rich', 0, 'detail', owner='drawing_room/art')
            k.rect((dr_w_x + s_off - 0.11, mirror_y - 0.024, fz - 0.13, dr_w_x + s_off + 0.11, mirror_y - 0.014, fz + 0.13), am, 0, 'detail', owner='drawing_room/art')

    # Solid-teak marble coffee table (with 4 real legs!) + jute rug before emerald sofa
    k.rect((*local_m(14.5, 12.2), 0.015, *local_m(11.1, 6.2), 0.023), 't8_rug_jute', 0, 'rug', 't8/drawing-rug', 'drawing_room')
    _add_teak_marble_coffee_table(k, local_m(12.90, 9.20), rot=0.0, z=0.023, width=1.18, depth=0.62, height=0.41, floor=0, owner='drawing_room/coffee-table')
    # Dark-wood ceiling beams in drawing room
    for dy_ft in (4.8, 9.2, 13.6):
        bx0, by0, bx1, by1 = box_m(8.15, dy_ft - 0.24, 17.35, dy_ft + 0.24)
        k.rect((bx0, by0, H - 0.20, bx1, by1, H - 0.02), 't8_beam_rosewood', 0, 'ceiling-feature', owner='drawing_room/beams')

    # =========================================================================
    # E. GROUND FLOOR — HERITAGE TEAK DINING HALL & 3 BLACK CONICAL PENDANTS (sec_15, sec_30)
    # =========================================================================
    # Lavender-grey north accent wall on Dining Hall (Home ICU south wall y=24.0') + twin arched dark-wood grille panels!
    dn_x0, dn_y0, dn_x1, dn_y1 = box_m(25.6, 24.0, 34.8, 24.2)
    nx_face = (40.0 - 24.0) * 0.3048 - 0.066
    k.rect((nx_face - 0.020, dn_y0, 0.0, nx_face, dn_y1, H - 0.18), 't8_wall_lavender', 0, 'wall-panel', 't8/dining-north-lavender', 'dining_hall')
    for arch_x_ft in (28.3, 32.1):
        _, ay_m = local_m(arch_x_ft, 24.0)
        _add_arched_grille_panel(k, 'x', nx_face - 0.020, ay_m, -1.0, 0.98, 0.94, 1.48, floor=0, owner='dining_hall/north-arches')

    # Cushioned solid-teak north banquette (x=27.5..33.1, y=24.35..25.68)
    bq_x0, bq_y0, bq_x1, bq_y1 = box_m(27.5, 24.35, 33.1, 25.68)
    k.rect((bq_x0, bq_y0, 0.008, bq_x1, bq_y1, 0.44), 't8_teak_rich', 0, 'furniture', 't8/dining-banquette-base', 'dining_hall')
    _rbox(k, (0.5 * (bq_x0 + bq_x1), 0.5 * (bq_y0 + bq_y1), 0.48), (bq_x1 - bq_x0 - 0.04, bq_y1 - bq_y0 - 0.04, 0.09), 't8_duvet_cream', floor=0, r=0.03, owner='dining_hall')
    _rbox(k, (bq_x1 - 0.08, 0.5 * (bq_y0 + bq_y1), 0.72), (0.11, bq_y1 - bq_y0 - 0.06, 0.40), 't8_velvet_mustard', floor=0, r=0.035, owner='dining_hall')

    # Solid-teak rectangular 6-seater dining table (x=27.5..33.0, y=26.45..29.10) — shifted cleanly east of water court!
    dtx0, dty0, dtx1, dty1 = box_m(27.50, 26.45, 33.00, 29.10)
    _rbox(k, (0.5 * (dtx0 + dtx1), 0.5 * (dty0 + dty1), 0.745), (dtx1 - dtx0, dty1 - dty0, 0.048), 't8_teak_rich', floor=0, r=0.014, owner='dining_hall/table')
    k.rect((dtx0 + 0.06, dty0 + 0.06, 0.65, dtx1 - 0.06, dty1 - 0.06, 0.72), 't8_beam_rosewood', 0, 'furniture', owner='dining_hall/table')
    for lx in (dtx0 + 0.09, dtx1 - 0.09):
        for ly in (dty0 + 0.09, dty1 - 0.09):
            _cyl(k, (lx, ly, 0.008), 0.038, 0.71, 't8_teak_rich', 0, 'furniture', owner='dining_hall/table')
            _cyl(k, (lx, ly, 0.22), 0.048, 0.05, 't8_beam_rosewood', 0, 'detail', owner='dining_hall/table')
    # Turquoise ceramic serving casserole & brass tumblers on the teak dining table (sec_15!)
    tcx, tcy = local_m(30.25, 27.78)
    _cyl(k, (tcx, tcy + 0.22, 0.77), 0.115, 0.095, 't8_ceramic_teal', 0, 'detail', owner='dining_hall/table')
    _cyl(k, (tcx, tcy + 0.22, 0.865), 0.025, 0.025, 't8_brass_antique', 0, 'detail', owner='dining_hall/table')
    for off_y in (-0.18, -0.32, 0.02):
        _cyl(k, (tcx - 0.06, tcy + off_y, 0.77), 0.042, 0.088, 't8_brass_antique', 0, 'detail', owner='dining_hall/table')

    # Solid-teak matching dining bench along the south side (sec_15 & sec_30!)
    bnx0, bny0, bnx1, bny1 = box_m(27.85, 29.42, 32.65, 30.62)
    _rbox(k, (0.5 * (bnx0 + bnx1), 0.5 * (bny0 + bny1), 0.445), (bnx1 - bnx0, bny1 - bny0, 0.042), 't8_teak_rich', floor=0, r=0.012, owner='dining_hall/bench')
    for lx in (bnx0 + 0.07, bnx1 - 0.07):
        for ly in (bny0 + 0.09, bny1 - 0.09):
            _cyl(k, (lx, ly, 0.008), 0.028, 0.42, 't8_teak_rich', 0, 'furniture', owner='dining_hall/bench')
    _beam_owned(k, (0.5 * (bnx0 + bnx1), bny0 + 0.09, 0.16), (0.5 * (bnx0 + bnx1), bny1 - 0.09, 0.16), 0.018, 't8_beam_rosewood', 0, 'furniture', 'dining_hall/bench')

    # Carved solid-teak & cane-back end chair on East side (west kept open to water court walkway!)
    ec_x, ec_y = local_m(33.65, 27.78)
    fr_ec = _LocalFrame(k, (ec_x, ec_y), math.pi, 0.008, floor=0, owner='dining_hall/chair-east')
    for lu in (-0.19, 0.19):
        for lv in (-0.19, 0.19):
            fr_ec.cyl(lu, lv, 0.22, 0.020, 0.44, 't8_teak_rich')
    fr_ec.rbox(0.0, 0.0, 0.45, (0.45, 0.45, 0.045), 't8_teak_rich', r=0.012)
    fr_ec.box(0.0, 0.20, 0.69, (0.43, 0.036, 0.44), 't8_teak_rich')
    fr_ec.box(0.0, 0.195, 0.70, (0.33, 0.018, 0.30), 't8_wicker_light')
    k.furnishing('dining-set', {'id': 'dining_hall', 'floor': 0}, box(bnx0, dty0, bq_x1, dty1))

    # 3 sleek matte-black conical pendant lights anchored cleanly to the overhead dining ceiling beam (sec_15 & sec_30!)
    can_x0, can_y0, can_x1, can_y1 = box_m(28.3, 27.55, 32.2, 28.00)
    z_can = H - 0.14
    k.rect((can_x0, can_y0, z_can - 0.03, can_x1, can_y1, z_can), 't8_iron_black', 0, 'fixture', 't8/dining-pendant-bar', 'dining_hall')
    cone_prof = [(0.02, 0.18), (0.045, 0.14), (0.115, 0.0), (0.105, 0.0), (0.038, 0.13), (0.0, 0.13)]
    for px_ft in (28.75, 30.25, 31.75):
        px, py = local_m(px_ft, 27.78)
        _beam_owned(k, (px, py, z_can - 0.03), (px, py, 1.78), 0.005, 't8_iron_black', 0, 'fixture', 'dining_hall/pendants')
        _lathe(k, (px, py, 1.60), cone_prof, 't8_iron_black', floor=0, role='fixture', sections=22, owner='dining_hall/pendants')
        _cyl(k, (px, py, 1.61), 0.032, 0.032, 't8_warm_bulb', 0, 'fixture', owner='dining_hall/pendants')
    k.light((tcx, tcy, 1.56), 34, kind='pendant', color='#ffdfa8')

    # Two warm dark-teak & iron breakfast barstools tucked beside the open-plan kitchen waterfall counter (sec_08!)
    for sy_ft in (25.75, 27.55):
        bsx, bsy = local_m(34.72, sy_ft)
        fr_b = _LocalFrame(k, (bsx, bsy), 0.0, 0.008, floor=0, owner='kitchen/barstools')
        for lu in (-0.15, 0.15):
            for lv in (-0.15, 0.15):
                fr_b.rod(lu * 0.88, lv * 0.88, 0.62, lu * 1.05, lv * 1.05, 0.0, 0.013, 't8_beam_rosewood')
        fr_b.rbox(0.0, 0.0, 0.64, (0.36, 0.34, 0.042), 't8_teak_honey', r=0.012)
        fr_b.rbox(0.0, 0.15, 0.79, (0.35, 0.038, 0.24), 't8_teak_rich', r=0.012)
        fr_b.box(0.0, 0.0, 0.22, (0.32, 0.32, 0.022), 't8_iron_black')

    # =========================================================================
    # F. GROUND FLOOR — NORTH VERANDAH ENTRY (sec_05, sec_23: Toran, Ganesha, Stone Wall, Lanterns & Turquoise Chair!)
    # =========================================================================
    # 1. Crisp dark-slate entry portal trim + festive crimson-rose & marigold floral toran garland over main_double_doors
    door_x = 9.52  # Just exterior to main_double_doors (wall_coord=9.449, ext_sign=+1)
    sp0, sp1 = 8.047, 9.754
    k.rect((door_x - 0.02, sp0 - 0.14, 0.028, door_x + 0.035, sp0 - 0.02, 2.38), 't8_portal_slate', 0, 'detail', owner='covered_entry/portal')
    k.rect((door_x - 0.02, sp1 + 0.02, 0.028, door_x + 0.035, sp1 + 0.14, 2.38), 't8_portal_slate', 0, 'detail', owner='covered_entry/portal')
    k.rect((door_x - 0.02, sp0 - 0.14, 2.26, door_x + 0.040, sp1 + 0.14, 2.40), 't8_portal_slate', 0, 'detail', owner='covered_entry/portal')
    # Draped marigold & crimson rose toran along header
    n_tor = 22
    for i in range(n_tor):
        f = i / (n_tor - 1)
        ty = sp0 + f * (sp1 - sp0)
        sag = 0.08 * math.sin(f * math.pi * 2.0) ** 2
        _cyl(k, (door_x + 0.045, ty, 2.24 - sag), 0.038, 0.042, 't8_petal_crimson' if i % 2 == 0 else 't8_petal_marigold', 0, 'detail', rot=(0, math.pi / 2.0, 0), owner='covered_entry/toran')
        if i % 3 == 0:
            _cyl(k, (door_x + 0.042, ty, 2.18 - sag), 0.024, 0.03, 't8_toran_leaf', 0, 'detail', rot=(0, math.pi / 2.0, 0), owner='covered_entry/toran')
    # Side jamb crimson & marigold garlands
    for jy in (sp0 + 0.03, sp1 - 0.03):
        for zi in range(18):
            tz = 0.56 + zi * 0.095
            _cyl(k, (door_x + 0.042, jy, tz), 0.032, 0.038, 't8_petal_crimson' if zi % 3 != 0 else 't8_petal_marigold', 0, 'detail', rot=(0, math.pi / 2.0, 0), owner='covered_entry/toran')
    # Carved auspicious brass/terracotta Ganesha wall plaque centered above the portal (sec_23!)
    g_mid_y = 0.5 * (sp0 + sp1)
    k.rect((door_x + 0.01, g_mid_y - 0.12, 2.48, door_x + 0.055, g_mid_y + 0.12, 2.74), 't8_terracotta_pot', 0, 'detail', owner='covered_entry/plaque')
    _cyl(k, (door_x + 0.058, g_mid_y, 2.61), 0.075, 0.03, 't8_brass_antique', 0, 'detail', rot=(0, math.pi / 2.0, 0), owner='covered_entry/plaque')

    # 2. Rough-cut grey granite-block masonry accent piers on west covered-entry wall (clear of windows y=3.8..10.4) & east verandah corner!
    for y_a, y_b in ((2.05, 3.65), (6.70, 7.45)):
        sx0, sy0, sx1, sy1 = box_m(17.50, y_a, 17.64, y_b)
        k.rect((sx0, sy0 - 0.025, 0.02, sx1, sy0 + 0.005, 2.92), 't8_stone_granite_clad', 0, 'wall-panel', owner='covered_entry/stone-clad')
    # Vintage matte-black hanging hurricane lantern sconces flanking main entry door (sec_23!)
    _add_vintage_lantern(k, door_x + 0.02, sp0 - 0.24, 2.06, 1.0, 0.0, floor=0, owner='covered_entry/lantern-e', power=14.0)
    _add_vintage_lantern(k, door_x + 0.02, sp1 + 0.24, 2.06, 1.0, 0.0, floor=0, owner='covered_entry/lantern-w', power=14.0)

    # 3. Iconic turquoise wrought-iron sunburst peacock chair beside the main entrance + red terracotta areca palm pots (sec_23!)
    _add_sunburst_peacock_chair(k, local_m(22.55, 5.15), rot=2.35, z=0.028, mat='t8_turquoise_iron', floor=0, owner='covered_entry/turquoise-chair')
    for pid, px_ft, py_ft in (('entry-palm-e', 23.25, 8.05), ('entry-palm-w', 18.30, 8.05)):
        px, py = local_m(px_ft, py_ft)
        add_sculpted_planter(k, px, py, 0.028, 0.18, 0.36, 't8_terracotta_pot', style='areca', floor=0, owner=f'covered_entry/{pid}')

    # =========================================================================
    # G. FIRST FLOOR — CLEAR GLASS & BRUSHED-STEEL ATRIUM BALUSTRADES + PEACOCK-TEAL ARCHED NICHES!
    # =========================================================================
    vx0, vy0, vx1, vy1 = box_m(20.5, 25.0, 30.5, 33.0)
    rx0, ry0, rx1, ry1 = box_m(20.5, 25.0, 34.0, 33.0)
    _, iy0, _, _ = box_m(20.5, 33.0, 29.5, 36.5)
    inset = 0.036
    pa = (vx0 + inset, vy1 + inset)
    pb = (vx1 + inset, vy1 + inset)
    pc = (vx1 + inset, vy0 - inset)
    pd = (vx0, vy0 - inset)
    pe = (vx0, iy0 - inset)
    _add_clear_glass_steel_balustrade(k, pa, pb, H, 1.08, 1, 't8-void-glass-west', 'u_open_to_below')
    _add_clear_glass_steel_balustrade(k, pb, pc, H, 1.08, 1, 't8-void-glass-north', 'u_open_to_below')
    _add_clear_glass_steel_balustrade(k, pc, pd, H, 1.08, 1, 't8-void-glass-east', 'u_open_to_below')
    _add_clear_glass_steel_balustrade(k, pd, pe, H, 1.08, 1, 't8-void-glass-south', 'u_open_to_below')

    # Iconic Peacock-Teal Arched Basket Niche #1: East Atrium Gallery Bridge focal wall (x_ft=34.0, y_ft=25..33)
    # Visible DIRECTLY through the clear glass railing from the Ground-Floor water court (exact sec_10 view!!)!
    _add_peacock_arch_vignette(
        k, wall_axis='y', wall_coord=ry0 + 0.064, center_span=0.5 * (rx0 + rx1), normal_sign=1.0,
        z_floor=H, floor=1, owner='double-height-shaft/peacock-arch-atrium',
        with_chairs=False, wall_span=(rx1 - rx0) - 0.08, wall_height=H - 0.04,
    )

    # Iconic Peacock-Teal Arched Basket Niche #2 (COMPLETE SEATING VIGNETTE, exact sec_21!):
    # On solid west wall of u_family_gallery (u_dressing east wall, x_ft=18.0, y_ft=17.3..24.7 — 7.4 ft clear, zero doors!)
    fg_x, fg_y = local_m(18.0, 21.00)
    _add_peacock_arch_vignette(
        k, wall_axis='y', wall_coord=fg_y - 0.066, center_span=fg_x, normal_sign=-1.0,
        z_floor=H, floor=1, owner='u_family_gallery/peacock-arch-vignette',
        with_chairs=True, wall_span=2.12, wall_height=H - 0.04,
    )

    # =========================================================================
    # H. FIRST FLOOR — EAST TERRACE MANGALOREAN CLAY-TILE VERANDA & CHARPAI (sec_16!)
    # =========================================================================
    # 1. Warm glossy terracotta red-oxide floor tiles along the covered east veranda zone (x=39.1..46.8, y=7.8..25.8)
    et_x0, et_y0, et_x1, et_y1 = box_m(39.10, 7.80, 46.85, 25.80)
    k.rect((et_x0, et_y0, H + 0.028, et_x1, et_y1, H + 0.048), 't8_floor_red_oxide', 1, 'floor', 't8/east-veranda-oxide', 'u_large_terrace')

    # 2. Sloped Mangalorean terracotta clay-tile veranda roof on exposed dark-rosewood rafters & purlins (sec_16!)
    _add_sloped_mangalore_canopy(
        k, 39.00, 7.80, 46.85, 25.60,
        z_high=H + 3.04, z_low=H + 2.32, slope_toward='east',
        floor=1, owner='u_large_terrace/mangalore-roof',
        add_posts=True, post_z_bot=H + 0.44,
    )

    # 3. Rough-cut grey granite-block masonry cladding on the solid east exterior wall piers (clear of slider y=12..19.5 & bath window y=27..30.5!)
    for y_a, y_b in ((8.05, 11.85), (19.65, 26.75), (30.75, 32.95)):
        sx0, sy0, sx1, sy1 = box_m(39.00, y_a, 39.12, y_b)
        k.rect((sx0, sy0 - 0.032, H + 0.04, sx1, sy0 + 0.005, H + 3.04), 't8_stone_granite_clad', 1, 'wall-panel', owner='u_large_terrace/stone-wall')
    # Two vintage matte-black wall lanterns on the grey granite veranda wall
    for ly_ft in (10.2, 22.8):
        lx, ly = local_m(39.12, ly_ft)
        _add_vintage_lantern(k, lx, ly - 0.02, H + 1.98, 0.0, -1.0, floor=1, owner='u_large_terrace/lanterns', power=13.0)

    # 4. Handcrafted Traditional Wooden Charpai / Daybed (turned reddish-teak legs + black/cream woven geometric mat, sec_16!)
    ch_x, ch_y = local_m(41.45, 22.80)
    fr_ch = _LocalFrame(k, (ch_x, ch_y), 0.0, H + 0.048, floor=1, owner='u_large_terrace/charpai')
    ch_len, ch_wid = 1.96, 1.02
    for lu in (-ch_len * 0.5 + 0.05, ch_len * 0.5 - 0.05):
        for lv in (-ch_wid * 0.5 + 0.05, ch_wid * 0.5 - 0.05):
            # Turned heritage wooden leg extending slightly above frame corner (paya)
            fr_ch.cyl(lu, lv, 0.30, 0.036, 0.60, 't8_pillar_terracotta')
            fr_ch.cyl(lu, lv, 0.59, 0.044, 0.05, 't8_beam_rosewood')
            fr_ch.cyl(lu, lv, 0.22, 0.044, 0.04, 't8_beam_rosewood')
    # Perimeter hardwood rails
    for lv in (-ch_wid * 0.5 + 0.05, ch_wid * 0.5 - 0.05):
        fr_ch.box(0.0, lv, 0.42, (ch_len - 0.08, 0.055, 0.068), 't8_beam_rosewood')
    for lu in (-ch_len * 0.5 + 0.05, ch_len * 0.5 - 0.05):
        fr_ch.box(lu, 0.0, 0.42, (0.055, ch_wid - 0.08, 0.068), 't8_beam_rosewood')
    # Woven cream-and-charcoal checkered geometric tape deck (sec_16!)
    fr_ch.box(0.0, 0.0, 0.435, (ch_len - 0.14, ch_wid - 0.14, 0.026), 't8_charpai_cream')
    for ui in range(8):
        for vi in range(4):
            if (ui + vi) % 2 == 0:
                cu = -0.82 + (ui + 0.5) * (1.64 / 8.0)
                cv = -0.40 + (vi + 0.5) * (0.80 / 4.0)
                fr_ch.box(cu, cv, 0.448, (0.16, 0.15, 0.012), 't8_charpai_dark')
    k.furnishing('terrace-seating', {'id': 'u_large_terrace', 'floor': 1}, fr_ch.poly(-1.02, 1.02, -0.55, 0.55))

    # Pair of teak veranda armchairs near north half of veranda (y=9.6..11.6)
    _add_sunburst_peacock_chair(k, local_m(42.2, 10.2), rot=0.35, z=H + 0.048, mat='t8_rattan_honey', floor=1, owner='u_large_terrace/chair-n')

    # 5. Slim matte-black vertical iron picket railing along east terrace parapet (x_ft=47.0, y_ft=0..40, sec_16!)
    ep_a, ep_b = local_m(47.0, 0.0), local_m(47.0, 40.0)
    _beam_owned(k, (ep_a[0], ep_a[1], H + 1.07), (ep_b[0], ep_b[1], H + 1.07), 0.020, 't8_iron_black', 1, 'railing', 'terrace-1')
    _beam_owned(k, (ep_a[0], ep_a[1], H + 0.50), (ep_b[0], ep_b[1], H + 0.50), 0.012, 't8_iron_black', 1, 'railing', 'terrace-1')
    n_pickets = 76
    for pi in range(n_pickets + 1):
        f = pi / n_pickets
        px = ep_a[0] + f * (ep_b[0] - ep_a[0])
        py = ep_a[1] + f * (ep_b[1] - ep_a[1])
        rad = 0.016 if pi % 10 == 0 else 0.008
        _cyl(k, (px, py, H + 0.44), rad, 0.63, 't8_iron_black', 1, 'railing', owner='terrace-1')
    # Row of terracotta & dark ceramic planters brimming with greenery along the veranda railing (sec_16!)
    for idx, py_ft in enumerate((9.2, 12.6, 16.0, 19.4, 22.8, 26.2)):
        px, py = local_m(45.85, py_ft)
        pmat = 't8_terracotta_pot' if idx % 2 == 0 else 't8_pot_green'
        pstyle = 'areca' if idx % 2 == 0 else 'monstera'
        add_sculpted_planter(k, px, py, H + 0.048, 0.16, 0.30, pmat, style=pstyle, floor=1, owner=f'u_large_terrace/pot-{idx}')

    # =========================================================================
    # I. SECOND FLOOR — BOTANICAL DIAMOND-TRELLIS CAFÉ NOOK (sec_22!) & HERITAGE OFFICE LOUNGE
    # =========================================================================
    z2 = 2 * H
    # Warm red-oxide café terrace deck on North Terrace (x_ft: 24.5..34.4, y_ft: 1.0..7.8)
    sdx0, sdy0, sdx1, sdy1 = box_m(24.5, 1.0, 34.4, 7.8)
    k.rect((sdx0, sdy0, z2 + 0.028, sdx1, sdy1, z2 + 0.048), 't8_floor_warm_ivory', 2, 'floor', 't8/north-cafe-deck', 's_open_terrace')
    # Pistachio-cream inner backdrop screen wall (east exterior face clad in warm lime & rough-cut grey granite!)
    tw_x0, tw_y0, tw_x1, tw_y1 = box_m(34.05, 1.60, 34.40, 7.80)
    k.rect((tw_x0, tw_y0 + 0.04, z2 + 0.048, tw_x1, tw_y1, z2 + 2.86), 't8_wall_pistachio', 2, 'wall-panel', 't8/cafe-trellis-wall', 's_open_terrace')
    k.rect((tw_x0 - 0.01, tw_y0 - 0.01, z2 + 0.048, tw_x1 + 0.01, tw_y0 + 0.04, z2 + 2.86), 't8_stone_granite_clad', 2, 'wall-panel', 't8/cafe-trellis-wall-ext', 's_open_terrace')
    # Dark-wood diamond lattice trellis + climbing ivy leaf clusters covering the screen wall (sec_22!)
    wy_in = tw_y1 + 0.025
    tr_rng = random.Random(822)
    for ti in range(-4, 9):
        # Diagonal bars slope +1 and -1
        xa0 = tw_x0 + 0.12 + ti * 0.24
        xb0 = xa0 + 1.35
        za0, zb0 = z2 + 0.65, z2 + 2.55
        c_xa0, c_xb0 = max(tw_x0 + 0.08, xa0), min(tw_x1 - 0.08, xb0)
        if c_xb0 > c_xa0 + 0.12:
            f0 = (c_xa0 - xa0) / (xb0 - xa0)
            f1 = (c_xb0 - xa0) / (xb0 - xa0)
            _beam_owned(k, (c_xa0, wy_in, za0 + f0 * (zb0 - za0)), (c_xb0, wy_in, za0 + f1 * (zb0 - za0)), 0.008, 't8_beam_rosewood', 2, 'detail', 's_open_terrace/trellis')
            _beam_owned(k, (c_xa0, wy_in, zb0 - f0 * (zb0 - za0)), (c_xb0, wy_in, zb0 - f1 * (zb0 - za0)), 0.008, 't8_beam_rosewood', 2, 'detail', 's_open_terrace/trellis')
    for li in range(88):
        lx = tr_rng.uniform(tw_x0 + 0.12, tw_x1 - 0.12)
        lz = tr_rng.uniform(z2 + 0.72, z2 + 2.50)
        _cyl(k, (lx, wy_in + 0.018, lz), tr_rng.uniform(0.032, 0.056), 0.010, 't8_foliage_ivy' if li % 2 == 0 else 't8_foliage_bright', 2, 'detail', rot=(math.pi / 2.0, 0, tr_rng.uniform(0, 3.14)), owner='s_open_terrace/ivy')
    # Sloped Mangalorean clay-tile mini-canopy sheltering the café table + hanging matte-black cage pendant!
    _add_sloped_mangalore_canopy(
        k, 25.0, 1.4, 34.4, 8.0,
        z_high=z2 + 2.94, z_low=z2 + 2.42, slope_toward='north',
        floor=2, owner='s_open_terrace/cafe-canopy',
        add_posts=True, post_z_bot=z2 + 0.048,
    )
    cfx, cfy = local_m(29.8, 4.7)
    _beam_owned(k, (cfx, cfy, z2 + 2.66), (cfx, cfy, z2 + 1.90), 0.005, 't8_iron_black', 2, 'fixture', 's_open_terrace/pendant')
    _cyl(k, (cfx, cfy, z2 + 1.80), 0.14, 0.16, 't8_iron_black', 2, 'fixture', owner='s_open_terrace/pendant')
    _cyl(k, (cfx, cfy, z2 + 1.79), 0.055, 0.08, 't8_warm_bulb', 2, 'fixture', owner='s_open_terrace/pendant')
    k.light((cfx, cfy, z2 + 1.72), 24, kind='pendant', color='#ffe3b0')
    # Round café table draped with sage-green tablecloth (sec_22!)
    for a_i in range(4):
        ang = a_i * math.pi * 0.5 + 0.4
        _beam_owned(k, (cfx + 0.16 * math.cos(ang), cfy + 0.16 * math.sin(ang), z2 + 0.72),
                    (cfx + 0.34 * math.cos(ang), cfy + 0.34 * math.sin(ang), z2 + 0.048),
                    0.018, 't8_beam_rosewood', 2, 'furniture', 's_open_terrace/cafe-table')
    _cyl(k, (cfx, cfy, z2 + 0.72), 0.54, 0.04, 't8_tablecloth_sage', 2, 'furniture', owner='s_open_terrace/cafe-table')
    _cyl(k, (cfx, cfy, z2 + 0.48), 0.545, 0.25, 't8_tablecloth_sage', 2, 'furniture', owner='s_open_terrace/cafe-table')
    _cyl(k, (cfx, cfy, z2 + 0.76), 0.065, 0.055, 't8_terracotta_pot', 2, 'detail', owner='s_open_terrace/cafe-table')
    # 4 sunburst peacock chairs around the café table: 2 natural rattan + 2 turquoise wrought-iron (sec_22!)
    for ang_deg, cmat in ((35, 't8_turquoise_iron'), (125, 't8_turquoise_iron'), (215, 't8_rattan_honey'), (305, 't8_rattan_honey')):
        a = math.radians(ang_deg)
        _add_sunburst_peacock_chair(k, (cfx + 0.78 * math.cos(a), cfy + 0.78 * math.sin(a)), rot=a - math.pi / 2.0, z=z2 + 0.048, mat=cmat, floor=2, owner='s_open_terrace/cafe-chairs')

    # Second-Floor Office & TV Lounge Hall: Mustard tufted sofa + jute rug + solid-teak marble coffee table + coffered beams!
    s_sofa_foot = _add_tufted_sofa(
        k, local_m(22.65, 19.50), rot=0.0, z=z2 + 0.008,
        width=2.20, depth=0.88, mat='t8_velvet_mustard', leg_mat='t8_beam_rosewood',
        floor=2, owner='s_office_tv_hall/mustard-sofa', n_cushions=3, pillow_mat='t8_velvet_navy',
    )
    k.furnishing('office-sofa', {'id': 's_office_tv_hall', 'floor': 2}, s_sofa_foot)
    srx0, sry0, srx1, sry1 = box_m(21.2, 15.6, 32.4, 23.4)
    k.rect((srx0, sry0, z2 + 0.004, srx1, sry1, z2 + 0.014), 't8_rug_jute', 2, 'rug', 't8/office-jute-rug', 's_office_tv_hall')
    _add_teak_marble_coffee_table(k, local_m(26.60, 19.50), rot=0.0, z=z2 + 0.014, width=1.22, depth=0.66, height=0.41, floor=2, owner='s_office_tv_hall/coffee-table')
    for bx_ft in (8.5, 14.5, 20.5, 26.8, 32.2):
        bx0, by0, bx1, by1 = box_m(bx_ft - 0.24, 8.2, bx_ft + 0.24, 24.8)
        k.rect((bx0, by0, z2 + H - 0.22, bx1, by1, z2 + H - 0.02), 't8_beam_rosewood', 2, 'ceiling-feature', owner='s_office_tv_hall/beams')

    # =========================================================================
    # J. ALL BEDROOMS, HOME ICU & STUDY/MEDITATION — OPAQUE CRAFTED BEDS & ACCENTS
    # =========================================================================
    _add_upgraded_heritage_bed(k, 6.75, 33.10, 12.75, 39.55, 'south', 0, H, 'master_bedroom', throw_mat='t8_throw_terracotta')
    _add_upgraded_heritage_bed(k, 0.45, 4.50, 6.90, 7.90, 'west', 0, H, 'caregiver', throw_mat='t8_throw_sage', single=True)
    _add_upgraded_heritage_bed(k, 31.20, 12.60, 38.45, 16.60, 'east', 0, H, 'home_icu', throw_mat='t8_throw_sage', with_nightstands=False)
    _add_upgraded_heritage_bed(k, 8.60, 2.45, 14.60, 8.95, 'north', 1, H, 'u_master_bedroom', throw_mat='t8_velvet_emerald')
    # Crafted solid-teak & tufted ivory upholstered foot bench for First-Floor Master Suite
    fb_x, fb_y = local_m(11.60, 9.85)
    fr_fb = _LocalFrame(k, (fb_x, fb_y), -math.pi / 2.0, H + 0.014, floor=1, owner='u_master_bedroom/foot-bench')
    for lu in (-0.56, 0.56):
        for lv in (-0.15, 0.15):
            fr_fb.cyl(lu, lv, 0.15, 0.022, 0.30, 't8_teak_rich')
            fr_fb.cyl(lu, lv, 0.02, 0.024, 0.04, 't8_brass_antique')
    fr_fb.rbox(0.0, 0.0, 0.32, (1.28, 0.38, 0.055), 't8_teak_rich', r=0.012)
    fr_fb.rbox(0.0, 0.0, 0.40, (1.24, 0.36, 0.115), 't8_duvet_cream', r=0.042)
    _add_upgraded_heritage_bed(k, 2.45, 31.30, 8.95, 36.80, 'west', 1, H, 'u_medium_bedroom', throw_mat='t8_velvet_mustard')
    # Brass standing oil lamp beside First-Floor Study/Meditation dais
    mx, my = local_m(33.4, 9.0)
    _add_brass_kuthuvilakku(k, mx, my, H, 1, 'u_study_meditation/brass-lamp')

    # =========================================================================
    # K. EXTERIOR ARCHITECTURAL ACCENTS (sec_20: Stone Masonry Panel + Clay-Tile Entry Gable + Stepped Planters!)
    # =========================================================================
    # 1. Subtle pitched Mangalorean clay-tile perimeter accent eaves over 2nd-floor north roofline (sec_20)
    _add_sloped_mangalore_canopy(
        k, 3.0, 5.8, 34.0, 8.1,
        z_high=3 * H + 0.14, z_low=3 * H - 0.24, slope_toward='north',
        floor=2, owner='t8/exterior-roof-eave-n', add_posts=False,
    )
    # 2. Continuous sloped Mangalorean clay-tile veranda eaves overhang along the north fascia +
    #    subtle pitched timber-louver gable crown centered cleanly atop the 2nd-floor north roof edge (sec_20!)
    _add_sloped_mangalore_canopy(
        k, 17.5, -1.1, 39.2, 0.35,
        z_high=H + 0.06, z_low=H - 0.28, slope_toward='north',
        floor=0, owner='t8/north-veranda-eave', add_posts=False,
    )
    gx0, gy0, gx1, gy1 = box_m(15.5, 7.6, 22.5, 8.8)
    ymid = 0.5 * (gy0 + gy1)
    gz0 = 3 * H + 0.24
    gv = np.array([
        [gx1, gy0, gz0], [gx1, ymid, gz0 + 0.78], [gx1, gy1, gz0],
        [gx0, gy0, gz0], [gx0, ymid, gz0 + 0.78], [gx0, gy1, gz0],
    ], dtype=float)
    gf = np.array([[0, 1, 2], [3, 5, 4], [0, 3, 4], [0, 4, 1], [1, 4, 5], [1, 5, 2], [0, 2, 5], [0, 5, 3]])
    gmesh = trimesh.Trimesh(vertices=gv, faces=gf, process=False)
    gmesh.fix_normals()
    k.node(k.asset(gmesh, smooth=False), 't8_mangalore_tile', (0, 0, 0), floor=2, role='canopy', owner='t8/entry-gable-crown')
    for li in range(9):
        f = (li + 1) / 10.0
        ly = gy0 + f * (gy1 - gy0)
        tri_h = (1.0 - abs(f - 0.5) * 2.0) * 0.68
        k.rect((gx1 - 0.04, ly - 0.018, gz0 + 0.02, gx1 + 0.03, ly + 0.018, gz0 + 0.02 + tri_h), 't8_beam_rosewood', 2, 'detail', owner='t8/entry-gable-crown')

    # 3. Rough-cut grey granite masonry feature cladding on 2nd-floor east exterior wall pier & north-west corner (sec_20!)
    s2_x0, s2_y0, s2_x1, s2_y1 = box_m(34.0, 14.2, 34.14, 24.8)
    k.rect((s2_x0, s2_y0 - 0.028, z2 + 0.05, s2_x1, s2_y0 + 0.005, 3 * H - 0.04), 't8_stone_granite_clad', 2, 'wall-panel', owner='t8/ext-stone-f2-e')
    s2n_x0, s2n_y0, s2n_x1, s2n_y1 = box_m(20.6, 7.9, 23.8, 8.05)
    k.rect((s2n_x1, s2n_y0, z2 + 0.05, s2n_x1 + 0.028, s2n_y1, 3 * H - 0.04), 't8_stone_granite_clad', 2, 'wall-panel', owner='t8/ext-stone-f2-n')

    # 4. Stepped white-and-charcoal planter pedestals flanking the east pedestrian arrival steps (sec_20!)
    for side_y_ft in (1.75, 6.25):
        for si, (px_ft, pz_top) in enumerate(((51.55, -0.22), (50.85, 0.04), (50.15, 0.28))):
            bx0, by0, bx1, by1 = box_m(px_ft - 0.34, side_y_ft - 0.36, px_ft + 0.34, side_y_ft + 0.36)
            k.rect((bx0, by0, -PLINTH_M, bx1, by1, pz_top), 't8_wall_ext_lime', -1, 'planter', owner='t8/arrival-planters')
            k.rect((bx0 - 0.02, by0 - 0.02, pz_top, bx1 + 0.02, by1 + 0.02, pz_top + 0.045), 't8_charcoal_slate', -1, 'coping', owner='t8/arrival-planters')
            if si in (0, 2):
                add_sculpted_planter(k, 0.5 * (bx0 + bx1), 0.5 * (by0 + by1), pz_top + 0.045, 0.13, 0.24, 't8_terracotta_pot', style='areca' if si == 2 else 'monstera', floor=-1, owner='t8/arrival-planters')

    # 5. Prefix auto-generated node IDs cleanly & merge into scene
    for i, node in enumerate(k.nodes):
        if node['id'].startswith('object-'):
            node['id'] = f't8-detail-{i}'
    scene['nodes'].extend(k.nodes)
    scene['assets'].update(k.assets)
    scene['lights'].extend(k.lights)
    scene['vegetation'][:] = []
    scene['furniture'].extend(k.furniture)
    scene['colliders'].extend(k.colliders)
    scene['editables'].extend(k.editables)

    # 6. Add dedicated Tirumala 8 showcase named cameras (preserving all existing Tirumala 7 cameras!)
    cams = scene.setdefault('cameras', {})
    cams['water_court'] = {
        'position': [*local_m(20.9, 17.2), 1.55],
        'target': [*local_m(23.0, 29.0), 0.72],
        'fov': 52, 'floor': 0,
    }
    cams['axial_entry'] = {
        'position': [*local_m(20.85, 8.2), 1.52],
        'target': [*local_m(21.4, 28.0), 1.05],
        'fov': 54, 'floor': 0,
    }
    cams['peacock_arch_vignette'] = {
        'position': [*local_m(23.3, 21.0), H + 1.38],
        'target': [*local_m(18.0, 21.0), H + 1.18],
        'fov': 50, 'floor': 1,
    }
    cams['botanical_cafe'] = {
        'position': [*local_m(24.2, 4.2), z2 + 1.48],
        'target': [*local_m(32.5, 4.7), z2 + 1.12],
        'fov': 52, 'floor': 2,
    }

    return scene
