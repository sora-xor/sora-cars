// One module graph for tests that build the race world under a picture choice: Vite's runnerImport loads each entry
// on its own, so world.ts must be loaded with the graphics.ts the test sets the picture in.
export { getRaceWorld } from '../../src/game/three/world';
export { setPicture } from '../../src/game/three/graphics';
