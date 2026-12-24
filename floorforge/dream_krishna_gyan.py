"""Dream Lake City, north-east corner: the Krishna Gyan waterfall garden between Vrindavan Dham and Gokul, the lotus talab
and greenery of Gokul, and the living layer (people, cattle, deer, peacocks, water birds) of both.

Everything here belongs to ``spec['dream']['vrindavan']`` (keys ``sanctuary``, ``talab``, ``greenery``, ``living``); the
viewer builds it with ``web/viewer/src/dream-city/vrindavan-sanctuary.js`` and ``vrindavan-avatars.js``. Plan metres:
x east, y north, z up. ``sanctuary_footprint`` and ``check_krishna_gyan`` are the Shapely side of the contract.
"""
from __future__ import annotations

import math
import random
from typing import Any

SANCTUARY_CENTER = (190.0, 141.0)         # the middle of the plunge pool; the cliff stands to the north of it
SANCTUARY_Z = 0.42
SANCTUARY_HALF = (16.6, 20.4)             # built ground: u +-16.6, v -22.4 .. +18.4 about the pool
SANCTUARY_MID = (190.0, 139.0)
FOUNTAIN = (0.0, -13.2)
MANDAP = (-12.4, -8.2)
DAIS = (2.35, -5.75)                      # where Kishor Krishna stands with the bansuri


def _r(v: float, n: int = 3) -> float:
    return round(float(v), n)


def _at(u: float, v: float) -> list[float]:
    return [_r(SANCTUARY_CENTER[0] + u), _r(SANCTUARY_CENTER[1] + v)]


def _rect_poly(cx, cy, hx, hy, yaw=0.0):
    from shapely.geometry import Polygon
    c, s = math.cos(yaw), math.sin(yaw)
    return Polygon([(cx + u * c - v * s, cy + u * s + v * c) for u, v in ((-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy))])


def sanctuary_footprint():
    """Shapely footprint of the garden: cliff, pools, plaza, paths and the carved mandap."""
    return _rect_poly(SANCTUARY_MID[0], SANCTUARY_MID[1], *SANCTUARY_HALF)


def _sanctuary(spec: dict[str, Any]) -> dict[str, Any]:
    cx, cy = SANCTUARY_CENTER
    mx, my = SANCTUARY_MID
    hx, hy = SANCTUARY_HALF
    spec['terrainPads'].append({'id': 'pad-krishna-gyan', 'cx': mx, 'cy': my, 'hx': hx - 1.6, 'hy': hy - 1.6, 'yaw': 0.0, 'z': SANCTUARY_Z, 'feather': 6.5})
    # the plunge pool is cut into the ground; its boulders and lip are masonry
    spec['terrainPads'].append({'id': 'pad-krishna-gyan-pool', 'cx': cx, 'cy': cy + 0.6, 'hx': 5.0, 'hy': 2.6, 'yaw': 0.0, 'z': _r(SANCTUARY_Z - 2.0), 'feather': 2.0, 'carve': True})
    spec['clearZones'].append({'id': 'krishna-gyan', 'cx': mx, 'cy': my, 'hx': hx, 'hy': hy, 'yaw': 0.0})
    spec['snowFreeZones'].append({'id': 'krishna-gyan', 'cx': mx, 'cy': my, 'hx': hx + 8.0, 'hy': hy + 5.0, 'r': 16.0, 'yaw': 0.0,
                                  'feather': 11.0, 'noiseL': 18.0, 'noiseS': 7.0})
    # stone paths: from Vrindavan's kadamba grove up to the plaza, and from the plaza across to Gokul's lane
    for pid, pts in (('krishna-gyan-marg', [[182.4, 112.6], [185.6, 114.8], [188.6, 116.8], [190.0, 118.9]]),
                     ('krishna-gyan-gokul-marg', [[206.2, 125.2], [209.4, 121.6], [211.6, 115.4], [213.0, 108.6], [214.4, 103.6]])):
        spec['paths'].append({'id': pid, 'tier': 3, 'surface': 'flagstone', 'width': 2.2, 'activa': False, 'dream': True, 'points': pts})
    return {
        'id': 'krishna-gyan', 'name': 'Krishna Gyan · Jharna & Lotus Fountain Garden', 'center': [cx, cy], 'z': SANCTUARY_Z, 'yaw': 0.0,
        'bounds': [_r(mx - hx), _r(my - hy), _r(mx + hx), _r(my + hy)],
        'fountain': {'local': list(FOUNTAIN), 'pos': _at(*FOUNTAIN)}, 'mandap': {'local': list(MANDAP), 'pos': _at(*MANDAP)},
        'dais': {'local': list(DAIS), 'pos': _at(*DAIS), 'h': 0.26},
        'falls': 5, 'tiers': 3, 'features': ['mossy sandstone cliff', 'three-leap jharna', 'lotus plunge pool', 'tiered marble lotus fountain',
                                             'four small lotus fountains', 'carved mandap', 'stepping stones', 'kadamba, banyan, parijat, champa and banana'],
    }


def _talab(spec: dict[str, Any], gokul: dict[str, Any]) -> dict[str, Any]:
    p = gokul['pond']
    cx, cy = p['center']
    p['dressed'] = True                                   # its water, steps and lotuses are built by the sanctuary module
    pad = next(q for q in spec['terrainPads'] if q['id'] == 'pad-gokul-pond')
    # three crossed basins follow the oval, so the stone steps lie over cut ground everywhere
    pad.update({'hx': _r(p['rx'] - 0.5), 'hy': _r(p['ry'] * 0.42), 'z': _r(p['bedZ'] - 0.15), 'feather': 1.3})
    for sfx, kx, ky in (('b', 0.72, 0.74), ('c', 0.4, 0.92)):
        spec['terrainPads'].append({**pad, 'id': f'pad-gokul-pond-{sfx}', 'hx': _r(p['rx'] * kx), 'hy': _r(p['ry'] * ky - (0.0 if sfx == 'b' else 0.1))})
    return {'id': 'gokul-talab', 'name': 'Kamal Talab · Lotus Pond of Gokul', 'center': [cx, cy], 'z': gokul['z'], 'rx': p['rx'], 'ry': p['ry'],
            'waterZ': p['waterZ'], 'bedZ': p['bedZ'], 'lotus': 30, 'steps': 3, 'rim': 1.75}


def _keepouts(gokul: dict[str, Any]) -> list[Any]:
    """Shapely keep-out shapes for planting in Gokul: everything built, its paths, the views and the children's games."""
    from shapely.geometry import LineString, Point

    from floorforge.dream_gokul import gokul_footprint
    out = [gokul_footprint(gokul).buffer(0.9), LineString(gokul['lane']['points']).buffer(3.0), LineString(gokul['ghat']['path']).buffer(2.0)]
    for h in gokul['huts']:
        c, s = math.cos(h['yaw']), math.sin(h['yaw'])
        front = (h['center'][0] + s * h['size'][1], h['center'][1] - c * h['size'][1])
        lane = LineString(gokul['lane']['points'])
        out.append(LineString([front, lane.interpolate(lane.project(Point(front))).coords[0]]).buffer(1.3))
        if h.get('garden'):
            (gx0, gy0), (gx1, gy1) = h['garden']
            out.append(_rect_poly((gx0 + gx1) / 2, (gy0 + gy1) / 2, abs(gx1 - gx0) / 2 + 0.6, abs(gy1 - gy0) / 2 + 0.6))
    p = gokul['pond']
    out.append(_rect_poly(*p['center'], p['rx'] + 2.6, p['ry'] + 2.6))
    out += [Point(q).buffer(2.2) for q in gokul['potter']['pots'] + [gokul['potter']['wheel']] + gokul['haystacks']]
    out.append(LineString([gokul['well']['pos'], [236.0, 107.4], [243.0, 105.0]]).buffer(1.4))
    out.append(Point(gokul['gaushala']['cart']['pos']).buffer(3.4))
    out.append(LineString([[252.0, 111.0], [252.0, 104.0]]).buffer(4.4))
    out.append(LineString([[230.0, 103.0], [256.0, 109.5]]).buffer(1.6))                   # the lane postcard's sight line
    return out


def _greenery(spec: dict[str, Any], gokul: dict[str, Any]) -> dict[str, Any]:
    from shapely.geometry import Point, box
    from shapely.ops import unary_union
    rnd = random.Random(108)
    bx0, by0, bx1, by1 = gokul['bounds']
    keep = unary_union(_keepouts(gokul))
    area = box(bx0 + 0.8, by0 + 4.5, bx1 - 1.5, by1 - 1.0)
    placed: list[tuple[float, float, float]] = []

    def spots(n: int, need: float, zone=None, gap: float = 1.0) -> list[list[float]]:
        z = zone or area
        x0, y0, x1, y1 = z.bounds
        got: list[list[float]] = []
        for _ in range(n * 160):
            if len(got) >= n:
                break
            x, y = rnd.uniform(x0, x1), rnd.uniform(y0, y1)
            if keep.intersects(Point(x, y).buffer(need)) or any(math.hypot(x - q[0], y - q[1]) < (need + q[2]) * gap for q in placed):
                continue
            placed.append((x, y, need))
            got.append([_r(x, 2), _r(y, 2)])
        return got
    plants: list[list[Any]] = []
    for sp, n, need, s0, s1 in (('neem', 7, 2.2, 0.82, 1.0), ('mango', 5, 2.3, 0.85, 1.0), ('dream_kadamba', 7, 2.0, 0.8, 0.96),
                                ('neem', 2, 1.8, 0.66, 0.8), ('bamboo_stalk', 5, 1.2, 0.8, 1.0),
                                ('shrub_flowering', 30, 0.8, 0.75, 1.1), ('flower_clump', 26, 0.55, 0.8, 1.1), ('grass_ornamental', 18, 0.5, 0.8, 1.1)):
        plants += [[sp, x, y, _r(rnd.uniform(s0, s1), 2)] for x, y in spots(n, need)]
    # the wooded foot of the mountain behind the village: tall trees shoulder to shoulder along the back edge
    row, x = random.Random(1008), bx0 + 1.4
    trees = [(p[1], p[2]) for p in plants if p[0] in ('neem', 'mango', 'dream_kadamba', 'bamboo_stalk')]
    while x < bx1 - 1.2:
        y = by1 - row.uniform(0.7, 2.4)
        if not keep.intersects(Point(x, y).buffer(1.5)) and all(math.hypot(x - a, y - b) > 1.9 for a, b in trees):
            sp = row.choice(('neem', 'mango', 'dream_kadamba', 'neem', 'mango', 'bamboo_stalk'))
            plants.append([sp, _r(x, 2), _r(y, 2), _r(row.uniform(1.02, 1.3), 2)])
            trees.append((x, y))
        x += row.uniform(1.9, 2.8)
    bananas = [[x, y, _r(rnd.uniform(0.8, 1.05), 2)] for x, y in spots(9, 1.2)]
    flowers = [[x, y, _r(rnd.uniform(0.34, 0.5), 2), i % 3] for i, (x, y) in enumerate(spots(34, 0.45))]
    # lawns for the instanced meadow: [cx, cy, hx, hy, yaw] or [cx, cy, r] keep the blades off everything built
    hold: list[list[float]] = []
    h = gokul['house']
    hold.append([h['center'][0], h['center'][1] - 1.7, h['half'][0] + 0.5, h['half'][1] + 2.2, 0.0])
    g = gokul['gaushala']
    hold.append([_r(h['center'][0] + (g['shed'][0] + g['yard'][2]) / 2), h['center'][1], _r((g['yard'][2] - g['shed'][0]) / 2 + 0.4), 12.5, 0.0])
    for t in gokul['huts']:
        hold.append([t['center'][0], t['center'][1], _r(t['size'][0] / 2 + 0.5), _r(t['size'][1] / 2 + t.get('verandah', 0.0) + 0.6), t['yaw']])
        if t.get('garden'):
            (gx0, gy0), (gx1, gy1) = t['garden']
            hold.append([_r((gx0 + gx1) / 2), _r((gy0 + gy1) / 2), _r(abs(gx1 - gx0) / 2), _r(abs(gy1 - gy0) / 2), 0.0])
    lane = gokul['lane']['points']
    for a, b in zip(lane, lane[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        hold.append([_r((a[0] + b[0]) / 2), _r((a[1] + b[1]) / 2), _r(L / 2 + 0.6), 2.3, _r(math.atan2(b[1] - a[1], b[0] - a[0]), 4)])
    hold += [[*gokul['banyan']['pos'], gokul['banyan']['platformR'] + 0.4], [*gokul['well']['pos'], 2.4], [*gokul['potter']['wheel'], 2.4],
             [*gokul['pond']['center'], gokul['pond']['rx'] + 1.9, gokul['pond']['ry'] + 1.9, 0.0], [256.0, 95.0, 1.6, 9.5, 0.0], [256.0, 89.0, 5.0, 4.0, 0.0]]
    mx, my = SANCTUARY_MID
    lawns = [
        {'box': [bx0 + 0.5, by0 + 5.0, bx1 - 1.0, by1 - 0.5], 'count': 5200, 'h': 1.1, 'keep': hold},
        {'box': [_r(mx - SANCTUARY_HALF[0]), _r(my - SANCTUARY_HALF[1]), _r(mx + SANCTUARY_HALF[0]), _r(SANCTUARY_CENTER[1] - 3.0)], 'count': 2600, 'h': 1.12, 'keep': [
            [*_at(*FOUNTAIN), 7.0], [*_at(*MANDAP), 4.0, 4.0, 0.0], [*_at(0.0, 0.4), 8.6, 5.6, 0.0], [*_at(0.0, -6.0), 1.4, 1.4, 0.0], [*_at(0.0, FOUNTAIN[1] - 8.0), 1.4, 2.0, 0.0],
            [*_at(-7.2, -8.9), 2.6, 1.2, 0.0], [*_at(11.4, -14.1), 5.4, 1.3, -0.34], [*_at(*DAIS), 1.2],
            *[[*_at(u, v), 2.1] for u, v in ((-6.9, -6.9), (6.9, -6.9), (-7.4, -16.6), (7.4, -16.6))]]},
    ]
    return {'plants': plants, 'bananas': bananas, 'flowers': flowers, 'lawns': lawns}


def nand_aangan(house: dict[str, Any]) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """The makhan hour in the courtyard of Nand Bhavan, the same in Dream Lake City and in Krishna's World.

    Returns the set (web/viewer/src/dream-city/vrindavan-aangan.js) and the four who are there: Bal Krishna and Balram
    seated on a woven mat with one clay handi on the ground between them, Sudama beside them, Yashoda Maiya at the churn.
    """
    hx, hy = house['center']
    z = house['courtZ']
    hp = lambda u, v: [_r(hx + u), _r(hy + v)]
    up = lambda u, v, h: [*hp(u, v), _r(z + h)]
    pu, pv = -2.35, -3.6                                                            # the handi
    krishna, balram, sudama = (pu + 0.305, pv + 0.29), (pu - 0.305, pv + 0.29), (pu + 1.1, pv + 0.2)      # a small arm's reach from the butter
    turn, cu, cv, arm = math.radians(12.0), -5.02, -4.62, 0.70                      # the churn, and which way she faces over it
    maiya = (cu - math.cos(turn) * arm, cv - math.sin(turn) * arm)
    stage = {
        'z': z,
        'mat': {'at': hp(-2.12, -3.5), 'size': [2.64, 1.86], 'yaw': 0.04},
        'handi': {'at': hp(pu, pv), 'r': 0.16},
        'churn': {'pot': hp(cu, cv), 'r': 0.3, 'post': hp(cu + math.cos(turn) * 0.5, cv + math.sin(turn) * 0.5), 'wrap': 0.99, 'top': 1.24, 'by': 'yashoda'},
        'row': [[*hp(-6.35, -5.2), 0.19], [*hp(-6.45, -4.6), 0.16], [*hp(-6.3, -4.05), 0.2], [*hp(-5.95, -5.55), 0.14]],
        'shikas': [hp(-5.9, -6.1), hp(-3.2, -6.1)],
    }
    handi, meet = up(pu, pv, 0.2), up(pu + 0.01, pv + 0.18, 0.36)
    face = {'krishna': up(*krishna, 0.56), 'balram': up(*balram, 0.58), 'maiya': up(*maiya, 1.42)}
    people = [
        {'id': 'bal-krishna', 'fig': 'bal-krishna', 'at': hp(*krishna), 'z': z, 'face': hp(pu, pv - 0.22), 'act': 'makhan',
         'aux': {'role': 'krishna', 'handi': handi, 'meet': meet, 'friend': face['balram'], 'mother': face['maiya']},
         'label': 'Sit with Bal Krishna', 'says': 'Bal Krishna saves a little of the fresh makhan for Balram.'},
        {'id': 'balram', 'fig': 'balram', 'at': hp(*balram), 'z': z, 'face': hp(pu + 0.2, pv - 0.22), 'act': 'makhan',
         'aux': {'role': 'balram', 'handi': handi, 'meet': meet, 'friend': face['krishna'], 'mother': face['maiya']},
         'label': 'Greet Balram', 'says': 'Balram smiles: “There is always enough makhan for everyone.”'},
        {'id': 'gwal-sudama', 'fig': 'gwal-sudama', 'at': hp(*sudama), 'z': z, 'face': hp(pu + 0.1, pv + 0.05), 'act': 'satsang',
         'aux': {'watch': [face['krishna'], face['balram'], face['krishna'], face['maiya']]},
         'label': 'Sit beside Sudama', 'says': 'Sudama is happy just to sit beside his friends.'},
        {'id': 'yashoda', 'fig': 'yashoda', 'at': hp(*maiya), 'z': z, 'yaw': _r(turn, 4), 'act': 'churn',
         'aux': {'rate': 1.45, 'pot': up(cu, cv, 0.75), 'watch': [face['krishna'], face['balram']]},
         'label': 'Greet Yashoda Maiya', 'says': 'Yashoda Maiya hums as she churns: “The butter is almost ready.”'},
    ]
    return stage, people


def _living(vr: dict[str, Any], gokul: dict[str, Any], sanctuary: dict[str, Any], talab: dict[str, Any]) -> dict[str, Any]:
    """Who lives here, where and what they do. People: see the header of vrindavan-avatars.js."""
    hx, hy = gokul['house']['center']
    fz, cz, z = gokul['house']['floorZ'], gokul['house']['courtZ'], gokul['z']
    sz = sanctuary['z']
    hp = lambda u, v: [_r(hx + u), _r(hy + v)]
    half_pi = math.pi / 2
    px, py = talab['center']

    def shore(deg: float, d: float) -> list[float]:
        """A point d metres outside the talab's waterline in the given direction."""
        a = math.radians(deg)
        rx, ry = talab['rx'], talab['ry']
        k = rx * ry / math.hypot(ry * math.cos(a), rx * math.sin(a)) * (1 + 0.05 * math.sin(3 * a)) + d
        return [_r(px + math.cos(a) * k), _r(py + math.sin(a) * k)]
    game = [shore(d, 1.22) for d in range(0, 360, 24)]
    banyan = gokul['banyan']['pos']
    wx, wy = gokul['well']['pos']
    kx, ky = _at(*DAIS)
    aangan, household = nand_aangan(gokul['house'])
    aangan['glow'] = [[*hp(-6.8, -7.6), 3.7, 5.2, '#ffb878'], [*hp(2.0, 1.0), 3.3, 2.2, '#ffd2a0']]      # (this courtyard's low sun stands behind the eaves)
    people = [
        # ---- Nand Bhavan
        *[{**p, 'storyDouble': True} if p['id'] in ('bal-krishna', 'balram') else p for p in household],
        {'id': 'nand-baba', 'fig': 'nand-baba', 'at': hp(-3.38, 7.16), 'y': cz, 'z': cz, 'yaw': _r(-half_pi, 4), 'act': 'converse', 'aux': {'seat': _r(fz - cz)},
         'label': 'Greet Nand Baba', 'says': 'Nand Baba: “Welcome to our home. Rest a while in the shade.”'},
        # ---- the lane, the well, the chaupal, the potter
        {'id': 'gopi-lalita', 'fig': 'gopi-lalita', 'route': [[wx + 2.2, wy - 1.1], [wx + 5.6, wy - 4.4], [241.0, 105.9], [248.4, 105.3], [251.3, 106.2]], 'loop': False, 'speed': 0.82,
         'carry': 'headPot', 'stops': {'0': ['idle', 7.0, [wx, wy]], '4': ['idle', 6.0, [252.0, 111.0]]}, 'label': 'Greet Lalita', 'says': 'Lalita steadies her matki: “Fresh water for Nand Bhavan.”'},
        {'id': 'gopal-hari', 'fig': 'gopal-hari', 'at': [_r(banyan[0] + 1.2), _r(banyan[1] + 4.22)], 'y': z, 'face': [banyan[0] + 1.6, banyan[1] + 9.0], 'act': 'converse', 'aux': {'seat': 0.55}},
        {'id': 'gopal-kumhar', 'fig': 'gopal-kumhar', 'at': [gokul['potter']['wheel'][0], _r(gokul['potter']['wheel'][1] + 0.56)], 'yaw': _r(-half_pi, 4), 'act': 'potter',
         'label': 'Watch the potter', 'says': 'The kumhar coaxes a matki out of the turning clay.'},
        {'id': 'gopal-govind', 'fig': 'gopal-govind', 'route': LANE_LOOP, 'loop': True, 'speed': 0.6, 'start': 0.0, 'carry': 'lathi', 'label': 'Greet Govind', 'says': 'Govind: “The herd knows the way home by itself.”'},
        # ---- the talab
        {'id': 'gwal-madhu', 'fig': 'gwal-madhu', 'at': shore(214, -0.2), 'z': _r(z - 0.5), 'face': [px, py], 'act': 'splash', 'waterZ': talab['waterZ']},
        {'id': 'gwal-subal', 'fig': 'gwal-subal', 'at': shore(232, -0.2), 'z': _r(z - 0.5), 'face': [px + 1.0, py], 'act': 'splash', 'waterZ': talab['waterZ']},
        {'id': 'braj-kanya-tulsi', 'fig': 'braj-kanya-tulsi', 'route': game, 'loop': True, 'speed': 0.78, 'start': 0.06},
        {'id': 'gwal-shridama', 'fig': 'gwal-shridama', 'route': game, 'loop': True, 'speed': 0.78, 'start': 0.0},
        {'id': 'braj-kanya-malati', 'fig': 'braj-kanya-malati', 'at': shore(196, 2.5), 'face': [px, py - 9.0], 'act': 'hop', 'label': 'Greet Malati', 'says': 'Malati is counting out the squares of her game.'},
        # ---- Krishna Gyan
        {'id': 'kishor-krishna', 'fig': 'kishor-krishna', 'at': [kx, ky], 'z': _r(sz + 0.31), 'face': _at(0.6, -14.0), 'act': 'flute', 'range': 120.0,
         'label': 'Listen to Shri Krishna', 'says': 'Shri Krishna plays the bansuri; the falls seem to keep time.'},
        {'id': 'radha', 'fig': 'radha', 'at': _at(DAIS[0] - 1.75, DAIS[1] - 0.95), 'z': sz, 'face': [_r(kx + 0.3), _r(ky - 1.4)], 'act': 'lotus',
         'label': 'Greet Radha', 'says': 'Radha listens with a lotus in her hand.'},
    ]
    gcows = gokul['gaushala']['cows']
    coat = {'white': 'tharparkar', 'fawn': 'gir', 'grey': 'sahiwal', 'red': 'girLight'}
    herd_g = []
    for i, c in enumerate(gcows):
        calf = c['pose'].startswith('calf')
        lying = 'lying' in c['pose']
        herd_g.append({'kind': 'calf' if calf else 'cow', 'coat': 'fawn' if calf else coat.get(c['coat'], 'gir'), 'horns': 'none' if calf else 'gir', 'bell': True, 'garland': i in (1, 3), 'seed': 11 + i,
                       'at': list(c['pos']), 'yaw': _r(c['yaw'] , 3), 'r': 0.0 if lying else 2.0 if calf else 1.6, 'rest': lying, 'still': lying})
    gx, gy = vr['goshala']['pos']
    gyaw = vr['goshala']['yaw']
    gp = lambda u, v: [_r(gx + u * math.cos(gyaw) - v * math.sin(gyaw)), _r(gy + u * math.sin(gyaw) + v * math.cos(gyaw))]
    herds = [
        {'id': 'gaushala', 'animals': herd_g},
        # (a group of its own: beside the children, it would keep the whole cowshed in its finest detail)
        {'id': 'aangan', 'range': 60, 'animals': [{'kind': 'calf', 'coat': 'cream', 'horns': 'none', 'bell': True, 'garland': True, 'seed': 31, 'at': hp(-4.35, -2.7), 'z': cz, 'yaw': -0.42, 'r': 0.0, 'still': True}]},
        {'id': 'lane', 'animals': [
            {'kind': 'cow', 'coat': 'gir', 'horns': 'gir', 'bell': True, 'garland': True, 'seed': 41, 'route': LANE_LOOP, 'pace': 0.6, 'start': 0.028},
            {'kind': 'cow', 'coat': 'tharparkar', 'horns': 'lyre', 'bell': True, 'seed': 42, 'route': LANE_LOOP, 'pace': 0.6, 'start': 0.056},
            {'kind': 'calf', 'coat': 'fawn', 'horns': 'none', 'bell': True, 'seed': 43, 'route': LANE_LOOP, 'pace': 0.6, 'start': 0.078}]},
        {'id': 'goshala', 'animals': [
            {'kind': 'cow', 'coat': 'sahiwal', 'horns': 'gir', 'bell': True, 'garland': True, 'seed': 51, 'at': gp(-1.3, -2.4), 'yaw': _r(0.35 + gyaw), 'r': 1.5},
            {'kind': 'cow', 'coat': 'gir', 'horns': 'gir', 'bell': True, 'seed': 52, 'at': gp(2.4, -4.0), 'yaw': _r(-2.3 + gyaw), 'r': 1.7},
            {'kind': 'cow', 'coat': 'tharparkar', 'horns': 'lyre', 'bell': True, 'seed': 53, 'at': gp(-0.2, 0.75), 'yaw': _r(1.5 + gyaw), 'r': 0.0, 'still': True},
            {'kind': 'calf', 'coat': 'fawn', 'horns': 'none', 'bell': True, 'seed': 54, 'at': gp(-3.0, -4.6), 'yaw': _r(1.0 + gyaw), 'r': 1.4},
            {'kind': 'calf', 'coat': 'cream', 'horns': 'none', 'garland': True, 'seed': 55, 'at': gp(4.4, -2.8), 'yaw': _r(-0.7 + gyaw), 'r': 0.0, 'rest': True, 'still': True}]},
        {'id': 'krishna-gyan', 'animals': [
            {'kind': 'cow', 'coat': 'kapila', 'horns': 'lyre', 'bell': True, 'garland': True, 'seed': 61, 'at': _at(4.6, -8.3), 'yaw': 2.3, 'r': 0.0, 'still': True},
            {'kind': 'calf', 'coat': 'cream', 'horns': 'none', 'garland': True, 'seed': 62, 'at': _at(5.4, -4.7), 'yaw': _r(math.pi, 3), 'r': 0.0, 'rest': True, 'still': True},
            {'kind': 'deer', 'coat': 'chital', 'horns': 'antler', 'seed': 63, 'at': _at(11.6, -17.6), 'yaw': 2.4, 'r': 1.6},
            {'kind': 'deer', 'coat': 'chital', 'horns': 'none', 'seed': 64, 'at': _at(13.4, -19.4), 'yaw': 0.4, 'r': 1.4}]},
    ]
    vp = vr['peacocks']
    flocks = [
        {'id': 'vrindavan', 'birds': [
            {'kind': 'peacock', 'seed': 1, 'at': [170.6, 108.4], 'yaw': -1.2, 'r': 2.2, 'display': True}, {'kind': 'peahen', 'seed': 2, 'at': [172.2, 107.0], 'yaw': 2.4, 'r': 1.8},
            {'kind': 'peacock', 'seed': 3, 'at': vp[2][:2], 'yaw': vp[2][2], 'r': 1.6}, {'kind': 'peacock', 'seed': 4, 'at': vp[3][:2], 'yaw': vp[3][2], 'r': 1.2}]},
        {'id': 'krishna-gyan', 'birds': [
            {'kind': 'peacock', 'seed': 5, 'at': _at(-2.9, -9.7), 'yaw': _r(-half_pi, 3), 'r': 0.8, 'display': True}, {'kind': 'peacock', 'seed': 6, 'at': _at(9.6, -11.2), 'yaw': 2.8, 'r': 1.4},
            {'kind': 'peahen', 'seed': 7, 'at': _at(-5.6, -11.4), 'yaw': 0.4, 'r': 1.2}]},
        {'id': 'gokul', 'birds': [
            {'kind': 'peacock', 'seed': 8, 'at': [236.2, 101.0], 'yaw': 2.7, 'r': 1.0, 'display': True}, {'kind': 'peahen', 'seed': 9, 'at': [238.0, 100.6], 'yaw': 2.6, 'r': 1.0},
            {'kind': 'peacock', 'seed': 10, 'at': [246.0, 140.68], 'z': gokul['house']['floorZ'] + gokul['house']['parapet'] + 0.08, 'fixed': True, 'yaw': 1.2, 'r': 0.0}]},
        {'id': 'talab', 'birds': [
            {'kind': 'swan', 'seed': 12, 'at': [_r(px + 0.8), _r(py + 0.4)], 'z': talab['waterZ'], 'fixed': True, 'loop': [3.4, 2.0]}, {'kind': 'swan', 'seed': 13, 'at': [_r(px - 0.6), _r(py + 0.2)], 'z': talab['waterZ'], 'fixed': True, 'loop': [2.9, 1.7]},
            {'kind': 'duck', 'seed': 14, 'at': [_r(px + 1.4), _r(py - 0.8)], 'z': talab['waterZ'], 'fixed': True, 'loop': [2.4, 1.3]}, {'kind': 'duck', 'seed': 15, 'at': [_r(px + 1.7), _r(py - 0.4)], 'z': talab['waterZ'], 'fixed': True, 'loop': [2.2, 1.4]}]},
    ]
    return {'defaultVisible': True, 'people': people, 'herds': herds, 'flocks': flocks, 'aangan': aangan}


# the herd's round: down one side of Gokul's lane and back up the other
LANE_LOOP = [[214.6, 101.9], [220.0, 101.3], [228.0, 102.7], [240.0, 103.4], [252.0, 103.2], [264.0, 103.7], [276.0, 104.4], [280.2, 105.6], [276.4, 106.3], [264.0, 105.5],
             [252.0, 105.1], [240.0, 105.3], [228.0, 104.6], [220.0, 103.2]]


def build_krishna_gyan(spec: dict[str, Any], vr: dict[str, Any], gokul: dict[str, Any]) -> dict[str, Any]:
    """Adds the garden, the talab, Gokul's greenery and the living layer to ``vr``; returns its presets and stops."""
    from floorforge.braj_flora import corner_flora
    s = _sanctuary(spec)
    t = _talab(spec, gokul)
    vr['sanctuary'], vr['talab'] = s, t
    vr['greenery'] = _greenery(spec, gokul)
    vr['living'] = _living(vr, gokul, s, t)
    gokul['gaushala']['living'] = True
    gokul['livingBirds'] = True
    sz, gz = s['z'], gokul['z']
    hx, hy = gokul['house']['center']
    px, py = t['center']

    def shot(pid, label, grade, eye, target, fov=50, rain=False, **extra):
        return {'id': pid, 'label': label, 'grade': grade, 'rain': rain, 'eye': [_r(v, 2) for v in eye], 'target': [_r(v, 2) for v in target], 'fov': fov, **extra}
    e, g = _at(-0.6, -20.4), _at(-0.4, 0.0)
    k0, k1 = _at(3.6, -11.4), _at(0.4, -2.0)
    presets = [
        shot('dream_krishna_gyan', 'Krishna Gyan · Jharna & Lotus Fountains', 'golden', (e[0], e[1], sz + 2.1), (g[0], g[1], sz + 2.9), 54),
        shot('dream_krishna_gyan_bansuri', 'Krishna Gyan · Bansuri by the Falls', 'day', (k0[0], k0[1], sz + 1.7), (k1[0], k1[1], sz + 1.9), 52),
        shot('dream_gokul_living_courtyard', 'Gokul · Living Courtyard of Nand Bhavan', 'day', (hx - 1.7, hy - 6.25, gz + 1.55), (hx - 3.45, hy - 3.3, gz + 0.75), 67, hour=12.0),      # (later in the day the eaves shade the mat)
        shot('dream_lotus_talab', 'Gokul · Children at the Lotus Talab', 'day', (px + 2.6, py - 7.6, gz + 1.85), (px - 3.4, py - 0.6, gz + 0.1), 58, hour=16.4),
    ]
    spec['presets'].extend(presets)
    s['presetIds'] = [p['id'] for p in presets]
    vr['greenery']['flora'] = corner_flora(spec, vr, gokul, spec['presets'])
    s['surfaces'] = [
        {'label': 'Krishna Gyan, sandstone plaza', 'base': 'stone', 'poly': [[_r(_at(*FOUNTAIN)[0] + 7.0 * math.cos(a), 2), _r(_at(*FOUNTAIN)[1] + 7.0 * math.sin(a), 2)] for a in (2 * math.pi * i / 20 for i in range(20))]},
        {'label': 'Krishna Gyan garden', 'base': 'grass', 'poly': [[s['bounds'][0], s['bounds'][1]], [s['bounds'][2], s['bounds'][1]], [s['bounds'][2], s['bounds'][3]], [s['bounds'][0], s['bounds'][3]]]},
    ]
    return {'presets': presets, 'fastTravel': [
        {'id': 'ft-krishna-gyan', 'label': 'Krishna Gyan Waterfall Garden', 'pos': _at(0.0, -21.0), 'yaw': 0.0},
        {'id': 'ft-gokul-courtyard', 'label': 'Gokul Living Courtyard', 'pos': [_r(hx + 0.2), _r(hy - 6.0)], 'yaw': 0.35},
        {'id': 'ft-lotus-talab', 'label': 'Lotus Talab of Gokul', 'pos': [_r(px - 6.6), _r(py - 6.9)], 'yaw': -0.75},
    ]}


def check_krishna_gyan(spec: dict[str, Any]) -> list[str]:
    """Shapely rules: the garden overlaps nothing that was there, stays dry and walkable, and nobody stands in a wall."""
    from shapely.geometry import LineString, Point, Polygon, box

    from floorforge.dream_gokul import gokul_footprint
    d = spec['dream']
    vr, gokul = d['vrindavan'], d['gokul']
    out: list[str] = []
    fp = sanctuary_footprint()
    if not box(*spec['walkBounds']).contains(fp):
        out.append('Krishna Gyan garden leaves the walk bounds.')
    for z in spec['clearZones']:
        if z['id'] != 'krishna-gyan' and _rect_poly(z['cx'], z['cy'], z['hx'], z['hy'], z.get('yaw', 0.0)).intersects(fp):
            out.append(f"Krishna Gyan garden overlaps clear zone {z['id']}.")
    if gokul_footprint(gokul).intersects(fp):
        out.append('Krishna Gyan garden overlaps the built village of Gokul.')
    if box(*vr['bounds']).intersects(fp):
        out.append('Krishna Gyan garden overlaps the Vrindavan precinct.')
    for v in spec['villas']:
        if fp.buffer(10.0).contains(Point(v['center'])):
            out.append(f"Krishna Gyan garden crowds villa {v['id']}.")
    tram = LineString(spec['districts']['sakuraTram']['trackPoints'])
    if tram.distance(fp) < 4.0:
        out.append('Krishna Gyan garden is too close to the tram track.')
    waters = [Polygon(spec['lake']['polygon'])] + [Polygon(lk['polygon']) for lk in spec.get('extendedLakes', [])] + [Polygon(p['polygon']) for p in spec['majorPonds'] + spec['pocketPonds']]
    waters += [LineString(r['points']).buffer(r['width'] / 2) for r in spec.get('aareRivers', [])]
    if any(w.intersects(fp) for w in waters):
        out.append('Krishna Gyan garden touches a lake or river.')
    for p in spec['paths']:
        if len(p['points']) > 1 and not p['id'].startswith('krishna-gyan') and LineString(p['points']).buffer(p['width'] / 2).intersects(fp):
            out.append(f"Krishna Gyan garden is crossed by path {p['id']}.")
    built = gokul_footprint(gokul)
    for sp, x, y, _s in vr['greenery']['plants']:
        if built.contains(Point(x, y)):
            out.append(f'{sp} at {x},{y} is planted inside a building.')
    ids = [p['id'] for p in vr['living']['people']]
    if len(ids) != len(set(ids)):
        out.append('Living cast ids must be unique.')
    lane = LineString(gokul['lane']['points']).buffer(3.4)
    for q in LANE_LOOP:
        if not lane.contains(Point(q)):
            out.append(f'The herd leaves the lane at {q}.')
    return out


__all__ = ['SANCTUARY_CENTER', 'SANCTUARY_Z', 'build_krishna_gyan', 'check_krishna_gyan', 'sanctuary_footprint']
