"""Comprehensive verification tests for the Tirumala 10 modern-traditional central-east-arrival NE corner home."""
from __future__ import annotations

import hashlib
import json
import math
import re
import zipfile
from collections import Counter
from pathlib import Path

import numpy as np
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

from floorforge.spaces import NON_WALKABLE, OUTDOOR

ROOT = Path(__file__).resolve().parents[1]
GALLERY = ROOT / 'examples/gallery'
T10 = GALLERY / 'tirumala-10'
T9 = GALLERY / 'tirumala-9'
FT = 0.3048
FT_MM = 304.8


def _load(path: Path) -> dict | list:
    return json.loads(path.read_text(encoding='utf-8'))


def _world_bbox(sc: dict, n: dict, dx: float = 0.0, dy: float = 0.0) -> tuple[float, float, float, float, float, float]:
    v = np.array(sc['assets'][n['asset']]['vertices'], dtype=float)
    sx, sy, sz = n['scale']
    rx, ry, rz = n['rotation']
    cx, sx_ = math.cos(rx), math.sin(rx)
    cy, sy_ = math.cos(ry), math.sin(ry)
    cz, sz_ = math.cos(rz), math.sin(rz)
    rot_m = np.array([
        [cz * cy, cz * sy_ * sx_ - sz_ * cx, cz * sy_ * cx + sz_ * sx_],
        [sz_ * cy, sz_ * sy_ * sx_ + cz * cx, sz_ * sy_ * cx - cz * sx_],
        [-sy_, cy * sx_, cy * cx],
    ])
    pts = (v * np.array([sx, sy, sz])) @ rot_m.T + np.array(n['position']) + np.array([dx, dy, 0.0])
    return (
        float(pts[:, 0].min()), float(pts[:, 1].min()), float(pts[:, 2].min()),
        float(pts[:, 0].max()), float(pts[:, 1].max()), float(pts[:, 2].max()),
    )


def _ov3(a, b_, eps: float = 5e-4) -> bool:
    return (
        a[0] < b_[3] - eps and a[3] > b_[0] + eps
        and a[1] < b_[4] - eps and a[4] > b_[1] + eps
        and a[2] < b_[5] - eps and a[5] > b_[2] + eps
    )


def test_tirumala_10_catalog_and_prior_samples_preserved() -> None:
    catalog = _load(GALLERY / 'catalog.json')
    by_id = {item['id']: item for item in catalog}
    for preserved in ('bungalow', 'bungalow-part-2', 'tirumala-6', 'tirumala-7', 'tirumala-8', 'tirumala-9'):
        assert preserved in by_id, f'Prior sample must remain in catalog.json: {preserved}'
    assert 'tirumala-10' in by_id, 'Tirumala 10 must be registered in catalog.json'
    e = by_id['tirumala-10']
    assert e['title'] == 'Tirumala 10'
    assert e['basedOnSample'] == 'tirumala-9'
    assert e['directory'] == 'gallery/tirumala-10'
    assert e['bedrooms'] == 4
    assert e['storeys'] == 3
    assert e['widthFt'] == 40
    assert e['depthFt'] == 50
    assert e['roofAccess'] is False
    assert e['terraceAccess'] is True
    assert e['planHash'] != by_id['tirumala-9']['planHash']


def test_tirumala_10_exports_present_checked_and_synced() -> None:
    required = [
        'building.json', 'scene.json', 'model.glb', 'model.ifc',
        'drawings.pdf', 'floorplans.dxf', 'preview.html', 'tour.html',
        'FloorForge-export.zip', 'manifest.json', 'plan-reference.json',
        'export-checks.json', 'REVIEW_BEFORE_USE.txt', 'report.json',
        'review.json', 'intent.json', 'project.floorforge.json', 'sheets.json',
    ]
    for name in required:
        p = T10 / name
        assert p.exists() and p.stat().st_size > 0, f'Missing or empty export: {p}'
    assert (GALLERY / 'briefs/tirumala-10.json').exists()
    assert (GALLERY / 'thumbnails/tirumala-10.png').exists()

    ec = _load(T10 / 'export-checks.json')
    assert ec['dxf']['status'] == 'ezdxf_reimport_pass'
    assert ec['glb']['status'] == 'trimesh_reimport_pass'
    assert ec['ifc']['status'] == 'STEP_reference_check_pass'

    rev = _load(T10 / 'review.json')
    assert rev.get('errors', []) == [], f'Validation errors in review.json: {rev.get("errors")}'

    # REVIEW_BEFORE_USE.txt contains column/beam alignment & flush y=0' municipal setback note + SHA-256 sync
    rev_bytes = (T10 / 'REVIEW_BEFORE_USE.txt').read_bytes()
    assert b'CONCEPTUAL STRUCTURE, COLUMN/BEAM ALIGNMENT & MUNICIPAL SETBACK NOTE (TIRUMALA 10)' in rev_bytes
    assert b'MUNICIPAL SETBACK APPROVAL REQUIRED' in rev_bytes
    rev_sha = hashlib.sha256(rev_bytes).hexdigest()
    man = _load(T10 / 'manifest.json')
    assert man['files']['REVIEW_BEFORE_USE.txt'] == rev_sha
    with zipfile.ZipFile(T10 / 'FloorForge-export.zip') as zf:
        assert zf.read('REVIEW_BEFORE_USE.txt') == rev_bytes
        z_man = json.loads(zf.read('manifest.json'))
        assert z_man['files']['REVIEW_BEFORE_USE.txt'] == rev_sha
        for fname, expect_sha in man['files'].items():
            assert hashlib.sha256((T10 / fname).read_bytes()).hexdigest() == expect_sha, f'Disk mismatch: {fname}'
            assert hashlib.sha256(zf.read(fname)).hexdigest() == expect_sha, f'Zip mismatch: {fname}'

    preview = (T10 / 'preview.html').read_text(encoding='utf-8')
    assert 'data-slider-ctrl="icu_west_slider"' in preview
    assert 'data-slider-ctrl="icu_verandah_slider"' in preview
    assert 'data-slider-ctrl="all"' in preview
    assert '_ffSliderWrapped' in preview


def test_exact_2000_sqft_ground_partition_flush_north_and_ne_boring() -> None:
    b10 = _load(T10 / 'building.json')
    b9 = _load(T9 / 'building.json')
    assert b10['planning'].get('tirumala10') is True
    assert b10['brief']['floor_height_mm'] == 3150
    assert b10['brief']['plinth_mm'] == 600

    g_spaces = [s for s in b10['spaces'] if s['floor'] == 0]
    g_polys = {s['id']: Polygon(s['polygon']) for s in g_spaces}
    assert 'work_bay' not in g_polys, 'Minor 2ft work_bay projection must be dropped for full 12ft central east entry'

    # Exact 2,000.0 sq ft partition with zero gaps and zero overlaps
    total_sqft = sum(p.area for p in g_polys.values()) / (FT_MM ** 2)
    assert math.isclose(total_sqft, 2000.0, abs_tol=1e-3), f'Ground partition must equal 2000.0 sq ft, got {total_sqft}'
    plot_mm = box(0.0, 0.0, 40.0 * FT_MM, 50.0 * FT_MM)
    union_mm = unary_union(list(g_polys.values()))
    assert union_mm.symmetric_difference(plot_mm).area < 1.0, 'Ground partition has gap or overhang vs 50x40 plot'

    ids = list(g_polys)
    for i in range(len(ids)):
        for j in range(i + 1, len(ids)):
            inter = g_polys[ids[i]].intersection(g_polys[ids[j]]).area
            assert inter < 1.0, f'Ground space overlap: {ids[i]} <-> {ids[j]} ({inter:.2f} mm2)'

    # Flush north alignment (y=0.0 ft -> X_mm = 12192.0) across Caregiver, Drawing, Living North Bay & Home ICU
    north_x_mm = 40.0 * FT_MM
    for sid in ('caregiver', 'drawing_room', 'living_hall', 'home_icu'):
        assert math.isclose(g_polys[sid].bounds[2], north_x_mm, abs_tol=1.0), f'{sid} not flush to y=0 north line'

    # Mandatory 5'0" NE open-to-sky water boring setback strip (x=45..50', y=0..12' = 60 sq ft) across ALL floors
    bc = g_polys['ne_boring_court']
    assert math.isclose(bc.area / (FT_MM ** 2), 60.0, abs_tol=1e-3)
    exp_bc = box((40.0 - 12.0) * FT_MM, (50.0 - 50.0) * FT_MM, (40.0 - 0.0) * FT_MM, (50.0 - 45.0) * FT_MM)
    assert bc.symmetric_difference(exp_bc).area < 1.0
    for f_idx in (1, 2):
        for s in b10['spaces']:
            if s['floor'] == f_idx:
                inter = Polygon(s['polygon']).intersection(exp_bc).area
                assert inter < 1.0, f'Floor {f_idx} space {s["id"]} overhangs mandatory 5ft open-to-sky NE boring court'

    # Exact undisturbed Tirumala 9 South Core polygons (752.0 sq ft)
    b9_g = {s['id']: Polygon(s['polygon']) for s in b9['spaces'] if s['floor'] == 0}
    for sid in ('kitchen', 'dining_hall', 'stair', 'store', 'wash_area', 'master_bedroom', 'bedroom_entry', 'west_gully'):
        assert g_polys[sid].symmetric_difference(b9_g[sid]).area < 1.0, f'South core polygon disturbed: {sid}'
    exp_eg = box(0.0, 0.0, (40.0 - 24.0) * FT_MM, (50.0 - 47.0) * FT_MM)
    assert g_polys['east_setback'].symmetric_difference(exp_eg).area < 1.0

    # Unified open Drawing + Living = 469.0 sq ft; + Dining = 593.0 sq ft; Home ICU = 228.0 sq ft
    dr_sqft = g_polys['drawing_room'].area / (FT_MM ** 2)
    lv_sqft = g_polys['living_hall'].area / (FT_MM ** 2)
    dn_sqft = g_polys['dining_hall'].area / (FT_MM ** 2)
    assert math.isclose(dr_sqft + lv_sqft, 469.0, abs_tol=1e-3)
    assert math.isclose(dr_sqft + lv_sqft + dn_sqft, 593.0, abs_tol=1e-3)
    assert math.isclose(g_polys['home_icu'].area / (FT_MM ** 2), 228.0, abs_tol=1e-3)
    assert math.isclose(g_polys['verandah'].area / (FT_MM ** 2), 114.0, abs_tol=1e-3)
    assert math.isclose(g_polys['car_porch'].area / (FT_MM ** 2), 198.0, abs_tol=1e-3)

    # Privacy: caregiver_bath opens ONLY to caregiver (zero door to living_hall)
    bath_doors = [o for o in b10['openings'] if o['kind'] == 'door' and 'caregiver_bath' in o['connects']]
    assert len(bath_doors) == 1 and set(bath_doors[0]['connects']) == {'caregiver', 'caregiver_bath'}

    # Zero dividing wall between Drawing Room and Living Hall
    g_walls = [w for w in b10['walls'] if w['floor'] == 0]
    for probe_ft in ((14.0, 12.0), (20.0, 6.0)):
        pt = Point((40.0 - probe_ft[1]) * FT_MM, (50.0 - probe_ft[0]) * FT_MM)
        for w in g_walls:
            assert LineString([w['a'], w['b']]).distance(pt) > 250.0, f'Wall blocks open Drawing–Living at {probe_ft}: {w["id"]}'

    # First & Second floor voids + simple-polygon invariant (zero interior holes on any space)
    for s in b10['spaces']:
        p = Polygon(s['polygon'])
        assert p.is_valid and not p.is_empty and len(p.interiors) == 0, f'Invalid or holed space: {s["id"]}'
    u_void = next(s for s in b10['spaces'] if s['id'] == 'u_open_to_below')
    s_void = next(s for s in b10['spaces'] if s['id'] == 's_raised_rooflight')
    assert 185.0 <= Polygon(u_void['polygon']).area / (FT_MM ** 2) <= 215.0
    assert math.isclose(Polygon(u_void['polygon']).area / (FT_MM ** 2), 190.0, abs_tol=0.1)
    assert math.isclose(Polygon(s_void['polygon']).area / (FT_MM ** 2), 216.25, abs_tol=0.1)

    # First & Second floor spaces partition their slabs with zero pairwise overlaps
    for f_idx in (1, 2):
        f_sp = {s['id']: Polygon(s['polygon']) for s in b10['spaces'] if s['floor'] == f_idx}
        f_ids = list(f_sp)
        for i in range(len(f_ids)):
            for j in range(i + 1, len(f_ids)):
                inter = f_sp[f_ids[i]].intersection(f_sp[f_ids[j]]).area
                assert inter < 1.0, f'Floor {f_idx} overlap: {f_ids[i]} <-> {f_ids[j]} ({inter:.2f} mm2)'


def test_home_icu_tv_margins_bed_alignment_and_sliders() -> None:
    b10 = _load(T10 / 'building.json')
    sc = _load(T10 / 'scene.json')
    op_by_id = {o['id']: o for o in b10['openings']}
    by_id = {}
    for n in sc['nodes']:
        assert n['id'] not in by_id, f'Duplicate node ID: {n["id"]}'
        by_id[n['id']] = n

    # Both interactive Home ICU 3-panel ultra-clear glass sliders
    ws = op_by_id['icu_west_slider']
    vs = op_by_id['icu_verandah_slider']
    assert ws['wall_ref'] == 'x=26.0' and ws['sliding'] is True and ws['slidingPanels'] == 3
    assert set(ws['connects']) == {'home_icu', 'living_hall'}
    w_span = ws['span_ft'][1] - ws['span_ft'][0]
    assert 0.45 - 1e-4 <= w_span / 12.0 <= 0.50 + 1e-4, f'icu_west_slider ratio out of 45-50%: {w_span/12.0}'
    assert vs['wall_ref'] == 'y=12.0' and vs['sliding'] is True and vs['slidingPanels'] == 3
    assert set(vs['connects']) == {'home_icu', 'verandah'}
    assert math.isclose(vs['span_ft'][1] - vs['span_ft'][0], 7.0, abs_tol=0.05)

    # Headlight-blocking high frosted clerestory over car porch & panoramic east window over boring court
    cl = op_by_id['icu_south_clerestory']
    assert cl['wall_ref'] == 'y=12.0' and cl['sill'] >= 2000 and cl['span_ft'][0] >= 33.5
    ew = op_by_id['icu_east_window_1']
    assert ew['wall_ref'] == 'x=45.0' and math.isclose(ew['span_ft'][1] - ew['span_ft'][0], 8.0, abs_tol=0.05)
    assert 'verandah_dining_french_bay' in op_by_id and op_by_id['verandah_dining_french_bay']['wall_ref'] == 'y=24.0'

    # Motion travel collision audit at t = 0.0, 0.5, 1.0 for BOTH sliders
    for oid, wall_axis, wall_c, min_clear in (
        ('icu_west_slider', 'y', (50.0 - 26.0) * FT, 1.55),
        ('icu_verandah_slider', 'x', (40.0 - 12.0) * FT, 2.04),
    ):
        motion = sc['door_motion'][oid]
        assert motion['initial'] == 0
        assert motion['clearWidth'] >= min_clear, f'{oid} clearWidth too small: {motion["clearWidth"]}'
        parts = motion['parts']
        assert len(parts) == 3
        for frac in (0.0, 0.5, 1.0):
            for i, pi in enumerate(parts):
                dxi, dyi, _ = (v * frac for v in pi['slide'])
                for nid_i in pi['ids']:
                    assert nid_i in by_id, f'Missing motion node {nid_i}'
                    bi = _world_bbox(sc, by_id[nid_i], dxi, dyi)
                    for j, pj in enumerate(parts):
                        if i == j:
                            continue
                        dxj, dyj, _ = (v * frac for v in pj['slide'])
                        for nid_j in pj['ids']:
                            assert not _ov3(bi, _world_bbox(sc, by_id[nid_j], dxj, dyj), eps=5e-4), (
                                f'{oid} t={frac}: {nid_i} collides with {nid_j}'
                            )
                    if wall_axis == 'y':
                        assert bi[1] >= wall_c + 0.060 - 5e-4, f'{oid}: {nid_i} penetrates x=26 wall'
                        assert bi[3] < 40.0 * FT - 0.060, f'{oid}: {nid_i} clips north wall'
                    else:
                        assert bi[0] >= wall_c + 0.060 - 5e-4, f'{oid}: {nid_i} penetrates y=12 wall'
                        assert bi[1] > (50.0 - 45.0) * FT + 0.060, f'{oid}: {nid_i} clips east ICU wall'
        # Every flush pull & standoff pin contacts its own glass sheet (zero floating hardware)
        for i, pi in enumerate(parts):
            gb = _world_bbox(sc, by_id[f't9-{oid}-p{i}-glass'])
            for nid_i in pi['ids']:
                if '-flush-' in nid_i or '-pin-' in nid_i:
                    assert _ov3(_world_bbox(sc, by_id[nid_i]), gb, eps=0.0), f'{oid}: floating hardware {nid_i}'
        # 100% jamb-to-jamb aperture clearance when parked at t=1.0
        for i, pi in enumerate(parts):
            dx, dy, _ = pi['slide']
            gb = _world_bbox(sc, by_id[f't9-{oid}-p{i}-glass'], dx, dy)
            if oid == 'icu_west_slider':
                assert gb[0] >= (40.0 - ws['span_ft'][0]) * FT - 0.01
            else:
                assert gb[4] <= (50.0 - vs['span_ft'][1]) * FT + 0.01
            # Parked panels stay clear of all interior furniture/decor/appliances
            for nid in pi['ids']:
                gn = by_id[nid]
                if gn['role'] not in ('glass', 'door'):
                    continue
                nb = _world_bbox(sc, gn, dx, dy)
                for fn in sc['nodes']:
                    if fn.get('floor') == 0 and fn.get('owner') != oid and fn.get('role') in ('furniture', 'decor', 'appliance'):
                        assert not _ov3(nb, _world_bbox(sc, fn), eps=0.002), f'{oid} parked {nid} hits {fn["id"]}'

    # Floor tracks must NOT overlap at the SW corner (26', 12')
    wb = _world_bbox(sc, by_id['t9-icu_west_slider-floor-track'])

    # Upper-floor 3-panel bypass terrace sliders: panel-vs-panel collision audit at t=0, 0.5, 1.0
    # plus parking wall clearance for ff_gallery_terrace_double_doors (x=26.5', y=14.2..19.6')
    for oid, exp_parts in (
        ('ff_gallery_terrace_double_doors', 3),  # 3-panel bypass (all 3 moving)
        ('ff_study_terrace_slider', 2),          # 3-panel telescoping (1 fixed + 2 moving)
        ('sf_hall_terrace_slider', 2),           # 3-panel telescoping (1 fixed + 2 moving)
    ):
        um = sc['door_motion'][oid]
        assert um['initial'] == 0 and len(um['parts']) == exp_parts
        for frac in (0.0, 0.5, 1.0):
            for i, pi in enumerate(um['parts']):
                dxi, dyi, _ = (v * frac for v in pi['slide'])
                for nid_i in pi['ids']:
                    bi = _world_bbox(sc, by_id[nid_i], dxi, dyi)
                    for j, pj in enumerate(um['parts']):
                        if i == j:
                            continue
                        dxj, dyj, _ = (v * frac for v in pj['slide'])
                        for nid_j in pj['ids']:
                            assert not _ov3(bi, _world_bbox(sc, by_id[nid_j], dxj, dyj), eps=5e-4), (
                                f'{oid} t={frac}: {nid_i} collides with {nid_j}'
                            )
                    if oid == 'ff_gallery_terrace_double_doors':
                        # Parked panels stack north on east exterior terrace face (-Y) without hitting y=12' study wall
                        assert bi[4] <= (50.0 - 26.5) * FT - 0.060 + 5e-4, f'{oid}: {nid_i} penetrates x=26.5 wall'
                        assert bi[3] < (40.0 - 12.0) * FT - 0.060, f'{oid}: {nid_i} clips y=12 study wall'
    vb = _world_bbox(sc, by_id['t9-icu_verandah_slider-floor-track'])
    assert not _ov3(wb, vb, eps=0.0), 'ICU west & verandah slider tracks intersect'
    w_th = _world_bbox(sc, by_id['t9-icu_west_slider-threshold'])
    assert not _ov3(w_th, vb, eps=0.0), 'ICU west slider threshold intersects verandah slider floor track'

    # Home ICU 55" OLED TV centered with EXACT EQUAL left & right drywall margins (abs_tol <= 5 mm)
    iw_sx1 = (40.0 - ws['span_ft'][0]) * FT
    north_inner_x = 40.0 * FT - 0.060
    tv_panel = by_id['home_icu/tv-55in-panel']
    tv_screen = by_id['home_icu/tv-55in']
    p_x0 = tv_panel['position'][0] - tv_panel['scale'][0] / 2.0
    p_x1 = tv_panel['position'][0] + tv_panel['scale'][0] / 2.0
    left_m = p_x0 - iw_sx1
    right_m = north_inner_x - p_x1
    assert left_m > 0.14 and right_m > 0.14, f'Margins too narrow: L={left_m:.4f}, R={right_m:.4f}'
    assert math.isclose(left_m, right_m, abs_tol=0.005), f'Unequal TV drywall margins: L={left_m:.4f} vs R={right_m:.4f}'

    # Bed aligned dead-on opposite the TV with head EAST & all sub-parts locked to same X
    bed_xs = {
        round(by_id[bid]['position'][0], 3)
        for bid in ('home_icu/bed-base', 'home_icu/bed-under-led', 'home_icu/mattress',
                    'home_icu/headboard', 'home_icu/duvet', 'home_icu/pillows')
    }
    assert len(bed_xs) == 1, f'ICU bed sub-parts misaligned in X: {bed_xs}'
    assert abs(by_id['home_icu/bed-base']['position'][0] - tv_screen['position'][0]) < 0.01
    assert by_id['home_icu/headboard']['position'][1] < by_id['home_icu/bed-base']['position'][1], 'ICU bed head must be EAST (-Y)'

    # Companion chair calibrated for ~12-14' TV viewing distance
    dist_ft = sc['tirumala10Metrics']['icu_companion_tv_dist_ft']
    assert 12.0 <= dist_ft <= 14.0, f'Companion chair TV distance outside 12-14 ft: {dist_ft}'

    # Key boutique Home ICU suite elements present
    for nid in (
        'home_icu/area-rug', 'home_icu/nightstand-n', 'home_icu/bedside-lamp-n',
        'home_icu/tv-55in-stone', 'home_icu/tv-soundbar', 'home_icu/east-pelmet',
        'home_icu/ceiling-tray', 'home_icu/south-art-0', 'home_icu/patient-monitor',
    ):
        assert nid in by_id, f'Missing Home ICU element: {nid}'


def test_minimal_verandah_car_porch_clearances_overlaps_and_renders() -> None:
    b10 = _load(T10 / 'building.json')
    sc = _load(T10 / 'scene.json')
    by_id = {n['id']: n for n in sc['nodes']}

    assert sc['context']['project_id'] == 'tirumala-10'
    assert sc['vegetation'] == [], 'Zero generic round shrub proxies allowed'

    # Strictly minimal Central Verandah furniture: ONLY 1 jhoola + 2 lounge chairs
    ver_furn = sorted(f['id'] for f in sc['furniture'] if f['id'].startswith('verandah/'))
    assert ver_furn == ['verandah/jhoola', 'verandah/lounge-chair-1', 'verandah/lounge-chair-2'], f'Got {ver_furn}'
    assert len([f for f in sc['furniture'] if f['id'].startswith('u_large_terrace/')]) <= 3
    assert len([f for f in sc['furniture'] if f['id'].startswith('s_open_terrace/')]) <= 2

    # Backless dual-sided sofa max z <= 0.62 m
    dual_nodes = [n for n in sc['nodes'] if n.get('owner') == 'living_hall/dual-sofa']
    assert dual_nodes
    max_z = max(_world_bbox(sc, dn)[5] for dn in dual_nodes)
    assert max_z <= 0.62, f'Dual-sided sofa must be backless (max z <= 0.62), got {max_z:.3f}'

    # Opaque mattresses on all beds & zero legacy window-surround boxes
    for n in sc['nodes']:
        assert n.get('role') != 'window-surround', f'Legacy window-surround found: {n["id"]}'
        if str(n['id']).endswith('/mattress'):
            assert n['material'] == 't9-bed-linen', f'Translucent mattress: {n["id"]}'

    # NE boring court signature elements
    for nid in ('ne_boring_court/borewell-apron', 'ne_boring_court/borewell-head', 'ne_boring_court/pump-housing', 'ne_boring_court/porch-step'):
        assert nid in by_id, f'Missing NE boring court node: {nid}'

    # Honda City sedan rotated East-West inside south bay of Central East Car Porch at z=-0.220 m
    # leaving >= 4'3" (1.295 m) clear north pedestrian arrival walkway!
    car_nodes = [n for n in sc['nodes'] if n.get('owner') == 'parked-car']
    assert car_nodes
    cbs = [_world_bbox(sc, cn) for cn in car_nodes]
    cx0, cy0, cz0 = min(b[0] for b in cbs), min(b[1] for b in cbs), min(b[2] for b in cbs)
    cx1, cy1, cz1 = max(b[0] for b in cbs), max(b[1] for b in cbs), max(b[2] for b in cbs)
    assert math.isclose(cz0, -0.220, abs_tol=0.015), f'Car tires not grounded on car porch (-0.220 m): {cz0:.4f}'
    assert (cy1 - cy0) > 4.2 and (cx1 - cx0) < 2.2, f'Car must be oriented East-West: dX={cx1-cx0:.2f}, dY={cy1-cy0:.2f}'
    north_wall_south_face_x = (40.0 - 12.0) * FT - 0.060
    walkway_clear_m = north_wall_south_face_x - cx1
    assert walkway_clear_m >= 1.295, f'Car porch north walkway < 4ft3in (1.295 m): {walkway_clear_m:.3f} m'
    south_wall_north_face_x = (40.0 - 24.0) * FT + 0.060
    assert cx0 > south_wall_north_face_x + 0.02, f'Car clips Kitchen north wall: {cx0:.3f} <= {south_wall_north_face_x:.3f}'
    assert cy0 > 0.21, f'Car front bumper clips East Sliding Car Gate: cy0={cy0:.3f}'
    assert cy1 < (50.0 - 34.02) * FT - 0.02, f'Car rear bumper clips verandah plinth: cy1={cy1:.3f}'

    # All royal window cornice hoods project OUTWARD (never into any indoor room!)
    sp_polys = {s['id']: Polygon(np.array(s['clear']) / 1000.0) for s in b10['spaces']}
    sp_kinds = {s['id']: s['kind'] for s in b10['spaces']}
    op_map = {o['id']: o for o in b10['openings']}
    hoods = [n for n in sc['nodes'] if str(n['id']).startswith('t10-hood-')]
    assert len(hoods) >= 12 and {n['floor'] for n in hoods} == {0, 1, 2}
    for h in hoods:
        oid = h['id'][len('t10-hood-'):]
        pt = Point(h['position'][0], h['position'][1])
        for r in op_map[oid]['connects']:
            if r in sp_polys and sp_kinds.get(r) not in OUTDOOR and sp_kinds.get(r) not in NON_WALKABLE:
                assert not sp_polys[r].contains(pt), f'Window hood {oid} projects INWARD into {r}!'

    # Upper terrace pergolas stay clear of upper terrace sliders & pendant lanterns use role='pergola'
    for per_ow, sl_id in (
        ('u_large_terrace/bp2-pergola', 'ff_study_terrace_slider'),
        ('s_open_terrace/bp2-pergola', 'sf_hall_terrace_slider'),
    ):
        assert f'{per_ow}-tie-n' in by_id and f'{per_ow}-tie-s' in by_id
        p_nodes = [n for n in sc['nodes'] if n.get('owner') == per_ow]
        s_nodes = [n for n in sc['nodes'] if n.get('owner') == sl_id]
        for pn in p_nodes:
            pb = _world_bbox(sc, pn)
            for sn in s_nodes:
                assert not _ov3(pb, _world_bbox(sc, sn), eps=0.001), f'{pn["id"]} intersects {sn["id"]}'
    for n in sc['nodes']:
        if 'pergola-lantern' in str(n['id']):
            assert n['role'] == 'pergola'

    # Louvered glazed skylight sun-breaker louvers exist & coping stays outside F2 indoor rooms
    louvers = [n for n in sc['nodes'] if str(n['id']).startswith('t10-skylight-louver-')]
    assert len(louvers) >= 14, f'Expected warm-teak skylight sun-breaker louvers, got {len(louvers)}'
    cap_node = by_id['t10-sunroof-jodhpur-cap']
    cap_verts = np.array(sc['assets'][cap_node['asset']]['vertices'], dtype=float)
    for rid in ('s_office_tv_hall', 's_lobby_passage', 's_stair_lobby'):
        in_p = sp_polys[rid].buffer(-0.065, join_style=2)
        for vx, vy, _ in cap_verts:
            assert not in_p.contains(Point(vx, vy)), f'Skylight Jodhpur coping protrudes into {rid} at ({vx:.3f},{vy:.3f})'

    # Zero duplicate furniture IDs & ZERO pairwise furniture/collider overlaps across ALL 3 floors!
    dup_furn = {k: v for k, v in Counter(f['id'] for f in sc['furniture']).items() if v > 1}
    assert not dup_furn, f'Duplicate furniture IDs: {dup_furn}'
    # Exclude sub-appliances intentionally inset inside the kitchen counter (sink, hob)
    inset_ids = {'kitchen/kitchen-sink', 'kitchen/kitchen-hob'}
    cols = [c for c in sc['colliders'] if c['id'] not in inset_ids]
    for i in range(len(cols)):
        pi = Polygon(cols[i]['polygon'])
        for j in range(i + 1, len(cols)):
            if cols[i]['floor'] != cols[j]['floor']:
                continue
            pj = Polygon(cols[j]['polygon'])
            assert not (pi.intersects(pj) and pi.intersection(pj).area > 1e-4), (
                f'Floor {cols[i]["floor"]} overlapping footprints: {cols[i]["id"]} <-> {cols[j]["id"]} '
                f'({pi.intersection(pj).area:.4f} m2)'
            )

    # Central verandah lawn border clears all verandah furniture
    lb = _world_bbox(sc, by_id['t10-verandah-lawn-coping'])
    lpoly = box(lb[0], lb[1], lb[3], lb[4])
    for c in cols:
        if c['floor'] == 0 and c['id'].startswith('verandah/'):
            cp = Polygon(c['polygon'])
            assert not (cp.intersects(lpoly) and cp.intersection(lpoly).area > 1e-4), f'{c["id"]} overlaps verandah lawn'

    # South stairwell spandrels seal 150 mm storey slab-edge gaps
    for sid, zlo, zhi in (('t10-south-stair-spandrel-f1', 3.000, 3.150), ('t10-south-stair-spandrel-f2', 6.150, 6.300)):
        sb = _world_bbox(sc, by_id[sid])
        assert sb[2] <= zlo + 1e-4 and sb[5] >= zhi - 1e-4

    # Every rendered view referenced by tour.html exists and is non-empty
    tour_html = (T10 / 'tour.html').read_text(encoding='utf-8')
    view_ids = re.findall(r"\['[^']+','([a-z0-9_]+)','", tour_html)
    assert len(view_ids) >= 28
    for vid in view_ids:
        rp = T10 / 'renders' / f'{vid}.png'
        assert rp.exists() and rp.stat().st_size > 10_000, f'Missing or empty tour render: {rp}'


def test_tirumala_10_gates_steps_columns_grounding_and_clean_labels() -> None:
    import trimesh
    from shapely.geometry import MultiPoint

    b10 = _load(T10 / 'building.json')
    sc = _load(T10 / 'scene.json')
    by_id = {n['id']: n for n in sc['nodes']}
    H = sc['floor_height']

    def _xy_z(n: dict, dx: float = 0.0, dy: float = 0.0, piv=None, ang: float = 0.0):
        a = sc['assets'][n['asset']]
        v = np.array(a['vertices'], dtype=float)
        f = np.array(a['indices'], dtype=int).reshape(-1, 3) if 'indices' in a else np.array(a['faces'], dtype=int)
        m_rot = trimesh.transformations.euler_matrix(*n['rotation'], 'sxyz')[:3, :3]
        pts = (v * np.array(n['scale'], dtype=float)) @ m_rot.T + np.array(n['position'], dtype=float)
        if piv is not None and ang != 0.0:
            ca, sa = math.cos(ang), math.sin(ang)
            d = pts[:, :2] - np.array(piv[:2], dtype=float)
            pts = np.column_stack([d[:, 0] * ca - d[:, 1] * sa + piv[0], d[:, 0] * sa + d[:, 1] * ca + piv[1], pts[:, 2]])
        pts = pts + np.array([dx, dy, 0.0])
        z_rng = (float(pts[:, 2].min()), float(pts[:, 2].max()))
        if n['asset'] in ('unit-box', 'unit-cube'):
            return MultiPoint(pts[:, :2]).convex_hull, z_rng
        tris = []
        for face in f:
            tri = pts[face]
            if np.cross(tri[1] - tri[0], tri[2] - tri[0])[2] > 1e-6:
                p = Polygon(tri[:, :2])
                if p.is_valid and p.area > 1e-8:
                    tris.append(p)
        return (unary_union(tris) if tris else box(*pts[:, :2].min(0), *pts[:, :2].max(0))), z_rng

    def _hits(pa, za, pb, zb, eps_z: float = 0.002, eps_a: float = 1e-4) -> bool:
        return za[0] < zb[1] - eps_z and za[1] > zb[0] + eps_z and pa.intersects(pb) and pa.intersection(pb).area > eps_a

    # 1. East sliding car gate & track clear plinth, slab, paving, pier & compound wall at t=0, 0.5, 1.0
    static_f0 = {
        nid: _xy_z(by_id[nid])
        for nid in (
            't10-house-plinth', 'F0-floor', 'car_porch/paving', 'car_porch/gate-pocket-bed',
            'east_setback/paving', 'ne_boring_court/paving', 'verandah/stone-deck',
            't10-east-south-pier', 't10-east-mid-pier', 't10-east-north-pier', 't10-boundary-east-south',
        )
    }
    esg = next(g for g in sc['gate_model'] if g['id'] == 'east-sliding-car-gate')
    sv = esg['parts'][0]['slide']
    for frac in (0.0, 0.5, 1.0):
        dx, dy = sv[0] * frac, sv[1] * frac
        for nid in esg['parts'][0]['ids']:
            pa, za = _xy_z(by_id[nid], dx=dx, dy=dy)
            for sid, (ps, zs) in static_f0.items():
                assert not _hits(pa, za, ps, zs), f'east-sliding-car-gate t={frac} {nid} hits {sid}'
    tp, tz = _xy_z(by_id['east-sliding-car-gate-track'])
    for sid, (ps, zs) in static_f0.items():
        assert not _hits(tp, tz, ps, zs), f'east-sliding-car-gate-track hits {sid}'

    # East pedestrian walk gate clears plinth, slab & piers across swing
    ewg = next(g for g in sc['gate_model'] if g['id'] == 'east-walk-gate')
    piv, ang = ewg['parts'][0]['pivot'], ewg['parts'][0]['angle']
    for frac in (0.0, 0.5, 1.0):
        for nid in ewg['parts'][0]['ids']:
            pa, za = _xy_z(by_id[nid], piv=piv, ang=ang * frac)
            for sid, (ps, zs) in static_f0.items():
                assert not _hits(pa, za, ps, zs), f'east-walk-gate t={frac} {nid} hits {sid}'

    # 2. All porch transition steps are unburied (zero overlap with plinth/slab/paving) & clear of parked car
    car_bs = [_world_bbox(sc, n) for n in sc['nodes'] if n.get('owner') == 'parked-car']
    for step_id in ('ne_boring_court/porch-step', 'east_setback/porch-step', 'verandah/porch-step', 'east-arrival-step-3'):
        pa, za = _xy_z(by_id[step_id])
        for sid, (ps, zs) in static_f0.items():
            assert not _hits(pa, za, ps, zs), f'{step_id} buried inside {sid}'
    vsb = _world_bbox(sc, by_id['verandah/porch-step'])
    assert not any(_ov3(vsb, cb, eps=0.001) for cb in car_bs), 'verandah/porch-step overlaps parked-car'

    # 3. Verandah & F1 terrace columns + sconces clear sliders/trims/walls, and F0 base shoes sit inside deck
    deck_b = _world_bbox(sc, by_id['verandah/stone-deck'])
    for ci in range(3):
        for cn in (n for n in sc['nodes'] if n.get('owner') == f'verandah/bp2-col-{ci}' and n['role'] == 'post'):
            cb = _world_bbox(sc, cn)
            assert cb[1] >= deck_b[1] - 1e-4 and cb[4] <= deck_b[4] + 1e-4, f'verandah col {ci} overhangs stone deck'
            assert cb[0] >= deck_b[0] + 0.060 - 1e-4 and cb[3] <= deck_b[3] - 0.060 + 1e-4
    for co in sorted({n.get('owner') for n in sc['nodes'] if 'bp2-col' in str(n.get('owner', ''))}):
        for cn in (n for n in sc['nodes'] if n.get('owner') == co):
            cb = _world_bbox(sc, cn)
            for sn in sc['nodes']:
                if sn.get('owner') == co or sn.get('floor') != cn.get('floor'):
                    continue
                if sn.get('role') in ('wall', 'joinery', 'sill', 'window-hood', 'door', 'glass', 'door-portal', 'finish') and sn['asset'] in ('unit-box', 'unit-cube'):
                    assert not _ov3(cb, _world_bbox(sc, sn), eps=0.002), f'{co} hits {sn["id"]} ({sn.get("owner")})'

    # 4. Verandah lounge chairs clear verandah_dining_french_bay sill by >= 50 mm
    sill_max_x = max(_world_bbox(sc, n)[3] for n in sc['nodes'] if n.get('owner') == 'verandah_dining_french_bay' and n['role'] == 'sill')
    for ch in ('verandah/lounge-chair-1', 'verandah/lounge-chair-2'):
        ch_min_x = min(_world_bbox(sc, n)[0] for n in sc['nodes'] if n.get('owner') == ch)
        assert ch_min_x - sill_max_x >= 0.050, f'{ch} too close to French bay sill: {(ch_min_x - sill_max_x)*1000:.1f} mm'

    # 5. Grounded legs/plinths/uprights on dining chairs, FF master nightstands/bench, SF office sofa, store rack & chandelier bars
    d_legs = [n for n in sc['nodes'] if str(n['id']).startswith('dining/chair-') and '-leg-' in str(n['id'])]
    assert len(d_legs) == 32, f'Expected 32 grounded dining chair legs (8 chairs x 4), got {len(d_legs)}'
    for ln in d_legs:
        lb = _world_bbox(sc, ln)
        assert math.isclose(lb[2], 0.0, abs_tol=1e-3) and math.isclose(lb[5], 0.42, abs_tol=1e-3)
    for pid, exp_z0 in (
        ('u_master_bedroom/nightstand-w-plinth', H),
        ('u_master_bedroom/nightstand-e-plinth', H),
        ('u_master_bedroom/foot-bench-plinth', H),
        ('s_office_tv_hall/sofa-plinth', 2 * H + 0.014),
        ('store/rack-post-00', 0.0),
        ('store/rack-post-11', 0.0),
    ):
        assert pid in by_id, f'Missing grounding support node: {pid}'
        assert math.isclose(_world_bbox(sc, by_id[pid])[2], exp_z0, abs_tol=0.002)
    assert 's-rooflight-dining-chand-bar' in by_id and 's-rooflight-living-chand-bar' in by_id

    # Unified-pitch skylight louvers are pairwise non-overlapping
    louver_nodes = [n for n in sc['nodes'] if str(n['id']).startswith('t10-skylight-louver-')]
    assert len(louver_nodes) >= 20
    louver_bs = [_world_bbox(sc, n) for n in louver_nodes]
    for i in range(len(louver_bs)):
        for j in range(i + 1, len(louver_bs)):
            assert not _ov3(louver_bs[i], louver_bs[j], eps=0.001), f'Overlapping skylight louvers {i} <-> {j}'

    # 6. Zero parapet/coping/pilaster/fascia indoor protrusions
    outdoor_ids = {'ne_boring_court', 'west_gully', 'east_setback', 'car_porch', 'verandah', 'u_large_terrace', 's_open_terrace', 'u_open_to_below', 's_raised_rooflight'}
    indoor_f = {0: {}, 1: {}, 2: {}}
    for s in b10['spaces']:
        if s['id'] not in outdoor_ids:
            indoor_f[s['floor']][s['id']] = Polygon(np.array(s['polygon']) / 1000.0).buffer(-0.062, join_style=2)
    for n in sc['nodes']:
        if n.get('role') in ('parapet', 'coping', 'band') and not str(n['id']).startswith(('s-rooflight', 't10-sunroof', 't10-roof-')):
            f = n.get('floor', 0)
            if f not in indoor_f:
                continue
            pa, _ = _xy_z(n)
            for sid, sp in indoor_f[f].items():
                assert not (sp.intersects(pa) and sp.intersection(pa).area > 1e-4), f'{n["id"]} protrudes into {sid}'

    # 7. Clean CAD schedule room names (<= 29 chars, no mid-word truncation) & no raw backticks in tour/catalog prose
    for s in b10['spaces']:
        assert len(s['name']) <= 29, f'Room name exceeds 29-char schedule width: {s["id"]} -> {s["name"]!r}'
    tour_html = (T10 / 'tour.html').read_text(encoding='utf-8')
    assert '`' not in tour_html.split('const views=[', 1)[1].split('];', 1)[0], 'Raw Markdown backticks found in tour.html captions'
    cat_entry = next(item for item in _load(GALLERY / 'catalog.json') if item['id'] == 'tirumala-10')
    assert '`' not in cat_entry['description'], 'Raw Markdown backticks found in catalog.json description'

    # 8. Ground-floor charcoal perimeter floor inlays sit cleanly ABOVE the 9 mm ivory-vitrified floor tile,
    #    below area-rug top surfaces, strictly inside their host rooms, pairwise disjoint, and clash-free.
    f0_space_polys = {
        s['id']: Polygon(np.array(s['polygon']) / 1000.0)
        for s in b10['spaces'] if s['floor'] == 0
    }
    inlay_specs = (
        ('t10-drawing-living-border', unary_union([f0_space_polys['drawing_room'], f0_space_polys['living_hall']])),
        ('home_icu/floor-border', f0_space_polys['home_icu']),
        ('g-dining-border', f0_space_polys['dining_hall']),
        ('g-kitchen-border', f0_space_polys['kitchen']),
    )
    f0_tile_top = _world_bbox(sc, by_id['living_hall/floor'])[5]
    inlay_geoms = {}
    for iid, host_poly in inlay_specs:
        assert iid in by_id, f'Missing charcoal floor inlay: {iid}'
        ip, iz = _xy_z(by_id[iid])
        assert iz[0] >= f0_tile_top - 1e-4 and iz[1] > f0_tile_top + 0.001, (
            f'{iid} buried under {f0_tile_top:.4f} m floor tile: z={iz}'
        )
        assert iz[1] < 0.014, f'{iid} exceeds rug surface height: z={iz}'
        assert ip.difference(host_poly).area < 1e-4, f'{iid} extends outside its host room polygon'
        inlay_geoms[iid] = (ip, iz)
    inlay_ids = list(inlay_geoms)
    for i in range(len(inlay_ids)):
        for j in range(i + 1, len(inlay_ids)):
            pi, _ = inlay_geoms[inlay_ids[i]]
            pj, _ = inlay_geoms[inlay_ids[j]]
            assert not (pi.intersects(pj) and pi.intersection(pj).area > 1e-4), (
                f'Floor inlays overlap: {inlay_ids[i]} <-> {inlay_ids[j]}'
            )
    clash_roles = {'wall', 'rug', 'threshold', 'decor', 'furniture', 'detail', 'door-portal', 'curtain', 'joinery', 'glass'}
    vd_p, vd_z = _xy_z(by_id['verandah/stone-deck'])
    for iid, (ip, iz) in inlay_geoms.items():
        assert not _hits(ip, iz, vd_p, vd_z, eps_z=1e-4, eps_a=1e-4), f'{iid} clips verandah/stone-deck'
        for on in sc['nodes']:
            if on['id'] == iid or on.get('floor') != 0 or on.get('role') not in clash_roles:
                continue
            ob = _world_bbox(sc, on)
            if ob[2] >= iz[1] - 1e-4 or ob[5] <= iz[0] + 1e-4:
                continue
            op, oz = _xy_z(on)
            assert not _hits(ip, iz, op, oz, eps_z=1e-4, eps_a=1e-4), (
                f'{iid} overlaps F0 {on["role"]} {on["id"]} (owner={on.get("owner")})'
            )

    # 9. F2 skylight safety guardrail abutment posts sit cleanly visible outside (flush against) s-wall-8 & s-wall-11
    sw8_min_x = min(_world_bbox(sc, n)[0] for n in sc['nodes'] if str(n['id']).startswith('s-wall-8/'))
    sw11_max_x = max(_world_bbox(sc, n)[3] for n in sc['nodes'] if str(n['id']).startswith('s-wall-11/'))
    p0 = _world_bbox(sc, by_id['s-rooflight-safety-0-post-start'])
    p2 = _world_bbox(sc, by_id['s-rooflight-safety-2-post-end'])
    assert p0[3] <= sw8_min_x + 1e-4, f's-rooflight-safety-0-post-start buried in s-wall-8: {p0[3]:.4f} > {sw8_min_x:.4f}'
    assert sw8_min_x - p0[3] <= 0.005, f'Gap between s-rooflight-safety-0-post-start and s-wall-8: {sw8_min_x - p0[3]:.4f} m'
    assert p2[0] >= sw11_max_x - 1e-4, f's-rooflight-safety-2-post-end buried in s-wall-11: {p2[0]:.4f} < {sw11_max_x:.4f}'
    assert p2[0] - sw11_max_x <= 0.005, f'Gap between s-rooflight-safety-2-post-end and s-wall-11: {p2[0] - sw11_max_x:.4f} m'
    r0 = _world_bbox(sc, by_id['s-rooflight-safety-0-rail-teak'])
    r2 = _world_bbox(sc, by_id['s-rooflight-safety-2-rail-teak'])
    assert r0[3] >= sw8_min_x - 1e-4 and r2[0] <= sw11_max_x + 1e-4

    # 10. Plan-reference mezzanine gallery finished clear widths match actual F1 wall-plaster to teak-handrail gaps
    pref = _load(T10 / 'plan-reference.json')
    mgw = pref['vertical_alignment']['light_shaft']['mezzanine_gallery_widths']
    assert math.isclose(
        ((40.0 - 12.0) * FT - 0.060) - _world_bbox(sc, by_id['u-void-guard-north-living-rail-teak'])[3],
        mgw['north_bridge']['clear_m'], abs_tol=0.002,
    )
    assert math.isclose(
        ((50.0 - 8.0) * FT - 0.060) - _world_bbox(sc, by_id['u-void-guard-west-living-rail-teak'])[4],
        mgw['west_gallery_north']['clear_m'], abs_tol=0.002,
    )
    assert math.isclose(
        ((50.0 - 5.5) * FT - 0.060) - _world_bbox(sc, by_id['u-void-guard-west-living-rail-teak'])[4],
        mgw['west_gallery_south']['clear_m'], abs_tol=0.002,
    )
    assert math.isclose(
        _world_bbox(sc, by_id['u-void-guard-south-living-rail-teak'])[0] - ((40.0 - 29.0) * FT + 0.060),
        mgw['sw_corridor']['clear_m'], abs_tol=0.002,
    )
    assert math.isclose(
        ((50.0 - 17.0) * FT - 0.060) - _world_bbox(sc, by_id['u-void-guard-west-dining-rail-teak'])[4],
        mgw['stair_arrival_bridge']['clear_m'], abs_tol=0.002,
    )
    assert math.isclose(
        _world_bbox(sc, by_id['u-void-guard-east-living-rail-teak'])[1] - ((50.0 - 26.5) * FT + 0.060),
        mgw['east_living_bridge']['clear_m'], abs_tol=0.002,
    )
    assert math.isclose(
        ((40.0 - 20.5) * FT - 0.060) - _world_bbox(sc, by_id['u-void-guard-north-dining-rail-teak'])[3],
        mgw['se_verandah_bridge']['clear_m'], abs_tol=0.002,
    )
    assert math.isclose(
        _world_bbox(sc, by_id['u-void-guard-east-dining-rail-teak'])[1] - ((50.0 - 34.0) * FT + 0.060),
        mgw['east_dining_bridge']['clear_m'], abs_tol=0.002,
    )
    assert math.isclose(
        _world_bbox(sc, by_id['u-void-guard-east-dining-rail-teak'])[1] - ((50.0 - 34.0) * FT + 0.064 + 0.024 + 0.014),
        mgw['east_dining_bridge']['clear_beside_fluted_wall_m'], abs_tol=0.002,
    )

    # 11. All swung door leaves clear furniture/decor/fixture/curtain (including master_bedroom_door vs wardrobe)
    for dn in sc['nodes']:
        if dn.get('role') != 'door':
            continue
        dow = str(dn.get('owner', ''))
        if 'slider' in dow or 'gate' in dow or 'terrace_double' in dow:
            continue
        db = _world_bbox(sc, dn)
        if db[5] - db[2] < 1.0:
            continue
        dp, dz = _xy_z(dn)
        for on in sc['nodes']:
            if on.get('floor') != dn.get('floor') or on.get('owner') == dn.get('owner'):
                continue
            if on.get('role') not in ('furniture', 'decor', 'fixture', 'curtain'):
                continue
            if not _ov3(db, _world_bbox(sc, on), eps=0.005):
                continue
            op, oz = _xy_z(on)
            assert not _hits(dp, dz, op, oz, eps_z=0.005, eps_a=5e-4), (
                f'Door leaf {dn["id"]} ({dow}) collides with {on["id"]} ({on.get("owner")}, {on.get("role")})'
            )

    # 12. All planters, palms & bougainvillea troughs/foliage clear curtains, walls, parapets, copings, railings & pergolas
    plant_owners = {
        str(n.get('owner', ''))
        for n in sc['nodes']
        if any(k in str(n.get('owner', '')).lower() for k in ('palm', 'boug', 'planter'))
    }
    solid_plant_blocks = {'curtain', 'wall', 'parapet', 'coping', 'railing', 'pergola', 'furniture'}
    for pn in sc['nodes']:
        pow_ = str(pn.get('owner', ''))
        if pow_ not in plant_owners:
            continue
        pb = _world_bbox(sc, pn)
        for on in sc['nodes']:
            if str(on.get('owner', '')) == pow_ or on.get('floor') != pn.get('floor'):
                continue
            if on.get('role') not in solid_plant_blocks:
                continue
            if not _ov3(pb, _world_bbox(sc, on), eps=0.002):
                continue
            pp, pz = _xy_z(pn)
            op, oz = _xy_z(on)
            assert not _hits(pp, pz, op, oz, eps_z=0.002, eps_a=1e-4), (
                f'Planter {pow_} ({pn["id"]}) collides with {on["id"]} ({on.get("role")}, owner={on.get("owner")})'
            )

    # 13. Upper-floor terrace sliders & thresholds/tracks clear u-terrace-pavers / s-terrace-pavers at t=0, 0.5, 1.0,
    #     verandah/stone-deck clears icu_verandah_slider threshold & main_double_doors leaves,
    #     and car_porch/walkway-divider stops cleanly before verandah/porch-step.
    for oid, paver_id in (
        ('ff_gallery_terrace_double_doors', 'u-terrace-pavers'),
        ('ff_study_terrace_slider', 'u-terrace-pavers'),
        ('sf_hall_terrace_slider', 's-terrace-pavers'),
    ):
        pp, pz = _xy_z(by_id[paver_id])
        um = sc['door_motion'][oid]
        for frac in (0.0, 0.5, 1.0):
            for part in um['parts']:
                dx, dy, _ = (v * frac for v in part['slide'])
                for nid in part['ids']:
                    np_, nz = _xy_z(by_id[nid], dx=dx, dy=dy)
                    assert not _hits(np_, nz, pp, pz, eps_z=1e-3, eps_a=1e-4), (
                        f'{oid} t={frac} {nid} scrapes/buries in {paver_id}'
                    )
        for tid in (f't9-{oid}-floor-track', f't9-{oid}-threshold'):
            if tid in by_id:
                tp, tz = _xy_z(by_id[tid])
                assert not _hits(tp, tz, pp, pz, eps_z=1e-3, eps_a=1e-4), f'{tid} buried in {paver_id}'
    vth_p, vth_z = _xy_z(by_id['t9-icu_verandah_slider-threshold'])
    assert not _hits(vth_p, vth_z, vd_p, vd_z, eps_z=1e-3, eps_a=1e-4), 'icu_verandah_slider threshold buried in verandah/stone-deck'
    for mn in sc['nodes']:
        if mn.get('owner') == 'main_double_doors' and mn.get('role') == 'door':
            mp, mz = _xy_z(mn)
            assert not _hits(mp, mz, vd_p, vd_z, eps_z=1e-3, eps_a=1e-4), f'{mn["id"]} scrapes verandah/stone-deck'
    for pid, fl_p in (('u-terrace-pavers', 1), ('s-terrace-pavers', 2)):
        pp, pz = _xy_z(by_id[pid])
        for dn in sc['nodes']:
            if dn.get('floor') == fl_p and dn.get('role') == 'door':
                dp, dz = _xy_z(dn)
                assert not _hits(dp, dz, pp, pz, eps_z=1e-3, eps_a=1e-4), f'{dn["id"]} ({dn.get("owner")}) scrapes {pid}'
    wd_b = _world_bbox(sc, by_id['car_porch/walkway-divider'])
    assert not _ov3(wd_b, vsb, eps=1e-4), 'car_porch/walkway-divider overlaps verandah/porch-step'

    # 14. Zero raw Markdown backticks in exported intent/project notes
    for fname in ('intent.json', 'project.floorforge.json'):
        assert '`' not in (T10 / fname).read_text(encoding='utf-8'), f'Raw backticks found in {fname}'
