import * as THREE from 'three';
import { workVehicle } from './parked-commercial';
import type { PieceMaterial } from '../period-cars/shell';

/**
 * Round 27 (CARS, third pass): the parked cars no race body covers, built in the race cars' own
 * materials (parked-cars.ts lends them a donor car's, so they share its programs): a kei truck (a cab-over two-seater
 * with a drop-side bed, the farmer's and the greengrocer's), a light delivery van with sliding side windows
 * and a step-through scooter (the noodle shop's and the postman's, its leg shield cream, a carrier behind
 * the seat). Metres: ground at y = 0, +Z forward, +X the left side (as world.ts and the period bodies). Each group carries
 * `userData.tyreContacts` for the contact shadows. Lamps are the race cars' lens materials (parked-cars.ts turns them
 * off); the cabin glass is 'Windows' over a dark interior, so the car stages find the cabin and draw the glass as glass.
 */
export type BodyMaterials = Partial<Record<PieceMaterial, THREE.Material>> & { headLens?: THREE.Material; tailLens?: THREE.Material };

type V2 = readonly [number, number];

/** A side profile (z, y points, counter-clockwise seen from +X) extruded `width` across X, centred, edges rounded by `round`. */
function profile(points: readonly V2[], width: number, round = .03): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const depth = Math.max(.01, width - 2 * round);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: round > 0, bevelThickness: round, bevelSize: round * .6, bevelSegments: 2, curveSegments: 4 });
  geometry.rotateY(-Math.PI / 2);
  geometry.translate(depth / 2, 0, 0);
  return geometry;
}
function block(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d).translate(x, y, z);
}
/** A flat quad facing `normal` (glass panes and plates): corners a, b, c, d counter-clockwise seen from outside. */
function pane(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  geometry.computeVertexNormals();
  return geometry;
}

class Builder {
  readonly group = new THREE.Group();
  constructor(readonly m: BodyMaterials, name: string) { this.group.name = name; }
  add(geometry: THREE.BufferGeometry, material: THREE.Material | undefined, shadow = true): void {
    if (!material) { geometry.dispose(); return; }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    if (material === this.m.glass) mesh.renderOrder = 1;
    this.group.add(mesh);
  }
}

function commercialBody(m: BodyMaterials, kind: 'van' | 'keitruck'): THREE.Group {
  const b = new Builder(m, kind === 'van' ? 'SORA parked van' : 'SORA parked kei truck');
  const { parts, contacts } = workVehicle(kind);
  for (const [piece, geometry] of parts) {
    const transparent = ['glass', 'headLens', 'tailLens', 'reverse', 'amber'].includes(piece);
    b.add(geometry, m[piece as keyof BodyMaterials], !transparent && piece !== 'interior');
  }
  b.group.userData.tyreContacts = contacts;
  return b.group;
}

export const buildVan = (m: BodyMaterials) => commercialBody(m, 'van');
export const buildKeiTruck = (m: BodyMaterials) => commercialBody(m, 'keitruck');

/** A step-through scooter on its stand: 1.8 m long, cream leg shield, paint frame and fenders, black seat, rear carrier. */
export function buildScooter(m: BodyMaterials): THREE.Group {
  const b = new Builder(m, 'SORA parked scooter');
  const r = .28, front = .6, rear = -.62;
  const tyre = new THREE.TorusGeometry(r - .035, .035, 6, 20).rotateY(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(.07, .07, .1, 10).rotateZ(Math.PI / 2);
  for (const z of [front, rear]) {
    b.add(tyre.clone().translate(0, r, z), m.tyre);
    b.add(hub.clone().translate(0, r, z), m.chrome);
  }
  tyre.dispose(); hub.dispose();
  // The frame: the down tube from the head to the step, the body under the seat; the fenders over both wheels (paint).
  b.add(new THREE.BoxGeometry(.12, .61, .1).rotateX(.456).translate(0, .655, .335), m.paint);
  b.add(profile([[.22, .3], [.2, .42], [-.12, .44], [-.22, .64], [-.62, .68], [-.66, .56], [-.3, .48], [-.12, .3]], .22, .02), m.paint);
  b.add(profile([[front + .2, r + .2], [front + .12, r + .3], [front - .12, r + .32], [front - .22, r + .24], [front - .18, r + .2], [front + .16, r + .22]], .14, .02), m.paint);
  b.add(profile([[rear + .18, r + .34], [rear - .14, r + .3], [rear - .2, r + .2], [rear - .14, r + .22], [rear + .18, r + .26]], .16, .02), m.paint);
  // The leg shield (cream), the engine under the step, the seat, the carrier and the handlebar with its lamp.
  b.add(profile([[.38, .32], [.46, .9], [.4, .92], [.3, .36]], .48, .03), m.lower);
  b.add(block(.2, .2, .3, 0, .32, -.05), m.under);
  b.add(profile([[-.12, .74], [-.1, .79], [-.52, .8], [-.56, .74]], .26, .03), m.trim);
  b.add(block(.3, .03, .36, 0, .84, -.74), m.chrome);
  b.add(block(.03, .06, .36, .14, .81, -.74), m.chrome);
  b.add(block(.03, .06, .36, -.14, .81, -.74), m.chrome);
  b.add(new THREE.BoxGeometry(.05, .74, .05).rotateX(-.14).translate(0, .64, .56), m.chrome);
  b.add(block(.62, .03, .03, 0, 1.0, .46), m.chrome);
  b.add(block(.16, .1, .12, 0, 1.0, .5), m.paint);
  b.add(block(.1, .08, .03, 0, 1.0, .565), m.headLens, false);
  b.add(block(.08, .06, .03, 0, .7, -.85), m.tailLens, false);
  b.add(pane([-.08, .5, -.84], [.08, .5, -.84], [.08, .6, -.84], [-.08, .6, -.84]).rotateY(Math.PI).translate(0, 0, -1.68), m.plate, false);
  // On its side stand: leaning a little to its left (about the tyres' line on the ground).
  const lean = new THREE.Group();
  lean.rotation.z = .1;
  for (const child of [...b.group.children]) lean.add(child);
  b.group.add(lean);
  b.group.userData.tyreContacts = [[0, 0, front], [0, 0, rear]];
  return b.group;
}
