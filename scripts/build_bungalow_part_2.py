"""Reproducible Bungalow Part 2 sample project builder.

Builds the ivory facade and veranda, followed by the Tirumala 12 inspired
interiors. The sample project and furniture plan stay fixed during furnishing.

Usage:
    .venv/bin/python scripts/build_bungalow_part_2.py
    .venv/bin/python scripts/build_bungalow_part_2.py --check
"""
from __future__ import annotations

import copy
import hashlib
import io
import json
import math
import shutil
import sys
import tempfile
from pathlib import Path

import numpy as np
import trimesh
from shapely.geometry import LineString, Point, Polygon, box

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from floorforge import BANNER, __version__
from floorforge.drawings import dxf_export, make_sheets, pdf_sheets, svg_sheet
from floorforge.exterior import apply_exterior_preferences, exterior_review
from floorforge.ifc_export import export_ifc
from floorforge.intent import fuse
from floorforge.layout import generate_layout
from floorforge.model import canonical, sha
from floorforge.pipeline import deterministic_zip, kernel_hash, preview_html, runtime_versions
from floorforge.review import reports, validate
from floorforge.scene import glb_bytes, make_scene
from floorforge.scene_kit import SPECIES_HEIGHT, extrude, rounded_box
from floorforge.spaces import NON_WALKABLE, OUTDOOR
from scripts.build_bungalow import project as original_bungalow_project
from scripts.bungalow_part_2_garden import apply_nostalgic_garden_polish
from scripts.bungalow_part_2_bathrooms import upgrade_luxury_bathrooms
from scripts.bungalow_part_2_panoramic import build_panoramic_window_bundle
from scripts.bungalow_part_2_interiors import SCHEMES, finish_floors, interior_views
from scripts.bungalow_part_2_windows import fit_front_windows
from scripts.bungalow_part_2_stairs import gold_stairs
from scripts.bungalow_part_2_themes import finish_rooms
from scripts.bungalow_part_2_upgrades import (
    upgrade_all_windows_and_shades,
    upgrade_bedrooms,
    upgrade_terrace_pergola,
)

SLUG = 'bungalow-part-2'
TITLE = 'Bungalow Part 2'
STYLE_LABEL = 'Modern-Traditional Ivory Bungalow'
DESCRIPTION = (
    'An ivory bungalow with a shaded teak swing veranda, sculpted limestone windows and a rooftop pavilion. '
    'Four bedrooms draw on Tirumala 12 with arched cane wardrobes, curved teak beds, linen and brass. '
    'Three interior palettes pair patterned dhurries and teak with honey-coloured Jaisalmer stairs. The dining hall and kitchen retain their original finishes.'
)
FLOOR_LABELS = ('Ground', 'First', 'Roof')

# Veranda extension geometry (plan metres; house front wall sits at y=0, west edge at x=0).
VERANDA_X0 = 0.0
VERANDA_X1_INNER = 5.03
VERANDA_X1_FRONT = 5.26
VERANDA_Y0 = -1.40
VERANDA_Y1 = 4.43
VERANDA_NW_X1 = 2.63
VERANDA_NW_Y1 = 6.93
CANOPY_OVERHANG_Y = -1.62
STEP_X0, STEP_X1 = 1.68, 3.58
STEP_Y0, STEP_Y1 = -2.30, VERANDA_Y0


def _poly_mm(geom) -> list[list[int]]:
    return [[round(x), round(y)] for x, y in list(geom.exterior.coords)[:-1]]


def _largest_polygon(geom):
    if geom.is_empty:
        return None
    if geom.geom_type == 'Polygon':
        return geom
    polys = [g for g in getattr(geom, 'geoms', []) if g.geom_type == 'Polygon' and g.area > 1e4]
    return max(polys, key=lambda g: g.area) if polys else None


def _all_polygons(geom):
    if geom.is_empty:
        return []
    if geom.geom_type == 'Polygon':
        return [geom] if geom.area > 1e4 else []
    return [g for g in getattr(geom, 'geoms', []) if g.geom_type == 'Polygon' and g.area > 1e4]


def project() -> dict:
    """Duplicate The Bungalow project and apply ONLY the open front-entry L-veranda conversion
    (removing the enclosed lobby grilles and the guest toilet adjacent to the veranda)."""
    p = copy.deepcopy(original_bungalow_project())
    p['brief']['title'] = TITLE

    f0 = p['customPlan']['floors'][0]
    # Remove the guest bathroom (g-powder) adjacent to the front-entry veranda.
    f0['rooms'] = [r for r in f0['rooms'] if r['id'] != 'g-powder']
    for r in f0['rooms']:
        if r['id'] == 'g-verandah':
            r['kind'] = 'veranda'
            r['name'] = 'Front entry verandah'
            # Open outdoor L-shaped veranda absorbs the former g-powder alcove cleanly within the same footprint.
            r['polygon'] = [[0, 0], [5030, 0], [5030, 4430], [2630, 4430], [2630, 6930], [0, 6930]]
            r.pop('wallPaint', None)
            r['floorFinish'] = 'ivory-vitrified'
            r['clearAccess'] = True

    # Remove the 6 old enclosed lobby grille openings and the 2 openings belonging to removed g-powder.
    removed_openings = {
        'g-entry',
        'g-verandah-front-west',
        'g-verandah-front-east',
        'g-verandah-carport',
        'g-verandah-side-south',
        'g-verandah-side-north',
        'g-powder-door',
        'g-powder-vent',
    }
    f0['openings'] = [o for o in f0['openings'] if o['id'] not in removed_openings]

    # The existing grand drawing-hall main door (same wall, offset, width, height) is now the main entry.
    for o in f0['openings']:
        if o['id'] == 'g-drawing-main':
            o['kind'] = 'entry'
            o.pop('timberScreen', None)

    return p


def preserve_landscape_exterior(building: dict) -> dict:
    """Keep the exact original Bungalow plot boundary, gates, driveway, car, and landscape layout,
    removing ONLY the carport shade above the car and adjusting the front-entry step apron for the veranda."""
    orig_b = apply_exterior_preferences(generate_layout(fuse(original_bungalow_project())))
    ext = copy.deepcopy(orig_b['exterior'])
    # Remove the corrugated carport shade assembly above the parked car (car & hex-paver driveway stay!).
    ext['assemblies'] = [
        a for a in ext.get('assemblies', [])
        if a.get('id') != 'heritage-carport' and a.get('geometry', {}).get('kind') != 'sheet_carport'
    ]
    plinth = building['brief']['plinth_mm']  # 600 mm

    veranda_ext_mm = box(0, round(VERANDA_Y0 * 1000), round(VERANDA_X1_FRONT * 1000), 0)
    steps_box_mm = box(round(STEP_X0 * 1000), round(STEP_Y0 * 1000), round(STEP_X1 * 1000), round(STEP_Y1 * 1000))
    curb_box_mm = box(round((STEP_X0 - 0.34) * 1000), round(STEP_Y0 * 1000), round((STEP_X1 + 0.34) * 1000), round(STEP_Y1 * 1000))
    exclusion_mm = veranda_ext_mm.buffer(20, join_style=2).union(curb_box_mm.buffer(20, join_style=2))

    # Build clean welcoming veranda front steps (3 external treads descending from veranda deck y=-1400 to y=-2300).
    tread_mm = 300
    riser_mm = plinth / 4.0  # 150 mm per riser; top riser meets veranda deck z=0
    treads = []
    for j in range(3):
        # j=0 lowest tread (y=-2300..-2000, top=-450), j=1 (-2000..-1700, top=-300), j=2 (-1700..-1400, top=-150)
        y_lo = round(STEP_Y0 * 1000) + j * tread_mm
        y_hi = round(STEP_Y1 * 1000)
        treads.append({
            'polygon': [[round(STEP_X0 * 1000), y_lo], [round(STEP_X1 * 1000), y_lo],
                        [round(STEP_X1 * 1000), y_hi], [round(STEP_X0 * 1000), y_hi]],
            'top_mm': round(-plinth + (j + 1) * riser_mm, 1),
        })
    new_entry_steps = {
        'id': 'g-entry-steps',
        'kind': 'entry_steps',
        'opening_id': 'g-verandah-front',
        'main': True,
        'polygon': _poly_mm(steps_box_mm),
        'treads': treads,
        'cheeks': [],
        'bottom_mm': -plinth,
        'normal': [0.0, -1.0],
    }

    updated_features = []
    # Aligned, notch-free rich terracotta-red hex driveway, entry path, and front walkway (zero yellow bands,
    # zero white curb strips!). Center/west red driveway stops cleanly at the start of the verandah (y = -1420),
    # opening into a natural flowing 3D grass meadow between the red path and the Villa Tirumala lotus court!
    aligned_drive_poly = Polygon([
        (-5450, -13486), (-1200, -13486), (-1200, -2550),
        (-20, -2550), (-20, -1420), (-5450, -1420),
    ])
    aligned_entry_poly = box(1600, -13486, 3660, -2300)
    aligned_front_walk_poly = box(-20, -2550, 22330, -650).difference(exclusion_mm)

    for feat in ext['landscape']['features']:
        fid = feat['id']
        if fid == 'g-entry-steps':
            updated_features.append(new_entry_steps)
            continue
        # Remove west verandah golden side stairs, yellow hex border bands, and old metal plant stands.
        if fid in (
            'g-verandah-carport-steps',
            'site-drive-band',
            'site-front-walk-band',
            'plant-stand-0',
            'plant-stand-1',
        ):
            continue
        if fid == 'site-drive':
            item = copy.deepcopy(feat)
            item['polygon'] = _poly_mm(aligned_drive_poly)
            updated_features.append(item)
            continue
        if fid == 'site-entry-path':
            item = copy.deepcopy(feat)
            item['polygon'] = _poly_mm(aligned_entry_poly)
            updated_features.append(item)
            continue
        if fid == 'site-front-walk':
            parts = sorted(_all_polygons(aligned_front_walk_poly), key=lambda g: -g.area)
            for idx, part in enumerate(parts):
                if part.area < 150_000:
                    continue
                item = copy.deepcopy(feat)
                item['id'] = fid if idx == 0 else f'{fid}-part-{idx}'
                item['polygon'] = _poly_mm(part)
                updated_features.append(item)
            continue
        if fid == 'site-facade-bed':
            poly = Polygon(feat['polygon'])
            clipped = poly.difference(exclusion_mm)
            parts = sorted(_all_polygons(clipped), key=lambda g: -g.area)
            for idx, part in enumerate(parts):
                # Drop tiny orphaned brick remnant west of the front verandah (x_max <= 500 mm).
                if part.area < 500_000 or part.bounds[2] <= 500:
                    continue
                item = copy.deepcopy(feat)
                item['id'] = fid if idx == 0 else f'{fid}-part-{idx}'
                item['polygon'] = _poly_mm(part)
                updated_features.append(item)
            continue
        if fid == 'west-lawn':
            # Trim west lawn cleanly north of the Villa Tirumala lotus-marble court (y >= 7180)
            # and carve crisp recesses around the 3 north stepping stones so zero grass pokes through!
            item = copy.deepcopy(feat)
            step_cut = (
                box(-2700, 7300, -1600, 7800)
                .union(box(-2700, 7950, -1600, 8450))
                .union(box(-2700, 8600, -1600, 9100))
            )
            clipped_lawn = Polygon(feat['polygon']).intersection(box(-10000, 7180, 10000, 30000)).difference(step_cut)
            parts = sorted(_all_polygons(clipped_lawn), key=lambda g: -g.area)
            if parts:
                item['polygon'] = _poly_mm(parts[0])
            updated_features.append(item)
            # Natural flowing 3D grass meadow right between the red hex end (start of verandah y=-1420)
            # and the Villa Tirumala lotus inlay verandah tile court (y=3900); stepping-stone holes are
            # added to scene['lawns'] in bungalow_part_2_garden.py so zero blades poke through stone!
            meadow = copy.deepcopy(feat)
            meadow['id'] = 'west-veranda-lawn'
            meadow['polygon'] = _poly_mm(box(-5880, -1380, -80, 3860))
            updated_features.append(meadow)
            continue
        if fid == 'rear-lawn':
            # Carve crisp stone-landing & Tulsi-court footprints out of rear-lawn so zero 3D grass pokes through stone!
            item = copy.deepcopy(feat)
            rear_pave_cut = (
                box(1220, 18300, 4040, 21000)
                .union(box(7080, 18300, 10840, 21060))
                .union(box(7920, 20760, 10000, 22620))
                .union(box(13320, 19800, 15660, 22460))
            )
            clipped_rear = Polygon(feat['polygon']).difference(rear_pave_cut)
            parts = sorted(_all_polygons(clipped_rear), key=lambda g: -g.area)
            for idx, part in enumerate(parts):
                if part.area < 200_000:
                    continue
                sub = copy.deepcopy(item)
                sub['id'] = fid if idx == 0 else f'{fid}-part-{idx}'
                sub['polygon'] = _poly_mm(part)
                updated_features.append(sub)
            continue
        if fid == 'west-hose':
            item = copy.deepcopy(feat)
            item['position_mm'] = [-550, 7550]
            updated_features.append(item)
            continue
        if fid == 'rear-areca-0':
            item = copy.deepcopy(feat)
            item['position_mm'] = [6150, 19650]
            updated_features.append(item)
            continue
        if fid == 'rear-areca-1':
            item = copy.deepcopy(feat)
            item['position_mm'] = [11750, 19650]
            updated_features.append(item)
            continue
        updated_features.append(feat)

    ext['landscape']['features'] = updated_features
    ext['landscape']['arrival_sequence'] = [
        'road_edge', 'gate', 'entrance_path', 'veranda_steps', 'front_entry_veranda', 'main_door'
    ]
    ext['landscape']['design_notes'] = (
        'Original Bungalow landscape layout preserved (hexagonal paver drive and paths, clipped hedged lawn, '
        'rose and lily beds, rose-covered mesh fence, Ashoka, neem, mango and Araucaria trees, kitchen garden '
        'and compound wall), refreshed with a warm off-white palette and expanded open front-entry veranda.'
    )

    out = copy.deepcopy(building)
    out['exterior'] = ext
    return out


class SceneAdder:
    """Helper to append clean trimesh assets, nodes, lights, plants, colliders, and editables
    into a FloorForge scene dict without touching floorforge application modules."""

    def __init__(self, scene: dict, prefix: str = 'bp2-obj'):
        self.scene = scene
        self.assets = scene['assets']
        self.nodes = scene['nodes']
        self.lights = scene['lights']
        self.colliders = scene['colliders']
        self.furniture = scene['furniture']
        self.editables = scene['editables']
        self.vegetation = scene['vegetation']
        self._prefix = prefix
        self._existing_ids = {n['id'] for n in self.nodes}
        self._counter = 0
        self.cube = self.asset(trimesh.creation.box(), 'unit-box')
        self.sphere = self.asset(trimesh.creation.uv_sphere(radius=1, count=[12, 16]), 'unit-sphere', True)
        self.cyl = self.asset(trimesh.creation.cylinder(radius=1, height=1, sections=20), 'unit-cylinder', True)

    def _next_id(self, prefix: str | None = None) -> str:
        p = prefix or self._prefix
        while True:
            self._counter += 1
            cand = f'{p}-{self._counter:05d}'
            if cand not in self._existing_ids:
                self._existing_ids.add(cand)
                return cand

    def asset(self, mesh, key: str | None = None, smooth: bool = False) -> str:
        key = key or sha({'v': np.round(mesh.vertices, 5).tolist(), 'f': mesh.faces.tolist()})[:20]
        if key not in self.assets:
            self.assets[key] = {
                'vertices': np.round(mesh.vertices, 6).tolist(),
                'faces': mesh.faces.tolist(),
                'normals': np.round(mesh.vertex_normals, 6).tolist() if smooth else None,
                'closed': bool(mesh.is_watertight),
            }
        return key

    def node(self, key: str, mat: str, pos=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0),
             floor: int = 0, role: str = 'detail', name: str | None = None, owner: str | None = None) -> str:
        ident = name or self._next_id()
        self._existing_ids.add(ident)
        self.nodes.append({
            'id': ident,
            'asset': key,
            'material': mat,
            'position': [float(x) for x in pos],
            'scale': [float(x) for x in scale],
            'rotation': [float(x) for x in rot],
            'floor': floor,
            'role': role,
            'owner': owner or ident,
        })
        return ident

    def rect(self, bounds, mat: str, floor: int = 0, role: str = 'detail',
             name: str | None = None, owner: str | None = None):
        a = np.array(bounds[:3], dtype=float)
        z = np.array(bounds[3:], dtype=float)
        size = z - a
        if min(size) <= 1e-6:
            return None
        return self.node(self.cube, mat, (a + z) / 2, size, floor=floor, role=role, name=name, owner=owner)

    def rb(self, center, size, mat: str, floor: int = 0, role: str = 'furniture',
           r: float = 0.03, rot: float = 0.0, tilt: float = 0.0, owner: str | None = None):
        key = self.asset(rounded_box(size, min(r, min(size) * 0.35)), smooth=True)
        return self.node(key, mat, center, rot=(tilt, 0.0, rot), floor=floor, role=role, owner=owner)

    def cylinder(self, center, radius: float, height: float, mat: str, floor: int = 0,
                 role: str = 'detail', rot=(0, 0, 0), owner: str | None = None):
        return self.node(self.cyl, mat, center, (radius, radius, height), rot, floor, role, owner=owner)

    def ball(self, center, size, mat: str, floor: int = 0, role: str = 'detail',
             rot=(0, 0, 0), owner: str | None = None):
        return self.node(self.sphere, mat, center, size, rot, floor, role, owner=owner)

    def beam(self, p, q, r: float, mat: str, floor: int = 0, role: str = 'detail', owner: str | None = None):
        p = np.array(p, dtype=float)
        q = np.array(q, dtype=float)
        d = q - p
        length = float(np.linalg.norm(d))
        if length < 1e-4:
            return None
        theta = math.acos(np.clip(d[2] / length, -1.0, 1.0))
        phi = math.atan2(d[1], d[0])
        return self.node(self.cyl, mat, (p + q) / 2, (r, r, length), (0.0, theta, phi), floor, role, owner=owner)

    def poly_mesh(self, poly, z0: float, z1: float, mat: str, floor: int = 0,
                  role: str = 'detail', name: str | None = None, owner: str | None = None):
        if poly is None or poly.is_empty or poly.area < 1e-6:
            return None
        return self.node(self.asset(extrude(poly, z0, z1)), mat, floor=floor, role=role, name=name, owner=owner)

    def lathe(self, center, profile, mat: str, floor: int = 0, role: str = 'detail',
              sections: int = 28, owner: str | None = None):
        mesh = trimesh.creation.revolve(np.array(profile, float), sections=sections)
        return self.node(self.asset(mesh, smooth=True), mat, center, floor=floor, role=role, owner=owner)

    def light(self, pos, power: float, color: str = '#ffe2b3', kind: str = 'downlight'):
        self.lights.append({
            'position': [float(x) for x in pos],
            'color': color,
            'power_w': power,
            'fixture_visible': True,
            'kind': kind,
        })

    def obstacle(self, poly: Polygon, floor: int, ident: str):
        self.colliders.append({
            'id': ident,
            'floor': floor,
            'polygon': [[float(x), float(y)] for x, y in list(poly.exterior.coords)[:-1]],
            'kind': 'furniture',
        })

    def plant(self, x: float, y: float, z: float, species: str, scale: float = 0.6,
              floor: int = 0, options: dict | None = None):
        idx = len(self.vegetation)
        seed = int(sha({'bp2-plant': idx, 'x': round(x, 3), 'y': round(y, 3), 'species': species})[:8], 16)
        rot = (seed % 6283) / 1000.0
        item = {
            'id': f'bp2-plant-{idx:03d}',
            'species': species,
            'position': [round(x, 4), round(y, 4), round(z, 4)],
            'scale': round(scale, 4),
            'rotation': round(rot, 4),
            'seed': seed,
            'floor': floor,
        }
        if options:
            item['options'] = options
        self.vegetation.append(item)
        nominal = SPECIES_HEIGHT.get(species, 1.0)
        h = nominal * scale
        r = max(0.12, h * 0.22)
        self.node(self.sphere, 'leaf', (x, y, z + h * 0.5), (r, r, h * 0.45), floor=floor, role='plant-proxy')
        return item

    def register_furnishing(self, kind: str, room: dict, foot: Polygon, node_start: int, light_start: int):
        fid = f"{room['id']}/{kind}"
        self.furniture.append({
            'id': fid,
            'kind': kind,
            'floor': room['floor'],
            'room_id': room['id'],
            'footprint': [[float(x), float(y)] for x, y in list(foot.exterior.coords)[:-1]],
        })
        self.obstacle(foot, room['floor'], fid)
        new_nodes = [n for n in self.nodes[node_start:] if n['role'] != 'wall-panel']
        self.editables.append({
            'id': fid,
            'label': kind.replace('-', ' ').title(),
            'roomId': room['id'],
            'floor': room['floor'],
            'footprint': [[float(x), float(y)] for x, y in list(foot.exterior.coords)[:-1]],
            'pivot': [float(foot.centroid.x), float(foot.centroid.y)],
            'nodeIds': [n['id'] for n in new_nodes],
            'lightIndices': list(range(light_start, len(self.lights))),
            'anchorHash': sha({'room': room['clear'], 'nodes': new_nodes}),
            'placement': {'dx': 0, 'dy': 0, 'angle': 0},
        })


class LocalFrame:
    """2D rotated frame (u along local X, v along local Y, z up) for clean furniture composition."""

    def __init__(self, adder: SceneAdder, origin, rot: float, z: float = 0.0, floor: int = 0, owner: str | None = None):
        self.a = adder
        self.ox, self.oy = float(origin[0]), float(origin[1])
        self.rot = float(rot)
        self.c, self.s = math.cos(rot), math.sin(rot)
        self.z = float(z)
        self.floor = floor
        self.owner = owner

    def at(self, u: float, v: float) -> tuple[float, float]:
        return (self.ox + u * self.c - v * self.s, self.oy + u * self.s + v * self.c)

    def box(self, u: float, v: float, z: float, size, mat: str, role: str = 'furniture'):
        x, y = self.at(u, v)
        return self.a.node(self.a.cube, mat, (x, y, self.z + z), size, (0.0, 0.0, self.rot), self.floor, role, owner=self.owner)

    def rbox(self, u: float, v: float, z: float, size, mat: str, r: float = 0.025,
             role: str = 'furniture', tilt: float = 0.0):
        x, y = self.at(u, v)
        return self.a.rb((x, y, self.z + z), size, mat, self.floor, role, r=r, rot=self.rot, tilt=tilt, owner=self.owner)

    def cyl(self, u: float, v: float, z: float, radius: float, height: float, mat: str, role: str = 'furniture'):
        x, y = self.at(u, v)
        return self.a.cylinder((x, y, self.z + z), radius, height, mat, self.floor, role, owner=self.owner)

    def rod(self, u0: float, v0: float, z0: float, u1: float, v1: float, z1: float,
            radius: float, mat: str, role: str = 'furniture'):
        x0, y0 = self.at(u0, v0)
        x1, y1 = self.at(u1, v1)
        return self.a.beam((x0, y0, self.z + z0), (x1, y1, self.z + z1), radius, mat, self.floor, role, owner=self.owner)

    def poly(self, u0: float, u1: float, v0: float, v1: float) -> Polygon:
        return Polygon([self.at(u0, v0), self.at(u1, v0), self.at(u1, v1), self.at(u0, v1)])


def _node_world_xy_z(node: dict, assets: dict) -> tuple[float, float, float, float]:
    """Return approximate (cx, cy, zmin, zmax) in world metres for a scene node."""
    pos = node['position']
    sc = node['scale']
    if sc == [1.0, 1.0, 1.0] and node['rotation'] == [0.0, 0.0, 0.0] and pos == [0.0, 0.0, 0.0]:
        verts = assets[node['asset']]['vertices']
        xs = [v[0] for v in verts]
        ys = [v[1] for v in verts]
        zs = [v[2] for v in verts]
        return ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, min(zs), max(zs))
    verts = assets[node['asset']]['vertices']
    zs = [pos[2] + v[2] * sc[2] for v in verts]
    return (pos[0], pos[1], min(zs), max(zs))


def _filter_lights_and_remap(scene: dict, keep_fn) -> None:
    """Filter scene['lights'] in-place while remapping editables[*]['lightIndices'] cleanly."""
    old_to_new = {}
    new_lights = []
    for idx, lt in enumerate(scene['lights']):
        if keep_fn(lt):
            old_to_new[idx] = len(new_lights)
            new_lights.append(lt)
    scene['lights'][:] = new_lights
    for ed in scene.get('editables', []):
        ed['lightIndices'] = [old_to_new[i] for i in ed.get('lightIndices', []) if i in old_to_new]


def _add_wall_sconce(adder: SceneAdder, x: float, y: float, z: float, nx: float, ny: float,
                     floor: int = 0, power: float = 9.0, owner: str = 'bp2-exterior-lighting'):
    """Minimal matte-charcoal architectural up/down wall sconce with warm amber glow."""
    ang = math.atan2(ny, nx) - math.pi / 2
    cx, cy = x + nx * 0.045, y + ny * 0.045
    adder.node(adder.cube, 'bp2-charcoal', (cx, cy, z), (0.085, 0.085, 0.26), (0.0, 0.0, ang), floor, 'fixture', owner=owner)
    # Warm glowing upper and lower lens accents.
    for dz in (-0.132, 0.132):
        adder.node(adder.cube, 'bp2-warm-light', (cx, cy, z + dz), (0.068, 0.068, 0.008), (0.0, 0.0, ang), floor, 'fixture', owner=owner)
    adder.light((x + nx * 0.22, y + ny * 0.22, z - 0.12), power, color='#ffdfa8', kind='wall')


def apply_facade_refresh(scene: dict) -> dict:
    """Design Change 1: Remove every pink/red exterior strip, band, or facade panel and replace with
    a clean, bright warm off-white / soft ivory exterior palette and restrained charcoal & wood accents."""
    mats = scene['materials']
    assets = scene['assets']

    # 1. Remove EVERY hanging vertical comb-frieze stripe mesh on all parapets & headhouse, plus red trunk rings.
    removed_ids = set()
    kept_nodes = []
    for n in scene['nodes']:
        mat = n['material']
        role = n['role']
        cx, cy, z0, z1 = _node_world_xy_z(n, assets)
        # Hanging comb stripes sit below the 11 cm coping cap and span 0.30..0.70 m vertically.
        if mat == 'hb-stripe' and role == 'coping' and (z1 - z0) > 0.20:
            removed_ids.add(n['id'])
            continue
        # Remove painted red rings around tree trunks (z height ~ 0.07 m cylinder).
        if mat == 'hb-stripe' and role == 'landscape' and n.get('owner') != 'tulsi':
            removed_ids.add(n['id'])
            continue
        kept_nodes.append(n)
    scene['nodes'][:] = kept_nodes

    # 2. Refresh exterior & interior wall material palette: zero pink/red exterior strips, bands, or panels;
    # crisp warm off-white / soft ivory exterior + modern aesthetic off-white & muted neutral interior walls.
    mats.update({
        # Main exterior stucco: crisp contemporary warm off-white / soft ivory.
        'wall': {'color': '#f4f1ea', 'roughness': 0.88, 'texture': 'plaster', 'kind': 'render', 'seed': 23},
        'ceiling': {'color': '#faf9f5', 'roughness': 0.92, 'texture': 'plaster', 'kind': 'render', 'seed': 2},
        'skirting': {'color': '#ede8de', 'roughness': 0.35, 'kind': 'metal', 'params': [0.3]},
        'roof': {'color': '#cbc6bc', 'roughness': 0.86, 'texture': 'concrete', 'kind': 'concrete', 'seed': 27},
        # Refined modern & aesthetic interior wall palette (luminous off-whites & hushed architectural tones).
        'paint-ivory': {'color': '#f7f4ed', 'roughness': 0.93, 'texture': 'plaster', 'kind': 'render', 'seed': 61},
        'paint-cream': {'color': '#f4f1ea', 'roughness': 0.93, 'texture': 'plaster', 'kind': 'render', 'seed': 61},
        'paint-sky-blue': {'color': '#e9eeec', 'roughness': 0.93, 'texture': 'plaster', 'kind': 'render', 'seed': 61},
        'paint-pista': {'color': '#f0f1ea', 'roughness': 0.93, 'texture': 'plaster', 'kind': 'render', 'seed': 61},
        'paint-peach': {'color': '#f3ede4', 'roughness': 0.93, 'texture': 'plaster', 'kind': 'render', 'seed': 61},
        'paint-powder-pink': {'color': '#f2ece6', 'roughness': 0.93, 'texture': 'plaster', 'kind': 'render', 'seed': 61},
        'paint-mint-green': {'color': '#ebefe9', 'roughness': 0.93, 'texture': 'plaster', 'kind': 'render', 'seed': 61},
        'paint-lilac': {'color': '#edeae5', 'roughness': 0.93, 'texture': 'plaster', 'kind': 'render', 'seed': 61},
        'paint-lemon': {'color': '#f6f0dc', 'roughness': 0.93, 'texture': 'plaster', 'kind': 'render', 'seed': 61},
        # Parapet, boundary, wash-yard and colony coping: calm honed warm limestone (no red!).
        'hb-stripe': {'color': '#e4dfd5', 'roughness': 0.72, 'texture': 'plaster', 'kind': 'render', 'seed': 31},
        # Compound boundary wall & gate piers: matching soft ivory & architectural limestone (no pink/red!).
        'hb-boundary': {'color': '#f0ece3', 'roughness': 0.88, 'texture': 'plaster', 'kind': 'render', 'seed': 35},
        'hb-pillar': {'color': '#eae4d9', 'roughness': 0.82, 'texture': 'plaster', 'kind': 'render', 'seed': 33},
        # House plinth & pier bases: refined muted warm stone-grey (no red oxide!).
        'hb-plinth': {'color': '#8c877f', 'roughness': 0.74, 'texture': 'stone', 'kind': 'stone', 'seed': 37},
        # Garden fence kerb: calm warm stone (no red brick paint!).
        'hb-kerb': {'color': '#cac4b8', 'roughness': 0.80, 'texture': 'plaster', 'kind': 'render', 'seed': 47},
        # Restrained modern charcoal-grey frames, grilles, sunshades, and architectural metalwork.
        'frame': {'color': '#35393e', 'roughness': 0.36, 'metallic': 0.35, 'kind': 'metal', 'params': [0.38]},
        'hb-steel-window': {'color': '#32363b', 'roughness': 0.36, 'metallic': 0.38, 'kind': 'metal', 'params': [0.38]},
        'hb-grille-dark': {'color': '#35393e', 'roughness': 0.40, 'metallic': 0.36, 'kind': 'metal', 'params': [0.40]},
        'hb-chajja': {'color': '#3f4348', 'roughness': 0.52, 'metallic': 0.38, 'kind': 'metal', 'params': [0.50]},
        'hb-post-red': {'color': '#363a3f', 'roughness': 0.38, 'metallic': 0.38, 'kind': 'metal', 'params': [0.38]},
        'hb-post-black': {'color': '#363a3f', 'roughness': 0.38, 'metallic': 0.38, 'kind': 'metal', 'params': [0.38]},
        'hb-net-frame': {'color': '#3c4045', 'roughness': 0.42, 'metallic': 0.32, 'kind': 'metal', 'params': [0.42]},
        'hb-glass': {'color': '#889faa', 'roughness': 0.06, 'alpha': 0.34, 'metallic': 0.22},
        # Quiet off-white downpipes and side desert coolers blending cleanly into ivory walls.
        'hb-pvc': {'color': '#f0ede5', 'roughness': 0.42},
        'hb-cooler': {'color': '#dcd6cb', 'roughness': 0.55, 'metallic': 0.25, 'kind': 'metal', 'params': [0.55]},
        # Upper terrace and roof terrace floors: soft warm sandstone/travertine (no loud red oxide!).
        'floor-red-oxide': {'color': '#ded7ca', 'alt': '#cec6b7', 'roughness': 0.42, 'texture': 'tile', 'kind': 'tile',
                            'tile_m': 1.2, 'params': [2, 0.004, 0.08, 0.55], 'normal': 0.30, 'clearcoat': 0.08},
        'hb-roof-tiles': {'color': '#d2ccc1', 'alt': '#c2bcb0', 'roughness': 0.72, 'texture': 'tile', 'kind': 'tile',
                          'params': [2, 0.006, 0.06, 0.25], 'tile_m': 1.2},
        # Garden pots: remove bright pink pots; keep warm off-white stone and muted terracotta-clay planters.
        'hb-pot-pink': {'color': '#e6e1d6', 'roughness': 0.55},
        'hb-pot-red': {'color': '#b79c84', 'roughness': 0.58},
        'hb-pot-yellow': {'color': '#dcd5c7', 'roughness': 0.55},
        # Warm 2700K-3000K exterior globes.
        'hb-globe': {'color': '#ffefc9', 'roughness': 0.24, 'emission': 1.0},
        # Dedicated Bungalow Part 2 contemporary veranda, royal window & terrace pavilion finishes.
        'bp2-charcoal': {'color': '#33373c', 'roughness': 0.36, 'metallic': 0.38, 'kind': 'metal', 'params': [0.38]},
        'bp2-window-bronze': {'color': '#2b2e33', 'roughness': 0.32, 'metallic': 0.44, 'kind': 'metal', 'params': [0.34]},
        'bp2-window-stone': {'color': '#ece6db', 'roughness': 0.66, 'texture': 'stone', 'kind': 'stone', 'seed': 72},
        'bp2-jodhpur-trim': {'color': '#d7c3a8', 'roughness': 0.54, 'texture': 'stone', 'kind': 'stone', 'seed': 74},
        'bp2-pergola-glass': {'color': '#b8c8cc', 'roughness': 0.08, 'alpha': 0.22, 'metallic': 0.12},
        'bp2-coping-trim': {'color': '#474b50', 'roughness': 0.42, 'metallic': 0.32, 'kind': 'metal', 'params': [0.42]},
        'bp2-canopy-top': {'color': '#e0dbd1', 'roughness': 0.78, 'texture': 'concrete', 'kind': 'concrete', 'seed': 70},
        'bp2-soffit-wood': {'color': '#a87d54', 'roughness': 0.54, 'texture': 'wood', 'kind': 'wood', 'seed': 71},
        'bp2-soffit-back': {'color': '#2e2a27', 'roughness': 0.85},
        'bp2-veranda-stone': {'color': '#e7e1d5', 'alt': '#d9d1c3', 'roughness': 0.36, 'texture': 'tile', 'kind': 'tile',
                              'tile_m': 1.2, 'params': [2, 0.004, 0.06, 0.65], 'normal': 0.28, 'clearcoat': 0.12},
        'bp2-step-stone': {'color': '#cdc7bc', 'alt': '#bdb7ac', 'roughness': 0.48, 'texture': 'stone', 'kind': 'stone', 'seed': 73},
        'bp2-teak': {'color': '#885b37', 'roughness': 0.44, 'texture': 'wood', 'kind': 'wood', 'seed': 75},
        'bp2-teak-dark': {'color': '#5a3a21', 'roughness': 0.46, 'texture': 'wood', 'kind': 'wood', 'seed': 77},
        'bp2-travertine': {'color': '#eee8dc', 'alt': '#ded6c6', 'roughness': 0.30, 'texture': 'stone', 'kind': 'marble', 'clearcoat': 0.14},
        'bp2-cushion-ivory': {'color': '#f4efe5', 'roughness': 0.94, 'texture': 'fabric', 'kind': 'fabric', 'seed': 79, 'params': [130]},
        'bp2-cushion-sand': {'color': '#c4b39c', 'roughness': 0.95, 'texture': 'fabric', 'kind': 'fabric', 'seed': 81, 'params': [110]},
        'bp2-cushion-sage': {'color': '#87947e', 'roughness': 0.95, 'texture': 'fabric', 'kind': 'fabric', 'seed': 83, 'params': [110]},
        'bp2-rug': {'color': '#d9ceb9', 'alt': '#c6b89e', 'roughness': 0.98, 'texture': 'fabric', 'kind': 'rug', 'seed': 85},
        'bp2-planter-ivory': {'color': '#ebe5da', 'roughness': 0.62, 'texture': 'plaster', 'kind': 'render', 'seed': 87},
        'bp2-planter-charcoal': {'color': '#45494e', 'roughness': 0.56, 'texture': 'stone', 'kind': 'stone', 'seed': 89},
        'bp2-brass': {'color': '#bfa062', 'roughness': 0.26, 'metallic': 0.85, 'kind': 'brushed', 'params': [0.26]},
        'bp2-warm-light': {'color': '#ffe7b8', 'roughness': 0.25, 'emission': 1.1, 'lumen_scale': 8},
        'bp2-ceramic': {'color': '#f1ede4', 'roughness': 0.28, 'clearcoat': 0.2},
    })

    # 3. Add restrained modern warm up/down architectural wall sconces centered cleanly on main front facade piers.
    adder = SceneAdder(scene)
    for sx in (7.83, 10.08, 12.78, 16.19):
        _add_wall_sconce(adder, sx, 0.0, 2.05, 0.0, -1.0, floor=0, power=8.0, owner='bp2-facade-sconces')

    return {'removed_stripe_nodes': len(removed_ids)}


def _build_lounge_chair(adder: SceneAdder, origin, rot: float, floor: int = 0,
                        owner: str = 'g-verandah/lounge-chairs', z_offset: float = 0.012):
    """Contemporary comfortable slatted-teak lounge armchair with plush warm-ivory linen cushions."""
    F = LocalFrame(adder, origin, rot, z=z_offset, floor=floor, owner=owner)
    # Teak legs & side frames (chair faces +v in local frame).
    for su in (-1, 1):
        u = su * 0.32
        F.box(u, -0.30, 0.36, (0.048, 0.052, 0.72), 'bp2-teak')   # rear leg + post
        F.box(u, 0.30, 0.28, (0.048, 0.052, 0.56), 'bp2-teak')    # front leg
        F.rbox(u, 0.00, 0.585, (0.075, 0.68, 0.032), 'bp2-teak', r=0.012)  # sculpted armrest
        F.box(u, 0.00, 0.22, (0.04, 0.58, 0.045), 'bp2-teak')     # lower side rail
        for v in (-0.18, -0.06, 0.06, 0.18):
            F.box(u, v, 0.40, (0.022, 0.028, 0.32), 'bp2-teak')   # vertical arm slats
    # Seat platform & slatted backrest frame.
    F.box(0.0, 0.00, 0.28, (0.62, 0.60, 0.045), 'bp2-teak')
    F.rbox(0.0, -0.31, 0.73, (0.68, 0.045, 0.055), 'bp2-teak', r=0.012)
    for u in (-0.22, -0.11, 0.0, 0.11, 0.22):
        F.box(u, -0.30, 0.51, (0.036, 0.022, 0.40), 'bp2-teak')
    # Plush tailored warm-ivory outdoor linen cushions + soft lumbar pillow.
    F.rbox(0.0, 0.02, 0.38, (0.58, 0.58, 0.15), 'bp2-cushion-ivory', r=0.045)
    F.rbox(0.0, -0.20, 0.62, (0.56, 0.15, 0.40), 'bp2-cushion-ivory', r=0.05, tilt=0.18)
    F.rbox(0.0, -0.10, 0.55, (0.38, 0.11, 0.22), 'bp2-cushion-sand', r=0.045, tilt=0.20)
    return F.poly(-0.37, 0.37, -0.36, 0.36)


def _build_coffee_table(adder: SceneAdder, center, floor: int = 0, owner: str = 'g-verandah/coffee-table'):
    """Small round honed-travertine and slatted-teak veranda coffee table with minimal ceramic accents."""
    cx, cy = center
    z = 0.012
    r_top = 0.33
    h_top = 0.44
    # Honed travertine circular top with bevelled teak apron underneath.
    adder.cylinder((cx, cy, z + h_top), r_top, 0.032, 'bp2-travertine', floor, 'furniture', owner=owner)
    adder.cylinder((cx, cy, z + h_top - 0.026), r_top * 0.90, 0.022, 'bp2-teak', floor, 'furniture', owner=owner)
    # Sculpted 4-leg crossed teak base + lower shelf ring.
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        lx, ly = cx + math.cos(a) * 0.22, cy + math.sin(a) * 0.22
        adder.beam((lx, ly, z), (cx + math.cos(a) * 0.19, cy + math.sin(a) * 0.19, z + h_top - 0.025), 0.022, 'bp2-teak', floor, 'furniture', owner=owner)
    adder.cylinder((cx, cy, z + 0.14), 0.21, 0.018, 'bp2-teak', floor, 'furniture', owner=owner)
    # Minimal tabletop composition: matte teak tray, fluted ceramic vase, two ceramic cups.
    adder.cylinder((cx - 0.04, cy + 0.02, z + h_top + 0.022), 0.14, 0.012, 'bp2-teak-dark', floor, 'detail', owner=owner)
    adder.lathe((cx - 0.06, cy + 0.04, z + h_top + 0.028),
                [[0, 0], [0.032, 0], [0.052, 0.06], [0.048, 0.12], [0.026, 0.16], [0.030, 0.18], [0.001, 0.18]],
                'bp2-ceramic', floor, 'detail', owner=owner)
    for dx, dy in ((0.06, -0.04), (0.01, -0.09)):
        adder.lathe((cx + dx, cy + dy, z + h_top + 0.028),
                    [[0, 0], [0.024, 0], [0.030, 0.06], [0.026, 0.06], [0.001, 0.01]],
                    'bp2-ceramic', floor, 'detail', owner=owner)
    return Point(cx, cy).buffer(r_top + 0.03, 16)


def _build_jhoola(adder: SceneAdder, center, ceiling_z: float, floor: int = 0, owner: str = 'g-verandah/jhoola'):
    """Aesthetic hanging slatted-teak jhoola / veranda swing suspended on brushed-brass rods, facing south (-Y)."""
    # Local frame rotated by pi so +v faces south (-Y) toward the front garden!
    F = LocalFrame(adder, center, math.pi, z=0.0, floor=floor, owner=owner)
    length = 1.38
    depth = 0.60
    seat_z = 0.48

    # Sculpted teak swing deck & moulded side rails.
    F.rbox(0.0, 0.0, seat_z, (length, depth, 0.055), 'bp2-teak', r=0.014)
    F.box(0.0, 0.0, seat_z - 0.042, (length - 0.08, depth - 0.08, 0.035), 'bp2-teak-dark')
    # Slatted teak armrests and side panels.
    for su in (-1, 1):
        u = su * (length / 2 - 0.03)
        F.rbox(u, 0.0, seat_z + 0.22, (0.062, depth + 0.02, 0.036), 'bp2-teak', r=0.012)
        for v in (-0.24, 0.24):
            F.box(u, v, seat_z + 0.11, (0.042, 0.042, 0.21), 'bp2-teak')
        for v in (-0.12, 0.0, 0.12):
            F.box(u, v, seat_z + 0.11, (0.022, 0.028, 0.18), 'bp2-teak')
    # Ergonomic slatted teak backrest (at -v, facing +v = south).
    F.rbox(0.0, -depth / 2 + 0.04, seat_z + 0.47, (length - 0.04, 0.046, 0.055), 'bp2-teak', r=0.014)
    for su in (-1, 1):
        F.box(su * (length / 2 - 0.03), -depth / 2 + 0.04, seat_z + 0.24, (0.046, 0.046, 0.46), 'bp2-teak')
    for u in np.linspace(-length / 2 + 0.14, length / 2 - 0.14, 11):
        F.box(float(u), -depth / 2 + 0.045, seat_z + 0.25, (0.036, 0.020, 0.40), 'bp2-teak')

    # Four brushed-brass suspension rods from the wood-slat veranda soffit with turned ceiling mounts & collars.
    for su in (-1, 1):
        for sv in (-1, 1):
            ru = su * (length / 2 - 0.045)
            rv = sv * (depth / 2 - 0.055)
            F.rod(ru, rv, seat_z + 0.02, ru, rv, ceiling_z - 0.01, 0.0085, 'bp2-brass', role='furniture')
            F.cyl(ru, rv, ceiling_z - 0.02, 0.038, 0.032, 'bp2-brass', role='fixture')
            # Decorative turned mid/lower brass sleeve collar.
            F.cyl(ru, rv, seat_z + 0.28, 0.018, 0.055, 'bp2-brass', role='detail')
            F.cyl(ru, rv, seat_z + 0.85, 0.016, 0.045, 'bp2-brass', role='detail')

    # Tailored warm-ivory seat mattress cushion + plush bolster & sand/sage throw pillows.
    F.rbox(0.0, 0.02, seat_z + 0.068, (length - 0.14, depth - 0.10, 0.085), 'bp2-cushion-ivory', r=0.032)
    F.rbox(-0.38, -depth / 2 + 0.14, seat_z + 0.28, (0.40, 0.13, 0.36), 'bp2-cushion-sand', r=0.05, tilt=0.22)
    F.rbox(0.38, -depth / 2 + 0.14, seat_z + 0.28, (0.40, 0.13, 0.36), 'bp2-cushion-sage', r=0.05, tilt=0.22)
    F.rbox(0.0, -depth / 2 + 0.13, seat_z + 0.26, (0.34, 0.11, 0.30), 'bp2-cushion-ivory', r=0.045, tilt=0.20)

    return F.poly(-length / 2 - 0.06, length / 2 + 0.06, -depth / 2 - 0.10, depth / 2 + 0.10)


def _build_planter(adder: SceneAdder, x: float, y: float, z: float, radius: float, height: float,
                   mat: str, species: str, scale: float, floor: int = 0, options: dict | None = None,
                   owner: str = 'g-verandah/planters'):
    """Sculpted contemporary ribbed matte-stone planter with soil bed and botanical plant."""
    r = radius
    h = height
    profile = np.array([
        [0.0, 0.0], [r * 0.72, 0.0], [r * 0.76, h * 0.08], [r * 0.96, h * 0.45],
        [r * 1.00, h * 0.88], [r * 1.02, h], [r * 0.90, h], [r * 0.88, h * 0.88],
        [r * 0.68, h * 0.10], [0.001, h * 0.10],
    ])
    adder.lathe((x, y, z), profile, mat, floor=floor, role='planter', sections=28, owner=owner)
    # Subtle architectural rim collar.
    adder.cylinder((x, y, z + h - 0.025), r * 1.025, 0.022, mat, floor, 'planter', owner=owner)
    adder.cylinder((x, y, z + h * 0.88), r * 0.88, 0.015, 'soil', floor, 'landscape', owner=owner)
    adder.plant(x, y, z + h * 0.88, species, scale=scale, floor=floor, options=options)
    return Point(x, y).buffer(r + 0.04, 12)


def _build_entry_console(adder: SceneAdder, cx: float, y_wall: float, floor: int = 0,
                         owner: str = 'g-verandah/console'):
    """Minimalist slatted-teak & travertine welcome console against the north veranda wall."""
    w, d, h = 1.32, 0.36, 0.78
    cy = y_wall - d / 2 - 0.03
    z = 0.012
    adder.rb((cx, cy, z + h - 0.018), (w, d, 0.036), 'bp2-travertine', floor, 'furniture', r=0.010, owner=owner)
    adder.rect((cx - w / 2 + 0.04, cy - d / 2 + 0.04, z + 0.20, cx + w / 2 - 0.04, cy + d / 2 - 0.04, z + 0.228),
               'bp2-teak', floor, 'furniture', owner=owner)
    for sx in (-1, 1):
        for sy in (-1, 1):
            lx = cx + sx * (w / 2 - 0.05)
            ly = cy + sy * (d / 2 - 0.045)
            adder.rect((lx - 0.02, ly - 0.02, z, lx + 0.02, ly + 0.02, z + h - 0.036),
                       'bp2-teak', floor, 'furniture', owner=owner)
    # Sculptural matte ceramic bowl & brass accent on top.
    adder.lathe((cx - 0.16, cy, z + h),
                [[0, 0], [0.06, 0], [0.13, 0.045], [0.15, 0.085], [0.135, 0.085], [0.001, 0.02]],
                'bp2-ceramic', floor, 'detail', owner=owner)
    adder.lathe((cx + 0.28, cy + 0.02, z + h),
                [[0, 0], [0.04, 0], [0.055, 0.10], [0.032, 0.20], [0.036, 0.24], [0.001, 0.24]],
                'bp2-brass', floor, 'detail', owner=owner)
    return box(cx - w / 2 - 0.02, cy - d / 2 - 0.02, cx + w / 2 + 0.02, y_wall)


def _build_main_entrance_door(adder: SceneAdder, scene: dict):
    """Replace auto-generated single-slab g-drawing-main with bespoke contemporary paired
    vertical-fluted teak double entrance doors in a matte charcoal-grey portal frame."""
    # g-drawing-main sits on east wall of g-verandah: wall center x = 5.145, wall faces x = 5.03 (veranda) & 5.26 (drawing).
    # Opening span: y = 1.33 .. 3.33 (width 2.00 m), z = 0.00 .. 2.70 (height 2.70 m).
    owner = 'g-drawing-main'
    wx0, wx1 = 5.03, 5.26
    wxc = 5.145
    y0, y1 = 1.33, 3.33
    zh = 2.70
    f = 0

    # Crisp matte charcoal-grey portal reveal proud of the veranda face by 55 mm.
    portal_x0, portal_x1 = wx0 - 0.055, wx1 + 0.02
    adder.rect((portal_x0, y0 - 0.07, 0.0, portal_x1, y0 + 0.055, zh + 0.07), 'bp2-charcoal', f, 'door-portal', owner=owner)
    adder.rect((portal_x0, y1 - 0.055, 0.0, portal_x1, y1 + 0.07, zh + 0.07), 'bp2-charcoal', f, 'door-portal', owner=owner)
    adder.rect((portal_x0, y0 - 0.07, zh - 0.055, portal_x1, y1 + 0.07, zh + 0.07), 'bp2-charcoal', f, 'door-portal', owner=owner)
    # Honed dark-charcoal threshold strip.
    adder.rect((wx0 - 0.04, y0, 0.0, wx1 + 0.02, y1, 0.016), 'bp2-step-stone', f, 'sill', owner=owner)

    # Two balanced paired vertical-fluted teak leaves, closed in the frame with inward interactive door_motion.
    inner_y0, inner_y1 = y0 + 0.058, y1 - 0.058
    leaf_w = (inner_y1 - inner_y0) / 2.0 - 0.004
    leaf_h = zh - 0.075
    layers = []
    for side in (0, 1):
        mark = len(adder.nodes)
        ly0 = inner_y0 if side == 0 else inner_y1 - leaf_w
        ly1 = ly0 + leaf_w
        lyc = (ly0 + ly1) / 2.0
        # Core warm satin teak leaf.
        adder.rb((wxc, lyc, 0.02 + leaf_h / 2), (0.056, leaf_w, leaf_h), 'bp2-teak', f, 'door', r=0.006, owner=owner)
        # Subtle recessed vertical fluted teak detailing on both veranda (-X) and drawing hall (+X) faces.
        for face in (-1, 1):
            fx = wxc + face * 0.030
            adder.rect((fx - 0.004, ly0 + 0.075, 0.14, fx + 0.004, ly1 - 0.075, leaf_h - 0.10), 'bp2-teak-dark', f, 'door', owner=owner)
            n_slats = 7
            slat_span = (ly1 - ly0) - 0.17
            pitch = slat_span / n_slats
            for j in range(n_slats):
                sy0 = ly0 + 0.085 + j * pitch + 0.008
                sy1 = sy0 + pitch - 0.016
                adder.rect((fx + face * 0.002 - 0.004, sy0, 0.16, fx + face * 0.002 + 0.004, sy1, leaf_h - 0.12),
                           'bp2-teak', f, 'door', owner=owner)
        # Long sleek matte-charcoal architectural pull handles near the meeting stile.
        hy = (ly1 - 0.10) if side == 0 else (ly0 + 0.10)
        for face in (-1, 1):
            px = wxc + face * 0.072
            adder.beam((px, hy, 0.80), (px, hy, 1.72), 0.012, 'bp2-charcoal', f, 'door', owner=owner)
            for hz in (0.90, 1.62):
                adder.beam((wxc + face * 0.028, hy, hz), (px, hy, hz), 0.009, 'bp2-charcoal', f, 'door', owner=owner)

        pivot_y = inner_y0 if side == 0 else inner_y1
        angle = (-math.pi / 2) if side == 0 else (math.pi / 2)
        layers.append({
            'id': f"{owner}/leaf-{'left' if side == 0 else 'right'}",
            'label': f"Main teak entrance · {'left' if side == 0 else 'right'} leaf",
            'ids': [n['id'] for n in adder.nodes[mark:]],
            'pivot': [float(wxc), float(pivot_y), 0.0],
            'angle': float(angle),
            'handle': [float(wxc), float(hy), 1.25],
        })
    scene['door_motion'][owner] = {'layers': layers, 'clearWidth': round(inner_y1 - inner_y0 - 0.04, 3)}

    # Natural woven entry welcome mat centered in front of the double doors.
    adder.rect((4.28, 1.68, 0.012, 4.94, 2.98, 0.020), 'bp2-rug', f, 'rug', name='bp2-welcome-mat', owner='g-verandah')


def _build_veranda_bench(adder: SceneAdder, origin, rot: float, floor: int = 0,
                         owner: str = 'g-verandah/alcove-bench'):
    """Minimal slatted-teak & warm-ivory upholstered architectural bench for the open NW veranda alcove."""
    F = LocalFrame(adder, origin, rot, z=0.012, floor=floor, owner=owner)
    w, d = 1.28, 0.44
    F.rbox(0.0, 0.0, 0.42, (w, d, 0.095), 'bp2-cushion-ivory', r=0.032)
    F.box(0.0, 0.0, 0.35, (w - 0.04, d - 0.04, 0.045), 'bp2-teak')
    for su in (-1, 1):
        for sv in (-1, 1):
            F.box(su * (w / 2.0 - 0.07), sv * (d / 2.0 - 0.06), 0.175, (0.045, 0.045, 0.35), 'bp2-teak')
        F.box(su * (w / 2.0 - 0.07), 0.0, 0.10, (0.032, d - 0.14, 0.032), 'bp2-brass')
    F.rbox(-0.36, -0.06, 0.56, (0.36, 0.12, 0.28), 'bp2-cushion-sand', r=0.045, tilt=0.16)
    F.rbox(0.36, -0.06, 0.56, (0.36, 0.12, 0.28), 'bp2-cushion-sage', r=0.045, tilt=0.16)
    return F.poly(-w / 2.0 - 0.03, w / 2.0 + 0.03, -d / 2.0 - 0.03, d / 2.0 + 0.03)


def _trim_plinth_band_for_veranda(adder: SceneAdder, scene: dict, building: dict):
    """Trim heritage-plinth-band along the full L-shaped open veranda edges so it never pokes through the
    seamless honed-stone veranda deck at y=0 or x=0."""
    fp = Polygon(np.array(building['footprint'], dtype=float) / 1000.0)
    plinth = building['brief']['plinth_mm'] / 1000.0
    veranda_open = box(-0.08, -0.08, VERANDA_X1_INNER + 0.02, VERANDA_Y1 + 0.02).union(
        box(-0.08, VERANDA_Y1 - 0.02, VERANDA_NW_X1 + 0.02, VERANDA_NW_Y1 + 0.02)
    )
    band = fp.buffer(0.014, join_style=2).difference(fp).difference(veranda_open)
    scene['nodes'][:] = [n for n in scene['nodes'] if n['id'] != 'heritage-plinth-band']
    adder.poly_mesh(band, -plinth, 0.05, 'hb-plinth', floor=-1, role='plinth', name='heritage-plinth-band', owner='heritage-plinth-band')


def build_front_entry_veranda(scene: dict, building: dict) -> dict:
    """Design Change 2: Build the larger open, covered L-shaped front-entry veranda in the front-west
    entry zone (with adjacent guest bathroom removed), featuring a continuous warm wood-tone slatted
    soffit, recessed ceiling lights, refined architectural columns, broad welcoming entrance steps,
    teak entrance door, jhoola, comfortable lounge chairs, coffee table, console, bench, and planters."""
    assets = scene['assets']
    veranda_room = next(s for s in building['spaces'] if s['id'] == 'g-verandah')

    def _in_veranda_zone(cx: float, cy: float) -> bool:
        return (-0.05 <= cx <= 5.02 and -0.05 <= cy <= 4.42) or (-0.05 <= cx <= 2.63 and 4.40 <= cy <= 6.93)

    # 1. Remove auto-placed generic heritage verandah interior items inside g-verandah AND old g-drawing-main leaf.
    strip_roles = {'furniture', 'fixture', 'planter', 'detail', 'plant-proxy', 'landscape'}
    old_gver_ids = set()
    kept_nodes = []
    for n in scene['nodes']:
        nid = n['id']
        owner = n.get('owner')
        if owner == 'g-drawing-main' or nid == 'g-verandah/floor':
            old_gver_ids.add(nid)
            continue
        if n['floor'] == 0 and (owner == 'g-verandah' or (owner and str(owner).startswith('g-verandah/'))):
            if n['role'] in strip_roles or n['role'] == 'finish':
                old_gver_ids.add(nid)
                continue
        if n['floor'] == 0 and n['role'] in strip_roles:
            cx, cy, z0, z1 = _node_world_xy_z(n, assets)
            if _in_veranda_zone(cx, cy) and -0.1 <= z0 <= 3.55:
                old_gver_ids.add(nid)
                continue
        # Remove any old plant-stand-0/1 or entry-step cheek remnants if present.
        if owner in ('g-entry', 'plant-stand-0', 'plant-stand-1'):
            old_gver_ids.add(nid)
            continue
        kept_nodes.append(n)
    scene['nodes'][:] = kept_nodes

    # Clean associated metadata for g-verandah only (all other rooms untouched!).
    scene['furniture'][:] = [f for f in scene['furniture'] if f.get('room_id') != 'g-verandah']
    scene['editables'][:] = [e for e in scene['editables'] if e.get('roomId') != 'g-verandah']
    scene['colliders'][:] = [c for c in scene['colliders']
                             if not (c.get('id', '').startswith('g-verandah/') or c.get('id') in ('plant-stand-0', 'plant-stand-1'))]
    scene['vegetation'][:] = [v for v in scene['vegetation']
                              if not (v.get('floor') == 0 and _in_veranda_zone(v['position'][0], v['position'][1]))]
    _filter_lights_and_remap(
        scene,
        lambda lt: not (_in_veranda_zone(lt['position'][0], lt['position'][1]) and 0.0 <= lt['position'][2] <= 3.55),
    )

    adder = SceneAdder(scene)
    f = 0
    g = -building['brief']['plinth_mm'] / 1000.0  # -0.60 m

    # Keep the honed-stone plinth band off the full L-shaped open veranda floor seam.
    _trim_plinth_band_for_veranda(adder, scene, building)

    # 2. Expanded continuous L-shaped veranda plinth & honed warm-ivory stone deck (36.22 m2 total).
    veranda_deck_poly = Polygon([
        (VERANDA_X0, VERANDA_Y0),
        (VERANDA_X1_FRONT, VERANDA_Y0),
        (VERANDA_X1_FRONT, 0.0),
        (VERANDA_X1_INNER, 0.0),
        (VERANDA_X1_INNER, VERANDA_Y1),
        (VERANDA_NW_X1, VERANDA_Y1),
        (VERANDA_NW_X1, VERANDA_NW_Y1),
        (VERANDA_X0, VERANDA_NW_Y1),
    ])
    # Raised plinth block under the forward veranda extension (y = -1.40 .. 0.00).
    ext_plinth_poly = box(VERANDA_X0, VERANDA_Y0, VERANDA_X1_FRONT, 0.02)
    adder.poly_mesh(ext_plinth_poly, g, -0.04, 'hb-plinth', floor=-1, role='plinth', name='bp2-veranda-plinth', owner='bp2-veranda')
    # Subtle warm ivory upper deck fascia edge around the veranda perimeter.
    adder.poly_mesh(ext_plinth_poly.buffer(0.015, join_style=2), -0.055, 0.002, 'wall', floor=0, role='floor', name='bp2-veranda-edge', owner='bp2-veranda')
    # Seamless large-format honed warm-ivory limestone deck floor covering the entire L-shaped veranda!
    adder.poly_mesh(veranda_deck_poly, 0.002, 0.012, 'bp2-veranda-stone', floor=0, role='finish', name='g-verandah/floor', owner='g-verandah')

    # Update front AND west veranda entry steps to matching honed warm limestone (bp2-step-stone).
    for n in scene['nodes']:
        if n.get('owner') in ('g-verandah-front', 'g-verandah-carport') and n['role'] == 'step':
            n['material'] = 'bp2-step-stone'
    # Clean low warm-ivory wing curbs flanking the welcoming entrance steps (holding low front accent planters).
    for cx0, cx1 in ((STEP_X0 - 0.34, STEP_X0), (STEP_X1, STEP_X1 + 0.34)):
        adder.rect((cx0, STEP_Y0 + 0.12, g, cx1, VERANDA_Y0, 0.04), 'wall', floor=0, role='step', owner='bp2-veranda-steps')
        adder.rect((cx0 - 0.015, STEP_Y0 + 0.105, 0.04, cx1 + 0.015, VERANDA_Y0 + 0.015, 0.075),
                   'bp2-step-stone', floor=0, role='step', owner='bp2-veranda-steps')
    # Subtle warm step edge lights embedded in the inner faces of both curbs.
    for sx, nx in ((STEP_X0 + 0.01, 1.0), (STEP_X1 - 0.01, -1.0)):
        adder.rect((sx - 0.01, -1.88, -0.18, sx + 0.01, -1.78, -0.12), 'bp2-warm-light', floor=0, role='fixture', owner='bp2-veranda-steps')
        adder.light((sx + nx * 0.16, -1.83, -0.15), 4.0, color='#ffdfa8', kind='path')

    # 3. Sleek architectural veranda columns & continuous covered roof canopy (z = 3.26 .. 3.60 m).
    beam_bot = 3.26
    soffit_z = 3.36
    canopy_slab_bot = 3.44
    canopy_top = 3.60
    col_specs = [
        ('bp2-col-sw', 0.12, VERANDA_Y0 + 0.12, 0.21),     # South-West corner column
        ('bp2-col-se', VERANDA_X1_FRONT - 0.12, VERANDA_Y0 + 0.12, 0.21),  # South-East corner column
        ('bp2-col-mw', 0.12, 0.12, 0.21),                  # Mid-West column supporting upper terrace slab corner
        ('bp2-col-nw-mid', 0.12, VERANDA_Y1 - 0.08, 0.21), # West colonnade column aligned with Puja wall
        ('bp2-col-nw', 0.12, VERANDA_NW_Y1 - 0.10, 0.20),  # North-West return pilaster at Kitchen corner
    ]
    for cid, cx, cy, cw in col_specs:
        h = cw / 2.0
        # Subtle charcoal base plinth reveal + crisp warm off-white shaft + charcoal shadow necking.
        adder.rect((cx - h - 0.01, cy - h - 0.01, 0.012, cx + h + 0.01, cy + h + 0.01, 0.085),
                   'bp2-charcoal', f, 'column', owner='bp2-veranda')
        adder.rect((cx - h, cy - h, 0.085, cx + h, cy + h, beam_bot - 0.025),
                   'wall', f, 'column', name=cid, owner='bp2-veranda')
        adder.rect((cx - h - 0.008, cy - h - 0.008, beam_bot - 0.025, cx + h + 0.008, cy + h + 0.008, beam_bot),
                   'bp2-charcoal', f, 'column', owner='bp2-veranda')
        adder.obstacle(box(cx - h - 0.02, cy - h - 0.02, cx + h + 0.02, cy + h + 0.02), f, cid)

    # Perimeter header beams (warm off-white) connecting the full L-veranda columns cleanly.
    adder.rect((0.01, VERANDA_Y0 + 0.01, beam_bot, VERANDA_X1_FRONT - 0.01, VERANDA_Y0 + 0.22, canopy_slab_bot),
               'wall', f, 'massing', name='bp2-veranda-beam-front', owner='bp2-veranda')
    adder.rect((0.01, VERANDA_Y0 + 0.01, beam_bot, 0.22, VERANDA_NW_Y1, canopy_slab_bot),
               'wall', f, 'massing', name='bp2-veranda-beam-west', owner='bp2-veranda')
    adder.rect((VERANDA_X1_FRONT - 0.22, VERANDA_Y0 + 0.01, beam_bot, VERANDA_X1_FRONT - 0.01, 0.04, canopy_slab_bot),
               'wall', f, 'massing', name='bp2-veranda-beam-east', owner='bp2-veranda')

    # Extended flat architectural veranda canopy slab above the wood-slat soffit (z = 3.44 .. 3.60)
    # with crisp warm off-white outer drop fascia around the 3 exposed edges.
    cx0, cy0, cx1, cy1 = -0.10, CANOPY_OVERHANG_Y, VERANDA_X1_FRONT + 0.10, 0.04
    adder.rect((cx0, cy0, canopy_slab_bot, cx1, cy1, canopy_top), 'wall', f, 'canopy', name='bp2-veranda-canopy', owner='bp2-veranda')
    # Outer perimeter drop fascia (110 mm thick) framing the recessed wood-slat soffit cleanly.
    adder.rect((cx0, cy0, soffit_z - 0.03, cx1, cy0 + 0.11, canopy_slab_bot), 'wall', f, 'canopy', owner='bp2-veranda')
    adder.rect((cx0, cy0, soffit_z - 0.03, cx0 + 0.11, cy1, canopy_slab_bot), 'wall', f, 'canopy', owner='bp2-veranda')
    adder.rect((cx1 - 0.11, cy0, soffit_z - 0.03, cx1, cy1, canopy_slab_bot), 'wall', f, 'canopy', owner='bp2-veranda')
    # Clean light-ivory/stone canopy top deck framed ONLY by a slim 55 mm matte-charcoal drip edge!
    adder.rect((cx0 + 0.05, cy0 + 0.05, canopy_top, cx1 - 0.05, cy1, canopy_top + 0.025),
               'bp2-canopy-top', f, 'roof', name='bp2-veranda-canopy-roof', owner='bp2-veranda')
    adder.rect((cx0 - 0.012, cy0 - 0.012, canopy_top, cx1 + 0.012, cy0 + 0.055, canopy_top + 0.038),
               'bp2-coping-trim', f, 'coping', name='bp2-veranda-canopy-trim', owner='bp2-veranda')
    adder.rect((cx0 - 0.012, cy0 - 0.012, canopy_top, cx0 + 0.055, cy1, canopy_top + 0.038),
               'bp2-coping-trim', f, 'coping', owner='bp2-veranda')
    adder.rect((cx1 - 0.055, cy0 - 0.012, canopy_top, cx1 + 0.012, cy1, canopy_top + 0.038),
               'bp2-coping-trim', f, 'coping', owner='bp2-veranda')

    # 4. Continuous warm subtle wood-tone slatted timber soffit across the ENTIRE L-shaped veranda ceiling!
    sy0_inner, sy1_all = VERANDA_Y0 + 0.22, VERANDA_Y1 - 0.02
    adder.rect((0.22, sy0_inner, 3.416, VERANDA_X1_INNER, sy1_all, 3.442),
               'bp2-soffit-back', f, 'ceiling', owner='bp2-veranda-soffit')
    adder.rect((0.22, sy1_all, 3.416, VERANDA_NW_X1 - 0.01, VERANDA_NW_Y1 - 0.02, 3.442),
               'bp2-soffit-back', f, 'ceiling', owner='bp2-veranda-soffit')
    x_slat = 0.25
    while x_slat < VERANDA_X1_INNER - 0.04:
        slat_y1 = (VERANDA_NW_Y1 - 0.02) if (x_slat + 0.058 <= VERANDA_NW_X1 - 0.01) else sy1_all
        adder.rect((x_slat, sy0_inner, 3.376, x_slat + 0.058, slat_y1, 3.418),
                   'bp2-soffit-wood', f, 'ceiling', owner='bp2-veranda-soffit')
        x_slat += 0.098
    # Clean warm wood soffit under the outer front canopy overhang too (y = -1.50 .. -1.40).
    adder.rect((0.02, CANOPY_OVERHANG_Y + 0.12, 3.40, VERANDA_X1_FRONT - 0.02, VERANDA_Y0 + 0.01, 3.44),
               'bp2-soffit-wood', f, 'ceiling', owner='bp2-veranda-soffit')

    # 5. Warm recessed ceiling downlights (7 fixtures flush with slat soffit) + column & entrance door sconces.
    downlight_coords = [
        (1.25, -0.82), (2.63, -0.82), (4.00, -0.82),
        (1.25, 2.05),  (2.63, 2.05),  (4.00, 2.05),
        (1.40, 5.65),
    ]
    for lx, ly in downlight_coords:
        adder.cylinder((lx, ly, 3.374), 0.082, 0.018, 'bp2-charcoal', f, 'fixture', owner='bp2-veranda-lights')
        adder.cylinder((lx, ly, 3.367), 0.062, 0.010, 'bp2-warm-light', f, 'fixture', owner='bp2-veranda-lights')
        adder.light((lx, ly, 3.22), 18.0, color='#ffdfa6', kind='downlight')
    # Slim warm architectural sconces on SW & SE veranda columns (facing south) and flanking the main entrance door.
    _add_wall_sconce(adder, 0.12, VERANDA_Y0 + 0.015, 1.85, 0.0, -1.0, floor=f, power=9.0, owner='bp2-veranda-lights')
    _add_wall_sconce(adder, VERANDA_X1_FRONT - 0.12, VERANDA_Y0 + 0.015, 1.85, 0.0, -1.0, floor=f, power=9.0, owner='bp2-veranda-lights')
    _add_wall_sconce(adder, VERANDA_X1_INNER, 0.96, 1.90, -1.0, 0.0, floor=f, power=10.0, owner='bp2-veranda-lights')
    _add_wall_sconce(adder, VERANDA_X1_INNER, 3.70, 1.90, -1.0, 0.0, floor=f, power=10.0, owner='bp2-veranda-lights')

    # 6. Bespoke paired fluted teak main entrance door (g-drawing-main).
    _build_main_entrance_door(adder, scene)

    # 7. Veranda furnishings (clean, spacious, prominently visible from front & corner exterior views!).
    # 7a. Aesthetic hanging teak & brass jhoola / swing in the sunlit front-right veranda bay.
    n0, l0 = len(adder.nodes), len(adder.lights)
    jhoola_foot = _build_jhoola(adder, (4.07, -0.30), ceiling_z=3.385, floor=f)
    adder.register_furnishing('jhoola', veranda_room, jhoola_foot, n0, l0)

    # 7b. Natural woven outdoor rug anchoring the front-left lounge conversation group.
    adder.rect((0.36, -1.12, 0.012, 2.02, 0.98, 0.020), 'bp2-rug', f, 'rug', name='bp2-veranda-rug', owner='g-verandah')

    # 7c. Comfortable lounge chairs (2 wide slatted-teak & warm-ivory linen veranda armchairs facing table & garden).
    n0, l0 = len(adder.nodes), len(adder.lights)
    c1_foot = _build_lounge_chair(adder, (0.92, 0.52), rot=-2.34, floor=f, owner='g-verandah/lounge-chair-1')
    adder.register_furnishing('lounge-chair-1', veranda_room, c1_foot, n0, l0)

    n0, l0 = len(adder.nodes), len(adder.lights)
    c2_foot = _build_lounge_chair(adder, (0.82, -0.68), rot=-0.96, floor=f, owner='g-verandah/lounge-chair-2')
    adder.register_furnishing('lounge-chair-2', veranda_room, c2_foot, n0, l0)

    # 7d. Small round travertine & teak coffee table between the two lounge chairs.
    n0, l0 = len(adder.nodes), len(adder.lights)
    tab_foot = _build_coffee_table(adder, (1.60, -0.14), floor=f)
    adder.register_furnishing('coffee-table', veranda_room, tab_foot, n0, l0)

    # 7e. Minimalist welcome console centered cleanly along the warm off-white Puja wall (x = 2.63 .. 5.03).
    n0, l0 = len(adder.nodes), len(adder.lights)
    con_foot = _build_entry_console(adder, 3.68, VERANDA_Y1, floor=f)
    adder.register_furnishing('entry-console', veranda_room, con_foot, n0, l0)

    # 7f. Calm slatted-teak veranda bench tucked cleanly inside the newly opened NW alcove (where g-powder stood).
    n0, l0 = len(adder.nodes), len(adder.lights)
    bench_foot = _build_veranda_bench(adder, (2.34, 5.42), rot=math.pi / 2.0, floor=f)
    adder.register_furnishing('alcove-bench', veranda_room, bench_foot, n0, l0)

    # 7g. Architectural stone & charcoal planters with lush botanical foliage (7 curated planters).
    planter_specs = [
        # Two low sculpted matte ivory planters with compact lush monstera flanking the steps (zero obstruction to jhoola!).
        ('step-planter-west', STEP_X0 - 0.17, VERANDA_Y0 - 0.24, 0.075, 0.18, 0.34, 'bp2-planter-ivory', 'monstera', 0.54, None),
        ('step-planter-east', STEP_X1 + 0.17, VERANDA_Y0 - 0.24, 0.075, 0.18, 0.34, 'bp2-planter-ivory', 'monstera', 0.54, None),
        # SE corner charcoal-stone accent planter beside the SE veranda column.
        ('veranda-planter-se', 4.86, -1.10, 0.012, 0.19, 0.44, 'bp2-planter-charcoal', 'areca', 0.54, None),
        # Tall matte-ivory planters framing the grand teak double entrance doors.
        ('veranda-planter-door-n', 4.64, 3.86, 0.012, 0.21, 0.50, 'bp2-planter-ivory', 'areca', 0.62, None),
        ('veranda-planter-door-s', 4.66, 0.96, 0.012, 0.17, 0.36, 'bp2-planter-ivory', 'monstera', 0.68, None),
        # Open NW veranda alcove planters framing the calm garden-facing extension.
        ('veranda-planter-nw-inner', 2.24, 6.48, 0.012, 0.21, 0.50, 'bp2-planter-ivory', 'areca', 0.60, None),
        ('veranda-planter-nw-outer', 0.52, 6.46, 0.012, 0.19, 0.44, 'bp2-planter-charcoal', 'monstera', 0.62, None),
    ]
    for pid, px, py, pz, pr, ph, pmat, sp, sc_val, opts in planter_specs:
        n0, l0 = len(adder.nodes), len(adder.lights)
        pfoot = _build_planter(adder, px, py, pz, pr, ph, pmat, sp, sc_val, floor=f, options=opts, owner=f'g-verandah/{pid}')
        adder.register_furnishing(pid, veranda_room, pfoot, n0, l0)

    # 8. Update arrival walk start & entry coordinates cleanly (centered on the pedestrian gate & veranda steps).
    scene['entry'] = [2.63, VERANDA_Y0 - 0.20, 1.6]
    if 'walk' in scene and 'arrival' in scene['walk']:
        scene['walk']['arrival']['position'][0] = 2.63

    # Keep the exact original hero corner camera (1:1 before/after match) and add named exterior cameras.
    W = max(x for x, _ in scene['footprint'])
    D = max(y for _, y in scene['footprint'])
    top = scene['storeys'] * scene['floor_height']
    scene['cameras'].update({
        'hero': {'position': [-W * 0.6, -max(19.0, D * 1.2), top * 0.5 + 2.4], 'target': [W * 0.47, D * 0.22, top * 0.36], 'fov': 44},
        'front': {'position': [6.8, -11.4, 2.25], 'target': [7.4, 1.5, 2.85], 'fov': 56},
        'front_veranda': {'position': [2.55, -7.8, 1.75], 'target': [2.65, 0.8, 1.55], 'fov': 50},
        'corner_se': {'position': [23.5, -18.5, 5.2], 'target': [7.5, 3.0, 2.6], 'fov': 45},
        'west_drive': {'position': [-8.2, -5.5, 3.2], 'target': [2.2, 4.2, 2.3], 'fov': 48},
        'terrace_pavilion': {'position': [-6.2, -7.2, 6.2], 'target': [3.4, 4.6, 5.4], 'fov': 44},
    })

    return {
        'veranda_area_m2': round(veranda_deck_poly.area, 2),
        'downlights': len(downlight_coords),
        'planters': len(planter_specs),
    }


def build_data():
    """Compile intent, building, review, report, and scene for Bungalow Part 2."""
    p = project()
    intent = fuse(p)
    b = generate_layout(intent)
    b = preserve_landscape_exterior(b)
    review = validate(b)
    if review.get('errors'):
        raise RuntimeError(json.dumps(review['errors'], indent=2))
    report = reports(b, review)
    scene = make_scene(b, report)
    facade_stats = apply_facade_refresh(scene)
    veranda_stats = build_front_entry_veranda(scene, b)
    adder = SceneAdder(scene)
    upgrade_stats = {
        'windows': upgrade_all_windows_and_shades(scene, b, adder),
        'pergola': upgrade_terrace_pergola(scene, b, adder, _filter_lights_and_remap),
        'bedrooms': upgrade_bedrooms(scene, b, adder, LocalFrame, _build_planter, _filter_lights_and_remap),
        'floors': finish_floors(scene, b, adder),
    }
    upgrade_stats['windows']['front'] = fit_front_windows(scene, b, SceneAdder(scene, prefix='bp2-front'), LocalFrame)
    upgrade_stats['stairs'] = gold_stairs(scene, b, SceneAdder(scene, prefix='bp2-stair'))
    upgrade_stats['garden_polish'] = apply_nostalgic_garden_polish(
        scene, SceneAdder(scene, prefix='bp2-garden'), LocalFrame, _build_veranda_bench
    )
    upgrade_stats['bathrooms'] = upgrade_luxury_bathrooms(
        scene, b, SceneAdder(scene, prefix='bp2-bath'), LocalFrame
    )
    upgrade_stats['palettes'] = finish_rooms(scene, b, SceneAdder(scene, prefix='bp2-rooms'), LocalFrame)
    interior_views(scene, STYLE_LABEL)
    # Opt-in live interactive modes STRICTLY for Bungalow Part 2 (GTA third-person avatar, drivable car,
    # front-lawn cricket, living garden breeze, and optional Tirumala/Vintage Blue panoramic window toggle!).
    panoramic_bundle = build_panoramic_window_bundle(scene, b)
    scene['bungalowInteractive'] = {
        'enabled': True,
        'character': {'name': 'Nathan', 'style': 'nathan'},
        'car': {'spawn': [-3.30, 1.60, -0.56], 'yaw': 0.0, 'gateY': -13.601},
        # 12 m strip along the length of the front lawn; batter at the driveway (west) end.
        'cricket': {'batterCrease': [5.9, -7.2], 'bowlerCrease': [17.9, -7.2], 'groundY': -0.588},
        'windows': panoramic_bundle['windows'],
        'panoramic': panoramic_bundle,
    }
    return p, intent, b, review, report, scene, facade_stats, veranda_stats, upgrade_stats


def _collect_window_schedule(building: dict) -> list[dict]:
    """Export exact wall-aligned opening geometry for all 26 windows & 3 glazed doors so the
    Bungalow Part 2 viewer can toggle live between Heritage Arches, Tirumala Coastal Blue,
    and Vintage Peacock Blue modern window designs without altering canonical scene nodes."""
    hosts = {w['id']: w for w in building['walls']}
    space_poly = {s['id']: Polygon(np.array(s['clear'], dtype=float) / 1000.0) for s in building['spaces']}
    space_kind = {s['id']: s['kind'] for s in building['spaces']}
    H = building['brief']['floor_height_mm'] / 1000.0
    wet_rooms = {'bathroom', 'powder-room', 'utility', 'drying-room'}

    cooler_openings = set()
    cooler_boxes = []
    for a in building.get('exterior', {}).get('assemblies', []):
        if a['geometry'].get('kind') == 'desert_cooler':
            if a['geometry'].get('opening_id'):
                cooler_openings.add(a['geometry']['opening_id'])
            if a['geometry'].get('bounds_mm'):
                bx0, by0, bx1, by1 = [q / 1000.0 for q in a['geometry']['bounds_mm']]
                cooler_boxes.append((a.get('floor_id', 1), box(bx0 - 0.35, by0 - 0.35, bx1 + 0.35, by1 + 0.35)))

    out = []
    for o in building['openings']:
        if o['kind'] not in ('window', 'glazed'):
            continue
        w = hosts[o['wall_id']]
        a = np.array(w['a'], dtype=float) / 1000.0
        b_pt = np.array(w['b'], dtype=float) / 1000.0
        uv = (b_pt - a) / float(np.linalg.norm(b_pt - a))
        nv = np.array([-uv[1], uv[0]])
        p = a + uv * (o['offset'] / 1000.0)
        ow = o['width'] / 1000.0
        zh = o['height'] / 1000.0
        f = o['floor']
        z0 = f * H + o['sill'] / 1000.0
        t_half = w['thickness'] / 2000.0

        indoor = next(
            (space_poly[r] for r in w['rooms'] if space_kind.get(r) not in OUTDOOR and space_kind.get(r) not in NON_WALKABLE),
            None,
        )
        if indoor is not None and not indoor.covers(Point(*(p + uv * (ow / 2.0) + nv * 0.3))):
            nv = -nv

        room_kinds = [space_kind.get(r, 'secondary') for r in w['rooms']]
        outdoor_kind = next((space_kind.get(r) for r in w['rooms'] if space_kind.get(r) in OUTDOOR), None)
        wet = bool(set(room_kinds) & wet_rooms)
        open_air = outdoor_kind in (None, 'terrace', 'balcony', 'drying-yard', 'courtyard')
        wmid = p + uv * (ow / 2.0)
        has_cooler = (o['id'] in cooler_openings) or any(
            cf == f and cbox.contains(Point(wmid[0], wmid[1])) for cf, cbox in cooler_boxes
        )
        out.append({
            'id': o['id'],
            'kind': o['kind'],
            'floor': f,
            'wet': wet,
            'openAir': open_air,
            'hasCooler': has_cooler,
            'p': [round(float(p[0]), 5), round(float(p[1]), 5)],
            'uv': [round(float(uv[0]), 6), round(float(uv[1]), 6)],
            'nv': [round(float(nv[0]), 6), round(float(nv[1]), 6)],
            'width': round(ow, 4),
            'height': round(zh, 4),
            'z0': round(z0, 4),
            'tHalf': round(t_half, 4),
        })
    return out


def _write_specifications_and_guide(dest: Path, b: dict, veranda_stats: dict, upgrade_stats: dict) -> dict:
    v = b['brief']
    rooms = []
    for r in b['spaces']:
        x0, y0, x1, y1 = Polygon(r['clear']).bounds
        entry = dict(
            id=r['id'],
            name=r['name'],
            floor=r['floor'],
            kind=r['kind'],
            widthM=round((x1 - x0) / 1000, 3),
            depthM=round((y1 - y0) / 1000, 3),
            areaM2=r['area_m2'],
        )
        if r.get('wallPaint'):
            entry['wallPaint'] = r['wallPaint']
        if r.get('floorFinish'):
            entry['floorFinish'] = r['floorFinish']
        if r['id'] in upgrade_stats['floors']:
            entry['floorFinish'] = upgrade_stats['floors'][r['id']]
        if r['id'] in ('g-stair', 'f-stair'):
            entry['floorFinish'] = 'Jaisalmer gold · rectangular paving'
        if r['id'] in SCHEMES:
            entry['accent'] = SCHEMES[r['id']].name
        if r['id'] == 'g-verandah':
            entry['extendedDeckAreaM2'] = veranda_stats['veranda_area_m2']
        rooms.append(entry)

    spec = dict(
        title=TITLE,
        basedOnSample='bungalow',
        planHash=b['planHash'],
        style=STYLE_LABEL,
        orientation='South road/front · west driveway and side garden · east service lane · north rear garden',
        plotFt=[100, 130],
        setbacksFt=dict(front=45, rear=20, west=25, east=10),
        buildableFt=[65, 65],
        wallThicknessMm=230,
        floorHeightM=v['floor_height_mm'] / 1000,
        plinthMm=v['plinth_mm'],
        frontWindows=upgrade_stats['windows']['front'],
        interiorThemes=upgrade_stats['palettes'],
        designChanges=[
            'Exterior facade refresh: all red comb-frieze stripes, pink/red exterior bands, and red plinth replaced with warm off-white / soft ivory render, honed limestone coping/plinth, restrained bronze-charcoal frames, subtle wood-tone soffit & door detailing, and warm exterior lighting.',
            'Carport shade removed: corrugated metal carport shade, posts and roof beams above the parked car removed while preserving the car, aligned rich terracotta-red hex driveway (framed with slim limestone curbs, yellow stripes removed), and garden.',
            'Five garden windows and two upper terrace windows have arched limestone surrounds and brass lotus fanlights. Paired bronze casements open below the fixed arches. Teak trim, travertine sills and ivory linen finish the room side. The other windows retain their diamond transoms.',
            'Modern upper terrace pavilion: rustic bamboo & chick terrace shade replaced with a crisp cantilevered charcoal-bronze & warm-teak louvered pavilion with limestone column plinths, subtle corner brackets, skylight glass and twin brass pendant lanterns.',
            f'Expanded open front-entry L-veranda (adjacent toilet removed): former enclosed lobby and adjacent guest toilet (g-powder) combined into a larger open covered {veranda_stats["veranda_area_m2"]:.2f} m² L-shaped front-entry veranda with continuous warm wood-slat soffit, 7 recessed ceiling lights, teak jhoola, lounge chairs, coffee table, welcome console, alcove bench, and 7 planters.',
            'Jaisalmer gold paving runs across the four interior flights, risers and landings with turned teak posts, bronze balusters and brass leaves. Outside, the west verandah side steps are removed in favour of a Villa Tirumala Makrana-marble & Raj Niwas lotus pietra-dura court beneath the mango tree, while the front and three rear exterior stairs feature honed limestone treads, plastered cheek walls with stone coping, flush landing pads, a Tulsi court walkway, and curated terracotta & glazed ceramic pots across the garden, rear verandah and open terraces.',
            'The four bedrooms take their cues from Tirumala 12. Sage, clay, lagoon and marigold distinguish the master, guest, third and fourth bedrooms. Curved teak and cane beds sit under landscape prints with layered linen, striped throws, woven rugs and ceramic bedside lamps.',
            'All eight wardrobes in the bedrooms and dressing rooms have arched cane door panels, brass ring pulls and ivory loft cupboards. Each bedroom has a matching stone vanity, rounded mirror and upholstered stool.',
            'Large ivory quartzite slabs cover the bedrooms, dressing rooms and office. Pearl marble runs through the drawing hall, family lounge and puja room, with a stone and brass inlay in both halls. The bathrooms and stores have honed sand limestone. Choose Peacock & ivory, Monsoon blue or Desert rose for the drawing room, office and family lounge. The rugs, upholstery, wall panels and joinery change together. The Part 2 room outlines, furniture positions, kitchen and dining hall remain unchanged.',
        ],
        rooms=rooms,
        landscape=sorted({f['kind'] for f in b['exterior']['landscape']['features']}),
    )
    (dest / 'specifications.json').write_text(json.dumps(spec, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    lines = [
        f'# {TITLE}',
        '',
        spec['orientation'],
        '',
        DESCRIPTION,
        '',
        '## What changed from The Bungalow',
        '',
    ]
    for i, item in enumerate(spec['designChanges'], 1):
        lines.append(f'{i}. {item}')
    lines += [
        '',
        '## Measurements',
        '',
        'Plot: 100 × 130 ft (30.480 × 39.624 m). Setbacks: front 45 ft, rear 20 ft, west 25 ft, east 10 ft. '
        'Main house footprint: 65 × 65 ft (19.812 × 19.812 m).',
        '',
        '| Floor | Space | Clear width × depth (m) | Clear width × depth (ft) | Area (m²) | Walls | Floor |',
        '|---|---|---|---|---|---|---|',
    ]
    for r in rooms:
        lines.append(
            f"| {FLOOR_LABELS[min(r['floor'], 2)]} | {r['name']} | {r['widthM']:.3f} × {r['depthM']:.3f} | "
            f"{r['widthM'] / 0.3048:.2f} × {r['depthM'] / 0.3048:.2f} | {r['areaM2']:.2f} | "
            f"{r.get('wallPaint', '—').replace('-', ' ')} | {r.get('floorFinish', '—').replace('-', ' ')} |"
        )
    lines += [
        '',
        '## Interior themes and stairs',
        '',
        'Open the [drawing room](preview.html#drawing-hall), [office](preview.html#office) or [family lounge](preview.html#family-lounge). '
        'Choose **Interior themes** to apply a palette throughout, or change a single room. The bedroom selector changes the four bedroom accents together. '
        'Peacock & ivory keeps the four original bedroom colours. The included model uses this palette. Use **Blender GLB** in the walkthrough to save your own mix.',
        '',
        'View the [stair hall](preview.html#stair-hall), [handrail](preview.html#stair-detail) or [entry steps](preview.html#entry-steps).',
        '',
        '## Garden windows',
        '',
        'See the [garden elevation](preview.html#garden-windows), [limestone arches](preview.html#window-detail) '
        'and [upper terrace](preview.html#terrace-window). Look out from the [drawing hall](preview.html#drawing-windows) '
        'or [office](preview.html#office-windows).',
        '',
        '## Explore the interiors',
        '',
        'Open [the walkthrough](preview.html) and use **Go to a view** to visit each bedroom and wardrobe.',
        '',
        '| Bedroom | Accent | Storage |',
        '|---|---|---|',
        '| [Master](preview.html#master-bedroom) | Sage | [Wardrobe and vanity](preview.html#master-wardrobe) · [Dressing room](preview.html#master-dressing) |',
        '| [Guest](preview.html#guest-bedroom) | Clay | [Wardrobe and vanity](preview.html#guest-wardrobe) |',
        '| [Bedroom 3](preview.html#bedroom-3) | Lagoon | [Wardrobe and vanity](preview.html#wardrobe-3) · [Dressing room](preview.html#dressing-3) |',
        '| [Bedroom 4](preview.html#bedroom-4) | Marigold | [Wardrobe and vanity](preview.html#wardrobe-4) |',
        '',
        '## Open and edit',
        '',
        f'In FloorForge choose Sample projects → {TITLE} → Open project & all views. '
        'The original sample "The Bungalow" remains completely unchanged alongside it.',
        '',
        'Preliminary visual and planning proposal: not structural, regulatory, horticultural or MEP advice.',
        '',
        'Plan hash: ' + b['planHash'],
    ]
    (dest / 'DESIGN_GUIDE.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    return spec


def main():
    p, intent, b, review, report, scene, facade_stats, veranda_stats, upgrade_stats = build_data()
    dest = ROOT / 'examples/gallery' / SLUG
    dest.mkdir(parents=True, exist_ok=True)
    (ROOT / 'examples/gallery/briefs' / f'{SLUG}.json').write_text(json.dumps(p, indent=2) + '\n', encoding='utf-8')

    sheets = make_sheets(b, scene, report)
    code = kernel_hash()
    versions = runtime_versions()
    bid = sha({'input': p, 'code': code, 'runtime': versions})[:24]

    with tempfile.TemporaryDirectory(prefix='ff-bungalow-p2-') as tmp:
        temp = Path(tmp)
        checks = {}
        files = {
            'project.floorforge.json': canonical({'schema': 'floorforge.project/0.4', **p}),
            'intent.json': canonical(intent),
            'building.json': canonical(b),
            'scene.json': canonical(scene),
            'report.json': canonical(report),
            'review.json': canonical(review),
            'sheets.json': canonical([{'id': s['id'], 'title': s['title'], 'scale': s['scale'], 'planHash': b.get('planHash')} for s in sheets]),
        }
        for sheet in sheets:
            files['sheets/' + sheet['id'] + '.svg'] = svg_sheet(sheet, b).encode('utf8')
        files['drawings.pdf'] = pdf_sheets(sheets, b, report)
        files['model.glb'] = glb_bytes(scene)
        reimport = trimesh.load(io.BytesIO(files['model.glb']), file_type='glb', force='scene')
        count = len(reimport.graph.nodes_geometry)
        if count != len(scene['nodes']):
            raise RuntimeError(f'GLB node count mismatch: {count} != {len(scene["nodes"])}')
        checks['glb'] = {'status': 'trimesh_reimport_pass', 'node_count': count, 'geometries': len(reimport.geometry),
                         'units': 'm', 'up': 'Y', 'separate_viewer': 'pending'}
        checks['dxf'] = dxf_export(b, scene, temp / 'floorplans.dxf')
        files['floorplans.dxf'] = (temp / 'floorplans.dxf').read_bytes()
        files['model.ifc'], checks['ifc'] = export_ifc(b, scene)
        checks['exterior'] = exterior_review(b)
        checks['ifc']['exterior_scope'] = (
            'Facade and landscape assemblies are represented in scene/GLB and drawings; '
            'IFC includes wall/opening/space coordination and movable furniture meshes.'
        )
        files['export-checks.json'] = canonical(checks)
        html_page = preview_html(scene, b, svg_sheet(sheets[0], b)).replace('Heritage Bungalow', STYLE_LABEL)
        files['preview.html'] = html_page.encode('utf8')
        files['REVIEW_BEFORE_USE.txt'] = (
            BANNER + '\n\nNo regulatory or structural approval.\nIFC independently unverified.\n'
            'Renders are preliminary raster studies.\n\n' + report['cost']['basis']
        ).encode('utf8')

        for name, data in files.items():
            out_path = dest / name
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_bytes(data)

    _write_specifications_and_guide(dest, b, veranda_stats, upgrade_stats)
    for extra_name in ('specifications.json', 'DESIGN_GUIDE.md'):
        files[extra_name] = (dest / extra_name).read_bytes()

    manifest = {
        'planHash': b.get('planHash'),
        'draftRevision': b.get('draftRevision', 0),
        'version': __version__,
        'build_id': bid,
        'kernel_sha256': code,
        'runtime': versions,
        'input_sha256': sha(p),
        'stages': [],
        'checks': checks,
        'files': {k: hashlib.sha256(v).hexdigest() for k, v in sorted(files.items())},
        'banner': BANNER,
    }
    manifest_bytes = canonical(manifest)
    (dest / 'manifest.json').write_bytes(manifest_bytes)
    zip_files = dict(files)
    zip_files['manifest.json'] = manifest_bytes
    (dest / 'FloorForge-export.zip').write_bytes(deterministic_zip(zip_files))

    # Keep the existing gallery position and the metadata of all other samples.
    catalog_path = ROOT / 'examples/gallery/catalog.json'
    items = json.loads(catalog_path.read_text(encoding='utf-8'))
    index = next((i for i, item in enumerate(items) if item['id'] == SLUG), len(items))
    v = b['brief']
    items[index:index+1] = [dict(
        id=SLUG,
        title=TITLE,
        description=DESCRIPTION,
        style=STYLE_LABEL,
        directory=f'gallery/{SLUG}',
        basedOnSample='bungalow',
        bedrooms=v['bedrooms'],
        storeys=b['storeys'],
        widthFt=100,
        depthFt=130,
        roofAccess=bool(b.get('rooftop')),
        planHash=b['planHash'],
        hasSpecifications=True,
    )]
    catalog_path.write_text(json.dumps(items, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({
        'path': str(dest),
        'planHash': b['planHash'],
        'review': review.get('status'),
        'nodes': len(scene['nodes']),
        'lights': len(scene['lights']),
        'facade': facade_stats,
        'veranda': veranda_stats,
        'upgrades': upgrade_stats,
    }, indent=2))


if __name__ == '__main__':
    if sys.argv[1:] == ['--check']:
        _, _, b, review, _, scene, facade_stats, veranda_stats, upgrade_stats = build_data()
        print(json.dumps({
            'status': review.get('status'),
            'warnings': [w['code'] for w in review.get('warnings', [])],
            'planHash': b['planHash'],
            'facade': facade_stats,
            'veranda': veranda_stats,
            'upgrades': upgrade_stats,
        }, indent=2))
    else:
        main()
