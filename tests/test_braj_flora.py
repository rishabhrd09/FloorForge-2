"""The flowers of Braj (floorforge/braj_flora.py): every named flower where it belongs, nothing in a wall, a lane or the water."""
from __future__ import annotations

import json
import math
import re
from pathlib import Path

import pytest

pytest.importorskip('shapely')
from shapely.geometry import LineString, Point, Polygon, box  # noqa: E402
from shapely.ops import unary_union  # noqa: E402

from floorforge import braj_flora as bf  # noqa: E402
from floorforge.krishna_world_layout import build_krishna_world_spec, water_polygon  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
REALMS = {'gokul': (-72, -62, 118, 70), 'vrindavan': (-172, -66, -88, 112), 'mathura': (-96, -122, 38, -84), 'dwarka': (-332, -80, -236, 132)}
NAMED = {                                                                       # what the traditional descriptions name, realm by realm
    'gokul': {'genda', 'basanti', 'mogra', 'gudhal', 'tulsi', 'parijat', 'champa', 'kamal', 'kumud', 'lata', 'bel', 'gamlaTulsi', 'jharan', 'sarson', 'doob', 'jangli'},
    'vrindavan': {'genda', 'mogra', 'gudhal', 'tulsi', 'parijat', 'champa', 'kamal', 'kumud', 'jangli', 'doob', 'jharan', 'kans'},
    'mathura': {'jangli', 'gudhal', 'kans', 'parijat', 'champa', 'doob'},
    'dwarka': {'nariyal', 'champa', 'gudhal', 'genda', 'mogra', 'jangli'},
}


@pytest.fixture(scope='module')
def spec():
    return build_krishna_world_spec()


@pytest.fixture(scope='module')
def world(spec):
    return spec['krishnaWorld']


@pytest.fixture(scope='module')
def flora(world):
    return world['planting']['flora']


@pytest.fixture(scope='module')
def corner():
    from floorforge.dream_lake_city_layout import build_dream_lake_city_spec
    scene = json.loads((ROOT / 'examples/gallery/dream-lake-city/scene.json').read_text())
    return build_dream_lake_city_spec(scene['lakeCityWorld']['showcaseVillas']['villas'])


def rooted(flora):
    """(kind, x, y, scale) of everything that grows in the ground."""
    for kind, a in flora['beds'].items():
        assert len(a) % 3 == 0
        for i in range(0, len(a), 3):
            yield kind, a[i], a[i + 1], a[i + 2]
    yield from (tuple(t) for t in flora['trees'])


def everything(flora):
    yield from rooted(flora)
    for k, x, y, _z, s, _yaw in flora['set']:
        yield k, x, y, s


def test_every_flower_grows_in_every_realm_it_belongs_to(world, flora):
    for realm, (x0, y0, x1, y1) in REALMS.items():
        here = {k for k, x, y, _ in everything(flora) if x0 <= x <= x1 and y0 <= y <= y1}
        assert NAMED[realm] <= here, f'{realm} lacks {sorted(NAMED[realm] - here)}'


def test_the_drawn_kinds_are_the_named_kinds(flora, corner):
    js = (ROOT / 'web/viewer/src/dream-city/vrindavan-flora.js').read_text()
    for f in (flora, corner['dream']['vrindavan']['greenery']['flora']):
        for kind in bf.flora_counts(f):
            assert kind in bf.NAMES, kind
            assert re.search(rf'\b{kind}: {{ h:', js) or kind in js, f'{kind} has no model'


def test_deterministic(spec):
    again = build_krishna_world_spec()['krishnaWorld']['planting']
    assert json.dumps(again, sort_keys=True) == json.dumps(spec['krishnaWorld']['planting'], sort_keys=True)


def test_nothing_grows_in_buildings_lanes_or_water(world, flora):
    lanes = unary_union([LineString(r['points']).buffer(r['width'] / 2) for r in world['roads']])
    built, water = unary_union(bf._precincts(world)), water_polygon()
    from shapely.prepared import prep
    lanes, built, water = prep(lanes), prep(built), prep(water)
    planted = {(t[1], t[2]) for t in flora['trees']}
    for kind, x, y, _ in rooted(flora):
        p = Point(x, y)
        assert not lanes.intersects(p), f'{kind} on a lane at {x},{y}'
        assert not water.intersects(p), f'{kind} in the water at {x},{y}'
        if (x, y) not in planted:                                               # trees follow the wider rules of the layout
            assert not built.intersects(p), f'{kind} in a building at {x},{y}'


def test_people_and_cameras_keep_their_ground(spec, world, flora):
    from shapely.prepared import prep
    folk = prep(unary_union(bf.stations(world['living'], 0.6) + bf.cameras(spec['presets'], 1.0, 3.0)))
    for kind, x, y, _ in rooted(flora):
        assert not folk.intersects(Point(x, y)), f'{kind} at {x},{y} stands in somebody\'s place'


def test_the_courtyard_floor_of_nand_bhavan_stays_clear(world, flora):
    cx, cy = world['gokul']['house']['center']
    for kind, x, y, _ in everything(flora):
        assert math.hypot(x - (cx - 2.5), y - (cy - 3.8)) > 6.0, f'{kind} at {x},{y} crowds the makhan scene'


def test_lotus_floats_on_water_and_only_there(world, flora):
    river = water_polygon()
    ponds = [(bf._ellipse(*t['center'], t['rx'], t['ry'], 0.05), t['waterZ'], t['id']) for t in world['talabs']]
    q, (kx, ky) = world['vrindavan']['kund']['waterHalf'], world['vrindavan']['kund']['center']
    ponds.append((box(kx - q, ky - q, kx + q, ky + q), world['vrindavan']['kund']['waterZ'], 'kund'))
    ponds.append((Point(world['gyan']['fountain']['pos']).buffer(4.2), world['gyan']['z'] + 0.385 * world['gyan']['k'], 'fountain'))
    ponds.append((river, world['vrindavan']['ghat']['waterZ'], 'yamuna'))
    count = dict.fromkeys((p[2] for p in ponds), 0)
    for kind, x, y, z, _s, _yaw in flora['set']:
        if kind in bf.WATER_KINDS:
            home = [pid for shape, wz, pid in ponds if shape.contains(Point(x, y)) and abs(z - wz) < 0.02]
            assert home, f'{kind} at {x},{y},{z} lies dry'
            count[home[0]] += 1
    assert all(n >= 8 for n in count.values()), count


def test_numbers_stay_within_the_budget(flora, corner):
    n = sum(bf.flora_counts(flora).values())
    woods = sum(len(flora['beds'][k]) // 3 for k in bf.WOOD_KINDS)
    assert 6000 < n - woods < 12000 and 1500 < woods < 4000
    assert len(json.dumps(flora, separators=(',', ':'))) < 290_000
    f = corner['dream']['vrindavan']['greenery']['flora']
    assert 1200 < sum(bf.flora_counts(f).values()) < 3000
    assert len(json.dumps(f, separators=(',', ':'))) < 70_000
    for kind, a in flora['beds'].items():
        lo, hi = bf.GROWS[kind]
        assert all(lo * 0.9 <= s <= hi * 1.1 for s in a[2::3]), kind


def test_the_hills_are_wooded_and_the_valley_keeps_its_meadows(world, flora):
    w, (hx, hy) = flora['beds'], world['land']['hills']['center']
    trees = [(k, w[k][i], w[k][i + 1]) for k in bf.WOOD_KINDS for i in range(0, len(w[k]), 3)]
    assert len(w['tamal']) > len(w['arjun']) > len(w['palash']) > 300
    for x0, y0, x1, y1 in ((-220, 110, 120, 180), (-200, 200, 200, 600), (120, -200, 500, 150), (-200, -600, 200, -250)):      # Govardhan, north, east, south
        assert sum(1 for _, x, y in trees if x0 < x < x1 and y0 < y < y1) > 100, (x0, y0)
    for k, x, y in trees:                                                       # none on the valley floor between the villages and the river
        assert y > 78 or math.hypot((x - hx) * 0.86, (y - hy) * 1.06) > 200, f'{k} at {x},{y}'


def test_nothing_foreign_grows_in_braj(world, corner):
    foreign = {'sakura_blossom', 'palm_canary', 'italian_cypress', 'spruce', 'larch', 'swiss_pine'}
    vr = corner['dream']['vrindavan']
    for plants in (world['planting']['plants'], vr['greenery']['plants'], world['planting']['flora']['trees'], vr['greenery']['flora']['trees']):
        assert not foreign & {p[0] for p in plants}
    for name in ('vrindavan.js', 'vrindavan-sanctuary.js', 'vrindavan-nature.js', 'vrindavan-flora.js'):
        assert 'sakura' not in (ROOT / 'web/viewer/src/dream-city' / name).read_text().lower(), name


def test_the_dream_lake_city_corner(corner):
    d = corner['dream']
    vr, g = d['vrindavan'], d['gokul']
    f = vr['greenery']['flora']
    have = set(bf.flora_counts(f))
    assert {'genda', 'mogra', 'gudhal', 'tulsi', 'parijat', 'champa', 'kamal', 'kumud', 'lata', 'bel', 'jharan', 'jangli', 'doob', 'gamlaTulsi'} <= have
    lane = LineString(g['lane']['points']).buffer(g['lane']['width'] / 2)
    hx, hy = g['house']['center']
    solid = unary_union([lane, box(hx - 17, hy - 15, hx + 17, hy + 15), box(hx + 17, hy - 12, hx + 35, hy + 12), Point(g['banyan']['pos']).buffer(4.6)])
    water = unary_union([Polygon(corner['lake']['polygon']).buffer(0)] + [Polygon(q['polygon']).buffer(0) for q in corner['extendedLakes']])
    zone = unary_union([box(*g['bounds']), box(*vr['bounds']), box(*vr['sanctuary']['bounds'])]).buffer(18)
    for kind, x, y, _ in rooted(f):
        p = Point(x, y)
        assert not solid.contains(p) and not water.contains(p), f'{kind} at {x},{y}'
        assert zone.contains(p), f'{kind} at {x},{y} strays into the city'
    for kind, x, y, _ in everything(f):
        assert math.hypot(x - (hx - 2.5), y - (hy - 3.8)) > 6.0, f'{kind} crowds the makhan scene'


def test_garlands_hang_where_the_brief_asks_and_the_aangan_floor_stays_free(world, corner):
    for gokul, vr, flora in ((world['gokul'], world['vrindavan'], world['planting']['flora']),
                             (corner['dream']['gokul'], corner['dream']['vrindavan'], corner['dream']['vrindavan']['greenery']['flora'])):
        h, md = gokul['house'], vr['mandir']['mandapa']
        (hx, hy), (mx, my) = h['center'], md['center']
        ends = [(m[1 + k], m[2 + k], m[3 + k]) for m in flora['malas'] for k in (0, 3)]
        eave = [e for e in ends if abs(e[0] - hx) < 10 and abs(e[1] - hy) < 8]
        assert len(eave) == 48 and all(2.4 < e[2] < h['floorZ'] + h['verandahBeam'] for e in eave)
        assert len([e for e in ends if abs(e[0] - mx) < 6 and abs(e[1] - my) < 6]) == 24
        assert all(m[3] - m[7] > 1.95 and m[6] - m[7] > 1.95 for m in flora['malas']), 'a tall visitor walks under every garland'
        aangan = [(x - hx, y - hy) for _, x, y, _z in everything(flora) if abs(x - hx) < 9 and abs(y - hy) < 7]
        assert len(aangan) >= 6
        for u, v in aangan:
            assert math.hypot(u + 2.5, v + 3.8) > 6.0 and math.hypot(u - 5.9, v - 2.7) > 2.0, 'clear of the makhan mat and of the grain bed'
    k = world['khamba']
    x0, x1 = k['center'][0] - 6.5 * k['step'] - 1, k['center'][0] + 6.5 * k['step'] + 1
    assert sum(1 for m in world['planting']['flora']['malas'] if x0 <= m[1] <= x1 and -32 < m[2] < -5) >= 30


def test_the_postcards_look_over_low_flowers_and_dwarka_is_planted(spec, world, flora):
    low = {k for k, h in bf.HEIGHT.items() if h * bf.GROWS.get(k, (1, 1))[0] > 0.62}
    eyes = [(p['eye'], p['target']) for p in spec['presets'] if p['id'] in bf.OPEN_VIEWS]
    assert len(eyes) == 3 and low
    for kind, x, y, _ in everything(flora):
        for e, t in eyes:
            d, L = (x - e[0], y - e[1]), math.hypot(t[0] - e[0], t[1] - e[1])
            along = (d[0] * (t[0] - e[0]) + d[1] * (t[1] - e[1])) / L
            assert not (kind in low and 0.5 < along < 12 and math.hypot(*d) < 14 and along / math.hypot(*d) > 0.85), f'{kind} stands before the camera at {x},{y}'
    beds = world['dwarka']['planters']
    assert len(beds) >= 13
    for x, y, hx, hy in beds:
        assert sum(1 for k, a, b, _ in everything(flora) if abs(a - x) < hx and abs(b - y) < hy) >= 6
        assert not any(math.hypot(x - a, y - b) < 2.2 + min(hx, hy) for a, b in world['dwarka']['palms'] + world['dwarka']['stambhas'])
