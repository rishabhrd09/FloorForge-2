"""Jaisalmer paving and a teak and brass balustrade for the Part 2 stair hall."""
from math import atan2, hypot, pi

import numpy as np
from shapely.geometry import Polygon

from floorforge.scene import transformation
from floorforge.scene_kit import extrude
from floorforge.tirumala_12_paving import HONEY

GOLD = 'bp2-jaisalmer-'
EXT_STEP = 'bp2-ext-step-'
EXT_TONES = ('#ded8cc', '#d5cfc2', '#ccc5b7')
TEAK, BRASS, BRONZE = 'bp2-teak-dark', 'bp2-brass', 'bp2-window-bronze'


def _bounds(scene, n):
    m = transformation(n)
    v = np.array(scene['assets'][n['asset']]['vertices']) @ m[:3, :3].T + m[:3, 3]
    return np.round(v.min(0), 6), np.round(v.max(0), 6)


def _courses(lo, hi, count, stagger=False):
    step = (hi-lo)/count
    for i in range(count+int(stagger)):
        a = lo + step*(i-.5*stagger)
        yield max(lo, a), min(hi, a+step)


def _paving(scene, a, n, index):
    """Inset caps at the authored walking height. Only the bullnose projects."""
    lo, hi = _bounds(scene, n)
    x0, y0, z0 = lo
    x1, y1, z = hi
    storey, role, owner = n['floor'], n['role'], n['owner']
    outside = role == 'step'
    if owner == 'bp2-veranda-steps':
        # The wing walls are plastered. Their horizontal coping is honed warm limestone.
        if z0 > 0:
            n['material'] = EXT_STEP + '0'
        return
    if owner == 'bp2-rear-stairs':
        return
    hall = role == 'finish'
    if hall:
        # Continue through the clear apron before the bottom flight. On the
        # ground floor the same finish returns under the opposite flight.
        x0 = 5.26 if storey == 0 else 10.18
    landing = role == 'stair' and y1-y0 > 2
    direction = 0
    if not hall and not landing:
        if outside:
            direction = {'g-verandah-front': 2, 'g-verandah-carport': 1}.get(owner, -2)
            if owner == 'g-verandah-front':
                y1 = y0+.30  # nested foundation boxes underneath the veranda
        else:
            direction = -1 if y0 < 8 else 1
    # Preserve the outside apron under the entire step and the stair's original waist.
    thick = .004 if hall else .029
    palette_prefix = EXT_STEP if outside else GOLD
    palette_count = len(EXT_TONES) if outside else len(HONEY)
    recess_mat = (EXT_STEP + 'recess') if outside else (GOLD + 'recess')
    base_mat = 'hb-plinth' if outside else (GOLD + str((index + 2) % 4))
    n.update(asset=a.cube, position=[(x0+x1)/2, (y0+y1)/2, (z+z0-thick)/2],
             scale=[x1-x0, y1-y0, z-z0-thick], rotation=[0., 0., 0.],
             material=base_mat)
    along_y = abs(direction) == 1 or (not direction and not hall)
    u0,u1,v0,v1 = (y0,y1,x0,x1) if along_y else (x0,x1,y0,y1)
    length = v1-v0
    count = max(1,round((u1-u0)/.60))
    rows = max(1,round(length/.30))
    if landing:
        direction = -1 if x0 < 7 else 1
    for row, (p, q) in enumerate(_courses(v0,v1,rows)):
        nose = (direction > 0 and row == 0) or (direction < 0 and row == rows-1)
        edge = (.014 if outside else .011) if nose else 0.
        p += -.001-edge if nose and direction > 0 else .0015
        q -= -.001-edge if nose and direction < 0 else .0015
        for col, (left,right) in enumerate(_courses(u0,u1,count,row%2 != 0)):
            l, r = left+.0017, right-.0017
            mat = palette_prefix + str((index + row * 3 + col) % palette_count)
            riser_mat = (EXT_STEP + '2') if outside else mat
            def place(u, v, base, end, high, top, suffix, material):
                bounds = (v,u,base,high,end,top) if along_y else (u,v,base,end,high,top)
                a.rect(bounds,material,storey,role, f"{n['id']}/{suffix}-{row}-{col}",owner)
            # The front edge of the cap is continuous stone, with a recessed drip line.
            place(l,p,z-thick,r,q,z,'paver',mat)
            if not nose:
                continue
            face = v0 if direction > 0 else v1
            riser = .15 if outside else .18
            lower = z-riser
            if landing:
                # Only the arriving flight needs a final riser beneath its landing.
                if (direction < 0 and l >= 8.26) or (direction > 0 and r <= 8.46):
                    continue
                if direction < 0:
                    r = min(8.26,r)
                else:
                    l = max(8.46,l)
            front,back = (face-.005,face+.007) if direction>0 else (face-.007,face+.005)
            place(l,front,lower,r,back,z-thick-.005,'riser',riser_mat)
            place(l,front,z-thick-.005,r,back,z-thick,'drip',recess_mat)


def _newel(a, x, y, z, level, owner, height=1.04):
    """Square plinth, lathe-turned shaft, brass collars and a polished acorn cap."""
    def post(base, width, h, mat):
        a.rb((x,y,z+base+h/2), (width,width,h), mat, level, 'railing', r=.007, owner=owner)
    post(0, .124, .056, BRONZE)
    post(.056, .105, .145, TEAK)
    post(.193, .116, .022, BRASS)
    neck = height-.18
    profile = [(0,.209),(.051,.209),(.051,.236),(.039,.252),(.031,.28),(.033,.33),
               (.043,.381),(.043,.408),(.038,.44),(.029,neck-.091),(.036,neck-.049),
               (.046,neck-.038),(.046,neck),(0,neck)]
    a.lathe((x,y,z),profile,TEAK,level,'railing',owner=owner)
    post(neck-.005,.103,.163,TEAK)
    post(height-.035,.117,.024,BRASS)
    post(height-.011,.121,.029,TEAK)
    for t, radius in ((.239,.049),(.394,.045),(neck-.046,.046)):
        a.cylinder((x,y,z+t),radius,.014,BRASS,level,'railing',owner=owner)
    cap = [(0,0),(.046,0),(.046,.012),(.03,.022),(.032,.035),(.044,.052),
           (.043,.067),(.033,.083),(.012,.095),(0,.102)]
    a.lathe((x,y,z+height+.018),cap,BRASS,level,'railing',owner=owner)


def _rail(a, start, end, level, owner):
    delta = np.subtract(end,start)
    length = np.linalg.norm(delta)
    section = [(-.039,-.026),(.039,-.026),(.044,-.012),(.044,.007),
                                   (.037,.02),(.021,.028),(-.021,.028),(-.037,.02),
                                   (-.044,.007),(-.044,-.012)]
    mesh = a.asset(extrude(Polygon([(-z,w) for w,z in section]), -length/2, length/2))
    # Vertical section, rolled so the flat base follows the rake.
    direction = atan2(delta[1],delta[0])
    pitch = atan2(hypot(*delta[:2]), delta[2])
    a.node(mesh,TEAK,np.add(start,end)/2,rot=(0,pitch,direction),floor=level,role='railing',owner=owner)
    for dz, radius, mat in ((-.043,.013,BRASS),(-.069,.015,BRONZE)):
        a.beam(np.add(start,(0,0,dz)),np.add(end,(0,0,dz)),radius,mat,level,'railing',owner)


def _flight(a, st, H, returning):
    """Follow the same inner edge and rise as each original flight."""
    level = st['floor']
    tread, rise = st['tread_mm']/1000, st['riser_mm']/1000
    width, landing = st['flight_width']/1000, st['landing_mm']/1000
    count = st['riser_count']//2-1
    low = st['x']/1000+landing
    high = low+tread*count
    x0, sign = (low,1) if returning else (high,-1)
    y = st['y']/1000 + width + (st['well']/1000+.052 if returning else -.052)
    base = H*(level+.5*returning)
    owner = st['id']+('/return' if returning else '/ascent')
    # The sloping stone soffit closes the exposed underside of the original box steps.
    length = high-low
    # Underside is below the lowest back corner of each tread, including
    # the point where the flight meets the half landing.
    profile = Polygon([(0,-.288),(length,count*rise-.288),(length,count*rise+.025),(0,.025)])
    if not returning:
        profile = profile.intersection(Polygon([(0,0),(length,0),(length,H),(0,H)]))
    start_y = y+.052-width if not returning else y-.052+width
    a.node(a.asset(extrude(profile,0,width)),GOLD+'2',(x0,start_y,base),
           rot=(pi/2,0,0 if returning else pi),floor=level,role='stair',owner=owner)
    def at(t):
        return x0 + sign*t*tread, y, base+.96+(t+1)*rise
    _rail(a,at(0),at(count),level,owner)
    _newel(a,x0,y,base+rise,level,owner)
    _newel(a,x0+sign*length,y,base+(count+1)*rise,level,owner)
    # Two pickets and a pointed brass leaf in each bay. The leaves recall the fanlights.
    leaf = Polygon([(0,-.16),(.053,-.034),(.053,.034),(0,.16),(-.053,.034),(-.053,-.034)])
    asset = a.asset(extrude(leaf.difference(leaf.buffer(-.008)), -.007, .007))
    for i in range(count):
        foot = base+(i+1)*rise
        for k in (.24,.76):
            x, _, z = at(i+k)
            a.cylinder((x,y,(z+foot-.06)/2),.011,z-foot-.06,BRONZE,level,'railing',owner=owner)
            for h, radius in ((foot+.022,.021),(foot+.20,.015),(z-.126,.016)):
                a.cylinder((x,y,h),radius,.029,BRASS,level,'railing',owner=owner)
        x, _, z = at(i+.5)
        a.node(asset,BRASS,(x,y,foot+.496),rot=(pi/2,0,0),floor=level,role='railing',owner=owner)
        for d in (-1,1):
            a.beam((x+d*.05,y,foot+.496),(x+d*.074,y,foot+.496),.007,BRASS,level,'railing',owner)
    # A low stone skirting steps up along the wall. Recessed brass surrounds
    # and frosted diffusers mark every third tread without projecting into the run.
    wall = start_y-sign*.017
    for i in range(count):
        top = base+(i+1)*rise
        x = x0+sign*(i+.5)*tread
        a.rect((x-tread/2,wall-.01,top-.01,x+tread/2,wall+.01,top+.095),GOLD+'2',level,'stair',owner=owner)
        if i%3==1:
            for offset,w,h,mat in ((.0,.134,.072,BRASS),(.007,.105,.038,BRONZE),(.011,.095,.019,'bp2-warm-light')):
                a.rb((x,wall-sign*offset,top+.211), (w,.012,h),mat,level,'fixture',.004,owner=owner)
    # The two quiet inset lines rise in parallel with the rail.
    for lift, mat, thickness in ((.563,GOLD+'1',.021),(.613,BRASS,.006)):
        a.beam((x0,wall,base+lift),(x0+sign*length,wall,base+count*rise+lift),thickness,mat,level,'railing',owner)
    return at(0), at(count)


def gold_stairs(scene, building, a):
    for i, tone in enumerate(HONEY):
        scene['materials'][GOLD+str(i)] = dict(kind='jaisalmer',color=tone,alt='#9c6536',
                                              tile_m=[1.86,1.24],roughness=.62,normal=.36,seed=412+i)
    scene['materials'][GOLD+'recess'] = dict(kind='jaisalmer',color='#966433',roughness=.78)
    for i, tone in enumerate(EXT_TONES):
        scene['materials'][EXT_STEP+str(i)] = dict(kind='stone',texture='stone',color=tone,alt='#bfb8a9',
                                                  roughness=.50+i*.02,seed=201+i)
    scene['materials'][EXT_STEP+'recess'] = dict(kind='stone',texture='stone',color='#8c857a',roughness=.74,seed=204)
    # The metal ladder above the roof belongs to a different assembly.
    a.nodes[:] = [n for n in a.nodes if not (n['role']=='railing' and n['material'] in ('walnut','frame'))]
    # Terminate the cornice where the landing ceiling ends, keeping the
    # stairwell walls clear for the raking trim across the floor line.
    for n in a.nodes:
        if n['role']=='wall-panel' and n['owner'] in ('g-stair','f-stair') and n['material']=='hb-limewash':
            lo,hi = _bounds(scene,n)
            depth = .05 if hi[2]-lo[2]>.055 else .025
            outline = Polygon([(9.03,lo[1]),(hi[0],lo[1]),(hi[0],hi[1]),(9.03,hi[1]),
                               (9.03,hi[1]-depth),(hi[0]-depth,hi[1]-depth),
                               (hi[0]-depth,lo[1]+depth),(9.03,lo[1]+depth)])
            n['asset'] = a.asset(extrude(outline,lo[2],hi[2]))
    steps = [n for n in a.nodes if n['role'] in ('step','stair') or
             (n['role']=='finish' and n['owner'] in ('g-stair','f-stair'))]
    for i,n in enumerate(steps):
        _paving(scene,a,n,i)
    # The front entrance has three independent steps and a fourth rise into
    # the veranda plinth. Its exposed riser belongs to the plinth, not a step.
    for i,(x,X) in enumerate(_courses(1.68,3.58,3)):
        a.rect((x+.002,-1.419,-.15,X-.002,-1.397,.012),EXT_STEP+str(i % len(EXT_TONES)),0,'step',
               f'g-entry-steps-edge-{i}','g-verandah-front')
    last = None
    for st in sorted(building['stairs'], key=lambda s:s['floor']):
        lower, mid = _flight(a,st,scene['floor_height'],False)
        turn, top = _flight(a,st,scene['floor_height'],True)
        # Face the exposed slab end where the flight above meets the landing.
        x,y,z = 8.98,7.16,scene['floor_height']*(st['floor']+1)
        a.rect((x-.012,y,z-.162,x+.005,y+1.30,z-.026),GOLD+'2',st['floor']+1,'stair',owner=st['id'])
        # Short handrail returns meet both newel heads across the well.
        _rail(a,mid,turn,st['floor'],st['id'])
        if last:
            _rail(a,last,lower,st['floor'],st['id'])
        last = top
    return dict(pavers=sum('/paver-' in n['id'] for n in a.nodes),flights=2*len(building['stairs']))
