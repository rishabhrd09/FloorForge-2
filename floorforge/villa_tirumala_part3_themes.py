"""Villa Tirumala Part 3: colour themes, finish options and boutique-hotel beds.

Four whole-house themes share one geometry:

- ``olive``    Olive, oak & ivory (default): oak, muted olive, caramel on cream and off-white;
- ``cream``    Cream & light oak;
- ``sage``     Sage & walnut;
- ``original`` Peacock classic: the colours, cane beds, art, floors and kitchen of the previous edition.

Colours that only change pigment use the viewer's ``materialMap``. Every such material has its own slot
name, so the classic theme maps each slot back to exactly the material that was there before.
"""
from __future__ import annotations

import re
from math import floor as _floor, pi, radians
from random import Random

from shapely.geometry import box

from .bp2_verandah_style import _lathe
from .part2_themes import MAT_ACCENT_TRIM, MAT_SLIDER_FRAME, MAT_WIN_FRAME, MAT_WIN_MULLION, WINDOW_THEMES
from .scene_kit import Kit as SceneKit, extrude
from .tirumala_7 import local_m
from .tirumala_12_care import IVORY as CARE_IVORY, TEAL as CARE_TEAL, _chassis as _care_chassis, _profile as _care_profile
from .tirumala_12_finishes import (
    BRONZE, CANE as ARCH_CANE, CREAM as CREAM_PLAT, GRAPHITE, SAGE as ARCH_SAGE, STEEL, TILES,
    _floor_polygon, _register, _sage_doors, _take, _tile_room,
)
from .tirumala_12_paving import (
    CHESTNUT, FLAGSTONE_COLOR, HONEY, KOTA_GREYS, _clay_porch, flagstone_porch, gold_porch, kota_porch, mahal_porch, ramp_paving,
)
from .tirumala_12_private import DARK, LAKE, ROSE as PRIV_ROSE, _bed as _t12_dress_bed, _cabinet
from .tirumala_12_shared import BRASS, LACQUER, ROSE, TEAK
from .tirumala_12_verandah import IRON
from .villa_tirumala_part3_forms import (
    Frame, bed_layer_mesh, branch_art, channel_headboard_mesh, fluted_mesh, form, olive_branch_meshes, pillow_mesh, soft_block,
)

FT_M = 0.3048
WALL_FACE_FT = 0.060 / FT_M

THEMES = ('olive', 'cream', 'sage', 'original')
THEME_LABELS = {
    'olive': 'Olive, oak & ivory',
    'cream': 'Cream & light oak',
    'sage': 'Sage & walnut',
    'original': 'Peacock classic (previous design)',
}
THEME_SWATCHES = {
    'olive': ['#f1ebdf', '#a88b6b', '#6f7350'],
    'cream': ['#f6f1e6', '#c8b194', '#cdbfa6'],
    'sage': ['#efece2', '#755b47', '#8d9a85'],
    'original': ['#1b5a6e', '#8b5f3a', '#c9596a'],
}


def _wood(color, alt, rough=0.44, seed=17, tile=(1.1, 1.1), coat=0.0):
    m = dict(kind='wood', color=color, alt=alt, roughness=rough, normal=0.10, tile_m=list(tile), seed=seed)
    if coat:
        m.update(clearcoat=coat, clearcoat_roughness=0.32)
    return m


def _cloth(color, rough=0.95, seed=5, weave=150, normal=None):
    m = dict(kind='fabric', color=color, roughness=rough, params=[weave], seed=seed)
    if normal is not None:
        m['normal'] = normal
    return m


# Slot name: (previous material, descriptor factory, olive, cream, sage)
_W = lambda a, b: (a, b)
WOOD_SLOTS = {
    'vt3-wood': ('t11-teak-warm', _W('#a88b6b', '#8e7253'), _W('#c8b194', '#b09879'), _W('#755b47', '#5d4636')),
    'vt3-wood-deep': ('t11-teak-dark', _W('#755d49', '#5e4938'), _W('#aa9176', '#8f785f'), _W('#523f33', '#3f2f26')),
    'vt3-wood-panel': ('cladding_fluted_teak', _W('#a38666', '#896d50'), _W('#c5ad8f', '#ad9475'), _W('#6f5643', '#584233')),
    'vt3-stair-oak': ('cladding_fluted_teak', _W('#b79b7b', '#9d8262'), _W('#cfba9e', '#b7a184'), _W('#7d6350', '#654e3d')),
    'vt3-wood-out': ('bp2-teak', _W('#9d7f5e', '#836748'), _W('#bba182', '#a2896a'), _W('#6e5542', '#594233')),
    'vt3-wood-out-deep': ('bp2-teak-dark', _W('#685342', '#523f31'), _W('#96805f', '#7d694c'), _W('#4b392e', '#3a2b22')),
    'vt3-wood-soffit': ('bp2-soffit-wood', _W('#b79a77', '#9e825f'), _W('#d0bb9c', '#b8a282'), _W('#866c56', '#6e5644')),
    'vt3-wood-door': ('oak', _W('#ab8e6d', '#917555'), _W('#cab496', '#b29b7b'), _W('#755b48', '#5d4737')),
    'vt3-wood-doorframe': ('doorframe', _W('#92765a', '#7a6047'), _W('#b9a183', '#a1896b'), _W('#604b3b', '#4c3a2d')),
}
CLOTH_SLOTS = {
    'vt3-fab-linen': ('t12_shared_linen', '#efe8da', '#f3ecdf', '#ece8dc'),
    'vt3-fab-olive': ('t12_shared_sage', '#7d815d', '#cfc1a8', '#93a189'),
    'vt3-fab-deep': ('t12_shared_peacock', '#5e6344', '#ab9270', '#61725f'),
    'vt3-fab-caramel': ('t12_shared_rose', '#b89a74', '#cdb392', '#b89b78'),
    'vt3-fab-ivory': ('bp2-cushion-ivory', '#ece4d4', '#f1eadd', '#eae6d9'),
    'vt3-fab-sand': ('bp2-cushion-sand', '#8f9269', '#cfb995', '#a5b098'),
    'vt3-fab-garden': ('bp2-cushion-sage', '#73774f', '#c9b795', '#7f8f79'),
}
PLAIN_SLOTS = {
    # Glazed ceramics, foliage and small painted parts.
    'vt3-cer-celadon': ('t12_shared_celadon', '#6f7452', '#d9cbb0', '#7e907e', 0.30),
    'vt3-cer-garden': ('t12_garden_celadon', '#6b704e', '#d3c5a9', '#7b8c7a', 0.34),
    'vt3-cer-clay': ('t12_garden_clay', '#b98a60', '#d8bf9b', '#a98062', 0.70),
    'vt3-cer-cobalt': ('vt-pot-cobalt', '#666b49', '#d6c8ac', '#74867a', 0.32),
    'vt3-cer-bath': ('t12_private_glaze', '#8b8661', '#cdbfa2', '#8b9b86', 0.24),
    'vt3-cer-ochre': ('vt-pot-ochre', '#c4a472', '#cdb48e', '#b69a72', 0.36),
    'vt3-name-plate': ('t12-cerulean', '#575c40', '#a68a62', '#64725f', 0.40),
    'vt3-foliage': ('t12_shared_moss', '#5f6b3d', '#7c8455', '#5f7350', 0.62),
    'vt3-foliage-pale': ('t12_shared_kitchen_sage', '#8b9368', '#a7a982', '#8a9c84', 0.60),
    'vt3-blossom': ('t12_shared_honey', '#d3ab68', '#d9bd86', '#cfae76', 0.60),
    'vt3-petal': (ROSE, '#f3e6d0', '#f6ecda', '#f0e6d4', 0.66),
    'vt3-care-trim': (CARE_TEAL, '#7a7f5a', '#b59a74', '#8a9a84', 0.46),
}
RUG_SLOTS = {
    'vt3-rug': ('t12_shared_dhurrie', _W('#e2d8c3', '#b9b592'), _W('#e8dec9', '#cfbd9d'), _W('#dedaca', '#a6b09c')),
    'vt3-rug-border': ('va-rug-border', _W('#8f916c', '#7f825f'), _W('#c4b08e', '#b39e7c'), _W('#8d9c87', '#7c8b77')),
}
CURTAIN_SLOTS = {
    'vt3-cur-main': ('t12_private_sage', '#a3a382', '#d8c9ae', '#a9b39f'),
    'vt3-cur-alt': ('t12_private_rose', '#c4ae8c', '#e0d2b8', '#c6b79c'),
    # North drawing-room drapes match the west pair; they were white cotton in the first colourway, so they need their own slot.
    'vt3-cur-north': ('t12_private_cotton', '#a3a382', '#d8c9ae', '#a9b39f'),
    'vt3-cur-ivory': ('t12_private_cotton', '#e9dfcc', '#f0e7d6', '#e7e1d1'),
}
WINDOWS = {
    'olive': dict(label='Olive', color='#5d6245', deep='#4a4e36', trim='#8f7350'),
    'cream': dict(label='Light oak', color='#b5936b', deep='#997852', trim='#cbb08a'),
    'sage': dict(label='Sage', color='#7c8b78', deep='#637161', trim='#94a18c'),
    'original': dict(WINDOW_THEMES['peacock_blue'], label='Peacock blue (previous)'),
    'monsoon_blue': WINDOW_THEMES['monsoon_blue'],
    'lake_teal': WINDOW_THEMES['lake_teal'],
    'warm_teak': WINDOW_THEMES['warm_teak'],
    'bronze': WINDOW_THEMES['original'],
}

# Ironwork turns warm bronze beside the olive, oak and sage joinery and stays slate beside the earlier blues.
CHARCOAL = 'bp2-charcoal'
IRON_TONES = ('olive', 'cream', 'sage')

WALL_SLOTS = ('t12-whitewash', 'bp2-wall-ivory')
WALLS = {
    'olive': ('Ivory', '#f6f0e3', '#efe7d7'),
    'cream': ('Warm cream', '#f3e9d6', '#ebdfc8'),
    'sage': ('Off-white', '#f5f3ec', '#ece9df'),
    'original': ('Whitewash (previous)', '#f7f5f0', None),
}

# Bed, print and headboard palettes: explicit materials, so a bed can be mixed with any other choice.
BED = {
    'olive': dict(wood='vt3-wood', deep='vt3-wood-deep', upholstery='#d9cdb6', cuff='#a6a886', throw='#737753', sham='#8b8e6a',
                  lumbar='#c0a583', bench='#7d815d', rug=('#e6ddca', '#c3bda0'), leaf='#6d7449', leaf2='#8f9468'),
    'cream': dict(wood='#c8b194', deep='#aa9176', upholstery='#e6dac4', cuff='#e2d3b8', throw='#c9b492', sham='#dccbac',
                  lumbar='#bfa27e', bench='#d5c5a8', rug=('#efe6d6', '#d8c9ae'), leaf='#a08e66', leaf2='#bfae86'),
    'sage': dict(wood='#755b47', deep='#523f33', upholstery='#d4d2c4', cuff='#aab5a0', throw='#7f8f7a', sham='#9aa891',
                 lumbar='#bd9f7e', bench='#87957f', rug=('#e3dfd1', '#b4bcaa'), leaf='#66785f', leaf2='#8fa088'),
    # The two small beds in the previous colours; the master suites keep their own cane beds.
    'original': dict(wood='#8b5f3a', deep='#543722', upholstery='#e2d8c5', cuff='#a9bcae', throw='#91ac99', sham='#91ac99',
                     lumbar='#1b5b5e', bench='#91ac99', rug=('#ecdebe', '#9fb3a5'), leaf='#427550', leaf2='#72988a'),
}


def bed_palette(theme: str) -> dict:
    p = {k: f'vt3-bed-{theme}-{k}' for k in ('wood', 'deep', 'upholstery', 'cuff', 'throw', 'sham', 'lumbar', 'bench', 'rug')}
    p.update(sheet='vt3-bed-sheet', duvet='vt3-bed-duvet', stone='vt3-stone-cream', opal='vt3-opal', brass=BRASS)
    return p


def art_palette(theme: str) -> dict:
    return dict(wood=f'vt3-bed-{theme}-wood', mat='vt3-art-mat', paper='vt3-art-paper', stem='vt3-olive-bark',
                leaf=f'vt3-art-{theme}-leaf', leaf2=f'vt3-art-{theme}-leaf2', fruit='vt3-olive-fruit')


def register_vt3_materials(scene: dict) -> None:
    m = scene['materials']
    for i, (slot, (_, *shades)) in enumerate(WOOD_SLOTS.items()):
        for theme, (c, alt) in zip(THEMES, shades):
            name = slot if theme == 'olive' else f'{slot}-{theme}'
            m[name] = _wood(c, alt, 0.36 if 'stair' in slot or 'door' in slot else 0.46, 17 + i, coat=0.12 if 'stair' in slot else 0.0)
    for i, (slot, (_, *shades)) in enumerate(CLOTH_SLOTS.items()):
        for theme, c in zip(THEMES, shades):
            m[slot if theme == 'olive' else f'{slot}-{theme}'] = _cloth(c, seed=31 + i, weave=120)
    for slot, (_, *shades, rough) in PLAIN_SLOTS.items():
        for theme, c in zip(THEMES, shades):
            m[slot if theme == 'olive' else f'{slot}-{theme}'] = dict(color=c, roughness=rough)
    for i, (slot, (_, *shades)) in enumerate(RUG_SLOTS.items()):
        for theme, (c, alt) in zip(THEMES, shades):
            m[slot if theme == 'olive' else f'{slot}-{theme}'] = dict(kind='rug', color=c, alt=alt, roughness=0.97, seed=61 + i)
    for i, (slot, (_, *shades)) in enumerate(CURTAIN_SLOTS.items()):
        for theme, c in zip(THEMES, shades):
            m[slot if theme == 'olive' else f'{slot}-{theme}'] = _cloth(c, 0.92, 71 + i, 200)
    m['vt3-cur-sheer'] = dict(color='#f7f3ea', roughness=0.92, alpha=0.50)
    for key, spec in WINDOWS.items():
        for part, tone in (('', 'color'), ('-deep', 'deep'), ('-trim', 'trim')):
            m[f'vt3-win-{key}{part}'] = dict(color=spec[tone], roughness=0.40, metallic=0.10)
    for theme, p in BED.items():
        for part in ('wood', 'deep'):
            c = m[p[part]] if p[part] in m else None
            m[f'vt3-bed-{theme}-{part}'] = dict(c) if c else _wood(p[part], _shade(p[part], 0.84), 0.46, 23)
        for i, part in enumerate(('upholstery', 'cuff', 'throw', 'sham', 'lumbar', 'bench')):
            m[f'vt3-bed-{theme}-{part}'] = _cloth(p[part], 0.96, 81 + i, 60 if part == 'throw' else 90 if part in ('upholstery', 'bench') else 170)
        m[f'vt3-bed-{theme}-rug'] = dict(kind='rug', color=p['rug'][0], alt=p['rug'][1], roughness=0.98, seed=91)
        for part in ('leaf', 'leaf2'):
            m[f'vt3-art-{theme}-{part}'] = dict(color=p[part], roughness=0.72)
    m.update({
        'vt3-bed-sheet': _cloth('#fbf8f1', 0.93, 85, 260),
        'vt3-bed-duvet': _cloth('#f5f0e5', 0.94, 86, 240),
        'vt3-stone-cream': dict(kind='marble', color='#ece4d5', alt='#c9b08c', roughness=0.30, clearcoat=0.14, clearcoat_roughness=0.25, tile_m=[1.8, 1.8], seed=311, normal=0.06),
        'vt3-opal': dict(color='#fff0d4', roughness=0.35, emission=0.92),
        'vt3-art-mat': dict(color='#f6f1e6', roughness=0.90),
        'vt3-art-paper': dict(color='#ebe2cf', roughness=0.94),
        'vt3-olive-bark': dict(color='#7d6a53', roughness=0.92),
        'vt3-olive-leaf': dict(color='#737b57', roughness=0.70),
        'vt3-olive-leaf-pale': dict(color='#98a080', roughness=0.74),
        'vt3-olive-fruit': dict(color='#4e4a35', roughness=0.42),
        'vt3-pebbles': dict(kind='pebbles', color='#e9e3d6', alt='#b5ab99', roughness=0.62, seed=5),
        'vt3-pot-glaze': dict(kind='stone', color='#e3d9c6', alt='#cdbfa6', roughness=0.58, tile_m=[0.9, 0.9], seed=77, normal=0.10),
        # Kitchen lacquers, tops and floors.
        'vt3-cab-olive': dict(color='#666b4c', roughness=0.46), 'vt3-cab-olive-deep': dict(color='#3d412d', roughness=0.60),
        'vt3-cab-cream': dict(color='#ece3d1', roughness=0.44), 'vt3-cab-cream-deep': dict(color='#a8987c', roughness=0.60),
        'vt3-cab-sage': dict(color='#8f9c87', roughness=0.46), 'vt3-cab-sage-deep': dict(color='#58635a', roughness=0.60),
        'vt3-upper-ivory': dict(color='#efe8da', roughness=0.44),
        'vt3-top-cream': dict(kind='quartzite', color='#efe7d8', alt='#c6aa82', tile_m=[2.88, 1.81], roughness=0.20, clearcoat=0.20, clearcoat_roughness=0.16, seed=993),
        'vt3-top-pearl': dict(kind='marble', color='#f3efe7', alt='#bdb1a0', tile_m=[2.6, 2.1], roughness=0.20, clearcoat=0.22, clearcoat_roughness=0.16, seed=995),
        'vt3-floor-oak': dict(kind='woodfloor', color='#bfa381', alt='#a98c6a', roughness=0.42, normal=0.8, tile_m=[2.6, 1.14], seed=401),
        'vt3-floor-oak-light': dict(kind='woodfloor', color='#d6c2a6', alt='#c4ae8f', roughness=0.44, normal=0.8, tile_m=[2.6, 1.14], seed=402),
        'vt3-floor-walnut': dict(kind='woodfloor', color='#846a57', alt='#6e5645', roughness=0.40, normal=0.8, tile_m=[2.6, 1.14], seed=403),
        CREAM_PLAT: dict(kind='quartzite', color='#eed7b5', alt='#bc894e', tile_m=[2.88, 1.81], roughness=0.22, clearcoat=0.17, clearcoat_roughness=0.17, seed=991),
        't12-olive': dict(m[LACQUER], color='#575839'),
        ARCH_SAGE: dict(color='#82937b', roughness=0.52),
        't12-sage-trim': dict(color='#91a18a', roughness=0.45),
        't12-sage-panel': dict(color='#7c8d75', roughness=0.56),
        ARCH_CANE: dict(color='#edc58e', alt='#653f24', kind='cane', roughness=0.71, tile_m=[0.30, 0.30], seed=89),
        BRONZE: dict(color='#a06c38', metallic=0.72, roughness=0.32),
        STEEL: dict(color='#c3c9cb', kind='brushed', params=[0.36], roughness=0.36, metallic=0.56, normal=0.12),
        GRAPHITE: dict(color='#24292b', roughness=0.41, metallic=0.18),
        't12-display': dict(color='#c6f1ff', roughness=0.32, emission=0.32),
    })
    m['vt3-robe-olive'] = dict(color='#747858', roughness=0.50)
    m['vt3-robe-olive-trim'] = dict(color='#8b8e6c', roughness=0.46)
    m['vt3-robe-olive-panel'] = dict(color='#6a6e4e', roughness=0.54)
    for style, (_, palette, grout, alt) in SLABS.items():
        m[f'vt3-slab-{style}-grout'] = dict(color=grout, roughness=0.84)
        for i, shade in enumerate(palette):
            m[f'vt3-slab-{style}-{i}'] = dict(kind='stone', color=shade, alt=alt, seed=435 + i, roughness=0.30, roughness_scale=0.6,
                                              tile_m=[2.7 + i * 0.3, 2.2 + i * 0.36], normal=0.10, clearcoat=0.13, clearcoat_roughness=0.26)
    for style, (_, _, _, grout, palette) in TILES.items():
        warm = style == 'ivory'
        m[f't12-{style}-grout'] = dict(color=grout, roughness=0.84)
        for i, shade in enumerate(palette):
            m[f't12-{style}-{i}'] = dict(
                kind='stone' if warm else 'marble', color=shade, alt='#c09c67' if warm else '#b7aaa0',
                seed=235 + i, roughness=0.34 if warm else 0.28, roughness_scale=0.54 if warm else 1.8,
                tile_m=[2.58 + i * 0.28, 2.11 + i * 0.4] if warm else [3.56 + i * 0.43, 3.04 + i * 0.39],
                normal=0.13, clearcoat=0.11, clearcoat_roughness=0.29,
            )


# style: (pitch m, shades, joint colour, vein)
SLABS = {
    'olive': (1.20, ('#ece5d7', '#eae2d2', '#eee8dc', '#e8dfce'), '#cfc5b2', '#cdb793'),
    'sage': (1.20, ('#e4e0d4', '#e1dccf', '#e7e3d8', '#dfdacb'), '#c3bfb1', '#b9b39d'),
}


def _shade(colour: str, k: float) -> str:
    return '#' + ''.join(f'{max(0, min(255, round(int(colour[i:i + 2], 16) * k))):02x}' for i in (1, 3, 5))


def _slab_room(kit, source, shape, top, style):
    """Large honed slabs with a 2 mm joint, set out from one origin so the lines run through every door."""
    pitch, shades, _, _ = SLABS[style]
    room = source['owner']
    nodes = [dict(source, id=f'{room}/floor', material=f'vt3-slab-{style}-grout', position=[0.0, 0.0, -0.0025])]
    left, low, right, high = shape.bounds
    for i in range(_floor(left / pitch), _floor(right / pitch) + 1):
        for j in range(_floor(low / pitch), _floor(high / pitch) + 1):
            face = box(i * pitch + 0.001, j * pitch + 0.001, (i + 1) * pitch - 0.001, (j + 1) * pitch - 0.001).intersection(shape)
            if face.area < 1e-6:
                continue
            tone = (i * 7 + j * 13 + i * j * 5) % len(shades)
            kit.node(kit.asset(extrude(face, top - 0.0025, top)), f'vt3-slab-{style}-{tone}', floor=source['floor'], role='finish',
                     name=f'{room}/slab-{style}-{i}-{j}', owner=room)
            nodes.append(kit.nodes.pop())
    return nodes


# ---------------------------------------------------------------------------------------------- beds

def boutique_bed(k: SceneKit, room: str, wall, yaw: float, floor: int, z0: float, pal: dict, *, width=1.93, length=2.05,
                 panel=(-1.62, 1.62), stands=(-1, 1), bench=True, z_ceiling=2.993, rug=None):
    """Quiet hotel bed. ``wall`` is the wall face at the bed axis; +v points into the room.

    Fluted oak wainscot with a lit ledge, channel-padded linen headboard, upholstered platform on a recessed plinth,
    crisp white bedding, folded duvet, knitted throw, floating night tables and opal pendants."""
    f = Frame(k, wall, yaw, z0, floor, room)
    u0, u1 = panel
    um, wp = 0.5 * (u0 + u1), u1 - u0
    hp = 1.24
    single = width < 1.4
    # Wainscot
    f.named_box(f'{room}/bed-wainscot', um, 0.010, hp / 2 + 0.010, (wp, 0.020, hp), pal['deep'], 'wall-panel')
    f.mesh(form(k, fluted_mesh, wp - 0.012, hp - 0.10), um, 0.0195, 0.10, pal['wood'], role='wall-panel')
    f.box(um, 0.022, 0.055, (wp, 0.044, 0.092), pal['wood'], 'wall-panel')
    f.box(um, 0.037, hp + 0.022, (wp + 0.006, 0.074, 0.026), pal['wood'], 'wall-panel')
    f.box(um, 0.016, hp + 0.040, (wp - 0.10, 0.012, 0.010), 'cove_led_warm', 'cove')
    # Headboard
    hw = width + (0.12 if not single else 0.10)
    f.mesh(form(k, channel_headboard_mesh, hw, 0.80, 11 if not single else 6), 0, 0.044, 0.28, pal['upholstery'], name=f'{room}/headboard-pad')
    v0 = 0.125
    vm = v0 + length / 2
    # Plinth, light gap and platform
    f.named_box(f'{room}/bed-plinth', 0, vm - 0.02, 0.075, (width - 0.30, length - 0.26, 0.150), pal['deep'])
    f.box(0, vm - 0.02, 0.137, (width - 0.20, length - 0.16, 0.008), 'cove_led_warm', 'cove')
    f.mesh(form(k, soft_block, (width + 0.07, length + 0.05, 0.175), 0.030, (14, 14, 6)), 0, vm + 0.012, 0.238, pal['upholstery'], name=f'{room}/bed-platform')
    top = 0.565
    f.mesh(form(k, soft_block, (width, length - 0.01, 0.255), 0.050, (14, 14, 7)), 0, vm - 0.004, top - 0.1275, pal['sheet'], name=f'{room}/mattress-boutique')
    dl = length - 0.60
    layer = lambda w, l, h, y, **kw: form(k, bed_layer_mesh, w, l, h, y, **kw)
    f.mesh(layer(width + 0.075, dl + 0.045, 0.275, 0.60), 0, v0, top + 0.045, pal['duvet'], name=f'{room}/duvet-boutique')
    f.mesh(layer(width + 0.092, 0.27, 0.215, 0.535, div=(34, 12, 8)), 0, v0, top + 0.062, pal['cuff'], name=f'{room}/duvet-fold')
    f.mesh(layer(width + 0.108, 0.46, 0.255, length - 0.80, folds=0.012, div=(34, 16, 9)), 0, v0, top + 0.060, pal['throw'], name=f'{room}/throw')
    # Pillows: shams against the headboard, sleeping pillows, one slim lumbar
    side = (0.0,) if single else (-0.47, 0.47)
    sham = form(k, pillow_mesh, 0.62 if single else 0.68, 0.56, 0.18, 0.4)
    down = form(k, pillow_mesh, 0.68 if single else 0.74, 0.44, 0.20, 1.7)
    for i, u in enumerate(side):
        f.mesh(sham, u, v0 + 0.150, top + 0.262, pal['sham'], tilt=0.26, yaw=0.02 * (-1) ** i)
        f.mesh(down, u + 0.012 * (-1) ** i, v0 + 0.330, top + 0.200, pal['sheet'], tilt=0.44, yaw=-0.03 * (-1) ** i)
    f.mesh(form(k, pillow_mesh, 0.52 if single else 0.82, 0.27, 0.14, 2.9), 0, v0 + 0.520, top + 0.165, pal['lumbar'], tilt=0.50)
    # Night tables and pendants
    for su in stands:
        u = su * (width / 2 + 0.315)
        f.rbox(u, 0.235, 0.475, (0.46, 0.380, 0.190), pal['wood'], r=0.012)
        f.box(u, 0.4262, 0.475, (0.430, 0.0024, 0.004), pal['deep'], 'detail')
        for dz in (-0.046, 0.046):
            f.box(u, 0.432, 0.475 + dz + 0.028, (0.10, 0.014, 0.008), pal['brass'], 'detail')
        f.box(u, 0.235, 0.576, (0.476, 0.392, 0.016), pal['stone'])
        f.box(u + su * 0.09, 0.20, 0.594, (0.17, 0.12, 0.020), pal['upholstery'], 'decor')
        f.box(u + su * 0.085, 0.202, 0.6125, (0.155, 0.11, 0.017), pal['sham'], 'decor')
        x, y = f.at(u - su * 0.12, 0.17)
        _lathe(k, (x, y, z0 + 0.584), [(0, 0), (0.030, 0), (0.040, 0.035), (0.036, 0.075), (0.014, 0.115), (0.017, 0.135), (0.011, 0.135), (0.009, 0.115), (0, 0.10)],
               pal['stone'], floor, 'decor', 20, room)
        for part, mat in zip(olive_branch_meshes(5, 0.30, 7), ('vt3-olive-bark', 'vt3-olive-leaf', 'vt3-olive-fruit')):
            f.mesh(k.asset(part, smooth=True), u - su * 0.12, 0.17, 0.80, mat, scale=(0.25 * su, 0.25, 0.25) if su > 0 else (0.25, 0.25, 0.25), role='decor', yaw=0.4)
        f.cyl(u, 0.20, z_ceiling - z0 - 0.012, 0.045, 0.024, pal['brass'], 'fixture')
        f.cyl(u, 0.20, 0.5 * (z_ceiling - z0 + 1.62), 0.0035, z_ceiling - z0 - 1.62, pal['deep'], 'fixture')
        f.cyl(u, 0.20, 1.595, 0.021, 0.060, pal['brass'], 'fixture')
        k.node(k.sphere, pal['opal'], (*f.at(u, 0.20), z0 + 1.490), (0.085, 0.085, 0.085), floor=floor, role='lamp', owner=room)
    if bench:
        vb = v0 + length + 0.33
        f.mesh(form(k, soft_block, (width * 0.74, 0.40, 0.115), 0.035, (18, 10, 6)), 0, vb, 0.415, pal['bench'], name=f'{room}/foot-bench')
        f.rbox(0, vb, 0.345, (width * 0.74 - 0.05, 0.35, 0.034), pal['wood'], r=0.008)
        for a in (-1, 1):
            for b in (-1, 1):
                f.rod(a * (width * 0.37 - 0.09), vb + b * 0.135, 0.335, a * (width * 0.37 - 0.055), vb + b * 0.155, 0.017, 0.015, pal['wood'])
    ru, rv = rug or (width + 1.16, length - 0.05)
    k.node(k.cube, pal['rug'], (*f.at(0, v0 + 0.62 + rv / 2), z0 + 0.0135), (ru, rv, 0.011), (0, 0, yaw), floor=floor, role='rug', name=f'{room}/bed-rug', owner=room)
    return f


# room: (wall face ft point, yaw, floor, keyword arguments)
BEDS = {
    'master_bedroom': ((16.0 - WALL_FACE_FT, 34.75), 0.0, 0, dict(panel=(-1.52, 1.52))),
    'u_medium_bedroom': ((16.0 - WALL_FACE_FT, 34.05), 0.0, 1, dict(panel=(-1.70, 1.70))),
    'u_guest_study': ((36.0 + WALL_FACE_FT, 36.10), pi, 1, dict(width=1.05, length=1.98, panel=(-0.95, 1.105), stands=(1,), bench=False)),
    'u_caregiver': ((3.35, 13.0 - WALL_FACE_FT), -pi / 2, 1, dict(width=0.98, length=1.95, panel=(-1.34, 0.92), stands=(-1,), bench=False)),
}

# owner: (wall side, x ft, y ft, z above floor, floor, width, height, stems)
PRINTS = {
    'master_bedroom/print': ('east', 16.0, 34.75, 1.90, 0, 1.62, 0.70, 3),
    'u_medium_bedroom/print-n': ('east', 16.0, 32.75, 1.90, 1, 0.62, 0.74, 1),
    'u_medium_bedroom/print-s': ('east', 16.0, 35.35, 1.90, 1, 0.62, 0.74, 1),
    'u_guest_study/print': ('west', 36.0, 36.10, 1.88, 1, 0.80, 0.70, 2),
    'u_caregiver/print': ('south', 3.35, 13.0, 1.86, 1, 0.74, 0.62, 2),
    'drawing_room/print-0': ('south', 5.80, 14.0, 1.70, 0, 0.60, 0.86, 1),
    'drawing_room/print-1': ('south', 8.10, 14.0, 1.70, 0, 0.60, 0.86, 1),
    'drawing_room/print-2': ('south', 10.40, 14.0, 1.70, 0, 0.60, 0.86, 1),
    'living_hall/print': ('north', 13.4, 14.0, 1.68, 0, 0.92, 1.12, 1),
    's_lobby_passage/print': ('south', 13.9, 33.0, 1.68, 2, 0.92, 1.12, 1),
}
_SIDE_YAW = {'east': 0.0, 'west': pi, 'south': -pi / 2, 'north': pi / 2}
_SIDE_OFF = {'east': (-1, 0), 'west': (1, 0), 'south': (0, -1), 'north': (0, 1)}
_OLD_ART = re.compile(r'^(master_bedroom|u_medium_bedroom|u_guest_study|drawing_room|living_hall|s_lobby_passage)/(vestibule-)?art(-\d)?$')
_OLD_BED = re.compile(r'^(master_bedroom|u_medium_bedroom)/(bed-base|mattress|bed-under-led|headboard|duvet|pillows)$')


def _named(nodes, prefix):
    for i, n in enumerate(nodes):
        n['id'] = f'{prefix}-{i}' if n['id'].startswith('object-') else f"{prefix}/{n['id']}"
    return nodes


def _beds(scene, kit, H):
    by_id = {n['id']: n for n in scene['nodes']}
    dress = SceneKit(Random(2727))
    for room, trim in (('master_bedroom', PRIV_ROSE), ('u_medium_bedroom', LAKE)):
        _t12_dress_bed(dress, by_id, room, 0.0, trim)
    scene['assets'].update(dress.assets)
    scene['lights'].extend(dress.lights)
    cane = _take(scene, lambda n: bool(_OLD_BED.match(n['id'])))
    cane += _named(dress.nodes, 'cane-bed')
    options = {}
    for theme, title in (('olive', 'Boutique · olive'), ('cream', 'Boutique · cream'), ('sage', 'Boutique · sage'), ('original', 'Cane (previous)')):
        start = len(kit.nodes)
        for room, (wall, yaw, level, kw) in BEDS.items():
            if theme == 'original' and room in ('master_bedroom', 'u_medium_bedroom'):
                continue
            boutique_bed(kit, room, local_m(*wall), yaw, level, level * H, bed_palette(theme), z_ceiling=level * H + H - 0.157, **kw)
        nodes = _named(kit.nodes[start:], f'bed-{theme}')
        options[theme] = (title, BED[theme]['throw'] if theme != 'original' else '#bf776a', nodes + (cane if theme == 'original' else []))
    for room, (wall, yaw, level, kw) in BEDS.items():
        f = Frame(kit, local_m(*wall), yaw, level * H, level, room)
        w, ln = kw.get('width', 1.93), kw.get('length', 2.05)
        foot = 0.125 + ln + (0.56 if kw.get('bench', True) else 0.03)
        poly = f.poly(-w / 2 - 0.06, w / 2 + 0.06, 0.0, foot)
        ident = f'{room}/bed'
        for table in ('furniture', 'colliders'):
            scene[table][:] = [r for r in scene[table] if r.get('id') != ident]
        ring = [[float(x), float(y)] for x, y in list(poly.exterior.coords)[:-1]]
        scene['furniture'].append({'id': ident, 'floor': level, 'kind': 'bed' if w > 1.4 else 'single-bed', 'room_id': room, 'footprint': ring})
        scene['colliders'].append({'id': ident, 'floor': level, 'polygon': ring, 'kind': 'furniture'})
        if room in ('u_guest_study', 'u_caregiver'):
            for su in kw['stands']:
                scene['lights'].append(dict(position=[*map(float, f.at(su * (w / 2 + 0.315), 0.30)), level * H + 1.42], color='#ffe6c2', power_w=6.0, fixture_visible=True, kind='lamp'))
    _register(scene, 'beds', 'Beds & headboards', 'olive', options)


def _prints(scene, kit, H):
    old = _take(scene, lambda n: bool(_OLD_ART.match(str(n['owner']))))
    options = {}
    for theme, title in (('olive', 'Pressed olive prints'), ('cream', 'Sand botanical prints'), ('sage', 'Sage botanical prints')):
        start = len(kit.nodes)
        for owner, (side, x, y, z, level, w, h, stems) in PRINTS.items():
            ox, oy = _SIDE_OFF[side]
            branch_art(kit, *local_m(x + ox * WALL_FACE_FT, y + oy * WALL_FACE_FT), level * H + z, _SIDE_YAW[side], w, h, level, owner, art_palette(theme), stems)
        options[theme] = (title, BED[theme]['leaf'], _named(kit.nodes[start:], f'print-{theme}'))
    options['original'] = ('Framed blossoms (previous)', '#c9596a', old)
    _register(scene, 'art', 'Wall art', 'olive', options)


# --------------------------------------------------------------------------------------- finish groups

def _care_bed(scene, kit, H):
    """The three-position care bed on the first floor, facing the television, in four trims."""
    owner = 'u_home_icu/reclining-bed'
    nodes = {n['id']: n for n in scene['nodes']}
    base, tv, rug = (nodes[f'u_home_icu/{x}'] for x in ('bed-base', 'tv-55in', 'area-rug'))
    scene['nodes'][:] = [n for n in scene['nodes'] if n.get('owner') != 'u_home_icu/bed' and n.get('id') != 'u_home_icu/bed-base']
    for table in ('furniture', 'colliders'):
        scene[table][:] = [r for r in scene[table] if r.get('id') != 'u_home_icu/bed']
    scene['materials'][CARE_IVORY] = dict(color='#f5f3e9', roughness=0.44)
    scene['materials'][CARE_TEAL] = dict(color='#49857e', roughness=0.45)
    f = Frame(kit, (base['position'][0], tv['position'][1]), pi / 2.0, rug['position'][2] + rug['scale'][2] / 2.0, 1, owner)
    kit.furnishing('reclining-bed', {'id': 'u_home_icu', 'floor': 1}, f.poly(-0.565, 0.565, -1.112, 1.112))
    scene['furniture'].append(kit.furniture[-1])
    scene['colliders'].append(kit.colliders[-1])
    start = len(kit.nodes)
    _care_chassis(f)
    for i, n in enumerate(kit.nodes[start:]):
        n.update(id=f'{owner}-frame-{i}', floor=1)
        # The shared head and foot boards are authored for a bed that is not turned.
        r = n.get('rotation')
        if r and abs(float(r[0]) - pi / 2.0) < 0.02 and abs(float(r[1])) < 0.02:
            n['rotation'] = [r[0], r[1], round(float(r[2]) + f.rot, 6)]
        scene['nodes'].append(n)
    options = {}
    for key, label, back, knee, colour, trim in (
        ('olive', 'Raised · olive', 53, 17, '#7a7f5a', 'vt3-care-olive'),
        ('cream', 'Raised · oatmeal', 53, 17, '#b59a74', 'vt3-care-cream'),
        ('sage', 'Raised · sage', 53, 17, '#8a9a84', 'vt3-care-sage'),
        ('original', 'Raised · teal (previous)', 53, 17, '#49857e', CARE_TEAL),
        ('relaxed', 'Gentle recline', 28, 9, '#a3a585', 'vt3-care-trim'),
        ('flat', 'Flat', 0, 0, '#f5f3e9', 'vt3-care-trim'),
    ):
        if trim not in scene['materials']:
            scene['materials'][trim] = dict(color=colour, roughness=0.46)
        start = len(kit.nodes)
        _care_profile(f, radians(back), radians(knee))
        parts = kit.nodes[start:]
        for i, n in enumerate(parts):
            n['floor'] = 1
            if n['material'] == CARE_TEAL:
                n['material'] = trim
            if n['id'].startswith(('object-', 'home_icu/')):
                n['id'] = f'{owner}-{key}-{i}'
        options[key] = (label, colour, parts)
    _register(scene, 'bed', 'Care bed (first floor)', 'olive', options)


def _floors(scene, kit):
    plank = {'olive': 'vt3-floor-oak', 'cream': 'vt3-floor-oak-light', 'sage': 'vt3-floor-walnut'}
    halls = {'living_hall', 'dining_hall', 'bedroom_entry', 'kitchen', 'drawing_room', 'u_home_icu', 's_office_tv_hall', 's_lobby_passage', 'u_family_gallery', 'u_east_bridge', 'store', 'stair'}
    rooms = {'master_bedroom', 'master_dressing', 'u_caregiver', 'u_medium_bedroom', 'u_guest_study'}
    for group, title, targets in (('lounge', 'Living spaces & halls', halls), ('floors', 'Bedroom floors', rooms)):
        plain = _take(scene, lambda n: n['id'].endswith('/floor') and n['owner'] in targets)
        sets = {key: [] for key in ('ivory', 'pearl', 'olive', 'sage', 'cream', 'original')}
        for n in plain:
            shape, top = _floor_polygon(scene['assets'][n['asset']])
            sets['ivory'] += _tile_room(kit, n, shape, top, 'ivory')
            pearl = _tile_room(kit, n, shape, top, 'pearl')
            previous = 'pearl' if group == 'lounge' and n['owner'] not in ('u_family_gallery', 'u_east_bridge', 'store') else 'ivory'
            sets['pearl'] += pearl
            sets['original'] += _copies(pearl if previous == 'pearl' else _tile_room(kit, n, shape, top, 'ivory'), 'previous')
            for theme in ('olive', 'cream', 'sage'):
                if group == 'floors':
                    sets[theme].append(dict(n, material=plank[theme]))
                elif theme == 'cream':
                    sets[theme] += _copies(pearl, 'cream')
                else:
                    sets[theme] += _slab_room(kit, n, shape, top, theme)
        labels = (('Ivory limestone · 1,200 mm', '#ece5d7'), ('Pearl marble · 1,200 mm', '#f1efe9'), ('Greige limestone · 1,200 mm', '#e4e0d4')) if group == 'lounge' \
            else (('Oak boards', '#bfa381'), ('Light oak boards', '#d6c2a6'), ('Walnut boards', '#846a57'))
        extra = {'ivory': ('Golden ivory · 1,600 mm', '#e9d7ba', sets['ivory'])} if group == 'lounge' else {'pearl': ('Pearl marble · 1,200 mm', '#f1efe9', sets['pearl'])}
        _register(scene, group, title, 'olive', {
            **{t: (*labels[i], sets[t]) for i, t in enumerate(('olive', 'cream', 'sage'))},
            'original': ('Pearl & ivory (previous)' if group == 'lounge' else 'Golden ivory (previous)', '#eeede9' if group == 'lounge' else '#e9d7ba', sets['original']),
            **extra,
            'plain': ('Plain vitrified', '#d0b794', plain),
        })


def _copies(nodes, tag):
    return [dict(n, id=f"{n['id']}~{tag}") for n in nodes]


KITCHEN = 'kitchen/modular-kitchen'


def _kitchen(scene):
    for group, title, island in (('platform', 'Kitchen worktop', False), ('island', 'Kitchen island top', True)):
        tops = _take(scene, lambda n: n['owner'] == KITCHEN and n['material'] == 'vt3-olive-granite' and ('/prep-' in n['id']) == island)
        swap = lambda mat: [dict(n, material=mat) for n in tops]
        _register(scene, group, title, 'olive', {
            'olive': ('Cream quartzite', '#efe7d8', swap('vt3-top-cream')),
            'cream': ('Pearl marble', '#f3efe7', swap('vt3-top-pearl')),
            'sage': ('Honey quartzite', '#e4ca9e', swap(CREAM_PLAT)),
            'original': ('Olive dark granite (previous)', '#243127', tops),
            'warm_marble': ('Warm marble', '#f1eadc', swap('t11-kitchen-quartzite')),
        })
    fronts = _take(scene, lambda n: n['owner'] == KITCHEN and (
        n['material'] in ('vt3-wood-cabinet', 'vt3-wood-groove', 'vt3-upper-cab') or n['material'] == 't12-graphite' and n['position'][2] > 1.5))

    island_box = next(n for n in fronts if n['id'].endswith('/prep-island-base'))
    c, h = island_box['position'], [v / 2 + 0.06 for v in island_box['scale']]
    island_ids = {n['id'] for n in fronts if all(abs(n['position'][i] - c[i]) <= h[i] for i in (0, 1)) and n['position'][2] < 0.9}

    def painted(theme):
        out = []
        for n in fronts:
            island, src = n['id'] in island_ids, n['material']
            if src in ('vt3-upper-cab', 't12-graphite'):   # wall units and the plastered hood
                mat = 'vt3-upper-ivory'
            elif island:
                mat = f'vt3-bed-{theme}-wood' if src == 'vt3-wood-cabinet' else f'vt3-bed-{theme}-deep'
            else:
                mat = f'vt3-cab-{theme}' + ('' if src == 'vt3-wood-cabinet' else '-deep')
            out.append(dict(n, material=mat))
        return out

    _register(scene, 'cabinets', 'Kitchen cupboards', 'olive', {
        'olive': ('Olive & oak', '#666b4c', painted('olive')),
        'cream': ('Cream & light oak', '#ece3d1', painted('cream')),
        'sage': ('Sage & walnut', '#8f9c87', painted('sage')),
        'original': ('Warm fluted wood (previous)', '#875c3a', fronts),
    })


def _framed_doors(theme):
    """Hotel dressing-room fronts: timber frames, a linen-covered upper panel, a reeded lower panel, slim brass pulls."""
    wood, deep, linen = (f'vt3-bed-{theme}-{part}' for part in ('wood', 'deep', 'upholstery'))

    def build(f, width, count):
        pitch, rail, low, mid, top = (width - 0.06) / count, 0.058, 0.08, 0.90, 2.34
        f.box(0, 0.013, 2.406, (width, 0.046, 0.062), deep)
        f.box(0, 0.004, 0.5 * (low + top), (width - 0.02, 0.008, top - low + 0.02), deep)
        for i in range(count):
            u, leaf = (i - (count - 1) / 2) * pitch, pitch - 0.004
            inner = leaf - 2 * rail
            f.box(u, 0.013, 0.5 * (mid + top), (inner + 0.02, 0.010, top - mid - rail), linen)
            reeds = form(f.k, fluted_mesh, round(inner + 0.004, 4), round(mid - low - 1.5 * rail, 4), 0.010, 0.022, 0.45, smooth=False)
            f.mesh(reeds, u, 0.009, low + rail - 0.002, wood)
            for su in (-1, 1):
                f.box(u + su * (leaf - rail) / 2, 0.018, 0.5 * (low + top), (rail, 0.022, top - low), wood)
            for z in (low + rail / 2, mid, top - rail / 2):
                f.box(u, 0.018, z, (inner, 0.022, rail), wood)
            pull = u + (leaf - rail) / 2 * (1 if i % 2 == 0 else -1)
            f.box(pull, 0.047, 1.12, (0.011, 0.011, 0.34), BRASS, 'detail')
            for dz in (-0.14, 0.14):
                f.box(pull, 0.036, 1.12 + dz, (0.009, 0.014, 0.009), BRASS, 'detail')
    return build


def _wardrobes(scene, kit, H):
    choices = {}
    spec = ('master_dressing', 14.28, 21.25, 0.0, 4.70 * FT_M, 4, 0)
    for value, title, colour, build in (
        ('olive', 'Oak & linen', '#a88b6b', _framed_doors('olive')), ('cream', 'Light oak & cream', '#c8b194', _framed_doors('cream')),
        ('sage', 'Walnut & linen', '#755b47', _framed_doors('sage')), ('arches', 'Olive arches', '#747858', _sage_doors),
        ('original', 'Sage arches (previous)', '#82937b', _sage_doors),
        ('cane', 'Woven cane', '#d6b68f', _cabinet),
    ):
        start = len(kit.nodes)
        room, x, y, yaw, width, count, level = spec
        build(Frame(kit, local_m(x, y), yaw, level * H, level, room + '/doors'), width, count)
        nodes = kit.nodes[start:]
        swap = {ARCH_SAGE: 'vt3-robe-olive', 't12-sage-trim': 'vt3-robe-olive-trim', 't12-sage-panel': 'vt3-robe-olive-panel',
                't11-teak-dark': 'vt3-robe-olive'} if value == 'arches' else {}
        for i, n in enumerate(nodes):
            n['id'] = f"vt3_{value}_{n['owner']}_{i}"
            n['material'] = swap.get(n['material'], n['material'])
        choices[value] = (title, colour, nodes)
    _register(scene, 'wardrobes', 'Wardrobes', 'olive', choices)


def _porch(scene, kit):
    slab = _take(scene, lambda n: n['id'] == 'car_porch/paving')[0]
    ramps = _take(scene, lambda n: n['id'] in ('north-vehicle-ramp', 'east-vehicle-ramp'))
    clay_start = len(kit.nodes)
    clay = dict(slab)
    _clay_porch(kit, scene, clay)
    hexes = [clay, *kit.nodes[clay_start:]]
    paving = {
        'original': ('Warm limestone (previous)', FLAGSTONE_COLOR, flagstone_porch(kit, scene, slab), 'flagstone'),
        'cream': ('Jaisalmer gold', HONEY[0], gold_porch(kit, scene, slab), 'gold'),
        'sage': ('Kota grey', KOTA_GREYS[0], kota_porch(kit, scene, slab), 'kota'),
        'mahal': ('Raj Mahal brown', CHESTNUT[0], mahal_porch(kit, scene, slab), 'mahal'),
        'red_hex': ('Red hexagons', '#903d30', hexes, 'original'),
    }
    out = {}
    for key, (title, colour, nodes, style) in paving.items():
        nodes = list(nodes)
        nodes.extend(ramp_paving(kit, scene, slab, ramps, style))
        out[key] = (title, colour, nodes)
    # Default: the same broken-bond flags in a lighter cream sandstone.
    pale = []
    for n in out['original'][2]:
        src = n['material']
        dest = f'vt3-porch-{src}'
        if dest not in scene['materials']:
            d = dict(scene['materials'][src])
            d['color'] = _blend(d['color'], '#e2d6c0', 0.62)
            if d.get('alt'):
                d['alt'] = _blend(d['alt'], '#c3b193', 0.62)
            scene['materials'][dest] = d
        pale.append(dict(n, id=f"{n['id']}~pale", material=dest))
    _register(scene, 'porch', 'Car porch', 'olive', {'olive': ('Cream sandstone', '#ded2bc', pale), **{k: out[k] for k in ('cream', 'sage', 'original', 'mahal', 'red_hex')}})


def _blend(a: str, b: str, t: float) -> str:
    return '#' + ''.join(f'{round(int(a[i:i + 2], 16) * (1 - t) + int(b[i:i + 2], 16) * t):02x}' for i in (1, 3, 5))


def apply_vt_p3_finishes(scene: dict, H: float) -> None:
    """Register every node-based choice: beds, prints, care bed, floors, kitchen, wardrobes and porch."""
    kit = SceneKit(Random(1327))
    scene['finishOptions'] = []
    _beds(scene, kit, H)
    _prints(scene, kit, H)
    _care_bed(scene, kit, H)
    _floors(scene, kit)
    _kitchen(scene)
    _wardrobes(scene, kit, H)
    _porch(scene, kit)
    scene['assets'].update(kit.assets)


# ---------------------------------------------------------------------------------------- slot themes

def apply_vt_p3_themes(scene: dict) -> None:
    """Move pigments onto slot materials, then register woods, fabrics, curtains, windows and the four themes."""
    slots = {**{s: v[0] for s, v in WOOD_SLOTS.items() if s != 'vt3-stair-oak'}, **{s: v[0] for s, v in CLOTH_SLOTS.items()},
             **{s: v[0] for s, v in PLAIN_SLOTS.items()}, **{s: v[0] for s, v in RUG_SLOTS.items()}}
    to_slot = {old: slot for slot, old in slots.items()}
    curtains = {v[0]: s for s, v in CURTAIN_SLOTS.items()}
    everything = scene['nodes'] + [n for g in scene['finishOptions'] for o in g['options'] for n in o.get('nodes', [])]
    for n in everything:
        if n.get('finishGroup') in ('beds', 'wardrobes', 'bed', 'art') and n.get('finishValue') in ('original', 'cane'):
            continue  # the previous design keeps its own materials whatever the timber or fabric tone
        mat = n['material']
        if n['role'] == 'curtain' and mat in curtains:
            n['material'] = 'vt3-cur-north' if n['owner'].startswith('drawing_room/north-curtain') else curtains[mat]
        elif mat == ROSE and n['role'] == 'decor' and '/art' not in n['owner']:
            n['material'] = 'vt3-petal'
        elif mat in to_slot:
            n['material'] = to_slot[mat]

    def swaps(table):
        return {theme: {slot: (spec[0] if theme == 'original' else slot if theme == 'olive' else f'{slot}-{theme}') for slot, spec in table.items()} for theme in THEMES}

    def group(ident, label, table, options):
        maps = swaps(table)
        scene['finishOptions'].append(dict(id=ident, label=label, default='olive', options=[
            dict(id=t, label=title, color=colour, materialMap=maps[t]) for t, title, colour in options]))

    group('woods', 'Timber tone', WOOD_SLOTS, (('olive', 'Natural oak', '#a88b6b'), ('cream', 'Light oak', '#c8b194'), ('sage', 'Walnut', '#755b47'), ('original', 'Burma teak (previous)', '#8b5f3a')))
    group('fabrics', 'Sofas, rugs & ceramics', {**CLOTH_SLOTS, **RUG_SLOTS, **PLAIN_SLOTS},
          (('olive', 'Olive & ivory linen', '#7d815d'), ('cream', 'Sand & cream linen', '#cfc1a8'), ('sage', 'Soft sage linen', '#93a189'), ('original', 'Sage, rose & peacock (previous)', '#1b5b5e')))
    group('curtains', 'Curtains', CURTAIN_SLOTS, (('olive', 'Pale olive & oat', '#a3a382'), ('cream', 'Oat linen', '#d8c9ae'), ('sage', 'Pale sage', '#a9b39f'), ('original', 'Sage & rose (previous)', '#bf776a')))
    scene['finishOptions'].append(dict(id='windows_theme', label='Glass doors & windows', default='olive', options=[
        dict(id=key, label=spec['label'], color=spec['color'], materialMap={
            MAT_WIN_FRAME: f'vt3-win-{key}', MAT_WIN_MULLION: f'vt3-win-{key}-deep',
            MAT_SLIDER_FRAME: f'vt3-win-{key}-deep', MAT_ACCENT_TRIM: f'vt3-win-{key}-trim',
            IRON: IRON if key in IRON_TONES else 'vt3-iron-previous',
            CHARCOAL: CHARCOAL if key in IRON_TONES else 'vt3-charcoal-previous',
            'vt3-column-stone': 'vt3-column-stone' if key in IRON_TONES else 'vt3-charcoal-previous'})
        for key, spec in WINDOWS.items()]))
    # Ironwork (pergola frame, fittings) follows the joinery: a warm bronze, or the earlier slate.
    # Verandah and terrace columns stand on honed stone bases and caps with those same joinery colours.
    scene['materials']['vt3-column-stone'] = dict(kind='stone', texture='stone', color='#cfc0a4', alt='#b9a888', roughness=0.62, normal=0.16, seed=137)
    for n in scene['nodes']:
        if n['role'] == 'post' and n['material'] == CHARCOAL:
            n['material'] = 'vt3-column-stone'
    for slot, previous in ((IRON, 'vt3-iron-previous'), (CHARCOAL, 'vt3-charcoal-previous')):
        scene['materials'][previous] = dict(scene['materials'][slot])
        scene['materials'][slot] = dict(scene['materials'][slot], color='#4a4334', metallic=0.12, roughness=0.60)
    # Skirting boards are painted to match the plaster; the shared grey picked up the sky.
    scene['materials']['skirting'] = dict(color='#f2ebdc', roughness=0.56)

    # Lime plaster, inside and out. The earlier whitewash stays one of the choices.
    plaster = {src: dict(scene['materials'][src]) for src in WALL_SLOTS if src in scene['materials']}
    for theme, (_, colour, alt) in WALLS.items():
        for src, base in plaster.items():
            scene['materials'][src if theme == 'olive' else f'{src}-{theme}'] = dict(base, **({} if theme == 'original' else dict(color=colour, alt=alt)))
    scene['finishOptions'].append(dict(id='walls', label='Wall plaster', default='olive', options=[
        dict(id=theme, label=title, color=colour, materialMap={src: src if theme == 'olive' else f'{src}-{theme}' for src in plaster})
        for theme, (title, colour, _) in WALLS.items()]))
    # The source names themselves carry the default colours.
    for src, part in ((MAT_WIN_FRAME, ''), (MAT_WIN_MULLION, '-deep'), (MAT_SLIDER_FRAME, '-deep'), (MAT_ACCENT_TRIM, '-trim')):
        scene['materials'][src] = dict(scene['materials'][f'vt3-win-olive{part}'])
    order = ['beds', 'fabrics', 'woods', 'curtains', 'walls', 'windows_theme', 'lounge', 'floors', 'cabinets', 'platform', 'island', 'wardrobes', 'art', 'bed', 'porch']
    scene['finishOptions'].sort(key=lambda g: order.index(g['id']))
    scene['finishPresets'] = [dict(id=t, label=THEME_LABELS[t], colors=THEME_SWATCHES[t]) for t in THEMES]
