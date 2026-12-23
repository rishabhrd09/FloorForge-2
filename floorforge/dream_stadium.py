"""Dream Lake City: Himshikhar Cricket Ground, an open hill-country cricket ground (spec data for the viewer).

Drawn by ``web/viewer/src/dream-city/stadium.js``. The ground sits in the snow-field north of the Sakura tramway, the only
open land in the valley large enough for a real outfield: a level oval cut into the foot of the northern slope, so the
natural hillside becomes a steep grass bank on the north side and the whole ground opens south over the tram, the city
and Lago Sereno to the snow peaks of Monte Aurora, Eiger and Monch.

  * Basin Reserve (Wellington) cues: a white picket fence round the oval, a wide mown grass embankment for sitting, a
    small heritage pavilion with a gabled roof, verandah, balcony and clock, a traditional manual scoreboard on the bank
    and old trees on the rim; open to the sky on most sides.
  * HPCA Dharamshala cues: the snow range behind the ground, modest open tiered stands with bright seats under pitched
    red hill roofs, four slim floodlight masts and plain pennants.
  * Turf: straight mown stripes along the pitch line (with a faint cross-cut), a 30-yard circle of painted dashes, a pitch square of seven strips with the straw
    coloured, rolled match strip in the middle and correct creases (22 yards = 20.12 m between the stump lines, pitch
    3.05 m wide), three stumps with bails at each end, boundary rope with plain white foam wedges, wheeled sight
    screens at both ends, a heavy roller, rolled covers, practice nets and a groundsman's shed.

No players, spectators, umpires or game: architecture, turf and fixed equipment only. Straight lintels, gables and
pitched roofs only (no domes, arches or minarets). Plan metres: x east, y north, z up; the pitch runs east-west.
"""
from __future__ import annotations

import math
from typing import Any

STADIUM_ID = 'himshikhar-cricket-ground'
STADIUM_NAME = 'Himshikhar Cricket Ground'

CENTER = (-20.0, 190.0)          # middle of the pitch (the tram runs along y ~121.5 south of the ground)
FIELD_Z = 1.6                    # levelled outfield (the tram bench is at 1.45..1.5, so the south edge barely changes)
RX, RY = 64.0, 48.0              # boundary rope semi-axes: 128 m east-west x 96 m north-south
FENCE_OFF = 3.3                  # picket fence this far outside the rope
BERM_W = 10.0                    # grass embankment width outside the fence
PITCH_LEN = 20.12                # 22 yards between the stump lines
PITCH_W = 3.05                   # 10 feet
STRIP_N = 7                      # strips in the square (the middle one is the match pitch)
SQUARE_LEN = 30.0
CIRCLE_R = 27.43                 # 30 yards from the middle stumps
STUMP_H = 0.711                  # 28 inches
STUMPS_W = 0.2286                # 9 inches across the three stumps
POPPING = 1.22                   # popping crease 4 ft in front of the bowling crease
RETURN_HALF = 1.32               # return creases 4 ft 4 in either side of the middle stump
BOWLING_HALF = 1.32              # the bowling crease is 8 ft 8 in long
POPPING_HALF = 1.83              # popping crease marked at least 6 ft either side of the middle stump
RETURN_BACK = 2.44               # return creases run 8 ft behind the popping crease


def _ellipse_pt(cx: float, cy: float, rx: float, ry: float, a: float) -> tuple[float, float]:
    return cx + rx * math.cos(a), cy + ry * math.sin(a)


def _ellipse_poly(cx: float, cy: float, rx: float, ry: float, n: int = 72) -> list[list[float]]:
    return [[round(x, 2), round(y, 2)] for x, y in (_ellipse_pt(cx, cy, rx, ry, 2 * math.pi * i / n) for i in range(n))]


def _rect(cx: float, cy: float, hx: float, hy: float, yaw: float = 0.0) -> list[list[float]]:
    c, s = math.cos(yaw), math.sin(yaw)
    return [[round(cx + u * c - v * s, 2), round(cy + u * s + v * c, 2)] for u, v in ((-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy))]


def _stand(sid: str, name: str, deg: float, half_deg: float, rows: int, seats: list[str], roof: bool) -> dict[str, Any]:
    """A tiered stand following the fence ellipse between deg +- half_deg (angle about the centre, CCW from east)."""
    return {'id': sid, 'name': name, 'deg': deg, 'halfDeg': half_deg, 'rows': rows, 'rowDepth': 0.82, 'rowRise': 0.4,
            'front': 1.4, 'seatColours': seats, 'roof': roof}


def build_stadium(spec: dict[str, Any]) -> dict[str, Any]:
    """Stadium spec (``spec['dream']['stadium']``); also adds its terrain pads, clear and snow-free zones and presets."""
    cx, cy = CENTER
    z = FIELD_Z
    fx, fy = RX + FENCE_OFF, RY + FENCE_OFF
    south = cy - fy                                  # south fence line (y)
    # Heritage pavilion: centred on the south side, facing north across the ground (yaw pi: its front faces +y).
    pav_depth, pav_w = 11.4, 28.0
    pav_front = south - 1.4                          # verandah edge, a step back from the fence
    pavilion = {
        'name': 'Pavilion', 'center': [cx, round(pav_front - pav_depth / 2, 2)], 'yaw': math.pi, 'size': [pav_w, pav_depth],
        'floorZ': round(z + 0.72, 2), 'storeyH': 3.9, 'verandahDepth': 3.2, 'balcony': True, 'gable': {'width': 9.0, 'clock': True},
        'roof': 'pitched clay tile', 'nameBoard': STADIUM_NAME,
    }
    stands = [
        _stand('stand-dhauladhar', 'Dhauladhar Stand', 236.0, 16.0, 9, ['#c8312b', '#e7b81f', '#1f6fb2', '#2e8b57'], True),
        _stand('stand-kangra', 'Kangra Stand', 304.0, 16.0, 9, ['#1f6fb2', '#e7b81f', '#c8312b', '#2e8b57'], True),
        _stand('stand-deodar', 'Deodar Terrace', 196.0, 10.0, 6, ['#e7b81f', '#c8312b'], False),
        _stand('stand-chinar', 'Chinar Terrace', 344.0, 10.0, 6, ['#e7b81f', '#1f6fb2'], False),
    ]
    # The manual scoreboard stands at the foot of the north bank, facing the pavilion.
    sb_a = math.radians(74.0)
    sbx, sby = _ellipse_pt(cx, cy, fx + 1.6, fy + 1.6, sb_a)
    scoreboard = {'pos': [round(sbx, 2), round(sby, 2)], 'yaw': 0.0, 'width': 9.6, 'height': 5.2, 'name': 'Scoreboard'}
    masts = []
    for k, deg in enumerate((32.0, 148.0, 213.0, 327.0)):
        mx, my = _ellipse_pt(cx, cy, fx + 9.5, fy + 9.5, math.radians(deg))
        masts.append({'id': f'mast-{k}', 'pos': [round(mx, 2), round(my, 2)], 'height': 34.0})
    screens = [{'end': 'west', 'pos': [round(cx - RX - 1.9, 2), cy], 'width': 15.0, 'height': 5.4},
               {'end': 'east', 'pos': [round(cx + RX + 1.9, 2), cy], 'width': 15.0, 'height': 5.4}]
    nets = {'center': [cx + 61.0, cy + 42.0], 'lanes': 3, 'laneW': 3.6, 'length': 22.0, 'height': 3.6, 'yaw': 0.0, 'name': 'Practice nets'}
    shed = {'center': [cx - 61.0, cy + 43.0], 'size': [8.0, 5.0], 'yaw': 0.0, 'name': "Groundsman's shed"}
    roller = {'pos': [cx - 54.0, cy + 39.0], 'yaw': 0.35}
    covers = {'pos': [cx - 52.0, cy + 45.0], 'yaw': 0.0, 'rolls': 2, 'length': 7.0}
    trees = []
    for k in range(30):
        a = math.radians(-58.0 + k * (296.0 / 29))
        deg = math.degrees(a) % 360
        if 62.0 < deg < 98.0 or 24.0 < deg < 52.0 or 122.0 < deg < 146.0:   # scoreboard, golden-hour sightline, nets, shed and roller stay clear
            continue
        r_off = BERM_W + 2.5 + (k * 37 % 5) * 0.9
        x, y = _ellipse_pt(cx, cy, fx + r_off, fy + r_off, a)
        kind = 'deodar' if (k % 3) else 'oak'
        trees.append({'kind': kind, 'at': [round(x, 2), round(y, 2)], 'scale': round(0.85 + (k * 53 % 7) * 0.05, 2)})

    stadium = {
        'id': STADIUM_ID, 'name': STADIUM_NAME,
        'subtitle': 'An open hill-country cricket ground under the snow peaks: picket fence, grass bank, heritage pavilion and floodlights',
        'center': [cx, cy], 'fieldZ': z, 'yaw': 0.0,
        'boundary': {'rx': RX, 'ry': RY, 'fenceOffset': FENCE_OFF, 'fenceHeight': 0.95, 'bermWidth': BERM_W, 'bermHeight': 1.35,
                     'gates': [90.0, 252.0, 270.0, 288.0, 160.0, 20.0]},
        'pitch': {'length': PITCH_LEN, 'width': PITCH_W, 'strips': STRIP_N, 'squareLength': SQUARE_LEN, 'stumpH': STUMP_H,
                  'stumpsWidth': STUMPS_W, 'popping': POPPING, 'poppingHalf': POPPING_HALF, 'bowlingHalf': BOWLING_HALF,
                  'returnHalf': RETURN_HALF, 'returnBack': RETURN_BACK},
        'innerCircle': {'radius': CIRCLE_R, 'dash': 0.7, 'gap': 1.5},
        'mowing': {'pattern': 'stripes-crosscut', 'stripe': 6.4, 'angleDeg': 0.0},
        'pavilion': pavilion, 'stands': stands, 'scoreboard': scoreboard, 'masts': masts, 'sightScreens': screens,
        'nets': nets, 'shed': shed, 'roller': roller, 'covers': covers, 'trees': trees,
        'flags': ['#c8312b', '#f2f1ec', '#1f6fb2', '#e7b81f', '#2e8b57'],
        'inspiration': ['Basin Reserve, Wellington', 'HPCA Stadium, Dharamshala'],
        'style': {'roofs': ['pitched clay tile', 'gable'], 'openings': 'straight lintel', 'domes': False, 'arches': False},
        'cast': [],   # deliberately empty: the ground is shown without players, umpires or spectators
    }

    # ---- terrain: the field is levelled in two pads; the north pad's long feather is the natural hill bank ----------------
    pads = spec.setdefault('terrainPads', [])
    hx = fx + 6.0
    s_y0, n_y1 = south - 5.0, cy + fy + 2.0
    pads.append({'id': 'pad-stadium-south', 'cx': cx, 'cy': round((s_y0 + cy + 10.0) / 2, 3), 'hx': hx, 'hy': round((cy + 10.0 - s_y0) / 2, 3),
                 'yaw': 0.0, 'z': z, 'feather': 4.0})
    pads.append({'id': 'pad-stadium-north', 'cx': cx, 'cy': round((cy - 10.0 + n_y1) / 2, 3), 'hx': hx, 'hy': round((n_y1 - cy + 10.0) / 2, 3),
                 'yaw': 0.0, 'z': z, 'feather': 19.0})
    # pads apply in order: the south pad must win over the north pad's long feather in the south half
    pads.append(pads.pop(-2))
    spec.setdefault('clearZones', []).append({'id': 'stadium', 'cx': cx, 'cy': round(cy - 1.0, 3), 'hx': round(fx + BERM_W + 6.0, 3),
                                              'hy': round(fy + 9.0, 3), 'yaw': 0.0})
    spec.setdefault('snowFreeZones', []).append({'id': 'stadium', 'cx': cx, 'cy': cy, 'hx': round(fx + 16.0, 3), 'hy': round(fy + 20.0, 3),
                                                 'r': 22.0, 'yaw': 0.0, 'feather': 14.0, 'noiseL': 18.0, 'noiseS': 7.0})

    # ---- HUD surfaces (first match wins: most specific first) ----------------------------------------------------------
    sq_half = STRIP_N * PITCH_W / 2
    pz = pavilion['center']
    surfaces = [
        {'label': 'Rolled cricket pitch', 'base': 'gravel', 'poly': _rect(cx, cy, PITCH_LEN / 2 + POPPING + 0.3, PITCH_W / 2)},
        {'label': 'Pitch square', 'base': 'grass', 'poly': _rect(cx, cy, SQUARE_LEN / 2, sq_half)},
        {'label': 'Pavilion verandah', 'base': 'wood_deck', 'poly': _rect(pz[0], pav_front - pavilion['verandahDepth'] / 2, pav_w / 2, pavilion['verandahDepth'] / 2)},
        {'label': 'Practice net turf', 'base': 'grass', 'poly': _rect(nets['center'][0], nets['center'][1], nets['length'] / 2 + 1.0, nets['lanes'] * nets['laneW'] / 2 + 0.4)},
    ]
    for st in stands:
        a0, a1 = math.radians(st['deg'] - st['halfDeg']), math.radians(st['deg'] + st['halfDeg'])
        r0, r1 = st['front'], st['front'] + st['rows'] * st['rowDepth'] + 0.6
        ring = [_ellipse_pt(cx, cy, fx + r0, fy + r0, a0 + (a1 - a0) * i / 8) for i in range(9)]
        ring += [_ellipse_pt(cx, cy, fx + r1, fy + r1, a1 - (a1 - a0) * i / 8) for i in range(9)]
        surfaces.append({'label': f"{st['name']} steps", 'base': 'stone', 'poly': [[round(x, 2), round(y, 2)] for x, y in ring]})
    surfaces.append({'label': 'Cricket outfield turf', 'base': 'grass', 'poly': _ellipse_poly(cx, cy, fx, fy)})
    surfaces.append({'label': 'Grass embankment', 'base': 'grass', 'poly': _ellipse_poly(cx, cy, fx + BERM_W + 2.0, fy + BERM_W + 2.0)})
    stadium['surfaces'] = surfaces

    # ---- cameras ----------------------------------------------------------------------------------------------------------
    def shot(pid, label, grade, eye, target, fov=50):
        return {'id': pid, 'label': label, 'grade': grade, 'rain': False, 'eye': [round(v, 2) for v in eye],
                'target': [round(v, 2) for v in target], 'fov': fov}
    stump_x = cx + PITCH_LEN / 2
    presets = [
        shot('dream_stadium_golden', 'Himshikhar Cricket Ground · Golden Hour', 'golden', (cx + 2.0, cy + fy + 16.7, 16.0), (cx - 10.0, cy - 70.0, 7.0), 58),
        shot('dream_stadium_embankment', 'Himshikhar · From the Grass Bank', 'day', (cx + (fx + 5.5) * math.cos(math.radians(34.0)), cy + (fy + 5.5) * math.sin(math.radians(34.0)), z + 3.4), (cx - 30.0, cy - 14.0, z + 1.0), 56),
        shot('dream_stadium_pitch', 'Himshikhar · Pitch and Stumps', 'day', (stump_x + 4.2, cy + 2.4, z + 1.05), (stump_x - 1.0, cy - 0.2, z + 0.2), 44),
        shot('dream_stadium_pavilion', 'Himshikhar · The Pavilion', 'golden', (cx + 9.0, pav_front + 24.0, z + 2.4), (cx, pz[1], z + 6.0), 50),
        shot('dream_stadium_aerial', 'Himshikhar · Aerial', 'day', (cx - 70.0, cy - 128.0, 92.0), (cx, cy + 6.0, z), 46),
        shot('dream_stadium_floodlights', 'Himshikhar · Floodlights at Dusk', 'dusk', (cx + 30.0, cy + 40.0, z + 8.0), (cx - 25.0, cy - 40.0, z + 6.0), 58),
    ]
    spec.setdefault('presets', []).extend(presets)
    stadium['presetIds'] = [p['id'] for p in presets]
    stadium['fastTravel'] = [{'id': 'ft-stadium', 'label': f'{STADIUM_NAME} · Pavilion Gate', 'pos': [round(cx + 7.0, 2), round(south + 4.0, 2)], 'yaw': 0.0}]
    return stadium


def stadium_footprint(stadium: dict[str, Any]):
    """Shapely footprint of everything the ground occupies (oval + embankment, pavilion, stands, nets, shed, masts)."""
    from shapely.geometry import Point, Polygon
    from shapely.ops import unary_union
    cx, cy = stadium['center']
    b = stadium['boundary']
    fx, fy = b['rx'] + b['fenceOffset'], b['ry'] + b['fenceOffset']
    parts = [Polygon(_ellipse_poly(cx, cy, fx + b['bermWidth'], fy + b['bermWidth'], 96))]
    pv = stadium['pavilion']
    parts.append(Polygon(_rect(pv['center'][0], pv['center'][1], pv['size'][0] / 2, pv['size'][1] / 2)))
    n = stadium['nets']
    parts.append(Polygon(_rect(n['center'][0], n['center'][1], n['length'] / 2 + 1.0, n['lanes'] * n['laneW'] / 2 + 0.5)))
    s = stadium['shed']
    parts.append(Polygon(_rect(s['center'][0], s['center'][1], s['size'][0] / 2, s['size'][1] / 2)))
    parts += [Point(m['pos']).buffer(2.0) for m in stadium['masts']]
    return unary_union(parts)


__all__ = ['STADIUM_ID', 'STADIUM_NAME', 'PITCH_LEN', 'PITCH_W', 'build_stadium', 'stadium_footprint']
