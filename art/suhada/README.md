# 素肌　Suhada

The eight heads in Suhada.blend share the original eye sockets and seat coordinates. Select a head and adjust its Suhada shape key between 0 and 1 to compare the form with the seated fit. The file is a sculpt study. The game supplies hair, eyelids, materials, motion and lighting separately.

## Rebuilding the seat fit

From the project root, run the following in a clean Blender session with the project's driver and Draco decoder present.

```sh
mkdir -p output/real-suhada
node art/kasuri/scan.cjs output/real-suhada/head-fit.json
blender --background --factory-startup --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" --python art/suhada/build.py
```

The original generic adult mesh comes from the project's CC0 MakeHuman driver. See public/assets/models/driver/PROVENANCE.md for attribution and upstream sources. The authoring script uses the same shape function for the editable mesh and the in-game displacement map. Change the twelve measurements in CAST to reproduce an adjustment in both places. Manual changes made only to the shape keys will remain in the study.

## Map registration

- sculpt.png contains four columns and two rows of 192 × 176 linear RGBA cells. Sample at pixel centres from the top left. The point (96, 32) lies between the pupils. One texel represents a millimetre in the resting face. The first three channels encode the seat-space XYZ offsets around 128 at 16 units per millimetre. Alpha stores cavity visibility. The deformation fades near the ears, leaving the back of the skull clear.
- skin.webp is a 1536 × 2048 sRGB study assembled from two original AI-generated reference sheets of fictional Japanese adults. The four crops are registered to the eye line, alar base and mouth, with their own measurements in skin-detail.ts. Colour differences across filtered versions of the same study provide fine skin detail. The original portrait sheet supplies the cast, facial hair and expression. The moving eyes and eyebrows are masked out.
- Driver lips have a recessed curved return in the same draw as the close hair. A negative fibre ID identifies this surface. It uses the same head transform and displacement as the lips.
- Nearby spectators use the Hitomi mesh with additional cheek, jaw and expression changes. Their lashes, teeth, hair and hachimaki remain separate from the skin texture. The additional locks use the existing salon batch. The near effects taper away at distance.
- The two new sheets load independently and are shared by materials. A missing sheet leaves the existing head or portrait available.

The hairstyle, club clothes and period setting are artistic interpretations of Japan in 1986. The characters are fictional. The comparison uses staged camera positions in the game's Real graphics mode.
