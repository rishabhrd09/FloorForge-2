"""Nand Bhavan, the measured courtyard house of the Gokul sample (``floorforge/krishna_house_plan.py``): the plan follows the
walk-in design, every document shares one planHash, and the export steps of a gallery build run on it."""
import io
import json
import math

import pytest
import trimesh
from shapely.geometry import Point, Polygon

from floorforge.drawings import dxf_export, make_sheets, svg_sheet
from floorforge.exterior import exterior_review
from floorforge.ifc_export import export_ifc
from floorforge.intent import fuse
from floorforge.krishna_house_plan import TITLE, build_nand_bhavan_data, house_spec, nand_bhavan_drawings, nand_bhavan_project
from floorforge.model import canonical
from floorforge.scene import glb_bytes


@pytest.fixture(scope='module')
def docs():
    return build_nand_bhavan_data()


@pytest.fixture(scope='module')
def house():
    return house_spec()


def test_documents_agree_and_the_starter_project_reproduces_them(docs):
    p, intent, b, review, report, scene, stats = docs
    assert {d['planHash'] for d in (intent, b, review, report, scene)} == {b['planHash']}
    assert p['brief']['title'] == TITLE == b['brief']['title']
    # the two checks tests/test_sample_projects.py applies to every committed sample
    assert fuse({**p, 'brief': b['brief']})['planHash'] == b['planHash']
    browser = json.loads(json.dumps(p), parse_float=lambda s: int(float(s)) if float(s).is_integer() else float(s))
    assert fuse(browser)['planHash'] == b['planHash']
    assert (b['storeys'], b['brief']['bedrooms'], bool(b.get('rooftop')), b['brief']['parking']) == (1, 3, False, False)
    assert canonical(nand_bhavan_project()) == canonical(p)
    assert stats['nodes'] == len(scene['nodes']) and 300 < stats['nodes'] < 2500


def test_plan_follows_the_walk_in_design(docs, house):
    b = docs[2]
    hu, hv = house['half']
    assert Polygon(b['footprint']).bounds == (0, 0, 34000, 30000)
    spaces = {s['id']: s for s in b['spaces']}
    for room in house['rooms']:
        got = Polygon(spaces[room['id']]['clear']).bounds
        want = [(c + (hu, hv)[i % 2]) * 1000 for i, c in enumerate(room['rect'])]
        assert max(abs(g - w) for g, w in zip(got, want)) <= 100.5, room['id']
    assert Polygon(spaces['aangan']['clear']).bounds == (8000, 8000, 26000, 22000)
    # every opening of the design is there: same centre, width, sill and head
    walls = {w['id']: w for w in b['walls']}
    built = []
    for o in b['openings']:
        a, c = walls[o['wall_id']]['a'], walls[o['wall_id']]['b']
        f = (o['offset'] + o['width'] / 2) / math.dist(a, c)
        built.append((a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f, o))
    specs = [(w, o) for w in house['walls'] for o in w['openings']]
    assert len(built) == len(specs) == 36
    for w, spec in specs:
        f = spec['at'] / math.dist(w['a'], w['b'])
        x, y = ((w['a'][i] + (w['b'][i] - w['a'][i]) * f + (hu, hv)[i]) * 1000 for i in (0, 1))
        bx, by, o = min(built, key=lambda q: math.dist(q[:2], (x, y)))
        assert math.dist((bx, by), (x, y)) <= 50.5                     # outer walls: 400 mm instead of 500 mm about the same outside face
        assert (o['width'], o['sill'], o['sill'] + o['height']) == tuple(round(spec[k] * 1000) for k in ('w', 'sill', 'head'))
    gate = next(o for o in b['openings'] if o['kind'] == 'entry')
    assert gate['width'] == 2400 and walls[gate['wall_id']]['a'][1] == 200                       # faces south


def test_review_keeps_the_daylight_finding_as_a_stated_warning(docs):
    review = docs[3]
    assert review['status'] == 'preliminary_geometry_pass' and review['errors'] == []
    assert {w['code'] for w in review['warnings']} == {'LOW_DAYLIGHT'}
    assert all('%' in w['message'] and 'not a daylight compliance claim' in w['message'] for w in review['warnings'])


def test_scene_is_a_village_house_in_plan_coordinates(docs, house):
    b, scene = docs[2], docs[5]
    assert len({n['id'] for n in scene['nodes']}) == len(scene['nodes'])
    assert all(n['asset'] in scene['assets'] and n['material'] in scene['materials'] for n in scene['nodes'])
    words = ' '.join(f['kind'] for f in scene['furniture']).lower()
    assert 'chulha' in words and not any(w in words for w in ('television', 'refrigerator', 'sofa', 'car', 'bar-'))
    assert not {'downlight', 'glass', 'pipe-rack', 'gate', 'carport'} & {n['role'] for n in scene['nodes']}
    rooms = {s['id']: Polygon(s['clear']).buffer(5) for s in b['spaces']}
    for item in scene['furniture']:
        assert rooms[item['room_id']].covers(Polygon([(x * 1000, y * 1000) for x, y in item['footprint']])), item['id']
    # the open doors stand clear of the furniture
    ids = {n['id']: n for n in scene['nodes']}
    for o in b['openings']:
        if o['kind'] not in ('door', 'entry'):
            continue
        for part in scene['door_motion'][o['id']]['parts']:
            n = ids[part['ids'][0]]
            reach = o['width'] / 2000 - .04
            tip = Point(n['position'][0] + math.cos(n['rotation'][2]) * reach, n['position'][1] + math.sin(n['rotation'][2]) * reach)
            assert not any(Polygon(f['footprint']).buffer(.02).contains(tip) for f in scene['furniture']), o['id']


def test_leaves_and_shutters_close_over_their_openings(docs):
    b, scene = docs[2], docs[5]
    nodes = {n['id']: n for n in scene['nodes']}
    walls = {w['id']: w for w in b['walls']}
    moving = [o for o in b['openings'] if o['id'] in scene['door_motion']]
    assert len(moving) == len(scene['door_motion']) == 32                                      # 15 doors, the gate, 16 shuttered windows
    for o in moving:
        wall = walls[o['wall_id']]
        axis = 0 if abs(wall['a'][1] - wall['b'][1]) < 1 else 1
        start = (min(wall['a'][axis], wall['b'][axis]) + o['offset']) / 1000
        spans = []
        for part in scene['door_motion'][o['id']]['parts']:
            leaf = nodes[part['ids'][0]]
            xs = [v[0] for v in scene['assets'][leaf['asset']]['vertices']]
            turn = leaf['rotation'][2] + part['angle']
            assert abs(math.sin(turn) if axis == 0 else math.cos(turn)) < 1e-6                 # flat against the wall when closed
            c = math.cos(turn) if axis == 0 else math.sin(turn)
            ends = [part['pivot'][axis] + c * x for x in (min(xs), max(xs))]
            spans.append((min(ends), max(ends)))
        spans.sort()
        assert abs(spans[0][0] - start) < .06 and abs(spans[-1][1] - start - o['width'] / 1000) < .06, o['id']
        assert 0 <= spans[1][0] - spans[0][1] < .06, o['id']


def test_gallery_export_steps(docs, tmp_path):
    p, intent, b, review, report, scene, stats = docs
    plain = make_sheets(b, scene, report)
    sheets, pdf = nand_bhavan_drawings(b, scene, report)
    assert [s['id'] for s in sheets] == [s['id'] for s in plain] and pdf.startswith(b'%PDF')
    front = svg_sheet(next(s for s in sheets if s['id'] == 'A-201'), b)
    assert 'PARAPET' in front and front.count('>W1<') == 3
    model = trimesh.load(io.BytesIO(glb_bytes(scene)), file_type='glb', force='scene')
    assert len(model.graph.nodes_geometry) == len(scene['nodes'])
    assert dxf_export(b, scene, tmp_path / 'plan.dxf')['status'] == 'ezdxf_reimport_pass'
    ifc, check = export_ifc(b, scene)
    assert check['status'] == 'STEP_reference_check_pass' and ifc.count(b'IFCCOLUMN(') == stats['pillars'] == 24
    assert exterior_review(b)['protected_interior'] == 'unchanged'
    for doc in (p, intent, b, review, report, scene):
        assert json.loads(canonical(doc)) == json.loads(json.dumps(doc))
