"""Villa Tirumala: Subtle Heritage-Modern North & East Outer Walls, Gates, Steps & Car-Porch Craft.

Applies ONLY to Villa Tirumala (leaving Tirumala 12, Villa Aurelia, and all earlier samples
completely untouched):
- Unified 450 mm honed warm Jaisalmer sandstone base plinth + chamfered drip molding around
  BOTH East and North outer perimeters.
- Stepped warm-ivory lime-plaster bays with real 3D carved sandstone diamond-floral jaali
  screens (East compound wall + North gully wall) & beveled sandstone wainscot panels
  (North verandah outer wall), capped by stepped chamfered sandstone coping.
- Two-tone heritage gate & boundary piers (sandstone base + ivory shaft + stepped pyramidal
  sandstone cap + antique-brass & blown-opal pillar lanterns + carved sandstone/brass "VT 12").
- All 3 interactive gates upgraded with solid matte-charcoal mitered-panel lower kick-plates,
  antique-brass mid-rail trims & finely spaced horizontal Burma-teak louvers (100% openable).
- Color-harmonized honed warm-cream limestone (`vt-step-limestone`) floating LED-lit steps
  bridging Car Porch (`t12-flagstone`, UNCHANGED) and Verandah (`t12-makrana`, UNCHANGED),
  plus charcoal-granite sloped kerbs framing both East & North vehicle ramps.
- Continuous sandstone-curbed street planter beds along both East & North red-hex footpaths.
- Car Porch & Kitchen End Wall: 750 mm honed sandstone wainscoting dado wrapping Kitchen &
  ICU walls, corbelled molded sandstone window surrounds with stepped chhajja brow hoods,
  recessed plaster panel moldings, matching antique-brass opal wall lanterns, warm ceiling
  cove wash, and one sculpted fluted corner palm urn.
"""
from __future__ import annotations

import math

import numpy as np
import trimesh
from shapely.geometry import LineString, box

from .bp2_verandah_style import _beam_owned, _lathe
from .scene_kit import Kit as SceneKit, extrude
from .tirumala_7 import PLINTH_M, PORCH_Z, box_m, local_m
from .tirumala_12_shared import BRASS, CHALK, TEAK
from .tirumala_12_verandah import IRON, OPAL

FT_M = 0.3048

# Dedicated Villa Tirumala Subtle Heritage-Modern material keys
MAT_SANDSTONE = 'vt-sandstone'
MAT_SANDSTONE_DEEP = 'vt-sandstone-deep'
MAT_LIME_IVORY = 'vt-lime-ivory'
MAT_STEP_LIMESTONE = 'vt-step-limestone'
MAT_STEP_RISER = 'vt-step-riser'
MAT_RAMP_KERB = 'vt-ramp-kerb'
MAT_GATE_CHARCOAL = 'vt-gate-charcoal'
MAT_GATE_PANEL = 'vt-gate-panel'
MAT_GATE_MOLDING = 'vt-gate-molding'
MAT_BRASS_ANTIQUE = 'vt-brass-antique'
MAT_URN_TERRACOTTA = 'vt-urn-terracotta'

# T12 Ground Floor owners replaced exclusively inside Villa Tirumala
VT_REPLACED_T12_OWNERS = {
    't11/boundary-wall',
    't7-boundary-east-south',
    't7-boundary-north-gully',
    'verandah/t11-modern-wall',
    'verandah/front-wall',
    't11/boundary-lights',
    'outside_gully/t11-sconces',
    't11/gate-lamps',
    't7-ne-corner-pier',
    't7-east-gate-pier',
    't7-east-gate-pier/number',
    't7-east-sliding-south-pier',
    'north-car-gate-west-pier',
    'east-sliding-car-gate-leaf',
    'east-walk-gate-leaf-0',
    'north-vehicle-gate-leaf-0',
    'north-vehicle-gate-leaf-1',
    'east-pedestrian-gate',
    'kitchen_porch_window/sconce-0',
    'kitchen_porch_window/sconce-1',
    't12_garden_arrival_0', 't12_garden_arrival_1', 't12_garden_arrival_2', 't12_garden_arrival_3',
    't12_garden_gully_0', 't12_garden_gully_1', 't12_garden_gully_2',
    't12_garden_verandah_0', 't12_garden_verandah_1', 't12_garden_verandah_2',
}


def is_t12_replaced_heritage_node(node: dict) -> bool:
    """Return True for T12 outer-wall/gate/flower-box/sconce nodes replaced by Villa Tirumala's
    Subtle Heritage-Modern exterior (strictly preserving Car Porch & Verandah floor tiles!)."""
    if node.get('floor', 0) > 0:
        return False
    own = str(node.get('owner') or '')
    if own in VT_REPLACED_T12_OWNERS:
        return True
    # Remove stark modern black box sconces inside the Car Porch (ICU & Kitchen porch walls) + corner behind swing
    if own == 't11/facade-sconces':
        x, y, z = node['position']
        if 4.8 <= x <= 10.2 and y <= 4.35 and 1.2 <= z <= 2.4:
            return True
    # Remove leftover T9 sconce emitter caps floating on the NE verandah corner wall (z < 2.5 m)
    if own == 'verandah/t9-lights' and node['position'][2] < 2.5:
        return True
    return False


def is_t12_replaced_heritage_veg(item: dict) -> bool:
    """Drop old repeating top flower-box plants in Villa Tirumala while preserving original ground verge & street pots."""
    if item.get('floor', 0) > 0:
        return False
    vid = str(item.get('id') or '')
    if vid.startswith((
        't12_garden_arrival_', 't12_garden_gully_', 't12_garden_verandah_',
    )):
        return True
    return False


def is_t12_replaced_heritage_light(light: dict) -> bool:
    """Drop old black-box pier lamp & car-porch box sconce point lights being replaced by heritage lanterns."""
    x, y, z = light['position']
    if z > 2.6:
        return False
    # Old pier gate lamps along East boundary (Y <= 0.4) or North car gate west pier
    if light.get('kind') in ('exterior', 'wall'):
        if y <= 0.45 and 5.2 <= x <= 12.5 and 1.2 <= z <= 2.1:
            return True
        if x >= 11.7 and y >= 8.2 and 0.5 <= z <= 1.3:
            return True
        # Old kitchen porch window & ICU porch black sconces
        if 4.9 <= x <= 9.8 and 0.9 <= y <= 3.65 and 1.4 <= z <= 2.2:
            return True
    return False


def register_vt_heritage_materials(scene: dict) -> None:
    mats = scene['materials']
    mats[MAT_SANDSTONE] = dict(
        kind='stone', color='#d6bf95', alt='#c3a878', roughness=0.58, normal=0.22, tile_m=1.35, seed=71,
    )
    mats[MAT_SANDSTONE_DEEP] = dict(
        kind='stone', color='#c5aa7c', alt='#b09262', roughness=0.62, normal=0.26, tile_m=1.10, seed=73,
    )
    mats[MAT_LIME_IVORY] = dict(
        kind='render', color='#f4eee1', alt='#eae1d0', roughness=0.76, normal=0.12, tile_m=2.2, seed=41,
    )
    # Exact neutral warm-cream limestone mid-tone bridging Car Porch (#cbc6bc) & Makrana Verandah (#ddd5c6)
    mats[MAT_STEP_LIMESTONE] = dict(
        kind='stone', color='#e2dacd', alt='#d0c7b8', roughness=0.46, normal=0.16, tile_m=1.2, seed=88,
    )
    # Soft warm honed limestone-taupe risers & sloped ramp kerbs (zero harsh black bands!)
    mats[MAT_STEP_RISER] = dict(
        kind='stone', color='#bfb4a2', alt='#aea28e', roughness=0.56, normal=0.18, tile_m=1.1, seed=89,
    )
    mats[MAT_RAMP_KERB] = dict(
        kind='stone', color='#cabca3', alt='#b7a78c', roughness=0.56, normal=0.20, tile_m=1.0, seed=62,
    )
    # Refined warm bronze-taupe architectural gate frames + soft off-white linen lower kick-plates
    mats[MAT_GATE_CHARCOAL] = dict(color='#6f6152', roughness=0.44, metalness=0.28)
    mats[MAT_GATE_PANEL] = dict(
        kind='render', color='#ede6d8', alt='#e3dac8', roughness=0.50, normal=0.08, tile_m=1.6, seed=93,
    )
    mats[MAT_GATE_MOLDING] = dict(color='#cfc2ac', roughness=0.48, metalness=0.12)
    mats[MAT_BRASS_ANTIQUE] = dict(color='#b8924a', roughness=0.32, metalness=0.82)
    mats[MAT_URN_TERRACOTTA] = dict(
        kind='render', color='#c48964', alt='#b0734f', roughness=0.72, normal=0.18, seed=91,
    )
    mats.setdefault(OPAL, dict(color='#ffdf9e', roughness=0.28, emission=1.4, lumen_scale=6))
    mats.setdefault('cove_led_warm', dict(color='#ffe3a8', roughness=0.20, emission=1.8, lumen_scale=7))


def harmonize_existing_porch_and_verandah_steps(k: SceneKit, scene: dict) -> None:
    """Eliminate yellow/orange step color clash WITHOUT altering Car Porch or Verandah floor tiles!"""
    for n in scene['nodes']:
        if n.get('floor', 0) > 0:
            continue
        nid = n.get('id', '')
        if nid in ('verandah/porch-step', 'verandah/east-coping', 'east_setback/porch-step'):
            n['material'] = MAT_STEP_LIMESTONE
        elif nid in ('verandah/porch-step-face', 'verandah/east-coping-face'):
            n['material'] = MAT_STEP_RISER
        elif nid in ('verandah/porch-step-reveal', 'verandah/east-coping-reveal'):
            n['material'] = MAT_BRASS_ANTIQUE
        elif nid.startswith('east_setback/step-pad-'):
            n['material'] = MAT_STEP_LIMESTONE
        elif n.get('owner') == 'east-sliding-car-gate' and n.get('material') == 'gola_matte_black':
            n['material'] = MAT_GATE_CHARCOAL
        elif n.get('role') == 'plinth' and n.get('material') == 'bp2-plinth-stone':
            n['material'] = 't12-whitewash'

    # Add crisp warm 2700K LED under-tread strip under upper verandah coping step + East gully step
    k.rect((9.48, 3.21, -0.018, 11.78, 3.232, -0.004), 'cove_led_warm', 0, 'cove', 'vt/verandah-upper-step-led', 'verandah/entry')
    k.rect((5.835, 0.25, -0.132, 5.855, 0.85, -0.118), 'cove_led_warm', 0, 'cove', 'vt/east-gully-step-led', 'east_setback')


def _add_sloped_kerb(
    k: SceneKit,
    quad_top: list[tuple[float, float, float]],
    z_bottom: float,
    mat: str,
    name: str,
    owner: str,
) -> None:
    """Build a solid, grounded sloped granite kerb cheek wall hugging a ramp edge down to footpath level."""
    pts = [np.array(p, dtype=float) for p in quad_top]
    verts = np.array([
        pts[0], pts[1], pts[2], pts[3],
        np.array([pts[0][0], pts[0][1], z_bottom]),
        np.array([pts[1][0], pts[1][1], z_bottom]),
        np.array([pts[2][0], pts[2][1], z_bottom]),
        np.array([pts[3][0], pts[3][1], z_bottom]),
    ])
    faces = np.array([
        [0, 1, 2], [0, 2, 3],       # top
        [4, 6, 5], [4, 7, 6],       # bottom
        [0, 4, 5], [0, 5, 1],       # side 0-1
        [1, 5, 6], [1, 6, 2],       # side 1-2
        [2, 6, 7], [2, 7, 3],       # side 2-3
        [3, 7, 4], [3, 4, 0],       # side 3-0
    ])
    mesh = trimesh.Trimesh(vertices=verts, faces=faces, process=True)
    if mesh.volume < 0:
        mesh.invert()
    k.node(k.asset(mesh, f'vt_kerb_{name}'), mat, (0.0, 0.0, 0.0), floor=0, role='detail', name=name, owner=owner)


def _add_pillar_lantern(k: SceneKit, cx: float, cy: float, z_base: float, owner: str, power: float = 5.5) -> None:
    """Refined antique-brass & frosted blown-opal heritage pillar lantern crowning a sandstone pier."""
    k.rect((cx - 0.072, cy - 0.072, z_base, cx + 0.072, cy + 0.072, z_base + 0.022), MAT_BRASS_ANTIQUE, 0, 'fixture', owner=owner)
    # Four slender corner brass mullions around warm opal glass core
    for sx in (-0.056, 0.056):
        for sy in (-0.056, 0.056):
            k.rect((cx + sx - 0.008, cy + sy - 0.008, z_base + 0.022, cx + sx + 0.008, cy + sy + 0.008, z_base + 0.190),
                   MAT_BRASS_ANTIQUE, 0, 'fixture', owner=owner)
    k.rect((cx - 0.048, cy - 0.048, z_base + 0.028, cx + 0.048, cy + 0.048, z_base + 0.184), OPAL, 0, 'fixture', owner=owner)
    # Stepped brass heritage hip cap + finial
    k.rect((cx - 0.088, cy - 0.088, z_base + 0.190, cx + 0.088, cy + 0.088, z_base + 0.210), MAT_BRASS_ANTIQUE, 0, 'fixture', owner=owner)
    k.rect((cx - 0.058, cy - 0.058, z_base + 0.210, cx + 0.058, cy + 0.058, z_base + 0.232), MAT_BRASS_ANTIQUE, 0, 'fixture', owner=owner)
    k.node(k.sphere, MAT_BRASS_ANTIQUE, (cx, cy, z_base + 0.246), (0.018, 0.018, 0.022), floor=0, role='fixture', owner=owner)
    k.light((cx, cy, z_base + 0.11), power, '#ffdf9e', 'exterior')


def _add_heritage_wall_lantern(
    k: SceneKit,
    wx: float,
    wy: float,
    wz: float,
    nx: float,
    ny: float,
    owner: str,
    power: float = 6.5,
) -> None:
    """Compact antique-brass & blown-opal heritage bracket wall lantern matching verandah lanterns."""
    # Wall backplate
    tx, ty = -ny, nx
    bp_x = wx + nx * 0.012
    bp_y = wy + ny * 0.012
    k.node(k.cube, MAT_BRASS_ANTIQUE, (bp_x, bp_y, wz + 0.04),
           (0.024 if abs(nx) > 0.5 else 0.072, 0.072 if abs(nx) > 0.5 else 0.024, 0.13),
           floor=0, role='fixture', owner=owner)
    # Horizontal curved arm out to lantern center
    lx = wx + nx * 0.145
    ly = wy + ny * 0.145
    _beam_owned(k, (bp_x, bp_y, wz + 0.065), (lx, ly, wz + 0.085), 0.010, MAT_BRASS_ANTIQUE, 0, 'fixture', owner)
    # Stepped brass shade + blown opal glass globe + bottom brass finial
    _lathe(
        k, (lx, ly, wz - 0.02),
        [(0, 0.072), (0.082, 0.072), (0.082, 0.082), (0.052, 0.104), (0.024, 0.128), (0, 0.128)],
        MAT_BRASS_ANTIQUE, 0, 'fixture', 16, owner,
    )
    k.node(k.sphere, OPAL, (lx, ly, wz - 0.02), (0.058, 0.058, 0.082), floor=0, role='fixture', owner=owner)
    k.node(k.cyl, MAT_BRASS_ANTIQUE, (lx, ly, wz - 0.108), (0.020, 0.020, 0.014), floor=0, role='fixture', owner=owner)
    k.light((lx + nx * 0.04, ly + ny * 0.04, wz - 0.04), power, '#ffdf9e', 'wall')


def _add_heritage_pier(
    k: SceneKit,
    x0: float,
    y0: float,
    x1: float,
    y1: float,
    z_bot: float,
    z_top: float,
    owner: str,
    *,
    with_lantern: bool = True,
    lantern_power: float = 5.5,
) -> None:
    """Crisp bright-white heritage pier over brick-coursed plinth base, with stepped sandstone cap & brass lantern."""
    cx, cy = 0.5 * (x0 + x1), 0.5 * (y0 + y1)
    # 1. Clean crisp bright-white pier base & shaft (zero golden brick plinth!)
    k.rect((x0 - 0.010, y0 - 0.010, z_bot, x1 + 0.010, y1 + 0.010, 0.00), 't12-whitewash', 0, 'plinth', owner=owner)
    # 2. Crisp bright-white pier shaft (z = 0.00 -> cap)
    k.rect((x0, y0, 0.00, x1, y1, z_top - 0.11), 't12-whitewash', 0, 'wall', owner=owner)
    # 3. Crisp coping collar + stepped sandstone heritage cap
    k.rect((x0 - 0.014, y0 - 0.014, z_top - 0.11, x1 + 0.014, y1 + 0.014, z_top - 0.072), 't12-coping', 0, 'coping', owner=owner)
    k.rect((x0 - 0.030, y0 - 0.030, z_top - 0.072, x1 + 0.030, y1 + 0.030, z_top - 0.026), MAT_SANDSTONE, 0, 'coping', owner=owner)
    k.rect((x0 - 0.008, y0 - 0.008, z_top - 0.026, x1 + 0.008, y1 + 0.008, z_top + 0.012), MAT_SANDSTONE_DEEP, 0, 'coping', owner=owner)
    if with_lantern:
        _add_pillar_lantern(k, cx, cy, z_top + 0.012, owner + '/lantern', power=lantern_power)


def _add_vt_nameplate(k: SceneKit) -> None:
    """Carved warm-sandstone recessed plaque with raised antique-brass 'VT 12' on NE pedestrian pier."""
    # East face of t7-east-gate-pier (X ~ 10.25, Y_outer = -0.05)
    cx, y_face, cz = 10.25, -0.052, 0.96
    owner = 'vt-heritage/nameplate'
    k.rb((cx, y_face - 0.012, cz), (0.32, 0.024, 0.24), MAT_SANDSTONE_DEEP, role='detail', owner=owner)
    k.rb((cx, y_face - 0.025, cz), (0.28, 0.010, 0.20), MAT_SANDSTONE, role='detail', owner=owner)
    # Raised antique-brass '12' numerals matching classic villa typography
    for stroke in (
        [(-0.072, 0.044), (-0.040, 0.068), (-0.040, -0.068)],
        [(-0.070, -0.068), (-0.012, -0.068)],
        [(0.014, 0.036), (0.022, 0.056), (0.040, 0.068), (0.068, 0.068), (0.084, 0.054),
         (0.086, 0.026), (0.072, 0.004), (0.014, -0.068), (0.090, -0.068)],
    ):
        mesh = extrude(LineString(stroke).buffer(0.0075, quad_segs=4), 0, 0.007)
        k.node(k.asset(mesh), MAT_BRASS_ANTIQUE, (cx, y_face - 0.030, cz), rot=(math.pi / 2, 0, 0), floor=0, role='detail', owner=owner)


def _add_sandstone_jaali_panel(
    k: SceneKit,
    axis: str,
    span_a: float,
    span_b: float,
    plane_c: float,
    z0: float,
    z1: float,
    owner: str,
) -> None:
    """Real 3D carved warm Jaisalmer sandstone geometric diamond-floral jaali inset inside slim bronze frame.

    axis='x' -> wall runs along X (East boundary, plane_c is Y).
    axis='y' -> wall runs along Y (North boundary, plane_c is X).
    """
    length = abs(span_b - span_a)
    height = z1 - z0
    s_lo = min(span_a, span_b)
    # Slim matte-charcoal perimeter frame
    fw = 0.026
    fd = 0.064
    def _bar(u0: float, u1: float, za: float, zb: float, thick: float, mat: str) -> None:
        if axis == 'x':
            k.rect((u0, plane_c - thick / 2, za, u1, plane_c + thick / 2, zb), mat, 0, 'detail', owner=owner)
        else:
            k.rect((plane_c - thick / 2, u0, za, plane_c + thick / 2, u1, zb), mat, 0, 'detail', owner=owner)

    _bar(s_lo, s_lo + length, z0, z0 + fw, fd, MAT_GATE_CHARCOAL)
    _bar(s_lo, s_lo + length, z1 - fw, z1, fd, MAT_GATE_CHARCOAL)
    _bar(s_lo, s_lo + fw, z0 + fw, z1 - fw, fd, MAT_GATE_CHARCOAL)
    _bar(s_lo + length - fw, s_lo + length, z0 + fw, z1 - fw, fd, MAT_GATE_CHARCOAL)

    # Tileable carved sandstone geometric diamond-lattice cells
    inner_u0, inner_u1 = s_lo + fw, s_lo + length - fw
    inner_z0, inner_z1 = z0 + fw, z1 - fw
    iw, ih = inner_u1 - inner_u0, inner_z1 - inner_z0
    n_cols = max(3, int(round(iw / 0.22)))
    n_rows = max(2, int(round(ih / 0.22)))
    cw, ch = iw / n_cols, ih / n_rows

    # Vertical & horizontal slim sandstone grid dividers
    for ci in range(1, n_cols):
        u = inner_u0 + ci * cw
        _bar(u - 0.008, u + 0.008, inner_z0, inner_z1, 0.036, MAT_SANDSTONE)
    for ri in range(1, n_rows):
        z = inner_z0 + ri * ch
        _bar(inner_u0, inner_u1, z - 0.008, z + 0.008, 0.036, MAT_SANDSTONE)

    # Diagonal carved diamond lattice + central floral boss in each cell (merged into 1 fast Trimesh per panel!)
    meshes: list[trimesh.Trimesh] = []
    for ci in range(n_cols):
        um = inner_u0 + (ci + 0.5) * cw
        hu = 0.48 * cw
        for ri in range(n_rows):
            zm = inner_z0 + (ri + 0.5) * ch
            hz = 0.48 * ch
            diamond_pts = [(um, zm + hz), (um + hu, zm), (um, zm - hz), (um - hu, zm), (um, zm + hz)]
            poly = LineString(diamond_pts).buffer(0.011, join_style=2)
            inner_ring = LineString([
                (um + 0.24 * cw * math.cos(a), zm + 0.24 * ch * math.sin(a))
                for a in np.linspace(0, math.tau, 9)
            ]).buffer(0.009, join_style=2)
            meshes.append(extrude(poly.union(inner_ring), -0.022, 0.022))

    combined = trimesh.util.concatenate(meshes)
    if axis == 'x':
        # 2D (u=X, v=Z) extruded along local Z (= thickness along world Y) -> rotate +90 deg around X
        k.node(k.asset(combined), MAT_SANDSTONE, (0.0, plane_c, 0.0), rot=(math.pi / 2, 0.0, 0.0), floor=0, role='detail', owner=owner)
    else:
        # 2D (u=Y, v=Z) extruded along local Z (= thickness along world X) -> map (u,v,w) -> (w,u,v)
        verts = combined.vertices.copy()
        combined.vertices = np.column_stack([verts[:, 2], verts[:, 0], verts[:, 1]])
        k.node(k.asset(combined), MAT_SANDSTONE, (plane_c, 0.0, 0.0), floor=0, role='detail', owner=owner)


def _add_heritage_boundary_bay(
    k: SceneKit,
    axis: str,
    span_a: float,
    span_b: float,
    plane_c: float,
    owner: str,
    *,
    with_jaali: bool = True,
) -> None:
    """Build one cohesive Subtle Heritage-Modern boundary bay:
    450mm sandstone base plinth + drip molding + warm-ivory plaster wall + carved sandstone jaali
    (or beveled sandstone wainscot molding) + stepped chamfered warm-sandstone coping."""
    s0, s1 = min(span_a, span_b), max(span_a, span_b)
    g = -PLINTH_M

    def _box(u0: float, u1: float, t_lo: float, t_hi: float, za: float, zb: float, mat: str, role: str = 'wall') -> None:
        if axis == 'x':
            k.rect((u0, plane_c + t_lo, za, u1, plane_c + t_hi, zb), mat, 0, role, owner=owner)
        else:
            k.rect((plane_c + t_lo, u0, za, plane_c + t_hi, u1, zb), mat, 0, role, owner=owner)

    # 1. Clean crisp bright-white base straight down to footpath (zero golden brick plinth on East & North!)
    if axis == 'x':
        _box(s0, s1, -0.072, 0.070, g, 0.00, 't12-whitewash', 'plinth')
    else:
        _box(s0, s1, -0.070, 0.072, g, 0.00, 't12-whitewash', 'plinth')

    if with_jaali:
        # Crisp bright-white wall apron below jaali + side cheeks + header beam (exact previous wall color!)
        j_pad = 0.16
        j_z0, j_z1 = 0.62, 1.19
        _box(s0, s1, -0.068, 0.068, 0.00, j_z0, 't12-whitewash', 'wall')
        _box(s0, s0 + j_pad, -0.068, 0.068, j_z0, j_z1, 't12-whitewash', 'wall')
        _box(s1 - j_pad, s1, -0.068, 0.068, j_z0, j_z1, 't12-whitewash', 'wall')
        _box(s0, s1, -0.068, 0.068, j_z1, 1.27, 't12-whitewash', 'wall')
        _add_sandstone_jaali_panel(k, axis, s0 + j_pad, s1 - j_pad, plane_c, j_z0, j_z1, owner + '/jaali')
        # Clean coping cap (white base ledge + subtle sandstone top accent)
        _box(s0 - 0.01, s1 + 0.01, -0.090, 0.082, 1.27, 1.312, 't12-coping', 'coping')
        _box(s0 - 0.01, s1 + 0.01, -0.074, 0.068, 1.312, 1.340, MAT_SANDSTONE, 'coping')
    else:
        # North Verandah parapet: pure smooth crisp bright-white wall on BOTH sides (no golden square borders!)
        _box(s0, s1, -0.072, 0.072, 0.00, 1.18, 't12-whitewash', 'wall')
        _box(s0 - 0.01, s1 + 0.01, -0.096, 0.105, 1.18, 1.235, 't12-coping', 'coping')
        _box(s0 - 0.01, s1 + 0.01, 0.000, 0.088, 1.235, 1.260, MAT_SANDSTONE, 'coping')


def _build_heritage_gate_leaf(
    k: SceneKit,
    axis: str,
    s0: float,
    s1: float,
    plane_c: float,
    z0: float,
    z1: float,
    prefix: str,
    owner: str,
    *,
    with_pull: bool = False,
) -> list[str]:
    """Build one tailored Heritage-Modern gate leaf:
    Solid matte-charcoal mitered-panel lower kick-plate (520mm) + antique-brass mid-rail trim
    + finely spaced horizontal Burma-teak louvers inside a crisp charcoal steel frame."""
    ids: list[str] = []
    u0, u1 = min(s0, s1), max(s0, s1)
    width = u1 - u0
    ft = 0.046  # frame depth
    fw = 0.048  # stile/rail width
    z_mid = z0 + 0.52  # solid charcoal kick-plate height

    def _part(ua: float, ub: float, t_half: float, za: float, zb: float, mat: str, suffix: str) -> None:
        nid = f'{prefix}-{suffix}'
        if axis == 'x':
            k.rect((ua, plane_c - t_half, za, ub, plane_c + t_half, zb), mat, 0, 'gate', nid, owner)
        else:
            k.rect((plane_c - t_half, ua, za, plane_c + t_half, ub, zb), mat, 0, 'gate', nid, owner)
        ids.append(nid)

    # Outer charcoal perimeter frame
    _part(u0, u1, ft / 2, z0, z0 + fw, MAT_GATE_CHARCOAL, 'foot')
    _part(u0, u1, ft / 2, z1 - fw, z1, MAT_GATE_CHARCOAL, 'head')
    _part(u0, u0 + fw, ft / 2, z0 + fw, z1 - fw, MAT_GATE_CHARCOAL, 'stile-a')
    _part(u1 - fw, u1, ft / 2, z0 + fw, z1 - fw, MAT_GATE_CHARCOAL, 'stile-b')

    # Smooth warm off-white linen lower kick-plate (clean minimal panel — zero inner rectangular border!)
    _part(u0 + fw, u1 - fw, 0.011, z0 + fw, z_mid, MAT_GATE_PANEL, 'kick-plate')
    n_sub = 2 if width >= 1.25 else 1
    if n_sub == 2:
        um = 0.5 * (u0 + u1)
        _part(um - 0.022, um + 0.022, ft / 2, z0 + fw, z1 - fw, MAT_GATE_CHARCOAL, 'center-mullion')

    # Mid-rail charcoal bar + antique-brass horizontal highlight strip
    _part(u0 + fw, u1 - fw, ft / 2, z_mid, z_mid + 0.036, MAT_GATE_CHARCOAL, 'mid-rail')
    _part(u0 + fw + 0.02, u1 - fw - 0.02, ft / 2 + 0.004, z_mid + 0.011, z_mid + 0.025, MAT_BRASS_ANTIQUE, 'brass-trim')

    # Finely spaced horizontal warm Burma-teak louvers above mid-rail
    z_louv0 = z_mid + 0.056
    z_louv1 = z1 - fw - 0.020
    n_slats = 10
    step_z = (z_louv1 - z_louv0) / n_slats
    slat_h = step_z * 0.66
    for ri in range(n_slats):
        zb = z_louv0 + ri * step_z
        _part(u0 + fw + 0.006, u1 - fw - 0.006, 0.013, zb, zb + slat_h, TEAK, f'slat-{ri}')

    if with_pull:
        pu = u0 + fw + 0.075
        _part(pu - 0.012, pu + 0.012, ft / 2 + 0.026, z_mid - 0.14, z_mid + 0.34, MAT_BRASS_ANTIQUE, 'pull')
    return ids


def _make_fluted_urn_asset(k: SceneKit) -> str:
    """Classic heritage fluted sandstone/terracotta urn mesh."""
    prof = [
        (0.0, 0.0), (0.135, 0.0), (0.142, 0.038), (0.105, 0.075), (0.100, 0.125),
        (0.165, 0.210), (0.205, 0.310), (0.192, 0.390), (0.158, 0.435),
        (0.186, 0.470), (0.156, 0.470), (0.142, 0.420), (0.0, 0.420),
    ]
    return k.asset(trimesh.creation.revolve(prof, sections=24), 'vt_heritage_fluted_urn', smooth=True)


def _add_corbelled_window_surround(
    k: SceneKit,
    axis: str,
    u0: float,
    u1: float,
    face_c: float,
    out_sign: float,
    sill_z: float,
    head_z: float,
    owner: str,
) -> None:
    """Subtle traditional molded Jaisalmer sandstone window architrave, twin carved sill corbels,
    and stepped sandstone chhajja brow hood with hidden warm 2700K under-hood LED glow."""
    u_lo, u_hi = min(u0, u1), max(u0, u1)
    c0 = face_c

    def _strip(ua: float, ub: float, d_near: float, d_far: float, za: float, zb: float, mat: str, role: str = 'detail') -> None:
        t0 = c0 + out_sign * d_near
        t1 = c0 + out_sign * d_far
        t_lo, t_hi = min(t0, t1), max(t0, t1)
        if axis == 'y':  # Kitchen wall (spans Y, face along X)
            k.rect((t_lo, ua, za, t_hi, ub, zb), mat, 0, role, owner=owner)
        else:            # ICU wall (spans X, face along Y)
            k.rect((ua, t_lo, za, ub, t_hi, zb), mat, 0, role, owner=owner)

    # Side molded sandstone jamb casings
    cw = 0.088
    _strip(u_lo - cw, u_lo, 0.0, 0.042, sill_z - 0.055, head_z + 0.055, MAT_SANDSTONE)
    _strip(u_hi, u_hi + cw, 0.0, 0.042, sill_z - 0.055, head_z + 0.055, MAT_SANDSTONE)
    # Projecting honed sandstone sill ledge + twin traditional stepped corbel brackets underneath
    _strip(u_lo - cw - 0.035, u_hi + cw + 0.035, 0.0, 0.095, sill_z - 0.062, sill_z, MAT_SANDSTONE_DEEP)
    for uc in (u_lo - 0.02, u_hi + 0.02):
        _strip(uc - 0.042, uc + 0.042, 0.0, 0.082, sill_z - 0.135, sill_z - 0.062, MAT_SANDSTONE)
        _strip(uc - 0.032, uc + 0.032, 0.0, 0.052, sill_z - 0.190, sill_z - 0.135, MAT_SANDSTONE_DEEP)
    # Stepped traditional sandstone chhajja brow hood + concealed warm LED wash strip
    _strip(u_lo - cw - 0.04, u_hi + cw + 0.04, 0.0, 0.075, head_z, head_z + 0.058, MAT_SANDSTONE)
    _strip(u_lo - cw - 0.08, u_hi + cw + 0.08, 0.0, 0.155, head_z + 0.058, head_z + 0.108, MAT_SANDSTONE_DEEP)
    _strip(u_lo - cw - 0.04, u_hi + cw + 0.04, 0.0, 0.120, head_z + 0.108, head_z + 0.136, MAT_SANDSTONE)
    _strip(u_lo, u_hi, 0.042, 0.074, head_z + 0.044, head_z + 0.056, 'cove_led_warm', 'cove')


def build_vt_heritage_ground_exterior(k: SceneKit, scene: dict, H: float) -> None:
    """Build Villa Tirumala's unified Subtle Heritage-Modern North & East boundary walls,
    two-tone piers & antique-brass pillar lanterns, interactive charcoal/teak gates,
    LED-lit honed-limestone steps, charcoal ramp kerbs, street curbed beds, and Car Porch craft."""
    register_vt_heritage_materials(scene)
    harmonize_existing_porch_and_verandah_steps(k, scene)

    g = -PLINTH_M
    W_m = 40.0 * FT_M  # 12.192 m (North boundary y_ft = 0)
    urn_asset = _make_fluted_urn_asset(k)
    veg_seed = 4120

    def _grow(ident: str, x_m: float, y_m: float, z_m: float, species: str, scale: float, colour: str | None = None) -> None:
        nonlocal veg_seed
        rec = dict(
            id='vt_her_' + ident, species=species, floor=0, scale=scale, seed=veg_seed,
            position=[round(x_m, 4), round(y_m, 4), round(z_m, 4)],
        )
        if colour:
            rec['options'] = {'color': colour}
        k.vegetation.append(rec)
        veg_seed += 1

    # ------------------------------------------------------------------
    # 1. STATELY TWO-TONE HERITAGE GATE PIERS & BOUNDARY PIERS
    # ------------------------------------------------------------------
    # East boundary piers (aligned strictly to exact T12 gate openings!)
    east_piers = [
        ('vt-pier-ne-corner', 11.52, -0.04, 12.23, 0.17, True, 6.0),
        ('vt-pier-east-walk', 10.06, -0.04, 10.44, 0.17, True, 6.0),
        ('vt-pier-east-slide-s', 5.53, -0.04, 6.03, 0.17, True, 5.5),
        ('vt-pier-east-mid-1', 3.68, -0.04, 3.96, 0.15, True, 4.8),
        ('vt-pier-east-mid-2', 1.84, -0.04, 2.12, 0.15, True, 4.8),
        ('vt-pier-se-end', 0.00, -0.04, 0.28, 0.15, True, 4.5),
    ]
    for own, x0, y0, x1, y1, lan, pw in east_piers:
        _add_heritage_pier(k, x0, y0, x1, y1, g, 1.44, own, with_lantern=lan, lantern_power=pw)
    _add_vt_nameplate(k)

    # North boundary piers (West car-gate pier + 3 gully piers, clear of verandah colonnade columns!)
    north_piers = [
        ('vt-pier-north-gate-w', 12.03, 3.19, 12.23, 3.36, True, 6.0),
        ('vt-pier-north-gully-1', 12.03, 10.48, 12.23, 10.76, True, 4.8),
        ('vt-pier-north-gully-2', 12.03, 12.76, 12.23, 13.04, True, 4.8),
        ('vt-pier-nw-corner', 12.03, 14.96, 12.24, 15.24, True, 4.8),
    ]
    for own, x0, y0, x1, y1, lan, pw in north_piers:
        _add_heritage_pier(k, x0, y0, x1, y1, g, 1.44, own, with_lantern=lan, lantern_power=pw)

    # ------------------------------------------------------------------
    # 2. UNIFIED CARVED SANDSTONE JAALI BOUNDARY BAYS (EAST + NORTH GULLY)
    #    & BEVELED SANDSTONE WAINSCOT NORTH VERANDAH PARAPET
    # ------------------------------------------------------------------
    # East compound wall (3 equal carved sandstone jaali bays between piers, plane_c Y = 0.055)
    for bi, (xa, xb) in enumerate(((0.28, 1.84), (2.12, 3.68), (3.96, 5.53))):
        _add_heritage_boundary_bay(k, 'x', xa, xb, 0.055, f'vt-heritage/east-bay-{bi}', with_jaali=True)

    # North gully compound wall (3 matching carved sandstone jaali bays starting flush against col-0 at Y=8.33!)
    for bi, (ya, yb) in enumerate(((8.33, 10.48), (10.76, 12.76), (13.04, 14.96))):
        _add_heritage_boundary_bay(k, 'y', ya, yb, 12.13, f'vt-heritage/north-gully-bay-{bi}', with_jaali=True)
    # Subtle antique-brass heritage wall sconces on North gully intermediate piers
    for si, ym in enumerate((10.62, 12.90)):
        _add_heritage_wall_lantern(k, 12.23, ym, 0.96, 1.0, 0.0, f'vt-heritage/north-pier-sconce-{si}', power=4.5)

    # North Verandah outer parapet (3 calm recessed wainscot bays strictly between verandah columns!)
    # Verandah columns sit at Y = 3.505 (col-3), 4.953 (col-2), 6.629 (col-1), 8.184 (col-0)
    for bi, (ya, yb) in enumerate(((3.65, 4.81), (5.10, 6.48), (6.77, 8.04))):
        _add_heritage_boundary_bay(k, 'y', ya, yb, 12.13, f'vt-heritage/north-verandah-bay-{bi}', with_jaali=False)
        # Subtle restrained ferns & soft white/blush blossoms tucked cleanly onto outer coping ledge
        ym = 0.5 * (ya + yb)
        k.rect((12.11, ya + 0.14, 1.245, 12.21, yb - 0.14, 1.272), 'va-lawn-soil', 0, 'landscape', owner=f'vt-heritage/ver-ledge-{bi}')
        _grow(f'ver_ledge_grass_a_{bi}', 12.16, ym - 0.24, 1.27, 'grass_ornamental', 0.28)
        _grow(f'ver_ledge_rose_{bi}', 12.16, ym, 1.27, 'rose_bush', 0.34, 'white' if bi != 1 else 'pink')
        _grow(f'ver_ledge_grass_b_{bi}', 12.16, ym + 0.24, 1.27, 'grass_ornamental', 0.28)
    # Short plinth filler under the 4 verandah column shoes (clean crisp white matching boundary wall!)
    for ci, yc in enumerate((3.505, 4.953, 6.629, 8.184)):
        k.rect((12.06, yc - 0.16, g, 12.208, yc + 0.16, 0.00), 't12-whitewash', 0, 'plinth', owner=f'vt-heritage/ver-col-plinth-{ci}')

    # ------------------------------------------------------------------
    # 3. ALL 3 INTERACTIVE HERITAGE-MODERN GATES (100% OPENABLE VIA F/HUD!)
    # ------------------------------------------------------------------
    esg_ids = _build_heritage_gate_leaf(
        k, 'x', 6.035, 10.058, 0.185, PORCH_Z + 0.025, 1.300,
        'east-sliding-car-gate', 'east-sliding-car-gate-leaf',
    )
    ewg_ids = _build_heritage_gate_leaf(
        k, 'x', 10.440, 11.500, 0.085, PORCH_Z + 0.030, 1.280,
        'east-walk-gate-leaf-0', 'east-walk-gate-leaf-0', with_pull=True,
    )
    ng0_ids = _build_heritage_gate_leaf(
        k, 'y', 0.170, 1.660, 12.143, PORCH_Z + 0.025, 1.300,
        'north-vehicle-gate-leaf-0', 'north-vehicle-gate-leaf-0',
    )
    ng1_ids = _build_heritage_gate_leaf(
        k, 'y', 1.690, 3.180, 12.143, PORCH_Z + 0.025, 1.300,
        'north-vehicle-gate-leaf-1', 'north-vehicle-gate-leaf-1',
    )
    # Rebind scene['gate_model'] to the exact new leaf IDs so OpeningController animates cleanly
    gate_id_map = {
        'east-sliding-car-gate': [esg_ids],
        'east-walk-gate': [ewg_ids],
        'north-vehicle-gate': [ng0_ids, ng1_ids],
    }
    for gm in scene.get('gate_model', []):
        if gm['id'] in gate_id_map:
            new_lists = gate_id_map[gm['id']]
            for idx, part in enumerate(gm.get('parts', [])):
                if idx < len(new_lists):
                    part['ids'] = new_lists[idx]

    # ------------------------------------------------------------------
    # 4. FLOATING LED-LIT HONED-LIMESTONE NE PEDESTRIAN STEPS + TWIN ARECA URNS
    # ------------------------------------------------------------------
    # Rising cleanly from footpath (g + 0.036 = -0.564 m) to car porch (-0.220 m) across Y = -0.94..+0.09 m
    step_specs = [
        (-0.94, -0.58, g + 0.036, -0.452),
        (-0.62, -0.26, -0.452, -0.336),
        (-0.30, +0.09, -0.336, PORCH_Z),
    ]
    sx0, sx1 = 10.424, 11.521
    for si, (ya, yb, za, zb) in enumerate(step_specs):
        # Recessed dark charcoal shadow riser
        k.rect((sx0 + 0.02, ya + 0.038, za, sx1 - 0.02, yb, zb - 0.042), MAT_STEP_RISER, 0, 'step', f'vt-ne-step-riser-{si}', 'east-pedestrian-gate')
        # Cantilevered bullnose honed warm-limestone tread
        k.rect((sx0, ya, zb - 0.042, sx1, yb, zb), MAT_STEP_LIMESTONE, 0, 'step', f'vt-ne-step-tread-{si}', 'east-pedestrian-gate')
        # Concealed warm 2700K under-tread LED glow strip
        k.rect((sx0 + 0.05, ya + 0.014, zb - 0.052, sx1 - 0.05, ya + 0.036, zb - 0.042), 'cove_led_warm', 0, 'cove', f'vt-ne-step-led-{si}', 'east-pedestrian-gate')

    # Twin classic fluted terracotta/sandstone urns with compact Areca palms flanking NE pedestrian steps
    for ui, ux_m in enumerate((10.15, 11.80)):
        uy_m = -0.32
        k.node(urn_asset, MAT_URN_TERRACOTTA, (ux_m, uy_m, g + 0.036), (0.86, 0.86, 0.86), floor=0, role='landscape', owner=f'vt-heritage/ne-urn-{ui}')
        k.obstacle(box(ux_m - 0.19, uy_m - 0.19, ux_m + 0.19, uy_m + 0.19), 0, f'vt-heritage/ne-urn-{ui}')
        _grow(f'ne_step_palm_{ui}', ux_m, uy_m, g + 0.39, 'areca', 0.45)

    # ------------------------------------------------------------------
    # 5. CHARCOAL GRANITE SLOPED SIDE KERBS FOR BOTH VEHICLE RAMPS
    #    (STRICTLY ZERO CHANGE to t12-flagstone Car Porch & Ramp pavers!)
    # ------------------------------------------------------------------
    kw = 0.135  # 135 mm architectural granite kerb width
    z_hi = PORCH_Z + 0.014
    z_lo = g + 0.036 + 0.014
    # North Vehicle Ramp kerbs (X: 12.192 -> 13.572, Y edges at 0.1524 & 3.2004, grounded solid to footpath!)
    for side_i, (ya, yb) in enumerate(((0.1524 - kw, 0.1524), (3.2004, 3.2004 + kw))):
        _add_sloped_kerb(
            k,
            [(W_m, ya, z_hi), (W_m, yb, z_hi), (W_m + 1.38, yb, z_lo), (W_m + 1.38, ya, z_lo)],
            g + 0.02, MAT_RAMP_KERB, f'north-ramp-kerb-{side_i}', 'vt-heritage/ramp-kerbs',
        )
    # East Vehicle Ramp kerbs (Y: 0.14 -> -1.25, X edges at 6.035 & 10.058, grounded solid to footpath!)
    for side_i, (xa, xb) in enumerate(((6.035 - kw, 6.035), (10.058, 10.058 + kw))):
        _add_sloped_kerb(
            k,
            [(xa, 0.14, z_hi), (xb, 0.14, z_hi), (xb, -1.25, z_lo), (xa, -1.25, z_lo)],
            g + 0.02, MAT_RAMP_KERB, f'east-ramp-kerb-{side_i}', 'vt-heritage/ramp-kerbs',
        )

    # ------------------------------------------------------------------
    # 6. ORIGINAL LUSH STREET VERGE & POTS PRESERVED ALONG EAST & NORTH WALLS
    #    (Rendered via context.js `gardenFrontage` + Tirumala 12 ground verge flowers & pots!)
    # ------------------------------------------------------------------

    # ------------------------------------------------------------------
    # 7. CAR PORCH INTERIOR & KITCHEN END WALL SUBTLE HERITAGE CRAFT
    # ------------------------------------------------------------------
    # Kitchen end wall north face: X = 5.546 m, Y = [0.914, 3.293] (x_ft = 39.2..47.0)
    # Home ICU east face:          Y = 3.293 m, X = [5.546, 9.449] (y_ft = 9.0..21.8)
    k_face_x = 5.546
    i_face_y = 3.293
    dado_top = 0.56  # 780 mm above PORCH_Z (-0.220 m), well below ICU (0.80 m) & Kitchen (1.00 m) sills

    # i) Continuous honed warm Jaisalmer sandstone wainscoting dado + molded chair-rail cap
    k.rect((k_face_x, 0.914, PORCH_Z, k_face_x + 0.030, i_face_y + 0.005, dado_top), MAT_SANDSTONE, 0, 'detail', 'vt-porch/kitchen-dado', 'vt-heritage/porch-dado')
    k.rect((k_face_x, 0.910, dado_top, k_face_x + 0.048, i_face_y + 0.005, dado_top + 0.046), MAT_SANDSTONE_DEEP, 0, 'detail', 'vt-porch/kitchen-chair-rail', 'vt-heritage/porch-dado')

    k.rect((k_face_x, i_face_y - 0.030, PORCH_Z, 9.449, i_face_y, dado_top), MAT_SANDSTONE, 0, 'detail', 'vt-porch/icu-dado', 'vt-heritage/porch-dado')
    k.rect((k_face_x, i_face_y - 0.048, dado_top, 9.455, i_face_y, dado_top + 0.046), MAT_SANDSTONE_DEEP, 0, 'detail', 'vt-porch/icu-chair-rail', 'vt-heritage/porch-dado')

    # ii) Molded traditional sandstone corbelled window surrounds + stepped chhajja brow hoods
    #     Kitchen porch window: Y = [1.173, 2.667], sill = 1.000, head = 2.420 (outward +X)
    _add_corbelled_window_surround(k, 'y', 1.173, 2.667, k_face_x, +1.0, 1.000, 2.420, 'vt-heritage/kitchen-window-trim')
    #     Home ICU east window: X = [5.867, 8.610], sill = 0.800, head = 2.450 (outward -Y)
    _add_corbelled_window_surround(k, 'x', 5.867, 8.610, i_face_y, -1.0, 0.800, 2.450, 'vt-heritage/icu-window-trim')

    # iii) Matching Antique-Brass & Blown-Opal Heritage Wall Lanterns inside Car Porch + NE Verandah wall
    #      Flanking kitchen porch window (at Y = 1.01 & Y = 2.94), ICU window (at X = 9.04) & NE verandah behind swing
    _add_heritage_wall_lantern(k, k_face_x, 1.01, 1.84, +1.0, 0.0, 'vt-heritage/porch-lantern-k-e', power=6.5)
    _add_heritage_wall_lantern(k, k_face_x, 2.94, 1.84, +1.0, 0.0, 'vt-heritage/porch-lantern-k-w', power=6.5)
    _add_heritage_wall_lantern(k, 9.04, i_face_y, 1.84, 0.0, -1.0, 'vt-heritage/porch-lantern-icu-n', power=6.5)
    _add_heritage_wall_lantern(k, 9.52, 4.10, 1.84, +1.0, 0.0, 'vt-heritage/verandah-lantern-ne', power=5.5)

    # iv) Subtle recessed warm-ivory plaster molding frames around the porch wall lanterns
    for ly_c in (2.94,):
        for za, zb in ((1.02, 1.045), (2.40, 2.425)):
            k.rect((k_face_x, ly_c - 0.16, za, k_face_x + 0.018, ly_c + 0.16, zb), MAT_SANDSTONE, 0, 'detail', owner='vt-heritage/kitchen-panel')
        for ya, yb in ((ly_c - 0.16, ly_c - 0.135), (ly_c + 0.135, ly_c + 0.16)):
            k.rect((k_face_x, ya, 1.045, k_face_x + 0.018, yb, 2.40), MAT_SANDSTONE, 0, 'detail', owner='vt-heritage/kitchen-panel')

    # v) Soft warm 2700K ceiling-junction LED cove wash along Kitchen & ICU wall heads under slatted teak soffit
    k.rect((k_face_x + 0.008, 0.96, H - 0.225, k_face_x + 0.036, i_face_y - 0.06, H - 0.205), 'cove_led_warm', 0, 'cove', 'vt-porch/kitchen-cove-led', 'vt-heritage/porch-cove')
    k.rect((k_face_x + 0.06, i_face_y - 0.036, H - 0.225, 9.40, i_face_y - 0.008, H - 0.205), 'cove_led_warm', 0, 'cove', 'vt-porch/icu-cove-led', 'vt-heritage/porch-cove')

    # vi) One single sculpted fluted terracotta/sandstone urn with compact shade palm in SW inner porch corner
    #     Tucked neatly at (X = 5.82, Y = 3.01) -> x_ft = 40.12', y_ft = 20.90' (100% clear of sedan & East gully!)
    ux_p, uy_p = 5.82, 3.01
    k.node(urn_asset, MAT_URN_TERRACOTTA, (ux_p, uy_p, PORCH_Z), (0.82, 0.82, 0.82), floor=0, role='landscape', owner='vt-heritage/porch-corner-urn')
    k.obstacle(box(ux_p - 0.18, uy_p - 0.18, ux_p + 0.18, uy_p + 0.18), 0, 'vt-heritage/porch-corner-urn')
    _grow('porch_corner_palm', ux_p, uy_p, PORCH_Z + 0.35, 'areca', 0.44)
