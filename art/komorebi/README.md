# 木漏れ日 · Komorebi

[Komorebi.blend](Komorebi.blend) holds the street side of a townhouse window and an open lintel for the mountain inns. Both are original interpretations for the 1986 setting. The Street camera shows the pair. Alcove looks through the sliding screens and Joinery looks under the transom.

## Construction

The Blender scene uses metres with Z up. The pavement is on the positive Y side of the model. The exporter turns that side to negative Z in game. Each collection exports from its local origin before the pieces are moved apart for the studio cameras.

- **出格子** · The projecting window fits a 2.2 m opening. Two paper shutters sit behind the timber strips and flank a recessed alcove with a pendant and a vase. The worn copper lip sits behind the rolling blind. One bay per eligible townhouse receives this arrangement. The [placement code](../../src/game/three/period-city/komorebi.ts) skips diners, blinds and any full-width koshi already fitted by the shop builder.
- **欄間** · The 2.6 m open screen spans one room. Its half posts meet over the balcony rail caps. The outside bays stay open for rainwater pipes and hanging signs. A section of the second storey gets a matching screen on selected inns.

The bake records contact shadows in the vertex colours. Negative roughness tags the timber that takes a stain per building. Only the paper and pendant transmit strong light. The game shades each bay in local coordinates, so changing the street chunk origin keeps the light on the alcove.

The window uses 1,960 triangles and the lintel 840. Each uses one instanced mesh per occupied chunk in [Wayside](../../src/game/three/period-city/wayside.ts). The old sliding screen and open rail remain when the models are unavailable.

## Rebuilding

Run the following with Blender MCP’s execute_blender_code in a fresh, empty Blender session. Set the checkout path first. This regenerates the two GLBs and replaces the studio file, so preserve hand edits separately.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/komorebi/build.py', run_name='__main__')
```

To check the two course approaches, paper depth and apertures, run this from the checkout.

```sh
node_modules/.bin/tsx --test tests/real-picture-komorebi.test.ts
```
