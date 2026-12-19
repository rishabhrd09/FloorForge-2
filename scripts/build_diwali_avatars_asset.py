"""Build Blender-sculpted 30-bone Realistic Fair North Indian Avatars for Bungalow Lake City.

Run headless in Blender 5.2.2 LTS:
    /opt/homebrew/bin/blender -b --python scripts/build_diwali_avatars_asset.py -- \
        --out /tmp/diwali_avatars_build \
        --js web/viewer/src/lake-city/diwali-avatars.generated.js \
        --preview /Users/rishabh/.gemini/antigravity/brain/ec8a278d-85ac-45ad-bc48-c32d8fe99575/scratch/avatars_blender_preview.png

4 Distinct High-Detail Sculpted Human Archetypes (ZERO face decimation; integrated eyes + 3D blinking lashes
for 3 draw calls per character: skin+eyes+lashes, garment, hair):
  - skin_male_young : Handsome young North Indian adult man (refined jawline, crisp cheekbones, straight nose)
  - skin_male_sober : Dignified sober North Indian adult man (composed balanced jaw, poised shoulders)
  - skin_boy        : Cute North Indian boy / schoolboy (true youthful head-to-body ratio, larger expressive eyes,
                      softer rounded cheeks, slimmer shoulders + sculpted bare knees/calves for school shorts)
  - skin_female     : Beautiful fair North Indian woman (delicate oval/heart jawline, refined nose, expressive
                      almond eyes with fuller 3D upper lashes, slender neck/arms + sculpted lower calves for midi dress)

9 Decent, Sober, Modern & Festive Outfits (100% pure arm-only analytical sleeve skinning — ZERO elbow webbing):
  Boys & Schoolboys:
    - garment_school_boy   : Crisp half-sleeve collared school shirt, neat tie, tailored school shorts, belt,
                             crisp white socks, polished black shoes & compact neat school backpack
    - garment_boy_casual   : Clean smart-casual collared polo shirt, slim tailored chinos & modern sneakers
  Men (Young Handsome & Sober Adults):
    - garment_modern_shirt : Crisp rolled-cuff Oxford/linen collared shirt, leather belt, slim chinos & loafers
    - garment_sober_jacket : Dignified tailored casual linen blazer/Bandhgala jacket over crisp white shirt & trousers
    - garment_kurta_pyjama : Minimalist affluent silk-cotton straight Kurta + crisp ivory Pyjama & leather loafers
  Women (Sober, Graceful, Modern & Festive):
    - garment_sober_dress  : Modest tailored daytime midi linen A-line dress (3/4 sleeves, subtle waist sash, flats)
    - garment_kurti_jeans  : Stylish contemporary knee-length sober Kurti (3/4 sleeves) + slim dark jeans & flats
    - garment_saree        : Elegant sober matte-silk Designer Saree (modest blouse, refined narrow gold edge, pallu)
    - garment_lehenga      : Understated contemporary designer Lehenga-Choli + soft draped Dupatta

6 Natural Groomed Modern Hairstyles (sculpted directional strand flow, ZERO plastic helmet):
  - hair_boy_neat        : Cute neat side-swept schoolboy/boy haircut with soft fringe volume
  - hair_man_modern      : Handsome young modern tapered side-parted quiff
  - hair_man_sober       : Dignified classic neatly combed executive side-part
  - hair_woman_waves     : Silky layered shoulder-length face-framing waves + tiny pearl ear studs
  - hair_woman_half_up   : Chic modern half-up soft waves + tiny minimalist ear studs (zero bindi)
  - hair_woman_sleek_bun : Refined low sleek chignon updo + subtle gold bar + pearl studs + tiny bindi
"""
import argparse
import base64
import json
import math
import re
import sys
import zlib
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector, Euler, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree


argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--src", default="web/viewer/src/bungalow-live/avatar-asset.generated.js")
ap.add_argument("--out", default="/tmp/diwali_avatars_build")
ap.add_argument("--js", default="web/viewer/src/lake-city/diwali-avatars.generated.js")
ap.add_argument("--preview", default="")
ARGS = ap.parse_args(argv)

OUT_DIR = Path(ARGS.out).resolve()
OUT_DIR.mkdir(parents=True, exist_ok=True)
SRC_JS = Path(ARGS.src).resolve()
DST_JS = Path(ARGS.js).resolve()


# --------------------------------------------------------------------------- 1. Decode base MakeHuman asset
def load_base_avatar(js_path: Path):
    text = js_path.read_text(encoding="utf-8")
    m_meta = re.search(r"export const AVATAR_META = (\{.*?\});", text, re.S)
    m_bin = re.search(r'export const AVATAR_BIN_ZLIB_B64 = "([^"]+)";', text)
    if not m_meta or not m_bin:
        raise RuntimeError(f"Could not parse AVATAR_META/BIN from {js_path}")
    meta = json.loads(m_meta.group(1))
    raw = zlib.decompress(base64.b64decode(m_bin.group(1)))

    meshes = {}
    for rec in meta["meshes"]:
        n = rec["vcount"]
        q = np.frombuffer(raw, dtype="<u2", count=n * 3, offset=rec["pos"]).reshape(n, 3).astype(np.float32)
        mn = np.array(rec["min"], dtype=np.float32)
        sz = np.array(rec["size"], dtype=np.float32)
        pos = mn + (q / 65535.0) * sz

        n8 = np.frombuffer(raw, dtype="<i1", count=n * 4, offset=rec["nrm"]).reshape(n, 4)[:, :3].astype(np.float32)
        nl = np.linalg.norm(n8, axis=1, keepdims=True)
        nrm = n8 / np.maximum(nl, 1e-6)

        uv = None
        if "uv" in rec:
            uq = np.frombuffer(raw, dtype="<u2", count=n * 2, offset=rec["uv"]).reshape(n, 2).astype(np.float32)
            uv = uq / 65535.0

        si = np.frombuffer(raw, dtype="<u1", count=n * 4, offset=rec["skinIndex"]).reshape(n, 4).copy()
        sw = np.frombuffer(raw, dtype="<u1", count=n * 4, offset=rec["skinWeight"]).reshape(n, 4).astype(np.float32) / 255.0

        itype = "<u2" if rec["indexType"] == "u16" else "<u4"
        idx = np.frombuffer(raw, dtype=itype, count=rec["icount"], offset=rec["index"]).astype(np.uint32).copy()
        meshes[rec["name"]] = {"pos": pos, "nrm": nrm, "uv": uv, "si": si, "sw": sw, "idx": idx}
    return meta, meshes


def b2t(p):
    return (float(p[0]), float(p[2]), float(-p[1]))


def smoothstep(e0, e1, x):
    """Proper smoothstep supporting BOTH ascending (e0 < e1) AND descending (e0 > e1) edges."""
    diff = e1 - e0
    if abs(diff) < 1e-6:
        return 0.0
    t = max(0.0, min(1.0, (x - e0) / diff))
    return t * t * (3.0 - 2.0 * t)


# --------------------------------------------------------------------------- 2. Blender mesh helpers
BONES = [
    "hips", "spine", "spine1", "spine2", "neck", "head",
    "clavL", "uarmL", "farmL", "handL",
    "clavR", "uarmR", "farmR", "handR",
    "thighL", "shinL", "footL",
    "thighR", "shinR", "footR",
    "eyeL", "eyeR", "lidL", "lidR",
    "gripL", "midL", "thumbL", "gripR", "midR", "thumbR",
]
BI = {n: i for i, n in enumerate(BONES)}


def build_bl_object(name, data):
    mesh = bpy.data.meshes.new(name)
    pos = data["pos"]
    idx = data["idx"].reshape(-1, 3)
    verts = [(float(p[0]), float(-p[2]), float(p[1])) for p in pos]
    faces = [tuple(int(i) for i in f) for f in idx]
    mesh.from_pydata(verts, [], faces)
    mesh.update()

    if data["uv"] is not None:
        uv_layer = mesh.uv_layers.new(name="UVMap")
        uv_arr = data["uv"]
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                vi = mesh.loops[li].vertex_index
                uv_layer.data[li].uv = (float(uv_arr[vi, 0]), float(uv_arr[vi, 1]))

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for bname in BONES:
        obj.vertex_groups.new(name=bname)
    si = data["si"]
    sw = data["sw"]
    for vi in range(len(verts)):
        for k in range(4):
            w = float(sw[vi, k])
            if w > 1e-4:
                obj.vertex_groups[int(si[vi, k])].add([vi], w, 'REPLACE')
    return obj


def decimate_preserving_uv_weights(obj, ratio, protect_face=False):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    if protect_face:
        vg_dec = obj.vertex_groups.new(name="_decimate_weight")
        for v in obj.data.vertices:
            x, y, z = v.co.x, v.co.y, v.co.z
            # Strictly protect outer face (eyes, lids, nose, cheeks, lips, chin, jaw) for studio-grade facial smoothness!
            if 1.545 <= z <= 1.735 and y > 0.060 and abs(x) < 0.088:
                w = 0.005
            elif 1.52 <= z <= 1.755 and y > 0.015:
                w = 0.14
            elif z > 1.52:
                w = 0.50
            elif z < 1.00 and abs(x) > 0.145:
                # Keep crisp finger/hand geometry clean
                w = 0.28
            else:
                w = 1.0
            vg_dec.add([v.index], w, 'REPLACE')
        mod = obj.modifiers.new("Dec", 'DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        mod.vertex_group = "_decimate_weight"
        mod.vertex_group_factor = 1.0
    else:
        mod = obj.modifiers.new("Dec", 'DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = ratio
        mod.use_collapse_triangulate = True

    bpy.ops.object.modifier_apply(modifier=mod.name)
    if protect_face and "_decimate_weight" in obj.vertex_groups:
        obj.vertex_groups.remove(obj.vertex_groups["_decimate_weight"])

    tmod = obj.modifiers.new("Tri", 'TRIANGULATE')
    bpy.ops.object.modifier_apply(modifier=tmod.name)
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.select_set(False)


def bisect_clip_below_z(obj, z_cut):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(
        bm, geom=geom,
        plane_co=(0.0, 0.0, z_cut),
        plane_no=(0.0, 0.0, 1.0),
        clear_inner=True,
        clear_outer=False,
    )
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def bisect_clip_above_z(obj, z_cut):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(
        bm, geom=geom,
        plane_co=(0.0, 0.0, z_cut),
        plane_no=(0.0, 0.0, -1.0),
        clear_inner=True,
        clear_outer=False,
    )
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def push_mesh_outside_colliders(obj, collider_objs, min_clearance=0.011, smooth_iters=2):
    bm_c = bmesh.new()
    for co_obj in collider_objs:
        bm_c.from_mesh(co_obj.data)
    bmesh.ops.triangulate(bm_c, faces=bm_c.faces)
    bvh = BVHTree.FromBMesh(bm_c)
    bm_c.free()

    for _ in range(2):
        for v in obj.data.vertices:
            loc, nrm, _, dist = bvh.find_nearest(v.co)
            if loc is None:
                continue
            delta = v.co - loc
            signed = delta.dot(nrm)
            if dist < 0.045 and signed < min_clearance:
                v.co += nrm * (min_clearance - signed)
        obj.data.update()
        if smooth_iters > 0:
            bm = bmesh.new()
            bm.from_mesh(obj.data)
            bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.25, use_axis_x=True, use_axis_y=True, use_axis_z=True)
            bm.to_mesh(obj.data)
            bm.free()
            obj.data.update()


def transfer_weights_from_sources(target_obj, source_objs):
    """Exact 30-bone nearest-vertex weight transfer."""
    all_pts = []
    all_weights = []
    for sobj in source_objs:
        vg_idx_to_bone = {vg.index: BI[vg.name] for vg in sobj.vertex_groups if vg.name in BI}
        for v in sobj.data.vertices:
            wmap = {}
            for g in v.groups:
                if g.group in vg_idx_to_bone and g.weight > 1e-4:
                    bi = vg_idx_to_bone[g.group]
                    wmap[bi] = wmap.get(bi, 0.0) + g.weight
            if wmap:
                all_pts.append(v.co.copy())
                all_weights.append(wmap)

    kd = KDTree(len(all_pts))
    for i, p in enumerate(all_pts):
        kd.insert(p, i)
    kd.balance()

    target_obj.vertex_groups.clear()
    for bname in BONES:
        target_obj.vertex_groups.new(name=bname)

    for v in target_obj.data.vertices:
        hits = kd.find_n(v.co, 4)
        acc = {}
        for _, idx, dist in hits:
            inv = 1.0 / (dist + 0.008)
            for bi, bw in all_weights[idx].items():
                acc[bi] = acc.get(bi, 0.0) + bw * inv
        if not acc:
            target_obj.vertex_groups[BI["hips"]].add([v.index], 1.0, 'REPLACE')
            continue
        top4 = sorted(acc.items(), key=lambda kv: -kv[1])[:4]
        tot = sum(w for _, w in top4) or 1.0
        for bi, w in top4:
            target_obj.vertex_groups[bi].add([v.index], w / tot, 'REPLACE')


def assign_skirt_weights(obj, waist_z=1.06, hip_z=0.97, knee_z=0.535, ankle_z=0.08):
    obj.vertex_groups.clear()
    for bname in BONES:
        obj.vertex_groups.new(name=bname)
    for v in obj.data.vertices:
        x, z = v.co.x, v.co.z
        side_r = smoothstep(-0.075, 0.075, x)
        side_l = 1.0 - side_r
        w_hips = smoothstep(hip_z - 0.14, waist_z, z)
        w_legs = 1.0 - w_hips
        t_shin = smoothstep(knee_z + 0.08, ankle_z + 0.05, z) * 0.55
        w_thigh = w_legs * (1.0 - t_shin)
        w_shin = w_legs * t_shin

        wmap = {}
        if w_hips > 1e-4:
            wmap[BI["hips"]] = w_hips
        if w_thigh * side_l > 1e-4:
            wmap[BI["thighL"]] = w_thigh * side_l
        if w_thigh * side_r > 1e-4:
            wmap[BI["thighR"]] = w_thigh * side_r
        if w_shin * side_l > 1e-4:
            wmap[BI["shinL"]] = w_shin * side_l
        if w_shin * side_r > 1e-4:
            wmap[BI["shinR"]] = w_shin * side_r

        top4 = sorted(wmap.items(), key=lambda kv: -kv[1])[:4]
        tot = sum(w for _, w in top4) or 1.0
        for bi, w in top4:
            obj.vertex_groups[bi].add([v.index], w / tot, 'REPLACE')


def assign_single_bone_weights(obj, bone_name):
    obj.vertex_groups.clear()
    for bname in BONES:
        obj.vertex_groups.new(name=bname)
    bi = BI[bone_name]
    for v in obj.data.vertices:
        obj.vertex_groups[bi].add([v.index], 1.0, 'REPLACE')


def set_vcol(mesh, fn):
    if "Col" in mesh.color_attributes:
        ca = mesh.color_attributes["Col"]
    else:
        ca = mesh.color_attributes.new(name="Col", type='BYTE_COLOR', domain='CORNER')
    uv_layer = mesh.uv_layers.active.data if mesh.uv_layers.active else None
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            co = mesh.vertices[vi].co
            uv = uv_layer[li].uv if uv_layer else (0.5, 0.5)
            r, g, b = fn(co, uv, vi)
            ca.data[li].color = (max(0.0, min(1.0, r)), max(0.0, min(1.0, g)), max(0.0, min(1.0, b)), 1.0)


def join_objects(objs, name):
    for o in bpy.data.objects:
        o.select_set(False)
    for o in objs:
        if not o.data.uv_layers:
            o.data.uv_layers.new(name="UVMap")
        else:
            o.data.uv_layers[0].name = "UVMap"
        if "Col" not in o.data.color_attributes:
            set_vcol(o.data, lambda co, uv, vi: (1.0, 0.0, 0.0))
        existing = {vg.name for vg in o.vertex_groups}
        for bn in BONES:
            if bn not in existing:
                o.vertex_groups.new(name=bn)
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    out = bpy.context.view_layer.objects.active
    out.name = name
    tmod = out.modifiers.new("Tri", 'TRIANGULATE')
    bpy.ops.object.modifier_apply(modifier=tmod.name)
    for p in out.data.polygons:
        p.use_smooth = True
    out.select_set(False)
    return out


def duplicate_obj(src, name):
    o = src.copy()
    o.data = src.data.copy()
    o.name = name
    bpy.context.collection.objects.link(o)
    return o


# --------------------------------------------------------------------------- 3. Sculpt 4 High-Detail North Indian Faces & Bodies!
def build_bare_lower_legs(name, rings_spec, is_boy=False):
    """Build smooth anatomical lower legs (knees/calves/ankles) with smooth body skin UV (0.22, 0.22)
    so schoolboy shorts & women's midi dresses show natural bare skin with zero trouser poke-through."""
    legs = []
    for side_name, sx in [("L", -0.1089), ("R", 0.1089)]:
        bm = bmesh.new()
        uv_l = bm.loops.layers.uv.new("UVMap")
        segs = 18
        rows = []
        for z, rx, ry, cy in rings_spec:
            row = []
            for s in range(segs):
                a = (s / segs) * math.pi * 2.0
                row.append(bm.verts.new((sx + math.cos(a) * rx, cy + math.sin(a) * ry, z)))
            rows.append(row)
        for ri in range(len(rows) - 1):
            r0, r1 = rows[ri], rows[ri + 1]
            for s in range(segs):
                sn = (s + 1) % segs
                f = bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
                for l in f.loops:
                    l[uv_l].uv = (0.22, 0.22)  # Clean smooth body skin patch in AVATAR_ALBEDO_URI!
                f.smooth = True
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(f"{name}_{side_name}")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(f"{name}_{side_name}", mesh)
        bpy.context.collection.objects.link(obj)
        set_vcol(mesh, lambda co, uv, vi: (1.0, 0.0, 0.0))
        for bn in BONES:
            obj.vertex_groups.new(name=bn)
        bi_th = BI[f"thigh{side_name}"]
        bi_sh = BI[f"shin{side_name}"]
        bi_ft = BI[f"foot{side_name}"]
        for v in obj.data.vertices:
            z = v.co.z
            if z > 0.50:
                t_th = smoothstep(0.49, 0.58, z)
                if t_th > 1e-4:
                    obj.vertex_groups[bi_th].add([v.index], t_th, 'REPLACE')
                if 1.0 - t_th > 1e-4:
                    obj.vertex_groups[bi_sh].add([v.index], 1.0 - t_th, 'REPLACE')
            elif z < 0.13:
                t_ft = smoothstep(0.13, 0.06, z)
                if t_ft > 1e-4:
                    obj.vertex_groups[bi_ft].add([v.index], t_ft, 'REPLACE')
                if 1.0 - t_ft > 1e-4:
                    obj.vertex_groups[bi_sh].add([v.index], 1.0 - t_ft, 'REPLACE')
            else:
                obj.vertex_groups[bi_sh].add([v.index], 1.0, 'REPLACE')
        legs.append(obj)
    return legs


def build_double_sided_lashes(lashes_base, name, feminine=False, boy=False):
    """Prepare crisp 3D MakeHuman eyelashes with clean thickness/visibility and subtle feminine lift."""
    las = duplicate_obj(lashes_base, name)
    for v in las.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Subtle outward lift & fuller graceful arch for women; clean subtle rim for men & boys
        if feminine:
            outer = smoothstep(0.025, 0.048, abs(x))
            y += 0.0014 + 0.0010 * outer
            z += 0.0008 + 0.0014 * outer
        elif boy:
            y += 0.0008
            z += 0.0004
        else:
            y += 0.0004
        v.co = Vector((x, y, z))
    las.data.update()
    # Slight double-sided micro-solidify (0.5 mm) so 3D lashes remain crisp under FrontSide rendering!
    smod = las.modifiers.new("Sol", 'SOLIDIFY')
    smod.thickness = 0.0007 if feminine else 0.0005
    smod.offset = 0.0
    bpy.context.view_layer.objects.active = las
    las.select_set(True)
    bpy.ops.object.modifier_apply(modifier=smod.name)
    las.select_set(False)
    set_vcol(las.data, lambda co, uv, vi: (0.0, 0.0, 1.0))
    return las


def pack_body_with_eyes_and_lashes(skin_obj, eyes_obj, lashes_obj, final_name, extra_parts=None):
    """Merge skin (Col.r=1), glossy tracked eyes (Col.g=1), and 3D blinking lashes (Col.b=1)
    into ONE unified 30-bone SkinnedMesh -> cuts every character from 4 draws to 3 draws!"""
    set_vcol(skin_obj.data, lambda co, uv, vi: (1.0, 0.0, 0.0))
    set_vcol(eyes_obj.data, lambda co, uv, vi: (0.0, 1.0, 0.0))
    set_vcol(lashes_obj.data, lambda co, uv, vi: (0.0, 0.0, 1.0))
    parts = [skin_obj, eyes_obj, lashes_obj]
    if extra_parts:
        parts.extend(extra_parts)
    return join_objects(parts, final_name)


def sculpt_male_young_skin(skin_base, eyes_base, lashes_base):
    """Handsome Young North Indian Adult Man: refined jawline, straight symmetric nose, crisp cheekbones."""
    sk = duplicate_obj(skin_base, "sk_my")
    ey = duplicate_obj(eyes_base, "ey_my")
    la = build_double_sided_lashes(lashes_base, "la_my", feminine=False)
    for v in sk.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Refine lower jaw & chin: crisp, handsome, slightly cleaner V-taper (zero heavy jowl)
        if 1.545 <= z <= 1.630 and y > 0.01:
            t_j = math.sin(smoothstep(1.545, 1.630, z) * math.pi)
            x *= (1.0 - 0.042 * t_j)
            # Subtle clean forward chin definition
            if z < 1.590 and abs(x) < 0.032 and y > 0.115:
                y += 0.0022 * smoothstep(1.590, 1.562, z) * (1.0 - abs(x) / 0.032)
        # Straight refined North Indian nose bridge & slightly sleeker tip
        if 1.622 <= z <= 1.672 and abs(x) < 0.024 and y > 0.135:
            t_n = math.sin(smoothstep(1.622, 1.672, z) * math.pi)
            x *= (1.0 - 0.075 * t_n)
            y += 0.0014 * smoothstep(1.635, 1.662, z) * (1.0 - abs(x) / 0.024)
        # Subtle handsome high cheekbone lift
        if 1.625 <= z <= 1.665 and y > 0.075 and 0.025 < abs(x) < 0.070:
            t_ck = math.sin(smoothstep(1.625, 1.665, z) * math.pi) * math.sin(smoothstep(0.025, 0.070, abs(x)) * math.pi)
            y += 0.0022 * t_ck
        v.co = Vector((x, y, z))
    sk.data.update()
    return pack_body_with_eyes_and_lashes(sk, ey, la, "skin_male_young")


def sculpt_male_sober_skin(skin_base, eyes_base, lashes_base):
    """Dignified Sober North Indian Adult Man: composed balanced jawline, refined nose, poised shoulders."""
    sk = duplicate_obj(skin_base, "sk_ms")
    ey = duplicate_obj(eyes_base, "ey_ms")
    la = build_double_sided_lashes(lashes_base, "la_ms", feminine=False)
    for v in sk.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Refined straight nose bridge
        if 1.622 <= z <= 1.672 and abs(x) < 0.024 and y > 0.135:
            t_n = math.sin(smoothstep(1.622, 1.672, z) * math.pi)
            x *= (1.0 - 0.055 * t_n)
            y += 0.0012 * smoothstep(1.635, 1.662, z) * (1.0 - abs(x) / 0.024)
        # Composed dignified jaw & balanced cheeks
        if 1.555 <= z <= 1.620 and y > 0.02:
            t_j = math.sin(smoothstep(1.555, 1.620, z) * math.pi)
            x *= (1.0 - 0.020 * t_j)
        v.co = Vector((x, y, z))
    sk.data.update()
    return pack_body_with_eyes_and_lashes(sk, ey, la, "skin_male_sober")


def sculpt_boy_skin(skin_base, eyes_base, lashes_base):
    """Cute Decent North Indian Boy / Schoolboy: true youthful craniofacial & body proportions
    (slightly larger head-to-shoulder ratio, brighter larger eyes, softer rounded cheeks, shorter cute nose,
    slim youthful arms + smooth sculpted bare knees/calves for tailored schoolboy shorts!)."""
    sk = duplicate_obj(skin_base, "sk_boy")
    ey = duplicate_obj(eyes_base, "ey_boy")
    la = build_double_sided_lashes(lashes_base, "la_boy", boy=True)

    head_piv = Vector((0.0, 0.0510, 1.6268))

    def deform_boy_head_pt(co):
        x, y, z = co.x, co.y, co.z
        if z > 1.545:
            t_hd = smoothstep(1.545, 1.595, z)
            # Authentic youthful head scale (+5.5% X/Z, +4.5% Y) relative to slimmer boy shoulders!
            p = Vector((x, y, z)) - head_piv
            p.x *= (1.0 + 0.055 * t_hd)
            p.y *= (1.0 + 0.042 * t_hd)
            p.z *= (1.0 + 0.030 * t_hd)
            x, y, z = (head_piv + p)
        return x, y, z

    for v in sk.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        # 1. Slim youthful shoulders, neck & arms (gives authentic 10-12 yr boy head-to-body ratio!)
        if z <= 1.585:
            t_body = smoothstep(1.585, 1.510, z)
            if abs(x) < 0.145:
                x *= (1.0 - 0.11 * t_body)
                y *= (1.0 - 0.07 * t_body)
            else:
                # Slim youthful arm radius around exact uarm/farm bone axis (keeps arm aligned to bone!)
                cx = -0.2067 if x < 0 else 0.2067
                cy = 0.0264
                x = cx + (x - cx) * (1.0 - 0.16 * t_body)
                y = cy + (y - cy) * (1.0 - 0.16 * t_body)
        # 2. Cute youthful facial geometry: softer rounded cheeks, gentler chin, shorter cute nose, open bright eyes!
        if 1.545 <= z <= 1.625 and y > 0.01:
            t_jaw = math.sin(smoothstep(1.545, 1.625, z) * math.pi)
            x *= (1.0 - 0.095 * t_jaw)  # gentle soft youthful lower jaw
            if z < 1.585 and y > 0.10:
                y -= 0.0025 * smoothstep(1.585, 1.555, z)  # softer shorter chin
        # Cute soft fuller youthful cheeks
        if 1.605 <= z <= 1.655 and y > 0.065 and 0.020 < abs(x) < 0.068:
            t_chk = math.sin(smoothstep(1.605, 1.655, z) * math.pi) * math.sin(smoothstep(0.020, 0.068, abs(x)) * math.pi)
            y += 0.0042 * t_chk
            x += (0.0022 if x > 0 else -0.0022) * t_chk
        # Shorter, softer cute nose
        if 1.622 <= z <= 1.668 and abs(x) < 0.024 and y > 0.138:
            t_n = math.sin(smoothstep(1.622, 1.668, z) * math.pi)
            x *= (1.0 - 0.12 * t_n)
            y -= 0.0020 * t_n * (1.0 - abs(x) / 0.024)
        # Slightly larger bright expressive boy eye opening (vertical lid aperture)
        if 1.655 <= z <= 1.682 and y > 0.120 and 0.014 < abs(x) < 0.048:
            ec_z = 1.6673
            dz = z - ec_z
            z = ec_z + dz * 1.07
        x, y, z = deform_boy_head_pt(Vector((x, y, z)))
        v.co = Vector((x, y, z))
    sk.data.update()

    # Apply matching youthful head transform + subtle larger eyes to eyeballs & 3D lashes!
    for obj in (ey, la):
        for v in obj.data.vertices:
            x, y, z = v.co.x, v.co.y, v.co.z
            ec_x = -0.0291 if x < 0 else 0.0291
            ec = Vector((ec_x, 0.1350, 1.6673))
            dp = Vector((x, y, z)) - ec
            dp *= 1.06
            p = ec + dp
            x, y, z = deform_boy_head_pt(p)
            v.co = Vector((x, y, z))
        obj.data.update()

    # Smooth youthful bare knees & calves (z = 0.21..0.64) so schoolboy shorts + white socks meet cleanly!
    boy_legs = build_bare_lower_legs("boy_legs", [
        (0.210, 0.038, 0.040, -0.002),
        (0.300, 0.044, 0.047, -0.005),
        (0.390, 0.048, 0.051, -0.006),
        (0.475, 0.046, 0.049, -0.002),
        (0.535, 0.048, 0.052,  0.003),  # knee cap
        (0.600, 0.054, 0.058,  0.002),
        (0.655, 0.060, 0.064,  0.000),
    ], is_boy=True)

    return pack_body_with_eyes_and_lashes(sk, ey, la, "skin_boy", extra_parts=boy_legs)


def sculpt_female_skin(skin_base, eyes_base, lashes_base):
    """Beautiful Fair North Indian Woman: delicate sculpted oval/heart jawline, refined straight nose,
    high graceful cheekbones, expressive almond eyes + fuller 3D lashes, slender neck/arms & ankles."""
    sk = duplicate_obj(skin_base, "sk_fem")
    ey = duplicate_obj(eyes_base, "ey_fem")
    la = build_double_sided_lashes(lashes_base, "la_fem", feminine=True)
    for v in sk.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Graceful oval/heart feminine jawline & delicate softer chin
        if 1.545 <= z <= 1.655 and y > 0.0:
            t_jaw = math.sin(smoothstep(1.545, 1.655, z) * math.pi)
            x *= (1.0 - 0.115 * t_jaw)
            if z < 1.582 and y > 0.105:
                y -= 0.0018 * smoothstep(1.582, 1.552, z)
                x *= (1.0 - 0.06 * smoothstep(1.582, 1.552, z))
        # Soft sculpted high feminine cheekbones
        if 1.620 <= z <= 1.672 and y > 0.065 and 0.018 < abs(x) < 0.068:
            t_chk = math.sin(smoothstep(1.620, 1.672, z) * math.pi) * math.sin(smoothstep(0.018, 0.068, abs(x)) * math.pi)
            y += 0.0036 * t_chk
        # Refined delicate straight North Indian nose (sleeker bridge & wings)
        if 1.622 <= z <= 1.674 and abs(x) < 0.025 and y > 0.134:
            t_n = math.sin(smoothstep(1.622, 1.674, z) * math.pi)
            x *= (1.0 - 0.145 * t_n)
            if z < 1.644:
                y -= 0.0010 * (1.0 - abs(x) / 0.025)
        # Slightly fuller graceful feminine lips
        if 1.592 <= z <= 1.615 and abs(x) < 0.026 and y > 0.135:
            t_lp = math.sin(smoothstep(1.592, 1.615, z) * math.pi) * (1.0 - abs(x) / 0.026)
            y += 0.0018 * t_lp
        # Expressive slightly larger feminine almond eyes (gentle upper-lid arch)
        if 1.654 <= z <= 1.682 and y > 0.120 and 0.014 < abs(x) < 0.048:
            ec_z = 1.6673
            dz = z - ec_z
            z = ec_z + dz * 1.055
        # Graceful slender neck
        if 1.46 <= z <= 1.59 and abs(x) < 0.085:
            t_nk = math.sin(smoothstep(1.46, 1.59, z) * math.pi)
            x *= (1.0 - 0.115 * t_nk)
            y *= (1.0 - 0.060 * t_nk)
        # Slender feminine arms, wrists & hands
        if abs(x) > 0.145 and 0.76 <= z <= 1.38:
            cx = -0.2067 if x < 0 else 0.2067
            cy = 0.0264
            x = cx + (x - cx) * 0.87
            y = cy + (y - cy) * 0.87
        v.co = Vector((x, y, z))
    sk.data.update()

    # Subtle matching eye scale for expressive feminine almond eyes
    for obj in (ey, la):
        for v in obj.data.vertices:
            x, y, z = v.co.x, v.co.y, v.co.z
            ec_x = -0.0291 if x < 0 else 0.0291
            ec = Vector((ec_x, 0.1350, 1.6673))
            dp = Vector((x, y, z)) - ec
            dp *= 1.04
            v.co = ec + dp
        obj.data.update()

    # Slender graceful fair lower calves & ankles (z = 0.05..0.52) for modest daytime midi dresses!
    fem_legs = build_bare_lower_legs("fem_legs", [
        (0.050, 0.035, 0.038,  0.002),
        (0.110, 0.034, 0.037, -0.002),  # slender ankle
        (0.210, 0.040, 0.043, -0.004),
        (0.320, 0.048, 0.051, -0.007),  # graceful calf contour
        (0.420, 0.045, 0.048, -0.004),
        (0.515, 0.044, 0.047,  0.002),
    ], is_boy=False)

    return pack_body_with_eyes_and_lashes(sk, ey, la, "skin_female", extra_parts=fem_legs)


# --------------------------------------------------------------------------- 4. Procedural cloth loft helpers
def eval_catmull(pts, n_out):
    res = []
    m = len(pts)
    for i in range(n_out):
        s = (i / (n_out - 1)) * (m - 1)
        k = min(m - 2, int(s))
        t = s - k
        p0, p1 = Vector(pts[max(0, k - 1)]), Vector(pts[k])
        p2, p3 = Vector(pts[k + 1]), Vector(pts[min(m - 1, k + 2)])
        t2, t3 = t * t, t * t * t
        res.append(0.5 * ((2.0 * p1) + (-p0 + p2) * t + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2 + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3))
    return res


def make_skirt_mesh(name, rings, segs=44, pleat_fn=None, col_fn=None, add_hem_lip=True):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    ring_verts = []
    for ri, (z, rx, ry, cy, v_uv) in enumerate(rings):
        row = []
        for s in range(segs):
            a = (s / segs) * math.pi * 2.0
            ca, sa = math.cos(a), math.sin(a)
            dr = pleat_fn(a, ri / max(1, len(rings) - 1), z) if pleat_fn else 0.0
            row.append(bm.verts.new((ca * (rx + dr), cy + sa * (ry + dr), z)))
        ring_verts.append((row, v_uv))

    bm.verts.ensure_lookup_table()
    for ri in range(len(ring_verts) - 1):
        row0, v0 = ring_verts[ri]
        row1, v1 = ring_verts[ri + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            f = bm.faces.new((row0[s], row0[sn], row1[sn], row1[s]))
            f.loops[0][uv_layer].uv = (s / segs, v0)
            f.loops[1][uv_layer].uv = ((s + 1) / segs, v0)
            f.loops[2][uv_layer].uv = ((s + 1) / segs, v1)
            f.loops[3][uv_layer].uv = (s / segs, v1)
            f.smooth = True

    if add_hem_lip:
        bot_row, _ = ring_verts[0]
        inner_row = [bm.verts.new((v.co.x * 0.90, v.co.y * 0.90, v.co.z + 0.022)) for v in bot_row]
        for s in range(segs):
            sn = (s + 1) % segs
            f = bm.faces.new((bot_row[sn], bot_row[s], inner_row[s], inner_row[sn]))
            for l in f.loops:
                l[uv_layer].uv = (0.5, 0.02)
            f.smooth = True

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if col_fn:
        set_vcol(mesh, col_fn)
    return obj


def make_cloth_ribbon(name, spine_pts, width_fn, normal_fn, v_segs=10, pleat_amp=0.0045, col_fn=None):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    n_u = len(spine_pts)
    grid = []
    for ui in range(n_u):
        u = ui / max(1, n_u - 1)
        p = Vector(spine_pts[ui])
        if ui == 0:
            tang = (Vector(spine_pts[1]) - p).normalized()
        elif ui == n_u - 1:
            tang = (p - Vector(spine_pts[ui - 1])).normalized()
        else:
            tang = (Vector(spine_pts[ui + 1]) - Vector(spine_pts[ui - 1])).normalized()
        nrm = Vector(normal_fn(u, p)).normalized()
        side = tang.cross(nrm)
        if side.length < 1e-5:
            side = Vector((1, 0, 0))
        side.normalize()
        nrm = side.cross(tang).normalized()
        half_w = width_fn(u) * 0.5
        row = []
        for vi in range(v_segs + 1):
            v = vi / v_segs
            sv = (v - 0.5) * 2.0
            pleat = math.sin(v * math.pi * 6.0) * pleat_amp * (0.4 + 0.6 * math.sin(u * math.pi))
            curl = -0.003 * (sv * sv)
            row.append(bm.verts.new(p + side * (sv * half_w) + nrm * (pleat + curl)))
        grid.append((row, u))

    for ui in range(n_u - 1):
        r0, u0 = grid[ui]
        r1, u1 = grid[ui + 1]
        for vi in range(v_segs):
            v0, v1 = vi / v_segs, (vi + 1) / v_segs
            f = bm.faces.new((r0[vi], r1[vi], r1[vi + 1], r0[vi + 1]))
            f.loops[0][uv_layer].uv = (u0, v0)
            f.loops[1][uv_layer].uv = (u1, v0)
            f.loops[2][uv_layer].uv = (u1, v1)
            f.loops[3][uv_layer].uv = (u0, v1)
            f.smooth = True

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if col_fn:
        set_vcol(mesh, col_fn)
    return obj


def make_ellipsoid_part(bm, uv_l, center, radii, u_segs=14, v_segs=10, rot_euler=(0, 0, 0)):
    mat = Matrix.Translation(Vector(center)) @ Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    grid = []
    for vi in range(v_segs + 1):
        phi = (vi / v_segs) * math.pi
        sp, cp = math.sin(phi), math.cos(phi)
        row = []
        for ui in range(u_segs):
            th = (ui / u_segs) * math.pi * 2.0
            p = Vector((math.cos(th) * sp * radii[0], math.sin(th) * sp * radii[1], cp * radii[2]))
            row.append(bm.verts.new(mat @ p))
        grid.append(row)
    faces = []
    for vi in range(v_segs):
        for ui in range(u_segs):
            un = (ui + 1) % u_segs
            v0, v1, v2, v3 = grid[vi][ui], grid[vi][un], grid[vi + 1][un], grid[vi + 1][ui]
            if vi == 0:
                f = bm.faces.new((v0, v3, v2))
            elif vi == v_segs - 1:
                f = bm.faces.new((v0, v3, v1))
            else:
                f = bm.faces.new((v0, v3, v2, v1))
            for l in f.loops:
                l[uv_l].uv = (ui / u_segs, vi / v_segs)
            f.smooth = True
            faces.append(f)
    return faces


def make_rounded_box_obj(name, center, half_ext, bevel=0.028, col_rgb=(0.0, 1.0, 0.0), bone="spine2"):
    """Build a crisp rounded-bevel solid (e.g. sleek compact school backpack)."""
    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new("UVMap")
    bmesh.ops.create_cube(bm, size=2.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * half_ext[0], v.co.y * half_ext[1], v.co.z * half_ext[2]))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=3, affect='EDGES', clamp_overlap=True)
    for v in bm.verts:
        v.co += Vector(center)
    for f in bm.faces:
        f.smooth = True
        for l in f.loops:
            l[uv_l].uv = ((l.vert.co.x + 0.2) * 2.5, (l.vert.co.z - 1.0) * 2.5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    set_vcol(mesh, lambda co, uv, vi: col_rgb)
    assign_single_bone_weights(obj, bone)
    return obj


def build_tailored_sleeves(prefix, s_rings, skin_base, bone_pts, cuff_z_cut, col_fn, shoulder_scale_x=1.0):
    """Build smooth tailored sleeves centered along exact MakeHuman uarm->farm->hand bone axes,
    with 100% pure arm-only analytical skinning (ZERO torso/spine weight leakage or elbow webbing!)."""
    sleeves = []
    for side_name, sgn in [("L", -1.0), ("R", 1.0)]:
        p_sh = Vector(bone_pts[f"uarm{side_name}"])
        p_el = Vector(bone_pts[f"farm{side_name}"])
        p_wr = Vector(bone_pts[f"hand{side_name}"])
        arm_col = duplicate_obj(skin_base, f"{prefix}_armcol_{side_name}")
        bm_c = bmesh.new()
        bm_c.from_mesh(arm_col.data)
        kill_v = [v for v in bm_c.verts if not (v.co.x * sgn > 0.142 and 0.84 < v.co.z < 1.48)]
        if kill_v:
            bmesh.ops.delete(bm_c, geom=kill_v, context='VERTS')
        bm_c.to_mesh(arm_col.data)
        bm_c.free()
        arm_col.data.update()

        bm = bmesh.new()
        uv_l = bm.loops.layers.uv.new("UVMap")
        segs = 20
        rows = []
        for ri, (sz, rx, ry) in enumerate(s_rings):
            if sz >= p_el.z:
                t = max(0.0, min(1.0, (sz - p_el.z) / max(1e-4, p_sh.z - p_el.z)))
                cx = (p_el.x + (p_sh.x - p_el.x) * t) * shoulder_scale_x
                cy = p_el.y + (p_sh.y - p_el.y) * t
            else:
                t = max(0.0, min(1.0, (p_el.z - sz) / max(1e-4, p_el.z - p_wr.z)))
                cx = (p_el.x + (p_wr.x - p_el.x) * t) * shoulder_scale_x
                cy = p_el.y + (p_wr.y - p_el.y) * t
            row = []
            for s in range(segs):
                a = (s / segs) * math.pi * 2.0
                row.append(bm.verts.new((cx + math.cos(a) * rx, cy + math.sin(a) * ry, sz)))
            rows.append((row, ri / max(1, len(s_rings) - 1)))
        for ri in range(len(rows) - 1):
            r0, v0 = rows[ri]
            r1, v1 = rows[ri + 1]
            for s in range(segs):
                sn = (s + 1) % segs
                f = bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
                f.loops[0][uv_l].uv = (s / segs, v0)
                f.loops[1][uv_l].uv = ((s + 1) / segs, v0)
                f.loops[2][uv_l].uv = ((s + 1) / segs, v1)
                f.loops[3][uv_l].uv = (s / segs, v1)
                f.smooth = True
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        sm = bpy.data.meshes.new(f"{prefix}_slv_{side_name}")
        bm.to_mesh(sm)
        bm.free()
        so = bpy.data.objects.new(f"{prefix}_slv_{side_name}", sm)
        bpy.context.collection.objects.link(so)
        set_vcol(sm, lambda co, uv, vi: col_fn(co, cuff_z_cut))
        if len(arm_col.data.polygons) > 0:
            # Generous forearm/elbow clearance (0.0155) for zero seated-elbow skin poke, sleek tailored shoulder cap (z > 1.31)!
            push_mesh_outside_colliders(so, [arm_col], min_clearance=0.0155, smooth_iters=2)
            for v in so.data.vertices:
                if v.co.z > 1.31:
                    t_sh = smoothstep(1.31, 1.41, v.co.z)
                    cx = p_sh.x * shoulder_scale_x
                    v.co.x = cx + (v.co.x - cx) * (1.0 - 0.13 * t_sh)
                    v.co.y = p_sh.y + (v.co.y - p_sh.y) * (1.0 - 0.10 * t_sh)
            so.data.update()
        bpy.data.objects.remove(arm_col, do_unlink=True)

        for bn in BONES:
            so.vertex_groups.new(name=bn)
        bi_u = BI[f"uarm{side_name}"]
        bi_f = BI[f"farm{side_name}"]
        for v in so.data.vertices:
            t_farm = smoothstep(p_el.z + 0.050, p_el.z - 0.050, v.co.z)
            w_u = 1.0 - t_farm
            w_f = t_farm
            if w_u > 1e-4:
                so.vertex_groups[bi_u].add([v.index], w_u, 'REPLACE')
            if w_f > 1e-4:
                so.vertex_groups[bi_f].add([v.index], w_f, 'REPLACE')
        sleeves.append(so)
    return sleeves


def apply_cyl_uv(obj, z0, z1):
    if not obj.data.uv_layers:
        obj.data.uv_layers.new(name="UVMap")
    uv_d = obj.data.uv_layers[0].data
    for poly in obj.data.polygons:
        for li in poly.loop_indices:
            co = obj.data.vertices[obj.data.loops[li].vertex_index].co
            uv_d[li].uv = (((math.atan2(co.y, co.x) / (2.0 * math.pi)) + 0.5) * 2.0, smoothstep(z0, z1, co.z))


def smooth_tuck_base_sleeves(obj, z_top=1.39, z_bot=1.20, inner_x=0.155, shrink=0.80):
    """Tuck MakeHuman's original T-shirt short sleeves slightly inward below the deltoid so
    our pure arm-only tailored sleeves form ONE continuous, seamless sleeve with ZERO bicep ridge!"""
    for v in obj.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        if abs(x) > inner_x and z < z_top:
            t = smoothstep(z_top, z_bot, z) * smoothstep(inner_x, inner_x + 0.032, abs(x))
            cx = -0.2067 if x < 0 else 0.2067
            cy = 0.0264
            s = 1.0 - (1.0 - shrink) * t
            v.co = Vector((cx + (x - cx) * s, cy + (y - cy) * s, z))
    obj.data.update()


def shape_feminine_torso(obj, slim_shoulders=True):
    """Sculpt MakeHuman's male tee base into a graceful, slender feminine upper torso & shoulder line."""
    for v in obj.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        t_waist = math.exp(-((z - 1.11) / 0.115) ** 2)
        if abs(x) < 0.165:
            x *= (1.0 - 0.11 * t_waist)
            y *= (1.0 - 0.06 * t_waist)
        if slim_shoulders and z > 1.24 and abs(x) > 0.095:
            t_sh = smoothstep(1.24, 1.44, z) * smoothstep(0.095, 0.21, abs(x))
            x *= (1.0 - 0.105 * t_sh)
            z -= 0.010 * t_sh * smoothstep(0.135, 0.22, abs(x))
        t_bust = math.exp(-((z - 1.31) / 0.075) ** 2) * smoothstep(0.02, 0.11, y)
        y += 0.021 * t_bust * (0.65 + 0.35 * math.exp(-((abs(x) - 0.072) / 0.055) ** 2))
        v.co = Vector((x, y, z))
    obj.data.update()


# --------------------------------------------------------------------------- 5. Sculpt All 9 Modern & Festive Outfits!
def build_choli(shirt_base, name, subtle_trim=True):
    choli = duplicate_obj(shirt_base, name)
    decimate_preserving_uv_weights(choli, 0.30)
    bisect_clip_below_z(choli, 1.015)
    shape_feminine_torso(choli, slim_shoulders=True)
    apply_cyl_uv(choli, 1.01, 1.54)
    set_vcol(choli.data, lambda co, uv, vi: (
        (0.0, 0.45, 0.55) if (subtle_trim and abs(co.x) > 0.175 and co.z < 1.265)
        else (0.0, 1.0, 0.0)
    ))
    return choli


def build_saree_garment(shirt_base, shoes_base):
    """Outfit 1: Elegant Sober Modern Designer Saree (modest blouse, sleek drape, narrow antique-gold border)."""
    choli = build_choli(shirt_base, "saree_choli", subtle_trim=True)

    skirt_rings = []
    n_rings = 18
    for i in range(n_rings):
        t = i / (n_rings - 1)
        z = 0.042 + t * (1.060 - 0.042)
        hip_curve = math.exp(-((t - 0.80) / 0.16) ** 2) * 0.032
        hem_flare = (1.0 - smoothstep(0.0, 0.45, t)) * 0.040
        waist_tuck = smoothstep(0.88, 1.0, t) * 0.012
        rx = 0.148 + hip_curve + hem_flare - waist_tuck
        ry = 0.114 + hip_curve * 0.80 + hem_flare * 0.88 - waist_tuck * 0.8
        cy = 0.008 - 0.010 * smoothstep(0.6, 0.95, t)
        skirt_rings.append((z, rx, ry, cy, t))

    def saree_pleat(a, t, z):
        front = smoothstep(0.25, 0.92, math.sin(a))
        pleat = math.cos(a * 16.0) * 0.009 * front * (1.0 - 0.35 * smoothstep(0.84, 1.0, t))
        back = smoothstep(0.25, 0.92, -math.sin(a)) * math.cos(a * 10.0) * 0.003
        return pleat + back

    def saree_col(co, uv, vi):
        if co.z < 0.125:
            return (0.28, 0.0, 0.72)
        return (1.0, 0.0, 0.0)

    skirt = make_skirt_mesh("saree_skirt", skirt_rings, segs=44, pleat_fn=saree_pleat, col_fn=saree_col)
    assign_skirt_weights(skirt)

    pallu_ctrl = [
        ( 0.162,  0.045, 1.03),
        ( 0.118,  0.145, 1.12),
        ( 0.032,  0.178, 1.24),
        (-0.066,  0.180, 1.35),
        (-0.128,  0.146, 1.46),
        (-0.140,  0.060, 1.540),
        (-0.134, -0.055, 1.515),
        (-0.126, -0.126, 1.36),
        (-0.120, -0.146, 1.18),
        (-0.114, -0.158, 0.98),
        (-0.108, -0.170, 0.80),
    ]
    pallu_pts = eval_catmull(pallu_ctrl, 28)

    def pallu_normal(u, p):
        if u < 0.46:
            return Vector((p.x * 0.35, 1.0, 0.16))
        if u < 0.58:
            return Vector((-0.20, 0.22, 1.0))
        return Vector((-0.22, -1.0, 0.05))

    def pallu_width(u):
        sh = math.exp(-((u - 0.52) / 0.15) ** 2)
        return 0.205 - 0.075 * sh + 0.020 * smoothstep(0.75, 1.0, u)

    def pallu_col(co, uv, vi):
        u, v = uv[0], uv[1]
        if v < 0.09 or v > 0.91 or u > 0.88:
            return (0.28, 0.0, 0.72)
        return (1.0, 0.0, 0.0)

    pallu = make_cloth_ribbon("saree_pallu", pallu_pts, pallu_width, pallu_normal, v_segs=10, pleat_amp=0.004, col_fn=pallu_col)
    push_mesh_outside_colliders(pallu, [choli, skirt], min_clearance=0.011, smooth_iters=2)
    transfer_weights_from_sources(pallu, [choli, skirt])

    sandals = duplicate_obj(shoes_base, "saree_sandals")
    decimate_preserving_uv_weights(sandals, 0.30)
    for v in sandals.data.vertices:
        if v.co.z > 0.040:
            v.co.z = 0.040 + (v.co.z - 0.040) * 0.38
    sandals.data.update()
    set_vcol(sandals.data, lambda co, uv, vi: (0.0, 0.0, 0.0))

    return join_objects([choli, skirt, pallu, sandals], "garment_saree")


def build_kurti_jeans_garment(shirt_base, joggers_base, shoes_base, skin_fem, bone_pts):
    """Outfit 2: Modern Stylish Young Indian Woman — Sober Contemporary Kurti (3/4 sleeves) + Slim Jeans."""
    kurti_top = duplicate_obj(shirt_base, "kurti_top")
    decimate_preserving_uv_weights(kurti_top, 0.28)
    bisect_clip_below_z(kurti_top, 0.96)
    shape_feminine_torso(kurti_top, slim_shoulders=True)
    smooth_tuck_base_sleeves(kurti_top, z_top=1.39, z_bot=1.22, inner_x=0.148, shrink=0.72)
    apply_cyl_uv(kurti_top, 0.68, 1.54)
    # Clean solid primary kurti bodice (eliminates blurry interpolated chest triangles on decimated tee!)
    set_vcol(kurti_top.data, lambda co, uv, vi: (1.0, 0.0, 0.0))

    slv_rings = [
        (1.070, 0.046, 0.044),
        (1.135, 0.050, 0.048),
        (1.200, 0.055, 0.053),
        (1.270, 0.058, 0.056),
        (1.345, 0.060, 0.058),
        (1.405, 0.052, 0.050),
    ]
    sleeves = build_tailored_sleeves(
        "kurti", slv_rings, skin_fem, bone_pts, 1.095,
        lambda co, cz: (0.35, 0.0, 0.65) if co.z < cz else (1.0, 0.0, 0.0),
        shoulder_scale_x=0.93,
    )

    k_rings = [
        (0.665, 0.210, 0.154, 0.004, 0.00),
        (0.755, 0.198, 0.144, 0.004, 0.25),
        (0.845, 0.186, 0.136, 0.004, 0.52),
        (0.945, 0.170, 0.126, 0.005, 0.78),
        (1.035, 0.150, 0.114, 0.005, 1.00),
    ]
    kurti_skirt = make_skirt_mesh(
        "kurti_skirt", k_rings, segs=36,
        pleat_fn=lambda a, t, z: math.cos(a * 8.0) * 0.004 * (1.0 - t),
        col_fn=lambda co, uv, vi: (0.35, 0.0, 0.65) if co.z < 0.695 else (1.0, 0.0, 0.0),
    )
    assign_skirt_weights(kurti_skirt, waist_z=1.03, hip_z=0.95, knee_z=0.55, ankle_z=0.10)

    jeans = duplicate_obj(joggers_base, "kurti_jeans")
    decimate_preserving_uv_weights(jeans, 0.28)
    for v in jeans.data.vertices:
        if v.co.z > 0.66:
            t_in = smoothstep(0.66, 0.78, v.co.z)
            v.co.x *= (1.0 - 0.14 * t_in)
            v.co.y *= (1.0 - 0.14 * t_in)
        if v.co.z < 0.16:
            v.co.z = 0.055 + (v.co.z - 0.11) * 1.45
        cx = -0.1089 if v.co.x < 0 else 0.1089
        # Keep slim jeans cleanly outside skin_female's slender calves (0.048 m)
        taper = 0.89 + 0.09 * smoothstep(0.10, 0.55, v.co.z)
        v.co.x = cx + (v.co.x - cx) * taper
        v.co.y *= taper
    jeans.data.update()
    set_vcol(jeans.data, lambda co, uv, vi: (0.0, 1.0, 0.0))

    flats = duplicate_obj(shoes_base, "kurti_flats")
    decimate_preserving_uv_weights(flats, 0.30)
    for v in flats.data.vertices:
        if v.co.z > 0.042:
            v.co.z = 0.042 + (v.co.z - 0.042) * 0.42
    flats.data.update()
    set_vcol(flats.data, lambda co, uv, vi: (0.0, 0.0, 0.0))

    return join_objects([kurti_top, *sleeves, kurti_skirt, jeans, flats], "garment_kurti_jeans")


def build_sober_dress_garment(shirt_base, shoes_base, skin_fem, bone_pts):
    """Outfit 3 (NEW!): Fair Graceful Sober Woman — Modest Tailored Daytime Midi Linen A-Line Dress + Flats."""
    bodice = duplicate_obj(shirt_base, "sd_bodice")
    decimate_preserving_uv_weights(bodice, 0.28)
    bisect_clip_below_z(bodice, 0.99)
    shape_feminine_torso(bodice, slim_shoulders=True)
    smooth_tuck_base_sleeves(bodice, z_top=1.39, z_bot=1.22, inner_x=0.148, shrink=0.72)
    apply_cyl_uv(bodice, 0.40, 1.54)
    set_vcol(bodice.data, lambda co, uv, vi: (1.0, 0.0, 0.0))

    # Graceful 3/4 linen sleeves (seamless from deltoid to forearm, pure arm-only analytical skinning!)
    slv_rings = [
        (1.095, 0.046, 0.044),
        (1.155, 0.050, 0.048),
        (1.220, 0.055, 0.053),
        (1.285, 0.058, 0.056),
        (1.350, 0.060, 0.058),
        (1.405, 0.052, 0.050),
    ]
    sleeves = build_tailored_sleeves(
        "sd", slv_rings, skin_fem, bone_pts, 1.115,
        lambda co, cz: (0.0, 1.0, 0.0) if co.z < cz else (1.0, 0.0, 0.0),
        shoulder_scale_x=0.93,
    )

    # Subtle tailored tonal waist sash ribbon (z = 1.005..1.055, channel G = soft accent!)
    sash_rings = [
        (1.002, 0.155, 0.120, 0.004, 0.0),
        (1.028, 0.153, 0.118, 0.004, 0.5),
        (1.054, 0.152, 0.117, 0.004, 1.0),
    ]
    sash = make_skirt_mesh("sd_sash", sash_rings, segs=36, col_fn=lambda co, uv, vi: (0.0, 1.0, 0.0), add_hem_lip=False)
    assign_single_bone_weights(sash, "hips")

    # Graceful modest A-line midi skirt (z = 0.39..1.04 — cleanly below knees, revealing slender fair calves/ankles!)
    m_rings = []
    n_r = 14
    for i in range(n_r):
        t = i / (n_r - 1)
        z = 0.390 + t * (1.045 - 0.390)
        flare = math.pow(1.0 - t, 1.25)
        rx = 0.150 + 0.145 * flare
        ry = 0.116 + 0.128 * flare
        cy = 0.004 - 0.008 * smoothstep(0.6, 1.0, t)
        m_rings.append((z, rx, ry, cy, t))
    midi_skirt = make_skirt_mesh(
        "sd_skirt", m_rings, segs=44,
        pleat_fn=lambda a, t, z: math.cos(a * 10.0) * (0.003 + 0.012 * math.pow(1.0 - t, 1.2)),
        col_fn=lambda co, uv, vi: (0.25, 0.75, 0.0) if co.z < 0.425 else (1.0, 0.0, 0.0),
    )
    assign_skirt_weights(midi_skirt, waist_z=1.04, hip_z=0.95, knee_z=0.535, ankle_z=0.38)

    flats = duplicate_obj(shoes_base, "sd_flats")
    decimate_preserving_uv_weights(flats, 0.30)
    for v in flats.data.vertices:
        if v.co.z > 0.040:
            v.co.z = 0.040 + (v.co.z - 0.040) * 0.38
    flats.data.update()
    set_vcol(flats.data, lambda co, uv, vi: (0.0, 0.0, 0.0))

    return join_objects([bodice, *sleeves, sash, midi_skirt, flats], "garment_sober_dress")


def build_lehenga_garment(shirt_base, shoes_base):
    """Outfit 4: Refined Contemporary Designer Lehenga-Choli + Soft Modern Dupatta."""
    choli = build_choli(shirt_base, "leh_choli", subtle_trim=True)

    rings = []
    n_rings = 18
    for i in range(n_rings):
        t = i / (n_rings - 1)
        z = 0.040 + t * (1.072 - 0.040)
        flare = math.pow(1.0 - t, 1.42)
        rx = 0.150 + 0.188 * flare
        ry = 0.116 + 0.180 * flare
        cy = 0.005 - 0.010 * smoothstep(0.65, 1.0, t)
        rings.append((z, rx, ry, cy, t))

    def leh_pleat(a, t, z):
        amp = 0.004 + 0.020 * math.pow(1.0 - t, 1.15)
        return (math.cos(a * 14.0) * 0.72 + math.sin(a * 7.0 + 0.4) * 0.28) * amp

    def leh_col(co, uv, vi):
        if co.z < 0.145:
            return (0.25, 0.0, 0.75)
        if co.z > 1.042:
            return (0.35, 0.0, 0.65)
        return (1.0, 0.0, 0.0)

    skirt = make_skirt_mesh("leh_skirt", rings, segs=48, pleat_fn=leh_pleat, col_fn=leh_col)
    assign_skirt_weights(skirt)

    dup_ctrl = [
        (-0.130, -0.142, 0.98),
        (-0.136, -0.102, 1.32),
        (-0.138, -0.040, 1.502),
        (-0.140,  0.046, 1.532),
        (-0.132,  0.150, 1.38),
        (-0.060,  0.186, 1.17),
        ( 0.060,  0.186, 1.12),
        ( 0.166,  0.152, 1.18),
        ( 0.228,  0.065, 1.19),
        ( 0.242, -0.025, 1.02),
        ( 0.244, -0.045, 0.84),
    ]
    dup_pts = eval_catmull(dup_ctrl, 26)

    def dup_nrm(u, p):
        if u < 0.24:
            return Vector((-0.25, -1.0, 0.08))
        if u < 0.36:
            return Vector((-0.25, 0.15, 1.0))
        if u < 0.72:
            return Vector((p.x * 0.30, 1.0, 0.12))
        return Vector((1.0, 0.22, 0.05))

    def dup_w(u):
        sh = math.exp(-((u - 0.30) / 0.12) ** 2)
        return 0.165 - 0.058 * sh

    def dup_col(co, uv, vi):
        u, v = uv[0], uv[1]
        if v < 0.09 or v > 0.91 or u < 0.06 or u > 0.93:
            return (0.0, 0.35, 0.65)
        return (0.0, 1.0, 0.0)

    dupatta = make_cloth_ribbon("leh_dupatta", dup_pts, dup_w, dup_nrm, v_segs=8, pleat_amp=0.004, col_fn=dup_col)
    push_mesh_outside_colliders(dupatta, [choli, skirt], min_clearance=0.011, smooth_iters=2)
    transfer_weights_from_sources(dupatta, [choli, skirt])

    sandals = duplicate_obj(shoes_base, "leh_sandals")
    decimate_preserving_uv_weights(sandals, 0.30)
    for v in sandals.data.vertices:
        if v.co.z > 0.040:
            v.co.z = 0.040 + (v.co.z - 0.040) * 0.38
    sandals.data.update()
    set_vcol(sandals.data, lambda co, uv, vi: (0.0, 0.0, 0.0))

    return join_objects([choli, skirt, dupatta, sandals], "garment_lehenga")


def build_kurta_pyjama_garment(shirt_base, joggers_base, shoes_base, skin_base, bone_pts):
    """Outfit 5: Clean Modern Affluent Men's & Boys' Kurta-Pyjama + Leather Loafers."""
    kurta_top = duplicate_obj(shirt_base, "kp_top")
    decimate_preserving_uv_weights(kurta_top, 0.28)
    bisect_clip_below_z(kurta_top, 0.93)
    smooth_tuck_base_sleeves(kurta_top, z_top=1.39, z_bot=1.22, inner_x=0.162, shrink=0.74)
    apply_cyl_uv(kurta_top, 0.68, 1.56)
    # Clean crisp solid kurta chest + subtle collar trim (zero blurry chest smudge!)
    set_vcol(kurta_top.data, lambda co, uv, vi: (
        (0.55, 0.0, 0.45) if co.z > 1.515 else (1.0, 0.0, 0.0)
    ))

    collar_rings = [
        (1.502, 0.079, 0.083, 0.028, 0.0),
        (1.532, 0.074, 0.079, 0.032, 0.5),
        (1.556, 0.072, 0.076, 0.034, 1.0),
    ]
    collar = make_skirt_mesh("kp_collar", collar_rings, segs=22, col_fn=lambda co, uv, vi: (0.72, 0.0, 0.28), add_hem_lip=False)
    assign_single_bone_weights(collar, "neck")

    slv_rings = [
        (0.955, 0.050, 0.048),
        (1.025, 0.055, 0.053),
        (1.105, 0.062, 0.060),
        (1.190, 0.066, 0.064),
        (1.275, 0.069, 0.067),
        (1.355, 0.068, 0.066),
        (1.410, 0.058, 0.056),
    ]
    sleeves = build_tailored_sleeves(
        "kp", slv_rings, skin_base, bone_pts, 0.975,
        lambda co, cz: (0.65, 0.0, 0.35) if co.z < cz else (1.0, 0.0, 0.0),
    )

    k_rings = [
        (0.680, 0.196, 0.152, 0.002, 0.00),
        (0.760, 0.192, 0.147, 0.002, 0.24),
        (0.850, 0.187, 0.142, 0.003, 0.50),
        (0.945, 0.181, 0.135, 0.002, 0.78),
        (1.030, 0.173, 0.127, 0.002, 1.00),
    ]
    kurta_skirt = make_skirt_mesh(
        "kp_skirt", k_rings, segs=34,
        pleat_fn=lambda a, t, z: math.cos(a * 6.0) * 0.003 * (1.0 - t),
        col_fn=lambda co, uv, vi: (1.0, 0.0, 0.0),
    )
    assign_skirt_weights(kurta_skirt, waist_z=1.03, hip_z=0.95, knee_z=0.55, ankle_z=0.10)

    pyjama = duplicate_obj(joggers_base, "kp_pyjama")
    decimate_preserving_uv_weights(pyjama, 0.28)
    for v in pyjama.data.vertices:
        if v.co.z > 0.67:
            t_in = smoothstep(0.67, 0.78, v.co.z)
            v.co.x *= (1.0 - 0.14 * t_in)
            v.co.y *= (1.0 - 0.14 * t_in)
        if v.co.z < 0.45:
            cx = -0.1089 if v.co.x < 0 else 0.1089
            taper = 0.90 + 0.08 * smoothstep(0.12, 0.45, v.co.z)
            v.co.x = cx + (v.co.x - cx) * taper
            v.co.y *= taper
    pyjama.data.update()
    set_vcol(pyjama.data, lambda co, uv, vi: (0.0, 0.0, 0.0))

    loafers = duplicate_obj(shoes_base, "kp_loafers")
    decimate_preserving_uv_weights(loafers, 0.30)
    set_vcol(loafers.data, lambda co, uv, vi: (0.0, 1.0, 0.0))

    return join_objects([kurta_top, collar, *sleeves, kurta_skirt, pyjama, loafers], "garment_kurta_pyjama")


def build_modern_shirt_garment(shirt_base, joggers_base, shoes_base, skin_base, bone_pts):
    """Outfit 6: Handsome Young & Sober Men — Crisp Collared Linen/Oxford Shirt + Belt + Slim Chinos + Loafers."""
    shirt = duplicate_obj(shirt_base, "ms_shirt")
    decimate_preserving_uv_weights(shirt, 0.28)
    bisect_clip_below_z(shirt, 0.965)
    smooth_tuck_base_sleeves(shirt, z_top=1.39, z_bot=1.22, inner_x=0.162, shrink=0.74)
    apply_cyl_uv(shirt, 0.95, 1.55)
    set_vcol(shirt.data, lambda co, uv, vi: (1.0, 0.0, 0.0))

    collar_rings = [
        (1.498, 0.088, 0.090, 0.026, 0.0),
        (1.524, 0.081, 0.085, 0.030, 0.5),
        (1.544, 0.075, 0.079, 0.033, 1.0),
    ]
    collar = make_skirt_mesh("ms_collar", collar_rings, segs=22, col_fn=lambda co, uv, vi: (1.0, 0.0, 0.0), add_hem_lip=False)
    for v in collar.data.vertices:
        if v.co.y > 0.065 and abs(v.co.x) < 0.045:
            notch = math.exp(-((v.co.x) / 0.026) ** 2)
            v.co.z -= 0.038 * notch * smoothstep(1.50, 1.545, v.co.z)
    collar.data.update()
    assign_single_bone_weights(collar, "neck")

    slv_rings = [
        (1.060, 0.054, 0.052),
        (1.085, 0.058, 0.056),
        (1.140, 0.060, 0.058),
        (1.205, 0.065, 0.063),
        (1.280, 0.068, 0.066),
        (1.355, 0.067, 0.065),
        (1.410, 0.058, 0.056),
    ]
    sleeves = build_tailored_sleeves("ms", slv_rings, skin_base, bone_pts, 1.075, lambda co, cz: (1.0, 0.0, 0.0))

    belt_rings = [
        (0.956, 0.178, 0.132, 0.004, 0.0),
        (0.996, 0.175, 0.130, 0.004, 1.0),
    ]
    belt = make_skirt_mesh(
        "ms_belt", belt_rings, segs=28,
        col_fn=lambda co, uv, vi: (0.0, 0.0, 1.0) if (co.y > 0.105 and abs(co.x) < 0.022) else (0.0, 0.0, 0.0),
        add_hem_lip=False,
    )
    assign_single_bone_weights(belt, "hips")

    pants = duplicate_obj(joggers_base, "ms_pants")
    decimate_preserving_uv_weights(pants, 0.28)
    for v in pants.data.vertices:
        cx = -0.1089 if v.co.x < 0 else 0.1089
        taper = 0.88 + 0.10 * smoothstep(0.14, 0.55, v.co.z)
        v.co.x = cx + (v.co.x - cx) * taper
        v.co.y *= taper
    pants.data.update()
    set_vcol(pants.data, lambda co, uv, vi: (0.0, 1.0, 0.0))

    shoes = duplicate_obj(shoes_base, "ms_shoes")
    decimate_preserving_uv_weights(shoes, 0.30)
    set_vcol(shoes.data, lambda co, uv, vi: (0.0, 0.0, 0.0))

    return join_objects([shirt, collar, *sleeves, belt, pants, shoes], "garment_modern_shirt")


def build_sober_jacket_garment(shirt_base, joggers_base, shoes_base, skin_base, bone_pts):
    """Outfit 7 (NEW!): Dignified Sober Adult Man — Understated Tailored Linen Blazer / Smart Casual Jacket
    over crisp white collared shirt + sculpted lapels + pressed dark trousers + sleek dark loafers."""
    jkt_top = duplicate_obj(shirt_base, "sj_top")
    decimate_preserving_uv_weights(jkt_top, 0.28)
    bisect_clip_below_z(jkt_top, 0.94)
    smooth_tuck_base_sleeves(jkt_top, z_top=1.39, z_bot=1.22, inner_x=0.162, shrink=0.74)
    for v in jkt_top.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        x *= 1.028
        y *= 1.032
        v.co = Vector((x, y, z))
    jkt_top.data.update()
    apply_cyl_uv(jkt_top, 0.80, 1.56)
    # Crisp deep blazer V-opening showing white inner shirt (W) + subtle lapel edge & buttons (B)!
    def jkt_top_col(co, uv, vi):
        if co.y > 0.065 and co.z > 1.21:
            v_half_w = 0.010 + 0.068 * smoothstep(1.21, 1.51, co.z)
            if abs(co.x) < v_half_w:
                return (0.0, 0.0, 0.0)  # Crisp white/ivory inner shirt!
        if co.y > 0.095 and abs(co.x) < 0.012 and (1.09 < co.z < 1.12 or 1.19 < co.z < 1.22):
            return (0.0, 0.0, 1.0)      # Subtle understated horn blazer buttons
        if co.y > 0.092 and 0.048 < co.x < 0.105 and 1.325 < co.z < 1.345:
            return (0.0, 0.0, 0.0)      # Crisp folded white pocket square trim!
        return (1.0, 0.0, 0.0)
    set_vcol(jkt_top.data, jkt_top_col)

    # Sculpted Left & Right Tailored Blazer Lapels framing the crisp white shirt V!
    lapels = []
    for side_name, sgn in [("L", -1.0), ("R", 1.0)]:
        lp_ctrl = [
            (sgn * 0.012, 0.132, 1.215),
            (sgn * 0.045, 0.138, 1.320),
            (sgn * 0.072, 0.125, 1.425),
            (sgn * 0.076, 0.088, 1.500),
            (sgn * 0.062, 0.025, 1.525),
        ]
        lp_pts = eval_catmull(lp_ctrl, 14)
        lapel = make_cloth_ribbon(
            f"sj_lapel_{side_name}", lp_pts,
            width_fn=lambda u: 0.026 + 0.024 * math.sin(u * math.pi),
            normal_fn=lambda u, p: Vector((sgn * 0.18, 0.95, 0.20)),
            v_segs=3, pleat_amp=0.0,
            col_fn=lambda co, uv, vi: (1.0, 0.0, 0.0),
        )
        push_mesh_outside_colliders(lapel, [jkt_top], min_clearance=0.008, smooth_iters=1)
        transfer_weights_from_sources(lapel, [jkt_top])
        lapels.append(lapel)

    # Tailored jacket skirt extension (z = 0.81..1.03)
    jk_rings = [
        (0.810, 0.194, 0.148, 0.002, 0.00),
        (0.885, 0.189, 0.143, 0.002, 0.35),
        (0.960, 0.183, 0.137, 0.002, 0.70),
        (1.030, 0.179, 0.133, 0.002, 1.00),
    ]
    jkt_hem = make_skirt_mesh("sj_hem", jk_rings, segs=34, col_fn=lambda co, uv, vi: (1.0, 0.0, 0.0))
    assign_skirt_weights(jkt_hem, waist_z=1.03, hip_z=0.95, knee_z=0.55, ankle_z=0.10)

    # Crisp white inner shirt collar (front V) + jacket back collar
    col_rings = [
        (1.498, 0.088, 0.090, 0.026, 0.0),
        (1.528, 0.082, 0.085, 0.030, 0.5),
        (1.548, 0.077, 0.081, 0.033, 1.0),
    ]
    collar = make_skirt_mesh(
        "sj_collar", col_rings, segs=22,
        col_fn=lambda co, uv, vi: (0.0, 0.0, 0.0) if (co.y > 0.055 and abs(co.x) < 0.068) else (1.0, 0.0, 0.0),
        add_hem_lip=False,
    )
    for v in collar.data.vertices:
        if v.co.y > 0.070 and abs(v.co.x) < 0.042:
            notch = math.exp(-((v.co.x) / 0.024) ** 2)
            v.co.z -= 0.036 * notch * smoothstep(1.50, 1.548, v.co.z)
    collar.data.update()
    assign_single_bone_weights(collar, "neck")

    # Full tailored jacket sleeves + crisp 1.8 cm white shirt cuff peeking cleanly at wrist!
    slv_rings = [
        (0.945, 0.050, 0.048),
        (0.968, 0.056, 0.054),
        (1.045, 0.060, 0.058),
        (1.130, 0.065, 0.063),
        (1.220, 0.070, 0.068),
        (1.300, 0.072, 0.070),
        (1.365, 0.070, 0.068),
        (1.415, 0.060, 0.058),
    ]
    sleeves = build_tailored_sleeves(
        "sj", slv_rings, skin_base, bone_pts, 0.964,
        lambda co, cz: (0.0, 0.0, 0.0) if co.z < cz else (1.0, 0.0, 0.0),
    )

    pants = duplicate_obj(joggers_base, "sj_pants")
    decimate_preserving_uv_weights(pants, 0.28)
    for v in pants.data.vertices:
        if v.co.z > 0.80:
            t_in = smoothstep(0.80, 0.90, v.co.z)
            v.co.x *= (1.0 - 0.10 * t_in)
            v.co.y *= (1.0 - 0.10 * t_in)
        cx = -0.1089 if v.co.x < 0 else 0.1089
        taper = 0.89 + 0.09 * smoothstep(0.14, 0.55, v.co.z)
        v.co.x = cx + (v.co.x - cx) * taper
        v.co.y *= taper
    pants.data.update()
    set_vcol(pants.data, lambda co, uv, vi: (0.0, 1.0, 0.0))

    loafers = duplicate_obj(shoes_base, "sj_loafers")
    decimate_preserving_uv_weights(loafers, 0.30)
    set_vcol(loafers.data, lambda co, uv, vi: (0.0, 1.0, 0.0))

    return join_objects([jkt_top, *lapels, jkt_hem, collar, *sleeves, pants, loafers], "garment_sober_jacket")


def build_school_boy_garment(shirt_base, joggers_base, shoes_base, skin_boy, bone_pts):
    """Outfit 8 (NEW!): Cute Decent North Indian Schoolboy Uniform:
    Crisp light-blue/white collared half-sleeve shirt (R), neat school tie (G + B stripe),
    tailored navy school shorts (G), belt, crisp white school socks (W), polished dark school shoes (G),
    and a cute compact tailored school backpack (G + B trim)!"""
    # A. Fitted Youthful Collared School Shirt (slimmed cleanly to skin_boy's torso!)
    shirt = duplicate_obj(shirt_base, "sb_shirt")
    decimate_preserving_uv_weights(shirt, 0.28)
    bisect_clip_below_z(shirt, 0.960)
    for v in shirt.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        if abs(x) < 0.165:
            x *= 0.90
            y *= 0.93
        else:
            cx = -0.2067 if x < 0 else 0.2067
            x = cx + (x - cx) * 0.88
            y = 0.0264 + (y - 0.0264) * 0.88
        v.co = Vector((x, y, z))
    shirt.data.update()
    smooth_tuck_base_sleeves(shirt, z_top=1.39, z_bot=1.22, inner_x=0.145, shrink=0.72)
    apply_cyl_uv(shirt, 0.95, 1.54)
    set_vcol(shirt.data, lambda co, uv, vi: (1.0, 0.0, 0.0))

    # Crisp folded school collar
    col_rings = [
        (1.496, 0.082, 0.084, 0.026, 0.0),
        (1.522, 0.076, 0.080, 0.030, 0.5),
        (1.540, 0.071, 0.075, 0.033, 1.0),
    ]
    collar = make_skirt_mesh("sb_collar", col_rings, segs=22, col_fn=lambda co, uv, vi: (1.0, 0.0, 0.0), add_hem_lip=False)
    assign_single_bone_weights(collar, "neck")

    # Cute Neat Slim School Tie lying cleanly down front chest!
    tie_ctrl = [
        (0.0, 0.095, 1.500),
        (0.0, 0.118, 1.410),
        (0.0, 0.128, 1.290),
        (0.0, 0.124, 1.160),
        (0.0, 0.118, 1.065),
    ]
    tie_pts = eval_catmull(tie_ctrl, 14)
    tie = make_cloth_ribbon(
        "sb_tie", tie_pts,
        width_fn=lambda u: 0.028 if u < 0.15 else (0.038 + 0.012 * u if u < 0.88 else 0.008),
        normal_fn=lambda u, p: Vector((0.0, 1.0, 0.08)),
        v_segs=4, pleat_amp=0.0005,
        col_fn=lambda co, uv, vi: (0.0, 0.0, 1.0) if (int((co.z * 28.0) + co.x * 16.0) % 3 == 0) else (0.0, 1.0, 0.0),
    )
    push_mesh_outside_colliders(tie, [shirt], min_clearance=0.007, smooth_iters=1)
    transfer_weights_from_sources(tie, [shirt])

    # Crisp half-sleeve school shirt sleeves (pure arm-only analytical skinning!)
    slv_rings = [
        (1.230, 0.052, 0.050),
        (1.290, 0.056, 0.054),
        (1.355, 0.058, 0.056),
        (1.400, 0.050, 0.048),
    ]
    sleeves = build_tailored_sleeves("sb", slv_rings, skin_boy, bone_pts, 1.24, lambda co, cz: (1.0, 0.0, 0.0))

    # Smart school belt
    belt_rings = [
        (0.954, 0.162, 0.123, 0.004, 0.0),
        (0.992, 0.159, 0.121, 0.004, 1.0),
    ]
    belt = make_skirt_mesh(
        "sb_belt", belt_rings, segs=26,
        col_fn=lambda co, uv, vi: (0.0, 0.0, 1.0) if (co.y > 0.095 and abs(co.x) < 0.020) else (0.0, 1.0, 0.0),
        add_hem_lip=False,
    )
    assign_single_bone_weights(belt, "hips")

    # Tailored Neat School Shorts (clipped cleanly just above knee z = 0.565!)
    shorts = duplicate_obj(joggers_base, "sb_shorts")
    decimate_preserving_uv_weights(shorts, 0.28)
    bisect_clip_below_z(shorts, 0.565)
    for v in shorts.data.vertices:
        if v.co.z > 0.80:
            v.co.x *= 0.91
            v.co.y *= 0.92
        else:
            cx = -0.1089 if v.co.x < 0 else 0.1089
            v.co.x = cx + (v.co.x - cx) * 0.88
            v.co.y *= 0.88
    shorts.data.update()
    set_vcol(shorts.data, lambda co, uv, vi: (0.0, 1.0, 0.0))

    # Crisp White School Socks (z = 0.06..0.275, channel W = crisp white!)
    socks = []
    for side_name, sx in [("L", -0.1089), ("R", 0.1089)]:
        bm = bmesh.new()
        uv_l = bm.loops.layers.uv.new("UVMap")
        segs = 18
        s_spec = [
            (0.055, 0.044, 0.048,  0.002),
            (0.115, 0.043, 0.046, -0.002),
            (0.190, 0.045, 0.048, -0.003),
            (0.260, 0.047, 0.050, -0.004),
            (0.275, 0.048, 0.051, -0.004),
        ]
        rows = []
        for ri, (sz, rx, ry, cy) in enumerate(s_spec):
            row = [bm.verts.new((sx + math.cos((s / segs) * math.pi * 2.0) * rx, cy + math.sin((s / segs) * math.pi * 2.0) * ry, sz)) for s in range(segs)]
            rows.append((row, ri / (len(s_spec) - 1)))
        for ri in range(len(rows) - 1):
            r0, v0 = rows[ri]; r1, v1 = rows[ri + 1]
            for s in range(segs):
                sn = (s + 1) % segs
                f = bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
                for l in f.loops:
                    l[uv_l].uv = (s / segs, v0)
                f.smooth = True
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        sm = bpy.data.meshes.new(f"sb_sock_{side_name}")
        bm.to_mesh(sm)
        bm.free()
        so = bpy.data.objects.new(f"sb_sock_{side_name}", sm)
        bpy.context.collection.objects.link(so)
        set_vcol(sm, lambda co, uv, vi: (0.0, 1.0, 0.0) if (0.246 < co.z < 0.258) else (0.0, 0.0, 0.0))  # Crisp white socks w/ neat school band!
        for bn in BONES:
            so.vertex_groups.new(name=bn)
        bi_sh, bi_ft = BI[f"shin{side_name}"], BI[f"foot{side_name}"]
        for v in so.data.vertices:
            t_ft = smoothstep(0.13, 0.06, v.co.z)
            if t_ft > 1e-4:
                so.vertex_groups[bi_ft].add([v.index], t_ft, 'REPLACE')
            if 1.0 - t_ft > 1e-4:
                so.vertex_groups[bi_sh].add([v.index], 1.0 - t_ft, 'REPLACE')
        socks.append(so)

    # Polished dark school shoes (channel G = deep navy/charcoal leather)
    shoes = duplicate_obj(shoes_base, "sb_shoes")
    decimate_preserving_uv_weights(shoes, 0.30)
    set_vcol(shoes.data, lambda co, uv, vi: (0.0, 1.0, 0.0))

    # Cute Compact Tailored School Backpack + Neat Shoulder Straps hugging cleanly over shoulders & under arms!
    pack_main = make_rounded_box_obj("sb_pack", (0.0, -0.168, 1.245), (0.110, 0.054, 0.142), bevel=0.026, col_rgb=(0.0, 1.0, 0.0), bone="spine2")
    pack_pouch = make_rounded_box_obj("sb_pouch", (0.0, -0.222, 1.185), (0.086, 0.020, 0.062), bevel=0.014, col_rgb=(0.0, 0.65, 0.35), bone="spine2")
    straps = []
    for side_name, sx in [("L", -0.095), ("R", 0.095)]:
        st_ctrl = [
            (sx, -0.122, 1.372),
            (sx, -0.025, 1.495),
            (sx,  0.082, 1.452),
            (sx * 1.12, 0.104, 1.300),
            (sx * 1.10, -0.020, 1.185),
            (sx, -0.126, 1.150),
        ]
        st_pts = eval_catmull(st_ctrl, 18)
        strap = make_cloth_ribbon(
            f"sb_strap_{side_name}", st_pts,
            width_fn=lambda u: 0.022,
            normal_fn=lambda u, p: Vector((sx * 1.4, p.y, 0.45 if p.z > 1.43 else 0.0)),
            v_segs=3, pleat_amp=0.0,
            col_fn=lambda co, uv, vi: (0.0, 1.0, 0.0),
        )
        push_mesh_outside_colliders(strap, [shirt], min_clearance=0.012, smooth_iters=1)
        assign_single_bone_weights(strap, "spine2")
        straps.append(strap)

    return join_objects([shirt, collar, tie, *sleeves, belt, shorts, *socks, shoes, pack_main, pack_pouch, *straps], "garment_school_boy")


def build_boy_casual_garment(shirt_base, joggers_base, shoes_base, skin_boy, bone_pts):
    """Outfit 9 (NEW!): Cute Decent Modern Boy Smart-Casual — Crisp Collared Polo + Slim Chinos + Clean Sneakers."""
    polo = duplicate_obj(shirt_base, "bc_polo")
    decimate_preserving_uv_weights(polo, 0.28)
    bisect_clip_below_z(polo, 0.905)  # Neat modern untucked smart-casual polo hem!
    for v in polo.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        if abs(x) < 0.165:
            x *= 0.91
            y *= 0.94
        else:
            cx = -0.2067 if x < 0 else 0.2067
            x = cx + (x - cx) * 0.88
            y = 0.0264 + (y - 0.0264) * 0.88
        v.co = Vector((x, y, z))
    polo.data.update()
    smooth_tuck_base_sleeves(polo, z_top=1.39, z_bot=1.22, inner_x=0.145, shrink=0.72)
    apply_cyl_uv(polo, 0.90, 1.54)
    # Clean crisp solid polo fabric (zero blurry interpolated vertex-color chest triangle!)
    set_vcol(polo.data, lambda co, uv, vi: (1.0, 0.0, 0.0))

    col_rings = [
        (1.496, 0.083, 0.085, 0.026, 0.0),
        (1.522, 0.077, 0.081, 0.030, 0.5),
        (1.540, 0.072, 0.076, 0.033, 1.0),
    ]
    collar = make_skirt_mesh("bc_collar", col_rings, segs=22, col_fn=lambda co, uv, vi: (0.25, 0.0, 0.75) if co.z > 1.530 else (1.0, 0.0, 0.0), add_hem_lip=False)
    for v in collar.data.vertices:
        if v.co.y > 0.062 and abs(v.co.x) < 0.040:
            notch = math.exp(-((v.co.x) / 0.024) ** 2)
            v.co.z -= 0.034 * notch * smoothstep(1.498, 1.540, v.co.z)
    collar.data.update()
    assign_single_bone_weights(collar, "neck")

    slv_rings = [
        (1.225, 0.052, 0.050),
        (1.290, 0.056, 0.054),
        (1.355, 0.058, 0.056),
        (1.400, 0.050, 0.048),
    ]
    sleeves = build_tailored_sleeves(
        "bc", slv_rings, skin_boy, bone_pts, 1.240,
        lambda co, cz: (0.25, 0.0, 0.75) if co.z < cz else (1.0, 0.0, 0.0),
    )

    chinos = duplicate_obj(joggers_base, "bc_chinos")
    decimate_preserving_uv_weights(chinos, 0.28)
    for v in chinos.data.vertices:
        if v.co.z > 0.88:
            v.co.x *= 0.90
            v.co.y *= 0.92
        cx = -0.1089 if v.co.x < 0 else 0.1089
        taper = 0.94 + 0.06 * smoothstep(0.14, 0.55, v.co.z)
        v.co.x = cx + (v.co.x - cx) * taper
        v.co.y *= taper
    chinos.data.update()
    push_mesh_outside_colliders(chinos, [skin_boy], min_clearance=0.009, smooth_iters=1)
    set_vcol(chinos.data, lambda co, uv, vi: (0.0, 1.0, 0.0))

    sneakers = duplicate_obj(shoes_base, "bc_sneakers")
    decimate_preserving_uv_weights(sneakers, 0.30)
    set_vcol(sneakers.data, lambda co, uv, vi: (0.0, 0.0, 0.0))  # Crisp clean white/ivory modern sneakers!

    return join_objects([polo, collar, *sleeves, chinos, sneakers], "garment_boy_casual")


# --------------------------------------------------------------------------- 6. Sculpt 6 Natural Groomed Modern Hairstyles!
def make_head_collider(skin_obj, name):
    """Extract only the head/skull shell (z > 1.54) for clean hairline clearance without affecting body."""
    hc = duplicate_obj(skin_obj, name)
    bm = bmesh.new()
    bm.from_mesh(hc.data)
    kill = [v for v in bm.verts if v.co.z < 1.54]
    if kill:
        bmesh.ops.delete(bm, geom=kill, context='VERTS')
    bm.to_mesh(hc.data)
    bm.free()
    hc.data.update()
    return hc


def build_sleek_crown_cap(name, head_c=(0.0, 0.052, 1.694), radii=(0.098, 0.118, 0.108),
                          front_lift=0.0, style="woman_part", hair_rgb=(0.068, 0.052, 0.044), head_col=None):
    """Build a lush, youthful sculpted modern hair dome pushed cleanly outside the skull (ZERO forehead clipping!)."""
    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new("UVMap")
    u_segs = 40
    v_segs = 18
    grid = []
    for vi in range(v_segs + 1):
        vf = vi / v_segs
        phi = vf * (math.pi * 0.74)
        row = []
        for ui in range(u_segs):
            th = (ui / u_segs) * math.pi * 2.0  # th=pi/2 is +Y front forehead, th=-pi/2 is -Y back nape
            ct, st = math.cos(th), math.sin(th)
            # Flattering open youthful natural hairline: exposes eyebrows & clean forehead while framing temples!
            front_open = smoothstep(0.26, 0.90, st)
            open_amt = 0.43 if style == "boy_neat" else 0.47 if style == "man_modern" else 0.48 if style == "man_sober" else 0.46
            phi_eff = phi * (1.0 - open_amt * front_open)
            # Clean ear recess strictly around ear (keeps neat sideburns/temples covered!)
            ear_clear = smoothstep(0.68, 0.96, abs(ct)) * smoothstep(-0.12, 0.28, st)
            phi_eff *= (1.0 - 0.18 * ear_clear)
            sp2, cp2 = math.sin(phi_eff), math.cos(phi_eff)
            # Subtle soft rim bevel ONLY at the very edge (never cuts inside the skull!)
            rim_soft = smoothstep(0.90, 1.0, vf) * front_open
            strand = (math.sin(th * 22.0 + vf * 2.5) * 0.55 + math.sin(th * 37.0 - vf * 1.8) * 0.45) * 0.0014 * smoothstep(0.10, 0.85, vf)
            rx = radii[0] * (1.0 - 0.015 * rim_soft) + strand
            ry = radii[1] * (1.0 - 0.022 * rim_soft) + strand
            rz = radii[2] + strand * 0.55
            x = head_c[0] + ct * sp2 * rx
            y = head_c[1] + st * sp2 * ry
            z = head_c[2] + cp2 * rz + front_lift * front_open * smoothstep(0.35, 0.92, vf)

            if style == "man_modern":
                top_mask = smoothstep(0.45, 0.92, cp2)
                broad_lift = smoothstep(-0.18, 0.84, st) * top_mask * (1.0 - 0.28 * smoothstep(0.84, 1.0, cp2))
                part_dip = math.exp(-((ct + 0.42) / 0.14) ** 2) * smoothstep(0.48, 0.88, cp2) * smoothstep(-0.1, 0.8, st)
                z += 0.011 * top_mask + 0.008 * broad_lift * (0.65 + 0.35 * smoothstep(-0.4, 0.5, ct)) - 0.0036 * part_dip
                y += 0.007 * broad_lift * smoothstep(-0.3, 0.5, ct)
                # Tapered clean modern salon sides (sleek, handsome, zero bulbous helmet!)
                low_side = smoothstep(0.44, 0.88, abs(ct)) * smoothstep(0.35, 0.94, vf)
                x *= (1.0 - 0.055 * low_side)
            elif style == "man_sober":
                top_mask = smoothstep(0.48, 0.94, cp2)
                part_dip = math.exp(-((ct + 0.44) / 0.14) ** 2) * top_mask * smoothstep(-0.15, 0.85, st)
                z += 0.007 * top_mask + 0.005 * smoothstep(-0.2, 0.7, st) * top_mask - 0.0032 * part_dip
                y += 0.004 * smoothstep(-0.1, 0.75, st) * top_mask
                low_side = smoothstep(0.46, 0.88, abs(ct)) * smoothstep(0.38, 0.94, vf)
                x *= (1.0 - 0.048 * low_side)
            elif style == "boy_neat":
                top_mask = smoothstep(0.44, 0.94, cp2)
                # Soft cute neat side-swept schoolboy fringe (dips gently to one side, fully exposes both eyebrows!)
                fringe = smoothstep(0.32, 0.92, st) * smoothstep(0.55, 1.0, vf)
                sweep = smoothstep(-0.45, 0.65, ct)
                z += 0.010 * top_mask - 0.007 * fringe * sweep + 0.004 * fringe * (1.0 - sweep)
                y += 0.007 * fringe * (0.45 + 0.55 * sweep)
                low_side = smoothstep(0.46, 0.88, abs(ct)) * smoothstep(0.40, 0.94, vf)
                x *= (1.0 - 0.045 * low_side)
            else:
                # Graceful feminine side-parted crown volume framing outer temples (clean open forehead above brows!)
                side_vol = smoothstep(0.38, 0.94, abs(ct)) * smoothstep(0.24, 0.92, vf) * (1.0 - 0.52 * front_open)
                x += (0.0065 if ct > 0 else -0.0065) * side_vol
                # Soft curved side-part lift on front hairline + delicate outer-temple sweep (NEVER covers eyes/brows!)
                part_lift = math.exp(-((ct - 0.22) / 0.24) ** 2) * front_open * smoothstep(0.50, 1.0, vf)
                z += 0.007 * part_lift
                curtain = smoothstep(0.34, 0.84, abs(ct)) * smoothstep(0.18, 0.76, st) * smoothstep(0.56, 1.0, vf)
                z -= 0.009 * curtain
                y += 0.006 * curtain
                if cp2 > 0.58 and st > -0.15:
                    z -= 0.0038 * math.exp(-((x - 0.018) / 0.016) ** 2) * smoothstep(0.58, 0.92, cp2)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)

    for vi in range(v_segs):
        for ui in range(u_segs):
            un = (ui + 1) % u_segs
            v0, v1, v2, v3 = grid[vi][ui], grid[vi][un], grid[vi + 1][un], grid[vi + 1][ui]
            if vi == 0:
                f = bm.faces.new((v0, v3, v2))
            else:
                f = bm.faces.new((v0, v3, v2, v1))
            for l in f.loops:
                l[uv_l].uv = (ui / u_segs, vi / v_segs)
            f.smooth = True

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if head_col is not None:
        # Guarantee smooth 6.5 mm skull clearance EVERYWHERE -> eliminates jagged hairline clipping forever!
        push_mesh_outside_colliders(obj, [head_col], min_clearance=0.0065, smooth_iters=2)
    set_vcol(mesh, lambda co, uv, vi: hair_rgb)
    assign_single_bone_weights(obj, "head")
    return obj


def build_hair_woman_waves(head_col=None):
    """Silky blow-dried modern layered shoulder-length waves + soft face-framing wisps + tiny pearl ear studs."""
    hair_c = (0.068, 0.050, 0.042)
    cap = build_sleek_crown_cap("hw_cap", head_c=(0.0, 0.052, 1.694), radii=(0.098, 0.117, 0.105), style="woman_part", hair_rgb=hair_c, head_col=head_col)

    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new("UVMap")
    face_tags = []
    n_r = 14
    segs = 26
    rows = []
    for ri in range(n_r):
        t = ri / (n_r - 1)
        z = 1.718 - t * 0.422
        rad_x = 0.102 + 0.056 * smoothstep(0.12, 0.92, t)
        rad_y = 0.102 + 0.038 * smoothstep(0.15, 0.88, t)
        row = []
        for s in range(segs):
            a = -0.02 * math.pi + (s / (segs - 1)) * (1.04 * math.pi)
            wave = math.sin(t * 9.0 + s * 1.15) * 0.0064 * smoothstep(0.22, 1.0, t)
            x = math.cos(a) * (rad_x + wave)
            y = 0.034 - math.sin(a) * (rad_y + wave) - 0.012 * smoothstep(0.45, 1.0, t)
            row.append(bm.verts.new((x, y, z)))
        rows.append((row, t))
    for ri in range(n_r - 1):
        r0, t0 = rows[ri]
        r1, t1 = rows[ri + 1]
        for s in range(segs - 1):
            f = bm.faces.new((r0[s], r0[s + 1], r1[s + 1], r1[s]))
            for li_i, l in enumerate(f.loops):
                l[uv_l].uv = (s / segs, t0 if li_i < 2 else t1)
            f.smooth = True
            face_tags.append((f, hair_c))

    for sx in (-0.081, 0.081):
        for f in make_ellipsoid_part(bm, uv_l, (sx, 0.040, 1.616), (0.0055, 0.0055, 0.0075), 8, 6):
            face_tags.append((f, (0.84, 0.78, 0.66)))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m_w = bpy.data.meshes.new("hw_waves")
    bm.to_mesh(m_w)
    bm.free()
    ca = m_w.color_attributes.new(name="Col", type='BYTE_COLOR', domain='CORNER')
    for poly, (_, rgb) in zip(m_w.polygons, face_tags):
        for li in poly.loop_indices:
            ca.data[li].color = (rgb[0], rgb[1], rgb[2], 1.0)
    o_w = bpy.data.objects.new("hw_waves", m_w)
    bpy.context.collection.objects.link(o_w)
    for bn in BONES:
        o_w.vertex_groups.new(name=bn)
    for v in o_w.data.vertices:
        t_sp = smoothstep(1.56, 1.36, v.co.z)
        if 1.0 - t_sp > 1e-4:
            o_w.vertex_groups[BI["head"]].add([v.index], 1.0 - t_sp, 'REPLACE')
        if t_sp > 1e-4:
            o_w.vertex_groups[BI["spine2"]].add([v.index], t_sp, 'REPLACE')

    return join_objects([cap, o_w], "hair_woman_waves")


def build_hair_woman_half_up(head_col=None):
    """Chic modern young Indian woman half-up soft waves: lush temple framing pinned neatly at back crown,
    flowing silky mid-length waves down upper back + tiny minimalist studs (ZERO bindi!)."""
    hair_c = (0.070, 0.052, 0.043)
    cap = build_sleek_crown_cap("hh_cap", head_c=(0.0, 0.052, 1.694), radii=(0.097, 0.116, 0.104), style="woman_part", hair_rgb=hair_c, head_col=head_col)

    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new("UVMap")
    face_tags = []
    for f in make_ellipsoid_part(bm, uv_l, (0.0, -0.070, 1.662), (0.044, 0.030, 0.034), 14, 10):
        face_tags.append((f, hair_c))
    for f in make_ellipsoid_part(bm, uv_l, (0.0, -0.095, 1.666), (0.028, 0.005, 0.006), 8, 6):
        face_tags.append((f, (0.76, 0.64, 0.42)))

    n_r = 12
    segs = 22
    rows = []
    for ri in range(n_r):
        t = ri / (n_r - 1)
        z = 1.678 - t * 0.355
        rad_x = 0.092 + 0.048 * smoothstep(0.12, 0.90, t)
        rad_y = 0.096 + 0.032 * smoothstep(0.15, 0.85, t)
        row = []
        for s in range(segs):
            a = 0.04 * math.pi + (s / (segs - 1)) * (0.92 * math.pi)
            wave = math.sin(t * 7.5 + s * 1.1) * 0.0056 * smoothstep(0.25, 1.0, t)
            x = math.cos(a) * (rad_x + wave)
            y = 0.026 - math.sin(a) * (rad_y + wave) - 0.012 * smoothstep(0.40, 1.0, t)
            row.append(bm.verts.new((x, y, z)))
        rows.append((row, t))
    for ri in range(n_r - 1):
        r0, t0 = rows[ri]; r1, t1 = rows[ri + 1]
        for s in range(segs - 1):
            f = bm.faces.new((r0[s], r0[s + 1], r1[s + 1], r1[s]))
            for li_i, l in enumerate(f.loops):
                l[uv_l].uv = (s / segs, t0 if li_i < 2 else t1)
            f.smooth = True
            face_tags.append((f, hair_c))

    for sx in (-0.081, 0.081):
        for f in make_ellipsoid_part(bm, uv_l, (sx, 0.040, 1.616), (0.005, 0.005, 0.0065), 8, 6):
            face_tags.append((f, (0.82, 0.76, 0.64)))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m_h = bpy.data.meshes.new("hh_back")
    bm.to_mesh(m_h)
    bm.free()
    ca = m_h.color_attributes.new(name="Col", type='BYTE_COLOR', domain='CORNER')
    for poly, (_, rgb) in zip(m_h.polygons, face_tags):
        for li in poly.loop_indices:
            ca.data[li].color = (rgb[0], rgb[1], rgb[2], 1.0)
    o_h = bpy.data.objects.new("hh_back", m_h)
    bpy.context.collection.objects.link(o_h)
    for bn in BONES:
        o_h.vertex_groups.new(name=bn)
    for v in o_h.data.vertices:
        t_sp = smoothstep(1.56, 1.38, v.co.z)
        if 1.0 - t_sp > 1e-4:
            o_h.vertex_groups[BI["head"]].add([v.index], 1.0 - t_sp, 'REPLACE')
        if t_sp > 1e-4:
            o_h.vertex_groups[BI["spine2"]].add([v.index], t_sp, 'REPLACE')

    return join_objects([cap, o_h], "hair_woman_half_up")


def build_hair_woman_sleek_bun(head_col=None):
    """Elegant minimalist low sleek chignon updo + gold bar pin + delicate pearl ear studs + tiny refined bindi."""
    hair_c = (0.064, 0.048, 0.040)
    cap = build_sleek_crown_cap("hb_cap", head_c=(0.0, 0.052, 1.693), radii=(0.096, 0.115, 0.104), style="woman_part", hair_rgb=hair_c, head_col=head_col)

    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new("UVMap")
    face_tags = []
    for f in make_ellipsoid_part(bm, uv_l, (0.0, -0.072, 1.630), (0.048, 0.032, 0.040), 18, 12):
        face_tags.append((f, hair_c))
    for f in make_ellipsoid_part(bm, uv_l, (0.0, -0.096, 1.644), (0.030, 0.005, 0.005), 8, 6, (0.0, 0.16, 0.0)):
        face_tags.append((f, (0.78, 0.64, 0.34)))
    for sx in (-0.081, 0.081):
        for f in make_ellipsoid_part(bm, uv_l, (sx, 0.040, 1.614), (0.006, 0.006, 0.0085), 8, 6):
            face_tags.append((f, (0.84, 0.78, 0.66)))
    # Tiny refined maroon bindi centered cleanly on forehead (strictly for saree/traditional bun!)
    for f in make_ellipsoid_part(bm, uv_l, (0.0, 0.145, 1.682), (0.0028, 0.0018, 0.0032), 8, 5):
        face_tags.append((f, (0.48, 0.08, 0.12)))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m_b = bpy.data.meshes.new("hb_bun")
    bm.to_mesh(m_b)
    bm.free()
    ca = m_b.color_attributes.new(name="Col", type='BYTE_COLOR', domain='CORNER')
    for poly, (_, rgb) in zip(m_b.polygons, face_tags):
        for li in poly.loop_indices:
            ca.data[li].color = (rgb[0], rgb[1], rgb[2], 1.0)
    o_b = bpy.data.objects.new("hb_bun", m_b)
    bpy.context.collection.objects.link(o_b)
    assign_single_bone_weights(o_b, "head")

    return join_objects([cap, o_b], "hair_woman_sleek_bun")


def build_hair_man_modern(head_col=None):
    """Handsome young North Indian man modern tapered salon side-part."""
    return build_sleek_crown_cap(
        "hair_man_modern", head_c=(0.0, 0.052, 1.694), radii=(0.098, 0.119, 0.107),
        front_lift=0.007, style="man_modern", hair_rgb=(0.066, 0.050, 0.042), head_col=head_col,
    )


def build_hair_man_sober(head_col=None):
    """Dignified sober adult man classic neatly combed side-part haircut."""
    return build_sleek_crown_cap(
        "hair_man_sober", head_c=(0.0, 0.052, 1.693), radii=(0.098, 0.118, 0.106),
        front_lift=0.004, style="man_sober", hair_rgb=(0.082, 0.068, 0.058), head_col=head_col,
    )


def build_hair_boy_neat(head_col=None):
    """Cute neat side-swept schoolboy/boy haircut pushed cleanly outside skin_boy's youthful skull!"""
    return build_sleek_crown_cap(
        "hair_boy_neat", head_c=(0.0, 0.053, 1.698), radii=(0.101, 0.121, 0.110),
        front_lift=0.004, style="boy_neat", hair_rgb=(0.062, 0.046, 0.038), head_col=head_col,
    )


# --------------------------------------------------------------------------- 7. Pack into JS module!
def extract_mesh_arrays(obj):
    mesh = obj.data
    mesh.calc_loop_triangles()
    uv_layer = mesh.uv_layers.active.data if mesh.uv_layers.active else None
    col_layer = mesh.color_attributes["Col"].data if "Col" in mesh.color_attributes else None

    vg_to_bone = {vg.index: BI[vg.name] for vg in obj.vertex_groups if vg.name in BI}
    v_si = np.zeros((len(mesh.vertices), 4), dtype=np.uint8)
    v_sw = np.zeros((len(mesh.vertices), 4), dtype=np.uint8)
    for vi, v in enumerate(mesh.vertices):
        pairs = [(vg_to_bone[g.group], float(g.weight)) for g in v.groups if g.group in vg_to_bone and g.weight > 1e-4]
        if not pairs:
            pairs = [(BI["hips"], 1.0)]
        pairs.sort(key=lambda x: -x[1])
        pairs = pairs[:4]
        tot = sum(w for _, w in pairs) or 1.0
        ws = [int(round(w / tot * 255.0)) for _, w in pairs]
        ws[0] = max(0, min(255, ws[0] + (255 - sum(ws))))
        for k, (bi, _) in enumerate(pairs):
            v_si[vi, k] = bi
            v_sw[vi, k] = ws[k]

    vert_map = {}
    pos_list, nrm_list, uv_list, col_list, si_list, sw_list = [], [], [], [], [], []
    indices = []

    for tri in mesh.loop_triangles:
        tri_idx = []
        for li in tri.loops:
            vi = mesh.loops[li].vertex_index
            co = mesh.vertices[vi].co
            no = mesh.vertices[vi].normal
            uv = uv_layer[li].uv if uv_layer else (0.5, 0.5)
            col = col_layer[li].color if col_layer else (1.0, 1.0, 1.0, 1.0)
            key = (vi, int(round(uv[0] * 512)), int(round(uv[1] * 512)), int(round(col[0] * 16)), int(round(col[1] * 16)), int(round(col[2] * 16)))
            out_i = vert_map.get(key)
            if out_i is None:
                out_i = len(pos_list)
                vert_map[key] = out_i
                pos_list.append(b2t(co))
                nx, ny, nz = b2t(no)
                nl = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
                nrm_list.append((nx / nl, ny / nl, nz / nl))
                uv_list.append((max(0.0, min(1.0, uv[0] % 1.0001)), max(0.0, min(1.0, uv[1] % 1.0001))))
                col_list.append((int(max(0, min(255, round(col[0] * 255)))), int(max(0, min(255, round(col[1] * 255)))), int(max(0, min(255, round(col[2] * 255))))))
                si_list.append(v_si[vi])
                sw_list.append(v_sw[vi])
            tri_idx.append(out_i)
        indices.extend(tri_idx)

    return {
        "pos": np.array(pos_list, dtype=np.float32),
        "nrm": np.array(nrm_list, dtype=np.float32),
        "uv": np.array(uv_list, dtype=np.float32),
        "col": np.array(col_list, dtype=np.uint8),
        "si": np.array(si_list, dtype=np.uint8),
        "sw": np.array(sw_list, dtype=np.uint8),
        "idx": np.array(indices, dtype=np.uint32),
    }


def pack_diwali_asset(parts_dict, dst_js: Path):
    buf = bytearray()

    def append_bytes(b: bytes, align=4):
        pad = (-len(buf)) % align
        if pad:
            buf.extend(b"\x00" * pad)
        off = len(buf)
        buf.extend(b)
        return off

    meta_meshes = []
    for name, arr in parts_dict.items():
        pos, nrm, uv, col = arr["pos"], arr["nrm"], arr["uv"], arr["col"]
        si, sw, idx = arr["si"], arr["sw"], arr["idx"]
        n = len(pos)
        mn = pos.min(axis=0)
        mx = pos.max(axis=0)
        sz = np.maximum(mx - mn, 1e-6)
        pq = np.clip(np.round((pos - mn) / sz * 65535.0), 0, 65535).astype("<u2")
        n8 = np.zeros((n, 4), dtype="<i1")
        n8[:, :3] = np.clip(np.round(nrm * 127.0), -127, 127).astype("<i1")
        uq = np.clip(np.round(uv * 65535.0), 0, 65535).astype("<u2")
        c4 = np.full((n, 4), 255, dtype="<u1")
        c4[:, :3] = col

        off_pos = append_bytes(pq.tobytes(), 2)
        off_nrm = append_bytes(n8.tobytes(), 4)
        off_uv = append_bytes(uq.tobytes(), 2)
        off_col = append_bytes(c4.tobytes(), 4)
        off_si = append_bytes(si.astype("<u1").tobytes(), 4)
        off_sw = append_bytes(sw.astype("<u1").tobytes(), 4)
        itype = "u16" if n <= 65535 else "u32"
        off_idx = append_bytes(idx.astype("<u2" if itype == "u16" else "<u4").tobytes(), 2 if itype == "u16" else 4)

        meta_meshes.append({
            "name": name, "vcount": int(n), "icount": int(len(idx)), "indexType": itype,
            "min": [float(x) for x in mn], "size": [float(x) for x in sz],
            "pos": off_pos, "nrm": off_nrm, "uv": off_uv, "col": off_col,
            "skinIndex": off_si, "skinWeight": off_sw, "index": off_idx,
        })
        print(f"  packed {name:24s}: {n:5d} verts, {len(idx)//3:5d} tris")

    raw = bytes(buf)
    packed = zlib.compress(raw, 9)
    meta = {"binBytes": len(raw), "meshes": meta_meshes}
    b64 = base64.b64encode(packed).decode("ascii")
    out_lines = [
        "// GENERATED by scripts/build_diwali_avatars_asset.py in Blender 5.2.2 - do not edit by hand.",
        "// Realistic Fair North Indian 30-bone Avatars (Boys, Schoolboys, Young Men, Sober Adults, Women).",
        "export const DIWALI_AVATARS_META = " + json.dumps(meta, separators=(",", ":")) + ";",
        f'export const DIWALI_AVATARS_BIN_ZLIB_B64 = "{b64}";',
        "",
    ]
    dst_js.write_text("\n".join(out_lines), encoding="utf-8")
    print(f"Wrote {dst_js} ({dst_js.stat().st_size:,} bytes; raw {len(raw):,}, zlib {len(packed):,})")


# --------------------------------------------------------------------------- 8. Cycles Studio Preview (Full Lineup + Close-up Faces!)
def render_preview(objs_by_name, preview_path: str):
    scene = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)

    def make_skin_mat(name, skin_rgb):
        mat = bpy.data.materials.new(name)
        nt = mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.inputs["Roughness"].default_value = 0.48
        attr = nt.nodes.new("ShaderNodeAttribute"); attr.attribute_name = "Col"
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(attr.outputs["Color"], sep.inputs["Color"])
        # R=skin, G=eyes (off-white iris preview), B=lashes (espresso black)
        def sc(ch, rgb):
            cn = nt.nodes.new("ShaderNodeRGB"); cn.outputs[0].default_value = (*rgb, 1.0)
            m = nt.nodes.new("ShaderNodeVectorMath"); m.operation = 'SCALE'
            nt.links.new(cn.outputs[0], m.inputs[0]); nt.links.new(ch, m.inputs[3])
            return m.outputs[0]
        a1 = nt.nodes.new("ShaderNodeVectorMath"); a1.operation = 'ADD'
        nt.links.new(sc(sep.outputs[0], skin_rgb), a1.inputs[0]); nt.links.new(sc(sep.outputs[1], (0.85, 0.83, 0.78)), a1.inputs[1])
        a2 = nt.nodes.new("ShaderNodeVectorMath"); a2.operation = 'ADD'
        nt.links.new(a1.outputs[0], a2.inputs[0]); nt.links.new(sc(sep.outputs[2], (0.04, 0.03, 0.025)), a2.inputs[1])
        nt.links.new(a2.outputs[0], bsdf.inputs["Base Color"])
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
        return mat

    def make_mat(name, col_rgb, rough=0.68, use_vcol=False, palette=None):
        mat = bpy.data.materials.new(name)
        nt = mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.inputs["Roughness"].default_value = rough
        if use_vcol and palette is not None:
            attr = nt.nodes.new("ShaderNodeAttribute"); attr.attribute_name = "Col"
            sep = nt.nodes.new("ShaderNodeSeparateColor")
            nt.links.new(attr.outputs["Color"], sep.inputs["Color"])
            p_r, p_g, p_b, p_w = palette
            def sc_ch(ch, rgb):
                cn = nt.nodes.new("ShaderNodeRGB"); cn.outputs[0].default_value = (*rgb, 1.0)
                mul = nt.nodes.new("ShaderNodeVectorMath"); mul.operation = 'SCALE'
                nt.links.new(cn.outputs[0], mul.inputs[0]); nt.links.new(ch, mul.inputs[3])
                return mul.outputs[0]
            add1 = nt.nodes.new("ShaderNodeMath"); add1.operation = 'ADD'
            nt.links.new(sep.outputs[0], add1.inputs[0]); nt.links.new(sep.outputs[1], add1.inputs[1])
            add2 = nt.nodes.new("ShaderNodeMath"); add2.operation = 'ADD'
            nt.links.new(add1.outputs[0], add2.inputs[0]); nt.links.new(sep.outputs[2], add2.inputs[1])
            subw = nt.nodes.new("ShaderNodeMath"); subw.operation = 'SUBTRACT'; subw.use_clamp = True
            subw.inputs[0].default_value = 1.0; nt.links.new(add2.outputs[0], subw.inputs[1])
            a1 = nt.nodes.new("ShaderNodeVectorMath"); a1.operation = 'ADD'
            nt.links.new(sc_ch(sep.outputs[0], p_r), a1.inputs[0]); nt.links.new(sc_ch(sep.outputs[1], p_g), a1.inputs[1])
            a2 = nt.nodes.new("ShaderNodeVectorMath"); a2.operation = 'ADD'
            nt.links.new(sc_ch(sep.outputs[2], p_b), a2.inputs[0]); nt.links.new(sc_ch(subw.outputs[0], p_w), a2.inputs[1])
            a3 = nt.nodes.new("ShaderNodeVectorMath"); a3.operation = 'ADD'
            nt.links.new(a1.outputs[0], a3.inputs[0]); nt.links.new(a2.outputs[0], a3.inputs[1])
            nt.links.new(a3.outputs[0], bsdf.inputs["Base Color"])
        elif use_vcol:
            attr = nt.nodes.new("ShaderNodeAttribute"); attr.attribute_name = "Col"
            nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
        else:
            bsdf.inputs["Base Color"].default_value = (*col_rgb, 1.0)
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
        return mat

    # All 7 signature archetypes side-by-side!
    lineup = [
        (-2.85, 0.0,  0.14, 0.80, "skin_boy",        "garment_school_boy",   "hair_boy_neat",        ((0.68, 0.78, 0.88), (0.08, 0.12, 0.22), (0.58, 0.14, 0.16), (0.86, 0.86, 0.84))),
        (-1.90, 0.0,  0.09, 0.79, "skin_boy",        "garment_boy_casual",   "hair_boy_neat",        ((0.46, 0.64, 0.56), (0.48, 0.42, 0.34), (0.14, 0.20, 0.32), (0.86, 0.85, 0.82))),
        (-0.95, 0.0,  0.05, 0.94, "skin_female",     "garment_sober_dress",  "hair_woman_waves",     ((0.72, 0.78, 0.84), (0.48, 0.56, 0.66), (0.76, 0.66, 0.46), (0.68, 0.56, 0.46))),
        ( 0.00, 0.0,  0.00, 0.94, "skin_female",     "garment_kurti_jeans",  "hair_woman_half_up",   ((0.76, 0.52, 0.56), (0.09, 0.14, 0.24), (0.78, 0.66, 0.44), (0.64, 0.52, 0.42))),
        ( 0.95, 0.0, -0.05, 0.94, "skin_female",     "garment_saree",        "hair_woman_sleek_bun", ((0.44, 0.14, 0.20), (0.36, 0.12, 0.17), (0.76, 0.62, 0.34), (0.72, 0.66, 0.56))),
        ( 1.90, 0.0, -0.09, 1.00, "skin_male_young", "garment_modern_shirt", "hair_man_modern",      ((0.58, 0.70, 0.80), (0.12, 0.15, 0.22), (0.64, 0.58, 0.48), (0.22, 0.15, 0.11))),
        ( 2.85, 0.0, -0.14, 1.00, "skin_male_sober", "garment_sober_jacket", "hair_man_sober",       ((0.52, 0.48, 0.42), (0.12, 0.14, 0.19), (0.64, 0.56, 0.42), (0.86, 0.85, 0.82))),
    ]
    mat_skin = make_skin_mat("prev_skin", (0.82, 0.62, 0.48))  # Fair warm North Indian studio tone
    mat_hair = make_mat("prev_hair", (0.06, 0.045, 0.04), rough=0.68, use_vcol=True)

    for idx_c, (cx, cy, rz, sc, sk_k, gm_k, hr_k, pal) in enumerate(lineup):
        mg = make_mat(f"prev_g_{idx_c}", (1, 1, 1), rough=0.68, use_vcol=True, palette=pal)
        for mesh_k, mat in [(sk_k, mat_skin), (gm_k, mg), (hr_k, mat_hair)]:
            o = bpy.data.objects.new(f"p_{idx_c}_{mesh_k}", objs_by_name[mesh_k])
            o.location = (cx, cy, 0.0)
            o.rotation_euler = (0.0, 0.0, rz)
            o.scale = (sc, sc, sc)
            o.data.materials.clear(); o.data.materials.append(mat)
            bpy.context.collection.objects.link(o)

    bpy.ops.mesh.primitive_plane_add(size=16, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(make_mat("prev_floor", (0.22, 0.20, 0.18), rough=0.78))

    def add_light(name, loc, energy, color, size=3.2):
        ld = bpy.data.lights.new(name, type='AREA'); ld.energy = energy; ld.color = color; ld.size = size
        lo = bpy.data.objects.new(name, ld); lo.location = loc
        lo.rotation_euler = (Vector((0, 0, 1.0)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.collection.objects.link(lo)

    add_light("KeyWarm", (3.2, 6.0, 3.2), 420, (1.0, 0.94, 0.86), 3.4)
    add_light("FillCool", (-3.8, 5.2, 2.4), 210, (0.86, 0.92, 1.0), 3.6)
    add_light("RimSun", (0.0, -4.0, 2.8), 240, (1.0, 0.90, 0.72), 2.8)

    cam_d = bpy.data.cameras.new("Cam"); cam_d.lens = 48
    cam_o = bpy.data.objects.new("Cam", cam_d)
    cam_o.location = (0.0, 9.2, 1.18)
    cam_o.rotation_euler = (Vector((0.0, 0.0, 0.92)) - cam_o.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(cam_o)
    scene.camera = cam_o

    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 18
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1800
    scene.render.resolution_y = 760
    scene.render.filepath = preview_path
    if scene.world is None:
        scene.world = bpy.data.worlds.new("World")
    bg = scene.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.14, 0.16, 0.20, 1.0)
        bg.inputs[1].default_value = 0.70
    bpy.ops.render.render(write_still=True)
    print(f"Rendered Blender preview -> {preview_path}")


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    print(f"Loading CC0 MakeHuman base from {SRC_JS} ...")
    meta, base = load_base_avatar(SRC_JS)
    bone_pts = {b["name"]: (float(b["pos"][0]), float(-b["pos"][2]), float(b["pos"][1])) for b in meta["bones"]}

    skin_raw = build_bl_object("skin_raw", base["skin.skin"])
    eyes_raw = build_bl_object("eyes_raw", base["eyes"])
    lashes_raw = build_bl_object("lashes_raw", base["lashes"])
    shirt_raw = build_bl_object("shirt_base", base["shirt.shirt"])
    joggers_raw = build_bl_object("joggers_base", base["joggers"])
    shoes_raw = build_bl_object("shoes_base", base["shoes.shoeUpper"])

    # Preserve outer face geometry with near-zero decimation (w = 0.005) while trimming torso/hidden areas cleanly!
    decimate_preserving_uv_weights(skin_raw, 0.165, protect_face=True)
    decimate_preserving_uv_weights(eyes_raw, 0.24, protect_face=False)

    # 4 Distinct High-Detail Sculpted North Indian Bodies (skin + tracked eyes + 3D blinking lashes merged!)
    skin_male_young = sculpt_male_young_skin(skin_raw, eyes_raw, lashes_raw)
    skin_male_sober = sculpt_male_sober_skin(skin_raw, eyes_raw, lashes_raw)
    skin_boy = sculpt_boy_skin(skin_raw, eyes_raw, lashes_raw)
    skin_female = sculpt_female_skin(skin_raw, eyes_raw, lashes_raw)

    # 9 Decent, Sober, Modern & Festive Outfits
    garment_saree = build_saree_garment(shirt_raw, shoes_raw)
    garment_kurti_jeans = build_kurti_jeans_garment(shirt_raw, joggers_raw, shoes_raw, skin_female, bone_pts)
    garment_sober_dress = build_sober_dress_garment(shirt_raw, shoes_raw, skin_female, bone_pts)
    garment_lehenga = build_lehenga_garment(shirt_raw, shoes_raw)
    garment_kurta_pyjama = build_kurta_pyjama_garment(shirt_raw, joggers_raw, shoes_raw, skin_male_young, bone_pts)
    garment_modern_shirt = build_modern_shirt_garment(shirt_raw, joggers_raw, shoes_raw, skin_male_young, bone_pts)
    garment_sober_jacket = build_sober_jacket_garment(shirt_raw, joggers_raw, shoes_raw, skin_male_sober, bone_pts)
    garment_school_boy = build_school_boy_garment(shirt_raw, joggers_raw, shoes_raw, skin_boy, bone_pts)
    garment_boy_casual = build_boy_casual_garment(shirt_raw, joggers_raw, shoes_raw, skin_boy, bone_pts)

    # 6 Groomed Natural Modern Hairstyles (pushed cleanly outside each exact sculpted skull -> ZERO forehead clipping!)
    hc_man = make_head_collider(skin_male_young, "hc_man")
    hc_boy = make_head_collider(skin_boy, "hc_boy")
    hc_fem = make_head_collider(skin_female, "hc_fem")

    hair_boy_neat = build_hair_boy_neat(hc_boy)
    hair_man_modern = build_hair_man_modern(hc_man)
    hair_man_sober = build_hair_man_sober(hc_man)
    hair_woman_waves = build_hair_woman_waves(hc_fem)
    hair_woman_half_up = build_hair_woman_half_up(hc_fem)
    hair_woman_sleek_bun = build_hair_woman_sleek_bun(hc_fem)

    for hc in (hc_man, hc_boy, hc_fem):
        bpy.data.objects.remove(hc, do_unlink=True)

    export_objs = {
        "skin_male_young": skin_male_young,
        "skin_male_sober": skin_male_sober,
        "skin_boy": skin_boy,
        "skin_female": skin_female,
        "garment_saree": garment_saree,
        "garment_kurti_jeans": garment_kurti_jeans,
        "garment_sober_dress": garment_sober_dress,
        "garment_lehenga": garment_lehenga,
        "garment_kurta_pyjama": garment_kurta_pyjama,
        "garment_modern_shirt": garment_modern_shirt,
        "garment_sober_jacket": garment_sober_jacket,
        "garment_school_boy": garment_school_boy,
        "garment_boy_casual": garment_boy_casual,
        "hair_boy_neat": hair_boy_neat,
        "hair_man_modern": hair_man_modern,
        "hair_man_sober": hair_man_sober,
        "hair_woman_waves": hair_woman_waves,
        "hair_woman_half_up": hair_woman_half_up,
        "hair_woman_sleek_bun": hair_woman_sleek_bun,
    }

    print("Extracting & packing quantized 30-bone Realistic Fair North Indian Avatar meshes...")
    parts = {k: extract_mesh_arrays(o) for k, o in export_objs.items()}
    pack_diwali_asset(parts, DST_JS)

    if ARGS.preview:
        meshes_only = {k: o.data for k, o in export_objs.items()}
        render_preview(meshes_only, ARGS.preview)


if __name__ == "__main__":
    main()
