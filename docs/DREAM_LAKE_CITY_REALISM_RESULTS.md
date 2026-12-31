# Dream Lake City: realism, physics and performance results

Branch `feat/dream-lake-city-realism`, started from `development-next` at `cce3683`. The specification is
[DREAM_LAKE_CITY_REALISM_HANDOVER.md](DREAM_LAKE_CITY_REALISM_HANDOVER.md).

Everything below was measured on a machine **without a graphics card** (4 CPU cores, 16 GB, Chromium drawing in
software with SwiftShader). Counts, memory and program numbers carry over to a real GPU. Frame times do not: 60 frames
a second, the 16.7 ms P95 and the cold start still have to be measured on real hardware.

## What changed

### Lakes and boats
- Boats move by momentum in fixed steps, so the same course comes out at 30, 60 and 120 frames a second.
- A 96 m grid of real waves follows the visitor. Hulls, oars, birds, fish, rain and fountains all press into it. A
  turning boat leaves a curved wake that travels on, runs ashore, comes back weaker and fades.
- Moored boats, swans, lanterns, lilies and floating leaves rock when a crest reaches them, not before.
- The rower faces the stern and pulls feathering oars that splash, trail and drip. The launch has a wheel to steer.
- The surface is drawn from a wind spectrum. Reflections follow the bent ray, light nets move over the bed, the shore
  stays wet, and each basin has its own waves and colour.
- The ground gets wet slowly and takes about a minute and a half to dry, puddles last.
- Hull rush, engine, rowlocks, blades and drips have their own sounds, driven by the physics.

### People
- Feet stay planted, with heel strike, roll and release. Eyes move before the head. Everybody blinks in their own time.
- Umbrellas open in the rain, cloth follows the same gusts as the trees, and wet clothes darken.
- Residents have lips, lashes, brows, hairlines, combed hair and beards of single hairs. Hands hang with the fingers
  together, at rest against the thigh.
- Sitting down goes back to the backrest, with one foot after the other stepping in.
- Identities, dress and the treatment of devotional figures are unchanged.

### City
- The snow range has carved gullies, and snow slides off steep rock. A forest of standing firs covers the slopes.
- Rain falls from a closed sky. Winter evenings reach blue hour. The aurora stands behind the mountains.
- One gust crosses the city and is felt in turn by grass, flowers, shrubs, crowns and the lake.
- Lamps cross-fade as you walk. Every lit window belongs to a room. Benches and columns sit in their own soft shade.
- Bark has real relief at arm's length, bamboo has joints, villas have stone floors, and the Hokkaido hill is planted
  with real flowers in rows.
- Trees keep their shadows. Before, the shadow map was often drawn while the leaves were hidden, so a jump or a walk
  beside the water left the ground bare. Crowns seen from below are green, and fir boughs look like fir.
- An offline copy now has the same light as a served one. Before, it was pale and hazy.
- Every room gets its own light. This one is shared: before, each room after the first was mixed with the room visited
  before it, in all samples, and often turned blue. The first room looks exactly as it did.

## Before and after

Same views, same clock, same machine; the untouched build is on the left (above in the picture of the faces).

![Lakes and boats](dream-lake-city-realism/lakes.jpg)
![City and plants](dream-lake-city-realism/city.jpg)
![People](dream-lake-city-realism/people.jpg)

## Measurements

Acceptance gate, `scripts/check_dream_lake_city.mjs --frames 10 --captures --software`, both builds in full, one run each,
with no other browser running: 20 tour stops, 6 rides, 16 homes, 3 loads. 31 December 2026, 1280 × 800, quality
`high` from start to end.

Machine: 4 virtual cores (Intel Xeon 2.30 GHz), 16 GB, no graphics card, Chromium 158 with ANGLE on SwiftShader. The
specification asks for 90 frames a stop. A software frame takes two to four seconds, so 10 were taken.

| Gate | Limit | Before `cce3683` | After `de3f83b` |
| --- | ---: | ---: | ---: |
| Worst main-pass draws (median of the frames at a stop) | < 300 | **304, fails** | **291, passes** |
| Peak WebGL memory | < 512 MB | 508.4 MB, passes | 470.4 MB, passes |
| Shader compiles after boot | 0 | 0, passes | 0, passes |
| Geometries over three loads | no growth | **367, 418, 420, fails** | **364, 355, 355, passes** |
| Textures over three loads | no growth | 333, 306, 306 | 331, 303, 303 |
| Page elements over three loads | no growth | 2239, 2230, 2230 | 2239, 2230, 2230 |
| Console and page errors | 0 | 0, passes | 0, passes |
| Offline file opens, all six rides start | yes | passes | passes |
| First frame under 4 s | 4 s | not judged in software (130.8 s) | not judged in software (112.2 s) |
| P95 frame time | 16.7 ms | not judged in software | not judged in software |

| Over all 42 stops, homes and rides | Before | After |
| --- | ---: | ---: |
| Main-pass draws, median | 172 | 137.5 |
| Draws in all passes, median | 373 | 278 |
| Draws in all passes, worst | 661 | 565 |
| Memory after boot | 463.0 MB | 408.8 MB |

**What did not get better**

- The tram ride has a few more draws than before, 275 against 268. It is the only place that rose.
- The gate takes the median of the frames. While you move, the sun's shadows are redrawn every third frame, and such a
  frame can go over 300. Walking at Neel Mahal, 4 directions of 180 frames each (`d1be03a`; the draws did not change since):

  | Main-pass draws | Before | After |
  | --- | ---: | ---: |
  | Median, worst direction | 302 | 288 |
  | Frames above 300, worst direction | 176 of 180 | 60 of 180 |
  | Highest single frame | 339 | **419** |
  | Highest single frame, all passes | 678 | 687 |

  The highest frame did not get cheaper. Before, some shadow redraws ran outside the main pass and were not counted
  there. Now all of them run inside it.
- Drawing takes a little longer in software at the homes. Measured in turn, before, after, before, after, 20 frames each:

  | Median frame, ms | Before `cce3683` | After `d1be03a` | Change |
  | --- | ---: | ---: | ---: |
  | Home on the west lake | 2,521 and 2,580 | 2,651 and 2,673 | +4 % |
  | Home in the north-west | 2,644 and 2,680 | 2,844 and 2,856 | +7 % |
  | Bicycle | 2,285 and 2,309 | 2,336 and 2,301 | +1 % |
  | Boat | 2,011 and 2,071 | 2,923 and 2,249 | +9 % to +45 % |

  Two pairs are not many, and the boat was measured before the wake fix below. The gate cannot settle it: its mean P95 against
  `cce3683` came out at +1 % on the tour, +15 % at the homes and +21 % on the rides for `d1be03a`, and at -2 %, -2 % and
  +9 % for `de3f83b`, which differs only in the wake code. Software drawing also says little about a graphics card.

**Program time per frame**

What the script needs for one frame, without drawing, on this machine (median; 60 frames a second leave 16.7 ms for
everything). A graphics card does not help with this part, so it matters on every computer.

| | Before `cce3683` | After |
| --- | ---: | ---: |
| Sailing, city update only | 0.7 to 1.2 ms | 1.2 to 1.8 ms |
| Boat, whole frame, wake faded | 10.9 and 11.0 ms | 6.3 and 6.1 ms |
| Home in the north-west, whole frame | 7.5 and 8.0 ms | 3.9 and 3.6 ms |

The first row was measured on the final code. The other two are from `d1be03a`, before the wake fix, where a fresh wake cost
up to 19.7 ms a frame: every wave under every moored boat walked the lake's outline. It now looks the bank up in a map. At
873 places in the waves the boats rock as before, but for five that differ by more than half a millimetre, 6 mm at most.

**A visit of 15.7 minutes**

Eight round trips through the city, counted after each at the same spot. The draw calls were switched off, because with them
the session takes over an hour here. Uploads were real. The build was `d1be03a`.

| | Before, round 1 to 8 | After, round 1 to 8 |
| --- | ---: | ---: |
| Geometries | 363, 366, 363, 364, 364, 369, 364, 369 | 351, 355, 351, 352, 350, 357, 352, 357 |
| Textures | 331 throughout | 329 throughout |
| Shader programs | 335 throughout | 334 throughout |
| WebGL memory | 425.8 to 427.6 MB | 401.1 to 402.9 MB |

Nothing piles up. The geometries go up and down as residents come near and leave. From the second round on, every one of
them had been on the card before, and none was newly made.

### Package size

| File | Before | After | Change |
| --- | ---: | ---: | ---: |
| `web/viewer.js` | 12,700,141 B | 12,874,782 B | +1.4 % |
| Dream Lake City, `preview.html` | 25,516,960 B | 25,691,601 B | +0.7 % |
| Dream Lake City, ZIP | 17,661,821 B | 17,729,225 B | +0.4 % |
| Shri Krishna's World, `preview.html` | 15,659,837 B | 15,834,478 B | +1.1 % |
| Shri Krishna's World, ZIP | 8,975,267 B | 9,041,535 B | +0.7 % |

The growth is code: 175 kB for the wave grid, boats, range, plants, gait and faces. No package, picture, model or sound
file was added.


## Tests

| Suite | Result |
| --- | --- |
| Viewer (`node --test`, 33 files) | 372 passed, 0 failed |
| Python, six sample and world files | 99 passed, 1 failed |
| `check_gokul_vrindavan_dwarka.mjs --slug dream-lake-city`, 6 views | passes: at most 239 draws, 471.8 MB, no late compiles, no errors |
| `check_gokul_vrindavan_dwarka.mjs`, Shri Krishna's World, 18 views | passes: at most 152 draws, 333.5 MB, no late compiles, no errors |
| `verify_bungalow_lake_city_golden_mile.mjs --frames 10 --skip-proof`, on a copy with the new viewer | 11 of 15 gates pass, the same 11 as with the old viewer. The other four are times that software drawing cannot meet. Boarding, docking and the scooter work. It does not try the tram or a boat trip |

The one failure, `test_villa_amaltas.py::test_west_midrow_and_native_editable_project`, is not from this branch: it fails
in the same way on the untouched `cce3683` when it runs on Linux, because the geometry library starts an outline at
another corner than it does on macOS. The test was left as it is.

The Bungalow Lake City and Shri Krishna's World runs are on the final code `de3f83b`. The six story views inside Dream Lake
City ran on `d1be03a`, before the wake fix.

No existing test was relaxed. Two were changed: the snow range's program has a new name and four more guards, and the
world's disposal test now also checks that no geometry outlives it. `npm test` now runs the files in `src/lake-city` too.


## Limits

**To check on a real GPU**

- 60 frames a second, P95 at or under 16.7 ms, the first frame under 4 seconds, and the 30 frame power saver.
- The Metal and Apple Silicon fixes. Their code is untouched, but nothing here ran on a Mac.
- Fine edges of hair, beards and needles, and the sparkle of the water in motion.
- Sound. The boat sounds are tested as numbers, not heard.
- Frame time over a long visit. The 15 minute session was measured for memory only, with the drawing switched off.

**Other projects**

- The preview files of Villa Amaltas, Bungalow Lake City and the other samples are not rebuilt. They still carry the
  viewer they were made with.
- With the new viewer put into copies, Villa Amaltas and Bungalow Lake City open without errors, and so does Shri
  Krishna's World as committed. One opening and one walking view of each were compared with the old viewer. The views match
  except for one thing: a swan in Bungalow Lake City now trails a V instead of sitting in fixed rings. Lakes and boats share
  their code between the cities, so Bungalow Lake City gets the new boats and wakes once it is rebuilt.

  | Memory after opening | Before | After |
  | --- | ---: | ---: |
  | Villa Amaltas | 743.3 MB | 720.5 MB |
  | Bungalow Lake City | 475.2 MB | 439.2 MB |
  | Shri Krishna's World | 352.6 MB | 302.5 MB |

**Known weak spots**

- Faces are not photographs. Hair tips look angular from very near, some noses are pointed from the side, and skin turns
  orange in winter light.
- Villa walls are plain and the pictures on them are blank.
- An offline copy does not load the villas' interiors, as before. Serve the folder to walk into them.
- The cricket oval stays green in winter.
- While you move, single frames can have more than 300 draws, see Measurements.
- The aurora night seen from the air is almost black, as before.


## See it

```sh
git lfs pull
python -m http.server 8765 --bind 127.0.0.1 --directory examples/gallery
```

Open `http://127.0.0.1:8765/dream-lake-city/preview.html`. The file also opens by itself, without a server.

1. **Riva pier, clear day.** Take the launch out, hold a turn for a few seconds, stop, and watch the wake go by.
2. **The rowboat, near the lilies.** Pull a few strokes, then let it glide.
3. **Lakeside bench.** Sit down while the wind picks up, and wait for the gust to reach the water.
4. **Swiss street in the rain.** Umbrellas open and the paving darkens. Switch to clear and watch it dry.
5. **Yamuna ghat at the evening aarti.** Lamps and steps in the water.
6. **Bamboo grove and Hokkaido hill.** Walk close to the plants.
7. **Winter evening and aurora.** From the lake heart, looking to the mountains.
8. **Villa Azure.** Walk in from the lake terrace.
