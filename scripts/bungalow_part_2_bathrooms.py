"""Luxury traditional-modern Indian heritage spa upgrade for all 4 Bungalow Part 2 bathrooms
(g-mbath, g-gbath, f-bath3, f-bath4).

Replaces the toyish generic floorforge primitives (thin floating glass slab, stick showerhead,
ball+torus WC, flat walnut vanity & grey pipe faucet) with robust architectural heritage pieces:
  - Heavy dark-bronze & antique-brass framed tempered-glass shower enclosures seated on honed
    travertine/marble curbs with overhead stabilizing tie-bars, Crittall-style mullion transoms,
    brass pull handles, full-height veined marble shower walls & illuminated stone niches.
  - Royal antique-brass overhead rain showers, concealed thermostatic diverters & handheld wands.
  - Bespoke fluted/panelled solid-teak vanity consoles on turned feet with veined Makrana marble
    countertops, sculpted ceramic vessel basins, curved swan-neck antique-brass pillar faucets,
    arch-crowned brass-framed mirrors, paired warm alabaster sconces, and folded linen towels.
  - Substantial skirted one-piece sculpted porcelain WCs with bevelled heritage cisterns & brass fittings.
  - Honed cream travertine wall wainscoting capped with moulded stone dado rails & brass inlay trim.
"""
from __future__ import annotations

import math

import numpy as np
from shapely.geometry import Point, Polygon

from floorforge.scene_kit import extrude


def _install_bathroom_materials(scene: dict) -> None:
    mats = scene['materials']
    mats.update({
        # Warm honed cream travertine / limestone wall wainscoting replacing clinical grey tilewall
        'tilewall': {
            'color': '#ebe4d6', 'alt': '#d7cebe', 'roughness': 0.34,
            'texture': 'tile', 'kind': 'tile', 'params': [3, 0.006, 0.08, 0.55],
        },
        # Rich honed veined ivory Makrana marble for countertops, shower walls & dado rails
        'bp2-bath-marble': {
            'color': '#efeae0', 'alt': '#d7cec0', 'roughness': 0.26,
            'kind': 'marble', 'clearcoat': 0.24, 'normal': 0.14, 'seed': 711,
        },
        # Deeper warm travertine for non-slip shower tray, curb base & niche backing
        'bp2-bath-travertine': {
            'color': '#cfc3ae', 'alt': '#baad96', 'roughness': 0.44,
            'kind': 'stone', 'texture': 'stone', 'seed': 712,
        },
        # Warm heritage dark bronze for heavy architectural shower framing & hardware
        'bp2-bath-bronze': {
            'color': '#2c2621', 'roughness': 0.34, 'metalness': 0.78,
        },
        # Brushed antique brass for rain showers, swan-neck faucets, mirror frames & inlays
        'bp2-bath-brass': {
            'color': '#c49a52', 'roughness': 0.26, 'metalness': 0.88,
        },
        # Architectural crystal-clear tempered shower glass (uses FloorForge `alpha` for real physical transparency!)
        'bp2-bath-glass': {
            'color': '#cde0df', 'roughness': 0.04, 'alpha': 0.24, 'metallic': 0.14,
            'glassOpacity': 0.22, 'glassReflectivity': 0.65, 'glassEnv': 1.8,
        },
        # Glazed warm ivory sanitary porcelain (WC & sculpted countertop vessel basin)
        'bp2-bath-porcelain': {
            'color': '#f8f5ef', 'roughness': 0.12, 'clearcoat': 0.55,
        },
        # Rich seasoned Burma teak for panelled vanity cabinets & bath stools
        'bp2-bath-teak': {
            'color': '#6e492e', 'alt': '#52341f', 'roughness': 0.46,
            'texture': 'wood', 'kind': 'wood', 'seed': 715,
        },
        # Woven heritage cotton bath linens (ivory & muted terracotta accent)
        'bp2-bath-linen': {'color': '#efe9dd', 'roughness': 0.88},
        'bp2-bath-towel': {'color': '#b87654', 'roughness': 0.86},
        # Warm glowing frosted alabaster glass for sconces & ceiling dome
        'bp2-bath-alabaster': {
            'color': '#fff5e2', 'emissive': '#ffdfb0', 'emissiveIntensity': 0.85, 'roughness': 0.28,
        },
    })


def _strip_legacy_bath_fixtures(scene: dict, bath_specs: list[dict]) -> int:
    """Remove only the toyish legacy fixture nodes inside the 4 bathrooms while keeping doors,
    windows, room walls, ceiling, floor slabs, sand floor tiles, and wall-tile wainscoting intact."""
    keep_roles = {
        'wall', 'wall-panel', 'wall-band', 'wall-tile', 'slab', 'ceiling',
        'skirting', 'finish', 'door', 'joinery', 'sill', 'window-hood',
    }
    removed = 0
    kept = []
    for n in scene['nodes']:
        drop = False
        role = n.get('role')
        owner = n.get('owner') or ''
        if role not in keep_roles and '/tile-' not in n['id']:
            px, py, _ = n['position']
            fl = n.get('floor')
            for sp in bath_specs:
                if fl != sp['floor']:
                    continue
                x0, y0, x1, y1 = sp['bounds']
                # Never touch opening joinery/glass belonging to doors or exterior windows
                if owner.startswith(sp['id'] + '-') or owner == sp['id']:
                    continue
                if (x0 - 0.03) <= px <= (x1 + 0.03) and (y0 - 0.03) <= py <= (y1 + 0.03):
                    drop = True
                    break
        if drop:
            removed += 1
        else:
            kept.append(n)
    scene['nodes'][:] = kept
    return removed


def _build_dado_rail(adder, sp: dict, z: float) -> None:
    """Continuous carved marble dado chair-rail + slim brushed-brass trim capping the 1.55 m wainscot."""
    x0, y0, x1, y1 = sp['bounds']
    fl = sp['floor']
    owner = f"{sp['id']}/dado"
    zh = z + 1.55
    t = 0.024

    def add_seg(ax0, ay0, ax1, ay1):
        if (ax1 - ax0) < 0.08 and (ay1 - ay0) < 0.08:
            return
        adder.rect((ax0, ay0, zh - 0.015, ax1, ay1, zh + 0.038), 'bp2-bath-marble', fl, 'wall-panel', owner=owner)
        adder.rect((ax0, ay0, zh + 0.038, ax1, ay1, zh + 0.050), 'bp2-bath-brass', fl, 'wall-panel', owner=owner)

    # Subtract door/window spans along each wall so dado molding terminates cleanly at casings!
    def split_span(lo, hi, cuts):
        segs = [(lo, hi)]
        for c0, c1 in cuts:
            nxt = []
            for a, b in segs:
                if c1 <= a or c0 >= b:
                    nxt.append((a, b))
                else:
                    if a < c0:
                        nxt.append((a, c0))
                    if c1 < b:
                        nxt.append((c1, b))
            segs = nxt
        return segs

    cuts = sp['dado_cuts']
    for a, b in split_span(x0 + 0.01, x1 - 0.01, cuts.get('south', [])):
        add_seg(a, y0 + 0.004, b, y0 + 0.004 + t)
    for a, b in split_span(x0 + 0.01, x1 - 0.01, cuts.get('north', [])):
        add_seg(a, y1 - 0.004 - t, b, y1 - 0.004)
    for a, b in split_span(y0 + 0.01, y1 - 0.01, cuts.get('west', [])):
        add_seg(x0 + 0.004, a, x0 + 0.004 + t, b)
    for a, b in split_span(y0 + 0.01, y1 - 0.01, cuts.get('east', [])):
        add_seg(x1 - 0.004 - t, a, x1 - 0.004, b)


def _build_luxury_shower(adder, local_frame_cls, sp: dict, z: float) -> None:
    """Build a robust Crittall-inspired bronze & brass framed architectural glass shower enclosure
    seated on a honed travertine-marble curb, with full-height marble wall panels, recessed glowing
    toiletries niche, antique-brass rain shower, concealed thermostatic mixer & handheld wand."""
    fl = sp['floor']
    bid = sp['id']
    sh = sp['shower']
    owner = f'{bid}/shower-enclosure'

    # 1. Recessed honed travertine wet floor tray + slotted brushed-brass linear drain
    tx0, ty0, tx1, ty1 = sh['tray']
    adder.rect((tx0 + 0.015, ty0 + 0.015, z + 0.010, tx1 - 0.015, ty1 - 0.015, z + 0.026),
               'bp2-bath-travertine', fl, 'detail', owner=owner)
    dx0, dy0, dx1, dy1 = sh['drain']
    adder.rect((dx0, dy0, z + 0.026, dx1, dy1, z + 0.031), 'bp2-bath-brass', fl, 'detail', owner=owner)

    # 2. Substantial honed Makrana marble perimeter shower curbs (7.8 cm tall, 9.5 cm wide + chamfered cap!)
    for cx0, cy0, cx1, cy1 in sh['curbs']:
        adder.rect((cx0, cy0, z + 0.010, cx1, cy1, z + 0.072), 'bp2-bath-travertine', fl, 'detail', owner=owner)
        adder.rect((cx0 - 0.006, cy0 - 0.006, z + 0.072, cx1 + 0.006, cy1 + 0.006, z + 0.092),
                   'bp2-bath-marble', fl, 'detail', owner=owner)

    # 3. Robust Bronze & Brass Framed Tempered-Glass Partition Screen (seated squarely on top of marble curb!)
    sc = sh['screen']
    sf = local_frame_cls(adder, sc['origin'], sc['rot'], z=z, floor=fl, owner=owner)
    half_w = sc['width'] * 0.5
    h0 = 0.092   # directly atop marble curb cap
    h1 = 2.18    # architectural full header height
    mid_z = (h0 + h1) * 0.5
    screen_h = h1 - h0
    bar = 0.044  # sturdy 4.4 cm bronze architectural frame section!

    # Main 14 mm low-iron architectural tempered glass pane inside the bronze perimeter frame
    sf.box(0.0, 0.0, mid_z, (sc['width'] - bar * 1.4, 0.014, screen_h - bar * 1.4), 'bp2-bath-glass', role='glass')

    # Heavy perimeter dark-bronze frame: bottom channel, top header rail, two vertical architectural stiles
    sf.box(0.0, 0.0, h0 + bar * 0.45, (sc['width'] + 0.01, 0.046, bar * 0.90), 'bp2-bath-bronze', role='joinery')
    sf.box(0.0, 0.0, h1 - bar * 0.45, (sc['width'] + 0.01, 0.046, bar * 0.90), 'bp2-bath-bronze', role='joinery')
    for su in (-half_w + bar * 0.45, half_w - bar * 0.45):
        sf.box(su, 0.0, mid_z, (bar * 0.90, 0.046, screen_h), 'bp2-bath-bronze', role='joinery')

    # Traditional heritage Crittall-style mullion grid (3 horizontal transoms + central vertical stile + brass fillets!)
    for mz in (h0 + screen_h * 0.26, h0 + screen_h * 0.52, h0 + screen_h * 0.77):
        sf.box(0.0, 0.0, mz, (sc['width'] - bar, 0.032, 0.026), 'bp2-bath-bronze', role='joinery')
        # Slim antique-brass reveal fillet along both faces of each transom
        sf.box(0.0, 0.017, mz, (sc['width'] - bar * 1.6, 0.004, 0.008), 'bp2-bath-brass', role='detail')
        sf.box(0.0, -0.017, mz, (sc['width'] - bar * 1.6, 0.004, 0.008), 'bp2-bath-brass', role='detail')
    sf.box(0.0, 0.0, mid_z, (0.028, 0.032, screen_h - bar), 'bp2-bath-bronze', role='joinery')
    sf.box(0.0, 0.017, mid_z, (0.008, 0.004, screen_h - bar * 1.6), 'bp2-bath-brass', role='detail')
    sf.box(0.0, -0.017, mid_z, (0.008, 0.004, screen_h - bar * 1.6), 'bp2-bath-brass', role='detail')

    # Solid antique-brass architectural vertical pull handle / towel grip on the outer free-edge end of the screen!
    handle_u = sc.get('handle_u', -half_w + 0.14)
    for side_v in (-0.046, 0.046):
        sf.cyl(handle_u, side_v, 1.12, 0.009, 0.42, 'bp2-bath-brass', role='detail')
        for hz in (0.94, 1.30):
            p0 = sf.at(handle_u, 0.0)
            p1 = sf.at(handle_u, side_v)
            adder.beam((p0[0], p0[1], z + hz), (p1[0], p1[1], z + hz), 0.007, 'bp2-bath-brass', fl, 'detail', owner=owner)

    # Heavy cylindrical overhead stabilizing brace bar anchoring top of screen solidly to opposite wall!
    b0, b1 = sh['brace']
    adder.beam((b0[0], b0[1], z + h1 - 0.02), (b1[0], b1[1], z + h1 - 0.02), 0.014,
               'bp2-bath-bronze', fl, 'joinery', owner=owner)
    # Brushed brass mounting flange collars at both ends of the overhead stabilizing bar
    for bx, by in (b0, b1):
        adder.ball((bx, by, z + h1 - 0.02), (0.030, 0.030, 0.030), 'bp2-bath-brass', fl, 'detail', owner=owner)

    # 4. Full-height veined ivory Makrana marble shower accent slabs (window-safe!) + brass top cornice bar
    for mx0, my0, mx1, my1, mz1 in sh['marble_walls']:
        adder.rect((mx0, my0, z + 0.022, mx1, my1, z + mz1), 'bp2-bath-marble', fl, 'wall-panel', owner=owner)
        adder.rect((mx0, my0, z + mz1, mx1, my1, z + mz1 + 0.014), 'bp2-bath-brass', fl, 'wall-panel', owner=owner)

    # 5. Recessed dark-travertine & antique-brass toiletries niche with luxury bottles & subtle warm glow
    nc = sh['niche']
    nf = local_frame_cls(adder, nc['origin'], nc['rot'], z=z, floor=fl, owner=f'{bid}/shower-niche')
    nw, nh = nc.get('width', 0.46), 0.34
    nz = 1.28
    # Outer brass frame & dark stone backbox (mounted neatly on shower wall)
    nf.box(0.0, 0.014, nz, (nw + 0.04, 0.026, nh + 0.04), 'bp2-bath-brass', role='detail')
    nf.box(0.0, 0.018, nz, (nw, 0.024, nh), 'bp2-bath-travertine', role='detail')
    nf.box(0.0, 0.056, nz - nh * 0.5 - 0.010, (nw + 0.04, 0.095, 0.022), 'bp2-bath-marble', role='detail')
    nf.box(0.0, 0.042, nz + nh * 0.5 - 0.012, (nw - 0.04, 0.024, 0.012), 'bp2-bath-alabaster', role='fixture')
    # Three tactile spa soap/oil ceramic bottles sitting cleanly on the marble niche shelf
    for bu, bh, br, bmat in ((-0.14, 0.17, 0.030, 'bp2-pot-celadon'), (0.0, 0.15, 0.028, 'bp2-pot-ivory'), (0.14, 0.13, 0.026, 'bp2-pot-terracotta')):
        nf.cyl(bu, 0.055, nz - nh * 0.5 + bh * 0.5 + 0.002, br, bh, bmat, role='detail')
        nf.cyl(bu, 0.055, nz - nh * 0.5 + bh + 0.016, 0.010, 0.028, 'bp2-bath-brass', role='detail')

    # 6. Royal Antique-Brass Overhead Rain Shower + Concealed Thermostatic Diverter + Handheld Wand
    hd = sh['head']
    hf = local_frame_cls(adder, hd['origin'], hd['rot'], z=z, floor=fl, owner=f'{bid}/shower-hardware')
    # Wall escutcheon rosette + sculpted goose-neck shower arm + wide 28 cm bevelled antique-brass rain head
    hf.cyl(0.0, 0.014, 2.24, 0.042, 0.020, 'bp2-bath-brass', role='detail')
    p_wall = hf.at(0.0, 0.015)
    p_drop = hf.at(0.0, 0.36)
    adder.beam((p_wall[0], p_wall[1], z + 2.24), (p_drop[0], p_drop[1], z + 2.24), 0.014, 'bp2-bath-brass', fl, 'detail', owner=f'{bid}/shower-hardware')
    adder.beam((p_drop[0], p_drop[1], z + 2.24), (p_drop[0], p_drop[1], z + 2.13), 0.014, 'bp2-bath-brass', fl, 'detail', owner=f'{bid}/shower-hardware')
    # Wide bevelled rain showerhead (2-tier brass disc + dark spray face)
    hf.cyl(0.0, 0.36, 2.125, 0.140, 0.016, 'bp2-bath-brass', role='detail')
    hf.cyl(0.0, 0.36, 2.114, 0.128, 0.008, 'bp2-bath-bronze', role='detail')

    # Concealed brass thermostatic mixer backplate + dual knurled knobs + spout
    hf.rbox(0.0, 0.018, 1.12, (0.14, 0.018, 0.24), 'bp2-bath-brass', r=0.012, role='detail')
    for kz in (1.06, 1.18):
        p_k0 = hf.at(0.0, 0.02)
        p_k1 = hf.at(0.0, 0.075)
        adder.beam((p_k0[0], p_k0[1], z + kz), (p_k1[0], p_k1[1], z + kz), 0.022, 'bp2-bath-brass', fl, 'detail', owner=f'{bid}/shower-hardware')
    # Brass bath/foot spout beneath mixer
    p_s0 = hf.at(0.0, 0.015)
    p_s1 = hf.at(0.0, 0.16)
    adder.beam((p_s0[0], p_s0[1], z + 0.86), (p_s1[0], p_s1[1], z + 0.86), 0.013, 'bp2-bath-brass', fl, 'detail', owner=f'{bid}/shower-hardware')

    # Handheld brass shower wand on side wall bracket
    hf.cyl(0.24, 0.032, 1.18, 0.020, 0.045, 'bp2-bath-brass', role='detail')
    hf.cyl(0.24, 0.068, 1.24, 0.014, 0.20, 'bp2-bath-brass', role='detail')
    hf.cyl(0.24, 0.074, 1.35, 0.038, 0.018, 'bp2-bath-brass', role='detail')


def _build_luxury_vanity(adder, local_frame_cls, sp: dict, z: float) -> None:
    """Bespoke panelled solid-teak & veined Makrana marble vanity console, sculpted vessel basin,
    graceful curved swan-neck antique-brass faucet, arch-crowned brass-framed mirror & warm sconces."""
    fl = sp['floor']
    bid = sp['id']
    vn = sp['vanity']
    owner = f'{bid}/luxury-vanity'
    vf = local_frame_cls(adder, vn['origin'], vn['rot'], z=z, floor=fl, owner=owner)
    vw = vn.get('width', 0.98)
    vd = vn.get('depth', 0.48)

    # 1. Four sturdy turned dark-teak legs + lower slatted towel shelf (14 cm off floor)
    leg_u = vw * 0.5 - 0.055
    for lu in (-leg_u, leg_u):
        for lv in (0.065, vd - 0.055):
            vf.cyl(lu, lv, 0.12, 0.026, 0.24, 'bp2-bath-teak', role='furniture')
            vf.cyl(lu, lv, 0.016, 0.029, 0.030, 'bp2-bath-brass', role='detail')  # brass sabots!
    # Lower slatted open shelf + neatly folded heritage cotton bath towels
    vf.box(0.0, vd * 0.5 + 0.01, 0.17, (vw - 0.06, vd - 0.08, 0.024), 'bp2-bath-teak', role='furniture')
    for tu, tz, tmat in ((-0.20, 0.215, 'bp2-bath-linen'), (-0.20, 0.265, 'bp2-bath-towel'),
                         (0.20, 0.215, 'bp2-bath-linen'), (0.20, 0.265, 'bp2-bath-linen')):
        vf.rbox(tu, vd * 0.52, tz, (0.30, 0.28, 0.044), tmat, r=0.016, role='detail')

    # 2. Main panelled Burma-teak cabinet carcass (z = 0.34 .. 0.775)
    vf.rbox(0.0, vd * 0.5 + 0.01, 0.555, (vw - 0.02, vd - 0.02, 0.43), 'bp2-bath-teak', r=0.010, role='furniture')
    # Twin recessed Shaker/heritage cabinet doors with brass inlay frames & ring pulls
    door_w = vw * 0.44
    for su in (-vw * 0.245, vw * 0.245):
        vf.box(su, vd + 0.004, 0.555, (door_w, 0.016, 0.36), 'bp2-bath-teak', role='furniture')
        # Slim brass perimeter border & ring knob
        vf.box(su, vd + 0.013, 0.555, (door_w - 0.06, 0.005, 0.28), 'bp2-bath-brass', role='detail')
        vf.box(su, vd + 0.015, 0.555, (door_w - 0.08, 0.005, 0.26), 'bp2-bath-teak', role='furniture')
        pull_u = su + (0.12 if su < 0 else -0.12)
        vf.cyl(pull_u, vd + 0.026, 0.62, 0.016, 0.022, 'bp2-bath-brass', role='detail')

    # 3. Thick veined ivory Makrana marble countertop (4.8 cm slab with bullnose edge + 14 cm backsplash!)
    vf.rbox(0.0, vd * 0.5 + 0.018, 0.798, (vw + 0.025, vd + 0.035, 0.048), 'bp2-bath-marble', r=0.016, role='furniture')
    vf.box(0.0, 0.018, 0.892, (vw + 0.025, 0.022, 0.142), 'bp2-bath-marble', role='detail')
    vf.box(0.0, 0.022, 0.968, (vw + 0.025, 0.026, 0.010), 'bp2-bath-brass', role='detail')

    # 4. Sculpted smooth lathe-turned ceramic/marble vessel basin
    bx, by = vf.at(0.0, vd * 0.54 + 0.02)
    basin_profile = [
        (0.04, 0.0), (0.175, 0.008), (0.215, 0.045), (0.238, 0.105),
        (0.242, 0.145), (0.232, 0.155), (0.218, 0.152), (0.210, 0.105),
        (0.172, 0.045), (0.04, 0.022), (0.0, 0.022),
    ]
    adder.lathe((bx, by, z + 0.820), basin_profile, 'bp2-bath-porcelain', floor=fl, role='detail', sections=32, owner=owner)
    # Brushed-brass waste drain cap inside basin
    adder.cylinder((bx, by, z + 0.844), 0.028, 0.008, 'bp2-bath-brass', fl, 'detail', owner=owner)

    # 5. Graceful arched swan-neck antique-brass pillar faucet + lever handle
    vf.cyl(0.0, 0.085, 0.835, 0.026, 0.026, 'bp2-bath-brass', role='detail')  # base flange
    f_pts = [
        (0.0, 0.085, 0.84),
        (0.0, 0.085, 1.07),
        (0.0, 0.105, 1.13),
        (0.0, 0.165, 1.155),
        (0.0, 0.215, 1.125),
        (0.0, 0.230, 1.075),
    ]
    for a_pt, b_pt in zip(f_pts, f_pts[1:]):
        pa = vf.at(a_pt[0], a_pt[1])
        pb = vf.at(b_pt[0], b_pt[1])
        adder.beam((pa[0], pa[1], z + a_pt[2]), (pb[0], pb[1], z + b_pt[2]), 0.011,
                   'bp2-bath-brass', fl, 'detail', owner=owner)
    # Side mixer lever handle
    p_l0 = vf.at(0.015, 0.085)
    p_l1 = vf.at(0.095, 0.105)
    adder.beam((p_l0[0], p_l0[1], z + 0.90), (p_l1[0], p_l1[1], z + 0.92), 0.008, 'bp2-bath-brass', fl, 'detail', owner=owner)

    # Tactile countertop spa tray & ceramic soap bottle beside basin
    vf.rbox(0.34, 0.26, 0.830, (0.16, 0.12, 0.014), 'bp2-bath-brass', r=0.005, role='detail')
    vf.cyl(0.32, 0.25, 0.895, 0.028, 0.115, 'bp2-pot-celadon', role='detail')
    vf.cyl(0.32, 0.25, 0.965, 0.009, 0.026, 'bp2-bath-brass', role='detail')
    vf.cyl(-0.35, 0.24, 0.875, 0.036, 0.095, 'bp2-pot-ivory', role='detail')

    # 6. Ornate Arch-Crowned Brass & Dark-Bronze Framed Mirror + Paired Heritage Wall Sconces!
    mw, mh = 0.66, 0.92
    mz_bot = 1.06
    mz_mid = mz_bot + mh * 0.5
    # Backing dark-bronze arch frame + brass beaded border + crisp mirror glass
    arch_r = mw * 0.5
    rect_h = mh - arch_r * 0.55
    pts_outer = [(-arch_r - 0.034, 0.0), (arch_r + 0.034, 0.0), (arch_r + 0.034, rect_h)]
    for i in range(17):
        ang = math.pi * i / 16.0
        pts_outer.append(((arch_r + 0.034) * math.cos(ang), rect_h + (arch_r * 0.58) * math.sin(ang)))
    pts_outer.append((-arch_r - 0.034, rect_h))
    pts_inner = [(-arch_r, 0.032), (arch_r, 0.032), (arch_r, rect_h)]
    for i in range(17):
        ang = math.pi * i / 16.0
        pts_inner.append((arch_r * math.cos(ang), rect_h + (arch_r * 0.52) * math.sin(ang)))
    pts_inner.append((-arch_r, rect_h))

    # Build extruded arch frame & mirror glass cleanly rotated upright against the vanity wall
    m_frame_poly = Polygon(pts_outer).difference(Polygon(pts_inner))
    m_glass_poly = Polygon(pts_inner)
    m_ox, m_oy = vf.at(0.0, 0.026)
    # Extrude in local XY then rotate X by +90 deg so Y becomes world +Z and local Z becomes -v
    rot_m = (math.pi / 2.0, 0.0, vn['rot'])
    adder.node(adder.asset(extrude(m_frame_poly, -0.018, 0.018)), 'bp2-bath-brass',
               (m_ox, m_oy, z + mz_bot), rot=rot_m, floor=fl, role='detail', owner=owner)
    adder.node(adder.asset(extrude(m_glass_poly, -0.008, 0.008)), 'mirror',
               (m_ox, m_oy, z + mz_bot), rot=rot_m, floor=fl, role='mirror', owner=owner)

    # Paired warm heritage frosted-alabaster & brass wall sconces flanking the arched mirror
    for su in (-(arch_r + 0.13), arch_r + 0.13):
        vf.cyl(su, 0.016, 1.54, 0.040, 0.018, 'bp2-bath-brass', role='fixture')
        p0 = vf.at(su, 0.02)
        p1 = vf.at(su, 0.095)
        adder.beam((p0[0], p0[1], z + 1.54), (p1[0], p1[1], z + 1.54), 0.008, 'bp2-bath-brass', fl, 'fixture', owner=owner)
        vf.cyl(su, 0.095, 1.58, 0.026, 0.032, 'bp2-bath-brass', role='fixture')
        vf.cyl(su, 0.095, 1.66, 0.044, 0.145, 'bp2-bath-alabaster', role='fixture')
        lx, ly = vf.at(su, 0.14)
        adder.light((lx, ly, z + 1.66), 8.5, color='#ffe4b8', kind='mirror')


def _build_luxury_wc(adder, local_frame_cls, sp: dict, z: float) -> None:
    """Substantial skirted one-piece heritage porcelain WC with contoured closed lid,
    moulded cornice cistern, brass flush button, wall-mounted brass roll holder & health faucet."""
    fl = sp['floor']
    bid = sp['id']
    wc = sp['wc']
    owner = f'{bid}/luxury-wc'
    wf = local_frame_cls(adder, wc['origin'], wc['rot'], z=z, floor=fl, owner=owner)

    # 1. Solid contoured skirted porcelain base & deep bowl (lathed oval-scaled profile, zero floating ball!)
    bx, by = wf.at(0.0, 0.43)
    bowl_prof = [
        (0.0, 0.0), (0.145, 0.0), (0.155, 0.06), (0.165, 0.18),
        (0.190, 0.32), (0.195, 0.405), (0.175, 0.415), (0.0, 0.415),
    ]
    mesh_bowl = trimesh_revolve(bowl_prof, sections=28)
    adder.node(adder.asset(mesh_bowl, smooth=True), 'bp2-bath-porcelain', (bx, by, z + 0.010),
               scale=(0.94, 1.24, 1.0), rot=(0.0, 0.0, wc['rot']), floor=fl, role='furniture', owner=owner)
    # Contoured rear skirt bridge connecting bowl solidly to the wall cistern (no awkward gap!)
    wf.rbox(0.0, 0.21, 0.21, (0.31, 0.30, 0.40), 'bp2-bath-porcelain', r=0.045, role='furniture')
    # Sculpted rounded-oval porcelain soft-close seat & lid (smooth stadium curve matching bowl, zero square corners!)
    seat_pts = []
    for i in range(25):
        ang = -math.pi * 0.5 + math.pi * i / 24.0
        # Rounded nose at +v, smoothly tapering back to cistern at -v
        seat_pts.append((0.180 * math.cos(ang), 0.115 + 0.145 * math.sin(ang)))
    # Build smooth D-shaped oval ring (front semicircular nose + curved rear toward cistern)
    front_arc = Point(0.0, 0.105).buffer(0.178, quad_segs=20)
    rear_part = Polygon([(-0.172, -0.175), (0.172, -0.175), (0.178, 0.105), (-0.178, 0.105)])
    lid_poly = front_arc.union(rear_part).buffer(0.012, quad_segs=12).buffer(-0.012, quad_segs=12)
    seat_mesh = extrude(lid_poly, 0.0, 0.018)
    lid_mesh = extrude(lid_poly.buffer(-0.006, quad_segs=12), 0.0, 0.016)
    sx, sy = wf.at(0.0, 0.415)
    adder.node(adder.asset(seat_mesh, smooth=True), 'bp2-bath-porcelain', (sx, sy, z + 0.422),
               rot=(0.0, 0.0, wc['rot']), floor=fl, role='detail', owner=owner)
    adder.node(adder.asset(lid_mesh, smooth=True), 'bp2-bath-porcelain', (sx, sy, z + 0.440),
               rot=(0.0, 0.0, wc['rot']), floor=fl, role='detail', owner=owner)
    for hu in (-0.075, 0.075):
        wf.cyl(hu, 0.250, 0.452, 0.010, 0.016, 'bp2-bath-brass', role='detail')

    # 2. Architectural heritage cistern tank with bevelled cornice top lid & dual brushed-brass flush button
    wf.rbox(0.0, 0.115, 0.62, (0.39, 0.195, 0.44), 'bp2-bath-porcelain', r=0.022, role='furniture')
    wf.rbox(0.0, 0.115, 0.848, (0.425, 0.225, 0.036), 'bp2-bath-porcelain', r=0.014, role='detail')
    wf.cyl(0.0, 0.115, 0.872, 0.022, 0.014, 'bp2-bath-brass', role='detail')

    # 3. Wall-mounted brass tissue-roll holder & discreet brass health-faucet wand beside cistern
    side_u = wc.get('acc_u', 0.32)
    wf.cyl(side_u, 0.018, 0.64, 0.024, 0.016, 'bp2-bath-brass', role='detail')
    wf.cyl(side_u + 0.04, 0.075, 0.64, 0.048, 0.11, 'bp2-bath-linen', role='detail')
    wf.cyl(-side_u * 0.88, 0.035, 0.56, 0.018, 0.04, 'bp2-bath-brass', role='detail')
    wf.cyl(-side_u * 0.88, 0.060, 0.63, 0.012, 0.11, 'bp2-bath-brass', role='detail')


def _build_towel_bar_and_ceiling_light(adder, local_frame_cls, sp: dict, z: float) -> None:
    """Brass double towel bar with draped heritage cotton towel + warm alabaster & brass ceiling dome."""
    fl = sp['floor']
    bid = sp['id']
    owner = f'{bid}/accessories'

    # 1. Brass & bronze double towel rail with wall rosettes and draped bath towel
    tb = sp['towel']
    tf = local_frame_cls(adder, tb['origin'], tb['rot'], z=z, floor=fl, owner=owner)
    for su in (-0.30, 0.30):
        tf.cyl(su, 0.014, 1.24, 0.028, 0.016, 'bp2-bath-brass', role='detail')
        p0 = tf.at(su, 0.015)
        p1 = tf.at(su, 0.095)
        adder.beam((p0[0], p0[1], z + 1.24), (p1[0], p1[1], z + 1.24), 0.009, 'bp2-bath-brass', fl, 'detail', owner=owner)
    pa = tf.at(-0.30, 0.092)
    pb = tf.at(0.30, 0.092)
    adder.beam((pa[0], pa[1], z + 1.24), (pb[0], pb[1], z + 1.24), 0.010, 'bp2-bath-brass', fl, 'detail', owner=owner)
    # Draped woven heritage bath towel hanging smoothly over the bar
    tf.rbox(0.0, 0.094, 1.00, (0.38, 0.036, 0.50), 'bp2-bath-towel', r=0.014, role='detail')
    tf.rbox(0.0, 0.098, 0.82, (0.38, 0.040, 0.045), 'bp2-bath-linen', r=0.008, role='detail')

    # 2. Optional carved teak spa stool (placed only in generous dry corners clear of doors!)
    if sp.get('stool'):
        sx, sy = sp['stool']
        adder.cylinder((sx, sy, z + 0.43), 0.165, 0.034, 'bp2-bath-teak', fl, 'furniture', owner=owner)
        for i in range(4):
            ang = i * math.pi / 2.0 + math.pi / 4.0
            adder.cylinder((sx + math.cos(ang) * 0.11, sy + math.sin(ang) * 0.11, z + 0.215),
                           0.018, 0.41, 'bp2-bath-teak', fl, 'furniture', owner=owner)
        adder.cylinder((sx, sy, z + 0.16), 0.105, 0.018, 'bp2-bath-brass', fl, 'detail', owner=owner)

    # 3. Heritage antique-brass & ribbed alabaster-glass ceiling dome fixture
    x0, y0, x1, y1 = sp['bounds']
    cx, cy = (x0 + x1) * 0.5, (y0 + y1) * 0.5
    cz = z + 3.40
    adder.cylinder((cx, cy, cz + 0.02), 0.17, 0.028, 'bp2-bath-brass', fl, 'fixture', owner=owner)
    adder.ball((cx, cy, cz - 0.05), (0.145, 0.145, 0.085), 'bp2-bath-alabaster', fl, 'fixture', owner=owner)
    adder.cylinder((cx, cy, cz - 0.135), 0.018, 0.022, 'bp2-bath-brass', fl, 'fixture', owner=owner)


def trimesh_revolve(profile, sections: int = 28):
    import trimesh
    return trimesh.creation.revolve(np.array(profile, dtype=float), sections=sections)


def upgrade_luxury_bathrooms(scene: dict, building: dict, adder, local_frame_cls) -> dict:
    """Transform all 4 Bungalow Part 2 bathrooms (g-mbath, g-gbath, f-bath3, f-bath4) into
    robust, traditional-modern luxury heritage spa bathrooms."""
    _install_bathroom_materials(scene)
    H = float(scene['floor_height'])

    bath_specs = [
        # 1. Ground Floor Master Bath (g-mbath)
        {
            'id': 'g-mbath', 'floor': 0, 'bounds': (16.41, 4.66, 19.582, 7.46),
            'dado_cuts': {
                'west': [(5.52, 6.54)],
                'east': [(5.50, 6.82)],
                'north': [(18.64, 19.58)],
            },
            'shower': {
                'tray': (18.682, 6.26, 19.582, 7.46),
                'drain': (18.76, 6.38, 18.81, 7.34),
                'curbs': [
                    (18.636, 6.22, 18.730, 7.46),
                    (18.636, 6.22, 19.582, 6.314),
                ],
                'screen': {'origin': (18.682, 6.86), 'rot': math.pi / 2.0, 'width': 1.19, 'handle_u': -0.44},
                'brace': ((18.682, 6.29), (19.575, 6.29)),
                'marble_walls': [
                    (18.70, 7.432, 19.575, 7.458, 2.26),          # Full-height solid North shower back wall
                    (19.555, 6.82, 19.578, 7.458, 2.26),          # Full-height East pilaster north of window
                ],
                'niche': {'origin': (19.552, 7.14), 'rot': math.pi / 2.0, 'width': 0.42},
                'head': {'origin': (19.12, 7.435), 'rot': math.pi},
            },
            'vanity': {'origin': (17.06, 4.665), 'rot': 0.0, 'width': 0.98, 'depth': 0.48},
            'wc': {'origin': (19.16, 4.665), 'rot': 0.0, 'acc_u': -0.32},
            'towel': {'origin': (17.58, 7.455), 'rot': math.pi},
            'stool': (16.72, 7.12),
        },
        # 2. First Floor Bedroom 3 Bath (f-bath3 — mirrors g-mbath on floor 1)
        {
            'id': 'f-bath3', 'floor': 1, 'bounds': (16.41, 4.66, 19.582, 7.46),
            'dado_cuts': {
                'west': [(5.52, 6.54)],
                'east': [(5.50, 6.82)],
                'north': [(18.64, 19.58)],
            },
            'shower': {
                'tray': (18.682, 6.26, 19.582, 7.46),
                'drain': (18.76, 6.38, 18.81, 7.34),
                'curbs': [
                    (18.636, 6.22, 18.730, 7.46),
                    (18.636, 6.22, 19.582, 6.314),
                ],
                'screen': {'origin': (18.682, 6.86), 'rot': math.pi / 2.0, 'width': 1.19, 'handle_u': -0.44},
                'brace': ((18.682, 6.29), (19.575, 6.29)),
                'marble_walls': [
                    (18.70, 7.432, 19.575, 7.458, 2.26),
                    (19.555, 6.82, 19.578, 7.458, 2.26),
                ],
                'niche': {'origin': (19.552, 7.14), 'rot': math.pi / 2.0, 'width': 0.42},
                'head': {'origin': (19.12, 7.435), 'rot': math.pi},
            },
            'vanity': {'origin': (17.06, 4.665), 'rot': 0.0, 'width': 0.98, 'depth': 0.48},
            'wc': {'origin': (19.16, 4.665), 'rot': 0.0, 'acc_u': -0.32},
            'towel': {'origin': (17.58, 7.455), 'rot': math.pi},
            'stool': (16.72, 7.12),
        },
        # 3. Ground Floor Guest Bath (g-gbath)
        {
            'id': 'g-gbath', 'floor': 0, 'bounds': (16.41, 17.75, 19.582, 19.582),
            'dado_cuts': {
                'south': [(17.20, 18.14)],
                'east': [(18.15, 19.18)],
                'north': [(18.34, 19.58)],
            },
            'shower': {
                'tray': (18.382, 18.682, 19.582, 19.582),
                'drain': (18.50, 18.76, 19.46, 18.81),
                'curbs': [
                    (18.34, 18.636, 19.582, 18.730),
                    (18.34, 18.636, 18.434, 19.582),
                ],
                'screen': {'origin': (18.982, 18.682), 'rot': math.pi, 'width': 1.19, 'handle_u': 0.44},
                'brace': ((18.41, 18.682), (18.41, 19.575)),
                'marble_walls': [
                    (18.38, 19.555, 19.575, 19.578, 2.26),        # Full-height solid North shower wall
                    (19.555, 19.18, 19.578, 19.578, 2.26),        # East pilaster north of window
                ],
                'niche': {'origin': (19.31, 19.555), 'rot': math.pi, 'width': 0.40},
                'head': {'origin': (18.74, 19.555), 'rot': math.pi},
            },
            'vanity': {'origin': (16.415, 18.432), 'rot': -math.pi / 2.0, 'width': 0.98, 'depth': 0.48},
            'wc': {'origin': (19.575, 18.25), 'rot': math.pi / 2.0, 'acc_u': -0.30},
            'towel': {'origin': (17.78, 19.575), 'rot': math.pi},
            'stool': None,
        },
        # 4. First Floor Bedroom 4 Bath (f-bath4)
        {
            'id': 'f-bath4', 'floor': 1, 'bounds': (0.23, 12.79, 5.03, 15.09),
            'dado_cuts': {
                'south': [(2.02, 3.04)],
                'west': [(13.54, 14.66)],
                'north': [(4.09, 5.03)],
                'east': [(13.85, 15.09)],
            },
            'shower': {
                'tray': (4.13, 13.89, 5.03, 15.09),
                'drain': (4.21, 14.01, 4.26, 14.97),
                'curbs': [
                    (4.084, 13.844, 4.178, 15.09),
                    (4.084, 13.844, 5.03, 13.938),
                ],
                'screen': {'origin': (4.13, 14.49), 'rot': math.pi / 2.0, 'width': 1.19, 'handle_u': -0.44},
                'brace': ((4.13, 13.92), (5.025, 13.92)),
                'marble_walls': [
                    (5.002, 13.89, 5.028, 15.085, 2.26),          # Full-height solid East shower wall
                    (4.15, 15.062, 5.028, 15.088, 2.26),          # Full-height solid North shower wall
                ],
                'niche': {'origin': (4.58, 15.065), 'rot': math.pi},
                'head': {'origin': (5.01, 14.49), 'rot': math.pi / 2.0},
            },
            'vanity': {'origin': (1.43, 12.795), 'rot': 0.0, 'width': 0.98, 'depth': 0.48},
            'wc': {'origin': (0.235, 14.69), 'rot': -math.pi / 2.0, 'acc_u': 0.30},
            'towel': {'origin': (3.55, 15.085), 'rot': math.pi},
            'stool': (4.62, 13.18),
        },
    ]

    removed = _strip_legacy_bath_fixtures(scene, bath_specs)
    for sp in bath_specs:
        z = sp['floor'] * H
        _build_dado_rail(adder, sp, z)
        _build_luxury_shower(adder, local_frame_cls, sp, z)
        _build_luxury_vanity(adder, local_frame_cls, sp, z)
        _build_luxury_wc(adder, local_frame_cls, sp, z)
        _build_towel_bar_and_ceiling_light(adder, local_frame_cls, sp, z)

    return {'bathrooms_upgraded': len(bath_specs), 'legacy_nodes_replaced': removed}
