"""Targeted architectural & interior upgrades for Bungalow Part 2:
1. Royal, grand modern-traditional windows & sculpted horizontal cornice hoods across BOTH ground & first floors.
2. Modern architectural upper terrace pavilion pergola (replacing rustic bamboo & chick shade).
3. Light warm-brown Jodhpuri sandstone finish for the staircase & stair landings.
4. Modern-traditional luxury bedroom upgrades (bed, built-in wardrobe/cupboard, nightstands, vanity with
   arched brass mirror, lounge chair, rug, drapery & warm recessed lighting) ONLY for the 4 bedrooms,
   leaving drawing hall, dining hall, lobby, office, kitchen, and all other rooms' doors, furnishings &
   layouts completely unchanged.
"""
from __future__ import annotations

import math

import numpy as np
from shapely.geometry import Point, Polygon, box

from floorforge.scene_kit import extrude
from floorforge.spaces import NON_WALKABLE, OUTDOOR

WET_ROOMS = {'bathroom', 'powder-room', 'utility', 'drying-room'}


def _panel_vertical(adder, poly_2d, thickness: float, mat: str, origin, along, floor: int,
                    role: str, owner: str):
    """Extrude a 2D (u along, v up) polygon and place it upright along `along`."""
    mesh = extrude(poly_2d, -thickness / 2.0, thickness / 2.0)
    theta = math.atan2(along[1], along[0])
    return adder.node(
        adder.asset(mesh, smooth=False), mat, origin,
        rot=(math.pi / 2.0, 0.0, theta), floor=floor, role=role, owner=owner,
    )


# ---------------------------------------------------------------------------- 1. Royal Modern-Traditional Windows
def upgrade_all_windows_and_shades(scene: dict, building: dict, adder) -> dict:
    """Replace every window & sloping sheet-metal chajja across BOTH ground and first floors with
    royal, grand modern-bungalow windows (sculpted limestone architrave surrounds, grand projecting
    sills, bronze-charcoal French-casement mullions with subtle traditional brass diamond-transom
    detailing, and sculpted horizontal cornice hoods with stepped stone corbels & warm wood soffit)."""
    hosts = {w['id']: w for w in building['walls']}
    space_poly = {s['id']: Polygon(np.array(s['clear'], dtype=float) / 1000.0) for s in building['spaces']}
    space_kind = {s['id']: s['kind'] for s in building['spaces']}
    H = building['brief']['floor_height_mm'] / 1000.0

    # Track exterior desert coolers (by opening_id or 3D bounds) so their window sill clears the cooler cleanly.
    cooler_openings = set()
    cooler_boxes = []
    for a in building.get('exterior', {}).get('assemblies', []):
        if a['geometry'].get('kind') == 'desert_cooler':
            if a['geometry'].get('opening_id'):
                cooler_openings.add(a['geometry']['opening_id'])
            if a['geometry'].get('bounds_mm'):
                bx0, by0, bx1, by1 = [q / 1000.0 for q in a['geometry']['bounds_mm']]
                cooler_boxes.append((a.get('floor_id', 1), box(bx0 - 0.35, by0 - 0.35, bx1 + 0.35, by1 + 0.35)))

    window_ids = {o['id'] for o in building['openings'] if o['kind'] == 'window'}
    # Remove ALL legacy industrial grilles, green steel mullions, sills, and ALL old sloped metal chajjas
    # & their diagonal angle-iron stays (whose owner is often their own node id rather than the window id!).
    # Preserve curtains (role='curtain') on non-bedroom rooms untouched.
    scene['nodes'][:] = [
        n for n in scene['nodes']
        if not (
            (n.get('owner') in window_ids and n['role'] in ('joinery', 'glass', 'sill', 'window-hood', 'blind'))
            or (n['role'] == 'window-hood' and n['material'] in ('hb-chajja', 'hb-grille-dark', 'hb-steel-window'))
        )
    ]

    upgraded_windows = 0
    upgraded_hoods = 0

    for o in building['openings']:
        if o['kind'] != 'window':
            continue
        w = hosts[o['wall_id']]
        a = np.array(w['a'], dtype=float) / 1000.0
        b_pt = np.array(w['b'], dtype=float) / 1000.0
        uv = (b_pt - a) / float(np.linalg.norm(b_pt - a))
        nv = np.array([-uv[1], uv[0]])
        p = a + uv * (o['offset'] / 1000.0)
        ow = o['width'] / 1000.0
        zh = o['height'] / 1000.0
        f = o['floor']
        z0 = f * H + o['sill'] / 1000.0
        t_half = w['thickness'] / 2000.0
        ang = math.atan2(uv[1], uv[0])

        indoor = next(
            (space_poly[r] for r in w['rooms'] if space_kind.get(r) not in OUTDOOR and space_kind.get(r) not in NON_WALKABLE),
            None,
        )
        if indoor is not None and not indoor.covers(Point(*(p + uv * (ow / 2.0) + nv * 0.3))):
            nv = -nv
        out = -nv  # outward exterior normal

        room_kinds = [space_kind.get(r, 'secondary') for r in w['rooms']]
        outdoor_kind = next((space_kind.get(r) for r in w['rooms'] if space_kind.get(r) in OUTDOOR), None)
        wet = bool(set(room_kinds) & WET_ROOMS)
        open_air = outdoor_kind in (None, 'terrace', 'balcony', 'drying-yard', 'courtyard')
        wmid = p + uv * (ow / 2.0)
        has_cooler = (o['id'] in cooler_openings) or any(
            cf == f and cbox.contains(Point(wmid[0], wmid[1])) for cf, cbox in cooler_boxes
        )
        grand = (not wet) and zh >= 1.80
        oid = o['id']

        def part(x: float, depth: float, z: float, sx: float, sy: float, sz: float, mat: str, role: str = 'joinery'):
            q = p + uv * x + nv * depth
            adder.node(adder.cube, mat, (q[0], q[1], z), (sx, sy, sz), (0.0, 0.0, ang), f, role, owner=oid)

        # ---- A. Sculpted Royal Limestone-Ivory Architectural Surround (Architrave + Stepped Reveal) ----
        surr_w = 0.095 if grand else 0.075
        surr_d = 0.052 if grand else 0.042
        ext_d = -t_half - surr_d / 2.0 + 0.004
        # Left & right outer moulded jamb pilasters + top lintel architrave.
        part(-surr_w / 2.0 + 0.008, ext_d, z0 + zh / 2.0, surr_w, surr_d, zh + surr_w * 0.4, 'bp2-window-stone', 'joinery')
        part(ow + surr_w / 2.0 - 0.008, ext_d, z0 + zh / 2.0, surr_w, surr_d, zh + surr_w * 0.4, 'bp2-window-stone', 'joinery')
        part(ow / 2.0, ext_d, z0 + zh + surr_w / 2.0 - 0.008, ow + 2.0 * surr_w - 0.012, surr_d + 0.012, surr_w, 'bp2-window-stone', 'joinery')
        # Crisp stepped inner reveal bead framing the dark bronze casement.
        part(0.014, -t_half - 0.014, z0 + zh / 2.0, 0.028, 0.028, zh, 'bp2-travertine', 'joinery')
        part(ow - 0.014, -t_half - 0.014, z0 + zh / 2.0, 0.028, 0.028, zh, 'bp2-travertine', 'joinery')
        part(ow / 2.0, -t_half - 0.014, z0 + zh - 0.014, ow, 0.028, 0.028, 'bp2-travertine', 'joinery')
        # Subtle royal keystone accent at the centre of the top architrave on principal windows.
        if grand:
            part(ow / 2.0, ext_d - 0.010, z0 + zh + surr_w * 0.50, 0.14, surr_d + 0.026, surr_w + 0.040, 'bp2-window-stone', 'joinery')

        # ---- B. Grand Projecting Moulded Exterior Sill & Honed Interior Sill ----
        sill_proj = 0.055 if has_cooler else (0.120 if grand else 0.095)
        sill_ext = 0.115 if grand else 0.085
        part(ow / 2.0, -t_half - sill_proj / 2.0 + 0.01, z0 - 0.032, ow + 2.0 * sill_ext, sill_proj + 0.02, 0.064, 'bp2-jodhpur-trim', 'sill')
        if not has_cooler:
            part(ow / 2.0, -t_half - sill_proj * 0.32, z0 - 0.082, ow + 2.0 * (sill_ext - 0.035), sill_proj * 0.65, 0.042, 'bp2-window-stone', 'sill')
            if grand:
                # Subtle twin geometric sill corbel blocks below the outer sill ends.
                for sx in (0.04, ow - 0.04):
                    part(sx, -t_half - 0.045, z0 - 0.135, 0.095, 0.085, 0.075, 'bp2-window-stone', 'sill')
        # Clean honed travertine interior sill.
        part(ow / 2.0, t_half - 0.035, z0 - 0.018, ow + 0.06, 0.11, 0.036, 'bp2-travertine', 'sill')

        # ---- C. Royal Modern-Heritage French-Casement Glazing (Bronze-Charcoal + Brushed Brass) ----
        fw, fd = 0.048, 0.082
        fmat = 'bp2-window-bronze'
        part(fw / 2.0, 0.0, z0 + zh / 2.0, fw, fd, zh, fmat)
        part(ow - fw / 2.0, 0.0, z0 + zh / 2.0, fw, fd, zh, fmat)
        part(ow / 2.0, 0.0, z0 + zh - fw / 2.0, ow, fd, fw, fmat)
        part(ow / 2.0, 0.0, z0 + fw / 2.0, ow, fd, fw, fmat)

        # Architectural glass pane (crisp clear/tinted bronze-blue glass, or frosted for baths).
        part(ow / 2.0, 0.004, z0 + zh / 2.0, ow - 2.0 * fw + 0.01, 0.012, zh - 2.0 * fw + 0.01,
             'frosted' if wet else 'hb-glass', 'glass')

        if grand:
            # Prominent horizontal transom separating tall clear French panes below & jewel-like top frieze above.
            transom_h = 0.48
            tz = z0 + zh - transom_h
            part(ow / 2.0, 0.0, tz, ow - 2.0 * fw, fd, 0.042, fmat)
            # Subtle champagne-brass inlay bead along the transom bar!
            part(ow / 2.0, -fd / 2.0 - 0.002, tz, ow - 2.0 * fw - 0.02, 0.008, 0.012, 'bp2-brass')

            # Tall vertical French casement bays (2 bays for <=1.6m, 3 bays for >1.6m).
            cols = 3 if ow > 1.62 else 2
            lower_h = tz - (z0 + fw)
            for i in range(1, cols):
                mx = ow * i / cols
                part(mx, 0.0, z0 + fw + lower_h / 2.0, 0.032, fd * 0.85, lower_h, fmat)
                part(mx, 0.0, tz + transom_h / 2.0 - fw / 2.0, 0.024, fd * 0.72, transom_h - fw, fmat)
            # One refined slim lower horizontal muntin (balanced French proportion) + subtle mid-upper rail.
            for frac in (0.34, 0.68):
                part(ow / 2.0, 0.0, z0 + fw + lower_h * frac, ow - 2.0 * fw, 0.024, 0.018, fmat)

            # Delicate traditional diamond fretwork inside the top transom band (clean slender brass/bronze accent!).
            t_bot = tz + 0.022
            t_top = z0 + zh - fw - 0.005
            t_mid = (t_bot + t_top) / 2.0
            for i in range(cols):
                x_a = fw + (ow - 2.0 * fw) * (i / cols)
                x_b = fw + (ow - 2.0 * fw) * ((i + 1) / cols)
                x_m = (x_a + x_b) / 2.0
                for (u0_, v0_), (u1_, v1_) in (
                    ((x_a + 0.02, t_mid), (x_m, t_top)),
                    ((x_m, t_top), (x_b - 0.02, t_mid)),
                    ((x_b - 0.02, t_mid), (x_m, t_bot)),
                    ((x_m, t_bot), (x_a + 0.02, t_mid)),
                ):
                    pt0 = p + uv * u0_ - nv * 0.012
                    pt1 = p + uv * u1_ - nv * 0.012
                    adder.beam((pt0[0], pt0[1], v0_), (pt1[0], pt1[1], v1_), 0.0065, 'bp2-brass', f, 'joinery', owner=oid)

            # Brushed-brass French casement handles on the interior meeting stile.
            hx = ow / 2.0 if cols == 2 else ow / 3.0
            for side_d in (-0.048, 0.048):
                pt_h = p + uv * (hx - 0.025) + nv * side_d
                adder.beam((pt_h[0], pt_h[1], z0 + 0.92), (pt_h[0], pt_h[1], z0 + 1.06), 0.006, 'bp2-brass', f, 'joinery', owner=oid)
        else:
            # Medium & wet-room windows: crisp modern bronze casement with clean muntins.
            cols = 2 if ow >= 1.1 else 1
            for i in range(1, cols):
                part(ow * i / cols, 0.0, z0 + zh / 2.0, 0.028, fd * 0.8, zh - 2.0 * fw, fmat)
            if zh >= 1.2:
                tz = z0 + zh - 0.36
                part(ow / 2.0, 0.0, tz, ow - 2.0 * fw, fd * 0.85, 0.032, fmat)
                part(ow / 2.0, -fd / 2.0 - 0.002, tz, ow - 2.0 * fw - 0.02, 0.007, 0.010, 'bp2-brass')
                part(ow / 2.0, 0.0, z0 + (tz - z0) * 0.5, ow - 2.0 * fw, 0.022, 0.018, fmat)
            elif not wet:
                part(ow / 2.0, 0.0, z0 + zh / 2.0, ow - 2.0 * fw, 0.022, 0.018, fmat)

        # ---- D. Grand Sculpted Horizontal Architectural Window Hood / Cornice Chajja (Ground & First Floor!) ----
        if open_air:
            hood_proj = 0.54 if grand else 0.42
            hood_ext = 0.21 if grand else 0.16
            hood_w = ow + 2.0 * hood_ext
            z_hood = z0 + zh + (0.095 if grand else 0.075)
            # Main honed-limestone sculpted horizontal canopy fascia (contrasts crisply with ivory stucco!).
            part(ow / 2.0, -t_half - hood_proj / 2.0 + 0.005, z_hood + 0.048, hood_w, hood_proj + 0.01, 0.096,
                 'bp2-window-stone', 'window-hood')
            # Royal stepped warm Jodhpur-stone cornice crown moulding along the top (echoes the projecting sill below!).
            part(ow / 2.0, -t_half - (hood_proj + 0.055) / 2.0 + 0.005, z_hood + 0.122, hood_w + 0.10, hood_proj + 0.065, 0.052,
                 'bp2-jodhpur-trim', 'window-hood')
            # Crisp dark bronze-charcoal shadow bead under the crown lip.
            part(ow / 2.0, -t_half - (hood_proj + 0.024) / 2.0 + 0.005, z_hood + 0.092, hood_w + 0.03, hood_proj + 0.034, 0.014,
                 'bp2-window-bronze', 'window-hood')
            # Warm subtle teak wood soffit inset beneath the window hood (echoes veranda & terrace pavilion!).
            part(ow / 2.0, -t_half - (hood_proj - 0.06) / 2.0, z_hood - 0.006, hood_w - 0.14, hood_proj - 0.08, 0.020,
                 'bp2-soffit-wood', 'window-hood')
            # Refined stepped traditional-modern stone corbel brackets supporting both outer ends of the hood.
            corbel_w = 0.092 if grand else 0.072
            for cx in (-hood_ext + 0.095, ow + hood_ext - 0.095):
                steps_spec = (
                    (hood_proj * 0.76, 0.076, z_hood - 0.038),
                    (hood_proj * 0.50, 0.082, z_hood - 0.116),
                    (hood_proj * 0.28, 0.086, z_hood - 0.198),
                ) if grand else (
                    (hood_proj * 0.70, 0.068, z_hood - 0.034),
                    (hood_proj * 0.38, 0.072, z_hood - 0.102),
                )
                for c_proj, c_h, c_z in steps_spec:
                    part(cx, -t_half - c_proj / 2.0 + 0.005, c_z, corbel_w, c_proj + 0.01, c_h, 'bp2-jodhpur-trim', 'window-hood')
            upgraded_hoods += 1

        upgraded_windows += 1

    # Also add matching sculpted limestone surrounds & slim horizontal cornice hoods to the 2 upper French terrace doors.
    for o in building['openings']:
        if o['kind'] != 'glazed' or o['floor'] != 1:
            continue
        w = hosts[o['wall_id']]
        a = np.array(w['a'], dtype=float) / 1000.0
        b_pt = np.array(w['b'], dtype=float) / 1000.0
        uv = (b_pt - a) / float(np.linalg.norm(b_pt - a))
        nv = np.array([-uv[1], uv[0]])
        p = a + uv * (o['offset'] / 1000.0)
        ow = o['width'] / 1000.0
        zh = o['height'] / 1000.0
        f = o['floor']
        z0 = f * H + o['sill'] / 1000.0
        t_half = w['thickness'] / 2000.0
        ang = math.atan2(uv[1], uv[0])
        indoor = next(
            (space_poly[r] for r in w['rooms'] if space_kind.get(r) not in OUTDOOR and space_kind.get(r) not in NON_WALKABLE),
            None,
        )
        if indoor is not None and not indoor.covers(Point(*(p + uv * (ow / 2.0) + nv * 0.3))):
            nv = -nv
        oid = o['id']

        def dpart(x: float, depth: float, z: float, sx: float, sy: float, sz: float, mat: str, role: str = 'joinery'):
            q = p + uv * x + nv * depth
            adder.node(adder.cube, mat, (q[0], q[1], z), (sx, sy, sz), (0.0, 0.0, ang), f, role, owner=oid)

        surr_w, surr_d = 0.090, 0.048
        ext_d = -t_half - surr_d / 2.0 + 0.004
        dpart(-surr_w / 2.0 + 0.006, ext_d, z0 + zh / 2.0, surr_w, surr_d, zh, 'bp2-window-stone')
        dpart(ow + surr_w / 2.0 - 0.006, ext_d, z0 + zh / 2.0, surr_w, surr_d, zh, 'bp2-window-stone')
        dpart(ow / 2.0, ext_d, z0 + zh + surr_w / 2.0 - 0.006, ow + 2.0 * surr_w, surr_d + 0.01, surr_w, 'bp2-window-stone')
        # Slim matching sculpted cornice hood above terrace French doors.
        z_hood = z0 + zh + 0.090
        hood_proj = 0.50
        hood_w = ow + 0.42
        dpart(ow / 2.0, -t_half - hood_proj / 2.0 + 0.005, z_hood + 0.045, hood_w, hood_proj + 0.01, 0.090, 'bp2-window-stone', 'window-hood')
        dpart(ow / 2.0, -t_half - (hood_proj + 0.05) / 2.0 + 0.005, z_hood + 0.115, hood_w + 0.09, hood_proj + 0.06, 0.048, 'bp2-jodhpur-trim', 'window-hood')
        dpart(ow / 2.0, -t_half - (hood_proj + 0.022) / 2.0 + 0.005, z_hood + 0.088, hood_w + 0.03, hood_proj + 0.032, 0.012, 'bp2-window-bronze', 'window-hood')
        dpart(ow / 2.0, -t_half - (hood_proj - 0.06) / 2.0, z_hood - 0.005, hood_w - 0.12, hood_proj - 0.08, 0.018, 'bp2-soffit-wood', 'window-hood')

    return {'upgraded_windows': upgraded_windows, 'upgraded_hoods': upgraded_hoods}


# ---------------------------------------------------------------------------- 2. Modern Architectural Terrace Pavilion
def upgrade_terrace_pergola(scene: dict, building: dict, adder, filter_lights_fn) -> dict:
    """Replace the rustic sloping bamboo-and-chick terrace shade with a sleek, modern architectural
    terrace pavilion pergola (charcoal-bronze columns with teak inlays & stone plinths, crisp flat
    cantilevered perimeter beam, rhythmic warm-teak roof louvers under tinted skylight glass, subtle
    traditional corner brackets, and twin warm brass pendant lanterns)."""
    pergola_asm = next(
        (a for a in building.get('exterior', {}).get('assemblies', [])
         if a['geometry'].get('kind') == 'chick_pergola'),
        None,
    )
    if not pergola_asm:
        return {'upgraded': False}

    x0, y0, x1, y1 = [q / 1000.0 for q in pergola_asm['geometry']['bounds_mm']]
    f = pergola_asm.get('floor_id', 1)
    H = building['brief']['floor_height_mm'] / 1000.0
    z_base = f * H  # 3.60 m
    assets = scene['assets']

    # Remove old bamboo posts, bamboo ring collars, steel slope beams, woven chick sheet, and dangling rope bulb
    # strictly within the front-terrace pergola bounds (never touching f-lounge cane furniture or f-rear-terrace rope!).
    def _node_xy(n: dict) -> tuple[float, float]:
        pos = n['position']
        sc = n['scale']
        if sc == [1.0, 1.0, 1.0] and n['rotation'] == [0.0, 0.0, 0.0] and pos == [0.0, 0.0, 0.0]:
            vs = assets[n['asset']]['vertices']
            return ((min(v[0] for v in vs) + max(v[0] for v in vs)) / 2.0,
                    (min(v[1] for v in vs) + max(v[1] for v in vs)) / 2.0)
        return (pos[0], pos[1])

    def is_old_pergola_node(n: dict) -> bool:
        if n.get('owner') == 'heritage-chick-pergola' or n['role'] == 'pergola':
            return True
        if n['floor'] == f and n['material'] in ('hb-bamboo', 'hb-chick', 'hb-rope', 'hb-globe'):
            px, py = _node_xy(n)
            if x0 - 0.35 <= px <= x1 + 0.35 and y0 - 0.35 <= py <= y1 + 0.35:
                if n['material'] != 'hb-globe' or n['role'] == 'fixture':
                    return True
        return False

    scene['nodes'][:] = [n for n in scene['nodes'] if not is_old_pergola_node(n)]
    scene['colliders'][:] = [c for c in scene['colliders'] if not str(c.get('id', '')).startswith('heritage-chick-pergola')]
    filter_lights_fn(
        scene,
        lambda lt: not (lt['kind'] == 'pendant' and x0 <= lt['position'][0] <= x1 and y0 <= lt['position'][1] <= y1 and lt['position'][2] > z_base),
    )

    owner = 'bp2-terrace-pergola'
    # Crisp flat architectural pavilion height: 2.60 m clear above terrace slab (cleanly clears f-bed4-front hood above!).
    col_h = 2.60
    beam_z0 = z_base + col_h
    beam_z1 = beam_z0 + 0.20
    px0, px1 = x0 + 0.08, x1 - 0.08
    py0, py1 = y0 + 0.08, y1 - 0.08
    ymid = (py0 + py1) / 2.0

    # 1. Six sleek modern-traditional square columns (matte charcoal steel with warm teak inset & limestone plinth).
    col_pts = [(px, py) for px in (px0, px1) for py in (py0, ymid, py1)]
    for idx, (cx, cy) in enumerate(col_pts):
        # Honed limestone column base plinth + subtle brass base trim.
        adder.rect((cx - 0.105, cy - 0.105, z_base + 0.01, cx + 0.105, cy + 0.105, z_base + 0.11),
                   'bp2-window-stone', f, 'pergola', owner=owner)
        adder.rect((cx - 0.075, cy - 0.075, z_base + 0.11, cx + 0.075, cy + 0.075, z_base + 0.135),
                   'bp2-brass', f, 'pergola', owner=owner)
        # Matte-charcoal architectural column core.
        adder.rect((cx - 0.068, cy - 0.068, z_base + 0.135, cx + 0.068, cy + 0.068, beam_z0 - 0.025),
                   'bp2-charcoal', f, 'pergola', name=f'bp2-pergola-col-{idx}', owner=owner)
        # Warm vertical teak inlay strips on the 4 faces of each column.
        adder.rect((cx - 0.072, cy - 0.028, z_base + 0.22, cx + 0.072, cy + 0.028, beam_z0 - 0.12),
                   'bp2-teak', f, 'pergola', owner=owner)
        adder.rect((cx - 0.028, cy - 0.072, z_base + 0.22, cx + 0.028, cy + 0.072, beam_z0 - 0.12),
                   'bp2-teak', f, 'pergola', owner=owner)
        # Brushed-brass architectural capital collar.
        adder.rect((cx - 0.082, cy - 0.082, beam_z0 - 0.025, cx + 0.082, cy + 0.082, beam_z0),
                   'bp2-brass', f, 'pergola', owner=owner)
        adder.obstacle(box(cx - 0.11, cy - 0.11, cx + 0.11, cy + 0.11), f, f'bp2-pergola-col-{idx}')

    # 2. Crisp flat cantilevered perimeter architectural fascia frame (240 mm overhang on S/W/E, 140 mm on N clear of wall).
    ov = 0.24
    ov_n = 0.14
    fx0, fy0, fx1, fy1 = px0 - ov, py0 - ov, px1 + ov, py1 + ov_n
    bw = 0.13
    # Four perimeter charcoal fascia beams.
    adder.rect((fx0, fy0, beam_z0, fx1, fy0 + bw, beam_z1), 'bp2-charcoal', f, 'pergola', name='bp2-pergola-frame-s', owner=owner)
    adder.rect((fx0, fy1 - bw, beam_z0, fx1, fy1, beam_z1), 'bp2-charcoal', f, 'pergola', name='bp2-pergola-frame-n', owner=owner)
    adder.rect((fx0, fy0, beam_z0, fx0 + bw, fy1, beam_z1), 'bp2-charcoal', f, 'pergola', name='bp2-pergola-frame-w', owner=owner)
    adder.rect((fx1 - bw, fy0, beam_z0, fx1, fy1, beam_z1), 'bp2-charcoal', f, 'pergola', name='bp2-pergola-frame-e', owner=owner)
    # Subtle warm limestone-ivory outer crown trim & warm teak inner perimeter liner.
    adder.rect((fx0 - 0.015, fy0 - 0.015, beam_z1, fx1 + 0.015, fy0 + bw + 0.015, beam_z1 + 0.032), 'bp2-window-stone', f, 'pergola', owner=owner)
    adder.rect((fx0 - 0.015, fy1 - bw - 0.015, beam_z1, fx1 + 0.015, fy1 + 0.015, beam_z1 + 0.032), 'bp2-window-stone', f, 'pergola', owner=owner)
    adder.rect((fx0 - 0.015, fy0, beam_z1, fx0 + bw + 0.015, fy1, beam_z1 + 0.032), 'bp2-window-stone', f, 'pergola', owner=owner)
    adder.rect((fx1 - bw - 0.015, fy0, beam_z1, fx1 + 0.015, fy1, beam_z1 + 0.032), 'bp2-window-stone', f, 'pergola', owner=owner)
    # Central longitudinal charcoal ridge beam supporting louvers & twin lanterns.
    xmid = (px0 + px1) / 2.0
    adder.rect((xmid - 0.045, fy0 + bw, beam_z0 + 0.03, xmid + 0.045, fy1 - bw, beam_z1 - 0.01), 'bp2-charcoal', f, 'pergola', owner=owner)

    # Subtle traditional-modern geometric diagonal knee braces at the 4 corner columns (slim charcoal + brass).
    for cx, sx in ((px0, 1.0), (px1, -1.0)):
        for cy, sy in ((py0, 1.0), (py1, -1.0)):
            adder.beam((cx, cy, beam_z0 - 0.42), (cx + sx * 0.42, cy, beam_z0), 0.016, 'bp2-charcoal', f, 'pergola', owner=owner)
            adder.beam((cx, cy, beam_z0 - 0.42), (cx, cy + sy * 0.42, beam_z0), 0.016, 'bp2-charcoal', f, 'pergola', owner=owner)
            adder.beam((cx, cy, beam_z0 - 0.30), (cx + sx * 0.30, cy, beam_z0), 0.008, 'bp2-brass', f, 'pergola', owner=owner)
            adder.beam((cx, cy, beam_z0 - 0.30), (cx, cy + sy * 0.30, beam_z0), 0.008, 'bp2-brass', f, 'pergola', owner=owner)

    # 3. Rhythmic warm teak louvered roof rafters across the full pavilion + sleek tinted skylight glass roof.
    y_louver = fy0 + bw + 0.12
    while y_louver < fy1 - bw - 0.06:
        adder.rect((fx0 + bw, y_louver, beam_z0 + 0.035, fx1 - bw, y_louver + 0.052, beam_z1 - 0.035),
                   'bp2-soffit-wood', f, 'pergola', owner=owner)
        y_louver += 0.19
    # Low-iron subtly tinted skylight weather glass resting neatly above the louvers.
    adder.rect((fx0 + bw - 0.02, fy0 + bw - 0.02, beam_z1 - 0.012, fx1 - bw + 0.02, fy1 - bw + 0.02, beam_z1 + 0.006),
               'bp2-pergola-glass', f, 'glass', name='bp2-pergola-skylight', owner=owner)

    # 4. Twin contemporary warm brushed-brass & frosted-glass architectural pendant lanterns.
    for ly in (py0 + (py1 - py0) * 0.30, py0 + (py1 - py0) * 0.70):
        lz = beam_z0 - 0.56
        adder.cylinder((xmid, ly, beam_z0 - 0.02), 0.055, 0.035, 'bp2-brass', f, 'fixture', owner=owner)
        adder.beam((xmid, ly, beam_z0 - 0.03), (xmid, ly, lz + 0.24), 0.007, 'bp2-brass', f, 'fixture', owner=owner)
        adder.cylinder((xmid, ly, lz + 0.24), 0.11, 0.025, 'bp2-brass', f, 'fixture', owner=owner)
        adder.cylinder((xmid, ly, lz + 0.01), 0.10, 0.022, 'bp2-brass', f, 'fixture', owner=owner)
        adder.cylinder((xmid, ly, lz + 0.125), 0.088, 0.21, 'bp2-warm-light', f, 'fixture', owner=owner)
        for k_bar in range(4):
            ang = k_bar * math.pi / 2.0 + math.pi / 4.0
            bx, by = xmid + math.cos(ang) * 0.098, ly + math.sin(ang) * 0.098
            adder.beam((bx, by, lz + 0.01), (bx, by, lz + 0.24), 0.006, 'bp2-brass', f, 'fixture', owner=owner)
        adder.light((xmid, ly, lz - 0.08), 18.0, color='#ffdfa6', kind='pendant')

    return {'upgraded': True, 'bounds_m': [round(x0, 2), round(y0, 2), round(x1, 2), round(y1, 2)]}


# ---------------------------------------------------------------------------- 3. Jodhpuri Sandstone Stairs
def upgrade_stairs_jodhpuri_stone(scene: dict) -> dict:
    """Apply aesthetic light warm-brown Jodhpuri sandstone finish to all staircase treads, risers,
    flights, and stair-hall landings."""
    scene['materials']['bp2-jodhpur-stone'] = {
        'color': '#c9a882',
        'alt': '#b5906a',
        'roughness': 0.44,
        'texture': 'stone',
        'kind': 'stone',
        'tile_m': 1.4,
        'clearcoat': 0.14,
        'clearcoat_roughness': 0.26,
        'seed': 91,
    }
    # Update floor-mosaic (used solely by the stair flights and stair-hall landings in this bungalow) too.
    scene['materials']['floor-mosaic'] = dict(scene['materials']['bp2-jodhpur-stone'])

    updated = 0
    for n in scene['nodes']:
        if n['role'] == 'stair' or (n['role'] == 'finish' and n.get('owner') in ('g-stair', 'f-stair')):
            n['material'] = 'bp2-jodhpur-stone'
            updated += 1
    return {'stair_nodes_updated': updated}


# ---------------------------------------------------------------------------- 4. Modern-Traditional Luxury Bedrooms
def _build_modern_bedroom_bed(adder, F, width: float, length: float, throw_mat: str, bench: bool = False):
    """Luxury modern-traditional king/queen bed: sculpted fluted-teak & champagne-brass feature headboard
    panel with recessed warm halo, plush upholstered linen headboard inset, low teak plinth frame,
    crisp hotel-layered duvet, textured woven throw blanket, 4 tailored pillows + 2 traditional accent
    cushions, and optional foot-of-bed bench."""
    hw = width + 1.18  # grand feature wall panel extending behind nightstands
    # 1. Architectural fluted-teak & brass feature wall backdrop behind bed & nightstands.
    F.box(0.0, 0.018, 1.24, (hw, 0.032, 2.40), 'bp2-bed-backdrop', role='wall-panel')
    n_flutes = max(14, int(hw / 0.11))
    for i in range(n_flutes):
        fu = -hw / 2.0 + 0.055 + i * ((hw - 0.11) / max(1, n_flutes - 1))
        F.box(fu, 0.038, 1.24, (0.042, 0.016, 2.34), 'bp2-teak', role='wall-panel')
    # Subtle brushed-brass vertical accent trim framing the fluted headboard wall + warm backlight halo!
    for su in (-1, 1):
        F.box(su * (hw / 2.0 - 0.015), 0.042, 1.24, (0.018, 0.022, 2.38), 'bp2-brass', role='wall-panel')
        F.box(su * (hw / 2.0 + 0.008), 0.018, 1.24, (0.010, 0.012, 2.15), 'bp2-warm-light', role='fixture')
    F.box(0.0, 0.044, 2.44, (hw, 0.028, 0.024), 'bp2-brass', role='wall-panel')

    # 2. Plush upholstered warm-ivory linen headboard inset inside a warm teak frame.
    F.rbox(0.0, 0.085, 0.90, (width + 0.14, 0.085, 0.96), 'bp2-teak', r=0.016)
    F.rbox(0.0, 0.118, 0.92, (width + 0.02, 0.085, 0.84), 'bp2-cushion-ivory', r=0.032)
    # Subtle vertical channel tufts on the upholstered headboard.
    for tu in np.linspace(-width / 2.0 + 0.24, width / 2.0 - 0.24, 5):
        F.box(float(tu), 0.158, 0.92, (0.008, 0.010, 0.80), 'bp2-cushion-sand', role='detail')

    # 3. Low modern solid-teak floating-plinth bed frame.
    F.box(0.0, length / 2.0 + 0.08, 0.11, (width - 0.18, length - 0.22, 0.22), 'bp2-teak-dark')
    F.rbox(0.0, length / 2.0 + 0.08, 0.27, (width + 0.12, length + 0.08, 0.14), 'bp2-teak', r=0.018)

    # 4. Crisp luxury hotel-layered mattress, alabaster linen duvet, textured foot throw & layered pillows.
    F.rbox(0.0, length / 2.0 + 0.10, 0.44, (width - 0.02, length - 0.04, 0.24), 'bp2-bed-linen', r=0.055)
    # Plump folded white-ivory duvet covering lower 75% of the mattress.
    F.rbox(0.0, length * 0.62 + 0.08, 0.50, (width + 0.06, length * 0.72, 0.16), 'bp2-bed-linen', r=0.055)
    # Textured warm traditional-modern woven throw blanket draped cleanly across the foot of the bed.
    F.rbox(0.0, length * 0.84 + 0.08, 0.565, (width + 0.08, 0.56, 0.055), throw_mat, r=0.022)
    for su in (-1, 1):
        F.box(su * (width / 2.0 + 0.04), length * 0.84 + 0.08, 0.45, (0.022, 0.54, 0.23), throw_mat)
    # Four plump sleeping pillows + two decorative traditional-inspired accent cushions!
    pw = width / 2.0 - 0.12
    for su in (-1, 1):
        F.rbox(su * (width / 4.0), 0.30, 0.64, (pw, 0.20, 0.34), 'bp2-bed-linen', r=0.065, tilt=0.28)
        F.rbox(su * (width / 4.0), 0.44, 0.60, (pw - 0.08, 0.16, 0.28), 'bp2-cushion-ivory', r=0.055, tilt=0.22)
        F.rbox(su * (width * 0.20), 0.56, 0.58, (0.36, 0.12, 0.28), throw_mat, r=0.05, tilt=0.20)

    # 5. Optional matching foot-of-bed upholstered bench in spacious master bedrooms.
    if bench:
        by = length + 0.44
        bw = width * 0.78
        F.rbox(0.0, by, 0.42, (bw, 0.42, 0.11), 'bp2-cushion-ivory', r=0.038)
        F.box(0.0, by, 0.35, (bw - 0.06, 0.36, 0.04), 'bp2-teak')
        for su in (-1, 1):
            for sv in (-1, 1):
                F.box(su * (bw / 2.0 - 0.07), by + sv * 0.15, 0.175, (0.042, 0.042, 0.35), 'bp2-teak')
            F.box(su * (bw / 2.0 - 0.07), by, 0.10, (0.032, 0.30, 0.032), 'bp2-brass')


def _build_modern_nightstand(adder, F, u: float, v: float):
    """Sleek rounded-edge fluted-teak & travertine nightstand with designer brass-and-linen warm lamp."""
    F.rbox(u, v, 0.52, (0.50, 0.42, 0.032), 'bp2-travertine', r=0.010)
    F.rbox(u, v, 0.33, (0.48, 0.40, 0.34), 'bp2-teak', r=0.016)
    for su in (-1, 1):
        for sv in (-1, 1):
            F.box(u + su * 0.19, v + sv * 0.15, 0.08, (0.032, 0.032, 0.16), 'bp2-teak-dark')
    # Drawer reveal & brushed-brass bar pull.
    F.box(u, v + 0.202, 0.36, (0.42, 0.008, 0.15), 'bp2-teak-dark', role='detail')
    F.box(u, v + 0.214, 0.38, (0.14, 0.014, 0.014), 'bp2-brass', role='detail')
    # Sculptural warm ceramic & brushed-brass designer bedside lamp with pleated warm linen shade.
    lx, ly = F.at(u, v)
    adder.lathe((lx, ly, F.z + 0.536),
                [[0, 0], [0.065, 0], [0.082, 0.07], [0.078, 0.14], [0.042, 0.20], [0.015, 0.26], [0.015, 0.33], [0.001, 0.33]],
                'bp2-brass', F.floor, 'fixture', owner=F.owner)
    adder.lathe((lx, ly, F.z + 0.78),
                [[0.095, 0], [0.155, 0], [0.155, 0.005], [0.115, 0.22], [0.108, 0.22], [0.092, 0.005]],
                'bp2-cushion-ivory', F.floor, 'fixture', owner=F.owner)
    adder.light((lx, ly, F.z + 0.88), 10.0, color='#ffdfa4', kind='lamp')


def _build_modern_wardrobe(adder, F, width: float, depth: float = 0.56, height: float = 2.68):
    """Full-height architectural modern-traditional built-in wardrobe/cupboard:
    warm matte ivory-alabaster shaker-framed doors framed in fluted teak side panels, dark recessed
    shadow plinth, moulded top cornice, and long sleek brushed-brass vertical pulls."""
    # Recessed charcoal plinth & main warm-teak carcass.
    F.box(0.0, depth / 2.0, 0.045, (width - 0.04, depth - 0.06, 0.09), 'bp2-charcoal')
    F.box(0.0, depth / 2.0, height / 2.0 + 0.04, (width, depth - 0.03, height - 0.09), 'bp2-teak')
    # Top architectural cornice cap in warm ivory & brass reveal.
    F.box(0.0, depth / 2.0 + 0.01, height + 0.02, (width + 0.04, depth + 0.03, 0.06), 'bp2-wardrobe-ivory')
    F.box(0.0, depth + 0.006, height - 0.015, (width + 0.01, 0.014, 0.016), 'bp2-brass', role='detail')

    # Outer fluted teak end accent pilasters.
    pil_w = 0.10
    for su in (-1, 1):
        px = su * (width / 2.0 - pil_w / 2.0)
        F.box(px, depth - 0.01, height / 2.0 + 0.04, (pil_w, 0.028, height - 0.10), 'bp2-teak')
        for du in (-0.026, 0.0, 0.026):
            F.box(px + du, depth + 0.006, height / 2.0 + 0.04, (0.014, 0.012, height - 0.14), 'bp2-teak-dark', role='detail')

    # Shaker-panelled matte ivory-alabaster wardrobe doors (3 or 4 symmetric tall leaves).
    inner_w = width - 2.0 * pil_w - 0.01
    n_doors = 4 if width >= 1.95 else 3
    dw = inner_w / n_doors
    door_h = height - 0.13
    door_zc = 0.095 + door_h / 2.0
    for i in range(n_doors):
        du = -inner_w / 2.0 + dw * (i + 0.5)
        # Main shaker door leaf.
        F.rbox(du, depth - 0.008, door_zc, (dw - 0.010, 0.024, door_h), 'bp2-wardrobe-ivory', r=0.004)
        # Subtle recessed shaker inner panel moulding (upper & lower framed panels for subtle traditional charm!).
        for z_lo, z_hi in ((0.22, 1.02), (1.14, height - 0.22)):
            ph = z_hi - z_lo
            F.box(du, depth + 0.005, z_lo + ph / 2.0, (dw - 0.12, 0.008, ph), 'bp2-wardrobe-trim', role='detail')
            F.box(du, depth + 0.009, z_lo + ph / 2.0, (dw - 0.15, 0.005, ph - 0.03), 'bp2-wardrobe-ivory', role='detail')
        # Sleek long brushed-brass architectural handle near meeting stiles.
        if n_doors == 4:
            hu = du + (dw / 2.0 - 0.055 if i % 2 == 0 else -(dw / 2.0 - 0.055))
        else:
            hu = du + (dw / 2.0 - 0.055 if i == 0 else -(dw / 2.0 - 0.055))
        F.box(hu, depth + 0.022, 1.18, (0.014, 0.022, 0.62), 'bp2-brass', role='detail')


def _build_modern_vanity_dresser(adder, F, width: float = 1.18):
    """Sleek fluted-teak & honed-travertine vanity console with graceful arched brushed-brass mirror
    (subtle traditional-royal touch) and plush warm-ivory bouclé ottoman stool."""
    d = 0.44
    h = 0.78
    # Console body, fluted drawers & honed travertine top.
    F.rbox(0.0, d / 2.0, h - 0.018, (width + 0.03, d + 0.02, 0.036), 'bp2-travertine', r=0.010)
    F.rbox(0.0, d / 2.0, h - 0.14, (width, d - 0.02, 0.21), 'bp2-teak', r=0.014)
    for su in (-1, 1):
        for sv in (0.06, d - 0.06):
            F.box(su * (width / 2.0 - 0.05), sv, (h - 0.24) / 2.0, (0.038, 0.038, h - 0.24), 'bp2-teak-dark')
        F.box(su * (width / 4.0), d + 0.002, h - 0.14, (width / 2.0 - 0.05, 0.008, 0.15), 'bp2-teak-dark', role='detail')
        F.box(su * (width / 4.0), d + 0.014, h - 0.14, (0.14, 0.014, 0.014), 'bp2-brass', role='detail')

    # Graceful arched brushed-brass framed mirror mounted on the wall above the vanity!
    mw = 0.66
    mh_rect = 0.72
    r_arch = mw / 2.0
    arch_outer = box(-mw / 2.0, 0.0, mw / 2.0, mh_rect).union(Point(0.0, mh_rect).buffer(r_arch, 28))
    arch_inner = box(-mw / 2.0 + 0.028, 0.028, mw / 2.0 - 0.028, mh_rect).union(Point(0.0, mh_rect).buffer(r_arch - 0.028, 28))
    mx, my = F.at(0.0, 0.030)
    along = (math.cos(F.rot), math.sin(F.rot))
    _panel_vertical(adder, arch_outer.difference(arch_inner), 0.028, 'bp2-brass', (mx, my, F.z + 0.92), along, F.floor, 'detail', F.owner)
    _panel_vertical(adder, arch_inner, 0.010, 'hb-mirror', (mx, my, F.z + 0.92), along, F.floor, 'mirror', F.owner)

    # Ceramic vessels on travertine top + plush round ivory bouclé ottoman tucked cleanly in front.
    for du, mat_v, sc_h in ((-0.36, 'bp2-ceramic', 0.16), (-0.26, 'bp2-brass', 0.12), (0.34, 'bp2-ceramic', 0.14)):
        vx, vy = F.at(du, d * 0.45)
        adder.lathe((vx, vy, F.z + h), [[0, 0], [0.028, 0], [0.042, sc_h * 0.45], [0.022, sc_h], [0.001, sc_h]],
                    mat_v, F.floor, 'detail', owner=F.owner)
    ox, oy = F.at(0.0, d + 0.34)
    adder.cylinder((ox, oy, F.z + 0.04), 0.21, 0.08, 'bp2-brass', F.floor, 'furniture', owner=F.owner)
    adder.cylinder((ox, oy, F.z + 0.25), 0.22, 0.36, 'bp2-cushion-ivory', F.floor, 'furniture', owner=F.owner)


def _build_bedroom_fan(adder, x: float, y: float, ceiling_z: float, floor: int, owner: str):
    """Sleek modern-traditional warm teak & brushed-brass ceiling fan."""
    drop = 0.44
    adder.cylinder((x, y, ceiling_z - 0.025), 0.075, 0.05, 'bp2-brass', floor, 'fixture', owner=owner)
    adder.beam((x, y, ceiling_z - 0.04), (x, y, ceiling_z - drop), 0.013, 'bp2-brass', floor, 'fixture', owner=owner)
    z = ceiling_z - drop - 0.045
    adder.cylinder((x, y, z), 0.115, 0.09, 'bp2-brass', floor, 'fixture', owner=owner)
    adder.ball((x, y, z - 0.055), (0.07, 0.07, 0.032), 'bp2-warm-light', floor, 'fixture', owner=owner)
    for i in range(3):
        a = 0.35 + i * 2.0 * math.pi / 3.0
        ca, sa = math.cos(a), math.sin(a)
        adder.node(adder.cube, 'bp2-brass', (x + ca * 0.17, y + sa * 0.17, z + 0.008), (0.14, 0.032, 0.012), (0.0, 0.0, a), floor, 'fixture', owner=owner)
        adder.node(adder.cube, 'bp2-teak', (x + ca * 0.44, y + sa * 0.44, z + 0.016), (0.54, 0.115, 0.009), (0.08, 0.0, a), floor, 'fixture', owner=owner)


def upgrade_bedrooms(scene: dict, building: dict, adder, local_frame_cls, build_chair_fn,
                     build_planter_fn, filter_lights_fn) -> dict:
    """Upgrade ONLY the 4 bedrooms (g-master, g-guest, f-bed3, f-bed4) with modern-traditional luxury
    furnishings (beds, built-in wardrobes/cupboards, nightstands, vanities, lounge chairs, rugs,
    curtains & warm recessed ceiling lighting). Drawing hall, dining hall, lobby, office, kitchen,
    and every other room remain 100% untouched."""
    H = building['brief']['floor_height_mm'] / 1000.0
    bedroom_ids = {'g-master', 'g-guest', 'f-bed3', 'f-bed4'}
    rooms = {s['id']: s for s in building['spaces'] if s['id'] in bedroom_ids}
    bed_bounds = {sid: Polygon(np.array(s['clear'], dtype=float) / 1000.0).bounds for sid, s in rooms.items()}
    bed_floors = {sid: s['floor'] for sid, s in rooms.items()}

    # Add bedroom-specific luxury materials.
    scene['materials'].update({
        'bp2-bed-linen': {'color': '#f7f4ee', 'roughness': 0.94, 'texture': 'fabric', 'kind': 'fabric', 'seed': 93, 'params': [150]},
        'bp2-bed-backdrop': {'color': '#d8cfc1', 'roughness': 0.82, 'texture': 'plaster', 'kind': 'render', 'seed': 95},
        'bp2-wardrobe-ivory': {'color': '#f3efe7', 'roughness': 0.42, 'kind': 'metal', 'params': [0.42]},
        'bp2-wardrobe-trim': {'color': '#e1d9cb', 'roughness': 0.50, 'kind': 'metal', 'params': [0.50]},
        'bp2-throw-taupe': {'color': '#baa38a', 'roughness': 0.96, 'texture': 'fabric', 'kind': 'fabric', 'seed': 97, 'params': [85]},
        'bp2-throw-clay': {'color': '#b98d72', 'roughness': 0.96, 'texture': 'fabric', 'kind': 'fabric', 'seed': 99, 'params': [85]},
        'bp2-throw-sage': {'color': '#88957f', 'roughness': 0.96, 'texture': 'fabric', 'kind': 'fabric', 'seed': 101, 'params': [85]},
        'bp2-throw-slate': {'color': '#979c95', 'roughness': 0.96, 'texture': 'fabric', 'kind': 'fabric', 'seed': 103, 'params': [85]},
        'bp2-bedroom-rug': {'color': '#e4dccf', 'alt': '#cfc4b1', 'roughness': 0.98, 'texture': 'fabric', 'kind': 'rug', 'seed': 105},
        'bp2-bedroom-drape': {'color': '#eee8dd', 'alt': '#ddd4c4', 'roughness': 0.96, 'texture': 'fabric', 'kind': 'fabric', 'seed': 107, 'params': [115]},
    })

    # Track bedroom window opening IDs so we upgrade ONLY bedroom curtain fabric cleanly.
    bed_window_ids = {
        o['id'] for o in building['openings']
        if o['kind'] == 'window' and any(r in bedroom_ids for r in o['connects'])
    }

    assets = scene['assets']
    strip_roles = {'furniture', 'detail', 'mirror', 'rug', 'fixture', 'art'}

    def _xy_cz(n: dict):
        pos = n['position']
        sc = n['scale']
        if sc == [1.0, 1.0, 1.0] and n['rotation'] == [0.0, 0.0, 0.0] and pos == [0.0, 0.0, 0.0]:
            vs = assets[n['asset']]['vertices']
            return (
                (min(v[0] for v in vs) + max(v[0] for v in vs)) / 2.0,
                (min(v[1] for v in vs) + max(v[1] for v in vs)) / 2.0,
                (min(v[2] for v in vs) + max(v[2] for v in vs)) / 2.0,
            )
        return (pos[0], pos[1], pos[2])

    def in_bedroom(n: dict) -> bool:
        if n['role'] not in strip_roles:
            return False
        cx, cy, cz = _xy_cz(n)
        for sid, (x0, y0, x1, y1) in bed_bounds.items():
            f = bed_floors[sid]
            if n['floor'] == f and x0 - 0.02 <= cx <= x1 + 0.02 and y0 - 0.02 <= cy <= y1 + 0.02:
                if f * H - 0.05 <= cz <= (f + 1) * H - 0.04:
                    return True
        return False

    # 1. Strip ONLY old bedroom furniture/almirah/tube-light/fan/rug/mirror nodes; soften bedroom curtains.
    kept_nodes = []
    for n in scene['nodes']:
        if n['role'] == 'curtain' and n.get('owner') in bed_window_ids and n['material'] == 'hb-curtain':
            n['material'] = 'bp2-bedroom-drape'
        if in_bedroom(n):
            continue
        kept_nodes.append(n)
    scene['nodes'][:] = kept_nodes

    scene['furniture'][:] = [f for f in scene['furniture'] if f.get('room_id') not in bedroom_ids]
    scene['editables'][:] = [e for e in scene['editables'] if e.get('roomId') not in bedroom_ids]
    scene['colliders'][:] = [
        c for c in scene['colliders']
        if not any(str(c.get('id', '')).startswith(sid + '/') for sid in bedroom_ids)
    ]

    def keep_light(lt: dict) -> bool:
        lx, ly, lz = lt['position']
        for sid, (x0, y0, x1, y1) in bed_bounds.items():
            f = bed_floors[sid]
            if x0 <= lx <= x1 and y0 <= ly <= y1 and f * H - 0.1 <= lz <= (f + 1) * H - 0.05:
                return False
        return True

    filter_lights_fn(scene, keep_light)

    # 2. Furnish each of the 4 bedrooms with modern-traditional luxury ensembles (zero door/window collisions!).
    configs = [
        {
            'id': 'g-master',
            'bed_origin': (17.45, 13.09), 'bed_rot': math.pi, 'bed_w': 1.88, 'bed_l': 2.10, 'bench': True,
            'throw': 'bp2-throw-taupe',
            'rug': (15.55, 10.10, 19.30, 12.75),
            'wardrobe_origin': (12.89, 8.95), 'wardrobe_rot': -math.pi / 2.0, 'wardrobe_w': 2.20,
            'dresser_origin': (12.89, 12.20), 'dresser_rot': -math.pi / 2.0, 'dresser_w': 1.18,
            'chair_origin': (16.75, 8.38), 'chair_rot': -0.55,
            'side_table': (17.52, 8.20),
            'planter': (18.92, 8.18, 'areca', 0.56),
            'fan_pos': (16.35, 10.55),
        },
        {
            'id': 'g-guest',
            'bed_origin': (16.25, 13.32), 'bed_rot': 0.0, 'bed_w': 1.80, 'bed_l': 2.06, 'bench': False,
            'throw': 'bp2-throw-clay',
            'rug': (14.48, 13.78, 18.02, 16.22),
            'wardrobe_origin': (15.55, 17.52), 'wardrobe_rot': math.pi, 'wardrobe_w': 2.10,
            'dresser_origin': (12.89, 15.75), 'dresser_rot': -math.pi / 2.0, 'dresser_w': 1.18,
            'chair_origin': (18.62, 14.32), 'chair_rot': 1.15,
            'side_table': (18.88, 15.14),
            'planter': (19.04, 17.02, 'areca', 0.54),
            'fan_pos': (16.25, 15.40),
        },
        {
            'id': 'f-bed3',
            'bed_origin': (17.45, 13.09), 'bed_rot': math.pi, 'bed_w': 1.88, 'bed_l': 2.10, 'bench': True,
            'throw': 'bp2-throw-sage',
            'rug': (15.55, 10.10, 19.30, 12.75),
            'wardrobe_origin': (12.89, 8.95), 'wardrobe_rot': -math.pi / 2.0, 'wardrobe_w': 2.20,
            'dresser_origin': (12.89, 12.20), 'dresser_rot': -math.pi / 2.0, 'dresser_w': 1.18,
            'chair_origin': (16.75, 8.38), 'chair_rot': -0.55,
            'side_table': (17.52, 8.20),
            'planter': (18.92, 8.18, 'areca', 0.56),
            'fan_pos': (16.35, 10.55),
        },
        {
            'id': 'f-bed4',
            'bed_origin': (5.03, 8.70), 'bed_rot': math.pi / 2.0, 'bed_w': 1.62, 'bed_l': 2.04, 'bench': False,
            'throw': 'bp2-throw-slate',
            'rug': (2.52, 7.36, 4.72, 10.10),
            'wardrobe_origin': (1.14, 12.56), 'wardrobe_rot': math.pi, 'wardrobe_w': 1.56,
            'dresser_origin': (3.92, 12.56), 'dresser_rot': math.pi, 'dresser_w': 1.16,
            'chair_origin': (0.98, 9.78), 'chair_rot': -1.95,
            'side_table': (0.88, 8.92),
            'planter': (0.68, 7.62, 'monstera', 0.72),
            'fan_pos': (2.72, 9.65),
        },
    ]

    for cfg in configs:
        sid = cfg['id']
        room = rooms[sid]
        f = room['floor']
        z = f * H
        ceil_z = z + H - 0.157
        x0, y0, x1, y1 = bed_bounds[sid]

        # Soft hand-tufted neutral area rug.
        rx0, ry0, rx1, ry1 = cfg['rug']
        adder.rect((rx0, ry0, z + 0.010, rx1, ry1, z + 0.020), 'bp2-bedroom-rug', f, 'rug', owner=sid)

        # Bed + fluted teak/brass feature headboard + optional foot bench.
        n0, l0 = len(adder.nodes), len(adder.lights)
        F_bed = local_frame_cls(adder, cfg['bed_origin'], cfg['bed_rot'], z=z, floor=f, owner=f'{sid}/bed')
        _build_modern_bedroom_bed(adder, F_bed, cfg['bed_w'], cfg['bed_l'], cfg['throw'], bench=cfg['bench'])
        bed_foot = F_bed.poly(-cfg['bed_w'] / 2.0 - 0.08, cfg['bed_w'] / 2.0 + 0.08, 0.02, cfg['bed_l'] + (0.68 if cfg['bench'] else 0.14))
        adder.register_furnishing('bed', room, bed_foot, n0, l0)

        # Flanking fluted-teak & travertine nightstands + warm brass-linen designer lamps.
        for side_name, su in (('bedside-left', -1.0), ('bedside-right', 1.0)):
            n0, l0 = len(adder.nodes), len(adder.lights)
            ns_u = su * (cfg['bed_w'] / 2.0 + 0.34)
            F_ns = local_frame_cls(adder, cfg['bed_origin'], cfg['bed_rot'], z=z, floor=f, owner=f'{sid}/{side_name}')
            _build_modern_nightstand(adder, F_ns, ns_u, 0.24)
            ns_foot = F_ns.poly(ns_u - 0.26, ns_u + 0.26, 0.02, 0.46)
            adder.register_furnishing(side_name, room, ns_foot, n0, l0)

        # Full-height built-in shaker-ivory & fluted-teak wardrobe/cupboard (replaces metal almirah!).
        n0, l0 = len(adder.nodes), len(adder.lights)
        F_ward = local_frame_cls(adder, cfg['wardrobe_origin'], cfg['wardrobe_rot'], z=z, floor=f, owner=f'{sid}/wardrobe')
        _build_modern_wardrobe(adder, F_ward, cfg['wardrobe_w'])
        ward_foot = F_ward.poly(-cfg['wardrobe_w'] / 2.0, cfg['wardrobe_w'] / 2.0, 0.01, 0.58)
        adder.register_furnishing('wardrobe', room, ward_foot, n0, l0)

        # Vanity / dressing console with arched brushed-brass mirror & bouclé ottoman.
        n0, l0 = len(adder.nodes), len(adder.lights)
        F_dr = local_frame_cls(adder, cfg['dresser_origin'], cfg['dresser_rot'], z=z, floor=f, owner=f'{sid}/dressing-table')
        _build_modern_vanity_dresser(adder, F_dr, cfg['dresser_w'])
        dr_foot = F_dr.poly(-cfg['dresser_w'] / 2.0 - 0.02, cfg['dresser_w'] / 2.0 + 0.02, 0.01, 1.02)
        adder.register_furnishing('dressing-table', room, dr_foot, n0, l0)

        # Contemporary slatted-teak & ivory-linen accent lounge chair + round travertine/brass side table.
        n0, l0 = len(adder.nodes), len(adder.lights)
        F_ch = local_frame_cls(adder, cfg['chair_origin'], cfg['chair_rot'], z=z, floor=f, owner=f'{sid}/lounge-chair')
        ch_foot = build_chair_fn(adder, cfg['chair_origin'], cfg['chair_rot'], floor=f, owner=f'{sid}/lounge-chair', z_offset=z + 0.012)
        adder.register_furnishing('lounge-chair', room, ch_foot, n0, l0)

        n0, l0 = len(adder.nodes), len(adder.lights)
        stx, sty = cfg['side_table']
        adder.cylinder((stx, sty, z + 0.54), 0.24, 0.026, 'bp2-travertine', f, 'furniture', owner=f'{sid}/side-table')
        adder.cylinder((stx, sty, z + 0.27), 0.022, 0.52, 'bp2-brass', f, 'furniture', owner=f'{sid}/side-table')
        adder.cylinder((stx, sty, z + 0.02), 0.16, 0.024, 'bp2-brass', f, 'furniture', owner=f'{sid}/side-table')
        adder.register_furnishing('side-table', room, Point(stx, sty).buffer(0.25, 12), n0, l0)

        # Tall matte-ivory architectural planter with indoor greenery.
        px, py, psp, psc = cfg['planter']
        n0, l0 = len(adder.nodes), len(adder.lights)
        pfoot = build_planter_fn(adder, px, py, z + 0.01, 0.18, 0.42, 'bp2-planter-ivory', psp, psc, floor=f, owner=f'{sid}/planter')
        adder.register_furnishing('planter', room, pfoot, n0, l0)

        # Four warm recessed architectural ceiling downlights (replaces harsh fluorescent tube light!).
        for fx in (0.28, 0.72):
            for fy in (0.28, 0.72):
                lx = x0 + (x1 - x0) * fx
                ly = y0 + (y1 - y0) * fy
                adder.cylinder((lx, ly, ceil_z - 0.004), 0.068, 0.014, 'bp2-charcoal', f, 'fixture', owner=f'{sid}/lights')
                adder.cylinder((lx, ly, ceil_z - 0.010), 0.050, 0.008, 'bp2-warm-light', f, 'fixture', owner=f'{sid}/lights')
                adder.light((lx, ly, ceil_z - 0.18), 16.0, color='#ffe8c2', kind='downlight')

        # Refined teak & brushed-brass ceiling fan.
        fan_x, fan_y = cfg['fan_pos']
        _build_bedroom_fan(adder, fan_x, fan_y, ceil_z, f, owner=f'{sid}/fan')

    return {'upgraded_bedrooms': sorted(bedroom_ids)}
