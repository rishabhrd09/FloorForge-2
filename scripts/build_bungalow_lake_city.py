"""Reproducible Villa Lago · Bungalow Lake City sample project builder.

Derives the enterable hero Flagship Bungalow (Villa Aurelia) from Bungalow Part 2 WITHOUT
modifying 'The Bungalow', 'Bungalow Part 2', or any other published sample:
  - Removes parked SUV, asphalt road, murram shoulders, tall green shade-net fences, gates,
    and opaque outer compound walls.
  - Opens all four sides of the hero garden into the surrounding car-free lake village:
      * South -> Grand Lakefront Promenade & Lago Sereno mirror lake
      * West  -> Rose-Trellis Hex-Paver Walk, parked Activa apron & Via del Tramonto alley
      * East  -> Open stepping stones leading directly to a shared Pocket Garden Pond
      * North -> Rear garden walk opening straight into Viale Verde tree tunnel & forest
  - Attaches scene['lakeCityWorld'] (validated via Shapely) for the opt-in Three.js lake
    city world (25 neighbor bungalows across zero-boundary / living-edge / terrace plots,
    Lago Sereno planar-reflection lake, 4 major + 5 pocket ponds, canals, rills, 8 arched
    bridges, Monte Aurora snow peak, Lake Garda cliffs, Alberobello & Santorini districts,
    bamboo grove, Hokkaido flower hills, outer-rim Sakura tram, live Rain mode [R],
    realistic Avatar [V], drivable Activa scooter [G], and Rowboat/Riva launch [B]).

Usage:
    .venv/bin/python scripts/build_bungalow_lake_city.py --check
    .venv/bin/python scripts/build_bungalow_lake_city.py
"""
from __future__ import annotations

import copy
import hashlib
import io
import json
import math
import sys
import tempfile
from pathlib import Path

import trimesh
from shapely.geometry import Polygon

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from floorforge import BANNER, __version__
from floorforge.drawings import dxf_export, make_sheets, pdf_sheets, svg_sheet
from floorforge.exterior import exterior_review
from floorforge.ifc_export import export_ifc
from floorforge.intent import fuse
from floorforge.lake_city_layout import (
    GROUND_Z,
    build_lake_city_spec,
    masterplan_svg,
    validate_lake_city_spec,
)
from floorforge.showcase_villas import build_showcase_villas_pack
from floorforge.model import canonical, sha
from floorforge.pipeline import deterministic_zip, kernel_hash, preview_html, runtime_versions
from floorforge.scene import glb_bytes
from scripts.build_bungalow_part_2 import LocalFrame, SceneAdder, build_data as build_bp2_data
from scripts.bungalow_part_2_interiors import SCHEMES as BP2_BED_SCHEMES
from scripts.bungalow_part_2_themes import PALETTES as BP2_PALETTES, ROOMS as BP2_THEME_ROOMS, SLOTS as BP2_SLOTS
from scripts.bungalow_part_2_windows import (
    _casements as bp2_win_casements,
    _drapes as bp2_win_drapes,
    _fanlight as bp2_win_fanlight,
    _hood as bp2_win_hood,
    _surround as bp2_win_surround,
)

SLUG = 'bungalow-lake-city'
TITLE = 'Bungalow Lake City'
STYLE_LABEL = 'Villa Lago · Car-Free Lake & Garden Village'
DESCRIPTION = (
    'Car-free modern-traditional bungalow lake city anchored by an enterable, boundary-free '
    'evolution of Bungalow Part 2 (Villa Aurelia): 26 warm-ivory & oiled-teak bungalows with '
    'open lawns flowing seamlessly into shared pocket lotus ponds, 4 major ponds (including '
    'an Interlaken Japanese waterfall & swimming Koi pond with granite Tōrō lantern), canals, '
    'terracotta hex-paver pathways, and 4 interconnected planar-reflection mirror lakes '
    '(Lago Sereno, Lago Thun, Lago Brienz · Bhojtal & Surya Sarovar) with crisp lapping shoreline '
    'wavelets, gliding motorboat V-wakes, floating wooden sailboat marinas, pastel Menaggio bay '
    'villages, and high-alpine granite coves linked by flowing glacial milky-turquoise Fiume Aare '
    'river channels lined with dry-stone embankments, Swiss covered bridge, Bernese & Lungern '
    'chalets, Belle Époque townhouses, and the flower-drenched Ponte dei Fiori with cascading '
    'purple Wisteria villa & vintage horse-drawn carriage. Crowned by compound multi-ridged '
    'alpine mountains with cliff-hugging cumulus clouds, tree-nestled lakeside village clusters, '
    'Udaipur & Bhopal royal heritage architecture (Raj Niwas floating Makrana-marble palace, '
    'Surya Mahal Jaisalmer sandstone court & Bhojtal stepped ghats), Interlaken Höhematte tiered '
    'turquoise park fountain with bronze statues, Santorini Scala Blu curved blue-hour LED '
    'staircase & backlit cyan infinity plunge pools, electric-cobalt Oia doors, Lake Como '
    'mottled-bark sycamore lawn & white-violet petunia hedge, Lugano tulip pier, Alberobello '
    'artisan lanes, bamboo grove, Hokkaido flower hills, outer-rim Sakura tram, live Aurora '
    'Borealis Northern Lights [N] with handheld forest hurricane lantern, Monsoon Rain ambience '
    '[R], realistic Avatar [V], drivable Activa scooter [G], and Boat Glide [B].'
)
FLOOR_LABELS = ('Ground', 'First', 'Roof')

_STRIP_OWNERS = {
    'parked-car',
    'heritage-boundary',
    'exterior-vehicle-gate',
    'exterior-pedestrian-gate',
    'heritage-gate-sill',
    'heritage-name-plate',
}
_STRIP_MATS = {'asphalt', 'hb-murram', 'hb-net', 'hb-net-frame'}


def _strip_hero_barriers_and_car(scene: dict, b: dict) -> dict:
    """Remove parked car, asphalt road, shade-net fences, gates, and opaque outer compound walls."""
    before_nodes = len(scene['nodes'])
    removed_ids: set[str] = set()
    kept_nodes = []

    _ORPHAN_FRONT_MATS = {'hb-white-steel', 'hb-globe', 'hb-sign-yellow'}
    for n in scene['nodes']:
        owner = n.get('owner') or ''
        role = n.get('role') or ''
        mat = n.get('material') or ''
        nid = n.get('id') or ''
        pos = n.get('position') or [0.0, 0.0, 0.0]
        is_orphan_front = (
            pos[1] <= -13.55
            and role in ('fixture', 'detail')
            and mat in _ORPHAN_FRONT_MATS
            and not owner.startswith('vlc-')
        )
        if (
            role in ('vehicle', 'gate', 'terrain')
            or owner in _STRIP_OWNERS
            or owner.startswith('heritage-pillar-')
            or mat in _STRIP_MATS
            or nid.startswith('heritage-boundary-')
            or is_orphan_front
        ):
            removed_ids.add(nid)
            continue
        kept_nodes.append(n)

    scene['nodes'] = kept_nodes
    scene['gate_model'] = []

    # Strip orphaned front-boundary pillar lights left behind when heritage gate pillars were removed.
    before_lights = len(scene.get('lights', []))
    scene['lights'] = [
        l for l in scene.get('lights', [])
        if not (l.get('kind') == 'pillar' and (l.get('position') or [0.0, 0.0, 0.0])[1] < -13.5)
    ]
    lights_removed = before_lights - len(scene['lights'])

    # Strip vehicle / boundary colliders so walking & Activa riding exit freely on all 4 sides.
    scene['colliders'] = [
        c for c in scene.get('colliders', [])
        if c.get('kind') not in ('vehicle', 'boundary', 'gate')
        and not str(c.get('id', '')).startswith(('heritage-boundary', 'parked-car', 'exterior-'))
    ]

    # Clean road/vehicle metadata on building exterior for accurate CAD/review reporting.
    b_ext = b.get('exterior')
    if isinstance(b_ext, dict):
        land = b_ext.get('landscape')
        if isinstance(land, dict):
            land['boundary'] = {
                'style': 'open-living-edge',
                'note': 'Zero solid perimeter walls; low clipped hedges & 4-side open gateless village connections.',
            }
            land['arrival_sequence'] = [
                'lakeside_promenade', 'open_hex_apron', 'rose_pergola_walk',
                'veranda_steps', 'front_entry_veranda', 'main_door',
            ]
            land['design_notes'] = (
                'Car-free Villa Aurelia lakefront plot: parked vehicle, asphalt road, shade-net fences, '
                'and opaque compound walls removed. Terracotta hexagonal paver walks with ochre border '
                'open on all four sides into the Grand Lakeside Promenade, Via del Tramonto alley, '
                'shared east lotus pocket pond, and Viale Verde tree-tunnel greenway.'
            )

    # Clean opening_model references to removed exterior gates.
    om = scene.get('opening_model')
    if isinstance(om, dict) and isinstance(om.get('gates'), list):
        om['gates'] = []

    # Remove old parked-car editables if any.
    scene['editables'] = [
        e for e in scene.get('editables', [])
        if not any(nid in removed_ids for nid in e.get('nodeIds', []))
    ]

    return {
        'nodes_before': before_nodes,
        'nodes_removed': len(removed_ids),
        'nodes_after': len(kept_nodes),
        'lights_removed': lights_removed,
    }


def _add_car_free_hero_garden_upgrades(scene: dict) -> dict:
    """Enrich Villa Aurelia's open 4-side garden with rose pergola arches, corner lantern bollards,
    seamless promenade aprons, stepping stones to the east pocket pond, and monsoon-lush foliage."""
    mats = scene['materials']
    # Refine BP2 hex-paver tones for natural wet/dry photorealism (warm terracotta + muted ochre border).
    mats['hb-hex'] = {
        'color': '#9c584a', 'alt': '#82463c', 'roughness': 0.78,
        'kind': 'hexpaver', 'tile_m': [1.0, 0.866],
    }
    mats['hb-hex-yellow'] = {
        'color': '#d2bc64', 'alt': '#bba24a', 'roughness': 0.74,
        'kind': 'hexpaver', 'tile_m': [1.0, 0.866], 'seed': 5,
    }
    mats['lc-limestone'] = {
        'color': '#ebe4d8', 'alt': '#ddd5c7', 'roughness': 0.64,
        'texture': 'stone', 'kind': 'stone', 'seed': 91,
    }
    mats['lc-lawn-pad'] = {
        'color': '#557636', 'alt': '#6a8b44', 'roughness': 0.92,
        'kind': 'grass', 'tile_m': [2.4, 2.4], 'seed': 19,
    }
    mats['lc-lantern-glow'] = {
        'color': '#ffe2a6', 'roughness': 0.22, 'emission': 1.25, 'lumen_scale': 9.0,
    }
    mats['lc-ceramic-cobalt'] = {
        'color': '#2b589c', 'roughness': 0.28, 'clearcoat': 0.55,
    }

    adder = SceneAdder(scene, prefix='vlc-hero')
    g = GROUND_Z  # -0.60 m

    # Flush hero plot grass pad strictly inside plot bounds (carved terrain handles everything outside!).
    adder.rect((-7.62, -13.72, g - 0.08, 22.86, 25.91, g - 0.004), 'lc-lawn-pad',
               floor=-1, role='site', name='vlc-hero-plot-pad', owner='vlc-hero-site')

    # Seamless open south single-color terracotta hex-paver extension strips reaching the Grand Lakefront Promenade edge (y=-16.8).
    adder.rect((-5.20, -16.80, g - 0.015, -1.12, -13.40, g + 0.034), 'hb-hex',
               floor=-1, role='court', name='vlc-west-apron-link', owner='vlc-hero-site')
    adder.rect((1.65, -16.80, g - 0.015, 3.60, -13.40, g + 0.034), 'hb-hex',
               floor=-1, role='court', name='vlc-entry-apron-link', owner='vlc-hero-site')

    # Sculpted open Rose & Bougainvillea Pergola Arches over the former west driveway (now Activa & garden walk!).
    pergola_ys = (-11.2, -7.2)
    for idx, py in enumerate(pergola_ys):
        own = f'vlc-west-pergola-{idx}'
        for px in (-5.45, -1.15):
            # Honed limestone column base + slim ivory pier + bronze cap
            adder.rect((px - 0.22, py - 0.22, g, px + 0.22, py + 0.22, g + 0.42), 'hb-plinth', -1, 'pergola', owner=own)
            adder.rect((px - 0.16, py - 0.16, g + 0.42, px + 0.16, py + 0.16, g + 2.86), 'lc-limestone', -1, 'pergola', owner=own)
            adder.rect((px - 0.21, py - 0.21, g + 2.86, px + 0.21, py + 0.21, g + 2.98), 'bp2-charcoal', -1, 'pergola', owner=own)
        # Main charcoal-bronze cross beam
        adder.rect((-5.80, py - 0.14, g + 2.96, -0.80, py + 0.14, g + 3.12), 'bp2-charcoal', -1, 'pergola', owner=own)
        # Pendant brass lantern hanging from arch center
        adder.cylinder((-3.30, py, g + 2.74), 0.016, 0.44, 'bp2-brass', -1, 'fixture', owner=own)
        adder.cylinder((-3.30, py, g + 2.48), 0.11, 0.22, 'lc-lantern-glow', -1, 'fixture', owner=own)
        adder.cylinder((-3.30, py, g + 2.61), 0.14, 0.04, 'bp2-charcoal', -1, 'fixture', owner=own)
        adder.light((-3.30, py, g + 2.38), 16.0, color='#ffdfa6', kind='exterior')

    # Longitudinal warm-teak pergola rafters spanning between the two arches
    for rx in (-5.2, -4.6, -4.0, -3.4, -2.8, -2.2, -1.6):
        adder.rect((rx - 0.045, pergola_ys[0] - 0.45, g + 3.11, rx + 0.045, pergola_ys[1] + 0.45, g + 3.22),
                   'bp2-soffit-wood', -1, 'pergola', owner='vlc-west-pergola-roof')

    # Low sculpted corner & entry lantern bollards (0.94 m tall — open, welcoming, zero walls!)
    bollard_coords = [
        (-7.20, -13.45), (-5.65, -13.45), (-0.85, -13.45),
        (1.32, -13.45), (3.94, -13.45), (12.80, -13.45), (22.40, -13.45),
        (22.40, 10.10), (22.40, 12.90),  # framing open east pocket-pond connector
        (-7.20, 25.40), (7.60, 25.40), (11.20, 25.40), (22.40, 25.40),
    ]
    for i, (bx, by) in enumerate(bollard_coords):
        own = f'vlc-bollard-{i:02d}'
        adder.rect((bx - 0.18, by - 0.18, g, bx + 0.18, by + 0.18, g + 0.14), 'hb-plinth', -1, 'fixture', owner=own)
        adder.rect((bx - 0.13, by - 0.13, g + 0.14, bx + 0.13, by + 0.13, g + 0.72), 'lc-limestone', -1, 'fixture', owner=own)
        adder.rect((bx - 0.15, by - 0.15, g + 0.72, bx + 0.15, by + 0.15, g + 0.77), 'bp2-charcoal', -1, 'fixture', owner=own)
        adder.cylinder((bx, by, g + 0.87), 0.095, 0.18, 'lc-lantern-glow', -1, 'fixture', owner=own)
        adder.cylinder((bx, by, g + 0.98), 0.14, 0.04, 'bp2-charcoal', -1, 'fixture', owner=own)
        if i in (1, 3, 4, 7, 10):
            adder.light((bx, by, g + 0.92), 11.0, color='#ffdfa2', kind='exterior')

    # Low sculpted Aegean cobalt ceramic amphorae flanking the open front arrival steps (subtle Santorini touch!)
    for ux, uy in [(1.10, -12.6), (4.16, -12.6), (-5.65, -10.4), (-0.95, -10.4)]:
        profile = [(0.0, 0.0), (0.14, 0.0), (0.21, 0.18), (0.22, 0.34), (0.15, 0.48), (0.18, 0.54), (0.14, 0.54)]
        adder.lathe((ux, uy, g + 0.03), profile, 'lc-ceramic-cobalt', floor=-1, role='planter', sections=20, owner='vlc-cobalt-urns')
        adder.plant(ux, uy, g + 0.50, 'flower_clump', scale=0.68, floor=-1, options={'color': 'pink'})

    # Open East lawn stepping stones leading straight out to Hero-East Pocket Lotus Pond (31.5, 11.5).
    for sx in (20.4, 21.6, 22.8, 24.0, 25.1):
        adder.cylinder((sx, 11.5, g + 0.025), 0.36, 0.05, 'lc-limestone', -1, 'court', owner='vlc-east-steps')

    # Authentic Monsoon-Lush Botanical Layering on Villa Aurelia's Plot (echoing real rainy bungalow photos!).
    extra_plants = [
        # Bougainvillea cascading up the west rose pergola piers
        (-5.55, -11.2, g, 'bougainvillea_cascade', 1.15, None),
        (-1.05, -11.2, g, 'bougainvillea_cascade', 1.05, None),
        (-5.55, -7.2, g, 'bougainvillea_cascade', 1.12, None),
        (-1.05, -7.2, g, 'bougainvillea_cascade', 1.08, None),
        # Soft pink sakura accent framing SE lawn overlooking Lago Sereno & Monte Aurora!
        (21.4, -11.8, g, 'sakura_blossom', 0.88, None),
        (-6.8, -11.9, g, 'italian_cypress', 0.92, None),
        (22.1, -6.2, g, 'italian_cypress', 0.86, None),
        # White-variegated snow-bush explosions along side & rear garden edges (from user's real garden photos!)
        (-6.9, 6.5, g, 'variegated_bush', 1.25, None),
        (-6.9, 13.5, g, 'variegated_bush', 1.35, None),
        (-6.6, 21.8, g, 'variegated_bush', 1.30, None),
        (21.7, 21.2, g, 'variegated_bush', 1.22, None),
        (16.2, 24.9, g, 'variegated_bush', 1.18, None),
        # Lush rear neem + araucaria depth layering into Viale Verde
        (-5.8, 24.6, g, 'araucaria', 1.08, None),
        (3.4, 24.8, g, 'neem', 0.92, None),
        (18.6, 24.5, g, 'mango', 0.88, None),
        # Rose & marigold pocket clusters around the open front lawn corners
        (6.4, -13.1, g, 'rose_bush', 0.98, {'color': 'pink'}),
        (8.6, -13.1, g, 'rose_bush', 0.92, {'color': 'white'}),
        (10.8, -13.1, g, 'rose_bush', 0.96, {'color': 'red'}),
        (15.2, -13.1, g, 'flower_clump', 1.02, {'color': 'pink'}),
        (17.4, -13.1, g, 'flower_clump', 0.98, {'color': 'marigold'}),
        (19.6, -13.1, g, 'rose_bush', 0.94, {'color': 'pink'}),
    ]
    for px, py, pz, sp, sc, opts in extra_plants:
        adder.plant(px, py, pz, sp, scale=sc, floor=-1, options=opts)

    return {'pergolas': len(pergola_ys), 'bollards': len(bollard_coords), 'extra_plants': len(extra_plants)}


# Extra sober, rich, modern bungalow interior palettes strictly for Bungalow Lake City (never modifying BP2!).
# Order matches BP2_SLOTS: (deep, soft, accent, ground, plaster, wood, curtain)
_LC_EXTRA_PALETTES = {
    'jaisalmer': ('Royal Jaisalmer & Sage',   '#2d5849', '#f1e7d5', '#c88c42', '#cad1be', '#e7dec9', '#6e452b', '#f5eee0'),
    'walnut':    ('Alpine Walnut & Cashmere', '#3e352f', '#ebe2d4', '#a77449', '#d8cfc0', '#dfd8cc', '#503626', '#f4efe6'),
    'emerald':   ('Udaipur Emerald & Ivory',  '#1f5045', '#f1ebe0', '#ba7e3d', '#cad5c8', '#dee4da', '#6a432c', '#f5f0e4'),
}
_LC_EXTRA_BED_ACCENTS = {
    'jaisalmer': ('#3d6654', '#b87d48', '#2e635b', '#c69244'),
    'walnut':    ('#5e564d', '#8c725a', '#4f5d66', '#9a7e5c'),
    'emerald':   ('#275d4f', '#9c664a', '#266368', '#b88844'),
}
_LC_CURATED_ROOM_DEFAULTS = {
    'g-drawing': 'jaisalmer',
    'g-office':  'walnut',
    'f-lounge':  'emerald',
}
# All 10 remaining tall 2.25 m bedroom/office/lounge side & rear windows on Villa Aurelia
# (Dining hall & Kitchen windows are deliberately left untouched!).
_LC_ROYAL_SIDE_REAR_WINDOWS = {
    'g-guest-east', 'g-master-east-1', 'g-master-east-2', 'g-office-east',
    'f-bed3-east-1', 'f-bed3-east-2', 'f-bed4-west-1', 'f-bed4-west-2',
    'f-lounge-rear-1', 'f-lounge-rear-2',
}


def _lc_compact_arch(radius, rise, spring, bottom=0):
    """Smooth 13-segment arch (vs 73-segment BP2 default): crisp profile, huge VRAM & load savings."""
    import numpy as np
    pts = [(radius * math.cos(a), spring + rise * math.sin(a)) for a in np.linspace(0, math.pi, 13)]
    pts[0], pts[6], pts[-1] = (radius, spring), (0.0, spring + rise), (-radius, spring)
    if bottom < spring:
        pts += [(-radius, bottom), (radius, bottom)]
    return Polygon(pts)


def _lc_compact_linen(low, high, hem=False):
    """Crisp pleated window drape with ~8x fewer triangles than raw BP2 subdivision."""
    import numpy as np
    lip = (low + 0.052, 0.369, 0.014, 0.030)
    stations = [(low, 0.373, 0.014, 0.030), lip] if hem else [
        lip, (-0.18, 0.312, 0.026, 0.027), (0.46, 0.171, 0.073, 0.018),
        (1.15, 0.285, 0.028, 0.025), (high, 0.396, 0.0, 0.024),
    ]
    us = np.linspace(-0.5, 0.5, 13)
    cnt = 2 * len(us)
    verts, faces = [], []
    for idx_s, (zs, width, shift, depth) in enumerate(stations):
        for face in (1, -1):
            for uv in us[::face]:
                wave = math.cos(12 * math.pi * uv + 0.16 * math.sin(6 * math.pi * uv))
                verts.append((width * uv + shift, depth * wave + face * 0.0016, zs))
        if idx_s:
            for j in range(cnt):
                a0 = (idx_s - 1) * cnt + j
                b0 = (idx_s - 1) * cnt + (j + 1) % cnt
                faces.extend(((a0, b0, b0 + cnt), (a0, b0 + cnt, a0 + cnt)))
    for st_i in (0, len(verts) - cnt):
        for j in range(len(us) - 1):
            a0, b0 = st_i + j, st_i + cnt - j - 1
            faces.extend(((a0, a0 + 1, b0), (a0 + 1, b0 - 1, b0)))
    mesh = trimesh.Trimesh(vertices=verts, faces=faces, process=False)
    mesh.fix_normals()
    return mesh


def _mesh_to_asset_dict(mesh: trimesh.Trimesh, smooth: bool = True) -> dict:
    d = {
        'vertices': [[round(float(c), 4) for c in v] for v in mesh.vertices],
        'faces': [[int(i) for i in f] for f in mesh.faces],
    }
    if smooth:
        d['normals'] = [[round(float(c), 4) for c in n] for n in mesh.vertex_normals]
    return d


def _optimize_lake_city_hero_assets(scene: dict) -> dict:
    """Compact over-tessellated micro-assets strictly inside Bungalow Lake City's hero house.

    Preserves 100% of nodes, IDs, owners, materials, colliders, and visual silhouette while cutting
    hundreds of thousands of microscopic triangles (unit-sphere, unit-cylinder, pillows, rings, and
    unused viewer-skipped plant-proxy spheres) so Lake City loads rapidly and stays far below GL VRAM limits.
    """
    import numpy as np

    assets = scene['assets']
    before_tris = sum(len(assets[n['asset']]['faces']) for n in scene['nodes'] if n.get('asset') in assets)

    # 1. Viewer skips role == 'plant-proxy' (3D vegetation uses instanced forest.js), so swap 640-face
    #    proxy spheres to a clean 20-face icosphere for compact GLB + JSON while keeping identical node count.
    proxy_mesh = trimesh.creation.icosphere(subdivisions=0, radius=1.0)
    assets['lc-plant-proxy'] = _mesh_to_asset_dict(proxy_mesh, smooth=True)
    for n in scene['nodes']:
        if n.get('role') == 'plant-proxy' and n.get('asset') == 'unit-sphere':
            n['asset'] = 'lc-plant-proxy'

    # 2. Smooth 6x12 UV sphere (120f vs 640f) for remaining small knobs/finials/globes.
    if 'unit-sphere' in assets:
        sp = trimesh.creation.uv_sphere(radius=1.0, count=[6, 12])
        assets['unit-sphere'] = _mesh_to_asset_dict(sp, smooth=True)

    # 3. Smooth 10-section cylinder (40f vs 80f) for 1,900+ slim rails/pipes/rods.
    if 'unit-cylinder' in assets:
        cyl = trimesh.creation.cylinder(radius=1.0, height=1.0, sections=10)
        assets['unit-cylinder'] = _mesh_to_asset_dict(cyl, smooth=True)

    # 4. Smooth plump pillow (~192f vs 2,816f) preserving exact [-0.5..0.5]^3 silhouette.
    if 'bp2-pillow' in assets:
        pil = trimesh.creation.uv_sphere(radius=0.5, count=[8, 12])
        v = pil.vertices.copy()
        # Gently square pillow corners in X/Z while keeping plump center thickness in Y
        sx = np.sign(v[:, 0]) * (np.abs(v[:, 0]) * 2.0) ** 0.72 * 0.5
        sz = np.sign(v[:, 2]) * (np.abs(v[:, 2]) * 2.0) ** 0.72 * 0.5
        sy = np.sign(v[:, 1]) * (np.abs(v[:, 1]) * 2.0) ** 0.85 * 0.5
        pil.vertices = np.column_stack([sx, sy, sz])
        pil.fix_normals()
        assets['bp2-pillow'] = _mesh_to_asset_dict(pil, smooth=True)

    # 5. Smooth 12x6 brass ring (144f vs 640f) matching exact 7.8 cm outer diameter & 9.6 mm thickness.
    if 'bp2-ring' in assets:
        R_maj, r_min = 0.0342, 0.0048
        nu, nv = 12, 6
        verts, faces = [], []
        for i in range(nu):
            th = (2.0 * math.pi * i) / nu
            ct, st = math.cos(th), math.sin(th)
            for j in range(nv):
                ph = (2.0 * math.pi * j) / nv
                cp, sp_v = math.cos(ph), math.sin(ph)
                rr = R_maj + r_min * cp
                verts.append((rr * ct, rr * st, r_min * sp_v))
        for i in range(nu):
            ni = (i + 1) % nu
            for j in range(nv):
                nj = (j + 1) % nv
                a0, b0 = i * nv + j, ni * nv + j
                a1, b1 = i * nv + nj, ni * nv + nj
                faces.extend(((a0, b0, b1), (a0, b1, a1)))
        ring_mesh = trimesh.Trimesh(vertices=verts, faces=faces, process=False)
        ring_mesh.fix_normals()
        assets['bp2-ring'] = _mesh_to_asset_dict(ring_mesh, smooth=True)

    # 6. Prune unreferenced orphan assets after stripping barriers/vehicles & window replacements.
    used_assets = {n['asset'] for n in scene['nodes'] if n.get('asset')}
    pruned = len(assets) - len(used_assets & set(assets.keys()))
    scene['assets'] = {k: v for k, v in assets.items() if k in used_assets}

    after_tris = sum(len(scene['assets'][n['asset']]['faces']) for n in scene['nodes'] if n.get('asset') in scene['assets'])
    return {
        'trisBefore': before_tris,
        'trisAfter': after_tris,
        'trisSaved': before_tris - after_tris,
        'orphanAssetsPruned': pruned,
    }


def _apply_lake_city_interiors_and_themes(scene: dict, b: dict) -> dict:
    """Enrich Villa Aurelia strictly inside Bungalow Lake City (zero edits to Bungalow Part 2!):
      1. Upgrade the 10 tall bedroom/office/lounge side & rear windows to match the royal arched
         lotus-fanlight & teak-cased front windows (leaving dining hall & kitchen untouched).
      2. Expand finishPresets & finishOptions from 3 to 7 rich, decent, sober-yet-modern themes
         with a 'Curated Lake City Mix' default (distinct room palettes + per-villa city variations)
         plus a dedicated 'Lake City Villas' switcher group synced live to all 7 neighbor bungalows."""
    import numpy as np
    from shapely.geometry import Point
    import scripts.bungalow_part_2_windows as bp2_win_mod

    # 1. Royal & modern arched lotus-fanlight finish on all 10 tall side/rear bedroom/office/lounge windows
    walls = {w['id']: w for w in b['walls']}
    spaces = {r['id']: Polygon(np.array(r['clear'], dtype=float) / 1000.0) for r in b['spaces']}
    openings = [o for o in b['openings'] if o['kind'] == 'window' and o['id'] in _LC_ROYAL_SIDE_REAR_WINDOWS]
    replaced_ids = {o['id'] for o in openings}
    # Strip old rectangular frame/curtain nodes for these 10 openings + bedroom duplicate inner linings on those rooms
    bed_rooms_upgraded = {r for o in openings for r in o['connects'] if r in BP2_BED_SCHEMES}
    scene['nodes'][:] = [
        n for n in scene['nodes']
        if n.get('owner') not in replaced_ids
        and not (n.get('role') == 'curtain' and n.get('owner') in {f'{rm}/linen' for rm in bed_rooms_upgraded})
    ]
    adder = SceneAdder(scene, prefix='vlc-win')
    # Compact 6-section cylinder for tiny 1-2 cm window hinges, pulls & curtain rings (4x fewer verts, visually identical)
    adder.cyl = adder.asset(trimesh.creation.cylinder(radius=1.0, height=1.0, sections=6), smooth=True)

    class _CompactWindowFrame(LocalFrame):
        def rbox(self, u, v, z, size, mat, r=0.025, role='furniture', tilt=0.0):
            return self.box(u, v, z, size, mat, role)

    def _lc_compact_drapes(fr, r_w, wall_h, sill_h, win_h):
        z_rail = win_h + 0.16
        for is_hem, mat_name in ((True, 'bp2-hem'), (False, 'bp2-bedroom-drape')):
            cloth = fr.a.asset(_lc_compact_linen(-sill_h + 0.035, z_rail - 0.036, is_hem), smooth=True)
            for side in (-1, 1):
                fr.a.node(cloth, mat_name, (*fr.at(side * (r_w + 0.068), wall_h + 0.085), fr.z),
                          rot=(0, 0, fr.rot + (math.pi if side < 0 else 0)), floor=fr.floor,
                          role='curtain', owner=fr.owner)
        for side in (-1, 1):
            xc = side * (r_w + 0.068)
            for shift in np.linspace(-0.15, 0.15, 4):
                fr.box(xc + shift, wall_h + 0.085, z_rail - 0.029, (0.011, 0.011, 0.058), 'bp2-brass', 'curtain')
            tie = xc + side * 0.073
            fr.box(tie, wall_h + 0.085, 0.46, (0.196, 0.054, 0.052), 'bp2-hem', 'curtain')
            fr.box(tie, wall_h + 0.114, 0.46, (0.18, 0.008, 0.036), 'bp2-brass', 'curtain')

    upgraded_wins = []
    _orig_arch = bp2_win_mod._arch
    bp2_win_mod._arch = _lc_compact_arch
    try:
        for o in openings:
            w = walls[o['wall_id']]
            a_pt = np.array(w['a'], dtype=float) / 1000.0
            u = np.array(w['b'], dtype=float) / 1000.0 - a_pt
            u /= np.linalg.norm(u)
            radius, height = o['width'] / 2000.0, o['height'] / 1000.0
            centre = a_pt + u * (o['offset'] / 1000.0 + radius)
            level, sill, wall_half = o['floor'], o['sill'] / 1000.0, w['thickness'] / 2000.0
            rm = next((r for r in o['connects'] if r in spaces), None)
            n_left = np.array([-u[1], u[0]])
            in_plus = bool(rm and spaces[rm].contains(Point(*(centre + n_left * 0.4))))
            angle = math.atan2(u[1], u[0]) if in_plus else math.atan2(u[1], u[0]) + math.pi
            f = _CompactWindowFrame(adder, centre, angle, level * scene['floor_height'] + sill, level, o['id'])
            rise = min(0.67, radius * 0.89)
            spring = height - rise
            paint = next(
                (n['material'] for n in scene['nodes']
                 if n.get('owner') in o['connects'] and n.get('role') == 'wall-panel'
                 and str(n.get('material', '')).startswith('paint-')),
                'paint-cream',
            )
            mark = len(adder.nodes)
            bp2_win_surround(f, radius, rise, spring, wall_half, paint)
            bp2_win_hood(f, radius, height, wall_half)
            bp2_win_fanlight(f, radius, rise, spring)
            bp2_win_casements(f, radius, spring)
            _lc_compact_drapes(f, radius, wall_half, sill, height)
            # Wire room-specific themeable drape & hem materials onto the newly placed pleated curtains!
            for n in adder.nodes[mark:]:
                if n.get('role') != 'curtain':
                    continue
                if rm in BP2_THEME_ROOMS:
                    if n['material'] in ('bp2-bedroom-drape', 'hb-curtain'):
                        n['material'] = f'{rm}-curtain'
                    elif n['material'] == 'bp2-hem':
                        n['material'] = f'{rm}-accent'
                elif rm in BP2_BED_SCHEMES and n['material'] == 'bp2-hem':
                    n['material'] = BP2_BED_SCHEMES[rm].textile
            upgraded_wins.append(o['id'])
    finally:
        bp2_win_mod._arch = _orig_arch

    # 2. Expand Interior Themes from 3 to 7 curated sober-yet-rich modern palettes
    mats = scene['materials']
    all_palettes = {**_LC_EXTRA_PALETTES, **BP2_PALETTES}
    for key, (_title, *colors) in _LC_EXTRA_PALETTES.items():
        for i, (slot, color) in enumerate(zip(BP2_SLOTS, colors)):
            kind = {'plaster': 'render', 'wood': 'wood', 'ground': 'rug'}.get(slot, 'fabric')
            desc = {'kind': kind, 'color': color, 'roughness': 0.46 if kind == 'wood' else 0.93, 'seed': 611 + i}
            if kind == 'rug':
                desc.update(alt=colors[1], normal=0.46)
            if kind == 'render':
                desc.update(normal=0.12)
            mats[f'bp2-{key}-{slot}'] = desc

    # Create bedroom accent swap materials for all 3 new palettes too
    for key, hexes in _LC_EXTRA_BED_ACCENTS.items():
        for i, scheme in enumerate(BP2_BED_SCHEMES.values()):
            rgb_bytes = bytes.fromhex(hexes[i][1:])
            for base, weight in ((scheme.textile, 1.0), (scheme.cabinet, 0.83), (scheme.plaster, 0.29)):
                dest = f'{base}-{key}'
                tone = '#' + bytes(round(c * weight + 247 * (1.0 - weight)) for c in rgb_bytes).hex()
                mats[dest] = dict(mats[base], color=tone)

    # Set Villa Aurelia's initial room materials to the 'Curated Lake City Mix' (distinct sober palette per room!)
    for rid, pal_key in _LC_CURATED_ROOM_DEFAULTS.items():
        for slot in BP2_SLOTS:
            mats[f'{rid}-{slot}'] = mats[f'bp2-{pal_key}-{slot}'].copy()

    # Build ordered 7 full-city finishPresets + 5 customizable finishOptions groups
    theme_order = ['curated', 'jaisalmer', 'walnut', 'emerald', 'jade', 'indigo', 'rose']
    presets = [
        {
            'id': 'curated',
            'label': 'Curated Lake City Mix',
            'colors': ['#2d5849', '#c88c42', '#3e352f', '#1f5045', '#f1e7d5'],
        },
    ]
    for key in theme_order[1:]:
        title, *colors = all_palettes[key]
        presets.append({'id': key, 'label': title, 'colors': [colors[i] for i in (0, 3, 1, 2, 5)]})

    choices = []
    for rid, label in BP2_THEME_ROOMS.items():
        prefix = f'{rid}-'
        cur_pal = _LC_CURATED_ROOM_DEFAULTS[rid]
        cur_deep = all_palettes[cur_pal][1]
        opts = [{
            'id': 'curated',
            'label': f'Curated ({all_palettes[cur_pal][0]})',
            'color': cur_deep,
            'materialMap': {prefix + slot: f'bp2-{cur_pal}-{slot}' for slot in BP2_SLOTS},
        }]
        for key in theme_order[1:]:
            title, deep, *_ = all_palettes[key]
            opts.append({
                'id': key,
                'label': title,
                'color': deep,
                'materialMap': {prefix + slot: f'bp2-{key}-{slot}' for slot in BP2_SLOTS},
            })
        choices.append({'id': rid, 'label': label, 'default': 'curated', 'options': opts})

    # Bedrooms group (default = 4 distinct Tirumala-12 room schemes: Sage, Clay, Lagoon, Marigold)
    bed_opts = []
    for key in theme_order:
        if key == 'curated':
            swaps = {}
            for scheme in BP2_BED_SCHEMES.values():
                for base in (scheme.textile, scheme.cabinet, scheme.plaster):
                    swaps[base] = base
            bed_opts.append({'id': 'curated', 'label': '4 Distinct Room Colours', 'color': '#73957d', 'materialMap': swaps})
        else:
            title, deep, *_ = all_palettes[key]
            swaps = {}
            for scheme in BP2_BED_SCHEMES.values():
                for base in (scheme.textile, scheme.cabinet, scheme.plaster):
                    swaps[base] = base if key == 'jade' else f'{base}-{key}'
            bed_opts.append({'id': key, 'label': title, 'color': deep, 'materialMap': swaps})
    choices.append({'id': 'bedrooms', 'label': 'Bedroom accents', 'default': 'curated', 'options': bed_opts})

    # Dedicated Lake City Villas group (live-synced to Villa Cristallo + all 6 estate bungalows via LakeCityController!)
    villa_opts = [{'id': 'curated', 'label': 'Varied per bungalow', 'color': '#c88c42', 'materialMap': {}}]
    for key in theme_order[1:]:
        title, deep, *_ = all_palettes[key]
        villa_opts.append({'id': key, 'label': title, 'color': deep, 'materialMap': {}})
    choices.append({'id': 'villas', 'label': 'Lake City bungalows', 'default': 'curated', 'options': villa_opts})

    scene['finishPresets'] = presets
    scene['finishOptions'] = choices
    return {
        'royalSideRearWindows': upgraded_wins,
        'themes': [p['label'] for p in presets],
    }


def build_data():
    """Build complete validated project, building, review, report, and scene for Bungalow Lake City."""
    import scripts.bungalow_part_2_windows as bp2_win_mod

    _orig_arch = bp2_win_mod._arch
    _orig_linen = bp2_win_mod._linen
    bp2_win_mod._arch = _lc_compact_arch
    bp2_win_mod._linen = _lc_compact_linen
    try:
        p, intent, b, review, report, scene, facade_stats, veranda_stats, upgrade_stats = build_bp2_data()
    finally:
        bp2_win_mod._arch = _orig_arch
        bp2_win_mod._linen = _orig_linen

    # Retitle cleanly & remove parkedCar from project brief/customPlan.
    p = copy.deepcopy(p)
    p['brief']['title'] = TITLE
    p['brief']['parking'] = False
    p['customPlan'].pop('parkedCar', None)

    # Derive canonical planHash via fuse(p) so starter, intent, building, scene, report, review & catalog agree.
    intent = fuse(copy.deepcopy(p))
    plan_hash = intent['planHash']

    b = copy.deepcopy(b)
    b['brief']['title'] = TITLE
    b['brief']['parking'] = False
    b['planHash'] = plan_hash

    review = copy.deepcopy(review)
    review['planHash'] = plan_hash
    report = copy.deepcopy(report)
    report['planHash'] = plan_hash

    scene = copy.deepcopy(scene)
    scene['planHash'] = plan_hash
    scene['context'] = {'style': 'lake-city'}
    # Opt-in photometric calibration strictly for Bungalow Lake City (physical sun-to-sky ratios + gentler AgX punch).
    scene['presentation'] = {
        'exterior': {'contrast': 1.02, 'punch': 0.28},
        'lighting': {
            'day':      {'sun': 4.8, 'env': 0.52, 'bounce': 0.48, 'exposure': 1.04, 'punch': 0.28, 'bloom': 0.16},
            'golden':   {'sun': 3.1, 'env': 0.56, 'bounce': 0.38, 'exposure': 1.02, 'punch': 0.30, 'bloom': 0.26},
            'overcast': {'sun': 0.65, 'env': 0.72, 'bounce': 0.62, 'exposure': 1.02, 'punch': 0.20, 'bloom': 0.14},
            'sunset':   {'sun': 2.0, 'env': 0.78, 'bounce': 0.34, 'exposure': 1.08, 'punch': 0.34, 'bloom': 0.38},
        },
    }
    # Remove Bungalow Part 2's colony-street/car/cricket live hook so ONLY LakeCityController activates!
    scene.pop('bungalowInteractive', None)

    strip_stats = _strip_hero_barriers_and_car(scene, b)
    hero_garden_stats = _add_car_free_hero_garden_upgrades(scene)
    lc_interior_stats = _apply_lake_city_interiors_and_themes(scene, b)
    hero_opt_stats = _optimize_lake_city_hero_assets(scene)

    city_spec = build_lake_city_spec()
    city_check = validate_lake_city_spec(city_spec)
    if not city_check['ok']:
        raise RuntimeError('Lake city layout validation failed:\n  - ' + '\n  - '.join(city_check['errors']))
    city_spec['assetsBase'] = 'assets'
    city_spec['showcaseVillas'] = build_showcase_villas_pack()
    scene['lakeCityWorld'] = city_spec

    # Update walk arrival & hero exterior cameras for sweeping lakefront framing.
    scene['entry'] = [2.63, -1.60, 1.6]
    if 'walk' in scene and 'arrival' in scene['walk']:
        scene['walk']['arrival'] = {'position': [2.63, -15.6, GROUND_Z], 'yaw_deg': 0}

    scene['cameras'].update({
        'hero': {'position': [-72.0, -142.0, 34.0], 'target': [0.0, -38.0, 1.5], 'fov': 48},
        'front': {'position': [6.8, -16.8, 2.35], 'target': [7.4, 2.0, 2.85], 'fov': 55},
        'aerial_city': {'position': [-175.0, -238.0, 118.0], 'target': [8.0, -44.0, 0.0], 'fov': 48},
        'kawaguchiko': {'position': [36.0, -25.5, 1.85], 'target': [16.0, -260.0, 44.0], 'fov': 48},
    })

    return p, intent, b, review, report, scene, {
        'facade': facade_stats,
        'veranda': veranda_stats,
        'upgrades': upgrade_stats,
        'stripped': strip_stats,
        'hero_garden': hero_garden_stats,
        'lc_interiors': lc_interior_stats,
        'hero_optimization': hero_opt_stats,
        'city_counts': city_check['counts'],
    }


def _write_specifications_and_guide(dest: Path, b: dict, stats: dict) -> dict:
    city = stats['city_counts']
    rooms = []
    for r in b['spaces']:
        x0, y0, x1, y1 = Polygon(r['clear']).bounds
        rooms.append({
            'id': r['id'],
            'name': r['name'],
            'floor': r['floor'],
            'kind': r['kind'],
            'widthM': round((x1 - x0) / 1000, 3),
            'depthM': round((y1 - y0) / 1000, 3),
            'areaM2': r['area_m2'],
        })

    spec = {
        'title': TITLE,
        'subtitle': STYLE_LABEL,
        'basedOnSample': 'bungalow-part-2',
        'planHash': b['planHash'],
        'carFree': True,
        'hasAsphaltRoads': False,
        'heroPlotFt': [100, 130],
        'cityCounts': city,
        'featuredShowcaseVillas': [
            'Bungalow Part 2 (Heritage G+1 Verandah Bungalow & Compound Estate)',
            'The Grand 40×60 Limestone Villa (40×60 ft · G+1 · Ivory Limestone & Teak Villa)',
            'Villa Azure Coastal (50×80 ft · G+1 · Mediterranean White & Cobalt Courtyard Pool Villa)',
            'Villa Aurelia (40×50 ft · G+2 · Luxury 4-Sided Garden Villa)',
        ],
        'interiorThemes': stats['lc_interiors']['themes'],
        'royalSideRearWindows': stats['lc_interiors']['royalSideRearWindows'],
        'interactiveControls': {
            'V': 'Stroll realistic avatar (Nathan) across open gardens, bridges, alleys & forest',
            'G': 'Ride realistic pearl-ivory Honda Activa scooter (2-bone IK & lean physics)',
            'E': 'Mount/dismount Activa anywhere or Sit Anywhere on benches, jhoolas & swings',
            'C': 'Toggle first-person handlebar view while riding Activa',
            'B': 'Calm boat glide across all connected lakes & Fiume Aare channels (Rowboat / Riva Launch)',
            'T': 'Ride outer-rim Sakura Scenic Village Tram beneath cherry-blossom tunnel',
            'R': 'Toggle live Monsoon / Alpine Rain Ambience with wet glossy hex pavers & mist',
            'N': 'Toggle Aurora Borealis (Norway / Iceland Northern Lights reflected across every lake)',
        },
        'rooms': rooms,
    }
    (dest / 'specifications.json').write_text(json.dumps(spec, indent=2) + '\n', encoding='utf-8')

    lines = [
        f'# {TITLE} — {STYLE_LABEL}',
        '',
        '100% car-free · zero asphalt roads · open center-row gardens + authentic own-boundary outside & lakefront estates · mirror lake & 9 ponds',
        '',
        DESCRIPTION,
        '',
        '## Masterplan Highlights',
        '',
        f"- **Total Homes:** {city['totalHomesWithHero']} curated residences exclusively built from the 4 approved flagship designs (*Bungalow Part 2*, *The Grand 40×60 Limestone Villa*, *Villa Azure Coastal*, and *Villa Aurelia*) plus enterable BP2 *Villa Cristallo* at Pebble Cove",
        f"- **Interior Themes (Live Switchable):** {', '.join(stats['lc_interiors']['themes'])} (full-city presets + per-room Drawing, Office, Family Lounge, Bedrooms & Lake City Bungalows customization)",
        f"- **Organized Boundary Plan:** {city['openBoundaryVillas']} + Hero zero-boundary open-garden center-row bungalows (maintaining the cozy lake heart) & {city['ownBoundaryVillas']} outside-row and new lakeside estates preserving each house's own authentic compound boundary wall, piers, cap lamps, wall planters, and wide-open walk-in entrances",
        f"- **Water Bodies:** 4 Grand Mirror Lakes (*Lago Sereno*, *Lago Thun*, *Lago Brienz · Bhojtal* & *Surya Sarovar* sharing real-time planar mirror reflections) + {city['aareRivers']} flowing glacial milky-turquoise *Fiume Aare* river channels + {city['majorPonds']} major landscaped ponds (incl. Interlaken swimming Koi & waterfall pond) + {city['pocketPonds']} shared pocket garden ponds + {city['canals']} canals + {city['rills']} trickling stone rills",
        f"- **Royal Indian & Swiss Alpine Heritage:** *Raj Niwas* floating Udaipur Makrana-marble lake palace (cusped arches, *chhatris*, curved *Bangladar* poolside pavilion w/ turquoise court & royal boat), *Surya Mahal* Leela-inspired Jaisalmer sandstone court (black-and-white marble chevron reflecting pool, 4 *deepstambh* oil-lamp pillars, carved white-marble *Hathi* elephant fountain & golden *Sheesh Mahal* wall), 2 *Bhojtal* Bhopal stepped royal *ghats*, Swiss covered wooden *Kapellbrücke* footbridge & 4 Bernese Oberland chalets, Lugano boating jetty & 6 spring tulip beds, and Interlaken granite *Tōrō* lantern",
        f"- **Connected Pathways:** {city['paths']} car-free walkways across 4 tiers, {city['bridges']} arched footbridges, {city['piers']} cantilevered teak piers",
        f"- **Landmarks & Districts:** *Via del Tramonto* sunset lantern alley, *Scalinata Azzurra* grand lake descent, *Terrazza Infinito* panoramic infinity pool, *Borgo Pietra* Alberobello artisan quarter, *Viale Verde* overarching neem tree tunnel, cloud-pruned olive sculpture lawn, *Glass Limonaia* orangery, *Swiss Cottage Rose Garden*, *Sentiero di Bambù* bamboo grove, *Collina dei Fiori* Hokkaido terraced flower hills, and outer-rim *Sakura Lakeside Halt* scenic tramway",
        '',
        '## Interactive Controls',
        '',
        '| Key / Button | Action |',
        '|---|---|',
        '| **V** | Stroll realistic V5 skinned avatar (*Nathan*) freely across open gardens, bridges & interiors |',
        '| **G** (or **E** by scooter) | Ride realistic drivable & parkable *Activa* scooter (2-bone handlebar IK, corner banking, `[C]` first-person view) |',
        '| **E** | Sit Anywhere (veranda jhoola, lakeside benches, cafés, amphitheatre, forest swing) or park/mount Activa |',
        '| **B** | Calm Boat Glide on *Lago Sereno* (Wooden Rowboat or glossy Mahogany *Riva* launch) |',
        '| **T** | Ride the outer-rim electric vintage mint *Sakura Tram* |',
        '| **R** | Live Monsoon / Alpine Rain Ambience (wet glossy mirror hex pavers, puddles, rain streaks & valley mist) |',
        '| **N** | Toggle **Aurora Borealis** Northern Lights mode (Norway / Iceland multi-curtain GLSL sky reflected across lakes) |',
        '',
        '## Masterplan Sheet',
        '',
        'Vector city masterplan saved at `sheets/M-001.svg`.',
        '',
        '## Hero Bungalow (Villa Aurelia) Rooms',
        '',
        '| Floor | Space | Clear width × depth (m) | Area (m²) |',
        '|---|---|---|---|',
    ]
    for r in rooms:
        lines.append(
            f"| {FLOOR_LABELS[min(r['floor'], 2)]} | {r['name']} | {r['widthM']:.3f} × {r['depthM']:.3f} | {r['areaM2']:.2f} |"
        )
    lines += [
        '',
        'Preliminary visual and planning proposal: not structural, regulatory, horticultural or MEP advice.',
        '',
        'Plan hash: ' + b['planHash'],
    ]
    (dest / 'DESIGN_GUIDE.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    return spec


def main():
    p, intent, b, review, report, scene, stats = build_data()
    dest = ROOT / 'examples/gallery' / SLUG
    dest.mkdir(parents=True, exist_ok=True)
    (ROOT / 'examples/gallery/briefs' / f'{SLUG}.json').write_text(json.dumps(p, indent=2) + '\n', encoding='utf-8')

    sheets = make_sheets(b, scene, report)
    code = kernel_hash()
    versions = runtime_versions()
    bid = sha({'input': p, 'code': code, 'runtime': versions})[:24]

    with tempfile.TemporaryDirectory(prefix='ff-lake-city-') as tmp:
        temp = Path(tmp)
        checks = {}
        sheet_index = [
            {'id': s['id'], 'title': s['title'], 'scale': s['scale'], 'planHash': b.get('planHash')}
            for s in sheets
        ] + [
            {'id': 'M-001', 'title': 'Villa Lago · Car-Free Lake City Masterplan', 'scale': '1:1000', 'planHash': b.get('planHash')}
        ]
        files = {
            'project.floorforge.json': canonical({'schema': 'floorforge.project/0.4', **p}),
            'intent.json': canonical(intent),
            'building.json': canonical(b),
            'scene.json': canonical(scene),
            'report.json': canonical(report),
            'review.json': canonical(review),
            'sheets.json': canonical(sheet_index),
        }
        for sheet in sheets:
            files['sheets/' + sheet['id'] + '.svg'] = svg_sheet(sheet, b).encode('utf8')
        files['sheets/M-001.svg'] = masterplan_svg(scene['lakeCityWorld']).encode('utf8')
        files['drawings.pdf'] = pdf_sheets(sheets, b, report)
        files['model.glb'] = glb_bytes(scene)
        reimport = trimesh.load(io.BytesIO(files['model.glb']), file_type='glb', force='scene')
        count = len(reimport.graph.nodes_geometry)
        if count != len(scene['nodes']):
            raise RuntimeError(f'GLB node count mismatch: {count} != {len(scene["nodes"])}')
        checks['glb'] = {
            'status': 'trimesh_reimport_pass', 'node_count': count,
            'geometries': len(reimport.geometry), 'units': 'm', 'up': 'Y',
        }
        checks['dxf'] = dxf_export(b, scene, temp / 'floorplans.dxf')
        files['floorplans.dxf'] = (temp / 'floorplans.dxf').read_bytes()
        files['model.ifc'], checks['ifc'] = export_ifc(b, scene)
        checks['exterior'] = exterior_review(b)
        checks['lake_city'] = validate_lake_city_spec(scene['lakeCityWorld'])
        files['export-checks.json'] = canonical(checks)
        html_page = preview_html(scene, b, svg_sheet(sheets[0], b)).replace('Heritage Bungalow', STYLE_LABEL)
        files['preview.html'] = html_page.encode('utf8')
        files['REVIEW_BEFORE_USE.txt'] = (
            BANNER + '\n\nNo regulatory or structural approval.\nIFC independently unverified.\n'
            'Renders are preliminary raster studies.\n\n' + report['cost']['basis']
        ).encode('utf8')

        for name, data in files.items():
            out_path = dest / name
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_bytes(data)

    _write_specifications_and_guide(dest, b, stats)
    for extra_name in ('specifications.json', 'DESIGN_GUIDE.md'):
        files[extra_name] = (dest / extra_name).read_bytes()

    manifest = {
        'planHash': b.get('planHash'),
        'draftRevision': b.get('draftRevision', 0),
        'version': __version__,
        'build_id': bid,
        'kernel_sha256': code,
        'runtime': versions,
        'input_sha256': sha(p),
        'stages': [],
        'checks': checks,
        'files': {k: hashlib.sha256(v).hexdigest() for k, v in sorted(files.items())},
        'banner': BANNER,
    }
    manifest_bytes = canonical(manifest)
    (dest / 'manifest.json').write_bytes(manifest_bytes)
    zip_files = dict(files)
    zip_files['manifest.json'] = manifest_bytes
    (dest / 'FloorForge-export.zip').write_bytes(deterministic_zip(zip_files))

    # Append-only registration in examples/gallery/catalog.json preserving all prior entries in exact order.
    catalog_path = ROOT / 'examples/gallery/catalog.json'
    # Position-stable: a rebuild keeps this sample's slot, so samples appended later (e.g. dream-lake-city) stay after it.
    catalog = json.loads(catalog_path.read_text(encoding='utf-8'))
    slot = next((i for i, s in enumerate(catalog) if s['id'] == SLUG), len(catalog))
    items = [s for s in catalog if s['id'] != SLUG]
    v = b['brief']
    items.insert(slot, dict(
        id=SLUG,
        title=TITLE,
        description=DESCRIPTION,
        style=STYLE_LABEL,
        directory=f'gallery/{SLUG}',
        basedOnSample='bungalow-part-2',
        bedrooms=v['bedrooms'],
        storeys=b['storeys'],
        widthFt=100,
        depthFt=130,
        roofAccess=bool(b.get('rooftop')),
        planHash=b['planHash'],
        hasSpecifications=True,
    ))
    catalog_path.write_text(json.dumps(items, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({
        'path': str(dest),
        'planHash': b['planHash'],
        'nodes': len(scene['nodes']),
        'lights': len(scene['lights']),
        'vegetation': len(scene['vegetation']),
        'stripped': stats['stripped'],
        'hero_garden': stats['hero_garden'],
        'city_counts': stats['city_counts'],
    }, indent=2))


if __name__ == '__main__':
    if sys.argv[1:] == ['--check']:
        _, _, b, review, _, scene, stats = build_data()
        print(json.dumps({
            'ok': True,
            'planHash': b['planHash'],
            'review': review.get('status'),
            'nodes': len(scene['nodes']),
            'lights': len(scene['lights']),
            'stripped': stats['stripped'],
            'hero_garden': stats['hero_garden'],
            'city_counts': stats['city_counts'],
        }, indent=2))
    else:
        main()
