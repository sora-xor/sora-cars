# 商店街　Twelve shop windows, 1986

Open [Shoten.blend](Shoten.blend) in Blender 5.3. Press F12 for the three rows of shops in Cycles. Each of the twelve collections separates the shop shell from the stock and signs. The front faces +Y. Each bay is 5.40 m wide and 2.60 m tall before fitting it to a site. The lettering is packed into the scene.

| Collection | Detail to inspect |
| --- | --- |
| tsukemono · 漬物店 | Stave seams, iron hoops, four different pickles in brine and clipped tickets |
| ko · 香舗 | Sixty drawers with label pulls, three printed incense cartons and a glazed burner |
| fude · 筆店 | Three rails holding 48 brushes, with varied shafts, brass ferrules and tapered tips |
| tofu · 豆腐屋 | Smooth white curd in cold water, fried tofu with a pitted crust and a separate draining rack |
| tatami · 畳店 | Rolled stock, cloth bindings and bundles of rushes |
| engawa · 茶店 | Low benches and the ribbed underside of a paper parasol |
| uoya · 鮮魚店 | Three kinds of whole fish with eyes and fins, two types of fillet, shiso leaves, ice, dial and pan |
| game · ゲームセンター | Four cabinets with original marquees, recessed screens, joysticks and 50-yen coin slots |
| sentaku · 洗濯店 | Printed claim tickets on collared shirts, wire hangers and a counter scale |
| jun · 純喫茶 | Coffee jelly, cream, cherries, tiny handled cups and a padded booth |
| men · 中華そば | Chāshū, egg and chopsticks over the noodle bowls, plus chrome foot rails under the counter |
| manju · 饅頭店 | Slatted lids, open bamboo steamers, three stamped buns and folded paper gift wraps |

## Period references

The folded cartons and paper bands take cues from [Daiichi Shikō’s packaging archive](https://www.lifedesign.co.jp/cp/80th/). The tofu shop draws on [Minato City's neighbourhood history](https://www.city.minato.tokyo.jp/documents/9397/shiba20.pdf#page=1). For the café furnishings see [Tokyo's account of Shōwa coffee houses](https://www.gotokyo.org/en/new-and-now/new-and-trending/250623/topics.html). The [Edo-Tokyo Open Air Architectural Museum](https://www.tatemonoen.jp/restore/intro/east.php) and [Naramachi's illustrated guide to townhouses](https://naramachi-nigiwainoie.jp/english/wp-content/uploads/2018/11/machiya_guide_english.pdf#page=5) give useful context for the upper façades.

These are original game designs. The mix of tenants, individual fittings, shop names, prices and three arcade screens are imagined. The street scenes interpret late Shōwa Japan. They do not document the occupants of specific addresses in 1986.

## In the game

In Real, `period-city/shoten.ts` matches a shop to a trade and records its entrance, sill and setback. The city positions the glass for the six enclosed displays independently, keeps the other counters open, reserves room beside entrances, and places awnings and signs. Multiple shops can share a building while keeping their own canvas, counters and trim. The summit uses its existing teahouses and skips the urban shop collection.

The fishmonger, tofu shop and cleaners each have seven courses of 30 tiles on a cement bed. Every piece has its own pitch, bevels and glaze. The sixth course carries a two-colour border. The [exterior finishes](../keshou/README.md) use a separate surface bake.

Each standard shop exports as one instanced mesh with 5,192 to 9,872 triangles. The lighting bake traces contact shadows and measures the light reaching the fittings. On paper and signs the first two surface components carry texture coordinates. A separate flag keeps the print ink fixed while the trim changes colour. The model replaces the painted frontage inside 57 m and gives way to that same painting beyond 64 m on departure.

## Stock and labels

The 1920 × 3680 sheet has 42 large signs in the upper seven rows. The lower six rows contain eight 240-pixel cells each. Every cell has an eight-pixel inset to limit bleed at oblique angles.

| Cells | Artwork |
| --- | --- |
| 42–47 | Fish counter price cards |
| 48–55 | Three fish skins, two fillets, crushed ice, scale face and shiso |
| 56–63 | Pickle tickets and four brine and skin patterns |
| 64–71 | Three steamed bun stamps, three box wraps and two tickets |
| 72–79 | Incense packets, drawer label, fresh and fried tofu and price cards |
| 80–89 | Three marquees, coin plate, noodle broth, coffee sign, dango price, calligraphy paper, tatami edging and laundry ticket |

Each label carries its projection plane in the material. Update the centre and axes together when moving it in Blender. The game uses the first two components of `_surface` for UVs. A third component of 5 selects a print. A value of 5.25 identifies a textured solid. The shop shader uses its luminance for submillimetre relief, fades that relief with distance and keeps the solid visible while the print loads. Light and shade remain baked into the mesh.

The two shop builders request 16 bits from Blender 5.3’s meshopt exponential filter for the eighteen rooms with new goods. The default 12-bit setting can flatten small triangles on the eyes, scallions and buttons. The baker restores the previous setting after each export. Decoded triangles, gutters and the distinction between paper and food are covered by the shop tests.

## Counter-distance models

Open [Shoten-close.blend](Shoten-close.blend) to inspect the finer forms. The timeline selects one camera per frame, in the table order above. Frame 7 opens on the sea bream. Frame 12 looks down on stamped buns and frame 13 returns to the full row. F12 renders the selected camera. The packed sheet, recessed lights and focus distances are part of the Blender scene. In the game the same stock receives the local shop lighting.

`curves.py` builds round caps, tapered sections and rolled edges. The ring count follows the size of the object. The fish use separate curves for spine and girth, an eye fitted against the cheek, curved tail membranes, folded fins and a closed bed of ice. Each bun has an irregular dome, a flattened foot, a paper slip and a slatted basket floor. The tofu skin, fried edges, lacquerware, buttons, lamp shades, brush shafts and cup handles use their own cross sections. The cutters retain the flat faces of timber and packaging. The 18-bit export setting for these twelve close models protects the smallest ribs, wires and bevels.

Each bay has one regular file under `public/assets/models/shoten` and one close file under `public/assets/models/close`. The projector uses the same coordinates for both. The [other six merchants](../mise/README.md) use the same detail switching.

In Real, an active shop within 24 metres of the camera can request its close model. It replaces the regular geometry inside 11 metres, then stays until the camera reaches 14 metres. The thresholds measure straight-line distance to the bay centre at the threshold. An unfinished or failed request leaves the regular shop in place. Multiple instances can be at different distances. A close bay reuses the regular transform, entrance, glazing, tint, atlas and lighting. Leaving the course releases the cached geometry.

## Rebuild

Run these commands from the game checkout. The WebP is included. To change the lettering, edit `lettering.mjs` and run `node art/shoten/lettering.mjs` using Playwright Chromium and the game's Noto Sans JP font. The first Blender command replaces the standard scene and models. The second replaces the close scene and its twelve models. Save any hand edits separately first.

```sh
blender --background --factory-startup --threads 2 --python-exit-code 1 --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' --python art/shoten/build.py
blender --background --factory-startup --threads 2 --python-exit-code 1 --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' --python art/shoten/build.py -- --close
node_modules/.bin/tsx --test tests/real-picture-{shoten,close-counters,street-elevations,crown-views}.test.ts
```
