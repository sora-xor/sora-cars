# 街角　Shop windows, 1986

Open `Machikado.blend` in Blender 5.3. F12 renders the eight collections in Cycles. The front of each shop faces +Y and the threshold is at the centre of a 5.40 m frontage. The ceiling is 2.60 m above floor level. The doors are in different places, so the counters and displays face the street without blocking the entrance.

| Collection | Look for |
| --- | --- |
| hana · 生花店 | A second tier of buckets, cut stems and hanging baskets |
| senbei · 菓子舗 | Two stepped counters, paper gift boxes and pendant lamps |
| kado · たばこ店 | A red rotary payphone, handset cord and a sales hatch |
| shokudo · 食堂 | Sample dishes on three illuminated shelves and stools at the back counter |
| sensu · 扇子店 | Pleats, individual ribs and brass pivots |
| pan · パン屋 | Scored baguettes, bread tins and rolls |
| nurimono · 漆器店 | Nested bowls with gold rims, lidded boxes and hanging trays |
| tomoshibi · 提灯店 | Hanging lanterns, bamboo hoops and a split curtain |

The tobacconist draws on the [Tobacco & Salt Museum's shop displays](https://www.tabashio.jp/exhibition/2024/2402feb/) and [NTT East's history of the red telephone](https://www.ntt-east.co.jp/databook/history-public-phone-1971-1976.html). The diner's display draws on [Japan House's account of Japanese food samples](https://www.japanhouse.jp/en/stories/16-sample.html). The shops are original designs for a late Shōwa street. The individual tenancies, colours, signs and goods are imagined.

## Game assets

`build.py` uses the workshop tools in `art/roads/coachworks.py` and the mesh exporter in `art/bake.py`. Each model has one indexed mesh. The bake samples the broad inside faces and traces contact shadows against the original triangles. Two lighting channels store the light reaching each point from the warm and fluorescent fittings. The third channel selects the surface treatment. The shader uses local coordinates so the wood grain, metal brushing and paper texture follow the pieces when the room rotates.

In the Real picture, `period-city/machikado.ts` matches a room to the bay's trade and gives neighbouring souvenir sellers a choice of merchandise. `mise.ts` fits the room to an eligible opening and reserves a path to the sliding door. `omote.ts` supplies the reflective glazing. The painted trade returns at driving distance. Signs, glass, awnings and street furniture are added at runtime.

## Rebuild

Run this from the project root in a new Blender process. It regenerates the Blender file and all eight GLBs under `public/assets/models/machikado/`. Save any manual edits elsewhere first.

```sh
blender --background --factory-startup --threads 1 --python-exit-code 1 --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' --python art/machikado/build.py
```

After exporting, run `node_modules/.bin/tsx --test tests/real-picture-machikado.test.ts` inside the game project. The checks cover mesh bounds, lighting channels, unobstructed door approaches, near and far displays, awning prints and the tree lighting data.
