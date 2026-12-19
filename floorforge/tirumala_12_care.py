"""Full-length profiling bed for the Tirumala 12 home care room.

The bed faces the TV along local +Y. All positions share one wheeled chassis,
a fixed seat and the same floor footprint. Dimensions are for visualisation.
"""
from math import cos, pi, radians, sin

from shapely.geometry import box

from .bp2_verandah_style import _LocalFrame
from .scene_kit import extrude
from .tirumala_12_private import LAKE, SAGE, TEAK, WHITE, _shape

OWNER = 'home_icu/reclining-bed'
IVORY = 't12-care-ivory'
TEAL = 't12-care-teal'
METAL = 't12-brushed-steel'
TIRE = 'bp2-charcoal'
HIP, SEAT_END, HEIGHT = -.24, .09, .56


def _panel(f, u, v, z, profile, depth, material, side=False):
    """Stand a pierced moulded panel across or along the bed."""
    mesh = extrude(profile, -depth/2, depth/2)
    f.k.node(f.k.asset(mesh), material, (*f.at(u, v), f.z+z),
             rot=(pi/2, 0, pi/2 if side else 0), floor=0, role='furniture', owner=f.owner)


def _chassis(f):
    # Double castors with rubber tyres, inset hubs, forks and brake tabs.
    for x in (-.397, .397):
        for y in (-.876, .876):
            f.cyl(x, y, .146, .030, .087, METAL)
            f.rbox(x, y, .097, (.025, .089, .098), IVORY, .008)
            for offset in (-.031, .031):
                u = x + offset
                for radius, width, material in ((.069, .036, TIRE), (.047, .038, IVORY), (.020, .041, METAL)):
                    f.rod(u-width/2, y, .069, u+width/2, y, .069, radius, material)
            f.rbox(x, y+.073, .133, (.077, .082, .021), TEAL, .007)
    f.rbox(0, 0, .215, (.708, 1.805, .078), IVORY)
    for y in (-.876, .876):
        f.rbox(0, y, .209, (.904, .122, .081), IVORY)
    for y in (-.61, .61):
        f.rbox(0, y, .284, (.394, .198, .115), METAL)
        f.rbox(0, y, .340, (.441, .219, .068), IVORY)
    f.rbox(0, 0, .397, (.968, 2.127, .087), IVORY)
    for side in (-1, 1):
        f.rbox(side*.484, 0, .393, (.009, 2.053, .022), TEAL, .003)
        # Head and foot boards have through handholds and a warm timber inset.
        v = side*1.076
        h = .616 if side < 0 else .477
        board = box(-.461, .060, .461, h-.060).buffer(.060)
        grip = box(-.134, h-.098, .134, h-.084).buffer(.029)
        _panel(f, 0, v, .339, board-grip, .063, IVORY)
        inset = box(-.444, .071, .444, h-.189).buffer(.030)
        for face in (-1, 1):
            _panel(f, 0, v+face*.033, .339, inset, .005, TEAK)
        # Separate head and leg rails leave the centre of the mattress visible.
        for centre, span, high in ((-.573, .837, .844), (.604, .778, .787)):
            rail = box(-span/2+.062, .062, span/2-.062, high-.462).buffer(.062)
            slot = box(-span*.30, high-.521, span*.30, high-.505).buffer(.041)
            _panel(f, side*.521, centre, .40, rail-slot, .052, IVORY, side=True)
            accent = box(-span/2+.071, .07, span/2-.071, high-.62).buffer(.025)
            _panel(f, side*.548, centre, .40, accent, .005, TEAL, side=True)
        # A small inset control pad on the outer face of each upper rail.
        f.rbox(side*.553, -.41, .543, (.012, .216, .117), TIRE, .004, 'detail')
        for v in (-.466, -.410, -.354):
            for z, mat in ((.518, IVORY), (.568, SAGE)):
                f.rod(side*.558, v, z, side*.564, v, z, .016, mat, 'detail')


def _profile(f, back, knee):
    """Locate every layer from the hinge of its own mattress section."""
    def point(origin, angle, travel, offset=0):
        y, z = origin
        return (y + travel*cos(angle) - offset*sin(angle),
                z + travel*sin(angle) + offset*cos(angle))

    def section(name, origin, angle, length):
        # All four sections meet at the same centreline in each pose.
        for tag, offset, width, thickness, mat in (
                ('deck', -.105, .941, .047, IVORY),
                ('mattress', 0, .924, .166, WHITE),
                ('binding', -.043, .927, .014, LAKE)):
            y, z = point(origin, angle, length/2, offset)
            f.rbox(0, y, z, (width, abs(length)-.004, thickness), mat, .032, tilt=angle)
            f.k.nodes[-1]['id'] = f'{OWNER}-{name}-{tag}'
        return point(origin, angle, length)

    hip = (HIP, HEIGHT)
    section('back', hip, -back, -.776)
    seat = section('seat', hip, 0, SEAT_END-HIP)
    joint = section('thigh', seat, knee, .424)
    calf = -knee*.8
    section('calf', joint, calf, .501)

    # A cotton pillow stays against the back, while a bound sage throw
    # follows the lower leg section and its folded top edge.
    y, z = point(hip, -back, -.557, .136)
    _shape(f, 'cushion', 0, y, z, (.743, .395, .164), WHITE, -back)
    for travel, depth, offset, thickness, mat in (
            (.260, .446, .097, .037, SAGE), (.087, .106, .125, .028, LAKE),
            (.118, .010, .139, .004, WHITE), (.144, .007, .116, .004, LAKE)):
        f.rbox(0, *point(joint, calf, travel, offset), (.898, depth, thickness), mat, .013, tilt=calf)
    if back:
        for u in (-.31, .31):
            f.rod(u, -.903, .421, u, *point(hip, -back, -.528, -.120), .021, METAL)
            f.rod(u, .334, .420, u, *point(seat, knee, .352, -.122), .017, METAL)


def care_bed(scene, kit):
    """Swap just the inherited bed and its obstacle, leaving both tables in place."""
    old = {'home_icu/' + part for part in
           ('bed-base', 'bed-under-led', 'headboard', 'mattress', 'duvet', 'pillows')}
    nodes = {n['id']: n for n in scene['nodes']}
    scene['nodes'][:] = [n for n in scene['nodes'] if n['owner'] != 'home_icu/bed' and n['id'] not in old]
    for table in ('furniture', 'colliders'):
        scene[table][:] = [row for row in scene[table] if row['id'] != 'home_icu/bed']
    scene['materials'][IVORY] = dict(color='#f5f3e9', roughness=.44)
    scene['materials'][TEAL] = dict(color='#49857e', roughness=.45)
    rug = nodes['home_icu/area-rug']
    centre = (nodes['home_icu/tv-55in']['position'][0], nodes['home_icu/bed-base']['position'][1])
    f = _LocalFrame(kit, centre, 0, rug['position'][2]+rug['scale'][2]/2, owner=OWNER)
    kit.furnishing('reclining-bed', {'id': 'home_icu', 'floor': 0}, f.poly(-.565, .565, -1.112, 1.112))
    scene['furniture'].append(kit.furniture[-1])
    scene['colliders'].append(kit.colliders[-1])
    start = len(kit.nodes)
    _chassis(f)
    for i, n in enumerate(kit.nodes[start:]):
        n['id'] = f'{OWNER}-frame-{i}'
        scene['nodes'].append(n)
    options = {}
    for key, label, back, knee, colour in (
            ('raised', 'Raised', 53, 17, '#49857e'),
            ('relaxed', 'Gentle recline', 28, 9, '#91a991'),
            ('original', 'Flat', 0, 0, '#f5f3e9')):
        start = len(kit.nodes)
        _profile(f, radians(back), radians(knee))
        parts = kit.nodes[start:]
        for i, n in enumerate(parts):
            if n['id'].startswith('object-'):
                n['id'] = f'{OWNER}-detail-{i}'
        options[key] = label, colour, parts
    return options
