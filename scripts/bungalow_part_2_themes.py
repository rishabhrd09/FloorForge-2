"""Room-specific upholstery, woven dhurries and interior palettes for Bungalow Part 2."""
from math import cos, pi, sin

import numpy as np
from shapely.affinity import rotate, scale, translate
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

from floorforge.model import sha
from floorforge.scene_kit import extrude
from scripts.bungalow_part_2_windows import _drapes
from scripts.bungalow_part_2_interiors import (
    BRASS, CANE, HONEY, SCHEMES, STONE, WHITE, _arch, _pad, _upright,
)

ROOMS = {'g-drawing':'Drawing room', 'g-office':'Office', 'f-lounge':'Family lounge'}
# Rich upholstery, soft upholstery, contrasting pillows, rug ground, plaster, timber, drapery.
PALETTES = {
    'jade': ('Peacock & ivory', '#195759', '#eee4ce', '#cd823b', '#adc2af', '#aac1b0', '#714731', '#f4e8cf'),
    'indigo': ('Monsoon blue', '#263d63', '#b9cdd6', '#ae5835', '#e6d7b9', '#afc3d0', '#513727', '#e5e9e9'),
    'rose': ('Desert rose', '#954b3c', '#f1d2ae', '#536647', '#dbac92', '#e5bca2', '#88563b', '#f7e6da'),
}
SLOTS = ('deep','soft','accent','ground','plaster','wood','curtain')
BED_ACCENTS = {
    'indigo': ('#315481','#637c9d','#627497','#437180'),
    'rose': ('#a05d51','#b47762','#9e695d','#ab7152'),
}


def _themes(scene):
    """Each room has its own surface names. Variants change materials, never geometry."""
    mats = scene['materials']
    choices = []
    presets = []
    for key,(title,*colors) in PALETTES.items():
        presets.append(dict(id=key,label=title,colors=[colors[i] for i in (0,3,1,2,5)]))
        for i,(slot,color) in enumerate(zip(SLOTS,colors)):
            kind = dict(plaster='render',wood='wood',ground='rug').get(slot,'fabric')
            desc = dict(kind=kind,color=color,roughness=.46 if kind=='wood' else .93,seed=521+i)
            if kind=='rug':
                desc.update(alt=colors[1],normal=.46)
            if kind=='render':
                desc.update(normal=.12)
            mats[f'bp2-{key}-{slot}'] = desc
    for rid,label in ROOMS.items():
        prefix = rid+'-'
        options = []
        for key,(name,deep,*_) in PALETTES.items():
            swaps = {prefix+slot:f'bp2-{key}-{slot}' for slot in SLOTS}
            if key=='jade':
                for src,dest in swaps.items():
                    mats[src] = mats[dest].copy()
            options.append(dict(id=key,label=name,color=deep,materialMap=swaps))
        choices.append(dict(id=rid,label=label,default='jade',options=options))
    # Keep the existing four distinct bedroom schemes as the first choice.
    options = []
    for key,(name,color,*_) in PALETTES.items():
        swaps = {}
        for i,scheme in enumerate(SCHEMES.values()):
            for base,weight in ((scheme.textile,1.),(scheme.cabinet,.83),(scheme.plaster,.29)):
                dest = base if key=='jade' else base+'-'+key
                if key!='jade':
                    rgb = bytes.fromhex(BED_ACCENTS[key][i][1:])
                    tone = '#'+bytes(round(c*weight+247*(1-weight)) for c in rgb).hex()
                    mats[dest] = dict(mats[base],color=tone)
                swaps[base] = dest
        options.append(dict(id=key,label='Room colours' if key=='jade' else name,color=color,materialMap=swaps))
    choices.append(dict(id='bedrooms',label='Bedroom accents',default='jade',options=options))
    scene.update(finishOptions=choices,finishPresets=presets)


def _dhurrie(a, n, room):
    """A stepped lozenge field and four-petal block print inside a double woven border."""
    v = np.array(a.assets[n['asset']]['vertices'])
    x,y,_ = v.min(axis=0)
    X,Y,z = v.max(axis=0)
    cx,cy = (x+X)/2,(y+Y)/2
    w,h = X-x,Y-y
    n['material'] = room+'-ground'
    def weave(shape, mat, lift=0):
        a.poly_mesh(shape,z+lift,z+lift+.0009,mat,n['floor'],'rug',owner=room+'/dhurrie')
    def inset(d):
        return box(x+d,y+d,X-d,Y-d)
    dark,contrast,linen = room+'-deep', room+'-accent', room+'-soft'
    for start,end,mat in ((.012,.032,dark),(.046,.052,contrast),(.067,.177,dark),
                          (.189,.201,linen),(.214,.225,contrast),(.247,.255,dark)):
        weave(inset(start).difference(inset(end)),mat)
    # Small quatrefoils are instanced individually for a compact GLB.
    petal = Polygon([(0,0),(-.011,.017),(-.009,.028),(0,.038),(.009,.028),(.011,.017)])
    flower = unary_union([rotate(petal,j*90,origin=(0,0)) for j in range(4)]+[Point(0,0).buffer(.007,4)])
    motifs = {}
    def motif(poly, u, v, mat, dz):
        if poly not in motifs:
            motifs[poly] = a.asset(extrude(poly,0,.0009))
        k = motifs[poly]
        a.node(k,mat,(u,v,z+dz),floor=n['floor'],role='rug',owner=room+'/dhurrie')
    def positions(a,b):
        return np.linspace(a,b,round((b-a)/.125)+1)
    for u in positions(x+.122,X-.122):
        for v in (y+.122,Y-.122):
            motif(flower,u,v,linen,.001)
    for v in positions(y+.122,Y-.122)[1:-1]:
        for u in (x+.122,X-.122):
            motif(flower,u,v,linen,.001)
    def diamond(r):
        return Polygon([(0,r),(r,0),(0,-r),(-r,0)])
    star = unary_union([diamond(.076),box(-.053,-.053,.053,.053)])
    for i,u in enumerate(np.linspace(x+.405,X-.405,5)):
        for j,v in enumerate(np.linspace(y+.405,Y-.405,5)):
            if i==2 and j==2:
                continue
            if room=='g-office':
                design = diamond(.075).difference(diamond(.061))
                motif(design,u,v,dark,.0001)
                motif(diamond(.03),u,v,contrast,.0001)
            elif room=='f-lounge':
                motif(scale(flower,2.45,2.45,origin=(0,0)),u,v,dark if (i+j)%2 else contrast,.0001)
                motif(diamond(.018),u,v,linen,.0011)
            elif (i+j)%2:
                motif(scale(flower,1.6,1.6,origin=(0,0)),u,v,dark,.0001)
            else:
                motif(star.difference(diamond(.046)),u,v,contrast,.0001)
                motif(diamond(.035),u,v,linen,.0001)
    for sz,mat in ((.336,dark),(.274,linen),(.218,contrast),(.152,dark)):
        medallion = diamond(sz).union(box(-sz*.68,-sz*.68,sz*.68,sz*.68))
        weave(translate(medallion.difference(medallion.buffer(-.017)),cx,cy),mat)


def _panelled_wall(f, width, room, edges, base=.98):
    """Painted field with timber side flutes and narrow picture mouldings."""
    half = width/2
    f.box(0,.009,(base+3.12)/2,(width,.006,3.12-base),room+'-plaster','wall-panel')
    for h,d in ((base,.026),(3.115,.034)):
        f.box(0,.017,h,(width,.021,d),room+'-wood','wall-panel')
        f.box(0,.029,h,(width,.004,.006),BRASS,'wall-panel')
    for sign in (-1,1):
        for j in range(round((half-edges[-1])/.038)):
            x = sign*(half-.018-j*.038)
            f.box(x,.018,(base+3.12)/2,(.023,.014,3.12-base),room+'-wood','wall-panel')
    for left,right in zip(edges,edges[1:]):
        u, pitch = (left+right)/2, right-left
        col = _arch(pitch-.055,base+.07,3.032,min(.31,pitch*.34))
        _upright(f,col.difference(col.buffer(-.015)),.015,.006,'bp2-wardrobe-ivory','wall-panel',u=u)
        line = col.buffer(-.028)
        _upright(f,line.difference(line.buffer(-.005)),.016,.005,BRASS,'wall-panel',u=u)


def _print(f,w,h,room,variant):
    """Layered lakeside miniatures in the four original frames."""
    paper = box(-w/2,-h/2,w/2,h/2)
    def colour(shape,layer,mat):
        _upright(f,paper.intersection(shape),layer*.0016,.0014,mat,'art')
    colour(paper,0,'bp2-sky')
    colour(Point((.24 if variant%2 else -.20)*w,h*.197).buffer(.143*h,24),1,room+'-accent')
    for j,mat in enumerate([room+'-ground', room+'-deep','bp2-forest']):
        ridge = [(x,h*(.06-.093*j+.099*sin(7*x+variant+2*j)+.043*cos(17*x+j)))
                 for x in np.linspace(-w/2,w/2,64)]
        colour(Polygon([(-w/2,-h),*ridge,(w/2,-h)]),2+j,mat)
    colour(box(-w,-h,w,-h*.19),5,room+'-deep')
    for i in range(5):
        x = w*.26*cos(3*i+variant)
        y = -h*(.225+.05*i)
        colour(box(x-w*.14,y,x+w*.14,y+.003),6,'bp2-sky')
    # An arched pavilion on the near shore, echoed in the gilded mount.
    u = w*(-.18 if variant%2 else .16)
    k = h*.18
    def rect(l,b,r,t):
        return box(u+k*l,k*b,u+k*r,k*t)
    dome = Point(u,k*.7).buffer(k*.71,16).intersection(rect(-1,.70,1,1.5))
    form = unary_union([rect(-1.1,-1.1,1.1,-.88),rect(-.98,.54,.98,.72),dome,rect(-.042,1.36,.042,1.67)]
                       +[rect(i-.05,-.93,i+.05,.58) for i in (-.8,-.27,.27,.8)])
    if room=='g-office':
        # A small row of arches stretches across the lake behind the desk.
        form = unary_union([translate(scale(form,.74,.86,origin=(u,0)),j*k*1.5,0) for j in (-1,0,1)])
    if variant==13:
        # A boat under sail for the diwan wall.
        form = Polygon([(u-k,-k),(u+k,-k),(u+1.47*k,-.57*k),(u-1.47*k,-.57*k)]).union(
            Polygon([(u,-.5*k),(u+1.05*k,-.5*k),(u,1.74*k)])).union(
            Polygon([(u-.13*k,-.5*k),(u-1.13*k,-.5*k),(u-.13*k,1.34*k)]))
    colour(form,7,'bp2-sky')
    # The fine dark outline separates the pavilion from the pale sky.
    colour(form.boundary.buffer(.004),8,room+'-wood')
    colour(paper.difference(paper.buffer(-.009)),9,BRASS)


def _inlay_desk(f, room):
    """Reeded pedestal fronts, a leather modesty panel, brass trims and cane chair pads."""
    for side in (-1,1):
        u = side*.63
        f.box(u,-.412,.366,(.398,.012,.655),room+'-deep','detail')
        for dx in np.linspace(-.178,.178,13):
            f.cyl(u+dx,-.42,.366,.009,.638,room+'-wood','detail')
        for z in (.053,.68):
            f.box(u,-.426,z,(.39,.009,.012),BRASS,'detail')
        for z in (.14,.36,.58):
            f.box(u,.469,z,(.136,.012,.013),BRASS,'detail')
        f.rbox(side*.45,-.825,.494,(.366,.345,.055),room+'-soft',.018)
    f.box(0,-.402,.497,(.788,.012,.416),room+'-deep','detail')
    for z in (.309,.686,.75):
        f.box(0,-.427,z,(1.69 if z==.75 else .753,.008,.007),BRASS,'detail')
    _pad(f,0,.924,.689,(.395,.119,.212),room+'-accent',.17)


def _table(f,room):
    f.rbox(0,0,.441,(1.195,.615,.024),STONE,.008,'detail')
    f.box(0,0,.427,(1.185,.607,.008),BRASS,'detail')
    for u in (-.525,.525):
        for v in (-.26,.26):
            f.cyl(u,v,.038,.033,.051,BRASS,'detail')
    for i,material in enumerate((room+'-deep','bp2-bed-linen',room+'-accent')):
        f.box(.32,.05,.467+.03*i,(.252,.19,.029),material,'detail')


def finish_rooms(scene,building,a,frame):
    _themes(scene)
    rooms = {r['id']:r for r in building['spaces']}
    for oid, centre, angle, radius, level in (
        ('g-office-east',(19.697,2.18),pi/2,.75,0),
        ('f-lounge-rear-1',(6.61,15.205),pi,.75,1),
        ('f-lounge-rear-2',(11.31,15.205),pi,.75,1)):
        a.nodes[:] = [n for n in a.nodes if not(n['owner']==oid and n['role']=='curtain')]
        f = frame(a,centre,angle,level*scene['floor_height']+.75,level,oid)
        _drapes(f,radius,.115,.75,2.25)
    nodes = {n['id']:n for n in a.nodes}
    # Only change the registered pieces belonging to each room, keeping the editor anchors.
    for item in scene['editables']:
        room = item['roomId']
        if room not in ROOMS:
            continue
        label = item['id'].split('/')[-1]
        level = item['floor']
        t = room+'-'
        parts = [nodes[k] for k in item['nodeIds']]
        mapping = {'hb-teak':t+'wood','hb-teak-dark':'bp2-teak-dark','bp2-teak':t+'wood',
                   'hb-pot-red':t+'accent','hb-sign-yellow':t+'ground','hb-leather':t+'deep',
                   'hb-steel':BRASS,'hb-durrie':t+'soft','hb-almirah':t+'deep',
                   'fabric-dark':t+'deep','hb-pot-pink':t+'deep','hb-cane':CANE}
        if label=='sofa':
            mapping.update({WHITE:t+'deep' if room=='g-drawing' else t+'soft',
                            'bp2-sage-linen':t+'soft'})
        elif label=='armchair-1':
            mapping.update({'bp2-sage-linen':t+'soft','bp2-lagoon-linen':t+'deep',WHITE:t+'accent'})
        elif label=='diwan':
            mapping.update({WHITE:t+'soft','bp2-sage-linen':t+'deep',HONEY:t+'accent'})
        for n in parts:
            n['material'] = mapping.get(n['material'],n['material'])
        mark = len(a.nodes)
        angle = -pi/2 if room=='f-lounge' else 0
        f = frame(a,item['pivot'],angle,level*scene['floor_height'],level,item['id'])
        if label=='officer-desk':
            _inlay_desk(f,room)
        elif label=='centre-table':
            _table(f,room)
        elif label=='sofa':
            if room=='f-lounge':
                for side in (-1,1):
                    _pad(f,side*.678,-.142,.622,(.367,.176,.356),t+'deep',.19)
            _pad(f,0,.102 if room=='g-drawing' else -.093,.60,(.545,.168,.251),t+'accent',-.13)
        elif label=='almirah':
            # Two brass-edged, arched cane fronts inside the existing office case.
            door = frame(a,(13.412,.75),-pi/2,0,0,item['id'])
            for u in (-.21,.21):
                profile = _arch(.323,.318,1.713,.161)
                _upright(door,profile,.004,.006,CANE,u=u)
                _upright(door,profile.buffer(.01).difference(profile),.007,.006,BRASS,u=u)
        additions = a.nodes[mark:]
        item['nodeIds'].extend(n['id'] for n in additions)
        item['anchorHash'] = sha({'room':rooms[room]['clear'],'nodes':parts+additions})
    windows = {o['id']:r for o in building['openings'] for r in o['connects'] if r in ROOMS and o['kind']=='window'}
    for n in nodes.values():
        if n['role']=='curtain' and n['owner'] in windows:
            rid = windows[n['owner']]
            if n['material'] in ('bp2-bedroom-drape','hb-curtain'):
                n['material'] = rid+'-curtain'
            elif n['material']=='bp2-hem':
                n['material'] = rid+'-accent'
        if n['material']=='hb-white-steel' and n['floor']==0:
            v = np.array(a.assets[n['asset']]['vertices'])
            if 17 < v[:,0].mean() < 19 and 4.35 < v[:,1].mean() < 4.43:
                n['material']=BRASS
        if n['role']=='rug' and n['material']=='bp2-bedroom-rug':
            v = np.array(a.assets[n['asset']]['vertices'])
            for rid in ROOMS:
                if n['floor']==rooms[rid]['floor'] and Polygon(rooms[rid]['clear']).covers(Point(v[:,:2].mean(0)*1000)):
                    _dhurrie(a,n,rid)
        if n['role']=='art' and n['material'] in ('art','art-2'):
            x,y,z = n['position']
            for rid in ROOMS:
                if n['floor']==rooms[rid]['floor'] and Polygon(rooms[rid]['clear']).covers(Point(x*1000,y*1000)):
                    n['material']='bp2-sky'
                    f = frame(a,(x,y),n['rotation'][2],z,n['floor'],rid+'/art')
                    f.ox,f.oy = f.at(0,.003)
                    _print(f,n['scale'][0],n['scale'][2],rid,round(x))
    for rid,origin,angle,width,divisions in (
        ('g-drawing',(7.32,6.93),pi,3.88,[-1.78,-1.14,.46,1.78]),
        ('g-drawing',(12.66,3.90),pi/2,2.02,[-.89,.89]),
        ('g-office',(16.232,4.43),pi,6.24,[-2.80,-.99,.99,2.80]),
        ('f-lounge',(5.26,13.19),-pi/2,3.47,[-1.51,.03,1.51])):
        level = rooms[rid]['floor']
        _panelled_wall(frame(a,origin,angle,level*scene['floor_height'],level,rid+'/panels'),width,rid,divisions)
    # A subtle brass lotus relief fills the second panel over the cane settee.
    f = frame(a,(5.26,13.93),-pi/2,5.55,1,'f-lounge/relief')
    shape = Point(0,0).buffer(.36,48)
    _upright(f,shape,.021,.008,'f-lounge-deep','art')
    _upright(f,shape.difference(shape.buffer(-.013)),.027,.005,BRASS,'art')
    petal = Polygon([(0,.033),(-.048,.145),(-.046,.219),(0,.317),(.046,.219),(.048,.145)])
    for i in range(12):
        single = rotate(petal,i*30,origin=(0,0))
        _upright(f,single.difference(single.buffer(-.009)),.027,.006,BRASS,'art')
    _upright(f,Point(0,0).buffer(.048),.03,.008,BRASS,'art')
    return [p['label'] for p in scene['finishPresets']]
