import * as THREE from 'three';

const angles = new THREE.Euler(0, 0, 0, 'YXZ');
const rotation = new THREE.Matrix4();

/** Both low beams use the car's heading and local X pitch. Place the actual
 * spots before the road, rain and mist read their positions and targets. */
export function placeHeadlights(lights: readonly THREE.SpotLight[], centre: THREE.Vector3, heading: number, pitch: number, colour: number) {
  rotation.makeRotationFromEuler(angles.set(pitch, heading, 0));
  for (let i = 0; i < lights.length; i++) {
    const light = lights[i]!;
    light.color.setHex(colour);
    light.position.set(i ? .66 : -.66, .68, 2).applyMatrix4(rotation).add(centre);
    light.target.position.set(0, -.65, 18).applyMatrix4(rotation).add(light.position);
  }
}

/** A lamp hanging out of its bucket throws a weak, stray beam; one that has gone throws none. Dimmed by colour, after
 * placeHeadlights has set it: switching a light off would recompile every lit material. `detached` and `loose` are
 * CAR_PARTS masks (drive/damage.ts): bit 2 is the left lamp, bit 3 the right. */
export function dimBrokenHeadlights(lights: readonly THREE.SpotLight[], detached: number, loose: number) {
  if (!detached && !loose) return;
  for (let i = 0; i < lights.length; i++) {
    const lamp = i ? 4 : 8, light = lights[i]!;
    if (detached & lamp) light.color.multiplyScalar(0);
    else if (loose & lamp) { light.color.multiplyScalar(0.35); light.target.position.y -= 4; }
  }
}
