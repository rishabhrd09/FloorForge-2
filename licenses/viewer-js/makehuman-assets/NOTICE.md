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

MakeHuman's photographed system skins (young / middleage / old skin diffuse maps) live in the separate
`makehumancommunity/makehuman-assets` repository as Git LFS objects; that repository could not be reached from the
build environment, so no skin texture from it is used.
