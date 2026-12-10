# The real picture: light and air (rounds 26-27, LIGHT)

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
| Sky | `real/light-sky.ts` | Single-scattering atmosphere (Rayleigh + Mie + ozone's absorption, Nishita; light-moods.ts) for the sun or moon in a 16 x 32 lookup, blended to the CIE overcast deck, whose underside lies in soft lighter and darker banks (`skyBanks`: four rotated value-noise octaves, .7-1.3 of the deck's mean, melting into an even haze toward the horizon), plus the city's light: a clear night's dome low over the horizon, under cloud the deck's whole underside lit from below, rising from .4 of the glow overhead to twice it at the horizon (`cityGlow * (1 + cloud)` in the drawn sky and in `horizonRadiance`, the haze and the far blocks). Tokyo's rainy night: a dark blue-grey deck (.046, .054, .076) as the target's sky samples between and on its banks (round 27: violet-blue, below). Drawn straight into our own 512 HDR cube (the visible background: three converts an equirect background once per texture, so a rebuilt sky would never show) and a 256 cube filtered without the sun's disc into a 256 PMREM (the scene environment). Rebuilt only when what is seen moves by 4% (15% at once, otherwise at most every 0.75 s; the light's direction counts only where a clear sky or the sun shows it). The first rebuild (and a forced one) draws everything at once; one during a race (Tokyo's chapter dawn, the weather's cloud, a late route's golden hours) is spread over frames and swapped at the end: the lookup 8 rows a frame into a second array, then the hidden one of two background cubes, then the environment's source, then the PMREM filter and the swap, so what is seen and what lights it change in the same frame (in-page with gl.finish: 1.1-1.9 ms at once, at most 0.4 ms a step; the GPU share unmeasured). A restored WebGL context (three re-creates the targets empty) forgets the drawn state, and the next update draws it all at once. Single scattering's dark orange last degrees above the horizon are lifted by 3.4 degrees (multiple scattering's haze). In twilight the lookup adds the blue hour's multiply scattered sky (`twilightScatter`): 0.8 of single scattering's zenith at 3 degrees down, deep blue all round and a little brighter low and toward the set sun, ten times less per 3 degrees the sun sinks below that, nothing with the sun 6 degrees up (single scattering alone goes black away from a set sun and collapses 600 times from 3 to 7 degrees down). Under the moon (daylight under .3) the sky keeps the night's gain; the dusk's gain is the set sun's (Kyoto's blue hour at .22 had drawn a moonlit sky as bright as day). By day the sky stands to the sun as a clear city sky does (gain 10, 20 before day4): on level ground the sun gives 2.7 times the sky's light at 30 degrees up, 1.2 at 10, 3.5 at 45 (turbidity 3-4; gain 20 gave 1.3 at 30, a hazy day's grey, flat shadows and a pale zenith); the gain moves between night, dusk and day by ratios. Under half cover the cloud is broken (`skyBroken`; `clouds` 0 the even blend toward the deck): a layer of cumulus over the city (`skyBanks` and a finer value noise, projected on a flat layer, so the cells shrink and thin toward the horizon), its cover the mood's cloud, sunlit tops toward the sun (the key's colour and intensity over pi) and undersides lit by the sky (by day twice the zenith's light, at dusk the glow toward the set sun), so a low sun gilds them; the sun's disc goes behind them. From half cover up the deck closes over as before. The sun's disc is drawn clipped at 40 (scene-linear before exposure: white through any mood's exposure), not at its physical 1.2e5 times the sky beside it: the pipeline's bloom is a lens glare sized for lamps, and the physical disc spread a white veil over a third of arcade 2 by day (`sunDisc` 0 draws it physical). |
| Air | `real/light-fog.ts` | The scene's fog in the real picture: three's exp2 haze plus a ground mist thinning with height (6 m scale height), integrated analytically along each ray from the camera's own height over the road (chase, bumper or aerial), so the street's far end and the hollows fill while tower tops stand clearer. One extra branch in three's fog chunks, selected by a sentinel (a linear `Fog` with negative far) no stock fog uses; patched while a real world lives and put back as three ships it when the last one is disposed (review 2 #4: a pixel or clean world built after a visit compiles what a fresh load does; real/light.ts counts the holders). Its colour by direction (critique 2's C3): the horizon away from the light (the one colour before) mixed toward the horizon toward it by a Henyey-Greenstein phase of g `hazePhase` (.7) against the sky's light, as a share from straight away (0) to straight toward (1), the toward colour at most `hazeToward` (3) times the away colour's luminance; two uniforms shared by every built-in program and by shader materials that merge three's fog uniforms after the patch, a normalize and a pow per fogged fragment. At g .7 it shows only within some 40 degrees of the sun (a fifth of the way at 30 degrees, 3% at 60): tokyo 1:0.9 and kyoto 0:0.5 look across or away from it and do not change (output/r26/light/sweep/c3). A city street's dawn mist is half the hour's own again (×1.5; ×3 in the valleys and over water): Tokyo 1:0.9's street end down the road went from (89, 101, 85) to (75, 83, 67), the frame's median 66 to 60 (sweep/c3/sheet-c3.png). |
| Lamp pools | world-gi.ts / street-pools.ts field | Spot level 2: all six lamp pools and five shop spills are drawn by the existing analytic world-space field (inverse square, per-fixture colour), none as three.js spot lights. Only the two head lamps remain real lights. In the real picture the six pools go to the lamps nearest a point 12 m ahead of the car (the road the camera sees), and fade at the edge of that set (giFade), so none pops. The street lamps are a downward cone of 34 degrees with a soft edge (penumbra .5; world.ts writes each mood's own cone every frame, narrowed only while `lampCone` is set) over a flat skirt at 30% of its peak out to 72 degrees from nadir, cut off by 82 (`lampSkirt`; `streetLampProfile` x < 0, real receivers only): the pool under each lamp, and between the pools enough light that the lane paint reads (the player steers by it) and the long streaks on the wet road are lit. The asphalt's darkness between the lamps is its wet albedo's (ROAD), not the lamps': the cone alone (m3b) starved the carriageway black and lost the markings; the batwing (`lampFloor` > 0, e.g. .12: that share straight down, rising to the peak at 65 degrees) lit the road between the lamps as brightly as under them. The player's head lamps are a 1986 halogen low beam in the real picture (1,500 cd at this scene's scale; `headLamps`, world.ts's 18 put back on release), so the paint ahead of the car reads under them. By day they keep 3e-4 of it (a lamp's beam beside the sun's 2.6): at the old tenth, 150 cd threw a pool brighter than sunlight on the road beside the car (Yokohama's chapter 14, nara-1986 by day). |
| Shop pools | period-city/shop-light.ts (CITY's) | The pavement light before each lit front. Rule F2: LIGHT sets its live `shopPoolLight` per mood (light at the facade, its fall toward the kerb, the curb face's share) and restores CITY's values on release. |
| Bounce | world-gi.ts | world.ts sets the bounce emitters from its own levels; `afterGi` scales them to the photograph's fixtures (lamps by their level against the night and the `lamps` switch, times LAMP_SPILL 4: at world.ts's own level an office front beside a lamp stayed as dark as one between lamps, at 10 the whole front turned orange; shops by `shops`; the fill by the mood's share), so a fixture's pool, halo, rain light and bounce go together. Tokyo's rainy night fills every wall away from the lamps with (.075, .08, .095) at full share: dark, never black, its tiles readable as the target's (sRGB 30-45). |
| Lamp lenses and halos | `real/light-halos.ts` | One instanced draw: each lamp's lens as a white-hot core (never under 1.5 px; energy kept) inside a tight halo of its own colour scattered by the wet air and a wider glow whose width holds its angle (2.2% of the lamp's distance, at least 0.9 m), attenuated by the same haze. The wider glow's strength falls with (0.9 / width)², so it keeps its energy as it widens and a row of far lamps no longer sums into an orange band (Codex's critique 3, B7). The fixture's own lens (scenery.ts `realLampLens`) glows with the lamps' intensity and is dark by day. Every additive layer of ours (halos, stars, rain) adds its light and keeps the frame's alpha, the pipeline's 1 - gloss (`ADD_LIGHT_KEEP_ALPHA`: RGB One/One, alpha Zero/One); with three's AdditiveBlending each quad's alpha 1 erased the wet reflections behind its whole rectangle. |
| Rain | `real/rain.ts` | One instanced draw of world-anchored streaks in three depth bands (9, 26, 70 m boxes, each centred ahead by 42% of its size) plus 5 m boxes round the first twelve lights it catches (the six nearest lamps, the head-lamp beams, then the lit shop fronts: drizzle spent where the drops are backlit), 24,000 drawn drops, each standing for its box's volume at one density (75 drops of 1.5 mm per cubic metre, a steady rain's seventh of a downpour's cross-section, the rest left to the haze; a streak stands for at most 400), each the drop's fall plus a third of the camera's own motion (the full share drew a radial zoom out of the vanishing point) over a night photograph's 1/40 s exposure (long, thin, faint, near-vertical lines as the target's; 1/250 s drew sparse short bright strokes that read as snow), in a still night's 0.7 m/s wind (`wind`), as bright as its drop's area over the streak's (no floors) and never brighter than .12 scene-linear (`RAIN_PEAK`: a drop in front of the lens had outshone the halo it crossed), lit per drop by the nearest lamps (through their cone and, at its share, their skirt), shop fronts and head lamps inside their beams (box slots by instance, so a light rain still reaches every light), scattered forward (Henyey-Greenstein g 0.7). On the pipeline's late layer (`real/late.ts`, layer 4: depth tested against the world and the cars). The 2D canvas rain overlays are off in the real picture. |
| Stars and moon | `real/light-stars.ts` | A clear night's few bright stars as fine points and the moon's disc over the uncovered sky (layer 1). The ray comes from the full-screen triangle's own clip position and a pixel's angle from its screen derivative, so any viewport (the resolution ladder's scaled world) draws the same sky. |
| Published values | `real/light-state.ts` | `realLight`: exposure (relative to the pipeline's base), white balance, bloom share, rain in the picture, wetness, night, cloud, haze colour, density and ground mist, the street-lamp fixture. Handed to the pipeline with `useRealLight`. |
| Street canyon | `real/light-skyview.ts` | The sky's light at each point as the share of the sky the street's frontages leave it (critique 2's C1): per course metre each side's nearest frontage (CITY's lots), as tall as the steepest block on that side looks from the road; around the car a 512 m map (2 m texels, one half-float texture: three's 16 texture units are nearly all taken by the real road's 15) of each texel's distance to both frontages, their tops and the street's direction, written on the CPU each 32 m. Every lit material takes it in three's `lights_fragment_end` (patched while a real world lives and put back after, as the fog): an upward face (cos eL + cos eR) / 2, a wall across the street 1 - sin e of the opposite top, along it 1 - 3/8 (sin eL + sin eR), blended by the normal, on the ambient, hemisphere and environment light, the blocked share given back at `skyViewBounce` (.35: the frontages' own light); the environment reflection likewise where the reflected ray meets a frontage below its top. Darkest-tenth mean luma (sRGB) before -> after: Nara 0:0.5 19.6 -> 15.5, Tokyo 1:0.9 16.0 -> 12.6, Kyoto 0:0.5 17.2 -> 10.6 (sweep/sky2). It does not know eaves, canopies, tree crowns or side streets; the map's far edge (some 360 m ahead) fades over 24 m. Cost (paired, 240 pairs): .25 ms [.12, .43] at Tokyo 1:0.9, .18 [-.10, .52] at Kyoto 0:0.5 (output/r26/light/perf/sky-*). |
| The road's wetness | `realRoadWetness` (light-moods.ts), world.ts | The photograph's road: world.ts's damp at the hour's share (`damp`: a clear moonlit mountain night 0, so arcade 0's road is dry; Tokyo's rainy night, the harbour, dusk and day 1, as world.ts sets them) and wet by any rain (at least 1.25 times the rain in the picture, and the race's weather). world.ts reads it (`realLightState.wet`) for the road while the real rig draws; world.ts's damp .6 on a clear night was the pixel art's painted sheen. |
| Far land | `real/light-farland.ts`, period-city/far-land.ts's `update` | A route's land to the horizon (period-city/far-land.ts) is drawn outside the scene's light and fog in the cutscene repaints' paint: a lavender haze, blue-violet ridges, a pink day tint. Under the real exposure Irohazaka's valley and Aizu's range came out saturated violet (coordinator m7g; the same with C3's haze off: it never reached them). In a real world the land fades over the plan's own reach into the scene's haze colour (`realLight.fog`; toward the plan's low sun a third of the way to C3's warm haze, as its sunward side spans some 90 degrees), and its own palette, the plan's ridges and the canopy are lit at a dark forest's share of that horizon (`FOREST_SHARE` .2: conifers some kilometres out at a fifth of the sky behind them), the ridges in the forest's own green, the snow the light's white. Over the pixels the repaint drew violet: Irohazaka 103,86,113 -> 107,101,110, Aizu 68,54,74 -> 100,85,84 (output/r26/light/sweep/far3/sheet-far3.png). `farLand` 0 keeps the paint (A/B). |
| Sun shadows | `real/light-casters.ts`, PIPELINE's cache (`real/shadows.ts`, pass.ts) | The key light is PIPELINE's static shadow light, and LIGHT marks its static casters (`markStaticCaster`): every casting mesh on the camera's layers except the race's cars, anything named or flagged moving (people, flags, banners, nobori, curtains, sprites, trains, boats, traffic: `userData.realMoving`) and, with `stillPlants` 0, NATURE's swaying plants. Marks are walked again whenever CITY's `periodCityAttachments` count, the scene's children or the cars change, and the map is redrawn that frame (`needsUpdate`): a chunk that streams in casts in its first drawn frame (drive3: a 400 m seek, five chunks built at once, cached against uncached 0.000% at frame 0; a 200 m drive with three far chunks attaching, 0.03% mean, within the redraw null). The light and its target step together on a whole-texel grid of `shadowStep` metres along the light's own axes, the box a step wider; its direction is held until the sun turns 0.1 degree. Cost (paired, M4 Max under load, 240 pairs): the shadow pass 0.7-0.9 ms a frame cached or not (Nara .71 [.32, 1.03], Tokyo .88 [.30, 1.73]); the cache draws 70-75 fewer draws and .26-.39 M fewer triangles a frame, a GPU saving under the noise (Nara -.03 [-.77, 1.01], Tokyo .19 [-.27, .74]); the cars alone about .3-.5 ms (170 draws). Over the 0.3 ms budget, so the crowns' shadows stand still (`stillPlants` 1): they take the wind's pose of the last redraw, a few times a second at speed and never while standing. The trees (review 2 #3): TreeBatch refills its shadow batches from the camera every frame, each tree at its level of detail; cached as filled, every tree crossing a level changed the static counts and redrew the map, on Irohazaka at 100 km/h (60 frames a second) on 50.5% of frames at 0:0.5 and 45.3% at 0:0.25 (16.3% and 10.5% with the plants drawn every frame). Now they are held (`holdTrees`): a static copy of each batch, on the static layer alone, refilled after TreeBatch.update only when the key's frame steps or the marks are made again; the batches cast nothing meanwhile, and for themselves in PIPELINE's whole walk. Redraws 19.2% and 12.5% of frames (sweep/forest3), then 12.7% and 12.5% once the light's distance is held to a sixteenth of a metre: world.ts turns its key a little every frame where the sun moves, and the direction's length in its last bits moved the snapped light with its target still (Tokyo 1:0.9 stepped 21.4 times a second, 36.7% of frames redrawn; now 4.8, 9.2%; Irohazaka 0:0.5 9.5 to 5.3; sweep/forest4, forest5). Paired, 200 pairs, the cached frames 0.46 m apart (perf/forest-iro2, forest-iro25): the pass .08 ms [-.28, .50] held against .97 [.64, 1.14] before at 0:0.5, .61 [.28, .96] against .48 [.18, .75] at the sparser 0:0.25 (within the noise); the cache against the whole walk at the same frame saves .91 [-.08, 1.42] and 1.93 [1.53, 2.53] held, .40 [-.22, .75] and .84 [.18, 1.32] before. Between steps the cached trees keep the last step's levels and wind pose (cached against whole: 0.95% of pixels differ, leaf dapples; sweep/null1/sheet-null.png). Aizu's key is unlit in every chapter probed (the photograph's sun below the horizon): no shadow pass there. |

## Live switches

`window.__soraReal.configure('light', { ... })`: `rig` (1 real rig, 0 the clean rig), `rain` / `cloud` (-1 follow the
mood, else force), `sky`, `analyticLamps`, multipliers `exposure`, `lamps`, `shops`, `windows`, `fog`, `fill`,
`environment`, `deck`, `skyGain` (the clear sky's radiance), `halos`, `rainDraw`, `rainGain`, `wind` (m/s, .7), `stars`, `mist` (-1 three's own exp2 fog),
`shadow` (the key's shadows, 1; -1 world.ts's golden-hour opening: the day sky's own light now opens them), `clouds`
(broken cloud below half cover, 1; 0 the even blend), `dryRoad` (the photograph's wetness, 1; 0 world.ts's),
`lampFloor` (the street lamps' batwing: its share straight down; 0 the cone), `lampCone` / `lampPenumbra` / `lampSkirt`
(the cone's half-angle in degrees, 34, its soft share, .5, and the skirt round it, .3; cone 0 keeps world.ts's 60),
`headLamps` (the player's low beam in cd, 1500; 0 world.ts's), `sunDisc` (the sun's disc as drawn, 40; 0 the
physical disc), `whiteBalance` (0 neutral, 1 the mood's), `shadowStep` (the key's cached frame step in metres, 8; 0
every caster every frame with world.ts's texel snap), `stillPlants` (1 the swaying plants cached with the scenery, their
shadows still; 0 drawn every frame), `holdTrees` (1 the trees' shadow batches held as a static copy between the key's steps; 0 cached as the camera fills them), `skyView` (the street canyon, 1; 0 off), `skyViewBounce` / `skyViewGlint` (the blocked
sky's replacement for the diffuse light and the reflections, .35), `hazePhase` (the haze toward the light's g, .7; 0
one colour), `hazeToward` (its luminance cap over the away colour's, 3), `farLand` (the far land in the real air, 1; 0 the repaints'
paint), `drift` (the clouds' wind, 6; 0 still), `keyAim` (the golden key at the photograph's sun, 1; 0 world.ts's 30
degrees), `cones` (the lit wet air in the lamps' cones, 1; 0 off), `skyHold` (the twilight's graduated filter on the
visible sky, 1 the mood's; 0 off), `skyFade` (a finished sky rebuild fades in over twelve frames, 1; 0 swapped at
once), `aoWeight` (the mood's weight on PIPELINE's ambient occlusion, published as `realLight.ao`, 1; 0 the
pipeline's own), `flood` (the landmarks' floodlighting against the mood's, 1).

## Daylight as a photograph

Calibrated against three's ACES filmic at the pipeline's base exposure (scratch calculation, then frames): a sunlit
white wall just under the shoulder (sRGB about 240), sunlit asphalt in the low mid-tones (about 60-110 by the sun's
height), shaded asphalt about 40-60 and bluish, sunlit foliage saturated (about 120, 150, 50), a blue zenith (about
145, 165, 185 at a sunrise sun, lighter by the afternoon), the horizon pale. The hemisphere fill is only the ground's
bounce: the sky's own PMREM is the sky light. Golden hours and dawn warm the white balance (a camera set higher).
The sky's air holds ozone (300 Dobson units in a layer peaking at 25 km, as Bruneton 2017): without it the sky lit
by a low sun came out cyan-green, a wall facing away from a 6-degree sun taking G above B, and Tokyo's sunrise frame
green throughout (critique 2's C2; switching off the environment, fill, mist and fog one at a time pointed at the sky's
light). Its Chappuis band and Rayleigh's scattering are averaged over each linear sRGB channel's sensitivity (CIE 1931
through sRGB's matrix), not taken at 680, 550 and 440 nm: the band peaks at 600 nm, inside the red channel, so ozone
takes red first (2.66, 1.71, 0 per 1000 km at its peak) and Rayleigh's red is 7.33 per 1000 km, not 5.8. At the single
wavelengths ozone took green three times as fast as red and turned the sky of a set sun magenta (round 26 m7b,
kyoto-1986:0:0.5, the sun 1.24 degrees down, so no direct light: walls, road, white paint and sky pink-mauve). The
sky's light there, R : G : B at unit luminance (upward face; a wall facing away from the sun; the fog, the horizon away
from it; the zenith): before ozone .96 : 1.02 : .93, 1.16 : .99 : .69, 1.45 : .91 : .52, .84 : 1.02 : 1.25; ozone at
single wavelengths 1.19 : .91 : 1.35, 1.47 : .85 : 1.04, 1.84 : .77 : .79, 1.00 : .93 : 1.73; now .79 : 1.01 : 1.49,
.93 : 1.00 : 1.21, 1.13 : .96 : .99 (the pink band opposite the set sun), .70 : 1.00 : 1.84 (a blue zenith). The sun's
own colour at 2 degrees: 2.25 : .73 : .04 before, 2.48 : .65 : .05 at single wavelengths, 1.85 : .84 : .07 now (orange,
G well above B); at Tokyo's 10.9 degrees 1.30 : .97 : .45, 1.39 : .94 : .50, 1.18 : .99 : .54. In the frames
(output/r26/light/sweep/fix2/sheet-fix2.png, sRGB): Kyoto's crossing paint (brightest tenth) 236,209,165 before ->
233,197,159 at m7b -> 222,197,159; its concrete wall 155,114,54 -> 133,70,43 -> 96,71,44 (darker: the street canyon
and a twilight sky ozone dims by a third); its sky 187,190,177 -> 173,147,174 -> 131,150,176. Tokyo 1:0.9's facade
120,132,114 (G - R +12, G - B +18) -> 113,119,110 (+6, +9) -> 112,122,113 (+10, +9); Nara's day frame does not move.

## Round 27

Sheets and measurements: `output/r27/light/` (sheets/, perf/). Every sheet is BEFORE | AFTER | the course's mock-up.

**The sky's GPU work inside the timed frame** (Codex review 3 #16). world.ts calls `RealLighting.drawSky` right after
the real pass's `beginFrame`, so the cube draws land inside the frame the GPU timer measures. Measured that way (Aizu
0:0.45, 1080p, paired): one cube render pass costs about 1 ms whatever its size (six faces of 256 or 64 alike, about
7 ms; one 512 face about 0.3-0.4 ms), and three r0.186's PMREM (GGX, 256 importance samples a texel) 24-34 ms a rebuild.
So a spread rebuild now draws one face a frame: the lookup rows, then the hidden background cube a face a frame (6
frames), the environment's source a face a frame (6), then the filter and the swap. The filter is three's older
Gaussian blur chain (`gaussianPrefilter` patches the generator's `_applyPMREM`; three's `roughnessToMip` still maps
roughness to those lods): 7.8 ms [6.8, 8.9] against 24-34 (perf/gauss-*).

**Clouds** (`real/light-sky-glsl.ts`, the sky's shader, and `cloudSunlight` in light-moods.ts). Three layers on
Earth-curved shells, each lit by the sun at its own height: cumulus at 1.5 km (heaps of value noise, a three-step light
march toward the sun: lit tops, grey bases, bright flanks near the horizon), altocumulus at 4.5 km (a mackerel field of
cloudlets in rows, each lit on its sun side, silver at thin edges) and cirrus at 10 km (fibres drawn out along the wind,
unrotated octaves so they stay streaks). Their sunlight is the transmittance of the air to that height
(`cloudSunlight`: Rayleigh, Mie and ozone along the ray, Earth's shadow where the ray's lowest point is under 1 km), so
after sunset the cirrus stays lit and reddens while the cumulus has gone into Earth's shadow (Kyoto 0:0.262, the sun
1.24 degrees down: the alto pink, the cumulus blue-grey). Their bases take the lit land and the city's glow from below.
Octaves fade by the texel's footprint (no shimmer toward the horizon). Covers: the mood's (dusk .7 alto, .45 cirrus;
day .12, .2; a low sun's golden hours and dawn .62, .4; the rainy deck hides them, with ragged scud under it). Kyoto's
0:0.5 stays a twilight (the sun 1.24 degrees down, no direct light); its glow is the high cloud the set sun still
lights. Sheets: sheets/clouds-2-a.png, clouds-2-b.png.

**Drift.** The clouds move with the wind (`drift`, 6: km of wind per 1000 s of race time) and the field is anchored to
the camera's ground position (a course does not show every course's sky). The hidden background cube is redrawn in
strips (half faces above the horizon) a frame at a time and swapped after a cycle; the first cycle after a new state
draws all twelve half faces. Nothing is redrawn under a closed deck (cloud .95 up, the hero's rainy night) or a still
clock. Paired: hero .05 ms [-.25, .41] (nothing drawn); Aizu half a face a frame .42 [-.04, .90].

**Golden hours** (`GOLDEN_SUN`, `GOLDEN_EXPOSURE`; `keyAim`). world.ts keeps its key 30 degrees up through a late
route's golden hours (the painted art's stand-in), which under the real sky lit Nara and Irohazaka as midday. The
photograph's sun now stands 6 degrees up (red four times blue through the air) and the real key is aimed at it on
world.ts's azimuth, no lower than 10 degrees (the shadow map's texels stretch along a grazing light), its target snapped
to its own texels; the camera opens a stop. Long warm shadows across the road, warm sunlit walls. Tokyo's dawn keeps
world.ts's 25-degree key over its 10.9-degree sun: aimed, its backlit street lost the sun on the ground and read grey
(sheets/day-4.png). The day's hemisphere fill halves (.1 to .05): it laid a grey floor under every shadow. Sheets:
sheets/golden-1.png (base | 14 degrees | 6 degrees | mock-up), moods-1-a.png, moods-1-b.png. Cost: no new pass; the
paired toggle is lost in the shadow cache's redraws (perf/final-nara).

**The rainy night's air** (`real/light-cones.ts`; `cones`). Each street lamp stands in a cone of lit rain and mist:
a camera-facing upright quad through the lamp's axis, and per pixel the single-scattering integral of the lamp's light
along the view ray, 2 atan(s1 / D) / D over the chord its cone cuts (D the ray's distance from the lens), for the pool's
34-degree cone (soft edge: the mean of a narrower and a wider cone) over a quarter of the skirt's share, times the wet
air's scattering (`CONE_SIGMA` .0024 per metre at the mood's halo share) over 4 pi, dimmed by the haze as the halos are
and faded out from 77 to 140 m (a far row would stack into a band). .004 lit the street like smoke (rain1), the whole
skirt filled it with amber balls of air. Paired at the hero: -.02 [-.92, .48] and -.13 [-.63, .21] ms (perf/final-hero).
The city's rainy deck is violet-blue (.04, .05, .092) over a pinker glow from the streets (.032, .022, .03): the grey
deck read as a black sky; the hero's zenith sRGB (31, 34, 39) to (39, 35, 46), the haze over the far blocks (52, 48,
68). Sheets: sheets/cones-1.png, cones-2-a.png, cones-2-b.png, murk-1.png.

**Exposure per mood** (round 27, scene-linear multiplier the pipeline applies; base in brackets where it moved). Golden
routes: nara 0:0.5 3.58 [1.8], nara 0.5:0.05 3.30 [1.8], irohazaka 0:0.3 3.60 [1.8], irohazaka 0.5:0.45 3.45 [1.8];
Tokyo dawn 1:0.3 1.8; dusk/twilight: aizu 0:0.45 1.23, aizu 0.5:0.118 1.11, kyoto 0:0.262 1.16, kyoto 0.5:0.453 1.10;
Tokyo's rainy nights 0:0.3, 0:0.62, 0:0.95 1.0. No frame clips more than 0.8% of its pixels (base: Aizu 0:0.45 5.3%)
or sinks: the ground's mean within a tenth of base's on every mood but irohazaka 0.5:0.45 (backlit, .28 against .33).

**Pass 2: the hours** (after the coordinator's review of pass 1; merged with the other areas' first passes).
Sheets: sheets/pass2-golden.png, pass2-dusk.png, pass2-rain.png (BASE | PASS-1 | NOW | mock-up); histogram notes
p2final/histogram.txt.

- Golden hours: pass 1's stop of exposure washed the sky white and lifted the haze. The photograph's sun now stands
  2 degrees up (`GOLDEN_SUN`, the mock-ups' minutes before sunset; the key still no lower than 10 degrees), the camera
  opens a third of a stop (`GOLDEN_EXPOSURE` .35, metered for the sky and the sunlit faces), the haze thins by 45%
  (`GOLDEN_CLEAR_AIR`), the hemisphere fill rises 2.5 times so the shade falls blue (`GOLDEN_SHADE_FILL`) and the
  street lamps come on at a fifth of their night light (`GOLDEN_LAMPS`, halo .2). Amber light on the crowns and walls,
  long shadows, the sky cream at the sun's horizon and blue overhead. The deep shade under the cedars still crushes
  (Irohazaka 0:0.3: 9% of pixels under 2% luma).
- Blue hour (`TWILIGHT_EXPOSURE`): the camera opens as the set sun sinks, nothing at half a degree up, a stop from 4.5
  degrees down (just after sunset the sky toward the sun is still bright cream: Kyoto 0:0.262 at a full stop was 2.3
  scene-linear, white). Kyoto 0.5:0.453 (sun -3.8) went from black to a readable street under a blue sky. The sky model
  holds ozone and the twilight's multiple scattering: at Kyoto 0:0.262 after exposure the zenith is (.14, .25, .53), the
  horizon toward the set sun (2.7, 1.9, .75), away from it (.27, .14, .20). Not reached: the deep violet zenith and the
  salmon cloud bases of the mock-ups' dusks (Aizu 0:0.45 stays pale: its sky just after sunset is bright).
- Rainy night: the city deck about twice pass 1's, violet-blue (.055, .06, .12) over an orange-pink glow from the streets
  (.075, .042, .04); it silhouettes the towers and wires at 0:0.3 and 0:0.62 and the haze over the far blocks takes the
  glow. The night's wall fill up 40% (giFill .105, .112, .133): Tokyo 0:0.3's left wall sRGB about (65, 48, 43).
- Rain by day: a darker exposure (`RAIN_DAY_EXPOSURE` .35 off), the street lamps at .35 of their night light with a halo
  (`RAIN_DAY_LAMPS`, `RAIN_DAY_HALO`), the head lamps with them (through `lampLevel`).
- For the car layer: `realLight.key` (colour at unit luminance, intensity, direction toward it) and `realLight.fill`
  (sky and ground colours, intensity) are published every frame beside `exposure` and `white` (real/light-state.ts).

Exposure per mood after pass 2 (scene-linear, through the pipeline's base): aizu 0.5:0.118 1.81, aizu 0:0.45 1.32,
irohazaka 0.5:0.45 2.35, irohazaka 0:0.3 2.43, kyoto 0.5:0.453 2.14, kyoto 0:0.262 1.48, nara 0.5:0.05 2.28, nara 0:0.5
2.42, tokyo 1:0.3 1.8, Tokyo's rainy nights 1.0, tokyo 1:0.9 in rain 1.17. Clipped share at most 1.2%; the share under 2%
luma 0.5-9% (the most under Irohazaka's cedars).

**Pass 3: golden finished, dusk lit** (after the coordinator's review of pass 2). Sheets: sheets/pass3-golden.png,
pass3-dusk.png, pass3-rain.png (BASE | PASS-2 | NOW | mock-up), pass3-rain-day-deck.png, pass3-weather-strip.png,
pass3-dark-irohazaka-0-0.3.png; numbers p3final/histogram.txt.

- Golden lamps glow at the lens and throw nothing. Pass 2's fifth of the night's lamps and the player's head lamps
  (300 cd through `lampLevel`) laid a milky pool round the car on every golden frame. The frame now carries the lamps'
  thrown light (`lampIntensity`: pools, cones, gathered spill, published as `realLight.lamps.intensity`) apart from
  their glow at the lens (`lampLens`: the halos); at golden the first is 0, the second a fifth of the night's. The head
  lamps follow their own share (`headLamps`: the night's, or .03 of it in rain by day), so they are off at golden and
  on a dry day. Note for SCENERY and NATURE: `realLight.lamps.intensity` is 0 at golden, so their lamp-lens glow and
  the crowns' lamp light go dark there; the halos carry the glow.
- Golden shade: sky fill under the crowns and the sunlit ground's warm bounce, real picture only. The key's colour is
  set at unit luminance, so a 2-degree sun stands about ten times brighter than its own sky could light the shade (the
  sky's irradiance at 2 degrees is .13 of a horizontal face's against .42 at 30). The hemisphere now goes to
  `GOLDEN_FILL` 1.4 with a blue sky colour (`GOLDEN_FILL_SKY` .5, .66, 1) and a ground term of the key's own colour at
  .55 (`GOLDEN_BOUNCE`). Exposure is unchanged. Under 2% luma: irohazaka 0.5:0.45 4.0% to 2.3%, 0:0.3 9.0% to 4.4%,
  nara 0.5:0.05 1.5% to 1.4%, 0:0.5 4.3% to 1.8%; the sky stays unclipped (white in the upper 40%: .12% and .08%, as
  pass 2; the clipped share there is saturated maple red). What stays under 2% is FRAME's ambient occlusion (ao 1, intensity 1.5) on the
  shoulders by the rails, the gutters and the crowns' interiors: with `configure('pipeline', { ao: 0 })` Irohazaka
  gives .7% and 1.8% (noao/). Not changed: FRAME's area.
- The twilight's graduated filter (`SKY_HOLD` 1.5 stops, `skyHold`). Over the background cube only (the sky dome and
  its clouds as seen, and so what the wet road mirrors; never the environment the scene is lit by), graded from the
  horizon band (full at 1 degree) to the full hold at 12.6 degrees up. Saturation +35% and a blue-violet tint
  (1.04, .93, 1.16 at unit luminance) ride with it. It holds from the sun 1 degree up down to night (none under the
  moon), and the camera opens half a stop as it holds (`HOLD_LIFT`), so the street rises while the sky stays held:
  the zenith (sRGB, pass 2 in brackets) at Aizu 0.5:0.118 94,100,158 [144,154,188], Kyoto 0.5:0.453 45,47,89
  [79,85,122], Kyoto 0:0.262 110,113,162 [167,175,197]. The altocumulus thins toward the horizon at twilight
  (`altoHorizon`, .25 of the cover kept low). Redrawing the background cube when only the hold moves costs no
  environment rebuild.
- Each cloud takes the sun at its own elevation. A cloud 200 km toward the sun sees it 1.8 degrees higher than
  the camera does (e + distance / 6360 km), so after sunset the clouds toward the set sun stay lit salmon and pink
  while those overhead have gone into Earth's shadow. A 128 x 3 half-float lookup of `cloudSunlight` per layer
  (-12 to 30 degrees) is built once; the shader samples it at each cloud's own elevation. Aizu 0:0.45's altocumulus
  overhead is lit salmon at -0.4 degrees.
- A lit town at dusk: the dusk key's shops 1.1 (.9), their pools .8 (.6), upper windows .6 (.45), ground windows .8 (.7),
  window gain 3.5 (1.6), diffusers 3.5 (2), signs .5 (.35). Kyoto's machiya windows read warm and the crown by each lamp is
  lit from below; Kyoto 0.5:0.453's torii and riverbank stay dark (no lamps there).
- Aizu 0:0.45: the course looks away from the set sun (the view's dot with the sun's azimuth -.57), so its horizon
  ahead is the anti-solar band: warm cream (191, 170, 129), mirrored on the wet road (184, 156, 125). The orange band
  the mock-up puts ahead needs the sun's azimuth there, which is world.ts's.
- Rain by day: the deck's banks swing .7 of its mean (.28) and come down to about 6 degrees, and the scud thickens
  near the horizon; darker patches low, lighter above (sheets/pass3-rain-day-deck.png). Head lamps .03 of night.
- The weather's change (tokyo:1:0.3, the race rain set to 1, sheets/pass3-weather-strip.png): the road wets and darkens
  smoothly, but the sky steps. The background cube is swapped after each spread rebuild, at frames 20, 34, 46, 60, 72,
  86 and 98, with mean sky differences of 7-30 sRGB levels at a swap against 1.5-2 between frames. A cross-fade
  between the two cubes is not built: three's background shader takes one cube, and a dome mesh of LIGHT's own would
  fight pass.ts and the car layer, which clear `scene.background` for their passes. Proposed: a two-cube background
  in PIPELINE's sky pass, or a hold of the visible cube with only the environment rebuilt during a change.

Exposure per mood after pass 3: aizu 0.5:0.118 2.56, aizu 0:0.45 1.85, irohazaka 0.5:0.45 2.35, irohazaka 0:0.3 2.43,
kyoto 0.5:0.453 3.01, kyoto 0:0.262 2.10, nara 0.5:0.05 2.28, nara 0:0.5 2.42, tokyo 1:0.3 1.8, the rainy nights 1.0,
tokyo 1:0.9 in rain 1.17. Paired GPU cost at 1080p (80 pairs): the grad at Aizu 0.5:0.118 .11 ms saved [-.58, .58]
(none), drift there -.07 [-.63, .08]; the round's light work as a whole at the hero -.03 [-.55, .64] and Irohazaka 0:0.3
-.78 [-5.16, .69] (within the noise) (perf/pass3-*).

**Pass 4: the weather's sky, the dark dusks, Aizu's horizon, AO at golden** (after the coordinator's review of pass 3;
merged with CITY's passes 2-3, ROAD's long wet columns and FRAME's second pass). Sheets: sheets/pass4-golden.png,
pass4-dusk.png, pass4-rain.png (BASE | PASS-3 merged | NOW | mock-up), pass4-weather-strip.png; numbers
p4final/histogram.txt against p4base/ (pass 3 merged).

- The sky cross-fades (`real/light-sky.ts`, `SKY_FADE_FRAMES` 12; `skyFade`). The sky keeps three cubes: the seen
  one (`scene.background`), the one a rebuild or the drift draws into, and the last state's while it fades out. At a
  swap the old cube is drawn over the new one by `fadeMesh`, a box at the far plane (depth-tested, so only where the
  sky shows; alpha 1 - share, the destination's alpha kept; layer 0, so the race camera and the reflection probe both
  see it), its share rising by a twelfth a frame; the environment is two PMREM targets blended texel for texel into the
  seen one by a fullscreen triangle at the same share. A rebuild finished during a fade waits for it; the drift waits.
  In the weather strip (tokyo:1:0.3, the race rain set to 1, still camera) the largest step of the sky's mean between
  frames went from 7.19 sRGB levels (14.75 in the brightest part) swapped at once to 0.97 (2.71); with the camera
  moving, 7.92 to 2.98. What still steps on the ground (−6, +8.5 levels at frames 9 and 13, 3.6 at 43) is ROAD's wet
  film starting (`configure('road', { film: 0 })`: every step 1.85 or less; road.ts `soraRealWet`). Paired at 1080p,
  150 pairs: a fade frame -.05 ms [-.53, .32] (perf/pass4-fade5); it runs only for the twelve frames after a rebuild.
- AO at golden (`GOLDEN_AO` .25; `aoWeight`). The light publishes `realLight.ao` (1 as tuned; .25 at golden);
  pass.ts multiplies its `aoIntensity` by it (one line; frame.ts's `RealLight` takes an optional `ao`). Under 2% luma:
  irohazaka 0.5:0.45 2.4% to 1.4%, 0:0.3 4.4% to 1.5%, nara 0.5:0.05 1.4% to .5%, 0:0.5 1.7% to .4% (on the merged
  build, 8c07046); the crowns keep their depth (weights .5, .3 and .2 tried: .5 left 0:0.3 at 2.8%).
- Aizu's set sun ahead (`REAL_SUN_AZIMUTH`, `realSunAzimuth` in real/light.ts). The real sky takes the route's own sun
  bearing (Aizu 1.74 rad, the chapter-0 straight's heading) while the sun is within 0.9 degree under the horizon,
  easing back to world.ts's by 2.3 degrees under, so chapter 0.5 (the sun 2.5 degrees under, lap 0.118, whose glow
  already lay ahead) keeps the old sky: mean change there 1.6 levels. world.ts passes the street route's id
  (`route`); the key light and the old pictures keep world.ts's bearing (Aizu's key is unlit in both chapters). Toward
  the set sun the held band and the haze take an orange tint and the band is held 0.8 stop (`HOLD_BAND`,
  `HOLD_BAND_TINT`), so it reads gold-orange rather than cream at the street's exposure; the wet road mirrors it.
- Dusk lit (`DUSK_FILL` 2, `FLOOD` 1.1, `DUSK_FLOOD_CUT` .75; `flood`). CITY's floodlit stone loses .8 of the sky's
  light under full floodlighting and its wash fades out by 14 m, so at blue hour Kyoto's 24 m great torii stood black
  against a lit sky. The floodlights now go at 1 - .75 x blue hour of the signs' level (`frame.flood`); the torii
  reads vermilion. The sky's bounce (the hemisphere fill and the world fill's share) rises by 2 x blue hour: the
  riverbank's crowns and stone lift. Kyoto 0.5:0.453 under 2% luma 2.3% to 1.0%. The rest stands: the lower halves of
  the Kyoto and Aizu streets are now brighter than the mock-ups (lower-half mean luma .44-.50 against .28-.34), and
  every stretch has lamps (world.ts's 22 m on both sides); the riverbank tree nearest the camera stands outside their
  spill.
- The inns' windows (Kyoto 0:0.262). Window gain x3, x2, x.45 and exposure .7-.8 tried (scratch): the paper screens
  read cream at every gain, not the mock-ups' amber: they are pale paper lit by the sky (CITY's `paper * .5` albedo) with
  the room's light over it, and a brighter room turns them whiter in the tone map. Not changed; the ask is CITY's
  (the paper's albedo toward night, so the room's amber carries it).
- The street canyon's eaves (tried, not adopted). Each low-rise frontage lot (shophouse, machiya, inn, house, zakkyo)
  given a 1.1 m eave at 2.9 m, the sky past its edge only beneath it; on the review frames it moved .01-.17 levels on
  average (the strip under an awning is a metre wide and the sky light there small against the shops' and lamps'), and
  before a 0.9 m clearance it darkened the awnings themselves. Patch kept: output/r27/light/eaves-tried.patch.

- The rainy city night (after the coordinator's look at the merged build: the sky a lilac sheet from horizon to zenith,
  its haze lifting the far street, the moat wall and the wet road). The deck blue (.035, .06, .15), the glow sodium
  (.05, .028, .01) and kept low: at night a tenth of it (was .4) stays over the deck's height
  (`light-sky-glsl.ts`), the night scud takes it near the horizon only (it laid an orange-brown sheet over the deck
  when lit by it to the zenith), and the haze takes half of it (`RealSky.horizon`). sRGB at 0:0.3 (pass 3, now; the
  owner's photograph real-target-v1.png): zenith (69, 53, 69), (26, 28, 43); (28, 36, 45); the low sky over the far
  blocks (127, 95, 89), (90, 70, 63); the far road's darkest fifth 51, 37 (the photograph's near road 20). The towers
  stay silhouetted. What lifts the far road now: with the environment at 0 its mean falls a further 15 levels at 0:0.3
  (100 to 85) and 24 at 0:0.62 (89 to 65), and the lamps' streaks and the film's sheen stay (sheets/
  pass4-night-road-crop.png: PASS-3 | NOW | NOW with environment 0): the sky's part is the dark blue deck the wet road
  mirrors through the environment; the rest is ROAD's reflection and film. Sheet: sheets/pass4-night.png (BEFORE |
  PASS-3 | NOW | the photograph); sheets/pass4-rain.png.
- The independent review's five findings in LIGHT's files (tests/real-picture-light-review.test.ts; each fails
  without its fix):
  1. The static marks under a stream of chunks (`light-casters.ts`): a change seen while waiting for a census walk had
     restarted the wait, so with a chunk every 80 m at speed the marks never came and every new chunk cast as a moving
     caster. A change while waiting now leaves the wait as it is and is waited for again once the marks are made (the
     census's contract: `walks` passes the begun-count read at the change once a walk begun after it completes).
  2. The golden hours' lamp lens (`realLight.lamps.lens`, cd as `intensity`): the lamps' glow at the lens, what their
     halos draw. scenery.ts's real lens reads it (one line); through the golden hours `intensity` (the light thrown) is
     0, so the lens had been dark inside its own halo (sheets/pass4-golden-lens-crop.png). CARS' glass glints
     (car-layer.ts `glassLampHeads`) read `lens` too since integration.
  3. A hold-only change (`light-sky.ts`): the background cube is drawn again and the environment kept (no environment
     faces, filter or blend; it never reads the hold), so the hold's steps through dusk cost six cube faces each, not
     twelve and the filter.
  4. The light frame's garbage (`light-moods.ts`): its two key mixes write into reused records, the light's
     transmittance, the golden bounce and the white balance's working colours into scratch; the frame copies the
     colours it hands out (it stays pure: 810 inputs give frames identical to before). About 10-12.8 kB a frame to
     3.6-4.9 kB, the rest the frame record itself.
  5. The sky shader's notes give the altocumulus 4.5 km and the cirrus 10 km, as drawn.

Exposure per mood after pass 4: unchanged from pass 3 (aizu 0:0.45 1.85, kyoto 0.5:0.453 3.01, the golden routes
2.3-2.4). Paired at the hero, 150 pairs: the round's light work (cones, drift, key aim, hold, fade) -.07 ms [-.31, .22]
(on the merged build with the night's sky, 0.00 [-.57, .47]; the night's change is uniforms only);
the AO weight at Irohazaka 0:0.3 -.39 [-1.27, 1.13] (a uniform; within the noise).

**Pass 5: Tokyo's sunrise, the deep blue hour, the golden shade, the rain's deck** (after the coordinator's review of
pass 4; merged with CITY's fourth pass and FRAME's third). Sheets under output/r27/light/p5: sheet-tokyo-dawn.png and
sheet-tokyo-dawn-final.png (BEFORE | NOW | mock-up, dry and in rain at 1:0.3, 0.6, 0.9), sheet-dusk.png (the four
dusk scenes), sheet-golden-shade.png, sheet-rain-day.png. Tests: tests/real-picture-light-pass5.test.ts (each fails
without its change).

- Tokyo's sunrise (`dawn`: Tokyo's last chapter, Nikko's pass). world.ts keeps its key 11-25 degrees up for the
  painted art, which under the real sky read mid-morning: flat blue sky, white cumulus, neutral light. The
  photograph's sun now stands DAWN_SUN (1.5 degrees) up on the route's own sunrise bearing (`REAL_DAWN_AZIMUTH`,
  Tokyo -2.9 rad: the end of the 0.6 road), the key aimed at it as at golden; a cool violet fill (DAWN_FILL_SKY), the
  warm ground's bounce, the cumulus cleared under a full mackerel field of altocumulus lit gold from below, and the
  sky graded rose and violet (`skyGrade`: the hold's colour at full share without its stops, the background's draws
  only) and held .15 of the twilight's stops. The lamps at the lens only, most rooms still lit. Lower-half luma .26,
  .22, .18 at 0.3, 0.6, 0.9 against the mock-ups' .21-.32. Under rain the deck takes the sun and the sunrise with it
  (a grey morning, by design).
- The deep blue hour (Kyoto, Aizu; the coordinator's second priority). Pass 4's dusks read as late afternoon: a pale
  peach-lilac sky, a cream street, the facades lit by the ambient, and the road under each lamp a blown patch (the
  camera at 2-3 with the lamps at the night's level). Now: the set sun 1.5 degrees down where it stood on the horizon
  (daylight .62; Kyoto's start 2.1 degrees down, Aizu's 1.7); the camera at the dusk key's just after sunset, opening
  2.5 times only as the sun sinks to 4.5 degrees down (`deep`); the fill halved just after sunset and a warm mauve
  (DUSK_FILL_SKY: with pass 4's blue fill and the graded sky the white car read lavender,
  p5/dusk-white-car-before-lavender-now.png: BEFORE | the blue fill | NOW); the rooms, fronts and diffusers 40% brighter at full blue hour; the sky cleared of cumulus under a
  full altocumulus field, graded at half the sunrise's share, held half of SKY_HOLD just after sunset and all of it from
  4.5 degrees down; and the lamps' pools never brighter in the picture than at an exposure of 1.6 (their lens and halo
  whole; the night's camera, rain by day's and golden's all stand under it). Exposure / lamp cd, before -> now: Kyoto
  0:0.262 2.10 / 365 -> 1.17 / 365; Kyoto 0.5:0.453 3.01 / 400 -> 2.45 / 263; Aizu 0:0.45 1.85 / 327 -> 1.23 / 327; Aizu
  0.5:0.118 2.56 / 397 -> 1.45 / 397 (lamps x exposure 600-1200 -> 400-640; the night's 395). Lower-half luma .44-.54 ->
  .27-.41 (the mock-ups' .28-.34); near-white road pixels .15-.68%. The torii at 0.5:0.453 is lit by the street lamps
  (lamps x2.1 brought its vermilion back; exposure, the cloud and the floodlights' cut did not): it stays vermilion,
  darker than before. Tried and dropped: the sun 4.5 degrees down at .45 (Kyoto 0.5:0.453's sky black, its torii
  lost), the camera at .45 of pass 4's (the deep frames black), the floodlights' cut at .9. Pass 3's half-stop lift
  under the hold (HOLD_LIFT) and pass 2's twilight opening (TWILIGHT_EXPOSURE) are gone with the darker camera; the
  sunrise's exposure falls 5% with the lift. Other twilights: Irohazaka's last chapter (1:0.5) deeper, its pools no
  longer blown (road-white 1.36% -> .16%); Tokyo's chapter 0 is night and 0.75-0.9 sunrise, unchanged but for that 5%.
- The golden shade. The hemisphere's ground term reaches only faces turned from the sky (walls, trunks, car sides): an
  up-facing road takes the sky term and the environment. The sky term at golden is now the low sun's whole sky as an
  up-facing surface sees it (GOLDEN_FILL_SKY [.62, .68, .92], was the zenith's [.5, .66, 1]) and the ground term the
  key's colour at .85 of its luminance (GOLDEN_GROUND; .55 before, the sunrise keeps .55). Road in shade, blue/red:
  Irohazaka 0:0.3 1.15-1.21 -> .99 without ROAD's `bounce`, .91 with it at .04, .85 at its .08; Nara .95 -> .88, .84,
  .81. ROAD's `bounce` should drop to .04: the road reads a touch warm, at .08 brown (not orange).
- Rain by day's deck. The visible deck under rain by day is held a stop above the horizon band as a grey grad
  (`deckHold`, light-sky.ts `skyDeck`; with a twilight's hold the greater of the two): a heavy, textured deck over a
  bright band low, and the wet road mirrors that through the probe. Tokyo 1:0.3 in rain, the upper sky 180-205 of 255
  -> 120-155; lower-half luma .257 -> .229. The road was already dark with legible paint at pass 5's start (ROAD's wet
  albedo); its mid-distance still mirrors the bright band. The environment never reads the grad, so the fill stays the
  deck's own light.
- A rebuilt or switched world's rain (`rain.ts`): the wind drift is zeroed on reset and on the rig's release (FRAME's
  proof: 8.09% of Tokyo's pixels over 12 against a fresh load).
- Found, not LIGHT's: under rain by day at Tokyo 1:0.3425 the white car reads slate-blue on a fresh load and cream
  after another scene in the same session; with CARS' `bodyFloor` 0 the switched car is slate too, so the body floor
  is what a fresh load lacks there (p5/rain-white-car-fresh-vs-switched.png: fresh at 240 settle frames, switched,
  fresh, pass 5's start switched, dry fresh; car-layer.ts's level points need the plan's body boxes). CARS' fourth
  pass found the cause elsewhere and fixed it: the car's reflection probe kept the sky from before the mood's rebuild
  (cars.md, "Round 27, fourth pass").
- Switch proof: tokyo:0:0.95 passes. tokyo:1:0.6 fails on triangles only, every rebuilt or switched real world
  11,304 short of a fresh real load (1,043,630 against 1,054,934; no pixel over 12), and fails the same with LIGHT's
  four files as at the pass's start (1,043,550 against 1,054,854): older than pass 5 and not its light
  (p5/switch, p5/switch-base).

Paired at 1080p, GPU (the moods themselves add no draw): the cumulus cleared at dusk, Kyoto 0:0.262, 80 pairs, -.08 ms
[-.51, .34] (null 0.00 [-.42, .30]); at dawn, Tokyo 1:0.6, 200 pairs, .39 [-2.85, 3.11] (null .36 [-1.59, 2.13]: a noisy
scene); the grads on, Tokyo 1:0.3 in rain, 200 pairs, .30 saved [-.53, .95] (null -.10 [-.45, .30]) (perf/p5-*).

**Not done this round**: penumbra widening with the caster's distance, the sunlit walls' warm bounce into shade (the
ground's bounce is in the hemisphere at golden), the street canyon's eaves (tried, above), crowns and side streets,
and the crowns' cached shadow pose between redraws (round 26's 0.95% of pixels, leaf
dapples, stands).

## Units

Pre-exposed scene-linear: the night's street lamps keep candela (inverse square, decay 2), and each mood's sun and sky
are set in that scale as a photograph of that hour balances them against the lamps; `exposure` is the camera's
remaining bias, locked per mood (no auto-exposure). Fog and mist densities are per metre.
