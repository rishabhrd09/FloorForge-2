"""Tirumala 12. A furnishing and garden pass over the Tirumala 11 model.

All distances in the scene are metres, +X is north and +Y is west. Only the
Tirumala 11 compiler constructs room geometry and opening motion.
"""
from __future__ import annotations

import copy
import math
import random

from .scene_kit import Kit
from .tirumala_11 import compile_tirumala_11_plan
from .tirumala_12_verandah import furnish_verandah

EDITION = 'tirumala-12-lake-city-garden'
# Via del Tramonto, web/viewer/src/lake-city/districts.js, cWW and wall cap.
WHITEWASH = '#f7f5f0'
COPING = '#fbfaf7'
FINISHES = {
    'source': 'bungalow-lake-city',
    'walls': {'reference': 'Via del Tramonto · Blue-White Alley', 'color': WHITEWASH, 'coping': COPING},
    'verandah': 'Raj Niwas lotus inlay on cream marble, teak blinds, brass lanterns and a cushioned jhoola',
    'garden': 'Tirumala colony park and basketball court, flower borders and one corner box per level',
    'car_porch': 'Warm Limestone (flagstone) 4×4 stretcher-bond paver slabs on the car porch and both outside slopes, with optional Raj Mahal brown, Kota grey, Jaisalmer gold or red hexagons',
    'steps': 'Soft gold verandah steps with rounded nosings, Jaisalmer gold treads, risers and landings on both staircases',
    'interiors': '1,600 mm warm ivory tiles, 1,200 mm pearl marble in the open lounge, cream quartzite and sage arched cane doors',
}


def build_tirumala_12_plan_reference(source: dict) -> dict:
    ref = copy.deepcopy(source)
    ref.pop('tirumala_11_aesthetics', None)
    ref.update(sample_id='tirumala-12', title='Tirumala 12', based_on='tirumala-11',
               inspired_by=['tirumala-11', 'bungalow-lake-city'],
               tirumala_12_aesthetics=copy.deepcopy(FINISHES))
    return ref


def compile_tirumala_12_plan(intent: dict) -> dict:
    building = compile_tirumala_11_plan(intent)
    # Canonical project JSON sorts the reference map by key. Use the authored
    # room array order for schedules, with generated terraces last on each floor.
    sequence = intent['customPlan']['tirumalaMeta'].get('roomOrder', [])
    order = {key: i for i, key in enumerate(sequence)}
    building['spaces'].sort(key=lambda s: (s['floor'], order.get(s['id'], len(order))))
    # Add the aesthetic 3-bay kitchen-to-car-porch window on g-wall-16 (y=22.0', x=41.25..46.15')
    # so the kitchen looks directly out over the Warm Limestone car porch & arrival gates!
    if not any(o['id'] == 'kitchen_porch_window' for o in building['openings']):
        g16 = next((w for w in building['walls'] if w['id'] == 'g-wall-16' and w['floor'] == 0), None)
        if g16 is not None:
            building['openings'].append({
                'id': 'kitchen_porch_window',
                'floor': 0,
                'wall_id': g16['id'],
                'kind': 'window',
                'offset': 259.08,
                'width': 1493.52,
                'sill': 1000,
                'height': 1420,
                'connects': ['work_bay', 'car_porch'],
                'swing': None,
                'hinge': 'start',
                'a_ft': [41.25, 22.0],
                'b_ft': [46.15, 22.0],
                'wall_ref': 'y=22.0',
                'span_ft': [41.25, 46.15],
                'nominal_width_ft': 4.9,
            })
    building['planning'].update(tirumala12=True, designEdition=EDITION,
                                tirumala12Finishes=copy.deepcopy(FINISHES))
    return building


def _whitewash(scene: dict) -> None:
    mats = scene['materials']
    plaster = dict(color=WHITEWASH, alt='#f2f0eb', texture='plaster', kind='render',
                   roughness=.88, normal=.055, seed=12)
    for name in ('wall', 'bp2-wall-ivory', 't11-stucco-white', 't12-whitewash'):
        mats[name] = plaster.copy()
    mats['t12-coping'] = {**plaster, 'color': COPING, 'alt': WHITEWASH}
    mats['ceiling'] = dict(mats['t12-coping'])
    mats['t12-limestone'] = dict(color='#e8dfce', alt='#d5c8b4', kind='stone', texture='stone',
                                  seed=132, roughness=.52, normal=.17)
    for node in scene['nodes']:
        mat, role = node['material'], node['role']
        if role == 'wall' and mat == 't11-jaisalmer-clad':
            node['material'] = 't12-whitewash'
        elif mat == 't11-jaisalmer-clad' and 'boundary-wall' in node['owner']:
            node['material'] = 't12-whitewash'
        elif node['owner'] == 'verandah/t11-modern-wall' and mat.startswith('t11-jaisalmer'):
            node['material'] = 't12-whitewash'
        elif role in ('band', 'coping', 'post', 'roof') and mat in ('bp2-jodhpur-trim', 't11-jaisalmer-trim'):
            node['material'] = 't12-coping'
        elif role in ('sill', 'window-hood', 'door-portal', 'joinery', 'detail') and mat in (
                'bp2-jodhpur-trim', 'bp2-window-stone', 't11-jaisalmer-trim'):
            node['material'] = 't12-limestone'


def _views(scene: dict, height: float) -> None:
    """One camera list for the offline walkthrough, gallery tour and WebGL plates."""
    cameras = scene['cameras']
    menu = scene['presentation']['cameraMenu'] = []
    scene['presentation']['title'] = 'Lake City garden bungalow'

    def view(key, label, position, target, fov, mode='walk', floor=0, **extra):
        cam = dict(position=list(position), target=list(target), label=label, fov=fov,
                   mode=mode, floor=floor, **extra)
        if mode == 'walk':
            dx, dy, dz = (t - p for p, t in zip(position, target))
            cam.update(enter_walk=True, eye_height_above_ffl_m=position[2] - floor * height,
                       walker=dict(position=list(position), yaw_rad=math.atan2(-dx, dy),
                                   pitch_rad=math.atan2(dz, math.hypot(dx, dy))))
        cameras[key] = cam
        menu.append(key)

    view('exterior', 'The garden house', [25.9, -6.8, 6.2], [7.35, 7.15, 3.73], 43, 'solid')
    cameras['hero'] = cameras['exterior'].copy()
    view('north_frontage', 'North verandahs', [24.6, 7.80, 4.48], [9, 7.80, 4.26], 53, 'solid')
    view('east_arrival', 'East gate', [16.7, -7.9, 2.16], [7.85, 4.6, 3.94], 56, 'solid')
    view('colony_garden', 'Front garden', [16.2, 1.82, 3.26], [27.68, 6.03, 1.53], 53, 'solid')
    view('basketball_court', 'East basketball court', [.75, -24.15, 6], [7.91, -10, 2], 55, 'solid')
    view('colony_overview', 'House, garden and court', [28, -14.4, 32], [13, -1.8, 3.2], 55, 'solid')
    view('north_gate', 'Through the north gate', [17.4, -2.74, 1.18], [10.11, 3.8, 1.44], 48,
         'solid', hideCar=True, openGates=['north-vehicle-gate'])
    view('porch_arrival', 'Driveway and gate', [15.82, 1.60, 1.01], [10.93, 1.79, .01], 51,
         'solid', hideCar=True, openGates=['north-vehicle-gate'])
    view('verandah_step', 'Verandah steps', [11.96, .65, 1.00], [10.68, 3.4, .05], 55,
         'solid', hideCar=True, openGates=['north-vehicle-gate'])
    view('car_porch', 'Inside the car porch', [11.9, 1.36, 1.56], [7.46, 1.82, -.68], 58,
         'solid', hideCar=True)
    view('kota_porch', 'Kota grey · car porch', [13.70, 1.25, 1.45], [9.48, 2.05, -.58], 56,
         'solid', hideCar=True, openGates=['north-vehicle-gate'], finishChoices={'porch': 'kota'})
    view('verandah_closeup', 'Garden lanterns', [16.7, 3.65, 1.94], [11.35, 6.0, 1.60], 42, 'solid')
    view('verandah', 'The front verandah', [11.22, 4.36, 1.55], [10.38, 8.26, 1.29], 66)
    view('lotus_inlay', 'Raj Niwas marble inlay', [10.32, 6.72, 1.53], [10.38, 5.23, .08], 62, hideCar=True)
    view('jhoola', 'The porch swing', [10.18, 7.64, 1.53], [10.78, 4.04, 1.28], 62, hideCar=True)
    view('north_gully', 'The white alley', [11.52, 8.68, 1.56], [11.48, 13.5, 1.30], 64)
    view('open_drawing_living', 'Drawing to living', [9.74, 11.52, 1.56], [5.18, 10.97, 1.12], 64)
    view('living_to_drawing', 'The drawing room', [5.24, 9.39, 1.55], [10.30, 11.46, 1.16], 62)
    view('living_hall', 'The family lounge', [7.56, 8.72, 1.53], [5.43, 11.52, 1.10], 62)
    view('pearl_floor', 'Pearl marble and sofa', [8.91, 9.02, 1.68], [6.05, 10.25, .32], 72)
    view('dining', 'Dining court', [2.39, 8.48, 1.54], [4.10, 6.03, 1.39], 68)
    view('kitchen_from_dining', 'The open kitchen', [3.414, 8.08, 1.53], [3.59, 1.98, 1.14], 61)
    view('kitchen_run', 'Kitchen details', [2.01, 3.84, 1.54], [4.12, 1.37, 1.16], 62)
    view('island_finish', 'Dining and cream island', [2.07, 3.45, 1.64], [4.48, 6.84, .26], 71)
    view('gold_stairs', 'Jaisalmer gold stairs', [.56, 5.40, 1.95], [.52, 7.84, 1.23], 72, 'solid')
    view('ivory_floor', 'Bedroom floor and wardrobe', [3.19, 10.71, 1.68], [1.79, 13.80, .45], 72)
    view('icu', 'Home ICU', [5.85, 7.56, 1.48], [7.9, 4.45, 1.10], 64)
    view('care_bed', 'Home ICU · reclining bed', [6.03, 6.81, 1.48], [8.07, 4.74, .74], 48)
    view('icu_to_living', 'Through the sliders', [6.52, 4.57, 1.52], [7.68, 9.91, 1.24], 66,
         openSliders=['icu_west_slider', 'icu_north_slider'])
    view('master_bedroom', 'Ground suite', [3.18, 10.69, 1.50], [.80, 12.50, 1.11], 63)
    view('caregiver', 'Caregiver room', [8.99, 13.28, 1.51], [10.28, 14.86, 1.02], 69)
    view('master_suite', 'Upstairs suite', [7.54, 14.65, 4.57], [10.45, 11.53, 4.28], 58, floor=1)
    view('medium_bedroom', 'Guest room', [2.86, 10.66, 4.59], [1.66, 13.71, 4.25], 60, floor=1)
    view('dressing', 'Cane wardrobes', [6.675, 12.75, 4.789], [5.49, 11.32, 4.667], 81, floor=1)
    view('en_suite', 'En suite', [5.62, 13.42, 4.58], [5.22, 14.88, 4.16], 70, floor=1)
    view('study_meditation', 'Study and meditation', [6.45, 7.55, 4.56], [8.87, 4.97, 4.17], 65, floor=1)
    view('gallery', 'Family gallery', [5.38, 8.84, 4.68], [3.47, 6.30, 3.06], 65, floor=1)
    view('upper_swing', 'Upper verandah', [10.48, 7.39, 4.65], [10.66, 3.18, 4.29], 61, floor=1)
    view('east_terrace', 'East pavilion', [4.12, 2.08, 4.68], [7.89, 2.02, 4.34], 59, floor=1)
    view('office_tv_hall', 'TV lounge', [9.26, 8.78, 7.74], [6.27, 6.32, 7.31], 62, floor=2)
    view('office', 'Home office', [5.12, 10.05, 7.77], [9.15, 11.72, 7.44], 60, floor=2)
    view('north_terrace', 'Tea under the pergola', [10.98, 3.05, 7.86], [10.82, 8.53, 7.44], 57, floor=2)
    view('sun_deck', 'Sun deck', [5.18, 2.77, 7.77], [7.53, 3.73, 7.20], 62, floor=2)
    view('terrace_pergola', 'Rooftop pavilion', [14.2, 2.2, 8.95], [10.52, 6.02, 7.48], 45, 'solid')
    for floor, key in enumerate(('ground', 'first', 'second')):
        z = floor * height
        view(key, key.title() + ' floor', [14.8, 7.62, 19.2 + z], [6.1, 7.62, .45 + z],
             38, 'dollhouse', floor)
    view('evening', 'Evening on the verandah', [18.5, 2.12, 2.62], [10.70, 6.95, 2.38], 46,
         'solid', grade='dusk')


def finish_tirumala_12(scene: dict, building: dict) -> None:
    from .porch_frontage_craft import upgrade_tirumala_12_porch_and_frontage
    from .tirumala_12_finishes import apply_finishes
    from .tirumala_12_garden import plant_garden
    from .tirumala_12_private import furnish_private
    from .tirumala_12_shared import furnish_shared

    height = scene['floor_height']
    scene['context'].update(project_id='tirumala-12', lakeCitySurroundings=False, gardenFrontage=True)
    scene['solar'] = dict(azimuth_deg=38, elevation_deg=39, vector_local=[.612, -.479, .629],
                          method='Illustrative morning light for the north and east elevations')
    scene['presentation']['exterior'].update(contrast=1.10, punch=.31, warmth=.16)
    scene['presentation']['interior'].update(dayLampLevel=.42, daylightExposureScale=.5,
                                               exposureScale=1.13, warmth=.06)
    scene['presentation']['lighting']['day'].update(sun=5.4, sunColor='#fff1dd', skyBounceColor='#f5f9ff', env=.32,
                                                     bounceColor='#fff5e8', bounce=.67)
    scene['presentation']['lighting']['dusk'] = dict(bounce=.20, exposure=1.32, bloom=.25)
    _whitewash(scene)
    _views(scene, height)
    # Merge each kit independently so a change in one room doesn't reseed the garden.
    for seed, furnish in enumerate((furnish_verandah, plant_garden, furnish_shared, furnish_private, upgrade_tirumala_12_porch_and_frontage), 1201):
        kit = Kit(random.Random(seed))
        furnish(kit, scene, building, height)
        scene['assets'].update(kit.assets)
        for table in ('nodes', 'lights', 'furniture', 'colliders', 'editables', 'vegetation'):
            scene[table].extend(getattr(kit, table))
    apply_finishes(scene)
    scene['tirumala12Metrics'] = dict(based_on='tirumala-11', finishes=copy.deepcopy(FINISHES),
                                      vegetation_count=len(scene['vegetation']),
                                      lawn_courts=len(scene['lawns']))
