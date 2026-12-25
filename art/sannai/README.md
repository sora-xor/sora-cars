# 山内 · Sannai

[Sannai.blend](Sannai.blend) contains four collections for Sakura Pass at Nikkō. Each exports to a single instanced mesh in [the road library](../../public/assets/models/roads). +Y faces the road in Blender. The runtime uses metres and Y up.

| Collection | Geometry | Triangles |
| --- | --- | ---: |
| jinjaodo | Jinjaōdō, with swept copper roof, rafter ends, brackets, lattice doors, brass fittings, offering chest and lanterns | 12,700 |
| tarosugi | Tarō-sugi's root flare, moss, three interwoven rice-straw strands, bindings and folded paper streamers | 17,064 |
| daiya | Four offset, fractured outcrops with damp clefts and moss | 517 |
| daiya-bed | A rounded stone and a smaller cobble, with a dark band at the waterline | 172 |

## Historical scope

[Rinnō-ji's guide](https://www.rinnoji.jp/signboard/qr0031.html) dates the reconstruction of the hall to 1978. The small hall beside the tree represents the building in service in 1986. The roof finish, fittings, scale, roots, rock formations and weathering are interpretations. The road alignment follows [the existing Route 119 and 120 reconstruction](../../world/research/arcade/nikko-route-119-120.md). The game sets the tree back on the bank for clearance at the 5.7 m bend.

## Integration

The local frame in [taro-sugi.ts](../../src/game/three/period-city/taro-sugi.ts) supplies the existing stone steps, base, torii, nameboard, printed inscription and 43 m live cedar. The floor starts 1.026 m above the approach. The root flare blends into the original tree. The game uses the same bark and normal maps as the canopy's trunk and shares the cedar plank scan with the shops. The weathered andesite shader and local instance scales vary the rock faces across both reaches. If an individual mesh fails to load, its original procedural shape remains available.

## Rebuild

Save hand edits first. In an empty Blender 5.3 scene through Blender MCP, substitute the checkout location and run

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/sannai/build.py', run_name='__main__')
```

This regenerates the editable file and the four meshopt GLBs. The generator uses [the common assembly helpers](../roads/machiya.py) and [vertex baker](../bake.py). The baked occlusion is in the colour attribute. Metalness, roughness and emission are per vertex in `_finish`. Keep bark and moss roughness above .75 and the paper and rope below .75. The game uses that separation to mask the bark relief.

Run `node_modules/.bin/tsx --test tests/real-picture-sannai.test.ts tests/period-taro-sugi.test.ts tests/period-daiya.test.ts` for streamed model, placement, foam and fallback checks.
