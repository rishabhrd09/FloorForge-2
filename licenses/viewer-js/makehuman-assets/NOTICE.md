# MakeHuman base mesh, targets, rig and weights (Bungalow Part 2 live-mode character)

The character geometry bundled in `web/viewer/src/bungalow-live/avatar-asset.generated.js`
(and therefore in `web/viewer.js`) is derived from assets distributed with
MPFB 2.0.18 (MakeHuman Plugin For Blender, https://extensions.blender.org/add-ons/mpfb/):

- `data/3dobjs/base.obj` (hm08 base mesh, including the helper geometry used for the
  clothing shell, eyes and eyelashes)
- `data/targets/**` morph targets
- `data/rigs/standard/rig.default.json` and `weights.default.json`

Upstream licence for these assets: **CC0 1.0 Universal** (public-domain dedication), as stated in
MPFB's `LICENSE.md` / `LICENSE.ASSETS.md` and in the base mesh file header. The MPFB add-on code
itself is GPL-3.0-or-later; it is used only as an offline build tool and no MPFB code is shipped.

The mesh was re-posed, cut, re-skinned onto a 24-bone runtime skeleton, dressed and textured by
`scripts/build_bp2_avatar.py`; skin, eye, hair and fabric shading are generated procedurally by
this repository.

# MakeHuman eye texture (Dream Lake City residents' eyes)

The eye atlas embedded in `web/viewer/src/dream-city/cast-eyes.generated.js` (and therefore in `web/viewer.js`)
is derived from one file of the MakeHuman 1.x repository:

- Repository: https://github.com/makehumancommunity/makehuman (commit `a8bc2d54ff0ac92e78ff71431b1023eda42bf482`)
- File: `makehuman/data/eyes/materials/brown_eye.png` (material `makehuman/data/eyes/materials/brown.mhmat`)
- Licence: **CC0 1.0 Universal**. The material file header states "This asset was explicitly released as CC0 in
  september 2020"; the repository's `LICENSE.md` (section C, "The license for the bundled assets", which lists
  textures) and `LICENSE.ASSETS.md` (full CC0 1.0 legal code) at the same commit.

`scripts/build_dream_cast_eyes.py` crops one photographed iris (with its sclera, limbal ring and pupil) to the
people kit's eye UV layout and recolours it into five iris colours (brown, dark brown, hazel, blue, green).

# MakeHuman system assets: photographed skins and hair (Dream Lake City residents)

The face skins in `web/viewer/src/dream-city/cast-skins.generated.js` and the hair and eyelash cards (with their
alpha atlas) in `web/viewer/src/dream-city/cast-mh.generated.js` (and therefore in `web/viewer.js`) are derived
from MakeHuman's official "system assets" pack:

- URL: https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip
  (280,737,770 bytes)
- Licence: **CC0 1.0 Universal**. The pack's `packs/makehuman_system_assets.json` lists every asset with
  `"license": "CC0"` (author `makehuman_system`). Each `.mhmat` / `.mhclo` file header says "This asset was
  explicitly released as CC0 in september 2020. The license text for CC0 can be found in the root of this
  repository."

Files used:

- Skins (diffuse maps, 2048x2048, hm08 UV layout): `skins/{young,middleage,old}_{caucasian,asian}_{female,male}/`
  `*_diffuse*.png` (12 files: `young_lightskinned_{female,male}_diffuse.png`,
  `young_lightskinned_{female,male}_diffuse3.png`, `middleage_lightskinned_{female,male}_diffuse.png`,
  `middleage_lightskinned_{female,male}_diffuse2.png`, `old_lightskinned_{female,male}_diffuse.png`,
  `old_lightskinned_{female,male}_diffuse2.png`).
- Hair: `hair/{short01,short02,short04,long01,ponytail01}/` `.obj`, `.mhclo` and the diffuse texture's
  alpha channel and its greyscale luminance (the strands' light and dark; the shader colours the hair).
- Eyelashes: `eyelashes/eyelashes01/` `.obj`, `.mhclo` and the texture's alpha channel.

**Crop rule.** The skin maps are full unclothed body textures. `scripts/build_dream_cast_skins.py` decodes only the
face box of the head island (u 0.74-1.00, v 0.28-0.72) and keeps only the texels that the base mesh's head triangles
cover (it asserts that every kept texel lies above the neck); everything else becomes neutral skin. No other region
of a skin map is written to the repository, the bundle or any image. The pack's small "makehuman.org / public domain"
mark lies outside that box. In the hair textures the small "makehuman.org" mark in a tile corner is cleared from both channels.

From MPFB 2 (https://github.com/makehumancommunity/mpfb2, commit `30c159e4632ce72a6c0c6ec9650987cf432608cc`,
`LICENSE.md` section C: "Targets and modifiers ... released under CC0 1.0 Universal"), `scripts/build_dream_cast_mh.py`
also reads `src/mpfb/data/3dobjs/base.obj` (to bind cards and targets to the kit by UV) and these targets:
`macrodetails/caucasian-{female,male}-{young,child,old}`, `cheek/{l,r}-cheek-{volume-incr,volume-decr,bones-incr}`,
`chin/chin-{height-decr,width-incr,width-decr}`, `nose/nose-{scale-horiz-incr,scale-horiz-decr,volume-decr}`,
`mouth/mouth-{angles-up,lowerlip-volume-incr,upperlip-volume-incr,trans-backward}`,
`eyes/{l,r}-eye-{trans-in,scale-incr}`, `head/head-{round,oval,fat-incr}` (head vertices only).

# MakeHuman base body in classical dress (Vrindavan, Gokul and Shri Krishna's World)

The bare arms, hands, chest, calves and feet of the figures in dhoti, uttariya and lehenga
(`web/viewer/src/dream-city/vrindavan-bodies.generated.js`, and therefore `web/viewer.js`) are derived from the MPFB 2
plugin by `scripts/build_vrindavan_bodies_mh.py`:

- URL: https://files.makehumancommunity.org/plugins/mpfb2-latest.zip
- Licence: **CC0 1.0 Universal** for the data used here (`LICENSE.md` section C: base mesh, targets, rigs and weights).

Files used: `data/3dobjs/base.obj`; `data/targets/macrodetails/{caucasian,asian,african}-{male,female}-{young,child}` and
`macrodetails/universal-{male,female}-{young,child}-averagemuscle-averageweight`, for the fuller bodies of Bal Krishna,
Balram and Kishor Krishna also `{caucasian,asian}-male-baby`, `universal-male-child-averagemuscle-maxweight`,
`universal-male-baby-averagemuscle-averageweight` and `universal-male-young-maxmuscle-averageweight`; `data/rigs/standard/rig.default.json` and
`data/rigs/standard/weights.default.json`. The mesh is re-posed onto the people kit's rest pose (the
fingers bone by bone) and re-skinned to its bones.

**Crop rule.** Everything the clothes always cover is left out: no surface between the drape line at the waist and the
lower thigh, and for the women no torso at all, is written to the repository, the bundle or any image. The garments,
ornaments, hair and headgear are modelled in `web/viewer/src/dream-city/vrindavan-figures.js`.

# MakeHuman heads and faces of Vrindavan, Gokul and Shri Krishna's World

The nine heads and the five painted face tiles in `web/viewer/src/dream-city/vrindavan-heads.generated.js` (and therefore
`web/viewer.js`) are derived by `scripts/build_vrindavan_heads_mh.py` from the same MPFB 2 plugin and from MakeHuman's
system assets pack (https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip).
Both are **CC0 1.0 Universal** for the data used here.

Files used: `data/3dobjs/base.obj`; `data/rigs/standard/weights.default.json` (jaw, neck and head weights); targets of
`data/targets/` in `macrodetails/` (age, sex, build), `head/`, `eyes/`, `nose/`, `mouth/`, `cheek/`, `chin/`, `ears/` and
`expression/units/caucasian/` (eye closure and mouth corner units, turned into bone weights); and the skins
`young_caucasian_female`, `young_caucasian_female2`, `young_asian_female`, `young_asian_male`, `young_caucasian_male`,
`middleage_caucasian_male` and `old_asian_male`.

**Crop rule.** Only the face box of a skin's head island is read. It is stored as a ratio to its own mean tone, blended
between skins and repainted (brows, kajal, lips, blush); no other region of a skin map is written to the repository, the
bundle or any image, and no vertex below the base of the neck is kept.
