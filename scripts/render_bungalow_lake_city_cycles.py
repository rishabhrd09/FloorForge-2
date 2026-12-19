"""Offline Blender Cycles path-traced hero stills for Villa Lago · Bungalow Lake City (v2).

Imports the full viewer presentation GLB, upgrades:
  - Lago Sereno, Lago Thun, Lago Brienz · Bhojtal & Surya Sarovar -> physical ray-traced Fresnel wave-bump alpine lake water
  - Fiume Aare River channels -> Interlaken milky glacial-flour turquoise water
  - Leela Palace chevron pool & Interlaken Koi pond -> crystal-clear translucent reflective glass
  - Monsoon rain shots -> mirror-glossy wet hex-paver clearcoat shaders
  - Aurora Borealis shot -> procedural Cycles Norway/Iceland multi-curtain green/cyan/violet Northern Lights + starfield sky!
  - Heritage palace & alley point lights (Raj Niwas, Surya Mahal, Bhojtal Ghats, Via del Tramonto)

Renders 11 1600x1000 AgX + OpenImageDenoise stills on Metal GPU into `evidence/bungalow-lake-city/cycles/`.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

SHOTS = [
    {
        'name': '01-aerial-valley-golden',
        'preset': 'twin_lakes_interlaken_aerial',
        'grade': 'golden',
        'rain': False,
        'sun_elev': 14.0,
        'sun_az': 218.0,
        'sun_strength': 3.6,
        'sky_strength': 0.45,
        'exposure': -0.35,
    },
    {
        'name': '02-kawaguchiko-mirror-peak',
        'preset': 'kawaguchiko_peak',
        'grade': 'golden',
        'rain': False,
        'sun_elev': 11.5,
        'sun_az': 132.0,
        'sun_strength': 3.8,
        'sky_strength': 0.52,
        'exposure': -0.25,
    },
    {
        'name': '03-villa-aurelia-hero-day',
        'preset': 'hero_bungalow',
        'grade': 'day',
        'rain': False,
        'sun_elev': 32.0,
        'sun_az': 218.0,
        'sun_strength': 3.6,
        'sky_strength': 0.28,
        'exposure': -1.15,
    },
    {
        'name': '04-taj-lake-palace-golden',
        'preset': 'taj_lake_palace_udaipur',
        'grade': 'golden',
        'rain': False,
        'sun_elev': 12.5,
        'sun_az': 224.0,
        'sun_strength': 3.5,
        'sky_strength': 0.48,
        'exposure': -0.42,
    },
    {
        'name': '05-leela-palace-chevron-court',
        'preset': 'leela_palace_chevron_pool',
        'grade': 'golden',
        'rain': False,
        'sun_elev': 15.0,
        'sun_az': 118.0,
        'sun_strength': 3.2,
        'sky_strength': 0.36,
        'exposure': -1.35,
    },
    {
        'name': '06-aare-river-interlaken-day',
        'preset': 'aare_river_interlaken',
        'grade': 'day',
        'rain': False,
        'sun_elev': 30.0,
        'sun_az': 208.0,
        'sun_strength': 3.7,
        'sky_strength': 0.30,
        'exposure': -0.95,
    },
    {
        'name': '07-monsoon-wet-garden-rain',
        'preset': 'monsoon_home_garden',
        'grade': 'overcast',
        'rain': True,
        'sun_elev': 26.0,
        'sun_az': 195.0,
        'sun_strength': 1.1,
        'sky_strength': 0.72,
        'exposure': 0.15,
    },
    {
        'name': '08-sunset-lantern-alley',
        'preset': 'sunset_lantern_alley',
        'grade': 'sunset',
        'rain': True,
        'sun_elev': 2.2,
        'sun_az': 184.0,
        'sun_strength': 1.8,
        'sky_strength': 0.42,
        'exposure': 0.10,
    },
    {
        'name': '09-aurora-borealis-lake-palace',
        'preset': 'northern_lights_lake_palace',
        'grade': 'aurora',
        'rain': False,
        'sun_elev': 16.0,
        'sun_az': 190.0,
        'sun_strength': 0.22,
        'sky_strength': 1.85,
        'exposure': -0.10,
    },
    {
        'name': '10-cypress-islets-day',
        'preset': 'cypress_islets',
        'grade': 'day',
        'rain': False,
        'sun_elev': 28.0,
        'sun_az': 214.0,
        'sun_strength': 3.8,
        'sky_strength': 0.32,
        'exposure': -0.85,
    },
    {
        'name': '11-lugano-tulip-pier-day',
        'preset': 'lugano_tulip_promenade_pier',
        'grade': 'day',
        'rain': False,
        'sun_elev': 28.0,
        'sun_az': 196.0,
        'sun_strength': 3.6,
        'sky_strength': 0.32,
        'exposure': -0.92,
    },
    {
        'name': '12-wisteria-flower-bridge-rain',
        'preset': 'wisteria_flower_bridge_rain',
        'grade': 'overcast',
        'rain': True,
        'sun_elev': 24.0,
        'sun_az': 170.0,
        'sun_strength': 0.95,
        'sky_strength': 0.78,
        'exposure': 0.05,
    },
    {
        'name': '13-santorini-blue-hour-steps',
        'preset': 'santorini_blue_hour_steps',
        'grade': 'dusk',
        'rain': False,
        'sun_elev': 1.8,
        'sun_az': 135.0,
        'sun_strength': 0.25,
        'sky_strength': 1.25,
        'exposure': 0.25,
    },
    {
        'name': '14-hohematte-fountain-day',
        'preset': 'hohematte_turquoise_fountain',
        'grade': 'day',
        'rain': False,
        'sun_elev': 32.0,
        'sun_az': 212.0,
        'sun_strength': 3.7,
        'sky_strength': 0.30,
        'exposure': -0.95,
    },
]


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--glb', type=Path, required=True)
    p.add_argument('--scene', type=Path, required=True)
    p.add_argument('--out', type=Path, required=True)
    p.add_argument('--width', type=int, default=1600)
    p.add_argument('--height', type=int, default=1000)
    p.add_argument('--samples', type=int, default=64)
    p.add_argument('--only', default='', help='Optional comma-separated shot name substrings')
    p.add_argument('--no-match-solar', action='store_true', help='Use legacy per-shot sun azimuth instead of scene.json solar.vector_local')
    return p.parse_args(argv)


def resolve_solar_vec(scene_data: dict, shot: dict, match_solar: bool = True) -> tuple[float, float, Vector]:
    """Return (elev_deg, sky_rot_rad, sun_dir_vec) aligned with scene.json solar.vector_local."""
    sol = scene_data.get('solar') or {}
    vec = sol.get('vector_local')
    if match_solar and isinstance(vec, list) and len(vec) == 3:
        vx, vy, vz = float(vec[0]), float(vec[1]), float(vec[2])
        horiz = math.hypot(vx, vy) or 1e-6
        hx, hy = vx / horiz, vy / horiz
        base_elev = math.degrees(math.asin(max(-1.0, min(1.0, vz / (math.hypot(horiz, vz) or 1.0)))))
        grade = shot['grade']
        if grade == 'golden':
            elev_deg = 7.5
        elif grade == 'sunset':
            elev_deg = 2.2
        elif grade == 'dusk':
            elev_deg = 1.6
        else:
            elev_deg = base_elev  # Exact 27.915 deg for day & overcast!
        el_r = math.radians(elev_deg)
        sun_dir = Vector((hx * math.cos(el_r), hy * math.cos(el_r), math.sin(el_r))).normalized()
        # Blender TexSky sun_rotation=0 points sun toward -Y (South), rotating clockwise around +Z
        sky_rot = math.atan2(-hx, -hy)
        return elev_deg, sky_rot, sun_dir
    elev_deg = float(shot['sun_elev'])
    az_r = math.radians(float(shot['sun_az']))
    el_r = math.radians(elev_deg)
    sun_dir = Vector((math.cos(el_r) * math.sin(az_r), math.cos(el_r) * math.cos(az_r), math.sin(el_r))).normalized()
    return elev_deg, math.atan2(-sun_dir.x, -sun_dir.y), sun_dir


def enable_best_cycles_device(scene):
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons.get('cycles')
    used = 'CPU'
    if prefs:
        cp = prefs.preferences
        for backend in ('METAL', 'CUDA', 'OPTIX', 'HIP'):
            try:
                cp.compute_device_type = backend
                cp.get_devices()
                devs = [d for d in cp.devices if d.type == backend]
                if devs:
                    for d in cp.devices:
                        d.use = (d.type == backend)
                    scene.cycles.device = 'GPU'
                    used = f'{backend} ({devs[0].name})'
                    break
            except Exception:
                continue
    if used == 'CPU':
        scene.cycles.device = 'CPU'
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.025
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 6
    scene.cycles.transparent_max_bounces = 8
    print(f'[CYCLES] Device: {used}')


def make_physical_water_material(name: str, kind: str = 'lake', rain: bool = False):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')

    if kind == 'aare':
        # Luminous Interlaken milky glacial-flour turquoise Aare River!
        bsdf.inputs['Base Color'].default_value = (0.045, 0.56, 0.54, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.045 if not rain else 0.08
        if 'Subsurface Weight' in bsdf.inputs:
            bsdf.inputs['Subsurface Weight'].default_value = 0.25
        trans = 0.14
        bump_str = 0.055
    elif kind == 'clear_film':
        # Ultra-clear shallow reflecting mirror (Leela Palace chevron pool & Koi pond!)
        bsdf.inputs['Base Color'].default_value = (0.72, 0.94, 0.92, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.012
        bsdf.inputs['Alpha'].default_value = 0.34
        trans = 0.72
        bump_str = 0.012
    elif kind == 'taj_pool':
        bsdf.inputs['Base Color'].default_value = (0.03, 0.52, 0.54, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.018
        trans = 0.38
        bump_str = 0.018
    elif kind == 'hohematte':
        # Luminous Interlaken Höhematte pale-aqua turquoise mirror fountain basin!
        bsdf.inputs['Base Color'].default_value = (0.14, 0.78, 0.74, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.015
        if 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = (0.06, 0.45, 0.44, 1.0)
            bsdf.inputs['Emission Strength'].default_value = 0.28
        trans = 0.42
        bump_str = 0.018
    elif kind == 'scala_cyan':
        # Backlit glowing Santorini blue-hour cyan-turquoise infinity plunge pool!
        bsdf.inputs['Base Color'].default_value = (0.08, 0.96, 0.88, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.020
        if 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = (0.08, 0.98, 0.90, 1.0)
            bsdf.inputs['Emission Strength'].default_value = 4.2
        trans = 0.18
        bump_str = 0.016
    elif kind == 'lake':
        bsdf.inputs['Base Color'].default_value = (0.016, 0.148, 0.178, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.022 if not rain else 0.062
        trans = 0.26
        bump_str = 0.028 if not rain else 0.082
    else:
        bsdf.inputs['Base Color'].default_value = (0.016, 0.135, 0.115, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.026 if not rain else 0.065
        trans = 0.32
        bump_str = 0.026 if not rain else 0.078

    bsdf.inputs['IOR'].default_value = 1.333
    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = 0.76
    if 'Coat Weight' in bsdf.inputs:
        bsdf.inputs['Coat Weight'].default_value = 0.90
        bsdf.inputs['Coat Roughness'].default_value = 0.012 if not rain else 0.048
    if 'Transmission Weight' in bsdf.inputs:
        bsdf.inputs['Transmission Weight'].default_value = trans

    tc = nt.nodes.new('ShaderNodeTexCoord')
    n1 = nt.nodes.new('ShaderNodeTexNoise')
    n1.inputs['Scale'].default_value = 1.6 if kind == 'lake' else (2.4 if kind == 'aare' else 3.4)
    n1.inputs['Detail'].default_value = 6.0
    n1.inputs['Roughness'].default_value = 0.55

    n2 = nt.nodes.new('ShaderNodeTexNoise')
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
    return mat


def setup_world(scene, shot):
    world = scene.world or bpy.data.worlds.new('VillaLagoWorld')
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    bg.inputs['Strength'].default_value = shot['sky_strength']

    if shot['grade'] == 'sunset':
        tc = nt.nodes.new('ShaderNodeTexCoord')
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        cr = ramp.color_ramp
        cr.elements[0].position = 0.0
        cr.elements[0].color = (1.0, 0.34, 0.12, 1.0)
        cr.elements[1].position = 0.45
        cr.elements[1].color = (0.06, 0.09, 0.34, 1.0)
        e1 = cr.elements.new(0.08)
        e1.color = (1.0, 0.48, 0.18, 1.0)
        e2 = cr.elements.new(0.18)
        e2.color = (0.86, 0.22, 0.38, 1.0)
        e3 = cr.elements.new(0.30)
        e3.color = (0.34, 0.14, 0.42, 1.0)
        nt.links.new(tc.outputs['Generated'], sep.inputs['Vector'])
        nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
        nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
        bg.inputs['Strength'].default_value = 1.65
    elif shot['grade'] == 'dusk':
        # Deep Santorini cobalt-indigo blue-hour sky with subtle rose-violet horizon blush!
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
        # Silky photorealistic Norway Lofoten / Iceland Aurora Borealis curtains + deep starry sky!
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

        # Broad sinuous horizontal-arc sweep modulated by soft vertical magnetic ray pillars (zero harsh zebra bands!)
        map_arc = nt.nodes.new('ShaderNodeMapping')
        map_arc.inputs['Scale'].default_value = (1.6, 1.6, 3.2)
        nt.links.new(tc.outputs['Generated'], map_arc.inputs['Vector'])
        n_arc = nt.nodes.new('ShaderNodeTexNoise')
        n_arc.inputs['Scale'].default_value = 2.1
        n_arc.inputs['Detail'].default_value = 3.0
        n_arc.inputs['Roughness'].default_value = 0.45
        n_arc.inputs['Distortion'].default_value = 1.4
        nt.links.new(map_arc.outputs['Vector'], n_arc.inputs['Vector'])

        map_ray = nt.nodes.new('ShaderNodeMapping')
        map_ray.inputs['Scale'].default_value = (18.0, 18.0, 0.35)
        nt.links.new(tc.outputs['Generated'], map_ray.inputs['Vector'])
        n_ray = nt.nodes.new('ShaderNodeTexNoise')
        n_ray.inputs['Scale'].default_value = 1.8
        n_ray.inputs['Detail'].default_value = 4.0
        n_ray.inputs['Roughness'].default_value = 0.52
        nt.links.new(map_ray.outputs['Vector'], n_ray.inputs['Vector'])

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
        ar.elements[0].position = 0.08
        ar.elements[0].color = (0.0, 0.0, 0.0, 1.0)
        ar.elements[1].position = 0.46
        ar.elements[1].color = (0.0, 0.0, 0.0, 1.0)
        a1 = ar.elements.new(0.16)
        a1.color = (1.0, 1.0, 1.0, 1.0)
        a2 = ar.elements.new(0.28)
        a2.color = (0.58, 0.58, 0.58, 1.0)
        nt.links.new(sep.outputs['Z'], alt_ramp.inputs['Fac'])

        # Luminous neon oxygen-green base -> aqua-cyan -> subtle upper violet/magenta veil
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
        # Eliminate duplicate sun (keep sky diffuse scattering clean; VL_Sun provides exact solar irradiance!)
        if hasattr(sky, 'sun_disc'):
            sky.sun_disc = False
        elev_deg, sky_rot, sun_dir = shot['_resolved_solar']
        if hasattr(sky, 'sun_elevation'):
            sky.sun_elevation = math.radians(elev_deg)
        if hasattr(sky, 'sun_rotation'):
            sky.sun_rotation = sky_rot
        if hasattr(sky, 'air_density'):
            sky.air_density = 1.25 if shot['grade'] == 'day' else 1.8
        if hasattr(sky, 'dust_density'):
            sky.dust_density = 3.8 if shot['grade'] == 'overcast' else (0.8 if shot['grade'] == 'day' else 2.2)
        if hasattr(sky, 'ozone_density'):
            sky.ozone_density = 1.6
        nt.links.new(sky.outputs['Color'], bg.inputs['Color'])
        # Calibrated physical sky strength keeping highlight clip < 2% (single physical sun ratio!)
        sky_scale = {'day': 0.24, 'golden': 0.34, 'overcast': 0.38, 'sunset': 0.32, 'dusk': 0.90}.get(shot['grade'], shot['sky_strength'])
        bg.inputs['Strength'].default_value = sky_scale

    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])

    for obj in list(bpy.data.objects):
        if obj.type == 'LIGHT' and obj.name.startswith('VL_Sun'):
            bpy.data.objects.remove(obj, do_unlink=True)
    sun_energy = {'day': 4.6, 'golden': 3.2, 'overcast': 0.45, 'sunset': 1.9, 'dusk': 0.22, 'aurora': 0.18}.get(shot['grade'], shot['sun_strength'])
    if sun_energy > 0.05:
        ld = bpy.data.lights.new('VL_Sun', type='SUN')
        ld.energy = sun_energy
        ld.angle = math.radians(28.0 if (shot['grade'] == 'overcast' or shot['rain']) else 0.55)
        if shot['grade'] == 'golden':
            ld.color = (1.0, 0.72, 0.46)
        elif shot['grade'] == 'sunset':
            ld.color = (1.0, 0.50, 0.28)
        elif shot['grade'] == 'dusk':
            ld.color = (0.58, 0.68, 1.0)
        elif shot['grade'] == 'aurora':
            ld.color = (0.48, 0.96, 0.80)
        elif shot['grade'] == 'overcast':
            ld.color = (0.86, 0.90, 0.96)
        else:
            ld.color = (1.0, 0.96, 0.90)
        lo = bpy.data.objects.new('VL_Sun', ld)
        scene.collection.objects.link(lo)
        _, _, direction = shot['_resolved_solar']
        lo.rotation_euler = direction.to_track_quat('Z', 'Y').to_euler()


def set_camera_from_plan(cam_obj, eye, target, fov_deg):
    p_eye = Vector((eye[0], eye[1], eye[2]))
    p_tgt = Vector((target[0], target[1], target[2]))
    cam_obj.location = p_eye
    cam_obj.rotation_euler = (p_tgt - p_eye).to_track_quat('-Z', 'Y').to_euler()
    cam_obj.data.sensor_fit = 'VERTICAL'
    cam_obj.data.sensor_height = 24.0
    cam_obj.data.angle_y = math.radians(fov_deg)
    cam_obj.data.clip_start = 0.1
    cam_obj.data.clip_end = 3600.0


def upgrade_scene_materials(orig_rough):
    water_objs = []
    for obj in bpy.data.objects:
        if obj.type != 'MESH':
            continue
        nm = obj.name.lower()
        # Hide WebGL-only sky domes/ribbons in Cycles so Blender's physical sky & Aurora world light cleanly
        if any(skip in nm for skip in ('vlc-sky-clouds', 'vlc-aurora-borealis', 'vlc-arctic-stars')):
            obj.hide_render = True
            continue
        has_water_mat = any(slot.material and 'vlc-water-proxy' in slot.material.name.lower() for slot in obj.material_slots)
        if has_water_mat or any(tag in nm for tag in (
            'vlc-lago-', 'vlc-surya-sarovar', 'vlc-pond-', 'vlc-water-', 'vlc-canal', 'vlc-rill',
        )):
            water_objs.append(obj)
        # Enrich distant alpine mountain amphitheatre with multi-scale procedural spruce-canopy & crag bump!
        if 'vlc-mountain-amphitheatre' in nm:
            for slot in obj.material_slots:
                mat = slot.material
                if not mat or not mat.use_nodes:
                    continue
                nt = mat.node_tree
                bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
                if not bsdf:
                    continue
                tc = nt.nodes.new('ShaderNodeTexCoord')
                n_can = nt.nodes.new('ShaderNodeTexNoise')
                n_can.inputs['Scale'].default_value = 0.22
                n_can.inputs['Detail'].default_value = 10.0
                n_can.inputs['Roughness'].default_value = 0.68
                nt.links.new(tc.outputs['Object'], n_can.inputs['Vector'])
                bump = nt.nodes.new('ShaderNodeBump')
                bump.inputs['Strength'].default_value = 0.55
                bump.inputs['Distance'].default_value = 2.8
                nt.links.new(n_can.outputs['Fac'], bump.inputs['Height'])
                nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
                # Modulate vertex base color gently for rich organic Swiss forest stippling!
                bc_in = bsdf.inputs['Base Color']
                if bc_in.is_linked:
                    src = bc_in.links[0].from_socket
                    nt.links.remove(bc_in.links[0])
                    rng = nt.nodes.new('ShaderNodeMapRange')
                    rng.inputs['From Min'].default_value = 0.25
                    rng.inputs['From Max'].default_value = 0.78
                    rng.inputs['To Min'].default_value = 0.58
                    rng.inputs['To Max'].default_value = 1.24
                    nt.links.new(n_can.outputs['Fac'], rng.inputs['Value'])
                    mul = nt.nodes.new('ShaderNodeMix')
                    mul.data_type = 'RGBA'
                    mul.blend_type = 'MULTIPLY'
                    mul.inputs['Factor'].default_value = 0.72
                    nt.links.new(src, mul.inputs[6])
                    nt.links.new(rng.outputs['Result'], mul.inputs[7])
                    nt.links.new(mul.outputs[2], bc_in)
        for slot in obj.material_slots:
            mat = slot.material
            if not mat or not mat.use_nodes:
                continue
            bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if not bsdf:
                continue
            if mat.name not in orig_rough:
                orig_rough[mat.name] = bsdf.inputs['Roughness'].default_value
            if 'glass' in nm and 'pool' not in nm:
                bsdf.inputs['Roughness'].default_value = 0.04
                if 'Transmission Weight' in bsdf.inputs:
                    bsdf.inputs['Transmission Weight'].default_value = 0.85
    return water_objs


def apply_rain_wetness(orig_rough, rain: bool, dark: bool):
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf:
            continue
        mn = mat.name.lower()
        if any(k in mn for k in ('hex', 'cobble', 'stone', 'paver', 'path', 'slate', 'piazza')):
            base_r = orig_rough.get(mat.name, 0.72)
            bsdf.inputs['Roughness'].default_value = base_r * 0.18 if rain else base_r
            if 'Coat Weight' in bsdf.inputs:
                bsdf.inputs['Coat Weight'].default_value = 0.92 if rain else 0.0
                bsdf.inputs['Coat Roughness'].default_value = 0.04 if rain else 0.25
        if any(k in mn for k in ('lamp', 'glow', 'festoon', 'lantern', 'step-led', 'stepled')):
            if 'Emission Strength' in bsdf.inputs:
                bsdf.inputs['Emission Strength'].default_value = 22.0 if dark else (6.5 if rain else 2.4)
        if 'winwarm' in mn or 'window' in mn:
            if 'Emission Strength' in bsdf.inputs and bsdf.inputs['Emission Strength'].default_value > 0.05:
                bsdf.inputs['Emission Strength'].default_value = 8.5 if dark else 0.9


def add_scene_accent_lights(scene):
    lights = []
    # Via del Tramonto alley lanterns
    alley = [
        (-16.5, -10.5, 1.65), (-16.2, -3.5, 1.65), (-17.5, 3.0, 1.65),
        (-19.2, 10.5, 1.65), (-18.5, 17.5, 1.65),
        (-3.3, -11.2, 1.75), (-3.3, -7.2, 1.75), (2.63, -1.6, 2.2),
    ]
    for i, (x, y, z) in enumerate(alley):
        ld = bpy.data.lights.new(f'VL_Lantern_{i}', type='POINT')
        ld.color = (1.0, 0.62, 0.26)
        ld.shadow_soft_size = 0.24
        lo = bpy.data.objects.new(f'VL_Lantern_{i}', ld)
        lo.location = (x, y, z)
        scene.collection.objects.link(lo)
        lights.append(('alley', ld))

    # Raj Niwas (Taj Lake Palace) & Surya Mahal (Leela Palace) warm architectural golden uplights!
    palace = [
        (-46.0, -83.0, 4.0), (-30.0, -94.0, 3.6), (-46.0, -108.0, 4.2), (-46.0, -96.0, 4.8),
        (161.0, 26.0, 4.6), (170.5, 26.0, 3.8), (164.0, 14.0, 3.2),
    ]
    for i, (x, y, z) in enumerate(palace):
        ld = bpy.data.lights.new(f'VL_Palace_{i}', type='POINT')
        ld.color = (1.0, 0.74, 0.40)
        ld.shadow_soft_size = 1.6
        lo = bpy.data.objects.new(f'VL_Palace_{i}', ld)
        lo.location = (x, y, z)
        # Keep palace floodlights illuminating the marble WITHOUT casting raw white spheres in mirror lake water!
        lo.visible_glossy = False
        scene.collection.objects.link(lo)
        lights.append(('palace', ld))
    # Ponte dei Fiori rainy vintage lamps & Santorini Scala Blu warm amber step-LED grazing pools!
    wisteria_lamps = [
        (-141.6, -80.5, 4.4), (-141.6, -71.1, 4.4), (-131.6, -61.5, 3.4), (-127.3, -89.5, 3.4),
    ]
    for i, (x, y, z) in enumerate(wisteria_lamps):
        ld = bpy.data.lights.new(f'VL_WisteriaLamp_{i}', type='POINT')
        ld.color = (1.0, 0.72, 0.36)
        ld.shadow_soft_size = 0.45
        lo = bpy.data.objects.new(f'VL_WisteriaLamp_{i}', ld)
        lo.location = (x, y, z)
        lo.visible_glossy = False
        scene.collection.objects.link(lo)
        lights.append(('wisteria', ld))

    scala_yaw = math.atan2(-138.0 - (-120.2), 159.0 - 135.2)
    sc_c, sc_s = math.cos(scala_yaw), math.sin(scala_yaw)
    for idx_s, step_i in enumerate((2, 5, 8, 11, 14, 16)):
        t = step_i / 17.0
        um = 1.05 + (step_i + 0.5) * (11.8 / 18.0)
        vc = math.sin(t * math.pi * 1.12) * 1.48
        hw = 2.05 + math.sin(t * math.pi) * 0.26
        wt = 4.65 - 3.0 * t
        lv = vc - (hw - 0.42)
        wx = 136.5 + um * sc_c - lv * sc_s
        wy = -121.2 + um * sc_s + lv * sc_c
        wz_l = -0.58 + wt + 0.28
        ld = bpy.data.lights.new(f'VL_ScalaStep_{idx_s}', type='POINT')
        ld.color = (1.0, 0.56, 0.14)
        ld.shadow_soft_size = 0.22
        lo = bpy.data.objects.new(f'VL_ScalaStep_{idx_s}', ld)
        lo.location = (wx, wy, wz_l)
        lo.visible_glossy = False
        scene.collection.objects.link(lo)
        lights.append(('scala_step', ld))

    for idx_p, (pu, pv, pw) in enumerate(((16.8, 3.5, 2.35), (24.0, -2.0, 1.75))):
        px = 136.5 + pu * sc_c - pv * sc_s
        py = -121.2 + pu * sc_s + pv * sc_c
        ld = bpy.data.lights.new(f'VL_ScalaCyan_{idx_p}', type='POINT')
        ld.color = (0.12, 0.98, 0.92)
        ld.shadow_soft_size = 1.4
        lo = bpy.data.objects.new(f'VL_ScalaCyan_{idx_p}', ld)
        lo.location = (px, py, -0.58 + pw)
        lo.visible_glossy = False
        scene.collection.objects.link(lo)
        lights.append(('scala_cyan', ld))
    return lights


def main():
    args = parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    scene_data = json.loads(args.scene.read_text(encoding='utf-8'))
    presets = {p['id']: p for p in scene_data['lakeCityWorld']['presets']}

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    enable_best_cycles_device(scene)

    print(f'[CYCLES] Importing {args.glb} ...')
    bpy.ops.import_scene.gltf(filepath=str(args.glb))

    try:
        scene.view_settings.view_transform = 'AgX'
        scene.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        scene.view_settings.view_transform = 'Filmic'
    scene.view_settings.gamma = 1.0

    scene.render.resolution_x = args.width
    scene.render.resolution_y = args.height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.cycles.samples = args.samples

    cam_data = bpy.data.cameras.new('VL_Cam')
    cam_obj = bpy.data.objects.new('VL_Cam', cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    orig_rough = {}
    water_objs = upgrade_scene_materials(orig_rough)
    print(f'[CYCLES] Tagged {len(water_objs)} water surfaces for physical Cycles water shaders.')
    lights = add_scene_accent_lights(scene)

    only_filters = [s.strip().lower() for s in args.only.split(',') if s.strip()]
    for shot in SHOTS:
        if only_filters and not any(f in shot['name'].lower() for f in only_filters):
            continue
        p = presets[shot['preset']]
        dark = shot['grade'] in ('sunset', 'dusk', 'night', 'aurora')
        shot = dict(shot)
        shot['_resolved_solar'] = resolve_solar_vec(scene_data, shot, match_solar=not args.no_match_solar)
        setup_world(scene, shot)
        # Calibrated AgX exposure keeping highlight clip < 2% across bright sky & overcast rain shots
        exp_map = {'day': -1.30, 'golden': -0.78, 'overcast': -0.58, 'sunset': -0.22, 'dusk': 0.12, 'aurora': -0.10}
        scene.view_settings.exposure = exp_map.get(shot['grade'], shot['exposure'])

        lake_mat = make_physical_water_material(f"Lake_{shot['name']}", kind='lake', rain=shot['rain'])
        aare_mat = make_physical_water_material(f"Aare_{shot['name']}", kind='aare', rain=shot['rain'])
        pond_mat = make_physical_water_material(f"Pond_{shot['name']}", kind='pond', rain=shot['rain'])
        film_mat = make_physical_water_material(f"Film_{shot['name']}", kind='clear_film', rain=shot['rain'])
        tajp_mat = make_physical_water_material(f"TajP_{shot['name']}", kind='taj_pool', rain=shot['rain'])
        hoh_mat = make_physical_water_material(f"Hoh_{shot['name']}", kind='hohematte', rain=shot['rain'])
        sc_mat = make_physical_water_material(f"Scala_{shot['name']}", kind='scala_cyan', rain=shot['rain'])
        for wo in water_objs:
            nm = wo.name.lower()
            if 'aare' in nm:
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
                ld.energy = 2400.0 if shot['grade'] == 'aurora' else (1800.0 if dark else (650.0 if shot['grade'] == 'golden' else 0.0))
            elif role == 'wisteria':
                ld.energy = 420.0 if dark else (260.0 if shot['rain'] else 60.0)
            elif role == 'scala_step':
                ld.energy = 115.0 if shot['grade'] == 'dusk' else (130.0 if dark else 0.0)
            elif role == 'scala_cyan':
                ld.energy = 950.0 if shot['grade'] == 'dusk' else (1100.0 if dark else 0.0)
            else:
                ld.energy = 280.0 if dark else (65.0 if shot['grade'] == 'golden' else 18.0)

        set_camera_from_plan(cam_obj, p['eye'], p['target'], p.get('fov', 48))
        out_png = args.out / f"{shot['name']}.png"
        scene.render.filepath = str(out_png)
        print(f"[CYCLES] Rendering {out_png.name} ({args.width}x{args.height}, {args.samples} spp, {shot['grade']}{'+rain' if shot['rain'] else ''}) ...")
        bpy.ops.render.render(write_still=True)
        print(f"[CYCLES] Saved {out_png}")


if __name__ == '__main__':
    main()
