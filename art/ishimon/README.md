# Ishimon • 石鳥居

Stone gate and approach to the hall beside Tarō-sugi. Model in metres, with
the local origin between the shafts at ground level. In Blender +Y faces the
road and +Z points up. After glTF conversion the builder places the model at
(5.10, 0, 2.49) with the steps ascending along +Z.

The profile follows the existing Nikkō reconstruction in
`src/game/three/period-city/taro-sugi.ts`. See the Tarō-sugi section in
`world/research/arcade/nikko-route-119-120.md`. The dimensions, individual
joints and wear patterns are artistic estimates for the 1986 setting.
The plinth and landing belong to the existing hall approach. The gate and
stairs remain separate from the roots, planting, roadside rail and hall.

## Editing

Open `Ishimon.blend` in Blender 5.3. The 26 parts are grouped in a single
collection. The studio shader uses procedural grain in metres. The game
uses the vertex paint, contact shading and roughness from the bake, then
projects stone relief and rain over the assembled mesh. Inspect both the
player view and the upper shoulders of the two pillars when changing the
curved lintel.

To regenerate both the blend file and `public/assets/models/roads/ishimon.glb`,
save any manual edits separately. In an empty Blender MCP scene, run

```python
import runpy
runpy.run_path('/absolute/path/to/art/ishimon/build.py', run_name='__main__')
```

From the project root, check the decoded mesh and the procedural version with

```sh
node_modules/.bin/tsx --test tests/real-picture-sannai.test.ts tests/period-taro-sugi.test.ts
```

The checks raycast across each bearing, up the seven steps, and onto the
landing. Preserve the road clearance, the crown at the spring of the
curve, and the landing seam at 2.79 m. The final riser tops out at
1.027 m with a few millimetres of wear down the middle.
