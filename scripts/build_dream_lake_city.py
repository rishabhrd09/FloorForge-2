#!/usr/bin/env python3
"""Build the standalone ``dream-lake-city`` flagship gallery sample.

Dream Lake City evolves Bungalow Lake City into a calm, family-friendly open world and cinema studio:
new walk-in luxury bungalows, a Vrindavan Krishna Mandir precinct, living Royal Mahals, gentle vehicles,
a multicultural resident cast, a wholesome quest book and a camera-path studio.

Isolation guarantees
--------------------
* Nothing under ``examples/gallery/bungalow-lake-city`` (or any other sample) is written. The four approved
  flagship house packs are *read* from the committed Bungalow Lake City cache, never re-baked.
* The catalog registration is append-only and position-stable.

Usage:
    python scripts/build_dream_lake_city.py            # write the sample
    python scripts/build_dream_lake_city.py --check    # validate only (writes nothing)
"""
from __future__ import annotations

import copy
import hashlib
import io
import json
import shutil
import sys
import tempfile
from pathlib import Path

import trimesh

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import scripts.build_bungalow_lake_city as base  # noqa: E402
from floorforge import BANNER, __version__  # noqa: E402
from floorforge.drawings import dxf_export, make_sheets, pdf_sheets, svg_sheet  # noqa: E402
from floorforge.dream_bungalow_kit import interior_json  # noqa: E402
from floorforge.dream_bungalows import build_dream_bungalow_pack  # noqa: E402
from floorforge.dream_lake_city_layout import (  # noqa: E402
    FLAGSHIP_DESIGNS, NEW_DESIGNS, SLUG, TITLE, build_dream_lake_city_spec, dream_masterplan_svg,
    validate_dream_lake_city_spec,
)
from floorforge.exterior import exterior_review  # noqa: E402
from floorforge.ifc_export import export_ifc  # noqa: E402
from floorforge.intent import fuse  # noqa: E402
from floorforge.model import canonical, sha  # noqa: E402
from floorforge.pipeline import deterministic_zip, kernel_hash, preview_html, runtime_versions  # noqa: E402
from floorforge.scene import glb_bytes  # noqa: E402

STYLE_LABEL = 'Dream Lake City · Family-Friendly Open World & Cinema Studio'
DESCRIPTION = (
    'Flagship evolution of Bungalow Lake City into a calm, wholesome open-world life & exploration sample and '
    'cinema-grade animation studio. Swiss/European alpine lake-town elegance fused with Indian royal heritage: the four '
    'approved walk-in flagship houses (Bungalow Part 2, The Grand 40×60 Limestone Villa, Villa Azure Coastal, Villa Aurelia) '
    'at exact fidelity plus four new walk-in luxury bungalows — Kamal Niwas lotus-courtyard haveli, Villa Serenissima Lake '
    'Como palladian villa, Akasha Sky Pavilion and the Alpenrose Swiss lakehouse — on the new Thun Lakeview Avenue and open '
    'lake-heart plots. A Vrindavan-inspired Krishna Mandir precinct (Makrana-marble shikhara, mandapa, brass bells, stepped '
    'lotus kund, Yamuna ghat, kadamba & champa groves, peacocks) and living Royal Mahals (Raj Niwas, Surya Mahal) form the '
    'cultural heart, with a switchable painterly Vrindavan story mode featuring a respectful Bal Krishna and Balram. Walk or '
    'ride a scooter, bicycle, electric garden cart, rowing boat or the sakura tram; meet a calm multicultural cast; enjoy '
    'scenic deliveries, golden-hour postcard quests, diya and temple-bell rituals and peaceful tours; and direct films with '
    'postcard cameras, rail / orbit / dolly paths, a keyframe timeline and one-click Clean Cinema Mode. 100% family-friendly: '
    'zero violence, zero crime, zero adult content.'
)
BASE_SLUG = base.SLUG
BASE_ASSETS = ROOT / 'examples/gallery' / BASE_SLUG / 'assets'
SHARED_ASSET_DIRS = ('audio', 'sky', 'terrain', 'textures')


def load_flagship_pack() -> dict:
    """Committed, approved flagship house packs (read-only: Bungalow Lake City's cache is never rewritten)."""
    pack = json.loads((BASE_ASSETS / 'villas/showcase-villas.json').read_text(encoding='utf-8'))
    missing = set(FLAGSHIP_DESIGNS) - set(pack['villas'])
    if missing:
        raise RuntimeError(f'Flagship house packs missing from the approved cache: {sorted(missing)}')
    return pack


def build_data():
    """Complete validated project, building, review, report and scene for Dream Lake City."""
    orig_pack = base.build_showcase_villas_pack
    base.build_showcase_villas_pack = load_flagship_pack
    try:
        p, intent, b, review, report, scene, stats = base.build_data()
    finally:
        base.build_showcase_villas_pack = orig_pack

    p = copy.deepcopy(p)
    p['brief']['title'] = TITLE
    intent = fuse(copy.deepcopy(p))
    plan_hash = intent['planHash']
    for doc in (b, review, report, scene):
        doc['planHash'] = plan_hash
    b['brief']['title'] = TITLE

    flagship = scene['lakeCityWorld']['showcaseVillas']
    new_villas, new_interiors = build_dream_bungalow_pack()
    if set(new_villas) != set(NEW_DESIGNS):
        raise RuntimeError(f'New bungalow designs mismatch: {sorted(new_villas)} != {sorted(NEW_DESIGNS)}')
    pack = {'schema': flagship['schema'], 'villas': {**flagship['villas'], **new_villas}}

    spec = build_dream_lake_city_spec(pack['villas'])
    check = validate_dream_lake_city_spec(spec)
    if not check['ok']:
        raise RuntimeError('Dream Lake City layout validation failed:\n  - ' + '\n  - '.join(check['errors']))
    spec['assetsBase'] = 'assets'
    spec['showcaseVillas'] = pack
    scene['lakeCityWorld'] = spec
    scene['cameras']['hero'] = {'position': spec['defaultHero']['eye'], 'target': spec['defaultHero']['target'], 'fov': spec['defaultHero']['fov']}
    vr = spec['dream']['vrindavan']
    scene['cameras']['vrindavan'] = {'position': [138.0, vr['axisY'], 3.2], 'target': [vr['mandir']['center'][0] + 6, vr['axisY'], 7.5], 'fov': 46}

    stats = dict(stats)
    stats['city_counts'] = check['counts']
    stats['dream'] = {
        'newDesigns': {slug: {'tris': v['tris'], 'interiorTris': v['interiorStats']['tris'], 'footprint': v['footprint'], 'height': v['height']}
                       for slug, v in new_villas.items()},
    }
    return p, intent, b, review, report, scene, stats, new_interiors


def _sync_assets(dest: Path, scene: dict, new_interiors: dict) -> dict:
    """Standalone asset pack: shared lookdev binaries are byte-identical copies of the Bungalow Lake City pack
    (deduplicated by Git LFS), the villa packs are Dream Lake City's own."""
    assets = dest / 'assets'
    copied = 0
    for sub in SHARED_ASSET_DIRS:
        for src in sorted((BASE_ASSETS / sub).rglob('*')):
            if not src.is_file():
                continue
            out = assets / src.relative_to(BASE_ASSETS)
            if not out.exists() or out.stat().st_size != src.stat().st_size or out.read_bytes() != src.read_bytes():
                out.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(src, out)
                copied += 1
    manifest = json.loads((BASE_ASSETS / 'manifest.json').read_text(encoding='utf-8'))
    manifest['notes'] = (f'Optional progressive HTTP asset pack for {SLUG}; offline file:// preview.html uses the built-in procedural '
                         'fallback. Lookdev binaries are shared byte-for-byte with bungalow-lake-city.')
    (assets / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')

    villas_dir = assets / 'villas'
    (villas_dir / 'interiors').mkdir(parents=True, exist_ok=True)
    (villas_dir / 'showcase-villas.json').write_text(
        json.dumps(scene['lakeCityWorld']['showcaseVillas'], separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
    for slug in FLAGSHIP_DESIGNS:
        src = BASE_ASSETS / 'villas/interiors' / f'{slug}.json'
        if src.exists():
            shutil.copyfile(src, villas_dir / 'interiors' / src.name)
    for slug, payload in new_interiors.items():
        (villas_dir / 'interiors' / f'{slug}.json').write_text(interior_json(payload), encoding='utf-8')
    return {'sharedFilesCopied': copied, 'interiors': sorted(f.stem for f in (villas_dir / 'interiors').glob('*.json'))}


def _write_specifications_and_guide(dest: Path, b: dict, scene: dict, stats: dict) -> None:
    spec = scene['lakeCityWorld']
    d = spec['dream']
    garden, living = d['vrindavan']['sanctuary'], d['vrindavan']['living']
    city = stats['city_counts']
    packs = spec['showcaseVillas']['villas']
    homes = [{k: h[k] for k in ('id', 'title', 'design', 'district', 'boundary', 'flagship', 'isNew') if k in h} for h in d['homes']]
    doc = {
        'title': TITLE, 'subtitle': STYLE_LABEL, 'basedOnSample': BASE_SLUG, 'planHash': b['planHash'],
        'contentPolicy': d['contentPolicy'], 'carFree': True, 'hasAsphaltRoads': False, 'cityCounts': city,
        'flagshipHouses': [packs[s]['title'] + ' — ' + packs[s]['subtitle'] for s in FLAGSHIP_DESIGNS],
        'newBungalows': [{'id': s, 'title': packs[s]['title'], 'subtitle': packs[s]['subtitle'], 'footprintM': packs[s]['footprint'],
                          'heightM': packs[s]['height'], 'walkFloors': [f.get('label') for f in packs[s]['walkFloors']]} for s in NEW_DESIGNS],
        'homes': homes,
        'culturalHeart': {'vrindavan': d['vrindavan']['name'], 'mandir': d['vrindavan']['mandir']['name'],
                          'livingMahals': ['Raj Niwas', 'Surya Mahal'],
                          'sanctuary': {'name': garden['name'], 'features': garden['features']},
                          'livingAvatars': {'people': len(living['people']), 'herds': len(living['herds']), 'flocks': len(living['flocks']),
                                            'onByDefault': living['defaultVisible'], 'toggle': 'Avatars button (HUD bar and Play drawer) or X'}},
        'cast': [{k: c[k] for k in ('name', 'heritage', 'ageBand', 'activity')} for c in d['cast']],
        'quests': [{k: q[k] for k in ('id', 'kind', 'chapter', 'title', 'brief')} for q in d['quests']],
        'atmospheres': [a['label'] for a in d['atmospheres']],
        'cinema': {'postcards': len(d['cinema']['postcardIds']), 'rails': [r['label'] for r in d['cinema']['rails']], 'export': d['cinema']['export']},
        'uiDrawers': ['Play & Explore', 'Atmosphere & Modes', 'City & Homes', 'Cinema & Animation Studio'],
        'interactiveControls': {
            '1-4 / Tab': 'Open the drawers: Play & Explore, Atmosphere & Modes, City & Homes, Cinema & Animation Studio',
            'V': 'Walk as the avatar (third / first person)', 'G': 'Ride the Activa scooter', 'J': 'Ride the lakeside bicycle',
            'U': 'Drive the electric garden cart', 'B': 'Row / cruise the boat', 'T': 'Ride the sakura tram',
            'E': 'Interact: sit, ring a bell, float a diya, greet a neighbour, mount / dismount',
            'M': 'Free Roam <-> Challenge Mode', 'Q': 'Quest book', 'F': 'Take a photograph (photo quests)',
            'O': 'Vrindavan story mode', 'X': 'Avatars on / off (the living Vrindavan and Gokul)', 'Z': 'Clean Cinema Mode (hide all UI; Esc returns)',
            'R': 'Monsoon rain', 'I': 'Glacier winter & Christmas', 'K': 'Diwali', 'N': 'Aurora',
            'C': 'Cycle camera', 'P': 'Switch avatar',
        },
        'performanceBudgets': {'coldFirstFrameSeconds': 4.0, 'targetFps': 60, 'p95FrameMs': 16.7, 'drawCalls': 300, 'peakGlVramMB': 512,
                               'midRideShaderCompiles': 0, 'consoleErrors': 0},
    }
    (dest / 'specifications.json').write_text(json.dumps(doc, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')

    lines = [
        f'# {TITLE}', '', f'*{STYLE_LABEL}*', '', DESCRIPTION, '',
        '> **Content policy:** 100% family-friendly and sober. No violence, no crime, no weapons, no adult content — every quest is a calm,',
        '> real-life activity (a delivery, a photograph, a ritual, a scenic tour).', '',
        '## The city', '',
        f"- **{city['totalHomesWithHero']} homes**: the four approved flagship walk-in houses at exact fidelity, plus {city['newBungalowDesigns']} new designs on {city['newBungalowPlots']} plots.",
        '- **Boundary discipline**: lake-heart centre rows stay open and boundary-free; avenues and outer rows carry compound walls with glowing gate piers, wall planters and wide-open walk-in gates linked to the promenades.',
        '- **Thun Lakeview Avenue** (new): Kamal Niwas, Villa Serenissima and Akasha Sky Pavilion, with rear lawns running down to Lago Thun.',
        '- **Vrindavan Dham** (new): torana gate, Kamal Kund stepped lotus tank, Shri Radha-Krishna Mandir (mandapa, sanctum, shikhara), parikrama, Yamuna ghat on Lago Brienz, kadamba and champa groves, jhula, tulsi vrindavan, peacocks and a gau-seva meadow.',
        f"- **{garden['name']}** (new): {', '.join(garden['features'])}; it lies between the dham and Gokul, on the parikrama.",
        f"- **Living Gokul and Vrindavan** (new): {len(living['people'])} people in classical dress, Gir, Sahiwal and Tharparkar cows with their calves, and fanning peacocks, "
        'at work and play around the Nand Bhavan courtyard, the Lotus Talab, the lane and the falls. They are there when the city opens; the **Avatars** button (or X) clears them and costs nothing while off. '
        'Their faces are sculpted one by one, eyes blink and turn to a visitor, hands really hold what they carry, and hair, cloth and garlands swing and settle in the same wind that moves the grass.',
        '- **Living Royal Mahals**: Raj Niwas and Surya Mahal dressed with courtyard fountains, evening lanterns and garlanded galleries.', '',
        '## New bungalows', '',
    ]
    for s in NEW_DESIGNS:
        v = packs[s]
        lines.append(f"- **{v['title']}** — {v['subtitle']} ({v['footprint'][0]:.1f} × {v['footprint'][1]:.1f} m, {v['height']:.1f} m tall; "
                     f"{', '.join(f.get('label', '') for f in v['walkFloors'])})")
    lines += ['', '## Residents', '', 'A calm, low-population, multicultural cast:', '']
    lines += [f"- {c['name']} — {c['heritage'].replace('_', ' ')}, {c['ageBand'].replace('_', ' ')} ({c['activity'].replace('_', ' ')})" for c in d['cast']]
    lines += ['', '## Quest book', '']
    chapter = None
    for q in d['quests']:
        if q['chapter'] != chapter:
            chapter = q['chapter']
            lines += [f'### {chapter}', '']
        lines.append(f"- **{q['title']}** — {q['brief']}")
    lines += ['', '## Interface', '',
              '1. **Play & Explore** — Free Roam / Challenge Mode, quest book, passport, vehicles, minimap and fast travel.',
              '2. **Atmosphere & Modes** — time-of-day slider and presets: ' + ', '.join(a['label'] for a in d['atmospheres']) + '.',
              '3. **City & Homes** — one-click jump to every home (exterior, ground, upper, terrace) and interior themes.',
              '4. **Cinema & Animation Studio** — postcard cameras, rail / orbit / dolly path editor, keyframe timeline, slow pan and Clean Cinema Mode.', '',
              '## Performance budgets', '',
              'Cold first frame < 4 s (target < 3 s) · 60 FPS (p95 ≤ 16.7 ms) · draw calls < 300 · peak GL VRAM < 512 MB · 0 mid-ride shader compiles · 0 console errors. '
              'Gate script: `node scripts/check_dream_lake_city.mjs` (frame-time gates need a real GPU host).', '']
    (dest / 'DESIGN_GUIDE.md').write_text('\n'.join(lines), encoding='utf-8')


def register_in_catalog(catalog_path: Path, entry: dict) -> list[dict]:
    """Append-only, position-stable registration: an existing entry is updated in place, a new one goes last."""
    items = json.loads(catalog_path.read_text(encoding='utf-8'))
    for i, item in enumerate(items):
        if item['id'] == entry['id']:
            items[i] = entry
            break
    else:
        items.append(entry)
    catalog_path.write_text(json.dumps(items, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return items


def main() -> None:
    p, intent, b, review, report, scene, stats, new_interiors = build_data()
    dest = ROOT / 'examples/gallery' / SLUG
    dest.mkdir(parents=True, exist_ok=True)
    (ROOT / 'examples/gallery/briefs' / f'{SLUG}.json').write_text(json.dumps(p, indent=2) + '\n', encoding='utf-8')

    sheets = make_sheets(b, scene, report)
    code = kernel_hash()
    versions = runtime_versions()
    bid = sha({'input': p, 'code': code, 'runtime': versions, 'sample': SLUG})[:24]

    with tempfile.TemporaryDirectory(prefix='ff-dream-lake-city-') as tmp:
        temp = Path(tmp)
        checks: dict = {}
        sheet_index = [{'id': s['id'], 'title': s['title'], 'scale': s['scale'], 'planHash': b.get('planHash')} for s in sheets] + [
            {'id': 'M-001', 'title': 'Dream Lake City · Masterplan', 'scale': '1:1000', 'planHash': b.get('planHash')}]
        files = {
            'project.floorforge.json': canonical({'schema': 'floorforge.project/0.4', **p}),
            'intent.json': canonical(intent),
            'building.json': canonical(b),
            'scene.json': canonical(scene),
            'report.json': canonical(report),
            'review.json': canonical(review),
            'sheets.json': canonical(sheet_index),
        }
        for sheet in sheets:
            files['sheets/' + sheet['id'] + '.svg'] = svg_sheet(sheet, b).encode('utf8')
        files['sheets/M-001.svg'] = dream_masterplan_svg(scene['lakeCityWorld']).encode('utf8')
        files['drawings.pdf'] = pdf_sheets(sheets, b, report)
        files['model.glb'] = glb_bytes(scene)
        reimport = trimesh.load(io.BytesIO(files['model.glb']), file_type='glb', force='scene')
        count = len(reimport.graph.nodes_geometry)
        if count != len(scene['nodes']):
            raise RuntimeError(f'GLB node count mismatch: {count} != {len(scene["nodes"])}')
        checks['glb'] = {'status': 'trimesh_reimport_pass', 'node_count': count, 'geometries': len(reimport.geometry), 'units': 'm', 'up': 'Y'}
        checks['dxf'] = dxf_export(b, scene, temp / 'floorplans.dxf')
        files['floorplans.dxf'] = (temp / 'floorplans.dxf').read_bytes()
        files['model.ifc'], checks['ifc'] = export_ifc(b, scene)
        checks['exterior'] = exterior_review(b)
        checks['lake_city'] = validate_dream_lake_city_spec(scene['lakeCityWorld'])
        checks['dream_lake_city'] = {'ok': bool(checks['lake_city'].get('ok')), 'contentPolicy': scene['lakeCityWorld']['dream']['contentPolicy'],
                                     **stats['dream']}
        files['export-checks.json'] = canonical(checks)
        html_page = preview_html(scene, b, svg_sheet(sheets[0], b)).replace('Heritage Bungalow', STYLE_LABEL)
        files['preview.html'] = html_page.encode('utf8')
        files['REVIEW_BEFORE_USE.txt'] = (
            BANNER + '\n\nNo regulatory or structural approval.\nIFC independently unverified.\n'
            'Renders are preliminary raster studies.\n\n' + report['cost']['basis']
        ).encode('utf8')
        for name, data in files.items():
            out_path = dest / name
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_bytes(data)

    asset_stats = _sync_assets(dest, scene, new_interiors)
    _write_specifications_and_guide(dest, b, scene, stats)
    for extra_name in ('specifications.json', 'DESIGN_GUIDE.md'):
        files[extra_name] = (dest / extra_name).read_bytes()

    manifest = {
        'planHash': b.get('planHash'), 'draftRevision': b.get('draftRevision', 0), 'version': __version__, 'build_id': bid,
        'kernel_sha256': code, 'runtime': versions, 'input_sha256': sha(p), 'stages': [], 'checks': checks,
        'files': {k: hashlib.sha256(v).hexdigest() for k, v in sorted(files.items())}, 'banner': BANNER,
    }
    manifest_bytes = canonical(manifest)
    (dest / 'manifest.json').write_bytes(manifest_bytes)
    zip_files = dict(files)
    zip_files['manifest.json'] = manifest_bytes
    (dest / 'FloorForge-export.zip').write_bytes(deterministic_zip(zip_files))

    v = b['brief']
    register_in_catalog(ROOT / 'examples/gallery/catalog.json', dict(
        id=SLUG, title=TITLE, description=DESCRIPTION, style=STYLE_LABEL, directory=f'gallery/{SLUG}', basedOnSample=BASE_SLUG,
        bedrooms=v['bedrooms'], storeys=b['storeys'], widthFt=100, depthFt=130, roofAccess=bool(b.get('rooftop')),
        planHash=b['planHash'], hasSpecifications=True,
    ))
    print(json.dumps({'path': str(dest), 'planHash': b['planHash'], 'nodes': len(scene['nodes']), 'city_counts': stats['city_counts'],
                      'dream': stats['dream'], 'assets': asset_stats}, indent=2))


if __name__ == '__main__':
    if sys.argv[1:] == ['--check']:
        _, _, b, review, _, scene, stats, _ = build_data()
        print(json.dumps({'ok': True, 'planHash': b['planHash'], 'review': review.get('status'), 'nodes': len(scene['nodes']),
                          'city_counts': stats['city_counts'], 'dream': stats['dream']}, indent=2))
    else:
        main()
