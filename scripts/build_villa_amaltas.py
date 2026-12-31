"""Compile Villa Amaltas from native, editable FloorForge rooms and openings.

Run .venv/bin/python scripts/build_villa_amaltas.py from the project root.
All dimensions are clear millimetres. +X runs north to south, +Y west to east.
"""
from pathlib import Path
import json
import sys
import shutil
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from floorforge.model import DesignError, atomic, read_json
from floorforge.custom_plan import compile_plan
from floorforge.villa_amaltas import layout_signature
from floorforge.pipeline import run
from floorforge.intent import fuse

GALLERY = ROOT / 'examples/gallery'
SLUG = 'villa-amaltas'
DEST = GALLERY / SLUG
HEIGHT = 3240


def project():
    floors = [dict(id=f'level-{f}', rooms=[], walls=[], openings=[]) for f in range(3)]
    rooms = {}

    def room(f, name, label, kind, bounds, **opts):
        if len(bounds) == 4 and isinstance(bounds[0], int):
            a, b, c, d = bounds
            bounds = [(a,b), (c,b), (c,d), (a,d)]
        r = dict(id=name, name=label, kind=kind, polygon=[list(p) for p in bounds], **opts)
        floors[f]['rooms'].append(r)
        rooms[name] = f, r['polygon']

    def opening(host, name, side, start, end, kind='door', sill=0, head=2400, **opts):
        f, points = rooms[host]
        axis = 0 if side in ('rear','front') else 1
        offset = min(p[axis] for p in points)
        if 'edgeIndex' in opts:
            i = opts['edgeIndex']
            offset = min(points[i][axis], points[(i+1) % len(points)][axis])
        floors[f]['openings'].append(dict(id=name, roomId=host, side=side, offset=start-offset,
            width=end-start, kind=kind, sill=sill, height=head-sill, **opts))

    def glass(host, name, side, a, b, **options):
        opening(host, name, side, a, b, 'glazed', head=2580, sliding=True,
                slidingPanels=3 if b-a >= 2400 or name=='retreat-slider' else 2, **options)

    def window(host, name, side, a, b, sill=540, head=2610, **opts):
        opening(host, name, side, a, b, 'window', sill=sill, head=head, **opts)

    # Aligned dog-leg core and two naturally lit wet stacks. The two courts
    # stay empty in every higher outline so the compiler can check sky access.
    for f, prefix in enumerate(('g', 'u', 's')):
        core = prefix+'-stair'
        room(f, core, 'South stair', 'stair', (9432,180,12012,5120))
        window(core, prefix+'-stair-light','front',9680,11760,750,2740)
        opening(core, prefix+'-stair-door','left',315,1385,hinge='start',
                swingRoomId=[core,'landing','studio'][f])
        wet = prefix+'-south-bath'
        room(f,wet,['Powder room','East bath','Studio WC'][f],
             'bathroom' if f==1 else 'powder-room',(9432,5300,11050,7670),drain=True)
        window(wet,prefix+'-vent','right',6050,7010,1640,2430)
        floors[f]['walls'].append(dict(id=prefix+'-duct-back', a=[12102,5210],b=[12102,7760]))
        if f==1:
            opening(wet,'east-bath-door','rear',9620,10500)
        else:
            opening(wet,prefix+'-wc-door','left',5500,6410)
        if f<2:
            bath = prefix+'-north-bath'
            room(f,bath,['Garden bath','West bath'][f],'bathroom',(180,5300,2360,7670),drain=True)
            window(bath,prefix+'-north-vent','right',5990,6970,1650,2450)
            opening(bath,prefix+'-bath-door','rear' if f==0 else 'front',1280,2180,hinge='end')

    room(0,'verandah','Verandah','veranda',(0,0,4110,1550),clearAccess=True)
    room(0,'lobby','Outer lobby','outer-lobby',(4110,0,9252,1550))
    room(0,'drawing','Drawing room','drawing-room',(180,1730,4020,5120))
    room(0,'living','Living hall','living',(4200,1730,9252,5120),ceilingStyle='plain-downlights')
    # The neck of the T gives the dining table a direct view over the wash garden.
    spine = [(4200,5300),(9252,5300),(9252,7670),(7670,7670),
             (7670,9570),(4640,9570),(4640,7670),(4200,7670)]
    room(0,'dining','Dining hall','dining',spine,ceilingStyle='plain-downlights')
    room(0,'garden-suite','Garden suite','bedroom',(180,7850,4460,11820))
    room(0,'kitchen','Open kitchen','kitchen',(7850,7850,12012,11820))
    room(0,'wash','Wash garden','drying-yard',(4640,9750,7670,12000),drain=True)
    room(0,'court','Tulsi court','courtyard',(2540,5300,4020,7670),drain=True)
    room(0,'duct','Service duct','courtyard',(11230,5300,12012,7670),serviceOnly=True,drain=True)
    opening('living','main-entry','front',4500,5750,'entry',head=2580)
    window('living','living-west','front',6180,8880,420)
    opening('drawing','salon-door','right',1990,3020)
    window('drawing','salon-west','front',580,3550,460)
    window('drawing','salon-court','rear',2760,3820,1280)
    opening('living','great-room','rear',4400,9050,'cased',head=HEIGHT-150,openSide=True)
    glass('dining','court-slider','left',5440,7490,edgeIndex=7)
    window('dining','garden-picture','rear',4840,7460,340)
    opening('garden-suite','garden-door','right',8000,9030,hinge='start')
    window('garden-suite','garden-east','rear',650,3910,650)
    window('garden-suite','garden-court','front',2760,3840,1550)
    opening('kitchen','kitchen-north','left',8020,9400,'cased',head=HEIGHT-150,openSide=True)
    opening('kitchen','kitchen-west','front',8020,9070,'cased',head=HEIGHT-150,openSide=True)
    opening('kitchen','utility-door','left',9860,10810,hinge='end')
    window('kitchen','kitchen-east','rear',8080,9510,1100)
    window('kitchen','kitchen-east-2','rear',10900,11760,1100)
    window('g-south-bath','duct-inspection','right',6690,7520,220,1300)

    room(1,'loggia','West loggia','veranda',(0,0,7570,1550),clearAccess=True)
    room(1,'west-suite','West suite','bedroom',(2540,1730,7570,5120))
    room(1,'dressing','Dressing room','dress',(180,1730,2360,5120))
    room(1,'landing','Gallery','hall',(7750,180,9252,5120))
    room(1,'family','Family lounge','family',spine)
    room(1,'east-suite','East suite','bedroom',(7850,7850,12012,11820))
    room(1,'library','Reading room','study',[(180,7850),(4460,7850),(4460,11820),
                (2260,11820),(2260,9540),(180,9540)])
    room(1,'mandir','Puja','pooja',(180,9720,2080,11820),altarWall='rear')
    window('mandir','mandir-light','rear',530,1730,1900,2480)
    opening('mandir','mandir-door','front',440,1800,'cased',head=2500)
    glass('west-suite','loggia-slider','front',3100,6970)
    opening('west-suite','west-door','right',3880,4900,hinge='end')
    opening('dressing','wardrobe-arch','right',3260,4520,'cased',head=2500)
    window('dressing','wardrobe-light','front',990,2070,870)
    window('landing','gallery-light','front',7940,9020,440)
    opening('landing','loggia-door','left',300,1280,hinge='start',swingRoomId='loggia')
    opening('landing','landing-link','rear',7890,9080,'cased',head=HEIGHT-150,openSide=True)
    window('family','family-court','left',5540,7460,900,edgeIndex=7)
    window('family','family-east','rear',4840,7460,650)
    opening('east-suite','east-door','left',8030,9050)
    window('east-suite','suite-sunrise','rear',8330,11330,560)
    window('east-suite','east-air','left',10100,11430,1220)
    opening('library','library-door','right',8010,9340,'cased',head=2500)
    window('library','reading-light','rear',2510,4200,820)
    window('library','reading-court','front',2690,3850,950)

    room(2,'sky-deck','Sky terrace','terrace',(0,0,7570,1010),clearAccess=True)
    room(2,'studio','Startup studio','study',[(180,1190),(7750,1190),(7750,180),
        (9252,180),(9252,7670),(7670,7670),(7670,9570),(4640,9570),
        (4640,7670),(4200,7670),(4200,5120),(180,5120)])
    room(2,'meeting','Boardroom','study',(7850,7850,12012,11820))
    room(2,'retreat','Garden terrace','terrace',(0,7850,4460,12000),clearAccess=True)
    window('studio','reception-west','front',7960,9040,500)
    glass('studio','sky-slider','front',490,4400,edgeIndex=0)
    window('studio','studio-west','front',4690,7290,500,edgeIndex=0)
    window('studio','studio-nook','rear',510,2190,1000,edgeIndex=10)
    window('studio','studio-court','left',5640,7390,1000,edgeIndex=9)
    window('studio','studio-east','rear',4850,7380,980)
    glass('studio','retreat-slider','left',7910,9520,edgeIndex=7)
    opening('meeting','meeting-door','left',8020,9050)
    window('meeting','meeting-east','rear',8350,11510,660)
    window('meeting','meeting-north','left',10100,11500,940)
    plan = dict(schema='floorforge.custom-plan/1', units='mm', wallThickness=180,
                floors=floors, frontCourt='planted', doorsClosed=True,
                stairs=[dict(id='south',roomIds=['g-stair','u-stair','s-stair'],
                             flightWidth=1200,landing=1350,tread=280,well=180)])
    brief = dict(title='Villa Amaltas',width_mm=12192,depth_mm=15240,road_bearing_deg=270,
        front_mm=2040,rear_mm=1200,left_mm=0,right_mm=0,storeys=3,bedrooms=3,
        open_kitchen=True,attached_baths=3,roof_access=False,parking=False,pooja=True,
        style='warm',exterior_theme='modern_tropical',interior_theme='bright_natural',
        finish='premium',vastu='moderate',plinth_mm=450,floor_height_mm=HEIGHT,solar_hour=16)
    payload = dict(schema='floorforge.project/0.4',brief=brief,customPlan=plan,
        notes='West-facing mid-row concept. Front lawn and independent stair access. '
              'Keep both party walls blind and both courts and the service duct open to sky. '
              'Assumed site proportions, locality, occupancy and margins require verification. '
              'All dimensions and finishes are for discussion with local design professionals.')
    plan['sampleDesign'] = dict(projectId=SLUG, fittedTo=layout_signature(compile_plan(fuse(payload))))
    return payload


def save(path, data):
    atomic(path, (json.dumps(data, ensure_ascii=False, indent=2)+'\n').encode())


def build():
    payload = project()
    with tempfile.TemporaryDirectory(prefix='amaltas-') as tmp:
        result = run(payload,Path(tmp),use_cache=False)
        path = Path(result['path'])
        review = read_json(path/'review.json')
        print(SLUG, result['planHash'], review['status'], review['warnings'])
        if review['errors']:
            raise RuntimeError('Resolve the plan issues before publishing')
        shutil.copytree(path, DEST, dirs_exist_ok=True)
    save(GALLERY/'briefs'/f'{SLUG}.json', payload)
    records = read_json(GALLERY/'catalog.json')
    item = dict(id=SLUG,title='Villa Amaltas',
        description='A west-facing courtyard villa with a shaded verandah, three private suites, a northeast puja room and an eight-seat design studio with its own stair entrance. Switch between Sandalwood and Monsoon finishes.',
        style='Modern Indian · two palettes',directory='gallery/'+SLUG,bedrooms=3,storeys=3,
        widthFt=40,depthFt=50,roofAccess=False,planHash=result['planHash'])
    catalog = [item if record['id']==SLUG else record for record in records]
    if item not in catalog:
        catalog.append(item)
    if catalog != records:
        save(GALLERY/'catalog.json',catalog)


if __name__ == '__main__':
    try:
        build()
    except DesignError as error:
        print(error.record())
        raise
