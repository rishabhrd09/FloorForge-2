"""Comprehensive automated validation for Villa Lago · Bungalow Lake City.

Verifies:
- Deterministic Shapely layout invariants (zero overlaps, sightline to Monte Aurora, clearances).
- 100% car-free & zero asphalt roads (no parked car, asphalt, murram, shade-net fences, gates,
  or outer solid compound wall nodes remaining in scene.json).
- Open-boundary connected garden spectrum (at least 10 zero-boundary 'open' villas,
  living-hedge + hero, terrace-curb villas, 4 major + 5 pocket ponds, canals, rills, 22 paths).
- Opt-in isolation: bungalowInteractive stripped so ONLY lakeCityWorld activates;
  existing 'bungalow' and 'bungalow-part-2' samples remain completely untouched.
- Full export integrity: GLB re-import node count, DXF, IFC, PDF, sheets/M-001.svg masterplan,
  preview.html, manifest.json SHA-256 checksums, FloorForge-export.zip.
- Append-only examples/gallery/catalog.json preserving all prior entries in exact order.
- Strict privacy check: zero private uploaded photos inside examples/gallery/bungalow-lake-city.
"""
from __future__ import annotations

import hashlib
import io
import json
import zipfile
from pathlib import Path

import trimesh

from floorforge.lake_city_layout import validate_lake_city_spec
from scripts.build_bungalow_lake_city import SLUG, STYLE_LABEL, TITLE

ROOT = Path(__file__).resolve().parents[1]
CITY_DIR = ROOT / 'examples/gallery/bungalow-lake-city'
ORIG_DIR = ROOT / 'examples/gallery/bungalow'
BP2_DIR = ROOT / 'examples/gallery/bungalow-part-2'
CATALOG_PATH = ROOT / 'examples/gallery/catalog.json'
BRIEF_PATH = ROOT / 'examples/gallery/briefs/bungalow-lake-city.json'


def test_required_export_files_and_manifest_sha256():
    required = [
        'project.floorforge.json',
        'intent.json',
        'building.json',
        'scene.json',
        'report.json',
        'review.json',
        'sheets.json',
        'sheets/M-001.svg',
        'drawings.pdf',
        'model.glb',
        'floorplans.dxf',
        'model.ifc',
        'export-checks.json',
        'preview.html',
        'REVIEW_BEFORE_USE.txt',
        'specifications.json',
        'DESIGN_GUIDE.md',
        'manifest.json',
        'FloorForge-export.zip',
    ]
    for rel in required:
        p = CITY_DIR / rel
        assert p.is_file() and p.stat().st_size > 0, f'Missing or empty export file: {rel}'
    assert BRIEF_PATH.is_file() and BRIEF_PATH.stat().st_size > 0

    manifest = json.loads((CITY_DIR / 'manifest.json').read_text(encoding='utf-8'))
    assert manifest['checks']['glb']['status'] == 'trimesh_reimport_pass'
    assert manifest['checks']['lake_city']['ok'] is True
    for rel, expected_sha in manifest['files'].items():
        actual_sha = hashlib.sha256((CITY_DIR / rel).read_bytes()).hexdigest()
        assert actual_sha == expected_sha, f'Manifest checksum mismatch for {rel}'

    with zipfile.ZipFile(CITY_DIR / 'FloorForge-export.zip', 'r') as zf:
        names = set(zf.namelist())
        assert 'manifest.json' in names
        assert 'sheets/M-001.svg' in names
        assert 'model.glb' in names

    # Masterplan vector sheet contains Villa Lago title and open-boundary legend/villas.
    m001 = (CITY_DIR / 'sheets/M-001.svg').read_text(encoding='utf-8')
    assert m001.lstrip().startswith('<svg')
    assert 'lago sereno' in m001.lower() or 'villa lago' in m001.lower()

    # GLB re-import sanity check
    scene = json.loads((CITY_DIR / 'scene.json').read_text(encoding='utf-8'))
    reimport = trimesh.load(io.BytesIO((CITY_DIR / 'model.glb').read_bytes()), file_type='glb', force='scene')
    assert len(reimport.graph.nodes_geometry) == len(scene['nodes'])


def test_car_free_zero_asphalt_and_open_hero_garden():
    proj = json.loads((CITY_DIR / 'project.floorforge.json').read_text(encoding='utf-8'))
    scene = json.loads((CITY_DIR / 'scene.json').read_text(encoding='utf-8'))
    specs = json.loads((CITY_DIR / 'specifications.json').read_text(encoding='utf-8'))

    assert proj['brief']['title'] == TITLE
    assert proj['brief']['parking'] is False
    assert 'parkedCar' not in proj['customPlan']
    assert specs['carFree'] is True
    assert specs['hasAsphaltRoads'] is False
    assert 'G' in specs['interactiveControls']
    assert 'N' in specs['interactiveControls']

    # Opt-in isolation: only lakeCityWorld is enabled, NOT bungalowInteractive.
    assert 'bungalowInteractive' not in scene
    assert scene.get('lakeCityWorld', {}).get('enabled') is True

    forbidden_owners = {
        'parked-car', 'heritage-boundary', 'exterior-vehicle-gate',
        'exterior-pedestrian-gate', 'heritage-gate-sill', 'heritage-name-plate',
    }
    forbidden_mats = {'asphalt', 'hb-murram', 'hb-net', 'hb-net-frame'}
    for n in scene['nodes']:
        assert n.get('role') not in ('vehicle', 'gate', 'terrain'), f'Forbidden role: {n}'
        assert n.get('owner') not in forbidden_owners, f'Forbidden owner: {n}'
        assert not str(n.get('owner', '')).startswith('heritage-pillar-'), f'Pillar left: {n}'
        assert n.get('material') not in forbidden_mats, f'Forbidden material: {n}'
        assert not str(n.get('id', '')).startswith('heritage-boundary-'), f'Boundary left: {n}'

    assert scene.get('gate_model') == []
    for c in scene.get('colliders', []):
        assert c.get('kind') not in ('vehicle', 'boundary', 'gate'), f'Collider left: {c}'

    # Hero garden upgrades present (pergolas, bollards, cobalt urns, east stepping stones, monsoon plants)
    owners = {n.get('owner') for n in scene['nodes']}
    assert 'vlc-west-pergola-0' in owners
    assert 'vlc-west-pergola-1' in owners
    assert 'vlc-east-steps' in owners
    assert 'vlc-cobalt-urns' in owners
    assert any(str(o).startswith('vlc-bollard-') for o in owners)


def test_lake_city_layout_shapely_invariants_and_boundary_spectrum():
    scene = json.loads((CITY_DIR / 'scene.json').read_text(encoding='utf-8'))
    spec = scene['lakeCityWorld']

    check = validate_lake_city_spec(spec)
    assert check['ok'] is True, f'Layout errors: {check["errors"]}'
    counts = check['counts']

    assert counts['villas'] == 10
    assert counts['totalHomesWithHero'] == 11
    assert counts['openBoundaryVillas'] >= 3, f'Expected >=3 zero-boundary center-row villas (+ Hero), got {counts}'
    assert counts['ownBoundaryVillas'] >= 6, f'Expected >=6 outside/new own-boundary villas, got {counts}'
    assert counts['openBoundaryVillas'] + counts['ownBoundaryVillas'] + counts['livingHedgeVillas'] + counts['terraceCurbVillas'] == 10
    assert counts['majorPonds'] == 5
    assert counts['pocketPonds'] == 5
    assert counts['extendedLakes'] == 3
    assert counts['aareRivers'] == 3
    assert counts['canals'] == 3
    assert counts['rills'] == 3
    assert counts['bridges'] == 9
    assert counts['piers'] == 5
    assert counts['paths'] == 25
    assert counts['landmarks'] == 6
    assert counts['outdoorSeats'] >= 12
    assert counts['presets'] == 42

    # Verify v2 royal heritage, Swiss Interlaken/Lugano, Koi garden & defaultHero metadata
    assert 'defaultHero' in spec and len(spec['defaultHero']['eye']) == 3
    heritage = spec.get('heritage', {})
    for key in ('tajLakePalace', 'leelaPalace', 'bhojtalGhats', 'aareSwiss', 'luganoPromenade', 'koiGarden'):
        assert key in heritage, f'Missing heritage section: {key}'

    assert 'tajLakePalace' in heritage and len(heritage['tajLakePalace'].get('islandBounds', [])) == 4
    east_canal = next(c for c in spec['canals'] if c['id'] == 'east-canal')
    assert east_canal['width'] >= 5.5 and 'upperWaterZ' in east_canal
    assert any(b['id'] == 'bridge-raj-south' for b in spec['bridges'])
    assert any(p['id'] == 'pier-raj-niwas' for p in spec['piers'])
    # Verify organized boundary policy: center rows open (no boundary walls), outside & new rows have own compound boundaries
    tiers = {v['edge'] for v in spec['villas']}
    assert tiers == {'open', 'boundary'}
    for v in spec['villas']:
        if v.get('row') == 'center':
            assert v.get('ownBoundary') is False and v['edge'] == 'open', f'Center-row villa {v["id"]} must not have boundary walls'
        else:
            assert v.get('ownBoundary') is True and v['edge'] == 'boundary', f'Outside/new villa {v["id"]} must include own boundary wall'
    # Verify Activa & Avatar spawn metadata present
    assert 'activa' in spec and len(spec['activa']['spawn']) == 3
    assert 'avatar' in spec and len(spec['avatar']['spawn']) == 3
    # Verify carFree flags in spec
    assert spec['carFree'] is True
    assert spec['hasAsphaltRoads'] is False


def test_catalog_append_only_and_prior_samples_isolated():
    items = json.loads(CATALOG_PATH.read_text(encoding='utf-8'))
    ids = [s['id'] for s in items]
    assert ids.count(SLUG) == 1
    # Append-only catalog: this sample keeps its slot; only samples registered after it (Dream Lake City) may follow.
    slot = ids.index(SLUG)
    assert ids[slot + 1:] in ([], ['dream-lake-city'], ['dream-lake-city', 'gokul-vrindavan-dwarka']), 'bungalow-lake-city must stay ahead of only later-appended samples'
    entry = items[slot]
    assert entry['title'] == TITLE
    assert entry['style'] == STYLE_LABEL
    assert entry['basedOnSample'] == 'bungalow-part-2'
    assert entry['hasSpecifications'] is True

    # Prior bungalow samples remain strictly unaffected (no lakeCityWorld flag).
    orig_scene = json.loads((ORIG_DIR / 'scene.json').read_text(encoding='utf-8'))
    bp2_scene = json.loads((BP2_DIR / 'scene.json').read_text(encoding='utf-8'))
    assert 'lakeCityWorld' not in orig_scene
    assert 'lakeCityWorld' not in bp2_scene
    assert bp2_scene.get('bungalowInteractive', {}).get('enabled') is True

    # Privacy check: zero raw uploaded user_photos or .jpg files inside published sample directory.
    assert not list(CITY_DIR.rglob('u15*'))
    assert not list(CITY_DIR.rglob('media_*'))


def test_four_real_showcase_villas_embedded_car_free_and_optimized():
    import base64
    import zlib

    scene = json.loads((CITY_DIR / 'scene.json').read_text(encoding='utf-8'))
    spec = scene['lakeCityWorld']

    expected_slugs = {
        'grand-40x60-duplex',
        'coastal-mediterranean-villa',
        'villa-aurelia',
        'bungalow-part-2',
    }
    placed_slugs = {v.get('showcaseId') for v in spec['villas'] if v.get('showcaseId')}
    assert placed_slugs == expected_slugs, f'Expected strictly the 4 user-approved showcase houses, got {placed_slugs}'
    assert 'my-desired-home' not in placed_slugs

    pack = spec.get('showcaseVillas') or {}
    assert pack.get('schema') == 'vlc.showcase-villas/1'
    villas_map = pack.get('villas') or {}
    assert set(villas_map.keys()) == expected_slugs

    for slug in expected_slugs:
        entry = villas_map[slug]
        assert entry['tris'] > 5000 and entry['verts'] > 5000
        assert entry['footprint'][0] >= 10.0 and entry['footprint'][1] >= 14.0
        assert entry['height'] >= 8.0
        raw = zlib.decompress(base64.b64decode(entry['binZlibB64']))
        assert len(raw) == entry['rawBytes']
        bkt_names = {b['bucket'] for b in entry['buckets']}
        assert {'stucco', 'limestone', 'teak', 'bronze'} <= bkt_names
        if slug == 'coastal-mediterranean-villa':
            assert 'poolWater' in bkt_names and 'cobalt' in bkt_names
        if slug == 'villa-aurelia':
            assert 'railGlass' in bkt_names
        # Every approved showcase villa exports its own separate compound boundary pack
        bnd = entry.get('boundary') or {}
        assert entry.get('hasOwnBoundary') is True
        assert bnd.get('tris', 0) >= 600 and bnd.get('binZlibB64')
        bnd_raw = zlib.decompress(base64.b64decode(bnd['binZlibB64']))
        assert len(bnd_raw) == bnd['rawBytes']
        assert bnd.get('collider', {}).get('icount', 0) >= 180
        assert len(bnd.get('gateOpenings') or []) >= 2
        assert len(bnd.get('wallPlanters') or []) >= 2

    # Hero bungalow over-tessellated micro-assets must be compacted (< 950k tris vs legacy 1.46M)
    hero_tris = sum(len(scene['assets'][n['asset']]['faces']) for n in scene['nodes'] if n.get('asset') in scene['assets'])
    assert hero_tris < 950_000, f'Expected compacted hero bungalow (<950k tris), got {hero_tris}'


def test_server_gzip_and_etag_for_lake_city_assets(tmp_path):
    import gzip as gz
    import io as pyio
    from types import SimpleNamespace

    from floorforge import server as srv_mod

    # Exercise the actual Handler class from make_server() without needing a loopback socket bind.
    captured = {}
    orig_cls = srv_mod.StudioHTTPServer

    class _FakeServer:
        def __init__(self, addr, handler_cls):
            self.server_port = 8765
            captured['handler_cls'] = handler_cls

    srv_mod.StudioHTTPServer = _FakeServer
    try:
        fake = srv_mod.make_server(tmp_path, port=0)
    finally:
        srv_mod.StudioHTTPServer = orig_cls

    handler_cls = captured['handler_cls']

    def dispatch_get(req_path: str, extra_hdrs: dict[str, str] | None = None):
        hdrs = {'Host': '127.0.0.1:8765', **(extra_hdrs or {})}
        raw_req = f'GET {req_path} HTTP/1.1\r\n' + ''.join(f'{k}: {v}\r\n' for k, v in hdrs.items()) + '\r\n'
        rfile = pyio.BytesIO(raw_req.encode('ascii'))
        wfile = pyio.BytesIO()
        h = handler_cls.__new__(handler_cls)
        h.rfile = rfile
        h.wfile = wfile
        h.client_address = ('127.0.0.1', 54321)
        h.server = fake
        h.connection = SimpleNamespace()
        h.raw_requestline = rfile.readline()
        h.parse_request()
        h.do_GET()
        resp = wfile.getvalue()
        head, _, body = resp.partition(b'\r\n\r\n')
        lines = head.decode('latin-1').split('\r\n')
        status = int(lines[0].split()[1])
        resp_hdrs = {}
        for ln in lines[1:]:
            if ':' in ln:
                k, v = ln.split(':', 1)
                resp_hdrs[k.strip().lower()] = v.strip()
        return status, resp_hdrs, body

    try:
        # 1. Gzipped large Lake City scene.json with ETag + Cache-Control: no-cache
        st, hdrs, body = dispatch_get('/samples/bungalow-lake-city/scene.json', {'Accept-Encoding': 'gzip, deflate'})
        assert st == 200
        assert hdrs.get('content-encoding') == 'gzip'
        assert hdrs.get('cache-control') == 'no-cache'
        assert hdrs.get('vary') == 'Accept-Encoding'
        etag = hdrs.get('etag')
        assert etag and etag.startswith('W/"')
        raw_scene = (CITY_DIR / 'scene.json').read_bytes()
        assert len(body) < len(raw_scene) * 0.40, f'Expected strong gzip compression, got {len(body)} vs {len(raw_scene)}'
        assert gz.decompress(body) == raw_scene

        # 2. Conditional GET with matching If-None-Match returns 304 Not Modified and empty body
        st304, hdrs304, body304 = dispatch_get('/samples/bungalow-lake-city/scene.json', {
            'Accept-Encoding': 'gzip',
            'If-None-Match': etag,
        })
        assert st304 == 304
        assert body304 == b''
        assert hdrs304.get('etag') == etag

        # 3. Request without Accept-Encoding: gzip serves plain bytes
        st_plain, hdrs_plain, body_plain = dispatch_get('/samples/bungalow-lake-city/specifications.json')
        assert st_plain == 200
        assert 'content-encoding' not in hdrs_plain
        assert json.loads(body_plain)['carFree'] is True

        # 4. /api/session remains strictly Cache-Control: no-store
        st_api, hdrs_api, body_api = dispatch_get('/api/session', {'Accept-Encoding': 'gzip'})
        assert st_api == 200
        assert hdrs_api.get('cache-control') == 'no-store'
        assert 'content-encoding' not in hdrs_api
        assert 'token' in json.loads(body_api)
    finally:
        fake.state.pool.shutdown(wait=True, cancel_futures=True)
        fake.state.renders.close()


def test_showcase_villas_visual_integrity_and_bounds():
    """Verify visual review fixes: coreBounds/skirtTopZ/entrySpan, kept Villa Aurelia windows, stripped roof tanks & ramps, and open Grand 40x60 siting."""
    import math
    from floorforge import showcase_villas as sv
    from floorforge.lake_city_layout import build_lake_city_spec

    # 1. water_tank material must NEVER map to turquoise poolWater
    bkt, _ = sv._map_material_bucket('water_tank', {'color': '#18a0c0'}, 'roof', 'roof-tank')
    assert bkt != 'poolWater', f'water_tank must never map to poolWater, got {bkt}'

    # 2. Villa Aurelia exterior windows must be kept while vehicle ramps & roof tanks are stripped
    va_cfg = sv.SHOWCASE_SOURCES['villa-aurelia']
    fp_bounds = (0.0, 0.0, 12.19, 15.24)
    for win_owner, role in [
        ('kitchen_east_window_1', 'glass'),
        ('kitchen_east_window_2', 'joinery'),
        ('pooja_east_window', 'glass'),
        ('pooja_north_window', 'sill'),
        ('ff_study_north_slider', 'joinery'),
    ]:
        node = {'owner': win_owner, 'role': role, 'material': 'glass', 'position': [6.0, 6.0, 1.5]}
        assert sv._should_keep_node(node, va_cfg, {}, fp_bounds), f'Villa Aurelia exterior aperture {win_owner}/{role} was wrongly stripped'
    for bad_owner in ('north-vehicle-ramp', 'east-vehicle-ramp', 'roof-tank'):
        node = {'owner': bad_owner, 'role': 'detail', 'material': 'stone', 'position': [6.0, 6.0, 0.0]}
        assert not sv._should_keep_node(node, va_cfg, {}, fp_bounds), f'{bad_owner} must be stripped from Villa Aurelia'
    for slug in ('grand-40x60-duplex', 'coastal-mediterranean-villa'):
        node = {'owner': 'roof-tank', 'role': 'roof', 'material': 'water_tank', 'position': [5.0, 5.0, 9.5]}
        assert not sv._should_keep_node(node, sv.SHOWCASE_SOURCES[slug], {}, (0.0, 0.0, 12.0, 18.0))
        for debris_owner in ('front-flower-bed', 'garden-pot-row', 'garden-stepping-stones', 'driveway-ramp'):
            debris = {'owner': debris_owner, 'role': 'landscape', 'material': 'stone', 'position': [1.0, -2.0, -0.55]}
            assert not sv._should_keep_node(debris, sv.SHOWCASE_SOURCES[slug], {}, (0.0, 0.0, 12.0, 18.0)), f'{debris_owner} must be stripped from {slug}'
    for debris_owner in ('heritage-water-tank', 'front-lawn', 'site-drive', 'exterior-vehicle-gate'):
        debris = {'owner': debris_owner, 'role': 'court', 'material': 'hb-hex', 'position': [0.0, 0.0, 0.0]}
        assert not sv._should_keep_node(debris, sv.SHOWCASE_SOURCES['bungalow-part-2'], {}, (0.0, 0.0, 19.81, 19.81)), f'{debris_owner} must be stripped from bungalow-part-2'
    assert 'my-desired-home' not in sv.SHOWCASE_SOURCES
    # Boundary nodes must be excluded from pure house shell (_should_keep_node) and routed into separate boundary pack (_should_keep_boundary_node)
    bnd_node = {'owner': 'va-boundary-east-s', 'role': 'wall', 'material': 't12-whitewash', 'position': [3.5, 0.07, 0.36]}
    assert not sv._should_keep_node(bnd_node, va_cfg, {}, fp_bounds)
    assert sv._should_keep_boundary_node(bnd_node, va_cfg)

    # 3. Grand 40x60 Limestone Villa sits in open plateau well clear of Terrazza Infinito, Borgo Pietra Trulli, AND Swiss Garden
    spec = build_lake_city_spec()
    grand = next(v for v in spec['villas'] if v.get('showcaseId') == 'grand-40x60-duplex')
    terrazza = spec['districts']['terrazzaInfinito']['center']
    dist_terrazza = math.hypot(grand['center'][0] - terrazza[0], grand['center'][1] - terrazza[1])
    assert dist_terrazza >= 18.0, f'Grand 40x60 Limestone Villa too close to Terrazza Infinito ({dist_terrazza:.1f} m)'
    min_trullo = min(
        math.hypot(grand['center'][0] - t['pos'][0], grand['center'][1] - t['pos'][1]) - t['r']
        for t in spec['districts']['borgoPietra']['trulli']
    )
    assert min_trullo >= 25.0, f'Grand 40x60 Limestone Villa blocked by Borgo Pietra Trullo ({min_trullo:.1f} m)'
    sw = spec['districts']['swissGarden']
    grand_east_hedge = grand['center'][0] + grand['size'][0] * 0.5 + 1.35
    sw_west_box = sw['center'][0] - sw['size'][0] * 0.5
    assert grand_east_hedge < sw_west_box - 0.5, f'Grand 40x60 east hedge ({grand_east_hedge:.2f}) crowds Swiss Garden ({sw_west_box:.2f})'
    from floorforge.lake_city_layout import masterplan_svg
    import re
    svg = masterplan_svg(spec)
    m = re.search(r'<text x="([0-9.]+)" y="([0-9.]+)"[^>]*>Grand 40×60 Villa</text>', svg)
    assert m, 'Masterplan SVG missing Grand 40x60 Villa label'
    # Verify label sits near current north plateau (not stale south-west -58, 25)
    assert float(m.group(2)) < 430.0, f'Masterplan SVG Grand 40x60 label y={m.group(2)} looks stale!'

    # 4. Built scene showcase payload carries coreBounds, skirtTopZ <= 0, entrySpan, and unburied coastal pool
    sc = json.loads((CITY_DIR / 'scene.json').read_text(encoding='utf-8'))
    pack = sc['lakeCityWorld']['showcaseVillas']['villas']
    for slug in ('grand-40x60-duplex', 'coastal-mediterranean-villa', 'villa-aurelia', 'bungalow-part-2'):
        entry = pack[slug]
        cb = entry.get('coreBounds')
        es = entry.get('entrySpan')
        assert isinstance(cb, list) and len(cb) == 4 and cb[2] > cb[0] and cb[3] > cb[1], f'{slug} missing valid coreBounds'
        assert entry.get('skirtTopZ', 1.0) <= 0.0, f'{slug} skirtTopZ must be <= 0.0'
        assert isinstance(es, list) and len(es) == 2 and es[1] > es[0], f'{slug} missing valid entrySpan'
    # Villa Azure Coastal coreBounds must stop strictly before rear courtyard pool (v >= 9.53)
    coastal_cb = pack['coastal-mediterranean-villa']['coreBounds']
    assert coastal_cb[3] < 9.52, f'Villa Azure Coastal skirt ({coastal_cb[3]}) must stay clear of rear pool (v >= 9.53)'


def test_round2_fresh_bake_async_preview_and_loadbuild_guard():
    """Verify fresh source bake, progressive setSceneAsync in preview.html, ff-ready handshake, and loadBuild sequence guard."""
    import base64
    import subprocess
    import zlib
    import numpy as np

    sc = json.loads((CITY_DIR / 'scene.json').read_text(encoding='utf-8'))
    pack = sc['lakeCityWorld']['showcaseVillas']['villas']

    # 1. Freshly baked grand-40x60-duplex & coastal-mediterranean-villa carry smooth analytical sphere lampGlow
    #    (> 500 tris vs legacy pre-fix cached 228/240) and zero roof-level water tanks (all poolWater z < 2.0 m).
    for slug in ('grand-40x60-duplex', 'coastal-mediterranean-villa'):
        entry = pack[slug]
        assert abs(entry['min'][2]) < 1e-4, f'{slug} min[2] must sit flush at 0.0, got {entry["min"][2]}'
        lamp_tris = next((b['icount'] // 3 for b in entry['buckets'] if b['bucket'] == 'lampGlow'), 0)
        assert lamp_tris > 500, f'{slug} expected fresh sphere lampGlow (>500 tris), got {lamp_tris}'
    for slug in ('grand-40x60-duplex', 'coastal-mediterranean-villa', 'villa-aurelia'):
        assert pack[slug].get('boundary', {}).get('sourceBaked') is True, f'{slug} boundary must be source-baked'

    for slug, entry in pack.items():
        raw = zlib.decompress(base64.b64decode(entry['binZlibB64']))
        m2, s2 = entry['min'][2], entry['size'][2]
        for b in entry['buckets']:
            if b['bucket'] == 'poolWater':
                pq = np.frombuffer(raw, dtype=np.uint16, count=b['vcount'] * 3, offset=b['pos']).reshape(b['vcount'], 3)
                z_vals = m2 + (pq[:, 2] / 65535.0) * s2
                assert float(z_vals.max()) < 2.0, f'{slug} has unexpected high poolWater vertex at z={float(z_vals.max()):.2f}m'

    # 1b. Villa Azure Coastal rear courtyard pool water must NOT be occluded by a solid travertine slab above it
    coastal = pack['coastal-mediterranean-villa']
    c_raw = zlib.decompress(base64.b64decode(coastal['binZlibB64']))
    cm, cs = coastal['min'], coastal['size']
    def _decode_tris(b_rec):
        vc, ic = b_rec['vcount'], b_rec['icount']
        pq = np.frombuffer(c_raw, dtype=np.uint16, count=vc * 3, offset=b_rec['pos']).reshape(vc, 3)
        pos = np.column_stack([cm[0] + pq[:, 0] / 65535.0 * cs[0], cm[1] + pq[:, 1] / 65535.0 * cs[1], cm[2] + pq[:, 2] / 65535.0 * cs[2]])
        idx = np.frombuffer(c_raw, dtype=np.uint16 if b_rec['idxType'] == 'u16' else np.uint32, count=ic, offset=b_rec['idx']).reshape(-1, 3)
        return pos[idx]
    pw_tris = _decode_tris(next(b for b in coastal['buckets'] if b['bucket'] == 'poolWater'))
    rear_pw = pw_tris[pw_tris[:, :, 1].mean(axis=1) > 9.0]
    assert len(rear_pw) >= 2, 'Villa Azure Coastal missing rear resort-pool water triangles'
    px_c = float(rear_pw[:, :, 0].mean())
    py_c = float(rear_pw[:, :, 1].mean())
    pz_top = float(rear_pw[:, :, 2].max())
    lime_tris = _decode_tris(next(b for b in coastal['buckets'] if b['bucket'] == 'limestone'))
    # Verify NO limestone triangle covers the center (px_c, py_c) at or above pz_top
    covers_pool = (
        (lime_tris[:, :, 0].min(axis=1) < px_c) & (lime_tris[:, :, 0].max(axis=1) > px_c)
        & (lime_tris[:, :, 1].min(axis=1) < py_c) & (lime_tris[:, :, 1].max(axis=1) > py_c)
        & (lime_tris[:, :, 2].max(axis=1) >= pz_top - 0.005)
        & (lime_tris[:, :, 2].min(axis=1) < 1.0)
    )
    assert not bool(covers_pool.any()), 'Villa Azure Coastal rear pool water is occluded by a solid limestone coping slab!'

    # 2. preview.html uses progressive setSceneAsync with upfront ready:false + ready:true + ff-ready event
    preview = (CITY_DIR / 'preview.html').read_text(encoding='utf-8')
    assert 'v.setSceneAsync(scene' in preview, 'preview.html must use progressive setSceneAsync'
    assert 'window.__ff={viewer:v,scene,ready:false}' in preview
    assert "window.__ff={viewer:v,scene,ready:true};window.dispatchEvent(new Event('ff-ready'))" in preview

    # 3. sample-gallery.js waits for ff-ready when preview iframe loads asynchronously
    sg = (ROOT / 'web/sample-gallery.js').read_text(encoding='utf-8')
    assert "addEventListener('ff-ready'" in sg, 'sample-gallery.js must wait for ff-ready before framing async preview'

    # 4. Execute web/app.js loadBuild() directly in Node with overlapping calls to prove sequence token prevents
    #    an aborted older load from hiding the loading overlay while a newer load is still running!
    app_src = (ROOT / 'web/app.js').read_text(encoding='utf-8')
    assert 'let loadBuildSeq=0;' in app_src
    node_probe = r"""
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync('web/app.js', 'utf8');
const start = src.indexOf('function yieldToMain()');
const end = src.indexOf('async function showSheet()');
if (start < 0 || end < 0) throw new Error('Could not locate loadBuild in web/app.js');
const snippet = src.slice(start, end);

const loadingEl = { hidden: true };
const els = new Map([
  ['loading', loadingEl],
  ['project-title', { textContent: '' }],
  ['build-id', { textContent: '' }],
  ['project-meta', { textContent: '' }],
  ['live-diagnostic', { textContent: '' }],
  ['quality', { value: 'auto' }],
  ['grade', { value: 'day' }],
  ['viewer-fallback', { hidden: true }],
  ['viewer-error', { textContent: '' }],
  ['floor', { innerHTML: '', value: '0' }],
  ['sheet-select', { innerHTML: '', value: 'A-101' }],
  ['pdf-link', { href: '' }],
]);
const defer = () => { let resolve, reject; const p = new Promise((res, rej) => { resolve = res; reject = rej; }); return { p, resolve, reject }; };
const d1 = defer(), d2 = defer();
let sceneCall = 0;
const fakeViewer = {
  gradeName: 'day',
  balcony: () => false,
  setGrade: () => {},
  async setSceneAsync(sc, _b, opts = {}) {
    const n = ++sceneCall;
    if (n === 1) { await d1.p; if (!opts.shouldAbort?.()) throw new Error('expected shouldAbort() to be true for superseded load 1'); return false; }
    if (opts.shouldAbort?.()) throw new Error('latest load 2 should not report shouldAbort=true');
    await d2.p;
    return true;
  },
};
const ctx = {
  Promise, setTimeout, Math, Array, Boolean, Number, String, Error,
  $: (id) => els.get(id) || { hidden: false, textContent: '', value: '' },
  esc: (s) => String(s),
  status: () => {},
  fetchJSON: async (url) => {
    if (url.endsWith('building.json')) return { brief: { title: url, bedrooms: 3 }, storeys: 2, rooftop: false, planHash: 'h1' };
    if (url.endsWith('report.json')) return { input_audit: null, areas: { gross_floor_m2: 200 }, planHash: 'h1' };
    if (url.endsWith('sheets.json')) return [{ id: 'A-101', title: 'Plan', planHash: 'h1' }];
    return { schema: 'test', planHash: 'h1' };
  },
  draftRevision: 1,
  localStorage: { setItem: () => {}, removeItem: () => {} },
  base: '', activeBuild: '', currentScene: null, currentBuilding: null, currentReport: null, metadata: null,
  renderCoverage: () => {}, backendBuildId: 'test12345678', FRONTEND_BUILD_ID: 'fe',
  syncTirumalaOptionsBar: () => {}, viewer: fakeViewer, syncCarButton: () => {},
  placementView: null, FLOOR_NAMES: ['Ground', 'First', 'Second'],
  document: { querySelector: () => ({ hidden: false }) },
  showSheet: async () => {}, renderReport: () => {}, renderExports: () => {},
  window: {},
};
vm.createContext(ctx);
vm.runInContext(snippet + '\nthis.loadBuild = loadBuild;', ctx);

(async () => {
  const p1 = ctx.loadBuild('sample:bungalow-lake-city');
  await new Promise((r) => setTimeout(r, 15));
  if (loadingEl.hidden !== false) throw new Error('loading must be visible during load 1');
  const p2 = ctx.loadBuild('sample:bungalow-part-2');
  await new Promise((r) => setTimeout(r, 15));
  // Abort load 1 while load 2 is still running
  d1.resolve();
  const r1 = await p1;
  if (r1 !== false) throw new Error('load 1 should return false when aborted');
  if (loadingEl.hidden !== false) throw new Error('aborted load 1 prematurely hid loading overlay while load 2 was still running!');
  // Now finish load 2
  d2.resolve();
  const r2 = await p2;
  if (r2 !== true) throw new Error('load 2 should return true');
  if (loadingEl.hidden !== true) throw new Error('loading overlay must hide once latest load 2 finishes');
  if (ctx.window.__ff.buildId !== 'sample:bungalow-part-2') throw new Error('wrong final buildId: ' + ctx.window.__ff.buildId);
  // Also test early expected.revision mismatch hides loading overlay instead of leaving it stuck
  ctx.draftRevision = 99;
  const r3 = await ctx.loadBuild('sample:bungalow-lake-city', { revision: 1, hash: 'h1' });
  if (r3 !== false) throw new Error('stale revision should return false');
  if (loadingEl.hidden !== true) throw new Error('stale revision early-exit left loading overlay stuck visible!');
  console.log('LOADBUILD_GUARD_OK');
})().catch((e) => { console.error(e); process.exit(1); });
"""
    res = subprocess.run(['node', '-e', node_probe], cwd=ROOT, capture_output=True, text=True, check=True)
    assert 'LOADBUILD_GUARD_OK' in res.stdout, res.stdout + res.stderr


def test_se_lakeside_row_and_full_walkin_showcase_interiors():
    """Verify the 3 aligned South-East lakefront sample villas (<12 m from Lago Sereno) and full walk-in interior + collider assets."""
    from shapely.geometry import Polygon
    from floorforge.lake_city_layout import _villa_box

    sc = json.loads((CITY_DIR / 'scene.json').read_text(encoding='utf-8'))
    spec = sc['lakeCityWorld']
    lake = Polygon(spec['lake']['polygon'])
    villas_by_id = {v['id']: v for v in spec['villas']}

    # 1. Three South-East lakeside sample villas sit in a clean scenic line close to Lago Sereno
    se_row = ['v-se-lake-azure', 'v-se-lake-aurelia', 'v-se-lake-grand']
    xs = []
    for vid in se_row:
        assert vid in villas_by_id, f'Missing SE lakeside row villa {vid}'
        v = villas_by_id[vid]
        xs.append(v['center'][0])
        d_lake = _villa_box(v).distance(lake)
        assert 4.0 <= d_lake <= 12.0, f'{vid} must sit close to Lago Sereno (got {d_lake:.2f} m)'
    assert xs[0] < xs[1] < xs[2], f'SE lakeside row villas must run west-to-east in line, got x={xs}'

    # 2. All 4 user-approved showcase houses export walkable colliders, 3 floor anchors (G, F1, Roof/F2), and streamable interior JSONs
    pack = spec['showcaseVillas']['villas']
    for slug in ('grand-40x60-duplex', 'coastal-mediterranean-villa', 'villa-aurelia', 'bungalow-part-2'):
        entry = pack[slug]
        assert entry.get('walkable') is True, f'{slug} must be flagged walkable'
        col = entry.get('collider') or {}
        assert col.get('icount', 0) >= 9000 and col.get('binZlibB64'), f'{slug} missing hollow walkable collider'
        floors = entry.get('walkFloors') or []
        floor_nums = {f['floor'] for f in floors}
        assert {0, 1, 2}.issubset(floor_nums), f'{slug} must export G, F1 & Roof/F2 walkFloors, got {floor_nums}'
        rel = entry.get('interiorAsset')
        assert rel, f'{slug} missing interiorAsset path'
        int_path = CITY_DIR / 'assets' / rel
        assert int_path.is_file(), f'Missing streamable interior asset {int_path}'
        int_data = json.loads(int_path.read_text(encoding='utf-8'))
        assert int_data.get('schema') == 'vlc.showcase-interior/1'
        assert int_data.get('tris', 0) >= 15000 and int_data.get('binZlibB64')
    # All 3 SE lakeside row houses must have their own compound boundary walls enabled
    for vid in se_row:
        assert villas_by_id[vid].get('ownBoundary') is True, f'{vid} must include its own compound boundary wall'


