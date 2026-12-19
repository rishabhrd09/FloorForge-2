"""Deterministic single-source-of-truth masterplan for Villa Lago (Bungalow Lake City).

All coordinates are in FloorForge Z-up plan metres (+X East, +Y North, +Z Up), anchored on
the enterable Flagship Bungalow (Villa Aurelia) whose main house footprint sits on
[0, 19.812] x [0, 19.812] with ground level g = -0.60 m and ground-floor plinth at z = 0.00 m.

Three.js viewer space maps (x, y, z) -> (x, z, -y).

Provides:
  - build_lake_city_spec(): complete JSON-serializable declarative payload written to
    scene['lakeCityWorld'] so the Three.js generator, Python tests, and SVG masterplan sheet
    all read identical validated geometry.
  - validate_lake_city_spec(spec): strict Shapely checks ensuring zero overlap between villas,
    water bodies, piazzas, and signature districts, verified zero-car/road invariants, connected
    pedestrian/Activa path network, and clear Kawaguchiko mirror-lake sightline.
  - masterplan_svg(spec): clean publication-quality vector city map for DESIGN_GUIDE / sheets.
"""
from __future__ import annotations

import math
from typing import Any

from shapely.geometry import LineString, Point, Polygon, box

GROUND_Z = -0.60
LAKE_WATER_Z = -1.35
LAKE_BED_Z = -3.70
POND_WATER_Z = -1.08
POND_BED_Z = -2.15
POCKET_WATER_Z = -0.94

# Shared warm-ivory + whispered European sunlit plaster palette harmonized with Bungalow Part 2.
WALL_TONES = (
    'ivory',      # #f4f1ea (exact BP2 anchor)
    'cream',      # #efe8db
    'sand',       # #e9decb
    'parchment',  # #ead8be
    'blush',      # #efe2d7 (whisper limestone blush — zero loud pink)
    'sage',       # #e7ece4 (pale sage-ivory)
)


def _ellipse_poly(cx: float, cy: float, rx: float, ry: float, n: int = 36,
                  wobble: tuple[tuple[int, float, float], ...] = (), rot: float = 0.0) -> list[list[float]]:
    """Build a smooth organic closed polygon (without duplicating final point)."""
    cr, sr = math.cos(rot), math.sin(rot)
    pts: list[list[float]] = []
    for i in range(n):
        a = (i / n) * math.tau
        r_mod = 1.0
        for freq, amp, phase in wobble:
            r_mod += amp * math.sin(freq * a + phase)
        lx = math.cos(a) * rx * r_mod
        ly = math.sin(a) * ry * r_mod
        x = cx + lx * cr - ly * sr
        y = cy + lx * sr + ly * cr
        pts.append([round(x, 2), round(y, 2)])
    return pts


def _catmull_rom_closed(ctrl: list[tuple[float, float]], segs: int = 6) -> list[list[float]]:
    n = len(ctrl)
    out: list[list[float]] = []
    for i in range(n):
        p0 = ctrl[(i - 1) % n]
        p1 = ctrl[i]
        p2 = ctrl[(i + 1) % n]
        p3 = ctrl[(i + 2) % n]
        for s in range(segs):
            t = s / segs
            t2, t3 = t * t, t * t * t
            x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t
                       + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
                       + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
            y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t
                       + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
                       + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
            out.append([round(x, 2), round(y, 2)])
    return out


def _catmull_rom_open(ctrl: list[tuple[float, float]], segs: int = 8) -> list[list[float]]:
    if len(ctrl) < 2:
        return [[round(p[0], 2), round(p[1], 2)] for p in ctrl]
    pts = [ctrl[0]] + list(ctrl) + [ctrl[-1]]
    out: list[list[float]] = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[i + 1], pts[i + 2]
        for s in range(segs):
            t = s / segs
            t2, t3 = t * t, t * t * t
            x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t
                       + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
                       + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
            y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t
                       + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
                       + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
            out.append([round(x, 2), round(y, 2)])
    out.append([round(ctrl[-1][0], 2), round(ctrl[-1][1], 2)])
    return out


def _villa_box(v: dict[str, Any]) -> Polygon:
    cx, cy = v['center']
    w, d = v['size']
    yaw = v.get('yaw', 0.0)
    hw, hd = w * 0.5, d * 0.5
    c, s = math.cos(yaw), math.sin(yaw)
    corners = [(-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd)]
    return Polygon([(cx + lx * c - ly * s, cy + lx * s + ly * c) for lx, ly in corners])


def build_lake_city_spec() -> dict[str, Any]:
    """Return the complete validated Villa Lago declarative world specification."""
    # ---- 1. Lago Sereno (Grand Central Mirror Lake, ~286 x 106 m) ----
    # North shore sits neatly along y ~ -24..-27 (facing the Grand Promenade at y ~ -19.5),
    # curving organically around Punta Bellagio peninsula and Spiaggia di Cristallo east cove.
    lake_ctrl = [
        (-134, -42), (-124, -27), (-94, -25), (-68, -26),
        (-42, -24), (-12, -24), (10, -24), (38, -24),
        (68, -25), (102, -26), (132, -32), (146, -54),
        (144, -84), (130, -112), (98, -124), (58, -126),
        (12, -124), (-34, -126), (-78, -124), (-114, -112),
        (-136, -86),
    ]
    lake_poly = _catmull_rom_closed(lake_ctrl, segs=5)

    # ---- 2. Peninsula & Islands inside Lago Sereno ----
    # Punta Bellagio (Zell am See inspired grand garden promontory anchored to north shore near x=-72)
    peninsula_poly = _catmull_rom_closed([
        (-86, -21), (-58, -21), (-56, -42), (-58, -60),
        (-72, -68), (-86, -60), (-88, -42),
    ], segs=4)

    # Isola dei Fiori (central fairytale island centered at (10, -70), 36 x 26 m)
    isola_poly = _ellipse_poly(
        10.0, -70.0, 18.0, 13.0, n=36,
        wobble=((2, 0.04, 0.3), (3, 0.03, 1.1)),
    )

    # Isole Cipressi (slender Lake Maggiore/Como cypress stone spits in glowing turquoise shallows)
    cypress_islet_1 = _ellipse_poly(
        68.0, -68.0, 13.5, 6.8, n=28,
        wobble=((2, 0.05, 0.5),), rot=0.18,
    )
    cypress_islet_2 = _ellipse_poly(
        100.0, -78.0, 11.5, 5.4, n=28,
        wobble=((3, 0.04, 0.9),), rot=-0.24,
    )

    # Spiaggia di Cristallo (shallow crescent crystal & river-pebble beach reaching up to Pebble-Cove Bungalow's open garden!)
    pebble_cove_poly = _catmull_rom_closed([
        (108, -25), (126, -27), (138, -31), (144, -44),
        (136, -54), (124, -42), (108, -35),
    ], segs=4)

    # ---- 3. Four Named Major Ponds ----
    major_ponds = [
        {
            'id': 'east-lily-pond',
            'name': 'East Lily & Lotus Pond',
            'center': [78.0, 26.0],
            'waterZ': POND_WATER_Z,
            'bedZ': POND_BED_Z,
            'style': 'lotus',
            'floatingLanterns': True,
            'polygon': _ellipse_poly(78.0, 26.0, 16.5, 11.2, n=32, wobble=((2, 0.07, 0.4), (3, 0.05, 1.9))),
            'steppingStones': [
                [66.5, 25.0], [68.8, 25.4], [71.1, 25.9], [73.4, 26.2],
                [75.8, 26.4], [78.1, 26.1], [80.4, 25.8], [82.8, 25.9],
                [85.2, 26.1], [87.6, 26.0], [90.0, 25.8],
            ],
        },
        {
            'id': 'west-mirror-pond',
            'name': 'West Mirror Reflection Pond',
            'center': [-96.0, 26.0],
            'waterZ': POND_WATER_Z,
            'bedZ': POND_BED_Z,
            'style': 'mirror',
            'floatingLanterns': True,
            'polygon': _ellipse_poly(-96.0, 26.0, 14.5, 10.2, n=32, wobble=((2, 0.05, 0.1), (4, 0.03, 0.7))),
            'steppingStones': [],
        },
        {
            'id': 'forest-spring-pond',
            'name': 'NE Forest Spring Pond',
            'center': [58.0, 100.0],
            'waterZ': 0.28,
            'bedZ': -0.85,
            'style': 'emerald_spring',
            'waterfall': [58.0, 111.5, 3.4],
            'floatingLanterns': True,
            'polygon': _ellipse_poly(58.0, 100.0, 15.8, 10.6, n=32, wobble=((3, 0.08, 0.6), (2, 0.05, 2.2))),
            'steppingStones': [
                [46.0, 96.2], [48.2, 95.3], [50.4, 94.6], [52.6, 94.3], [54.8, 94.4],
            ],
        },
        {
            'id': 'south-cove-lagoon',
            'name': 'South Cove Botanical Lagoon',
            'center': [-18.0, -158.0],
            'waterZ': LAKE_WATER_Z + 0.12,
            'bedZ': -2.35,
            'style': 'botanical',
            'floatingLanterns': True,
            'polygon': _ellipse_poly(-18.0, -158.0, 19.5, 9.6, n=32, wobble=((2, 0.06, 0.2), (3, 0.05, 1.4))),
            'steppingStones': [],
        },
        {
            'id': 'surya-mahal-sarovar',
            'name': 'Surya Mahal Private Royal Lake',
            'center': [104.5, 0.0],
            'waterZ': POND_WATER_Z,
            'bedZ': -2.65,
            'style': 'mahal_sarovar',
            'floatingLanterns': True,
            # Regal rounded-basin Mughal/Rajput Sarovar whose East shoreline (x ~ 120.4, y = -9.5..+10.8) kisses the 3-Tier Internal Jharna directly!
            'polygon': _catmull_rom_closed([
                (92.0, -10.8), (104.5, -11.2), (118.2, -10.8),
                (120.6, -6.5), (120.8, 0.5), (120.6, 8.2), (119.2, 11.2),
                (108.0, 11.6), (95.5, 10.6),
                (89.8, 6.2), (89.5, -1.5), (90.0, -7.8),
            ], segs=4),
            'steppingStones': [],
        },
    ]

    # ---- 4. Five Shared Pocket Garden Ponds Inside Zero-Boundary Bungalow Clusters ----
    pocket_ponds = [
        {
            'id': 'pocket-hero-east',
            'name': 'Villa Aurelia East Lotus Pocket Pond',
            'center': [31.5, 11.5],
            'waterZ': POCKET_WATER_Z,
            'bedZ': -1.65,
            'polygon': _ellipse_poly(31.5, 11.5, 5.2, 3.8, n=22, wobble=((2, 0.08, 0.4),)),
            'deck': [25.6, 11.5, 0.0],
        },
        {
            'id': 'pocket-nw-meadow',
            'name': 'NW Meadow Shared Pocket Pond',
            'center': [-44.0, 56.5],
            'waterZ': 0.18,
            'bedZ': -0.52,
            'polygon': _ellipse_poly(-44.0, 56.5, 6.2, 4.4, n=22, wobble=((3, 0.07, 1.1),)),
            'deck': [-37.2, 56.5, math.pi],
        },
        {
            'id': 'pocket-ne-garden',
            'name': 'NE Garden Shared Pocket Pond',
            'center': [26.0, 62.0],
            'waterZ': 0.18,
            'bedZ': -0.52,
            'polygon': _ellipse_poly(26.0, 62.0, 5.8, 4.2, n=22, wobble=((2, 0.06, 0.8),)),
            'deck': [19.6, 62.0, 0.0],
        },
        {
            'id': 'pocket-far-east',
            'name': 'East Grove Shared Pocket Pond',
            'center': [121.0, 26.5],
            'waterZ': POCKET_WATER_Z,
            'bedZ': -1.65,
            'polygon': _ellipse_poly(121.0, 26.5, 5.4, 3.8, n=22, wobble=((3, 0.06, 0.3),)),
            'deck': [114.6, 26.5, 0.0],
        },
        {
            'id': 'pocket-south-east',
            'name': 'South Hamlet Shared Pocket Pond',
            'center': [75.0, -161.2],
            'waterZ': POCKET_WATER_Z,
            'bedZ': -1.65,
            'polygon': _ellipse_poly(75.0, -161.2, 5.0, 3.6, n=22, wobble=((2, 0.07, 1.4),)),
            'deck': [69.2, -161.2, 0.0],
        },
    ]

    # ---- 5. Meandering Canals & Trickling Stone Garden Rills ----
    canals = [
        {
            'id': 'east-canal',
            'width': 5.8,
            'waterZ': LAKE_WATER_Z + 0.08,
            'upperWaterZ': POND_WATER_Z,
            'weirY': -3.0,
            'points': _catmull_rom_open([(76.2, 16.5), (75.4, 6.0), (76.2, -3.0), (76.6, -12.5), (76.2, -26.5)], segs=5),
        },
        {
            'id': 'west-canal',
            'width': 3.4,
            'waterZ': LAKE_WATER_Z + 0.08,
            'points': _catmull_rom_open([(-96, 17), (-94, 4), (-97, -10), (-95, -26)], segs=5),
        },
        {
            'id': 'south-cove-channel',
            'width': 4.4,
            'waterZ': LAKE_WATER_Z + 0.04,
            'points': _catmull_rom_open([(-18, -124), (-18, -138), (-18, -150)], segs=4),
        },
    ]
    rills = [
        {
            'id': 'rill-hero-to-east',
            'width': 1.25,
            'points': _catmull_rom_open([(36.2, 11.8), (48.0, 14.5), (56.0, 20.0), (63.0, 24.5)], segs=4),
        },
        {
            'id': 'rill-ne-to-east',
            'width': 1.2,
            'points': _catmull_rom_open([(56.0, 90.0), (62.0, 72.0), (70.0, 54.0), (76.0, 36.5)], segs=5),
        },
        {
            'id': 'rill-nw-to-west',
            'width': 1.15,
            'points': _catmull_rom_open([(-50.0, 55.5), (-68.0, 48.0), (-84.0, 34.0)], segs=4),
        },
    ]

    # ---- 6. Four-Tier Car-Free Connected Pathway Network (Zero Asphalt Roads!) ----
    paths = [
        # Tier 1: Grand Lakefront Promenade (Lake Garda porphyry fan-cobble + travertine + BP2 hex inlay)
        {
            'id': 'grand-promenade',
            'tier': 1,
            'surface': 'promenade',
            'width': 4.8,
            'activa': True,
            'points': _catmull_rom_open([
                (-146, -24), (-124, -20), (-95, -19.5), (-72, -19.5),
                (-42, -18.5), (-14, -18.5), (10, -18.5), (38, -18.5),
                (62, -19.2), (96, -20.0), (124, -20.8), (136, -15.5),
            ], segs=5),
        },
        # Tier 1b: South Shore Waterfront Promenade (rideable across twin arched bridges!)
        {
            'id': 'south-promenade',
            'tier': 1,
            'surface': 'promenade',
            'width': 3.8,
            'activa': True,
            'points': _catmull_rom_open([
                (-124, -124), (-92, -132), (-52, -133), (-18, -132),
                (10, -131), (46, -133), (88, -132), (124, -122),
            ], segs=5),
        },
        # Tier 2: Viale Verde — Overarching Neem Tree-Tunnel Greenway (BP2 terracotta hex pavers)
        {
            'id': 'viale-verde',
            'tier': 2,
            'surface': 'hexpaver',
            'width': 3.6,
            'activa': True,
            'treeTunnel': True,
            'points': _catmull_rom_open([
                (-140, 32), (-118, 38), (-82, 41), (-44, 41),
                (-14, 38), (12, 37), (42, 40), (76, 44),
                (110, 40), (134, 32),
            ], segs=5),
        },
        # Tier 2b: Upper Hillside Ramped Boulevard (connects upper villas, Limonaia, Swiss Garden & Hokkaido base)
        {
            'id': 'upper-boulevard',
            'tier': 2,
            'surface': 'hexpaver',
            'width': 3.0,
            'activa': True,
            'points': _catmull_rom_open([
                (-136, 56), (-102, 66), (-64, 72), (-24, 74),
                (14, 74), (52, 74), (92, 72), (132, 56),
            ], segs=5),
        },
        # Tier 2c: Ramped Activa-Rideable West & East Loop Connectors (promenade <-> viale verde <-> upper)
        {
            'id': 'west-loop-connector',
            'tier': 2,
            'surface': 'hexpaver',
            'width': 3.0,
            'activa': True,
            'points': _catmull_rom_open([(-144, -22), (-148, 6), (-146, 32), (-138, 56)], segs=4),
        },
        {
            'id': 'east-loop-connector',
            'tier': 2,
            'surface': 'hexpaver',
            'width': 3.2,
            'activa': True,
            'autumnRoad': True,
            'points': _catmull_rom_open([
                (135.5, -15.8), (138.8, -8.5), (137.8, 2.0), (133.2, 14.0),
                (132.8, 32.0), (133.0, 48.0), (133.0, 56.5),
            ], segs=4),
        },
        # Tier 2d: Central Ramped Activa Connector west of Hero Villa (clean flush T-junction at north promenade curb!)
        {
            'id': 'hero-west-promenade-link',
            'tier': 2,
            'surface': 'hexpaver',
            'width': 2.8,
            'activa': True,
            'points': _catmull_rom_open([(-3.3, -16.1), (-3.3, -6.0), (-5.2, 16.0), (-2.0, 30.0), (4.0, 37.5)], segs=4),
        },
        # Tier 2e: East-Center Ramped Connector (connects Verona Terrace to Viale Verde west of East Canal)
        {
            'id': 'east-center-connector',
            'tier': 2,
            'surface': 'hexpaver',
            'width': 2.6,
            'activa': True,
            'points': _catmull_rom_open([(54, -16.4), (54, 4), (52, 24), (52, 41)], segs=4),
        },
        # Tier 2f: Far-East Lake-to-Viale Connector (skirts west rim of Surya Mahal Private Lake up to Tea Gazebo & Viale Verde!)
        {
            'id': 'far-east-connector',
            'tier': 2,
            'surface': 'hexpaver',
            'width': 2.6,
            'activa': True,
            'points': _catmull_rom_open([(83.2, -17.5), (83.8, -4.0), (88.8, 11.2), (103.5, 25.0), (108.0, 41.0)], segs=4),
        },
        # Tier 2g: West-Side Lake-to-Viale Connector (west of West Mirror Pond — flush T-junction at north curb!)
        {
            'id': 'west-pond-connector',
            'tier': 2,
            'surface': 'hexpaver',
            'width': 2.6,
            'activa': True,
            'points': _catmull_rom_open([(-118, -17.3), (-118, 6), (-118, 38)], segs=4),
        },
        # Tier 2h: Forest Sanctuary Loop Trail (Bosco Smeraldo, sunlit glade, Sakura Halt & NE Spring Pond)
        {
            'id': 'forest-loop-trail',
            'tier': 2,
            'surface': 'gravel',
            'width': 2.6,
            'activa': True,
            'points': _catmull_rom_open([
                (-54, 72), (-46, 94), (-22, 108), (12, 110),
                (38, 104), (48, 86), (26, 74),
            ], segs=5),
        },
        # Tier 3: Punta Bellagio Peninsula Walk (seamless borderless terracotta red hex-pavers)
        {
            'id': 'peninsula-walk',
            'tier': 3,
            'surface': 'hexpaver',
            'width': 2.8,
            'activa': True,
            'points': _catmull_rom_open([(-72, -19.5), (-72, -38), (-72, -62)], segs=4),
        },
        # Tier 3: Borgo Pietra (Alberobello honey-limestone artisan lane)
        {
            'id': 'borgo-pietra-lane',
            'tier': 3,
            'surface': 'flagstone',
            'width': 3.2,
            'activa': True,
            'points': _catmull_rom_open([(-46, -15), (-56, -4), (-66, 6), (-76, 16), (-82, 30)], segs=4),
        },
        # Tier 3: Via del Tramonto (Santorini sunset cobblestone stepped alley — pedestrian)
        {
            'id': 'via-del-tramonto',
            'tier': 3,
            'surface': 'santorini_cobble',
            'width': 2.8,
            'activa': False,
            'points': _catmull_rom_open([(-18, -18), (-16, -2), (-20, 14), (-16, 28), (-18, 39)], segs=4),
        },
        # Tier 3: Sentiero di Bambu (Arashiyama Bamboo Grove corridor)
        {
            'id': 'bamboo-grove-walk',
            'tier': 3,
            'surface': 'raked_gravel',
            'width': 2.5,
            'activa': False,
            'points': _catmull_rom_open([(88, 36), (92, 56), (90, 74), (78, 88), (68, 96)], segs=5),
        },
        # Tier 3: Hero East Pocket-Pond Connector
        {
            'id': 'hero-east-pond-walk',
            'tier': 3,
            'surface': 'hexpaver',
            'width': 2.0,
            'activa': False,
            'points': _catmull_rom_open([(21.8, 11.5), (26.0, 11.5)], segs=2),
        },
        # Tier 3: South Hamlet East-West Rear Garden Walk
        {
            'id': 'south-rear-walk',
            'tier': 3,
            'surface': 'hexpaver',
            'width': 2.4,
            'activa': True,
            'points': _catmull_rom_open([(-108, -168), (-56, -172), (-18, -172), (32, -172), (96, -168)], segs=4),
        },
        # Tier 3: Outer Valley Scenic Lakeshore & Alpine River Loop (strictly dry lakeshore loops meeting bridgeheads cleanly!)
        {
            'id': 'outer-west-lakeshore',
            'tier': 3,
            'surface': 'gravel',
            'width': 2.5,
            'activa': True,
            'points': _catmull_rom_open([
                (-144.0, -22.0), (-170.0, -24.0), (-184.0, -44.0), (-174.0, -60.5), (-161.0, -64.5),
            ], segs=5),
        },
        {
            'id': 'outer-south-sarovar-trail',
            'tier': 3,
            'surface': 'gravel',
            'width': 2.5,
            'activa': True,
            'points': _catmull_rom_open([
                (-124.0, -124.0), (-152.0, -138.0), (-156.0, -162.0), (-124.0, -182.0),
                (-78.0, -182.0), (-31.5, -172.0),
            ], segs=5),
        },
        {
            'id': 'outer-east-brienz-trail',
            'tier': 3,
            'surface': 'gravel',
            'width': 2.5,
            'activa': True,
            'points': _catmull_rom_open([
                (124.0, -122.0), (146.0, -134.0), (160.0, -110.0), (168.0, -82.0), (165.5, -62.5),
            ], segs=5),
        },
        # Tier 4: Intimate Lawn Stepping-Stone Trails (floating limestone pavers in open lawns)
        {
            'id': 'steps-hero-front',
            'tier': 4,
            'surface': 'stepping',
            'width': 1.1,
            'activa': False,
            'points': [[2.63, -13.7], [2.63, -18.5]],
        },
        {
            'id': 'steps-hero-rear',
            'tier': 4,
            'surface': 'stepping',
            'width': 1.1,
            'activa': False,
            'points': [[9.0, 25.5], [9.8, 31.2], [11.0, 37.0]],
        },
        {
            'id': 'steps-pocket-nw',
            'tier': 4,
            'surface': 'stepping',
            'width': 1.0,
            'activa': False,
            'points': [[-44.0, 41.2], [-44.0, 51.8]],
        },
        {
            'id': 'steps-pocket-ne',
            'tier': 4,
            'surface': 'stepping',
            'width': 1.0,
            'activa': False,
            'points': [[26.0, 40.5], [26.0, 57.6]],
        },
        {
            'id': 'steps-swiss-garden',
            'tier': 4,
            'surface': 'stepping',
            'width': 1.1,
            'activa': False,
            'points': [[-10.4, 40.8], [-12.0, 54.0], [-12.0, 73.5]],
        },
    ]

    # ---- 7. European / Dutch / Japanese Bridges & Timber Viewing Piers ----
    bridges = [
        {
            'id': 'bridge-north-island',
            'name': 'North Grand Basalt & Iron Arch Bridge',
            'start': [10.0, -20.9],
            'end': [10.0, -57.2],
            'width': 3.6,
            'baseZ': -0.56,
            'archRise': 1.24,
            'style': 'dutch_italian_basalt',
            'activa': True,
        },
        {
            'id': 'bridge-south-island',
            'name': 'South Grand Basalt & Iron Arch Bridge',
            'start': [10.0, -82.6],
            'end': [10.0, -129.0],
            'width': 3.6,
            'baseZ': -0.56,
            'archRise': 1.24,
            'style': 'dutch_italian_basalt',
            'activa': True,
        },
        {
            'id': 'bridge-cypress-1',
            'name': 'Kyoto Cypress Lagoon Bridge',
            'start': [64.0, -21.2],
            'end': [66.5, -61.5],
            'width': 2.6,
            'baseZ': -0.56,
            'archRise': 0.78,
            'style': 'kyoto_garden',
            'activa': False,
        },
        {
            'id': 'bridge-cypress-2',
            'name': 'Kyoto Lagoon Stepping Bridge',
            'start': [80.0, -69.5],
            'end': [89.5, -75.0],
            'width': 2.2,
            'baseZ': -0.58,
            'archRise': 0.34,
            'style': 'kyoto_garden',
            'activa': False,
        },
        {
            'id': 'bridge-east-canal',
            'name': 'East Canal Dutch Flat Crossing',
            'start': [70.2, -19.4],
            'end': [82.0, -19.6],
            'width': 5.2,
            'baseZ': -0.554,
            'archRise': 0.0,
            'style': 'canal_flush',
            'activa': True,
        },
        {
            'id': 'bridge-west-canal',
            'name': 'West Canal Dutch Flat Crossing',
            'start': [-99.8, -19.5],
            'end': [-90.2, -19.5],
            'width': 5.2,
            'baseZ': -0.554,
            'archRise': 0.0,
            'style': 'canal_flush',
            'activa': True,
        },
        {
            'id': 'bridge-south-cove',
            'name': 'South Cove Venetian Basalt Bridge',
            'start': [-24.0, -132.0],
            'end': [-12.0, -132.0],
            'width': 3.8,
            'baseZ': -0.58,
            'archRise': 0.52,
            'style': 'venetian_basalt',
            'activa': True,
        },
        {
            'id': 'bridge-rill-hero',
            'name': 'Kyoto Lotus Rill Garden Bridge',
            'start': [51.0, 14.0],
            'end': [53.2, 20.5],
            'width': 2.6,
            'baseZ': -0.58,
            'archRise': 0.24,
            'style': 'kyoto_garden',
            'activa': True,
        },
        {
            'id': 'bridge-raj-south',
            'name': 'Raj Niwas South Garden Bridge',
            'start': [-54.0, -112.2],
            'end': [-54.0, -131.6],
            'width': 3.2,
            'baseZ': -0.56,
            'archRise': 1.22,
            'style': 'raj_marble_slate',
            'activa': True,
        },
    ]

    piers = [
        {'id': 'pier-sakura', 'name': 'Kawaguchiko Sakura Pier', 'pos': [36.0, -24.0], 'yaw': 0.0, 'length': 10.5, 'width': 3.4, 'z': -0.82},
        {'id': 'pier-peninsula', 'name': 'Punta Bellagio Riva Pier', 'pos': [-56.0, -49.0], 'yaw': math.pi * 0.5, 'length': 10.0, 'width': 3.2, 'z': -0.82},
        {'id': 'pier-hero', 'name': 'Villa Aurelia Boat Pier', 'pos': [-6.0, -24.0], 'yaw': 0.0, 'length': 9.0, 'width': 3.0, 'z': -0.82},
        {'id': 'pier-south', 'name': 'South Campanile Pier', 'pos': [-42.0, -125.0], 'yaw': math.pi, 'length': 8.5, 'width': 2.8, 'z': -0.82},
        {'id': 'pier-raj-niwas', 'name': 'Raj Niwas Royal Boat Arrival Ghat', 'pos': [-43.0, -79.4], 'yaw': math.pi, 'length': 8.2, 'width': 3.6, 'z': -0.82},
    ]

    # ---- 8. Piazzas & Signature Districts ----
    piazzas = [
        {'id': 'bellagio-piazza', 'name': 'Bellagio Fountain Piazza', 'center': [-42.0, -16.5], 'radius': 9.8, 'fountain': True},
        {'id': 'verona-piazza', 'name': 'Verona Terrace Piazza', 'center': [53.5, -14.5], 'radius': 8.2, 'fountain': False},
        {'id': 'south-campanile-piazza', 'name': 'Piazza del Campanile', 'center': [-42.0, -135.0], 'radius': 7.5, 'fountain': False},
    ]

    districts = {
        'viaDelTramonto': {
            'name': 'Via del Tramonto (Sunset Bougainvillea Alley)',
            'start': [-18.0, -16.0],
            'end': [-18.0, 38.0],
            'width': 2.8,
        },
        'scalinataAzzurra': {
            'name': 'Scalinata Azzurra (Grand Stepped Lake Descent)',
            'x': 44.0,
            'yBottom': -12.0,
            'yTop': 34.0,
            'zBottom': -0.60,
            'zTop': 0.80,
            'width': 3.8,
        },
        'terrazzaInfinito': {
            'name': 'Terrazza Infinito (Panoramic Infinity Pool Lounge)',
            'center': [-36.0, 14.0],
            'size': [16.0, 11.5],
            'z': 2.10,
        },
        'borgoPietra': {
            'name': 'Borgo Pietra (Alberobello Artisan Quarter)',
            'center': [-64.0, 4.0],
            'trulli': [
                {'pos': [-54.5, 4.5], 'r': 3.4, 'h': 5.6},
                {'pos': [-62.0, 12.2], 'r': 3.9, 'h': 6.3},
                {'pos': [-71.5, 5.2], 'r': 3.2, 'h': 5.3},
            ],
            'wovenAlley': [[-48.5, -11.5], [-59.5, -0.5]],
        },
        'oliveSculptureLawn': {
            'name': 'Cloud-Pruned Olive Sculpture Lawn',
            'center': [59.5, -4.5],
            'radius': 6.2,
        },
        'amphitheatre': {
            'name': 'Lakeside Sunset Amphitheatre Steps',
            'center': [24.0, -21.8],
            'width': 13.0,
            'tiers': 4,
        },
        'swissGarden': {
            'name': 'Swiss Cottage Rose & Herb Garden',
            'center': [-12.0, 56.0],
            'size': [15.0, 13.0],
        },
        'limonaia': {
            'name': 'Lake Garda Glass Limonaia (Lemon Orangery)',
            'center': [5.5, 57.5],
            'size': [11.5, 6.8],
            'yaw': 0.0,
        },
        'hokkaidoHill': {
            'name': 'Collina dei Fiori (Hokkaido Terraced Flower Hills)',
            'x0': -142.0,
            'x1': -68.0,
            'y0': 74.0,
            'y1': 118.0,
            'zBase': 0.70,
            'zTop': 8.40,
            'stairX': -104.0,
        },
        'readingGlade': {
            'name': 'Bosco Smeraldo Sunlit Reading Glade',
            'center': [10.0, 102.0],
            'radius': 8.5,
        },
        'sakuraTram': {
            'name': 'Ferrovia dei Ciliegi (Sakura Scenic Tramway)',
            'enabled': True,
            'stationPos': [-18.0, 118.5],
            'stationZ': 1.45,
            'trackPoints': _catmull_rom_open([
                (-172, 132), (-128, 126), (-74, 122), (-18, 121.5),
                (38, 122), (96, 126), (168, 134),
            ], segs=8),
        },
    }

    # ---- 9. Civic & Romantic Landmarks ----
    landmarks = [
        {'id': 'lm-conservatory', 'kind': 'conservatory', 'name': 'Punta Bellagio Grand Conservatory', 'pos': [-72.0, -49.0], 'yaw': 0.0, 'z': -0.55},
        {'id': 'lm-belvedere', 'kind': 'belvedere', 'name': 'Isola dei Fiori Octagonal Belvedere', 'pos': [10.0, -70.0], 'yaw': 0.0, 'z': -0.52},
        {'id': 'lm-campanile', 'kind': 'campanile', 'name': 'Campanile del Lago', 'pos': [-42.0, -144.0], 'yaw': math.pi, 'z': -0.58},
        {'id': 'lm-loggia-cafe', 'kind': 'loggia_cafe', 'name': 'Bellagio Loggia Cafe & Bookshop', 'pos': [-36.5, -4.0], 'yaw': 0.0, 'z': -0.58},
        {'id': 'lm-tea-gazebo', 'kind': 'tea_gazebo', 'name': 'East Lotus Tea Gazebo', 'pos': [95.0, 26.0], 'yaw': math.pi * 0.5, 'z': -0.58},
        {'id': 'lm-pagoda', 'kind': 'pagoda', 'name': 'Sakura Spring Tiered Pagoda', 'pos': [76.5, 102.0], 'yaw': -0.35, 'z': 0.65},
    ]

    # ---- 10. 10 Curated Organized Luxury Neighbor Estates (+ 1 Hero Bungalow = 11 Total Homes!) ----
    # Strictly showcases ONLY the 4 user-approved flagship residences:
    #   1. Bungalow Part 2 (Hero Bungalow + Villa Cristallo Pebble Cove + SW Lakefront Estate)
    #   2. The Grand 40x60 Limestone Villa (grand-40x60-duplex)
    #   3. Villa Azure Coastal (coastal-mediterranean-villa)
    #   4. Villa Aurelia (villa-aurelia)
    # Organized city-planning boundary policy:
    #   - CENTER ROWS (Hero Bungalow, v-santorini-crest, v-back-east, v-pebble-cove):
    #     ownBoundary=False, edge='open' — ZERO compound boundary walls so the central village heart
    #     keeps its cozy, lush open-garden lakefront sanctuary!
    #   - OUTSIDE ROWS & NEWLY ADDED LAKESIDE ROW (v-west-lake, v-back-west, v-alpine-nw, v-south-lake,
    #     v-se-lake-azure, v-se-lake-aurelia, v-se-lake-grand):
    #     ownBoundary=True, edge='boundary' — every house preserves its OWN authentic source compound
    #     boundary wall, piers, cap lamps, railing slats, plaques & hanging wall flower planters with
    #     wide-open walk-in entrances aligned cleanly along the avenues & promenades!
    # yaw: direction the villa front faces (0 = faces South -Y toward lake, pi = faces North +Y across lake).
    villas = [
        # 1. East Enterable Fully-Furnished Pebble-Cove BP2 Bungalow (open crystal pebble beach sanctuary!)
        {'id': 'v-pebble-cove',     'archetype': 'pebble_cove_bp2', 'tone': 'ivory', 'edge': 'open',     'ownBoundary': False, 'row': 'center',  'center': [147.0, -24.2],   'size': [21.0, 15.4], 'yaw': -0.78,          'z': -0.60, 'cobalt': False, 'bloomTheme': 'autumn_maple'},
        # 2. Outer West Lakefront — Villa Aurelia (aligned due South onto Grand Promenade & Lugano Tulip Walk, WITH own 4-sided boundary wall!)
        {'id': 'v-west-lake',       'archetype': 'como_loggia',     'showcaseId': 'villa-aurelia',               'title': 'Villa Aurelia · West Lakefront',        'tone': 'cream', 'edge': 'boundary', 'ownBoundary': True,  'row': 'outside', 'center': [-106.5, -4.5],   'size': [12.7, 15.8], 'yaw': 0.0,            'z': -0.60, 'cobalt': False, 'bloomTheme': 'hydrangea_lavender'},
        # 3. Center North Row #1 — The Grand 40x60 Limestone Villa (open cozy center garden between NW Meadow Pond & Swiss Garden — NO boundary wall!)
        {'id': 'v-santorini-crest', 'archetype': 'classic_bp2',     'showcaseId': 'grand-40x60-duplex',          'title': 'The Grand 40×60 Limestone Villa',       'tone': 'ivory', 'edge': 'open',     'ownBoundary': False, 'row': 'center',  'center': [-27.2, 57.5],    'size': [10.4, 16.6], 'yaw': 0.0,            'z': 0.58,  'cobalt': False, 'bloomTheme': 'bougainvillea_jasmine'},
        # 4. Outer NW Upper Row — The Grand 40x60 Limestone Villa West (aligned due South below Hokkaido Flower Hills, WITH own limestone & teak boundary wall!)
        {'id': 'v-back-west',       'archetype': 'classic_bp2',     'showcaseId': 'grand-40x60-duplex',          'title': 'The Grand 40×60 Limestone Villa · West', 'tone': 'ivory', 'edge': 'boundary', 'ownBoundary': True,  'row': 'outside', 'center': [-82.0, 54.8],    'size': [12.5, 18.6], 'yaw': 0.0,            'z': 0.58,  'cobalt': False, 'backEstate': True, 'bloomTheme': 'sakura_dahlia'},
        # 5. Center North Row #2 — Villa Aurelia (aligned due South crowning Scalinata Azzurra & NE Pocket Pond — NO boundary wall!)
        {'id': 'v-back-east',       'archetype': 'classic_bp2',     'showcaseId': 'villa-aurelia',               'title': 'Villa Aurelia',                         'tone': 'cream', 'edge': 'open',     'ownBoundary': False, 'row': 'center',  'center': [44.0, 57.5],     'size': [12.7, 15.8], 'yaw': 0.0,            'z': 0.58,  'cobalt': False, 'backEstate': True, 'bloomTheme': 'marigold_rose'},
        # 6. Outer SW Lakefront Row #1 — Bungalow Part 2 Lakefront Estate (walk-in Bungalow Part 2 aligned parallel to SW Promenade WITH own heritage white-and-cream compound wall & 4 gate pillars!)
        {'id': 'v-alpine-nw',       'archetype': 'alpine_chalet',   'showcaseId': 'bungalow-part-2',             'title': 'Bungalow Part 2 · Lakefront Estate',    'tone': 'ivory', 'edge': 'boundary', 'ownBoundary': True,  'row': 'outside', 'center': [-109.0, -145.5], 'size': [24.8, 27.2], 'yaw': math.pi - 0.24, 'z': -0.58, 'cobalt': False, 'bloomTheme': 'winter_camellia'},
        # 7. Outer SW Lakefront Row #2 — Villa Azure Coastal SW (aligned along South Promenade WITH own white stucco, teak-slat & pink-planter boundary wall!)
        {'id': 'v-south-lake',      'archetype': 'santorini_step',  'showcaseId': 'coastal-mediterranean-villa', 'title': 'Villa Azure Coastal · SW Lakefront',    'tone': 'ivory', 'edge': 'boundary', 'ownBoundary': True,  'row': 'outside', 'center': [-80.0, -149.2],  'size': [15.5, 24.8], 'yaw': math.pi,        'z': -0.58, 'cobalt': True,  'bloomTheme': 'hydrangea_lavender'},
        # 8. NEW SE Lakeside Row #1 — Villa Azure Coastal (aligned along SE Promenade beside Lago Sereno WITH own authentic boundary wall & pink wall planters!)
        {'id': 'v-se-lake-azure',   'archetype': 'santorini_step',  'showcaseId': 'coastal-mediterranean-villa', 'title': 'Villa Azure Coastal · Lakefront',       'tone': 'ivory', 'edge': 'boundary', 'ownBoundary': True,  'row': 'new',     'center': [48.0, -149.2],   'size': [15.5, 24.8], 'yaw': math.pi,        'z': -0.58, 'cobalt': True,  'bloomTheme': 'hydrangea_lavender'},
        # 9. NEW SE Lakeside Row #2 — Villa Aurelia Lakefront (aligned along SE Promenade beside Lago Sereno WITH own 4-sided white/teak boundary wall & globe piers!)
        {'id': 'v-se-lake-aurelia', 'archetype': 'classic_bp2',     'showcaseId': 'villa-aurelia',               'title': 'Villa Aurelia · Lakefront',             'tone': 'cream', 'edge': 'boundary', 'ownBoundary': True,  'row': 'new',     'center': [74.5, -143.7],   'size': [12.7, 15.8], 'yaw': math.pi,        'z': -0.58, 'cobalt': False, 'bloomTheme': 'marigold_rose'},
        # 10. NEW SE Lakeside Row #3 — The Grand 40x60 Limestone Villa Lakefront (aligned parallel to curving SE Promenade WITH own limestone & teak boundary wall!)
        {'id': 'v-se-lake-grand',   'archetype': 'classic_bp2',     'showcaseId': 'grand-40x60-duplex',          'title': 'Grand 40×60 Villa · Lakefront',         'tone': 'ivory', 'edge': 'boundary', 'ownBoundary': True,  'row': 'new',     'center': [100.5, -141.6],  'size': [12.5, 18.6], 'yaw': math.pi + 0.22, 'z': -0.58, 'cobalt': False, 'bloomTheme': 'bougainvillea_jasmine'},
    ]

    # ---- 11. Interactive Outdoor Sit-Anywhere Anchors ----
    outdoor_seats = [
        {'id': 'seat-prom-hero',      'label': 'Lakeside bench',       'pos': [4.0, -21.8, -0.58],   'yaw': math.pi,      'style': 'chair'},
        {'id': 'seat-sakura-pier',    'label': 'Sakura pier bench',    'pos': [36.0, -32.2, -0.80],  'yaw': math.pi,      'style': 'chair'},
        {'id': 'seat-island-belv',    'label': 'Island belvedere',     'pos': [10.0, -73.0, -0.42],  'yaw': 0.0,          'style': 'chair'},
        {'id': 'seat-bellagio-cafe',  'label': 'Bellagio cafe chair',  'pos': [-38.5, -11.5, -0.58], 'yaw': math.pi,      'style': 'chair'},
        {'id': 'seat-infinity-pool',  'label': 'Infinity pool brunch', 'pos': [-36.0, 15.8, 2.12],   'yaw': math.pi,      'style': 'chair'},
        {'id': 'seat-amphitheatre',   'label': 'Sunset stone step',    'pos': [24.0, -20.8, -0.25],  'yaw': math.pi,      'style': 'chair'},
        {'id': 'seat-olive-lawn',     'label': 'Olive sculpture bench','pos': [56.5, -9.8, -0.58],   'yaw': math.pi,      'style': 'chair'},
        {'id': 'seat-tea-gazebo',     'label': 'Lotus tea gazebo',     'pos': [95.0, 26.0, -0.32],   'yaw': -math.pi / 2, 'style': 'chair'},
        {'id': 'seat-swiss-garden',   'label': 'Rose arch bench',      'pos': [-12.0, 54.0, 0.58],   'yaw': math.pi,      'style': 'chair'},
        {'id': 'seat-forest-swing',   'label': 'Forest glade swing',   'pos': [10.0, 102.0, 0.85],   'yaw': math.pi,      'style': 'swing'},
        {'id': 'seat-sakura-halt',    'label': 'Sakura station bench', 'pos': [-18.0, 117.5, 1.50],  'yaw': 0.0,          'style': 'chair'},
        {'id': 'seat-hokkaido-deck',  'label': 'Flower hill overlook', 'pos': [-104.0, 117.5, 8.42], 'yaw': math.pi,      'style': 'chair'},
        {'id': 'seat-hero-pocket',    'label': 'Lotus pocket deck',    'pos': [25.6, 11.5, -0.52],   'yaw': math.pi / 2,  'style': 'chair'},
    ]

    # ---- 12. 20 Curated Postcard Scene Presets (Camera + Ideal Mood + Optional Rain) ----
    # Positions & targets are in FloorForge Z-up metres.
    presets = [
        {
            'id': 'aerial_valley', 'label': 'Aerial Valley Panorama', 'grade': 'golden', 'rain': False,
            'eye': [-108.0, -172.0, 86.0], 'target': [6.0, -18.0, 2.0], 'fov': 45,
        },
        {
            'id': 'kawaguchiko_peak', 'label': 'Kawaguchiko Mirror Peak', 'grade': 'golden', 'rain': False,
            'eye': [36.0, -27.4, 2.05], 'target': [16.0, -260.0, 12.0], 'fov': 50,
        },
        {
            'id': 'hero_bungalow', 'label': 'Flagship BP2 Bungalow', 'grade': 'day', 'rain': False,
            'eye': [-12.0, -25.0, 6.2], 'target': [9.2, 5.5, 3.2], 'fov': 45,
        },
        {
            'id': 'lakefront_reflection', 'label': 'Lakefront Villa Reflection', 'grade': 'golden', 'rain': False,
            'eye': [-18.0, -96.0, 5.8], 'target': [8.0, -4.0, 4.5], 'fov': 46,
        },
        {
            'id': 'sunset_lantern_alley', 'label': 'Sunset Lantern Alley', 'grade': 'sunset', 'rain': True,
            'eye': [-16.8, -6.4, 0.85], 'target': [-17.6, -42.0, 2.55], 'fov': 56,
        },
        {
            'id': 'grand_lake_descent', 'label': 'Grand Lake Descent', 'grade': 'day', 'rain': False,
            'eye': [44.2, 22.0, 3.6], 'target': [41.0, -98.0, -1.2], 'fov': 50,
        },
        {
            'id': 'infinity_pool_terrace', 'label': 'Infinity Pool Terrace', 'grade': 'day', 'rain': False,
            'eye': [-32.0, 14.8, 3.95], 'target': [-24.0, -56.0, 0.5], 'fov': 54,
        },
        {
            'id': 'punta_bellagio_riva', 'label': 'Varenna Pier & Riva Boat', 'grade': 'day', 'rain': False,
            'eye': [-36.0, -64.0, 3.4], 'target': [-68.0, -48.0, 2.6], 'fov': 46,
        },
        {
            'id': 'monsoon_home_garden', 'label': 'Monsoon Wet Hex Garden', 'grade': 'overcast', 'rain': True,
            'eye': [-4.8, -14.5, 1.75], 'target': [10.0, 4.0, 1.8], 'fov': 52,
        },
        {
            'id': 'swiss_rain_walk', 'label': 'Rainy Swiss Dusk Walk', 'grade': 'dusk', 'rain': True,
            'eye': [-104.0, -21.0, 2.8], 'target': [12.0, -19.0, 2.2], 'fov': 50,
        },
        {
            'id': 'garda_promenade_olive', 'label': 'Lake Garda Olive & Promenade', 'grade': 'day', 'rain': False,
            'eye': [68.0, -20.5, 2.4], 'target': [12.0, -18.0, 4.0], 'fov': 48,
        },
        {
            'id': 'cypress_islets', 'label': 'Turquoise Cypress Islets', 'grade': 'day', 'rain': False,
            'eye': [42.0, -40.0, 16.0], 'target': [84.0, -74.0, 0.5], 'fov': 48,
        },
        {
            'id': 'crystal_pebble_cove', 'label': 'Crystal Pebble Cove', 'grade': 'day', 'rain': False,
            'eye': [116.0, -25.0, 1.45], 'target': [128.0, -48.0, -1.2], 'fov': 52,
        },
        {
            'id': 'alberobello_borgo', 'label': 'Alberobello Artisan Lane', 'grade': 'golden', 'rain': False,
            'eye': [-48.5, -12.0, 1.45], 'target': [-68.0, 8.5, 2.4], 'fov': 54,
        },
        {
            'id': 'bellagio_piazza', 'label': 'Bellagio Fountain Piazza', 'grade': 'golden', 'rain': False,
            'eye': [-55.0, -26.0, 4.2], 'target': [-39.0, -11.0, 2.0], 'fov': 48,
        },
        {
            'id': 'island_arch_bridge', 'label': 'Island & Arched Bridge', 'grade': 'golden', 'rain': False,
            'eye': [-14.0, -34.0, 4.8], 'target': [10.0, -68.0, 1.8], 'fov': 48,
        },
        {
            'id': 'east_lily_pond', 'label': 'East Lily Pond & Lanterns', 'grade': 'dusk', 'rain': False,
            'eye': [61.0, 19.0, 2.6], 'target': [85.0, 28.0, 0.6], 'fov': 50,
        },
        {
            'id': 'viale_verde_tunnel', 'label': 'Viale Verde Tree Tunnel', 'grade': 'dusk', 'rain': False,
            'eye': [-32.0, 39.5, 2.2], 'target': [24.0, 38.0, 2.5], 'fov': 52,
        },
        {
            'id': 'bamboo_grove_walk', 'label': 'Arashiyama Bamboo Grove', 'grade': 'day', 'rain': False,
            'eye': [91.5, 51.8, 1.25], 'target': [90.2, 74.5, 3.6], 'fov': 56,
        },
        {
            'id': 'forest_pagoda_cascade', 'label': 'Forest Pond & Sakura Pagoda', 'grade': 'golden', 'rain': False,
            'eye': [44.0, 91.0, 3.2], 'target': [67.0, 105.0, 4.2], 'fov': 50,
        },
        {
            'id': 'hokkaido_flower_hills', 'label': 'Hokkaido Flower Hill Stairs', 'grade': 'day', 'rain': False,
            'eye': [-104.0, 66.0, 4.2], 'target': [-104.0, 114.0, 7.5], 'fov': 52,
        },
        {
            'id': 'sakura_station_halt', 'label': 'Sakura Station Blue Hour', 'grade': 'dusk', 'rain': False,
            'eye': [-33.6, 120.2, 2.75], 'target': [-14.5, 121.2, 2.40], 'fov': 50,
        },
        # ---- Extended Grand World Presets (v2: Twin Lakes, Aare River, Udaipur Palaces, Lugano, Koi & Aurora!) ----
        {
            'id': 'taj_lake_palace_udaipur', 'label': 'Raj Niwas · Taj Lake Palace', 'grade': 'golden', 'rain': False,
            'eye': [-10.0, -76.0, 4.6], 'target': [-48.0, -97.0, 2.6], 'fov': 46,
        },
        {
            'id': 'taj_palace_pool_pavilion', 'label': 'Raj Niwas Bangladar Pool', 'grade': 'day', 'rain': False,
            'eye': [-35.5, -89.5, 2.8], 'target': [-51.0, -98.5, 1.9], 'fov': 50,
        },
        {
            'id': 'leela_palace_chevron_pool', 'label': 'Surya Mahal · Leela Court', 'grade': 'golden', 'rain': False,
            'eye': [180.5, 13.5, 5.4], 'target': [156.5, 25.0, 2.7], 'fov': 50,
        },
        {
            'id': 'aare_river_interlaken', 'label': 'Turquoise Aare River & Chalets', 'grade': 'day', 'rain': False,
            'eye': [-192.0, -56.0, 7.8], 'target': [-144.0, -82.0, 0.8], 'fov': 48,
        },
        {
            'id': 'twin_lakes_interlaken_aerial', 'label': 'Twin Lakes & Aare Panorama', 'grade': 'day', 'rain': False,
            'eye': [-175.0, -238.0, 118.0], 'target': [8.0, -44.0, 0.0], 'fov': 48,
        },
        {
            'id': 'northern_lights_lake_palace', 'label': 'Aurora Borealis · Lake Palace', 'grade': 'aurora', 'rain': False,
            'eye': [-8.0, -48.0, 4.4], 'target': [-46.0, -142.0, 17.0], 'fov': 55,
        },
        {
            'id': 'northern_lights_village_aurora', 'label': 'Aurora Borealis · Mirror Peak', 'grade': 'aurora', 'rain': False,
            'eye': [36.0, -27.4, 2.15], 'target': [12.0, -260.0, 34.0], 'fov': 55,
        },
        {
            'id': 'lugano_tulip_promenade_pier', 'label': 'Lugano Pier & Tulip Walk', 'grade': 'day', 'rain': False,
            'eye': [-98.5, -21.2, 2.35], 'target': [-142.0, -34.0, 4.2], 'fov': 52,
        },
        {
            'id': 'interlaken_koi_waterfall', 'label': 'Interlaken Koi & Toro Falls', 'grade': 'day', 'rain': False,
            'eye': [47.8, 92.2, 2.15], 'target': [57.2, 103.0, 1.45], 'fov': 52,
        },
        {
            'id': 'bhojtal_royal_ghat', 'label': 'Bhojtal Royal Ghat & Chhatris', 'grade': 'golden', 'rain': False,
            'eye': [214.0, -16.0, 4.8], 'target': [162.0, 16.0, 3.6], 'fov': 48,
        },
        {
            'id': 'wisteria_flower_bridge_rain', 'label': 'Ponte dei Fiori · Wisteria Rain', 'grade': 'overcast', 'rain': True,
            'eye': [-121.8, -90.2, 3.35], 'target': [-140.5, -62.5, 2.85], 'fov': 50,
        },
        {
            'id': 'santorini_blue_hour_steps', 'label': 'Scala Blu · Dusk Plunge Pools', 'grade': 'dusk', 'rain': False,
            'eye': [135.2, -120.2, 5.85], 'target': [159.0, -138.0, 1.35], 'fov': 54,
        },
        {
            'id': 'como_sycamore_lawn_frame', 'label': 'Lake Como Sycamore Lawn', 'grade': 'day', 'rain': False,
            'eye': [-119.5, -180.6, 1.48], 'target': [-104.0, -310.0, 12.5], 'fov': 50,
        },
        {
            'id': 'como_petunia_hedge_vista', 'label': 'Petunia Hedge & Wake Vista', 'grade': 'day', 'rain': False,
            'eye': [75.2, -182.2, 1.25], 'target': [42.0, -315.0, 14.0], 'fov': 50,
        },
        {
            'id': 'hohematte_turquoise_fountain', 'label': 'Höhematte Park Fountain', 'grade': 'day', 'rain': False,
            'eye': [3.5, -155.8, 2.15], 'target': [17.0, -147.2, 1.35], 'fov': 50,
        },
        {
            'id': 'aurora_lantern_forest_path', 'label': 'Nordic Aurora · Lantern Path', 'grade': 'aurora', 'rain': False,
            'eye': [8.4, 83.8, 1.72], 'target': [10.4, 155.0, 22.0], 'fov': 58,
        },
        {
            'id': 'se_lakeside_villas_row', 'label': 'SE Lakeside Villas Row', 'grade': 'golden', 'rain': False,
            'eye': [23.5, -132.5, 2.6], 'target': [76.0, -143.0, 4.2], 'fov': 54,
        },
        {
            'id': 'villa_azure_lake_terrace', 'label': 'Villa Azure · Lake Terrace', 'grade': 'golden', 'rain': False,
            'eye': [51.9, -141.6, 8.50], 'target': [38.0, -68.0, 1.5], 'fov': 56,
        },
        {
            'id': 'villa_aurelia_lake_terrace', 'label': 'Villa Aurelia · Lake Terrace', 'grade': 'golden', 'rain': False,
            'eye': [74.8, -139.7, 7.95], 'target': [52.0, -68.0, 1.5], 'fov': 56,
        },
        {
            'id': 'villa_azure_walkin', 'label': 'Villa Azure · Walk-In Living', 'grade': 'golden', 'rain': False,
            'eye': [45.8, -146.0, 1.68], 'target': [45.0, -123.0, 1.40], 'fov': 66,
        },
    ]

    # ---- 13. Organic Asymmetric Alpine Fjord Lakes (Lago Thun, Lago Brienz/Bhojtal, Surya Sarovar) & S-Bend Aare Rivers ----
    extended_lakes = [
        {
            'id': 'lago-thun',
            'name': 'Lago Thun (West Alpine Fjord Lake)',
            'waterZ': LAKE_WATER_Z,
            'bedZ': -4.40,
            'style': 'alpine_thun',
            # Asymmetric glacial fjord with rocky west promontory, sheltered cove bays & tapering north/south valley arms!
            'polygon': _catmull_rom_closed([
                (-236.0, 62.0), (-208.0, 44.0), (-194.0, 8.0), (-196.0, -28.0),
                (-180.0, -62.0), (-184.0, -96.0), (-184.0, -134.0), (-196.0, -178.0),
                (-226.0, -218.0), (-268.0, -228.0), (-308.0, -196.0), (-328.0, -142.0),
                (-322.0, -96.0), (-340.0, -46.0), (-322.0, 12.0), (-284.0, 56.0),
            ], segs=4),
        },
        {
            'id': 'lago-brienz-bhojtal',
            'name': 'Lago Brienz · Bhojtal (East Grand Heritage Lake)',
            'waterZ': LAKE_WATER_Z,
            'bedZ': -4.40,
            'style': 'brienz_turquoise',
            # Organic sweeping lake framing Surya Mahal & Raja Bhoj Ghat with wooded eastern headlands & coves!
            'polygon': _catmull_rom_closed([
                (238.0, 86.0), (288.0, 74.0), (322.0, 32.0), (336.0, -24.0),
                (312.0, -68.0), (334.0, -128.0), (308.0, -184.0), (264.0, -214.0),
                (218.0, -196.0), (192.0, -152.0), (202.0, -104.0), (186.0, -54.0),
                (192.0, -12.0), (186.0, 18.0), (204.0, 56.0),
            ], segs=4),
        },
        {
            'id': 'surya-sarovar',
            'name': 'Surya Sarovar (South Alpine Mirror Basin)',
            'waterZ': LAKE_WATER_Z,
            'bedZ': -4.50,
            'style': 'alpine_lungern',
            # Organic curved glacial bay with natural promontories & crescent coves reflecting Monte Aurora!
            'polygon': _catmull_rom_closed([
                (-198.0, -228.0), (-148.0, -206.0), (-96.0, -198.0), (-42.0, -204.0),
                (4.0, -196.0), (58.0, -202.0), (112.0, -198.0), (168.0, -212.0),
                (216.0, -240.0), (204.0, -276.0), (146.0, -298.0), (74.0, -288.0),
                (8.0, -304.0), (-64.0, -292.0), (-138.0, -302.0), (-202.0, -274.0),
            ], segs=4),
        },
    ]

    aare_rivers = [
        {
            'id': 'aare-west-reach',
            'name': 'Fiume Aare West (Glacial Turquoise Channel · Thun → Sereno)',
            'waterZ': LAKE_WATER_Z,
            'bedZ': -3.45,
            'width': 23.0,
            'flowSpeed': 0.85,
            'points': _catmull_rom_open([(-212.0, -72.0), (-186.0, -82.0), (-162.0, -78.0), (-140.0, -72.0), (-118.0, -76.0)], segs=5),
        },
        {
            'id': 'aare-east-reach',
            'name': 'Fiume Aare East (Glacial Turquoise Channel · Sereno → Brienz / Bhojtal)',
            'waterZ': LAKE_WATER_Z,
            'bedZ': -3.45,
            'width': 23.0,
            'flowSpeed': 0.90,
            'points': _catmull_rom_open([(124.0, -82.0), (150.0, -72.0), (165.0, -48.0), (176.0, -24.0), (206.0, -10.0)], segs=5),
        },
        {
            'id': 'aare-south-channel',
            'name': 'Surya Channel (Sereno Cove → Surya Sarovar)',
            'waterZ': LAKE_WATER_Z,
            'bedZ': -3.30,
            'width': 20.0,
            'flowSpeed': 0.65,
            'points': _catmull_rom_open([(-18.0, -152.0), (-20.0, -172.0), (-16.0, -194.0), (-18.0, -218.0)], segs=5),
        },
    ]

    heritage = {
        'tajLakePalace': {
            'id': 'raj-niwas',
            'name': 'Raj Niwas (Grand Udaipur Lake-Palace Resort & Charbagh Garden)',
            'center': [-46.0, -96.0],
            'size': [52.0, 32.4],
            'islandBounds': [-36.5, -16.5, 16.0, 16.5],
            'yaw': 0.06,
            'waterZ': LAKE_WATER_Z,
        },
        'leelaPalace': {
            'id': 'surya-mahal',
            'name': 'Surya Mahal (Open-Ended Ancient Indian Royal Water Palace)',
            'center': [154.0, 26.0],
            'yaw': 0.0,
            'z': -0.58,
            'poolCenter': [170.5, 26.0],
            'elephantFountain': [162.5, 11.5],
            'enterable': True,
            'waterCourt': {
                'lakeCenter': [104.5, -1.5],
                'lakeWaterZ': POND_WATER_Z,
                'jharnaCenter': [124.0, 6.2],
                'fountainCenter': [127.4, -5.2],
                'aqueductY': 14.5,
            },
        },
        'bhojtalGhats': [
            {'id': 'ghat-south-sereno', 'name': 'Bhojtal Dakshin Ghat', 'pos': [2.0, -124.5], 'yaw': 0.0, 'width': 18.0},
            {'id': 'ghat-east-bhojtal', 'name': 'Raja Bhoj Raj Ghat', 'pos': [183.5, 6.0], 'yaw': -math.pi * 0.5, 'width': 22.0},
        ],
        'aareSwiss': {
            'coveredBridge': {'pos': [-161.0, -78.0], 'yaw': 0.04, 'span': 26.0, 'width': 4.4},
            'eastStoneBridge': {'pos': [165.0, -48.0], 'yaw': -1.25, 'span': 26.0, 'width': 4.2},
            'chalets': [
                {'pos': [-166.0, -52.0], 'yaw': -0.15, 'size': [11.6, 8.8]},
                {'pos': [156.0, -96.0],  'yaw': 0.45,  'size': [11.4, 8.6]},
            ],
        },
        'luganoPromenade': {
            'jetty': {'start': [-114.0, -23.0], 'end': [-114.0, -37.5], 'width': 3.2},
            # Relocated cleanly OFF the Grand Promenade walking lane onto the manicured lakeside lawn border!
            'monument': {'pos': [-122.2, -13.4]},
            'tulipBeds': [
                {'pos': [-128.0, -15.4], 'w': 6.4, 'd': 1.45, 'yaw': 0.05},
                {'pos': [-109.6, -15.4], 'w': 4.4, 'd': 1.45, 'yaw': 0.02},
                {'pos': [-114.2, -13.6], 'w': 5.0, 'd': 1.45, 'yaw': 0.0},
                {'pos': [62.0, -15.4],   'w': 6.0, 'd': 1.45, 'yaw': -0.02},
                {'pos': [-11.5, -128.6], 'w': 5.6, 'd': 1.45, 'yaw': 0.0},
                {'pos': [17.5, -128.2],  'w': 6.2, 'd': 1.45, 'yaw': 0.0},
            ],
        },
        'koiGarden': {
            'pondCenter': [58.0, 100.0],
            'waterZ': 0.28,
            'toroLantern': [50.4, 96.0],
            'waterfallPos': [59.0, 108.4],
            'koiCount': 14,
        },
    }

    return {
        'enabled': True,
        'version': 2,
        'slug': 'bungalow-lake-city',
        'title': 'Villa Lago · Bungalow Lake City',
        'seed': 20261207,
        'groundZ': GROUND_Z,
        'bounds': [-330.0, -300.0, 330.0, 220.0],
        'walkBounds': [-176.0, -184.0, 178.0, 134.0],
        'defaultHero': {
            'eye': [-72.0, -142.0, 34.0],
            'target': [0.0, -38.0, 1.5],
            'fov': 48,
            'grade': 'golden',
        },
        'carFree': True,
        'hasAsphaltRoads': False,
        'heroPlot': [-7.62, -13.716, 22.86, 25.908],
        'heroHouse': [0.0, 0.0, 19.812, 19.812],
        'lake': {
            'name': 'Lago Sereno',
            'waterZ': LAKE_WATER_Z,
            'bedZ': LAKE_BED_Z,
            'polygon': lake_poly,
            'peninsula': peninsula_poly,
            'islands': [
                {'id': 'isola-dei-fiori', 'name': 'Isola dei Fiori', 'z': -0.52, 'polygon': isola_poly},
                {'id': 'cypress-islet-1', 'name': 'Isola Cipresso Nord', 'z': -0.58, 'polygon': cypress_islet_1},
                {'id': 'cypress-islet-2', 'name': 'Isola Cipresso Sud', 'z': -0.60, 'polygon': cypress_islet_2},
            ],
            'pebbleCove': pebble_cove_poly,
        },
        'extendedLakes': extended_lakes,
        'aareRivers': aare_rivers,
        'heritage': heritage,
        'majorPonds': major_ponds,
        'pocketPonds': pocket_ponds,
        'canals': canals,
        'rills': rills,
        'paths': paths,
        'bridges': bridges,
        'piers': piers,
        'piazzas': piazzas,
        'districts': districts,
        'landmarks': landmarks,
        'villas': villas,
        'mountain': {
            'heroPeak': {'name': 'Monte Aurora', 'pos': [16.0, -640.0], 'radius': 310.0, 'height': 242.0, 'snowLine': 126.0},
            'flankPeaks': [
                {'name': 'Monte Eiger', 'pos': [310.0, -610.0], 'radius': 245.0, 'height': 198.0, 'snowLine': 124.0},
                {'name': 'Monte Monch', 'pos': [-275.0, -595.0], 'radius': 250.0, 'height': 205.0, 'snowLine': 126.0},
                {'name': 'Monte San Salvatore', 'pos': [-420.0, -145.0], 'radius': 195.0, 'height': 162.0, 'snowLine': 260.0, 'forestedDome': True},
            ],
            'gardaCliffs': {'side': 'west', 'minR': 318.0, 'maxR': 640.0, 'peakH': 176.0},
            'alpineSlopes': {'side': 'east_north', 'minR': 315.0, 'maxR': 660.0, 'peakH': 142.0},
        },
        'avatar': {
            'name': 'Nathan',
            'preset': 'nathan',
            'spawn': [2.63, -15.2, GROUND_Z],
            'yaw': 0.0,
        },
        'activa': {
            'enabled': True,
            'name': 'Activa Pearl Ivory',
            'defaultColor': 'ivory',
            'colors': {
                'ivory': '#f2ede2',
                'sage': '#95a594',
                'slate': '#6c8299',
                'burgundy': '#7a333d',
            },
            # Parked cleanly on Villa Aurelia's open west terracotta hex-paver apron (facing South toward promenade)
            'spawn': [-3.30, -4.20, GROUND_Z + 0.036],
            'yaw': math.pi,
            'maxSpeedKmh': 32.0,
            'boostSpeedKmh': 42.0,
        },
        'boats': {
            'rowboatSpawn': [-6.0, -35.5, LAKE_WATER_Z],
            'rivaSpawn': [-43.5, -49.0, LAKE_WATER_Z],
            'sailboats': [
                {'pos': [-12.0, -64.0], 'yaw': 0.65, 'scale': 1.0},
                {'pos': [46.0, -96.0], 'yaw': -0.55, 'scale': 0.92},
                {'pos': [116.0, -92.0], 'yaw': 2.1, 'scale': 0.85},
                {'pos': [-232.0, -96.0], 'yaw': 0.35, 'scale': 1.15},
                {'pos': [236.0, -48.0], 'yaw': -0.95, 'scale': 1.12},
                {'pos': [22.0, -238.0], 'yaw': 1.25, 'scale': 1.18},
            ],
            'mooredRowboats': [
                {'pos': [-55.0, -37.0], 'yaw': 0.4, 'color': 'wood'},
                {'pos': [-54.5, -59.5], 'yaw': -0.35, 'color': 'yellow'},
                {'pos': [-89.5, -48.0], 'yaw': 1.9, 'color': 'wood'},
                {'pos': [31.5, -31.0], 'yaw': 0.2, 'color': 'yellow'},
                {'pos': [76.0, -61.5], 'yaw': -0.8, 'color': 'wood'},
                {'pos': [-45.5, -119.5], 'yaw': 2.6, 'color': 'wood'},
            ],
            'swans': [
                {'center': [26.0, -48.0], 'rx': 8.5, 'ry': 5.2, 'speed': 0.14, 'phase': 0.0},
                {'center': [31.0, -52.0], 'rx': 6.5, 'ry': 4.4, 'speed': 0.12, 'phase': 2.1},
                {'center': [-22.0, -56.0], 'rx': 9.5, 'ry': 6.0, 'speed': 0.11, 'phase': 4.2},
                {'center': [50.0, -78.0], 'rx': 7.5, 'ry': 5.0, 'speed': 0.13, 'phase': 1.3},
                {'center': [-12.0, -104.0], 'rx': 11.0, 'ry': 5.5, 'speed': 0.10, 'phase': 3.4},
            ],
        },
        'outdoorSeats': outdoor_seats,
        'presets': presets,
    }


def validate_lake_city_spec(spec: dict[str, Any]) -> dict[str, Any]:
    """Validate geometric integrity of the Villa Lago masterplan using Shapely."""
    errors: list[str] = []

    if not spec.get('carFree') or spec.get('hasAsphaltRoads'):
        errors.append('Lake city must remain strictly car-free with zero asphalt roads.')

    hero_plot = box(*spec['heroPlot'])
    lake_poly = Polygon(spec['lake']['polygon'])
    peninsula = Polygon(spec['lake']['peninsula'])
    open_water = lake_poly.difference(peninsula)
    for isl in spec['lake']['islands']:
        open_water = open_water.difference(Polygon(isl['polygon']))

    if not lake_poly.is_valid:
        errors.append('Lago Sereno polygon is invalid.')

    water_bodies = [('Lago Sereno', open_water)]
    for p in spec['majorPonds']:
        poly = Polygon(p['polygon'])
        if not poly.is_valid:
            errors.append(f"Invalid pond polygon: {p['id']}")
        water_bodies.append((p['id'], poly))
    for p in spec['pocketPonds']:
        poly = Polygon(p['polygon'])
        if not poly.is_valid:
            errors.append(f"Invalid pocket pond polygon: {p['id']}")
        water_bodies.append((p['id'], poly))

    villa_polys: list[tuple[str, Polygon]] = []
    for v in spec['villas']:
        vp = _villa_box(v)
        vid = v['id']
        if vp.intersects(hero_plot.buffer(1.0)):
            errors.append(f'Villa {vid} overlaps hero plot.')
        for wname, wpoly in water_bodies:
            if vp.intersects(wpoly.buffer(0.8)):
                errors.append(f'Villa {vid} overlaps water body {wname}.')
        for other_id, op in villa_polys:
            if vp.intersects(op.buffer(2.2)):
                errors.append(f'Villa {vid} overlaps or crowds villa {other_id}.')
        for pz in spec['piazzas']:
            if vp.intersects(Point(pz['center']).buffer(pz['radius'] + 0.5)):
                errors.append(f"Villa {vid} intrudes on piazza {pz['id']}.")
        for path in spec['paths']:
            if path['tier'] <= 2:
                line = LineString(path['points']).buffer(path['width'] * 0.5 + 0.3)
                if vp.intersects(line):
                    errors.append(f"Villa {vid} intrudes on tier-{path['tier']} path {path['id']}.")
        villa_polys.append((vid, vp))

    # Verify organized center-open vs outside/new own-boundary policy
    open_count = sum(1 for v in spec['villas'] if v['edge'] == 'open')
    hedge_count = sum(1 for v in spec['villas'] if v['edge'] == 'hedge')
    terrace_count = sum(1 for v in spec['villas'] if v['edge'] == 'terrace')
    boundary_count = sum(1 for v in spec['villas'] if v['edge'] == 'boundary' or v.get('ownBoundary'))
    if open_count < 3:
        errors.append(f'Expected >=3 zero-boundary center-row open-garden villas (+ Hero), found {open_count}.')
    if boundary_count < 6:
        errors.append(f'Expected >=6 outside/new own-boundary villas, found {boundary_count}.')
    for v in spec['villas']:
        if v.get('row') == 'center' and v.get('ownBoundary'):
            errors.append(f"Center-row villa {v['id']} must not have a compound boundary wall.")
        if v.get('row') in ('outside', 'new') and not v.get('ownBoundary'):
            errors.append(f"Outside/new villa {v['id']} must include its own compound boundary wall.")

    # Verify Kawaguchiko hero sightline from Sakura Pier to Monte Aurora is clear of neighbor villas.
    sightline = LineString([(36.0, -24.0), (16.0, -210.0)])
    for vid, vp in villa_polys:
        if vp.intersects(sightline):
            errors.append(f'Villa {vid} blocks Kawaguchiko mirror-peak sightline.')

    # Verify Activa spawn sits inside hero plot clear of main house walls & water.
    ax, ay, _ = spec['activa']['spawn']
    hero_house = box(*spec['heroHouse'])
    if not hero_plot.contains(Point(ax, ay)) or hero_house.buffer(0.6).contains(Point(ax, ay)):
        errors.append('Activa spawn must sit cleanly on the open hero plot apron outside the house.')

    return {
        'ok': not errors,
        'errors': errors,
        'counts': {
            'villas': len(spec['villas']),
            'totalHomesWithHero': len(spec['villas']) + 1,
            'openBoundaryVillas': open_count,
            'ownBoundaryVillas': boundary_count,
            'livingHedgeVillas': hedge_count,
            'terraceCurbVillas': terrace_count,
            'majorPonds': len(spec['majorPonds']),
            'pocketPonds': len(spec['pocketPonds']),
            'extendedLakes': len(spec.get('extendedLakes', [])),
            'aareRivers': len(spec.get('aareRivers', [])),
            'canals': len(spec['canals']),
            'rills': len(spec['rills']),
            'bridges': len(spec['bridges']),
            'piers': len(spec['piers']),
            'paths': len(spec['paths']),
            'landmarks': len(spec['landmarks']),
            'outdoorSeats': len(spec['outdoorSeats']),
            'presets': len(spec['presets']),
        },
    }


def masterplan_svg(spec: dict[str, Any], width: int = 1120, height: int = 860) -> str:
    """Render a clean architectural SVG masterplan of Villa Lago (Bungalow Lake City)."""
    xmin, ymin, xmax, ymax = -295.0, -275.0, 295.0, 175.0
    pad = 42.0
    sx = (width - 2 * pad) / (xmax - xmin)
    sy = (height - 2 * pad) / (ymax - ymin)
    scale = min(sx, sy)
    ox = (width - (xmax - xmin) * scale) * 0.5
    oy = (height - (ymax - ymin) * scale) * 0.5

    def px(x: float, y: float) -> tuple[float, float]:
        return (ox + (x - xmin) * scale, oy + (ymax - y) * scale)

    def poly_d(pts: list[list[float]]) -> str:
        coords = [f'{px(x, y)[0]:.1f},{px(x, y)[1]:.1f}' for x, y in pts]
        return 'M ' + ' L '.join(coords) + ' Z'

    def line_d(pts: list[list[float]]) -> str:
        coords = [f'{px(x, y)[0]:.1f},{px(x, y)[1]:.1f}' for x, y in pts]
        return 'M ' + ' L '.join(coords)

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}">',
        '<defs>'
        '<linearGradient id="lakeGrad" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0%" stop-color="#38b6a8"/><stop offset="50%" stop-color="#1f6f8e"/><stop offset="100%" stop-color="#2c8f97"/>'
        '</linearGradient>'
        '<linearGradient id="forestGrad" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0%" stop-color="#3b5e36"/><stop offset="100%" stop-color="#608448"/>'
        '</linearGradient>'
        '</defs>',
        f'<rect width="{width}" height="{height}" fill="#e9e4d7"/>',
        f'<rect x="{pad*0.5:.1f}" y="{pad*0.5:.1f}" width="{width-pad:.1f}" height="{height-pad:.1f}" rx="12" fill="#7c9c5c" stroke="#536841" stroke-width="1.5"/>',
    ]

    # Bosco Smeraldo forest backdrop band
    fx0, fy0 = px(-172, 145)
    fx1, fy1 = px(172, 74)
    parts.append(f'<rect x="{fx0:.1f}" y="{fy0:.1f}" width="{fx1-fx0:.1f}" height="{fy1-fy0:.1f}" rx="28" fill="url(#forestGrad)" opacity="0.72"/>')

    # Hokkaido flower hill ribbons
    hk = spec['districts']['hokkaidoHill']
    for idx, col in enumerate(['#e88bb4', '#c997d6', '#f2e8dc', '#ebb35c', '#df76a5']):
        ry0 = hk['y0'] + idx * (hk['y1'] - hk['y0']) / 5.0
        ry1 = hk['y0'] + (idx + 1) * (hk['y1'] - hk['y0']) / 5.0
        ax, ay = px(hk['x0'], ry1)
        bx, by = px(hk['x1'], ry0)
        parts.append(f'<rect x="{ax:.1f}" y="{ay:.1f}" width="{bx-ax:.1f}" height="{by-ay:.1f}" rx="8" fill="{col}" opacity="0.78"/>')

    # Extended Interlaken twin lakes (Lago Thun, Lago Brienz/Bhojtal, Surya Sarovar) & glacial Aare River
    for el in spec.get('extendedLakes', []):
        parts.append(f'<path d="{poly_d(el["polygon"])}" fill="url(#lakeGrad)" stroke="#d9d1c2" stroke-width="2.4" opacity="0.95"/>')
    for ar in spec.get('aareRivers', []):
        parts.append(f'<path d="{line_d(ar["points"])}" fill="none" stroke="#1cd8c4" stroke-width="{ar["width"]*scale:.1f}" stroke-linecap="round"/>')

    # Lake, pebble cove, peninsula & islands
    parts.append(f'<path d="{poly_d(spec["lake"]["polygon"])}" fill="url(#lakeGrad)" stroke="#d9d1c2" stroke-width="3"/>')
    parts.append(f'<path d="{poly_d(spec["lake"]["pebbleCove"])}" fill="#bfe7e2" stroke="#e5ddd0" stroke-width="1.2" opacity="0.85"/>')
    parts.append(f'<path d="{poly_d(spec["lake"]["peninsula"])}" fill="#749454" stroke="#e5ddd0" stroke-width="2.2"/>')
    for isl in spec['lake']['islands']:
        parts.append(f'<path d="{poly_d(isl["polygon"])}" fill="#6e904f" stroke="#e5ddd0" stroke-width="2"/>')
    # Floating Udaipur Raj Niwas Lake Palace & Leela Surya Mahal markers
    her = spec.get('heritage') or {}
    if her.get('tajLakePalace'):
        tcx, tcy = her['tajLakePalace']['center']
        rx0, ry0 = px(tcx - 14, tcy + 9)
        rx1, ry1 = px(tcx + 14, tcy - 9)
        parts.append(f'<rect x="{rx0:.1f}" y="{ry0:.1f}" width="{rx1-rx0:.1f}" height="{ry1-ry0:.1f}" rx="3" fill="#ffffff" stroke="#c9a459" stroke-width="2"/>')
    if her.get('leelaPalace'):
        lcx, lcy = her['leelaPalace']['center']
        lx0, ly0 = px(lcx - 8, lcy + 14)
        lx1, ly1 = px(lcx + 18, lcy - 14)
        parts.append(f'<rect x="{lx0:.1f}" y="{ly0:.1f}" width="{lx1-lx0:.1f}" height="{ly1-ly0:.1f}" rx="3" fill="#f5e6c8" stroke="#8a6c3c" stroke-width="1.8"/>')

    # Canals, rills, major ponds & pocket ponds
    for c in spec['canals']:
        parts.append(f'<path d="{line_d(c["points"])}" fill="none" stroke="#2c8d94" stroke-width="{c["width"]*scale:.1f}" stroke-linecap="round"/>')
    for r in spec['rills']:
        parts.append(f'<path d="{line_d(r["points"])}" fill="none" stroke="#4db5b0" stroke-width="{max(2.0, r["width"]*scale):.1f}" stroke-linecap="round"/>')
    for p in spec['majorPonds']:
        parts.append(f'<path d="{poly_d(p["polygon"])}" fill="#2f9694" stroke="#dcd4c4" stroke-width="1.8"/>')
    for p in spec['pocketPonds']:
        parts.append(f'<path d="{poly_d(p["polygon"])}" fill="#46b0a6" stroke="#e4ddd0" stroke-width="1.4"/>')

    # Outer-rim Sakura Tramway
    tram_pts = spec['districts']['sakuraTram']['trackPoints']
    parts.append(f'<path d="{line_d(tram_pts)}" fill="none" stroke="#47544c" stroke-width="3" stroke-dasharray="7 4"/>')

    # Connected 4-tier walking pathways
    surf_colors = {
        'promenade': '#a85d4e',
        'hexpaver': '#a85d4e',
        'flagstone': '#c8bca6',
        'santorini_cobble': '#d6cfc3',
        'gravel': '#bfb49f',
        'raked_gravel': '#cec6b6',
        'stepping': '#e0d8c8',
    }
    for path in spec['paths']:
        col = surf_colors.get(path['surface'], '#c8bfb0')
        sw = max(2.2, path['width'] * scale)
        dash = ' stroke-dasharray="3 3"' if path['tier'] == 4 else ''
        parts.append(f'<path d="{line_d(path["points"])}" fill="none" stroke="{col}" stroke-width="{sw:.1f}" stroke-linecap="round" stroke-linejoin="round"{dash}/>')

    # Piazzas (unified single-color terracotta red)
    for pz in spec['piazzas']:
        cx, cy = px(*pz['center'])
        parts.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{pz["radius"]*scale:.1f}" fill="#a85d4e"/>')

    # Bridges & piers
    for br in spec['bridges']:
        a, b = px(*br['start']), px(*br['end'])
        parts.append(f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="#f2ece0" stroke-width="{max(3.5, br["width"]*scale):.1f}" stroke-linecap="round"/>')
    for pr in spec['piers']:
        x0, y0 = pr['pos']
        ang = pr['yaw']
        dx, dy = math.sin(ang) * pr['length'], -math.cos(ang) * pr['length']
        a, b = px(x0, y0), px(x0 + dx, y0 + dy)
        parts.append(f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="#8f5f3a" stroke-width="{max(3.0, pr["width"]*scale):.1f}"/>')

    # Hero plot + Flagship Villa Aurelia
    hx0, hy0, hx1, hy1 = spec['heroPlot']
    ha, hb = px(hx0, hy1), px(hx1, hy0)
    parts.append(f'<rect x="{ha[0]:.1f}" y="{ha[1]:.1f}" width="{hb[0]-ha[0]:.1f}" height="{hb[1]-ha[1]:.1f}" fill="#8eb463" stroke="#f5edd8" stroke-width="1.8" stroke-dasharray="5 3"/>')
    bx0, by0, bx1, by1 = spec['heroHouse']
    ba, bb = px(bx0, by1), px(bx1, by0)
    parts.append(f'<rect x="{ba[0]:.1f}" y="{ba[1]:.1f}" width="{bb[0]-ba[0]:.1f}" height="{bb[1]-ba[1]:.1f}" fill="#f7f4ed" stroke="#2b2e33" stroke-width="2.2"/>')

    # Neighbor Villas color-coded cleanly: dashed sage for open center-row gardens, crisp stone for own-boundary compounds
    edge_stroke = {'open': '#4c7b43', 'boundary': '#3c4046', 'hedge': '#8f7d5e', 'terrace': '#52585e'}
    for v in spec['villas']:
        vp = list(_villa_box(v).exterior.coords)[:-1]
        st = edge_stroke.get(v['edge'], '#333')
        sw = '2.1' if v.get('ownBoundary') else '1.7'
        dash = ' stroke-dasharray="3 2"' if v['edge'] == 'open' else ''
        parts.append(f'<path d="{poly_d([[p[0], p[1]] for p in vp])}" fill="#f4efe4" stroke="{st}" stroke-width="{sw}"{dash}/>')

    # Landmarks
    for lm in spec['landmarks']:
        lx, ly = px(*lm['pos'])
        parts.append(f'<circle cx="{lx:.1f}" cy="{ly:.1f}" r="5.5" fill="#d9a85b" stroke="#2b2e33" stroke-width="1.2"/>')

    # Labels
    labels = [
        (10, -70, 'Isola dei Fiori', '#ffffff', 11),
        (-28, -96, 'LAGO SERENO', '#e6f6f7', 16),
        (-72, -49, 'Punta Bellagio', '#f7f4ed', 10),
        (82, -73, 'Isole Cipressi', '#e6f6f7', 10),
        (126, -38, 'Crystal Cove', '#14444a', 9),
        (10, 10, 'HERO VILLA', '#1d2420', 9),
        (-106, -5, 'Villa Aurelia West', '#1d2420', 7.5),
        (-27, 58, 'Grand 40×60 Villa', '#1d2420', 7.5),
        (-82, 55, 'Grand 40×60 West', '#1d2420', 7.5),
        (44, 58, 'Villa Aurelia', '#1d2420', 7.5),
        (-110, -148, 'Bungalow Part 2 SW', '#1d2420', 7.5),
        (-80, -149, 'Villa Azure SW', '#1d2420', 7.5),
        (48, -149, 'Villa Azure Lake', '#1d2420', 7.5),
        (75, -144, 'Villa Aurelia Lake', '#1d2420', 7.5),
        (101, -144, 'Grand 40×60 Lake', '#1d2420', 7.5),
        (-42, -16, 'Bellagio Piazza', '#2b2e33', 9),
        (-66, 6, 'Borgo Pietra', '#2b2e33', 9),
        (-18, 12, 'Via Tramonto', '#2b2e33', 8),
        (78, 26, 'East Lily Pond', '#ffffff', 9),
        (-96, 26, 'West Mirror Pond', '#ffffff', 9),
        (58, 100, 'Spring Pond', '#ffffff', 9),
        (92, 62, 'Bamboo Grove', '#f4f1ea', 9),
        (-104, 96, 'Collina dei Fiori', '#2a1824', 10),
        (-18, 127, 'Sakura Tram & Halt', '#f9dce8', 10),
        (10, 104, 'Bosco Smeraldo', '#e9f2e1', 10),
        (-18, -158, 'South Lagoon', '#ffffff', 9),
        (-42, -145, 'Campanile', '#1f2321', 9),
        (10, 39, 'Viale Verde (Tree Tunnel)', '#f9f5eb', 9),
    ]
    for x, y, txt, col, sz in labels:
        lx, ly = px(x, y)
        parts.append(f'<text x="{lx:.1f}" y="{ly:.1f}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="{sz}" font-weight="700" fill="{col}">{txt}</text>')

    # Title banner + legend
    parts.append('<rect x="34" y="28" width="388" height="58" rx="8" fill="#18201d" fill-opacity="0.86"/>')
    parts.append('<text x="50" y="54" font-family="system-ui,sans-serif" font-size="16" font-weight="700" fill="#f4f1ea">VILLA LAGO · BUNGALOW LAKE CITY</text>')
    parts.append(f'<text x="50" y="73" font-family="system-ui,sans-serif" font-size="10.5" fill="#d9c6a3">Car-Free · {len(spec["villas"]) + 1} Bungalows · Zero-Boundary Gardens · 1 Lake + 9 Ponds · Activa &amp; Tram</text>')
    parts.append('</svg>')
    return '\n'.join(parts)
