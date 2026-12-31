"""Build the concept book from the published FloorForge rooms and Cycles views.

After running build_villa_amaltas.py, render the images from the project root:
blender -b -P scripts/render_villa_amaltas.py -- hero entry threshold porch living dining drawing kitchen garden wash west east lounge puja office boardroom deck plan-0 plan-1 plan-2
blender -b -P scripts/render_villa_amaltas.py -- --monsoon hero living kitchen west office
blender -b -P scripts/render_villa_amaltas.py -- --dusk --blend --width 1920 --samples 36 hero
.venv/bin/python scripts/present_villa_amaltas.py
"""
from io import BytesIO
import json
from pathlib import Path
from functools import lru_cache

from PIL import Image
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader, simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

root = Path(__file__).resolve().parents[1]
folder = root / 'examples/gallery/villa-amaltas'
rooms = {s['id']: s for s in json.loads((folder/'building.json').read_text())['spaces']}
mats = json.loads((folder/'scene.json').read_text())['materials']
dest = root / 'output/pdf/Villa-Amaltas.pdf'
dest.parent.mkdir(parents=True, exist_ok=True)
W, H = 1000, 680
paper, ink, clay, faint, grey = '#F9F6EF', '#193A33', '#984629', '#D4D2C7', '#515E57'


def face(name, fallback):
    path = Path('/System/Library/Fonts/Supplemental') / (name+'.ttf')
    if path.exists():
        pdfmetrics.registerFont(TTFont(name, str(path)))
        return name
    return fallback


serif = face('Georgia', 'Times-Roman')
ital = face('Georgia Italic', 'Times-Italic')
body = face('Arial', 'Helvetica')
bold = face('Arial Bold', 'Helvetica-Bold')
c = Canvas(str(dest), pagesize=(W,H), pageCompression=1)
c.setAuthor('FloorForge')
c.setCreator('FloorForge  /  Villa Amaltas')
c.setTitle('Villa Amaltas  |  A west-facing courtyard home and studio')
c.setSubject('Three levels on a 40 × 50 ft mid-row plot  /  architectural concept')
c.showOutline()


def box(x,y,w,h,color):
    c.setFillColor(HexColor(color))
    c.rect(x,y,w,h,stroke=0,fill=1)


def rule(x,y,x2,y2,color=faint,weight=.7):
    c.setStrokeColor(HexColor(color))
    c.setLineWidth(weight)
    c.line(x,y,x2,y2)


def txt(x,y,string,font=body,n=12,color=ink,align='left',width=None):
    if width:
        assert pdfmetrics.stringWidth(string,font,n)<=width, string
    c.setFillColor(HexColor(color))
    c.setFont(font,n)
    {'left':c.drawString, 'right':c.drawRightString, 'center':c.drawCentredString}[align](x,y,string)


def para(x,y,w,string,n=13,leading=18,color=grey,font=body):
    for line in simpleSplit(string,font,n,w):
        txt(x,y,line,font,n,color)
        y-=leading
    return y


@lru_cache(None)
def view(name):
    # Embedding high-quality JPEG streams keeps the presentation portable.
    jpg=BytesIO()
    with Image.open(folder/'renders'/(name+'.png')) as pic:
        pic.convert('RGB').save(jpg,'JPEG',quality=94,subsampling=0,optimize=True)
    jpg.seek(0)
    return ImageReader(jpg)


def photo(name,x,y,w,h):
    img=view(name)
    iw,ih=img.getSize()
    k=max(w/iw,h/ih)
    c.saveState()
    p=c.beginPath()
    p.rect(x,y,w,h)
    c.clipPath(p,stroke=0)
    c.drawImage(img,x+(w-iw*k)/2,y+(h-ih*k)/2,iw*k,ih*k)
    c.restoreState()


def page(section,name):
    num=c.getPageNumber()
    box(0,0,W,H,paper)
    c.bookmarkPage(f'p{num}')
    c.addOutlineEntry(name,f'p{num}',0)
    txt(36,649,'V I L L A    A M A L T A S',bold,9.5)
    txt(964,649,section.upper(),bold,9.5,clay,'right')
    rule(36,635,964,635)
    rule(36,39,964,39)
    txt(36,19,'FLOORFORGE      /      ARCHITECTURAL CONCEPT      /      FOR DESIGN REVIEW ONLY',bold,8.8,grey)
    txt(964,19,f'{num:02}    /    11',bold,9.4,ink,'right')


def marker(x,y,num,r=9):
    c.setFillColor(HexColor(ink))
    c.setStrokeColor(HexColor(paper))
    c.setLineWidth(1.05)
    c.circle(x,y,r,stroke=1,fill=1)
    txt(x,y-3.15,str(num),bold,9.3,paper,'center')


def cover():
    c.bookmarkPage('p1')
    c.addOutlineEntry('Villa Amaltas','p1',0)
    box(0,0,W,H,ink)
    txt(38,628,'F L O O R F O R G E      /      0 1',bold,10,paper)
    photo('hero-dusk',320,106,653,475)
    rule(38,599,973,599,'#798D80')
    rule(38,87,973,87,'#798D80')
    txt(37,501,'Villa',serif,65,paper)
    txt(33,431,'Amaltas',ital,61,'#EAC19C',width=275)
    para(39,359,252,'A west-facing courtyard home with a studio above the trees.',18.4,25,paper,serif)
    para(39,235,242,'A swing by the lawn, a table beside the tulsi court and a stair lit through frosted glass. The planted terraces shade the entrance below.',13.1,19,'#D0DACE')
    txt(40,54,'40 × 50 FT     /     2,000 SQ FT     /     WEST FRONTAGE',bold,10,paper)
    txt(972,54,'THREE SUITES     +     EIGHT WORKSTATIONS',bold,10,paper,'right')
    txt(40,26,'Concept study  ·  Model views and neighbouring buildings are illustrative.',body,10,'#C9D4CA')
    c.showPage()


def plan(f,title,sub,intro,keys,aside):
    level=('Ground floor','First floor','Second floor')[f]
    page('Plans     /     '+level,level+'  ·  '+title)
    x0,y0,B=36,72,548
    photo('plan-'+str(f),x0,y0,B,B)
    scale=16.7 if f==0 else 14.6
    txt(36,52,'<  NORTH',bold,9.2,grey)
    txt(310,52,'WEST   /   STREET',bold,9.2,ink,'center')
    txt(584,52,'EAST AT TOP',bold,9.2,grey,'right')
    x=618
    txt(x,597,sub.upper(),bold,10,clay)
    txt(x,552,title,serif,32,width=346)
    end=para(x,517,341,intro,13,17.7)
    assert end>=427,end
    txt(x,416,'ROOM',bold,9.3,clay)
    txt(962,416,'CLEAR AREA   /   SQ FT',bold,9.3,clay,'right')
    dy=min(30,256/len(keys))
    for i,(key,px,py,label) in enumerate(keys):
        assert rooms[key]['floor']==f
        y=405-i*dy
        rule(x,y,962,y)
        marker(x+9,y-dy/2,i+1,8.1)
        txt(x+27,y-dy/2-4.25,label or rooms[key]['name'],body,12.7,width=243)
        area=rooms[key]['area_m2']/.09290304
        txt(962,y-dy/2-4.25,f'{area:.0f}',bold,12.4,ink,'right')
        marker(x0+B*(.5+(px-6)/scale),y0+B*(.5+(py-6)*.96/scale),i+1,10.2)
    end=405-len(keys)*dy
    rule(x,end,962,end)
    assert para(x,end-25,337,aside,11.6,15.8,grey)>=38
    c.showPage()


def interiors(section,title,main,small,story):
    page('Interiors     /     '+section,title)
    txt(36,585,title,serif,34)
    photo(main[0],36,174,583,386)
    txt(36,143,main[1],serif,18,clay)
    assert para(36,118,560,story,13.1,18)>=45
    for row,(name,caption) in enumerate(small):
        top=560-row*260
        photo(name,635,top-221,329,221)
        txt(635,top-240,caption,body,11.5,grey,width=330)
    c.showPage()


def approach():
    page('Arrival     /     West frontage','The verandah and outer lobby')
    txt(36,583,'One porch, two front doors',serif,34)
    views = [('entry','Left   /   Shaded verandah and swing'),
             ('threshold','Centre   /   Entrance to the living hall'),
             ('porch','Right   /   Outer lobby and stair door')]
    for i,(name,caption) in enumerate(views):
        x = 36+314*i
        photo(name,x,349,300,208)
        txt(x,326,caption,body,12.3,grey)
    rule(36,302,964,302)
    # Front strip diagram in the same orientation as the floor cutaways.
    x0, y0, k = 36, 186, 46
    def edge(a,b,u,v,color):
        box(x0+k*a,y0+k*b,k*(u-a),k*(v-b),color)
    def label(x,y,name,n=11,color=ink,font=bold):
        txt(x0+k*x,y0+k*y,name,font,n,color,'center')
    for key,col in [('verandah','#EBD8BC'),('lobby','#F3E9DB')]:
        a,b,cx,d=rooms[key]['clear'][0]+rooms[key]['clear'][2]
        edge(a/1000,b/1000,cx/1000,d/1000,col)
        mid=(a+cx)/2000
        label(mid,.85,rooms[key]['name'].upper(),11.2)
        label(mid,.46,f'{(cx-a)/1000:.2f} × {(d-b)/1000:.2f} m',11,grey,body)
    edge(9.432,0,12.192,1.55,'#CBD6CF')
    label(10.8,.75,'SOUTH STAIR')
    edge(0,-2.04,12.192,0,'#E0DED7')
    for a,b in ((0,4.12),(6.12,8.37)):
        edge(a,-2.04,b,0,'#CAD5B9')
    label(2.05,-1.08,'FRONT LAWN',10)
    label(7.245,-1.08,'PLANTING',9)
    label(10.28,-1.08,'TWO-WHEELERS',10)
    for i in range(4):
        edge(4.12,-.3*i-.023,6.12,-.3*i+.018,'#A9A69D')
    for a,b in ((0,4.575),(5.675,8.808),(11.208,12.192)):
        edge(a,-2.04,b,-1.95,ink)
    edge(0,1.55,4.50,1.64,ink)
    edge(5.75,1.55,9.432,1.64,ink)
    edge(9.252,0,9.432,.315,ink)
    edge(9.252,1.385,9.432,1.64,ink)
    edge(5.09,-1.90,5.16,1.74,clay)
    edge(7.99,.815,9.60,.885,clay)
    for pts in [[(5.125,1.86),(5.02,1.69),(5.23,1.69)],[(9.73,.85),(9.54,.96),(9.54,.74)]]:
        p=c.beginPath()
        for i,(x,y) in enumerate(pts):
            (p.lineTo if i else p.moveTo)(x0+k*x,y0+k*y)
        p.close()
        c.setFillColor(HexColor(clay))
        c.drawPath(p,fill=1,stroke=0)
    label(2.04,1.95,'DRAWING ROOM',9,grey)
    label(6.84,1.95,'LIVING HALL',9,grey)
    label(5.125,-2.37,'WICKET GATE',9,clay)
    label(10.02,-2.37,'DOUBLE GATE',9,grey)
    label(6.096,-2.84,'WEST    /    STREET     ·     40 FT FRONTAGE',9.3)
    txt(629,268,'9.25 m of covered frontage',serif,21,clay)
    y=para(629,235,325,'From the pedestrian gate, three steps lead to the main door. Turn left for the swing or right for the stair. The lobby lets office visitors go upstairs while the family door stays closed.',12.6,17.2)
    y=para(629,y-11,325,'The canopy extends 1.10 m over the approach. The porch itself is 1.55 m deep, with about 69 sq ft for the verandah and 86 sq ft for the outer lobby.',12.6,17.2)
    assert para(629,y-11,325,'Both side boundaries are shared. The outdoor spaces are at the front, in the courts and at the rear.',12.6,17.2)>=33
    c.showPage()


cover()
approach()
plan(0,'Life around the table','Entry level    /    +0.45 m above street',
    'The verandah opens onto a lawn. The outer lobby gives visitors a choice of two doors. One leads into the living hall, the other to the south stair. A 4.65 m opening joins living and dining.',
    [('verandah',2,.75,'Verandah with jhula'),('lobby',6.1,.77,None),('drawing',2,3.42,None),
     ('living',7.24,3.43,None),('dining',6.59,6.7,'Dining hall and circulation'),('kitchen',9.6,9.63,'Open kitchen  ·  southeast'),
     ('wash',6.25,10.8,'Wash garden  ·  open to sky'),('garden-suite',2.4,9.9,None),
     ('g-north-bath',1.23,6.4,None),('court',3.27,6.5,'Tulsi court  ·  open to sky'),
     ('g-south-bath',10.18,6.41,None),('g-stair',10.8,3.25,None)],
    'The wash garden sits between the kitchen and bedroom, with a door off the kitchen and an open rear edge. The narrow strip beyond the powder room is a separate service duct.')
interiors('Ground floor','A long view from the living hall',
    ('living','Living, dining and cooking share a sightline'),
    [('dining','Six seats beside the glazed tulsi court.'),('kitchen','An east-facing hob and a separate washing counter.')],
    'The island stays inside the kitchen so the route from the south side of the table to the rear garden remains clear. A separate drawing room near the entrance gives guests a quieter place to sit.')
plan(1,'Two private suites','First floor    /    +3.24 m above entry',
    'A gallery leads from the stair to the family lounge. The west suite has a dressing room and a shaded loggia. A second door lets the family step outside without crossing the bedroom.',
    [('landing',8.47,3.35,None),('west-suite',5.10,3.35,None),('dressing',1.23,3.33,None),
     ('u-north-bath',1.23,6.55,None),('loggia',4.5,.8,'West loggia  ·  shared access'),
     ('family',6.43,6.48,'Family lounge and circulation'),('library',3.31,9.43,None),
     ('mandir',1.11,10.71,'Puja room  ·  northeast'),('east-suite',9.95,9.86,None),
     ('u-south-bath',10.2,6.44,None),('u-stair',10.81,3.22,None)],
    'The southeast suite looks out to the rear and across the open wash garden. Both bedrooms have their own bathroom. The shared reading room gives access to the puja room.')
interiors('First floor','A quieter floor for the family',
    ('west','The west suite opens onto the recessed loggia'),
    [('east','The east suite faces the rear planting strip.'),('puja','A high east window above the puja platform.')],
    'Bedside pendants leave the night tables free. The recessed balcony, planting and linen curtains give the west bedroom privacy from the street. A second sitting area faces the open courts.')
plan(2,'A studio above home','Second floor    /    +6.48 m above entry',
    'The south stair opens directly into the studio. Eight desks share a long worktop, with a lounge behind it and a coffee counter overlooking the open wash garden. Meetings have a separate room.',
    [('s-stair',10.8,3.23,None),('studio',4.4,3.33,'Studio, lounge and coffee bar'),
     ('meeting',9.94,9.76,'Six-seat boardroom'),('s-south-bath',10.22,6.48,None),
     ('retreat',2.25,9.95,'Garden terrace  ·  east'),('sky-deck',4.17,.5,'Sky terrace  ·  west')],
    'The rear terrace is reached from the coffee bar. The west terrace is a narrow planted outlook. The stair is shared with the family, with a door at each level. Office use, occupancy and escape provisions need local review.')
interiors('Second floor','A shared bench and a garden break',
    ('office','Eight workstations beneath a timber canopy'),
    [('boardroom','A closed room for six, with a presentation wall.'),('deck','The eastern terrace under the open pergola.')],
    'The desks sit along the glazed front. A small sofa and pin-up area give the team room to gather away from the screens. From the coffee bar, sliding panels open to a terrace on the quieter side of the plot.')


def themes():
    page('Finishes     /     West elevation and living hall','Sandalwood and Monsoon')
    for i,(name,desc) in enumerate((
            ('Sandalwood','Warm limestone, bronze, oak and olive upholstery.'),
            ('Monsoon','Grey-green stone, deep teal, dark timber and blue upholstery.'))):
        x=36+i*471
        txt(x,585,name,serif,31)
        prefix='monsoon-' if i else ''
        for j,key in enumerate(('sand','shadow-stone','soffit','walnut','moss','fabric')):
            box(x+267+j*31,585,28,20,mats[prefix+key]['color'])
        txt(x,560,desc,body,11.7,grey,width=455)
        suffix='-monsoon' if i else ''
        photo('hero'+suffix,x,286,457,256)
        photo('living'+suffix,x,61,457,216)
    c.showPage()


def swatches():
    page('Finishes     /     Kitchen, bedroom and studio','Materials through the house')
    txt(36,581,'A palette for every floor',serif,33)
    txt(258,531,'SANDALWOOD',bold,10,clay)
    txt(617,531,'MONSOON',bold,10,ink)
    for row,(shot,name,caption) in enumerate((
            ('kitchen','Kitchen','Sage or teal cabinet fronts meet a pale worktop and a timber island.'),
            ('west','West suite','The colours of the headboard, linen and art change together.'),
            ('office','Studio','The ceiling slats, bench tops and divider panels pick up the new finish.'))):
        y=375-156*row
        rule(36,y+144,235,y+144)
        txt(36,y+111,name,serif,19)
        para(36,y+81,188,caption,12.3,17)
        photo(shot,258,y,348,144)
        photo(shot+'-monsoon',617,y,347,144)
    c.showPage()


def review():
    page('Technical review     /     Assumptions and open items','Design and engineering review')
    txt(36,584,'Light, water and the shared walls',serif,32)
    photo('garden',36,361,299,203)
    photo('wash',349,361,299,203)
    photo('entry',663,361,301,203)
    columns=[
        ('Air and daylight',[
            'Both party walls are blank. The west rooms face the verandah and planted terraces. Recessed frosted windows light the stair. Rear rooms open east. The tulsi court admits light at the centre.',
            'The southeast cooking area, southwest stair and northeast puja room follow the requested Vastu priorities. The stair occupies the southwest corner, so the larger upstairs suite faces west.',
            'Confirm orientation, neighbouring heights, privacy, shading and usable window openings on site. Sunlight and airflow have yet to be measured.'
        ]),
        ('Water and services',[
            'The 3.03 × 2.25 m wash garden includes a washer, sink, drying rails and a drain. A small canopy shelters the appliances. The rest opens to the sky and the rear strip.',
            'The two north bathrooms face the tulsi court. The three south washrooms align beside a 0.78 × 2.37 m shaft with a low access panel on the ground floor.',
            'Coordinate shaft access, mechanical extraction, plumbing, waterproofing, floor falls, rainwater overflow and separation of laundry waste from stormwater with a services engineer.'
        ]),
        ('Site and structure',[
            'Assumed margins are 2.04 m west and 1.20 m east, with shared side boundaries. The entrance is raised 450 mm. The front court fits a lawn and two-wheelers. There is no car bay or lift.',
            'The shared stair has 1.20 m flights and 18 rises per level. A local architect must confirm setbacks, office use, parking, accessibility, fire separation and escape routes.',
            'The floor openings and core align in the model. A structural engineer must verify soil conditions and design foundations, framing, lateral resistance, balcony and planter supports and cladding anchors.'
        ])]
    for j,(title,paras) in enumerate(columns):
        x=36+j*313.5
        txt(x,325,title,serif,20,clay)
        y=296
        for item in paras:
            y=para(x,y,292,item,11.9,15.4)-9
        assert y>36,y
    c.showPage()


themes()
swatches()
review()
c.save()
print(dest)
