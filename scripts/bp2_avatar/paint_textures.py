"""Paint the Bungalow Part 2 avatar skin textures from the UV rasters written by build_avatar_asset.py.

    .venv/bin/python scripts/bp2_avatar/paint_textures.py <dir with raster.npz>

Writes albedo.jpg (sRGB) and rough.jpg (linear, G channel used). Everything is procedural: the
texel's 3D rest position on the head/hands drives skin-tone variation, lips, brows, stubble,
scalp hair shading, nostril/ear-canal darkening and zone roughness. Coordinates are Blender's
(x = character left, y = back, z = up, metres).
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

SIZE = 2048
BROW_RISE = 0.0175
out = Path(sys.argv[1])
R = np.load(out / "raster.npz")


def rasterise(size):
    uv, tris = R["uv"], R["tris"]
    names = ["pos", "nrm", "f_hairfield", "f_lips", "f_fingernails", "f_ears", "w_head"]
    chans = []
    for n in names:
        a = R[n] if n in R else np.zeros(len(uv), np.float32)
        chans.append(a.reshape(len(uv), -1))
    attr = np.concatenate(chans, 1).astype(np.float32)
    img = np.zeros((size, size, attr.shape[1]), np.float32)
    mask = np.zeros((size, size), bool)
    px = uv.copy()
    px[:, 0] = uv[:, 0] * size - 0.5
    px[:, 1] = (1 - uv[:, 1]) * size - 0.5
    for t in tris:
        p = px[t]
        x0, y0 = np.floor(p.min(0)).astype(int) - 1
        x1, y1 = np.ceil(p.max(0)).astype(int) + 1
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, size - 1), min(y1, size - 1)
        if x1 < x0 or y1 < y0:
            continue
        d = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
        if abs(d) < 1e-9:
            continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        w0 = ((p[1, 1] - p[2, 1]) * (xs - p[2, 0]) + (p[2, 0] - p[1, 0]) * (ys - p[2, 1])) / d
        w1 = ((p[2, 1] - p[0, 1]) * (xs - p[2, 0]) + (p[0, 0] - p[2, 0]) * (ys - p[2, 1])) / d
        w2 = 1 - w0 - w1
        e = -0.02
        ins = (w0 >= e) & (w1 >= e) & (w2 >= e)
        if not ins.any():
            continue
        a = attr[t]
        val = w0[ins, None] * a[0] + w1[ins, None] * a[1] + w2[ins, None] * a[2]
        img[ys[ins], xs[ins]] = val
        mask[ys[ins], xs[ins]] = True
    idx = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True)
    img = img[idx[0], idx[1]]
    out_ = {}
    k = 0
    for n, c in zip(names, chans):
        w = c.shape[1]
        out_[n] = img[..., k:k + w] if w > 1 else img[..., k]
        k += w
    return out_, mask


def vnoise(p, scale, seed=0):
    """Trilinear value noise of 3D points p (..., 3) with the given feature size in metres."""
    q = p / scale
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)

    def h(ix, iy, iz):
        n = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 974711) & 0xFFFFFFFF
        n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
        return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0

    r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                r = r + w * h(i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz)
    return r


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blend(base, color, amount):
    return base + (np.array(color, np.float32) / 255 - base) * amount[..., None]


def main():
    A, mask = rasterise(SIZE)
    P, N = A["pos"], A["nrm"]
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    ax = np.abs(x)
    head = sstep(0.3, 0.7, A["w_head"])
    eye = R["lm_eyeL"]
    er = float(R["lm_eye_radius"][0])
    ex, ey, ez = abs(float(eye[0])), float(eye[1]), float(eye[2])
    lips_c, lmin, lmax = R["lm_lips"], R["lm_lips_min"], R["lm_lips_max"]
    nose = R["lm_nose_tip"]
    chin_z = float(R["lm_chin_z"][0])
    z_nape, z_eartop, z_lobe, crown_z, y_earback = [float(v) for v in R["lm_hair"]]
    front = sstep(0.15, 0.6, -N[..., 1])           # facing forward

    # ---- base tone with gentle mottling
    col = np.empty(P.shape[:2] + (3,), np.float32)
    col[:] = np.array([226, 184, 158], np.float32) / 255
    n1 = vnoise(P, 0.030, 1) - 0.5
    n2 = vnoise(P, 0.008, 2) - 0.5
    n3 = vnoise(P, 0.0022, 3) - 0.5
    col *= (1 + 0.035 * n1 + 0.030 * n2 + 0.030 * n3)[..., None]
    col[..., 0] *= 1 + 0.020 * n2
    col[..., 2] *= 1 - 0.030 * n1

    # ---- warm zones: cheeks, nose, ears, chin; cooler under-eye
    def blob(cx, cy, cz, r):
        return np.exp(-(((ax - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r)))

    cheek = blob(ex + 0.022, ey + 0.012, ez - 0.048, 0.030) * head
    col = blend(col, (222, 150, 132), 0.30 * cheek)
    nose_w = np.exp(-(((x - nose[0]) ** 2 + (y - nose[1]) ** 2 + (z - nose[2]) ** 2) / 0.018 ** 2)) * head
    col = blend(col, (220, 150, 135), 0.22 * nose_w)
    col = blend(col, (222, 148, 132), 0.30 * sstep(0.2, 0.9, A["f_ears"]))
    chin = np.exp(-((x ** 2 + (z - chin_z - 0.018) ** 2) / 0.022 ** 2)) * front * head
    col = blend(col, (224, 160, 142), 0.12 * chin)
    under = np.exp(-(((ax - ex) / 0.017) ** 2 + ((z - (ez - 0.016)) / 0.007) ** 2)) * front * head
    col = blend(col, (190, 150, 148), 0.20 * under)
    lid = np.exp(-(((ax - ex) / 0.017) ** 2 + ((z - (ez + 0.010)) / 0.006) ** 2)) * front * head
    col = blend(col, (196, 150, 136), 0.22 * lid)
    # wet pink rim right next to the eyeball
    d_eye = np.sqrt((ax - ex) ** 2 + (y - ey) ** 2 + (z - ez) ** 2)
    rim = sstep(er + 0.0030, er + 0.0005, d_eye) * head
    col = blend(col, (196, 128, 120), 0.55 * rim)

    # ---- stubble shadow on jaw, chin and upper lip
    mouth_z = float(lips_c[2])
    beard = head * sstep(nose[2] - 0.004, nose[2] - 0.022, z) * sstep(y_earback - 0.03, y_earback - 0.055, y)
    beard *= sstep(chin_z - 0.035, chin_z - 0.005, z) + 0 * z
    beard *= 1 - 0.5 * np.exp(-((x / 0.012) ** 2 + ((z - (mouth_z - 0.020)) / 0.008) ** 2))
    speck = sstep(0.45, 0.75, vnoise(P, 0.0009, 7))
    col = blend(col, (150, 128, 120), beard * (0.16 + 0.14 * speck))

    # ---- lips
    lw = sstep(0.25, 0.85, A["f_lips"])
    lip_tone = np.where((z > mouth_z)[..., None], np.array([186, 110, 106]) / 255, np.array([200, 124, 118]) / 255).astype(np.float32)
    col = col + (lip_tone - col) * (0.55 * lw)[..., None]
    crease = np.exp(-((vnoise(P * np.array([1, 0.2, 0.2]), 0.0011, 9) - 0.5) ** 2) / 0.02)
    col *= (1 - 0.06 * lw * (1 - crease))[..., None]
    seam = np.exp(-((z - mouth_z) / 0.0011) ** 2) * sstep(0.1, 0.5, A["f_lips"]) * sstep(lmax[0] * 1.02, lmax[0] * 0.75, ax)
    col = blend(col, (96, 52, 50), 0.75 * seam)

    # ---- eyebrows
    u = (ax - (ex - 0.020)) / 0.052
    arch = np.where(u < 0.66, 0.0022 * sstep(0, 0.66, u), 0.0022 - 0.0058 * (np.clip(u - 0.66, 0, None) / 0.34) ** 1.4)
    zb = ez + BROW_RISE + arch
    th = 0.0036 * (1 - 0.48 * np.clip(u, 0, 1)) + 0.0006
    hairs = vnoise(np.stack([ax * 2.2 + z * 1.2, y, z - ax * 0.9], -1), 0.00075, 11)
    bm_ = np.exp(-((z - zb) / th) ** 2) * sstep(-0.04, 0.10, u) * sstep(1.04, 0.86, u) * front * head
    bm_ = np.clip(bm_ * (0.45 + 1.15 * hairs), 0, 1)
    col = blend(col, (52, 37, 27), 0.90 * sstep(0.18, 0.70, bm_))

    # ---- scalp: hair-coloured base under the hair shells, stippled fade at the hairline and nape
    hf = A["f_hairfield"] * sstep(0.05, 0.3, A["w_head"])
    grain = vnoise(P, 0.0010, 13)
    taper = sstep(z_nape - 0.004, z_eartop + 0.020, z)        # 0 at the nape, 1 above the ears
    dens = sstep(0.16, 0.62, hf) * (0.72 + 0.28 * taper)
    dens = np.clip(dens * (0.86 + 0.4 * grain), 0, 1)
    col = blend(col, (52, 37, 27), 0.92 * dens)

    # ---- nails, nostrils, ear canal
    nails = sstep(0.3, 0.9, A["f_fingernails"])
    col = blend(col, (236, 196, 186), 0.6 * nails)
    nostril = head * sstep(-0.45, -0.85, N[..., 2]) * sstep(0.022, 0.012, ax) * sstep(0.012, 0.004, np.abs(z - (nose[2] - 0.010))) * (y < nose[1] + 0.03)
    col = blend(col, (70, 38, 34), 0.85 * nostril)

    col = np.clip(col, 0, 1)
    Image.fromarray((col * 255 + 0.5).astype(np.uint8)).save(out / "albedo.jpg", quality=86, subsampling=0)

    # ---- roughness
    rough = np.full(P.shape[:2], 0.56, np.float32)
    tzone = np.exp(-((x / 0.030) ** 2)) * sstep(ez - 0.06, ez, z) * front * head
    rough -= 0.12 * tzone + 0.10 * nose_w
    rough = rough * (1 - lw) + 0.36 * lw
    rough = rough * (1 - nails) + 0.28 * nails
    rough = rough * (1 - dens) + 0.72 * dens
    rough += 0.05 * n3
    rimg = Image.fromarray((np.clip(rough, 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS)
    Image.merge("RGB", (rimg, rimg, rimg)).save(out / "rough.jpg", quality=82)
    Image.fromarray((col * 255 + 0.5).astype(np.uint8)).resize((1024, 1024)).save(out / "albedo-preview.png")
    print("painted", SIZE, "coverage", float(mask.mean()))


main()
