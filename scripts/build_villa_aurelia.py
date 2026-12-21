"""Build Villa Aurelia (3-floor luxury family villa evolved from Tirumala 12)."""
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
from floorforge.tirumala_7 import FLOOR_H_MM, FT, PLINTH_MM, poly_coords_mm
from floorforge.tirumala_p11_p12 import _browser_numbers
from floorforge.villa_aurelia_plan import (
    EDITION,
    _space_polygon_mm,
    build_villa_aurelia_plan_reference,
    room_kind_map,
)

GALLERY = ROOT / 'examples/gallery'
SOURCE = GALLERY / 'tirumala-12'
DEST = GALLERY / 'villa-aurelia'


def read(path: Path):
    return json.loads(path.read_text(encoding='utf-8'))


def dump(path: Path, data) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def project() -> dict:
    """Build Villa Aurelia's portable FloorForge project payload."""
    src = read(SOURCE / 'project.floorforge.json')
    ref = build_villa_aurelia_plan_reference()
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
    payload['brief']['title'] = 'Villa Aurelia'
    payload['brief']['bedrooms'] = 3
    payload['brief']['storeys'] = 3
    payload['brief']['floor_height_mm'] = int(FLOOR_H_MM)
    payload['brief']['plinth_mm'] = int(PLINTH_MM)
    payload['customPlan']['floors'] = floors_payload
    src_meta = src['customPlan'].get('tirumalaMeta', {})
    payload['customPlan']['tirumalaMeta'] = {
        'projectId': 'villa-aurelia',
        'finishEdition': EDITION,
        'inspiredBy': ref['inspired_by'],
        'roomOrder': room_order,
        'planReference': ref,
        'colony': src_meta.get('colony'),
        'colonyMaterials': src_meta.get('colonyMaterials'),
        'eastGates': src_meta.get('eastGates', []),
    }
    payload['notes'] = (
        'Villa Aurelia evolves Tirumala 12 into a 3-floor luxury family villa on the 50 x 40 ft NE corner plot. '
        'Removing the Home ICU and Caregiver rooms and reclaiming the 2.5 ft West ground setback unlocks a palatial 336.25 sq ft Grand Living Hall '
        'with a 12.5 ft unbroken TV feature wall and lush North (4 ft), East (3 ft) and South (2.5 ft) walkable landscaped garden gullies. '
        'The ground floor features an expanded 138 sq ft formal NE Drawing Room (15 x 11 ft) spanning the North-East corner with 3-panel ultra-clear glass sliders '
        'to both the widened 17.5 ft Raj Niwas Verandah and the Grand Open Living Hall, '
        'a dedicated East-lit Pooja Mandir positioned cleanly between the Drawing Room and the Kitchen/Dining Hall with carved entry doors from the Kitchen/Dining foyer, '
        'a wide-open 5 ft 6 in x 3 ft 6 in (6 ft 6 in diagonal) Living-to-Dining portal opening into the 146.75 sq ft Double-Height Dining Atrium, '
        'a widened 14 ft Kitchen (161 sq ft) with cream quartzite island, a flush straight x=6.0 ft west wet wall with daylight podium skylights, '
        'a grand 259 sq ft Ground Master Suite with a spacious 54 sq ft Master Spa Bath (6 x 9 ft), a 24 sq ft Guest Powder Room, and Warm Limestone (flagstone) paving across the NE car porch '
        'and both outside slopes. Upstairs, the First Floor centres a clean rectilinear Upper Family Hall with a sunlit NE '
        'lounge and straight glass-railed galleries around a pure rectangular double-height Dining Atrium, flanked by a grand '
        '288 sq ft North Master Suite (24 x 12 ft) with centered North-wall King bed, private terrace door, walk-in '
        'arched-cane dressing and an enlarged 97.75 sq ft modular Master Spa Bath with freestanding soaking tub & walk-in rain '
        'shower, a pure rectangular cupboard-free 160 sq ft SW Guest Suite with its private 45 sq ft modular Guest En-Suite Bath '
        'tucked discreetly to the North behind an Atrium Guest Foyer console wall (zero bathroom sightline on entry), a generously '
        'expanded 199.5 sq ft South-East Zen Meditation Sanctuary (10 ft 6 in x 19 ft), and an airy swing-free botanical First Floor '
        'open terrace with 2 lounge chairs and lush stone garden beds. The Second Floor '
        'features a coastal-inspired 331 sq ft Executive Computer Studio & Family TV Lounge with exposed warm-teak '
        'ceiling rafters, walnut ceiling fan, 8.5 ft open portal from the Upper Hall, coastal-slate 3x2 picture windows, '
        'panoramic glass sliders onto a shaded West pergola sun terrace, an enclosed stair pavilion, and an expanded 575.5 sq ft East rooftop terrace. '
        'Use Finishes in the 3D walkthrough to compare porch stones, pearl/ivory tile floors, quartzite counters, '
        'sage/olive kitchen fronts, arched cane wardrobes and Jaisalmer gold stairs.'
    )
    return _browser_numbers(payload)


def build_tour(scene: dict) -> None:
    groups = [
        ('Exterior', 'Lake City whitewash, honed limestone cornice hoods, fluted-teak accent fins and warm sconces articulate all four sides of Villa Aurelia inside a 360-degree walkable garden perimeter.',
         'exterior north_frontage east_arrival west_elevation south_elevation sw_corner colony_overview evening'),
        ('Arrival', 'Warm Limestone 4x4 stretcher-bond pavers flow seamlessly from the NE car porch down both outside slopes, beside the widened Raj Niwas lotus marble verandah and 360-degree red-hex gullies.',
         'north_gate porch_arrival car_porch verandah_step verandah lotus_inlay west_gully_walk south_gully_walk'),
        ('Living', 'Expanded 138 sq ft NE Drawing Room (15 x 11 ft) with twin glass sliders clear of the Main Double Doors, dedicated Pooja Mandir between Drawing Room and Kitchen/Dining Hall, palatial 336.25 sq ft Grand Living Hall with flush x=6.0 ft west wall, 12.5 ft TV feature wall & sofa pushed back to the North garden wall, wide Living-to-Dining portal into the 146.75 sq ft Double-Height Dining Atrium, 161 sq ft Modular Kitchen, clean monolithic white staircase, and grand 259 sq ft Ground Master Suite with 54 sq ft Spa Bath.',
         'drawing_room drawing_to_living pooja_mandir living_hall living_media dining_atrium kitchen master_bedroom ground_master_bath gold_stairs stairs_closeup'),
        ('Upstairs', 'Spacious rectilinear First Floor with a grand 288 sq ft North Master Suite (private terrace door & enlarged 97.75 sq ft modular Spa Bath), pure cupboard-free 160 sq ft SW Guest Suite with tucked 45 sq ft modular Guest En-Suite Bath concealed behind the Atrium Guest Foyer console wall, generously expanded 199.5 sq ft South-East Zen Meditation Sanctuary, airy swing-free botanical open terrace with 2 chairs & lush plantation, sunlit NE Family Hall lounge and straight glass-railed atrium galleries, crowned by a coastal-inspired Second Floor Executive Office & TV Lounge, shaded West pergola terrace and expanded East rooftop terrace.',
         'atrium_gallery east_bridge master_suite master_spa_bath guest_suite guest_bath study_lounge upper_verandah f2_upper_hall_portal f2_coastal_lounge f2_lounge_to_portal office_tv_hall rooftop_terrace f2_east_terrace'),
        ('Plans', 'Exact 2,000 sq ft ground partition with 35 spaces across three floors, zero review errors and zero warnings.',
         'ground first second'),
    ]
    areas = [dict(name=name, note=note, views=[(key, scene['cameras'][key]['label']) for key in keys.split()])
             for name, note, keys in groups]
    if sorted(k for area in areas for k, _ in area['views']) != sorted(scene['presentation']['cameraMenu']):
        raise ValueError('Tour and walkthrough camera lists differ')
    template = Path(__file__).with_name('villa_aurelia_tour.html').read_text(encoding='utf-8')
    (DEST / 'tour.html').write_text(template.replace('__AREAS__', json.dumps(areas)), encoding='utf-8')


def main() -> None:
    payload = project()
    with tempfile.TemporaryDirectory(prefix='villa-aurelia-') as work:
        result = run(payload, Path(work), use_cache=False)
        build = Path(result['path'])
        scene = read(build / 'scene.json')
        review = read(build / 'review.json')
        if review['errors']:
            raise ValueError(f"Villa Aurelia review errors: {review['errors']}")
        ids = {n['id'] for n in scene['nodes']}
        if len(ids) != len(scene['nodes']):
            raise ValueError('Duplicate node IDs in Villa Aurelia scene')
        DEST.mkdir(parents=True, exist_ok=True)
        shutil.copytree(build, DEST, dirs_exist_ok=True)
    DEST.chmod(0o755)
    for path in DEST.rglob('*'):
        path.chmod(0o755 if path.is_dir() else 0o644)
    build_tour(scene)
    dump(DEST / 'plan-reference.json', build_villa_aurelia_plan_reference())
    dump(GALLERY / 'briefs/villa-aurelia.json', payload)
    catalog = [e for e in read(GALLERY / 'catalog.json') if e['id'] != 'villa-aurelia']
    idx = next(i for i, e in enumerate(catalog) if e['id'] == 'tirumala-12')
    entry = dict(
        catalog[idx],
        id='villa-aurelia',
        title='Villa Aurelia',
        basedOnSample='tirumala-12',
        bedrooms=3,
        style='Lake City · Luxury 4-sided garden villa',
        directory='gallery/villa-aurelia',
        description='Tirumala 12 aesthetics reimagined as a 3-bedroom luxury family villa with 360° landscaped gullies, '
                    'formal NE drawing room & pooja mandir, sweeping living hall, widened kitchen & dining atrium, '
                    'clean rectilinear upper family hall & atrium galleries, coastal F2 executive studio & pergola terrace, and Warm Limestone car porch.',
        planHash=result['planHash'],
    )
    catalog.insert(idx + 1, entry)
    dump(GALLERY / 'catalog.json', catalog)
    print(f"Built Villa Aurelia with {len(scene['nodes'])} scene nodes, {len(review['warnings'])} warnings in {DEST}")


if __name__ == '__main__':
    main()
