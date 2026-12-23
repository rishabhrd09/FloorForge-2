// Dream Lake City — Himshikhar Cricket: shot naming, scoring and the innings / match state (pure, no DOM/GL).
// Pitch frame as in ./cricket-ball.js: +x from the striker's stumps towards the bowler, +y across, +z up.

const D2R = Math.PI / 180;

/** Formats offered in the HUD. overs / wickets = Infinity for the open net session. */
export const FORMATS = {
  nets: { id: 'nets', label: 'Net session', overs: Infinity, wickets: Infinity, target: null },
  t2: { id: 't2', label: '2-over innings', overs: 2, wickets: 3, target: null },
  t5: { id: 't5', label: '5-over innings', overs: 5, wickets: 5, target: null },
  chase: { id: 'chase', label: 'Target chase', overs: 3, wickets: 4, target: 31 },
};

/** Off side sign in the pitch frame: the striker faces +x, so a right-hander's off side (their right) is -y. */
export const offSign = (hand) => (hand === 'left' ? 1 : -1);

/**
 * Field angle of a direction (vx, vy): 0 = straight back past the bowler, +90 = square on the off side (point),
 * -90 = square on the leg side, +-180 = towards the keeper. Degrees.
 */
export function fieldAngle(vx, vy, hand) {
  return Math.atan2(vy * offSign(hand), vx) / D2R;
}

/**
 * Name the stroke. info = {
 *   contact: bool, swung: bool, face: 1 face | -1 back | 2 edge | 3 handle, exit: [vx, vy, vz], exitSpeed,
 *   batAxis: [x, y, z] unit vector grip -> toe at contact, contactZ: ball height at contact, hand: 'right'|'left',
 *   batSpeed: m/s at contact, lowStance: bool (the batter is down on one knee / very low) }
 * Returns { id, name }.
 */
export function classifyShot(info) {
  const hand = info.hand || 'right';
  if (!info.contact) {
    return info.swung ? { id: 'miss', name: 'Play and miss' } : { id: 'leave', name: 'Leave' };
  }
  if (info.face === 2 || info.face === 3) {
    const ang = fieldAngle(info.exit[0], info.exit[1], hand);
    return { id: 'edge', name: Math.abs(ang) > 110 ? 'Edge' : 'Inside edge' };
  }
  const [vx, vy, vz] = info.exit;
  const h = Math.hypot(vx, vy);
  const elev = Math.atan2(vz, Math.max(1e-6, h)) / D2R;
  const ang = fieldAngle(vx, vy, hand);
  const a = Math.abs(ang);
  const off = ang >= 0;
  const speed = info.exitSpeed ?? Math.hypot(vx, vy, vz);
  // the blade more horizontal than vertical, or a cross-batted stroke the batter chose (a sweep's blade slopes down)
  const cross = Math.abs(info.batAxis?.[2] ?? -1) < 0.55 || info.intent === 'pull' || info.intent === 'cut' || info.intent === 'sweep';
  const low = info.lowStance || info.intent === 'sweep';
  const z = info.contactZ ?? 0.5;
  const lofted = elev > 16 && speed > 18;
  const loft = (s) => (lofted ? { id: `lofted-${s.id}`, name: `Lofted ${s.name.toLowerCase()}` } : s);
  if ((info.intent === 'defence' && speed < 17) || (speed < 11 && (info.batSpeed ?? 0) < 7 && !cross)) {
    return { id: z > 0.75 ? 'back-defence' : 'forward-defence', name: z > 0.75 ? 'Back-foot defence' : 'Forward defence' };
  }
  if (cross) {
    if (!off && low && a > 40) return { id: 'sweep', name: 'Sweep' };
    if (off && a > 55 && a < 135) return { id: 'cut', name: a > 105 ? 'Late cut' : 'Cut' };
    if (!off && a > 40 && a < 150) return z > 1.35 ? { id: 'hook', name: 'Hook' } : { id: 'pull', name: 'Pull' };
    if (!off && a >= 150) return { id: 'glance', name: 'Fine glance' };
    if (off && a <= 55) return loft({ id: 'slash', name: 'Slash through cover' });
  }
  if (a <= 12) return loft({ id: 'straight-drive', name: 'Straight drive' });
  if (off) {
    if (a <= 32) return loft({ id: 'off-drive', name: 'Off drive' });
    if (a <= 75) return loft({ id: 'cover-drive', name: 'Cover drive' });
    if (a <= 115) return loft({ id: 'square-drive', name: 'Square drive' });
    return { id: 'late-cut', name: 'Late cut' };
  }
  if (a <= 35) return loft({ id: 'on-drive', name: 'On drive' });
  if (a <= 120) return loft({ id: 'flick', name: a > 70 ? 'Flick' : 'Flick through mid-wicket' });
  return { id: 'glance', name: 'Leg glance' };
}

/** The rope: an ellipse about the ground's centre (cx = PITCH_MID metres down the pitch from the striker). */
export function makeBoundary({ centreX = 10.06, centreY = 0, rx = 64, ry = 48 } = {}) {
  return {
    centreX, centreY, rx, ry,
    /** > 1 outside the rope */
    k(x, y) { const u = (x - centreX) / rx, v = (y - centreY) / ry; return Math.sqrt(u * u + v * v); },
  };
}

/**
 * Runs the batters complete while the ball is fielded: the fielder gathers it `tCollect` s after the stroke,
 * `throwDist` metres from the stumps it is returned to. A run takes ~3.1 s (first one ~3.6 s from a standing start).
 */
export function runsFromFielding(tCollect, throwDist) {
  if (!(tCollect >= 0)) return 0;
  const T = tCollect + 0.45 + throwDist / 27;          // release + throw at ~27 m/s
  if (T < 3.4) return 0;
  return Math.min(3, 1 + Math.floor((T - 3.4) / 3.0));
}

// ---------------------------------------------------------------------------------------------------------------------
// Innings state
// ---------------------------------------------------------------------------------------------------------------------
export function createMatch(formatId = 'nets') {
  const f = FORMATS[formatId] || FORMATS.nets;
  return {
    format: f, runs: 0, wickets: 0, balls: 0, extras: 0, fours: 0, sixes: 0, dots: 0,
    batterRuns: 0, batterBalls: 0, milestones: [], log: [], lastSix: [], over: [], done: false, result: null,
  };
}

export const oversText = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;

/**
 * Record one delivery. o = { runs, extra: null|'wide'|'noball', wicket: null|'bowled'|'caught'|'hitwicket',
 * boundary: 0|4|6 }. Returns { symbol, legal, milestone: null|50|100, done }.
 */
export function recordBall(m, o) {
  if (m.done) return { symbol: '', legal: false, milestone: null, done: true };
  const legal = !o.extra;
  let symbol;
  let runs = o.runs || 0;
  if (o.extra) {
    runs += 1;
    m.extras += 1;
    symbol = o.extra === 'wide' ? 'Wd' : 'Nb';
  }
  m.runs += runs;
  const batRuns = o.extra === 'wide' ? 0 : (o.runs || 0);
  const before = m.batterRuns;
  m.batterRuns += batRuns;
  if (o.extra !== 'wide') m.batterBalls += 1;
  if (o.boundary === 4) m.fours++;
  if (o.boundary === 6) m.sixes++;
  if (legal) m.balls += 1;
  if (o.wicket) { m.wickets += 1; symbol = 'W'; } else if (!symbol) symbol = runs === 0 ? '\u00b7' : String(runs);
  if (legal && !o.wicket && runs === 0) m.dots++;
  m.lastSix.push(symbol);
  if (m.lastSix.length > 6) m.lastSix.shift();
  m.over.push(symbol);
  m.log.push({ ...o, symbol, legal, total: m.runs, wickets: m.wickets, balls: m.balls });
  let milestone = null;
  for (const ms of [50, 100]) if (before < ms && m.batterRuns >= ms) { milestone = ms; m.milestones.push(ms); }
  const f = m.format;
  if (legal && m.balls % 6 === 0) m.over = [];
  if (f.target != null && m.runs >= f.target) { m.done = true; m.result = `Won with ${Math.max(0, f.overs * 6 - m.balls)} balls to spare`; }
  else if (m.wickets >= f.wickets) { m.done = true; m.result = f.target != null ? `Fell ${f.target - m.runs} short` : `All out for ${m.runs}`; }
  else if (m.balls >= f.overs * 6) {
    m.done = true;
    m.result = f.target != null ? (m.runs >= f.target ? 'Won' : `Fell ${f.target - m.runs} short`) : `${m.runs}/${m.wickets} from ${f.overs} overs`;
  }
  return { symbol, legal, milestone, done: m.done };
}

/** Runs still needed and balls left in a chase, or null. */
export function chaseState(m) {
  const f = m.format;
  if (f.target == null) return null;
  return { need: Math.max(0, f.target - m.runs), balls: Math.max(0, f.overs * 6 - m.balls) };
}
