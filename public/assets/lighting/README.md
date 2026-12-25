# Dusk illumination

`qwantani-dusk.hdr` is the unmodified 4K **Qwantani Dusk 2** HDR panorama by
Greg Zaal and Jarod Guest, distributed by Poly Haven under CC0. The original
download, byte count and SHA-256 are recorded in `PROVENANCE.json`.

At runtime, `src/game/three/dusk-environment.ts` adapts the linear HDR radiance
to the game's blue-hour palette: a cooler upper sky, mauve horizon and restrained
ground bounce. This operation retains the original panorama's 4K dimensions
and unclipped HDR values in a half-float target. The same adapted panorama
provides both the visible sky and image-based material illumination, so its
color is reflected consistently in the cars, glass and pavement. The source
file on disk is unchanged. Exposure and final display grading are separate
steps in the renderer.

## Sakura Pass

The Real sunrise sky uses the upper hemisphere of [Pink Sunrise](https://polyhaven.com/a/pink_sunrise)
by Greg Zaal, [CC0](https://polyhaven.com/license). The unmodified [2K Radiance file](https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/pink_sunrise_2k.hdr)
has 6,622,707 bytes and SHA-256 `cc3e84f4541f6e4d271997df10f472b08213c67e325543d2bbb674d1dec5e89e`.
The light rig keeps the live sun and the Japanese terrain silhouettes. The
capture contributes to both the visible background and the lighting cube.

## Street transport

Run `npx tsx scripts/bake-street-light.ts` from the repository root with a
C++17 compiler to rebuild the two bounce maps after changing arcade course
geometry, street lighting or the sunrise direction. Each is a linear RGBA8
data texture, 2048 columns wide. Pages contain a row of 32 probes for each
side, with a duplicated column at each end. A texel covers 0.5 m along the
road and 0.4 m in height. Squared red, green / 6 and blue / 2 store the
skylight, indirect sun and luminous surfaces, respectively. Alpha controls
coverage. The input uses the procedural building shell for replacement
models and excludes cars, individual people and other moving surfaces.
