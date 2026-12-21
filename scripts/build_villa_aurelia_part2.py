"""Build Villa Aurelia Part 2 (Central East Verandah, 5' NE Water Tank Court, Monsoon Blue themes, car off by default)."""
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
from floorforge.villa_aurelia_part2_plan import (
    EDITION,
    _space_polygon_mm,
    build_villa_aurelia_part2_plan_reference,
    room_kind_map,
)

GALLERY = ROOT / 'examples/gallery'
SOURCE = GALLERY / 'tirumala-12'
DEST = GALLERY / 'villa-aurelia-part-2'


def read(path: Path):
    return json.loads(path.read_text(encoding='utf-8'))


def dump(path: Path, data) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def project() -> dict:
    src = read(SOURCE / 'project.floorforge.json')
    ref = build_villa_aurelia_part2_plan_reference()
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
            f_rooms.append({'id': sid, 'name': r['name'], 'kind': kinds[sid], 'polygon': poly_coords_mm(poly)})
            room_order.append(sid)
        floors_payload.append({'id': fl_id, 'rooms': f_rooms})

    payload = copy.deepcopy(src)
    payload['brief']['title'] = 'Villa Aurelia Part 2'
    payload['brief']['bedrooms'] = 3
    payload['brief']['storeys'] = 3
    payload['brief']['floor_height_mm'] = int(FLOOR_H_MM)
    payload['brief']['plinth_mm'] = int(PLINTH_MM)
    payload['customPlan']['floors'] = floors_payload
    src_meta = src['customPlan'].get('tirumalaMeta', {})
    payload['customPlan']['tirumalaMeta'] = {
        'projectId': 'villa-aurelia-part-2',
        'finishEdition': EDITION,
        'inspiredBy': ref['inspired_by'],
        'roomOrder': room_order,
        'planReference': ref,
        'colony': src_meta.get('colony'),
        'colonyMaterials': src_meta.get('colonyMaterials'),
        'eastGates': src_meta.get('eastGates', []),
    }
    payload['notes'] = (
        'Villa Aurelia Part 2 evolves Villa Aurelia with a grand 154 sq ft Central East colonnaded Raj Niwas Verandah '
        '(4x3 Makrana marble lotus pietra-dura court, slatted Burma-teak coffered soffit, hanging pavilion lantern, '
        'carved stone & brass lotus urli water bowl, hanging jhoola, 2 minimal chairs, vibrant glazed ceramic pots, '
        'central paired fluted-teak main double doors), Sacred Makrana Marble Pooja Mandir nestled beside the Main '
        'Double Doors & Living Hall facing East, open-to-sky half-North (25 ft x 3 ft) and continuous West '
        '(3 ft x 37 ft) garden gullies plus mandatory 5 ft NE underground water tank & borewell court across all 3 '
        'storeys, NO Home ICU / NO Caregiver, calm minimalist Grand Open Living Hall, NE Formal Drawing Room with '
        'twin interactive sliders onto Verandah and Living Hall, expanded open Dining Atrium (133 sf) + SE Modular '
        'Kitchen (135 sf) with 10 ft Car Porch glass window, palatial SW Ground Master Suite + Spa Bath, clean '
        'monolithic white 3-flight U-stair (zero South stair windows), live Monsoon Blue / Peacock Blue exterior '
        'window & trim themes switcher, and parked car hidden by default.'
    )
    return _browser_numbers(payload)


def build_tour(scene: dict) -> None:
    groups = [
        ('Exterior', 'Monsoon Blue exterior window themes, Central East arrival, subtle heritage sandstone jaali walls, half-North + continuous West open-to-sky garden gullies, and Tirumala Colony context (car hidden by default).',
         'exterior east_arrival north_frontage nw_west_gullies colony_overview'),
        ('Arrival', 'Central East Warm Limestone car porch, 5 ft NE underground water tank court, and grand 154 sq ft Raj Niwas lotus verandah with urli & jhoola.',
         'ne_water_tank_court car_porch car_porch_with_car verandah verandah_to_drawing'),
        ('Ground', 'NE Formal Drawing Room with twin sliders, minimalist Grand Living Hall with Sacred Pooja Mandir beside Main Doors, expanded open Dining Atrium (133 sf) + SE Modular Kitchen (135 sf) with 10 ft Car Porch window, SW Master Suite & clean white stairs.',
         'drawing_room drawing_to_living living_hall living_media pooja_mandir dining_atrium kitchen master_bedroom ground_master_bath white_stairs'),
        ('Upstairs', '114 sq ft double-height atrium gallery, Grand Master Suite & Spa Bath, cupboard-free SW Guest Suite, SE Meditation Sanctuary, Central East covered terrace with teak pergola, Coastal F2 Studio & 147.25 sq ft outdoor sunroof.',
         'atrium_gallery master_suite master_spa_bath guest_suite study_lounge upper_verandah office_tv_hall rooftop_terrace'),
        ('Plans', 'Exact 2,000.00 sq ft ground partition keeping half-North, West, East, and 5 ft NE courts open-to-sky across all 3 floors.',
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
    with tempfile.TemporaryDirectory(prefix='villa-aurelia-p2-') as work:
        result = run(payload, Path(work), use_cache=False)
        build = Path(result['path'])
        scene = read(build / 'scene.json')
        review = read(build / 'review.json')
        if review['errors']:
            raise ValueError(f"Villa Aurelia Part 2 review errors: {review['errors']}")
        ids = {n['id'] for n in scene['nodes']}
        if len(ids) != len(scene['nodes']):
            raise ValueError('Duplicate node IDs in Villa Aurelia Part 2 scene')
        DEST.mkdir(parents=True, exist_ok=True)
        shutil.copytree(build, DEST, dirs_exist_ok=True)
    DEST.chmod(0o755)
    for path in DEST.rglob('*'):
        path.chmod(0o755 if path.is_dir() else 0o644)
    build_tour(scene)
    dump(DEST / 'plan-reference.json', build_villa_aurelia_part2_plan_reference())
    dump(GALLERY / 'briefs/villa-aurelia-part-2.json', payload)
    catalog = [e for e in read(GALLERY / 'catalog.json') if e['id'] != 'villa-aurelia-part-2']
    idx = next(i for i, e in enumerate(catalog) if e['id'] == 'villa-tirumala-part-2')
    entry = dict(
        catalog[idx],
        id='villa-aurelia-part-2',
        title='Villa Aurelia Part 2',
        basedOnSample='villa-aurelia',
        bedrooms=3,
        style='Monsoon blue · Central verandah luxury villa',
        directory='gallery/villa-aurelia-part-2',
        description='Grand 154 sq ft Central East colonnaded Raj Niwas verandah with lotus urli & main double doors, '
                    'Sacred Pooja Mandir right beside Living Hall & Main Doors, expanded open Dining (133 sf) + Kitchen (135 sf) '
                    'with 10 ft Car Porch window, open-to-sky half-North + continuous West garden gullies & 5 ft NE court, '
                    'live Monsoon Blue / Peacock Blue exterior window theme switcher, and car hidden by default.',
        planHash=result['planHash'],
    )
    catalog.insert(idx + 1, entry)
    dump(GALLERY / 'catalog.json', catalog)
    print(f"Built Villa Aurelia Part 2 with {len(scene['nodes'])} scene nodes, {len(review['warnings'])} warnings in {DEST}")


if __name__ == '__main__':
    main()
