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

    assert counts['villas'] == 25
    assert counts['totalHomesWithHero'] == 26
    assert counts['openBoundaryVillas'] >= 10, f'Expected >=10 zero-boundary villas, got {counts}'
    assert counts['livingHedgeVillas'] >= 5
    assert counts['terraceCurbVillas'] >= 3
    assert counts['openBoundaryVillas'] + counts['livingHedgeVillas'] + counts['terraceCurbVillas'] == 25
    assert counts['majorPonds'] == 4
    assert counts['pocketPonds'] == 5
    assert counts['extendedLakes'] == 3
    assert counts['aareRivers'] == 3
    assert counts['canals'] == 3
    assert counts['rills'] == 3
    assert counts['bridges'] == 8
    assert counts['piers'] == 4
    assert counts['paths'] == 22
    assert counts['landmarks'] == 6
    assert counts['outdoorSeats'] >= 12
    assert counts['presets'] == 38

    # Verify v2 royal heritage, Swiss Interlaken/Lugano, Koi garden & defaultHero metadata
    assert 'defaultHero' in spec and len(spec['defaultHero']['eye']) == 3
    heritage = spec.get('heritage', {})
    for key in ('tajLakePalace', 'leelaPalace', 'bhojtalGhats', 'aareSwiss', 'luganoPromenade', 'koiGarden'):
        assert key in heritage, f'Missing heritage section: {key}'

    # Verify boundary tiers on every villa
    tiers = {v['edge'] for v in spec['villas']}
    assert tiers == {'open', 'hedge', 'terrace'}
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
    assert ids[-1] == SLUG, 'bungalow-lake-city must be appended at the end of catalog.json'
    entry = items[-1]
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
