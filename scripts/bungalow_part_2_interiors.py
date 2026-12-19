"""Bungalow Part 2 interior finishes, in the existing furniture frames (metres, Z up)."""
from __future__ import annotations

from dataclasses import dataclass
from math import atan2, ceil, cos, hypot, pi, sin

import numpy as np
import trimesh
from shapely.geometry import LineString, Point, Polygon, box

from floorforge.model import sha
from floorforge.scene_kit import extrude
from scripts.bungalow_part_2_windows import FRONT_WINDOWS


@dataclass(frozen=True)
class Scheme:
    name: str
    cloth: str
    lacquer: str
    limewash: str
    paintings: int

    @property
    def textile(self):
        return 'bp2-' + self.name + '-linen'

    @property
    def cabinet(self):
        return 'bp2-' + self.name + '-lacquer'

    @property
    def plaster(self):
        return 'bp2-' + self.name + '-wash'


SCHEMES = {
    'g-master': Scheme('sage', '#73957d', '#82937b', '#d3dfce', 3),
    'g-guest': Scheme('clay', '#c57358', '#e1c5ae', '#eed7c7', 2),
    'f-bed3': Scheme('lagoon', '#307475', '#416963', '#bdd4cc', 1),
    'f-bed4': Scheme('marigold', '#d6a353', '#999e7d', '#eee0c1', 2),
}
DRESSINGS = {'g-mdress': 'g-master', 'f-dress3': 'f-bed3'}
FLOORS = {
    **dict.fromkeys((*SCHEMES, *DRESSINGS, 'g-office'), 'ivory'),
    **dict.fromkeys(('g-drawing', 'f-lounge', 'g-puja'), 'pearl'),
    **dict.fromkeys(('g-mbath', 'g-gbath', 'f-bath3', 'f-bath4', 'g-pantry', 'g-gstore'), 'sand'),
}
# Module, surface, slab tones, vein, joint and gloss. Slight changes in tone
# and grain break the repeat across adjacent large slabs.
STONES = {
    'ivory': (1.60, 'quartzite', ('#f0e2cc', '#eddfca', '#f3e6d2'), '#b39772', '#bcae9b', .29),
    'pearl': (1.20, 'marble', ('#f6f4ed', '#efefeb', '#f3f1eb'), '#a99f91', '#b7b5b0', .24),
    'sand': (.60, 'stone', ('#e1d6c5', '#ded3c2', '#e3d8c9'), '#ad9a82', '#b4a693', .68),
}
FLOOR_NAMES = {'ivory': 'Ivory quartzite · 1,600 mm', 'pearl': 'Pearl marble · 1,200 mm',
               'sand': 'Honed sand limestone · 600 mm'}

TEAK, WALNUT, BRASS = 'bp2-teak', 'bp2-teak-dark', 'bp2-brass'
CANE, IVORY, WHITE = 'bp2-blond-cane', 'bp2-wardrobe-ivory', 'bp2-bed-linen'
STONE, GLAZE, HONEY = 'bp2-ivory-0', 'bp2-celadon', 'bp2-marigold-linen'


def prepare_interiors(scene, adder):
    materials = scene['materials']
    materials.update({
        WHITE: dict(color='#fffbf3', kind='fabric', roughness=.96, seed=93),
        IVORY: dict(color='#f3efe7', roughness=.41),
        CANE: dict(color='#e5bd87', alt='#774829', kind='cane', tile_m=[.36, .36], roughness=.72, seed=47),
        GLAZE: dict(color='#2b625c', roughness=.22, clearcoat=.53),
        'bp2-shade': dict(color='#ffe4ba', kind='fabric', roughness=.88, emission=.36),
        'bp2-silver-glass': dict(color='#d0d8d7', roughness=.15, metallic=.64),
        'bp2-bedroom-rug': dict(color='#e8d8be', alt='#b5a182', kind='rug', roughness=.98, seed=105),
        'bp2-bedroom-drape': dict(color='#eee8dd', alt='#ddd4c4', roughness=.96, texture='fabric',
                                  kind='fabric', seed=107, params=[115]),
        'bp2-forest': dict(color='#264d44', roughness=.8),
        'bp2-sky': dict(color='#f6e6ce', roughness=.89),
        'bp2-inlay': dict(kind='marble', color='#6d776d', alt='#e1d4b7', roughness=.36, seed=318),
    })
    for i, scheme in enumerate(SCHEMES.values()):
        materials[scheme.textile] = dict(color=scheme.cloth, kind='fabric', roughness=.93, seed=202+i)
        materials[scheme.cabinet] = dict(color=scheme.lacquer, roughness=.43)
        materials[scheme.plaster] = dict(color=scheme.limewash, kind='render', normal=.10, roughness=.86)
    for style, (_, kind, tones, vein, grout, rough) in STONES.items():
        materials[f'bp2-{style}-joint'] = dict(color=grout, roughness=.8)
        for i, tone in enumerate(tones):
            materials[f'bp2-{style}-{i}'] = dict(
                kind=kind, color=tone, alt=vein, seed=236+i, roughness=rough, normal=.15,
                tile_m=[3.75+i*.48, 2.80+i*.29], clearcoat=.10 if style != 'sand' else 0,
                clearcoat_roughness=.25, roughness_scale=1.6 if style == 'pearl' else 1.)

    # One soft, pinched pillow mesh, reused for bedding and seat pads.
    pillow = trimesh.creation.uv_sphere(radius=1., count=[24, 32])
    p = pillow.vertices.copy()
    p = np.sign(p) * np.abs(p) ** [.42, .60, .44]
    p[:, 1] *= 1. - .21 * (p[:, 0]**4 + p[:, 2]**4)
    pillow.vertices = .5*p
    adder.asset(pillow, 'bp2-pillow', smooth=True)

    # Rounded cloth returns on both sides of the bed. The narrow woven bands
    # use the same cross section, so they follow the drape at every width.
    half = [(0, .006), (.11, .003), (.20, .008), (.35, 0), (.437, .005), (.469, .002),
            (.484, -.005), (.494, -.023), (.499, -.050), (.5, -.09), (.5, -.245)]
    path = [(-x, y) for x, y in half[:0:-1]] + half
    blanket = extrude(LineString(path).buffer(.009, quad_segs=4), -.5, .5)
    adder.asset(blanket, 'bp2-throw', smooth=True)
    adder.asset(trimesh.creation.torus(major_radius=.034, minor_radius=.005,
                                      major_sections=32, minor_sections=10), 'bp2-ring', smooth=True)


def refresh_textiles(scene, building):
    """Reupholster only the existing seats and carpets, without editing shared materials."""
    sage, lagoon = SCHEMES['g-master'].textile, SCHEMES['f-bed3'].textile
    finishes = {
        'g-drawing/sofa': {'fabric': WHITE, 'fabric-dark': sage},
        'g-drawing/armchair-1': {'fabric': sage, 'fabric-dark': WHITE},
        'g-drawing/diwan': {'hb-print': WHITE, 'fabric': sage, 'fabric-dark': HONEY},
        'f-lounge/sofa': {'hb-print': WHITE, 'hb-cane': CANE, 'hb-bamboo': TEAK},
        'f-lounge/armchair-1': {'hb-print': lagoon, 'hb-cane': CANE, 'hb-bamboo': TEAK},
        'g-office/officer-desk': {'hb-cane': CANE},
    }
    rooms = {r['id']: r for r in building['spaces']}
    nodes = {n['id']: n for n in scene['nodes']}
    for item in scene['editables']:
        if item['id'] not in finishes:
            continue
        mapping = finishes[item['id']]
        parts = [nodes[k] for k in item['nodeIds']]
        for n in parts:
            n['material'] = mapping.get(n['material'], n['material'])
        item['anchorHash'] = sha({'room': rooms[item['roomId']]['clear'], 'nodes': parts})
    # The original carpets are unnamed world-space meshes. Check their room
    # before changing the fabric so unrelated rugs keep their finish.
    for n in nodes.values():
        if n['role'] != 'rug' or n['material'] != 'hb-carpet':
            continue
        vertices = np.array(scene['assets'][n['asset']]['vertices'])
        centre = Point(*vertices[:, :2].mean(axis=0))
        for rid in ('g-drawing', 'g-office', 'f-lounge'):
            room = rooms[rid]
            if room['floor'] == n['floor'] and Polygon(np.array(room['clear'])/1000).covers(centre):
                n['material'] = 'bp2-bedroom-rug'
                break


def curtain_linings(scene, adder, window_rooms):
    """Folded inner linen on the original curtain rails. Keep every outward-facing panel."""
    pleats = LineString([(x, .013*cos(x*12*pi)) for x in np.linspace(-.5, .5, 97)])
    cloth = adder.asset(extrude(pleats.buffer(.0016, quad_segs=2), 0, 1), smooth=True)
    for n in list(scene['nodes']):
        if n['material'] != 'bp2-bedroom-drape' or n['owner'] not in window_rooms:
            continue
        room = window_rooms[n['owner']]
        v = np.array(scene['assets'][n['asset']]['vertices'])
        lo, hi = v.min(axis=0), v.max(axis=0)
        x, y, _ = (lo+hi)/2
        if hi[0]-lo[0] > hi[1]-lo[1]:
            angle, y = 0, hi[1]+.016
        elif room == 'f-bed4':
            angle, x = -pi/2, hi[0]+.016
        else:
            angle, x = pi/2, lo[0]-.016
        level = n['floor']
        bottom = level*scene['floor_height']+.046
        span = max(hi[:2]-lo[:2])-.012
        for start, end, mat in ((bottom, bottom+.065, SCHEMES[room].textile),
                                (bottom+.065, hi[2], 'bp2-bedroom-drape')):
            adder.node(cloth, mat, (x, y, start), (span, 1, end-start), (0, 0, angle),
                       level, 'curtain', owner=n['owner'] if n['owner'] in FRONT_WINDOWS else room+'/linen')


def _grid(lo, hi, pitch):
    # Centre the grid in the room with equal cuts on the two outside edges.
    count = ceil(round((hi-lo)/pitch, 6))
    start = (lo + hi - count*pitch) / 2
    for i in range(count):
        yield max(lo, start+i*pitch+.0015), min(hi, start+(i+1)*pitch-.0015)


def finish_floors(scene, building, adder):
    """Work only on named indoor finishes. No shared material or floor level changes."""
    floors = {n['owner']: n for n in scene['nodes'] if n['id'] == n['owner']+'/floor'}
    # Retire only the drawing room's old border. The dining border is separate.
    scene['nodes'][:] = [n for n in scene['nodes'] if not (
        n['owner'] == 'g-drawing' and n['material'] == 'floor-marble-border')]
    for room in building['spaces']:
        rid = room['id']
        if rid not in FLOORS:
            continue
        style, level = FLOORS[rid], room['floor']
        pitch = STONES[style][0]
        slab = floors[rid]
        bounds = np.array(scene['assets'][slab['asset']]['vertices'])
        x0, y0, base = bounds.min(axis=0)
        x1, y1, top = bounds.max(axis=0)
        shape = Polygon(np.array(room['clear'])/1000.)
        if not shape.equals_exact(box(x0, y0, x1, y1), 1e-6, normalize=True):
            raise ValueError(f'{rid} no longer has a rectangular floor')
        # Keep the original slab ID and lower face, recess its grout bed by 1 mm.
        slab.update(material=f'bp2-{style}-joint', asset=adder.asset(extrude(shape, base, top-.001)))
        field = shape
        if rid in ('g-drawing', 'f-lounge'):
            for inset, width, mat in ((.165, .039, 'bp2-inlay'), (.226, .008, BRASS)):
                band = shape.buffer(-inset, join_style='mitre').difference(
                    shape.buffer(-inset-width, join_style='mitre'))
                adder.poly_mesh(band, top-.001, top, mat, level, 'finish', f'{rid}/inlay-{mat}', rid)
                field = field.difference(band)
        for i, (a, b) in enumerate(_grid(x0, x1, pitch)):
            for j, (c, d) in enumerate(_grid(y0, y1, pitch)):
                tile = box(a, c, b, d)
                if field is not shape:
                    tile = field.intersection(tile)
                tone = (i + j*2 + i*j + level) % 3
                adder.poly_mesh(tile, top-.001, top, f'bp2-{style}-{tone}', level, 'finish',
                                f'{rid}/tile-{i}-{j}', rid)
    return {rid: FLOOR_NAMES[style] for rid, style in FLOORS.items()}


def _upright(f, outline, depth, thickness, mat, role='detail', u=0., z=0.):
    key = f.a.asset(extrude(outline, -thickness/2, thickness/2))
    f.a.node(key, mat, (*f.at(u, depth), f.z+z), rot=(pi/2, 0, f.rot),
             floor=f.floor, role=role, owner=f.owner)


def _arch(width, bottom, top, radius):
    """Panel with two radiused top corners, from a low curve to a semicircle."""
    r = min(radius, width/2)
    points = [(-width/2, bottom), (width/2, bottom)]
    for side, start in ((1, 0), (-1, pi/2)):
        for a in np.linspace(start, start+pi/2, 25):
            points.append((side*(width/2-r)+r*cos(a), top-r+r*sin(a)))
    return Polygon(points).simplify(1e-6)


def _pad(f, u, v, z, size, mat, tilt=0.):
    f.a.node('bp2-pillow', mat, (*f.at(u, v), f.z+z), size, (tilt, 0, f.rot),
             f.floor, 'furniture', owner=f.owner)


def _turned(f, u, v, z, profile, mat, role='detail'):
    f.a.lathe((*f.at(u, v), f.z+z), profile, mat, f.floor, role, sections=36, owner=f.owner)


def wardrobe(f, width, scheme, depth=.57, corner=0.):
    """Recessed toe, arched cane doors with cast ring pulls and flush loft cupboards."""
    # Keep the case and every fitting inside the registered depth, including handles.
    front = depth-.045
    f.box(0, depth/2, .053, (width-.08, depth-.145, .086), WALNUT)
    f.box(0, (front-.016)/2, 1.389, (width, front-.036, 2.59), TEAK)
    f.box(0, depth/2, 2.703, (width, depth-.034, .038), WALNUT)
    f.box(0, front-.002, 2.273, (width, .033, .014), BRASS, 'detail')
    # A blank return behind the perpendicular cupboard keeps every door accessible.
    span = width-.064-corner
    count = max(2, round(span/.515))
    pitch = span/count
    panel = _arch(pitch-.098, .787, 2.195, .32)
    edge = panel.buffer(.010, join_style='mitre').difference(panel)
    for i in range(count):
        x = corner/2 + (i-(count-1)/2)*pitch
        f.rbox(x, front-.012, 1.182, (pitch-.006, .024, 2.155), scheme.cabinet, .004)
        _upright(f, panel, front+.003, .006, CANE, u=x)
        _upright(f, edge, front+.006, .009, BRASS, u=x)
        f.rbox(x, front-.012, 2.481, (pitch-.006, .024, .392), IVORY, .005)
        f.box(x, front+.002, 2.316, (.102, .005, .008), BRASS, 'detail')
        # Fine vertical reeds on the lower solid panels.
        for u in np.linspace(x-pitch/2+.062, x+pitch/2-.062, 11):
            f.cyl(u, front, .433, .007, .521, scheme.cabinet, 'detail')
        f.a.node(f.a.cyl, BRASS, (*f.at(x, front+.012), f.z+1.09), (.027, .027, .014),
                 (pi/2, 0, f.rot), f.floor, 'detail', owner=f.owner)
        f.a.ball((*f.at(x, front+.023), f.z+1.09), (.013, .014, .013), BRASS,
                 f.floor, 'detail', owner=f.owner)
        f.a.node('bp2-ring', BRASS, (*f.at(x, front+.033), f.z+1.061),
                 rot=(pi/2, 0, f.rot), floor=f.floor, role='detail', owner=f.owner)


def dressing_cupboards(scene, building, adder, frame):
    """Re-face both dressing rooms using their actual case footprints and front directions."""
    rooms = {r['id']: r for r in building['spaces']}
    for item in scene['editables']:
        rid = item['roomId']
        if rid not in DRESSINGS or not item['id'].split('/')[-1].startswith('wardrobe'):
            continue
        old = set(item['nodeIds'])
        adder.nodes[:] = [n for n in adder.nodes if n['id'] not in old]
        x0, y0, x1, y1 = Polygon(item['footprint']).bounds
        if x1-x0 > y1-y0:
            origin, angle, width, depth = ((x0+x1)/2, y0), 0, x1-x0, y1-y0
        else:
            left = item['pivot'][0] < Polygon(rooms[rid]['clear']).centroid.x/1000
            origin = (x0 if left else x1, (y0+y1)/2)
            angle, width, depth = -pi/2 if left else pi/2, y1-y0, x1-x0
        level = item['floor']
        f = frame(adder, origin, angle, level*scene['floor_height'], level, item['id'])
        start = len(adder.nodes)
        wardrobe(f, width, SCHEMES[DRESSINGS[rid]], depth, corner=.6 if angle == 0 else 0.)
        parts = adder.nodes[start:]
        item.update(nodeIds=[n['id'] for n in parts], anchorHash=sha({'room': rooms[rid]['clear'], 'nodes': parts}))


def _landscape(f, width, scheme):
    """A continuous cut-paper landscape split across one, two or three framed panels."""
    count = scheme.paintings
    pitch = (width+.055)/count
    h = .77 if count == 3 else .86
    z = 1.986
    sky = 'bp2-sky'
    warm = scheme.name in ('clay', 'marigold')
    sun = 'bp2-clay-linen' if warm else HONEY
    layers = ['bp2-marigold-wash', 'bp2-sage-linen', scheme.textile, 'bp2-forest']
    if warm:
        layers[1] = 'bp2-clay-lacquer'
    # Draw against one common horizon, then clip to each mount.
    shapes = [(Point(.046 if count == 3 else -.39, z+.134).buffer(.112, 24), sun)]
    for j, mat in enumerate(layers):
        ridge = [(x, z+.095-.089*j + .078*sin(4.8*x+1.74*j+count) + .036*cos(9*x-1.2*j))
                 for x in np.linspace(-1.25, 1.25, 80)]
        shapes.append((Polygon([(-1.25, z-.5), *ridge, (1.25, z-.5)]), mat))
    for i in range(count):
        x = (i-(count-1)/2)*pitch
        w = pitch-.065
        for inset, depth, t, mat in ((0, .043, .045, WALNUT), (.013, .067, .005, BRASS),
                                     (.019, .070, .003, WHITE), (.063, .073, .003, sky)):
            f.box(x, depth, z, (w-inset*2, t, h-inset*2), mat, 'wall-panel')
        window = box(x-w/2+.063, z-h/2+.063, x+w/2-.063, z+h/2-.063)
        for layer, (geom, mat) in enumerate(shapes):
            part = geom.intersection(window)
            if part.area > 1e-6:
                _upright(f, part, .075+layer*.0013, .0012, mat, 'wall-panel')
        if (count == 3 and i != 1) or scheme.name == 'marigold':
            # Botanical silhouettes in front of the hills, as on Tirumala's prints.
            sign = 1 if i == 0 else -1
            dx = sign*.085
            foot = z-h/2+.069
            f.rod(x+dx, .084, foot, x-dx*.48, .084, z+.164, .004, WALNUT, 'wall-panel')
            for j in range(6):
                t = (j+1)/6
                side = sign*(-1)**j
                u = x+dx*(1-1.48*t)+.042*side
                height = foot+(z+.164-foot)*t+.032
                f.a.ball((*f.at(u, .087), f.z+height), (.074, .003, .029),
                         'bp2-forest' if j >= 3 else 'bp2-sage-wash', f.floor, 'wall-panel',
                         (0, -.64*side, f.rot), f.owner)


def bed(f, width, length, scheme, bench):
    # The plaster surround and artwork stay on the wall when editing the bed.
    hw = width+1.15
    niche = _arch(hw, .095, 2.89, .64)
    _upright(f, niche, .014, .016, scheme.plaster, 'wall-panel')
    line = niche.buffer(-.048).difference(niche.buffer(-.059))
    _upright(f, line, .024, .004, BRASS, 'wall-panel')
    _landscape(f, width, scheme)
    # Arched cane back and an upholstered lumbar rail on a low, inset teak plinth.
    head = _arch(width+.112, .09, 1.37, .29)
    field = _arch(width+.019, .52, 1.319, .245)
    _upright(f, head, .072, .080, WALNUT, 'furniture')
    _upright(f, field, .116, .011, CANE, 'furniture')
    _upright(f, field.buffer(.012).difference(field), .121, .014, BRASS)
    f.rbox(0, .144, .712, (width+.055, .082, .48), scheme.textile, .029)
    mid = length/2+.08
    f.box(0, mid, .106, (width-.19, length-.22, .188), WALNUT)
    f.rbox(0, mid, .227, (width+.115, length+.077, .099), TEAK, .028)
    f.rbox(0, mid, .277, (width+.085, length+.045, .009), BRASS, .003)
    f.rbox(0, mid, .306, (width+.105, length+.061, .051), WALNUT, .016)
    f.rbox(0, mid+.03, .439, (width-.018, length-.069, .224), WHITE, .069)
    f.rbox(0, length*.64+.071, .557, (width+.024, length*.72, .12), WHITE, .042)
    for sign in (-1, 1):
        _pad(f, sign*.24*width, .302, .787, (width*.47, .224, .496), WHITE, .22)
        _pad(f, sign*.225*width, .481, .734, (width*.405, .197, .389), scheme.textile, .20)
    _pad(f, 0, .643, .729, (.669, .153, .25), HONEY if scheme.name != 'marigold' else 'bp2-clay-linen', .19)
    _pad(f, 0, .827, .624, (width+.02, .208, .09), WHITE)
    # The blanket and selvedges bend continuously over the mattress.
    for off, band, mat in ((0, .562, scheme.textile), (-.236, .021, WHITE), (-.20, .008, WHITE),
                           (.196, .011, HONEY), (.231, .029, WHITE)):
        lift = .004 if off else 0.
        f.a.node('bp2-throw', mat, (*f.at(0, length*.84+.08+off), f.z+.63+lift),
                 (width+.031+2*lift, 1, band), (pi/2, 0, f.rot), f.floor, 'furniture', owner=f.owner)
    if bench:
        v, w = length+.44, width*.78
        _pad(f, 0, v, .425, (w, .42, .148), scheme.textile)
        f.rbox(0, v, .344, (w-.042, .385, .041), TEAK, .013)
        for sign in (-1, 1):
            x = sign*(w/2-.082)
            f.rbox(x, v, .176, (.063, .342, .312), WALNUT, .019)
            f.box(x, v, .053, (.065, .345, .036), BRASS, 'detail')
        f.box(0, v, .173, (w-.185, .253, .024), TEAK)


def rug(adder, bounds, level, z, owner, scheme):
    x0, y0, x1, y1 = bounds
    adder.rect((x0, y0, z+.009, x1, y1, z+.019), 'bp2-bedroom-rug', level, 'rug', owner=owner)
    for inset, line, mat in ((.035, .012, scheme.textile), (.077, .035, scheme.textile), (.126, .014, WHITE)):
        outer = box(x0+inset, y0+inset, x1-inset, y1-inset)
        edge = outer.difference(outer.buffer(-line, join_style='mitre'))
        adder.poly_mesh(edge, z+.019, z+.020, mat, level, 'rug', owner=owner)


def nightstand(f, u, v, scheme):
    # Slim inset cane drawer, stone top, and a turned celadon lamp.
    for dx in (-.19, .19):
        for dy in (-.147, .147):
            f.rod(u+dx, v+dy, .311, u+1.10*dx, v+1.08*dy, .023, .018, WALNUT)
            f.cyl(u+dx*1.10, v+dy*1.08, .034, .019, .045, BRASS, 'detail')
    f.rbox(u, v, .397, (.476, .39, .216), TEAK, .016)
    f.box(u, v+.196, .397, (.424, .012, .158), CANE, 'detail')
    f.box(u, v+.211, .402, (.126, .018, .015), BRASS, 'detail')
    f.rbox(u, v, .52, (.50, .42, .032), STONE, .010)
    _turned(f, u, v, .536, [(0, 0), (.068, 0), (.070, .019), (.097, .075), (.1, .114),
                            (.088, .159), (.046, .195), (.036, .22), (.036, .239), (0, .239)],
            GLAZE if scheme.name in ('sage', 'marigold') else IVORY, 'fixture')
    f.cyl(u, v, .799, .021, .062, BRASS, 'fixture')
    _turned(f, u, v, .814, [(.163, 0), (.168, 0), (.115, .211), (.109, .211), (.163, 0)],
            'bp2-shade', 'fixture')
    for height, radius in ((.543, .07), (.815, .169), (1.024, .116)):
        f.cyl(u, v, height, radius, .008, BRASS, 'fixture')
    f.a.light((*f.at(u, v), f.z+.88), 10., color='#ffdfa4', kind='lamp')


def vanity(f, width, scheme):
    f.rbox(0, .235, .762, (width+.03, .444, .036), STONE, .012)
    f.rbox(0, .231, .64, (width, .411, .209), WALNUT, .016)
    for side in (-1, 1):
        x = side*(width/2-.072)
        f.rbox(x, .227, .282, (.06, .373, .539), TEAK, .019)
        f.box(x, .227, .039, (.062, .375, .054), BRASS, 'detail')
        u = side*(width/4-.008)
        f.rbox(u, .448, .64, (width/2-.028, .024, .183), scheme.cabinet, .006)
        f.box(u, .469, .655, (.176, .021, .012), BRASS, 'detail')
        # Pair of opal sconces flanking the rounded mirror.
        sx = side*.497
        f.box(sx, .043, 1.56, (.044, .064, .401), BRASS, 'detail')
        f.cyl(sx, .075, 1.56, .034, .313, 'bp2-shade', 'detail')
    outer = _arch(.84, .87, 2.239, .42)
    inner = outer.buffer(-.022, join_style='mitre')
    _upright(f, outer.difference(inner), .046, .047, BRASS)
    _upright(f, inner, .046, .018, 'bp2-silver-glass', 'mirror')
    # Glazed bud vase, a sprig of eucalyptus and two lidded bottles.
    _turned(f, -.36, .196, .78, [(0, 0), (.055, 0), (.075, .065), (.07, .118), (.032, .162),
                                  (.029, .204), (.038, .217), (0, .217)], GLAZE)
    for sign in (-1, 1):
        f.rod(-.36, .196, .979, -.36+.085*sign, .196, 1.246+.045*sign, .003, 'bp2-forest', 'detail')
        for i in range(4):
            x = -.36+sign*(.022+i*.018+.028*(-1)**i)
            f.a.ball((*f.at(x, .197), f.z+1.063+.053*i+sign*.01), (.048, .013, .024),
                     'bp2-sage-linen', f.floor, 'detail', (0, -.57*sign*(-1)**i, f.rot), f.owner)
    for x, h in ((.282, .10), (.39, .158)):
        f.cyl(x, .206, .78+h/2, .04, h, IVORY, 'detail')
        f.cyl(x, .206, .79+h, .032, .02, BRASS, 'detail')
    f.cyl(0, .78, .054, .193, .086, BRASS)
    f.cyl(0, .78, .23, .214, .279, scheme.textile)
    f.cyl(0, .78, .356, .225, .013, WHITE, 'detail')
    _turned(f, 0, .78, .36, [(0, 0), (.217, 0), (.221, .037), (.215, .063), (.196, .078), (0, .084)],
            scheme.textile, 'furniture')


def chair(f, scheme):
    """Curved lounge shell on a recessed swivel base, within the original chair envelope."""
    f.cyl(0, 0, .07, .264, .119, WALNUT)
    f.cyl(0, 0, .122, .267, .021, BRASS, 'detail')
    f.rbox(0, 0, .235, (.681, .646, .223), scheme.textile, .076)
    curve = [(.316*cos(a), .304*sin(a)) for a in np.linspace(.39, -pi-.39, 50)]
    back = LineString(curve).buffer(.048, quad_segs=8)
    f.a.node(f.a.asset(extrude(back, .31, .767)), scheme.textile, (*f.at(0, 0), f.z),
             rot=(0, 0, f.rot), floor=f.floor, role='furniture', owner=f.owner)
    _pad(f, 0, .053, .376, (.563, .569, .17), WHITE)
    _pad(f, 0, -.142, .607, (.527, .214, .424), WHITE, .18)
    _pad(f, 0, -.007, .552, (.393, .15, .223), scheme.textile, .21)
    return f.poly(-.37, .37, -.36, .36)


def side_table(f, scheme):
    _turned(f, 0, 0, .01, [(0, 0), (.164, 0), (.178, .027), (.151, .089), (.082, .22),
                            (.079, .297), (.148, .47), (.164, .513), (0, .513)], TEAK, 'furniture')
    f.cyl(0, 0, .523, .219, .009, BRASS, 'detail')
    f.cyl(0, 0, .54, .24, .026, STONE)
    for i, cover in enumerate((scheme.cabinet, 'bp2-clay-linen')):
        f.box(0, .007*i, .569+i*.032, (.218-.014*i, .152, .032), cover, 'detail')
        f.box(0, .003+.007*i, .569+i*.032, (.212-.014*i, .151, .023), IVORY, 'detail')


def interior_views(scene, title):
    """Use the same camera positions for the review images and the offline walkthrough."""
    menu = []
    scene['presentation'] = dict(title=title, cameraMenu=menu)

    def view(key, label, eye, target, fov, level=0, ground=0.):
        x, y = eye
        tx, ty, aim = target
        height = level*scene['floor_height']
        eye_z = scene['walk']['eye_height'] + ground
        pos = [x, y, height+eye_z]
        dx, dy = tx-x, ty-y
        scene['cameras'][key] = dict(
            label=label, position=pos, target=[tx, ty, height+aim], fov=fov,
            floor=level, mode='walk', enter_walk=True, eye_height_above_ffl_m=scene['walk']['eye_height'],
            walker=dict(position=pos, yaw_rad=atan2(-dx, dy), pitch_rad=atan2(aim-eye_z, hypot(dx, dy))))
        menu.append(key)

    view('master-bedroom', 'Master bedroom · Sage', (14.42, 8.85), (17.52, 12.01, 1.17), 56)
    view('master-wardrobe', 'Master wardrobe and vanity', (16.04, 10.13), (12.95, 10.22, 1.36), 71)
    view('master-dressing', 'Master dressing room', (15.81, 6.74), (13.80, 5.38, 1.35), 79)
    view('guest-bedroom', 'Guest bedroom · Clay', (14.05, 16.82), (16.39, 14.33, 1.16), 66)
    view('guest-wardrobe', 'Guest wardrobe and vanity', (17.61, 14.58), (14.76, 17.12, 1.32), 63)
    view('bedroom-3', 'Bedroom 3 · Lagoon', (15.87, 8.17), (17.44, 12.12, 1.16), 56, 1)
    view('wardrobe-3', 'Bedroom 3 wardrobe and vanity', (16.04, 11.07), (13.23, 10.47, 1.32), 71, 1)
    view('dressing-3', 'Bedroom 3 dressing room', (15.63, 5.47), (13.22, 6.18, 1.30), 72, 1)
    view('bedroom-4', 'Bedroom 4 · Marigold', (1.46, 11.46), (4.36, 8.77, 1.16), 58, 1)
    view('wardrobe-4', 'Bedroom 4 wardrobe and vanity', (2.24, 9.12), (2.47, 12.35, 1.31), 64, 1)
    view('drawing-hall', 'Drawing room', (6.47, 1.76), (9.27, 5.45, 1.27), 67)
    view('family-lounge', 'Family lounge', (10.43, 11.65), (6.3, 13.02, 1.20), 58, 1)
    view('office', 'Office · Writing desk', (15.19, .83), (17.49, 2.96, 1.19), 67)
    view('office-library', 'Office · Books and cane', (16.06, 3.54), (13.01, 2.05, 1.35), 64)
    view('stair-hall', 'Stair hall · Jaisalmer gold', (11.67, 8.87), (8.03, 8.05, 1.53), 64)
    view('stair-detail', 'Stair hall · Teak and brass', (10.51, 9.26), (8.21, 8.12, 1.26), 67)
    view('stair-return', 'Half landing · Balustrade', (5.82, 7.57), (7.77, 8.68, 2.77), 69, ground=1.80)
    view('entry-steps', 'Veranda · Entry steps', (3.37, -4.31), (2.63, -1.47, .15), 54, ground=-.60)
    view('garden-windows', 'Garden · Front windows', (11.85, -10.55), (11.92, .115, 2.06), 53, ground=-.60)
    view('window-detail', 'Garden · Lotus fanlight', (7.62, -3.96), (8.96, .00, 1.93), 47, ground=-.60)
    view('drawing-windows', 'Drawing hall · Garden windows', (8.96, 3.51), (8.96, .11, 1.66), 66)
    view('window-inside', 'Drawing hall · Teak and brass', (8.10, 2.55), (8.96, .11, 1.76), 65)
    view('office-windows', 'Office · Paired casements', (15.91, 3.58), (16.14, .115, 1.66), 66)
    view('terrace-window', 'Upper terrace · Dressing room', (15.38, 1.47), (14.54, 4.54, 1.98), 62, 1)
