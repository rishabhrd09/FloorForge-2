"""Verification tests for the Tirumala 9 modern-traditional connected corner home."""
from __future__ import annotations

import json
import math
from pathlib import Path

from shapely.geometry import LineString, Point, box

ROOT = Path(__file__).resolve().parents[1]
GALLERY = ROOT / 'examples/gallery'
T9 = GALLERY / 'tirumala-9'
T7 = GALLERY / 'tirumala-7'
FT = 0.3048


def _load(path: Path) -> dict | list:
    return json.loads(path.read_text())


def test_tirumala_9_catalog_and_prior_samples_preserved() -> None:
    catalog = _load(GALLERY / 'catalog.json')
    by_id = {item['id']: item for item in catalog}
    for preserved in ('bungalow', 'bungalow-part-2', 'tirumala-6', 'tirumala-7', 'tirumala-8'):
        assert preserved in by_id, f'Prior sample must remain in catalog.json: {preserved}'
    assert 'tirumala-9' in by_id, 'Tirumala 9 must be registered in catalog.json'
    e = by_id['tirumala-9']
    assert e['title'] == 'Tirumala 9'
    assert e['basedOnSample'] == 'tirumala-7'
    assert e['directory'] == 'gallery/tirumala-9'
    assert e['bedrooms'] == 4
    assert e['storeys'] == 3
    assert e['widthFt'] == 40
    assert e['depthFt'] == 50
    assert e['roofAccess'] is False
    assert e['terraceAccess'] is True
    assert e['planHash'] != by_id['tirumala-7']['planHash']


def test_tirumala_9_exports_present_and_checked() -> None:
    required = [
        'building.json', 'scene.json', 'model.glb', 'model.ifc',
        'drawings.pdf', 'floorplans.dxf', 'preview.html', 'tour.html',
        'FloorForge-export.zip', 'manifest.json', 'plan-reference.json',
        'export-checks.json', 'REVIEW_BEFORE_USE.txt', 'report.json',
    ]
    for name in required:
        p = T9 / name
        assert p.exists() and p.stat().st_size > 0, f'Missing or empty export: {p}'
    assert (GALLERY / 'briefs/tirumala-9.json').exists()
    assert (GALLERY / 'thumbnails/tirumala-9.png').exists()

    ec = _load(T9 / 'export-checks.json')
    assert ec['dxf']['status'] == 'ezdxf_reimport_pass'
    assert ec['glb']['status'] == 'trimesh_reimport_pass'
    assert ec['ifc']['status'] == 'STEP_reference_check_pass'

    preview = (T9 / 'preview.html').read_text(encoding='utf-8')
    assert 'data-slider-ctrl="icu_west_slider"' in preview
    assert 'data-slider-ctrl="icu_north_slider"' in preview
    assert 'data-slider-ctrl="all"' in preview


def test_tirumala_9_preserves_tirumala_7_room_inventory() -> None:
    b7 = _load(T7 / 'building.json')
    b9 = _load(T9 / 'building.json')
    ids7 = sorted((s['floor'], s['id']) for s in b7['spaces'])
    ids9 = sorted((s['floor'], s['id']) for s in b9['spaces'])
    assert ids9 == ids7, 'Tirumala 9 must preserve Tirumala 7 structural room inventory'
    assert b9['planning'].get('tirumala9') is True


def test_drawing_room_open_connected_to_living_hall() -> None:
    b9 = _load(T9 / 'building.json')
    g_walls = [w for w in b9['walls'] if w['floor'] == 0]

    # Neither the south dividing wall (y=16', x=8..17.5') nor the east interior dividing wall
    # (x=17.5', y=9..16') may exist in ground floor walls!
    south_probe = Point((40.0 - 16.0) * 304.8, (50.0 - 12.75) * 304.8)
    east_interior_probe = Point((40.0 - 12.5) * 304.8, (50.0 - 17.5) * 304.8)
    for w in g_walls:
        seg = LineString([w['a'], w['b']])
        assert seg.distance(south_probe) > 200.0, f'Dividing south wall still blocks Drawing–Living: {w["id"]} {w["a_ft"]}->{w["b_ft"]}'
        assert seg.distance(east_interior_probe) > 200.0, f'Dividing east wall still blocks Drawing–Living: {w["id"]} {w["a_ft"]}->{w["b_ft"]}'

    # Continuous widened 4.0 ft north gully across BOTH Caregiver Room (8x8 ft) & Drawing Room (9.5x12 ft)!
    sp_by_id = {(s['floor'], s['id']): s for s in b9['spaces']}
    cg_sp = sp_by_id[(0, 'caregiver')]
    dr_sp = sp_by_id[(0, 'drawing_room')]
    assert cg_sp['y_ft'] == [4.0, 12.0], f'Caregiver north wall must be shifted south to y=4.0: {cg_sp["y_ft"]}'
    assert dr_sp['y_ft'] == [4.0, 16.0], f'Drawing Room north wall must be shifted south to y=4.0: {dr_sp["y_ft"]}'
    gully_sp = sp_by_id[(0, 'outside_gully')]
    assert gully_sp.get('drawingGullyWidthFt') == 4.0
    assert gully_sp.get('caregiverGullyWidthFt') == 4.0
    from shapely.geometry import Polygon as _Poly
    gully_poly = _Poly([(p[0] / 304.8, p[1] / 304.8) for p in gully_sp['polygon']])
    # Midpoints of widened north gully in front of BOTH Drawing Room & Caregiver Room must lie inside outside_gully!
    assert gully_poly.contains(Point(40.0 - 3.0, 50.0 - 12.75)), 'Widened 4ft gully polygon missing y=2..4 strip at Drawing Room'
    assert gully_poly.contains(Point(40.0 - 3.0, 50.0 - 4.0)), 'Widened 4ft gully polygon missing y=2..4 strip at Caregiver Room'
    # Old y=2.0 wall segments (x=0..17.5') and old x=8.0, y=2..4' protruding return wall must be GONE!
    for probe_x_ft in (4.0, 12.75):
        old_pt = Point((40.0 - 2.0) * 304.8, (50.0 - probe_x_ft) * 304.8)
        new_pt = Point((40.0 - 4.0) * 304.8, (50.0 - probe_x_ft) * 304.8)
        for w in g_walls:
            assert LineString([w['a'], w['b']]).distance(old_pt) > 400.0, f'Old y=2 north wall still blocks gully at x={probe_x_ft}: {w["id"]}'
        assert any(LineString([w['a'], w['b']]).distance(new_pt) < 10.0 for w in g_walls), (
            f'Missing stepped-south north wall at y=4.0, x={probe_x_ft}'
        )
    protruding_divider = Point((40.0 - 3.0) * 304.8, (50.0 - 8.0) * 304.8)
    for w in g_walls:
        assert LineString([w['a'], w['b']]).distance(protruding_divider) > 250.0, (
            f'Old x=8, y=2..4 protruding caregiver wall still blocks gully: {w["id"]}'
        )

    # Exterior east wall of Drawing Room facing covered_entry (x=17.5', y=4..9') MUST remain intact!
    east_ext_probe = Point((40.0 - 6.5) * 304.8, (50.0 - 17.5) * 304.8)
    assert any(LineString([w['a'], w['b']]).distance(east_ext_probe) < 10.0 for w in g_walls), (
        'Exterior wall between Drawing Room and Covered Entry must remain'
    )

    # caregiver_north_door & drawing_north_window on y=4.0; drawing_east_door removed; drawing_east_window_1/2 in y=[4,9]
    op_by_id = {o['id']: o for o in b9['openings']}
    assert 'drawing_east_door' not in op_by_id
    cnd = op_by_id['caregiver_north_door']
    assert cnd['wall_ref'] == 'y=4.0' and 0.0 < cnd['span_ft'][0] < cnd['span_ft'][1] < 8.0
    dnw = op_by_id['drawing_north_window']
    assert dnw['wall_ref'] == 'y=4.0' and 8.0 < dnw['span_ft'][0] < dnw['span_ft'][1] < 17.5
    cww = op_by_id['caregiver_west_window']
    assert cww['wall_ref'] == 'x=0.0' and 4.0 < cww['span_ft'][0] < cww['span_ft'][1] < 12.0
    for wid in ('drawing_east_window_1', 'drawing_east_window_2'):
        w = op_by_id[wid]
        assert w['wall_ref'] == 'x=17.5'
        assert 4.0 < w['span_ft'][0] < w['span_ft'][1] < 9.0, f'{wid} overhangs exterior wall y=[4,9]: {w["span_ft"]}'


def test_icu_opaque_tv_wall_and_openable_transparent_sliding_doors() -> None:
    b9 = _load(T9 / 'building.json')
    sc = _load(T9 / 'scene.json')
    op_by_id = {o['id']: o for o in b9['openings']}

    # Old small/fixed openings & split ICU east window pair replaced
    assert 'icu_west_clear_opening' not in op_by_id
    assert 'icu_north_fixed_glazing_west' not in op_by_id
    assert 'icu_north_fixed_glazing_east' not in op_by_id
    assert 'icu_east_window_2' not in op_by_id, 'Twin ICU east windows must be replaced by one large modern window'
    iew = op_by_id['icu_east_window_1']
    assert iew['wall_ref'] == 'x=39.0'
    assert math.isclose(iew['span_ft'][1] - iew['span_ft'][0], 9.0, abs_tol=0.05)
    assert abs(0.5 * (iew['span_ft'][0] + iew['span_ft'][1]) - 16.5) <= 0.35, 'Single ICU east window should align near room center (16.5 ft)'
    assert iew['span_ft'][1] <= 21.2, 'ICU east window must stay clear of y=22.0 kitchen north wall'

    for oid, expected_wall, expected_connects, expected_ratio, expected_ft, expected_panels, min_clear_m in (
        ('icu_west_slider', 'x=24.0', {'home_icu', 'living_hall'}, 0.40, 6.00, 3, 1.75),
        ('icu_north_slider', 'y=9.0', {'home_icu', 'verandah'}, 0.75, 11.25, 4, 3.30),
    ):
        assert oid in op_by_id, f'Missing required sliding glass door: {oid}'
        o = op_by_id[oid]
        assert o['kind'] == 'glazed'
        assert o['sliding'] is True
        assert o['slidingPanels'] == expected_panels
        assert o['wall_ref'] == expected_wall
        assert set(o['connects']) == expected_connects
        assert o['sill'] == 0
        assert o['height'] == 2550
        span_ft = abs(o['span_ft'][1] - o['span_ft'][0])
        assert math.isclose(span_ft / 15.0, expected_ratio, abs_tol=1e-4), (
            f'{oid} must span {int(expected_ratio*100)}% of 15ft wall, got {span_ft}ft'
        )
        assert math.isclose(o['width'], expected_ft * 304.8, abs_tol=0.5)

        # Verify native interactive door_motion with expected moving parts & unique valid node IDs
        motion = sc['door_motion'][oid]
        assert motion['initial'] == 0
        assert motion['clearWidth'] >= min_clear_m, f'{oid} must clear >={min_clear_m} m when open, got {motion["clearWidth"]}'
        parts = motion['parts']
        assert len(parts) == expected_panels

    # Verify northern 60% of Home ICU west wall (starting from verandah corner y=9.0') is solid opaque
    west_o = op_by_id['icu_west_slider']
    assert math.isclose(west_o['span_ft'][0], 17.80, abs_tol=0.05)
    assert math.isclose(west_o['span_ft'][1], 23.80, abs_tol=0.05)
    assert math.isclose(1.0 - (west_o['span_ft'][1] - west_o['span_ft'][0]) / 15.0, 0.60, abs_tol=1e-4)

    # Verify every node ID is unique and every door_motion ID resolves cleanly
    nodes_by_id = {}
    for n in sc['nodes']:
        assert n['id'] not in nodes_by_id, f'Duplicate node ID: {n["id"]}'
        nodes_by_id[n['id']] = n

    for oid, motion in sc['door_motion'].items():
        for part in motion.get('parts', []):
            assert part['ids'], f'Empty motion part in {oid}'
            assert any(abs(v) > 0.2 for v in part.get('slide', [0, 0, 0])) or 'pivot' in part
            for nid in part['ids']:
                assert nid in nodes_by_id, f'Missing motion node {nid} in {oid}'
        for layer in motion.get('layers', []):
            for nid in layer['ids']:
                assert nid in nodes_by_id, f'Missing layer node {nid} in {oid}'

    # Ultra-clear low-iron glass transparency check
    cg = sc['materials']['t9-clear-glass']
    assert cg['alpha'] <= 0.18 and cg['glassOpacity'] <= 0.16, 'Sliding glass must be clearly transparent'

    # Parked sliding panels:
    # - icu_west_slider parks on the LIVING-HALL (+Y) face of the opaque wall, clearing BOTH the entire 9ft aperture
    #   AND the 90-deg inward swing of main_double_doors east leaf (X_swing = 9.4488 - 0.060 - 0.8534 = 8.5354 m)!
    # - icu_north_slider parks inside Home ICU (-X) clear of east wall!
    x_main_door_swing = (40.0 - 9.0) * FT - 0.060 - (5.6 * 0.5 * FT)
    iw_aperture_x1 = (40.0 - 17.80) * FT
    y_east_inner = (50.0 - 39.0) * FT + 0.060
    for p_idx, part in enumerate(sc['door_motion']['icu_west_slider']['parts']):
        dx = part['slide'][0]
        assert dx > 0.0, 'icu_west_slider must slide north (+X)'
        glass = next(nodes_by_id[nid] for nid in part['ids'] if nodes_by_id[nid]['role'] == 'glass')
        assert glass['position'][1] > (50.0 - 24.0) * FT + 0.060, 'icu_west_slider must ride on living-hall (+Y) face clear of ICU TV'
        parked_x_min = glass['position'][0] + dx - glass['scale'][0] / 2.0
        parked_x_max = glass['position'][0] + dx + glass['scale'][0] / 2.0
        assert parked_x_min >= iw_aperture_x1 - 0.01, f'icu_west_slider panel {p_idx} does not clear 60% aperture: {parked_x_min} < {iw_aperture_x1}'
        assert parked_x_max < x_main_door_swing - 0.05, f'icu_west_slider panel {p_idx} conflicts with main_double_doors swing: {parked_x_max} >= {x_main_door_swing}'

    for p_idx, part in enumerate(sc['door_motion']['icu_north_slider']['parts']):
        dy = part['slide'][1]
        assert dy < 0.0, 'icu_north_slider must slide east (-Y)'
        glass = next(nodes_by_id[nid] for nid in part['ids'] if nodes_by_id[nid]['role'] == 'glass')
        parked_y_min = glass['position'][1] + dy - glass['scale'][1] / 2.0
        assert parked_y_min > y_east_inner, f'icu_north_slider panel {p_idx} clips east wall: {parked_y_min} <= {y_east_inner}'

    # Verify the two quad-tracks DO NOT collide at the NW corner of Home ICU!
    w_track = nodes_by_id['t9-icu_west_slider-floor-track']
    n_track = nodes_by_id['t9-icu_north_slider-floor-track']
    w_box = box(
        w_track['position'][0] - w_track['scale'][0] / 2.0,
        w_track['position'][1] - w_track['scale'][1] / 2.0,
        w_track['position'][0] + w_track['scale'][0] / 2.0,
        w_track['position'][1] + w_track['scale'][1] / 2.0,
    )
    n_box = box(
        n_track['position'][0] - n_track['scale'][0] / 2.0,
        n_track['position'][1] - n_track['scale'][1] / 2.0,
        n_track['position'][0] + n_track['scale'][0] / 2.0,
        n_track['position'][1] + n_track['scale'][1] / 2.0,
    )
    assert not w_box.intersects(n_box), f'Corner track overlap between ICU west & north sliders: {w_box.bounds} vs {n_box.bounds}'

    # Home ICU 55" OLED TV must be centered with EXACT EQUAL left (glass door) & right (verandah wall) margins
    # on the EAST (interior) face of the NORTHERN 50% opaque west wall (x=24.0', y=9.00..16.30'), aligned with bed!
    icu_tv = nodes_by_id['home_icu/tv-55in']
    icu_panel = nodes_by_id['home_icu/tv-55in-panel']
    west_wall_y = (50.0 - 24.0) * FT
    north_wall_inner_x = (40.0 - 9.0) * FT - 0.060
    assert west_wall_y - 0.16 < icu_tv['position'][1] < west_wall_y - 0.06, f'Home ICU TV not mounted on west wall interior face: {icu_tv["position"]}'
    panel_x0 = icu_panel['position'][0] - icu_panel['scale'][0] / 2.0
    panel_x1 = icu_panel['position'][0] + icu_panel['scale'][0] / 2.0
    left_margin = panel_x0 - iw_aperture_x1
    right_margin = north_wall_inner_x - panel_x1
    assert left_margin > 0.40 and right_margin > 0.40, f'Home ICU TV margins too narrow: L={left_margin:.3f}, R={right_margin:.3f}'
    assert math.isclose(left_margin, right_margin, abs_tol=0.005), f'Home ICU TV margins must be equal: L={left_margin:.4f} vs R={right_margin:.4f}'
    assert panel_x1 < n_box.bounds[0] - 0.05, f'Home ICU TV panel hits north slider track: {panel_x1} >= {n_box.bounds[0]}'
    bed_base = nodes_by_id['home_icu/bed-base']
    assert abs(bed_base['position'][0] - icu_tv['position'][0]) < 0.05, (
        f'Home ICU bed should align centered opposite 55" TV: bed X={bed_base["position"][0]:.3f} vs TV X={icu_tv["position"][0]:.3f}'
    )
    # Complete luxury Home ICU suite elements
    for suite_nid in (
        'home_icu/area-rug', 'home_icu/nightstand-n', 'home_icu/bedside-lamp-n',
        'home_icu/tv-55in-stone', 'home_icu/tv-soundbar', 'home_icu/east-pelmet',
        'home_icu/ceiling-tray', 'home_icu/south-art-0',
    ):
        assert suite_nid in nodes_by_id, f'Missing upgraded Home ICU suite element: {suite_nid}'


def test_bungalow_part_2_verandah_exterior_and_terrace_features() -> None:
    sc = _load(T9 / 'scene.json')
    mats = sc['materials']
    ids = {n['id'] for n in sc['nodes']}
    owners = {str(n.get('owner', '')) for n in sc['nodes']}

    assert sc['context']['project_id'] == 'tirumala-9'
    assert sc['vegetation'] == [], 'Zero generic round shrub proxies allowed'

    # Bungalow Part 2 key materials
    for mk in (
        'bp2-wall-ivory', 'bp2-plinth-stone', 'bp2-window-stone', 'bp2-jodhpur-trim',
        'bp2-jodhpur-stone', 'bp2-window-bronze', 'bp2-soffit-wood', 'bp2-veranda-stone',
        'bp2-teak', 'bp2-brass', 'bp2-pergola-glass', 't9-clear-glass', 't9-bed-linen',
    ):
        assert mk in mats, f'Missing material: {mk}'
    assert mats['t9-bed-linen'].get('alpha', 1.0) == 1.0

    # Zero translucent beds, zero old protruding boxy `window-surround` frames,
    # and zero orphaned 1.0 m legacy main-door pull bars
    for n in sc['nodes']:
        assert n.get('role') != 'window-surround', f'Legacy protruding window-surround remains: {n["id"]}'
        if n['id'].endswith('/mattress'):
            assert n['material'] == 't9-bed-linen', f'Translucent mattress: {n["id"]}'
        assert not (
            n.get('floor') == 0 and n.get('role') == 'door'
            and n.get('owner') == n.get('id') and n['scale'][2] >= 0.70
        ), f'Orphaned legacy door pull handle: {n["id"]}'

    # Ground verandah colonnade, solid boundary wall (no street stairs!), jhoola, seating, transom & car-porch soffit
    for nid in (
        't9-main-door-transom-frame',
        't9-ver-wall-west',
        't9-ver-wall-center',
        't9-ver-wall-east',
        't9-ver-coping-center',
        't9-lawn-turf-west',
        't9-lawn-turf-east',
        't9-open-beam-south',
        't9-open-beam-east',
        't9-drawing-living-border',
        'drawing_room/coffee-table-base',
        'living_hall/dual-sofa-base',
        'living/coffee-table-base',
        't9-sunroof-jodhpur-cap',
    ):
        assert nid in ids, f'Missing signature Tirumala 9 node: {nid}'
    assert not any(
        nid.startswith(('t9-verandah-step-', 't9-cheek-')) for nid in ids
    ), 'Exterior north verandah street stairs and cheek walls must be removed'
    assert 'verandah/entry-steps' not in owners and 'verandah/step-planter-w' not in owners and 'verandah/step-planter-e' not in owners

    # Backless dual-sided sofa replaces old solid-back terracotta sofa & behind-sofa console!
    import numpy as _np
    assert 'living/sofa-back' not in ids, 'Old solid-back sofa must be replaced by backless dual-sided sofa'
    assert 'living_hall/sofa-console' not in owners, 'Behind-sofa console must be removed for dual-sided access'
    dual_sofa_nodes = [n for n in sc['nodes'] if n.get('owner') == 'living_hall/dual-sofa']
    assert dual_sofa_nodes, 'Missing living_hall/dual-sofa nodes'
    max_dual_z = 0.0
    for dn in dual_sofa_nodes:
        verts = _np.array(sc['assets'][dn['asset']]['vertices'], dtype=float)
        rx, ry, rz = dn['rotation']
        cx_, sx_ = math.cos(rx), math.sin(rx)
        cy_, sy_ = math.cos(ry), math.sin(ry)
        cz_, sz_ = math.cos(rz), math.sin(rz)
        rm = _np.array([
            [cz_ * cy_, cz_ * sy_ * sx_ - sz_ * cx_, cz_ * sy_ * cx_ + sz_ * sx_],
            [sz_ * cy_, sz_ * sy_ * sx_ + cz_ * cx_, sz_ * sy_ * cx_ - cz_ * sx_],
            [-sy_, cy_ * sx_, cy_ * cx_],
        ])
        wpts = (verts * _np.array(dn['scale'])) @ rm.T + _np.array(dn['position'])
        max_dual_z = max(max_dual_z, float(wpts[:, 2].max()))
    assert max_dual_z <= 0.62, f'Dual-sided sofa must be backless (max world z <= 0.62 m), got {max_dual_z:.3f}'
    by_id = {n['id']: n for n in sc['nodes']}
    dual_y_ft = 40.0 - by_id['living_hall/dual-sofa-base']['position'][0] / FT
    assert 13.5 <= dual_y_ft <= 16.0, f'Dual-sided sofa should be shifted north toward Drawing Room, got y_ft={dual_y_ft:.2f}'
    # All 6 Home ICU hospital bed sub-parts must stay aligned together after shifting north toward the west TV wall
    bed_xs = {
        round(by_id[bid]['position'][0], 3)
        for bid in ('home_icu/bed-base', 'home_icu/bed-under-led', 'home_icu/mattress',
                    'home_icu/headboard', 'home_icu/duvet', 'home_icu/pillows')
    }
    assert len(bed_xs) == 1, f'Home ICU bed sub-parts misaligned in X: {bed_xs}'

    for ow in (
        'verandah/bp2-col-0',
        'verandah/bp2-col-1',
        'verandah/bp2-col-2',
        'verandah/bp2-col-3',
        'verandah/jhoola',
        'verandah/lounge-chair-1',
        'verandah/lounge-chair-2',
        'outside_gully/soffit',
        'car_porch/soffit',
        'living_hall/open-beams',
        'living_hall/dual-sofa',
        'u_large_terrace/soffit',
        'u_large_terrace/north-jhoola',
        'u_large_terrace/bp2-pergola',
        's_open_terrace/bp2-pergola',
        't9/facade-bands',
        't9/facade-sconces',
    ):
        assert ow in owners, f'Missing signature Tirumala 9 owner: {ow}'

    # Uncluttered ground verandah & covered entry: STRICTLY 2 lounge chairs + 1 hanging jhoola!
    # Also secondary pinching pier bp2-col-4 is omitted so the widened 4ft north gully mouth stays wide open.
    assert 'verandah/bp2-col-4' not in owners, 'Secondary pier bp2-col-4 must stay omitted to keep gully entry wide open'
    ver_furn_ids = sorted(
        f['id'] for f in sc['furniture']
        if f['id'].startswith(('verandah/', 'covered_entry/'))
    )
    assert ver_furn_ids == ['verandah/jhoola', 'verandah/lounge-chair-1', 'verandah/lounge-chair-2'], (
        f'Ground verandah/covered_entry must keep ONLY 2 chairs + 1 jhoola, got {ver_furn_ids}'
    )
    for removed_ow in (
        'verandah/coffee-table', 'covered_entry/bench', 'covered_entry/console',
        'verandah/door-planter-east', 'covered_entry/door-planter-west',
        'u_large_terrace/north-table', 'u_large_terrace/east-table', 'u_large_terrace/east-bench',
        's_open_terrace/table', 's_open_terrace/bench', 's_open_terrace/east-table',
    ):
        assert removed_ow not in owners, f'Removed clutter item still present: {removed_ow}'

    # Minimized upper open terrace furniture (ample walking space preserved!)
    f1_furn = [f['id'] for f in sc['furniture'] if f['id'].startswith('u_large_terrace/')]
    f2_furn = [f['id'] for f in sc['furniture'] if f['id'].startswith('s_open_terrace/')]
    assert len(f1_furn) <= 3, f'First-floor terrace should have minimal furniture (<=3 items), got {f1_furn}'
    assert len(f2_furn) <= 2, f'Second-floor terrace should have minimal furniture (<=2 items), got {f2_furn}'

    # Royal modern-traditional window hoods generated across all 3 floors — and ALL project OUTWARD (never indoors!)
    from shapely.geometry import Polygon
    from floorforge.spaces import NON_WALKABLE, OUTDOOR
    b9 = _load(T9 / 'building.json')
    sp = {s['id']: Polygon([(pt[0] / 1000.0, pt[1] / 1000.0) for pt in s['clear']]) for s in b9['spaces']}
    sk = {s['id']: s['kind'] for s in b9['spaces']}
    op_map = {o['id']: o for o in b9['openings']}
    hoods = [n for n in sc['nodes'] if str(n['id']).startswith('t9-hood-')]
    assert len(hoods) >= 8, f'Expected royal cornice hoods on exterior windows, got {len(hoods)}'
    assert {n['floor'] for n in hoods} == {0, 1, 2}, 'Royal window hoods should span all 3 floors'
    for h in hoods:
        oid = h['id'][len('t9-hood-'):]
        pt = Point(h['position'][0], h['position'][1])
        for r in op_map[oid]['connects']:
            if r in sp and sk.get(r) not in OUTDOOR and sk.get(r) not in NON_WALKABLE:
                assert not sp[r].contains(pt), f'Window hood {oid} projects INWARD into {r}!'

    # Plinth uses Bungalow Part 2 muted stone-grey & terraces use honed ivory stone
    by_id = {n['id']: n for n in sc['nodes']}
    assert by_id['t7-house-plinth']['material'] == 'bp2-plinth-stone'
    assert by_id['u-terrace-pavers']['material'] == 'bp2-veranda-stone'
    assert by_id['s-terrace-pavers']['material'] == 'bp2-veranda-stone'

    # Old opaque north verandah horizontal louver screen must be gone
    assert not any(n['id'].startswith('t7-boundary-north-verandah') for n in sc['nodes'])


def test_tirumala_9_review_regressions_clearances_and_exports() -> None:
    """Regression checks for car-gate clearance, slider hardware, pergola ties, sunroof coping,
    furniture overlaps, stale colliders/furniture, dollhouse lantern roles, and REVIEW_BEFORE_USE."""
    import hashlib
    import zipfile
    from collections import Counter
    import numpy as np
    from shapely.geometry import Polygon

    sc = _load(T9 / 'scene.json')
    by_id = {n['id']: n for n in sc['nodes']}

    def world_bbox(n: dict, dx: float = 0.0, dy: float = 0.0) -> tuple[float, float, float, float, float, float]:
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

    def ov3(a, b_, eps: float = 5e-4) -> bool:
        return (
            a[0] < b_[3] - eps and a[3] > b_[0] + eps
            and a[1] < b_[4] - eps and a[4] > b_[1] + eps
            and a[2] < b_[5] - eps and a[5] > b_[2] + eps
        )

    # 1. No floating/car-gate-impaling column inside north car gate (x_ft > 39.0') and zero pier overlap
    ver_cols = [n for n in sc['nodes'] if str(n.get('owner', '')).startswith('verandah/bp2-col-')]
    assert not any(n.get('owner') == 'verandah/bp2-col-5' for n in ver_cols)
    gate_nodes = [
        n for n in sc['nodes']
        if 'north-vehicle-gate' in str(n['id']) or 'north-car-gate' in str(n['id'])
    ]
    for cn in ver_cols:
        cb = world_bbox(cn)
        for gn in gate_nodes:
            assert not ov3(cb, world_bbox(gn), eps=0.001), f'Column {cn["owner"]} overlaps {gn["id"]}'

    # 2. All 4-panel slider nodes (glass, stiles, rails, pulls, pins, flush pulls) must stay clear of
    #    neighboring panels AND host/stop walls throughout travel (t=0, 0.5, 1.0)
    for oid, wall_axis, wall_c in (
        ('icu_west_slider', 'y', (50.0 - 24.0) * FT),
        ('icu_north_slider', 'x', (40.0 - 9.0) * FT),
    ):
        parts = sc['door_motion'][oid]['parts']
        for frac in (0.0, 0.5, 1.0):
            for i, pi in enumerate(parts):
                dxi, dyi, _ = (val * frac for val in pi['slide'])
                for nid_i in pi['ids']:
                    bi = world_bbox(by_id[nid_i], dxi, dyi)
                    for j, pj in enumerate(parts):
                        if i == j:
                            continue
                        dxj, dyj, _ = (val * frac for val in pj['slide'])
                        for nid_j in pj['ids']:
                            assert not ov3(bi, world_bbox(by_id[nid_j], dxj, dyj), eps=5e-4), (
                                f'{oid} t={frac}: {nid_i} intersects {nid_j}'
                            )
                    if wall_axis == 'y':
                        # icu_west_slider rides on LIVING-HALL (+Y) face of x=24.0' opaque wall (clear of ICU TV!)
                        assert bi[1] >= wall_c + 0.060 - 5e-4, f'{oid}: {nid_i} penetrates west wall'
                        assert bi[3] < (40.0 - 9.0) * FT - 0.060, f'{oid}: {nid_i} clips north wall'
                    else:
                        assert bi[3] <= wall_c - 0.060 + 5e-4, f'{oid}: {nid_i} penetrates north wall'
                        assert bi[1] > (50.0 - 39.0) * FT + 0.060, f'{oid}: {nid_i} clips east wall'
        # Every flush pull and bar-pull standoff pin must touch its own panel's glass sheet (no floating hardware)
        for i, pi in enumerate(parts):
            gb = world_bbox(by_id[f't9-{oid}-p{i}-glass'])
            for nid_i in pi['ids']:
                if '-flush-' in nid_i or '-pin-' in nid_i:
                    assert ov3(world_bbox(by_id[nid_i]), gb, eps=0.0), (
                        f'{oid}: hardware {nid_i} floats detached from its glass panel'
                    )

    # 2b. South stairwell slab-edge spandrels seal the 150 mm gaps between storey walls
    for sid, z_lo, z_hi in (
        ('t9-south-stair-spandrel-f1', 3.000, 3.150),
        ('t9-south-stair-spandrel-f2', 6.150, 6.300),
    ):
        assert sid in by_id, f'Missing stairwell spandrel closure: {sid}'
        spb = world_bbox(by_id[sid])
        assert spb[2] <= z_lo + 1e-4 and spb[5] >= z_hi - 1e-4

    # 3. Parked glass sliders must clear all interior furniture and exterior planter fronds
    for oid in ('icu_west_slider', 'icu_north_slider'):
        for part in sc['door_motion'][oid]['parts']:
            dx, dy, _ = part['slide']
            for nid in part['ids']:
                gn = by_id[nid]
                if gn['role'] not in ('glass', 'door'):
                    continue
                gb = world_bbox(gn, dx, dy)
                for fn in sc['nodes']:
                    if fn.get('floor') == 0 and fn.get('owner') != oid and fn.get('role') in ('furniture', 'decor', 'appliance'):
                        assert not ov3(gb, world_bbox(fn), eps=0.002), f'{oid} parked {nid} hits {fn["id"]}'

    # 4. Upper terrace pergolas must NOT intersect upper terrace sliding door surrounds/crowns,
    #    must have column-centered tie beams, and pendant lanterns must use overhead role='pergola'
    for per_ow, sl_id in (
        ('u_large_terrace/bp2-pergola', 'ff_study_terrace_slider'),
        ('s_open_terrace/bp2-pergola', 'sf_hall_terrace_slider'),
    ):
        assert f'{per_ow}-tie-n' in by_id and f'{per_ow}-tie-s' in by_id
        p_nodes = [n for n in sc['nodes'] if n.get('owner') == per_ow]
        s_nodes = [n for n in sc['nodes'] if n.get('owner') == sl_id]
        for pn in p_nodes:
            pb = world_bbox(pn)
            for sn in s_nodes:
                assert not ov3(pb, world_bbox(sn), eps=0.001), f'{pn["id"]} intersects {sn["id"]}'
    for n in sc['nodes']:
        if 'pergola-lantern' in str(n['id']):
            assert n['role'] == 'pergola', f'Pergola lantern {n["id"]} should hide in dollhouse cutaways'

    # 5. Sunroof coping & F1 north fascia must stay clear of 2nd/1st floor interior rooms
    assert 's-rooflight-curb-coping' not in by_id
    sb = world_bbox(by_id['t9-sunroof-jodhpur-cap'])
    assert sb[3] < (40.0 - 25.0) * FT + 0.060, 'Sunroof coping protrudes into s_office_tv_hall'
    assert sb[0] > (40.0 - 33.0) * FT - 0.060, 'Sunroof coping protrudes into s_stair_lobby'
    assert sb[4] < (50.0 - 20.5) * FT + 0.060, 'Sunroof coping protrudes into s_lobby_passage'
    db = world_bbox(by_id['t9-drip-f1-3'])
    assert db[0] > (40.0 - 2.0) * FT - 0.060, 'F1 north fascia drip protrudes into u_master_bedroom'

    # Check NW west boundary dwarf wall extends continuously from y=0..4' closing off the widened gully
    wnb = world_bbox(by_id['t7-boundary-west-n'])
    assert wnb[0] <= (40.0 - 4.0) * FT + 0.02 and wnb[3] >= (40.0 - 0.0) * FT - 0.02, (
        f'NW west boundary dwarf wall must span y=0..4ft, got X=[{wnb[0]:.3f}, {wnb[3]:.3f}]'
    )

    # 6. Zero duplicate furniture records and zero pairwise overlaps on verandah/covered_entry/terraces/living/drawing/icu/caregiver
    dup_furn = {k: v for k, v in Counter(f['id'] for f in sc['furniture']).items() if v > 1}
    assert not dup_furn, f'Duplicate furniture IDs left from T7: {dup_furn}'
    rel_cols = [
        c for c in sc['colliders']
        if c['id'].startswith(('verandah/', 'covered_entry/', 'u_large_terrace/', 's_open_terrace/', 'drawing_room/', 'living_hall/', 'home_icu/', 'caregiver/'))
    ]
    for i in range(len(rel_cols)):
        pi = Polygon(rel_cols[i]['polygon'])
        for j in range(i + 1, len(rel_cols)):
            if rel_cols[i]['floor'] != rel_cols[j]['floor']:
                continue
            pj = Polygon(rel_cols[j]['polygon'])
            assert not (pi.intersects(pj) and pi.intersection(pj).area > 1e-4), (
                f'Overlapping footprints: {rel_cols[i]["id"]} <-> {rel_cols[j]["id"]}'
            )
    for side in ('west', 'east'):
        lb = world_bbox(by_id[f't9-lawn-coping-{side}'])
        lpoly = box(lb[0], lb[1], lb[3], lb[4])
        for c in rel_cols:
            if c['floor'] == 0:
                cp = Polygon(c['polygon'])
                assert not (cp.intersects(lpoly) and cp.intersection(lpoly).area > 1e-4), (
                    f'{c["id"]} overlaps lawn-{side}'
                )

    # 7. REVIEW_BEFORE_USE.txt contains Tirumala 9 structural note & matches manifest + zip SHA-256
    rev_bytes = (T9 / 'REVIEW_BEFORE_USE.txt').read_bytes()
    assert b'CONCEPTUAL STRUCTURE & WATERPROOFING NOTE (TIRUMALA 9)' in rev_bytes
    rev_sha = hashlib.sha256(rev_bytes).hexdigest()
    man = _load(T9 / 'manifest.json')
    assert man['files']['REVIEW_BEFORE_USE.txt'] == rev_sha
    with zipfile.ZipFile(T9 / 'FloorForge-export.zip') as zf:
        assert zf.read('REVIEW_BEFORE_USE.txt') == rev_bytes
        assert json.loads(zf.read('manifest.json'))['files']['REVIEW_BEFORE_USE.txt'] == rev_sha

    # 8. Every rendered view referenced by tour.html exists and is non-empty
    import re
    tour_html = (T9 / 'tour.html').read_text(encoding='utf-8')
    view_ids = re.findall(r"\['[^']+','([a-z0-9_]+)','", tour_html)
    assert len(view_ids) >= 29
    assert 'north_gully' in view_ids
    for vid in view_ids:
        rp = T9 / 'renders' / f'{vid}.png'
        assert rp.exists() and rp.stat().st_size > 10_000, f'Missing or empty tour render: {rp}'

    # 9. Interactive slider sync guards present in both preview.html and web/app.js
    preview = (T9 / 'preview.html').read_text(encoding='utf-8')
    assert '_ffSliderWrapped' in preview, 'preview.html must sync slider buttons on blocked-door abort'
    app_js = (ROOT / 'web/app.js').read_text(encoding='utf-8')
    assert '_ffSliderWrapped' in app_js and 'KeyF' in app_js, 'web/app.js must sync slider buttons on KeyF & abort'
