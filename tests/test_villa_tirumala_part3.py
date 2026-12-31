"""Comprehensive verification suite for Villa Tirumala Part 3 (`villa-tirumala-part-3`)."""
from __future__ import annotations

import hashlib
import json
import re
import zipfile
from pathlib import Path

import numpy as np
from shapely.geometry import LineString, Polygon, box

from floorforge.custom_plan import validate_custom
from floorforge.intent import fuse
from floorforge.part2_themes import WINDOW_THEMES
from floorforge.tirumala_7 import local_m
from floorforge.tirumala_12_shared import TEAK
from floorforge.villa_tirumala_part3_plan import (
    LIFT_SHAFT_FT,
    STAIR_WELL_FT,
    compile_villa_tirumala_part3_plan,
)

ROOT = Path(__file__).resolve().parents[1]
SAMPLE = ROOT / 'examples/gallery/villa-tirumala-part-3'
BRIEF = ROOT / 'examples/gallery/briefs/villa-tirumala-part-3.json'
CATALOG = ROOT / 'examples/gallery/catalog.json'
FT2 = 304.8 * 304.8


def _load_scene() -> dict:
    return json.loads((SAMPLE / 'scene.json').read_text(encoding='utf-8'))


def _load_building() -> dict:
    return json.loads((SAMPLE / 'building.json').read_text(encoding='utf-8'))


def test_exact_ground_partition_grand_master_store_and_kitchen():
    b = _load_building()
    g_spaces = {s['id']: s for s in b['spaces'] if s['floor'] == 0}
    polys = [Polygon(s['polygon']) for s in g_spaces.values()]
    total_sqft = sum(p.area for p in polys) / FT2
    assert abs(total_sqft - 2000.0) <= 0.05, f'Ground area = {total_sqft}'
    ids = list(g_spaces.keys())
    for i, p1 in enumerate(polys):
        for j in range(i + 1, len(polys)):
            assert p1.intersection(polys[j]).area < 1.0, (ids[i], ids[j])

    # Very grand Ground SW Master Suite Wing (344 sq ft: 256 sf Suite + 30.25 sf Dressing + 57.75 sf Spa Bath)
    master_sf = Polygon(g_spaces['master_bedroom']['polygon']).area / FT2
    dress_sf = Polygon(g_spaces['master_dressing']['polygon']).area / FT2
    mbath_sf = Polygon(g_spaces['master_bath']['polygon']).area / FT2
    assert abs(master_sf - 256.0) <= 0.05
    assert abs(dress_sf - 30.25) <= 0.05
    assert abs(mbath_sf - 57.75) <= 0.05
    assert abs(master_sf + dress_sf + mbath_sf - 344.0) <= 0.05

    # Completely Separate NW Formal Drawing Room (245 sf, flush to North wall y=0 with ZERO North gully!),
    # Common Bath (38.25 sf) between Drawing & Master entered from Living Hall,
    # Open Connected Great Room: Central Living Hall (307.25 sf) + NE Pooja Mandir + Open Double-Height Dining (110 sf)
    # + Widened Open Chef Kitchen (156 sf, ZERO dividing wall to Dining/Living!) + East Entrance Verandah (44 sf), expanded 52 sf Store Room
    assert 'outside_gully' not in g_spaces, 'North gully gap beside Drawing Room must be eliminated'
    assert abs(Polygon(g_spaces['drawing_room']['polygon']).area / FT2 - 245.0) <= 0.05
    assert g_spaces['drawing_room']['y_ft'] == [0.0, 14.0]
    assert abs(Polygon(g_spaces['east_verandah']['polygon']).area / FT2 - 44.0) <= 0.05
    assert abs(Polygon(g_spaces['powder_room']['polygon']).area / FT2 - 38.25) <= 0.05
    assert abs(Polygon(g_spaces['living_hall']['polygon']).area / FT2 - 307.25) <= 0.05
    assert abs(Polygon(g_spaces['dining_hall']['polygon']).area / FT2 - 110.0) <= 0.05
    assert abs(Polygon(g_spaces['kitchen']['polygon']).area / FT2 - 156.0) <= 0.05
    store_sf = Polygon(g_spaces['store']['polygon']).area / FT2
    assert store_sf >= 50.0, f'Store room must be expanded beyond Part 1 (35 sf), got {store_sf}'
    assert abs(store_sf - 52.0) <= 0.05

    # Verify separate Drawing Room doors, Common Bath door, ZERO Kitchen/Dining dividing wall, 5'0" Grand East Double Doors, NE Pooja Mandir & the olive kitchen defaults!
    g_ops = {o['id']: o for o in b['openings'] if o['floor'] == 0}
    assert set(g_ops['drawing_verandah_door']['connects']) == {'covered_entry', 'drawing_room'}
    assert set(g_ops['drawing_living_door']['connects']) == {'drawing_room', 'living_hall'}
    assert set(g_ops['powder_room_door']['connects']) == {'powder_room', 'living_hall'}
    assert 'kitchen_dining_portal' not in g_ops, 'Kitchen-Dining dividing wall must be removed for open connected layout'
    assert set(g_ops['east_grand_doors']['connects']) == {'east_verandah', 'living_hall'}
    sc = _load_scene()
    assert any(n.get('id') == 'living_hall/pooja-mandir/altar-base' for n in sc['nodes'])
    assert 'east_grand_doors' in sc.get('door_motion', {})
    fin_by_id = {g['id']: g for g in sc.get('finishOptions', [])}
    assert {fin_by_id[g]['default'] for g in ('platform', 'island', 'cabinets')} == {'olive'}


def test_vastu_and_civil_aligned_3floor_lift_shaft():
    b = _load_building()
    sc = _load_scene()
    lift_ids = {0: 'lift', 1: 'u_lift', 2: 's_lift'}
    ref_poly = None
    for f_idx, lid in lift_ids.items():
        sp = next((s for s in b['spaces'] if s['id'] == lid and s['floor'] == f_idx), None)
        assert sp is not None, f'Missing lift shaft {lid} on floor {f_idx}'
        assert sp['kind'] == 'lift-shaft'
        poly = Polygon(sp['polygon'])
        sqft = poly.area / FT2
        assert abs(sqft - 47.25) <= 0.05, f"the widened 6'9\" x 7' lift should be 47.25 sq ft, got {sqft}"
        if ref_poly is None:
            ref_poly = poly
        else:
            # Strict vertical alignment across Floors 0, 1, 2 (RCC shear core!)
            assert ref_poly.symmetric_difference(poly).area < 1.0

    # Vastu compliance: strictly inside heavy South/SW zone (y >= 33.0' > Brahmasthan south boundary 26.67')
    assert LIFT_SHAFT_FT == (16.0, 33.0, 22.75, 40.0)
    assert b['planning']['villaTirumalaPart3Spec']['liftClearDoorMm'] >= 900   # a wheelchair passes with room to spare
    assert LIFT_SHAFT_FT[1] >= 27.0

    # Brushed-steel elevator landing portals exist on ALL 3 floors + moving luxury lift cabin + lift_model metadata + rooftop overrun
    node_ids = {n['id'] for n in sc['nodes']}
    for f_idx in (0, 1, 2):
        assert f'lift-f{f_idx}/leaf-e' in node_ids
        assert f'lift-f{f_idx}/leaf-w' in node_ids
        assert f'lift-f{f_idx}/indicator-glow' in node_ids
    assert 'lift-cabin/floor' in node_ids
    assert 'vt3-lift-overrun-body' in node_ids
    lm = sc.get('lift_model')
    assert lm is not None and lm['id'] == 'vt3-lift'
    assert len(lm['floors']) == 3
    assert set(lm['cabin']['ids']) <= node_ids
    for fl in lm['floors']:
        assert set(fl['leftIds']) <= node_ids
        assert set(fl['rightIds']) <= node_ids


def test_first_floor_grand_home_icu_and_matching_raj_niwas_verandah():
    b = _load_building()
    sc = _load_scene()
    f1_spaces = {s['id']: s for s in b['spaces'] if s['floor'] == 1}
    # First-floor Grand Home ICU Hall (331.5 sq ft — like a spacious private hall!)
    icu_sf = Polygon(f1_spaces['u_home_icu']['polygon']).area / FT2
    assert icu_sf >= 320.0, f'F1 Home ICU should be hall-sized, got {icu_sf}'
    assert abs(icu_sf - 331.5) <= 0.05

    # Large First-Floor Open Terrace & Verandah (508.5 sq ft) with matching Raj Niwas Makrana + 16-tile lotus inlay!
    terr_sf = Polygon(f1_spaces['u_large_terrace']['polygon']).area / FT2
    assert abs(terr_sf - 508.5) <= 0.05
    f1_marble = [n for n in sc['nodes'] if n.get('id') == 'u-terrace-raj-niwas-marble' and n.get('floor') == 1]
    assert len(f1_marble) == 1 and f1_marble[0]['material'] == 't12-makrana'
    f1_lotus = [n for n in sc['nodes'] if n.get('owner') == 'u_large_terrace/raj-niwas' and n.get('floor') == 1]
    assert len(f1_lotus) >= 16, f'Expected 16-tile lotus inlay carpet on F1 verandah, found {len(f1_lotus)} nodes'

    # Glass sliding doors entering Verandah & Open Terrace from First-Floor Home ICU
    op_ids = {o['id'] for o in b['openings']}
    assert {'f1_icu_north_slider', 'f1_icu_east_slider', 'f1_icu_south_slider', 'living_verandah_slider'} <= op_ids

    # 3-position interactive profiling care bed on FIRST FLOOR (z >= H) facing TV wall
    bed_grp = next((g for g in sc.get('finishOptions', []) if g['id'] == 'bed'), None)
    assert bed_grp is not None and bed_grp['default'] == 'olive'
    assert len({o['id'] for o in bed_grp['options']}) >= 4
    H = sc['floor_height']
    bed_nodes = [n for n in sc['nodes'] if str(n.get('owner') or '') == 'u_home_icu/reclining-bed']
    assert len(bed_nodes) > 10
    assert all(n['floor'] == 1 and n['position'][2] >= H for n in bed_nodes)


def test_enlarged_sw_suite_and_se_guest_study_without_attached_bath():
    b = _load_building()
    sc = _load_scene()
    f1_spaces = {s['id']: s for s in b['spaces'] if s['floor'] == 1}
    # Enlarged SW Upper Suite (240 sq ft > Part 1's 187 sq ft)
    sw_sf = Polygon(f1_spaces['u_medium_bedroom']['polygon']).area / FT2
    assert sw_sf >= 235.0, f'SW upper suite must be enlarged above Part 1 (187 sf), got {sw_sf}'
    assert abs(sw_sf - 240.0) <= 0.05

    # SE Meditation Room converted to Small Guest & Study Bedroom (136 sf) with single bed + computer table, NO attached bath!
    gs_sf = Polygon(f1_spaces['u_guest_study']['polygon']).area / FT2
    assert abs(gs_sf - 136.0) <= 0.05
    gs_doors = [o for o in b['openings'] if o['floor'] == 1 and 'u_guest_study' in o.get('connects', [])]
    bath_ids = {s['id'] for s in b['spaces'] if s['kind'] == 'bathroom'}
    for d in gs_doors:
        assert not (set(d['connects']) & bath_ids), f'u_guest_study must NOT have an attached bathroom: {d}'
    gs_furn = {f['kind'] for f in sc.get('furniture', []) if f.get('room_id') == 'u_guest_study'}
    assert {'single-bed', 'computer-table'} <= gs_furn, gs_furn


def test_olive_glass_doors_and_windows_with_every_earlier_colour_kept():
    sc = _load_scene()
    win_grp = next((g for g in sc.get('finishOptions', []) if g['id'] == 'windows_theme'), None)
    assert win_grp is not None
    assert win_grp['default'] == 'olive'
    options = {o['id']: o for o in win_grp['options']}
    assert {'olive', 'cream', 'sage', 'original', 'monsoon_blue', 'lake_teal', 'warm_teak', 'bronze'} == set(options)
    assert 'Peacock blue' in options['original']['label']
    for o in win_grp['options']:
        mm = o.get('materialMap', {})
        assert {'p2-win-frame', 'p2-win-mullion', 'p2-slider-frame'} <= set(mm)
        for dest in mm.values():
            assert dest in sc['materials']
    # The previous peacock blue is the same pigment as before.
    peacock = WINDOW_THEMES['peacock_blue']['color']
    assert sc['materials'][options['original']['materialMap']['p2-win-frame']]['color'] == peacock
    # Both fixed windows AND moving glass slider door leaves must be mapped to live theme materials!
    themed_windows = [n for n in sc['nodes'] if n.get('material') in ('p2-win-frame', 'p2-win-mullion')]
    themed_slider_leaves = [n for n in sc['nodes'] if n.get('role') == 'door' and n.get('material') == 'p2-slider-frame']
    assert len(themed_windows) >= 100
    assert len(themed_slider_leaves) >= 40


def test_whole_house_themes_reach_every_finish_group_and_keep_the_previous_design():
    sc = _load_scene()
    presets = [p['id'] for p in sc['finishPresets']]
    assert presets == ['olive', 'cream', 'sage', 'original']
    for g in sc['finishOptions']:
        opts = {o['id']: o for o in g['options']}
        assert g['default'] == 'olive', g['id']
        assert set(presets) <= set(opts), g['id']
        for o in g['options']:
            assert set((o.get('materialMap') or {}).values()) <= set(sc['materials']), (g['id'], o['id'])
            for n in o.get('nodes', []):
                assert n['material'] in sc['materials'] and n['asset'] in sc['assets'], (g['id'], o['id'], n['id'])
                assert n['finishGroup'] == g['id'] and n['finishValue'] == o['id'], n['id']
    by_id = {g['id']: {o['id']: o for o in g['options']} for g in sc['finishOptions']}
    # The classic preset maps every pigment slot back to the material the first edition used.
    assert by_id['woods']['original']['materialMap']['vt3-wood'] == TEAK
    assert by_id['walls']['original']['materialMap']['t12-whitewash'] == 't12-whitewash-original'
    assert sc['materials']['t12-whitewash-original']['color'] == '#f7f5f0'
    # Default palette: oak, olive and warm whites, nothing loud.
    def saturation(hex_colour):
        rgb = [int(hex_colour[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        return (max(rgb) - min(rgb)) / max(max(rgb), 1e-6)
    for slot in by_id['fabrics']['olive']['materialMap'].values():
        colour = sc['materials'][slot].get('color')
        if colour:
            assert saturation(colour) <= 0.55, (slot, colour)


def test_boutique_beds_in_every_bedroom():
    sc = _load_scene()
    beds = next(g for g in sc['finishOptions'] if g['id'] == 'beds')
    rooms = ('master_bedroom', 'u_medium_bedroom', 'u_guest_study', 'u_caregiver')
    for theme in ('olive', 'cream', 'sage'):
        # The default option stands in the scene itself; the others wait in the option list.
        pool = sc['nodes'] if theme == beds['default'] else next(o for o in beds['options'] if o['id'] == theme)['nodes']
        names = {n['id'] for n in pool if n.get('finishGroup') == 'beds'}
        for room in rooms:
            for part in ('headboard', 'duvet', 'throw', 'bed-wainscot'):
                assert any(room in i and part in i for i in names), (theme, room, part)
    classic = next(o for o in beds['options'] if o['id'] == 'original')
    assert classic['nodes'], 'the cane beds of the first edition stay selectable'


def test_stair_has_even_steps_and_no_railing_beside_a_wall():
    b, sc = _load_building(), _load_scene()
    H = sc['floor_height']
    x0, y0, x1, y1 = STAIR_WELL_FT
    treads = {}
    for n in sc['nodes']:
        m = re.fullmatch(r'stair-([01])/(f\d|[sn][ew]-landing|top)-?(tread|nosing).*', n['id'])
        if m:
            v = np.array(sc['assets'][n['asset']]['vertices']) * n['scale'] + n['position']
            treads.setdefault(int(m.group(1)), set()).add(round(float(v[:, 2].max()), 3))
    for f, tops in treads.items():
        levels = [f * H] + sorted(tops)
        rises = np.diff(levels)
        assert len(rises) >= 17 and rises.max() - rises.min() <= 0.014, (f, rises.round(4))
        assert 0.14 <= rises.mean() <= 0.18
    # Every handrail, newel and pane stands on the open well, clear of the plaster on the outer sides.
    walls = [LineString([local_m(*p), local_m(*q)]).buffer(0.060) for p, q in
             (((x0, y0), (x0, y1)), ((x1, y0), (x1, y1)), ((x0, y1), (x1, y1)))]
    for n in sc['nodes']:
        if n.get('role') == 'railing' and str(n['owner']).startswith('stair'):
            v = np.array(sc['assets'][n['asset']]['vertices']) * n['scale'] + n['position']
            foot = box(v[:, 0].min(), v[:, 1].min(), v[:, 0].max(), v[:, 1].max())
            assert min(foot.distance(w) for w in walls) >= 0.60, n['id']
    # The top flight reaches the second floor between plaster walls, so it carries no guard at all.
    assert not [n['id'] for n in sc['nodes'] if n.get('role') == 'railing' and n['id'].startswith('stair-1/f3')]
    assert any(n['id'] == 'stair-1/f3-stair-wall' for n in sc['nodes'])


def test_upper_floor_furniture_never_sinks_and_zero_validation_issues():
    sc = _load_scene()
    H = sc['floor_height']
    sunk = sorted({
        n.get('owner') for n in sc['nodes']
        if n.get('role') in ('furniture', 'rug', 'decor', 'fixture')
        and isinstance(n.get('floor'), int) and n['floor'] >= 1
        and n['position'][2] < n['floor'] * H - 0.05
    })
    assert sunk == [], sunk
    payload = json.loads(BRIEF.read_text(encoding='utf-8'))
    b = compile_villa_tirumala_part3_plan(fuse(payload))
    r = validate_custom(b)
    assert r['errors'] == []
    assert r['warnings'] == []


def test_interactive_carport_gates_and_unified_main_doors():
    sc = _load_scene()
    gate_ids = {g['id'] for g in sc.get('gate_model', [])}
    assert {'east-walk-gate', 'east-sliding-car-gate', 'north-vehicle-gate'} <= gate_ids
    nids = {n['id'] for n in sc['nodes']}
    for gm in sc['gate_model']:
        assert gm['parts'], gm['id']
        for p in gm['parts']:
            assert p['ids'], gm['id']
            for nid in p['ids']:
                assert nid in nids, (gm['id'], nid)
    md = sc.get('door_motion', {}).get('main_double_doors', {})
    md_parts = md.get('parts') or (md.get('layers', [{}])[0].get('parts', []))
    assert len(md_parts) == 2, 'main_double_doors should open both leaves together'
    assert sc.get('walk', {}).get('arrival', {}).get('yaw_deg') == 90
    assert len(sc.get('walk', {}).get('floors', [])) == 3
    ctrl_ids = {c['id'] for c in sc.get('sliderControls', [])}
    assert {'carport_gates', 'main_doors', 'living_verandah_slider', 'f1_icu_north_slider'} <= ctrl_ids


def test_catalog_ordering_and_bundle_exports_sync():
    cat_ids = [e['id'] for e in json.loads(CATALOG.read_text(encoding='utf-8'))]
    # New samples are appended after the city walkthroughs. Keep their original order.
    city_start = cat_ids.index('bungalow-lake-city')
    assert cat_ids.index('villa-tirumala-part-3') < city_start
    assert cat_ids[city_start:city_start + 3] == ['bungalow-lake-city', 'dream-lake-city', 'gokul-vrindavan-dwarka']
    for fname in ('building.json', 'scene.json', 'model.glb', 'model.ifc', 'drawings.pdf', 'floorplans.dxf', 'FloorForge-export.zip', 'preview.html', 'tour.html'):
        p = SAMPLE / fname
        assert p.exists() and p.stat().st_size > 100, fname
    with zipfile.ZipFile(SAMPLE / 'FloorForge-export.zip') as zf:
        manifest = json.loads(zf.read('manifest.json').decode('utf-8'))
        files_map = manifest.get('files', {})
        if isinstance(files_map, dict):
            for name, digest_expected in files_map.items():
                if name == 'manifest.json':
                    continue
                expected = digest_expected['sha256'] if isinstance(digest_expected, dict) else digest_expected
                assert hashlib.sha256(zf.read(name)).hexdigest() == expected, name
        else:
            for entry in files_map:
                name = entry['path']
                if name == 'manifest.json':
                    continue
                assert hashlib.sha256(zf.read(name)).hexdigest() == entry['sha256'], name


def _world(sc, n):
    v = np.asarray(sc['assets'][n['asset']]['vertices'], float) * n['scale']
    a, b, c = n['rotation']
    rx = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    ry = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    rz = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    return v @ (rz @ ry @ rx).T + n['position']


def test_entrance_door_seals_and_service_door_sit_in_their_own_doorways():
    sc = _load_scene()
    frames = {}
    for n in sc['nodes']:
        if n['owner'] in ('main_double_doors', 'east_grand_doors', 'wash_east_door'):
            frames.setdefault(n['owner'], []).append((n, _world(sc, n)))
    for door, limit in (('main_double_doors', 5.2), ('east_grand_doors', 5.6), ('wash_east_door', 3.4)):
        pts = np.concatenate([v for _, v in frames[door]])
        assert (pts.max(0) - pts.min(0))[:2].max() < limit * 0.3048, door
        assert pts[:, 2].min() > -0.03 and pts[:, 2].max() < 2.75, door
    # The utility-yard door faces the street, so it starts closed and swings inwards.
    leaf = sc['door_motion']['wash_east_door']['layers'][0]
    assert leaf['initial'] == 0 and len(leaf['parts'][0]['ids']) == 7
    ids = {n['id'] for n in sc['nodes']}
    assert set(leaf['parts'][0]['ids']) <= ids


def test_skirting_boards_run_on_the_wall_faces():
    sc = _load_scene()
    boards = [n for n in sc['nodes'] if n['role'] == 'skirting']
    assert len(boards) >= 16 and len({n['owner'] for n in boards}) == len(boards)
    walls = {}
    for n in sc['nodes']:
        if n['role'] == 'wall':
            v = _world(sc, n)
            walls.setdefault(n['floor'], []).append((v.min(0), v.max(0)))
    for n in boards:
        v = _world(sc, n)
        base = n['floor'] * sc['floor_height']
        assert base < v[:, 2].min() < base + 0.01 and 0.09 < v[:, 2].max() - base < 0.11, n['owner']
        near = np.zeros(len(v), bool)
        for lo, hi in walls[n['floor']]:
            near |= np.all((v[:, :2] > lo[:2] - 0.013) & (v[:, :2] < hi[:2] + 0.013), axis=1)
        assert near.all(), n['owner']
