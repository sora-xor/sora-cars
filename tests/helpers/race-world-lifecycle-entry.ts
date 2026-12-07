// One module graph for the race world's lifecycle tests (tests/real-picture-lifecycle.test.ts): Vite's runnerImport
// loads each entry on its own, so the world, the picture state it reads and the real frame it publishes must come
// from the same graph.
export { getRaceWorld, RaceWorld } from '../../src/game/three/world';
export { setDrawablePictures, setPicture } from '../../src/game/three/graphics';
export { publishRealFrame, realFrame } from '../../src/game/three/real/frame';
export { createRace } from '../../src/game/engine';
