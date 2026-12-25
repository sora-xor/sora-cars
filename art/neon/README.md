# After dark · 昭和六十一年

Open **After dark.blend** in Blender 5.3. The 32 sign collections hold 680 editable glass runs. Each curve includes both returns and carries a glass colour and a circuit number. The other meshes in each collection hold the enamel tray, electrodes, clips, insulators and wiring. The roadside stop has its own collection. The Studio collection contains six cameras, lighting and a wet street for inspecting the models.

The designs interpret the game's 1986 setting. The businesses, timetables and bus route numbers are fictional. The workshop display appears only in Blender.

## Where to look

Select **Real** in the game's picture settings. Distances are approximate metres from the start of the road. The same glass stays on its supports during the day. The street lamp controller brings up the discharge as the light falls.

| Route | Details |
| --- | --- |
| Tokyo | Neon over the opening straight, the used record shop near 211 m and signs approaching the end of the lap |
| Yokohama | Red and blue pub sign near 387 m, waterfront stop at 4,696 m and a disco sign around 5,176 m |
| Hakone | Projecting boards over the inn district and bus stops at 1,512 and 5,288 m |
| Kyoto | Live music near 851 m and a stop among the maples at 5,144 m |
| Aizu-Wakamatsu | Sora near 295 m, hot spring hotel near 1,123 m and a stop at 7,272 m |
| Nara | Unlit 焼肉 near 720 m and park stops at 3,304 and 5,752 m |
| Irohazaka | Woodland stops at 1,336, 2,556 and 5,496 m. The forest route skips the commercial sign library. |
| Nikkō | A projecting 喫茶 near 353 m and a mountain stop at 5,000 m |

## Authoring with Blender MCP

The full generator writes the source blend and replaces the three files under `public/assets/models/neon`. Preserve any hand edits separately. Run the following through `execute_blender_code` in an empty scene with Blender's glTF exporter enabled.

```python
from pathlib import Path
import runpy

project = Path('/absolute/path/to/sora-cars')
kit = runpy.run_path(str(project / 'art/neon/build.py'))
kit['signs']()
kit['stop']()
kit['export']()
kit['save']()
```

For a sign-only export from the saved scene, edit the spline control points in Edit Mode and call only `kit['export']()` after loading the kit. Keep the collection names, object origins and display transforms intact. Move sockets and clips with any revised bends. For a generated design, edit the paths in `kana.py`, `kanban.py` or `logos.py`. Regenerating the corresponding sign with `kit['signs']([index])` places the supports again.

## Runtime

The patterns follow the existing print order, with 16 landscape designs followed by 16 vertical designs. The front faces +Y in Blender and −Z in the game. The compressed GLB stores one reusable geometry per design. The three components of `_tube` identify the surface, relay bank and design. Relay zero burns steadily. Banks one through three sequence the ornamentation.

`spill.png` stores the light returned by each enamel tray and the coverage of the bent glass. The game uses this field on the tray and on distant signs. Geometry takes over within 42 m and remains active until 48 m on the way out. The four nearest projecting boards can tint nearby walls. Paper lanterns and printed light boxes keep their original materials.

The separate `noriba.glb` uses baked vertex paint. The road supplies the foundations, drainage, lamp and a break in the guardrail. The accepted stop positions also clear the ground cover and nearby trunks.

Run `node_modules/.bin/tsx --test tests/real-picture-neon.test.ts tests/real-picture-noriba.test.ts` to check geometry, lighting, placement, distance switching and cleanup.
