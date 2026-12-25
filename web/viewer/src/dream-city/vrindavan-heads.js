// Sculpted heads for the people of Vrindavan, Gokul and Shri Krishna's World (geometry and face textures from
// MakeHuman's CC0 data, scripts/build_vrindavan_heads_mh.py): a face of its own for every group of characters, an
// eyeball with a cornea that a bone turns, upper lids that slide over it, lashes, a jaw and two corners of a smile;
// hair groomed clump by clump over the scalp; and the shading of all of it (added to the cast's material).
import * as THREE from 'three';
import { unzlibSync } from 'three/addons/libs/fflate.module.js';
import { HEADS, HEAD_FACE, HEAD_TOPO } from './vrindavan-heads.generated.js';
import { B } from '../lake-city/people-kit.js';
import { mulberry32 } from '../util.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), clamp01 = (v) => clamp(v, 0, 1), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Face bones, appended to a figure's skeleton as children of the head (l: the figure's left, x < 0). */
export const FB = { LID_L: 34, LID_R: 35, SMILE_L: 36, SMILE_R: 37, JAW: 38, EYE_L: 39, EYE_R: 40 };
export const FACE_BONES = 7;
const BONE_OF = [B.SPINE2, B.NECK, B.HEAD, FB.LID_L, FB.LID_R, FB.SMILE_L, FB.SMILE_R, FB.JAW];

const bytes = (z) => {
  const bin = typeof atob === 'function' ? atob(z) : Buffer.from(z, 'base64').toString('binary'), p = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) p[i] = bin.charCodeAt(i);
  return unzlibSync(p);
};
let _topo = null;
function topo() {
  if (_topo) return _topo;
  const raw = bytes(HEAD_TOPO.z), n = HEAD_TOPO.nv, nt = HEAD_TOPO.nt, dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  let o = 0;
  const uv = new Uint16Array(n * 2), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), ix = new Uint16Array(nt * 3);
  for (let i = 0; i < n * 2; i++, o += 2) uv[i] = dv.getUint16(o, true);
  for (let i = 0; i < n * 4; i++) si[i] = BONE_OF[raw[o++]];
  for (let i = 0; i < n * 4; i++) sw[i] = raw[o++];
  for (let i = 0; i < nt * 3; i++, o += 2) ix[i] = dv.getUint16(o, true);
  return (_topo = { n, nt, uv, si, sw, ix });
}

// ---------------------------------------------------------------------------------------------------------------------
// where hair grows: the hairline's height over the brow by azimuth round the skull (0 front, pi back)
// ---------------------------------------------------------------------------------------------------------------------
const LINE = [[0, 0.050], [0.3, 0.0485], [0.55, 0.045], [0.78, 0.034], [0.95, 0.012], [1.08, -0.016], [1.2, -0.028], [1.28, -0.012], [1.4, 0.006], [1.72, 0.008], [1.9, -0.022], [2.2, -0.066], [2.6, -0.082], [3.2, -0.086]];
const lineAt = (az) => { for (let i = 1; i < LINE.length; i++) if (az <= LINE[i][0]) return lerp(LINE[i - 1][1], LINE[i][1], (az - LINE[i - 1][0]) / (LINE[i][0] - LINE[i - 1][0])); return LINE.at(-1)[1]; };
const azOf = (x, z) => Math.atan2(Math.abs(x), -(z + 0.02));
/** 0 skin .. 1 scalp at a rest position; `mark` is the head's landmarks, `high` raises the front line (metres). */
export const HEAD_NAMES = Object.keys(HEADS);
export function scalp(x, y, z, mark, high = 0) {
  const az = azOf(x, z), h = mark.browY + lineAt(az) + high * smooth(1.0, 0.5, az) + 0.0022 * Math.sin(Math.abs(x) * 310 + 1) * smooth(0.9, 0.2, az);
  return smooth(-0.004, 0.006, y - h);
}

const _heads = new Map();
/** One head as a kit-like geometry (adult rest frame) with its landmarks. */
export function loadHead(name, { high = 0 } = {}) {
  const key = `${name}|${high}`;
  if (_heads.has(key)) return _heads.get(key);
  const T = topo(), d = HEADS[name], raw = bytes(d.z), n = T.n, dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const pos = new Float32Array(n * 3), acc = [0, 0, 0];
  for (let i = 0; i < n * 3; i++) { const k = i % 3; acc[k] = (acc[k] + dv.getUint16(i * 2, true)) & 65535; pos[i] = d.lo[k] + (acc[k] / 65535) * (d.hi[k] - d.lo[k]); }
  // smooth normals, welded over the texture seams
  const weld = new Map(), id = new Uint32Array(n), nn = new Float64Array(n * 3), IX = T.ix;
  for (let i = 0; i < n; i++) { const k = `${Math.round(pos[i * 3] * 4e4)},${Math.round(pos[i * 3 + 1] * 4e4)},${Math.round(pos[i * 3 + 2] * 4e4)}`; if (!weld.has(k)) weld.set(k, i); id[i] = weld.get(k); }
  for (let t = 0; t < IX.length; t += 3) {
    const a = IX[t] * 3, b = IX[t + 1] * 3, c = IX[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (let k = 0; k < 3; k++) { const w = id[IX[t + k]] * 3; nn[w] += x; nn[w + 1] += y; nn[w + 2] += z; }
  }
  const nrm = new Int8Array(n * 3), mask = new Uint8Array(n * 3), mark = d.mark;
  for (let i = 0; i < n; i++) {
    const w = id[i] * 3, l = Math.hypot(nn[w], nn[w + 1], nn[w + 2]) || 1;
    for (let k = 0; k < 3; k++) nrm[i * 3 + k] = Math.round((nn[w + k] / l) * 127);
    // red: body skin (cards may bind to it); green 64: a sculpted face; blue: the scalp, up to 110
    mask[i * 3] = 255; mask[i * 3 + 1] = 64; mask[i * 3 + 2] = Math.round(110 * scalp(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], mark, high));
  }
  const A = (array) => ({ array, count: array.length });
  const geo = { attributes: { position: { array: pos, count: n }, normal: A(nrm), uv: A(T.uv), aPartMask: A(mask), skinIndex: A(T.si), skinWeight: A(T.sw) }, index: { array: IX, count: IX.length }, mark };
  _heads.set(key, geo);
  return geo;
}

/** Eyeballs with a cornea, and lashes along the lid margins (all in the adult rest frame). */
export function addEyes(m, mark, { iris = 0.52, lash = 1, LAYER, layerCode }) {
  const [ex, ey, ez, r0] = mark.eye, r = r0 * 0.985, R = 11, S = 22, code = layerCode(LAYER.skin, 0), thI = Math.asin(iris), k = 0.278 / iris, balls = [], lashes = [];
  for (const s of [-1, 1]) {
    const bone = s < 0 ? FB.EYE_L : FB.EYE_R, base = m.nv;
    for (let i = 0; i <= R; i++) {
      const th = (i / R) ** 0.85 * 1.78, bulge = 1 + 0.05 * (1 - smooth(0, thI * 1.12, th));
      for (let j = 0; j < S; j++) {
        const a = (j / S) * Math.PI * 2, dx = Math.sin(th) * Math.cos(a), dy = Math.sin(th) * Math.sin(a), dz = -Math.cos(th);
        const id = m.vert(s * ex + dx * r * bulge, ey + dy * r * bulge, ez + dz * r * bulge, dx, dy, dz, [1, 1, 0], code, bone);
        m.uv[id * 2] = Math.round(clamp01(0.5 + dx * k) * 65535); m.uv[id * 2 + 1] = Math.round(clamp01(0.5 + dy * k) * 65535);
        // (the ball's own direction, for the lids' shade: kept where the plane's coordinates are clamped)
        if (i && j) { const q = (a, b) => base + (i - 1) * S + a, w = (a) => base + i * S + a; m.tri(q(j - 1), w(j), w(j - 1)); m.tri(q(j - 1), q(j), w(j)); }
        if (i && j === S - 1) { const q = (a) => base + (i - 1) * S + a, w = (a) => base + i * S + a; m.tri(q(j), w(0), w(j)); m.tri(q(j), q(0), w(0)); }
      }
    }
    balls.push([base, m.nv]);
    if (!lash) continue;
    const rnd = mulberry32(s < 0 ? 71 : 72), d0 = m.nv;
    for (const [part, n, len, sg] of [['lidU', 72, 0.0082 * lash, 1], ['lidL', 26, 0.0022 * lash, -1]]) {
      const c = mark[part], at = (x) => c[0] + x * (c[1] + x * (c[2] + x * (c[3] + x * c[4]))), a = Math.max(-0.8, c[5]), b = Math.min(0.93, c[6] + 0.03);
      const lid = sg > 0 ? (s < 0 ? FB.LID_L : FB.LID_R) : B.HEAD;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5 + (rnd() - 0.5) * 0.7) / n, xo = lerp(a, b, t), yo = at(xo) - (sg > 0 ? 0.085 + 0.125 * smooth(0.12, 0.55, t) : -0.03), zo = -Math.sqrt(Math.max(0.05, 1 - xo * xo - yo * yo));
        const rr = r0 + 0.0014, p = [xo * rr, yo * rr, zo * rr], L = len * (0.55 + 0.6 * smooth(0.05, 0.75, t)) * (0.8 + 0.35 * rnd()) * (0.55 + 0.45 * Math.sin(Math.PI * clamp01(t * 0.92 + 0.08)));
        // out from the lid, fanned along it, the upper row curling up
        const fan = (t - 0.42) * 1.15 + (rnd() - 0.5) * 0.14, d = [xo * 0.35 + fan * 0.75, sg > 0 ? 0.02 : -0.45, zo * 1.15], dl = Math.hypot(...d), w = 0.00058 * (sg > 0 ? 1 : 0.5), q = [];
        for (let u = 0; u <= 3; u++) {
          const f = u / 3, up = sg > 0 ? 0.62 * f * f : -0.25 * f * f;
          q.push([p[0] + (d[0] / dl) * L * f, p[1] + (d[1] / dl) * L * f + up * L * 0.8, p[2] + (d[2] / dl) * L * f * (1 - 0.3 * f)]);
        }
        let prev = null;
        for (let u = 0; u <= 3; u++) {
          const hw = w * (1 - (u / 3) * 0.92), P = q[u], ids = [-1, 1].map((e) => m.vert(s * (ex + P[0] + e * hw), ey + P[1], ez + P[2], s * 0.2 * e, 0.4, -1, [0, 0.235, 0.102], layerCode(LAYER.hair, 0), lid));
          for (const e of ids) { m.uv[e * 2] = 0; m.uv[e * 2 + 1] = 0; m.mask[e * 4] = 0; m.mask[e * 4 + 1] = 4; m.mask[e * 4 + 2] = 5; }
          if (prev) { m.tri(prev[0], prev[1], ids[1]); m.tri(prev[0], ids[1], ids[0]); }
          prev = ids;
        }
      }
    }
    (m.detail ||= []).push([d0, m.nv]); lashes.push([d0, m.nv]);
  }
  return { balls, lashes };
}

// ---------------------------------------------------------------------------------------------------------------------
// hair: clumps of strands rooted all over the scalp, combed by a flow, falling under gravity, kept off the head
// ---------------------------------------------------------------------------------------------------------------------
const CQ = [0, 1.695, -0.028];
/** The head's (and neck's) outer radius by direction from the skull's centre. */
function radiusMap(m, head) {
  const NA = 72, NB = 48, R = new Float32Array(NA * NB).fill(0), P = m.pos;
  const put = (a, b, r) => { a = ((a % NA) + NA) % NA; if (b >= 0 && b < NB) R[b * NA + a] = Math.max(R[b * NA + a], r); };
  for (let i = head.v0; i < head.v1; i++) {
    const x = P[i * 3] - CQ[0], y = P[i * 3 + 1] - CQ[1], z = P[i * 3 + 2] - CQ[2], r = Math.hypot(x, y, z);
    if (Math.abs(x) > 0.0775 && y < 0.01 && y > -0.1) continue;     // (not the ears: hair lies behind and over them)
    const a = Math.floor(((Math.atan2(x, -z) / (Math.PI * 2)) + 0.5) * NA), b = Math.floor((Math.acos(clamp(y / r, -1, 1)) / Math.PI) * NB);
    put(a, b, r);
  }
  for (let pass = 0; pass < 8; pass++) { const C = R.slice(); for (let b = 0; b < NB; b++) for (let a = 0; a < NA; a++) if (!C[b * NA + a]) { let s = 0, n = 0; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const bb = b + j, v = bb < 0 || bb >= NB ? 0 : C[bb * NA + ((a + i + NA) % NA)]; if (v) { s += v; n++; } } if (n) R[b * NA + a] = s / n; } }
  const at = (a, b) => R[clamp(b, 0, NB - 1) * NA + (((a % NA) + NA) % NA)] || 0.1;
  return (x, y, z) => {
    const r = Math.hypot(x, y, z) || 1, a = ((Math.atan2(x, -z) / (Math.PI * 2)) + 0.5) * NA - 0.5, b = (Math.acos(clamp(y / r, -1, 1)) / Math.PI) * NB - 0.5;
    const a0 = Math.floor(a), b0 = Math.floor(b), fa = a - a0, fb = b - b0;
    return lerp(lerp(at(a0, b0), at(a0 + 1, b0), fa), lerp(at(a0, b0 + 1), at(a0 + 1, b0 + 1), fa), fb);
  };
}

// style: n clumps, len(root) metres, flow(p, root, t) -> direction, wave [amplitude, turns per metre], gravity, lift off the
// head, width of a clump, stiff (how fast it turns into the flow), keep(root) -> grown here
const st0 = (x) => (x < 0 ? -1 : 1);
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const TANG = (p, d) => { const n = norm([p[0] - CQ[0], p[1] - CQ[1], p[2] - CQ[2]]), k = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; return norm([d[0] - n[0] * k, d[1] - n[1] * k, d[2] - n[2] * k]); };
// the way round the head from the brow to the nape on a root's own side, sloping down by `dn`
const AROUND = (p, s, dn, out = 0) => { const a = Math.atan2(p[0], -(p[2] + 0.028)); return TANG(p, [Math.cos(a) * s + Math.sin(a) * out, -dn, Math.sin(a) * s - Math.cos(a) * out]); };
export const HAIR = {
  // a small boy's soft mop: from the whorl forward over the brow and down round the ears, curling at the tips
  mop: { cut: 1.585, n: 860, seg: 9, taper: 0.55, len: (p) => 0.050 + 0.006 * smooth(-0.02, -0.08, p[2]) - 0.018 * smooth(1.66, 1.62, p[1]), wave: [0.0040, 9], gravity: 0.35, lift: 0.0085, width: 0.0076, stiff: 0.45,
    flow: (p) => { const d = [p[0] - 0.012, -0.03, p[2] - 0.03]; return TANG(p, [d[0] * 9 + 0.16, -0.25, d[2] * 9]); } },
  // short, combed to one side (grown villagers without a turban, older boys)
  short: { n: 760, seg: 8, len: (p) => 0.040 + 0.016 * smooth(1.73, 1.79, p[1]) - 0.018 * smooth(1.68, 1.62, p[1]), wave: [0.0014, 7], gravity: 0.12, lift: 0.0056, width: 0.0074, stiff: 0.6, taper: 0.5, pin: true,
    flow: (p) => { const top = smooth(1.70, 1.75, p[1]); return TANG(p, [lerp(p[0] * 2, 0.45, top), lerp(-1, 0.1, top), lerp(0.45, 1, top)]); } },
  // drawn back from a centre parting into a knot or a plait at the nape
  parted: { cut: 1.6, n: 780, seg: 12, len: (p) => 0.10 + 0.115 * smooth(0.05, -0.08, p[2]), wave: [0.0010, 5], gravity: 0.0, lift: 0.0050, width: 0.0098, stiff: 0.55, part: true, back: [0, 1.632, 0.075],
flow: (p, r) => { const s = r[0] < 0 ? -1 : 1, a = Math.abs(Math.atan2(p[0], -(p[2] + 0.028))); return a > 2.35 && p[1] < 1.72 ? TANG(p, [st0(p[0]) * -0.6, (1.632 - p[1]) * 12, 0.2]) : AROUND(p, s, 0.30 + 0.55 * smooth(0.9, 0.2, a) + 0.5 * smooth(1.74, 1.79, p[1])); } },
  // Krishna's: swept back under the crown, long soft waves falling behind the ears to the shoulders and the back
  curls: { n: 600, seg: 14, len: (p) => lerp(0.24, 0.30, smooth(-0.05, 0.05, p[2])) - 0.05 * smooth(1.68, 1.62, p[1]), wave: [0.0088, 6.5], gravity: 0.9, lift: 0.0085, width: 0.0128, stiff: 0.42, taper: 0.45, pin: true, swing: 1,
    flow: (p, r) => { const s = r[0] < 0 ? -1 : 1, a = Math.abs(Math.atan2(p[0], -(p[2] + 0.028))); return p[1] < 1.60 || a > 2.0 ? [s * 0.10 * smooth(2.8, 2.0, a), -1, p[1] < 1.6 ? 0.04 : 0.25] : AROUND(p, s, 0.22 + 0.5 * smooth(1.2, 1.9, a) + 0.35 * smooth(1.73, 1.78, p[1])); } },
  // Kishor Krishna's under the pagri: soft waves over the ears to the nape (his long curls are laid over them, ./vrindavan-divine.js)
  kishor: { n: 820, seg: 15, len: (p) => lerp(0.22, 0.31, smooth(-0.06, 0.04, p[2])), wave: [0.0085, 9.5], comb: 1.5, gravity: 0.8, lift: 0.0095, width: 0.0140, stiff: 0.45, taper: 0.4, swing: 0.6, pin: true,
    flow: (p, r) => { const s = r[0] < 0 ? -1 : 1, a = Math.abs(Math.atan2(p[0], -(p[2] + 0.028))); return p[1] < 1.615 || a > 2.1 ? [s * 0.16 * smooth(2.8, 2.0, a), -1, p[1] < 1.6 ? -0.02 : 0.2] : AROUND(p, s, 0.26 + 0.8 * smooth(1.15, 1.75, a) + 0.3 * smooth(1.73, 1.78, p[1])); } },
  // Shri Radha's: drawn from the parting in one soft wave over the temple and the top of the ear to the nape
  radha: { cut: 1.592, n: 980, seg: 16, len: (p) => 0.15 + 0.10 * smooth(0.05, -0.08, p[2]), wave: [0.0046, 7.5], comb: 2.4, gravity: 0.0, lift: 0.0088, width: 0.0112, stiff: 0.5, part: true, back: [0, 1.632, 0.075],
    flow: (p, r) => { const s = r[0] < 0 ? -1 : 1, a = Math.abs(Math.atan2(p[0], -(p[2] + 0.028))); return a > 2.35 && p[1] < 1.72 ? TANG(p, [st0(p[0]) * -0.6, (1.632 - p[1]) * 12, 0.2]) : AROUND(p, s, 0.26 + 0.42 * smooth(0.9, 0.2, a) + 0.5 * smooth(1.74, 1.79, p[1]) + 0.55 * smooth(1.05, 1.6, a) * smooth(1.63, 1.70, p[1])); } },
  // Bal Krishna's: soft curls drawn off the brow, tumbling round the ears and over the nape
  ringlets: { cut: 1.578, n: 1180, seg: 15, len: (p) => lerp(0.042, 0.112, smooth(1.635, 1.72, p[1])) * (1 - 0.36 * smooth(0.02, 0.08, p[2])) + 0.02 * smooth(-0.02, 0.05, p[2]) * smooth(1.68, 1.74, p[1]), wave: [0.0090, 13], gravity: 0.8, lift: 0.0105, width: 0.0064, stiff: 0.42, taper: 0.5, swing: 0.8,
    flow: (p, r) => { const s = r[0] < 0 ? -1 : 1, a = Math.abs(Math.atan2(p[0], -(p[2] + 0.028))); return p[1] < 1.615 || a > 2.2 ? [s * 0.14, -1, p[1] < 1.6 ? 0.03 : 0.2] : AROUND(p, s, 0.35 + 0.75 * smooth(0.9, 1.6, a), 0.05); } },
};

// (whiskers grow where `region` says, from the landmarks of the face itself)
const LIP = (big) => (p, k) => smooth(0.006 + 0.025 * big, 0.026 * big, Math.abs(p[0])) * (p[2] < k.mouth[2] + 0.012 ? 1 : 0) * smooth(k.nose[1] - 0.0045, k.nose[1] - 0.0085, p[1]) * smooth(k.mouth[1] + 0.0045, k.mouth[1] + 0.0085, p[1]);
export const WHISKERS = {
  moustache: (big = 1, up = 0) => ({ n: Math.round(230 + 80 * big), seg: 8, width: 0.0034, taper: 0.55, lift: 0.0034, stiff: 0.5, gravity: 0, wave: [0.0006, 60], region: LIP(Math.min(1.1, big)), len: (p) => Math.max(0.010, 0.040 * big - Math.abs(p[0]) * 0.8),
    flow: (p, r) => { const s = r[0] < 0 ? -1 : 1, a = Math.abs(p[0]); return [s, -0.42 + smooth(0.012, 0.03, a) * 0.2 + up * smooth(0.028, 0.046, a) * 2.0, 0.15 + 0.75 * smooth(0.012, 0.04, a)]; } }),
  beard: (L = 0.05) => ({ n: 620, seg: 8, width: 0.0062, taper: 0.45, lift: 0.0050, stiff: 0.35, gravity: 0.25, wave: [0.0022, 26], swing: L > 0.03 ? 0.25 : 0,
    region: (p, k) => { const a = Math.abs(p[0]), top = k.mouth[1] - 0.010 + 0.058 * smooth(0.040, 0.066, a) ** 1.2 + 0.004 * smooth(0.0, 0.012, a) * smooth(0.03, 0.02, a); return p[2] < -0.045 && p[1] > k.chin - 0.030 && p[1] < 1.66 ? smooth(top + 0.002, top - 0.003, p[1]) : 0; },
    len: (p) => L * (0.35 + 0.65 * smooth(0.06, 0.012, Math.abs(p[0]))), flow: (p) => [p[0] * 5, -1, -0.35 * smooth(0.03, 0.0, Math.abs(p[0])) - 0.05] }),
};

/** Grow one style on a head. `S` (optional) keeps long hair off the shoulders: radial(y, az) of the dressed body. */
export function groom(m, head, headGeo, name, { seed = 1, LAYER, layerCode, S = null, scale = 1, thick = 1, keep = null, under = 0, over = {} } = {}) {
  const st = { ...(typeof name === 'string' ? HAIR[name] : name), ...over }, rnd = mulberry32(seed * 977 + 5), P = m.pos, IX = headGeo.index.array, mark = headGeo.mark, rad = radiusMap(m, head);
  // roots: area-weighted over the scalp's triangles
  const tris = [], cum = [];
  let area = 0;
  for (let t = 0; t < IX.length; t += 3) {
    const a = head.v0 + IX[t], b = head.v0 + IX[t + 1], c = head.v0 + IX[t + 2];
    const s = (m.mask[a * 4 + 2] + m.mask[b * 4 + 2] + m.mask[c * 4 + 2]) / 330;
    if (st.region ? st.region([0, 1, 2].map((k) => (P[a * 3 + k] + P[b * 3 + k] + P[c * 3 + k]) / 3), mark) < 0.02 : s < 0.45 || m.mask[a * 4 + 1] !== 64) continue;
    const u = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]), v = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k]);
    area += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) * (0.5 + 0.8 * smooth(0.02, -0.07, P[a * 3 + 2]));
    tris.push([a, b, c]); cum.push(area);
  }
  const d0 = m.nv, SEG = st.seg || 9, code = (t) => layerCode(LAYER.hair, st.swing ? st.swing * smooth(0.35, 1, t) : 0.1 * t * t);
  for (let i = 0; i < st.n; i++) {
    const q = ((i + rnd()) / st.n) * area;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const md = (lo + hi) >> 1; if (cum[md] < q) lo = md + 1; else hi = md; }
    let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const [a, b, c] = tris[lo], root = [0, 1, 2].map((k) => P[a * 3 + k] * (1 - u - v) + P[b * 3 + k] * u + P[c * 3 + k] * v);
    if ((st.region ? st.region(root, mark) < rnd() : scalp(root[0], root[1], root[2], mark, 0) < 0.35) || (keep && !keep(root))) continue;
    if ((st.part && Math.abs(root[0]) < 0.0022 && root[2] < 0.05) || st.skip?.(root)) continue;
    const L = st.len(root) * scale * (0.8 + 0.4 * rnd()), ds = L / SEG, ph = st.comb ? Math.atan2(root[0], -(root[2] + 0.028)) * st.comb + root[1] * 22 * st.comb + rnd() * 0.9 : rnd() * 6.283, w0 = st.width * thick * (0.7 + 0.6 * rnd()), [amp, turns] = st.wave;
    const rn = norm([root[0] - CQ[0], root[1] - CQ[1], root[2] - CQ[2]]), f0 = norm(st.flow(root, root, 0));
    let p = root.slice(), dir = norm([0, 1, 2].map((k) => rn[k] * 0.45 + f0[k] * 0.55));
    const line = [];
    for (let k = 0; k <= SEG; k++) {
      const t = k / SEG; line.push(p.slice());
      const f = norm(st.flow(p, root, t)), g = st.gravity * (0.25 + 0.75 * t);
      dir = norm([lerp(dir[0], f[0], st.stiff), lerp(dir[1], f[1], st.stiff) - g * 0.32, lerp(dir[2], f[2], st.stiff)]);
      p = [p[0] + dir[0] * ds, p[1] + dir[1] * ds, p[2] + dir[2] * ds];
      // off the head: never nearer than the skin and a layer of hair
      const x = p[0] - CQ[0], y = p[1] - CQ[1], z = p[2] - CQ[2], r = Math.hypot(x, y, z), need = rad(x, y, z) + (under ? lerp(0.4, 1, smooth(under - 0.004, under - 0.03, p[1])) : 1) * st.lift * (0.35 + 0.65 * smooth(0, 0.25, t)) * (0.55 + 0.75 * rnd() * 0.6 + 0.2);
      if (r < need || (st.region ? false : st.part ? p[1] > 1.55 : (st.pin && p[1] > 1.63) || r < need + 0.016 && p[1] > 1.625 && t < 0.98)) { const s = need / r; p = [CQ[0] + x * s, CQ[1] + y * s, CQ[2] + z * s]; }
      if (S && p[1] < 1.52) { const azm = Math.atan2(p[0], -(p[2] + 0.02)), rr = S(p[1], azm); const h = Math.hypot(p[0], p[2] + 0.02); if (rr && h < rr + 0.012) { const s = (rr + 0.012) / h; p[0] *= s; p[2] = -0.02 + (p[2] + 0.02) * s; } }
    }
    // cut to one soft line at the nape: a lock that would run on down the back ends there
    if (st.cut) { const cut = st.cut + 0.018 * rnd(); let e = 1; while (e < SEG && line[e + 1][1] >= cut) e++; if (e < SEG) { const full = line.slice(), short = e === 1 ? Math.max(0.08, Math.min(1, (full[0][1] - cut + 0.010) / Math.max(1e-4, full[0][1] - full[1][1]))) : 1; for (let k = 1; k <= SEG; k++) { const q2 = (k / SEG) * e * short, i0 = Math.min(e - 1, Math.floor(q2)), f = q2 - i0; line[k] = [0, 1, 2].map((j) => lerp(full[i0][j], full[i0 + 1][j], f)); } } }
    // hair has no corners: what the scalp and the shoulders pushed aside is drawn out into one soft bend
    for (let e = 0; e < 3; e++) for (let k = 1, a = line[0]; k < SEG; k++) { const b = line[k], c = line[k + 1]; line[k] = [0, 1, 2].map((j) => b[j] * 0.5 + (a[j] + c[j]) * 0.25); a = b; }
    // the clump: a curved ribbon three vertices wide, waving about its line
    const u0 = Math.round(rnd() * 58000), prev = [];
    let had = false;
    for (let k = 0; k <= SEG; k++) {
      const t = k / SEG, A = line[Math.max(0, k - 1)], C = line[Math.min(SEG, k + 1)], T = norm([C[0] - A[0], C[1] - A[1], C[2] - A[2]]), o = line[k];
      const out = norm([o[0] - CQ[0], Math.max(-0.02, o[1] - CQ[1]) * 1.0, o[2] - CQ[2]]);
      let sd = norm([T[1] * out[2] - T[2] * out[1], T[2] * out[0] - T[0] * out[2], T[0] * out[1] - T[1] * out[0]]);
      const nn = norm([sd[1] * T[2] - sd[2] * T[1], sd[2] * T[0] - sd[0] * T[2], sd[0] * T[1] - sd[1] * T[0]]), sgn = nn[0] * out[0] + nn[1] * out[1] + nn[2] * out[2] < 0 ? -1 : 1;
      const am = amp * smooth(0.12, 0.7, t), an = ph + t * L * turns * 6.283, wv = Math.sin(an) * am, wu = Math.cos(an) * am * 0.7;
      const w = w0 * (st.taper ? 1 - st.taper * t : 1) * smooth(-0.12, 0.12, t) * Math.sqrt(Math.max(0, 1 - t ** 3.2)) + 0.0004, ids = [];
      for (let e = -1; e <= 1; e++) {
        const lift = e === 0 ? w * 0.22 : 0, X = [0, 1, 2].map((j) => o[j] + sd[j] * (e * w * 0.5 + wv) + nn[j] * sgn * (lift + Math.max(0, wu))), N = norm([0, 1, 2].map((j) => nn[j] * sgn + sd[j] * e * 0.62));
        const id = m.vert(X[0], X[1], X[2], N[0], N[1], N[2], [0, 0, 0], code(t), X[1] < 1.57 ? [B.HEAD, smooth(1.44, 1.57, X[1]) * 0.75 + 0.25, B.NECK, 1 - (smooth(1.44, 1.57, X[1]) * 0.75 + 0.25)] : B.HEAD);
        m.mask[id * 4] = 0; m.mask[id * 4 + 1] = Math.round(t * 50); m.mask[id * 4 + 2] = 16;      // (blue 16: a groomed clump)
        m.uv[id * 2] = Math.min(65535, u0 + Math.round((e + 1) * 0.5 * w * 380000)); m.uv[id * 2 + 1] = Math.round(clamp01(t * L * 2.2) * 65535);
        ids.push(id);
      }
      if (had) for (let e = 0; e < 2; e++) { m.tri(prev[e], prev[e + 1], ids[e + 1]); m.tri(prev[e], ids[e + 1], ids[e]); }
      had = true; prev.splice(0, 3, ...ids);
    }
  }
  (m.detail ||= []).push([d0, m.nv]);
  return { v0: d0, v1: m.nv };
}

// ---------------------------------------------------------------------------------------------------------------------
// textures and shading
// ---------------------------------------------------------------------------------------------------------------------
let _face = null, _faceUses = 0;
/**
 * The atlas as the eye needs it: the light and shade of every pore at full size, the colour at half size, side by side in
 * one single-channel picture (a third of the memory of the decoded one; the file itself keeps no finer colour).
 * Rows 0..h: brightness. Rows h..1.5h: blue difference on the left, red difference on the right.
 */
export function packFaceAtlas(rgba, w, h) {
  const hw = w >> 1, hh = h >> 1, out = new Uint8Array(w * (h + hh)), cb = new Float32Array(hw * hh), cr = new Float32Array(hw * hh);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2], l = 0.299 * r + 0.587 * g + 0.114 * b, c = (y >> 1) * hw + (x >> 1);
    out[i] = Math.round(l); cb[c] += (b - l) / 1.772; cr[c] += (r - l) / 1.402;
  }
  for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) { const c = y * hw + x, o = (h + y) * w + x; out[o] = Math.max(0, Math.min(255, Math.round(128 + cb[c] / 4))); out[o + hw] = Math.max(0, Math.min(255, Math.round(128 + cr[c] / 4))); }
  return { data: out, width: w, height: h + hh };
}
export function acquireFaceTexture() {
  _faceUses++;
  if (_face) return _face;
  const t = new THREE.DataTexture(new Uint8Array([202, 202, 202, 202, 128, 128]), 1, 6, THREE.RedFormat); t.name = 'vrindavan-faces';
  t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.unpackAlignment = 1; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; t.generateMipmaps = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  if (typeof Image !== 'undefined' && typeof document !== 'undefined') {
    const im = new Image();
    t.userData.ready = new Promise((done) => {
      im.onload = () => {
        try { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true, alpha: false }); x.drawImage(im, 0, 0); const p = packFaceAtlas(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height); t.dispose(); t.image = p; t.needsUpdate = true; c.width = c.height = 0; } catch (e) { console.warn('[living] faces', e); }
        done();
      };
      im.onerror = () => done(); im.src = HEAD_FACE.url;
    });
  }
  t.needsUpdate = true;
  return (_face = t);
}
export function releaseFaceTexture() { if (--_faceUses <= 0) { _face?.dispose(); _face = null; _faceUses = 0; } }

/** Uniforms of a sculpted face. `map` takes the built rest frame back to the adult's: [y0 built, y0 adult, 1/scale, z0]. */
export function faceUniforms(headGeo, { lip = null, tilak = 0, blush = 1, kohl = 1, shyam = 0 } = {}) {
  const k = headGeo.mark;
  return {
    uFaceTex: { value: acquireFaceTexture() }, uFaceTile: { value: k.tile },
    uFaceEye: { value: new THREE.Vector4(k.eye[0], k.eye[1], k.eye[2], k.eye[3]) }, uFaceMark: { value: new THREE.Vector4(k.browY, k.nose[1], k.mouth[1], k.chin) },
    uFaceLip: { value: lip ? new THREE.Vector4(lip[0].r, lip[0].g, lip[0].b, lip[1]) : new THREE.Vector4(0, 0, 0, 0) }, uFaceTilak: { value: tilak }, uShy: { value: shyam }, uFaceFx2: { value: new THREE.Vector2(blush, kohl) },
  };
}

const PARS = /* glsl */`
uniform sampler2D uFaceTex;
uniform float uShy;
uniform float uFaceTile;
uniform vec4 uFaceEye;
uniform vec4 uFaceMark;
uniform vec4 uFaceLip;
uniform float uFaceTilak;
uniform vec2 uFaceFx2;
// brightness at full size above, the two colour differences at half size below it (packFaceAtlas)
vec3 faceTex(vec2 q) {
  float l = texture2D(uFaceTex, vec2(q.x, q.y * 0.6666667)).r;
  vec2 c = vec2(q.x * 0.5, 0.6666667 + clamp(q.y, 0.004, 0.996) * 0.3333333);
  float b = texture2D(uFaceTex, c).r - 0.50196, r = texture2D(uFaceTex, c + vec2(0.5, 0.0)).r - 0.50196;
  return clamp(vec3(l + 1.402 * r, l - 0.344136 * b - 0.714136 * r, l + 1.772 * b), 0.0, 1.0);
}
float fSeg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / max(dot(d, d), 1e-9), 0.0, 1.0)); }
`;
const SKIN = /* glsl */`
    if (vCMask.g > 0.12 && vCMask.g < 0.45) {
      // ---- a sculpted face: the photographed skin (ratio to its own tone) with its painted brows, kajal and lips
      vec2 fuv = vec2((vCUv.x - 0.74) / 0.26, (vCUv.y - 0.28) / 0.44);
      // (his brows: their inner ends a hair lower and the outer lifted, serene and sure; the photograph lies on its side, so height runs along u)
      fuv.x -= step(0.01, uShy) * 3.07 * 0.0012 * clamp((0.031 - abs(hp.x)) / 0.016, -1.0, 1.0) * smoothstep(uFaceEye.y + 0.007, uFaceEye.y + 0.014, hp.y) * smoothstep(uFaceMark.x + 0.030, uFaceMark.x + 0.010, hp.y);
      float fm = smoothstep(0.0, 0.06, fuv.x) * smoothstep(0.0, 0.03, fuv.y) * smoothstep(1.0, 0.97, fuv.y) * smoothstep(1.0, 0.985, fuv.x);
      vec2 tq = vec2((uFaceTile + clamp(fuv.x, 0.004, 0.996)) / ${HEAD_FACE.cols.toFixed(1)}, clamp(fuv.y, 0.004, 0.996));
      vec3 rt = faceTex(tq);
      rt = mix(vec3(1.0), rt * rt * ${HEAD_FACE.range.toFixed(2)}, fm * smoothstep(1.528, 1.562, hp.y));      // (down the neck the photograph gives way to the body's own even skin: no line where they meet)
      float lum = dot(rt, vec3(0.2126, 0.7152, 0.0722));
      vec3 tone = uBodyBase * uSkinTint, body = tone * rt;
      float redder = rt.r / max(rt.g, 0.02), hairD = smoothstep(0.30, 0.09, rt.r);
      float lipK = smoothstep(1.24, 1.8, redder) * (1.0 - hairD) * smoothstep(uFaceMark.z - 0.022, uFaceMark.z - 0.014, hp.y) * smoothstep(uFaceMark.z + 0.018, uFaceMark.z + 0.012, hp.y);
      body = mix(body, uFaceLip.rgb * (0.55 + 0.6 * lum), lipK * uFaceLip.a);
      body = mix(body, mix(vec3(0.02, 0.016, 0.014), uBrowCol, smoothstep(uFaceEye.y + 0.010, uFaceEye.y + 0.014, hp.y)), hairD * 0.96);
      vec2 ck = (vec2(abs(hp.x), hp.y) - vec2(uFaceEye.x * 1.42, uFaceMark.y + 0.002)) / vec2(0.021, 0.0165);
      float bl0 = exp(-dot(ck, ck)) * smoothstep(-0.075, -0.11, hp.z) * uFaceFx2.x + 0.35 * exp(-dot(vec2(hp.x, hp.y - uFaceMark.y) / vec2(0.012, 0.01), vec2(hp.x, hp.y - uFaceMark.y) / vec2(0.012, 0.01))) * smoothstep(-0.15, -0.17, hp.z) * uFaceFx2.x;
      body *= mix(vec3(1.0), vec3(1.34, 0.93, 0.97), min(0.75, bl0 * 0.5));
      vec4 sk = drTri(vCPos, vCNrm, 14.0);
      cCol = clamp(body * (0.985 + sk.a * 0.03), vec3(0.03), vec3(0.84));
      // the scalp under the hair, its edge broken strand by strand
      float sc = vCMask.b * 2.318;
      if (sc > 0.01) {
        float az = atan(hp.x, -(hp.z + 0.02));
        vec4 h1 = textureGrad(uDrDetail, vec2(az * 14.0, hp.y * 9.0), vec2(cFoot * 150.0, 0.0), vec2(0.0, cFoot * 9.0));
        float sk2 = clamp((sc - 0.5) * 2.6 + 0.5 + (h1.b - 0.5) * 2.4 + (h1.r - 0.5) * 1.2, 0.0, 1.0) * smoothstep(0.02, 0.3, sc);
        cCol = mix(cCol, uHairCol * (0.55 + 0.6 * h1.b), sk2 * 0.94);
        hairD = max(hairD, sk2);
      }
      // sandal paste: the urdhva-pundra (1), a kumkum line (2), a bindi (3)
      if (uFaceTilak > 0.5 && hp.z < -0.06) {
        vec2 tp = vec2(abs(hp.x), hp.y - uFaceMark.x);
        float gr = (h_ign(tp) - 0.5);
        if (uFaceTilak < 1.5) {
          tp *= 1.0 + (uFaceTilak - 1.0) * 1.4;      // (a child's is a small one)
          vec3 paste = mix(vec3(0.74, 0.40, 0.12), vec3(0.80, 0.60, 0.27), step(0.01, uShy));      // (saffron on a fair brow, sandal on a dark one)
          float d = min(fSeg(tp, vec2(0.0078, 0.040), vec2(0.0064, 0.014)), min(fSeg(tp, vec2(0.0064, 0.014), vec2(0.0036, 0.0055)), fSeg(tp, vec2(0.0036, 0.0055), vec2(0.0, 0.0035))));
          float g2 = smoothstep(0.00175, 0.0012, d + gr * 0.0005), n2 = smoothstep(0.0046, 0.0036, fSeg(tp, vec2(0.0, 0.002), vec2(0.0, -0.007)) + tp.y * 0.12 + gr * 0.0005);
          cCol = mix(cCol, paste, max(g2, n2 * 0.9) * 0.88);
          float r2 = smoothstep(0.0017, 0.0011, fSeg(tp, vec2(0.0, 0.034), vec2(0.0, 0.0125)) + gr * 0.0004);
          cCol = mix(cCol, vec3(0.58, 0.05, 0.06), r2 * 0.95);
        } else if (uFaceTilak < 2.5) cCol = mix(cCol, vec3(0.60, 0.09, 0.05), smoothstep(0.0026, 0.0017, fSeg(tp, vec2(0.0, 0.034), vec2(0.0, 0.006)) + gr * 0.0005) * 0.92);
        else if (uFaceTilak < 3.5) cCol = mix(cCol, vec3(0.60, 0.02, 0.045), smoothstep(0.0049, 0.0042, length(tp - vec2(0.0, 0.0105)) + gr * 0.0002));
        else {      // (a small bindu, and the pattern of sandal dots that follows the brows)
          cCol = mix(cCol, vec3(0.60, 0.02, 0.045), smoothstep(0.0034, 0.0028, length(tp - vec2(0.0, 0.0065)) + gr * 0.0002));
          float dk = clamp(floor((tp.x - 0.0085) / 0.0068 + 0.5), 0.0, 5.0), dx = 0.0085 + dk * 0.0068;
          float dd2 = length(tp - vec2(dx, 0.0092 + 0.0052 * sin(dk * 0.55) + 0.0006 * dk)) - (0.00125 - 0.0001 * dk);
          cCol = mix(cCol, mix(vec3(0.82, 0.78, 0.72), vec3(0.62, 0.05, 0.08), mod(dk, 2.0)), smoothstep(0.00035, -0.0001, dd2) * 0.95);
        }
      }
      float tz = (exp(-pow(hp.x / 0.03, 2.0) - pow((hp.y - uFaceMark.x - 0.024) / 0.02, 2.0)) + exp(-pow(hp.x / 0.008, 2.0) - pow((hp.y - uFaceMark.y - 0.006) / 0.018, 2.0))) * smoothstep(-0.09, -0.12, hp.z);
      cRough = clamp(0.52 + (sk.b - 0.5) * 0.1 - lipK * 0.2 - tz * 0.1, 0.27, 0.66);
      cRough = mix(cRough, 0.72, hairD);
      // pores and lip lines as relief
      float pFade = fm * (1.0 - smoothstep(0.0014, 0.004, cFoot)) * (1.0 - hairD);
      float hgt = log2(max(lum, 0.08)) * 0.00026;
      vec3 dpx = dFdx(vCPos), dpy = dFdy(vCPos);
      float hx = dFdx(hgt), hy = dFdy(hgt);
      vec3 r1 = cross(dpy, vCNrm), r2 = cross(vCNrm, dpx);
      float det = dot(dpx, r1);
      vec3 bv = abs(det) * vCNrm - sign(det) * (hx * r1 + hy * r2);
      float bl = dot(bv, bv);
      if (pFade > 0.001 && bl > 1e-30 && abs(det) > 1e-20) cDN += (bv * inversesqrt(bl) - vCNrm) * pFade;
      cSheen = vec3(0.22, 0.11, 0.085) * (1.0 - hairD);
      cGlow = cCol * vec3(0.035, 0.021, 0.016) * (1.0 - hairD);
      cWrap = 0.7 * (1.0 - hairD);
    } else if (vCMask.g > 0.5 && vCMask.r > 0.5) {
      // ---- the eye: photographed iris, warm sclera, the lids' shade over it, a clear cornea with the sky in it
      vec2 e2 = vCUv * 2.0 - 1.0;
      float er = length(e2), iR = 0.556;
      cCol = texture2D(uEyeMap, vec2((clamp(0.5 + e2.x * 0.5, 0.01, 0.99) + uEyeTile.x) / uEyeTile.y, 0.5 + e2.y * 0.5)).rgb;
      float ir = smoothstep(iR * 1.04, iR * 0.96, er);
      vec3 scl = mix(vec3(0.84, 0.82, 0.80), vec3(0.78, 0.60, 0.55), smoothstep(0.75, 1.0, abs(e2.x)) * 0.5);
      cCol = mix(scl, cCol * mix(vec3(0.66, 0.6, 0.57), vec3(0.27, 0.29, 0.33), step(0.01, uShy)), ir);     // (his are deep and dark: lotus-dark, not amber)
      cCol *= 1.0 - 0.5 * ir * smoothstep(iR * 0.72, iR * 0.98, er);                     // the limbal ring
      cCol *= 1.0 + ir * 0.8 * smoothstep(0.1, -0.5, e2.y) * smoothstep(0.26, 0.42, er);     // light gathered in the lower iris
      cCol = mix(cCol, vec3(0.012), smoothstep(0.255, 0.225, er));
      float lidS = smoothstep(uFaceEye.y + uFaceEye.w * 0.02, uFaceEye.y + uFaceEye.w * 0.52, hp.y);
      cCol *= (1.0 - 0.5 * lidS) * (1.0 - 0.3 * smoothstep(0.55, 0.95, abs(hp.x * sign(hp.x) - uFaceEye.x) / uFaceEye.w));
      vec3 vN = normalize(vNormal), rv = reflect(-normalize(vViewPosition), vN);
      float c1 = smoothstep(0.955, 0.975, dot(rv, normalize(vec3(-0.42, 0.62, 0.66)))), c2 = smoothstep(0.985, 0.995, dot(rv, normalize(vec3(0.45, -0.25, 0.85))));
      cCol = mix(cCol, vec3(0.84), clamp(c1 + c2 * 0.14, 0.0, 1.0) * (1.0 - 0.4 * lidS));
      cGlow = cCol * (0.03 + 0.16 * c1);
      cRough = 0.06;
    } else `;
const GROOM = /* glsl */`
    float groomF = (1.0 - accent) * step(vCMask.r, 0.006) * step(0.05, vCMask.b) * step(vCMask.b, 0.075);
    float lashF = (1.0 - accent) * step(vCMask.r, 0.006) * step(0.012, vCMask.b) * step(vCMask.b, 0.028);
    if (groomF > 0.5) {
      // a groomed clump: fine strands along it, each clump a shade of its own, roots deep, tips lighter
      float tip = clamp(vCMask.g * 5.1, 0.0, 1.0), pw = fwidth(vCUv.x) * 900.0;
      float n1 = textureGrad(uDrDetail, vec2(vCUv.x * 11.0, vCUv.y * 0.35), dFdx(vCUv) * vec2(11.0, 0.35), dFdy(vCUv) * vec2(11.0, 0.35)).b;
      float n3 = textureGrad(uDrDetail, vec2(vCUv.x * 41.0 + 0.3, vCUv.y * 0.6), dFdx(vCUv) * vec2(41.0, 0.6), dFdy(vCUv) * vec2(41.0, 0.6)).r;
      float sd = clamp(0.5 + (n1 - 0.5) * 1.5 + (n3 - 0.5) * 1.3 * (1.0 - smoothstep(0.4, 2.0, pw)), 0.0, 1.0);
      vec3 hc = mix(uHairCol, uHairGrey.rgb, clamp(uHairGrey.a * (0.75 + 0.5 * n1), 0.0, 1.0));
      hair = hc * (0.42 + 0.85 * sd) * mix(0.62, 1.18, smoothstep(0.0, 0.8, tip));
      float dd = cdu1.x * cdu2.y - cdu2.x * cdu1.y;
      vec3 tv = (cdp2 * cdu1.x - cdp1 * cdu2.x) * (dd < 0.0 ? -1.0 : 1.0);
      float tl = dot(tv, tv);
      if (tl > 1e-24) { strandT = tv * inversesqrt(tl); cardTan = 1.0; }
      hEdge = 0.0; s1 = vec4(0.5 + (n3 - 0.5) * 0.5, 0.5, sd * sd * 0.42 - 0.18, 0.5);
    }
    if (lashF > 0.5) { hair = vec3(0.012, 0.010, 0.010); hEdge = 1.0; }
`;
/** The cast's fragment shader with the sculpted faces, eyes and groomed hair added. */
export function sculptFragment(src) {
  const put = (s, at, add) => { if (!s.includes(at)) throw new Error(`sculpted heads: shader anchor missing: ${at.slice(0, 50)}`); return s.replace(at, add); };
  let s = put(src, 'float hSm(float a, float b, float x)', `${PARS}float h_ign(vec2 p) { return fract(sin(dot(floor(p * 9000.0), vec2(12.9898, 78.233))) * 43758.5453); }\nfloat hSm(float a, float b, float x)`);
  s = put(s, '    if (vCMask.g > 0.5) {', `${SKIN}if (vCMask.g > 0.5) {`);
  s = put(s, '    cCol = mix(hair, vCMask, accent);\n    cRough = mix(0.72', `${GROOM}    cCol = mix(hair, vCMask, accent);\n    cRough = mix(0.72`);
  // Shyam's skin is luminous: in the shade it gathers the light of sky and ground, and its edge takes a breath of warm bronze
  s = put(s, '#include <lights_fragment_end>', `#include <lights_fragment_end>
  if (uShy > 0.0 && cWrap > 0.1) { vec3 sky = reflectedLight.indirectDiffuse; float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0); reflectedLight.indirectDiffuse += sky * uShy + dot(sky, vec3(0.3, 0.5, 0.2)) * vec3(1.05, 0.78, 0.55) * edge * uShy * 0.8; }`);
  return s;
}
