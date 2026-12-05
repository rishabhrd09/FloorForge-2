"""Rebuild the Bungalow Part 2 live-mode character asset end to end.

    .venv/bin/python scripts/build_bp2_avatar.py [--preview]

Steps (all offline):
  1. Blender 5.2 + MPFB: sculpt, rest-pose, dress and export the rigged character
     (scripts/bp2_avatar/build_avatar_asset.py)
  2. Paint skin albedo/roughness from the UV rasters (scripts/bp2_avatar/paint_textures.py)
  3. Pack everything into web/viewer/src/bungalow-live/avatar-asset.generated.js

Afterwards run `cd web/viewer && node build.mjs` and scripts/build_bungalow_part_2.py.

Requirements: Blender (BLENDER, default /opt/homebrew/bin/blender) and an unpacked MPFB 2.0.18
extension folder (MPFB_DIR; the folder that contains blender_manifest.toml). The extension is
copied into a private Blender user directory under the work dir, so no global Blender settings
or other projects are touched.
"""
import argparse
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ap = argparse.ArgumentParser()
ap.add_argument("--work", default=str(Path(tempfile.gettempdir()) / "bp2-avatar"))
ap.add_argument("--preview", action="store_true", help="also write diagnostic Blender renders")
args = ap.parse_args()

blender = os.environ.get("BLENDER", "/opt/homebrew/bin/blender")
mpfb = os.environ.get("MPFB_DIR")
work = Path(args.work)
user = work / "blender-user"
ext = user / "extensions" / "user_default" / "mpfb"
if not ext.exists():
    if not mpfb or not (Path(mpfb) / "blender_manifest.toml").exists():
        sys.exit("Set MPFB_DIR to an unpacked MPFB 2.0.18 extension (contains blender_manifest.toml).")
    ext.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(mpfb, ext)
out = work / "out"
out.mkdir(parents=True, exist_ok=True)
(user / "tmp").mkdir(parents=True, exist_ok=True)
env = dict(os.environ, BLENDER_USER_RESOURCES=str(user), BLENDER_USER_EXTENSIONS=str(user / "extensions"),
           TMPDIR=str(user / "tmp"))
cmd = [blender, "-b", "--python", str(ROOT / "scripts/bp2_avatar/build_avatar_asset.py"), "--", "--out", str(out)]
if args.preview:
    cmd.append("--preview")
subprocess.run(cmd, check=True, env=env)
if not (out / "avatar.bin").exists():
    sys.exit("Blender did not produce avatar.bin; see the log above.")
subprocess.run([sys.executable, str(ROOT / "scripts/bp2_avatar/paint_textures.py"), str(out)], check=True)
subprocess.run([sys.executable, str(ROOT / "scripts/bp2_avatar/pack_module.py"), str(out),
                str(ROOT / "web/viewer/src/bungalow-live/avatar-asset.generated.js")], check=True)
