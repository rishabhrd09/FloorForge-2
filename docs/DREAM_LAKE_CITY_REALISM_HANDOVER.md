# Dream Lake City | The living lake

## Assignment for the remote engineering team

Build and deliver a substantial realism and performance upgrade to **Dream Lake City** in FloorForge. Work in the running, interactive 3D world. Take ownership of implementation, visual direction, profiling, testing, packaging and handover. Start by reproducing the current experience. Finish with an explorable build and evidence that the new experience is better in motion on ordinary hardware.

| Starting point | Value |
|---|---|
| Repository | [rishabhrd09/FloorForge-2](https://github.com/rishabhrd09/FloorForge-2) |
| Base branch | `development-next` |
| Application baseline before this brief | `aadcdcf5a0ec4f9edc81c42e066b6065d7eeaa01` |
| Suggested working branch | `feat/dream-lake-city-realism` |
| Target sample | `examples/gallery/dream-lake-city/` |
| Runtime | Three.js / WebGL2, offline HTML and local HTTP studio |

Fetch `origin/development-next` and create a separate feature branch from its latest tip. Record the starting commit and preserve any work added since the application baseline above. Use Git LFS for the repository's binary assets. Verify they resolve to real files before measuring or exporting. Keep the integration branch intact.

## The experience to aim for

Stand at Sakura Pier just after sunrise. Through a gap between two boards you see a wet stone under the water. Tilt towards the horizon and the stones disappear beneath the reflected mountain. A gust reaches the open water first. The sheltered strip behind the pier stays almost still. A rower dips one blade and turns. The disturbed water marks where the blade **was**. Seconds later a small wave reaches the steps, rocks a moored boat and leaves a darker edge on the stone. An elderly couple pauses to let you pass. One glances towards the sound, shifts weight and resumes walking.

Return in the monsoon, then at blue hour. The same place should feel recognisable under different light. The brightest reflections belong to actual lamps and gaps in the sky. People move under cover, fabric darkens gradually, and drops from an eave disturb a puddle. In each scene, a few connected details should explain what just happened. Keep the existing quiet blend of Indian royal architecture, Braj gardens and alpine lake towns.

**Order of work** — first make one continuous pier-to-boat journey convincing and smooth. Carry the successful changes across the water network. Then improve characters, the inhabited city and the remaining modes. Measure cost during every stage. If an effect is too expensive, simplify its implementation while keeping the important visible response.

## 1. Establish the baseline

Read `examples/gallery/dream-lake-city/DESIGN_GUIDE.md`, the scene's `lakeCityWorld` data, `scripts/build_dream_lake_city.py` and `scripts/check_dream_lake_city.mjs`. Inspect the live scene at eye height, from a moving boat and from above. Record the five most obvious breaks in realism and the three largest performance costs. Separate reproduced defects from hypotheses.

Capture the unchanged build before editing. Use identical camera transforms, time, weather, seed, animation time, viewport, device pixel ratio and quality settings for the final comparison. Save raw evidence outside tracked gallery assets. Include normal gameplay with controls visible and clean, ungraded captures. A still image cannot demonstrate wake motion, eye contact, foot sliding or frame pacing.

### Where to work

Paths below are relative to `web/viewer/src/` unless shown from the repository root.

| Area | Start here |
|---|---|
| World and lifecycle | `index.js`, `lake-city/index.js`, `dream-city/index.js`, `floorforge/dream_lake_city_layout.py` |
| Lake surface, terrain and craft | `lake-city/water.js`, `physics.js`, `boats.js`, `terrain.js`, `bridges-props.js` in the same folder |
| Ponds, jharna and fountains | `dream-city/vrindavan-water.js`, `vrindavan-flow.js`, `vrindavan-sanctuary.js` |
| Player and residents | `bungalow-live/avatar.js`, `lake-city/avatar-look.js`, `foot-planter.js`, `people-kit.js`, `realism.js`, `dream-city/cast.js`, `cast-head.js` |
| Other people and wildlife | `lake-city/life.js`, `diwali-avatars.js`, `dream-city/vrindavan-avatars.js`, `vrindavan-motion.js`, `vrindavan-lod.js`, `story-figures.js`, `cricket-players.js` |
| Lighting and materials | `environment.js`, `lake-city/atmosphere.js`, `pbr.js`, `sun-shadow-cache.js`, `dream-city/real-surfaces.js`, `interior-lamps.js`, `veg-*.js` |
| Cost and cleanup | `lake-city/pass-scheduler.js`, `draw-merge.js`, `geometry-quantize.js`, `compressed-textures.js`, `assets.js`, plus DreamCity culling and residency |

Preserve the module lifecycle and coordinate convention. Plan coordinates in metres map to Three.js as `(east, up, -north)` through `s2t`. Gate Dream-specific behaviour on `scene.lakeCityWorld.dream.enabled`. Shared modules also serve Bungalow Lake City and Shri Krishna's World. Avoid extra allocations, shader variants or behaviour changes in those projects when Dream is inactive.

## 2. Give the lake first priority

### Surface and light

The current engine already has four Gerstner waves, a moving 256 × 256 ripple field spanning 96 m, planar reflections, depth-based refraction, absorption, caustics, rain and ice. Profile those paths and improve them in place. The nearby Braj water has a separate fine-scale field. Identify which surface owns each disturbance to avoid duplicate splashes, seams and extra full-screen passes.

- **Read the water at three distances.** Across the lake, use broad variations in wind exposure and reflected sky. In the middle distance, let gusts travel over the surface and break up the reflection. Near the camera, resolve fine capillary ripples, small crossing rings and contact with wood, rock and leaves. Filter fine normals and glints by pixel footprint so distant water remains calm during a pan.
- **Keep reflection and transmission physically coherent.** At a low angle the sky and skyline dominate. Looking down into the shallows reveals submerged stones, roots and fish. Use actual depth and optical path length, restrained scattering and a consistent sun direction. Keep caustics on lit submerged surfaces. Test shallow angles, off-screen objects, foreground occlusion, bridge undersides, dock posts, camera cuts and changing water levels for halos, missing reflections and ghost images.
- **Give each basin its own geography.** Aim for sheltered, clear margins on Lago Sereno, longer wind streaks on Thun, warm stone and ghat reflections on Brienz–Bhojtal, and a quieter evening mirror on Surya Sarovar. Let the Aare channels carry sediment and ripples downstream. Respect the existing channel directions and individual pond elevations. Derive variation from depth, flow, shelter, weather and bed material. Avoid uniform colour overlays.
- **Make contact convincing.** Wet stone darkens towards the waterline. A receding wave leaves a narrow sheen. Reeds bend at their stems. Lily pads float, tilt and settle. Give rough banks, steps, retaining walls and timber piles different contact patterns. Reserve foam for actual agitation. Keep sheltered lakes free of continuous ocean surf. Use a small, shared bank mask or distance field if profiling supports it.

### Boats and local physics

In `lake-city/boats.js`, inspect the active craft's `RingGeometry` wake, the `_rippleTick % 2` emission and repeated oar impulses during the dip phase. Compare their output at different frame rates. Preserve the existing three-point buoyancy and the CPU/GPU wave agreement.

1. Leave a finite, world-space history behind a turning boat. Space samples by distance travelled and elapsed simulation time. Derive bow displacement, diverging waves, stern turbulence, decay and width from craft, speed, turn and depth. At rest, let the old wake travel and decay independently. Reverse and docking must behave plausibly. Clear or reseed the trail on fast travel.
2. The rowboat should surge gently with each pull. Find blade entry, submerged sweep and exit from the animated blade position relative to the sampled surface. Emit one entry disturbance per crossing, a bounded trail through the stroke and a few exit drops. The motor launch should have a distinct bow rise, bank and settling wake. Keep hands, seats and the camera attached without making the viewer seasick.
3. Couple nearby floating objects to local disturbances where affordable. Propagate a boat wave towards the bank with a visible delay. Let it attenuate against stones or reflect weakly from steps. Suppress impulses through dry land, islands and solid ice. Use the same contact event to drive nearby sound and visuals. Respect mute and reduced-motion preferences.
4. Use bounded fixed time steps, stable damping, interpolation, finite-value guards and a hard catch-up limit. Check the numerical stability of any grid solver against its cell size, wave speed and time step. Reuse buffers. Avoid GPU readback in the frame loop. No city-wide fluid solver is required.
5. Extend the same logic to fish turns, swan wakes, rain rings, waterfall impact, fountain spray and floating diyas where visible. Let gravity, surface contact and wind determine their motion. Keep winter freeze, thaw, boat restrictions and pond interactions consistent.

**Proof** — replay a seeded route at 30, 60 and 120 updates per second, including a turn, stop, reverse, docking, one long frame and a teleport. Compare path length, oar-entry count, wake lifetime, displacement and settling. Define numerical tolerances before tuning. Check the rendered surface against the CPU sampling function at known points. Show the curved wake after the boat has moved away.

## 3. Make every character feel present

Inventory the playable avatar, the 14 named residents, service roles, festival figures, Vrindavan and Gokul residents, story figures and sports players. Document the renderer, rig, level of detail and affected modes for each. Improve shared foundations first. Retain individual identity, age, skin tone, clothing, dignified cultural details and the intentional art direction of the devotional and story scenes.

- **Face and gaze.** Prioritise eyelid contact, believable iris depth, tear-line highlights, soft skin response, ears, hairline, neck and hand continuity. Eyes acquire a target before the head and shoulders follow. Vary blinks, breathing, attention and resting poses with seeded timing. Check side profiles and backlight. Avoid a uniform glossy finish or pupils that follow the camera.
- **Body mechanics.** Show anticipation, acceleration, deceleration and weight passing through the supporting foot. Refine heel strike, toe release, pelvis height, stair clearance, turns in place and hand contact. Check sitting, standing, carrying chai, rowing, scooter grips, bicycle pedals and boarding. Preserve foot planting and use `getRealismTelemetry()` to compare foot drift, sole error, stance coverage, root jumps and camera obstruction.
- **Materials and motion.** Let cotton, wool, silk, leather and hair react differently. Use bounded secondary motion and bend-driven folds. In rain, exposed shoulders wet before sheltered areas. Under a canopy the soaking rate falls and drying takes time. Keep fingers out of cups and fabric clear of seats.
- **Life around the player.** Let a couple yield naturally on a narrow path, a gardener turn towards a passable route, and a bird react to a nearby footfall. Add small pauses and varied rhythms. Preserve the low population. Check cows, calves, peacocks, waterbirds and fish for believable scale, contact, direction changes and group spacing.
- **Cost and compatibility.** Keep the existing shared programs, merged resident draws, distance-based animation rates and visibility controls. Culled figures must release avoidable work. The Avatars toggle must still remove the controlled living layer's draws and updates. Preserve the Apple Silicon Metal fixes. Guard shader powers, divisions and normalisation against invalid inputs. Use original or appropriately licensed assets with documented provenance. Modify generators where necessary instead of hand-editing generated mesh arrays.

## 4. Carry the quality through the city

Walk from the lakeshore through the café, palace, temple precinct, market, gardens, homes and back out onto the street. Inspect the skyline, eye-level view and hand-sized details on each route.

- Ground buildings with contact shadows, believable thresholds and drainage. Use small bevels at silhouette edges, consistent material scale, directional wood grain, stone joints, polished stair wear and restrained roughness variation. Keep glazing transparent at useful angles. Preserve all 16 home entries, their layouts, furnishings, openings and accessible floors.
- Make the sun, clouds, reflected sky, interior light and weather agree. Protect bright clouds, white stone, faces and dark interiors during transitions. At night let lamps illuminate nearby surfaces with plausible falloff and reflections. Keep the lake dark between light sources.
- Connect grass, branches, flower heads, flags, clothing and lake ripples to the same gust with different lag and stiffness. Vary planting by moisture, sun and terrain. Keep walkways clear. Check distant trees for shimmer and obvious repetition.
- Give wheels, suspension, pedals, tram stops and vehicle transitions believable contact and inertia. Preserve collisions, navigation, seating, quests, fast travel, cricket, photo mode and Cinema Studio. Keep the family-friendly character of the city. Retain existing audio controls and use pooled, local environmental sounds where they improve spatial cues.

## 5. Spend memory and frame time deliberately

Use the existing Standard, Ultra and power-saver controls. The main improvement must be visible on **Standard**. Keep power saver at its existing 30 FPS cap with simulation speed unchanged. Ultra can increase detail on capable devices. Keep the application usable without an external network or specialised GPU features.

| Metric | Existing Dream Lake City acceptance target |
|---|---|
| Cold first frame on real GPU | Under 4 seconds, aim for under 3 |
| Worst measured p95 frame time on real GPU | At most 16.7 ms in the standard gate |
| Main-pass draw calls | Under 300, also report total draws across all passes |
| Peak measured WebGL allocation | Under 512 MB |
| Shader compiles after warm-up | Zero through the tested tour, homes and rides |
| Reliability | Zero console and page errors, all rides entered, no resource growth across scene reloads |

These are targets. Measure the real starting values. If a target already fails, show the original deficit, reduce it and report any remaining gap. Preserve gate thresholds, coverage and measurement conditions. Label software-rendered timings and missing counters as unverified for hardware claims.

- Profile CPU work, GPU time where supported, fill rate, bandwidth, uploads, all render passes, JS heap and long tasks independently. Report p50, p95, p99, worst hitch, frames over 50 ms and over 100 ms, and the actual render resolution. Separate initial load, first interaction and sustained use.
- Use the existing pass scheduler to prevent heavy reflections and shadow updates bunching into one frame. Reuse colour and depth safely. Limit reflection resolution by visible water area. Invalidate after major camera, weather or lighting changes. Check rapid turns for stale imagery.
- Prefer pooled typed arrays, instancing, shared atlases, reusable shader programs, spatial culling and bounded caches. Profile before adding texture maps or passes. Cull distant work using projected size and hysteresis. Budget transparent overdraw. Dispose of targets, textures, skeletons, workers, listeners and audio nodes on scene exit.
- On slower machines reduce distant update frequency, reflection cost and fine secondary effects first. Use sustained pressure and a slower recovery threshold to prevent oscillation. Preserve silhouettes, near-field contact, navigation, readable faces and input responsiveness. Test a real integrated GPU when available.
- Keep the package lean. At the pinned checkout `web/viewer.js` is 12,700,141 bytes, Dream's `preview.html` is 25,516,960 bytes and its export ZIP is 17,661,821 bytes. Aim for flat or smaller downloads. Explain any growth in bytes and demonstrated visual benefit. Measure decoded memory separately. Keep large videos, temporary captures, caches and duplicate assets out of Git.

## 6. Make improvement easy to judge

Use these existing preset IDs as starting views. Save exact camera settings for additional close-ups. Verify every requested preset actually loaded. Record short, matched motion sequences for the first three rows and the character test.

| Route | What to demonstrate |
|---|---|
| `crystal_pebble_cove` → `lakefront_reflection` | Tilt from submerged stone to reflected peak. Inspect the waterline while walking sideways. |
| `dream_promenade_boat_club` → open water → pier | Row, cross the previous wake, turn the launch, coast, reverse and dock. Show the bank response. |
| `aare_river_interlaken` → `dream_thun_lake_gardens` | Current direction, confluence, leeward calm, wind fronts and a moving bridge view. |
| `dream_yamuna_ghat_aarti`, `dream_mandir_kund_mirror`, `dream_raj_niwas_lanterns` | Evening steps, reflected architecture, drifting lamps and ripples under mixed lighting. |
| `interlaken_koi_waterfall`, `dream_krishna_gyan` | Fish depth, spray, impact, wet rock and fountain continuity. |
| `dream_neel_verandah`, `dream_gokul_living_courtyard` | Close face, profile, hand contact, walk, pause, turn, sit, stand, rain and shelter. |
| `twin_lakes_interlaken_aerial`, `dream_city_panorama` | Distant stability, district transitions, shadow refresh and vegetation detail changes. |

Run a continuous 15-minute session with weather and tier switches, indoor/outdoor transitions, repeated boarding, fast travel, background/resume and scene reloads. Check for creep in memory, missing resources, stuck controls, NaNs, long pauses, stale reflections and dramatic exposure shifts. Include a small-window or high-DPI case. Keep raw clips outside the commit.

## 7. Build, test and package

Use an activated Python 3.11–3.13 environment, Node 22 or later, Git LFS, Playwright and Chromium. Run from the repository root. If Playwright is already provisioned, point `PLAYWRIGHT_PATH` at its absolute `index.mjs` path. Otherwise follow the repository CI setup with `npm install --no-save --package-lock=false playwright@1.62.1` at the root and `npx playwright install chromium`. Capture the baseline gate before the first rebuild and use a different output directory afterwards.

```sh
git lfs pull
npm --prefix web/viewer ci
python -m pip install -r requirements-dev.lock.txt
python scripts/build_dream_lake_city.py --check
node scripts/check_dream_lake_city.mjs --frames 90 --captures --out tmp/dream-realism/before
```

For a direct manual review, run `python -m http.server 8765 --bind 127.0.0.1 --directory examples/gallery` on an available local port and open `http://127.0.0.1:8765/dream-lake-city/preview.html`. Also open the sample through FloorForge's gallery. The automated gate captures its own tour. Add a small reproducible camera and input replay for the extra lake and character shots above.

Work from source. The builds for Dream Lake City and Gokul both embed the shared viewer. Refresh their previews, manifests and export ZIPs when the bundle changes. Use the native builders and inspect the resulting diff. Preserve unrelated designs, gallery order, plan hashes and the four approved flagship house packs. Keep the generated exports consistent with their manifests and remove incidental regeneration noise from the proposed changes.

```sh
npm --prefix web/viewer run build
python scripts/build_dream_lake_city.py
python scripts/build_gokul_vrindavan_dwarka.py
npm --prefix web/viewer test
python -m pytest -q tests/test_dream_lake_city.py tests/test_bungalow_lake_city.py tests/test_gokul_vrindavan_dwarka.py tests/test_sample_projects.py tests/test_villa_amaltas.py tests/test_villa_tirumala_part3.py
node scripts/check_dream_lake_city.mjs --frames 90 --captures --out tmp/dream-realism/after
node scripts/check_gokul_vrindavan_dwarka.mjs --slug dream-lake-city --out tmp/dream-realism/dream-cast.json
node scripts/check_gokul_vrindavan_dwarka.mjs --out tmp/dream-realism/gokul.json
```

Add focused regressions for the new physics, resource lifetimes and character transitions. Run normal cold and warm trials on the same host. The existing gate holds a quality setting fixed, so also test real adaptive behaviour separately. If limited to software rendering, use the supported `--software` option on the Dream gate and state exactly which checks still need a GPU. Verify both standalone offline HTML and HTTP studio mode on the final files.

## 8. Handoff

If several agents share this job, assign water and boat physics, characters and motion, environment and lighting, and performance verification to separate owners. Use one integrator for shared controllers, generated bundles, exports and final measurements. Agree on shared wind, clock, contact and coordinate conventions before editing overlapping files.

Deliver the working branch and commit SHA, launch steps, a short route through the best changes, a before/after performance table with hardware and settings, paired captures with timestamps, tests run and remaining limitations. Report what is still approximate. Include the smallest reproducible case for any missed target. A reviewer should be able to start at the pier, steer away, watch the wake reach land, return at dusk and see a more believable city without losing control or waiting through a stall.
