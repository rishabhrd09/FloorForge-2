# Gokul AAA realism · Phase 0: where we start

Branch `feat/gokul-aaa-realism`, started from `6c67226` (the newest commit of `feat/dream-lake-city-realism`, not merged
anywhere). Measured on 1 January 2027. Nothing in the world has been changed yet.

## 1. The Mac and its tools

| | |
| --- | --- |
| Machine | MacBook Pro, **Apple M5 Pro** (the brief says M5), 18 CPU cores, 20 GPU cores, 64 GB |
| Free disk | **31 GB. The brief asks for 300 GB.** Enough for the city, not for the videos (see section 7) |
| Blender | 5.3.1 in `~/Applications/Blender-5.3.1.app`, beside the 5.2.2 LTS that was already there |
| Cycles | Metal, GPU on, MetalRT on Auto. Test frame: **0.97 s on the GPU, 9.6 s on six CPU threads** |
| Others | Git LFS 3.8.1 (the repository's own copy), Node 24.14, FFmpeg 9.0.2, Chrome 159, Python 3.11 in its own environment |

The work lives in its own worktree, `.claude/worktrees/gokul-aaa-realism`. The main checkout, its untracked evidence files
and the FloorForge studio running from it are untouched.

## 2. The untouched build, tested

| Check | Result |
| --- | --- |
| Rebuild of `web/viewer.js` | identical to the committed file |
| Viewer tests | 372 passed, 0 failed |
| Python tests, the six files of the brief | 108 passed, 0 failed |
| World gate, 18 views, on the Apple GPU (ANGLE Metal, M5 Pro) | passes: 152 draws at most, 333.5 MB, no late compiles, no errors |

So there are no old failures. Any failure from here on is ours.

## 3. Speed today: below 60 frames a second

Real Chrome at full screen (2160 × 1300 pixels drawn, quality "high"), frame limiter off, `scripts/gokul_aaa/speed.mjs`.

| Stop | Standing | Walking | Frames a second |
| --- | ---: | ---: | ---: |
| Gokul Gate | 22.4 ms | 22.4 ms | 45 |
| Nand Bhavan courtyard | 21.5 ms | 26.2 ms | 38 |
| Village Talab | 21.0 ms | 22.4 ms | 45 |
| Krishna Gyan falls | 30.1 ms | 31.0 ms | **32** |
| Vrindavan groves | 23.7 ms | 25.4 ms | 39 |
| Vrindavan ghat | 17.3 ms | 18.7 ms | 53 |
| Kansa Mahal gate | 20.0 ms | 19.8 ms | 50 |
| Darbar | 18.7 ms | 19.8 ms | 51 |
| Karagar | 17.8 ms | 18.6 ms | 54 |
| Dwarka ghat | 22.7 ms | 22.5 ms | 44 |

Median frame; the last column is the slower of the two. 60 a second needs 16.7 ms.

The graphics chip is the limit: the program needs about 2 ms a frame, and half the pixels bring the courtyard from 42 to 59
frames a second. Ambient occlusion, bloom and grading together cost 0.5 ms in the courtyard and 2.4 ms at Dwarka ghat (the
reading at Krishna Gyan was not steady). Most of the cost is the shading of the surfaces themselves. **Speed therefore has
to be won before detail is added.**

## 4. The "before" pictures

18 fixed cameras in three lights: 54 pictures. That is the 24 of the brief (four walking and four wide views, three lights)
plus ten faces in the same lights. The cameras are in `scripts/gokul_aaa/cameras.json`. Chance is seeded, the world stands
still while it loads, and every picture has its own fixed moment. Checked: twelve pictures taken again in a separate run came
out identical to the pixel, so a difference in an "after" picture comes from the work and not from the camera. Full-size
files: `tmp/gokul-aaa/before-fixed/` (not in Git).

![Ten faces in three lights](before-faces.jpg)
![Eight places in three lights](before-places.jpg)

## 5. The 20 things that look least real, worst first

| # | What looks wrong | Where to see it | Phase |
| ---: | --- | --- | --- |
| 1 | **Skin is painted plastic.** No pores, no colour change, hard-edged blush patches, no light through ears or fingers | Every close-up | 2 |
| 2 | **Eyes are dark discs.** Square highlights, no wet line, no iris depth, lids like flaps, Radha stares sideways | Yashoda, Radha | 2 |
| 3 | **Nine heads for 38 people.** Yashoda and Lalita are one face. Balram is the same boy as Sudama and the other gwal boys. Nand Baba is also the priest and Kansa's minister. 11 figures appear two to four times | All realms | 2 |
| 4 | **Hair is a moulded helmet** of thick tubes with a cut edge on the brow. Beards look like carved wood. After a jump to another place it thrashes for up to two seconds (see below) | Nand Baba, Lalita | 2 |
| 5 | **Mouths are stuck on.** Thick, flat, one colour, no soft edge. Smiles do not reach the eyes | Radha, Balram | 2 |
| 6 | **Bodies are mannequins.** Balloon arms, no collarbone, elbow or knuckle detail, necks like pipes | Bal Krishna, Dwarkadhish | 2 |
| 7 | **Cloth is a painted shell.** No weave, hardly any folds, necklines like rubber tubes, veils like hard shells | Yashoda, Lalita | 2 |
| 8 | **Night is black.** Average brightness 14 of 255, and 79% of each view nearly black. Dwarkadhish cannot be seen | All realms at night | 3 |
| 9 | **The land is a golf course.** Even bright green everywhere, where Braj is dust, pale river sand, scrub and dry grass | All wide views | 3 |
| 10 | **Mud houses are clean straight boxes** with a visible pattern of rectangles on the walls, and thatch like a thin lid with saw teeth | Gokul lane | 3 |
| 11 | **Stone is toy brick.** Every block the same size and colour, wide dark joints, little carving, no wear | Hathi Pol, Dwarka | 3 |
| 12 | **Wooded hills ring the valley.** The real Braj is a flat plain with a wide sky | All wide views | 3 |
| 13 | **Trees are lollipops.** One size, one round crown, evenly spaced; balls of leaves far off | Hillsides, Mathura | 3 |
| 14 | **The Yamuna is a navy sea.** No silt, sandbanks or mist, one repeated wave, no ripples round steps and boats | River at Mathura | 3 |
| 15 | **The village is empty and swept.** No smoke, dung cakes, fodder, footprints or hoof marks, hardly anyone at work. Mathura has no market | Gokul lane, Mathura gate | 3 |
| 16 | **Things from another time and place.** Victorian street lamps, tiered European fountains, flower pots and paved plazas | Gokul lane, Krishna Gyan | 3 |
| 17 | **The falls are white ribbons** on soft clay. The rock has no strata or cracks, the spray has no body | Krishna Gyan | 3 |
| 18 | **Jewellery and flowers are beads.** Faceted garlands, toy crowns, a water pot with visible corners | Lalita, Kansa | 2 |
| 19 | **Cattle are smooth clay.** Good shape, but no coat, loose skin or wet nose. The gate elephants are toys | Gokul lane, Hathi Pol | 3 |
| 20 | **The sky and shade are flat.** A milky sky with few clouds, grey shadows, little warm light bouncing in courtyards | All realms by day | 3 |

**A bug found on the way (row 4).** People out of sight are not moved on. When you come back to them, the whole absence is
handed to the hair physics as one single step. After 20 s away it reaches 10²¹ m/s, and hair then hangs at its limit and cuts
through the shoulder. Measured on three people: 0.5 to 0.6 s of this after 5 s away, 1.3 to 1.8 s after 20 s, 1.9 to 2.4 s
after a minute. Loose cloth runs on the same code. The fix is small (`Pendulum.step` in `vrindavan-life.js`) and belongs to
Phase 1. The "before" pictures wait three seconds, so they do not show it.

## 6. The plan

**Three decisions behind everything**

1. **Speed first.** Phase 1 begins by making the surfaces cheaper: noise that is now worked out for every pixel gets baked
   into textures, and leaves and the portrait lens cost less. Target for the proof scene: 14 ms or less at full screen, so
   that the new people fit under 16.7 ms.
2. **The new people and textures go into this world's own file.** `web/viewer.js` is copied into every sample. If the new
   faces went in there, every project would grow by megabytes. They go into a pack that only this world's builder embeds;
   the shared viewer gets small changes behind this world's switch.
3. **Blender is the source, the browser is the copy.** Masters are built by scripts and baked down to the live version.

**Phase 1 · Pipeline and proof scene (STOP 2)**
- Write an exporter for this world. The existing one was made for houses: it does not pose people, and this world's stone,
  mud, cloth and skin are shader code, which would arrive in Blender as flat colours. The new one names every surface, and
  Blender rebuilds the materials by name.
- Fix the hair and cloth physics after a jump.
- Bring only Nand Bhavan's courtyard to final quality, in both versions: Bal Krishna, Balram, Yashoda, the churn, mud
  walls, roof, floor, morning light.

**Phase 2 · People (STOP 3 after the first four faces)**
- One master head with real eyelids, lips, ears and neck, then 38 separate faces from it. Photographed CC0 skin as the
  base, retoned for each person, with pores and fine folds baked in.
- Real hair curves for film, strand cards baked from the same hair for live. Simulated cloth for the folds.
- Bal Krishna, Kishor Krishna, Radha and Yashoda first. Nobody else until you approve them.

**Phase 3 · World**: Gokul, then Vrindavan, Mathura and Dwarka, working down the list above.
**Phase 4 · Facts**: every word and object into `docs/GOKUL_ACCURACY.md` with its source and label. The guide's line "nobody
appears twice" is wrong today and gets corrected.
**Phase 5 · Finish (STOP 4)**: all controls, all tests, all "after" pictures.
**Phases 6 and 7 · Videos**: only after you approve the city.

**What to expect, honestly.** The film version can come close to photographic skin, cloth and light. The live version will
look like a good modern game, not a photograph, because it must draw in 16.7 ms and fit in about 30 MB. There is no
human sculptor or motion capture here: faces and movement are built with code and judged by eye, and faces will need
several rounds with you.

## 7. What I need from you

| | My suggestion |
| --- | --- |
| **Marigolds** | **Decided on 1 January 2027: they stay.** No swapping of flowers or similar small corrections. The effort goes into beauty |
| **Hills round the valley** | **Decided on 1 January 2027: land like the real Braj of that time.** A flat plain with river sand, groves, haze and a wide sky. Govardhan and the falls of Krishna Gyan stay |
| **Downloads, 504 MB in all** | MPFB 2.0.18 (46 MB, extensions.blender.org), MakeHuman system assets (281 MB, makehumancommunity.org), 17 Poly Haven texture sets (177 MB, polyhaven.com). All the data is CC0. The MPFB program is GPL and only used as a tool. In December you said "not now" to MPFB for Lake City, so I am asking again for this project |
| **Disk, before the videos only** | Measured on six 4K pictures: 8.4 MB a frame as a compact film file (EXR, DWAA), 32 MB without loss. All 14,000 frames take about 120 GB or 440 GB, one four-minute film about 50 GB. Old LFS versions in this repository hold 25 GB (443 files) that are confirmed to be on GitHub. **2,465 smaller ones exist only on this Mac, and a plain `git lfs prune` would delete them too.** If it is ever run: `--verify-remote --verify-unreachable --when-unverified=continue` |

## 8. Not checked yet

- Movement: walking feet, blinking, cloth in motion. Only stills were judged.
- Sound.
- Whether cattle and birds also jump or thrash when you return to them.
- Whether the exporter problem is as described: that comes from reading its code, not from running it on this world.
- The other samples. Their files are unchanged, and their "before" pictures can be taken from `6c67226` at any time.
