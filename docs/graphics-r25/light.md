# Graphics round 25: light and atmosphere (GFX-LIGHT, Dec 5, 2026)

The aim is the cutscene paintings' use of light in the race frame. The paintings use a warm, low sun as the key and
the sky as a cool fill, with long readable shadows. Distance dissolves into the sky's own horizon glow, and lamps look
hot. The study of what the paintings do (13 paintings at native resolution) and the evidence sheets are in
`output/dec05/light/notes.md` in the branch.

Every change sits behind a switch whose 0 reproduces the frame before the round. All of them default on.

| Change | Switch (0 = before) | Files |
| --- | --- | --- |
| Dawn sun, soft dawn shadows, stable shadows | `world.dawnSun`, `world.shadowSnap` (RaceWorld fields) | `three/sun-light.ts` (new), `three/world.ts` |
| Sun-aware aerial perspective | `aerial`, `nightAerial` (PixelArtOptions) | `pixel-art/atmosphere.ts` (new), `pixel-art/pass.ts`, `poc/painted-sky.ts` (`racingHorizon`), `three/world.ts` |
| Hot street lamps (lens gradient and halation) | `glowPractical` (PixelArtOptions) | `pixel-art/linework.ts` (glow stage only) |

## 1. Dawn sun, soft dawn shadows and stable shadows (`sun-light.ts`)

**Before.** A spring dawn (Nikko's Sakura Pass, Tokyo's last chapter) stood in one even shade. The true sun is about
11 degrees up, so buildings and banks shaded the whole near road. The hemisphere fill (1.45) was close to the key
(1.8), so the sun gave about a fifth of the road's light. A raised dawn key was tried in November and dropped because
"its crisp branch shadows across the near road blinked in motion".

**Change.**
- `dawnSunLight(state, dawn, share)` raises the shadow-casting key to `DAWN_SUN.elevation` (.44 rad, about 25 degrees)
  over the dawn weight. It adds 1.4 to the key's intensity and takes .6 from the fill and .05 from the environment
  light. The golden hours already use the same cheat (`GOLDEN_KEY_ELEVATION`).
- The painted sun and the sky keep the true elevation (`trueElevation`, `this.trueSun`). Only the light that casts
  the shadows stands higher.
- The dawn key's shadows are soft: its PCF radius rises from three.js's default 1 to `DAWN_SUN.shadowRadius` (6) over
  the dawn weight (a low sun's penumbra is wide). The reason is motion: with
  crisp shadows, Tokyo's sunrise near road reversed (A-B-A) in 2.2% of its cells per frame against 0.5% before. That
  came from the thin pole and branch shadows, and from the sun's bearing, which Tokyo's chapter clock turns every frame.
  At radius 3 it was 1.7%; at radius 6 it was 1.1%. The cars' and banks' long shadows still lie across the road; the
  thinnest pole shadows fade to soft bands.
- `snapShadowTarget` moves the key's target in whole shadow texels of the shadow camera's own basis. That basis is the
  one three.js builds when it looks at the target with world up. Every still caster then lands on the same texels
  frame after frame, so its shadow edge no longer crawls across them while the shadow volume follows the race. The
  move is at most half a texel on each axis (a texel is 6.25 cm on the 96 m, 1536-texel map) and runs in every mood.
  It cannot hold shadows still where the sun itself moves (Tokyo's chapter clock).
- `world.dawnSun = 0` and `world.shadowSnap = 0` give exactly the frame before the round. With `dawnSun` 0,
  `trueElevation` equals the key elevation, every intensity formula is the old one and the shadow radius is 1. Nothing
  else in the race sets the key's shadow radius.

**Result** (`output/dec05/light/ab5/sheets/arcade2.png`, `tokyo_0_95_0_8.png`): the near road is sunlit, warm and
mid-value, with the cars' and banks' shadows lying across it toward the camera, as the repaints draw them. Nikko's mid
road moved from OKLab L p50 .31, b -.015 to .44, b +.024 (the repaint: .40, +.016); Tokyo sunrise's from .26 to .28
(.30). The far street lightened toward the horizon: Nikko .39 to .45 (.51), Tokyo .35 to .37 (.43). Motion (A-B-A
reversals per frame, Tokyo sunrise near road): 0.50% before, 1.06% with the defaults; Nikko .01-.04% in every variant.

## 2. Aerial perspective (`atmosphere.ts`)

A new art-resolution stage runs right after `grade`, in graded OKLab. Downstream stages read `shared.graded`, which
the stage repoints.

- Each world cell moves toward the painted sky's own horizon colour in its direction. The sky is blended between its
  toward-sun and away-from-sun stops with the sky shader's own `sunward = smoothstep(-.25, 1, dot(flatRay, flatSun))`.
  Forward scattering adds more haze toward the sun, times the hour's sun glow.
- `painted-sky.ts racingHorizon` returns the race sky's stop 1 (about 2 degrees up) toward and away from the sun,
  including the spring-dawn and golden-hour variants and the golden horizon glow. `world.ts` feeds it every frame
  through `pixelArt.setAtmosphere`.
- The amount is `aerial x (1 - exp(-((d - start) / distance)^2)) x exp(-height / aerialHeight)`. The defaults are
  `aerial` .7 by day and .5 at night, start 30 m, distance 240 m and height 50 m. The air thins with height above the
  camera, so SORA's airship (92 m up), the roof balloons and high crowns keep their colour, as in the paintings.
- Sky-owned cells (the resolved data's `w`, as every other sky test decides it) are never touched. Bright emitters keep
  their light: there is a smooth gate on exposure-scaled HDR luminance from .9 to 2.4. The skyline (520 m) and far-land
  (560 m) shells already carry their own directional haze, so the haze fades out between 470 and 515 m.
- The effect is a warm, luminous vanishing point toward a low sun, a cool lilac distance away from it, and a plum
  city glow at night, where FogExp2 gave one mauve in every direction. FogExp2 is unchanged and stacks under the haze
  in the beauty pass; the defaults were chosen with it in place.
- **Off.** With both amounts at 0 the stage is disabled. It makes no draw, and `graded` is the grade's own output.

The haze is world-anchored (it depends on each cell's own depth and direction), so it reprojects with the temporal
stages like the rest of the image. An edge vignette was tried in this stage and dropped after review: it was
screen-anchored ahead of the temporal reprojection, which would drag history, and it belongs to the final grade if a
later round wants one.

**Cost.** One full-screen draw at 835 x 470, one RGBA16F art target (about 3.1 MB) and three texture fetches per
cell (graded, resolvedData, resolvedColor). There are seven own uniforms (two vec4, three vec3, two floats); the test
checks the 224-vector budget. It adds nothing to the beauty pass. Frame time was not measured: the machine's load
average was 600-950 during the round, so the paired method could not give a meaningful number.

## 3. Hot street lamps (`linework.ts` glow, `glowPractical`)

**Before.**
- A near street-lamp lens was one flat cream (#fbf5d2) with amber end marks.
- Against a bright dusk sky its halo ramp fell under the background and was dropped (`halo.x < background.x + .03`),
  so the lens looked pasted on the sky.
- Dusk lanterns counted the sky behind them as a lit surround, which made them "lit panels" with no halo.

**Change** (all gated on `glowPractical > 0`):
- A near head's lens steps from a white-hot centre (LCh .99/.02/95 deg, flag 1024 in the seed) through a warm yellow
  body (.885/.105/78 deg) to its existing amber rim.
- Halation, only where the ramp's halo vanished: for an analytic lamp head (flag 16) with a warm halo, where the ramp
  falls under the background, the halo adds `PRACTICAL_AMBER x glowPractical x fall^2` linear light to the background
  instead (`fall` is 1 at the lamp and 0 at the halo's edge). Ramp rings that show are kept exactly. Ink cells (poles,
  wires: marks r > .5) are never painted over.
- In the seed's surround tests, sky cells count as unlit.

A lantern hot centre (a luminance test on lantern interiors) was tried and dropped after review: a threshold on the
lantern's own luminance could flip cells between colours from frame to frame. The default of .5 was chosen on the
Aizu moat, Kanda and Tokyo office sheets. The seed flag sum stays at most 2047, which is exact in the half-float seed
target. Cost: one vec2 uniform in each of the two glow programs, up to 32 extra `resolvedData` fetches for an emitter
candidate's surround test, and an OKLab/linear round trip for halo cells that take the halation.

## Not done (ranked gaps for a later round)

1. Wet-street middle value (Codex critique #1): this is the reflection algorithm, so GFX-CARS.
2. Daylight bounce from sunlit frontages and shop light on the pavement by day (#5): the GI's day gather.
3. A warm edge on the player's car from the light it drives through (#6).
4. A quieter upper night sky on the mountain and harbour routes (#7, Hakone upper sky L .27 C .16 against the
   repaint's .22/.11).
5. Value framing (darker edges and foreground, as ch06-victory-opening and kudan-wide keep them), if wanted, belongs in
   the final grade after the temporal stages.

## Tests

`tests/finish-pass-r25-light.test.ts` covers:
- the dawn-sun helper (zero share unchanged, never lowers a higher sun or sharpens a softer shadow, saturation);
- shadow snapping, against three.js's own shadow camera: every still point moves by whole texels;
- haze, emitter and height terms, OKLab conversion, stage order and image hand-off;
- the off path (no draw, the grade's own image reaches the next reader by day and at night), night and option
  uniforms, and the sky's horizon colours;
- the glow uniforms and their off path, the uniform budgets, and the `world.ts` wiring (including the shadow radius
  being 1 with the dawn sun off).
