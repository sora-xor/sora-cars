# The real picture: light and air (round 26, LIGHT)

The real picture (`?picture=real`) is a photorealistic world with pixel-art cars. Its light is its own: the pixel and
clean pictures keep their moods, painted sky and HDRI byte for byte (every change below is behind `isRealPicture()` or
inside `src/game/three/real/`).

## How a frame is lit

`RaceWorld.draw` runs the old mood machinery (daylight, key swing, weather, lamp selection) for every picture. While the
real picture draws, `RealLighting.apply` (`real/light.ts`) runs once after it and overrides what a photograph of that
hour needs; `afterGi` rescales the bounce light world.ts just set to the photograph's fixtures; `afterCamera` places the
rain, stars and moon. `release` restores the shared values (bounce fill, painted sky, HDRI background and environment,
the scene's fog, the city's shop pools) if the picture is switched away.

| Part | Module | What it does |
|---|---|---|
| Mood table | `real/light-moods.ts` | Pure and tested: per-course night keys (Tokyo: overcast rainy city night; Hakone: clear moonlit mountain night; Yokohama: overcast damp harbour), dusk (sun 3 degrees below the horizon: the blue hour), sunrise/day; key, fill, sky gain, overcast and city-glow radiance, haze and mist, lamp type and candela, shop pools, windows, exposure, white balance, bloom share; rain and cloud. `realLightFrame(input)` interpolates by world.ts's daylight. |
| Sky | `real/light-sky.ts` | Single-scattering atmosphere (Rayleigh + Mie, Nishita) for the sun or moon in a 16 x 32 lookup, blended to the CIE overcast deck with a faint mottle, plus the city's light under the deck. Rendered to a 1024 x 512 linear HDR equirect, copied into our own cube (the visible background: three converts an equirect background once per texture, so a rebuilt sky would never show) and filtered into a PMREM (the scene environment). Rebuilt only when the light moves by a visible step; under a full overcast a moving key rebuilds nothing. |
| Air | `real/light-fog.ts` | The scene's fog in the real picture: three's exp2 haze plus a ground mist thinning with height (6 m scale height), integrated analytically along each ray, so the street's far end and the hollows fill while tower tops stand clearer. One extra branch in three's fog chunks, selected by a sentinel (a linear `Fog` with negative far) no stock fog uses; patched only in a real-picture page. |
| Lamp pools | world-gi.ts / street-pools.ts field | Spot level 2: all six lamp pools and five shop spills are drawn by the existing analytic world-space field (inverse square, cone, per-fixture colour), none as three.js spot lights. Only the two head lamps remain real lights. In the real picture the six pools go to the lamps nearest a point 12 m ahead of the car (the road the camera sees), and fade at the edge of that set (giFade), so none pops. |
| Shop pools | period-city/shop-light.ts (CITY's) | The pavement light before each lit front. Rule F2: LIGHT sets its live `shopPoolLight` per mood (light at the facade, its fall toward the kerb, the curb face's share) and restores CITY's values on release. |
| Bounce | world-gi.ts | world.ts sets the bounce emitters from its own levels; `afterGi` scales them to the photograph's fixtures (lamps by their level against the night and the `lamps` switch, shops by `shops`, the fill by the mood's share), so a fixture's pool, halo, rain light and bounce go together. |
| Lamp lenses and halos | `real/light-halos.ts` | One instanced draw: each lamp's lens as a white-hot core (never under 1.5 px; energy kept) inside a tight halo of its own colour scattered by the wet air, attenuated by the same haze. |
| Rain | `real/rain.ts` | One instanced draw of world-anchored streaks in three depth bands (9, 26, 70 m boxes), each the drop's motion relative to the camera over a 1/90 s exposure, as bright as its drop's area over the streak's (no floors), lit per drop by the nearest lamps, shop fronts and head lamps inside their beams, scattered forward (Henyey-Greenstein g 0.7). On the pipeline's late layer (`real/late.ts`, layer 4: depth tested against the world and the cars). The 2D canvas rain overlays are off in the real picture. |
| Stars and moon | `real/light-stars.ts` | A clear night's few bright stars as fine points and the moon's disc over the uncovered sky (layer 1). |
| Published values | `real/light-state.ts` | `realLight`: exposure (relative to the pipeline's base), white balance, bloom share, rain in the picture, wetness, night, cloud, haze colour, density and ground mist, the street-lamp fixture. Handed to the pipeline with `useRealLight`. |

## Live switches

`window.__soraReal.configure('light', { ... })`: `rig` (1 real rig, 0 the clean rig), `rain` / `cloud` (-1 follow the
mood, else force), `sky`, `analyticLamps`, multipliers `exposure`, `lamps`, `shops`, `windows`, `fog`, `fill`,
`environment`, `deck`, `halos`, `rainDraw`, `rainGain`, `wind`, `stars`, `mist` (-1 three's own exp2 fog),
`whiteBalance` (0 neutral, 1 the mood's).

## Units

Pre-exposed scene-linear: the night's street lamps keep candela (inverse square, decay 2), and each mood's sun and sky
are set in that scale as a photograph of that hour balances them against the lamps; `exposure` is the camera's
remaining bias, locked per mood (no auto-exposure). Fog and mist densities are per metre.
