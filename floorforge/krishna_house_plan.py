"""Nand Bhavan as a measured FloorForge house: the plan behind the ``gokul-vrindavan-dwarka`` gallery sample.

``floorforge/dream_gokul.py`` designs Nand Baba and Yashoda Maiya's courtyard house for the walk-in world. This module
reads that same design (rooms, walls, openings, verandah, courtyard, props) and takes it through the ordinary FloorForge
route, so the sample's building.json, sheets, PDF, DXF, IFC and GLB describe the house the visitor walks through:

    house spec -> custom plan -> fuse -> generate_layout -> validate -> reports -> make_scene -> village fittings

Nothing is typed in twice: every room edge, wall line and opening comes from the house spec. The custom-plan schema has
one wall thickness per plan, so all walls are ``WALL_MM`` thick here (0.3 to 0.5 m in the spec). Outside faces,
partition and courtyard wall centre lines, opening sizes and positions along the walls are exact; room faces move by at most 100 mm.

Plan frame: millimetres (building) and metres (scene), origin at the outer south-west corner, x east 0..34, y north
0..30, z up with the verandah and room floors at 0. The house centre is (17, 15); the gate faces south (-y).
"""
from __future__ import annotations

import math
import random
from contextlib import contextmanager
from typing import Any

import numpy as np
import trimesh
from shapely.affinity import rotate
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

from .dream_gokul import build_gokul
from . import drawings
from .exterior import _rectangle_assembly, apply_exterior_preferences
from .intent import fuse
from .layout import generate_layout
from .model import DesignError
from .plan_geometry import geometry, regions
from .review import reports, validate
from .scene import make_scene
from .scene_kit import Kit, extrude

TITLE = "Gokul · Vrindavan & Kansa Mahal — Shri Krishna's World"
HOUSE_TITLE = 'Nand Bhavan · courtyard house of Nand Baba and Yashoda Maiya'

WALL_MM = 400                         # one thickness per custom plan; the spec's walls are 300 to 500 mm
ROOF_MM = 150                         # the kernel's roof slab: room height + this = storey height
PLOT_FT = (130, 118)                  # plot width x depth
FRONT_MM = 4000                       # front open space: the chabutra and its step stand in it
EPS = 1e-6

# Room kinds of the shared catalogue for the house spec's own kinds.
ROOM_KINDS: dict[str, tuple[str, dict[str, Any]]] = {
    'deodhi': ('foyer', {}),
    'baithak': ('drawing-room', {}),
    'puja': ('pooja', {}),
    'sleep': ('bedroom', {'bedType': 'double'}),
    'child': ('bedroom', {'bedType': 'single'}),
    'inner': ('family', {}),
    'kitchen': ('kitchen', {}),
    'churn': ('utility', {}),
    'grain': ('store', {}),
    'fodder': ('store', {}),
}
OPENING_KINDS = {'gate': 'entry', 'door': 'door', 'passage': 'cased', 'window': 'window', 'vent': 'window'}

APPROXIMATIONS = (
    'Wall thickness: one 400 mm wall throughout (custom-plan schema), where the design has 500 mm outer and courtyard walls and '
    '300 to 350 mm partitions. The 34 x 30 m outside faces, the centre lines of all other walls, and the sizes and '
    'positions of the openings along their walls are exact; room faces move by up to 100 mm.',
    'Openings are square prisms with nominal sizes. The double-leaf gate and doors are drawn as single swings on the plan sheet; the 3D shows both leaves.',
    'The verandah ring is four adjoining veranda spaces round one open-to-sky courtyard space, because a space polygon cannot have a hole.',
    'The courtyard floor is 450 mm below the verandah in the 3D, the GLB and section A-A; its IFC space volume starts at the verandah level.',
    'The clay-tile pent roofs over the verandah are in the 3D, the GLB, section A-A and building.json (roofs[0].pitched); the IFC '
    'has their pillars and eave beams, not the tiles. The parapet and the mud roof fill above the roof slab are likewise not in the IFC.',
    'The small upper room over the gateway and the gaushala lean-to are left to the walk-in world: this plan is the single-storey house.',
)


# ------------------------------------------------------------------------------------------------ the design, as a plan
def house_spec() -> dict[str, Any]:
    """The house record of the walk-in village. ``build_gokul`` also writes terrain and cameras into the spec it is
    given, so it gets a scratch one."""
    gokul = build_gokul({})
    return {**gokul['house'], 'groundZ': gokul['z']}


def _mm(value: float) -> int:
    return int(round(value * 1000))


class _PlanFrame:
    """House-local metres (u east, v north of the centre) to plan millimetres, with walls at the plan's one thickness."""

    def __init__(self, house: dict[str, Any]):
        self.house = house
        self.half = tuple(house['half'])
        self.t = WALL_MM / 1000

    def x(self, u: float) -> int:
        return _mm(u + self.half[0])

    def y(self, v: float) -> int:
        return _mm(v + self.half[1])

    def face(self, axis: int, coord: float) -> float:
        """Where a room (or verandah) face at ``coord`` lands once its wall is ``WALL_MM`` thick. Outer walls keep
        their outside face, all others their centre line; an edge that lies on no wall stays where it is."""
        for wall in self.house['walls']:
            line = wall['a'][axis]
            if abs(line - wall['b'][axis]) > EPS:
                continue                                              # runs along the other axis
            side = coord - line
            if abs(abs(side) - wall['t'] / 2) > EPS:
                continue
            if wall['role'] == 'outer':
                return math.copysign(self.half[axis] - self.t, line)
            return line + math.copysign(self.t / 2, side)
        return coord

    def rect(self, rect: list[float]) -> list[float]:
        return [self.face(i % 2, c) for i, c in enumerate(rect)]

    def polygon(self, rect: list[float]) -> list[list[int]]:
        x0, y0, x1, y1 = self.x(rect[0]), self.y(rect[1]), self.x(rect[2]), self.y(rect[3])
        return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]


def _verandah_sides(frame: _PlanFrame) -> list[tuple[str, str, list[float]]]:
    """The verandah ring as four spaces: the south and north ones run the full width, the others fit between them."""
    u0, v0, u1, v1 = frame.rect(frame.house['verandah'])
    c0, d0, c1, d1 = frame.house['court']
    return [
        ('verandah-south', 'South verandah', [u0, v0, u1, d0]),
        ('verandah-north', 'North verandah', [u0, d1, u1, v1]),
        ('verandah-west', 'West verandah', [u0, d0, c0, d1]),
        ('verandah-east', 'East verandah', [c1, d0, u1, d1]),
    ]


def _custom_openings(frame: _PlanFrame, rects: dict[str, list[float]]) -> list[dict[str, Any]]:
    """Each opening of the wall segments as a custom-plan opening: hosted by an enclosed room, same centre and size."""
    openings, used = [], {}
    for wall in frame.house['walls']:
        (au, av), (bu, bv) = wall['a'], wall['b']
        along_x = abs(av - bv) < EPS
        length = abs(bu - au) if along_x else abs(bv - av)
        for spec in wall['openings']:
            f = spec['at'] / length
            u, v = au + (bu - au) * f, av + (bv - av) * f
            reach = wall['t'] / 2 + .15
            # which enclosed rooms lie on either side of the wall at this point, and which of their sides it is
            beside = []
            for sign, side in ((1, 'front' if along_x else 'left'), (-1, 'rear' if along_x else 'right')):
                pu, pv = (u, v + sign * reach) if along_x else (u + sign * reach, v)
                room = next((r for r, q in rects.items() if q[0] < pu < q[2] and q[1] < pv < q[3]), None)
                if room:
                    beside.append((room, side))
            if not beside:
                raise DesignError('NAND_BHAVAN_OPENING', f'No room beside the {spec["kind"]} at ({u:.2f}, {v:.2f}).')
            # Doors between two rooms open into the larger one, clear of the smaller room's own traffic.
            room, side = max(beside, key=lambda item: _area(rects[item[0]]))
            axis = 0 if along_x else 1
            lo, hi = rects[room][axis], rects[room][axis + 2]
            start = (u if along_x else v) - spec['w'] / 2
            ident = f'{spec["kind"]}-{room}-{side}'
            used[ident] = used.get(ident, 0) + 1
            if used[ident] > 1:
                ident += f'-{used[ident]}'
            record = {'id': ident, 'roomId': room, 'side': side, 'kind': OPENING_KINDS[spec['kind']], 'offset': _mm(start - lo),
                      'width': _mm(spec['w']), 'height': _mm(spec['head'] - spec['sill']), 'sill': _mm(spec['sill'])}
            if record['kind'] in ('door', 'entry'):
                # hung on the jamb nearer a corner, so that the open leaf rests against the closer wall
                record['hinge'] = 'start' if start - lo <= hi - start - spec['w'] else 'end'
            openings.append(record)
    return openings


# Two names of the design do not fit the 1:200 plan or its room list.
SHORT_NAMES = {'fodder': 'Fodder room', 'sleep-east': "Nand Baba & Maiya's room"}


def _label(room: dict[str, Any], rect: list[float]) -> str:
    """The room name, without its bracketed gloss where that would run into the walls of the plan sheet."""
    name = SHORT_NAMES.get(room['id'], room['name'])
    return name if len(name) * .17 < rect[2] - rect[0] else name.split(' (')[0]


def _area(rect: list[float]) -> float:
    return (rect[2] - rect[0]) * (rect[3] - rect[1])


def nand_bhavan_project(house: dict[str, Any] | None = None) -> dict[str, Any]:
    """The editable FloorForge project (``project.floorforge.json``) of Nand Bhavan."""
    house = house or house_spec()
    frame = _PlanFrame(house)
    rects = {room['id']: frame.rect(room['rect']) for room in house['rooms']}
    rooms = []
    for room in house['rooms']:
        kind, extra = ROOM_KINDS[room['kind']]
        rooms.append({'id': room['id'], 'name': _label(room, rects[room['id']]), 'kind': kind, 'polygon': frame.polygon(rects[room['id']]), **extra})
    for ident, name, rect in _verandah_sides(frame):
        rooms.append({'id': ident, 'name': name, 'kind': 'veranda', 'polygon': frame.polygon(rect), 'clearAccess': True})
    rooms.append({'id': 'aangan', 'name': 'Open courtyard (aangan)', 'kind': 'courtyard', 'polygon': frame.polygon(house['court'])})

    width, depth = (round(ft * 304.8) for ft in PLOT_FT)
    house_w, house_d = _mm(2 * house['half'][0]), _mm(2 * house['half'][1])
    left = (width - house_w) // 2
    brief = {
        'title': TITLE, 'width_mm': width, 'depth_mm': depth, 'road_bearing_deg': 180,
        'front_mm': FRONT_MM, 'rear_mm': depth - house_d - FRONT_MM, 'left_mm': left, 'right_mm': width - house_w - left,
        'storeys': 1, 'bedrooms': sum(r['kind'] == 'bedroom' for r in rooms), 'attached_baths': 0,
        'parking': False, 'pooja': True, 'eldercare': False, 'open_kitchen': False, 'roof_access': False, 'vastu': 'off',
        'style': 'terracotta', 'exterior_theme': 'current', 'interior_theme': 'current',
        'floor_height_mm': _mm(house['roomH']) + ROOF_MM, 'plinth_mm': _mm(house['floorZ'] - house['groundZ']),
        'latitude': 27.44, 'longitude': 77.72, 'solar_hour': 9, 'soil': 'alluvial', 'budget_lakh': 260,
    }
    return {
        'schema': 'floorforge.project/0.4', 'brief': brief,
        'customPlan': {
            'schema': 'floorforge.custom-plan/1', 'units': 'mm', 'wallThickness': WALL_MM,
            'floors': [{'id': 'floor-0', 'rooms': rooms, 'openings': _custom_openings(frame, rects)}],
        },
        'notes': (f'{HOUSE_TITLE}. A single-storey Braj village house of lime-washed mud walls: gateway hall, baithak, puja room, '
                  'kitchen with a wood-fired chulha, churning room, sleeping rooms, the child\'s room with its palna, grain and fodder '
                  'stores, all opening onto a pillared verandah round an open courtyard. Rooms are lit through small shuttered '
                  'windows and their doors onto the courtyard, as such houses are.'),
    }


# ------------------------------------------------------------------------------------------------ the building document
def _refine_building(b: dict[str, Any], house: dict[str, Any]) -> None:
    """What the custom-plan compiler cannot know: the sunken open court, the roof over the rooms only, the pillars."""
    frame = _PlanFrame(house)
    court = Polygon(frame.polygon(house['court']))
    ring = Polygon(frame.polygon(frame.rect(house['verandah'])))            # court-side face of the courtyard walls
    for plate in b['floor_plates']:
        plate['regions'] = regions(geometry(plate['regions']).difference(court))
    for roof in b['roofs']:
        roof['regions'] = regions(geometry(roof['regions']).difference(ring))
        roof['type'] = 'flat mud roof on timber joists behind a parapet'
        roof['parapet_top_mm'] = _mm(house['parapet'])
        roof['pitched'] = {
            'type': 'clay-tile pent roofs over the verandah, falling to the court', 'top_mm': _mm(house['pentTop']),
            'eave_mm': _mm(_pent(house)['eave_z']), 'regions': regions(ring.difference(Polygon(frame.polygon(_pent(house)['eave'])))),
        }
    court_drop = _mm(house['floorZ'] - house['courtZ'])
    next(s for s in b['spaces'] if s['id'] == 'aangan')['floorLevel'] = -court_drop

    columns, beams = _pillar_lines(house)
    top = _mm(house['verandahBeam'])
    b['terraceFrame'] = [
        {'kind': 'column', 'floor': 0, 'id': f'verandah-pillar-{i + 1:02d}', 'base': 0, 'top': top,
         'bounds': [frame.x(u) - 120, frame.y(v) - 120, frame.x(u) + 120, frame.y(v) + 120]} for i, (u, v, _) in enumerate(columns)
    ] + [
        {'kind': 'beam', 'floor': 0, 'id': f'verandah-eave-beam-{side}', 'base': top, 'top': top + 220,
         'bounds': [frame.x(q[0]), frame.y(q[1]), frame.x(q[2]), frame.y(q[3])]} for side, q in beams.items()
    ]
    b['planning']['nandBhavan'] = {
        'source': 'floorforge/dream_gokul.py', 'title': HOUSE_TITLE, 'courtyard_level_mm': -court_drop,
        'entrance': 'south (-y), 2.4 m double-leaf gate over a chabutra', 'approximations': list(APPROXIMATIONS),
    }


def _add_gate_chabutra(b: dict[str, Any], house: dict[str, Any]) -> None:
    """The raised sitting platform before the gate, with its small tiled canopy, on the sheets as an exterior assembly."""
    frame = _PlanFrame(house)
    u0, v0, u1, v1 = house['gate']['chabutra']
    b['exterior']['assemblies'].append(_rectangle_assembly(
        'gate-chabutra', 'gate_chabutra', 0, (frame.x(u0), frame.y(v0), frame.x(u1), frame.y(v1)),
        {'kind': 'porch', 'platform_z_mm': _mm(CHABUTRA_Z), 'canopy_z_mm': 2960}, b['exterior']['theme'], []))


def _review(b: dict[str, Any]) -> dict[str, Any]:
    """The ordinary review, with one exception that is stated in the result: the custom-plan route blocks a drawn room
    whose windows are under 10% of its floor. A mud-walled courtyard house has small windows by design, so those entries
    stay in the review as warnings with their real percentages. Any other finding still stops the build."""
    try:
        return validate(b)
    except DesignError as exc:
        result = exc.details
        blocking = [e for e in (result or {}).get('errors', []) if e.get('code') != 'LOW_DAYLIGHT']
        if not result or blocking:
            raise
    low = [{**e, 'message': e['message'] + ' Kept as a warning: small shuttered windows are part of this historical design, whose rooms '
            'also take light through their doors from the open courtyard (not counted here). This is not a daylight compliance claim.'}
           for e in result['errors']]
    return {**result, 'status': 'preliminary_geometry_pass', 'errors': [], 'warnings': [*result.get('warnings', []), *low]}


# ------------------------------------------------------------------------------------------------ shared 3D dimensions
CHABUTRA_Z = -.18                     # 0.42 m above the lane (walls stand on a 0.6 m plinth)
STEP_Z = -.39
VENT_SILL = 1900                      # openings above this sill (mm) are barred vents, out of reach and without shutters
TREAD = .38                           # sandstone treads down into the court


def _pillar_lines(house: dict[str, Any]) -> tuple[list[tuple[float, float, float]], dict[str, list[float]]]:
    """Verandah pillars (u, v, bracket yaw) 0.2 m outside the court, and the eave beams over them."""
    pu, pv = house['court'][2] + .2, house['court'][3] + .2
    nu, nv = 7, 5
    pillars = [(-pu + 2 * pu * i / nu, side * pv, 0.) for i in range(nu + 1) for side in (-1, 1)]
    pillars += [(side * pu, -pv + 2 * pv * i / nv, math.pi / 2) for i in range(1, nv) for side in (-1, 1)]
    r = .11
    beams = {'south': [-pu - .25, -pv - r, pu + .25, -pv + r], 'north': [-pu - .25, pv - r, pu + .25, pv + r],
             'west': [-pu - r, -pv + r, -pu + r, pv - r], 'east': [pu - r, -pv + r, pu + r, pv - r]}
    return pillars, beams


def _pent(house: dict[str, Any]) -> dict[str, Any]:
    """The tiled pent roofs: from ``top`` on the courtyard walls down over the eave beam to the ``eave`` rectangle."""
    u1, v1 = _PlanFrame(house).rect(house['verandah'])[2:]
    pu = house['court'][2] + .2
    run = u1 - (house['court'][2] - .55)
    slope = (house['pentTop'] - house['verandahBeam'] - .2) / (u1 - pu)
    return {'wall': [-u1, -v1, u1, v1], 'eave': [-(u1 - run), -(v1 - run), u1 - run, v1 - run], 'run': run, 'slope': slope,
            'top_z': house['pentTop'], 'eave_z': house['pentTop'] - slope * run}


def materials() -> dict[str, dict[str, Any]]:
    """Village materials in the viewer's recipe format. The ``nb-`` prefix keeps them apart from the shared library."""
    plaster = {'texture': 'plaster', 'kind': 'render'}
    wood = {'texture': 'wood', 'kind': 'wood'}
    cloth = {'texture': 'fabric', 'kind': 'fabric', 'roughness': .95}
    return {
        'nb-lime': {'color': '#efe6d0', 'roughness': .95, 'seed': 61, **plaster},
        'nb-lime-shade': {'color': '#e2d6bb', 'roughness': .95, 'seed': 62, **plaster},
        'nb-geru': {'color': '#9a4b2f', 'roughness': .94, 'seed': 63, **plaster},
        'nb-mud': {'color': '#b49a7b', 'roughness': .97, 'seed': 64, **plaster},
        'nb-lipai': {'color': '#a58d6c', 'roughness': .97, 'seed': 65, **plaster},
        'nb-mud-roof': {'color': '#9c8567', 'roughness': 1., 'seed': 66, **plaster},
        'nb-earth': {'color': '#9c8263', 'alt': '#7e6649', 'roughness': 1., 'texture': 'stone', 'kind': 'soil', 'params': [40, 0, 0, 0]},
        'nb-lane': {'color': '#a98e6c', 'alt': '#86704f', 'roughness': 1., 'texture': 'stone', 'kind': 'soil', 'params': [40, 0, 0, 0]},
        'nb-sandstone': {'color': '#c9b08a', 'alt': '#9c8566', 'roughness': .85, 'texture': 'stone', 'kind': 'stone', 'seed': 67},
        'nb-grindstone': {'color': '#8d8579', 'roughness': .9, 'texture': 'stone', 'kind': 'stone', 'seed': 68},
        'nb-teak': {'color': '#7a5234', 'roughness': .66, 'seed': 69, **wood},
        'nb-teak-dark': {'color': '#4e3220', 'roughness': .72, 'seed': 70, **wood},
        'nb-plank': {'color': '#6d5a45', 'roughness': .85, 'seed': 71, **wood},
        'nb-bark': {'color': '#6b5a48', 'roughness': .95, 'kind': 'bark'},
        'nb-tile': {'color': '#b25a37', 'alt': '#8a3f26', 'roughness': .84, 'texture': 'tile', 'kind': 'tile', 'params': [4, .012, 0, .1], 'tile_m': 1.2},
        'nb-tile-roll': {'color': '#a04e30', 'roughness': .84, 'seed': 72, **plaster},
        'nb-clay': {'color': '#a5583a', 'roughness': .82, 'seed': 73, **plaster},
        'nb-clay-dark': {'color': '#6c3a28', 'roughness': .8, 'seed': 74, **plaster},
        'nb-brass': {'color': '#c8963c', 'roughness': .28, 'metallic': .85, 'kind': 'brushed', 'params': [.25]},
        'nb-iron': {'color': '#2c2a28', 'roughness': .6, 'metallic': .4, 'kind': 'metal', 'params': [.55]},
        'nb-rope': {'color': '#b59a6a', 'seed': 75, **cloth},
        'nb-hay': {'color': '#c4a960', 'roughness': 1., 'texture': 'fabric', 'kind': 'fabric', 'seed': 76},
        'nb-cotton': {'color': '#f1ece0', 'seed': 77, **cloth},
        'nb-red-cloth': {'color': '#b3352a', 'seed': 78, **cloth},
        'nb-quilt': {'color': '#c9803a', 'alt': '#7a2f3f', 'roughness': .97, 'texture': 'fabric', 'kind': 'rug', 'seed': 79},
        'nb-durrie': {'color': '#8f3a2c', 'alt': '#2d4a6b', 'roughness': .98, 'texture': 'fabric', 'kind': 'rug', 'seed': 80},
        'nb-mango-leaf': {'color': '#5e7a2e', 'roughness': .7},
        'nb-marigold': {'color': '#ef8a1c', 'roughness': .85},
        'nb-curd': {'color': '#f6efcf', 'roughness': .6},
        'nb-ember': {'color': '#ff7a2a', 'roughness': .8, 'emissive': '#ff6a20', 'emissive_strength': 1.4},
        'nb-flame': {'color': '#ffc070', 'roughness': .8, 'emissive': '#ffb060', 'emissive_strength': 2.},
    }


# Vessel profiles (radius, height) from the pot shapes used in the walk-in world.
VESSELS = {
    'matki': [(.09, .004), (.165, .05), (.2, .14), (.19, .22), (.13, .29), (.085, .315), (.098, .345)],
    'gagri': [(.07, .004), (.14, .05), (.16, .12), (.13, .19), (.06, .24), (.05, .27), (.075, .305)],
    'handi': [(.1, .01), (.16, .06), (.17, .12), (.14, .17), (.12, .19), (.13, .2)],
    'lota': [(.045, .002), (.072, .035), (.078, .07), (.058, .105), (.034, .128), (.05, .158)],
    'bowl': [(.05, .002), (.09, .03), (.1, .055)],
    'basket': [(.17, 0.), (.23, .05), (.27, .24), (.26, .28)],
}


class _Piece:
    """One object in its own frame, merged to one mesh per material: equal objects share assets and node counts stay low."""

    def __init__(self, kit: '_VillageKit', u: float, v: float, z: float = 0., yaw: float = 0., role: str = 'furniture', floor: int = 0,
                 owner: str | None = None):
        self.kit, self.origin, self.yaw = kit, kit.at(u, v, z), yaw
        self.role, self.floor, self.owner = role, floor, owner
        self.flat: dict[str, list] = {}
        self.round: dict[str, list] = {}

    def add(self, mat: str, mesh, smooth: bool = False) -> '_Piece':
        (self.round if smooth else self.flat).setdefault(mat, []).append(mesh)
        return self

    def box(self, mat, x0, y0, z0, x1, y1, z1):
        mesh = trimesh.creation.box(extents=(x1 - x0, y1 - y0, z1 - z0))
        mesh.apply_translation(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
        return self.add(mat, mesh)

    def rod(self, mat, p, q, r, sides=8):
        return self.add(mat, trimesh.creation.cylinder(radius=r, sections=sides, segment=[p, q]), sides > 6)

    def lathe(self, mat, x, y, z, profile, sides=14, scale=1.):
        """A closed turned shape. The profile runs from the foot to the rim; both ends are closed on the axis."""
        pts = [(r * scale, h * scale) for r, h in profile]
        pts = [(0., pts[0][1]), *pts, (0., pts[-1][1])]
        mesh = trimesh.creation.revolve(np.array(pts), sections=sides)
        if mesh.volume < 0:
            mesh.invert()
        mesh.apply_translation((x, y, z))
        return self.add(mat, mesh, True)

    def vessel(self, kind, mat, x, y, z=0., scale=1., content=None):
        """A pot with a shallow mouth, so that it reads as a filled vessel and not as a solid."""
        rim_r, rim_h = VESSELS[kind][-1]
        self.lathe(mat, x, y, z, [*VESSELS[kind], (rim_r * .8, rim_h - .004), (rim_r * .74, rim_h - .025)], scale=scale)
        if content:
            self.lathe(content, x, y, z, [(rim_r * .73, rim_h - .03), (rim_r * .7, rim_h - .012)], scale=scale)
        return z + rim_h * scale

    def blob(self, mat, centre, radii, seed=0, bump=0.):
        mesh = trimesh.creation.icosphere(subdivisions=2)
        if bump:
            rng = np.random.default_rng(seed)
            mesh.vertices *= (1 + bump * rng.uniform(-1, 1, len(mesh.vertices)))[:, None]
        mesh.vertices = mesh.vertices * np.array(radii) + np.array(centre)
        return self.add(mat, mesh, True)

    def gem(self, mat, centre, radii):
        """An octahedron: leaves, petals and flower heads at eight faces each."""
        verts = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)], dtype=float)
        faces = [(0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5)]
        return self.add(mat, trimesh.Trimesh(verts * np.array(radii) + np.array(centre), faces, process=False))

    def hull(self, mat, points):
        return self.add(mat, trimesh.convex.convex_hull(np.array(points, dtype=float)))

    def emit(self, role: str | None = None) -> list[str]:
        ids = []
        for table, smooth in ((self.flat, False), (self.round, True)):
            for mat, meshes in table.items():
                key = self.kit.asset(trimesh.util.concatenate(meshes) if len(meshes) > 1 else meshes[0], smooth=smooth)
                ids.append(self.kit.node(key, mat, self.origin, rot=(0, 0, self.yaw), floor=self.floor, role=role or self.role, owner=self.owner))
        return ids


class _VillageKit(Kit):
    """The shared kit in house-local coordinates, with node ids that cannot meet those of ``make_scene``."""

    def __init__(self, house: dict[str, Any], b: dict[str, Any]):
        super().__init__(random.Random(1008))
        self.house, self.b = house, b
        self.rooms = {s['id']: s for s in b['spaces']}
        self.half = house['half']

    def at(self, u: float, v: float, z: float = 0.) -> tuple[float, float, float]:
        return (u + self.half[0], v + self.half[1], z)

    def node(self, key, mat, pos=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), floor=-1, role='detail', name=None, owner=None):
        return super().node(key, mat, pos, scale, rot, floor, role, name or f'nb-{len(self.nodes):04d}', owner)

    def piece(self, u, v, z=0., yaw=0., role='furniture', floor=0, owner=None) -> _Piece:
        return _Piece(self, u, v, z, yaw, role, floor, owner)

    def place(self, kind: str, room: str, rect: tuple[float, float, float, float], mark=None) -> None:
        """Register the footprint (house-local u0, v0, u1, v1) on the plan sheet; with a ``mark``, as a movable object."""
        u0, v0, u1, v1 = rect
        poly = box(u0 + self.half[0], v0 + self.half[1], u1 + self.half[0], v1 + self.half[1])
        self.furnishing(kind, self.rooms[room], poly)
        if mark is not None:
            self.editable(kind, self.rooms[room], poly, mark)

    def lamp(self, u, v, z, drop, power) -> None:
        """A brass oil lamp on a chain from the ceiling or an eave beam."""
        p = self.piece(u, v, z - drop, role='fixture')
        p.rod('nb-brass', (0, 0, .1), (0, 0, drop), .006, 6)
        p.lathe('nb-brass', 0, 0, 0, [(.02, -.05), (.09, 0.), (.12, .035), (.05, .05), (.02, .1)], 12)
        p.gem('nb-flame', (.085, 0, .075), (.012, .012, .035))
        p.emit()
        self.light((u + self.half[0], v + self.half[1], z - drop + .12), power, '#ffb36a')


# ------------------------------------------------------------------------------------------------ the fabric of the house
def _shell(k: _VillageKit) -> None:
    """Plinth, court, roofs, parapets, verandah and gateway: everything the shared scene has no village form for."""
    house, b = k.house, k.b
    ground, court_z = house['groundZ'] - house['floorZ'], house['courtZ'] - house['floorZ']
    hu, hv = k.half
    frame = _PlanFrame(house)
    m = lambda poly: Polygon([(x / 1000, y / 1000) for x, y in poly])
    outer = box(0, 0, 2 * hu, 2 * hv)
    court = m(frame.polygon(house['court']))
    ring = m(frame.polygon(frame.rect(house['verandah'])))
    mitre = {'join_style': 2}

    # ground of the plot, plinth with its geru band, the sunken court and its two sandstone treads
    px = [p[0] / 1000 for p in b['plot']]
    py = [p[1] / 1000 for p in b['plot']]
    k.rect((min(px) - 5, min(py) - 6, ground - .12, max(px) + 5, max(py) + 5, ground), 'nb-lane', role='terrain')
    k.poly_mesh(outer.difference(court), ground, -.15, 'nb-mud', role='plinth')
    k.poly_mesh(outer.buffer(.012, **mitre).difference(outer), ground, .02, 'nb-geru', 0, 'plinth', 'plinth-geru-band')
    floor = court.buffer(-TREAD, **mitre)
    k.poly_mesh(court.difference(floor), ground, court_z / 2, 'nb-sandstone', 0, 'stair', 'court-tread')
    k.poly_mesh(floor, ground, court_z, 'nb-earth', 0, 'floor', 'court-floor')

    # flat mud roof on planks and joists, behind the parapets (role 'roof' too: section A-A cuts that role)
    rooms = outer.difference(ring)
    height = b['brief']['floor_height_mm'] / 1000
    k.poly_mesh(rooms.buffer(-.02, **mitre), house['roomH'] - .012, house['roomH'] - .001, 'nb-plank', 0, 'ceiling', 'plank-ceiling')
    k.poly_mesh(rooms.buffer(-WALL_MM / 1000, **mitre), height, house['wallTop'], 'nb-mud-roof', 0, 'roof', 'mud-roof')
    edge = rooms.difference(rooms.buffer(-WALL_MM / 1000, **mitre))
    k.poly_mesh(edge, height, house['parapet'] - .06, 'nb-lime', 0, 'roof', 'parapet')
    k.poly_mesh(edge.buffer(.03, **mitre), house['parapet'] - .06, house['parapet'], 'nb-lime-shade', 0, 'roof', 'parapet-coping')
    iu, iv = frame.rect(house['verandah'])[2] + .2, frame.rect(house['verandah'])[3] + .2        # courtyard wall centre lines
    joists = k.piece(0, 0, house['roomH'] - .04, role='ceiling')
    for i in range(int((2 * hu - 1.3) / .58) + 1):
        u = -hu + .65 + .58 * i
        for side in (-1, 1):
            joists.rod('nb-teak-dark', (u, side * iv, 0), (u, side * (hv + .2), 0), .062, 6)
    for i in range(int((2 * iv - .6) / .58) + 1):
        v = -iv + .5 + .58 * i
        for side in (-1, 1):
            joists.rod('nb-teak-dark', (side * iu, v, 0), (side * (hu + .2), v, 0), .062, 6)
    joists.emit()
    spouts = k.piece(0, 0, house['wallTop'], role='pipe')
    for u, v, du, dv in ((-8, -hv, 0, -1), (8, -hv, 0, -1), (-6, hv, 0, 1), (6, hv, 0, 1), (-hu, -5, -1, 0), (-hu, 6, -1, 0), (hu, -6, 1, 0), (hu, 7, 1, 0)):
        spouts.rod('nb-clay', (u - du * .5, v - dv * .5, .06), (u + du * .45, v + dv * .45, -.03), .065, 8)
    spouts.emit()
    _painted_dado(k, ring)
    _verandah(k)
    _gateway(k, ground)

    # packed-earth ramp from the cattle door to the lane on the east side
    v0, width = next((o['at'] - hv + .5, o['w']) for w in house['walls'] if w['role'] == 'outer' and w['a'][0] > hu - 1 and w['b'][0] > hu - 1
                     for o in w['openings'] if o['kind'] == 'door')
    half = width / 2 + .2
    k.piece(hu, v0, 0, role='stone-pad', floor=-1).hull('nb-earth', [(x, s * half, z) for s in (-1, 1) for x, z in ((0, -.02), (0, ground), (2.4, ground))]).emit()


def _painted_dado(k: _VillageKit, ring: Polygon) -> None:
    """The knee-high geru band on the verandah side of the courtyard walls, cut at every door."""
    band = ring.difference(ring.buffer(-.012, join_style=2))
    hosts = {w['id']: w for w in k.b['walls']}
    for o in k.b['openings']:
        if o['sill'] == 0:
            x, y, _, width, _ = _opening_frame(k, o, hosts)
            band = band.difference(Point(x, y).buffer(width / 2 + .16))
    k.poly_mesh(band, .001, .5, 'nb-geru', 0, 'wall-panel', 'verandah-geru-dado')


def _verandah(k: _VillageKit) -> None:
    """Carved timber pillars on stone bases, eave beams, rafters and the four clay-tile pent roofs round the court."""
    house = k.house
    pillars, beams = _pillar_lines(house)
    h = house['verandahBeam']
    top = h - .24
    for u, v, yaw in pillars:
        p = k.piece(u, v, 0, yaw, 'post')
        p.box('nb-sandstone', -.2, -.2, 0, .2, .2, .18).box('nb-sandstone', -.16, -.16, .18, .16, .16, .24)
        p.box('nb-teak', -.11, -.11, .24, .11, .11, .68)
        p.lathe('nb-teak', 0, 0, 0, [(.1, .68), (.085, .78), (.12, .98), (.108, 1.09), (.085, 1.2), (.098, 1.32), (.08, 1.4), (.076, 1.9),
                                      (.09, 1.96), (.076, 2.04), (.1, top - .22), (.12, top - .13), (.1, top - .06), (.13, top)], 8)
        p.box('nb-teak-dark', -.14, -.14, top, .14, .14, top + .1)
        for i in range(3):                                            # two-armed bracket (toda), three stepped layers
            arm, z = .2 + .12 * i, top + .1 + .045 * i
            p.box('nb-teak', -arm, -.075, z, arm, .075, z + .047)
        p.emit()
    for q in beams.values():
        (x0, y0, _), (x1, y1, _) = k.at(q[0], q[1]), k.at(q[2], q[3])
        k.rect((x0, y0, h, x1, y1, h + .22), 'nb-teak', 0, 'fascia')

    pent = _pent(house)
    u1, v1 = pent['wall'][2:]
    e, f = pent['eave'][2:]
    run, z0, z1 = pent['run'], pent['top_z'], pent['eave_z']
    drop = lambda d: z0 - pent['slope'] * d
    for side, yaw, span, wall, eave in (('south', 0., u1, v1, e), ('east', math.pi / 2, v1, u1, f), ('north', math.pi, u1, v1, e), ('west', -math.pi / 2, v1, u1, f)):
        # local frame of one roof: x along the wall, y from the wall (at -wall) towards the court
        slab = k.piece(0, 0, 0, yaw, 'roof', owner=f'pent-roof-{side}')
        slab.hull('nb-tile', [(s * w, -wall + d, z - t) for s in (-1, 1) for w, d, z in ((span, 0, z0), (eave, run, z1)) for t in (0, .05)])
        slab.emit()
        rolls = k.piece(0, 0, 0, yaw, 'roof-edge', owner=f'pent-roof-{side}')
        rafters = k.piece(0, 0, 0, yaw, 'soffit', owner=f'pent-roof-{side}')
        n = int(2 * span / .26)
        for i in range(1, n):
            x = -span + 2 * span * i / n
            d = min(run, span - abs(x))
            if d > .15:
                rolls.rod('nb-tile-roll', (x, -wall, drop(0) + .012), (x, -wall + d, drop(d) + .012), .05, 6)
            if i % 2 and d > .3:
                rafters.rod('nb-teak-dark', (x, -wall, drop(0) - .09), (x, -wall + d - .05, drop(d) - .09), .035, 6)
        # valley: each roof carries the one at its left end
        rolls.rod('nb-tile-roll', (-span, -wall, z0 + .03), (-eave, -wall + run, z1 + .03), .07, 6)
        rolls.emit()
        rafters.emit()


def _gateway(k: _VillageKit, ground: float) -> None:
    """Chabutra, step, side seats and the small tiled canopy over the gate."""
    u0, v0, u1, v1 = k.house['gate']['chabutra']
    hv = k.half[1]
    p = k.piece(0, -hv, 0, role='porch', floor=-1, owner='gate-chabutra')
    p.box('nb-lime-shade', u0, v0 + .6 + hv, ground + .16, u1, v1 + hv - .012, CHABUTRA_Z)
    p.box('nb-geru', u0 - .008, v0 + .592 + hv, ground, u1 + .008, v1 + hv - .012, ground + .16)
    p.box('nb-lime-shade', u0 + .5, v0 + hv, ground, u1 - .5, v0 + .6 + hv, STEP_Z)
    for side in (-1, 1):
        a, c = sorted((side * 1.6, side * (u1 - .15)))
        p.box('nb-lime', a, v1 + hv - 1.15, CHABUTRA_Z, c, v1 + hv - .012, CHABUTRA_Z + .45)
    p.emit()
    c = k.piece(0, -hv, 0, role='canopy', owner='gate-canopy')
    for u in (-1.75, -.6, .6, 1.75):
        c.box('nb-teak', u - .06, -.86, 2.95, u + .06, .02, 3.09)
        c.rod('nb-teak-dark', (u, -.02, 2.72 if abs(u) > 1.5 else 2.95), (u, -.7, 2.97), .035, 6)
    lo, hi, reach = 3.09, 3.44, 1.
    c.hull('nb-tile', [(s * 2.1, y, z - t) for s in (-1, 1) for y, z in ((-reach, lo), (0, hi)) for t in (0, .05)])
    for i in range(1, 17):
        u = -2.1 + 4.2 * i / 17
        c.rod('nb-tile-roll', (u, -reach, lo + .012), (u, 0, hi + .012), .05, 6)
    c.emit()
    for side in (-1, 1):
        k.lamp(side * 1.5, -hv - .55, 2.95, .55, 8)


# ------------------------------------------------------------------------------------------------ doors and windows
def _opening_frame(k: _VillageKit, o: dict[str, Any], hosts: dict[str, dict]) -> tuple[float, float, float, float, float]:
    """Centre, yaw, width and wall thickness (m) of an opening. The yaw turns local +y into the room it belongs to."""
    wall = hosts[o['wall_id']]
    a, c = np.array(wall['a']), np.array(wall['b'])
    along = (c - a) / np.linalg.norm(c - a)
    centre = a + along * (o['offset'] + o['width'] / 2)
    t = wall['thickness']
    room = o.get('swing') or next(r for r in o['connects'] if r in k.rooms and k.rooms[r]['kind'] not in ('veranda', 'courtyard'))
    normal = np.array([-along[1], along[0]])
    if not Polygon(k.rooms[room]['polygon']).contains(Point(*(centre + normal * (t / 2 + 200)))):
        normal = -normal
    return (*(centre / 1000), math.atan2(-normal[0], normal[1]), o['width'] / 1000, t / 1000)


def _joinery(k: _VillageKit, motion: dict[str, Any]) -> None:
    """Post-and-lintel frames for every aperture of the building, with working leaves and shutters (shown open)."""
    hosts = {w['id']: w for w in k.b['walls']}
    for o in k.b['openings']:
        x, y, yaw, w, t = _opening_frame(k, o, hosts)
        u, v = x - k.half[0], y - k.half[1]
        if o['kind'] == 'window':
            _window(k, motion, o, u, v, yaw, w, t)
        else:
            _door(k, motion, o, u, v, yaw, w, t)


def _hung(k: _VillageKit, piece_at, u, v, yaw, pivot, closed, opened) -> dict[str, Any]:
    """One hung leaf: built in its open pose, with the turn that closes it. ``pivot`` is in the opening's frame."""
    ca, sa = math.cos(yaw), math.sin(yaw)
    pu, pv = u + ca * pivot[0] - sa * pivot[1], v + sa * pivot[0] + ca * pivot[1]
    ids = piece_at(pu, pv, yaw + opened)
    return {'ids': ids, 'pivot': [round(c, 4) for c in k.at(pu, pv, 0.)], 'angle': closed - opened, 'reverse': True}


def _door(k: _VillageKit, motion, o, u, v, yaw, w, t) -> None:
    gate, h = o['kind'] == 'entry', o['height'] / 1000
    post, depth = (.22, t / 2 + .02) if gate else (.14, t / 2 + .02)
    wood = 'nb-teak-dark' if gate else 'nb-teak'
    f = k.piece(u, v, 0, yaw, 'joinery', owner=o['id'])
    for s in (-1, 1):
        a, c = sorted((s * (w / 2 - .03), s * (w / 2 - .03 + post)))
        f.box(wood, a, -depth, 0, c, depth, h).box(wood, a - .02, -depth - .02, h - .16, c + .02, depth + .02, h - .04)
    f.box(wood, -w / 2 - post - .18, -depth - .01, h - .02, w / 2 + post + .18, depth + .01, h + .16)
    f.emit()
    k.piece(u, v, 0, yaw, 'threshold', owner=o['id']).box('nb-teak-dark', -w / 2 + .03, -depth, 0, w / 2 - .03, depth, .03).emit()
    outside = -(t / 2 + .006)
    if not (o['kind'] == 'cased' or all(k.rooms[r]['kind'] not in ('veranda',) for r in o['connects'] if r in k.rooms) and not gate):
        _painted_border(k, u, v, yaw, w / 2 + post, h, outside, gate)
        _toran(k, u, v, yaw, w, h, -depth - .05)
    if o['kind'] == 'cased':
        return

    # two ledged leaves, hung on the room-side face of the frame
    leaf_w, th = w / 2 - .035, .06 if gate else .045
    opened = 1.6 if gate else 1.75

    def leaf(pu, pv, turn):
        p = k.piece(pu, pv, 0, turn, 'door', owner=o['id'])
        p.box(wood, 0, -th / 2, .04, leaf_w, th / 2, h - .03)
        for z in (.25, h / 2, h - .35):
            p.box('nb-teak-dark', .02, -th / 2 - .018, z, leaf_w - .02, th / 2 + .018, z + .12)
        p.rod('nb-iron', (leaf_w - .09, -th / 2 - .035, h * .5 + .2), (leaf_w - .09, th / 2 + .035, h * .5 + .2), .03, 8)
        if gate:
            for z in (.31, h / 2 + .06, h - .29):
                for i in range(6):
                    p.gem('nb-brass', (.12 + (leaf_w - .24) * i / 5, 0, z), (.022, th / 2 + .035, .022))
        return p.emit()

    y = depth + th / 2 + .025
    motion[o['id']] = {'parts': [_hung(k, leaf, u, v, yaw, (-(w / 2 - .02), y), 0., opened),
                                 _hung(k, leaf, u, v, yaw, (w / 2 - .02, y), math.pi, math.pi - opened)],
                       'initial': 1, 'clearWidth': round(w - .06, 3)}


def _painted_border(k: _VillageKit, u, v, yaw, half, h, y, gate) -> None:
    """Mandana border: a geru strip with lime lozenges up both sides of a door and over its lintel."""
    p = k.piece(u, v, 0, yaw, 'art')
    a, c, top = half + .04, half + (.24 if gate else .17), h + .24
    mid, r = (a + c) / 2, (c - a) * .32
    for s in (-1, 1):
        p.box('nb-geru', min(s * a, s * c), y - .004, .5, max(s * a, s * c), y + .004, top)
        for i in range(int((top - .6) / (3 * r)) + 1):
            p.gem('nb-cotton', (s * mid, y - .004, .6 + 3 * r * i), (r, .004, r))
    p.box('nb-geru', -c, y - .004, top, c, y + .004, top + c - a)
    n = max(3, int(2 * mid / (3 * r)))
    for i in range(n + 1):
        p.gem('nb-cotton', (-mid + 2 * mid * i / n, y - .004, top + (c - a) / 2), (r, .004, r))
    p.emit()


def _toran(k: _VillageKit, u, v, yaw, w, h, y) -> None:
    """Mango leaves and marigolds on a cord across the lintel."""
    p = k.piece(u, v, h + .06, yaw, 'decor')
    n = int(w / .09)
    for i in range(n + 1):
        s = i / n
        x, z = -w / 2 + w * s, -.2 * s * (1 - s)
        p.gem('nb-mango-leaf', (x, y, z - .08), (.026, .005, .08))
        if i % 3 == 0:
            p.gem('nb-marigold', (x, y - .012, z), (.028, .022, .028))
    for s in (-1, 1):
        for i in range(6):
            p.gem('nb-marigold', (s * (w / 2 + .03), y - .01, -.05 - .055 * i), (.026, .022, .026))
    p.emit()


def _window(k: _VillageKit, motion, o, u, v, yaw, w, t) -> None:
    sill, h = o['sill'] / 1000, o['height'] / 1000
    head, depth = sill + h, t / 2 + .02
    f = k.piece(u, v, 0, yaw, 'joinery', owner=o['id'])
    for s in (-1, 1):
        a, c = sorted((s * (w / 2 - .05), s * (w / 2 + .03)))
        f.box('nb-teak', a, -depth, sill, c, depth, head)
    f.box('nb-teak', -w / 2 - .16, -depth, head - .03, w / 2 + .16, depth, head + .09)
    f.box('nb-teak-dark', -w / 2 - .07, -depth - .02, sill - .05, w / 2 + .07, depth, sill + .02)
    f.emit()
    bars = k.piece(u, v, 0, yaw, 'joinery', owner=o['id'])
    n = max(3, round(w / .13))
    for i in range(1, n):
        bars.rod('nb-iron', (-w / 2 + w * i / n, 0, sill), (-w / 2 + w * i / n, 0, head - .02), .013, 6)
    bars.emit()
    if o['sill'] >= VENT_SILL:
        return

    # plank shutters folded back on the room-side wall face; one half turn closes them
    leaf_w, th = w / 2 - .01, .03

    def shutter(pu, pv, turn):
        p = k.piece(pu, pv, 0, turn, 'door', owner=o['id'])
        p.box('nb-teak', 0, -th / 2, sill + .025, leaf_w, th / 2, head - .035)
        for z in (sill + h * .2, head - h * .2 - .07):
            p.box('nb-teak-dark', .02, -th / 2 - .008, z, leaf_w - .02, th / 2 + .008, z + .07)
        return p.emit()

    y = depth + th / 2 + .012
    motion[o['id']] = {'parts': [_hung(k, shutter, u, v, yaw, (-w / 2, y), 0., math.pi), _hung(k, shutter, u, v, yaw, (w / 2, y), math.pi, 0.)],
                       'initial': 1, 'clearWidth': round(w - .1, 3)}
    for part, angle in zip(motion[o['id']]['parts'], (-math.pi, math.pi)):
        part['angle'] = angle                                         # through the room, never through the wall


# ------------------------------------------------------------------------------------------------ furnishings
def _charpai(k: _VillageKit, room: str, u, v, turned=False, long=1.9, wide=.95, quilt: str | None = None, name='charpai') -> None:
    """Rope-strung cot on turned legs."""
    mark = k.edit_mark()
    h = .45
    z = k.house['courtZ'] - k.house['floorZ'] if room == 'aangan' else 0.
    p = k.piece(u, v, z, math.pi / 2 if turned else 0.)
    for a in (-1, 1):
        for c in (-1, 1):
            p.lathe('nb-teak', a * (long / 2 - .04), c * (wide / 2 - .04), 0, [(.035, 0), (.05, .06), (.04, .15), (.055, .22), (.04, .3), (.045, h + .03)], 8)
        p.rod('nb-teak', (-long / 2, a * (wide / 2 - .04), h - .04), (long / 2, a * (wide / 2 - .04), h - .04), .03, 8)
        p.rod('nb-teak', (a * (long / 2 - .04), -wide / 2, h - .04), (a * (long / 2 - .04), wide / 2, h - .04), .03, 8)
    p.box('nb-rope', -long / 2 + .05, -wide / 2 + .05, h - .055, long / 2 - .05, wide / 2 - .05, h - .035)
    if quilt:
        p.box(quilt, -long / 2 + .28, -wide / 2 - .02, h - .034, long / 2 - .02, wide / 2 + .02, h + .03)
        p.blob('nb-cotton', (-long / 2 + .2, 0, h + .02), (.13, wide * .3, .06))
    p.emit()
    du, dv = (wide / 2, long / 2) if turned else (long / 2, wide / 2)
    k.place(name, room, (u - du, v - dv, u + du, v + dv), mark)


def _sandook(k: _VillageKit, room: str, u, v, turned=False, s=1., name='sandook') -> None:
    """Wooden chest with brass straps."""
    mark = k.edit_mark()
    p = k.piece(u, v, 0, math.pi / 2 if turned else 0.)
    p.box('nb-teak', -.45 * s, -.28 * s, .08, .45 * s, .28 * s, .56 * s).box('nb-teak-dark', -.47 * s, -.3 * s, .56 * s, .47 * s, .3 * s, .62 * s)
    for a in (-1, 1):
        for c in (-1, 1):
            p.box('nb-teak-dark', a * .42 * s - .03, c * .25 * s - .03, 0, a * .42 * s + .03, c * .25 * s + .03, .08)
    for a in (-.3, 0, .3):
        p.box('nb-brass', a * s - .03, -.31 * s, .2, a * s + .03, .31 * s, .5 * s)
    p.emit()
    du, dv = (.3 * s, .47 * s) if turned else (.47 * s, .3 * s)
    k.place(name, room, (u - du, v - dv, u + du, v + dv), mark)


def _rug(k: _VillageKit, u0, v0, u1, v1, mat='nb-durrie') -> None:
    k.piece((u0 + u1) / 2, (v0 + v1) / 2, 0, role='rug').box(mat, (u0 - u1) / 2, (v0 - v1) / 2, .001, (u1 - u0) / 2, (v1 - v0) / 2, .013).emit()


def _sikka(k: _VillageKit, u, v, z, kind='handi', mat='nb-clay') -> None:
    """A butter pot in a rope sling, hung out of reach from the joists."""
    top = k.house['roomH'] - .1
    p = k.piece(u, v, z, role='decor')
    rim = p.vessel(kind, mat, 0, 0, 0, 1., 'nb-curd')
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        x, y = .19 * math.cos(a), .19 * math.sin(a)
        p.rod('nb-rope', (0, 0, -.03), (x, y, rim * .5), .006, 5).rod('nb-rope', (x, y, rim * .5), (0, 0, rim + .35), .006, 5)
    p.rod('nb-rope', (0, 0, rim + .35), (0, 0, top - z), .008, 5)
    p.emit()


def _furnish(k: _VillageKit) -> None:
    """The household: kitchen, dairy, the child's room, guests, grain and fodder. No modern appliance anywhere."""
    props, ceiling = k.house['props'], k.house['roomH'] - .04

    # Yashoda Maiya's kitchen: a wood-fired mud chulha with two pot rests
    u, v = props['chulha']
    c = k.piece(u, v, 0, math.pi / 2, owner='chulha')
    c.box('nb-mud', -.55, -.38, 0, .55, .38, .06).box('nb-mud', -.5, .18, .06, .5, .3, .32)
    for s in (-1, 0, 1):
        c.box('nb-mud', s * .42 - .08, -.3, .06, s * .42 + .08, .3, .32)
    for s, pot, mat, content in ((-.2, 'handi', 'nb-clay-dark', 'nb-curd'), (.2, 'handi', 'nb-brass', None)):
        c.vessel(pot, mat, s, 0, .32, 1.05, content)
        c.blob('nb-ember', (s, -.08, .085), (.11, .15, .035), 5, .2)
        for dx, dy, h in ((0, -.05, .1), (.05, .03, .075), (-.05, .02, .07)):
            c.gem('nb-flame', (s + dx, dy, .1 + h), (.03, .03, h))
    for i in range(7):
        c.rod('nb-bark', (.72, -.33 + i * .09, .035 + (i % 2) * .06), (1.3, -.3 + i * .085, .04 + (i % 2) * .06), .032, 7)
    c.emit()
    k.place('chulha', 'kitchen', (u - .38, v - .55, u + .38, v + .55))
    k.place('firewood', 'kitchen', (u - .4, v + .7, u + .4, v + 1.3))
    k.light((u + k.half[0] + .3, v + k.half[1], .55), 10, '#ff8a3c')
    shelf = k.piece(-16.6, -4.65, 0)
    for z, row in ((1.5, ('lota', 'gagri', 'bowl', 'lota', 'gagri', 'lota')), (2.1, ('matki', 'handi', 'matki', 'handi', 'matki'))):
        shelf.box('nb-teak-dark', .0, -1.05, z - .04, .34, 1.05, z)
        for y in (-.9, 0, .9):
            shelf.rod('nb-teak-dark', (.02, y, z - .3), (.3, y, z - .04), .022, 6)
        for i, kind in enumerate(row):
            shelf.vessel(kind, 'nb-brass' if z < 2 else 'nb-clay', .18, -1.05 + (i + .5) * 2.1 / len(row), z, .85 if kind == 'matki' else 1.)
    shelf.emit()
    k.place('brass-and-clay-shelf', 'kitchen', (-16.6, -5.7, -16.26, -3.6))
    mark = k.edit_mark()
    stand = k.piece(-13., -9.3, 0)
    stand.box('nb-teak-dark', -.62, -.22, .24, .62, .22, .32)
    for a in (-1, 1):
        for d in (-1, 1):
            stand.box('nb-teak-dark', a * .55 - .04, d * .17 - .04, 0, a * .55 + .04, d * .17 + .04, .24)
        stand.vessel('matki', 'nb-clay', a * .34, 0, .32, 1.15)
        stand.vessel('lota', 'nb-brass', a * .34, 0, .32 + .345 * 1.15 - .02, .9)
    stand.emit()
    k.place('water-pot-stand', 'kitchen', (-13.62, -9.52, -12.38, -9.08), mark)
    mark = k.edit_mark()
    mill = k.piece(-13.5, -3.2, 0)
    mill.lathe('nb-grindstone', 0, 0, 0, [(.33, 0), (.32, .09)], 20).lathe('nb-grindstone', 0, 0, .095, [(.31, 0), (.3, .09)], 20)
    mill.rod('nb-teak-dark', (.2, 0, .18), (.2, 0, .4), .02, 8).emit()
    k.place('chakki', 'kitchen', (-13.83, -3.53, -13.17, -2.87), mark)
    veg = k.piece(-14.9, -1.6, 0)
    veg.lathe('nb-hay', 0, 0, 0, [(.14, 0), (.2, .04), (.24, .14), (.2, .12)], 14)
    for i in range(9):
        a = i * 2.4
        veg.blob(('nb-mango-leaf', 'nb-marigold', 'nb-red-cloth')[i % 3], (.06 * (i % 3) * math.cos(a), .06 * (i % 3) * math.sin(a), .15), (.05, .05, .045))
    veg.emit('decor')
    k.lamp(-14.2, -4.6, ceiling, .7, 6)

    # churning room: the tall matki, its staff tied to a post, ledges of curd pots, butter slung from the joists
    u, v = props['churn']
    d = k.piece(u, v, 0, owner='dahi-manthan')
    rim = d.vessel('matki', 'nb-clay', 0, 0, .03, 1.9, 'nb-curd')
    d.lathe('nb-rope', 0, 0, 0, [(.2, 0), (.25, .03), (.2, .06)], 14)
    d.rod('nb-teak', (.02, 0, .15), (-.04, 0, 1.85), .025, 8).lathe('nb-teak', -.04, 0, 1.83, [(.03, 0), (.045, .03), (.02, .07)], 8)
    d.lathe('nb-teak', -.46, 0, 0, [(.09, 0), (.1, .1), (.075, .25), (.07, ceiling - .1), (.11, ceiling)], 10)
    for z in (1.25, 1.5):
        d.rod('nb-rope', (-.4, 0, z), (0, 0, z - .12), .01, 6)
    for i in range(5):
        d.lathe('nb-rope', .005, 0, rim + .1 + i * .024, [(.03, 0), (.036, .012), (.03, .024)], 8)
    d.box('nb-teak', .65, -.18, 0, 1.15, .18, .12)
    d.vessel('bowl', 'nb-brass', .6, .6, 0, 1.3, 'nb-curd')
    d.emit()
    k.place('dahi-manthan', 'churn', (u - .56, v - .4, u + .4, v + .4))
    ledge = k.piece(0, 0, 0, owner='curd-pot-ledge')
    ledge.box('nb-mud', -16.6, 8.9, 0, -12.05, 9.65, .35).box('nb-mud', -16.6, .5, 0, -15.85, 2.2, .35)
    for i in range(9):
        ledge.vessel('matki', 'nb-clay-dark' if i % 3 == 1 else 'nb-clay', -16.2 + i * .48, 9.27, .35, 1.05 + (i % 2) * .1, 'nb-curd' if i % 2 else 'nb-cotton')
    for i in range(3):
        ledge.vessel('gagri' if i % 2 else 'handi', 'nb-clay', -16.22, .85 + i * .5, .35, 1.2)
    ledge.emit()
    k.place('curd-pot-ledge', 'churn', (-16.6, 8.9, -12.05, 9.65))
    k.place('milk-pot-ledge', 'churn', (-16.6, .5, -15.85, 2.2))
    for u, v, z, kind in ((-13.2, 6.6, 2.2, 'handi'), (-14.6, 7.6, 2.3, 'handi'), (-15.6, 6., 2.15, 'gagri'), (-12.9, 2., 2.25, 'handi')):
        _sikka(k, u, v, z, kind)
    k.lamp(-14., 5.4, ceiling, .7, 7)

    # the child's room: palna hung from a turned stand, a low bed, a toy horse and a ball
    u, v = props['cradle']
    mark = k.edit_mark()
    cr = k.piece(u, v, 0)
    long, wide, z = .95, .5, .62
    for s in (-1, 1):
        cr.box('nb-teak-dark', s * .75 - .08, -.35, 0, s * .75 + .08, .35, .08)
        cr.lathe('nb-teak', s * .75, 0, .08, [(.05, 0), (.065, .06), (.04, .18), (.06, .3), (.04, .45), (.042, 1.2), (.06, 1.28), (.07, 1.4)], 10)
        cr.box('nb-red-cloth', -long / 2, s * wide / 2 - .015, z, long / 2, s * wide / 2 + .015, z + .3)
        cr.box('nb-teak', s * long / 2 - .03, -wide / 2, z, s * long / 2 + .03, wide / 2, z + .42)
        for t in (-1, 1):
            cr.rod('nb-rope', (s * long / 2, t * wide / 2, z + .4), (s * .12, 0, 1.47), .008, 5)
    cr.rod('nb-teak', (-.88, 0, 1.49), (.88, 0, 1.49), .04, 8)
    cr.box('nb-teak', -long / 2, -wide / 2, z - .04, long / 2, wide / 2, z + .02).box('nb-quilt', -long / 2 + .04, -wide / 2 + .02, z + .02, long / 2 - .04, wide / 2 - .02, z + .1)
    cr.blob('nb-cotton', (-.32, 0, z + .13), (.09, .16, .04))
    for i in range(7):
        x = -.3 + i * .1
        cr.rod('nb-rope', (x, 0, 1.47), (x, 0, 1.2), .003, 4).lathe('nb-brass', x, 0, 1.165, [(.02, 0), (.018, .02), (.006, .04)], 8)
    cr.emit()
    k.place('palna', 'child', (u - .9, v - .38, u + .9, v + .38), mark)
    u, v = props['bed']
    _charpai(k, 'child', u, v, True, 1.85, 1., 'nb-quilt', 'low-bed')
    _sandook(k, 'child', -6., 14.2, s=.9)
    _rug(k, -13.6, 11., -9.9, 13.9)
    toy = k.piece(-9.3, 12.2, 0, .6, 'decor')
    toy.blob('nb-cotton', (0, 0, .22), (.16, .06, .07)).blob('nb-cotton', (.17, 0, .33), (.055, .035, .1)).blob('nb-cotton', (.22, 0, .4), (.07, .03, .035))
    toy.box('nb-red-cloth', -.17, -.08, .05, .17, .08, .07)
    for a in (-1, 1):
        for c in (-1, 1):
            toy.box('nb-cotton', a * .11 - .015, c * .04 - .015, .07, a * .11 + .015, c * .04 + .015, .2)
            toy.rod('nb-teak', (a * .13, c * .085, .045), (a * .13, c * .11, .045), .045, 10)
    toy.blob('nb-red-cloth', (.9, .5, .07), (.07, .07, .07)).emit()
    k.lamp(-11., 11., ceiling, .7, 6)

    # Nand Baba's baithak: a white gaddi with bolsters, a chowki and two lamp stands
    u = props['gaddi'][0]
    g = k.piece(u, -14.02, 0, owner='gaddi')
    g.box('nb-cotton', -3.6, -.57, 0, 3.6, .57, .14)
    for x in (-2.4, -.8, .8, 2.4):
        g.rod('nb-red-cloth', (x - .36, -.42, .27), (x + .36, -.42, .27), .13, 12)
        for s in (-1, 1):
            g.blob('nb-marigold', (x + s * .36, -.42, .27), (.05, .125, .125))
    g.emit()
    k.place('gaddi', 'baithak', (u - 3.6, -14.59, u + 3.6, -13.45))
    _rug(k, u - 3.4, -13.3, u + 3.4, -10.9)
    mark = k.edit_mark()
    t = k.piece(u, -12.2, 0)
    t.box('nb-teak', -.45, -.3, .18, .45, .3, .24)
    for a in (-1, 1):
        for c in (-1, 1):
            t.lathe('nb-teak-dark', a * .4, c * .25, 0, [(.03, 0), (.04, .06), (.03, .12), (.035, .18)], 8)
    t.vessel('lota', 'nb-brass', -.22, .05, .24, 1.1)
    t.vessel('bowl', 'nb-brass', .18, -.05, .24, 1.6)
    for i in range(5):
        t.blob('nb-marigold', (.18 + .07 * math.cos(i * 1.3), -.05 + .07 * math.sin(i * 1.3), .33), (.04, .04, .04))
    t.emit()
    k.place('chowki', 'baithak', (u - .45, -12.5, u + .45, -11.9), mark)
    for x in (-10., -2.4):
        s = k.piece(x, -13.95, 0, role='lamp')
        s.lathe('nb-brass', 0, 0, 0, [(.12, 0), (.12, .03), (.03, .06), (.02, .9), (.05, .95), (.12, 1.), (.1, 1.02)], 14)
        for i in range(5):
            a = i * 2 * math.pi / 5
            s.gem('nb-flame', (.09 * math.cos(a), .09 * math.sin(a), 1.05), (.011, .011, .032))
        s.emit()
        k.light((x + k.half[0], -13.95 + k.half[1], 1.15), 5, '#ffb36a')

    # gateway hall: mud benches clear of the gate leaves and of the baithak door
    for x0, x1, y0, y1, name in ((1.15, 1.75, -13., -10.4, 'mud-bench-east'), (-1.75, -1.15, -11.6, -10.4, 'mud-bench-west')):
        k.piece(0, 0, 0, owner='deodhi-bench').box('nb-lime-shade', x0, y0, 0, x1, y1, .42).emit()
        k.place(name, 'deodhi', (x0, y0, x1, y1))
    k.lamp(0, -12.3, ceiling, .55, 7)

    # puja room: a stepped lime altar with a kalash, bell, lamps and flowers; no figure is placed here
    u = props['puja'][0]
    a = k.piece(u, -14.6, 0, owner='puja-vedi')
    a.box('nb-lime', -1.2, 0, 0, 1.2, .65, .75).box('nb-lime', -.9, 0, .75, .9, .4, 1.05)
    a.box('nb-geru', -1.205, .645, .3, 1.205, .655, .42)
    rim = a.vessel('lota', 'nb-brass', 0, .2, 1.05, 1.5)
    for i in range(6):
        t = i * math.pi / 3
        a.gem('nb-mango-leaf', (.07 * math.cos(t), .2 + .07 * math.sin(t), rim + .02), (.03, .03, .06))
    a.blob('nb-bark', (0, .2, rim + .06), (.055, .055, .065))
    a.lathe('nb-brass', .5, .2, 1.05, [(.045, 0), (.04, .02), (.03, .07), (.01, .12), (.02, .22)], 12)
    a.blob('nb-cotton', (-.5, .22, 1.09), (.09, .045, .04))
    for x, y, z in ((-.28, .3, 1.05), (.28, .3, 1.05), (0, .52, .75)):
        a.lathe('nb-clay', x, y, z, [(.025, .002), (.042, .016), (.05, .028)], 10).gem('nb-flame', (x, y + .03, z + .055), (.011, .011, .032))
    a.vessel('bowl', 'nb-brass', .75, .52, .75, 1.6)
    for i in range(17):
        s = i / 16
        a.gem('nb-marigold', (-1.12 + 2.24 * s, .67, .7 - .5 * s * (1 - s)), (.032, .025, .032))
    a.emit()
    k.place('puja-vedi', 'puja', (u - 1.2, -14.6, u + 1.2, -13.95))
    _rug(k, u - 1., -13.6, u + 1., -12.4)
    k.light((u + k.half[0], -13.6 + k.half[1], 1.5), 6, '#ffb36a')

    # sleeping rooms and the inner room
    _charpai(k, 'sleep-west', -13.6, -12.6, quilt='nb-quilt')
    _sandook(k, 'sleep-west', -16.2, -11., True)
    k.lamp(-13.6, -11.3, ceiling, .7, 5)
    _charpai(k, 'sleep-east', 11.2, -13.2, long=2., wide=1.4, quilt='nb-quilt', name='wide-charpai')
    _charpai(k, 'sleep-east', 14.8, -12.1, True, quilt='nb-cotton')
    _sandook(k, 'sleep-east', 8., -14.2, s=1.1)
    _rug(k, 9., -12.1, 13., -10.8)
    k.lamp(9.6, -11.4, ceiling, .7, 5)
    r = k.piece(2.35, 14.25, 0, owner='quilt-rack')
    r.box('nb-teak-dark', -1.8, -.28, 1.05, 1.8, .28, 1.11)
    for s in (-1, 1):
        r.box('nb-teak-dark', s * 1.75 - .05, -.28, 0, s * 1.75 + .05, .28, 1.05)
    for i in range(6):
        r.box(('nb-red-cloth', 'nb-quilt', 'nb-cotton')[i % 3], -1.6, -.24, 1.112 + i * .09, -.2, .24, 1.194 + i * .09)
        if i < 4:
            r.box(('nb-cotton', 'nb-durrie')[i % 2], .2, -.24, 1.112 + i * .09, 1.6, .24, 1.194 + i * .09)
    r.emit()
    k.place('quilt-rack', 'inner', (.55, 13.97, 4.15, 14.53))
    _sandook(k, 'inner', -3.4, 14.2)
    _rug(k, -2.6, 11., 2.6, 13.2)
    k.lamp(0, 12., ceiling, .7, 6)

    # grain store: mud kothis, sacks, a loft with its ladder
    jars = k.piece(0, 0, 0, owner='kothi')
    for i, (u, v) in enumerate(props['kothis']):
        s, h = 1. + .06 * (i == 3), 1.55 + (i % 2) * .2
        jars.lathe('nb-mud', u, v, 0, [(.42 * s, 0), (.5 * s, .1), (.5 * s, h * .7), (.44 * s, h * .88), (.27 * s, h), (.27 * s, h + .08)], 18)
        jars.lathe('nb-geru', u, v, 0, [(.504 * s, .5), (.504 * s, .58)], 18).lathe('nb-teak-dark', u, v, h + .08, [(.3, 0), (.3, .035)], 18)
        k.place(f'grain-kothi-{i + 1}', 'grain', (u - .5, v - .5, u + .5, v + .5))
    jars.emit()
    sacks = k.piece(0, 0, 0, owner='grain-sacks')
    for i, (u, v) in enumerate(((13., 10.9), (13.75, 10.95), (14.5, 10.9), (13.4, 11.55), (14.15, 11.6), (5.4, 12.2), (6.2, 11.2))):
        sacks.blob('nb-rope', (u, v, .29), (.33, .26, .31), i, .05).blob('nb-rope', (u, v, .62), (.09, .08, .07), i, .1)
    sacks.emit()
    k.place('grain-sacks', 'grain', (12.65, 10.6, 14.85, 11.9))
    u = props['loft'][0]
    loft = k.piece(u, 0, 0, owner='loft')
    loft.box('nb-plank', -2.9, 13.3, 2., 1.7, 14.6, 2.05).box('nb-teak-dark', -2.9, 13.25, 1.88, 1.7, 13.37, 2.)
    for x in (-2.85, 1.65):
        loft.box('nb-teak-dark', x - .05, 13.25, 0, x + .05, 13.37, 1.88)
    for i in range(4):
        loft.vessel('basket' if i % 2 else 'matki', 'nb-hay' if i % 2 else 'nb-clay', -2.4 + i * .85, 14., 2.05, 1. if i % 2 else 1.25)
    for x in (-1.12, -.68):
        loft.rod('nb-teak', (x, 11.95, 0), (x, 13.32, 2.45), .03, 8)
    for i in range(1, 8):
        s = i / 8
        loft.rod('nb-teak', (-1.12, 11.95 + 1.37 * s, 2.45 * s), (-.68, 11.95 + 1.37 * s, 2.45 * s), .02, 6)
    loft.emit()
    k.place('loft-over', 'grain', (u - 2.9, 13.25, u + 1.7, 14.6))
    k.place('loft-ladder', 'grain', (u - 1.15, 11.92, u - .65, 13.25))
    k.lamp(9.6, 12., ceiling, .6, 5)

    # fodder room by the cattle door: hay, a mud manger, yokes and a plough
    hay = k.piece(15.4, 0, 0, owner='hay')
    for i in range(3):
        hay.blob('nb-hay', (0, -7.6 + 2.3 * i, .2), (.95, .95, .6), i, .07)
    hay.emit()
    k.place('hay', 'fodder', (14.5, -8.5, 16.35, -2.1))
    khor = k.piece(16.2, 7.5, 0, owner='manger')
    khor.box('nb-mud', -.4, -1.5, 0, .4, 1.5, .4)
    for x0, x1, y0, y1 in ((-.4, -.28, -1.5, 1.5), (.28, .4, -1.5, 1.5), (-.28, .28, -1.5, -1.38), (-.28, .28, 1.38, 1.5)):
        khor.box('nb-mud', x0, y0, .4, x1, y1, .62)
    khor.blob('nb-hay', (0, 0, .45), (.27, 1.3, .16), 9, .1).emit()
    k.place('manger', 'fodder', (15.8, 6., 16.6, 9.))
    tools = k.piece(0, 0, 0, owner='yoke-and-plough')
    for v in (-1.3, .9):
        tools.rod('nb-teak', (16.35, v, .05), (16.45, v + 1.7, .95), .05, 8)
        for s in (.18, .82):
            tools.rod('nb-teak-dark', (16.36 + .1 * s, v + 1.7 * s, .05 + .9 * s), (16.2, v + 1.7 * s, .4 + .9 * s), .02, 6)
    tools.rod('nb-teak', (12.35, 7.4, .05), (12.25, 8.9, 1.5), .045, 8).rod('nb-teak-dark', (12.35, 7.4, .05), (12.38, 6.85, .1), .055, 8)
    tools.rod('nb-iron', (12.38, 6.9, .09), (12.38, 6.65, .03), .025, 6)
    for i, (u, v) in enumerate(((13., -9.2), (13.65, -9.3))):
        tools.vessel('basket', 'nb-hay', u, v, 0, .95)
    tools.emit()
    k.lamp(14., 2., ceiling, .7, 6)


def _courtyard(k: _VillageKit) -> None:
    """The aangan: tulsi chaura in a lotus mandana, ukhal, twin arjuna trees, the kadamba with its jhula."""
    yard, z = k.house['courtyard'], k.house['courtZ'] - k.house['floorZ']
    (mu, mv), radius = yard['mandana']['center'], yard['mandana']['radius']
    disc = lambda r: Point(0, 0).buffer(r, 24)
    circle = lambda r, line: disc(r).difference(disc(r - line))
    art = unary_union([circle(radius, .07), circle(radius * .62, .05), *_petals(16, radius * .79, .3, .13), *_petals(8, radius * .44, .27, .16)])
    white = k.piece(mu, mv, z, role='rug').add('nb-cotton', extrude(art, 0., .006))
    white.emit()

    u, v = yard['tulsi']
    t = k.piece(u, v, z, role='planter', owner='tulsi-chaura')
    t.box('nb-lime', -.62, -.62, 0, .62, .62, .18).box('nb-lime', -.42, -.42, .18, .42, .42, .95).box('nb-lime', -.5, -.5, .95, .5, .5, 1.05)
    t.box('nb-geru', -.425, -.425, .3, .425, .425, .42).box('nb-lime', -.2, -.6, .18, .2, -.42, .32)
    t.lathe('nb-earth', 0, 0, 1.05, [(.38, 0), (.36, .03)], 14)
    t.lathe('nb-clay', 0, -.52, .32, [(.025, .002), (.042, .016), (.05, .028)], 10).gem('nb-flame', (0, -.55, .38), (.012, .012, .035))
    t.emit()
    x, y, _ = k.at(u, v)
    k.plant(x, y, z + 1.07, 'tulsi', .62, 0)
    k.place('tulsi-chaura', 'aangan', (u - .62, v - .62, u + .62, v + .62))
    k.light((x, y - 1., z + .8), 5, '#ffb36a')

    u, v = yard['ukhal']
    m = k.piece(u, v, z, owner='ukhal')
    m.lathe('nb-teak-dark', 0, 0, 0, [(.2, 0), (.22, .04), (.16, .18), (.14, .28), (.17, .42), (.19, .5), (.13, .5), (.1, .44)], 16)
    m.rod('nb-teak', (.36, -.1, .03), (.1, -.02, 1.45), .035, 8).emit()
    k.place('ukhal', 'aangan', (u - .22, v - .22, u + .22, v + .22))

    for (u, v), scale in (*((pos, .62) for pos in yard['arjuna']), (yard['kadamba'], .72)):
        x, y, _ = k.at(u, v)
        k.plant(x, y, z, 'tree_shade', scale=scale, f=0)
        k.piece(u, v, z, role='planter').lathe('nb-mud', 0, 0, 0, [(.62, 0), (.6, .14), (.46, .14), (.44, .05)], 18).emit()
    (u, v), (su, sv), top = yard['kadamba'], yard['swing']['pos'], yard['swing']['branchZ']
    limb = k.piece(u, v, z, role='landscape', owner='jhula')
    path = [(0, 0, 1.9), (.6, -.2, 2.75), (su - u - .2, sv - v - .05, top + .1), (su - u + 1.3, sv - v + .1, top + .4)]
    for p, q, r in zip(path, path[1:], (.13, .11, .08)):
        limb.rod('nb-bark', p, q, r, 10).blob('nb-bark', q, (r, r, r))
    limb.emit()
    s = k.piece(su, sv, z, owner='jhula')
    s.box('nb-teak', -.5, -.2, .5, .5, .2, .56)
    for a in (-1, 1):
        s.rod('nb-rope', (a * .42, 0, .56), (a * .38, 0, top + .1), .014, 6)
        for i in range(18):
            q = (i + .5) / 18
            s.gem('nb-marigold', (a * (.42 - .04 * q), 0, .56 + (top - .5) * q), (.035, .035, .035))
    s.emit()
    k.place('jhula', 'aangan', (su - .5, sv - .2, su + .5, sv + .2))

    _charpai(k, 'aangan', 4.4, -4.2, quilt='nb-cotton', name='courtyard-charpai')
    w = k.piece(-7.4, -5.5, z, owner='washing-stone')
    w.box('nb-sandstone', -.75, -.5, 0, .75, .5, .06)
    for i in range(4):
        w.vessel('matki' if i == 2 else 'lota', 'nb-clay' if i == 2 else 'nb-brass', -.5 + i * .33, .1 * (i % 2), .06, .9 if i == 2 else 1.2)
    w.emit()
    k.place('washing-stone', 'aangan', (-8.15, -6., -6.65, -5.))
    pu, pv = k.house['court'][2] + .2, k.house['court'][3] + .2
    for u, v in ((0, -pv), (0, pv), (-pu, 0), (pu, 0)):
        k.lamp(u, v, k.house['verandahBeam'], .5, 8)
    pots = k.piece(0, 0, 0, owner='verandah-pots')
    for i, (u, v) in enumerate(((10.9, 9.1), (11.2, 8.55), (10.4, 9.2), (-11.1, 9.1), (-10.6, 9.2))):
        pots.vessel('matki' if i % 2 == 0 else 'gagri', 'nb-clay' if i % 3 else 'nb-clay-dark', u, v, 0, 1.2)
    pots.emit()


def _petals(count: int, r: float, long: float, wide: float) -> list[Polygon]:
    """A ring of lotus petals at radius ``r``, each a little longer towards the outside."""
    turns = np.linspace(0, 2 * math.pi, 14)[:-1]
    petal = Polygon([(r + long * math.cos(t) * (1.25 if math.cos(t) > 0 else 1.), wide * math.sin(t)) for t in turns])
    return [rotate(petal, 2 * math.pi * i / count, origin=(0, 0), use_radians=True) for i in range(count)]


# ------------------------------------------------------------------------------------------------ the scene document
def make_nand_bhavan_scene(b: dict[str, Any], report: dict[str, Any], house: dict[str, Any]) -> dict[str, Any]:
    """The shared scene (walls with their apertures, floors, colliders, rooms, solar, camera and walk contracts) with the
    contemporary fit-out replaced by village construction and furnishings."""
    bare = {**b, 'spaces': [{**s, 'furnishedBySample': True} for s in b['spaces']]}
    scene = make_scene(bare, report)
    scene['materials'].update(materials())
    keep = {'wall': 'nb-lime', 'floor': 'nb-mud', 'finish': 'nb-lipai'}
    nodes = []
    for n in scene['nodes']:
        if n['role'] in keep and n['id'] != 'aangan/floor':
            nodes.append({**n, 'material': keep[n['role']]})
        elif n['id'].startswith('roof-floor-'):
            nodes.append({**n, 'material': 'nb-lime'})                # its edge shows between wall and parapet
    k = _VillageKit(house, b)
    motion: dict[str, Any] = {}
    _shell(k)
    _joinery(k, motion)
    _furnish(k)
    _courtyard(k)

    scene['nodes'] = nodes + k.nodes
    if len({n['id'] for n in scene['nodes']}) != len(scene['nodes']):
        raise DesignError('NAND_BHAVAN_SCENE', 'Scene node ids are not unique.')
    scene['assets'].update(k.assets)
    used = {n['asset'] for n in scene['nodes']}
    scene['assets'] = {key: asset for key, asset in scene['assets'].items() if key in used}
    scene['colliders'] = [c for c in scene['colliders'] if c.get('kind') == 'wall'] + k.colliders
    scene.update(lights=k.lights, furniture=k.furniture, editables=k.editables, vegetation=k.vegetation, lawns=[], gate_model=[], door_motion=motion)

    hu, hv = k.half
    cx, cy = hu, hv
    eye = 1.62
    ground = house['groundZ'] - house['floorZ']
    scene['cameras'] = {
        'hero': {'position': [cx + 22., -19., 9.], 'target': [cx - .5, 8., .9], 'fov': 44},
        'dollhouse': {'position': [cx + 21., -17., 36.], 'target': [cx, cy, 0.], 'fov': 42},
        'interior': {'position': [cx - 7.8, cy - 7.5, eye], 'target': [cx + 2.5, cy + 2.4, .7], 'fov': 62},
        'gate': {'position': [cx + 3.2, -9.5, ground + eye], 'target': [cx - .3, 0., 1.5], 'fov': 52},
        'courtyard': {'position': [cx + 7.9, cy - 6.1, ground + .15 + eye], 'target': [cx - 4., cy + 3., .9], 'fov': 60},
        'kitchen': {'position': [cx - 13.3, cy - .8, eye], 'target': [cx - 15.4, cy - 7., .7], 'fov': 62},
        'dairy': {'position': [cx - 12.6, cy + 1.4, eye], 'target': [cx - 15.2, cy + 7.5, .9], 'fov': 62},
        'child': {'position': [cx - 5.3, cy + 12., eye], 'target': [cx - 12.5, cy + 12.5, .7], 'fov': 62},
    }
    scene['walk'] = {'eye_height': eye, 'arrival': {'position': [cx, -5.2, ground], 'yaw_deg': 0},
                     'floors': [{'floor': 0, 'position': [cx, cy - 8.6, 0.], 'yaw_deg': 0}]}
    scene['presentation'] = {'title': TITLE, 'subtitle': HOUSE_TITLE}
    scene['quality'] = ('Authored procedural geometry of a Braj village courtyard house: lime-washed mud walls, timber posts and lintels, clay-tile '
                        'pent roofs. A design reconstruction, not an archaeological record and not a photograph.')
    return scene


# ------------------------------------------------------------------------------------------------ all documents
def build_nand_bhavan_data():
    """(project, intent, building, review, report, scene, stats) of Nand Bhavan, all with the same planHash."""
    house = house_spec()
    p = nand_bhavan_project(house)
    intent = fuse(p)
    b = generate_layout(intent)
    _refine_building(b, house)
    b = apply_exterior_preferences(b)
    _add_gate_chabutra(b, house)
    review = _review(b)
    report = reports(b, review)
    scene = make_nand_bhavan_scene(b, report, house)
    hashes = {doc.get('planHash') for doc in (intent, b, review, report, scene)}
    if len(hashes) != 1:
        raise DesignError('NAND_BHAVAN_HASH', f'Documents disagree on planHash: {sorted(map(str, hashes))}')
    rooms = [s for s in b['spaces'] if s['kind'] not in ('veranda', 'courtyard')]
    stats = {
        'rooms': len(rooms), 'spaces': len(b['spaces']), 'walls': len(b['walls']), 'openings': len(b['openings']),
        'doors': sum(o['kind'] in ('door', 'entry', 'cased') for o in b['openings']), 'windows': sum(o['kind'] == 'window' for o in b['openings']),
        'pillars': sum(m['kind'] == 'column' for m in b['terraceFrame']), 'nodes': len(scene['nodes']), 'assets': len(scene['assets']),
        'triangles': sum(len(scene['assets'][n['asset']]['faces']) for n in scene['nodes']), 'furniture': len(scene['furniture']),
        'lights': len(scene['lights']), 'movingOpenings': len(scene['door_motion']),
        'houseSize_m': [2 * house['half'][0], 2 * house['half'][1]], 'houseCentre_m': list(house['half']), 'plot_ft': list(PLOT_FT),
        'courtyardLevel_m': round(house['courtZ'] - house['floorZ'], 3), 'plinth_m': round(house['floorZ'] - house['groundZ'], 3),
        'maxRoomFaceShift_m': round(_max_face_shift(house), 3), 'review': review['status'],
        'warnings': len(review['warnings']), 'approximations': list(APPROXIMATIONS),
    }
    return p, intent, b, review, report, scene, stats


@contextmanager
def _village_schedule():
    """The opening schedule names contemporary products (flush doors, aluminium sliders). While the sheets of this house are
    drawn, its openings are described as what they are."""
    def describe(t):
        if t['kind'] == 'window':
            return 'Timber-framed vent, iron bars' if t['sill'] >= VENT_SILL else 'Barred window, timber shutters'
        return {'entry': 'Double-leaf timber gate, post and lintel', 'cased': 'Open passage, timber lintel'}.get(t['kind'], 'Double-leaf ledged timber door')
    original, drawings.describe = drawings.describe, describe
    try:
        yield
    finally:
        drawings.describe = original


def nand_bhavan_drawings(b: dict[str, Any], scene: dict[str, Any], report: dict[str, Any]) -> tuple[list[dict[str, Any]], bytes]:
    """(sheets, PDF bytes): ``make_sheets`` and ``pdf_sheets`` for this house. The shared elevation shows every opening that faces
    the viewer, so the doors across the court would appear on the street front; here the four elevations draw the outer walls only,
    with the parapet, and keep the tags of the schedule."""
    with _village_schedule():
        sheets = drawings.make_sheets(b, scene, report)
        x1, y1 = Polygon(b['footprint']).bounds[2:]
        tags = drawings.opening_types(b)[0]
        z0, z1 = b['brief']['floor_height_mm'], b['roofs'][0]['parapet_top_mm']
        faces = {'Front': (1, 0), 'Rear': (1, y1), 'Left': (0, 0), 'Right': (0, x1)}          # axis and position of each outer face
        for sheet, (side, (axis, line)) in zip([s for s in sheets if s['id'].startswith('A-20')], faces.items()):
            walls = [w for w in b['walls'] if all(abs(w[end][axis] - line) < WALL_MM for end in 'ab')]
            hosts = {w['id'] for w in walls}
            front = {**b, 'walls': walls, 'openings': [o for o in b['openings'] if o['wall_id'] in hosts]}
            own = drawings.opening_types(front)[0]
            rename = {own[o['id']]: tags[o['id']] for o in front['openings']}
            elements, _ = drawings.elevation_elements(front, side, scene)
            for e in elements:
                if e['type'] == 'text' and e['layer'] == 'A-TAGS':
                    e['text'] = rename.get(e['text'], e['text'])
            span = x1 if axis else y1
            elements.insert(0, drawings.P([(0, z0), (span, z0), (span, z1), (0, z1)], '#f2f0e7', drawings.INK, .25))
            drawings.level(elements, span + 2200, z1, f'PARAPET +{(z1 + b["brief"]["plinth_mm"]) / 1000:.3f}')
            sheet.update(elements=elements, bounds=drawings.bounds_of(elements))
        return sheets, drawings.pdf_sheets(sheets, b, report)


def _max_face_shift(house: dict[str, Any]) -> float:
    """How far any room face of the plan lies from the design (the price of one wall thickness)."""
    frame = _PlanFrame(house)
    return max(abs(a - c) for room in house['rooms'] for a, c in zip(room['rect'], frame.rect(room['rect'])))


if __name__ == '__main__':
    import json
    *_, summary = build_nand_bhavan_data()
    print(json.dumps(summary, indent=2, ensure_ascii=False))
