# Round 25 — cars (GFX-CARS, 2026-12-05)

The cars, the road under them and the driving effects drawn in the world, judged against the cutscene paintings
(`public/assets/story/angles/iroha-wide-v1.png`, `nara-wide-v1.png`) and the race mockups
(`art/reference/mockups/kanda-night-l095-v2.png`, `tokyo-dusk-l040-v1.png`, `nikko-sunrise-v2.png`). Codex
(gpt-6.2-astra, ultra) ranked the gaps from NOW | TARGET JPEGs (`output/dec05/cars/codex/answer1.md`): tail-lamp
reflections, wet-road middle values, rear-panel value order, body planes, planted tyres, tyre spray, rear glass,
anchored boost and sparks.

Every change is a live switch whose 0 is round 24's frame. Kept changes default on; two built ones default off
(`wetFineShoulder`, `carFxSpray`: both failed the motion check). Sheets: `output/dec05/cars/sheets/`.

| Option | Default | Where | What it does |
|---|---|---|---|
| `carTailReflect` (CarOptions) | 1 | `tail-streaks.ts`, `world.ts` | Each tail lamp's wet-road reflection keeps the lens's width: a 2-3 cell hot core under the lens, a red shoulder across it, broken into ripple stretches on the art grid's rows, more asphalt showing through away from the bumper, nothing past 78% of the plane. Brighter (x1.3) and wider/longer under braking, dimmer (x0.62) behind a smoked lens (the flat plane's unused height scale carries the gain), faded out as the rear lens turns from the camera (cosine 0.1-0.4, `tailFacingFade`; a lamp turned fully away lays none), aimed after the camera is placed. Only where the pass paints the wet road (`wetPaintActive`); the look is set before the car loop lays the streaks, so a switch to 0 never shows a frame of the faded matrices. Round 24's fine branch capped the whole streak to three cells: every car stood on two red threads to the frame's edge. |
| `carGround` (+ `carGroundCore` 0.3, `carGroundRim` 0.64, `carGroundReach` 0.3 m, `carGroundMirror` 1.2 m) | 1 | `surfaces.ts` wet composite | A two-tone contact shade around each car's footprint (rounded, the body's width) on dry and wet ground, applied before the composite's dry return; on wet ground, where the reflected ray meets the car's box (slab test in car space), no far light's column or analytic lamp column runs through the car's mirror: the trace's own mirror of the car stays. Footprints from the shared mover slots, packed into 8 vec4 (x, z, yaw + 8 x contact height in half metres, floor(half length x 50) + half width / 2); only ground within 1.5 m of the car's contact height is shaded (not a street under a bridge); the two bands are never narrower than one art cell on the ground, so a far car's pool does not blink. A car on its side or roof, or hidden, has none. |
| `wetFineShoulder` (+ `Cap` 0.14, `Duty` 0.55, `Sky` 0.5) | 0 (0.22 judged) | `surfaces.ts` fine wet road | Between the fine streaks, a share of each column's widened light (and half the local sky mirror) laid as 3-10-cell crosswise strokes on the painted bands' own partition (55% of stretches), capped at 0.14 exposed (between the painted ramp's first and second tones), in the painters' low tones (rust, red-orange for lamp-warm light, the light's own hue otherwise). Codex measured the targets' 80th-percentile luma at the foot of the frame at 2-3x ours. Good in stills, but off by default: the traced columns' light blinks as their winners change under motion and the strokes spread the blink over the gaps (Kanda, A-B-A reversals on the road's outer thirds 1.7 to 2.9% of pixels per frame); driven by the analytic lamp columns instead they hold still (1.7 to 1.8%) but barely show. A stroke fades in from its threshold and slides between its two tones. |
| `carWheelFinish` | 1 | `period-cars/model.ts`, `asset-car.ts`, `world.ts` | Rims at metalness 0.35 / roughness 0.42 (never more metallic or glossier than stock), and the detailed coupe's dark gunmetal rim map (#404040) lifted 3x: the sun and lamps light them and they read silver against the black tyre. At 0.75-0.8 they mirrored the dark road and merged with the tyre into one dark disc. Stock finish on `userData.stockFinish`. The switch is a pixel-art option, so it acts in pixel-art races; models are built satin, so the garage, the car builder's turntable, car-lab and cinematic races show satin rims too (no switch there: a user decision). |
| `carFxPaint` | 1 | `driving-effects.ts`, `crash-effects.ts`, `period-cars/model.ts`, `asset-car.ts`, `world.ts` | Tyre and engine smoke as hard-cut puffs (three lobes, three tones lit from above, breaking up in coarse cells as they age); tapered sparks (cream head, orange body, red thread; the head never shrinks under 5 cm); the boost flame stretches from its nozzle (pulsing the exhaust group moved its root about 0.3 m), 1.45x longer, white-hot at the root and blue at the tip (vertex colours). Smoke keeps round 24's 96 slots, cursor and seeds. |
| `carFxSpray` (CarOptions) | 0 | `driving-effects.ts`, `world.ts` | With `carFxPaint`, spray behind the rear tyres from the road's wetness at speed (`sprayInterval`: wetness 0.6-0.95, speed 14-30 m/s; a wide, low fan that falls back, in streak rows; a car sliding on a wet road throws spray, not drift smoke; the world passes continuous wetness and the camera: none from cars beyond 90 m; its own 96-slot ring after the smoke's, never drawn by the soft-puff path). Off by default: in motion the puffs read as separate grey discs strobing behind the cars (born every other frame, each moving more than its size per frame), not a fan of mist; the night car box's A-B-A rose from 0.4 to 2.4%. |

## Cost

- Wet composite: 210 to 220 of WebGL 2's 224 fragment uniform vectors (carGround[8], carGroundParams, fineShoulder;
  declared whether or not the strokes are on);
  no new pass, target, sampler or texture unit. Per ground cell: two world-position reconstructions (the cell and its
  width) and an 8-car footprint loop (early-outs on empty slots, distance and height); a 3-hash stroke test on fine wet
  cells. Other leads' composite additions have 4 vectors of headroom (GFX-NATURE plans one uniform line).
- Tail reflections: same instanced mesh and draw; one varying.
- Effects: the tyre puff pool grows from 96 to 192 instances (same draw; spray slots clipped in the vertex shader when off); sparks, smoke,
  flames: same meshes and draws. Rims: material parameters only.
- Frame time: unmeasured (no paired in-page run this round).

## Evidence, tests, dropped ideas

See `output/dec05/cars/notes.md` in the worktree (git-ignored, like all of `output/`: sheets, flicker figures, test
counts, review).
