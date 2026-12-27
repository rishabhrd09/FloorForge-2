"""Automated validation for Gokul · Vrindavan & Kansa Mahal (`examples/gallery/gokul-vrindavan-dwarka`).

Verifies:
- Export integrity: every required file, manifest SHA-256, deterministic zip, GLB re-import, valid masterplan SVG.
- Isolation: the world is opt-in through `lakeCityWorld.krishnaWorld`; it carries no Dream data, no other sample carries it,
  and the shared lake-city assets are byte-identical copies.
- The four realms: Shapely layout invariants, the 84 pillars, walk-in village, the garden of falls, the fortress and what
  lies beneath it (stair, gallery, cistern, passage, river gate as one continuous descent over a cut-away in the land).
- The experience: avatars on by default, eleven keyed fast-travel stops, eight atmospheres, a tour of all four realms.
- Tone: devotional and family-friendly words throughout. Append-only `catalog.json` registration.
"""
from __future__ import annotations

import hashlib
import io
import json
import math
import re
import subprocess
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

import pytest
from shapely.geometry import LineString, Point, Polygon, box

from floorforge.krishna_world_layout import SLUG, TITLE, build_krishna_world_spec, validate_krishna_world_spec

ROOT = Path(__file__).resolve().parents[1]
GALLERY = ROOT / 'examples/gallery'
SAMPLE = GALLERY / SLUG
BASE_DIR = GALLERY / 'bungalow-lake-city'
CATALOG_PATH = GALLERY / 'catalog.json'
LFS_MAGIC = b'version https://git-lfs.github.com/spec/v1'
# The catalog as it stood before this sample was added: every entry keeps its place.
PRIOR_IDS_TAIL = ('bungalow-lake-city', 'dream-lake-city')
PRIOR_COUNT = 27

BANNED_WORDS = (
    'weapon', 'gun', 'sword', 'shoot', 'kill', 'slay', 'fight', 'attack', 'battle', 'steal', 'stole', 'theft', 'thief', 'chase', 'explosion', 'blood',
    'gore', 'torture', 'execut', 'alcohol', 'beer', 'wine', 'whisky', 'liquor', 'drunk', 'gambl', 'drug', 'smok', 'cigar', 'tobacco', 'hookah',
    'sexy', 'violence', 'violent', 'enemy', 'enemies', 'destroy', 'murder', 'death', 'dead',
)


def _is_lfs_pointer(path: Path) -> bool:
    with path.open('rb') as fh:
        return fh.read(len(LFS_MAGIC)) == LFS_MAGIC


def _sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


@pytest.fixture(scope='module')
def scene() -> dict:
    return json.loads((SAMPLE / 'scene.json').read_text(encoding='utf-8'))


@pytest.fixture(scope='module')
def spec(scene) -> dict:
    return scene['lakeCityWorld']


@pytest.fixture(scope='module')
def world(spec) -> dict:
    return spec['krishnaWorld']


def test_required_export_files_and_manifest_sha256(scene):
    required = [
        'project.floorforge.json', 'intent.json', 'building.json', 'scene.json', 'report.json', 'review.json', 'sheets.json', 'sheets/M-001.svg',
        'drawings.pdf', 'model.glb', 'floorplans.dxf', 'model.ifc', 'export-checks.json', 'preview.html', 'REVIEW_BEFORE_USE.txt',
        'specifications.json', 'DESIGN_GUIDE.md', 'manifest.json', 'FloorForge-export.zip',
    ]
    for rel in required:
        p = SAMPLE / rel
        assert p.is_file() and p.stat().st_size > 0, f'Missing or empty export file: {rel}'
    assert (GALLERY / 'briefs' / f'{SLUG}.json').is_file()
    manifest = json.loads((SAMPLE / 'manifest.json').read_text(encoding='utf-8'))
    assert manifest['checks']['glb']['status'] == 'trimesh_reimport_pass'
    assert manifest['checks']['krishna_world']['ok'] is True
    for rel, expected in manifest['files'].items():
        p = SAMPLE / rel
        assert p.is_file(), f'Manifest lists a missing file: {rel}'
        if not _is_lfs_pointer(p):
            assert _sha(p) == expected, f'Manifest checksum mismatch for {rel}'
    if not _is_lfs_pointer(SAMPLE / 'FloorForge-export.zip'):
        with zipfile.ZipFile(SAMPLE / 'FloorForge-export.zip') as zf:
            assert {'manifest.json', 'sheets/M-001.svg', 'model.glb', 'scene.json', 'preview.html'} <= set(zf.namelist())
    if not _is_lfs_pointer(SAMPLE / 'model.glb'):
        import trimesh

        model = trimesh.load(io.BytesIO((SAMPLE / 'model.glb').read_bytes()), file_type='glb', force='scene')
        assert len(model.graph.nodes_geometry) == len(scene['nodes'])


def test_masterplan_sheet_names_the_four_realms():
    svg = (SAMPLE / 'sheets/M-001.svg').read_text(encoding='utf-8')
    assert ET.fromstring(svg).tag.endswith('svg')
    for needle in ('gokul', 'vrindavan', 'kansa', 'dwarka', 'yamuna'):
        assert needle in svg.lower(), f'Masterplan must label {needle!r}'


def test_world_is_opt_in_and_isolated(spec):
    assert spec['enabled'] is True and spec['slug'] == SLUG and spec['title'] == TITLE
    assert spec['krishnaWorld']['enabled'] is True
    assert '"dream":' not in (SAMPLE / 'scene.json').read_text(encoding='utf-8')
    for item in json.loads(CATALOG_PATH.read_text(encoding='utf-8')):
        other = GALLERY / item['id'] / 'scene.json'
        if item['id'] != SLUG and other.is_file():
            assert '"krishnaWorld":' not in other.read_text(encoding='utf-8'), f"{item['id']} must not opt into Krishna's World"
    controller = (ROOT / 'web/viewer/src/lake-city/index.js').read_text(encoding='utf-8')
    assert 'spec.dream?.enabled ? new DreamCity(this, viewer, spec) : null' in controller
    assert 'new KrishnaWorld(this, viewer, spec)' in controller and 'krishnaWorld?.enabled' in controller


def test_committed_spec_is_what_the_planner_builds(spec):
    built = json.loads(json.dumps(build_krishna_world_spec()))
    check = validate_krishna_world_spec(built)
    assert check['ok'] is True, check['errors']
    assert built['krishnaWorld'] == spec['krishnaWorld'], 'rebuild with scripts/build_gokul_vrindavan_dwarka.py'


def test_shared_assets_are_byte_identical_copies():
    copied = 0
    for sub in ('audio', 'sky', 'terrain', 'textures'):
        for src in sorted((BASE_DIR / 'assets' / sub).rglob('*')):
            dst = SAMPLE / 'assets' / src.relative_to(BASE_DIR / 'assets')
            if src.is_file() and dst.exists():
                assert _sha(dst) == _sha(src), f'Shared asset differs: {dst.relative_to(SAMPLE)}'
                copied += 1
    assert copied >= 40


def test_land_is_a_green_valley_with_a_western_sea(spec, world):
    land = world['land']
    assert not spec.get('snowCapped') and 'snow' not in json.dumps(land).lower()
    river = [p for p in spec['lake']['polygon']]
    assert min(x for x, _ in river) < -400, 'the water must open to the sea in the west'
    assert 20 < land['hills']['height'] < 140 and land['hills']['openWest'] is True, 'forested hills that leave the sea open, not alpine peaks'
    assert any(r['id'] == 'govardhan' and r['height'] < 60 for r in land['ridges']), 'the green ridge that feeds the falls'
    assert len(world['talabs']) >= 3
    water = Polygon(spec['lake']['polygon'])
    for f in world['fastTravel']:
        if f['realm'] != 'mathura':
            assert not water.contains(Point(f['pos'])), f"{f['id']} stands in the river"


def test_gokul_nand_bhavan_and_village(world):
    assert len(world['khamba']['columns']) == 84, 'Chaurasi Khamba has eighty-four pillars'
    homes = world['gokul']['homes'] if 'homes' in world['gokul'] else world['gokul']['huts']
    assert 10 <= len(homes) <= 12
    for pid in ('bal-krishna', 'balram', 'yashoda', 'nand-baba'):
        assert any(p['id'] == pid for p in world['living']['people']), pid


def test_kansa_mahal_and_the_descent_beneath_it(world):
    m = world['mathura']
    ox, oy = m['center']
    d, st, t = m['dungeon'], m['stair'], m['tunnel']
    assert m['z'] == pytest.approx(0.5) and d['floorZ'] == pytest.approx(-5.5) and t['floorZ'] == pytest.approx(-5.5)
    assert d['crownZ'] - d['floorZ'] > 3.2 and m['z'] - d['crownZ'] > 1.2, 'headroom below, and a real thickness of stone above'
    # the stair is one a visitor can climb: under 27 degrees
    run = abs(st['botV'] - st['topV'])
    assert math.degrees(math.atan2(m['z'] - d['floorZ'], run)) < 27
    assert st['width'] >= 4, 'broad processional stairs'
    # stair -> vestibule -> gallery -> cistern -> passage: each room opens into the next
    rooms = [box(*st['rect']), box(*d['vestibule']), box(*d['gallery']), box(*d['cistern']), box(t['u'] - t['width'] / 2, t['v0'], t['u'] + t['width'] / 2, t['gateV'])]
    for a, b in zip(rooms, rooms[1:]):
        assert a.buffer(0.6).intersects(b), 'the underground route is broken'
    # the land is cut away under all of it, and outside the holes the passage is deep under the bank
    holes = [box(*h['rect']) for h in world['land']['holes']]
    for r in rooms[:4]:
        x0, y0, x1, y1 = r.bounds
        assert any(h.contains(box(ox + x0, oy + y0, ox + x1, oy + y1)) for h in holes), 'terrain would show inside the halls'
    # it comes out at the river, on the Gokul side
    assert oy + t['gateV'] > oy + m['half'][1] and t['exitZ'] > -1.35
    assert d['cells'] >= 8
    b = m['bridge']
    assert b['y0'] > b['y1'] and LineString([(b['x'], b['y0']), (b['x'], b['y1'])]).length > 40


def test_nothing_stands_in_dwarkas_fountains(world):
    d = world['dwarka']
    cx, cy = d['center']
    solid = {f'pavilion {i}': box(x - 3.1, y - 3.1, x + 3.1, y + 3.1) for i, (x, y) in enumerate(d['pavilions'])}
    solid |= {f'lamp tower {i}': box(x - 1.13, y - 1.13, x + 1.13, y + 1.13) for i, (x, y) in enumerate(d['stambhas'])}
    solid |= {f'planter {i}': box(x - hx - 0.12, y - hy - 0.12, x + hx + 0.12, y + hy + 0.12) for i, (x, y, hx, hy) in enumerate(d['planters'])}
    solid |= {f'palm {i}': Point(p).buffer(1.16) for i, p in enumerate(d['palms'])}
    solid |= {'temple platform': box(cx - 16.42, cy - 11.92, cx + 16.42, cy + 11.92), 'temple stair': box(cx - 22.9, cy - 4.1, cx - 15.9, cy + 4.1)}
    assert len(d['fountains']) == 2
    for f in d['fountains']:
        basin = Point(f).buffer(3.06)  # the kerb's outer edge (dwarka.js, R 2.7)
        for name, shape in solid.items():
            assert basin.distance(shape) >= 1.0, f'{name} leaves no way round the fountain at {f}'


def test_living_cast_is_on_by_default_and_rooted_in_every_realm(world):
    living = world['living']
    assert living['defaultVisible'] is True
    figs = {p['fig'] for p in living['people']}
    for fig in ('bal-krishna', 'balram', 'yashoda', 'nand-baba', 'radha', 'kishor-krishna'):
        assert any(fig in f for f in figs), f'{fig} is missing'
    acts = {p['act'] for p in living['people']}
    assert {'makhan', 'churn', 'flute'} <= acts
    assert len(living['people']) >= 36
    animals = sum(len(h.get('animals', h.get('members', []))) for h in living['herds'])
    birds = sum(len(f.get('birds', f.get('members', []))) for f in living['flocks'])
    assert animals >= 24 and birds >= 20
    for p in living['people']:
        points = [p['at']] if 'at' in p else p.get('route') or []
        assert (points or 'ride' in p) and all(math.isfinite(v) for q in points for v in q), p['id']


def test_one_radha_one_gopi_and_a_calm_courtyard(world):
    living = world['living']
    people = {p['id']: p for p in living['people']}
    assert len(people) == len(living['people']), 'an id is used twice'
    figs = [p['fig'] for p in living['people']]
    assert figs.count('radha') == 1 and figs.count('yashoda') == 1
    assert [f for f in figs if 'gopi' in f] == ['gopi-lalita'], 'one gopi only'
    assert [i for i in people if 'gopi' in i] == ['gopi-lalita']
    assert not any(f.startswith('dwarka-rani') for f in figs)
    assert (people['bal-krishna']['act'], people['balram']['act'], people['gwal-sudama']['act'], people['yashoda']['act']) == ('makhan', 'makhan', 'satsang', 'churn')
    kx, ky = people['bal-krishna']['at'][:2]
    near = [p for p in living['people'] if 'at' in p and math.hypot(p['at'][0] - kx, p['at'][1] - ky) < 6.0]
    assert len(near) >= 4
    assert not {p['act'] for p in near} & {'clap', 'hop', 'wave', 'splash'}, 'nobody bounces or claps beside Bal Krishna'
    aangan = living['aangan']
    assert aangan['churn']['by'] == 'yashoda'
    handi = aangan['handi']['at']
    for who in ('bal-krishna', 'balram'):
        assert 0.25 < math.hypot(people[who]['at'][0] - handi[0], people[who]['at'][1] - handi[1]) < 0.8, f'{who} cannot reach the handi'


def test_golden_hour_light_and_the_two_new_controls(scene, world):
    light = scene['presentation']['lighting']
    assert {'day', 'golden', 'dusk', 'clock'} <= set(light)
    hours = {a['id']: a['hour'] for a in world['atmospheres']}
    assert 10.0 <= hours['gokul-morning'] <= 11.5, 'the morning sun has to reach the courtyard mat'
    assert 16.5 <= hours['gyan-afternoon'] <= 18.0
    ui = (ROOT / 'web/viewer/src/krishna-world/ui.js').read_text(encoding='utf-8')
    keys = (ROOT / 'web/viewer/src/krishna-world/index.js').read_text(encoding='utf-8')
    for text in ("'Full Screen'", "'Time & Light'", "'Golden Hour'", 'toggleFullscreen', "'data-braj': 'fullscreen'", "'data-braj': 'time'"):
        assert text in ui, text
    assert "k === 'f') this.modules.ui?.toggleFullscreen" in keys and "k === 'l') this.modules.ui?.toggleDrawer?.('mood')" in keys
    lake = (ROOT / 'web/viewer/src/lake-city/index.js').read_text(encoding='utf-8')
    assert lake.count("'Full Screen [F]'") == 2


def test_radha_and_krishna_under_the_arch_in_their_own_light(spec, world):
    # the bansuri scene: the two together on one lotus stone beside the water, Radha at Krishna's left hand, each looking at the other
    gyan, people = world['gyan'], {p['id']: p for p in world['living']['people']}
    k, r, (dx, dy) = people['kishor-krishna'], people['radha'], gyan['dais']['pos']
    for p in (k, r):
        assert math.hypot(p['at'][0] - dx, p['at'][1] - dy) < gyan['dais']['r'] * gyan['k'] - 0.4, f"{p['id']} is not on the dais"
        assert p['z'] == k['z'] > gyan['z'] + 0.3
    fx, fy = k['face'][0] - k['at'][0], k['face'][1] - k['at'][1]
    assert fx * (r['at'][1] - k['at'][1]) - fy * (r['at'][0] - k['at'][0]) > 0, 'Radha stands at his left'
    assert 0.7 < math.dist(k['at'], r['at']) < 1.3, 'near, with a decent space between them'
    for a, b in ((k, r), (r, k)):
        assert math.dist(a['aux']['watch'][0][:2], b['at']) < 0.05 and 1.4 < a['aux']['watch'][0][2] - b['z'] < 1.7
    assert (k['act'], r['act']) == ('flute', 'lotus')
    assert sum(1 for f in world['living']['flocks'] if f['id'] == 'krishna-gyan' for b in f['birds'] if b['kind'] == 'swan') == 2
    # golden hour and blue hour, the sun turned so that it lights them; only these two atmospheres carry a light of their own
    own = {a['id']: a for a in world['atmospheres'] if a.get('light')}
    assert set(own) == {'radha-krishna-godhuli', 'neel-sandhya'}
    assert own['radha-krishna-godhuli']['grade'] == 'golden' and own['neel-sandhya']['grade'] == 'dusk'
    assert all(180 <= a['light']['az'] <= 270 for a in own.values())
    cards = {p['id']: p.get('atmosphere') for p in spec['presets']}
    assert (cards['kw_krishna_gyan'], cards['kw_bansuri']) == ('radha-krishna-godhuli', 'neel-sandhya')
    assert [i for i, a in cards.items() if a] == ['kw_krishna_gyan', 'kw_bansuri']
    assert {f['id']: f.get('atmosphere') for f in world['fastTravel'] if f.get('atmosphere')} == {'ft-krishna-gyan': 'radha-krishna-godhuli'}


def test_experience_fast_travel_atmospheres_and_tour(spec, world):
    labels = {f['label'] for f in world['fastTravel']}
    for want in ('Gokul Gate', 'Nand Bhavan Makhan Courtyard', 'Village Talab', 'Krishna Gyan Waterfalls', 'Vrindavan Groves', 'Vrindavan Yamuna Ghat',
                 'Kansa Mahal Gate', 'Kansa Darbar Hall', 'Underground Karagar Dungeon', 'Secret River Tunnel', 'Dwarka Golden Ghat'):
        assert want in labels, want
    keys = [f['key'] for f in world['fastTravel'] if f.get('key')]
    assert len(keys) == len(set(keys)) == 11
    assert [a['id'] for a in world['atmospheres']] == ['brahma-muhurta', 'gokul-morning', 'gyan-afternoon', 'sandhya-aarti', 'sharad-purnima', 'monsoon-peacock', 'radha-krishna-godhuli', 'neel-sandhya']
    assert sum(1 for a in world['atmospheres'] if a['rain']) == 1
    assert {s['realm'] for s in world['tour']} == {r['id'] for r in world['realms']} == {'gokul', 'vrindavan', 'mathura', 'dwarka'}
    known = {a['id'] for a in world['atmospheres']}
    for s in world['tour']:
        assert s['caption'] and s['sub'] and s['atmosphere'] in known and 6 <= s['seconds'] <= 20
    assert len(spec['presets']) >= 14 and len({p['id'] for p in spec['presets']}) == len(spec['presets'])
    b = world['performanceBudgets']
    assert b['drawCallsMax'] <= 320 and b['gpuMemoryMbMax'] <= 512 and b['consoleErrors'] == 0


def test_words_are_devotional_and_family_friendly(world):
    policy = world['contentPolicy']
    assert policy['familyFriendly'] is True
    assert not any(policy[k] for k in ('violence', 'gore', 'weaponsCombat', 'substances', 'gambling'))
    texts = [world['title'], world['tagline'], (SAMPLE / 'DESIGN_GUIDE.md').read_text(encoding='utf-8')]
    texts += [s[k] for s in world['tour'] for k in ('caption', 'sub')] + [f['label'] for f in world['fastTravel']]
    texts += [a[k] for a in world['atmospheres'] for k in ('label', 'line')]
    texts += [str(p.get(k, '')) for p in world['living']['people'] for k in ('label', 'says', 'name')]
    # words on screen that live in the viewer's own source
    src = '\n'.join(p.read_text(encoding='utf-8') for p in sorted((ROOT / 'web/viewer/src/krishna-world').glob('*.js')))
    texts += re.findall(r"say: '([^']+)'", src)
    for text in texts:
        low = re.sub(r'`[^`]*`', ' ', text.lower())
        # the guide states the policy itself ("no violence, ...")
        low = re.sub(r'\b(no|zero|without|never)\b[^.\n]*', ' ', low)
        for word in BANNED_WORDS:
            assert not re.search(rf'\b{re.escape(word.strip())}', low), f'{word!r} in {text[:120]!r}'


def test_specifications_document(world):
    doc = json.loads((SAMPLE / 'specifications.json').read_text(encoding='utf-8'))
    text = json.dumps(doc, ensure_ascii=False).lower()
    for needle in ('nand bhavan', 'krishna gyan', 'kansa mahal', 'dwarka', 'avatars'):
        assert needle in text, needle


def test_preview_inlines_the_current_viewer_bundle():
    preview = (SAMPLE / 'preview.html').read_text(encoding='utf-8')
    bundle = (ROOT / 'web/viewer.js').read_text(encoding='utf-8')
    assert bundle.replace('</script', '<\\/script') in preview, 'preview.html must inline the committed web/viewer.js'


def test_catalog_registration_is_strictly_append_only():
    items = json.loads(CATALOG_PATH.read_text(encoding='utf-8'))
    ids = [s['id'] for s in items]
    assert len(ids) == len(set(ids)) and ids.index(SLUG) == PRIOR_COUNT, 'the sample takes the first free place after every earlier one'
    assert tuple(ids[PRIOR_COUNT - 2:PRIOR_COUNT]) == PRIOR_IDS_TAIL
    # every earlier entry is untouched, compared with the catalog of the commit before this sample was registered
    log = subprocess.run(['git', 'log', '--format=%H', '--diff-filter=A', '--', f'examples/gallery/briefs/{SLUG}.json'], cwd=ROOT, capture_output=True, text=True)
    added = log.stdout.split()
    before = subprocess.run(['git', 'show', f'{added[-1]}^:examples/gallery/catalog.json' if added else 'HEAD:examples/gallery/catalog.json'], cwd=ROOT, capture_output=True, text=True)
    if before.returncode == 0:
        prior = json.loads(before.stdout)
        # Villa Tirumala Part 3 was redesigned afterwards: its plan, wording and style line may differ, nothing else.
        revised = {'villa-tirumala-part-3': {'planHash', 'description', 'style'}}
        fixed = lambda entries: [{k: v for k, v in e.items() if k not in revised.get(e['id'], ())} for e in entries]
        assert fixed(items[:len(prior)]) == fixed(prior), 'an earlier catalog entry changed'
    entry = items[PRIOR_COUNT]
    assert entry['title'] == TITLE and entry['directory'] == f'gallery/{SLUG}' and entry['hasSpecifications'] is True
    building = json.loads((SAMPLE / 'building.json').read_text(encoding='utf-8'))
    assert entry['planHash'] == building['planHash']
    assert (GALLERY / 'thumbnails' / f'{SLUG}.png').is_file()
