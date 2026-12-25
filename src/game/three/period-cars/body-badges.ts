import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BODY_SPECS, type ProceduralBody } from './bodies';
import { Buckets } from './shapes';
import { pieceKey } from './shell';
import { silverTrim, wheelRoundel, wheelTrimMaterial } from './wheel-roundel';

// Heights of the nose pins, outer radii and stand-off from the nose panel.
// The two low intakes sit behind the rally crossbar, so their badges sit on
// painted steel above it. The other three bridge the grille vanes.
const nosePins: Record<ProceduralBody, [height: number, radius: number, depth: number]> = {
  kakeru:   [.518, .027, .003],
  mikazuki: [.548, .034, .003],
  hokuto:   [.578, .038, .010],
  raimei:   [.680, .050, .018],
  hibari:   [.720, .039, .018],
};

function pin(radius: number, depth: number) {
  const mount = new Buckets();
  // A dark gasket behind the rolled nickel edge seats the enamel against
  // the body and closes the gap between slats when seen from the side.
  const gasket = new THREE.CylinderGeometry(radius + .002, radius + .003, depth, 32);
  silverTrim(mount, gasket.rotateZ(-Math.PI / 2).translate(depth / 2, 0, 0), true);
  wheelRoundel(mount, radius, depth, 32);
  return mount.build().get(pieceKey('wheelTrim'))!;
}

const cache = new Map<ProceduralBody, THREE.BufferGeometry>();

/** Both end faces belong to the fixed shell, outside the detachable
 * bonnet, hatch, bumpers and plate carriers. Share one draw and atlas. */
export function bodyBadges(body: ProceduralBody) {
  let geometry = cache.get(body);
  if (!geometry) {
    const { nose, tail, tailLamps, bumpers } = BODY_SPECS[body];
    const [height, radius, depth] = nosePins[body];
    const front = pin(radius, depth).rotateY(-Math.PI / 2).translate(0, height, nose);
    // Sit below the lamps, clear of the plate recess and centre script.
    // On the wagon the corner lenses leave space opposite the model name.
    const rearY = tailLamps.kind === 'blocks' ? .703 : (bumpers.rear[1] + tailLamps.y[0]) / 2;
    const rear = pin(.035, .003).rotateY(Math.PI / 2).translate(.331, rearY, tail);
    geometry = mergeGeometries([front, rear])!;
    front.dispose(); rear.dispose();
    // The stationary fitting shader takes roughness and metalness from
    // the geometry. Avoid the angular exposure reserved for wheel caps.
    const uv = geometry.getAttribute('uv');
    const finish = new THREE.Float32BufferAttribute(new Float32Array(uv.count * 3), 3);
    for (let i = 0; i < uv.count; i++) {
      if (uv.getX(i) > 0) finish.setXYZ(i, .08, .27, .06);
      else if (uv.getY(i) > 0) finish.setXYZ(i, .04, .74, 0);
      else finish.setXYZ(i, .9, .16, 0);
    }
    geometry.setAttribute('_finish', finish);
    cache.set(body, geometry);
  }
  const mesh = new THREE.Mesh(geometry, wheelTrimMaterial());
  mesh.name = 'SORA nose and tail badges';
  mesh.material.name = 'SORA enamel pins';
  mesh.receiveShadow = true;
  return mesh;
}
