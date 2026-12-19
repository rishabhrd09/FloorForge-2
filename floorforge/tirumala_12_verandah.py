"""Lanterns, chik blinds and outdoor seating for Tirumala 12."""
from __future__ import annotations

from math import pi

from shapely.geometry import LineString, Point

from .bp2_verandah_style import _beam_owned, _lathe, add_coffee_table, add_veranda_bench
from .scene_kit import Kit, extrude
from .tirumala_12_paving import finish_paving
from .tirumala_12_shared import SAGE, PEACOCK, JADE, ROSE, CREAM, RUG, CHALK, BRASS, TEAK, CANE

IRON = 't11-bronze-matte'
DARK = 't11-teak-dark'
OPAL = 't12-opal'
BLUE = 't12-cerulean'


def _lantern(k, x, y, z, f, owner, pendant=False):
    """Blown opal globe, stepped brass shade and crook on the north-facing piers."""
    def rod(a, b, r, mat):
        _beam_owned(k, a, b, r, mat, f, 'fixture', owner)

    if pendant:
        ceiling = z + .57
        rod((x, y, ceiling - .028), (x, y, ceiling), .077, BRASS)
        rod((x, y, z+.18), (x, y, ceiling-.028), .009, IRON)
    else:
        rod((x, y, z+.225), (x+.026, y, z+.225), .075, IRON)
        rod((x+.025, y, z+.225), (x+.282, y, z+.278), .015, BRASS)
        rod((x+.022, y, z+.175), (x+.17, y, z+.254), .008, IRON)
        x += .275
        rod((x, y, z+.179), (x, y, z+.284), .013, IRON)
    _lathe(k, (x, y, z), [(0, .117), (.134, .117), (.134, .13), (.107, .138),
           (.067, .159), (.038, .191), (.03, .209), (0, .209)], BRASS, f, 'fixture', 20, owner)
    k.node(k.sphere, OPAL, (x, y, z), (.099, .099, .143), floor=f, role='fixture', owner=owner)
    rod((x, y, z-.151), (x, y, z-.136), .034, BRASS)
    k.light((x, y, z-.17), 6.8, '#ffdf9e', 'exterior')


def _colonnade(k, scene, height):
    # Retain wall and column geometry. Swap the old cylinders at the selected
    # light points, including their light sources to avoid doubling output.
    columns = [n for n in scene['nodes'] if n['role'] == 'post' and n['material'] == 't11-stucco-white']
    scene['nodes'][:] = [n for n in scene['nodes'] if not (
        (n['owner'] == 't11/facade-sconces' and n['position'][0] > 12)
        or (n['owner'] == 'outside_gully/t11-sconces' and n['position'][2] > 1.5)
    )]
    scene['lights'][:] = [l for l in scene['lights'] if not (
        l['kind'] in ('exterior', 'wall') and (
            (l['position'][0] > 12 and l['position'][2] > 1.4 and 1.9 < l['position'][1] < 8.3)
            or (11 < l['position'][0] < 11.3 and l['position'][1] > 14.6 and l['position'][2] < 2)
        )
    )]
    # Keep the existing hidden entrance lights from washing out the white jambs.
    for light in scene['lights']:
        x, y, z = light['position']
        if light['kind'] == 'wall' and x > 9.6 and 3.4 < y < 15.15 and z < 2:
            light['power_w'] = 2.5
    for col in columns:
        x, y, _ = col['position']
        f = col['floor']
        _lantern(k, x + col['scale'][0]/2, y, f*height + 2.09, f, col['owner'] + '/lantern')
    for y in (14.6456, 12.64, 10.12):
        _lantern(k, 11.033, y, 2.22, 0, 'outside_gully/lantern')
    for y in (5.05, 7.39):
        _lantern(k, 11.06, y, 2.36, 0, 'verandah/pendant', True)

    # Slender woven bamboo screens rolled up above seated eye lines.
    for f, room in enumerate(('verandah', 'u_large_terrace')):
        row = sorted((n for n in columns if n['floor'] == f), key=lambda n: n['position'][1])
        for a, b in zip(row, row[1:]):
            x = a['position'][0]
            y0 = a['position'][1] + a['scale'][1]/2 + .026
            y1 = b['position'][1] - b['scale'][1]/2 - .026
            top = f*height + 2.852
            bottom = top - (.24 if f else .20)
            owner = room + '/chik'
            k.rect((x-.027, y0, bottom, x+.027, y1, top), CANE, f, 'blind', owner=owner)
            _beam_owned(k, (x, y0, bottom), (x, y1, bottom), .053, TEAK, f, 'blind', owner)
            for dy in (y0+.13, y1-.13):
                k.rect((x-.032, dy-.014, bottom, x+.032, dy+.014, top), DARK, f, 'blind', owner=owner)
                _beam_owned(k, (x, dy-.014, bottom), (x, dy+.014, bottom), .056, BRASS, f, 'blind', owner)


def _textiles(k, scene):
    for n in scene['nodes']:
        room = n['owner'].split('/')[0]
        if room not in ('verandah', 'covered_entry', 'u_large_terrace', 's_open_terrace'):
            continue
        if n['material'] == 'bp2-cushion-sand':
            n['material'] = ROSE if 'jhoola' in n['owner'] else PEACOCK
        elif n['material'] == 'bp2-cushion-sage':
            n['material'] = PEACOCK
        elif n['material'] == 'bp2-cushion-ivory':
            n['material'] = SAGE if 'chair' in n['owner'] else CREAM
        elif n['role'] == 'rug' and n['material'] == 'bp2-rug':
            n['material'] = RUG
            x, y, z = n['position']
            w, d, h = n['scale']
            for side in (-1, 1):
                for inset, width, mat in ((.024, .023, PEACOCK), (.063, .012, ROSE), (.085, .008, SAGE)):
                    long_x = w > d
                    dx, dy = (side*(w/2-inset), 0) if long_x else (0, side*(d/2-inset))
                    size = (width, d, .0015) if long_x else (w, width, .0015)
                    k.node(k.cube, mat, (x+dx, y+dy, z+h/2+.0007), size, floor=n['floor'],
                           role='rug', owner=room + '/woven-border')


def _space_verandah_chairs(scene: dict, dy: float = -0.35) -> None:
    """Shift verandah/lounge-chair-2 slightly East (keeping tirumala-11 untouched) so the turned
    teak & marble drinks stand sits cleanly centered between both angled lounge chairs (>= 6.5 cm gap)."""
    for n in scene['nodes']:
        if n.get('floor') == 0 and n.get('owner') == 'verandah/lounge-chair-2':
            n['position'][1] = round(n['position'][1] + dy, 6)
        elif n.get('id') == 'verandah/lounge-rug':
            n['position'][1] = round(n['position'][1] + dy / 2.0, 6)
            n['scale'][1] = round(n['scale'][1] + abs(dy), 6)
    for table, key in (('furniture', 'footprint'), ('colliders', 'polygon')):
        for item in scene.get(table, []):
            if item.get('id') == 'verandah/lounge-chair-2' and key in item:
                item[key] = [[p[0], round(p[1] + dy, 6)] for p in item[key]]


def _tea_seating(k, height):
    def register(room, kind, f, footprint):
        owner = room + '/' + kind
        k.obstacle(footprint, f, owner)
        k.furniture.append(dict(id=owner, floor=f, kind=kind, room_id=room,
                                footprint=list(footprint.exterior.coords)[:-1]))

    # Small drinks stand centered cleanly between the two spaced verandah lounge chairs.
    x, y, z = 11.08, 7.216, .035
    owner = 'verandah/drinks-stand'
    _lathe(k, (x, y, z), [(0, 0), (.121, 0), (.12, .038), (.063, .074), (.035, .139),
           (.035, .375), (.076, .442), (.138, .47), (0, .47)], TEAK, 0, 'furniture', 24, owner)
    k.node(k.cyl, CHALK, (x, y, z+.482), (.152, .152, .024), floor=0, role='furniture', owner=owner)
    for sign in (-1, 1):
        cx = x + sign*.066
        k.node(k.cyl, BRASS, (cx, y, z+.497), (.061, .061, .006), floor=0, owner=owner)
        _lathe(k, (cx, y, z+.5), [(0, 0), (.026, 0), (.044, .08), (.037, .08),
               (.021, .009), (0, .009)], JADE, owner=owner)
        k.node(k.cyl, DARK, (cx, y, z+.564), (.034, .034, .003), floor=0, owner=owner)
    register('verandah', 'drinks-stand', 0, Point(x, y).buffer(.154, 12))

    for room, f, x, y in (('u_large_terrace', 1, 7.406, 1.905), ('s_open_terrace', 2, 11.13, 6.248)):
        start = len(k.nodes)
        footprint = add_coffee_table(k, (x, y), .26, f, room + '/tea-table', f*height + .055)
        for n in k.nodes[start:]:
            if n['material'] == 'bp2-ceramic':
                n['material'] = JADE
        register(room, 'tea-table', f, footprint)
    room = 's_open_terrace'
    footprint = add_veranda_bench(k, (7.24, 3.98), pi, 1.76, .49, 2, room+'/sun-bench', height*2+.042)
    register(room, 'sun-bench', 2, footprint)
    for z in (.54, .64, .74):
        k.rect((6.36, 4.194, 2*height+z, 8.12, 4.232, 2*height+z+.054), TEAK,
               2, 'furniture', owner=room+'/sun-bench')
    for x in (6.432, 8.048):
        k.rect((x-.022, 4.15, 2*height+.39, x+.022, 4.194, 2*height+.798), DARK,
               2, 'furniture', owner=room+'/sun-bench')


def _number_plate(k):
    # A small glazed house number, inset inside the width of the walk-gate pier.
    x, y, z = 10.2413, -.022, .98
    owner = 't7-east-gate-pier/number'
    k.rb((x, y-.011, z), (.284, .022, .239), BRASS, role='detail', owner=owner)
    k.rb((x, y-.024, z), (.271, .009, .226), BLUE, role='detail', owner=owner)
    for stroke in (
        [(-.086, .044), (-.051, .072), (-.051, -.072)],
        [(-.083, -.072), (-.021, -.072)],
        [(.01, .038), (.018, .058), (.037, .071), (.068, .071), (.088, .059), (.095, .032),
         (.087, .01), (.011, -.072), (.098, -.072)]
    ):
        mesh = extrude(LineString(stroke).buffer(.008, quad_segs=4), 0, .006)
        k.node(k.asset(mesh), CHALK, (x, y-.028, z), rot=(pi/2, 0, 0), floor=0, owner=owner)


def furnish_verandah(k: Kit, scene: dict, building: dict, height: float) -> None:
    scene['materials'][OPAL] = dict(color='#ffdf9e', roughness=.28, emission=1.4, lumen_scale=6)
    scene['materials'][BLUE] = dict(color='#285880', roughness=.44, clearcoat=.18)
    for n in scene['nodes']:
        if n['owner'] == 'caregiver_north_door' and n['role'] == 'door':
            n['material'] = BLUE
    _number_plate(k)
    _colonnade(k, scene, height)
    finish_paving(k, scene)
    _space_verandah_chairs(scene)
    _textiles(k, scene)
    _tea_seating(k, height)
    for i, node in enumerate(k.nodes):
        node['id'] = f"t12_verandah_{node['owner'].split('/')[-1]}_{i}"
