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
| Sky | `real/light-sky.ts` | Single-scattering atmosphere (Rayleigh + Mie, Nishita) for the sun or moon in a 16 x 32 lookup, blended to the CIE overcast deck with a faint mottle, plus the city's light under the deck. Drawn straight into our own 512 HDR cube (the visible background: three converts an equirect background once per texture, so a rebuilt sky would never show) and a 256 cube filtered without the sun's disc into a 256 PMREM (the scene environment). Rebuilt only when what is seen moves by 4% (15% at once, otherwise at most every 0.75 s; the light's direction counts only where a clear sky or the sun shows it). Single scattering's dark orange last degrees above the horizon are lifted by 3.4 degrees (multiple scattering's haze). In twilight the lookup adds the blue hour's multiply scattered sky (`twilightScatter`): 0.8 of single scattering's zenith at 3 degrees down, deep blue all round and a little brighter low and toward the set sun, ten times less per 3 degrees the sun sinks below that, nothing with the sun 6 degrees up (single scattering alone goes black away from a set sun and collapses 600 times from 3 to 7 degrees down). Under the moon (daylight under .3) the sky keeps the night's gain; the dusk's gain is the set sun's (Kyoto's blue hour at .22 had drawn a moonlit sky as bright as day). By day the sky stands to the sun as a clear sky does (gain 20: its light on the ground a third of the sun's normal light at 8 degrees); the gain moves between night, dusk and day by ratios. The sun's disc is drawn clipped at 40 (scene-linear before exposure: white through any mood's exposure), not at its physical 1.2e5 times the sky beside it: the pipeline's bloom is a lens glare sized for lamps, and the physical disc spread a white veil over a third of arcade 2 by day (`sunDisc` 0 draws it physical). |
| Air | `real/light-fog.ts` | The scene's fog in the real picture: three's exp2 haze plus a ground mist thinning with height (6 m scale height), integrated analytically along each ray from the camera's own height over the road (chase, bumper or aerial), so the street's far end and the hollows fill while tower tops stand clearer. One extra branch in three's fog chunks, selected by a sentinel (a linear `Fog` with negative far) no stock fog uses; patched only in a real-picture page. |
| Lamp pools | world-gi.ts / street-pools.ts field | Spot level 2: all six lamp pools and five shop spills are drawn by the existing analytic world-space field (inverse square, per-fixture colour), none as three.js spot lights. Only the two head lamps remain real lights. In the real picture the six pools go to the lamps nearest a point 12 m ahead of the car (the road the camera sees), and fade at the edge of that set (giFade), so none pops. The street lamps are a downward cone of 34 degrees with a soft edge (penumbra .5; world.ts writes each mood's own cone every frame, narrowed only while `lampCone` is set) over a flat skirt at 30% of its peak out to 72 degrees from nadir, cut off by 82 (`lampSkirt`; `streetLampProfile` x < 0, real receivers only): the pool under each lamp, and between the pools enough light that the lane paint reads (the player steers by it) and the long streaks on the wet road are lit. The asphalt's darkness between the lamps is its wet albedo's (ROAD), not the lamps': the cone alone (m3b) starved the carriageway black and lost the markings; the batwing (`lampFloor` > 0, e.g. .12: that share straight down, rising to the peak at 65 degrees) lit the road between the lamps as brightly as under them. The player's head lamps are a 1986 halogen low beam in the real picture (1,500 cd at this scene's scale, a tenth by day; `headLamps`, world.ts's 18 put back on release), so the paint ahead of the car reads under them. |
| Shop pools | period-city/shop-light.ts (CITY's) | The pavement light before each lit front. Rule F2: LIGHT sets its live `shopPoolLight` per mood (light at the facade, its fall toward the kerb, the curb face's share) and restores CITY's values on release. |
| Bounce | world-gi.ts | world.ts sets the bounce emitters from its own levels; `afterGi` scales them to the photograph's fixtures (lamps by their level against the night and the `lamps` switch, shops by `shops`, the fill by the mood's share), so a fixture's pool, halo, rain light and bounce go together. |
| Lamp lenses and halos | `real/light-halos.ts` | One instanced draw: each lamp's lens as a white-hot core (never under 1.5 px; energy kept) inside a tight halo of its own colour scattered by the wet air and a wider glow whose width holds its angle (2.2% of the lamp's distance, at least 0.9 m), attenuated by the same haze. |
| Rain | `real/rain.ts` | One instanced draw of world-anchored streaks in three depth bands (9, 26, 70 m boxes, each centred ahead by 42% of its size) plus 5 m boxes round the first twelve lights it catches (the six nearest lamps, the head-lamp beams, then the lit shop fronts: drizzle spent where the drops are backlit), 8000 drawn drops (shares .24 / .28 / .13 / .35), each standing for its box's volume at one density (50 drops of 1.5 mm per cubic metre, a steady rain's tenth of a downpour's cross-section, the rest left to the haze; a streak stands for at most 400: near 19, middle 392, far 400, light boxes 27), each the drop's motion relative to the camera over a 1/250 s exposure (many short bright strokes, as the target; 1/90 s drew few long thin lines), as bright as its drop's area over the streak's (no floors), lit per drop by the nearest lamps (through their cone and, at its share, their skirt), shop fronts and head lamps inside their beams (box slots by instance, so a light rain still reaches every light), scattered forward (Henyey-Greenstein g 0.7). On the pipeline's late layer (`real/late.ts`, layer 4: depth tested against the world and the cars). The 2D canvas rain overlays are off in the real picture. |
| Stars and moon | `real/light-stars.ts` | A clear night's few bright stars as fine points and the moon's disc over the uncovered sky (layer 1). |
| Published values | `real/light-state.ts` | `realLight`: exposure (relative to the pipeline's base), white balance, bloom share, rain in the picture, wetness, night, cloud, haze colour, density and ground mist, the street-lamp fixture. Handed to the pipeline with `useRealLight`. |

## Live switches

`window.__soraReal.configure('light', { ... })`: `rig` (1 real rig, 0 the clean rig), `rain` / `cloud` (-1 follow the
mood, else force), `sky`, `analyticLamps`, multipliers `exposure`, `lamps`, `shops`, `windows`, `fog`, `fill`,
`environment`, `deck`, `halos`, `rainDraw`, `rainGain`, `wind`, `stars`, `mist` (-1 three's own exp2 fog),
`lampFloor` (the street lamps' batwing: its share straight down; 0 the cone), `lampCone` / `lampPenumbra` / `lampSkirt`
(the cone's half-angle in degrees, 34, its soft share, .5, and the skirt round it, .3; cone 0 keeps world.ts's 60),
`headLamps` (the player's low beam in cd, 1500; 0 world.ts's), `sunDisc` (the sun's disc as drawn, 40; 0 the
physical disc), `whiteBalance` (0 neutral, 1 the mood's).

## Daylight as a photograph

Calibrated against three's ACES filmic at the pipeline's base exposure (scratch calculation, then frames): a sunlit
white wall just under the shoulder (sRGB about 240), sunlit asphalt in the low mid-tones (about 60-110 by the sun's
height), shaded asphalt about 40-60 and bluish, sunlit foliage saturated (about 120, 150, 50), a blue zenith (about
145, 165, 185 at a sunrise sun, lighter by the afternoon), the horizon pale. The hemisphere fill is only the ground's
bounce: the sky's own PMREM is the sky light. Golden hours and dawn warm the white balance (a camera set higher).

## Units

Pre-exposed scene-linear: the night's street lamps keep candela (inverse square, decay 2), and each mood's sun and sky
are set in that scale as a photograph of that hour balances them against the lamps; `exposure` is the camera's
remaining bias, locked per mood (no auto-exposure). Fog and mist densities are per metre.
