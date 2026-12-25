# Full lap performance checks

Start a production preview with `npm run build` and `npm run preview -- --port 4173 --strictPort`. In a second terminal, run each course under the capture lock. Choose an unused output directory to preserve earlier traces.

```sh
SORA_CHROMIUM_CHANNEL=chrome sh scripts/lib/capture-lock.sh node scripts/test-live-cadence.mjs http://127.0.0.1:4173/ output/live-a race 2
SORA_CHROMIUM_CHANNEL=chrome sh scripts/lib/capture-lock.sh node scripts/test-live-cadence.mjs http://127.0.0.1:4173/ output/live-a race 0
```

The test uses the game's practice AI with seed 1986, eight cars, the Real renderer and a 1440 × 810 world at scale 1. Each three-lap drive runs in real time. The test checks the detailed assets, presentation path, progress and finish. Inspect the GPU name and errors in each JSON file. Check that the finish ticks agree between runs. The routes unfold continuously, so the three laps have different scenery.

## Reading the results

- `overall`, `laps` and `grid` describe animation-frame intervals between drawn poses. The grid covers the opening six seconds. A draw can miss a refresh even if the game callback finishes inside 16.67 ms.
- `pacing.missed` counts intervals longer than 25 ms, halfway between one and two refreshes at 60 Hz. `long` counts intervals at least 49.9 ms. Each interval counts once. `longestCleanMs` is the longest span with no interval above 25 ms.
- `pacing.worst` gives the position and duration of the largest gap, the preceding game callback and the wait until the next callback. Browser animation timestamps can differ from actual callback start times. Submission can block inside a callback. These values cannot isolate GPU execution time or measure display scanout.
- Compare multiple full runs at the same settings. Inspect the same road positions and record concurrent machine load. The capture lock coordinates this project's measurements only.

## Dense scenery and cars

The opening street cache uses up to twelve spare blocks during loading. Each root stays hidden until it enters the ordinary visibility window. At speed, the generator can yield between landmarks, street dressing and storefront assembly.

Repeated fittings in a city block share one geometry library. The r186 WebGL adapter combines adjacent visible instances only when they have the same index offset, count and consecutive placement IDs. The shader adds the instance number to the run's first placement ID for both transforms and paint. Three's counters still include every triangle. Count the submitted runs separately when profiling. The depth program has its own equivalent lookup. Unsupported renderers use the ordinary batch.

Shop slots keep their individual bounds and colour pairs for each camera. Finite-range shops exchange geometry inside the sun volume and cast in the live map. Switching one counter no longer invalidates a whole street. Rigid car pieces that share a pivot can submit their shadow geometry together. A detached or moved piece causes its group to fall back to independent draws.

Run the focused checks after changing either renderer or upgrading Three.

```sh
node --test tests/lap-pacing.test.mjs
node_modules/.bin/tsx --test tests/real-picture-{city-stream,street-detail,street-instances,frontage-cull,car-batches,fleet-depth,roadside-lod}.test.ts tests/scene-matrices.test.ts
```
