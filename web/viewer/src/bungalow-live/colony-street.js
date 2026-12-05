// Private Aesthetic Well-Planned Bungalow Colony Street (strictly opt-in for Bungalow Part 2).
// Replaces the plain generic context blocks on Bungalow Part 2 ONLY with a cohesive, upscale
// gated residential avenue featuring:
//   - 6 exterior-only modern-traditional luxury neighbor bungalows flanking Bungalow Part 2
//     on its side of the street (3 West + 3 East)
//   - 6 matching exterior-only luxury bungalows directly across the road on the South side
//     (12 complete colony villas total -> rich finished street on BOTH sides!)
//   - Extended 240 m wide asphalt avenue with crisp lane markings, honed sandstone footpaths &
//     kerbs, manicured green verges, instanced avenue trees, warm streetlamps, and private
//     gated colony entry archways at both ends of the street.
// Non-enterable scenic exteriors with solid boundary walls & closed gates; zero edits to
// Bungalow Part 2's plot, house, driveway, or any other project!
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mulberry32 } from '../util.js';
import { buildSpecies } from '../plant-builders.js';

const s2t = (x, y, z) => new THREE.Vector3(x, z, -y);

function boxGeo(x0, y0, z0, x1, y1, z1, out) {
  if (x1 <= x0 || y1 <= y0 || z1 <= z0) return;
  const P = [
    [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
    [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
  ];
  const faces = [
    [0, 1, 5, 4, [0, -1, 0]], [1, 2, 6, 5, [1, 0, 0]],
    [2, 3, 7, 6, [0, 1, 0]], [3, 0, 4, 7, [-1, 0, 0]],
    [4, 5, 6, 7, [0, 0, 1]], [3, 2, 1, 0, [0, 0, -1]],
  ];
  for (const [a, b, c, d, n] of faces) {
    for (const i of [a, b, c, a, c, d]) {
      const p = P[i];
      out.pos.push(p[0], p[2], -p[1]);
      out.nor.push(n[0], n[2], -n[1]);
      const ax = Math.abs(n[0]), ay = Math.abs(n[1]);
      const uv = n[2] !== 0 ? [p[0], p[1]] : ax > ay ? [p[1], p[2]] : [p[0], p[2]];
      out.uv.push(uv[0] / 2.4, uv[1] / 2.4);
    }
  }
}

function makeBucketGeo(out) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  g.computeBoundingSphere();
  return g;
}

export class PrivateColonyStreet {
  constructor(viewer) {
    this.viewer = viewer;
    this.group = new THREE.Group();
    this.group.name = 'bp2-private-colony-street';
    this.meshes = [];
    this.geometries = [];
    this.materials = [];
    this.lamps = [];

    // Hide generic default context ONLY while Bungalow Part 2's private colony street is active
    this._prevContextVisible = viewer.context ? viewer.context.visible : true;
    if (viewer.context) viewer.context.visible = false;

    this._build();
    this._buildWalkSurface();
    viewer.root.add(this.group);
  }

  // Lightweight 4-triangle walkable BVH slab so Nathan's feet stay flush on the extended colony road & footpaths!
  _buildWalkSurface() {
    const out = { pos: [], nor: [], uv: [] };
    boxGeo(-112, -25.15, -0.67, -16.62, -13.74, -0.604, out);
    boxGeo(31.86, -25.15, -0.67, 128, -13.74, -0.604, out);
    boxGeo(-16.62, -25.15, -0.67, 31.86, -23.32, -0.604, out);
    this._walkGeo = makeBucketGeo(out);
    this.walkBVH = new MeshBVH(this._walkGeo, { maxLeafSize: 8 });
  }

  _build() {
    const rnd = mulberry32(20261122);
    const g = -0.60;      // ground elevation matching Bungalow Part 2
    const roadZ = -0.612; // exact flush match with existing Bungalow Part 2 asphalt road
    const roadY0 = -23.32;
    const roadY1 = -16.62;
    const xMin = -112;
    const xMax = 128;

    const bucketNames = [
      'stuccoIvory', 'stuccoCream', 'stuccoSand', 'stuccoWarm',
      'stoneTrim', 'bronze', 'teak', 'glass', 'asphalt',
      'footpath', 'drivePaver', 'lanePaint', 'lawn', 'warmLamp',
    ];
    const B = {};
    for (const k of bucketNames) B[k] = { pos: [], nor: [], uv: [] };

    const trees = [];
    const pickTree = () => {
      const r = rnd();
      return r < 0.35 ? 'neem' : r < 0.62 ? 'ashoka' : r < 0.82 ? 'tree_shade' : 'palm';
    };

    // ---- 1. Extended Private Colony Avenue, Crisp Markings & Honed-Stone Footpaths ----
    // Seamlessly extends West & East of Bungalow Part 2's existing road segment [-16.62, 31.86]
    boxGeo(xMin, roadY0, roadZ - 0.06, -16.62, roadY1, roadZ, B.asphalt);
    boxGeo(31.86, roadY0, roadZ - 0.06, xMax, roadY1, roadZ, B.asphalt);
    // Subtle dark asphalt curb gutter strips along edges
    boxGeo(xMin, roadY0 - 0.14, roadZ - 0.04, xMax, roadY0 + 0.06, roadZ + 0.025, B.stoneTrim);
    boxGeo(xMin, roadY1 - 0.06, roadZ - 0.04, -5.55, roadY1 + 0.14, roadZ + 0.025, B.stoneTrim);
    boxGeo(-1.05, roadY1 - 0.06, roadZ - 0.04, xMax, roadY1 + 0.14, roadZ + 0.025, B.stoneTrim);

    // Dashed centerline & crisp white roadside edge stripes across entire 240 m avenue!
    const midY = (roadY0 + roadY1) * 0.5;
    for (let lx = xMin + 6; lx < xMax - 6; lx += 6.2) {
      boxGeo(lx, midY - 0.075, roadZ + 0.002, lx + 3.0, midY + 0.075, roadZ + 0.007, B.lanePaint);
    }
    boxGeo(xMin + 2, roadY0 + 0.22, roadZ + 0.002, xMax - 2, roadY0 + 0.32, roadZ + 0.006, B.lanePaint);
    boxGeo(xMin + 2, roadY1 - 0.32, roadZ + 0.002, xMax - 2, roadY1 - 0.22, roadZ + 0.006, B.lanePaint);

    // Honed sandstone pedestrian footpaths flanking BOTH sides of the avenue
    // South sidewalk (continuous full length)
    boxGeo(xMin, -25.15, g - 0.04, xMax, roadY0 - 0.14, g + 0.04, B.footpath);
    // North sidewalk outside Bungalow Part 2's frontage [-16.62, 31.86]
    boxGeo(xMin, roadY1 + 0.14, g - 0.04, -16.62, -13.74, g + 0.04, B.footpath);
    boxGeo(31.86, roadY1 + 0.14, g - 0.04, xMax, -13.74, g + 0.04, B.footpath);

    // ---- 2. Helper: Build One Cohesive Luxury Exterior-Only Colony Bungalow ----
    const wallTones = ['stuccoIvory', 'stuccoCream', 'stuccoSand', 'stuccoWarm'];
    const buildVilla = (px0, px1, py0, py1, facingSouth, variantIdx) => {
      const pw = px1 - px0;
      const frontY = facingSouth ? py0 : py1;
      const dir = facingSouth ? 1 : -1; // direction from street INTO the plot
      const tone = wallTones[variantIdx % wallTones.length];
      const accentTone = wallTones[(variantIdx + 2) % wallTones.length];

      // Lush manicured plot lawn
      boxGeo(px0 + 0.2, py0 + 0.2, g - 0.04, px1 - 0.2, py1 - 0.2, g + 0.015, B.lawn);

      // Compound boundary wall with honed stone coping + closed bronze vehicle gate + warm gate globe piers!
      const gateW = 4.2;
      const gateX0 = px0 + (variantIdx % 2 === 0 ? 3.2 : pw - 3.2 - gateW);
      const gateX1 = gateX0 + gateW;
      const wy0 = Math.min(frontY, frontY + dir * 0.24);
      const wy1 = Math.max(frontY, frontY + dir * 0.24);

      // Left & right front compound wall segments
      boxGeo(px0, wy0, g, gateX0 - 0.48, wy1, g + 1.48, B[tone]);
      boxGeo(px0 - 0.04, wy0 - 0.04, g + 1.48, gateX0 - 0.44, wy1 + 0.04, g + 1.58, B.stoneTrim);
      boxGeo(gateX1 + 0.48, wy0, g, px1, wy1, g + 1.48, B[tone]);
      boxGeo(gateX1 + 0.44, wy0 - 0.04, g + 1.48, px1 + 0.04, wy1 + 0.04, g + 1.58, B.stoneTrim);

      // Side & rear compound walls
      boxGeo(px0, py0, g, px0 + 0.22, py1, g + 1.52, B[tone]);
      boxGeo(px1 - 0.22, py0, g, px1, py1, g + 1.52, B[tone]);

      // Sculpted limestone gate piers with glowing frosted warm globe lamps
      for (const gx of [gateX0 - 0.26, gateX1 + 0.26]) {
        boxGeo(gx - 0.24, wy0 - 0.10, g, gx + 0.24, wy1 + 0.10, g + 1.92, B.stoneTrim);
        boxGeo(gx - 0.30, wy0 - 0.14, g + 1.92, gx + 0.30, wy1 + 0.14, g + 2.02, B.bronze);
        boxGeo(gx - 0.13, (wy0 + wy1) * 0.5 - 0.13, g + 2.02, gx + 0.13, (wy0 + wy1) * 0.5 + 0.13, g + 2.28, B.warmLamp);
      }

      // Closed architectural dark-bronze & teak-slat compound gate (non-enterable)
      const gMidY = (wy0 + wy1) * 0.5;
      boxGeo(gateX0, gMidY - 0.04, g + 0.06, gateX1, gMidY + 0.04, g + 1.72, B.bronze);
      for (let slat = 0; slat < 6; slat++) {
        const sz = g + 0.24 + slat * 0.24;
        boxGeo(gateX0 + 0.14, gMidY - 0.055, sz, gateX1 - 0.14, gMidY + 0.055, sz + 0.09, B.teak);
      }

      // Paved neighbor driveway apron running from gate to house portico
      const setFront = facingSouth ? 10.5 + (variantIdx % 3) * 1.1 : 11.5 + (variantIdx % 3) * 1.1;
      const houseFrontY = frontY + dir * setFront;
      const dY0 = Math.min(frontY, houseFrontY), dY1 = Math.max(frontY, houseFrontY);
      boxGeo(gateX0 - 0.2, dY0, g - 0.01, gateX1 + 0.2, dY1, g + 0.03, B.drivePaver);

      // ---- Main 2-Storey Luxury Bungalow Massing ----
      const hw = 18.2 + (variantIdx % 3) * 1.2;
      const hd = 15.8 + ((variantIdx + 1) % 3) * 1.1;
      const cx = (px0 + px1) * 0.5;
      const hx0 = cx - hw * 0.5, hx1 = cx + hw * 0.5;
      const hy0 = facingSouth ? houseFrontY : houseFrontY - hd;
      const hy1 = facingSouth ? houseFrontY + hd : houseFrontY;
      const fH = 3.30;

      // Honed stone plinth base
      boxGeo(hx0 - 0.12, hy0 - 0.12, g, hx1 + 0.12, hy1 + 0.12, g + 0.56, B.stoneTrim);

      // Ground floor volume
      boxGeo(hx0, hy0, g + 0.56, hx1, hy1, g + 0.56 + fH, B[tone]);
      // Ground floor cornice fascia band
      boxGeo(hx0 - 0.20, hy0 - 0.20, g + 0.56 + fH, hx1 + 0.20, hy1 + 0.20, g + 0.56 + fH + 0.22, B.stoneTrim);

      // Covered Front Entry Portico / Veranda Pavilion facing the street!
      const pvW = 6.2, pvD = 3.2;
      const pvX0 = variantIdx % 2 === 0 ? hx0 + 1.4 : hx1 - 1.4 - pvW;
      const pvX1 = pvX0 + pvW;
      const pvY0 = facingSouth ? hy0 - pvD : hy1;
      const pvY1 = facingSouth ? hy0 : hy1 + pvD;
      boxGeo(pvX0, pvY0, g, pvX1, pvY1, g + 0.52, B.stoneTrim); // raised veranda deck
      boxGeo(pvX0 - 0.18, pvY0 - 0.18, g + 0.56 + fH - 0.06, pvX1 + 0.18, pvY1 + 0.18, g + 0.56 + fH + 0.22, B.stoneTrim);
      boxGeo(pvX0 - 0.06, pvY0 - 0.06, g + 0.56 + fH - 0.12, pvX1 + 0.06, pvY1 + 0.06, g + 0.56 + fH - 0.06, B.teak); // warm teak soffit!
      const colY = facingSouth ? pvY0 + 0.22 : pvY1 - 0.22;
      for (const cxCol of [pvX0 + 0.24, (pvX0 + pvX1) * 0.5, pvX1 - 0.24]) {
        boxGeo(cxCol - 0.16, colY - 0.16, g + 0.52, cxCol + 0.16, colY + 0.16, g + 0.56 + fH - 0.10, B[tone]);
        boxGeo(cxCol - 0.20, colY - 0.20, g + 0.52, cxCol + 0.20, colY + 0.20, g + 0.72, B.bronze);
      }

      // Stepped First Floor Volume (set back slightly for modern terraced silhouette!)
      const stepBack = 2.4 + (variantIdx % 2) * 0.8;
      const f1y0 = facingSouth ? hy0 + stepBack : hy0;
      const f1y1 = facingSouth ? hy1 : hy1 - stepBack;
      const f1x0 = hx0 + (variantIdx % 2 === 0 ? 0.4 : 1.6);
      const f1x1 = hx1 - (variantIdx % 2 === 0 ? 1.6 : 0.4);
      const f1Base = g + 0.56 + fH + 0.22;
      boxGeo(f1x0, f1y0, f1Base, f1x1, f1y1, f1Base + fH, B[accentTone]);

      // Clean parapet walls + limestone coping + sleek louvered upper terrace pergola!
      const roofZ = f1Base + fH;
      boxGeo(f1x0 - 0.18, f1y0 - 0.18, roofZ, f1x1 + 0.18, f1y1 + 0.18, roofZ + 0.24, B.stoneTrim);
      boxGeo(f1x0, f1y0, roofZ + 0.24, f1x1, f1y0 + 0.24, roofZ + 1.05, B[accentTone]);
      boxGeo(f1x0, f1y1 - 0.24, roofZ + 0.24, f1x1, f1y1, roofZ + 1.05, B[accentTone]);
      boxGeo(f1x0, f1y0, roofZ + 0.24, f1x0 + 0.24, f1y1, roofZ + 1.05, B[accentTone]);
      boxGeo(f1x1 - 0.24, f1y0, roofZ + 0.24, f1x1, f1y1, roofZ + 1.05, B[accentTone]);
      boxGeo(f1x0 - 0.04, f1y0 - 0.04, roofZ + 1.05, f1x1 + 0.04, f1y1 + 0.04, roofZ + 1.15, B.stoneTrim);

      // Front first-floor glass & bronze terrace balustrade over ground-floor roof
      const balY = facingSouth ? hy0 + 0.12 : hy1 - 0.12;
      boxGeo(hx0 + 0.2, balY - 0.03, f1Base, hx1 - 0.2, balY + 0.03, f1Base + 1.02, B.glass);
      boxGeo(hx0 + 0.18, balY - 0.05, f1Base + 1.02, hx1 - 0.18, balY + 0.05, f1Base + 1.08, B.bronze);

      // Modern teak-louvered terrace pergola shade on upper front terrace!
      const pgX0 = pvX0 + 0.4, pgX1 = pvX1 - 0.4;
      const pgY0 = facingSouth ? hy0 + 0.35 : f1y1;
      const pgY1 = facingSouth ? f1y0 : hy1 - 0.35;
      const pgZ = f1Base + 2.65;
      boxGeo(pgX0, pgY0, pgZ, pgX1, pgY1, pgZ + 0.10, B.bronze);
      for (let lx = pgX0 + 0.35; lx < pgX1 - 0.25; lx += 0.48) {
        boxGeo(lx, pgY0 + 0.08, pgZ - 0.04, lx + 0.10, pgY1 - 0.08, pgZ + 0.06, B.teak);
      }
      const postY = facingSouth ? pgY0 + 0.12 : pgY1 - 0.12;
      for (const pxCol of [pgX0 + 0.10, pgX1 - 0.10]) {
        boxGeo(pxCol - 0.07, postY - 0.07, f1Base, pxCol + 0.07, postY + 0.07, pgZ, B.bronze);
      }

      // Royal Modern-Traditional Windows + Sculpted Stone Surrounds & Cornice Hoods facing street!
      const addWindowBay = (wx, faceY, zBase, ww, wh, outDir) => {
        const yIn = faceY;
        const yOut = faceY + outDir * 0.08;
        const y0 = Math.min(yIn, yOut), y1 = Math.max(yIn, yOut);
        // Glass pane
        boxGeo(wx - ww * 0.5, y0, zBase, wx + ww * 0.5, y1, zBase + wh, B.glass);
        // Sculpted stone architrave frame
        const t = 0.09;
        boxGeo(wx - ww * 0.5 - t, y0 - 0.02, zBase - t, wx + ww * 0.5 + t, y1 + 0.02, zBase, B.stoneTrim);
        boxGeo(wx - ww * 0.5 - t, y0 - 0.02, zBase + wh, wx + ww * 0.5 + t, y1 + 0.02, zBase + wh + t, B.stoneTrim);
        boxGeo(wx - ww * 0.5 - t, y0 - 0.02, zBase, wx - ww * 0.5, y1 + 0.02, zBase + wh, B.stoneTrim);
        boxGeo(wx + ww * 0.5, y0 - 0.02, zBase, wx + ww * 0.5 + t, y1 + 0.02, zBase + wh, B.stoneTrim);
        // Crisp bronze mullions
        boxGeo(wx - 0.025, y0 - 0.01, zBase, wx + 0.025, y1 + 0.01, zBase + wh, B.bronze);
        boxGeo(wx - ww * 0.5, y0 - 0.01, zBase + wh * 0.68, wx + ww * 0.5, y1 + 0.01, zBase + wh * 0.68 + 0.04, B.bronze);
        // Projecting architectural cornice hood with warm teak underside
        const h0 = Math.min(faceY, faceY + outDir * 0.52);
        const h1 = Math.max(faceY, faceY + outDir * 0.52);
        boxGeo(wx - ww * 0.5 - 0.24, h0, zBase + wh + 0.08, wx + ww * 0.5 + 0.24, h1, zBase + wh + 0.22, B.stoneTrim);
        boxGeo(wx - ww * 0.5 - 0.18, h0, zBase + wh + 0.04, wx + ww * 0.5 + 0.18, h1, zBase + wh + 0.08, B.teak);
      };

      const outDir = facingSouth ? -1 : 1;
      // Ground-floor windows + warm timber double entry door inside portico
      const doorX = (pvX0 + pvX1) * 0.5;
      const gFaceY = facingSouth ? hy0 : hy1;
      const dy0 = Math.min(gFaceY, gFaceY + outDir * 0.08), dy1 = Math.max(gFaceY, gFaceY + outDir * 0.08);
      boxGeo(doorX - 0.85, dy0, g + 0.56, doorX + 0.85, dy1, g + 0.56 + 2.45, B.teak);
      boxGeo(doorX - 0.94, dy0 - 0.02, g + 0.56, doorX - 0.85, dy1 + 0.02, g + 0.56 + 2.54, B.bronze);
      boxGeo(doorX + 0.85, dy0 - 0.02, g + 0.56, doorX + 0.94, dy1 + 0.02, g + 0.56 + 2.54, B.bronze);
      boxGeo(doorX - 0.94, dy0 - 0.02, g + 0.56 + 2.45, doorX + 0.94, dy1 + 0.02, g + 0.56 + 2.54, B.bronze);

      for (let i = 0; i < 4; i++) {
        const wx = hx0 + 2.2 + i * ((hw - 4.4) / 3);
        if (Math.abs(wx - doorX) < 2.2) continue;
        addWindowBay(wx, gFaceY, g + 0.56 + 0.85, 1.75, 1.80, outDir);
      }
      // First-floor windows & upper terrace French glazing
      const f1FaceY = facingSouth ? f1y0 : f1y1;
      for (let i = 0; i < 3; i++) {
        const wx = f1x0 + 2.4 + i * ((f1x1 - f1x0 - 4.8) / 2);
        addWindowBay(wx, f1FaceY, f1Base + 0.60, 1.95, 2.00, outDir);
      }

      // Warm exterior wall sconces flanking entry portico
      for (const sx of [pvX0 + 0.55, pvX1 - 0.55]) {
        const sy = gFaceY + outDir * 0.09;
        boxGeo(sx - 0.06, sy - 0.05, g + 2.20, sx + 0.06, sy + 0.05, g + 2.52, B.warmLamp);
      }

      // Compound garden trees & flowering shrubs (kept well inside compound so street stays clear!)
      const treeY = frontY + dir * (2.6 + rnd() * 2.2);
      const tX1 = gateX0 > cx ? px0 + 3.4 : px1 - 3.4;
      const tX2 = gateX0 > cx ? px0 + 8.5 : px1 - 8.5;
      trees.push({ species: pickTree(), x: tX1, y: treeY, s: 0.72 + rnd() * 0.25 });
      trees.push({ species: pickTree(), x: tX2, y: treeY + dir * 2.8, s: 0.65 + rnd() * 0.24 });
      for (let sx = px0 + 1.5; sx < px1 - 1.5; sx += 2.6 + rnd() * 1.4) {
        if (sx > gateX0 - 0.8 && sx < gateX1 + 0.8) continue;
        trees.push({ species: rnd() < 0.65 ? 'shrub_round' : 'shrub_flowering', x: sx, y: frontY + dir * 1.1, s: 0.58 + rnd() * 0.24 });
      }
    };

    // ---- 3. Place 6 Flanking Neighbor Villas on Bungalow Part 2's Side (3 West + 3 East) ----
    // 3 West Neighbors (plot width 30.48 m each matching Bungalow Part 2!)
    buildVilla(-38.10, -7.62, -13.72, 25.90, true, 0);
    buildVilla(-68.58, -38.10, -13.72, 25.90, true, 1);
    buildVilla(-99.06, -68.58, -13.72, 25.90, true, 2);
    // 3 East Neighbors
    buildVilla(22.86, 53.34, -13.72, 25.90, true, 3);
    buildVilla(53.34, 83.82, -13.72, 25.90, true, 4);
    buildVilla(83.82, 114.30, -13.72, 25.90, true, 5);

    // ---- 4. Place 6 Matching Luxury Villas Across the Street (South Side, Facing North!) ----
    const oppPlots = [
      [-98, -66], [-66, -34], [-34, -2], [-2, 30], [30, 62], [62, 94], [94, 124],
    ];
    oppPlots.forEach(([x0, x1], idx) => {
      buildVilla(x0, x1, -60.0, -25.15, false, idx + 2);
    });

    // ---- 5. Twin Private Colony Gated Entry Archways at West & East Ends of Avenue ----
    for (const ax of [-104, 120]) {
      // Sculpted limestone gatehouse piers flanking both sides of the asphalt road
      for (const py of [roadY0 - 0.85, roadY1 + 0.85]) {
        boxGeo(ax - 0.65, py - 0.65, g, ax + 0.65, py + 0.65, g + 4.80, B.stoneTrim);
        boxGeo(ax - 0.78, py - 0.78, g + 4.80, ax + 0.78, py + 0.78, g + 5.02, B.bronze);
        boxGeo(ax - 0.22, py - 0.22, g + 5.02, ax + 0.22, py + 0.22, g + 5.45, B.warmLamp);
      }
      // Overhead cantilevered modern bronze & teak archway canopy spanning the private avenue!
      boxGeo(ax - 0.80, roadY0 - 1.35, g + 4.75, ax + 0.80, roadY1 + 1.35, g + 5.10, B.bronze);
      boxGeo(ax - 0.62, roadY0 - 1.10, g + 4.66, ax + 0.62, roadY1 + 1.10, g + 4.76, B.teak);
    }

    // ---- 6. Avenue Streetlamps & Trees (Keeping Bungalow Part 2 Hero Camera Sightline 100% Clear!) ----
    const clearHeroX0 = -15.5, clearHeroX1 = 30.5;
    for (let lx = -96; lx <= 112; lx += 22) {
      // North-side streetlamp (skip directly in front of Bungalow Part 2's hero sightline)
      if (lx < clearHeroX0 || lx > clearHeroX1) {
        const ny = roadY1 + 0.55;
        boxGeo(lx - 0.08, ny - 0.08, g, lx + 0.08, ny + 0.08, g + 4.85, B.bronze);
        boxGeo(lx - 0.06, ny - 1.05, g + 4.72, lx + 0.06, ny + 0.06, g + 4.84, B.bronze);
        boxGeo(lx - 0.16, ny - 1.20, g + 4.56, lx + 0.16, ny - 0.82, g + 4.74, B.warmLamp);
      }
      // South-side streetlamp (offset 11 m for balanced avenue rhythm!)
      const slx = lx + 11;
      if (slx < clearHeroX0 - 4 || slx > clearHeroX1 + 4) {
        const sy = roadY0 - 0.55;
        boxGeo(slx - 0.08, sy - 0.08, g, slx + 0.08, sy + 0.08, g + 4.85, B.bronze);
        boxGeo(slx - 0.06, sy - 0.06, g + 4.72, slx + 0.06, sy + 1.05, g + 4.84, B.bronze);
        boxGeo(slx - 0.16, sy + 0.82, g + 4.56, slx + 0.16, sy + 1.20, g + 4.74, B.warmLamp);
      }
    }

    // Avenue shade trees lining the sidewalks outside Bungalow Part 2's front hero view
    for (let tx = -98; tx <= 114; tx += 15.5) {
      if (tx < clearHeroX0 || tx > clearHeroX1) {
        trees.push({ species: pickTree(), x: tx, y: roadY1 + 1.45, s: 0.72 + rnd() * 0.22 });
      }
      if (tx + 7 < clearHeroX0 - 6 || tx + 7 > clearHeroX1 + 6) {
        trees.push({ species: pickTree(), x: tx + 7, y: roadY0 - 1.35, s: 0.74 + rnd() * 0.22 });
      }
    }

    // Distant lush green tree horizon ring so the colony feels nestled in mature parkland
    for (let i = 0; i < 65; i++) {
      const a = (i / 65) * Math.PI * 2;
      const r = 128 + rnd() * 65;
      trees.push({ species: rnd() < 0.55 ? 'neem' : 'tree_shade', x: 8 + Math.cos(a) * r, y: -15 + Math.sin(a) * r, s: 1.05 + rnd() * 0.55 });
    }

    // ---- 7. Materials & Batched Meshes ----
    const mats = this.viewer.materials;
    const trackMat = (m) => { this.materials.push(m); return m; };
    const matMap = {
      stuccoIvory: trackMat(new THREE.MeshStandardMaterial({ color: '#f2eee6', roughness: 0.86 })),
      stuccoCream: trackMat(new THREE.MeshStandardMaterial({ color: '#eae2d4', roughness: 0.86 })),
      stuccoSand: trackMat(new THREE.MeshStandardMaterial({ color: '#e4d8c5', roughness: 0.88 })),
      stuccoWarm: trackMat(new THREE.MeshStandardMaterial({ color: '#ece7de', roughness: 0.86 })),
      stoneTrim: trackMat(new THREE.MeshStandardMaterial({ color: '#d5cbb9', roughness: 0.78 })),
      bronze: trackMat(new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.42, metalness: 0.48 })),
      teak: trackMat(new THREE.MeshStandardMaterial({ color: '#8f5d38', roughness: 0.58 })),
      glass: trackMat(new THREE.MeshPhysicalMaterial({ color: '#788e9c', roughness: 0.05, metalness: 0.82, envMapIntensity: 2.0 })),
      asphalt: mats?.get('asphalt') || trackMat(new THREE.MeshStandardMaterial({ color: '#393d40', roughness: 0.92 })),
      footpath: trackMat(new THREE.MeshStandardMaterial({ color: '#cbc3b4', roughness: 0.84 })),
      drivePaver: trackMat(new THREE.MeshStandardMaterial({ color: '#b8967c', roughness: 0.84 })),
      lanePaint: trackMat(new THREE.MeshStandardMaterial({ color: '#ebe9e1', roughness: 0.72 })),
      lawn: trackMat(new THREE.MeshStandardMaterial({ color: '#587439', roughness: 0.94 })),
      warmLamp: trackMat(new THREE.MeshStandardMaterial({
        color: '#fff5df', emissive: new THREE.Color('#ffd38a'), emissiveIntensity: 1.4, roughness: 0.25,
      })),
    };
    this.lampMat = matMap.warmLamp;

    for (const [key, out] of Object.entries(B)) {
      if (!out.pos.length) continue;
      const geo = makeBucketGeo(out);
      this.geometries.push(geo);
      const mesh = new THREE.Mesh(geo, matMap[key]);
      mesh.castShadow = key !== 'glass' && key !== 'asphalt' && key !== 'lanePaint' && key !== 'lawn';
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.meshes.push(mesh);
    }

    // Instanced colony trees & shrubs using viewer's high-detail botanical builders
    const veg = this.viewer.vegetation;
    if (veg && veg.materials) {
      const bySpecies = new Map();
      for (const t of trees) {
        if (!bySpecies.has(t.species)) bySpecies.set(t.species, []);
        bySpecies.get(t.species).push(t);
      }
      for (const [species, list] of bySpecies) {
        const spec = buildSpecies(species, 909 + species.length, {});
        for (const [part, geo] of Object.entries(spec.parts)) {
          if (!geo || part === 'flowers') continue;
          const inst = new THREE.InstancedMesh(geo, veg.partMaterial(part, spec), list.length);
          const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
          list.forEach((t, i) => {
            q.setFromAxisAngle(up, rnd() * Math.PI * 2);
            m.compose(s2t(t.x, t.y, g), q, new THREE.Vector3(t.s, t.s, t.s));
            inst.setMatrixAt(i, m);
          });
          inst.instanceMatrix.needsUpdate = true;
          inst.castShadow = true;
          inst.receiveShadow = true;
          inst.computeBoundingSphere();
          this.group.add(inst);
          this.meshes.push(inst);
          this.geometries.push(geo);
        }
      }
    }
  }

  updateLighting() {
    const dark = this.viewer.gradeName === 'dusk' || this.viewer.gradeName === 'night' || this.viewer.gradeName === 'golden';
    if (this.lampMat) this.lampMat.emissiveIntensity = dark ? 4.2 : 1.1;
  }

  dispose() {
    this.viewer.root.remove(this.group);
    this._walkGeo?.dispose();
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    if (this.viewer.context) this.viewer.context.visible = this._prevContextVisible;
  }
}
