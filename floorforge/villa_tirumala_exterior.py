"""Villa Tirumala: Exterior Architecture, Raj Niwas Verandah, Warm Limestone Porch & Coastal Terraces.

Combines Tirumala 12's exact Ground Floor exterior arrival (Lake City whitewash, Raj Niwas
lotus-inlay Verandah with twin velvet lawns, Warm Limestone 4x4 car porch & sloped ramps,
tall 2,550 mm Home ICU East covered glass doors, 4' North red-hex alley & East/West gullies)
with Villa Aurelia's First & Second Floor articulated facades, F1 Covered North Verandah &
East Pavilion Pergola, and F2 West Shaded Coastal Pergola Sun Terrace.
"""
from __future__ import annotations

import json
import math

import numpy as np
import trimesh
from shapely.affinity import scale as shp_scale
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union

from .bp2_verandah_style import (
    _beam_owned,
    _lathe,
    add_bp2_main_double_door,
    add_coffee_table,
    add_jhoola,
    add_lounge_chair,
    add_recessed_downlights,
    add_slatted_soffit,
    add_veranda_bench,
    add_wall_sconce,
)
from .custom_plan import geometry
from .scene_kit import Kit as SceneKit, extrude
from .tirumala_7 import (
    PLINTH_M,
    PORCH_Z,
    _build_sloped_ramp_mesh,
    box_m,
    box_mm,
    local_m,
)
from .tirumala_9 import _add_bp2_column, _add_bp2_louvered_pergola, _add_elevated_jhoola
from .tirumala_12_garden import _FLOWERS as GARDEN_FLOWERS, _cascade
from .porch_frontage_craft import add_vertical_teak_louver_panel
from .tirumala_12_paving import FLAGSTONE, _lotus_tile
from .tirumala_12_shared import BRASS, CANE, CHALK, CREAM, PEACOCK, ROSE, RUG, SAGE, TEAK
from .tirumala_12_verandah import BLUE, IRON, OPAL, _lantern
from .villa_aurelia_exterior import (
    _add_honda_city_facing_north,
    register_villa_aurelia_materials,
    upgrade_all_windows,
)
from .villa_tirumala_plan import (
    CAR_CENTER_FT,
    EAST_GULLY_STEP_NOTCH_FT,
    PORCH_CUT_FT,
    _porch_recess_mm,
)

FT_M = 0.3048


def register_villa_tirumala_materials(scene: dict) -> None:
    register_villa_aurelia_materials(scene)
    # Aesthetic ceramic glaze finishes for small colorful First & Second Floor terrace plant pots
    scene['materials']['vt-pot-cobalt'] = dict(color='#2d6794', roughness=0.28, clearcoat=0.45)
    scene['materials']['vt-pot-ochre'] = dict(color='#d19645', roughness=0.34, clearcoat=0.32)


_VT_GROUND_SW_WINDOWS = {
    'caregiver_west_window',
    'master_bath_high_window',
    'master_bath_west_window_s',
    'master_west_window',
}


def upgrade_villa_tirumala_windows(k: SceneKit, scene: dict, building: dict, H: float) -> int:
    """Upgrade First & Second Floor windows PLUS Villa Tirumala's bespoke Ground SW Master Wing
    windows using Villa Aurelia's full-craft window engine."""
    all_openings = list(building['openings'])
    building['openings'] = [
        o for o in all_openings
        if o['floor'] > 0 or o['id'] in _VT_GROUND_SW_WINDOWS
    ]
    try:
        count = upgrade_all_windows(k, scene, building, H)
    finally:
        building['openings'] = all_openings
    return count


def build_terraces_parapets_and_all_sides_facade(k: SceneKit, b: dict, H: float) -> None:
    """Build Villa Tirumala's terrace pavers, parapets, all-4-sides string courses/shadow drips,
    fluted-teak fins, F1 Covered North Verandah & East Pavilion Pergola, F2 West Shaded Coastal
    Pergola Sun Terrace, L-shaped F2 roof parapet (leaving 112.5 sf sunroof open to sky), and sconces."""
    # 1. Terrace floor pavers
    for sid, z_b, pname in (
        ('u_large_terrace', H, 'u-terrace-pavers'),
        ('s_open_terrace', 2 * H, 's-terrace-pavers'),
        ('s_sunset_balcony', 2 * H, 's-sunset-pavers'),
    ):
        sp = next(s for s in b['spaces'] if s['id'] == sid)
        poly = Polygon(np.array(sp['polygon']) / 1000.0)
        k.poly_mesh(poly, z_b + 0.010, z_b + 0.028, 'bp2-veranda-stone', sp['floor'], 'floor', pname, sid)

    # 2. Whitewashed dwarf parapets + frameless glass guards + warm teak handrails
    for f_idx, z_b, edges_ft in (
        (1, H, [
            ((23.0, 0.0), (47.0, 0.0), 3),
            ((47.0, 0.0), (47.0, 40.0), 3),
            ((43.70, 40.0), (47.0, 40.0), 2),
        ]),
        (2, 2 * H, [
            ((2.0, 2.0), (44.0, 2.0), 3),
            ((44.0, 2.0), (44.0, 40.0), 3),
            ((29.70, 40.0), (44.0, 40.0), 2),
            ((2.0, 2.0), (2.0, 9.00), 2),
        ]),
    ):
        for ei, (pa, pb, cap) in enumerate(edges_ft):
            line = LineString([local_m(*pa), local_m(*pb)])
            k.poly_mesh(line.buffer(0.072, cap_style=cap, join_style=2), z_b, z_b + 0.42,
                        't12-whitewash', f_idx, 'parapet', f'vt-parapet-f{f_idx}-{ei}', f'terrace-{f_idx}')
            k.poly_mesh(line.buffer(0.088, cap_style=cap, join_style=2), z_b + 0.42, z_b + 0.456,
                        't12-coping', f_idx, 'coping', f'vt-coping-f{f_idx}-{ei}', f'terrace-{f_idx}')
            k.poly_mesh(line.buffer(0.010, cap_style=2, join_style=2), z_b + 0.456, z_b + 1.06,
                        't9-clear-glass', f_idx, 'railing', f'vt-glass-f{f_idx}-{ei}', f'terrace-{f_idx}')
            k.poly_mesh(line.buffer(0.028, cap_style=2, join_style=2), z_b + 1.06, z_b + 1.105,
                        TEAK, f_idx, 'railing', f'vt-rail-f{f_idx}-{ei}', f'terrace-{f_idx}')

    # Close the 2'0" architectural return between F1 terrace North railing/col-0 (x=23.0, y=0.0)
    # and the F1 Master Suite NE corner wall (x=23.0, y=2.0) cleanly with a solid full-height return wing wall!
    rw_x0, rw_y0, rw_x1, rw_y1 = box_m(22.80, 0.00, 23.22, 2.06)
    k.rect((rw_x0, rw_y0, H, rw_x1, rw_y1, 2 * H - 0.16), 't12-whitewash', 1, 'wall', 'vt-f1-master-terrace-return', 'terrace-1')
    k.rect((rw_x0 - 0.015, rw_y0 - 0.015, H + 0.025, rw_x1 + 0.015, rw_y1 + 0.015, H + 0.12), 't12-coping', 1, 'trim', 'vt-f1-master-return-base', 'terrace-1')
    k.obstacle(box(rw_x0, rw_y0, rw_x1, rw_y1), 1, 'vt-f1-master-terrace-return')

    # F2 West Shaded Coastal Pergola Terrace solid whitewashed coastal parapet walls
    for ei, (pa, pb, cap) in enumerate((
        ((2.0, 9.0), (2.0, 40.0), 3),
        ((2.0, 40.0), (16.80, 40.0), 2),
    )):
        line = LineString([local_m(*pa), local_m(*pb)])
        k.poly_mesh(line.buffer(0.076, cap_style=cap, join_style=2), 2 * H, 2 * H + 1.02,
                    't12-whitewash', 2, 'parapet', f'vt-coastal-parapet-f2-{ei}', 's_sunset_balcony')
        k.poly_mesh(line.buffer(0.092, cap_style=cap, join_style=2), 2 * H + 1.02, 2 * H + 1.065,
                    't12-coping', 2, 'coping', f'vt-coastal-coping-f2-{ei}', 's_sunset_balcony')

    # Parapet pilasters
    for f_idx, z_b, pts_ft in (
        (1, H, [(23.0, 0.0), (39.0, 0.0), (47.0, 0.0), (47.0, 13.0), (47.0, 26.5), (47.0, 40.0)]),
        (2, 2 * H, [(2.0, 2.0), (18.0, 2.0), (33.0, 2.0), (44.0, 2.0), (44.0, 20.0), (44.0, 40.0)]),
    ):
        for pi_c, (px_ft, py_ft) in enumerate(pts_ft):
            px_m, py_m = local_m(px_ft, py_ft)
            k.rect((px_m - 0.105, py_m - 0.105, z_b, px_m + 0.105, py_m + 0.105, z_b + 0.46),
                   't12-whitewash', f_idx, 'parapet', f'vt-pilaster-f{f_idx}-{pi_c}', f'terrace-{f_idx}')
            k.rect((px_m - 0.118, py_m - 0.118, z_b + 0.46, px_m + 0.118, py_m + 0.118, z_b + 0.50),
                   't12-coping', f_idx, 'coping', owner=f'terrace-{f_idx}')

    # 3. ALL-FOUR-SIDES Slab Fascias, Honed Limestone Cornice Bands & Matte-Charcoal Shadow Drips
    for f_idx, z_sl, runs in (
        (1, H, [
            ('north', (0.0, 2.0), (23.0, 2.0)),
            ('north', (23.0, 0.0), (47.0, 0.0)),
            ('east', (47.0, 0.0), (47.0, 40.0)),
            ('south', (0.0, 40.0), (47.0, 40.0)),
            ('west', (0.0, 2.0), (0.0, 40.0)),
        ]),
        (2, 2 * H, [
            ('north', (2.0, 2.0), (44.0, 2.0)),
            ('east', (44.0, 2.0), (44.0, 40.0)),
            ('south', (2.0, 40.0), (44.0, 40.0)),
            ('west', (2.0, 2.0), (2.0, 40.0)),
        ]),
    ):
        for ei, (side, pa, pb) in enumerate(runs):
            ax, ay = local_m(*pa)
            bx, by = local_m(*pb)
            xlo, xhi = min(ax, bx), max(ax, bx)
            ylo, yhi = min(ay, by), max(ay, by)
            if side == 'north':
                bp = box(xlo - 0.048, ylo - 0.088, xhi + 0.092, yhi + 0.088)
                dp = box(xlo + 0.062, ylo - 0.102, xhi + 0.104, yhi + 0.102)
            elif side == 'south':
                bp = box(xlo - 0.092, ylo - 0.088, xhi + 0.060, yhi + 0.088)
                dp = box(xlo - 0.104, ylo - 0.102, xhi - 0.062, yhi + 0.102)
            elif side == 'east':
                bp = box(xlo - 0.088, ylo - 0.092, xhi + 0.088, yhi + 0.048)
                dp = box(xlo - 0.102, ylo - 0.104, xhi + 0.102, yhi - 0.062)
            else:
                bp = box(xlo - 0.088, ylo - 0.048, xhi + 0.088, yhi + 0.092)
                dp = box(xlo - 0.102, ylo + 0.062, xhi + 0.102, yhi + 0.104)
            bp_top = (z_sl + 0.004) if side == 'south' else (z_sl - 0.03)
            k.poly_mesh(bp, z_sl - 0.19, bp_top, 't12-whitewash', f_idx, 'band', f'vt-fascia-f{f_idx}-{ei}', 'vt/facade-bands')
            k.poly_mesh(dp, z_sl - 0.03, z_sl + 0.012, IRON, f_idx, 'band', f'vt-drip-f{f_idx}-{ei}', 'vt/facade-bands')
            k.poly_mesh(dp, z_sl - 0.22, z_sl - 0.19, 't12-limestone', f_idx, 'band', owner='vt/facade-bands')

    # Top roof slab parapet & coping over Floor 2 enclosed rooms ONLY (leaves ALL 112.5 sf of F2 sunroof open to sky!)
    z_top = 3.0 * H
    top_roof_poly = shp_scale(
        unary_union([
            box_mm(11.5, 9.0, 36.0, 24.0),
            box_mm(11.5, 24.0, 20.5, 33.0),
            box_mm(17.0, 33.0, 20.5, 40.0),
            box_mm(20.5, 36.5, 29.5, 40.0),
        ]),
        xfact=0.001, yfact=0.001, origin=(0, 0),
    )
    ring = top_roof_poly.buffer(0.085, join_style=2).difference(top_roof_poly.buffer(-0.075, join_style=2))
    k.poly_mesh(ring, z_top, z_top + 0.42, 't12-whitewash', 2, 'parapet', 'vt-roof-parapet', 'vt/roof')
    k.poly_mesh(top_roof_poly.buffer(0.115, join_style=2).difference(top_roof_poly.buffer(-0.090, join_style=2)),
                z_top + 0.42, z_top + 0.47, 't12-coping', 2, 'coping', 'vt-roof-coping', 'vt/roof')
    k.poly_mesh(top_roof_poly.buffer(0.125, join_style=2).difference(top_roof_poly.buffer(-0.095, join_style=2)),
                z_top - 0.03, z_top + 0.01, IRON, 2, 'band', 'vt-roof-drip', 'vt/roof')

    # 4. Fluted-Teak Architectural Louver Accent Fins on WEST & SOUTH Elevations (straight x=0.0 West plane!)
    for f_idx, x_wall_ft, y_ft_spans in (
        (0, 0.0, [(29.0, 31.0)]),
        (1, 0.0, [(13.1, 15.1), (28.7, 30.7)]),
    ):
        west_y_outer = (50.0 - x_wall_ft) * FT_M + 0.064
        zb = f_idx * H + 0.40
        zt = (f_idx + 1) * H - 0.25
        for span_i, (ya, yb) in enumerate(y_ft_spans):
            x_a = (40.0 - yb) * FT_M
            x_b = (40.0 - ya) * FT_M
            n_fins = max(4, int(round((x_b - x_a) / 0.13)))
            fin_d = 0.032 if f_idx == 0 else 0.068
            for fi in range(n_fins):
                fx = x_a + (fi + 0.5) * (x_b - x_a) / n_fins
                k.rect((fx - 0.018, west_y_outer, zb, fx + 0.018, west_y_outer + fin_d, zt),
                       TEAK, f_idx, 'fin', f'vt-west-fin-f{f_idx}-{span_i}-{fi}', 'vt/west-facade')

    south_x_outer = (40.0 - 40.0) * FT_M - 0.064
    for f_idx, x_ft_spans in (
        (1, [(14.2, 16.5), (31.2, 33.4)]),
        (2, [(19.0, 21.0), (25.8, 27.8)]),
    ):
        zb = f_idx * H + 0.40
        zt = (f_idx + 1) * H - 0.25
        for span_i, (xa, xb) in enumerate(x_ft_spans):
            y_a = (50.0 - xb) * FT_M
            y_b = (50.0 - xa) * FT_M
            n_fins = max(4, int(round((y_b - y_a) / 0.13)))
            fin_d = 0.032 if f_idx == 0 else 0.068
            for fi in range(n_fins):
                fy = y_a + (fi + 0.5) * (y_b - y_a) / n_fins
                k.rect((south_x_outer - fin_d, fy - 0.018, zb, south_x_outer, fy + 0.018, zt),
                       TEAK, f_idx, 'fin', f'vt-south-fin-f{f_idx}-{span_i}-{fi}', 'vt/south-facade')

    # 4b. Vertical Fluted-Teak Louver Accent Panels on North & East F1 Frontage
    add_vertical_teak_louver_panel(k, 'y', 2.0, 10.60, 12.40, 1.0, H + 0.45, 2.0 * H - 0.28, 1, 'vt-frontage/f1-north-fin', panel_depth=0.036)
    add_vertical_teak_louver_panel(k, 'x', 36.0, 19.75, 20.55, -1.0, H + 0.45, 2.0 * H - 0.28, 1, 'vt-frontage/f1-east-fin', panel_depth=0.042)

    # 5. First-Floor Open Botanical North Verandah Colonnade (x=23.0..38.8', y=0.0..9.0', ZERO hanging swing!)
    uf0, ufy0, uf1, ufy1 = box_m(23.20, 0.22, 38.80, 8.80)
    add_slatted_soffit(k, uf0, ufy0, uf1, ufy1, 2 * H - 0.18, slat_run_axis='y', floor=1, owner='u_large_terrace/soffit')
    add_recessed_downlights(k, [(local_m(cx, 4.5)[0], local_m(cx, 4.5)[1]) for cx in (25.6, 29.8, 34.0, 37.2)],
                            2 * H - 0.215, floor=1, power=14.0, owner='u_large_terrace')
    f1_col_xs = (23.3, 28.4, 33.5, 38.7)
    for ci, cx_ft in enumerate(f1_col_xs):
        cx_m, cy_m = local_m(cx_ft, 0.35)
        _add_bp2_column(k, cx_m, cy_m, H, 2 * H - 0.18, 1, f'u_large_terrace/col-{ci}', width=0.28)
        _lantern(k, cx_m + 0.16, cy_m, H + 2.09, 1, f'u_large_terrace/col-{ci}/lantern')
    for ca, cb in zip(f1_col_xs, f1_col_xs[1:]):
        xm = local_m(ca, 0.35)[0]
        y_hi = local_m(ca, 0.35)[1] - 0.16
        y_lo = local_m(cb, 0.35)[1] + 0.16
        k.rect((xm - 0.027, y_lo, H + 2.61, xm + 0.027, y_hi, H + 2.85), CANE, 1, 'blind', owner='u_large_terrace/chik')
        _beam_owned(k, (xm, y_lo, H + 2.61), (xm, y_hi, H + 2.61), 0.052, TEAK, 1, 'blind', 'u_large_terrace/chik')

    # 6. First-Floor Airy Open Terrace Lounge (ONLY 2 chairs + sleek round table under compact East pergola!)
    #    Compact louvered pergola (x=39.8..46.4', y=9.2..17.6') leaves 3'4" open sky before expanded Meditation Sanctuary!
    p1x0, p1y0, p1x1, p1y1 = box_m(39.8, 9.2, 46.4, 17.6)
    _add_bp2_louvered_pergola(k, p1x0, p1y0, p1x1, p1y1, H + 0.028, 2.72, 1, 'u_large_terrace/east-pavilion', louver_axis='x')
    for ci, (lx_ft, ly_ft, yaw) in enumerate(((43.0, 11.1, math.pi), (43.0, 15.7, 0.0))):
        add_lounge_chair(k, local_m(lx_ft, ly_ft), yaw, floor=1, owner=f'u_large_terrace/pav-chair-{ci}', z_offset=H + 0.028)
    add_coffee_table(k, local_m(43.0, 13.4), radius=0.30, floor=1, owner='u_large_terrace/pav-table', z_offset=H + 0.028)

    # 6b. Restrained Minimal Short Plantation on First-Floor Open Terrace (ZERO outer railing flower boxes,
    #     ZERO tall blocking palms next to Master Suite door — clean, short, low-profile greenery only!)
    z1_top = H + 0.028
    f1_seed = 2360

    def _f1_grow(ident: str, x_ft: float, y_ft: float, z: float, species: str, scale: float, colour: str | None = None):
        nonlocal f1_seed
        px_m, py_m = local_m(x_ft, y_ft)
        rec = dict(id='vt_f1_ter_' + ident, species=species, floor=1, scale=scale, seed=f1_seed,
                   position=[round(px_m, 4), round(py_m, 4), round(z, 4)])
        if colour:
            rec['options'] = {'color': colour}
        k.vegetation.append(rec)
        f1_seed += 1

    # i) Compact Low Honed-Limestone NE Corner Planter Bed (x=43.2..46.2', y=1.0..4.2', 300 mm low height, short plants!)
    ne_bed = unary_union([box(*box_m(43.2, 1.0, 46.2, 2.2)), box(*box_m(44.9, 2.2, 46.2, 4.2))])
    k.poly_mesh(ne_bed, z1_top, z1_top + 0.28, 't12-limestone', 1, 'landscape', 'u_large_terrace/ne-bed-body', 'u_large_terrace/planter-ne')
    k.poly_mesh(ne_bed.buffer(0.020, join_style=2), z1_top + 0.28, z1_top + 0.315, 't12-coping', 1, 'landscape', 'u_large_terrace/ne-bed-lip', 'u_large_terrace/planter-ne')
    k.poly_mesh(ne_bed.buffer(-0.045, join_style=2), z1_top + 0.28, z1_top + 0.302, 'va-lawn-soil', 1, 'landscape', owner='u_large_terrace/planter-ne')
    k.obstacle(ne_bed.buffer(0.035, join_style=2), 1, 'u_large_terrace/ne-bed')
    _f1_grow('ne_short_croton', 45.50, 1.60, z1_top + 0.295, 'croton', 0.36)
    _f1_grow('ne_short_amaryllis', 43.95, 1.60, z1_top + 0.295, 'amaryllis', 0.34, 'pink')
    _f1_grow('ne_short_rose', 45.55, 2.85, z1_top + 0.295, 'rose_bush', 0.34, 'white')
    _f1_grow('ne_short_grass', 45.55, 3.70, z1_top + 0.295, 'grass_ornamental', 0.28)

    # ii) Small Aesthetic Colorful Glazed Ceramic Pots across F1 North Verandah & East Promenade (not too many, all short!)
    urn_prof = [(0, 0), (0.13, 0), (0.13, 0.028), (0.115, 0.048), (0.17, 0.13),
                (0.195, 0.228), (0.18, 0.30), (0.144, 0.355), (0.162, 0.41), (0.134, 0.41), (0, 0.365)]
    urn_asset = k.asset(trimesh.creation.revolve(urn_prof, sections=24), 'vt_f1_terrace_urn', smooth=True)
    for ui, (ux_ft, uy_ft, sp, sc, col, pot_mat, p_sc) in enumerate((
        (25.85, 1.45, 'rose_bush', 0.34, 'pink', 't12_garden_celadon', 0.72),
        (30.95, 1.45, 'croton', 0.36, None, 't12_garden_clay', 0.72),
        (36.10, 1.45, 'amaryllis', 0.34, 'pink', 'vt-pot-cobalt', 0.72),
        (45.40, 19.60, 'monstera', 0.34, None, 't12_garden_clay', 0.78),
        (45.40, 38.40, 'rose_bush', 0.34, 'white', 'vt-pot-ochre', 0.76),
    )):
        ux_m, uy_m = local_m(ux_ft, uy_ft)
        k.node(urn_asset, pot_mat, (ux_m, uy_m, z1_top), (p_sc, p_sc, p_sc), floor=1, role='landscape', owner=f'u_large_terrace/urn-{ui}')
        k.node(k.cyl, 'va-lawn-soil', (ux_m, uy_m, z1_top + 0.365 * p_sc), (0.125 * p_sc, 0.125 * p_sc, 0.014), floor=1, role='landscape', owner=f'u_large_terrace/urn-{ui}')
        k.obstacle(box(ux_m - 0.17, uy_m - 0.17, ux_m + 0.17, uy_m + 0.17), 1, f'u_large_terrace/urn-{ui}')
        _f1_grow(f'urn_{ui}_{sp}', ux_ft, uy_ft, z1_top + 0.37 * p_sc, sp, sc, col)

    # 7. Second-Floor WEST SHADED COASTAL PERGOLA SUN TERRACE (exact Villa Aurelia Coastal terrace!)
    z2 = 2 * H
    pz_top = z2 + 2.78
    wp_x0, wp_y0, wp_x1, wp_y1 = box_m(2.35, 9.8, 11.35, 32.0)
    for ci, cy_ft in enumerate((10.0, 17.2, 24.4, 31.8)):
        cx_m, cy_m = local_m(2.45, cy_ft)
        k.rect((cx_m - 0.11, cy_m - 0.11, z2 + 0.028, cx_m + 0.11, cy_m + 0.11, pz_top),
               't12-whitewash', 2, 'pergola', f's_sunset_balcony/pergola-col-{ci}', 's_sunset_balcony/pergola')
    k.rect((wp_x0 - 0.12, wp_y1 - 0.12, pz_top - 0.18, wp_x1 + 0.12, wp_y1 + 0.12, pz_top),
           't12-whitewash', 2, 'pergola', 's_sunset_balcony/pergola-beam-w', 's_sunset_balcony/pergola')
    k.rect((wp_x0 - 0.12, wp_y0 - 0.04, pz_top - 0.16, wp_x1 + 0.12, wp_y0 + 0.08, pz_top),
           't12-whitewash', 2, 'pergola', 's_sunset_balcony/pergola-beam-e', 's_sunset_balcony/pergola')
    for ri in range(28):
        rx = wp_x0 + 0.08 + ri * (wp_x1 - wp_x0 - 0.16) / 27.0
        k.rect((rx - 0.026, wp_y0, pz_top - 0.04, rx + 0.026, wp_y1 + 0.06, pz_top + 0.095),
               TEAK, 2, 'pergola', f's_sunset_balcony/rafter-{ri}', 's_sunset_balcony/pergola')
    for ly_ft in (15.5, 28.0):
        lx_m, ly_m = local_m(6.8, ly_ft)
        _lantern(k, lx_m, ly_m, pz_top - 0.48, 2, 's_sunset_balcony/lantern', pendant=True)

    for gi, (gy_c, chair_a, chair_b) in enumerate((
        (15.6, (6.7, 13.2, math.pi / 2), (6.7, 18.0, -math.pi / 2)),
        (28.2, (6.7, 25.75, math.pi / 2), (6.7, 30.65, -math.pi / 2)),
    )):
        rg0, rgy0, rg1, rgy1 = box_m(4.2, gy_c - 3.0, 9.2, gy_c + 3.0)
        k.rect((rg0, rgy0, z2 + 0.028, rg1, rgy1, z2 + 0.036), 'va-rug-border', 2, 'rug', f's_sunset_balcony/rug-b-{gi}', 's_sunset_balcony')
        k.rect((rg0 + 0.08, rgy0 + 0.08, z2 + 0.030, rg1 - 0.08, rgy1 - 0.08, z2 + 0.038), RUG, 2, 'rug', f's_sunset_balcony/rug-{gi}', 's_sunset_balcony')
        add_lounge_chair(k, local_m(chair_a[0], chair_a[1]), chair_a[2], floor=2, owner=f's_sunset_balcony/chair-{gi}-a', z_offset=z2 + 0.038)
        add_lounge_chair(k, local_m(chair_b[0], chair_b[1]), chair_b[2], floor=2, owner=f's_sunset_balcony/chair-{gi}-b', z_offset=z2 + 0.038)
        add_coffee_table(k, local_m(6.7, gy_c), radius=0.36, floor=2, owner=f's_sunset_balcony/table-{gi}', z_offset=z2 + 0.038)

    # Second-Floor East Hero Rooftop Terrace sun bench & minimal chairs
    add_veranda_bench(k, local_m(41.8, 16.5), 0.0, width=1.80, depth=0.50, floor=2, owner='s_open_terrace/sun-bench', z_offset=z2 + 0.028)
    for ci, (lx_ft, ly_ft, yaw) in enumerate(((39.2, 26.5, math.pi / 2), (39.2, 31.2, -math.pi / 2))):
        add_lounge_chair(k, local_m(lx_ft, ly_ft), yaw, floor=2, owner=f's_open_terrace/east-chair-{ci}', z_offset=z2 + 0.028)
    add_coffee_table(k, local_m(39.2, 28.8), radius=0.34, floor=2, owner='s_open_terrace/east-table', z_offset=z2 + 0.028)

    # 7b. Small Aesthetic Colorful Glazed Ceramic Plant Pots on Second-Floor Open Terrace (5 neat accents, zero clutter!)
    z2_top = z2 + 0.028
    f2_seed = 2560
    for ui, (ux_ft, uy_ft, sp, sc, col, pot_mat, p_sc) in enumerate((
        (11.5, 3.25, 'rose_bush', 0.36, 'pink', 't12_garden_clay', 0.76),
        (22.5, 3.25, 'croton', 0.38, None, 't12_garden_celadon', 0.76),
        (33.5, 3.25, 'rose_bush', 0.36, 'white', 'vt-pot-cobalt', 0.76),
        (42.5, 3.40, 'amaryllis', 0.38, 'pink', 'vt-pot-ochre', 0.78),
        (42.6, 22.0, 'monstera', 0.36, None, 't12_garden_celadon', 0.76),
    )):
        ux_m, uy_m = local_m(ux_ft, uy_ft)
        k.node(urn_asset, pot_mat, (ux_m, uy_m, z2_top), (p_sc, p_sc, p_sc), floor=2, role='landscape', owner=f's_open_terrace/pot-{ui}')
        k.node(k.cyl, 'va-lawn-soil', (ux_m, uy_m, z2_top + 0.365 * p_sc), (0.125 * p_sc, 0.125 * p_sc, 0.014), floor=2, role='landscape', owner=f's_open_terrace/pot-{ui}')
        k.obstacle(box(ux_m - 0.18, uy_m - 0.18, ux_m + 0.18, uy_m + 0.18), 2, f's_open_terrace/pot-{ui}')
        rec = dict(id=f'vt_f2_ter_pot_{ui}_{sp}', species=sp, floor=2, scale=sc, seed=f2_seed,
                   position=[round(ux_m, 4), round(uy_m, 4), round(z2_top + 0.37 * p_sc, 4)])
        if col:
            rec['options'] = {'color': col}
        k.vegetation.append(rec)
        f2_seed += 1

    # 8. Warm Matte-Bronze Architectural Up/Down Wall Sconces on Floors 0 (West SW), 1 & 2 (ZERO overlap!)
    sconce_list = [
        # West facade (+Y outward)
        (0, (0.0, 23.10), (0.0, 1.0)), (0, (0.0, 39.25), (0.0, 1.0)),
        (1, (0.0, 3.30), (0.0, 1.0)), (1, (0.0, 19.70), (0.0, 1.0)), (1, (0.0, 24.20), (0.0, 1.0)), (1, (0.0, 39.25), (0.0, 1.0)),
        (2, (11.5, 9.6), (0.0, 1.0)), (2, (11.5, 23.6), (0.0, 1.0)), (2, (11.5, 32.4), (0.0, 1.0)),
        # South rear facade (-X outward — clean solid stair wall!)
        (1, (1.8, 40.0), (-1.0, 0.0)), (1, (24.8, 40.0), (-1.0, 0.0)), (1, (42.4, 40.0), (-1.0, 0.0)),
        (2, (23.4, 40.0), (-1.0, 0.0)),
        # East facade (-Y outward — clear of sf_stair_east_window at x=29.5 & widened ff_study_east_slider at y=24.0..35.5!)
        (1, (36.0, 9.9), (0.0, -1.0)), (1, (43.5, 22.4), (0.0, -1.0)), (1, (43.5, 38.2), (0.0, -1.0)),
        (2, (36.0, 10.4), (0.0, -1.0)), (2, (36.0, 15.2), (0.0, -1.0)),
        # North facade (+X outward)
        (1, (0.75, 2.0), (1.0, 0.0)), (1, (8.5, 2.0), (1.0, 0.0)), (1, (14.5, 2.0), (1.0, 0.0)), (1, (22.25, 2.0), (1.0, 0.0)),
        (1, (24.5, 9.0), (1.0, 0.0)), (1, (34.8, 9.0), (1.0, 0.0)),
        (2, (12.2, 9.0), (1.0, 0.0)), (2, (22.8, 9.0), (1.0, 0.0)), (2, (34.8, 9.0), (1.0, 0.0)),
    ]
    for si, (f_idx, pt_ft, nrm) in enumerate(sconce_list):
        px, py = local_m(*pt_ft)
        add_wall_sconce(k, px + nrm[0] * 0.066, py + nrm[1] * 0.066, f_idx * H + 2.05, nrm[0], nrm[1], floor=f_idx, power=8.5, owner=f'vt/sconce-{si}')


def _add_name_plaque(k: SceneKit) -> None:
    """Ceramic blue-and-brass Villa Tirumala plaque inset on the NE pedestrian gate pier."""
    x, y, z = local_m(50.0, 5.20)[0], -0.022, 1.00
    owner = 'vt-east-gate-pier/plaque'
    k.rb((x, y - 0.011, z), (0.34, 0.022, 0.22), BRASS, role='detail', owner=owner)
    k.rb((x, y - 0.024, z), (0.32, 0.009, 0.20), BLUE, role='detail', owner=owner)
    # Stylized 'VT' monogram in porcelain chalk
    for stroke in (
        [(-0.10, 0.055), (-0.055, -0.055), (-0.01, 0.055)],
        [(0.02, 0.055), (0.11, 0.055)],
        [(0.065, 0.055), (0.065, -0.055)],
    ):
        mesh = extrude(LineString(stroke).buffer(0.007, quad_segs=4), 0, 0.006)
        k.node(k.asset(mesh), CHALK, (x, y - 0.028, z), rot=(math.pi / 2, 0, 0), floor=0, owner=owner)


def build_site_porch_verandah_and_gullies(k: SceneKit, scene: dict, building: dict, H: float) -> None:
    """Build 600 mm plinth, NE Warm Limestone Car Porch & both outside vehicle slopes,
    Raj Niwas Verandah (Makrana marble + lotus tiles + twin velvet lawns + jhoola),
    red-hex North/East/West gullies, slatted compound walls & gates, flower boxes & Tirumala Colony."""
    planning = building['planning']
    if planning.get('colonyMaterials'):
        scene['materials'].update(planning['colonyMaterials'])
    if planning.get('colony'):
        clean_colony = json.loads(json.dumps(planning['colony']))
        clean_colony.pop('north_frontage_utilities', None)
        clean_colony.pop('northwest_feeder_cabinets', None)
        scene['context'] = {
            **clean_colony,
            'project_id': 'villa-tirumala',
            'detailLevel': 'reference',
            'lakeCitySurroundings': False,
            'gardenFrontage': True,
            'redHexPaths': True,
        }

    for n in scene['nodes']:
        if n.get('role') == 'terrain':
            n['material'] = 't4-colony-road' if 't4-colony-road' in scene['materials'] else 'bp2-veranda-stone'

    g = -PLINTH_M
    W_m = 40.0 * FT_M

    # 1. Raised 600 mm Stone-Clad Plinth + Car Porch Lowered Plinth
    porch_recess_mm = _porch_recess_mm()
    porch_outer_mm = unary_union([
        porch_recess_mm,
        box_mm(40.25, -0.10, 48.85, 0.30),
        box_mm(49.70, 0.90, 50.10, 20.70),
    ])
    main_plinth_mm = geometry(building['floor_plates'][0]['outline']).buffer(14.0, join_style=2).difference(porch_outer_mm)
    porch_plinth_mm = porch_recess_mm.difference(main_plinth_mm)
    k.poly_mesh(shp_scale(main_plinth_mm, xfact=0.001, yfact=0.001, origin=(0, 0)),
                g, 0.002, 'bp2-plinth-stone', -1, 'plinth', 'vt-house-plinth', 'villa-tirumala')
    k.poly_mesh(shp_scale(porch_plinth_mm, xfact=0.001, yfact=0.001, origin=(0, 0)),
                g, PORCH_Z - 0.022, 'bp2-plinth-stone', -1, 'plinth', 'vt-porch-plinth', 'car_porch')

    # 2. NE Car Porch Paving (`car_porch/paving`) + Both Outside Vehicle Slopes!
    px0, py0, px1, py1 = box_m(*PORCH_CUT_FT)
    k.rect((px0, py0, PORCH_Z - 0.022, px1, py1, PORCH_Z), FLAGSTONE, 0, 'floor', 'car_porch/paving', 'car_porch')
    es0, esy0, es1, esy1 = box_m(*EAST_GULLY_STEP_NOTCH_FT)
    k.rect((es0, esy0, PORCH_Z - 0.022, es1, esy1, PORCH_Z), FLAGSTONE, 0, 'floor', 'east_setback/step-bed', 'car_porch')
    k.rect((es0, esy0, PORCH_Z, es1, esy1, -0.098), 'bp2-step-stone', 0, 'step', 'east_setback/porch-step', 'east_setback')

    nry0, nry1 = sorted((local_m(40.35, 0.0)[1], local_m(48.75, 0.0)[1]))
    _build_sloped_ramp_mesh(
        k,
        [(W_m, nry0, PORCH_Z), (W_m, nry1, PORCH_Z), (W_m + 1.38, nry1, g + 0.015), (W_m + 1.38, nry0, g + 0.015)],
        'north-vehicle-ramp', 'north-vehicle-gate',
    )
    erx0, erx1 = sorted((local_m(50.0, 6.20)[0], local_m(50.0, 16.20)[0]))
    _build_sloped_ramp_mesh(
        k,
        [(erx0, 0.14, PORCH_Z), (erx1, 0.14, PORCH_Z), (erx1, -1.25, g + 0.015), (erx0, -1.25, g + 0.015)],
        'east-vehicle-ramp', 'east-vehicle-gate',
    )
    car_cx, car_cy = local_m(*CAR_CENTER_FT)
    _add_honda_city_facing_north(k, scene['materials'], car_cx, car_cy, PORCH_Z)

    # 3. Colonnaded Raj Niwas North Verandah (x=23.0..39.0', y=0.0..9.0') + Covered Entry (x=17.5..23.0', y=2.0..9.0')
    marble = 't12-makrana'
    scene['materials'][marble] = dict(kind='marble', color='#ddd5c6', alt='#c7bda9', roughness=0.44, normal=0.13, seed=99104)

    vx0, vy0, vx1, vy1 = box_m(23.0, 0.20, 39.0, 9.0)
    k.rect((vx0, vy0, 0.001, vx1, vy1, 0.028), marble, 0, 'floor', 'verandah/wood-deck', 'verandah')
    cx0, cy0, cx1, cy1 = box_m(17.5, 2.0, 23.0, 9.0)
    k.rect((cx0, cy0, 0.001, cx1, cy1, 0.028), marble, 0, 'floor', 'verandah/central-entry-pad', 'covered_entry')

    # 16 Raj Niwas lotus pietra-dura marble inlay tiles
    deck_mid_x = 0.5 * (vx0 + vx1)
    deck_mid_y = 0.5 * (vy0 + vy1)
    pitch = 0.80
    centres = [
        (deck_mid_x + (col - 0.5) * pitch, deck_mid_y + (row - 2.0) * pitch)
        for col in (-1, 0, 1)
        for row in (range(5) if col < 1 else (1, 2, 3))
    ]
    for layer, (colour, shape) in _lotus_tile().items():
        key = 't12-lotus-' + layer
        scene['materials'][key] = dict(color=colour, roughness=0.40)
        stone = shp_scale(shape, xfact=pitch / 512.0, yfact=pitch / 512.0, origin=(0, 0))
        asset = k.asset(extrude(stone, 0, 0.0014), key)
        for lx, ly in centres:
            k.node(asset, key, (lx, ly, 0.028), floor=0, role='detail', owner='verandah/raj-niwas')

    # Twin Recessed Velvet Lawn Courts along North Verandah
    scene['lawns'] = []
    for li, (la_ft, lb_ft) in enumerate(((23.4, 28.4), (33.0, 38.0))):
        lx0, ly0, lx1, ly1 = box_m(la_ft, 0.48, lb_ft, 2.35)
        k.rect((lx0 - 0.055, ly0 - 0.055, 0.004, lx1 + 0.055, ly1 + 0.055, 0.044), 't12-limestone', 0, 'detail', f'verandah/lawn-kerb-{li}', 'verandah')
        k.rect((lx0, ly0, 0.004, lx1, ly1, 0.046), 'va-lawn-turf', 0, 'floor', f'verandah/lawn-{li}', 'verandah')
        scene['lawns'].append({
            'id': f'verandah-lawn-{li}',
            'bounds': [round(lx0, 4), round(ly0, 4), round(lx1, 4), round(ly1, 4)],
            'z': 0.046,
            'density': 1.0,
        })

    # Golden Rounded Verandah Steps (Car Porch -> Verandah)
    st0, sty0, st1, sty1 = box_m(39.32, 2.80, 40.30, 8.20)
    k.rect((st0, sty0, PORCH_Z, st1, sty1, -0.096), 'bp2-step-stone', 0, 'step', 'verandah/porch-step', 'verandah')
    ec0, ecy0, ec1, ecy1 = box_m(38.92, 2.80, 39.32, 8.20)
    k.rect((ec0, ecy0, -0.096, ec1, ecy1, 0.028), 'bp2-step-stone', 0, 'step', 'verandah/east-coping', 'verandah')

    # Slatted Warm-Teak Soffit strictly outside house walls + Recessed Downlights
    sf0, sfy0, sf1, sfy1 = box_m(17.70, 0.22, 46.85, 8.80)
    add_slatted_soffit(k, sf0, sfy0, sf1, sfy1, H - 0.18, slat_run_axis='y', floor=0, owner='verandah/soffit')
    cp_sf0, cp_sfy0, cp_sf1, cp_sfy1 = box_m(39.20, 8.80, 46.85, 21.80)
    add_slatted_soffit(k, cp_sf0, cp_sfy0, cp_sf1, cp_sfy1, H - 0.18, slat_run_axis='x', floor=0, owner='car_porch/soffit')
    add_recessed_downlights(
        k,
        [(local_m(cx, 4.5)[0], local_m(cx, 4.5)[1]) for cx in (20.2, 25.6, 31.0, 36.4, 43.0)]
        + [(local_m(43.0, cy)[0], local_m(43.0, cy)[1]) for cy in (12.5, 18.0)],
        H - 0.215, floor=0, power=14.0, owner='verandah',
    )

    # Colonnade Columns, Brass Crook Lanterns & Rolled Chik Blinds
    g_col_xs = (23.3, 28.4, 33.5, 38.7)
    for ci, cx_ft in enumerate(g_col_xs):
        cx_m, cy_m = local_m(cx_ft, 0.35)
        _add_bp2_column(k, cx_m, cy_m, 0.028, H - 0.18, 0, f'verandah/col-{ci}', width=0.28)
        _lantern(k, cx_m + 0.16, cy_m, 2.09, 0, f'verandah/col-{ci}/lantern')
    for ca, cb in zip(g_col_xs, g_col_xs[1:]):
        xm = local_m(ca, 0.35)[0]
        y_hi = local_m(ca, 0.35)[1] - 0.16
        y_lo = local_m(cb, 0.35)[1] + 0.16
        k.rect((xm - 0.027, y_lo, 2.65, xm + 0.027, y_hi, 2.85), CANE, 0, 'blind', owner='verandah/chik')
        _beam_owned(k, (xm, y_lo, 2.65), (xm, y_hi, 2.65), 0.052, TEAK, 0, 'blind', 'verandah/chik')
    for py_ft in (26.5, 35.0):
        px_m, py_m = local_m(py_ft, 4.4)
        _lantern(k, px_m, py_m, 2.36, 0, 'verandah/pendant', pendant=True)
    for gx_ft in (3.5, 9.5, 15.8):
        px_m, py_m = local_m(gx_ft, 4.0)
        _lantern(k, px_m + 0.06, py_m, 2.22, 0, 'outside_gully/lantern')

    # Grand Paired Vertical-Fluted Teak Main Double Doors (y=9.0', x=18.25..22.75')
    md_x = local_m(20.50, 9.0)[0]
    md_y0, md_y1 = sorted((local_m(18.25, 9.0)[1], local_m(22.75, 9.0)[1]))
    add_bp2_main_double_door(k, scene, 'main_double_doors', 'x', md_x, md_y0, md_y1, 2.55, ext_sign=1.0, wall_thickness=0.12, floor=0)

    # Minimal Verandah Furniture (cushioned hanging jhoola + 2 slatted teak chairs + drinks stand)
    f_start = len(k.nodes)
    jh_x, jh_y = local_m(35.4, 5.2)
    add_jhoola(k, (jh_x, jh_y), -math.pi / 2, H - 0.18, floor=0, owner='verandah/jhoola')
    add_lounge_chair(k, local_m(25.0, 5.2), -math.pi / 2 + 0.32, floor=0, owner='verandah/chair-w', z_offset=0.028)
    add_lounge_chair(k, local_m(29.6, 5.2), -math.pi / 2 - 0.32, floor=0, owner='verandah/chair-e', z_offset=0.028)
    for n in k.nodes[f_start:]:
        if n['material'] == 'bp2-cushion-sand':
            n['material'] = ROSE if 'jhoola' in n['owner'] else PEACOCK
        elif n['material'] == 'bp2-cushion-sage':
            n['material'] = PEACOCK
        elif n['material'] == 'bp2-cushion-ivory':
            n['material'] = SAGE if 'chair' in n['owner'] else CREAM
    dx, dy = local_m(27.3, 4.9)
    _lathe(k, (dx, dy, 0.028), [(0, 0), (0.12, 0), (0.12, 0.036), (0.04, 0.13), (0.04, 0.38), (0.14, 0.47), (0, 0.47)],
           TEAK, 0, 'furniture', 24, 'verandah/drinks-stand')
    k.node(k.cyl, CHALK, (dx, dy, 0.51), (0.15, 0.15, 0.024), floor=0, role='furniture', owner='verandah/drinks-stand')

    # 4. Walkable Terracotta Red-Hex Garden Gullies + Stepped Honed Limestone Pads
    gully_polys = {
        'outside_gully': unary_union([box(*box_m(0.0, 0.0, 17.5, 4.0)), box(*box_m(17.5, 0.0, 23.0, 2.0))]),
        'west_gully': box(*box_m(0.0, 26.0, 2.0, 40.0)),
        'east_setback': box(*box_m(47.0, 22.0, 50.0, 40.0)).difference(box(*box_m(*EAST_GULLY_STEP_NOTCH_FT))),
    }
    for gid, gpoly in gully_polys.items():
        k.poly_mesh(gpoly, 0.001, 0.024, 't11-hex-red', 0, 'floor', f'{gid}/paving', gid)
    step_pads = (
        [(gx, 2.0, 1.35, 1.35) for gx in (3.0, 6.4, 9.8, 13.2, 16.4)]
        + [(1.0, gy, 1.15, 1.35) for gy in (28.5, 32.0, 35.5, 38.5)]
        + [(48.5, gy, 1.35, 1.45) for gy in (24.5, 28.0, 31.5, 35.0, 38.2)]
    )
    for si, (sx_ft, sy_ft, sw_ft, sd_ft) in enumerate(step_pads):
        sp0, spy0, sp1, spy1 = box_m(sx_ft - sw_ft / 2.0, sy_ft - sd_ft / 2.0, sx_ft + sw_ft / 2.0, sy_ft + sd_ft / 2.0)
        k.rect((sp0, spy0, 0.024, sp1, spy1, 0.038), 't12-limestone', 0, 'finish', f'vt-gully-pad-{si}', 'vt/gullies')

    # 5. Modern Whitewashed & Slatted-Teak Architectural Boundary Walls + Gate Piers
    def boundary_segment(ident: str, x0_ft: float, y0_ft: float, x1_ft: float, y1_ft: float, slatted: bool = True, z_top: float = 1.24):
        bx0, by0, bx1, by1 = box_m(x0_ft, y0_ft, x1_ft, y1_ft)
        if slatted:
            k.rect((bx0, by0, 0.002, bx1, by1, 0.72), 't12-whitewash', 0, 'wall', ident, ident)
            k.rect((bx0 - 0.015, by0 - 0.015, 0.72, bx1 + 0.015, by1 + 0.015, 0.755), 't12-coping', 0, 'coping', owner=ident)
            for sz in (0.83, 0.94, 1.05, 1.16):
                k.rect((bx0 + 0.01, by0 + 0.01, sz, bx1 - 0.01, by1 - 0.01, sz + 0.068), TEAK, 0, 'detail', owner=ident)
            k.rect((bx0 - 0.012, by0 - 0.012, z_top - 0.036, bx1 + 0.012, by1 + 0.012, z_top), 't12-coping', 0, 'coping', f'{ident}-cap', ident)
        else:
            k.rect((bx0, by0, 0.002, bx1, by1, z_top - 0.04), 't12-whitewash', 0, 'wall', ident, ident)
            k.rect((bx0 - 0.018, by0 - 0.018, z_top - 0.04, bx1 + 0.018, by1 + 0.018, z_top), 't12-coping', 0, 'coping', f'{ident}-cap', ident)

    def gate_pier(ident: str, x0_ft: float, y0_ft: float, x1_ft: float, y1_ft: float, z_top: float = 1.48):
        pxa, pya, pxb, pyb = box_m(x0_ft, y0_ft, x1_ft, y1_ft)
        if pya < 0.05:
            pya -= 0.022
        if pxb > W_m - 0.05:
            pxb += 0.022
        k.rect((pxa, pya, g, pxb, pyb, z_top), 't12-whitewash', 0, 'wall', ident, ident)
        k.rect((pxa - 0.022, pya - 0.022, z_top, pxb + 0.022, pyb + 0.022, z_top + 0.048), IRON, 0, 'coping', f'{ident}-cap', ident)
        cx_p, cy_p = 0.5 * (pxa + pxb), 0.5 * (pya + pyb)
        k.rect((cx_p - 0.065, cy_p - 0.065, z_top + 0.048, cx_p + 0.065, cy_p + 0.065, z_top + 0.23), OPAL, 0, 'fixture', owner=ident)
        k.rect((cx_p - 0.082, cy_p - 0.082, z_top + 0.23, cx_p + 0.082, cy_p + 0.23, z_top + 0.265), IRON, 0, 'fixture', owner=ident)
        k.light((cx_p, cy_p, z_top + 0.16), 5.0, '#ffe1a6', 'exterior')

    boundary_segment('vt-boundary-north-w', 0.0, 0.0, 23.0, 0.45, slatted=True)
    boundary_segment('vt-boundary-north-ver', 23.0, 0.0, 39.2, 0.45, slatted=False, z_top=1.18)
    boundary_segment('vt-boundary-east-s', 49.55, 17.2, 50.0, 40.0, slatted=True)
    boundary_segment('vt-boundary-west-s', 0.0, 26.0, 0.28, 40.0, slatted=True, z_top=1.38)
    boundary_segment('vt-boundary-south-w', 0.28, 39.72, 2.0, 40.0, slatted=False, z_top=1.38)
    boundary_segment('vt-boundary-south-e', 47.0, 39.72, 49.55, 40.0, slatted=False, z_top=1.38)

    gate_pier('vt-pier-n-west', 39.20, 0.0, 40.35, 0.90)
    gate_pier('vt-pier-ne-corner', 48.75, 0.0, 50.0, 1.50)
    gate_pier('vt-pier-ped-s', 49.10, 4.80, 50.0, 6.20)
    gate_pier('vt-pier-e-south', 49.10, 16.20, 50.0, 17.30)
    _add_name_plaque(k)

    for step_i, (sx0_ft, sx1_ft, zt) in enumerate(((50.0, 50.85, -0.34), (50.85, 51.65, -0.47))):
        ps0, psy0, ps1, psy1 = box_m(sx0_ft, 1.65, sx1_ft, 4.75)
        k.rect((ps0, psy0, g, ps1, psy1, zt), 'bp2-step-stone', 0, 'step', f'vt-ped-step-{step_i}', 'car_porch')

    # 6. Interactive Slatted-Teak Vehicle & Pedestrian Gates
    gate_model = scene.setdefault('gate_model', [])

    def _build_slatted_gate(gate_id: str, label: str, x0_ft: float, y0_ft: float, x1_ft: float, y1_ft: float,
                            z_bot: float, z_top: float, slide_axis: str, slide_dist: float, start_open: bool = False):
        gx0, gy0, gx1, gy1 = box_m(x0_ft, y0_ft, x1_ft, y1_ft)
        ids = []
        t = 0.048
        along_x = abs(gx1 - gx0) >= abs(gy1 - gy0)
        if along_x:
            for name_s, bnd in (('bot', (gx0, gy0, z_bot, gx1, gy1, z_bot + t)), ('top', (gx0, gy0, z_top - t, gx1, gy1, z_top)),
                                ('l', (gx0, gy0, z_bot, gx0 + t, gy1, z_top)), ('r', (gx1 - t, gy0, z_bot, gx1, gy1, z_top))):
                nid = f'{gate_id}/{name_s}'
                k.rect(bnd, IRON, 0, 'door', nid, gate_id)
                ids.append(nid)
            for si, sz in enumerate(np.linspace(z_bot + 0.11, z_top - 0.11, 9)):
                nid = f'{gate_id}/slat-{si}'
                k.rect((gx0 + t, gy0 + 0.012, sz - 0.032, gx1 - t, gy1 - 0.012, sz + 0.032), TEAK, 0, 'door', nid, gate_id)
                ids.append(nid)
            start_pt, axis_vec, gate_w = [round(gx0, 4), round(0.5 * (gy0 + gy1), 4), round(z_bot, 4)], [1.0, 0.0, 0.0], round(gx1 - gx0, 4)
        else:
            for name_s, bnd in (('bot', (gx0, gy0, z_bot, gx1, gy1, z_bot + t)), ('top', (gx0, gy0, z_top - t, gx1, gy1, z_top)),
                                ('l', (gx0, gy0, z_bot, gx1, gy0 + t, z_top)), ('r', (gx0, gy1 - t, z_bot, gx1, gy1, z_top))):
                nid = f'{gate_id}/{name_s}'
                k.rect(bnd, IRON, 0, 'door', nid, gate_id)
                ids.append(nid)
            for si, sz in enumerate(np.linspace(z_bot + 0.11, z_top - 0.11, 9)):
                nid = f'{gate_id}/slat-{si}'
                k.rect((gx0 + 0.012, gy0 + t, sz - 0.032, gx1 - 0.012, gy1 - t, sz + 0.032), TEAK, 0, 'door', nid, gate_id)
                ids.append(nid)
            start_pt, axis_vec, gate_w = [round(0.5 * (gx0 + gx1), 4), round(gy0, 4), round(z_bot, 4)], [0.0, 1.0, 0.0], round(gy1 - gy0, 4)
        vec = [slide_dist, 0.0, 0.0] if slide_axis == 'x' else [0.0, slide_dist, 0.0]
        gate_model.append({
            'id': gate_id, 'label': label, 'kind': 'gate', 'floor': 0,
            'start': start_pt, 'axis': axis_vec, 'width': gate_w, 'height': round(z_top - z_bot, 4),
            'initial': 1.0 if start_open else 0.0, 'parts': [{'ids': ids, 'slide': vec}],
        })

    _build_slatted_gate('north-vehicle-gate', 'North car gate', 40.40, 0.12, 48.70, 0.36, PORCH_Z + 0.03, 1.28, 'y', 2.40, start_open=False)
    _build_slatted_gate('east-vehicle-gate', 'East car gate', 49.68, 6.25, 49.92, 16.15, PORCH_Z + 0.03, 1.28, 'x', -2.80, start_open=False)
    _build_slatted_gate('ne-pedestrian-gate', 'Pedestrian gate', 49.68, 1.60, 49.92, 4.75, PORCH_Z + 0.03, 1.28, 'x', -0.92, start_open=True)

    # 7. Cascading Bougainvillea Flower Boxes, Glazed Urns & Road Verge Gardens
    vines = [_cascade(k, i) for i in range(2)]
    plants = scene.setdefault('vegetation', [])
    seed = 2300

    def grow(ident: str, f: int, x: float, y: float, z: float, species: str, size: float, colour: str | None = None):
        nonlocal seed
        p_rec = dict(id='vt_garden_' + ident, species=species, floor=f, scale=size, seed=seed,
                     position=[round(v, 4) for v in (x, y, z)])
        if colour:
            p_rec['options'] = {'color': colour}
        plants.append(p_rec)
        seed += 1

    def flower_box(label: str, f: int, x: float, y: float, base: float, angle: float, width: float, drop: float, palette: int = 0, variant: int = 0, finish: str = 'chalk'):
        ident = 'vt_garden_' + label
        for part, size, lift, mat in (
            ('body', (width, 0.20, 0.13), 0.065, 't12_garden_' + finish),
            ('lip', (width + 0.02, 0.215, 0.028), 0.145, 't12_garden_' + finish),
            ('soil', (width - 0.03, 0.17, 0.007), 0.162, 'va-lawn-soil'),
        ):
            k.node(k.cube, mat, (x, y, base + lift), size, (0, 0, angle), floor=f, role='landscape', name=f'{ident}_{part}', owner=ident)
        if drop > 0:
            petal, highlight = GARDEN_FLOWERS[palette % len(GARDEN_FLOWERS)]
            for layer, key in vines[variant % 2].items():
                mat = {'petal': petal, 'highlight': highlight}.get(layer, layer)
                k.node(key, 't12_garden_' + mat, (x, y, base + 0.166), (width, 1.0, drop), (0, 0, angle),
                       floor=f, role='landscape', name=f'{ident}_{layer}', owner=ident)
            for gi, u in enumerate((-0.28, 0.28)):
                ox = x + math.cos(angle) * width * u
                oy = y + math.sin(angle) * width * u
                grow(f'{label}_rose_{gi}', f, ox, oy, base + 0.155, 'rose_bush', 0.40, ('pink', 'white', 'red')[palette % 3])
            grow(f'{label}_spray', f, x, y, base + 0.155, 'grass_ornamental', 0.28)
        else:
            for gi, u in enumerate((-0.30, 0.0, 0.30)):
                ox = x + math.cos(angle) * width * u
                oy = y + math.sin(angle) * width * u
                grow(f'{label}_grass_{gi}', f, ox, oy, base + 0.155, 'grass_ornamental', 0.28)

    for i, gx_ft in enumerate((4.5, 11.8, 19.2)):
        px, py = local_m(gx_ft, 0.20)
        flower_box(f'n_alley_{i}', 0, px, py, 1.24, math.pi / 2, 1.15, 0.78, i, i % 2, 'chalk')
    for i, gx_ft in enumerate((25.8, 30.8, 35.8)):
        px, py = local_m(gx_ft, 0.22)
        flower_box(f'n_ver_{i}', 0, px, py, 1.18, math.pi / 2, 0.82, 0.70 if i == 2 else 0.0, i, i % 2, 'clay')
    for i, gy_ft in enumerate((21.5, 26.8, 32.0, 37.2)):
        px, py = local_m(49.82, gy_ft)
        flower_box(f'e_wall_{i}', 0, px, py, 1.24, 0.0, 0.85, 0.72, i + 1, i % 2, 'chalk')
    for f_idx, (bx_ft, by_ft) in ((1, (36.0, 0.0)), (1, (47.0, 6.0)), (2, (34.0, 2.0)), (2, (12.0, 2.0))):
        px, py = local_m(bx_ft, by_ft)
        ang = math.pi / 2 if by_ft <= 2.1 else 0.0
        flower_box(f'ter_f{f_idx}_{int(bx_ft)}', f_idx, px + (0.12 if ang else 0.0), py - (0.0 if ang else 0.12),
                   f_idx * H + 0.45, ang, 0.90, 0.82, f_idx, f_idx % 2, 'chalk')

    profile = [(0, 0), (0.13, 0), (0.13, 0.028), (0.115, 0.048), (0.17, 0.13),
               (0.195, 0.228), (0.18, 0.30), (0.144, 0.355), (0.162, 0.41), (0.134, 0.41), (0, 0.365)]
    urn_asset = k.asset(trimesh.creation.revolve(profile, sections=24), 'vt_garden_urn', smooth=True)
    urn_spots = [
        (0, 24.0, 2.6, 'areca', 0.52, 'celadon'),
        (0, 38.0, 2.6, 'croton', 0.85, 'clay'),
        (0, 0.85, 0.85, 'areca', 0.56, 'clay'),
        (0, 16.5, 1.0, 'rose_bush', 0.55, 'celadon'),
        (1, 24.4, 1.8, 'areca', 0.72, 'celadon'),
        (1, 45.2, 8.2, 'strelitzia', 0.68, 'clay'),
        (1, 45.4, 36.8, 'monstera', 0.52, 'celadon'),
        (2, 16.2, 4.0, 'areca', 0.68, 'chalk'),
        (2, 3.5, 11.2, 'areca', 0.56, 'chalk'),
        (2, 3.5, 22.8, 'monstera', 0.52, 'chalk'),
        (2, 41.5, 9.0, 'strelitzia', 0.70, 'clay'),
        (2, 4.5, 37.8, 'areca', 0.66, 'celadon'),
    ]
    for ui, (f_idx, ux_ft, uy_ft, sp, sc, fin) in enumerate(urn_spots):
        ux, uy = local_m(ux_ft, uy_ft)
        zb = f_idx * H + 0.028
        k.node(urn_asset, 't12_garden_' + fin, (ux, uy, zb), (0.95, 0.95, 0.95), floor=f_idx, role='landscape', owner=f'vt_urn_{ui}')
        grow(f'urn_p_{ui}', f_idx, ux, uy, zb + 0.36, sp, sc)

    for bi, gx_ft in enumerate(np.linspace(2.0, 37.5, 16)):
        px, py = local_m(gx_ft, -0.8)
        grow(f'verge_n_{bi}', 0, px, py, g + 0.046, ('flower_clump', 'rose_bush', 'croton', 'amaryllis')[bi % 4], 0.62, ('pink', 'white', 'red')[bi % 3])
    for bi, gy_ft in enumerate(np.linspace(18.5, 38.5, 10)):
        px, py = local_m(50.8, gy_ft)
        grow(f'verge_e_{bi}', 0, px, py, g + 0.046, ('flower_clump', 'rose_bush', 'grass_ornamental')[bi % 3], 0.58, ('white', 'pink')[bi % 2])
