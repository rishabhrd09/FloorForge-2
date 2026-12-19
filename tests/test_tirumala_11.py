"""Verification tests for the Tirumala 11 minimalist warm Jaisalmer-stone luxury villa."""
from __future__ import annotations

import json
import math
from pathlib import Path

from floorforge.intent import fuse

ROOT = Path(__file__).resolve().parents[1]
GALLERY = ROOT / 'examples/gallery'
T11 = GALLERY / 'tirumala-11'
T9 = GALLERY / 'tirumala-9'


def _load(path: Path) -> dict | list:
    return json.loads(path.read_text(encoding='utf-8'))


def test_tirumala_11_catalog_and_prior_samples_preserved() -> None:
    catalog = _load(GALLERY / 'catalog.json')
    by_id = {item['id']: item for item in catalog}
    for preserved in (
        'bungalow', 'bungalow-part-2', 'bungalow-lake-city',
        'tirumala', 'tirumala-6', 'tirumala-7', 'tirumala-8', 'tirumala-9', 'tirumala-10',
    ):
        assert preserved in by_id, f'Prior sample must remain intact in catalog.json: {preserved}'
    assert 'tirumala-11' in by_id, 'Tirumala 11 must be registered in catalog.json'
    e = by_id['tirumala-11']
    assert e['title'] == 'Tirumala 11'
    assert e['basedOnSample'] == 'tirumala-9'
    assert e['directory'] == 'gallery/tirumala-11'
    assert e['bedrooms'] == 4
    assert e['storeys'] == 3
    assert e['widthFt'] == 40
    assert e['depthFt'] == 50
    assert e['roofAccess'] is False
    assert e['terraceAccess'] is True
    assert e['planHash'] != by_id['tirumala-9']['planHash']

    # Verify starter project round-trips to the exact published planHash
    proj = _load(T11 / 'project.floorforge.json')
    assert fuse(proj)['planHash'] == e['planHash']


def test_tirumala_11_exports_present_and_checked() -> None:
    required = [
        'building.json', 'scene.json', 'model.glb', 'model.ifc',
        'drawings.pdf', 'floorplans.dxf', 'preview.html', 'tour.html',
        'FloorForge-export.zip', 'manifest.json', 'plan-reference.json',
        'export-checks.json', 'REVIEW_BEFORE_USE.txt', 'report.json',
    ]
    for name in required:
        p = T11 / name
        assert p.exists() and p.stat().st_size > 0, f'Missing or empty export: {p}'
    assert (GALLERY / 'briefs/tirumala-11.json').exists()
    assert (GALLERY / 'thumbnails/tirumala-11.png').exists()

    ec = _load(T11 / 'export-checks.json')
    assert ec['dxf']['status'] == 'ezdxf_reimport_pass'
    assert ec['glb']['status'] == 'trimesh_reimport_pass'
    assert ec['ifc']['status'] == 'STEP_reference_check_pass'

    preview = (T11 / 'preview.html').read_text(encoding='utf-8')
    assert 'data-slider-ctrl="icu_west_slider"' in preview
    assert 'data-slider-ctrl="icu_north_slider"' in preview
    assert 'data-slider-ctrl="all"' in preview


def test_tirumala_11_preserves_exact_tirumala_9_layout_and_plan() -> None:
    """Strict 0.0 mm invariant: every room polygon, wall segment & opening matches Tirumala 9 identically."""
    b9 = _load(T9 / 'building.json')
    b11 = _load(T11 / 'building.json')

    assert b11['planning'].get('tirumala9') is True
    assert b11['planning'].get('tirumala11') is True

    spaces9 = [(s['floor'], s['id'], s['polygon'], s.get('x_ft'), s.get('y_ft')) for s in b9['spaces']]
    spaces11 = [(s['floor'], s['id'], s['polygon'], s.get('x_ft'), s.get('y_ft')) for s in b11['spaces']]
    assert spaces11 == spaces9, 'Tirumala 11 must preserve 100% of Tirumala 9 room polygons and positions'

    walls9 = [(w['floor'], w['a'], w['b'], w['thickness']) for w in b9['walls']]
    walls11 = [(w['floor'], w['a'], w['b'], w['thickness']) for w in b11['walls']]
    assert walls11 == walls9, 'Tirumala 11 must preserve 100% of Tirumala 9 structural walls'

    openings9 = [
        (o['id'], o['floor'], o['kind'], o.get('wall_ref'), o.get('span_ft'), o['width'], o['height'], o['sill'])
        for o in b9['openings']
    ]
    openings11 = [
        (o['id'], o['floor'], o['kind'], o.get('wall_ref'), o.get('span_ft'), o['width'], o['height'], o['sill'])
        for o in b11['openings']
    ]
    assert openings11 == openings9, 'Tirumala 11 must preserve 100% of Tirumala 9 door & window openings'


def test_tirumala_11_jaisalmer_flooring_red_paths_and_minimal_kitchen() -> None:
    sc = _load(T11 / 'scene.json')
    mats = sc['materials']
    by_id = {n['id']: n for n in sc['nodes']}

    # Warm muted Jaisalmer / Jodhpur golden-ochre stone + terracotta red hex + teak hardwood materials
    assert mats['t11-jaisalmer-honed']['kind'] == 'tile'
    assert mats['t11-jaisalmer-outdoor']['kind'] == 'tile'
    assert mats['t11-jaisalmer-clad']['kind'] == 'stoneclad'
    assert mats['t11-hex-red']['kind'] == 'hexpaver'
    assert mats['t11-floor-teak-plank']['kind'] == 'woodfloor'

    # Ground hall, kitchen, verandah, ICU, bedrooms, terraces & terracotta red hex outdoor paths
    assert by_id['drawing_room/floor']['material'] == 't11-jaisalmer-honed'
    assert by_id['living_hall/floor']['material'] == 't11-jaisalmer-honed'
    assert by_id['dining_hall/floor']['material'] == 't11-jaisalmer-honed'
    assert by_id['kitchen/floor']['material'] == 't11-jaisalmer-honed'
    assert by_id['verandah/floor']['material'] == 't11-jaisalmer-outdoor'
    assert by_id['u-terrace-pavers']['material'] == 't11-jaisalmer-outdoor'
    assert by_id['s-terrace-pavers']['material'] == 't11-jaisalmer-outdoor'
    assert by_id['home_icu/floor']['material'] == 't11-jaisalmer-pale'
    assert by_id['master_bedroom/floor']['material'] == 't11-floor-teak-plank'
    assert by_id['u_master_bedroom/floor']['material'] == 't11-floor-teak-plank'
    assert by_id['s_office_tv_hall/floor']['material'] == 't11-floor-teak-plank'
    assert by_id['outside_gully/floor']['material'] == 't11-hex-red'
    assert by_id['car_porch/paving']['material'] == 't11-hex-red'
    assert by_id['east_setback/paving']['material'] == 't11-hex-red'
    assert by_id['west_gully/floor']['material'] == 't11-hex-red'

    # Subtle Jaisalmer floor perimeter inlays sit visibly proud of base 0.009 m tile (no noisy blue-white checkerboards!)
    assert 't11-entry-chevron-carpet' not in by_id
    assert 't11-dining-court-chevron' not in by_id
    for bid in ('t9-drawing-living-border', 'g-dining-border', 'g-kitchen-border', 'home_icu/floor-border'):
        assert bid in by_id
        assert by_id[bid]['material'] == 't11-jaisalmer-inlay'
        verts = sc['assets'][by_id[bid]['asset']]['vertices']
        top_z = max(v[2] for v in verts) * by_id[bid]['scale'][2] + by_id[bid]['position'][2]
        assert top_z >= 0.0102, f'{bid} buried under base floor tile (top_z={top_z})'

    # Minimalist luxury kitchen: matte cashmere-sand cabinets + Taj Mahal quartzite + brushed champagne brass
    kitchen_nodes = [n for n in sc['nodes'] if n.get('owner') == 'kitchen/modular-kitchen']
    assert kitchen_nodes, 'Kitchen nodes must be present'
    assert not any(n['material'] == 'kitchen_sage_teal_gloss' for n in kitchen_nodes)
    assert not any('cobalt' in str(n['material']) for n in kitchen_nodes)
    assert sum(1 for n in kitchen_nodes if n['material'] == 't11-kitchen-cashmere') >= 12
    assert sum(1 for n in kitchen_nodes if n['material'] == 't11-kitchen-quartzite') >= 4
    assert sum(1 for n in kitchen_nodes if n['material'] == 't11-brass-champagne') >= 12
    assert 't11-kitchen-hood-plaster' in by_id
    assert 't11-kitchen-hood-brass-trim' in by_id
    assert by_id['kitchen/modular-kitchen/compact-fridge-body']['material'] == 't11-fridge-champagne'
    assert not any(n.get('owner') == 'kitchen/t11-pendants' for n in sc['nodes'])
    assert any(n.get('owner') == 'kitchen/t11-downlights' for n in sc['nodes'])


def test_tirumala_11_modern_boundary_no_blue_overload_and_photorealistic_colony() -> None:
    sc = _load(T11 / 'scene.json')
    by_id = {n['id']: n for n in sc['nodes']}

    # Zero electric blue shutters, neon blue doors, cobalt pots, or scalloped/jali kitsch!
    assert not any(n.get('role') == 'shutter' for n in sc['nodes']), 'Bright blue shutters must be removed'
    assert not any('cobalt' in str(n.get('material', '')) for n in sc['nodes']), 'Loud cobalt materials must be removed'
    assert not any(str(n['id']).startswith('t11-ver-arch-') for n in sc['nodes']), 'Ornate scalloped verandah arches removed'
    assert not any(str(n['id']).startswith('t11-ver-jali-') for n in sc['nodes']), 'Busy jali squares replaced by modern stone panels'

    # Warm natural oiled Burma-teak exterior doors with matte-bronze architectural frames
    for ext_door in ('caregiver_north_door', 'master_west_gully_door', 'ff_gallery_terrace_double_doors',
                     'sf_lobby_terrace_door', 'sf_stair_terrace_door'):
        door_nodes = [n for n in sc['nodes'] if n.get('owner') == ext_door and n.get('role') == 'door']
        assert door_nodes and all(n['material'] == 't11-teak-warm' for n in door_nodes)
        frame_nodes = [n for n in sc['nodes'] if n.get('owner') == ext_door and n.get('role') == 'joinery' and n['id'].startswith('object-')]
        assert frame_nodes and all(n['material'] == 't11-bronze-matte' for n in frame_nodes)

    # Modern sandstone-and-teak compound wall & minimalist gate-pier LED lamps present
    assert 't11-bound-north-dado' in by_id
    assert 't11-bound-north-louver-box-0' in by_id
    assert 't11-ver-panel-center' in by_id
    assert 't11-pier-lamp-glow-0' in by_id
    assert by_id['t7-ne-corner-pier']['material'] == 't11-jaisalmer-clad'
    assert by_id['t7-boundary-east-south']['material'] == 't11-jaisalmer-clad'

    # Photorealistic outer colony (NO Lake City blue-domed tomb context!) + terracotta red hex footpaths active
    ctx = sc.get('context') or {}
    assert ctx.get('project_id') == 'tirumala-11'
    assert ctx.get('style') == 'tirumala-colony'
    assert ctx.get('lakeCitySurroundings') is False
    assert ctx.get('redHexPaths') is True
    assert 'northwest_feeder_cabinets' not in ctx


def test_tirumala_11_scene_integrity_bounds_and_interactive_sliders() -> None:
    sc = _load(T11 / 'scene.json')
    mats = sc['materials']
    assets = sc['assets']
    node_ids = {n['id'] for n in sc['nodes']}

    for n in sc['nodes']:
        assert n['material'] in mats, f"Missing material {n['material']} on node {n['id']}"
        assert n['asset'] in assets, f"Missing asset {n['asset']} on node {n['id']}"
        px, py, pz = n['position']
        sx, sy, sz = n['scale']
        assert all(math.isfinite(v) for v in (px, py, pz, sx, sy, sz)), f"Non-finite transform on {n['id']}"
        assert -25.0 <= px <= 35.0 and -25.0 <= py <= 35.0 and -4.0 <= pz <= 20.0, \
            f"Node {n['id']} positioned out of plot bounds: {(px, py, pz)}"
        verts = assets[n['asset']].get('vertices') or []
        if verts and n['position'] == [0.0, 0.0, 0.0]:
            xs = [v[0] for v in verts]
            ys = [v[1] for v in verts]
            zs = [v[2] for v in verts]
            assert -25.0 <= min(xs) and max(xs) <= 35.0
            assert -25.0 <= min(ys) and max(ys) <= 35.0
            assert -4.0 <= min(zs) and max(zs) <= 20.0

    dm = sc.get('door_motion') or {}
    for key in ('icu_west_slider', 'icu_north_slider', 'ff_study_terrace_slider', 'sf_hall_terrace_slider', 'main_double_doors'):
        assert key in dm, f'Missing door_motion entry: {key}'
        entries = list(dm[key].get('parts', [])) + list(dm[key].get('layers', []))
        part_ids = [pid for p in entries for pid in p.get('ids', [])]
        assert part_ids, f'Empty door_motion parts/layers for {key}'
        for pid in part_ids:
            assert pid in node_ids, f'Broken door_motion reference {pid} in {key}'


def test_tirumala_11_valid_3d_lawns_and_zero_legacy_teal() -> None:
    """Verify 3D lawn polygons are valid positive-area shells and zero legacy sage-teal lingers."""
    from shapely.geometry import Polygon

    sc = _load(T11 / 'scene.json')
    nodes = sc['nodes']

    lawns = sc.get('lawns') or []
    assert len(lawns) >= 5, f'Expected twin verandah lawns + north gully edge grass, got {len(lawns)}'
    for i, lw in enumerate(lawns):
        poly = Polygon(lw['polygon'], lw.get('holes', []))
        assert poly.is_valid and poly.area > 0.05, f'Lawn {i} invalid or collapsed (area={poly.area})'
    assert Polygon(lawns[0]['polygon'], lawns[0].get('holes', [])).area >= 0.18
    assert Polygon(lawns[1]['polygon'], lawns[1].get('holes', [])).area >= 0.18

    leftover_teal = [n['id'] for n in nodes if n.get('material') == 'kitchen_sage_teal_gloss']
    assert not leftover_teal, f'Lingering sage-teal nodes in Tirumala 11: {leftover_teal}'


def test_tirumala_11_zero_architectural_collisions() -> None:
    """Vertex-accurate AABB audit ensuring zero sconce/hood/pergola/pot/shelf collisions."""
    import numpy as np

    sc = _load(T11 / 'scene.json')
    nodes = sc['nodes']
    assets = sc['assets']

    asset_bb: dict[str, tuple[np.ndarray, np.ndarray]] = {}
    for ak, av in assets.items():
        verts = av.get('vertices')
        if verts:
            arr = np.asarray(verts, dtype=float)
            asset_bb[ak] = (arr.min(axis=0), arr.max(axis=0))
        else:
            asset_bb[ak] = (np.array([-0.5, -0.5, -0.5]), np.array([0.5, 0.5, 0.5]))

    def true_aabb(n: dict) -> tuple[float, float, float, float, float, float]:
        lo, hi = asset_bb[n['asset']]
        sx, sy, sz = n['scale']
        ang = (n.get('rotation') or [0.0, 0.0, 0.0])[2]
        ca, sa = math.cos(ang), math.sin(ang)
        px, py, pz = n['position']
        wx, wy, wz = [], [], []
        for x in (lo[0] * sx, hi[0] * sx):
            for y in (lo[1] * sy, hi[1] * sy):
                for z in (lo[2] * sz, hi[2] * sz):
                    wx.append(px + x * ca - y * sa)
                    wy.append(py + x * sa + y * ca)
                    wz.append(pz + z)
        return (min(wx), min(wy), min(wz), max(wx), max(wy), max(wz))

    def overlaps(a: tuple[float, ...], b: tuple[float, ...], pad: float = 0.0) -> bool:
        return (a[0] - pad < b[3] and a[3] + pad > b[0]
                and a[1] - pad < b[4] and a[4] + pad > b[1]
                and a[2] - pad < b[5] and a[5] + pad > b[2])

    sconces = [n for n in nodes if n.get('owner') in ('t11/facade-sconces', 'outside_gully/t11-sconces') and n.get('role') == 'fixture']
    pots = [n for n in nodes if 'terrace-pot' in str(n.get('owner', '')) and n.get('role') == 'decor']
    pcols = [n for n in nodes if 'pergola-col' in str(n['id']) or 'pergola-plinth' in str(n['id'])]

    for pt in pots:
        pb = true_aabb(pt)
        for pc in pcols:
            if pc['floor'] == pt['floor']:
                assert not overlaps(pb, true_aabb(pc), pad=0.10), f"Terrace pot {pt['owner']} collides with pergola {pc['id']}"

    for sc_node in sconces:
        sb = true_aabb(sc_node)
        for pc in pcols:
            if pc['floor'] == sc_node['floor']:
                assert not overlaps(sb, true_aabb(pc), pad=0.10), f"Sconce {sc_node['owner']} collides with pergola {pc['id']}"

    for n in nodes:
        if 'minimal-floating-shelf-' in str(n['id']):
            x0, x1 = n['position'][0] - n['scale'][0] * 0.5, n['position'][0] + n['scale'][0] * 0.5
            assert 3.49 < x0 and x1 < 3.92, f"Kitchen shelf {n['id']} clips hood or window: x={x0:.3f}..{x1:.3f}"
