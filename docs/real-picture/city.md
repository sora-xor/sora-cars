# The real picture: the city (round 26, CITY)

The Real picture (`?picture=real`) shares the period city's lots, trades and sign atlas with
Pixel and Clean. Lit rooms, glass, photographed shop interiors and fittings give each frontage
its own appearance. Pixel and Clean keep their existing geometry.

Real uses two independent options when building a course. Both default to 1.
`city.tradeSigns` matches signs, directory names and window neon to individual shop tenants.
`city.raceSigns` lets sponsors rent space on existing shop signs and painted walls. Setting it to
zero leaves those spaces to the local businesses. Race barriers and festival lanterns keep their
own branding. Bowed awnings are part of the building, so switching off `city.streetKit` keeps
their frames and the wall behind them in place.

## Shop maintenance and street detail

In Real, the nearest row of lots can have gas risers and meters, electrical
cabinets, downpipe shoes and slotted drains. A meter needs 20 cm of clearance
beside the building and a separate electrical box needs 50 cm. The shutter
slats use a filtered height profile on one panel. The pull, bottom rail and
paper notice stand proud of it. These details use the existing wall, metal and
sign batches. Set `city.clutter` before building a course to compare the street
with and without the fittings. The notices and meter faces add a single
2048 × 64 strip to the shared atlas.

At close range, cut timber uses the same cedar relief as the weatherboards.
The roof shader projects the overlapping tile noses according to viewing angle
and varies the glaze, staining and moss along the pitch. The roof plane keeps
its original silhouette.

The renderer checks individual roadside fittings against the camera frustum
before drawing each batch. Small ornaments have distance limits of 65–104 m
at the usual driving focal length. Rails and round windows retain their full
range. The renderer keeps nearby objects around the camera and the player's
reflection probe, plus the rear camera's full range in cockpit view. A camera
cut restores the original instance transforms and tints for the new view.

## Guests, curtains and the crowd

On the Hakone station approach, look above the shop entrances for the two tables opposite the square. The [guest and room sheets](../../art/tatami/README.md) give the clear windows a mix of occupied and quiet rooms. The borrowed light through the paper screens still uses the residential atlas. The seated guests use curved cutouts. They stay still as the camera passes.

The [Blender curtain study](../../art/noren/README.md) supplies the drape of the shop curtains. At the two station counters the characters for sweets and soba follow individual cloth panels. The inn doorway has a divided crest. All three keep their existing lettering or crest textures.

The roadside flag bearers use a moving jaw and eyelids. Their expression and cloth motion use the same race clock, so approaching a group again does not restart the gesture. Spectator positions and the path of the flag poles are unchanged.

## Plate glass and parked vehicles

In Real mode, `city.plateGlass` controls the seals, dust at the edges, colour cast
and shallow bow of a reflection. The shader measures distances in metres and
fades fine details as the pane recedes. Paper screens, shutters, timber frames
and opaque walls keep their own materials. Use
`window.__soraReal.configure('city', { plateGlass: 0 })` for a comparison and
set it back to 1 to restore the default.

The room trace offsets rays through glass with a refractive index of 1.52.
The assumed thicknesses are 3 mm at homes, 4 mm at inns, 6 mm at offices and
8 mm at shop fronts. Selected homes add a chest of drawers and sometimes a
CRT television. The shader intersects these volumes inside the window using
`city.furnish` and `city.furnishPx` for detail control. The back and side
walls still use photographs.

The stationary saloons and wagons at landmarks share the block’s metal mesh.
The car layer still handles race traffic and the six nearby parked vehicle
slots. Landmark cars use no racing slots and have no physics. The Real body
and the simpler Pixel and Clean body fit the same bay.

The Yasukawa shop thresholds, joinery, merchandise and forecourt paving belong
to the shared period scenery. The fittings and the choice of cars in each
bay are artistic interpretations. The hall keeps its split gable.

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
| `metal` | `realMetalShader` | Painted steel and aluminium grow glossier in the rain. Convex mirrors on mountain bends use the sky cube and an approximate autumn tree line. They do not reflect live traffic. |
| `awning`, `roof`, `stone` (kept, decorated) | `realAwningShader`, `realWetShader` | Woven canvas catches light from the shop below. Rounded tiles follow the pitch of each roof. Rolls and overlaps fade independently with distance. The stone scan's occlusion channel locates damp, mossy joints. |
| vending machines | buildings.ts `vending` | In the real picture a machine's front is one of the three drink machines photographed on the `vending-row` side wall. |
| far towers | skyline.ts `realSkyline` | The 1986 landmark towers take LIGHT's haze colour at night (not the cutscenes' violet) and their lit floors and aviation lights dim through it (`skylineLights`). |
| far towers' air | skyline.ts `realSkylineAir` | The towers' and far ridges' walls take the real picture's air (LIGHT's fog: haze and ground mist, by their placed distance of 400-520 m) in every mood (`skylineAir`), so by day they stand pale in the haze instead of as black cut-outs and at night sink into it under their lit floors. The pixel and clean pictures keep them unfogged. |
| hero walls and daylight facades (coordinator's corrections) | buildings.ts, geometry.ts, index.ts, real/city.ts, real/city-glsl.ts | Built in the real picture only, from the lot's hashes (every draw kept: the same signs, panes and seeds as the pixel picture). Punched zakkyo and office floors glaze long bands between narrow piers (`windowBands`: 0.3 m zakkyo, 0.4 m office piers, sills 0.75-0.8 m, heads 2.65-2.85 m: 43-47 % of the hero's near facades above the shop, was 19-23 %). Each building keeps its own hours (`litSpread` 0.8: its rooms' seeds scaled by 0.52-1.32 by the lot, one block lit floor upon floor, the next with about a third of its rooms dark; most stay lit). A lit window lights `spillReach` 1.6 x as far over the wall round it. Glazed tiles each set a little off true (`tileTilt`: up to about 2.5 degrees, a brick hardly, panels slightly), so a lamp breaks into separate glints. Rain keeps the bottom metre or so soaked, a sheen that mirrors the street (`wallSplash`). Grime runs down from every sill in uneven drips of their own lengths, within the spill's reach (`sillStreaks`: geometry.ts `spillBelow` negates the place in the spill of a wall corner below its opening; the pixel picture's hard strips under the sills are left out, their draws kept). Sills stand out 11 cm, 8 cm thick (`deepSills`). Plain stucco and concrete take a storey-scale wash and the sprayed finish's 2-4 cm stipple as relief, painted boards and precast panels broad stains and long runs down the face (`stucco`, `rcWeathered`). A pane reflects from both its faces (`glassFaces` 2: the specular times 2 / (1 + F), about twice a single surface's), so by day it carries the sky over the dark rooms. Pipe railings stand on 60 % of the flat roofs (`roofRails`). Warm points at the street (`streetLights`): a bracket lamp over a zakkyo's lobby door and a mansion's entrance, two drink machines at a parking lot's edge, a lit machiya lantern's pool. These small lamps, and a projecting lightbox's tubes (a cool point every 3.5 m of its height), light the wall round them (`wallLamps`, live): each is listed with its lot's place (geometry.ts `wallLamp`), the period city puts the eight nearest a point 12 m ahead of the car (within 60 m of the camera) into `realWallLamps` every frame (index.ts `placeWallLamps`, from `placeSkyline`), and the wall shader adds their light through the tiles' own normals (inverse square, gone within 5 m; machines and lightboxes cool white). No parked car under a house's carport or on a parking lot (bicycles under the carport instead: the cars are the race's own). |
| night walls' light (coordinator's hero gap) | real/city.ts, real/city-glsl.ts | Live, at night only. The world's night fill (world-gi `soraGiFill`) is a hemisphere's light through the wall's own relief (`fillShape`), not a flat lift: the lit cloud deck over the rooflines (cosine-weighted, 1.5) and the lit street below and in front (wrapped, 0.5; the street lies across the camera's line of travel), normalised so a wall facing the street keeps the flat fill's mean (far walls no brighter); faces turned up (ledges, the joints' lower lips, tiles leaning back) take more, soffits, reveals and flanks less; the joints are shaded to 0.55 against their share of the face (`jointMean`, so the wall's mean holds) and the wall just under a sill to 0.55. It reads the joints' bump and the tiles' lean with only 15 % of the scanned plaster's broad waves (they read as stripes under an even light). A lit room lights the wall round its window softly (`roomSpill`: (1 - d²)² of the reach, about 3 x round 23's at the window, more under it than over it, through the tile's normals), falling along the wall only to 0.64 at its room's edge (a pier between two lit windows of a suite stays lit across; round 23's reach² left a dark line in every pier) and dying away up and down the spandrels; it replaces round 23's spill. Wet glazed tile (tile and mosaic) mirrors the lit deck (LIGHT's haze) above and the lit street (half the fill) below, tile by tile by each tile's lean, in a lobe as broad as its roughness (Karis' environment-BRDF fit), where single tiles show, from LIGHT's night 0.5 on (`tileSheen`). By day all three are nothing (the fill and spill levels are 0 by day, the sheen needs LIGHT's night). |
| late rooms (coordinator's lit rooms) | window-suites.ts `LATE_FLOOR`, buildings.ts, layout.ts `TOKYO_1986_STREET.lateRooms`, skyline.ts, real/city.ts | Tokyo works late (its street plan's `lateRooms` [0.6, 1]; no other course or Arcade road has one, so Kyoto, Nara, Aizu, Irohazaka and the Arcade roads keep their own evenings). Measured first: at Tokyo night the real picture already lit 97.8 % of the upper home and office glass (LIGHT's 0.9 x `homeLit` 1.15 or `officeLit` 1 x the lot's hours); the near walls read dark from the lit rooms' looks (22 % at the ladder's dim rung, a level x 0.35-1.35, shut curtains and blinds), not their count. So each block draws a share of its upper rooms from the range and each room a rank, built from the lot's hashes in the real picture only: its floor's (one draw for the floor on every face; a floor is the 3.2 m band its window's middle stands in) plus 0.35 x its distance from the middle of its floor's run on its face (less its mean), one room in 14 a rank of its own. A share lights whole floors, the floors at its edge along a run, and leaves the rest dark: 81.5 % of Tokyo's upper glass lit (by area), a block's own share p10 0.52, median 0.91; the ground floor (sills under 2.5 m), shops, lobbies, halls and landmarks keep the old rule. The rank, as a multiple of the block's share in 32 steps, travels in the window's seed (-(1 + 2 step + u), u the seed it had, so the room's look and today's rule are kept); the glass and its spill light the room while its step lies under `lateRooms` x LIGHT's share x 32 / 0.9 (a city night's share: dawn puts out whole floors). A late room burns evenly (the ladder's dim rung raised to 0.75, x 0.9-1.3 in place of 0.35-1.35), its office's blinds lowered half or a third in 0.3 of rooms and shut in 0.02 (was 0.15), its home's curtains shut in 0.08 (was 0.2), so the rooms show. The far towers build their lights twice, today's and the late floors' (the same share from the range: that share of floors lit whole across three quarters to all of each face, the floors just past it along runs, window-high bands, half of them warm), one set shown by `lateRooms`; the red aviation lights in both. `lateRooms` 0: today's lit hours; it also scales the share live (0.75 is about 0.45-0.75). |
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
far towers unfogged), `wallSplash`, `tileTilt`, `stucco`, `wallLamps`, `fillShape`, `roomSpill` (0: round 23's spill), `tileSheen`,
`lateRooms` (0: today's lit hours; the share's scale otherwise) and `glassFaces` (1: off) live; `windowBands`, `litSpread`,
`streetLights`, `roofRails`, `sillStreaks`, `deepSills` and `spillReach` (1: as the pixel picture) at build time, so after
configuring them call `world.periodCity.rebuild()`.

Round 27 added these (defaults in `real/city.ts`; each is described where it was added in the round 27 sections below,
which also say whether it acts live or at build time): `crowd` (1; 4 or more keeps everyone), `furnish` (1), `furnishPx`
(12), `windowGlow` (.7), `dayRooms` (1), `dayShops` (1.6), `dayGlassGloss` (.2), `reveals` (1), `revealDepth` (.14),
`warmFloors` (1), `wallFoot` (1), `wallKit` (1), `skylineDay` (.2), `shoji` (1), `palette` (1), `streetKit` (1, build
time), `signage` (1, build time), `clutter` (1), `duskPaper` (1.2), `duskRooms` (1.4), `duskInns` (.94), `duskGlow` (1.5),
`neonDay` (1), `eaveWash` (1.5), `latticeGlow` (2), `shopsOpen` (.92).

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
`npx tsx --test tests/real-picture-city-late-rooms.test.ts`: a late block's rank lights its share (within 3 %) with most
floors whole, the seed keeps the room's own seed and its rank; only Tokyo's plan works late; late rooms change no pane's
place or kind and leave shops untouched; the glass and wall decide by the carried rank under `lateRooms` (its GLSL against
the same step in TypeScript, the reference against LIGHT's city night share); the far towers' second set of lights
(today's built as before, one set shown by the switch).
`npx tsx --test tests/real-picture-city-stream.test.ts`: a far chunk streams in by slices, is warmed a frame later and
shown one object a frame (its geometry the same as a seek builds); a chunk near the car, and every chunk outside the real
picture, builds and shows whole at once.

## Round 27 (CITY)

All real picture only: the layout's real-only plans take effect through `PeriodCityOptions.real` (period-city/index.ts
passes it when `isRealPicture()`), everything else behind `isRealPicture()` or in `src/game/three/real/`.

- **The start's glass-walled offices** (owner's decision; layout.ts `PeriodStreetPlan.realBlocks`, buildings.ts
  `glassOffice`). Two blocks on Tokyo's start straight (p 6652-6698 left, 6656-6694 right) are built whole over the
  frontage lots drawn there; those lots give way (their ground stays taken, so every other lot is drawn and placed as
  before). Left: nine floors of glazing between thin mullions over a boutique (granite piers, five bays of the
  `mannequins` tile, an entrance recess with the lifts tile). Right: eight floors over showa shops with lit name boards
  and drink machines. Both light 0.94 / 0.82 of their office rooms (`lateRoomsOf`).
- **Furnished office floors** (city-glsl.ts `rcFurnish`, live `furnish`, 0 = round 26's rooms): desks' rows as boxes
  with chairs, a run of tall steel cabinets in a third of the rooms, a potted plant by the glass in most, a column behind
  the pier, a hanging department plate, a schedule board; twin tubes on inverted-Fuji housings with the light pooled round
  them; after hours most floors lit only over the desks in use (2.5-7.5 m of the floor; a third lit throughout); more
  blinds part drawn, glowing with the room behind (city.ts glass). +0.1 ms at the hero (inside the noise).
- **Pavements of a rainy evening** (people.ts `REAL_CROWD_SHARE`, `realCrowdShare`, `thinCrowd`, live `crowd`, >= 4 keeps
  everyone): each district keeps its share (Kanda 0.3 at night, more by day, 30 % fewer in full rain), by group from the
  station's hash; animals and the start's fans stay. The stations are cast again when LIGHT's night or rain moves a quarter.
- **The far street** (layout.ts `realRise`, skyline.ts `realCityTowers`, plan `realTowers`): Tokyo's third and fourth rows'
  offices rise (half of row 3 to 10-15 floors, two thirds of row 4 to 13-21); at the start straight's end the right-hand
  back rows become 15-26-floor offices (the hero's vanishing point); 30 clusters of anonymous high-rises round the circuit's
  outside (never inside: the Palace), each one far object of two draws, lit window bays (3.2 m glass, 0.6 m piers) by the
  late share, rooftop signs on some, red aviation lights. Every lot stays where it stood.
- **Windows through the wet air** (city.ts glass, live `windowGlow`, 0.7; 0 = the fog's plain mix): the share of a lit
  room's light the fog took is given back as forward-scattered glow, so far offices read as lit floors in the rain.
- **Shop light by trade** (shop-light.ts `POOL_HUES`, `tradeHue`; buildings.ts `bayPools`): a real front's pavement pool in
  its trade's colour (cool white, tungsten, lantern red, green-white, pink, showroom white), carried in the pool's red in
  twos; other pictures' pools unchanged. LIGHT's shop spots take the same trade colours since integration (below).

Tests: `npx tsx --test tests/real-picture-city-r27.test.ts` (the blocks and their lots, the glass offices' glazing and late
panes, the boutique tiles, crowd shares and thinning, furnishing and glow switches, back-row rise, far tower clusters clear
of the road and outside the loop, pool hues).
Tools: captures with `scripts/real-picture-shots.mjs`, costs with
`scripts/real-picture-perf.mjs` (toggles `furnish`, `crowd`, `windowGlow` via `T.real('city', ...)`, the far towers via
`T.hide(o => o.name === 'real-city-towers')`).

### Round 27, second pass: daylight

Every switch lives in `realCity` (real/city.ts); build-time ones rebuild with the city.

- **Day glass** (glass shader, live `dayGlassGloss` 0.2): by day the pane leaves only a fifth of its reflection to the
  pipeline's trace, the rest to its own environment (LIGHT's sky and the canyon's frontage, fresnel, both faces). The
  trace's fallback for rays leaving the screen upward is darker than the sky, so by day every upper window was a dark
  stamp. At night as before.
- **Rooms and shops by day** (live `dayRooms` 1, `dayShops` 1.6): a room takes the daylight falling in from its window,
  brighter for the first metres (the traced hit's depth) and fading to the back; blinds and curtains at the glass take
  half the facade's light; most flats keep a lace curtain by day; 82 % of offices and lobbies have their fittings on; an
  open shop's lamps light its goods. The fittings and shop lamps go in as indirect diffuse light times the scene's own
  `irradiance + iblIrradiance`, so they follow LIGHT's sky (golden hour, cloud), not fixed numbers. The office floors'
  after-hours zoning applies toward night only (city-glsl.ts `evening`).
- **The openings' depth** (build-time marks, live drawing: `reveals` 1, `revealDepth` 0.14 m): panes built flush (a back
  row's windows, a flank's grid, the shell's stray flank windows) carry `REAL_FLUSH_PANE` in their kind (geometry.ts;
  real builds only) and the glass draws their soffit, jambs and sill as rendered plaster faces by parallax. Every pane
  then takes its opening's shade: the sun only past the lintel and jambs (`rcSunIn`), the sky only where its reflected
  ray leaves the opening, the soffit's shade where it does not (`rcSkyIn`). The frontage's and second row's flank windows
  get sills (`flankSill`).
- **The wall kit** (build time `wallKit` 1): air conditioners under two in five flats' upper windows and one in six
  offices', on the second row as on the frontage (round 26: one in five, one in twelve, the frontage only). +2.8 % of the
  city's built triangles over Tokyo.
- **The wall's foot** (live `wallFoot` 1): the last 30 cm of a wall darker where it meets the pavement.
- **Warm office floors** (live `warmFloors` 1): a late block's offices (the start's, Tokyo's towers) in the target's
  colours: 62 % deep warm white behind amber-tinted slats, 20 % pale warm, the rest neutral or cool.
- **Paper screens** (build-time marks `REAL_SHOJI_PANE`, live drawing, `shoji` 1): an inn's upper rooms (front and
  flanks) and a town house's lattice or glazed upper windows show sliding paper panels on a 28 x 22 cm lattice inside
  the glass, glowing with the room's lamp, one panel in four slid aside, four rooms in five lit toward night; pale paper
  by day.
- **Far towers by day** (live `skylineDay` 0.2): their lit floors at a fifth of the twilight level by day.
- **Cost** (live `furnishPx` 12): an office's furniture only behind panes 12 px or more on their shorter side.
- **Shop light colour** (buildings.ts `CityFixture.hue`, shop-light.ts `tradeLightColour`): every shop fixture carries
  its trade's hue (`tradeHue`, the pools' colours); `tradeLightColour(hue, base, out)` tints a light's colour at the same
  luminance. Wired at integration: world.ts carries each fixture's hue onto its shop spot (`userData.tradeHue`) and
  real/light.ts tints `frame.shopColour` with it (`tradeLightColour`; hue 0 keeps the mood's own colour).

Paired GPU costs (M1 Ultra, 1080p, shared GPU): every live part at once (`all2`, with the furniture saving) -0.13 ms
[-0.38, 0.29] at the night hero (tokyo:0:0.95, rain), +0.14 [-0.06, 0.35] by day (nara-1986:0:0.05), +0.14 [-0.06, 0.34]
at Kyoto's dusk; `furnishPx` saves 0.06-0.19 ms at the hero; `shoji` -0.05 [-0.38, 0.27].

Tests: the second-pass block of `tests/real-picture-city-r27.test.ts`.

### Round 27, third pass: a 1986 street by day, the dusk towns' glow

- **The street's palette** (build time `palette` 1; buildings.ts `realPaint`, geometry.ts `RealWallPaint`): each block
  of flats, offices, tenant buildings, shop-houses, houses and hotels takes a paint by its lot's hash (none of its
  draws): sprayed stucco in cream, ochre, pale green or faded pink, small square tile in brown or olive, cream tile,
  exposed concrete (the panels finish, its form-tie holes), pale blue-grey, or (8 %) the grey-white it was built in. The
  builder hands each wall face to the paint: a pale, greyish face (linear luminance over 0.2, saturation under 0.3) takes
  the paint's colour at its own brightness (reveals, sills and trims in step) and, over stucco, tile, mosaic or concrete,
  its finish; brick, boards, metal, coloured cladding, signs and shopfronts keep theirs. The flanks take three quarters
  of it. The colours sit 1.3 times further from grey than their swatches: under the day's sky light the swatches as
  picked read as greys a shade warmer than before.
- **The street's kit** (build time `streetKit` 1, every piece from the lot's own hashes): a steel fire stair down the
  flank toward oncoming traffic of 45 % of the flats, tenant buildings, offices and hotels of the first three rows (9 m or
  taller), a landing at every floor with its rail, a flight between; aerials on the far rows' roofs; a steel sign frame
  with its board on a third of the commercial roofs without a billboard; a futon over the rail of one balcony in six
  (one in ten on the far rows), the wash on a pole on a third more; a stacked tenant sign on 45 % of the offices off the
  office district; a town house's lit box sign by the door and a board on its pent roof (the street's own fascia names:
  invented shops, no brands). +6.4 % of the city's built triangles on Tokyo's plan, no new draws (the chunks' merged
  meshes).
- **Timber washed warm** (live `eaveWash` 1.5): toward night a timber front (lapped boards, or a dark brown wall) takes
  the warm light of its eaves' lamps, lanterns and lit rooms, brightest at the street floor, scaled by LIGHT's street
  lights; compressed (the square root of the albedo), so near-black boards take nearly as much as pale ones and the grain,
  balconies and rails read where they stood black.
- **Noren** (same switch; geometry.ts `REAL_CLOTH_PATTERN`, real builds only): an inn's and a town house's doorway noren
  glow with the shop's light through the indigo cloth.
- **Every shop open** (live `shopsOpen` 0.92): toward night at least that share of the shops lit (LIGHT's own share
  where higher). **Lattice fronts** (live `latticeGlow` 2): an inn's or a teahouse's lattice room twice as bright toward
  night, its paper lit through the bars.
- **Curtains by day** (live `dayCurtains` 0.8): a curtain or blind at the glass takes 0.8 of the facade's light (0.55
  before), and nine flats in ten keep a denser, warm lace (0.66 of the pane, 0.36 before): Nara's upstairs window reads
  as a sunlit curtain, not a dark pane.
- **Shop pools on wet flags** (live `poolWet` 0.85; shop-light.ts `REAL_POOL_WET`): the pools fade by ROAD's published
  wetness (`realGroundUniforms.soraRealWet`) times 0.85, so soaked flags keep a faint remainder in each trade's colour and
  ROAD's mirror of the shop takes over; dry pavements keep them whole; the pixel and clean pictures never fade them. At
  the night hero after ROAD's second pass the faded pavement measures as the pavement with no pools at all (the pale band
  that remains there is not the pools).

Paired GPU costs (M1 Ultra, 1080p, shared GPU, rain 1, 480 frames): every live part at once (`all3`) -0.09 ms [-0.42,
0.42] at nara-1986:0:0.5; at tokyo:1:0.3 +0.43 [-0.63, 1.41] and +0.27 [-0.91, 1.23] with the null toggle +0.45 [-0.28,
1.28] in the same run (no cost to tell from the null). The build-time palette and kit cannot be toggled per frame; the
kit is +6.4 % of the built triangles in the same draws.

Tests: the third-pass block of `tests/real-picture-city-r27.test.ts`.

### Round 27, fourth pass: a 1986 street's signs and clutter, Tokyo's dawn frontage, dusk paper

- **Signage** (build time `signage` 1; buildings.ts `realStreetSigns`, run after each lot's builder on its own stream,
  hash 401): rows 1 and 2 of the shop-houses, tenant buildings, offices, flats, hotels, parlours and car parks carry
  sleeve signs (袖看板) at mixed heights, clear of both corners (where the builders' own signs hang) and 2.3 m apart:
  lightboxes printed with tenants' names (`verticalSign`), tall neon spelling a trade on its brackets and neon blades
  (`realNeonSleeve`: nightlife.ts's prints, most burning steady; the nightlife kit's spell themselves out and a still
  frame often caught them dark). The start's two glass blocks get three times Kanda's number, hung from 5 to 13 m (over
  the street trees' crowns), and the shop block a rooftop neon on its stand with chasing bulbs; a quarter of the tall flats and shop-houses too (none where the street kit's roof board stands,
  whose board now has a ring of chasing bulbs). The eating streets' shop fronts take lantern strings (提灯) under the
  eaves, and half the fronts a lit standing sign on the pavement. Density by district (Kanda 1, office 0.8, town 0.75,
  onsen 0.7, harbour 0.6, residential 0.5, Nikko 0.45, moat and quay 0.35); a street with its own sign pool (the old
  towns) at 0.55 of it, its sleeve signs mostly boards lit from within, and its town houses and inns in their register
  instead: a pair of red lanterns at an eatery's door, a cedar ball (杉玉) at one brewer's in six, the doorway noren
  printed with its trade (the noren atlas). Invented names and trades only. A sign stands out at most `clearance` − 0.5 m
  (1.3 m at most); nothing reaches the kerb. Signs are emissive faces (sign, neon and lamp materials), never lights:
  their light reaches the wet road as PIPELINE's screen-space reflection of those faces, as every lit front's does, and
  through bloom (the green sleeve at tokyo:0:0.62 lays its column on the wet lane).
- **Clutter** (build time `clutter` 1; `realStreetClutter`, hash 409, front row only): bicycles, 50 cc mopeds
  (`realMoped`), stacked beer cases, crates, potted plants at the shop fronts (clear of the shop's pavement light and of
  each other), gas meters, their pipe and its drip stain on a flank, and a closing shop's roller shutter part way down
  from its box (every shop opening the builder made: `Context.openings`).
- **Hayabusachō in Tokyo** keeps the National Theatre and Supreme Court 40 m behind the road at 1,990–2,215 m.
  Both pictures reserve their gardens and leave paved openings in the hedge. The [theatre garden](../../world/research/routes/tokyo-1986.md#hayabusachō-forecourts)
  has black pines with low ground cover. The court approach is wider and edged with low planting.
- **Mikasa in Nara** has [two hillside inns](../../world/research/routes/nara-1986.md#mikasa-hillside-inns)
  off the left side of the loop. The uphill hairpins beyond run through forest.
- **Flank room** (`PeriodLot.realFlankGap`, real layouts only, review finding): each lot's room to the next footprint
  beside each flank (tested at 0.2, 0.5 and 1.45 m). A fire stair (1.31 m out) stands on the flank toward oncoming
  traffic, else the other, only with 1.45 m clear; round 26's floodlight arms over a flank board stop 0.2 m short of the
  neighbour (none under 0.5 m); a gas meter needs 0.2 m.
- **The kit's runs** (geometry.ts `CityMeshBuilder.kit`, review finding): the street kit, signage and clutter build
  inside `kit`. A stream the kit opens first moves to where the build itself first writes it, so the chunk's meshes
  keep the order they have without the kit; with `traceKit` the runs are kept for the tests, which take them out and
  find the pixel build's signs, neon, flags and panes one for one, and every stream of the real build as without the kit.
- **The old pictures' shop pools** (review finding): `shopPoolMaterial(night, real)`; the pixel and clean pictures'
  material is c69e000's (program text hashed in the tests, its uniforms, three's own cache key); only the real one reads
  the trade colours and the wet flags (cache key `period-city-shop-pools-real`). A pool with no trade colour keeps its
  level in red whatever the level.
- **Dusk paper** (live `duskPaper` 0.75, `duskRooms` 1.4; LIGHT's dusk work): at dusk (`cityNight` over 1 but LIGHT's
  night still 0) the frame's exposure is 2–3, so a screen's lamplight, drawn at the night's level, blew past white to
  flat cream. Before LIGHT's night (`rcDusk` = clamp(cityNight) × (1 − night)) the paper's glow is drawn over the
  exposure (rcOpt13.z, read at upload) at `duskPaper` × the night's level, a deeper amber, and the glass over the paper is
  dull (its gloss 0.3, rough 0.5). Each paper-screened house has a mood (geometry.ts `REAL_HOUSE_MOOD`, its hash 421):
  most lit, 24 % dark (a lamp in one room in six), 14 % with a seated figure's shadow on a screen in three. Homes' and
  offices' rooms lit at dusk are `duskRooms` × LIGHT's share (the same decision for the glass and the wall's spill);
  full night as before.

Counts (the perf tool's draws and triangles, a/b over its creeping camera; same page, the city rebuilt with signage and
clutter off and on twice): at the hero (tokyo:0:0.95, rain) 351–354 draws either way, 1.20–1.21M triangles off and
1.23–1.24M on (+2.5 %); at Tokyo dawn (tokyo:1:0.3) 534–548 draws either way, 1.25M off and 1.26M on (+0.8 %). Against
the integrate tip before this pass (8c07046, before the merge of 4678c77): hero 343–351 draws and 1.17M triangles, dawn
522–538 draws and 1.24M (the dawn frontage, its kit and the merged work together: about +5 draws and +40k triangles
there). Frame cost of the build-time parts cannot be paired per frame; unpaired, alternating rebuilds on this shared GPU
read the same with them as without (hero 16.7–17.1 ms on, 16.9–23.2 off; dawn 15.6–16.5 on, 17.1–21.1 off). The live
dusk parts (`dusk4`: duskPaper 0, duskRooms 1) cost −0.07 ms [−0.43, 0.24] at kyoto-1986:0:0.262 (480 frames, null
+0.19 [−0.08, 0.46]). If a stretch ever needs it, the ladder step is `signage` 0 / `clutter` 0 (build time).

Tests: the fourth-pass block of `tests/real-picture-city-r27.test.ts` (the pool program's hash, the flank room and the
stairs, the signage, the clutter, the Hayabusachō forecourts, the dusk paper) and the kit-aware "keeps every draw" test of
`tests/real-picture-city-walls.test.ts`.

### Round 27, fifth pass: the booth, dusk windows, the start's signs, neon by day

- **The white box** at Tokyo's moat-road frontage (tokyo:1:0.3, and at night) was the phone booth, not a drink
  machine: the street kit draws its panels with the lamp material, so the real picture lit all four sides. In the real
  picture `realPhoneBooth` builds it instead: aluminium posts, kick panel, waist and head rails, open glass, a ceiling
  tube, the green phone and its directory on a shelf, and a back pane burning at a tenth of the tube (it reads as a lit
  booth at night). It draws nothing from the lot's streams. The drink machines (`realMachines`, and `vending` in the real
  picture) take a lid a step proud and darker than the cabinet and two dark flats round their foot (`realMachineFoot`);
  the photographed front stays their only lit face. Every other emissive box in the builders is a lamp head, bulb,
  lantern or floodlight head, so its glowing sides are right.
- **Dusk windows** (live `duskInns` 0.94, `duskGlow` 1.5, `duskPaper` now 1.2; uniform `rcOpt14`): at LIGHT's dusk
  (`rcDusk`, as before) an inn's and a townhouse's paper-screened rooms are lit at `duskInns` (0.8 at full night as
  before), each room at its own level (0.55–1.35 of the night's); a home's rooms burn `duskGlow` times as bright, amber
  (1.1, 0.8, 0.52), but a television's blue stays; the screens' glow is a deeper amber (1.2, 0.7, 0.34) over the exposure.
  Dark houses (`realShojiMood`'s 24 %) never take an inn (`ryokan`), and machiya() lights a townhouse whose painted front
  is an eatery or teahouse (`EVENING_TILES`). (Final sweep: that line first stood between machiya()'s `if (painted)` and
  its `else`, which then became the line's own, so every painted townhouse front also built the plain lattice front
  behind it, in every picture: the pixel and clean worlds' only geometry change from the round's base. It now follows
  the whole `if`/`else`; `tests/real-picture-old-geometry.test.ts` pins every lot of a street through all the districts,
  in the pixel and clean pictures, to c69e000's geometry.) The share of rooms lit at Kyoto's dusk was already about 0.93, so the
  change shows mostly as brighter, warmer panes on the inns' upper floors; how much the street glows depends on LIGHT's
  dusk exposure. Shop fronts were already at about 87 % of their night level at dusk and are unchanged.
- **The start's signs** (`realHeroSigns`, for the two glass blocks): a sleeve on every pier (bays of about 4.8 m, the
  corners 0.45 m in) from 3.5–4.1 m up to 7.8–9 m, a lightbox (`verticalSign`) or a neon blade (`realNeonSleeve`, steady),
  out as far as the clearance allows; the boutique a lit fascia board over every bay. The style lots no longer take the
  fourth pass's sleeves at 5–13 m, which the crowns hid. `realNeonSleeve` no longer spells itself out (a spelled-out
  cyan sleeve caught dark in a still was the one that read dark); one in ten blinks, none where `steady`.
  Seven in ten of the other lots 8 m and taller where the signs' density is 0.75 or more (Kanda, office, town) take a
  sleeve on a corner too (their own stream, hash 433).
- **Planned signs** (layout.ts `PeriodStreetPlan.realSigns`, `PeriodLot.realSign`, real layouts only): a plan marks the
  front-row lot under a point. Tokyo marks 6675 m on side −1 (the start's right-hand glass block: `realHotelSign`, the
  target's magenta acrylic lightbox ホテル 湯の花, on brackets from 9.6 m, colour code `REAL_PINK_SIGN`, which
  `realSignShader` turns magenta with white-pink lettering) and 6740 m on side 1 (the zakkyo about 65 m ahead on the left:
  `realRoofBoard`, a 9 m board 旭光石油 on legs and a catwalk over the tallest roof the zakkyo builder can draw, ringed with
  chasing bulbs 16 cm across, half a metre apart). The other pictures never read the plan.
- **Neon by day** (live `neonDay` 1; `realNeonShader` only): a tube is lit by `rcOpt14.w` = `realNeonOn`(LIGHT's lamp glow at
  the lens, `realLight.lamps.lens`), a smoothstep over `REAL_NEON_ON_CD` 100–300 cd (0 by day, about 96 in Nara's golden
  afternoon, 365 at the old towns' dusk, 410–420 at night). Off, the print's white cores are grey-white glass with a
  little of the gas's colour, on a dark painted box (gloss 0.45 on the glass). Lanterns and box signs (mode 4) burn
  × (1 + 0.45 × lamps × (1 − LIGHT's night)), the night's level once the lamps are on. The pixel and clean pictures' neon
  program (materials.ts, untouched) hashes the same at c69e000, ce35b6f and this pass (sha256 pinned in
  `tests/real-picture-city-materials.test.ts`).

Counts (the perf tool's null toggle, 60 frames over its creeping camera; mean, min–max): at the hero (tokyo:0:0.95,
rain) 385 draws (338–567) before and after, triangles 1,429,079 → 1,437,712 (+0.6 %); at Tokyo dawn (tokyo:1:0.3) 545
draws (497–681) before and after, triangles 1,351,558 → 1,352,431. The switch proof at tokyo:0:0.95 reads 341 draws and
1,212,513 triangles for the real picture standing. No frame-time claim: the GPU is shared.

Entrance steps, door mats and air-conditioner units on side walls remain unfinished.

Tests: the fifth-pass block of `tests/real-picture-city-r27.test.ts` (the booth, the machines' foot, dark houses,
the dusk shader, neon by day, the start's sleeves and fascias, the planned signs, the magenta lightbox), the fourth-pass
dusk test updated to the new defaults, and the neon program hash in `tests/real-picture-city-materials.test.ts`. Each
failed on ce35b6f's sources.
