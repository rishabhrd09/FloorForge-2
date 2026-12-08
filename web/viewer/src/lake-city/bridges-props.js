// Climbable arched limestone-and-teak footbridges, cantilevered teak viewing piers,
// Sunset Amphitheatre stone steps, ornate twin/triple-head Lake Garda charcoal streetlamps
// (with soft additive twilight ground halos!), carved lakeside benches, mossy waterfall boulders,
// and Spiaggia di Cristallo (1,400+ smooth pastel & translucent sea-glass pebbles!).
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import {
  Frame2D, addBeam, addBox, addCyl, addRotBox, addSphere,
  buildBucketGeo, makeBucket, pointInPoly, polyBounds, pushQuad, rgb, s2t, samplePolyline,
} from './geo.js';

function makeHaloTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0.0, 'rgba(255, 212, 136, 0.42)');
  g.addColorStop(0.28, 'rgba(255, 190, 102, 0.20)');
  g.addColorStop(0.62, 'rgba(255, 168, 78, 0.05)');
  g.addColorStop(1.0, 'rgba(255, 155, 65, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildBridgesAndProps(viewer, spec, sampler) {
  const rnd = mulberry32(spec.seed ^ 0x9c2d17);
  const group = new THREE.Group();
  group.name = 'lake-city-bridges-props';
  const geometries = [];
  const materials = [];

  const B = {
    limestone: makeBucket(),
    stoneDark: makeBucket(),
    teak: makeBucket(),
    iron: makeBucket(),
    brass: makeBucket(),
    lampGlow: makeBucket(),
    rock: makeBucket(),
  };
  const walkB = makeBucket();
  const obstacleB = makeBucket();
  const haloCoords = []; // [x, y, z, radius]

  const cLime = rgb('#ece5d8');
  const cLimeShade = rgb('#d2c9b9');
  const cTeak = rgb('#8f5d38');
  const cIron = rgb('#2b2f35');
  const cBrass = rgb('#c2a162');
  const cLamp = rgb('#ffe6b0');

  // ---- 1. Eight Climbable Arched Footbridges ----
  for (const br of spec.bridges) {
    const [x0, y0] = br.start;
    const [x1, y1] = br.end;
    const dx = x1 - x0, dy = y1 - y0;
    const span = Math.hypot(dx, dy);
    const yaw = Math.atan2(dy, dx);
    const segs = Math.max(8, Math.round(span / 1.9));
    const hw = br.width * 0.5;
    const f = new Frame2D(x0, y0, br.baseZ, yaw);

    const archZ = (t) => Math.sin(t * Math.PI) * br.archRise;
    const isMajor = br.style === 'limestone_teak';

    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const u0 = t0 * span, u1 = t1 * span;
      const z0 = archZ(t0), z1 = archZ(t1);
      const thick = isMajor ? 0.34 + (1 - Math.sin(((t0 + t1) * 0.5) * Math.PI)) * 0.42 : 0.24;

      const fl0 = f.pt(u0, hw, z0), fl1 = f.pt(u1, hw, z1);
      const fr0 = f.pt(u0, -hw, z0), fr1 = f.pt(u1, -hw, z1);
      const bl0 = f.pt(u0, hw, z0 - thick), bl1 = f.pt(u1, hw, z1 - thick);
      const br0 = f.pt(u0, -hw, z0 - thick), br1 = f.pt(u1, -hw, z1 - thick);

      // Walkable deck surface (warm teak planks on major/mini, honed limestone on stone_low)
      const deckB = br.style === 'stone_low' ? B.limestone : B.teak;
      const deckC = br.style === 'stone_low' ? cLime : cTeak;
      pushQuad(deckB, fr0, fr1, fl1, fl0, [0, 0, 1], [0, u0 * 0.5], [0, u1 * 0.5], [br.width * 0.5, u1 * 0.5], [br.width * 0.5, u0 * 0.5], deckC);
      pushQuad(walkB, fr0, fr1, fl1, fl0, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);

      // Sculpted limestone arch spandrels & soffit underside
      pushQuad(B.limestone, fl0, fl1, bl1, bl0, [-f.s, f.c, 0], [u0 * 0.4, 1], [u1 * 0.4, 1], [u1 * 0.4, 0], [u0 * 0.4, 0], cLime, cLime, cLimeShade, cLimeShade);
      pushQuad(B.limestone, fr1, fr0, br0, br1, [f.s, -f.c, 0], [u1 * 0.4, 1], [u0 * 0.4, 1], [u0 * 0.4, 0], [u1 * 0.4, 0], cLime, cLime, cLimeShade, cLimeShade);
      pushQuad(B.stoneDark, bl0, bl1, br1, br0, [0, 0, -1], [0, 0], [1, 0], [1, 1], [0, 1], cLimeShade);

      // Balustrade handrails & invisible railing side guards so avatar & Activa stay safely on bridge
      const railH = isMajor ? 0.92 : 0.78;
      for (const side of [-1, 1]) {
        const yOff = side * (hw - 0.08);
        const r0 = f.pt(u0, yOff, z0 + railH);
        const r1 = f.pt(u1, yOff, z1 + railH);
        const m0 = f.pt(u0, yOff, z0 + railH * 0.48);
        const m1 = f.pt(u1, yOff, z1 + railH * 0.48);
        addBeam(isMajor ? B.teak : B.limestone, r0, r1, 0.065, isMajor ? cTeak : cLime, 6);
        addBeam(B.iron, m0, m1, 0.025, cIron, 5);
        // Side guard collider
        const g0 = f.pt(u0, yOff, z0), g1 = f.pt(u1, yOff, z1);
        const gt0 = f.pt(u0, yOff, z0 + 1.15), gt1 = f.pt(u1, yOff, z1 + 1.15);
        pushQuad(obstacleB, g0, g1, gt1, gt0, [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
        pushQuad(obstacleB, g1, g0, gt0, gt1, [0, -1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
        // Baluster posts
        const bp = f.pt(u0, yOff, z0);
        if (i % 2 === 0 || i === segs - 1) {
          addCyl(B.limestone, bp[0], bp[1], bp[2], bp[2] + railH, 0.075, 0.065, 8, cLime);
        }
      }
    }

    // Bridge approach ramps stitching smoothly down into promenade/island ground
    for (const endIdx of [0, 1]) {
      const uA = endIdx === 0 ? -1.4 : span;
      const uB = endIdx === 0 ? 0.15 : span + 1.4;
      const pL0 = f.pt(uA, hw, endIdx === 0 ? -0.06 : 0.02);
      const pL1 = f.pt(uB, hw, endIdx === 0 ? 0.02 : -0.06);
      const pR0 = f.pt(uA, -hw, endIdx === 0 ? -0.06 : 0.02);
      const pR1 = f.pt(uB, -hw, endIdx === 0 ? 0.02 : -0.06);
      pushQuad(B.limestone, pR0, pR1, pL1, pL0, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], cLime);
      pushQuad(walkB, pR0, pR1, pL1, pL0, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
    }

    // End stone abutment piers + intermediate submerged stone cutwaters + warm globe bridge lamps!
    const pierFrac = isMajor && span > 26 ? [0, 0.28, 0.72, 1] : [0, 1];
    for (const pf of pierFrac) {
      const u = pf * span;
      const zp = archZ(pf);
      for (const side of [-1, 1]) {
        const p = f.pt(u, side * (hw - 0.06), zp);
        if (pf === 0 || pf === 1) {
          f.box(B.limestone, u - 0.34, side * hw - 0.26, -1.6, u + 0.34, side * hw + 0.26, zp + 1.18, cLime, 1.4, 0.8);
          f.box(B.iron, u - 0.38, side * hw - 0.30, zp + 1.18, u + 0.38, side * hw + 0.30, zp + 1.25, cIron);
          addCyl(B.iron, p[0], p[1], p[2] + 1.24, p[2] + 1.46, 0.04, 0.04, 6, cIron);
          addSphere(B.lampGlow, p[0], p[1], p[2] + 1.62, 0.18, 0.18, 0.19, 8, 6, cLamp);
          haloCoords.push([p[0], p[1], p[2] + 0.06, 3.8]);
        } else {
          // Graceful curved submerged stone pier supporting long lake bridge arches
          addCyl(B.stoneDark, p[0], p[1], -3.6, p[2] - 0.25, 0.68, 0.56, 10, cLimeShade);
        }
      }
      // Mid-span decorative bronze lantern posts on grand lake bridges
      if (isMajor && (pf === 0.28 || pf === 0.72)) {
        for (const side of [-1, 1]) {
          const p = f.pt(u, side * (hw - 0.06), zp);
          addCyl(B.iron, p[0], p[1], p[2] + 0.88, p[2] + 2.35, 0.045, 0.032, 7, cIron);
          addSphere(B.lampGlow, p[0], p[1], p[2] + 2.48, 0.16, 0.16, 0.17, 8, 6, cLamp);
          haloCoords.push([p[0], p[1], p[2] + 0.08, 4.2]);
        }
      }
    }
  }

  // ---- 2. Four Cantilevered Warm-Teak Viewing & Boat Piers ----
  for (const pr of spec.piers) {
    const [px, py] = pr.pos;
    const f = new Frame2D(px, py, pr.z, pr.yaw);
    const hw = pr.width * 0.5;
    const L = pr.length;
    // Deck extends toward local -V (when yaw=0, faces South -Y into lake!)
    f.box(B.teak, -hw, -L, -0.14, hw, 0.8, 0.02, cTeak, 1.4, 0.85);
    // Gentle 2-step timber transition down from embankment (z=-0.56 -> pr.z=-0.82)
    f.box(B.limestone, -hw, 0.4, 0.0, hw, 1.35, 0.14, cLime, 1.4);
    f.box(B.limestone, -hw, 1.2, 0.12, hw, 2.2, 0.26, cLime, 1.4);
    const p00 = f.pt(-hw, -L, 0.02), p10 = f.pt(hw, -L, 0.02), p11 = f.pt(hw, 2.2, 0.26), p01 = f.pt(-hw, 2.2, 0.26);
    pushQuad(walkB, p00, p10, p11, p01, [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]);
    // Submerged teak/iron pilings + brass-capped mooring bollards + soft pier end lanterns
    for (let v = -L + 0.6; v <= 0.0; v += 2.6) {
      for (const u of [-hw + 0.22, hw - 0.22]) {
        const w = f.pt(u, v, 0);
        addCyl(B.stoneDark, w[0], w[1], -3.6, pr.z - 0.12, 0.14, 0.13, 8, rgb('#59493b'));
        if (v < -L + 1.5 || Math.abs(v + L * 0.5) < 1.3) {
          addCyl(B.teak, w[0], w[1], pr.z + 0.02, pr.z + 0.68, 0.11, 0.10, 8, cTeak);
          addCyl(B.brass, w[0], w[1], pr.z + 0.68, pr.z + 0.74, 0.12, 0.11, 8, cBrass);
        }
      }
    }
    for (const u of [-hw + 0.22, hw - 0.22]) {
      const w = f.pt(u, -L + 0.35, 0);
      addSphere(B.lampGlow, w[0], w[1], pr.z + 0.88, 0.12, 0.12, 0.14, 8, 5, cLamp);
      haloCoords.push([w[0], w[1], pr.z + 0.06, 3.6]);
    }
  }

  // ---- 3. Lakeside Stone Sunset Amphitheatre Steps ----
  const amp = spec.districts.amphitheatre;
  if (amp) {
    const [ax, ay] = amp.center;
    const hw = amp.width * 0.5;
    for (let t = 0; t < amp.tiers; t++) {
      const zt = -0.58 + (amp.tiers - 1 - t) * 0.30;
      const y0 = ay - t * 0.82;
      const y1 = y0 + 0.86;
      const wShrink = t * 0.4;
      addBox(B.limestone, ax - hw + wShrink, y0, -1.5, ax + hw - wShrink, y1, zt, cLime, 1.8, 0.85);
      // Warm recessed LED step-tread glow strip!
      addBox(B.lampGlow, ax - hw + wShrink + 0.3, y0 - 0.02, zt - 0.06, ax + hw - wShrink - 0.3, y0 + 0.02, zt - 0.02, cLamp);
      addBox(walkB, ax - hw + wShrink, y0, zt - 0.08, ax + hw - wShrink, y1, zt);
    }
  }

  // ---- 4. Ornate Lake Garda Twin-Head & Triple-Head Charcoal Wrought-Iron Streetlamps ----
  const addOrnateLamp = (x, y, z, yaw = 0, heads = 2) => {
    const f = new Frame2D(x, y, z, yaw);
    f.cyl(B.iron, 0, 0, 0, 0.55, 0.18, 0.12, 8, cIron);
    f.cyl(B.iron, 0, 0, 0.55, 4.15, 0.075, 0.048, 8, cIron);
    f.cyl(B.iron, 0, 0, 4.15, 4.48, 0.06, 0.015, 6, cIron);
    const armAngles = heads === 3 ? [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3] : [0, Math.PI];
    for (const a of armAngles) {
      const r = 0.62;
      const p0 = f.pt(0, 0, 3.82);
      const pm = f.pt(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, 4.18);
      const p1 = f.pt(Math.cos(a) * r, Math.sin(a) * r, 3.96);
      addBeam(B.iron, p0, pm, 0.028, cIron, 5);
      addBeam(B.iron, pm, p1, 0.026, cIron, 5);
      // Classic fluted shade cap + warm glowing frosted lantern diffuser
      addCyl(B.iron, p1[0], p1[1], p1[2] - 0.04, p1[2] + 0.12, 0.24, 0.06, 8, cIron);
      addSphere(B.lampGlow, p1[0], p1[1], p1[2] - 0.16, 0.14, 0.14, 0.16, 8, 5, cLamp);
    }
    haloCoords.push([x, y, z + 0.08, 6.4]);
  };

  // Grand Promenade ornate twin lamps every ~16 m (keeping Hero front corner view crisp)
  for (const s of samplePolyline(spec.paths[0].points, 16.5)) {
    if (s.x > -4 && s.x < 16) continue;
    const lx = s.x - s.nx * 2.15, ly = s.y - s.ny * 2.15;
    if (sampler.isWater(lx, ly, 0.4)) continue;
    addOrnateLamp(lx, ly, sampler.landHeight(lx, ly) + 0.04, Math.atan2(s.ty, s.tx), 2);
  }
  // South Shore Promenade twin lamps
  for (const s of samplePolyline(spec.paths[1].points, 20.0)) {
    const lx = s.x + s.nx * 1.75, ly = s.y + s.ny * 1.75;
    if (sampler.isWater(lx, ly, 0.4)) continue;
    addOrnateLamp(lx, ly, sampler.landHeight(lx, ly) + 0.04, Math.atan2(s.ty, s.tx), 2);
  }
  // Piazza triple-head feature lamps
  for (const pz of spec.piazzas) {
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.5;
      const lx = pz.center[0] + Math.cos(a) * (pz.radius - 0.8);
      const ly = pz.center[1] + Math.sin(a) * (pz.radius - 0.8);
      addOrnateLamp(lx, ly, sampler.landHeight(lx, ly) + 0.05, a, 3);
    }
  }
  // Low warm bollard lanterns lining Viale Verde, Upper Boulevard, Forest Loop & Bamboo Grove!
  const addBollard = (x, y, z) => {
    addCyl(B.iron, x, y, z, z + 0.72, 0.085, 0.078, 7, cIron);
    addCyl(B.lampGlow, x, y, z + 0.72, z + 0.90, 0.072, 0.072, 7, cLamp);
    addCyl(B.iron, x, y, z + 0.90, z + 0.96, 0.11, 0.07, 7, cIron);
    haloCoords.push([x, y, z + 0.05, 3.2]);
  };
  for (const pid of ['viale-verde', 'upper-boulevard', 'forest-loop-trail', 'bamboo-grove-walk', 'peninsula-walk']) {
    const p = spec.paths.find((item) => item.id === pid);
    if (!p) continue;
    let bi = 0;
    for (const s of samplePolyline(p.points, pid === 'viale-verde' ? 13.5 : 15.5)) {
      const side = bi++ % 2 === 0 ? 1 : -1;
      const bx = s.x + s.nx * side * (p.width * 0.5 + 0.35);
      const by = s.y + s.ny * side * (p.width * 0.5 + 0.35);
      if (sampler.isWater(bx, by, 0.5)) continue;
      addBollard(bx, by, sampler.landHeight(bx, by) + 0.02);
    }
  }

  // ---- 5. Sculpted Teak & Iron Lakeside Benches at Outdoor Sit-Anywhere Anchors ----
  const addBench = (x, y, z, yaw) => {
    const f = new Frame2D(x, y, z, yaw);
    for (const u of [-0.72, 0.72]) {
      f.box(B.iron, u - 0.05, -0.26, 0, u + 0.05, 0.26, 0.44, cIron);
      f.box(B.iron, u - 0.04, 0.20, 0.44, u + 0.04, 0.28, 0.86, cIron);
    }
    for (const v of [-0.18, -0.02, 0.14]) {
      f.box(B.teak, -0.88, v - 0.055, 0.42, 0.88, v + 0.055, 0.47, cTeak, 1.2);
    }
    for (const h of [0.60, 0.76]) {
      f.box(B.teak, -0.88, 0.18, h - 0.055, 0.88, 0.24, h + 0.055, cTeak, 1.2);
    }
  };
  for (const seat of spec.outdoorSeats || []) {
    if (seat.style === 'swing' || seat.id === 'seat-amphitheatre' || seat.id === 'seat-bellagio-cafe' || seat.id === 'seat-infinity-pool') continue;
    addBench(seat.pos[0], seat.pos[1], seat.pos[2], seat.yaw);
  }
  // Extra scenic benches along promenade & peninsula
  for (const [bx, by, yaw] of [[-78, -21.2, Math.PI], [-22, -21.0, Math.PI], [48, -21.2, Math.PI], [-72, -62.5, Math.PI], [92, -21.8, Math.PI]]) {
    addBench(bx, by, sampler.landHeight(bx, by) + 0.04, yaw);
  }

  // ---- 6. Mossy Granite Boulders Framing NE Forest Spring Pond Rock Cascade & Pocket Ponds ----
  const cRockA = rgb('#6c716a'), cRockB = rgb('#55634d'), cRockC = rgb('#7f8179');
  // Dramatic stepped rock cliff behind the NE Forest Spring Pond waterfall (58, 111.5)
  const wfRocks = [
    [54.2, 111.5, 1.6, 2.8, 2.2, 2.4], [61.8, 111.4, 1.7, 2.9, 2.3, 2.5],
    [58.0, 113.0, 2.4, 4.4, 2.6, 2.9], [52.0, 109.8, 0.9, 2.0, 1.8, 1.4],
    [64.2, 109.6, 1.0, 2.2, 1.9, 1.5], [56.2, 109.6, 0.5, 1.1, 0.9, 0.7],
    [60.0, 109.5, 0.45, 1.2, 0.9, 0.75],
  ];
  for (const [rx, ry, rz, sx, sy, sz] of wfRocks) {
    addSphere(B.rock, rx, ry, rz, sx, sy, sz, 9, 6, rnd() < 0.5 ? cRockA : cRockB);
  }
  // Natural river-stone edges around NE spring pond, south cove & all 5 pocket garden ponds!
  for (const pd of [...spec.pocketPonds, ...spec.majorPonds.filter((p) => p.style === 'emerald_spring' || p.style === 'botanical')]) {
    const poly = pd.polygon;
    for (let i = 0; i < poly.length; i += 2) {
      const [px, py] = poly[i];
      const rad = 0.36 + rnd() * 0.44;
      addSphere(B.rock, px + (rnd() - 0.5) * 0.35, py + (rnd() - 0.5) * 0.35, pd.waterZ + 0.04 + rnd() * 0.14,
        rad * 1.25, rad * 0.95, rad * 0.62, 7, 4, i % 3 === 0 ? cRockB : i % 2 === 0 ? cRockA : cRockC);
    }
  }

  // ---- 7. Spiaggia di Cristallo — Smooth Pastel & Translucent Sea-Glass River Pebbles! ----
  const pebPoly = spec.lake.pebbleCove;
  const pebBB = polyBounds(pebPoly);
  const pebGeo = new THREE.IcosahedronGeometry(1, 0);
  pebGeo.scale(1.22, 0.52, 0.94);
  geometries.push(pebGeo);
  const pebMat = new THREE.MeshStandardMaterial({
    color: '#ffffff', roughness: 0.14, metalness: 0.08, envMapIntensity: 1.55,
  });
  materials.push(pebMat);
  const pebPalette = [
    new THREE.Color('#f7f4ee'), new THREE.Color('#f2c8d8'), new THREE.Color('#b8e6dc'),
    new THREE.Color('#8ec8e8'), new THREE.Color('#ead7b8'), new THREE.Color('#d8c6ea'),
    new THREE.Color('#d8eef5'), new THREE.Color('#f4e29a'), new THREE.Color('#c8d4cf'),
  ];
  const pebCount = Math.round(900 * Math.min(1.1, Math.max(0.35, viewer.q?.veg ?? 1)));
  const pebTransforms = [];
  let tries = 0;
  while (pebTransforms.length < pebCount && tries < pebCount * 5) {
    tries++;
    const x = pebBB[0] + rnd() * (pebBB[2] - pebBB[0]);
    const y = pebBB[1] + rnd() * (pebBB[3] - pebBB[1]);
    if (!pointInPoly(x, y, pebPoly, pebBB)) continue;
    const z = sampler.heightAt(x, y) + 0.02;
    const sc = 0.16 + Math.pow(rnd(), 1.8) * 0.34;
    pebTransforms.push([x, y, z, sc, rnd() * Math.PI * 2, pebPalette[Math.floor(rnd() * pebPalette.length)]]);
  }
  if (pebTransforms.length) {
    const inst = new THREE.InstancedMesh(pebGeo, pebMat, pebTransforms.length);
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    pebTransforms.forEach(([x, y, z, sc, rot, col], i) => {
      q4.setFromAxisAngle(up, rot);
      m4.compose(s2t(x, y, z), q4, new THREE.Vector3(sc, sc * (0.75 + rnd() * 0.5), sc));
      inst.setMatrixAt(i, m4);
      inst.setColorAt(i, col);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.receiveShadow = true;
    inst.userData.skipPlanarRefl = true;
    inst.name = 'vlc-crystal-pebbles';
    group.add(inst);
  }

  // ---- 8. Batched Meshes & Emissive Lamp Halos ----
  const stoneTex = viewer.synth?.make('stone', { base: '#ece5d8', alt: '#ccc4b5', seed: 44 });
  const deckTex = viewer.synth?.make('deck', { base: '#96633c', alt: '#6b4326', seed: 82 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: '#fff6de', emissive: new THREE.Color('#ffc978'), emissiveIntensity: 0.4, roughness: 0.22,
  });
  const matMap = {
    limestone: new THREE.MeshStandardMaterial({ vertexColors: true, map: stoneTex?.map || null, normalMap: stoneTex?.normalMap || null, roughness: 0.68 }),
    stoneDark: new THREE.MeshStandardMaterial({ vertexColors: true, map: stoneTex?.map || null, roughness: 0.80 }),
    teak:      new THREE.MeshStandardMaterial({ vertexColors: true, map: deckTex?.map || null, normalMap: deckTex?.normalMap || null, roughness: 0.56 }),
    iron:      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.62 }),
    brass:     new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.85 }),
    lampGlow:  lampMat,
    rock:      new THREE.MeshStandardMaterial({ vertexColors: true, map: stoneTex?.map || null, normalMap: stoneTex?.normalMap || null, roughness: 0.88 }),
  };
  materials.push(...Object.values(matMap));

  for (const [k, bk] of Object.entries(B)) {
    if (!bk.pos.length) continue;
    const g = buildBucketGeo(bk);
    geometries.push(g);
    const mesh = new THREE.Mesh(g, matMap[k]);
    mesh.castShadow = k !== 'lampGlow';
    mesh.receiveShadow = k !== 'lampGlow';
    mesh.name = `vlc-props-${k}`;
    group.add(mesh);
  }

  // Soft additive warm amber twilight ground glow pools under every streetlamp & bollard!
  const haloTex = makeHaloTexture();
  const haloMat = new THREE.MeshBasicMaterial({
    map: haloTex, color: '#ffcb7a', transparent: true, opacity: 0.0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  materials.push(haloMat);
  if (haloTex) materials.push(haloTex);
  let haloInst = null;
  if (haloCoords.length) {
    const hGeo = new THREE.PlaneGeometry(1, 1);
    hGeo.rotateX(-Math.PI / 2);
    geometries.push(hGeo);
    haloInst = new THREE.InstancedMesh(hGeo, haloMat, haloCoords.length);
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion();
    haloCoords.forEach(([x, y, z, rad], i) => {
      m4.compose(s2t(x, y, z), q4, new THREE.Vector3(rad, 1, rad));
      haloInst.setMatrixAt(i, m4);
    });
    haloInst.instanceMatrix.needsUpdate = true;
    haloInst.renderOrder = 2;
    group.add(haloInst);
  }

  // Combined bridge/pier deck + guard railing collision geometry
  const walkGeo = buildBucketGeo(walkB, { withColor: false });
  const obsGeo = buildBucketGeo(obstacleB, { withColor: false });
  geometries.push(walkGeo, obsGeo);

  return {
    group,
    walkGeometry: walkGeo,
    obstacleGeometry: obsGeo,
    updateLighting(gradeName, rain = 0) {
      const dark = gradeName === 'dusk' || gradeName === 'night' || gradeName === 'sunset' || gradeName === 'aurora';
      const warm = gradeName === 'golden';
      lampMat.emissiveIntensity = gradeName === 'night' ? 6.4 : dark ? 5.2 : warm ? 2.4 : (0.55 + rain * 1.6);
      haloMat.opacity = gradeName === 'night' ? 0.56 + rain * 0.22
        : dark ? 0.44 + rain * 0.24
        : warm ? 0.16 + rain * 0.15
        : rain * 0.18;
      if (haloInst) haloInst.visible = haloMat.opacity > 0.02;
      matMap.limestone.roughness = 0.68 * (1 - rain * 0.52);
      matMap.teak.roughness = 0.56 * (1 - rain * 0.58);
      matMap.rock.roughness = 0.88 * (1 - rain * 0.55);
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
