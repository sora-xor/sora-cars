# 網代 · Ajiro

Street-level joinery for the Hakone and Nikkō onsen streets. In the source
file, X follows the facade, Y faces the road and Z is up. Each collection
contains editable meshes in metres. The studio rig has three inspection cameras.

| Asset | Mount | Triangles |
| --- | --- | ---: |
| `hikido` | Inn entrance and passage, centred on the existing noren | 8,514 |
| `marumado` | Window sill, between the posts of an existing bay | 11,046 |
| `sudare` | Underside of a lintel, measured from the top of the blind | 1,574 |

The sliding leaves stay inside the recessed door. The threshold projects
58 cm onto the pavement. On sloping streets, the game samples the ground
at both corners and fits stone treads between the sill and the pavement.
The door panels have pierced bamboo, turned pulls and a raised bronze
drain grille set into the first step. A folded copper hood shelters the
three faces of the paper light. The 旅館 lettering comes from Senroku.

Inside the entrance, a polished step rises from the stone genkan to a pair
of guest slippers and a rush mat. Beams span the passage between two lit
partitions. The far shoji leaves frame the painted room. The passage ends
1.865 m inside the building at the rear edge of the mat. Keep `LOBBY_DEPTH`
in `period-city/tategu.ts` in sync with this edge when editing the scene.
The backing glass moves only after the game has placed the entrance model.

The circular window has a 1.612 m clear opening with a stepped bronze
return and an opal pendant. Its shelf projects 380 mm. The kyūsu, two
porcelain cups, lacquer tray and celadon vase sit in front of the 84 mm
outer bead. The tea, recessed spout, grip and switch are separate surfaces.
Inside the opening, staggered shelves carry two tea canisters, nested bowls
and lacquer saucers. Keep the cabinet within the shallowest 236 mm reveal
so the house's painted dining room stays behind it.
The shade bows over nine woven tapes with real gaps between the reeds.

The game keeps the existing room and cloth visible. On a shop with a built
interior the room supplies its own casing. On a shallow painted shop the
fitting follows the original jambs beside its door. The width, wood stain,
placement and length of the blind follow each bay and lot. All three use
the existing Wayside paint and instancing path in Real mode.

## Rebuild

Start a fresh empty Blender 5.3 scene with the glTF exporter active. Pass
the following to Blender MCP's execute-code tool with the local absolute path.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/ajiro/build.py', run_name='__main__')
```

Edit `fitout.py` for placement, `interior.py` for the passage and tea
cabinet, and `window.py` for the surrounding joinery and vessels.
The build uses 14-bit positions so the thin
brushwork on the cups clears the glaze. It bakes contact shadows,
paint, finish and emission at each model's mounting origin through
`art/bake.py`. It exports one Meshopt primitive per asset in
`public/assets/models/ajiro/`, then arranges the originals for inspection
and writes `Ajiro.blend`. Rebuilding replaces the exports and source scene.

Run `node_modules/.bin/tsx --test tests/real-picture-ajiro.test.ts` for
decoded mesh, placement, clearance, omitted asset and picture-mode checks.
