"""Nostalgic 1990s heritage finishing pass for Bungalow Part 2 exterior, gardens, rear stairs & terrace.

Adds:
  1. Villa Tirumala Raj Niwas Makrana-marble & pietra-dura lotus inlay verandah tile court right beside
     the west shade mango tree & open NW verandah colonnade (with circular limestone tree collar,
     shaded teak garden bench, travertine chai table, and ceramic planters).
  2. Refined honed-limestone & warm-ivory plastered cheek walls, stone coping, flush ground landing pads,
     and Tulsi stepping-stone path for all three rear staircases.
  3. Crisp slim honed-limestone curb edging framing the aligned rich terracotta-red hex walkways & driveway.
  4. Curated nostalgic terracotta, celadon-sage, cobalt-ceramic, and matte-ivory planters across the
     front verandah frontage, outer garden, back verandah, rear garden, and open upper terraces.
"""
from __future__ import annotations

import math

import trimesh
from shapely.affinity import scale
from shapely.geometry import Point, Polygon, box

from floorforge.scene_kit import extrude
from floorforge.tirumala_12_paving import _lotus_tile


def _install_garden_materials(scene: dict) -> None:
    mats = scene['materials']
    mats.update({
        # Richer, warmer nostalgic 1990s brick-terracotta hex paving (replaces faded brown-pink + yellow bands).
        'hb-hex': {
            'color': '#9b3d2f', 'alt': '#7e2f24', 'roughness': 0.74,
            'kind': 'hexpaver', 'tile_m': [0.92, 0.797], 'seed': 11,
        },
        # Refined exterior honed limestone treads & subtle risers (replaces jarring mustard blocks on outside steps).
        'bp2-ext-step-0': {'color': '#ded8cc', 'alt': '#cfc8ba', 'roughness': 0.50, 'texture': 'stone', 'kind': 'stone', 'seed': 201},
        'bp2-ext-step-1': {'color': '#d5cfc2', 'alt': '#c6bfb1', 'roughness': 0.52, 'texture': 'stone', 'kind': 'stone', 'seed': 202},
        'bp2-ext-step-2': {'color': '#ccc5b7', 'alt': '#bdb5a6', 'roughness': 0.54, 'texture': 'stone', 'kind': 'stone', 'seed': 203},
        'bp2-ext-step-recess': {'color': '#8c857a', 'roughness': 0.74, 'texture': 'stone', 'kind': 'stone', 'seed': 204},
        # Villa Tirumala Makrana white marble & limestone trim for the west shade-tree lotus verandah court.
        't12-makrana': {
            'kind': 'marble', 'color': '#e2dacb', 'alt': '#cdc4b1',
            'roughness': 0.40, 'normal': 0.14, 'clearcoat': 0.10, 'seed': 99104,
        },
        't12-limestone': {
            'kind': 'stone', 'color': '#d6cec0', 'alt': '#c5bcb0',
            'roughness': 0.58, 'seed': 99109,
        },
        # Handcrafted nostalgic pot glazes & terracotta finishes (muted, warm, photorealistic).
        'bp2-pot-terracotta': {'color': '#b86344', 'alt': '#9e5135', 'roughness': 0.68, 'texture': 'plaster', 'kind': 'render', 'seed': 301},
        'bp2-pot-celadon': {'color': '#6d8876', 'roughness': 0.30, 'clearcoat': 0.36},
        'bp2-pot-cobalt': {'color': '#34557c', 'roughness': 0.28, 'clearcoat': 0.40},
        'bp2-pot-ochre': {'color': '#c79b5c', 'roughness': 0.38, 'clearcoat': 0.22},
        'bp2-pot-ivory': {'color': '#ebe5da', 'roughness': 0.56, 'texture': 'plaster', 'kind': 'render', 'seed': 304},
    })


def _add_ceramic_urn(adder, x: float, y: float, z: float, radius: float, height: float,
                     mat: str, species: str, plant_scale: float, floor: int = 0,
                     owner: str = 'bp2-garden/pots', style: str = 'urn') -> None:
    """Turned nostalgic ceramic/terracotta garden urn with sculpted rim, soil disc, and botanical plant."""
    r, h = radius, height
    if style == 'belly':
        profile = [
            (0.0, 0.0), (r * 0.64, 0.0), (r * 0.88, h * 0.24),
            (r * 1.04, h * 0.56), (r * 0.94, h * 0.84), (r * 0.84, h * 0.93),
            (r * 0.96, h), (r * 0.82, h), (r * 0.78, h * 0.88), (0.0, h * 0.88),
        ]
    elif style == 'tapered':
        profile = [
            (0.0, 0.0), (r * 0.66, 0.0), (r * 0.86, h * 0.45),
            (r * 0.98, h * 0.88), (r * 1.06, h * 0.96), (r * 1.04, h),
            (r * 0.88, h), (r * 0.84, h * 0.90), (0.0, h * 0.90),
        ]
    else:
        profile = [
            (0.0, 0.0), (r * 0.72, 0.0), (r * 0.78, h * 0.12),
            (r * 0.96, h * 0.42), (r * 1.02, h * 0.74), (r * 0.94, h * 0.91),
            (r * 1.03, h * 0.97), (r * 0.98, h), (r * 0.84, h), (r * 0.80, h * 0.89), (0.0, h * 0.89),
        ]
    adder.lathe((x, y, z), profile, mat, floor=floor, role='planter', sections=24, owner=owner)
    adder.cylinder((x, y, z + h - 0.045), r * 0.80, 0.032, 'soil', floor, 'landscape', owner=owner)
    adder.plant(x, y, z + h - 0.032, species, scale=plant_scale, floor=floor)


def _build_tirumala_tree_verandah_court(adder, scene: dict, local_frame_cls, veranda_bench_fn) -> dict:
    """Build the shaded Villa Tirumala Raj Niwas lotus-inlay Makrana marble patio court
    under the big mango tree directly adjacent to the west verandah and red hex driveway."""
    g = -0.60
    z_top = -0.548
    curb_top = -0.540
    # Court spans cleanly from driveway north edge (y=3.90) to trimmed west-lawn edge (y=7.10),
    # and flush with site-drive's west curb outer face (x=-5.518) right up against the west verandah plinth (x=-0.02).
    x0, x1 = -5.518, -0.02
    y0, y1 = 3.90, 7.10
    curb = 0.10
    owner = 'bp2-tirumala-court'

    # 1. Perimeter honed limestone border frame (raised 8 mm cleanly framing the marble court).
    outer_box = box(x0, y0, x1, y1)
    inner_box = box(x0 + curb, y0 + curb, x1 - curb, y1 - curb)
    # Trim a clean quarter-circle recess around the mango tree trunk at (-5.69, 6.90) so roots stay natural!
    tree_cut = Point(-5.69, 6.90).buffer(0.76, quad_segs=20)
    court_outer = outer_box.difference(tree_cut)
    court_inner = inner_box.difference(tree_cut.buffer(curb, quad_segs=20))
    border_ring = court_outer.difference(court_inner)

    adder.poly_mesh(court_inner, g - 0.015, z_top, 't12-makrana', floor=-1, role='court',
                    name='bp2-tirumala-marble-court', owner=owner)
    adder.poly_mesh(border_ring, g - 0.015, curb_top, 't12-limestone', floor=-1, role='edging',
                    name='bp2-tirumala-court-curb', owner=owner)

    # Circular honed-limestone tree-well ring around the mango tree trunk (-5.69, 6.90).
    tree_ring = Point(-5.69, 6.90).buffer(0.76, quad_segs=24).difference(
        Point(-5.69, 6.90).buffer(0.62, quad_segs=24)
    )
    adder.poly_mesh(tree_ring, g - 0.015, g + 0.14, 't12-limestone', floor=-1, role='edging',
                    name='bp2-mango-tree-collar', owner=owner)

    # 2. Authentic Villa Tirumala Raj Niwas Pietra-Dura Lotus Marble Inlay Tiles (3 rows x 5 cols = 15 tiles).
    pitch = 0.80
    tile_centres = [
        (-4.35 + col * pitch, 4.70 + row * pitch)
        for row in range(3)
        for col in range(5)
        if Point(-4.35 + col * pitch, 4.70 + row * pitch).distance(Point(-5.69, 6.90)) > 1.25
    ]
    lotus_layers = _lotus_tile()
    for layer, (colour, shape) in lotus_layers.items():
        key = 't12-lotus-' + layer
        scene['materials'][key] = {'color': colour, 'roughness': 0.38}
        stone = scale(shape, pitch / 512.0, pitch / 512.0, origin=(0, 0))
        asset = adder.asset(extrude(stone, 0.0, 0.0018), f'bp2-{key}')
        for cx, cy in tile_centres:
            adder.node(asset, key, (cx, cy, z_top), floor=-1, role='detail', owner=f'{owner}/lotus')

    # 3. Cozy 1990s shade-tree tea corner: slatted-teak bench + small round travertine chai table!
    # Bench faces East-South-East overlooking the lotus tiles, verandah & rose garden (clear of driveway & west lawn).
    veranda_bench_fn(adder, (-4.18, 6.32), rot=-math.pi * 0.12, floor=-1, owner=f'{owner}/bench')
    # Shift the freshly created bench nodes down to z_top (veranda_bench_fn builds at z=0.012 by default).
    for n in adder.nodes:
        if n.get('owner') == f'{owner}/bench':
            n['position'][2] += (z_top - 0.012)
    # Small round travertine & teak chai table beside the bench.
    tx, ty = -3.05, 6.38
    adder.cylinder((tx, ty, z_top + 0.42), 0.28, 0.026, 'bp2-travertine', -1, 'detail', owner=f'{owner}/chai-table')
    adder.cylinder((tx, ty, z_top + 0.402), 0.26, 0.016, 'bp2-teak', -1, 'detail', owner=f'{owner}/chai-table')
    adder.cylinder((tx, ty, z_top + 0.14), 0.19, 0.018, 'bp2-teak', -1, 'detail', owner=f'{owner}/chai-table')
    for i in range(4):
        ang = i * math.pi / 2.0 + math.pi / 4.0
        lx, ly = tx + math.cos(ang) * 0.18, ty + math.sin(ang) * 0.18
        adder.cylinder((lx, ly, z_top + 0.205), 0.018, 0.41, 'bp2-teak', -1, 'detail', owner=f'{owner}/chai-table')

    # 4. Crisp stepping-stone transition from lotus court north edge (y=7.10) into the west lawn & swing!
    north_step_holes = []
    for idx, sy in enumerate((7.55, 8.20, 8.85)):
        adder.rect((-2.65, sy - 0.20, g - 0.01, -1.65, sy + 0.20, g + 0.038),
                   't12-limestone', -1, 'court', name=f'bp2-west-stepstone-{idx}', owner=owner)
        north_step_holes.append([
            [-2.72, sy - 0.26], [-1.58, sy - 0.26], [-1.58, sy + 0.26], [-2.72, sy + 0.26],
        ])

    # 5. Organic honed-stone stepping path across the flowing grass meadow between the red hex end (y=-1.42)
    #    and the Villa Tirumala lotus inlay court (y=3.90), plus lush garden flowers & low bronze path lanterns!
    meadow_steps = [
        (-1.45, -0.58),
        (-1.62, 0.54),
        (-1.82, 1.66),
        (-2.05, 2.78),
    ]
    meadow_holes = []
    for idx, (sx, sy) in enumerate(meadow_steps):
        # Chamfered natural stone slab (1.02 m x 0.48 m) seated flush in the flowing grass
        adder.rect((sx - 0.50, sy - 0.23, g - 0.012, sx + 0.50, sy + 0.23, g + 0.038),
                   'bp2-veranda-stone', -1, 'court', name=f'bp2-meadow-step-{idx}', owner=owner)
        meadow_holes.append([
            [sx - 0.56, sy - 0.29], [sx + 0.56, sy - 0.29], [sx + 0.56, sy + 0.29], [sx - 0.56, sy + 0.29],
        ])

    # Register exact stepping-stone cutouts in scene['lawns'] & boost flowing grass lushness!
    for lawn in scene.get('lawns', []):
        if lawn.get('id') == 'west-veranda-lawn':
            lawn.setdefault('holes', []).extend(meadow_holes)
            lawn['heightScale'] = 1.18
        elif lawn.get('id') == 'west-lawn':
            lawn.setdefault('holes', []).extend(north_step_holes)
            lawn['heightScale'] = 1.12
        elif lawn.get('id') in ('front-lawn', 'rear-lawn'):
            lawn['heightScale'] = 1.08

    # Natural ornamental flower tufts & soft garden greenery along west wall and beside verandah plinth
    meadow_flora = [
        (-5.32, -0.70, 'flower_clump', 0.82),
        (-5.42, 0.35, 'rose_bush', 0.80),
        (-5.30, 1.40, 'flower_clump', 0.85),
        (-5.40, 2.55, 'bougainvillea', 0.78),
        (-5.25, 3.45, 'flower_clump', 0.78),
        (-0.55, 0.10, 'flower_clump', 0.68),
        (-0.52, 1.78, 'rose_bush', 0.68),
        (-0.55, 3.25, 'flower_clump', 0.72),
    ]
    for fx, fy, sp, fsc in meadow_flora:
        adder.plant(fx, fy, g + 0.005, sp, scale=fsc, floor=-1)

    # Subtle heritage bronze garden bollard lanterns illuminating the flowing grass & lotus court at dusk!
    for lidx, (lx, ly) in enumerate(((-0.72, -0.58), (-0.72, 2.60), (-4.90, 3.62))):
        l_own = f'{owner}/lantern-{lidx}'
        adder.cylinder((lx, ly, g + 0.04), 0.075, 0.08, 'bp2-window-bronze', -1, 'fixture', owner=l_own)
        adder.cylinder((lx, ly, g + 0.30), 0.036, 0.44, 'bp2-window-bronze', -1, 'fixture', owner=l_own)
        adder.cylinder((lx, ly, g + 0.56), 0.056, 0.12, 'bp2-warm-light', -1, 'fixture', owner=l_own)
        adder.cylinder((lx, ly, g + 0.635), 0.095, 0.028, 'bp2-window-bronze', -1, 'fixture', owner=l_own)
        adder.light((lx, ly, g + 0.58), 10, kind='garden', color='#ffd59a')

    return {'lotus_tiles': len(tile_centres), 'meadow_steps': len(meadow_steps)}


def _build_refined_rear_stairs_and_tulsi_walk(adder, scene: dict) -> dict:
    """Add sculpted warm-ivory plastered cheek walls with honed limestone coping and flush stone
    ground landing pads to all three rear staircases, plus a stepping-stone walkway to the Tulsi pedestal."""
    g = -0.60
    owner = 'bp2-rear-stairs'
    rear_flights = [
        # (id_tag, x0, x1, y_wall, y_outer, landing_depth)
        ('wash', 1.58, 3.68, 18.32, 19.92, 0.95),
        ('rear-verandah', 7.46, 10.46, 18.32, 19.92, 1.00),
        ('gstore', 13.69, 15.29, 19.81, 21.41, 0.90),
    ]

    for tag, sx0, sx1, y_in, y_out, land_d in rear_flights:
        cheek_w = 0.22
        # Two stepped warm-ivory plastered cheek/wing walls flanking the flight (descend gracefully with the treads!).
        for side, cx0, cx1 in (('w', sx0 - cheek_w, sx0), ('e', sx1, sx1 + cheek_w)):
            # Rear upper tier (against plinth to mid-flight)
            ym = y_in + (y_out - y_in) * 0.56
            adder.rect((cx0, y_in - 0.01, g, cx1, ym, 0.03), 'wall', 0, 'step',
                       name=f'bp2-rear-cheek-{tag}-{side}-hi', owner=owner)
            adder.rect((cx0 - 0.015, y_in - 0.01, 0.03, cx1 + 0.015, ym + 0.015, 0.068),
                       'bp2-ext-step-0', 0, 'step', name=f'bp2-rear-cap-{tag}-{side}-hi', owner=owner)
            # Front lower tier (mid-flight to bottom tread)
            adder.rect((cx0, ym, g, cx1, y_out + 0.02, -0.24), 'wall', 0, 'step',
                       name=f'bp2-rear-cheek-{tag}-{side}-lo', owner=owner)
            adder.rect((cx0 - 0.015, ym, -0.24, cx1 + 0.015, y_out + 0.035, -0.205),
                       'bp2-ext-step-1', 0, 'step', name=f'bp2-rear-cap-{tag}-{side}-lo', owner=owner)
            # Subtle stone base plinth band around the cheek walls
            adder.rect((cx0 - 0.008, y_in, g, cx1 + 0.008, y_out + 0.025, g + 0.16),
                       'hb-plinth', 0, 'step', owner=owner)

        # Flush honed-stone arrival landing apron at the foot of each rear flight (no abrupt drop into grass!)
        lx0, lx1 = sx0 - cheek_w - 0.08, sx1 + cheek_w + 0.08
        ly0, ly1 = y_out - 0.02, y_out + land_d
        adder.rect((lx0, ly0, g - 0.012, lx1, ly1, g + 0.044), 'bp2-veranda-stone', -1, 'court',
                   name=f'bp2-rear-landing-{tag}', owner=owner)
        # Crisp slim stone border kerb around the outer 3 edges of the landing pad
        adder.rect((lx0 - 0.06, ly1 - 0.02, g - 0.012, lx1 + 0.06, ly1 + 0.06, g + 0.052),
                   't12-limestone', -1, 'edging', owner=owner)
        for bx0, bx1 in ((lx0 - 0.06, lx0), (lx1, lx1 + 0.06)):
            adder.rect((bx0, ly0, g - 0.012, bx1, ly1 + 0.06, g + 0.052),
                       't12-limestone', -1, 'edging', owner=owner)

    # Flush stone courtyard apron framing the sacred Tulsi pedestal (8.96, 21.62) + stepping link from rear landing!
    adder.rect((8.06, 20.88, g - 0.012, 9.86, 22.48, g + 0.044), 'bp2-veranda-stone', -1, 'court',
               name='bp2-tulsi-court', owner=owner)
    adder.rect((7.98, 20.82, g - 0.012, 9.94, 22.54, g + 0.036), 't12-limestone', -1, 'edging', owner=owner)

    return {'rear_flights': len(rear_flights)}


def _build_aligned_hex_curbs(adder) -> dict:
    """Keep ZERO white border strips along the red hex paths! Place only a subtle flush stone arrival
    pad directly beneath the front limestone entrance steps so they transition cleanly onto the red hex."""
    g = -0.60
    owner = 'bp2-hex-curbs'
    adder.rect((1.32, -2.54, g - 0.015, 3.94, -2.30, g + 0.044),
               'bp2-veranda-stone', -1, 'court', name='bp2-front-step-apron', owner=owner)
    return {'curbs': 1}


def _build_aesthetic_garden_and_terrace_pots(adder) -> dict:
    """Place curated nostalgic terracotta, celadon, cobalt & ivory planter urns across:
      - Front verandah frontage & outer garden corners
      - West shade-tree Villa Tirumala lotus court
      - Back verandah & rear garden / Tulsi court
      - Open upper front & rear terraces (z = 3.60 m)
    """
    g = -0.60
    z_court = -0.548
    z_rear_v = 0.010
    z_t1 = 3.612

    pots = [
        # ---- A. Front Verandah Frontage & Outer Front Garden (refined welcoming entrance!) ----
        ('front-veranda-w1', -0.56, -1.68, g + 0.04, 0.23, 0.44, 'bp2-pot-terracotta', 'bougainvillea', 0.68, -1, 'belly'),
        ('front-veranda-w2', -0.56, -0.82, g, 0.19, 0.36, 'bp2-pot-ivory', 'rose_bush', 0.62, -1, 'urn'),
        ('front-veranda-meadow-1', -0.48, 0.92, g, 0.21, 0.40, 'bp2-pot-celadon', 'areca', 0.66, -1, 'urn'),
        ('front-veranda-meadow-2', -0.48, 2.52, g, 0.22, 0.42, 'bp2-pot-terracotta', 'bougainvillea', 0.68, -1, 'belly'),
        ('front-steps-flank-e', 4.35, -2.05, g + 0.04, 0.20, 0.38, 'bp2-pot-celadon', 'flower_clump', 0.72, -1, 'urn'),
        ('front-lawn-corner-sw', 4.55, -3.15, g, 0.24, 0.46, 'bp2-pot-terracotta', 'bougainvillea', 0.76, -1, 'belly'),
        ('front-lawn-corner-se', 19.30, -3.15, g, 0.24, 0.46, 'bp2-pot-terracotta', 'rose_bush', 0.78, -1, 'belly'),
        ('front-gate-inner-w', 1.18, -12.65, g, 0.23, 0.44, 'bp2-pot-cobalt', 'areca', 0.70, -1, 'urn'),
        ('front-gate-inner-e', 4.08, -12.65, g, 0.23, 0.44, 'bp2-pot-cobalt', 'areca', 0.70, -1, 'urn'),

        # ---- B. West Shade-Tree Villa Tirumala Lotus Court ----
        ('tree-court-nw', -4.98, 4.35, z_court, 0.22, 0.42, 'bp2-pot-terracotta', 'areca', 0.66, -1, 'belly'),
        ('tree-court-ne', -0.45, 4.35, z_court, 0.21, 0.40, 'bp2-pot-celadon', 'monstera', 0.64, -1, 'urn'),
        ('tree-court-n2', -0.45, 6.65, z_court, 0.22, 0.44, 'bp2-pot-terracotta', 'bougainvillea', 0.68, -1, 'tapered'),
        ('west-lawn-swing-w', -4.35, 11.20, g, 0.22, 0.42, 'bp2-pot-ivory', 'rose_bush', 0.72, -1, 'urn'),

        # ---- C. Back Verandah & Rear Garden / Tulsi Courtyard ----
        ('rear-ver-w1', 5.55, 17.88, z_rear_v, 0.20, 0.38, 'bp2-pot-terracotta', 'flower_clump', 0.72, 0, 'belly'),
        ('rear-ver-w2', 6.95, 17.88, z_rear_v, 0.18, 0.34, 'bp2-pot-ivory', 'rose_bush', 0.64, 0, 'urn'),
        ('rear-ver-e1', 10.90, 17.88, z_rear_v, 0.18, 0.34, 'bp2-pot-ivory', 'flower_clump', 0.68, 0, 'urn'),
        ('rear-ver-e2', 12.28, 17.88, z_rear_v, 0.20, 0.38, 'bp2-pot-celadon', 'monstera', 0.56, 0, 'tapered'),
        ('rear-stair-flank-w', 6.95, 20.32, g, 0.22, 0.42, 'bp2-pot-terracotta', 'bougainvillea', 0.68, -1, 'belly'),
        ('rear-stair-flank-e', 10.98, 20.32, g, 0.22, 0.42, 'bp2-pot-terracotta', 'bougainvillea', 0.68, -1, 'belly'),
        ('rear-wash-flank-w', 1.05, 20.15, g, 0.20, 0.38, 'bp2-pot-ochre', 'rose_bush', 0.68, -1, 'urn'),
        ('rear-tulsi-sw', 7.62, 22.45, g, 0.20, 0.38, 'bp2-pot-terracotta', 'flower_clump', 0.76, -1, 'belly'),
        ('rear-tulsi-se', 10.30, 22.45, g, 0.20, 0.38, 'bp2-pot-terracotta', 'flower_clump', 0.76, -1, 'belly'),
        ('rear-store-flank', 15.88, 21.55, g, 0.21, 0.40, 'bp2-pot-celadon', 'rose_bush', 0.70, -1, 'urn'),

        # ---- D. Open Upper Terrace (f-front-terrace & f-rear-terrace, z = 3.60 m) ----
        # Clustered tastefully at sunlit terrace corners & pavilion edges (100% clear of seating, charpai & doors!)
        ('terrace-pav-e1', 5.38, 0.95, z_t1, 0.22, 0.44, 'bp2-pot-cobalt', 'areca', 0.64, 1, 'tapered'),
        ('terrace-pav-e2', 5.38, 6.22, z_t1, 0.21, 0.42, 'bp2-pot-celadon', 'monstera', 0.64, 1, 'urn'),
        ('terrace-mid-s1', 8.85, 0.95, z_t1, 0.22, 0.44, 'bp2-pot-terracotta', 'bougainvillea', 0.72, 1, 'belly'),
        ('terrace-mid-s1b', 9.45, 0.90, z_t1, 0.17, 0.32, 'bp2-pot-ivory', 'flower_clump', 0.66, 1, 'urn'),
        ('terrace-mid-s2', 13.85, 0.95, z_t1, 0.22, 0.42, 'bp2-pot-ochre', 'rose_bush', 0.72, 1, 'belly'),
        ('terrace-mid-back', 12.25, 4.10, z_t1, 0.21, 0.42, 'bp2-pot-celadon', 'areca', 0.62, 1, 'urn'),
        ('terrace-se-a', 19.05, 0.95, z_t1, 0.22, 0.44, 'bp2-pot-cobalt', 'areca', 0.64, 1, 'belly'),
        ('terrace-se-b', 19.05, 3.85, z_t1, 0.21, 0.40, 'bp2-pot-terracotta', 'bougainvillea', 0.72, 1, 'tapered'),
        ('terrace-rear-w', 5.78, 15.80, z_t1, 0.20, 0.38, 'bp2-pot-celadon', 'bougainvillea', 0.66, 1, 'belly'),
        ('terrace-rear-e', 12.14, 15.80, z_t1, 0.20, 0.38, 'bp2-pot-terracotta', 'rose_bush', 0.66, 1, 'urn'),
    ]

    for tag, px, py, pz, pr, ph, pmat, sp, sc_val, fl, style in pots:
        _add_ceramic_urn(adder, px, py, pz, pr, ph, pmat, sp, sc_val, floor=fl,
                         owner=f'bp2-pots/{tag}', style=style)

    return {'aesthetic_pots': len(pots)}


def apply_nostalgic_garden_polish(scene: dict, adder, local_frame_cls, veranda_bench_fn) -> dict:
    """Run the full 1990s nostalgic finishing pass on Bungalow Part 2's exterior & terraces."""
    _install_garden_materials(scene)
    court_stats = _build_tirumala_tree_verandah_court(adder, scene, local_frame_cls, veranda_bench_fn)
    rear_stats = _build_refined_rear_stairs_and_tulsi_walk(adder, scene)
    curb_stats = _build_aligned_hex_curbs(adder)
    pot_stats = _build_aesthetic_garden_and_terrace_pots(adder)
    return {**court_stats, **rear_stats, **curb_stats, **pot_stats}
