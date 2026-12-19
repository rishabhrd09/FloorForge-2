#!/usr/bin/env node
/**
 * Bungalow Lake City (Villa Aurelia) — 4K UHD Golden Hour House & Lake-View Tour Reels Studio
 * Mirrors the exact garden-rich, bed-free Bungalow Part 2 pattern inside Bungalow Lake City,
 * showcasing the complete house, all lawns & gardens, AND sweeping Lake City views from both
 * the Lower Front Garden and the Upper Terrace Louvered Pavilion!
 *
 * Renders 2 viral 9:16 vertical 4K UHD (2160x3840 @ 30 fps) Golden Hour reels:
 *   1. 4k-lakecity-bungalow-30s-golden-tour   (30.0s, 9 fast architectural & garden scenes)
 *   2. 4k-lakecity-bungalow-58s-complete-tour (58.0s, 13-chapter complete house + Lake City view tour)
 *
 * Usage:
 *   node scripts/render_lake_city_bungalow_4k_reels.mjs --list
 *   node scripts/render_lake_city_bungalow_4k_reels.mjs --keyframes-only
 *   node scripts/render_lake_city_bungalow_4k_reels.mjs --reel all --fps 30
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { dirname, extname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SAMPLE_DIR = resolve(ROOT, 'examples/gallery/bungalow-lake-city');
const SCENE_PATH = resolve(SAMPLE_DIR, 'scene.json');
const VIEWER_PATH = resolve(ROOT, 'web/viewer.js');
const AUDIO_DIR = resolve(SAMPLE_DIR, 'assets/audio');

const WIDTH = 2160;
const HEIGHT = 3840;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.bin': 'application/octet-stream',
  '.exr': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ogg': 'audio/ogg',
};

// =========================================================================
// 4K GOLDEN HOUR LAKE-CITY BUNGALOW REELS (Scene Z-up -> Three.js (x, z, -y))
// =========================================================================
const REELS = [
  {
    id: '4k-lakecity-bungalow-30s-golden-tour',
    title: '30s 4K Golden Hour Villa Aurelia in Lake City (Gardens, Lake Views from Lower Garden & Terrace, Bed-Free Luxury Interiors)',
    openingTitle: 'Villa Aurelia',
    closingTitle: 'Villa Aurelia',
    fastTransitions: true,
    shots: [
      {
        // 1 (3.6s): Golden Hour Lakeside Approach — glowing Villa Aurelia, bougainvillea pergola, red promenade & snow peaks behind!
        id: '01-lakeside-bungalow-hero',
        dur: 3.6,
        grade: 'golden',
        clock: 15.38,
        exterior: true,
        label: '',
        keyframeFracs: [0.22],
        wps: [
          { f: 0.00, pos: [-9.8, -21.0, 4.40], look: [ 7.5,  3.8, 2.75], fov: 63 },
          { f: 0.50, pos: [-5.2, -17.8, 3.25], look: [ 7.2,  3.2, 2.55], fov: 62 },
          { f: 1.00, pos: [-0.8, -14.8, 2.40], look: [ 6.5,  2.6, 2.35], fov: 62 },
        ],
      },
      {
        // 2 (3.4s): Lower Front Lawn -> Sweeping Lake City View right from the lush green front garden onto Lago Sereno, Bridge & Raj Niwas!
        id: '02-lower-garden-city-view',
        dur: 3.4,
        grade: 'golden',
        clock: 15.42,
        exterior: true,
        label: 'Lower Garden',
        keyframeFracs: [0.18, 0.78],
        wps: [
          { f: 0.00, pos: [10.4,  -5.4, 1.72], look: [ -6.0, -34.0, 2.30], fov: 64 },
          { f: 0.48, pos: [ 9.8,  -8.0, 1.78], look: [-22.0, -68.0, 3.10], fov: 62 },
          { f: 1.00, pos: [ 9.2, -10.3, 1.84], look: [-38.0, -96.0, 4.10], fov: 60 },
        ],
      },
      {
        // 3 (3.4s): Side Garden Right Beside the Kitchen (West Lawn) — mango tree, wooden swing (clear right glide!), kitchen windows, bougainvillea & veg garden!
        id: '03-kitchen-side-garden',
        dur: 3.4,
        grade: 'golden',
        clock: 15.40,
        exterior: true,
        label: 'Side Garden',
        keyframeFracs: [0.25, 0.78],
        wps: [
          { f: 0.00, pos: [-2.75,  3.2, 1.48], look: [-2.6, 15.5, 1.45], fov: 68 },
          { f: 0.50, pos: [-1.45,  9.8, 1.40], look: [-2.5, 20.5, 1.35], fov: 68 },
          { f: 1.00, pos: [-1.55, 16.0, 1.35], look: [-1.0, 23.2, 1.25], fov: 68 },
        ],
      },
      {
        // 4 (3.2s): Back Garden & Rear Veranda — rear hanging jhoola swing, sacred Tulsi Vrindavan, Areca palms & alpine forest backdrop!
        id: '04-back-garden-veranda',
        dur: 3.2,
        grade: 'golden',
        clock: 15.42,
        exterior: true,
        label: 'Back Garden',
        keyframeFracs: [0.22, 0.80],
        wps: [
          { f: 0.00, pos: [ 2.8, 23.1, 1.68], look: [ 9.4, 18.2, 1.50], fov: 67 },
          { f: 0.50, pos: [ 6.8, 23.2, 1.68], look: [ 8.6, 18.0, 1.48], fov: 67 },
          { f: 1.00, pos: [10.6, 22.9, 1.68], look: [ 7.2, 17.8, 1.50], fov: 67 },
        ],
      },
      {
        // 5 (3.2s): Open Front-Entry L-Veranda — glowing steps, slatted teak soffit, hanging brass-chain teak jhoola swing & double teak entry!
        id: '05-front-veranda-jhoola',
        dur: 3.2,
        grade: 'golden',
        clock: 15.42,
        exterior: true,
        label: 'Front Veranda',
        keyframeFracs: [0.40],
        wps: [
          { f: 0.00, pos: [ 2.45, -7.20, 1.72], look: [ 2.75,  1.60, 1.60], fov: 68 },
          { f: 0.52, pos: [ 2.58, -3.20, 1.62], look: [ 3.25,  1.20, 1.52], fov: 72 },
          { f: 1.00, pos: [ 2.65,  0.20, 1.58], look: [ 4.30,  1.65, 1.48], fov: 76 },
        ],
      },
      {
        // 6 (2.8s): Sunlit Drawing Hall — glowing brass chandelier, warm teak lounge suite & arched hall
        id: '06-drawing-hall',
        dur: 2.8,
        grade: 'golden',
        clock: 15.44,
        exterior: false,
        label: 'Drawing Hall',
        keyframeFracs: [0.45],
        wps: [
          { f: 0.00, pos: [ 5.65,  1.65, 1.58], look: [10.40,  4.80, 1.38], fov: 80 },
          { f: 0.50, pos: [ 7.10,  2.15, 1.58], look: [10.80,  5.10, 1.38], fov: 80 },
          { f: 1.00, pos: [ 8.65,  2.85, 1.58], look: [11.60,  4.90, 1.40], fov: 80 },
        ],
      },
      {
        // 7 (2.8s): Sunlit Modular Kitchen — teak upper/lower cabinetry, illuminated backsplash, cooktop, sink & side-garden window!
        id: '07-modular-kitchen',
        dur: 2.8,
        grade: 'golden',
        clock: 15.44,
        exterior: false,
        label: 'Modular Kitchen',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [ 5.55, 11.45, 1.56], look: [ 2.35,  8.65, 1.34], fov: 80 },
          { f: 0.50, pos: [ 4.35, 11.40, 1.56], look: [ 2.05,  8.55, 1.34], fov: 80 },
          { f: 1.00, pos: [ 3.45, 11.35, 1.56], look: [ 1.95,  8.85, 1.34], fov: 80 },
        ],
      },
      {
        // 8 (3.0s — ONE BEDROOM ONLY, ZERO BED!): Elegant Master Suite Wardrobe, Arched Brass Vanity & Open Sunlit Dining Doorway!
        id: '08-master-wardrobe-vanity',
        dur: 3.0,
        grade: 'golden',
        clock: 15.45,
        exterior: false,
        label: 'Master Suite',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [17.10,  9.20, 1.56], look: [12.95, 10.65, 1.38], fov: 78 },
          { f: 0.50, pos: [16.55,  9.85, 1.56], look: [12.95, 10.25, 1.36], fov: 78 },
          { f: 1.00, pos: [15.95, 10.45, 1.56], look: [12.95,  9.85, 1.36], fov: 78 },
        ],
      },
      {
        // 9 (4.6s — GRAND FINALE!): Center-of-Pavilion Glide (x=2.75, >2m clear of both pergola column rows x=0.53 & x=4.82!) -> Parapet Reveal of ENTIRE Golden Lake City, Lago Sereno, Bridges, Raj Niwas & Snow Alps!
        id: '09-terrace-lake-city-view',
        dur: 4.6,
        grade: 'golden',
        clock: 15.52,
        exterior: true,
        label: 'Terrace City View',
        keyframeFracs: [0.18, 0.58, 0.92],
        wps: [
          { f: 0.00, pos: [ 2.75,  4.80, 5.18], look: [ -4.00, -24.00, 4.40], fov: 69 },
          { f: 0.42, pos: [ 2.78,  2.20, 5.22], look: [-18.00, -64.00, 4.10], fov: 65 },
          { f: 0.78, pos: [ 2.85,  0.75, 5.28], look: [-34.00, -92.00, 4.30], fov: 62 },
          { f: 1.00, pos: [ 2.95,  0.42, 5.36], look: [-44.00, -104.0, 4.60], fov: 60 },
        ],
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 30.0, gain: 0.28, fadeIn: 0.6, fadeOut: 1.2, loop: true },
      { file: 'shore_lap.ogg',   start: 0.0,  end: 13.6, gain: 0.24, fadeIn: 0.6, fadeOut: 0.8, loop: true },
      { file: 'shore_lap.ogg',   start: 25.4, end: 30.0, gain: 0.26, fadeIn: 0.5, fadeOut: 1.0, loop: true },
      { file: 'valley_bell.ogg', start: 0.4,  end: 3.8,  gain: 0.34, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 25.4, end: 29.4, gain: 0.38, fadeIn: 0.05, fadeOut: 1.0, loop: false },
    ],
  },

  {
    id: '4k-lakecity-bungalow-58s-complete-tour',
    title: '58s 4K Complete Golden Hour Villa Aurelia Tour in Lake City (All Lawns, Gardens, Bed-Free Interiors & Lake City Views from Lower Garden & Terrace)',
    openingTitle: 'Villa Aurelia',
    closingTitle: 'Villa Aurelia',
    fastTransitions: false,
    shots: [
      {
        // 1 (4.6s): Golden Hour Lakeside Approach across Red Promenade & Blooming Bougainvillea Pergola toward Villa Aurelia!
        id: '01-lakeside-arrival',
        dur: 4.6,
        grade: 'golden',
        clock: 15.36,
        exterior: true,
        label: '',
        keyframeFracs: [0.22, 0.80],
        wps: [
          { f: 0.00, pos: [-10.5, -21.8, 4.50], look: [ 7.5,  3.8, 2.75], fov: 63 },
          { f: 0.50, pos: [ -5.6, -18.2, 3.20], look: [ 7.2,  3.2, 2.55], fov: 62 },
          { f: 1.00, pos: [ -0.4, -14.8, 2.25], look: [ 6.4,  2.5, 2.35], fov: 62 },
        ],
      },
      {
        // 2 (5.0s): Lower Front Lawn & Rose Garden -> Sweeping Panoramic Lake City View over Lago Sereno, Arched Bridge & Raj Niwas right from the lawn!
        id: '02-lower-garden-lake-view',
        dur: 5.0,
        grade: 'golden',
        clock: 15.40,
        exterior: true,
        label: 'Lower Garden',
        keyframeFracs: [0.20, 0.55, 0.88],
        wps: [
          { f: 0.00, pos: [10.6,  -5.0, 1.72], look: [ -4.0, -28.0, 2.20], fov: 65 },
          { f: 0.38, pos: [10.1,  -7.2, 1.76], look: [-18.0, -60.0, 2.95], fov: 63 },
          { f: 0.72, pos: [ 9.6,  -9.1, 1.80], look: [-30.0, -82.0, 3.60], fov: 61 },
          { f: 1.00, pos: [ 9.1, -10.5, 1.86], look: [-42.0, -98.0, 4.20], fov: 60 },
        ],
      },
      {
        // 3 (4.8s): Complete Walk Along the Side Garden Beside the Kitchen (West Lawn) — mango tree, wooden swing, kitchen windows, bougainvillea & organic vegetable garden!
        id: '03-kitchen-side-garden-walk',
        dur: 4.8,
        grade: 'golden',
        clock: 15.40,
        exterior: true,
        label: 'Side Garden',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [-2.80,  2.6, 1.52], look: [-2.7, 14.5, 1.48], fov: 68 },
          { f: 0.48, pos: [-1.45,  9.8, 1.40], look: [-2.5, 20.5, 1.35], fov: 68 },
          { f: 1.00, pos: [-1.55, 16.5, 1.34], look: [-0.8, 23.5, 1.22], fov: 68 },
        ],
      },
      {
        // 4 (4.8s): Complete Back Garden & Rear Veranda Sweep — Rear Jhoola Swing, Tulsi Vrindavan, Areca palms, back lawn & sunlit rear veranda!
        id: '04-back-garden-complete',
        dur: 4.8,
        grade: 'golden',
        clock: 15.42,
        exterior: true,
        label: 'Back Garden',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [ 2.8, 23.1, 1.68], look: [ 9.4, 18.2, 1.50], fov: 67 },
          { f: 0.50, pos: [ 6.8, 23.2, 1.68], look: [ 8.6, 18.0, 1.48], fov: 67 },
          { f: 1.00, pos: [10.6, 22.9, 1.68], look: [ 7.2, 17.8, 1.50], fov: 67 },
        ],
      },
      {
        // 5 (4.6s): Open Front-Entry L-Veranda — glowing porch steps, slatted teak soffit, hanging teak jhoola swing & opening double teak door!
        id: '05-open-front-veranda',
        dur: 4.6,
        grade: 'golden',
        clock: 15.42,
        exterior: true,
        label: 'Front Veranda',
        keyframeFracs: [0.35],
        wps: [
          { f: 0.00, pos: [ 2.45, -6.80, 1.70], look: [ 2.75,  1.40, 1.58], fov: 68 },
          { f: 0.48, pos: [ 2.62, -1.60, 1.58], look: [ 3.65,  0.40, 1.44], fov: 74 },
          { f: 1.00, pos: [ 3.05,  2.25, 1.56], look: [ 7.60,  2.33, 1.50], fov: 78 },
        ],
      },
      {
        // 6 (4.2s): Sunlit Drawing Hall, Home Office & Puja Archway
        id: '06-drawing-hall-office',
        dur: 4.2,
        grade: 'golden',
        clock: 15.44,
        exterior: false,
        label: 'Drawing Hall',
        keyframeFracs: [0.40],
        wps: [
          { f: 0.00, pos: [ 5.50,  1.85, 1.58], look: [10.40,  4.80, 1.36], fov: 80 },
          { f: 0.50, pos: [ 8.30,  2.55, 1.58], look: [11.40,  4.90, 1.40], fov: 80 },
          { f: 1.00, pos: [10.85,  4.65, 1.56], look: [ 6.50,  5.70, 1.46], fov: 80 },
        ],
      },
      {
        // 7 (4.0s): Central Family Dining Hall — 8-Seater Teak Dining Table, Carved Crockery Cabinet & Golden Sunlit Window!
        id: '07-dining-hall-rear-garden',
        dur: 4.0,
        grade: 'golden',
        clock: 15.44,
        exterior: false,
        label: 'Dining Hall',
        keyframeFracs: [0.55],
        wps: [
          { f: 0.00, pos: [12.15, 10.15, 1.58], look: [ 7.60, 12.60, 1.16], fov: 80 },
          { f: 0.52, pos: [11.20, 10.45, 1.56], look: [ 7.10, 13.10, 1.18], fov: 80 },
          { f: 1.00, pos: [ 9.85, 10.85, 1.56], look: [ 6.60, 13.70, 1.24], fov: 80 },
        ],
      },
      {
        // 8 (3.8s): Sunlit Modular Kitchen
        id: '08-sunlit-kitchen',
        dur: 3.8,
        grade: 'golden',
        clock: 15.44,
        exterior: false,
        label: 'Modular Kitchen',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [ 5.55, 11.45, 1.56], look: [ 2.35,  8.65, 1.34], fov: 80 },
          { f: 0.50, pos: [ 4.20, 11.35, 1.56], look: [ 2.00,  8.55, 1.34], fov: 80 },
          { f: 1.00, pos: [ 3.35, 11.30, 1.56], look: [ 1.90,  9.10, 1.34], fov: 80 },
        ],
      },
      {
        // 9 (4.0s — ONE BEDROOM ONLY, ZERO BED!): Master Suite Fluted-Teak Shaker Wardrobe, Arched Brass Vanity & Open Sunlit Dining Doorway!
        id: '09-master-wardrobe-vanity',
        dur: 4.0,
        grade: 'golden',
        clock: 15.45,
        exterior: false,
        label: 'Master Suite',
        keyframeFracs: [0.45],
        wps: [
          { f: 0.00, pos: [17.15,  9.15, 1.56], look: [12.95, 10.70, 1.38], fov: 78 },
          { f: 0.50, pos: [16.55,  9.85, 1.56], look: [12.95, 10.25, 1.36], fov: 78 },
          { f: 1.00, pos: [15.90, 10.50, 1.56], look: [12.95,  9.80, 1.36], fov: 78 },
        ],
      },
      {
        // 10 (4.2s): Climbing the Jodhpuri Sandstone Staircase (Flight 1 Treads & Handrail -> Mid-Landing -> Flight 2)
        id: '10-jodhpuri-sandstone-stairs',
        dur: 4.2,
        grade: 'golden',
        clock: 15.46,
        exterior: false,
        label: 'Sandstone Stairs',
        keyframeFracs: [0.35],
        wps: [
          { f: 0.00, pos: [10.65,  7.72, 1.70], look: [ 6.20,  7.85, 1.45], fov: 80 },
          { f: 0.34, pos: [ 8.35,  7.72, 2.28], look: [ 5.85,  8.10, 2.20], fov: 80 },
          { f: 0.64, pos: [ 6.15,  8.45, 3.45], look: [ 8.80,  9.02, 3.60], fov: 80 },
          { f: 1.00, pos: [ 9.20,  9.01, 5.12], look: [11.10, 10.20, 4.95], fov: 80 },
        ],
      },
      {
        // 11 (3.4s): First Floor Family Lounge
        id: '11-first-floor-lounge',
        dur: 3.4,
        grade: 'golden',
        clock: 15.48,
        exterior: false,
        label: 'Family Lounge',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [10.85, 10.94, 5.16], look: [ 7.20, 13.20, 4.95], fov: 80 },
          { f: 0.50, pos: [ 9.95, 11.15, 5.16], look: [ 6.60, 13.40, 4.95], fov: 80 },
          { f: 1.00, pos: [ 9.05, 11.40, 5.16], look: [ 5.80, 13.50, 4.95], fov: 80 },
        ],
      },
      {
        // 12 (6.0s — SIGNATURE LAKE CITY REVEAL FROM UPPER TERRACE!): Center-of-Pavilion Glide (x=2.75..3.00, >1.8m clear of both column lines x=0.53 & x=4.82!) -> Parapet Panoramic Sweep Across Entire Lake City (Gazebo, Arched Bridge, Sailboat, Raj Niwas & Snow Alps)!
        id: '12-terrace-pavilion-city-view',
        dur: 6.0,
        grade: 'golden',
        clock: 15.54,
        exterior: true,
        label: 'Terrace City View',
        keyframeFracs: [0.20, 0.58, 0.92],
        wps: [
          { f: 0.00, pos: [ 2.75,  5.40, 5.18], look: [  6.00, -24.00, 4.35], fov: 70 },
          { f: 0.36, pos: [ 2.78,  2.60, 5.22], look: [ -8.00, -54.00, 4.10], fov: 66 },
          { f: 0.72, pos: [ 2.86,  0.80, 5.28], look: [-28.00, -86.00, 4.25], fov: 62 },
          { f: 1.00, pos: [ 3.00,  0.42, 5.36], look: [-44.00, -104.0, 4.60], fov: 60 },
        ],
      },
      {
        // 13 (4.6s): Grand Golden-Hour Waterfront Pull-Back — Villa Aurelia, Front Lawn, Bougainvillea Pergola & Shimmering Lago Sereno!
        id: '13-lakeside-hero-finale',
        dur: 4.6,
        grade: 'golden',
        clock: 15.62,
        exterior: true,
        label: '',
        keyframeFracs: [0.55],
        wps: [
          { f: 0.00, pos: [ -5.5, -24.5,  5.20], look: [ 7.5,  3.5, 2.80], fov: 62 },
          { f: 0.50, pos: [-11.5, -34.0,  7.40], look: [ 7.8,  2.5, 2.75], fov: 60 },
          { f: 1.00, pos: [-18.0, -44.5, 10.20], look: [ 8.0,  1.5, 2.70], fov: 58 },
        ],
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 58.0, gain: 0.28, fadeIn: 0.8, fadeOut: 1.4, loop: true },
      { file: 'shore_lap.ogg',   start: 0.0,  end: 19.2, gain: 0.24, fadeIn: 0.6, fadeOut: 0.9, loop: true },
      { file: 'shore_lap.ogg',   start: 47.4, end: 58.0, gain: 0.28, fadeIn: 0.6, fadeOut: 1.2, loop: true },
      { file: 'valley_bell.ogg', start: 0.5,  end: 4.0,  gain: 0.34, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 19.2, end: 22.8, gain: 0.32, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 47.4, end: 51.4, gain: 0.38, fadeIn: 0.05, fadeOut: 1.0, loop: false },
    ],
  },
];

// =========================================================================
// CLI ARGUMENT PARSER
// =========================================================================
function parseArgs(argv) {
  const out = {
    reel: 'all',
    fps: 30,
    keyframesOnly: false,
    noTitles: false,
    software: false,
    list: false,
    outDir: resolve(ROOT, 'evidence/bungalow-lake-city/cinema-4k'),
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--list') out.list = true;
    else if (a === '--keyframes-only') out.keyframesOnly = true;
    else if (a === '--no-titles') out.noTitles = true;
    else if (a === '--software') out.software = true;
    else if (a === '--reel' && argv[i + 1]) out.reel = argv[++i];
    else if (a === '--fps' && argv[i + 1]) out.fps = Math.max(24, Math.min(60, Number(argv[++i]) || 30));
    else if (a === '--out-dir' && argv[i + 1]) out.outDir = resolve(argv[++i]);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (args.list) {
  console.log('\nBungalow Lake City (Villa Aurelia) · 4K Golden Hour House Tour Reels (2160x3840):');
  for (const r of REELS) {
    const dur = r.shots.reduce((a, x) => a + x.dur, 0);
    console.log(`  - ${r.id} (${dur.toFixed(1)}s, ${r.shots.length} chapters): ${r.title}`);
  }
  process.exit(0);
}

const selected = args.reel === 'all'
  ? REELS
  : REELS.filter((r) => r.id === args.reel || r.id.includes(args.reel));

if (!selected.length) {
  console.error(`No reel matched "--reel ${args.reel}". Use --list.`);
  process.exit(1);
}

const FPS = args.fps;

const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ||
  '/Users/rishabh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'
);

function buildStudioHtml() {
  return `<!doctype html><html><head><meta charset="utf-8">
<style>
  html,body{margin:0;padding:0;overflow:hidden;background:#0e0c0a}
  #c{width:${WIDTH}px;height:${HEIGHT}px;display:block}
  .ff-hud,.vlc-ui,.vlc-toolbar{display:none!important;visibility:hidden!important;opacity:0!important}
</style>
</head><body>
<canvas id="c"></canvas>
<script src="/viewer.js"></script>
<script>
const W = ${WIDTH}, H = ${HEIGHT}, FPS = ${FPS};
const SHOW_TITLES = ${!args.noTitles};

const comp = document.createElement('canvas');
comp.width = W; comp.height = H;
const ctx = comp.getContext('2d', { alpha: false });

function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
function lerp(a, b, u) { return a + (b - a) * u; }
function lerp3(a, b, u) { return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; }
function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }

function cr1(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}
function cr3(a, b, c, d, t) {
  return [cr1(a[0], b[0], c[0], d[0], t), cr1(a[1], b[1], c[1], d[1], t), cr1(a[2], b[2], c[2], d[2], t)];
}

function evalWaypoints(wps, f) {
  if (f <= wps[0].f) return wps[0];
  if (f >= wps[wps.length - 1].f) return wps[wps.length - 1];
  for (let i = 0; i < wps.length - 1; i++) {
    const a = wps[i], b = wps[i + 1];
    if (f >= a.f && f <= b.f) {
      const span = Math.max(1e-4, b.f - a.f);
      const raw = clamp((f - a.f) / span, 0, 1);
      if (wps.length >= 3) {
        const p0 = wps[Math.max(0, i - 1)];
        const p3 = wps[Math.min(wps.length - 1, i + 2)];
        const u = i === 0 ? (raw * 0.55 + smooth(raw) * 0.45) : (i === wps.length - 2 ? (raw * 0.55 + smooth(raw) * 0.45) : raw);
        return {
          pos: cr3(p0.pos, a.pos, b.pos, p3.pos, u),
          look: cr3(p0.look, a.look, b.look, p3.look, u),
          fov: cr1(p0.fov, a.fov, b.fov, p3.fov, u),
        };
      }
      const u = raw * 0.55 + smooth(raw) * 0.45;
      return {
        pos: lerp3(a.pos, b.pos, u),
        look: lerp3(a.look, b.look, u),
        fov: lerp(a.fov, b.fov, u),
      };
    }
  }
  return wps[wps.length - 1];
}

const vigGrad = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.36, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.57);
vigGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
vigGrad.addColorStop(0.76, 'rgba(12,9,6,0.04)');
vigGrad.addColorStop(1.0, 'rgba(10,7,5,0.22)');

const MOTES = Array.from({ length: 22 }, (_, i) => ({
  x: ((i * 67.31 + 19) % 100) / 100,
  y: ((i * 39.73 + 23) % 100) / 100,
  r: 3.2 + (i % 4) * 2.8,
  vx: ((i % 2 === 0 ? 1 : -1) * (0.004 + (i % 4) * 0.0018)),
  vy: -(0.005 + (i % 3) * 0.0032),
  ph: i * 1.41,
}));

function drawLuxuryMotionGraphics(shot, shotIdx, totalShots, localT, globalT, totalDur, activeReel) {
  if (shot.exterior) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const halo = ctx.createRadialGradient(W * 0.72, H * 0.14, W * 0.03, W * 0.68, H * 0.16, W * 0.82);
    halo.addColorStop(0.0, 'rgba(255,214,142,0.12)');
    halo.addColorStop(0.5, 'rgba(255,196,120,0.045)');
    halo.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);

    const scaleR = W / 1080;
    for (let i = 0; i < MOTES.length; i++) {
      const m = MOTES[i];
      const bx = (((m.x + globalT * m.vx) % 1) + 1) % 1;
      const by = (((m.y + globalT * m.vy) % 1) + 1) % 1;
      const edgeBias = Math.min(1, Math.hypot((bx - 0.5) * 1.35, (by - 0.5) * 1.15));
      const twinkle = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(globalT * 1.35 + m.ph), 2);
      const a = 0.13 * edgeBias * twinkle;
      if (a < 0.014) continue;
      const px = bx * W, py = by * H, rad = m.r * scaleR;
      const mg = ctx.createRadialGradient(px, py, 0, px, py, rad * 2.2);
      mg.addColorStop(0.0, \`rgba(255,228,168,\${a.toFixed(3)})\`);
      mg.addColorStop(0.45, \`rgba(255,214,142,\${(a * 0.35).toFixed(3)})\`);
      mg.addColorStop(1.0, 'rgba(255,214,142,0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(px, py, rad * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Champagne-gold Architectural Digest corner brackets & timeline hairline
  ctx.save();
  const padX = Math.round(W * 0.052);
  const padY = Math.round(H * 0.042);
  const tick = Math.round(W * 0.028);
  const frameAlpha = 0.32 * clamp(globalT / 0.85, 0, 1) * clamp((totalDur - globalT) / 0.85, 0, 1);
  if (frameAlpha > 0.01) {
    ctx.strokeStyle = \`rgba(236,204,142,\${frameAlpha.toFixed(3)})\`;
    ctx.lineWidth = 3;
    const corners = [
      [padX, padY, 1, 1],
      [W - padX, padY, -1, 1],
      [padX, H - padY, 1, -1],
      [W - padX, H - padY, -1, -1],
    ];
    ctx.beginPath();
    for (const [cx, cy, dx, dy] of corners) {
      ctx.moveTo(cx, cy + dy * tick);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * tick, cy);
    }
    ctx.stroke();

    const barW = W - padX * 2;
    const barY = H - Math.round(padY * 0.62);
    ctx.fillStyle = \`rgba(255,255,255,\${(frameAlpha * 0.28).toFixed(3)})\`;
    ctx.fillRect(padX, barY, barW, 3);
    ctx.fillStyle = \`rgba(236,204,142,\${(frameAlpha * 1.55).toFixed(3)})\`;
    ctx.fillRect(padX, barY, Math.round(barW * clamp(globalT / totalDur, 0, 1)), 3);
  }
  ctx.restore();

  if (!SHOW_TITLES) return;

  // Opening Luxury Serif Title
  if (activeReel.openingTitle && globalT < 3.15) {
    const inA = clamp((globalT - 0.22) / 0.65, 0, 1);
    const outA = clamp((3.05 - globalT) / 0.65, 0, 1);
    const a = Math.min(inA, outA);
    if (a > 0.01) {
      const ease = 1 - Math.pow(1 - inA, 3);
      ctx.save();
      const scrim = ctx.createLinearGradient(0, 0, 0, H * 0.25);
      scrim.addColorStop(0.0, \`rgba(16,12,8,\${(a * 0.32).toFixed(3)})\`);
      scrim.addColorStop(0.65, \`rgba(16,12,8,\${(a * 0.14).toFixed(3)})\`);
      scrim.addColorStop(1.0, 'rgba(16,12,8,0)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, W, Math.round(H * 0.25));

      ctx.globalAlpha = a * 0.96;
      const fs = Math.round(W * 0.054);
      ctx.font = \`300 \${fs}px "Didot", "Baskerville", "Cormorant Garamond", "Georgia", serif\`;
      ctx.fillStyle = '#fcf8ef';
      ctx.shadowColor = 'rgba(0,0,0,0.52)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 4;
      ctx.textAlign = 'center';
      const txt = activeReel.openingTitle.toUpperCase().split('').join('\u200A\u200A\u200A');
      const yMid = Math.round(H * 0.148) + (1 - ease) * 26;
      ctx.fillText(txt, W * 0.5, yMid);

      const rw = Math.round(fs * 3.4 * Math.min(ease, outA));
      const lg = ctx.createLinearGradient((W - rw) * 0.5, 0, (W + rw) * 0.5, 0);
      lg.addColorStop(0, 'rgba(238,204,136,0)');
      lg.addColorStop(0.2, 'rgba(238,204,136,0.92)');
      lg.addColorStop(0.8, 'rgba(238,204,136,0.92)');
      lg.addColorStop(1, 'rgba(238,204,136,0)');
      ctx.shadowBlur = 0;
      ctx.fillStyle = lg;
      ctx.fillRect((W - rw) * 0.5, yMid + Math.round(fs * 0.46), rw, 3);
      ctx.restore();
    }
  }

  // Minimalist Editorial Place/Room Title ONLY
  if (shot.label && globalT >= 3.10 && globalT < totalDur - 2.60) {
    const showDur = Math.min(shot.dur - 0.55, 2.35);
    const inA = clamp((localT - 0.28) / 0.45, 0, 1);
    const outA = clamp((showDur - localT) / 0.50, 0, 1);
    const a = Math.min(inA, outA);
    if (a > 0.01) {
      const ease = 1 - Math.pow(1 - inA, 3);
      ctx.save();
      const scrim = ctx.createLinearGradient(0, 0, 0, H * 0.21);
      scrim.addColorStop(0.0, \`rgba(16,12,8,\${(a * 0.28).toFixed(3)})\`);
      scrim.addColorStop(0.65, \`rgba(16,12,8,\${(a * 0.12).toFixed(3)})\`);
      scrim.addColorStop(1.0, 'rgba(16,12,8,0)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, W, Math.round(H * 0.21));

      ctx.globalAlpha = a * 0.95;
      const fs = Math.round(W * 0.036);
      ctx.font = \`300 \${fs}px "Didot", "Baskerville", "Cormorant Garamond", "Georgia", serif\`;
      ctx.fillStyle = '#fbf6ec';
      ctx.shadowColor = 'rgba(0,0,0,0.62)';
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 3;
      ctx.textAlign = 'center';
      const txt = shot.label.toUpperCase().split('').join('\u200A\u200A');
      const yPos = Math.round(H * 0.118) + (1 - ease) * 18;
      ctx.fillText(txt, W * 0.5, yPos);

      const rw = Math.round(fs * 2.8 * Math.min(ease, outA));
      const lg = ctx.createLinearGradient((W - rw) * 0.5, 0, (W + rw) * 0.5, 0);
      lg.addColorStop(0, 'rgba(236,200,132,0)');
      lg.addColorStop(0.25, 'rgba(236,200,132,0.88)');
      lg.addColorStop(0.75, 'rgba(236,200,132,0.88)');
      lg.addColorStop(1, 'rgba(236,200,132,0)');
      ctx.shadowBlur = 0;
      ctx.fillStyle = lg;
      ctx.fillRect((W - rw) * 0.5, yPos + Math.round(fs * 0.44), rw, 2.5);
      ctx.restore();
    }
  }

  // Closing Signature Title
  if (activeReel.closingTitle && globalT > totalDur - 2.6) {
    const tRem = totalDur - globalT;
    const inA = clamp((2.5 - tRem) / 0.65, 0, 1);
    const outA = clamp((tRem - 0.18) / 0.55, 0, 1);
    const a = Math.min(inA, outA);
    if (a > 0.01) {
      const ease = 1 - Math.pow(1 - inA, 3);
      ctx.save();
      const scrim = ctx.createLinearGradient(0, 0, 0, H * 0.23);
      scrim.addColorStop(0.0, \`rgba(16,12,8,\${(a * 0.28).toFixed(3)})\`);
      scrim.addColorStop(1.0, 'rgba(16,12,8,0)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, W, Math.round(H * 0.23));

      ctx.globalAlpha = a * 0.94;
      const fs = Math.round(W * 0.046);
      ctx.font = \`300 \${fs}px "Didot", "Baskerville", "Cormorant Garamond", "Georgia", serif\`;
      ctx.fillStyle = '#fcf7ee';
      ctx.shadowColor = 'rgba(0,0,0,0.56)';
      ctx.shadowBlur = 30;
      ctx.textAlign = 'center';
      const txt = activeReel.closingTitle.toUpperCase().split('').join('\u200A\u200A\u200A');
      const yPos = Math.round(H * 0.138) + (1 - ease) * 18;
      ctx.fillText(txt, W * 0.5, yPos);

      const rw = Math.round(fs * 3.0 * Math.min(ease, outA));
      const lg = ctx.createLinearGradient((W - rw) * 0.5, 0, (W + rw) * 0.5, 0);
      lg.addColorStop(0, 'rgba(238,204,136,0)');
      lg.addColorStop(0.25, 'rgba(238,204,136,0.88)');
      lg.addColorStop(0.75, 'rgba(238,204,136,0.88)');
      lg.addColorStop(1, 'rgba(238,204,136,0)');
      ctx.shadowBlur = 0;
      ctx.fillStyle = lg;
      ctx.fillRect((W - rw) * 0.5, yPos + Math.round(fs * 0.46), rw, 2.5);
      ctx.restore();
    }
  }
}

let v = null, lc = null, activeReel = null, curShotIdx = -1;
const EXTRA_CINEMA_HIDE = new Set([
  'vlc-life-residents-forearms', 'vlc-life-residents-shins',
  'vlc-life-peacock-bowl', 'vlc-life-peacock-bowl-water',
  'vlc-chai-stream',
]);
function applyCinemaPure() {
  if (!lc) return;
  lc.setPhotorealCinemaMode?.(true);
  lc.group?.traverse?.((o) => {
    if (EXTRA_CINEMA_HIDE.has(o.name)) o.visible = false;
  });
}

function updateDoors(camThree, dt, instant = false) {
  let anyMoving = false;
  for (const item of v.openings?.items || []) {
    if (item.kind === 'window') continue;
    const dx = camThree.x - item.center.x;
    const dz = camThree.z - item.center.z;
    const horiz = Math.hypot(dx, dz);
    const dy = Math.abs(camThree.y - item.center.y);
    const openDist = 6.2;
    const closeDist = 9.5;
    if (horiz < openDist && dy < 2.2) item.goal = 1;
    else if (horiz > closeDist) item.goal = item.initial;
    if (instant) {
      if (item.value !== item.goal) {
        item.value = item.goal;
        v.openings.pose(item);
        anyMoving = true;
      }
    } else if (Math.abs(item.goal - item.value) > 1e-4) {
      const step = Math.min(Math.abs(item.goal - item.value), dt * 2.1);
      item.value += Math.sign(item.goal - item.value) * step;
      v.openings.pose(item);
      anyMoving = true;
    }
  }
  return anyMoving;
}

window.initStudio = async () => {
  const sceneData = await fetch('/scene.json').then((r) => r.json());
  v = window.v = new FloorForgeViewer(document.getElementById('c'), { quality: 'ultra' });
  v.autoQuality = false;
  v.frameInsets = { top: 0, bottom: 0, left: 0, right: 0 };
  v.setScene(sceneData);
  v.paused = true;
  v.resize();

  // Walk mode enables all Villa Aurelia interior lighting, room probes & doors while keeping full Lake City visible!
  v.setMode('walk');
  v.hud?.setLocked?.(true);
  v.hud?.show?.(false);
  if (v.hud?.el) v.hud.el.style.display = 'none';

  lc = v.lakeCity;
  if (lc?.uiRoot) lc.uiRoot.style.display = 'none';
  if (lc?.toolbar) lc.toolbar.style.display = 'none';
  lc?.exitAllInteractive?.();
  lc?.setVisible?.(true);

  const packRes = lc?.assetPackReady ? await lc.assetPackReady : { mode: 'offline-procedural', loaded: {} };
  applyCinemaPure();
  lc?.setWinterSnowCityMode?.(false, { instant: true, withChristmas: false });
  lc?.setWinterSnowfall?.(false);
  lc?.setLakeFrozen?.('all', false, { instant: true });
  lc?.setDiwaliMode?.(false, { applyTwilight: false, instant: true });
  lc?.setSantoriniPaverMode?.('red');

  v.setGrade('golden');
  if (lc) {
    lc.timeOfDay = 15.42;
    lc.sharedUniforms.uClockHour.value = 15.42;
    lc.rainTarget = 0;
    lc.rainLevel = 0;
    lc.updateLighting('golden', { refreshShadow: true });
  }
  if (v.aoPass?.setQualityMode) v.aoPass.setQualityMode('High');
  v.renderer.shadowMap.autoUpdate = false;
  v.renderer.shadowMap.needsUpdate = true;

  const g = v.gl;
  const ext = g?.getExtension?.('WEBGL_debug_renderer_info');
  return {
    renderer: ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'webgl',
    canvasW: v.canvas.width,
    canvasH: v.canvas.height,
    assets: packRes,
  };
};

window.loadReel = (reelDef) => {
  activeReel = reelDef;
  curShotIdx = -1;
  applyCinemaPure();
  lc?.setSantoriniPaverMode?.('red');
  v.setGrade('golden');
  return {
    totalDur: reelDef.shots.reduce((a, x) => a + x.dur, 0),
    shotCount: reelDef.shots.length,
  };
};

window.renderReelFrame = async (globalT, { format = 'jpeg', quality = 0.94, forceSettle = false } = {}) => {
  const shots = activeReel.shots;
  let acc = 0, shotIdx = shots.length - 1, localT = 0;
  for (let i = 0; i < shots.length; i++) {
    if (globalT < acc + shots[i].dur || i === shots.length - 1) {
      shotIdx = i; localT = clamp(globalT - acc, 0, shots[i].dur); break;
    }
    acc += shots[i].dur;
  }
  const shot = shots[shotIdx];
  const shotChanged = shotIdx !== curShotIdx;
  curShotIdx = shotIdx;
  const localF = shot.dur > 0 ? localT / shot.dur : 0;
  const dt = 1 / FPS;

  if (v.gradeName !== (shot.grade || 'golden')) v.setGrade(shot.grade || 'golden');
  if (lc) {
    const hr = shot.clock ?? 15.42;
    lc.timeOfDay = hr;
    lc.sharedUniforms.uClockHour.value = hr;
    lc.rainTarget = 0;
    lc.rainLevel = 0;
  }

  const st = evalWaypoints(shot.wps, localF);
  const cx = st.pos[0], cy = st.pos[2], cz = -st.pos[1];
  const lx = st.look[0], ly = st.look[2], lz = -st.look[1];

  v.camera.fov = st.fov;
  v.camera.updateProjectionMatrix();
  v.camera.position.set(cx, cy, cz);
  v.camera.up.set(0, 1, 0);
  v.camera.lookAt(lx, ly, lz);

  if (v.walker) v.walker.position.set(cx, Math.max(-0.6, cy - 1.56), cz);
  v.floor = v.levelOf(Math.max(-0.6, cy - 1.56));
  if (lc?.avatar?.group) lc.avatar.group.visible = false;

  const instantDoors = forceSettle || (shotChanged && shotIdx > 0);
  const doorMoved = updateDoors(v.camera.position, dt, instantDoors);

  v.time = globalT;
  if (v.canvas.width !== W || v.canvas.height !== H) v.resize();
  lc?.syncForCapture?.(globalT);

  if (shotChanged || forceSettle) {
    v.indoor = v.isIndoors(v.camera.position) ? 1 : 0;
    v.metered = null;
    v.updateProbe();
    if (v.env.probe?.statsReady) await v.env.probe.statsReady;
    v.adapt(3.0);
    v.updateLights(true);
    v.renderer.shadowMap.needsUpdate = true;
  } else {
    const prevProbe = v.env.probe;
    v.adapt(dt);
    v.updateProbe();
    if (v.env.probe && v.env.probe !== prevProbe && v.env.probe.statsReady) {
      await v.env.probe.statsReady;
      v.adapt(dt);
    }
    v.updateLights(false);
    if (doorMoved || Math.round(globalT * FPS) % 15 === 0) v.renderer.shadowMap.needsUpdate = true;
  }

  v.composer.render(dt);

  ctx.save();
  ctx.filter = shot.exterior
    ? 'contrast(1.05) saturate(1.10) brightness(1.02)'
    : 'contrast(1.04) saturate(1.06) brightness(1.02)';
  ctx.drawImage(v.canvas, 0, 0, W, H);
  ctx.restore();

  ctx.fillStyle = vigGrad;
  ctx.fillRect(0, 0, W, H);

  const totalDur = shots.reduce((a, x) => a + x.dur, 0);
  drawLuxuryMotionGraphics(shot, shotIdx, shots.length, localT, globalT, totalDur, activeReel);

  const cutFade = activeReel.fastTransitions ? 0.16 : 0.30;
  let fade = 0;
  if (shotIdx > 0 && localT < cutFade) fade = Math.max(fade, 1 - localT / cutFade);
  if (shotIdx < shots.length - 1 && shot.dur - localT < cutFade) fade = Math.max(fade, 1 - (shot.dur - localT) / cutFade);
  if (shotIdx === 0 && localT < 0.35) fade = Math.max(fade, 1 - localT / 0.35);
  if (shotIdx === shots.length - 1 && shot.dur - localT < 0.55) fade = Math.max(fade, 1 - (shot.dur - localT) / 0.55);

  if (fade > 0.005) {
    const fEase = fade * fade * (3 - 2 * fade);
    const isInternal = (shotIdx > 0 && localT < cutFade) || (shotIdx < shots.length - 1 && shot.dur - localT < cutFade);
    if (isInternal) {
      const bloom = Math.sin(fEase * Math.PI) * 0.28;
      if (bloom > 0.005) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = \`rgba(255,220,162,\${bloom.toFixed(3)})\`;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      ctx.fillStyle = \`rgba(14,11,8,\${(fEase * (activeReel.fastTransitions ? 0.55 : 0.78)).toFixed(3)})\`;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = \`rgba(12,10,8,\${Math.min(1, fEase).toFixed(3)})\`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const url = format === 'png' ? comp.toDataURL(mime) : comp.toDataURL(mime, quality);
  return url.slice(url.indexOf(',') + 1);
};
</script></body></html>`;
}

function buildFfmpegArgs(reelDef, totalDur, outVideo) {
  const ffArgs = [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    '-framerate', String(FPS),
    '-i', '-',
  ];

  const filterParts = [];
  const mixLabels = [];
  let inputIdx = 1;

  for (const st of reelDef.audio || []) {
    const fp = resolve(AUDIO_DIR, st.file);
    if (!existsSync(fp)) continue;
    if (st.loop) ffArgs.push('-stream_loop', '-1');
    ffArgs.push('-i', fp);
    const dur = Math.max(0.2, (st.end ?? totalDur) - (st.start ?? 0));
    const delayMs = Math.round((st.start ?? 0) * 1000);
    const fadeIn = st.fadeIn ?? 0.35;
    const fadeOut = st.fadeOut ?? 0.8;
    const fadeOutStart = Math.max(0, dur - fadeOut);
    const lbl = `a${inputIdx}`;
    filterParts.push(
      `[${inputIdx}:a]atrim=0:${dur.toFixed(3)},asetpts=PTS-STARTPTS,` +
      `afade=t=in:st=0:d=${fadeIn.toFixed(2)},` +
      `afade=t=out:st=${fadeOutStart.toFixed(2)}:d=${fadeOut.toFixed(2)},` +
      `volume=${(st.gain ?? 0.3).toFixed(3)},` +
      `adelay=${delayMs}|${delayMs},` +
      `aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[${lbl}]`,
    );
    mixLabels.push(`[${lbl}]`);
    inputIdx++;
  }

  if (mixLabels.length > 0) {
    filterParts.push(
      `${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=longest:dropout_transition=0:normalize=0,` +
      `atrim=0:${totalDur.toFixed(3)},alimiter=limit=0.92[aout]`,
    );
    ffArgs.push('-filter_complex', filterParts.join(';'));
    ffArgs.push('-map', '0:v:0', '-map', '[aout]');
    ffArgs.push('-c:a', 'aac', '-b:a', '192k', '-ar', '48000');
  }

  ffArgs.push(
    '-c:v', 'libx264',
    '-profile:v', 'high',
    '-level:v', '5.2',
    '-preset', 'medium',
    '-crf', '18',
    '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p',
    '-colorspace', 'bt709',
    '-color_primaries', 'bt709',
    '-color_trc', 'bt709',
    '-color_range', 'tv',
    '-movflags', '+faststart',
    '-shortest',
    '-r', String(FPS),
    outVideo,
  );
  return ffArgs;
}

const studioHtml = buildStudioHtml();
const server = createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/' || urlPath === '/studio.html') {
    res.writeHead(200, { 'Content-Type': MIME['.html'] });
    res.end(studioHtml);
    return;
  }
  if (urlPath === '/viewer.js') {
    res.writeHead(200, { 'Content-Type': MIME['.js'] });
    createReadStream(VIEWER_PATH).pipe(res);
    return;
  }
  if (urlPath === '/scene.json') {
    res.writeHead(200, { 'Content-Type': MIME['.json'] });
    createReadStream(SCENE_PATH).pipe(res);
    return;
  }
  if (urlPath.startsWith('/assets/')) {
    const rel = normalize(urlPath.slice(1)).replace(/^(\.\.(\/|\\|$))+/, '');
    const fp = resolve(SAMPLE_DIR, rel);
    if (fp.startsWith(SAMPLE_DIR) && existsSync(fp)) {
      res.writeHead(200, { 'Content-Type': MIME[extname(fp)] || 'application/octet-stream' });
      createReadStream(fp).pipe(res);
      return;
    }
  }
  res.writeHead(404);
  res.end('Not Found');
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const baseUrl = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({
  headless: true,
  args: args.software
    ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    : ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
});

try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('[PAGE ERROR]', e.message));
  await page.goto(`${baseUrl}/studio.html`, { waitUntil: 'load', timeout: 300000 });
  const init = await page.evaluate(() => window.initStudio());
  console.log(`[LC-BUNGALOW 4K STUDIO] GPU: ${init.renderer} · ${init.canvasW}x${init.canvasH} @ ${FPS} fps · titles=${!args.noTitles}`);
  console.log(`[4K ASSETS] mode=${init.assets?.mode} · DEM=${init.assets?.loaded?.dem} · erosion=${init.assets?.loaded?.erosionMask}`);

  const ffmpegBin = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
  mkdirSync(args.outDir, { recursive: true });
  const summary = [];

  for (const reelDef of selected) {
    const meta = await page.evaluate((r) => window.loadReel(r), reelDef);
    const totalDur = meta.totalDur;
    const totalFrames = Math.round(totalDur * FPS);

    if (args.keyframesOnly) {
      const kfDir = resolve(args.outDir, 'keyframes', reelDef.id);
      mkdirSync(kfDir, { recursive: true });
      let acc = 0;
      for (const sh of reelDef.shots) {
        const fracs = Array.isArray(sh.keyframeFracs) && sh.keyframeFracs.length ? sh.keyframeFracs : [0.50];
        for (const frac of fracs) {
          const t = acc + sh.dur * frac;
          const b64 = await page.evaluate((gt) => window.renderReelFrame(gt, { format: 'png', forceSettle: true }), t);
          const suffix = fracs.length > 1 ? `-f${Math.round(frac * 100)}` : '';
          const fn = `${sh.id}${suffix}.png`;
          writeFileSync(resolve(kfDir, fn), Buffer.from(b64, 'base64'));
          console.log(`  [4K KF] ${reelDef.id}/${fn} (t=${t.toFixed(1)}s)`);
        }
        acc += sh.dur;
      }
      continue;
    }

    const outVideo = resolve(args.outDir, `${reelDef.id}.mp4`);
    console.log(`\n[4K RENDER] ${reelDef.id} · ${totalDur.toFixed(1)}s (${totalFrames} frames @ ${WIDTH}x${HEIGHT}) -> ${outVideo}`);
    const ff = spawn(ffmpegBin, buildFfmpegArgs(reelDef, totalDur, outVideo), { stdio: ['pipe', 'ignore', 'pipe'] });
    let ffErr = '';
    ff.stderr.on('data', (d) => { ffErr += d.toString(); });

    const t0 = Date.now();
    for (let f = 0; f < totalFrames; f++) {
      const gt = f / FPS;
      const b64 = await page.evaluate(({ t, first }) => window.renderReelFrame(t, { format: 'jpeg', quality: 0.94, forceSettle: first }), { t: gt, first: f === 0 });
      const buf = Buffer.from(b64, 'base64');
      if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain');
      if ((f + 1) % 150 === 0 || f === totalFrames - 1) {
        const el = (Date.now() - t0) / 1000;
        const rate = (f + 1) / Math.max(0.01, el);
        const eta = (totalFrames - f - 1) / Math.max(0.01, rate);
        console.log(`  [${reelDef.id}] ${f + 1}/${totalFrames} (${Math.round(((f + 1) / totalFrames) * 100)}%) · ${rate.toFixed(1)} fps · ETA ${Math.round(eta)}s`);
      }
    }

    ff.stdin.end();
    const [code] = await once(ff, 'close');
    if (code !== 0) throw new Error(`ffmpeg failed (${code}): ${ffErr.slice(-900)}`);
    const mb = (statSync(outVideo).size / 1048576).toFixed(2);
    console.log(`  [DONE] ${outVideo} (${mb} MB)`);
    summary.push({ id: reelDef.id, outVideo, mb });
  }

  if (summary.length) {
    const totalMb = summary.reduce((a, x) => a + Number(x.mb), 0).toFixed(2);
    console.log(`\n[4K SUMMARY] Rendered ${summary.length} Lake-City Bungalow 4K reel(s) · Total size: ${totalMb} MB`);
  }
} finally {
  await browser.close();
  server.close();
}
