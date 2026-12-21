"""Comprehensive verification suite for Villa Aurelia Part 2 (`villa-aurelia-part-2`)."""
from __future__ import annotations

import hashlib
import json
import math
import zipfile
from collections import defaultdict
from pathlib import Path

from shapely.geometry import Polygon, box as sbox

from floorforge.custom_plan import validate_custom
from floorforge.intent import fuse
from floorforge.villa_aurelia_part2_plan import compile_villa_aurelia_part2_plan

ROOT = Path(__file__).resolve().parents[1]
SAMPLE = ROOT / 'examples/gallery/villa-aurelia-part-2'
BRIEF = ROOT / 'examples/gallery/briefs/villa-aurelia-part-2.json'
FT2 = 304.8 * 304.8
H_M = 3.150


def _load_scene() -> dict:
    return json.loads((SAMPLE / 'scene.json').read_text(encoding='utf-8'))


def _load_building() -> dict:
    return json.loads((SAMPLE / 'building.json').read_text(encoding='utf-8'))


def _asset_aabbs(sc: dict) -> dict[str, tuple[float, float, float, float, float, float]]:
    out = {}
    for k, a in sc['assets'].items():
        verts = a.get('vertices') or []
        if not verts:
            continue
        xs = [v[0] for v in verts]
        ys = [v[1] for v in verts]
        zs = [v[2] for v in verts]
        out[k] = (min(xs), min(ys), min(zs), max(xs), max(ys), max(zs))
    return out


def _node_aabb(n: dict, aabbs: dict) -> tuple[float, float, float, float, float, float] | None:
    ab = aabbs.get(n.get('asset'))
    if not ab:
        return None
    px, py, pz = n.get('position', [0.0, 0.0, 0.0])
    rx, ry, rz = n.get('rotation', [0.0, 0.0, 0.0])
    sx, sy, sz = n.get('scale', [1.0, 1.0, 1.0])
    cx, sx_r = math.cos(rx), math.sin(rx)
    cy, sy_r = math.cos(ry), math.sin(ry)
    cz, sz_r = math.cos(rz), math.sin(rz)
    xs, ys, zs = [], [], []
    for vx in (ab[0], ab[3]):
        for vy in (ab[1], ab[4]):
            for vz in (ab[2], ab[5]):
                x, y, z = vx * sx, vy * sy, vz * sz
                if rx:
                    y, z = y * cx - z * sx_r, y * sx_r + z * cx
                if ry:
                    x, z = x * cy + z * sy_r, -x * sy_r + z * cy
                if rz:
                    x, y = x * cz - y * sz_r, x * sz_r + y * cz
                xs.append(x + px)
                ys.append(y + py)
                zs.append(z + pz)
    return (min(xs), min(ys), min(zs), max(xs), max(ys), max(zs))


def test_exact_ground_partition_gullies_grand_verandah_and_no_icu():
    b = _load_building()
    g_spaces = [s for s in b['spaces'] if s['floor'] == 0]
    g_map = {s['id']: s for s in g_spaces}
    assert 'home_icu' not in g_map
    assert 'caregiver' not in g_map
    assert 'pooja_room' in g_map
    polys = [Polygon(s['polygon']) for s in g_spaces]
    total_sqft = sum(p.area for p in polys) / FT2
    assert abs(total_sqft - 2000.0) <= 0.05, f'Ground area = {total_sqft}'
    for i, p1 in enumerate(polys):
        for j in range(i + 1, len(polys)):
            assert p1.intersection(polys[j]).area < 1.0, (g_spaces[i]['id'], g_spaces[j]['id'])

    # All 4 perimeter open-to-sky gullies / courts (half-North, continuous West, 5' NE water tank, 3' East)
    for gid, exp_sf in (
        ('north_west_gully', 75.0),
        ('west_gully', 111.0),
        ('ne_water_tank_court', 57.5),
        ('east_setback', 45.0),
    ):
        assert gid in g_map, gid
        g_poly = Polygon(g_map[gid]['polygon'])
        assert abs(g_poly.area / FT2 - exp_sf) <= 0.05, (gid, g_poly.area / FT2)
        assert g_map[gid]['openToSky'] is True, gid
        for f_idx in (1, 2):
            f_plate = Polygon(b['floor_plates'][f_idx]['outline'][0]['polygon'])
            assert f_plate.intersection(g_poly).area < 1.0, (gid, f_idx)

    # Grand Central Raj Niwas Verandah (154.125 sq ft), Pooja beside Living/Main Doors (18 sf),
    # and expanded open Dining (133 sf) + SE Modular Kitchen (135 sf)
    v_sf = Polygon(g_map['verandah']['polygon']).area / FT2
    assert abs(v_sf - 154.125) <= 0.05, f'Expected grand verandah 154.125 sq ft, got {v_sf:.2f}'
    p_sf = Polygon(g_map['pooja_room']['polygon']).area / FT2
    assert abs(p_sf - 18.0) <= 0.05, f'Expected pooja_room 18.0 sq ft, got {p_sf:.2f}'
    d_sf = Polygon(g_map['dining_hall']['polygon']).area / FT2
    assert abs(d_sf - 133.0) <= 0.05, f'Expected expanded dining_hall 133.0 sq ft, got {d_sf:.2f}'
    k_sf = Polygon(g_map['kitchen']['polygon']).area / FT2
    assert abs(k_sf - 135.0) <= 0.05, f'Expected expanded kitchen 135.0 sq ft, got {k_sf:.2f}'
    pooja_op = next(o for o in b['openings'] if o['id'] == 'pooja_door')
    assert set(pooja_op['connects']) == {'pooja_room', 'living_hall'}

    # F1 (1671 sf) and F2 (1517 sf) exact non-overlapping partitions
    for f_idx, exp_sf in ((1, 1671.0), (2, 1517.0)):
        f_spaces = [s for s in b['spaces'] if s['floor'] == f_idx]
        f_polys = [Polygon(s['polygon']) for s in f_spaces]
        assert abs(sum(p.area for p in f_polys) / FT2 - exp_sf) <= 0.05
        for i, p1 in enumerate(f_polys):
            for j in range(i + 1, len(f_polys)):
                assert p1.intersection(f_polys[j]).area < 1.0, (f_idx, f_spaces[i]['id'], f_spaces[j]['id'])


def test_zero_validation_errors_and_warnings():
    payload = json.loads(BRIEF.read_text(encoding='utf-8'))
    b = compile_villa_aurelia_part2_plan(fuse(payload))
    r = validate_custom(b)
    assert r['errors'] == []
    assert r['warnings'] == []


def test_default_car_hidden_and_toggleable():
    sc = _load_scene()
    assert sc.get('defaultCarVisible') is False
    car_nodes = [n for n in sc['nodes'] if n.get('owner') == 'parked-car']
    assert len(car_nodes) > 0, 'Sedan geometry must exist so Show car button works'


def test_monsoon_blue_window_theme_and_presets():
    sc = _load_scene()
    win_grp = next((g for g in sc.get('finishOptions', []) if g['id'] == 'windows_theme'), None)
    assert win_grp is not None
    assert win_grp['default'] == 'monsoon_blue'
    opt_ids = {o['id'] for o in win_grp['options']}
    assert {'peacock_blue', 'monsoon_blue', 'lake_teal', 'warm_teak', 'original'} <= opt_ids
    for o in win_grp['options']:
        assert 'p2-win-frame' in o.get('materialMap', {})
        for dest in o['materialMap'].values():
            assert dest in sc['materials']
    assert 'finishPresets' not in sc
    for grp in sc['finishOptions']:
        assert any(o['id'] == 'original' for o in grp['options']), grp['id']


def test_drawing_sliders_kitchen_window_verandah_craft_and_calm_north_facade():
    b = _load_building()
    sc = _load_scene()
    op_ids = {o['id'] for o in b['openings']}
    assert {'drawing_west_slider', 'drawing_verandah_slider', 'kitchen_porch_window', 'pooja_door'} <= op_ids
    # ZERO South stair windows
    assert [o for o in b['openings'] if 'stair_south' in o['id']] == []
    # ZERO *-body-return stair slivers
    assert [n['id'] for n in sc['nodes'] if n['id'].startswith(('stair-0/', 'stair-1/')) and n['id'].endswith('-body-return')] == []
    # Calm curated North facade: at most 4 North windows across Ground + F1
    wall_map = {w['id']: w for w in b['walls']}
    north_wins = [
        o['id'] for o in b['openings']
        if o['kind'] == 'window'
        and abs(wall_map[o['wall_id']]['a'][0] - wall_map[o['wall_id']]['b'][0]) < 5.0
        and wall_map[o['wall_id']]['a'][0] > 11000.0
    ]
    assert len(north_wins) <= 4, f'Expected <=4 calm North windows, found {north_wins}'
    # Grand verandah signature pieces present (urli, jhoola, twin chairs, planters)
    owners = {n.get('owner') for n in sc['nodes']}
    assert {'verandah/urli', 'verandah/jhoola', 'verandah/chair-sw', 'verandah/chair-se', 'verandah/tea-table'} <= owners
    assert isinstance(sc.get('context', {}).get('treeClearZones'), list) and len(sc['context']['treeClearZones']) >= 1


def test_zero_geometry_glitches_overlaps_wall_clips_or_sunken_furniture():
    b = _load_building()
    sc = _load_scene()
    ids = [n['id'] for n in sc['nodes']]
    assert len(ids) == len(set(ids)), 'Duplicate node IDs found'
    aabbs = _asset_aabbs(sc)

    # 1. Zero sunken upper-floor furniture/decor/fixture/curtain/rug
    for n in sc['nodes']:
        fl = n.get('floor', 0)
        if fl in (1, 2) and n.get('role') in ('furniture', 'decor', 'fixture', 'curtain', 'rug'):
            bb = _node_aabb(n, aabbs)
            assert bb is None or bb[2] >= fl * H_M - 0.08, (n['id'], n.get('owner'), fl, bb[2])

    # 2. Zero pairwise furniture + decor overlaps (>25mm across different owners on same floor)
    items = []
    for n in sc['nodes']:
        r = n.get('role')
        if r not in ('furniture', 'decor', 'fixture'):
            continue
        ow = n.get('owner') or n['id']
        if any(t in ow for t in (
            'rug', 'mat', 'pelmet', 'curtain', 'sconce', 'mirror', 'towel', 'rail', 'art',
            'tv-wall', 'backplate', 'panel', 'halo', 'upper-cab', 'chimney', 'hood',
            'hanging', 'lantern', 'pendant', 'fan', 'skylight', 'vase', 'centerpiece',
            'bouquet', 'colony', 'gully', 'ne-court', 'facade', 'boundary', 'rafters',
        )):
            continue
        bb = _node_aabb(n, aabbs)
        if not bb:
            continue
        fl = n.get('floor', 0)
        if bb[2] > fl * H_M + 1.50:
            continue
        items.append((fl, ow, n['id'], bb))

    for i in range(len(items)):
        f1, o1, id1, b1 = items[i]
        for j in range(i + 1, len(items)):
            f2, o2, id2, b2 = items[j]
            if f1 != f2 or o1 == o2:
                continue
            ox = min(b1[3], b2[3]) - max(b1[0], b2[0])
            oy = min(b1[4], b2[4]) - max(b1[1], b2[1])
            oz = min(b1[5], b2[5]) - max(b1[2], b2[2])
            assert not (ox > 0.025 and oy > 0.025 and oz > 0.025), (
                f'Furniture overlap on floor {f1}: {o1} ({id1}) vs {o2} ({id2}) ({ox:.3f},{oy:.3f},{oz:.3f})'
            )

    # 3. Zero wall-clipping (>25mm) by interior furniture/decor/fixture/curtain/rug
    walls_by_floor = defaultdict(list)
    for n in sc['nodes']:
        if n.get('role') == 'wall':
            bb = _node_aabb(n, aabbs)
            if bb:
                walls_by_floor[n.get('floor', 0)].append((n['owner'], bb))
    for n in sc['nodes']:
        r = n.get('role')
        if r not in ('furniture', 'decor', 'fixture', 'curtain', 'rug'):
            continue
        ow = n.get('owner') or n['id']
        if any(p in ow for p in ('colony', 'boundary', 'gully', 'ne-court', 'car-porch', 'facade')):
            continue
        bb = _node_aabb(n, aabbs)
        if not bb:
            continue
        fl = n.get('floor', 0)
        for wid, wbb in walls_by_floor[fl]:
            ox = min(bb[3], wbb[3]) - max(bb[0], wbb[0])
            oy = min(bb[4], wbb[4]) - max(bb[1], wbb[1])
            oz = min(bb[5], wbb[5]) - max(bb[2], wbb[2])
            assert not (ox > 0.025 and oy > 0.025 and oz > 0.025), (
                f'Wall clip fl={fl}: {ow} ({n["id"]}) vs {wid} ({ox:.3f},{oy:.3f},{oz:.3f})'
            )

    # 4. Zero furniture spilling outside own room polygon
    space_polys = {
        (s['floor'], s['id']): Polygon([(p[0] / 1000.0, p[1] / 1000.0) for p in s['polygon']])
        for s in b['spaces']
    }
    for fl, ow, nid, pbb in items:
        room_id = ow.split('/')[0]
        if (fl, room_id) not in space_polys:
            continue
        spoly = space_polys[(fl, room_id)].buffer(0.06)
        outside = sbox(pbb[0], pbb[1], pbb[3], pbb[4]).difference(spoly).area
        assert outside <= 0.015, f'Furniture spill fl={fl} {ow} ({nid}): {outside:.3f} m2'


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
