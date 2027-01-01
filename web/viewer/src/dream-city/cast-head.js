// Dream Lake City — the residents' faces (used by ./cast.js on top of the people kit's head).
//
// The kit's head (a MakeHuman-derived mesh: real skull, ears, nostrils, lids) stays; what made the residents read as
// mannequins was everything around it, and that is what this module replaces:
//   - proportions: per resident, a smooth rest-space warp of the face by age (children: short lower face, round full
//     cheeks, small jaw and chin; elders: a softer, fuller lower face, a little jowl), sex and build (fuller cheeks with
//     a heavier body) and a seeded per-person draw (face width and length, jaw, cheeks, chin). Eyes and lashes ride
//     rigidly with the warp at the eye's centre (no smeared eyeballs);
//   - brows: shaped hair drawn on the skin in the shader (a tapered brow with strands combed up at the head and along
//     the brow towards the tail, soft feathered edges) instead of the old tube of geometry;
//   - lashes: the kit's lash ring was one black band round the whole eye (the "drawn outline" look). Only the upper
//     edge is lash now; the lower edge becomes the lid's moist pink margin;
//   - eyes: no self-glow (the iris read as lit from inside); a soft shadow cast by the upper lid on the eyeball;
//     a glossy cornea (the scene's sun and sky give the catch-light).
// Everything is per-resident uniforms on the one shared cast program (no texture per person, no new programs) and
// rest-space geometry edits made once at build time (no per-frame work).
import * as THREE from 'three';
import { CAST_EYE_ATLAS } from './cast-eyes.generated.js';
import { CAST_SKINS } from './cast-skins.generated.js';
import { CAST_MH } from './cast-mh.generated.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const G = (d, s) => Math.exp(-((d / s) ** 2));

// kit landmarks (rest pose, metres; face towards -z)
export const HEAD_EYE = { x: 0.029, y: 1.667, z: -0.135 };

// ---------------------------------------------------------------------------------------------------------------------
// Per-resident face parameters. `rnd` is a seeded generator (mulberry32); `mass` the body build (0.3 slim .. 1 heavy).
// ---------------------------------------------------------------------------------------------------------------------
export function headLook(lk, female, child, rnd, mass = 0.5) {
  const r = () => rnd() * 2 - 1;
  const elder = lk.senior ? 1 : 0;
  const full = clamp01((mass - 0.3) / 0.7);
  return {
    female, child, elder, beard: lk.beard === 'beard' ? 2 : lk.beard ? 1 : 0,
    // lower face (nose to chin) height: shorter in children, a little shorter in women; per person +-
    lower: child ? 0.06 : (female ? 0.05 : 0.03) + r() * 0.02,
    // the mouth set back (the kit's lips stand out in a muzzle), the groove between the mouth and the cheek filled;
    // nose scaled about its root (children's noses short and small)
    muzzle: child ? 0 : 0.0006 + r() * 0.0003,   // (MakeHuman's targets shape children's mouths now)
    nose: child ? 0.08 : r() * 0.05,
    mouthW: 0,
    // width across the cheeks; jaw width; fullness forward over the cheeks (more with a heavier build)
    width: (child ? 0 : 0.03) + full * 0.03 + r() * 0.012,
    jaw: child ? -0.015 : (female ? -0.035 : 0.0) + r() * 0.02 + elder * 0.02,
    cheek: (child ? 0.0006 : female ? 0.001 : 0.0008) + full * 0.0008 + r() * 0.0004,
    chin: child ? -0.0008 : (female ? -0.0008 : 0.0006) + r() * 0.0008,
    jowl: elder * (0.025 + full * 0.02),
    // brows: half-thickness at the head (m), arch height (m), height of the brow line (m), density 0..1
    browTh: (female ? 0.0046 : 0.0058) * (child ? 0.85 : 1) * (1 + r() * 0.1),
    browArch: (female ? 0.0040 : 0.0022) + r() * 0.0005,
    browY: 1.6858 - elder * 0.0012 + (female ? 0.0006 : 0) + r() * 0.0005,
    browDen: (child ? 0.62 : female ? 0.82 : 0.9) - elder * 0.12,
  };
}

// The rest-space warp of the face (FigureMesh.warp field: (x, y, z, i, out) -> moved?). Applied to the skin range after
// the body and the kit face sculpt; `mask` the figure's zone mask (eyes and lashes move rigidly with the eye's centre).
export function headWarp(h, mask) {
  const disp = (x, y, z, out) => {
    const ax = Math.abs(x), sx = x < 0 ? -1 : 1;
    let dx = 0, dy = 0, dz = 0;
    // the face only (front and sides of the face; the back of the skull, which the hair sits on, stays)
    // (a broad blend front to back: a short one sheared the side of the face into a crease; not the ears)
    const face = smooth(0.05, -0.07, z) * smooth(1.512, 1.548, y) * (1 - smooth(-0.095, -0.075, z) * smooth(0.054, 0.068, ax));
    if (face > 0 && y < 1.745) {
      // lower face height: points below the eyes drawn up towards the eye line
      if (y < 1.664) dy += (1.664 - y) * h.lower;
      // width through the cheeks, the jaw narrower or wider below them, a little jowl in elders
      const cw = G(y - 1.628, 0.03) * smooth(0.012, 0.04, ax);
      const jw = G(y - 1.578, 0.016) * smooth(0.02, 0.05, ax);
      dx += ax * (h.width * cw + h.jaw * jw + h.jowl * G(y - 1.588, 0.012) * smooth(0.03, 0.05, ax));
      // cheek pads: round and forward under the cheekbones (no hollow under them)
      dz -= h.cheek * G(ax - 0.042, 0.022) * G(y - 1.62, 0.02);
      // chin forward (men) or back and small (children)
      dz -= h.chin * G(ax, 0.016) * G(y - 1.571, 0.011);
      // mouth set back, the groove beside it filled, the mouth a little narrower
      const mz = smooth(0.05, 0.026, ax) * G(y - 1.606, 0.017);   // (flat across the mouth: corners go back with it)
      dz += h.muzzle * mz;
      dx -= ax * h.mouthW * G(y - 1.608, 0.008) * smooth(0.032, 0.02, ax);
      // nose scaled about its root (the bridge between the eyes)
      const nw = G(ax, 0.017) * smooth(1.6, 1.612, y) * smooth(1.672, 1.655, y) * smooth(-0.13, -0.15, z);
      if (nw > 0 && h.nose) {
        const k = h.nose * nw;
        dx -= ax * k * 0.4; dy += (1.662 - y) * k * 0.55; dz += (-0.142 - z) * k;
      }
      dx *= face; dy *= face; dz *= face;
    }
    out[0] = sx * dx; out[1] = dy; out[2] = dz;
  };
  const d = [0, 0, 0];
  return (x, y, z, i, out) => {
    const o = i * 4;
    const rigid = mask && mask[o] < 128 && (mask[o + 1] > 128 || mask[o + 2] > 128) && y > 1.64 && y < 1.7 && z < -0.1;
    if (rigid) disp(x < 0 ? -HEAD_EYE.x : HEAD_EYE.x, HEAD_EYE.y, HEAD_EYE.z, d);
    else disp(x, y, z, d);
    if (d[0] === 0 && d[1] === 0 && d[2] === 0) { out[0] = x; out[1] = y; out[2] = z; return false; }
    out[0] = x + d[0]; out[1] = y + d[1]; out[2] = z + d[2];
    return true;
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Uniforms (one set per resident; the shared program reads them).
//   uHeadMap   maps the built rest position back to the adult head frame (children's heads are scaled about the neck):
//              x: built neck-base y, y: adult neck-base y, z: 1 / head scale, w: z centre of the scale
//   uHeadBrow  x: half-thickness at the brow's head, y: arch, z: brow-line height, w: density
//   uBrowCol   brow hair colour (linear)
// ---------------------------------------------------------------------------------------------------------------------
export function headUniforms(h, browCol, map = null) {
  return {
    uHeadMap: { value: map ? new THREE.Vector4(...map) : new THREE.Vector4(1.533, 1.533, 1, 0) },
    uHeadBrow: { value: new THREE.Vector4(h.browTh, h.browArch, h.browY, h.browDen) },
    uBrowCol: { value: browCol },
    uHeadBeard: { value: new THREE.Vector2(h.beard, h.lower) },
  };
}

// Eyes: one shared atlas of photographed irises (MakeHuman's CC0 eye texture, recoloured by
// scripts/build_dream_cast_eyes.py), five tiles side by side in the kit's eye UV layout. Null where the page cannot
// decode images (tests in node): the caller keeps its own eye maps.
// Every cast of the city looks through the same one; the last to leave frees it.
let eyeAtlas = null, eyeUsers = 0;
export function loadEyeAtlas() {
  if (typeof document === 'undefined') return null;
  eyeUsers++;
  if (eyeAtlas) return eyeAtlas;
  const t = new THREE.TextureLoader().load(CAST_EYE_ATLAS.uri);
  t.name = 'dream-cast-eyes';
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  t.dispose = () => { if (eyeUsers > 0 && --eyeUsers === 0) { eyeAtlas = null; THREE.Texture.prototype.dispose.call(t); } };
  return (eyeAtlas = t);
}
// Skins: MakeHuman's photographed CC0 skins (scripts/build_dream_cast_skins.py), the face box of the head island only.
// Each variant (age x sex x complexion family) is its photograph's detail relative to its own median skin tone:
// a full-resolution luminance ratio (four variants share a texel, one per channel: the variants of one age band) and
// a small colour ratio atlas. The shader multiplies them onto the resident's own complexion, so the city's skin tones
// stay exactly as they were and the photograph brings pores, lips, cheeks, creases and the soft shading of the face.
// One shared pair of textures for the whole cast; the luminance is built at half resolution on the standard tier and at
// full resolution on Ultra. Until the images are decoded (and in node) residents keep the kit's portrait.
const SKIN_STANDARD = 0.5;
const SKIN_ROWS = CAST_SKINS.chroma.rows, SKIN_COLS = CAST_SKINS.chroma.cols;
export function createSkinAtlas() {
  const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  blank.needsUpdate = true;
  const uniforms = { uSkinLuma: { value: blank }, uSkinChroma: { value: blank }, uSkinOn: { value: 0 } };
  const st = { ultra: false, gen: 0, luma: null, chroma: null, dead: false, bytes: 0 };
  const ready = () => { uniforms.uSkinOn.value = st.luma && st.chroma ? 1 : 0; };
  const buildLuma = async (ultra) => {
    const gen = ++st.gen;
    const k = ultra ? 1 : SKIN_STANDARD;
    const w = Math.round(CAST_SKINS.luma.w * k), h = Math.round(CAST_SKINS.luma.h * k);
    const data = new Uint8Array(w * h * SKIN_ROWS * 4);
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    for (let i = 0; i < CAST_SKINS.lumaUris.length; i++) {
      const img = new Image();
      img.src = CAST_SKINS.lumaUris[i];
      await img.decode();
      if (gen !== st.gen || st.dead) return;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const px = ctx.getImageData(0, 0, w, h).data;
      const row = Math.floor(i / SKIN_COLS), ch = i % SKIN_COLS;
      const o = row * w * h * 4 + ch;
      for (let j = 0, n = w * h; j < n; j++) data[o + j * 4] = px[j * 4];
    }
    const t = new THREE.DataTexture(data, w, h * SKIN_ROWS, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.name = 'dream-cast-skin-luma';
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
    t.needsUpdate = true;
    st.luma?.dispose();
    st.luma = t; st.bytes = data.length;
    uniforms.uSkinLuma.value = t;
    ready();
  };
  if (typeof document !== 'undefined') {
    new THREE.TextureLoader().load(CAST_SKINS.chromaUri, (t) => {
      if (st.dead) { t.dispose(); return; }
      t.name = 'dream-cast-skin-chroma';
      t.colorSpace = THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.needsUpdate = true;
      st.chroma = t;
      uniforms.uSkinChroma.value = t;
      ready();
    });
    buildLuma(false).catch(() => {});
  }
  return {
    uniforms,
    setUltra(on) {
      if (Boolean(on) === st.ultra || typeof document === 'undefined' || st.dead) return;
      st.ultra = Boolean(on);
      buildLuma(st.ultra).catch(() => {});
    },
    stats: () => ({ ready: uniforms.uSkinOn.value > 0, ultra: st.ultra, lumaBytes: st.bytes, lumaSize: st.luma ? [st.luma.image.width, st.luma.image.height] : null }),
    dispose() { st.dead = true; st.luma?.dispose(); st.chroma?.dispose(); blank.dispose(); },
  };
}
// The variant for a resident: age band and sex; the complexion family from the resident's own skin tone (the warmer,
// deeper tones take the asian photographs, the fair ones the caucasian). Children: the young woman's skin, softened
// (a coarser mip: no adult pores or stubble). Returns the per-resident uniforms.
export function skinUniforms(lk, female, ageBand, tint) {
  const child = Boolean(lk.child);
  const age = child ? 'young' : lk.senior || /senior/.test(ageBand || '') ? 'old'
    : /middle/.test(ageBand || '') || (lk.grey || 0) > 0.2 ? 'middleage' : 'young';
  const luma = 0.2126 * tint.r + 0.7152 * tint.g + 0.0722 * tint.b;   // (linear)
  const family = luma < 0.71 ? 'asian' : 'caucasian';
  let i = CAST_SKINS.variants.indexOf(`${age}-${family}-${child || female ? 'female' : 'male'}`);
  if (i < 0) i = 0;
  const row = Math.floor(i / SKIN_COLS), col = i % SKIN_COLS;
  const chan = new THREE.Vector4(col === 0 ? 1 : 0, col === 1 ? 1 : 0, col === 2 ? 1 : 0, col === 3 ? 1 : 0);
  return {
    // (chroma column, chroma row from the bottom, luma slot, lod bias) / luma channel
    uSkinTile: { value: new THREE.Vector4(col, SKIN_ROWS - 1 - row, row, child ? 1.4 : 0) },
    uSkinChan: { value: chan },
    variant: CAST_SKINS.variants[i],
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// MakeHuman data (scripts/build_dream_cast_mh.py, CC0): shape targets for the head, and brows, lashes and hair as alpha
// cards. The kit's skin meshes are a re-topology of MakeHuman's base mesh that keeps its UV layout, so both are tied
// to each resident's body by UV: a target's delta at a kit vertex is interpolated from the base triangle under its
// UV; a card vertex sits on the resident's skin at its anchor UV plus its offset.
// ---------------------------------------------------------------------------------------------------------------------
const b64 = (str, T) => {
  const bin = atob(str), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new T(u8.buffer);
};
// A uniform grid over UV space for "which triangle is under (u, v)" (corner UVs in `uv`, 6 floats per triangle).
class UvGrid {
  constructor(uv, nt, n = 96) {
    this.uv = uv; this.n = n; this.cells = Array.from({ length: n * n }, () => []);
    for (let t = 0; t < nt; t++) {
      const o = t * 6;
      const u0 = Math.min(uv[o], uv[o + 2], uv[o + 4]), u1 = Math.max(uv[o], uv[o + 2], uv[o + 4]);
      const v0 = Math.min(uv[o + 1], uv[o + 3], uv[o + 5]), v1 = Math.max(uv[o + 1], uv[o + 3], uv[o + 5]);
      const a = Math.max(0, Math.floor(u0 * n)), b = Math.min(n - 1, Math.floor(u1 * n));
      const c = Math.max(0, Math.floor(v0 * n)), d = Math.min(n - 1, Math.floor(v1 * n));
      for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) this.cells[j * n + i].push(t);
    }
  }
  // the triangle under (u, v) (or else the nearest one around it: the kit's UV islands end a little inside the base
  // mesh's); barycentrics into `out`
  find(u, v, out) {
    const n = this.n, cu = Math.min(n - 1, Math.max(0, Math.floor(u * n))), cv = Math.min(n - 1, Math.max(0, Math.floor(v * n)));
    let best = -1, bestMin = -Infinity;
    for (let ring = 0; ring <= 2 && (best < 0 || (ring === 1 && bestMin < -0.02)); ring++) {
      for (let j = Math.max(0, cv - ring); j <= Math.min(n - 1, cv + ring); j++) {
        for (let i = Math.max(0, cu - ring); i <= Math.min(n - 1, cu + ring); i++) {
          if (Math.max(Math.abs(i - cu), Math.abs(j - cv)) !== ring) continue;
          for (const t of this.cells[j * n + i]) {
            const o = t * 6, uv = this.uv;
            const x0 = uv[o], y0 = uv[o + 1], x1 = uv[o + 2], y1 = uv[o + 3], x2 = uv[o + 4], y2 = uv[o + 5];
            const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
            if (Math.abs(d) < 1e-14) continue;
            const a = ((y1 - y2) * (u - x2) + (x2 - x1) * (v - y2)) / d, b = ((y2 - y0) * (u - x2) + (x0 - x2) * (v - y2)) / d, c = 1 - a - b;
            const mn = Math.min(a, b, c);
            if (mn > bestMin) { bestMin = mn; best = t; out[0] = a; out[1] = b; out[2] = c; }
          }
        }
      }
    }
    if (best >= 0 && bestMin < 0) {
      const a = Math.max(0, out[0]), b = Math.max(0, out[1]), c = Math.max(0, out[2]), s = a + b + c || 1;
      out[0] = a / s; out[1] = b / s; out[2] = c / s;
    }
    return best;
  }
}
let MH = null;
function mh() {
  if (MH) return MH;
  const H = CAST_MH.head;
  const triUv = b64(H.triUv, Uint16Array), uv = new Float32Array(triUv.length);
  for (let i = 0; i < uv.length; i++) uv[i] = triUv[i] / 65535;
  MH = { grid: new UvGrid(uv, H.nt, 128), triV: b64(H.triV, Uint16Array), deltas: b64(H.deltas, Int16Array), names: H.targets, nv: H.nv, cards: new Map() };
  return MH;
}
function card(name) {
  const M = mh();
  if (!M.cards.has(name)) {
    const c = CAST_MH.cards[name];
    M.cards.set(name, { ...c, anchor: b64(c.anchor, Uint16Array), off: b64(c.off, Int16Array), uv: b64(c.uv, Uint16Array), tri: b64(c.tri, Uint16Array) });
  }
  return M.cards.get(name);
}

// Shape target weights for a resident: age (MakeHuman's child and old head shapes), young adults' fuller cheeks and
// relaxed mouths, and a seeded draw for variety between people.
export function headMorph(lk, female, child, rnd, mass = 0.5) {
  const r = () => rnd() * 2 - 1, p = () => Math.max(0, r());
  const full = clamp01((mass - 0.3) / 0.7);
  const w = {};
  if (child) {
    // (a narrower lower face, the lips back and softly closed in a small smile)
    Object.assign(w, { child: 1, eyesIn: 2, cheekFull: 0.2 + full * 0.12, headOval: 0.45, chinNarrow: 0.75, mouthBack: 1.4, smile: 0.3, noseSmall: 0.4 });
  } else {
    const elder = lk.senior ? 1 : 0;
    Object.assign(w, {
      old: elder * (0.55 + rnd() * 0.2),
      cheekFull: (elder ? 0.1 : 0.15) + full * 0.15 + r() * 0.1,   // (more read as a bulge at the jaw corner)
      chinShort: (elder ? 0.1 : 0.45) + r() * 0.2,
      smile: 0.45 + rnd() * 0.25,   // (a soft closed smile, the lips relaxed and set back: not pursed)
      lipsFull: (female ? 0.2 : 0.08) + rnd() * 0.15,
      mouthBack: 0.6,
      cheekBones: p() * 0.6,
      chinWide: female ? 0 : p() * 0.5, chinNarrow: female ? 0.4 + p() * 0.4 : 0.1 + p() * 0.3,
      noseWide: p() * 0.5, noseNarrow: p() * 0.5,
      headRound: p() * 0.3, headOval: 0.15 + p() * 0.4, headFat: full * 0.25,
      eyesBig: female ? 0.2 + rnd() * 0.2 : rnd() * 0.15,
    });
  }
  return w;
}

// Moves the skin's head by the weighted targets (eyes and lashes rigidly with the eye; anything else in [v0, v1) on the
// head - facial hair, a collar - by the nearby skin's motion), then recomputes the head's normals.
// Jacobi smoothing of per-vertex deltas over the skin's triangles (vertices welded by position: the kit's UV seams
// split its surface), only among vertices that have a delta; the eye's lids keep theirs (they follow the eye)
function smoothHeadDeltas(m, skinRange, base, d, has, passes) {
  const P = m.pos, v0 = skinRange.v0, n = skinRange.v1 - v0;
  const weld = new Map(), id = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const v = v0 + i;
    const k = `${Math.round(P[v * 3] * 4000)},${Math.round(P[v * 3 + 1] * 4000)},${Math.round(P[v * 3 + 2] * 4000)}`;
    let w = weld.get(k);
    if (w === undefined) weld.set(k, (w = weld.size));
    id[i] = w;
  }
  const W = weld.size, on = new Uint8Array(W), cur = new Float32Array(W * 3), cnt = new Float32Array(W);
  for (let i = 0; i < n; i++) {
    if (!has[v0 + i - base]) continue;
    const w = id[i], l = (v0 + i - base) * 3;
    on[w] = 1; cur[w * 3] += d[l]; cur[w * 3 + 1] += d[l + 1]; cur[w * 3 + 2] += d[l + 2]; cnt[w]++;
  }
  for (let w = 0; w < W; w++) if (cnt[w] > 1) { cur[w * 3] /= cnt[w]; cur[w * 3 + 1] /= cnt[w]; cur[w * 3 + 2] /= cnt[w]; }
  // edges (each once per triangle side; duplicates only weight a neighbour a little more)
  const ea = [], eb = [];
  for (let t = skinRange.i0; t < skinRange.i1; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = m.idx[t + k] - v0, b = m.idx[t + (k + 1) % 3] - v0;
      if (a < 0 || b < 0 || a >= n || b >= n) continue;
      const wa = id[a], wb = id[b];
      if (wa !== wb && on[wa] && on[wb]) { ea.push(wa); eb.push(wb); }
    }
  }
  const acc = new Float32Array(W * 3), deg = new Float32Array(W);
  for (let p = 0; p < passes; p++) {
    acc.fill(0); deg.fill(0);
    for (let e = 0; e < ea.length; e++) {
      const a = ea[e], b = eb[e];
      acc[a * 3] += cur[b * 3]; acc[a * 3 + 1] += cur[b * 3 + 1]; acc[a * 3 + 2] += cur[b * 3 + 2]; deg[a]++;
      acc[b * 3] += cur[a * 3]; acc[b * 3 + 1] += cur[a * 3 + 1]; acc[b * 3 + 2] += cur[a * 3 + 2]; deg[b]++;
    }
    for (let w = 0; w < W; w++) {
      if (!deg[w]) continue;
      for (let c = 0; c < 3; c++) cur[w * 3 + c] = 0.5 * cur[w * 3 + c] + 0.5 * acc[w * 3 + c] / deg[w];
    }
  }
  for (let i = 0; i < n; i++) {
    if (!has[v0 + i - base]) continue;
    const w = id[i], l = (v0 + i - base) * 3;
    d[l] = cur[w * 3]; d[l + 1] = cur[w * 3 + 1]; d[l + 2] = cur[w * 3 + 2];
  }
}

function blurHeadDeltas(P, v0, v1, base, d, has, r) {
  const cell = r, hash = new Map(), key = (a, b, c) => (a * 4096 + b) * 4096 + c;
  for (let i = v0; i < v1; i++) {
    if (!has[i - base]) continue;
    const k = key(Math.floor(P[i * 3] / cell) + 2048, Math.floor(P[i * 3 + 1] / cell), Math.floor(P[i * 3 + 2] / cell) + 2048);
    let a = hash.get(k);
    if (!a) hash.set(k, (a = []));
    a.push(i);
  }
  const out = new Float32Array(d.length);
  for (let i = v0; i < v1; i++) {
    if (!has[i - base]) continue;
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const cx = Math.floor(x / cell) + 2048, cy = Math.floor(y / cell), cz = Math.floor(z / cell) + 2048;
    let sx = 0, sy = 0, sz = 0, sw = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const list = hash.get(key(cx + a, cy + b, cz + c));
      if (!list) continue;
      for (const j of list) {
        const e = Math.hypot(P[j * 3] - x, P[j * 3 + 1] - y, P[j * 3 + 2] - z);
        if (e > r) continue;
        const w = (1 - e / r) ** 2, q = (j - base) * 3;
        sx += d[q] * w; sy += d[q + 1] * w; sz += d[q + 2] * w; sw += w;
      }
    }
    const l = (i - base) * 3;
    out[l] = sx / sw; out[l + 1] = sy / sw; out[l + 2] = sz / sw;   // (sw >= 1: the vertex itself)
  }
  for (let i = v0; i < v1; i++) if (has[i - base]) { const l = (i - base) * 3; d[l] = out[l]; d[l + 1] = out[l + 1]; d[l + 2] = out[l + 2]; }
}

export function applyHeadMorph(m, skinRange, all, weights, renormal) {
  const M = mh();
  const ws = M.names.map((n) => weights[n] || 0);
  if (!ws.some((x) => x)) return;
  const Q = CAST_MH.deltaQ, nv = M.nv, D = M.deltas, bc = [0, 0, 0];
  const d = new Float32Array((all.v1 - all.v0) * 3), has = new Uint8Array(all.v1 - all.v0);
  const P = m.pos, mask = m.mask;
  const eyeAcc = [0, 0, 0, 0, 0, 0, 0, 0];   // (per side: sum xyz, weight)
  for (let i = skinRange.v0; i < skinRange.v1; i++) {
    const y = P[i * 3 + 1];
    if (y < 1.43 || mask[i * 4] < 128) continue;
    const t = M.grid.find(m.uv[i * 2] / 65535, m.uv[i * 2 + 1] / 65535, bc);
    if (t < 0) continue;
    let dx = 0, dy = 0, dz = 0;
    for (let k = 0; k < 3; k++) {
      const v = M.triV[t * 3 + k], b = bc[k];
      for (let j = 0; j < ws.length; j++) {
        if (!ws[j]) continue;
        const o = (j * nv + v) * 3, s = ws[j] * b * Q;
        dx += D[o] * s; dy += D[o + 1] * s; dz += D[o + 2] * s;
      }
    }
    const l = (i - all.v0) * 3;
    d[l] = dx; d[l + 1] = dy; d[l + 2] = dz; has[i - all.v0] = 1;
    const x = P[i * 3], side = x < 0 ? 4 : 0;
    const e = Math.hypot(Math.abs(x) - HEAD_EYE.x, y - HEAD_EYE.y, (P[i * 3 + 2] - HEAD_EYE.z) * 0.6);
    if (e < 0.022) { const ww = 1 - e / 0.022; eyeAcc[side] += dx * ww; eyeAcc[side + 1] += dy * ww; eyeAcc[side + 2] += dz * ww; eyeAcc[side + 3] += ww; }
  }
  // The deltas come across by UV from a different mesh: where the two meshes' features do not line up (the lip line,
  // the corners of the mouth, the jaw) a kit vertex just off a feature takes the feature's motion - a dent line over
  // the upper lip, lumps at the mouth corners and the jaw. The motion is smoothed over the kit's own surface (welded
  // across its UV seams) so only the targets' broad shape is kept.
  smoothHeadDeltas(m, skinRange, all.v0, d, has, 10);
  // ...and over space (1.2 cm): the lips are two surfaces with no edge across the mouth, and moved apart by different
  // amounts they part and show the mouth's inside; in space they move together
  blurHeadDeltas(P, skinRange.v0, skinRange.v1, all.v0, d, has, 0.012);
  // the rest: spatial hash of the moved skin (2 cm cells), inverse-distance average within 3 cm
  const cell = 0.02, hash = new Map(), key = (a, b, c) => (a * 4096 + b) * 4096 + c;
  for (let i = all.v0; i < all.v1; i++) {
    if (!has[i - all.v0]) continue;
    const k = key(Math.floor(P[i * 3] / cell) + 2048, Math.floor(P[i * 3 + 1] / cell), Math.floor(P[i * 3 + 2] / cell) + 2048);
    let a = hash.get(k);
    if (!a) hash.set(k, (a = []));
    a.push(i);
  }
  for (let i = all.v0; i < all.v1; i++) {
    const l = (i - all.v0) * 3, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    if (has[i - all.v0] || y < 1.43) continue;
    const o = i * 4;
    if (i < skinRange.v1 && mask[o] < 128 && (mask[o + 1] > 128 || mask[o + 2] > 128)) {
      const s = x < 0 ? 4 : 0, ww = eyeAcc[s + 3] || 1;
      d[l] = eyeAcc[s] / ww; d[l + 1] = eyeAcc[s + 1] / ww; d[l + 2] = eyeAcc[s + 2] / ww;
      continue;
    }
    const cx = Math.floor(x / cell) + 2048, cy = Math.floor(y / cell), cz = Math.floor(z / cell) + 2048;
    let sx = 0, sy = 0, sz = 0, sw = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const list = hash.get(key(cx + a, cy + b, cz + c));
      if (!list) continue;
      for (const j of list) {
        const e = Math.hypot(P[j * 3] - x, P[j * 3 + 1] - y, P[j * 3 + 2] - z);
        if (e > 0.03) continue;
        const ww = (1 - e / 0.03) ** 2, q = (j - all.v0) * 3;
        sx += d[q] * ww; sy += d[q + 1] * ww; sz += d[q + 2] * ww; sw += ww;
      }
    }
    if (sw > 0) { d[l] = sx / sw; d[l + 1] = sy / sw; d[l + 2] = sz / sw; }
  }
  for (let i = all.v0; i < all.v1; i++) {
    const l = (i - all.v0) * 3;
    P[i * 3] += d[l]; P[i * 3 + 1] += d[l + 1]; P[i * 3 + 2] += d[l + 2];
  }
  // (smooth normals across the moved face: no hard cheek plane)
  renormal(skinRange, (x, y) => smooth(1.46, 1.5, y));
}

// Hair style, brows and lashes for a resident (names of CAST_MH.cards).
const HAIR_STYLE = {
  hair_woman_sleek_bun: 'ponytail01', hair_woman_half_up: 'long01', hair_woman_waves: 'long01',
  hair_man_sober: 'short02', hair_man_modern: 'short04', hair_boy_neat: 'short01',
};
export function headCards(lk, female, child, rnd) {
  let hair = HAIR_STYLE[lk.hair] || null;
  if (lk.plait) hair = 'ponytail01';   // (braid01 and bob02 sweep a fringe across one eye)
  // children: a girl's ponytail, boys' short cuts (long01's hanging cards do not follow a child's animated rig: they
  // fly up in motion)
  if (child) hair = female || lk.plait ? 'ponytail01' : rnd() < 0.5 ? 'short02' : 'short04';
  // (brows stay drawn by the shader: the pack's brow cards, at the atlas's 256 px, read as thin dark ticks)
  return { hair: hair && CAST_MH.cards[hair] ? hair : null, brow: null, lash: 'eyelashes01' };
}

// Adds one card mesh on the resident's skin. `vert(x, y, z, nx, ny, nz, col, code, skin)` is FigureMesh.vert; the
// skin lookup is built once per figure (from the skin mesh's own triangles and the figure's current positions).
export function addHeadCard(m, skinRange, skinIndex, name, code, opt = {}) {
  const c = card(name);
  let look = m._headUv;
  if (!look || look.v0 !== skinRange.v0) {
    const nt = skinIndex.length / 3, uv = new Float32Array(nt * 6);
    for (let t = 0; t < nt * 3; t++) {
      const v = skinRange.v0 + skinIndex[t];
      uv[t * 2] = m.uv[v * 2] / 65535; uv[t * 2 + 1] = m.uv[v * 2 + 1] / 65535;
    }
    // (body skin only: the eyes and the lash ring have UV tiles of their own over the same square)
    for (let t = 0; t < nt; t++) {
      for (let k = 0; k < 3; k++) {
        if (m.mask[(skinRange.v0 + skinIndex[t * 3 + k]) * 4] >= 128) continue;
        for (let j = 0; j < 6; j++) uv[t * 6 + j] = -9;
        break;
      }
    }
    look = m._headUv = { v0: skinRange.v0, grid: new UvGrid(uv, nt, 160) };
  }
  const bc = [0, 0, 0], Q = CAST_MH.offQ, P = m.pos, N = m.nrm;
  // mask: red 0, blue 22..32/255 (a card; the blue's step is the card's tint variation), green (kept under 0.25, the
  // kit hair's accent colours): lash 60/255, brow 56/255, hair 0..50/255 (root to tip along each card)
  const kind = c.kind, g = kind === 'brow' ? 56 / 255 : kind === 'lash' ? 60 / 255 : 0;
  const col = [0, g, 26 / 255], skin = [0, 0];
  // a child's hair is a little less voluminous
  const offK = kind === 'hair' && opt.child ? 0.85 : 1;
  const v0 = m.nv, i0 = m.ni;
  for (let i = 0; i < c.n; i++) {
    let au = c.anchor[i * 2] / 65535;
    const av = c.anchor[i * 2 + 1] / 65535;
    // the kit's forehead is taller than the base mesh's: the hair's front edge comes down over it (u runs down the
    // face here), the hair behind it stretched to follow
    // (short02's fringe ends on the brows, a bowl: it is combed back to a hairline above the forehead instead)
    if (kind === 'hair') au += (name === 'short02' ? (opt.child ? -0.014 : -0.03) : 0.017) * smooth(0.69, name === 'short02' ? 0.8 : 0.76, au) * smooth(0.3, 0.37, av) * smooth(0.68, 0.61, av);
    const t = look.grid.find(au, av, bc);
    let x = 0, y = 0, z = 0, nx = 0, ny = 0, nz = 0, top = 0, tb = -1;
    if (t >= 0) {
      for (let k = 0; k < 3; k++) {
        const v = skinRange.v0 + skinIndex[t * 3 + k], b = bc[k];
        x += P[v * 3] * b; y += P[v * 3 + 1] * b; z += P[v * 3 + 2] * b;
        nx += N[v * 3] * b; ny += N[v * 3 + 1] * b; nz += N[v * 3 + 2] * b;
        if (b > tb) { tb = b; top = v; }
      }
    } else if (i > 0) {
      // (no skin under this anchor: fold the vertex onto the previous one, so its triangles have no area)
      const q = v0 + i - 1;
      x = P[q * 3]; y = P[q * 3 + 1]; z = P[q * 3 + 2]; nx = N[q * 3]; ny = N[q * 3 + 1]; nz = N[q * 3 + 2]; top = q;
      if (c.off) { x -= c.off[i * 3] * Q; y -= c.off[i * 3 + 1] * Q; z -= c.off[i * 3 + 2] * Q; }
    }
    // never a zero-length normal (normalize(0) is NaN in the shader, and one NaN pixel blackens the frame via bloom)
    if (nx * nx + ny * ny + nz * nz < 1e-6) { nx = x; ny = y - 1.62; nz = z; if (nx * nx + ny * ny + nz * nz < 1e-8) ny = 1; }
    // a lock that stands off the head is lit as part of the whole head of hair (with the skin's normal from under its root,
    // each hanging lock faced its own way: paper shards)
    if (kind === 'hair') {
      const ox = c.off[i * 3] * Q, oy = c.off[i * 3 + 1] * Q, oz = c.off[i * 3 + 2] * Q, w = 0.95 * smooth(0.0, 0.02, Math.hypot(ox, oy, oz)), l0 = Math.hypot(nx, ny, nz);
      const rx = x + ox, ry = Math.max(0.012, y + oy - 1.67), rz = z + oz + 0.05, l1 = Math.hypot(rx, ry, rz);
      nx = nx / l0 * (1 - w) + rx / l1 * w; ny = ny / l0 * (1 - w) + ry / l1 * w; nz = nz / l0 * (1 - w) + rz / l1 * w; const l2 = Math.hypot(nx, ny, nz); if (l2 > 0.05) { nx /= l2; ny /= l2; nz /= l2; } else { nx = rx / l1; ny = ry / l1; nz = rz / l1; }
    }
    const ok = offK;   // (under a hat the shader clips the hair at the hat's band: uHatPlane)
    const k = m.vert(x + c.off[i * 3] * Q * ok, y + c.off[i * 3 + 1] * Q * ok, z + c.off[i * 3 + 2] * Q * ok, nx, ny, nz, col, code(Math.hypot(c.off[i * 3], c.off[i * 3 + 1], c.off[i * 3 + 2]) * Q), skin);
    m.copySkin(k, top);
    m.uv[k * 2] = c.uv[i * 2]; m.uv[k * 2 + 1] = c.uv[i * 2 + 1];
  }
  if (kind === 'brow') {
    // the kit's brow ridge sits a little higher over its eyes than the base mesh's: brows up 4 mm, and fuller (the
    // strands of a 256 px tile read thin) - each brow spread about its own centre line
    for (const side of [-1, 1]) {
      let cy = 0, n = 0;
      for (let k = v0; k < m.nv; k++) if (Math.sign(P[k * 3]) === side) { cy += P[k * 3 + 1]; n++; }
      cy /= n || 1;
      for (let k = v0; k < m.nv; k++) if (Math.sign(P[k * 3]) === side) P[k * 3 + 1] = cy + (P[k * 3 + 1] - cy) * 1.45 + 0.004;
    }
  }
  for (let t = 0; t < c.nt * 3; t += 3) m.tri(v0 + c.tri[t], v0 + c.tri[t + 1], v0 + c.tri[t + 2]);
  if (kind === 'hair') {
    // each card (a connected strip): root-to-tip along it, and its own small tint step
    const par = new Int32Array(c.n);
    for (let i = 0; i < c.n; i++) par[i] = i;
    const find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    for (let t = 0; t < c.nt * 3; t += 3) {
      const a = find(c.tri[t]), b = find(c.tri[t + 1]), d = find(c.tri[t + 2]);
      par[b] = a; par[find(d)] = a;
    }
    const len = new Float32Array(c.n), lo = new Float32Array(c.n).fill(1e9), hi = new Float32Array(c.n);
    // (each lock keeps two texels inside its own part of the atlas: its edges drew the next lock's strands as thin dark lines)
    const box = new Map(), IN = 130;
    for (let i = 0; i < c.n; i++) { const r = find(i), q = box.get(r) || [65535, 0, 65535, 0], u = c.uv[i * 2], w = c.uv[i * 2 + 1]; box.set(r, [Math.min(q[0], u), Math.max(q[1], u), Math.min(q[2], w), Math.max(q[3], w)]); }
    for (let i = 0; i < c.n; i++) { const q = box.get(find(i)), o = (v0 + i) * 2; for (let k = 0; k < 2; k++) if (q[k * 2 + 1] - q[k * 2] > 6 * IN) m.uv[o + k] = Math.min(q[k * 2 + 1] - IN, Math.max(q[k * 2] + IN, c.uv[i * 2 + k])); }
    for (let i = 0; i < c.n; i++) {
      const r = find(i);
      len[i] = Math.hypot(c.off[i * 3], c.off[i * 3 + 1], c.off[i * 3 + 2]);
      lo[r] = Math.min(lo[r], len[i]); hi[r] = Math.max(hi[r], len[i]);
    }
    for (let i = 0; i < c.n; i++) {
      const r = find(i), o = (v0 + i) * 4, span = hi[r] - lo[r];
      const tip = span > 1e-6 ? (len[i] - lo[r]) / span : 0;
      m.mask[o + 1] = Math.round(tip * 50);
      m.mask[o + 2] = 22 + (Math.imul(r + 1, 2654435761) >>> 28) % 11;
    }
  }
  return { v0, v1: m.nv, i0, i1: m.ni };
}
// card vertex and triangle counts (for the figure's capacity)
export function headCardSize(names) {
  let v = 0, t = 0;
  for (const n of names) if (n && CAST_MH.cards[n]) { v += CAST_MH.cards[n].n; t += CAST_MH.cards[n].nt; }
  return [v, t];
}

// The shared atlas of the cards (red: coverage, green: the strands' light and dark). Until decoded the cards are solid.
export function createCardAtlas() {
  const blank = new THREE.DataTexture(new Uint8Array([255, 180]), 1, 1, THREE.RGFormat);
  blank.needsUpdate = true;
  const uniforms = { uHeadAtlas: { value: blank } };
  let tex = null, dead = false;
  if (typeof document !== 'undefined') {
    const img = new Image();
    img.src = CAST_MH.atlasUri;
    img.decode().then(() => {
      if (dead) return;
      const w = img.width, h = img.height, cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      const px = ctx.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h * 2);
      // (rows flipped: the atlas UVs are v-up; red: coverage, green: the strands' light and dark)
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) { const o = ((h - 1 - y) * w + x) * 2, q = (y * w + x) * 4; a[o] = px[q]; a[o + 1] = px[q + 1]; }
      }
      tex = new THREE.DataTexture(a, w, h, THREE.RGFormat, THREE.UnsignedByteType);
      tex.name = 'dream-cast-cards';
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.unpackAlignment = 1;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      uniforms.uHeadAtlas.value = tex;
    }).catch(() => {});
  }
  return { uniforms, dispose() { dead = true; tex?.dispose(); blank.dispose(); } };
}

// The atlas tile for a look's eye colour ('brown' looks get brown or dark brown by the seed): [index, tile count]
export function eyeTile(eye, rnd) {
  const name = (eye || 'brown') === 'brown' && rnd() < 0.5 ? 'darkbrown' : (eye || 'brown');
  const i = CAST_EYE_ATLAS.tiles.indexOf(name);
  return [Math.max(0, i), CAST_EYE_ATLAS.tiles.length];
}

// The brow colour from the hair colour: brows a little darker than the scalp hair; grey hair, greyer brows.
export function browColour(hairCol, grey) {
  const c = hairCol.clone().multiplyScalar(0.6);
  return c.lerp(new THREE.Color(0.16, 0.155, 0.15), Math.min(1, grey) * 0.55);
}

// ---------------------------------------------------------------------------------------------------------------------
// GLSL (fragment, after the cast material's own declarations: vCPos, uDrDetail, cFoot).
// ---------------------------------------------------------------------------------------------------------------------
export const HEAD_GLSL = /* glsl */`
uniform vec4 uHeadMap;
uniform vec4 uHeadBrow;
uniform vec3 uBrowCol;
uniform vec2 uHeadBeard;
uniform sampler2D uSkinLuma;
uniform sampler2D uSkinChroma;
uniform float uSkinOn;
uniform vec4 uSkinTile;
uniform vec4 uSkinChan;
// the photographed skin at face-box coordinates f (0..1): rgb = colour ratio to the resident's tone, a = luminance ratio
vec4 headSkin(vec2 f) {
  f = clamp(f, vec2(0.004), vec2(0.996));
  float b = uSkinTile.w;
  vec3 cr = texture2D(uSkinChroma, vec2((uSkinTile.x + f.x) / ${SKIN_COLS.toFixed(1)}, (uSkinTile.y + f.y) / ${SKIN_ROWS.toFixed(1)}), b).rgb;
  cr = cr * cr * ${CAST_SKINS.range.toFixed(3)};
  float l = dot(texture2D(uSkinLuma, vec2(f.x, (uSkinTile.z + 1.0 - f.y) / ${SKIN_ROWS.toFixed(1)}), b), uSkinChan);
  l = l * l * ${CAST_SKINS.range.toFixed(3)};
  l = mix(1.0, l, 1.0 - b * 0.22);   // (children: softer)
  float cl = max(dot(cr, vec3(0.2126, 0.7152, 0.0722)), 0.03);
  cr = mix(vec3(cl), cr, 0.7);   // (the photographs' blotchy redness, softened: no orange sockets)
  return vec4(cr * (l / cl), l);
}
uniform sampler2D uHeadAtlas;
uniform float uHeadCards;
// a hat's band (rest space y at z = -0.035; the hat is tilted 0.14 rad, front up): card hair above it is under the hat
uniform float uHatPlane;
// hashed alpha test threshold for the cards (screen-stable noise; no MSAA for alpha-to-coverage)
float headHash(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }
// interleaved gradient noise: a fine, even dither for the cards' coverage
float headIgn(vec2 p) { return fract(52.9829189 * fract(dot(floor(p), vec2(0.06711056, 0.00583715)))); }
float hSm(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
// facial hair coverage (the same regions ./cast.js grows the shell over, evaluated per pixel so the edge follows the
// region, not the shell's triangles): 1 moustache, 2 moustache and a short beard
float headBeard(vec3 p) {
  // (the region is drawn in the kit's face; the lower face has since been drawn up towards the eyes: undo that)
  float ax = abs(p.x), y = p.y < 1.664 ? 1.664 - (1.664 - p.y) / (1.0 - uHeadBeard.y) : p.y;
  float lo = 1.6095 - 0.004 * hSm(0.016, 0.034, ax), hi = 1.6205 - 0.0025 * exp(-pow(ax / 0.005, 2.0)) - 0.003 * hSm(0.02, 0.036, ax);
  float must = hSm(0.039, 0.033, ax) * hSm(lo, lo + 0.002, y) * hSm(hi, hi - 0.003, y);
  if (uHeadBeard.x < 1.5) return must * hSm(-0.1, -0.13, p.z);
  float jl = 1.553 + max(0.0, ax - 0.02) * 0.75;
  float gap = 1.0 - hSm(0.024, 0.019, ax) * hSm(1.5955, 1.598, y) * hSm(1.6118, 1.609, y);
  float beard = hSm(jl - 0.004, jl + 0.002, y) * hSm(jl + 0.03, jl + 0.022, y) * hSm(0.074, 0.064, ax) * gap * hSm(-0.07 + ax * 0.2, -0.09 + ax * 0.2, p.z);
  return max(must, beard);
}
// the built rest position in the adult head frame
vec3 headPos() {
  vec3 p = vCPos;
  return vec3(p.x * uHeadMap.z, uHeadMap.y + (p.y - uHeadMap.x) * uHeadMap.z, uHeadMap.w + (p.z - uHeadMap.w) * uHeadMap.z);
}
// brow coverage (0..1) at an adult-frame point; strands combed up at the brow's head, along it towards the tail
float headBrow(vec3 p) {
  float ax = abs(p.x);
  float t = (ax - 0.0112) / 0.0415;
  if (t < -0.2 || t > 1.2 || p.z > -0.08 || abs(p.y - uHeadBrow.z) > 0.016) return 0.0;
  float tc = clamp(t, 0.0, 1.0);
  float arch = uHeadBrow.y;
  float yc = uHeadBrow.z + arch * sin(min(1.0, tc / 0.66) * 1.5708) - arch * 9.0 * pow(max(0.0, tc - 0.66), 2.0);
  // thickest a little in from the head, tapering to a fine tail
  float th = uHeadBrow.x * (1.0 - 0.66 * smoothstep(0.15, 1.0, tc)) * (0.72 + 0.28 * smoothstep(-0.05, 0.16, t));
  // the brow's edges and density break up in clumps of hairs (no even band)
  vec2 cuv = vec2(ax * 70.0, p.y * 70.0);
  float clump = textureGrad(uDrDetail, cuv, vec2(cFoot * 70.0, 0.0), vec2(0.0, cFoot * 70.0)).g;
  float dy = p.y - (yc - th * 0.1) + (clump - 0.5) * th * 0.45;
  float band = smoothstep(th * 1.05, th * 0.2, abs(dy)) * smoothstep(-0.14, 0.06, t) * smoothstep(1.12, 0.86, t);
  if (band <= 0.0) return 0.0;
  // strand direction: ~60 deg up-and-out at the head, ~12 deg along the brow from a third of the way out
  float ang = mix(1.05, 0.2, smoothstep(0.0, 0.36, t)) - dy / max(th, 1e-4) * 0.18;
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 q = vec2(ax, p.y);
  vec2 suv = vec2(dot(q, vec2(-dir.y, dir.x)) * 24.0, dot(q, dir) * 1.6);
  vec2 gu = vec2(cFoot * 24.0, 0.0), gv = vec2(0.0, cFoot * 1.6);
  float s1 = textureGrad(uDrDetail, suv, gu, gv).r;
  float s2 = textureGrad(uDrDetail, suv * vec2(0.55, 1.7) + 0.31, gu * 0.55, gv * 1.7).b;
  // strands: thin dark lines with skin between them close up, an even tone further away
  // (hairs: parallel lines across the flow, each one's phase and weight jittered by the detail noise)
  float across = dot(q, vec2(-dir.y, dir.x)) / 0.00042 + (s2 - 0.5) * 5.0;
  float lines = smoothstep(0.35, 0.9, 0.5 + 0.5 * sin(across * 6.2832)) * smoothstep(0.3, 0.55, s1 + (s2 - 0.5) * 0.4);
  float res = 1.0 - smoothstep(0.00009, 0.00021, cFoot);          // (a hair is 0.42 mm apart: below two pixels each, they are dots)
  // (further off, clumps of strands rather than single hairs)
  float clumps = smoothstep(0.15, 0.85, 0.5 + 0.5 * sin(dot(q, vec2(-dir.y, dir.x)) * 2990.0 + clump * 4.0));
  float strands = mix(mix(0.82, 0.55 + 0.45 * clumps, 1.0 - smoothstep(0.0007, 0.0016, cFoot)) * (0.8 + 0.4 * clump), 0.25 + 0.75 * lines, res);
  // feathered: denser in the body of the brow, sparse at its edges and its head
  float body = smoothstep(0.0, 0.6, band);
  return clamp(uHeadBrow.w * strands * (0.4 + 0.6 * body) * band * 1.5, 0.0, 0.94);
}
`;
