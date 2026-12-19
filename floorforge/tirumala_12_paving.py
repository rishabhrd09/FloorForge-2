"""Finish the existing Tirumala 12 floor plates without changing walking surfaces."""
from __future__ import annotations

from collections import defaultdict
from math import cos, pi, sin, sqrt
import random

import numpy as np
from shapely import union_all
from shapely.affinity import rotate, scale
from shapely.geometry import Point, Polygon, box
from shapely.geometry.polygon import orient
import trimesh

from .scene_kit import Kit, extrude

GOLD = 't12-jaisalmer-gold'
HONEY = ('#dc9f5a', '#e6af6d', '#dea464', '#d69854')
FLAGSTONE = 't12-flagstone'
FLAGSTONE_COLOR = '#cbc6bc'
FLAGSTONE_ALT = '#7a7975'
FLAGSTONE_PLINTH = 't12-flagstone-plinth'
MAHAL = 't12-raj-mahal'
MAHAL_BORDER = .35
CLAY_BORDER, CLAY_LINE = .144, .018
CHESTNUT = ('#6c4027', '#74452d', '#663c24', '#714128', '#693d27')
KOTA = 't12-kota'
KOTA_GREYS = ('#747b75', '#6c7470', '#79807a', '#707873')
KOTA_PITCH = .610
KOTA_COLS = 4


def _lotus_tile():
    """Reproduce getPietraDuraTex in lake-city/pbr.js as coplanar stone inserts.

    Work in the original 512-unit pattern, clipping each stone to its neighbour.
    The same small set of meshes is instanced across the entire verandah.
    """
    def square(radius):
        return box(-radius, -radius, radius, radius)

    def disc(radius):
        return Point(0, 0).buffer(radius, quad_segs=6)

    def petal(t):
        return 32*t*(1-t), 24*(1-t)**2 + 136*t*(1-t) + 108*t*t

    curve = [petal(i/10) for i in range(11)]
    leaf = Polygon(curve + [(-x, y) for x, y in curve[-2:0:-1]])
    petals = [rotate(leaf, i*22.5, origin=(0, 0)) for i in range(16)]
    rim = union_all([p.buffer(1, quad_segs=2) for p in petals] + [disc(26)])
    cores = [p.buffer(-1).difference(disc(26)) for p in petals]
    diamond = rotate(square(127), 45, origin=(0, 0))
    inset = rotate(square(121), 45, origin=(0, 0))
    corners = [Point(x, y) for x in (-200, 200) for y in (-200, 200)]
    buttons = union_all([pt.buffer(7, quad_segs=4) for pt in corners])
    return {
        'joint': ('#a69d90', square(256) - square(253)),
        'jasper': ('#7e3a32', square(245) - square(231)),
        'ochre': ('#c0984c', (square(226) - square(222)) | buttons),
        'jade': ('#3f6a56', union_all([pt.buffer(16, quad_segs=6) for pt in corners]) - buttons),
        'star': ('#8b3e34', ((square(127) - square(121)) - diamond) | (diamond - inset)),
        'sand': ('#cfc4b0', square(121) - diamond),
        'ivory': ('#d8cfc0', inset - rim),
        'gold': ('#c9a050', rim - union_all(cores) - disc(12)),
        'crimson': ('#8c3430', union_all(cores[::2])),
        'malachite': ('#3a6856', union_all(cores[1::2])),
    }


def _verandah(k, scene, nodes):
    marble = 't12-makrana'
    scene['materials'][marble] = dict(kind='marble', color='#ddd5c6', alt='#c7bda9',
                                      roughness=.44, normal=.13, seed=99104)
    for name in ('floor', 'wood-deck', 'east-pad', 'west-pad', 'central-entry-pad', 'east-coping'):
        nodes['verandah/' + name]['material'] = marble

    # Two runs of six 800 mm squares and a matching pair set between the lawns.
    deck = nodes['verandah/wood-deck']
    x, y, z = deck['position']
    w, _, h = deck['scale']
    pitch = .8
    origin = x + w/2
    centres = [(origin + (col - .5)*pitch, y + (row - 2.5)*pitch)
               for col in (-1, 0, 1) for row in (range(6) if col < 1 else (2, 3))]
    for layer, (colour, shape) in _lotus_tile().items():
        key = 't12-lotus-' + layer
        scene['materials'][key] = dict(color=colour, roughness=.4)
        stone = scale(shape, pitch/512, pitch/512, origin=(0, 0))
        asset = k.asset(extrude(stone, 0, .0014), key)
        for cx, cy in centres:
            k.node(asset, key, (cx, cy, z + h/2), floor=0, role='detail', owner='verandah/raj-niwas')


def _paver(poly, joint=.004):
    """A narrow eased arris on each cut block catches the light at the joint."""
    bottom = poly.buffer(-joint/2, join_style='mitre')
    top = poly.buffer(-joint/2 - .002, join_style='mitre')
    if top.is_empty or top.area < .0001:
        return None
    lo, hi = [list(orient(p).exterior.coords)[:-1] for p in (bottom, top)]
    if len(lo) != len(hi):
        return extrude(bottom, 0, .003)
    n = len(lo)
    points = [(x, y, 0) for x, y in lo] + [(x, y, .003) for x, y in hi]
    faces = [(0, i+1, i) for i in range(1, n-1)] + [(n, n+i, n+i+1) for i in range(1, n-1)]
    for i in range(n):
        j = (i+1) % n
        faces.extend([(i, j, j+n), (i, j+n, i+n)])
    return trimesh.Trimesh(vertices=points, faces=faces, process=False)


def _hex_field(field, pitch):
    """Clip a centred honeycomb to a rectangular field on the porch or ramp."""
    x0, y0, x1, y1 = field.bounds
    radius = pitch/sqrt(3)
    rows = int((y1-y0)/(3*radius)) + 1
    columns = int((x1-x0)/(2*pitch)) + 1
    for row in range(-rows, rows+1):
        for col in range(-columns, columns+1):
            cx = (x0+x1)/2 + (col + .5*(row % 2))*pitch
            cy = (y0+y1)/2 + row*radius*1.5
            cell = Polygon([(cx + radius*sin(i*pi/3), cy + radius*cos(i*pi/3)) for i in range(6)])
            clipped = cell.intersection(field)
            if clipped.area > .0001:
                yield clipped


def _clay_porch(k, scene, slab):
    x, y, z = slab['position']
    w, d, h = slab['scale']
    z += h/2
    mats = scene['materials']
    slab['material'] = 't12-porch-grout'
    mats[slab['material']] = dict(color='#653c33', roughness=.89)
    for i, colour in enumerate(('#903d30', '#89352a', '#984235', '#89372d', '#702e25')):
        mats[f't12-red-clay-{i}'] = dict(kind='stone', color=colour, alt='#713024',
                                         normal=.22, roughness=.72, seed=112+i)
    rng = random.Random(127)
    batches = defaultdict(list)

    def add(poly, tone):
        block = _paver(poly)
        if block is not None:
            batches[tone].append(block)

    # A course of darker brick headers and a single slim limestone line return
    # around both gate thresholds. Centre the field for equal cuts on both sides.
    border, line = CLAY_BORDER, CLAY_LINE
    long_edges = np.linspace(-w/2, w/2, 53)
    short_edges = np.linspace(-d/2 + border, d/2 - border, 25)
    for side in (-1, 1):
        for a, b in zip(long_edges, long_edges[1:]):
            add(box(a, side*d/2, b, side*(d/2-border)), 4)
        for a, b in zip(short_edges, short_edges[1:]):
            add(box(side*w/2, a, side*(w/2-border), b), 4)

    half_w, half_d = w/2-border-line, d/2-border-line
    field = box(-half_w, -half_d, half_w, half_d)
    edging = field.buffer(line-.002, join_style='mitre') - field.buffer(.002, join_style='mitre')
    k.node(k.asset(extrude(edging, 0, .003)), 't12-limestone', (x, y, z), floor=0,
           role='detail', owner='car_porch/limestone-line')
    for clipped in _hex_field(field, 2*half_w/29):
        add(clipped, rng.randrange(4))

    for tone, blocks in batches.items():
        mesh = trimesh.util.concatenate(blocks)
        k.node(k.asset(mesh), f't12-red-clay-{tone}', (x, y, z), floor=0,
               role='detail', owner='car_porch/brick-edging' if tone == 4 else 'car_porch/hex-pavers')


def _rectangular_porch(k, slab, material, name, tones, rows, columns, border=0, joint=.004):
    """Run the long faces across the bay, alternating full and half end stones."""
    x, y, z = slab['position']
    w, d, h = slab['scale']
    half_w, half_d = w/2 - border, d/2 - border
    pitch = 2*half_d / columns
    batches = defaultdict(list)
    rng = random.Random(1208)
    for row in range(rows):
        a = -half_w + 2*half_w*row/rows
        b = -half_w + 2*half_w*(row+1)/rows
        colours = rng.sample(range(tones), columns + 1)
        for col in range(columns + row % 2):
            start = -half_d + (col - .5*(row % 2))*pitch
            stone = box(a, max(-half_d, start), b, min(half_d, start+pitch))
            batches[colours[col]].append(_paver(stone, joint))
        if border:
            for side in (-1, 1):
                batches['border'].append(_paver(box(a, side*half_d, b, side*d/2), joint))

    # Return the two side bands across the thresholds in the same dark stone.
    if border:
        ends = np.linspace(-d/2, d/2, columns+2)
        for side in (-1, 1):
            for a, b in zip(ends, ends[1:]):
                batches['border'].append(_paver(box(side*half_w, a, side*w/2, b), joint))

    start = len(k.nodes)
    for tone, blocks in batches.items():
        mesh = k.asset(trimesh.util.concatenate(blocks))
        owner = 'car_porch/stone-border' if tone == 'border' else 'car_porch/rectangular-paving'
        k.node(mesh, f'{material}-{tone}', (x, y, z+h/2), floor=0, role='detail',
               name=f'car_porch/{name}-{tone}', owner=owner)
    return [dict(slab, material=material + '-joint'), *k.nodes[start:]]


def flagstone_porch(k: Kit, scene: dict, slab: dict) -> list:
    """Warm Limestone (`flagstone`) 4x4 stretcher-bond paver from Villa Azure Coastal.

    Uses the procedural `paver` GLSL shader (`#cbc6bc` / `#7a7975`, `roughness: 0.68`,
    `tile_m: [1.4, 1.4]` -> 0.35 m x 0.35 m slabs with rounded joints and per-slab tone
    variation) directly on the car-porch slab and sloped ramp top planes, paired with the
    matching `#d7c9b4` bedded stone riser on the ramp sides. Leaves the verandah untouched.
    """
    mats = scene['materials']
    mats[FLAGSTONE] = dict(
        kind='paver', texture='paver', color=FLAGSTONE_COLOR, alt=FLAGSTONE_ALT,
        roughness=.68, tile_m=[1.4, 1.4], seed=57,
    )
    mats[FLAGSTONE_PLINTH] = dict(
        kind='stone', texture='stone', color='#d7c9b4', alt='#bfb09a',
        roughness=.76, seed=61,
    )
    return [dict(slab, material=FLAGSTONE)]


def gold_porch(k: Kit, scene: dict, slab: dict) -> list:
    """Lay staggered golden stone slabs across the existing bay up to both gates."""
    mats = scene['materials']
    mats[GOLD + '-joint'] = dict(color='#987043', roughness=.86)
    for i, colour in enumerate(HONEY):
        mats[f'{GOLD}-{i}'] = dict(kind='jaisalmer', color=colour, alt='#9c6536', roughness=.62,
                                   normal=.36, tile_m=[1.86, 1.24], seed=412+i)
    return _rectangular_porch(k, slab, GOLD, 'gold', len(HONEY), rows=14, columns=3)


def mahal_porch(k: Kit, scene: dict, slab: dict) -> list:
    """Chestnut paving with a single darker course around the bay, as at Raj Mahal."""
    mats = scene['materials']
    mats[MAHAL + '-joint'] = dict(color='#351b11', roughness=.87)
    for i, colour in enumerate(CHESTNUT):
        mats[f'{MAHAL}-{i}'] = dict(kind='stone', color=colour, roughness=.69,
                                    normal=.29, tile_m=[1.47, 1.06], seed=472+i)
    mats[MAHAL + '-border'] = dict(kind='stone', color='#402014', roughness=.70, normal=.27, seed=478)
    # Allow for the gate track along one edge and the raised verandah on the other.
    return _rectangular_porch(k, slab, MAHAL, 'mahal', len(CHESTNUT), rows=23, columns=4,
                              border=MAHAL_BORDER, joint=.007)


def kota_porch(k: Kit, scene: dict, slab: dict) -> list:
    """A square-cut grey Kota field framed in charcoal with ivory corner flowers."""
    mats = scene['materials']
    mats[KOTA + '-joint'] = dict(color='#404746', roughness=.86)
    for i, colour in enumerate(KOTA_GREYS):
        mats[f'{KOTA}-{i}'] = dict(kind='kota', color=colour, alt='#bbc0b7', roughness=.65, seed=832+i)
    mats[KOTA + '-border'] = dict(kind='kota', color='#373d3a', alt='#747c76', roughness=.67, seed=839)
    mats[KOTA + '-ivory'] = dict(kind='stone', color='#e3d4b4', roughness=.6, seed=840)
    mats[KOTA + '-ochre'] = dict(kind='stone', color='#c59855', roughness=.6, seed=841)
    x, y, z = slab['position']
    w, d, h = slab['scale']
    start = len(k.nodes)

    def place(mesh, key):
        k.node(k.asset(mesh), f'{KOTA}-{key}', (x, y, z+h/2), floor=0, role='detail',
               name=f'car_porch/kota-{key}', owner='car_porch/kota')

    # Full stones in the clear space between the gate track and the steps.
    rows = 10
    u, v = rows*KOTA_PITCH/2, KOTA_COLS*KOTA_PITCH/2
    rng = random.Random(371)
    blocks = defaultdict(list)
    for i in range(rows):
        a = i*KOTA_PITCH - u
        for j, tone in enumerate(rng.sample(range(len(KOTA_GREYS)), KOTA_COLS)):
            b = j*KOTA_PITCH - v
            blocks[tone].append(_paver(box(a, b, a+KOTA_PITCH, b+KOTA_PITCH)))
    for tone, stones in blocks.items():
        place(trimesh.util.concatenate(stones), tone)

    # Cut the inlays out of the border so the stone, stems and petals share
    # one surface. Keep the motifs at the corners, clear of the tyre paths.
    def frame(offset):
        return box(-u-offset, -v-offset, u+offset, v+offset)

    field = frame(.002)
    border = box(-w/2, -d/2, w/2, d/2) - field
    line = frame(.078) - frame(.058)
    petals, centres = [], []
    for sx in (-1, 1):
        for sy in (-1, 1):
            centre = Point(sx*(u+.068), sy*(v+.068))
            line = line - centre.buffer(.065, quad_segs=8)
            centres.append(centre.buffer(.011, quad_segs=5))
            petal = scale(Point(centre.x+.034, centre.y).buffer(.021, quad_segs=4), 1, .45)
            petals.extend(rotate(petal, 45*i, origin=centre) for i in range(8))
    ivory, ochre = line | union_all(petals), union_all(centres)
    place(extrude(border - ivory - ochre, 0, .003), 'border')
    place(extrude(ivory, 0, .003), 'ivory')
    place(extrude(ochre, 0, .003), 'ochre')
    return [dict(slab, material=KOTA+'-joint'), *k.nodes[start:]]


def ramp_paving(k: Kit, scene: dict, slab: dict, ramps: list, finish: str) -> list:
    """Set short courses of stone across each incline, following its actual top plane."""
    if finish == 'flagstone':
        # Continuous world-UV Warm Limestone (`paver` shader) slab on the exact top plane of
        # both outside vehicle slopes, with bedded limestone (`stone`) on the ramp cheeks below.
        start = len(k.nodes)
        for ramp in ramps:
            vertices = np.array(scene['assets'][ramp['asset']]['vertices'])
            high, far, _, toe = vertices[:4]
            length, width = np.linalg.norm(toe - high), np.linalg.norm(far - high)
            down, across = (toe - high)/length, (far - high)/width
            axes = np.column_stack((down, across, np.cross(down, across)))
            skin = _paver(box(0, 0, length, width), joint=0.0)
            skin.vertices = skin.vertices @ axes.T
            k.node(k.asset(skin), FLAGSTONE, high, floor=0, role='detail',
                   owner=ramp['id'], name=f"{ramp['id']}/flagstone/{FLAGSTONE}")
        return [dict(r, material=FLAGSTONE_PLINTH) for r in ramps] + k.nodes[start:]

    field, edging, joint = {
        'mahal': (MAHAL, MAHAL + '-border', MAHAL + '-joint'),
        'kota': (KOTA, KOTA + '-border', KOTA + '-joint'),
        'original': ('t12-red-clay', 't12-red-clay-4', 't12-porch-grout'),
        'gold': (GOLD, GOLD + '-3', GOLD + '-joint'),
    }[finish]
    # Keep the two load-bearing wedges and the exact gate and street elevations.
    start = len(k.nodes)
    for ramp in ramps:
        vertices = np.array(scene['assets'][ramp['asset']]['vertices'])
        high, far, _, toe = vertices[:4]
        length, width = np.linalg.norm(toe - high), np.linalg.norm(far - high)
        down, across = (toe - high)/length, (far - high)/width
        axes = np.column_stack((down, across, np.cross(down, across)))
        batches = defaultdict(list)

        def lay(poly, mat):
            block = _paver(poly, joint=.006)
            if block is not None:
                block.vertices = block.vertices @ axes.T
                batches[mat].append(block)

        # Align the border with the porch at the north gate, accounting for
        # the setback of each gatepost from the edge of the paved bay.
        left, right = CLAY_BORDER, width - CLAY_BORDER
        if finish in ('mahal', 'kota') and ramp['id'] == 'north-vehicle-ramp':
            centre = slab['position'][1] - high[1]
            span = KOTA_COLS*KOTA_PITCH/2 if finish == 'kota' else slab['scale'][1]/2 - MAHAL_BORDER
            left, right = centre - span, centre + span
        end = length - CLAY_BORDER
        clay = finish == 'original'
        if clay:
            pitch = (slab['scale'][0] - 2*(CLAY_BORDER + CLAY_LINE))/29
            rng = random.Random(421)
            for piece in _hex_field(box(0, left, end, right), pitch):
                lay(piece, f'{field}-{rng.randrange(4)}')
        cols = round((right-left)/(.96 if finish == 'gold' else .63))
        pitch = (right-left)/cols
        rows = 10 if clay else 4 if finish == 'gold' else 6
        edges = np.linspace(0, end, rows+1)
        for row, (a, b) in enumerate(zip(edges, edges[1:])):
            lay(box(a, 0, b, left), edging)
            lay(box(a, right, b, width), edging)
            if clay:
                continue
            stagger = 0 if finish == 'kota' else row % 2
            for col in range(cols + stagger):
                y = left + (col - .5*stagger)*pitch
                tone = (row + 3*col + row//2) % 4
                lay(box(a, max(left, y), b, min(right, y+pitch)), f'{field}-{tone}')
        toe_edges = np.linspace(0, width, round(width/.14)+1 if clay else cols+2)
        for a, b in zip(toe_edges, toe_edges[1:]):
            lay(box(end, a, length, b), edging)
        for mat, blocks in batches.items():
            k.node(k.asset(trimesh.util.concatenate(blocks)), mat, high, floor=0,
                   role='detail', owner=ramp['id'], name=f"{ramp['id']}/{finish}/{mat}")
    return [dict(r, material=joint) for r in ramps] + k.nodes[start:]


def verandah_step(k: Kit, scene: dict, step: dict, coping: dict, gold: bool) -> list:
    """Pair the intermediate tread with a matching rolled edge at the verandah."""
    mats = scene['materials']
    mats['t12-buff-gold'] = dict(mats[GOLD + '-1'], color='#e1bc85', alt='#be9257')
    mats['t12-honey-riser'] = dict(mats[GOLD + '-0'], color='#c0945f')
    mats['t12-step-reveal'] = dict(color='#735038', roughness=.76)
    cap, face = ('t12-buff-gold', 't12-honey-riser') if gold else ('bp2-step-stone', 't12-limestone')
    x, y, z = step['position']
    w, depth, h = step['scale']
    mid = z + h/2
    back = y + depth/2
    cx, cy, cz = coping['position']
    cw, cd, ch = coping['scale']
    start = len(k.nodes)

    # Extrude an eased section along the opening. Both treads finish at their
    # existing levels. The nose shades a recessed joint above the stone facing.
    for node, centre, width, front, rear, base, top in (
        (step, x, w, y - depth/2, back, z - h/2, mid),
        (coping, cx, cw, back - .044, cy + cd/2, mid, cz + ch/2),
    ):
        nose = .032
        section = [(rear, top), (front + .010, top)]
        for angle in np.linspace(0, pi/2, 7)[1:]:
            section.append((front + .010*(1-sin(angle)), top - .010*(1-cos(angle))))
        section.extend([(front, top - nose + .004), (front + .004, top - nose), (rear, top - nose)])
        mesh = extrude(Polygon(section), -width/2, width/2)
        mesh.vertices = mesh.vertices[:, [2, 0, 1]]
        k.node(k.asset(mesh), cap, (centre, 0, 0), floor=0, role=node['role'],
               name=node['id'], owner=node['owner'])
        left, right = centre - width/2 + .008, centre + width/2 - .008
        k.rect((left, front + .016, base, right, back, top - nose - .007),
               face, 0, 'detail', node['id'] + '-face', 'verandah/entry')
        k.rect((left, front + .020, top - nose - .007, right, back, top - nose),
               't12-step-reveal', 0, 'detail', node['id'] + '-reveal', 'verandah/entry')
    return k.nodes[start:]


def finish_paving(k: Kit, scene: dict) -> None:
    nodes = {node['id']: node for node in scene['nodes']}
    _verandah(k, scene, nodes)
    _clay_porch(k, scene, nodes['car_porch/paving'])
