# Hakone ajisai

The four flowers and four leaf sprays in [ajisai.blend](ajisai.blend) were built for a single transparent Cycles render. The units in this study describe the orthographic layout. The game gives each cluster its size in metres. Each flower has a calyx, buds and overlapping folded sepals. Each leaf has a raised midrib and serrated edge.

The two upper rows of [heads.png](heads.png) contain the flowers. The lower rows contain oak sprays and whorls of broad leaves. The two halves of a flower wrap around its stem in the game. The atlas has no dependency on a specific lamp position. The light level and tint vary with each stem’s distance from the nearest roadside lamp.

To reproduce the study in a fresh empty Blender MCP scene, substitute the local project directory and run

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/ajisai/build.py', run_name='__main__')
```

The generator writes the editable scene and its image next to the script. The equivalent terminal steps, including the conversion to the game texture, are

```sh
blender --background --factory-startup --python-exit-code 1 --python art/ajisai/build.py
cwebp -q 94 -m 6 art/ajisai/heads.png -o public/assets/models/ajisai.webp
node_modules/.bin/tsx --test tests/real-picture-hakone-forest.test.ts
```

The original modelled bushes stay in place while the texture loads or when it is unavailable. To see the planting, drive roughly 540 m into the Hakone Arcade course in Real mode.
