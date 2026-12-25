# Shida · Sannai woodland

[Shida.blend](Shida.blend) contains the editable fern and a second collection for the ground around Tarō-sugi. The proportions and planting are original interpretations for the game’s spring race. The arrangement of individual plants in 1986 is unknown.

## In Blender

The nine arching fronds and two unfurling shoots are separate objects. The folded leaflets have serrated edges and a pale rib. The studio fern has 18,172 faces. Open the hidden **Tarō-sugi • root bed** collection separately to see the elliptical layer of humus, curled leaves, moss and fallen twigs. The game supplies the surrounding stonework and tree.

Run [build.py](build.py) through Blender MCP in an empty Blender 5.3 scene, substituting the local project path. Save any hand edits separately before rebuilding.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/shida/build.py', run_name='__main__')
```

## In the game

The [fern mesh](../../public/assets/models/roads/shida.glb) uses 2,910 triangles. It shares the studio model’s growth pattern but uses fewer sections across each leaflet. An exported attribute stores distance along the blade, distance from its rib and the distinction between stalk and blade. The [material](../../src/game/three/period-city/shida.ts) draws veins when they are large enough to resolve. The same wind function bends both the plant and its shadow. The roots remain anchored.

The [bed mesh](../../public/assets/models/roads/root-bed.glb) uses 6,910 triangles. The soil follows the original mound beneath Tarō-sugi. Its rough surface receives the forest floor scan. The dry leaves, twigs and moss keep their own colours and normals. In Real mode each visible chunk groups the fern instances into one batch. The root bed is a single additional mesh at the cedar. Both are optional.

To check the placements and path, run

```sh
node_modules/.bin/tsx --test tests/real-picture-sannai.test.ts tests/period-daiya-footpath.test.ts
```
