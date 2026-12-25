# 役柄　Yakugara

The eight named drivers in the Real picture use the same character order as the speaker portraits in [story-portraits.ts](../../src/ui/story-portraits.ts). The illustrated portraits guided the proportions, hair, wardrobe, accessories and performance. The in-car faces are 3D interpretations of those paintings.

| ID | Driver | Dialogue art | In the car |
| --- | --- | --- | --- |
| 0 | Aki Soramoto | radio-right-v2 | Chin-length bob, separated bangs, red mechanic’s bib over a white tee |
| 1 | Ren Sorai | radio-left-v2 | Loose part, cream jacket, navy undershirt |
| 2 | Mei Amaha | ledger-left-v2 | Shoulder-length cut, silver drops, denim |
| 3 | Daichi Kumono | harbor-left-v3 | Red tied hachimaki, raised hairline, striped track jacket |
| 4 | Yui Utsugi | ledger-right-v2 | Swept fringe, high ponytail, red tie, gold hoops, mustard jacket |
| 5 | Jun Amano | ledger-right-v2 | Centre part, turned sides, teal jacket |
| 6 | Rei Sorashiro | office-right-v3 | Low bun, round wire frames, blouse and waistcoat |
| 7 | Toru Amamiya | boardroom-right-v3 | Swept side part, tailored jacket and striped tie |

[driver-cast.ts](../../src/game/three/driver-cast.ts) resolves recorded names against the cast. Aki appears at different positions in the Arcade and street grids. Arcade practice has an independent player and a named Aki opponent. Unnamed drivers keep the older variation by slot. The assigned actor affects rendering only.

## Editable heads

Open [Yakugara.blend](Yakugara.blend) and slide the Yakugara shape key to compare each actor with the original seated fit. The 17,274-vertex study per actor uses the project's [CC0 driver](../../public/assets/models/driver/PROVENANCE.md). Adjust the millimetre offsets in [build.py](build.py) to regenerate both the study and the displacement atlas. Manual shape key changes in Blender stay in the study. The runtime adds the hair, eyelids, eye shape, accessories and expressions separately in the same seat coordinate frame.

From the project root, with Blender and the game's Draco decoder available, run

```sh
mkdir -p output/real-suhada
node art/kasuri/scan.cjs output/real-suhada/head-fit.json
blender --background --factory-startup --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" --python art/yakugara/build.py
cwebp -quiet -q 97 -sharp_yuv -m 6 art/yakugara/cast.png -o public/assets/models/yakugara/cast.webp
```

The shared [Suhada builder](../suhada/build.py) samples the keyed front surfaces. The named atlas encodes signed XYZ offsets about byte 128 at eight steps per millimetre, with local visibility in alpha. The guest atlas keeps its original sixteen steps per millimetre.

The pupil line stays pinned as the nose, lip seam and chin move by different amounts. The sides of the mandible taper separately from the point of the chin. The smoother blend towards the ears reaches 216 mm behind the seat-space origin. If you change the quantization or these depth limits, match [driver-sculpt.ts](../../src/game/three/real/driver-sculpt.ts) to the bake.

The `profiles` table in [build.py](build.py) sets five distances in millimetres for each driver. The first brings the bridge and tip of the nose forward, fading out above the upper lip. The second moves the lips and incisors back together. The remaining three shape the cheek hollow, jaw angle and chin point. The chin taper continues underneath the jaw to avoid a second ridge in profile. [The likeness test](../../tests/real-picture-driver-likeness.test.ts) checks nose projection and tests the corners of each interpolation cell for folds after quantization.

Check the jaw in the seated pose too. [The cabin shader](../../src/game/three/real/car-enamel.ts) blends the head scale into the torso down to the collar. The neck needs enough room to turn under the jaw without compressing its shadow into a sharp line.

## Pigment and fit

The third row of each actor in [build.py](build.py) controls cheekbone width, jaw angle, chin breadth, the underside of the chin and the brow ridge. The last two act vertically and in depth respectively. Keep all five adjustments clear of the moving lid margins. Check the two sides of the jaw in profile as well as the front view. Rebuild the window lighting after changing the head shapes.

### Detail in close views

[driver-surface.ts](../../src/game/three/real/driver-surface.ts) subdivides the indexed body in the resting pose. The first pass follows the face and a second pass follows the inner curve of the lips. Each new vertex carries a normal, UV coordinates and four bone influences. This lets the shader sample the sculpt and expression fields along the curve while preserving the separate upper and lower lips. Each side of a texture seam gets its own UV coordinates.

The current driver body goes from 32,406 to 48,560 vertices and from 62,000 to 94,062 triangles at the highest detail. The named drivers share that surface. The extra level uses the existing draw and a screen-space error estimate of 0.54 mm in the seat frame. The original body and simplified levels remain available for wider angles. Switching to an unnamed driver restores the original geometry.

### Skin and costume

The original [cast.png](cast.png) was generated with OpenAI image generation using the eight in-game dialogue crops as references. The direction was a single 4 × 2 sheet of contemporary photographic interpretations of the 1986 characters, straight ahead under diffuse light, with the face clear of hair, hardware and costume. This is a texture source. The campaign illustrations are unchanged.

The 1774 × 887 sRGB WebP shares one sampler across the cast. Its measured pupil centres, separation and mouth height live in [driver-likeness.ts](../../src/game/three/real/driver-likeness.ts). A mask keeps photographed eyes and brows out of the moving sockets. [driver-brows.ts](../../src/game/three/real/driver-brows.ts) gives the distant pigment and individual hairs the same arc. A shared deformation moves the globes, lids and eyelashes together. The face and sculpt occupy the same sampler slots as the anonymous driver textures.

The cheek and moving eyelids sample the same Kinu skin map in the resting head coordinates. At close range the windscreen lights the bridge of the nose and the side window lights the cheek and brow. The oil channel narrows these reflections and the pore relief breaks them up. The lip keeps its own highlight. To check registration, hold the camera near the eyes through a blink, then turn the head under the same light. The reflection should move across the skin while the pattern of pores stays attached.

Each entry in `skinProfiles` in [driver-lids.ts](../../src/game/three/real/driver-lids.ts) selects a bare cheek patch and sets relief, pigmentation and oil response. Close shots measure the height gradient on both axes in the Kinu map. The resulting normal turns with the face and scatters the window reflection across pore rims. Comparing the centre to the same four neighbouring heights lets a recessed pore catch less light. The fine slopes fade as each pixel covers 0.075–0.28 mm, while the broader colour and oil variation remain visible. Applying the reflection after diffuse shading lets the hair and spectacle frames block it. A shared highlight curve protects the colour of the brightest cheek.

Aki’s straps, buckles and white tee follow the driving scene [bubble-dispatch-run](../../public/assets/story/scenes/bubble-dispatch-run.png). Her speaker portrait shows the bob and bangs. Each seat narrows the jacket, belt and upper arms together before the head turn, tapering to the unmodified steering pose at the wrists. The slight resting head tilts in [driver-expression.ts](../../src/game/three/real/driver-expression.ts) fade out as speed rises.

## Hair and light

[Utsushi.blend](Utsushi.blend) pairs each shaped face with the actual close racing groom and hardware. The strips in this scene support the runtime hair shader. The game adds the narrow moving hairs, eyelashes and reflected highlights separately. Rei’s transparent lenses share the same outline as the rims and let the face lighting pass through.

On the close hair mesh, each cross section stores its width, signed bend, row number and full width in the four short integers used elsewhere for eyelash motion. The shader interpolates distance across the lock and divides by the local width. It then follows the curve between rows. This keeps fine highlights from zigzagging across the triangle diagonals where a curl narrows.

The `hairline` table in [driver-strands.ts](../../src/game/three/real/driver-strands.ts) controls the sideburns and parting. A curved layer under each temple follows the same guides as the short hairs. These use the existing filament material and replace some wisps hidden under the main locks. Check both sides of the head, particularly the fit beneath Daichi’s headband and around Rei’s glasses.

The short hair on the seated model still covers the scalp between locks. [The portrait shader](../../src/game/three/real/driver-finish.ts) trims its tips below the ear in the resting head coordinates. For a clear view of that edge, look at Yui or Toru from the passenger window. Check Yui’s crown at the same time, where the tied hair opens above the temple.

After changing the hairstyle guides, fittings or Yakugara head shapes, run these two steps from the repository root. The second writes a fresh Utsushi scene and the lighting atlas. Make any lasting changes to the source guides or face profiles.

```sh
node_modules/.bin/tsx art/yakugara/guides.ts
blender --background --factory-startup --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" --python art/yakugara/shade.py
```

Each 176 × 152 cell in [shade.png](../../public/assets/models/yakugara/shade.png) follows the resting head at one millimetre per texel. RGB records obstruction towards the windscreen, side window and roof. Alpha carries the short-range contact term, stored as 1 − contact/2. The game blends these fields as the driver looks into a turn. Since the bake represents the resting groom, the shadow follows the head but does not resolve the movement of individual flyaways.

The same Blender session produces two more lighting maps.

* [locks.png](../../public/assets/models/yakugara/locks.png) follows the individual strips on the head. Each driver has two rows of 64 tiles. The 8 × 32 samples inside a tile describe the light reaching that lock from the left, right and upper windows. The first row of each three-rail strip starts a new tile. The one-based tile number shares the travel byte with the separate flyaway vertices. The elastic and the distant cut have no tile.
* [planes.png](../../public/assets/models/yakugara/planes.png) measures the diffuse response of the shaped skin from three directions. Each 160 × 176 cell is indexed by the original mesh, with the eye midpoint at (80, 44). Blender transfers each sample to the corresponding triangle on the actor’s face before tracing the light. The game attenuates this effect at the moving lips and eyelids. Both maps load independently and fall back to local lighting while unavailable.

Close named drivers use a second material group on the same mesh for the fine strands, brows and lashes. Their measured diameters determine how much of a pixel they cover. The pass blends RGB over the existing cabin and preserves the surface ID in the target’s alpha channel. The opaque group contains the supporting locks and the inside of the mouth. The guest and distant cuts still use a single draw.

For extreme close-ups, [driver-hair-curves.ts](../../src/game/three/real/driver-hair-curves.ts) follows the three rails of each fitted section. The first close view builds a single shared buffer for that cut. Each section has 29 samples and 36 instanced strands. The eight cuts have 120–128 sections, giving each driver 4,320–4,608 additional hairs. A fixed seed for each driver, section and strand keeps the strands attached through camera changes and replays.

[Loft.blend](Loft.blend) links the eight heads from [Utsushi.blend](Utsushi.blend). Rebuild it after changing the cuts or their accessories. Run the two commands above first, then run [loft.py](loft.py) in an empty Blender scene.

```sh
blender --background --factory-startup --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" --python art/yakugara/loft.py
```

At seven points on each of the 996 locks, Blender casts one ray outwards and four at an angle. Nearby locks and accessories limit how far the loose hairs can lift. The game reads these seven heights per lock in tenths of a millimetre from [driver-loft.generated.json](../../src/game/three/real/driver-loft.generated.json). It interpolates them along the 29 samples with a Catmull–Rom spline, pinning both ends to the cut.

The signed, normalized 16-bit attribute `soraBend.xyz` stores half the rate of change of the half-span along the centre rail. The shader uses it to turn the reflection as the lock twists or tapers. The fourth component stores the lift as a fraction of 6.4 mm. Neighbouring hairs follow the same broad curve, with smaller bends and reflections that fade as the camera pulls away.

The close layer uses one extra draw and the seat’s existing filament material. It fades from 0.93 to 1.55 metres from the eye line. Its vertices have a `soraLay.w` tag of 3.625. For these vertices `soraLash.xyz` contains the half-span across the lock, `soraLash.w` is the one-based light tile and `soraRadius` is the signed drop from the centre rail to the outer edges. The shader reconstructs the hair across this section and uses the same travel as the supporting lock. The light bake represents the parent sections, so no individual strand geometry needs exporting.

## Eyes and lips

The fourth row of each profile in [build.py](build.py) shapes the peaks of the upper lip, the two lower lip cushions, the lift and left-to-right bias at the corners, and the pad below each eye. The scan keeps the two lip margins together through the fit. Regenerate the face and window lighting after editing a profile. The brow hairs sample the same ridge as the skin beneath them.

The `eyelids` table in [driver-likeness.ts](../../src/game/three/real/driver-likeness.ts) sets the lower curve, upper arch, fold height and crease strength. Shape the orbit after the blink so that the two edges meet even when the actor changes. The lash line and waterline use the travel at each column of the [Suiren mesh](../suiren/build.py). Check the inner and outer corners as well as the centre when changing the scan.

At close range the iris uses two depths of the same Shizuku atlas. The inner layer shifts with the viewing angle and fades towards the pupil and outer rim. The vessels move with the sclera. The eyelid shades the eye as it closes and the wet edge follows the lid.

The [lash rows](../ubuge/README.md) share their anchor motion with the eyelids. The cornea, the moving folds and the skin at the ends of each fold share the corner colours in [driver-likeness.ts](../../src/game/three/real/driver-likeness.ts). Scrub a blink through full closure to check the last visible slivers of the globe. The lower lid should meet the cheek without a dark stripe below the lash roots. The [margin test](../../tests/real-picture-lid-margin.test.ts) checks the join and pore response at three resolutions. The [optics test](../../tests/real-picture-driver-optics.test.ts) checks both corners when the eye is shut.

## Performance

The lips on the seated scan are slightly parted. The vertex shader brings both edges together along the measured seam, allowing for the jaw pressure already applied by the concentration key. A smile, breath or open jaw releases the seal. The performance controls in [driver-expression.ts](../../src/game/three/real/driver-expression.ts) use race time for each actor’s glance, breath, head tilt and expression. Steering, braking and acceleration take over as the car moves.

The resting gaze comes from the dialogue portrait and fades as the car picks up speed. At 10 m/s the turn determines the horizontal aim. The smile, jaw opening on boost and tension between the brows under braking are separate for each driver. The cheeks follow the mouth with a short delay.

In close shots the four upper incisors share the opaque group of the seated hair mesh. Each crown has a curved face, a rounded cutting edge and its own tilt. The outer pair sit behind the inner pair. A common contact curve in [omokage.ts](../../src/game/three/real/omokage.ts) locates the lip seal and the shadow cast above the teeth. Unnamed seats keep the simpler mouth lining.

The regression tests in `tests/real-picture-driver-{cast,hair-curves,likeness,mouth,optics,performance,wardrobe}.test.ts`, `tests/real-picture-suiren.test.ts`, `tests/real-picture-cars-r27c.test.ts` and `tests/real-picture-story-hair.test.ts` cover roster transitions, the bakes, reuse between races, expression continuity, eyelid travel, iris detail, tooth geometry, lens and wardrobe fit, and strand widths when the car and street render at different resolutions.
