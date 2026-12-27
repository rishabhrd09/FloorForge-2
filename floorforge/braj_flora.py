"""The flowers of Braj: where every bed, border, creeper, pot, lotus, garland and flowering tree stands.

Two worlds use it: Shri Krishna's World (``krishna_flora``) and the Vrindavan/Gokul corner of Dream Lake City
(``corner_flora``). The result is plain data that web/viewer/src/dream-city/vrindavan-flora.js draws, one instanced mesh a kind:

    beds   {kind: [x, y, scale, x, y, scale, ...]}   rooted in the ground (plan metres)
    set    [[kind, x, y, z, scale, yaw]]              at a height of its own: lotus, pots, creepers on walls
    trees  [[kind, x, y, scale]]                      parijat, champa (swarna champa), nariyal (coconut)
    malas  [[kind, x0, y0, z0, x1, y1, z1, sag]]      garlands: genda (mala) and jasmine (gajra)

Everything is deterministic and keeps clear of walls, water, lanes, people and the postcard cameras.
"""
from __future__ import annotations

import math
import random
from collections import defaultdict
from typing import Any, Iterable

from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.prepared import prep

TREES = ('parijat', 'champa', 'nariyal')
WATER_KINDS = ('kamal', 'kumud')
WALL_KINDS = ('lata', 'bel')
WOOD_KINDS = ('tamal', 'arjun', 'palash')
NAMES = {
    'genda': 'marigold', 'basanti': 'yellow marigold', 'mogra': 'jasmine (mogra, beli)', 'gudhal': 'hibiscus', 'tulsi': 'tulsi', 'jangli': 'meadow flowers', 'doob': 'doob grass',
    'kans': 'kans grass', 'sarson': 'mustard', 'kamal': 'pink lotus', 'kumud': 'white lotus', 'lata': 'madhavi lata', 'bel': 'jasmine creeper', 'jharan': 'fallen parijat flowers',
    'gamlaGenda': 'marigold in a clay pot', 'gamlaTulsi': 'tulsi in a clay pot', 'mala': 'marigold garland', 'gajra': 'jasmine garland', 'parijat': 'parijat (harsingar)', 'champa': 'swarna champa', 'nariyal': 'coconut palm',
    'tamal': 'tamal', 'arjun': 'arjun', 'palash': 'palash (flame of the forest)',
}
# how much ground a plant of scale 1 wants (metres), and the scales it grows to
ROOM = {'genda': 0.5, 'basanti': 0.5, 'mogra': 0.78, 'gudhal': 1.1, 'tulsi': 0.5, 'jangli': 1.0, 'doob': 0.5, 'kans': 0.9, 'sarson': 0.62, 'jharan': 0.7}
GROWS = {'genda': (0.85, 1.2), 'basanti': (0.85, 1.2), 'mogra': (0.8, 1.15), 'gudhal': (0.8, 1.15), 'tulsi': (0.8, 1.1), 'jangli': (0.8, 1.25), 'doob': (0.8, 1.5), 'kans': (0.75, 1.15), 'sarson': (0.9, 1.15), 'jharan': (0.8, 1.15),
         'tamal': (0.85, 2.22), 'arjun': (0.85, 2.22), 'palash': (0.85, 2.22)}
# what grows together in one drift of a border: (kind, distance from the path's edge, step along it)
DRIFTS = {
    'genda': (('genda', 0.42, 0.52), ('basanti', 0.92, 0.56), ('doob', 1.45, 0.8)),
    'basanti': (('basanti', 0.42, 0.54), ('mogra', 1.05, 1.0), ('jangli', 1.85, 1.6)),
    'mogra': (('doob', 0.32, 0.8), ('mogra', 0.8, 0.88), ('genda', 1.5, 0.75)),
    'jangli': (('jangli', 0.62, 1.05), ('doob', 1.2, 0.75), ('jangli', 1.8, 1.4)),
    'gudhal': (('genda', 0.42, 0.56), ('gudhal', 1.3, 1.7), ('doob', 0.95, 1.1)),
    'tulsi': (('tulsi', 0.45, 0.6), ('mogra', 1.1, 0.95)),
    'doob': (('doob', 0.42, 0.65), ('doob', 1.05, 0.9), ('jangli', 1.7, 1.9)),
    'kans': (('kans', 1.2, 1.1), ('jangli', 0.5, 1.2)),
}


def _r(v: float, n: int = 2) -> float:
    return round(float(v), n) + 0.0


class Garden:
    """Collects plants; ``no`` is ground nothing may root in."""

    def __init__(self, seed: int, no: Iterable[Any], folk: Iterable[Any] = ()):
        self.rng = random.Random(seed)
        folk = list(folk)
        self.folk = prep(unary_union(folk)) if folk else None                      # where people stand and cameras look
        self.no: Any = prep(unary_union([g for g in [*no, *folk] if not g.is_empty]))
        self.beds: dict[str, list[float]] = defaultdict(list)
        self.set: list[list[Any]] = []
        self.trees: list[list[Any]] = []
        self.malas: list[list[Any]] = []
        self._cells: dict[tuple[int, int], list[tuple[float, float, float]]] = defaultdict(list)

    def _free(self, x: float, y: float, r: float) -> bool:
        i, j = math.floor(x), math.floor(y)
        return all((px - x) ** 2 + (py - y) ** 2 >= ((r + pr) / 2 * 0.92) ** 2 for a in range(i - 1, i + 2) for b in range(j - 1, j + 2) for px, py, pr in self._cells.get((a, b), ()))

    def plant(self, kind: str, x: float, y: float, scale: float | None = None, within=None) -> bool:
        lo, hi = GROWS[kind]
        s = scale if scale is not None else self.rng.uniform(lo, hi)
        r = ROOM[kind] * s
        if not self._free(x, y, r) or self.no.intersects(Point(x, y).buffer(r * 0.45, 4)) or (within is not None and not within.contains(Point(x, y))):
            return False
        self._cells[(math.floor(x), math.floor(y))].append((x, y, r))
        self.beds[kind] += [_r(x), _r(y), _r(s)]
        return True

    def border(self, line: LineString, off: float, cycle: Iterable[str], sides=(1, -1), rows: int = 3, gap=(1.2, 3.2), run=(3.0, 7.5), ends: float = 1.0) -> None:
        """Drifts of flowers along both edges of a path whose half width is ``off``: never one even hedge, with grass between."""
        rng, cycle = self.rng, list(cycle)
        for side in sides:
            s, k, L = ends + rng.uniform(0, 1.5), rng.randrange(len(cycle)), line.length - ends
            while s < L:
                e, drift = min(L, s + rng.uniform(*run)), DRIFTS[cycle[k % len(cycle)]]
                k += 1
                for kind, d, step in drift[:rows]:
                    q = s + rng.uniform(0, step * 0.4)
                    while q < e:
                        swell = 0.75 + 0.25 * math.sin(math.pi * (q - s) / max(e - s, 0.1))      # a drift is widest in its middle
                        a, b = line.interpolate(max(0.0, q - 0.25)), line.interpolate(min(line.length, q + 0.25))
                        n = math.hypot(b.x - a.x, b.y - a.y) or 1.0
                        o = side * (off + d * swell + rng.uniform(-0.12, 0.12))
                        self.plant(kind, (a.x + b.x) / 2 - (b.y - a.y) / n * o, (a.y + b.y) / 2 + (b.x - a.x) / n * o)
                        q += step * rng.uniform(0.85, 1.25)
                s = e + rng.uniform(*gap)

    def carpet(self, zone, mix: dict[str, float], n: int, tries: int = 12, clump: float = 0.0) -> int:
        """``n`` plants over a zone, by weight; ``clump`` gathers them into patches (0 even .. 1 patchy)."""
        rng, got = self.rng, 0
        x0, y0, x1, y1 = zone.bounds
        kinds, weights, inside = list(mix), list(mix.values()), prep(zone)
        ph = [rng.uniform(0, 6.28) for _ in range(4)]
        for _ in range(n * tries):
            if got >= n:
                break
            x, y = rng.uniform(x0, x1), rng.uniform(y0, y1)
            if clump:
                f = 0.5 + 0.25 * (math.sin(x * 0.52 + ph[0]) * math.cos(y * 0.47 + ph[1]) + math.sin(x * 0.21 - y * 0.27 + ph[2]) + 0.4 * math.sin(y * 0.9 + x * 0.6 + ph[3]))
                if rng.random() < clump and f < 0.55:
                    continue
            got += self.plant(rng.choices(kinds, weights)[0], x, y, within=inside)
        return got

    def tree(self, kind: str, x: float, y: float, scale: float = 0.9, petals: int = 5) -> None:
        """A flowering tree; parijat stands in its own fallen flowers."""
        self.trees.append([kind, _r(x), _r(y), _r(scale)])
        self.shed(kind, x, y, scale, petals)

    def shed(self, kind: str, x: float, y: float, scale: float, petals: int = 5) -> None:
        for i in range(petals if kind == 'parijat' else 0):
            a, d = i * 2.4 + self.rng.uniform(-0.4, 0.4), (0.55 + 0.42 * i) * scale
            self.plant('jharan', x + math.cos(a) * d, y + math.sin(a) * d)

    def lotus(self, zone, z: float, n: int, white: float = 0.35, gap: float = 1.15) -> int:
        rng, got, inside, done = self.rng, 0, prep(zone.buffer(-0.55)), []
        if zone.buffer(-0.55).is_empty:
            return 0
        x0, y0, x1, y1 = zone.bounds
        for _ in range(n * 30):
            if got >= n:
                break
            x, y = rng.uniform(x0, x1), rng.uniform(y0, y1)
            if not inside.contains(Point(x, y)) or any((x - a) ** 2 + (y - b) ** 2 < gap * gap for a, b in done):
                continue
            done.append((x, y))
            self.set.append(['kumud' if rng.random() < white else 'kamal', _r(x), _r(y), _r(z), _r(rng.uniform(0.75, 1.15)), _r(rng.uniform(0, 6.28))])
            got += 1
        return got

    def put(self, kind: str, x: float, y: float, z: float, scale: float = 1.0, yaw: float = 0.0) -> None:
        self.set.append([kind, _r(x), _r(y), _r(z, 3), _r(scale), _r(yaw)])

    def pot(self, kind: str, x: float, y: float, z: float, scale: float = 1.0, yaw: float = 0.0) -> None:
        """A pot on a paved floor, unless somebody stands there."""
        if self.folk is None or not self.folk.intersects(Point(x, y).buffer(0.25)):
            self.put(kind, x, y, z, scale, yaw)

    def mala(self, a, b, sag: float = 0.3, kind: str = 'mala') -> None:
        self.malas.append([kind, *(_r(v) for v in a), *(_r(v) for v in b), _r(sag)])

    def data(self) -> dict[str, Any]:
        return {'beds': {k: self.beds[k] for k in sorted(self.beds)}, 'set': self.set, 'trees': self.trees, 'malas': self.malas}


def flora_counts(flora: dict[str, Any]) -> dict[str, int]:
    out: dict[str, int] = defaultdict(int)
    for k, a in flora.get('beds', {}).items():
        out[k] += len(a) // 3
    for key in ('set', 'trees', 'malas'):
        for row in flora.get(key, ()):
            out[row[0]] += 1
    return dict(sorted(out.items()))


def _obox(cx: float, cy: float, hx: float, hy: float, yaw: float = 0.0) -> Polygon:
    c, s = math.cos(yaw), math.sin(yaw)
    return Polygon([(cx + u * c - v * s, cy + u * s + v * c) for u, v in ((-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy))])


def _ellipse(cx: float, cy: float, rx: float, ry: float, wave: float = 0.0, n: int = 48) -> Polygon:
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        k = 1 + wave * math.sin(3 * a)
        pts.append((cx + rx * k * math.cos(a), cy + ry * k * math.sin(a)))
    return Polygon(pts)


def stations(living: dict[str, Any], room: float = 0.95) -> list[Any]:
    """The ground people, animals and birds stand on or walk over."""
    out: list[Any] = []

    def pair(p: Any) -> bool:
        return isinstance(p, (list, tuple)) and len(p) >= 2 and all(isinstance(v, (int, float)) for v in p[:2])

    def walk(o: Any, r: float) -> None:
        if isinstance(o, list):
            for v in o:
                walk(v, r)
            return
        if not isinstance(o, dict):
            return
        if pair(o.get('at')):
            out.append(Point(o['at'][:2]).buffer(r + float(o.get('r') or 0.0)))
        for key in ('route', 'loop', 'path', 'track'):
            pts = [p[:2] for p in o[key] if pair(p)] if isinstance(o.get(key), list) else []
            if len(pts) > 1:
                out.append(LineString(pts + ([pts[0]] if o.get('loop') not in (False, None) and key == 'route' else [])).buffer(r * 0.8))
        for v in o.values():
            walk(v, r)
    walk(living.get('people', []), room)
    walk(living.get('herds', []), room + 0.45)
    walk(living.get('flocks', []), room * 0.6)
    return out


def cameras(presets: Iterable[dict[str, Any]], room: float = 1.5, reach: float = 5.0) -> list[Any]:
    """Ground in front of the postcard cameras that stand at eye height or lower."""
    out = []
    for p in presets:
        e, t = p.get('eye'), p.get('target')
        if not e or not t or e[2] > 7:
            continue
        L = math.hypot(t[0] - e[0], t[1] - e[1]) or 1.0
        out += [Point(e[:2]).buffer(room), LineString([e[:2], (e[0] + (t[0] - e[0]) / L * reach, e[1] + (t[1] - e[1]) / L * reach)]).buffer(room * 0.55)]
    return out


HEIGHT = {'genda': 0.55, 'basanti': 0.55, 'mogra': 0.85, 'gudhal': 1.6, 'tulsi': 0.75, 'jangli': 0.5, 'doob': 0.45, 'kans': 2.1, 'sarson': 1.0, 'kamal': 0.5, 'kumud': 0.5, 'gamlaGenda': 0.85, 'gamlaTulsi': 0.95}
OPEN_VIEWS = ('kw_dwarka_ghat', 'kw_dwarka_mandir', 'kw_kansa_from_gokul')


def clear_views(data: dict[str, Any], presets: Iterable[dict[str, Any]], reach: float = 15.0, tall: float = 0.62) -> dict[str, Any]:
    """Keep the foreground of the wide postcards low: no plume, bush or pot between those cameras and their subject."""
    views = [(p['eye'], math.atan2(p['target'][1] - p['eye'][1], p['target'][0] - p['eye'][0]), math.atan(math.tan(math.radians(p['fov']) / 2) * 1.7) + 0.08) for p in presets if p['id'] in OPEN_VIEWS]

    def hides(kind: str, x: float, y: float, s: float) -> bool:
        if HEIGHT.get(kind, 0.0) * s <= tall:
            return False
        return any(math.hypot(x - e[0], y - e[1]) < reach and abs((math.atan2(y - e[1], x - e[0]) - a + math.pi) % (2 * math.pi) - math.pi) < half for e, a, half in views)
    beds = {k: [v for i in range(0, len(b), 3) if not hides(k, b[i], b[i + 1], b[i + 2]) for v in b[i:i + 3]] for k, b in data['beds'].items()}
    return {**data, 'beds': beds, 'set': [q for q in data['set'] if not hides(q[0], q[1], q[2], q[4])]}


# ---- a home and its walls ------------------------------------------------------------------------------------------------------
def dress_hut(G: Garden, h: dict[str, Any], z: float, i: int) -> None:
    """Madhavi on the blind walls, pots at the edge of the verandah, a few bushes at the corners."""
    (cx, cy), (w, d), yaw, ver = h['center'], h['size'], h['yaw'], h.get('verandah') or 0.0
    c, s = math.cos(yaw), math.sin(yaw)
    at = lambda u, v: (cx + u * c - v * s, cy + u * s + v * c)
    hu, hv, k = w / 2, d / 2, 0.82 if h.get('roof') == 'thatch' else 0.92
    # the west and the back wall have no openings (gokul-village.js); the plinth stands 0.25 m proud of them
    for n, (u, v, turn) in enumerate([(-hu - 0.3, -hv * 0.35, -math.pi / 2), (-hu * 0.45, hv + 0.3, math.pi), (hu * 0.5, hv + 0.3, math.pi)]):
        if (i + n) % 3 != 2:
            G.put('lata', *at(u, v), z - 0.02, k * (0.92 + 0.12 * ((i * 7 + n * 3) % 5) / 4), yaw + turn)
    front = -hv - 0.25 - ver - 0.3
    for n, u in enumerate((-hu + 0.15, -hu + 0.75, hu - 0.15, hu - 0.75)):
        G.pot('gamlaTulsi' if (n + i) % 2 else 'gamlaGenda', *at(u, front), z, 0.9 + 0.08 * (n % 3), n * 1.3 + i)
    for u, v, kind in ((-hu - 0.8, hv + 0.75, 'gudhal'), (hu + 0.85, hv + 0.7, 'mogra'), (hu + 0.8, -hv * 0.2, 'gudhal' if i % 2 else 'mogra'), (hu + 0.8, hv * 0.5, 'genda'), (0.0, hv + 0.95, 'mogra'), (-hu - 0.85, hv * 0.6, 'genda'), (-hu - 0.85, hv * 0.3, 'basanti')):
        G.plant(kind, *at(u, v))


def dress_house(G: Garden, h: dict[str, Any], z: float, skip: Iterable[Any] = (), datum: float | None = None) -> None:
    """Nand Bhavan: madhavi and jasmine on the outer walls, garlands under the verandah's eave, pots along the walls of the aangan."""
    (cx, cy), (hx, hy) = h['center'], h['half']
    no = unary_union(list(skip)) if skip else Point(1e6, 1e6)
    for w in h['walls']:
        if w.get('role') != 'outer':
            continue
        (ax, ay), (bx, by) = w['a'], w['b']
        L = math.hypot(bx - ax, by - ay)
        ux, uy = (bx - ax) / L, (by - ay) / L
        nx, ny = (math.copysign(1, ax), 0.0) if abs(ux) < 0.5 else (0.0, math.copysign(1, ay))
        yaw, spots, q = math.atan2(nx, -ny), [], 1.6
        while q < L - 1.2:
            if all(abs(q - o['at']) > o['w'] / 2 + (2.0 if o['kind'] == 'gate' else 0.85) for o in w['openings']):
                spots.append(q)
                q += 2.6
            else:
                q += 0.4
        for i, q in enumerate(spots):
            off = w['t'] / 2 + 0.06
            x, y = cx + ax + ux * q + nx * off, cy + ay + uy * q + ny * off
            if no.intersects(Point(x + nx * 0.4, y + ny * 0.4).buffer(0.5)):
                continue
            if i % 2 == 0:
                G.put('lata', x + nx * 0.04, y + ny * 0.04, z - 0.02, 1.06 + 0.1 * (i % 3), yaw)
            else:
                G.put('bel', x, y, h['floorZ'] + w['h'] + 0.02, 1.1, yaw)
    # genda and mogra in turn along the tiled eave, a swag to each bay, tied to the tips of the rafters (gokul-nandbhavan.js: eave
    # 3.15 m in from the back wall, the tiles falling from pentTop to 0.2 above the beam at the pillars). `datum` is the level those
    # heights count from: the floor, or the ground where the walkthrough model brings its own, lower roof (krishna_house_plan._pent)
    base, sag = (h['floorZ'], 0.3) if datum is None else (datum, 0.18)
    run = h['verandah'][2] - h['court'][2] + 0.55
    pu, pv, c, s_ = h['verandah'][2] - run + 0.02, h['verandah'][3] - run + 0.02, math.cos(h.get('yaw') or 0.0), math.sin(h.get('yaw') or 0.0)

    def at(u: float, v: float, up: float) -> tuple[float, float, float]:
        return cx + u * c - v * s_, cy + u * s_ + v * c, base + up
    eave = h['pentTop'] - (h['pentTop'] - h['verandahBeam'] - 0.2) * run / (h['verandah'][2] - h['court'][2] - 0.2) - 0.1
    for side in (-1, 1):
        for i in range(7):
            G.mala(at(-pu + 2 * pu * i / 7, side * pv, eave), at(-pu + 2 * pu * (i + 1) / 7, side * pv, eave), sag, 'gajra' if i % 2 else 'mala')
        for i in range(5):
            G.mala(at(side * pu, -pv + 2 * pv * i / 5, eave), at(side * pu, -pv + 2 * pv * (i + 1) / 5, eave), sag, 'gajra' if i % 2 else 'mala')
    # pots in the corners of the aangan and at the feet of the far pillars, six metres and more from the makhan mat
    eu, ev = h['court'][2] - 0.5, h['court'][3] - 0.5
    for i, (u, v) in enumerate(((-eu, -ev), (eu, -ev), (eu, ev), (-eu, ev), (-6.57, ev), (-3.94, ev), (3.94, ev), (6.57, ev), (eu, -4.32), (eu, 4.32), (-eu, 4.32))):
        x, y, _ = at(u, v, 0.0)
        G.pot('gamlaTulsi' if i % 3 == 1 else 'gamlaGenda', x, y, h['courtZ'], 0.86 + 0.05 * (i % 3), i * 1.3)


def hang_khamba(G: Garden, kb: dict[str, Any]) -> None:
    """Garlands on the arcades of the Chaurasi Khamba: the lane front, both ends, and the court (the porch has its own, khamba.js)."""
    (cx, cy), s, top = kb['center'], kb['step'], kb['z'] + kb['h'] + 0.05
    x0, x1, y0, y1 = cx - 6.5 * s, cx + 6.5 * s, cy - 3.5 * s, cy + 3.5 * s
    for i in [k for k in range(13) if not 5 <= k <= 7]:
        G.mala((x0 + i * s, y0 - 0.21, top), (x0 + (i + 1) * s, y0 - 0.21, top), 0.42, 'gajra' if i % 2 else 'mala')
    for j in range(7):
        for x in (x0 - 0.21, x1 + 0.21):
            G.mala((x, y0 + j * s, top), (x, y0 + (j + 1) * s, top), 0.42, 'gajra' if j % 2 else 'mala')
    for i in range(1, 12):
        G.mala((x0 + i * s, y0 + s + 0.21, top), (x0 + (i + 1) * s, y0 + s + 0.21, top), 0.36, 'mala' if i % 2 else 'gajra')


def hang_mandapa(G: Garden, v: dict[str, Any]) -> None:
    """Garlands from the outer beams of the Mandir's open hall (vrindavan.js: columns at +-2.2 and half - 0.45, beam 3.5 above the floor)."""
    md = v['mandir']
    (px, py), hm = md['mandapa']['center'], md['mandapa']['size'][0] / 2
    g, top, o = (-(hm - 0.45), -2.2, 2.2, hm - 0.45), v['z'] + md['jagatiH'] + 0.15 + 3.5 + 0.3, hm - 0.45 + 0.22
    for i in range(3):
        sag, k = 0.36 if i != 1 else 0.6, ('mala', 'gajra')
        for side in (-1, 1):
            G.mala((px + g[i], py + side * o, top), (px + g[i + 1], py + side * o, top), sag, k[i % 2])
            G.mala((px + side * o, py + g[i], top), (px + side * o, py + g[i + 1], top), sag, k[i % 2])


# ---- grounds both worlds share: the mandir court of Vrindavan and the Krishna Gyan garden --------------------------------------
def _court(v: dict[str, Any]) -> tuple[float, float, float, float]:
    """The paved court of kund and mandir: x0, y0, x1, y1 (vrindavan.js: xW, xE, oy)."""
    pk, ay = v['parikrama'], v['axisY']
    oy = pk['half'][1] + pk['width'] / 2
    return v['kund']['center'][0] - oy - 0.35, ay - oy - 0.3, pk['center'][0] + pk['half'][0] + pk['width'] / 2 + 0.3, ay + oy + 0.3


def _vraj_ground(v: dict[str, Any]) -> list[Any]:
    x0, y0, x1, y1 = _court(v)
    ay, (jx, jy), (cx, cy), g = v['axisY'], v['jhula']['pos'], v['goshala']['pos'], v['ghat']
    out = [box(x0, y0, x1, y1), box(x0 - 7.8, ay - 4.6, x0 + 0.8, ay + 4.6), box(jx - 2.6, y1 - 0.5, jx + 2.6, jy + 3.1), box(cx - 7.5, cy - 5.1, cx + 4.5, cy + 4.7)]
    u0, u1 = -(g['landLen'] + 2.7), 5.0                                                                      # the ghat's own frame: u to the water
    c, s = math.cos(g['yaw']), math.sin(g['yaw'])
    out.append(_obox(g['center'][0] + (u0 + u1) / 2 * c, g['center'][1] + (u0 + u1) / 2 * s, (u1 - u0) / 2, g['halfWidth'] + 0.8, g['yaw']))
    out += [Point(p[:2]).buffer(0.6) for p in v['lampPosts']] + [Point(p['pos'][:2]).buffer(1.3) for p in v['seats']]
    if v.get('story'):
        out += [Point(v['story']['stage']).buffer(2.6), LineString(v['story']['walkLoop']).buffer(0.8)]
    return out


def _gyan_ground(y: dict[str, Any]) -> list[Any]:
    (qx, qy), k = y['center'], y.get('k', 1.0)
    P = lambda a, b: (qx + a * k, qy + b * k)
    out = [box(*P(-8.9, -5.6), *P(8.9, 6.2)), box(*P(-20.8, 2.3), *P(20.8, 26.2)), Point(y['fountain']['pos']).buffer(6.9 * k), Point(y['dais']['pos']).buffer((y['dais'].get('r', 0.9) + 0.6) * k), _obox(*y['mandap']['pos'], 4.0 * k, 4.0 * k)]
    out += [Point(P(a, b)).buffer(2.1 * k) for a, b in ((-6.9, -6.9), (6.9, -6.9), (-7.4, -16.6), (7.4, -16.6))]
    out += [Point(P(a, b)).buffer(r * k) for a, b, r in ((9.7, 2.2, 1.7), (-9.2, 2.6, 1.7))]                       # boulders on the bank (vrindavan-sanctuary.js)
    return out + [LineString([P(-9, -8.2), P(-5.6, -9.7)]).buffer(k), LineString([P(6.5, -12.4), P(16.4, -15.8)]).buffer(1.23 * k), box(*P(-3.7, -34.6), *P(3.7, -16.2)), box(*P(-1.4, -7), *P(1.4, -3.8))]


WILD = {'jangli': 6, 'doob': 1.4, 'mogra': 0.6, 'basanti': 0.7, 'genda': 0.5}      # what grows in the groves


def _dress_vraj(G: Garden, v: dict[str, Any], groves: tuple[int, int, int]) -> None:
    """Borders at the edge of the stone court, carpets under the groves, lotus in the kund."""
    x0, y0, x1, y1 = _court(v)
    ay, jx, jy = v['axisY'], *v['jhula']['pos']
    e = 0.1
    for (a, b), side in ((((x0, y0 - e), (x1, y0 - e)), -1), (((x0, y1 + e), (jx - 3.0, y1 + e)), 1), (((jx + 2.8, y1 + e), (x1, y1 + e)), 1), (((x1 + e, y0), (x1 + e, y1)), -1), (((x0 - e, y0), (x0 - e, ay - 4.8)), 1),
                         (((x0 - e, ay + 4.8), (x0 - e, y1)), 1), (((jx - 2.7, y1 + 0.6), (jx - 2.7, jy + 2.9)), 1), (((jx + 2.7, y1 + 0.6), (jx + 2.7, jy + 2.9)), -1)):
        G.border(LineString([a, b]), 0.0, ('genda', 'mogra', 'jangli', 'gudhal', 'basanti', 'tulsi'), sides=(side,), gap=(0.4, 1.6), ends=0.3)
    for zone, n in zip((box(x0 - 1, y1 + 0.6, x1, y1 + 13.8), box(x0 + 9, y0 - 13.6, x1, y0 - 0.6), box(x0 - 13, ay + 7, x0 - 0.4, ay + 22)), groves):
        G.carpet(zone, WILD, n, clump=0.7)
    q, (kx, ky) = v['kund']['waterHalf'], v['kund']['center']
    G.lotus(box(kx - q, ky - q, kx + q, ky + q).difference(box(kx - 1.6, ky - 1.6, kx + 1.6, ky + 1.6)), v['kund']['waterZ'], 26, 0.4, 1.2)


def _dress_gyan(G: Garden, y: dict[str, Any], n: int) -> None:
    """Flowers round the fountain plaza and over the garden's grass, thickest beside the slab paths."""
    (qx, qy), k = y['center'], y.get('k', 1.0)
    fx, fy = y['fountain']['pos']
    for i, deg in enumerate((28, 48, 112, 128, 172, 192, 212, 236, 252, 288, 304, 330, 346)):      # pots round the plaza, between its four paths
        a = math.radians(deg)
        G.pot('gamlaTulsi' if i % 3 == 1 else 'gamlaGenda', fx + math.cos(a) * 5.95 * k, fy + math.sin(a) * 5.95 * k, y['z'] + 0.045 * k, 1.25, i * 1.3)
    for i in range(9):                                                    # lotus in the great basin, outside the ring where the water falls
        a = i * 0.698 + 0.2
        G.put('kumud' if i % 3 == 1 else 'kamal', fx + math.cos(a) * 2.72 * k, fy + math.sin(a) * 2.72 * k, y['z'] + 0.385 * k, 0.52 * k, i * 2.1)
    # where the paving meets the grass: two rows round the plaza, one round each small fountain, and along both sides of the slab paths
    P = lambda a, b: (qx + a * k, qy + b * k)
    low, mixed = ('genda', 'jangli', 'mogra', 'basanti', 'doob', 'genda', 'tulsi'), ('gudhal', 'jangli', 'mogra', 'jangli', 'basanti')
    for r, kinds in ((6.95, low), (8.0, mixed)):
        G.border(LineString(Point(fx, fy).buffer(r * k, 24).exterior.coords), 0.05, kinds, sides=(1,), gap=(0.1, 0.5))
    for a, b in ((-6.9, -6.9), (6.9, -6.9), (-7.4, -16.6), (7.4, -16.6)):
        G.border(LineString(Point(P(a, b)).buffer(2.12 * k, 16).exterior.coords), 0.05, low, sides=(1,), gap=(0.1, 0.6))
    for a, b, w in ((P(0, -22.2), P(0, -19.7), 2.4), (P(-9.0, -8.2), P(-5.6, -9.7), 1.8), (P(6.5, -12.4), P(16.2, -15.8), 2.0)):
        G.border(LineString([a, b]), (w / 2 + 0.1) * k, low, gap=(0.1, 0.6), ends=0.2)
    for s in (-1, 1):                                                     # the grass bank on either side of the pool, up to the foot of the rock
        G.carpet(box(*P(min(s * 9.2, s * 18.8), -5.4), *P(max(s * 9.2, s * 18.8), 2.2)), {'jangli': 5, 'doob': 2, 'mogra': 1, 'gudhal': 0.8, 'basanti': 0.8}, n // 3, clump=0.35)
    G.carpet(Point(y['fountain']['pos']).buffer(11.8 * k), {'jangli': 4, 'doob': 2.4, 'mogra': 1, 'genda': 1.5, 'basanti': 1.2}, n, clump=0.5)
    G.carpet(box(qx - 18.4 * k, qy - 21 * k, qx + 18.4 * k, qy + 4 * k), WILD, n, clump=0.6)


def _dress_talab(G: Garden, t: dict[str, Any], shift: int, lotus: int, white: float, wild: int) -> None:
    ring = _ellipse(*t['center'], t['rx'] + 2.25, t['ry'] + 2.25, 0.05, 64)
    cyc = ('genda', 'mogra', 'jangli', 'basanti', 'gudhal', 'doob')
    G.border(LineString(ring.exterior.coords), 0.0, cyc[shift % 6:] + cyc[:shift % 6], sides=(-1,), gap=(0.5, 2.2), run=(2.5, 6.0))
    G.carpet(ring.buffer(5.0).difference(ring.buffer(1.6)), {'jangli': 3, 'doob': 4, 'mogra': 0.6}, wild, clump=0.6)
    G.lotus(_ellipse(*t['center'], t['rx'] - 0.7, t['ry'] - 0.7, 0.05), t['waterZ'], lotus, white, 1.1)


# ---- Shri Krishna's World ------------------------------------------------------------------------------------------------------
def _precincts(w: dict[str, Any]) -> list[Any]:
    """Everything built, dug or paved, as tight footprints."""
    g, v, y, d, m = w['gokul'], w['vrindavan'], w['gyan'], w['dwarka'], w['mathura']
    out = [box(-0.5, -0.4, 34.5, 30.5), box(12.4, -6.2, 21.6, 0.4), box(33.8, 1.6, 53.2, 28.4), box(-7.2, -32.4, 41.2, -4.8), box(10.2, -45.0, 23.8, -30.0)]
    for t in g['huts']:
        vd, c, s = t.get('verandah') or 0.0, math.cos(t['yaw']), math.sin(t['yaw'])
        out.append(_obox(t['center'][0] + s * vd / 2, t['center'][1] - c * vd / 2, t['size'][0] / 2 + 0.3, t['size'][1] / 2 + vd / 2 + 0.3, t['yaw']))
        f = t['size'][1] / 2 + vd + 1.4                                                                       # the way in
        out.append(_obox(t['center'][0] + s * f, t['center'][1] - c * f, 1.1, 1.5, t['yaw']))
        if t.get('garden'):
            (x0, y0), (x1, y1) = t['garden']
            out.append(box(min(x0, x1) - 0.2, min(y0, y1) - 0.2, max(x0, x1) + 0.2, max(y0, y1) + 0.2))
    out += [Point(g['banyan']['pos']).buffer(5.0), Point(g['well']['pos']).buffer(2.3), Point(g['potter']['wheel']).buffer(3.6), box(15.2, -61, 28.8, -51.6)]
    out += [Point(p).buffer(0.8) for p in g['potter']['pots']] + [Point(p[:2]).buffer(1.0) for p in g['bananas']] + [Point(p).buffer(1.9) for p in g['haystacks']]
    out += [Point(g['dungStack'][:2]).buffer(1.4), Point(g['gaushala']['cart']['pos'][:2]).buffer(2.6), Point(g['ghat']['kadamba']).buffer(0.8)]
    out += [_ellipse(*t['center'], t['rx'] + 2.6, t['ry'] + 2.6, 0.05) for t in w['talabs']] + [Point(-3.1, 42.6).buffer(1.3), Point(-19.7, -28.8).buffer(1.3), Point(-49.1, -12.4).buffer(1.1)]      # two string cots, a boulder
    out += _vraj_ground(v) + _gyan_ground(y)
    # the fortress with its glacis and road, the river gate, the golden city
    fx, fy = m['center']
    hu, hv = m['half']
    out += [box(fx - hu - 10, fy - hv - 10.6, fx + hu + 10, fy + hv + 4.6), box(fx - 12.6, fy + hv, fx - 3.7, fy + hv + 11.4), box(fx + 3.7, fy + hv, fx + 12.6, fy + hv + 11.4), box(fx - 3.8, -128, fx + 3.8, -48), box(-8.5, -119, 4.5, -90)]
    c = d['court']
    out.append(box(-328, c[1] - 3.4, c[2] + 6.5, c[3] + 3.4))
    return out


def _bank(water, dist: float) -> list[LineString]:
    """The shoreline moved ``dist`` metres inland (negative: out over the water)."""
    g = water.buffer(dist, 6)
    return [LineString(p.exterior.coords) for p in (g.geoms if hasattr(g, 'geoms') else [g])]


def krishna_flora(w: dict[str, Any], presets: list[dict[str, Any]], water, trees: Iterable[list[Any]] = (), nauka: dict[str, Any] | None = None) -> dict[str, Any]:
    """The planting of Gokul, Vrindavan, Mathura and Dwarka."""
    roads = [(r, LineString(r['points'])) for r in w['roads']]
    lanes = unary_union([ln.buffer(r['width'] / 2 + 0.12) for r, ln in roads])
    built = _precincts(w)
    folk = stations(w['living']) + cameras(presets) + [Point(f['pos'][:2]).buffer(1.2) for f in w['fastTravel']]
    trunks = [Point(p[1], p[2]).buffer(0.55 if p[0] in ('shrub_flowering', 'flower_clump', 'grass_ornamental') else 0.4) for p in w['planting']['plants']]
    G = Garden(5227, [*built, lanes, water.buffer(0.35), *trunks], folk)
    rng, gk, z0 = G.rng, w['gokul'], w['gokul']['z']
    vz, dz = w['vrindavan']['z'], w['dwarka']['z']

    # ---- trees
    for t in trees:
        G.tree(*t)
    for t in (('parijat', 3.4, -37.4, 1.0), ('parijat', 30.8, -37.4, 1.0), ('champa', -9.6, -38.4, 0.82), ('champa', 44.0, -37.6, 0.85), ('parijat', 52.4, -28.6, 0.95), ('champa', 73.6, -12.6, 0.86), ('parijat', -42.2, -27.4, 0.95),
              ('champa', -65.4, -28.4, 0.85), ('parijat', -16.6, 47.6, 0.92), ('champa', -37.4, 45.6, 0.86), ('parijat', -135.6, -41.6, 1.0), ('parijat', -100.6, -41.8, 0.96), ('champa', -139.4, -46.4, 0.9), ('champa', -96.4, -46.6, 0.86),
              ('parijat', -134.4, 72.4, 0.95), ('champa', -101.6, 82.6, 0.9), ('parijat', -127.6, 64.2, 0.9), ('champa', -108.4, 62.6, 0.85), ('parijat', -44.6, -103.2, 1.0), ('champa', -16.4, -104.6, 0.95), ('parijat', -58.4, -101.6, 0.92), ('champa', -70.2, -104.4, 0.95),
              ('champa', -246.6, 6.4, 0.95), ('parijat', -245.8, -21.6, 0.95), ('champa', -247.2, -30.8, 0.9), ('parijat', -247.0, 16.6, 0.9)):
        if not G.no.intersects(Point(t[1], t[2]).buffer(0.45)):
            G.tree(*t)
    trunk = prep(unary_union([Point(t[1], t[2]).buffer(0.45) for t in G.trees]))
    G.no = _Both(G.no, trunk)

    # ---- every lane between its flowers
    village = ('genda', 'mogra', 'jangli', 'gudhal', 'basanti', 'tulsi', 'doob')
    grove = ('jangli', 'mogra', 'genda', 'gudhal', 'jangli', 'basanti')
    kinds = {'braj-road-west': (('jangli', 'doob', 'gudhal', 'basanti', 'kans', 'jangli'), 2, (3.0, 8.0)), 'gokul-gyan': (grove, 3, (0.8, 2.8)), 'mandir-road': (grove, 3, (0.6, 2.0)), 'mandir-east': (grove, 3, (0.6, 2.0)),
             'mathura-road': (('jangli', 'gudhal', 'kans', 'basanti'), 3, (1.0, 3.0)), 'river-gate-path': (('jangli', 'kans', 'doob'), 2, (2.0, 5.0)), 'ghat-road': (('genda', 'mogra', 'tulsi'), 3, (0.8, 1.6)), 'well-path': (('tulsi', 'genda'), 2, (0.8, 1.8))}
    main = next(ln for r, ln in roads if r['id'] == 'braj-road-east')      # before the Chaurasi Khamba the flowers hardly stop
    a, b = main.project(Point(-24, -45)), main.project(Point(56, -44))
    G.border(LineString([main.interpolate(a + (b - a) * i / 40).coords[0] for i in range(41)]), 2.4, ('genda', 'mogra', 'basanti', 'gudhal', 'genda', 'jangli', 'tulsi'), gap=(0.1, 0.7), run=(3.5, 7.0))
    for r, ln in roads:
        cycle, rows, gap = kinds.get(r['id'], (village, 3, (0.9, 2.8)))
        G.border(ln, r['width'] / 2 + 0.1, cycle, rows=rows, gap=gap)

    # ---- Gokul: the lawns before the Chaurasi Khamba, the strips along Nand Bhavan, the talabs, the homes
    for x0, x1 in ((-10.8, 10.0), (24.0, 47.0)):
        lawn = box(x0, -42.2, x1, -32.6)
        G.border(LineString([(x0, -32.4), (x1, -32.4)]), 0.0, ('genda', 'mogra', 'gudhal'), sides=(-1,), gap=(0.5, 1.2))
        G.border(LineString([((10.0 if x0 < 0 else 24.0), -41.6), ((10.0 if x0 < 0 else 24.0), -33.0)]), 0.1, ('genda', 'tulsi', 'basanti'), sides=((1,) if x0 < 0 else (-1,)), gap=(0.4, 1.0))
        G.carpet(lawn, {'doob': 5, 'jangli': 2.2, 'mogra': 0.4}, 150, clump=0.7)
    for ln, side in ((LineString([(0.2, -0.7), (12.2, -0.7)]), -1), (LineString([(21.8, -0.7), (33.8, -0.7)]), -1), (LineString([(-6.6, -4.6), (12.0, -4.6)]), 1), (LineString([(22.0, -4.6), (40.6, -4.6)]), 1),
                     (LineString([(-7.6, -31.5), (-7.6, -5.0)]), 1), (LineString([(41.6, -31.5), (41.6, -5.0)]), -1), (LineString([(-0.9, 0.6), (-0.9, 29.6)]), 1), (LineString([(0.4, 30.9), (33.6, 30.9)]), 1)):
        G.border(ln, 0.0, ('genda', 'mogra', 'gudhal', 'tulsi', 'basanti'), sides=(side,), gap=(0.6, 1.8), ends=0.3)
    G.carpet(box(-12, -5.0, 47, 0.2), {'doob': 5, 'jangli': 1.6}, 90, clump=0.4)
    G.carpet(unary_union([box(-12, 0, -0.6, 33), box(-1, 30.6, 36, 36), box(41.4, -32, 48, 1.5), box(-11.6, -32, -7.4, -5)]), {'doob': 5, 'jangli': 1.8}, 230, clump=0.5)
    kz = w['khamba']['z']
    for x in (14.7, 19.3):                                                # pots beside the marble path through the pillared court
        for i, y in enumerate((-10.9, -13.9, -23.1, -26.1)):
            G.pot('gamlaTulsi' if i % 2 else 'gamlaGenda', x, y, kz, 1.05, i * 1.7 + x)
    for i, (t, n, white) in enumerate(zip(w['talabs'], (40, 34, 28), (0.25, 0.6, 0.3))):
        _dress_talab(G, t, i, n, white, 90)
    for i, h in enumerate(gk['huts']):
        dress_hut(G, h, z0, i)
    dress_house(G, gk['house'], z0, [box(33, 1.5, 54, 28.5)], datum=0.0)
    hang_khamba(G, w['khamba'])
    hang_mandapa(G, w['vrindavan'])
    G.border(LineString(Point(gk['banyan']['pos']).buffer(5.1).exterior.coords), 0.0, ('genda', 'tulsi', 'mogra', 'doob'), sides=(-1,), rows=2, gap=(1.6, 3.4))
    G.border(LineString(Point(gk['well']['pos']).buffer(2.4).exterior.coords), 0.0, ('tulsi', 'genda'), sides=(-1,), rows=2, gap=(1.6, 2.6), run=(1.5, 2.6))

    # ---- Vrindavan: a carpet of flowers at the edge of the stone court, under the groves and beside the stair of the falls
    _dress_vraj(G, w['vrindavan'], (330, 300, 80))
    _dress_gyan(G, w['gyan'], 250)
    qx, qy = w['gyan']['center']
    for s in (-1, 1):
        G.border(LineString([(qx + s * 4.9, qy - 44), (qx + s * 4.9, qy - 28)]), 0.0, ('mogra', 'genda', 'jangli'), sides=(-s,), gap=(0.5, 1.4))
        gx, gy = w['vrindavan']['ghat']['center']                         # either side of the Yamuna ghat
        G.border(LineString([(gx + s * 16.0, gy + 9.0), (gx + s * 16.0, gy - 1.0)]), 0.0, ('genda', 'mogra', 'gudhal'), sides=(s,), gap=(0.5, 1.5))
        G.border(LineString([(gx + s * 3.4, gy + 9.6), (gx + s * 15.6, gy + 9.6)]), 0.0, ('genda', 'mogra', 'tulsi', 'basanti'), sides=(s,), gap=(0.5, 1.4), ends=0.2)

    # ---- the Yamuna: kans on the sandbanks, lotus rafts in the slack water; none at the ghats, the bridge or the sea
    nauka = nauka or {'moored': [], 'sailing': []}                          # each boat with its length, and the rounds of those under way
    hulls = unary_union([LineString([(x + 3.4 * math.sin(a), y - 3.4 * math.cos(a)), (x - 3.4 * math.sin(a), y + 3.4 * math.cos(a))]).buffer(1.9) for x, y, a in nauka['moored']] + [LineString(b['route']).buffer(2.6) for b in nauka['sailing']])
    quiet = unary_union([hulls, box(8, -70, 40, -48), box(-138, -70, -98, -40), box(-37, -100, -23, -48), box(-9, -100, 5, -88), box(-440, -330, -238, 330)]
                        + [Point(p['at'][:2]).buffer(2.0) for p in w['living'].get('people', []) if p.get('at')])
    river = box(-238, -140, 126, -30).difference(quiet)
    near = prep(river)
    for dist, step, share in ((0.95, 1.05, 0.62), (2.0, 1.2, 0.5)):
        for ln in _bank(water, dist):
            q = rng.uniform(0, step)
            while q < ln.length:
                p = ln.interpolate(q)
                if near.contains(p) and rng.random() < share and math.sin(p.x * 0.19 + 1.3) + math.sin(p.x * 0.43 + p.y * 0.3) > -0.45:
                    G.plant('kans', p.x + rng.uniform(-0.3, 0.3), p.y + rng.uniform(-0.3, 0.3))
                q += step * rng.uniform(0.8, 1.3)
    for ln in _bank(water, 4.2):
        G.border(ln, 0.0, ('jangli', 'doob', 'jangli', 'gudhal'), sides=(1,), rows=2, gap=(6.0, 14.0)) if ln.length < 60 else None
    raft = 0.0
    for ln in _bank(water, -2.6):
        q = 3.0
        while q < ln.length:
            p = ln.interpolate(q)
            if near.contains(p):
                spot = Point(p.x, p.y).buffer(rng.uniform(1.8, 3.0)).intersection(water.buffer(-0.8)).intersection(river)
                if not spot.is_empty:
                    raft += G.lotus(spot, w['vrindavan']['ghat']['waterZ'], rng.randint(4, 8), 0.3, 1.0)
            q += rng.uniform(9.0, 17.0)
    for s in (-1, 1):                                                     # and beside the steps of both ghats, clear of the boats
        G.lotus(box(-118 + s * 18.5 - 2.5, -61.5, -118 + s * 18.5 + 2.5, -57.0).intersection(water.buffer(-0.8)).difference(hulls), w['vrindavan']['ghat']['waterZ'], 9, 0.35, 1.0)
        G.lotus(box(22 + s * 9.6 - 2.2, -61.5, 22 + s * 9.6 + 2.2, -58.6).intersection(water.buffer(-0.8)).difference(hulls), w['vrindavan']['ghat']['waterZ'], 7, 0.35, 1.0)

    # ---- Mathura: the river bank outside the red walls
    fx, fy = w['mathura']['center']
    south = box(-92, -119, 34, -92)
    for s in (-1, 1):
        G.border(LineString([(fx + s * 13.4, -118.6), (fx + s * 50, -118.6)]), 0.0, ('gudhal', 'jangli', 'basanti', 'kans', 'mogra'), sides=(s,), gap=(1.0, 3.0))
    G.carpet(south, {'jangli': 5, 'doob': 4, 'gudhal': 0.7, 'kans': 1.2, 'basanti': 0.6}, 420, clump=0.7)

    # ---- Dwarka: flowers in the stone planters, coconut palms in their wells, hibiscus and champa along the walls
    dw = w['dwarka']
    (dx, dy), c = dw['center'], dw['court']
    for i, (x, y, hx, hy) in enumerate(dw['planters']):                   # stone planters of the court, long beds by the gate and at the head of the ghat
        top, nx, ny = dz + 0.45, max(2, round((hx - 0.2) / 0.41)), max(2, round((hy - 0.2) / 0.41))
        for n in range(nx * ny):
            u, v = (n % nx - (nx - 1) / 2) * 2 * (hx - 0.2) / nx, (n // nx - (ny - 1) / 2) * 2 * (hy - 0.2) / ny
            G.put(('genda', 'basanti', 'mogra')[(n + i) % 3 if i % 2 else (n % 2)], x + u, y + v, top, 0.8 if (n + i) % 3 < 2 else 0.66, n * 2.1)
        if x < dx - 26:                                                   # the sea stays in view over the beds of the ghat
            continue
        for t in ((0.0,) if hx > hy else (-0.55, 0.55)):
            tree = i % 2 and hx > hy
            G.put('champa' if tree else 'gudhal', x, y + t * hy, top - 0.02, 0.5 if tree else 1.1 if hx > hy else 0.85, i * 1.1 + t)
    for i, (x, y) in enumerate(dw.get('palms', ())):
        G.put('nariyal', x, y, dz + 0.2, 0.92 + 0.07 * (i % 4), i * 2.3)
        for n in range(5):
            a = n * 1.257 + i
            G.put('genda' if n % 2 else 'basanti', x + math.cos(a) * 0.62, y + math.sin(a) * 0.62, dz + 0.3, 0.7, a)
    for i, (x, y) in enumerate(dw['pavilions']):                          # pots at the seaward corners of the four pavilions, along the head of the ghat
        for j, (u, v) in enumerate(((-1.7, -3.6), (-1.7, 3.6), (-0.8, -3.55), (-0.8, 3.55))):
            G.pot('gamlaTulsi' if (i + j) % 4 == 1 else 'gamlaGenda', x + u, y + v, dz + 0.02, 1.2 if j < 2 else 0.95, (i + j) * 1.3)
    out = LineString([(-305, c[3] + 3.6), (c[2] + 6.8, c[3] + 3.6), (c[2] + 6.8, dy + 5.2)]), LineString([(-305, c[1] - 3.6), (c[2] + 6.8, c[1] - 3.6), (c[2] + 6.8, dy - 5.2)])
    G.border(out[0], 0.0, ('gudhal', 'genda', 'mogra', 'jangli'), sides=(1,), gap=(1.0, 2.6))
    G.border(out[1], 0.0, ('gudhal', 'genda', 'mogra', 'jangli'), sides=(-1,), gap=(1.0, 2.6))
    G.carpet(box(-250, -46, -238, 32), {'jangli': 4, 'doob': 3, 'gudhal': 0.6, 'basanti': 0.6}, 130, clump=0.5)

    # ---- mustard in flower, and meadow flowers wherever a walker passes
    for f in w['land'].get('fields', ()):
        x0, y0, x1, y1 = f['rect']
        field, y, row = box(x0, y0, x1, y1), y0 + 0.4, 0
        while y < y1:
            x = x0 + 0.3 + 0.35 * (row % 2)
            while x < x1:
                G.plant('sarson', x + rng.uniform(-0.12, 0.12), y + rng.uniform(-0.1, 0.1), within=prep(field))
                x += 0.74
            y, row = y + 0.86, row + 1
    walk = unary_union([ln.buffer(r['width'] / 2 + 9.0) for r, ln in roads if r['id'] != 'braj-road-west'])
    G.carpet(walk, {'jangli': 5, 'doob': 2.4, 'gudhal': 0.3}, 1000, clump=0.75)
    G.carpet(LineString([(-240, -9), (-92, -41)]).buffer(16), {'jangli': 5, 'doob': 2}, 220, clump=0.75)
    data = clear_views(G.data(), presets)
    data['beds'].update(braj_woods(w, water, G.no))
    return data


def braj_woods(w: dict[str, Any], water, no) -> dict[str, list[float]]:
    """The forest of Braj on Govardhan's ridge and on the hills round the valley: tamal and arjun with palash in flower among
    them, thick in the folds of the land and open on its shoulders. The valley floor keeps its meadows and its curated groves."""
    rng, beds = random.Random(1108), {k: [] for k in WOOD_KINDS}
    cx, cy = w['land']['hills']['center']
    taken: dict[tuple[int, int], list[tuple[float, float, float]]] = defaultdict(list)

    def stand(x: float, y: float, r: float) -> None:
        taken[(int(x // 9), int(y // 9))].append((x, y, r))

    for p in w['planting']['plants']:
        if not p[0].startswith(('shrub', 'flower', 'grass')):
            stand(p[1], p[2], 5.0)
    ridge = prep(Polygon([(-232, 98), (-150, 112), (-86, 112), (-20, 86), (60, 80), (112, 84), (128, 60), (520, 60), (520, 620), (-330, 620), (-330, 128)]))
    shy = [LineString(r['points']).buffer(r['width'] / 2 + 3.0) for r in w['roads']] + [Point(p['at'][:2]).buffer(6.0) for p in w['living'].get('people', []) if p.get('at')]
    keep = _Both(no, prep(unary_union([water.buffer(16.0), box(cx - 1, cy - 1, cx, cy), *(g.buffer(4.0) for g in _precincts(w)), *shy])))
    for x0, y0, x1, y1, step in ((-330, 84, 130, 178, 5.8), (-330, 178, 520, 620, 11.0), (108, -300, 520, 178, 9.6), (-260, -640, 520, -236, 11.0)):
        for _ in range(int((x1 - x0) * (y1 - y0) / (step * step) * 5)):
            x, y = rng.uniform(x0, x1), rng.uniform(y0, y1)
            far = math.hypot((x - cx) * 0.86, (y - cy) * 1.06)
            if far > 590 or not (ridge.contains(Point(x, y)) or far > 205):
                continue
            fold = 0.5 + 0.22 * (math.sin(x * 0.041 + 0.7) * math.cos(y * 0.037 + 1.9) + math.sin(x * 0.019 - y * 0.026 + 4.0) + 0.7 * math.sin(x * 0.083 + y * 0.061))
            if fold < 0.3 + 0.2 * rng.random():
                continue
            s = rng.uniform(0.85, 1.2) * (1.0 + 0.85 * min(1.0, max(0.0, (far - 210) / 220)))
            r, i, j = step * (0.9 + 0.25 * rng.random()), int(x // 9), int(y // 9)
            if any((px - x) ** 2 + (py - y) ** 2 < ((r + pr) / 2) ** 2 for a in range(i - 1, i + 2) for b in range(j - 1, j + 2) for px, py, pr in taken.get((a, b), ())) or keep.intersects(Point(x, y)):
                continue
            stand(x, y, r)
            grove = math.sin(x * 0.031 + 2.1) + math.sin(y * 0.043 - x * 0.012)
            beds['palash' if rng.random() < (0.3 if grove > 1.0 else 0.05) else 'arjun' if rng.random() < 0.42 - 0.12 * grove else 'tamal'] += [_r(x, 1), _r(y, 1), _r(s)]
    return beds


# ---- the Vrindavan and Gokul corner of Dream Lake City ---------------------------------------------------------------------------
def corner_flora(spec: dict[str, Any], vr: dict[str, Any], gokul: dict[str, Any], presets: Iterable[dict[str, Any]]) -> dict[str, Any]:
    """A smaller planting for a corner that shares its frame with a whole city: borders, groves, the talab and the homes."""
    g, y, t, z0 = gokul, vr['sanctuary'], vr['talab'], gokul['z']
    lane, ghat = LineString(g['lane']['points']), LineString(g['ghat']['path'])
    paths = [(p, LineString(p['points'])) for p in spec['paths'] if len(p['points']) > 1]
    paved = [lane.buffer(g['lane']['width'] / 2 + 0.12), ghat.buffer(1.9)] + [ln.buffer(p['width'] / 2 + 0.15) for p, ln in paths] + [LineString(vr['ghat']['approach']).buffer(1.6)]
    waters = [Polygon(spec['lake']['polygon'])] + [Polygon(q['polygon']) for q in spec.get('extendedLakes', [])]
    waters += [Polygon(q['polygon']) for q in spec['majorPonds'] + spec['pocketPonds']] + [LineString(q['points']).buffer(q['width'] / 2) for q in spec.get('aareRivers', [])]
    water = unary_union([q.buffer(0) for q in waters])
    doors = []
    for h in g['huts']:
        c, s = math.cos(h['yaw']), math.sin(h['yaw'])
        vd = h.get('verandah') or 0.0
        f = h['size'][1] / 2 + vd + 1.4
        doors.append(_obox(h['center'][0] + s * vd / 2, h['center'][1] - c * vd / 2, h['size'][0] / 2 + 0.3, h['size'][1] / 2 + vd / 2 + 0.3, h['yaw']))
        doors.append(_obox(h['center'][0] + s * f, h['center'][1] - c * f, 1.1, 1.5, h['yaw']))
        if h.get('garden'):
            (x0, y0), (x1, y1) = h['garden']
            doors.append(box(min(x0, x1) - 0.2, min(y0, y1) - 0.2, max(x0, x1) + 0.2, max(y0, y1) + 0.2))
    props = [Point(g['banyan']['pos']).buffer(5.0), Point(g['well']['pos']).buffer(2.3), Point(g['potter']['wheel']).buffer(3.2), _ellipse(*t['center'], t['rx'] + 2.15, t['ry'] + 2.15, 0.05), Point(g['gaushala']['cart']['pos'][:2]).buffer(2.6)]
    props += [Point(p[:2]).buffer(1.9) for p in g['haystacks'] + g['gaushala'].get('hay', [])] + [Point(p[:2]).buffer(0.8) for p in g['potter']['pots']] + [Point(p[:2]).buffer(1.0) for p in vr['greenery']['bananas']]
    gx, gy = g['ghat']['center']
    props += [box(gx - 5.6, gy - 6, gx + 5.6, gy + 4.4)]
    hx, hy = g['house']['center']
    props += [box(hx + 16.6, hy - 13, hx + 35.6, hy + 13), box(hx - 4.7, hy - 19.6, hx + 4.7, hy - 14.6), box(hx - 17.4, hy - 15.4, hx + 17.4, hy + 15.4)]
    small = ('shrub_flowering', 'flower_clump', 'grass_ornamental')
    trunks = [Point(p[1], p[2]).buffer(0.55 if p[0] in small else 0.4) for p in vr['greenery']['plants']]
    ways = [LineString([g['well']['pos'], [236.0, 107.4], [243.0, 105.0]]).buffer(1.0)]
    G = Garden(5227, [*paved, *doors, *props, *ways, water.buffer(0.35), *_vraj_ground(vr), *_gyan_ground(y), *trunks], stations(vr['living']) + cameras(presets))
    bx0, by0, bx1, by1 = g['bounds']
    for tr in (('parijat', 224.6, 109.6, 0.86), ('champa', 262.6, 92.2, 0.76), ('parijat', 277.0, 99.4, 0.82), ('champa', 293.4, 101.2, 0.76), ('parijat', 238.6, 109.4, 0.84), ('champa', 233.4, 146.6, 0.8), ('parijat', 268.8, 143.6, 0.84), ('champa', 254.0, 155.4, 0.82), ('parijat', 176.6, 121.6, 0.88), ('champa', 203.6, 122.4, 0.8)):
        if not G.no.intersects(Point(tr[1], tr[2]).buffer(0.5)):
            G.tree(*tr)
    G.no = _Both(G.no, prep(unary_union([Point(q[1], q[2]).buffer(0.45) for q in G.trees] or [Point(0, 0)])))
    G.border(lane, g['lane']['width'] / 2 + 0.1, ('genda', 'mogra', 'jangli', 'gudhal', 'basanti', 'tulsi'), gap=(0.9, 2.6))
    for p, ln in paths:
        if p['id'].startswith('krishna-gyan'):
            G.border(ln, p['width'] / 2 + 0.1, ('jangli', 'mogra', 'genda', 'gudhal', 'basanti'), gap=(0.6, 1.8))
    for side, x0, x1 in ((-1, hx - 16.8, hx - 4.8), (-1, hx + 4.8, hx + 16.8)):
        G.border(LineString([(x0, hy - 15.7), (x1, hy - 15.7)]), 0.0, ('genda', 'mogra', 'gudhal', 'tulsi'), sides=(side,), gap=(0.6, 1.8), ends=0.3)
    G.border(LineString([(hx - 17.7, hy - 14.4), (hx - 17.7, hy + 14.6)]), 0.0, ('genda', 'mogra', 'gudhal', 'tulsi'), sides=(1,), gap=(0.6, 1.8), ends=0.3)
    for i, h in enumerate(g['huts']):
        dress_hut(G, h, z0, i)
    dress_house(G, g['house'], z0, [box(hx + 16, hy - 13.6, hx + 37, hy + 13.6)])
    hang_mandapa(G, vr)
    _dress_talab(G, t, 0, 16, 0.3, 60)
    _dress_vraj(G, vr, (210, 170, 30))
    _dress_gyan(G, y, 150)
    village = box(bx0 + 0.8, by0 + 4.5, bx1 - 1.5, by1 - 1.0)
    G.carpet(village, {'jangli': 5, 'doob': 2, 'gudhal': 0.25, 'mogra': 0.3}, 330, clump=0.7)
    return G.data()


class _Both:
    """Two prepared shapes asked as one."""

    def __init__(self, *shapes):
        self.shapes = shapes

    def intersects(self, g) -> bool:
        return any(s.intersects(g) for s in self.shapes)
