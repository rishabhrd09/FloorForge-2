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
