"""Shri Krishna's World: the plan of the ``gokul-vrindavan-dwarka`` sample (Gokul, Vrindavan, Kansa Mahal, Dwarka).

``build_krishna_world_spec()`` returns ``scene.lakeCityWorld`` for the viewer's krishna-world engine. Everything is in plan
metres: x east, y north, z up. The origin is the outer south-west corner of Nand Bhavan, so the FloorForge house plan and
the walk-in house share one frame.

    y  150  . . . . Govardhan ridge . . . . forested hills
        90  . Krishna Gyan garden (jharna)
        20  Vrindavan Dham          Gokul: Nand Bhavan, huts, talabs            Dwarka lies on the west coast (x -320),
       -45  . . . . the Braj road . . . . . . . . . . . . . . . . . . . .       beyond Vrindavan
       -75  ~~~~~~~~~~~~~~~~~~ Yamuna, flowing west to the sea ~~~~~~~~~~~
      -168  Kansa Mahal on its plateau, facing Gokul across the river

The land itself (river bed, banks, meadows, ridge, far hills) is shaped in web/viewer/src/krishna-world/terrain.js from the
polygons, pads and ridges given here. The village and the temple precinct reuse the designs of Dream Lake City
(dream_gokul.build_gokul, dream_lake_city_layout._vrindavan), moved to their places here and grown.
"""
from __future__ import annotations

import copy
import math
import random
from typing import Any

from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

from .dream_gokul import build_gokul
from .braj_flora import TREES as FLORA_TREES, krishna_flora
from .dream_krishna_gyan import nand_aangan
from .dream_lake_city_layout import _vrindavan

SLUG = 'gokul-vrindavan-dwarka'
TITLE = "Gokul · Vrindavan & Kansa Mahal — Shri Krishna's World"
TAGLINE = 'Walk with Bal Krishna through Gokul, hear the bansuri beside the falls of Vrindavan, cross the Yamuna to Kansa Mahal, and watch the sun set over golden Dwarka.'
SEED = 20260908
WATER_Z = -1.35
GOKUL_Z = -0.25
VRAJ_Z = -0.18
GYAN_Z = 1.9
FORT_Z = 0.5
DUNGEON_Z = -5.5
DWARKA_Z = 0.6
HALF_PI = math.pi / 2

# ---- anchors of the four realms ----------------------------------------------------------------------------------------
GOKUL_SHIFT = (-235.0, -111.0)          # Dream Lake City's Nand Bhavan (252, 126) -> (17, 15)
VRAJ_SHIFT = (-306.0, -68.0)            # Dream Lake City's mandir (188, 88) -> (-118, 20)
GYAN = (-118.0, 92.0)                   # the middle of the plunge pool under Govardhan
GYAN_K = 1.3                            # the garden is raised at 1.3 times the city's
FORT = (-30.0, -168.0)                  # Kansa Mahal: centre of its inner court
FORT_HALF = (50.0, 44.0)                # centre lines of the outer curtain
RIVER_GATE = (-2.0, -92.6)              # where the hidden passage meets the Yamuna
DWARKA = (-283.0, -8.0)                 # Dwarkadhish mandir

# the Yamuna: centre line with widths, from the eastern hills to the sea
RIVER = [(420, 205, 20), (330, 150, 22), (250, 92, 24), (190, 32, 28), (132, -32, 31), (82, -66, 33), (22, -76, 33), (-40, -75, 33), (-100, -70, 34), (-160, -74, 36),
         (-215, -92, 44), (-258, -112, 60), (-300, -126, 84), (-346, -140, 120)]
# the shore of the western sea, north to south
COAST = [(-380, 1900), (-352, 470), (-350, 330), (-344, 240), (-334, 160), (-326, 90), (-324, 44), (-324, -60), (-318, -84), (-322, -150), (-338, -200), (-350, -290), (-356, -470), (-390, -1900)]
SEA_WEST = -424.0                       # the near sea is meshed to here; a plain far sheet runs on to the horizon


def _r(v: float, n: int = 3) -> float:
    return round(float(v), n)


def _spline(pts: list[tuple], segs: int) -> list[tuple[float, ...]]:
    """Catmull-Rom through points of any dimension."""
    out = []
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for q in range(segs):
            t = q / segs
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(p0, p1, p2, p3)))
    out.append(tuple(float(v) for v in pts[-1]))
    return out


def _ring(poly: Polygon) -> list[list[float]]:
    return [[_r(x, 2), _r(y, 2)] for x, y in list(poly.exterior.coords)[:-1]]


def _ellipse(cx: float, cy: float, rx: float, ry: float, n: int = 32) -> Polygon:
    return Polygon([(cx + rx * math.cos(2 * math.pi * i / n), cy + ry * math.sin(2 * math.pi * i / n)) for i in range(n)])


def _obox(cx: float, cy: float, hx: float, hy: float, yaw: float = 0.0) -> Polygon:
    c, s = math.cos(yaw), math.sin(yaw)
    return Polygon([(cx + u * c - v * s, cy + u * s + v * c) for u, v in ((-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy))])


def river_polygon() -> Polygon:
    c = _spline(RIVER, 10)
    parts = []
    for a, b in zip(c, c[1:]):
        parts.append(unary_union([Point(a[0], a[1]).buffer(a[2] / 2, 12), Point(b[0], b[1]).buffer(b[2] / 2, 12)]).convex_hull)
    return unary_union(parts)


def sea_polygon(west: float = SEA_WEST) -> Polygon:
    c = [(x + 2.4 * math.sin(y * 0.071) + 1.3 * math.sin(y * 0.19 + 1.0) if abs(y + 8) > 58 else x, y) for x, y in _spline(COAST, 12)]
    return Polygon([(west, 1900), *c, (west, -1900)]).buffer(0)


def water_polygon() -> Polygon:
    """The one navigable water: Yamuna, mirror bay and the near sea, joined."""
    w = unary_union([river_polygon(), sea_polygon()]).intersection(box(SEA_WEST, -330, 330, 330)).buffer(1.2).buffer(-1.2).simplify(0.12)
    return max(w.geoms, key=lambda g: g.area) if w.geom_type == 'MultiPolygon' else w


def land_water() -> tuple[Polygon, list[list[list[float]]]]:
    """(the whole sea and river out to the horizon, for shaping the land; the line where a wader is turned back)"""
    full = unary_union([river_polygon(), sea_polygon(-1900.0)]).buffer(1.2).buffer(-1.2)
    full = max(full.geoms, key=lambda g: g.area) if full.geom_type == 'MultiPolygon' else full
    deep = full.buffer(-1.7).intersection(box(-372, -262, 150, 190))
    lines = [g for g in (deep.boundary.geoms if hasattr(deep.boundary, 'geoms') else [deep.boundary])]
    return full.simplify(0.12), [[[_r(x, 2), _r(y, 2)] for x, y in ln.simplify(0.1).coords] for ln in lines]


# ---- Realm 1: Gokul ----------------------------------------------------------------------------------------------------
TALABS = [
    {'id': 'kamal-talab', 'name': 'Kamal Talab', 'center': [66.0, -24.0], 'rx': 10.5, 'ry': 7.4, 'lotus': 46},
    {'id': 'hans-sarovar', 'name': 'Hans Sarovar', 'center': [-54.0, -21.0], 'rx': 9.0, 'ry': 6.4, 'lotus': 34},
    {'id': 'gopi-talaiya', 'name': 'Gopi Talaiya', 'center': [-26.0, 40.0], 'rx': 8.0, 'ry': 6.0, 'lotus': 30},
]
SARSON = [(93.0, -14.0, 113.0, 4.0), (-60.0, 37.0, -44.0, 54.0)]          # mustard in flower: x0, y0, x1, y1
# the wooden boats: [x, y, yaw] at their moorings, and the rounds of those under way
NAUKA = {'moored': [[16.6, -62.4, 1.45], [36.6, -61.8, 1.7], [-104.6, -59.0, 1.5], [-131.2, -59.2, 1.62], [-99.0, -60.6, 1.2], [6.6, -96.6, 0.15], [-327.6, -28.0, 0.1], [-328.4, 16.0, -0.15]],
         'sailing': [{'route': [[60, -72], [0, -75.4], [-60, -75], [-130, -73], [-190, -86], [-230, -102], [-190, -92], [-130, -80], [-60, -84.2], [0, -84.4], [60, -80]], 'speed': 0.9, 'sail': False},
                     {'route': [[-340, -120], [-356, -60], [-366, 10], [-360, 70], [-348, 96], [-352, 40], [-352, -30], [-342, -90]], 'speed': 1.1, 'sail': True}]}
KHAMBA = {'step': 3.4, 'cols': 14, 'rows': 8, 'center': [17.0, -18.5], 'porch': [4, 3], 'h': 3.7, 'z': GOKUL_Z + 0.32}
LANE = [[-92.0, -41.0], [-74.0, -43.6], [-52.0, -44.8], [-30.0, -45.2], [-6.0, -44.8], [17.0, -44.6], [40.0, -44.8], [62.0, -43.6], [84.0, -40.6], [104.0, -34.0]]
LANE_LOOP = [[-56.0, -44.0], [-40.0, -44.2], [-20.0, -44.2], [0.0, -43.8], [17.0, -43.7], [40.0, -43.8], [60.0, -42.8], [78.0, -40.6], [80.6, -42.0], [61.0, -44.6], [40.0, -45.8], [17.0, -45.7], [-6.0, -45.9],
             [-30.0, -46.2], [-52.0, -45.8]]


def khamba_columns() -> list[list[float]]:
    """The 84 carved pillars of the Chaurasi Khamba: a double ring round the court (40 + 32) and a porch of twelve."""
    k, (cx, cy), s = KHAMBA, KHAMBA['center'], KHAMBA['step']
    nx, ny = k['cols'], k['rows']
    at = lambda i, j: [_r(cx + (i - (nx - 1) / 2) * s), _r(cy + (j - (ny - 1) / 2) * s)]
    out = [at(i, j) for j in range(ny) for i in range(nx) if min(i, nx - 1 - i, j, ny - 1 - j) in (0, 1)]
    px, py = k['porch']
    y0 = cy - (ny - 1) / 2 * s
    out += [[_r(cx + (i - (px - 1) / 2) * s), _r(y0 - (j + 1) * s)] for j in range(py) for i in range(px)]
    return out


def _gokul() -> dict[str, Any]:
    """Nand Bhavan and its village: the city's design moved here, with a new lane, ghat, chaupal and twelve homes."""
    dx, dy = GOKUL_SHIFT
    g = copy.deepcopy(build_gokul({}))
    mv = lambda p: [_r(p[0] + dx), _r(p[1] + dy), *p[2:]]
    h = g['house']
    h['center'] = mv(h['center'])
    ga = g['gaushala']
    for c in ga['cows']:
        c['pos'] = mv(c['pos'])
    ga['troughs'] = [[*mv(t[:2]), *mv(t[2:])] for t in ga['troughs']]
    ga['waterTrough'], ga['hay'], ga['cart']['pos'] = mv(ga['waterTrough']), [mv(p) for p in ga['hay']], [48.5, -2.6]
    ga['living'], g['livingBirds'] = True, True
    g['name'], g['bounds'] = 'Gokul · Nand Bhavan', [-66.0, -60.0, 106.0, 66.0]
    hp = _r(HALF_PI, 4)

    def hut(hid, name, c, size, yaw, roof, **o):
        return {'id': hid, 'name': name, 'center': list(c), 'size': list(size), 'yaw': _r(yaw, 4), 'roof': roof, 'wallH': 2.75, 'plinth': 0.3, **o}
    g['huts'] = [
        hut('hut-cowherd-1', "Cowherd's house", (-2.0, -52.6), (6.2, 4.8), math.pi, 'thatch', verandah=1.8, garden=[[-9.4, -56.0], [-6.0, -51.6]], open=True),
        hut('hut-north-1', 'Neighbour house', (-5.0, 47.0), (6.4, 4.8), 0.0, 'thatch', garden=[[-12.6, 45.0], [-9.2, 50.0]], open=True),
        hut('hut-potter', "Potter's house", (-19.5, -12.5), (6.4, 5.0), HALF_PI, 'thatch', verandah=1.8, garden=[[-27.0, -10.4], [-23.4, -5.4]]),
        hut('hut-weaver', "Weaver's house", (-20.0, 4.0), (6.0, 4.6), HALF_PI, 'tile', verandah=1.6),
        hut('hut-west-1', "Garland maker's house", (-42.0, -3.0), (6.6, 5.0), 0.0, 'thatch', verandah=1.8, garden=[[-49.6, -5.0], [-46.2, 0.6]], open=True),
        hut('hut-west-2', 'Gopa family house', (-46.0, 15.0), (6.0, 4.6), HALF_PI, 'tile', verandah=1.6),
        hut('hut-north-2', 'Neighbour house', (13.0, 49.0), (6.0, 4.6), 0.0, 'tile', verandah=1.6),
        hut('hut-north-3', "Basket weaver's house", (32.0, 46.5), (6.4, 4.8), 0.0, 'thatch', verandah=1.8, garden=[[36.6, 45.0], [40.4, 50.0]], open=True),
        hut('hut-east-1', 'House by the lotus pond', (66.0, 1.0), (6.6, 5.0), 0.0, 'thatch', verandah=2.0, garden=[[70.4, -1.6], [74.2, 3.6]], open=True),
        hut('hut-east-2', 'Herdsman house', (88.0, -21.0), (6.2, 4.8), -HALF_PI, 'tile', verandah=1.8),
        hut('hut-east-3', 'Herdsman house', (80.0, 18.0), (6.2, 4.8), -HALF_PI, 'thatch', garden=[[84.0, 15.6], [88.0, 20.6]]),
        hut('hut-cowherd-2', 'Gopa family house', (46.0, -52.8), (6.6, 5.0), math.pi, 'tile', verandah=2.0, garden=[[50.6, -56.2], [54.4, -51.8]]),
    ]
    g['lane'] = {'points': LANE, 'width': 4.4, 'soft': True}
    g['footpaths'] = []
    g['ghat'] = {'center': [22.0, -55.8], 'yaw': 0.0, 'width': 12.0, 'top': [GOKUL_Z, -52.4], 'bottomY': -58.6, 'steps': 7, 'waterZ': WATER_Z, 'kadamba': [10.8, -53.6],
                 'boat': {'pos': [31.5, -62.6], 'yaw': 0.2, 'length': 5.2}, 'path': [[22.0, -46.6], [22.0, -52.4]]}
    g['banyan'] = {'pos': [-25.0, -34.5], 'platformR': 4.6, 'platformH': 0.55, 'canopyR': 11.5, 'name': 'Banyan chaupal'}
    g['well'] = {'pos': [-11.6, -36.6], 'r': 0.95, 'copingH': 0.75, 'frameH': 2.6}
    t0 = TALABS[0]
    g['pond'] = {'center': t0['center'], 'rx': t0['rx'], 'ry': t0['ry'], 'waterZ': _r(GOKUL_Z - 0.55), 'bedZ': _r(GOKUL_Z - 1.3), 'lotus': t0['lotus'], 'dressed': True}
    g['potter'] = {'wheel': [-20.0, -19.6], 'pots': [[-22.6, -20.2], [-23.4, -18.2], [-17.6, -21.4], [-16.6, -19.4]]}
    g['haystacks'] = [[-34.0, 24.0], *ga['hay'], [92.0, 10.0]]
    g['peacocks'] = []
    g['trees'] = [['neem', -11.0, -26.0, 0.9], ['tree_shade', 47.0, -30.0, 0.95], ['neem', 50.0, -8.0, 0.85], ['neem', -12.5, 20.0, 0.92], ['tree_shade', 44.0, 36.0, 0.9], ['dream_kadamba', 24.0, 38.0, 0.85], ['mango', 2.0, 37.5, 0.9]]
    g['bananas'] = [[-26.4, 0.6], [-26.8, 7.6], [-38.0, 4.2], [70.6, 5.4], [36.2, 51.4], [51.6, -48.4]]
    g['dungStack'] = [54.6, 6.2]
    cx, cy = h['center']
    fz, cz = h['floorZ'], h['courtZ']
    at = lambda u, v, w: [_r(cx + u), _r(cy + v), _r(w)]
    g['anchors'] = {'courtyard': {'pos': at(-1.6, -2.6, cz), 'yaw': hp}, 'churn': {'pos': at(-13.3, 4.4, fz), 'yaw': _r(math.pi, 4)}, 'gaushala': {'pos': [42.6, 16.6, GOKUL_Z], 'yaw': _r(math.pi, 4)},
                    'lane': {'pos': [17.0, -44.6, GOKUL_Z], 'yaw': hp}, 'ghat': {'pos': [22.0, -54.4, -0.57], 'yaw': -hp}}
    c0 = h['court']
    rect = lambda x0, y0, x1, y1: [[_r(x0, 2), _r(y0, 2)], [_r(x1, 2), _r(y0, 2)], [_r(x1, 2), _r(y1, 2)], [_r(x0, 2), _r(y1, 2)]]
    g['surfaces'] = [
        {'label': 'Yamuna ghat, sandstone steps', 'base': 'stone', 'poly': rect(15.6, -59.4, 28.4, -52.2)},
        {'label': 'Aangan, cow-dung plastered earth', 'base': 'gravel', 'poly': rect(cx + c0[0], cy + c0[1], cx + c0[2], cy + c0[3])},
        {'label': 'Nand Bhavan, lipai earthen floor', 'base': 'interior', 'poly': rect(0, 0, 34, 30)},
        {'label': 'Chaurasi Khamba, carved stone court', 'base': 'stone', 'poly': rect(-6.6, -42.0, 40.6, 0.0)},
        {'label': 'Gaushala, straw and earth', 'base': 'gravel', 'poly': rect(34, 3, 52, 27)},
        {'label': 'Banyan chaupal platform', 'base': 'stone', 'poly': _ring(_ellipse(*g['banyan']['pos'], 4.6, 4.6, 16))},
        {'label': 'Gokul village earth', 'base': 'grass', 'poly': rect(*g['bounds'])},
    ]
    g['presetIds'], g['fastTravel'], g['cast'] = [], [], []
    return g


# ---- Realm 2: Vrindavan ------------------------------------------------------------------------------------------------
def _shift_points(o: Any, dx: float, dy: float, keys: set[str], key: str = '') -> Any:
    """Moves every plan point stored under one of ``keys`` (a pair, a triple, or a list of them)."""
    if isinstance(o, dict):
        return {k: _shift_points(v, dx, dy, keys, k) for k, v in o.items()}
    if isinstance(o, list) and key in keys:
        if o and isinstance(o[0], (int, float)):
            return [_r(o[0] + dx), _r(o[1] + dy), *o[2:]]
        return [_shift_points(v, dx, dy, keys, key) for v in o]
    if isinstance(o, list):
        return [_shift_points(v, dx, dy, keys, '') for v in o]
    return o


def _vraj() -> dict[str, Any]:
    dx, dy = VRAJ_SHIFT
    scratch = {'extendedLakes': [{'id': 'lago-brienz', 'waterZ': WATER_Z, 'polygon': [[214, 40], [260, 40], [260, 90], [214, 90]]}], 'terrainPads': [], 'clearZones': [], 'paths': [], 'outdoorSeats': [], 'snowFreeZones': []}
    vr = _shift_points(copy.deepcopy(_vrindavan(scratch)), dx, dy, {'pos', 'center', 'diyaSpots', 'bells', 'aartiSpot', 'sanctumView', 'peacocks', 'lampPosts'})
    vr.pop('story', None)
    b = vr['bounds']
    vr['bounds'], vr['axisY'] = [b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy], vr['axisY'] + dy
    for gr in vr['groves']:
        x0, y0, x1, y1 = gr['rect']
        gr['rect'] = [x0 + dx, y0 + dy, x1 + dx, y1 + dy]
    gx, gy = -118.0, -54.2                                      # the north bank of the Yamuna below the mandir
    at = lambda u, v: [_r(gx + v), _r(gy - u)]                  # the ghat's own frame: u towards the water, v along the bank
    hw = 15.0
    vr['ghat'] = {'name': 'Vrindavan Yamuna Ghat', 'center': [gx, gy], 'yaw': _r(-HALF_PI, 5), 'landLen': 8.5, 'waterLen': 3.2, 'halfWidth': hw, 'waterZ': WATER_Z, 'topZ': VRAJ_Z,
                  'chhatris': [at(-7.2, -hw + 1.8), at(-7.2, hw - 1.8), at(-7.2, -5.6), at(-7.2, 5.6)], 'diyaSpots': [at(-0.7, -8.0), at(-0.7, 0.0), at(-0.7, 8.0)], 'aartiSpot': at(-3.4, 0.0),
                  'approach': [[-118.0, 9.0], [-118.0, -14.0], [-118.0, -30.0], at(-8.5, 0.0)]}
    vr['seats'] = [s for s in vr['seats'] if 'ghat' not in s['id']]
    vr['name'] = 'Vrindavan Dham · Radha-Krishna Mandir and Kamal Kund'
    return vr


def _gyan() -> dict[str, Any]:
    gx, gy = GYAN
    k = GYAN_K
    at = lambda u, v: [_r(gx + u * k), _r(gy + v * k)]
    return {'id': 'krishna-gyan', 'name': 'Krishna Gyan · Jharna & Lotus Fountain Garden', 'center': [gx, gy], 'z': GYAN_Z, 'k': k, 'yaw': 0.0,
            'fountain': {'local': [0.0, -13.2], 'pos': at(0, -13.2)}, 'mandap': {'local': [-12.4, -8.2], 'pos': at(-12.4, -8.2)}, 'dais': {'local': [2.35, -5.75], 'pos': at(2.35, -5.75), 'h': 0.26, 'r': 1.5},
            'bounds': [_r(gx - 17.5 * k), _r(gy - 23.0 * k), _r(gx + 17.5 * k), _r(gy + 18.6 * k)], 'steps': {'pos': [gx, _r(gy - 23.4 * k)], 'width': 7.0},
            'upper': {'top': [_r(gx + 0.13), _r(gy + 24.0), 31.0], 'foot': [_r(gx + 0.13), _r(gy + 14.6), 15.0]}}


# ---- Realm 3: Kansa Mahal, Mathura -----------------------------------------------------------------------------------------
def _mathura() -> dict[str, Any]:
    """The fortress in its own frame: u east, v north from the centre of the inner court; z in world metres."""
    fx, fy = FORT
    hu, hv = FORT_HALF
    return {
        'id': 'kansa-mahal', 'name': 'Kansa Mahal, Mathura', 'center': [fx, fy], 'z': FORT_Z, 'half': [hu, hv],
        'curtain': {'height': 9.4, 'walk': 7.6, 'thick': 4.6, 'batter': 1.2, 'bastionR': 6.6, 'bastionH': 11.6},
        'gate': {'name': 'Hathi Pol', 'u': 0.0, 'v': hv, 'width': 5.2, 'height': 7.4, 'towers': 8.6},
        'outerCourt': [-hu + 3.4, 17.0, hu - 3.4, hv - 3.4], 'innerWall': {'v': 15.4, 'thick': 3.0, 'height': 7.2, 'gateW': 4.6},
        'innerCourt': [-24.0, -14.0, 24.0, 13.9],
        'darbar': {'name': 'Darbar Hall', 'rect': [-18.0, -40.0, 18.0, -14.0], 'floorZ': 1.4, 'h': 9.2, 'aisle': 6.4, 'throne': {'pos': [0.0, -35.4], 'z': 2.42, 'seat': 0.56}},
        'wings': [[-43.0, -38.0, -24.0, 13.9], [24.0, -38.0, 43.0, 13.9]],
        'stair': {'rect': [-21.4, -10.4, -16.4, 2.6], 'topV': -10.4, 'botV': 2.6, 'width': 5.0, 'open': [-10.4, -3.8]},
        'dungeon': {'name': 'Karagar', 'floorZ': DUNGEON_Z, 'crownZ': -1.25, 'vestibule': [-23.0, 2.6, -14.0, 10.0], 'gallery': [-14.0, 3.4, 26.0, 8.6], 'cellPitch': 6.0, 'cells': 12, 'cellDepth': 5.0,
                    'cistern': [26.0, -5.0, 40.0, 13.0], 'treasury': [-34.0, 2.6, -23.8, 10.0]},
        'tunnel': {'name': 'Guptmarg, the hidden river passage', 'u': _r(RIVER_GATE[0] - fx), 'v0': 13.0, 'v1': 61.0, 'v2': 70.0, 'gateV': _r(RIVER_GATE[1] - fy), 'width': 2.6, 'floorZ': DUNGEON_Z, 'exitZ': -0.9},
        'bridge': {'name': 'Mathura Setu', 'x': fx, 'y0': -52.5, 'y1': -98.0, 'width': 6.4, 'crown': 2.7, 'spans': 5, 'z0': -0.2, 'z1': 0.2},
        'surfaces': [
            {'label': 'Mathura Setu, stone bridge', 'base': 'cobble', 'poly': [[fx - 3.4, -100.0], [fx + 3.4, -100.0], [fx + 3.4, -51.0], [fx - 3.4, -51.0]]},
            {'label': 'Kansa Mahal, dressed sandstone', 'base': 'stone', 'poly': [[fx - hu - 6, fy - hv - 6], [fx + hu + 6, fy - hv - 6], [fx + hu + 6, fy + hv + 6], [fx - hu - 6, fy + hv + 6]]},
        ],
    }


# ---- Realm 4: Dwarka -------------------------------------------------------------------------------------------------------
def _dwarka() -> dict[str, Any]:
    dx, dy = DWARKA
    return {
        'id': 'dwarka', 'name': 'Dwarka Dhish · the Golden City by the Sea', 'center': [dx, dy], 'z': DWARKA_Z, 'shoreX': -324.0,
        'mandir': {'center': [dx, dy], 'faces': 'west', 'jagati': [32.0, 23.0], 'jagatiH': 1.7, 'sabha': 13.0, 'spireH': 34.0},
        'court': [dx - 31.0, dy - 34.0, dx + 27.0, dy + 34.0],
        'ghat': {'name': 'Dwarka Golden Ghat', 'x0': -313.0, 'x1': -324.6, 'y0': dy - 34.0, 'y1': dy + 34.0, 'steps': 11, 'waterZ': WATER_Z},
        'pavilions': [[-311.0, dy - 27.0], [-311.0, dy + 27.0], [-311.0, dy - 13.5], [-311.0, dy + 13.5]],
        'fountains': [[dx - 20.9, dy - 8.9], [dx - 20.9, dy + 8.9]], 'gate': {'pos': [dx + 30.0, dy], 'width': 5.0, 'height': 9.0},
        'stambhas': [[dx - 22.0, dy - 14.5], [dx - 22.0, dy + 14.5], [-312.0, dy - 5.0], [-312.0, dy + 5.0]],
        'cloister': {'y': [dy - 34.0, dy + 34.0], 'x': [dx - 20.0, dx + 27.0], 'step': 4.2, 'h': 4.0},
        'palms': [[dx + u, dy + s * v] for u, v in ((-22.6, 31.2), (-15.0, 27.2), (-8.6, 27.2), (9.5, 27.4), (22.6, 15.4)) for s in (-1, 1)],
        # planters [x, y, half width, half depth]: round the temple, beside the gate, and at the head of the ghat steps
        'planters': [[dx + u, dy + v, 2.2, 1.0] for u, v in ((-20.0, 21.5), (-20.0, -21.5), (0.0, 16.6), (0.0, -16.6), (22.0, 9.5), (22.0, -9.5), (-14.0, -16.8), (-14.0, 16.8), (17.2, -16.8), (17.2, 16.8))]
                    + [[dx + 26.1, dy + s * 10.2, 0.6, 2.4] for s in (-1, 1)] + [[dx - 28.7, dy + v, 0.6, h] for v, h in ((-31.7, 1.3), (20.3, 1.9), (31.6, 1.3))],
        'houses': [[dx + 17.0, dy - 26.0], [dx + 17.0, dy + 26.0], [dx + 2.0, dy - 28.0], [dx + 2.0, dy + 28.0]],
        'surfaces': [{'label': 'Dwarka, golden Jaisalmer stone', 'base': 'stone', 'poly': [[-325.0, dy - 36.0], [dx + 31.0, dy - 36.0], [dx + 31.0, dy + 36.0], [-325.0, dy + 36.0]]}],
    }


# ---- roads, planting, people --------------------------------------------------------------------------------------------------
def _roads() -> list[dict[str, Any]]:
    fx, fy = FORT
    gx, gy = GYAN
    road = lambda rid, label, w, pts, kind='earth': {'id': rid, 'label': label, 'width': w, 'kind': kind, 'points': [[_r(x, 2), _r(y, 2)] for x, y in _spline(pts, 5)]}
    return [
        road('braj-road-east', 'Gokul lane, packed earth', 4.6, LANE),
        road('braj-road-west', 'The Braj road', 4.2, [(-92, -41), (-108, -33), (-118, -31), (-136, -31.5), (-158, -30), (-186, -24), (-214, -15), (-238, -9), (-254, -8)]),
        road('mandir-road', 'Path to the torana', 3.4, [(-158, -30), (-166, -18), (-167, 2), (-163, 14), (-158, 20)]),
        road('mandir-east', 'Path to the mandir', 2.8, [(-118, -31), (-104, -22), (-98, -6), (-97, 20), (-99, 34), (-108, 48), (-116, 57), (gx, gy - 24.6 * GYAN_K)]),
        road('gokul-gyan', 'Forest path to the falls', 2.6, [(-62, -44.6), (-69, -22), (-69, 6), (-73, 34), (-84, 58), (-100, 74), (gx + 19, gy - 13)]),
        road('ghat-road', 'Path to the Yamuna ghat', 3.6, [(22, -44.6), (22, -52.6)]),
        road('well-path', 'Path to the well', 1.8, [(-12.5, -44.6), (-11.6, -38.8)]),
        road('potter-path', "Potter's lane", 2.2, [(-16.4, -44.8), (-16.0, -31), (-13.0, -20), (-12.6, -4), (-12.8, 12), (-11, 30), (-4, 40), (13, 41.5), (32, 40.5), (46, 40)]),
        road('north-lane', 'North lane', 2.2, [(46, 40), (57, 34), (58, 10), (57.6, -6), (54, -18), (52, -32), (50, -44)]),
        road('talab-path', 'Path to Kamal Talab', 2.0, [(57.6, -6), (66, -5.4), (78, -8), (83, -20), (81, -34), (78, -41)]),
        road('west-path', 'Path to Hans Sarovar', 2.0, [(-12.6, -5.6), (-28, -7.6), (-42, -9.6), (-54, -9.6), (-65, -12)]),
        road('gopi-path', 'Path to Gopi Talaiya', 1.8, [(-14.2, 20), (-24, 27.5), (-38, 28), (-52, 20), (-60, 8), (-65, 0)]),
        road('setu-road', 'Bridge road', 4.4, [(fx, -45.4), (fx, -53.5)]),
        road('mathura-road', 'Royal road to Hathi Pol', 6.0, [(fx, -97.5), (fx, -112), (fx, -128)], 'stone'),
        road('river-gate-path', 'Riverside path', 2.0, [(fx + 3, -101), (-20, -99), (-10, -97.4), (3, -98.5)]),
    ]


def _solids(w: dict[str, Any]) -> list[Any]:
    """Plan footprints of everything built or dug, for planting and for the overlap checks."""
    g, v = w['gokul'], w['vrindavan']
    out = [box(0, -3.6, 34, 30), box(34, 2, 53, 28), box(-7.0, -43.0, 41.0, 0.0)]
    for t in g['huts']:
        vd = t.get('verandah', 0.0)
        c, s = math.cos(t['yaw']), math.sin(t['yaw'])
        out.append(_obox(t['center'][0] + s * vd / 2, t['center'][1] - c * vd / 2, t['size'][0] / 2 + 0.5, t['size'][1] / 2 + vd / 2 + 0.5, t['yaw']))
        if t.get('garden'):
            (x0, y0), (x1, y1) = t['garden']
            out.append(box(x0, y0, x1, y1))
    out += [Point(g['banyan']['pos']).buffer(5.2), Point(g['well']['pos']).buffer(2.4), Point(g['potter']['wheel']).buffer(4.0), box(15.4, -60, 28.6, -52)]
    out += [_ellipse(*t['center'], t['rx'] + 2.4, t['ry'] + 2.4) for t in w['talabs']]
    out += [Point(h).buffer(1.8) for h in g['haystacks']] + [box(*f).buffer(0.8) for f in SARSON]
    out.append(box(*v['bounds']).buffer(1.0))
    gc = v['ghat']['center']
    out.append(box(gc[0] - 15.5, gc[1] - 4, gc[0] + 15.5, gc[1] + 12))
    b = w['gyan']['bounds']
    out.append(box(b[0], b[1] - 5.0, b[2], b[3] + 14.0))
    fx, fy = FORT
    out += [box(fx - 60, fy - 54, fx + 60, fy + 50), box(fx - 5, -128, fx + 5, -50), box(-8, -118, 4, -90)]
    d = w['dwarka']
    out.append(box(-326, d['court'][1] - 3, d['court'][2] + 6, d['court'][3] + 3))
    return out


def _planting(w: dict[str, Any], water: Polygon) -> dict[str, Any]:
    """Curated trees and shrubs: village shade, kadamba groves, forest on the ridge, palms on the coast."""
    rng = random.Random(SEED)
    solids = unary_union(_solids(w))
    roads = unary_union([LineString(r['points']).buffer(r['width'] / 2) for r in w['roads']])
    plants: list[list[Any]] = []
    taken: dict[tuple[int, int], list[tuple[float, float, float]]] = {}

    def free(x: float, y: float, gap: float) -> bool:
        i, j = int(x // 8), int(y // 8)
        for a in range(i - 1, i + 2):
            for b in range(j - 1, j + 2):
                for px, py, pg in taken.get((a, b), ()):
                    if (px - x) ** 2 + (py - y) ** 2 < ((gap + pg) / 2) ** 2:
                        return False
        return True

    def scatter(zone, n: int, kinds: list[tuple[str, float, float, float, float]], shore: float = 5.0, clear: float = 1.2):
        """kinds: (species, weight, scale lo, scale hi, spacing)"""
        x0, y0, x1, y1 = zone.bounds
        total, tries = sum(k[1] for k in kinds), 0
        keep = unary_union([solids.buffer(clear), roads.buffer(1.0), water.buffer(shore)]).intersection(zone.envelope)
        from shapely.prepared import prep
        ok, no = prep(zone), prep(keep)
        while n > 0 and tries < 60000:
            tries += 1
            x, y = rng.uniform(x0, x1), rng.uniform(y0, y1)
            r = rng.uniform(0, total)
            for sp, wt, lo, hi, gap in kinds:
                r -= wt
                if r <= 0:
                    break
            p = Point(x, y)
            if not free(x, y, gap) or not ok.contains(p) or no.contains(p):
                continue
            plants.append([sp, _r(x, 2), _r(y, 2), _r(rng.uniform(lo, hi), 2)])
            taken.setdefault((int(x // 8), int(y // 8)), []).append((x, y, gap))
            n -= 1
    T = lambda *k: list(k)
    shade, neem, mango, kad = ('tree_shade', 1.0, 0.85, 1.12, 9.0), ('neem', 1.0, 0.85, 1.05, 8.0), ('mango', 1.0, 0.85, 1.05, 8.0), ('dream_kadamba', 1.0, 0.8, 1.05, 7.0)
    champa, shrub, clump, orn = ('champa', 0.6, 0.74, 1.0, 6.5), ('shrub_flowering', 1.2, 0.8, 1.2, 3.2), ('flower_clump', 1.4, 0.8, 1.2, 2.4), ('grass_ornamental', 1.0, 0.8, 1.2, 2.2)
    bamboo, palm, tall = ('bamboo_stalk', 0.5, 0.9, 1.2, 5.0), ('nariyal', 1.0, 0.85, 1.15, 5.0), ('mango', 1.0, 0.95, 1.2, 9.0)
    village = box(-66, -50, 106, 64)
    scatter(village, 44, T(shade, neem, mango, kad, champa), clear=1.8)
    scatter(village, 60, T(shrub, clump, orn), shore=2.0, clear=0.5)
    scatter(box(-98, -48, -64, 100), 46, T(kad, shade, mango, champa, bamboo))
    scatter(box(-98, -48, -64, 100), 40, T(shrub, clump, orn), shore=2.0)
    v = w['vrindavan']['bounds']
    scatter(box(v[0] - 34, v[1] - 40, v[2] + 6, v[3] + 24), 60, T(kad, shade, neem, champa, mango))
    scatter(box(v[0] - 34, v[1] - 40, v[2] + 6, v[3] + 24), 46, T(shrub, clump, orn), shore=2.0)
    ridge = Polygon([(-230, 96), (-150, 112), (-86, 112), (-20, 84), (60, 78), (140, 84), (170, 150), (-240, 170)])
    scatter(ridge, 190, T(shade, tall, neem, mango, kad), clear=0.0)
    scatter(box(104, -30, 190, 90), 54, T(shade, tall, neem, mango))
    scatter(box(-240, -60, -166, 96), 62, T(shade, kad, tall, neem, bamboo))
    # the south bank: open meadow before the fortress, woods beside and behind it
    scatter(box(-250, -262, -92, -112), 80, T(shade, tall, neem))
    scatter(box(34, -262, 180, -84), 84, T(shade, tall, neem, mango))
    scatter(box(-92, -262, 34, -224), 30, T(shade, tall, neem), clear=0.0)
    scatter(box(-90, -122, 32, -93), 26, T(neem, kad, shrub, clump, orn), shore=3.0)
    scatter(box(-322, 34, -240, 130), 46, T(palm, palm, shade, neem), shore=6.0)
    scatter(box(-316, -78, -240, -44), 22, T(palm, palm, neem), shore=5.0)
    scatter(box(-252, -44, -236, 34), 10, T(palm, neem), shore=5.0)
    # the flowering trees and the coconut palms are drawn with the flowers (braj_flora.py), the rest by the city's forest
    return {'plants': [p for p in plants if p[0] not in FLORA_TREES], 'trees': [p for p in plants if p[0] in FLORA_TREES]}


def _living(w: dict[str, Any]) -> dict[str, Any]:
    """Everyone who lives here: see the header of dream-city/vrindavan-avatars.js for the fields."""
    g, v, y, m, d = w['gokul'], w['vrindavan'], w['gyan'], w['mathura'], w['dwarka']
    hx, hy = g['house']['center']
    fz, cz, z = g['house']['floorZ'], g['house']['courtZ'], g['z']
    kz = KHAMBA['z']
    hp = lambda u, w_: [_r(hx + u), _r(hy + w_)]
    gy = lambda u, w_: [_r(GYAN[0] + u * GYAN_K), _r(GYAN[1] + w_ * GYAN_K)]
    fo = lambda u, w_: [_r(FORT[0] + u), _r(FORT[1] + w_)]
    wx, wy = g['well']['pos']
    bx, by = g['banyan']['pos']

    def shore(t: dict[str, Any], deg: float, dist: float) -> list[float]:
        a = math.radians(deg)
        k = t['rx'] * t['ry'] / math.hypot(t['ry'] * math.cos(a), t['rx'] * math.sin(a)) * (1 + 0.05 * math.sin(3 * a)) + dist
        return [_r(t['center'][0] + math.cos(a) * k), _r(t['center'][1] + math.sin(a) * k)]
    T0, T1, T2 = w['talabs']
    game = [shore(T0, a, 1.22) for a in range(0, 360, 20)]
    P = lambda pid, fig, act, at=None, **o: {'id': pid, 'fig': fig, 'act': act, **({'at': at} if at else {}), **o}
    aangan, household = nand_aangan(g['house'])
    people = [
        # ---- Nand Bhavan: the makhan hour in the aangan (one Shri Radha, one Gopi and Yashoda Maiya in the whole world)
        *household,
        P('nand-baba', 'nand-baba', 'converse', hp(-0.4, 7.16), y=cz, z=cz, yaw=_r(-HALF_PI, 4), aux={'seat': _r(fz - cz)}, label='Greet Nand Baba', says='Nand Baba: “Welcome to our home. Rest a while in the shade.”'),
        # ---- the Chaurasi Khamba court and the lane
        P('gopi-lalita', 'gopi-lalita', 'idle', route=[[wx + 2.2, wy - 1.1], [-6.0, -43.4], [6.0, -44.0], [15.4, -43.6], [16.4, -40.8], [16.6, -31.0], [16.7, -12.0], [16.8, -5.2]], loop=False, speed=0.82, carry='headPot',
          stops={'0': ['idle', 7.0, [wx, wy]], '7': ['idle', 6.0, [17.0, 0.0]]}, label='Greet Lalita', says='Lalita steadies her matki: “Fresh water for Nand Bhavan.”'),
        P('khamba-boy', 'gwal-madhu', 'satsang', [13.2, -15.2], face=[17.0, -18.5]),
        P('khamba-girl', 'braj-kanya-malati', 'hop', [21.6, -21.4], face=[21.6, -30.0], label='Greet Malati', says='Malati is counting out the squares of her game.'),
        P('khamba-elder', 'gopal-hari', 'converse', [30.4, -10.4], y=kz, face=[26.0, -16.0], aux={'seat': 0.5}),
        P('gopal-hari', 'gopal-hari', 'converse', [_r(bx - 0.4), _r(by - 4.24)], y=z, face=[bx, by - 12.0], aux={'seat': 0.55}, label='Sit at the chaupal', says='“Cool shade, sweet water, good company: what more does Gokul need?”'),
        P('gopal-kumhar', 'gopal-kumhar', 'potter', [g['potter']['wheel'][0], _r(g['potter']['wheel'][1] + 0.56)], yaw=_r(-HALF_PI, 4), label='Watch the potter', says='The kumhar coaxes a matki out of the turning clay.'),
        P('gopal-govind', 'gopal-govind', 'idle', route=LANE_LOOP, loop=True, speed=0.6, start=0.0, carry='lathi', label='Greet Govind', says='Govind: “The herd knows the way home by itself.”'),
        # ---- Kamal Talab
        P('gwal-madhu', 'gwal-madhu', 'splash', shore(T0, 214, -0.2), z=_r(z - 0.5), face=T0['center'], waterZ=_r(z - 0.55)),
        P('gwal-subal', 'gwal-subal', 'splash', shore(T0, 228, -0.2), z=_r(z - 0.5), face=[T0['center'][0] + 1, T0['center'][1]], waterZ=_r(z - 0.55)),
        P('braj-kanya-tulsi', 'braj-kanya-tulsi', 'idle', route=game, loop=True, speed=0.78, start=0.1),
        P('gwal-shridama', 'gwal-shridama', 'idle', route=game, loop=True, speed=0.78, start=0.0),
        P('talab-boy', 'gwal-sudama', 'idle', route=game, loop=True, speed=0.78, start=0.05),
        # ---- Krishna Gyan
        P('kishor-krishna', 'kishor-krishna', 'flute', gy(2.35 - 0.31, -5.75 - 0.16), z=_r(GYAN_Z + 0.31 * GYAN_K), face=gy(1.7, -14.0), aux={'watch': [[*gy(2.35 + 0.33, -5.75 - 0.3), _r(GYAN_Z + 0.31 * GYAN_K + 1.52)]]}, range=150.0, label='Listen to Shri Krishna', says='Shri Krishna plays the bansuri; the falls seem to keep time.'),
        P('radha', 'radha', 'lotus', gy(2.35 + 0.33, -5.75 - 0.3), z=_r(GYAN_Z + 0.31 * GYAN_K), face=gy(0.6, -10.0), aux={'watch': [[*gy(2.35 - 0.31, -5.75 - 0.16), _r(GYAN_Z + 0.31 * GYAN_K + 1.6)]]}, range=130.0, label='Greet Radha', says='Radha listens with a lotus in her hand.'),
        P('gyan-boy', 'gwal-subal', 'satsang', gy(-1.4, -8.4), z=GYAN_Z, face=gy(2.35, -5.75)),
        # ---- Vrindavan's ghat
        P('vraj-pujari', 'pujari', 'aarti', [-118.0, -50.12], z=0.02, face=[-118.0, -66.0], label='Join the Yamuna aarti', says='The pujari circles the lamps: “Jai Yamuna Maiya.”'),
        P('aarti-girl', 'braj-kanya-malati', 'namaste', [-116.35, -49.1], face=[-118.0, -51.2]),
        P('aarti-gopal', 'gopal-hari', 'namaste', [-120.35, -49.95], face=[-118.0, -51.2]),
        P('aarti-boy', 'gwal-subal', 'namaste', [-119.6, -49.15], face=[-118.0, -51.2]),
        P('aarti-elder', 'gopal-kumhar', 'namaste', [-115.35, -49.95], face=[-118.0, -51.2], label='Greet the devotee', says='“Leave a diya on the water, and a wish with it.”'),
        # ---- Kansa Mahal
        P('kansa', 'kansa', 'throne', fo(0.0, -35.2), y=m['darbar']['throne']['z'], z=m['darbar']['throne']['z'], yaw=HALF_PI, aux={'seat': m['darbar']['throne']['seat']}, range=70.0, label='Bow before the throne', says='Raja Kansa inclines his head: “You may walk my halls, traveller, above and below.”'),
        P('dwarpal-gate-1', 'dwarpal-1', 'guard', fo(-3.7, 48.6), face=fo(-3.7, 60.0), label='Greet the dwarpal', says='“The Hathi Pol stands open. Welcome to Mathura.”'),
        P('dwarpal-gate-2', 'dwarpal-2', 'guard', fo(3.7, 48.6), face=fo(3.7, 60.0)),
        P('dwarpal-inner-1', 'dwarpal-2', 'guard', fo(-3.2, 18.4), face=fo(-3.2, 30.0)),
        P('dwarpal-inner-2', 'dwarpal-1', 'guard', fo(3.2, 18.4), face=fo(3.2, 30.0)),
        P('dwarpal-throne-1', 'dwarpal-1', 'guard', fo(-4.2, -30.2), z=1.4, face=fo(-4.2, -20.0)),
        P('dwarpal-throne-2', 'dwarpal-2', 'guard', fo(4.2, -30.2), z=1.4, face=fo(4.2, -20.0)),
        P('court-elder', 'nand-baba', 'converse', fo(-7.4, -28.4), y=1.4, z=1.4, yaw=0.0, aux={'seat': 0.46}, label='Greet the minister', says='“Good counsel is the quietest lamp in this hall.”'),
        # ---- Dwarka
        P('dwarkadhish', 'dwarkadhish', 'bless', [DWARKA[0] - 17.4, DWARKA[1]], z=_r(DWARKA_Z + 1.7), yaw=_r(math.pi, 4), range=110.0, label='Darshan of Dwarkadhish', says='Dwarkadhish raises his hand in blessing over the shining sea.'),
        P('dwarka-pujari', 'pujari', 'aarti', [-314.72, DWARKA[1]], z=0.21, face=[-330.0, DWARKA[1]], label='Join the sea aarti', says='The lamps are lifted to the setting sun.'),
        P('kevat-yamuna', 'gopal-hari', 'idle', [60.0, -72.0], z=WATER_Z, ride=0, along=-2.5, carry='lathi', range=150),
        P('kevat-dwarka', 'gopal-govind', 'idle', [-340.0, -120.0], z=WATER_Z, ride=1, along=-2.5, carry='lathi', range=150),
        P('dwarka-boy', 'gwal-madhu', 'namaste', [-315.0, DWARKA[1] + 8.4], z=0.21, face=[-330.0, DWARKA[1] + 9.0]),
    ]
    cow = lambda seed, coat, at, yaw, r=1.6, **o: {'kind': 'cow', 'coat': coat, 'horns': o.pop('horns', 'gir'), 'bell': True, 'seed': seed, 'at': at, 'yaw': _r(yaw), 'r': r, **o}
    calf = lambda seed, coat, at, yaw, r=1.6, **o: {'kind': 'calf', 'coat': coat, 'horns': 'none', 'bell': True, 'seed': seed, 'at': at, 'yaw': _r(yaw), 'r': r, **o}
    coat = {'white': 'tharparkar', 'fawn': 'gir', 'grey': 'sahiwal', 'red': 'girLight'}
    gaus = []
    for i, c in enumerate(g['gaushala']['cows']):
        young, lying = c['pose'].startswith('calf'), 'lying' in c['pose']
        mk = calf if young else cow
        gaus.append(mk(11 + i, 'fawn' if young else coat.get(c['coat'], 'gir'), list(c['pos'][:2]), c['yaw'], 0.0 if lying else 1.8, rest=lying, still=lying, garland=i in (1, 3)))
    herds = [
        {'id': 'gaushala', 'animals': gaus},
        {'id': 'aangan', 'range': 60, 'animals': [calf(31, 'cream', hp(-4.9, -1.9), -0.75, 0.0, z=cz, still=True, garland=True)]},
        {'id': 'lane', 'animals': [
            {'kind': 'cow', 'coat': 'gir', 'horns': 'gir', 'bell': True, 'garland': True, 'seed': 41, 'route': LANE_LOOP, 'pace': 0.6, 'start': 0.016},
            {'kind': 'cow', 'coat': 'tharparkar', 'horns': 'lyre', 'bell': True, 'seed': 42, 'route': LANE_LOOP, 'pace': 0.6, 'start': 0.032},
            {'kind': 'cow', 'coat': 'sahiwal', 'horns': 'gir', 'bell': True, 'garland': True, 'seed': 44, 'route': LANE_LOOP, 'pace': 0.6, 'start': 0.048},
            {'kind': 'calf', 'coat': 'fawn', 'horns': 'none', 'bell': True, 'seed': 43, 'route': LANE_LOOP, 'pace': 0.6, 'start': 0.060}]},
        {'id': 'talab-meadow', 'animals': [cow(71, 'gir', [80.6, 3.0], 2.4, 2.4), cow(72, 'tharparkar', [91.0, -4.0], 0.8, 2.4, horns='lyre'), cow(73, 'kapila', [76.2, -12.0], -2.2, 0.0, rest=True, still=True, garland=True), calf(74, 'cream', [83.4, -1.0], 1.0, 1.8), cow(75, 'sahiwal', [92.0, 28.0], 1.0, 2.6)]},
        {'id': 'west-meadow', 'animals': [cow(76, 'gir', [-58.0, 26.0], 0.3, 2.6), cow(77, 'girLight', [-50.0, 34.0], 2.0, 2.4), calf(78, 'fawn', [-55.0, 31.0], 1.4, 2.0), cow(79, 'tharparkar', [-44.0, 44.0], -1.0, 0.0, rest=True, still=True, horns='lyre')]},
        {'id': 'goshala', 'animals': [cow(51, 'sahiwal', [-150.8, -2.2], 0.75, 1.5, garland=True), cow(52, 'gir', [-146.7, -2.2], -1.9, 1.7), cow(53, 'tharparkar', [-151.0, 1.1], 1.9, 0.0, still=True, horns='lyre'), calf(54, 'fawn', [-153.6, -3.6], 1.4, 1.4), calf(55, 'cream', [-146.0, 0.6], -0.3, 0.0, rest=True, still=True)]},
        {'id': 'krishna-gyan', 'animals': [
            {**cow(61, 'kapila', gy(5.2, -9.9), 2.3, 0.0, still=True, garland=True, horns='lyre')}, calf(62, 'cream', gy(6.0, -5.1), math.pi, 0.0, rest=True, still=True, garland=True),
            {'kind': 'deer', 'coat': 'chital', 'horns': 'antler', 'seed': 63, 'at': gy(11.6, -17.6), 'yaw': 2.4, 'r': 1.6}, {'kind': 'deer', 'coat': 'chital', 'horns': 'none', 'seed': 64, 'at': gy(13.4, -19.4), 'yaw': 0.4, 'r': 1.4},
            {'kind': 'deer', 'coat': 'chital', 'horns': 'none', 'seed': 65, 'at': gy(-13.4, -17.0), 'yaw': 0.8, 'r': 1.4}]},
    ]
    bird = lambda kind, seed, at, yaw, r=1.3, **o: {'kind': kind, 'seed': seed, 'at': at, 'yaw': _r(yaw), 'r': r, **o}
    swim = lambda kind, seed, t, k, **o: {'kind': kind, 'seed': seed, 'at': [_r(t['center'][0] + 0.6 * math.cos(seed)), _r(t['center'][1] + 0.4 * math.sin(seed))], 'z': _r(z - 0.55), 'fixed': True, 'loop': [_r(t['rx'] * k), _r(t['ry'] * k)], **o}
    flocks = [
        {'id': 'gokul', 'birds': [bird('peacock', 8, [2.0, -14.6], -0.5, 1.0, display=True), bird('peahen', 9, [4.4, -13.0], 2.6, 1.0), bird('peacock', 10, [11.0, 29.68], 1.2, 0.0, z=_r(fz + g['house']['parapet'] + 0.08), fixed=True), bird('peacock', 21, [-36.0, -37.6], 0.9, 1.6)]},
        {'id': 'vrindavan', 'birds': [bird('peacock', 1, [-135.4, 40.4], -1.2, 2.2, display=True), bird('peahen', 2, [-133.8, 39.0], 2.4, 1.8), bird('peacock', 3, [-106.5, 35.0], 4.0, 1.6), bird('peacock', 4, [-125.0, 7.6], 1.2, 1.2)]},
        {'id': 'krishna-gyan', 'birds': [bird('peacock', 5, gy(-2.9, -9.9), -HALF_PI, 0.8, display=True), bird('peacock', 6, gy(9.6, -11.2), 2.8, 1.4), bird('peahen', 7, gy(-5.6, -11.4), 0.4, 1.2), bird('peacock', 22, gy(6.6, -17.8), 1.9, 0.9, display=True), bird('peahen', 23, gy(4.4, -19.0), 1.0, 1.2),
            # a pair of swans on the lotus pool
            *[{'kind': 'swan', 'seed': s, 'at': gy(u, -1.75), 'z': _r(GYAN_Z + 0.06 * GYAN_K), 'fixed': True, 'loop': [_r(1.75 * GYAN_K), _r(0.62 * GYAN_K)]} for s, u in ((31, -2.7), (32, -3.3))]]},
        {'id': 'dwarka', 'birds': [bird('peacock', 24, [DWARKA[0] - 25.0, DWARKA[1] + 17.0], 3.4, 1.4, display=True), bird('peahen', 25, [DWARKA[0] - 26.6, DWARKA[1] + 18.6], 1.0, 1.4)]},
        {'id': 'kamal-talab', 'birds': [swim('swan', 12, T0, 0.55), swim('swan', 13, T0, 0.44), swim('duck', 14, T0, 0.36), swim('duck', 15, T0, 0.32), swim('duck', 16, T0, 0.62)]},
        {'id': 'hans-sarovar', 'birds': [swim('swan', 17, T1, 0.52), swim('swan', 18, T1, 0.42), swim('swan', 19, T1, 0.6), swim('duck', 20, T1, 0.3)]},
        {'id': 'gopi-talaiya', 'birds': [swim('duck', 26, T2, 0.5), swim('duck', 27, T2, 0.42), swim('swan', 28, T2, 0.58)]},
    ]
    # where the lane's walkers are when a postcard or a tour shot is about them (fraction of the lane loop)
    home = {'herd': 'lane', 'people': ['gopal-govind'], 'at': 0.2}
    return {'defaultVisible': True, 'people': people, 'herds': herds, 'flocks': flocks, 'aangan': aangan, 'cues': {'kw_gokul_lane': home, 't-godhuli': {**home, 'at': 0.19}}}


# ---- light, cameras, journeys ---------------------------------------------------------------------------------------------------
GODHULI_LIGHT = {
    'az': 200.0,
    'clock': {'17.6': {'azOff': 0.0, 'el': 17.0, 'sun': 8.0, 'env': 0.74, 'exp': 1.42, 'bloom': 0.05, 'sunCol': '#ffb164', 'sCol': '#e9dcf2', 'fog': '#ffd8a6', 'fogD': 0.002},
              '18.8': {'azOff': 0.0, 'el': 8.0, 'sun': 4.0, 'env': 0.72, 'exp': 1.3, 'bloom': 0.06, 'sunCol': '#ffa566', 'sCol': '#f0cfd6', 'fog': '#f6c69e', 'fogD': 0.0024}},
}
NEEL_LIGHT = {
    'az': 232.0,
    'clock': {'18.8': {'azOff': 0.0},
              '20': {'azOff': 0.0, 'el': -3.0, 'sun': 0.75, 'env': 2.1, 'exp': 1.55, 'bounce': 0.62, 'bloom': 0.16, 'punch': 0.34, 'sunCol': '#b9c8ff', 'fog': '#5c7fc0', 'fogD': 0.0011, 'sCol': '#8fb0ee', 'bCol': '#7d86b4'}},
    'dusk': {'background': 1.7},
}
ATMOSPHERES = [
    {'id': 'brahma-muhurta', 'label': 'Brahma Muhurta Dawn', 'grade': 'dusk', 'hour': 5.6, 'rain': False, 'mood': 'dawn', 'line': 'The hour before sunrise: mist on the Yamuna and the first lamps.'},
    {'id': 'gokul-morning', 'label': 'Sunlit Gokul Morning', 'grade': 'day', 'hour': 10.8, 'rain': False, 'mood': 'morning', 'line': 'Clear morning light over the village.'},
    {'id': 'gyan-afternoon', 'label': 'Krishna Gyan Golden Afternoon', 'grade': 'golden', 'hour': 17.0, 'rain': False, 'mood': 'golden', 'line': 'Long golden light through the garden of the falls.'},
    {'id': 'sandhya-aarti', 'label': 'Yamuna Sandhya Aarti Dusk', 'grade': 'dusk', 'hour': 19.6, 'rain': False, 'mood': 'aarti', 'line': 'Lamps and bells along the ghats.'},
    {'id': 'sharad-purnima', 'label': 'Sharad Purnima Moonlit Night', 'grade': 'night', 'hour': 22.0, 'rain': False, 'mood': 'moon', 'line': 'The full autumn moon over Braj.'},
    {'id': 'monsoon-peacock', 'label': 'Monsoon Peacock Rain', 'grade': 'overcast', 'hour': 15.0, 'rain': True, 'mood': 'rain', 'line': 'Cool rain, and the peacocks open their fans.'},
    # the two hours of the bansuri: the sun turned to the south-west, so that it lies along the garden of the falls and lights
    # Radha and Krishna, the fountains and the water behind them; `light` is read by KrishnaWorld._aim and by nothing else
    {'id': 'radha-krishna-godhuli', 'label': 'Radha-Krishna Golden Hour', 'grade': 'golden', 'hour': 17.7, 'rain': False, 'mood': 'golden', 'line': 'Late gold on the falls while Krishna plays for Radha.', 'light': GODHULI_LIGHT},
    {'id': 'neel-sandhya', 'label': 'Radha-Krishna Blue Hour', 'grade': 'dusk', 'hour': 20.0, 'rain': False, 'mood': 'aarti', 'line': 'The blue after sunset: a hundred little lamps, fireflies, and the bansuri.', 'light': NEEL_LIGHT},
]


def _shot(pid: str, label: str, grade: str, eye, target, fov: float = 50, rain: bool = False, **o: Any) -> dict[str, Any]:
    return {'id': pid, 'label': label, 'grade': grade, 'rain': rain, 'eye': [_r(v, 2) for v in eye], 'target': [_r(v, 2) for v in target], 'fov': fov, **o}


def _presets(w: dict[str, Any]) -> list[dict[str, Any]]:
    hx, hy = w['gokul']['house']['center']
    gy = lambda u, v, h: (GYAN[0] + u * GYAN_K, GYAN[1] + v * GYAN_K, GYAN_Z + h * GYAN_K)
    fo = lambda u, v, z: (FORT[0] + u, FORT[1] + v, z)
    dw = lambda u, v, z: (DWARKA[0] + u, DWARKA[1] + v, z)
    z = GOKUL_Z
    return [
        _shot('kw_gokul_aerial', 'Gokul on the Yamuna', 'day', (-62, -98, 34), (22, -10, 0), 46),
        _shot('kw_makhan_courtyard', 'Nand Bhavan · Makhan Courtyard', 'day', (15.3, 8.75, z + 1.55), (13.55, 11.7, z + 0.75), 67),
        _shot('kw_bal_krishna', 'Bal Krishna & Balram · the First Butter', 'day', (14.72, 9.75, z + 0.87), (14.7, 11.7, z + 0.65), 40),
        _shot('kw_chaurasi_khamba', 'Chaurasi Khamba · the 84 Pillars', 'golden', (17.0, -36.6, z + 1.95), (17.0, -10.0, z + 2.3), 60),
        _shot('kw_kamal_talab', 'Kamal Talab · Children at Play', 'day', (65.5, -27.2, z + 1.15), (58.5, -30.0, z + 0.35), 56),
        _shot('kw_gokul_lane', 'Gokul Lane · the Herd Comes Home', 'golden', (20.6, -42.5, z + 1.2), (3.0, -44.9, z + 0.8), 44),
        _shot('kw_krishna_gyan', 'Krishna Gyan · the Great Jharna', 'golden', gy(4.6, -17.4, 1.7), gy(1.3, -2.0, 3.3), 56, atmosphere='radha-krishna-godhuli'),
        _shot('kw_bansuri', 'Bansuri by the Falls', 'dusk', gy(1.2, -10.6, 1.3), gy(2.35, -4.4, 1.75), 50, atmosphere='neel-sandhya'),
        _shot('kw_vrindavan_mandir', 'Radha-Krishna Mandir', 'golden', (-147.0, 11.5, 2.6), (-120.0, 19.5, 6.0), 54),
        _shot('kw_yamuna_aarti', 'Vrindavan Ghat · Sandhya Aarti', 'dusk', (-119.8, -55.9, 1.35), (-117.9, -50.2, 1.05), 50),
        _shot('kw_kansa_from_gokul', 'Kansa Mahal across the Yamuna', 'golden', (6.0, -53.0, 2.6), (-24.0, -124.0, 7.0), 44),
        _shot('kw_hathi_pol', 'Hathi Pol · the Elephant Gate', 'golden', fo(0.0, 64.0, 3.2), fo(-0.6, 46.0, 5.6), 56),
        _shot('kw_darbar', 'Darbar Hall of Raja Kansa', 'golden', fo(-2.6, -16.6, 3.3), fo(0.6, -36.0, 3.7), 58),
        _shot('kw_karagar', 'The Karagar beneath the Court', 'dusk', fo(-13.0, 5.4, DUNGEON_Z + 1.75), fo(10.0, 6.4, DUNGEON_Z + 1.6), 60),
        _shot('kw_guptmarg', 'Guptmarg · the River Passage', 'dusk', fo(27.4, 19.0, DUNGEON_Z + 1.65), fo(28.3, 38.0, DUNGEON_Z + 1.4), 60),
        _shot('kw_dwarka_ghat', 'Dwarka · the Golden Ghat', 'golden', (-334.0, -31.0, 3.2), (-292.0, -2.0, 11.0), 54),
        _shot('kw_dwarka_mandir', 'Dwarkadhish Mandir', 'golden', dw(-34.0, -20.0, 5.4), dw(-4.0, -1.0, 12.0), 58),
        _shot('kw_braj_panorama', 'Braj from Govardhan', 'day', (-62.0, 146.0, 54.0), (-40.0, -60.0, 0.0), 54),
    ]


def _travel(w: dict[str, Any]) -> list[dict[str, Any]]:
    """Fast travel. yaw is the walker's own (0 looks north, positive turns left); z only where a floor lies over another."""
    fo = lambda u, v: [_r(FORT[0] + u), _r(FORT[1] + v)]
    gy = lambda u, v: [_r(GYAN[0] + u * GYAN_K), _r(GYAN[1] + v * GYAN_K)]
    hx, hy = w['gokul']['house']['center']
    S = lambda fid, label, realm, pos, yaw, **o: {'id': fid, 'label': label, 'realm': realm, 'pos': pos, 'yaw': _r(yaw, 4), **o}
    return [
        S('ft-gokul-gate', 'Gokul Gate', 'gokul', [17.0, -43.0], 0.0, key='1'),
        S('ft-nand-bhavan', 'Nand Bhavan Makhan Courtyard', 'gokul', [_r(hx + 0.4), _r(hy - 6.1)], 0.35, z=w['gokul']['house']['courtZ'], key='2'),
        S('ft-village-talab', 'Village Talab', 'gokul', [66.0, -35.0], 0.0, key='3'),
        S('ft-krishna-gyan', 'Krishna Gyan Waterfalls', 'vrindavan', gy(0.0, -21.4), 0.0, key='4', atmosphere='radha-krishna-godhuli'),
        S('ft-groves', 'Vrindavan Groves', 'vrindavan', [-150.0, 34.0], -HALF_PI, key='5'),
        S('ft-yamuna-ghat', 'Vrindavan Yamuna Ghat', 'vrindavan', [-118.0, -43.4], math.pi, key='6'),
        S('ft-kansa-gate', 'Kansa Mahal Gate', 'mathura', fo(0.0, 60.0), math.pi, key='7'),
        S('ft-darbar', 'Kansa Darbar Hall', 'mathura', fo(0.0, -17.4), math.pi, z=w['mathura']['darbar']['floorZ'], key='8'),
        S('ft-karagar', 'Underground Karagar Dungeon', 'mathura', fo(-15.6, 6.0), -HALF_PI, z=DUNGEON_Z, key='9'),
        S('ft-river-tunnel', 'Secret River Tunnel', 'mathura', fo(28.0, 24.0), 0.0, z=DUNGEON_Z, key='0'),
        S('ft-dwarka-ghat', 'Dwarka Golden Ghat', 'dwarka', [-309.0, DWARKA[1] - 2.0], -HALF_PI, key='-'),
        S('ft-dwarka-mandir', 'Dwarkadhish Mandir Court', 'dwarka', [DWARKA[0] - 26.0, DWARKA[1]], -HALF_PI),
        S('ft-ramparts', 'Kansa Mahal Ramparts', 'mathura', fo(-16.0, 43.6), 0.0, z=_r(FORT_Z + w['mathura']['curtain']['walk'])),
        S('ft-river-gate', 'River Gate on the Yamuna', 'mathura', [RIVER_GATE[0], _r(RIVER_GATE[1] - 2.0)], 0.0, z=w['mathura']['tunnel']['exitZ']),
    ]


def _tour() -> list[dict[str, Any]]:
    """The Director's Tour: each shot eases from one camera to the next; captions are shown, never spoken over."""
    gy = lambda u, v, h: [_r(GYAN[0] + u * GYAN_K, 2), _r(GYAN[1] + v * GYAN_K, 2), _r(GYAN_Z + h * GYAN_K, 2)]
    fo = lambda u, v, z: [_r(FORT[0] + u, 2), _r(FORT[1] + v, 2), z]
    z = GOKUL_Z
    S = lambda sid, realm, atm, secs, cap, sub, frm, to, fov=48, **o: {'id': sid, 'realm': realm, 'atmosphere': atm, 'seconds': secs, 'caption': cap, 'sub': sub, 'from': frm, 'to': to, 'fov': fov, **o}
    return [
        S('t-dawn', 'gokul', 'brahma-muhurta', 11, 'Brahma Muhurta', 'Before sunrise, mist lies on the Yamuna and Gokul lights its first lamps.', {'eye': [-70, -96, 22], 'at': [10, -20, 0]}, {'eye': [-20, -88, 14], 'at': [22, -14, 1]}, 46),
        S('t-khamba', 'gokul', 'gokul-morning', 10, 'Chaurasi Khamba', 'Eighty-four carved pillars lead to the door of Nand Baba.', {'eye': [17, -40.6, z + 2.0], 'at': [17, -12, z + 2.2]}, {'eye': [17, -30.0, z + 1.8], 'at': [17, 0, z + 2.6]}, 58),
        S('t-makhan', 'gokul', 'gokul-morning', 12, 'Makhan in the aangan', 'Yashoda Maiya churns; Bal Krishna and Balram share the first butter of the day.', {'eye': [16.6, 8.2, z + 1.6], 'at': [14.4, 12.2, z + 0.9]}, {'eye': [13.6, 9.6, z + 1.25], 'at': [14.9, 12.2, z + 0.85]}, 50),
        S('t-talab', 'gokul', 'gokul-morning', 10, 'Kamal Talab', 'Swans, lotuses, and a game that never quite ends.', {'eye': [76, -36, z + 3.0], 'at': [64, -22, z + 0.2]}, {'eye': [68, -36.5, z + 1.9], 'at': [60, -22, z + 0.2]}, 54),
        S('t-godhuli', 'gokul', 'gyan-afternoon', 11, 'Godhuli', 'The hour of cow-dust: Govind brings the herd home along the lane.', {'eye': [27.0, -40.6, z + 1.9], 'at': [6.0, -44.6, z + 0.9]}, {'eye': [22.0, -41.6, z + 1.35], 'at': [6.0, -44.4, z + 1.0]}, 46),
        S('t-river', 'vrindavan', 'gyan-afternoon', 10, 'Down the Yamuna', 'The river carries wooden boats from Gokul to Vrindavan.', {'eye': [-20, -72, 6], 'at': [-60, -68, 1]}, {'eye': [-88, -70, 5], 'at': [-122, -46, 2]}, 50),
        S('t-gyan', 'vrindavan', 'radha-krishna-godhuli', 13, 'Krishna Gyan', 'Under Govardhan the jharna falls from ledge to ledge into the lotus pool.', {'eye': gy(-6.0, -21.0, 3.4), 'at': gy(0, 2, 6)}, {'eye': gy(2.6, -17.6, 1.9), 'at': gy(0, 3, 4.4)}, 56),
        S('t-bansuri', 'vrindavan', 'neel-sandhya', 12, 'The bansuri', 'Kishor Krishna plays, and the whole forest listens.', {'eye': gy(5.4, -10.2, 1.5), 'at': gy(1.8, -4.4, 1.35)}, {'eye': gy(2.6, -9.4, 1.35), 'at': gy(1.9, -4.4, 1.45)}, 48),
        S('t-aarti', 'vrindavan', 'sandhya-aarti', 11, 'Sandhya aarti', 'At dusk the lamps of the ghat answer the lamps of the sky.', {'eye': [-98, -64, 2.6], 'at': [-120, -46, 1.6]}, {'eye': [-110, -62, 1.6], 'at': [-119, -46, 1.4]}, 50),
        S('t-fort', 'mathura', 'gyan-afternoon', 12, 'Mathura', 'Across the bridge stand the sandstone ramparts of Kansa Mahal.', {'eye': [8, -84, 6], 'at': [-26, -124, 7]}, {'eye': fo(6, 66, 5), 'at': fo(0, 44, 6)}, 50),
        S('t-darbar', 'mathura', 'gyan-afternoon', 11, 'The Darbar', 'Raja Kansa holds court under crimson banners.', {'eye': fo(-3.4, -15.4, 3.4), 'at': fo(0, -34, 3.6)}, {'eye': fo(1.6, -24.0, 3.1), 'at': fo(0, -36, 3.5)}, 54),
        S('t-karagar', 'mathura', 'sandhya-aarti', 13, 'Beneath the court', 'Oil lamps burn in the vaulted Karagar, where a cradle waits in the light.', {'eye': fo(-14, 5.2, DUNGEON_Z + 1.8), 'at': fo(6, 6.6, DUNGEON_Z + 1.6)}, {'eye': fo(2.0, 5.6, DUNGEON_Z + 1.7), 'at': fo(18, 6.4, DUNGEON_Z + 1.6)}, 58),
        S('t-tunnel', 'mathura', 'gyan-afternoon', 10, 'Guptmarg', 'A hidden passage climbs to a gate on the river, facing Gokul.', {'eye': fo(28, 46, DUNGEON_Z + 1.7), 'at': fo(28, 66, DUNGEON_Z + 2.4)}, {'eye': fo(28, 60.4, DUNGEON_Z + 1.8), 'at': fo(28, 76, 0.0)}, 58),
        S('t-dwarka', 'dwarka', 'gyan-afternoon', 13, 'Dwarka', 'Where the river meets the sea, the golden city of Dwarkadhish.', {'eye': [-352, -58, 10], 'at': [-292, -8, 12]}, {'eye': [-338, -26, 5], 'at': [-288, -8, 13]}, 50),
        S('t-moon', 'dwarka', 'sharad-purnima', 12, 'Sharad Purnima', 'Jai Shri Krishna.', {'eye': [-330, 8, 3.4], 'at': [-286, -8, 13]}, {'eye': [-336, 16, 7], 'at': [-286, -8, 14]}, 52),
    ]


def build_krishna_world_spec() -> dict[str, Any]:
    """scene.lakeCityWorld for the sample (JSON-safe, deterministic)."""
    water = water_polygon()
    sea, wade = land_water()
    gokul, vraj, gyan, mathura, dwarka = _gokul(), _vraj(), _gyan(), _mathura(), _dwarka()
    talabs = [{**t, 'z': GOKUL_Z, 'waterZ': _r(GOKUL_Z - 0.55), 'bedZ': _r(GOKUL_Z - 1.3), 'steps': 3, 'rim': 1.75} for t in TALABS]
    w: dict[str, Any] = {
        'enabled': True, 'title': TITLE, 'tagline': TAGLINE,
        'contentPolicy': {'familyFriendly': True, 'violence': False, 'weaponsCombat': False, 'gore': False, 'substances': False, 'gambling': False, 'tone': 'devotional, warm and dignified'},
        'realms': [
            {'id': 'gokul', 'name': 'Gokul', 'subtitle': 'Nand Bhavan, the lanes and the lotus ponds', 'center': [17, -10], 'radius': 95},
            {'id': 'vrindavan', 'name': 'Vrindavan', 'subtitle': 'Krishna Gyan falls, groves and the Yamuna ghats', 'center': [-120, 35], 'radius': 95},
            {'id': 'mathura', 'name': 'Kansa Mahal', 'subtitle': 'The fortress of Mathura, above and below ground', 'center': [FORT[0], FORT[1]], 'radius': 80},
            {'id': 'dwarka', 'name': 'Dwarka', 'subtitle': 'The golden city by the western sea', 'center': [DWARKA[0], DWARKA[1]], 'radius': 75},
        ],
        'gokul': gokul, 'vrindavan': vraj, 'gyan': gyan, 'mathura': mathura, 'dwarka': dwarka, 'talabs': talabs,
        'khamba': {**KHAMBA, 'z': _r(KHAMBA['z']), 'columns': khamba_columns()}, 'roads': _roads(),
        'land': {
            'water': _ring(sea), 'wade': wade,
            'grid': {'fine': [-372, -246, 128, 176], 'cell': 2.5, 'far': 1300.0, 'grow': 1.17},
            'ridges': [
                {'id': 'govardhan', 'points': [[-236, 150], [-176, 142], [-118, 139], [-60, 146], [0, 156], [70, 170], [140, 160]], 'height': 36.0, 'width': 46.0},
                {'id': 'south-hills', 'points': [[-230, -300], [-120, -312], [0, -306], [130, -290]], 'height': 30.0, 'width': 58.0},
            ],
            'hills': {'inner': 235.0, 'outer': 620.0, 'height': 92.0, 'center': [-60.0, -30.0], 'openWest': True},
            'holes': [
                {'id': 'kansa-mahal', 'rect': [FORT[0] - 52.0, FORT[1] - 46.0, FORT[0] + 52.0, FORT[1] + 46.0]},
                {'id': 'river-gate', 'rect': [RIVER_GATE[0] - 4.0, RIVER_GATE[1] - 15.4, RIVER_GATE[0] + 4.0, RIVER_GATE[1] + 0.6]},
            ],
            'fields': [{'rect': list(f), 'crop': 'mustard'} for f in SARSON],
            'cliff': {'center': [GYAN[0], GYAN[1]], 'k': GYAN_K, 'z': GYAN_Z, 'top': 13.6, 'v': 11.2, 'halfWidth': 26.0},
        },
        'planting': {}, 'living': {}, 'atmospheres': ATMOSPHERES, 'defaultAtmosphere': 'gokul-morning', 'tour': _tour(),
        'performanceBudgets': {'targetFps': 60, 'drawCallsMax': 320, 'gpuMemoryMbMax': 512, 'consoleErrors': 0, 'failedRequests': 0},
    }
    w['planting'] = _planting(w, water)
    w['living'] = _living(w)
    w['fastTravel'] = _travel(w)
    presets = _presets(w)
    w['planting']['flora'] = krishna_flora(w, presets, water, w['planting'].pop('trees'), NAUKA)
    pads = _pads(w)
    hx, hy = gokul['house']['center']
    zone = lambda zid, cx, cy, ax, ay, yaw=0.0: {'id': zid, 'cx': _r(cx), 'cy': _r(cy), 'hx': _r(ax), 'hy': _r(ay), 'yaw': yaw}
    spec = {
        'enabled': True, 'version': 1, 'slug': SLUG, 'title': TITLE, 'seed': SEED, 'groundZ': GOKUL_Z,
        'bounds': [-420.0, -300.0, 260.0, 260.0], 'walkBounds': [-352.0, -246.0, 128.0, 176.0], 'carFree': True, 'hasAsphaltRoads': False,
        'defaultHero': {'eye': presets[0]['eye'], 'target': presets[0]['target'], 'fov': presets[0]['fov'], 'grade': 'day'},
        'heroPlot': [-0.4, -3.6, 34.4, 30.4], 'heroHouse': [0.0, 0.0, 34.0, 30.0],
        'lake': {'name': 'Yamuna', 'waterZ': WATER_Z, 'bedZ': -4.6, 'polygon': _ring(water), 'peninsula': [], 'islands': [], 'pebbleCove': []},
        'extendedLakes': [], 'aareRivers': [], 'heritage': {}, 'majorPonds': [], 'pocketPonds': [], 'canals': [], 'rills': [],
        'paths': [{'id': r['id'], 'tier': 2, 'surface': 'earth' if r['kind'] == 'earth' else 'stone', 'width': r['width'], 'activa': False, 'points': r['points']} for r in w['roads']],
        'bridges': [], 'villas': [], 'landmarks': [], 'mountain': {},
        'piazzas': [{'id': 'khamba-court', 'name': 'Chaurasi Khamba', 'center': [17.0, -18.5], 'radius': 8.0, 'fountain': False}],
        'districts': {'hokkaidoHill': {'center': [900.0, 900.0], 'radius': 1.0}, 'readingGlade': {'center': [900.0, 900.0], 'radius': 1.0}, 'sakuraTram': {'trackPoints': [[900.0, 900.0], [901.0, 900.0]]}},
        'piers': [
            {'id': 'pier-gokul', 'name': 'Gokul Ghat', 'pos': [22.0, -58.4], 'yaw': 0.0, 'length': 3.0, 'width': 12.0, 'z': -1.2},
            {'id': 'pier-vrindavan', 'name': 'Vrindavan Yamuna Ghat', 'pos': [-118.0, -54.2], 'yaw': 0.0, 'length': 3.0, 'width': 28.0, 'z': -1.2},
            {'id': 'pier-river-gate', 'name': 'River Gate of Mathura', 'pos': [RIVER_GATE[0], RIVER_GATE[1]], 'yaw': _r(math.pi, 5), 'length': 3.0, 'width': 4.0, 'z': -0.9},
            {'id': 'pier-dwarka', 'name': 'Dwarka Golden Ghat', 'pos': [-324.0, DWARKA[1]], 'yaw': _r(-HALF_PI, 5), 'length': 3.0, 'width': 40.0, 'z': -1.2},
        ],
        'avatar': {'name': 'Visitor', 'preset': 'nathan', 'spawn': [17.0, -43.0, GOKUL_Z], 'yaw': 0.0},
        'activa': {'enabled': False, 'name': '', 'defaultColor': 'ivory', 'colors': {'ivory': '#f2ede2'}, 'spawn': [900.0, 900.0, 0.0], 'yaw': 0.0, 'maxSpeedKmh': 20.0, 'boostSpeedKmh': 20.0},
        'boats': {'rowboatSpawn': [26.0, -65.0, WATER_Z], 'rivaSpawn': [900.0, 900.0, WATER_Z], 'sailboats': [], 'mooredRowboats': [], 'swans': []},
        'nauka': NAUKA,
        'outdoorSeats': list(vraj['seats']), 'presets': presets, 'terrainPads': pads,
        'clearZones': [zone('gokul-house', hx, hy - 1.8, 17.5, 17.2), zone('gokul-khamba', 17.0, -21.5, 24.0, 21.5), zone('gaushala', 43.5, 15.0, 9.5, 13.0), zone('vrindavan', -132.0, 20.0, 30.0, 26.0),
                       zone('vrindavan-ghat', -118.0, -47.5, 15.5, 8.5), zone('krishna-gyan', GYAN[0], GYAN[1] - 3.0, 23.0, 30.0), zone('kansa-mahal', FORT[0], FORT[1], 58.0, 52.0), zone('dwarka', DWARKA[0] - 8.0, DWARKA[1], 36.0, 37.0)],
        'snowFreeZones': [], 'krishnaWorld': w,
    }
    return spec


def _pads(w: dict[str, Any]) -> list[dict[str, Any]]:
    """Level ground, applied in order over the natural land. shape 'ellipse' uses hx, hy as radii; carve only ever lowers."""
    pad = lambda pid, cx, cy, hx, hy, z, feather, **o: {'id': pid, 'cx': _r(cx), 'cy': _r(cy), 'hx': _r(hx), 'hy': _r(hy), 'yaw': 0.0, 'z': _r(z), 'feather': feather, **o}
    gyx, gyy = GYAN
    k = GYAN_K
    out = [
        pad('pad-gokul', 21.0, 5.0, 86.0, 58.0, GOKUL_Z, 9.0), pad('pad-road-west', -132.0, -34.0, 52.0, 8.0, VRAJ_Z, 9.0),
        pad('pad-vrindavan', -132.0, 20.0, 31.0, 27.0, VRAJ_Z, 9.0), pad('pad-vraj-ghat', -118.0, -46.4, 16.5, 6.4, VRAJ_Z, 4.0),
        pad('pad-krishna-gyan', gyx, gyy - 3.0 * k, 17.0 * k, 21.0 * k, GYAN_Z - 0.06, 9.0), pad('pad-gyan-pool', gyx, gyy + 0.6 * k, 5.6 * k, 3.0 * k, GYAN_Z - 2.6, 2.4, carve=True, shape='ellipse'),
        pad('pad-mathura', FORT[0], FORT[1], FORT_HALF[0] + 10.0, FORT_HALF[1] + 9.0, FORT_Z - 0.1, 12.0), pad('pad-mathura-road', FORT[0], -108.0, 6.0, 12.0, 0.2, 9.0),
        pad('pad-dwarka', DWARKA[0] - 2.0, DWARKA[1], 36.0, 38.0, DWARKA_Z - 0.08, 10.0),
        pad('pad-kund', -141.5, 20.0, 6.4, 6.4, VRAJ_Z - 2.6, 2.0, carve=True),
        pad('pad-gokul-ghat', 22.0, -57.6, 7.0, 3.2, -1.6, 1.6, carve=True),
        pad('pad-dwarka-ghat', -320.0, DWARKA[1], 7.0, 34.5, -1.9, 2.6, carve=True),
    ]
    for t in w['talabs']:
        out.append(pad(f"pad-{t['id']}", *t['center'], t['rx'] - 0.6, t['ry'] - 0.6, t['bedZ'] - 0.25, 1.5, carve=True, shape='ellipse'))
    return out


def check_layout(spec: dict[str, Any]) -> list[str]:
    """Overlaps and clearances of the plan (shapely); an empty list means the plan is sound."""
    w = spec['krishnaWorld']
    err: list[str] = []
    water = Polygon(spec['lake']['polygon'])
    if not water.is_valid or water.area < 20000:
        err.append('water polygon is not usable')
    g = w['gokul']
    built: list[tuple[str, Any]] = [('house', box(0, -3.6, 34, 30)), ('khamba', box(-6.8, -42.6, 40.8, -4.0)), ('gaushala', box(34.05, 3, 52, 27))]
    for t in g['huts']:
        vd = t.get('verandah', 0.0)
        c, s = math.cos(t['yaw']), math.sin(t['yaw'])
        built.append((t['id'], _obox(t['center'][0] + s * vd / 2, t['center'][1] - c * vd / 2, t['size'][0] / 2, t['size'][1] / 2 + vd / 2, t['yaw'])))
    built += [('banyan', Point(g['banyan']['pos']).buffer(4.6)), ('well', Point(g['well']['pos']).buffer(2.0)), *[(t['id'], _ellipse(*t['center'], t['rx'] + 1.75, t['ry'] + 1.75)) for t in w['talabs']]]
    v = w['vrindavan']['bounds']
    b = w['gyan']['bounds']
    fx, fy = FORT
    built += [('vrindavan', box(*v)), ('krishna-gyan', box(*b)), ('kansa-mahal', box(fx - 57, fy - 51, fx + 57, fy + 51)), ('dwarka', box(-313.0, w['dwarka']['court'][1], w['dwarka']['court'][2], w['dwarka']['court'][3]))]
    for i, (na, a) in enumerate(built):
        for nb, q in built[i + 1:]:
            if a.intersection(q).area > 0.05:
                err.append(f'{na} overlaps {nb}')
        if a.intersection(water).area > 0.05:
            err.append(f'{na} stands in the water')
    for r in w['roads']:
        line = LineString(r['points'])
        if r['id'] not in ('setu-road', 'mathura-road') and line.intersection(water).length > 0.2:
            err.append(f"{r['id']} runs into the water")
        for n, a in built:
            if n in ('khamba', 'vrindavan', 'krishna-gyan', 'dwarka', 'kansa-mahal'):
                continue
            if line.buffer(r['width'] * 0.35).intersection(a).area > 0.4:
                err.append(f"{r['id']} runs through {n}")
    if len(w['khamba']['columns']) != 84 or len({tuple(c) for c in w['khamba']['columns']}) != 84:
        err.append('the Chaurasi Khamba must have exactly 84 pillars')
    tn = w['mathura']['tunnel']
    if not water.buffer(2.5).contains(Point(RIVER_GATE)):
        err.append('the hidden passage does not reach the river')
    if tn['exitZ'] <= WATER_Z:
        err.append('the river gate is under water')
    ids = [p['id'] for p in w['living']['people']]
    if len(ids) != len(set(ids)):
        err.append('two people share an id')
    return err


def validate_krishna_world_spec(spec: dict[str, Any]) -> dict[str, Any]:
    err = check_layout(spec)
    w = spec['krishnaWorld']
    if 'dream' in spec:
        err.append('this sample must not carry a dream block')
    for key, n in (('fastTravel', 11), ('atmospheres', 6), ('tour', 10)):
        if len(w[key]) < n:
            err.append(f'{key} is incomplete')
    if {t['realm'] for t in w['tour']} != {'gokul', 'vrindavan', 'mathura', 'dwarka'}:
        err.append('the tour must visit all four realms')
    return {'ok': not err, 'errors': err, 'people': len(w['living']['people']), 'animals': sum(len(h['animals']) for h in w['living']['herds']), 'birds': sum(len(f['birds']) for f in w['living']['flocks']),
            'plants': len(w['planting']['plants']), 'huts': len(w['gokul']['huts']), 'talabs': len(w['talabs']), 'pillars': len(w['khamba']['columns']), 'presets': len(spec['presets']), 'fastTravel': len(w['fastTravel'])}


def krishna_masterplan_svg(spec: dict[str, Any]) -> str:
    """The masterplan sheet: the valley, the four realms, roads, homes, ponds and the underground, to scale."""
    w = spec['krishnaWorld']
    x0, y0, x1, y1 = -372, -246, 132, 178
    X, Y = (lambda x: _r((x - x0) * 2.4, 1)), (lambda y: _r((y1 - y) * 2.4, 1))
    pts = lambda ring: ' '.join(f'{X(x)},{Y(y)}' for x, y in ring)
    from html import escape
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {X(x1)} {_r(Y(y0) + 60, 1)}" font-family="Georgia,serif">',
           f'<rect width="{X(x1)}" height="{_r(Y(y0) + 60, 1)}" fill="#f7f1e3"/><rect width="{X(x1)}" height="{Y(y0)}" fill="#dfe6c4"/>',
           f'<clipPath id="m"><rect width="{X(x1)}" height="{Y(y0)}"/></clipPath><g clip-path="url(#m)">',
           f'<polygon points="{pts(w["land"]["water"])}" fill="#9cc4cf" stroke="#6b98a6" stroke-width="1.4"/>']
    for r in w['land']['ridges']:
        out.append(f'<polyline points="{pts(r["points"])}" fill="none" stroke="#9fb07a" stroke-width="{_r(r["width"] * 2.4, 1)}" stroke-linecap="round" opacity=".55"/>')
    for sp, x, y, s in w['planting']['plants']:
        if not sp.startswith(('shrub', 'flower', 'grass')):
            out.append(f'<circle cx="{X(x)}" cy="{Y(y)}" r="{_r(6.2 * s, 1)}" fill="#7f9a58" opacity=".6"/>')
    for r in w['roads']:
        out.append(f'<polyline points="{pts(r["points"])}" fill="none" stroke="{"#cbb48c" if r["kind"] == "earth" else "#b9a48a"}" stroke-width="{_r(r["width"] * 2.4, 1)}" stroke-linejoin="round" stroke-linecap="round"/>')
    box_ = lambda a, b, c, d, fill, extra='': out.append(f'<rect x="{X(a)}" y="{Y(d)}" width="{_r((c - a) * 2.4, 1)}" height="{_r((d - b) * 2.4, 1)}" fill="{fill}" stroke="#5a4630" stroke-width="1" {extra}/>')
    box_(0, 0, 34, 30, '#e6cda4')
    box_(12, 10, 22, 20, '#f3e6cb')
    for x, y in w['khamba']['columns']:
        out.append(f'<circle cx="{X(x)}" cy="{Y(y)}" r="1.5" fill="#8c5a3a"/>')
    for t in w['gokul']['huts']:
        a = math.degrees(t['yaw'])
        out.append(f'<g transform="translate({X(t["center"][0])},{Y(t["center"][1])}) rotate({_r(-a, 1)})"><rect x="{_r(-t["size"][0] * 1.2, 1)}" y="{_r(-t["size"][1] * 1.2, 1)}" width="{_r(t["size"][0] * 2.4, 1)}" height="{_r(t["size"][1] * 2.4, 1)}" fill="#d9a066" stroke="#5a4630"/></g>')
    for t in w['talabs']:
        out.append(f'<ellipse cx="{X(t["center"][0])}" cy="{Y(t["center"][1])}" rx="{_r(t["rx"] * 2.4, 1)}" ry="{_r(t["ry"] * 2.4, 1)}" fill="#8fbfc6" stroke="#7a6a50"/>')
    v, g, m, d = w['vrindavan'], w['gyan'], w['mathura'], w['dwarka']
    box_(*v['bounds'], '#ecdcc0', 'fill-opacity=".75"')
    box_(*g['bounds'], '#c5d6a2', 'fill-opacity=".75"')
    fx, fy = m['center']
    hu, hv = m['half']
    box_(fx - hu, fy - hv, fx + hu, fy + hv, '#c98d6b')
    f = lambda r, fill, extra='': box_(fx + r[0], fy + r[1], fx + r[2], fy + r[3], fill, extra)
    f(m['darbar']['rect'], '#a9604a')
    dash = 'stroke-dasharray="4 3" fill-opacity=".35"'
    for key in ('gallery', 'cistern', 'treasury', 'vestibule'):
        f(m['dungeon'][key], '#3d3a44', dash)
    f([m['tunnel']['u'] - 1.3, m['tunnel']['v0'], m['tunnel']['u'] + 1.3, m['tunnel']['gateV']], '#3d3a44', dash)
    br = m['bridge']
    box_(br['x'] - br['width'] / 2, br['y1'], br['x'] + br['width'] / 2, br['y0'], '#c2a88a')
    box_(*d['court'], '#ecc977')
    out.append('</g>')
    label = lambda x, y, text, size=15, col='#3b2a1a': out.append(f'<text x="{X(x)}" y="{Y(y)}" text-anchor="middle" font-size="{size}" fill="{col}" stroke="#f7f1e3" stroke-width="3" paint-order="stroke">{escape(text)}</text>')
    for r in w['realms']:
        label(r['center'][0], r['center'][1] + (36 if r['id'] != 'mathura' else 52), r['name'], 24, '#7a3b12')
    for f_ in w['fastTravel']:
        out.append(f'<circle cx="{X(f_["pos"][0])}" cy="{Y(f_["pos"][1])}" r="4" fill="#b8322a" stroke="#fff"/>')
        label(f_['pos'][0], f_['pos'][1] - 5.4, f_['label'], 9.5)
    out.append(f'<text x="18" y="{_r(Y(y0) + 26, 1)}" font-size="21" fill="#3b2a1a">{escape(spec["title"])} · Masterplan</text>')
    out.append(f'<text x="18" y="{_r(Y(y0) + 46, 1)}" font-size="12" fill="#6a5640">North up. Bar = 50 m. Dashed: underground. Red: fast-travel stops.</text>')
    bx = X(x1) - 150
    out.append(f'<path d="M{_r(bx, 1)} {_r(Y(y0) + 30, 1)}h120" stroke="#3b2a1a" stroke-width="4"/></svg>')
    return '\n'.join(out)


__all__ = ['krishna_masterplan_svg', 'SLUG', 'TITLE', 'TAGLINE', 'build_krishna_world_spec', 'validate_krishna_world_spec', 'check_layout', 'khamba_columns', 'water_polygon']
