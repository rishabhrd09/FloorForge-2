"""Comprehensive verification suite for Villa Tirumala Part 3 (`villa-tirumala-part-3`)."""
from __future__ import annotations

import hashlib
import json
import zipfile
from pathlib import Path

from shapely.geometry import Polygon

from floorforge.custom_plan import validate_custom
from floorforge.intent import fuse
from floorforge.villa_tirumala_part3_plan import (
    LIFT_SHAFT_FT,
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

    # Verify separate Drawing Room doors, Common Bath door, ZERO Kitchen/Dining dividing wall, 5'0" Grand East Double Doors, NE Pooja Mandir & Olive Granite/Warm Wood Kitchen defaults!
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
    assert fin_by_id['platform']['default'] == 'olive_granite'
    assert fin_by_id['island']['default'] == 'olive_granite'
    assert fin_by_id['cabinets']['default'] == 'warm_wood'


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
        assert abs(sqft - 42.0) <= 0.05, f'6x7 lift should be 42 sq ft, got {sqft}'
        if ref_poly is None:
            ref_poly = poly
        else:
            # Strict vertical alignment across Floors 0, 1, 2 (RCC shear core!)
            assert ref_poly.symmetric_difference(poly).area < 1.0

    # Vastu compliance: strictly inside heavy South/SW zone (y >= 33.0' > Brahmasthan south boundary 26.67')
    assert LIFT_SHAFT_FT == (16.0, 33.0, 22.0, 40.0)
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
    assert bed_grp is not None and bed_grp['default'] == 'raised'
    assert {'raised', 'relaxed', 'original'} <= {o['id'] for o in bed_grp['options']}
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


def test_peacock_and_monsoon_blue_glass_doors_and_windows_switcher():
    sc = _load_scene()
    win_grp = next((g for g in sc.get('finishOptions', []) if g['id'] == 'windows_theme'), None)
    assert win_grp is not None
    assert win_grp['default'] == 'peacock_blue'
    opt_ids = {o['id'] for o in win_grp['options']}
    assert {'peacock_blue', 'monsoon_blue', 'lake_teal', 'warm_teak', 'original'} <= opt_ids
    for o in win_grp['options']:
        mm = o.get('materialMap', {})
        assert {'p2-win-frame', 'p2-win-mullion', 'p2-slider-frame'} <= set(mm)
        for dest in mm.values():
            assert dest in sc['materials']
    # Both fixed windows AND moving glass slider door leaves must be mapped to live theme materials!
    themed_windows = [n for n in sc['nodes'] if n.get('material') in ('p2-win-frame', 'p2-win-mullion')]
    themed_slider_leaves = [n for n in sc['nodes'] if n.get('role') == 'door' and n.get('material') == 'p2-slider-frame']
    assert len(themed_windows) >= 100
    assert len(themed_slider_leaves) >= 40
    assert 'finishPresets' not in sc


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
    assert 'villa-tirumala-part-3' in cat_ids
    assert cat_ids[-3:] == ['bungalow-lake-city', 'dream-lake-city', 'gokul-vrindavan-dwarka']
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
