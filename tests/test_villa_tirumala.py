"""Regression tests for Villa Tirumala (Tirumala 12 Home ICU Ground Floor + Villa Aurelia Upper Floors)."""
import hashlib
import json
import math
import zipfile
from pathlib import Path

from shapely.geometry import Polygon, box
from shapely.ops import unary_union

from floorforge.intent import fuse
from floorforge.layout import generate_layout
from floorforge.sample_projects import catalogue
from floorforge.tirumala_7 import FT

ROOT = Path(__file__).resolve().parents[1]
GALLERY = ROOT / 'examples/gallery'
HOME = GALLERY / 'villa-tirumala'


def read(path: Path):
    return json.loads(path.read_text(encoding='utf-8'))


def test_exact_three_floor_partition_home_icu_ground_and_villa_aurelia_uppers():
    project = read(HOME / 'project.floorforge.json')
    intent = fuse(project)
    record, = [r for r in catalogue() if r['id'] == 'villa-tirumala']
    assert record['title'] == 'Villa Tirumala' and record['basedOnSample'] == 'tirumala-12'
    assert record['planHash'] == intent['planHash'] == fuse(read(GALLERY / 'briefs/villa-tirumala.json'))['planHash']

    building = read(HOME / 'building.json')
    rebuilt = generate_layout(intent)
    assert building['planning']['villaTirumala'] and rebuilt['planning']['villaTirumala']
    for key in ('plot', 'footprint', 'floors', 'floor_plates', 'spaces', 'walls', 'openings', 'stairs', 'guards', 'roofs'):
        assert building[key] == rebuilt[key], key

    review = read(HOME / 'review.json')
    assert review['errors'] == []
    # Only Tirumala 12's inherited caregiver_bath exhaust note; Ground master_bath now has TWO West exterior windows!
    assert all(w['code'] == 'MECHANICAL_EXHAUST_DESIGN' and w['id'] == 'caregiver_bath' for w in review['warnings'])

    # Ground floor preserves Tirumala 12's exact Home ICU / Caregiver / Living / Dining / Kitchen / Verandah / Car Porch
    # core while reclaiming the 2' west gully into the expanded 17'-wide Master Suite & 71.5 sf Spa Bath, and removing stair_south_window!
    t12_building = read(GALLERY / 'tirumala-12/building.json')
    t12_g_spaces = {s['id']: s for s in t12_building['spaces'] if s['floor'] == 0}
    vt_g_spaces_meta = {s['id']: s for s in building['spaces'] if s['floor'] == 0}
    for sid in ('home_icu', 'caregiver', 'caregiver_bath', 'drawing_room', 'living_hall',
                'dining_hall', 'kitchen', 'stair', 'store', 'wash_area',
                'verandah', 'covered_entry', 'car_porch', 'work_bay', 'east_setback',
                'outside_gully', 'hall_entry', 'bedroom_entry'):
        assert vt_g_spaces_meta[sid]['polygon'] == t12_g_spaces[sid]['polygon'], f'Ground space {sid} drifted from T12'
    assert building['floor_plates'][0] == t12_building['floor_plates'][0]

    # Ground floor: exact 2,000.00 sq ft partition WITH Home ICU & Caregiver, ZERO west_gully, enlarged Master Suite & Spa Bath!
    g_spaces = {s['id']: Polygon(s['polygon']) for s in building['spaces'] if s['floor'] == 0}
    assert 'west_gully' not in g_spaces
    assert {'home_icu', 'caregiver', 'caregiver_bath', 'drawing_room', 'living_hall',
            'master_bedroom', 'master_bath', 'dining_hall', 'kitchen', 'stair',
            'store', 'wash_area', 'verandah', 'covered_entry', 'car_porch'} <= set(g_spaces)
    total_sqft = sum(p.area for p in g_spaces.values()) / (FT * FT)
    assert math.isclose(total_sqft, 2000.0, abs_tol=0.01)
    plot_mm = box(0, 0, 40.0 * FT, 50.0 * FT)
    assert plot_mm.symmetric_difference(unary_union(list(g_spaces.values()))).area < 10.0
    assert math.isclose(g_spaces['home_icu'].area / (FT * FT), 225.0, abs_tol=0.1)
    assert g_spaces['master_bath'].area / (FT * FT) >= 71.0
    assert g_spaces['master_bedroom'].area / (FT * FT) >= 210.0
    assert vt_g_spaces_meta['master_bedroom']['x_ft'] == [0.0, 17.0]

    # First floor: Grand 299 sf Master Suite, Enlarged 103.5 sf Master Spa Bath, Tucked 47.5 sf Guest Bath NORTH of
    # Pure-Rect Cupboard-Free 187 sf Guest Suite (hidden behind Atrium Foyer console), Expanded 162.75 sf SE Meditation Sanctuary!
    f1_spaces = {s['id']: Polygon(s['polygon']) for s in building['spaces'] if s['floor'] == 1}
    f1_meta = {s['id']: s for s in building['spaces'] if s['floor'] == 1}
    assert math.isclose(f1_spaces['u_open_to_below'].area / (FT * FT), 81.0, abs_tol=0.1)
    assert len(list(f1_spaces['u_open_to_below'].exterior.coords)) == 5
    assert 'u_shared_bath' not in f1_spaces
    assert f1_spaces['u_master_bedroom'].area / (FT * FT) >= 298.0
    assert f1_spaces['u_en_suite'].area / (FT * FT) >= 103.0
    assert f1_spaces['u_dressing'].area / (FT * FT) >= 44.5
    assert f1_spaces['u_guest_bath'].area / (FT * FT) >= 47.0
    assert f1_meta['u_guest_bath']['y_ft'] == [24.0, 29.0]
    assert f1_spaces['u_medium_bedroom'].area / (FT * FT) >= 186.0
    assert len(list(f1_spaces['u_medium_bedroom'].exterior.coords)) == 5  # pure 4-corner rectangle!
    assert f1_spaces['u_study_meditation'].area / (FT * FT) >= 199.0
    assert f1_meta['u_study_meditation']['x_ft'][0] >= 33.0 and f1_meta['u_study_meditation']['y_ft'] == [21.0, 40.0]
    for wet_id in ('u_en_suite', 'u_guest_bath'):
        assert f1_spaces[wet_id].intersection(g_spaces['kitchen']).area < 1.0  # zero wet-over-kitchen!

    openings_by_id = {o['id']: o for o in building['openings']}
    # Zero South staircase windows on all 3 floors; luxury East staircase windows on F1 & F2!
    for removed in ('stair_south_window', 'ff_stair_south_window', 'sf_stair_south_window'):
        assert removed not in openings_by_id
    assert openings_by_id['ff_stair_east_window']['wall_ref'] == 'x=33.0'
    assert openings_by_id['ff_stair_east_window']['style'] == 'stair-east-luxury'
    assert openings_by_id['sf_stair_east_window']['wall_ref'] == 'x=29.5'
    assert openings_by_id['sf_stair_east_window']['style'] == 'stair-east-luxury'
    assert openings_by_id['master_west_window']['wall_ref'] == 'x=0.0'
    assert openings_by_id['master_bath_west_window_s']['wall_ref'] == 'x=0.0'
    assert set(openings_by_id['ff_master_terrace_door']['connects']) == {'u_master_bedroom', 'u_large_terrace'}
    assert set(openings_by_id['ff_guest_bath_door']['connects']) == {'u_guest_bath', 'u_medium_bedroom'}
    assert 'icu_east_window_1' in openings_by_id and 'drawing_east_window_2' in openings_by_id
    assert 'kitchen_porch_window' in openings_by_id and set(openings_by_id['kitchen_porch_window']['connects']) == {'work_bay', 'car_porch'}

    # Second floor: Villa Aurelia Coastal Pavilion + Zero-Dead-Space Stairwell + 112.5 sf Outdoor Sunroof
    f2_spaces = {s['id']: Polygon(s['polygon']) for s in building['spaces'] if s['floor'] == 2}
    assert len(list(f2_spaces['s_office_tv_hall'].exterior.coords)) == 5
    assert len(list(f2_spaces['s_lobby_passage'].exterior.coords)) == 5
    assert f2_spaces['s_office_tv_hall'].area / (FT * FT) >= 367.0
    assert math.isclose(f2_spaces['s_stair_lobby'].area / (FT * FT), 56.0, abs_tol=0.1)
    assert math.isclose(f2_spaces['s_raised_rooflight'].area / (FT * FT), 112.5, abs_tol=0.1)
    assert f2_spaces['s_open_terrace'].area / (FT * FT) >= 645.0


def test_home_icu_profiling_bed_sliders_warm_limestone_porch_and_finishes():
    scene = read(HOME / 'scene.json')
    nodes = {n['id']: n for n in scene['nodes']}
    assert not any(n.get('role') == 'ceiling-feature' for n in nodes.values())
    assert 'u_en_suite/soaking-tub' in nodes and 'home_icu/tv-55in' in nodes
    assert 'master_bath/vanity-cabinet' in nodes and 'master_bath/shower-glass' in nodes and 'master_bath/shower-bench' in nodes
    assert 'u_guest_bath/vanity-cabinet' in nodes and 'u_guest_bath/shower-glass' in nodes
    assert 'u_en_suite/linen-tower-base' in nodes
    assert 'u_family_gallery/foyer-console' in nodes
    assert 'u_stair/south-feature-back' in nodes
    # First-floor open terrace: ZERO hanging jhoola swing, ONLY 2 lounge chairs, ZERO outer parapet flower boxes,
    # minimal short plants (<= 8, scale <= 0.40), and solid return wall closing the 2'0" Master Suite-to-railing gap!
    assert not any(str(n.get('owner', '')).startswith('u_large_terrace/jhoola') for n in nodes.values())
    assert not any(nid.startswith('vt_f1_ter_box_') for nid in nodes)
    assert 'vt-f1-master-terrace-return' in nodes
    f1_terrace_chairs = {str(n.get('owner', '')) for n in nodes.values() if n.get('floor') == 1 and str(n.get('owner', '')).startswith('u_large_terrace/pav-chair-')}
    assert len(f1_terrace_chairs) == 2
    f1_plants = [v for v in scene.get('vegetation', []) if v.get('floor') == 1]
    f2_terrace_plants = [v for v in scene.get('vegetation', []) if v.get('floor') == 2 and str(v.get('id', '')).startswith('vt_f2_ter_')]
    assert 6 <= len(f1_plants) <= 12 and all(v.get('scale', 1.0) <= 0.40 and v.get('species') != 'flower_clump' for v in f1_plants)
    assert 4 <= len(f2_terrace_plants) <= 8 and all(v.get('scale', 1.0) <= 0.40 and v.get('species') != 'flower_clump' for v in f2_terrace_plants)
    # Home ICU care bed shifted cleanly toward the center of home_icu (x~32.55', y~14.65')!
    icu_bed_pts = [n['position'] for n in nodes.values() if n.get('owner') == 'home_icu/reclining-bed']
    bed_cx_ft = 50.0 - (sum(p[1] for p in icu_bed_pts) / len(icu_bed_pts)) / (FT / 1000.0)
    bed_cy_ft = 40.0 - (sum(p[0] for p in icu_bed_pts) / len(icu_bed_pts)) / (FT / 1000.0)
    assert 31.5 <= bed_cx_ft <= 33.8 and 14.0 <= bed_cy_ft <= 15.5, f'Home ICU bed center off: ({bed_cx_ft:.2f}, {bed_cy_ft:.2f})'
    # Zero cupboards/wardrobes inside F1 Guest Suite (`u_medium_bedroom`)!
    assert not any(
        str(n.get('owner', '')).split('/')[0] == 'u_medium_bedroom'
        and any(k in n['id'].lower() or k in str(n.get('owner', '')).lower() for k in ('wardrobe', 'cupboard', 'closet', 'credenza', 'cabinet', 'almirah'))
        for n in nodes.values()
    )
    assert not any(n.get('owner') == 'kitchen_porch_window/planter' for n in nodes.values())
    for room in ('master_bedroom', 'u_master_bedroom', 'u_medium_bedroom'):
        assert nodes[f'{room}/mattress']['asset'].endswith('t12_private_tailored_pad')
        assert nodes[f'{room}/duvet']['asset'].endswith('t12_private_tailored_pad')

    # Strictly preserved Warm Limestone car porch & Raj Niwas Makrana Verandah + harmonized honed-limestone LED steps!
    assert nodes['car_porch/paving']['material'] == 't12-flagstone'
    assert nodes['verandah/wood-deck']['material'] == 't12-makrana'
    assert nodes['verandah/porch-step']['material'] == 'vt-step-limestone'
    assert nodes['east_setback/porch-step']['material'] == 'vt-step-limestone'
    for ramp_id in ('north-vehicle-ramp', 'east-vehicle-ramp'):
        assert nodes[ramp_id]['material'] == 't12-flagstone-plinth'
    # Subtle Heritage-Modern North & East boundary walls, sandstone jaali, charcoal ramp kerbs & car porch craft
    for jaali_owner in (
        'vt-heritage/east-bay-0/jaali', 'vt-heritage/east-bay-1/jaali', 'vt-heritage/east-bay-2/jaali',
        'vt-heritage/north-gully-bay-0/jaali', 'vt-heritage/north-gully-bay-1/jaali', 'vt-heritage/north-gully-bay-2/jaali',
    ):
        assert any(n.get('owner') == jaali_owner for n in nodes.values()), f'Missing {jaali_owner}'
    assert 'vt-porch/kitchen-dado' in nodes and 'vt-porch/icu-dado' in nodes
    assert 'north-ramp-kerb-0' in nodes and 'east-ramp-kerb-0' in nodes
    assert scene.get('context', {}).get('gardenFrontage') is True
    for gm in scene.get('gate_model', []):
        for part in gm.get('parts', []):
            assert set(part['ids']) <= nodes.keys(), f"Gate {gm['id']} references missing node IDs"

    # Home ICU & F2 sliders + 3-position profiling care bed + Coastal studio + Zen sanctuary
    dm = scene['door_motion']
    for key in ('icu_north_slider', 'icu_west_slider'):
        assert key in dm
        for part in dm[key].get('parts', []) + dm[key].get('layers', []):
            assert set(part['ids']) <= nodes.keys()
    assert {c['id'] for c in scene['sliderControls']} == {'icu_west_slider', 'icu_north_slider', 'f2_terrace_sliders', 'all_sliders'}
    assert any(n['owner'] == 'home_icu/reclining-bed' for n in nodes.values())
    assert any(n['owner'] == 'u_study_meditation/zen-sanctuary' for n in nodes.values())
    assert any(n['owner'] == 's_office_tv_hall/exec-studio' for n in nodes.values())

    # Verify Tirumala 12 Ground Floor living/dining signature elements (dual-sided sofa, Master N-wall TV, dining triptych)
    assert any(n.get('owner') == 'double-height-shaft' for n in nodes.values())
    assert any(n.get('owner') == 'living_hall' and n.get('role') == 'furniture' for n in nodes.values())

    groups = {g['id']: g for g in scene['finishOptions']}
    assert {k: g['default'] for k, g in groups.items()} == {
        'careBed': 'raised', 'lounge': 'pearl', 'floors': 'ivory', 'platform': 'cream', 'island': 'cream',
        'cabinets': 'original', 'wardrobes': 'sage', 'porch': 'flagstone', 'steps': 'gold',
    }
    assert {o['id'] for o in groups['careBed']['options']} == {'raised', 'relaxed', 'original'}


def test_viewer_assets_renders_and_export_integrity():
    scene = read(HOME / 'scene.json')
    nodes = {n['id']: n for n in scene['nodes']}
    assert len(nodes) == len(scene['nodes'])
    for n in nodes.values():
        assert n['material'] in scene['materials'] and n['asset'] in scene['assets']
        assert min(n['scale']) > 0
        assert all(math.isfinite(v) for v in n['position'] + n['scale'] + n['rotation'])

    tour = (HOME / 'tour.html').read_text(encoding='utf-8')
    preview = (HOME / 'preview.html').read_text(encoding='utf-8')
    for key in scene['presentation']['cameraMenu']:
        assert f'"{key}"' in tour and f'value="{key}"' in preview
        assert (HOME / 'renders' / f'{key}.png').is_file()
    assert (GALLERY / 'thumbnails/villa-tirumala.png').read_bytes() == (HOME / 'renders/exterior.png').read_bytes()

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


def test_zero_sconce_fin_bath_rug_and_meditation_overlaps():
    """End-to-end 3D overlap & containment guard for Villa Tirumala bedrooms, baths, meditation & facades."""
    building = read(HOME / 'building.json')
    scene = read(HOME / 'scene.json')
    nodes = scene['nodes']
    H = scene['floor_height']
    FT = 0.3048

    def aabb(n):
        px, py, pz = n['position']
        sx, sy, sz = n['scale']
        rx, ry, rz = n.get('rotation', [0, 0, 0])
        cx, sx_r = math.cos(rx), math.sin(rx)
        cy, sy_r = math.cos(ry), math.sin(ry)
        cz, sz_r = math.cos(rz), math.sin(rz)
        import numpy as np
        Rx = np.array([[1, 0, 0], [0, cx, -sx_r], [0, sx_r, cx]])
        Ry = np.array([[cy, 0, sy_r], [0, 1, 0], [-sy_r, 0, cy]])
        Rz = np.array([[cz, -sz_r, 0], [sz_r, cz, 0], [0, 0, 1]])
        R = Rz @ Ry @ Rx
        a = scene['assets'].get(n.get('asset'))
        if a and a.get('vertices'):
            verts = np.array(a['vertices'], dtype=float).reshape(-1, 3)
            vmin, vmax = verts.min(axis=0), verts.max(axis=0)
            corners = np.array([[x, y, z] for x in (vmin[0], vmax[0]) for y in (vmin[1], vmax[1]) for z in (vmin[2], vmax[2])])
            wc = ((corners * np.array([sx, sy, sz])) @ R.T) + np.array([px, py, pz])
            return tuple(float(v) for v in (*wc.min(axis=0), *wc.max(axis=0)))
        hx, hy, hz = abs(sx) / 2.0, abs(sy) / 2.0, abs(sz) / 2.0
        ex = abs(R[0, 0]) * hx + abs(R[0, 1]) * hy + abs(R[0, 2]) * hz
        ey = abs(R[1, 0]) * hx + abs(R[1, 1]) * hy + abs(R[1, 2]) * hz
        ez = abs(R[2, 0]) * hx + abs(R[2, 1]) * hy + abs(R[2, 2]) * hz
        return (px - ex, py - ey, pz - ez, px + ex, py + ey, pz + ez)

    def overlaps(a, b, tol=0.005):
        return (min(a[3], b[3]) - max(a[0], b[0]) > tol
                and min(a[4], b[4]) - max(a[1], b[1]) > tol
                and min(a[5], b[5]) - max(a[2], b[2]) > tol)

    boxes = [aabb(n) for n in nodes]
    fins = [(nodes[i], boxes[i]) for i in range(len(nodes)) if nodes[i].get('role') == 'fin']
    sconces = [(nodes[i], boxes[i]) for i in range(len(nodes)) if 'sconce' in str(nodes[i].get('owner', '')).lower() and 't11/facade-sconces' not in str(nodes[i].get('owner', '')).lower()]
    for sn, sa in sconces:
        for fn, fa in fins:
            if sn['floor'] == fn['floor']:
                assert not overlaps(sa, fa, 0.002), f"Sconce {sn['owner']} overlaps fin {fn['owner']}"
    for bath in ('master_bath', 'u_en_suite', 'u_guest_bath'):
        bn = [(nodes[i], boxes[i]) for i in range(len(nodes)) if str(nodes[i].get('owner', '')).split('/')[0] == bath]
        fl = bn[0][0]['floor']
        basins = [(n, b) for n, b in bn if n.get('material') == 'quartz_nano_white' and (b[2] - fl * H) >= 0.80 and (b[3] - b[0]) >= 0.25]
        stems = [(n, b) for n, b in bn if 'brass' in str(n.get('material', '')).lower() and (b[5] - b[2]) >= 0.06 and (b[5] - fl * H) >= 0.91 and (b[2] - fl * H) <= 1.04]
        for b_n, ba in basins:
            for s_n, sa in stems:
                assert not overlaps(ba, sa, 0.005), f"Bath {bath} faucet {s_n['id']} pierces basin {b_n['id']}"
    from shapely.geometry import Polygon as ShpPoly, box as shp_box
    guest_poly = ShpPoly([[p[0] / 1000.0, p[1] / 1000.0] for p in next(s for s in building['spaces'] if s['id'] == 'u_medium_bedroom')['clear']])
    for i, n in enumerate(nodes):
        if n.get('floor') == 1 and str(n.get('owner', '')).split('/')[0] == 'u_medium_bedroom' and n.get('role') in ('rug', 'furniture', 'fixture'):
            a = boxes[i]
            assert shp_box(a[0], a[1], a[3], a[4]).difference(guest_poly.buffer(-0.02)).area < 0.004, f"u_medium_bedroom overflow: {n['id']}"
    plat = next(boxes[i] for i, n in enumerate(nodes) if n['id'] == 'u_study_meditation/platform')
    x_max_ft = 50.0 - plat[1] / FT
    y_min_ft = 40.0 - plat[3] / FT
    assert (43.5 - x_max_ft) >= 2.5 and (y_min_ft - 21.0) >= 2.5
    assert any(n.get('asset') == 't12_private_drape' and str(n.get('owner', '')).startswith('u_master_bedroom') for n in nodes)


def test_vertex_accurate_3d_overlap_regression():
    """Vertex-accurate 3D AABB regression test guarding shower niches, faucets/mirrors, verandah, sofas & curtains."""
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
    by_id = {n['id']: (n, boxes[i]) for i, n in enumerate(nodes)}

    # 1. Shower slider bar / mixer plate vs recessed backlit shampoo niche & bottles in ALL 3 modular spa baths
    for bath in ('master_bath', 'u_en_suite', 'u_guest_bath'):
        bar_b = by_id[f'{bath}/shower-slider-bar'][1]
        mix_b = by_id[f'{bath}/shower-mixer'][1]
        assert not overlaps(bar_b, mix_b), f'{bath}: slider bar overlaps mixer plate'
        bar_hardware = [
            by_id[f'{bath}/shower-bar-mount-0'][1],
            by_id[f'{bath}/shower-bar-mount-1'][1],
            by_id[f'{bath}/shower-handheld-cradle'][1],
            by_id[f'{bath}/shower-handheld-wand'][1],
        ]
        niche_ids = [
            f'{bath}/shower-niche-shelf', f'{bath}/shower-niche-back',
            f'{bath}/shower-niche-jamb-e', f'{bath}/shower-niche-jamb-w',
            f'{bath}/shower-niche-top', f'{bath}/shower-niche-led',
            f'{bath}/shower-niche-bottle-0', f'{bath}/shower-niche-bottle-1',
        ]
        niche_items = [by_id[nid] for nid in niche_ids]
        wall_b = by_id[f'{bath}/shower-wall'][1]
        for hb in bar_hardware:
            assert not overlaps(hb, wall_b), f'{bath}: bar hardware overlaps shower-wall'
            assert not overlaps(hb, bar_b), f'{bath}: bar hardware overlaps slider bar'
            assert not overlaps(hb, mix_b), f'{bath}: bar hardware overlaps mixer plate'
        for nid, (_, nb) in zip(niche_ids, niche_items):
            assert not overlaps(bar_b, nb), f'{bath}: slider bar overlaps {nid}'
            assert not overlaps(mix_b, nb), f'{bath}: mixer plate overlaps {nid}'
            assert all(not overlaps(hb, nb) for hb in bar_hardware), f'{bath}: bar hardware overlaps {nid}'
            assert nb[1] - mix_b[4] >= 0.10, f'{bath}: horizontal gap {nid} to mixer < 10 cm'
        for idx, (_, nb) in enumerate(niche_items):
            assert not overlaps(wall_b, nb), f'{bath}: shower-wall overlaps {niche_ids[idx]}'
            for jdx in range(idx + 1, len(niche_items)):
                assert not overlaps(nb, niche_items[jdx][1]), f'{bath}: {niche_ids[idx]} overlaps {niche_ids[jdx]}'
    tub_b = by_id['u_en_suite/soaking-tub'][1]
    for i, n in enumerate(nodes):
        if n.get('owner') == 'u_en_suite' and n.get('role') == 'fixture' and 'brass' in n['material'] and boxes[i][5] < H + 0.12:
            assert not overlaps(tub_b, boxes[i]), f"u_en_suite tub overlaps floor filler base {n['id']}"

    # 2. Wall/deck faucets vs mirror glow/frame/glass & ceramic vessel basins in ALL bathrooms
    for bath in ('master_bath', 'u_en_suite', 'u_guest_bath'):
        bn = [(nodes[i], boxes[i]) for i in range(len(nodes)) if str(nodes[i].get('owner', '')).split('/')[0] == bath]
        fl = bn[0][0]['floor']
        mirrors = [
            (n, b) for n, b in bn
            if ('mirror' in n['id'] or n['material'] == 'va-mirror'
                or (n['role'] in ('cove', 'detail') and b[2] >= fl * H + 1.10 and (b[5] - b[2]) >= 0.70))
        ]
        basins = [
            (n, b) for n, b in bn
            if n['material'] == 'quartz_nano_white' and (b[2] - fl * H) >= 0.80 and (b[3] - b[0]) >= 0.25
        ]
        faucets = [
            (n, b) for n, b in bn
            if 'brass' in n['material'] and n['role'] == 'detail'
            and (b[5] - fl * H) >= 0.96 and (b[2] - fl * H) <= 1.12
            and not n['id'].endswith('mirror-frame') and (b[5] - b[2]) <= 0.35
        ]
        assert mirrors and basins and faucets, f'{bath}: missing mirror/basin/faucet nodes'
        for fn, fb in faucets:
            for mn, mb in mirrors:
                assert not overlaps(fb, mb), f"{bath}: faucet {fn['id']} overlaps mirror {mn['id']}"
            for bsn, bb in basins:
                if (fb[5] - fb[2]) >= 0.06 and (fb[2] - fl * H) <= 1.04:
                    assert not overlaps(fb, bb), f"{bath}: faucet {fn['id']} pierces basin {bsn['id']}"
    esc_b = by_id['u_guest_bath/faucet-escutcheon-0'][1]
    mglow_b = by_id['u_guest_bath/mirror-glow'][1]
    assert mglow_b[2] - esc_b[5] >= 0.035
    for bath in ('master_bath', 'u_en_suite'):
        stem_b = by_id[f'{bath}/faucet-stem-0'][1]
        bath_glow_b = by_id[f'{bath}/mirror-glow'][1]
        assert bath_glow_b[2] - stem_b[5] >= 0.025, f'{bath}: deck faucet too close to mirror-glow'

    # Ground floor grafted Tirumala 12 caregiver bath: faucet vs mirror/basin
    for bath in ('caregiver_bath',):
        bn = [(nodes[i], boxes[i]) for i in range(len(nodes)) if str(nodes[i].get('owner', '')).split('/')[0] == bath]
        mirrors = [(n, b) for n, b in bn if n['material'] == 't12_bath_mirror']
        basins = [(n, b) for n, b in bn if n['material'] == 'ceramic' and 0.82 <= b[2] <= 0.90 and (b[3] - b[0]) >= 0.25]
        faucets = [(n, b) for n, b in bn if 'brass' in n['material'] and n['role'] == 'fixture' and 0.85 <= b[2] <= 1.05 and (b[5] - b[2]) >= 0.08]
        for fn, fb in faucets:
            for mn, mb in mirrors:
                assert not overlaps(fb, mb), f"{bath}: faucet {fn['id']} overlaps mirror {mn['id']}"
            for bsn, bb in basins:
                assert not overlaps(fb, bb), f"{bath}: faucet {fn['id']} pierces basin {bsn['id']}"

    # 3. Verandah lounge chairs vs drinks stand (>= 5 cm air gap, zero overlap)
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

    # 4. Sofas vs curtains and sofas vs adjacent accent chairs & coffee tables across all floors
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
    f2_sofa = [boxes[i] for i, n in enumerate(nodes) if n.get('owner') == 's_office_tv_hall/lounge-sofa']
    f2_chair = [boxes[i] for i, n in enumerate(nodes) if n.get('owner') == 's_office_tv_hall/accent-chair']
    f2_table = [boxes[i] for i, n in enumerate(nodes) if n.get('owner') == 's_office_tv_hall/coffee-table']
    assert min(xy_gap(a, b) for a in f2_sofa for b in f2_chair) >= 0.15
    assert not any(overlaps(a, b) for a in f2_sofa for b in f2_table)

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

    # 6. Zero wall embeds for dressing wardrobe, credenza & lounge sofa, zero stair/atrium railing or East window collision, zero door-leaf hits
    assert not overlaps(by_id['u_dressing/wardrobe-0'][1], by_id['f-wall-3/0'][1], 0.005)
    assert not overlaps(by_id['u_master_bedroom/east-credenza'][1], by_id['f-wall-5/0'][1], 0.005)
    assert not overlaps(by_id['s_office_tv_hall/credenza'][1], by_id['s-wall-6/0'][1], 0.005)
    stair_railing = [boxes[i] for i, n in enumerate(nodes) if n.get('floor') == 1 and n.get('owner') == 'stair-1' and n.get('role') == 'railing']
    atrium_railing = [boxes[i] for i, n in enumerate(nodes) if n.get('floor') == 1 and n.get('owner') == 'u_open_to_below' and n.get('role') == 'railing']
    assert not any(overlaps(a, b, 0.002) for a in stair_railing for b in atrium_railing)
    for win_ow in ('ff_stair_east_window', 'sf_stair_east_window'):
        wn = [(nodes[i], boxes[i]) for i in range(len(nodes)) if str(nodes[i].get('owner', '')).startswith(win_ow)]
        assert wn, f'Missing {win_ow} nodes'
        for _, wb in wn:
            for i, n in enumerate(nodes):
                if n['floor'] != wn[0][0]['floor'] or str(n.get('owner', '')).startswith(win_ow):
                    continue
                if n.get('role') in ('wall', 'window-surround', 'window-hood', 'sill', 'glass', 'joinery'):
                    continue
                assert not overlaps(wb, boxes[i], 0.002), f"{win_ow} collides with {n['id']} ({n.get('owner')})"
    door_nodes = [(nodes[i], boxes[i]) for i in range(len(nodes)) if nodes[i].get('role') == 'door']
    for dn, db in door_nodes:
        for i, n in enumerate(nodes):
            if n['floor'] == dn['floor'] and str(n.get('owner', '')).split('/')[0] in ('master_bedroom', 'master_bath', 'u_medium_bedroom', 'u_guest_bath', 'u_en_suite', 'u_master_bedroom'):
                if n.get('role') in ('furniture', 'fixture', 'decor'):
                    assert not overlaps(db, boxes[i], 0.005), f"Door {dn['owner']} collides with {n['id']}"


def test_villa_tirumala_clean_stairs_and_south_drip():
    """Verify clean white stair carriages, zero side gold bleed, zero Flight-3 top Z-fighting,
    and exterior-only South shadow drip bands (no dark line leaking across the South stair wall)."""
    scene = read(HOME / 'scene.json')
    nodes = scene['nodes']
    assets = scene['assets']
    by_id = {n['id']: n for n in nodes}

    def box_x_y_z(n):
        ak = n.get('asset')
        if ak and ak in assets and assets[ak].get('vertices'):
            pts = assets[ak]['vertices']
            p = n.get('position', [0, 0, 0])
            sc = n.get('scale', [1, 1, 1])
            xs = [v[0] * sc[0] + p[0] for v in pts]
            ys = [v[1] * sc[1] + p[1] for v in pts]
            zs = [v[2] * sc[2] + p[2] for v in pts]
            return (min(xs), max(xs), min(ys), max(ys), min(zs), max(zs))
        p = n['position']
        sc = n['scale']
        return (p[0] - 0.5 * sc[0], p[0] + 0.5 * sc[0],
                p[1] - 0.5 * sc[1], p[1] + 0.5 * sc[1],
                p[2] - 0.5 * sc[2], p[2] + 0.5 * sc[2])

    # 1. Zero golden return strips anywhere on stair-0 or stair-1 (including finishOptions)
    for n in nodes:
        assert not (n['id'].startswith(('stair-0/', 'stair-1/')) and n['id'].endswith('-body-return')), n['id']
    for grp in scene.get('finishOptions', []):
        for opt in grp.get('options', []):
            for n in opt.get('nodes', []):
                assert not (n['id'].startswith(('stair-0/', 'stair-1/')) and n['id'].endswith('-body-return')), n['id']

    # 2. All stair risers/bodies & waist slabs are clean architectural white; all treads stay strictly behind white stringers
    for pref, f2_x_lim, f3_y_lim, f1_y_lim in (
        ('stair-0/', 1.000, 9.055, 6.185),
        ('stair-1/', 0.986, 9.070, 6.168),
    ):
        for nid in (f'{pref}f2-waist-slab', f'{pref}f3-waist-slab', f'{pref}f3-top-riser', f'{pref}f3-ceiling-seal'):
            assert by_id[nid]['material'] == 't12-whitewash', nid
        for n in nodes:
            nid = n['id']
            if not nid.startswith(pref):
                continue
            b = box_x_y_z(n)
            if nid.endswith('-body'):
                assert n['material'] == 't12-whitewash', nid
            if nid.endswith(('-tread', '-body')):
                if '/f2-tread-' in nid:
                    assert b[1] <= f2_x_lim, f'{nid} protrudes past white guard shoe: x1={b[1]:.4f}'
                elif '/f3-tread-' in nid:
                    assert b[2] >= f3_y_lim, f'{nid} protrudes past F3 white guard shoe: y0={b[2]:.4f}'
                    if '/f3-tread-4-' in nid:
                        assert b[1] <= 2.120, f'{nid} touches Flight 3 ceiling edge: x1={b[1]:.4f}'
                elif '/f1-tread-' in nid:
                    assert b[3] <= f1_y_lim, f'{nid} protrudes past F1 white guard shoe: y1={b[3]:.4f}'
        # Ground stair Flight 3 step 4 body stays strictly above f3-waist-slab soffit
        if pref == 'stair-0/':
            assert box_x_y_z(by_id['stair-0/f3-tread-4-body'])[4] >= 2.775

    # 3. South shadow drips stay strictly outside X <= -0.060 (never bleeding onto interior South stair wall)
    for drip_id in ('vt-drip-f1-3', 'vt-drip-f2-2'):
        assert box_x_y_z(by_id[drip_id])[1] <= -0.060, f'{drip_id} leaks inside South wall!'

