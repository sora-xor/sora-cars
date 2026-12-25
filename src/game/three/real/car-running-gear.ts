import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Buckets, box, circle, sweep, type V3 } from '../period-cars/shapes';
import { tube, type BodyFrame } from '../period-cars/shell';

// The same vertex format and light as the existing metal fittings. Bake
// cavity shading into the parts and keep separate metal/roughness values.
const finishes = {
  steel: [0x434347, .44, .59], zinc: [0x918b7f, .66, .45], iron: [0x504743, .28, .77],
  rubber: [0x211f23, .01, .91], spring: [0x813a30, .27, .42],
  pad: [0x272630, .02, .88], hair: [0x191417, 0, .73], skin: [0x985a43, 0, .67],
} as const;

function batch(buckets: Buckets) {
  const parts: THREE.BufferGeometry[] = [];
  for (const [key, geometry] of buckets.build()) {
    const [hex, metal, rough] = finishes[key as keyof typeof finishes];
    const color = new THREE.Color(hex);
    const p = geometry.getAttribute('position');
    const tint = new THREE.Uint8BufferAttribute(new Uint8Array(p.count * 3), 3, true);
    const surface = new THREE.Uint8BufferAttribute(new Uint8Array(p.count * 3), 3, true);
    for (let i = 0; i < p.count; ++i) {
      // Recesses in the floor receive little sky. Exposed fasteners and
      // the outer faces of the arms still catch the light of passing cars.
      // The damper's top stands in the shade of the wheel housing.
      const depth = p.getY(i) > .42 ? .3 : .26 + .4 * Math.abs(p.getX(i)) + .29 * Math.abs(p.getZ(i)) / 1.6;
      tint.setXYZ(i, color.r * depth, color.g * depth, color.b * depth);
      surface.setXYZ(i, metal, rough, 0);
    }
    geometry.deleteAttribute('uv');
    geometry.setAttribute('color', tint);
    geometry.setAttribute('_finish', surface);
    parts.push(geometry);
  }
  const geometry = mergeGeometries(parts, false)!;
  for (const part of parts) part.dispose();
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

function suspension(frame: BodyFrame) {
  const b = new Buckets();
  const { front, rear, track, width, radius } = frame.wheels;
  const rod = (part: keyof typeof finishes, r: number, ...p: V3[]) => sweep(b, part, circle(r, 7), tube(p));
  const upright = track - width / 2 - .048;
  for (const z of [front, rear]) {
    box(b, 'steel', [-.43, .157, z-.057], [.43, .22, z+.057]);
    rod('iron', .023, [-.37,.201,z-.135], [.37,.201,z-.135]);
    for (const side of [-1, 1]) {
      const x = side * upright;
      const hub: V3 = [x,.166,z];
      // Triangulated lower links, rubber bushes and plated pivots.
      for (const offset of [-.132, .132]) {
        const joint: V3 = [side*.326, .185, z + offset];
        rod('steel', .019, joint, hub);
        rod('rubber', .032, [joint[0],.156,joint[2]], [joint[0],.219,joint[2]]);
        rod('zinc', .014, [joint[0],.15,joint[2]], [joint[0],.163,joint[2]]);
      }
      rod('iron', .026, hub, [x,radius,z], [x+side*.076,radius,z]);
      rod('steel', .021, [x,.247,z], [x,.474,z]);
      rod('zinc', .013, [x,.463,z], [x,.576,z]);
      // The rubber top mount: over a small tyre the bare end of the rod showed as a pale tab.
      rod('rubber', .037, [x,.556,z], [x,.612,z]);
      // A wound coil, set between its perches in the dark wheel well.
      const coil: V3[] = [];
      for (let j = 0; j <= 36; ++j) {
        const angle = j * Math.PI / 4;
        coil.push([x+.037*Math.cos(angle), .325+.006*j, z+.037*Math.sin(angle)]);
      }
      sweep(b, 'spring', circle(.0057, 4), tube(coil), false, false);
      for (const y of [.32, .545]) rod('steel', .045, [x,y-.006,z], [x,y+.006,z]);
      rod('rubber', .006, [x,.218,z-.037], [x-side*.071,.24,z-.11], [side*.445,.20,z-.11]);
    }
  }
  // Pressed rails, floor ribs and the exhaust heat shield.
  for (const side of [-1, 1]) {
    box(b, 'steel', [side*.435-.04,.166,rear], [side*.435+.04,.238,front]);
    for (const z of [rear+.28, 0, front-.28]) {
      box(b, 'iron', [side*.27-.19,.183,z-.024], [side*.27+.19,.23,z+.024]);
    }
  }
  rod('iron', .028, [.19,.18,front], [.178,.171,.46], [.179,.17,rear-.23]);
  rod('zinc', .047, [.178,.17,-.55], [.178,.17,-.14]);
  for (const z of [-.503, -.192]) rod('steel', .051, [.178,.17,z-.007], [.178,.17,z+.007]);
  return batch(b);
}

// From the chase camera the head can be only six pixels across. Keep
// the two seats, dashboard and an occupied driver's silhouette behind
// the full glass instead of shading eyelids and dozens of hidden surfaces.
function cabin(frame: BodyFrame) {
  const b = new Buckets();
  const [x, y, z] = frame.seat;
  const pad = (key: keyof typeof finishes, centre: V3, rx: number, ry: number, rz: number) => {
    b.geometry(key, new THREE.SphereGeometry(1, 8, 5).scale(rx, ry, rz).translate(...centre));
  };
  box(b, 'rubber', [-.626,.42,frame.cabinTail+.06], [.626,.66,frame.cowl-.04]);
  box(b, 'pad', [-.625,.64,frame.cowl-.26], [.625,frame.belt(frame.cowl)-.027,frame.cowl-.035]);
  for (const side of [-1,1]) {
    pad('pad', [side*x,y+.33,z-.155], .226,.247,.095);
    pad('pad', [side*x,y+.586,z-.196], .117,.10,.061);
  }
  pad('pad', [x,y+.418,z+.016], .224,.17,.122);
  pad('skin', [x,y+.66,z+.101], .088,.115,.098);
  pad('hair', [x,y+.712,z+.062], .098,.094,.111);
  return batch(b);
}

const parts = new WeakMap<BodyFrame, { suspension: THREE.BufferGeometry; cabin: THREE.BufferGeometry }>();
const mounted = new WeakMap<THREE.Object3D, ReturnType<typeof mountRunningGear>>();
export const runningGear = (car: THREE.Object3D) => mounted.get(car);

/** Both levels share one draw and one material. Only swap the per-car
 * mesh pointer, never a shared geometry's index, ranges or attributes. */
export function mountRunningGear(car: THREE.Object3D, body: THREE.Group, frame: BodyFrame,
  material: THREE.MeshStandardMaterial): { mesh: THREE.Mesh; near: THREE.BufferGeometry; far: THREE.BufferGeometry } {
  let both = parts.get(frame);
  if (!both) {
    both = { suspension: suspension(frame), cabin: cabin(frame) };
    parts.set(frame, both);
  }
  const mesh = new THREE.Mesh(both.suspension, material);
  mesh.name = 'Suspension and crossmembers';
  mesh.receiveShadow = true;
  body.add(mesh);
  const gear = { mesh, near: both.suspension, far: both.cabin };
  mounted.set(car, gear);
  return gear;
}
