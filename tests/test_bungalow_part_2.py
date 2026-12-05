"""Comprehensive validation for Bungalow Part 2:
- Original 'The Bungalow' sample is completely preserved unchanged.
- Plot boundary, building footprint, roof form, driveway, parked car, and garden layout preserved.
- Facade refresh: zero pink/red exterior strips, bands, or panels; warm off-white / soft ivory palette.
- Carport shade removed above the car while keeping car & driveway intact.
- All windows & window shades upgraded across BOTH ground and first floors to royal modern-traditional styling.
- Upper terrace pergola upgraded to a sleek modern louvered architectural pavilion.
- Staircase & stair landings finished in light warm-brown Jodhpuri sandstone.
- Interior wall palette refined with aesthetic off-whites and modern harmonious neutrals.
- Guest bathroom adjacent to the veranda (g-powder) removed and integrated into the open covered L-veranda.
- ONLY the 4 bedrooms (g-master, g-guest, f-bed3, f-bed4) have upgraded modern-traditional furnishings;
  Drawing Hall, Dining Hall, Lobby, Office, Kitchen, Pantry, Puja, Lounge and all other rooms keep their
  original doors, furnishings and item layouts 100% unchanged.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from shapely.geometry import Polygon

from floorforge.intent import fuse
from floorforge.review import validate
from scripts.build_bungalow_part_2 import SLUG, STYLE_LABEL, TITLE

ROOT = Path(__file__).resolve().parents[1]
ORIG_DIR = ROOT / 'examples/gallery/bungalow'
PART2_DIR = ROOT / 'examples/gallery/bungalow-part-2'
EVIDENCE_DIR = ROOT / 'evidence/bungalow-part-2'

BEDROOM_IDS = {'g-master', 'g-guest', 'f-bed3', 'f-bed4'}


def _rgb(hex_color: str) -> tuple[int, int, int]:
    h = hex_color.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _is_pink_or_red(hex_color: str) -> bool:
    r, g, b = _rgb(hex_color)
    return (r - max(g, b)) > 35 or (r - g > 30 and r > 180 and b > 140 and b > g)


def test_only_targeted_plan_and_geometry_changed_from_original_bungalow():
    orig_proj = json.loads((ORIG_DIR / 'project.floorforge.json').read_text(encoding='utf-8'))
    p2_proj = json.loads((PART2_DIR / 'project.floorforge.json').read_text(encoding='utf-8'))
    orig_b = json.loads((ORIG_DIR / 'building.json').read_text(encoding='utf-8'))
    p2_b = json.loads((PART2_DIR / 'building.json').read_text(encoding='utf-8'))

    # 1. Plot boundary, setbacks, dimensions, storeys, heights, plinth, and brief fields (except title) unchanged.
    for key, val in orig_proj['brief'].items():
        if key == 'title':
            assert p2_proj['brief']['title'] == TITLE
        else:
            assert p2_proj['brief'][key] == val, f'Brief field changed: {key}'

    assert p2_b['plot'] == orig_b['plot']
    assert Polygon(p2_b['footprint']).equals(Polygon(orig_b['footprint']))
    assert p2_b['storeys'] == orig_b['storeys'] == 2
    assert p2_b['rooftop'] == orig_b['rooftop']
    assert p2_proj['customPlan']['stairs'] == orig_proj['customPlan']['stairs']
    assert p2_proj['customPlan']['parkedCar'] == orig_proj['customPlan']['parkedCar']

    # 2. Only g-powder removed and g-verandah converted to open L-veranda; all 24 other rooms 100% identical!
    orig_rooms = {r['id']: r for fl in orig_proj['customPlan']['floors'] for r in fl['rooms']}
    p2_rooms = {r['id']: r for fl in p2_proj['customPlan']['floors'] for r in fl['rooms']}
    assert set(orig_rooms) - set(p2_rooms) == {'g-powder'}
    assert set(p2_rooms) - set(orig_rooms) == set()
    for rid, r0 in orig_rooms.items():
        if rid == 'g-powder':
            continue
        if rid == 'g-verandah':
            assert r0['kind'] == 'foyer'
            assert p2_rooms[rid]['kind'] == 'veranda'
            assert Polygon(p2_rooms[rid]['polygon']).area > Polygon(r0['polygon']).area * 1.25
        else:
            assert p2_rooms[rid] == r0, f'Room unexpectedly modified: {rid}'

    # 3. Only old lobby grilles & removed g-powder openings removed; every other door & window opening identical.
    removed_ops = {
        'g-entry', 'g-verandah-front-west', 'g-verandah-front-east',
        'g-verandah-carport', 'g-verandah-side-south', 'g-verandah-side-north',
        'g-powder-door', 'g-powder-vent',
    }
    orig_ops = {o['id']: o for fl in orig_proj['customPlan']['floors'] for o in fl['openings']}
    p2_ops = {o['id']: o for fl in p2_proj['customPlan']['floors'] for o in fl['openings']}
    assert set(orig_ops) - set(p2_ops) == removed_ops
    assert set(p2_ops) - set(orig_ops) == set()
    for oid, op in p2_ops.items():
        if oid == 'g-drawing-main':
            for k in ('roomId', 'side', 'offset', 'width', 'height', 'sill', 'hinge'):
                assert op[k] == orig_ops[oid][k]
            assert op['kind'] == 'entry'
        else:
            assert op == orig_ops[oid], f'Opening unexpectedly modified: {oid}'

    # 4. Only heritage-carport removed from assemblies; side canopy, pergola bounds, water tank, coolers & boundary identical.
    orig_non_carport = [a for a in orig_b['exterior']['assemblies'] if a['id'] != 'heritage-carport']
    assert p2_b['exterior']['assemblies'] == orig_non_carport
    assert p2_b['exterior']['landscape']['boundary'] == orig_b['exterior']['landscape']['boundary']

    # 5. Driveway and landscape features outside the front-entry veranda apron are preserved identically.
    orig_feats = {f['id']: f for f in orig_b['exterior']['landscape']['features']}
    p2_feats = {f['id']: f for f in p2_b['exterior']['landscape']['features']}
    allowed_entry_changes = {'g-entry-steps', 'site-facade-bed', 'site-front-walk', 'plant-stand-0', 'plant-stand-1'}
    for fid, f0 in orig_feats.items():
        if fid in allowed_entry_changes:
            continue
        assert fid in p2_feats, f'Landscape feature missing: {fid}'
        assert p2_feats[fid] == f0, f'Landscape feature modified: {fid}'

    review = validate(p2_b)
    assert not review.get('errors')


def test_facade_refresh_and_modern_interior_wall_palette():
    scene = json.loads((PART2_DIR / 'scene.json').read_text(encoding='utf-8'))
    mats = scene['materials']
    assets = scene['assets']

    # Main wall is bright warm off-white / soft ivory.
    r, g, b = _rgb(mats['wall']['color'])
    assert r >= 235 and g >= 232 and b >= 224 and abs(r - b) <= 20, mats['wall']['color']

    # Every exterior surface material is free of pink/red hues.
    exterior_mats = (
        'wall', 'ceiling', 'hb-stripe', 'hb-boundary', 'hb-pillar', 'hb-plinth',
        'hb-kerb', 'hb-post-red', 'hb-post-black', 'hb-steel-window', 'hb-grille-dark',
        'hb-chajja', 'frame', 'floor-red-oxide', 'hb-roof-tiles', 'hb-pot-pink',
        'bp2-charcoal', 'bp2-window-bronze', 'bp2-window-stone', 'bp2-veranda-stone',
        'bp2-step-stone', 'bp2-planter-ivory',
    )
    for name in exterior_mats:
        assert not _is_pink_or_red(mats[name]['color']), f'Exterior material {name} looks pink/red: {mats[name]["color"]}'

    # Zero hanging vertical comb-frieze stripe nodes remain anywhere in the scene.
    for n in scene['nodes']:
        if n['material'] == 'hb-stripe' and n['role'] == 'coping':
            verts = assets[n['asset']]['vertices']
            zs = [v[2] for v in verts]
            assert (max(zs) - min(zs)) <= 0.15, f'Comb-frieze vertical stripe node still present: {n["id"]}'

    # Interior wall palette upgraded to refined luminous off-whites & hushed modern neutrals (high lightness, low saturation).
    for pname in ('paint-ivory', 'paint-cream', 'paint-sky-blue', 'paint-pista', 'paint-peach',
                  'paint-powder-pink', 'paint-mint-green', 'paint-lilac', 'paint-lemon'):
        pr, pg, pb = _rgb(mats[pname]['color'])
        assert min(pr, pg, pb) >= 215, f'Interior paint {pname} too dark/dated: {mats[pname]["color"]}'
        assert (max(pr, pg, pb) - min(pr, pg, pb)) <= 30, f'Interior paint {pname} too saturated: {mats[pname]["color"]}'
    # Bright clean off-white ceiling.
    assert min(_rgb(mats['ceiling']['color'])) >= 244


def test_carport_shade_removed_while_car_and_driveway_preserved():
    b = json.loads((PART2_DIR / 'building.json').read_text(encoding='utf-8'))
    scene = json.loads((PART2_DIR / 'scene.json').read_text(encoding='utf-8'))

    assert not any(a.get('id') == 'heritage-carport' for a in b['exterior']['assemblies'])
    assert not any(n['role'] == 'carport' or n.get('owner') == 'heritage-carport' for n in scene['nodes'])
    # White parked car and hex-paver driveway remain intact!
    assert sum(1 for n in scene['nodes'] if n.get('owner') == 'parked-car') > 1000
    assert any(f['id'] == 'site-drive' for f in b['exterior']['landscape']['features'])


def test_all_windows_and_hoods_upgraded_on_both_floors():
    b = json.loads((PART2_DIR / 'building.json').read_text(encoding='utf-8'))
    scene = json.loads((PART2_DIR / 'scene.json').read_text(encoding='utf-8'))

    window_ids = {o['id'] for o in b['openings'] if o['kind'] == 'window'}
    ground_wins = {o['id'] for o in b['openings'] if o['kind'] == 'window' and o['floor'] == 0}
    first_wins = {o['id'] for o in b['openings'] if o['kind'] == 'window' and o['floor'] == 1}
    assert len(ground_wins) >= 15 and len(first_wins) >= 10

    # Zero industrial green-steel bars or old sheet-metal chajjas/stays left anywhere on windows.
    assert not any(n['role'] == 'window-hood' and n['material'] == 'hb-chajja' for n in scene['nodes'])
    for n in scene['nodes']:
        if n.get('owner') in window_ids:
            assert n['material'] not in ('hb-steel-window', 'hb-grille-dark', 'hb-chajja'), (
                f'Legacy window material {n["material"]} left on {n["owner"]}'
            )

    # Every single window on ground & first floor has sculpted limestone surround & bronze-charcoal joinery.
    by_owner = {}
    for n in scene['nodes']:
        ow = n.get('owner')
        if ow in window_ids:
            by_owner.setdefault(ow, set()).add((n['role'], n['material']))

    for wid in window_ids:
        pairs = by_owner.get(wid, set())
        assert ('joinery', 'bp2-window-stone') in pairs, f'Missing limestone surround on {wid}'
        assert ('joinery', 'bp2-window-bronze') in pairs, f'Missing bronze frame on {wid}'
        assert ('sill', 'bp2-jodhpur-trim') in pairs, f'Missing projecting stone sill on {wid}'

    # Exposed windows on BOTH floors carry sculpted cornice hoods with warm wood soffit & brass transom accents.
    hood_owners_f0 = {n['owner'] for n in scene['nodes'] if n['role'] == 'window-hood' and n['floor'] == 0 and n['material'] == 'bp2-soffit-wood'}
    hood_owners_f1 = {n['owner'] for n in scene['nodes'] if n['role'] == 'window-hood' and n['floor'] == 1 and n['material'] == 'bp2-soffit-wood'}
    assert len(hood_owners_f0) >= 13
    assert len(hood_owners_f1) >= 10
    assert any(n['material'] == 'bp2-brass' and n.get('owner') in ground_wins for n in scene['nodes'])
    assert any(n['material'] == 'bp2-brass' and n.get('owner') in first_wins for n in scene['nodes'])


def test_modern_terrace_pergola_replaces_bamboo_chick_shade():
    scene = json.loads((PART2_DIR / 'scene.json').read_text(encoding='utf-8'))
    pergola_nodes = [n for n in scene['nodes'] if n.get('owner') == 'bp2-terrace-pergola']
    assert len(pergola_nodes) >= 50
    mats_used = {n['material'] for n in pergola_nodes}
    assert {'bp2-charcoal', 'bp2-teak', 'bp2-soffit-wood', 'bp2-window-stone', 'bp2-brass', 'bp2-pergola-glass'} <= mats_used
    assert not any(n.get('owner') == 'heritage-chick-pergola' for n in scene['nodes'])
    assert not any(n['material'] == 'hb-chick' for n in scene['nodes'])


def test_stairs_use_light_warm_brown_jodhpuri_stone():
    scene = json.loads((PART2_DIR / 'scene.json').read_text(encoding='utf-8'))
    mat = scene['materials']['bp2-jodhpur-stone']
    r, g, b = _rgb(mat['color'])
    # Light warm-brown Jodhpuri sandstone signature (warm tan/sandstone: R > G > B, light value).
    assert 180 <= r <= 225 and 145 <= g <= 190 and 105 <= b <= 155 and r > g > b, mat['color']

    stair_nodes = [n for n in scene['nodes'] if n['role'] == 'stair']
    assert len(stair_nodes) >= 35
    assert all(n['material'] == 'bp2-jodhpur-stone' for n in stair_nodes)
    stair_landings = [n for n in scene['nodes'] if n['role'] == 'finish' and n.get('owner') in ('g-stair', 'f-stair')]
    assert len(stair_landings) >= 2
    assert all(n['material'] == 'bp2-jodhpur-stone' for n in stair_landings)


def test_front_entry_veranda_is_open_larger_covered_and_without_adjacent_toilet():
    orig_b = json.loads((ORIG_DIR / 'building.json').read_text(encoding='utf-8'))
    p2_b = json.loads((PART2_DIR / 'building.json').read_text(encoding='utf-8'))
    scene = json.loads((PART2_DIR / 'scene.json').read_text(encoding='utf-8'))
    spec = json.loads((PART2_DIR / 'specifications.json').read_text(encoding='utf-8'))

    # Guest bathroom near the veranda (g-powder) is completely removed.
    assert not any(s['id'] == 'g-powder' for s in p2_b['spaces'])
    assert not any(o['id'] in ('g-powder-door', 'g-powder-vent') for o in p2_b['openings'])

    # No enclosing masonry south or west wall remains on g-verandah.
    for w in p2_b['walls']:
        if w['floor'] == 0 and 'g-verandah' in w['rooms']:
            assert w['a'][1] > 4000 or w['a'][0] > 2400, f'Unexpected enclosing wall on veranda: {w}'

    # Extended covered L-veranda is substantially larger than the original 20.16 m2 lobby.
    orig_v = next(s for s in orig_b['spaces'] if s['id'] == 'g-verandah')
    p2_v_spec = next(r for r in spec['rooms'] if r['id'] == 'g-verandah')
    assert p2_v_spec['extendedDeckAreaM2'] > orig_v['area_m2'] * 1.7

    node_ids = {n['id'] for n in scene['nodes']}
    for req_id in ('bp2-veranda-canopy', 'bp2-col-sw', 'bp2-col-se', 'bp2-col-mw', 'bp2-col-nw', 'g-verandah/floor'):
        assert req_id in node_ids, req_id

    vfurn = {f['id']: Polygon(f['footprint']) for f in scene['furniture'] if f['room_id'] == 'g-verandah'}
    for expected in ('g-verandah/jhoola', 'g-verandah/lounge-chair-1', 'g-verandah/lounge-chair-2',
                     'g-verandah/coffee-table', 'g-verandah/entry-console', 'g-verandah/alcove-bench'):
        assert expected in vfurn, expected
    assert sum(1 for k in vfurn if 'planter' in k) >= 6

    keys = sorted(vfurn)
    for i, a in enumerate(keys):
        for b_key in keys[i + 1:]:
            assert vfurn[a].intersection(vfurn[b_key]).area < 1e-3, f'Overlap between {a} and {b_key}'

    veranda_lights = [lt for lt in scene['lights']
                      if lt['kind'] == 'downlight' and 0 <= lt['position'][0] <= 5.26 and -1.5 <= lt['position'][1] <= 6.93]
    assert len(veranda_lights) >= 7
    assert 'g-drawing-main' in scene['door_motion']
    assert len(scene['door_motion']['g-drawing-main']['layers']) == 2


def test_only_bedrooms_upgraded_and_all_other_rooms_preserved_unchanged():
    orig_s = json.loads((ORIG_DIR / 'scene.json').read_text(encoding='utf-8'))
    p2_b = json.loads((PART2_DIR / 'building.json').read_text(encoding='utf-8'))
    p2_s = json.loads((PART2_DIR / 'scene.json').read_text(encoding='utf-8'))

    # 1. Every one of the 4 bedrooms has modern-traditional bed, built-in wardrobe (no steel almirah!),
    #    vanity dresser, lounge chair, side table, planter, zero overlaps, and stays within clear room bounds.
    clear_polys = {s['id']: Polygon(np.array(s['clear'], float) / 1000.0) for s in p2_b['spaces']}
    for bid in BEDROOM_IDS:
        items = [f for f in p2_s['furniture'] if f['room_id'] == bid]
        kinds = {f['kind'] for f in items}
        assert {'bed', 'bedside-left', 'bedside-right', 'wardrobe', 'dressing-table', 'lounge-chair', 'side-table', 'planter'} <= kinds
        assert 'almirah' not in kinds, f'Legacy steel almirah still in {bid}'
        polys = [(f['id'], Polygon(f['footprint'])) for f in items]
        rp = clear_polys[bid].buffer(0.03)
        for i, (fid_a, pa) in enumerate(polys):
            assert rp.covers(pa), f'{fid_a} exceeds room bounds of {bid}'
            for fid_b, pb in polys[i + 1:]:
                assert pa.intersection(pb).area < 1e-3, f'Overlap in {bid}: {fid_a} vs {fid_b}'

    # Bedroom drapes softened & wardrobes use matte ivory + fluted teak + brass.
    assert any(n['material'] == 'bp2-wardrobe-ivory' for n in p2_s['nodes'])
    assert any(n['material'] == 'bp2-bedroom-drape' for n in p2_s['nodes'])

    # 2. ALL non-bedroom rooms (Drawing Hall, Dining Hall, Lobby, Office, Kitchen, Pantry, Puja,
    #    Family Lounge, Rear Verandah, Wash Yard, Dressings, Bathrooms, Store) keep EXACT original furnishings!
    def _norm(furn_list):
        by_room = {}
        for f in furn_list:
            rid = f['room_id']
            if rid in BEDROOM_IDS or rid in ('g-verandah', 'g-powder'):
                continue
            pts = [[round(c[0], 4), round(c[1], 4)] for c in f['footprint']]
            by_room.setdefault(rid, []).append((f['id'], f['kind'], pts))
        return by_room

    assert _norm(p2_s['furniture']) == _norm(orig_s['furniture'])


def test_published_sample_gallery_entry_and_renders_are_complete():
    catalog = json.loads((ROOT / 'examples/gallery/catalog.json').read_text(encoding='utf-8'))
    by_id = {s['id']: s for s in catalog}
    assert 'bungalow' in by_id and SLUG in by_id
    entry = by_id[SLUG]
    assert entry['title'] == TITLE
    assert entry['style'] == STYLE_LABEL
    assert entry['basedOnSample'] == 'bungalow'
    assert entry['hasSpecifications'] is True
    assert (entry['widthFt'], entry['depthFt'], entry['bedrooms'], entry['storeys']) == (100, 130, 4, 2)

    proj = json.loads((PART2_DIR / 'project.floorforge.json').read_text(encoding='utf-8'))
    assert fuse(proj)['planHash'] == entry['planHash']
    for fname in ('building.json', 'scene.json', 'report.json', 'intent.json'):
        assert json.loads((PART2_DIR / fname).read_text(encoding='utf-8'))['planHash'] == entry['planHash']

    thumb = ROOT / 'examples/gallery/thumbnails/bungalow-part-2.png'
    assert thumb.is_file() and thumb.stat().st_size > 50_000

    for shot_file in (
        'front-exterior.png',
        'corner-exterior.png',
        'front-veranda-closeup.png',
        'west-driveway-veranda.png',
        'terrace-pergola-closeup.png',
        'interior-stairs-jodhpuri.png',
        'interior-master-bedroom.png',
        'interior-guest-bedroom.png',
    ):
        p = EVIDENCE_DIR / shot_file
        assert p.is_file() and p.stat().st_size > 40_000, shot_file
    capture = json.loads((EVIDENCE_DIR / 'capture.json').read_text(encoding='utf-8'))
    assert capture['errors'] == []
    assert capture['planHash'] == entry['planHash']


def test_bungalow_live_interactive_modes_opt_in_only_on_part_2():
    p2_s = json.loads((PART2_DIR / 'scene.json').read_text(encoding='utf-8'))
    live = p2_s.get('bungalowInteractive')
    assert isinstance(live, dict) and live.get('enabled') is True
    assert live['character']['name'] == 'Nathan'
    assert len(live['car']['spawn']) == 3
    bat_x, bat_y = live['cricket']['batterCrease']
    bowl_x, bowl_y = live['cricket']['bowlerCrease']
    # Both creases sit cleanly inside Bungalow Part 2 front lawn (4.63..21.33 x -11.09..-3.33).
    for cx, cy in ((bat_x, bat_y), (bowl_x, bowl_y)):
        assert 5.5 <= cx <= 20.0 and -10.5 <= cy <= -4.0

    # Original Bungalow and every other published sample remain 100% untouched (zero bungalowInteractive config).
    for sample_scene in (ROOT / 'examples/gallery').glob('*/scene.json'):
        if sample_scene.parent.name == SLUG:
            continue
        other = json.loads(sample_scene.read_text(encoding='utf-8'))
        assert 'bungalowInteractive' not in other, f'Unexpected bungalowInteractive on {sample_scene.parent.name}'

    preview = (PART2_DIR / 'preview.html').read_text(encoding='utf-8')
    assert 'Bungalow Part 2 interactive modes' in preview

    for live_shot in (
        'live-avatar-portrait.png',
        'live-gta-walk-veranda.png',
        'live-gta-sit-swing.png',
        'live-gta-sit-lawn.png',
        'live-gta-walk-interior.png',
        'live-gta-driving.png',
        'live-gta-parked-outside.png',
        'live-cricket-batting.png',
        'live-cricket-six-action.png',
    ):
        p = EVIDENCE_DIR / live_shot
        assert p.is_file() and p.stat().st_size > 40_000, live_shot
