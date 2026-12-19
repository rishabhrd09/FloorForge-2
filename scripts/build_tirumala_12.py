"""Build Tirumala 12 from the published Tirumala 11 project, then check the layout."""
from __future__ import annotations

import json
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from floorforge.pipeline import run
from floorforge.tirumala_12 import EDITION, build_tirumala_12_plan_reference
from floorforge.tirumala_p11_p12 import _browser_numbers

GALLERY = ROOT / 'examples/gallery'
SOURCE = GALLERY / 'tirumala-11'
DEST = GALLERY / 'tirumala-12'


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def dump(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def project():
    payload = read(SOURCE / 'project.floorforge.json')
    payload['brief']['title'] = 'Tirumala 12'
    meta = payload['customPlan']['tirumalaMeta']
    ref = build_tirumala_12_plan_reference(meta['planReference'])
    meta['roomOrder'] = [r['id'] for f in payload['customPlan']['floors'] for r in f['rooms']]
    meta.update(projectId=ref['sample_id'], finishEdition=EDITION,
                inspiredBy=ref['inspired_by'], planReference=ref)
    payload['notes'] = (
        'Tirumala 12 brings the central bungalow and lantern alley of Bungalow Lake City to the '
        'Tirumala 11 plan. A jhoola hangs above Raj Niwas marble inlay. Warm Limestone '
        '4x4 stretcher-bond flagstone pavers finish the car porch and both outside vehicle slopes, '
        'paired with bedded stone ramp cheeks; Raj Mahal brown, Kota grey, Jaisalmer gold and '
        'Red hexagons remain selectable in Finishes. Rounded stone edges frame the verandah. '
        'Jaisalmer gold covers the entry steps and every tread, riser and landing on both staircases. '
        'Choose Finishes in the walkthrough to compare the large ivory and pearl floors, cream '
        'kitchen and island, sage cabinetry and arched cane wardrobes with their original finishes. '
        'All three floors retain the original rooms, openings, stairs and terraces, including the '
        '4-foot north passage and both Home ICU sliders. An adjustable care bed faces the Home ICU TV. '
        'The colony garden and basketball court '
        'follow Tirumala 10. The design is a concept for review.'
    )
    return _browser_numbers(payload)


def check_layout(build):
    old, new = (read(path / 'building.json') for path in (SOURCE, build))
    for key in ('plot', 'floors', 'footprint', 'footprint_holes', 'floor_plates', 'spaces', 'walls',
                'stairs', 'guards', 'roofs'):
        if old[key] != new[key]:
            raise ValueError(f'Unexpected change to Tirumala 11 {key}')
    extra_openings = [o['id'] for o in new['openings'] if o not in old['openings']]
    if extra_openings != ['kitchen_porch_window'] or [o for o in new['openings'] if o['id'] != 'kitchen_porch_window'] != old['openings']:
        raise ValueError(f'Unexpected change to Tirumala 11 openings: {extra_openings}')
    original, scene = (read(path / 'scene.json') for path in (SOURCE, build))
    for key in ('door_motion', 'sliderControls', 'walk', 'rooms'):
        if original[key] != scene[key]:
            raise ValueError(f'Unexpected change to Tirumala 11 {key}')
    ids = {n['id'] for n in scene['nodes']}
    if len(ids) != len(scene['nodes']):
        raise ValueError('Duplicate node IDs in furnished scene')
    print(f"Verified {len(new['spaces'])} spaces, {len(new['walls'])} walls and {len(new['openings'])} openings")
    return scene


def build_tour(scene):
    groups = [
        ('Garden', 'Whitewashed walls and bright coping borrow their colours from Lake City’s Blue-White Alley. '
         'The verandah swing overlooks a lotus pattern in jasper, jade and gold from Raj Niwas.',
         'exterior north_frontage verandah lotus_inlay jhoola north_gate porch_arrival verandah_step car_porch kota_porch north_gully verandah_closeup '
         'east_arrival colony_overview colony_garden basketball_court evening'),
        ('Living', 'The two-sided sofa keeps the drawing room open to the lounge. '
         'Pearl marble meets warm ivory tile. Use Finishes in the walkthrough to compare the original and cream platforms.',
         'living_to_drawing open_drawing_living living_hall pearl_floor dining island_finish kitchen_from_dining kitchen_run gold_stairs gallery'),
        ('Rooms', 'Teak frames, cane panels and striped cotton throws tie the rooms together. '
         'Use Finishes to raise or lower the back and leg sections of the Home ICU bed.',
         'master_bedroom ivory_floor master_suite medium_bedroom caregiver icu care_bed icu_to_living dressing en_suite'),
        ('Upstairs', 'A jhoola looks down the covered verandah. The study opens to a teak pavilion, '
         'with another seating area on the top floor beside the home office.',
         'upper_swing study_meditation east_terrace office_tv_hall office north_terrace terrace_pergola sun_deck'),
        ('Plans', 'Each cutaway follows Tirumala 11. All 36 spaces, 51 walls and 44 openings across '
         'the three floors retain their original positions and dimensions.',
         'ground first second'),
    ]
    areas = [dict(name=name, note=note, views=[(key, scene['cameras'][key]['label']) for key in keys.split()])
             for name, note, keys in groups]
    if sorted(k for area in areas for k, _ in area['views']) != sorted(scene['presentation']['cameraMenu']):
        raise ValueError('Tour and walkthrough camera lists differ')
    template = Path(__file__).with_name('tirumala_12_tour.html').read_text(encoding='utf-8')
    (DEST / 'tour.html').write_text(template.replace('__AREAS__', json.dumps(areas)), encoding='utf-8')


def main():
    payload = project()
    with tempfile.TemporaryDirectory(prefix='tirumala12-') as work:
        result = run(payload, Path(work), use_cache=False)
        build = Path(result['path'])
        scene = check_layout(build)
        shutil.copytree(build, DEST, dirs_exist_ok=True)
    DEST.chmod(0o755)
    for path in DEST.rglob('*'):
        path.chmod(0o755 if path.is_dir() else 0o644)
    build_tour(scene)
    dump(DEST / 'plan-reference.json', build_tirumala_12_plan_reference(read(SOURCE / 'plan-reference.json')))
    dump(GALLERY / 'briefs/tirumala-12.json', payload)
    catalog = [e for e in read(GALLERY / 'catalog.json') if e['id'] != 'tirumala-12']
    idx = next(i for i, e in enumerate(catalog) if e['id'] == 'tirumala-11')
    entry = dict(catalog[idx], id='tirumala-12', title='Tirumala 12', basedOnSample='tirumala-11',
                 style='Lake City · White garden bungalow', directory='gallery/tirumala-12',
                 description='Tirumala 11’s plan with Lake City whitewash, Raj Niwas marble, teak swings, '
                             'cane furniture and sage linen. Explore all three floors and both Home ICU sliders.',
                 planHash=result['planHash'])
    catalog.insert(idx + 1, entry)
    dump(GALLERY / 'catalog.json', catalog)
    print(f"Built Tirumala 12 with {len(scene['nodes'])} scene nodes in {DEST}")


if __name__ == '__main__':
    main()
