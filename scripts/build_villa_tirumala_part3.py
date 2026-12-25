"""Build Villa Tirumala Part 3 (First-Floor Grand Home ICU Hall & Matching Raj Niwas Lotus Verandah,
3-Floor Vastu/RCC 6'9"x7' Residential Lift, Very Grand Ground Master Suite, Expanded Store Room,
Enlarged SW Upper Suite, SE Single-Bed Guest/Study Room with no bath). It opens in olive, oak and ivory; the cream, sage and
previous Peacock Blue designs are one tap away in the viewer."""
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
from floorforge.villa_tirumala_part3_plan import (
    EDITION,
    _space_polygon_mm,
    build_villa_tirumala_part3_plan_reference,
    room_kind_map,
)

GALLERY = ROOT / 'examples/gallery'
SOURCE = GALLERY / 'tirumala-12'
DEST = GALLERY / 'villa-tirumala-part-3'


def read(path: Path):
    return json.loads(path.read_text(encoding='utf-8'))


def dump(path: Path, data) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def project() -> dict:
    src = read(SOURCE / 'project.floorforge.json')
    ref = build_villa_tirumala_part3_plan_reference()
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
    payload['brief']['title'] = 'Villa Tirumala Part 3'
    payload['brief']['bedrooms'] = 4
    payload['brief']['storeys'] = 3
    payload['brief']['floor_height_mm'] = int(FLOOR_H_MM)
    payload['brief']['plinth_mm'] = int(PLINTH_MM)
    payload['customPlan']['floors'] = floors_payload
    src_meta = src['customPlan'].get('tirumalaMeta', {})
    payload['customPlan']['tirumalaMeta'] = {
        'projectId': 'villa-tirumala-part-3',
        'finishEdition': EDITION,
        'inspiredBy': ref['inspired_by'],
        'roomOrder': room_order,
        'planReference': ref,
        'colony': src_meta.get('colony'),
        'colonyMaterials': src_meta.get('colonyMaterials'),
        'eastGates': src_meta.get('eastGates', []),
    }
    payload['notes'] = (
        'Villa Tirumala Part 3 evolves Villa Tirumala (Part 1) with the Home ICU elevated to a spacious '
        '331.5 sq ft First-Floor Private Care Hall opening through tall 3-panel glass sliding doors onto '
        'a 508.5 sq ft First-Floor Open Terrace & Verandah paved with the same Raj Niwas Makrana marble and '
        '16-tile lotus pietra-dura inlay as the ground floor verandah; a Vastu- and RCC-optimized 6 ft 9 in x 7 ft '
        '(47.25 sq ft) 3-floor wheelchair/stretcher residential lift paired with an oak-and-plaster U-stair core '
        'in the South-SW zone (strictly outside Brahmasthan); a very grand 352 sq ft Ground SW Master Suite wing '
        '(256 sq ft pure 16x16 suite + walk-in dressing + 63 sq ft spa bath), good Drawing Room, Grand 369 sq ft '
        'Living Hall, 156 sq ft open SE Modular Kitchen, and expanded 52 sq ft Walk-In Store Room; an enlarged '
        '240 sq ft SW Upper Master Suite; the SE Meditation Room converted into a 136 sq ft Small Guest & Study '
        'Bedroom (single bed + computer table, no attached bathroom); '
        'boutique-hotel beds in quiet linens; and a default palette of olive, natural oak, ivory and cream. Cream & light '
        'oak, sage & walnut and the previous Peacock Blue design stay selectable as complete themes or room by room.'
    )
    return _browser_numbers(payload)


def build_tour(scene: dict) -> None:
    groups = [
        ('Exterior & Arrival', 'Olive glass doors & windows, dual North & East Front Elevations, dual Raj Niwas Makrana lotus verandahs, Grand East Entrance Verandah, NE Warm Limestone car porch and Tirumala Colony context.',
         'exterior north_frontage east_front_elevation east_arrival colony_overview verandah east_verandah car_porch'),
        ('Ground Floor', 'NW separate 245 sf Drawing Room flush to North wall, open connected Living (307 sf) + Double-Height Dining (110 sf, well clear of stairs) + Widened 156 sf Open Kitchen (cream quartzite, olive cupboards & a fluted-oak island), NE Pooja Mandir, 38 sf Common Bath, 344 sf Grand SW Master Suite, expanded 52 sf Store Room & Travelable Lift.',
         'drawing_room living_hall puja_mandir dining_atrium kitchen store_room master_bedroom master_dressing ground_master_bath lift_foyer_g stair_court'),
        ('First Floor ICU & Suites', 'Grand 331.5 sq ft First-Floor Home ICU Hall with 3-position profiling care bed, matching Raj Niwas lotus verandah & open botanical terrace, F1 Lift foyer, enlarged 240 sf SW Suite & 136 sf SE Guest/Study Bedroom (single bed + desk, no bath).',
         'f1_home_icu f1_icu_care_zone f1_icu_verandah f1_open_terrace f1_icu_bath lift_foyer_f1 f1_sw_suite f1_guest_study atrium_gallery'),
        ('Second Floor', 'Coastal Executive Studio & TV Lounge, upper lift arrival hall & West coastal pergola rooftop terrace.',
         'stair_top office_tv_hall rooftop_terrace'),
        ('Floor Plans', 'Exact 2,000.00 sq ft Ground, 1,834.00 sq ft First & 1,596.00 sq ft Second floor partitions with the 6′9″ × 7′ lift & U-stair core aligned on every floor.',
         'ground first second'),
    ]
    areas = [dict(name=name, note=note, views=[(key, scene['cameras'][key]['label']) for key in keys.split()])
             for name, note, keys in groups]
    if sorted(k for area in areas for k, _ in area['views']) != sorted(scene['presentation']['cameraMenu']):
        raise ValueError(
            f"Tour and walkthrough camera lists differ:\n"
            f"  tour={sorted(k for area in areas for k, _ in area['views'])}\n"
            f"  menu={sorted(scene['presentation']['cameraMenu'])}"
        )
    template = Path(__file__).with_name('villa_tirumala_tour.html').read_text(encoding='utf-8')
    (DEST / 'tour.html').write_text(template.replace('__AREAS__', json.dumps(areas)), encoding='utf-8')


def main() -> None:
    payload = project()
    with tempfile.TemporaryDirectory(prefix='villa-tirumala-p3-') as work:
        result = run(payload, Path(work), use_cache=False)
        build = Path(result['path'])
        scene = read(build / 'scene.json')
        review = read(build / 'review.json')
        if review['errors']:
            raise ValueError(f"Villa Tirumala Part 3 review errors: {review['errors']}")
        ids = {n['id'] for n in scene['nodes']}
        if len(ids) != len(scene['nodes']):
            raise ValueError('Duplicate node IDs in Villa Tirumala Part 3 scene')
        DEST.mkdir(parents=True, exist_ok=True)
        shutil.copytree(build, DEST, dirs_exist_ok=True)
    DEST.chmod(0o755)
    for path in DEST.rglob('*'):
        path.chmod(0o755 if path.is_dir() else 0o644)
    build_tour(scene)
    dump(DEST / 'plan-reference.json', build_villa_tirumala_part3_plan_reference())
    dump(GALLERY / 'briefs/villa-tirumala-part-3.json', payload)
    catalog = [e for e in read(GALLERY / 'catalog.json') if e['id'] != 'villa-tirumala-part-3']
    # Insert right after villa-tirumala-part-2 (strictly BEFORE bungalow-lake-city & dream-lake-city!)
    anchor_id = 'villa-tirumala-part-2' if any(e['id'] == 'villa-tirumala-part-2' for e in catalog) else 'villa-tirumala'
    idx = next(i for i, e in enumerate(catalog) if e['id'] == anchor_id)
    vt1_idx = next(i for i, e in enumerate(catalog) if e['id'] == 'villa-tirumala')
    entry = dict(
        catalog[vt1_idx],
        id='villa-tirumala-part-3',
        title='Villa Tirumala Part 3',
        basedOnSample='villa-tirumala',
        bedrooms=4,
        style='Olive, oak & ivory · First-floor Home ICU & Lift',
        directory='gallery/villa-tirumala-part-3',
        description='First-floor 331.5 sq ft Home ICU Care Hall opening via glass sliders onto a matching Raj Niwas lotus '
                    'marble verandah & open terrace, 3-floor Vastu-aligned 6′9″ × 7′ wheelchair lift, very grand 352 sq ft Ground SW '
                    'Master Suite wing, expanded 52 sq ft Store Room, 156 sq ft open SE Kitchen, enlarged 240 sq ft SW Upper Suite, '
                    'SE single-bed Guest/Study room (no bath). Olive, oak & ivory interiors with boutique beds; cream, sage and the '
                    'previous Peacock Blue design are selectable.',
        planHash=result['planHash'],
    )
    catalog.insert(idx + 1, entry)
    dump(GALLERY / 'catalog.json', catalog)
    print(f"Built Villa Tirumala Part 3 with {len(scene['nodes'])} scene nodes, {len(review['warnings'])} warnings in {DEST}")


if __name__ == '__main__':
    main()
