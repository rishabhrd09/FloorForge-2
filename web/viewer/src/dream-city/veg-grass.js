// Dream Lake City — fine lawn grass zones. The city's one instanced meadow (lake-city/meadow-grass.js) scatters its
// curved-blade tufts over these Dream lawns as well, distance-culled with the rest (no extra draw). Each zone is a plan
// box handed to the meadow's own open-grass test (water, paths, plazas and obstacles stay bare), plus holes (circles)
// and lines (polylines with a clearance) for the stone features that the surface map does not know about.
// Explicit points (already on a raised surface, e.g. the stadium bank) come from the modules as `grassPoints`.

const segDist2 = (x, y, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
  const ex = a[0] + dx * t - x, ey = a[1] + dy * t - y;
  return ex * ex + ey * ey;
};

/** Returns [{ box: [x0, y0, x1, y1], count, h, holes: [[cx, cy, r]], lines: [{ pts, d }] }] (plan metres). */
export function dreamGrassZones(dream) {
  const town = dream?.townscape || {}, zones = [];
  const TG = town.thunGarden;
  if (TG?.y && TG.edgeX != null && TG.lawnX != null) {
    const holes = [];
    if (TG.theatre?.center) holes.push([...TG.theatre.center, (TG.theatre.tiers?.at(-1)?.[1] ?? 4.2) + 0.4]);
    for (const b of TG.belvederes || []) holes.push([(TG.edgeX + TG.lawnX) / 2, b.y, 2.6]);
    if (TG.waterSteps?.y != null) holes.push([TG.edgeX, TG.waterSteps.y, 2.4]);
    zones.push({ box: [TG.edgeX + 0.4, TG.y[0], TG.lawnX - 0.15, TG.y[1]], count: 2400, h: 1.0, holes, mown: true });
  }
  const GR = town.grove;
  if (GR?.marg?.length > 1) {
    const xs = GR.marg.map((p) => p[0]), ys = GR.marg.map((p) => p[1]);
    const holes = [];
    if (GR.pond?.center) holes.push([...GR.pond.center, Math.max(...(GR.pond.r || [4])) + 0.6]);
    for (const c of GR.chabutras || []) if (c.pos) holes.push([...c.pos, (c.half ?? 2) * 1.45]);
    const lines = [{ pts: GR.marg, d: (GR.margWidth ?? 3.4) / 2 + 0.25 }];
    zones.push({ box: [Math.min(...xs) - 22, Math.min(...ys) - 2, Math.max(...xs) + 8, Math.max(...ys) + 4], count: 6400, h: 1.05, holes, lines });
  }
  const WD = town.woodland;
  if (WD?.meadow?.length) {
    const holes = WD.pool?.center ? [[...WD.pool.center, (WD.pool.r ?? 1.5) + 0.5]] : [];
    const lines = [];
    if (WD.rill?.length > 1) lines.push({ pts: WD.rill, d: 0.9 });
    if (WD.boardwalk?.length > 1) lines.push({ pts: WD.boardwalk, d: 1.1 });
    for (const poly of WD.meadow) {
      const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
      const area = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
      // a wildflower meadow: longer grass than the mown lawns
      zones.push({ box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], count: Math.round(area * 8), h: 1.7, holes, lines });
    }
    if (WD.picnic?.length) {
      const xs = WD.picnic.map((p) => p[0]), ys = WD.picnic.map((p) => p[1]);
      zones.push({ box: [Math.min(...xs) - 4, Math.min(...ys) - 4, Math.max(...xs) + 4, Math.max(...ys) + 3], count: 900, h: 1.0, holes, lines });
    }
  }
  const neel = dream?.restaurant;
  if (neel?.center) {
    const [cx, cy] = neel.center;
    zones.push({ box: [cx - 26, cy - 26, cx + 26, cy + 26], count: 4200, h: 1.0, holes: [], lines: [], mown: true });
  }
  return zones;
}

/** True when (x, y) sits in one of the zone's holes or within a line's clearance. */
export function grassZoneBlocked(zone, x, y) {
  for (const [hx, hy, r] of zone.holes || []) if ((x - hx) * (x - hx) + (y - hy) * (y - hy) < r * r) return true;
  for (const { pts, d } of zone.lines || []) {
    const d2 = d * d;
    for (let i = 0; i < pts.length - 1; i++) if (segDist2(x, y, pts[i], pts[i + 1]) < d2) return true;
  }
  return false;
}
