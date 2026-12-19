"""4K UHD Blender Cycles Path-Traced Slow-Motion Cinema Generator for Villa Lago · Bungalow Lake City.

Strictly 4K UHD output ONLY:
  --format short-4k   (2160x3840 9:16 Vertical YouTube Shorts / Reels — default)
  --format youtube-4k (3840x2160 16:9 Landscape 4K YouTube)

Two Studio Modes:
  --mode plate  (default): Renders 1.4x oversampled 5.5K AgX Cycles master plates (3024x5376 vertical /
                5376x3024 landscape) at high ray count (48-64 spp, zero temporal denoiser flicker!),
                then applies sub-pixel floating-point Lanczos-3 slow-motion camera pan & push-in
                at true 4K UHD 30 fps via Pillow + ffmpeg. Finishes a 35s 4K Short in ~4-5 min!
  --mode frames : Full per-frame 3D Cycles path-traced camera dolly with animated 4D water ripples
                and animated 4D Aurora Borealis curtains (ideal for overnight renders).

Clean Cinema Rules:
  - 100% CLEAN TEXT-FREE FOOTAGE BY DEFAULT (zero titles, labels, descriptions, or badges!).
  - Optional `--with-titles` overlays ONLY a minimalist wide-tracked luxury serif place name
    (Didot / Baskerville) — never small text descriptions.
  - Auto-mixes 48 kHz stereo spatial .ogg ambience (shore lap, breeze, rain bed, Aare rapids,
    valley bell) and cleans up temporary buffers automatically.

Usage:
  blender --background --python scripts/render_cycles_4k_cinema.py -- \\
    --glb build/villa-lago-cinema-pure.glb \\
    --scene examples/gallery/bungalow-lake-city/scene.json \\
    --out evidence/bungalow-lake-city/cinema-4k/4k-cycles-raytraced-short.mp4 \\
    --format short-4k --mode plate --samples 48 --fps 30
"""
from __future__ import annotations

import argparse
import json
import math
import shutil
import subprocess
import sys
import time
from pathlib import Path

import bpy

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from render_bungalow_lake_city_cycles import (  # noqa: E402
    add_scene_accent_lights,
    apply_rain_wetness,
    enable_best_cycles_device,
    resolve_solar_vec,
    set_camera_from_plan,
    upgrade_scene_materials,
)

FORMATS = {
    'short-4k':   (2160, 3840, '4K UHD 9:16 Vertical Short (2160x3840)'),
    'youtube-4k': (3840, 2160, '4K UHD 16:9 Landscape YouTube (3840x2160)'),
    'short':      (2160, 3840, '4K UHD 9:16 Vertical Short (2160x3840)'),
    'youtube':    (3840, 2160, '4K UHD 16:9 Landscape YouTube (3840x2160)'),
}

# 5 iconic path-traced hero vistas (7.0s each = 35.0s 4K cinema Short; expand with --shot-dur)
# `plate_motion`: (zoom0, zoom1, cx0, cy0, cx1, cy1) where zoom >= 1.0 crops inside the 1.4x plate
# (e.g. zoom 1.06 -> 1.24 never upscales a single pixel on a 1.4x oversampled 5.5K master plate!).
CINEMA_SHOTS = [
    {
        'id': '01-kawaguchiko-golden-mirror',
        'place_name': 'Lago Sereno',
        'grade': 'golden',
        'rain': False,
        'sun_elev': 11.5,
        'sun_az': 132.0,
        'sun_strength': 3.8,
        'sky_strength': 0.50,
        'exposure': -0.35,
        'eye0': [35.0, -27.2, 2.55],
        'eye1': [28.5, -29.4, 2.75],
        'tgt0': [14.0, -252.0, 14.5],
        'tgt1': [ 7.5, -238.0, 12.0],
        'fov_v': 58.0,
        'fov_h': 50.0,
        'plate_motion': (1.06, 1.22, 0.54, 0.50, 0.46, 0.48),
    },
    {
        'id': '02-raj-niwas-golden-palace',
        'place_name': 'Raj Niwas',
        'grade': 'golden',
        'rain': False,
        'sun_elev': 12.5,
        'sun_az': 224.0,
        'sun_strength': 3.6,
        'sky_strength': 0.46,
        'exposure': -0.38,
        'eye0': [ -4.0, -70.0, 5.1],
        'eye1': [-17.0, -79.5, 3.9],
        'tgt0': [-48.0, -97.0, 3.2],
        'tgt1': [-48.5, -96.5, 2.8],
        'fov_v': 56.0,
        'fov_h': 48.0,
        'plate_motion': (1.08, 1.24, 0.46, 0.52, 0.54, 0.49),
    },
    {
        'id': '03-ponte-dei-fiori-monsoon',
        'place_name': 'Ponte dei Fiori',
        'grade': 'overcast',
        'rain': True,
        'uniform_water': True,
        'sun_elev': 24.0,
        'sun_az': 170.0,
        'sun_strength': 1.05,
        'sky_strength': 0.78,
        'exposure': -0.32,
        'eye0': [-120.8, -91.2, 3.52],
        'eye1': [-126.0, -84.0, 3.12],
        'tgt0': [-140.5, -62.5, 2.85],
        'tgt1': [-140.0, -59.2, 2.95],
        'fov_v': 58.0,
        'fov_h': 50.0,
        'plate_motion': (1.06, 1.22, 0.53, 0.52, 0.47, 0.48),
    },
    {
        'id': '04-santorini-scala-blu-dusk',
        'place_name': 'Scala Blu',
        'grade': 'dusk',
        'rain': False,
        'sun_elev': 1.8,
        'sun_az': 135.0,
        'sun_strength': 0.25,
        'sky_strength': 1.35,
        'exposure': 0.18,
        'eye0': [135.4, -120.4, 5.82],
        'eye1': [140.8, -124.3, 4.70],
        'tgt0': [159.0, -138.0, 1.35],
        'tgt1': [163.5, -141.2, 1.25],
        'fov_v': 60.0,
        'fov_h': 54.0,
        'plate_motion': (1.06, 1.24, 0.47, 0.54, 0.53, 0.47),
    },
    {
        'id': '05-aurora-borealis-lake-palace',
        'place_name': 'Aurora Borealis',
        'grade': 'aurora',
        'rain': False,
        'sun_elev': 16.0,
        'sun_az': 190.0,
        'sun_strength': 0.22,
        'sky_strength': 2.65,
        'exposure': 0.14,
        'eye0': [-14.2, -45.5, 4.85],
        'eye1': [-20.2, -43.5, 6.35],
        'tgt0': [-46.0, -140.0, 16.0],
        'tgt1': [-46.0, -148.0, 22.0],
        'fov_v': 62.0,
        'fov_h': 54.0,
        'plate_motion': (1.10, 1.24, 0.52, 0.54, 0.48, 0.45),
    },
]


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser(description='4K Blender Cycles Slow-Motion Cinema Pan Generator')
    p.add_argument('--glb', type=Path, required=True)
    p.add_argument('--scene', type=Path, required=True)
    p.add_argument('--out', type=Path, required=True, help='Output .mp4 path (or directory in preview/benchmark mode)')
    p.add_argument('--format', default='short-4k', choices=list(FORMATS.keys()))
    p.add_argument('--mode', default='plate', choices=('plate', 'frames'), help='plate (5.5K oversampled zero-flicker pan) or frames (per-frame 3D)')
    p.add_argument('--oversample', type=float, default=1.4, help='Plate oversample multiplier for --mode plate (1.4 -> 3024x5376)')
    p.add_argument('--samples', type=int, default=48)
    p.add_argument('--adaptive-threshold', type=float, default=0.025)
    p.add_argument('--fps', type=int, default=30, help='Final video playback FPS (default 30 fps)')
    p.add_argument('--render-fps', type=int, default=0, help='Cycles render FPS for --mode frames (0=match --fps)')
    p.add_argument('--shot-dur', type=float, default=7.0, help='Duration per shot in seconds (default 7.0s -> 35s across 5 shots)')
    p.add_argument('--only', default='', help='Optional comma-separated shot id substrings')
    p.add_argument('--benchmark', action='store_true', help='Render 3 consecutive 4K frames of shot 1 and report cold/warm timing')
    p.add_argument('--preview-check', action='store_true', help='Render fast half-res 16 spp verification stills of all shots (~25s total)')
    p.add_argument('--keyframes-only', action='store_true', help='Render 1 full-res 4K midpoint PNG per shot')
    p.add_argument('--with-titles', action='store_true', help='Overlay minimalist luxury serif place name ONLY (OFF by default)')
    p.add_argument('--keep-frames', action='store_true', help='Keep intermediate PNG plates/frames after encoding')
    p.add_argument('--no-match-solar', action='store_true')
    return p.parse_args(argv)


def ease_in_out(u: float) -> float:
    u = max(0.0, min(1.0, u))
    return u * u * (3.0 - 2.0 * u)


def lerp3(a, b, u: float):
    return [a[i] + (b[i] - a[i]) * u for i in range(3)]


def make_animated_water_material(name: str, kind: str = 'lake', rain: bool = False):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')

    if kind == 'aare':
        bsdf.inputs['Base Color'].default_value = (0.045, 0.56, 0.54, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.045 if not rain else 0.08
        if 'Subsurface Weight' in bsdf.inputs:
            bsdf.inputs['Subsurface Weight'].default_value = 0.25
        trans, bump_str = 0.14, 0.055
    elif kind == 'clear_film':
        bsdf.inputs['Base Color'].default_value = (0.72, 0.94, 0.92, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.012
        bsdf.inputs['Alpha'].default_value = 0.34
        trans, bump_str = 0.72, 0.012
    elif kind == 'taj_pool':
        bsdf.inputs['Base Color'].default_value = (0.03, 0.52, 0.54, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.018
        trans, bump_str = 0.38, 0.018
    elif kind == 'hohematte':
        bsdf.inputs['Base Color'].default_value = (0.14, 0.78, 0.74, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.015
        if 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = (0.06, 0.45, 0.44, 1.0)
            bsdf.inputs['Emission Strength'].default_value = 0.28
        trans, bump_str = 0.42, 0.018
    elif kind == 'scala_cyan':
        bsdf.inputs['Base Color'].default_value = (0.08, 0.96, 0.88, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.020
        if 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = (0.08, 0.98, 0.90, 1.0)
            bsdf.inputs['Emission Strength'].default_value = 4.5
        trans, bump_str = 0.18, 0.016
    elif kind == 'lake':
        bsdf.inputs['Base Color'].default_value = (0.016, 0.148, 0.178, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.018 if not rain else 0.055
        trans, bump_str = 0.26, 0.024 if not rain else 0.078
    else:
        bsdf.inputs['Base Color'].default_value = (0.016, 0.135, 0.115, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.022 if not rain else 0.060
        trans, bump_str = 0.32, 0.022 if not rain else 0.072

    bsdf.inputs['IOR'].default_value = 1.333
    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = 0.78
    if 'Coat Weight' in bsdf.inputs:
        bsdf.inputs['Coat Weight'].default_value = 0.92
        bsdf.inputs['Coat Roughness'].default_value = 0.010 if not rain else 0.045
    if 'Transmission Weight' in bsdf.inputs:
        bsdf.inputs['Transmission Weight'].default_value = trans

    tc = nt.nodes.new('ShaderNodeTexCoord')
    n1 = nt.nodes.new('ShaderNodeTexNoise')
    n1.noise_dimensions = '4D'
    n1.inputs['Scale'].default_value = 1.6 if kind == 'lake' else (2.4 if kind == 'aare' else 3.4)
    n1.inputs['Detail'].default_value = 6.0
    n1.inputs['Roughness'].default_value = 0.55

    n2 = nt.nodes.new('ShaderNodeTexNoise')
    n2.noise_dimensions = '4D'
    n2.inputs['Scale'].default_value = 11.0 if not rain else 26.0
    n2.inputs['Detail'].default_value = 4.0

    mix = nt.nodes.new('ShaderNodeMath')
    mix.operation = 'MULTIPLY_ADD'
    mix.inputs[1].default_value = 0.35 if not rain else 0.85

    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = bump_str
    bump.inputs['Distance'].default_value = 0.05

    nt.links.new(tc.outputs['Object'], n1.inputs['Vector'])
    nt.links.new(tc.outputs['Object'], n2.inputs['Vector'])
    nt.links.new(n2.outputs['Fac'], mix.inputs[0])
    nt.links.new(n1.outputs['Fac'], mix.inputs[2])
    nt.links.new(mix.outputs['Value'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat, (n1, n2)


def setup_animated_world(scene, shot):
    world = scene.world or bpy.data.worlds.new('VillaLagoCinemaWorld')
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    bg.inputs['Strength'].default_value = shot['sky_strength']
    anim_nodes = []

    if shot['grade'] == 'dusk':
        tc = nt.nodes.new('ShaderNodeTexCoord')
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        cr = ramp.color_ramp
        cr.elements[0].position = 0.0
        cr.elements[0].color = (0.48, 0.24, 0.38, 1.0)
        cr.elements[1].position = 0.48
        cr.elements[1].color = (0.018, 0.038, 0.14, 1.0)
        e1 = cr.elements.new(0.08)
        e1.color = (0.28, 0.18, 0.36, 1.0)
        e2 = cr.elements.new(0.20)
        e2.color = (0.07, 0.11, 0.28, 1.0)
        nt.links.new(tc.outputs['Generated'], sep.inputs['Vector'])
        nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
        nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
        bg.inputs['Strength'].default_value = shot['sky_strength']
    elif shot['grade'] == 'aurora':
        tc = nt.nodes.new('ShaderNodeTexCoord')
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        nt.links.new(tc.outputs['Generated'], sep.inputs['Vector'])

        sky_ramp = nt.nodes.new('ShaderNodeValToRGB')
        sr = sky_ramp.color_ramp
        sr.elements[0].position = 0.0
        sr.elements[0].color = (0.006, 0.038, 0.058, 1.0)
        sr.elements[1].position = 0.55
        sr.elements[1].color = (0.001, 0.004, 0.016, 1.0)
        nt.links.new(sep.outputs['Z'], sky_ramp.inputs['Fac'])

        map_arc = nt.nodes.new('ShaderNodeMapping')
        map_arc.inputs['Scale'].default_value = (1.6, 1.6, 3.2)
        nt.links.new(tc.outputs['Generated'], map_arc.inputs['Vector'])
        n_arc = nt.nodes.new('ShaderNodeTexNoise')
        n_arc.noise_dimensions = '4D'
        n_arc.inputs['Scale'].default_value = 2.1
        n_arc.inputs['Detail'].default_value = 3.0
        n_arc.inputs['Roughness'].default_value = 0.45
        n_arc.inputs['Distortion'].default_value = 1.4
        nt.links.new(map_arc.outputs['Vector'], n_arc.inputs['Vector'])

        map_ray = nt.nodes.new('ShaderNodeMapping')
        map_ray.inputs['Scale'].default_value = (18.0, 18.0, 0.35)
        nt.links.new(tc.outputs['Generated'], map_ray.inputs['Vector'])
        n_ray = nt.nodes.new('ShaderNodeTexNoise')
        n_ray.noise_dimensions = '4D'
        n_ray.inputs['Scale'].default_value = 1.8
        n_ray.inputs['Detail'].default_value = 4.0
        n_ray.inputs['Roughness'].default_value = 0.52
        nt.links.new(map_ray.outputs['Vector'], n_ray.inputs['Vector'])
        anim_nodes.extend([(n_arc, 0.06), (n_ray, 0.11)])

        arc_rng = nt.nodes.new('ShaderNodeMapRange')
        arc_rng.interpolation_type = 'SMOOTHSTEP'
        arc_rng.inputs['From Min'].default_value = 0.42
        arc_rng.inputs['From Max'].default_value = 0.78
        nt.links.new(n_arc.outputs['Fac'], arc_rng.inputs['Value'])

        ray_rng = nt.nodes.new('ShaderNodeMapRange')
        ray_rng.interpolation_type = 'SMOOTHSTEP'
        ray_rng.inputs['From Min'].default_value = 0.30
        ray_rng.inputs['From Max'].default_value = 0.80
        ray_rng.inputs['To Min'].default_value = 0.25
        ray_rng.inputs['To Max'].default_value = 1.0
        nt.links.new(n_ray.outputs['Fac'], ray_rng.inputs['Value'])

        curtain = nt.nodes.new('ShaderNodeMath')
        curtain.operation = 'MULTIPLY'
        nt.links.new(arc_rng.outputs['Result'], curtain.inputs[0])
        nt.links.new(ray_rng.outputs['Result'], curtain.inputs[1])

        alt_ramp = nt.nodes.new('ShaderNodeValToRGB')
        ar = alt_ramp.color_ramp
        ar.elements[0].position = 0.05
        ar.elements[0].color = (0.0, 0.0, 0.0, 1.0)
        ar.elements[1].position = 0.46
        ar.elements[1].color = (0.0, 0.0, 0.0, 1.0)
        a1 = ar.elements.new(0.13)
        a1.color = (1.0, 1.0, 1.0, 1.0)
        a2 = ar.elements.new(0.26)
        a2.color = (0.62, 0.62, 0.62, 1.0)
        nt.links.new(sep.outputs['Z'], alt_ramp.inputs['Fac'])

        spec_ramp = nt.nodes.new('ShaderNodeValToRGB')
        cr = spec_ramp.color_ramp
        cr.elements[0].position = 0.12
        cr.elements[0].color = (0.05, 1.0, 0.44, 1.0)
        cr.elements[1].position = 0.42
        cr.elements[1].color = (0.68, 0.12, 0.78, 1.0)
        s1 = cr.elements.new(0.23)
        s1.color = (0.04, 0.86, 0.72, 1.0)
        s2 = cr.elements.new(0.34)
        s2.color = (0.36, 0.16, 0.92, 1.0)
        nt.links.new(sep.outputs['Z'], spec_ramp.inputs['Fac'])

        mask_mul = nt.nodes.new('ShaderNodeMath')
        mask_mul.operation = 'MULTIPLY'
        nt.links.new(curtain.outputs['Value'], mask_mul.inputs[0])
        nt.links.new(alt_ramp.outputs['Color'], mask_mul.inputs[1])

        vor = nt.nodes.new('ShaderNodeTexVoronoi')
        vor.inputs['Scale'].default_value = 310.0
        nt.links.new(tc.outputs['Generated'], vor.inputs['Vector'])
        st_rng = nt.nodes.new('ShaderNodeMapRange')
        st_rng.inputs['From Min'].default_value = 0.0
        st_rng.inputs['From Max'].default_value = 0.048
        st_rng.inputs['To Min'].default_value = 1.6
        st_rng.inputs['To Max'].default_value = 0.0
        nt.links.new(vor.outputs['Distance'], st_rng.inputs['Value'])

        mix_aur = nt.nodes.new('ShaderNodeMix')
        mix_aur.data_type = 'RGBA'
        mix_aur.blend_type = 'ADD'
        nt.links.new(mask_mul.outputs['Value'], mix_aur.inputs['Factor'])
        nt.links.new(sky_ramp.outputs['Color'], mix_aur.inputs[6])
        nt.links.new(spec_ramp.outputs['Color'], mix_aur.inputs[7])

        mix_star = nt.nodes.new('ShaderNodeMix')
        mix_star.data_type = 'RGBA'
        mix_star.blend_type = 'ADD'
        mix_star.inputs['Factor'].default_value = 0.65
        nt.links.new(mix_aur.outputs[2], mix_star.inputs[6])
        nt.links.new(st_rng.outputs['Result'], mix_star.inputs[7])

        nt.links.new(mix_star.outputs[2], bg.inputs['Color'])
        bg.inputs['Strength'].default_value = shot['sky_strength']
    else:
        sky = nt.nodes.new('ShaderNodeTexSky')
        for stype in ('MULTIPLE_SCATTERING', 'SINGLE_SCATTERING', 'NISHITA', 'HOSEK_WILKIE'):
            try:
                sky.sky_type = stype
                break
            except TypeError:
                continue
        if hasattr(sky, 'sun_disc'):
            sky.sun_disc = False
        elev_deg, sky_rot, _ = shot['_resolved_solar']
        if hasattr(sky, 'sun_elevation'):
            sky.sun_elevation = math.radians(elev_deg)
        if hasattr(sky, 'sun_rotation'):
            sky.sun_rotation = sky_rot
        if hasattr(sky, 'air_density'):
            sky.air_density = 1.25 if shot['grade'] == 'day' else 1.8
        if hasattr(sky, 'dust_density'):
            sky.dust_density = 3.8 if shot['grade'] == 'overcast' else 2.0
        if hasattr(sky, 'ozone_density'):
            sky.ozone_density = 1.6
        nt.links.new(sky.outputs['Color'], bg.inputs['Color'])
        sky_scale = {'day': 0.26, 'golden': 0.42, 'overcast': 0.45, 'dusk': 0.90}.get(shot['grade'], shot['sky_strength'])
        bg.inputs['Strength'].default_value = sky_scale

    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])

    for obj in list(bpy.data.objects):
        if obj.type == 'LIGHT' and obj.name.startswith('VL_Sun'):
            bpy.data.objects.remove(obj, do_unlink=True)
    sun_energy = {'day': 4.6, 'golden': 3.6, 'overcast': 0.55, 'dusk': 0.22, 'aurora': 0.18}.get(shot['grade'], shot['sun_strength'])
    if sun_energy > 0.05:
        ld = bpy.data.lights.new('VL_Sun', type='SUN')
        ld.energy = sun_energy
        ld.angle = math.radians(28.0 if (shot['grade'] == 'overcast' or shot['rain']) else 0.55)
        color_map = {
            'golden': (1.0, 0.74, 0.48),
            'dusk': (0.58, 0.68, 1.0),
            'aurora': (0.48, 0.96, 0.80),
            'overcast': (0.86, 0.90, 0.96),
        }
        ld.color = color_map.get(shot['grade'], (1.0, 0.96, 0.90))
        lo = bpy.data.objects.new('VL_Sun', ld)
        scene.collection.objects.link(lo)
        _, _, direction = shot['_resolved_solar']
        lo.rotation_euler = direction.to_track_quat('Z', 'Y').to_euler()

    return anim_nodes


def find_serif_font() -> str:
    for p in (
        '/System/Library/Fonts/Supplemental/Didot.ttc',
        '/System/Library/Fonts/Supplemental/Baskerville.ttc',
        '/System/Library/Fonts/Supplemental/Georgia.ttf',
        '/System/Library/Fonts/Times.ttc',
    ):
        if Path(p).exists():
            return p
    return ''


def build_plate_segment_mp4(
    plate_png: Path,
    seg_mp4: Path,
    width: int,
    height: int,
    fps: int,
    dur: float,
    plate_motion: tuple[float, float, float, float, float, float],
    fade_in: float,
    fade_out: float,
    place_name: str,
    with_titles: bool,
):
    """Generates a buttery-smooth sub-pixel Lanczos-3 4K pan/dolly segment from a 5.5K Cycles plate."""
    ffmpeg = shutil.which('ffmpeg') or '/opt/homebrew/bin/ffmpeg'
    py3 = shutil.which('python3') or '/usr/bin/python3'
    font_path = find_serif_font() if with_titles else ''
    z0, z1, cx0, cy0, cx1, cy1 = plate_motion

    vf_parts = [
        f'fade=t=in:st=0:d={fade_in:.2f}',
        f'fade=t=out:st={max(0.1, dur - fade_out):.2f}:d={fade_out:.2f}',
    ]
    if with_titles and font_path and place_name:
        is_vert = height > width
        fs = int(width * 0.036) if is_vert else int(height * 0.032)
        y_pos = int(height * 0.125) if is_vert else int(height * 0.89)
        spaced = '  '.join(list(place_name.upper())).replace("'", r"\'")
        t0, t1, t2, t3 = 0.6, 1.4, max(1.6, dur - 1.4), max(1.8, dur - 0.6)
        alpha_expr = (
            f"if(lt(t,{t0}),0,"
            f"if(lt(t,{t1}),(t-{t0})/{t1 - t0},"
            f"if(lt(t,{t2}),1,"
            f"if(lt(t,{t3}),({t3}-t)/{t3 - t2},0))))"
        )
        vf_parts.append(
            f"drawtext=fontfile='{font_path}':text='{spaced}':fontsize={fs}:"
            f"fontcolor=0xfaf6ec:alpha='{alpha_expr}':x=(w-text_w)/2:y={y_pos}:"
            f"shadowcolor=black@0.45:shadowx=0:shadowy=3"
        )

    helper_code = f"""
import sys, subprocess
from PIL import Image

img = Image.open({str(plate_png)!r}).convert('RGB')
pw, ph = img.size
W, H, FPS, DUR = {width}, {height}, {fps}, {dur}
n_frames = max(2, int(round(DUR * FPS)))
z0, z1, cx0, cy0, cx1, cy1 = {z0}, {z1}, {cx0}, {cy0}, {cx1}, {cy1}

cmd = [
    {ffmpeg!r}, '-y', '-loglevel', 'error',
    '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{{W}}x{{H}}', '-r', str(FPS), '-i', '-',
    '-vf', {','.join(vf_parts)!r},
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p',
    {str(seg_mp4)!r},
]
proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
try:
    for i in range(n_frames):
        f = i / max(1, n_frames - 1)
        u = f * f * (3.0 - 2.0 * f)
        z = z0 + (z1 - z0) * u
        cx = cx0 + (cx1 - cx0) * u
        cy = cy0 + (cy1 - cy0) * u
        cw = pw / z
        ch = ph / z
        x0 = max(0.0, min(pw - cw, cx * pw - cw * 0.5))
        y0 = max(0.0, min(ph - ch, cy * ph - ch * 0.5))
        frame = img.resize((W, H), resample=Image.Resampling.LANCZOS, box=(x0, y0, x0 + cw, y0 + ch))
        proc.stdin.write(frame.tobytes())
finally:
    if proc.stdin:
        proc.stdin.close()
    rc = proc.wait()
    if rc != 0:
        sys.exit(rc)
"""
    subprocess.run([py3, '-c', helper_code], check=True)


def mux_segments_with_audio(shot_clips: list[dict], seg_files: list[Path], out_mp4: Path):
    ffmpeg = shutil.which('ffmpeg') or '/opt/homebrew/bin/ffmpeg'
    audio_dir = ROOT_DIR / 'examples/gallery/bungalow-lake-city/assets/audio'
    total_dur = sum(c['dur'] for c in shot_clips)
    seg_dir = seg_files[0].parent

    concat_list = seg_dir / 'concat.txt'
    concat_list.write_text(''.join(f"file '{p.resolve()}'\n" for p in seg_files), encoding='utf-8')

    audio_tracks = [
        ('breeze.ogg', 0.0, total_dur, 0.34, 0.6, 1.5, True),
        ('shore_lap.ogg', 0.0, total_dur, 0.42, 0.6, 1.5, True),
        ('valley_bell.ogg', 0.6, min(total_dur, 4.2), 0.40, 0.05, 0.9, False),
        ('valley_bell.ogg', max(0.5, total_dur - 5.2), max(1.0, total_dur - 1.2), 0.45, 0.05, 1.0, False),
    ]
    for clip in shot_clips:
        if clip['rain']:
            audio_tracks.append(('rain_bed.ogg', max(0.0, clip['t_start'] - 0.3), min(total_dur, clip['t_end'] + 0.4), 0.64, 0.6, 0.9, True))
            audio_tracks.append(('aare_rapids.ogg', max(0.0, clip['t_start'] - 0.2), min(total_dur, clip['t_end'] + 0.3), 0.32, 0.6, 0.8, True))

    valid_tracks = [t for t in audio_tracks if (audio_dir / t[0]).exists()]
    out_mp4.parent.mkdir(parents=True, exist_ok=True)

    cmd = [ffmpeg, '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', str(concat_list)]
    filter_chains = []
    mix_labels = []
    for i, (fname, start, end, gain, fin, fout, loop) in enumerate(valid_tracks):
        dur = max(0.25, end - start)
        if loop:
            cmd.extend(['-stream_loop', '-1'])
        cmd.extend(['-i', str(audio_dir / fname)])
        in_idx = i + 1
        lbl = f'a{i}'
        delay_ms = int(round(start * 1000))
        fade_out_st = max(0.05, dur - fout)
        filter_chains.append(
            f'[{in_idx}:a]atrim=0:{dur:.3f},asetpts=PTS-STARTPTS,'
            f'afade=t=in:st=0:d={fin:.2f},afade=t=out:st={fade_out_st:.2f}:d={fout:.2f},'
            f'volume={gain:.3f},adelay={delay_ms}|{delay_ms}[{lbl}]'
        )
        mix_labels.append(f'[{lbl}]')

    if mix_labels:
        filter_chains.append(
            f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:normalize=0:dropout_transition=0,"
            f"alimiter=limit=0.92,atrim=0:{total_dur:.3f}[aout]"
        )
        cmd.extend([
            '-filter_complex', ';'.join(filter_chains),
            '-map', '0:v', '-map', '[aout]',
            '-c:v', 'copy',
            '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-ac', '2',
            '-movflags', '+faststart',
            str(out_mp4),
        ])
    else:
        cmd.extend(['-c:v', 'copy', '-movflags', '+faststart', str(out_mp4)])

    subprocess.run(cmd, check=True)
    shutil.rmtree(seg_dir, ignore_errors=True)


def encode_frame_segments(shot_clips: list[dict], out_mp4: Path, width: int, height: int, render_fps: int, target_fps: int, with_titles: bool):
    ffmpeg = shutil.which('ffmpeg') or '/opt/homebrew/bin/ffmpeg'
    font_path = find_serif_font() if with_titles else ''
    seg_dir = out_mp4.parent / f'.{out_mp4.stem}_segs'
    seg_dir.mkdir(parents=True, exist_ok=True)
    seg_files: list[Path] = []
    t_cursor = 0.0

    for idx, clip in enumerate(shot_clips):
        seg_mp4 = seg_dir / f'seg_{idx:02d}.mp4'
        vf_parts = []
        if render_fps < target_fps:
            vf_parts.append(f'minterpolate=fps={target_fps}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1')
        fade_in = 0.45 if idx == 0 else 0.35
        fade_out = 0.65 if idx == len(shot_clips) - 1 else 0.35
        vf_parts.append(f'fade=t=in:st=0:d={fade_in:.2f}')
        vf_parts.append(f"fade=t=out:st={max(0.1, clip['dur'] - fade_out):.2f}:d={fade_out:.2f}")
        if with_titles and font_path and clip.get('place_name'):
            is_vert = height > width
            fs = int(width * 0.036) if is_vert else int(height * 0.032)
            y_pos = int(height * 0.125) if is_vert else int(height * 0.89)
            spaced = '  '.join(list(clip['place_name'].upper())).replace("'", r"\'")
            t0, t1, t2, t3 = 0.6, 1.4, max(1.6, clip['dur'] - 1.4), max(1.8, clip['dur'] - 0.6)
            alpha_expr = f"if(lt(t,{t0}),0,if(lt(t,{t1}),(t-{t0})/{t1 - t0},if(lt(t,{t2}),1,if(lt(t,{t3}),({t3}-t)/{t3 - t2},0))))"
            vf_parts.append(
                f"drawtext=fontfile='{font_path}':text='{spaced}':fontsize={fs}:"
                f"fontcolor=0xfaf6ec:alpha='{alpha_expr}':x=(w-text_w)/2:y={y_pos}:"
                f"shadowcolor=black@0.45:shadowx=0:shadowy=3"
            )
        cmd = [
            ffmpeg, '-y', '-loglevel', 'error',
            '-framerate', str(render_fps),
            '-i', str(clip['frames_dir'] / 'frame_%04d.png'),
            '-vf', ','.join(vf_parts),
            '-t', f"{clip['dur']:.3f}",
            '-r', str(target_fps),
            '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p',
            str(seg_mp4),
        ]
        subprocess.run(cmd, check=True)
        seg_files.append(seg_mp4)
        clip['t_start'] = t_cursor
        clip['t_end'] = t_cursor + clip['dur']
        t_cursor += clip['dur']

    mux_segments_with_audio(shot_clips, seg_files, out_mp4)


def configure_shot_scene(scene, scene_data, shot, water_objs, orig_rough, lights, no_match_solar: bool):
    dark = shot['grade'] in ('sunset', 'dusk', 'night', 'aurora')
    shot['_resolved_solar'] = resolve_solar_vec(scene_data, shot, match_solar=not no_match_solar)
    world_anim = setup_animated_world(scene, shot)
    scene.view_settings.exposure = shot['exposure']

    water_anim_all = []
    lake_mat, wn = make_animated_water_material(f"Lake_{shot['id']}", kind='lake', rain=shot['rain']); water_anim_all.append(wn)
    aare_mat, wn = make_animated_water_material(f"Aare_{shot['id']}", kind='aare', rain=shot['rain']); water_anim_all.append(wn)
    pond_mat, wn = make_animated_water_material(f"Pond_{shot['id']}", kind='pond', rain=shot['rain']); water_anim_all.append(wn)
    film_mat, wn = make_animated_water_material(f"Film_{shot['id']}", kind='clear_film', rain=shot['rain']); water_anim_all.append(wn)
    tajp_mat, wn = make_animated_water_material(f"TajP_{shot['id']}", kind='taj_pool', rain=shot['rain']); water_anim_all.append(wn)
    hoh_mat, wn = make_animated_water_material(f"Hoh_{shot['id']}", kind='hohematte', rain=shot['rain']); water_anim_all.append(wn)
    sc_mat, wn = make_animated_water_material(f"Scala_{shot['id']}", kind='scala_cyan', rain=shot['rain']); water_anim_all.append(wn)

    for wo in water_objs:
        nm = wo.name.lower()
        if shot.get('uniform_water') and ('aare' in nm or 'lago-' in nm or 'canal' in nm):
            m_use = lake_mat
        elif 'aare' in nm:
            m_use = aare_mat
        elif 'scala-blu-pool' in nm:
            m_use = sc_mat
        elif 'hohematte-fountain' in nm:
            m_use = hoh_mat
        elif 'leela-chevron-pool' in nm or 'forest-spring-pond' in nm:
            m_use = film_mat
        elif 'taj-courtyard-pool' in nm:
            m_use = tajp_mat
        elif 'lago-' in nm or 'surya-sarovar' in nm:
            m_use = lake_mat
        else:
            m_use = pond_mat
        wo.data.materials.clear()
        wo.data.materials.append(m_use)

    apply_rain_wetness(orig_rough, shot['rain'], dark)
    for role, ld in lights:
        if role == 'palace':
            ld.energy = 2600.0 if shot['grade'] == 'aurora' else (1800.0 if dark else (850.0 if shot['grade'] == 'golden' else 0.0))
        elif role == 'wisteria':
            ld.energy = 420.0 if dark else (300.0 if shot['rain'] else 60.0)
        elif role == 'scala_step':
            ld.energy = 125.0 if shot['grade'] == 'dusk' else (130.0 if dark else 0.0)
        elif role == 'scala_cyan':
            ld.energy = 1050.0 if shot['grade'] == 'dusk' else (1100.0 if dark else 0.0)
        else:
            ld.energy = 280.0 if dark else (80.0 if shot['grade'] == 'golden' else 18.0)

    return world_anim, water_anim_all


def main():
    args = parse_args()
    width, height, fmt_label = FORMATS[args.format]
    is_vertical = height > width
    render_fps = args.render_fps if args.render_fps > 0 else args.fps

    scene_data = json.loads(args.scene.read_text(encoding='utf-8'))

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    enable_best_cycles_device(scene)

    scene.render.use_persistent_data = True
    scene.cycles.samples = 16 if args.preview_check else args.samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.05 if args.preview_check else args.adaptive_threshold
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 6
    try:
        scene.cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    except Exception:
        pass

    print(f'[CYCLES-4K] Importing Cinema-Pure GLB: {args.glb} ...')
    t_imp = time.time()
    bpy.ops.import_scene.gltf(filepath=str(args.glb))
    print(f'[CYCLES-4K] Imported in {time.time() - t_imp:.1f}s · Format: {fmt_label} · mode={args.mode} · {scene.cycles.samples} spp')

    try:
        scene.view_settings.view_transform = 'AgX'
        scene.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        scene.view_settings.view_transform = 'Filmic'
    scene.view_settings.gamma = 1.0

    if args.preview_check:
        rw, rh = width // 2, height // 2
    elif args.mode == 'plate' and not args.keyframes_only and not args.benchmark:
        rw = int(round(width * args.oversample / 2.0)) * 2
        rh = int(round(height * args.oversample / 2.0)) * 2
    else:
        rw, rh = width, height

    scene.render.resolution_x = rw
    scene.render.resolution_y = rh
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.compression = 15

    cam_data = bpy.data.cameras.new('VL_Cinema_Cam')
    cam_obj = bpy.data.objects.new('VL_Cinema_Cam', cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    orig_rough = {}
    water_objs = upgrade_scene_materials(orig_rough)
    print(f'[CYCLES-4K] Upgraded {len(water_objs)} water surfaces · Render size: {rw}x{rh}')
    lights = add_scene_accent_lights(scene)

    only_filters = [s.strip().lower() for s in args.only.split(',') if s.strip()]
    shots = [
        dict(s) for s in CINEMA_SHOTS
        if not only_filters or any(f in s['id'].lower() for f in only_filters)
    ]
    if not shots:
        raise SystemExit(f'No shots matched --only {args.only}')

    if args.benchmark:
        shot = shots[0]
        out_dir = args.out if args.out.suffix == '' else args.out.parent / 'cycles-benchmark'
        out_dir.mkdir(parents=True, exist_ok=True)
        world_anim, water_anim_all = configure_shot_scene(scene, scene_data, shot, water_objs, orig_rough, lights, args.no_match_solar)
        fov = shot['fov_v'] if is_vertical else shot['fov_h']
        times = []
        for fi in range(3):
            u = ease_in_out(fi / 2.0)
            set_camera_from_plan(cam_obj, lerp3(shot['eye0'], shot['eye1'], u), lerp3(shot['tgt0'], shot['tgt1'], u), fov)
            for n1, n2 in water_anim_all:
                n1.inputs['W'].default_value = fi * 0.08
                n2.inputs['W'].default_value = fi * 0.16
            for nd, spd in world_anim:
                nd.inputs['W'].default_value = fi * spd
            out_png = out_dir / f'bench_{fi:02d}.png'
            scene.render.filepath = str(out_png)
            t0 = time.time()
            bpy.ops.render.render(write_still=True)
            dt = time.time() - t0
            times.append(dt)
            print(f'[BENCH] frame {fi}: {dt:.2f}s -> {out_png}')
        warm = sum(times[1:]) / max(1, len(times) - 1)
        print(f'[BENCH SUMMARY] {rw}x{rh} @ {scene.cycles.samples} spp: cold={times[0]:.2f}s, warm={warm:.2f}s/frame')
        return

    if args.preview_check or args.keyframes_only:
        kf_dir = args.out if args.out.suffix == '' else args.out.parent / 'cycles-keyframes'
        kf_dir.mkdir(parents=True, exist_ok=True)
        for shot in shots:
            configure_shot_scene(scene, scene_data, shot, water_objs, orig_rough, lights, args.no_match_solar)
            fov = shot['fov_v'] if is_vertical else shot['fov_h']
            set_camera_from_plan(cam_obj, lerp3(shot['eye0'], shot['eye1'], 0.5), lerp3(shot['tgt0'], shot['tgt1'], 0.5), fov)
            out_png = kf_dir / f"{shot['id']}.png"
            scene.render.filepath = str(out_png)
            t0 = time.time()
            bpy.ops.render.render(write_still=True)
            print(f"[CYCLES-4K PREVIEW] {out_png.name} ({rw}x{rh}, {scene.cycles.samples} spp, {time.time() - t0:.1f}s)")
        return

    if args.mode == 'plate':
        plates_dir = args.out.parent / f'.{args.out.stem}_plates'
        seg_dir = args.out.parent / f'.{args.out.stem}_segs'
        plates_dir.mkdir(parents=True, exist_ok=True)
        seg_dir.mkdir(parents=True, exist_ok=True)
        shot_clips = []
        seg_files: list[Path] = []
        t_cursor = 0.0

        for idx, shot in enumerate(shots):
            configure_shot_scene(scene, scene_data, shot, water_objs, orig_rough, lights, args.no_match_solar)
            fov = shot['fov_v'] if is_vertical else shot['fov_h']
            set_camera_from_plan(cam_obj, lerp3(shot['eye0'], shot['eye1'], 0.5), lerp3(shot['tgt0'], shot['tgt1'], 0.5), fov)
            plate_png = plates_dir / f"{shot['id']}.png"
            scene.render.filepath = str(plate_png)
            t0 = time.time()
            print(f"[CYCLES-4K PLATE] Rendering {shot['id']} ({rw}x{rh} @ {scene.cycles.samples} spp, {shot['grade']}) ...")
            bpy.ops.render.render(write_still=True)
            print(f"[CYCLES-4K PLATE] Rendered {plate_png.name} in {time.time() - t0:.1f}s")

            seg_mp4 = seg_dir / f'seg_{idx:02d}.mp4'
            t_pan = time.time()
            fade_in = 0.55 if idx == 0 else 0.40
            fade_out = 0.70 if idx == len(shots) - 1 else 0.40
            build_plate_segment_mp4(
                plate_png=plate_png,
                seg_mp4=seg_mp4,
                width=width,
                height=height,
                fps=args.fps,
                dur=args.shot_dur,
                plate_motion=shot['plate_motion'],
                fade_in=fade_in,
                fade_out=fade_out,
                place_name=shot['place_name'],
                with_titles=args.with_titles,
            )
            print(f"[CYCLES-4K PAN] Encoded {args.shot_dur:.1f}s silky 4K pan ({width}x{height} @ {args.fps}fps) in {time.time() - t_pan:.1f}s")
            seg_files.append(seg_mp4)
            shot_clips.append({
                'id': shot['id'],
                'place_name': shot['place_name'],
                'rain': shot['rain'],
                'dur': args.shot_dur,
                't_start': t_cursor,
                't_end': t_cursor + args.shot_dur,
            })
            t_cursor += args.shot_dur

        print(f'[CYCLES-4K] Muxing {len(seg_files)} 4K path-traced shots + 48 kHz spatial audio -> {args.out} ...')
        mux_segments_with_audio(shot_clips, seg_files, args.out)
        if not args.keep_frames:
            shutil.rmtree(plates_dir, ignore_errors=True)
        size_mb = args.out.stat().st_size / 1048576.0
        print(f'[CYCLES-4K DONE] {args.out} ({size_mb:.1f} MB)')
        return

    # Full frame-by-frame 3D animated Cycles render mode (--mode frames)
    frames_root = args.out.parent / f'.{args.out.stem}_frames'
    frames_root.mkdir(parents=True, exist_ok=True)
    shot_clips = []
    for shot in shots:
        world_anim, water_anim_all = configure_shot_scene(scene, scene_data, shot, water_objs, orig_rough, lights, args.no_match_solar)
        fov = shot['fov_v'] if is_vertical else shot['fov_h']
        shot_frames_dir = frames_root / shot['id']
        shot_frames_dir.mkdir(parents=True, exist_ok=True)
        n_frames = max(2, int(round(args.shot_dur * render_fps)))
        t_shot = time.time()
        print(f"[CYCLES-4K] Rendering 3D shot {shot['id']} ({n_frames} frames @ {render_fps}fps -> {args.shot_dur:.1f}s @ {args.fps}fps) ...")
        for fi in range(n_frames):
            frac = fi / max(1, n_frames - 1)
            u = ease_in_out(frac)
            t_sec = frac * args.shot_dur
            set_camera_from_plan(cam_obj, lerp3(shot['eye0'], shot['eye1'], u), lerp3(shot['tgt0'], shot['tgt1'], u), fov)
            for n1, n2 in water_anim_all:
                n1.inputs['W'].default_value = t_sec * 0.12
                n2.inputs['W'].default_value = t_sec * 0.24
            for nd, spd in world_anim:
                nd.inputs['W'].default_value = t_sec * spd
            out_png = shot_frames_dir / f'frame_{fi:04d}.png'
            scene.render.filepath = str(out_png)
            bpy.ops.render.render(write_still=True)
            if (fi + 1) % max(1, n_frames // 4) == 0 or fi == n_frames - 1:
                elapsed = time.time() - t_shot
                print(f"  [{shot['id']}] {fi + 1}/{n_frames} ({(fi + 1)/max(0.01, elapsed):.2f} fps, {elapsed:.1f}s)")
        shot_clips.append({
            'id': shot['id'],
            'place_name': shot['place_name'],
            'rain': shot['rain'],
            'dur': args.shot_dur,
            'frames_dir': shot_frames_dir,
        })

    encode_frame_segments(shot_clips, args.out, width, height, render_fps, args.fps, args.with_titles)
    if not args.keep_frames:
        shutil.rmtree(frames_root, ignore_errors=True)
    size_mb = args.out.stat().st_size / 1048576.0
    print(f'[CYCLES-4K DONE] {args.out} ({size_mb:.1f} MB)')


if __name__ == '__main__':
    main()
