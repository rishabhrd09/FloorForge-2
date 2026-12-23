"""Dream Lake City townscape: the Bhojtal Lakeview Promenade and Borgo Sereno (spec data for the viewer).

Two calm, walkable places in the south shore district of Lago Sereno, drawn by ``web/viewer/src/dream-city/townscape.js``:

  * Bhojtal Lakeview Promenade - Bhopal's Upper Lake waterfront (Boat Club, the lake-view road) on the bare verge
    between the south promenade and the water: a stone quay with a balustrade, heritage lamp posts, benches facing the
    lake, belvederes stepping to the water, avenue trees and flower beds, and a little boat club with pedal and rowing
    boats. A short café walk meets the Café Neel Sarovar lawn in the west.
  * Borgo Sereno - a small Mediterranean village square beside the south shore campanile: whitewashed and warm-ochre
    houses with painted shutters, balconies and flower boxes, a round-arch arcade, a raised upper lane reached by broad
    steps, cobbles, a Roman basin fountain, bougainvillea, cypress and olive, and a bakery-gelateria with tables under a
    plane tree. Round arches, flat lintels, flat roofs and low tiled roofs only.

Everything is data (plan metres, x east, y north, z up); the viewer turns it into geometry.
"""
from __future__ import annotations

import math
from typing import Any

from shapely.geometry import LineString, Point, Polygon

PROMENADE_ID = 'bhojtal-lakeview-promenade'
BORGO_ID = 'borgo-sereno'

# Stretches of the south promenade verge (x ranges along the path) that become the lakeside walk. The gaps keep the Raj
# Niwas causeway landing (x ~ -54), the south campanile pier (x ~ -42), the river mouth (x -24..-12), the Dakshin ghat and
# its flower stall (x -8..26) and the Crystal Cove beach (x > 106) as they are.
PROMENADE_SEGMENTS = (
    ('cafe-walk', 'Café Walk', -98.5, -57.4),
    ('raj-view', 'Raj Niwas View', -39.8, -25.8),
    ('boat-club', 'Lakeview Promenade', 28.0, 104.5),
)
PROM_STEP = 1.5                 # metres between stations along the path
PROM_BED = 1.3                  # planted verge (hedges, avenue trees, lamps) between the path kerb and the walk
PROM_QUAY_OUT = 0.35            # the quay face stands this far out from the mapped shoreline (covers the wet bank)
PROM_WALK_Z = -0.5              # paving top (the lawn is at -0.6)

# Belvederes and the boat club, by x along the path: kind, label
PROM_FEATURES = (
    (-66.0, 'bastion', 'Café Walk Belvedere'),
    (-33.0, 'bastion', 'Raj Niwas Belvedere'),
    (44.0, 'bastion', 'Sunset Belvedere'),
    (63.0, 'boatClub', 'Sereno Boat Club'),
    (90.0, 'waterSteps', 'Boat Club Water Steps'),
)

# Borgo Sereno: piazza frame (u east, v north) centred between the south-west villa and the campanile.
BORGO_CENTER = (-54.5, -149.4)
BORGO_FLOOR_Z = -0.42           # piazza paving (the lawn is at -0.6): two shallow risers up from the lawn
BORGO_UPPER_Z = 0.98            # the raised upper lane in front of the south row
BORGO_PIAZZA = (-7.5, -6.2, 7.5, 6.2)      # local rect of the open square
BORGO_UPPER = (-12.5, -9.2, 13.0, -6.2)    # upper lane (in front of the south row)


def _station_frame(line: LineString, x: float, y_hint: float) -> tuple[float, float, float, float, float]:
    d = line.project(Point(x, y_hint))
    p0, p1 = line.interpolate(max(0.0, d - 0.75)), line.interpolate(d + 0.75)
    tx, ty = p1.x - p0.x, p1.y - p0.y
    tl = math.hypot(tx, ty) or 1.0
    tx, ty = tx / tl, ty / tl
    c = line.interpolate(d)
    return c.x, c.y, -ty, tx, d


def _shore_t(lake: Polygon, cx: float, cy: float, nx: float, ny: float) -> float | None:
    ray = LineString([(cx, cy), (cx + nx * 40.0, cy + ny * 40.0)])
    hit = ray.intersection(lake.exterior)
    pts = [hit] if hit.geom_type == 'Point' else list(getattr(hit, 'geoms', []))
    ts = [math.hypot(q.x - cx, q.y - cy) for q in pts if q.geom_type == 'Point']
    return min(ts) if ts else None


def _zone_poly(z: dict[str, Any], pad: float = 0.0) -> Polygon:
    c, s = math.cos(z.get('yaw', 0.0)), math.sin(z.get('yaw', 0.0))
    hx, hy = z['hx'] + pad, z['hy'] + pad
    return Polygon([(z['cx'] + u * c - v * s, z['cy'] + u * s + v * c) for u, v in ((-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy))])


def _promenade(spec: dict[str, Any]) -> dict[str, Any]:
    prom = next(p for p in spec['paths'] if p['id'] == 'south-promenade')
    line = LineString(prom['points'])
    lake = Polygon(spec['lake']['polygon'])
    kerb = prom['width'] / 2 + 0.24                       # the red promenade is drawn a little wider than its width
    # the café walk runs west until it meets Café Neel Sarovar's own site (its clear zone, plus a lamp's width)
    cafe_zone = next((_zone_poly(z, 0.6) for z in spec['clearZones'] if z['id'] == 'neel-sarovar'), None)
    segments = []
    for sid, label, x0, x1 in PROMENADE_SEGMENTS:
        n = max(2, int(round((x1 - x0) / PROM_STEP)) + 1)
        stations = []
        for i in range(n):
            x = x0 + (x1 - x0) * i / (n - 1)
            cx, cy, nx, ny, _ = _station_frame(line, x, -130.0)
            t = _shore_t(lake, cx, cy, nx, ny)
            if t is None:
                continue
            tq = t + PROM_QUAY_OUT
            if cafe_zone is not None and LineString([(cx + nx * kerb, cy + ny * kerb), (cx + nx * tq, cy + ny * tq)]).intersects(cafe_zone):
                continue
            # [kerb x, kerb y, quay x, quay y]: the walk runs from the kerb (+ the planted bed) to the quay face
            stations.append([round(cx + nx * kerb, 3), round(cy + ny * kerb, 3), round(cx + nx * tq, 3), round(cy + ny * tq, 3)])
        segments.append({'id': sid, 'label': label, 'stations': stations})
    features = []
    for x, kind, label in PROM_FEATURES:
        cx, cy, nx, ny, _ = _station_frame(line, x, -130.0)
        t = _shore_t(lake, cx, cy, nx, ny) + PROM_QUAY_OUT
        features.append({'kind': kind, 'label': label, 'quay': [round(cx + nx * t, 3), round(cy + ny * t, 3)],
                         'out': [round(nx, 4), round(ny, 4)]})
    return {
        'id': PROMENADE_ID, 'name': 'Bhojtal Lakeview Promenade',
        'subtitle': 'Lakeside walk with a stone balustrade, heritage lamps, belvederes and a little boat club',
        'walkZ': PROM_WALK_Z, 'bedWidth': PROM_BED, 'waterZ': spec['lake']['waterZ'],
        'lampEvery': 13.0, 'benchEvery': 16.0, 'treeEvery': 9.0,
        'segments': segments, 'features': features,
        'boats': {'pedal': 5, 'row': 2},
        # the south promenade's own raised planters reach into the verge here: no lamps, benches or trees within +-2.4 m
        'keepClear': [[-64.0, 2.4], [34.0, 2.5], [74.0, 2.4]],
    }


def _borgo() -> dict[str, Any]:
    cx, cy = BORGO_CENTER
    # Houses: local rect (u0, v0, u1, v1), the side the front faces, floors, wall tone, shutter colour, roof, number,
    # ground floor ('shop' rows are open to walk in). Ground z is the piazza unless `upper` (the raised lane).
    houses = [
        {'id': 'casa-forno', 'rect': [-12.8, 1.8, -7.6, 6.6], 'faces': 'E', 'floors': 2, 'tone': 'ochre', 'shutters': 'sage', 'roof': 'tile', 'number': 1,
         'shop': {'kind': 'bakery', 'name': 'Forno & Gelateria Sereno'}},
        {'id': 'casa-bianca', 'rect': [-12.8, -3.1, -7.6, 1.8], 'faces': 'E', 'floors': 3, 'tone': 'white', 'shutters': 'vintage', 'roof': 'flat', 'number': 3, 'balcony': True},
        {'id': 'casa-rosa', 'rect': [-12.8, -6.2, -7.6, -3.1], 'faces': 'E', 'floors': 2, 'tone': 'rose', 'shutters': 'vintage', 'roof': 'tile', 'number': 5},
        {'id': 'casa-scala', 'rect': [-12.5, -14.2, -7.2, -9.2], 'faces': 'N', 'floors': 2, 'tone': 'white', 'shutters': 'peacock', 'roof': 'flat', 'number': 7, 'upper': True},
        {'id': 'casa-limone', 'rect': [-7.2, -14.2, -2.0, -9.2], 'faces': 'N', 'floors': 2, 'tone': 'yellow', 'shutters': 'sage', 'roof': 'tile', 'number': 9, 'upper': True, 'balcony': True},
        {'id': 'casa-libri', 'rect': [-2.0, -14.2, 3.6, -9.2], 'faces': 'N', 'floors': 3, 'tone': 'white', 'shutters': 'vintage', 'roof': 'flat', 'number': 11, 'upper': True,
         'shop': {'kind': 'books', 'name': 'Libreria del Lago · Books & Flowers'}},
        {'id': 'casa-terra', 'rect': [3.6, -14.2, 8.4, -9.2], 'faces': 'N', 'floors': 2, 'tone': 'ochre', 'shutters': 'monsoon', 'roof': 'tile', 'number': 13, 'upper': True},
        {'id': 'casa-cielo', 'rect': [8.4, -14.2, 13.0, -9.2], 'faces': 'N', 'floors': 2, 'tone': 'white', 'shutters': 'vintage', 'roof': 'flat', 'number': 15, 'upper': True, 'balcony': True},
    ]
    return {
        'id': BORGO_ID, 'name': 'Borgo Sereno', 'subtitle': 'Village square with a fountain, an arcade and a bakery-gelateria',
        'center': [cx, cy], 'yaw': 0.0, 'floorZ': BORGO_FLOOR_Z, 'upperZ': BORGO_UPPER_Z, 'groundZ': -0.6,
        'piazza': list(BORGO_PIAZZA), 'upper': list(BORGO_UPPER), 'houses': houses,
        # the palazzo on the east side: a five-bay round-arch arcade (portico) under a piano nobile with a flat roof
        'arcade': {'rect': [7.6, -6.2, 13.0, 2.6], 'bays': 5, 'name': 'Loggia del Borgo'},
        'fountain': {'pos': [0.0, 0.2], 'basinR': 2.1, 'name': 'Fontana del Borgo'},
        'stairs': [{'u': [-1.7, 1.7], 'kind': 'broad'}],
        'entry': {'rect': [-2.2, 6.2, 2.2, 15.6], 'name': 'Via al Lago'},
        'cafe': {'tables': [[-5.6, 4.2], [-3.4, 3.4], [-5.8, 1.6], [-2.6, 5.4]], 'tree': [-4.6, 3.0]},
        'campanile': {'landmark': 'campanile', 'clockFaces': 4},
        'trees': [{'species': 'italian_cypress', 'at': [-3.2, 13.6]}, {'species': 'italian_cypress', 'at': [3.2, 13.6]},
                  {'species': 'italian_cypress', 'at': [-14.6, 7.4]}, {'species': 'cloud_olive', 'at': [6.0, 9.2]},
                  {'species': 'cloud_olive', 'at': [-8.8, 9.6]}, {'species': 'italian_cypress', 'at': [14.4, -12.0]},
                  {'species': 'tree_shade', 'at': [-4.6, 3.0]}],
    }


# ---- second pass: five more places, each with its own character ---------------------------------------------------------
THUN_ID = 'thun-garden-terrace'
GROVE_ID = 'kadamba-grove-approach'
WOODLAND_ID = 'birchwood-meadow-park'
COVE_ID = 'crystal-cove-beach'
MARKET_ID = 'lakeside-market-square'


def _water(spec: dict[str, Any]):
    from shapely.ops import unary_union
    return unary_union([Polygon(spec['lake']['polygon'])] + [Polygon(e['polygon']) for e in spec.get('extendedLakes', [])])


def _ray_hit(water, a: tuple[float, float], b: tuple[float, float]) -> float | None:
    hit = LineString([a, b]).intersection(water.boundary)
    pts = [hit] if hit.geom_type == 'Point' else [q for q in getattr(hit, 'geoms', []) if q.geom_type == 'Point']
    return min((math.hypot(q.x - a[0], q.y - a[1]) for q in pts), default=None)


def _thun(spec: dict[str, Any]) -> dict[str, Any]:
    """A garden terrace on the Thun shore lawn: the villas' plot walls to the east, the walk bounds (x -190) to the west."""
    water = _water(spec)
    shore = []
    for k in range(0, 40):
        y = -16.0 + k * 2.0
        t = _ray_hit(water, (-185.0, y), (-245.0, y))
        if t is not None:
            shore.append([round(y, 2), round(-185.0 - t, 2)])
    return {
        'id': THUN_ID, 'name': 'Thun Lakeside Garden Terrace',
        'subtitle': 'A pergola walk above lavender terraces, a little lawn theatre, a reading garden and benches over the lake',
        'groundZ': -0.6, 'terraceZ': -0.14,
        'edgeX': -189.5, 'lawnX': -184.0, 'innerX': -179.75, 'walk': [-182.45, -180.3], 'y': [-4.5, 56.0],
        'stairs': [8.5, 41.0],
        'theatre': {'center': [-187.4, 24.0], 'orchestraR': 1.75, 'tiers': [[1.95, 2.7], [2.7, 3.45], [3.45, 4.2]], 'halfSpan': 1.32,
                    'name': 'Teatrino del Lago'},
        'reading': {'center': [-184.7, -10.4], 'r': 4.3, 'name': 'Reading Garden'},
        'belvederes': [{'y': 2.0, 'name': 'Belvedere sul Lago'}, {'y': 47.5, 'name': 'Belvedere Nord'}],
        'benches': [6.2, 15.4, 33.6, 38.6, 52.6],
        'waterSteps': {'y': 2.0, 'name': 'Thun Water Steps'},
        'shore': shore,
        'trees': [{'species': 'cloud_olive', 'at': [-187.2, -1.2]}, {'species': 'cloud_olive', 'at': [-186.8, 12.0]},
                  {'species': 'cloud_olive', 'at': [-186.9, 35.9]}, {'species': 'cloud_olive', 'at': [-186.6, 51.6]},
                  {'species': 'cloud_olive', 'at': [-184.7, -10.4], 'scale': 0.8},
                  {'species': 'weeping_willow', 'at': [-193.2, -13.5]}, {'species': 'weeping_willow', 'at': [-196.0, 31.0]},
                  {'species': 'weeping_willow', 'at': [-199.0, 45.0]}],
    }


def _grove(spec: dict[str, Any]) -> dict[str, Any]:
    """The meadow on the Vrindavan Marg below the torana: an ashoka avenue, a kadamba chabutra, a lotus pond and a canopy."""
    marg = next(p for p in spec['paths'] if p['id'] == 'vrindavan-marg')
    return {
        'id': GROVE_ID, 'name': 'Kadamba Grove Approach',
        'subtitle': 'Tall ashoka trees and brass lamps up the Vrindavan Marg, a kadamba on its stone chabutra, a lotus pond and tulsi planters',
        'marg': [[round(x, 2), round(y, 2)] for x, y in marg['points']], 'margWidth': marg['width'],
        'avenueEvery': 9.0, 'treeOffset': 3.5, 'lampOffset': 2.45,
        'pond': {'center': [121.6, 76.2], 'r': [4.7, 3.2], 'yaw': 0.32, 'name': 'Kamal Talai'},
        'chabutras': [
            {'id': 'kadamba-chabutra', 'kind': 'tree', 'pos': [127.2, 85.4], 'half': 2.25, 'name': 'Kadamba Chabutra'},
            {'id': 'vishram-chabutra', 'kind': 'canopy', 'pos': [115.4, 71.2], 'half': 1.95, 'yaw': 0.32, 'name': 'Vishram Chabutra'},
        ],
        'slabPaths': [[[138.3, 70.2], [131.2, 73.4], [127.6, 77.6], [127.3, 82.7]], [[127.6, 77.6], [121.4, 71.7], [117.8, 71.6]]],
        'tulsi': [[143.9, 80.4], [140.4, 82.0], [145.2, 84.6], [141.8, 86.0]],
        'shrubs': [[117.6, 79.4], [119.2, 80.8], [125.8, 72.4], [126.6, 79.6], [113.2, 74.6], [129.8, 88.6], [124.4, 88.0],
                   [133.4, 66.2], [131.6, 79.2], [112.6, 69.0], [120.8, 84.4]],
    }


def _woodland(spec: dict[str, Any]) -> dict[str, Any]:
    """The bare north-west lawn between the upper boulevard, the forest loop trail and the fir wood."""
    return {
        'id': WOODLAND_ID, 'name': 'Birchwood Meadow Park',
        'subtitle': 'A wildflower meadow with a timber boardwalk, a stone footbridge over a spring rill, birches, ferns and picnic tables',
        'rill': [[-27.4, 99.8], [-30.6, 95.6], [-34.0, 91.2], [-37.4, 86.8], [-40.8, 82.6], [-43.6, 80.3]],
        'pool': {'center': [-45.1, 79.2], 'r': 1.75}, 'spring': [-26.9, 100.6],
        'path': [[-35.0, 75.2], [-35.2, 81.0], [-35.55, 87.0], [-35.8, 95.0]],
        'bridge': {'at': [-35.55, 89.1], 'name': 'Ponte del Ruscello'},
        'boardwalk': [[-44.5, 94.6], [-40.0, 95.5], [-35.8, 95.4], [-31.4, 95.0], [-28.8, 94.7]],
        'deck': {'center': [-26.9, 94.6], 'half': [1.8, 1.7]},
        'picnic': [[-30.4, 80.4, 0.25], [-27.0, 83.2, -0.35], [-30.9, 85.8, 0.1]],
        'birches': [[-42.6, 88.4], [-44.3, 86.4], [-40.9, 86.0], [-29.2, 101.8], [-26.2, 99.0], [-31.6, 102.4], [-39.2, 78.9], [-41.8, 77.9]],
        'meadow': [[[-48.2, 80.2], [-37.4, 80.2], [-37.6, 93.2], [-45.6, 93.4]], [[-33.4, 87.6], [-25.6, 87.6], [-25.6, 92.6], [-33.4, 92.6]]],
        'trees': [{'species': 'tree_shade', 'at': [-26.0, 78.6]}, {'species': 'silver_birch', 'at': [-46.2, 83.0]}],
    }


def _cove(spec: dict[str, Any]) -> dict[str, Any]:
    """Spiaggia di Cristallo: the land between the grand promenade and the pebble cove, and the point below the chalet."""
    water = _water(spec)
    prom = LineString(next(p for p in spec['paths'] if p['id'] == 'grand-promenade')['points'])
    width = next(p for p in spec['paths'] if p['id'] == 'grand-promenade')['width']
    stations = []
    x = 106.5
    while x <= 131.6:
        top = None
        hit = LineString([(x, -10.0), (x, -40.0)]).intersection(prom.buffer(width / 2 + 0.55))
        if not hit.is_empty:
            top = min(c[1] for c in hit.coords) if hit.geom_type == 'LineString' else min(c[1] for g in hit.geoms for c in g.coords)
        t = _ray_hit(water, (x, -22.0), (x, -70.0))
        if top is not None and t is not None:
            stations.append([round(x, 2), round(top, 2), round(-22.0 - t, 2)])
        x += 1.25
    return {
        'id': COVE_ID, 'name': 'Spiaggia di Cristallo',
        'subtitle': 'A small cove beach of sand and fine shingle with a timber sun deck, loungers, beached rowing boats and reeds',
        'beach': stations, 'wetBand': 1.4,
        'deck': {'center': [134.0, -35.3], 'yaw': 2.356, 'half': [3.0, 2.2], 'out': 1.2, 'loungers': 3, 'parasols': 2},
        'boats': [[113.6, -26.2, -1.45], [118.3, -26.9, -1.72]],
        'driftwood': [[110.4, -24.9, 0.35, 2.3], [123.2, -26.9, -0.2, 1.8], [129.4, -28.6, 0.7, 1.5]],
        'reeds': [[106.9, -26.2], [107.9, -26.8], [131.9, -31.6], [138.9, -38.9], [140.1, -41.1], [141.2, -43.9], [142.0, -46.4]],
        'trees': [{'species': 'palm_canary', 'at': [130.9, -27.4]}, {'species': 'tree_shade', 'at': [109.0, -23.9], 'scale': 0.8}],
    }


def _market(spec: dict[str, Any]) -> dict[str, Any]:
    """The Lakeside Market court (lake-city market.js, x 25.5..40.8, y -15.4..-4.4): a limestone frame, planters and lamps."""
    return {
        'id': MARKET_ID, 'name': 'Lakeside Market Square', 'rect': [25.5, -15.4, 40.8, -4.4], 'band': 0.55,
        'troughs': [[27.4, -3.35, 32.1], [34.2, -3.35, 38.9]],
        'lemons': [[24.6, -4.0], [41.7, -4.0], [24.6, -15.6], [41.7, -15.6]],
        'lamps': [[24.75, -9.9], [41.55, -9.9], [24.8, -6.4], [41.5, -6.4]],
        'benches': [[24.65, -12.6, 'E'], [41.65, -12.6, 'W']],
    }


def _buffer_poly(points: list[list[float]], hw: float) -> list[list[float]]:
    g = LineString(points).buffer(hw, cap_style=2, join_style=2).simplify(0.05)
    return [[round(x, 2), round(y, 2)] for x, y in list(g.exterior.coords)[:-1]]


def _rect_poly(x0: float, y0: float, x1: float, y1: float) -> list[list[float]]:
    return [[round(x0, 2), round(y0, 2)], [round(x1, 2), round(y0, 2)], [round(x1, 2), round(y1, 2)], [round(x0, 2), round(y1, 2)]]


def _surfaces(prom, borgo, thun, grove, wood, cove) -> list[dict[str, Any]]:
    """Named walking surfaces for the HUD (terrain.js dream branch): base surface + label + plan polygon."""
    out = []
    for seg in prom['segments']:
        st = seg['stations']
        if len(st) > 1:
            out.append({'label': 'Lakeview promenade flagstone', 'base': 'stone', 'poly': [s[:2] for s in st] + [s[2:] for s in st[::-1]]})
    bx, by = borgo['center']
    pu0, pv0, pu1, pv1 = borgo['piazza']
    lu0, lv0, lu1, lv1 = borgo['upper']
    eu0, ev0, eu1, ev1 = borgo['entry']['rect']
    out.append({'label': 'Borgo piazza flagstones', 'base': 'stone', 'poly': _rect_poly(bx + pu0, by + lv1, bx + pu1, by + pv1)})
    out.append({'label': 'Borgo pebble lane', 'base': 'cobble', 'poly': _rect_poly(bx + lu0, by + lv0, bx + lu1, by + lv1)})
    out.append({'label': 'Via al Lago pebble lane', 'base': 'cobble', 'poly': _rect_poly(bx + eu0, by + ev0, bx + eu1, by + ev1)})
    out.append({'label': 'Pergola walk flagstone', 'base': 'stone', 'poly': _rect_poly(thun['walk'][0], thun['y'][0], thun['walk'][1], thun['y'][1])})
    rc, rr = thun['reading']['center'], thun['reading']['r']
    out.append({'label': 'Reading garden gravel', 'base': 'gravel', 'poly': _rect_poly(rc[0] - rr * 0.8, rc[1] - rr * 0.8, rc[0] + rr * 0.8, rc[1] + rr * 0.8)})
    tc = thun['theatre']['center']
    out.append({'label': 'Lawn theatre limestone', 'base': 'stone', 'poly': _rect_poly(tc[0] - 1.6, tc[1] - 3.6, tc[0] + 4.0, tc[1] + 3.6)})
    for path in grove['slabPaths']:
        out.append({'label': 'Sandstone slab path', 'base': 'stone', 'poly': _buffer_poly(path, 0.75)})
    for c in grove['chabutras']:
        h = c['half'] + 0.7
        out.append({'label': 'Chabutra sandstone', 'base': 'stone', 'poly': _rect_poly(c['pos'][0] - h, c['pos'][1] - h, c['pos'][0] + h, c['pos'][1] + h)})
    out.append({'label': 'Timber boardwalk', 'base': 'wood_deck', 'poly': _buffer_poly(wood['boardwalk'] + [wood['deck']['center']], 0.9)})
    out.append({'label': 'Stone footbridge', 'base': 'stone', 'poly': _buffer_poly([[wood['bridge']['at'][0], wood['bridge']['at'][1] - 1.6], [wood['bridge']['at'][0], wood['bridge']['at'][1] + 1.6]], 0.85)})
    out.append({'label': 'Woodland gravel path', 'base': 'gravel', 'poly': _buffer_poly(wood['path'], 0.75)})
    b = cove['beach']
    if len(b) > 1:
        out.append({'label': 'Cove sand and shingle', 'base': 'gravel', 'poly': [[s[0], s[1]] for s in b] + [[s[0], s[2] - 1.0] for s in b[::-1]]})
    d = cove['deck']
    c, s_ = math.cos(d['yaw']), math.sin(d['yaw'])
    hu, hv = d['half']
    out.append({'label': 'Beach deck teak', 'base': 'wood_deck', 'poly': [[round(d['center'][0] + u * c - v * s_, 2), round(d['center'][1] + u * s_ + v * c, 2)]
                                                                         for u, v in ((-hu, -hv), (hu, -hv), (hu, hv + d['out']), (-hu, hv + d['out']))]})
    return out


def _presets(prom: dict[str, Any], borgo: dict[str, Any]) -> list[dict[str, Any]]:
    def shot(pid, label, grade, eye, target, fov=46):
        return {'id': pid, 'label': label, 'grade': grade, 'rain': False, 'eye': [round(v, 2) for v in eye],
                'target': [round(v, 2) for v in target], 'fov': fov}
    club = next(f for f in prom['features'] if f['kind'] == 'boatClub')['quay']
    bx, by = borgo['center']
    z = borgo['floorZ']
    return [
        shot('dream_promenade_golden', 'Lakeview Promenade · Golden Hour', 'golden', (100.5, -125.4, 1.75), (40.0, -122.0, 1.2), 52),
        shot('dream_promenade_boat_club', 'Sereno Boat Club from the Water', 'day', (club[0] + 6.0, club[1] + 21.0, 3.2), (club[0] - 2.0, club[1] - 3.0, 1.0), 48),
        shot('dream_promenade_dusk', 'Lakeview Promenade · Lamps at Dusk', 'dusk', (30.5, -126.6, 1.8), (92.0, -124.5, 1.4), 50),
        # down the lane axis: the fountain, the broad stair and the upper lane, with the plane tree framing the left edge
        shot('dream_borgo_piazza', 'Borgo Sereno · Fountain Piazza', 'day', (bx - 0.9, by + 9.4, z + 1.9), (bx + 1.2, by - 6.5, z + 2.5), 56),
        shot('dream_borgo_dusk', 'Borgo Sereno · Dusk', 'dusk', (bx + 1.4, by + 10.2, z + 2.2), (bx - 4.6, by - 7.0, z + 2.6), 54),
    ]


def _presets2(thun, grove, wood, cove) -> list[dict[str, Any]]:
    def shot(pid, label, grade, eye, target, fov=50):
        return {'id': pid, 'label': label, 'grade': grade, 'rain': False, 'eye': [round(v, 2) for v in eye],
                'target': [round(v, 2) for v in target], 'fov': fov}
    tc = thun['theatre']['center']
    pond = grove['pond']['center']
    br = wood['bridge']['at']
    dk = cove['deck']['center']
    return [
        shot('dream_thun_garden_golden', 'Thun Garden Terrace · Pergola Walk', 'golden', (-181.4, -5.6, 1.85), (-182.0, 20.0, 1.7), 60),
        shot('dream_thun_theatre', 'Thun Garden · Lawn Theatre', 'day', (-188.9, 31.4, 2.7), (tc[0] + 2.0, tc[1] - 2.0, 0.2), 56),
        shot('dream_kadamba_approach', 'Kadamba Grove · Approach to the Torana', 'golden', (134.2, 59.4, 1.75), (146.0, 87.0, 3.6), 52),
        shot('dream_lotus_pond', 'Kadamba Grove · Lotus Pond', 'day', (pond[0] - 8.2, pond[1] + 4.6, 2.4), (pond[0] + 2.0, pond[1] - 1.0, 0.2), 54),
        shot('dream_woodland_boardwalk', 'Birchwood Meadow · Boardwalk', 'day', (-44.2, 93.6, 2.4), (-29.0, 96.0, 1.8), 54),
        shot('dream_woodland_bridge', 'Birchwood Meadow · Footbridge', 'golden', (br[0] - 5.0, br[1] - 5.6, 2.2), (br[0], br[1] + 0.6, 1.4), 52),
        shot('dream_cove_beach', 'Spiaggia di Cristallo · Cove Beach', 'golden', (108.6, -24.4, 2.1), (dk[0] - 3.0, dk[1] + 2.0, 0.2), 52),
        shot('dream_cove_deck', 'Spiaggia di Cristallo · Sun Deck', 'day', (dk[0] - 7.6, dk[1] + 4.2, 2.3), (dk[0] + 1.0, dk[1] - 1.6, 0.4), 54),
    ]


def build_townscape(spec: dict[str, Any]) -> dict[str, Any]:
    """Townscape spec (``spec['dream']['townscape']``); also adds its clear zones, presets and fast-travel pins."""
    prom = _promenade(spec)
    borgo = _borgo()
    # Keep wild grass and forest off the paving: one oriented zone per ~9 m of walk, one over the borgo.
    for seg in prom['segments']:
        st = seg['stations']
        for i in range(0, len(st) - 1, 6):
            j = min(len(st) - 1, i + 6)
            a, b = st[i], st[j]
            mx, my = (a[0] + a[2] + b[0] + b[2]) / 4, (a[1] + a[3] + b[1] + b[3]) / 4
            yaw = math.atan2(b[1] - a[1], b[0] - a[0])
            half_len = math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + 0.3
            half_w = max(math.hypot(a[2] - a[0], a[3] - a[1]), math.hypot(b[2] - b[0], b[3] - b[1])) / 2
            spec['clearZones'].append({'id': f'town-{seg["id"]}-{i // 6}', 'cx': round(mx, 3), 'cy': round(my, 3),
                                       'hx': round(half_len, 3), 'hy': round(half_w, 3), 'yaw': round(yaw, 5)})
    bx, by = borgo['center']
    # houses + piazza (v -14.6..6.6; the campanile's framing cypress at v 7.4 stays), and the lane to the promenade
    spec['clearZones'].append({'id': 'town-borgo', 'cx': bx + 0.1, 'cy': by - 4.0, 'hx': 13.5, 'hy': 10.6, 'yaw': 0.0})
    spec['clearZones'].append({'id': 'town-borgo-lane', 'cx': bx, 'cy': by + 10.9, 'hx': 2.4, 'hy': 4.7, 'yaw': 0.0})
    thun, grove, wood, cove, market = _thun(spec), _grove(spec), _woodland(spec), _cove(spec), _market(spec)
    zone = lambda zid, cx, cy, hx, hy, yaw=0.0: spec['clearZones'].append(
        {'id': zid, 'cx': round(cx, 3), 'cy': round(cy, 3), 'hx': round(hx, 3), 'hy': round(hy, 3), 'yaw': round(yaw, 5)})
    # Only the built parts keep the wild grass and forest away: the lawns and the meadow stay grassy.
    y0, y1 = thun['y']
    zone('town-thun-terrace', (thun['lawnX'] + thun['innerX']) / 2, (y0 + y1) / 2, (thun['innerX'] - thun['lawnX']) / 2 + 0.3, (y1 - y0) / 2 + 1.5)
    zone('town-thun-edge', thun['edgeX'] + 0.6, (y0 + y1) / 2 - 3.0, 0.9, (y1 - y0) / 2 + 9.0)
    tc = thun['theatre']['center']
    zone('town-thun-theatre', tc[0] + 1.6, tc[1], 2.9, 4.5)
    rc = thun['reading']['center']
    zone('town-thun-reading', rc[0], rc[1], thun['reading']['r'] + 0.6, thun['reading']['r'] + 0.6)
    pc = grove['pond']['center']
    zone('town-grove-pond', pc[0], pc[1], grove['pond']['r'][0] + 1.4, grove['pond']['r'][1] + 1.4, grove['pond']['yaw'])
    for c in grove['chabutras']:
        zone(f'town-grove-{c["id"]}', c['pos'][0], c['pos'][1], c['half'] + 1.6, c['half'] + 1.6, c.get('yaw', 0.0))
    for k, path in enumerate(grove['slabPaths']):
        for a, b in zip(path[:-1], path[1:]):
            zone(f'town-grove-path-{k}-{path.index(a)}', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + 0.4, 1.0,
                 math.atan2(b[1] - a[1], b[0] - a[0]))
    for k, (a, b) in enumerate(zip(wood['boardwalk'][:-1], wood['boardwalk'][1:])):
        zone(f'town-wood-boardwalk-{k}', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + 0.5, 1.2, math.atan2(b[1] - a[1], b[0] - a[0]))
    for k, (a, b) in enumerate(zip(wood['path'][:-1], wood['path'][1:])):
        zone(f'town-wood-path-{k}', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + 0.4, 1.1, math.atan2(b[1] - a[1], b[0] - a[0]))
    for k, (a, b) in enumerate(zip(wood['rill'][:-1], wood['rill'][1:])):
        zone(f'town-wood-rill-{k}', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + 0.6, 1.1, math.atan2(b[1] - a[1], b[0] - a[0]))
    zone('town-wood-picnic', -28.9, 82.6, 4.4, 5.2)
    zone('town-wood-deck', wood['deck']['center'][0], wood['deck']['center'][1], 2.6, 2.6)
    zone('town-wood-pool', wood['pool']['center'][0], wood['pool']['center'][1], 2.6, 2.6)
    bst = cove['beach']
    if bst:
        zone('town-cove-beach', (bst[0][0] + bst[-1][0]) / 2, (min(s[2] for s in bst) + max(s[1] for s in bst)) / 2,
             (bst[-1][0] - bst[0][0]) / 2 + 0.5, (max(s[1] for s in bst) - min(s[2] for s in bst)) / 2 + 0.5)
    zone('town-cove-deck', cove['deck']['center'][0], cove['deck']['center'][1], cove['deck']['half'][0] + 1.0, cove['deck']['half'][1] + 2.0, cove['deck']['yaw'])
    surfaces = _surfaces(prom, borgo, thun, grove, wood, cove)
    presets = _presets(prom, borgo) + _presets2(thun, grove, wood, cove)
    spec['presets'].extend(presets)
    club = next(f for f in prom['features'] if f['kind'] == 'boatClub')
    fast = [
        {'id': 'ft-promenade', 'label': 'Lakeview Promenade · Sereno Boat Club',
         'pos': [round(club['quay'][0] + 2.6 - club['out'][0] * 2.6, 2), round(club['quay'][1] - club['out'][1] * 2.6, 2)], 'yaw': round(math.pi / 2, 4)},
        {'id': 'ft-borgo', 'label': 'Borgo Sereno · Village Square', 'pos': [bx, round(by + 11.0, 2)], 'yaw': round(math.pi, 4)},
        {'id': 'ft-thun-garden', 'label': 'Thun Lakeside Garden Terrace', 'pos': [-186.6, -2.6], 'yaw': 0.0},
        {'id': 'ft-kadamba-grove', 'label': 'Kadamba Grove Approach', 'pos': [134.6, 61.6], 'yaw': -0.41},
        {'id': 'ft-birchwood', 'label': 'Birchwood Meadow Park', 'pos': [-35.0, 76.8], 'yaw': 0.0},
        {'id': 'ft-cove', 'label': 'Spiaggia di Cristallo · Cove Beach', 'pos': [109.8, -23.9], 'yaw': -1.86},
    ]
    return {
        'promenade': prom, 'borgo': borgo, 'thunGarden': thun, 'grove': grove, 'woodland': wood, 'cove': cove, 'market': market,
        'surfaces': surfaces, 'presetIds': [p['id'] for p in presets], 'fastTravel': fast,
        'palette': {'whitewash': '#f3f0e9', 'ochre': '#d9a865', 'rose': '#e2b4a0', 'yellow': '#e9cf8a', 'vintageBlue': '#5b7c99',
                    'monsoonBlue': '#3e5f78', 'peacockBlue': '#1f6f78', 'sage': '#8a9a78', 'terracotta': '#b4643c'},
        'style': {'arches': 'round', 'roofs': ['flat', 'low-pitched clay tile', 'flat stone slab'],
                  'inspiration': ['Bhopal Upper Lake', 'Cyclades', 'Roman borgo', 'Italian lakes', 'Braj groves', 'Alpine meadows']},
    }


__all__ = ['PROMENADE_ID', 'BORGO_ID', 'THUN_ID', 'GROVE_ID', 'WOODLAND_ID', 'COVE_ID', 'MARKET_ID', 'build_townscape']
