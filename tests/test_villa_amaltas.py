"""Intent, opening, physical clearance and export regressions for Villa Amaltas."""
import hashlib
import json
import zipfile

from shapely.affinity import scale
from shapely.geometry import LineString, Point, Polygon

from floorforge.intent import fuse
from floorforge.layout import generate_layout
from floorforge.plan_geometry import geometry, plate
from floorforge.review import swing_sector, validate
from floorforge.sample_projects import catalogue, sample_file
from floorforge.stair_geometry import well
from floorforge.villa_amaltas import matches

SLUG = 'villa-amaltas'


def read(name):
    return json.loads(sample_file(SLUG, name+'.json').read_text())


def test_west_midrow_and_native_editable_project():
    building = read('building')
    record, = [i for i in catalogue() if i['id'] == SLUG]
    intent = fuse(read('project.floorforge'))
    assert intent['planHash'] == record['planHash'] == building['planHash']
    regenerated = generate_layout(intent)
    assert matches(regenerated)
    assert regenerated['walls'] == building['walls']
    assert regenerated['openings'] == building['openings']
    assert regenerated['floor_plates'] == building['floor_plates']
    assert Polygon(building['plot']).area == 12192 * 15240
    assert building['brief']['road_bearing_deg'] == 270
    assert [sum(r['floor'] == f and r['kind']=='bedroom' for r in building['spaces'])
            for f in range(3)] == [1,2,0]
    assert not read('review')['construction_ready']
    # Fitted geometry cannot survive a layout revision that invalidates its placements.
    regenerated['openings'][0]['width'] -= 100
    assert not matches(regenerated)


def test_sky_clearance_party_walls_access_and_stairs():
    b = read('building')
    review = validate(b)
    assert not review['errors'] and not review['warnings']
    graph = review['graph']
    routes = [
        ['lobby','living','dining','kitchen','wash'],
        ['lobby','g-stair','u-stair','s-stair','studio','meeting'],
        ['u-stair','landing','family','library','mandir'],
        ['living','drawing'], ['dining','court'], ['dining','garden-suite','g-north-bath'],
        ['family','east-suite','u-south-bath'], ['landing','west-suite','dressing','u-north-bath'],
    ]
    for path in routes:
        for a, c in zip(path, path[1:]):
            assert c in graph[a]
    wall = {w['id']:w for w in b['walls']}
    for o in b['openings']:
        a, c = (wall[o['wall_id']][key] for key in ('a','b'))
        assert not (a[0] == c[0] and a[0] in (90,12102)), o['id']
    rooms = {s['id']:s for s in b['spaces']}
    assert Polygon(rooms['kitchen']['clear']).bounds[2:] == (12012,11820)
    assert Polygon(rooms['wash']['clear']).centroid.x > Polygon(rooms['garden-suite']['clear']).centroid.x
    assert rooms['studio']['area_m2'] > 55
    for name in ('court','wash','duct'):
        space = rooms[name]
        assert space['drain'] and not space['roofed']
        sky = Polygon(space['clear']).buffer(-1)
        for f in (1,2):
            assert not plate(b,f).intersects(sky)
        for roof in b['roofs']:
            assert not geometry(roof['ceiling']).intersects(sky)
    for f,st in enumerate(b['stairs']):
        assert st['x'] + st['width'] == 12012
        assert st['flight_width'] == 1200
        assert st['riser_count']*st['riser_mm'] == b['brief']['floor_height_mm']
        if f:
            cut = well(st).buffer(-1)
            assert not plate(b,f).intersects(cut)
            assert not geometry(b['roofs'][f-1]['ceiling']).intersects(cut)


def test_furniture_footprints_do_not_cross_thresholds_or_swing_arcs():
    b, scene = read('building'), read('scene')
    rooms = {r['id']:Polygon(r['clear']) for r in b['spaces']}
    walls = {w['id']:w for w in b['walls']}
    obstacles = []
    for o in b['openings']:
        if o['kind'] in ('entry','door','glazed'):
            w = walls[o['wall_id']]
            line = LineString([w['a'],w['b']])
            span = LineString([line.interpolate(o['offset']+d) for d in (0,o['width'])])
            obstacles.append((o['id'],o['floor'],span.buffer(650,cap_style=2)))
            sweep = swing_sector(o,w,rooms)
            if sweep:
                obstacles.append((o['id'],o['floor'],sweep))
    for q in scene['furniture']:
        p = scale(Polygon(q['footprint']),1000,1000,origin=(0,0))
        assert rooms[q['room_id']].buffer(1).covers(p), q['id']
        for ident,f,shape in obstacles:
            if f == q['floor']:
                assert shape.intersection(p).area < 1, (q['id'], ident)
        obstacles.append((q['id'],q['floor'],p))
    for camera in scene['cameras'].values():
        if camera.get('enter_walk'):
            pt = Point(*[v*1000 for v in camera['position'][:2]])
            assert plate(b,camera['floor']).covers(pt)
            assert all(poly.distance(pt) > 270 for name,f,poly in obstacles
                       if f==camera['floor'] and '/' in name), camera['label']


def test_west_porch_coverage_and_operable_stair_front():
    b, scene = read('building'), read('scene')
    rooms = {room['id']: Polygon(room['clear']) for room in b['spaces']}
    assert rooms['verandah'].union(rooms['lobby']).bounds == (0, 0, 9252, 1550)
    assert rooms['lobby'].bounds == (4110, 0, 9252, 1550)
    nodes = {n['id']:n for n in scene['nodes']}
    assert scene['context']['style'] == 'mid-row'
    assert {'threshold','porch','entry'} <= set(scene['presentation']['cameraMenu'])
    cover = nodes['lobby-canopy']
    x,y,z = cover['position']
    w,d,h = cover['scale']
    assert x-w/2 <= 4.125 and x+w/2 >= 6.125 and y-d/2 <= -.90
    assert z-h/2 > 2.7
    assert 'porch-door-pull' in scene['door_motion']['g-stair-door']['ids']
    for f, prefix in enumerate(('g','u','s')):
        panes = [n for n in nodes.values() if n['owner'] == prefix+'-stair-light' and n['role']=='glass']
        assert len(panes)==2 and all(n['material']=='frosted' for n in panes)
        sliding = min(panes,key=lambda n:n['position'][0])
        for course in range(3):
            piece = nodes[f'stair-stone-{f}-{course}']
            assert piece['position'][0]-piece['scale'][0]/2 >= sliding['position'][0]+sliding['scale'][0]/2
    assert all(n['material']!='timber' for n in nodes.values() if n['role']=='gate')
    gate = next(g for g in scene['gate_model'] if g['id']=='exterior-vehicle-gate')
    for i,part in enumerate(gate['parts']):
        assert f'bronze-gate-backing-{i}' in part['ids']


def test_material_swaps_and_archive_integrity():
    scene = read('scene')
    nodes = {n['id']:n for n in scene['nodes']}
    assert len(nodes)==len(scene['nodes'])
    assert {'studio/eight-seat-bench','kitchen/east-hob-run','wash/laundry','verandah/jhula'} <= {
        item['id'] for item in scene['furniture']}
    assert all(n['material'] in scene['materials'] and n['asset'] in scene['assets'] for n in nodes.values())
    assert {p['id'] for p in scene['finishPresets']}=={'sandalwood','monsoon'}
    swapped=set()
    for group in scene['finishOptions']:
        a,b = group['options']
        assert a['materialMap'].keys()==b['materialMap'].keys()
        assert not swapped.intersection(a['materialMap'])
        for name,target in b['materialMap'].items():
            assert scene['materials'][target]['color']!=scene['materials'][name]['color']
            swapped.add(name)
    for f in (0,1,2):
        assert len({n['material'] for n in nodes.values() if n['floor']==f} & swapped)>14
    with zipfile.ZipFile(sample_file(SLUG, 'FloorForge-export.zip')) as pack:
        for name,digest in read('manifest')['files'].items():
            assert hashlib.sha256(pack.read(name)).hexdigest()==digest
            assert sample_file(SLUG, name).read_bytes()==pack.read(name)
