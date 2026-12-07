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
| `glass` | `realGlassShader` + `RC_ROOM_GLSL rcRoom` | Every pane an interior-mapped room (ray-box in the pane's frame from screen derivatives): offices 5.6-7.2 m deep with acoustic ceilings, twin-tube fittings, desks and cabinets; homes 3.4-4.2 m with ring lamps, tansu, tatami or vinyl; lobbies 7 m. The back wall is a photograph (`rooms-v1.webp`, 16 rooms); a near room's side walls show another of them along their depth (a driving view sees mostly side wall). Lit by suite with one decision per room for its glass and its spill on the wall (`rcRoomLit`: homes and offices by their suite's seed against LIGHT's share times `litShare` and `homeLit` 1.15 or `officeLit` 1, shops, lobbies and halls as the city decides), the city's ladder of levels times 0.35-1.35 per room, office tubes of every make (warm white, neutral, cool, a few green, a few desk lamps), blinds on 45 % of offices (some lowered), curtains drawn back on half the homes, blinds, curtains, frosted panes, a sash band, per-pane waviness, Fresnel (F0 0.04) over the room. A pane under 5-9 pixels, and a dark room at night, takes a flat glow with the ceiling's gradient instead of the trace (`lod`). |
| `shop` | `realShopShader` | The round-25 shop room trace with the photographed interiors (`shops-v2.webp`, tile for tile in SHOP_TILES order): the back wall is the photograph, the side walls, ceiling and floor continue its own edges into the depth. Aluminium or dark timber frame (posts, lintel, kick plate, transom, mid mullion, lattice over lattice fronts) covering the photograph's margins; plate-glass Fresnel; the room's radiance from the photograph. Customers stay pixel-art cut-outs. A flat side wall (`side` tiles: a back door, the machines, a phone box, a jizō) is paint, but its photograph's lamps, lit window and machines burn at a lit shop's level (its brightest parts) and the rest keeps a quarter of the photograph's light. If the photographs fail to load, the fronts stay as plain lit rooms in their frames. |
| `shop`, tile `mannequins` | `RS_BOUTIQUE_GLSL rsBoutique` | The boutique (critique row 6): a 3.2 m recess (`boutiqueDepth`), three dressed mannequins (photographic cut-outs, `mannequins-v1.webp`) at 22, 44 and 66 % of the depth in front of the photograph's own, a rail of clothes along each side wall, two tracks of spots on the ceiling, polished stone floor with pools under the spots, narrow mullions every 1.2 m. All traced in the bay: no geometry. |
| `sign` | `realSignShader` | Lightbox faces glow with uneven tube light (bands 30 cm apart) under glossy acrylic; enamel strips and small painted boards (`vColor` blue marker) emit nothing (`printGlow` 0) and are matte paint. The big painted advertisement on a building's flank (旭光石油 KYOKKO OIL and the others; `REAL_FLOODLIT_SIGN` marker) is flood-lit: buildings.ts `realFloodlights` puts two lamps per board height of width on steel arms over its top edge (0.3 board heights out, 0.12 above), and the shader's `rcFlood` draws their light on the paint (inverse square, incidence, a wide beam aimed low; bright near the lamps, a fifth at the foot, mean 1 times `floodGain` 0.22, so the red ink stays red under the lamps). Natural mip (no sharper-mip crawl). |
| `neon` (kept, decorated) | `realNeonShader` | Bare tubes: the print's tube cores times `neonGain`, the painted halo dimmed (the pipeline's bloom draws the glow), lanterns and lit boxes stay panels; natural mip. |
| `metal` | `realMetalShader` | Painted steel and aluminium, wetter and glossier in the rain. |
| `awning`, `roof`, `stone` (kept, decorated) | `realAwningShader`, `realWetShader` | Woven canvas, soiling, wet darkening, glow from the shop light under it; wet roofs and stone. |
| vending machines | buildings.ts `vending` | In the real picture a machine's front is one of the three drink machines photographed on the `vending-row` side wall. |
| far towers | skyline.ts `realSkyline` | The 1986 landmark towers take LIGHT's haze colour at night (not the cutscenes' violet) and their lit floors and aviation lights dim through it (`skylineLights`). |
| far towers' air | skyline.ts `realSkylineAir` | The towers' and far ridges' walls take the real picture's air (LIGHT's fog: haze and ground mist, by their placed distance of 400-520 m) in every mood (`skylineAir`), so by day they stand pale in the haze instead of as black cut-outs and at night sink into it under their lit floors. The pixel and clean pictures keep them unfogged. |
| hero walls and daylight facades (coordinator's corrections) | buildings.ts, geometry.ts, index.ts, real/city.ts, real/city-glsl.ts | Built in the real picture only, from the lot's hashes (every draw kept: the same signs, panes and seeds as the pixel picture). Punched zakkyo and office floors glaze long bands between narrow piers (`windowBands`: 0.3 m zakkyo, 0.4 m office piers, sills 0.75-0.8 m, heads 2.65-2.85 m: 43-47 % of the hero's near facades above the shop, was 19-23 %). Each building keeps its own hours (`litSpread` 0.8: its rooms' seeds scaled by 0.52-1.32 by the lot, one block lit floor upon floor, the next with about a third of its rooms dark; most stay lit). A lit window lights `spillReach` 1.6 x as far over the wall round it. Glazed tiles each set a little off true (`tileTilt`: up to about 2.5 degrees, a brick hardly, panels slightly), so a lamp breaks into separate glints. Rain keeps the bottom metre or so soaked, a sheen that mirrors the street (`wallSplash`). Grime runs down from every sill in uneven drips of their own lengths, within the spill's reach (`sillStreaks`: geometry.ts `spillBelow` negates the place in the spill of a wall corner below its opening; the pixel picture's hard strips under the sills are left out, their draws kept). Sills stand out 11 cm, 8 cm thick (`deepSills`). Plain stucco and concrete take a storey-scale wash and the sprayed finish's 2-4 cm stipple as relief, painted boards and precast panels broad stains and long runs down the face (`stucco`, `rcWeathered`). A pane reflects from both its faces (`glassFaces` 2: the specular times 2 / (1 + F), about twice a single surface's), so by day it carries the sky over the dark rooms. Pipe railings stand on 60 % of the flat roofs (`roofRails`). Warm points at the street (`streetLights`): a bracket lamp over a zakkyo's lobby door and a mansion's entrance, two drink machines at a parking lot's edge, a lit machiya lantern's pool. These small lamps, and a projecting lightbox's tubes (a cool point every 3.5 m of its height), light the wall round them (`wallLamps`, live): each is listed with its lot's place (geometry.ts `wallLamp`), the period city puts the eight nearest a point 12 m ahead of the car (within 60 m of the camera) into `realWallLamps` every frame (index.ts `placeWallLamps`, from `placeSkyline`), and the wall shader adds their light through the tiles' own normals (inverse square, gone within 5 m; machines and lightboxes cool white). No parked car under a house's carport or on a parking lot (bicycles under the carport instead: the cars are the race's own). |
| night walls' light (coordinator's hero gap) | real/city.ts, real/city-glsl.ts | Live, at night only. The world's night fill (world-gi `soraGiFill`) is a hemisphere's light through the wall's own relief (`fillShape`), not a flat lift: the lit cloud deck over the rooflines (cosine-weighted, 1.5) and the lit street below and in front (wrapped, 0.5; the street lies across the camera's line of travel), normalised so a wall facing the street keeps the flat fill's mean (far walls no brighter); faces turned up (ledges, the joints' lower lips, tiles leaning back) take more, soffits, reveals and flanks less; the joints are shaded to 0.55 against their share of the face (`jointMean`, so the wall's mean holds) and the wall just under a sill to 0.55. It reads the joints' bump and the tiles' lean with only 15 % of the scanned plaster's broad waves (they read as stripes under an even light). A lit room lights the wall round its window softly (`roomSpill`: (1 - d²)² of the reach, about 3 x round 23's at the window, more under it than over it, through the tile's normals), falling along the wall only to 0.64 at its room's edge (a pier between two lit windows of a suite stays lit across; round 23's reach² left a dark line in every pier) and dying away up and down the spandrels; it replaces round 23's spill. Wet glazed tile (tile and mosaic) mirrors the lit deck (LIGHT's haze) above and the lit street (half the fill) below, tile by tile by each tile's lean, in a lobe as broad as its roughness (Karis' environment-BRDF fit), where single tiles show, from LIGHT's night 0.5 on (`tileSheen`). By day all three are nothing (the fill and spill levels are 0 by day, the sheen needs LIGHT's night). |
| streaming | period-city/index.ts `slice`, `reveal` | A chunk still far ahead (its centre 240 m or more) is built by slices, `streamMs` 1 ms a frame (a lot, the open ground, the street, or one material's geometry per slice), warmed (`chunkBuilt`) on the next frame alone, then shown `streamMB` 1.5 MB of geometry a frame, so its uploads spread too. A course start, a seek and a chunk near the car build whole at once, as do the other pictures. |

Every real city material tells the pipeline its gloss through PIPELINE's `decorateRealGloss` (`REAL_CITY_GLOSS`:
`rcGlossOut`, set in each shader's main), applied last, so the screen-space reflections replace the environment specular
once. Wetness and rain come from LIGHT's `realLight` (`wet`, `rain`), read at every uniform upload.

## Emission (scene-linear HDR; LIGHT calibrates the levels, rule F2)

Values before LIGHT's window gain (`windowGain`, 4 in Tokyo's night) and exposure 1.3: a lit room's light is its lamp
colour times its ladder level times 0.5-1.3 (per room) times `roomGain` 0.22; room surfaces return 0.2-0.6 of it, ceiling
tubes 3.2 and home lamps 2.2-3 times it; blinds 0.3, curtains 0.3, frosted panes 0.18-0.48 of it. Shop interiors: the
photograph's radiance to the power 1.5 times `shopGain` 0.9. Lightbox faces: the print times `signGain` 2.2 times the
tube bands (0.8-1.0) times the night's sign level (1.44 in Tokyo). Flood-lit boards: the paint times `floodGain` 0.22 times
the lamps' wash (mean 1, about 2.4 under a lamp near the top, 0.2-0.3 at the foot) times the sign level. Neon cores:
`neonGain` 3.5 x the neon level. Enamel and small painted boards: 0. Spill on the wall round a lit window: 0.2 of the
window gain, none in the tile joints' recesses. Hierarchy: printed ink < flood-lit paint < lit panel < bare tube.

## Live switches

`window.__soraReal.configure('city', { ... })`: `roomGain`, `shopGain`, `signGain`, `printGlow`, `glassGloss`,
`tileGloss`, `wallWet`, `lampWash`, `wallFill`, `wallEmitters`, `roomDay`, `glossOut` (0: alpha stays 1), `litShare`,
`nightIndirect`, `boutiqueDepth`, `neonGain`, `skylineLights`, `floodGain`, `homeLit`, `officeLit`, `lod` (0: every room traced), `debug` (1: false
colours: glass by room kind, red homes, green offices, blue shops, grey dark, yellow lobbies, magenta halls, bright when
lit; signs cyan lightbox, orange paint, magenta flood-lit; shop fronts violet, flat fronts amber; neon white; walls dimmed),
`perfProbe` (cost probes for the frame-time harness: 1 no shop room trace, 2 isotropic shop photographs), `streamMs`
(0: a whole chunk in the frame it is wanted, as before), `streamMB` (0: a built chunk shows whole), `skylineAir` (0: the
far towers unfogged), `wallSplash`, `tileTilt`, `stucco`, `wallLamps`, `fillShape`, `roomSpill` (0: round 23's spill), `tileSheen`
and `glassFaces` (1: off) live; `windowBands`, `litSpread`,
`streetLights`, `roofRails`, `sillStreaks`, `deepSills` and `spillReach` (1: as the pixel picture) at build time, so after
configuring them call `world.periodCity.rebuild()`.

## Assets (new files only, `public/assets/r26/city/`)

`shops-v2.webp` (2016 x 2816, the 96 shop interiors), `rooms-v1.webp` (1536 x 1024, 16 room back walls),
`mannequins-v1.webp` (768 x 512 with alpha, 4 figures). `shops-v1.webp` is the same build before sheet f existed and is
not referenced. Sources, prompts and hashes: `docs/art-prompts/r26-city.json`; build: `npx tsx scripts/build-r26-city.ts`.
In the real picture the pixel picture's window-interiors and two shop-front atlases are not loaded.

## Checks

`npx tsx --test tests/real-picture-city.test.ts`: every shader edit lands in three's physical program (markers), every
material declares its gloss before the lights and PIPELINE's decorator writes it, the shop trace reads the real kinds and
the boutique, the kinds table, the options, the asset paths, the far towers' haze, the flood-lit boards' marker and their
lamps' normalisation (the GLSL constants against the same wash in TypeScript).
`npx tsx --test tests/real-picture-city-walls.test.ts`: the real picture keeps every draw (signs and panes with their
seeds as the pixel picture's), the zakkyo's bands (glazed share up, and switched off the pixel picture's glass), the sill
corners' negated place (only when asked; the strips under the sills dropped), the spill's reach, the grime, stucco, splash
and tilt in the wall shader, the street's small lamps (real only, read by the wall shader), the night fill's hemisphere
(a street-facing wall at the flat fill's mean, a joint's two lips averaging to it; its GLSL against the same sum in
TypeScript), the rooms' spill and the glaze's sheen on their switches (the sheen's night from LIGHT), the switches' defaults.
`npx tsx --test tests/real-picture-city-stream.test.ts`: a far chunk streams in by slices, is warmed a frame later and
shown one object a frame (its geometry the same as a seek builds); a chunk near the car, and every chunk outside the real
picture, builds and shows whole at once.
