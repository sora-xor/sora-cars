# Shinkyō · Nikkō, 1986

[Shinkyo.blend](Shinkyo.blend) contains 26 editable assemblies. The model spans the Daiya upstream of the road crossing. Local Y runs along the bridge. Local Z is up, and zero is the height of the two landings. The game adds the banks, water, gate, trees and nearby structures.

## Dimensions and interpretation

The [Nikkō heritage guide](https://www.nikko-syaji-tanken.jp/futarasan_rinnoji/futarasan4/01.html) gives an overall length of 28 m and width of 7.4 m. The [city’s account of the Shōwa repairs](https://www.city.nikko.lg.jp/kanko_bunka_sports/bunkazai/3/2/6/6366.html) gives a deck radius of 58.782 m. Each of the 98 boards follows a chord of that circle. The [Fukuoka University archive](https://tbl.tec.fukuoka-u.ac.jp/bridge/09nikko_shinkyo/index.html) gives 6 m between the rails.

The curved deck bears on three lines of straight girders. The central timbers span the two cantilevered ends. Ten metal finials mark the main posts. See the [course research](../../world/research/arcade/nikko-route-119-120.md) for the structural account, differing published dimensions and reasons for the alignment. Pier placement, individual joints, boards, lamp positions, metalwork and wear are artistic estimates. The water level follows the game’s existing river.

## Rebuild

Open an empty scene in Blender 5.3 and run the following through Blender MCP with the path to the checkout. Keep any hand edits in a separate file.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/shinkyo/build.py', run_name='__main__')
```

The [generator](build.py) uses the [timber modelling helpers](../roads/machiya.py) and [vertex bake](../bake.py). It writes the editable file and [shinkyo.glb](../../public/assets/models/roads/shinkyo.glb). A temporary 17-bit meshopt exponent filter setting preserves the seams and small bevels at both ends of the span. The previous setting is restored after export.

From the repository root, run the following checks.

```sh
node_modules/.bin/tsx --test tests/real-picture-sannai.test.ts tests/period-{daiya,shinkyo}.test.ts
```

## In the game

The Nikkō route in Real mode loads one mesh with 53,364 triangles in one batch. The [wood shader](../../src/game/three/period-city/sannai-wood.ts) aligns the shared cedar scan with the deck joints and changes direction on the rails. The foot rail shades the deck along its full length. The piers share the riverbank stone, and the bronze and gilt age at different rates. Wear fades with distance to keep fine detail from flickering. The bridge carries no traffic. If the model is unavailable the [procedural bridge](../../src/game/three/period-city/shinkyo.ts) still meets the same landings.
