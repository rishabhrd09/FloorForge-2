"""Dream Lake City: Gokul, the childhood village of Bal Krishna, with Nand Bhavan at its heart (spec data for the viewer).

Drawn by ``web/viewer/src/dream-city/gokul.js``. The hamlet sits on the level meadow along the north shore of Lago
Brienz-Bhojtal, a short village lane east of the Vrindavan garden, so its ghat steps go down to real lake water.

  * Nand Bhavan, the house of Nand Baba and Yashoda Maiya: a generous single-storey courtyard house of thick
    lime-washed mud walls on a raised plinth, a geru (red-ochre) plinth band, hand-painted white mandana borders, carved
    timber pillars and brackets round a verandah (osara) under country clay-tile pent roofs, flat mud roofs on timber
    joists with soft parapets, and one upper room over the gateway. Rooms: Nand Baba's baithak, Yashoda's kitchen
    (chulha), the churning room (dahi-manthan, butter pots hung in rope slings), the child's room (carved palna), a puja
    room, two sleeping rooms, a grain store with clay kothis and a loft, and a fodder room with the cattle door.
  * The open courtyard (aangan): a tulsi chaura with a lamp ledge, the wooden ukhal by two tall arjuna trees, a kadamba
    with a rope-and-plank jhula garlanded with flowers, a painted mandana floor.
  * Gaushala on the east side (timber posts, thatch, troughs, hay), a stone-coped well with a timber pulley frame, six
    neighbouring huts with kitchen gardens, a potter's wheel, haystacks, a banyan with its chaupal platform, a lotus
    pond and a path down to a sandstone ghat with a kadamba and a moored wooden boat.

Design rules: no domed or rounded-head openings, no towers; post-and-lintel timber frames and flat or segmental heads
only; mud, lime, timber, thatch and clay tile. Vegetarian kitchen; nothing to smoke or drink anywhere.
Plan metres: x east, y north, z up. House-local frame (u, v): u east, v north from the house centre (yaw 0, front south).
"""
from __future__ import annotations

import math
from typing import Any

GOKUL_ID = 'gokul'
GOKUL_NAME = 'Gokul · Nand Bhavan'

Z0 = -0.25                      # levelled village ground (the lake water stands at -1.35)
HOUSE_C = (252.0, 126.0)        # Nand Bhavan centre
HU, HV = 17.0, 15.0             # outer half-size of the house (34 x 30 m)
PLINTH = 0.6                    # verandah / room floors above the village ground
COURT = 0.15                    # courtyard floor above the village ground (three treads below the verandah)
ROOM_H = 3.0                    # floor to the underside of the roof joists
WALL_TOP = 3.35                 # top of the flat mud roof
PARAPET = 3.85                  # top of the soft parapet
OUT_T, IN_T, PART_T = 0.5, 0.5, 0.3
DOOR_W, DOOR_H = 1.1, 2.15
BOUNDS = (222.0, 86.0, 298.0, 160.0)   # the village (plan x0, y0, x1, y1)


def _r(v: float, n: int = 3) -> float:
    return round(float(v), n)


def _house_walls() -> list[dict[str, Any]]:
    """Wall segments in house-local metres: a = [u, v] start, b = [u, v] end, t thickness, h height above the floor,
    openings along the segment: at (metres from a), w, sill, head, kind (door | gate | window | passage | vent)."""
    W = []

    def wall(a, b, t, h, ops=(), role='inner'):
        W.append({'a': [_r(a[0]), _r(a[1])], 'b': [_r(b[0]), _r(b[1])], 't': t, 'h': h, 'role': role,
                  'openings': [{'at': _r(o[0]), 'w': o[1], 'sill': o[2], 'head': o[3], 'kind': o[4]} for o in ops]})

    ou, ov = HU - OUT_T / 2, HV - OUT_T / 2           # outer wall centre lines
    iu, iv = HU - OUT_T - 4.4 - IN_T / 2, HV - OUT_T - 4.4 - IN_T / 2   # inner (courtyard) wall centre lines: 11.85, 9.85
    win = lambda at, w=0.9, sill=1.05, head=1.95: (at, w, sill, head, 'window')
    door = lambda at, w=DOOR_W: (at, w, 0.0, DOOR_H, 'door')
    # outer walls (parapet height), measured from their west / south end
    wall((-HU, -ov), (HU, -ov), OUT_T, PARAPET, [win(HU - 13.4), win(HU - 6.2), (HU, 2.4, 0.0, 2.75, 'gate'), win(HU + 4.2, 0.6, 1.3, 1.9), win(HU + 11.5)], 'outer')
    wall((-HU, ov), (HU, ov), OUT_T, PARAPET, [win(HU - 13.0), win(HU - 8.6), win(HU - 1.4), win(HU + 9.0, 0.5, 2.0, 2.45), win(HU + 13.0, 0.5, 2.0, 2.45)], 'outer')
    wall((-ou, -HV + OUT_T), (-ou, HV - OUT_T), OUT_T, PARAPET, [(HV - 0.5 - 7.0, 0.55, 2.05, 2.6, 'vent'), win(HV - 0.5 - 2.6), win(HV - 0.5 + 3.3, 1.0, 0.95, 2.0), win(HV - 0.5 + 7.2, 1.0, 0.95, 2.0)], 'outer')
    wall((ou, -HV + OUT_T), (ou, HV - OUT_T), OUT_T, PARAPET, [win(HV - 0.5 - 6.0), (HV - 0.5 + 4.0, 1.5, 0.0, 2.3, 'door')], 'outer')
    # courtyard walls: the S / N ones run wall to wall (they also part the corner rooms from the W / E ranges)
    s_ops = [door(HU - 0.5 - 6.2), (HU - 0.5, 2.4, 0.0, 2.75, 'passage'), (HU - 0.5 + 4.2, 1.6, 0.0, 2.3, 'door'), door(HU - 0.5 + 9.3),
             win(HU - 0.5 - 9.0, 0.7, 1.1, 1.8), win(HU - 0.5 + 10.6, 0.7, 1.1, 1.8)]
    wall((-HU + OUT_T, -iv), (HU - OUT_T, -iv), IN_T, PARAPET, s_ops)
    n_ops = [door(HU - 0.5 - 8.0), door(HU - 0.5), door(HU - 0.5 + 8.5), win(HU - 0.5 - 5.6, 0.7, 1.1, 1.8), win(HU - 0.5 + 5.2, 0.7, 1.1, 1.8)]
    wall((-HU + OUT_T, iv), (HU - OUT_T, iv), IN_T, PARAPET, n_ops)
    span = 2 * (iv - IN_T / 2)                          # 19.2 m between the S and N courtyard walls
    wall((-iu, -iv + IN_T / 2), (-iu, iv - IN_T / 2), IN_T, PARAPET, [door(span / 2 - 5.0), door(span / 2 + 5.0), win(span / 2 - 1.8, 0.7, 1.1, 1.8)])
    wall((iu, -iv + IN_T / 2), (iu, iv - IN_T / 2), IN_T, PARAPET, [door(span / 2 - 3.0), door(span / 2 + 4.0)])
    # partitions (ceiling height): S range
    s0, s1 = -HV + OUT_T, -iv - IN_T / 2               # -14.5 .. -10.1
    wall((-10.4, s0), (-10.4, s1), PART_T, ROOM_H, [door(2.2, 1.0)])
    wall((-1.95, s0), (-1.95, s1), 0.35, ROOM_H, [door(2.2, 1.0)])
    wall((1.95, s0), (1.95, s1), 0.35, ROOM_H)
    wall((6.35, s0), (6.35, s1), PART_T, ROOM_H, [door(2.2, 1.0)])
    # W range: kitchen | churning room
    wall((-HU + OUT_T, 0.3), (-iu - IN_T / 2, 0.3), PART_T, ROOM_H, [door(2.2, 1.0)])
    # N range: child's room | inner room | grain store
    n0, n1 = iv + IN_T / 2, HV - OUT_T
    wall((-4.5, n0), (-4.5, n1), PART_T, ROOM_H)
    wall((4.5, n0), (4.5, n1), PART_T, ROOM_H)
    return W


def _rooms() -> list[dict[str, Any]]:
    s0, s1 = -HV + OUT_T, -9.85 - IN_T / 2
    n0, n1 = 9.85 + IN_T / 2, HV - OUT_T
    w0, w1 = -HU + OUT_T, -11.85 - IN_T / 2
    e0, e1 = 11.85 + IN_T / 2, HU - OUT_T
    m0, m1 = -9.85 + IN_T / 2, 9.85 - IN_T / 2
    R = lambda rid, name, u0, v0, u1, v1, kind: {'id': rid, 'name': name, 'rect': [_r(u0), _r(v0), _r(u1), _r(v1)], 'kind': kind}
    return [
        R('sleep-west', 'Sleeping room', w0, s0, -10.55, s1, 'sleep'),
        R('baithak', "Nand Baba's baithak", -10.25, s0, -2.125, s1, 'baithak'),
        R('deodhi', 'Gateway hall (deodhi)', -1.775, s0, 1.775, s1, 'deodhi'),
        R('puja', 'Puja room', 2.125, s0, 6.2, s1, 'puja'),
        R('sleep-east', "Nand Baba and Yashoda Maiya's room", 6.5, s0, e1, s1, 'sleep'),
        R('kitchen', "Yashoda Maiya's kitchen (rasoi)", w0, m0, w1, 0.15, 'kitchen'),
        R('churn', 'Churning room (dahi-manthan)', w0, 0.45, w1, m1, 'churn'),
        R('child', "The child's room (palna)", w0, n0, -4.65, n1, 'child'),
        R('inner', 'Inner room', -4.35, n0, 4.35, n1, 'inner'),
        R('grain', 'Grain store (kothis and loft)', 4.65, n0, e1, n1, 'grain'),
        R('fodder', 'Fodder room and cattle door', e0, m0, e1, m1, 'fodder'),
    ]


def _huts() -> list[dict[str, Any]]:
    H = lambda hid, name, c, size, yaw, roof, extra=None: {'id': hid, 'name': name, 'center': [c[0], c[1]], 'size': list(size), 'yaw': _r(yaw, 5),
                                                         'roof': roof, 'wallH': 2.75, 'plinth': 0.3, **(extra or {})}
    hp = math.pi / 2
    return [
        H('hut-potter', "Potter's house", (228.5, 126.5), (6.4, 5.0), hp, 'thatch', {'verandah': 1.8, 'garden': [[221.0, 128.5], [225.0, 133.0]]}),
        H('hut-weaver', "Weaver's house", (227.5, 140.5), (6.0, 4.6), hp, 'tile', {'verandah': 1.6}),
        H('hut-cowherd-1', "Cowherd's house", (244.0, 96.0), (6.2, 4.8), math.pi, 'thatch', {'verandah': 1.8, 'garden': [[238.5, 88.5], [242.5, 92.0]], 'open': True}),
        H('hut-cowherd-2', 'Gopa family house', (268.5, 96.5), (6.6, 5.0), math.pi, 'tile', {'verandah': 2.0, 'garden': [[272.5, 89.0], [277.0, 92.5]]}),
        H('hut-north-1', 'Neighbour house', (245.5, 150.5), (6.4, 4.8), 0.0, 'thatch', {'garden': [[238.0, 152.0], [241.5, 156.0]], 'open': True}),
        H('hut-north-2', 'Neighbour house', (261.5, 151.0), (6.0, 4.6), 0.0, 'tile', {'verandah': 1.6}),
        H('hut-east', 'Herdsman house', (289.5, 146.0), (6.2, 4.8), -hp, 'thatch', {'garden': [[283.0, 150.0], [287.0, 154.0]]}),
    ]


def build_gokul(spec: dict[str, Any]) -> dict[str, Any]:
    """Gokul spec (``spec['dream']['gokul']``); also adds its terrain pads, clear and snow-free zones, surfaces, presets."""
    cx, cy = HOUSE_C
    z = Z0
    fz, cz = _r(z + PLINTH), _r(z + COURT)
    front = cy - HV                                       # 111.0: the street face of the house
    house = {
        'id': 'nand-bhavan', 'name': 'Nand Bhavan', 'center': [cx, cy], 'yaw': 0.0, 'half': [HU, HV],
        'floorZ': fz, 'courtZ': cz, 'roomH': ROOM_H, 'wallTop': WALL_TOP, 'parapet': PARAPET,
        'court': [-9.0, -7.0, 9.0, 7.0], 'verandah': [-11.6, -9.6, 11.6, 9.6], 'verandahBeam': 2.65, 'pentTop': 3.72,
        'pillarStep': 2.25, 'plinthBand': 0.62,
        'walls': _house_walls(), 'rooms': _rooms(),
        'gate': {'u': 0.0, 'width': 2.4, 'head': 2.75, 'chabutra': [-4.2, -HV - 3.4, 4.2, -HV], 'steps': 3},
        'upperRoom': {'rect': [-3.0, -HV, 3.0, -10.1], 'floor': WALL_TOP, 'wallH': 2.55, 'roof': 'hipped clay tile', 'balcony': 0.75},
        'courtyard': {
            'tulsi': [0.0, -0.6], 'ukhal': [4.9, 2.6], 'arjuna': [[6.4, 4.4], [7.6, 1.8]], 'kadamba': [-6.0, 3.6],
            'swing': {'pos': [-4.1, 3.0], 'yaw': 0.0, 'branchZ': 3.25}, 'mandana': {'center': [0.0, -0.6], 'radius': 2.6},
        },
        'props': {
            'chulha': [-15.6, -6.6], 'churn': [-14.4, 4.4], 'cradle': [-11.2, 12.4], 'bed': [-14.6, 12.0], 'gaddi': [-6.2, -13.6],
            'puja': [4.2, -13.9], 'kothis': [[11.0, 13.5], [12.6, 13.5], [14.2, 13.5], [15.7, 12.0]], 'loft': [8.0, 13.3],
        },
        'style': {'walls': 'lime-washed mud plaster', 'plinth': 'geru red-ochre band', 'openings': 'post-and-lintel timber frames',
                  'roofs': ['flat mud roof on timber joists', 'clay tile pent roofs', 'thatch'], 'domes': False, 'arches': False},
    }
    gaushala = {'name': 'Gaushala', 'shed': [HU + 0.0, -12.0, HU + 9.0, 12.0], 'yard': [HU + 9.0, -12.0, HU + 18.0, 12.0],
                'postH': 2.35, 'roof': 'thatch lean-to', 'cows': [
                    {'pos': [273.4, 118.6], 'yaw': 1.75, 'pose': 'lying', 'coat': 'white'},
                    {'pos': [273.6, 124.4], 'yaw': 1.45, 'pose': 'standing', 'coat': 'fawn'},
                    {'pos': [274.0, 131.2], 'yaw': 1.62, 'pose': 'lying', 'coat': 'grey'},
                    {'pos': [283.2, 132.4], 'yaw': 2.6, 'pose': 'standing', 'coat': 'white'},
                    {'pos': [276.4, 121.2], 'yaw': 1.2, 'pose': 'calf-lying', 'coat': 'fawn'},
                    {'pos': [283.6, 122.0], 'yaw': -2.2, 'pose': 'calf', 'coat': 'red'},
                ],
                'troughs': [[271.2, 116.0, 271.2, 134.0]], 'waterTrough': [283.5, 116.0], 'hay': [[287.5, 131.0], [287.0, 135.5]],
                'cart': {'pos': [285.5, 110.6], 'yaw': 0.25}, 'dungCakes': 'gaushala yard wall'}
    huts = _huts()
    lane = [[205.0, 98.0], [214.0, 101.0], [226.0, 103.6], [240.0, 104.4], [252.0, 104.2], [266.0, 104.6], [280.0, 105.6], [296.0, 106.0]]
    ghat = {'center': [256.0, 89.0], 'yaw': 0.0, 'width': 8.0, 'top': [z, 92.4], 'bottomY': 86.2, 'steps': 7, 'waterZ': -1.35,
            'kadamba': [247.5, 90.5], 'boat': {'pos': [259.5, 82.4], 'yaw': 0.35, 'length': 5.2}, 'path': [[256.0, 102.2], [256.0, 92.4]]}
    banyan = {'pos': [231.0, 95.0], 'platformR': 4.6, 'platformH': 0.55, 'canopyR': 11.5, 'name': 'Banyan chaupal'}
    well = {'pos': [229.5, 112.5], 'r': 0.95, 'copingH': 0.75, 'frameH': 2.6}
    pond = {'center': [285.0, 95.5], 'rx': 6.2, 'ry': 4.4, 'waterZ': _r(z - 0.55), 'bedZ': _r(z - 1.3), 'lotus': 22}
    potter = {'wheel': [228.0, 119.6], 'pots': [[225.6, 119.4], [224.9, 117.4], [230.2, 118.0]]}
    haystacks = [[230.0, 149.0], [287.5, 131.0], [287.0, 135.5]]
    peacocks = [[246.0, 140.6, 3.9, 2.2], [232.8, 100.2, 0.55, 1.2]]   # [x, y, z, yaw]: on a parapet and on the chaupal

    # anchors for story staging: plan [x, y, z] and facing yaw (radians, CCW from +x)
    def hp(u, v, w=0.0):
        return [_r(cx + u), _r(cy + v), _r(w)]
    anchors = {
        'courtyard': {'pos': hp(-1.6, -2.6, cz), 'yaw': _r(math.pi / 2, 4)},
        'churn': {'pos': hp(-13.3, 4.4, fz), 'yaw': _r(math.pi, 4)},
        'cradle': {'pos': hp(-11.2, 11.3, fz), 'yaw': _r(math.pi / 2, 4)},
        'swing': {'pos': hp(-4.1, 3.0, cz), 'yaw': _r(-math.pi / 2, 4)},
        'ukhal': {'pos': hp(4.9, 2.6, cz), 'yaw': _r(math.pi, 4)},
        'gaushala': {'pos': [277.6, 127.6, z], 'yaw': _r(math.pi, 4)},
        'lane': {'pos': [252.0, 104.2, z], 'yaw': _r(math.pi / 2, 4)},
        'ghat': {'pos': [256.0, 90.6, _r(z - 0.32)], 'yaw': _r(-math.pi / 2, 4)},
        'banyan': {'pos': [231.0, 100.2, _r(z + 0.55)], 'yaw': _r(-math.pi / 2, 4)},
    }

    gokul = {
        'id': GOKUL_ID, 'name': GOKUL_NAME,
        'subtitle': "The village of Bal Krishna's childhood: Nand Bhavan's courtyard house, its gaushala, lanes, banyan and ghat",
        'bounds': list(BOUNDS), 'z': z, 'house': house, 'gaushala': gaushala, 'huts': huts, 'lane': {'points': lane, 'width': 4.2},
        'ghat': ghat, 'banyan': banyan, 'well': well, 'pond': pond, 'potter': potter, 'haystacks': haystacks, 'peacocks': peacocks,
        'anchors': anchors,
        'lamps': {'diyaGrades': ['sunset', 'dusk', 'night', 'aurora']},
        'style': {'domes': False, 'arches': False, 'minarets': False, 'materials': ['mud', 'lime', 'timber', 'thatch', 'clay tile', 'sandstone']},
        'inspiration': ['Braj village courtyard houses', 'Nand Bhavan at Nandgaon', 'Gokul and Mahavan ghats on the Yamuna'],
        'cast': [],   # the story characters belong to story mode; the village itself is shown quiet and lived-in
    }

    # ---- terrain: one level village pad, a carved lotus pond and the ghat cut down to the water ------------------------
    pads = spec.setdefault('terrainPads', [])
    bx0, by0, bx1, by1 = BOUNDS
    pads.append({'id': 'pad-gokul', 'cx': _r((bx0 + bx1) / 2), 'cy': _r((by0 + 6.0 + by1) / 2), 'hx': _r((bx1 - bx0) / 2), 'hy': _r((by1 - by0 - 6.0) / 2),
                 'yaw': 0.0, 'z': z, 'feather': 7.0})
    pads.append({'id': 'pad-gokul-pond', 'cx': pond['center'][0], 'cy': pond['center'][1], 'hx': pond['rx'] - 1.2, 'hy': pond['ry'] - 1.0,
                 'yaw': 0.0, 'z': pond['bedZ'], 'feather': 1.6})
    pads.append({'id': 'pad-gokul-ghat', 'cx': ghat['center'][0], 'cy': 88.0, 'hx': ghat['width'] / 2 + 0.6, 'hy': 2.6, 'yaw': 0.0, 'z': -1.45, 'feather': 1.4})
    spec.setdefault('clearZones', []).append({'id': 'gokul', 'cx': _r((bx0 + bx1) / 2), 'cy': _r((by0 + by1) / 2), 'hx': _r((bx1 - bx0) / 2),
                                              'hy': _r((by1 - by0) / 2), 'yaw': 0.0})
    spec['clearZones'].append({'id': 'gokul-lane', 'cx': 213.4, 'cy': 100.8, 'hx': 8.6, 'hy': 4.6, 'yaw': 0.0})
    spec.setdefault('snowFreeZones', []).append({'id': 'gokul', 'cx': _r((bx0 + bx1) / 2), 'cy': _r((by0 + by1) / 2), 'hx': _r((bx1 - bx0) / 2 + 4.0),
                                                 'hy': _r((by1 - by0) / 2 + 6.0), 'r': 14.0, 'yaw': 0.0, 'feather': 12.0, 'noiseL': 16.0, 'noiseS': 6.0})

    # ---- HUD surfaces (first match wins) ---------------------------------------------------------------------------------
    def rect(x0, y0, x1, y1):
        return [[_r(x0, 2), _r(y0, 2)], [_r(x1, 2), _r(y0, 2)], [_r(x1, 2), _r(y1, 2)], [_r(x0, 2), _r(y1, 2)]]
    c0 = house['court']
    surfaces = [
        {'label': 'Ghat sandstone steps', 'base': 'stone', 'poly': rect(ghat['center'][0] - 4.4, 85.6, ghat['center'][0] + 4.4, 92.6)},
        {'label': 'Aangan, cow-dung plastered earth', 'base': 'gravel', 'poly': rect(cx + c0[0], cy + c0[1], cx + c0[2], cy + c0[3])},
        {'label': 'Nand Bhavan, lipai earthen floor', 'base': 'interior', 'poly': rect(cx - HU, cy - HV, cx + HU, cy + HV)},
        {'label': 'Chabutra, lime-plastered plinth', 'base': 'stone', 'poly': rect(cx - 4.2, front - 3.4, cx + 4.2, front)},
        {'label': 'Gaushala, straw and earth', 'base': 'gravel', 'poly': rect(cx + HU, cy - 12.0, cx + HU + 18.0, cy + 12.0)},
        {'label': 'Banyan chaupal platform', 'base': 'stone', 'poly': [[_r(banyan['pos'][0] + banyan['platformR'] * math.cos(a), 2), _r(banyan['pos'][1] + banyan['platformR'] * math.sin(a), 2)]
                                                                  for a in (2 * math.pi * i / 16 for i in range(16))]},
    ]
    for p0, p1 in zip(lane, lane[1:]):
        dx, dy = p1[0] - p0[0], p1[1] - p0[1]
        L = math.hypot(dx, dy)
        nx, ny = -dy / L * 2.3, dx / L * 2.3
        surfaces.append({'label': 'Village lane, packed earth', 'base': 'gravel', 'poly': [[_r(p0[0] + nx, 2), _r(p0[1] + ny, 2)], [_r(p1[0] + nx, 2), _r(p1[1] + ny, 2)],
                                                                                    [_r(p1[0] - nx, 2), _r(p1[1] - ny, 2)], [_r(p0[0] - nx, 2), _r(p0[1] - ny, 2)]]})
    surfaces.append({'label': 'Gokul village earth', 'base': 'grass', 'poly': rect(*BOUNDS)})
    gokul['surfaces'] = surfaces

    # ---- cameras ---------------------------------------------------------------------------------------------------------
    def shot(pid, label, grade, eye, target, fov=50, rain=False):
        return {'id': pid, 'label': label, 'grade': grade, 'rain': rain, 'eye': [_r(v, 2) for v in eye],
                'target': [_r(v, 2) for v in target], 'fov': fov}
    presets = [
        shot('dream_gokul_lane', 'Gokul · Village Lane at First Light', 'golden', (229.0, 102.6, z + 1.6), (256.0, 109.5, z + 2.4), 52),
        shot('dream_gokul_courtyard', 'Gokul · Aangan of Nand Bhavan', 'day', (cx + 2.5, cy - 8.4, fz + 1.55), (cx - 3.0, cy + 3.0, cz + 2.2), 62),
        shot('dream_gokul_churning', 'Gokul · The Churning Room', 'golden', (cx - 12.9, cy + 0.9, fz + 1.55), (cx - 15.0, cy + 6.0, fz + 1.0), 64),
        shot('dream_gokul_cradle', "Gokul · The Child's Room", 'dusk', (cx - 6.0, cy + 11.4, fz + 1.5), (cx - 12.4, cy + 12.8, fz + 0.6), 62),
        shot('dream_gokul_gaushala', 'Gokul · Gaushala', 'golden', (cx + HU + 15.5, cy - 9.0, z + 1.7), (cx + HU + 4.0, cy + 3.0, z + 0.8), 56),
        shot('dream_gokul_ghat', 'Gokul · Ghat at Dusk', 'dusk', (250.5, 95.5, z + 1.7), (260.0, 80.0, -1.0), 56),
        shot('dream_gokul_aerial', 'Gokul · Aerial', 'golden', (210.0, 70.0, 48.0), (258.0, 122.0, 0.0), 48),
    ]
    spec.setdefault('presets', []).extend(presets)
    gokul['presetIds'] = [p['id'] for p in presets]
    gokul['fastTravel'] = [{'id': 'ft-gokul', 'label': 'Gokul · Nand Bhavan Gate', 'pos': [cx, 104.4], 'yaw': 0.0}]
    return gokul


def gokul_footprint(gokul: dict[str, Any]):
    """Shapely footprint of everything built in the village (house, gaushala, huts, banyan, well, pond, ghat)."""
    from shapely.geometry import Point, Polygon, box
    from shapely.ops import unary_union
    h = gokul['house']
    cx, cy = h['center']
    hu, hv = h['half']
    parts = [box(cx - hu, cy - hv - 3.4, cx + hu, cy + hv)]
    g = gokul['gaushala']
    parts.append(box(cx + g['shed'][0], cy + g['shed'][1], cx + g['yard'][2], cy + g['yard'][3]))
    for t in gokul['huts']:
        c, s = math.cos(t['yaw']), math.sin(t['yaw'])
        w, d = t['size'][0] / 2, t['size'][1] / 2 + t.get('verandah', 0.0)
        parts.append(Polygon([(t['center'][0] + u * c - v * s, t['center'][1] + u * s + v * c) for u, v in ((-w, -d), (w, -d), (w, d), (-w, d))]))
    parts.append(Point(gokul['banyan']['pos']).buffer(gokul['banyan']['platformR']))
    parts.append(Point(gokul['well']['pos']).buffer(gokul['well']['r'] + 1.0))
    p = gokul['pond']
    parts.append(Polygon([(p['center'][0] + p['rx'] * math.cos(a), p['center'][1] + p['ry'] * math.sin(a)) for a in (2 * math.pi * i / 32 for i in range(32))]))
    gh = gokul['ghat']
    parts.append(box(gh['center'][0] - gh['width'] / 2, gh['bottomY'], gh['center'][0] + gh['width'] / 2, gh['top'][1]))
    return unary_union(parts)


__all__ = ['GOKUL_ID', 'GOKUL_NAME', 'BOUNDS', 'build_gokul', 'gokul_footprint']
