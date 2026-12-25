#!/usr/bin/env python3
"""Build the standalone ``gokul-vrindavan-dwarka`` gallery sample.

Gokul · Vrindavan & Kansa Mahal — Shri Krishna's World: four walkable realms of the Braj legend on one river. The measured
building of the project is Nand Bhavan, Nand Baba's courtyard house (floorforge/krishna_house_plan.py); the world around it
is planned in floorforge/krishna_world_layout.py and built live by web/viewer/src/krishna-world.

Isolation guarantees
--------------------
* No other sample directory is written. The shared lookdev binaries are *read* from bungalow-lake-city.
* The catalog registration is append-only and position-stable.

Usage:
    python scripts/build_gokul_vrindavan_dwarka.py            # write the sample
    python scripts/build_gokul_vrindavan_dwarka.py --check    # validate only (writes nothing)
"""
from __future__ import annotations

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

from floorforge import BANNER, __version__  # noqa: E402
from floorforge.drawings import dxf_export, svg_sheet  # noqa: E402
from floorforge.exterior import exterior_review  # noqa: E402
from floorforge.ifc_export import export_ifc  # noqa: E402
from floorforge.krishna_house_plan import APPROXIMATIONS, PLOT_FT, build_nand_bhavan_data, nand_bhavan_drawings  # noqa: E402
from floorforge.krishna_world_layout import (  # noqa: E402
    SLUG, TAGLINE, TITLE, build_krishna_world_spec, krishna_masterplan_svg, validate_krishna_world_spec,
)
from floorforge.model import canonical, sha  # noqa: E402
from floorforge.pipeline import deterministic_zip, kernel_hash, preview_html, runtime_versions  # noqa: E402
from floorforge.scene import glb_bytes  # noqa: E402

STYLE_LABEL = "Shri Krishna's World · Gokul, Vrindavan, Mathura & Dwarka"
DESCRIPTION = (
    'Four walkable realms of the Krishna legend along one Yamuna, in a green river valley that opens to the western sea. Gokul: '
    'the 84-pillar Chaurasi Khamba court before Nand Bhavan, where Yashoda Maiya churns and Bal Krishna and Balram share fresh '
    'makhan, with twelve village homes, a pulley well, a banyan chaupal, a potter at the wheel and three lotus talabs. Vrindavan: '
    'the Krishna Gyan garden of waterfalls and tiered lotus fountains under Govardhan, the Radha-Krishna Mandir, Kamal Kund, '
    'kadamba groves and lamp-lit Yamuna ghats. Mathura: the red-sandstone fortress of Kansa Mahal with its Hathi Pol gate, torch-lit '
    'courts and pillared Darbar, and below ground the vaulted Karagar, a cistern and a hidden passage that climbs to a gate on the '
    'river. Dwarka: a golden carved temple city with colonnaded sea pavilions and ocean ghats. Living avatars in classical dress, Gir '
    'cattle and dancing peacocks are on by default and switch off with one click. Walk, row a wooden nauka, travel in one tap, '
    'choose from eight atmospheres or watch the captioned Director\'s Tour. Devotional, dignified and family-friendly throughout.'
)
ASSET_BASE = ROOT / 'examples/gallery/bungalow-lake-city/assets'
SHARED_ASSET_DIRS = ('audio', 'sky', 'textures')
BUDGETS = {'targetFps': 60, 'p95FrameMs': 16.7, 'drawCalls': 320, 'peakGlVramMB': 512, 'midWalkShaderCompiles': 0, 'consoleErrors': 0, 'failedRequests': 0}


# The light of Braj. A clear forenoon with readable open shade, and a golden hour whose sun still clears the eaves of the
# courtyard: warm on skin, stone and water, with enough sky in the shadows that nothing goes black. Bloom stays a trace by
# day: spread from the sun's own disc it would lie over the whole garden as a white veil. `clock` tunes hours of
# the running clock (Time & Light), the named grades tune the postcards; no other sample reads either.
_GOLD = {'sun': 5.2, 'env': 0.64, 'bounce': 0.7, 'punch': 0.46, 'mie': 0.0014, 'bloom': 0.025}
_DUSK = {'env': 1.3, 'bounce': 0.34}
_LOW = {'el': 6.0, 'sun': 3.4, 'env': 0.8, 'exp': 1.24, 'bounce': 0.56, 'punch': 0.4, 'bloom': 0.04, 'sunCol': '#ffa964', 'sCol': '#ecd2d2', 'bCol': '#f2bd90', 'fog': '#f0c49c', 'turb': 3.6, 'ray': 1.9, 'mie': 0.003, 'mieG': 0.82}      # a gold sunrise and sunset, not a crimson one
BRAJ_LIGHT = {
    'day': {'exposure': 1.36, 'env': 0.42, 'bounce': 0.5, 'bloom': 0.05},
    'golden': {**_GOLD, 'elevation': 15.0, 'exposure': 1.16, 'turbidity': 3.0, 'mieG': 0.8, 'warmth': 0.2,
               'sunColor': '#ffc07c', 'skyBounceColor': '#eadff0', 'bounceColor': '#f0c898'},
    'dusk': {**_DUSK, 'sun': 0.42, 'exposure': 1.32, 'skyBounceColor': '#93a6d2', 'bounceColor': '#8a7a78'},
    'clock': {
        '5.5': {**_DUSK, 'exp': 1.3},
        '6.7': _LOW,
        '7.7': {'azOff': -0.12, 'bloom': 0.025},
        '12.5': {'azOff': -0.06, 'sun': 5.8, 'exp': 1.34, 'env': 0.56, 'bounce': 0.6, 'punch': 0.52, 'bloom': 0.05},
        '16': {'sun': 5.6, 'exp': 1.34, 'env': 0.56, 'bounce': 0.6, 'punch': 0.52, 'bloom': 0.05},
        '17.6': {**_GOLD, 'el': 19.5, 'azOff': 0.16, 'exp': 1.24, 'turb': 3.0, 'mieG': 0.8, 'sunCol': '#ffc07c', 'sCol': '#eadff0', 'bCol': '#f0c898', 'fog': '#f2d6b0', 'fogD': 0.0012},
        '18.8': {**_LOW, 'azOff': 0.28},
        '20': {**_DUSK, 'exp': 1.32},
    },
}


def build_data():
    p, intent, b, review, report, scene, stats = build_nand_bhavan_data()
    spec = build_krishna_world_spec()
    check = validate_krishna_world_spec(spec)
    if not check['ok']:
        raise RuntimeError('Krishna world layout is invalid: ' + '; '.join(check['errors']))
    scene['lakeCityWorld'] = spec
    scene['presentation'] = {**(scene.get('presentation') or {}), 'title': TITLE, 'subtitle': TAGLINE,
                             'lighting': BRAJ_LIGHT}
    first = spec['presets'][0]
    scene['cameras'] = {**scene['cameras'], 'hero': {**scene['cameras']['hero'], 'position': first['eye'], 'target': first['target'], 'fov': first['fov']}}
    return p, intent, b, review, report, scene, {**stats, 'world': {k: v for k, v in check.items() if k != 'errors'}}


def _sync_assets(dest: Path) -> dict:
    """The optional HTTP asset pack: byte-identical copies of the shared lookdev binaries (one Git LFS object each)."""
    assets, copied = dest / 'assets', 0
    for sub in SHARED_ASSET_DIRS:
        for src in sorted((ASSET_BASE / sub).rglob('*')):
            if not src.is_file():
                continue
            out = assets / src.relative_to(ASSET_BASE)
            if not out.exists() or out.read_bytes() != src.read_bytes():
                out.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(src, out)
                copied += 1
    manifest = json.loads((ASSET_BASE / 'manifest.json').read_text(encoding='utf-8'))
    for key in ('terrain', 'villas'):
        manifest.pop(key, None)
    manifest['notes'] = (f'Optional progressive HTTP asset pack for {SLUG}; offline file:// preview.html uses the built-in procedural '
                         'fallback. Binaries are shared byte-for-byte with bungalow-lake-city. The land and every building are generated.')
    (assets / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    return {'sharedFilesCopied': copied, 'folders': list(SHARED_ASSET_DIRS)}


def _specifications(b: dict, scene: dict, stats: dict) -> dict:
    spec = scene['lakeCityWorld']
    w = spec['krishnaWorld']
    m = w['mathura']
    return {
        'title': TITLE, 'subtitle': STYLE_LABEL, 'tagline': TAGLINE, 'planHash': b['planHash'], 'contentPolicy': w['contentPolicy'],
        'realms': w['realms'],
        'gokul': {'house': 'Nand Bhavan', 'rooms': stats['rooms'], 'courtPillars': len(w['khamba']['columns']), 'homes': [h['name'] for h in w['gokul']['huts']], 'walkInHomes': sum(1 for h in w['gokul']['huts'] if h.get('open')), 'talabs': [t['name'] for t in w['talabs']]},
        'vrindavan': {'garden': w['gyan']['name'], 'precinct': w['vrindavan']['name'], 'ghat': w['vrindavan']['ghat']['name']},
        'mathura': {'fortress': m['name'], 'gate': m['gate']['name'], 'rampartWalkHeightM': m['curtain']['walk'], 'darbarM': [m['darbar']['rect'][2] - m['darbar']['rect'][0], m['darbar']['rect'][3] - m['darbar']['rect'][1]],
                    'underground': {'floorZ': m['dungeon']['floorZ'], 'courtyardZ': m['z'], 'cells': m['dungeon']['cells'], 'spaces': ['stair vault', 'vestibule', 'Karagar gallery', 'cistern', 'treasury', m['tunnel']['name'], 'river gate'], 'tunnelLengthM': round(m['tunnel']['gateV'] - m['tunnel']['v0'], 1)}},
        'dwarka': {'name': w['dwarka']['name'], 'ghat': w['dwarka']['ghat']['name'], 'spireHeightM': w['dwarka']['mandir']['spireH']},
        'living': {'people': stats['world']['people'], 'animals': stats['world']['animals'], 'birds': stats['world']['birds'], 'defaultVisible': True, 'toggle': 'Avatars [X]'},
        'planting': stats['world']['plants'],
        'atmospheres': [a['label'] for a in w['atmospheres']],
        'fastTravel': [f['label'] for f in w['fastTravel']],
        'directorTour': [t['caption'] for t in w['tour']],
        'interactiveControls': {
            'V': 'Walk (third or first person)', 'B': 'Board or leave the wooden nauka at a ghat', 'Esc': 'Back to orbit', 'C': 'Change the camera', 'Z': 'Clean cinema: hide all interface', 'X': 'Avatars on or off',
            'N': "Start or stop the Director's Tour", 'Q': 'Travel panel', '1-9, 0, -': 'Fast travel to the numbered places', 'E': 'Greet, sit, ring a bell, float a diya', 'R': 'Rain', 'P': 'Switch the visitor',
        },
        'performanceBudgets': BUDGETS,
        'nandBhavanPlan': {'plotFt': list(PLOT_FT), 'review': 'preliminary_geometry_pass', 'approximations': APPROXIMATIONS},
    }


def _guide(b: dict, scene: dict, stats: dict) -> str:
    spec = scene['lakeCityWorld']
    w, s = spec['krishnaWorld'], stats['world']
    m = w['mathura']
    warn = [f for f in (stats.get('daylightWarnings') or [])]
    lines = [
        f'# {TITLE}', '', f'*{STYLE_LABEL}*', '', DESCRIPTION, '',
        '> **Content policy:** devotional, warm and dignified; suitable for every age. Guards are ceremonial, Raja Kansa holds a peaceful court,',
        '> and the Karagar is shown as the sacred birthplace, with a cradle in the light.', '',
        '## One river, four realms', '',
        'The Yamuna winds west from Gokul past Vrindavan to the sea at Dwarka; the fortress of Mathura stands on the south bank, in sight of',
        'Gokul. Every realm can be reached on foot, and the ghats are linked by boat.', '',
        '### 1. Gokul and Nand Bhavan', '',
        f"- **Chaurasi Khamba**: {len(w['khamba']['columns'])} carved pillars, a double ring round an open court and a porch of twelve, with the tulsi chaura, the ukhal between twin trees and a flower-hung jhula.",
        '- **Nand Bhavan**: a mud-and-lime courtyard house with churning room, rasoi with a lit chulha, the palna room, baithak, granary, puja room and gaushala.',
        f"- **The village**: {len(w['gokul']['huts'])} homes ({sum(1 for h in w['gokul']['huts'] if h.get('open'))} of them open and furnished), a pulley well, the banyan chaupal, a potter's yard and a stepped ghat.",
        f"- **Talabs**: {', '.join(t['name'] for t in w['talabs'])}.", '',
        '### 2. Vrindavan', '',
        '- **Krishna Gyan**: water leaps from the ridge of Govardhan to a high ledge, then from ledge to ledge into the lotus pool; five tiered lotus fountains, a carved mandap, stepping stones and sun shafts through the canopy. The water is simulated: let go at the springs, it falls under gravity, breaks on the rock, fills the ledges and runs on, and the stone is wet where it ran. A rainbow stands in the spray when the sun is behind you.',
        '- **Vrindavan Dham**: the Radha-Krishna Mandir with bells that ring, the stepped Kamal Kund, groves of kadamba and champa, and a broad ghat for the evening aarti.', '',
        '### 3. Kansa Mahal, Mathura', '',
        f"- **Above ground**: battered ramparts {m['curtain']['height']:g} m high with a wall walk, octagonal bastions, the {m['gate']['name']}, torch-lit courts and the pillared Darbar Hall.",
        f"- **Below ground**: a broad stair leads {m['z'] - m['dungeon']['floorZ']:g} m down to the Karagar ({m['dungeon']['cells']} vaulted cells round a lamp-lit gallery), a pillared cistern, the treasury, and {m['tunnel']['name']}, which climbs to a gate on the river facing Gokul.",
        '- **How the ground is opened**: the terrain mesh has no triangles over the fortress and the river gate, so no soil can show through a vault; masonry closes both openings. Underground surfaces carry their own lamplight and take no light from the sky.', '',
        '### 4. Dwarka', '',
        f"- A golden limestone temple with a {w['dwarka']['mandir']['spireH']:g} m spire, a cloistered court with fountains, sea pavilions, brass lamp towers and a {w['dwarka']['ghat']['steps']}-step ghat on the open sea.", '',
        '## Living avatars', '',
        f"{s['people']} people, {s['animals']} cattle and deer and {s['birds']} birds are present from the first frame. **Avatars** in the top bar (or `X`) removes them all; switched off, they cost no draw calls.",
        'Bodies are fitted from the CC0 MakeHuman base mesh and dressed in dhoti, kurta, pagri and shawl, and in full-length sarees with a long-sleeved blouse and the pallu drawn over the head. One Shri Radha, one gopi (Lalita) and Yashoda Maiya: nobody appears twice. Bal Krishna is a fair, warm baby; Kishor Krishna and Dwarkadhish keep a soft Shyama tone.', '',
        'How they are made:', '',
        '- **Faces** are sculpted one by one (nine heads from the CC0 MakeHuman base mesh): Bal Krishna is a fair, well-fed baby with round cheeks, dark infant eyes and a small quiet smile, Kishor Krishna a gentle youth. Eyes blink, glance and turn to a visitor who comes close; mouths stay soft and jaws still.',
        '- **Hands** are one skin with the arm and bend at the knuckle, the middle joint and the thumb, so a flute, a butter pot or a lotus is really held.',
        '- **Hair, cloth, garlands, earrings and the peacock feather** hang on damped pendulums: they lag behind a turn, swing past and settle, and they lean in the same wind that moves the grass.',
        '- **Feet** stay planted while they carry weight. Mid-distance and far figures are simplified from the same mesh, keeping the eyes, the face and the feather.',
        '- **The courtyard**: Bal Krishna and Balram sit on a woven mat round one clay handi, dip their fingers, taste and share; Sudama sits beside them. Yashoda Maiya churns with two cotton ropes that run from her hands round the wooden madhani, which turns with her pull.',
        '- **The lens**: when you stand near someone, the background falls softly out of focus, as in a portrait.',
        '',
        '## Atmospheres', '', *[f"- **{a['label']}**: {a['line']}" for a in w['atmospheres']], '',
        '## Travel and tour', '', 'Fast travel: ' + ', '.join(f['label'] for f in w['fastTravel']) + '.', '',
        "The Director's Tour (`N`) visits all four realms with captions, bansuri, tanpura and the sound of water:", '', *[f"{i}. **{t['caption']}**: {t['sub']}" for i, t in enumerate(w['tour'], 1)], '',
        '## Controls', '', '`V` walk · `B` boat · `Esc` orbit · `C` camera · `Z` clean cinema · `X` avatars · `N` tour · `Q` travel · `1`-`9`, `0`, `-` places · `E` interact · `R` rain · `F` full screen · `L` Time & Light; the **Golden Hour** button switches the light in one click', '',
        '## The measured house', '',
        f"The drawings, IFC and GLB of this project describe Nand Bhavan on a {PLOT_FT[0]} × {PLOT_FT[1]} ft plot. They simplify the house you walk through:", '', *[f'- {a}' for a in (APPROXIMATIONS if isinstance(APPROXIMATIONS, (list, tuple)) else [APPROXIMATIONS])],
        '- Six rooms have the small windows of a village house (about 2-4% of the floor area). The plan review reports them as daylight warnings; this is not a compliance claim, and regenerating the project in the Studio stops at that rule.', *warn, '',
        '## Performance budgets', '',
        '60 FPS on a desktop GPU · draw calls < 320 · peak GPU memory < 512 MB · no shader compiles while walking · 0 console errors · 0 failed requests.', '',
    ]
    return '\n'.join(lines)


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
    p, intent, b, review, report, scene, stats = build_data()
    dest = ROOT / 'examples/gallery' / SLUG
    dest.mkdir(parents=True, exist_ok=True)
    (ROOT / 'examples/gallery/briefs' / f'{SLUG}.json').write_text(json.dumps(p, indent=2) + '\n', encoding='utf-8')
    sheets, pdf = nand_bhavan_drawings(b, scene, report)
    code, versions = kernel_hash(), runtime_versions()
    bid = sha({'input': p, 'code': code, 'runtime': versions, 'sample': SLUG})[:24]
    checks: dict = {}
    index = [{'id': s['id'], 'title': s['title'], 'scale': s['scale'], 'planHash': b['planHash']} for s in sheets]
    index.append({'id': 'M-001', 'title': "Shri Krishna's World · Masterplan", 'scale': '1:2000', 'planHash': b['planHash']})
    files = {
        'project.floorforge.json': canonical({'schema': 'floorforge.project/0.4', **p}), 'intent.json': canonical(intent), 'building.json': canonical(b),
        'scene.json': canonical(scene), 'report.json': canonical(report), 'review.json': canonical(review), 'sheets.json': canonical(index),
    }
    for sheet in sheets:
        files['sheets/' + sheet['id'] + '.svg'] = svg_sheet(sheet, b).encode('utf8')
    files['sheets/M-001.svg'] = krishna_masterplan_svg(scene['lakeCityWorld']).encode('utf8')
    files['drawings.pdf'] = pdf
    files['model.glb'] = glb_bytes(scene)
    reimport = trimesh.load(io.BytesIO(files['model.glb']), file_type='glb', force='scene')
    count = len(reimport.graph.nodes_geometry)
    if count != len(scene['nodes']):
        raise RuntimeError(f'GLB node count mismatch: {count} != {len(scene["nodes"])}')
    checks['glb'] = {'status': 'trimesh_reimport_pass', 'node_count': count, 'geometries': len(reimport.geometry), 'units': 'm', 'up': 'Y'}
    with tempfile.TemporaryDirectory(prefix='ff-krishna-world-') as tmp:
        checks['dxf'] = dxf_export(b, scene, Path(tmp) / 'floorplans.dxf')
        files['floorplans.dxf'] = (Path(tmp) / 'floorplans.dxf').read_bytes()
    files['model.ifc'], checks['ifc'] = export_ifc(b, scene)
    checks['exterior'] = exterior_review(b)
    checks['krishna_world'] = {'ok': True, 'contentPolicy': scene['lakeCityWorld']['krishnaWorld']['contentPolicy'], **stats['world']}
    files['export-checks.json'] = canonical(checks)
    files['preview.html'] = preview_html(scene, b, svg_sheet(sheets[0], b)).encode('utf8')
    files['REVIEW_BEFORE_USE.txt'] = (BANNER + '\n\nNo regulatory or structural approval.\nIFC independently unverified.\nRenders are preliminary raster studies.\n\n' + report['cost']['basis']).encode('utf8')
    files['specifications.json'] = (json.dumps(_specifications(b, scene, stats), indent=2, ensure_ascii=False) + '\n').encode('utf8')
    files['DESIGN_GUIDE.md'] = _guide(b, scene, stats).encode('utf8')
    for name, data in files.items():
        out = dest / name
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(data)
    assets = _sync_assets(dest)
    manifest = canonical({
        'planHash': b['planHash'], 'draftRevision': b.get('draftRevision', 0), 'version': __version__, 'build_id': bid, 'kernel_sha256': code, 'runtime': versions,
        'input_sha256': sha(p), 'stages': [], 'checks': checks, 'files': {k: hashlib.sha256(v).hexdigest() for k, v in sorted(files.items())}, 'banner': BANNER,
    })
    (dest / 'manifest.json').write_bytes(manifest)
    (dest / 'FloorForge-export.zip').write_bytes(deterministic_zip({**files, 'manifest.json': manifest}))
    register_in_catalog(ROOT / 'examples/gallery/catalog.json', dict(
        id=SLUG, title=TITLE, description=DESCRIPTION, style=STYLE_LABEL, directory=f'gallery/{SLUG}', bedrooms=3, storeys=1, widthFt=PLOT_FT[0], depthFt=PLOT_FT[1],
        roofAccess=False, planHash=b['planHash'], hasSpecifications=True))
    print(json.dumps({'path': str(dest), 'planHash': b['planHash'], 'nodes': len(scene['nodes']), 'world': stats['world'], 'assets': assets}, indent=2))


if __name__ == '__main__':
    if sys.argv[1:] == ['--check']:
        _, _, plan, rev, _, scn, st = build_data()
        print(json.dumps({'ok': True, 'planHash': plan['planHash'], 'review': rev.get('status'), 'nodes': len(scn['nodes']), 'world': st['world']}, indent=2))
    else:
        main()
