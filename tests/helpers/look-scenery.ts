// The street lamp, the real picture's light and the picture switch from one module graph (tests/real-picture-look.test.ts
// loads this through Vite's runner, which gives the scans their asset base).
export { createStreetLamp, realLampLensGlow, REAL_LAMP_LENS, LAMP_LENS_FULL } from '../../src/game/three/scenery';
export { realLight } from '../../src/game/three/real/light-state';
export { setPicture } from '../../src/game/three/graphics';
