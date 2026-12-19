"""Regression tests for the published Lake City finish of Tirumala 11."""
import hashlib
import json
import math
import zipfile
from pathlib import Path

from shapely.geometry import Polygon

from floorforge.intent import fuse
from floorforge.layout import generate_layout
from floorforge.sample_projects import catalogue
from floorforge.tirumala_12 import WHITEWASH, COPING

ROOT = Path(__file__).resolve().parents[1]
GALLERY = ROOT / 'examples/gallery'
BASE, HOME = GALLERY / 'tirumala-11', GALLERY / 'tirumala-12'


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def test_starter_regenerates_the_exact_three_floor_plan():
    original = read(BASE / 'project.floorforge.json')
    project = read(HOME / 'project.floorforge.json')
    assert project['brief'] == dict(original['brief'], title='Tirumala 12')
    assert project['customPlan']['floors'] == original['customPlan']['floors']
    assert read(HOME / 'plan-reference.json')['floors'] == read(BASE / 'plan-reference.json')['floors']
    intent = fuse(project)
    record, = [r for r in catalogue() if r['id'] == 'tirumala-12']
    assert record['title'] == 'Tirumala 12' and record['basedOnSample'] == 'tirumala-11'
    assert record['planHash'] == intent['planHash'] == fuse(read(GALLERY / 'briefs/tirumala-12.json'))['planHash']
    base, home, rebuilt = read(BASE / 'building.json'), read(HOME / 'building.json'), generate_layout(intent)
    assert home['planning']['tirumala12'] and rebuilt['planning']['tirumala12']
    for key in ('plot', 'footprint', 'footprint_holes', 'floors', 'floor_plates', 'spaces',
                'walls', 'stairs', 'guards', 'roofs'):
        assert base[key] == home[key] == rebuilt[key], key
    assert home['openings'] == rebuilt['openings']
    assert [o for o in home['openings'] if o['id'] != 'kitchen_porch_window'] == base['openings']
    kpw, = [o for o in home['openings'] if o['id'] == 'kitchen_porch_window']
    assert kpw['wall_id'] == 'g-wall-16' and set(kpw['connects']) == {'work_bay', 'car_porch'}
    assert not read(HOME / 'review.json')['errors']
    assert read(HOME / 'review.json')['warnings'] == read(BASE / 'review.json')['warnings']


def test_alley_white_and_garden_furnishings():
    scene = read(HOME / 'scene.json')
    alley = (ROOT / 'web/viewer/src/lake-city/districts.js').read_text()
    assert f"const cWW = rgb('{WHITEWASH}')" in alley
    assert f"rgb('{COPING}')" in alley
    mats = scene['materials']
    context = scene['context']
    assert not context['lakeCitySurroundings'] and context['gardenFrontage'] and context['redHexPaths']
    reference = read(GALLERY / 'tirumala-10/scene.json')['context']
    for key in ('roads', 'north_colony_garden', 'east_basketball_court'):
        assert context[key] == reference[key]
    for n in scene['nodes']:
        if n['role'] in ('wall', 'parapet') and n['owner'] != 't7-boundary-east-south':
            assert mats[n['material']]['color'] == WHITEWASH
    assert mats['t12-coping']['color'] == COPING
    additions = [n for n in scene['nodes'] if n['id'].startswith('t12_')]
    owners = {n['owner'].split('/')[0] for n in additions}
    assert {'drawing_room', 'living_hall', 'dining_hall', 'kitchen', 'home_icu', 'caregiver',
            'master_bedroom', 'u_master_bedroom', 'u_medium_bedroom', 'u_study_meditation',
            's_office_tv_hall', 'u_dressing', 'u_en_suite', 'u_shared_bath', 'master_bath',
            'caregiver_bath', 'store', 'wash_area', 'verandah', 'u_large_terrace', 's_open_terrace'} <= owners
    assert {n['floor'] for n in additions if n['material'] == 't12_garden_pink'} == {0, 1, 2}
    assert any(n['owner'] == 'verandah/pendant' for n in additions)
    assert len(scene['vegetation']) > len(read(BASE / 'scene.json')['vegetation'])


def test_corner_flowers_and_preserved_verges():
    scene = read(HOME / 'scene.json')
    flowers = {n['owner'] for n in scene['nodes'] if n['id'].endswith('_petal') and
               n['owner'].startswith('t12_garden_')}
    boundary = {f't12_garden_gully_{i}' for i in range(3)} | {f't12_garden_arrival_{i}' for i in range(4)}
    corners = {'t12_garden_verandah_0', 't12_garden_north_1_0', 't12_garden_north_2_0'}
    assert flowers == boundary | corners
    plants = scene['vegetation']
    assert sum(p['id'].startswith('t12_garden_verge_') for p in plants) == 35
    assert sum(p['id'].startswith('t12_garden_border_') for p in plants) == 8
    for p in plants:
        if p.get('floor') in (1, 2) and p['species'] in ('rose_bush', 'bougainvillea_cascade', 'flower_clump'):
            assert p['id'].startswith(f"t12_garden_north_{p['floor']}_0_flowers_")


def test_ground_inlay_and_porch_are_surface_finishes():
    scene = read(HOME / 'scene.json')
    before = read(BASE / 'scene.json')
    nodes = {n['id']: n for n in scene['nodes']}
    assert not any('jhoola-screen' in n['owner'] for n in nodes.values())
    swing = [n['id'] for n in before['nodes'] if n['owner'] == 'verandah/jhoola']
    assert swing and all(key in nodes for key in swing)
    for original in before['nodes']:
        key = original['id']
        if key in ('verandah/wood-deck', 'verandah/central-entry-pad', 'car_porch/paving', *swing):
            active = {k: v for k, v in nodes[key].items() if k not in ('finishGroup', 'finishValue')}
            assert active == dict(original, material=nodes[key]['material'])
    tiles = [n for n in nodes.values() if n['owner'] == 'verandah/raj-niwas']
    assert len({tuple(n['position']) for n in tiles}) == 14
    assert {n['material'] for n in tiles} >= {'t12-lotus-jasper', 't12-lotus-gold', 't12-lotus-malachite'}
    assert nodes['verandah/wood-deck']['material'] == 't12-makrana'
    assert nodes['car_porch/paving']['material'] == 't12-flagstone'
    flagstone = scene['materials']['t12-flagstone']
    assert flagstone['kind'] == 'paver' and flagstone['color'] == '#cbc6bc' and flagstone['alt'] == '#7a7975'
    assert flagstone['roughness'] == 0.68 and flagstone['tile_m'] == [1.4, 1.4]
    plinth = scene['materials']['t12-flagstone-plinth']
    assert plinth['kind'] == 'stone' and plinth['color'] == '#d7c9b4'
    assert nodes['east_setback/paving']['material'] == 't11-hex-red'
    assert not any(n['owner'] in {'car_porch/hex-pavers', 'car_porch/brick-edging',
                                  'car_porch/limestone-line', 'car_porch/rectangular-paving',
                                  'car_porch/stone-border'} for n in nodes.values())
    porch_group = next(g for g in scene['finishOptions'] if g['id'] == 'porch')
    mahal_nodes = next(o['nodes'] for o in porch_group['options'] if o['id'] == 'mahal')
    paving = [n for n in mahal_nodes if n['owner'] == 'car_porch/rectangular-paving']
    border = [n for n in mahal_nodes if n['owner'] == 'car_porch/stone-border']
    assert {n['material'] for n in paving} == {f't12-raj-mahal-{i}' for i in range(5)}
    assert [n['material'] for n in border] == ['t12-raj-mahal-border']
    assert all(scene['materials'][n['material']]['kind'] == 'stone' for n in paving + border)
    for n in tiles + paving + border:
        assert n['role'] == 'detail' and scene['assets'][n['asset']]['closed']
    assert scene['gate_model'] == before['gate_model']
    assert scene['cameras']['car_porch']['hideCar']


def test_porch_and_step_variants_keep_the_same_walking_geometry():
    scene = read(HOME / 'scene.json')
    choices = {g['id']: g['options'] for g in scene['finishOptions']}
    def original(group):
        return next(o['nodes'] for o in choices[group] if o['id'] == 'original')
    old_paving = original('porch')
    assert any(n['material'] == 't12-porch-grout' for n in old_paving)
    assert sum(n['owner'] == 'car_porch/hex-pavers' for n in old_paving) == 4
    gold_paving = next(o['nodes'] for o in choices['porch'] if o['id'] == 'gold')
    assert sum(n['owner'] == 'car_porch/rectangular-paving' for n in gold_paving) == 4
    assert all(n['material'].startswith('t12-jaisalmer-gold-') for n in gold_paving)
    mahal_paving = next(o['nodes'] for o in choices['porch'] if o['id'] == 'mahal')
    slab = next(n for n in scene['nodes'] if n['id'] == 'car_porch/paving')
    for variant in (old_paving, gold_paving, mahal_paving):
        other = next(n for n in variant if n['id'] == slab['id'])
        assert slab == dict(other, finishValue='flagstone', material='t12-flagstone')
    old_steps = {n['id']: n for n in original('steps') if n['role'] in ('step', 'stair')}
    gold = [n for n in scene['nodes'] if n.get('finishGroup') == 'steps']
    assert {n['material'] for n in gold if not n['id'].startswith('verandah/')} == {'t12-jaisalmer-gold-0'}
    steps = [n for n in gold if n['role'] in ('step', 'stair')]
    cladding = [n for n in gold if n['role'] == 'detail' and n['owner'].startswith('stair-')]
    assert len(cladding) == 26
    arrivals = [n for n in cladding if n['scale'][2] > .1]
    assert {n['floor'] for n in arrivals} == {0, 1}
    for n in arrivals:
        assert math.isclose(n['position'][2] + n['scale'][2]/2, (n['floor']+1)*scene['floor_height'] + .009)
    assert len(steps) == len(old_steps) == 71
    assert sum(n['role'] == 'step' for n in steps) == 5
    bodies = {n['id'].removesuffix('-body') for n in steps if n['id'].endswith('-body')}
    treads = {n['id'].removesuffix('-tread') for n in steps if n['id'].endswith('-tread')}
    assert bodies == treads and len(bodies) == 33
    assert sum(k.endswith('-landing') for k in bodies) == 4
    assert {n['floor'] for n in steps if n['role'] == 'stair'} == {0, 1}
    for n in steps:
        stone = 't12-buff-gold' if n['id'] == 'verandah/porch-step' else 't12-jaisalmer-gold-0'
        assert n == dict(old_steps[n['id']], finishValue='gold', material=stone)
    assert 'gold_stairs' in scene['presentation']['cameraMenu']


def test_kota_grey_is_a_complete_optional_porch_finish():
    scene = read(HOME / 'scene.json')
    porch = next(g for g in scene['finishOptions'] if g['id'] == 'porch')
    assert porch['default'] == 'flagstone'
    options = {opt['id']: opt for opt in porch['options']}
    assert set(options) >= {'flagstone', 'mahal', 'kota', 'gold', 'original'}
    kota = options['kota']['nodes']
    cam = scene['cameras']['kota_porch']
    assert cam['finishChoices'] == {'porch': 'kota'}
    assert cam['hideCar'] and cam['openGates'] == ['north-vehicle-gate']
    assert not any(n.get('finishValue') == 'kota' for n in scene['nodes'])
    assert {n['id'] for n in kota if n['role'] != 'detail'} == {
        'car_porch/paving', 'north-vehicle-ramp', 'east-vehicle-ramp'}
    assert all(scene['assets'][n['asset']]['closed'] for n in kota)
    slab = next(n for n in scene['nodes'] if n['id'] == 'car_porch/paving')
    assert dict(slab, finishValue='kota', material='t12-kota-joint') in kota
    field = [n for n in kota if n['owner'] == 'car_porch/kota']
    assert {n['material'] for n in field} >= {'t12-kota-border', 't12-kota-ivory', 't12-kota-ochre'}
    stones = [n for n in field if n['material'][-1].isdigit()]
    assert all(scene['materials'][n['material']]['kind'] == 'kota' for n in stones)
    centres = set()
    for n in stones:
        vertices = scene['assets'][n['asset']]['vertices']
        for i in range(0, len(vertices), 8):
            x, y, _ = zip(*vertices[i:i+8])
            assert math.isclose(max(x)-min(x), .606) and math.isclose(max(y)-min(y), .606)
            centres.add((round(sum(x)/8, 3), round(sum(y)/8, 3)))
    assert len(centres) == 40


def test_driveway_courses_follow_both_ramps_and_verandah_levels():
    scene = read(HOME / 'scene.json')
    base = {n['id']: n for n in read(BASE / 'scene.json')['nodes']}
    nodes = {n['id']: n for n in scene['nodes']}
    for key in ('porch_arrival', 'verandah_step'):
        assert scene['cameras'][key]['openGates'] == ['north-vehicle-gate']
        assert scene['cameras'][key]['hideCar']
    porch = next(g for g in scene['finishOptions'] if g['id'] == 'porch')
    for opt in porch['options']:
        parts = {n['id']: n for n in opt['nodes']} if 'nodes' in opt else nodes
        for name in ('north-vehicle-ramp', 'east-vehicle-ramp'):
            ramp = parts[name]
            assert ramp == dict(base[name], material=ramp['material'], finishGroup='porch', finishValue=opt['id'])
            high, _, _, toe = scene['assets'][ramp['asset']]['vertices'][:4]
            axis = 0 if name.startswith('north') else 1
            slope = (toe[2] - high[2])/(toe[axis] - high[axis])
            paving = [n for n in parts.values() if n['owner'] == name]
            if opt['id'] == 'flagstone':
                assert len(paving) == 1
                assert paving[0]['material'] == 't12-flagstone'
                assert ramp['material'] == 't12-flagstone-plinth'
            else:
                assert len(paving) >= 4
            for n in paving:
                mesh = scene['assets'][n['asset']]
                assert mesh['closed'] and n['role'] == 'detail' and n['position'] == high
                assert n['finishValue'] == opt['id']
                for v in mesh['vertices']:
                    assert -.00001 <= v[2] - v[axis]*slope <= .0032
    for name in ('verandah/porch-step', 'verandah/east-coping'):
        top = base[name]['position'][2] + base[name]['scale'][2]/2
        cap = nodes[name]
        assert cap['material'] == 't12-buff-gold'
        assert nodes[name+'-face']['material'] == 't12-honey-riser'
        mesh = scene['assets'][cap['asset']]
        assert mesh['closed'] and len(mesh['vertices']) > 8
        assert math.isclose(max(v[2] for v in mesh['vertices']) + cap['position'][2], top)


def test_home_icu_profiling_bed_has_three_positions_and_one_frame():
    scene, base = read(HOME / 'scene.json'), read(BASE / 'scene.json')
    nodes = {n['id']: n for n in scene['nodes']}
    assert not any(n['owner'] == 'home_icu/bed' for n in nodes.values())
    for part in ('bed-base', 'bed-under-led', 'headboard', 'mattress', 'duvet', 'pillows'):
        assert 'home_icu/' + part not in nodes
    assert {'home_icu/nightstand-n', 'home_icu/patient-monitor', 'home_icu/bedside-lamp-n'} <= nodes.keys()
    for table, key in [('furniture', 'footprint'), ('colliders', 'polygon')]:
        before = {r['id']: r for r in base[table] if r['id'].startswith('home_icu/')}
        after = {r['id']: r for r in scene[table] if r['id'].startswith('home_icu/')}
        old, new = before.pop('home_icu/bed'), after.pop('home_icu/reclining-bed')
        assert before == after
        assert Polygon(old[key]).contains(Polygon(new[key]))
    assert 'care_bed' in scene['presentation']['cameraMenu']
    group = next(g for g in scene['finishOptions'] if g['id'] == 'careBed')
    assert {opt['id'] for opt in group['options']} == {'raised', 'relaxed', 'original'}
    heights = {}
    for option in group['options']:
        parts = {n['id']: n for n in option.get('nodes', scene['nodes'])}
        back, seat, thigh, calf = [parts['home_icu/reclining-bed-' + name + '-mattress']
                                  for name in ('back', 'seat', 'thigh', 'calf')]
        assert seat['position'][0] == nodes['home_icu/tv-55in']['position'][0]
        lengths = [max(v[1] for v in scene['assets'][n['asset']]['vertices']) -
                   min(v[1] for v in scene['assets'][n['asset']]['vertices']) for n in (back, seat, thigh, calf)]
        assert sum(lengths) > 2.0
        heights[option['id']] = back['position'][2]
        if option['id'] == 'original':
            assert all(n['rotation'][0] == 0 and n['position'][2] == seat['position'][2]
                       for n in (back, thigh, calf))
        else:
            assert back['rotation'][0] < 0 and thigh['rotation'][0] > 0 > calf['rotation'][0]
    assert heights['raised'] > heights['relaxed'] > heights['original']


def test_viewer_assets_and_slider_motion():
    scene, base = read(HOME / 'scene.json'), read(BASE / 'scene.json')
    nodes = {n['id']: n for n in scene['nodes']}
    assert len(nodes) == len(scene['nodes'])
    for n in nodes.values():
        assert n['material'] in scene['materials'] and n['asset'] in scene['assets']
        assert min(n['scale']) > 0
        assert all(math.isfinite(v) for v in n['position'] + n['scale'] + n['rotation'])
    for key in ('door_motion', 'sliderControls', 'walk', 'rooms', 'lawns'):
        assert scene[key] == base[key]
    for moving in scene['door_motion'].values():
        for part in moving.get('parts', []) + moving.get('layers', []):
            assert set(part['ids']) <= nodes.keys()
    tour = (HOME / 'tour.html').read_text()
    preview = (HOME / 'preview.html').read_text()
    for key in scene['presentation']['cameraMenu']:
        assert f'"{key}"' in tour and f'value="{key}"' in preview
        assert (HOME / 'renders' / (key + '.png')).is_file()
    assert (GALLERY / 'thumbnails/tirumala-12.png').read_bytes() == (HOME / 'renders/exterior.png').read_bytes()


def test_review_package_round_trip():
    checks = read(HOME / 'export-checks.json')
    assert checks['glb']['status'] == 'trimesh_reimport_pass'
    assert checks['dxf']['status'] == 'ezdxf_reimport_pass'
    assert checks['ifc']['status'] == 'STEP_reference_check_pass'
    with zipfile.ZipFile(HOME / 'FloorForge-export.zip') as bundle:
        assert bundle.read('manifest.json') == (HOME / 'manifest.json').read_bytes()
        for name, digest in read(HOME / 'manifest.json')['files'].items():
            data = bundle.read(name)
            assert data == (HOME / name).read_bytes()
            assert hashlib.sha256(data).hexdigest() == digest


def test_preferred_interiors_and_independent_original_finishes():
    scene = read(HOME / 'scene.json')
    groups = {g['id']: g for g in scene['finishOptions']}
    assert {k: g['default'] for k, g in groups.items()} == {
        'lounge': 'pearl', 'floors': 'ivory', 'wardrobes': 'sage',
        'platform': 'cream', 'island': 'cream', 'cabinets': 'original',
        'porch': 'flagstone', 'steps': 'gold', 'careBed': 'raised',
    }
    nodes = scene['nodes']
    for key, group in groups.items():
        default_nodes = [n for n in nodes if n.get('finishGroup') == key]
        assert default_nodes and {n['finishValue'] for n in default_nodes} == {group['default']}
        assert 'original' in {o['id'] for o in group['options']}
        for option in group['options']:
            if option['id'] == group['default']:
                assert 'nodes' not in option
                continue
            assert option['nodes']
            for n in option['nodes']:
                assert (n['finishGroup'], n['finishValue']) == (key, option['id'])
                assert n['material'] in scene['materials'] and n['asset'] in scene['assets']
    assert not any(n['owner'] == 'drawing_room/area-rug' for n in nodes)
    assert not any(n['id'] in {'t9-drawing-living-border', 'g-kitchen-border', 'g-dining-border'} for n in nodes)
    assert {n['material'] for n in nodes if n.get('finishGroup') == 'cabinets'} == {'t12_shared_kitchen_sage'}
    assert scene['materials']['t12_shared_kitchen_sage']['color'] == '#72988a'
    for group in ('platform', 'island'):
        assert {n['material'] for n in nodes if n.get('finishGroup') == group} == {'t12-cream-platform'}
    assert len([n for n in nodes if n['material'] == 't12-blond-cane']) == 16
    assert any(n['material'] == 't12-display' for n in nodes)
    assert any(n['id'].endswith('fridge-upper-door') and n['material'] == 't12-brushed-steel' for n in nodes)


def test_tile_pitches_and_original_floor_levels():
    scene = read(HOME / 'scene.json')
    nodes = scene['nodes']
    for room, pitch in [('living_hall', 1.2), ('drawing_room', 1.2), ('kitchen', 1.6),
                        ('dining_hall', 1.6), ('master_bedroom', 1.6), ('u_master_bedroom', 1.6),
                        ('s_office_tv_hall', 1.6)]:
        tiles = [n for n in nodes if n['id'].startswith(room + '/tile-')]
        assert tiles
        for node in tiles:
            asset = scene['assets'][node['asset']]
            assert asset['closed']
            x, y, z = zip(*asset['vertices'])
            assert max(max(x)-min(x), max(y)-min(y)) <= pitch-.003+1e-6
            assert math.isclose(max(z), .009 + node['floor']*scene['floor_height'])
    assert not any('/tile-' in n['id'] and 'bath' in n['owner'] and n.get('finishGroup') for n in nodes)


def test_no_green_balloon_planter_and_tailored_beds_and_modular_baths():
    scene = read(HOME / 'scene.json')
    nodes = {n['id']: n for n in scene['nodes']}
    # Green balloon planter under kitchen_porch_window must be removed while window craft remains
    assert not any(n.get('owner') == 'kitchen_porch_window/planter' for n in nodes.values())
    assert any(n.get('owner') == 'kitchen_porch_window' and n.get('role') == 'glass' for n in nodes.values())
    # All dressed beds use the flat-bottomed tailored pad mesh + sculpted bolster (no marshmallow/balloon cushions)
    assert 't12_private_bolster' in scene['assets']
    for room in ('master_bedroom', 'u_master_bedroom', 'u_medium_bedroom', 'caregiver'):
        assert nodes[f'{room}/mattress']['asset'] == 't12_private_tailored_pad'
        assert nodes[f'{room}/duvet']['asset'] == 't12_private_tailored_pad'
    # Caregiver bed-base must not intersect caregiver headboard
    cg_b, cg_h = nodes['caregiver/bed-base'], nodes['caregiver/headboard']
    assert (cg_b['position'][0] + cg_b['scale'][0] / 2.0) <= (cg_h['position'][0] - cg_h['scale'][0] / 2.0) + 0.005
    # North curtain in F1 master suite must sit strictly behind the headboard (zero 3D overlap)
    hb = nodes['u_master_bedroom/headboard']
    hb_xmax = hb['position'][0] + hb['scale'][0] / 2.0
    for side in ('L', 'R'):
        dr = nodes[f'u_master_bedroom/north-curtain/drape-{side}']
        assert (dr['position'][0] - dr['scale'][1] / 2.0) >= hb_xmax + 0.005
    # Legacy placeholder white sink cylinder discs removed from all baths, and every bath has a backlit mirror
    for bath in ('master_bath', 'caregiver_bath', 'u_en_suite', 'u_shared_bath'):
        assert any(n.get('owner') == bath and n.get('material') == 't12_bath_mirror' for n in nodes.values())
        assert not any(
            n.get('owner') == bath and n.get('material') == 'quartz_nano_white'
            and n.get('asset') == 'unit-cyl' and abs(n['scale'][0] - 0.18) < 0.02 and abs(n['scale'][2] - 0.11) < 0.02
            for n in nodes.values()
        )
    # u_shared_bath backlit shower niche must stay strictly West of shower-glass (zero glass clip)
    sb_glass = nodes['u_shared_bath/shower-glass']
    sb_glass_y_max = sb_glass['position'][1] + sb_glass['scale'][1] / 2.0
    for n in nodes.values():
        if n.get('owner') == 'u_shared_bath' and n.get('role') == 'cove' and n['position'][2] > scene['floor_height'] + 1.0:
            assert (n['position'][1] - n['scale'][0] / 2.0) >= sb_glass_y_max + 0.05


def test_vertex_accurate_3d_overlap_regression_and_master_suite_art():
    """Vertex-accurate 3D AABB regression test guarding baths, verandah drinks stand, sofas/curtains & F1 art."""
    import numpy as np

    scene = read(HOME / 'scene.json')
    assets = scene['assets']
    nodes = scene['nodes']
    H = scene['floor_height']

    def vertex_aabb(n):
        px, py, pz = n['position']
        sx, sy, sz = n['scale']
        rx, ry, rz = n.get('rotation', [0.0, 0.0, 0.0])
        cx, sx_r = math.cos(rx), math.sin(rx)
        cy, sy_r = math.cos(ry), math.sin(ry)
        cz, sz_r = math.cos(rz), math.sin(rz)
        Rx = np.array([[1, 0, 0], [0, cx, -sx_r], [0, sx_r, cx]])
        Ry = np.array([[cy, 0, sy_r], [0, 1, 0], [-sy_r, 0, cy]])
        Rz = np.array([[cz, -sz_r, 0], [sz_r, cz, 0], [0, 0, 1]])
        R = Rz @ Ry @ Rx
        a = assets.get(n.get('asset'))
        if a and a.get('vertices'):
            verts = np.array(a['vertices'], dtype=float).reshape(-1, 3)
            wc = ((verts * np.array([sx, sy, sz])) @ R.T) + np.array([px, py, pz])
            return tuple(float(v) for v in (*wc.min(axis=0), *wc.max(axis=0)))
        hx, hy, hz = abs(sx) / 2.0, abs(sy) / 2.0, abs(sz) / 2.0
        ex = abs(R[0, 0]) * hx + abs(R[0, 1]) * hy + abs(R[0, 2]) * hz
        ey = abs(R[1, 0]) * hx + abs(R[1, 1]) * hy + abs(R[1, 2]) * hz
        ez = abs(R[2, 0]) * hx + abs(R[2, 1]) * hy + abs(R[2, 2]) * hz
        return (px - ex, py - ey, pz - ez, px + ex, py + ey, pz + ez)

    def overlaps(a, b, tol=0.002):
        return (min(a[3], b[3]) - max(a[0], b[0]) > tol
                and min(a[4], b[4]) - max(a[1], b[1]) > tol
                and min(a[5], b[5]) - max(a[2], b[2]) > tol)

    def xy_gap(a, b):
        dx = max(0.0, max(a[0] - b[3], b[0] - a[3]))
        dy = max(0.0, max(a[1] - b[4], b[1] - a[4]))
        return math.hypot(dx, dy)

    boxes = [vertex_aabb(n) for n in nodes]

    # 1. All 4 baths: shower riser vs recessed niche & bottles, and faucet vs mirror/vessel basin
    for bath in ('master_bath', 'caregiver_bath', 'u_en_suite', 'u_shared_bath'):
        bn = [(nodes[i], boxes[i]) for i in range(len(nodes)) if str(nodes[i].get('owner', '')).split('/')[0] == bath]
        fl = bn[0][0]['floor']
        risers = [(n, b) for n, b in bn if 'brass' in n['material'] and n['role'] == 'fixture' and (b[5] - b[2]) >= 0.80]
        niches = [
            (n, b) for n, b in bn
            if n['material'] in ('t11-kitchen-quartzite', 'cove_led_warm', 't12_private_glaze', 't12_private_cotton')
            and (b[2] - fl * H) >= 1.20 and (b[5] - fl * H) <= 1.60
        ]
        for rn, rb in risers:
            for nn, nb in niches:
                assert not overlaps(rb, nb), f"{bath}: shower riser {rn['id']} overlaps niche {nn['id']}"
        for idx, (n1, b1) in enumerate(niches):
            for n2, b2 in niches[idx + 1:]:
                assert not overlaps(b1, b2), f"{bath}: niche part {n1['id']} overlaps {n2['id']}"
        mirrors = [(n, b) for n, b in bn if n['material'] == 't12_bath_mirror']
        basins = [(n, b) for n, b in bn if n['material'] == 'ceramic' and 0.82 <= (b[2] - fl * H) <= 0.90 and (b[3] - b[0]) >= 0.25]
        faucets = [(n, b) for n, b in bn if 'brass' in n['material'] and n['role'] == 'fixture' and 0.85 <= (b[2] - fl * H) <= 1.05 and (b[5] - b[2]) >= 0.08]
        for fn, fb in faucets:
            for mn, mb in mirrors:
                assert not overlaps(fb, mb), f"{bath}: faucet {fn['id']} overlaps mirror {mn['id']}"
            for bsn, bb in basins:
                assert not overlaps(fb, bb), f"{bath}: faucet {fn['id']} pierces basin {bsn['id']}"

    # 2. Verandah lounge chairs vs drinks stand (>= 5 cm air gap, zero overlap)
    stand_nodes = [(nodes[i], boxes[i]) for i in range(len(nodes)) if nodes[i].get('owner') == 'verandah/drinks-stand']
    assert stand_nodes
    for chair_owner in ('verandah/lounge-chair-1', 'verandah/lounge-chair-2', 'verandah/jhoola'):
        ch_nodes = [(nodes[i], boxes[i]) for i in range(len(nodes)) if nodes[i].get('owner') == chair_owner]
        assert ch_nodes
        min_gap = min(xy_gap(sb, cb) for _, sb in stand_nodes for _, cb in ch_nodes)
        assert min_gap >= 0.05, f'verandah/drinks-stand too close to {chair_owner}: gap={min_gap:.3f}m'
        for sn, sb in stand_nodes:
            for cn, cb in ch_nodes:
                assert not overlaps(sb, cb), f"{sn['id']} overlaps {cn['id']}"

    # 3. Sofas vs curtains and sofas vs adjacent accent chairs across all floors
    sofa_nodes = [(nodes[i], boxes[i]) for i in range(len(nodes)) if 'sofa' in str(nodes[i].get('owner', ''))]
    curtain_nodes = [(nodes[i], boxes[i]) for i in range(len(nodes)) if nodes[i].get('role') == 'curtain']
    chair_nodes = [(nodes[i], boxes[i]) for i in range(len(nodes)) if 'chair' in str(nodes[i].get('owner', ''))]
    for sn, sb in sofa_nodes:
        for cn, cb in curtain_nodes:
            if sn['floor'] == cn['floor']:
                assert not overlaps(sb, cb), f"Sofa {sn['owner']} overlaps curtain {cn['owner']}"
        for chn, chb in chair_nodes:
            if sn['floor'] == chn['floor']:
                assert not overlaps(sb, chb), f"Sofa {sn['owner']} overlaps chair {chn['owner']}"

    # 4. Tirumala 12 F1 u_master_bedroom north-wall botanical diptych balanced over exposed headboard pier
    drape_l = next(boxes[i] for i, n in enumerate(nodes) if n['id'] == 'u_master_bedroom/north-curtain/drape-L')
    north_frames = [
        boxes[i] for i, n in enumerate(nodes)
        if n.get('owner') == 'u_master_bedroom' and n.get('role') == 'wall-panel'
        and n.get('material') == 't11-teak-dark' and boxes[i][3] > 11.45 and (boxes[i][5] - boxes[i][2]) > 0.50
    ]
    assert len(north_frames) == 2, f'Expected matched botanical diptych on north pier, got {len(north_frames)}'
    y_lo = min(b[1] for b in north_frames)
    y_hi = max(b[4] for b in north_frames)
    assert abs(0.5 * (y_lo + y_hi) - 11.45) < 0.05
    assert drape_l[1] - y_hi >= 0.10

    # 5. General cross-owner zero-overlap across ALL furniture/curtain/decor on all floors
    furn_idxs = [i for i, n in enumerate(nodes) if n.get('role') in ('furniture', 'curtain', 'decor')]
    for ii in range(len(furn_idxs)):
        i = furn_idxs[ii]
        n1, b1 = nodes[i], boxes[i]
        o1 = str(n1.get('owner', ''))
        for jj in range(ii + 1, len(furn_idxs)):
            j = furn_idxs[jj]
            n2, b2 = nodes[j], boxes[j]
            if n1['floor'] != n2['floor']:
                continue
            o2 = str(n2.get('owner', ''))
            if o1 == o2:
                continue
            if (o1.endswith('/doors') and o2 == o1[:-6]) or (o2.endswith('/doors') and o1 == o2[:-6]):
                continue
            assert not overlaps(b1, b2, 0.002), f"F{n1['floor']} overlap: {o1} ({n1['id']}) x {o2} ({n2['id']})"
