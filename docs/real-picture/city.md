# The real picture: the city (round 26, CITY)

The real picture (`?picture=real`) draws the period city's buildings as photographed materials: the same lots, shops,
signs, lanterns, SORA banners and emblems as the pixel picture (layout, typology and trades are untouched), drawn with
real surfaces, rooms behind the windows, photographed shop interiors behind plate glass, and signs that emit by kind.
The pixel and clean pictures are unchanged: every change below is behind `isRealPicture()` or inside
`src/game/three/real/`, and the real picture's materials are only built in a real-picture page.

## How it is wired

`periodCityMaterials` (period-city/materials.ts) builds the shared city set as before; in the real picture it skips the
pixel picture's window-interiors and shop-front atlases and replaces five materials with `realCityMaterials` (real/city.ts),
decorating four more in place. The city's geometry, attributes (`cityWindow`, `cityPattern`, `citySpill`), draw calls and
uniforms (window lighting, lamp heads, GI emitters, shop rooms) are shared: no new meshes, attributes or lights.

| Material | Real-picture version | What it draws |
|---|---|---|
| `wall` | `realWallShader` | Real 1986 finishes by the facade's pattern (`RC_FACADE_GLSL rcFinish`): small glazed tile (23.5 x 6.8 cm, 9 mm joints, half bond), brick, board-formed concrete with tie holes, precast panels, mosaic, siding, corrugated sheet (7.6 cm ribs, laps, rust); timber machiya with the cedar scan; plaster scan elsewhere. Box-filtered joints (no shimmer), bump from the height (screen-space Mikkelsen), roughness and gloss per finish, rain darkening and wet gloss, streaks under sills, grime at the foot, LIGHT's world-GI emitters as diffuse and GGX specular, window spill. At full night the facades keep `nightIndirect` of the environment's diffuse. |
| `glass` | `realGlassShader` + `RC_ROOM_GLSL rcRoom` | Every pane an interior-mapped room (ray-box in the pane's frame from screen derivatives): offices 5.6-7.2 m deep with acoustic ceilings, twin-tube fittings, desks and cabinets; homes 3.4-4.2 m with ring lamps, tansu, tatami or vinyl; lobbies 7 m. The back wall is a photograph (`rooms-v1.webp`, 16 rooms). Lit by the city's own window logic (suites, ladder, cool share) with fewer upper rooms lit by suite (`litShare`), blinds, curtains, frosted panes, a sash band, per-pane waviness, Fresnel (F0 0.04) over the room. |
| `shop` | `realShopShader` | The round-25 shop room trace with the photographed interiors (`shops-v2.webp`, tile for tile in SHOP_TILES order): the back wall is the photograph, the side walls, ceiling and floor continue its own edges into the depth. Aluminium or dark timber frame (posts, lintel, kick plate, transom, mid mullion, lattice over lattice fronts) covering the photograph's margins; plate-glass Fresnel; the room's radiance from the photograph. Customers stay pixel-art cut-outs. |
| `shop`, tile `mannequins` | `RS_BOUTIQUE_GLSL rsBoutique` | The boutique (critique row 6): a 3.2 m recess (`boutiqueDepth`), three dressed mannequins (photographic cut-outs, `mannequins-v1.webp`) at 22, 44 and 66 % of the depth in front of the photograph's own, a rail of clothes along each side wall, two tracks of spots on the ceiling, polished stone floor with pools under the spots, narrow mullions every 1.2 m. All traced in the bay: no geometry. |
| `sign` | `realSignShader` | Lightbox faces glow with uneven tube light (bands 30 cm apart) under glossy acrylic; printed and enamel boards (`vColor` blue marker) emit nothing (`printGlow` 0) and are matte paint. Natural mip (no sharper-mip crawl). |
| `neon` (kept, decorated) | `realNeonShader` | Bare tubes: the print's tube cores times `neonGain`, the painted halo dimmed (the pipeline's bloom draws the glow), lanterns and lit boxes stay panels; natural mip. |
| `metal` | `realMetalShader` | Painted steel and aluminium, wetter and glossier in the rain. |
| `awning`, `roof`, `stone` (kept, decorated) | `realAwningShader`, `realWetShader` | Woven canvas, soiling, wet darkening, glow from the shop light under it; wet roofs and stone. |
| vending machines | buildings.ts `vending` | In the real picture a machine's front is one of the three drink machines photographed on the `vending-row` side wall. |
| far towers | skyline.ts `realSkyline` | The 1986 landmark towers take LIGHT's haze colour at night (not the cutscenes' violet) and their lit floors and aviation lights dim through it (`skylineLights`). |

Every real city material tells the pipeline its gloss through PIPELINE's `decorateRealGloss` (`REAL_CITY_GLOSS`:
`rcGlossOut`, set in each shader's main), applied last, so the screen-space reflections replace the environment specular
once. Wetness and rain come from LIGHT's `realLight` (`wet`, `rain`), read at every uniform upload.

## Emission (scene-linear HDR; LIGHT calibrates the levels, rule F2)

Values before LIGHT's window gain (`windowGain`, 4 in Tokyo's night) and exposure: office room surfaces about 0.15-0.45 and
ceiling tubes about 1.9 (times `roomGain` 0.6); home rooms 0.15-0.35, lamp shades 1.3-1.8; shop interiors the
photograph's radiance to the power 1.5 times `shopGain` 0.9; lightbox faces 1.1 x the sign level; neon cores
`neonGain` 3.5 x the neon level; printed and enamel boards 0. Hierarchy: printed ink < lit panel < bare tube.

## Live switches

`window.__soraReal.configure('city', { ... })`: `roomGain`, `shopGain`, `signGain`, `printGlow`, `glassGloss`,
`tileGloss`, `wallWet`, `lampWash`, `wallFill`, `wallEmitters`, `roomDay`, `glossOut` (0: alpha stays 1), `litShare`,
`nightIndirect`, `boutiqueDepth`, `neonGain`, `skylineLights`.

## Assets (new files only, `public/assets/r26/city/`)

`shops-v2.webp` (2016 x 2816, the 96 shop interiors), `rooms-v1.webp` (1536 x 1024, 16 room back walls),
`mannequins-v1.webp` (768 x 512 with alpha, 4 figures). `shops-v1.webp` is the same build before sheet f existed and is
not referenced. Sources, prompts and hashes: `docs/art-prompts/r26-city.json`; build: `npx tsx scripts/build-r26-city.ts`.
In the real picture the pixel picture's window-interiors and two shop-front atlases are not loaded.

## Checks

`npx tsx --test tests/real-picture-city.test.ts`: every shader edit lands in three's physical program (markers), every
material declares its gloss before the lights and PIPELINE's decorator writes it, the shop trace reads the real kinds and
the boutique, the kinds table, the options, the asset paths, the far towers' haze.
