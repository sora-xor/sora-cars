// The roadside infrastructure and the picture switch from one module graph (tests/real-picture-look.test.ts loads this
// through Vite's runner, which gives the scans their asset base).
export { createRoadsideInfrastructure, boundaryWallSupported } from '../../src/game/three/infrastructure';
export { setPicture } from '../../src/game/three/graphics';
