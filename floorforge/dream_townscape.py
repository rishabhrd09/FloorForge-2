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
    ('cafe-walk', 'Café Walk', -93.0, -57.4),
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


def _promenade(spec: dict[str, Any]) -> dict[str, Any]:
    prom = next(p for p in spec['paths'] if p['id'] == 'south-promenade')
    line = LineString(prom['points'])
    lake = Polygon(spec['lake']['polygon'])
    kerb = prom['width'] / 2 + 0.24                       # the red promenade is drawn a little wider than its width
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
        shot('dream_borgo_piazza', 'Borgo Sereno · Fountain Piazza', 'day', (bx - 5.7, by + 7.8, z + 2.0), (bx + 4.0, by - 5.5, z + 2.6), 58),
        shot('dream_borgo_dusk', 'Borgo Sereno · Dusk', 'dusk', (bx + 1.4, by + 10.2, z + 2.2), (bx - 4.6, by - 7.0, z + 2.6), 54),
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
    presets = _presets(prom, borgo)
    spec['presets'].extend(presets)
    club = next(f for f in prom['features'] if f['kind'] == 'boatClub')
    fast = [
        {'id': 'ft-promenade', 'label': 'Lakeview Promenade · Sereno Boat Club',
         'pos': [round(club['quay'][0] + 2.6 - club['out'][0] * 2.6, 2), round(club['quay'][1] - club['out'][1] * 2.6, 2)], 'yaw': round(math.pi / 2, 4)},
        {'id': 'ft-borgo', 'label': 'Borgo Sereno · Village Square', 'pos': [bx, round(by + 11.0, 2)], 'yaw': round(math.pi, 4)},
    ]
    return {
        'promenade': prom, 'borgo': borgo, 'presetIds': [p['id'] for p in presets], 'fastTravel': fast,
        'palette': {'whitewash': '#f3f0e9', 'ochre': '#d9a865', 'rose': '#e2b4a0', 'yellow': '#e9cf8a', 'vintageBlue': '#5b7c99',
                    'monsoonBlue': '#3e5f78', 'peacockBlue': '#1f6f78', 'sage': '#8a9a78', 'terracotta': '#b4643c'},
        'style': {'arches': 'round', 'roofs': ['flat', 'low-pitched clay tile'], 'inspiration': ['Bhopal Upper Lake', 'Cyclades', 'Roman borgo', 'Italian lakes']},
    }


__all__ = ['PROMENADE_ID', 'BORGO_ID', 'build_townscape']
