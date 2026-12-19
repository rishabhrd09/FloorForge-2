"""Tirumala 12 interior finish sets. The standard node list is the selected design.

Alternative meshes share the asset library, but stay outside the static model,
walking geometry and offline export until explicitly chosen in the viewer.
"""
from __future__ import annotations

from math import cos, floor, pi, sin
from random import Random

import trimesh
from shapely import union_all
from shapely.geometry import Polygon, box

from .bp2_verandah_style import _LocalFrame
from .scene_kit import Kit, extrude
from .tirumala_12_care import care_bed
from .tirumala_12_paving import (CHESTNUT, FLAGSTONE_COLOR, GOLD, HONEY, KOTA_GREYS,
                                flagstone_porch, gold_porch, kota_porch, mahal_porch,
                                ramp_paving, verandah_step)
from .tirumala_12_private import _cabinet
from .tirumala_12_shared import LACQUER

KITCHEN = 'kitchen/modular-kitchen'
SAGE = 't12-sage-door'
BRONZE = 't12-aged-bronze'
CANE = 't12-blond-cane'
CREAM = 't12-cream-platform'
STEEL = 't12-brushed-steel'
GRAPHITE = 't12-graphite'
TILES = {
    'ivory': (1.6, .875, 1.220, '#bba992', ['#eedec3', '#efdec4', '#ecdbc0', '#e8d8bd']),
    'pearl': (1.2, .495, .030, '#b6b4af', ['#f3f1eb', '#f3f2ee', '#f2f0ed', '#eeeee8']),
}


def _take(scene, predicate):
    selected, rest = [], []
    for node in scene['nodes']:
        (selected if predicate(node) else rest).append(node)
    scene['nodes'] = rest
    return selected


def _register(scene, group, label, default, variants):
    options = []
    for key, (title, colour, nodes) in variants.items():
        if not nodes:
            raise ValueError(f'Empty finish {group}/{key}')
        for node in nodes:
            node.update(finishGroup=group, finishValue=key)
        option = dict(id=key, label=title, color=colour)
        if key == default:
            scene['nodes'].extend(nodes)
        else:
            option['nodes'] = nodes
        options.append(option)
    scene['finishOptions'].append(dict(id=group, label=label, default=default, options=options))


def _floor_polygon(asset):
    # Read the actual floor mesh to preserve openings and irregular clipped landings.
    verts = asset['vertices']
    top = max(v[2] for v in verts)
    return union_all([Polygon([verts[i][:2] for i in face]) for face in asset['faces']
                      if all(verts[i][2] == top for i in face)]).simplify(.000001), top


def _tile_room(kit, source, shape, top, style):
    pitch, x0, y0, _, shades = TILES[style]
    room = source['owner']
    # Match the existing finished floor level. Leave a 3 mm joint over a
    # recessed grout bed and carry the same setting-out lines through doors.
    bed = dict(source, material=f't12-{style}-grout', position=[0., 0., -.001])
    nodes = [bed]
    left, low, right, high = shape.bounds
    for i in range(floor((left-x0)/pitch), floor((right-x0)/pitch)+1):
        for j in range(floor((low-y0)/pitch), floor((high-y0)/pitch)+1):
            x, y = x0+i*pitch, y0+j*pitch
            face = box(x+.0015, y+.0015, x+pitch-.0015, y+pitch-.0015).intersection(shape)
            if face.area < 1e-7:
                continue
            tone = (i*17 + j*29 + i*j*7 + source['floor']) % len(shades)
            key = kit.asset(extrude(face, top-.001, top))
            kit.node(key, f't12-{style}-{tone}', floor=source['floor'], role='finish',
                     name=f'{room}/tile-{style}-{i}-{j}', owner=room)
            nodes.append(kit.nodes.pop())
    return nodes


def _floors(scene, kit):
    for style, (_, _, _, grout, palette) in TILES.items():
        warm = style == 'ivory'
        scene['materials'][f't12-{style}-grout'] = dict(color=grout, roughness=.84)
        for i, shade in enumerate(palette):
            scene['materials'][f't12-{style}-{i}'] = dict(
                kind='stone' if warm else 'marble', color=shade, alt='#c09c67' if warm else '#b7aaa0',
                seed=235+i, roughness=.34 if warm else .28, roughness_scale=.54 if warm else 1.8,
                tile_m=[2.58+i*.28, 2.11+i*.4] if warm else [3.56+i*.43, 3.04+i*.39],
                normal=.13, clearcoat=.11, clearcoat_roughness=.29)
    rooms = {'living_hall', 'drawing_room', 'hall_entry'}
    eligible = {'t11-floor-teak-plank', 't11-jaisalmer-honed', 't11-jaisalmer-pale'}
    for group, title, default, borders in (
            ('lounge', 'Drawing & living', 'pearl', {'t9-drawing-living-border'}),
            ('floors', 'Other dry rooms', 'ivory', {'g-dining-border', 'g-kitchen-border', 'home_icu/floor-border'})):
        originals = _take(scene, lambda n: n['id'] in borders or (
            n['id'].endswith('/floor') and (n['material'] in eligible or n['owner'] == 'store')
            and (n['owner'] in rooms) == (group == 'lounge')))
        panels = {style: [] for style in TILES}
        for n in originals:
            if n['id'] in borders:
                continue
            shape, top = _floor_polygon(scene['assets'][n['asset']])
            for style in TILES:
                panels[style].extend(_tile_room(kit, n, shape, top, style))
        _register(scene, group, title, default, {
            'ivory': ('Ivory · 1,600 mm', '#e9d7ba', panels['ivory']),
            'pearl': ('Pearl · 1,200 mm', '#eeede9', panels['pearl']),
            'original': ('Original', '#d0b794', originals),
        })


def _worktops(scene):
    for group, title in (('platform', 'Kitchen platform'), ('island', 'Dining island')):
        originals = _take(scene, lambda n: n['owner'] == KITCHEN and n['material'] == 't11-kitchen-quartzite'
                          and ('/prep-' in n['id']) == (group == 'island'))
        slabs = [dict(n, material=CREAM) for n in originals if '/splash-rib-' not in n['id']]
        _register(scene, group, title, 'cream', {
            'cream': ('Cream quartzite', '#e4ca9e', slabs),
            'original': ('Original', '#f1eadc', originals),
        })
    fronts = _take(scene, lambda n: n['owner'] == KITCHEN and n['material'] == LACQUER)
    _register(scene, 'cabinets', 'Kitchen & island fronts', 'original', {
        'original': ('Original green', scene['materials'][LACQUER]['color'], fronts),
        'olive': ('Deep olive', '#575839', [dict(n, material='t12-olive') for n in fronts]),
    })


def _fridge(scene, kit):
    # The former doors faced the counter (-Y), leaving a plain side on view.
    # Face the aisle (-X) and fit doors, grille and pulls within the same bay.
    old = _take(scene, lambda n: n['id'].startswith(KITCHEN + '/compact-fridge-'))
    body = next(n for n in old if n['id'].endswith('-body'))
    footprint = next(f['footprint'] for f in scene['furniture'] if f['kind'] == 'kitchen-fridge')
    x0, y0, x1, y1 = Polygon(footprint).bounds
    f = _LocalFrame(kit, (x0, (y0+y1)/2), pi/2, 0, 0, KITCHEN)
    w, d = y1-y0, x1-x0
    start = len(kit.nodes)
    # Local v is positive towards the viewer. Leave room behind the handles.
    f.rbox(0, -(d+.086)/2, .916, (w-.004, d-.086, 1.748), STEEL, .018)
    kit.nodes[-1]['id'] = body['id']
    f.box(0, -.084, .915, (w-.011, .009, 1.718), GRAPHITE)
    f.box(0, -d/2, .035, (w-.038, d-.096, .053), GRAPHITE)
    for z in (.070, .083, .096):
        f.box(0, -.069, z, (w-.054, .020, .006), STEEL, 'detail')
    for bottom, top, name in ((.109, .586, 'freezer'), (.606, 1.784, 'upper')):
        f.rbox(0, -.063, (bottom+top)/2, (w-.008, .046, top-bottom), STEEL, .014)
        kit.nodes[-1]['id'] = KITCHEN + '/compact-fridge-' + name + '-door'
    f.box(0, -.065, .596, (w-.026, .018, .019), GRAPHITE)
    # Brushed metal vertical pull and horizontal freezer handle with black stand-offs.
    for u, z in ((.195, .686), (.195, 1.172), (-.177, .519), (.177, .519)):
        f.rbox(u, -.031, z, (.033, .040, .031), GRAPHITE, .006, 'detail')
    f.rod(.195, -.014, .663, .195, -.014, 1.195, .012, STEEL)
    f.rod(-.204, -.014, .519, .204, -.014, .519, .012, STEEL)
    f.rbox(0, -.037, 1.334, (.150, .012, .162), 'blackglass', .004, 'detail')
    # A recessed temperature display, seven-segment 4° and two touch controls.
    for u, z, dx, dz in ((-.025, 1.360, .004, .029), (.006, 1.345, .004, .059),
                         (-.009, 1.347, .032, .004), (.021, 1.373, .008, .008),
                         (-.031, 1.292, .018, .002), (.031, 1.292, .018, .002), (.031, 1.292, .002, .018)):
        f.box(-u, -.030, z, (dx, .002, dz), 't12-display', 'detail')
    f.box(-.167, -.039, 1.674, (.100, .005, .015), GRAPHITE, 'detail')
    for i, n in enumerate(kit.nodes[start:]):
        if n['id'].startswith('object-'):
            n['id'] = f'{KITCHEN}/compact-fridge-detail-{i}'
    scene['nodes'].extend(kit.nodes[start:])


def _sage_doors(f, width, count):
    pitch = (width-.06)/count
    f.box(0, .013, 2.406, (width, .046, .062), 't11-teak-dark')
    # Reuse the same curved moulding, woven infill and cast pull on each leaf.
    r = (pitch-.096)/2
    spring = 2.267-r
    outline = Polygon([(-r, .90), (r, .90)] + [
        (r*cos(j*pi/40), spring + r*sin(j*pi/40)) for j in range(41)])
    panel = f.k.asset(extrude(outline, -.004, .004))
    bead = f.k.asset(extrude(outline.buffer(.012, join_style='mitre').difference(outline), -.006, .006))
    ring = f.k.asset(trimesh.creation.torus(major_radius=.031, minor_radius=.005,
                     major_sections=32, minor_sections=10), smooth=True)
    for i in range(count):
        u = (i-(count-1)/2)*pitch
        f.box(u, .011, 1.21, (pitch-.006, .022, 2.26), SAGE)
        for key, depth, mat in ((panel, .026, CANE), (bead, .031, 't12-sage-trim')):
            f.k.node(key, mat, (*f.at(u, depth), f.z), rot=(pi/2, 0, f.rot),
                     floor=f.floor, role='detail', owner=f.owner)
        f.box(u, .023, .488, (2*r, .004, .655), 't12-sage-panel', 'detail')
        for side in (-1, 1):
            f.box(u+side*(r+.005), .027, .488, (.010, .010, .675), 't12-sage-trim', 'detail')
            f.box(u, .027, .488+side*.3325, (2*r, .010, .010), 't12-sage-trim', 'detail')
        f.k.node(f.k.cyl, BRONZE, (*f.at(u, .036), f.z+1.103), (.026, .026, .010),
                 (pi/2, 0, f.rot), f.floor, 'detail', owner=f.owner)
        f.k.node(f.k.sphere, BRONZE, (*f.at(u, .049), f.z+1.103), (.014, .014, .014),
                 floor=f.floor, role='detail', owner=f.owner)
        f.k.node(ring, BRONZE, (*f.at(u, .054), f.z+1.072), rot=(pi/2, 0, f.rot),
                 floor=f.floor, role='detail', owner=f.owner)


def _wardrobes(scene, kit):
    choices = {}
    for value, title, colour, build in (('sage', 'Sage arches', '#82937b', _sage_doors),
                                         ('original', 'Original cane', '#d6b68f', _cabinet)):
        start = len(kit.nodes)
        for room, x, y, yaw, width, count in (
                ('master_bedroom', 3.5966, 12.07, pi/2, 2.926, 6),
                ('u_medium_bedroom', .6706, 11.148, -pi/2, 1.966, 4),
                ('u_dressing', 6.219, 11.308, 0, 1.358, 3),
                ('u_dressing', 5.4864, 12.162, -pi/2, 1.64, 3)):
            level = 1 if room.startswith('u_') else 0
            frame = _LocalFrame(kit, (x, y), yaw, level*scene['floor_height'], level, room+'/doors')
            build(frame, width, count)
        nodes = kit.nodes[start:]
        for i, n in enumerate(nodes):
            n['id'] = f"t12_{value}_{n['owner']}_{i}"
        choices[value] = title, colour, nodes
    _register(scene, 'wardrobes', 'Wardrobes', 'sage', choices)


def _jaisalmer_steps(scene, kit, steps):
    stone = GOLD + '-0'
    start = len(kit.nodes)
    for n in steps:
        # The white supporting slab rises 5 mm above the back of each tread
        # on flights 2 and 3. A small stone return hides that exposed seam.
        if not n['id'].endswith('-body') or not ('/f2-' in n['id'] or '/f3-' in n['id']):
            continue
        x, y, z = n['position']
        w, d, h = n['scale']
        right, back = x + w/2, y + d/2
        top = z + h/2 + .032  # 32 mm tread cap
        owner, level = n['owner'], n['floor']
        if '/f2-' in n['id']:
            bounds = (x - w/2, back - .010, top, right, back, top + .006)
        elif n['id'].endswith('/f3-tread-4-body'):
            # The last riser of each ascent is the edge of a shared floor
            # slab. Face only the stair width, up to the finished tile level.
            bounds = (right - .012, y - d/2, top, right, back, (level + 1)*scene['floor_height'] + .009)
        else:
            bounds = (right - .010, y - d/2, top, right, back, top + .006)
        kit.rect(bounds, stone, level, 'detail', n['id'] + '-return', owner)
    return [dict(n, material=stone) for n in steps] + kit.nodes[start:]


def _porch_and_steps(scene, kit):
    original = _take(scene, lambda n: n['id'] == 'car_porch/paving' or n['owner'] in {
        'car_porch/hex-pavers', 'car_porch/limestone-line', 'car_porch/brick-edging'})
    slab = next(n for n in original if n['id'] == 'car_porch/paving')
    ramps = _take(scene, lambda n: n['id'] in ('north-vehicle-ramp', 'east-vehicle-ramp'))
    paving = {
        'flagstone': ('Warm limestone', FLAGSTONE_COLOR, flagstone_porch(kit, scene, slab)),
        'mahal': ('Raj Mahal brown', CHESTNUT[0], mahal_porch(kit, scene, slab)),
        'kota': ('Kota grey', KOTA_GREYS[0], kota_porch(kit, scene, slab)),
        'gold': ('Jaisalmer gold', HONEY[0], gold_porch(kit, scene, slab)),
        'original': ('Red hexagons', '#903d30', original),
    }
    for finish, (_, _, nodes) in paving.items():
        nodes.extend(ramp_paving(kit, scene, slab, ramps, finish))
    _register(scene, 'porch', 'Car porch', 'flagstone', paving)
    entry = {n['id']: n for n in _take(scene, lambda n: n['id'] in (
        'verandah/porch-step', 'verandah/east-coping'))}
    step, coping = entry['verandah/porch-step'], entry['verandah/east-coping']
    # Each stair and landing has a separate tread cap and riser body.
    # The inclined structural slabs and balustrades stay white.
    steps = _take(scene, lambda n: n['role'] == 'step' or (
        n['role'] == 'stair' and n['id'].endswith(('-tread', '-body'))))
    _register(scene, 'steps', 'Stairs & steps', 'gold', {
        'gold': ('Jaisalmer gold', HONEY[0],
                 _jaisalmer_steps(scene, kit, steps) + verandah_step(kit, scene, step, coping, True)),
        'original': ('Original stone', '#d3b686', steps + verandah_step(kit, scene, step, coping, False)),
    })


def apply_finishes(scene):
    kit = Kit(Random(1212))
    scene['finishOptions'] = []
    scene['materials'].update({
        CREAM: dict(kind='quartzite', color='#eed7b5', alt='#bc894e', tile_m=[2.88, 1.81],
                    roughness=.22, clearcoat=.17, clearcoat_roughness=.17, seed=991),
        't12-olive': dict(scene['materials'][LACQUER], color='#575839'),
        SAGE: dict(color='#82937b', roughness=.52),
        't12-sage-trim': dict(color='#91a18a', roughness=.45),
        't12-sage-panel': dict(color='#7c8d75', roughness=.56),
        CANE: dict(color='#edc58e', alt='#653f24', kind='cane', roughness=.71, tile_m=[.30, .30], seed=89),
        BRONZE: dict(color='#a06c38', metallic=.72, roughness=.32),
        STEEL: dict(color='#c3c9cb', kind='brushed', params=[.36], roughness=.36, metallic=.56, normal=.12),
        GRAPHITE: dict(color='#24292b', roughness=.41, metallic=.18),
        't12-display': dict(color='#c6f1ff', roughness=.32, emission=.32),
    })
    _floors(scene, kit)
    _worktops(scene)
    _fridge(scene, kit)
    _wardrobes(scene, kit)
    _porch_and_steps(scene, kit)
    _register(scene, 'careBed', 'Home ICU bed', 'raised', care_bed(scene, kit))
    scene['assets'].update(kit.assets)
