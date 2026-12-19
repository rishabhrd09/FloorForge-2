"""Layer Lake City's teak, cane and garden textiles onto the private rooms of Tirumala 11.

Furniture frames are local to the original beds, desks and cabinets, in metres.
The headboard is at the origin, the foot of a bed is along positive local Y.
"""
from __future__ import annotations

from math import cos, pi, sin

import numpy as np
import trimesh
from shapely.geometry import LineString

from .bp2_verandah_style import _LocalFrame, _lathe
from .scene_kit import Kit, extrude
from .tirumala_12_shared import MATERIALS as SHARED_MATERIALS, _bouquet, _sprigs

_PREFIX = 't12_private_'
TEAK = 't11-teak-warm'
DARK = 't11-teak-dark'
BRASS = 't11-brass-champagne'
STONE = 't11-kitchen-quartzite'
WHITE, SAGE, LAKE, ROSE, WHEAT = (_PREFIX + s for s in ('cotton', 'sage', 'lake', 'rose', 'wheat'))
CANE, GLOW, GLAZE, RUG, LEAF, TILE = (_PREFIX + s for s in ('cane', 'shade', 'glaze', 'dhurrie', 'leaf', 'tile'))

_MATERIALS = {
    **{mat: {'color': color, 'kind': 'fabric', 'roughness': .97, 'texture': 'fabric', 'seed': i + 31}
       for i, (mat, color) in enumerate(((WHITE, '#faf6ee'), (SAGE, '#8fa690'), (LAKE, '#356664'),
                                        (ROSE, '#bf776a'), (WHEAT, '#dec194')))},
    CANE: {'color': '#d8b281', 'alt': '#82532b', 'roughness': .72, 'kind': 'chick',
           'tile_m': [.62, .62], 'params': [57, 9], 'seed': 41},
    GLOW: {'color': '#ffe6ba', 'roughness': .82, 'kind': 'fabric', 'emission': .42},
    GLAZE: {'color': '#417773', 'roughness': .19, 'clearcoat': .6},
    RUG: {'color': '#e8d7b6', 'alt': '#8e7251', 'kind': 'rug', 'roughness': .96, 'seed': 45},
    LEAF: {'color': '#55795a', 'roughness': .8},
    TILE: {'color': '#f7f5f0', 'alt': '#69968d', 'kind': 'encaustic', 'roughness': .48, 'tile_m': [1.3, 1.3]},
}


def _tailored_pad_mesh() -> trimesh.Trimesh:
    """Flat-bottomed, softly beveled rectangular mattress/duvet/seat pad in [-0.5, 0.5]^3.

    Replaces inflated sphere/balloon shapes with crisp tailored hotel upholstery:
    flat base seated flush on the timber plinth, straight gently beveled sides, and a
    subtle natural crown on top.
    """
    from shapely.geometry import box as shp_box

    def ring_pts(scale_xy: float, corner_r: float, n_per_corner: int = 4) -> np.ndarray:
        half = 0.5 * scale_xy
        r = min(corner_r, half * 0.45)
        poly = shp_box(-(half - r), -(half - r), half - r, half - r).buffer(r, quad_segs=n_per_corner)
        coords = np.asarray(poly.exterior.coords[:-1], dtype=float)
        # Ensure consistent CCW order and fixed vertex count by resampling evenly along perimeter
        line = LineString(list(coords) + [coords[0]])
        n_pts = 48
        pts = np.array([line.interpolate(i / n_pts, normalized=True).coords[0] for i in range(n_pts)], dtype=float)
        return pts

    # 6 horizontal profile tiers from flat seated bottom (z=-0.50) to softly crowned organic top (z=+0.50)
    tiers = [
        (-0.500, 0.990, 0.036),
        (-0.420, 1.000, 0.044),
        (0.240, 1.000, 0.048),
        (0.385, 0.978, 0.060),
        (0.468, 0.925, 0.074),
        (0.500, 0.820, 0.088),
    ]
    n_pts = 48
    verts = []
    for z_val, s_xy, cr in tiers:
        pts = ring_pts(s_xy, cr)
        for px, py in pts:
            verts.append([px, py, z_val])
    bot_center_idx = len(verts)
    verts.append([0.0, 0.0, -0.500])
    top_center_idx = len(verts)
    verts.append([0.0, 0.0, 0.500])

    faces = []
    # Bottom cap (clockwise when viewed from +Z so outward normal points -Z)
    for i in range(n_pts):
        j = (i + 1) % n_pts
        faces.append([bot_center_idx, j, i])
    # Side & bevel quads
    for t in range(len(tiers) - 1):
        base0 = t * n_pts
        base1 = (t + 1) * n_pts
        for i in range(n_pts):
            j = (i + 1) % n_pts
            faces.append([base0 + i, base0 + j, base1 + j])
            faces.append([base0 + i, base1 + j, base1 + i])
    # Top cap (CCW from +Z)
    top_base = (len(tiers) - 1) * n_pts
    for i in range(n_pts):
        j = (i + 1) % n_pts
        faces.append([top_center_idx, top_base + i, top_base + j])

    mesh = trimesh.Trimesh(vertices=np.array(verts, dtype=float), faces=np.array(faces, dtype=int), process=True)
    if mesh.volume < 0:
        mesh.invert()
    return mesh


def _soft_forms(k: Kit) -> None:
    """Shared natural pinched pillow, soft bolster, tailored mattress/duvet pad, pleated drape & flush bed runner."""
    # Natural plush sleeping/accent pillow: fuller soft center tapering smoothly to pinched stitched edges
    mesh = trimesh.creation.uv_sphere(radius=1.0, count=[24, 32])
    p = mesh.vertices.copy()
    p = np.sign(p) * np.abs(p) ** [0.56, 0.72, 0.58]
    p[:, 1] *= 1.0 - 0.34 * (p[:, 0] ** 2 * 0.45 + p[:, 2] ** 2 * 0.45)
    mesh.vertices = 0.5 * p
    k.asset(mesh, _PREFIX + 'cushion', smooth=True)

    # Sculpted soft cylindrical/oval linen bolster cushion (oriented along local X)
    b_prof = [
        (0.0, -0.50), (0.18, -0.495), (0.36, -0.465), (0.47, -0.39),
        (0.50, -0.24), (0.50, 0.24), (0.47, 0.39), (0.36, 0.465),
        (0.18, 0.495), (0.0, 0.50),
    ]
    bolster = trimesh.creation.revolve(b_prof, sections=24)
    bolster.apply_transform(trimesh.transformations.rotation_matrix(pi / 2, (0, 1, 0)))
    k.asset(bolster, _PREFIX + 'bolster', smooth=True)

    # Crisp flat-bottomed softly beveled pad for tailored mattresses, duvets, and bench seats
    k.asset(_tailored_pad_mesh(), _PREFIX + 'tailored_pad', smooth=True)

    wave = [(x, .5 * cos(10 * pi * x)) for x in np.linspace(-.5, .5, 61)]
    folds = LineString(wave).buffer(.009, join_style='round', quad_segs=2)
    k.asset(extrude(folds, -.5, .5), _PREFIX + 'drape', smooth=True)

    # Flush natural woven foot scarf hugging the tailored duvet/mattress sides tightly (no hover gap or plastic sheen).
    half = [
        (0.0, 0.002), (0.20, 0.002), (0.38, 0.001), (0.455, -0.001),
        (0.478, -0.007), (0.492, -0.020), (0.498, -0.042),
        (0.500, -0.080), (0.500, -0.155),
    ]
    line = [(-x, z) for x, z in half[:0:-1]] + half
    section = LineString(line).buffer(0.0045, quad_segs=3)
    blanket = extrude(section, -.5, .5)
    blanket.apply_transform(trimesh.transformations.rotation_matrix(pi / 2, (1, 0, 0)))
    k.asset(blanket, _PREFIX + 'blanket', smooth=True)


def _shape(f, key, u, v, z, size, mat, tilt=0., role='furniture'):
    f.k.node(_PREFIX + key, mat, (*f.at(u, v), f.z + z), size, (tilt, 0, f.rot),
             floor=f.floor, role=role, owner=f.owner)


def _turned(f, u, v, z, profile, mat):
    _lathe(f.k, (*f.at(u, v), f.z + z), profile, mat, f.floor, 'fixture', sections=24, owner=f.owner)


def _lamp(f, u, v, z):
    """Celadon vase lamp with brass neck and bound linen shade."""
    _turned(f, u, v, z, [(0, 0), (.063, 0), (.064, .022), (.086, .062), (.093, .115),
                         (.080, .153), (.036, .197), (.031, .225), (0, .225)], GLAZE)
    f.cyl(u, v, z + .255, .018, .066, BRASS, 'fixture')
    _turned(f, u, v, z, [(.155, .269), (.161, .269), (.117, .47), (.111, .47), (.155, .269)], GLOW)
    for h, r in ((.27, .162), (.47, .118), (.006, .066)):
        f.cyl(u, v, z + h, r, .009, BRASS, 'fixture')
    f.k.light((*f.at(u, v), f.z + z + .36), 6.5, color='#ffdc9e', kind='lamp')


def _print(f, u, z, width, accent=ROSE, flip=1):
    """Framed cut-paper botanical with raised leaves, buds and a round sun."""
    for v, h, depth, mat in ((.018, 1., .036, DARK), (.038, .946, .008, BRASS),
                             (.044, .922, .006, WHITE), (.048, .77, .004, 't11-linen-oatmeal')):
        f.box(u, v, z, (width * h, depth, 1.35 * width * h), mat, 'wall-panel')
    f.k.node(f.k.cyl, WHEAT, (*f.at(u - flip * width * .14, .053), f.z + z + .26 * width),
             (.145 * width, .145 * width, .004), (pi/2, 0, f.rot), f.floor, 'wall-panel', owner=f.owner)
    for i in range(6):
        side = flip * (-1 if i % 2 else 1)
        h = -.41 + i * .123
        x = u + flip * width * (.25 * h + .025)
        f.rod(x, .057, z + h*width, x + .031*flip*width, .057, z + (h+.124)*width,
              .0045, DARK, 'wall-panel')
        f.k.node(f.k.sphere, (accent if i == 5 else LEAF if i % 2 else SAGE),
                 (*f.at(x + .109*width*side, .060), f.z + z + (h+.089)*width),
                 (.156*width, .004, .059*width), (0, -.68*side, f.rot),
                 f.floor, 'wall-panel', owner=f.owner)


def _rug(f, u, v, w, d, trim):
    f.box(u, v, .014, (w, d, .010), RUG, 'rug')
    for side in (-1, 1):
        for inset, width, mat in ((.054, .026, trim), (.102, .013, WHITE)):
            # Clean mitered border strips with zero corner overshoot and zero overlap Z-fighting
            f.box(u + side * (w/2 - inset), v, .020, (width, max(0.05, d - 2*inset + width), .002), mat, 'rug')
            f.box(u, v + side * (d/2 - inset), .020, (max(0.05, w - 2*inset - width), width, .002), mat, 'rug')


def _drapes(f, span, color, bottom=.055, width=.31):
    f.rod(-span/2-.14, .091, 2.64, span/2+.14, .091, 2.64, .018, BRASS, 'curtain')
    for side in (-1, 1):
        x = side * span / 2
        _shape(f, 'drape', x, .084, (2.64+bottom)/2, (width, .063, 2.64-bottom), color, role='curtain')
        f.box(x, .118, 1.16, (width, .014, .045), WHEAT, 'curtain')
        f.rod(x, .003, 2.64, x, .091, 2.64, .013, DARK, 'curtain')


def _cabinet(f, width, count):
    """Inlaid cane wardrobe fronts over the original case."""
    w = (width-.06)/count
    f.box(0, .013, 2.406, (width, .046, .062), DARK)
    for i in range(count):
        x = (i - (count-1)/2) * w
        f.box(x, .011, 1.21, (w-.012, .022, 2.26), 't11-linen-ivory')
        f.box(x, .025, 1.62, (w-.074, .008, 1.29), TEAK)
        f.box(x, .031, 1.62, (w-.103, .008, 1.26), CANE)
        f.box(x, .025, .52, (w-.074, .008, .74), 't11-linen-oatmeal')
        f.box(x, .045, 1.08, (.018, .03, .38), BRASS)


def _bed(k, nodes, room, rot, trim, *, rug_size=None, rug_v=None, compact_nightstands=False):
    head = nodes[room + '/headboard']
    base = nodes[room + '/bed-base']
    # Compute true local width (across headboard) and length (head-to-foot) from orientation.
    if abs(cos(rot)) > 0.5:
        width, length = base['scale'][0], base['scale'][1]
    else:
        width, length = base['scale'][1], base['scale'][0]
    floor = head['floor']
    ox, oy, _ = head['position']
    # Derive exact floor level from bed-base (always spans z0+0.04..z0+0.30 across all orientations).
    z_floor = base['position'][2] - base['scale'][2] / 2.0 - 0.04
    head_top = head['position'][2] + head['scale'][2] / 2.0 - z_floor
    f = _LocalFrame(k, (ox + 0.07 * sin(rot), oy - 0.07 * cos(rot)), rot, z_floor, floor, room)

    single = room == 'caregiver'
    # 1. Grounded Architectural Teak & Walnut Platform Bed Frame (no neon glowing under-slab!)
    head['material'] = DARK
    base['material'] = TEAK
    base['position'][2] = z_floor + 0.175
    base['scale'][2] = 0.195  # sleek warm-teak platform rail z = 0.078..0.273
    if single:
        # Prevent caregiver bed-base from intersecting caregiver headboard (14 cm overlap in legacy plan)
        if abs(cos(rot)) > 0.5:
            base['scale'][1] = max(1.2, base['scale'][1] - 0.145)
            base['position'][1] += 0.0725 * cos(rot)
        else:
            base['scale'][0] = max(1.2, base['scale'][0] - 0.145)
            base['position'][0] -= 0.0725 * sin(rot)
    # Recessed dark walnut shadow plinth grounding the bed solidly onto the rug
    plinth_v = length / 2.0 + (0.07 if single else 0.0)
    plinth_l = length - (0.34 if single else 0.20)
    f.box(0.0, plinth_v, 0.044, (width - 0.18, plinth_l, 0.072), DARK)
    if room + '/bed-under-led' in nodes:
        # Replace harsh hovering white glow slab with subtle recessed dark plinth trim
        led = nodes[room + '/bed-under-led']
        led['material'] = DARK
        led['position'][2] = f.z + 0.025
        led['scale'][2] = 0.036

    # 2. Woven Cane Headboard Inset + Slim Brushed-Brass Beading Frame
    cane_bot = 0.52
    cane_top = max(0.96, head_top - 0.07)
    cane_h = cane_top - cane_bot
    cane_mid = 0.5 * (cane_bot + cane_top)
    f.box(0.0, 0.145, cane_mid, (width - 0.04, 0.012, cane_h), CANE)
    for sign in (-1, 1):
        f.box(sign * (width / 2.0 - 0.012), 0.153, cane_mid, (0.011, 0.013, cane_h + 0.014), BRASS, 'detail')
    for zb in (cane_bot - 0.005, cane_top + 0.005):
        f.box(0.0, 0.153, zb, (width - 0.012, 0.013, 0.011), BRASS, 'detail')

    # 3. Crisp Natural Hotel Mattress & Tailored Soft Linen Duvet (zero artificial coating or staircase!)
    matt = nodes[room + '/mattress']
    matt['material'] = WHITE
    matt['asset'] = _PREFIX + 'tailored_pad'
    matt['position'][2] = z_floor + 0.378
    matt['scale'][2] = 0.212  # seated flush inside walnut platform rail (0.272..0.484)

    duvet = nodes[room + '/duvet']
    duvet['material'] = WHITE
    duvet['asset'] = _PREFIX + 'tailored_pad'
    duvet['position'][2] = z_floor + 0.502
    duvet['scale'][2] = 0.092  # soft tailored hotel duvet resting smoothly on mattress (0.456..0.548)

    # Keep the original pillows anchor neatly tucked as flat under-sheet
    pill = nodes[room + '/pillows']
    pill['material'] = WHITE
    pill['asset'] = _PREFIX + 'tailored_pad'
    pill['position'][2] = z_floor + 0.494
    pill['scale'][2] = 0.032

    # Subtle natural folded white percale top-sheet cuff at head edge of duvet
    matt_w = width - 0.08
    f.rbox(0.0, 0.56, 0.550, (matt_w + 0.004, 0.175, 0.030), WHITE, r=0.014)

    # 4. Natural Relaxed Sleeping Pillows + Soft Linen Accent Pillows + Sculpted Woven Bolster
    for i in range(1 if single else 2):
        x = 0.0 if single else (i - 0.5) * (matt_w * 0.47)
        pw = matt_w * 0.74 if single else matt_w * 0.44
        _shape(f, 'cushion', x, 0.295, 0.650, (pw, 0.175, 0.325), WHITE, 0.36)
        _shape(f, 'cushion', x, 0.430, 0.610, (pw * 0.78, 0.145, 0.255), trim, 0.31)
    _shape(f, 'bolster', 0.0, 0.545, 0.588, (0.38 if single else 0.52, 0.135, 0.135), WHEAT, 0.0)

    # 5. Flush Matte Woven Bed Scarf hugging duvet/mattress cleanly (zero air gap, zero plastic sheen!)
    throw_v = length - 0.40
    throw_z = 0.550  # seated flush on duvet top (0.548) hugging beveled sides cleanly
    throw_w = matt_w + 0.026
    _shape(f, 'blanket', 0.0, throw_v, throw_z, (throw_w, 0.46, 1.0), trim)
    for off, band_w, mat in ((-0.185, 0.015, WHITE), (0.185, 0.015, WHITE), (0.160, 0.008, WHEAT)):
        _shape(f, 'blanket', 0.0, throw_v + off, throw_z + 0.001, (throw_w + 0.003, band_w, 1.0), mat)

    if single:
        return
    rw, rd = rug_size if rug_size is not None else (
        min(width + 0.78, 2.25 if room == 'u_medium_bedroom' else width + 0.78),
        min(length + 0.18, 2.08),
    )
    rv = rug_v if rug_v is not None else (length * 0.64)
    _rug(f, 0.0, rv, rw, rd, trim)

    # 6. Symmetrical Cane-Drawer Nightstands & Celadon Lamps (rotation-safe & wall/door clearance safe!)
    st_node = nodes.get(room + '/side-table')
    ns_w = 0.355 if compact_nightstands else 0.437
    ns_off = (width / 2.0 + 0.235) if compact_nightstands else (width / 2.0 + 0.305)
    for side in (-1, 1):
        x = side * ns_off
        use_existing = False
        if room == 'u_master_bedroom' and side < 0 and st_node is not None:
            dx_st = st_node['position'][0] - f.ox
            dy_st = st_node['position'][1] - f.oy
            u_st = dx_st * f.c + dy_st * f.s
            v_st = -dx_st * f.s + dy_st * f.c
            # Only reuse legacy side-table when it actually sits cleanly outside the bed frame!
            if u_st <= -(width / 2.0 + 0.20) and 0.05 <= v_st <= 0.65:
                x = u_st
                depth, v = 0.549, v_st
                use_existing = True
        if not use_existing:
            depth, v = (0.37, 0.22) if compact_nightstands else (0.40, 0.22)
            leg_x = ns_w * 0.37
            leg_y = depth * 0.36
            for dx in (-leg_x, leg_x):
                for dy in (-leg_y, leg_y):
                    f.rod(x + dx, v + dy, 0.394, x + dx * 1.08, v + dy * 1.08, 0.012, 0.018, DARK)
                    f.cyl(x + dx * 1.08, v + dy * 1.08, 0.028, 0.019, 0.036, BRASS, 'detail')
            f.rbox(x, v, 0.467, (ns_w, depth, 0.166), TEAK, 0.015)
        top_w = (ns_w + 0.012) if depth < 0.5 else 0.55
        f.box(x, v, 0.566, (top_w, depth + 0.012, 0.032), STONE)
        f.box(x, v + depth / 2.0 + 0.006, 0.464, (ns_w - 0.062, 0.015, 0.124), CANE)
        f.box(x, v + depth / 2.0 + 0.024, 0.464, (min(0.122, ns_w * 0.30), 0.025, 0.014), BRASS)
        _lamp(f, x, v + 0.011, 0.582)

    # 7. Tailored Flat-Bottomed Architectural Foot Bench (rotation-safe transform!)
    if room == 'u_master_bedroom' and (room + '/foot-bench') in nodes:
        bench = nodes[room + '/foot-bench']
        bench.update(asset=_PREFIX + 'tailored_pad', material=SAGE)
        bench['scale'][2] = 0.105
        bench['position'][2] = f.z + 0.382
        dx_b = bench['position'][0] - f.ox
        dy_b = bench['position'][1] - f.oy
        u_b = dx_b * f.c + dy_b * f.s
        v_b = -dx_b * f.s + dy_b * f.c
        bw = bench['scale'][0] if abs(cos(rot)) > 0.5 else bench['scale'][1]
        bd = bench['scale'][1] if abs(cos(rot)) > 0.5 else bench['scale'][0]
        f.rbox(u_b, v_b, 0.312, (bw - 0.03, bd - 0.03, 0.044), DARK, 0.010)
        for lx in (-(bw / 2.0 - 0.09), bw / 2.0 - 0.09):
            for ly in (-(bd / 2.0 - 0.07), bd / 2.0 - 0.07):
                f.cyl(u_b + lx, v_b + ly, 0.150, 0.020, 0.285, DARK)
                f.cyl(u_b + lx, v_b + ly, 0.030, 0.022, 0.048, BRASS, 'detail')


def _books(f, x, y, z):
    for i, mat in enumerate((ROSE, LAKE, WHITE)):
        f.box(x+.012*i, y, z+.016+.032*i, (.232-.013*i, .155, .032), mat, 'detail')
        f.box(x+.012*i, y+.003, z+.016+.032*i, (.224-.013*i, .153, .022), WHITE, 'detail')


def _workspaces(k, nodes, H):
    study, hall = 'u_study_meditation', 's_office_tv_hall'
    flowers = _sprigs(k, False)

    def vase(frame, u, v, z, size=1.):
        _bouquet(k, flowers, (*frame.at(u, v), frame.z + z), frame.owner, size, frame.floor)

    # Complete the study seat and the three office chairs at their existing positions.
    for room, idx in ((study, 0), (hall, 1), (hall, 2), (hall, 3)):
        desk = nodes[f'{room}/desk-{idx}' if idx else f'{room}/desk-top']
        chair = nodes[f'{room}/chair-{idx}' if idx else f'{room}/desk-chair']
        chair.update(material=SAGE, asset=_PREFIX+'cushion')
        f = _LocalFrame(k, chair['position'], pi/2, H*desk['floor'], desk['floor'], room)
        for x in (-.175, .175):
            for y in (-.166, .166):
                f.rod(x, y, .45, x*1.18, y*1.18, .016, .021, DARK)
        if idx:
            nodes[f'{room}/chair-back-{idx}'].update(material=TEAK, asset=_PREFIX+'cushion')
        else:
            f.rbox(0, .194, .72, (.49, .10, .44), TEAK)
            f.box(.642, -.625, .36, (.08, .45, .72), BRASS)
            nodes[study + '/desk-leg']['material'] = BRASS
        f.box(0, .247, .732, (.398, .013, .309), CANE)
        f.box(0, .141, .732, (.40, .013, .308), CANE)
        f = _LocalFrame(k, desk['position'], pi/2, f.z, f.floor, room)
        _books(f, -.509, .028, .76)
        if idx:
            f.rbox(.005, .169, .773, (.421, .14, .026), DARK, .006, 'detail')
            f.box(.005, .169, .788, (.402, .124, .005), 't11-linen-taupe', 'detail')
            f.cyl(.319, .169, .774, .047, .028, WHITE, 'detail')
            if idx == 2:
                vase(f, .526, .04, .76)
            else:
                _lamp(f, .512, .005, .76)
        else:
            _lamp(f, .482, .009, .76)
            f.box(0, .06, .774, (.41, .27, .028), LAKE, 'detail')
            for sign in (-1, 1):
                f.box(sign*.097, .06, .791, (.186, .249, .01), WHITE, 'detail')
            f.rod(.081, .112, .803, .164, .01, .803, .006, BRASS, 'detail')

    # A low zafu, brass bowl and flowers on the original platform by the study slider.
    f = _LocalFrame(k, nodes[study+'/meditation-platform']['position'], 0, H, 1, study)
    seat = next(n for n in nodes.values() if n['role'] == 'furniture' and n['asset'] == k.cyl
                and np.allclose(n['position'], (f.ox, f.oy, H+.22)))
    seat.update(material=LAKE, owner=study)
    seat['position'][2] = H+.297
    seat['scale'][2] = .111
    f.box(0, 0, .231, (1.235, 1.342, .022), RUG, 'rug')
    f.cyl(0, 0, .345, .388, .019, WHEAT)
    _shape(f, 'cushion', 0, 0, .397, (.746, .746, .126), SAGE)
    vase(f, .47, -.483, .242, 1.12)
    _turned(f, -.33, -.56, .242, [(0, 0), (.065, 0), (.090, .044), (.095, .075),
                                   (.086, .075), (.07, .027), (0, .019)], BRASS)
    _print(_LocalFrame(k, (9.091, 3.413), 0, H, 1, study), 0, 1.561, .737)
    _rug(f, -1.248, 1.693, 2.08, 1.50, SAGE)

    # Garden-facing lounge, celadon linen and a cane-backed day sofa.
    f = _LocalFrame(k, (6.248, 8.336), 0, 2*H, 2, hall)
    for part in ('seat', 'back', 'arm-S', 'arm-N'):
        nodes[hall+'/sofa-'+part].update(material=LAKE, asset=_PREFIX+'cushion')
    for sign in (-1, 1):
        _shape(f, 'cushion', sign*.46, -.056, .465, (.92, .756, .124), SAGE)
        _shape(f, 'cushion', sign*.466, .132, .733, (.915, .267, .468), WHITE, -.185)
        _shape(f, 'cushion', sign*.664, -.083, .691, (.34, .18, .348), ROSE if sign>0 else WHEAT, -.26)
    f.box(0, .445, .499, (2.18, .032, .525), TEAK)
    for x in (-.70, 0, .70):
        f.box(x, .465, .499, (.66, .012, .45), CANE)
    for x in (-.91, .91):
        for y in (-.30, .30):
            f.cyl(x, y, .077, .043, .123, DARK)
    _books(f, -.28, -1.22, .42)
    vase(f, .294, -1.16, .42)
    vase(f, -.813, -3.175, .566)
    _books(f, .792, -3.201, .566)
    nodes[hall+'/lounge-rug']['material'] = RUG
    for side in (-1, 1):
        f.box(side*1.146, -1.294, .016, (.043, 3.53, .003), LAKE, 'rug')
        for i in range(6):
            f.box(side*(.874+.028*i)+.077, -3.354, 1.59, (.014, .026, 1.66), BRASS if i==0 else DARK)
    _drapes(_LocalFrame(k, (8.534, 4.937), 0, 2*H, 2, hall), 1.58, SAGE)
    _drapes(_LocalFrame(k, (7.16, 14.265), pi, 2*H, 2, hall), 2.84, WHITE)


def _baths(k, nodes, H, scene):
    # Turn box placeholders into modular 5-star luxury sanitaryware & fluted-teak vanities.
    # Remove legacy placeholder cylinder discs sitting on top of vanity counters so vessel basins never clip!
    scene['materials'].setdefault('t12_bath_mirror', {'color': '#e2e6e8', 'roughness': 0.22, 'metallic': 0.38})
    scene['materials'].setdefault('cove_led_warm', {'color': '#ffe6bc', 'roughness': 0.25, 'emission': 1.6, 'lumen_scale': 4})
    profile = [(0, -.5), (.26, -.5), (.28, -.45), (.29, -.22), (.34, -.09),
               (.45, .06), (.49, .20), (.5, .36), (.47, .4), (0, .4)]
    bowl = k.asset(trimesh.creation.revolve(profile, sections=28), smooth=True)
    vanity_xy_floor = []
    for name in ('master_bath', 'caregiver_bath', 'u_en_suite', 'u_shared_bath'):
        if name + '/vanity-top' in nodes:
            vt = nodes[name + '/vanity-top']
            vanity_xy_floor.append((vt['floor'], vt['position'][0], vt['position'][1]))
    # Strip legacy white placeholder sink cylinders (`r=0.18, h=0.11`) from `_add_bath_fittings`
    scene['nodes'][:] = [
        n for n in scene['nodes']
        if not (
            n.get('role') == 'detail'
            and n.get('material') == 'quartz_nano_white'
            and n.get('asset') == k.cyl
            and any(
                n.get('floor') == fl and abs(n['position'][0] - vx) < 0.05 and abs(n['position'][1] - vy) < 0.05
                for fl, vx, vy in vanity_xy_floor
            )
        )
    ]

    for name in ('master_bath', 'caregiver_bath', 'u_en_suite', 'u_shared_bath'):
        nodes[name+'/floor']['material'] = TILE
        for n in nodes.values():
            if n['owner'] == name and n['role'] == 'wall-tile':
                n['material'] = 't11-jaisalmer-pale'
        wc = nodes[name+'/wc-bowl']
        wc['asset'] = bowl
        yaw = 0 if name == 'u_shared_bath' else pi
        f = _LocalFrame(k, wc['position'], yaw, wc['floor']*H, wc['floor'], name)
        w, d, _ = wc['scale']
        # Modular concealed-cistern marble bulkhead + flush wall-mounted brushed-brass dual-flush plate
        f.rbox(0, -d/2+.058, .57, (w*.92, .118, .41), 'ceramic', .032, 'fixture')
        f.box(0, -d/2+.058, .785, (w*.96, .135, .024), STONE, 'detail')
        f.box(0, -d/2+.008, .925, (.18, .016, .115), BRASS, 'fixture')
        k.node(k.cyl, 'ceramic', (*f.at(0, .058), f.z+.414), (w*.46, d/2-.059, .032),
               floor=f.floor, role='fixture', owner=name)

        counter = nodes[name+'/vanity-top']
        cab = nodes.get(name+'/vanity-cabinet')
        floor = counter['floor']
        counter['material'] = STONE
        if cab is not None:
            cab['material'] = TEAK
        f = _LocalFrame(k, counter['position'], yaw, floor*H, floor, name)
        cw = counter['scale'][0]
        cd = counter['scale'][1]
        # Under-vanity warm concealed LED wash + modular dual drawers with dark shadow reveal & brass pulls
        f.box(0, 0, .242, (cw - .05, cd - .06, .016), 'cove_led_warm', 'cove')
        f.box(0, cd/2 + .002, .535, (cw - .04, .010, .016), DARK, 'detail')
        for h in (.392, .668):
            f.box(0, cd/2 + .004, h, (cw - .06, .018, .236), CANE, 'detail')
            f.box(0, cd/2 + .019, h + .055, (.18, .016, .014), BRASS, 'detail')
        # Sculpted hollow ceramic vessel basin + tall brushed-brass mixer + celadon bath accessories
        _turned(f, 0, .046, .86, [(0, 0), (.115, 0), (.165, .045), (.178, .115),
                                  (.164, .115), (.142, .058), (.092, .019), (0, .018)], 'ceramic')
        f.cyl(0, .046, .882, .023, .006, BRASS, 'fixture')
        f.cyl(0, -.163, .972, .016, .220, BRASS, 'fixture')
        f.rod(0, -.163, 1.072, 0, -.017, 1.072, .012, BRASS, 'fixture')
        f.cyl(0, -.017, 1.050, .012, .046, BRASS, 'fixture')
        f.cyl(.204, -.117, .925, .036, .13, GLAZE, 'fixture')
        f.cyl(.204, -.117, 1.005, .014, .04, BRASS, 'fixture')
        f.box(.185, -.117, 1.024, (.056, .013, .008), BRASS, 'fixture')
        f.cyl(-.201, -.117, .914, .039, .108, GLAZE, 'fixture')
        # Backlit brushed-brass mirror mounted flush on solid West tiled wall in caregiver_bath
        if name == 'caregiver_bath':
            fm_cg = _LocalFrame(k, (counter['position'][0], 15.175), pi, floor*H, floor, name)
            fm_cg.box(0.0, .012, 1.56, (cw + .04, .012, .84), 'cove_led_warm', 'cove')
            fm_cg.box(0.0, .026, 1.56, (cw, .016, .80), BRASS, 'detail')
            fm_cg.box(0.0, .035, 1.56, (cw - .04, .008, .76), 't12_bath_mirror', 'detail')

        # Frameless glass shower screen with brushed-brass channel, towel handle & backlit recessed niche
        screen = nodes[name+'/shower-glass']
        f = _LocalFrame(k, screen['position'], 0, floor*H, floor, name)
        sw = screen['scale'][0]
        f.box(0, 0, 2.106, (sw + .012, .028, .024), BRASS, 'fixture')
        f.box(0, 0, .022, (sw + .012, .028, .024), BRASS, 'fixture')
        f.box(0, -.044, 1.112, (.24, .022, .024), BRASS, 'fixture')
        for x in (-.105, .105):
            f.rod(x, -.044, 1.112, x, 0, 1.112, .011, BRASS, 'fixture')
        if name != 'u_shared_bath':
            wall_x = {'master_bath': 6.646, 'caregiver_bath': 8.474, 'u_en_suite': 6.95}[name]
            f = _LocalFrame(k, (wall_x, 14.74), pi/2, floor*H, floor, name)
            for z in (1.016, 2.013):
                f.rod(0, 0, z, 0, .066, z, .036, BRASS, 'fixture')
            f.rod(0, .066, 1.0, 0, .066, 2.218, .014, BRASS, 'fixture')
            f.rod(0, .066, 2.208, 0, .316, 2.208, .014, BRASS, 'fixture')
            f.cyl(0, .305, 2.177, .145, .024, BRASS, 'fixture')
            f.cyl(0, .305, 2.163, .128, .006, 'ceramic', 'fixture')
            # Recessed backlit marble shower toiletry niche with zero-overlap ledge & bottles
            f.box(.26, .012, 1.38, (.34, .020, .24), STONE, 'detail')
            f.box(.26, .042, 1.25, (.34, .080, .020), STONE, 'detail')
            f.box(.26, .032, 1.49, (.30, .012, .014), 'cove_led_warm', 'cove')
            f.cyl(.21, .052, 1.315, .024, .11, GLAZE, 'detail')
            f.cyl(.31, .052, 1.3075, .022, .095, WHITE, 'detail')
            # Backlit brushed-brass wall mirror & floating modular cosmetic ledge on solid dry wall of u_en_suite & master_bath
            if name == 'u_en_suite':
                fm = _LocalFrame(k, (4.33, 13.90), -pi/2, floor*H, floor, name)
                fm.box(0.0, .012, 1.56, (.68, .012, .88), 'cove_led_warm', 'cove')
                fm.box(0.0, .026, 1.56, (.64, .016, .84), BRASS, 'detail')
                fm.box(0.0, .035, 1.56, (.60, .008, .80), 't12_bath_mirror', 'detail')
                fm.box(0.0, .095, 1.02, (.68, .17, .032), STONE, 'furniture')
                fm.box(0.0, .090, .86, (.64, .15, .28), TEAK, 'furniture')
                fm.box(0.0, .168, .86, (.58, .014, .22), CANE, 'detail')
                fm.box(0.0, .180, .90, (.18, .014, .014), BRASS, 'detail')
                fm.box(0.0, .085, .712, (.56, .11, .014), 'cove_led_warm', 'cove')
            elif name == 'master_bath':
                # Solid dry East wall facing the vanity (x_ft=5.30 -> Y_m=13.625, y_ft=21.8 -> X_m=5.547)
                fm_mb = _LocalFrame(k, (5.547, 13.625), 0.0, floor*H, floor, name)
                fm_mb.box(0.0, .012, 1.56, (.74, .012, .88), 'cove_led_warm', 'cove')
                fm_mb.box(0.0, .026, 1.56, (.70, .016, .84), BRASS, 'detail')
                fm_mb.box(0.0, .035, 1.56, (.66, .008, .80), 't12_bath_mirror', 'detail')
                fm_mb.box(0.0, .090, 1.02, (.72, .16, .030), STONE, 'furniture')
                fm_mb.box(0.0, .085, .86, (.68, .14, .26), TEAK, 'furniture')
                fm_mb.box(0.0, .158, .86, (.62, .014, .20), CANE, 'detail')
                fm_mb.box(0.0, .170, .90, (.18, .014, .014), BRASS, 'detail')
                fm_mb.box(0.0, .080, .722, (.60, .10, .014), 'cove_led_warm', 'cove')
            if name in ('master_bath', 'u_en_suite'):
                f.box(-.64, .045, 1.18, (.014, .06, .014), BRASS, 'fixture')
                f.box(-.98, .045, 1.18, (.014, .06, .014), BRASS, 'fixture')
                f.rod(-.64, .072, 1.18, -.98, .072, 1.18, .010, BRASS, 'fixture')
                f.box(-.81, .072, 1.04, (.26, .022, .26), SAGE, 'detail')
            else:
                # caregiver_bath: mount heated towel rail on solid south dry wall (X=6.77, Y=13.95..14.30)
                f_tw = _LocalFrame(k, (6.77, 14.12), -pi/2, floor*H, floor, name)
                f_tw.box(-.16, .045, 1.18, (.014, .06, .014), BRASS, 'fixture')
                f_tw.box(.16, .045, 1.18, (.014, .06, .014), BRASS, 'fixture')
                f_tw.rod(-.16, .072, 1.18, .16, .072, 1.18, .010, BRASS, 'fixture')
                f_tw.box(0.0, .072, 1.04, (.24, .022, .24), SAGE, 'detail')
        else:
            # Upgrade u_shared_bath shower mixer & backlit niche cleanly West of shower-glass (ZERO glass clip!)
            f_sh = _LocalFrame(k, (2.20, 4.43), -pi/2, floor*H, floor, name)
            f_sh.rod(0, 0, 1.05, 0, .066, 1.05, .034, BRASS, 'fixture')
            f_sh.rod(0, .066, 1.05, 0, .066, 2.20, .014, BRASS, 'fixture')
            f_sh.rod(0, .066, 2.19, 0, .30, 2.19, .014, BRASS, 'fixture')
            f_sh.cyl(0, .29, 2.165, .14, .022, BRASS, 'fixture')
            f_sh.box(-.22, .012, 1.38, (.32, .020, .24), STONE, 'detail')
            f_sh.box(-.22, .040, 1.25, (.32, .076, .020), STONE, 'detail')
            f_sh.box(-.22, .030, 1.48, (.28, .012, .014), 'cove_led_warm', 'cove')
            # Backlit brushed-brass mirror & floating cosmetic ledge on solid dry West wall facing vanity
            fm_sb = _LocalFrame(k, (3.72, 4.815), pi, floor*H, floor, name)
            fm_sb.box(0.0, .012, 1.56, (.68, .012, .84), 'cove_led_warm', 'cove')
            fm_sb.box(0.0, .026, 1.56, (.64, .016, .80), BRASS, 'detail')
            fm_sb.box(0.0, .035, 1.56, (.60, .008, .76), 't12_bath_mirror', 'detail')
            fm_sb.box(0.0, .085, 1.02, (.66, .15, .028), STONE, 'furniture')
            fm_sb.box(0.0, .080, .87, (.62, .13, .24), TEAK, 'furniture')
            fm_sb.box(0.0, .148, .87, (.56, .014, .18), CANE, 'detail')
            fm_sb.box(0.0, .160, .91, (.16, .014, .014), BRASS, 'detail')
            fm_sb.box(0.0, .075, .742, (.54, .10, .014), 'cove_led_warm', 'cove')


def furnish_private(k: Kit, scene: dict, building: dict, H: float) -> None:
    """Dress the fixed private-room layout before the caller merges this kit into the scene."""
    start = len(k.nodes)
    scene['materials'].update({key: dict(value) for key, value in _MATERIALS.items()})
    for key, value in SHARED_MATERIALS.items():
        scene['materials'].setdefault(key, dict(value))
    nodes = {n['id']: n for n in scene['nodes']}
    _soft_forms(k)
    master, suite, guest = 'master_bedroom', 'u_master_bedroom', 'u_medium_bedroom'
    for room, rot, color in ((master, -pi/2, SAGE), (suite, pi/2, LAKE),
                             (guest, pi, ROSE), ('caregiver', pi/2, SAGE)):
        _bed(k, nodes, room, rot, color)

    def wall(room, x, y, yaw):
        floor = nodes[room+'/floor']['floor']
        return _LocalFrame(k, (x, y), yaw, floor*H, floor, room)

    for i, x in enumerate((-.624, 0, .624)):
        _print(wall(master, .060, 12.268, -pi/2), x, 1.918, .524, (SAGE, ROSE, LAKE)[i], (-1)**i)
    _drapes(wall(master, 1.753, 14.57, pi), 1.784, SAGE)
    _drapes(wall(suite, 9.296, 15.18, pi), 1.96, WHITE)
    _print(wall(suite, 10.832, 9.814, 0), 0, 1.756, .822)
    # Matched botanical diptych symmetrically centered above u_master_bedroom's exposed headboard pier
    # (Y=10.89..12.01, centered at Y=11.45 -> 14.8 cm clear of north-curtain/drape-L at Y=12.158!)
    for u_off, acc, flp in ((-.31, LAKE, 1), (.31, SAGE, -1)):
        _print(wall(suite, 11.522, 11.450, pi/2), u_off, 1.906, .500, acc, flp)
    _print(wall(guest, 3.292, 13.22, pi/2), 0, 1.674, .767, LAKE)
    _print(wall('caregiver', 10.912, 14.592, pi/2), 0, 1.829, .522)
    # The north window extends behind the headboard edge; tuck pleated folds strictly behind headboard
    # (headboard X_max=11.445, drapes X=11.462..11.498, sheer X=11.508..11.518 -> ZERO 3D overlap!).
    for side in ('L', 'R'):
        panel = nodes[suite+'/north-curtain/drape-'+side]
        panel.update(asset=_PREFIX+'drape', material=SAGE, scale=[.36, .036, 2.70],
                     rotation=[0, 0, pi/2])
        panel['position'][0] = 11.480
    sheer = nodes[suite+'/north-curtain/sheer']
    sheer['position'][0], sheer['scale'][0] = 11.513, .010
    for frame, span in ((wall(guest, 1.6, 14.57, pi), 1.83),
                        (wall('caregiver', 9.815, 15.18, pi), 1.32),
                        (wall('u_study_meditation', 9.693, 5.64, pi/2), 3.12)):
        frame.box(0, .025, 2.41, (span, .05, .377), CANE, 'blind')
        frame.rod(-span/2, .047, 2.22, span/2, .047, 2.22, .027, TEAK, 'blind')
    # Wardrobe faces are applied after furnishing, with both choices on the same cases.
    _workspaces(k, nodes, H)
    _baths(k, nodes, H, scene)
    for i, node in enumerate(k.nodes[start:]):
        node['id'] = f"{_PREFIX}{node['owner']}_{i:03d}"
