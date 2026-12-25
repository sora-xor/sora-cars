# 日陰 · Light inside the canopy

From the project root, run Blender 5.3 in the background.

```sh
blender --background --factory-startup --threads 1 --python-exit-code 1 --python art/hikage/bake.py
```

The bake imports each of the six trees from [Yamanami](../yamanami/Yamanami.blend) individually. It traces 64 rays at each of 10,794 positions through the actual branches and leaves. Opposite directions are paired so a completely open point has no directional bias. Each imported object is removed after sampling.

The result is `src/game/three/real/crown-light.json`. Each base64 string holds four bytes per probe, with X changing fastest, followed by Z and then height. The first three bytes encode twice the mean of the visibility-weighted directions in game coordinates, biased by 0.5. The last holds mean visibility. An open point has values near 128, 128, 128, 255.

`nature-transfer.ts` samples the grid when constructing each template. Instances share the four-byte vertex stream. At runtime the opening rotates with each planting, so the same branches respond to changing sky, shop or street light. Street species without their own study use the broadleaf of closest habit, scaled to match crown dimensions. Only the sampled data is needed at runtime.

Run the interpolation, exposure and geometry checks with

```sh
node_modules/.bin/tsx --test tests/real-picture-{crown-light,woodland,yamanami}.test.ts
```
