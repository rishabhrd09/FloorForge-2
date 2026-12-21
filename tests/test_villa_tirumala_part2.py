"""Comprehensive verification suite for Villa Tirumala Part 2 (`villa-tirumala-part-2`)."""
from __future__ import annotations

import hashlib
import json
import zipfile
from pathlib import Path

from shapely.geometry import Polygon
from shapely.ops import unary_union

from floorforge.custom_plan import validate_custom
from floorforge.intent import fuse
from floorforge.villa_tirumala_part2_plan import (
    ATRIUM_VOID_FT,
    EDITION,
    ICU_VERANDAH_SLIDER_SPAN_FT,
    ICU_WEST_SLIDER_SPAN_FT,
    compile_villa_tirumala_part2_plan,
)

ROOT = Path(__file__).resolve().parents[1]
SAMPLE = ROOT / 'examples/gallery/villa-tirumala-part-2'
BRIEF = ROOT / 'examples/gallery/briefs/villa-tirumala-part-2.json'
FT2 = 304.8 * 304.8


def _load_scene() -> dict:
    return json.loads((SAMPLE / 'scene.json').read_text(encoding='utf-8'))


def _load_building() -> dict:
    return json.loads((SAMPLE / 'building.json').read_text(encoding='utf-8'))


def test_exact_ground_partition_and_ne_court():
    b = _load_building()
    g_spaces = {s['id']: s for s in b['spaces'] if s['floor'] == 0}
    polys = [Polygon(s['polygon']) for s in g_spaces.values()]
    total_sqft = sum(p.area for p in polys) / FT2
    assert abs(total_sqft - 2000.0) <= 0.05, f'Ground area = {total_sqft}'
    ids = list(g_spaces.keys())
    for i, p1 in enumerate(polys):
        for j in range(i + 1, len(polys)):
            assert p1.intersection(polys[j]).area < 1.0, (ids[i], ids[j])
    # Expanded Home ICU (20'6" x 13'6" = 276.75 sq ft)
    assert abs(Polygon(g_spaces['home_icu']['polygon']).area / FT2 - 276.75) <= 0.05
    # Lengthened Central Verandah & Car Porch
    assert abs(Polygon(g_spaces['verandah']['polygon']).area / FT2 - 135.125) <= 0.05
    assert abs(Polygon(g_spaces['car_porch']['polygon']).area / FT2 - 181.125) <= 0.05
    # Mandatory 5'0" NE underground water tank court open-to-sky across all 3 storeys
    ne_court = g_spaces['ne_water_tank_court']
    assert abs(Polygon(ne_court['polygon']).area / FT2 - 67.5) <= 0.05
    assert ne_court['openToSky'] is True
    for f_idx in (1, 2):
        f_plate = Polygon(b['floor_plates'][f_idx]['outline'][0]['polygon'])
        assert f_plate.intersection(Polygon(ne_court['polygon'])).area < 1.0


def test_caregiver_living_entry_and_unbroken_drawing_wall():
    b = _load_building()
    doors = [o for o in b['openings'] if o['floor'] == 0 and o['kind'] == 'door']
    cg_living = next((d for d in doors if d['id'] == 'caregiver_living_door'), None)
    assert cg_living is not None, 'caregiver_living_door must exist'
    assert cg_living['wall_ref'] == 'y=12.0'
    assert set(cg_living['connects']) == {'caregiver', 'living_hall'}
    # Drawing Room West wall (x=8.5') must have ZERO doors (unbroken feature wall!)
    assert [d for d in doors if d.get('wall_ref') == 'x=8.5'] == []


def test_decluttered_north_facade_and_wheelchair_verandah():
    b = _load_building()
    sc = _load_scene()
    # <= 4 total North windows (y=0.0') across Ground + First floors
    north_wins = [o for o in b['openings'] if o['kind'] == 'window' and o.get('wall_ref') == 'y=0.0' and o['floor'] in (0, 1)]
    assert len(north_wins) <= 4, f'Too many North windows: {[w["id"] for w in north_wins]}'
    # Verandah: strictly 1 jhoola, strictly 1 lounge chair, NO coffee table blocking wheelchair bay
    v_owners = {n.get('owner') for n in sc['nodes'] if str(n.get('owner', '')).startswith('verandah/')}
    assert 'verandah/jhoola' in v_owners
    v_chairs = [o for o in v_owners if o.startswith('verandah/chair')]
    assert len(v_chairs) == 1, v_chairs
    assert 'verandah/coffee-table' not in v_owners
    # Dedicated vacant wheelchair sitting bay (x=25.2..31.5', y=14.4..19.8') free of furniture colliders
    def _local_box(x0, y0, x1, y1):
        xs = [(40.0 - y0) * 0.3048, (40.0 - y1) * 0.3048]
        ys = [(50.0 - x0) * 0.3048, (50.0 - x1) * 0.3048]
        return Polygon([(min(xs), min(ys)), (max(xs), min(ys)), (max(xs), max(ys)), (min(xs), max(ys))])
    wc_zone = _local_box(25.2, 14.4, 31.5, 19.8)
    for f in sc.get('furniture', []):
        if f.get('floor') == 0 and f.get('room_id') in ('verandah', 'car_porch'):
            assert not wc_zone.intersects(Polygon(f['footprint'])), f['id']
    for c in sc.get('colliders', []):
        if c.get('floor') == 0 and str(c.get('owner', '')).startswith('verandah/'):
            if 'col-' in str(c.get('owner')):
                continue
            pts = c.get('polygon')
            if pts:
                assert not wc_zone.intersects(Polygon(pts)), c.get('owner')


def test_upper_floor_furniture_never_sinks_into_ground_rooms():
    sc = _load_scene()
    H = sc['floor_height']
    sunk = sorted({
        n.get('owner') for n in sc['nodes']
        if n.get('role') == 'furniture' and isinstance(n.get('floor'), int) and n['floor'] >= 1
        and n['position'][2] < n['floor'] * H - 0.05
    })
    assert sunk == [], sunk


def test_zero_validation_errors_and_warnings():
    payload = json.loads(BRIEF.read_text(encoding='utf-8'))
    b = compile_villa_tirumala_part2_plan(fuse(payload))
    r = validate_custom(b)
    assert r['errors'] == []
    assert r['warnings'] == []


def test_default_car_hidden_and_toggleable():
    sc = _load_scene()
    assert sc.get('defaultCarVisible') is False
    car_nodes = [n for n in sc['nodes'] if n.get('owner') == 'parked-car']
    assert len(car_nodes) > 0, 'Sedan geometry must exist so Show car button works'


def test_peacock_blue_window_theme_and_presets():
    sc = _load_scene()
    win_grp = next((g for g in sc.get('finishOptions', []) if g['id'] == 'windows_theme'), None)
    assert win_grp is not None
    assert win_grp['default'] == 'peacock_blue'
    opt_ids = {o['id'] for o in win_grp['options']}
    assert {'peacock_blue', 'monsoon_blue', 'lake_teal', 'warm_teak', 'original'} <= opt_ids
    for o in win_grp['options']:
        assert 'p2-win-frame' in o.get('materialMap', {})
        for dest in o['materialMap'].values():
            assert dest in sc['materials']
    # Ensure finishPresets is omitted so finish-controls.js mounts standard Finishes panel cleanly
    assert 'finishPresets' not in sc
    for grp in sc['finishOptions']:
        assert any(o['id'] == 'original' for o in grp['options']), grp['id']


def test_icu_sliders_and_centered_tv_margins():
    b = _load_building()
    sc = _load_scene()
    op_ids = {o['id'] for o in b['openings']}
    assert {'icu_west_slider', 'icu_verandah_slider', 'kitchen_porch_window'} <= op_ids
    # Verify ZERO South staircase windows
    stair_south = [o for o in b['openings'] if 'stair_south' in o['id']]
    assert stair_south == []
    # Verify ZERO *-body-return stair slivers
    bad_slivers = [n['id'] for n in sc['nodes'] if n['id'].startswith(('stair-0/', 'stair-1/')) and n['id'].endswith('-body-return')]
    assert bad_slivers == []
    # Verify Home ICU TV is centered on the opaque north half (y=0.0..7.2') of x=24.5'
    tv = next(n for n in sc['nodes'] if n['id'] == 'home_icu/tv-55in')
    wall_x_n = (40.0 - 0.0) * 0.3048
    wall_x_s = (40.0 - 7.2) * 0.3048
    left_m = wall_x_n - (tv['position'][0] + tv['scale'][0] / 2.0)
    right_m = (tv['position'][0] - tv['scale'][0] / 2.0) - wall_x_s
    assert abs(left_m - right_m) <= 0.006, f'left={left_m:.4f}, right={right_m:.4f}'
    # Verify care bed is aligned dead-on opposite TV center (y=3.60')
    bed_f = next(f for f in sc['furniture'] if f['id'] == 'home_icu/reclining-bed')
    bed_cx = sum(pt[0] for pt in bed_f['footprint']) / len(bed_f['footprint'])
    assert abs(bed_cx - tv['position'][0]) <= 0.010, f'bed_cx={bed_cx:.4f}, tv_x={tv["position"][0]:.4f}'


def test_bundle_exports_and_manifest_sync():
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
