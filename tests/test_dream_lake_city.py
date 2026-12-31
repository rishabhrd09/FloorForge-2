"""Automated validation for Dream Lake City (`examples/gallery/dream-lake-city`).

Verifies:
- Export integrity: every required file, manifest SHA-256, deterministic zip, GLB re-import, valid masterplan SVG.
- Strict isolation: Dream is an opt-in extension (`lakeCityWorld.dream.enabled`); Bungalow Lake City and every other
  sample carry no Dream data, the four flagship walk-in houses are embedded byte-for-byte from the approved pack, and
  the shared lake-city assets are byte-identical copies.
- Masterplan rules: Shapely layout invariants, boundary discipline (lake-heart rows open, avenues walled with gates),
  the new bungalow designs are walk-in on every floor, the Vrindavan precinct stays on land.
- Product rules: family-friendly content policy, multicultural calm cast, 20 peaceful quests in four kinds, the seven
  atmospheres, cinema rails / 4K export settings, four UI drawers, performance budgets.
- Append-only `catalog.json` registration.
"""
from __future__ import annotations

import hashlib
import io
import json
import math
import re
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

import pytest

from floorforge.dream_lake_city_layout import (
    FLAGSHIP_DESIGNS,
    NEW_DESIGNS,
    SLUG,
    TITLE,
    WALK_BOUNDS,
    validate_dream_lake_city_spec,
)

ROOT = Path(__file__).resolve().parents[1]
GALLERY = ROOT / 'examples/gallery'
CITY_DIR = GALLERY / SLUG
BASE_DIR = GALLERY / 'bungalow-lake-city'
CATALOG_PATH = GALLERY / 'catalog.json'
LFS_MAGIC = b'version https://git-lfs.github.com/spec/v1'

BANNED_WORDS = (
    'weapon', 'gun', 'shoot', 'kill', 'fight', 'attack', 'steal', 'theft', 'rob', 'heist', 'gang', 'police', 'wanted', 'chase', 'crash',
    'explosion', 'blood', 'alcohol', 'beer', 'wine', 'whisky', 'cocktail', 'drunk', 'casino', 'gambl', 'bet ', 'drug', 'smok', 'cigar',
    'nightclub', 'strip', 'sexy', 'violence', 'enemy', 'enemies', 'destroy', 'smash',
)


def _is_lfs_pointer(path: Path) -> bool:
    with path.open('rb') as fh:
        return fh.read(len(LFS_MAGIC)) == LFS_MAGIC


def _sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


@pytest.fixture(scope='module')
def scene() -> dict:
    return json.loads((CITY_DIR / 'scene.json').read_text(encoding='utf-8'))


@pytest.fixture(scope='module')
def spec(scene) -> dict:
    return scene['lakeCityWorld']


@pytest.fixture(scope='module')
def dream(spec) -> dict:
    return spec['dream']


def test_required_export_files_and_manifest_sha256(scene):
    required = [
        'project.floorforge.json', 'intent.json', 'building.json', 'scene.json', 'report.json', 'review.json', 'sheets.json',
        'sheets/M-001.svg', 'drawings.pdf', 'model.glb', 'floorplans.dxf', 'model.ifc', 'export-checks.json', 'preview.html',
        'REVIEW_BEFORE_USE.txt', 'specifications.json', 'DESIGN_GUIDE.md', 'manifest.json', 'FloorForge-export.zip',
        'assets/villas/showcase-villas.json',
    ]
    for rel in required:
        p = CITY_DIR / rel
        assert p.is_file() and p.stat().st_size > 0, f'Missing or empty export file: {rel}'
    assert (GALLERY / 'briefs' / f'{SLUG}.json').is_file()

    manifest = json.loads((CITY_DIR / 'manifest.json').read_text(encoding='utf-8'))
    assert manifest['checks']['glb']['status'] == 'trimesh_reimport_pass'
    assert manifest['checks']['lake_city']['ok'] is True
    assert manifest['checks']['dream_lake_city']['ok'] is True
    for rel, expected in manifest['files'].items():
        p = CITY_DIR / rel
        assert p.is_file(), f'Manifest lists a missing file: {rel}'
        if _is_lfs_pointer(p):
            continue  # checkout without `git lfs pull`: the pointer stands in for the verified object
        assert _sha(p) == expected, f'Manifest checksum mismatch for {rel}'

    if not _is_lfs_pointer(CITY_DIR / 'FloorForge-export.zip'):
        with zipfile.ZipFile(CITY_DIR / 'FloorForge-export.zip') as zf:
            names = set(zf.namelist())
        assert {'manifest.json', 'sheets/M-001.svg', 'model.glb', 'scene.json', 'preview.html'} <= names
    if not _is_lfs_pointer(CITY_DIR / 'model.glb'):
        import trimesh

        reimport = trimesh.load(io.BytesIO((CITY_DIR / 'model.glb').read_bytes()), file_type='glb', force='scene')
        assert len(reimport.graph.nodes_geometry) == len(scene['nodes'])


def test_masterplan_sheet_is_valid_xml_and_names_the_new_districts():
    svg = (CITY_DIR / 'sheets/M-001.svg').read_text(encoding='utf-8')
    root = ET.fromstring(svg)  # raises on malformed XML (e.g. an unescaped ampersand)
    assert root.tag.endswith('svg')
    low = svg.lower()
    for needle in ('dream lake city', 'vrindavan', 'thun', 'kamal'):
        assert needle in low, f'Masterplan must label {needle!r}'


def test_dream_is_opt_in_and_existing_samples_are_untouched(spec):
    assert spec['enabled'] is True and spec['slug'] == SLUG and spec['title'] == TITLE
    assert spec['dream']['enabled'] is True
    assert spec['carFree'] is True and spec['hasAsphaltRoads'] is False

    # Bungalow Lake City keeps the plain engine: no Dream block, no Dream terrain pads or clear zones.
    base_spec = json.loads((BASE_DIR / 'scene.json').read_text(encoding='utf-8'))['lakeCityWorld']
    for key in ('dream', 'terrainPads', 'clearZones', 'snowFreeZones'):
        assert key not in base_spec, f'bungalow-lake-city must not carry {key!r}'
    assert not any(v.get('dream') for v in base_spec['villas'])

    # No other sample opts in.
    for item in json.loads(CATALOG_PATH.read_text(encoding='utf-8')):
        if item['id'] == SLUG:
            continue
        other = GALLERY / item['id'] / 'scene.json'
        if other.is_file():
            head = other.read_text(encoding='utf-8')
            assert '"dream":' not in head or item['id'] == SLUG, f"{item['id']} must not opt into Dream Lake City"

    # The engine hook is guarded by the scene flag.
    controller = (ROOT / 'web/viewer/src/lake-city/index.js').read_text(encoding='utf-8')
    assert 'spec.dream?.enabled ? new DreamCity(this, viewer, spec) : null' in controller


def test_flagship_houses_are_embedded_at_exact_fidelity(spec):
    base_pack = json.loads((BASE_DIR / 'assets/villas/showcase-villas.json').read_text(encoding='utf-8'))
    pack = json.loads((CITY_DIR / 'assets/villas/showcase-villas.json').read_text(encoding='utf-8'))
    assert pack['schema'] == base_pack['schema']
    for slug in FLAGSHIP_DESIGNS:
        assert slug in pack['villas'], f'Flagship design missing: {slug}'
        assert pack['villas'][slug] == base_pack['villas'][slug], f'{slug} must be embedded byte-for-byte from the approved pack'
        src = BASE_DIR / 'assets/villas/interiors' / f'{slug}.json'
        if src.is_file():
            assert _sha(CITY_DIR / 'assets/villas/interiors' / f'{slug}.json') == _sha(src)
    # The hero plot is still the Bungalow Part 2 walk-in house and every flagship design is placed in the city.
    placed = {v.get('showcaseId') for v in spec['villas']}
    assert set(FLAGSHIP_DESIGNS) - {'bungalow-part-2'} <= placed
    assert any(h.get('hero') and h['design'] == 'bungalow-part-2' for h in spec['dream']['homes'])


def test_shared_assets_are_byte_identical_copies():
    copied = 0
    for sub in ('audio', 'sky', 'terrain', 'textures'):
        for src in sorted((BASE_DIR / 'assets' / sub).rglob('*')):
            if not src.is_file():
                continue
            dst = CITY_DIR / 'assets' / src.relative_to(BASE_DIR / 'assets')
            assert dst.is_file(), f'Shared asset not copied: {dst.relative_to(CITY_DIR)}'
            assert _sha(dst) == _sha(src), f'Shared asset differs: {dst.relative_to(CITY_DIR)}'
            copied += 1
    assert copied >= 60


def test_layout_invariants_and_boundary_discipline(spec):
    report = validate_dream_lake_city_spec(spec)
    assert report['ok'] is True, report.get('errors')

    villas = {v['id']: v for v in spec['villas']}
    dream_plots = [v for v in spec['villas'] if v.get('dream')]
    assert len(dream_plots) >= 5
    assert {v['showcaseId'] for v in dream_plots} == set(NEW_DESIGNS)
    pack = spec['showcaseVillas']['villas']
    for v in dream_plots:
        entry = pack[v['showcaseId']]
        if v['row'] == 'center':
            # Lake-heart rows stay open and boundary-free.
            assert v['ownBoundary'] is False and v['edge'] == 'open', v['id']
        else:
            # Avenues and outer rows: compound wall with a wide walk-in gate and wall planters.
            assert v['ownBoundary'] is True, v['id']
            b = entry['boundary']
            assert b and b['gateOpenings'], f"{v['id']} needs a gate opening"
            assert max(g[1] - g[0] for g in b['gateOpenings']) >= 3.0, 'walk-in gate must be wide open'
            assert len(b.get('wallPlanters') or []) >= 4
    # Plots never overlap each other.
    from shapely.geometry import Polygon

    def poly(v):
        import math

        hw, hd = v['size'][0] / 2, v['size'][1] / 2
        c, s = math.cos(v['yaw']), math.sin(v['yaw'])
        cx, cy = v['center']
        return Polygon([(cx + u * c - w * s, cy + u * s + w * c) for u, w in ((-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd))])

    polys = {i: poly(v) for i, v in villas.items()}
    ids = sorted(polys)
    for a in range(len(ids)):
        for b in range(a + 1, len(ids)):
            inter = polys[ids[a]].intersection(polys[ids[b]]).area
            assert inter < 0.5, f'{ids[a]} overlaps {ids[b]} by {inter:.2f} m²'
    x0, y0, x1, y1 = WALK_BOUNDS
    assert spec['walkBounds'] == WALK_BOUNDS
    for v in dream_plots:
        assert x0 < v['center'][0] < x1 and y0 < v['center'][1] < y1


def test_new_bungalows_are_walk_in_on_every_floor(spec):
    pack = spec['showcaseVillas']['villas']
    for slug in NEW_DESIGNS:
        v = pack[slug]
        assert v.get('dreamDesign') is True
        assert v['title'] and v['subtitle']
        floors = v['walkFloors']
        assert len(floors) >= 2, f'{slug} must be walk-in on at least two levels'
        assert floors[0]['floor'] == 0
        assert any(f['floor'] >= 1 for f in floors)
        assert v['collider'] and v['binZlibB64'], f'{slug} needs collision and geometry'
        assert 9.0 <= v['footprint'][0] <= 24.0 and 14.0 <= v['footprint'][1] <= 30.0
        assert 7.0 <= v['height'] <= 13.5
        interior = CITY_DIR / 'assets/villas/interiors' / f'{slug}.json'
        assert interior.is_file() and interior.stat().st_size > 10_000, f'{slug} needs a streamed interior'
        assert len(v.get('garden') or []) >= 12, f'{slug} needs a planted garden'
        assert len(v.get('lampAnchors') or []) >= 4
    assert {'kamal-niwas', 'villa-serenissima', 'akasha-pavilion', 'alpenrose-lakehouse'} == set(NEW_DESIGNS)


def test_cultural_heart(spec, dream):
    vr = dream['vrindavan']
    for key in ('torana', 'kund', 'mandir', 'parikrama', 'ghat', 'groves', 'tulsi', 'jhula', 'goshala', 'peacocks', 'lampPosts', 'story'):
        assert key in vr, f'Vrindavan precinct misses {key}'
    assert len(vr['mandir']['bells']) >= 3 and len(vr['kund']['diyaSpots']) >= 3 and len(vr['ghat']['diyaSpots']) >= 2
    assert vr['mandir']['shikhara']['h'] >= 12.0
    assert {'kadamba', 'champa'} <= {g['species'] for g in vr['groves']}
    assert {'krishna', 'balram', 'calf'} <= set(vr['story'])
    assert len(vr['peacocks']) >= 4
    # The precinct pad is levelled and kept clear of the wild forest and of other plots.
    assert any(p['id'] == 'pad-vrindavan' for p in spec['terrainPads'])
    assert any(z['id'] == 'vrindavan' for z in spec['clearZones'])
    assert any(z['id'] == 'vrindavan' for z in spec['snowFreeZones']), 'the gardens stay green inside the alpine snow zone'
    assert any(p['id'] == 'vrindavan-marg' for p in spec['paths'])
    mahals = dream['mahals']
    assert mahals['rajNiwas']['living'] and mahals['suryaMahal']['living']
    for m in mahals.values():
        assert {'courtyard_fountains', 'evening_lanterns'} <= set(m['features'])
    # Story mode is one of the switchable atmospheres.
    story = [a for a in dream['atmospheres'] if a.get('modes', {}).get('story')]
    assert len(story) == 1


def test_vrindavan_corner_has_one_radha_one_gopi_and_a_calm_courtyard(dream):
    living = dream['vrindavan']['living']
    people = {p['id']: p for p in living['people']}
    figs = [p.get('fig') or p['id'] for p in living['people']]
    assert figs.count('radha') == 1 and figs.count('yashoda') == 1
    assert [f for f in figs if 'gopi' in f] == ['gopi-lalita'], 'one gopi only'
    assert [i for i in people if 'gopi' in i] == ['gopi-lalita']
    assert [people[i]['act'] for i in ('bal-krishna', 'balram', 'gwal-sudama', 'yashoda')] == ['makhan', 'makhan', 'satsang', 'churn']
    kx, ky = people['bal-krishna']['at'][:2]
    near = [p for p in living['people'] if 'at' in p and abs(p['at'][0] - kx) < 6.0 and abs(p['at'][1] - ky) < 6.0]
    assert not {p['act'] for p in near} & {'clap', 'hop', 'wave', 'splash'}, 'nobody bounces or claps beside Bal Krishna'
    assert living['aangan']['churn']['by'] == 'yashoda'
    # the courtyard calf is a group of its own: beside the children it must not hold the whole cowshed in full detail
    herds = {h['id']: h['animals'] for h in living['herds']}
    assert [a['kind'] for a in herds['aangan']] == ['calf']
    assert all(math.hypot(a['at'][0] - kx, a['at'][1] - ky) > 12.0 for a in herds['gaushala'])
    assert len(living['aangan']['glow']) == 2, 'the walls hand the golden hour on to the children'


def test_lakeside_cafe(spec, dream):
    cafe = dream['restaurant']
    assert cafe['id'] == 'neel-sarovar'
    assert any(z['id'] == 'neel-sarovar' for z in spec['clearZones']), 'the cafe site is kept clear of trees and props'
    assert {'dream_neel_verandah', 'dream_neel_interior', 'dream_neel_dusk'} <= {p['id'] for p in spec['presets']}
    assert any(f['id'] == 'ft-neel' for f in dream['fastTravel'])
    u0, v0, u1, v1 = cafe['verandah']['rect']
    assert u1 - u0 >= 22 and v1 - v0 >= 10, 'the lake verandah is the spacious heart of the cafe'
    assert sum(1 for t in cafe['tables'] if t[1] > 0) >= 12
    assert 6 <= len(cafe['guests']) <= 8 and len(cafe['staff']) == 2
    # Sober, family-friendly menu: tea, coffee, sherbet and snacks only.
    text = json.dumps(cafe, ensure_ascii=False).lower()
    for word in BANNED_WORDS + ('bar ', 'liquor', 'pub '):
        assert not re.search(rf'\b{re.escape(word.strip())}\b', text), f'cafe copy mentions {word.strip()!r}'
    # Modern-minimal pavilion: flat roofs and flat-lintel openings only, no domes anywhere in the cafe.
    assert 'dome' not in text, 'the cafe is a flat-roofed pavilion (no domes)'


def test_townscape_promenade_and_borgo(spec, dream):
    town = dream['townscape']
    prom, borgo = town['promenade'], town['borgo']
    # Lakeview Promenade: balustraded quay segments along the south shore, belvederes, a boat club and water steps.
    assert {s['id'] for s in prom['segments']} == {'cafe-walk', 'raj-view', 'boat-club'}
    assert all(len(s['stations']) >= 8 for s in prom['segments'])
    kinds = [f['kind'] for f in prom['features']]
    assert kinds.count('bastion') >= 2 and 'boatClub' in kinds and 'waterSteps' in kinds
    assert prom['boats']['pedal'] >= 3
    # The promenade keeps clear of Café Neel Sarovar's site (the café owns its own forecourt).
    cafe = next(z for z in spec['clearZones'] if z['id'] == 'neel-sarovar')
    for s in prom['segments']:
        for kx, ky, *_ in s['stations']:
            assert ((kx - cafe['cx']) ** 2 + (ky - cafe['cy']) ** 2) ** 0.5 > 12.0
    # Borgo Sereno: a fountain piazza with an arcade, shops, an upper lane and a lane down to the lake.
    assert len(borgo['houses']) >= 6 and sum(1 for h in borgo['houses'] if h.get('shop')) >= 2
    assert borgo['arcade']['bays'] >= 3 and borgo['fountain']['basinR'] > 1.0
    assert {'town-borgo', 'town-borgo-lane'} <= {z['id'] for z in spec['clearZones']}
    # Postcards and fast travel.
    presets = {p['id'] for p in spec['presets']}
    assert set(town['presetIds']) <= presets and 5 <= len(town['presetIds']) <= 15
    assert {'ft-promenade', 'ft-borgo'} <= {f['id'] for f in dream['fastTravel']}
    # Architecture: round arches, flat lintels and low tiled roofs only (no domes, minarets or onion/pointed forms);
    # family-friendly copy.
    text = json.dumps(town, ensure_ascii=False).lower()
    for word in ('dome', 'minaret', 'onion', 'cupola', 'crescent', 'mihrab', 'pointed arch', 'ogee', 'horseshoe'):
        assert word not in text, f'townscape spec mentions {word!r}'
    for word in BANNED_WORDS + ('bar ', 'liquor', 'pub '):
        assert not re.search(rf'\b{re.escape(word.strip())}\b', text), f'townscape copy mentions {word.strip()!r}'


def test_townscape_second_pass_places(spec, dream):
    town = dream['townscape']
    zones = {z['id']: z for z in spec['clearZones']}
    # The cafe walk now reaches the Neel Sarovar forecourt, but never steps into the cafe's own site.
    cafe = zones['neel-sarovar']
    walk = next(s for s in town['promenade']['segments'] if s['id'] == 'cafe-walk')
    c, sn = math.cos(-cafe.get('yaw', 0.0)), math.sin(-cafe.get('yaw', 0.0))
    for kx, ky, qx, qy in walk['stations']:
        for x, y in ((kx, ky), (qx, qy)):
            u, v = (x - cafe['cx']) * c - (y - cafe['cy']) * sn, (x - cafe['cx']) * sn + (y - cafe['cy']) * c
            assert abs(u) > cafe['hx'] or abs(v) > cafe['hy'], 'promenade station inside the cafe site'
    # Five more places, each with its own character.
    thun, grove, wood, cove, market = (town[k] for k in ('thunGarden', 'grove', 'woodland', 'cove', 'market'))
    assert thun['theatre']['tiers'] and len(thun['belvederes']) >= 2 and len(thun['benches']) >= 4
    assert thun['edgeX'] >= spec['walkBounds'][0], 'the garden edge stays inside the walkable city'
    assert grove['pond']['r'][0] > 2.0 and len(grove['chabutras']) == 2 and len(grove['tulsi']) >= 2
    assert {c['kind'] for c in grove['chabutras']} == {'tree', 'canopy'}
    assert len(wood['rill']) >= 4 and wood['bridge']['name'] and len(wood['picnic']) >= 2 and len(wood['birches']) >= 5
    assert len(cove['beach']) >= 12 and cove['deck']['loungers'] >= 2 and len(cove['boats']) >= 1
    assert len(market['troughs']) >= 1 and len(market['lamps']) >= 2
    for zid in ('town-thun-terrace', 'town-grove-pond', 'town-wood-deck', 'town-cove-deck'):
        assert zid in zones, zid
    # Named walking surfaces for the HUD (no more 'Garden lawn' on the promenade or in the Borgo).
    labels = {t['label'] for t in town['surfaces']}
    assert {'Lakeview promenade flagstone', 'Borgo piazza flagstones', 'Timber boardwalk', 'Cove sand and shingle'} <= labels
    assert all(t['base'] in {'hexpaver', 'cobble', 'stone', 'wood_deck', 'gravel', 'grass', 'interior'} and len(t['poly']) >= 3 for t in town['surfaces'])
    # Postcards and fast travel for each new place; every preset id resolves.
    presets = {p['id'] for p in spec['presets']}
    for pid in ('dream_thun_garden_golden', 'dream_kadamba_approach', 'dream_lotus_pond', 'dream_woodland_boardwalk', 'dream_cove_beach'):
        assert pid in presets and pid in town['presetIds']
    ft = {f['id'] for f in dream['fastTravel']}
    assert {'ft-thun-garden', 'ft-kadamba-grove', 'ft-birchwood', 'ft-cove'} <= ft
    # No domes, minarets or other such forms anywhere in the new places; family-friendly copy.
    text = json.dumps([thun, grove, wood, cove, market, town['surfaces']], ensure_ascii=False).lower()
    for word in ('dome', 'minaret', 'onion', 'cupola', 'crescent', 'mihrab', 'pointed arch', 'ogee', 'horseshoe', 'spire', 'finial'):
        assert word not in text, f'townscape spec mentions {word!r}'
    for word in BANNED_WORDS + ('bar ', 'liquor', 'pub '):
        assert not re.search(rf'\b{re.escape(word.strip())}\b', text), f'townscape copy mentions {word.strip()!r}'


def test_calm_multicultural_cast(dream):
    cast = dream['cast']
    assert 10 <= len(cast) <= 18, 'the city is deliberately low-population'
    heritages = {c['heritage'] for c in cast}
    assert {'indian', 'east_asian', 'american'} <= heritages
    assert any('swiss' in h or 'europe' in h for h in heritages)
    assert {'young_adult', 'middle_aged', 'senior_50s_60s'} <= {c['ageBand'] for c in cast}
    seniors_in_couples = [c for c in cast if c['ageBand'] == 'senior_50s_60s' and c.get('companion')]
    assert len(seniors_in_couples) >= 2, 'couples in their 50s-60s are part of the brief'
    ids = {c['id'] for c in cast}
    assert len(ids) == len(cast)
    for c in cast:
        assert c['name'] and c['activity'] and c['outfit']
        if c.get('companion'):
            assert c['companion'] in ids
        if c.get('route'):
            assert c['route'] in dream['routes'], f"{c['id']} walks an unknown route"
    activities = {c['activity'] for c in cast}
    assert {'stroll', 'cafe', 'gardening', 'temple_visit'} <= activities
    assert activities & {'evening_walk', 'lake_view', 'photography'}, 'someone should simply enjoy the lake views'


def test_peaceful_quest_book_and_progression(dream):
    quests = dream['quests']
    assert len(quests) >= 18
    assert len({q['id'] for q in quests}) == len(quests)
    kinds = {}
    for q in quests:
        kinds.setdefault(q['kind'], []).append(q)
        assert q['title'] and q['brief'] and q['chapter']
        assert q['reward']['stamps'] >= 1
    assert set(kinds) == {'delivery', 'photo', 'ritual', 'trial'}
    assert {q['item'] for q in kinds['delivery']} >= {'chai', 'flowers', 'books'}
    for q in kinds['delivery']:
        assert len(q['stops']) >= 2 and q['parSeconds'] > 60
    for q in kinds['photo']:
        assert len(q['spot']['pos']) >= 2 and len(q['lookAt']) >= 2
    assert {q['action'] for q in kinds['ritual']} >= {'bell', 'diya', 'sit', 'tour'}
    assert {q['mode'] for q in kinds['trial']} >= {'boat', 'scooter', 'tram', 'walk', 'bicycle', 'golfCart'}
    for q in kinds['trial']:
        assert len(q['checkpoints']) >= 3

    x0, y0, x1, y1 = WALK_BOUNDS

    def points(node):
        if isinstance(node, dict):
            if 'pos' in node and isinstance(node['pos'], list):
                yield node['pos']
            for v in node.values():
                yield from points(v)
        elif isinstance(node, list):
            if len(node) in (2, 3) and all(isinstance(n, (int, float)) for n in node):
                return
            for v in node:
                yield from points(v)

    for q in quests:
        for pos in points(q):
            assert x0 - 1 <= pos[0] <= x1 + 1 and y0 - 1 <= pos[1] <= y1 + 1, f"{q['id']} leaves the walkable city: {pos}"

    prog = dream['progression']
    stamps = [r['stamps'] for r in prog['ranks']]
    assert stamps == sorted(stamps) and stamps[0] == 0 and len(stamps) >= 4
    total = sum(q['reward']['stamps'] for q in quests)
    assert total >= stamps[-1], 'the top rank must be reachable'
    unlock_ids = {q['reward']['unlock'] for q in quests if q['reward'].get('unlock')}
    assert unlock_ids <= set(prog['unlocks']), 'every quest unlock needs a label'


def test_content_policy_is_family_friendly(dream):
    policy = dream['contentPolicy']
    assert policy['familyFriendly'] is True
    for flag in ('violence', 'crime', 'weapons', 'adultContent', 'gambling', 'substances'):
        assert policy[flag] is False
    text = json.dumps({k: dream[k] for k in ('quests', 'cast', 'atmospheres', 'progression', 'fastTravel', 'tagline')}, ensure_ascii=False).lower()
    # The guide states the policy itself ("zero violence ..."), so those sentences are not player-facing quest copy.
    guide = (CITY_DIR / 'DESIGN_GUIDE.md').read_text(encoding='utf-8').lower().splitlines()
    text += '\n'.join(line for line in guide if 'family-friendly' not in line)
    for word in BANNED_WORDS:
        assert not re.search(rf'\b{re.escape(word.strip())}', text), f'Content policy: found {word.strip()!r} in player-facing copy'
    vehicles = dream['vehicles']
    assert vehicles['policy']['electricOrHuman'] and vehicles['policy']['pedestrianPriority'] and vehicles['policy']['noCollisionsWithResidents']
    assert vehicles['policy']['maxSpeedKmh'] <= 45


def test_atmospheres_cinema_and_vehicles(spec, dream):
    labels = ' | '.join(a['label'] for a in dream['atmospheres']).lower()
    for needle in ('swiss clear', 'monsoon', 'glacier', 'christmas', 'diwali', 'aurora', 'story'):
        assert needle in labels, f'Atmosphere preset missing: {needle}'
    for a in dream['atmospheres']:
        assert 5.0 <= a['hour'] <= 24.0

    cinema = dream['cinema']
    preset_ids = {p['id'] for p in spec['presets']}
    assert len(cinema['postcardIds']) >= 12 and set(cinema['postcardIds']) <= preset_ids
    assert {r['kind'] for r in cinema['rails']} >= {'dolly', 'orbit', 'rail'}
    for r in cinema['rails']:
        assert r['duration'] >= 10 and r['label']
    assert [3840, 2160] in cinema['export']['resolutions']
    assert {24, 30, 60} <= set(cinema['export']['fps'])

    vehicles = dream['vehicles']
    assert vehicles['bicycle']['key'] == 'J' and vehicles['golfCart']['key'] == 'U'
    assert vehicles['golfCart']['seats'] == 4
    for kind in ('bicycle', 'golfCart'):
        assert len(vehicles[kind]['spawn']) == 3 and len(vehicles[kind]['extraSpawns']) >= 1
    assert 'activa' in spec and 'boats' in spec  # scooter and boat come from the base city; the tram is built by the engine

    homes = dream['homes']
    assert len(homes) == len(spec['villas']) + 1
    assert sum(1 for h in homes if h.get('isNew')) >= 5
    assert len(dream['fastTravel']) >= 8


def test_specifications_document(dream):
    doc = json.loads((CITY_DIR / 'specifications.json').read_text(encoding='utf-8'))
    assert doc['title'] == TITLE
    assert doc['uiDrawers'] == ['Play & Explore', 'Atmosphere & Modes', 'City & Homes', 'Cinema & Animation Studio']
    budgets = doc['performanceBudgets']
    assert budgets == {'coldFirstFrameSeconds': 4.0, 'targetFps': 60, 'p95FrameMs': 16.7, 'drawCalls': 300, 'peakGlVramMB': 512,
                       'midRideShaderCompiles': 0, 'consoleErrors': 0}
    keys = doc['interactiveControls']
    for key in ('V', 'G', 'J', 'U', 'B', 'T', 'E', 'M', 'O', 'Z'):
        assert key in keys
    assert len(doc['newBungalows']) == len(NEW_DESIGNS)
    assert len(doc['quests']) == len(dream['quests'])


def test_preview_inlines_the_current_viewer_bundle():
    preview = (CITY_DIR / 'preview.html').read_text(encoding='utf-8')
    bundle = (ROOT / 'web/viewer.js').read_text(encoding='utf-8')
    assert 'v.setSceneAsync(scene' in preview
    assert '[dream-city]' in bundle, 'web/viewer.js must be rebuilt with the Dream Lake City extension'
    # The pipeline inlines the bundle verbatim apart from escaping closing script tags.
    assert bundle.replace('</script', '<\\/script') in preview, 'preview.html must inline the committed web/viewer.js'


def test_catalog_registration_is_append_only():
    items = json.loads(CATALOG_PATH.read_text(encoding='utf-8'))
    ids = [s['id'] for s in items]
    assert ids.count(SLUG) == 1
    assert ids.index('bungalow-lake-city') + 1 == ids.index(SLUG), 'prior entries keep their exact order'
    entry = next(s for s in items if s['id'] == SLUG)
    assert entry['title'] == TITLE
    assert entry['directory'] == f'gallery/{SLUG}'
    assert entry['basedOnSample'] == 'bungalow-lake-city'
    assert entry['hasSpecifications'] is True
    building = json.loads((CITY_DIR / 'building.json').read_text(encoding='utf-8'))
    assert entry['planHash'] == building['planHash']
    assert (GALLERY / 'thumbnails' / f'{SLUG}.png').is_file()


def test_himshikhar_cricket_ground(spec, dream):
    from shapely.geometry import LineString, Polygon

    from floorforge.dream_stadium import PITCH_LEN, PITCH_W, STADIUM_ID, stadium_footprint

    st = dream['stadium']
    assert st['id'] == STADIUM_ID and st['name'] == 'Himshikhar Cricket Ground'
    # A real, open oval: rope ellipse 128 x 96 m (inside the requested 100 x 90 floor), level, fenced, banked.
    b = st['boundary']
    assert 2 * b['rx'] >= 100 and 2 * b['ry'] >= 90 and b['rx'] >= b['ry']
    assert 2 * b['rx'] <= 150 and 2 * b['ry'] <= 140
    assert b['fenceOffset'] > 2.0 and b['bermWidth'] >= 6.0 and len(b['gates']) >= 4
    # Laws of Cricket: 22 yards between the stump lines, a 10 ft wide pitch, 28 in stumps, a square of several strips.
    p = st['pitch']
    assert p['length'] == PITCH_LEN == 20.12 and p['width'] == PITCH_W == 3.05
    assert abs(p['popping'] - 1.22) < 1e-6 and abs(p['stumpH'] - 0.711) < 1e-6 and 5 <= p['strips'] <= 7
    assert abs(st['innerCircle']['radius'] - 27.43) < 0.01
    assert len(st['sightScreens']) == 2 and len(st['masts']) == 4 and len(st['stands']) >= 4
    assert st['pavilion']['verandahDepth'] >= 2.5 and st['pavilion']['gable']['clock'] is True
    assert st['scoreboard'] and st['nets']['lanes'] >= 2 and st['shed'] and st['roller'] and st['covers']
    # No game, players, spectators or umpires: the ground is shown empty.
    assert st['cast'] == []
    assert all('stadium' not in json.dumps(c).lower() and 'cricket' not in json.dumps(c).lower() for c in dream['cast'])
    assert all('stadium' not in r and 'cricket' not in r for r in dream['routes'])
    # Gables, pitched roofs and straight lintels only; family-friendly copy.
    assert st['style']['domes'] is False and st['style']['arches'] is False
    text = json.dumps({k: v for k, v in st.items() if k != 'style'}, ensure_ascii=False).lower()
    for word in ('dome', 'minaret', 'onion', 'cupola', 'crescent', 'mihrab', 'arch', 'ogee', 'horseshoe', 'spire', 'niche'):
        assert word not in text, f'stadium spec mentions {word!r}'
    for word in ('alcohol', 'beer', 'wine', 'whisky', 'cocktail', 'liquor', 'bar', 'pub', 'casino', 'bet', 'smok', 'cigar'):
        assert not re.search(rf'\b{word}', text), f'stadium copy mentions {word!r}'
    # Inside the walkable city, with HUD surfaces, postcards and one fast-travel stop.
    x0, y0, x1, y1 = WALK_BOUNDS
    fp = stadium_footprint(st)
    fx0, fy0, fx1, fy1 = fp.bounds
    assert x0 < fx0 and fx1 < x1 and y0 < fy0 and fy1 < y1
    labels = {s['label'] for s in st['surfaces']}
    assert {'Cricket outfield turf', 'Pitch square', 'Rolled cricket pitch', 'Grass embankment', 'Pavilion verandah'} <= labels
    presets = {q['id'] for q in spec['presets']}
    assert len(st['presetIds']) >= 4 and set(st['presetIds']) <= presets
    ft = [f for f in dream['fastTravel'] if f['id'] == 'ft-stadium']
    assert len(ft) == 1 and fp.buffer(6.0).contains(Polygon([(ft[0]['pos'][0] + dx, ft[0]['pos'][1] + dy) for dx, dy in ((-.1, -.1), (.1, -.1), (.1, .1), (-.1, .1))]))
    # Its own dream-only terrain pads / clear zone / snow-free zone, and it disturbs nothing else.
    assert any(z['id'] == 'stadium' for z in spec['clearZones']) and any(z['id'] == 'stadium' for z in spec['snowFreeZones'])
    assert {'pad-stadium-north', 'pad-stadium-south'} <= {pd.get('id') for pd in spec['terrainPads']}
    for z in spec['clearZones']:
        if z['id'] == 'stadium':
            continue
        c, s = math.cos(z.get('yaw', 0.0)), math.sin(z.get('yaw', 0.0))
        zp = Polygon([(z['cx'] + u * c - v * s, z['cy'] + u * s + v * c) for u, v in ((-z['hx'], -z['hy']), (z['hx'], -z['hy']), (z['hx'], z['hy']), (-z['hx'], z['hy']))])
        assert not fp.intersects(zp), f"stadium overlaps clear zone {z['id']}"
    for v in spec['villas']:
        assert math.dist(v['center'], st['center']) > 120 or not fp.buffer(2.0).contains(Polygon([(v['center'][0], v['center'][1]), (v['center'][0] + .1, v['center'][1]), (v['center'][0], v['center'][1] + .1)])), v['id']
        assert v['center'][1] < fy0 - 5.0, f"{v['id']} sits north of the stadium's south edge"
    for path in spec['paths']:
        if len(path['points']) >= 2:
            assert not fp.intersects(LineString(path['points']).buffer(path.get('width', 2.0) / 2)), f"stadium crosses path {path['id']}"
    track = LineString(spec['districts']['sakuraTram']['trackPoints'])
    assert fp.distance(track) > 2.5, 'the ground keeps clear of the Sakura tramway'


def test_dream_snow_range_is_guarded():
    """The snow-white range and far cricket-field paint only compile for Dream; the base range keeps its program."""
    terrain = (ROOT / 'web/viewer/src/lake-city/terrain.js').read_text()
    assert "const dreamMtn = Boolean(spec.dream?.enabled);" in terrain
    assert "dreamMtn ? 'vlc-dream-range-1' : 'vlc-mtn-alpine-v5'" in terrain
    # The carved range (geometry, bake, shader, standing firs) is built for Dream alone.
    assert 'if (dreamMtn) { shadeRange(shader, mtnUniforms); return; }' in terrain
    assert 'const rangeBake = dreamMtn ? new RangeBake(mGeo) : null;' in terrain
    assert 'const rangeFirs = dreamMtn ? new RangeFirs(mtnUniforms) : null;' in terrain
    assert 'const ringSegA = dreamMtn ? RANGE.segA : 276, ringSegR = dreamMtn ? RANGE.segR : 72;' in terrain
    assert 'dream-cricket-far' in terrain
    atmos = (ROOT / 'web/viewer/src/lake-city/atmosphere.js').read_text()
    assert "const dreamMist = Boolean(spec.dream?.enabled);" in atmos
    stadium = (ROOT / 'web/viewer/src/dream-city/stadium.js').read_text().lower()
    for word in ('dome', 'minaret', 'crescent', 'ogee', 'horseshoe', 'beer', 'wine', 'whisky'):
        assert word not in stadium, word


def test_gokul_nand_bhavan_village(spec, dream):
    """Gokul: Bal Krishna's childhood village with Nand Bhavan, inside the walkable city, clear of everything else."""
    from shapely.geometry import LineString, Point, Polygon

    from floorforge.dream_gokul import GOKUL_ID, gokul_footprint

    gk = dream['gokul']
    assert gk['id'] == GOKUL_ID and gk['name'] == 'Gokul · Nand Bhavan'
    h = gk['house']
    # A courtyard house: rooms round an open aangan, a verandah, walls thick enough for mud, generous doors/ceilings.
    kinds = {r['kind'] for r in h['rooms']}
    assert {'kitchen', 'churn', 'child', 'baithak', 'puja', 'grain', 'fodder', 'deodhi'} <= kinds
    assert h['roomH'] >= 2.6 and all(w['t'] >= 0.3 for w in h['walls'])
    for w in h['walls']:
        for o in w['openings']:
            if o['kind'] in ('door', 'gate', 'passage'):
                assert o['w'] >= 0.95 and o['head'] >= 2.05, (o, w['a'])
    c = h['courtyard']
    assert {'tulsi', 'ukhal', 'kadamba', 'swing', 'arjuna'} <= set(c) and len(c['arjuna']) == 2
    assert {'chulha', 'churn', 'cradle', 'bed', 'gaddi', 'puja', 'kothis', 'loft'} <= set(h['props'])
    assert len(gk['gaushala']['cows']) >= 4 and any(cw['pose'].startswith('calf') for cw in gk['gaushala']['cows'])
    assert 5 <= len(gk['huts']) <= 7 and gk['well'] and gk['banyan'] and gk['pond']['lotus'] > 0 and gk['ghat']['boat']
    # Story anchors for the cast engineer.
    assert {'courtyard', 'churn', 'cradle', 'swing', 'ukhal', 'gaushala', 'lane', 'ghat', 'banyan'} <= set(gk['anchors'])
    # Design rule: post-and-lintel village architecture, nothing else; vegetarian and family-friendly copy.
    for st in (gk['style'], h['style']):
        assert st['domes'] is False and st['arches'] is False
    def strip(o):
        if isinstance(o, dict):
            return {k: strip(v) for k, v in o.items() if k != 'style'}
        if isinstance(o, list):
            return [strip(v) for v in o]
        return o
    text = json.dumps(strip(gk), ensure_ascii=False).lower()
    for word in ('dome', 'minaret', 'onion', 'cupola', 'crescent', 'mihrab', 'arch', 'ogee', 'horseshoe', 'spire', 'niche', 'star'):
        assert not re.search(rf'\b{word}', text), f'gokul spec mentions {word!r}'
    for word in ('alcohol', 'beer', 'wine', 'whisky', 'cocktail', 'liquor', 'bar', 'pub', 'casino', 'bet', 'smok', 'cigar', 'tobacco', 'hookah', 'meat', 'fish'):
        assert not re.search(rf'\b{word}', text), f'gokul copy mentions {word!r}'
    for f in sorted((ROOT / 'web/viewer/src/dream-city').glob('gokul*.js')):
        src = f.read_text().lower()
        for word in ('dome', 'minaret', 'crescent', 'ogee', 'horseshoe', 'mihrab', 'arch', 'tobacco', 'hookah', 'cigar', 'beer', 'wine', 'liquor'):
            assert not re.search(rf'\b{word}(e?s|ed|way)?\b', src), (f.name, word)
    # Inside the walkable city; its own pads, clear and snow-free zones; overlaps no other clear zone, villa or path.
    x0, y0, x1, y1 = WALK_BOUNDS
    fp = gokul_footprint(gk)
    fx0, fy0, fx1, fy1 = fp.bounds
    assert x0 < fx0 and fx1 < x1 and y0 < fy0 and fy1 < y1
    assert any(z['id'] == 'gokul' for z in spec['clearZones']) and any(z['id'] == 'gokul' for z in spec['snowFreeZones'])
    assert {'pad-gokul', 'pad-gokul-pond', 'pad-gokul-ghat'} <= {pd.get('id') for pd in spec['terrainPads']}
    for z in spec['clearZones']:
        if z['id'].startswith('gokul'):
            continue
        cz, sz = math.cos(z.get('yaw', 0.0)), math.sin(z.get('yaw', 0.0))
        zp = Polygon([(z['cx'] + u * cz - v * sz, z['cy'] + u * sz + v * cz) for u, v in ((-z['hx'], -z['hy']), (z['hx'], -z['hy']), (z['hx'], z['hy']), (-z['hx'], z['hy']))])
        assert not fp.intersects(zp), f"gokul overlaps clear zone {z['id']}"
    for v in spec['villas']:
        assert not fp.buffer(4.0).contains(Point(v['center'])), v['id']
    for path in spec['paths']:
        if len(path['points']) >= 2:
            assert not fp.intersects(LineString(path['points']).buffer(path.get('width', 2.0) / 2)), f"gokul crosses path {path['id']}"
    # The ghat reaches real lake water; the village floor is above it.
    assert gk['ghat']['waterZ'] == spec['lake']['waterZ'] and gk['z'] > gk['ghat']['waterZ'] + 0.8
    # Presets (lane, courtyard, churning room, cradle room, gaushala, ghat, aerial) and one fast-travel stop.
    presets = {q['id']: q for q in spec['presets']}
    want = {'dream_gokul_lane', 'dream_gokul_courtyard', 'dream_gokul_churning', 'dream_gokul_cradle', 'dream_gokul_gaushala', 'dream_gokul_ghat', 'dream_gokul_aerial'}
    assert want <= set(presets) and set(gk['presetIds']) == want
    ft = [f for f in dream['fastTravel'] if f['id'] == 'ft-gokul']
    assert len(ft) == 1 and fp.buffer(8.0).contains(Point(ft[0]['pos'][:2]))
    # Registered as a Dream world module; shared-file edits stay inside the dream-gokul guards.
    index = (ROOT / 'web/viewer/src/dream-city/index.js').read_text()
    assert "import { buildGokul } from './gokul.js';" in index and "this._add('gokul', buildGokul, this.group);" in index
    terrain = (ROOT / 'web/viewer/src/lake-city/terrain.js').read_text()
    assert '// >>> dream-gokul' in terrain and "spec.dream.gokul?.surfaces" in terrain


def test_villa_azure_walkin_looks_into_the_furnished_room(scene):
    from floorforge.dream_lake_city_layout import build_dream_lake_city_spec
    from floorforge.lake_city_layout import build_lake_city_spec
    pick = lambda spec: next(p for p in spec['presets'] if p['id'] == 'villa_azure_walkin')
    designs = scene['lakeCityWorld']['showcaseVillas']['villas']
    here, shared = pick(build_dream_lake_city_spec(designs)), pick(build_lake_city_spec())
    assert here['target'][1] < here['eye'][1], 'away from the front door'
    assert shared['eye'] == [45.8, -146.0, 1.68] and shared['target'] == [45.0, -123.0, 1.40], 'Bungalow Lake City keeps its own view'
