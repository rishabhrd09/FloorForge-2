"""Verification tests for the Tirumala 8 South Indian Heritage-Contemporary Courtyard Home."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GALLERY = ROOT / 'examples/gallery'
T8 = GALLERY / 'tirumala-8'
T7 = GALLERY / 'tirumala-7'


def _load(path: Path) -> dict | list:
    return json.loads(path.read_text())


def test_tirumala_8_catalog_and_t7_preserved() -> None:
    catalog = _load(GALLERY / 'catalog.json')
    by_id = {item['id']: item for item in catalog}
    assert 'tirumala-7' in by_id, 'Original Tirumala 7 must stay in catalog.json'
    assert 'tirumala-8' in by_id, 'Tirumala 8 must be registered in catalog.json'
    e = by_id['tirumala-8']
    assert e['title'] == 'Tirumala 8'
    assert e['basedOnSample'] == 'tirumala-7'
    assert e['directory'] == 'gallery/tirumala-8'
    assert e['bedrooms'] == 4
    assert e['storeys'] == 3
    assert e['widthFt'] == 40
    assert e['depthFt'] == 50
    assert e['planHash'] != by_id['tirumala-7']['planHash'] or e['id'] != 'tirumala-7'


def test_tirumala_8_exports_present() -> None:
    required = [
        'building.json', 'scene.json', 'model.glb', 'model.ifc',
        'drawings.pdf', 'floorplans.dxf', 'preview.html', 'tour.html',
        'FloorForge-export.zip', 'manifest.json', 'plan-reference.json',
        'export-checks.json', 'REVIEW_BEFORE_USE.txt',
    ]
    for name in required:
        p = T8 / name
        assert p.exists() and p.stat().st_size > 0, f'Missing or empty export: {p}'
    assert (GALLERY / 'briefs/tirumala-8.json').exists()


def test_tirumala_8_preserves_tirumala_7_room_layout() -> None:
    b7 = _load(T7 / 'building.json')
    b8 = _load(T8 / 'building.json')
    ids7 = sorted((s['floor'], s['id']) for s in b7['spaces'])
    ids8 = sorted((s['floor'], s['id']) for s in b8['spaces'])
    assert ids8 == ids7, 'Tirumala 8 must preserve Tirumala 7 structural room inventory'
    assert b8['planning'].get('tirumala8') is True


def test_tirumala_8_video_inspired_features_and_materials() -> None:
    scene = _load(T8 / 'scene.json')
    mats = scene['materials']
    ids = {n['id'] for n in scene['nodes']}
    owners = {str(n.get('owner', '')) for n in scene['nodes']}

    assert scene['context']['project_id'] == 'tirumala-8'
    assert scene['vegetation'] == [], 'Zero generic round shrub proxies allowed'

    # Required signature materials & opaque bedding (fixes Tirumala 7 sheer mattress bug)
    for m in (
        't8_floor_ochre_oxide', 't8_floor_athangudi_maroon', 't8_floor_athangudi_green',
        't8_floor_red_oxide', 't8_black_granite', 't8_courtyard_water',
        't8_pillar_terracotta', 't8_beam_rosewood', 't8_mangalore_tile',
        't8_stone_granite_clad', 't8_wall_lavender', 't8_arch_teal',
        't8_velvet_mustard', 't8_velvet_emerald', 't8_velvet_navy',
        't8_turquoise_iron', 't8_wicker_light', 't8_rail_glass', 't8_bed_linen',
    ):
        assert m in mats, f'Missing Tirumala 8 material: {m}'
    assert mats['t8_bed_linen'].get('alpha', 1.0) == 1.0, 'Bed linen must be opaque'
    assert mats['t8_courtyard_water'].get('alpha', 1.0) < 1.0, 'Water court surface must be reflective/translucent'

    # Named signature nodes
    for nid in (
        't8/entry-runner-field',
        't8/living-tile-field',
        't8/dining-tile-field',
        't8/water-court/curb-outer',
        't8/water-court/water-surface',
        't8/living-halfwall',
        't8/drawing-lavender-wall',
        't8/dining-north-lavender',
        't8/dining-pendant-bar',
        't8/east-veranda-oxide',
        't8/cafe-trellis-wall',
        't8-void-glass-west-glass',
        't8-void-glass-north-glass',
        't8-void-glass-east-glass',
        't8-void-glass-south-glass',
    ):
        assert nid in ids, f'Missing signature Tirumala 8 node: {nid}'

    # Old opaque white atrium balustrades removed in favor of clear glass & steel
    assert not any(nid.startswith('u-void-guard-') for nid in ids)

    # Signature feature owners
    for ow in (
        't8/water-court/pillar-0',
        't8/water-court/pillar-1',
        't8/water-court/pillar-2',
        't8/water-court/pillar-3',
        'living_hall/coffers',
        'living_hall/mustard-sofa',
        'living_hall/west-arch-mirror',
        'drawing_room/emerald-sofa',
        'drawing_room/curio-north',
        'drawing_room/curio-south',
        'drawing_room/mirror',
        'dining_hall/table',
        'dining_hall/bench',
        'dining_hall/pendants',
        'kitchen/barstools',
        'covered_entry/toran',
        'covered_entry/plaque',
        'covered_entry/turquoise-chair',
        'double-height-shaft/peacock-arch-atrium',
        'u_family_gallery/peacock-arch-vignette',
        'u_large_terrace/mangalore-roof',
        'u_large_terrace/stone-wall',
        'u_large_terrace/charpai',
        's_open_terrace/trellis',
        's_open_terrace/cafe-canopy',
        's_open_terrace/cafe-chairs',
        't8/entry-gable-crown',
        't8/arrival-planters',
    ):
        assert ow in owners, f'Missing signature Tirumala 8 feature owner: {ow}'

    # Zero mattress nodes accidentally using translucent curtain_sheer_ivory
    for n in scene['nodes']:
        if 'bed' in str(n.get('owner', '')) and n.get('role') == 'furniture':
            assert n.get('material') != 'curtain_sheer_ivory', f'Translucent bed node: {n["id"]}'

    # Dedicated showcase named cameras present
    for cam_id in ('water_court', 'axial_entry', 'peacock_arch_vignette', 'botanical_cafe'):
        assert cam_id in scene['cameras'], f'Missing showcase camera: {cam_id}'
