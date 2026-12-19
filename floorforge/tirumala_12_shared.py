"""Lake City interiors for Tirumala 12, in the local metre frame of Tirumala 11.

Only decorate existing surfaces and furnishings. All added details are model
geometry so the same joinery, flowers and artwork appear in offline GLB exports.
"""
from __future__ import annotations

from collections import defaultdict
from math import cos, pi, sin, tau

import numpy as np
import trimesh
from shapely.geometry import Polygon

from .bp2_verandah_style import _LocalFrame, _lathe
from .scene_kit import Kit, extrude

PREFIX = 't12_shared_'
SAGE, PEACOCK, ROSE, HONEY, MOSS, CHALK, JADE, LACQUER, CREAM, RUG = (
    PREFIX + name for name in ('sage', 'peacock', 'rose', 'honey', 'moss', 'porcelain',
                               'celadon', 'kitchen_sage', 'linen', 'dhurrie')
)
TEAK, BRASS, CANE = 't11-teak-warm', 't11-brass-champagne', 't11-cane-weave'
MATERIALS = {
    SAGE: dict(color='#91ac99', roughness=.93, kind='fabric'),
    PEACOCK: dict(color='#1b5b5e', roughness=.85, kind='fabric'),
    ROSE: dict(color='#c9596a', roughness=.86, kind='fabric'),
    HONEY: dict(color='#e9a444', roughness=.77),
    MOSS: dict(color='#427550', roughness=.79),
    CHALK: dict(color='#fffaf2', roughness=.23, clearcoat=.32),
    JADE: dict(color='#317976', roughness=.23, clearcoat=.38),
    LACQUER: dict(color='#72988a', roughness=.45, clearcoat=.16),
    CREAM: dict(color='#fff8e9', roughness=.93, kind='fabric'),
    RUG: dict(color='#ecdebe', alt='#739987', roughness=.96, kind='rug'),
}


def _sprigs(k: Kit, flat: bool) -> list:
    """Batch petals, foliage and stems by pigment for a relief or vase bouquet."""
    parts = defaultdict(list)
    blank = trimesh.creation.icosphere(subdivisions=1)

    def oval(mat, p, radii, angle=0., tilt=0.):
        shape = blank.copy().apply_scale(radii)
        shape.apply_transform(trimesh.transformations.euler_matrix(0, tilt, angle))
        parts[mat].append(shape.apply_translation(p))

    if flat:
        # Design a shallow inlaid panel in local XY, then stand it on edge.
        for i, (x, y, r) in enumerate(((-.106, .054, .043), (.012, .159, .055), (.112, -.009, .036))):
            p = np.array([0., -.224, .001])
            end = np.array([x, y, .001])
            parts[MOSS].append(trimesh.creation.cylinder(radius=.004, sections=6, segment=[p, end]))
            for j in range(4):
                side = (-1) ** (i + j)
                at = p + (end - p) * (.18 + j * .185)
                oval(MOSS if j % 2 else LACQUER, at + [side*.033, .021, .002],
                     (.050, .016, .0025), side*.60)
            for j in range(8):
                a = tau*j/8
                oval(ROSE if i != 2 else HONEY, (x+r*.55*cos(a), y+r*.55*sin(a), .005),
                     (r*.56, r*.30, .0025), a)
            oval(HONEY, (x, y, .007), (r*.36, r*.36, .003))
    else:
        for i in range(9):
            a = i * 2.40
            spread = .132 * (i/8)**.5
            p = np.array([.015*cos(a), .015*sin(a), .165])
            end = np.array([spread*cos(a), spread*sin(a), .415 - spread*.65 + .023*sin(2*a)])
            parts[MOSS].append(trimesh.creation.cylinder(radius=.0025, sections=6, segment=[p, end]))
            for j, sign in enumerate((-1, 1)):
                b = a + sign*.71
                at = p + (end-p)*(.30 + j*.22)
                oval(MOSS if j else LACQUER, at + [.053*cos(b), .053*sin(b), .018],
                     (.071, .025, .008), b, -.31)
            for j in range(6):
                b = tau*j/6 + a
                oval(ROSE if i % 3 else CHALK, end + [.021*cos(b), .021*sin(b), .009],
                     (.028, .017, .011), b, -.46)
            oval(HONEY, end + [0, 0, .016], (.014, .014, .014))
    result = []
    for mat, meshes in parts.items():
        batch = trimesh.util.concatenate(meshes)
        if flat:
            batch.apply_transform(trimesh.transformations.rotation_matrix(pi/2, (1, 0, 0)))
        result.append((k.asset(batch, smooth=True), mat))
    return result


def _bouquet(k, flowers, xyz, owner, size=1.0, floor=0):
    profile = [(0, 0), (.066, 0), (.072, .026), (.092, .085), (.086, .13),
               (.048, .17), (.044, .201), (.051, .209), (.037, .209), (.035, .17), (0, .157)]
    _lathe(k, xyz, np.array(profile)*size, JADE, floor=floor, owner=owner)
    x, y, z = xyz
    for h, r in ((.022, .073), (.206, .052)):
        k.node(k.cyl, BRASS, (x, y, z + h*size), (r*size, r*size, .006*size),
               floor=floor, owner=owner)
    for key, mat in flowers:
        k.node(key, mat, xyz, (size,)*3, floor=floor, owner=owner)


def _art(k, relief, x, y, z, size, angle, owner, hue=ROSE, floor=0):
    for key, mat in relief:
        k.node(key, hue if mat == ROSE else mat, (x, y, z), (size, 1., size),
               rot=(0, 0, angle), floor=floor, owner=owner, role='decor')


def _drapery(k, n):
    # A serpentine cross-section replaces the original solid curtain block,
    # within its existing envelope. Set the sheer behind the folds.
    north = n['owner'].startswith('drawing_room')
    if n['material'] == 'curtain_sheer_ivory':
        n['position'][0], n['scale'][0] = 10.895, .012
        return
    if n['material'] != 'curtain_taupe_drape':
        return
    u = np.linspace(-.5, .5, 81)
    front = .37*np.cos(u*10*tau)
    path = list(zip(u, front - .075)) + list(zip(u[::-1], front[::-1] + .075))
    if north:
        path = [(v, u) for u, v in path]
    n['asset'] = k.asset(extrude(Polygon(path), -.5, .5))
    n['material'] = SAGE


def _reupholster(k, scene, relief):
    # The two living prints in 11 were in front of the alcove. Hang them
    # against the actual west wall so the space behind the chair stays clear.
    prints = {'drawing_room/art': (1., 0.), 'living_hall/t11-art': (1.31, 0.),
              'home_icu/art': (.93, pi/2)}
    accents = {'t9-art-terra': ROSE, 't9-art-sage': JADE, 't9-art-ochre': HONEY,
               't11-art-warm-stone': JADE, 't11-art-ochre': ROSE}
    for n in scene['nodes']:
        owner, mat, name = n['owner'], n['material'], n['id']
        x, y, z = n['position']
        if owner in prints:
            if owner == 'living_hall/t11-art':
                n['position'][1] += .778
            if mat in accents:
                size, angle = prints[owner]
                n['material'] = CREAM
                _art(k, relief, x + .011*sin(angle), n['position'][1] - .016*cos(angle),
                     z, size, angle, owner, accents[mat])
        elif owner in ('drawing_room/north-curtain', 'home_icu/east-curtain'):
            _drapery(k, n)
        elif owner == 'drawing_room/sofa':
            n['material'] = {'bp2-cushion-sage': PEACOCK, 'bp2-cushion-sand': ROSE,
                             'sofa_taupe_boucle': CREAM, 'bp2-cushion-ivory': CREAM}.get(mat, mat)
        elif owner == 'living_hall/dual-sofa':
            n['material'] = {'sofa_terracotta_velvet': SAGE, 'bp2-cushion-sage': PEACOCK,
                             'bp2-cushion-sand': PEACOCK, 'bp2-cushion-ivory': CREAM}.get(mat, mat)
        elif owner.startswith(('living_hall/accent-chair-', 'home_icu/companion-recliner')):
            n['material'] = {'bp2-cushion-ivory': CREAM, 'bp2-cushion-sand': PEACOCK}.get(mat, mat)
        elif name in ('drawing_room/area-rug', 'home_icu/area-rug'):
            n['material'] = RUG
        elif owner == 'dining_hall':
            n['material'] = {'t11-linen-ivory': SAGE, 't11-linen-taupe': PEACOCK,
                             't11-linen-oatmeal': ROSE}.get(mat, mat)
        elif owner == 'home_icu/nightstand-n' and mat == 'bp2-ceramic':
            n['material'] = JADE
        elif owner == 'home_icu/tv-wall' and mat in ('bp2-cushion-sage', 'bp2-ceramic'):
            n['material'] = JADE
        elif owner in ('drawing_room', 'living_hall') and mat == 'bp2-ceramic':
            n['material'] = JADE


def _greenery(k):
    """A floor palm beside the west chair and herbs in the kitchen window."""
    for x, y, z, size, owner in ((4.84, 12.998, .009, 1., 'living_hall/palm'),
                                 (1.89, 1.222, .865, .33, 'kitchen/herbs')):
        pos = (x, y, z)
        profile = [(0, 0), (.13, 0), (.14, .014), (.181, .28), (.182, .318),
                   (.163, .318), (.16, .272), (0, .272)]
        _lathe(k, pos, np.array(profile)*size, CHALK, owner=owner)
        k.node(k.cyl, BRASS, (x, y, z+.295*size), (.183*size, .183*size, .016*size),
               floor=0, owner=owner)
        k.node(k.cyl, 'soil', (x, y, z+.285*size), (.164*size, .164*size, .019*size),
               floor=0, owner=owner)
        for i in range(15):
            a, u = i*2.4, i/14
            h, r = .48+.53*u, .21-.16*u
            centre = (x+r*cos(a)*size, y+r*sin(a)*size, z+h*size)
            tilt = .32+.89*u
            k.node(k.sphere, LACQUER if i%3 == 1 else MOSS, centre,
                   (.198*size, .057*size, .016*size), (0, -tilt, a), floor=0, owner=owner)
            f = _LocalFrame(k, (x, y), a, z, owner=owner)
            f.rod(.038*size, 0, .284*size, r*size, 0, h*size, .006*size, MOSS, 'decor')


def _lounge(k, flowers):
    # A plain dhurrie keeps the open lounge continuous. Only the bolsters have bindings.
    for sign in (-1, 1):
        for dx in (-.360, -.330, .330, .360):
            k.node(k.cyl, PEACOCK, (7.650+dx, 11.354+sign*.893, .515),
                   (.079, .079, .012), (0, pi/2, 0), floor=0, owner='living_hall/dual-sofa')
    for y in (10.619, 11.339, 12.059):
        k.node(k.cube, CANE, (4.692, y, .410), (.003, .642, .175),
               floor=0, owner='living_hall/tv-75in-console')
    for x in (7.538, 8.078, 8.618):
        k.node(k.cube, CANE, (x, 7.589, .391), (.47, .003, .152), floor=0, owner='home_icu/tv-wall')
    # A pair of fluted table lamps flank the screen. All slim shades sit
    # inside the console depth and below the picture.
    for y in (10.42, 12.26):
        frame = _LocalFrame(k, (4.534, y), 0, .565, owner='living_hall/console-lamp')
        frame.cyl(0, 0, .018, .087, .036, BRASS)
        _lathe(k, (4.534, y, .597), [(0, 0), (.057, 0), (.087, .084), (.065, .151),
               (.022, .185), (.022, .22), (0, .22)], JADE, owner=frame.owner)
        _lathe(k, (4.534, y, .790), [(.142, 0), (.099, .187), (.093, .187),
               (.136, 0), (.142, 0)], 't11-warm-glow', owner=frame.owner)
        for h, r in ((.228, .143), (.410, .10)):
            frame.cyl(0, 0, h, r, .008, BRASS)
        k.light((4.58, y, .902), 6., '#ffe3ba', 'lamp')
    for x, y in ((6.11, 11.745), (9.14, 10.97), (5.153, 6.12)):
        f = _LocalFrame(k, (x, y), .12, .415 if x > 6 else .781,
                        owner='home_icu/south-console' if x < 6 else 'living_hall/books')
        for i, mat in enumerate((PEACOCK, ROSE)):
            f.box(0, 0, .018 + .036*i, (.244, .184, .036), mat, 'detail')
            f.box(-.003, -.003, .018 + .036*i, (.242, .182, .024), CREAM, 'detail')
    _bouquet(k, flowers, (9.119, 11.384, .432), 'drawing_room/coffee-table-top', 1.03)
    _bouquet(k, flowers, (5.14, 6.55, .781), 'home_icu/south-console', .81)
    # A low urli of floating marigolds on the living table.
    for i in range(7):
        a = tau*i/7
        k.node(k.sphere, HONEY if i%2 else ROSE, (6.126+.079*cos(a), 11.354+.079*sin(a), .477),
               (.038, .038, .032), floor=0, role='decor', owner='living_hall/urli')


def _dining(k, flowers, relief, H):
    # Recessed garden panels with a scalloped arch and a gilt inner edge.
    arc = []
    for t in np.linspace(0., pi, 85):
        r = .32 + .028*abs(sin(7*t))
        arc.append((r*cos(t), .23 + r*sin(t)))
    panel = Polygon([(-.32, -.595), (.32, -.595)] + arc)
    trim = extrude(panel, 0, .008)
    inset = extrude(panel.buffer(-.014), 0, .010)
    turn = trimesh.transformations.rotation_matrix(pi/2, (1, 0, 0))
    trim_key = k.asset(trim.apply_transform(turn))
    inset_key = k.asset(inset.apply_transform(turn))
    for y, accent in ((5.22, ROSE), (6.20, JADE), (7.18, ROSE)):
        owner = 'double-height-shaft'
        k.node(k.cube, TEAK, (4.796, y, 1.91), (.042, .827, 1.66), floor=0, owner=owner)
        k.node(k.cube, PEACOCK, (4.748, y, 1.91), (.011, .764, 1.55), floor=0, owner=owner)
        for key, mat in ((trim_key, BRASS), (inset_key, CREAM)):
            k.node(key, mat, (4.742, y, 1.91), rot=(0, 0, -pi/2), floor=0, owner=owner)
        _art(k, relief, 4.732, y, 1.88, 1.92, -pi/2, owner, accent)
    # The bridge art hangs on the outside of the study and upper lobby walls.
    for level, x, y, angle in ((1, 5.731, 5.65, -pi/2), (2, 3.37, 9.052, pi)):
        f = _LocalFrame(k, (x, y), angle, level*H + 1.56, level, 'gallery/lotus')
        for off, hue in ((-.47, JADE), (.47, ROSE)):
            f.box(off, -.014, 0, (.81, .028, 1.07), TEAK, 'decor')
            f.box(off, -.03, 0, (.75, .010, 1.01), CREAM, 'decor')
            _art(k, relief, *f.at(off, -.035), f.z, 1.79, angle, f.owner, hue, level)
    f = _LocalFrame(k, (3.703, 6.523), 0, .764, owner='dining_hall')
    f.box(0, 0, .002, (.272, 1.61, .004), PEACOCK, 'detail')
    for sx in (-.111, .111):
        f.box(sx, 0, .005, (.008, 1.60, .002), HONEY, 'detail')
    _bouquet(k, flowers, (3.703, 6.523, .768), 'dining_hall', .94)
    for dx in (-.232, .232):
        for dy in (-.438, .438):
            f.cyl(dx, dy, .005, .143, .008, CANE, 'detail')
            f.cyl(dx, dy, .016, .118, .014, CHALK, 'detail')
            f.cyl(dx, dy, .024, .102, .003, JADE, 'detail')
            f.cyl(dx, dy, .026, .096, .003, CHALK, 'detail')
            f.box(dx, dy, .034, (.135, .067, .013), SAGE, 'detail')
            f.box(dx, dy, .042, (.021, .068, .004), BRASS, 'detail')
            f.cyl(dx, dy*.555, .045, .039, .09, JADE, 'detail')


def _kitchen(k, scene, H):
    owner = 'kitchen/modular-kitchen'
    for n in scene['nodes']:
        if n['owner'] != owner or n['material'] != 't11-kitchen-cashmere':
            continue
        n['material'] = LACQUER
        x, y, z = n['position']
        w, depth, height = n['scale']
        side = -1 if '/prep-' in n['id'] else 1
        f = _LocalFrame(k, (x, y + side*depth/2), 0, z, owner=owner)
        for sign in (-1, 1):
            f.box(0, side*.006, sign*(height/2-.024), (w-.014, .012, .036), LACQUER, 'detail')
            f.box(sign*(w/2-.025), side*.006, 0, (.036, .012, height-.084), LACQUER, 'detail')
        for offset in (-.057, .057):
            f.box(offset, side*.017, 0, (.010, .034, .012), BRASS, 'detail')
        f.box(0, side*.035, 0, (.148, .014, .012), BRASS, 'detail')

    # Matching ribbed cane shades on the two existing island light points.
    for x in (3.72, 4.44):
        f = _LocalFrame(k, (x, 4.138), 0, 2.013, owner='kitchen/island-pendant')
        f.rod(0, 0, .251, 0, 0, H-2.172, .006, 't11-bronze-matte', 'fixture')
        f.cyl(0, 0, .245, .038, .062, BRASS, 'fixture')
        _lathe(k, (x, 4.138, f.z), [(.194, 0), (.172, .125), (.119, .198), (.048, .232),
               (.026, .225), (.11, .186), (.162, .117), (.184, 0), (.194, 0)], CANE,
               role='fixture', owner=f.owner)
        f.cyl(0, 0, .006, .196, .012, BRASS, 'fixture')
        f.cyl(0, 0, -.001, .177, .004, 't11-warm-glow', 'fixture')
        k.light((x, 4.138, 1.953), 10., '#ffe7c7', 'lamp')
    # Earthenware, lidded spice pots, and a bowl of fresh citrus.
    for z in (1.512, 1.872):
        for x, mat, h in ((3.641, JADE, .129), (3.77, CHALK, .094)):
            f = _LocalFrame(k, (x, 1.08), 0, z, owner=owner)
            f.cyl(0, 0, h/2, .048, h, mat, 'detail')
            f.cyl(0, 0, h+.009, .05, .018, TEAK, 'detail')
            f.cyl(0, 0, h+.027, .012, .018, BRASS, 'detail')
    _lathe(k, (3.84, 4.138, .902), [(0, 0), (.085, 0), (.165, .077),
           (.165, .095), (.154, .095), (.075, .019), (0, .019)], JADE, owner=owner)
    for i in range(7):
        a = tau*i/7
        k.node(k.sphere, HONEY if i%3 else MOSS, (3.84+.093*cos(a), 4.138+.093*sin(a), 1.0),
               (.04, .04, .045), floor=0, role='decor', owner='kitchen/citrus')
    k.node(k.sphere, HONEY, (3.84, 4.138, 1.033), (.054, .054, .055),
           floor=0, role='decor', owner='kitchen/citrus')


def _utility(k):
    """Dress the original pantry shelves and laundry counter within their footprints."""
    for level in range(4):
        shelf = _LocalFrame(k, (.762, 4.794), 0, .49 + level*.5, owner='store')
        if level in (0, 3):
            for x in (-.423, 0, .423):
                shelf.rbox(x, 0, .151, (.37, .389, .302), CANE, .026, 'decor')
                shelf.box(x, 0, .295, (.38, .396, .023), TEAK, 'decor')
                shelf.box(x, -.197, .168, (.093, .008, .024), BRASS, 'decor')
        else:
            for j, color in enumerate((CHALK, JADE, CHALK, JADE, CHALK)):
                x, h = (j-2)*.244, .24 if j % 2 else .29
                shelf.cyl(x, 0, h/2, .092, h, color, 'decor')
                shelf.cyl(x, 0, h+.013, .098, .026, TEAK, 'decor')
                shelf.cyl(x, 0, h+.04, .022, .028, BRASS, 'decor')
    washer = _LocalFrame(k, (.634, 2.34), -pi/2, 0, owner='wash_area')
    washer.rod(0, 0, .415, 0, .024, .415, .218, 't11-bronze-matte', 'fixture')
    washer.rod(0, .024, .415, 0, .035, .415, .179, 'blackglass', 'fixture')
    washer.rod(-.194, 0, .725, -.194, .024, .725, .039, BRASS, 'fixture')
    for i, col in enumerate((SAGE, CREAM, SAGE)):
        washer.rbox(0, -.32, .918+i*.066, (.402, .33, .066), col, .02, 'decor')
    basin = _LocalFrame(k, (.37, 1.68), -pi/2, .885, owner='wash_area')
    basin.rbox(0, 0, .013, (.51, .363, .026), CHALK, .012, 'fixture')
    basin.rbox(0, 0, .024, (.47, .319, .01), 't11-jaisalmer-pale', .009, 'fixture')
    basin.rod(0, -.225, 0, 0, -.225, .246, .017, BRASS, 'fixture')
    basin.rod(0, -.225, .234, 0, -.041, .234, .015, BRASS, 'fixture')
    basin.rod(0, -.041, .19, 0, -.041, .234, .016, BRASS, 'fixture')


def furnish_shared(k: Kit, scene: dict, building: dict, H: float) -> None:
    """Fit the common rooms without altering walls, openings or walking surfaces."""
    scene['materials'].update({key: dict(value) for key, value in MATERIALS.items()})
    # Replace only two table ornaments with fresh stems, retaining the trays.
    scene['nodes'][:] = [n for n in scene['nodes'] if (n['owner'], n['material']) not in {
        ('drawing_room', 'bp2-ceramic'), ('dining_hall', 't11-planter-sandstone')}]
    flowers, relief = _sprigs(k, False), _sprigs(k, True)
    start = len(k.nodes)
    _reupholster(k, scene, relief)
    _lounge(k, flowers)
    _dining(k, flowers, relief, H)
    _kitchen(k, scene, H)
    _greenery(k)
    _utility(k)
    for idx, n in enumerate(k.nodes[start:]):
        n['id'] = f"{PREFIX}{n['owner'].replace('/', '_')}_{idx}"
