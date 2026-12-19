# Villa Aurelia films

Run these commands from the project root on the Mac used for the render. They use the local FloorForge viewer and the Villa Aurelia sample scene. Requirements include Node, Playwright, Chrome with hardware H.264 encoding, FFmpeg, FFprobe and the project Python environment with NumPy and SciPy.

```sh
for edit in short tour
do
  node scripts/villa_aurelia_film/render.mjs "$edit"
  .venv/bin/python scripts/villa_aurelia_film/music.py "$edit"
  .venv/bin/python scripts/villa_aurelia_film/finish.py "$edit"
done
```

The renderer looks for Playwright in the Codex runtime or the Node module path. Set PLAYWRIGHT_MODULE to a local Playwright index.mjs path to override it. Use the render option `--proof=5` for five preview frames per shot in `tmp/aurelia`. Use `--resume` for an interrupted render with an unchanged timeline. Re-render from the beginning after changing the camera or lighting because some shots share exposure and reflection probes.

The two edits have individual camera lenses and timing in timeline.mjs. The title artwork and floor markers are drawn in titles.mjs. The original arrangements in music.py include synthesized instruments and effects. The finishing pass preserves the native video frames, encodes the soundtrack, checks timestamps and decodes the finished files. The MP4s and JPG cover frames go in `output/villa-aurelia`. Running the commands again replaces those exports.
