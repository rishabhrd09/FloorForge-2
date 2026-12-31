"""The fitted architecture, furniture and interactive finishes for Villa Amaltas.

The regular plan compiler owns all walls, rooms, stair cuts and opening motion.
Recipe frames use metres, with local +y pointing into a room from a backing wall.
"""
from __future__ import annotations

from contextlib import contextmanager
import math
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union
import trimesh

from .model import sha
from .scene_kit import extrude

H = 3.24
PI = math.pi


def layout_signature(b):
    """On a changed plan let FloorForge refit it, never stamp furniture through new walls."""
    return sha([*(b[key] for key in ('plot', 'spaces', 'stairs', 'openings','walls')),
                *(b['brief'][key] for key in ('floor_height_mm','plinth_mm','exterior_theme'))])


def matches(b):
    return b['planning']['sampleDesign'].get('fittedTo') == layout_signature(b)


# Each material belongs to exactly one finish control. The renderer synthesises
# textures from the parent recipe, so a swatch retains its original grain.
PALETTES = {
    'facade': ('West elevation', {
        'sand': ('stone', '#d3bd9f', '#9eada7'),
        'bone': ('wall', '#fff9ee', '#edf0eb'),
        'shadow-stone': ('stone', '#655d53', '#234344'),
        'soffit': ('timber', '#977453', '#655344'),
        'bronze': ('frame', '#403c35', '#1f3132'),
        'deck': ('deck', '#b48965', '#735846'),
        'step': ('step', '#d5bda1', '#a2ada7')}),
    'shell': ('Walls and floors', {
        'wall': ('wall', '#f4ebdd','#e4ebe7'),
        'floor': ('floor', '#ebdfcf','#ccd8d6'),
        'woodfloor': ('woodfloor', '#bf906c','#846753'),
        'wetfloor': ('wetfloor','#a69180','#78908c'),
        'tilewall': ('tilewall','#e6d9c4','#c7d7d2'),
        'stairtread': ('stairtread','#b6825d','#795940'),
        'skirting': ('skirting','#d8c5af','#a6bbb8')}),
    'joinery': ('Timber and stone', {
        'oak': ('oak','#b28964','#644837'),
        'walnut': ('walnut','#6b412c','#342b26'),
        'reed': ('oak','#8a6042','#503628'),
        'doorframe': ('doorframe','#77523d','#343d3b'),
        'counter': ('counter','#f4ead7','#d3dfdb'),
        'cabinet': ('cabinet','#a9a384','#255653'),
        'brass': ('brass','#cd9754','#b28b64')}),
    'home': ('Textiles and art', {
        'clay': ('fabric-dark','#a4684e','#235559'),
        'accent': ('fabric-dark','#c39356','#b66547'),
        'moss': ('fabric-dark','#6e7756','#416384'),
        'fabric': ('fabric','#ecdec8','#c9d6d6'),
        'linen': ('linen','#fff6e5','#f5f7f7'),
        'rug': ('rug','#d3bda1','#8da7a8'),
        'art-sand': ('wall','#e9c6a0','#b4d2d3'),
        'art-rust': ('wall','#a56448','#235459'),
        'art-green': ('wall','#445740','#202f4b')}),
    'work': ('Office and meeting', {
        'felt': ('fabric-dark','#86533e','#184e52'),
        'canvas': ('fabric','#d0b79e','#719197'),
        'worktop': ('oak','#d1a679','#99745d'),
        'batten': ('timber','#a36d46','#39595b')})
}


def finishes(scene):
    mats = scene['materials']
    original = mats.copy()
    groups = []
    for key, (label, colors) in PALETTES.items():
        options = []
        for num, (theme, title) in enumerate([('sandalwood','Sandalwood'),('monsoon','Monsoon')]):
            mapping = {}
            for name, (recipe, warm, cool) in colors.items():
                dest = name if num == 0 else 'monsoon-'+name
                mats[dest] = {**original[recipe], 'color':cool if num else warm}
                mapping[name] = dest
            options.append(dict(id=theme, label=title, color=list(colors.values())[0][num+1],
                                materialMap=mapping))
        groups.append(dict(id=key, label=label, default='sandalwood', options=options))
    scene['finishOptions'] = groups
    scene['finishPresets'] = [
        dict(id=opt['id'], label=opt['label'], colors=[mats[opt['materialMap'][n]]['color']
             for n in ('sand','bone','shadow-stone','soffit')]) for opt in groups[0]['options']]
    mats['screen-ink'] = dict(color='#112328', roughness=.25, metallic=.12)
    mats['screen-light'] = dict(color='#dbeae7', roughness=.5, emission=.3)
    mats['screen-green'] = dict(color='#82c9a9', roughness=.4, emission=.5)


class Frame:
    """One local frame for visible parts, edit handles and collision footprints."""
    def __init__(self, kit, rooms, room, x, y, angle=0):
        self.k, self.room = kit, rooms[room]
        self.f, self.angle = self.room['floor'], angle
        self.x, self.y = x, y
        self.c, self.s = math.cos(angle), math.sin(angle)

    def at(self,x,y,z):
        return (self.x+x*self.c-y*self.s, self.y+x*self.s+y*self.c, self.f*H+z)

    def block(self, x,y,z, w,d,h, mat, r=0, role='furniture', rot=0):
        center = self.at(x,y,z)
        if r:
            return self.k.rb(center,(w,d,h),mat,self.f,role,r,rot+self.angle,self.room['id'])
        return self.k.node(self.k.cube,mat,center,(w,d,h),(0,0,rot+self.angle),
                           self.f,role,owner=self.room['id'])

    def rod(self,p,q,r,mat):
        self.k.beam(self.at(*p),self.at(*q),r,mat,self.f,'detail')

    def disc(self,x,y,z,r,h,mat):
        self.k.cylinder(self.at(x,y,z),r,h,mat,self.f,'furniture' if z<.8 else 'detail')

    def globe(self,x,y,z,rx,ry,rz,mat):
        self.k.ball(self.at(x,y,z),(rx,ry,rz),mat,self.f,'detail',(0,0,self.angle))

    def plant(self,x,y,z,h,species='monstera',pot=(.19,.4,'planter')):
        self.k.plant(*self.at(x,y,z),species,height=h,f=self.f,pot=pot)

    @contextmanager
    def piece(self,name,rect,move=False):
        mark = self.k.edit_mark()
        yield
        poly = Polygon([self.at(x,y,0)[:2] for x,y in box(*rect).exterior.coords])
        self.k.furnishing(name,self.room,poly)
        if move:
            self.k.editable(name,self.room,poly,mark)

    def fins(self,x,y,z,w,h,n,mat='reed',depth=.045):
        for i in range(n):
            self.block(x+w*((i+.5)/n-.5),y,z,w*.60/n,depth,h,mat,role='wall-panel')

    def pendant(self,x,y,z,r=.12):
        self.rod((x,y,z),(x,y,H-.17),.007,'bronze')
        self.disc(x,y,z+r,.044,.12,'brass')
        self.globe(x,y,z,r,r,r,'globe')
        self.k.light(self.at(x,y,z-r-.05),9,kind='pendant')

    def vase(self,x,y,z):
        self.globe(x,y,z+.105,.096,.096,.116,'cabinet')
        self.disc(x,y,z+.213,.05,.072,'cabinet')
        for i in range(6):
            a = i*2.4
            end = x+.12*math.cos(a),y+.12*math.sin(a),z+.41+.035*i
            self.rod((x,y,z+.23),end,.003,'art-green')
            self.globe(*end,.036,.016,.065,'moss')

    def rug(self,x,y,w,d):
        self.block(x,y,.017,w,d,.012,'rug',.02)
        for s in (-1,1):
            for j,m in enumerate(('clay','linen','walnut')):
                self.block(x,y+s*(d/2-.058-.042*j),.024,w-.10,.018,.001,m)
            for i in range(16):
                self.block(x+(i-7.5)*w/16,y+s*(d/2-.19),.024,.043,.043,.001,'linen',rot=PI/4)

    def artwork(self,x,y,z,w,h):
        """One landscape runs continuously across three framed reliefs."""
        phase = {'drawing':.3,'family':2.09,'west-suite':4.23}.get(self.room['id'],0)
        for i in range(3):
            cx = x+(i-1)*w/3
            self.block(cx,y,z,w/3-.04,.048,h,'walnut')
            self.block(cx,y+.027,z,w/3-.074,.012,h-.04,'art-sand')
            if i==int(phase/2):
                self.globe(cx+.018,y+.039,z+.20*h,w*.061,.006,w*.061,'brass')
            margin=w/6-.042
            for j,mat in enumerate(('linen','art-rust','art-green')):
                ridge=[]
                for m in range(37):
                    xx=margin*(m/18-1)
                    t=phase+((cx+xx-x)/w+.5)*2*PI
                    ht=h*(.022-.129*j+.085*math.sin(t*1.16+j)+.045*math.sin(t*2.24+j*.8))
                    ridge.append((xx,-ht))
                curve=Polygon([(-margin,h/2-.029),*ridge,(margin,h/2-.029)])
                self.k.node(self.k.asset(extrude(curve,0,.006)),mat,self.at(cx,y+.046+.007*j,z),
                            rot=(-PI/2,0,self.angle),floor=self.f,role='detail')


def terrace_edge(k, floor, span, projection, depth, top=False):
    """Rounded outer corners in plan, with a narrow recessed drip under the lip."""
    z = H*floor
    level = min(2, floor)
    rear = 1.54 if floor == 1 else 1.00
    def band(inset, bottom, height, mat, role):
        radius = .47-inset
        shape = box(.49, -projection+.47, span-.47, rear-.47).buffer(radius)
        k.node(k.asset(extrude(shape, z+bottom, z+bottom+height)), mat,
               floor=level, role=role, name=f'west-{role}-{floor}')
    band(0, -depth, depth+.035, 'bone', 'fascia')
    band(.032, -depth-.023, .025, 'bronze', 'reveal')
    band(.064, -depth-.066, .043, 'soffit', 'soffit')
    # A narrow recessed light line under each brow, set back from the edge.
    k.rect((.59,-projection+.134,z-depth-.07,span-.58,-projection+.157,z-depth-.064),
           'lamp', level, 'fixture')
    for x in (1.20,3.50,5.76,7.93):
        y = -.28 if top or floor==2 else .61
        k.cylinder((x,y,z-depth-.068),.047,.012,'lamp',level,'downlight')
        k.light((x,y,z-depth-.085),9,kind='soffit')


def balcony_garden(k, f, left, right, front, h, trailing):
    """Low limestone trough outside the original safety glass, with a live edge."""
    z = H*f
    back = -.45 if f==1 else -.034
    footprint = box(left+.19,front+.19,right-.19,back-.19).buffer(.19)
    planter = footprint.difference(footprint.buffer(-.052))
    k.node(k.asset(extrude(planter,.034,h)), 'bone', (0,0,z),floor=f,role='planter')
    k.node(k.asset(extrude(footprint.buffer(-.05),.035,h-.045)), 'soil',(0,0,z),floor=f,role='planter')
    count=round((right-left)/.184)
    for i in range(count):
        x = left+(.5+i)*(right-left)/count
        height=.55+.17*math.cos(i*2.12)+.12*math.sin(i*.45)
        k.plant(x,(front+back)*.5,z+h-.045,'grass_ornamental' if i%3 else 'monstera',height,f)
    # Short irregular trails spill over the trough. Keep the sliding door clear.
    for i in range(23):
        x = trailing+.084*i
        length = .38+.33*(.5+.5*math.cos(i*.78+f))+.236*math.sin(i*2.65)
        for j in range(13):
            t = j/12
            y = front-.052-.052*math.sin(t*PI)-.027*math.sin(i*2.3)
            xx = x+.04*math.sin(i+t*4)
            zz = z+h+.034-length*t
            if j:
                k.beam(prev,(xx,y,zz),.004,'leaf',f,'detail')
            prev = xx,y,zz
            sign = 1 if j%2 else -1
            k.ball((xx+.022*sign,y-.016,zz),(.037,.014,.052),
                   'leaf' if (i+j)%5 else 'leaf-light',f,'landscape',rot=(.28,sign*.56,0))


def stair_front(k):
    """The tall stone return shades the fixed half of each stair window.

    The opening panel slides to the right behind the return. Leave the reveal
    open at the bottom and top for air and keep the glass accessible.
    """
    # Large courses of honed stone, set in front of the right jamb.
    for f in range(3):
        z = f*H
        for j in range(3):
            bottom=z+j*H/3
            if not f and not j:
                bottom=-.44
            high=z+(j+1)*H/3
            if f==2 and j==2:
                high+=.34
            k.rect((10.745,-.48,bottom+.005,12.18,-.345,high-.005),'sand',f,'facade',
                   name=f'stair-stone-{f}-{j}')
        k.rect((11.79,-.346,z-.44 if f==0 else z,12.18,.014,z+H+(.332 if f==2 else 0)),
               'sand',f,'facade')
        # One continuous bronze edge and a fine line of warm grazing light.
        k.rect((10.714,-.444,z,10.745,-.302,z+H),'bronze',f,'facade')
        k.rect((10.708,-.425,z,10.713,-.402,z+H),'lamp',f,'fixture')
        # Slim mullions frame the recessed privacy glass. No fixed screen
        # crosses the open half of the window.
        k.rect((9.276,-.13,z,9.61,-.005,z+H),'bone',f,'facade')
        k.rect((9.61,-.078,z,9.684,.001,z+H),'bronze',f,'facade')
        k.rect((9.68,-.016,z,11.79,.001,z+.714),'shadow-stone',f,'facade')
        k.rect((9.68,-.016,z+2.755,11.79,.001,z+H),'shadow-stone',f,'facade')
        k.rect((9.59,-.33,z+2.766,11.77,.001,z+2.842),'bronze',f,'fascia')
        k.rect((9.59,-.316,z+.654,11.77,-.004,z+.716),'bronze',f,'fascia')
        k.light((10.13,-.17,z+2.725),7,kind='soffit')
        # Separate gallery glazing flush with the wall behind the terraces.
        if f:
            k.rect((7.74,-.047,z,7.934,0,z+H),'shadow-stone',f,'facade')
            k.rect((9.041,-.047,z,9.276,0,z+H),'shadow-stone',f,'facade')
            k.rect((7.93,-.047,z,9.043,0,z+.418),'shadow-stone',f,'facade')
            k.rect((7.93,-.047,z+2.624,9.043,0,z+H),'shadow-stone',f,'facade')
    k.rect((9.28,-.15,3*H,10.733,.10,3*H+.129),'bone',2,'fascia')


def facade(k,rooms,sc):
    sc['context'] = dict(style='mid-row')
    # A long canopy over the lobby and steps. The next two ledges are set
    # back slightly, so the outer lobby is identifiable from across the road.
    terrace_edge(k,1,9.58,1.095,.299)
    terrace_edge(k,2,9.34,.79,.278)
    terrace_edge(k,3,9.59,.919,.244,top=True)
    stair_front(k)
    # A solid end wall at the shared boundary screens the west bedroom.
    # The studio terrace above has a more open corner.
    for f,depth in ((1,.435),(2,.18)):
        z=H*f
        k.rect((.034,-depth,z,.282,1.55 if f==1 else 1.01,z+H-.26),'bone',f,'facade')
    k.rect((.282,-.428,H,1.345,-.228,2*H-.303),'sand',1,'facade')
    k.rect((1.345,-.426,H,1.382,-.231,2*H-.303),'bronze',1,'facade')
    balcony_garden(k,1,.48,3.98,-1.105,.323,1.10)
    balcony_garden(k,2,4.74,9.04,-.799,.32,6.64)
    k.plant(1.092,.618,H+.012,'areca',1.54,1,pot=(.27,.482,'sand'))
    k.plant(6.79,.522,2*H+.013,'strelitzia',1.454,2,pot=(.237,.46,'sand'))
    # Pair the planted outside corners with the stone piers on the ground.
    for x in (.21,4.053,7.606):
        k.rect((x-.159,-.139,-.44,x+.159,.196,H-.30),'sand',0,'post')
        k.rect((x-.049,-.172,.986,x+.049,-.14,1.82),'bronze',0,'fixture')
        k.rect((x-.018,-.177,1.029,x+.018,-.172,1.777),'lamp',0,'fixture')
    k.rect((.028,-.113,0,.189,1.54,H-.25),'bone',0,'facade')
    # A dropped threshold ceiling frames the approach from the garden steps.
    k.rect((3.91,-.981,2.804,6.315,1.539,2.877),'bronze',0,'canopy',name='lobby-canopy')
    k.rect((3.965,-.93,2.789,6.263,1.523,2.807),'soffit',0,'soffit')
    for x in (4.361,5.891):
        k.rect((x,-.811,2.783,x+.026,1.40,2.79),'lamp',0,'fixture')
        k.light((x,-.212,2.76),12,kind='soffit')
    for i in range(3):
        k.rect((4.14,-.916+.3*i,-.339+.15*i,6.11,-.90+.3*i,-.32+.15*i),'lamp',0,'fixture')
    k.plant(.631,.811,.015,'strelitzia',1.42,0,pot=(.225,.421,'sand'))
    k.plant(7.984,.232,.01,'monstera',.61,0,pot=(.188,.345,'sand'))
    k.plant(8.362,.213,.01,'grass_ornamental',.33,0,pot=(.139,.234,'bronze'))
    # Grade-level path, two-wheeler paving and lawn beds.
    sc['lawns'] = []
    for a,b in ((.165,4.10),(6.16,8.37)):
        k.rect((a,-1.84,-.49,b,-.018,-.418),'lawn',-1,'lawn')
        sc['lawns'].append(dict(id=f'west-lawn-{a}',polygon=list(box(a,-1.84,b,-.03).exterior.coords)[:-1],
                                holes=[],z=-.418))
    k.rect((4.1,-1.88,-.49,6.16,-.90,-.40),'flagstone',-1,'court')
    k.rect((8.37,-1.88,-.49,12.04,-.02,-.415),'flagstone',-1,'court')
    k.plant(1.18,-.98,-.42,'frangipani',height=3.35)
    k.plant(7.36,-.95,-.42,'areca',height=1.93)
    for i in range(7):
        k.plant(6.48+.268*i,-1.61,-.42,'grass_ornamental',height=.65+.09*(i%4))
    for i in range(10):
        k.plant(.37+.39*i,-1.61,-.42,'grass_ornamental',height=.43+.1*(i%3))
    k.rect((.16,12.015,-.48,12.03,13.04,-.41),'pebble',-1,'site')
    for x in (.52,1.22,2.2,3.36,4.05,8.18,9.85,11.06,11.67):
        k.plant(x,12.70,-.41,'areca',height=2.4 if x<8 else 1.84)
    # Three risers off the utility court into the east service margin.
    for i in range(3):
        k.rect((5.48,12+.30*i,-.45,6.86,12.30+.30*i,-.15*i),'step',0,'step')
    gate_detail(k,sc)

    # Suspended two-seat jhula on the shaded verandah.
    swing = Frame(k,rooms,'verandah',2.0,1.22,PI)
    with swing.piece('jhula',(-.92,-.04,.92,.62)):
        for x in (-.81,.81):
            for y in (.05,.52):
                swing.rod((x,y,.38),(x,y,2.89),.014,'brass')
                for z in (.50,1.14,2.70):
                    swing.disc(x,y,z,.033,.065,'brass')
        swing.block(0,.29,.395,1.82,.66,.10,'walnut',.035)
        swing.block(0,.05,.67,1.75,.08,.47,'soffit',.03)
        swing.block(0,.32,.50,1.58,.52,.135,'fabric',.065)
        for i in (-1,0,1):
            swing.block(.51*i,.17,.70,.48,.16,.34,'clay' if i else 'accent',.08)


def gate_detail(k,sc):
    # The bronze pull is on the porch face of the door to the office stair.
    parts=sc['door_motion']['g-stair-door']['ids']
    parts.append(k.rect((9.227,1.171,.755,9.257,1.205,1.648),'brass',0,'door',
                        name='porch-door-pull',owner='g-stair-door'))
    for height in (.816,1.59):
        parts.append(k.rect((9.25,1.177,height,9.324,1.201,height+.024),'brass',0,'door',
                            owner='g-stair-door'))
    k.light((8.625,.79,2.785),11,kind='soffit')
    # Raised bronze lettering on the low stone wall by the wicket.
    strokes = {
        'A': [[(0,0),(.4,1),(.8,0)],[(.16,.4),(.64,.4)]],
        'M': [[(0,0),(0,1),(.4,.36),(.8,1),(.8,0)]],
        'L': [[(0,1),(0,0),(.65,0)]],
        'T': [[(0,1),(.8,1)],[(.4,1),(.4,0)]],
        'S': [[(.76,.86),(.64,.97),(.38,1),(.16,.95),(.05,.82),(.06,.69),
               (.18,.57),(.58,.45),(.73,.34),(.76,.2),(.67,.06),(.4,0),(.15,.04),(.02,.17)]],
    }
    for i,char in enumerate('AMALTAS'):
        poly=unary_union([LineString(path).buffer(.041,cap_style=2) for path in strokes[char]])
        mesh=extrude(poly,0,.093)
        k.node(k.asset(mesh),'bronze',(1.89+.301*i,-2.065,-.071),(.213,.213,.213),
               (PI/2,0,0),-1,'detail',name=f'entry-letter-{i}')
    # The infill must travel with both leaves, including their collision meshes.
    gate = next(g for g in sc['gate_model'] if g['id']=='exterior-vehicle-gate')
    for i,leaf in enumerate(gate['parts']):
        cx=9.35+1.31*i
        panel=k.rect((cx-.62,-1.833,-.368,cx+.62,-1.819,1.159),'shadow-stone',-1,'gate',
                     name=f'bronze-gate-backing-{i}')
        leaf['ids'].append(panel)
    for lamp in sc['lights']:
        if lamp['kind']=='downlight' and lamp['position'][1]<-2:
            lamp['position'][1]= -1.825


def views(sc):
    cameras = sc['cameras']
    menu = []

    def cam(key,label,f,pos,look,fov=66,mode='walk'):
        eye = [*pos[:2],pos[2]+H*f]
        target = [*look[:2],look[2]+H*f]
        item = dict(label=label,position=eye,target=target,fov=fov,floor=f,mode=mode)
        if mode=='walk':
            dx,dy,dz = (b-a for a,b in zip(eye,target))
            item.update(enter_walk=True,walker=dict(position=eye,yaw_rad=-math.atan2(dx,dy),
                        pitch_rad=math.atan2(dz,math.hypot(dx,dy))))
        menu.append(key)
        cameras[key] = item

    cam('hero','West elevation',0,(9.97,-18.25,5.35),(6.06,.29,4.51),43,'solid')
    cam('threshold','Front porch from garden',0,(5.22,-1.75,1.21),(5.32,1.28,1.43),76,'solid')
    cameras['threshold']['openGates']=['exterior-pedestrian-gate']
    cam('porch','Outer lobby & stair entrance',0,(4.414,.632,1.605),(8.24,.934,1.32),81)
    cam('entry','Verandah & swing',0,(4.66,.911,1.57),(1.74,.806,1.29),76)
    cam('living','Living hall',0,(4.99,2.08,1.63),(7.85,4.06,1.26),72)
    cam('dining','Dining & kitchen',0,(4.94,5.20,1.63),(8.14,8.15,1.25),72)
    cam('kitchen','Southeast kitchen',0,(8.18,8.18,1.63),(10.28,10.56,1.23),76)
    cam('wash','Wash garden',0,(7.13,10.41,1.63),(4.80,10.95,1.04),76)
    cam('drawing','Drawing room',0,(3.62,2.24,1.63),(1.40,3.95,1.16),74)
    cam('garden','Garden suite',0,(1.12,8.40,1.63),(3.11,10.36,1.28),75)
    cam('west','West suite',1,(7.07,2.21,1.63),(4.76,4.35,1.27),72)
    cam('east','East suite',1,(8.20,8.52,1.63),(10.97,10.02,1.30),72)
    cam('lounge','Family lounge',1,(7.21,8.85,1.63),(5.84,5.74,1.32),72)
    cam('puja','Reading room & puja',1,(1.63,8.43,1.63),(1.05,11.60,1.27),71)
    cam('office','Startup studio',2,(8.72,1.99,1.63),(3.77,3.94,1.32),70)
    cam('boardroom','Boardroom',2,(8.22,8.26,1.63),(10.14,10.28,1.17),76)
    cam('deck','Garden terrace',2,(3.89,8.61,1.63),(1.58,10.64,1.12),72)
    for f,name in enumerate(('Ground','First','Second')):
        cam('plan-'+str(f),name+' · cutaway',f,(6,-1.55,21.2),(6,5.8,.65),42,'dollhouse')
    sc['presentation'] = dict(title='West courtyard house · 40 × 50 ft',cameraMenu=menu)
    sc['walk']['floors'] = [dict(floor=f,position=[x,y,H*f],yaw_deg=0)
                            for f,(x,y) in enumerate(((5.20,3.60),(8.49,2.85),(8.46,2.90)))]


def furnish_amaltas(k,b,sc):
    rooms = {r['id']:r for r in b['spaces']}
    finishes(sc)
    facade(k,rooms,sc)
    home_rooms(k,rooms)
    kitchen_and_courts(k,rooms)
    baths(k,rooms)
    office(k,rooms)
    # Keep fabric away from worktops, office screens and the wet stacks.
    sc['nodes'] = [node for node in k.nodes if not (node['role']=='curtain' and
                   (node['owner'].startswith('kitchen-') or 'stair-light' in node['owner']
                    or node['owner'] in ('studio-east', 'east-air','reading-light')))]
    for node in sc['nodes']:
        if node['owner']=='g-stair-door' and node['material'] in ('oak','doorframe'):
            node['material']='bronze'
        if node['role']=='gate' and node['material'] in ('frame','timber'):
            node['material']='bronze'
        if node['role']=='site' and node['material']=='cladding':
            node['material']='sand'
        if node['id']=='exterior-gate-canopy':
            node.update(material='bronze',position=[5.235,-1.823,1.788],scale=[2.04,.43,.196])
        if node['role']=='downlight' and node['floor']==-1 and node['position'][1]<-2:
            node['position'][1]= -1.825
        if node['role']=='glass' and node['owner'].endswith('-stair-light'):
            node['material']='frosted'
        if node['role']=='pipe' and node['position'][0]<.5 and node['position'][1]>12:
            # This corner terminates at the garden terrace, a storey below the roof.
            if node['scale'][2]>3:
                node['scale'][2]-=H
                node['position'][2]-=H/2
        if node['role']=='glass' and node['owner'] in ('g-vent','s-vent','duct-inspection'):
            node['material']='frosted'
        if node['id'] in ('loggia/floor','sky-deck/floor','verandah/floor','retreat/floor'):
            node['material']='deck'
        if node['id'] in ('duct/floor','wash/floor'):
            node['material']='wetfloor'
    sash = next(n for n in sc['nodes'] if n['owner']=='duct-inspection' and n['role']=='glass')
    sc['door_motion']['duct-inspection'] = dict(ids=[sash['id']],pivot=[11.14,6.735,.22],angle=-PI/2)
    views(sc)


def couch(a,length,tone='fabric',name='sofa',office=False):
    with a.piece(name,(-length/2,0,length/2,.89),True):
        a.block(0,.445,.137,length-.18,.67,.20,'walnut',.048)
        a.block(0,.447,.239,length,.87,.20,tone,.08)
        a.block(0,.126,.54,length,.25,.65,tone,.112)
        n = 3 if length>2.1 else 2
        width=(length-.29)/n
        for i in range(n):
            x=(i+.5-n/2)*width
            a.block(x,.55,.38,width-.013,.69,.19,tone,.083)
            a.block(x,.268,.647,width-.025,.209,.492,tone,.097)
        for s in (-1,1):
            a.block(s*(length/2-.068),.495,.47,.135,.78,.38,tone,.066)
            a.block(s*(length/2-.41),.44,.669,.405,.197,.416,
                    'canvas' if office else 'accent' if s==1 else 'clay',.085,rot=s*.29)


def coffee(a,x,y,name='coffee-table'):
    with a.piece(name,(x-.52,y-.38,x+.56,y+.39),True):
        for dx,dy,r,h,mat in ((-.135,.006,.376,.345,'counter'),(.32,-.14,.23,.43,'walnut')):
            a.disc(x+dx,y+dy,h/2,r*.64,h,'reed')
            a.disc(x+dx,y+dy,h-.025,r,.022,'brass')
            a.disc(x+dx,y+dy,h+.009,r,.047,mat)
        a.vase(x+.33,y-.14,.464)
        for j,mat in enumerate(('art-green','linen','art-rust')):
            a.block(x-.146,y+.001,.392+j*.022,.269,.192,.022,mat,rot=.11*j)


def television(a,w):
    a.block(0,.027,1.53,w,.05,3.02,'sand',role='wall-panel')
    for s in (-1,1):
        a.block(s*(w/2-.045),.061,1.52,.09,.025,3.0,'walnut',role='wall-panel')
    a.block(0,.117,1.51,2.18,.046,2.85,'counter',.015,role='wall-panel')
    for s in (-1,1):
        a.block(s*1.102,.109,1.51,.018,.025,2.8,'lamp',role='wall-panel')
        a.k.light(a.at(s*1.11,.136,1.54),7)
    a.block(0,.18,1.445,1.744,.061,.995,'frame',.018)
    a.block(0,.214,1.445,1.716,.012,.967,'screen-ink',.006)
    a.block(0,.225,.814,.98,.08,.069,'bronze',.023)
    with a.piece('floating-console',(-1.34,.15,1.34,.5)):
        a.block(0,.318,.415,2.67,.36,.288,'oak',.019)
        for i in range(4):
            a.block((i-1.5)*.657,.506,.42,.646,.025,.256,'walnut',.01)
        a.block(0,.334,.574,2.69,.39,.04,'counter',.015)
        a.vase(-1.09,.355,.598)


def robe(a,w,n):
    with a.piece('wardrobe',(-w/2,.01,w/2,.596)):
        a.block(0,.285,1.365,w,.53,2.696,'walnut')
        for i in range(n):
            x=(i+.5-n/2)*w/n
            a.block(x,.56,1.116,w/n-.009,.04,2.143,'oak',.008)
            a.block(x,.56,2.447,w/n-.009,.04,.50,'oak',.008)
            a.block(x+(.5*w/n-.05)*(-1 if i%2 else 1),.593,1.217,.021,.021,.57,'brass')
        a.block(0,.51,2.728,w-.04,.11,.022,'lamp')


def suite(a,wide=False):
    length = 3.55 if wide else 2.605
    a.block(0,.033,1.478,length,.054,2.91,'oak',role='wall-panel')
    a.fins(0,.073,1.48,length,2.85,round(length/.055))
    a.block(0,.104,1.34,length-.16,.04,.024,'lamp',role='wall-panel')
    for i in range(9):
        a.block((i-4)*.235,.15,.696,.23,.135,1.197,'clay' if wide else 'moss',.051)
    if wide:
        a.artwork(0,.118,2.05,1.81,1.12)
    else:
        a.globe(0,.113,2.003,.493,.028,.493,'brass')
        a.globe(0,.141,2.003,.451,.019,.451,'art-sand')
        a.globe(-.105,.163,2.048,.259,.013,.259,'art-rust')
        for j in range(4):
            a.block(0,.18,1.792+.038*j,.738,.004,.01,'art-green')
    a.rug(0,1.52,length+.008,2.18)
    with a.piece('king-bed',(-.962,.218,.962,2.298)):
        a.block(0,1.25,.174,1.788,1.87,.303,'walnut',.05)
        a.block(0,1.254,.325,1.924,2.078,.182,'oak',.052)
        a.block(0,1.263,.503,1.876,2.031,.26,'linen',.099)
        a.block(0,1.57,.632,1.917,1.496,.145,'fabric',.073)
        a.block(0,1.01,.704,1.907,.35,.079,'linen',.037)
        for s in (-1,1):
            a.block(.445*s,.495,.718,.84,.444,.196,'linen',.099,rot=.035*s)
            a.block(.405*s,.678,.783,.661,.35,.189,'fabric',.085,rot=-.06*s)
            a.block(.244*s,.832,.855,.454,.244,.209,'accent' if s==-1 else 'clay',.086)
        a.block(0,1.959,.732,1.922,.482,.064,'clay',.029)
        for i in range(4):
            a.block(0,1.763+i*.036,.765,1.89,.013,.004,'art-sand')
        for s in (-1,1):
            a.block(.96*s,1.959,.551,.046,.482,.39,'clay',.018)
    for s in (-1,1):
        x = s*(1.284 if wide else 1.148)
        r = .242 if wide else .155
        a.disc(x,.321,.24,r-.04,.43,'walnut')
        a.disc(x,.321,.46,r,.042,'counter')
        a.pendant(x,.32,1.20,.112)
        a.rod((x,.32,1.31),(x,.32,1.68),.018,'brass')
    a.k.light(a.at(0,.26,1.394),13,kind='uplight')


def chair(a,x,y,angle,office=False,tone='moss'):
    def pos(u,v):
        return x+u*math.cos(angle)-v*math.sin(angle), y+u*math.sin(angle)+v*math.cos(angle)
    if office:
        a.disc(x,y,.231,.041,.37,'steel')
        for i in range(5):
            pt=pos(.286*math.cos(i*PI*.4),.286*math.sin(i*PI*.4))
            a.rod((x,y,.132),(*pt,.081),.019,'frame')
            a.globe(*pt,.057,.037,.037,.043,'steel')
        a.block(x,y,.439,.526,.502,.117,'canvas',.054,rot=angle)
        a.block(*pos(0,-.224),.777,.486,.083,.553,'felt',.04,rot=angle)
        a.block(*pos(0,-.277),.687,.089,.035,.466,'frame',.017,rot=angle)
        for s in (-1,1):
            a.block(*pos(s*.251,-.012),.569,.031,.035,.239,'frame',rot=angle)
            a.block(*pos(s*.251,-.012),.684,.054,.211,.04,'frame',.017,rot=angle)
    else:
        for i in (-1,1):
            for j in (-1,1):
                a.rod((*pos(i*.209,j*.204),.02),(*pos(i*.175,j*.156),.444),.022,'walnut')
            a.rod((*pos(i*.181,-.186),.42),(*pos(i*.195,-.234),.811),.022,'walnut')
        a.block(x,y,.455,.472,.46,.108,tone,.047,rot=angle)
        a.block(*pos(0,-.231),.788,.489,.096,.286,tone,.045,rot=angle)


def dining_table(a,meeting=False):
    with a.piece('board-table' if meeting else 'dining-set',(-1.066,-1.089,1.066,1.089),True):
        for sign in (-1,1):
            a.disc(0,sign*.62,.373,.18,.716,'reed')
            a.disc(0,sign*.62,.06,.187,.079,'brass')
            for j in range(3):
                chair(a,sign*.747,(j-1)*.698,sign*PI/2,meeting)
        a.block(0,0,.757,1.003,2.165,.079,'worktop' if meeting else 'counter',.041)
        if meeting:
            a.block(0,0,.80,.12,.43,.016,'bronze')
            for i in (-1,1):
                a.block(i*.303,.154*i,.81,.22,.29,.019,'felt',rot=.22)
                a.disc(i*.244,.52*i,.89,.046,.168,'ceramic')
        else:
            a.vase(0,0,.8)
            for s in (-1,1):
                for j in range(3):
                    y=.698*(j-1)
                    a.disc(.30*s,y,.802,.163,.01,'cabinet')
                    a.disc(.30*s,y,.818,.131,.014,'linen')
                    a.disc(.30*s,y,.829,.086,.018,'ceramic')
                    a.block(.30*s,y+.185,.81,.176,.015,.012,'brass',.004)
    # A cluster of opal globes at different heights over the stone table.
    for i in range(7):
        a.pendant(.159*math.cos(2.4*i),(i-3)*.255,2.11+.19*math.cos(i*1.77),.095+.025*(i%3))


def home_rooms(k,r):
    def frame(room,x,y,angle=0):
        return Frame(k,r,room,x,y,angle)
    living=frame('living',5.88,3.59,-PI/2)
    couch(living,2.53)
    living.rug(0,1.592,2.80,2.38)
    coffee(living,0,1.653)
    television(frame('living',9.249,3.52,PI/2),3.13)
    living.plant(-1.17,2.9,.012,1.37,'fiddle_leaf')
    for i in range(2):
        ring = trimesh.creation.annulus(r_min=.454+i*.198,r_max=.49+i*.198,height=.039,sections=68)
        z=2.43+.20*i
        k.node(k.asset(ring),'brass',living.at(0,1.60,z),floor=0,role='fixture')
        for j in range(5):
            angle=j*2*PI/5+.42*i
            x=(.473+i*.198)*math.cos(angle)
            y=1.6+(.473+i*.198)*math.sin(angle)
            living.rod((x,y,z),(x,y,3.09),.004,'bronze')
            living.globe(x,y,z-.049,.067,.067,.067,'globe')
        k.light(living.at(0,1.60,z-.16),16,kind='pendant')

    salon=frame('drawing',.189,3.50,-PI/2)
    couch(salon,2.51,'moss')
    salon.rug(0,1.84,2.55,2.45)
    coffee(salon,0,1.754)
    salon.artwork(0,.037,1.83,2.29,1.16)
    for i in (-1,1):
        salon.pendant(1.37*i,.49,1.90)
    couch(frame('drawing',3.96,4.03,PI/2),1.61,'fabric','loveseat')
    salon.plant(-1.23,2.64,.01,.98)
    dining_table(frame('dining',6.584,6.74))
    suite(frame('garden-suite',4.45,10.385,PI/2))
    robe(frame('garden-suite',.199,10.25,-PI/2),2.70,5)
    suite(frame('west-suite',5.002,5.11,PI),True)
    robe(frame('dressing',.192,3.444,-PI/2),2.99,6)
    suite(frame('east-suite',12.006,10.18,PI/2))
    # Sliding wardrobe along the clear north wall, short of the east window.
    robe(frame('east-suite',7.86,9.63,-PI/2),.86,2)
    robe2=frame('east-suite',11.26,7.86)
    with robe2.piece('linen-cupboard',(-.626,0,.626,.59)):
        robe2.block(0,.29,1.334,1.25,.57,2.63,'oak')
        robe2.fins(0,.571,1.334,1.22,2.55,26,'walnut')
        for s in (-1,1):
            robe2.block(.05*s,.61,1.14,.023,.03,.49,'brass')
    # Face the open garden, leaving the bedroom and library cross route clear.
    a=frame('family',6.03,5.33)
    couch(a,2.332,'clay')
    a.rug(0,1.186,2.4,1.80)
    coffee(a,0,1.516)
    a.plant(-1.488,.434,.012,1.46,'fiddle_leaf')
    a.artwork(0,.032,1.77,2.16,1.14)
    for side in (-1,1):
        a.pendant(side*1.256,.45,1.84)

    # Gather a curtain over the fixed pane. The sliding passage remains clear.
    for x,sign,count in ((2.745,1,38),(7.334,-1,10)):
        for j in range(count):
            xx=x+sign*.041*j
            k.cylinder((xx,1.824+.023*math.sin(j*1.7),H+1.407),.031,2.74,
                       'rug' if j<8 else 'linen',1,'curtain')
    # An intimate northeast shrine with a carved aureole and brass lamps.
    a=frame('mandir',1.13,11.812,PI)
    a.fins(0,.039,.903,1.78,1.788,40)
    a.block(0,.365,.173,1.73,.718,.323,'counter',.04)
    a.block(0,.297,.56,1.42,.544,.456,'oak',.03)
    a.block(0,.30,.783,1.456,.589,.074,'counter',.021)
    a.globe(0,.104,1.343,.428,.033,.428,'brass')
    a.globe(0,.14,1.343,.392,.026,.392,'art-rust')
    for i in range(12):
        t=i*PI/6
        a.rod((0,.183,1.343),(.262*math.sin(t),.183,1.343+.262*math.cos(t)),.011,'brass')
    for s in (-1,1):
        a.disc(.51*s,.339,1.01,.036,.388,'brass')
        a.disc(.51*s,.339,1.20,.105,.04,'brass')
        a.globe(.51*s,.339,1.257,.026,.026,.062,'lamp')
        a.pendant(.70*s,.37,1.97,.086)
    a.rug(0,1.37,1.40,.889)
    a=frame('library',3.31,11.788,PI)
    with a.piece('window-desk',(-.858,0,.858,1.20)):
        a.block(0,.32,.747,1.714,.62,.071,'oak',.025)
        for i in (-1,1):
            a.block(.77*i,.31,.369,.046,.525,.702,'walnut')
        chair(a,0,.90,PI)
        a.vase(-.607,.352,.79)
    a=frame('library',.189,8.681,-PI/2)
    books(a,1.574,4,5)


def books(a,w,n,rows):
    with a.piece('shelves',(-w/2,0,w/2,.30)):
        a.block(0,.032,rows*.241,w,.056,.482*rows,'walnut')
        for row in range(rows+1):
            z=.075+row*.46
            a.block(0,.151,z,w,.293,.037,'oak')
            if row==rows:break
            a.block(0,.242,z+.43,w-.062,.011,.012,'lamp')
            for col in range(n):
                x=w*((col+.5)/n-.5)
                if (col+row)%4==0:
                    a.globe(x,.18,z+.138,.111,.089,.126,'cabinet' if row%2 else 'counter')
                else:
                    for j in range(6):
                        h=.193+.035*((3*j+row+col)%4)
                        a.block(x+(j-2.5)*.046,.167,z+.023+h/2,.041,.174,h,
                                ('art-sand','clay','moss','accent','linen')[(col+row+j)%5])
        for j in range(n+1):
            a.block(w*(j/n-.5),.148,rows*.23+.075,.024,.294,rows*.46,'oak')


def tap(a,x,y,z):
    a.rod((x,y,z),(x,y,z+.345),.022,'appliance')
    a.rod((x,y,z+.345),(x,y+.212,z+.345),.022,'appliance')
    a.rod((x,y+.212,z+.345),(x,y+.212,z+.241),.023,'appliance')


def kitchen_and_courts(k,r):
    # The hob faces east. A pair of casements flank the hood, with a
    # separate washing-up run on the south return and a freestanding island.
    a=Frame(k,r,'kitchen',9.927,11.817,PI)
    with a.piece('east-hob-run',(-2.06,0,2.06,.68)):
        a.block(0,.31,.45,4.12,.61,.848,'walnut')
        for i in range(6):
            x=-1.027+i*.556
            for j,z in enumerate((.239,.521,.774)):
                a.block(x,.631,z,.55,.035,.269 if j<2 else .212,'cabinet',.01)
                a.block(x,.65,z+.071,.25,.017,.012,'brass')
        a.block(0,.338,.897,4.122,.68,.052,'counter',.014)
        a.block(-.27,.028,1.514,1.24,.052,1.187,'counter')
        a.block(-.27,.365,.939,.917,.49,.034,'blackglass',.018)
        for x in (-.54,0):
            for y in (.251,.459):
                a.disc(x,y,.961,.091,.017,'steel')
                a.disc(x,y,.972,.061,.012,'bronze')
        for x in (-.38,-.29,-.20,-.11):
            a.disc(x,.563,.966,.019,.019,'appliance')
        a.block(-.27,.201,2.38,.444,.347,1.317,'appliance')
        a.block(-.27,.267,1.779,1.055,.544,.128,'frame',.045)
        a.block(-.27,.465,1.71,.843,.051,.017,'lamp')
        for i in range(3):
            a.disc(1.141+.212*i,.22,1.055,.092,.249,'ceramic')
            a.disc(1.141+.212*i,.22,1.185,.092,.028,'oak')
    b=Frame(k,r,'kitchen',12.006,9.493,PI/2)
    with b.piece('south-sink',(-.57,.01,1.625,.68)):
        b.block(.528,.302,.452,2.19,.59,.84,'walnut')
        for j in range(4):
            b.block(-.29+j*.541,.614,.477,.531,.04,.769,'cabinet',.016)
            b.block(-.29+j*.541,.651,.775,.22,.022,.02,'brass')
            b.block(-.29+j*.541,.198,2.193,.534,.376,.958,'oak',.012)
        b.block(.528,.016,1.29,2.185,.022,.812,'counter')
        b.block(.528,.325,.897,2.19,.661,.05,'counter')
        b.block(.528,.33,1.699,2.189,.019,.021,'lamp')
        b.block(.394,.397,.927,.762,.436,.014,'appliance',.008)
        b.block(.394,.397,.939,.692,.369,.014,'basalt',.007)
        tap(b,.394,.134,.947)
        b.vase(1.296,.296,.931)
    with b.piece('refrigerator',(-1.563,.011,-.648,.756)):
        b.block(-1.104,.351,1.034,.892,.695,2.05,'steel',.045)
        for i in (-1,1):
            b.block(-1.104+i*.216,.706,1.322,.425,.064,1.374,'appliance',.014)
            b.block(-1.104+i*.042,.748,1.283,.022,.039,.512,'frame',.009)
        b.block(-1.104,.706,.34,.858,.065,.557,'appliance',.014)
    c=Frame(k,r,'kitchen',9.529,9.603)
    with c.piece('waterfall-island',(-.602,-.449,.602,.449)):
        c.block(0,0,.455,1.115,.719,.887,'walnut')
        c.fins(0,.38,.472,1.088,.815,25,'oak')
        c.block(0,0,.927,1.204,.882,.064,'counter',.018)
        for s in (-1,1):
            c.block(s*.57,0,.483,.06,.881,.924,'counter',.017)
            c.pendant(s*.343,0,2.16,.129)
        c.disc(0,0,.996,.207,.055,'cabinet')
        for i in range(6):
            c.globe(math.sin(i*1.047)*.115,math.cos(i*1.047)*.115,1.066,.056,.058,.061,
                    'accent' if i%2 else 'moss')

    wash=Frame(k,r,'wash',4.65,10.85,-PI/2)
    with wash.piece('laundry',(-.945,0,.94,.719)):
        wash.block(-.437,.348,.461,.924,.651,.899,'cabinet',.029)
        wash.block(-.437,.352,.918,.982,.687,.06,'counter')
        wash.block(-.437,.373,.954,.662,.392,.026,'appliance')
        tap(wash,-.437,.099,.963)
        wash.block(.511,.353,.466,.698,.618,.903,'ceramic',.033)
        wash.globe(.511,.676,.431,.266,.026,.265,'appliance')
        wash.globe(.511,.705,.431,.221,.024,.22,'blackglass')
        wash.block(.364,.673,.806,.268,.013,.073,'frame')
        wash.block(.086,.369,2.18,1.92,.756,.038,'frosted')
        for i in (-1,1):
            wash.rod((.876*i,.02,1.842),(.876*i,.689,2.164),.019,'steel')
    for j in range(5):
        wash.rod((-.93,1.52+j*.169,2.06),(-.93,1.52+j*.169,2.22),.014,'steel')
        wash.rod((-.93,1.52+j*.169,2.22),(.99,1.52+j*.169,2.22),.008,'steel')
    wash.rod((-.93,1.52,2.06),(-.93,2.36,2.06),.021,'steel')
    for x in (6.59,7.07,7.46):
        k.plant(x,11.693,.011,'cordyline',height=1.16,f=0,pot=(.174,.378,'planter'))
    a=Frame(k,r,'court',2.544,6.47,-PI/2)
    a.block(0,.739,.025,2.332,1.465,.027,'pebble')
    a.plant(-.51,.427,.04,1.61,'areca')
    a.plant(.48,.427,.04,.81,'tulsi',(.24,.525,'sand'))
    # Accessible service volume between the three wet rooms and the blind party wall.
    for j in range(3):
        k.beam((11.79,5.53+.194*j,.025),(11.79,5.53+.194*j,3*H+.34),
               .056 if j==0 else .037,'appliance',0,'pipe')
    for f in range(3):
        for i in range(3):
            k.beam((11.22,5.53+.194*i,.31+H*f),(11.79,5.53+.194*i,.31+H*f),.036,'appliance',f,'pipe')
    for x,y in ((7.16,9.98),(3.74,5.61),(11.50,6.55)):
        drain(k,x,y,0)


def drain(k,x,y,f):
    k.rect((x-.094,y-.094,H*f+.01,x+.094,y+.094,H*f+.044),'steel',f,'drain')
    for i in range(6):
        k.rect((x-.082,y-.076+i*.028,H*f+.044,x+.082,y-.066+i*.028,H*f+.046),'appliance',f,'drain')


def baths(k,r):
    for space in r.values():
        if space['kind'] not in ('bathroom','powder-room'):
            continue
        name=space['id']
        f=space['floor']
        north='north' in name
        # The two north bathrooms face each other across a floor slab.
        if north:
            a=Frame(k,r,name,1.78,7.664 if f else 5.31,PI if f else 0)
            basin=Frame(k,r,name,.19,5.92 if f else 7.04,-PI/2)
            shower=Frame(k,r,name,.73,7.66 if f else 5.31,PI if f else 0)
        elif f==1:
            a=Frame(k,r,name,11.044,6.675,PI/2)
            basin=Frame(k,r,name,11.044,7.382,PI/2)
            shower=Frame(k,r,name,10.29,5.32)
        else:
            a=Frame(k,r,name,10.47,7.657,PI)
            basin=Frame(k,r,name,11.04,5.75,PI/2)
        with a.piece('wc',(-.214,.01,.214,.73)):
            a.block(0,.084,.522,.419,.151,1.023,'counter',.035)
            a.block(0,.163,.883,.179,.017,.101,'appliance',.007)
            a.globe(0,.396,.249,.201,.316,.182,'ceramic')
            a.globe(0,.42,.415,.209,.314,.055,'ceramic')
        w=.514 if not north and f==1 else .79
        with basin.piece('vanity',(-w/2,.001,w/2,.42)):
            basin.block(0,.187,.56,w,.355,.419,'oak',.024)
            basin.block(0,.207,.791,w,.415,.053,'counter',.016)
            basin.globe(0,.225,.861,.412*w,.151,.088,'ceramic')
            tap(basin,0,.068,.816)
            basin.globe(0,.026,1.57,w*.48,.021,.414,'brass')
            basin.globe(0,.046,1.57,w*.445,.019,.391,'mirror')
        if space['kind']=='bathroom':
            shower.block(0,.018,1.43,.94,.023,2.807,'cabinet',role='wall-panel')
            shower.rod((0,.061,1.02),(0,.061,2.214),.018,'brass')
            shower.rod((0,.061,2.214),(0,.38,2.214),.017,'brass')
            shower.disc(0,.38,2.186,.138,.029,'brass')
            if north:
                dx=-.486 if f else .486
                shower.block(dx,.449,1.032,.018,.87,2.035,'glass',role='glass')
                shower.block(dx,.894,1.035,.027,.032,2.051,'brass')
            else:
                shower.block(.323,.852,1.032,.803,.018,2.035,'glass',role='glass')
            drain(k,*shower.at(0,.48,0)[:2],f)
        else:
            drain(k,9.83,7.33,f)


def office(k,r):
    # A double-sided bench, with one 1.32 m bay per workstation. Stepping
    # back from the desk leaves clear aisles to the terrace and stair.
    a=Frame(k,r,'studio',4.175,3.168)
    with a.piece('eight-seat-bench',(-2.661,-1.237,2.661,1.237)):
        a.block(0,0,.736,5.322,1.414,.064,'worktop',.026)
        for x in (-2.53,0,2.53):
            for y in (-.61,.61):
                a.block(x,y,.37,.075,.059,.704,'frame')
            a.block(x,0,.067,.076,1.283,.065,'frame')
        a.block(0,0,.936,5.14,.04,.315,'felt',.019)
        for i in range(4):
            x=(i-1.5)*1.32
            for s in (-1,1):
                chair(a,x,s*.959,PI if s==1 else 0,True)
                a.block(x,s*.23,.779,.286,.212,.021,'frame',.01)
                a.block(x,s*.204,.946,.05,.048,.338,'frame')
                a.block(x,s*.224,1.158,.665,.056,.398,'frame',.024)
                a.block(x,s*.255,1.158,.633,.009,.362,'screen-ink',.004)
                # A small dashboard, with bezels, chart, keyboard and pointing device.
                for j in range(9):
                    h=.039+.132*abs(math.cos(j*.715+i))
                    a.block(x-.139*s+j*.026*s,.261*s,1.06+h/2,.016,.002,h,'screen-green')
                for j in range(4):
                    a.block(x+.185*s,s*.261,1.269-j*.044,.172-j*.025,.002,.009,'screen-light')
                a.block(x,s*.52,.784,.404,.147,.024,'steel',.008)
                for j in range(4):
                    a.block(x,s*(.467+j*.032),.798,.37,.009,.003,'appliance')
                a.globe(x-.295*s,s*.535,.785,.039,.062,.021,'bronze')
    for x in (-1.32,1.32):
        for dx in (-.86,.86):
            a.rod((x+dx,0,2.29),(x+dx,0,3.085),.005,'frame')
        a.block(x,0,2.32,2.352,.115,.086,'bronze',role='fixture')
        a.block(x,0,2.27,2.28,.104,.017,'lamp',role='fixture')
        k.light(a.at(x,0,2.20),23,kind='pendant')
    for j in range(24):
        a.block((j-11.5)*.24,0,2.937,.067,1.9,.237,'batten',role='ceiling-feature')
    a.plant(-3.52,1.23,.01,1.47,'fiddle_leaf')
    a.plant(4.48,-1.53,.01,1.17)
    side=Frame(k,r,'studio',9.248,3.47,PI/2)
    side.fins(0,.029,1.52,3.45,3.0,51,'batten')
    side.block(0,.065,1.54,2.451,.067,1.352,'linen',.02)
    for i in range(5):
        for j in range(3):
            if (i+j)%4:
                side.block((i-2)*.342,.106,1.76-j*.21,.145,.01,.145,
                           ('accent','moss','clay')[(i+j)%3],rot=.08*math.sin(i*2+j))
    c=Frame(k,r,'studio',6.16,9.56,PI)
    with c.piece('coffee-bar',(-.86,.02,.86,.621)):
        c.block(0,.312,.468,1.711,.57,.91,'felt')
        c.block(0,.328,.922,1.72,.612,.048,'counter')
        for i in range(6):
            c.block((i-2.5)*.28,.604,.482,.274,.018,.821,'batten')
        c.block(-.523,.39,1.191,.51,.42,.49,'frame',.04)
        c.block(-.523,.605,1.144,.39,.018,.288,'appliance')
        for i in range(4):
            c.disc(i*.144-.128,.30,1.021,.057,.149,'ceramic')
        c.vase(.689,.344,.954)
    # A client lounge beside the court and a six-seat meeting room.
    c=Frame(k,r,'studio',4.28,6.457,-PI/2)
    couch(c,1.973,'felt','breakout',True)
    coffee(c,0,1.596)
    c.rug(0,1.27,2.022,2.10)
    dining_table(Frame(k,r,'meeting',9.898,9.803),meeting=True)
    television(Frame(k,r,'meeting',12.002,9.84,PI/2),3.605)
    a=Frame(k,r,'retreat',.378,9.919,-PI/2)
    couch(a,2.522,'canvas','terrace-sofa',True)
    coffee(a,0,1.743)
    for i in (-1,1):
        a.plant(i*1.6,.556,.01,1.44,'areca')
        a.plant(i*1.65,2.413,.01,.86,'cordyline')
        chair(a,i*.62,2.792,PI,False,'felt')
    for x,y in ((4.13,11.637),(.64,.669),(7.255,.686)):
        drain(k,x,y,2)
    # Screen the adjacent party wall. The open pergola frames the long view east.
    for x in (.106,3.23):
        for y in (8.13,11.735):
            k.rect((x-.062,y-.07,2*H,x+.062,y+.07,2*H+2.67),'bronze',2,'pergola')
        k.rect((x-.067,7.98,2*H+2.65,x+.068,11.92,2*H+2.794),'bronze',2,'pergola')
    for i in range(18):
        y=8.12+i*.216
        k.rect((.03,y,2*H+2.794,3.40,y+.083,2*H+2.939),'soffit',2,'pergola')
    for i in range(26):
        y=8.27+i*.132
        k.rect((.085,y,2*H,.17,y+.079,2*H+2.65),'soffit',2,'screen')
    # Intermediate pickets follow each run at one third of the tread pitch.
    for f in range(2):
        for x,up in ((10.592,True),(10.852,False)):
            for i in range(8):
                foot=(i+1)*.18 if up else H-(i+1)*.18
                for j in (1,2):
                    y=1.53+(i+j/3)*.28
                    top=foot+.90+(.06*j if up else .18-.06*j)
                    k.beam((x,y,f*H+foot),(x,y,f*H+top),.009,'frame',f,'railing')
    # Close the unused flight at the top landing.
    for i in range(13):
        x = 9.453+i*.110
        k.beam((x,1.504,2*H),(x,1.504,2*H+1.104),.013,'bronze',2,'railing')
    k.beam((9.447,1.504,2*H+1.104),(10.785,1.504,2*H+1.104),.031,'walnut',2,'railing')
