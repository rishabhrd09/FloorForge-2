"""Build Villa Tirumala (Tirumala 12 Home ICU Ground Floor + Villa Aurelia First & Second Floors)."""
from __future__ import annotations

import copy
import json
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from floorforge.pipeline import run
from floorforge.tirumala_7 import FLOOR_H_MM, PLINTH_MM, poly_coords_mm
from floorforge.tirumala_p11_p12 import _browser_numbers
from floorforge.villa_tirumala_plan import (
    EDITION,
    _space_polygon_mm,
    build_villa_tirumala_plan_reference,
    room_kind_map,
)

GALLERY = ROOT / 'examples/gallery'
SOURCE = GALLERY / 'tirumala-12'
DEST = GALLERY / 'villa-tirumala'


def read(path: Path):
    return json.loads(path.read_text(encoding='utf-8'))


def dump(path: Path, data) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def project() -> dict:
    """Build Villa Tirumala's portable FloorForge project payload."""
    src = read(SOURCE / 'project.floorforge.json')
    ref = build_villa_tirumala_plan_reference()
    kinds = room_kind_map()

    floors_payload = []
    room_order = []
    for fkey, f_idx, fl_id, prefix in (('ground', 0, 'floor-0', ''), ('first', 1, 'floor-1', 'u_'), ('second', 2, 'floor-2', 's_')):
        f_rooms = []
        for raw_id, r in ref['floors'][fkey]['rooms'].items():
            sid = prefix + raw_id if not raw_id.startswith(prefix) else raw_id
            x0, x1 = float(r['x_ft'][0]), float(r['x_ft'][1])
            y0, y1 = float(r['y_ft'][0]), float(r['y_ft'][1])
            poly = _space_polygon_mm(sid, x0, y0, x1, y1)
            f_rooms.append({
                'id': sid,
                'name': r['name'],
                'kind': kinds[sid],
                'polygon': poly_coords_mm(poly),
            })
            room_order.append(sid)
        floors_payload.append({'id': fl_id, 'rooms': f_rooms})

    payload = copy.deepcopy(src)
    payload['brief']['title'] = 'Villa Tirumala'
    payload['brief']['bedrooms'] = 3
    payload['brief']['storeys'] = 3
    payload['brief']['floor_height_mm'] = int(FLOOR_H_MM)
    payload['brief']['plinth_mm'] = int(PLINTH_MM)
    payload['customPlan']['floors'] = floors_payload
    src_meta = src['customPlan'].get('tirumalaMeta', {})
    payload['customPlan']['tirumalaMeta'] = {
        'projectId': 'villa-tirumala',
        'finishEdition': EDITION,
        'inspiredBy': ref['inspired_by'],
        'roomOrder': room_order,
        'planReference': ref,
        'colony': src_meta.get('colony'),
        'colonyMaterials': src_meta.get('colonyMaterials'),
        'eastGates': src_meta.get('eastGates', []),
    }
    payload['notes'] = (
        'Villa Tirumala fuses Tirumala 12\'s 2,000 sq ft Home ICU Ground Floor (featuring the 225 sq ft NE Boutique '
        'Home ICU suite with interactive 3-position profiling care bed, centered OLED TV wall, twin interactive '
        '3-panel ultra-clear glass sliders to both Verandah and Living Hall, tall 2,550 mm East covered glass doors, '
        'Caregiver room + bath, open Drawing & Living Hall, Raj Niwas lotus-inlay Verandah, Warm Limestone Car Porch '
        '& slopes, plus the reclaimed full-17 ft wide Ground Master Suite with bright 6 ft diamond-brass West window '
        'and enlarged 71.5 sq ft modular Master Spa Bath with zero west gully) with redesigned luxury First Floor '
        'suites and Coastal Second Floor. All South staircase windows are removed in favour of luxury diamond-brass '
        'East staircase windows on F1 & F2 plus a fluted-teak architectural South stair gallery feature wall. '
        'Upstairs, the First Floor centres a pure rectangular 81 sq ft Double-Height Dining Atrium encircled by '
        'straight glass-railed galleries and a sunlit NE Family Hall lounge, flanked by a grand 299 sq ft North Master '
        'Suite (23 x 13 ft) with centered North-wall King bed, private terrace door, 45 sq ft walk-in arched-cane '
        'dressing and an enlarged 103.5 sq ft modular Master Spa Bath (soaking tub, double vanity, lit linen tower, '
        'rain shower), a pure rectangular cupboard-free 187 sq ft SW Guest Suite with its private 47.5 sq ft modular '
        'Guest En-Suite Bath tucked discreetly to the North behind an Atrium Guest Foyer console wall (zero bathroom '
        'sightline on entry), and a generously expanded 199.5 sq ft South-East Zen Meditation Sanctuary (10 ft 6 in x 19 ft) '
        'beside an airy, swing-free First Floor open botanical terrace with 2 lounge chairs and lush stone garden beds. '
        'The Second Floor features Villa Aurelia\'s signature 367.5 sq ft Coastal Executive Computer Studio & Family '
        'TV Lounge (exposed teak rafters, ceiling fan, dual-monitor studio, 65" TV, coastal-slate 3x2 picture windows, '
        'wide 8 ft open portal, West Shaded Pergola Terrace), an L-shaped enclosed stairwell (zero dead pocket) with '
        'an East luxury rooftop window, and an extended 112.5 sq ft outdoor raised louvered glazed sunroof beside the '
        '646 sq ft rooftop terrace.'
    )
    return _browser_numbers(payload)


def build_tour(scene: dict) -> None:
    groups = [
        ('Exterior', 'Lake City whitewash, honed limestone cornice hoods, fluted-teak fins, warm sconces and tall 2,550 mm East Home ICU covered glass doors articulate Villa Tirumala inside Tirumala Colony.',
         'exterior north_frontage east_arrival west_elevation south_elevation colony_overview evening'),
        ('Arrival', 'Warm Limestone 4x4 stretcher-bond pavers flow across the NE car porch and both outside slopes beside the Raj Niwas lotus marble verandah, twin velvet lawns and golden rounded steps.',
         'north_gate car_porch verandah lotus_inlay'),
        ('Ground & ICU', 'Exact 2,000 sq ft Tirumala 12 ground floor with the 225 sq ft Boutique Home ICU (3-position profiling care bed & twin glass sliders), open Drawing & Living Hall, Dining Atrium, Sage & Cream Kitchen, reclaimed 17 ft wide Ground Master Suite with bright West window and enlarged 71.5 sq ft modular Master Spa Bath.',
         'home_icu icu_to_living living_hall dining_atrium kitchen master_bedroom ground_master_bath gold_stairs'),
        ('Upstairs', 'Redesigned rectilinear First Floor (299 sq ft North Master Suite with private terrace door & enlarged 103.5 sq ft modular Spa Bath, pure cupboard-free 187 sq ft SW Guest Suite with tucked 47.5 sq ft modular Guest En-Suite Bath concealed behind the Atrium Guest Foyer console wall, expanded 199.5 sq ft South-East Zen Meditation Sanctuary, airy swing-free botanical open terrace with 2 chairs & lush plantation, luxury East staircase windows & solid South stair feature wall) crowned by the Coastal F2 Executive Office & TV Lounge, West Pergola Terrace and 112.5 sq ft outdoor sunroof.',
         'atrium_gallery east_bridge master_suite master_spa_bath guest_suite guest_bath study_lounge upper_verandah f2_upper_hall_portal f2_coastal_lounge office_tv_hall rooftop_terrace f2_east_terrace'),
        ('Plans', 'Exact 2,000 sq ft ground partition with 37 spaces across three floors and zero review errors.',
         'ground first second'),
    ]
    areas = [dict(name=name, note=note, views=[(key, scene['cameras'][key]['label']) for key in keys.split()])
             for name, note, keys in groups]
    if sorted(k for area in areas for k, _ in area['views']) != sorted(scene['presentation']['cameraMenu']):
        raise ValueError('Tour and walkthrough camera lists differ')
    template = Path(__file__).with_name('villa_tirumala_tour.html').read_text(encoding='utf-8')
    (DEST / 'tour.html').write_text(template.replace('__AREAS__', json.dumps(areas)), encoding='utf-8')


def main() -> None:
    payload = project()
    with tempfile.TemporaryDirectory(prefix='villa-tirumala-') as work:
        result = run(payload, Path(work), use_cache=False)
        build = Path(result['path'])
        scene = read(build / 'scene.json')
        review = read(build / 'review.json')
        if review['errors']:
            raise ValueError(f"Villa Tirumala review errors: {review['errors']}")
        ids = {n['id'] for n in scene['nodes']}
        if len(ids) != len(scene['nodes']):
            raise ValueError('Duplicate node IDs in Villa Tirumala scene')
        DEST.mkdir(parents=True, exist_ok=True)
        shutil.copytree(build, DEST, dirs_exist_ok=True)
    DEST.chmod(0o755)
    for path in DEST.rglob('*'):
        path.chmod(0o755 if path.is_dir() else 0o644)
    build_tour(scene)
    dump(DEST / 'plan-reference.json', build_villa_tirumala_plan_reference())
    dump(GALLERY / 'briefs/villa-tirumala.json', payload)
    catalog = [e for e in read(GALLERY / 'catalog.json') if e['id'] != 'villa-tirumala']
    idx = next(i for i, e in enumerate(catalog) if e['id'] == 'villa-aurelia')
    entry = dict(
        catalog[idx],
        id='villa-tirumala',
        title='Villa Tirumala',
        basedOnSample='tirumala-12',
        bedrooms=3,
        style='Lake City · Home ICU & coastal luxury villa',
        directory='gallery/villa-tirumala',
        description='Tirumala 12\'s 2,000 sq ft Home ICU ground floor (3-position profiling care bed, twin glass sliders, '
                    'reclaimed 17 ft Ground Master Suite with bright West window & enlarged 71.5 sq ft Spa Bath, Raj Niwas verandah & Warm Limestone car porch) paired with '
                    'expanded First Floor suites (299 sq ft Master Suite, 103.5 sq ft Spa Bath, cupboard-free Guest Suite with tucked bath, 199.5 sq ft Meditation Sanctuary, botanical open terrace, East stair windows), Coastal F2 Studio & 112.5 sq ft sunroof.',
        planHash=result['planHash'],
    )
    catalog.insert(idx + 1, entry)
    dump(GALLERY / 'catalog.json', catalog)
    print(f"Built Villa Tirumala with {len(scene['nodes'])} scene nodes, {len(review['warnings'])} warnings in {DEST}")


if __name__ == '__main__':
    main()
