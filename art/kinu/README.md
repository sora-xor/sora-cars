# 絹　Kinu

Open `Kinu.blend` to inspect the five haircuts and 16 pairs of eyebrows. The cuts run from the feathered crop to the silver temples. The brows run left to right from portrait 48 through 63. The lashes sit below the fourth row. Hide **Combed waves** to isolate the 8,347 individual head hairs. The 2,924 brow hairs and 286 lashes are also editable, for 11,557 splines in all.

The broad waves have a crest and two rounded shoulders. Each transverse row has five samples. The control lanes are −1, −0.375, 0, 0.375 and 1. The two inner samples trace the changing roll of each lock, so the reflected light crosses a curve as the head turns. The narrower sections keep two edges and pointed ends.

Each cut has 54 broad waves shared with Nagisa and another 40 outer sections in the close view. The crop, side part, pageboy, gathered sweep and silver cut add 18, 16, 32, 12 and 14 temple rolls respectively. These outer sections and temple rolls follow cubic arcs with separate controls for the planted root, arch, turn and free end. Each carries a pair of finer hairs. Edit `outer_locks` and `temple_rolls` in `../nagisa/combs.py` to change their silhouettes. Hitomi casts against those same guides.

Each cut carries 40 groups of three loose hairs that follow the scalp before separating at their ends. A further 90 short hairs turn behind the ears on each cut except the long pageboy. In `filaments.py`, `nape` fits the first eight groups on each side to the skull. The other seven fan out behind the ear and curl down to the neck. The middle of a wave shifts from one bank of the lock to the other, so the glint travels down its curved crest as the spectator turns.

Each side has 24 groups of three short hairs in front of the ear. Blender casts rays against the resting Hitomi portrait to seat their ends and those behind the ear. The pageboy falls free of the cheek. Along each bank of the parting, twelve pairs rise from the furrow and tuck back under the adjoining wave.

Each lock narrows where it emerges from the scalp. At the other end, fine hairs follow its curl and separate over the last few centimetres. Beneath the fringe, 60 groups of three shorter hairs per cut follow the curve of the forehead. Sixteen longer curls per cut sweep back over that edge. Each follows a cubic curve from the scalp across the lifted bank. The free ends turn back across the brow at varying heights. The upper and lower lids each carry two rows of lashes. The shorter hairs emerge slightly farther from the wet edge.

## Rebuilding with Blender MCP

Use a new empty file in Blender 5.3, with its glTF exporter and meshoptimizer available. Run the following through Blender MCP from the checkout, adjusting the absolute root if necessary.

```python
from pathlib import Path
from runpy import run_path
kinu = Path('/path/to/sora-cars/art/kinu')
run_path(str(kinu / 'skin.py'), run_name='__main__')
run_path(str(kinu / 'build.py'), run_name='__main__')
```

This replaces the generated guide scene and the two runtime assets under `public/assets/models/kinu`. It needs the existing Hitomi portrait, Nagisa combs and shared mesh exporter. To carry a hand adjustment through a rebuild, edit the corresponding source guides in `brows.py`, `filaments.py`, `waves.py` or the lash guides in `build.py`. The runtime strips and editable curves come from those same guides.

For the `filaments.glb` export, `build.py` raises Blender 5.3’s meshoptimizer exponential filter precision from 12 to 17 bits. That reduces the largest position step on this model from about 122 µm to 3.8 µm. A typical strip near the end of an individual hair is just 60 µm wide before it tapers to one point. The script restores the previous precision even if the export fails. When changing Blender versions, check that the glTF add-on still exposes `io_scene_gltf2.io.exp.meshopt.EXP_FILTER_BITS`. The geometry checks in `tests/real-picture-kinu.test.ts` measure the exported strips after decompression.

Use a second empty Blender file for `studio.py`. It reads Kinu, Hitomi, Nagisa and the existing Suhada sheet of fictional Japanese adult faces. It writes the packed, two-camera `output/realism/twentyfourth/KinuStudio.blend`. Frame 1 shows the pageboy and frame 25 the silver temples. The studio is for examining the orbital surface, brow fit and strand shadows at rest. Its Cycles lights, high-resolution projected colour and wet eye material are specific to that study. The standalone portrait viewer uses the game materials and pose code.

## In the game

The shared portrait batch uses the final camera position to select fine hair within nine metres of a head. The original hair stays available while loading. A failed request leaves it in place. The colour and shadow passes use the same pose. The eyebrows sample the resting face and use barycentric interpolation of the Blink shape key. Upper and lower lashes follow their own lid arcs.

The glTF has 22 groups. Groups 0–4 contain the five cuts with 106–126 broad waves and 64 fine sections each. Groups 5–20 follow the original portrait order. Group 21 holds both sets of lashes. Positions are metres from the eye line at 1.578 m. The three components of `_finish` are group, vertical blink travel and section type (0 individual, 1 broad, 2 fine). The components of `_surface` are transverse coordinate, root-to-tip coordinate and lane.

`dermis.png` repeats every 48 mm at 16 samples per millimetre. It is linear data. Red stores height, green pigmentation and blue the surface film. The shader filters in resting coordinates, changes orientation around lids and lips and fades the fine detail as the surface recedes.
