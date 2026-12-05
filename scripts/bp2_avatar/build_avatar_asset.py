"""Build the Bungalow Part 2 live-mode character asset (Nathan / companion).

Run inside Blender 5.2 with the MPFB (MakeHuman) extension available:

    BLENDER_USER_RESOURCES=<dir> BLENDER_USER_EXTENSIONS=<dir>/extensions \
        blender -b --python scripts/bp2_avatar/build_avatar_asset.py -- --out <dir> [--preview]

Source geometry: the MakeHuman hm08 base mesh, morph targets, default rig and skin weights
bundled with MPFB 2.0.18, all CC0-1.0 (see licenses/viewer-js/ for the notice). No network.

Output (<out>/):
    avatar.bin        compact quantised geometry + skin weights (little endian, see pack.py)
    avatar.json       skeleton, mesh table, landmarks
    raster.npz        UV-space position/normal/mask rasters used by paint_textures.py
    preview-*.png     diagnostic renders when --preview is given

The character is baked into an arms-down, legs-vertical rest pose whose joints are axis aligned
so the hand-written Euler animation and two-bone IK in web/viewer/src/bungalow-live keep working:
every limb bone's child sits exactly at (0, -length, 0).
"""
import argparse
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# ----------------------------------------------------------------------------- arguments
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--preview", action="store_true")
ap.add_argument("--stage", default="all")
ARGS = ap.parse_args(argv)
OUT = os.path.abspath(ARGS.out)
os.makedirs(OUT, exist_ok=True)

SOLE = 0.026            # sneaker sole thickness; barefoot body is lifted by this much
TARGET_HEIGHT = 1.790   # crown height in shoes (metres)

# Runtime skeleton. The first 20 indices are the legacy RealisticAvatar order.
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
PARENT = {
    "hips": None, "spine": "hips", "spine1": "spine", "spine2": "spine1", "neck": "spine2", "head": "neck",
    "clavL": "spine2", "uarmL": "clavL", "farmL": "uarmL", "handL": "farmL",
    "clavR": "spine2", "uarmR": "clavR", "farmR": "uarmR", "handR": "farmR",
    "thighL": "hips", "shinL": "thighL", "footL": "shinL",
    "thighR": "hips", "shinR": "thighR", "footR": "shinR",
    "eyeL": "head", "eyeR": "head", "lidL": "head", "lidR": "head",
    "gripL": "handL", "midL": "gripL", "thumbL": "handL",
    "gripR": "handR", "midR": "gripR", "thumbR": "handR",
}


def mh_side(runtime_side):
    """Runtime L (-X in three.js, the character's left) is MakeHuman .L (+X in Blender, facing -Y)."""
    return runtime_side


def runtime_bone_for(mh):
    """Map a MakeHuman default-rig bone name onto the runtime skeleton."""
    side = "L" if mh.endswith(".L") else "R" if mh.endswith(".R") else ""
    base = mh[:-2] if side else mh
    if base in ("root", "pelvis", "spine05"):
        return "hips"
    if base in ("spine04", "spine03"):
        return "spine"
    if base == "spine02":
        return "spine1"
    if base in ("spine01", "breast"):
        return "spine2"
    if base in ("neck01", "neck02"):
        return "neck"
    if base in ("clavicle", "shoulder01"):
        return "clav" + side
    if base.startswith("upperarm"):
        return "uarm" + side
    if base.startswith("lowerarm"):
        return "farm" + side
    if base.startswith("finger1-"):
        return "thumb" + side
    if base.startswith("finger") and base.endswith("-1"):
        return "grip" + side
    if base.startswith("finger"):
        return "mid" + side
    if base == "wrist" or base.startswith("metacarpal"):
        return "hand" + side
    if base.startswith("upperleg"):
        return "thigh" + side
    if base.startswith("lowerleg"):
        return "shin" + side
    if base == "foot" or base.startswith("toe"):
        return "foot" + side
    if base == "eye":
        return "eye" + side
    if base == "orbicularis03":
        return "lid" + side
    return "head"  # neck03, head, jaw, tongue and every facial bone


# ----------------------------------------------------------------------------- 1. human + rig
def enable_mpfb():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")


def create_human():
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    from bl_ext.user_default.mpfb.services.targetservice import TargetService

    macro = {
        "gender": 1.0, "age": 0.46, "muscle": 0.58, "weight": 0.47, "proportions": 0.66,
        "height": 0.55, "cupsize": 0.5, "firmness": 0.5,
        "race": {"asian": 0.08, "caucasian": 0.86, "african": 0.06},
    }
    bm = HumanService.create_human(mask_helpers=False, detailed_helpers=True, extra_vertex_groups=True,
                                   feet_on_ground=True, scale=0.1, macro_detail_dict=macro)
    details = {
        # lean, lightly athletic young build
        "arms/l-upperarm-shoulder-muscle-incr": 0.12, "arms/r-upperarm-shoulder-muscle-incr": 0.12,
        "arms/l-upperarm-muscle-incr": 0.18, "arms/r-upperarm-muscle-incr": 0.18,
        "arms/l-lowerarm-muscle-incr": 0.28, "arms/r-lowerarm-muscle-incr": 0.28,
        "torso/torso-muscle-pectoral-incr": 0.10, "torso/torso-muscle-dorsi-incr": 0.08,
        "torso/torso-vshape-incr": 0.22, "torso/measure-shoulder-dist-incr": 0.20,
        "legs/l-upperleg-muscle-incr": 0.28, "legs/r-upperleg-muscle-incr": 0.28,
        "legs/l-lowerleg-muscle-incr": 0.32, "legs/r-lowerleg-muscle-incr": 0.32,
        "neck/measure-neck-circ-incr": 0.05, "neck/neck-scale-vert-decr": 0.12,
        "stomach/stomach-tone-incr": 0.5,
        # face: long lean oval, tall forehead, high cheekbones over slim cheeks, clean narrow jaw and
        # chin, slender straight nose, level brows set close over bright eyes, a wide easy mouth
        "head/head-oval": 0.42, "head/head-invertedtriangular": 0.16, "head/head-age-decr": 0.22,
        "head/head-scale-horiz-decr": 0.10, "head/head-fat-decr": 0.20,
        "forehead/forehead-scale-vert-incr": 0.22, "forehead/forehead-temple-decr": 0.10,
        "chin/chin-width-decr": 0.22, "chin/chin-height-incr": 0.14, "chin/chin-prominent-incr": 0.16,
        "chin/chin-bones-incr": 0.26, "chin/chin-jaw-drop-decr": 0.10,
        "cheek/l-cheek-bones-incr": 0.34, "cheek/r-cheek-bones-incr": 0.34,
        "cheek/l-cheek-volume-decr": 0.26, "cheek/r-cheek-volume-decr": 0.26,
        "cheek/l-cheek-inner-decr": 0.12, "cheek/r-cheek-inner-decr": 0.12,
        "nose/nose-hump-decr": 0.25, "nose/nose-width1-decr": 0.15, "nose/nose-width2-decr": 0.26,
        "nose/nose-width3-decr": 0.24, "nose/nose-point-up": 0.12, "nose/nose-scale-vert-incr": 0.08,
        "nose/nose-volume-decr": 0.15, "nose/nose-nostrils-width-decr": 0.15,
        "eyes/l-eye-scale-incr": 0.10, "eyes/r-eye-scale-incr": 0.10,
        "eyes/l-eye-push2-in": 0.15, "eyes/r-eye-push2-in": 0.15,
        "eyes/l-eye-bag-decr": 0.4, "eyes/r-eye-bag-decr": 0.4,
        "eyebrows/eyebrows-trans-down": 0.25, "eyebrows/eyebrows-angle-down": 0.05,
        "mouth/mouth-scale-horiz-incr": 0.14, "mouth/mouth-angles-up": 0.34,
        "mouth/mouth-cupidsbow-incr": 0.22, "mouth/mouth-upperlip-volume-decr": 0.18,
        "mouth/mouth-lowerlip-volume-decr": 0.08, "mouth/mouth-dimples-in": 0.20,
        "ears/l-ear-wing-decr": 0.12, "ears/r-ear-wing-decr": 0.12,
        "ears/l-ear-scale-decr": 0.10, "ears/r-ear-scale-decr": 0.10,
    }
    for name, weight in details.items():
        path = TargetService.target_full_path(name.split("/")[-1])
        if not path:
            raise RuntimeError("missing target " + name)
        TargetService.load_target(bm, path, weight=weight, name=name.split("/")[-1])
    TargetService.bake_targets(bm)
    rig = HumanService.add_builtin_rig(bm, "default", import_weights=True)
    return bm, rig


def head_of(rig, name):
    return (rig.matrix_world @ rig.pose.bones[name].matrix).to_translation()


def rotate_pose_bone_world(rig, name, rot):
    """Rotate a pose bone about its own head by a world-space rotation."""
    pb = rig.pose.bones[name]
    m = pb.matrix.copy()
    head = m.to_translation()
    pb.matrix = Matrix.Translation(head) @ rot.to_matrix().to_4x4() @ Matrix.Translation(-head) @ m
    bpy.context.view_layer.update()


def aim_chain(rig, bone, child, direction, share=1.0):
    d = (head_of(rig, child) - head_of(rig, bone)).normalized()
    q = d.rotation_difference(Vector(direction).normalized())
    if share < 1.0:
        q = Quaternion().slerp(q, share)
    rotate_pose_bone_world(rig, bone, q)


def bake_rest_pose(bm, rig):
    """Arms straight down, legs vertical, relaxed fingers; then freeze as the new rest shape."""
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="POSE")
    down = (0, 0, -1)
    for s in ("L", "R"):
        aim_chain(rig, "clavicle." + s, "upperarm01." + s,
                  ((1 if s == "L" else -1) * 1.0, 0.0, -0.06), share=0.35)
        aim_chain(rig, "upperarm01." + s, "lowerarm01." + s, down)
        aim_chain(rig, "lowerarm01." + s, "wrist." + s, down)
        # hand: keep the middle finger knuckle below the wrist so the hand hangs in line
        aim_chain(rig, "wrist." + s, "finger3-1." + s, (0, -0.10, -1), share=0.85)
        # relaxed curl
        w = head_of(rig, "wrist." + s)
        idx = head_of(rig, "finger2-1." + s)
        pinky = head_of(rig, "finger5-1." + s)
        palm_n = (idx - w).cross(pinky - w).normalized()
        inward = Vector((-1 if s == "L" else 1, 0, 0))
        if palm_n.dot(inward) < 0:
            palm_n.negate()
        for f, scale in (("2", 0.8), ("3", 1.0), ("4", 1.15), ("5", 1.3)):
            for seg, ang in (("1", 18), ("2", 26), ("3", 15)):
                name = "finger%s-%s.%s" % (f, seg, s)
                pb = rig.pose.bones[name]
                d = (rig.matrix_world @ pb.matrix).to_3x3() @ Vector((0, 1, 0))
                axis = d.cross(palm_n).normalized()
                rotate_pose_bone_world(rig, name, Quaternion(axis, math.radians(ang * scale)))
        for seg, ang in (("2", 10), ("3", 12)):
            name = "finger1-%s.%s" % (seg, s)
            pb = rig.pose.bones[name]
            d = (rig.matrix_world @ pb.matrix).to_3x3() @ Vector((0, 1, 0))
            axis = d.cross(palm_n).normalized()
            rotate_pose_bone_world(rig, name, Quaternion(axis, math.radians(ang)))
        # legs
        foot_m = rig.pose.bones["foot." + s].matrix.copy()
        aim_chain(rig, "upperleg01." + s, "lowerleg01." + s, down)
        aim_chain(rig, "lowerleg01." + s, "foot." + s, down)
        pb = rig.pose.bones["foot." + s]
        head = pb.matrix.to_translation()
        m = foot_m.copy()
        m.translation = head
        pb.matrix = m
        bpy.context.view_layer.update()

    joints = {}
    grab = {
        "hips": "root", "spine": "spine04", "spine1": "spine02", "spine2": "spine01",
        "neck": "neck01", "head": "head",
    }
    for k, v in grab.items():
        joints[k] = head_of(rig, v).copy()
    for s in ("L", "R"):
        joints["clav" + s] = head_of(rig, "clavicle." + s).copy()
        joints["uarm" + s] = head_of(rig, "upperarm01." + s).copy()
        joints["farm" + s] = head_of(rig, "lowerarm01." + s).copy()
        joints["hand" + s] = head_of(rig, "wrist." + s).copy()
        joints["thigh" + s] = head_of(rig, "upperleg01." + s).copy()
        joints["shin" + s] = head_of(rig, "lowerleg01." + s).copy()
        joints["foot" + s] = head_of(rig, "foot." + s).copy()
        joints["eye" + s] = head_of(rig, "eye." + s).copy()
        joints["lid" + s] = head_of(rig, "orbicularis03." + s).copy()
        joints["grip" + s] = sum((head_of(rig, "finger%d-1.%s" % (f, s)) for f in (2, 3, 4, 5)), Vector()) / 4
        joints["mid" + s] = sum((head_of(rig, "finger%d-2.%s" % (f, s)) for f in (2, 3, 4, 5)), Vector()) / 4
        joints["thumb" + s] = head_of(rig, "finger1-1." + s).copy()
        joints["_knuckle" + s] = head_of(rig, "finger3-1." + s).copy()
        joints["_index" + s] = head_of(rig, "finger2-1." + s).copy()
        joints["_pinky" + s] = head_of(rig, "finger5-1." + s).copy()
    bpy.ops.object.mode_set(mode="OBJECT")

    bpy.context.view_layer.objects.active = bm
    bm.select_set(True)
    for mod in list(bm.modifiers):
        if mod.type == "ARMATURE":
            bpy.ops.object.modifier_apply(modifier=mod.name)
        else:
            bm.modifiers.remove(mod)
    return joints


# ----------------------------------------------------------------------------- preview
def render_views(tag, objs_colors, views, res=(900, 1200), ortho=None):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "OBJECT"
    scene.display.shading.show_cavity = True
    scene.display.shading.cavity_type = "BOTH"
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.film_transparent = False
    if scene.world is None:
        scene.world = bpy.data.worlds.new("w")
    for obj, col in objs_colors:
        obj.color = col
    cam_data = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    for name, loc, target, lens in views:
        cam.location = loc
        d = Vector(target) - Vector(loc)
        cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        cam_data.lens = lens
        scene.render.filepath = os.path.join(OUT, "preview-%s-%s.png" % (tag, name))
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)



# ----------------------------------------------------------------------------- 2. numpy helpers
def get_co(obj):
    a = np.empty(len(obj.data.vertices) * 3, np.float64)
    obj.data.vertices.foreach_get("co", a)
    return a.reshape(-1, 3)


def set_co(obj, co):
    obj.data.vertices.foreach_set("co", np.asarray(co, np.float64).ravel())
    obj.data.update()


def get_normals(obj):
    obj.data.update()
    a = np.empty(len(obj.data.vertices) * 3, np.float32)
    obj.data.vertex_normals.foreach_get("vector", a)
    return a.reshape(-1, 3).astype(np.float64)


def vg(obj, name):
    out = np.zeros(len(obj.data.vertices))
    if name not in obj.vertex_groups:
        return out
    gi = obj.vertex_groups[name].index
    for v in obj.data.vertices:
        for g in v.groups:
            if g.group == gi:
                out[v.index] = g.weight
    return out


def vg_sum(obj, names):
    out = np.zeros(len(obj.data.vertices))
    idx = {obj.vertex_groups[n].index for n in names if n in obj.vertex_groups}
    for v in obj.data.vertices:
        for g in v.groups:
            if g.group in idx:
                out[v.index] += g.weight
    return out


def set_vg(obj, name, values, eps=1e-4):
    if name in obj.vertex_groups:
        obj.vertex_groups.remove(obj.vertex_groups[name])
    g = obj.vertex_groups.new(name=name)
    for i in np.nonzero(values > eps)[0]:
        g.add([int(i)], float(values[i]), "REPLACE")


def edges_of(obj):
    a = np.empty(len(obj.data.edges) * 2, np.int32)
    obj.data.edges.foreach_get("vertices", a)
    return a.reshape(-1, 2)


def boundary_mask(obj):
    b = bmesh.new()
    b.from_mesh(obj.data)
    m = np.zeros(len(b.verts), bool)
    be = []
    for e in b.edges:
        if e.is_boundary:
            m[e.verts[0].index] = m[e.verts[1].index] = True
            be.append((e.verts[0].index, e.verts[1].index))
    b.free()
    return m, np.array(be, np.int32).reshape(-1, 2)


def laplacian(co, edges, iters, lam=0.5, bmask=None, bedges=None, weight=None):
    co = co.copy()
    n = len(co)
    for _ in range(iters):
        acc = np.zeros_like(co)
        cnt = np.zeros(n)
        np.add.at(acc, edges[:, 0], co[edges[:, 1]])
        np.add.at(acc, edges[:, 1], co[edges[:, 0]])
        np.add.at(cnt, edges[:, 0], 1)
        np.add.at(cnt, edges[:, 1], 1)
        avg = acc / np.maximum(cnt, 1)[:, None]
        if bmask is not None and len(bedges):
            acc2 = np.zeros_like(co)
            cnt2 = np.zeros(n)
            np.add.at(acc2, bedges[:, 0], co[bedges[:, 1]])
            np.add.at(acc2, bedges[:, 1], co[bedges[:, 0]])
            np.add.at(cnt2, bedges[:, 0], 1)
            np.add.at(cnt2, bedges[:, 1], 1)
            avg[bmask] = (acc2 / np.maximum(cnt2, 1)[:, None])[bmask]
        l = lam if weight is None else (lam * weight)[:, None]
        co = co + (avg - co) * l
    return co


def smooth_scalar(val, edges, iters, lam=0.5):
    return laplacian(val.reshape(-1, 1), edges, iters, lam)[:, 0]


def sstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def copy_part(src, name, keep_face):
    """Duplicate `src` keeping only faces whose vertex index tuple passes keep_face(face)."""
    o = src.copy()
    o.data = src.data.copy()
    o.name = name
    bpy.context.scene.collection.objects.link(o)
    b = bmesh.new()
    b.from_mesh(o.data)
    dele = [f for f in b.faces if not keep_face(f)]
    bmesh.ops.delete(b, geom=dele, context="FACES")
    loose = [v for v in b.verts if not v.link_faces]
    bmesh.ops.delete(b, geom=loose, context="VERTS")
    b.to_mesh(o.data)
    b.free()
    for m in list(o.modifiers):
        o.modifiers.remove(m)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def add_subsurf(obj, levels=1):
    m = obj.modifiers.new("subd", "SUBSURF")
    m.levels = m.render_levels = levels
    m.boundary_smooth = "ALL"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=m.name)


def set_material_slots(obj, names):
    obj.data.materials.clear()
    for n in names:
        mat = bpy.data.materials.get(n) or bpy.data.materials.new(n)
        obj.data.materials.append(mat)


# ----------------------------------------------------------------------------- 3. retarget + scale
def retarget_weights(bm, rig):
    me = bm.data
    names = {g.index: g.name for g in bm.vertex_groups}
    bone_names = {b.name for b in rig.data.bones}
    W = np.zeros((len(me.vertices), len(BONES)), np.float32)
    for v in me.vertices:
        for g in v.groups:
            n = names[g.group]
            if n in bone_names:
                W[v.index, BI[runtime_bone_for(n)]] += g.weight
    s = W.sum(1)
    s[s == 0] = 1
    W /= s[:, None]
    mw = bm.matrix_world.copy()
    bm.parent = None
    bm.matrix_world = mw
    for g in list(bm.vertex_groups):
        if g.name in bone_names:
            bm.vertex_groups.remove(g)
    for j, n in enumerate(BONES):
        set_vg(bm, "rt_" + n, W[:, j])
    bpy.data.objects.remove(rig)
    bpy.context.view_layer.objects.active = bm
    bpy.ops.object.select_all(action="DESELECT")
    bm.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def scale_and_center(bm, joints):
    co = get_co(bm)
    body = vg(bm, "body") > 0
    zmin, zmax = co[body, 2].min(), co[body, 2].max()
    k = (TARGET_HEIGHT - SOLE) / (zmax - zmin)
    y0 = joints["thighL"].y

    def tf(p):
        return np.array([p[0] * k, (p[1] - y0) * k, (p[2] - zmin) * k + SOLE])

    co2 = np.stack([co[:, 0] * k, (co[:, 1] - y0) * k, (co[:, 2] - zmin) * k + SOLE], 1)
    set_co(bm, co2)
    J = {n: tf(v) for n, v in joints.items()}
    J["hips"] = np.array([0.0, 0.0, J["thighL"][2] + 0.01])
    # keep limb children exactly below their parents and mirror-symmetric
    for s in ("L", "R"):
        for a, b_ in (("uarm", "farm"), ("farm", "hand"), ("thigh", "shin"), ("shin", "foot")):
            J[b_ + s][0] = J[a + s][0]
            J[b_ + s][1] = J[a + s][1]
    for n in ("spine", "spine1", "spine2", "neck", "head"):
        J[n][0] = 0.0
    return J, k


# ----------------------------------------------------------------------------- 4. garments
class Body:
    """Shared measurements of the rest-posed body used by every garment builder."""

    def __init__(self, src, J):
        self.J = J
        co = get_co(src)
        polys = [tuple(p.vertices) for p in src.data.polygons]
        body = vg(src, "body") > 0
        self.body_faces = [p for p in polys if all(body[i] for i in p)]
        self.bvh = BVHTree.FromPolygons([Vector(c) for c in co], self.body_faces)
        armw = arm_weight(src)
        self.arm_bvh = BVHTree.FromPolygons([Vector(c) for c in co], [p for p in self.body_faces if armw[list(p)].mean() > 0.5])
        self.z_sleeve = J["uarmL"][2] - 0.60 * (J["uarmL"][2] - J["farmL"][2])
        self.z_hem = J["thighL"][2] - 0.085
        self.z_waist = J["thighL"][2] + 0.085
        self.z_cuff = J["footL"][2] + 0.012
        self.z_chest = J["spine2"][2] + 0.06
        # crew-neck collar plane z = c0 + ck * y  (back of the neck is +y and sits higher)
        self.collar_radius = 0.074
        self.collar_pts = None

    def above_collar(self, c, margin):
        """True when point c lies inside/above the collar opening (kept as visible neck skin)."""
        J = self.J
        if c[2] > J["neck"][2] + 0.035:
            return True
        d = np.linalg.norm(self.collar_pts - c, axis=1)
        q = self.collar_pts[int(d.argmin())]
        ax = np.array([0.0, J["neck"][1]])
        return c[2] > q[2] - margin and np.linalg.norm(c[:2] - ax) < np.linalg.norm(q[:2] - ax) + 0.02

    def push_out(self, co, clearance, sleeve=None):
        """Keep cloth at least `clearance` off the skin. Sleeve vertices are measured against the
        arm alone, so a sleeve always encloses its arm and is never shoved into it by the ribcage."""
        out = co.copy()
        for i, p in enumerate(co):
            tree = self.arm_bvh if sleeve is not None and sleeve[i] else self.bvh
            loc, nrm, _idx, _d = tree.find_nearest(Vector(p))
            if loc is None:
                continue
            signed = (Vector(p) - loc).dot(nrm)
            c = clearance[i] if hasattr(clearance, "__len__") else clearance
            if signed < c:
                out[i] = np.array(loc + nrm * c)
        return out


def _hull2d(pts):
    pts = sorted(set(map(tuple, np.round(pts, 6))))
    if len(pts) < 3:
        return pts

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    lower, upper = [], []
    for q in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], q) <= 0:
            lower.pop()
        lower.append(q)
    for q in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], q) <= 0:
            upper.pop()
        upper.append(q)
    return lower[:-1] + upper[:-1]


def hang_as_tube(co, select, blend, window=0.016):
    """Let cloth hang off the body's widest points: push each selected vertex out to the convex
    hull of its own horizontal slice, so furrows and clefts are bridged instead of followed."""
    out = co.copy()
    idx = np.nonzero(select)[0]
    zsel = co[idx, 2]
    for i in idx:
        if blend[i] <= 1e-3:
            continue
        ring = idx[np.abs(zsel - co[i, 2]) < window]
        if len(ring) < 8:
            continue
        hull = np.array(_hull2d(co[ring, :2]))
        if len(hull) < 3:
            continue
        c = hull.mean(0)
        d = co[i, :2] - c
        r = np.linalg.norm(d)
        if r < 1e-6:
            continue
        d /= r
        p, q = hull, np.roll(hull, -1, 0)
        e = q - p
        den = d[0] * e[:, 1] - d[1] * e[:, 0]
        ok = np.abs(den) > 1e-12
        w = p - c
        t = np.where(ok, (w[:, 0] * e[:, 1] - w[:, 1] * e[:, 0]) / np.where(ok, den, 1), -1)
        u = np.where(ok, (w[:, 0] * d[1] - w[:, 1] * d[0]) / np.where(ok, den, 1), -1)
        good = ok & (t > 0) & (u >= -1e-6) & (u <= 1 + 1e-6)
        if not good.any():
            continue
        rh = t[good].max()
        if rh > r:
            out[i, :2] = c + d * (r + (rh - r) * blend[i])
    return out


def arm_weight(obj):
    return vg_sum(obj, ["rt_" + b + s for s in "LR" for b in ("uarm", "farm", "hand", "grip", "mid", "thumb")])


def extrude_rim(obj, depth=0.014, inset=0.004, mat_index=None):
    """Fold every open edge inwards so hems and openings read as thick fabric, not paper."""
    b = bmesh.new()
    b.from_mesh(obj.data)
    b.normal_update()
    bedges = [e for e in b.edges if e.is_boundary]
    info = {}
    for e in bedges:
        f = e.link_faces[0]
        for v in e.verts:
            inner = f.calc_center_median() - v.co
            info.setdefault(v.index, [v.normal.copy(), Vector()])
            info[v.index][1] += inner
    ret = bmesh.ops.extrude_edge_only(b, edges=bedges)
    new_verts = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]
    new_faces = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMFace)]
    # extruded verts sit exactly on their originals: match by position
    kd = KDTree(len(info))
    b.verts.ensure_lookup_table()
    for i in info:
        kd.insert(b.verts[i].co, i)
    kd.balance()
    for v in new_verts:
        _co, i, _d = kd.find(v.co)
        n, inner = info[i]
        inner = inner - n * inner.dot(n)
        if inner.length > 1e-9:
            inner.normalize()
        v.co += -n * inset + inner * depth
    for f in new_faces:
        f.smooth = True
        if mat_index is not None:
            f.material_index = mat_index
    b.to_mesh(obj.data)
    b.free()


def bisect_region(obj, z, keep_above, arm_pred):
    """Cut the mesh at height z, only through vertices whose arm weight passes arm_pred."""
    b = bmesh.new()
    b.from_mesh(obj.data)
    dl = b.verts.layers.deform.active
    arm_idx = {obj.vertex_groups[n].index for n in
               ["rt_" + b + sd for sd in "LR" for b in ("uarm", "farm", "hand", "grip", "mid", "thumb")] if n in obj.vertex_groups}
    vs = {v for v in b.verts if arm_pred(sum(w for g, w in v[dl].items() if g in arm_idx))}
    ge = [e for e in b.edges if e.verts[0] in vs and e.verts[1] in vs]
    gf = [f for f in b.faces if all(v in vs for v in f.verts)]
    bmesh.ops.bisect_plane(b, geom=list(vs) + ge + gf, dist=1e-5, plane_co=(0, 0, z), plane_no=(0, 0, 1),
                           clear_inner=keep_above, clear_outer=not keep_above)
    for f in b.faces:
        f.smooth = True
    b.to_mesh(obj.data)
    b.free()


def peel_collar(obj, B, max_rings=12):
    """Remove edge rings from the top of the turtleneck shell until the opening sits at the neck base."""
    J = B.J
    b = bmesh.new()
    b.from_mesh(obj.data)
    ax = Vector((0, J["neck"][1], 0))
    chosen = None
    for ring in range(max_rings):
        top = {v for e in b.edges if e.is_boundary for v in e.verts
               if v.co.z > J["neck"][2] - 0.09 and abs(v.co.x) < 0.14}
        if not top:
            break
        rad = np.mean([(Vector((v.co.x, v.co.y, 0)) - ax).length for v in top])
        zs = [v.co.z for v in top]
        print("COLLAR ring %d n=%d rad=%.4f z=%.4f..%.4f" % (ring, len(top), rad, min(zs), max(zs)))
        if rad >= B.collar_radius:
            chosen = ring
            break
        bmesh.ops.delete(b, geom=list({f for v in top for f in v.link_faces}), context="FACES")
        bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context="VERTS")
    top = [v for e in b.edges if e.is_boundary for v in e.verts
           if v.co.z > J["neck"][2] - 0.10 and abs(v.co.x) < 0.14]
    B.collar_pts = np.array([tuple(v.co) for v in top])
    b.to_mesh(obj.data)
    b.free()


def build_shirt(src, B):
    J = B.J
    co = get_co(src)
    arm = arm_weight(src)
    tights = vg(src, "helper-tights") > 0

    def keep(f):
        idx = [v.index for v in f.verts]
        if not all(tights[i] for i in idx):
            return False
        c = co[idx].mean(0)
        if arm[idx].mean() > 0.5:
            return c[2] > B.z_sleeve - 0.06
        return c[2] > B.z_hem - 0.07

    o = copy_part(src, "shirt", keep)
    set_material_slots(o, ["shirt", "shirtTrim"])
    bisect_region(o, B.z_sleeve, True, lambda a: a > 0.5)
    bisect_region(o, B.z_hem, True, lambda a: a <= 0.5)
    peel_collar(o, B)
    co = get_co(o)
    arm = arm_weight(o)
    bm_, bedges = boundary_mask(o)
    is_sleeve_b = bm_ & (np.abs(co[:, 2] - B.z_sleeve) < 2e-3) & (arm > 0.5)
    is_hem_b = bm_ & (np.abs(co[:, 2] - B.z_hem) < 2e-3)
    is_col_b = bm_ & ~is_sleeve_b & ~is_hem_b
    col_z0 = co[:, 2].copy()

    def resnap(c):
        c[is_sleeve_b, 2] = B.z_sleeve
        c[is_hem_b, 2] = B.z_hem
        return c

    co = resnap(co)
    set_co(o, co)
    n = get_normals(o)
    z = co[:, 2]
    drape = sstep(B.z_chest, B.z_hem + 0.04, z)
    belly = sstep(0.0, -0.06, co[:, 1]) * sstep(B.z_hem + 0.04, B.z_hem + 0.16, z)   # the front hangs straight off the chest
    torso_off = 0.009 + (0.016 - 0.010 * belly) * drape
    t_sl = sstep(J["uarmL"][2] + 0.01, B.z_sleeve, z)
    sleeve_off = 0.009 + 0.010 * t_sl
    a = sstep(0.35, 0.65, arm)
    off = torso_off * (1 - a) + sleeve_off * a
    dcol = np.array([np.linalg.norm(B.collar_pts - p, axis=1).min() for p in co])
    near_collar = sstep(0.06, 0.0, dcol)
    off = off * (1 - 0.55 * near_collar)
    co = co + n * off[:, None]
    co = resnap(co)
    edges = edges_of(o)
    co = laplacian(co, edges, 7, 0.5, bm_, bedges)
    # the lower back and seat hang as one sheet: bridge the spine furrow and glute cleft
    torso_only = (arm < 0.3) & ~is_sleeve_b & (z < B.z_sleeve - 0.02)
    co = hang_as_tube(co, torso_only, sstep(B.z_sleeve - 0.02, B.z_sleeve - 0.16, z) * torso_only)
    co = laplacian(co, edges, 3, 0.5, bm_, bedges)
    co = laplacian(co, edges, 10, 0.5, bm_, bedges, weight=sstep(B.z_hem + 0.16, B.z_hem + 0.08, z) * torso_only)
    co = resnap(co)
    clear = 0.006 + (0.007 - 0.004 * belly) * drape * (1 - a) + 0.006 * t_sl * a
    clear = clear * (1 - 0.6 * near_collar)
    clear = np.maximum(clear, 0.013 * sstep(B.z_hem + 0.12, B.z_hem + 0.04, z) * (1 - a))   # stay outside the joggers
    sleeve = arm > 0.5
    co = B.push_out(co, clear, sleeve)
    co = laplacian(co, edges, 2, 0.4, bm_, bedges)
    co = B.push_out(co, np.maximum(clear * 0.8, 0.015 * sleeve), sleeve)   # subdivision shrinks the sleeve tube a few mm
    # the tee always lies outside the joggers' waist and seat
    low = (co[:, 2] < B.z_waist + 0.02) & (arm < 0.5)
    for i in np.nonzero(low)[0]:
        loc, nrm, _i, _d = B.jog_bvh.find_nearest(Vector(co[i]))
        if loc is not None and (Vector(co[i]) - loc).dot(nrm) < 0.007:
            co[i] = np.array(loc + nrm * 0.007)
    co = laplacian(co, edges, 1, 0.3, bm_, bedges)
    # soft drape folds under the chest and at the sleeve openings
    folds = (np.sin(co[:, 0] * 38 + np.sin(z * 21) * 1.7) * np.sin(z * 17 + co[:, 1] * 9)) * 0.0028 * drape * (1 - a) * sstep(B.z_hem, B.z_hem + 0.06, z)
    co = co + n * folds[:, None]
    co = resnap(co)
    set_co(o, co)

    # the lower sleeve rides the upper arm as one tube, so the hem stays a clean ring in every pose
    co_now = get_co(o)
    rt = np.stack([vg(o, "rt_" + nme) for nme in BONES], 1)
    cuff = sstep(B.z_sleeve + 0.10, B.z_sleeve + 0.035, co_now[:, 2]) * (arm > 0.5)
    for side, sgn in (("L", 1), ("R", -1)):
        m = cuff * (co_now[:, 0] * sgn > 0)
        rt = rt * (1 - m)[:, None]
        rt[:, BI["uarm" + side]] += m
    for jb, nme in enumerate(BONES):
        set_vg(o, "rt_" + nme, rt[:, jb])

    # ribbed crew collar band: extrude the collar loop up the neck
    b = bmesh.new()
    b.from_mesh(o.data)
    b.verts.ensure_lookup_table()
    col_edges = [e for e in b.edges if e.is_boundary and is_col_b[e.verts[0].index] and is_col_b[e.verts[1].index]]
    ret = bmesh.ops.extrude_edge_only(b, edges=col_edges)
    nv = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]
    nf = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMFace)]
    neck_axis = Vector((0, J["neck"][1] + 0.004, 0))
    for v in nv:
        radial = Vector((v.co.x, v.co.y, 0)) - neck_axis
        radial.normalize()
        v.co += Vector((0, 0, 0.013)) - radial * 0.007
    for f in nf:
        f.material_index = 1
        f.smooth = True
    b.to_mesh(o.data)
    b.free()
    # keep the band just clear of the neck
    co = get_co(o)
    band = np.zeros(len(co), bool)
    band[len(co) - len(nv):] = True
    pushed = B.push_out(co, 0.0085)
    co[band] = pushed[band]
    set_co(o, co)
    add_subsurf(o, 1)
    return o


def build_joggers(src, B):
    J = B.J
    co = get_co(src)
    arm = arm_weight(src)
    tights = vg(src, "helper-tights") > 0

    def keep(f):
        idx = [v.index for v in f.verts]
        if not all(tights[i] for i in idx):
            return False
        c = co[idx].mean(0)
        return arm[idx].mean() < 0.5 and B.z_cuff - 0.05 < c[2] < B.z_waist + 0.06

    o = copy_part(src, "joggers", keep)
    set_material_slots(o, ["joggers"])
    bisect_region(o, B.z_waist, False, lambda a: True)
    bisect_region(o, B.z_cuff, True, lambda a: True)
    co = get_co(o)
    bm_, bedges = boundary_mask(o)
    is_waist_b = bm_ & (co[:, 2] > B.z_waist - 0.08)
    is_cuff_b = bm_ & ~is_waist_b

    def resnap(c):
        c[is_waist_b, 2] = B.z_waist
        c[is_cuff_b, 2] = B.z_cuff
        return c

    co = resnap(co)
    set_co(o, co)
    n = get_normals(o)
    z = co[:, 2]
    knee = J["shinL"][2]
    hipz = J["thighL"][2]
    cuff_t = sstep(B.z_cuff + 0.075, B.z_cuff + 0.035, z)           # 1 inside the ribbed cuff
    off = (0.011
           + 0.013 * sstep(hipz + 0.06, hipz - 0.10, z)             # relaxed seat and thigh
           + 0.006 * sstep(knee + 0.12, knee - 0.06, z)             # a little room below the knee
           )
    off = off * (1 - cuff_t) + 0.005 * cuff_t
    under_shirt = sstep(B.z_hem - 0.035, B.z_hem + 0.015, z)                 # waistband stays slim beneath the tee
    off = off * (1 - under_shirt) + 0.005 * under_shirt
    inner = sstep(0.045, 0.015, np.abs(co[:, 0])) * (z < hipz - 0.03)  # inner thighs: keep slim
    off = off * (1 - 0.5 * inner)
    co = co + n * off[:, None]
    co = resnap(co)
    edges = edges_of(o)
    w = 1 - 0.6 * cuff_t
    co = laplacian(co, edges, 8, 0.5, bm_, bedges, weight=w)
    # above the crotch the joggers are one tube: bridge the cleft front and back
    co = hang_as_tube(co, z > hipz - 0.13, sstep(hipz - 0.125, hipz - 0.075, z))
    co = laplacian(co, edges, 3, 0.5, bm_, bedges, weight=w)
    co = resnap(co)
    clear = (0.006 + 0.007 * sstep(hipz + 0.06, hipz - 0.10, z)) * (1 - cuff_t) + 0.004 * cuff_t
    clear = clear * (1 - 0.5 * inner)
    clear = clear * (1 - under_shirt) + 0.003 * under_shirt
    co = B.push_out(co, clear)
    co = laplacian(co, edges, 2, 0.4, bm_, bedges, weight=w)
    co = B.push_out(co, clear * 0.8)
    # relaxed straight leg: never slimmer than a tapered jogger tube around each leg axis
    below = sstep(B.z_hem - 0.03, B.z_hem - 0.11, z)
    tk = np.clip((hipz - z) / (hipz - B.z_cuff), 0, 1)
    rmin = (0.094 * (1 - tk) ** 1.3 + 0.066 * (1 - (1 - tk) ** 1.3)) * (1 - cuff_t) + 0.055 * cuff_t
    axx = np.sign(co[:, 0]) * J["thighL"][0]
    dx, dy = co[:, 0] - axx, co[:, 1] - J["thighL"][1]
    rad = np.maximum(np.hypot(dx, dy), 1e-6)
    grow = np.maximum(rmin / rad, 1.0)
    grow = 1 + (grow - 1) * below * (1 - 0.75 * inner)
    co[:, 0] = axx + dx * grow
    co[:, 1] = J["thighL"][1] + dy * grow
    co = laplacian(co, edges, 2, 0.4, bm_, bedges, weight=w)
    # fabric stacking above the cuff and soft knee folds
    stack = np.sin((z - B.z_cuff) * 95 + np.sin(np.arctan2(co[:, 1], np.abs(co[:, 0]) - J["thighL"][0]) * 2) * 1.2)
    stack_amp = 0.0034 * sstep(B.z_cuff + 0.035, B.z_cuff + 0.07, z) * sstep(B.z_cuff + 0.26, B.z_cuff + 0.10, z)
    kn = np.sin((z - knee) * 70 + co[:, 0] * 30) * 0.0022 * sstep(0.10, 0.0, np.abs(z - knee)) * (co[:, 1] > 0)
    co = co + n * (stack * stack_amp + kn)[:, None]
    co = resnap(co)
    set_co(o, co)
    B.jog_bvh = BVHTree.FromPolygons([Vector(c) for c in co], [tuple(p.vertices) for p in o.data.polygons])
    add_subsurf(o, 1)
    return o


# ----------------------------------------------------------------------------- 5. skin, eyes, lashes
def hair_field(src, B):
    """Smooth 0..1 scalp coverage for a short tapered cut, defined on the base mesh."""
    J = B.J
    co = get_co(src)
    scalp = (vg(src, "scalp") > 0).astype(float)
    ears = vg(src, "ears") > 0
    ear_z = co[ears, 2]
    ear_y = co[ears, 1]
    z_lobe, z_eartop = ear_z.min(), ear_z.max()
    y_earback = ear_y.max()
    head = vg_sum(src, ["rt_head", "rt_neck"]) > 0.5
    body = vg(src, "body") > 0
    z_nape = z_lobe + 0.012
    # back of the head down to the nape, behind the ears
    back = head & body & ~ears & (co[:, 1] > y_earback + 0.006) & (co[:, 2] > z_nape)
    # sideburn strip just in front of the ear top
    side = head & body & ~ears & (np.abs(co[:, 0]) > 0.055) & (co[:, 1] > ear_y.min() - 0.016) & (co[:, 2] > z_eartop - 0.020)
    # forehead and temples: an explicit, slightly receded hairline instead of the coarse scalp group
    zeye = J["eyeL"][2]
    y_ear_front = ear_y.min()
    upper = head & body & (co[:, 2] > zeye + 0.05)
    y_fore = co[upper, 1].min()
    tt = np.clip((co[:, 1] - y_fore) / max((y_ear_front - 0.02) - y_fore, 1e-6), 0, 1)
    line = (zeye + 0.081) * (1 - tt) + (z_eartop + 0.022) * tt
    line = line + 0.011 * sstep(0.030, 0.058, np.abs(co[:, 0])) * (1 - tt) ** 0.5
    front_zone = co[:, 1] < y_ear_front - 0.02
    top = head & body & ~ears & front_zone & (co[:, 2] > line)
    scalp = np.where(front_zone, top.astype(float), scalp)
    f = np.maximum(scalp, np.maximum(back, side).astype(float))
    f[~body] = 0
    edges = edges_of(src)
    f = smooth_scalar(f, edges, 2, 0.5)
    crown_z = co[body, 2].max()
    info = {"z_nape": float(z_nape), "z_eartop": float(z_eartop), "z_lobe": float(z_lobe),
            "crown_z": float(crown_z), "y_earback": float(y_earback)}
    return np.clip(f, 0, 1), info


def build_skin(src, B, hf):
    J = B.J
    co = get_co(src)
    arm = arm_weight(src)
    body = vg(src, "body") > 0
    footw = vg_sum(src, ["rt_footL", "rt_footR", "rt_shinL", "rt_shinR"])
    ank = J["footL"][2]

    def keep(f):
        idx = [v.index for v in f.verts]
        if not all(body[i] for i in idx):
            return False
        c = co[idx].mean(0)
        a = arm[idx].mean()
        if a > 0.5:
            return c[2] < B.z_sleeve + 0.03
        if footw[idx].mean() > 0.5:
            return ank - 0.035 < c[2] < ank + 0.11       # ankle sock band
        return headw[idx].mean() > 0.5 or B.above_collar(c, 0.014)

    headw = vg_sum(src, ["rt_head", "rt_eyeL", "rt_eyeR", "rt_lidL", "rt_lidR"])
    set_vg(src, "hairfield", hf)
    o = copy_part(src, "skin", keep)
    set_material_slots(o, ["skin", "sock"])
    co = get_co(o)
    fw = vg_sum(o, ["rt_footL", "rt_footR", "rt_shinL", "rt_shinR"])
    for p in o.data.polygons:
        if fw[list(p.vertices)].mean() > 0.5:
            p.material_index = 1
    # sock sits a few millimetres proud of the ankle
    n = get_normals(o)
    co = co + n * (0.003 * (fw > 0.5))[:, None]
    set_co(o, co)
    add_subsurf(o, 1)
    return o


def build_eyes(src, B):
    J = B.J
    le = vg(src, "helper-l-eye") > 0
    re = vg(src, "helper-r-eye") > 0
    o = copy_part(src, "eyes", lambda f: all(le[v.index] or re[v.index] for v in f.verts))
    set_material_slots(o, ["eye"])
    co = get_co(o)
    left = co[:, 0] > 0
    set_vg(o, "rt_eyeL", left.astype(float))
    set_vg(o, "rt_eyeR", (~left).astype(float))
    for g in list(o.vertex_groups):
        if g.name.startswith("rt_") and g.name not in ("rt_eyeL", "rt_eyeR"):
            o.vertex_groups.remove(g)
    add_subsurf(o, 2)
    # planar iris-forward UVs
    co = get_co(o)
    uv = o.data.uv_layers.active.data
    radius = {}
    for s, mask in (("L", co[:, 0] > 0), ("R", co[:, 0] <= 0)):
        c = co[mask].mean(0)
        J["eye" + s] = c.copy()
        radius[s] = float(np.linalg.norm(co[mask] - c, axis=1).max())
    for loop in o.data.loops:
        p = co[loop.vertex_index]
        s = "L" if p[0] > 0 else "R"
        c, r = J["eye" + s], radius[s]
        uv[loop.index].uv = (0.5 + (p[0] - c[0]) / (2 * r), 0.5 + (p[2] - c[2]) / (2 * r))
    J["lidL"], J["lidR"] = J["eyeL"].copy(), J["eyeR"].copy()
    return o, radius


def build_lashes(src):
    names = ["helper-l-eyelashes-1", "helper-l-eyelashes-2", "helper-r-eyelashes-1", "helper-r-eyelashes-2"]
    m = np.zeros(len(src.data.vertices), bool)
    for nme in names:
        m |= vg(src, nme) > 0
    o = copy_part(src, "lashes", lambda f: all(m[v.index] for v in f.verts))
    set_material_slots(o, ["lash"])
    return o


def build_hair_base(skin):
    hf = vg(skin, "hairfield")
    o = copy_part(skin, "hair", lambda f: max(hf[v.index] for v in f.verts) > 0.04 and f.material_index == 0)
    set_material_slots(o, ["hair"])
    return o


# ----------------------------------------------------------------------------- 6. sneakers
def build_shoes(src, B):
    J = B.J
    co = get_co(src)
    body = vg(src, "body") > 0
    verts, faces, mats, groups = [], [], [], []
    for s in ("L", "R"):
        fw = vg(src, "rt_foot" + s)
        m = body & (fw > 0.5) & (co[:, 2] < J["foot" + s][2] + 0.02)
        P = co[m]
        ankle = J["foot" + s]
        # foot axis from PCA in plan
        xy = P[:, :2] - P[:, :2].mean(0)
        _u, _s, vt = np.linalg.svd(xy, full_matrices=False)
        f = vt[0]
        if f[1] > 0:
            f = -f                      # toes point to -Y (forward)
        l = np.array([-f[1], f[0]])     # lateral
        t = P[:, :2] @ f
        lat = P[:, :2] @ l
        t0, t1 = t.min() - 0.007, t.max() + 0.011
        length = t1 - t0
        t_ank = ankle[:2] @ f
        NS, zs = 30, SOLE
        s_vals = (1 - np.cos(np.linspace(0, np.pi, NS))) / 2      # denser at heel and toe
        rings = []
        for sv in s_vals:
            tt = t0 + sv * length
            win = np.abs(t - np.clip(tt, t.min() + 0.012, t.max() - 0.012)) < 0.016
            lo, hi, top = lat[win].min(), lat[win].max(), P[win, 2].max()
            c = (lo + hi) / 2
            w = (hi - lo) / 2 + 0.005
            h = top + 0.005
            h = max(h, zs + 0.040)
            # ankle collar
            collar = ankle[2] + 0.022
            ca = sstep(t_ank + 0.075, t_ank + 0.020, tt)
            h = h * (1 - ca) + max(h, collar) * ca
            if ca > 0:
                w = w * (1 - 0.0 * ca)
            # round the heel and toe in plan and in profile
            u_toe = np.clip((sv - 0.86) / 0.14, 0, 1)
            u_heel = np.clip((0.07 - sv) / 0.07, 0, 1)
            rt = np.sqrt(max(1 - u_toe ** 2, 0.0))
            rh = np.sqrt(max(1 - u_heel ** 2, 0.0))
            w = w * max(rt, 0.03) * max(rh, 0.25)
            h = zs + (h - zs) * max(rt, 0.03) ** 0.55
            rings.append((tt, c, w, h))
        R = np.array(rings)
        for _ in range(3):
            R[1:-1, 1:] = 0.25 * R[:-2, 1:] + 0.5 * R[1:-1, 1:] + 0.25 * R[2:, 1:]
        rings = [tuple(r) for r in R]
        NA = 14
        ring_len = None
        base = len(verts)
        for (tt, c, w, h) in rings:
            ws = w + 0.0035
            prof = [(-ws, 0.0), (-ws, zs * 0.5), (-ws, zs)]
            for k in range(NA + 1):
                ph = math.pi * (1 - k / NA)
                cx, sz = math.cos(ph), math.sin(ph)
                prof.append((w * math.copysign(abs(cx) ** 0.72, cx), zs + 0.0015 + (h - zs) * abs(sz) ** 0.72))
            prof += [(ws, zs), (ws, zs * 0.5), (ws, 0.0), (ws * 0.5, 0.0), (0.0, 0.0), (-ws * 0.5, 0.0)]
            ring_len = len(prof)
            for (lx, z) in prof:
                p2 = f * tt + l * (c + lx)
                verts.append((p2[0], p2[1], z))
                groups.append(s)
        K = ring_len
        for j in range(NS - 1):
            for k in range(K):
                a0 = base + j * K + k
                a1 = base + j * K + (k + 1) % K
                b0 = a0 + K
                b1 = a1 + K
                faces.append((a0, b0, b1, a1))
                is_sole = k in (0, 1) or k >= K - 6 or k == K - 7
                sv = s_vals[j]
                mid_z = (verts[a0][2] + verts[a1][2]) / 2
                heel_tab = sv < 0.10 and mid_z > zs + 0.03 and not is_sole
                mats.append(1 if is_sole else 2 if heel_tab else 0)
        # end caps
        for j, flip in ((0, False), (NS - 1, True)):
            ring = [base + j * K + k for k in range(K)]
            cpt = np.mean([verts[i] for i in ring], 0)
            ci = len(verts)
            verts.append(tuple(cpt))
            groups.append(s)
            for k in range(K):
                tri = (ci, ring[k], ring[(k + 1) % K]) if not flip else (ci, ring[(k + 1) % K], ring[k])
                faces.append(tri)
                mats.append(1 if verts[ring[k]][2] < zs + 0.001 and verts[ring[(k + 1) % K]][2] < zs + 0.001 else 0)
        # laces: flat bars across the instep
        for sv in (0.47, 0.53, 0.59, 0.65, 0.71):
            tt = t0 + sv * length
            j = int(np.argmin(np.abs(s_vals - sv)))
            _tt, c, w, h = rings[j]
            hw, hl, th = w * 0.46, 0.0045, 0.0030
            b0 = len(verts)
            for dz in (0.0, th):
                for (dt, dl) in ((-hl, -hw), (hl, -hw), (hl, hw), (-hl, hw)):
                    zz = zs + 0.0015 + (h - zs) * (1 - (abs(dl) / w) ** 2) ** 0.36 - 0.002 + dz
                    p2 = f * (tt + dt) + l * (c + dl)
                    verts.append((p2[0], p2[1], zz))
                    groups.append(s)
            for q in ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
                faces.append(tuple(b0 + i for i in q))
                mats.append(3)
    me = bpy.data.meshes.new("shoes")
    me.from_pydata(verts, [], faces)
    me.update()
    o = bpy.data.objects.new("shoes", me)
    bpy.context.scene.collection.objects.link(o)
    set_material_slots(o, ["shoeUpper", "shoeSole", "shoeAccent", "shoeLace"])
    for p, mi in zip(me.polygons, mats):
        p.material_index = mi
        p.use_smooth = True
    set_vg(o, "rt_footL", np.array([1.0 if g == "L" else 0.0 for g in groups]))
    set_vg(o, "rt_footR", np.array([1.0 if g == "R" else 0.0 for g in groups]))
    # outward normals
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    return o


# ----------------------------------------------------------------------------- 7. export
def to_three(p):
    p = np.asarray(p, float)
    return np.stack([-p[..., 0], p[..., 2], p[..., 1]], -1)


class Packer:
    def __init__(self):
        self.buf = bytearray()
        self.meshes = []

    def blob(self, arr):
        while len(self.buf) % 4:
            self.buf.append(0)
        off = len(self.buf)
        self.buf += np.ascontiguousarray(arr).tobytes()
        return off

    def add_mesh(self, name, material, pos, nrm, tris, uv=None, skin=None, extra=None):
        pos = to_three(pos)
        nrm = to_three(nrm)
        lo, hi = pos.min(0), pos.max(0)
        size = np.maximum(hi - lo, 1e-6)
        rec = {"name": name, "material": material, "vcount": int(len(pos)), "icount": int(tris.size),
               "min": lo.tolist(), "size": size.tolist()}
        rec["pos"] = self.blob(np.round((pos - lo) / size * 65535).astype("<u2"))
        nn = nrm / np.maximum(np.linalg.norm(nrm, axis=1), 1e-9)[:, None]
        n8 = np.zeros((len(pos), 4), np.int8)
        n8[:, :3] = np.round(nn * 127)
        rec["nrm"] = self.blob(n8)
        if uv is not None:
            rec["uv"] = self.blob(np.round(np.clip(uv, 0, 1) * 65535).astype("<u2"))
        if skin is not None:
            idx, w = skin
            rec["skinIndex"] = self.blob(idx.astype(np.uint8))
            rec["skinWeight"] = self.blob(w.astype(np.uint8))
        if extra:
            rec["extra"] = {}
            for k, (arr, kind) in extra.items():
                rec["extra"][k] = {"offset": self.blob(arr), "type": kind, "itemSize": int(arr.shape[1]) if arr.ndim > 1 else 1}
        if len(pos) < 65536:
            rec["index"] = self.blob(tris.astype("<u2"))
            rec["indexType"] = "u16"
        else:
            rec["index"] = self.blob(tris.astype("<u4"))
            rec["indexType"] = "u32"
        self.meshes.append(rec)
        return rec


def mesh_arrays(obj, want_uv=True):
    """Triangulated, UV-split arrays per material slot."""
    me = obj.data
    me.calc_loop_triangles()
    nv = len(me.vertices)
    co = get_co(obj)
    vn = get_normals(obj)
    lt = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get("loops", lt)
    tmat = np.empty(len(me.loop_triangles), np.int32)
    me.loop_triangles.foreach_get("material_index", tmat)
    lv = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", lv)
    if want_uv and me.uv_layers.active:
        luv = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers.active.data.foreach_get("uv", luv)
        luv = luv.reshape(-1, 2)
    else:
        luv = np.zeros((len(me.loops), 2), np.float32)
    gnames = {g.index: g.name for g in obj.vertex_groups}
    W = np.zeros((nv, len(BONES)), np.float32)
    fields = {}
    for v in me.vertices:
        for g in v.groups:
            nme = gnames[g.group]
            if nme.startswith("rt_"):
                W[v.index, BI[nme[3:]]] = g.weight
            elif nme in ("hairfield", "lips", "fingernails", "ears"):
                fields.setdefault(nme, np.zeros(nv, np.float32))[v.index] = g.weight
    out = {}
    lt = lt.reshape(-1, 3)
    for mi in sorted(set(tmat.tolist())):
        tl = lt[tmat == mi]
        key = np.stack([lv[tl.ravel()], np.round(luv[tl.ravel(), 0] * 8192), np.round(luv[tl.ravel(), 1] * 8192)], 1).astype(np.int64)
        uniq, inv = np.unique(key, axis=0, return_inverse=True)
        first = np.zeros(len(uniq), np.int64)
        first[inv] = tl.ravel()
        vi = uniq[:, 0].astype(np.int64)
        w = W[vi]
        order = np.argsort(-w, axis=1)[:, :4]
        top = np.take_along_axis(w, order, 1)
        ssum = top.sum(1)
        zero = ssum < 1e-6
        top[zero] = 0
        top[zero, 0] = 1
        order[zero] = BI["head"]
        ssum[zero] = 1
        w8 = np.round(top / ssum[:, None] * 255).astype(np.int32)
        w8[:, 0] += 255 - w8.sum(1)
        uvs = luv[first].copy()
        uvs[:, 1] = uvs[:, 1]
        out[mi] = {
            "pos": co[vi], "nrm": vn[vi], "uv": uvs, "tris": inv.reshape(-1, 3).astype(np.int64),
            "skin": (order, w8), "fields": {k: f[vi] for k, f in fields.items()}, "vi": vi,
        }
    return out


def preview(tag, objs):
    cols = {"skin": (0.86, 0.66, 0.56, 1), "shirt": (0.30, 0.40, 0.48, 1), "joggers": (0.2, 0.22, 0.26, 1),
            "shoes": (0.93, 0.92, 0.9, 1), "hair": (0.16, 0.11, 0.08, 1), "eyes": (0.95, 0.95, 0.97, 1),
            "lashes": (0.1, 0.08, 0.07, 1)}
    render_views(tag, [(o, cols.get(o.name, (0.5, 0.5, 0.5, 1))) for o in objs], [
        ("front", (0, -3.1, 1.0), (0, 0, 0.92), 50),
        ("back", (0, 3.1, 1.0), (0, 0, 0.92), 50),
        ("side", (3.1, 0, 1.0), (0, 0, 0.92), 50),
        ("q", (1.9, -2.4, 1.3), (0, 0, 0.92), 50),
        ("face", (0.0, -0.72, 1.66), (0, 0, 1.62), 60),
        ("face34", (0.45, -0.60, 1.66), (0, 0, 1.62), 60),
        ("headback", (0.25, 0.80, 1.70), (0, 0, 1.60), 60),
        ("shoes", (0.55, -0.60, 0.30), (0.05, -0.02, 0.06), 60),
        ("hem", (0.25, 1.1, 0.95), (0, 0, 0.90), 60),
        ("hemlow", (0.2, 0.9, 0.55), (0, 0, 0.90), 60),
    ])


def main():
    enable_mpfb()
    bm, rig = create_human()
    joints = bake_rest_pose(bm, rig)
    retarget_weights(bm, rig)
    J, k = scale_and_center(bm, joints)
    B = Body(bm, J)
    hf, hinfo = hair_field(bm, B)
    joggers = build_joggers(bm, B)
    shirt = build_shirt(bm, B)
    skin = build_skin(bm, B, hf)
    eyes, eye_r = build_eyes(bm, B)
    lashes = build_lashes(bm)
    shoes = build_shoes(bm, B)
    hair = build_hair_base(skin)
    bm.hide_render = True
    parts = [skin, shirt, joggers, eyes, lashes, shoes, hair]
    for o in parts:
        print("PART %-8s verts %6d polys %6d" % (o.name, len(o.data.vertices), len(o.data.polygons)))
    if ARGS.preview:
        hco = get_co(hair)
        set_co(hair, hco + get_normals(hair) * 0.006)
        preview("s2", parts)
        set_co(hair, hco)

    pk = Packer()
    raster = {}
    for o in parts:
        arrs = mesh_arrays(o)
        slots = [m.name for m in o.data.materials]
        for mi, a in arrs.items():
            mat = slots[mi]
            extra = None
            if o.name == "hair":
                extra = {"field": (np.round(np.clip(a["fields"].get("hairfield", np.zeros(len(a["pos"]))), 0, 1) * 255).astype(np.uint8), "u8")}
            use_uv = mat in ("skin", "eye", "lash")
            pk.add_mesh(o.name if len(arrs) == 1 else "%s.%s" % (o.name, mat), mat, a["pos"], a["nrm"], a["tris"],
                        uv=a["uv"] if use_uv else None, skin=a["skin"], extra=extra)
            if mat == "skin":
                raster = {"pos": a["pos"].astype(np.float32), "nrm": a["nrm"].astype(np.float32), "uv": a["uv"].astype(np.float32),
                          "tris": a["tris"].astype(np.int32),
                          **{"f_" + k2: v for k2, v in a["fields"].items()},
                          "w_head": (a["skin"][1] * np.isin(a["skin"][0], [BI["head"], BI["neck"], BI["eyeL"], BI["eyeR"], BI["lidL"], BI["lidR"]])).sum(1).astype(np.float32) / 255}
    co = get_co(skin)
    crown = float(co[:, 2].max())
    sk = get_co(joggers)
    thigh_mid_z = (J["thighL"][2] + J["shinL"][2]) / 2
    band = (np.abs(sk[:, 2] - thigh_mid_z) < 0.03) & (sk[:, 0] > 0)
    thigh_r = float((sk[band, 1].max() - sk[band, 1].min()) / 2)
    hipband = np.abs(sk[:, 2] - J["thighL"][2]) < 0.04
    meta = {
        "version": 1,
        "bones": [{"name": n, "parent": PARENT[n], "pos": to_three(J[n]).tolist()} for n in BONES],
        "meshes": pk.meshes,
        "landmarks": {
            "crownY": crown,
            "soleThickness": SOLE,
            "eyeRadius": eye_r,
            "thighRadius": thigh_r,
            "seatBackZ": float(sk[hipband, 1].max()),
            "knuckleL": to_three(J["_knuckleL"]).tolist(), "knuckleR": to_three(J["_knuckleR"]).tolist(),
            "indexL": to_three(J["_indexL"]).tolist(), "indexR": to_three(J["_indexR"]).tolist(),
            "pinkyL": to_three(J["_pinkyL"]).tolist(), "pinkyR": to_three(J["_pinkyR"]).tolist(),
            "hair": hinfo,
            "shoulderHalfWidth": float(np.abs(get_co(shirt)[:, 0]).max()),
        },
        "source": "MakeHuman hm08 base mesh, targets, default rig and weights via MPFB 2.0.18 (CC0-1.0)",
    }
    with open(os.path.join(OUT, "avatar.bin"), "wb") as fh:
        fh.write(bytes(pk.buf))
    with open(os.path.join(OUT, "avatar.json"), "w") as fh:
        json.dump(meta, fh)
    hco = get_co(bm)
    lips = vg(bm, "lips") > 0
    headv = (vg(bm, "rt_head") > 0.5) & (vg(bm, "body") > 0)
    raster["lm_eyeL"] = J["eyeL"]
    raster["lm_eyeR"] = J["eyeR"]
    raster["lm_eye_radius"] = np.array([eye_r["L"]])
    raster["lm_lips"] = hco[lips].mean(0)
    raster["lm_lips_min"] = hco[lips].min(0)
    raster["lm_lips_max"] = hco[lips].max(0)
    raster["lm_nose_tip"] = hco[headv][hco[headv, 1].argmin()]
    raster["lm_chin_z"] = np.array([hco[headv & (np.abs(hco[:, 0]) < 0.02) & (hco[:, 1] < -0.06), 2].min()])
    raster["lm_hair"] = np.array([hinfo["z_nape"], hinfo["z_eartop"], hinfo["z_lobe"], hinfo["crown_z"], hinfo["y_earback"]])
    np.savez_compressed(os.path.join(OUT, "raster.npz"), **raster)
    print("BIN bytes", len(pk.buf), "crown", crown, "thighR", thigh_r)
    for b in meta["bones"]:
        print("BONE %-7s %s" % (b["name"], np.round(b["pos"], 4)))


main()
