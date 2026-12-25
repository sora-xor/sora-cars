// Blender uses X across the body, Y towards the tail, Z up.
// Bend before baking, so triangles follow the same crown as the pressed steel.
import { readFileSync } from 'node:fs';
import { bodyFrame } from '../../src/game/three/period-cars/shell.ts';
import { BODY_SPECS } from '../../src/game/three/period-cars/bodies.ts';

const lid = bodyFrame(BODY_SPECS.kakeru);
const vertices = JSON.parse(readFileSync(0, 'utf8'));
process.stdout.write(JSON.stringify(vertices.map(([x, y, z]) => z + lid.top(-y, x))));
