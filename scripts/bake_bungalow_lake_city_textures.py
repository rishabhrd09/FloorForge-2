#!/usr/bin/env python3
"""Encode Bungalow Lake City texture-bake jobs into BC1/BC3 mip chains.

Called by scripts/bake_bungalow_lake_city_textures.mjs, which reads the live textures back from the viewer and
writes them as raw RGBA8 files plus a jobs.json. For every job this script builds a full mip chain and encodes
each level with Pillow's BCn (S3TC) encoder, then writes the concatenated block data and a result.json with
per-level byte lengths and quality metrics. The Node side wraps the levels into KTX2 files.

Encodings:
  bc1-srgb  albedo, sRGB. Mips are averaged in linear light.
  bc1-gray  ORM maps whose materials only read roughness: R=G=B=roughness (G channel), linear.
  bc3-srgb  painted leaf atlases with alpha (alpha-tested). RGB averaged in linear light, alpha linearly,
            not premultiplied (the same averaging the GPU's generateMipmap applied to the originals).
  bc7-srgb  opaque character albedo (avatar skin), sRGB, BC7 mode 6 (this file's own encoder: Pillow has no BC7).
            Mode 6 keeps 8-bit endpoints and 16 interpolation steps, so the large flat skin and cloth areas keep
            their exact colour where BC1's RGB565 endpoints shift it. Mips averaged in linear light.

Usage: python bake_bungalow_lake_city_textures.py <jobs.json> <out_dir>
"""
from __future__ import annotations

import io
import json
import math
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

BLOCK_BYTES = {"bc1-srgb": 8, "bc1-gray": 8, "bc3-srgb": 16, "bc7-srgb": 16, "bc7-rgba": 16}
PIL_FORMAT = {"bc1-srgb": "DXT1", "bc1-gray": "DXT1", "bc3-srgb": "DXT5"}
ALPHA_TEST = 0.42  # vegetation leafMaterial alphaTest


def srgb_to_linear(c: np.ndarray) -> np.ndarray:
    c = c / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb8(lin: np.ndarray) -> np.ndarray:
    lin = np.clip(lin, 0.0, 1.0)
    s = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - 0.055)
    return np.clip(np.rint(s * 255.0), 0, 255).astype(np.uint8)


def to8(x: np.ndarray) -> np.ndarray:
    return np.clip(np.rint(x * 255.0), 0, 255).astype(np.uint8)


def half(a: np.ndarray) -> np.ndarray:
    """2x2 box filter on a float HxWxC array (power-of-two sizes; 1-pixel axes stay 1)."""
    h, w = a.shape[:2]
    if h > 1:
        a = 0.5 * (a[0::2] + a[1::2])
    if w > 1:
        a = 0.5 * (a[:, 0::2] + a[:, 1::2])
    return a


def mip_chain(rgba: np.ndarray, encoding: str) -> list[np.ndarray]:
    """Returns uint8 images (RGB for BC1, RGBA for BC3) from level 0 down to 1x1."""
    if encoding == "bc1-srgb":
        work = srgb_to_linear(rgba[..., :3].astype(np.float64))
        emit = linear_to_srgb8
    elif encoding == "bc1-gray":
        g = rgba[..., 1:2].astype(np.float64) / 255.0
        work = np.repeat(g, 3, axis=-1)
        emit = to8
    elif encoding == "bc7-srgb":
        work = srgb_to_linear(rgba[..., :3].astype(np.float64))

        def emit(x: np.ndarray) -> np.ndarray:
            rgb = linear_to_srgb8(x)
            return np.concatenate([rgb, np.full(rgb.shape[:2] + (1,), 255, np.uint8)], axis=-1)
    elif encoding == "bc3-srgb":
        work = np.concatenate([srgb_to_linear(rgba[..., :3].astype(np.float64)), rgba[..., 3:4].astype(np.float64) / 255.0], axis=-1)

        def emit(x: np.ndarray) -> np.ndarray:
            return np.concatenate([linear_to_srgb8(x[..., :3]), to8(x[..., 3:4])], axis=-1)
    else:
        raise ValueError(f"unknown encoding {encoding}")
    levels = [emit(work)]
    while work.shape[0] > 1 or work.shape[1] > 1:
        work = half(work)
        levels.append(emit(work))
    return levels


def dds_block_data(dds: bytes) -> bytes:
    if dds[:4] != b"DDS ":
        raise ValueError("not a DDS stream")
    fourcc = dds[84:88]
    offset = 148 if fourcc == b"DX10" else 128
    return dds[offset:]


# ---- BC7 mode 6 ---------------------------------------------------------------------------------------------------
# One subset, RGBA endpoints of 7 bits plus one shared p-bit each (8-bit precision), 4-bit indices. Layout, LSB first:
# mode (7 bits, 0b1000000) | R0 R1 G0 G1 B0 B1 A0 A1 (7 bits each) | P0 | P1 | index 0 (3 bits) | indices 1-15 (4 bits)
BC7_W4 = np.array([0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64], np.int32)


def _blocks(img: np.ndarray) -> np.ndarray:
    """HxWx4 uint8 (multiples of 4) -> (N, 16, 4) float32 pixels, blocks row-major, pixels row-major in a block."""
    h, w = img.shape[:2]
    b = img.reshape(h // 4, 4, w // 4, 4, 4).transpose(0, 2, 1, 3, 4).reshape(-1, 16, 4)
    return b.astype(np.float32)


def _bc7_quantize(e: np.ndarray, alpha: bool) -> tuple[np.ndarray, np.ndarray]:
    """Continuous endpoints (N, 4) -> 7-bit values (N, 4) and the shared p-bit (N,) closest to them. Opaque textures
    (alpha=False) measure RGB only: the alpha the p-bit leaves, 254 or 255, is never read because three.js forces
    alpha to 1 for opaque materials."""
    best_q = best_p = None
    best_err = None
    nc = 4 if alpha else 3
    for p in (0, 1):
        q = np.clip(np.rint((e - p) / 2.0), 0, 127)
        if not alpha:
            q[:, 3] = 127
        err = ((2 * q[:, :nc] + p - e[:, :nc]) ** 2).sum(axis=1)
        if best_err is None:
            best_q, best_p, best_err = q, np.zeros(len(e), np.int32), err
        else:
            take = err < best_err
            best_q = np.where(take[:, None], q, best_q)
            best_p = np.where(take, 1, best_p)
            best_err = np.where(take, err, best_err)
    return best_q.astype(np.int32), best_p


def _bc7_palette(q0, p0, q1, p1) -> np.ndarray:
    e0 = (2 * q0 + p0[:, None]).astype(np.int32)
    e1 = (2 * q1 + p1[:, None]).astype(np.int32)
    w = BC7_W4[None, :, None]
    return ((64 - w) * e0[:, None, :] + w * e1[:, None, :] + 32) >> 6          # (N, 16 levels, 4)


def _bc7_indices(x: np.ndarray, pal: np.ndarray, alpha: bool) -> tuple[np.ndarray, np.ndarray]:
    nc = 4 if alpha else 3
    d = ((x[:, :, None, :nc] - pal[:, None, :, :nc].astype(np.float32)) ** 2).sum(axis=3)   # (N, 16 px, 16 levels)
    idx = d.argmin(axis=2)
    return idx.astype(np.int32), np.take_along_axis(d, idx[..., None], axis=2)[..., 0].sum(axis=1)


def _bc7_encode_chunk(x: np.ndarray, alpha: bool) -> np.ndarray:
    n = len(x)
    x = x.copy()
    if not alpha:
        x[..., 3] = 255.0
    mean = x.mean(axis=1)
    c = x - mean[:, None, :]
    cov = np.einsum("npi,npj->nij", c, c)
    axis = np.tile(np.array([0.5, 0.5, 0.5, 0.5], np.float32), (n, 1))
    for _ in range(8):                                  # power iteration for the principal axis
        axis = np.einsum("nij,nj->ni", cov, axis)
        norm = np.linalg.norm(axis, axis=1, keepdims=True)
        axis = np.where(norm > 1e-6, axis / np.maximum(norm, 1e-12), 0.5)
    t = np.einsum("npi,ni->np", c, axis)
    e0 = np.clip(mean + t.min(axis=1)[:, None] * axis, 0, 255)
    e1 = np.clip(mean + t.max(axis=1)[:, None] * axis, 0, 255)
    q0, p0 = _bc7_quantize(e0, alpha)
    q1, p1 = _bc7_quantize(e1, alpha)
    idx, err = _bc7_indices(x, _bc7_palette(q0, p0, q1, p1), alpha)
    for _ in range(3):                                  # least-squares endpoint refinement for the chosen indices
        a = BC7_W4[idx].astype(np.float32) / 64.0       # (N, 16)
        b = 1.0 - a
        m00 = (b * b).sum(1); m01 = (a * b).sum(1); m11 = (a * a).sum(1)
        r0 = np.einsum("np,npc->nc", b, x); r1 = np.einsum("np,npc->nc", a, x)
        det = m00 * m11 - m01 * m01
        ok = np.abs(det) > 1e-6
        sdet = np.where(ok, det, 1.0)
        n0 = np.clip((m11[:, None] * r0 - m01[:, None] * r1) / sdet[:, None], 0, 255)
        n1 = np.clip((m00[:, None] * r1 - m01[:, None] * r0) / sdet[:, None], 0, 255)
        nq0, np0 = _bc7_quantize(n0, alpha)
        nq1, np1 = _bc7_quantize(n1, alpha)
        nidx, nerr = _bc7_indices(x, _bc7_palette(nq0, np0, nq1, np1), alpha)
        take = ok & (nerr < err)
        q0 = np.where(take[:, None], nq0, q0); p0 = np.where(take, np0, p0)
        q1 = np.where(take[:, None], nq1, q1); p1 = np.where(take, np1, p1)
        idx = np.where(take[:, None], nidx, idx); err = np.where(take, nerr, err)
    # The anchor (pixel 0) index is stored with 3 bits: its top bit must be 0, so swap endpoints where it is not.
    flip = idx[:, 0] >= 8
    q0, q1 = np.where(flip[:, None], q1, q0), np.where(flip[:, None], q0, q1)
    p0, p1 = np.where(flip, p1, p0), np.where(flip, p0, p1)
    idx = np.where(flip[:, None], 15 - idx, idx)
    u = lambda v: v.astype(np.uint64)
    lo = np.full(n, 1 << 6, np.uint64)
    for k, (ch0, ch1) in enumerate([(q0[:, 0], q1[:, 0]), (q0[:, 1], q1[:, 1]), (q0[:, 2], q1[:, 2]), (q0[:, 3], q1[:, 3])]):
        lo |= u(ch0) << np.uint64(7 + 14 * k)
        lo |= u(ch1) << np.uint64(14 + 14 * k)
    lo |= u(p0) << np.uint64(63)
    hi = u(p1) | (u(idx[:, 0]) << np.uint64(1))
    for i in range(1, 16):
        hi |= u(idx[:, i]) << np.uint64(4 + 4 * (i - 1))
    out = np.empty((n, 2), "<u8")
    out[:, 0] = lo
    out[:, 1] = hi
    return out


def bc7_mode6_encode(img: np.ndarray, alpha: bool = False) -> bytes:
    """HxWx4 uint8 (multiples of 4) -> BC7 mode 6 block data, blocks row-major. alpha=False: opaque (RGB error)."""
    x = _blocks(img)
    parts = [_bc7_encode_chunk(x[i:i + 8192], alpha) for i in range(0, len(x), 8192)]
    return np.concatenate(parts).tobytes()


def bc7_mode6_decode(data: bytes, w: int, h: int) -> np.ndarray:
    """Decodes mode 6 blocks (the only mode this encoder writes) back to HxWx4 uint8."""
    q = np.frombuffer(data, "<u8").reshape(-1, 2)
    lo, hi = q[:, 0], q[:, 1]
    if np.any((lo & np.uint64(0x7F)) != np.uint64(0x40)):
        raise ValueError("not a BC7 mode 6 stream")
    f = lambda v, off, bits: ((v >> np.uint64(off)) & np.uint64((1 << bits) - 1)).astype(np.int32)
    p0, p1 = f(lo, 63, 1), f(hi, 0, 1)
    e0 = np.stack([f(lo, 7 + 14 * k, 7) for k in range(4)], 1) * 2 + p0[:, None]
    e1 = np.stack([f(lo, 14 + 14 * k, 7) for k in range(4)], 1) * 2 + p1[:, None]
    idx = np.stack([f(hi, 1, 3)] + [f(hi, 4 + 4 * (i - 1), 4) for i in range(1, 16)], 1)
    wgt = BC7_W4[idx][..., None]
    px = ((64 - wgt) * e0[:, None, :] + wgt * e1[:, None, :] + 32) >> 6
    bh, bw = h // 4, w // 4
    return px.reshape(bh, bw, 4, 4, 4).transpose(0, 2, 1, 3, 4).reshape(h, w, 4).astype(np.uint8)


def encode_level(img: np.ndarray, encoding: str) -> tuple[bytes, np.ndarray]:
    """Encodes one level; returns (block data, decoded RGBA level for metrics)."""
    h, w = img.shape[:2]
    pw, ph = max(4, w), max(4, h)
    src = img
    if (pw, ph) != (w, h):  # tiny levels: replicate edges into one full 4x4 block (the GPU reads only w x h)
        src = np.pad(img, ((0, ph - h), (0, pw - w), (0, 0)), mode="edge")
    if encoding in ("bc7-srgb", "bc7-rgba"):
        data = bc7_mode6_encode(np.ascontiguousarray(src), alpha=encoding == "bc7-rgba")
        expect = (ph // 4) * (pw // 4) * BLOCK_BYTES[encoding]
        if len(data) != expect:
            raise ValueError(f"{w}x{h} level encoded to {len(data)} bytes, expected {expect}")
        return data, bc7_mode6_decode(data, pw, ph)[:h, :w]
    mode = "RGBA" if encoding == "bc3-srgb" else "RGB"
    buf = io.BytesIO()
    Image.fromarray(np.ascontiguousarray(src), mode).save(buf, "DDS", pixel_format=PIL_FORMAT[encoding])
    raw = buf.getvalue()
    data = dds_block_data(raw)
    expect = math.ceil(pw / 4) * math.ceil(ph / 4) * BLOCK_BYTES[encoding]
    if len(data) != expect:
        raise ValueError(f"{w}x{h} level encoded to {len(data)} bytes, expected {expect}")
    decoded = np.asarray(Image.open(io.BytesIO(raw)).convert("RGBA"))[:h, :w]
    return data, decoded


def psnr(a: np.ndarray, b: np.ndarray) -> float:
    m = float(np.mean((a.astype(np.float64) - b.astype(np.float64)) ** 2))
    return 99.0 if m == 0 else round(10 * math.log10(255.0 ** 2 / m), 2)


def metrics(src: np.ndarray, dec: np.ndarray, encoding: str) -> dict:
    if encoding in ("bc1-srgb", "bc7-srgb"):
        return {"psnrRGB": psnr(src[..., :3], dec[..., :3])}
    if encoding == "bc1-gray":
        return {"psnrRoughness": psnr(src[..., 1], dec[..., 1])}
    opaque = src[..., 3] >= ALPHA_TEST * 255
    flips = float(np.mean((src[..., 3] >= ALPHA_TEST * 255) != (dec[..., 3] >= ALPHA_TEST * 255)) * 100)
    return {
        "psnrOpaqueRGB": psnr(src[opaque][:, :3], dec[opaque][:, :3]) if opaque.any() else None,
        "psnrAlpha": psnr(src[..., 3], dec[..., 3]),
        "alphaTestFlipPct": round(flips, 4),
    }


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    jobs_path, out_dir = Path(sys.argv[1]), Path(sys.argv[2])
    out_dir.mkdir(parents=True, exist_ok=True)
    jobs = json.loads(jobs_path.read_text())
    results = {}
    for job in jobs:
        w, h, enc = int(job["width"]), int(job["height"]), job["encoding"]
        if w & (w - 1) or h & (h - 1):
            raise ValueError(f"{job['id']}: {w}x{h} is not a power of two")
        raw = (jobs_path.parent / job["src"]).read_bytes()
        if len(raw) != w * h * 4:
            raise ValueError(f"{job['id']}: {len(raw)} bytes for {w}x{h} RGBA")
        rgba = np.frombuffer(raw, np.uint8).reshape(h, w, 4)
        chain = mip_chain(rgba, enc)
        blobs, level_bytes, quality = [], [], None
        for i, level in enumerate(chain):
            data, decoded = encode_level(level, enc)
            blobs.append(data)
            level_bytes.append(len(data))
            if i == 0:
                quality = metrics(level if enc != "bc1-gray" else rgba, decoded, enc)
        (out_dir / f"{job['id']}.bin").write_bytes(b"".join(blobs))
        results[job["id"]] = {"levels": level_bytes, "bytes": sum(level_bytes), "quality": quality}
    (out_dir / "result.json").write_text(json.dumps(results, indent=1))
    print(json.dumps({"jobs": len(results), "bytes": sum(r["bytes"] for r in results.values())}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
