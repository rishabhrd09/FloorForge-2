"""Dream Lake City masterplan.

Dream Lake City is a standalone flagship sample that *starts from* the approved Bungalow Lake City
masterplan (never mutating it: the base spec is rebuilt and deep-copied) and extends it into a calm,
family-friendly open world:

  * Thun Lakeview Avenue  - three new own-compound luxury bungalows on the west lake shore
  * Alpenrose plots       - two boundary-free Swiss lakehouses on the open centre rows
  * Vrindavan precinct    - Krishna Mandir, stepped lotus kund, Yamuna ghat and kadamba / champa groves
  * Living Royal Mahals   - Raj Niwas and Surya Mahal dressed with fountains, lanterns and galleries
  * Calm multicultural cast, gentle vehicles and a wholesome quest book (deliveries, postcards,
    rituals and peaceful tours) - strictly no violence, crime or adult content.

Everything gameplay- and world-related is data here so it can be validated offline with Shapely; the
viewer (web/viewer/src/dream-city) only consumes ``scene.lakeCityWorld.dream``.
"""
from __future__ import annotations

import copy
import math
from html import escape
from typing import Any

from shapely.geometry import LineString, Point, Polygon, box

from floorforge.lake_city_layout import (
    GROUND_Z, _catmull_rom_open, _ellipse_poly, build_lake_city_spec, masterplan_svg, validate_lake_city_spec,
)
from floorforge.dream_townscape import build_townscape
from floorforge.dream_stadium import build_stadium
from floorforge.dream_gokul import build_gokul
from floorforge.dream_krishna_gyan import build_krishna_gyan, check_krishna_gyan

SLUG = 'dream-lake-city'
TITLE = 'Dream Lake City'
# North edge 262: the cricket ground and its hill bank sit in the snow-field beyond the Sakura tramway (y ~121.5).
# East edge 300: Gokul, the village of Nand Bhavan, on the north shore of Lago Brienz-Bhojtal beyond Vrindavan.
WALK_BOUNDS = [-190.0, -184.0, 300.0, 262.0]
HALF_PI = math.pi / 2

# The four approved flagship walk-in houses (kept at exact fidelity: their baked packs are reused verbatim).
FLAGSHIP_DESIGNS = ('bungalow-part-2', 'grand-40x60-duplex', 'coastal-mediterranean-villa', 'villa-aurelia')
NEW_DESIGNS = ('kamal-niwas', 'villa-serenissima', 'akasha-pavilion', 'alpenrose-lakehouse')

# (villa id, design slug, title, gate/anchor point, yaw, row, bloom theme). For own-compound houses the anchor is the
# centre of the compound gate (world), for open houses it is the house centre.
NEW_PLOTS = (
    ('v-thun-kamal', 'kamal-niwas', 'Kamal Niwas · Thun Lakeview Avenue', (-151.4, 3.0), HALF_PI, 'new', 'bougainvillea_jasmine'),
    ('v-thun-serenissima', 'villa-serenissima', 'Villa Serenissima · Thun Lakeview Avenue', (-150.6, 27.0), HALF_PI, 'new', 'sakura_dahlia'),
    ('v-thun-akasha', 'akasha-pavilion', 'Akasha Sky Pavilion · Thun Lakeview Avenue', (-147.4, 51.2), HALF_PI, 'new', 'autumn_maple'),
    ('v-alpenrose-west', 'alpenrose-lakehouse', 'Alpenrose Lakehouse · West Meadow', (-131.0, 11.0), 0.0, 'center', 'sakura_dahlia'),
    ('v-alpenrose-east', 'alpenrose-lakehouse', 'Alpenrose Lakehouse · Upper Garden Row', (71.0, 60.5), 0.0, 'center', 'autumn_maple'),
    # Pebble Cove: the base city's single-storey procedural bungalow (ground floor only, dead-end stair) gives its plot
    # to a three-floor walk-in lakehouse so every home in Dream Lake City can be entered on every level.
    ('v-alpenrose-cove', 'alpenrose-lakehouse', 'Alpenrose Lakehouse · Pebble Cove', (147.0, -24.2), -0.78, 'center', 'bougainvillea_jasmine'),
)
# Base-engine villas replaced by a walk-in design above (Dream Lake City only; Bungalow Lake City keeps them).
REPLACED_BASE_VILLAS = ('v-pebble-cove',)

# Open (boundary-free) plots on sloping ground get a levelled garden pad at the height the house already sits at
# (the terrain under the house centre), so the porch steps meet the lawn with an even, walkable first riser.
OPEN_PLOT_PAD_Z = {'v-alpenrose-east': 0.63}

# Flagship packs are embedded byte-for-byte, so walk-collider corrections are applied by the viewer (Dream only):
# the Bungalow Part 2 roof parapet is baked as a solid box whose flat caps roof over the stairwell and terrace.
SHOWCASE_COLLIDER_FIXES = {'bungalow-part-2': {'dropFlatCaps': {'minZ': 7.5, 'minU': 15.0, 'minV': 8.0}}}

# Vrindavan precinct frame: the processional axis runs west -> east along +X; the mandir faces west so the evening
# aarti sun gilds its marble front and the sanctum looks over the kund toward the town.
VR_AXIS_Y = 88.0
VR_PAD = (144.0, 62.0, 204.0, 114.0)
VR_Z = -0.18


def _rot(u: float, v: float, yaw: float) -> tuple[float, float]:
    c, s = math.cos(yaw), math.sin(yaw)
    return (u * c - v * s, u * s + v * c)


def _local_rect_world(cx: float, cy: float, yaw: float, rect: tuple[float, float, float, float]) -> dict[str, Any]:
    """Oriented box (world) of a villa-local rectangle (u0, v0, u1, v1)."""
    u0, v0, u1, v1 = rect
    mu, mv = (u0 + u1) / 2, (v0 + v1) / 2
    ox, oy = _rot(mu, mv, yaw)
    return {'cx': round(cx + ox, 3), 'cy': round(cy + oy, 3), 'hx': round((u1 - u0) / 2, 3), 'hy': round((v1 - v0) / 2, 3), 'yaw': round(yaw, 6)}


def _obb_poly(o: dict[str, Any], pad: float = 0.0) -> Polygon:
    pts = []
    for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        dx, dy = _rot(su * (o['hx'] + pad), sv * (o['hy'] + pad), o['yaw'])
        pts.append((o['cx'] + dx, o['cy'] + dy))
    return Polygon(pts)


def _shore_x(poly: Polygon, y: float, x_from: float) -> float:
    """First x east of x_from where the horizontal line at y meets a lake polygon."""
    hit = LineString([(x_from, y), (x_from + 200.0, y)]).intersection(poly)
    return hit.bounds[0] if not hit.is_empty else x_from + 200.0


def _place_villas(spec: dict[str, Any], designs: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    """Adds the new plots; returns the directory rows for them."""
    placed = []
    for vid, slug, title, anchor, yaw, row, bloom in NEW_PLOTS:
        e = designs[slug]
        bnd = e.get('boundary') or None
        own = bool(bnd)
        if own:
            gate = bnd['gateOpenings'][0]
            gu, gv = (gate[0] + gate[1]) / 2, gate[2]
            ox, oy = _rot(gu, gv, yaw)
            cx, cy = anchor[0] - ox, anchor[1] - oy
            plot = tuple(bnd['bounds'])
        else:
            cx, cy = anchor
            fw, fd = e['footprint'][0] / 2 + 0.6, e['footprint'][1] / 2 + 0.6     # the open garden is part of the footprint
            plot = (-fw, -fd, fw, fd)
        villa = {
            'id': vid, 'archetype': 'classic_bp2', 'showcaseId': slug, 'title': title, 'tone': 'ivory',
            'edge': 'boundary' if own else 'open', 'ownBoundary': own, 'row': row,
            'center': [round(cx, 3), round(cy, 3)], 'size': [round(e['footprint'][0], 2), round(e['footprint'][1], 2)],
            'yaw': yaw, 'z': GROUND_Z, 'cobalt': False, 'bloomTheme': bloom, 'dream': True,
        }
        spec['villas'].append(villa)
        zone = _local_rect_world(cx, cy, yaw, plot)
        zone['id'] = f'plot-{vid}'
        spec['clearZones'].append(zone)
        if own:
            spec['terrainPads'].append({'id': f'pad-{vid}', **{k: zone[k] for k in ('cx', 'cy', 'yaw')},
                                        'hx': zone['hx'] + 1.5, 'hy': zone['hy'] + 1.5, 'z': GROUND_Z, 'feather': 7.0})
        elif vid in OPEN_PLOT_PAD_Z:
            spec['terrainPads'].append({'id': f'pad-{vid}', **{k: zone[k] for k in ('cx', 'cy', 'yaw')},
                                        'hx': zone['hx'] + 0.8, 'hy': zone['hy'] + 0.8, 'z': OPEN_PLOT_PAD_Z[vid], 'feather': 6.0})
        placed.append(villa)
    return placed


def _vrindavan(spec: dict[str, Any]) -> dict[str, Any]:
    y0 = VR_AXIS_Y
    lake = next(lk for lk in spec['extendedLakes'] if 'brienz' in lk['id'])
    brienz = Polygon(lake['polygon'])
    # The Lago Brienz shore runs diagonally past the south-east corner of the precinct: the ghat is laid square to it.
    sa = (_shore_x(brienz, 65.0, 190.0), 65.0)
    sb = (_shore_x(brienz, 72.0, 190.0), 72.0)
    tl = math.hypot(sb[0] - sa[0], sb[1] - sa[1])
    tx, ty = (sb[0] - sa[0]) / tl, (sb[1] - sa[1]) / tl
    nx, ny = ty, -tx                                         # outward (into the lake)
    sx, sy = (sa[0] + sb[0]) / 2, (sa[1] + sb[1]) / 2
    ghat_yaw = math.atan2(ny, nx)

    def gpt(u: float, v: float) -> list[float]:
        return [round(sx + nx * u + tx * v, 2), round(sy + ny * u + ty * v, 2)]
    z = VR_Z
    kund_c = (164.5, y0)
    mandir_c = (188.0, y0)
    lake_z = lake['waterZ']
    vr = {
        'name': 'Vrindavan Dham · Krishna Mandir & Sacred Garden',
        'z': z, 'axisY': y0, 'bounds': list(VR_PAD),
        'torana': {'pos': [149.0, y0], 'yaw': 0.0, 'width': 5.6, 'height': 7.2},
        'kund': {'name': 'Kamal Kund (Lotus Sarovar)', 'center': list(kund_c), 'half': 9.6, 'waterHalf': 5.4,
                 'steps': 7, 'waterZ': round(z - 1.42, 3), 'bedZ': round(z - 2.3, 3), 'lotusCount': 26,
                 'diyaSpots': [[kund_c[0] - 5.9, y0], [kund_c[0], y0 - 5.9], [kund_c[0] + 5.9, y0], [kund_c[0], y0 + 5.9]]},
        'mandir': {
            'name': 'Shri Radha-Krishna Mandir', 'center': list(mandir_c), 'yaw': 0.0, 'faces': 'west',
            'jagati': [24.0, 17.0], 'jagatiH': 1.35, 'stairW': 6.4,
            'mandapa': {'center': [184.2, y0], 'size': [10.4, 10.4], 'columns': 16, 'h': 4.6},
            'antarala': {'center': [190.6, y0], 'size': [3.2, 4.6]},
            'garbhagriha': {'center': [194.6, y0], 'size': [5.4, 5.4], 'h': 4.8},
            'shikhara': {'center': [194.6, y0], 'h': 15.5, 'style': 'nagara'},
            'materials': {'body': 'makrana_marble', 'base': 'carved_sandstone', 'kalash': 'brass'},
            'bells': [[179.6, y0 - 1.6], [179.6, y0 + 1.6], [181.6, y0]],
            'aartiSpot': [182.0, y0], 'sanctumView': [189.2, y0],
        },
        'parikrama': {'half': [14.6, 11.0], 'center': list(mandir_c), 'width': 2.4},
        'ghat': {'name': 'Yamuna Ghat', 'center': [round(sx, 2), round(sy, 2)], 'yaw': round(ghat_yaw, 5), 'landLen': 8.5, 'waterLen': 3.2,
                 'halfWidth': 9.0, 'waterZ': lake_z, 'topZ': z, 'chhatris': [gpt(-7.2, -8.0), gpt(-7.2, 8.0)],
                 'diyaSpots': [gpt(-0.7, -4.0), gpt(-0.7, 0.0), gpt(-0.7, 4.0)], 'aartiSpot': gpt(-3.4, 0.0),
                 'approach': [[200.6, y0 - 11.0], gpt(-13.0, 4.0), gpt(-8.5, 0.0)]},
        'groves': [
            {'id': 'kadamba-kunj', 'name': 'Kadamba Kunj', 'species': 'kadamba', 'rect': [150.0, 101.5, 200.0, 112.0], 'count': 15},
            {'id': 'champa-vatika', 'name': 'Champa Vatika', 'species': 'champa', 'rect': [166.0, 64.0, 198.0, 74.5], 'count': 12},
        ],
        'tulsi': {'pos': [154.6, y0], 'name': 'Tulsi Vrindavan'},
        'jhula': {'pos': [178.0, 106.5], 'yaw': math.pi, 'name': 'Jhula Mandap (Flower Swing)'},
        'goshala': {'pos': [155.5, 68.5], 'yaw': 0.4, 'name': 'Gau Seva Meadow', 'cows': 3, 'calves': 2},
        'peacocks': [[158.0, 77.0, 0.6], [171.5, 100.5, 2.4], [199.5, 103.0, 4.0], [181.0, 75.6, 1.2], [150.5, 96.5, 5.2]],
        'lampPosts': [[152.0, y0 - 3.4], [152.0, y0 + 3.4], [176.4, y0 - 3.4], [176.4, y0 + 3.4],
                      [201.4, y0 - 12.0], [201.4, y0 + 12.0], [164.5, y0 - 11.6], [164.5, y0 + 11.6]],
        'seats': [
            {'id': 'seat-kund-west', 'label': 'Kund-side stone bench', 'pos': [153.2, y0 + 6.2, z], 'yaw': -HALF_PI, 'style': 'bench'},
            {'id': 'seat-kadamba', 'label': 'Kadamba shade bench', 'pos': [163.0, 103.0, z], 'yaw': math.pi, 'style': 'bench'},
            {'id': 'seat-ghat', 'label': 'Ghat-side bench', 'pos': [*gpt(-10.2, -6.0), z], 'yaw': ghat_yaw + HALF_PI, 'style': 'bench'},
        ],
        # Story mode stage: Bal Krishna and Balram at play beneath the kadamba, with a gentle calf.
        'story': {
            'stage': [170.0, 105.5], 'krishna': {'pos': [169.3, 104.8], 'yaw': 2.6}, 'balram': {'pos': [170.9, 104.0], 'yaw': -2.2},
            'calf': {'pos': [170.7, 104.5], 'yaw': -1.2},  # composed beside Krishna by the story module 'butterPot': [169.9, 104.0],
            'walkLoop': [[169.3, 104.8], [160.0, 101.5], [153.0, 96.0], [151.5, 88.0], [153.0, 80.0], [162.0, 76.0], [174.0, 75.6],
                         [174.6, 88.0], [174.0, 100.2]],
        },
    }
    spec['terrainPads'].append({'id': 'pad-vrindavan', 'cx': (VR_PAD[0] + VR_PAD[2]) / 2, 'cy': (VR_PAD[1] + VR_PAD[3]) / 2,
                                'hx': (VR_PAD[2] - VR_PAD[0]) / 2, 'hy': (VR_PAD[3] - VR_PAD[1]) / 2, 'yaw': 0.0, 'z': z, 'feather': 9.0})
    # The kund is cut below the plaza; masonry steps (viewer) line the cut.
    spec['terrainPads'].append({'id': 'pad-kund', 'cx': kund_c[0], 'cy': kund_c[1], 'hx': 6.4, 'hy': 6.4, 'yaw': 0.0,
                                'z': round(z - 2.6, 3), 'feather': 2.0, 'carve': True})
    gc = gpt(-5.5, 0.0)
    spec['terrainPads'].append({'id': 'pad-ghat', 'cx': gc[0], 'cy': gc[1], 'hx': 5.5, 'hy': 10.5, 'yaw': round(ghat_yaw, 5), 'z': z, 'feather': 5.0})
    spec['clearZones'].append({'id': 'vrindavan', 'cx': (VR_PAD[0] + VR_PAD[2]) / 2, 'cy': (VR_PAD[1] + VR_PAD[3]) / 2,
                               'hx': (VR_PAD[2] - VR_PAD[0]) / 2, 'hy': (VR_PAD[3] - VR_PAD[1]) / 2, 'yaw': 0.0})
    # The precinct sits inside the base city's north-east alpine snow zone: keep its lawns and groves green.
    # The thaw line is organic, never a rectangle: rounded zones around the gardens, the ghat and the approach road,
    # each with a noise-broken edge (noiseL / noiseS metres of wander beyond the zone) and a soft local feather. The feather
    # stays moderate on purpose: the forest only plants snow-dusted firs where snow lies, so a very wide blend would
    # leave them standing on green grass.
    marg = [(133.0, 56.0), (137.0, 63.0), (140.6, 73.0), (143.4, 83.0), (146.4, y0)]
    spec['snowFreeZones'] = [
        {'id': 'vrindavan', 'cx': (VR_PAD[0] + VR_PAD[2]) / 2, 'cy': (VR_PAD[1] + VR_PAD[3]) / 2,
         'hx': (VR_PAD[2] - VR_PAD[0]) / 2 + 5.0, 'hy': (VR_PAD[3] - VR_PAD[1]) / 2 + 5.0, 'r': 21.0, 'yaw': 0.0,
         'feather': 13.0, 'noiseL': 30.0, 'noiseS': 12.0},
        {'id': 'vrindavan-ghat', 'cx': gc[0], 'cy': gc[1], 'hx': 12.0, 'hy': 15.0, 'r': 10.0, 'yaw': round(ghat_yaw, 5),
         'feather': 11.0, 'noiseL': 16.0, 'noiseS': 6.0},
        {'id': 'vrindavan-marg', 'points': [list(p) for p in marg], 'halfWidth': 4.5, 'feather': 8.0, 'noiseL': 14.0, 'noiseS': 5.0},
        # the meadow between the precinct and the base city's own snow line (x ~ 125): no stray sliver of snow in between
        {'id': 'vrindavan-west-meadow', 'cx': 129.0, 'cy': 108.0, 'hx': 13.0, 'hy': 32.0, 'r': 12.0, 'yaw': 0.0,
         'feather': 13.0, 'noiseL': 22.0, 'noiseS': 10.0},
    ]
    spec['clearZones'].append({'id': 'vrindavan-ghat', 'cx': gc[0], 'cy': gc[1], 'hx': 9.0, 'hy': 11.5, 'yaw': round(ghat_yaw, 5)})
    spec['paths'].append({
        'id': 'vrindavan-marg', 'tier': 2, 'surface': 'hexpaver', 'width': 3.4, 'activa': True, 'dream': True,
        'points': _catmull_rom_open(marg, segs=6),
    })
    spec['outdoorSeats'].extend(vr['seats'])
    return vr


# Café Neel Sarovar: a calm, modern-minimal white lakeside pavilion (lime plaster, vintage-blue steel joinery, one peacock-
# blue accent) on the Bhojtal south promenade of Lago Sereno, west of the Raj Niwas causeway (behind the hero view, clear
# of the palace island, the Scala Blu terrace and the Kawaguchiko sightline). Flat roofs only (a roof garden under a
# timber-slat pergola); the hall is entered straight from the promenade and opens through tall glazed bays onto a
# loggia and a very large teak verandah on piles over the lake.
NEEL_ANCHOR_X = -114.0          # promenade station the hall is centred on
NEEL_HALL = (-11.0, -11.0, 11.0, 0.0)          # local (u along the promenade, v towards the lake)
NEEL_VERANDAH = (-14.0, 0.0, 14.0, 12.0)
NEEL_JETTY = (-1.3, 12.0, 1.3, 17.0)
NEEL_COURT = (-19.5, -11.0, -11.0, 0.0)        # west garden court: fountain, juice kiosk, the side way to the verandah
NEEL_FLOOR_Z = -0.15            # 3 risers above the promenade; 1.2 m above the water
NEEL_ENTRY_GAP = 1.9            # promenade kerb to the hall's back wall (entrance apron and steps)


def _restaurant(spec: dict[str, Any]) -> dict[str, Any]:
    prom = next(p for p in spec['paths'] if p['id'] == 'south-promenade')
    line = LineString(prom['points'])
    d = line.project(Point(NEEL_ANCHOR_X, -128.0))
    p0, p1, pc = line.interpolate(d - 6.0), line.interpolate(d + 6.0), line.interpolate(d)
    yaw = math.atan2(p1.y - p0.y, p1.x - p0.x)
    nx, ny = -math.sin(yaw), math.cos(yaw)                   # towards the lake
    off = prom['width'] / 2 + NEEL_ENTRY_GAP - NEEL_HALL[1]
    cx, cy = pc.x + nx * off, pc.y + ny * off

    def at(u: float, v: float) -> list[float]:
        x, y = _rot(u, v, yaw)
        return [round(cx + x, 2), round(cy + y, 2)]
    z = NEEL_FLOOR_Z
    # Tables: [u, v, shape, chairs]. Round / square: chair bearings (deg, 0 = +u); long: chair offsets [du, dv] from the
    # table centre (each chair faces across the table); lounge: a low coffee table among built-in sofas (no chairs).
    # Hall rows keep the 2.4 m axial aisle from the promenade door to the lake bays; the verandah keeps its central aisle
    # to the jetty steps; every aisle is >= 1.4 m. Verandah zones: dining rounds under the slat pergola, a long communal
    # table and two lake-edge rounds under flat canvas shades, and a lounge at each end.
    tables = [[u, v, 'round', [45, 135, 225, 315]] for v in (-7.6, -3.6) for u in (-4.0, 4.0, 8.0)]
    tables += [[u, 2.1, 'square', [0, 180]] for u in (-10.5, -3.6, 3.6, 10.5)]
    tables += [[u, 6.3, 'round', [45, 135, 225, 315]] for u in (-6.5, -2.5, 2.5, 6.5)]
    tables += [[u, 10.0, 'round', [45, 135, 225, 315]] for u in (3.4, 7.0)]
    tables += [[-5.4, 10.0, 'long', [[du, dv] for dv in (-0.62, 0.62) for du in (-2.1, -0.7, 0.7, 2.1)]]]
    tables += [[u, 8.6, 'lounge', []] for u in (-11.6, 11.6)]
    # Diners: calm, sober, multicultural; seated at a table chair (index into tables / chair bearings). The figures share
    # two builds (dress, shirt on one body each), so body / outfit / look repeat on purpose.
    guests = [
        {'id': 'neel-g1', 'name': 'Kavita Joshi', 'heritage': 'indian', 'ageBand': 'senior_50s_60s', 'body': 'female', 'outfit': 'sober_dress', 'look': 'neel-dress', 'table': 7, 'chair': 0, 'activity': 'dining'},
        {'id': 'neel-g2', 'name': 'Prakash Joshi', 'heritage': 'indian', 'ageBand': 'senior_50s_60s', 'body': 'male_young', 'outfit': 'modern_shirt', 'look': 'neel-shirt', 'table': 7, 'chair': 1, 'activity': 'dining'},
        {'id': 'neel-g3', 'name': 'Yuna Park', 'heritage': 'east_asian', 'ageBand': 'young_adult', 'body': 'female', 'outfit': 'linen_dress', 'look': 'neel-dress', 'table': 12, 'chair': 1, 'activity': 'dining'},
        {'id': 'neel-g4', 'name': 'Grace Miller', 'heritage': 'american', 'ageBand': 'young_adult', 'body': 'female', 'outfit': 'sober_dress', 'look': 'neel-dress', 'table': 12, 'chair': 3, 'activity': 'dining'},
        {'id': 'neel-g5', 'name': 'Elena Conti', 'heritage': 'swiss_european', 'ageBand': 'middle_aged', 'body': 'female', 'outfit': 'sober_dress', 'look': 'neel-dress', 'table': 15, 'chair': 2, 'activity': 'dining'},
        {'id': 'neel-g6', 'name': 'Tomas Weber', 'heritage': 'swiss_european', 'ageBand': 'middle_aged', 'body': 'male_young', 'outfit': 'modern_shirt', 'look': 'neel-shirt', 'table': 15, 'chair': 3, 'activity': 'dining'},
        {'id': 'neel-g7', 'name': 'Imran Qureshi', 'heritage': 'indian', 'ageBand': 'young_adult', 'body': 'male_young', 'outfit': 'modern_shirt', 'look': 'neel-shirt', 'table': 16, 'chair': 1, 'activity': 'dining'},
    ]
    staff = [
        {'id': 'neel-s1', 'name': 'Sameer Khan', 'heritage': 'indian', 'ageBand': 'young_adult', 'body': 'male_young', 'outfit': 'modern_shirt', 'look': 'neel-shirt', 'pos': [0.9, 7.6], 'faceDeg': 180.0, 'activity': 'serving'},
        {'id': 'neel-s2', 'name': 'Anil Rao', 'heritage': 'indian', 'ageBand': 'middle_aged', 'body': 'male_young', 'outfit': 'modern_shirt', 'look': 'neel-shirt', 'pos': [-9.35, -5.4], 'faceDeg': 0.0, 'activity': 'counter'},
    ]
    r = {
        'id': 'neel-sarovar', 'name': 'Café Neel Sarovar', 'subtitle': 'Lakeside verandah café · chai, coffee, fresh juices and thalis',
        'center': [round(cx, 3), round(cy, 3)], 'yaw': round(yaw, 5), 'floorZ': z, 'groundZ': GROUND_Z, 'waterZ': spec['lake']['waterZ'],
        'hall': {'rect': list(NEEL_HALL), 'height': 5.2, 'roof': 'flat roof garden under a timber-slat pergola'},
        'verandah': {'rect': list(NEEL_VERANDAH), 'loggiaDepth': 4.2, 'pergola': [-8.0, 4.2, 8.0, 8.4]},
        'jetty': {'rect': list(NEEL_JETTY), 'landingZ': round(spec['lake']['waterZ'] + 0.28, 2)},
        'court': list(NEEL_COURT),
        'entrance': at(0.0, NEEL_HALL[1] - NEEL_ENTRY_GAP - prom['width'] * 0.25),
        'tables': tables, 'guests': guests, 'staff': staff,
        'seats': [{'id': 'neel-seat-verandah', 'label': 'Lakeside table', 'table': 14, 'chair': 2}, {'id': 'neel-seat-loggia', 'label': 'Loggia table', 'table': 9, 'chair': 1}],
        'menu': ['Masala chai', 'Kulhad chai', 'Filter coffee', 'Cold coffee', 'Fresh lime soda', 'Mango lassi', 'Sugarcane juice',
                 'Watermelon cooler', 'Poha and jalebi', 'Bhopali thali', 'Paneer tikka', 'Greek salad', 'Spinach and feta pie', 'Kulfi'],
        'palette': {'white': '#f6f1e7', 'vintageBlue': '#5f7f9c', 'monsoonBlue': '#7f93a3', 'peacockBlue': '#0f5f6e', 'teak': '#b07a45', 'brass': '#c99c3e'},
    }
    # Site bookkeeping: no wild forest or grass on the building, and the jetty boat.
    hu0, hv0, hu1, hv1 = NEEL_HALL[0] - 0.6, NEEL_HALL[1] - NEEL_ENTRY_GAP, NEEL_VERANDAH[2] + 0.6, NEEL_JETTY[3]
    zone = _local_rect_world(cx, cy, yaw, (min(hu0, NEEL_COURT[0] - 0.6), hv0, hu1, hv1))
    spec['clearZones'].append({'id': 'neel-sarovar', **zone})
    spec['boats']['mooredRowboats'].append({'color': 'wood', 'pos': at(2.75, 15.2), 'yaw': round(yaw + HALF_PI + 0.06, 4)})
    return r


def _cast() -> list[dict[str, Any]]:
    """Calm, sober, low-population resident cast: young adults, middle-aged residents and couples in their 50s-60s."""
    def r(i, name, heritage, age, body, outfit, home, route, pace=1.0, companion=None, activity='stroll'):
        d = {'id': f'res-{i:02d}', 'name': name, 'heritage': heritage, 'ageBand': age, 'body': body, 'outfit': outfit,
             'home': home, 'route': route, 'pace': pace, 'activity': activity}
        if companion:
            d['companion'] = companion
        return d
    return [
        r(1, 'Meera Sharma', 'indian', 'young_adult', 'female', 'saree_silk', 'vrindavan', 'vrindavan-parikrama', 0.92, activity='temple_visit'),
        r(2, 'Arjun Mehta', 'indian', 'middle_aged', 'male_sober', 'kurta_nehru', 'promenade', 'grand-promenade', 1.0),
        r(3, 'Savitri Iyer', 'indian', 'senior_50s_60s', 'female', 'saree_cotton', 'vrindavan', 'kund-circuit', 0.8, companion='res-04', activity='evening_walk'),
        r(4, 'Raghav Iyer', 'indian', 'senior_50s_60s', 'male_sober', 'kurta_shawl', 'vrindavan', 'kund-circuit', 0.8, companion='res-03', activity='evening_walk'),
        r(5, 'Lin Mei', 'east_asian', 'young_adult', 'female', 'linen_dress', 'market', 'market-loop', 1.05, activity='photography'),
        r(6, 'Chen Wei', 'east_asian', 'middle_aged', 'male_sober', 'smart_jacket', 'promenade', 'south-promenade', 1.0),
        r(7, 'Hana Sato', 'east_asian', 'senior_50s_60s', 'female', 'cardigan_trousers', 'sakura', 'viale-verde', 0.82, companion='res-08', activity='evening_walk'),
        r(8, 'Kenji Sato', 'east_asian', 'senior_50s_60s', 'male_sober', 'smart_jacket', 'sakura', 'viale-verde', 0.82, companion='res-07', activity='evening_walk'),
        r(9, 'Emily Carter', 'american', 'young_adult', 'female', 'kurti_jeans', 'cafe', 'cafe-loop', 1.08, activity='cafe'),
        r(10, 'David Carter', 'american', 'middle_aged', 'male_young', 'modern_shirt', 'thun', 'thun-avenue', 1.0, activity='stroll'),
        r(11, 'Anna Keller', 'swiss_european', 'middle_aged', 'female', 'sober_dress', 'thun', 'thun-avenue', 0.96, activity='gardening'),
        r(12, 'Lukas Meier', 'swiss_european', 'young_adult', 'male_young', 'alpine_knit', 'upper', 'upper-boulevard', 1.1),
        r(13, 'Giulia Rossi', 'swiss_european', 'senior_50s_60s', 'female', 'sober_dress', 'promenade', 'grand-promenade', 0.84, companion='res-14', activity='evening_walk'),
        r(14, 'Marco Rossi', 'swiss_european', 'senior_50s_60s', 'male_sober', 'sober_jacket', 'promenade', 'grand-promenade', 0.84, companion='res-13', activity='evening_walk'),
    ]


def _routes(spec: dict[str, Any], vr: dict[str, Any]) -> dict[str, list[list[float]]]:
    by_id = {p['id']: p for p in spec['paths']}

    def path(pid: str, step: int = 3) -> list[list[float]]:
        pts = by_id[pid]['points']
        return [[round(x, 2), round(y, 2)] for x, y in pts[::step]] + ([[round(pts[-1][0], 2), round(pts[-1][1], 2)]] if (len(pts) - 1) % step else [])
    kc, kh = vr['kund']['center'], vr['kund']['half'] + 1.6
    pc, ph = vr['parikrama']['center'], vr['parikrama']['half']
    return {
        'grand-promenade': path('grand-promenade', 4), 'south-promenade': path('south-promenade', 4),
        'viale-verde': path('viale-verde', 4), 'upper-boulevard': path('upper-boulevard', 4),
        'thun-avenue': path('west-loop-connector', 3),
        'kund-circuit': [[kc[0] - kh, kc[1] - kh], [kc[0] + kh, kc[1] - kh], [kc[0] + kh, kc[1] + kh], [kc[0] - kh, kc[1] + kh], [kc[0] - kh, kc[1] - kh]],
        'vrindavan-parikrama': [[pc[0] - ph[0], pc[1] - ph[1]], [pc[0] + ph[0], pc[1] - ph[1]], [pc[0] + ph[0], pc[1] + ph[1]],
                                [pc[0] - ph[0], pc[1] + ph[1]], [pc[0] - ph[0], pc[1] - ph[1]]],
        'market-loop': [[24.0, -15.5], [42.5, -15.5], [43.0, -6.5], [24.5, -6.0], [24.0, -15.5]],
        'cafe-loop': [[-44.0, -9.5], [-30.0, -9.5], [-27.0, -16.5], [-40.0, -19.0], [-52.0, -17.0], [-44.0, -9.5]],
    }


def _vehicles(spec: dict[str, Any]) -> dict[str, Any]:
    ax, ay, az = spec['activa']['spawn']
    by_id = {p['id']: p for p in spec['paths']}

    def kerb(pid: str, frac: float, side: float = 1.0) -> list[float]:
        """Parking spot just off the kerb of a path, facing along it."""
        p = by_id[pid]
        pts = p['points']
        i = max(0, min(len(pts) - 2, int(frac * (len(pts) - 1))))
        (x0, y0), (x1, y1) = pts[i], pts[i + 1]
        ln = math.hypot(x1 - x0, y1 - y0) or 1.0
        tx, ty = (x1 - x0) / ln, (y1 - y0) / ln
        off = side * (p['width'] / 2 + 1.1)
        return [round(x0 - ty * off, 2), round(y0 + tx * off, 2), GROUND_Z, round(math.atan2(tx, -ty), 4)]
    return {
        'bicycle': {'name': 'Lakeside Dutch Bicycle', 'key': 'J', 'spawn': [ax + 1.25, ay - 1.8, az], 'yaw': math.pi,
                    'maxSpeedKmh': 22.0, 'colors': {'celeste': '#9ed3d0', 'cream': '#efe6d2', 'forest': '#3f5a45'},
                    'extraSpawns': [kerb('west-loop-connector', 0.42, -1.0), kerb('vrindavan-marg', 0.2)]},
        'golfCart': {'name': 'Electric Garden Cart', 'key': 'U', 'spawn': [ax - 3.2, ay - 3.4, az], 'yaw': math.pi, 'seats': 4,
                     'maxSpeedKmh': 20.0, 'colors': {'pearl': '#f3eee3', 'sage': '#9db39c'},
                     'extraSpawns': [kerb('east-loop-connector', 0.9), kerb('south-promenade', 0.5)]},
        'policy': {'maxSpeedKmh': 42.0, 'pedestrianPriority': True, 'noCollisionsWithResidents': True, 'electricOrHuman': True},
    }


def _homes_directory(spec: dict[str, Any], designs: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    rows = [{
        'id': 'hero', 'title': 'Bungalow Part 2 · Villa Lago (Hero)', 'design': 'bungalow-part-2', 'flagship': True, 'isNew': False,
        'district': 'Lake Heart', 'boundary': 'open', 'center': [9.9, 9.9], 'yaw': 0.0, 'hero': True,
        # The hero home is the scene's own house: its walk spots stop at the upper floor, so the open roof terrace
        # (reached on foot by the grand stair and its roof door) gets its own directory jump.
        'terrace': {'pos': [15.0, 5.3, 7.23], 'yawDeg': 180.0, 'label': 'Roof Terrace'},
    }]
    districts = {'v-thun': 'Thun Lakeview Avenue', 'v-alpenrose-west': 'West Meadow', 'v-alpenrose-east': 'Upper Garden Row',
                 'v-alpenrose-cove': 'Pebble Cove',
                 'v-se-lake': 'South-East Lakeside Row', 'v-back': 'Upper Garden Row', 'v-santorini': 'Upper Garden Row',
                 'v-west-lake': 'West Lakefront', 'v-alpine-nw': 'South-West Alpine Shore', 'v-south-lake': 'South Shore',
                 'v-pebble': 'Pebble Cove'}
    for v in spec['villas']:
        slug = v.get('showcaseId')
        district = next((d for k, d in districts.items() if v['id'].startswith(k)), 'Lake City')
        e = designs.get(slug) if slug else None
        rows.append({
            'id': v['id'], 'title': v.get('title') or (e or {}).get('title') or v['id'].removeprefix('v-').replace('-', ' ').title() + ' Bungalow', 'design': slug or v.get('archetype'),
            'flagship': slug in FLAGSHIP_DESIGNS, 'isNew': slug in NEW_DESIGNS, 'district': district,
            'boundary': 'compound' if v.get('ownBoundary') else 'open', 'center': v['center'], 'yaw': v.get('yaw', 0.0),
            'walkIn': bool(e and e.get('walkFloors')),
            'floors': [{'floor': f['floor'], 'label': f.get('label') or ('Ground Floor', 'Upper Floor', 'Sky Terrace')[min(2, f['floor'])]}
                       for f in (e or {}).get('walkFloors', [])],
            'subtitle': (e or {}).get('subtitle', ''),
        })
    return rows


def _quests(spec: dict[str, Any], vr: dict[str, Any], villas: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    """The wholesome quest book. Every objective is a calm real-life activity: no violence, crime or adult content."""
    lm = {l['kind']: l for l in spec['landmarks']}
    cafe, pagoda = lm['loggia_cafe']['pos'], lm['pagoda']['pos']
    gazebo = [lm['tea_gazebo']['pos'][0] + 4.2, lm['tea_gazebo']['pos'][1]]       # the lawn landing of the pond gazebo
    campanile, belv = lm['campanile']['pos'], lm['belvedere']['pos']
    hk = spec['districts']['hokkaidoHill']
    tram = spec['districts']['sakuraTram']
    mand, kund, ghat = vr['mandir'], vr['kund'], vr['ghat']

    def door(vid: str, back: float = 3.2) -> list[float]:
        v = villas[vid]
        dx, dy = _rot(0.0, -(v['size'][1] / 2 + back), v['yaw'])
        return [round(v['center'][0] + dx, 2), round(v['center'][1] + dy, 2)]

    def stop(pos, label, radius=3.2):
        return {'pos': [round(pos[0], 2), round(pos[1], 2)], 'label': label, 'radius': radius}
    hx = (hk['x0'] + hk['x1']) / 2
    q: list[dict[str, Any]] = [
        # ---- Scenic deliveries --------------------------------------------------------------------------------------
        {'id': 'deliver-morning-chai', 'kind': 'delivery', 'chapter': 'Neighbourly Errands', 'title': 'Morning Chai Round',
         'item': 'chai', 'brief': 'Carry warm masala chai from the Bellagio chai corner to three neighbours before it cools.',
         'from': stop((-28.8, -11.2), 'Bellagio Sunset Chai Corner'), 'vehicle': 'scooter', 'parSeconds': 210,
         'stops': [stop(door('v-west-lake'), 'Villa Aurelia · West Lakefront gate', 4.0),
                   stop(door('v-alpenrose-west'), 'Alpenrose Lakehouse porch', 4.0),
                   stop(door('v-thun-kamal', 0.6), 'Kamal Niwas gate', 4.2)],
         'reward': {'stamps': 2, 'unlock': 'scooter-colour-sage'}},
        {'id': 'deliver-temple-flowers', 'kind': 'delivery', 'chapter': 'Neighbourly Errands', 'title': 'Marigolds for the Evening Aarti',
         'item': 'flowers', 'brief': 'Bring a basket of marigold and jasmine garlands from the lakeside market to the mandir before aarti.',
         'from': stop((33.2, -13.5), 'Open Lakeside Flower Market'), 'vehicle': 'bicycle', 'parSeconds': 260, 'window': [16.0, 19.5],
         'stops': [stop(gazebo, 'East Lotus Tea Gazebo (pick up jasmine)', 4.0), stop((147.6, VR_AXIS_Y), 'Vrindavan torana gate', 4.0),
                   stop(mand['aartiSpot'], 'Mandapa steps · hand the garlands to the pujari', 3.0)],
         'reward': {'stamps': 2, 'unlock': 'garland-basket'}},
        {'id': 'deliver-bookshop', 'kind': 'delivery', 'chapter': 'Neighbourly Errands', 'title': 'The Bookshop Lending Round',
         'item': 'books', 'brief': 'Deliver wrapped library books from the loggia bookshop to readers around the lake.',
         'from': stop((cafe[0], cafe[1] - 4.2), 'Bellagio Loggia Cafe & Bookshop'), 'vehicle': 'golfCart', 'parSeconds': 300,
         'stops': [stop((4.0, -20.4), 'Lakeside bench reader', 3.6),
                   stop(door('v-back-east'), 'Villa Aurelia · Upper Garden Row', 4.2), stop(door('v-alpenrose-east'), 'Alpenrose Lakehouse · Upper Row', 4.2)],
         'reward': {'stamps': 2, 'unlock': 'cart-colour-sage'}},
        # ---- Postcard photography -----------------------------------------------------------------------------------
        {'id': 'photo-golden-mandir', 'kind': 'photo', 'chapter': 'Postcards', 'title': 'Golden Hour at the Mandir',
         'brief': 'Photograph the marble shikhara mirrored in the lotus kund during golden hour.',
         'spot': stop((kund['center'][0] - 12.5, VR_AXIS_Y), 'West edge of Kamal Kund', 5.0),
         'lookAt': [mand['shikhara']['center'][0], VR_AXIS_Y, VR_Z + 9.0], 'toleranceDeg': 14.0, 'window': [16.5, 18.75],
         'reward': {'stamps': 1, 'postcard': 'golden-mandir'}},
        {'id': 'photo-kawaguchiko-peak', 'kind': 'photo', 'chapter': 'Postcards', 'title': 'Mirror Peak from Sakura Pier',
         'brief': 'Frame Monte Aurora and its reflection from the end of the sakura pier.',
         'spot': {**stop((36.0, -31.5), 'Kawaguchiko Sakura Pier', 4.0), 'onPier': True}, 'lookAt': [16.0, -210.0, 60.0], 'toleranceDeg': 12.0,
         'reward': {'stamps': 1, 'postcard': 'mirror-peak'}},
        {'id': 'photo-thun-avenue', 'kind': 'photo', 'chapter': 'Postcards', 'title': 'Lanterns of Thun Lakeview Avenue',
         'brief': 'Capture the glowing gate piers of the three new bungalows at dusk.',
         'spot': stop((-146.2, 27.0), 'Thun Lakeview Avenue', 5.0), 'lookAt': [-163.0, 27.0, 4.0], 'toleranceDeg': 20.0, 'window': [18.5, 21.5],
         'reward': {'stamps': 1, 'postcard': 'thun-lanterns'}},
        {'id': 'photo-flower-hill', 'kind': 'photo', 'chapter': 'Postcards', 'title': 'Rainbow Ribbons of the Flower Hill',
         'brief': 'Climb the Hokkaido flower hill and photograph the valley and lake below.',
         'spot': stop((hx, hk['y1'] - 3.0), 'Collina dei Fiori crest', 7.0), 'lookAt': [hx - 10.0, -60.0, 0.0], 'toleranceDeg': 22.0,
         'reward': {'stamps': 1, 'postcard': 'flower-hill'}},
        {'id': 'photo-raj-niwas', 'kind': 'photo', 'chapter': 'Postcards', 'title': 'Raj Niwas Across the Water',
         'brief': 'Photograph the lake palace glowing with evening lanterns from the south ghat.',
         'spot': stop((2.0, -127.5), 'Bhojtal Dakshin Ghat', 6.0), 'lookAt': [-46.0, -96.0, 6.0], 'toleranceDeg': 16.0, 'window': [17.5, 21.0],
         'reward': {'stamps': 1, 'postcard': 'raj-niwas-lanterns'}},
        # ---- Cultural rituals & quiet moments -----------------------------------------------------------------------
        {'id': 'ritual-temple-bells', 'kind': 'ritual', 'chapter': 'Quiet Rituals', 'title': 'Ring the Temple Bells at Aarti',
         'action': 'bell', 'brief': 'Ring the three brass bells of the mandapa as the evening aarti begins.',
         'targets': [stop(b, 'Brass bell', 1.6) for b in mand['bells']], 'window': [17.5, 20.0], 'reward': {'stamps': 2}},
        {'id': 'ritual-floating-diyas', 'kind': 'ritual', 'chapter': 'Quiet Rituals', 'title': 'Float Diyas on the Kund',
         'action': 'diya', 'brief': 'Light and set afloat a clay diya from each side of the lotus kund.',
         'targets': [stop(p, 'Kund step', 2.4) for p in kund['diyaSpots']], 'window': [17.5, 23.0], 'reward': {'stamps': 2, 'unlock': 'diya-trail'}},
        {'id': 'ritual-yamuna-aarti', 'kind': 'ritual', 'chapter': 'Quiet Rituals', 'title': 'Diyas on the Yamuna Ghat',
         'action': 'diya', 'brief': 'Send three leaf-boat diyas onto Lago Brienz from the ghat steps.',
         'targets': [stop(p, 'Ghat step', 2.6) for p in ghat['diyaSpots']], 'window': [17.5, 23.0], 'reward': {'stamps': 1}},
        {'id': 'ritual-cafe-pause', 'kind': 'ritual', 'chapter': 'Quiet Rituals', 'title': 'A Slow Cup by the Lake',
         'action': 'sit', 'brief': 'Sit for a quiet minute at the loggia cafe, the tea gazebo and a lakeside bench.',
         'targets': [stop((cafe[0], cafe[1] - 4.0), 'Loggia cafe table', 5.0), stop(gazebo, 'Tea gazebo seat', 5.0), stop((4.0, -21.8), 'Lakeside bench', 3.0)],
         'holdSeconds': 12, 'reward': {'stamps': 1}},
        {'id': 'ritual-jhula', 'kind': 'ritual', 'chapter': 'Quiet Rituals', 'title': 'The Flower Swing',
         'action': 'sit', 'brief': 'Sit on the flower-garlanded jhula in the kadamba grove and listen to the flute.',
         'targets': [stop(vr['jhula']['pos'], 'Jhula Mandap', 3.0)], 'holdSeconds': 15, 'reward': {'stamps': 1}},
        {'id': 'ritual-open-houses', 'kind': 'ritual', 'chapter': 'Quiet Rituals', 'title': 'Open-House Sunday',
         'action': 'tour', 'brief': 'Tour the sky terraces of the four new bungalows.',
         'targets': [{'villa': 'v-thun-kamal', 'floor': 2, 'label': 'Kamal Niwas sky terrace'},
                     {'villa': 'v-thun-serenissima', 'floor': 2, 'label': 'Villa Serenissima belvedere'},
                     {'villa': 'v-thun-akasha', 'floor': 2, 'label': 'Akasha sky terrace'},
                     {'villa': 'v-alpenrose-west', 'floor': 2, 'label': 'Alpenrose sky deck'}],
         'reward': {'stamps': 3, 'unlock': 'title-city-host'}},
        # ---- Peaceful time-trials & tours ---------------------------------------------------------------------------
        {'id': 'trial-boat-glide', 'kind': 'trial', 'chapter': 'Gentle Tours', 'title': 'Lago Sereno Boat Glide', 'mode': 'boat',
         'brief': 'Glide the rowing boat through the lantern buoys around the flower island. Smooth lines beat speed.',
         'checkpoints': [[-6.0, -40.0], [-24.0, -62.0], [-10.0, -88.0], [22.0, -92.0], [40.0, -70.0], [30.0, -44.0], [4.0, -38.0]],
         'radius': 6.5, 'parSeconds': 190, 'reward': {'stamps': 2}},
        {'id': 'trial-scooter-cruise', 'kind': 'trial', 'chapter': 'Gentle Tours', 'title': 'Grand Promenade Scooter Cruise', 'mode': 'scooter',
         'brief': 'Cruise the promenade at an unhurried pace: stay on the paving and pass every ribbon gate.',
         'checkpointsFromPath': {'path': 'grand-promenade', 'count': 9}, 'radius': 5.0, 'parSeconds': 150, 'reward': {'stamps': 2}},
        {'id': 'trial-flower-hill', 'kind': 'trial', 'chapter': 'Gentle Tours', 'title': 'Flower-Hill Climb', 'mode': 'walk',
         'brief': 'Walk from the Swiss garden steps to the crest of the flower hill.',
         'checkpoints': [[-12.0, 54.0], [-12.0, 73.5], [hx - 18.0, hk['y0'] + 2.0], [hx, (hk['y0'] + hk['y1']) / 2], [hx, hk['y1'] - 3.0]],
         'radius': 5.5, 'parSeconds': 170, 'reward': {'stamps': 2}},
        {'id': 'trial-tram-loop', 'kind': 'trial', 'chapter': 'Gentle Tours', 'title': 'Sakura Tram Loop', 'mode': 'tram',
         'brief': 'Ride the sakura tram for a full scenic loop and wave at the station.',
         'checkpoints': [tram['stationPos'], tram['trackPoints'][3], tram['trackPoints'][-4], tram['stationPos']],
         'radius': 16.0, 'parSeconds': 420, 'reward': {'stamps': 2, 'unlock': 'title-lake-wanderer'}},
        {'id': 'trial-bicycle-pilgrim', 'kind': 'trial', 'chapter': 'Gentle Tours', 'title': 'Bicycle to Vrindavan', 'mode': 'bicycle',
         'brief': 'Pedal from the hero bungalow along Viale Verde and the east loop to the torana gate.',
         'checkpoints': [[44.0, 40.5], [92.0, 38.0], [133.0, 41.0], [133.0, 56.0], [140.6, 73.0], [147.6, VR_AXIS_Y]],
         'radius': 5.5, 'parSeconds': 180, 'reward': {'stamps': 2}},
        {'id': 'trial-cart-heritage', 'kind': 'trial', 'chapter': 'Gentle Tours', 'title': 'Heritage Garden-Cart Tour', 'mode': 'golfCart',
         'brief': 'Drive guests slowly past the campanile, the ghat and the palace causeway.',
         'checkpointsFromPath': {'path': 'south-promenade', 'count': 8}, 'radius': 5.5, 'parSeconds': 210, 'reward': {'stamps': 2}},
    ]
    _ = (pagoda, campanile, belv)
    by_id = {p['id']: p for p in spec['paths']}
    for item in q:
        ref = item.pop('checkpointsFromPath', None)
        if ref:
            pts = by_id[ref['path']]['points']
            n = ref['count']
            item['checkpoints'] = [[round(pts[round(i * (len(pts) - 1) / (n - 1))][0], 2), round(pts[round(i * (len(pts) - 1) / (n - 1))][1], 2)] for i in range(n)]
        if 'checkpoints' in item:
            item['checkpoints'] = [[round(float(c[0]), 2), round(float(c[1]), 2)] for c in item['checkpoints']]
    return q


def _atmospheres() -> list[dict[str, Any]]:
    return [
        {'id': 'swiss-clear', 'label': 'Swiss Clear', 'grade': 'day', 'hour': 11.0, 'modes': {}},
        {'id': 'golden-hour', 'label': 'Golden Hour', 'grade': 'golden', 'hour': 17.4, 'modes': {}},
        {'id': 'monsoon-rain', 'label': 'Monsoon Rain', 'grade': 'overcast', 'hour': 15.0, 'modes': {'rain': True}},
        {'id': 'glacier-christmas', 'label': 'Glacier Winter · Snow & Christmas', 'grade': 'dusk', 'hour': 20.0, 'modes': {'glacier': True}},
        {'id': 'diwali', 'label': 'Diwali Festival of Lights', 'grade': 'night', 'hour': 20.5, 'modes': {'diwali': True}},
        {'id': 'aurora', 'label': 'Aurora Night', 'grade': 'aurora', 'hour': 23.0, 'modes': {'aurora': True}},
        {'id': 'vrindavan-story', 'label': 'Vrindavan · Ghibli Story Mode', 'grade': 'golden', 'hour': 17.0, 'modes': {'story': True}},
    ]


def _cinema(spec: dict[str, Any], vr: dict[str, Any], villas: dict[str, dict[str, Any]], neel: dict[str, Any]) -> dict[str, Any]:
    y0 = VR_AXIS_Y
    kc = vr['kund']['center']
    mc = vr['mandir']['center']
    gh = vr['ghat']

    def shot(pid, label, grade, eye, target, fov=42, **extra):
        return {'id': pid, 'label': label, 'grade': grade, 'rain': False, 'eye': [round(v, 2) for v in eye],
                'target': [round(v, 2) for v in target], 'fov': fov, **extra}
    tk, ts, ta = (villas[i]['center'] for i in ('v-thun-kamal', 'v-thun-serenissima', 'v-thun-akasha'))
    aw, ae = villas['v-alpenrose-west']['center'], villas['v-alpenrose-east']['center']
    postcards = [
        shot('dream_vrindavan_axis', 'Vrindavan · Torana to Shikhara', 'golden', (138.0, y0, 3.2), (mc[0] + 6, y0, 7.5), 46),
        shot('dream_mandir_kund_mirror', 'Krishna Mandir · Kund Reflection', 'golden', (kc[0] - 8.2, y0, 1.3), (mc[0] + 6, y0, 8.0), 44),
        shot('dream_mandir_aerial', 'Vrindavan Precinct Aerial', 'golden', (128.0, 40.0, 46.0), (kc[0] + 12, y0, 2.0), 44),
        shot('dream_mandapa_interior', 'Mandapa · Toward the Sanctum', 'dusk', (mc[0] - 7.4, y0, VR_Z + 3.1), (mc[0] + 7.0, y0, VR_Z + 3.0), 55),
        shot('dream_yamuna_ghat_aarti', 'Yamuna Ghat · Evening Aarti', 'dusk', (gh['center'][0] - 17.0, gh['center'][1] + 3.0, 3.0), (gh['center'][0] + 4.0, gh['center'][1] - 4.0, -0.6), 48),
        shot('dream_kadamba_story', 'Kadamba Kunj · Story Mode', 'golden', (166.2, 101.6, 1.15), (170.3, 104.8, 0.8), 40, story=True),
        shot('dream_thun_avenue', 'Thun Lakeview Avenue', 'golden', (-139.5, -8.0, 3.4), (-160.0, 30.0, 3.0), 46),
        shot('dream_kamal_niwas', 'Kamal Niwas · Lotus Haveli', 'golden', (tk[0] + 31.0, tk[1] - 9.0, 4.2), (tk[0], tk[1], 4.4), 40),
        shot('dream_serenissima', 'Villa Serenissima · Como Loggia', 'day', (ts[0] + 31.0, ts[1] + 8.0, 3.6), (ts[0], ts[1], 4.6), 40),
        shot('dream_akasha', 'Akasha Sky Pavilion', 'dusk', (ta[0] + 30.0, ta[1] - 6.0, 3.2), (ta[0], ta[1], 4.6), 40),
        shot('dream_thun_lake_gardens', 'Thun Lake Gardens from the Water', 'golden', (-206.0, 22.0, 5.5), (-166.0, 27.0, 4.0), 44),
        shot('dream_alpenrose_west', 'Alpenrose Lakehouse · West Meadow', 'day', (aw[0] + 9.0, aw[1] - 24.0, 3.0), (aw[0], aw[1], 4.0), 42),
        shot('dream_alpenrose_east', 'Alpenrose Lakehouse · Upper Row', 'golden', (ae[0] - 12.0, ae[1] - 24.0, 4.4), (ae[0], ae[1], 4.6), 42),
        shot('dream_raj_niwas_lanterns', 'Raj Niwas · Evening Lanterns', 'dusk', (-20.0, -132.0, 5.0), (-46.0, -96.0, 5.0), 40),
        shot('dream_surya_mahal_court', 'Surya Mahal · Fountain Court', 'golden', (191.0, 33.0, 2.2), (184.5, 26.0, 1.2), 52),
        shot('dream_city_panorama', 'Dream Lake City Panorama', 'golden', (-128.0, -186.0, 96.0), (20.0, -8.0, 2.0), 46),
    ]
    # Café Neel Sarovar (local frame: u along the promenade, v out over the lake; heights above the café floor).
    ncx, ncy = neel['center']
    nz = neel['floorZ']

    def nat(u: float, v: float, w: float) -> tuple[float, float, float]:
        x, y = _rot(u, v, neel['yaw'])
        return (ncx + x, ncy + y, nz + w)
    postcards += [
        shot('dream_neel_verandah', 'Café Neel Sarovar · Lakeside Verandah', 'golden', nat(-12.9, 1.3, 1.6), nat(6.0, 13.5, 0.7), 54),
        shot('dream_neel_interior', 'Café Neel Sarovar · The White Hall', 'day', nat(9.7, -10.2, 1.7), nat(-5.0, -1.2, 1.9), 62),
        shot('dream_neel_dusk', 'Café Neel Sarovar · Dusk from the Water', 'dusk', nat(10.0, 31.0, 1.6), nat(-1.0, 0.0, 2.6), 44),
    ]
    rails = [
        {'id': 'rail-vrindavan-procession', 'label': 'Vrindavan Procession (dolly)', 'kind': 'dolly', 'duration': 26.0, 'grade': 'golden',
         'keys': [{'t': 0.0, 'eye': [134.0, 60.0, 2.2], 'target': [150.0, y0, 4.0], 'fov': 44},
                  {'t': 0.3, 'eye': [147.0, y0, 2.0], 'target': [mc[0], y0, 7.5], 'fov': 42},
                  {'t': 0.62, 'eye': [kc[0] - 11.0, y0 + 9.5, 2.6], 'target': [mc[0] + 4, y0, 8.5], 'fov': 40},
                  {'t': 1.0, 'eye': [kc[0] + 11.5, y0, 2.4], 'target': [mc[0] + 6, y0, 9.5], 'fov': 38}]},
        {'id': 'rail-shikhara-orbit', 'label': 'Shikhara Orbit', 'kind': 'orbit', 'duration': 32.0, 'grade': 'golden',
         'center': [mc[0] + 2.0, y0, 7.0], 'radius': 34.0, 'height': 11.0, 'startDeg': 205.0, 'sweepDeg': 150.0, 'fov': 40},
        {'id': 'rail-thun-avenue-glide', 'label': 'Thun Avenue Glide (rail)', 'kind': 'rail', 'duration': 24.0, 'grade': 'dusk',
         'keys': [{'t': 0.0, 'eye': [-143.5, -10.0, 2.2], 'target': [-158.0, 6.0, 3.6], 'fov': 46},
                  {'t': 0.5, 'eye': [-144.6, 20.0, 2.4], 'target': [-162.0, 28.0, 4.0], 'fov': 44},
                  {'t': 1.0, 'eye': [-137.5, 46.0, 2.8], 'target': [-158.0, 52.0, 4.2], 'fov': 42}]},
        {'id': 'rail-lake-heart-pan', 'label': 'Lake Heart Slow Pan', 'kind': 'pan', 'duration': 30.0, 'grade': 'golden',
         'eye': [4.0, -22.5, 2.4], 'startDeg': 205.0, 'sweepDeg': 130.0, 'pitchDeg': -2.0, 'fov': 50},
    ]
    return {'postcards': postcards, 'rails': rails,
            'export': {'resolutions': [[1920, 1080], [2560, 1440], [3840, 2160]], 'fps': [24, 30, 60], 'aspectGuides': ['16:9', '2.39:1', '1:1', '9:16']}}


def build_dream_lake_city_spec(designs: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """Dream Lake City world spec. ``designs`` maps showcase slug -> baked entry (flagship + new designs)."""
    spec = copy.deepcopy(build_lake_city_spec())
    spec.update({'slug': SLUG, 'title': TITLE, 'version': 3, 'walkBounds': list(WALK_BOUNDS)})
    spec['terrainPads'] = []
    spec['clearZones'] = []
    spec['defaultHero'] = {'eye': [-78.0, -150.0, 36.0], 'target': [2.0, -36.0, 1.5], 'fov': 48, 'grade': 'golden'}

    spec['villas'] = [v for v in spec['villas'] if v['id'] not in REPLACED_BASE_VILLAS]
    _place_villas(spec, designs)
    villas = {v['id']: v for v in spec['villas']}
    vr = _vrindavan(spec)
    neel = _restaurant(spec)
    cinema = _cinema(spec, vr, villas, neel)
    spec['presets'].extend(cinema['postcards'])
    # inside Villa Azure the shared view looks back at the bare front door; here it looks into the furnished room
    for preset in spec['presets']:
        if preset['id'] == 'villa_azure_walkin':
            preset.update({'eye': [45.6, -141.6, 1.68], 'target': [46.6, -150.0, 1.3]})
    town = build_townscape(spec)
    stadium = build_stadium(spec)
    gokul = build_gokul(spec)
    # the waterfall garden between Vrindavan and Gokul, the lotus talab, and everyone who lives there
    gyan = build_krishna_gyan(spec, vr, gokul)

    spec['dream'] = {
        'enabled': True,
        'tagline': 'A calm, family-friendly open world of lakes, bungalows, palaces and a Vrindavan garden',
        'contentPolicy': {'familyFriendly': True, 'violence': False, 'crime': False, 'adultContent': False, 'weapons': False,
                          'substances': False, 'gambling': False},
        'flagshipDesigns': list(FLAGSHIP_DESIGNS), 'newDesigns': list(NEW_DESIGNS),
        'showcaseColliderFixes': copy.deepcopy(SHOWCASE_COLLIDER_FIXES),
        'vrindavan': vr,
        'restaurant': neel,
        'townscape': town,
        'stadium': stadium,
        'gokul': gokul,
        'mahals': {
            'rajNiwas': {'id': 'raj-niwas', 'center': spec['heritage']['tajLakePalace']['center'], 'yaw': spec['heritage']['tajLakePalace']['yaw'],
                         'size': spec['heritage']['tajLakePalace']['size'], 'living': True,
                         'features': ['courtyard_fountains', 'evening_lanterns', 'terrace_musicians_pavilion', 'floating_diyas', 'gallery_torans']},
            'suryaMahal': {'id': 'surya-mahal', 'center': spec['heritage']['leelaPalace']['center'], 'yaw': spec['heritage']['leelaPalace']['yaw'],
                           'living': True, 'features': ['courtyard_fountains', 'evening_lanterns', 'gallery_torans', 'rangoli_court']},
        },
        'cast': _cast(),
        'routes': _routes(spec, vr),
        'vehicles': _vehicles(spec),
        'homes': _homes_directory(spec, designs),
        'quests': _quests(spec, vr, villas),
        'atmospheres': _atmospheres(),
        'cinema': {'rails': cinema['rails'], 'postcardIds': [p['id'] for p in cinema['postcards']], 'export': cinema['export']},
        'progression': {
            'stampsName': 'Lake City Passport', 'chapterStamps': {'Quiet Rituals': 2, 'Gentle Tours': 4}, 'discoveryStampEvery': 4, 'ranks': [
                {'stamps': 0, 'title': 'New Neighbour'}, {'stamps': 5, 'title': 'Lakeside Local'}, {'stamps': 12, 'title': 'Garden Guide'},
                {'stamps': 20, 'title': 'Friend of Vrindavan'}, {'stamps': 30, 'title': 'Keeper of the Lake City'}],
            'unlocks': {'scooter-colour-sage': 'Sage scooter paint', 'cart-colour-sage': 'Sage garden cart', 'garland-basket': 'Marigold basket for the bicycle',
                        'diya-trail': 'Floating diya trail on Lago Sereno', 'title-city-host': 'Title: City Host', 'title-lake-wanderer': 'Title: Lake Wanderer'},
        },
        'fastTravel': [
            {'id': 'ft-hero', 'label': 'Hero Bungalow · Lake Heart', 'pos': [2.63, -15.2], 'yaw': 0.0},
            {'id': 'ft-market', 'label': 'Lakeside Market', 'pos': [33.2, -17.0], 'yaw': 0.0},
            {'id': 'ft-cafe', 'label': 'Loggia Cafe & Bookshop', 'pos': [-36.5, -9.6], 'yaw': 0.0},
            {'id': 'ft-thun', 'label': 'Thun Lakeview Avenue', 'pos': [-146.4, 16.0], 'yaw': 0.0},
            {'id': 'ft-vrindavan', 'label': 'Vrindavan Torana Gate', 'pos': [145.0, VR_AXIS_Y], 'yaw': -HALF_PI},
            {'id': 'ft-ghat', 'label': 'Yamuna Ghat', 'pos': vr['ghat']['approach'][1], 'yaw': vr['ghat']['yaw'] - HALF_PI},
            {'id': 'ft-surya', 'label': 'Surya Mahal', 'pos': [131.0, 26.0], 'yaw': -HALF_PI},
            {'id': 'ft-raj', 'label': 'Raj Niwas Causeway', 'pos': [-8.0, -127.0], 'yaw': 1.2},
            {'id': 'ft-neel', 'label': 'Café Neel Sarovar · Bhojtal Promenade', 'pos': neel['entrance'], 'yaw': neel['yaw']},
            {'id': 'ft-tram', 'label': 'Sakura Tram Station', 'pos': [-18.0, 116.2], 'yaw': 0.0},
            {'id': 'ft-flower-hill', 'label': 'Flower Hill', 'pos': [(spec['districts']['hokkaidoHill']['x0'] + spec['districts']['hokkaidoHill']['x1']) / 2,
                                                                  spec['districts']['hokkaidoHill']['y0'] - 2.0], 'yaw': 0.0},
        ] + town['fastTravel'] + stadium['fastTravel'] + gokul['fastTravel'] + gyan['fastTravel'],
    }
    return spec


def validate_dream_lake_city_spec(spec: dict[str, Any]) -> dict[str, Any]:
    """Base masterplan rules plus the Dream Lake City additions."""
    report = validate_lake_city_spec(spec)
    errors = list(report['errors'])
    d = spec.get('dream') or {}
    wb = box(*spec['walkBounds'])
    lake = Polygon(spec['lake']['polygon'])
    open_water = lake.difference(Polygon(spec['lake']['peninsula']))
    for isl in spec['lake']['islands']:
        open_water = open_water.difference(Polygon(isl['polygon']))
    waters = [lake] + [Polygon(lk['polygon']) for lk in spec.get('extendedLakes', [])] + \
        [Polygon(p['polygon']) for p in spec['majorPonds'] + spec['pocketPonds']]
    for rv in spec.get('aareRivers', []):
        waters.append(LineString(rv['points']).buffer(rv['width'] / 2))

    def dry(pt, margin=0.0) -> bool:
        p = Point(pt[0], pt[1])
        return all(w.distance(p) > margin or not w.contains(p) for w in waters) and not any(w.contains(p) for w in waters)

    policy = d.get('contentPolicy') or {}
    if not policy.get('familyFriendly') or any(policy.get(k) for k in ('violence', 'crime', 'adultContent', 'weapons', 'substances', 'gambling')):
        errors.append('Dream Lake City must stay 100% family-friendly (no violence, crime or adult content).')

    # Plots: inside the walkable world, on dry land, clear of every lake and of each other.
    zones = {z['id']: _obb_poly(z) for z in spec.get('clearZones', [])}
    plot_ids = [k for k in zones if k.startswith('plot-')]
    for k in plot_ids:
        zp = zones[k]
        if not wb.contains(zp):
            errors.append(f'{k} leaves the walk bounds.')
        if any(w.intersects(zp) for w in waters):
            errors.append(f'{k} touches water.')
        for other in plot_ids:
            if other > k and zones[other].intersects(zp):
                errors.append(f'{k} overlaps {other}.')
        for path in spec['paths']:
            if path['tier'] <= 3 and LineString(path['points']).buffer(path['width'] * 0.5).intersects(zp.buffer(-0.3)):
                errors.append(f"{k} is crossed by path {path['id']}.")
    vr = d.get('vrindavan') or {}
    if vr:
        vz = box(*vr['bounds'])
        if not wb.contains(vz):
            errors.append('Vrindavan precinct leaves the walk bounds.')
        if any(w.intersects(vz) for w in waters):
            errors.append('Vrindavan precinct plaza touches water (only the ghat may reach the lake).')
        for v in spec['villas']:
            if Point(v['center']).distance(vz) < 12.0:
                errors.append(f"Villa {v['id']} crowds the Vrindavan precinct.")
        tram = LineString(spec['districts']['sakuraTram']['trackPoints'])
        if tram.distance(vz) < 4.0:
            errors.append('Vrindavan precinct is too close to the tram track.')
        brienz = next(Polygon(lk['polygon']) for lk in spec['extendedLakes'] if 'brienz' in lk['id'])
        gh = vr['ghat']
        gx, gy = gh['center']
        nx, ny = math.cos(gh['yaw']), math.sin(gh['yaw'])
        if brienz.exterior.distance(Point(gx, gy)) > 0.6 or not brienz.contains(Point(gx + nx * 2.5, gy + ny * 2.5)) \
                or brienz.contains(Point(gx - nx * 2.5, gy - ny * 2.5)):
            errors.append('Yamuna ghat must straddle the Lago Brienz shoreline and descend into the lake.')
    if vr.get('sanctuary'):
        errors += check_krishna_gyan(spec)
    homes = d.get('homes') or []
    if sum(1 for h in homes if h.get('flagship')) < 4 or {h['design'] for h in homes if h.get('flagship')} != set(FLAGSHIP_DESIGNS):
        errors.append('All four approved flagship houses must be present in the homes directory.')
    if {h['design'] for h in homes if h.get('isNew')} != set(NEW_DESIGNS):
        errors.append('Every new bungalow design must be placed at least once.')

    # Cast: calm, sober, multicultural.
    cast = d.get('cast') or []
    heritages = {c['heritage'] for c in cast}
    ages = {c['ageBand'] for c in cast}
    if not {'indian', 'east_asian', 'american', 'swiss_european'} <= heritages:
        errors.append('Cast must include Indian, East Asian, American and European/Swiss residents.')
    if not {'young_adult', 'middle_aged', 'senior_50s_60s'} <= ages:
        errors.append('Cast must span young adults, middle-aged residents and couples in their 50s-60s.')
    if len(cast) > 18:
        errors.append('Cast must stay low-population (<= 18 residents).')
    ids = {c['id'] for c in cast}
    for c in cast:
        if c.get('companion') and c['companion'] not in ids:
            errors.append(f"Resident {c['id']} has an unknown companion.")
        if c['route'] not in (d.get('routes') or {}):
            errors.append(f"Resident {c['id']} has an unknown route {c['route']}.")
    for rid, pts in (d.get('routes') or {}).items():
        for p in pts:
            if not wb.contains(Point(p)) or not dry(p):
                errors.append(f'Route {rid} leaves dry walkable land at {p}.')
                break

    # Quests: wholesome kinds only; every objective reachable.
    banned = ('weapon', 'gun', 'shoot', 'fight', 'steal', 'rob', 'kill', 'attack', 'police', 'wanted', 'drug', 'alcohol', 'gambl', 'casino', 'heist')
    kinds = {'delivery', 'photo', 'ritual', 'trial'}
    seen_kinds = set()
    for q in d.get('quests') or []:
        seen_kinds.add(q['kind'])
        if q['kind'] not in kinds:
            errors.append(f"Quest {q['id']} has a non-wholesome kind {q['kind']}.")
        text = ' '.join(str(q.get(k, '')) for k in ('title', 'brief', 'item', 'action', 'mode')).lower()
        if any(b in text for b in banned):
            errors.append(f"Quest {q['id']} text violates the content policy.")
        pts = []
        if q['kind'] == 'delivery':
            pts = [q['from']['pos']] + [s['pos'] for s in q['stops']]
        elif q['kind'] == 'photo':
            pts = [] if q['spot'].get('onPier') else [q['spot']['pos']]
        elif q['kind'] == 'ritual':
            pts = [t['pos'] for t in q['targets'] if 'pos' in t]
            for t in q['targets']:
                if 'villa' in t and t['villa'] not in {v['id'] for v in spec['villas']}:
                    errors.append(f"Quest {q['id']} targets unknown villa {t['villa']}.")
        elif q['kind'] == 'trial':
            cps = q['checkpoints']
            if q['mode'] == 'boat':
                for c in cps:
                    if not open_water.buffer(-2.0).contains(Point(c)):
                        errors.append(f"Boat trial {q['id']} checkpoint {c} is not on open water.")
            elif q['mode'] != 'tram':
                pts = cps
        for p in pts:
            if not wb.buffer(0.5).contains(Point(p)):
                errors.append(f"Quest {q['id']} objective {p} is outside the walk bounds.")
            elif q.get('action') != 'diya' and not dry(p):
                errors.append(f"Quest {q['id']} objective {p} is in water.")
    if seen_kinds != kinds:
        errors.append(f'Quest book must cover deliveries, postcards, rituals and tours (found {sorted(seen_kinds)}).')
    for ft in d.get('fastTravel') or []:
        if not wb.contains(Point(ft['pos'])) or not dry(ft['pos']):
            errors.append(f"Fast-travel point {ft['id']} is not on dry walkable land.")
    for kind, veh in ((k, v) for k, v in (d.get('vehicles') or {}).items() if k != 'policy'):
        for sp in [veh['spawn']] + [e[:3] for e in veh.get('extraSpawns', [])]:
            if not dry(sp) or not wb.contains(Point(sp[0], sp[1])):
                errors.append(f'{kind} spawn {sp} is not on dry walkable land.')
        if veh['maxSpeedKmh'] > d['vehicles']['policy']['maxSpeedKmh']:
            errors.append(f'{kind} exceeds the calm speed policy.')

    report['ok'] = not errors
    report['errors'] = errors
    report['counts'].update({
        'newBungalowPlots': len(plot_ids), 'newBungalowDesigns': len(NEW_DESIGNS), 'residents': len(cast),
        'quests': len(d.get('quests') or []), 'postcards': len((d.get('cinema') or {}).get('postcardIds') or []),
        'cameraRails': len((d.get('cinema') or {}).get('rails') or []), 'fastTravel': len(d.get('fastTravel') or []),
    })
    return report


def dream_masterplan_svg(spec: dict[str, Any], width: int = 1120, height: int = 860) -> str:
    """Base masterplan drawing (made XML-safe) plus the Dream Lake City additions."""
    import re
    svg = masterplan_svg(spec, width, height)
    svg = re.sub(r'&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)', '&amp;', svg)
    xmin, ymin, xmax, ymax = -295.0, -275.0, 295.0, 175.0
    pad = 42.0
    scale = min((width - 2 * pad) / (xmax - xmin), (height - 2 * pad) / (ymax - ymin))
    ox = (width - (xmax - xmin) * scale) * 0.5
    oy = (height - (ymax - ymin) * scale) * 0.5

    def px(x: float, y: float) -> tuple[float, float]:
        return (ox + (x - xmin) * scale, oy + (ymax - y) * scale)

    def poly(pts, **attrs) -> str:
        a = ' '.join(f'{k.replace("_", "-")}="{v}"' for k, v in attrs.items())
        return '<polygon points="' + ' '.join(f'{px(x, y)[0]:.1f},{px(x, y)[1]:.1f}' for x, y in pts) + f'" {a}/>'

    def label(x, y, text, size=9.5, anchor='middle', fill='#3d2a1a', weight='600') -> str:
        X, Y = px(x, y)
        return (f'<text x="{X:.1f}" y="{Y:.1f}" font-family="Georgia, serif" font-size="{size}" font-weight="{weight}" '
                f'text-anchor="{anchor}" fill="{fill}" stroke="#fbf6ea" stroke-width="2.4" paint-order="stroke">{escape(text)}</text>')
    d = spec['dream']
    vr = d['vrindavan']
    out = ['<g id="dream-lake-city">']
    b = vr['bounds']
    out.append(poly([(b[0], b[1]), (b[2], b[1]), (b[2], b[3]), (b[0], b[3])], fill='#f0dfb8', stroke='#b8863a', stroke_width='1.4', opacity='0.92'))
    for g in vr['groves']:
        r = g['rect']
        out.append(poly([(r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3])], fill='#5f8f4c', opacity='0.75'))
    k = vr['kund']
    for half, fill in ((k['half'], '#d9c08a'), (k['waterHalf'] + 2.0, '#c9ae78'), (k['waterHalf'], '#3fa7a0')):
        c = k['center']
        out.append(poly([(c[0] - half, c[1] - half), (c[0] + half, c[1] - half), (c[0] + half, c[1] + half), (c[0] - half, c[1] + half)], fill=fill, stroke='#9a7a3e', stroke_width='0.6'))
    m = vr['mandir']
    jx, jy = m['jagati'][0] / 2, m['jagati'][1] / 2
    mc = m['center']
    out.append(poly([(mc[0] - jx, mc[1] - jy), (mc[0] + jx, mc[1] - jy), (mc[0] + jx, mc[1] + jy), (mc[0] - jx, mc[1] + jy)], fill='#fbf7ee', stroke='#b8863a', stroke_width='1.2'))
    sx, sy = px(*m['shikhara']['center'])
    out.append(f'<circle cx="{sx:.1f}" cy="{sy:.1f}" r="{3.1 * scale:.1f}" fill="#f6d98a" stroke="#a8742a" stroke-width="1.1"/>')
    gh = vr['ghat']
    gz = _obb_poly({'cx': gh['center'][0] - math.cos(gh['yaw']) * (gh['landLen'] - gh['waterLen']) / 2,
                    'cy': gh['center'][1] - math.sin(gh['yaw']) * (gh['landLen'] - gh['waterLen']) / 2,
                    'hx': (gh['landLen'] + gh['waterLen']) / 2, 'hy': gh['halfWidth'], 'yaw': gh['yaw']})
    out.append(poly(list(gz.exterior.coords)[:-1], fill='#e2c996', stroke='#9a7a3e', stroke_width='0.8', opacity='0.9'))
    out.append(label((b[0] + b[2]) / 2, b[3] + 6.5, 'Vrindavan Dham · Krishna Mandir, Kamal Kund & Yamuna Ghat', 10.5))
    for z in spec['clearZones']:
        if not z['id'].startswith('plot-'):
            continue
        zp = _obb_poly(z)
        out.append(poly(list(zp.exterior.coords)[:-1], fill='#f7efdc', stroke='#b0623c', stroke_width='1.2', opacity='0.95'))
    for v in spec['villas']:
        if not v.get('dream'):
            continue
        hw, hd = v['size'][0] / 2, v['size'][1] / 2
        hp = _obb_poly({'cx': v['center'][0], 'cy': v['center'][1], 'hx': hw, 'hy': hd, 'yaw': v['yaw']})
        out.append(poly(list(hp.exterior.coords)[:-1], fill='#c9743f', stroke='#6b3a1c', stroke_width='0.8'))
    out.append(label(-165.5, 68.5, 'Thun Lakeview Avenue', 10.5))
    out.append(label(-165.5, -14.0, 'Kamal Niwas · Villa Serenissima · Akasha Sky Pavilion', 8.2, weight='400'))
    for v in spec['villas']:
        if v.get('dream') and v['showcaseId'] == 'alpenrose-lakehouse':
            out.append(label(v['center'][0], v['center'][1] - 14.5, 'Alpenrose Lakehouse', 8.2, weight='400'))
    tx, ty = px(xmin + 14, ymax - 12)
    out.append(f'<text x="{tx:.1f}" y="{ty:.1f}" font-family="Georgia, serif" font-size="17" font-weight="700" fill="#3d2a1a" '
               f'stroke="#fbf6ea" stroke-width="3" paint-order="stroke">{escape(TITLE)} · Masterplan</text>')
    out.append('</g>')
    return svg.replace('</svg>', ''.join(out) + '</svg>')


__all__ = ['SLUG', 'TITLE', 'FLAGSHIP_DESIGNS', 'NEW_DESIGNS', 'build_dream_lake_city_spec', 'validate_dream_lake_city_spec',
           'dream_masterplan_svg', '_ellipse_poly']
