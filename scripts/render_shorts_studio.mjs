#!/usr/bin/env node
/**
 * 4K UHD Photorealistic Cinema Studio for Villa Lago · Bungalow Lake City.
 *
 * Strictly 4K UHD output ONLY:
 *   --format short-4k   (2160x3840 9:16 Vertical 4K YouTube Shorts / Reels — default)
 *   --format youtube-4k (3840x2160 16:9 Landscape 4K YouTube)
 *
 * Clean Cinema Rules:
 *   - 100% CLEAN TEXT-FREE FOOTAGE BY DEFAULT (zero titles, labels, descriptions, or badges!).
 *   - Optional `--with-titles` renders ONLY a whisper-minimal luxury serif place name
 *     (Baskerville/Didot/Georgia, wide tracking, zero descriptions/subtitles, zero pill boxes).
 *   - Cinema-Pure Photorealism (lc.setPhotorealCinemaMode(true)): strips all toyish low-poly
 *     humans, peacocks, swans, horse/carriage, scooter, avatar & blocky stalls.
 *   - Built-in local HTTP server loads full Hybrid Option C 4K assets: 16-bit eroded DEM,
 *     linear HalfFloat EXR sky IBLs & Cycles-baked WebP normal/AO paving maps.
 *   - Ultra WebGL quality (full-res N8AO High, 1280x1280 HalfFloat mirror lake reflections,
 *     SMAA, Bloom, Ultra CSM shadows) + 48 kHz stereo spatial .ogg audio mixing via ffmpeg.
 *
 * Usage:
 *   node scripts/render_shorts_studio.mjs --list
 *   node scripts/render_shorts_studio.mjs --short 4k-short-24h-city-journey --format short-4k --fps 30
 *   node scripts/render_shorts_studio.mjs --short 4k-youtube-complete-city-tour --format youtube-4k --fps 30
 *   node scripts/render_shorts_studio.mjs --short 4k-short-24h-city-journey --with-titles
 */
import { existsSync, mkdirSync, writeFileSync, statSync, createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { dirname, extname, resolve, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SAMPLE_DIR = resolve(ROOT, 'examples/gallery/bungalow-lake-city');
const AUDIO_DIR = resolve(SAMPLE_DIR, 'assets/audio');

const FORMATS = {
  'short-4k':   { width: 2160, height: 3840, label: '4K UHD 9:16 Vertical Short (2160x3840)' },
  'youtube-4k': { width: 3840, height: 2160, label: '4K UHD 16:9 Landscape YouTube (3840x2160)' },
  short:        { width: 2160, height: 3840, label: '4K UHD 9:16 Vertical Short (2160x3840)' },
  youtube:      { width: 3840, height: 2160, label: '4K UHD 16:9 Landscape YouTube (3840x2160)' },
  '4k':         { width: 3840, height: 2160, label: '4K UHD 16:9 Landscape YouTube (3840x2160)' },
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png':  'image/png',
  '.webp': 'image/webp',
  '.exr':  'application/octet-stream',
  '.ogg':  'audio/ogg',
  '.ktx2': 'application/octet-stream',
  '.wasm': 'application/wasm',
};

// =========================================================================
// CURATED 4K PHOTOREALISTIC CINEMA LIBRARY
//   - Shorts: 45s & 60s (within 30–120s target)
//   - YouTube: 2m 30s / 150s (within 2–3 min target)
//   - Zero small text descriptions anywhere; optional minimalist placeName ONLY!
// =========================================================================
const VIDEOS = [
  {
    id: '4k-short-24h-city-journey',
    kind: 'short',
    title: '60s 4K Vertical Short · 24-Hour Complete Bungalow Lake City Journey',
    shots: [
      {
        id: '01-kawaguchiko-dawn',
        dur: 6.5,
        clockRange: [6.5, 13.0],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 3.0,
        simSpeed: 2.5,
        placeName: 'Lago Sereno',
        wps: [
          { f: 0.0, pos: [36.0, -26.8, 2.25], look: [16.0, -250.0, 14.0], fov: 56 },
          { f: 0.5, pos: [31.5, -28.6, 2.48], look: [10.0, -242.0, 12.0], fov: 56 },
          { f: 1.0, pos: [26.5, -30.5, 2.75], look: [ 4.0, -230.0, 10.5], fov: 56 },
        ],
      },
      {
        id: '02-cypress-islets-day',
        dur: 6.5,
        grade: 'day',
        clockRange: [12.4, 13.2],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 12.0,
        simSpeed: 1.4,
        placeName: 'Isole Cipressi',
        wps: [
          { f: 0.0, pos: [44.0, -40.0, 14.2], look: [84.0, -72.0, 0.5], fov: 56 },
          { f: 0.5, pos: [58.0, -37.0, 11.0], look: [92.0, -68.0, 0.2], fov: 56 },
          { f: 1.0, pos: [72.0, -34.0,  8.4], look: [102.0, -64.0, -0.2], fov: 56 },
        ],
      },
      {
        id: '03-villa-aurelia-day',
        dur: 6.5,
        grade: 'day',
        clockRange: [14.6, 15.4],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 22.0,
        simSpeed: 1.3,
        placeName: 'Villa Aurelia',
        wps: [
          { f: 0.0, pos: [-14.0, -25.0, 6.4], look: [9.2, 5.2, 3.0], fov: 54 },
          { f: 0.5, pos: [ -5.8, -19.2, 3.3], look: [8.6, 4.4, 2.7], fov: 56 },
          { f: 1.0, pos: [  4.5, -16.8, 2.4], look: [8.2, 4.2, 2.5], fov: 58 },
        ],
      },
      {
        id: '04-raj-niwas-golden-hour',
        dur: 6.5,
        grade: 'golden',
        clockRange: [15.5, 16.2],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 30.0,
        simSpeed: 1.4,
        placeName: 'Raj Niwas',
        wps: [
          { f: 0.0, pos: [ -2.0, -68.0, 5.4], look: [-48.0, -97.0, 3.2], fov: 56 },
          { f: 0.5, pos: [-11.0, -75.5, 4.5], look: [-48.0, -97.0, 2.8], fov: 56 },
          { f: 1.0, pos: [-20.0, -82.5, 3.7], look: [-48.5, -96.5, 2.4], fov: 56 },
        ],
      },
      {
        id: '05-ponte-dei-fiori-monsoon',
        dur: 7.0,
        grade: 'overcast',
        clockRange: [15.8, 16.4],
        rainRange: [1.0, 1.0],
        snow: false,
        simOffset: 40.0,
        simSpeed: 1.3,
        placeName: 'Ponte dei Fiori',
        wps: [
          { f: 0.0, pos: [-120.5, -91.5, 3.55], look: [-140.5, -62.5, 2.85], fov: 56 },
          { f: 0.5, pos: [-123.5, -87.5, 3.30], look: [-140.2, -60.8, 2.90], fov: 56 },
          { f: 1.0, pos: [-126.5, -83.5, 3.10], look: [-140.0, -59.0, 2.95], fov: 56 },
        ],
      },
      {
        id: '06-via-del-tramonto-sunset-rain',
        dur: 6.5,
        grade: 'sunset',
        clockRange: [18.7, 19.3],
        rainRange: [0.90, 0.72],
        snow: false,
        simOffset: 50.0,
        simSpeed: 1.3,
        placeName: 'Via del Tramonto',
        wps: [
          { f: 0.0, pos: [-16.9, -10.8, 1.65], look: [-18.5, -48.0, 2.85], fov: 58 },
          { f: 0.5, pos: [-17.6, -14.8, 1.72], look: [-22.5, -58.0, 2.75], fov: 58 },
          { f: 1.0, pos: [-18.2, -18.2, 1.85], look: [-34.0, -78.0, 2.90], fov: 58 },
        ],
      },
      {
        id: '07-santorini-scala-blu-dusk',
        dur: 6.5,
        grade: 'dusk',
        clockRange: [19.8, 20.1],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 56.0,
        simSpeed: 1.25,
        placeName: 'Scala Blu',
        wps: [
          { f: 0.0, pos: [135.2, -120.2, 5.85], look: [159.0, -138.0, 1.35], fov: 58 },
          { f: 0.5, pos: [138.4, -122.6, 5.20], look: [161.5, -139.8, 1.30], fov: 58 },
          { f: 1.0, pos: [141.6, -125.0, 4.55], look: [164.0, -141.5, 1.25], fov: 58 },
        ],
      },
      {
        id: '08-sakura-tram-winter-snow',
        dur: 6.5,
        grade: 'dusk',
        clockRange: [20.1, 20.4],
        rainRange: [0.0, 0.0],
        snow: true,
        simOffset: 0.5,
        simSpeed: 1.0,
        placeName: 'Sakura Halt',
        wps: [
          { f: 0.0, pos: [-34.5, 118.6, 2.78], look: [-14.5, 121.2, 2.40], fov: 56 },
          { f: 0.5, pos: [-29.5, 118.1, 2.86], look: [-12.0, 121.2, 2.42], fov: 56 },
          { f: 1.0, pos: [-24.5, 117.6, 2.95], look: [ -9.5, 121.2, 2.45], fov: 56 },
        ],
      },
      {
        id: '09-raj-niwas-aurora-finale',
        dur: 7.5,
        grade: 'aurora',
        clockRange: [21.8, 22.0],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 62.0,
        simSpeed: 1.9,
        placeName: 'Raj Niwas',
        wps: [
          { f: 0.0, pos: [-14.0, -45.5, 4.8], look: [-46.0, -138.0, 14.5], fov: 58 },
          { f: 0.5, pos: [-17.0, -44.5, 5.6], look: [-46.0, -144.0, 19.0], fov: 59 },
          { f: 1.0, pos: [-20.0, -43.5, 6.6], look: [-46.0, -148.0, 23.0], fov: 60 },
        ],
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 60.0, gain: 0.34, fadeIn: 0.6, fadeOut: 1.5, loop: true },
      { file: 'shore_lap.ogg',   start: 0.0,  end: 60.0, gain: 0.42, fadeIn: 0.6, fadeOut: 1.5, loop: true },
      { file: 'waterfall.ogg',   start: 19.2, end: 26.8, gain: 0.30, fadeIn: 0.8, fadeOut: 1.0, loop: true },
      { file: 'rain_bed.ogg',    start: 25.8, end: 39.8, gain: 0.62, fadeIn: 1.0, fadeOut: 1.2, loop: true },
      { file: 'aare_rapids.ogg', start: 25.8, end: 33.4, gain: 0.28, fadeIn: 0.8, fadeOut: 1.0, loop: true },
      { file: 'valley_bell.ogg', start: 0.6,  end: 4.2,  gain: 0.40, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 33.4, end: 37.0, gain: 0.38, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 54.0, end: 58.0, gain: 0.46, fadeIn: 0.05, fadeOut: 1.0, loop: false },
    ],
  },

  {
    id: '4k-short-monsoon-to-aurora',
    kind: 'short',
    title: '45s 4K Vertical Short · Monsoon Sanctuary to Aurora Borealis',
    shots: [
      {
        id: '01-ponte-dei-fiori-rain',
        dur: 8.5,
        grade: 'overcast',
        clockRange: [15.5, 16.0],
        rainRange: [1.0, 1.0],
        snow: false,
        simOffset: 4.0,
        simSpeed: 1.25,
        placeName: 'Ponte dei Fiori',
        wps: [
          { f: 0.0, pos: [-120.5, -91.5, 3.55], look: [-140.5, -62.5, 2.85], fov: 56 },
          { f: 1.0, pos: [-126.5, -83.5, 3.10], look: [-140.0, -59.0, 2.95], fov: 56 },
        ],
      },
      {
        id: '02-villa-aurelia-monsoon',
        dur: 8.5,
        grade: 'overcast',
        clockRange: [16.0, 16.6],
        rainRange: [1.0, 1.0],
        snow: false,
        simOffset: 15.0,
        simSpeed: 1.2,
        placeName: 'Villa Aurelia',
        wps: [
          { f: 0.0, pos: [-5.6, -15.6, 1.75], look: [8.6, 3.4, 2.05], fov: 58 },
          { f: 1.0, pos: [ 3.6, -14.2, 1.82], look: [9.8, 4.5, 2.15], fov: 58 },
        ],
      },
      {
        id: '03-raj-niwas-sunset-rain',
        dur: 8.5,
        gradeSequence: [
          { f: 0.0,  grade: 'golden', clock: 15.8, rain: 0.15 },
          { f: 0.42, grade: 'sunset', clock: 18.8, rain: 0.72 },
          { f: 1.0,  grade: 'sunset', clock: 19.3, rain: 0.85 },
        ],
        snow: false,
        simOffset: 26.0,
        simSpeed: 1.6,
        placeName: 'Raj Niwas',
        wps: [
          { f: 0.0, pos: [ -6.0, -68.0, 4.4], look: [-48.0, -96.5, 3.2], fov: 56 },
          { f: 1.0, pos: [-16.5, -80.0, 3.5], look: [-48.5, -97.5, 2.6], fov: 56 },
        ],
      },
      {
        id: '04-scala-blu-blue-hour',
        dur: 8.5,
        grade: 'dusk',
        clockRange: [19.9, 20.3],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 38.0,
        simSpeed: 1.3,
        placeName: 'Scala Blu',
        wps: [
          { f: 0.0, pos: [135.2, -120.2, 5.85], look: [159.0, -138.0, 1.35], fov: 58 },
          { f: 1.0, pos: [141.5, -124.8, 4.55], look: [164.0, -141.5, 1.25], fov: 58 },
        ],
      },
      {
        id: '05-aurora-lantern-forest',
        dur: 4.5,
        grade: 'aurora',
        clockRange: [21.8, 22.0],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 48.0,
        simSpeed: 1.7,
        placeName: 'Bosco Boreale',
        wps: [
          { f: 0.0, pos: [8.4, 83.8, 1.72], look: [10.4, 155.0, 22.0], fov: 62 },
          { f: 1.0, pos: [9.0, 88.8, 1.84], look: [10.6, 160.0, 24.5], fov: 62 },
        ],
      },
      {
        id: '06-aurora-lake-palace-finale',
        dur: 6.5,
        grade: 'aurora',
        clockRange: [21.8, 22.0],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 54.0,
        simSpeed: 1.9,
        placeName: 'Villa Lago',
        wps: [
          { f: 0.0, pos: [-14.0, -45.5, 4.80], look: [-46.0, -140.0, 16.0], fov: 58 },
          { f: 1.0, pos: [-20.0, -43.5, 6.60], look: [-46.0, -148.0, 23.0], fov: 60 },
        ],
      },
    ],
    audio: [
      { file: 'rain_bed.ogg',    start: 0.0,  end: 26.0, gain: 0.64, fadeIn: 0.4, fadeOut: 1.4, loop: true },
      { file: 'aare_rapids.ogg', start: 0.0,  end: 9.0,  gain: 0.34, fadeIn: 0.4, fadeOut: 1.2, loop: true },
      { file: 'breeze.ogg',      start: 0.0,  end: 45.0, gain: 0.30, fadeIn: 0.5, fadeOut: 1.5, loop: true },
      { file: 'shore_lap.ogg',   start: 16.8, end: 45.0, gain: 0.44, fadeIn: 1.0, fadeOut: 1.5, loop: true },
      { file: 'valley_bell.ogg', start: 18.0, end: 21.6, gain: 0.40, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 40.5, end: 44.2, gain: 0.46, fadeIn: 0.05, fadeOut: 1.0, loop: false },
    ],
  },

  {
    id: '4k-youtube-complete-city-tour',
    kind: 'youtube',
    title: '2m 30s 4K UHD Widescreen · Villa Lago Complete 24-Hour City Tour',
    shots: [
      {
        id: '01-grand-valley-dawn',
        dur: 11.5,
        clockRange: [6.6, 8.2],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 4.0,
        simSpeed: 1.8,
        placeName: 'Villa Lago',
        wps: [
          { f: 0.0, pos: [-96.0, -166.0, 44.0], look: [ 4.0, -40.0, 2.0], fov: 46 },
          { f: 0.55,pos: [-64.0, -132.0, 27.0], look: [ 2.0, -38.0, 1.8], fov: 46 },
          { f: 1.0, pos: [-28.0,  -96.0, 13.5], look: [ 4.0, -30.0, 1.8], fov: 46 },
        ],
      },
      {
        id: '02-kawaguchiko-mirror-peaks',
        dur: 11.0,
        clockRange: [8.6, 11.4],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 18.0,
        simSpeed: 1.8,
        placeName: 'Lago Sereno',
        wps: [
          { f: 0.0, pos: [38.0, -24.5, 2.30], look: [16.0, -260.0, 14.0], fov: 48 },
          { f: 0.5, pos: [31.5, -26.8, 2.60], look: [12.0, -252.0, 12.5], fov: 48 },
          { f: 1.0, pos: [24.0, -28.8, 3.00], look: [ 6.0, -240.0, 11.0], fov: 48 },
        ],
      },
      {
        id: '03-cypress-islets-and-cove',
        dur: 10.5,
        grade: 'day',
        clockRange: [12.2, 13.0],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 32.0,
        simSpeed: 1.4,
        placeName: 'Isole Cipressi',
        wps: [
          { f: 0.0, pos: [ 42.0, -40.0, 15.5], look: [ 84.0, -74.0,  0.4], fov: 48 },
          { f: 0.5, pos: [ 66.0, -35.0, 10.0], look: [ 98.0, -68.0, -0.2], fov: 48 },
          { f: 1.0, pos: [ 90.0, -30.0,  5.5], look: [112.0, -60.0, -0.8], fov: 50 },
        ],
      },
      {
        id: '04-villa-aurelia-bungalow',
        dur: 11.0,
        grade: 'day',
        clockRange: [13.8, 14.6],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 44.0,
        simSpeed: 1.3,
        placeName: 'Villa Aurelia',
        wps: [
          { f: 0.0, pos: [-16.0, -28.0, 7.6], look: [9.0, 5.0, 3.0], fov: 45 },
          { f: 0.5, pos: [ -5.5, -18.5, 3.2], look: [7.2, 3.8, 2.7], fov: 48 },
          { f: 1.0, pos: [ 14.5, -16.8, 2.4], look: [4.5, 3.0, 2.5], fov: 50 },
        ],
      },
      {
        id: '05-bhojtal-royal-ghat',
        dur: 10.0,
        grade: 'golden',
        clockRange: [14.8, 15.3],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 56.0,
        simSpeed: 1.35,
        placeName: 'Bhojtal Ghat',
        wps: [
          { f: 0.0, pos: [216.0, -18.0, 5.2], look: [162.0, 16.0, 3.6], fov: 48 },
          { f: 0.5, pos: [208.0, -13.0, 4.7], look: [162.0, 16.0, 3.5], fov: 48 },
          { f: 1.0, pos: [198.0,  -8.0, 4.2], look: [160.0, 17.0, 3.4], fov: 48 },
        ],
      },
      {
        id: '06-lago-sereno-reflection',
        dur: 10.5,
        grade: 'golden',
        clockRange: [15.2, 15.7],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 68.0,
        simSpeed: 1.4,
        placeName: 'Riva Sereno',
        wps: [
          { f: 0.0, pos: [-24.0, -98.0, 6.2], look: [8.0, -4.0, 4.2], fov: 46 },
          { f: 0.5, pos: [-17.0, -92.0, 5.4], look: [8.0, -4.0, 4.2], fov: 46 },
          { f: 1.0, pos: [-10.0, -84.0, 4.6], look: [8.0, -4.0, 4.0], fov: 46 },
        ],
      },
      {
        id: '07-raj-niwas-golden-hour',
        dur: 11.0,
        grade: 'golden',
        clockRange: [15.5, 16.2],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 80.0,
        simSpeed: 1.4,
        placeName: 'Raj Niwas',
        wps: [
          { f: 0.0, pos: [ -2.0, -68.0, 5.4], look: [-48.0, -97.0, 3.2], fov: 46 },
          { f: 0.5, pos: [-12.0, -76.5, 4.4], look: [-48.0, -97.0, 2.8], fov: 46 },
          { f: 1.0, pos: [-22.0, -84.0, 3.6], look: [-48.5, -96.5, 2.4], fov: 48 },
        ],
      },
      {
        id: '08-monsoon-veranda-rain',
        dur: 10.0,
        grade: 'overcast',
        clockRange: [15.6, 16.2],
        rainRange: [1.0, 1.0],
        snow: false,
        simOffset: 92.0,
        simSpeed: 1.25,
        placeName: 'Villa Aurelia',
        wps: [
          { f: 0.0, pos: [-5.6, -15.6, 1.80], look: [8.6, 3.5, 2.05], fov: 50 },
          { f: 0.5, pos: [-1.2, -14.9, 1.82], look: [9.2, 4.0, 2.10], fov: 50 },
          { f: 1.0, pos: [ 3.4, -14.2, 1.85], look: [9.8, 4.5, 2.12], fov: 50 },
        ],
      },
      {
        id: '09-ponte-dei-fiori-monsoon',
        dur: 11.0,
        grade: 'overcast',
        clockRange: [16.0, 16.6],
        rainRange: [1.0, 1.0],
        snow: false,
        simOffset: 104.0,
        simSpeed: 1.25,
        placeName: 'Ponte dei Fiori',
        wps: [
          { f: 0.0, pos: [-120.5, -91.5, 3.55], look: [-140.5, -62.5, 2.85], fov: 48 },
          { f: 0.5, pos: [-123.5, -87.5, 3.32], look: [-140.2, -60.8, 2.90], fov: 48 },
          { f: 1.0, pos: [-126.5, -83.5, 3.10], look: [-140.0, -59.0, 2.95], fov: 48 },
        ],
      },
      {
        id: '10-via-del-tramonto-sunset-rain',
        dur: 11.0,
        grade: 'sunset',
        clockRange: [18.7, 19.3],
        rainRange: [0.92, 0.72],
        snow: false,
        simOffset: 116.0,
        simSpeed: 1.25,
        placeName: 'Via del Tramonto',
        wps: [
          { f: 0.0, pos: [-16.9, -10.8, 1.65], look: [-18.5, -48.0, 2.80], fov: 52 },
          { f: 0.5, pos: [-17.6, -14.8, 1.72], look: [-24.0, -60.0, 2.75], fov: 52 },
          { f: 1.0, pos: [-18.2, -18.2, 1.85], look: [-36.0, -82.0, 2.90], fov: 52 },
        ],
      },
      {
        id: '11-santorini-scala-blu-dusk',
        dur: 10.5,
        grade: 'dusk',
        clockRange: [19.8, 20.2],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 128.0,
        simSpeed: 1.3,
        placeName: 'Scala Blu',
        wps: [
          { f: 0.0, pos: [135.2, -120.2, 5.85], look: [159.0, -138.0, 1.35], fov: 52 },
          { f: 0.5, pos: [138.4, -122.5, 5.20], look: [161.5, -139.8, 1.30], fov: 52 },
          { f: 1.0, pos: [141.5, -124.8, 4.55], look: [164.0, -141.5, 1.25], fov: 52 },
        ],
      },
      {
        id: '12-sakura-tram-winter-snow',
        dur: 10.5,
        grade: 'dusk',
        clockRange: [20.1, 20.5],
        rainRange: [0.0, 0.0],
        snow: true,
        simOffset: 0.4,
        simSpeed: 0.95,
        placeName: 'Sakura Halt',
        wps: [
          { f: 0.0, pos: [-35.5, 119.5, 2.85], look: [-14.5, 121.2, 2.40], fov: 48 },
          { f: 0.5, pos: [-29.5, 118.6, 2.98], look: [-11.5, 121.2, 2.42], fov: 48 },
          { f: 1.0, pos: [-23.5, 117.8, 3.10], look: [ -8.5, 121.2, 2.45], fov: 48 },
        ],
      },
      {
        id: '13-aurora-lantern-forest',
        dur: 10.0,
        grade: 'aurora',
        clockRange: [21.8, 22.0],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 138.0,
        simSpeed: 1.75,
        placeName: 'Bosco Boreale',
        wps: [
          { f: 0.0, pos: [8.4, 83.8, 1.72], look: [10.4, 155.0, 22.0], fov: 56 },
          { f: 0.5, pos: [8.7, 86.4, 1.78], look: [10.5, 157.5, 23.2], fov: 56 },
          { f: 1.0, pos: [9.0, 89.2, 1.85], look: [10.6, 160.0, 24.5], fov: 56 },
        ],
      },
      {
        id: '14-aurora-borealis-grand-finale',
        dur: 11.5,
        grade: 'aurora',
        clockRange: [21.8, 22.0],
        rainRange: [0.0, 0.0],
        snow: false,
        simOffset: 148.0,
        simSpeed: 1.9,
        placeName: 'Aurora Borealis',
        wps: [
          { f: 0.0, pos: [-14.5, -45.5, 4.80], look: [-46.0, -140.0, 17.0], fov: 52 },
          { f: 0.5, pos: [-18.5, -44.5, 5.80], look: [-46.0, -145.0, 20.5], fov: 52 },
          { f: 1.0, pos: [-22.5, -43.5, 6.80], look: [-46.0, -150.0, 24.0], fov: 53 },
        ],
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,   end: 150.0, gain: 0.34, fadeIn: 0.8, fadeOut: 2.0, loop: true },
      { file: 'shore_lap.ogg',   start: 0.0,   end: 150.0, gain: 0.42, fadeIn: 0.8, fadeOut: 2.0, loop: true },
      { file: 'waterfall.ogg',   start: 53.5,  end: 65.2,  gain: 0.32, fadeIn: 0.9, fadeOut: 1.1, loop: true },
      { file: 'rain_bed.ogg',    start: 75.0,  end: 108.2, gain: 0.64, fadeIn: 1.0, fadeOut: 1.4, loop: true },
      { file: 'aare_rapids.ogg', start: 85.0,  end: 97.0,  gain: 0.30, fadeIn: 0.8, fadeOut: 1.0, loop: true },
      { file: 'valley_bell.ogg', start: 0.8,   end: 4.4,   gain: 0.40, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 65.0,  end: 68.6,  gain: 0.40, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 96.8,  end: 100.4, gain: 0.38, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 141.5, end: 145.5, gain: 0.48, fadeIn: 0.05, fadeOut: 1.1, loop: false },
    ],
  },

  {
    id: '4k-short-signature-glacier-reel',
    kind: 'short',
    motionGraphics: true,
    openingTitle: 'Villa Lago',
    closingTitle: 'Villa Lago',
    title: '75s 4K Vertical Signature Reel · Hand-Curated Vistas & Glacier Aurora Finale',
    shots: [
      {
        id: '01-grand-valley-rose-dawn',
        dur: 8.5,
        clockRange: [6.05, 6.72],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        simOffset: 3.0,
        simSpeed: 1.7,
        mood: 'dawn',
        placeName: '', // Opening monogram 'Villa Lago' carries this aerial reveal cleanly
        wps: [
          { f: 0.0,  pos: [-98.0, -162.0, 42.0], look: [ 4.0, -40.0, 2.0], fov: 56 },
          { f: 0.52, pos: [-60.0, -126.0, 25.5], look: [ 2.5, -38.0, 1.9], fov: 55 },
          { f: 1.0,  pos: [-26.0,  -92.0, 13.5], look: [ 4.0, -30.0, 1.8], fov: 54 },
        ],
      },
      {
        id: '02-lago-sereno-dawn-pier',
        dur: 8.5,
        clockRange: [6.22, 7.65],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        simOffset: 10.0,
        simSpeed: 2.1,
        mood: 'dawn',
        placeName: 'Lago Sereno',
        wps: [
          { f: 0.0, pos: [36.2, -26.2, 2.15], look: [16.0, -252.0, 14.2], fov: 56 },
          { f: 0.5, pos: [32.8, -28.0, 2.36], look: [12.0, -246.0, 13.0], fov: 56 },
          { f: 1.0, pos: [28.6, -30.0, 2.62], look: [ 7.0, -236.0, 11.8], fov: 56 },
        ],
      },
      {
        id: '03-villa-aurelia-daylight-hero',
        dur: 9.0,
        grade: 'day',
        clockRange: [13.8, 14.6],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        simOffset: 20.0,
        simSpeed: 1.3,
        mood: 'day',
        placeName: 'Villa Aurelia',
        wps: [
          { f: 0.0, pos: [-14.5, -26.0, 7.4], look: [9.0, 5.0, 3.0], fov: 54 },
          { f: 0.5, pos: [ -5.2, -19.5, 3.6], look: [8.5, 4.4, 2.7], fov: 56 },
          { f: 1.0, pos: [  5.0, -16.8, 2.4], look: [8.2, 4.2, 2.5], fov: 58 },
        ],
      },
      {
        id: '04-bhojtal-royal-ghat-golden',
        dur: 8.5,
        grade: 'golden',
        clockRange: [14.9, 15.4],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        simOffset: 30.0,
        simSpeed: 1.35,
        mood: 'golden',
        placeName: 'Bhojtal Ghat',
        wps: [
          { f: 0.0, pos: [218.0, -19.0, 5.4], look: [162.0, 16.0, 3.6], fov: 56 },
          { f: 0.5, pos: [207.0, -13.0, 4.6], look: [162.0, 16.0, 3.5], fov: 56 },
          { f: 1.0, pos: [196.0,  -7.5, 4.0], look: [160.0, 17.0, 3.4], fov: 56 },
        ],
      },
      {
        id: '05-raj-niwas-golden-sunburst',
        dur: 9.0,
        grade: 'golden',
        clockRange: [15.55, 16.15],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        simOffset: 40.0,
        simSpeed: 1.4,
        mood: 'golden',
        placeName: 'Raj Niwas',
        wps: [
          { f: 0.0, pos: [ -2.0, -68.0, 5.2], look: [-48.0, -97.0, 3.1], fov: 56 },
          { f: 0.5, pos: [-11.5, -75.5, 4.4], look: [-48.0, -97.0, 2.8], fov: 56 },
          { f: 1.0, pos: [-21.0, -82.5, 3.6], look: [-48.5, -96.5, 2.5], fov: 56 },
        ],
      },
      {
        id: '06-villa-aurelia-monsoon-veranda',
        dur: 9.5,
        grade: 'overcast',
        clockRange: [15.6, 16.2],
        rainRange: [1.0, 1.0],
        snow: false,
        glacier: false,
        simOffset: 52.0,
        simSpeed: 1.25,
        mood: 'monsoon',
        placeName: 'Monsoon Veranda',
        wps: [
          { f: 0.0, pos: [-6.4, -16.4, 1.78], look: [8.0, 3.2, 2.05], fov: 58 },
          { f: 0.5, pos: [-1.2, -14.8, 1.82], look: [8.9, 3.8, 2.10], fov: 58 },
          { f: 1.0, pos: [ 3.6, -13.8, 1.86], look: [9.6, 4.4, 2.14], fov: 58 },
        ],
      },
      {
        id: '07-via-del-tramonto-sunset-rain',
        dur: 11.5,
        grade: 'sunset',
        clockRange: [18.7, 19.35],
        rainRange: [0.95, 0.72],
        snow: false,
        glacier: false,
        simOffset: 64.0,
        simSpeed: 1.25,
        mood: 'sunset',
        placeName: 'Via del Tramonto',
        wps: [
          { f: 0.00, pos: [-16.6,  -6.2, 1.48], look: [-19.0, -48.0, 2.65], fov: 60 },
          { f: 0.30, pos: [-17.1, -11.4, 1.62], look: [-22.5, -56.0, 2.72], fov: 58 },
          { f: 0.65, pos: [-17.8, -16.0, 1.76], look: [-28.5, -68.0, 2.82], fov: 58 },
          { f: 1.00, pos: [-18.8, -21.2, 1.98], look: [-36.5, -84.0, 2.95], fov: 56 },
        ],
      },
      {
        id: '08-aurora-glacier-finale',
        dur: 10.5,
        grade: 'aurora',
        clockRange: [21.8, 22.0],
        rainRange: [0.0, 0.0],
        snow: true,
        glacier: true,
        simOffset: 78.0,
        simSpeed: 1.85,
        mood: 'aurora',
        placeName: 'Aurora Glacier',
        wps: [
          { f: 0.0, pos: [-14.0, -46.0, 4.6], look: [-46.0, -140.0, 15.0], fov: 58 },
          { f: 0.5, pos: [-18.0, -44.8, 5.8], look: [-46.0, -145.0, 19.5], fov: 59 },
          { f: 1.0, pos: [-22.0, -43.5, 7.2], look: [-46.0, -150.0, 23.5], fov: 60 },
        ],
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 75.0, gain: 0.36, fadeIn: 0.7, fadeOut: 1.8, loop: true },
      { file: 'shore_lap.ogg',   start: 0.0,  end: 64.5, gain: 0.42, fadeIn: 0.7, fadeOut: 1.8, loop: true },
      { file: 'rain_bed.ogg',    start: 43.0, end: 64.8, gain: 0.64, fadeIn: 1.0, fadeOut: 1.5, loop: true },
      { file: 'valley_bell.ogg', start: 0.6,  end: 4.3,  gain: 0.42, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 35.0, end: 38.6, gain: 0.36, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 53.6, end: 57.2, gain: 0.38, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 68.5, end: 73.0, gain: 0.48, fadeIn: 0.05, fadeOut: 1.2, loop: false },
    ],
  },

  {
    id: '4k-short-alpine-viral-reel',
    kind: 'short',
    hardCuts: true,
    continuousMotion: true,
    alpineColorPop: true,
    motionGraphics: false,
    title: '34s 4K Vertical Viral Alpine Reel · Switzerland Reference Choreography + Glacier Aurora Climax',
    shots: [
      {
        // Ref Shot 1 (3.6s): Sunlit turquoise alpine water leading straight to snow-capped peaks
        id: '01-alpine-water-peaks',
        dur: 3.6,
        grade: 'day',
        clockRange: [11.6, 12.4],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        simOffset: 4.0,
        simSpeed: 1.8,
        mood: 'day',
        wps: [
          { f: 0.0, pos: [35.5, -27.2, 2.25], look: [14.0, -252.0, 14.0], fov: 56 },
          { f: 1.0, pos: [27.5, -31.2, 2.85], look: [ 6.0, -236.0, 11.8], fov: 55 },
        ],
      },
      {
        // Ref Shot 2 (2.6s): Low foreground white-flower hedge & 3D emerald grass crane-up revealing Villa & Alps!
        id: '02-flower-meadow-crane-reveal',
        dur: 2.6,
        grade: 'day',
        clockRange: [12.4, 12.9],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        simOffset: 10.0,
        simSpeed: 1.5,
        mood: 'day',
        wps: [
          { f: 0.0, pos: [11.6, -14.5, 0.92], look: [7.8, 5.2, 2.8], fov: 58 },
          { f: 1.0, pos: [ 3.0, -17.5, 3.20], look: [8.5, 4.8, 3.6], fov: 56 },
        ],
      },
      {
        // Ref Shot 3 (2.2s): Sleek lateral parallax glide past island cypresses & white arched bridge onto mirror lake & snow peaks!
        id: '03-island-cypress-parallax-reveal',
        dur: 2.2,
        grade: 'day',
        clockRange: [12.9, 13.3],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        simOffset: 15.0,
        simSpeed: 1.5,
        mood: 'day',
        wps: [
          { f: 0.0, pos: [-16.0, -33.0, 4.9], look: [10.0, -72.0, 2.2], fov: 56 },
          { f: 1.0, pos: [ -2.0, -41.0, 4.2], look: [14.0, -78.0, 2.4], fov: 55 },
        ],
      },
      {
        // Ref Shot 4 (2.8s): Sunlit blue-roof Swiss Wisteria chalet & flower bridge under peaks
        id: '04-swiss-wisteria-chalet-day',
        dur: 2.8,
        grade: 'day',
        clockRange: [13.3, 13.8],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        simOffset: 20.0,
        simSpeed: 1.4,
        mood: 'day',
        wps: [
          { f: 0.0, pos: [-120.2, -91.8, 3.60], look: [-140.5, -62.5, 2.90], fov: 56 },
          { f: 1.0, pos: [-127.0, -83.0, 3.05], look: [-140.0, -59.0, 3.00], fov: 55 },
        ],
      },
      {
        // Ref Shot 5 (2.4s): Sunlit lakeside white village & blooming shoreline beneath monumental snow peaks
        id: '05-alpine-village-reflection',
        dur: 2.4,
        grade: 'day',
        clockRange: [13.6, 14.1],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        simOffset: 25.0,
        simSpeed: 1.4,
        mood: 'day',
        wps: [
          { f: 0.0, pos: [-23.5, -96.0, 5.6], look: [8.0, -4.0, 4.4], fov: 56 },
          { f: 1.0, pos: [ -9.5, -82.0, 4.2], look: [8.0, -4.0, 4.2], fov: 55 },
        ],
      },
      {
        // Ref Shot 6 (2.4s): Vibrant sunlit magenta bougainvillea burst foreground push-through!
        id: '06-blossom-pergola-pushthrough',
        dur: 2.4,
        grade: 'day',
        clockRange: [14.4, 14.8],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        simOffset: 30.0,
        simSpeed: 1.3,
        mood: 'day',
        wps: [
          { f: 0.0, pos: [-6.6, -16.5, 1.72], look: [8.2, 3.4, 2.05], fov: 58 },
          { f: 1.0, pos: [-0.8, -14.8, 1.88], look: [9.2, 4.2, 2.15], fov: 56 },
        ],
      },
      {
        // Ref Shot 7 (3.2s): Sunlit boardwalk & crystal cypress cove leading straight toward chalet & Alps
        id: '07-cypress-cove-alpine-path',
        dur: 3.2,
        grade: 'day',
        clockRange: [12.4, 13.0],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        simOffset: 35.0,
        simSpeed: 1.45,
        mood: 'day',
        wps: [
          { f: 0.0, pos: [44.0, -40.0, 14.0], look: [84.0, -72.0, 0.4], fov: 56 },
          { f: 1.0, pos: [70.0, -34.5,  8.5], look: [101.0, -64.0, -0.2], fov: 55 },
        ],
      },
      {
        // Act II · Shot 8 (3.2s): Golden-hour Bhojtal Royal Ghat & Surya Mahal under snow peaks
        id: '08-bhojtal-ghat-golden',
        dur: 3.2,
        grade: 'golden',
        clockRange: [14.9, 15.3],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        simOffset: 42.0,
        simSpeed: 1.4,
        mood: 'golden',
        wps: [
          { f: 0.0, pos: [217.0, -18.5, 5.2], look: [162.0, 16.0, 3.6], fov: 56 },
          { f: 1.0, pos: [200.0,  -9.5, 4.2], look: [160.5, 16.8, 3.4], fov: 55 },
        ],
      },
      {
        // Act II · Shot 9 (3.4s): Radiant Golden Sunburst over mountain pass behind Raj Niwas Palace
        id: '09-raj-niwas-golden-sunburst',
        dur: 3.4,
        grade: 'golden',
        clockRange: [15.55, 16.05],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        simOffset: 48.0,
        simSpeed: 1.45,
        mood: 'golden',
        wps: [
          { f: 0.0, pos: [ -3.0, -69.0, 5.1], look: [-48.0, -97.0, 3.0], fov: 56 },
          { f: 1.0, pos: [-18.5, -80.5, 3.8], look: [-48.5, -96.5, 2.5], fov: 55 },
        ],
      },
      {
        // Act II · Shot 10 (4.0s): Iconic Via del Tramonto sunset-rain promenade reveal!
        id: '10-via-del-tramonto-sunset-rain',
        dur: 4.0,
        grade: 'sunset',
        clockRange: [18.8, 19.3],
        rainRange: [0.95, 0.78],
        snow: false,
        glacier: false,
        simOffset: 56.0,
        simSpeed: 1.35,
        mood: 'sunset',
        wps: [
          { f: 0.0,  pos: [-16.8,  -8.0, 1.54], look: [-20.0, -50.0, 2.70], fov: 59 },
          { f: 0.52, pos: [-17.6, -14.2, 1.72], look: [-26.5, -64.0, 2.80], fov: 58 },
          { f: 1.0,  pos: [-18.6, -20.2, 1.94], look: [-35.5, -82.0, 2.92], fov: 56 },
        ],
      },
      {
        // Act II · Shot 11 (4.2s): GLACIER MODE AURORA BOREALIS CLIMAX!
        id: '11-aurora-glacier-climax',
        dur: 4.2,
        grade: 'aurora',
        clockRange: [21.8, 22.0],
        rainRange: [0.0, 0.0],
        snow: true,
        glacier: true,
        simOffset: 68.0,
        simSpeed: 1.9,
        mood: 'aurora',
        wps: [
          { f: 0.0, pos: [-14.0, -46.0, 4.6], look: [-46.0, -140.0, 15.0], fov: 58 },
          { f: 1.0, pos: [-21.0, -43.8, 6.8], look: [-46.0, -149.0, 22.5], fov: 60 },
        ],
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 34.0, gain: 0.36, fadeIn: 0.4, fadeOut: 1.2, loop: true },
      { file: 'aare_rapids.ogg', start: 0.0,  end: 4.2,  gain: 0.44, fadeIn: 0.25, fadeOut: 0.8, loop: true },
      { file: 'shore_lap.ogg',   start: 3.4,  end: 29.8, gain: 0.42, fadeIn: 0.6, fadeOut: 0.9, loop: true },
      { file: 'rain_bed.ogg',    start: 25.6, end: 30.2, gain: 0.66, fadeIn: 0.35, fadeOut: 0.7, loop: true },
      { file: 'valley_bell.ogg', start: 0.4,  end: 3.8,  gain: 0.38, fadeIn: 0.05, fadeOut: 0.8, loop: false },
      { file: 'valley_bell.ogg', start: 29.9, end: 33.6, gain: 0.48, fadeIn: 0.05, fadeOut: 0.9, loop: false },
    ],
  },

  {
    id: '4k-short-connected-diwali-journey',
    kind: 'short',
    hardCuts: true,
    spline: true,
    motionGraphics: false,
    keyframeSamples: 12,
    title: '72s 4K Vertical Continuous One-Take · Connected Diwali Lake City (Raj Niwas <-> Villa Aurelia)',
    shots: [
      {
        id: '01-connected-one-take-diwali',
        dur: 72.0,
        grade: 'dusk',
        clockRange: [19.48, 19.88],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: true,
        simOffset: 4.0,
        simSpeed: 1.45,
        mood: 'golden',
        wps: [
          // 1. Open right beside glowing Raj Niwas Mahal in full Diwali Mode (floating lake diyas, jhalaar lights, sky lanterns, fireworks!)
          { f: 0.000, pos: [-16.0,  -75.0,  4.4], look: [-46.0,  -96.0,  3.8], fov: 56 },
          { f: 0.070, pos: [-22.5,  -85.0,  5.6], look: [-46.0,  -96.0,  4.2], fov: 56 },
          // 2. Sweep gracefully out across Lago Sereno, turning north to reveal YOUR flagship Villa Aurelia Bungalow from the lake!
          { f: 0.138, pos: [-21.0,  -94.0,  7.4], look: [-18.0,  -56.0,  3.4], fov: 56 },
          { f: 0.205, pos: [-16.0,  -72.0,  5.6], look: [  7.5,    2.0,  3.2], fov: 54 },
          // 3. Glide across the diya-lit mirror lake straight up to Villa Aurelia's front lawn, terracotta hex driveway & bougainvillea pergola!
          { f: 0.280, pos: [-12.5,  -33.0,  6.4], look: [  8.5,    4.5,  3.1], fov: 54 },
          { f: 0.342, pos: [ -5.6,  -17.8,  2.7], look: [  8.2,    3.8,  2.3], fov: 56 },
          { f: 0.395, pos: [  2.6,  -13.8,  1.88],look: [  6.8,    2.2,  2.1], fov: 58 },
          // 4. Step out from your bungalow's front garden onto the open diya-lined promenade (100% clear of sakura!) -> North Grand Bridge
          { f: 0.445, pos: [  8.2,  -17.8,  1.92],look: [  8.8,  -62.0,  2.8], fov: 58 },
          { f: 0.495, pos: [ 10.0,  -21.2,  2.02],look: [ 10.0,  -58.0,  2.7], fov: 57 },
          // 5. Walk straight onto North Grand Arched Bridge over floating Diwali lake diyas!
          { f: 0.535, pos: [ 10.0,  -24.5,  2.20],look: [ 10.0,  -60.0,  2.6], fov: 56 },
          { f: 0.590, pos: [ 10.0,  -39.5,  3.15],look: [  6.2,  -74.0,  2.4], fov: 56 },
          // 6. Descend onto Isola dei Fiori Lotus Walk curving past the illuminated pavilion toward Rajpath Setu!
          { f: 0.645, pos: [  9.2,  -57.2,  1.78],look: [  2.2,  -76.0,  2.2], fov: 56 },
          { f: 0.695, pos: [  2.6,  -70.0,  1.68],look: [-14.0,  -88.0,  2.7], fov: 56 },
          { f: 0.740, pos: [ -2.0,  -81.2,  1.72],look: [-28.0,  -95.0,  3.0], fov: 56 },
          // 7. Cross curved Makrana-marble Rajpath Setu Royal Causeway straight toward Raj Niwas East Torana Gate!
          { f: 0.785, pos: [-10.0,  -88.8,  2.95],look: [-38.0,  -95.5,  3.2], fov: 56 },
          { f: 0.825, pos: [-17.5,  -93.5,  3.35],look: [-46.0,  -96.0,  3.0], fov: 56 },
          { f: 0.865, pos: [-28.0,  -95.0,  2.26],look: [-49.0,  -96.1,  2.4], fov: 57 },
          // 8. Glide right through the open East Torana Archway into Raj Niwas Makrana Marble Courtyard & Lotus Reflecting Pool!
          { f: 0.900, pos: [-35.8,  -95.3,  2.24],look: [-51.0,  -96.2,  2.2], fov: 58 },
          // 9. Soar up over the glowing central Lotus Dome & chhatris to unveil the ENTIRE connected Diwali city, bridges & fireworks!
          { f: 0.948, pos: [-44.0, -106.0, 16.5], look: [-18.0,  -64.0,  3.6], fov: 56 },
          { f: 1.000, pos: [-84.0, -154.0, 36.5], look: [  2.0,  -34.0,  3.4], fov: 54 },
        ],
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 72.0, gain: 0.34, fadeIn: 0.8, fadeOut: 1.8, loop: true },
      { file: 'shore_lap.ogg',   start: 0.0,  end: 72.0, gain: 0.44, fadeIn: 0.8, fadeOut: 1.8, loop: true },
      { file: 'valley_bell.ogg', start: 0.8,  end: 4.5,  gain: 0.44, fadeIn: 0.05, fadeOut: 1.0, loop: false },
      { file: 'valley_bell.ogg', start: 26.0, end: 29.8, gain: 0.38, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 56.0, end: 59.8, gain: 0.42, fadeIn: 0.05, fadeOut: 1.0, loop: false },
      { file: 'valley_bell.ogg', start: 67.2, end: 71.2, gain: 0.48, fadeIn: 0.05, fadeOut: 1.1, loop: false },
    ],
  },

  {
    id: '4k-short-santorini-to-lugano-golden',
    kind: 'short',
    spline: true,
    motionGraphics: false,
    title: '64s 4K Vertical Short · Santorini Alley, Villa Aurelia Pergola, Lugano Tulips & Golden Glacier',
    shots: [
      {
        // Act 1 (11.0s): Full winding Santorini whitewashed blue-shutter & bougainvillea alley walk emerging to golden Raj Niwas & peaks!
        id: '01-santorini-alley-full-walk',
        dur: 11.0,
        grade: 'golden',
        clockRange: [15.4, 15.8],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 4.0,
        simSpeed: 1.35,
        mood: 'golden',
        wps: [
          { f: 0.00, pos: [-19.4,  10.2, 1.62], look: [-17.5,  -4.0, 1.85], fov: 60 },
          { f: 0.25, pos: [-17.8,   4.8, 1.60], look: [-16.2,  -8.0, 1.85], fov: 60 },
          { f: 0.50, pos: [-16.1,  -2.2, 1.60], look: [-16.6, -18.0, 2.00], fov: 59 },
          { f: 0.76, pos: [-16.7, -10.8, 1.62], look: [-22.0, -56.0, 2.75], fov: 58 },
          { f: 1.00, pos: [-17.9, -18.8, 1.80], look: [-38.0, -88.0, 3.20], fov: 56 },
        ],
      },
      {
        // Act 2 (10.0s): Villa Aurelia outward front lawn & veranda glide straight out underneath the magenta bougainvillea pergola tunnel!
        id: '02-villa-veranda-to-pergola-tunnel',
        dur: 10.0,
        grade: 'golden',
        clockRange: [15.5, 15.8],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 16.0,
        simSpeed: 1.3,
        mood: 'golden',
        wps: [
          { f: 0.00, pos: [7.6,  -3.6, 1.78], look: [ 6.2, -32.0, 2.6], fov: 58 },
          { f: 0.38, pos: [2.6,  -5.2, 1.72], look: [ 2.6, -28.0, 2.4], fov: 58 },
          { f: 0.75, pos: [2.6, -12.4, 1.74], look: [ 2.6, -42.0, 2.6], fov: 58 },
          { f: 1.00, pos: [2.6, -18.4, 1.82], look: [ 2.6, -68.0, 3.4], fov: 56 },
        ],
      },
      {
        // Act 3 (10.0s): Iconic Reverse North Grand Bridge return gliding straight back toward Villa Aurelia, sakura shore & Alps!
        id: '03-reverse-bridge-to-villa-aurelia',
        dur: 10.0,
        grade: 'day',
        clockRange: [14.4, 14.9],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 26.0,
        simSpeed: 1.4,
        mood: 'day',
        wps: [
          { f: 0.00, pos: [10.0, -55.0, 1.88], look: [7.5,  2.0, 3.6], fov: 56 },
          { f: 0.48, pos: [10.0, -39.5, 3.12], look: [6.8,  2.5, 3.2], fov: 56 },
          { f: 1.00, pos: [10.0, -23.0, 2.02], look: [5.5,  3.2, 2.9], fov: 56 },
        ],
      },
      {
        // Act 4 (11.0s): Westward golden promenade past Bellagio Fountain Piazza into Lugano Tulip Promenade & lakeside railings!
        id: '04-bellagio-to-lugano-tulip-promenade',
        dur: 11.0,
        grade: 'golden',
        clockRange: [15.1, 15.5],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 38.0,
        simSpeed: 1.35,
        mood: 'golden',
        wps: [
          { f: 0.00, pos: [ -54.0, -20.2, 2.15], look: [ -98.0, -24.0, 3.0], fov: 56 },
          { f: 0.45, pos: [ -86.0, -20.6, 2.05], look: [-120.0, -26.0, 3.2], fov: 56 },
          { f: 1.00, pos: [-107.0, -21.2, 2.10], look: [-144.0, -34.0, 4.0], fov: 55 },
        ],
      },
      {
        // Act 5 (11.0s): Raj Niwas Mahal Open Upper Rooftop Chhatri Terrace golden panorama overlooking Lago Sereno & Villa Aurelia!
        id: '05-raj-niwas-rooftop-chhatri-golden',
        dur: 11.0,
        grade: 'golden',
        clockRange: [15.4, 15.9],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: true,
        simOffset: 50.0,
        simSpeed: 1.35,
        mood: 'golden',
        wps: [
          { f: 0.00, pos: [-37.2, -101.4, 8.68], look: [-22.0, -64.0, 4.2], fov: 58 },
          { f: 0.50, pos: [-45.6, -102.0, 8.68], look: [ -8.0, -40.0, 3.8], fov: 58 },
          { f: 1.00, pos: [-54.2, -102.5, 8.68], look: [  4.0, -18.0, 3.6], fov: 56 },
        ],
      },
      {
        // Act 6 (11.0s): Golden Daylight Glacier Mode Finale across snowy frozen Lago Sereno & Pietra Dura Rajpath Setu!
        id: '06-golden-glacier-rajpath-finale',
        dur: 11.0,
        grade: 'golden',
        clockRange: [15.6, 16.0],
        rainRange: [0.0, 0.0],
        snow: true,
        glacier: true,
        diwali: true,
        simOffset: 64.0,
        simSpeed: 1.45,
        mood: 'golden',
        wps: [
          { f: 0.00, pos: [ -1.5, -80.5, 2.45], look: [-34.0, -95.2, 2.4], fov: 58 },
          { f: 0.50, pos: [-14.5, -92.0, 3.70], look: [-46.0, -96.0, 2.4], fov: 57 },
          { f: 1.00, pos: [-26.5, -94.8, 2.65], look: [-48.0, -96.0, 2.4], fov: 56 },
        ],
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 64.0, gain: 0.35, fadeIn: 0.7, fadeOut: 1.6, loop: true },
      { file: 'shore_lap.ogg',   start: 0.0,  end: 53.5, gain: 0.42, fadeIn: 0.7, fadeOut: 1.4, loop: true },
      { file: 'valley_bell.ogg', start: 0.7,  end: 4.3,  gain: 0.38, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 42.5, end: 46.2, gain: 0.40, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 58.2, end: 62.2, gain: 0.46, fadeIn: 0.05, fadeOut: 1.0, loop: false },
    ],
  },

  {
    id: '4k-short-palace-sanctuary-diwali',
    kind: 'short',
    spline: true,
    motionGraphics: false,
    title: '68s 4K Vertical Short · Inside Raj Niwas Darbar Hall, Turquoise Lotus Pool, Pergola & Lantern Alley',
    shots: [
      {
        // Act 1 (11.0s): Inside Raj Niwas Grand Darbar Hall — crimson carpet, jhumar chandeliers, coffered rosewood & Sheesh Mahal!
        id: '01-inside-darbar-hall-sheesh-mahal',
        dur: 11.0,
        grade: 'dusk',
        clockRange: [19.5, 19.7],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: true,
        simOffset: 4.0,
        simSpeed: 1.35,
        mood: 'golden',
        wps: [
          { f: 0.00, pos: [-56.2, -103.3, 2.08], look: [-41.0, -102.4, 2.25], fov: 62 },
          { f: 0.55, pos: [-49.2, -102.9, 2.10], look: [-40.0, -102.3, 2.20], fov: 62 },
          { f: 1.00, pos: [-42.2, -102.4, 2.12], look: [-39.5,  -97.5, 2.20], fov: 62 },
        ],
      },
      {
        // Act 2 (12.0s): Raj Niwas Glowing Turquoise Lotus Reflecting Pool Courtyard with diyas, marigold torans & sky lanterns!
        id: '02-turquoise-lotus-pool-courtyard',
        dur: 12.0,
        grade: 'dusk',
        clockRange: [19.55, 19.75],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: true,
        simOffset: 16.0,
        simSpeed: 1.45,
        mood: 'golden',
        wps: [
          { f: 0.00, pos: [-35.2, -95.4, 2.22], look: [-53.0, -96.4, 2.15], fov: 60 },
          { f: 0.52, pos: [-37.6, -91.8, 2.38], look: [-52.0, -96.8, 2.05], fov: 60 },
          { f: 1.00, pos: [-44.8, -91.4, 2.42], look: [-52.5, -97.6, 2.35], fov: 60 },
        ],
      },
      {
        // Act 3 (11.0s): Raj Niwas Upper Rooftop Chhatri Terrace Diwali Night Panorama overlooking Lago Sereno & Villa Aurelia!
        id: '03-rooftop-chhatri-diwali-panorama',
        dur: 11.0,
        grade: 'dusk',
        clockRange: [19.65, 19.82],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: true,
        simOffset: 28.0,
        simSpeed: 1.45,
        mood: 'golden',
        wps: [
          { f: 0.00, pos: [-36.8, -101.4, 8.68], look: [-22.0, -64.0, 4.4], fov: 58 },
          { f: 0.52, pos: [-45.6, -102.0, 8.68], look: [ -6.0, -38.0, 3.8], fov: 58 },
          { f: 1.00, pos: [-54.0, -102.5, 8.68], look: [  5.0, -16.0, 3.6], fov: 56 },
        ],
      },
      {
        // Act 4 (11.0s): Connected Diwali Return Walk along Isola Lotus Walk & North Grand Bridge straight back to Villa Aurelia!
        id: '04-diwali-return-bridge-to-bungalow',
        dur: 11.0,
        grade: 'dusk',
        clockRange: [19.70, 19.85],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: true,
        simOffset: 40.0,
        simSpeed: 1.45,
        mood: 'golden',
        wps: [
          { f: 0.00, pos: [ 3.2, -68.5, 1.72], look: [ 9.5, -52.0, 2.6], fov: 58 },
          { f: 0.36, pos: [ 9.6, -56.2, 1.85], look: [ 9.2, -26.0, 3.0], fov: 58 },
          { f: 0.70, pos: [10.0, -39.5, 3.12], look: [ 6.8,   1.0, 3.1], fov: 56 },
          { f: 1.00, pos: [10.0, -23.2, 2.02], look: [ 5.5,   3.0, 2.8], fov: 56 },
        ],
      },
      {
        // Act 5 (11.0s): Entering Villa Aurelia's Diwali Bougainvillea Pergola Tunnel straight onto the cozy illuminated timber veranda!
        id: '05-villa-diwali-pergola-and-veranda',
        dur: 11.0,
        grade: 'dusk',
        clockRange: [19.72, 19.86],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: true,
        simOffset: 52.0,
        simSpeed: 1.35,
        mood: 'golden',
        wps: [
          { f: 0.00, pos: [2.6, -17.5, 1.76], look: [ 2.6,   1.5, 2.1], fov: 58 },
          { f: 0.50, pos: [2.6,  -8.2, 1.74], look: [ 2.8,   2.0, 2.0], fov: 58 },
          { f: 0.82, pos: [3.2,  -3.2, 1.74], look: [ 1.2,  -9.5, 1.9], fov: 60 },
          { f: 1.00, pos: [4.2,  -2.2, 1.76], look: [-4.0, -14.5, 2.0], fov: 60 },
        ],
      },
      {
        // Act 6 (12.0s): Midnight Lantern Walk through Santorini Alley (Via del Tramonto) emerging to Bellagio Piazza & Diwali Fireworks!
        id: '06-lantern-santorini-alley-to-fireworks',
        dur: 12.0,
        grade: 'dusk',
        clockRange: [19.78, 19.95],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: true,
        simOffset: 66.0,
        simSpeed: 1.5,
        mood: 'golden',
        wps: [
          { f: 0.00, pos: [-19.4,  10.2, 1.60], look: [-17.5,  -4.0, 1.85], fov: 60 },
          { f: 0.28, pos: [-17.6,   4.2, 1.60], look: [-16.2,  -8.5, 1.85], fov: 60 },
          { f: 0.56, pos: [-16.1,  -2.8, 1.60], look: [-16.8, -19.0, 2.05], fov: 59 },
          { f: 0.80, pos: [-16.8, -11.4, 1.64], look: [-28.0, -68.0, 3.20], fov: 58 },
          { f: 1.00, pos: [-18.2, -19.6, 1.92], look: [-42.0, -96.0, 5.60], fov: 58 },
        ],
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 68.0, gain: 0.34, fadeIn: 0.8, fadeOut: 1.8, loop: true },
      { file: 'shore_lap.ogg',   start: 0.0,  end: 68.0, gain: 0.42, fadeIn: 0.8, fadeOut: 1.8, loop: true },
      { file: 'valley_bell.ogg', start: 0.8,  end: 4.5,  gain: 0.44, fadeIn: 0.05, fadeOut: 1.0, loop: false },
      { file: 'valley_bell.ogg', start: 23.2, end: 26.8, gain: 0.40, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 45.2, end: 48.8, gain: 0.38, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 62.5, end: 66.8, gain: 0.48, fadeIn: 0.05, fadeOut: 1.2, loop: false },
    ],
  },

  {
    id: '4k-short-golden-new-horizons',
    kind: 'short',
    spline: true,
    continuousMotion: true,
    alpineColorPop: true,
    motionGraphics: false,
    title: '72s 4K Vertical Golden Hour Short · Latest New Horizons (Pebble-Cove Furnished Bungalow, Kyoto Autumn Road, Alpine Cottages, Pagoda & Villa Aurelia)',
    shots: [
      {
        // Ch 1 (8.0s): Grand Twin-Lakes Golden Aerial Descent over the upgraded city, 3D meadow grass & alpine basin
        id: '01-twin-lakes-golden-aerial',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.10, 15.35],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 2.0,
        simSpeed: 1.4,
        mood: 'golden',
        placeName: 'Villa Lago',
        wps: [
          { f: 0.00, pos: [-112.0, -172.0, 74.0], look: [10.0, -16.0, 2.0], fov: 56 },
          { f: 0.50, pos: [ -76.0, -142.0, 52.0], look: [16.0, -12.0, 2.2], fov: 56 },
          { f: 1.00, pos: [ -42.0, -114.0, 34.0], look: [20.0,  -8.0, 2.4], fov: 56 },
        ],
      },
      {
        // Ch 2 (8.0s): BRAND-NEW Enterable Pebble-Cove Furnished Bungalow Exterior & Crystal Pebble Cove (v-ne-4)
        id: '02-pebble-cove-bungalow-exterior',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.20, 15.45],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 12.0,
        simSpeed: 1.4,
        mood: 'golden',
        placeName: 'Spiaggia di Cristallo',
        wps: [
          { f: 0.00, pos: [119.8, -36.0, 3.85], look: [143.0, -28.0, 2.55], fov: 57 },
          { f: 0.50, pos: [125.4, -38.8, 2.75], look: [142.8, -28.2, 2.35], fov: 57 },
          { f: 1.00, pos: [131.2, -41.2, 2.15], look: [142.4, -28.5, 2.20], fov: 58 },
        ],
      },
      {
        // Ch 3 (8.0s): BRAND-NEW Inside the Furnished Pebble-Cove Bungalow gliding out across living lounge & verandah to golden Lago Sereno!
        id: '03-pebble-cove-bungalow-interior',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.35, 15.60],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 22.0,
        simSpeed: 1.35,
        mood: 'golden',
        placeName: 'Pebble-Cove Sanctuary',
        wps: [
          { f: 0.00, pos: [144.2, -22.6, 1.56], look: [138.6, -31.0, 1.44], fov: 62 },
          { f: 0.42, pos: [141.8, -26.8, 1.50], look: [132.5, -36.8, 1.50], fov: 61 },
          { f: 0.76, pos: [139.6, -30.4, 1.46], look: [123.0, -44.0, 1.70], fov: 60 },
          { f: 1.00, pos: [136.6, -33.8, 1.52], look: [112.0, -53.0, 2.25], fov: 58 },
        ],
      },
      {
        // Ch 4 (8.0s): BRAND-NEW Kyoto Momiji Japanese Autumn Fall Road (crimson & golden maple canopy tunnel!)
        id: '04-kyoto-autumn-maple-road',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.35, 15.62],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 32.0,
        simSpeed: 1.4,
        mood: 'golden',
        placeName: 'Momiji Autumn Road',
        wps: [
          { f: 0.00, pos: [132.2, 11.0, 2.15], look: [133.2, 34.0, 2.65], fov: 58 },
          { f: 0.50, pos: [132.6, 22.5, 2.20], look: [133.2, 46.0, 2.75], fov: 58 },
          { f: 1.00, pos: [132.8, 34.0, 2.28], look: [133.0, 56.0, 2.85], fov: 58 },
        ],
      },
      {
        // Ch 5 (8.0s): Bhojtal Royal Ghat & Surya Mahal Sandstone Chhatris + distant Alpine lake villages in golden sun
        id: '05-bhojtal-surya-mahal-golden',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.05, 15.32],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 42.0,
        simSpeed: 1.4,
        mood: 'golden',
        placeName: 'Surya Mahal',
        wps: [
          { f: 0.00, pos: [222.0, -25.0, 5.50], look: [164.0, 17.5, 4.10], fov: 56 },
          { f: 0.50, pos: [210.0, -18.5, 4.70], look: [162.0, 18.5, 3.95], fov: 56 },
          { f: 1.00, pos: [198.0, -12.5, 4.10], look: [160.0, 19.5, 3.80], fov: 56 },
        ],
      },
      {
        // Ch 6 (8.0s): BRAND-NEW Winter-Special Alpine Wooden Luxury Cottages & Ornate Arched East Aare Stone-and-Iron Bridge!
        id: '06-alpine-cottages-east-aare-golden',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.25, 15.52],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 52.0,
        simSpeed: 1.45,
        mood: 'golden',
        placeName: 'Fiume Aare',
        wps: [
          { f: 0.00, pos: [179.0, -84.0, 5.80], look: [158.0, -92.0, 3.80], fov: 56 },
          { f: 0.52, pos: [176.5, -67.0, 5.40], look: [163.0, -56.0, 2.80], fov: 56 },
          { f: 1.00, pos: [174.0, -56.0, 4.60], look: [162.0, -42.0, 2.30], fov: 56 },
        ],
      },
      {
        // Ch 7 (8.0s): Arashiyama Towering Emerald Bamboo Cathedral glowing in golden afternoon sunrays
        id: '07-arashiyama-bamboo-cathedral-golden',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.15, 15.42],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 62.0,
        simSpeed: 1.4,
        mood: 'golden',
        placeName: 'Sentiero di Bambù',
        wps: [
          { f: 0.00, pos: [91.4, 48.0, 1.80], look: [91.2, 68.0, 3.40], fov: 59 },
          { f: 0.50, pos: [91.4, 59.5, 1.92], look: [89.6, 78.0, 3.65], fov: 59 },
          { f: 1.00, pos: [89.6, 71.0, 2.05], look: [82.0, 86.0, 3.85], fov: 59 },
        ],
      },
      {
        // Ch 8 (8.0s): Punta Bellagio Grand Conservatory, Varenna Pier & Riva Boat on golden Lago Sereno
        id: '08-varenna-pier-conservatory-golden',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.25, 15.55],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 72.0,
        simSpeed: 1.45,
        mood: 'golden',
        placeName: 'Punta Bellagio',
        wps: [
          { f: 0.00, pos: [-26.0, -68.5, 4.40], look: [-70.0, -48.5, 2.85], fov: 56 },
          { f: 0.50, pos: [-36.0, -64.0, 3.60], look: [-71.0, -48.5, 2.75], fov: 56 },
          { f: 1.00, pos: [-46.0, -59.5, 2.95], look: [-72.0, -48.5, 2.65], fov: 57 },
        ],
      },
      {
        // Ch 9 (8.0s): Latest Upgraded Villa Aurelia Flagship Bungalow — 3D meadow grass, pergola & golden veranda finale!
        id: '09-villa-aurelia-latest-golden-finale',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.45, 15.85],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 82.0,
        simSpeed: 1.35,
        mood: 'golden',
        placeName: 'Villa Aurelia',
        wps: [
          { f: 0.00, pos: [-13.0, -24.5, 5.80], look: [9.0, 5.2, 3.00], fov: 55 },
          { f: 0.50, pos: [ -5.6, -18.8, 3.10], look: [8.6, 4.5, 2.65], fov: 56 },
          { f: 1.00, pos: [  1.6, -15.6, 1.95], look: [8.4, 4.2, 2.40], fov: 57 },
        ],
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 72.0, gain: 0.36, fadeIn: 0.8, fadeOut: 1.8, loop: true },
      { file: 'shore_lap.ogg',   start: 0.0,  end: 72.0, gain: 0.42, fadeIn: 0.8, fadeOut: 1.8, loop: true },
      { file: 'valley_bell.ogg', start: 0.8,  end: 4.4,  gain: 0.42, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 24.4, end: 28.0, gain: 0.36, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 48.4, end: 52.0, gain: 0.36, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 65.5, end: 70.5, gain: 0.46, fadeIn: 0.05, fadeOut: 1.2, loop: false },
    ],
  },

  {
    id: '4k-short-golden-grand-circuit',
    kind: 'short',
    spline: true,
    continuousMotion: true,
    alpineColorPop: true,
    motionGraphics: false,
    title: '72s 4K Vertical Golden Hour Short · Grand Waterfront Circuit (Mirror Peak, Cypress Islets, Raj Niwas, Terrazza Infinito, Varenna, Lugano Tulips, Wisteria Villa, Höhematte Fountain & Scala Blu)',
    shots: [
      {
        // Ch 1 (8.0s): Kawaguchiko Mirror Peak & Lago Sereno 4-Wave Gerstner Golden Reflection
        id: '01-kawaguchiko-golden-mirror',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.25, 15.60],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 4.0,
        simSpeed: 1.65,
        mood: 'golden',
        placeName: 'Lago Sereno',
        wps: [
          { f: 0.00, pos: [36.0, -26.8, 2.25], look: [16.0, -250.0, 14.0], fov: 56 },
          { f: 0.50, pos: [30.0, -29.2, 2.55], look: [ 9.0, -240.0, 12.2], fov: 56 },
          { f: 1.00, pos: [23.5, -31.8, 2.85], look: [ 2.0, -228.0, 10.6], fov: 56 },
        ],
      },
      {
        // Ch 2 (8.0s): Turquoise Cypress Islets & Arched Stone Bridges looking WEST across golden Lago Sereno toward Villa Aurelia & Raj Niwas!
        id: '02-grand-lake-descent-cypress',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.10, 15.38],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 14.0,
        simSpeed: 1.5,
        mood: 'golden',
        placeName: 'Isole Cipressi',
        wps: [
          { f: 0.00, pos: [108.0, -76.0, 9.60], look: [10.0, -56.0, 2.80], fov: 56 },
          { f: 0.50, pos: [ 92.0, -70.0, 7.20], look: [ 6.0, -54.0, 2.65], fov: 56 },
          { f: 1.00, pos: [ 76.0, -64.0, 5.40], look: [ 2.0, -52.0, 2.50], fov: 56 },
        ],
      },
      {
        // Ch 3 (8.0s): Raj Niwas · Taj Lake Palace in PURE Golden Hour Daylight (Zero Diwali!)
        id: '03-raj-niwas-golden-sunlight',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.40, 15.72],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 24.0,
        simSpeed: 1.4,
        mood: 'golden',
        placeName: 'Raj Niwas',
        wps: [
          { f: 0.00, pos: [ -2.0, -68.0, 5.20], look: [-48.0, -97.0, 3.10], fov: 56 },
          { f: 0.50, pos: [-11.5, -75.5, 4.35], look: [-48.0, -97.0, 2.80], fov: 56 },
          { f: 1.00, pos: [-21.5, -83.0, 3.55], look: [-48.5, -96.5, 2.50], fov: 56 },
        ],
      },
      {
        // Ch 4 (8.0s): Lake Garda Ancient Cloud-Pruned Olive Tree & Golden Lakeside Promenade!
        id: '04-garda-olive-promenade-golden',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.20, 15.48],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 34.0,
        simSpeed: 1.4,
        mood: 'golden',
        placeName: 'Passeggiata Garda',
        wps: [
          { f: 0.00, pos: [70.5, -19.5, 2.55], look: [12.0, -18.0, 3.55], fov: 57 },
          { f: 0.50, pos: [56.0, -19.2, 2.45], look: [ 8.0, -17.5, 3.40], fov: 57 },
          { f: 1.00, pos: [41.5, -19.0, 2.40], look: [ 4.0, -17.0, 3.25], fov: 57 },
        ],
      },
      {
        // Ch 5 (8.0s): Lugano Waterfront Promenade & BRAND-NEW Winter-Special Alpine Wooden Luxury Cottages!
        id: '05-lugano-tulips-jetty-golden',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.20, 15.48],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 44.0,
        simSpeed: 1.45,
        mood: 'golden',
        placeName: 'Lungolago Lugano',
        wps: [
          { f: 0.00, pos: [ -98.0, -21.8, 3.45], look: [-152.0, -49.0, 4.40], fov: 56 },
          { f: 0.50, pos: [-112.0, -24.8, 3.45], look: [-158.0, -53.0, 4.30], fov: 56 },
          { f: 1.00, pos: [-126.0, -28.8, 3.45], look: [-164.0, -57.0, 4.20], fov: 56 },
        ],
      },
      {
        // Ch 6 (8.0s): Ponte dei Fiori & Cascading Purple Wisteria Villa in Golden Afternoon Sun
        id: '06-ponte-fiori-wisteria-golden',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.30, 15.58],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 54.0,
        simSpeed: 1.4,
        mood: 'golden',
        placeName: 'Ponte dei Fiori',
        wps: [
          { f: 0.00, pos: [-120.5, -92.5, 3.65], look: [-140.5, -62.5, 2.95], fov: 56 },
          { f: 0.50, pos: [-123.6, -86.2, 3.15], look: [-140.0, -61.5, 2.75], fov: 56 },
          { f: 1.00, pos: [-127.0, -80.2, 2.75], look: [-139.2, -60.0, 2.65], fov: 57 },
        ],
      },
      {
        // Ch 7 (8.0s): Interlaken Höhematte Curved Tiered Turquoise Park Fountain & Wildflower Stone Wall!
        id: '07-hohematte-turquoise-fountain-golden',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.10, 15.38],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 64.0,
        simSpeed: 1.5,
        mood: 'golden',
        placeName: 'Höhematte Park',
        wps: [
          { f: 0.00, pos: [ 1.8, -157.4, 2.35], look: [16.8, -147.6, 1.45], fov: 56 },
          { f: 0.50, pos: [ 4.8, -155.4, 2.15], look: [16.8, -147.4, 1.38], fov: 56 },
          { f: 1.00, pos: [ 8.0, -153.8, 1.98], look: [16.6, -147.2, 1.32], fov: 57 },
        ],
      },
      {
        // Ch 8 (8.0s): Via del Tramonto Golden Santorini Alley emerging to sun-drenched Lago Sereno & Raj Niwas!
        id: '08-via-tramonto-santorini-golden',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.50, 15.80],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 74.0,
        simSpeed: 1.4,
        mood: 'golden',
        placeName: 'Via del Tramonto',
        wps: [
          { f: 0.00, pos: [-16.6,  -5.6, 1.52], look: [-18.2, -46.0, 2.55], fov: 59 },
          { f: 0.45, pos: [-17.1, -12.0, 1.65], look: [-24.5, -62.0, 2.72], fov: 58 },
          { f: 1.00, pos: [-18.6, -20.8, 1.98], look: [-38.0, -88.0, 3.10], fov: 57 },
        ],
      },
      {
        // Ch 9 (8.0s): Santorini Scala Blu Curved Terraces & Cyan Infinity Plunge Pools in Radiant Golden Hour!
        id: '09-scala-blu-golden-finale',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.55, 15.95],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 84.0,
        simSpeed: 1.45,
        mood: 'golden',
        placeName: 'Scala Blu',
        wps: [
          { f: 0.00, pos: [135.4, -120.2, 6.15], look: [162.0, -140.0, 2.05], fov: 58 },
          { f: 0.50, pos: [139.6, -123.4, 5.10], look: [165.0, -142.0, 2.20], fov: 58 },
          { f: 1.00, pos: [144.2, -126.8, 4.10], look: [168.5, -144.5, 2.35], fov: 58 },
        ],
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 72.0, gain: 0.36, fadeIn: 0.8, fadeOut: 1.8, loop: true },
      { file: 'shore_lap.ogg',   start: 0.0,  end: 72.0, gain: 0.44, fadeIn: 0.8, fadeOut: 1.8, loop: true },
      { file: 'valley_bell.ogg', start: 0.8,  end: 4.4,  gain: 0.42, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 24.4, end: 28.0, gain: 0.38, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 48.4, end: 52.0, gain: 0.36, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 65.5, end: 70.5, gain: 0.46, fadeIn: 0.05, fadeOut: 1.2, loop: false },
    ],
  },

  {
    id: '4k-short-six-signature-connected',
    kind: 'short',
    spline: true,
    continuousMotion: true,
    alpineColorPop: true,
    motionGraphics: false,
    santoriniPaver: 'red',
    title: '74s 4K Vertical Golden Hour Short · 6 Signature Connected Scenes (Bird\'s-Eye Town, Central Bungalow, Blue-White Alley on Red Path, Bungalow->Raj Niwas Bridge Path, Corner Raj Niwas & New Red Autumn Road -> New Pebble-Cove Bungalow)',
    shots: [
      {
        // Scene 1 (10.0s): Bird's-Eye View descending into the single connected golden-hour lake town!
        id: '01-birds-eye-connected-town',
        dur: 10.0,
        grade: 'golden',
        clockRange: [15.10, 15.38],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 2.0,
        simSpeed: 1.4,
        mood: 'golden',
        placeName: 'Villa Lago',
        keyframeFracs: [0.25, 0.78],
        wps: [
          { f: 0.00, pos: [-96.0, -162.0, 68.0], look: [12.0, -20.0, 2.2], fov: 56 },
          { f: 0.50, pos: [-64.0, -134.0, 46.0], look: [10.0, -16.0, 2.4], fov: 56 },
          { f: 1.00, pos: [-36.0, -106.0, 28.0], look: [ 8.0, -12.0, 2.6], fov: 56 },
        ],
      },
      {
        // Scene 2 (11.0s): Central Flagship Bungalow (Villa Aurelia) — terracotta red driveway, bougainvillea pergola, 3D lawn & veranda!
        id: '02-central-bungalow-aurelia',
        dur: 11.0,
        grade: 'golden',
        clockRange: [15.30, 15.60],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 14.0,
        simSpeed: 1.35,
        mood: 'golden',
        placeName: 'Villa Aurelia',
        keyframeFracs: [0.15, 0.50, 0.85],
        wps: [
          { f: 0.00, pos: [-8.6, -20.0, 3.75], look: [8.8, 4.8, 2.85], fov: 56 },
          { f: 0.42, pos: [-4.4, -17.0, 2.48], look: [8.4, 4.3, 2.50], fov: 56 },
          { f: 0.78, pos: [-0.2, -14.8, 1.96], look: [7.6, 3.8, 2.32], fov: 57 },
          { f: 1.00, pos: [ 2.2, -12.4, 1.84], look: [6.4, 2.8, 2.15], fov: 58 },
        ],
      },
      {
        // Scene 3 (14.0s — SPECIAL EXTENDED ATTENTION): Blue-White Santorini Alley (Via del Tramonto) with NEW Red Path -> Lake & Raj Niwas!
        id: '03-blue-white-alley-red-path',
        dur: 14.0,
        grade: 'golden',
        clockRange: [15.38, 15.72],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 26.0,
        simSpeed: 1.35,
        mood: 'golden',
        placeName: 'Via del Tramonto',
        keyframeFracs: [0.12, 0.46, 0.86],
        wps: [
          { f: 0.00, pos: [-16.1,  -1.8, 1.56], look: [-16.8, -16.0, 1.78], fov: 60 },
          { f: 0.30, pos: [-16.2,  -6.4, 1.54], look: [-19.5, -44.0, 2.45], fov: 59 },
          { f: 0.62, pos: [-16.8, -12.2, 1.62], look: [-27.0, -66.0, 2.80], fov: 58 },
          { f: 0.84, pos: [-17.8, -17.8, 1.82], look: [-36.0, -86.0, 3.10], fov: 58 },
          { f: 1.00, pos: [-19.4, -22.0, 2.15], look: [-44.0, -96.0, 3.35], fov: 57 },
        ],
      },
      {
        // Scene 4 (13.0s): Connected Path from Central Bungalow -> NEW Upgraded North Grand Arch Bridge -> Isola dei Fiori -> Rajpath Setu -> Raj Niwas!
        id: '04-bungalow-to-raj-niwas-path',
        dur: 13.0,
        grade: 'golden',
        clockRange: [15.30, 15.62],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 42.0,
        simSpeed: 1.4,
        mood: 'golden',
        placeName: 'Rajpath Setu',
        keyframeFracs: [0.18, 0.52, 0.86],
        wps: [
          { f: 0.00, pos: [ 7.2, -18.8, 1.85], look: [ 10.0, -39.0, 2.35], fov: 58 },
          { f: 0.28, pos: [10.0, -28.0, 2.42], look: [  9.8, -56.0, 2.40], fov: 58 },
          { f: 0.54, pos: [10.0, -40.5, 3.10], look: [  4.5, -70.0, 2.55], fov: 58 },
          { f: 0.76, pos: [ 5.8, -62.5, 2.05], look: [ -8.0, -84.0, 2.65], fov: 58 },
          { f: 0.90, pos: [ 1.6, -74.0, 2.15], look: [-26.0, -92.0, 2.95], fov: 58 },
          { f: 1.00, pos: [-3.5, -83.2, 2.85], look: [-44.0, -96.5, 3.10], fov: 57 },
        ],
      },
      {
        // Scene 5 (10.0s): Corner Raj Niwas Mahal — most aesthetic NE corner golden sunburst & glassy lake mirror!
        id: '05-corner-raj-niwas-golden',
        dur: 10.0,
        grade: 'golden',
        clockRange: [15.45, 15.78],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 56.0,
        simSpeed: 1.4,
        mood: 'golden',
        placeName: 'Raj Niwas',
        keyframeFracs: [0.25, 0.75],
        wps: [
          { f: 0.00, pos: [ -2.5, -68.0, 5.05], look: [-48.0, -97.0, 3.10], fov: 56 },
          { f: 0.50, pos: [-12.0, -75.8, 4.25], look: [-48.0, -96.8, 2.85], fov: 56 },
          { f: 1.00, pos: [-22.5, -83.8, 3.45], look: [-48.5, -96.5, 2.60], fov: 56 },
        ],
      },
      {
        // Scene 6 (16.0s): NEW Red Kyoto Autumn Path (Momiji Road) rising smoothly over crimson maples straight into the NEW Furnished Pebble-Cove Bungalow!
        id: '06-new-red-path-to-new-bungalow',
        dur: 16.0,
        grade: 'golden',
        clockRange: [15.25, 15.65],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        simOffset: 68.0,
        simSpeed: 1.4,
        mood: 'golden',
        placeName: 'Pebble-Cove Sanctuary',
        keyframeFracs: [0.12, 0.34, 0.54, 0.76, 0.94],
        wps: [
          { f: 0.00, pos: [132.4,  28.5, 2.18], look: [133.4,   4.0, 2.40], fov: 58 },
          { f: 0.26, pos: [132.7,  17.5, 2.22], look: [135.2,  -8.0, 2.45], fov: 58 },
          { f: 0.48, pos: [133.2,   1.5, 8.60], look: [138.0, -26.0, 2.60], fov: 58 },
          { f: 0.68, pos: [124.5, -24.0, 6.20], look: [142.8, -28.0, 2.55], fov: 57 },
          { f: 0.84, pos: [122.4, -35.8, 3.15], look: [142.8, -28.2, 2.40], fov: 57 },
          { f: 1.00, pos: [130.8, -40.8, 2.15], look: [142.6, -28.4, 2.25], fov: 58 },
        ],
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 74.0, gain: 0.36, fadeIn: 0.8, fadeOut: 1.8, loop: true },
      { file: 'shore_lap.ogg',   start: 0.0,  end: 74.0, gain: 0.44, fadeIn: 0.8, fadeOut: 1.8, loop: true },
      { file: 'valley_bell.ogg', start: 0.8,  end: 4.5,  gain: 0.42, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 21.4, end: 25.0, gain: 0.38, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 48.4, end: 52.0, gain: 0.38, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 67.5, end: 72.5, gain: 0.46, fadeIn: 0.05, fadeOut: 1.2, loop: false },
    ],
  },

  {
    id: '4k-short-viral-calm-360-golden',
    kind: 'short',
    spline: true,
    continuousMotion: true,
    calmTransitions: true,
    alpineColorPop: true,
    motionGraphics: false,
    santoriniPaver: 'red',
    title: '82s 4K Viral Calm Variation #1 · The Unhurried 360° Golden Lake City (Blue-White Alley on Red Path, Full 360° City-Heart Panorama, Villa Aurelia -> Upgraded Bridge Stroll, Corner Raj Niwas & New Pebble-Cove Bungalow Verandah Finale)',
    shots: [
      {
        // Ch 1 (16.0s): Ultra-calm opening stroll inside Blue-White Santorini Alley on NEW red path emerging to Lago Sereno & Raj Niwas
        id: '01-calm-alley-walk-to-lake',
        dur: 16.0,
        grade: 'golden',
        clockRange: [15.32, 15.62],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 3.0,
        simSpeed: 1.15,
        mood: 'golden',
        placeName: 'Via del Tramonto',
        keyframeFracs: [0.15, 0.55, 0.88],
        wps: [
          { f: 0.00, pos: [-16.1,  -2.0, 1.56], look: [-16.8, -16.0, 1.78], fov: 60 },
          { f: 0.32, pos: [-16.2,  -6.8, 1.54], look: [-19.8, -44.0, 2.45], fov: 59 },
          { f: 0.65, pos: [-16.8, -12.6, 1.62], look: [-27.5, -67.0, 2.82], fov: 58 },
          { f: 1.00, pos: [-19.2, -21.4, 2.08], look: [-43.0, -95.0, 3.25], fov: 57 },
        ],
      },
      {
        // Ch 2 (24.0s): THE VIRAL 360° ANCHOR — calm, slow, full 360° horizontal panoramic rotation hovering in the heart of Lago Sereno!
        id: '02-heart-of-city-360-panorama',
        dur: 24.0,
        grade: 'golden',
        clockRange: [15.22, 15.48],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 20.0,
        simSpeed: 1.15,
        mood: 'golden',
        placeName: 'Villa Lago 360°',
        keyframeFracs: [0.04, 0.22, 0.38, 0.58, 0.78, 0.94],
        pan360: {
          posStart: [2.0, -56.0, 14.5],
          posEnd:   [2.0, -56.0, 18.2],
          driftRadius: 3.5,
          startDeg: 222,
          sweepDeg: -360,
          lookRadius: 68,
          lookZStart: 3.2,
          lookZEnd: 3.6,
          fovStart: 58,
          fovEnd: 58,
        },
      },
      {
        // Ch 3 (16.0s): Unhurried connected glide from Central Bungalow (Villa Aurelia) veranda & red driveway onto the monumental upgraded North Grand Arch Bridge!
        id: '03-calm-bungalow-to-bridge-stroll',
        dur: 16.0,
        grade: 'golden',
        clockRange: [15.30, 15.56],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 46.0,
        simSpeed: 1.2,
        mood: 'golden',
        placeName: 'Villa Aurelia',
        keyframeFracs: [0.16, 0.52, 0.86],
        wps: [
          { f: 0.00, pos: [-7.4, -19.2, 3.15], look: [ 8.6,   4.4, 2.70], fov: 56 },
          { f: 0.34, pos: [-1.8, -16.8, 2.25], look: [ 8.4,   3.6, 2.35], fov: 57 },
          { f: 0.60, pos: [ 6.5, -18.8, 1.95], look: [10.0, -39.0, 2.35], fov: 58 },
          { f: 0.82, pos: [10.0, -29.5, 2.52], look: [ 9.5, -56.0, 2.45], fov: 58 },
          { f: 1.00, pos: [10.0, -40.8, 3.12], look: [ 3.5, -72.0, 2.60], fov: 58 },
        ],
      },
      {
        // Ch 4 (12.0s): Calm meditative mirror-water drift past Corner Raj Niwas Mahal in golden sunburst
        id: '04-calm-corner-raj-niwas-drift',
        dur: 12.0,
        grade: 'golden',
        clockRange: [15.48, 15.76],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 64.0,
        simSpeed: 1.15,
        mood: 'golden',
        placeName: 'Raj Niwas',
        keyframeFracs: [0.22, 0.78],
        wps: [
          { f: 0.00, pos: [ -4.0, -69.5, 4.85], look: [-48.0, -97.0, 3.05], fov: 56 },
          { f: 0.50, pos: [-12.5, -76.2, 4.15], look: [-48.0, -96.8, 2.85], fov: 56 },
          { f: 1.00, pos: [-21.5, -83.2, 3.45], look: [-48.4, -96.5, 2.65], fov: 56 },
        ],
      },
      {
        // Ch 5 (14.0s): Full-circle calm finale — drifting smoothly out from INSIDE the NEW Furnished Pebble-Cove Bungalow verandah back across the same golden lake & snow peak!
        id: '05-calm-new-bungalow-verandah-vista',
        dur: 14.0,
        grade: 'golden',
        clockRange: [15.40, 15.72],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 78.0,
        simSpeed: 1.15,
        mood: 'golden',
        placeName: 'Pebble-Cove Sanctuary',
        keyframeFracs: [0.16, 0.55, 0.90],
        wps: [
          { f: 0.00, pos: [142.8, -26.8, 1.54], look: [131.0, -37.8, 1.52], fov: 61 },
          { f: 0.36, pos: [140.9, -29.0, 1.50], look: [126.0, -41.5, 1.62], fov: 60 },
          { f: 0.72, pos: [138.8, -31.4, 1.48], look: [119.0, -47.0, 1.85], fov: 59 },
          { f: 1.00, pos: [136.4, -34.0, 1.54], look: [112.0, -53.5, 2.25], fov: 58 },
        ],
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 82.0, gain: 0.34, fadeIn: 1.2, fadeOut: 2.2, loop: true },
      { file: 'shore_lap.ogg',   start: 0.0,  end: 82.0, gain: 0.42, fadeIn: 1.2, fadeOut: 2.2, loop: true },
      { file: 'valley_bell.ogg', start: 1.2,  end: 5.0,  gain: 0.38, fadeIn: 0.08, fadeOut: 1.2, loop: false },
      { file: 'valley_bell.ogg', start: 27.0, end: 31.0, gain: 0.36, fadeIn: 0.08, fadeOut: 1.2, loop: false },
      { file: 'valley_bell.ogg', start: 57.0, end: 61.0, gain: 0.36, fadeIn: 0.08, fadeOut: 1.2, loop: false },
      { file: 'valley_bell.ogg', start: 75.5, end: 80.5, gain: 0.42, fadeIn: 0.08, fadeOut: 1.4, loop: false },
    ],
  },

  {
    id: '4k-short-viral-palace-orbit-360',
    kind: 'short',
    spline: true,
    continuousMotion: true,
    calmTransitions: true,
    alpineColorPop: true,
    motionGraphics: false,
    santoriniPaver: 'red',
    title: '84s 4K Viral Calm Variation #2 · 360° Floating Palace Orbit & One Living City (New Pebble-Cove Bungalow Exterior, Full 360° Circular Orbit Around Raj Niwas Mahal, New Red Kyoto Autumn Path, Villa Aurelia Golden Veranda & Slow Rising Bird\'s-Eye Farewell)',
    shots: [
      {
        // Ch 1 (14.0s): Viral calm architectural hook — slow coastal glide along Crystal Pebble Cove revealing the NEW Furnished Pebble-Cove Bungalow!
        id: '01-calm-new-bungalow-exterior',
        dur: 14.0,
        grade: 'golden',
        clockRange: [15.20, 15.46],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 4.0,
        simSpeed: 1.15,
        mood: 'golden',
        placeName: 'Spiaggia di Cristallo',
        keyframeFracs: [0.18, 0.55, 0.88],
        wps: [
          { f: 0.00, pos: [119.5, -35.8, 3.85], look: [143.0, -28.0, 2.55], fov: 57 },
          { f: 0.50, pos: [125.2, -38.8, 2.70], look: [142.8, -28.2, 2.35], fov: 57 },
          { f: 1.00, pos: [131.0, -41.0, 2.15], look: [142.4, -28.4, 2.22], fov: 58 },
        ],
      },
      {
        // Ch 2 (26.0s): THE VIRAL 360° PALACE ORBIT — silky, unhurried full 360° circular drone orbit around Raj Niwas Mahal showing the whole connected city revolving behind it!
        id: '02-raj-niwas-360-drone-orbit',
        dur: 26.0,
        grade: 'golden',
        clockRange: [15.32, 15.65],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 20.0,
        simSpeed: 1.15,
        mood: 'golden',
        placeName: 'Raj Niwas 360°',
        keyframeFracs: [0.04, 0.22, 0.42, 0.62, 0.80, 0.94],
        orbit360: {
          center: [-45.5, -96.5, 0],
          radiusStart: 35.5,
          radiusEnd: 39.0,
          zStart: 11.8,
          zEnd: 15.8,
          startDeg: 32,
          sweepDeg: -360,
          lookZStart: 3.4,
          lookZEnd: 3.8,
          fovStart: 56,
          fovEnd: 57,
        },
      },
      {
        // Ch 3 (14.0s): Slow, poetic walk along the NEW Red Kyoto Autumn Maple Road (fiery crimson maples, terracotta hex pavers, stone Tōrō lantern & Surya Mahal chhatri!)
        id: '03-calm-red-autumn-path',
        dur: 14.0,
        grade: 'golden',
        clockRange: [15.35, 15.62],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 48.0,
        simSpeed: 1.15,
        mood: 'golden',
        placeName: 'Momiji Autumn Road',
        keyframeFracs: [0.18, 0.55, 0.88],
        wps: [
          { f: 0.00, pos: [132.3, 30.0, 2.20], look: [133.4,  6.0, 2.40], fov: 58 },
          { f: 0.50, pos: [132.5, 22.0, 2.18], look: [134.2, -2.0, 2.42], fov: 58 },
          { f: 1.00, pos: [132.7, 14.5, 2.20], look: [135.2, -9.5, 2.45], fov: 58 },
        ],
      },
      {
        // Ch 4 (14.0s): Calm architectural stroll up Villa Aurelia's red hex driveway & crimson bougainvillea pergola to the sunlit veranda swing
        id: '04-calm-villa-aurelia-veranda',
        dur: 14.0,
        grade: 'golden',
        clockRange: [15.42, 15.72],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 64.0,
        simSpeed: 1.15,
        mood: 'golden',
        placeName: 'Villa Aurelia',
        keyframeFracs: [0.20, 0.82],
        wps: [
          { f: 0.00, pos: [-8.4, -19.8, 3.65], look: [8.8, 4.8, 2.80], fov: 56 },
          { f: 0.45, pos: [-4.0, -16.8, 2.42], look: [8.4, 4.3, 2.48], fov: 56 },
          { f: 1.00, pos: [ 2.0, -12.6, 1.84], look: [6.4, 2.8, 2.15], fov: 58 },
        ],
      },
      {
        // Ch 5 (16.0s): Calm Slow Rising Bird's-Eye Farewell lifting peacefully from above the Blue-White Alley & Upgraded Bridge over the entire golden connected town!
        id: '05-calm-rising-birds-eye-farewell',
        dur: 16.0,
        grade: 'golden',
        clockRange: [15.45, 15.86],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 80.0,
        simSpeed: 1.2,
        mood: 'golden',
        placeName: 'Villa Lago',
        keyframeFracs: [0.16, 0.54, 0.90],
        wps: [
          { f: 0.00, pos: [-26.0,  -88.0, 18.0], look: [ 6.0, -16.0, 2.6], fov: 56 },
          { f: 0.50, pos: [-56.0, -126.0, 40.0], look: [ 9.0, -18.0, 2.4], fov: 56 },
          { f: 1.00, pos: [-96.0, -164.0, 68.0], look: [12.0, -20.0, 2.2], fov: 56 },
        ],
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 84.0, gain: 0.34, fadeIn: 1.2, fadeOut: 2.4, loop: true },
      { file: 'shore_lap.ogg',   start: 0.0,  end: 84.0, gain: 0.42, fadeIn: 1.2, fadeOut: 2.4, loop: true },
      { file: 'valley_bell.ogg', start: 1.0,  end: 4.8,  gain: 0.38, fadeIn: 0.08, fadeOut: 1.2, loop: false },
      { file: 'valley_bell.ogg', start: 26.0, end: 30.0, gain: 0.38, fadeIn: 0.08, fadeOut: 1.2, loop: false },
      { file: 'valley_bell.ogg', start: 54.0, end: 58.0, gain: 0.34, fadeIn: 0.08, fadeOut: 1.2, loop: false },
      { file: 'valley_bell.ogg', start: 77.5, end: 82.5, gain: 0.44, fadeIn: 0.08, fadeOut: 1.5, loop: false },
    ],
  },

  {
    id: '4k-60s-viral-golden-masterpiece',
    kind: 'short',
    spline: true,
    continuousMotion: true,
    calmTransitions: true,
    alpineColorPop: true,
    motionGraphics: false,
    santoriniPaver: 'red',
    title: '60s 4K Viral Reel #1 · Golden Masterpiece (8 Weighted Scenes: Blue-White Alley Red Path, 360° City Heart, Villa Aurelia, Upgraded Bridge, Corner Raj Niwas, NEW Surya Water Palace & Jharna, Pink Hokkaido Hill & New Pebble-Cove Bungalow)',
    shots: [
      {
        // Scene 1 (8.0s — FAVORITE HOOK): Blue-White Santorini Alley on NEW Red Path emerging to Lago Sereno & Raj Niwas
        id: '01-alley-red-path-hook',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.35, 15.62],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 2.0,
        simSpeed: 1.25,
        mood: 'golden',
        placeName: 'Via del Tramonto',
        keyframeFracs: [0.20, 0.78],
        wps: [
          { f: 0.00, pos: [-16.1,  -2.2, 1.56], look: [-16.8, -16.0, 1.78], fov: 60 },
          { f: 0.40, pos: [-16.3,  -7.8, 1.55], look: [-21.5, -50.0, 2.55], fov: 59 },
          { f: 0.75, pos: [-17.2, -14.2, 1.68], look: [-31.0, -76.0, 2.95], fov: 58 },
          { f: 1.00, pos: [-19.0, -21.2, 2.05], look: [-43.0, -95.0, 3.25], fov: 57 },
        ],
      },
      {
        // Scene 2 (10.5s — VIRAL 360° CONNECTED ANCHOR): Silky 360° City-Heart Panorama uniting every landmark around Lago Sereno
        id: '02-city-heart-360-sweep',
        dur: 10.5,
        grade: 'golden',
        clockRange: [15.22, 15.46],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 12.0,
        simSpeed: 1.25,
        mood: 'golden',
        placeName: 'Villa Lago 360°',
        keyframeFracs: [0.35, 0.65],
        pan360: {
          posStart: [2.0, -56.0, 15.0],
          posEnd:   [2.0, -56.0, 17.8],
          driftRadius: 3.0,
          startDeg: 222,
          sweepDeg: -360,
          lookRadius: 68,
          lookZStart: 3.2,
          lookZEnd: 3.6,
          fovStart: 58,
          fovEnd: 58,
        },
      },
      {
        // Scene 3 (8.0s — FAVORITE): Central Bungalow (Villa Aurelia) red driveway, bougainvillea pergola, 3D lawn & veranda swing
        id: '03-central-bungalow-aurelia',
        dur: 8.0,
        grade: 'golden',
        clockRange: [15.32, 15.58],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 24.0,
        simSpeed: 1.25,
        mood: 'golden',
        placeName: 'Villa Aurelia',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [-8.4, -19.8, 3.60], look: [8.8, 4.8, 2.80], fov: 56 },
          { f: 0.48, pos: [-3.8, -16.6, 2.38], look: [8.3, 4.2, 2.46], fov: 56 },
          { f: 1.00, pos: [ 2.0, -12.6, 1.84], look: [6.4, 2.8, 2.15], fov: 58 },
        ],
      },
      {
        // Scene 4 (7.0s — CONNECTED PATH): Newly Upgraded Monumental North Grand Arch Bridge -> Isola dei Fiori -> Rajpath Setu
        id: '04-upgraded-bridge-to-raj-niwas',
        dur: 7.0,
        grade: 'golden',
        clockRange: [15.30, 15.56],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 34.0,
        simSpeed: 1.3,
        mood: 'golden',
        placeName: 'Rajpath Setu',
        keyframeFracs: [0.45],
        wps: [
          { f: 0.00, pos: [ 8.6, -21.5, 2.05], look: [10.0, -45.0, 2.40], fov: 58 },
          { f: 0.45, pos: [10.0, -35.5, 2.90], look: [ 6.5, -66.0, 2.55], fov: 58 },
          { f: 0.80, pos: [ 6.4, -61.0, 2.10], look: [-14.0, -86.0, 2.75], fov: 58 },
          { f: 1.00, pos: [ 0.5, -76.0, 2.25], look: [-36.0, -95.0, 3.00], fov: 57 },
        ],
      },
      {
        // Scene 5 (7.5s — FAVORITE): Corner Raj Niwas Mahal Golden Sunburst & Sapphire-Emerald Mirror Reflection
        id: '05-corner-raj-niwas-sunburst',
        dur: 7.5,
        grade: 'golden',
        clockRange: [15.48, 15.74],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 44.0,
        simSpeed: 1.25,
        mood: 'golden',
        placeName: 'Raj Niwas',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [ -4.0, -69.5, 4.85], look: [-48.0, -97.0, 3.05], fov: 56 },
          { f: 0.50, pos: [-12.5, -76.2, 4.15], look: [-48.0, -96.8, 2.85], fov: 56 },
          { f: 1.00, pos: [-21.5, -83.2, 3.45], look: [-48.4, -96.5, 2.65], fov: 56 },
        ],
      },
      {
        // Scene 6 (6.5s — BRAND-NEW 11:14 AM): Open Surya Mahal Royal Water Palace, White-Marble Jal-Mandapa, Baori Ghats & 3-Tier Jharna!
        id: '06-new-surya-water-palace-jharna',
        dur: 6.5,
        grade: 'golden',
        clockRange: [15.18, 15.44],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 54.0,
        simSpeed: 1.35,
        mood: 'golden',
        placeName: 'Surya Jal-Mandapa',
        keyframeFracs: [0.18, 0.55, 0.88],
        wps: [
          { f: 0.00, pos: [ 87.5, -18.2, 4.60], look: [118.0,  4.0, 2.40], fov: 57 },
          { f: 0.50, pos: [ 95.5, -14.8, 3.85], look: [122.0,  5.5, 2.35], fov: 57 },
          { f: 1.00, pos: [104.2, -11.4, 3.25], look: [126.0,  7.5, 2.45], fov: 57 },
        ],
      },
      {
        // Scene 7 (5.5s — USER'S ATTACHED FAVORITE): Pastel Pink Hokkaido Flower Hill, Blush Torii Gate, Sakura Crest & Curving Red Path!
        id: '07-pink-hokkaido-hill-torii',
        dur: 5.5,
        grade: 'golden',
        clockRange: [15.25, 15.52],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 62.0,
        simSpeed: 1.25,
        mood: 'golden',
        placeName: 'Collina dei Fiori',
        keyframeFracs: [0.18, 0.55, 0.88],
        wps: [
          { f: 0.00, pos: [-80.5, 64.0, 2.55], look: [-107.0,  96.0, 6.50], fov: 58 },
          { f: 0.50, pos: [-86.5, 73.5, 3.65], look: [-108.5, 100.0, 7.10], fov: 58 },
          { f: 1.00, pos: [-92.0, 82.5, 4.75], look: [-110.0, 104.0, 7.60], fov: 58 },
        ],
      },
      {
        // Scene 8 (6.5s — NEW BUNGALOW FINALE): NEW Furnished Pebble-Cove Bungalow, Teak Swing, Furnished Rooms & Golden Alpine Peaks!
        id: '08-new-pebble-cove-bungalow',
        dur: 6.5,
        grade: 'golden',
        clockRange: [15.32, 15.62],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 70.0,
        simSpeed: 1.25,
        mood: 'golden',
        placeName: 'Pebble-Cove Sanctuary',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [120.5, -36.2, 3.65], look: [143.0, -28.0, 2.50], fov: 57 },
          { f: 0.50, pos: [125.8, -39.0, 2.65], look: [142.8, -28.2, 2.35], fov: 57 },
          { f: 1.00, pos: [131.0, -41.0, 2.15], look: [142.4, -28.4, 2.22], fov: 58 },
        ],
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 59.5, gain: 0.34, fadeIn: 0.8, fadeOut: 1.6, loop: true },
      { file: 'shore_lap.ogg',   start: 0.0,  end: 59.5, gain: 0.42, fadeIn: 0.8, fadeOut: 1.6, loop: true },
      { file: 'valley_bell.ogg', start: 0.8,  end: 4.2,  gain: 0.38, fadeIn: 0.06, fadeOut: 1.0, loop: false },
      { file: 'valley_bell.ogg', start: 34.8, end: 38.2, gain: 0.36, fadeIn: 0.06, fadeOut: 1.0, loop: false },
      { file: 'valley_bell.ogg', start: 54.0, end: 58.5, gain: 0.42, fadeIn: 0.06, fadeOut: 1.2, loop: false },
    ],
  },

  {
    id: '4k-60s-viral-360-palace-dream',
    kind: 'short',
    spline: true,
    continuousMotion: true,
    calmTransitions: true,
    alpineColorPop: true,
    motionGraphics: false,
    santoriniPaver: 'red',
    title: '60s 4K Viral Reel #2 · 360° Palace Dream (7 Weighted Scenes: Pebble-Cove Verandah Hook, Full 360° Raj Niwas Drone Orbit, Blue-White Alley Red Path, Villa Aurelia, Kyoto Red Autumn Path, Pink Hokkaido Hill & Rising Bird\'s-Eye Farewell)',
    shots: [
      {
        // Scene 1 (6.5s — VIRAL HOOK): Inside NEW Pebble-Cove Bungalow verandah stepping out over sparkling pebbles to golden Lago Sereno & snow peak!
        id: '01-verandah-to-lake-hook',
        dur: 6.5,
        grade: 'golden',
        clockRange: [15.40, 15.65],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 3.0,
        simSpeed: 1.25,
        mood: 'golden',
        placeName: 'Spiaggia di Cristallo',
        keyframeFracs: [0.55],
        wps: [
          { f: 0.00, pos: [142.8, -26.8, 1.54], look: [131.0, -37.8, 1.52], fov: 61 },
          { f: 0.45, pos: [140.4, -29.6, 1.50], look: [124.0, -43.0, 1.68], fov: 60 },
          { f: 1.00, pos: [136.4, -34.0, 1.54], look: [112.0, -53.5, 2.25], fov: 58 },
        ],
      },
      {
        // Scene 2 (13.5s — VIRAL 360° CENTERPIECE): Full 360° circular drone orbit around Raj Niwas Mahal with the entire connected town revolving behind!
        id: '02-raj-niwas-360-orbit',
        dur: 13.5,
        grade: 'golden',
        clockRange: [15.32, 15.62],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 12.0,
        simSpeed: 1.2,
        mood: 'golden',
        placeName: 'Raj Niwas 360°',
        keyframeFracs: [0.25, 0.65],
        orbit360: {
          center: [-45.5, -96.5, 0],
          radiusStart: 35.5,
          radiusEnd: 39.0,
          zStart: 11.8,
          zEnd: 15.8,
          startDeg: 32,
          sweepDeg: -360,
          lookZStart: 3.4,
          lookZEnd: 3.8,
          fovStart: 56,
          fovEnd: 57,
        },
      },
      {
        // Scene 3 (8.5s — FAVORITE): Blue-White Santorini Alley on NEW Red Path emerging to Lago Sereno & Raj Niwas
        id: '03-blue-white-alley-red-path',
        dur: 8.5,
        grade: 'golden',
        clockRange: [15.36, 15.64],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 28.0,
        simSpeed: 1.2,
        mood: 'golden',
        placeName: 'Via del Tramonto',
        keyframeFracs: [0.48],
        wps: [
          { f: 0.00, pos: [-16.1,  -2.0, 1.56], look: [-16.8, -16.0, 1.78], fov: 60 },
          { f: 0.40, pos: [-16.3,  -7.6, 1.55], look: [-21.5, -49.0, 2.55], fov: 59 },
          { f: 0.75, pos: [-17.2, -14.0, 1.66], look: [-31.0, -75.0, 2.92], fov: 58 },
          { f: 1.00, pos: [-19.2, -21.4, 2.08], look: [-43.0, -95.0, 3.25], fov: 57 },
        ],
      },
      {
        // Scene 4 (7.5s — FAVORITE): Central Bungalow (Villa Aurelia) golden pergola & veranda swing stroll
        id: '04-villa-aurelia-golden-stroll',
        dur: 7.5,
        grade: 'golden',
        clockRange: [15.38, 15.66],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 40.0,
        simSpeed: 1.2,
        mood: 'golden',
        placeName: 'Villa Aurelia',
        keyframeFracs: [0.55],
        wps: [
          { f: 0.00, pos: [-8.4, -19.8, 3.60], look: [8.8, 4.8, 2.80], fov: 56 },
          { f: 0.48, pos: [-3.8, -16.6, 2.38], look: [8.3, 4.2, 2.46], fov: 56 },
          { f: 1.00, pos: [ 2.0, -12.6, 1.84], look: [6.4, 2.8, 2.15], fov: 58 },
        ],
      },
      {
        // Scene 5 (7.0s — NEW RED AUTUMN PATH): Fiery Kyoto Momiji Red Maple Corridor, Tōrō Lantern & Surya Mahal Sandstone Chhatri!
        id: '05-new-red-autumn-path',
        dur: 7.0,
        grade: 'golden',
        clockRange: [15.32, 15.58],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 50.0,
        simSpeed: 1.2,
        mood: 'golden',
        placeName: 'Momiji Autumn Road',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [132.3, 30.0, 2.20], look: [133.4,  6.0, 2.40], fov: 58 },
          { f: 0.50, pos: [132.5, 22.0, 2.18], look: [134.2, -2.0, 2.42], fov: 58 },
          { f: 1.00, pos: [132.7, 14.5, 2.20], look: [135.2, -9.5, 2.45], fov: 58 },
        ],
      },
      {
        // Scene 6 (6.5s — USER'S ATTACHED FAVORITE): Pastel Pink Hokkaido Flower Hill, Blush Torii Gate & Curving Red Path!
        id: '06-pink-hokkaido-flower-hill',
        dur: 6.5,
        grade: 'golden',
        clockRange: [15.25, 15.52],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 60.0,
        simSpeed: 1.2,
        mood: 'golden',
        placeName: 'Collina dei Fiori',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [-80.5, 64.0, 2.55], look: [-107.0,  96.0, 6.50], fov: 58 },
          { f: 0.50, pos: [-86.5, 73.5, 3.65], look: [-108.5, 100.0, 7.10], fov: 58 },
          { f: 1.00, pos: [-92.0, 82.5, 4.75], look: [-110.0, 104.0, 7.60], fov: 58 },
        ],
      },
      {
        // Scene 7 (10.0s — CONNECTED TOWN FINALE): Slow Rising Bird's-Eye Farewell lifting from above Blue-White Alley & Upgraded Bridge over the whole golden valley!
        id: '07-rising-birds-eye-farewell',
        dur: 10.0,
        grade: 'golden',
        clockRange: [15.45, 15.84],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 70.0,
        simSpeed: 1.2,
        mood: 'golden',
        placeName: 'Villa Lago',
        keyframeFracs: [0.55],
        wps: [
          { f: 0.00, pos: [-26.0,  -88.0, 18.0], look: [ 6.0, -16.0, 2.6], fov: 56 },
          { f: 0.50, pos: [-56.0, -126.0, 40.0], look: [ 9.0, -18.0, 2.4], fov: 56 },
          { f: 1.00, pos: [-96.0, -164.0, 68.0], look: [12.0, -20.0, 2.2], fov: 56 },
        ],
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 59.5, gain: 0.34, fadeIn: 0.8, fadeOut: 1.6, loop: true },
      { file: 'shore_lap.ogg',   start: 0.0,  end: 59.5, gain: 0.42, fadeIn: 0.8, fadeOut: 1.6, loop: true },
      { file: 'valley_bell.ogg', start: 0.8,  end: 4.2,  gain: 0.38, fadeIn: 0.06, fadeOut: 1.0, loop: false },
      { file: 'valley_bell.ogg', start: 20.5, end: 24.0, gain: 0.36, fadeIn: 0.06, fadeOut: 1.0, loop: false },
      { file: 'valley_bell.ogg', start: 53.5, end: 58.5, gain: 0.42, fadeIn: 0.06, fadeOut: 1.2, loop: false },
    ],
  },

  {
    id: '4k-60s-viral-golden-to-glacier-snowman',
    kind: 'short',
    spline: true,
    continuousMotion: true,
    calmTransitions: true,
    alpineColorPop: true,
    motionGraphics: false,
    santoriniPaver: 'red',
    title: '60s 4K Viral Reel #3 · Golden City to Frozen Glacier Aurora (7 Weighted Scenes: Purpose-Built for Sia Snowman / Winter Viral Trend with Match-Cut Golden -> Frozen Glacier Raj Niwas Climax)',
    shots: [
      {
        // Scene 1 (7.5s): Golden Bird's-Eye Descent establishing the connected lakeside city
        id: '01-birds-eye-town-opening',
        dur: 7.5,
        grade: 'golden',
        clockRange: [15.12, 15.38],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 2.0,
        simSpeed: 1.25,
        mood: 'golden',
        placeName: 'Villa Lago',
        keyframeFracs: [0.35],
        wps: [
          { f: 0.00, pos: [-96.0, -162.0, 68.0], look: [12.0, -20.0, 2.2], fov: 56 },
          { f: 0.50, pos: [-64.0, -134.0, 46.0], look: [10.0, -16.0, 2.4], fov: 56 },
          { f: 1.00, pos: [-36.0, -106.0, 28.0], look: [ 8.0, -12.0, 2.6], fov: 56 },
        ],
      },
      {
        // Scene 2 (8.5s — FAVORITE): Blue-White Santorini Alley on NEW Red Path emerging to Lago Sereno & Raj Niwas
        id: '02-blue-white-alley-red-path',
        dur: 8.5,
        grade: 'golden',
        clockRange: [15.36, 15.64],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 12.0,
        simSpeed: 1.2,
        mood: 'golden',
        placeName: 'Via del Tramonto',
        keyframeFracs: [0.45],
        wps: [
          { f: 0.00, pos: [-16.1,  -2.0, 1.56], look: [-16.8, -16.0, 1.78], fov: 60 },
          { f: 0.40, pos: [-16.3,  -7.6, 1.55], look: [-21.5, -49.0, 2.55], fov: 59 },
          { f: 0.75, pos: [-17.2, -14.0, 1.66], look: [-31.0, -75.0, 2.92], fov: 58 },
          { f: 1.00, pos: [-19.2, -21.4, 2.08], look: [-43.0, -95.0, 3.25], fov: 57 },
        ],
      },
      {
        // Scene 3 (7.5s — FAVORITE): Central Bungalow (Villa Aurelia) red driveway, bougainvillea pergola & hanging swing
        id: '03-villa-aurelia-golden',
        dur: 7.5,
        grade: 'golden',
        clockRange: [15.35, 15.62],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 24.0,
        simSpeed: 1.2,
        mood: 'golden',
        placeName: 'Villa Aurelia',
        keyframeFracs: [0.55],
        wps: [
          { f: 0.00, pos: [-8.4, -19.8, 3.60], look: [8.8, 4.8, 2.80], fov: 56 },
          { f: 0.48, pos: [-3.8, -16.6, 2.38], look: [8.3, 4.2, 2.46], fov: 56 },
          { f: 1.00, pos: [ 2.0, -12.6, 1.84], look: [6.4, 2.8, 2.15], fov: 58 },
        ],
      },
      {
        // Scene 4 (6.0s — USER'S ATTACHED FAVORITE): Pastel Pink Hokkaido Flower Hill, Torii Gate, Sakura Crest & Red Path!
        id: '04-pink-hokkaido-flower-hill',
        dur: 6.0,
        grade: 'golden',
        clockRange: [15.25, 15.52],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 34.0,
        simSpeed: 1.2,
        mood: 'golden',
        placeName: 'Collina dei Fiori',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [-80.5, 64.0, 2.55], look: [-107.0,  96.0, 6.50], fov: 58 },
          { f: 0.50, pos: [-86.5, 73.5, 3.65], look: [-108.5, 100.0, 7.10], fov: 58 },
          { f: 1.00, pos: [-92.0, 82.5, 4.75], look: [-110.0, 104.0, 7.60], fov: 58 },
        ],
      },
      {
        // Scene 5 (6.5s — BRAND-NEW 11:14 AM): Open Surya Mahal Royal Water Palace, White-Marble Jal-Mandapa & 3-Tier Jharna!
        id: '05-new-surya-water-palace',
        dur: 6.5,
        grade: 'golden',
        clockRange: [15.18, 15.44],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 44.0,
        simSpeed: 1.35,
        mood: 'golden',
        placeName: 'Surya Jal-Mandapa',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [ 87.5, -18.2, 4.60], look: [118.0,  4.0, 2.40], fov: 57 },
          { f: 0.50, pos: [ 95.5, -14.8, 3.85], look: [122.0,  5.5, 2.35], fov: 57 },
          { f: 1.00, pos: [104.2, -11.4, 3.25], look: [126.0,  7.5, 2.45], fov: 57 },
        ],
      },
      {
        // Scene 6 (9.0s — FAVORITE + BEAT-DROP SETUP): Corner Raj Niwas Mahal Golden Sunburst setting up the Winter-Glacier match-cut!
        id: '06-corner-raj-niwas-golden-match',
        dur: 9.0,
        grade: 'golden',
        clockRange: [15.48, 15.76],
        rainRange: [0.0, 0.0],
        snow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 54.0,
        simSpeed: 1.2,
        mood: 'golden',
        placeName: 'Raj Niwas',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [ -4.0, -69.5, 4.85], look: [-48.0, -97.0, 3.05], fov: 56 },
          { f: 0.50, pos: [-12.5, -76.2, 4.15], look: [-48.0, -96.8, 2.85], fov: 56 },
          { f: 1.00, pos: [-21.5, -83.2, 3.45], look: [-48.4, -96.5, 2.65], fov: 56 },
        ],
      },
      {
        // Scene 7 (14.5s — VIRAL SNOWMAN / GLACIER AURORA CLIMAX!): Frozen Glacier Lake Palace, Drifting Snowfall & Dancing Emerald Aurora Borealis!
        id: '07-glacier-snowman-aurora-climax',
        dur: 14.5,
        grade: 'aurora',
        clockRange: [21.8, 22.0],
        rainRange: [0.0, 0.0],
        snow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 68.0,
        simSpeed: 1.65,
        mood: 'aurora',
        placeName: 'Aurora Glacier',
        keyframeFracs: [0.22, 0.65, 0.92],
        wps: [
          { f: 0.00, pos: [-15.5, -48.0, 4.60], look: [-46.0, -140.0, 15.0], fov: 58 },
          { f: 0.50, pos: [-19.5, -45.5, 6.00], look: [-46.0, -146.0, 19.5], fov: 59 },
          { f: 1.00, pos: [-24.0, -43.0, 7.60], look: [-46.0, -152.0, 23.5], fov: 60 },
        ],
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 59.5, gain: 0.36, fadeIn: 0.8, fadeOut: 1.6, loop: true },
      { file: 'shore_lap.ogg',   start: 0.0,  end: 45.2, gain: 0.42, fadeIn: 0.8, fadeOut: 1.2, loop: true },
      { file: 'valley_bell.ogg', start: 0.8,  end: 4.2,  gain: 0.38, fadeIn: 0.06, fadeOut: 1.0, loop: false },
      { file: 'valley_bell.ogg', start: 45.2, end: 49.0, gain: 0.44, fadeIn: 0.05, fadeOut: 1.2, loop: false },
      { file: 'valley_bell.ogg', start: 54.5, end: 58.8, gain: 0.44, fadeIn: 0.06, fadeOut: 1.2, loop: false },
    ],
  },

  // =========================================================================
  // SNOW CITY WINTER CHRISTMAS 4K VIRAL SHORTS (36s–42s · SIA "SNOWMAN" EDITION)
  // Full-City Snow Mode + Red Blue-White Alley + Central Bungalow +
  // Frozen Glacier Raj Niwas + Behind-the-Bike Dense Snow & Northern Lights!
  // =========================================================================
  {
    id: '4k-snowcity-hero-snowman',
    kind: 'short',
    spline: true,
    continuousMotion: true,
    calmTransitions: true,
    santoriniPaver: 'red',
    snowCity: true,
    christmasDecor: false,
    motionGraphics: false,
    title: '40s 4K Snow City Flagship Short · Snowy Blue-White Red Alley, Snowy Villa Aurelia, Festive Bird\'s-Eye, Aurora Raj Niwas & Behind-the-Bike Bridge-to-Raj-Niwas Ride',
    shots: [
      {
        // Scene 1 (6.5s): Snowy Blue-White Santorini Alley on Red Path emerging cleanly onto frozen Lago Sereno & glowing Raj Niwas!
        id: '01-snow-blue-alley-red-path',
        dur: 6.5,
        grade: 'dusk',
        clockRange: [18.95, 19.12],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 4.0,
        simSpeed: 1.25,
        mood: 'dusk',
        placeName: 'Via del Tramonto',
        keyframeFracs: [0.20, 0.88],
        wps: [
          { f: 0.00, pos: [-16.1,  -2.0, 1.56], look: [-16.8, -16.0, 1.78], fov: 60 },
          { f: 0.40, pos: [-16.3,  -7.6, 1.55], look: [-21.5, -49.0, 2.55], fov: 59 },
          { f: 0.75, pos: [-17.2, -14.0, 1.66], look: [-31.0, -75.0, 2.92], fov: 58 },
          { f: 1.00, pos: [-19.2, -21.4, 2.08], look: [-43.0, -95.0, 3.25], fov: 57 },
        ],
      },
      {
        // Scene 2 (6.5s): Snow-Blanketed Central Bungalow (Villa Aurelia) — glowing warm veranda, pergola lanterns, icicles, chimney smoke & snow-dusted red driveway!
        id: '02-snow-villa-aurelia-veranda',
        dur: 6.5,
        grade: 'dusk',
        clockRange: [19.00, 19.16],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 14.0,
        simSpeed: 1.2,
        mood: 'dusk',
        placeName: 'Villa Aurelia',
        keyframeFracs: [0.22, 0.78],
        wps: [
          { f: 0.00, pos: [ -9.2, -20.6, 3.85], look: [8.4, 4.4, 2.75], fov: 56 },
          { f: 0.50, pos: [ -4.2, -17.2, 2.60], look: [8.0, 3.8, 2.45], fov: 56 },
          { f: 1.00, pos: [  1.6, -13.2, 1.92], look: [6.8, 2.8, 2.20], fov: 58 },
        ],
      },
      {
        // Scene 3 (6.0s): Festive Snowy Bird's-Eye Descent over Twinkling Lights, Snow Roofs, Glowing Raj Niwas & Frozen Glacier Lake!
        id: '03-snow-birds-eye-festive-city',
        dur: 6.0,
        grade: 'dusk',
        clockRange: [19.05, 19.25],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: true,
        denseSnow: false,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 24.0,
        simSpeed: 1.3,
        mood: 'dusk',
        placeName: 'Winter Lago',
        keyframeFracs: [0.35],
        wps: [
          { f: 0.00, pos: [-90.0, -156.0, 64.0], look: [ 4.0, -24.0, 2.8], fov: 56 },
          { f: 0.52, pos: [-62.0, -130.0, 44.0], look: [ 6.0, -20.0, 2.6], fov: 56 },
          { f: 1.00, pos: [-34.0, -104.0, 27.0], look: [ 8.0, -16.0, 2.4], fov: 56 },
        ],
      },
      {
        // Scene 4 (7.5s): Frozen Glacier Raj Niwas Mahal glowing beneath Blazing Emerald & Violet Northern Lights!
        id: '04-snow-raj-niwas-aurora',
        dur: 7.5,
        grade: 'aurora',
        clockRange: [21.82, 22.00],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 36.0,
        simSpeed: 1.55,
        mood: 'aurora',
        placeName: 'Raj Niwas',
        keyframeFracs: [0.45],
        wps: [
          { f: 0.00, pos: [ -9.5, -54.0, 4.45], look: [-47.0, -135.0, 14.5], fov: 58 },
          { f: 0.50, pos: [-16.5, -58.5, 4.95], look: [-47.5, -142.0, 17.5], fov: 59 },
          { f: 1.00, pos: [-23.5, -62.5, 5.45], look: [-48.0, -148.0, 20.5], fov: 60 },
        ],
      },
      {
        // Scene 5 (13.5s — MAIN HERO SCENE!): Behind-the-Bike Ride Across Snowy Lantern-Lit North Grand Bridge, Curving Cleanly Around Isola Pavilion & Sweeping Over Marble Rajpath Setu Straight Into Aurora Raj Niwas in Dense Snow!
        id: '05-bike-chase-dense-snow-aurora-bridge',
        dur: 13.5,
        grade: 'aurora',
        clockRange: [21.85, 22.00],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 48.0,
        simSpeed: 1.55,
        mood: 'aurora',
        placeName: 'Aurora Snow Ride',
        keyframeFracs: [0.14, 0.42, 0.65, 0.90],
        bikeChase: {
          color: 'burgundy',
          rider: true,
          headlight: true,
          camBackStart: 3.35,
          camBackEnd: 3.70,
          camHeightStart: 1.82,
          camHeightEnd: 1.96,
          sideOffsetStart: 0.0,
          sideOffsetEnd: 0.08,
          lookAhead: 58.0,
          lookUpStart: 14.5,
          lookUpEnd: 18.5,
          fovStart: 60,
          fovEnd: 62,
          path: [
            [ 10.0, -21.2, 0.35],
            [ 10.0, -30.5, 1.85],
            [ 10.0, -39.5, 2.55],
            [ 10.0, -49.0, 1.75],
            [  9.2, -57.2, 0.40],
            [  3.6, -64.2, 0.35],
            [  0.6, -73.2, 0.35],
            [ -2.4, -81.8, 0.45],
            [ -9.8, -88.6, 0.90],
            [-17.8, -93.0, 0.95],
          ],
        },
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 40.0, gain: 0.34, fadeIn: 0.8, fadeOut: 1.4, loop: true },
      { file: 'valley_bell.ogg', start: 0.6,  end: 4.2,  gain: 0.38, fadeIn: 0.05, fadeOut: 1.0, loop: false },
      { file: 'valley_bell.ogg', start: 19.2, end: 23.0, gain: 0.42, fadeIn: 0.05, fadeOut: 1.0, loop: false },
      { file: 'valley_bell.ogg', start: 35.5, end: 39.4, gain: 0.44, fadeIn: 0.05, fadeOut: 1.2, loop: false },
    ],
  },

  {
    id: '4k-snowcity-lapland-aurora-bike',
    kind: 'short',
    spline: true,
    continuousMotion: true,
    calmTransitions: true,
    santoriniPaver: 'red',
    snowCity: true,
    christmasDecor: false,
    motionGraphics: false,
    title: '36s 4K Snow City Midnight Aurora Short · Aurora Blue Alley Red Path, Snowy Villa Aurelia, Frozen Raj Niwas, Nordic Lantern Forest & Behind-the-Bike Glacier Aurora Ride',
    shots: [
      {
        // Scene 1 (6.0s): Midnight Aurora Blue-White Alley on Red Path opening cleanly straight onto Frozen Raj Niwas & Northern Lights!
        id: '01-aurora-blue-alley-red-path',
        dur: 6.0,
        grade: 'aurora',
        clockRange: [21.82, 22.00],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 6.0,
        simSpeed: 1.45,
        mood: 'aurora',
        placeName: 'Via del Tramonto',
        keyframeFracs: [0.22, 0.82],
        wps: [
          { f: 0.00, pos: [-16.1,  -2.2, 1.56], look: [-17.2, -18.0, 2.15], fov: 60 },
          { f: 0.45, pos: [-16.4,  -8.2, 1.56], look: [-24.0, -56.0, 4.40], fov: 59 },
          { f: 1.00, pos: [-19.4, -21.8, 2.12], look: [-45.0, -116.0, 11.2], fov: 59 },
        ],
      },
      {
        // Scene 2 (6.0s): Snowy Central Bungalow (Villa Aurelia) Glowing Warm Under Starry Midnight Snow!
        id: '02-aurora-villa-aurelia-snow',
        dur: 6.0,
        grade: 'dusk',
        clockRange: [19.05, 19.22],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 16.0,
        simSpeed: 1.3,
        mood: 'dusk',
        placeName: 'Villa Aurelia',
        keyframeFracs: [0.45],
        wps: [
          { f: 0.00, pos: [ -9.2, -20.6, 3.85], look: [8.4, 4.4, 2.75], fov: 56 },
          { f: 0.50, pos: [ -4.0, -17.0, 2.55], look: [8.0, 3.8, 2.45], fov: 56 },
          { f: 1.00, pos: [  1.8, -13.0, 1.90], look: [6.8, 2.8, 2.20], fov: 58 },
        ],
      },
      {
        // Scene 3 (6.0s): Corner Frozen Glacier Raj Niwas Mahal & Blazing Northern Lights!
        id: '03-corner-frozen-raj-niwas-aurora',
        dur: 6.0,
        grade: 'aurora',
        clockRange: [21.85, 22.00],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 26.0,
        simSpeed: 1.55,
        mood: 'aurora',
        placeName: 'Raj Niwas',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [ -6.5, -67.5, 4.25], look: [-48.0, -104.0, 7.2], fov: 58 },
          { f: 0.50, pos: [-14.0, -74.0, 3.85], look: [-48.0, -110.0, 9.2], fov: 59 },
          { f: 1.00, pos: [-21.5, -80.5, 3.55], look: [-48.5, -118.0, 11.8], fov: 60 },
        ],
      },
      {
        // Scene 4 (6.0s — MAIN HERO PART 1!): Behind-the-Bike Slow Glide Along Nordic Aurora Lantern Forest (Bosco Smeraldo) in Dense Snow & Electric-Emerald Lapland Aurora!
        id: '04-bike-chase-nordic-lantern-forest-aurora',
        dur: 6.0,
        grade: 'aurora',
        clockRange: [21.86, 22.00],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 36.0,
        simSpeed: 1.55,
        mood: 'aurora',
        placeName: 'Bosco Aurora',
        keyframeFracs: [0.15, 0.85],
        bikeChase: {
          color: 'ivory',
          rider: true,
          headlight: true,
          camBackStart: 3.30,
          camBackEnd: 3.55,
          camHeightStart: 1.78,
          camHeightEnd: 1.90,
          sideOffsetStart: 0.0,
          sideOffsetEnd: 0.0,
          lookAhead: 64.0,
          lookUpStart: 17.5,
          lookUpEnd: 21.0,
          fovStart: 61,
          fovEnd: 62,
          path: [
            [8.8, 70.0],
            [9.1, 76.5],
            [9.3, 83.0],
            [9.4, 89.2],
          ],
        },
      },
      {
        // Scene 5 (12.0s — MAIN HERO PART 2!): Behind-the-Bike Ride Across Crystalline Frozen Glacier Lago Sereno Straight Toward Glowing Golden Raj Niwas & Blazing Aurora Borealis!
        id: '05-bike-chase-frozen-glacier-lake-aurora',
        dur: 12.0,
        grade: 'aurora',
        clockRange: [21.86, 22.00],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 46.0,
        simSpeed: 1.6,
        mood: 'aurora',
        placeName: 'Glacier Aurora Ride',
        keyframeFracs: [0.15, 0.55, 0.90],
        bikeChase: {
          color: 'ivory',
          rider: true,
          headlight: true,
          camBackStart: 3.35,
          camBackEnd: 3.70,
          camHeightStart: 1.80,
          camHeightEnd: 1.98,
          sideOffsetStart: 0.0,
          sideOffsetEnd: 0.0,
          lookAhead: 64.0,
          lookUpStart: 15.0,
          lookUpEnd: 19.5,
          fovStart: 60,
          fovEnd: 62,
          path: [
            [-10.0, -34.0, -0.58],
            [-17.5, -47.0, -0.58],
            [-25.0, -60.0, -0.58],
            [-32.5, -73.0, -0.58],
          ],
        },
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 36.0, gain: 0.34, fadeIn: 0.8, fadeOut: 1.4, loop: true },
      { file: 'valley_bell.ogg', start: 0.6,  end: 4.0,  gain: 0.38, fadeIn: 0.05, fadeOut: 1.0, loop: false },
      { file: 'valley_bell.ogg', start: 18.2, end: 22.2, gain: 0.44, fadeIn: 0.05, fadeOut: 1.0, loop: false },
      { file: 'valley_bell.ogg', start: 31.8, end: 35.5, gain: 0.42, fadeIn: 0.05, fadeOut: 1.2, loop: false },
    ],
  },

  {
    id: '4k-snowcity-360-winter-kingdom',
    kind: 'short',
    spline: true,
    continuousMotion: true,
    calmTransitions: true,
    santoriniPaver: 'red',
    snowCity: true,
    christmasDecor: false,
    motionGraphics: false,
    title: '42s 4K Snow City 360° Connected Kingdom · Rosy-Winter Villa Aurelia, Full 360° Frozen Snow City Panorama, Snowy Blue Alley, Aurora Raj Niwas & Behind-the-Bike Ride',
    shots: [
      {
        // Scene 1 (6.0s): Rosy Alpine Winter Sunset over Snow-Blanketed Villa Aurelia — glowing warm veranda, red driveway, icicles & chimney smoke!
        id: '01-sunset-snow-villa-aurelia',
        dur: 6.0,
        grade: 'sunset',
        clockRange: [17.75, 18.05],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 4.0,
        simSpeed: 1.2,
        mood: 'sunset',
        placeName: 'Villa Aurelia',
        keyframeFracs: [0.30, 0.82],
        wps: [
          { f: 0.00, pos: [ -9.2, -20.6, 3.85], look: [8.4, 4.4, 2.75], fov: 56 },
          { f: 0.50, pos: [ -4.2, -17.2, 2.60], look: [8.0, 3.8, 2.45], fov: 56 },
          { f: 1.00, pos: [  1.6, -13.2, 1.92], look: [6.8, 2.8, 2.20], fov: 58 },
        ],
      },
      {
        // Scene 2 (12.0s): Full 360° Calm Panorama Over Entire Connected Snow City (Raj Niwas -> Bellagio -> Villa Aurelia -> Bridges -> Frozen Lakes!)
        id: '02-pan360-snow-winter-kingdom',
        dur: 12.0,
        grade: 'dusk',
        clockRange: [19.02, 19.22],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 16.0,
        simSpeed: 1.3,
        mood: 'dusk',
        placeName: 'Winter Lago 360°',
        keyframeFracs: [0.38, 0.72],
        pan360: {
          posStart: [2.0, -56.0, 15.2],
          posEnd:   [2.0, -56.0, 17.6],
          startDeg: 222,
          sweepDeg: -360,
          lookRadius: 72,
          lookZStart: 3.4,
          lookZEnd: 3.8,
          fovStart: 58,
          fovEnd: 59,
          driftRadius: 1.2,
        },
      },
      {
        // Scene 3 (6.0s): Snowy Blue-White Alley Red Path Opening Cleanly to Frozen Lake & Glowing Raj Niwas!
        id: '03-snow-blue-alley-connected',
        dur: 6.0,
        grade: 'dusk',
        clockRange: [19.05, 19.20],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 30.0,
        simSpeed: 1.25,
        mood: 'dusk',
        placeName: 'Via del Tramonto',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [-16.1,  -2.0, 1.56], look: [-16.8, -16.0, 1.78], fov: 60 },
          { f: 0.42, pos: [-16.3,  -7.8, 1.55], look: [-22.0, -50.0, 2.55], fov: 59 },
          { f: 1.00, pos: [-19.0, -21.0, 2.05], look: [-43.0, -95.0, 3.25], fov: 57 },
        ],
      },
      {
        // Scene 4 (6.0s): Frozen Glacier Raj Niwas Mahal under Blazing Northern Lights!
        id: '04-aurora-raj-niwas-glacier',
        dur: 6.0,
        grade: 'aurora',
        clockRange: [21.84, 22.00],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 40.0,
        simSpeed: 1.55,
        mood: 'aurora',
        placeName: 'Raj Niwas',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [-11.5, -52.5, 4.65], look: [-46.5, -138.0, 15.5], fov: 58 },
          { f: 0.50, pos: [-18.5, -56.5, 5.20], look: [-47.0, -144.0, 18.5], fov: 59 },
          { f: 1.00, pos: [-25.0, -60.5, 5.80], look: [-47.5, -150.0, 21.5], fov: 60 },
        ],
      },
      {
        // Scene 5 (12.0s — MAIN HERO SCENE!): Behind-the-Bike Ride Across Snowy North Grand Bridge, Curving West Around Pavilion & Over Marble Rajpath Setu Into Aurora Raj Niwas!
        id: '05-bike-chase-festive-bridge-aurora',
        dur: 12.0,
        grade: 'aurora',
        clockRange: [21.85, 22.00],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 52.0,
        simSpeed: 1.55,
        mood: 'aurora',
        placeName: 'Aurora Snow Ride',
        keyframeFracs: [0.22, 0.68],
        bikeChase: {
          color: 'ivory',
          rider: true,
          headlight: true,
          camBackStart: 3.35,
          camBackEnd: 3.70,
          camHeightStart: 1.82,
          camHeightEnd: 1.96,
          sideOffsetStart: 0.0,
          sideOffsetEnd: 0.08,
          lookAhead: 58.0,
          lookUpStart: 14.5,
          lookUpEnd: 18.5,
          fovStart: 60,
          fovEnd: 62,
          path: [
            [ 10.0, -21.2, 0.35],
            [ 10.0, -30.5, 1.85],
            [ 10.0, -39.5, 2.55],
            [ 10.0, -49.0, 1.75],
            [  9.2, -57.2, 0.40],
            [  3.6, -64.2, 0.35],
            [  0.6, -73.2, 0.35],
            [ -2.4, -81.8, 0.45],
            [ -9.8, -88.6, 0.90],
            [-17.8, -93.0, 0.95],
          ],
        },
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 42.0, gain: 0.34, fadeIn: 0.8, fadeOut: 1.4, loop: true },
      { file: 'valley_bell.ogg', start: 0.6,  end: 4.2,  gain: 0.38, fadeIn: 0.05, fadeOut: 1.0, loop: false },
      { file: 'valley_bell.ogg', start: 24.2, end: 28.0, gain: 0.42, fadeIn: 0.05, fadeOut: 1.0, loop: false },
      { file: 'valley_bell.ogg', start: 37.5, end: 41.4, gain: 0.44, fadeIn: 0.05, fadeOut: 1.2, loop: false },
    ],
  },

  {
    id: '4k-snowcity-golden-to-snow-magic',
    kind: 'short',
    spline: true,
    continuousMotion: true,
    calmTransitions: true,
    alpineColorPop: true,
    santoriniPaver: 'red',
    motionGraphics: false,
    title: '38s 4K Viral Transformation Short · Golden Hour Blue-White Red Alley Flip Into Full Snow City, Snowy Villa Aurelia, Aurora Raj Niwas & Behind-the-Bike Glacier Aurora Ride',
    shots: [
      {
        // Scene 1 (6.5s — BEFORE): Warm Golden Hour Blue-White Alley on Red Path walking toward sparkling turquoise Lago Sereno & Raj Niwas!
        id: '01-golden-blue-alley-before',
        dur: 6.5,
        grade: 'golden',
        clockRange: [15.30, 15.52],
        rainRange: [0.0, 0.0],
        snow: false,
        snowCity: false,
        christmasDecor: false,
        denseSnow: false,
        glacier: false,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 4.0,
        simSpeed: 1.2,
        mood: 'golden',
        placeName: 'Via del Tramonto',
        keyframeFracs: [0.92],
        wps: [
          { f: 0.00, pos: [-16.1,  -2.0, 1.56], look: [-16.8, -16.0, 1.78], fov: 60 },
          { f: 0.50, pos: [-16.3,  -7.2, 1.55], look: [-21.5, -49.0, 2.55], fov: 59 },
          { f: 1.00, pos: [-17.1, -13.2, 1.64], look: [-30.0, -72.0, 2.85], fov: 58 },
        ],
      },
      {
        // Scene 2 (6.5s — INSTANT SNOW CITY TRANSFORMATION MATCH-CUT!): Continuing right out of the SAME Blue-White Red Alley now blanketed in Winter Snow & Frozen Glacier Ice!
        id: '02-snow-flip-matchcut-alley',
        dur: 6.5,
        grade: 'dusk',
        clockRange: [19.00, 19.16],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 14.0,
        simSpeed: 1.3,
        mood: 'dusk',
        placeName: 'Winter Lago',
        keyframeFracs: [0.12, 0.72],
        wps: [
          { f: 0.00, pos: [-17.1, -13.2, 1.64], look: [-30.0, -72.0, 2.85], fov: 58 },
          { f: 0.48, pos: [-18.4, -18.5, 1.92], look: [-38.0, -86.0, 3.10], fov: 58 },
          { f: 1.00, pos: [-20.4, -24.2, 2.45], look: [-45.5, -96.0, 3.45], fov: 57 },
        ],
      },
      {
        // Scene 3 (6.0s): Snow-Blanketed Central Bungalow (Villa Aurelia) — Rosy Winter Glow, Icicles & Chimney Smoke!
        id: '03-snow-villa-aurelia-sunset',
        dur: 6.0,
        grade: 'sunset',
        clockRange: [17.80, 18.08],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 24.0,
        simSpeed: 1.25,
        mood: 'sunset',
        placeName: 'Villa Aurelia',
        keyframeFracs: [0.45],
        wps: [
          { f: 0.00, pos: [ -9.2, -20.6, 3.85], look: [8.4, 4.4, 2.75], fov: 56 },
          { f: 0.50, pos: [ -4.2, -17.2, 2.60], look: [8.0, 3.8, 2.45], fov: 56 },
          { f: 1.00, pos: [  1.6, -13.2, 1.92], look: [6.8, 2.8, 2.20], fov: 58 },
        ],
      },
      {
        // Scene 4 (6.5s): Frozen Glacier Raj Niwas Mahal & Blazing Northern Lights!
        id: '04-snow-raj-niwas-aurora',
        dur: 6.5,
        grade: 'aurora',
        clockRange: [21.84, 22.00],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 34.0,
        simSpeed: 1.55,
        mood: 'aurora',
        placeName: 'Raj Niwas',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [-10.0, -54.0, 4.45], look: [-47.0, -136.0, 15.0], fov: 58 },
          { f: 0.50, pos: [-17.5, -58.5, 5.05], look: [-47.5, -143.0, 18.0], fov: 59 },
          { f: 1.00, pos: [-24.5, -62.5, 5.65], look: [-48.0, -149.0, 21.0], fov: 60 },
        ],
      },
      {
        // Scene 5 (12.5s — MAIN HERO SCENE!): Behind-the-Bike Ride Across Crystalline Frozen Glacier Ice Lake Straight Into Glowing Raj Niwas & Blazing Northern Lights!
        id: '05-bike-chase-glacier-aurora-climax',
        dur: 12.5,
        grade: 'aurora',
        clockRange: [21.86, 22.00],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 46.0,
        simSpeed: 1.6,
        mood: 'aurora',
        placeName: 'Glacier Aurora Ride',
        keyframeFracs: [0.22, 0.72],
        bikeChase: {
          color: 'burgundy',
          rider: true,
          headlight: true,
          camBackStart: 3.35,
          camBackEnd: 3.70,
          camHeightStart: 1.80,
          camHeightEnd: 1.98,
          sideOffsetStart: 0.0,
          sideOffsetEnd: 0.0,
          lookAhead: 64.0,
          lookUpStart: 15.0,
          lookUpEnd: 19.5,
          fovStart: 60,
          fovEnd: 62,
          path: [
            [-10.0, -34.0, -0.58],
            [-17.5, -47.0, -0.58],
            [-25.0, -60.0, -0.58],
            [-32.5, -73.0, -0.58],
          ],
        },
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 38.0, gain: 0.34, fadeIn: 0.8, fadeOut: 1.4, loop: true },
      { file: 'shore_lap.ogg',   start: 0.0,  end: 6.8,  gain: 0.36, fadeIn: 0.5, fadeOut: 0.8, loop: true },
      { file: 'valley_bell.ogg', start: 6.4,  end: 10.2, gain: 0.44, fadeIn: 0.05, fadeOut: 1.0, loop: false },
      { file: 'valley_bell.ogg', start: 25.6, end: 29.5, gain: 0.44, fadeIn: 0.05, fadeOut: 1.0, loop: false },
      { file: 'valley_bell.ogg', start: 33.8, end: 37.5, gain: 0.42, fadeIn: 0.05, fadeOut: 1.2, loop: false },
    ],
  },

  {
    id: '4k-snowcity-30s-fast-raj-backside',
    kind: 'short',
    spline: true,
    continuousMotion: true,
    hardCuts: true,
    santoriniPaver: 'red',
    snowCity: true,
    christmasDecor: false,
    motionGraphics: false,
    title: '30s 4K Fast-Cut Snow City Short (Sia Snowman) · Blue-White Red Alley, Villa Aurelia, Unexplored Snowy Chalets/Palace/Forest & Extended Dense-Snow Backside of Raj Mahal Under Northern Lights (Zero Top/Panorama Views)',
    shots: [
      {
        // Scene 1 (4.2s — ANCHOR #1: MORE TIME): Snowy Blue-White Santorini Alley on Red Path emerging onto frozen Lago Sereno & glowing Raj Niwas!
        id: '01-snow-blue-alley-red-path',
        dur: 4.2,
        grade: 'dusk',
        clockRange: [18.95, 19.12],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 3.0,
        simSpeed: 1.35,
        mood: 'dusk',
        placeName: 'Via del Tramonto',
        keyframeFracs: [0.22, 0.85],
        wps: [
          { f: 0.00, pos: [-16.1,  -2.0, 1.56], look: [-16.8, -16.0, 1.78], fov: 60 },
          { f: 0.42, pos: [-16.3,  -7.8, 1.55], look: [-22.0, -50.0, 2.55], fov: 59 },
          { f: 1.00, pos: [-19.2, -21.2, 2.06], look: [-43.0, -95.0, 3.25], fov: 57 },
        ],
      },
      {
        // Scene 2 (4.2s — ANCHOR #2: MORE TIME): Snow-Blanketed Central Bungalow (Villa Aurelia) in Rosy-Winter Twilight, Glowing Veranda, Icicles & Red Hex Driveway!
        id: '02-snow-villa-aurelia',
        dur: 4.2,
        grade: 'sunset',
        clockRange: [17.78, 18.04],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 10.0,
        simSpeed: 1.3,
        mood: 'sunset',
        placeName: 'Villa Aurelia',
        keyframeFracs: [0.28, 0.82],
        wps: [
          { f: 0.00, pos: [ -9.2, -20.6, 3.85], look: [8.4, 4.4, 2.75], fov: 56 },
          { f: 0.50, pos: [ -4.0, -17.0, 2.55], look: [8.0, 3.8, 2.45], fov: 56 },
          { f: 1.00, pos: [  1.6, -13.2, 1.92], look: [6.8, 2.8, 2.20], fov: 58 },
        ],
      },
      {
        // Scene 3 (2.0s — FAST UNEXPLORED #1): Snowy Swiss Wooden Covered Bridge & Alpine Chalet on Frozen Fiume Aare West!
        id: '03-unexplored-swiss-chalet-covered-bridge',
        dur: 2.0,
        grade: 'dusk',
        clockRange: [19.04, 19.16],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 16.0,
        simSpeed: 1.4,
        mood: 'dusk',
        placeName: 'Fiume Aare',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [-144.0, -86.0, 3.40], look: [-163.5, -62.0, 3.60], fov: 58 },
          { f: 0.50, pos: [-148.5, -81.5, 3.15], look: [-164.5, -58.5, 3.55], fov: 58 },
          { f: 1.00, pos: [-153.0, -77.0, 2.95], look: [-165.5, -55.0, 3.50], fov: 58 },
        ],
      },
      {
        // Scene 4 (2.0s — FAST UNEXPLORED #2): Snowy Surya Mahal Royal Water Palace (Frozen Jal-Mandapa Pavilion & Glowing Sandstone Arches)!
        id: '04-unexplored-snow-surya-water-palace',
        dur: 2.0,
        grade: 'dusk',
        clockRange: [19.05, 19.18],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 20.0,
        simSpeed: 1.4,
        mood: 'dusk',
        placeName: 'Surya Jal-Mandapa',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [ 88.5, -17.5, 4.10], look: [120.0,  5.0, 2.60], fov: 57 },
          { f: 0.50, pos: [ 95.0, -14.5, 3.60], look: [122.0,  6.0, 2.55], fov: 57 },
          { f: 1.00, pos: [101.5, -11.5, 3.20], look: [124.0,  7.0, 2.50], fov: 57 },
        ],
      },
      {
        // Scene 5 (2.0s — FAST UNEXPLORED #3): Snowy Ponte dei Fiori Arched Cobble Bridge, Glowing Vintage Streetlamps & Wisteria Villa over Frozen Fiume Aare!
        id: '05-unexplored-ponte-fiori-snow-dusk',
        dur: 2.0,
        grade: 'dusk',
        clockRange: [19.04, 19.16],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 24.0,
        simSpeed: 1.45,
        mood: 'dusk',
        placeName: 'Ponte dei Fiori',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [-139.8, -92.5, 2.35], look: [-138.6, -54.0, 3.60], fov: 58 },
          { f: 0.50, pos: [-139.8, -86.0, 2.48], look: [-138.6, -52.0, 3.55], fov: 58 },
          { f: 1.00, pos: [-139.8, -79.5, 2.62], look: [-138.6, -50.0, 3.50], fov: 58 },
        ],
      },
      {
        // Scene 6 (2.0s — FAST UNEXPLORED #4): Snowy Nordic Lantern Forest Cathedral under Blazing Electric-Emerald Northern Lights!
        id: '06-unexplored-nordic-lantern-forest-aurora',
        dur: 2.0,
        grade: 'aurora',
        clockRange: [21.85, 21.96],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 28.0,
        simSpeed: 1.55,
        mood: 'aurora',
        placeName: 'Bosco Aurora',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [9.0, 74.0, 1.95], look: [9.6, 138.0, 21.0], fov: 60 },
          { f: 0.50, pos: [9.2, 80.5, 1.98], look: [9.8, 144.0, 22.5], fov: 60 },
          { f: 1.00, pos: [9.4, 87.0, 2.02], look: [10.0, 150.0, 24.0], fov: 60 },
        ],
      },
      {
        // Scene 7 (3.6s — ANCHOR #3 PART A: BACKSIDE RAJ MAHAL + DENSE SNOW + AURORA): Sweeping Low Glide on Frozen Backside Ice Behind Raj Niwas Mahal Framing Its Full Glowing Backside Domes, Carved Balconies & Blazing Northern Lights!
        id: '07-backside-raj-mahal-dense-snow-aurora',
        dur: 3.6,
        grade: 'aurora',
        clockRange: [21.84, 21.98],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        extraDenseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 34.0,
        simSpeed: 1.65,
        mood: 'aurora',
        placeName: 'Raj Niwas South',
        keyframeFracs: [0.20, 0.80],
        wps: [
          { f: 0.00, pos: [-78.0, -126.5, 3.15], look: [-45.5, -86.0, 12.2], fov: 59 },
          { f: 0.50, pos: [-62.0, -125.5, 2.95], look: [-45.5, -84.0, 13.5], fov: 60 },
          { f: 1.00, pos: [-46.0, -124.5, 2.85], look: [-45.5, -82.0, 14.8], fov: 60 },
        ],
      },
      {
        // Scene 8 (2.4s — ANCHOR #3 PART B: UNEXPLORED BACKSIDE SHORE & CHHATRI): Unexplored Backside Bhojtal Dakshin Ghat & Snowy South Cove Bridge Behind Raj Mahal Looking Into Huge Emerald-Violet Northern Lights!
        id: '08-backside-dakshin-ghat-south-cove-aurora',
        dur: 2.4,
        grade: 'aurora',
        clockRange: [21.86, 22.00],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        extraDenseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 40.0,
        simSpeed: 1.65,
        mood: 'aurora',
        placeName: 'Dakshin Ghat',
        keyframeFracs: [0.50],
        wps: [
          { f: 0.00, pos: [  0.0, -112.0, 2.85], look: [-32.0, -168.0, 16.5], fov: 60 },
          { f: 0.50, pos: [ -7.5, -118.5, 2.65], look: [-38.0, -172.0, 18.0], fov: 60 },
          { f: 1.00, pos: [-15.0, -124.5, 2.45], look: [-44.0, -176.0, 19.5], fov: 60 },
        ],
      },
      {
        // Scene 9 (7.6s — MAIN HERO CLIMAX · ANCHOR #3 PART C!): Behind-the-Bike Ride Across the Unexplored Snowy South Grand Bridge Behind Raj Mahal Into Dense Swirling Snow & Massive Emerald-Violet Northern Lights!
        id: '09-bike-chase-backside-raj-mahal-dense-snow-aurora',
        dur: 7.6,
        grade: 'aurora',
        clockRange: [21.86, 22.00],
        rainRange: [0.0, 0.0],
        snow: true,
        snowCity: true,
        christmasDecor: false,
        denseSnow: true,
        extraDenseSnow: true,
        glacier: true,
        diwali: false,
        santoriniPaver: 'red',
        simOffset: 46.0,
        simSpeed: 1.7,
        mood: 'aurora',
        placeName: 'Backside Aurora Ride',
        keyframeFracs: [0.15, 0.50, 0.88],
        bikeChase: {
          color: 'burgundy',
          rider: true,
          headlight: true,
          camBackStart: 3.30,
          camBackEnd: 3.65,
          camHeightStart: 1.78,
          camHeightEnd: 1.96,
          sideOffsetStart: 0.0,
          sideOffsetEnd: 0.0,
          lookAhead: 62.0,
          lookUpStart: 15.5,
          lookUpEnd: 20.0,
          fovStart: 61,
          fovEnd: 63,
          path: [
            [10.0,  -84.0, 0.45],
            [10.0,  -95.5, 2.15],
            [10.0, -105.5, 2.55],
            [10.0, -115.5, 2.05],
            [10.0, -126.5, 0.45],
          ],
        },
      },
    ],
    audio: [
      { file: 'breeze.ogg',      start: 0.0,  end: 30.0, gain: 0.34, fadeIn: 0.5, fadeOut: 1.2, loop: true },
      { file: 'valley_bell.ogg', start: 0.4,  end: 3.8,  gain: 0.38, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 16.4, end: 20.0, gain: 0.44, fadeIn: 0.05, fadeOut: 0.9, loop: false },
      { file: 'valley_bell.ogg', start: 26.2, end: 29.6, gain: 0.44, fadeIn: 0.05, fadeOut: 1.0, loop: false },
    ],
  },
];

// =========================================================================
// CLI ARGUMENT PARSER (Clean text-free is DEFAULT!)
// =========================================================================
function parseArgs(argv) {
  const out = {
    short: '4k-short-24h-city-journey',
    format: 'short-4k',
    fps: 30,
    keyframesOnly: false,
    withTitles: false, // Clean text-free by default! Pass --with-titles for minimalist serif place names ONLY.
    noCaptions: false,
    motionGraphics: false,
    includeStylized: false,
    software: false,
    list: false,
    music: '',
    outDir: resolve(ROOT, 'evidence/bungalow-lake-city/cinema-4k'),
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--list') out.list = true;
    else if (a === '--keyframes-only') out.keyframesOnly = true;
    else if (a === '--with-titles') out.withTitles = true;
    else if (a === '--no-captions') { out.withTitles = false; out.noCaptions = true; }
    else if (a === '--motion-graphics') out.motionGraphics = true;
    else if (a === '--include-stylized') out.includeStylized = true;
    else if (a === '--software') out.software = true;
    else if (a === '--short' && argv[i + 1]) out.short = argv[++i];
    else if (a === '--format' && argv[i + 1]) out.format = argv[++i];
    else if (a === '--fps' && argv[i + 1]) out.fps = Math.max(24, Math.min(60, Number(argv[++i]) || 30));
    else if (a === '--music' && argv[i + 1]) out.music = argv[++i];
    else if (a === '--out-dir' && argv[i + 1]) out.outDir = resolve(argv[++i]);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));

if (args.list) {
  console.log('\nAvailable 4K Photorealistic Cinema Videos (clean text-free by default):');
  for (const v of VIDEOS) {
    const dur = v.shots.reduce((a, x) => a + x.dur, 0);
    console.log(`  - ${v.id} [${v.kind}] (${dur.toFixed(1)}s, ${v.shots.length} chapters): ${v.title}`);
  }
  console.log('\nStrictly 4K Formats: short-4k (2160x3840), youtube-4k (3840x2160)');
  console.log('Optional flags: --with-titles (minimalist serif place name only), --music <file>, --keyframes-only');
  process.exit(0);
}

const fmt = FORMATS[args.format] || FORMATS['short-4k'];
const WIDTH = fmt.width;
const HEIGHT = fmt.height;
const FPS = args.fps;

const selectedVideos = args.short === 'all'
  ? VIDEOS
  : args.short === 'all-shorts'
    ? VIDEOS.filter((v) => v.kind === 'short')
    : VIDEOS.filter((v) => v.id === args.short || v.id.includes(args.short));

if (!selectedVideos.length) {
  console.error(`No 4K video matched "--short ${args.short}". Use --list to inspect IDs.`);
  process.exit(1);
}

const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ||
  '/Users/rishabh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'
);

function buildStudioHtml() {
  return `<!doctype html><html><head><meta charset="utf-8">
<style>html,body{margin:0;padding:0;overflow:hidden;background:#070b0a}#c{width:${WIDTH}px;height:${HEIGHT}px;display:block}</style>
</head><body>
<canvas id="c"></canvas>
<script src="/viewer.js"></script>
<script>
const W = ${WIDTH}, H = ${HEIGHT}, FPS = ${FPS};
const WITH_TITLES = ${args.withTitles};
const NO_CAPTIONS = ${args.noCaptions};
const FORCE_MG = ${args.motionGraphics};
const CINEMA_PURE = ${!args.includeStylized};
const IS_VERTICAL = H > W;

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

function evalWaypoints(wps, f, linear = false, useSpline = false) {
  if (f <= wps[0].f) return wps[0];
  if (f >= wps[wps.length - 1].f) return wps[wps.length - 1];
  for (let i = 0; i < wps.length - 1; i++) {
    const a = wps[i], b = wps[i + 1];
    if (f >= a.f && f <= b.f) {
      const span = Math.max(1e-4, b.f - a.f);
      const raw = clamp((f - a.f) / span, 0, 1);
      if (useSpline && wps.length >= 3) {
        const p0 = wps[Math.max(0, i - 1)];
        const p3 = wps[Math.min(wps.length - 1, i + 2)];
        // Smooth gentle ease at very start/end of the one-take, continuous flow everywhere inside
        const u = i === 0 ? (raw * 0.45 + smooth(raw) * 0.55) : (i === wps.length - 2 ? (raw * 0.45 + smooth(raw) * 0.55) : raw);
        return {
          pos: cr3(p0.pos, a.pos, b.pos, p3.pos, u),
          look: cr3(p0.look, a.look, b.look, p3.look, u),
          fov: cr1(p0.fov, a.fov, b.fov, p3.fov, u),
          cutFade: 0,
        };
      }
      // Continuous momentum blend for hard-cut viral reels (keeps camera moving briskly across cuts)
      const u = linear ? (raw * 0.78 + smooth(raw) * 0.22) : smooth(raw);
      return {
        pos: lerp3(a.pos, b.pos, u),
        look: lerp3(a.look, b.look, u),
        fov: lerp(a.fov, b.fov, u),
        cutFade: span < 0.11 ? Math.sin(raw * Math.PI) : 0,
      };
    }
  }
  return wps[wps.length - 1];
}

// Calm gyro-stabilized camera progress: soft edge ease, steady meditative middle rotation
function calmProgress(f) {
  const x = clamp(f, 0, 1);
  return x * 0.74 + smooth(x) * 0.26;
}

// Smooth Catmull-Rom 2D/3D path spline for behind-the-bike Snow City chases
function evalBikePathPoint(pts, u) {
  const n = pts.length;
  if (n === 1) return [pts[0][0], pts[0][1], pts[0][2] ?? null];
  const s = clamp(u, 0, 1) * (n - 1);
  const i = Math.min(n - 2, Math.floor(s));
  const t = s - i;
  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[i + 1];
  const p3 = pts[Math.min(n - 1, i + 2)];
  const x = cr1(p0[0], p1[0], p2[0], p3[0], t);
  const y = cr1(p0[1], p1[1], p2[1], p3[1], t);
  const hasZ = p1[2] !== undefined && p2[2] !== undefined;
  const z = hasZ ? cr1(p0[2] ?? p1[2], p1[2], p2[2], p3[2] ?? p2[2], t) : null;
  return [x, y, z];
}

function evalBikePathArcDist(pts, u) {
  const steps = 48;
  const maxS = Math.max(1, Math.round(steps * clamp(u, 0, 1)));
  let dist = 0;
  let prev = evalBikePathPoint(pts, 0);
  for (let k = 1; k <= maxS; k++) {
    const cur = evalBikePathPoint(pts, (k / maxS) * clamp(u, 0, 1));
    dist += Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
    prev = cur;
  }
  return dist;
}

function evalShotCamera(shot, localF, activeVideo) {
  if (shot.pan360) {
    const p = shot.pan360;
    const u = calmProgress(localF);
    const p0 = p.posStart || p.pos;
    const p1 = p.posEnd || p0;
    const base = lerp3(p0, p1, smooth(localF));
    const ang = ((p.startDeg ?? 220) + (p.sweepDeg ?? -360) * u) * Math.PI / 180;
    const driftR = p.driftRadius || 0;
    const cx = base[0] + Math.cos(ang + Math.PI * 0.5) * driftR;
    const cy = base[1] + Math.sin(ang + Math.PI * 0.5) * driftR;
    const cz = base[2];
    const r = p.lookRadius ?? 68;
    const lz = lerp(p.lookZStart ?? p.lookZ ?? 3.2, p.lookZEnd ?? p.lookZ ?? 3.2, smooth(localF));
    return {
      pos: [cx, cy, cz],
      look: [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, lz],
      fov: lerp(p.fovStart ?? p.fov ?? 58, p.fovEnd ?? p.fov ?? 58, smooth(localF)),
      cutFade: 0,
    };
  }
  if (shot.orbit360) {
    const o = shot.orbit360;
    const u = calmProgress(localF);
    const ang = ((o.startDeg ?? 32) + (o.sweepDeg ?? -360) * u) * Math.PI / 180;
    const rad = lerp(o.radiusStart ?? o.radius ?? 36, o.radiusEnd ?? o.radius ?? 39, smooth(localF));
    const cz = lerp(o.zStart ?? o.z ?? 12.0, o.zEnd ?? o.z ?? 15.5, smooth(localF));
    const c = o.center;
    const lx = c[0] + (o.lookOffsetX || 0);
    const ly = c[1] + (o.lookOffsetY || 0);
    const lz = lerp(o.lookZStart ?? o.lookZ ?? 3.4, o.lookZEnd ?? o.lookZ ?? 3.6, smooth(localF));
    return {
      pos: [c[0] + Math.cos(ang) * rad, c[1] + Math.sin(ang) * rad, cz],
      look: [lx, ly, lz],
      fov: lerp(o.fovStart ?? o.fov ?? 56, o.fovEnd ?? o.fov ?? 57, smooth(localF)),
      cutFade: 0,
    };
  }
  return evalWaypoints(shot.wps, localF, Boolean(activeVideo?.continuousMotion), Boolean(activeVideo?.spline || shot.spline));
}

// Subtle optical cinema vignette
const vigGrad = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.36, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.58);
vigGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
vigGrad.addColorStop(0.75, 'rgba(5,9,10,0.05)');
vigGrad.addColorStop(1.0, 'rgba(4,7,8,0.24)');

// Deterministic multi-depth optical cinema snowfall overlay (activated ONLY on shot.denseSnow!)
// Fine photorealistic 4K snow crystals across 3 parallax planes (zero oversized white circles!).
const DENSE_SNOW_FLAKES = Array.from({ length: 440 }, (_, i) => {
  const layer = i < 270 ? 0 : (i < 400 ? 1 : 2); // 0=far crisp, 1=mid drift, 2=near subtle soft bokeh
  const s1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  const s2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
  const s3 = Math.sin(i * 419.2 + 371.9) * 43758.5453;
  const r1 = s1 - Math.floor(s1);
  const r2 = s2 - Math.floor(s2);
  const r3 = s3 - Math.floor(s3);
  return {
    layer,
    x0: r1,
    y0: r2,
    r: layer === 0 ? (0.85 + r3 * 0.78) : layer === 1 ? (1.55 + r3 * 1.15) : (2.7 + r3 * 1.8),
    vy: layer === 0 ? (0.052 + r3 * 0.030) : layer === 1 ? (0.098 + r3 * 0.048) : (0.155 + r3 * 0.070),
    vx: (layer === 0 ? 0.014 : layer === 1 ? 0.025 : 0.038) * (0.55 + r3 * 0.85),
    swayAmp: layer === 0 ? 0.009 : layer === 1 ? 0.017 : 0.026,
    swayFreq: 0.58 + r1 * 0.88,
    ph: r2 * Math.PI * 2,
    alpha: layer === 0 ? (0.30 + r3 * 0.28) : layer === 1 ? (0.34 + r3 * 0.28) : (0.14 + r3 * 0.14),
  };
});

function drawDenseCinemaSnow(simT, mood, isBikeChase, extraDense = false) {
  const scale = IS_VERTICAL ? (W / 1080) : (H / 1080);
  const baseRgb = mood === 'aurora'
    ? '226,252,249'
    : mood === 'sunset'
      ? '255,238,232'
      : '238,246,255';
  const count = extraDense ? DENSE_SNOW_FLAKES.length : 280;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < count; i++) {
    const fl = DENSE_SNOW_FLAKES[i];
    const yFrac = (((fl.y0 + simT * fl.vy) % 1.08) + 1.08) % 1.08 - 0.04;
    const xDrift = fl.x0 + simT * fl.vx + Math.sin(simT * fl.swayFreq + fl.ph) * fl.swayAmp;
    const xFrac = ((xDrift % 1.08) + 1.08) % 1.08 - 0.04;
    const px = xFrac * W;
    const py = yFrac * H;
    const rad = fl.r * scale;
    // Warm golden headlight catchlight on snowflakes drifting through the scooter beam!
    let rgb = baseRgb;
    let a = fl.alpha * (extraDense ? 1.18 : 1.0);
    if (isBikeChase && yFrac > 0.54 && yFrac < 0.92 && Math.abs(xFrac - 0.5) < 0.24) {
      rgb = '255,238,198';
      a = Math.min(0.84, a * 1.42);
    }
    if (fl.layer === 0) {
      ctx.fillStyle = \`rgba(\${rgb},\${Math.min(0.82, a).toFixed(3)})\`;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const grad = ctx.createRadialGradient(px, py, 0, px, py, rad * (fl.layer === 2 ? 1.55 : 1.30));
      grad.addColorStop(0.0, \`rgba(\${rgb},\${Math.min(0.82, a).toFixed(3)})\`);
      grad.addColorStop(0.45, \`rgba(\${rgb},\${Math.min(0.45, a * 0.45).toFixed(3)})\`);
      grad.addColorStop(1.0, \`rgba(\${rgb},0)\`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, rad * (fl.layer === 2 ? 1.55 : 1.30), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// Optional whisper-minimal luxury serif place name ONLY (zero subtitles, zero descriptions, zero boxes!)
function drawMinimalPlaceName(placeName, localT, shotDur, useMG, mood) {
  const show = (WITH_TITLES || (useMG && !NO_CAPTIONS)) && Boolean(placeName);
  if (!show) return;
  const inA = clamp((localT - 0.65) / 0.85, 0, 1);
  const outA = useMG
    ? clamp((4.25 - localT) / 0.90, 0, 1) // Dissolves mid-shot so second half is pure uninterrupted 4K scenery
    : clamp((shotDur - localT - 0.65) / 0.85, 0, 1);
  const alpha = Math.min(inA, outA);
  if (alpha <= 0.01) return;

  const easeIn = 1 - Math.pow(1 - inA, 3);
  const easeOut = 1 - Math.pow(1 - outA, 2);
  const ySlide = (1 - easeIn) * (IS_VERTICAL ? 22 : 14);
  const lineExpand = Math.min(easeIn, easeOut);

  ctx.save();
  // Feather-soft sky contrast veil ONLY while title is visible (keeps bright sunlit/monsoon titles razor-legible)
  if (IS_VERTICAL) {
    const scrim = ctx.createLinearGradient(0, 0, 0, H * 0.22);
    scrim.addColorStop(0.0, \`rgba(8,11,14,\${(alpha * 0.28).toFixed(3)})\`);
    scrim.addColorStop(0.65, \`rgba(8,11,14,\${(alpha * 0.14).toFixed(3)})\`);
    scrim.addColorStop(1.0, 'rgba(8,11,14,0)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, W, Math.round(H * 0.22));
  }

  ctx.globalAlpha = alpha * 0.94;
  const fontPx = IS_VERTICAL ? Math.round(W * 0.035) : Math.round(H * 0.032);
  ctx.font = \`300 \${fontPx}px "Didot", "Baskerville", "Cormorant Garamond", "Georgia", serif\`;
  ctx.fillStyle = mood === 'aurora' ? '#eefcf9' : '#fbf7ee';
  ctx.shadowColor = 'rgba(0,0,0,0.68)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 4;
  ctx.textAlign = 'center';

  // Wide editorial letter-spacing for timeless cinema title aesthetic
  const tracked = placeName.toUpperCase().split('').join('\u200A\u200A');
  const yPos = (IS_VERTICAL ? Math.round(H * 0.118) : Math.round(H * 0.895)) + ySlide;
  ctx.fillText(tracked, W * 0.5, yPos);

  // Delicate animated hairline beneath place name (icy aqua for Aurora Glacier, champagne gold otherwise)
  const lineW = Math.round(fontPx * 2.8 * lineExpand);
  if (lineW > 2) {
    const rgb = mood === 'aurora' ? '156,244,228' : '235,198,128';
    const g = ctx.createLinearGradient((W - lineW) * 0.5, 0, (W + lineW) * 0.5, 0);
    g.addColorStop(0.0, \`rgba(\${rgb},0)\`);
    g.addColorStop(0.25, \`rgba(\${rgb},0.88)\`);
    g.addColorStop(0.75, \`rgba(\${rgb},0.88)\`);
    g.addColorStop(1.0, \`rgba(\${rgb},0)\`);
    ctx.shadowBlur = 0;
    ctx.fillStyle = g;
    ctx.fillRect((W - lineW) * 0.5, yPos + Math.round(fontPx * 0.44), lineW, 2);
  }
  ctx.restore();
}

// Luxury cinema motion graphics: architectural champagne-gold frame accents, mood rim-glow,
// organic light-motes, opening/closing serif monogram & luminous optical cut transitions.
const BOKEH_SEEDS = Array.from({ length: 18 }, (_, i) => ({
  x: ((i * 73.13 + 17) % 100) / 100,
  y: ((i * 41.77 + 29) % 100) / 100,
  r: 4 + (i % 5) * 4.2,
  vx: ((i % 2 === 0 ? 1 : -1) * (0.004 + (i % 4) * 0.002)),
  vy: -(0.006 + (i % 3) * 0.004),
  ph: i * 1.37,
}));

function drawCinemaMotionGraphics(shot, shotIdx, totalShots, localT, globalT, totalDur) {
  const useMG = FORCE_MG || Boolean(activeVideo?.motionGraphics);
  if (!useMG) return;

  const mood = shot.mood || 'golden';

  // 1. Subtle mood-matched atmospheric optical halo (photographic lens bloom at upper/lower frame edges)
  ctx.save();
  const haloColor = mood === 'aurora'
    ? 'rgba(84,238,196,0.11)'
    : mood === 'sunset'
      ? 'rgba(248,142,162,0.11)'
      : mood === 'dawn'
        ? 'rgba(244,176,136,0.10)'
        : mood === 'monsoon'
          ? 'rgba(176,204,220,0.08)'
          : 'rgba(255,216,148,0.09)';
  const halo = ctx.createRadialGradient(W * 0.5, H * 0.14, W * 0.04, W * 0.5, H * 0.18, W * 0.85);
  halo.addColorStop(0.0, haloColor);
  halo.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);

  // 2. Restrained photographic floating bokeh motes (warm golden dust in dawn/golden/sunset, icy crystal glints in glacier aurora)
  if (mood === 'golden' || mood === 'sunset' || mood === 'dawn' || mood === 'aurora') {
    const moteRgb = mood === 'aurora'
      ? '185,252,240'
      : mood === 'sunset'
        ? '255,204,178'
        : '255,226,164';
    const scaleR = IS_VERTICAL ? W / 1080 : H / 1080;
    for (let i = 0; i < BOKEH_SEEDS.length; i++) {
      const b = BOKEH_SEEDS[i];
      const bx = (((b.x + globalT * b.vx) % 1) + 1) % 1;
      const by = (((b.y + globalT * b.vy) % 1) + 1) % 1;
      // Keep central composition clean; motes gently drift in upper/outer regions
      const edgeBias = Math.min(1, Math.hypot((bx - 0.5) * 1.4, (by - 0.5) * 1.2));
      const twinkle = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(globalT * 1.4 + b.ph), 2);
      const a = (mood === 'aurora' ? 0.18 : 0.13) * edgeBias * twinkle;
      if (a < 0.015) continue;
      const px = bx * W, py = by * H, rad = b.r * scaleR;
      const mg = ctx.createRadialGradient(px, py, 0, px, py, rad * 2.4);
      mg.addColorStop(0.0, \`rgba(\${moteRgb},\${a.toFixed(3)})\`);
      mg.addColorStop(0.45, \`rgba(\${moteRgb},\${(a * 0.35).toFixed(3)})\`);
      mg.addColorStop(1.0, \`rgba(\${moteRgb},0)\`);
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(px, py, rad * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 3. Architectural champagne-gold minimalist corner ticks (breathe delicately in safe margins)
  ctx.save();
  const padX = Math.round(W * 0.055);
  const padY = Math.round(H * 0.045);
  const tick = Math.round(Math.min(W, H) * 0.028);
  const frameAlpha = 0.28 * clamp(globalT / 1.2, 0, 1) * clamp((totalDur - globalT) / 1.0, 0, 1);
  if (frameAlpha > 0.01) {
    ctx.strokeStyle = mood === 'aurora'
      ? \`rgba(196,242,248,\${frameAlpha.toFixed(3)})\`
      : \`rgba(238,208,148,\${frameAlpha.toFixed(3)})\`;
    ctx.lineWidth = Math.max(2, Math.round(W * 0.0012));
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

    // Subtle ultra-thin cinema progress hairline along bottom margin
    const barW = W - padX * 2;
    const barY = H - Math.round(padY * 0.62);
    ctx.fillStyle = \`rgba(255,255,255,\${(frameAlpha * 0.28).toFixed(3)})\`;
    ctx.fillRect(padX, barY, barW, 2);
    ctx.fillStyle = mood === 'aurora'
      ? \`rgba(164,244,232,\${(frameAlpha * 1.45).toFixed(3)})\`
      : \`rgba(238,204,136,\${(frameAlpha * 1.45).toFixed(3)})\`;
    ctx.fillRect(padX, barY, Math.round(barW * clamp(globalT / totalDur, 0, 1)), 2);
  }
  ctx.restore();

  // 4. Opening luxury serif title reveal (first 3.6s over dawn aerial) — zero descriptions!
  if (!NO_CAPTIONS && activeVideo.openingTitle && globalT < 3.9) {
    const inA = clamp((globalT - 0.35) / 0.95, 0, 1);
    const outA = clamp((3.8 - globalT) / 0.95, 0, 1);
    const a = Math.min(inA, outA);
    if (a > 0.01) {
      const ease = 1 - Math.pow(1 - inA, 3);
      ctx.save();
      ctx.globalAlpha = a * 0.94;
      const fs = IS_VERTICAL ? Math.round(W * 0.056) : Math.round(H * 0.052);
      ctx.font = \`300 \${fs}px "Didot", "Baskerville", "Cormorant Garamond", "Georgia", serif\`;
      ctx.fillStyle = '#fcf8ef';
      ctx.shadowColor = 'rgba(0,0,0,0.52)';
      ctx.shadowBlur = 34;
      ctx.shadowOffsetY = 4;
      ctx.textAlign = 'center';
      const txt = activeVideo.openingTitle.toUpperCase().split('').join('\u200A\u200A\u200A');
      const yMid = Math.round(H * 0.165) + (1 - ease) * 26;
      ctx.fillText(txt, W * 0.5, yMid);
      const rw = Math.round(fs * 3.4 * Math.min(ease, outA));
      const lg = ctx.createLinearGradient((W - rw) * 0.5, 0, (W + rw) * 0.5, 0);
      lg.addColorStop(0, 'rgba(238,204,136,0)');
      lg.addColorStop(0.2, 'rgba(238,204,136,0.9)');
      lg.addColorStop(0.8, 'rgba(238,204,136,0.9)');
      lg.addColorStop(1, 'rgba(238,204,136,0)');
      ctx.shadowBlur = 0;
      ctx.fillStyle = lg;
      ctx.fillRect((W - rw) * 0.5, yMid + Math.round(fs * 0.48), rw, 2);
      ctx.restore();
    }
  }

  // 5. Closing luxury serif signature (final 2.8s over Glacier Aurora sky)
  if (!NO_CAPTIONS && activeVideo.closingTitle && globalT > totalDur - 3.2) {
    const tRem = totalDur - globalT;
    const inA = clamp((3.1 - tRem) / 0.85, 0, 1);
    const outA = clamp((tRem - 0.25) / 0.75, 0, 1);
    const a = Math.min(inA, outA);
    if (a > 0.01) {
      const ease = 1 - Math.pow(1 - inA, 3);
      ctx.save();
      ctx.globalAlpha = a * 0.92;
      const fs = IS_VERTICAL ? Math.round(W * 0.044) : Math.round(H * 0.040);
      ctx.font = \`300 \${fs}px "Didot", "Baskerville", "Cormorant Garamond", "Georgia", serif\`;
      ctx.fillStyle = '#eefbf8';
      ctx.shadowColor = 'rgba(0,0,0,0.60)';
      ctx.shadowBlur = 30;
      ctx.textAlign = 'center';
      const txt = activeVideo.closingTitle.toUpperCase().split('').join('\u200A\u200A\u200A');
      const yPos = Math.round(H * 0.145) + (1 - ease) * 18;
      ctx.fillText(txt, W * 0.5, yPos);
      const rw = Math.round(fs * 2.8 * Math.min(ease, outA));
      const lg = ctx.createLinearGradient((W - rw) * 0.5, 0, (W + rw) * 0.5, 0);
      lg.addColorStop(0, 'rgba(156,244,228,0)');
      lg.addColorStop(0.25, 'rgba(156,244,228,0.82)');
      lg.addColorStop(0.75, 'rgba(156,244,228,0.82)');
      lg.addColorStop(1, 'rgba(156,244,228,0)');
      ctx.shadowBlur = 0;
      ctx.fillStyle = lg;
      ctx.fillRect((W - rw) * 0.5, yPos + Math.round(fs * 0.46), rw, 2);
      ctx.restore();
    }
  }
}

let v = null, lc = null;
let activeVideo = null, curShotIdx = -1, lastClockRebuild = -99, curGlacierOn = false, curDiwaliOn = false, curSnowCityOn = false, curXmasDecorOn = false;
const EXTRA_CINEMA_HIDE = new Set([
  'vlc-life-residents-forearms', 'vlc-life-residents-shins',
  'vlc-life-peacock-bowl', 'vlc-life-peacock-bowl-water',
  'vlc-chai-stream',
]);
function applyCinemaPure() {
  if (!CINEMA_PURE || !lc) return;
  lc.setPhotorealCinemaMode?.(true);
  lc.group?.traverse?.((o) => {
    if (EXTRA_CINEMA_HIDE.has(o.name)) o.visible = false;
  });
}

window.initStudio = async () => {
  const sceneData = await fetch('/scene.json').then((r) => r.json());
  v = window.v = new FloorForgeViewer(document.getElementById('c'), { quality: 'ultra' });
  v.autoQuality = false;
  v.frameInsets = { top: 0, bottom: 0, left: 0, right: 0 };
  v.setScene(sceneData);
  v.hud?.setLocked?.(true);
  v.hud?.show?.(false);
  if (v.hud?.el) v.hud.el.style.display = 'none';
  v.paused = true;
  v.resize();
  v.setMode('solid');
  lc = v.lakeCity;
  if (lc?.uiRoot) lc.uiRoot.style.display = 'none';
  if (lc?.toolbar) lc.toolbar.style.display = 'none';
  lc?.exitAllInteractive?.();
  lc?.setVisible?.(true);

  const packRes = lc?.assetPackReady ? await lc.assetPackReady : { mode: 'offline-procedural', loaded: {} };
  applyCinemaPure();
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

window.loadVideo = (vidDef) => {
  activeVideo = vidDef;
  curShotIdx = -1;
  lastClockRebuild = -99;
  curGlacierOn = false;
  curDiwaliOn = false;
  curSnowCityOn = false;
  curXmasDecorOn = false;
  lc.exitAllInteractive();
  applyCinemaPure();
  lc.setWinterSnowCityMode?.(false, { instant: true, withChristmas: false });
  lc.setWinterSnowfall(false);
  lc.setLakeFrozen('all', false, { instant: true });
  lc.setDiwaliMode?.(false, { applyTwilight: false, instant: true });
  if (lc.activa) {
    lc.ridingActiva = false;
    lc.activa.riderActive = false;
    lc.activa.group.visible = false;
  }
  lc.avatar?.setVisible?.(false);
  return {
    totalDur: vidDef.shots.reduce((a, x) => a + x.dur, 0),
    shotCount: vidDef.shots.length,
  };
};

window.renderStudioFrame = async (globalT, { format = 'jpeg', quality = 0.94 } = {}) => {
  const shots = activeVideo.shots;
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
  const simT = (shot.simOffset || 0) + localT * (shot.simSpeed || 1.0);

  let targetRain = 0, targetHour = 16.0, explicitGrade = shot.grade || null;
  if (Array.isArray(shot.gradeSequence) && shot.gradeSequence.length) {
    let seg = shot.gradeSequence[0], nextSeg = shot.gradeSequence[0];
    for (let i = 0; i < shot.gradeSequence.length; i++) {
      if (localF >= shot.gradeSequence[i].f) {
        seg = shot.gradeSequence[i];
        nextSeg = shot.gradeSequence[Math.min(shot.gradeSequence.length - 1, i + 1)];
      }
    }
    const span = Math.max(1e-4, nextSeg.f - seg.f);
    const u = nextSeg === seg ? 0 : clamp((localF - seg.f) / span, 0, 1);
    explicitGrade = seg.grade;
    targetHour = lerp(seg.clock ?? 18.0, nextSeg.clock ?? seg.clock ?? 18.0, u);
    targetRain = lerp(seg.rain ?? 0, nextSeg.rain ?? seg.rain ?? 0, u);
  } else {
    if (Array.isArray(shot.clockRange)) targetHour = lerp(shot.clockRange[0], shot.clockRange[1], localF);
    if (Array.isArray(shot.rainRange)) targetRain = lerp(shot.rainRange[0], shot.rainRange[1], localF);
  }

  const wantSnowCity = Boolean(shot.snowCity ?? activeVideo?.snowCity);
  const wantXmasDecor = wantSnowCity ? (shot.christmasDecor ?? activeVideo?.christmasDecor ?? true) : false;
  const wantGlacier = wantSnowCity ? (shot.glacier !== false) : Boolean(shot.glacier);
  if (shotChanged || wantSnowCity !== curSnowCityOn || wantXmasDecor !== curXmasDecorOn) {
    lc.setWinterSnowCityMode?.(wantSnowCity, { instant: true, withChristmas: wantXmasDecor });
    curSnowCityOn = wantSnowCity;
    curXmasDecorOn = wantXmasDecor;
    curGlacierOn = wantSnowCity;
  }
  if (shotChanged || wantGlacier !== curGlacierOn) {
    lc.setLakeFrozen('all', wantGlacier, { instant: true });
    curGlacierOn = wantGlacier;
  }
  const wantDiwali = Boolean(shot.diwali);
  if (shotChanged || wantDiwali !== curDiwaliOn) {
    lc.setDiwaliMode?.(wantDiwali, { applyTwilight: false, instant: true });
    curDiwaliOn = wantDiwali;
  }
  const wantSantorini = shot.santoriniPaver || activeVideo?.santoriniPaver || 'grey';
  if (lc.setSantoriniPaverMode && lc.santoriniPaverMode !== wantSantorini) {
    lc.setSantoriniPaverMode(wantSantorini);
  }
  const snowOn = Array.isArray(shot.snowRange) ? (localF >= 0.50) : (Boolean(shot.snow) || wantGlacier || wantSnowCity);
  lc.rainTarget = targetRain;
  lc.rainLevel = targetRain;
  lc.setWinterSnowfall(snowOn);

  const useFixedGrade = Boolean(explicitGrade) && (!Array.isArray(shot.clockRange) || ['aurora', 'overcast', 'sunset', 'dusk', 'golden', 'day'].includes(explicitGrade));
  if (useFixedGrade) {
    if (v.gradeName !== explicitGrade || shotChanged) {
      v.setGrade(explicitGrade);
      lc.timeOfDay = targetHour;
      lc.sharedUniforms.uClockHour.value = targetHour;
      lc.updateLighting(explicitGrade, { refreshShadow: true });
      v.metered = null;
      v.updateProbe();
      if (v.env.probe?.statsReady) await v.env.probe.statsReady;
      v.adapt(30);
    } else {
      lc.timeOfDay = targetHour;
      lc.sharedUniforms.uClockHour.value = targetHour;
      lc._updateRainOnly(targetRain);
    }
  } else {
    const needRebuild = shotChanged || Math.abs(targetHour - lastClockRebuild) >= 0.35;
    lc.setTimeOfDay(targetHour);
    if (needRebuild) {
      lastClockRebuild = targetHour;
      v.metered = null;
      v.updateProbe();
      if (v.env.probe?.statsReady) await v.env.probe.statsReady;
      v.adapt(shotChanged ? 30 : 12);
    }
  }

  let st;
  if (shot.bikeChase && lc.activa) {
    const bc = shot.bikeChase;
    const u = clamp(localF * 0.86 + smooth(localF) * 0.14, 0, 1);
    const pCur = evalBikePathPoint(bc.path, u);
    const pPrev = evalBikePathPoint(bc.path, Math.max(0, u - 0.015));
    const pNext = evalBikePathPoint(bc.path, Math.min(1, u + 0.015));
    const pFar = evalBikePathPoint(bc.path, Math.min(1, u + 0.075));
    const pPrev2 = evalBikePathPoint(bc.path, Math.max(0, u - 0.035));
    const pNext2 = evalBikePathPoint(bc.path, Math.min(1, u + 0.035));

    const dLen = Math.hypot(pNext[0] - pPrev[0], pNext[1] - pPrev[1]) || 1;
    const dx = (pNext[0] - pPrev[0]) / dLen;
    const dy = (pNext[1] - pPrev[1]) / dLen;
    const yaw = Math.atan2(-dx, dy);

    const yawA = Math.atan2(-(pCur[0] - pPrev2[0]), pCur[1] - pPrev2[1]);
    const yawB = Math.atan2(-(pNext2[0] - pCur[0]), pNext2[1] - pCur[1]);
    let dYaw = yawB - yawA;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;

    const px = pCur[0], py = pCur[1];
    const hintZ = pCur[2] !== null ? pCur[2] : (lc.sampler ? lc.sampler.landHeight(px, py) + 0.04 : 0.2);
    const yC = lc.activa._probeGroundY(px, -py, hintZ);
    const yF = lc.activa._probeGroundY(px + dx * 0.62, -(py + dy * 0.62), yC);
    const yR = lc.activa._probeGroundY(px - dx * 0.58, -(py - dy * 0.58), yC);
    const pitch = (Math.abs(yF - yR) < 0.60) ? clamp(Math.atan2(yF - yR, 1.26), -0.30, 0.30) : 0;

    if (bc.color && lc.activa.colorKey !== bc.color) lc.activa.setColor?.(bc.color);
    lc.ridingActiva = true;
    lc.activa.riderActive = true;
    lc.activa.headlightOn = bc.headlight !== false;
    lc.activa.group.visible = true;
    lc.activa.position.set(px, yC, -py);
    lc.activa.yaw = yaw;
    lc.activa.pitch = pitch;
    lc.activa.roll = clamp(dYaw * 0.55, -0.20, 0.20);
    lc.activa.steer = clamp(dYaw * 0.38, -0.18, 0.18);
    lc.activa.speed = 5.4;
    lc.activa.standAngle = 0.0;
    lc.activa.footDownBlend = 0.0;
    lc.activa.braking = false;
    lc.activa.suspBounce = Math.sin(simT * 6.4) * 0.004;
    const arcDist = evalBikePathArcDist(bc.path, u);
    if (lc.activa.frontWheel) lc.activa.frontWheel.rotation.x = -arcDist / 0.235;
    if (lc.activa.rearWheel) lc.activa.rearWheel.rotation.x = -arcDist / 0.205;
    lc.activa._syncTransform();
    if (bc.rider !== false) {
      lc.avatar?.setVisible?.(true);
      lc.activa.poseRider(lc.avatar, 0.016);
    } else {
      lc.avatar?.setVisible?.(false);
    }

    // Stabilized gimbal chase-camera right behind the rider, tilted up to showcase snow path + Northern Lights!
    const farLen = Math.hypot(pFar[0] - px, pFar[1] - py) || 1;
    const fdx = (pFar[0] - px) / farLen, fdy = (pFar[1] - py) / farLen;
    const cdxRaw = dx * 0.68 + fdx * 0.32, cdyRaw = dy * 0.68 + fdy * 0.32;
    const cLen = Math.hypot(cdxRaw, cdyRaw) || 1;
    const cdx = cdxRaw / cLen, cdy = cdyRaw / cLen;
    const rx = cdy, ry = -cdx; // right perpendicular in plan (x, y)
    const camBack = lerp(bc.camBackStart ?? 3.35, bc.camBackEnd ?? 3.70, smooth(localF));
    const camHeight = lerp(bc.camHeightStart ?? 1.80, bc.camHeightEnd ?? 1.98, smooth(localF));
    const sideOff = lerp(bc.sideOffsetStart ?? 0, bc.sideOffsetEnd ?? 0, smooth(localF));
    const lookAhead = bc.lookAhead ?? 58.0;
    const lookUp = lerp(bc.lookUpStart ?? 14.5, bc.lookUpEnd ?? 19.0, smooth(localF));
    st = {
      pos: [px - cdx * camBack + rx * sideOff, py - cdy * camBack + ry * sideOff, yC + camHeight],
      look: [px + cdx * lookAhead, py + cdy * lookAhead, yC + lookUp],
      fov: lerp(bc.fovStart ?? 60, bc.fovEnd ?? 62, smooth(localF)),
      cutFade: 0,
    };
  } else {
    if (lc.ridingActiva || lc.activa?.group?.visible) {
      lc.ridingActiva = false;
      if (lc.activa) {
        lc.activa.riderActive = false;
        lc.activa.group.visible = false;
      }
      lc.avatar?.setVisible?.(false);
    }
    st = evalShotCamera(shot, localF, activeVideo);
  }

  v.camera.fov = st.fov;
  v.camera.position.set(st.pos[0], st.pos[2], -st.pos[1]);
  v.camera.up.set(0, 1, 0);
  v.controls.target.set(st.look[0], st.look[2], -st.look[1]);
  v.controls.update();
  v.camera.lookAt(st.look[0], st.look[2], -st.look[1]);
  v.camera.updateProjectionMatrix();

  v.time = simT;
  if (v.canvas.width !== W || v.canvas.height !== H) v.resize();
  lc.syncForCapture(simT);
  if (shot.bikeChase && lc.activa?.headLight) {
    // Ensure glowing Activa LED beam strongly illuminates the snowy path ahead in Aurora/Dusk!
    lc.activa.headLight.intensity = 24;
    lc.activa.headLight.distance = 34;
    lc.activa.headLight.priority = 6.5;
    lc.activa.syncHeadLightPos?.();
    lc._updateLightPool?.(true);
  }
  const wSnow = lc.atmosphere?.winterSnow;
  if (wSnow?.material) {
    if (shot.denseSnow) {
      // Keep 3D flakes fine and crisp (prevents close-to-lens big white orbs); dense depth comes from drawDenseCinemaSnow!
      wSnow.material.size = 0.17;
      wSnow.material.opacity = Math.min(0.76, Math.max(0.56, (wSnow.material.opacity || 0.56) * 1.15));
    } else {
      wSnow.material.size = 0.21;
    }
  }
  if (shotChanged || Math.round(globalT * FPS) % 15 === 0) v.renderer.shadowMap.needsUpdate = true;
  if (shotChanged) v.adapt(24);
  else v.adapt(1 / FPS);
  v.updateLights(shotChanged);
  v.composer.render(1 / FPS);

  // Optional sunlit Alpine vibrancy polish on bright daylight viral reels
  if (activeVideo?.alpineColorPop && (shot.mood === 'day' || shot.mood === 'golden')) {
    ctx.save();
    ctx.filter = shot.mood === 'day'
      ? 'contrast(1.06) saturate(1.14) brightness(1.02)'
      : 'contrast(1.05) saturate(1.10) brightness(1.01)';
    ctx.drawImage(v.canvas, 0, 0, W, H);
    ctx.restore();
  } else {
    ctx.drawImage(v.canvas, 0, 0, W, H);
  }
  if (shot.denseSnow) drawDenseCinemaSnow(simT, shot.mood || 'aurora', Boolean(shot.bikeChase), Boolean(shot.extraDenseSnow));
  ctx.fillStyle = vigGrad;
  ctx.fillRect(0, 0, W, H);

  const useMG = FORCE_MG || Boolean(activeVideo?.motionGraphics);
  const hardCuts = Boolean(activeVideo?.hardCuts);
  const totalDur = shots.reduce((a, x) => a + x.dur, 0);
  drawCinemaMotionGraphics(shot, shotIdx, shots.length, localT, globalT, totalDur);
  drawMinimalPlaceName(shot.placeName, localT, shot.dur, useMG, shot.mood);

  // Smooth internal cross-dissolves (skipped when hardCuts=true for crisp rhythmic viral beats!)
  let fade = 0;
  if (!hardCuts) {
    const cutFade = activeVideo?.calmTransitions ? 0.58 : (useMG ? 0.36 : 0.30);
    if (shotIdx > 0 && localT < cutFade) fade = Math.max(fade, 1 - localT / cutFade);
    if (shotIdx < shots.length - 1 && shot.dur - localT < cutFade) fade = Math.max(fade, 1 - (shot.dur - localT) / cutFade);
    if (shotIdx === shots.length - 1 && (useMG || activeVideo?.calmTransitions) && shot.dur - localT < 0.85) {
      fade = Math.max(fade, 1 - (shot.dur - localT) / 0.85);
    }
  } else if (shotIdx === shots.length - 1 && shot.dur - localT < 0.45) {
    fade = Math.max(fade, 1 - (shot.dur - localT) / 0.45);
  }
  if (st.cutFade > 0) fade = Math.max(fade, st.cutFade);
  if (fade > 0.005) {
    const fEase = fade * fade * (3 - 2 * fade);
    if (useMG && shotIdx < shots.length - 1) {
      // Soft luminous light-bloom wash on chapter cuts before dipping gently
      const bloom = Math.sin(fEase * Math.PI) * 0.24;
      if (bloom > 0.005) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = shot.mood === 'aurora'
          ? \`rgba(120,245,220,\${bloom.toFixed(3)})\`
          : \`rgba(255,224,176,\${bloom.toFixed(3)})\`;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
    }
    ctx.fillStyle = \`rgba(6,10,9,\${Math.min(1, fEase * (useMG ? 0.92 : 1.0)).toFixed(3)})\`;
    ctx.fillRect(0, 0, W, H);
  }

  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const url = format === 'png' ? comp.toDataURL(mime) : comp.toDataURL(mime, quality);
  return url.slice(url.indexOf(',') + 1);
};
</script></body></html>`;
}

function buildFfmpegArgs(vidDef, totalDur, outVideo) {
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

  for (const st of vidDef.audio || []) {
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
      `volume=${(st.gain ?? 0.4).toFixed(3)},` +
      `adelay=${delayMs}|${delayMs},` +
      `aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[${lbl}]`,
    );
    mixLabels.push(`[${lbl}]`);
    inputIdx++;
  }

  if (args.music && existsSync(args.music)) {
    ffArgs.push('-stream_loop', '-1', '-i', args.music);
    const lbl = 'amusic';
    const foStart = Math.max(0, totalDur - 1.5);
    filterParts.push(
      `[${inputIdx}:a]atrim=0:${totalDur.toFixed(3)},asetpts=PTS-STARTPTS,` +
      `afade=t=in:st=0:d=0.6,afade=t=out:st=${foStart.toFixed(2)}:d=1.5,volume=0.35,` +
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
const viewerPath = resolve(ROOT, 'web/viewer.js');
const scenePath = resolve(SAMPLE_DIR, 'scene.json');

const server = createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/' || urlPath === '/studio.html') {
    res.writeHead(200, { 'Content-Type': MIME['.html'] });
    res.end(studioHtml);
    return;
  }
  if (urlPath === '/viewer.js') {
    res.writeHead(200, { 'Content-Type': MIME['.js'] });
    createReadStream(viewerPath).pipe(res);
    return;
  }
  if (urlPath === '/scene.json') {
    res.writeHead(200, { 'Content-Type': MIME['.json'] });
    createReadStream(scenePath).pipe(res);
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
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}`;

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
  console.log(`[4K STUDIO] GPU: ${init.renderer} · ${fmt.label} (${init.canvasW}x${init.canvasH}) @ ${FPS} fps · titles=${args.withTitles ? 'minimal-serif' : 'clean-none'}`);
  console.log(`[4K ASSETS] mode=${init.assets?.mode} · DEM=${init.assets?.loaded?.dem} · erosion=${init.assets?.loaded?.erosionMask} · EXRs=[${(init.assets?.loaded?.skyPMREMs || []).join(',')}] · textures=[${(init.assets?.loaded?.textures || []).join(',')}]`);

  const ffmpegBin = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
  mkdirSync(args.outDir, { recursive: true });
  const summary = [];

  for (const vidDef of selectedVideos) {
    const meta = await page.evaluate((s) => window.loadVideo(s), vidDef);
    const totalDur = meta.totalDur;
    const totalFrames = Math.round(totalDur * FPS);

    if (args.keyframesOnly) {
      const kfDir = resolve(args.outDir, 'keyframes', vidDef.id);
      mkdirSync(kfDir, { recursive: true });
      if (vidDef.keyframeSamples && vidDef.shots.length === 1) {
        const nS = vidDef.keyframeSamples;
        for (let k = 0; k < nS; k++) {
          const t = (k + 0.35) * (totalDur / nS);
          const b64 = await page.evaluate((gt) => window.renderStudioFrame(gt, { format: 'png' }), t);
          const fn = `${String(k + 1).padStart(2, '0')}-t${Math.round(t)}s.png`;
          writeFileSync(resolve(kfDir, fn), Buffer.from(b64, 'base64'));
          console.log(`  [4K KF] ${vidDef.id}/${fn} (t=${t.toFixed(1)}s)`);
        }
      } else {
        let acc = 0;
        for (const shot of vidDef.shots) {
          const fracs = Array.isArray(shot.keyframeFracs) && shot.keyframeFracs.length
            ? shot.keyframeFracs
            : [vidDef.motionGraphics ? Math.min(2.2, shot.dur * 0.30) / shot.dur : 0.50];
          for (let fi = 0; fi < fracs.length; fi++) {
            const frac = fracs[fi];
            const t = acc + shot.dur * frac;
            const b64 = await page.evaluate((gt) => window.renderStudioFrame(gt, { format: 'png' }), t);
            const fn = fracs.length > 1 ? `${shot.id}-f${String(Math.round(frac * 100)).padStart(2, '0')}.png` : `${shot.id}.png`;
            writeFileSync(resolve(kfDir, fn), Buffer.from(b64, 'base64'));
            console.log(`  [4K KF] ${vidDef.id}/${fn} (t=${t.toFixed(1)}s)`);
          }
          acc += shot.dur;
        }
      }
      summary.push({ id: vidDef.id, mode: 'keyframes', dir: kfDir });
    } else {
      const outVideo = resolve(args.outDir, `${vidDef.id}.mp4`);
      console.log(`\n[4K RENDER] ${vidDef.id} · ${totalDur.toFixed(1)}s (${totalFrames} frames @ ${WIDTH}x${HEIGHT}) -> ${outVideo}`);
      const ffArgs = buildFfmpegArgs(vidDef, totalDur, outVideo);
      const ff = spawn(ffmpegBin, ffArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
      let ffErr = '';
      ff.stderr.on('data', (d) => { ffErr += d.toString(); });

      const t0 = Date.now();
      for (let f = 0; f < totalFrames; f++) {
        const gt = f / FPS;
        const b64 = await page.evaluate((t) => window.renderStudioFrame(t, { format: 'jpeg', quality: 0.94 }), gt);
        const buf = Buffer.from(b64, 'base64');
        if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain');
        if ((f + 1) % 150 === 0 || f === totalFrames - 1) {
          const el = (Date.now() - t0) / 1000;
          const rate = (f + 1) / Math.max(0.01, el);
          const eta = (totalFrames - f - 1) / Math.max(0.01, rate);
          console.log(`  [${vidDef.id}] ${f + 1}/${totalFrames} (${((f + 1) / totalFrames * 100).toFixed(0)}%) · ${rate.toFixed(1)} fps · ETA ${eta.toFixed(0)}s`);
        }
      }
      ff.stdin.end();
      const [code] = await once(ff, 'close');
      if (code !== 0) throw new Error(`ffmpeg exited ${code} for ${vidDef.id}:\n${ffErr.slice(-1400)}`);
      const bytes = statSync(outVideo).size;
      console.log(`  [DONE] ${outVideo} (${(bytes / 1048576).toFixed(2)} MB)`);
      summary.push({ id: vidDef.id, file: outVideo, durationSec: totalDur, bytes, mb: +(bytes / 1048576).toFixed(2) });
    }
  }

  if (!args.keyframesOnly) {
    const totalMb = summary.reduce((a, x) => a + (x.mb || 0), 0);
    console.log(`\n[4K SUMMARY] Rendered ${summary.length} clean 4K video(s) · Total size: ${totalMb.toFixed(2)} MB`);
  }
} finally {
  await browser.close();
  server.close();
}
