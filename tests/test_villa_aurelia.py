"""Regression tests for Villa Aurelia (3-floor luxury family villa evolved from Tirumala 12)."""
import hashlib
import json
import math
import zipfile
from pathlib import Path

from shapely.geometry import Polygon, box
from shapely.ops import unary_union

from floorforge.intent import fuse
from floorforge.layout import generate_layout
from floorforge.sample_projects import catalogue
from floorforge.tirumala_7 import FT

ROOT = Path(__file__).resolve().parents[1]
GALLERY = ROOT / 'examples/gallery'
HOME = GALLERY / 'villa-aurelia'
T12 = GALLERY / 'tirumala-12'


def read(path: Path):
    return json.loads(path.read_text(encoding='utf-8'))


def test_exact_three_floor_partition_zero_icu_and_upgraded_room_sizes():
    project = read(HOME / 'project.floorforge.json')
    intent = fuse(project)
    record, = [r for r in catalogue() if r['id'] == 'villa-aurelia']
    assert record['title'] == 'Villa Aurelia' and record['basedOnSample'] == 'tirumala-12'
    assert record['planHash'] == intent['planHash'] == fuse(read(GALLERY / 'briefs/villa-aurelia.json'))['planHash']

    building = read(HOME / 'building.json')
    rebuilt = generate_layout(intent)
    assert building['planning']['villaAurelia'] and rebuilt['planning']['villaAurelia']
    for key in ('plot', 'footprint', 'floors', 'floor_plates', 'spaces', 'walls', 'openings', 'stairs', 'guards', 'roofs'):
        assert building[key] == rebuilt[key], key

    review = read(HOME / 'review.json')
    assert review['errors'] == []
    assert review['warnings'] == []

    # Ground floor: exact 2,000.00 sq ft partition, zero overlaps, zero Home ICU / Caregiver
    g_spaces = {s['id']: Polygon(s['polygon']) for s in building['spaces'] if s['floor'] == 0}
    assert 'home_icu' not in g_spaces and 'caregiver' not in g_spaces and 'caregiver_bath' not in g_spaces
    assert {'north_gully', 'south_gully', 'east_setback', 'pooja_room',
            'drawing_room', 'living_hall', 'powder_room', 'master_bedroom', 'master_bath',
            'dining_hall', 'kitchen', 'stair', 'store', 'wash_area', 'verandah', 'covered_entry', 'car_porch'} == set(g_spaces)
    total_sqft = sum(p.area for p in g_spaces.values()) / (FT * FT)
    assert math.isclose(total_sqft, 2000.0, abs_tol=0.01)
    plot_mm = box(0, 0, 40.0 * FT, 50.0 * FT)
    assert plot_mm.symmetric_difference(unary_union(list(g_spaces.values()))).area < 10.0

    # Verify upgraded room areas & spacious optimized Ground Floor flow (reclaimed West 2'6" -> x=0.0'!)
    area_sf = {sid: p.area / (FT * FT) for sid, p in g_spaces.items()}
    assert area_sf['kitchen'] >= 160.0       # widened vs T12 132 sf
    assert area_sf['dining_hall'] >= 146.0   # expanded Double-Height Dining Hall + wide 5'6" x 3'6" portal!
    assert area_sf['master_bedroom'] >= 258.0  # grand 18'6" x 14'0" Ground Master Suite (259 sf)!
    assert area_sf['master_bath'] >= 53.5    # flush straight x=6.0' west wet wall (6' x 9' = 54 sf spa bath!)
    assert area_sf['drawing_room'] >= 137.5  # expanded 15'0" x 11'0" formal NE drawing room (138 sf)!
    assert area_sf['living_hall'] >= 336.0   # palatial 336.25 sf living hall with 12'6" TV wall & wide foyer!
    assert area_sf['verandah'] >= 157.0      # widened verandah vs T12 144 sf
    assert area_sf['pooja_room'] >= 32.5     # dedicated Pooja Mandir between Drawing & Kitchen/Dining

    # Clean pure rectangular Double-Height Dining Atrium + Grand 288 sf Master Suite + Enlarged 97.75 sf Spa Bath
    # + Tucked Private 45 sf Guest En-Suite Bath NORTH of Pure-Rect Cupboard-Free 160 sf Guest Suite + Expanded 162.75 sf SE Meditation Sanctuary!
    f1_spaces = {s['id']: Polygon(s['polygon']) for s in building['spaces'] if s['floor'] == 1}
    f1_meta = {s['id']: s for s in building['spaces'] if s['floor'] == 1}
    void_sf = f1_spaces['u_open_to_below'].area / (FT * FT)
    assert math.isclose(void_sf, 71.25, abs_tol=0.1)
    assert len(list(f1_spaces['u_open_to_below'].exterior.coords)) == 5  # pure 4-corner rectangle!
    assert g_spaces['dining_hall'].buffer(1.0).covers(f1_spaces['u_open_to_below'])
    assert 'u_shared_bath' not in f1_spaces                              # SE toilet removed!
    assert f1_spaces['u_master_bedroom'].area / (FT * FT) >= 287.0       # grand 24' x 12' North Master Suite!
    assert f1_spaces['u_en_suite'].area / (FT * FT) >= 97.0              # enlarged 97.75 sf Master Spa Bath!
    assert f1_spaces['u_dressing'].area / (FT * FT) >= 38.0              # walk-in arched-cane dressing corridor flush on x=18.5!
    assert f1_spaces['u_guest_bath'].area / (FT * FT) >= 44.5            # tucked 45 sf Guest En-Suite Bath NORTH of Guest Suite!
    assert f1_meta['u_guest_bath']['y_ft'] == [22.5, 27.5]
    assert f1_spaces['u_medium_bedroom'].area / (FT * FT) >= 159.0       # pure rectangular cupboard-free 160 sf SW Guest Suite!
    assert len(list(f1_spaces['u_medium_bedroom'].exterior.coords)) == 5
    assert f1_spaces['u_study_meditation'].area / (FT * FT) >= 199.0     # generously expanded 199.5 sf SE Meditation Sanctuary!
    assert f1_meta['u_study_meditation']['x_ft'][0] >= 33.0 and f1_meta['u_study_meditation']['y_ft'] == [18.5, 37.5]
    assert f1_spaces['u_family_gallery'].area / (FT * FT) >= 244.0
    # Private direct door from F1 Master Bedroom onto First Floor Terrace + Guest Bath door inside Guest Suite
    openings_by_id = {o['id']: o for o in building['openings']}
    assert 'ff_master_terrace_door' in openings_by_id
    assert set(openings_by_id['ff_master_terrace_door']['connects']) == {'u_master_bedroom', 'u_large_terrace'}
    assert 'ff_guest_bath_door' in openings_by_id
    assert set(openings_by_id['ff_guest_bath_door']['connects']) == {'u_guest_bath', 'u_medium_bedroom'}
    # Zero wet-above-kitchen on F1
    for wet_id in ('u_en_suite', 'u_guest_bath'):
        assert f1_spaces[wet_id].intersection(g_spaces['kitchen']).area < 1.0

    # Clean pure rectangular Second Floor Coastal Pavilion (Executive Office untouched!) + Enclosed Stair Pavilion + Expanded East Terrace
    f2_spaces = {s['id']: Polygon(s['polygon']) for s in building['spaces'] if s['floor'] == 2}
    assert len(list(f2_spaces['s_office_tv_hall'].exterior.coords)) == 5
    assert len(list(f2_spaces['s_lobby_passage'].exterior.coords)) == 5
    assert f2_spaces['s_office_tv_hall'].area / (FT * FT) >= 330.0
    assert f2_spaces['s_sunset_balcony'].area / (FT * FT) >= 318.0
    assert math.isclose(f2_spaces['s_stair_lobby'].area / (FT * FT), 50.75, abs_tol=0.1)
    assert math.isclose(f2_spaces['s_raised_rooflight'].area / (FT * FT), 97.5, abs_tol=0.1)
    assert f2_spaces['s_open_terrace'].area / (FT * FT) >= 575.0
    assert 'sf_stair_east_door' not in openings_by_id
    # Ground Master Bedroom entry on East wall (x=18.5) off Dining Hall + full-height 2550 mm Drawing Room East glass doors
    assert openings_by_id['master_bedroom_door']['wall_ref'] == 'x=18.5'
    assert set(openings_by_id['master_bedroom_door']['connects']) == {'master_bedroom', 'dining_hall'}
    assert openings_by_id['drawing_east_window']['sill'] == 0 and openings_by_id['drawing_east_window']['height'] == 2550


def test_warm_limestone_porch_and_slopes_with_untouched_raj_niwas_verandah():
    scene = read(HOME / 'scene.json')
    nodes = {n['id']: n for n in scene['nodes']}
    assert nodes['car_porch/paving']['material'] == 't12-flagstone'
    flagstone = scene['materials']['t12-flagstone']
    assert flagstone['kind'] == 'paver' and flagstone['color'] == '#cbc6bc' and flagstone['alt'] == '#7a7975'
    assert flagstone['roughness'] == 0.68 and flagstone['tile_m'] == [1.4, 1.4]
    assert scene['materials']['t12-flagstone-plinth']['color'] == '#d7c9b4'

    # Raj Niwas Verandah untouched: Makrana marble + 14+ lotus tiles + color-harmonized honed warm-cream limestone verandah steps!
    assert nodes['verandah/wood-deck']['material'] == 't12-makrana'
    lotus_tiles = [n for n in nodes.values() if n['owner'] == 'verandah/raj-niwas']
    assert len({tuple(n['position']) for n in lotus_tiles}) >= 14
    assert nodes['verandah/porch-step']['material'] == 'vt-step-limestone'
    assert nodes['verandah/east-coping']['material'] == 'vt-step-limestone'

    # Both outside slopes carry continuous Warm Limestone skins + bedded stone ramp cheeks
    for ramp_id in ('north-vehicle-ramp', 'east-vehicle-ramp'):
        assert nodes[ramp_id]['material'] == 't12-flagstone-plinth'
        skins = [n for n in nodes.values() if n['owner'] == ramp_id and n['role'] == 'detail']
        assert len(skins) == 1 and skins[0]['material'] == 't12-flagstone'
        assert scene['assets'][skins[0]['asset']]['closed']

    # North, South & East perimeter gullies paved in terracotta red-hex (West 2'6" reclaimed into Ground Living & Baths!)
    for gid in ('north_gully', 'south_gully', 'east_setback'):
        assert nodes[f'{gid}/paving']['material'] == 't11-hex-red'


def test_interactive_sliders_gates_pooja_and_finishes():
    scene = read(HOME / 'scene.json')
    nodes = {n['id']: n for n in scene['nodes']}
    # Sliders in door_motion & vehicle/pedestrian gates in gate_model
    dm = scene['door_motion']
    for key in ('drawing_north_slider', 'drawing_west_slider'):
        assert key in dm
        for part in dm[key].get('parts', []) + dm[key].get('layers', []):
            assert set(part['ids']) <= nodes.keys()
    gates = {g['id']: g for g in scene.get('gate_model', [])}
    for key in ('north-vehicle-gate', 'east-vehicle-gate', 'ne-pedestrian-gate'):
        assert key in gates
        for part in gates[key].get('parts', []):
            assert set(part['ids']) <= nodes.keys()
    assert {c['id'] for c in scene['sliderControls']} == {'drawing_west_slider', 'drawing_north_slider', 'f2_terrace_sliders', 'all_sliders'}
    assert any(n['owner'] == 'pooja_room/mandir' for n in nodes.values())
    assert any(n['owner'] == 'kitchen_porch_window' and n['role'] == 'glass' for n in nodes.values())
    assert not any(n['owner'] == 'kitchen_porch_window/planter' for n in nodes.values())
    assert any(n['owner'] == 'u_study_meditation/zen-sanctuary' for n in nodes.values())
    for room in ('master_bedroom', 'u_master_bedroom', 'u_medium_bedroom'):
        assert nodes[f'{room}/mattress']['asset'] == 't12_private_tailored_pad'
        assert nodes[f'{room}/duvet']['asset'] == 't12_private_tailored_pad'
    assert any(n['owner'] == 's_office_tv_hall/exec-studio' for n in nodes.values())
    assert any(n['owner'] == 's_office_tv_hall/ceiling-fan' for n in nodes.values())
    assert any(n['owner'] == 's_sunset_balcony/pergola' for n in nodes.values())

    # Finishes menu completeness
    groups = {g['id']: g for g in scene['finishOptions']}
    assert {k: g['default'] for k, g in groups.items()} == {
        'lounge': 'pearl', 'floors': 'ivory', 'platform': 'cream', 'island': 'cream',
        'cabinets': 'original', 'wardrobes': 'sage', 'porch': 'flagstone', 'steps': 'gold',
    }
    for key, group in groups.items():
        for opt in group['options']:
            for n in opt.get('nodes', []):
                assert n['material'] in scene['materials'] and n['asset'] in scene['assets']


def test_all_four_sides_windows_viewer_assets_and_export_integrity():
    building = read(HOME / 'building.json')
    scene = read(HOME / 'scene.json')
    # Verify openings on all 4 exterior sides (North, East, South, West)
    ext_walls = {o['wall_ref'] for o in building['openings'] if o['kind'] == 'window'}
    assert 'y=4.0' in ext_walls and 'x=2.5' in ext_walls and 'y=37.5' in ext_walls and 'x=47.0' in ext_walls

    nodes = {n['id']: n for n in scene['nodes']}
    assert len(nodes) == len(scene['nodes'])
    # Ensure zero orphan base-scene slatted foyer-ceiling baffles remain in Ground Living Hall
    assert not any(n.get('role') == 'ceiling-feature' for n in nodes.values())
    assert 'u_en_suite/soaking-tub' in nodes and 'master_bath/vanity-cabinet' in nodes
    assert 'u_guest_bath/vanity-cabinet' in nodes and 'u_guest_bath/shower-glass' in nodes
    assert 'u_en_suite/linen-tower-base' in nodes
    assert 'u_family_gallery/foyer-console' in nodes
    # First-floor open terrace: ZERO hanging jhoola swing, ONLY 2 lounge chairs, and restrained short colorful pots (Villa Tirumala parity!)
    assert not any(str(n.get('owner', '')).startswith('u_large_terrace/jhoola') for n in nodes.values())
    f1_terrace_chairs = {str(n.get('owner', '')) for n in nodes.values() if n.get('floor') == 1 and str(n.get('owner', '')).startswith('u_large_terrace/pav-chair-')}
    assert len(f1_terrace_chairs) == 2
    f1_plants = [v for v in scene.get('vegetation', []) if v.get('floor') == 1]
    assert 6 <= len(f1_plants) <= 12 and all(v.get('species') != 'flower_clump' and v.get('scale', 1.0) <= 0.40 for v in f1_plants)
    f2_ter_plants = [v for v in scene.get('vegetation', []) if v.get('floor') == 2 and str(v.get('id', '')).startswith('va_f2_ter_')]
    assert len(f2_ter_plants) == 5 and all(v.get('scale', 1.0) <= 0.42 for v in f2_ter_plants)
    assert 'va-f1-master-terrace-return' in nodes
    # Zero cupboards/wardrobes inside F1 Guest Suite (`u_medium_bedroom`)!
    assert not any(
        str(n.get('owner', '')).split('/')[0] == 'u_medium_bedroom'
        and any(k in n['id'].lower() or k in str(n.get('owner', '')).lower() for k in ('wardrobe', 'cupboard', 'closet', 'credenza', 'cabinet', 'almirah'))
        for n in nodes.values()
    )
    for n in nodes.values():
        assert n['material'] in scene['materials'] and n['asset'] in scene['assets']
        assert min(n['scale']) > 0
        assert all(math.isfinite(v) for v in n['position'] + n['scale'] + n['rotation'])

    tour = (HOME / 'tour.html').read_text(encoding='utf-8')
    preview = (HOME / 'preview.html').read_text(encoding='utf-8')
    for key in scene['presentation']['cameraMenu']:
        assert f'"{key}"' in tour and f'value="{key}"' in preview
        assert (HOME / 'renders' / f'{key}.png').is_file()
    assert (GALLERY / 'thumbnails/villa-aurelia.png').read_bytes() == (HOME / 'renders/exterior.png').read_bytes()

    checks = read(HOME / 'export-checks.json')
    assert checks['glb']['status'] == 'trimesh_reimport_pass'
    assert checks['dxf']['status'] == 'ezdxf_reimport_pass'
    assert checks['ifc']['status'] == 'STEP_reference_check_pass'
    with zipfile.ZipFile(HOME / 'FloorForge-export.zip') as bundle:
        assert bundle.read('manifest.json') == (HOME / 'manifest.json').read_bytes()
        for name, digest in read(HOME / 'manifest.json')['files'].items():
            data = bundle.read(name)
            assert data == (HOME / name).read_bytes()
            assert hashlib.sha256(data).hexdigest() == digest


def test_zero_sconce_fin_curtain_bath_and_rug_overlaps():
    """End-to-end 3D overlap & containment guard for Villa Aurelia bedrooms, baths, meditation & facades."""
    building = read(HOME / 'building.json')
    scene = read(HOME / 'scene.json')
    nodes = scene['nodes']
    H = scene['floor_height']
    FT = 0.3048

    def aabb(n):
        px, py, pz = n['position']
        sx, sy, sz = n['scale']
        rx, ry, rz = n.get('rotation', [0, 0, 0])
        cx, sx_r = math.cos(rx), math.sin(rx)
        cy, sy_r = math.cos(ry), math.sin(ry)
        cz, sz_r = math.cos(rz), math.sin(rz)
        import numpy as np
        Rx = np.array([[1, 0, 0], [0, cx, -sx_r], [0, sx_r, cx]])
        Ry = np.array([[cy, 0, sy_r], [0, 1, 0], [-sy_r, 0, cy]])
        Rz = np.array([[cz, -sz_r, 0], [sz_r, cz, 0], [0, 0, 1]])
        R = Rz @ Ry @ Rx
        a = scene['assets'].get(n.get('asset'))
        if a and a.get('vertices'):
            verts = np.array(a['vertices'], dtype=float).reshape(-1, 3)
            vmin, vmax = verts.min(axis=0), verts.max(axis=0)
            corners = np.array([[x, y, z] for x in (vmin[0], vmax[0]) for y in (vmin[1], vmax[1]) for z in (vmin[2], vmax[2])])
            wc = ((corners * np.array([sx, sy, sz])) @ R.T) + np.array([px, py, pz])
            return tuple(float(v) for v in (*wc.min(axis=0), *wc.max(axis=0)))
        hx, hy, hz = abs(sx) / 2.0, abs(sy) / 2.0, abs(sz) / 2.0
        ex = abs(R[0, 0]) * hx + abs(R[0, 1]) * hy + abs(R[0, 2]) * hz
        ey = abs(R[1, 0]) * hx + abs(R[1, 1]) * hy + abs(R[1, 2]) * hz
        ez = abs(R[2, 0]) * hx + abs(R[2, 1]) * hy + abs(R[2, 2]) * hz
        return (px - ex, py - ey, pz - ez, px + ex, py + ey, pz + ez)

    def overlaps(a, b, tol=0.005):
        return (min(a[3], b[3]) - max(a[0], b[0]) > tol
                and min(a[4], b[4]) - max(a[1], b[1]) > tol
                and min(a[5], b[5]) - max(a[2], b[2]) > tol)

    boxes = [aabb(n) for n in nodes]
    # 1. Zero sconce vs fin overlaps
    fins = [(nodes[i], boxes[i]) for i in range(len(nodes)) if nodes[i].get('role') == 'fin']
    sconces = [(nodes[i], boxes[i]) for i in range(len(nodes)) if 'sconce' in str(nodes[i].get('owner', '')).lower()]
    for sn, sa in sconces:
        for fn, fa in fins:
            if sn['floor'] == fn['floor']:
                assert not overlaps(sa, fa, 0.002), f"Sconce {sn['owner']} overlaps fin {fn['owner']}"
    # 2. Zero bath faucet stem piercing ceramic vessel basin
    for bath in ('master_bath', 'powder_room', 'u_en_suite', 'u_guest_bath'):
        bn = [(nodes[i], boxes[i]) for i in range(len(nodes)) if str(nodes[i].get('owner', '')).split('/')[0] == bath]
        fl = bn[0][0]['floor']
        basins = [(n, b) for n, b in bn if n.get('material') == 'quartz_nano_white' and (b[2] - fl * H) >= 0.80 and (b[3] - b[0]) >= 0.25]
        stems = [(n, b) for n, b in bn if 'brass' in str(n.get('material', '')).lower() and (b[5] - b[2]) >= 0.06 and (b[5] - fl * H) >= 0.91 and (b[2] - fl * H) <= 1.04]
        for b_n, ba in basins:
            for s_n, sa in stems:
                assert not overlaps(ba, sa, 0.005), f"Bath {bath} faucet {s_n['id']} pierces basin {b_n['id']}"
    # 3. SW Guest Suite rug & nightstands strictly inside u_medium_bedroom clear polygon (zero bleed into u_guest_bath)
    from shapely.geometry import Polygon as ShpPoly, box as shp_box
    guest_poly = ShpPoly([[p[0] / 1000.0, p[1] / 1000.0] for p in next(s for s in building['spaces'] if s['id'] == 'u_medium_bedroom')['clear']])
    for i, n in enumerate(nodes):
        if n.get('floor') == 1 and str(n.get('owner', '')).split('/')[0] == 'u_medium_bedroom' and n.get('role') in ('rug', 'furniture', 'fixture'):
            a = boxes[i]
            assert shp_box(a[0], a[1], a[3], a[4]).difference(guest_poly.buffer(-0.02)).area < 0.004, f"u_medium_bedroom overflow: {n['id']}"
    # 4. SE Meditation deck leaves >= 2.5 ft clear promenade in front of East & North sliders
    plat = next(boxes[i] for i, n in enumerate(nodes) if n['id'] == 'u_study_meditation/platform')
    x_max_ft = 50.0 - plat[1] / FT
    y_min_ft = 40.0 - plat[3] / FT
    assert (43.5 - x_max_ft) >= 2.5 and (y_min_ft - 18.5) >= 2.5
    # 5. All bedroom drapes use 3D pleated wave drapes
    assert any(n.get('asset') == 't12_private_drape' and str(n.get('owner', '')).startswith('u_master_bedroom') for n in nodes)


def test_vertex_accurate_3d_overlap_regression():
    """Vertex-accurate 3D AABB regression test guarding shower niches, faucets/mirrors, verandah, sofas & curtains."""
    import numpy as np

    scene = read(HOME / 'scene.json')
    assets = scene['assets']
    nodes = scene['nodes']
    H = scene['floor_height']

    def vertex_aabb(n):
        px, py, pz = n['position']
        sx, sy, sz = n['scale']
        rx, ry, rz = n.get('rotation', [0.0, 0.0, 0.0])
        cx, sx_r = math.cos(rx), math.sin(rx)
        cy, sy_r = math.cos(ry), math.sin(ry)
        cz, sz_r = math.cos(rz), math.sin(rz)
        Rx = np.array([[1, 0, 0], [0, cx, -sx_r], [0, sx_r, cx]])
        Ry = np.array([[cy, 0, sy_r], [0, 1, 0], [-sy_r, 0, cy]])
        Rz = np.array([[cz, -sz_r, 0], [sz_r, cz, 0], [0, 0, 1]])
        R = Rz @ Ry @ Rx
        a = assets.get(n.get('asset'))
        if a and a.get('vertices'):
            verts = np.array(a['vertices'], dtype=float).reshape(-1, 3)
            wc = ((verts * np.array([sx, sy, sz])) @ R.T) + np.array([px, py, pz])
            return tuple(float(v) for v in (*wc.min(axis=0), *wc.max(axis=0)))
        hx, hy, hz = abs(sx) / 2.0, abs(sy) / 2.0, abs(sz) / 2.0
        ex = abs(R[0, 0]) * hx + abs(R[0, 1]) * hy + abs(R[0, 2]) * hz
        ey = abs(R[1, 0]) * hx + abs(R[1, 1]) * hy + abs(R[1, 2]) * hz
        ez = abs(R[2, 0]) * hx + abs(R[2, 1]) * hy + abs(R[2, 2]) * hz
        return (px - ex, py - ey, pz - ez, px + ex, py + ey, pz + ez)

    def overlaps(a, b, tol=0.002):
        return (min(a[3], b[3]) - max(a[0], b[0]) > tol
                and min(a[4], b[4]) - max(a[1], b[1]) > tol
                and min(a[5], b[5]) - max(a[2], b[2]) > tol)

    def xy_gap(a, b):
        dx = max(0.0, max(a[0] - b[3], b[0] - a[3]))
        dy = max(0.0, max(a[1] - b[4], b[1] - a[4]))
        return math.hypot(dx, dy)

    boxes = [vertex_aabb(n) for n in nodes]
    by_id = {n['id']: (n, boxes[i]) for i, n in enumerate(nodes)}

    # 1. Shower slider bar / mixer plate vs recessed backlit shampoo niche & bottles in all spa baths
    for bath in ('master_bath', 'u_en_suite', 'u_guest_bath'):
        bar_n, bar_b = by_id[f'{bath}/shower-slider-bar']
        mix_n, mix_b = by_id[f'{bath}/shower-mixer']
        assert not overlaps(bar_b, mix_b), f'{bath}: slider bar overlaps mixer plate'
        bar_hardware = [
            by_id[f'{bath}/shower-bar-mount-0'][1],
            by_id[f'{bath}/shower-bar-mount-1'][1],
            by_id[f'{bath}/shower-handheld-cradle'][1],
            by_id[f'{bath}/shower-handheld-wand'][1],
        ]
        niche_ids = [
            f'{bath}/shower-niche-shelf', f'{bath}/shower-niche-back',
            f'{bath}/shower-niche-jamb-e', f'{bath}/shower-niche-jamb-w',
            f'{bath}/shower-niche-top', f'{bath}/shower-niche-led',
            f'{bath}/shower-niche-bottle-0', f'{bath}/shower-niche-bottle-1',
        ]
        niche_items = [by_id[nid] for nid in niche_ids]
        wall_b = by_id[f'{bath}/shower-wall'][1]
        for hb in bar_hardware:
            assert not overlaps(hb, wall_b), f'{bath}: bar hardware overlaps shower-wall'
            assert not overlaps(hb, bar_b), f'{bath}: bar hardware overlaps slider bar'
            assert not overlaps(hb, mix_b), f'{bath}: bar hardware overlaps mixer plate'
        for nid, (_, nb) in zip(niche_ids, niche_items):
            assert not overlaps(bar_b, nb), f'{bath}: slider bar overlaps {nid}'
            assert not overlaps(mix_b, nb), f'{bath}: mixer plate overlaps {nid}'
            assert all(not overlaps(hb, nb) for hb in bar_hardware), f'{bath}: bar hardware overlaps {nid}'
            assert nb[1] - mix_b[4] >= 0.10, f'{bath}: horizontal gap {nid} to mixer < 10 cm'
        for idx, (_, nb) in enumerate(niche_items):
            assert not overlaps(wall_b, nb), f'{bath}: shower-wall overlaps {niche_ids[idx]}'
            for jdx in range(idx + 1, len(niche_items)):
                assert not overlaps(nb, niche_items[jdx][1]), f'{bath}: {niche_ids[idx]} overlaps {niche_ids[jdx]}'
    # Soaking tub vs freestanding floor filler base
    tub_b = by_id['u_en_suite/soaking-tub'][1]
    for i, n in enumerate(nodes):
        if n.get('owner') == 'u_en_suite' and n.get('role') == 'fixture' and 'brass' in n['material'] and boxes[i][5] < H + 0.12:
            assert not overlaps(tub_b, boxes[i]), f"u_en_suite tub overlaps floor filler base {n['id']}"

    # 2. Wall/deck faucets vs mirror glow/frame/glass & ceramic vessel basins in ALL bathrooms
    for bath in ('master_bath', 'powder_room', 'u_en_suite', 'u_guest_bath'):
        bn = [(nodes[i], boxes[i]) for i in range(len(nodes)) if str(nodes[i].get('owner', '')).split('/')[0] == bath]
        fl = bn[0][0]['floor']
        mirrors = [
            (n, b) for n, b in bn
            if ('mirror' in n['id'] or n['material'] == 'va-mirror'
                or (n['role'] in ('cove', 'detail') and b[2] >= fl * H + 1.10 and (b[5] - b[2]) >= 0.70))
        ]
        basins = [
            (n, b) for n, b in bn
            if n['material'] == 'quartz_nano_white' and (b[2] - fl * H) >= 0.80 and (b[3] - b[0]) >= 0.25
        ]
        faucets = [
            (n, b) for n, b in bn
            if 'brass' in n['material'] and n['role'] == 'detail'
            and (b[5] - fl * H) >= 0.96 and (b[2] - fl * H) <= 1.12
            and not n['id'].endswith('mirror-frame') and (b[5] - b[2]) <= 0.35
        ]
        assert mirrors and basins and faucets, f'{bath}: missing mirror/basin/faucet nodes'
        for fn, fb in faucets:
            for mn, mb in mirrors:
                assert not overlaps(fb, mb), f"{bath}: faucet {fn['id']} overlaps mirror {mn['id']}"
            for bsn, bb in basins:
                if (fb[5] - fb[2]) >= 0.06 and (fb[2] - fl * H) <= 1.04:
                    assert not overlaps(fb, bb), f"{bath}: faucet {fn['id']} pierces basin {bsn['id']}"
    # Explicit >= 3.5 cm plaster gap above u_guest_bath escutcheon AND >= 2.5 cm vertical clearance above deck faucets
    esc_b = by_id['u_guest_bath/faucet-escutcheon-0'][1]
    mglow_b = by_id['u_guest_bath/mirror-glow'][1]
    assert mglow_b[2] - esc_b[5] >= 0.035
    for bath in ('master_bath', 'u_en_suite'):
        stem_b = by_id[f'{bath}/faucet-stem-0'][1]
        bath_glow_b = by_id[f'{bath}/mirror-glow'][1]
        assert bath_glow_b[2] - stem_b[5] >= 0.025, f'{bath}: deck faucet too close vertically to mirror-glow'

    # 3. Verandah lounge chairs vs drinks stand (>= 5 cm air gap, zero overlap)
    stand_nodes = [(nodes[i], boxes[i]) for i in range(len(nodes)) if nodes[i].get('owner') == 'verandah/drinks-stand']
    assert stand_nodes
    for chair_owner in ('verandah/chair-w', 'verandah/chair-e', 'verandah/jhoola'):
        ch_nodes = [(nodes[i], boxes[i]) for i in range(len(nodes)) if nodes[i].get('owner') == chair_owner]
        assert ch_nodes
        min_gap = min(xy_gap(sb, cb) for _, sb in stand_nodes for _, cb in ch_nodes)
        assert min_gap >= 0.05, f'verandah/drinks-stand too close to {chair_owner}: gap={min_gap:.3f}m'
        for sn, sb in stand_nodes:
            for cn, cb in ch_nodes:
                assert not overlaps(sb, cb), f"{sn['id']} overlaps {cn['id']}"

    # 4. Sofas vs curtains and sofas vs adjacent accent chairs & coffee tables across all floors
    sofa_nodes = [(nodes[i], boxes[i]) for i in range(len(nodes)) if 'sofa' in str(nodes[i].get('owner', ''))]
    curtain_nodes = [(nodes[i], boxes[i]) for i in range(len(nodes)) if nodes[i].get('role') == 'curtain']
    chair_nodes = [(nodes[i], boxes[i]) for i in range(len(nodes)) if 'chair' in str(nodes[i].get('owner', ''))]
    for sn, sb in sofa_nodes:
        for cn, cb in curtain_nodes:
            if sn['floor'] == cn['floor']:
                assert not overlaps(sb, cb), f"Sofa {sn['owner']} overlaps curtain {cn['owner']}"
        for chn, chb in chair_nodes:
            if sn['floor'] == chn['floor']:
                assert not overlaps(sb, chb), f"Sofa {sn['owner']} overlaps chair {chn['owner']}"
    # F2 coastal sofa vs accent chair (>= 15 cm separation) & vs coffee table (zero overlap)
    f2_sofa = [boxes[i] for i, n in enumerate(nodes) if n.get('owner') == 's_office_tv_hall/lounge-sofa']
    f2_chair = [boxes[i] for i, n in enumerate(nodes) if n.get('owner') == 's_office_tv_hall/accent-chair']
    f2_table = [boxes[i] for i, n in enumerate(nodes) if n.get('owner') == 's_office_tv_hall/coffee-table']
    assert min(xy_gap(a, b) for a in f2_sofa for b in f2_chair) >= 0.15
    assert not any(overlaps(a, b) for a in f2_sofa for b in f2_table)

    # 5. General cross-owner zero-overlap across ALL furniture/curtain/decor on all floors (catches F2 terrace chairs/tables etc.)
    furn_idxs = [i for i, n in enumerate(nodes) if n.get('role') in ('furniture', 'curtain', 'decor')]
    for ii in range(len(furn_idxs)):
        i = furn_idxs[ii]
        n1, b1 = nodes[i], boxes[i]
        o1 = str(n1.get('owner', ''))
        for jj in range(ii + 1, len(furn_idxs)):
            j = furn_idxs[jj]
            n2, b2 = nodes[j], boxes[j]
            if n1['floor'] != n2['floor']:
                continue
            o2 = str(n2.get('owner', ''))
            if o1 == o2:
                continue
            # Intentional flush wardrobe doors mounted on their own carcass
            if (o1.endswith('/doors') and o2 == o1[:-6]) or (o2.endswith('/doors') and o1 == o2[:-6]):
                continue
            assert not overlaps(b1, b2, 0.002), f"F{n1['floor']} overlap: {o1} ({n1['id']}) x {o2} ({n2['id']})"

    # 6. Zero wall embeds for dressing wardrobe, credenza & F2 credenza, zero stair/atrium railing collision, zero door-leaf hits, zero pooja/urn-kerb overlaps
    assert not overlaps(by_id['u_dressing/wardrobe-0'][1], by_id['f-wall-3/0'][1], 0.005)
    assert not overlaps(by_id['u_master_bedroom/east-credenza'][1], by_id['f-wall-5/0'][1], 0.005)
    assert not overlaps(by_id['s_office_tv_hall/credenza'][1], by_id['s-wall-6/0'][1], 0.005)
    door_nodes = [(nodes[i], boxes[i]) for i in range(len(nodes)) if nodes[i].get('role') == 'door']
    for dn, db in door_nodes:
        for i, n in enumerate(nodes):
            if n['floor'] == dn['floor'] and str(n.get('owner', '')).split('/')[0] in ('u_medium_bedroom', 'u_guest_bath', 'u_en_suite', 'u_master_bedroom'):
                if n.get('role') in ('furniture', 'fixture', 'decor'):
                    assert not overlaps(db, boxes[i], 0.005), f"Door {dn['owner']} collides with {n['id']}"
    stair_railing = [boxes[i] for i, n in enumerate(nodes) if n.get('floor') == 1 and n.get('owner') == 'stair-1' and n.get('role') == 'railing']
    atrium_railing = [boxes[i] for i, n in enumerate(nodes) if n.get('floor') == 1 and n.get('owner') == 'u_open_to_below' and n.get('role') == 'railing']
    assert not any(overlaps(a, b, 0.002) for a in stair_railing for b in atrium_railing)
    mandir_nodes = [boxes[i] for i, n in enumerate(nodes) if n.get('owner') == 'pooja_room/mandir']
    assert not any(overlaps(by_id['pooja_room/jaali-back'][1], b, 0.002) for b in mandir_nodes)
    assert not any(overlaps(by_id['pooja_room/jaali-glow'][1], b, 0.002) for b in mandir_nodes)
    kerbs = [by_id[f'verandah/lawn-kerb-{k}'][1] for k in (0, 1)]
    urns = [boxes[i] for i, n in enumerate(nodes) if str(n.get('owner', '')).startswith('va_urn_')]
    assert not any(overlaps(kb, ub, 0.002) for kb in kerbs for ub in urns)
    # No spherical green-balloon flower_clump in elevated parapet/flower boxes
    for veg in scene.get('vegetation', []):
        vid = str(veg.get('id', ''))
        if any(tag in vid for tag in ('_n_ver_', '_n_alley_', '_e_wall_', '_ter_f')):
            assert veg.get('species') != 'flower_clump', f'Elevated flower box {vid} uses spherical flower_clump'


def test_pooja_between_drawing_and_kitchen_clean_stairs_and_heritage_parity():
    """Verify relocated Pooja Mandir (between Drawing Room & Kitchen/Dining with Dining/Kitchen entry),
    zero South stair windows + luxury East stair windows, clean white stair carriages, exterior-only
    South shadow drips, and Subtle Heritage-Modern boundary walls, gates & ramp kerbs."""
    building = read(HOME / 'building.json')
    scene = read(HOME / 'scene.json')
    nodes = scene['nodes']
    assets = scene['assets']
    by_id = {n['id']: n for n in nodes}
    openings = {o['id']: o for o in building['openings']}
    spaces = {s['id']: s for s in building['spaces']}

    # 1. Pooja Mandir sits strictly between Drawing Room (y=9..15.5) & Kitchen/Dining (y=21+), entered from y=21.0
    assert spaces['pooja_room']['x_ft'] == [33.0, 39.0] and spaces['pooja_room']['y_ft'] == [15.5, 21.0]
    assert openings['pooja_door']['wall_ref'] == 'y=21.0'
    assert set(openings['pooja_door']['connects']) == {'pooja_room', 'kitchen'}
    assert 'drawing_north_window' in openings and 'pooja_east_window' in openings

    # 2. Zero South staircase windows + luxury East staircase windows on F1 & F2 + fluted-teak South stair feature wall
    for old_w in ('stair_south_window', 'ff_stair_south_window', 'sf_stair_south_window'):
        assert old_w not in openings
    assert openings['ff_stair_east_window']['wall_ref'] == 'x=33.0'
    assert openings['sf_stair_east_window']['wall_ref'] == 'x=29.5'
    assert 'u_stair/south-feature-back' in by_id

    def box_x_y_z(n):
        ak = n.get('asset')
        if ak and ak in assets and assets[ak].get('vertices'):
            pts = assets[ak]['vertices']
            p = n.get('position', [0, 0, 0])
            sc = n.get('scale', [1, 1, 1])
            xs = [v[0] * sc[0] + p[0] for v in pts]
            ys = [v[1] * sc[1] + p[1] for v in pts]
            zs = [v[2] * sc[2] + p[2] for v in pts]
            return (min(xs), max(xs), min(ys), max(ys), min(zs), max(zs))
        p = n['position']
        sc = n['scale']
        return (p[0] - 0.5 * sc[0], p[0] + 0.5 * sc[0],
                p[1] - 0.5 * sc[1], p[1] + 0.5 * sc[1],
                p[2] - 0.5 * sc[2], p[2] + 0.5 * sc[2])

    # 3. Clean white stair carriages, zero golden return strips, zero Flight-3 top Z-fighting
    for n in nodes:
        assert not (n['id'].startswith(('stair-0/', 'stair-1/')) and n['id'].endswith('-body-return')), n['id']
    for grp in scene.get('finishOptions', []):
        for opt in grp.get('options', []):
            for n in opt.get('nodes', []):
                assert not (n['id'].startswith(('stair-0/', 'stair-1/')) and n['id'].endswith('-body-return')), n['id']
    for pref in ('stair-0/', 'stair-1/'):
        for nid in (f'{pref}f2-waist-slab', f'{pref}f3-waist-slab', f'{pref}f3-top-riser', f'{pref}f3-ceiling-seal'):
            assert by_id[nid]['material'] == 't12-whitewash', nid
        for n in nodes:
            nid = n['id']
            if not nid.startswith(pref):
                continue
            b = box_x_y_z(n)
            if nid.endswith('-body'):
                assert n['material'] == 't12-whitewash', nid
            if nid.endswith(('-tread', '-body')):
                if '/f2-tread-' in nid:
                    assert b[1] <= 1.748, f'{nid} protrudes past white guard shoe: x1={b[1]:.4f}'
                elif '/f3-tread-' in nid:
                    assert b[2] >= 8.614, f'{nid} protrudes past F3 white guard shoe: y0={b[2]:.4f}'
                    if '/f3-tread-4-' in nid:
                        assert b[1] <= 2.882, f'{nid} touches Flight 3 ceiling edge: x1={b[1]:.4f}'
                elif '/f1-tread-' in nid:
                    assert b[3] <= 6.168, f'{nid} protrudes past F1 white guard shoe: y1={b[3]:.4f}'

    # 4. Exterior-only South shadow drips (never bleed inside South stair wall at X = 0.762 m!)
    for drip_id in ('va-drip-f1-3', 'va-drip-f2-2'):
        assert box_x_y_z(by_id[drip_id])[1] <= 0.705, f'{drip_id} leaks inside South wall!'

    # 5. Subtle Heritage-Modern boundary jaali, crisp white plinth, off-white/teak gates & ramp kerbs
    assert by_id['va-house-plinth']['material'] == 't12-whitewash'
    assert any(str(n.get('owner', '')).startswith('va-heritage/east-bay-') and str(n.get('owner', '')).endswith('/jaali') for n in nodes)
    assert any(str(n.get('owner', '')).startswith('va-heritage/north-gully-bay-') and str(n.get('owner', '')).endswith('/jaali') for n in nodes)
    assert 'north-ramp-kerb-0' in by_id and 'east-ramp-kerb-0' in by_id
    assert by_id['north-vehicle-gate-kick-plate']['material'] == 'vt-gate-panel'
    assert by_id['east-vehicle-gate-kick-plate']['material'] == 'vt-gate-panel'
    assert 'va-porch/kitchen-dado' in by_id
    for si in range(3):
        assert by_id[f'va-ped-step-{si}']['material'] == 'vt-step-limestone'
        assert by_id[f'va-ped-step-riser-{si}']['material'] == 'vt-step-riser'
    assert not any(
        n.get('role') == 'post' and n.get('material') == 'bp2-charcoal'
        and str(n.get('owner', '')).startswith(('verandah/col-', 'u_large_terrace/col-'))
        for n in nodes
    ), 'Verandah columns should use crisp white shoes/caps matching Villa Tirumala'

    # 6. Optimized Ground Living Hall: zero center sofa, flush x=6.0' wet wall, extended Drawing Room, proud framed art!
    assert 'living_hall/nw-sofa' not in by_id
    assert 'living_hall/main-sofa' in {n['owner'] for n in nodes}
    assert openings['drawing_west_slider']['wall_ref'] == 'x=24.0'
    assert openings['powder_room_door']['wall_ref'] == 'x=6.0'
    assert openings['main_double_doors']['span_ft'] == [17.25, 21.25]
    assert 'living_hall/gallery-art-frame' in by_id and 's_lobby_passage/art-frame' in by_id
    assert 'living_hall/art-frame' in by_id and 'drawing_room/art-frame' in by_id



