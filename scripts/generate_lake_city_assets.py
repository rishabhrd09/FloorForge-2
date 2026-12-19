"""Generate the optional Hybrid Option C local asset pack for Villa Lago (bungalow-lake-city).

Outputs under `examples/gallery/bungalow-lake-city/assets/`:
  - `terrain/dem_height_1024.png` : 16-bit grayscale hydraulic + thermal eroded Alpine DEM
  - `terrain/dem_masks_1024.png`  : 8-bit RGBA erosion mask (R=slope, G=flow, B=snowAspect, A=macroAO)
  - `sky/{day,golden,overcast}.exr`: Linear 16-bit Half-Float Nishita equirectangular sky IBLs
                                     rendered via headless Blender 5.2.2 LTS aligned to solar.vector_local
  - `textures/*.webp`             : 512x512 seamless Scharr tangent-space relief normals & AO/curvature
                                     (auto-transcodes to `.ktx2` if `toktx` is available on PATH)
  - `audio/*.ogg`                 : 13 dry mono 48 kHz OGG-Opus foley clips encoded via ffmpeg libopus
  - `manifest.json`               : Metadata, bounds, asset slots & SHA-256 digests

Offline `file://` `preview.html` continues to work with zero external fetches when `assets/` is absent.

`--audio-only foot_ice [...]` re-encodes just the named audio clips and patches their entries into the existing
`manifest.json` in place, leaving every other asset (and its digest) untouched.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import shutil
import struct
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
SAMPLE_DIR = ROOT / 'examples' / 'gallery' / 'bungalow-lake-city'
SCENE_PATH = SAMPLE_DIR / 'scene.json'
ASSETS_DIR = SAMPLE_DIR / 'assets'

DEM_BOUNDS = (-1400.0, -1350.0, 1400.0, 1250.0)  # [minX, minPlanY, maxX, maxPlanY]


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(65536), b''):
            h.update(chunk)
    return h.hexdigest()


def value_noise_2d(gx: np.ndarray, gy: np.ndarray, seed: int) -> np.ndarray:
    ix = np.floor(gx).astype(np.int64)
    iy = np.floor(gy).astype(np.int64)
    fx = gx - ix
    fy = gy - iy
    ux = fx * fx * (3.0 - 2.0 * fx)
    uy = fy * fy * (3.0 - 2.0 * fy)

    def h2(x: np.ndarray, y: np.ndarray) -> np.ndarray:
        n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
        n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
        return ((n ^ (n >> 16)) & 0xFFFFFF).astype(np.float32) / float(0x1000000)

    a = h2(ix, iy)
    b = h2(ix + 1, iy)
    c = h2(ix, iy + 1)
    d = h2(ix + 1, iy + 1)
    return (a * (1.0 - ux) + b * ux) * (1.0 - uy) + (c * (1.0 - ux) + d * ux) * uy


def ridged_fbm(x: np.ndarray, y: np.ndarray, octaves: int = 5, seed: int = 101) -> np.ndarray:
    total = np.zeros_like(x, dtype=np.float32)
    amp = 0.52
    freq = 1.0
    weight = np.ones_like(x, dtype=np.float32)
    for o in range(octaves):
        # Rotate octaves to eliminate axis-aligned grid artifacts
        ang = o * 0.67
        ca, sa = math.cos(ang), math.sin(ang)
        rx = (x * ca - y * sa) * freq
        ry = (x * sa + y * ca) * freq
        n = 1.0 - np.abs(value_noise_2d(rx, ry, seed + o * 31) * 2.0 - 1.0)
        n = n * n * weight
        weight = np.clip(n * 1.75, 0.22, 1.0)
        total += n * amp
        freq *= 2.08
        amp *= 0.49
    return total


def fbm(x: np.ndarray, y: np.ndarray, octaves: int = 4, seed: int = 211) -> np.ndarray:
    total = np.zeros_like(x, dtype=np.float32)
    amp = 0.5
    freq = 1.0
    norm = 0.0
    for o in range(octaves):
        ang = o * 0.53
        ca, sa = math.cos(ang), math.sin(ang)
        rx = (x * ca - y * sa) * freq
        ry = (x * sa + y * ca) * freq
        total += value_noise_2d(rx, ry, seed + o * 17) * amp
        norm += amp
        freq *= 2.03
        amp *= 0.5
    return total / max(norm, 1e-6)


def smoothstep(e0: float, e1: float, x: np.ndarray) -> np.ndarray:
    denom = e1 - e0
    if abs(denom) < 1e-6:
        denom = 1e-6 if denom >= 0.0 else -1e-6
    t = np.clip((x - e0) / denom, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def generate_eroded_dem(scene_data: dict, out_dir: Path, size: int = 1024) -> dict:
    """Synthesize Alpine amphitheatre bedrock aligned with spec.mountain + hydraulic & thermal erosion."""
    out_dir.mkdir(parents=True, exist_ok=True)
    bx0, by0, bx1, by1 = DEM_BOUNDS
    xs = np.linspace(bx0, bx1, size, dtype=np.float32)
    ys = np.linspace(by0, by1, size, dtype=np.float32)
    X, Y = np.meshgrid(xs, ys)  # row 0 = by0 (-1350), matches terrain.js flipY=false!

    spec = scene_data['lakeCityWorld']
    mtn = spec['mountain']
    hero_peak = mtn['heroPeak']
    flank_peaks = mtn.get('flankPeaks', [])
    cx_m, cy_m = 0.0, -55.0
    rx_in, ry_in = 365.0, 315.0
    rx_out, ry_out = 1320.0, 1180.0

    # Normalized radial ring parameter matching terrain.js amphitheatre ellipse
    dx_e = (X - cx_m)
    dy_e = (Y - cy_m)
    ang = np.arctan2(dy_e, dx_e)
    r_in = np.hypot(rx_in * np.cos(ang), ry_in * np.sin(ang))
    r_out = np.hypot(rx_out * np.cos(ang), ry_out * np.sin(ang))
    r_now = np.hypot(dx_e, dy_e)
    fr = np.clip((r_now - r_in) / np.maximum(1.0, r_out - r_in), 0.0, 1.0) ** (1.0 / 1.28)
    inside_basin = smoothstep(0.0, 0.08, (r_now - r_in) / 140.0)

    rise = smoothstep(0.0, 0.34, fr) * (1.0 - smoothstep(0.87, 1.0, fr) * 0.30)
    r_multi = ridged_fbm(X * 0.0023 + 2.7, Y * 0.0023 - 1.9, octaves=5, seed=701)
    spur = ridged_fbm(X * 0.0066 - 4.1, Y * 0.0066 + 3.6, octaves=4, seed=733)
    ridge2 = fbm(X * 0.0052 - 5.2, Y * 0.0052 + 4.4, octaves=4, seed=761)
    detail = fbm(X * 0.017 + 1.9, Y * 0.017 - 2.3, octaves=3, seed=797)

    valley_dip = np.exp(-(((X - 16.0) / 380.0) ** 2))
    west_w = smoothstep(0.16, 0.85, -np.cos(ang))
    south_gap = smoothstep(-0.22, 0.65, -np.sin(ang)) * valley_dip
    en_w = np.maximum(0.0, 1.0 - west_w * 0.80 - south_gap * 0.86)
    crest_wave = 0.72 + 0.42 * np.sin(ang * 5.0 + 0.8) + 0.28 * np.cos(ang * 11.0 - 0.4)

    H = -0.6 + rise * (
        west_w * (74.0 + r_multi * 126.0 + spur * 36.0 + (detail - 0.5) * 18.0)
        + en_w * (52.0 + r_multi * 110.0 * np.maximum(0.55, crest_wave) + spur * 34.0 + (detail - 0.5) * 18.0)
        + south_gap * (18.0 + r_multi * 28.0 + spur * 14.0)
    )

    # Stepped Lake Lungern lower pasture bench shelf
    shelf_mask = (fr > 0.04) & (fr < 0.24)
    shelf = np.where(shelf_mask, np.sin(((np.clip(fr, 0.04, 0.24) - 0.04) / 0.20) * math.pi), 0.0)
    H = H * (1.0 - shelf * 0.14) + (24.0 + ridge2 * 18.0) * (shelf * 0.14)

    # Compound Monte Aurora hero peak massif with glacial cirques, couloirs & strata
    px, py = float(hero_peak['pos'][0]), float(hero_peak['pos'][1])
    prad = float(hero_peak['radius']) * 1.28
    phgt = float(hero_peak['height']) + 12.0
    dxp, dyp = X - px, Y - py
    dp = np.hypot(dxp * 0.86, dyp)
    u = np.clip(1.0 - dp / prad, 0.0, 1.0)
    pang = np.arctan2(dyp, dxp)
    couloir = (
        np.power(np.abs(np.sin(pang * 7.0 + r_multi * 1.6)), 0.7) * 0.13
        + np.sin(pang * 15.0 - spur * 2.3) * 0.045
        + (spur - 0.45) * 0.20
    )
    cirque = (
        -np.exp(-(((pang - 1.35) / 0.42) ** 2 + ((u - 0.52) / 0.22) ** 2)) * 0.13
        - np.exp(-(((pang + 1.85) / 0.46) ** 2 + ((u - 0.44) / 0.20) ** 2)) * 0.11
    )
    shoulder = (
        np.exp(-(((dxp - 112.0) / 98.0) ** 2 + ((dyp - 26.0) / 88.0) ** 2)) * 0.58
        + np.exp(-(((dxp + 118.0) / 104.0) ** 2 + ((dyp - 18.0) / 92.0) ** 2)) * 0.54
    )
    raw_cone = np.power(u, 1.48) * (1.0 + (couloir + cirque) * (1.0 - u * 0.28))
    strata = np.sin(raw_cone * 28.0 + ridge2 * 3.4) * 0.015 * (1.0 - u * 0.4)
    hero_h = -0.6 + np.maximum(np.clip(raw_cone + strata, 0.0, 0.99), shoulder * (0.84 + 0.34 * spur)) * phgt
    H = np.where(u > 0.0, np.maximum(H, hero_h), H)

    # Flank peaks (Eiger, Monch, San Salvatore, Garda massifs)
    for fk in flank_peaks:
        fx, fy = float(fk['pos'][0]), float(fk['pos'][1])
        frad = float(fk.get('radius', 220.0)) * 1.24
        fhgt = float(fk.get('height', 180.0))
        dxf, dyf = X - fx, Y - fy
        df = np.hypot(dxf * 0.90, dyf)
        uf = np.clip(1.0 - df / frad, 0.0, 1.0)
        af = np.arctan2(dyf, dxf)
        fc = np.power(uf, 1.38) * (1.0 + (spur - 0.44) * 0.26 + np.sin(af * 9.0 + r_multi * 1.9) * 0.08)
        f_strata = np.sin(fc * 22.0 + ridge2 * 2.5) * 0.012
        fh = -0.6 + np.clip(fc + f_strata, 0.0, 1.0) * fhgt
        H = np.where(uf > 0.0, np.maximum(H, fh), H)

    # Flatten inner lake-city valley basin cleanly so ring skirt meets terrain.js seamlessly
    H = -1.2 * (1.0 - inside_basin) + H * inside_basin

    # ---- Real Vectorized Hydraulic Stream-Power Erosion + Thermal Talus Creep ----
    cell_m = (bx1 - bx0) / float(size - 1)
    flow_accum = np.ones_like(H, dtype=np.float32)
    talus_thresh = 1.08 * cell_m  # ~47 deg limestone cliff repose threshold

    # 8-neighbor offsets (dy, dx, dist)
    nbrs = [
        (-1, 0, 1.0), (1, 0, 1.0), (0, -1, 1.0), (0, 1, 1.0),
        (-1, -1, 1.414), (-1, 1, 1.414), (1, -1, 1.414), (1, 1, 1.414),
    ]
    for it in range(18):
        # Multi-direction steepest-descent water flux routing (MFD approximation)
        flux_out = np.zeros_like(H, dtype=np.float32)
        dh_sum = np.zeros_like(H, dtype=np.float32)
        dhs = []
        for dy, dx, dist in nbrs:
            sh = np.roll(np.roll(H, -dy, axis=0), -dx, axis=1)
            diff = np.maximum(0.0, (H - sh) / dist)
            dhs.append((dy, dx, diff))
            dh_sum += diff
        inv_sum = np.where(dh_sum > 1e-5, 1.0 / np.maximum(dh_sum, 1e-5), 0.0)
        new_flow = np.ones_like(H, dtype=np.float32)
        for dy, dx, diff in dhs:
            share = flow_accum * diff * inv_sum
            new_flow += np.roll(np.roll(share, dy, axis=0), dx, axis=1)
        flow_accum = np.clip(new_flow * 0.72 + flow_accum * 0.28, 1.0, 260.0)

        # Stream-power incision proportional to sqrt(flow) * slope, plus deposition on gentle benches
        gy, gx = np.gradient(H, cell_m)
        slope_mag = np.hypot(gx, gy)
        erosion = 0.26 * np.sqrt(np.maximum(0.0, flow_accum - 1.0)) * np.power(np.clip(slope_mag, 0.0, 2.2), 0.92)
        # Hard rock strata resistance modulation -> crisp horizontal geological shelves!
        hard_band = 0.72 + 0.28 * np.sin(H * 0.28 + ridge2 * 2.8)
        incise = np.clip(erosion * hard_band, 0.0, 2.1) * inside_basin
        deposit = ndimage.gaussian_filter(incise, sigma=1.9) * np.clip(1.0 - slope_mag * 1.15, 0.0, 0.55)
        H = H - incise + deposit

        # Thermal talus creep on over-steepened slopes (deposits smooth scree fans at cliff toes)
        if it % 2 == 0:
            talus_delta = np.zeros_like(H, dtype=np.float32)
            for dy, dx, dist in nbrs[:4]:
                sh = np.roll(np.roll(H, -dy, axis=0), -dx, axis=1)
                excess = (H - sh) - talus_thresh * dist
                move = np.where(excess > 0.0, excess * 0.11, 0.0)
                talus_delta -= move
                talus_delta += np.roll(np.roll(move, dy, axis=0), dx, axis=1)
            H += talus_delta * inside_basin

    # Final physical sedimentary shelf micro-detail & exact inner clamping
    H = -1.2 * (1.0 - inside_basin) + H * inside_basin
    min_h = float(np.floor(np.min(H) - 1.0))
    max_h = float(np.ceil(np.max(H) + 1.0))
    norm_h = np.clip((H - min_h) / max(1e-3, max_h - min_h), 0.0, 1.0)
    u16 = np.round(norm_h * 65535.0).astype(np.uint16)

    dem_path = out_dir / 'dem_height_1024.png'
    # Save genuine 16-bit big-endian grayscale PNG compatible with Web DecompressionStream decoder
    Image.fromarray(u16).save(dem_path, format='PNG', compress_level=6)

    # ---- Derive 4-Channel RGBA Erosion Mask (R=slope, G=flow, B=snowAspect, A=macroAO) ----
    gy, gx = np.gradient(H, cell_m)
    slope_mag = np.hypot(gx, gy)
    nz = 1.0 / np.sqrt(1.0 + gx * gx + gy * gy)
    nx = -gx * nz
    ny = -gy * nz
    slope_r = np.clip(1.0 - nz, 0.0, 1.0)

    flow_g = np.clip(np.log1p(np.maximum(0.0, flow_accum - 1.0)) / math.log1p(120.0), 0.0, 1.0)
    flow_g = ndimage.gaussian_filter(flow_g, sigma=0.8)

    sol = scene_data.get('solar', {}).get('vector_local', [-0.76, -0.45, 0.47])
    sh_len = math.hypot(sol[0], sol[1]) or 1.0
    sx, sy = float(sol[0]) / sh_len, float(sol[1]) / sh_len
    # Shaded poleward / lee slopes retain snow lower down than sun-baked faces
    aspect_snow = np.clip(0.5 - 0.5 * (nx * sx + ny * sy) + flow_g * 0.22, 0.0, 1.0)

    # Multi-scale height-cavity / horizon ambient occlusion
    blur_sm = ndimage.gaussian_filter(H, sigma=3.0)
    blur_md = ndimage.gaussian_filter(H, sigma=11.0)
    blur_lg = ndimage.gaussian_filter(H, sigma=28.0)
    cav = (H - blur_sm) * 0.055 + (H - blur_md) * 0.024 + (H - blur_lg) * 0.011
    macro_ao = np.clip(0.68 + cav - flow_g * 0.24, 0.12, 1.0)

    rgba = np.stack([
        np.round(slope_r * 255.0).astype(np.uint8),
        np.round(flow_g * 255.0).astype(np.uint8),
        np.round(aspect_snow * 255.0).astype(np.uint8),
        np.round(macro_ao * 255.0).astype(np.uint8),
    ], axis=-1)
    mask_path = out_dir / 'dem_masks_1024.png'
    Image.fromarray(rgba, mode='RGBA').save(mask_path, format='PNG', compress_level=7)

    return {
        'height16': 'terrain/dem_height_1024.png',
        'masksRGBA': 'terrain/dem_masks_1024.png',
        'bounds': list(DEM_BOUNDS),
        'minHeight': round(min_h, 3),
        'maxHeight': round(max_h, 3),
        'width': size,
        'height': size,
        'method': 'numpy-scipy-hydraulic-stream-power-18it-thermal-talus',
    }


def _write_exr_half_rgb(rgb_f32: np.ndarray, path: Path) -> None:
    """Write a spec-compliant OpenEXR 2.0 scanline RGB HALF (float16) linear image (NO_COMPRESSION)."""
    h, w, c = rgb_f32.shape
    assert c == 3
    f16 = np.clip(rgb_f32, 0.0, 65000.0).astype('<f2')

    def attr(name: str, typ: str, payload: bytes) -> bytes:
        return name.encode('ascii') + b'\x00' + typ.encode('ascii') + b'\x00' + struct.pack('<I', len(payload)) + payload

    # OpenEXR channels must be sorted alphabetically: B, G, R
    ch_buf = bytearray()
    for cname in ('B', 'G', 'R'):
        ch_buf += cname.encode('ascii') + b'\x00' + struct.pack('<iB3xii', 1, 0, 1, 1)  # pixelType=1 (HALF)
    ch_buf += b'\x00'

    header = bytearray()
    header += struct.pack('<II', 20000630, 2)  # magic + version 2 (single-part scanline)
    header += attr('channels', 'chlist', bytes(ch_buf))
    header += attr('compression', 'compression', struct.pack('<B', 0))  # NO_COMPRESSION
    header += attr('dataWindow', 'box2i', struct.pack('<iiii', 0, 0, w - 1, h - 1))
    header += attr('displayWindow', 'box2i', struct.pack('<iiii', 0, 0, w - 1, h - 1))
    header += attr('lineOrder', 'lineOrder', struct.pack('<B', 0))  # INCREASING_Y
    header += attr('pixelAspectRatio', 'float', struct.pack('<f', 1.0))
    header += attr('screenWindowCenter', 'v2f', struct.pack('<ff', 0.0, 0.0))
    header += attr('screenWindowWidth', 'float', struct.pack('<f', 1.0))
    header += b'\x00'  # end of header

    row_payload = w * 3 * 2
    row_record = 8 + row_payload
    table_off = len(header)
    data_start = table_off + h * 8
    offsets = struct.pack(f'<{h}Q', *[data_start + y * row_record for y in range(h)])

    with path.open('wb') as f:
        f.write(header)
        f.write(offsets)
        for y in range(h):
            # Interleaved planar B, G, R scanlines (float16 little-endian)
            b_line = f16[y, :, 2].tobytes()
            g_line = f16[y, :, 1].tobytes()
            r_line = f16[y, :, 0].tobytes()
            f.write(struct.pack('<ii', y, row_payload))
            f.write(b_line)
            f.write(g_line)
            f.write(r_line)


def _synthesize_physical_sky_exrs(scene_data: dict, out_dir: Path, w: int = 256, h: int = 128) -> dict[str, str]:
    """Analytical linear Rayleigh + Henyey-Greenstein Mie equirectangular EXR sky IBLs (sun_disc=False)."""
    sol = scene_data.get('solar', {}).get('vector_local', [-0.7602, -0.4504, 0.4682])
    vx, vy, vz = float(sol[0]), float(sol[1]), float(sol[2])
    horiz = math.hypot(vx, vy) or 1.0
    # Convert FloorForge Z-up solar vec -> Three.js Y-up: (x, z, -y)
    shx, shz = vx / horiz, -vy / horiz
    base_elev = math.degrees(math.asin(max(-1.0, min(1.0, vz / (math.hypot(horiz, vz) or 1.0)))))

    u = (np.arange(w, dtype=np.float32) + 0.5) / w
    v = (np.arange(h, dtype=np.float32) + 0.5) / h
    uu, vv = np.meshgrid(u, v)
    theta = (uu - 0.5) * 2.0 * math.pi  # azimuth matching Three.js equirectUv: u = atan(z, x)/(2*pi) + 0.5
    phi = (0.5 - vv) * math.pi          # elevation (+pi/2 zenith at row 0)
    dx = np.cos(phi) * np.cos(theta)
    dy = np.sin(phi)
    dz = np.cos(phi) * np.sin(theta)
    up = np.clip(dy, 0.0, 1.0)
    ground_m = smoothstep(0.04, -0.18, dy)

    specs = {
        'day': {
            'elev': base_elev,
            'zenith': np.array([0.14, 0.34, 0.78], dtype=np.float32),
            'horizon': np.array([0.58, 0.76, 0.94], dtype=np.float32),
            'mie_col': np.array([1.05, 0.92, 0.76], dtype=np.float32),
            'mie_g': 0.72, 'mie_str': 0.38,
            'ground': np.array([0.11, 0.14, 0.12], dtype=np.float32),
            'scale': 0.92,
        },
        'golden': {
            'elev': 7.5,
            'zenith': np.array([0.15, 0.28, 0.58], dtype=np.float32),
            'horizon': np.array([0.92, 0.62, 0.38], dtype=np.float32),
            'mie_col': np.array([1.45, 0.82, 0.42], dtype=np.float32),
            'mie_g': 0.76, 'mie_str': 0.62,
            'ground': np.array([0.12, 0.10, 0.08], dtype=np.float32),
            'scale': 0.86,
        },
        'overcast': {
            'elev': base_elev,
            'zenith': np.array([0.42, 0.48, 0.54], dtype=np.float32),
            'horizon': np.array([0.62, 0.67, 0.71], dtype=np.float32),
            'mie_col': np.array([0.68, 0.71, 0.74], dtype=np.float32),
            'mie_g': 0.38, 'mie_str': 0.14,
            'ground': np.array([0.13, 0.15, 0.14], dtype=np.float32),
            'scale': 0.82,
        },
    }
    sky_map = {}
    for name, cfg in specs.items():
        el_r = math.radians(cfg['elev'])
        sx, sy, sz = shx * math.cos(el_r), math.sin(el_r), shz * math.cos(el_r)
        cos_t = np.clip(dx * sx + dy * sy + dz * sz, -1.0, 1.0)
        ray_t = np.power(1.0 - up, 2.35)[..., None]
        sky = cfg['zenith'] * (1.0 - ray_t) + cfg['horizon'] * ray_t
        g = cfg['mie_g']
        hg = ((1.0 - g * g) / np.power(np.maximum(0.08, 1.0 + g * g - 2.0 * g * cos_t), 1.5)) / (4.0 * math.pi)
        mie_mask = smoothstep(-0.08, 0.16, dy) * np.clip(1.0 - up * 0.45, 0.35, 1.0)
        sky += cfg['mie_col'] * np.clip(hg * cfg['mie_str'] * mie_mask, 0.0, 2.6)[..., None]
        # Subtle ground bounce hemisphere below horizon (lakes + alpine meadow average)
        rgb = sky * (1.0 - ground_m[..., None]) + cfg['ground'] * ground_m[..., None]
        rgb *= cfg['scale']
        out_p = out_dir / f'{name}.exr'
        _write_exr_half_rgb(rgb, out_p)
        sky_map[name] = f'sky/{name}.exr'
    return sky_map


def generate_sky_exrs(scene_data: dict, out_dir: Path) -> dict[str, str]:
    """Render 256x128 linear Half-Float equirectangular sky EXRs (Blender Nishita, w/ analytical Rayleigh+Mie fallback)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    blender = shutil.which('blender') or '/opt/homebrew/bin/blender'
    sky_map: dict[str, str] = {}
    if Path(blender).exists():
        sol = scene_data.get('solar', {}).get('vector_local', [-0.7602, -0.4504, 0.4682])
        vx, vy, vz = float(sol[0]), float(sol[1]), float(sol[2])
        horiz = math.hypot(vx, vy) or 1.0
        base_elev = math.degrees(math.asin(max(-1.0, min(1.0, vz / (math.hypot(horiz, vz) or 1.0)))))
        sky_rot = math.atan2(-vx / horiz, -vy / horiz)

        blender_script = f"""
import bpy, math
from pathlib import Path

out_dir = Path({str(out_dir)!r})
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 4
scene.cycles.use_denoising = False
scene.render.resolution_x = 256
scene.render.resolution_y = 128
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'OPEN_EXR'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.color_depth = '16'
scene.render.image_settings.exr_codec = 'ZIP'

cam_d = bpy.data.cameras.new('EnvCam')
cam_d.type = 'PANO'
if hasattr(cam_d, 'panorama_type'):
    cam_d.panorama_type = 'EQUIRECTANGULAR'
elif hasattr(cam_d, 'cycles') and hasattr(cam_d.cycles, 'panorama_type'):
    cam_d.cycles.panorama_type = 'EQUIRECTANGULAR'
cam_o = bpy.data.objects.new('EnvCam', cam_d)
# Orient Blender equirectangular center (u=0.5) toward +X to match Three.js EquirectangularReflectionMapping.
cam_o.rotation_euler = (math.pi * 0.5, 0.0, -math.pi * 0.5)
scene.collection.objects.link(cam_o)
scene.camera = cam_o

world = bpy.data.worlds.new('SkyBake')
scene.world = world
world.use_nodes = True
nt = world.node_tree

configs = [
    ('day',      {base_elev:.4f}, 1.25, 0.80, 1.6, 0.24),
    ('golden',   7.5,             1.75, 2.15, 1.7, 0.30),
    ('overcast', {base_elev:.4f}, 1.85, 4.60, 1.2, 0.28),
]
for name, elev_deg, air, dust, ozone, strength in configs:
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    sky = nt.nodes.new('ShaderNodeTexSky')
    for st in ('MULTIPLE_SCATTERING', 'SINGLE_SCATTERING', 'NISHITA', 'HOSEK_WILKIE'):
        try:
            sky.sky_type = st
            break
        except TypeError:
            continue
    if hasattr(sky, 'sun_disc'):
        sky.sun_disc = False
    if hasattr(sky, 'sun_elevation'):
        sky.sun_elevation = math.radians(elev_deg)
    if hasattr(sky, 'sun_rotation'):
        sky.sun_rotation = {sky_rot:.6f}
    if hasattr(sky, 'air_density'):
        sky.air_density = air
    if hasattr(sky, 'dust_density'):
        sky.dust_density = dust
    if hasattr(sky, 'ozone_density'):
        sky.ozone_density = ozone
    if name == 'overcast':
        hsv = nt.nodes.new('ShaderNodeHueSaturation')
        hsv.inputs['Saturation'].default_value = 0.22
        hsv.inputs['Value'].default_value = 0.88
        nt.links.new(sky.outputs['Color'], hsv.inputs['Color'])
        nt.links.new(hsv.outputs['Color'], bg.inputs['Color'])
    else:
        nt.links.new(sky.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = strength
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])
    scene.render.filepath = str(out_dir / f'{{name}}.exr')
    bpy.ops.render.render(write_still=True)
"""
        with tempfile.NamedTemporaryFile('w', suffix='.py', delete=False) as tf:
            tf.write(blender_script)
            script_path = Path(tf.name)
        try:
            res = subprocess.run(
                [blender, '-b', '--factory-startup', '--python', str(script_path)],
                capture_output=True, text=True, timeout=180, check=False,
            )
            if res.returncode == 0:
                for k in ('day', 'golden', 'overcast'):
                    p = out_dir / f'{k}.exr'
                    if p.exists() and p.stat().st_size > 1024:
                        sky_map[k] = f'sky/{k}.exr'
        finally:
            script_path.unlink(missing_ok=True)

    if len(sky_map) < 3:
        print('[ASSETS] Headless Blender unavailable in current env; writing analytical linear Half-Float Rayleigh+Mie sky EXRs.')
        sky_map = _synthesize_physical_sky_exrs(scene_data, out_dir, w=256, h=128)
    return sky_map


def height_to_normal_rgb(h: np.ndarray, strength: float = 4.5) -> np.ndarray:
    """Tileable OpenGL Scharr tangent-space normal map from seamless float heightfield h in [0,1].

    Note: scipy.ndimage.convolve flips the kernel 180 deg, so gx = +dh/dx (+dh/du) and
    gy = +dh/d(row) = -dh/dv (under Three.js TextureLoader flipY=true where row 0 is v=1).
    Therefore the outward OpenGL tangent-space normal (-dh/du, -dh/dv, 1) is (-gx, +gy, 1).
    """
    kx = np.array([[3, 0, -3], [10, 0, -10], [3, 0, -3]], dtype=np.float32) / 32.0
    ky = kx.T
    gx = ndimage.convolve(h, kx, mode='wrap') * strength
    gy = ndimage.convolve(h, ky, mode='wrap') * strength
    nz = np.ones_like(h, dtype=np.float32)
    inv = 1.0 / np.sqrt(gx * gx + gy * gy + nz * nz)
    nx = -gx * inv
    ny = gy * inv
    nz = nz * inv
    return np.stack([
        np.round(np.clip(nx * 0.5 + 0.5, 0, 1) * 255).astype(np.uint8),
        np.round(np.clip(ny * 0.5 + 0.5, 0, 1) * 255).astype(np.uint8),
        np.round(np.clip(nz * 0.5 + 0.5, 0, 1) * 255).astype(np.uint8),
    ], axis=-1)


def tileable_noise(size: int, period: int, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    grid = rng.random((period, period), dtype=np.float32)
    ys = np.linspace(0, period, size, endpoint=False, dtype=np.float32)
    xs = np.linspace(0, period, size, endpoint=False, dtype=np.float32)
    gx, gy = np.meshgrid(xs, ys)
    ix = np.floor(gx).astype(np.int32)
    iy = np.floor(gy).astype(np.int32)
    fx = gx - ix
    fy = gy - iy
    ux = fx * fx * (3 - 2 * fx)
    uy = fy * fy * (3 - 2 * fy)
    a = grid[iy % period, ix % period]
    b = grid[iy % period, (ix + 1) % period]
    c = grid[(iy + 1) % period, ix % period]
    d = grid[(iy + 1) % period, (ix + 1) % period]
    return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy


def generate_relief_textures(out_dir: Path, size: int = 512) -> dict:
    """Generate 512x512 seamless Scharr relief normal & AO/curvature maps (WebP + optional KTX2)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    toktx = shutil.which('toktx')
    entries = {}
    ys, xs = np.meshgrid(
        np.linspace(0, 1, size, endpoint=False, dtype=np.float32),
        np.linspace(0, 1, size, endpoint=False, dtype=np.float32),
        indexing='ij',
    )
    micro = (
        tileable_noise(size, 16, 11) * 0.45
        + tileable_noise(size, 48, 29) * 0.35
        + tileable_noise(size, 128, 53) * 0.20
    )

    # 1. Running-bond rounded European wet cobblestone
    rows, cols = 12, 8
    ry = ys * rows
    ri = np.floor(ry).astype(np.int32)
    rx = xs * cols + (ri % 2) * 0.5
    ci = np.floor(rx).astype(np.int32)
    fy = (ry - ri) - 0.5
    fx = (rx - ci) - 0.5
    ci = ci % cols
    warp = (tileable_noise(size, 12, 101) - 0.5) * 0.06
    d_box = np.maximum(np.abs(fx + warp) - 0.38, np.abs(fy - warp) - 0.36)
    cell_var = ((ri * 37 + ci * 91) % 13).astype(np.float32) / 13.0
    crown = np.clip(1.0 - (fx * fx * 1.4 + fy * fy * 1.5), 0.0, 1.0)
    h_cob = np.clip(smoothstep(0.09, -0.05, d_box) * (0.62 + 0.26 * crown + 0.12 * cell_var) + micro * 0.14, 0.0, 1.0)

    # 2. Stacked Alpine dry-stone masonry courses
    s_rows = 14
    sry = ys * s_rows
    sri = np.floor(sry).astype(np.int32)
    s_cols = 5 + (sri % 3)
    srx = xs * s_cols + ((sri * 7) % 11) * 0.13
    sci = np.floor(srx).astype(np.int32)
    sfy = np.abs((sry - sri) - 0.5)
    sfx = np.abs((srx - sci) - 0.5)
    sci = sci % s_cols
    sd = np.maximum(sfx - 0.43, sfy - 0.40) + (tileable_noise(size, 24, 203) - 0.5) * 0.07
    s_var = ((sri * 53 + sci * 29) % 17).astype(np.float32) / 17.0
    h_stone = np.clip(smoothstep(0.06, -0.04, sd) * (0.58 + 0.28 * s_var) + micro * 0.24, 0.0, 1.0)

    # 3. Interlocking Villa Aurelia terracotta hex pavers (exact integer vertical repeat for seamless tiling!)
    hx_n = 8.0
    hy_n = 9.0
    s_x = xs * hx_n
    s_y = ys * hy_n
    # Nearest point on periodic hex lattice
    d_min = np.full((size, size), 1e9, dtype=np.float32)
    for ox in (0.0, 0.5):
        oy = 0.0 if ox == 0.0 else 0.5
        dx = ((s_x - ox + 0.5) % 1.0) - 0.5
        dy = (((s_y - oy + 0.5) % 1.0) - 0.5) * (math.sqrt(3.0) * 0.5)
        ax, ay = np.abs(dx), np.abs(dy)
        hd = np.maximum(ax * 0.8660254 + ay * 0.5, ay)
        d_min = np.minimum(d_min, hd)
    h_hex = np.clip(smoothstep(0.455, 0.395, d_min) * 0.84 + micro * 0.14, 0.0, 1.0)

    for slot, hf, strength in [
        ('cobble_normal', h_cob, 6.2),
        ('stone_normal', h_stone, 7.0),
        ('hexpaver_normal', h_hex, 5.2),
    ]:
        nrgb = height_to_normal_rgb(hf, strength=strength)
        wp = out_dir / f'{slot}.webp'
        Image.fromarray(nrgb, mode='RGB').save(wp, format='WEBP', quality=90, method=5)
        slot_entry = {'webp': f'textures/{slot}.webp', 'srgb': False}
        if toktx:
            png_tmp = out_dir / f'_{slot}.png'
            ktx_p = out_dir / f'{slot}.ktx2'
            Image.fromarray(nrgb, mode='RGB').save(png_tmp, format='PNG')
            r = subprocess.run([toktx, '--t2', '--uastc', '2', '--zcmp', '16', '--genmipmap', str(ktx_p), str(png_tmp)],
                               capture_output=True, check=False)
            png_tmp.unlink(missing_ok=True)
            if r.returncode == 0 and ktx_p.exists():
                slot_entry['ktx2'] = f'textures/{slot}.ktx2'
        entries[slot] = slot_entry

    # Packed AO + Curvature + Height atlas for stone masonry (R=AO, G=curvature, B=height)
    ao = np.clip(0.38 + 0.62 * (h_stone / np.maximum(0.25, ndimage.gaussian_filter(h_stone, 6.0, mode='wrap'))), 0.0, 1.0)
    curv = np.clip(0.5 + (h_stone - ndimage.gaussian_filter(h_stone, 2.5, mode='wrap')) * 2.8, 0.0, 1.0)
    aoc_rgb = np.stack([
        np.round(ao * 255).astype(np.uint8),
        np.round(curv * 255).astype(np.uint8),
        np.round(h_stone * 255).astype(np.uint8),
    ], axis=-1)
    aoc_p = out_dir / 'stone_ao_curv.webp'
    Image.fromarray(aoc_rgb, mode='RGB').save(aoc_p, format='WEBP', quality=88, method=5)
    entries['stone_ao_curv'] = {'webp': 'textures/stone_ao_curv.webp', 'srgb': False}
    return entries


def _write_ogg_opus(samples: np.ndarray, sr: int, out_ogg: Path, ffmpeg: str, bitrate: str = '32k') -> bool:
    peak = float(np.max(np.abs(samples))) if samples.size else 1.0
    norm = np.clip(samples / max(peak, 1e-5) * 0.86, -1.0, 1.0)
    pcm = np.round(norm * 32767.0).astype('<i2')
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tf:
        wav_path = Path(tf.name)
    try:
        with wave.open(str(wav_path), 'wb') as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(sr)
            wf.writeframes(pcm.tobytes())
        res = subprocess.run(
            [ffmpeg, '-y', '-loglevel', 'error', '-i', str(wav_path), '-ac', '1', '-ar', str(sr),
             '-c:a', 'libopus', '-b:a', bitrate, str(out_ogg)],
            capture_output=True, text=True, check=False,
        )
        return res.returncode == 0 and out_ogg.exists()
    finally:
        wav_path.unlink(missing_ok=True)


def _smooth_band(sig: np.ndarray, lo_s: float, hi_s: float) -> np.ndarray:
    lo = ndimage.gaussian_filter1d(sig, sigma=lo_s, mode='wrap')
    if hi_s > 0.0:
        hi = ndimage.gaussian_filter1d(sig, sigma=hi_s, mode='wrap')
        return lo - hi
    return lo


def _synth_foot_ice(sr: int) -> np.ndarray:
    """Crisp, glassy footstep on frozen lake ice (~0.24 s).

    A hard bright heel tick, a dispersive "pew" crack chirp (flexural waves in an ice sheet arrive high-first),
    a short sparse inharmonic ice-plate ring and a brief stick-slip boot scrape across the glaze. Tonal and glassy,
    unlike the broadband granular crunch of the snow/gravel steps. Uses its own RNG stream so (re)generating it
    never perturbs the shared stream the other clips are drawn from.
    """
    rng = np.random.default_rng(20261211)
    n = int(sr * 0.24)
    t = np.arange(n, dtype=np.float64) / sr
    tick = _smooth_band(rng.standard_normal(n), 0.35, 2.2) * np.exp(-t * 900.0)
    f_chirp = 1700.0 + 4500.0 * np.exp(-t * 55.0)  # 6.2 kHz -> 1.7 kHz
    chirp = np.sin(2.0 * math.pi * np.cumsum(f_chirp) / sr) * (1.0 - np.exp(-t * 2500.0)) * np.exp(-t * 34.0) * 0.38
    ring = np.zeros(n)
    for f0, amp, dec in [(2140.0, 0.30, 38.0), (3390.0, 0.24, 46.0), (4870.0, 0.18, 58.0), (6610.0, 0.12, 72.0)]:
        f_ring = f0 * (1.0 - 0.035 * (1.0 - np.exp(-t * 30.0)))  # slight downward settle
        ring += amp * np.sin(2.0 * math.pi * np.cumsum(f_ring) / sr + rng.uniform(0.0, 2.0 * math.pi)) * np.exp(-t * dec)
    ring *= 1.0 - np.exp(-t * 3000.0)
    ts = np.maximum(0.0, t - 0.012)  # scrape starts ~12 ms after the strike
    jitter = np.cumsum(rng.standard_normal(n)) * 0.0045
    grains = (0.5 + 0.5 * np.sin(2.0 * math.pi * 118.0 * ts + jitter)) ** 6  # ~118 Hz stick-slip grains
    scrape = (_smooth_band(rng.standard_normal(n), 0.55, 3.2) * (0.35 + 0.65 * grains)
              * (ts / 0.02).clip(0.0, 1.0) * np.exp(-ts * 26.0) * 0.34)
    thud = np.sin(2.0 * math.pi * 150.0 * t * np.exp(-t * 10.0)) * np.exp(-t * 70.0) * 0.12  # faint muted boot body
    fade = np.minimum(1.0, np.linspace(1.0, 0.0, n) * 18.0)
    return ((tick + chirp + ring + scrape + thud) * fade).astype(np.float32)


def generate_audio_foley(out_dir: Path, only: set[str] | None = None) -> dict[str, str]:
    """Synthesize 13 dry mono 48 kHz OGG-Opus foley & ambient clips via numpy/scipy + ffmpeg libopus.

    `only` limits encoding (and the returned map) to those clip ids; every other clip file is left untouched.
    """
    out_dir.mkdir(parents=True, exist_ok=True)
    ffmpeg = shutil.which('ffmpeg') or '/opt/homebrew/bin/ffmpeg'
    if not Path(ffmpeg).exists():
        print('[ASSETS] ffmpeg not found; skipping OGG-Opus foley encode.')
        return {}

    sr = 48000
    rng = np.random.default_rng(20261209)
    clips: dict[str, np.ndarray] = {}

    def loop_bed(dur: float, lo_s: float, hi_s: float, mod_hz: float, mod_depth: float) -> np.ndarray:
        n = int(sr * dur)
        t = np.arange(n, dtype=np.float32) / sr
        wn = rng.standard_normal(n).astype(np.float32)
        base = _smooth_band(wn, lo_s, hi_s)
        mod = 1.0 + mod_depth * np.sin(2.0 * math.pi * mod_hz * t)
        return base * mod

    # Seamless ambient emitters (dry mono for 3D HRTF PannerNode + valley reverb)
    clips['fountain'] = loop_bed(3.0, 1.4, 24.0, 1.0, 0.14) + loop_bed(3.0, 0.5, 4.0, 2.333, 0.18) * 0.45
    clips['waterfall'] = loop_bed(3.0, 3.0, 90.0, 0.333, 0.08) + loop_bed(3.0, 0.9, 10.0, 1.0, 0.10) * 0.55
    clips['shore_lap'] = loop_bed(4.0, 6.0, 120.0, 0.25, 0.52) + loop_bed(4.0, 1.8, 16.0, 0.5, 0.44) * 0.32
    clips['aare_rapids'] = loop_bed(3.0, 2.2, 55.0, 0.666, 0.16) + loop_bed(3.0, 0.7, 7.0, 1.666, 0.18) * 0.38
    clips['rain_bed'] = loop_bed(3.0, 0.7, 14.0, 0.333, 0.06) + loop_bed(3.0, 0.3, 2.5, 1.333, 0.05) * 0.35
    clips['breeze'] = loop_bed(4.0, 18.0, 240.0, 0.25, 0.42)

    # Distant Alpine bronze church bell (inharmonic hum/prime/tierce/quint/nominal partials)
    n_bell = int(sr * 3.2)
    tb = np.arange(n_bell, dtype=np.float32) / sr
    bell = np.zeros(n_bell, dtype=np.float32)
    for ratio, amp, decay in [(0.5, 0.42, 0.85), (1.0, 1.0, 1.15), (1.189, 0.58, 1.5), (1.5, 0.40, 1.9), (2.0, 0.52, 2.4), (2.756, 0.22, 3.6)]:
        bell += amp * np.sin(2.0 * math.pi * 293.66 * ratio * tb) * np.exp(-tb * decay)
    bell *= (1.0 - np.exp(-tb * 280.0))
    clips['valley_bell'] = bell

    # Short crisp dry mono footstep foley one-shots (~0.20-0.28 s)
    def one_shot(dur: float, fn) -> np.ndarray:
        n = int(sr * dur)
        t = np.arange(n, dtype=np.float32) / sr
        sig = fn(t, rng.standard_normal(n).astype(np.float32))
        fade = np.minimum(1.0, np.linspace(1.0, 0.0, n, dtype=np.float32) * 18.0)
        return sig * fade

    clips['foot_stone'] = one_shot(0.18, lambda t, w: (
        _smooth_band(w, 1.2, 16.0) * np.exp(-t * 48.0) * 0.9
        + np.sin(2.0 * math.pi * 165.0 * t * np.exp(-t * 8.0)) * np.exp(-t * 52.0) * 0.65
        + _smooth_band(w, 0.5, 4.0) * np.exp(-np.maximum(0.0, t - 0.025) * 65.0) * (t >= 0.022) * 0.42
    ))
    clips['foot_wood'] = one_shot(0.22, lambda t, w: (
        np.sin(2.0 * math.pi * 112.0 * t) * np.exp(-t * 26.0) * 0.9
        + np.sin(2.0 * math.pi * 238.0 * t) * np.exp(-t * 34.0) * 0.48
        + _smooth_band(w, 2.4, 28.0) * np.exp(-t * 42.0) * 0.55
    ))
    clips['foot_gravel'] = one_shot(0.26, lambda t, w: (
        _smooth_band(w, 0.45, 5.5) * np.exp(-t * 16.0) * (0.65 + 0.35 * np.sin(2.0 * math.pi * 72.0 * t))
        + _smooth_band(w, 1.8, 20.0) * np.exp(-t * 28.0) * 0.45
    ))
    clips['foot_grass'] = one_shot(0.22, lambda t, w: (
        _smooth_band(w, 0.9, 10.0) * (t / 0.025).clip(0, 1) * np.exp(-t * 20.0) * 0.85
        + _smooth_band(w, 5.0, 60.0) * np.exp(-t * 28.0) * 0.42
    ))
    clips['foot_wet'] = one_shot(0.26, lambda t, w: (
        _smooth_band(w, 0.4, 6.0) * np.exp(-t * 18.0) * 0.95
        + _smooth_band(w, 2.0, 22.0) * np.exp(-t * 28.0) * 0.55
        + np.sin(2.0 * math.pi * (420.0 + 380.0 * t) * t) * np.exp(-t * 36.0) * 0.24
    ))
    clips['foot_ice'] = _synth_foot_ice(sr)

    audio_map = {}
    for cid, sig in clips.items():
        if only is not None and cid not in only:
            continue
        ogg_p = out_dir / f'{cid}.ogg'
        br = '28k' if cid.startswith('foot_') else '32k'
        if _write_ogg_opus(sig, sr, ogg_p, ffmpeg, bitrate=br):
            audio_map[cid] = f'audio/{cid}.ogg'
    return audio_map


def _sorted_file_entries(files: dict[str, dict[str, object]]) -> dict[str, dict[str, object]]:
    # Same order main() produces (sorted Path objects), independent of insertion order.
    return dict(sorted(files.items(), key=lambda kv: Path(kv[0]).parts))


def update_manifest_audio(audio_meta: dict[str, str]) -> Path:
    """Patch freshly encoded audio clips into the existing assets manifest (audio map, files digests, totalBytes)."""
    man_path = ASSETS_DIR / 'manifest.json'
    manifest = json.loads(man_path.read_text(encoding='utf-8'))
    manifest.setdefault('audio', {}).update(audio_meta)
    files = dict(manifest.get('files', {}))
    for rel in audio_meta.values():
        p = ASSETS_DIR / rel
        files[rel] = {'bytes': p.stat().st_size, 'sha256': sha256_file(p)}
    manifest['files'] = _sorted_file_entries(files)
    manifest['totalBytes'] = sum(int(v['bytes']) for v in manifest['files'].values())
    man_path.write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    return man_path


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split('\n', 1)[0])
    parser.add_argument('--audio-only', nargs='+', metavar='CLIP',
                        help='only (re)encode these audio clip ids and patch them into the existing manifest.json')
    args = parser.parse_args()
    if args.audio_only:
        only = set(args.audio_only)
        print(f'[ASSETS] Encoding only audio clips: {", ".join(sorted(only))}')
        audio_meta = generate_audio_foley(ASSETS_DIR / 'audio', only=only)
        missing = only - set(audio_meta)
        if missing:
            raise SystemExit(f'[ASSETS] Unknown or failed audio clips: {", ".join(sorted(missing))}')
        man_path = update_manifest_audio(audio_meta)
        print(f'[ASSETS] Patched {len(audio_meta)} audio clip(s) into {man_path}')
        return

    scene_data = json.loads(SCENE_PATH.read_text(encoding='utf-8'))
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)

    print('[ASSETS] Generating 1024x1024 hydraulic+thermal eroded 16-bit DEM + RGBA erosion masks...')
    terrain_meta = generate_eroded_dem(scene_data, ASSETS_DIR / 'terrain', size=1024)

    print('[ASSETS] Rendering linear Half-Float Nishita sky EXRs via headless Blender...')
    sky_meta = generate_sky_exrs(scene_data, ASSETS_DIR / 'sky')

    print('[ASSETS] Generating 512x512 seamless tangent-space relief normal & AO/curvature maps...')
    tex_meta = generate_relief_textures(ASSETS_DIR / 'textures', size=512)

    print('[ASSETS] Encoding 13 dry mono 48 kHz OGG-Opus foley audio clips...')
    audio_meta = generate_audio_foley(ASSETS_DIR / 'audio')

    files_sha: dict[str, dict[str, object]] = {}
    total_bytes = 0
    for p in sorted(ASSETS_DIR.rglob('*')):
        if p.is_file() and p.name != 'manifest.json':
            rel = p.relative_to(ASSETS_DIR).as_posix()
            sz = p.stat().st_size
            total_bytes += sz
            files_sha[rel] = {'bytes': sz, 'sha256': sha256_file(p)}

    manifest = {
        'version': 1,
        'pipeline': 'hybrid-option-c',
        'notes': 'Optional progressive HTTP asset pack for bungalow-lake-city; offline file:// preview.html uses built-in procedural fallback.',
        'ktx2EncoderPresent': bool(shutil.which('toktx')),
        'terrain': terrain_meta,
        'sky': sky_meta,
        'textures': tex_meta,
        'audio': audio_meta,
        'totalBytes': total_bytes,
        'files': files_sha,
    }
    # GPU-compressed copies of the procedural textures (scripts/bake_bungalow_lake_city_textures.mjs) live under
    # textures/bc/ and are already listed in files above; keep the runtime pointer to their index.
    if (ASSETS_DIR / 'textures' / 'bc' / 'index.json').is_file():
        manifest['compressedTextures'] = 'textures/bc/index.json'
    man_path = ASSETS_DIR / 'manifest.json'
    man_path.write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    print(f'[ASSETS] Done! Wrote {len(files_sha)} assets ({total_bytes / (1024 * 1024):.2f} MiB) -> {man_path}')


if __name__ == '__main__':
    main()
