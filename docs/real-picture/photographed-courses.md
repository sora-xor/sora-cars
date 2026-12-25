# The two photographed courses

Midnight Circuit (Hakone, Arcade 0, wet night) and Sakura Pass (Nikkō, Arcade 2, sunrise) are finished as if filmed on
a street in 1986. The other courses keep the finishes tuned against their own paintings.

The difference is one shared uniform, `photoCourse` in `src/game/three/real/photo-course.ts`. `setRealRoadMarks` sets it
once per course and each surface below reads it. `window.__soraReal.configure('road', { photographic: 0 })` turns it off
live, for a before and after on one page load. In every shader the painted finish stays as the other branch.

## What it changes

| Surface | Painted finish | Photographed finish | File |
| --- | --- | --- | --- |
| Asphalt | Pigment strokes, chips and tinted mineral grain over the lit colour | The scan's own albedo and roughness, darker wheel paths, a soft shoulder on lamp images in the water | `real/road.ts` |
| Gutter lids, kerb and flags | New-cement albedo; wet paving takes a pattern of warm flecks from the lamps | Dry concrete greyed by silt; wet paving takes only its reflections | `real/road.ts` |
| Timber | Red-brown stain, each board its own strong tone | Grey-brown, silver where rain and sun reach it, board tones drawn together (`soraAgedTimber`, by the hue of stained wood) | `real/aged-timber.ts` |
| Inn joinery | A standing lantern glow added to the wood | 28% of that glow, so the lamps light the wood | `period-city/komorebi.ts` |
| Paper windows | An inn's rooms at nearly one level and one cream | Room by room: over a quarter dark, most at one dim tungsten lamp, some under cool ring tubes, a few bright | `real/city.ts` |
| Bridge piers and plinths | A fixed floodlight glow | A third of that glow, the stone's scan nearly whole | `period-city/materials.ts` |
| Oil slicks | One even coat over an oval | A soaked, ragged stain with glossy pools drawn along the road; the hazard's mesh and grip are untouched | `real/oil-slick.ts` |
| Forecourts and drives | The forest-floor scan under a grey tint, nearly black | Bleached asphalt with drips and cracks, dark and glossier in rain; only neutral tints, so soil and lawns keep the scan | `real/worn-asphalt.ts` |
| Poured concrete | Dressed blocks, .6 by 1.2 m, on every upright floodlit face: arches, hangers, the station's sign band | The marks of the forms, a day joint every 1.5 m and rain runs on grey faces; painted timber, lacquer and cloth keep a plain face | `real/cast-concrete.ts` |
| Ploughed snow | A two-plane bank painted white over the forest-floor scan: a strip of dark earth, then, once white, a cast kerb | Separate slumped heaps with bare verge between them, steeper toward the road; grit on the cut sides and in the hollows. The mask is the banks' own paint | `period-city/ploughed-bank.ts`, `real/ploughed-snow.ts` |
| Dry ground | The wet road's traced mirror image | The street's blurred light, weaker at low angles; the wet film keeps its mirror | `real/pipeline-glsl.ts` |
| Conifer needles | Lifted yellow-green tips | A soft ceiling near the reflectance of cedar; shaded needles barely change | `real/nature-trees.ts` |
| Eaves wash | A fixed amber over any wall | The lamp's light in proportion to the board's own colour | `real/city.ts` |
| Cut stone | An unlit painted face, purple-brown at any lamp | A photograph of wet andesite on each block, its own offset, chipped edges and dark joints, lit by the street (`dressGranite`) | `real/dressed-granite.ts`, `period-city/river-art.ts` |
| Road cracks | The scan's one long crack repeated in black | Faint, except along old stretches about 46 m long | `real/road.ts` |
| Distant lights | A round glow for every lamp past 55 m, at the lamp's full size: a pair of drinks machines at 65 m was a white disc 1.6 m across | The glow stands in only for a light near the smallest dot it can draw; nearer lamps show their own shape | `period-city/far-lights.ts` |
| Head lamps | A cone, as bright on a parapet as on the road | A low beam: what lies above the lamp's own height keeps a tenth | `real/light-skyview.ts` |
| Pennants | The club's cloth on every other lamp, and at every landmark | One in three of those; the town's own on the rest (桜まつり, 歓迎, 交通安全, 温泉) | `period-city/street.ts`, `signs.ts`, `town-eaves.ts` |
| Guardrail banners | One about every 90 m a side | Half of them | `real/club-banners.ts` |
| Jackets | Four team colours for supporters; one red for every young man and light traveller | Seven ordinary colours, each worn to its own depth; one supporter in seven in club red | `period-city/walkers.ts` |
| Shade in a jacket | Baked into every fold down to a third, then shaded again by the street: blotches | The baked part is halved | `period-city/walkers.ts`, `real/club-blouson.ts` |
| Far mist at night | Violet, lighter than the sky | A dim grey blue | `real/painted-ridges.ts` |
| Flowers | Blue hydrangeas in bloom beside the snow | Dried heads on the verges, nandina with berries at the shops; Nikkō's April has azaleas only | `period-city/hakone-verge.ts`, `mise.ts` |
| Plain poles | Rubble courses wrapped round the shaft | Smooth spun concrete | `period-city/line-gear.ts` |
| Night fill | The mood's | Four times the sky and bounce fill, scaled by the night, so an unlit front keeps its shape | `real/light.ts` |

## Changes that reach every Real course

- Oaks in front of the Yumoto inns took 4.8 times the under-light, which lit the whole crown like a floodlight. They take
  .52 (`natureInnLight`, `real/nature-trees.ts`).
- The club windcheater used the crumples in its photograph as dye, which read as camouflage. It keeps the weave and the
  sharp creases; the broad folds come from the body's shape (`real/walker-finish.ts`). The zip no longer glows.
- Supporters who wave a flag no longer all rest the other hand on the hip. About a quarter keep it in the jacket pocket, a
  quarter raise the forearm and beat time, and the rest let it hang (`period-city/walkers.ts`).
- Schoolboys wear a tsume-eri: a stand collar with its white liner and five brass buttons (`period-city/walkers.ts`).
  After any change to a figure, run `scripts/build-walker-detail.ts` and give its file a new name
  (`WALKER_INDEX_FILE`): the lighter triangles are matched to the exact cut, and an old file is silently ignored.
- Chitose-bashi's box lanterns are paper lamps shaded from the bulb (`period-city/hakone-bridges.ts`).
- Shin-Asahi-bashi's lane, its two junctions and Yumoto's station square are bare asphalt in Midnight Circuit's free
  drive, where snow lies on every other upward face (`period-city/hakone-bridges.ts`, `period-city/yumoto-station.ts`).
- Nothing in the Hakone forest lights itself. A violet sheet with painted puddle glints lay over the concrete walk, orange glints
  lined the branches and amber streaks the coping, all in the lamp material (`period-city/hakone-verge.ts`,
  `period-city/hakone-forest.ts`). They are gone, and the wall's blocks lost their violet cast.
- The Hayakawa bridges' concrete returns about a third of the light, and a tenth where it faces the traffic. Its painted
  tints were as pale as fresh plaster (`weathered`, `real/cast-concrete.ts`).
- Midnight Circuit keeps its winter snow in free drive (the owner's decision, 23 December 2026).
- The ploughed heaps run out before side roads, bridges and the towns' shopfronts. The old bank ran across the Asahi junction as a strip of rough soil
  (`period-city/open-ground.ts`).
- The hillside stays under the paving of that junction. It came 3 to 12 cm through it on the far bank
  (`period-city/asahi-landing-plan.ts`; this one is in the ground itself, so every picture has it).
- Floodlit stone (bridge piers, landmark plinths) takes the street's bounce light (`period-city/materials.ts`).
- Yumoto's searchlights fall off across the beam and thicken where they cross low cloud (`period-city/sky.ts`).

## Limits

The night fill is a tuned level, not a measured one. The low beam has a flat cut-off: a real 1986 lamp for left-hand
traffic also lifts its beam at the left kerb.

The pennant sheet had four identical club cloths, and three of those cells now hold the town's cloths. Every other
picture picks the first cell, so it draws the same print from another place in the sheet. The pin in
`tests/real-picture-old-geometry.test.ts` was renewed for that and says how it was checked.
