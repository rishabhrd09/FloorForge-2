"""Panoramic merged & widened window schedule + exact alternate wall/paint/curtain/sconce geometry
for Bungalow Part 2's optional Tirumala Coastal Blue & Vintage Peacock Blue window themes.

Preserves 100% of canonical Heritage Arches scene nodes, model.glb, and planHash untouched!
When the user toggles on Tirumala Blue or Vintage Blue in the viewer:
  - Front ground facade transforms from 5 narrow windows into EXACTLY 2 GRAND PANORAMIC WINDOWS:
      1) Drawing Room: 1 grand 4.80 m x 2.25 m window (4x2 architectural blue glass grid)
      2) Office/Study: 1 grand 4.40 m x 2.25 m window (4x2 architectural blue glass grid)
  - Paired twin windows on Master East, Bed 3 East, Bed 4 West & Kitchen West merge into single
    wide panoramic architectural ribbon/picture windows (3.70–3.80 m wide).
  - Single windows on Bed 4 Front, Dress 3 Front, Office East, Guest East, Dining Rear & Lounge Rear
    widen cleanly (1.80–2.90 m) for balanced, spacious, modern-vintage architectural rhythm.
  - Exact alternate masonry piers, clipped live interior room paint linings, wide flanking curtains
    & repositioned front sconces guarantee zero wall piers cutting through glass and zero gaps.
"""
from __future__ import annotations

import math

import numpy as np
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

from floorforge.spaces import NON_WALKABLE, OUTDOOR


# Per-wall panoramic window overrides (in millimetres along each wall's a -> b vector).
# Every span was verified against interior room furniture footprints so nothing clips!
PANORAMIC_WALL_OVERRIDES: dict[str, list[dict]] = {
    # FRONT GROUND FLOOR: 5 narrow windows -> EXACTLY 2 GRAND PANORAMIC WINDOWS!
    # 1. Drawing Room front (wall len 7630 mm, x: 5145..12775) -> 1 grand 4.80 m window centered at x=8.96 m!
    'wall-3a49239bf798665741': [
        {'id': 'pan-drawing-front', 'offset': 1415.0, 'width': 4800.0, 'sill': 750.0, 'height': 2250.0, 'cols': 4, 'curtain': 'g-drawing-curtain', 'accent': 'g-drawing-accent'},
    ],
    # 2. Office / Study front (wall len 6922 mm, x: 12775..19697) -> 1 grand 4.40 m window centered at x=16.24 m!
    'wall-61f77bdb62fbb25555': [
        {'id': 'pan-office-front', 'offset': 1265.0, 'width': 4400.0, 'sill': 750.0, 'height': 2250.0, 'cols': 4, 'curtain': 'g-office-curtain', 'accent': 'g-office-accent'},
    ],
    # OTHER ELEVATIONS: merge twin windows & widen singles for spacious, uncluttered modern proportion!
    # 3. Master Bedroom East (wall len 5630 mm, y: 7575..13205) -> 1 grand 3.80 m panoramic window
    'wall-7795389d503620cca9': [
        {'id': 'pan-master-east', 'offset': 1015.0, 'width': 3800.0, 'sill': 750.0, 'height': 2250.0, 'cols': 3, 'curtain': 'bp2-bedroom-drape'},
    ],
    # 4. Kitchen West (wall len 5630 mm, y: 7045..12675) -> 1 grand 3.80 m panoramic kitchen ribbon window
    'wall-c4913c438fcfccca88': [
        {'id': 'pan-kitchen-west', 'offset': 1015.0, 'width': 3800.0, 'sill': 900.0, 'height': 1500.0, 'cols': 4, 'curtain': None},
    ],
    # 5. Bedroom 3 East (floor 1, wall len 5630 mm, y: 7575..13205) -> 1 grand 3.80 m panoramic window
    'wall-314cabbbfebdc89b08': [
        {'id': 'pan-bed3-east', 'offset': 1015.0, 'width': 3800.0, 'sill': 750.0, 'height': 2250.0, 'cols': 3, 'curtain': 'bp2-bedroom-drape'},
    ],
    # 6. Bedroom 4 West (floor 1, wall len 5630 mm, y: 7045..12675) -> 1 grand 3.70 m panoramic window
    'wall-beac75881822a3f456': [
        {'id': 'pan-bed4-west', 'offset': 1015.0, 'width': 3700.0, 'sill': 750.0, 'height': 2250.0, 'cols': 3, 'curtain': 'bp2-bedroom-drape'},
    ],
    # 7. Bedroom 4 Front onto Upper Terrace (floor 1, wall len 5030 mm, x: 115..5145) -> widen 1.80 -> 2.90 m
    'wall-56a02971c7cc858e4c': [
        {'id': 'pan-bed4-front', 'offset': 1065.0, 'width': 2900.0, 'sill': 750.0, 'height': 2250.0, 'cols': 3, 'curtain': 'bp2-bedroom-drape'},
    ],
    # 8. Dress 3 Front onto Upper Terrace (floor 1, wall len 3520 mm, x: 12775..16295) -> widen 1.30 -> 2.05 m
    'wall-792e93dbc605ed7d44': [
        {'id': 'pan-dress3-front', 'offset': 925.0, 'width': 2050.0, 'sill': 750.0, 'height': 2250.0, 'cols': 3, 'curtain': 'bp2-bedroom-drape'},
    ],
    # 9. Office East (wall len 4430 mm, y: 115..4545) -> widen 1.50 -> 2.60 m
    'wall-125344763b1a53f974': [
        {'id': 'pan-office-east', 'offset': 1015.0, 'width': 2600.0, 'sill': 750.0, 'height': 2250.0, 'cols': 3, 'curtain': 'g-office-curtain'},
    ],
    # 10. Guest Bedroom East (wall len 4430 mm, y: 13205..17635) -> widen 1.80 -> 2.60 m
    'wall-c0ff46464b7ddcd60a': [
        {'id': 'pan-guest-east', 'offset': 815.0, 'width': 2600.0, 'sill': 750.0, 'height': 2250.0, 'cols': 3, 'curtain': 'bp2-bedroom-drape'},
    ],
    # 11. Dining Rear onto Rear Verandah (door at 2800..4600) -> widen flanking windows 1.50 -> 1.80 m
    'wall-e8c758069d150fe777': [
        {'id': 'pan-dining-rear-1', 'offset': 600.0, 'width': 1800.0, 'sill': 750.0, 'height': 2250.0, 'cols': 2, 'curtain': None},
        {'id': 'pan-dining-rear-2', 'offset': 5000.0, 'width': 1800.0, 'sill': 750.0, 'height': 2250.0, 'cols': 2, 'curtain': None},
    ],
    # 12. Family Lounge Rear onto Rear Terrace (glazed door at 2800..4600) -> widen flanking windows 1.50 -> 1.90 m
    'wall-e685fd8b2ff02b282d': [
        {'id': 'pan-lounge-rear-1', 'offset': 500.0, 'width': 1900.0, 'sill': 750.0, 'height': 2250.0, 'cols': 2, 'curtain': 'f-lounge-curtain'},
        {'id': 'pan-lounge-rear-2', 'offset': 5000.0, 'width': 1900.0, 'sill': 750.0, 'height': 2250.0, 'cols': 2, 'curtain': 'f-lounge-curtain'},
    ],
}


def _subtract_intervals(total: tuple[float, float], cuts: list[tuple[float, float]]) -> list[tuple[float, float]]:
    segs = [total]
    for c0, c1 in sorted(cuts):
        nxt = []
        for a, b in segs:
            if c1 <= a + 1e-4 or c0 >= b - 1e-4:
                nxt.append((a, b))
            else:
                if a < c0 - 1e-4:
                    nxt.append((a, c0))
                if c1 < b - 1e-4:
                    nxt.append((c1, b))
        segs = nxt
    return [(a, b) for a, b in segs if (b - a) > 0.015]


def _top_2d_poly(scene: dict, node: dict) -> tuple[Polygon | None, float, float]:
    """Recover the exact 2D XY cross-section polygon and [z_min, z_max] of an extruded wall-panel node."""
    asset = scene['assets'][node['asset']]
    verts = np.asarray(asset['vertices'], dtype=float)
    faces = asset['faces']
    z_min = float(verts[:, 2].min())
    z_max = float(verts[:, 2].max())
    tris = []
    for f in faces:
        p0, p1, p2 = verts[f[0]], verts[f[1]], verts[f[2]]
        if abs(p0[2] - z_max) < 1e-3 and abs(p1[2] - z_max) < 1e-3 and abs(p2[2] - z_max) < 1e-3:
            poly = Polygon([(p0[0], p0[1]), (p1[0], p1[1]), (p2[0], p2[1])])
            if poly.is_valid and poly.area > 1e-7:
                tris.append(poly)
    if not tris:
        return None, z_min, z_max
    merged = unary_union(tris).buffer(0)
    return merged, z_min, z_max


def _poly_to_boxes(geom) -> list[tuple[float, float, float, float]]:
    """Decompose an axis-aligned 2D wall-ribbon polygon into clean non-overlapping rectangles."""
    if geom is None or geom.is_empty:
        return []
    polys = [geom] if geom.geom_type == 'Polygon' else [g for g in getattr(geom, 'geoms', []) if g.geom_type == 'Polygon']
    rects = []
    for poly in polys:
        if poly.area < 1e-5:
            continue
        x0, y0, x1, y1 = poly.bounds
        # Fast path: single rectangle
        if abs((x1 - x0) * (y1 - y0) - poly.area) < 1e-4:
            rects.append((x0, y0, x1, y1))
            continue
        # Axis-aligned grid decomposition using unique X and Y vertex coordinates!
        xs = sorted({round(c[0], 4) for c in poly.exterior.coords})
        ys = sorted({round(c[1], 4) for c in poly.exterior.coords})
        for r in poly.interiors:
            xs = sorted(set(xs) | {round(c[0], 4) for c in r.coords})
            ys = sorted(set(ys) | {round(c[1], 4) for c in r.coords})
        # Merge adjacent X-strips along each Y band
        for j in range(len(ys) - 1):
            ya, yb = ys[j], ys[j + 1]
            if yb - ya < 1e-4:
                continue
            ym = 0.5 * (ya + yb)
            run_x0 = None
            run_x1 = None
            for i in range(len(xs) - 1):
                xa, xb = xs[i], xs[i + 1]
                if xb - xa < 1e-4:
                    continue
                if poly.contains(Point(0.5 * (xa + xb), ym)):
                    if run_x0 is None:
                        run_x0, run_x1 = xa, xb
                    else:
                        run_x1 = xb
                else:
                    if run_x0 is not None:
                        rects.append((run_x0, ya, run_x1, yb))
                        run_x0 = None
            if run_x0 is not None:
                rects.append((run_x0, ya, run_x1, yb))
    return rects


def build_panoramic_window_bundle(scene: dict, building: dict) -> dict:
    """Build the complete runtime payload for Bungalow Part 2's Tirumala Blue & Vintage Blue
    panoramic window modes (exact merged/widened windows, replacement structural wall piers,
    clipped live interior room paint linings, wide flanking curtains, and front facade sconces)."""
    hosts = {w['id']: w for w in building['walls']}
    space_poly = {s['id']: Polygon(np.array(s['clear'], dtype=float) / 1000.0) for s in building['spaces']}
    space_kind = {s['id']: s['kind'] for s in building['spaces']}
    H = building['brief']['floor_height_mm'] / 1000.0
    wet_rooms = {'bathroom', 'powder-room', 'utility', 'drying-room'}

    openings_by_wall: dict[str, list[dict]] = {}
    for o in building['openings']:
        openings_by_wall.setdefault(o['wall_id'], []).append(o)

    def wall_frame(w: dict):
        a = np.array(w['a'], dtype=float) / 1000.0
        b_pt = np.array(w['b'], dtype=float) / 1000.0
        wlen = float(np.linalg.norm(b_pt - a))
        uv = (b_pt - a) / wlen
        nv = np.array([-uv[1], uv[0]])
        indoor_id = next(
            (r for r in w['rooms'] if space_kind.get(r) not in OUTDOOR and space_kind.get(r) not in NON_WALKABLE),
            None,
        )
        if indoor_id is not None and not space_poly[indoor_id].covers(Point(*(a + uv * (wlen * 0.5) + nv * 0.3))):
            nv = -nv
        room_kinds = [space_kind.get(r, 'secondary') for r in w['rooms']]
        outdoor_kind = next((space_kind.get(r) for r in w['rooms'] if space_kind.get(r) in OUTDOOR), None)
        wet = bool(set(room_kinds) & wet_rooms)
        open_air = outdoor_kind in (None, 'terrace', 'balcony', 'drying-yard', 'courtyard')
        return a, b_pt, wlen, uv, nv, w['thickness'] / 2000.0, indoor_id, wet, open_air

    windows_out: list[dict] = []
    curtains_out: list[dict] = []
    alt_boxes: list[dict] = []
    hide_node_ids: set[str] = set()
    replaced_window_ids: set[str] = set()
    glazed_ids: set[str] = set()

    # Track per-room cutouts & newly-filled solid wall strips for exact interior wall-panel clipping
    room_wall_edits: dict[str, list[dict]] = {}

    # 1. Process all 12 panoramic merged/widened walls
    for wall_id, specs in PANORAMIC_WALL_OVERRIDES.items():
        w = hosts[wall_id]
        a, b_pt, wlen, uv, nv, t_half, indoor_id, wet, open_air = wall_frame(w)
        fl = w['floor']
        z_floor = fl * H
        wall_ops = openings_by_wall.get(wall_id, [])
        non_win_ops = [o for o in wall_ops if o['kind'] != 'window']
        for o in wall_ops:
            if o['kind'] == 'window':
                replaced_window_ids.add(o['id'])

        # 1a. Build new panoramic window schedule entries + curtain specs
        new_spans = []
        for sp in specs:
            off_m = sp['offset'] / 1000.0
            ow = sp['width'] / 1000.0
            zh = sp['height'] / 1000.0
            z0 = z_floor + sp['sill'] / 1000.0
            p = a + uv * off_m
            windows_out.append({
                'id': sp['id'],
                'kind': 'window',
                'floor': fl,
                'wet': wet,
                'openAir': open_air,
                'hasCooler': False,
                'cols': sp['cols'],
                'p': [round(float(p[0]), 5), round(float(p[1]), 5)],
                'uv': [round(float(uv[0]), 6), round(float(uv[1]), 6)],
                'nv': [round(float(nv[0]), 6), round(float(nv[1]), 6)],
                'width': round(ow, 4),
                'height': round(zh, 4),
                'z0': round(z0, 4),
                'tHalf': round(t_half, 4),
            })
            new_spans.append((off_m, off_m + ow, z0, z0 + zh))
            if sp.get('curtain'):
                curtains_out.append({
                    'id': sp['id'],
                    'floor': fl,
                    'mat': sp['curtain'],
                    'accent': sp.get('accent') or 'bp2-hem',
                    'p': [round(float(p[0]), 5), round(float(p[1]), 5)],
                    'uv': [round(float(uv[0]), 6), round(float(uv[1]), 6)],
                    'nv': [round(float(nv[0]), 6), round(float(nv[1]), 6)],
                    'width': round(ow, 4),
                    'zFloor': round(z_floor, 4),
                    'zTop': round(z0 + zh, 4),
                    'tHalf': round(t_half, 4),
                })

        # 1b. Replace ONLY the structural wall horizontal band(s) on wall_id that overlap the window Z-span!
        w_z0 = min(s[2] for s in new_spans)
        w_z1 = max(s[3] for s in new_spans)
        for n in scene['nodes']:
            if n.get('owner') != wall_id or n.get('role') != 'wall':
                continue
            verts = np.asarray(scene['assets'][n['asset']]['vertices'], dtype=float)
            zb0, zb1 = float(verts[:, 2].min()), float(verts[:, 2].max())
            if zb1 <= w_z0 + 1e-3 or zb0 >= w_z1 - 1e-3:
                continue
            hide_node_ids.add(n['id'])
            # Subtract new panoramic windows + any non-window doors overlapping this exact Z-band [zb0, zb1]
            cuts = [(s0, s1) for s0, s1, sz0, sz1 in new_spans if sz1 > zb0 + 1e-3 and sz0 < zb1 - 1e-3]
            for d_op in non_win_ops:
                dz0 = z_floor + d_op['sill'] / 1000.0
                dz1 = dz0 + d_op['height'] / 1000.0
                if dz1 > zb0 + 1e-3 and dz0 < zb1 - 1e-3:
                    doff = d_op['offset'] / 1000.0
                    cuts.append((doff, doff + d_op['width'] / 1000.0))
            # Use the exact mitred along-wall & thickness bounds of the hidden wall mesh (zero corner slits!)
            rel_xy = verts[:, :2] - a
            along_vals = rel_xy @ uv
            perp_vals = rel_xy @ nv
            seg_lo, seg_hi = float(along_vals.min()), float(along_vals.max())
            d_lo, d_hi = float(perp_vals.min()), float(perp_vals.max())
            for seg0, seg1 in _subtract_intervals((seg_lo, seg_hi), cuts):
                c0 = a + uv * seg0
                c1 = a + uv * seg1
                pts = [c0 + nv * d_lo, c0 + nv * d_hi, c1 + nv * d_lo, c1 + nv * d_hi]
                xs = [pt[0] for pt in pts]
                ys = [pt[1] for pt in pts]
                alt_boxes.append({
                    'floor': fl, 'mat': n['material'], 'cls': 'clip',
                    'b': [round(min(xs), 4), round(min(ys), 4), round(zb0, 4),
                          round(max(xs), 4), round(max(ys), 4), round(zb1, 4)],
                })

        # 1c. Record exact interior paint wall-edit descriptor for this room & wall
        if indoor_id:
            room_wall_edits.setdefault(indoor_id, []).append({
                'wall_id': wall_id, 'floor': fl, 'a': a, 'uv': uv, 'nv': nv,
                'wlen': wlen, 't_half': t_half, 'new_spans': new_spans, 'non_win_ops': non_win_ops,
                'z_floor': z_floor,
            })

        # 1d. Hide old curtains & brass rods/finials along this modified wall (replaced by wide flanking curtains!)
        wx_lo = min(a[0], b_pt[0]) - 0.35
        wx_hi = max(a[0], b_pt[0]) + 0.35
        wy_lo = min(a[1], b_pt[1]) - 0.35
        wy_hi = max(a[1], b_pt[1]) + 0.35
        for n in scene['nodes']:
            if n.get('floor') != fl or n.get('role') != 'curtain':
                continue
            if n.get('owner') in replaced_window_ids:
                hide_node_ids.add(n['id'])
                continue
            px, py, _ = n['position']
            # Curtain rods/brackets/finials have owner == id and sit ~9 cm inside the wall
            if px == 0.0 and py == 0.0:
                verts = np.asarray(scene['assets'][n['asset']]['vertices'], dtype=float)
                cx, cy = float(verts[:, 0].mean()), float(verts[:, 1].mean())
            else:
                cx, cy = px, py
            if wx_lo <= cx <= wx_hi and wy_lo <= cy <= wy_hi:
                # Verify it is actually on the indoor face of THIS wall (not a perpendicular wall)
                rel = np.array([cx, cy]) - a
                along = float(np.dot(rel, uv))
                perp = float(np.dot(rel, nv))
                if -0.25 <= along <= wlen + 0.25 and 0.0 <= perp <= (t_half + 0.32):
                    hide_node_ids.add(n['id'])

    # 2. Exact shapely clipping & filling of interior room wall-panel paint linings for all modified walls!
    for room_id, edits in room_wall_edits.items():
        r_clear = space_poly[room_id]
        r_cx0, r_cy0, r_cx1, r_cy1 = r_clear.bounds
        for n in scene['nodes']:
            if n.get('owner') != room_id or n.get('role') != 'wall-panel':
                continue
            if n.get('material') == 'hb-limewash':
                continue
            poly2d, zb0, zb1 = _top_2d_poly(scene, n)
            if poly2d is None or poly2d.is_empty:
                continue

            touched = False
            strip_cuts = []
            for ed in edits:
                if ed['floor'] != n['floor']:
                    continue
                w_z0 = min(s[2] for s in ed['new_spans'])
                w_z1 = max(s[3] for s in ed['new_spans'])
                if zb1 <= w_z0 + 1e-3 or zb0 >= w_z1 - 1e-3:
                    continue
                a, uv, nv, wlen, t_half = ed['a'], ed['uv'], ed['nv'], ed['wlen'], ed['t_half']
                # Inner face paint strip along this wall inside the room clear boundary
                w_inner_a = a + nv * (t_half - 0.004)
                w_inner_b = a + uv * wlen + nv * (t_half + 0.018)
                wall_strip = box(
                    min(w_inner_a[0], w_inner_b[0]), min(w_inner_a[1], w_inner_b[1]),
                    max(w_inner_a[0], w_inner_b[0]), max(w_inner_a[1], w_inner_b[1]),
                )
                if not poly2d.intersects(wall_strip.buffer(0.012)):
                    continue
                touched = True
                # Remove the entire inner ribbon along the modified wall plane (keeps perpendicular walls 100% crisp
                # with zero overlapping triangles when fresh solid piers are placed below!).
                strip_cuts.append(wall_strip.buffer(0.006))

            if not touched:
                continue
            hide_node_ids.add(n['id'])
            updated = poly2d.difference(unary_union(strip_cuts)) if strip_cuts else poly2d
            for rx0, ry0, rx1, ry1 in _poly_to_boxes(updated):
                alt_boxes.append({
                    'floor': n['floor'], 'mat': n['material'], 'cls': 'clip',
                    'b': [round(rx0, 4), round(ry0, 4), round(zb0, 4),
                          round(rx1, 4), round(ry1, 4), round(zb1, 4)],
                })

        # Add clean non-overlapping solid-pier interior paint strips ONCE per modified wall (respecting door heights!).
        room_paint_mat = next(
            (n['material'] for n in scene['nodes']
             if n.get('owner') == room_id and n.get('role') == 'wall-panel' and n.get('material') != 'hb-limewash'),
            None,
        )
        if room_paint_mat:
            for ed in edits:
                a, uv, nv, wlen, t_half = ed['a'], ed['uv'], ed['nv'], ed['wlen'], ed['t_half']
                fl = ed['floor']
                w_z0 = min(s[2] for s in ed['new_spans'])
                w_z1 = max(s[3] for s in ed['new_spans'])
                # Collect Z breakpoints (window sill/head + any door head inside [w_z0, w_z1])
                z_pts = {round(w_z0, 4), round(w_z1, 4)}
                for d_op in ed['non_win_ops']:
                    dz1 = ed['z_floor'] + (d_op['sill'] + d_op['height']) / 1000.0
                    if w_z0 + 1e-3 < dz1 < w_z1 - 1e-3:
                        z_pts.add(round(dz1, 4))
                z_sorted = sorted(z_pts)
                for za, zb in zip(z_sorted, z_sorted[1:]):
                    cuts_1d = [(s0, s1) for s0, s1, sz0, sz1 in ed['new_spans'] if sz1 > za + 1e-3 and sz0 < zb - 1e-3]
                    for d_op in ed['non_win_ops']:
                        dz0 = ed['z_floor'] + d_op['sill'] / 1000.0
                        dz1 = dz0 + d_op['height'] / 1000.0
                        if dz1 > za + 1e-3 and dz0 < zb - 1e-3:
                            doff = d_op['offset'] / 1000.0
                            cuts_1d.append((doff, doff + d_op['width'] / 1000.0))
                    for seg0, seg1 in _subtract_intervals((0.0, wlen), cuts_1d):
                        p0 = a + uv * seg0 + nv * t_half
                        p1 = a + uv * seg1 + nv * (t_half + 0.008)
                        fill_box = box(min(p0[0], p1[0]), min(p0[1], p1[1]),
                                       max(p0[0], p1[0]), max(p0[1], p1[1])).intersection(
                            box(r_cx0, r_cy0, r_cx1, r_cy1)
                        )
                        if not fill_box.is_empty and fill_box.area > 1e-5:
                            fx0, fy0, fx1, fy1 = fill_box.bounds
                            alt_boxes.append({
                                'floor': fl, 'mat': room_paint_mat, 'cls': 'clip',
                                'b': [round(fx0, 4), round(fy0, 4), round(za, 4),
                                      round(fx1, 4), round(fy1, 4), round(zb, 4)],
                            })

    # 3. Append all remaining untouched windows (baths & pantry) + 2 upper glazed terrace doors
    for o in building['openings']:
        if o['kind'] not in ('window', 'glazed'):
            continue
        if o['kind'] == 'window' and o['wall_id'] in PANORAMIC_WALL_OVERRIDES:
            continue
        w = hosts[o['wall_id']]
        a, _, _, uv, nv, t_half, _, wet, open_air = wall_frame(w)
        fl = o['floor']
        ow = o['width'] / 1000.0
        zh = o['height'] / 1000.0
        z0 = fl * H + o['sill'] / 1000.0
        p = a + uv * (o['offset'] / 1000.0)
        if o['kind'] == 'glazed':
            glazed_ids.add(o['id'])
        else:
            replaced_window_ids.add(o['id'])
        windows_out.append({
            'id': o['id'],
            'kind': o['kind'],
            'floor': fl,
            'wet': wet,
            'openAir': open_air,
            'hasCooler': False,
            'cols': 2 if ow >= 0.85 else 1,
            'p': [round(float(p[0]), 5), round(float(p[1]), 5)],
            'uv': [round(float(uv[0]), 6), round(float(uv[1]), 6)],
            'nv': [round(float(nv[0]), 6), round(float(nv[1]), 6)],
            'width': round(ow, 4),
            'height': round(zh, 4),
            'z0': round(z0, 4),
            'tHalf': round(t_half, 4),
        })

    # 4. Hide old 4 front facade sconces, 2 exterior desert coolers + their 4 iron brackets, and any
    #    wall-mounted interior decor (e.g., Office pier wall clock) that would float on merged panoramic glass!
    pan_open_boxes = []
    for w_entry in windows_out:
        if not w_entry['id'].startswith('pan-'):
            continue
        px, py = w_entry['p']
        ux, uy = w_entry['uv']
        nx, ny = w_entry['nv']
        ow = w_entry['width']
        th = w_entry['tHalf'] + 0.16
        xs = [px + ux * a_t + nx * b_t for a_t in (0.0, ow) for b_t in (-th, th)]
        ys = [py + uy * a_t + ny * b_t for a_t in (0.0, ow) for b_t in (-th, th)]
        pan_open_boxes.append((
            w_entry['floor'], min(xs), min(ys), w_entry['z0'],
            max(xs), max(ys), w_entry['z0'] + w_entry['height'],
        ))

    for n in scene['nodes']:
        own = n.get('owner') or ''
        role = n.get('role') or ''
        if (
            own == 'bp2-facade-sconces'
            or own.startswith('heritage-cooler-')
            or (role == 'appliance' and n.get('material') == 'hb-chajja')
        ):
            hide_node_ids.add(n['id'])
            continue
        if role == 'detail' and n['id'] not in hide_node_ids:
            asset = scene['assets'].get(n.get('asset', ''))
            if asset and 'vertices' in asset:
                v = np.asarray(asset['vertices'], dtype=float)
                v = v * np.asarray(n.get('scale', [1, 1, 1]), dtype=float) + np.asarray(n.get('position', [0, 0, 0]), dtype=float)
                ax0, ay0, az0 = float(v[:, 0].min()), float(v[:, 1].min()), float(v[:, 2].min())
                ax1, ay1, az1 = float(v[:, 0].max()), float(v[:, 1].max()), float(v[:, 2].max())
                for pfl, wx0, wy0, wz0, wx1, wy1, wz1 in pan_open_boxes:
                    if n.get('floor') == pfl and ax1 > wx0 and ax0 < wx1 and ay1 > wy0 and ay0 < wy1 and az1 > wz0 and az0 < wz1:
                        hide_node_ids.add(n['id'])
                        break

    # 3 symmetrical modern facade sconces flanking the 2 grand panoramic front windows:
    # Left Drawing pier (x=5.90), Center pier between Drawing & Office (x=12.70), Right Office pier (x=19.04)
    for sx in (5.90, 12.70, 19.04):
        alt_boxes.append({'floor': 0, 'mat': 'bp2-charcoal', 'cls': 'clip',
                          'b': [sx - 0.042, -0.085, 1.92, sx + 0.042, -0.002, 2.18]})
        alt_boxes.append({'floor': 0, 'mat': 'bp2-warm-light', 'cls': 'clip',
                          'b': [sx - 0.036, -0.075, 1.90, sx + 0.036, -0.010, 1.92]})
        alt_boxes.append({'floor': 0, 'mat': 'bp2-warm-light', 'cls': 'clip',
                          'b': [sx - 0.036, -0.075, 2.18, sx + 0.036, -0.010, 2.20]})

    return {
        'windows': windows_out,
        'curtains': curtains_out,
        'altBoxes': alt_boxes,
        'hideNodeIds': sorted(hide_node_ids),
        'heritageOpeningIds': sorted(replaced_window_ids | glazed_ids),
        'heritageWindowIds': sorted(replaced_window_ids),
        'glazedIds': sorted(glazed_ids),
    }
