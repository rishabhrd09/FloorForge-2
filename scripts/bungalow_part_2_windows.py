"""Front elevation of Bungalow Part 2. All profiles fit the existing rectangular openings.

Local X runs across a window, positive Y faces the room, and Z starts at the sill.
Dimensions are in metres. All of the added pieces belong to their original opening.
"""
from math import atan2, cos, pi, sin

import numpy as np
import trimesh
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union

from floorforge.scene_kit import extrude


FRONT_WINDOWS = {
    'g-drawing-front-1', 'g-drawing-front-2', 'g-drawing-front-3',
    'g-office-front-1', 'g-office-front-2', 'f-bed4-front', 'f-dress3-front',
}
STONE, SAND = 'bp2-window-stone', 'bp2-jodhpur-trim'
BRONZE, BRASS = 'bp2-window-bronze', 'bp2-brass'
TRIM, TEAK = 'bp2-arch-limestone', 'bp2-teak-dark'
GLASS = 'bp2-garden-glass'


def _panel(f, profile, depth, thickness, material, name=None, role='joinery'):
    """Turn an X/Z profile upright, centred on the given depth."""
    asset = f.a.asset(extrude(profile, -thickness/2, thickness/2))
    f.a.node(asset, material, (*f.at(0, depth), f.z), rot=(pi/2, 0, f.rot),
             floor=f.floor, role=role, owner=f.owner, name=f'{f.owner}/{name}' if name else None)


def _arch(radius, rise, spring, bottom=0):
    points = [(radius*cos(a), spring+rise*sin(a)) for a in np.linspace(0, pi, 73)]
    points[0], points[36], points[-1] = (radius, spring), (0, spring+rise), (-radius, spring)
    if bottom < spring:
        points += [(-radius, bottom), (radius, bottom)]
    return Polygon(points)


def _surround(f, r, rise, spring, wall, paint):
    """Stepped limestone archivolt, reeded jambs and a slim hardwood inner return."""
    top = spring+rise

    def arch(delta):
        return _arch(r+delta, rise+delta, spring)

    # Shaped infill sits entirely within the two corners of the old opening.
    # Keep the two solids separate where they touch at the crown. Continue the
    # original plaster finish on each side, including the 6 mm room lining.
    for side in (-1, 1):
        corner = box(0, spring, side*r, top).difference(arch(0))
        _panel(f, corner, 0, 2*wall, 'wall')
        _panel(f, corner, wall+.003, .006, paint)
    for outer, inner, offset, thickness, mat in (
        (.148, -.003, -.024, .052, TRIM), (.153, .126, -.059, .026, STONE),
        (.116, .107, -.055, .012, SAND), (.046, .012, -.068, .039, STONE),
        (.012, -.006, -.048, .026, BRASS),
    ):
        _panel(f, arch(outer).difference(arch(inner)), -wall+offset, thickness, mat)
    # Line the whole reveal, including its curved soffit, up to the fixed frame.
    _panel(f, arch(0).difference(arch(-.012)), -.013, 2*wall+.026, TRIM, 'reveal')
    _panel(f, arch(-.012).difference(arch(-.053)), -.005, .116, BRONZE, 'outer-frame')
    _panel(f, arch(.077).difference(arch(-.012)), wall+.009, .022, TEAK, 'room-casing')
    _panel(f, arch(.069).difference(arch(.059)), wall+.022, .007, BRASS)
    _panel(f, arch(.023).difference(arch(-.009)), wall+.023, .012, 'bp2-teak')
    _panel(f, arch(-.012).difference(arch(-.025)), wall-.03, .072, TEAK)
    for side in (-1, 1):
        centre = side*(r+.075)
        for x in (-.021, 0, .021):
            f.cyl(centre+x, -wall-.049, spring/2, .008, spring-.245, STONE, 'joinery')
        for z, w, d, h, mat in (
            (.071, .169, .105, .142, STONE), (.154, .176, .115, .024, SAND),
            (spring-.058, .162, .105, .068, STONE), (spring-.012, .186, .123, .024, SAND),
            (spring+.014, .202, .134, .028, STONE),
        ):
            f.box(centre, -wall-d/2, z, (w, d, h), mat, 'joinery')
    key = Polygon([(-.071, top-.018), (.071, top-.018), (.104, top+.155), (-.104, top+.155)])
    _panel(f, key, -wall-.071, .084, STONE, 'keystone')
    _panel(f, key.buffer(-.023, join_style='mitre'), -wall-.116, .009, SAND)
    # Projecting sill, rebated apron and a separate room-side polished stone stool.
    for width, d, z, h, mat in (
        (2*r+.42, .188, -.033, .066, SAND), (2*r+.38, .153, -.077, .022, STONE),
        (2*r+.29, .116, -.111, .046, TRIM), (2*r+.255, .094, -.151, .034, STONE),
    ):
        f.box(0, -wall-d/2, z, (width, d, h), mat, 'sill')
    f.box(0, .017, -.015, (2*r, 2*wall+.034, .030), 'bp2-travertine', 'sill')
    f.box(0, wall+.019, -.039, (2*r+.144, .038, .022), TEAK, 'sill')


def _hood(f, r, top, wall):
    """Tapered corbels carry a shallow, layered cornice with a recessed teak soffit."""
    width = 2*r+.49
    for extra, reach, offset, h, mat in (
        (0, .398, .175, .064, STONE), (.022, .415, .215, .016, BRONZE),
        (.032, .423, .229, .012, BRASS), (.076, .456, .260, .05, TRIM),
        (.098, .467, .295, .020, STONE),
    ):
        f.box(0, -wall-reach/2, top+offset, (width+extra, reach, h), mat, 'window-hood')
    f.box(0, -wall-.217, top+.133, (width-.09, .319, .021), 'bp2-soffit-wood', 'window-hood')
    f.box(0, -wall-.346, top+.120, (2*r+.079, .015, .006), 'bp2-warm-light', 'window-hood')
    # Cross-section in the depth / height plane. Rotate the extrusion onto local X.
    profile = Polygon([(-.026, .132), (-.361, .132), (-.361, .075), (-.311, .059),
                       (-.26, .031), (-.213, -.009), (-.171, -.062), (-.138, -.131),
                       (-.113, -.203), (-.026, -.203)])
    asset = f.a.asset(extrude(profile, -.052, .052))
    for side in (-1, 1):
        x = side*(r+.151)
        f.a.node(asset, TRIM, (*f.at(x, -wall), f.z+top), rot=(pi/2, 0, f.rot+pi/2),
                 floor=f.floor, role='window-hood', owner=f.owner)
        f.box(x, -wall-.044, top-.052, (.128, .078, .366), STONE, 'window-hood')


def _fanlight(f, r, rise, spring):
    """Five tapered lotus petals traced across a fixed elliptical fanlight."""
    rx, rz = r-.053, rise-.053

    def head(dx):
        return _arch(rx-dx, rz-dx, spring, spring)

    _panel(f, head(0), 0, .012, GLASS, 'fanlight', 'glass')
    f.box(0, 0, spring, (2*rx, .115, .058), BRONZE, 'joinery')
    for side in (-1, 1):
        _panel(f, head(0).difference(head(.015)), side*.037, .021, BRASS)
        f.box(0, side*.058, spring, (2*rx, .007, .012), BRASS, 'joinery')

    # Set the tips on the curved rebate. Each petal narrows to a small central sun.
    petals = []
    for angle in np.linspace(pi/10, 9*pi/10, 5):
        for side in (-1, 1):
            points = []
            for t in np.linspace(0, 1, 30):
                radius = .16+.83*t
                a = angle + side*(pi/10)*(.80+.20*sin(pi*t)-.80*t**4)
                points.append((rx*radius*cos(a), spring+rz*radius*sin(a)))
            petals.append(LineString(points).buffer(.0085, quad_segs=3))
    tracery = unary_union(petals)
    hub = _arch(rx*.19, rz*.19, spring, spring)
    for side in (-1, 1):
        _panel(f, tracery, side*.015, .018, 'bp2-antique-gold',
               'lotus-outside' if side < 0 else 'lotus-inside')
        _panel(f, hub, side*.025, .024, BRONZE)
        _panel(f, hub.difference(hub.buffer(-.013)), side*.041, .009, BRASS)
        _panel(f, _arch(rx*.108, rz*.108, spring, spring), side*.046, .015, BRASS)


def _casements(f, r, spring):
    """A pair of outward-opening sashes with inner handles and fixed arched transom."""
    f.box(0, 0, .027, (2*r-.105, .116, .054), BRONZE, 'joinery')
    # A narrow fixed weather stop sits behind the meeting edges, flush with the pulls.
    f.box(0, .026, spring/2, (.021, .009, spring-.058), BRONZE, 'joinery')
    parts = []
    edge, bottom, top = r-.059, .059, spring-.034
    mid = (top+bottom)/2
    # Clear the opposite bead and handle as the two leaves start to rotate.
    half_gap, hinge_y = .005, -.044
    for side in (-1, 1):
        mark = len(f.a.nodes)
        # Sash profiles include a second, narrower bead on both faces.
        x, width = side*(edge+half_gap)/2, edge-half_gap
        opening = box(x-width/2, bottom, x+width/2, top)
        light = opening.buffer(-.039, join_style='mitre')
        bead = light.difference(light.buffer(-.009, join_style='mitre'))
        _panel(f, opening.difference(light), -.009, .060, BRONZE)
        f.box(x, -.009, mid, (width-.078, .012, top-bottom-.078), GLASS, 'glass')
        for face in (-1, 1):
            _panel(f, bead, -.009+face*.018, .019, BRASS)
            f.box(side*.025, -.009+face*.032, mid, (.008, .006, top-bottom-.015), BRASS, 'joinery')
        # Flush mounting plate and two solid stand-offs under each turned pull.
        u = side*.03
        f.rbox(u, .026, .844, (.034, .011, .232), BRASS, .004, 'joinery')
        for height in (.775, .913):
            f.rod(u, .031, height, u, .084, height, .009, BRASS, 'joinery')
        f.cyl(u, .082, .844, .009, .192, 'bp2-antique-gold', 'joinery')
        for height in (.743, .945):
            f.cyl(u, .082, height, .013, .013, BRASS, 'joinery')
        pivot_x = side*(edge-.003)
        for z in (bottom+.16, mid, top-.16):
            f.cyl(pivot_x, hinge_y, z, .012, .092, BRASS, 'joinery')
        parts.append(dict(ids=[n['id'] for n in f.a.nodes[mark:]],
                          pivot=[*f.at(pivot_x, hinge_y), f.z+bottom], angle=side*pi*.42))
    f.a.scene['door_motion'][f.owner] = dict(parts=parts, initial=0, clearWidth=2*edge)


def _linen(low, high, hem=False):
    """Loft closed folded cloth through the hem, gathered waist and rail."""
    # Each station gives height above sill, width, shift towards the jamb, fold depth.
    lip = (low+.052, .369, .014, .030)
    stations = [(low, .373, .014, .030), lip] if hem else [
        lip, (-.45, .345, .018, .029), (-.12, .299, .030, .027),
        (.23, .241, .055, .022), (.42, .185, .071, .019),
        (.46, .171, .073, .018), (.50, .185, .071, .019),
        (.65, .219, .064, .022), (.92, .256, .046, .025),
        (1.37, .312, .011, .027), (1.74, .357, -.011, .029),
        (2.09, .39, -.013, .028), (high, .396, 0, .024)]
    # A common ring topology keeps the weave continuous along both faces.
    us = np.linspace(-.5, .5, 73)
    count = 2*len(us)
    verts, faces = [], []
    for i, (z, width, shift, depth) in enumerate(stations):
        for face in (1, -1):
            for u in us[::face]:
                wave = cos(12*pi*u+.16*sin(6*pi*u))
                verts.append((width*u+shift, depth*wave+face*.0016, z))
        if i:
            for j in range(count):
                a = (i-1)*count + j
                b = (i-1)*count + (j+1) % count
                faces.extend(((a, b, b+count), (a, b+count, a+count)))
    for start in (0, len(verts)-count):
        for j in range(len(us)-1):
            a, b = start+j, start+count-j-1
            faces.extend(((a, a+1, b), (a+1, b-1, b)))
    mesh = trimesh.Trimesh(vertices=verts, faces=faces, process=False)
    mesh.fix_normals()
    return mesh


def _drapes(f, r, wall, sill, height):
    """Full-length linen drawn back to brass ties on the existing rail."""
    z_rail = height+.16
    for hem, mat in ((True, 'bp2-hem'), (False, 'bp2-bedroom-drape')):
        cloth = f.a.asset(_linen(-sill+.035, z_rail-.036, hem), smooth=True)
        for side in (-1, 1):
            f.a.node(cloth, mat, (*f.at(side*(r+.068), wall+.085), f.z),
                     rot=(0, 0, f.rot+(pi if side < 0 else 0)), floor=f.floor,
                     role='curtain', owner=f.owner)
    for side in (-1, 1):
        x = side*(r+.068)
        for shift in np.linspace(-.165, .165, 6):
            f.rod(x+shift, wall+.085, z_rail, x+shift, wall+.085, z_rail-.058, .006, BRASS, 'curtain')
        tie = x+side*.073
        f.rbox(tie, wall+.085, .46, (.196, .054, .052), 'bp2-hem', .011, 'curtain')
        for z in (.445, .475):
            f.box(tie, wall+.113, z, (.18, .004, .005), BRASS, 'curtain')
        f.rod(tie, wall+.11, .46, tie, wall+.125, .46, .023, BRASS, 'curtain')


def fit_front_windows(scene, building, adder, frame):
    """Apply a front-only finish after furnishing, keeping all other object IDs stable."""
    scene['materials'].update({
        TRIM: dict(kind='stone', color='#d8c5a6', alt='#b59e77', roughness=.56, seed=101, normal=.16),
        GLASS: dict(color='#91b0b7', metallic=.19, roughness=.065, alpha=.24, glassReflectivity=.62),
        'bp2-antique-gold': dict(kind='brushed', color='#ac7a39', metallic=.68, roughness=.32),
        'bp2-hem': dict(kind='fabric', color='#ad956c', roughness=.94, seed=119),
    })
    walls = {w['id']: w for w in building['walls']}
    openings = [o for o in building['openings'] if o['kind'] == 'window' and o['id'] in FRONT_WINDOWS]
    if len(openings) != len(FRONT_WINDOWS):
        raise ValueError('Front window schedule differs from the Part 2 plan')
    # The rails and their brackets are separately owned. Only the fabric changes.
    scene['nodes'][:] = [n for n in scene['nodes'] if n['owner'] not in FRONT_WINDOWS]
    for o in openings:
        w = walls[o['wall_id']]
        a = np.array(w['a'], dtype=float)/1000.
        u = np.array(w['b'], dtype=float)/1000.-a
        u /= np.linalg.norm(u)
        radius, height = o['width']/2000., o['height']/1000.
        centre = a + u*(o['offset']/1000.+radius)
        level, sill, wall = o['floor'], o['sill']/1000., w['thickness']/2000.
        f = frame(adder, centre, atan2(u[1], u[0]), level*scene['floor_height']+sill, level, o['id'])
        rise = min(.67, radius*.89)
        spring = height-rise
        paint = next(n['material'] for n in scene['nodes'] if n['owner'] in o['connects']
                     and n['role'] == 'wall-panel' and n['material'].startswith('paint-'))
        _surround(f, radius, rise, spring, wall, paint)
        _hood(f, radius, height, wall)
        _fanlight(f, radius, rise, spring)
        _casements(f, radius, spring)
        _drapes(f, radius, wall, sill, height)
    return [o['id'] for o in openings]
