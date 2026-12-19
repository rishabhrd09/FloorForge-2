# Villa Tirumala walkthroughs

From the repository root, run the following to regenerate the two films and their covers in `output/villa-tirumala/`. These commands replace the corresponding exports. The source model is read from `examples/gallery/villa-tirumala/scene.json`. Lighting, doors and the camera are animated in memory.

```sh
set -e
for edit in short tour
do
  node scripts/villa_tirumala_film/render.mjs "$edit"
  .venv/bin/python scripts/villa_tirumala_film/music.py "$edit"
  .venv/bin/python scripts/villa_tirumala_film/finish.py "$edit"
done
```

The renderer uses Node, Playwright, the local `web/viewer.js` build, and Google Chrome with Metal, WebGL and H.264 WebCodecs support on macOS. FFmpeg and ffprobe must be on the path. The score uses NumPy, SciPy and the locally installed Logic Steinway Piano 2, GarageBand String Ensemble and Apple Prince Hall One impulse response. See `music.py` for the instrument paths.

## Changing a shot

Edit camera keys and door cues in `timeline.mjs` and animated typography in `titles.mjs`. Times are in seconds. Keep the two timelines at 60 and 120 seconds. Update the musical cues and chapter notes when moving a scene.

```sh
node scripts/villa_tirumala_film/render.mjs tour --proof=5 --only=care,room,outside
```

This produces five small preview frames per shot under `tmp/villa-tirumala/tour/`. Render linked shots in order together so they share exposure. For a full export, omit both flags. Use `--resume` only when resuming an interrupted render with unchanged inputs.

`finish.py` assembles the native 30 fps video with 48 kHz stereo audio, checks frame timestamps and duration, then decodes the complete export. Inspect `tmp/villa-tirumala/short-decode.log` and `tour-decode.log` for freeze, black frame and loudness measurements.
