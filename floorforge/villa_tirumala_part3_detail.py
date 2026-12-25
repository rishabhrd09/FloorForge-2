"""Villa Tirumala Part 3: joinery-level corrections to the assembled scene.

The villa reuses builders shared with other samples. Those samples must not change, so small
errors left by the shared parts (a lantern a few centimetres off its column, a lever with no
spindle, two faces in one plane) are put right here, on this scene's own nodes only.
"""
from __future__ import annotations

from math import atan2, cos, pi, sin

import numpy as np
import trimesh
from shapely.geometry import Polygon
from shapely.ops import unary_union

from .scene_kit import extrude

_BATHS = {'powder_room', 'master_bath', 'u_icu_bath', 'u_guest_bath'}
_SOLID = {
    'wall', 'ceiling', 'floor', 'roof', 'parapet', 'coping', 'fascia', 'post', 'column', 'beam', 'soffit', 'pergola',
    'stair', 'band', 'plinth', 'massing', 'canopy', 'finish', 'lintel', 'structure',
}
_AXES = ((1.0, 0.0, 0.0), (-1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, -1.0, 0.0))


def _rotation(r) -> np.ndarray:
    ca, sa, cb, sb, cc, sc = cos(r[0]), sin(r[0]), cos(r[1]), sin(r[1]), cos(r[2]), sin(r[2])
    x = np.array([[1, 0, 0], [0, ca, -sa], [0, sa, ca]])
    y = np.array([[cb, 0, sb], [0, 1, 0], [-sb, 0, cb]])
    z = np.array([[cc, -sc, 0], [sc, cc, 0], [0, 0, 1]])
    return z @ y @ x


class _Structure:
    """Ray queries against the walls, slabs, columns and beams of the scene."""

    def __init__(self, scene: dict):
        self.assets, self.items, lo, hi = scene['assets'], [], [], []
        for n in scene['nodes']:
            mesh = self.assets.get(n['asset'])
            if n.get('role') not in _SOLID or not mesh or not mesh.get('vertices'):
                continue
            v = np.asarray(mesh['vertices'], float) * np.asarray(n['scale'], float)
            v = v @ _rotation(n.get('rotation') or (0, 0, 0)).T + np.asarray(n['position'], float)
            self.items.append((n, v, np.asarray(mesh['faces'], int)))
            lo.append(v.min(0))
            hi.append(v.max(0))
        self.lo, self.hi = np.array(lo), np.array(hi)

    def distance(self, origin, direction, reach: float, skip=()) -> float | None:
        o, d = np.asarray(origin, float), np.asarray(direction, float)
        end = o + d * reach
        mask = np.all((self.lo <= np.maximum(o, end) + 1e-6) & (self.hi >= np.minimum(o, end) - 1e-6), axis=1)
        best = None
        for i in np.nonzero(mask)[0]:
            n, v, f = self.items[i]
            if n['id'] in skip:
                continue
            a, e1, e2 = v[f[:, 0]], v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]
            p = np.cross(d, e2)
            det = np.einsum('ij,ij->i', e1, p)
            ok = np.abs(det) > 1e-12
            if not ok.any():
                continue
            a, e1, e2, p, det = a[ok], e1[ok], e2[ok], p[ok], det[ok]
            s = o - a
            u = np.einsum('ij,ij->i', s, p) / det
            q = np.cross(s, e1)
            w = q @ d / det
            t = np.einsum('ij,ij->i', e2, q) / det
            hit = t[(u >= -1e-9) & (w >= -1e-9) & (u + w <= 1 + 1e-9) & (t > 1e-5) & (t <= reach)]
            if len(hit) and (best is None or hit.min() < best):
                best = float(hit.min())
        return best


def _shift(nodes, delta) -> None:
    for n in nodes:
        n['position'] = [round(p + d, 5) for p, d in zip(n['position'], delta)]


def _groups(nodes, predicate):
    """Consecutive nodes with one owner that satisfy ``predicate``."""
    run, owner = [], None
    for n in nodes:
        if predicate(n) and (not run or n.get('owner') == owner):
            run.append(n)
            owner = n.get('owner')
            continue
        if run:
            yield owner, run
        run, owner = ([n], n.get('owner')) if predicate(n) else ([], None)
    if run:
        yield owner, run


def _split(run, size):
    return [run[i:i + size] for i in range(0, len(run), size)]


def _door_levers(scene: dict, structure: _Structure) -> int:
    """Give every lever a rose on the leaf and the spindle that carries it."""
    out, leaf, count = [], None, 0
    assets = scene['assets']
    for n in scene['nodes']:
        out.append(n)
        if n.get('role') != 'door':
            leaf = None
            continue
        if n.get('owner') not in (None, n['id']):
            leaf = n
            continue
        if leaf is None or n['asset'] != 'unit-cylinder' or leaf['asset'] == 'unit-box':
            continue
        v = np.asarray(assets[leaf['asset']]['vertices'], float) * np.asarray(leaf['scale'], float)
        v = v @ _rotation(leaf.get('rotation') or (0, 0, 0)).T + np.asarray(leaf['position'], float)
        lo, hi = v.min(0), v.max(0)
        ax = 0 if hi[0] - lo[0] < hi[1] - lo[1] else 1
        side = 1.0 if n['position'][ax] > 0.5 * (lo[ax] + hi[ax]) else -1.0
        face = float(hi[ax] if side > 0 else lo[ax])
        along = 1 - ax
        # The lever turns about its end nearer the latch edge.
        near = lo[along] if abs(n['position'][along] - lo[along]) < abs(hi[along] - n['position'][along]) else hi[along]
        toward = 1.0 if near > n['position'][along] else -1.0
        n['material'] = 'bp2-brass'
        root = list(n['position'])
        root[along] += toward * (0.5 * n['scale'][2] - 0.008)
        turn = [0.0, pi / 2, 0.0] if ax == 0 else [pi / 2, 0.0, 0.0]
        for tag, radius, a, b in (('rose', 0.025, face - side * 0.002, face + side * 0.008), ('spindle', 0.0085, face, n['position'][ax])):
            p = list(root)
            p[ax] = 0.5 * (a + b)
            ident = f"{n['id']}-{tag}"
            out.append(dict(n, id=ident, owner=ident, position=[round(c, 5) for c in p], scale=[radius, radius, round(abs(b - a), 5)], rotation=turn))
        count += 1
    scene['nodes'][:] = out
    return count


def _ceiling_fittings(scene: dict, structure: _Structure) -> None:
    nodes = scene['nodes']
    can = lambda n: n.get('role') == 'fixture' and n['material'] in ('bp2-charcoal', 'bp2-warm-light') and n['asset'] == 'unit-cylinder'
    for _, run in _groups(nodes, can):
        for pair in _split(run, 2):
            ring = pair[0]
            if len(pair) < 2 or abs(ring['scale'][2] - 0.018) > 1e-4:
                continue
            top = ring['position'][2] + 0.009
            gap = structure.distance((ring['position'][0], ring['position'][1], top - 0.004), (0, 0, 1), 0.5)
            if gap is not None and gap - 0.004 > 0.003:
                _shift(pair, (0, 0, gap - 0.003))
    # Hung lanterns and pergola lamps close up to the ceiling, beam or slat above them.
    hung = lambda n: n.get('role') in ('fixture', 'pergola') and ('pendant' in str(n.get('owner')) or (str(n.get('owner')).endswith('/pergola') and n['material'] in ('bp2-brass', 'bp2-warm-light')))
    for owner, run in _groups(nodes, hung):
        for group in _split(run, 9 if owner.endswith('/pergola') else 5):
            own = {n['id'] for n in group}
            canopy = max(group, key=lambda n: n['position'][2])
            top = canopy['position'][2] + 0.5 * canopy['scale'][2]
            gap = structure.distance((canopy['position'][0], canopy['position'][1], top - 0.004), (0, 0, 1), 0.6, own)
            if gap is None:
                # The lamp hangs between two slats: a short brass strap spans them.
                x, y = canopy['position'][:2]
                gaps = [structure.distance((x + dx, y + dy, top - 0.004), (0, 0, 1), 0.6, own) for dx, dy in ((0.06, 0), (-0.06, 0), (0, 0.06), (0, -0.06))]
                gaps = [g for g in gaps if g]
                if not gaps:
                    continue
                gap = min(gaps)
            _shift(group, (0, 0, gap - 0.005))
    # Rain-shower arms keep the head at its height and run up to the ceiling.
    for n in nodes:
        if n.get('role') == 'fixture' and n.get('owner') in _BATHS and n['asset'] == 'unit-cylinder' and abs(n['scale'][2] - 0.68) < 0.02:
            top = n['position'][2] + 0.5 * n['scale'][2]
            gap = structure.distance((n['position'][0], n['position'][1], top - 0.004), (0, 0, 1), 0.4)
            if gap is not None:
                grow = gap - 0.002
                n['scale'][2] = round(n['scale'][2] + grow, 5)
                n['position'][2] = round(n['position'][2] + 0.5 * grow, 5)
        elif n.get('role') == 'blind' and n['asset'] == 'unit-box' and str(n.get('owner', '')).endswith('/chik'):
            # Rolled cane blinds hang from the beam: the fabric reaches its underside.
            top = n['position'][2] + 0.5 * n['scale'][2]
            gap = structure.distance((n['position'][0], n['position'][1], top - 0.004), (0, 0, 1), 0.6)
            if gap is not None:
                grow = gap - 0.002
                n['scale'][2] = round(n['scale'][2] + grow, 5)
                n['position'][2] = round(n['position'][2] + 0.5 * grow, 5)


def _nearest_wall(structure, x, y, z, reach):
    hits = [(d, a) for a in _AXES if (d := structure.distance((x, y, z), a, reach)) is not None]
    return min(hits, key=lambda h: h[0]) if hits else None


def _wall_fittings(scene: dict, structure: _Structure) -> None:
    nodes = scene['nodes']
    sconce = lambda n: str(n.get('owner', '')).startswith('vt3/sconce-')
    for _, group in _groups(nodes, sconce):
        body = group[0]
        near = _nearest_wall(structure, *body['position'], 0.45)
        if near:
            _shift(group, [c * (near[0] - 0.0415) for c in near[1]])
    # Pier-top lanterns: the lamp and its frame stand centred below their own cap.
    for _, group in _groups(nodes, lambda n: str(n.get('owner', '')).endswith('/lantern') and '-pier-' in str(n.get('owner', ''))):
        cap = max(group, key=lambda n: n['position'][2])
        lamp = next(n for n in group if n['material'] == 't12-opal')
        delta = [c - l for c, l in zip(cap['position'][:2], lamp['position'][:2])]
        _shift([n for n in group if n['position'][2] < lamp['position'][2] + 0.105], (*delta, 0.0))
    # Crook lanterns: turn each to face away from its own column and seat the back plate on it.
    crook = lambda n: n.get('role') == 'fixture' and 'lantern' in str(n.get('owner')) and '-pier-' not in str(n.get('owner'))
    for _, run in _groups(nodes, crook):
        for group in _split(run, 7):
            if len(group) < 7:
                continue
            plate = group[0]
            near = _nearest_wall(structure, *plate['position'], 0.40)
            if not near:
                continue
            gap, wall = near
            turn = atan2(-wall[1], -wall[0])
            x0, y0 = plate['position'][0] - 0.013, plate['position'][1]
            c, s = cos(turn), sin(turn)
            # The plate centre is 13 mm from its back; measure from the axis the group turns about.
            axis = structure.distance((x0, y0, plate['position'][2]), wall, 0.45)
            move = [w * ((axis if axis is not None else gap) - 0.003) for w in wall]
            for n in group:
                dx, dy = n['position'][0] - x0, n['position'][1] - y0
                n['position'] = [round(x0 + c * dx - s * dy + move[0], 5), round(y0 + s * dx + c * dy + move[1], 5), n['position'][2]]
                r = list(n.get('rotation') or (0, 0, 0))
                n['rotation'] = [r[0], r[1], round(r[2] + turn, 6)]


def _coincident_faces(scene: dict) -> None:
    """Separate faces that shared one plane, so nothing shimmers as the camera moves."""
    kept = []
    for n in scene['nodes']:
        nid, role = str(n['id']), n.get('role')
        if role == 'skirting' and n.get('owner') in _BATHS:
            continue   # bathroom tiling runs down to the floor; the skirting shared its face
        kept.append(n)
        if nid.startswith('t9-'):
            if n['material'] == 'bp2-window-bronze':
                n['material'] = 'p2-slider-frame'
            if nid.endswith('-threshold'):
                n['scale'][2] = round(n['scale'][2] + 0.0012, 5)
                n['position'][2] = round(n['position'][2] + 0.0006, 5)
            elif nid.endswith('-head'):
                n['position'][2] = round(n['position'][2] + 0.0025, 5)
            elif nid.endswith('-brass-line'):
                thin = 0 if abs(n['scale'][0] - 0.022) < 1e-4 else 1
                n['scale'][thin] = 0.0248
            elif nid.endswith('-pelmet-led'):
                thin = 0 if n['scale'][0] < n['scale'][1] else 1
                n['scale'][thin] = 0.009
        elif role == 'blind' and n['asset'] == 'unit-cylinder':
            n['scale'][2] = round(n['scale'][2] + 0.03, 5)   # the roller runs past the cane on both sides
        elif n.get('owner') in _BATHS and n['material'] in ('vt3-fab-olive', 'vt3-fab-linen') and role in ('decor', 'detail'):
            n['position'][2] = round(n['position'][2] + 0.003, 5)   # folded towels sit over the rail
        elif role == 'sill' and n['material'] == 't12-limestone' and n['asset'] == 'unit-box':
            # Bed the stone on the wall: its top finishes 5 mm above the rough opening.
            n['scale'][2] = round(n['scale'][2] + 0.005, 5)
            n['position'][2] = round(n['position'][2] + 0.0025, 5)
        elif role == 'fin' and '/slat-' in nid:
            # Slats house 4 mm into the back panel instead of finishing level with its rear face.
            thin = 0 if n['scale'][0] < n['scale'][1] and abs(n['scale'][0] - 0.036) < 0.004 else 1
            n['scale'][thin] = round(n['scale'][thin] - 0.004, 5)
    scene['nodes'][:] = kept


def _door_seals(scene: dict) -> None:
    """Rebated meeting stiles and frame stops, so no daylight shows round the two pairs of entrance doors."""
    for door, ext in (('main_double_doors', (0, 1.0)), ('east_grand_doors', (1, -1.0))):
        axis, side = ext                       # the axis through the leaf, and which way is outdoors
        along = 1 - axis
        # Composer ids can repeat until the final clean-up, so look only among this door's own nodes.
        nodes = {n['id']: n for n in scene['nodes'] if n['owner'] == door}
        parts = scene['door_motion'][door]['layers'][0]['parts']
        leaves = [nodes[p['ids'][0]] for p in parts]
        solid = [np.asarray(scene['assets'][n['asset']]['vertices'], float) * n['scale'] + n['position'] for n in leaves]
        lo, hi = [v[:, along].min() for v in solid], [v[:, along].max() for v in solid]
        first, second = (0, 1) if lo[0] < lo[1] else (1, 0)
        gap = 0.5 * (hi[first] + lo[second])
        a, b = solid[0].min(0), solid[0].max(0)
        centre, half, z0, z1 = 0.5 * (a[axis] + b[axis]), 0.5 * (b[axis] - a[axis]), a[2], b[2]
        frame = next(n['material'] for n in scene['nodes'] if n['owner'] == door and n['role'] == 'door-portal')

        def strip(name, across, along_c, along_w, za, zb, mat, role, thick=0.010):
            position, scale = [0.0, 0.0, round(float(za + zb) / 2, 5)], [0.0, 0.0, round(float(zb - za), 5)]
            position[axis], position[along] = round(float(centre + across * (half + thick / 2 - 0.001)), 5), round(float(along_c), 5)
            scale[axis], scale[along] = thick, round(float(along_w), 5)
            scene['nodes'].append(dict(id=f'{door}/{name}', asset='unit-box', material=mat, position=position, scale=scale,
                                       rotation=[0.0, 0.0, 0.0], floor=0, role=role, owner=door))
            return f'{door}/{name}'

        wood = leaves[0]['material']
        parts[first]['ids'].append(strip('astragal-outer', side, gap, 0.040, z0, z1, wood, 'door'))
        parts[second]['ids'].append(strip('astragal-inner', -side, gap, 0.040, z0, z1, wood, 'door'))
        for tag, c in (('a', lo[first]), ('b', hi[second])):
            strip(f'stop-{tag}', side, c, 0.026, 0.017, z1 + 0.004, frame, 'door-portal', 0.012)
        strip('stop-head', side, 0.5 * (lo[first] + hi[second]), hi[second] - lo[first] - 0.026, z1 - 0.012, z1 + 0.006, frame, 'door-portal', 0.012)


def _service_door(scene: dict) -> None:
    """The utility-yard door faces the street, so it stands closed until someone opens it."""
    door = 'wash_east_door'
    leaf = next(i for i, n in enumerate(scene['nodes']) if n['owner'] == door and n['role'] == 'door')
    group = [scene['nodes'][leaf]]
    for n in scene['nodes'][leaf + 1:]:
        if n['role'] != 'door' or n['owner'] != n['id']:
            break
        group.append(n)
    head = next(n for n in scene['nodes'] if n['owner'] == door and n['role'] == 'joinery' and n['scale'][0] > 0.5)
    px, py = head['position'][0] - head['scale'][0] / 2, head['position'][1]
    for i, n in enumerate(group):
        dx, dy = n['position'][0] - px, n['position'][1] - py
        n['position'] = [round(px + dy, 5), round(py - dx, 5), n['position'][2]]
        n['rotation'] = [n['rotation'][0], n['rotation'][1], round(n['rotation'][2] - pi / 2, 6)]
        n['id'], n['owner'] = f'{door}/leaf' if i == 0 else f'{door}/lever-{i}', door
    scene['door_motion'][door] = dict(clearWidth=round(head['scale'][0] - 0.05, 3), layers=[dict(
        id=door, label='Utility yard door', initial=0, handle=[round(px + head['scale'][0] - 0.08, 4), round(py, 4), 1.02],
        parts=[dict(ids=[n['id'] for n in group], pivot=[round(px, 5), round(py, 5), 0.0], angle=pi / 2)])])


_SKIRTING_STOPS = {'door-portal', 'door', 'joinery', 'stair', 'threshold', 'railing', 'sill'}


def _footprint(scene: dict, n: dict):
    """Plan outline of one node, and its lowest and highest point."""
    mesh = scene['assets'][n['asset']]
    v = np.asarray(mesh['vertices'], float) * n['scale'] @ _rotation(n.get('rotation') or (0, 0, 0)).T + n['position']
    tri = v[np.asarray(mesh['faces'], int)][:, :, :2]
    e1, e2 = tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]
    keep = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) > 1e-7
    return unary_union([Polygon(t) for t in tri[keep]]), v[:, 2].min(), v[:, 2].max()


def _skirtings(scene: dict) -> None:
    """Skirting boards fixed to the real wall faces: 100 mm high with a stepped top edge.

    The shared builder ran them along the room outline, which is the wall centre line, so they were
    buried in the walls and only their ends showed. They now follow the plaster, turn the free wall
    ends and stop against door linings, stairs and glazing.
    """
    boards: dict = {}
    for n in scene['nodes']:
        if n.get('role') == 'skirting':
            boards.setdefault((n['floor'], n['owner']), []).append(n)
    rooms = {r['id']: r for r in scene['rooms']}
    drop = set()
    for floor in sorted({key[0] for key in boards}):
        base, walls, stops = floor * scene['floor_height'], [], []
        for n in scene['nodes']:
            role = n.get('role')
            if n['floor'] != floor or role not in _SKIRTING_STOPS | {'wall'} or str(n['owner']).split('_')[-1] == 'gate':
                continue
            shape, lo, hi = _footprint(scene, n)
            if shape.is_empty or lo > base + 0.095 or hi < base + 0.012:
                continue
            if role != 'wall':
                stops.append(shape.buffer(0.0015, join_style='mitre'))
            elif lo < base + 0.05 and hi > base + 0.06:
                walls.append(shape)
        wall = unary_union(walls).buffer(0.002, join_style='mitre').buffer(-0.002, join_style='mitre')
        clear = wall.buffer(-0.003, join_style='mitre').union(unary_union(stops))
        for (f, owner), nodes in boards.items():
            if f != floor:
                continue
            room, solids = Polygon(rooms[owner]['polygon'], rooms[owner].get('holes') or None), []
            for thick, z0, z1 in ((0.010, 0.004, 0.086), (0.006, 0.086, 0.098)):
                strip = wall.buffer(thick, join_style='mitre').intersection(room).difference(clear)
                for piece in getattr(strip, 'geoms', [strip]):
                    if piece.geom_type == 'Polygon' and piece.area > 3e-4:
                        solids.append(extrude(piece.simplify(0.0004), base + z0, base + z1))
            drop.update(id(n) for n in nodes[1 if solids else 0:])
            if solids:
                mesh = trimesh.util.concatenate(solids)
                scene['assets'][f'vt3-skirting-{owner}'] = dict(vertices=np.round(mesh.vertices, 5).tolist(), faces=mesh.faces.tolist(), normals=None, closed=True)
                nodes[0].update(asset=f'vt3-skirting-{owner}', position=[0.0] * 3, scale=[1.0] * 3, rotation=[0.0] * 3)
    scene['nodes'][:] = [n for n in scene['nodes'] if id(n) not in drop]


def _round_tables(scene: dict) -> None:
    """Turned tops, trays, stools and basins get a true round edge; the shared cylinder has twenty sides."""
    key, sides = 'vt3-turned', 72
    ring = [(cos(2 * pi * i / sides), sin(2 * pi * i / sides)) for i in range(sides)]
    vertices, normals, faces = [], [], []
    for x, y in ring:
        vertices += [[x, y, -0.5], [x, y, 0.5]]
        normals += [[x, y, 0.0]] * 2
    for i in range(sides):
        a, b = 2 * i, 2 * ((i + 1) % sides)
        faces += [[a, b, b + 1], [a, b + 1, a + 1]]
    for z in (-0.5, 0.5):
        o = len(vertices)
        vertices += [[0.0, 0.0, z]] + [[x, y, z] for x, y in ring]
        normals += [[0.0, 0.0, 1.0 if z > 0 else -1.0]] * (sides + 1)
        for i in range(sides):
            p, q = o + 1 + i, o + 1 + (i + 1) % sides
            faces.append([o, p, q] if z > 0 else [o, q, p])
    used = False
    for n in scene['nodes'] + [n for g in scene['finishOptions'] for o in g['options'] for n in o.get('nodes', [])]:
        if n['asset'] == 'unit-cylinder' and n['owner'] != 'parked-car' and max(n['scale'][:2]) > 0.10:
            n['asset'], used = key, True
    if used:
        scene['assets'][key] = dict(vertices=vertices, faces=faces, normals=normals, closed=True)


def refine_vt_p3_details(scene: dict) -> None:
    structure = _Structure(scene)
    _door_levers(scene, structure)
    _ceiling_fittings(scene, structure)
    _wall_fittings(scene, structure)
    _coincident_faces(scene)
    _door_seals(scene)
    _service_door(scene)
    _skirtings(scene)
    _round_tables(scene)
