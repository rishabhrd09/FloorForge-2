"""Flowers and terrace planting for Tirumala 12, in the model's Z-up metres."""
from __future__ import annotations

import math
import random
from collections import defaultdict

import numpy as np
import trimesh

from .scene_kit import Kit


_PREFIX = 't12_garden_'
_NORTH = math.pi / 2   # Local X follows the rail. Local -Y faces the street.
_EAST = 0.0
_COLOURS = {
    'myrtle': '#30633a', 'lime': '#739844', 'pink': '#d72573', 'blush': '#ff77a3',
    'coral': '#ed5349', 'peach': '#ff987d', 'jasmine': '#fff8de',
}
_FLOWERS = [('pink', 'blush'), ('coral', 'peach'), ('blush', 'jasmine')]


def _cascade(k: Kit, variant: int) -> dict[str, str]:
    """One metre of trailing stems. Batch folded leaves and bracts by colour.

    The vine silhouettes are actual exportable meshes. Small wind-animated
    annuals in the soil behind them use the Lake City viewer's plant library.
    """
    rng = random.Random(12000 + variant)
    rand = rng.uniform
    vertices, faces = defaultdict(list), defaultdict(list)

    def patch(layer, points, triangles):
        start = len(vertices[layer])
        vertices[layer].extend(points)
        faces[layer].extend(tuple(start + i for i in tri) for tri in triangles)

    def leaf(p, az, pitch, length):
        side = np.array((-math.sin(az), math.cos(az), 0)) * length * .32
        axis = np.array((math.cos(az), math.sin(az), pitch)) * length
        mid = p + axis * .46
        ridge = mid + (0, 0, length * .11)
        patch(rng.choice(('myrtle', 'myrtle', 'lime')),
              [p, mid - side, ridge, mid + side, p + axis],
              [(0, 1, 2), (0, 2, 3), (2, 1, 4), (3, 2, 4)])

    def flower(p, az, tilt):
        # Three papery coloured bracts cup the tiny ivory flower.
        base = p - (0, -.028, .026)
        patch('myrtle', [base - (.003, 0, 0), base + (.003, 0, 0), p], [(0, 1, 2)])
        across = np.array((math.cos(az), math.sin(az), 0))
        up = np.array((-math.sin(az)*math.sin(tilt), math.cos(az)*math.sin(tilt), math.cos(tilt)))
        normal = np.cross(across, up)
        size, phase = rand(.031, .054), rand(0, math.tau)
        for i in range(3):
            a = phase + i * math.tau / 3
            axis = (across * math.cos(a) + up * math.sin(a)) * size
            side = (up * math.cos(a) - across * math.sin(a)) * size * .56
            mid = p + axis * .48 + normal * size * .33
            patch(rng.choice(('petal', 'petal', 'highlight')),
                  [p, mid - side, p + axis + normal * size * .38, mid + side],
                  [(0, 1, 2), (0, 2, 3)])
        tip = p + normal * size * .29
        patch('jasmine', [tip - across*.007, tip + across*.007, tip + up*.010, tip - up*.009],
              [(0, 1, 2), (1, 0, 3)])

    for i in range(13):
        x = (i - 6) * .071 + rand(-.016, .016)
        reach = rand(.18, .26)
        long = i in ((1, 3, 8, 9) if variant else (2, 6, 7, 11))
        drop = rand(.38, .62) if long else rand(.04, .28)
        bend, height = rand(-.093, .093), rand(.065, .15)
        steps = 13 if long else 9
        for j in range(steps + 1):
            t = j / steps
            p = np.array((x + bend * t + .017 * math.sin(t * 8 + i),
                          -.015 - reach * (1 - (1 - t)**4),
                          height * math.sin(math.pi * min(1, t * 1.6)) - drop * t**2))
            if j:
                w = np.array((.003, 0., 0.))
                patch('myrtle', [last - w, last + w, p + w, p - w], [(0, 1, 2), (0, 2, 3)])
                leaf(p, math.pi * (j % 2) + rand(-.7, .7), rand(-.7, .25), rand(.057, .098))
                if t < .83 or rng.random() < .6:
                    leaf(p, rand(-2.9, -.2), rand(-.78, .65), rand(.065, .116))
                if (j + i) % 3 == 0 or j == steps:
                    flower(p + (0, -.028, .026), rand(-1, 1), rand(-.36, 1.05))
            last = p

    return {m: k.asset(trimesh.Trimesh(vertices=vs, faces=faces[m], process=False),
                       key=f'{_PREFIX}vine_{variant}_{m}') for m, vs in vertices.items()}


def plant_garden(k: Kit, scene: dict, building: dict, H: float) -> None:
    """Dress existing rails, pots and lawn edges without touching the floor plan."""
    mats = scene['materials']
    for name, color in _COLOURS.items():
        mats[_PREFIX + name] = dict(color=color, roughness=.76, double_sided=True)
    mats[_PREFIX + 'clay'] = dict(color='#bd6a4c', roughness=.81, kind='render', seed=82)
    mats[_PREFIX + 'celadon'] = dict(color='#42807a', roughness=.26, clearcoat=.4)
    mats[_PREFIX + 'chalk'] = dict(color='#f9f7ef', roughness=.56, kind='render', seed=13)
    vines = [_cascade(k, i) for i in range(2)]
    plants = scene['vegetation']
    # Separate seed ranges preserve each plant along the street when boxes change upstairs.
    seed = 1226

    def grow(ident, f, x, y, z, species, size, colour=None):
        nonlocal seed
        plant = dict(id=_PREFIX + ident, species=species, floor=f, scale=size,
                     seed=seed, position=[round(v, 4) for v in (x, y, z)])
        if colour:
            plant['options'] = {'color': colour}
        plants.append(plant)
        seed += 1

    def cascade(ident, f, x, y, z, angle, length, drop, palette, variant):
        petal, highlight = _FLOWERS[palette]
        for layer, key in vines[variant].items():
            material = {'petal': petal, 'highlight': highlight}.get(layer, layer)
            k.node(key, _PREFIX + material, (x, y, z), (length, 1, drop), (0, 0, angle),
                   floor=f, role='landscape', name=f'{ident}_{layer}', owner=ident)

    def window_box(label, f, x, y, base, angle, width, drop, palette=0, variant=0, finish='chalk'):
        ident = _PREFIX + label
        if f:
            # Two bronze shelves cantilever from the coping under the outside boxes.
            for i, offset in enumerate((-.34*width, .34*width)):
                px = x + math.cos(angle)*offset + math.sin(angle)*.026
                py = y + math.sin(angle)*offset - math.cos(angle)*.026
                k.node(k.cube, 't11-bronze-matte', (px, py, base - .011), (.034, .132, .022),
                       (0, 0, angle), floor=f, role='detail', name=f'{ident}_shelf_{i}', owner=ident)
        for part, size, lift, mat in (
            ('body', (width, .202, .132), .066, _PREFIX + finish),
            ('lip', (width + .019, .217, .028), .146, _PREFIX + finish),
            ('soil', (width - .034, .172, .007), .1635, 'soil'),
        ):
            k.node(k.cube, mat, (x, y, base + lift), size, (0, 0, angle),
                   floor=f, role='landscape', name=f'{ident}_{part}', owner=ident)
        if drop:
            cascade(ident, f, x, y, base + .167, angle, width, drop, palette, variant)
        # Keep the clay pots on the verandah wall, with grasses in the two
        # bays away from the corner. Street and alley boxes remain flowering.
        rng = random.Random(ident)
        for i, u in enumerate((-.32, .02, .31)):
            size = rng.uniform(.49, .71) * min(1.06, width)
            shade = rng.choice((('white', 'pink'), ('red', 'pink'), ('white', 'white', 'pink'))[palette])
            offset = width * (u + rng.uniform(-.05, .05))
            px, py = x + math.cos(angle)*offset, y + math.sin(angle)*offset
            if drop:
                grow(f'{label}_flowers_{i}', f, px, py, base + .127, 'flower_clump', size, shade)
            else:
                grow(f'{label}_grass_{i}', f, px, py, base + .155, 'grass_ornamental', .28)
        grow(f'{label}_spray', f, x, y, base + .16, 'grass_ornamental', .27)

    # The central bay stays low to keep the view from the home care room.
    for i, (y, length, fall) in enumerate(((4.23, .72, .74), (5.79, .84, 0), (7.40, .79, 0))):
        window_box(f'verandah_{i}', 0, 12.134, y, 1.29, _NORTH, length, fall, i % 2, i % 2, 'clay')
    for i, y in enumerate((9.50, 11.75, 13.98)):
        window_box(f'gully_{i}', 0, 12.14, y, 1.22, _NORTH, 1.28, .82, (2, 0, 1)[i], i % 2)
    # Position the street-facing boxes in front of the sliding gate's travel.
    for i, x in enumerate((.78, 2.13, 3.48, 4.83)):
        window_box(f'arrival_{i}', 0, x, .024, 1.288, _EAST, .82, .72, (1, 2, 0, 1)[i], i % 2)

    # Each stepped terrace has just one hanging box by its north-east corner.
    for f in (1, 2):
        window_box(f'north_{f}_0', f, 12.322, .9144*f + .79, f*H + .45,
                   _NORTH, .84, .78, variant=f % 2)

    # Seat inherited pots and their plants together, clear of the stepped
    # parapet, pilasters and the raised north timber deck.
    for n in scene['nodes']:
        if n['owner'] == 't11/terrace-pot-f2-0':
            n['position'][0] = 11.27
        elif n['owner'].startswith('outside_gully/t11-pot-'):
            n['position'][0] = 11.90
        elif n['owner'] in ('u_large_terrace/boug-0', 's_open_terrace/boug-0'):
            n['position'][0] = 11.88
            if n['floor'] == 2:
                n['position'][2] += .02
        elif n['owner'] in ('u_large_terrace/boug-1', 's_open_terrace/boug-1'):
            n['position'][1] = .9144*n['floor'] + .28
    for p in plants:
        ident = p['id']
        if ident == 't11/terrace-pot-f2-0/bloom':
            p['position'][0] = 11.27
        if ident.startswith('outside_gully/t11-pot-'):
            p['position'][0] = 11.90
            p['scale'] = .57
        elif ident.startswith('t11/terrace-pot-'):
            p.update(species='grass_ornamental', scale=.36)
            p.pop('options', None)
        elif ident.startswith('t11-veg-trough-'):
            p.update(species='grass_ornamental', scale=.42)
            p.pop('options', None)
            if ident.endswith(('0a', '0b')):
                p['position'][0] = 11.88
                if p['floor'] == 2:
                    p['position'][2] += .02
            else:
                mid = 3.048 if p['floor'] == 1 else 5.4864
                p['position'][:2] = [mid + (-.27 if ident.endswith('a') else .27), .9144*p['floor'] + .28]
        elif ident == 't11-veg-gully-boug-nw':
            p['position'] = [11.90, 14.69, .27]
        elif ident == 't11-veg-ver-flower-w':
            p['position'] = [11.75, 7.75, .045]
        elif ident == 't11-veg-icu-monstera':
            p['scale'] = .39
        elif ident == 't11-veg-ver-flower-e':
            p['position'] = [11.75, 3.91, .045]

    seed = 1318
    for i, y in enumerate((4.51, 7.06)):
        grow(f'lawn_rose_{i}', 0, 11.76, y, .045, 'rose_bush', .68, 'pink')
        grow(f'lawn_lily_{i}', 0, 11.74, y + (-.16 if i == 0 else .16), .045, 'amaryllis', .60)
    for i, y in enumerate((10.26, 10.58, 11.46, 11.94, 12.48, 13.32, 13.82, 14.23)):
        grow(f'border_{i}', 0, 11.996, y, .012, 'flower_clump', .50, 'white' if i % 3 else 'pink')

    # Fill only the three existing grass strips on the house side of the roads.
    # Their turf sits 46 mm above road level. Leave the gate sweeps, curb,
    # walkway and the two separate pots between the north borders clear.
    if scene['context'].get('gardenFrontage'):
        _, _, road, xmax, *_ = scene['bounds']
        for bed, (x, y, angle, length) in enumerate((
            (xmax + .23, 3.62, _NORTH, 2.37),
            (xmax + .23, 10.02, _NORTH, 3.56),
            (.84, -.195, _EAST, 3.54),
        )):
            for i, offset in enumerate(np.linspace(0, length, round(length / .30) + 1)):
                px, py = x + math.cos(angle)*offset, y + math.sin(angle)*offset
                species, scale, shade = (
                    ('croton', .58, None), ('flower_clump', .72, 'white'),
                    ('rose_bush', .56, 'pink'), ('grass_ornamental', .31, None),
                    ('flower_clump', .73, 'red'), ('flower_clump', .64, 'pink'),
                    ('amaryllis', .58, None),
                )[(i + bed*2) % 7]
                grow(f'verge_{bed}_{i}', 0, px, py, road + .046, species, scale, shade)

    # Turned urns anchor the climbers to the paving and bring the Lake City
    # garden's blue-green glaze to the shaded terrace edges.
    profile = [(0, 0), (.13, 0), (.13, .028), (.115, .048), (.17, .13),
               (.195, .228), (.18, .30), (.144, .355), (.144, .37), (.162, .385),
               (.162, .41), (.134, .41), (.133, .365), (0, .365)]
    urn = k.asset(trimesh.creation.revolve(profile, sections=28), _PREFIX + 'urn', smooth=True)

    def pot(label, f, x, y, size, finish):
        ident = _PREFIX + label
        base = f * H + .028
        k.node(urn, _PREFIX + finish, (x, y, base), (size,)*3, floor=f, role='landscape',
               name=ident, owner=ident)
        k.node(k.cyl, 'soil', (x, y, base + .373*size), (.13*size, .13*size, .016*size),
               floor=f, role='landscape', name=ident + '_soil', owner=ident)
        return round(base + .38*size, 4)

    for f, corner, x, y in ((1, 'nw', 11.60, 7.80), (1, 'se', 1.44, 1.32),
                            (2, 'w', 11.27, 9.41), (2, 'se', 2.44, 2.19)):
        label = f'f{f}_boug_{corner}'
        top = pot(label, f, x, y, 1.09, 'celadon')
        plant = next(p for p in plants if p['id'] == f't11-veg-f{f}-boug-{corner}')
        plant.update(position=[x, y, top], species='monstera', scale=.46)
        plant.pop('options', None)
    for i, (f, x, y, species, scale, finish) in enumerate((
        (0, 11.76, 6.25, 'areca', .49, 'celadon'),
        (0, 11.80, 5.32, 'croton', .92, 'clay'),
        (1, 11.52, 1.56, 'areca', .72, 'clay'),
        (1, 9.33, 1.39, 'croton', .73, 'celadon'),
        (2, 11.21, 14.75, 'areca', .72, 'clay'),
        (2, 8.82, 2.33, 'strelitzia', .67, 'celadon'),
    )):
        top = pot(f'urn_{i}', f, x, y, .90 if not f else 1.15, finish)
        grow(f'urn_plant_{i}', f, x, y, top, species, scale)
