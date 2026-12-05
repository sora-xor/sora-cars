# Graphics round 25 — forest (GFX-FOREST, December 5, 2026)

The mountain roads' forest, massed, as the cutscene paintings stand it. Branch `claude/dec05-gfx-forest`. The forest is
a set of purely additive objects with a live switch (`forestMass.enabled`), so before and after come from one page
load. The before | after | target sheets are in the worktree's `output/dec05/forest/` folder (full frames, 600 px
cells, one capture run each).

## What the paintings have that our frames lacked

Read at native size against `hakone-forest-v1`, `nikko-cherry-v1` and the Irohazaka course mockups:

1. **A wall of crowns** close on both banks, its silhouette broken against the night sky. Ours had a sparse row of
   authored trees 19–35 m out and another 54–92 m out, over bare banks: Hakone at night was a dark, nearly empty frame.
2. **Lamp-lit crowns.** Beside each street lamp the crowns and trunks take a warm pool and the rest falls to cool
   shade.
3. **Dark gaps between trunks** under the crowns.
4. **Far mountains** step back in overlapping slopes. One of ours shows a dark rectangular notch in its snowfield
   (Hakone, plainest at 5.2 km).

## Kept, on by default: the massed forest on Hakone (`src/game/three/forest-mass.ts`)

**What it does.** Every wooded stretch (the course's `forest` district, either side) is planted once per course in
three bands past the road's edge, each a few staggered lanes of trees nudged by a hash:

| band | past the edge | lanes | spacing | scale | sugi |
| --- | --- | --- | --- | --- | --- |
| verge | 6.5–12 m (between the guard rail and the boundary wall, so the lamps light it) | 1 | 9 m | 0.6–0.8 | none |
| bank | 16–48 m (the wall of crowns) | 5 | 6.5 m | 0.66–1.02 | 45% |
| ridge | 52–112 m on the rising bank (the skyline) | 4 | 9 m | 0.88–1.3 | 60% |

A tree is kept only where:
- the land is wooded and the arcade ground has a height;
- the trunk is at least 6.5 m past the edge of its own leg 30 m either way (the inside of a bend);
- it is 6.5 m past the edge of every other leg (`slope.clearOfOtherLegs`);
- it is 4 m clear of the period city's lots (`plantingClear`).

So nothing stands nearer any road than 6.5 m (the cars' rail is 0.52 m past the edge, the guard rail 0.6 m).

**The trees.** Two species of low-poly crowns, instanced:
- sugi (tiers of drooping skirts to a point, jagged hems, dark undersides, crown from a fifth of its height);
- a broadleaf (nine lumpy clumps over a trunk and two limbs).

Each comes in close (under 35 m from the road at the player), near (under 75 m) and far levels of detail: six draws
in all. Each vertex carries its place in the crown as a grey (lit top, dark underside, darker inside); each tree carries its tint
and its nearest street-lamp head within 30 m.

**The light.** MeshStandardMaterial with an `onBeforeCompile` patch, all scaled by the street lamps' level
(`cityGroundLights`, 0 by day):
- the nearest lamp's sodium light, in view space, falling to nothing at 30 m and turned to the faces looking at it;
- the night sky on the crowns' upper faces (cool shade, not black);
- world-anchored leaf-clump noise on the crowns, fading out between 30 and 120 m before it could alias.

No light is added to the scene. Nothing moves: the trees are fixed to the world.

**The window.** The plan is sorted by progress. Each scenery cell, `place()`:
1. takes the trees from 50 m behind to 560 m ahead by binary search (wrapping on a circuit);
2. sorts them nearest first by world distance, for early-z;
3. fills the six instance buffers (1,024 each) and uploads only the drawn prefix.

**Where it applies.**
- On: the Arcade passes with the period city and a forest district, which today means Hakone (Arcade 0).
- Off on Nikkō (Arcade 2). The forest behind the cherries hid the lake on the left at 5 km and darkened the dawn,
  away from `nikko-cherry`. Codex's critique says the same.
- Off on the street routes, Irohazaka among them: their own verges (period-city flora) and card maples clashed with
  low-poly crowns. Yokohama (Arcade 1) has no forest district: on and off are byte-identical.

**Switches.**
- `FOREST_MASS_R25` (build default; false plans nothing);
- `forestMass.enabled` (live);
- `forestMassLook` (live uniforms: lamp colour and reach, gain 5.5, sky fill, leaf-clump depth and fade).

**Visible at full frame (sheet size).**
- Hakone 2.6 km and 5.2 km: forest walls on both banks, a broken sugi skyline against the sky, and yellow-green
  crowns at each lamp with cool blue-green shade between. The before frame is a dark, open bank.
- Hakone 3.9 km: crowns massed on the left bank and lamp-lit crowns along the road ahead.
- Hakone start (the town): a few far crowns beyond the town; otherwise unchanged.
- Nikkō, Irohazaka 0.12, 0.45 and 0.97, and Yokohama: byte-identical before and after.

**Not visible, or still wrong at full frame.**
- The near sugi on the right bank at 2.6 km still reach the top of the frame.
- Crowns facet slightly at their silhouettes up close.

## Codex

**Critique** (gpt-6.2-astra, ultra; NOW | TARGET JPEGs of Hakone 2.6 and 5.2 km and Nikkō 2.2 and 5.0 km against
`hakone-forest` and `nikko-cherry`; `output/dec05/forest/final/codex/critique.txt`), ranked:

| # | point | what I did |
| --- | --- | --- |
| 1 | The canopy is too tall: the near crowns fill the upper corners and spires close the view. Scale to 65–75%. On Nikkō the forest moves away from the target. | **Done.** Crowns at 0.7×, chosen on a sheet. Forest off on Nikkō. |
| 2 | Far mountains should overlap in two ridge strips descending to a pass. | Not done: far ranges are GFX-NATURE's this round. Ranked gap. |
| 3 | Crown outlines repeat; break them into unequal off-centre lobes. | Not done (gap). |
| 4 | Lamp light lights whole crowns yellow-green; confine it to the fullest clumps, in amber. | **Tried and dropped** on a sheet (below). |
| 5 | Trunks recur evenly; group trees in twos to fours with gaps. | Not done (gap). |
| 6 | Nikkō's dawn crowns should run plum to ochre. | Moot: the forest is off on Nikkō. |

**Diff review** (ultra, read-only; `output/dec05/forest/final2/codex-review.txt`):

| severity | finding | what I did |
| --- | --- | --- |
| High | 58 of Hakone's trunks stood 3.8–6.5 m from a returning leg: the other-leg test used the 4 m lot margin. | **Fixed.** 6.5 m from every other leg, plus a check along the tree's own leg. Test: a hairpin. |
| Medium | Trunk and limb faces were wound inward: the near bark was culled. | **Fixed** (outward winding). |
| Medium | The night terms apply albedo twice. | **Not real** in three r186. `RE_IndirectDiffuse` already weights by `diffuseContribution` inside `lights_fragment_end`. The added terms come after it and go straight into `totalDiffuse`. |
| Medium | Six meshes and 1.77 MB of instance arrays; the forest shader compiles on every course. | **Partly.** Capacity cut to 1,024 (0.57 MB, allocated once per world). The one program still compiles in warm-up. |
| Medium | Every update allocates per tree, sorts, and uploads whole buffers. | **Uploads fixed** (update ranges). The sort and small objects (about 1,500 per 20 m cell) are kept. |
| Low | The level of detail went by progress: a ridge tree level with the car took the close crown. | **Fixed** (world distance). |
| Low | Leaf noise was evaluated past its fade. | **Fixed.** |
| Low | Circuits under 610 m draw some trees twice. | Not applicable: no circuit gets the forest. Noted. |
| Low | The live switch waited for the next cell. | **Fixed.** It applies at once, skips placement while off, and places afresh when turned on. |
| Low | A lamp reach above 30 m leaves trees unlit. | Noted. The reach is a tuning knob kept at or under the plan's 30 m. |

## Tried and dropped

- **Full-size crowns** (the first planting, 1.0×). The nearest crowns filled the frame's upper corners and the
  ridge's spires closed the view ahead. Now 0.7× (`output/dec05/forest/lamp/`, `scale70`).
- **No verge band.** It loses the lamp-lit crowns, the paintings' strongest cue (`output/dec05/forest/verge2/`).
- **Lamp light confined to the fullest leaf clumps, turned amber** (Codex's point 4). At full frame the crowns turn
  mottled brown and read as autumn colour or fire (amber 1.0), or lose the lamp's soft pool (0.3)
  (`output/dec05/forest/lamp/`, `output/dec05/forest/final2/*-leaves*`).
- **Nikkō massing in spring colours.** Dropped as above. The spring and autumn palettes stay in `forest-mass.ts`
  should the owner want the forest there.
- **Darker bark.** The trunks read mauve-violet, and black bark hardly changed them (`output/dec05/forest/bark2/`). The
  cause was the inward winding Codex found: the near bark was culled and its far inside face drawn. With the faces
  wound outward, the trunks read dark red-brown (final sheets).

## The far mountain's notch (not fixed here: `period-city/skyline.ts` is another lead's file)

**Diagnosis.** `skyline.ts` `mountain()` and `massif()` colour each band face rock or snow by whether the face's middle
lies above the ragged snow line. A face whose middle falls just under it stands a whole band of rock up into the
snowfield: a dark parallelogram, horizontal on top with slanted sides. It is not the far plane or the arcade ground:
both were ruled out with variants that hid them.

**Proposed fix.** `output/dec05/forest/skyline-snowline.patch` (applies cleanly; not captured). It cuts each face
where the line crosses it, with the line evaluated at the face's two sides, so the line runs on unbroken from face to
face (`snowFace`).

## Cost and motion

Measured in the final build (`output/dec05/forest/final3/perf/`, system Chrome on Metal). The frame time is paired
in-page: 15 pairs of 6 drawn frames, synced by a one-pixel read, median of the pair differences.

| Hakone | trees drawn (close/near/far broadleaf; sugi) | draws | triangles per frame | frame time, on − off |
| --- | --- | --- | --- | --- |
| 2.6 km | 48/131/633; 24/98/578 | 721 → 727 | 10.10 M → 10.48 M (+376 k, +3.7%) | −0.92 ms (16.1 ms off) |
| 5.2 km | 42/110/596; 27/77/528 | 709 → 715 | 9.76 M → 10.10 M (+336 k) | −0.20 ms (15.4 ms off) |
| 3.9 km | 28/109/196; 10/72/169 | 796 → 802 | 9.17 M → 9.36 M (+197 k) | −1.33 ms (17.5 ms off) |

- Triangles per template: broadleaf 1,648 / 748 / 208 and sugi 300 / 188 / 72.
- No measurable frame-time cost: the crowns hide costlier ground, wall and sky pixels behind them.
- The forest draws once per frame. It casts no shadow, so it adds nothing to the shadow passes.
- CPU: `place()` runs once per scenery cell. Its buffers are 0.57 MB, allocated once per world.
- Planning a course takes one pass at load (Hakone: 10,849 trees).

**Motion.** A-B-A reversals over 8 frames at 25 m/s (`tmp/pixel-art/flicker.mjs`, Hakone 2.6 km), off | on | the
untouched baseline:
- top half of the frame: 0.06% | 0.06% | 0.06%;
- left trees: 0.04% | 0.02% | 0.04%;
- right trees: 0.12% | 0.13% | 0.11%.

So the forest adds no shimmer.

**Moods.** Rain and the summer story at Hakone, off | on (`output/dec05/forest/final/mood/sheet-mood.png`): the
forest sits in both without a regression. No Arcade course with a forest has daylight (Hakone is a night pass, and
Nikkō's dawn is now untouched), so the day and dawn regressions are nil by construction: before and after are
byte-identical on Nikkō, Irohazaka and Yokohama.

## Evidence

- `output/dec05/forest/final3/sheet-hakone.png`: before | after | target, Hakone 2.6, 5.2 and 3.9 km and the start.
- `output/dec05/forest/final3/sheet-nikko.png`: before | after (identical) | target.
- `output/dec05/forest/final/sheet-irohazaka.png`: before | after (identical) | target, 0.12, 0.45 and 0.97.
- `output/dec05/forest/final/mood/sheet-mood.png`: rain and the summer story, Hakone and Nikkō, off | on (taken
  before Nikkō was switched off).
- `output/dec05/forest/final3/motion/`: moving strips (40 frames at 25 m/s, last 8 kept).
- `output/dec05/forest/final/codex/critique.txt`: Codex's ranked critique.
- `output/dec05/forest/final2/codex-review.txt`: Codex's review of the diff.
- Tests: `tests/finish-pass-r25-forest.test.ts`.
