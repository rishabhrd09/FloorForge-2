"""Comprehensive validation for Bungalow Part 2:
- Original 'The Bungalow' sample is completely preserved unchanged.
- Plot boundary, building footprint, roof form, driveway, parked car, and garden layout preserved.
- Facade refresh: zero pink/red exterior strips, bands, or panels; warm off-white / soft ivory palette.
- Carport shade removed above the car while keeping car & driveway intact.
- All windows & window shades upgraded across BOTH ground and first floors to royal modern-traditional styling.
- Upper terrace pergola upgraded to a sleek modern louvered architectural pavilion.
- Honey-coloured rectangular Jaisalmer paving and a finished balustrade on every stair flight.
- Interior wall palette refined with aesthetic off-whites and modern harmonious neutrals.
- Guest bathroom adjacent to the veranda (g-powder) removed and integrated into the open covered L-veranda.
- Four bedrooms, two dressing rooms, selected fabrics and indoor flooring have new finishes.
  The Part 2 furniture plan, kitchen, dining hall and exterior outside the front windows and steps stay fixed.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from shapely.geometry import MultiPoint, Point, Polygon

from floorforge.intent import fuse
from floorforge.model import sha
from floorforge.review import validate
from floorforge.scene import transformation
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

    # 5. Landscape features outside the nostalgic exterior polish (veranda apron, aligned red hex paths,
    #    removed west side stairs & yellow bands, west lotus court, and rear stair landings) stay identical.
    orig_feats = {f['id']: f for f in orig_b['exterior']['landscape']['features']}
    p2_feats = {f['id']: f for f in p2_b['exterior']['landscape']['features']}
    allowed_entry_changes = {
        'g-entry-steps', 'g-verandah-carport-steps', 'site-facade-bed',
        'site-drive', 'site-entry-path', 'site-front-walk',
        'site-drive-band', 'site-front-walk-band',
        'west-lawn', 'rear-lawn', 'west-hose',
        'rear-areca-0', 'rear-areca-1',
        'plant-stand-0', 'plant-stand-1',
    }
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


def test_only_front_windows_have_lotus_fanlights_and_paired_moving_casements():
    scene = json.loads((PART2_DIR / 'scene.json').read_text())
    front = {'g-drawing-front-1', 'g-drawing-front-2', 'g-drawing-front-3',
             'g-office-front-1', 'g-office-front-2', 'f-bed4-front', 'f-dress3-front'}
    windows = {o['id'] for o in scene['opening_model']['openings'] if o['kind'] == 'window'}
    nodes = {n['id']: n for n in scene['nodes']}
    assert set(scene['door_motion']) & windows == front
    assert {n['owner'] for n in nodes.values() if n['material'] == 'bp2-garden-glass'} == front
    for wid in front:
        owned = {k: n for k, n in nodes.items() if n['owner'] == wid}
        assert all(scene['assets'][n['asset']]['closed'] for n in owned.values())
        fixed = {wid+'/'+key for key in ('fanlight', 'lotus-outside', 'lotus-inside', 'room-casing', 'keystone')}
        assert fixed <= owned.keys()
        assert sum(n['role'] == 'glass' for n in owned.values()) == 3
        motion = scene['door_motion'][wid]
        left, right = motion['parts']
        assert motion['initial'] == 0 and left['angle'] < 0 < right['angle']
        assert left['pivot'][0] < right['pivot'][0]
        assert set(left['ids']).isdisjoint(right['ids'])
        center = owned[wid+'/fanlight']['position'][0]
        for leaf in (left, right):
            assert fixed.isdisjoint(leaf['ids'])
            parts = [owned[k] for k in leaf['ids']]
            assert sum(n['role'] == 'glass' for n in parts) == 1
            assert {'bp2-brass', 'bp2-window-bronze', 'bp2-garden-glass'} <= {n['material'] for n in parts}
            # The meeting stiles and protruding handles must pass one another through the whole swing.
            vertices = []
            for n in parts:
                transform = transformation(n)
                mesh = np.array(scene['assets'][n['asset']]['vertices'])
                vertices.extend(mesh @ transform[:2, :3].T + transform[:2, 3])
            x, y = np.array(vertices).T - np.array(leaf['pivot'][:2])[:, None]
            for angle in np.linspace(0, leaf['angle'], 61):
                distance = leaf['pivot'][0] - center + x*np.cos(angle) - y*np.sin(angle)
                assert np.all(distance*np.sign(leaf['angle']) > 0), wid


def test_modern_terrace_pergola_replaces_bamboo_chick_shade():
    scene = json.loads((PART2_DIR / 'scene.json').read_text(encoding='utf-8'))
    pergola_nodes = [n for n in scene['nodes'] if n.get('owner') == 'bp2-terrace-pergola']
    assert len(pergola_nodes) >= 50
    mats_used = {n['material'] for n in pergola_nodes}
    assert {'bp2-charcoal', 'bp2-teak', 'bp2-soffit-wood', 'bp2-window-stone', 'bp2-brass', 'bp2-pergola-glass'} <= mats_used
    assert not any(n.get('owner') == 'heritage-chick-pergola' for n in scene['nodes'])
    assert not any(n['material'] == 'hb-chick' for n in scene['nodes'])


def test_jaisalmer_paving_on_every_flight_landing_and_exterior_step():
    scene = json.loads((PART2_DIR / 'scene.json').read_text())
    nodes = scene['nodes']
    stone = {key for key, m in scene['materials'].items() if m.get('kind') == 'jaisalmer'}
    assert {'#dc9f5a', '#e6af6d', '#dea464', '#d69854'} <= {scene['materials'][m]['color'] for m in stone}
    ext_stone = {'bp2-ext-step-0', 'bp2-ext-step-1', 'bp2-ext-step-2', 'bp2-ext-step-recess', 'hb-plinth'}
    assert ext_stone <= set(scene['materials'])
    bases = [n for n in nodes if n['role'] in ('stair','step') and
             (n['id'].startswith('object-') or '-steps-' in n['id']) and
             '/' not in n['id'] and 'edge-' not in n['id'].split('steps-')[-1]]
    # 40 interior grand-stair treads/landings + 15 refined exterior steps (west side stairs removed).
    assert len(bases) == 40 + 15
    assert not any(n.get('owner') == 'g-verandah-carport' for n in nodes)
    interior_stairs = [n for n in nodes if n['role'] == 'stair' or
                       (n['role'] == 'finish' and n['owner'] in ('g-stair', 'f-stair'))]
    assert all(n['material'] in stone for n in interior_stairs)
    exterior_steps = [n for n in nodes if n['role'] == 'step' and n['owner'] not in ('bp2-veranda-steps', 'bp2-rear-stairs')]
    assert all(n['material'] in ext_stone for n in exterior_steps)
    caps = [n for n in nodes if '/paver-' in n['id'] and n['role'] in ('stair', 'step', 'finish')]
    assert {'g-stair', 'f-stair', 'g-verandah-front', 'g-gstore-door',
            'g-rear-verandah-edge', 'g-wash-edge'} <= {n['owner'] for n in caps}
    assert 'g-verandah-carport' not in {n['owner'] for n in caps}
    for n in bases:
        pieces = [p for p in caps if p['id'].startswith(n['id']+'/paver-')]
        assert len(pieces) >= 2
        assert all(p['asset']=='unit-box' and max(p['scale'][:2]) <= .75 for p in pieces)
        assert all(np.isclose(p['position'][2]-p['scale'][2]/2,n['position'][2]+n['scale'][2]/2)
                   for p in pieces)
    for level in (0,1):
        for flight in ('ascent','return'):
            rail = [n for n in nodes if n['role']=='railing' and n['owner']==f'grand-stair-{level}/{flight}']
            assert {'bp2-teak-dark','bp2-window-bronze','bp2-brass'} <= {n['material'] for n in rail}
            assert all(scene['assets'][n['asset']]['closed'] for n in rail)


def test_nostalgic_exterior_polish_tirumala_lotus_court_red_hex_and_pots():
    b = json.loads((PART2_DIR / 'building.json').read_text(encoding='utf-8'))
    scene = json.loads((PART2_DIR / 'scene.json').read_text(encoding='utf-8'))
    nodes = scene['nodes']
    node_ids = {n['id'] for n in nodes}
    feat_ids = {f['id'] for f in b['exterior']['landscape']['features']}

    # 1. West golden side stairs, yellow hex bands & white border curbs cleanly removed; rich red hex stops at verandah start.
    assert 'g-verandah-carport-steps' not in feat_ids
    assert 'site-drive-band' not in feat_ids
    assert 'site-front-walk-band' not in feat_ids
    assert not any(n.get('material') == 'hb-hex-yellow' for n in nodes)
    assert scene['materials']['hb-hex']['color'] == '#9b3d2f'
    assert not any(n['id'].startswith('bp2-curb-') for n in nodes)
    assert 'bp2-front-step-apron' in node_ids
    drive_feat = next(f for f in b['exterior']['landscape']['features'] if f['id'] == 'site-drive')
    assert max(pt[1] for pt in drive_feat['polygon']) <= -1400

    # 1b. Natural flowing 3D grass meadow between the red hex path and Villa Tirumala lotus court with 4 stepping pads.
    assert 'west-veranda-lawn' in feat_ids
    meadow_lawn = next(lw for lw in scene['lawns'] if lw.get('id') == 'west-veranda-lawn')
    assert len(meadow_lawn.get('holes', [])) == 4
    assert meadow_lawn.get('heightScale', 1.0) > 1.05
    for idx in range(4):
        assert f'bp2-meadow-step-{idx}' in node_ids

    # 2. Villa Tirumala Makrana marble & pietra-dura lotus inlay verandah court near the west mango tree.
    assert {'bp2-tirumala-marble-court', 'bp2-tirumala-court-curb', 'bp2-mango-tree-collar'} <= node_ids
    assert sum(1 for n in nodes if n.get('owner') == 'bp2-tirumala-court/lotus') == 150
    assert any(n.get('owner') == 'bp2-tirumala-court/bench' for n in nodes)
    assert any(n.get('owner') == 'bp2-tirumala-court/chai-table' for n in nodes)

    # 3. Refined plastered cheek walls, flush stone arrival landings on all 3 rear stairs, and Tulsi stone court.
    for req_id in ('bp2-rear-landing-wash', 'bp2-rear-landing-rear-verandah', 'bp2-rear-landing-gstore', 'bp2-tulsi-court'):
        assert req_id in node_ids, req_id
    assert sum(1 for n in nodes if n.get('owner') == 'bp2-rear-stairs') >= 40

    # 4. Curated aesthetic ceramic & terracotta urn planters across front garden, rear verandah & open upper terraces.
    pot_nodes = [n for n in nodes if (n.get('owner') or '').startswith('bp2-pots/') and n.get('role') == 'planter']
    assert len(pot_nodes) >= 32
    assert {-1, 0, 1} <= {n['floor'] for n in pot_nodes}


def test_luxury_heritage_bathrooms_with_framed_shower_partitions():
    scene = json.loads((PART2_DIR / 'scene.json').read_text(encoding='utf-8'))
    nodes = scene['nodes']
    mats = scene['materials']
    for req_mat in ('bp2-bath-marble', 'bp2-bath-travertine', 'bp2-bath-bronze', 'bp2-bath-brass',
                    'bp2-bath-glass', 'bp2-bath-porcelain', 'bp2-bath-teak'):
        assert req_mat in mats, req_mat
    assert 0.10 <= mats['bp2-bath-glass'].get('alpha', 1.0) <= 0.35

    for bid in ('g-mbath', 'g-gbath', 'f-bath3', 'f-bath4'):
        sh_nodes = [n for n in nodes if n.get('owner') == f'{bid}/shower-enclosure']
        sh_mats = {n['material'] for n in sh_nodes}
        assert {'bp2-bath-glass', 'bp2-bath-bronze', 'bp2-bath-brass', 'bp2-bath-marble', 'bp2-bath-travertine'} <= sh_mats, bid
        assert any(n.get('owner') == f'{bid}/shower-hardware' and n['material'] == 'bp2-bath-brass' for n in nodes), bid
        assert any(n.get('owner') == f'{bid}/shower-niche' for n in nodes), bid
        van_nodes = [n for n in nodes if n.get('owner') == f'{bid}/luxury-vanity']
        assert {'bp2-bath-teak', 'bp2-bath-marble', 'bp2-bath-porcelain', 'bp2-bath-brass', 'mirror'} <= {n['material'] for n in van_nodes}, bid
        wc_nodes = [n for n in nodes if n.get('owner') == f'{bid}/luxury-wc']
        assert {'bp2-bath-porcelain', 'bp2-bath-brass'} <= {n['material'] for n in wc_nodes}, bid
        assert any(n.get('owner') == f'{bid}/dado' for n in nodes), bid


def test_matching_palettes_are_independent_and_keep_furniture_in_place():
    scene = json.loads((PART2_DIR / 'scene.json').read_text())
    groups = {g['id']:g for g in scene['finishOptions']}
    themes = {p['id'] for p in scene['finishPresets']}
    assert themes == {'jade','indigo','rose'}
    assert set(groups) == {'g-drawing','g-office','f-lounge','bedrooms'}
    selected = set()
    nodes = {n['id']:n for n in scene['nodes']}
    for room,g in groups.items():
        assert g['default']=='jade'
        assert {opt['id'] for opt in g['options']}==themes
        sources = set(g['options'][0]['materialMap'])
        assert selected.isdisjoint(sources)
        selected.update(sources)
        for option in g['options']:
            assert set(option['materialMap'])==sources
            assert set(option['materialMap'].values()) <= scene['materials'].keys()
        if room!='bedrooms':
            for slot in ('deep','soft','accent','ground','wood','plaster','curtain'):
                key = room+'-'+slot
                assert any(n['material']==key for n in nodes.values())
                assert len({scene['materials'][o['materialMap'][key]]['color'] for o in g['options']})==3
            assert len([n for n in nodes.values() if n['owner']==room+'/dhurrie']) > 60
    for item in scene['editables']:
        if item['roomId'] in {'g-kitchen','g-dining'}:
            assert all(nodes[k]['material'] not in selected for k in item['nodeIds'])
        for k in item['nodeIds']:
            if not k.startswith('bp2-rooms-'):
                continue
            node = nodes[k]
            m = transformation(node)
            v = np.asarray(scene['assets'][node['asset']]['vertices']) @ m[:2,:3].T + m[:2,3]
            assert Polygon(item['footprint']).buffer(.0001).covers(MultiPoint(v).convex_hull), item['id']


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


def test_bedroom_clearances_and_other_rooms_original_furniture_plans():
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

    # Bedroom drapes and ivory loft cupboards.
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


def test_part_2_fixed_furniture_plan_and_new_bedroom_joinery():
    scene = json.loads((PART2_DIR / 'scene.json').read_text())
    # The published Part 2 layout before the Tirumala-inspired finish pass.
    assert sha(scene['furniture']) == '30b11d73a68ea6749bb8a2ed82a6b43135389bdb52ef75a14c28b89ee79d23a6'
    nodes = {n['id']: n for n in scene['nodes']}
    assert len(nodes) == len(scene['nodes'])
    wardrobes = set()
    for item in scene['editables']:
        parts = [nodes[k] for k in item['nodeIds']]
        if item['roomId'] not in BEDROOM_IDS | {'g-mdress', 'f-dress3'} or item['id'].endswith('/planter'):
            continue
        # Check actual rotated mesh vertices, including handles, against the
        # saved footprint. Fixed wall finishes are separate from editable items.
        points = []
        for part in parts:
            m = transformation(part)
            vertices = np.array(scene['assets'][part['asset']]['vertices'])
            points.extend(vertices @ m[:2, :3].T + m[:2, 3])
        assert Polygon(item['footprint']).buffer(.0001).covers(MultiPoint(points).convex_hull), item['id']
        assets = {n['asset'] for n in parts}
        materials = {n['material'] for n in parts}
        if '/wardrobe' in item['id']:
            wardrobes.add(item['id'])
            assert {'bp2-blond-cane', 'bp2-brass', 'bp2-wardrobe-ivory'} <= materials
            assert 'bp2-ring' in assets
        if item['id'].endswith('/bed'):
            assert {'bp2-pillow', 'bp2-throw'} <= assets
            assert 'bp2-blond-cane' in materials
    assert len(wardrobes) == 8


def test_floor_scope_levels_and_walkthrough_views():
    scene = json.loads((PART2_DIR / 'scene.json').read_text())
    finishes = [n for n in scene['nodes'] if n['role'] == 'finish']
    for room, material in {'g-kitchen': 'floor-kota-stone', 'g-dining': 'floor-white-marble',
                           'g-verandah': 'bp2-veranda-stone', 'g-wash': 'floor-kota-stone',
                           'f-front-terrace': 'floor-red-oxide', 'f-rear-terrace': 'floor-red-oxide',
                           'g-rear-verandah': 'floor-red-oxide'}.items():
        assert next(n for n in finishes if n['id'] == room+'/floor')['material'] == material
    tiled = {**dict.fromkeys(BEDROOM_IDS | {'g-mdress', 'f-dress3', 'g-office'}, 'ivory'),
             **dict.fromkeys(('g-drawing', 'f-lounge', 'g-puja'), 'pearl'),
             **dict.fromkeys(('g-mbath', 'g-gbath', 'f-bath3', 'f-bath4', 'g-pantry', 'g-gstore'), 'sand')}
    tiles = [n for n in finishes if '/tile-' in n['id']]
    assert {n['owner'] for n in tiles} == set(tiled)
    for n in tiles:
        assert n['material'].startswith('bp2-' + tiled[n['owner']] + '-')
        top = max(v[2] for v in scene['assets'][n['asset']]['vertices'])
        assert np.isclose(top, n['floor'] * scene['floor_height'] + .009)
    menu = scene['presentation']['cameraMenu']
    assert {'master-bedroom', 'guest-bedroom', 'bedroom-3', 'bedroom-4',
            'master-wardrobe', 'guest-wardrobe', 'wardrobe-3', 'wardrobe-4'} <= set(menu)
    for key in menu:
        camera = scene['cameras'][key]
        assert camera['enter_walk'] and camera['position'] == camera['walker']['position']
        eye = Point(camera['position'][:2])
        if key == 'stair-return':
            assert np.isclose(camera['position'][2]-camera['eye_height_above_ffl_m'],1.8)
            assert 5.53 < eye.x < 6.19 and 7.43 < eye.y < 9.29
        assert all(Polygon(c['polygon']).distance(eye) >= .27 for c in scene['colliders']
                   if c['floor'] == camera['floor'] and not (key=='stair-return' and c['kind']=='stair')), key
        assert (EVIDENCE_DIR / f'interior-{key}.png').stat().st_size > 40_000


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
        'interior-stair-detail.png',
        'interior-stair-return.png',
        'indigo-drawing-hall.png',
        'rose-office.png',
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
    win_sched = live.get('windows', [])
    assert sum(1 for w in win_sched if w['kind'] == 'window') == 19
    assert sum(1 for w in win_sched if w['kind'] == 'glazed') == 2
    pan = live.get('panoramic', {})
    assert len(pan.get('heritageWindowIds', [])) == 26
    assert len(pan.get('glazedIds', [])) == 2
    front_pan = {w['id']: w for w in pan.get('windows', []) if w['id'] in ('pan-drawing-front', 'pan-office-front')}
    assert set(front_pan) == {'pan-drawing-front', 'pan-office-front'}
    assert front_pan['pan-drawing-front']['width'] >= 4.5
    assert front_pan['pan-office-front']['width'] >= 4.0
    assert len(pan.get('altBoxes', [])) >= 40
    assert len(pan.get('curtains', [])) >= 10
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
