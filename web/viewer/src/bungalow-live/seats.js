// Sit-Anywhere manager for Bungalow Part 2 live mode:
//   - Automatically indexes every sittable piece of furniture in Bungalow Part 2:
//     Veranda jhoola/swing, rear swing, west garden swing, lounge chairs, sofas, armchairs,
//     diwan, charpai, alcove bench, dining chairs, terrace pergola seating, all 4 bedroom beds,
//     and front-lawn garden chairs.
//   - Computes exact Three.js world sit position, cushion height, outward-facing yaw, and
//     posture style ('chair' | 'sofa' | 'bed' | 'swing' | 'lawn').
//   - Supports sitting ANYWHERE else (lush front lawn, terrace, veranda, rug) via relaxed 'lawn' sit!
import * as THREE from 'three';

const SIT_KEYWORDS = [
  ['jhoola', 'swing', 'Swing', 0.62],
  ['sofa', 'sofa', 'Sofa', 0.44],
  ['diwan', 'sofa', 'Diwan', 0.44],
  ['charpai', 'bed', 'Charpai', 0.45],
  ['bed', 'bed', 'Bed', 0.52],
  ['pergola-seating', 'sofa', 'Terrace Lounge', 0.44],
  ['armchair', 'chair', 'Armchair', 0.46],
  ['lounge-chair', 'chair', 'Lounge Chair', 0.45],
  ['bench', 'chair', 'Bench', 0.45],
  ['sit-out', 'chair', 'Sit-Out Chair', 0.45],
  ['dining-set', 'chair', 'Dining Chair', 0.46],
];

const EXCLUDE_KINDS = new Set(['bedside-left', 'bedside-right', 'bedside', 'tv-cabinet', 'side-table', 'coffee-table', 'centre-table']);

function polyCentroid(pts) {
  let sx = 0, sy = 0;
  for (const p of pts) { sx += p[0]; sy += p[1]; }
  return [sx / pts.length, sy / pts.length];
}

function classifySeat(f) {
  const k = (f.kind || '').toLowerCase();
  if (EXCLUDE_KINDS.has(k) || k.includes('bedside')) return null;
  for (const [needle, style, label, seatH] of SIT_KEYWORDS) {
    if (k.includes(needle)) return { style, label, seatH };
  }
  return null;
}

// Height band (above the seat's floor level) in which a downward ray hit counts as the surface
// someone sits on; anything higher is a backrest, armrest or bolster.
const SEAT_TOP_MIN = 0.18;
const SEAT_TOP_MAX = 0.80;
const _seatRay = new THREE.Raycaster();
const _down = new THREE.Vector3(0, -1, 0);

export class SeatManager {
  constructor(viewer) {
    this.viewer = viewer;
    this.seats = [];
    this._indexSceneSeats(viewer.data);
  }

  _indexSceneSeats(data) {
    const H = data.floor_height || 3.2;
    const roomsById = new Map();
    for (const r of (data.rooms || [])) {
      if (r.polygon?.length) roomsById.set(r.id, { ...r, center: polyCentroid(r.polygon) });
    }

    for (const f of (data.furniture || [])) {
      const info = classifySeat(f);
      if (!info || !f.footprint || f.footprint.length < 3) continue;
      const fp = f.footprint;
      const [cx, cy] = polyCentroid(fp);
      const floor = f.floor ?? 0;
      const floorY = floor * H;

      // Measure primary footprint edge directions (edge0 and edge1)
      const e0x = fp[1][0] - fp[0][0], e0y = fp[1][1] - fp[0][1];
      const l0 = Math.hypot(e0x, e0y) || 1;
      const e1x = fp[2][0] - fp[1][0], e1y = fp[2][1] - fp[1][1];
      const l1 = Math.hypot(e1x, e1y) || 1;

      // Short axis normal points perpendicular to the long backrest edge
      const shortX = l0 >= l1 ? e1x / l1 : e0x / l0;
      const shortY = l0 >= l1 ? e1y / l1 : e0y / l0;
      const shortLen = Math.min(l0, l1);

      // Point outward toward the room's open center so Nathan never faces a wall!
      const room = roomsById.get(f.room_id);
      let dirX = shortX, dirY = shortY;
      if (room) {
        const toRoomX = room.center[0] - cx;
        const toRoomY = room.center[1] - cy;
        if (dirX * toRoomX + dirY * toRoomY < 0) {
          dirX = -dirX;
          dirY = -dirY;
        }
      }
      // Special facing & snug cushion alignment for front veranda jhoola
      if (f.id === 'g-verandah/jhoola') {
        dirX = -0.35; dirY = -0.94;
      }

      // Compute exact seat point in Scene Z-up -> Three.js Y-up
      let sx = cx, sy = cy;
      if (f.id === 'g-verandah/jhoola') {
        sx = cx + 0.04;
        sy = cy + 0.06;
      } else if (info.style === 'bed') {
        // Sit comfortably on the accessible side edge of the mattress!
        sx = cx + dirX * (shortLen * 0.34);
        sy = cy + dirY * (shortLen * 0.34);
      } else if (f.kind === 'dining-set') {
        // Sit on the front-facing dining chair beside the table
        sx = cx + dirX * (shortLen * 0.42);
        sy = cy + dirY * (shortLen * 0.42);
      } else {
        sx = cx + dirX * (shortLen * 0.08);
        sy = cy + dirY * (shortLen * 0.08);
      }

      // Convert Scene (dirX, dirY) to Three.js forward (-sin(yaw), -cos(yaw)) = (dirX, -dirY)
      const yaw = Math.atan2(-dirX, dirY);
      const roomLabel = room?.name ? `${room.name} ` : '';
      this.seats.push({
        id: f.id,
        label: f.id === 'g-verandah/jhoola' ? 'Veranda Swing' : `${roomLabel}${info.label}`.trim(),
        style: info.style,
        floor,
        position: new THREE.Vector3(sx, floorY, -sy),
        yaw,
        seatH: info.seatH,
      });
    }

    // Add outdoor Bungalow Part 2 garden seats: Front Lawn Chairs & West Garden Swing!
    this.seats.push({
      id: 'outdoor/lawn-chairs',
      label: 'Front Lawn Chair',
      style: 'chair',
      floor: 0,
      position: new THREE.Vector3(16.05, -0.588, 6.42),
      yaw: 0.72,
      seatH: 0.45,
    });
    this.seats.push({
      id: 'outdoor/west-swing',
      label: 'Garden Swing',
      style: 'swing',
      floor: 0,
      position: new THREE.Vector3(-2.87, -0.588, -13.91),
      yaw: -Math.PI * 0.5,
      seatH: 0.50,
    });
  }

  // Exact top of the seat surface above seat.position.y, found by raycasting straight down onto
  // the furniture under the pelvis and under both thighs. Falls back to the catalogue height
  // (seat.seatH) when the scene meshes are unavailable. The avatar rests its thighs on this.
  measureSeatTop(seat) {
    if (seat.style === 'lawn') return 0;
    if (seat.seatTop !== undefined) return seat.seatTop;
    let top = null;
    const meshes = (this.viewer.meshes || []).filter((m) => m.visible !== false && m.geometry);
    if (meshes.length) {
      const fx = -Math.sin(seat.yaw), fz = -Math.cos(seat.yaw);
      const rx = Math.cos(seat.yaw), rz = -Math.sin(seat.yaw);
      for (const [f, r] of [[0, 0], [0, 0.11], [0, -0.11], [0.16, 0.11], [0.16, -0.11], [0.30, 0.11], [0.30, -0.11]]) {
        _seatRay.set(
          new THREE.Vector3(seat.position.x + fx * f + rx * r, seat.position.y + SEAT_TOP_MAX, seat.position.z + fz * f + rz * r),
          _down,
        );
        _seatRay.far = SEAT_TOP_MAX - SEAT_TOP_MIN;
        const hit = _seatRay.intersectObjects(meshes, false)[0];
        if (!hit) continue;
        const h = hit.point.y - seat.position.y;
        if (h > SEAT_TOP_MIN + 1e-3 && (top === null || h > top)) top = h;
      }
    }
    seat.seatTop = top ?? seat.seatH;
    seat.seatTopMeasured = top !== null;
    return seat.seatTop;
  }

  // Find closest sittable furniture within maxDist on the same vertical level
  findNearest(worldPos, maxDist = 1.95) {
    let best = null;
    let bestD = maxDist;
    for (const s of this.seats) {
      if (Math.abs(s.position.y - worldPos.y) > 1.35) continue;
      const d = Math.hypot(s.position.x - worldPos.x, s.position.z - worldPos.z);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  // Build an on-the-spot relaxed Sit-on-Lawn / Floor target anywhere Nathan stands!
  makeGroundSeat(worldPos, yaw) {
    const sx = worldPos.x, sy = -worldPos.z;
    const onLawn = (sx >= 4.2 && sx <= 21.6 && sy >= -11.4 && sy <= -3.0) || (sx >= -7.4 && sx <= -0.5 && sy >= 5.0 && sy <= 24.5);
    return {
      id: 'dynamic/ground',
      label: onLawn ? 'Front Lawn' : 'Floor',
      style: 'lawn',
      floor: worldPos.y > 2.0 ? 1 : 0,
      position: worldPos.clone(),
      yaw,
      seatH: 0,
      seatTop: 0,
    };
  }
}
