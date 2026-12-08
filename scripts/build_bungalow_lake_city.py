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
from floorforge.lake_city_layout import (
    GROUND_Z,
    build_lake_city_spec,
    masterplan_svg,
    validate_lake_city_spec,
)
from floorforge.model import canonical, sha
from floorforge.pipeline import deterministic_zip, kernel_hash, preview_html, runtime_versions
from floorforge.scene import glb_bytes
from scripts.build_bungalow_part_2 import SceneAdder, build_data as build_bp2_data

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

    for n in scene['nodes']:
        owner = n.get('owner') or ''
        role = n.get('role') or ''
        mat = n.get('material') or ''
        nid = n.get('id') or ''
        if (
            role in ('vehicle', 'gate', 'terrain')
            or owner in _STRIP_OWNERS
            or owner.startswith('heritage-pillar-')
            or mat in _STRIP_MATS
            or nid.startswith('heritage-boundary-')
        ):
            removed_ids.add(nid)
            continue
        kept_nodes.append(n)

    scene['nodes'] = kept_nodes
    scene['gate_model'] = []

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

    return {'nodes_before': before_nodes, 'nodes_removed': len(removed_ids), 'nodes_after': len(kept_nodes)}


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

    # Seamless open south hex-paver extension strips reaching the Grand Lakefront Promenade edge (y=-16.4).
    adder.rect((-5.20, -16.80, g - 0.015, -1.40, -13.40, g + 0.034), 'hb-hex',
               floor=-1, role='court', name='vlc-west-apron-link', owner='vlc-hero-site')
    adder.rect((-1.40, -16.80, g - 0.012, -1.12, -13.40, g + 0.037), 'hb-hex-yellow',
               floor=-1, role='court', name='vlc-west-apron-band', owner='vlc-hero-site')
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


def build_data():
    """Build complete validated project, building, review, report, and scene for Bungalow Lake City."""
    p, intent, b, review, report, scene, facade_stats, veranda_stats, upgrade_stats = build_bp2_data()

    # Retitle cleanly & remove parkedCar from project brief/customPlan.
    p = copy.deepcopy(p)
    p['brief']['title'] = TITLE
    p['brief']['parking'] = False
    p['customPlan'].pop('parkedCar', None)

    b = copy.deepcopy(b)
    b['brief']['title'] = TITLE
    b['brief']['parking'] = False
    b['planHash'] = sha({'slug': SLUG, 'bp2': b['planHash'], 'carFree': True, 'openBoundary': True})

    scene = copy.deepcopy(scene)
    scene['planHash'] = b['planHash']
    scene['context'] = {'style': 'lake-city'}
    # Remove Bungalow Part 2's colony-street/car/cricket live hook so ONLY LakeCityController activates!
    scene.pop('bungalowInteractive', None)

    strip_stats = _strip_hero_barriers_and_car(scene, b)
    hero_garden_stats = _add_car_free_hero_garden_upgrades(scene)

    city_spec = build_lake_city_spec()
    city_check = validate_lake_city_spec(city_spec)
    if not city_check['ok']:
        raise RuntimeError('Lake city layout validation failed:\n  - ' + '\n  - '.join(city_check['errors']))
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
        '100% car-free · zero asphalt roads · open-boundary connected bungalow gardens · mirror lake & 9 ponds',
        '',
        DESCRIPTION,
        '',
        '## Masterplan Highlights',
        '',
        f"- **Total Homes:** {city['totalHomesWithHero']} bungalows (1 fully enterable flagship *Villa Aurelia* + {city['villas']} cohesive exterior villas across 6 archetypes)",
        f"- **Boundary Spectrum:** {city['openBoundaryVillas']} zero-boundary open-meadow villas (no outside walls!), {city['livingHedgeVillas']} + hero soft low living-hedge villas with gateless openings, and {city['terraceCurbVillas']} hillside low dry-stone retaining terraces",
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
    items = [s for s in json.loads(catalog_path.read_text(encoding='utf-8')) if s['id'] != SLUG]
    v = b['brief']
    items.append(dict(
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
