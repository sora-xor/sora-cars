import * as THREE from 'three';
import { wheelGeometry } from '../period-cars/kit';
import type { PieceMaterial } from '../period-cars/shell';

/**
 * Round 27 (CARS, third pass): the parked cars no race body covers, built from simple solids in the race cars' own
 * materials (parked-cars.ts lends them a donor car's, so they share its programs): a kei truck (a cab-over two-seater
 * with a drop-side bed, the farmer's and the greengrocer's), a light delivery van (a one-box panel van, glass only in the
 * front doors) and a step-through scooter (the noodle shop's and the postman's, its leg shield cream, a carrier behind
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

/** A side window on the `side` (+1 left) at |x| `x`, rows y0..y1, from z0 (front) back to z1, facing out. */
function side_pane(side: number, x: number, y0: number, y1: number, z0: number, z1: number): THREE.BufferGeometry {
  const a = [side * x, y0, z1], b = [side * x, y0, z0], c = [side * x, y1, z0], d = [side * x, y1, z1];
  return side > 0 ? pane(a, b, c, d) : pane(b, a, d, c);
}
/** The windscreen: half width `x`, its base at (y0, z0), leaning back to its top at (y1, z1), facing forward and up. */
function screen(x: number, y0: number, z0: number, y1: number, z1: number): THREE.BufferGeometry {
  return pane([-x, y0, z0], [x, y0, z0], [x, y1, z1], [-x, y1, z1]);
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
  /** Four steel wheels (a scooter passes its own two), each turned out to its side. */
  wheels(radius: number, width: number, track: number, axles: readonly number[]): void {
    const pieces = wheelGeometry('steel', radius, width);
    const at = new THREE.Matrix4(), turn = new THREE.Matrix4();
    const contacts: number[][] = [];
    for (const z of axles) for (const side of [1, -1]) {
      at.makeTranslation(side * track, radius, z).multiply(turn.makeRotationY(side > 0 ? 0 : Math.PI));
      for (const piece of [...pieces.spin, ...pieces.fixed]) {
        if (piece.material === 'disc' || piece.material === 'caliper') continue;
        this.add(piece.geometry.clone().applyMatrix4(at), this.m[piece.material]);
      }
      contacts.push([side * track, 0, z]);
    }
    this.group.userData.tyreContacts = contacts;
  }
}

/** A 1980s kei truck: 3.2 x 1.4 m, the cab over the front wheels, a flat bed with low drop sides and a cab guard. */
export function buildKeiTruck(m: BodyMaterials): THREE.Group {
  const b = new Builder(m, 'SORA parked kei truck');
  const half = .69, belt = 1.04, roof = 1.74;
  // The cab's lower half: a near-upright face, the doors, the step down behind (paint), and the dark cabin above the belt.
  b.add(profile([[1.6, .36], [1.6, .62], [1.57, belt], [.56, belt], [.56, .36]], 2 * half), m.paint);
  b.add(profile([[1.53, belt - .02], [1.4, roof - .05], [.62, roof - .05], [.6, belt - .02]], 2 * half - .06, .01), m.interior, false);
  // Roof and pillars (paint): the screen leans back from the belt to the roof.
  b.add(profile([[1.42, roof - .06], [1.39, roof], [.58, roof], [.58, roof - .06]], 2 * half, .02), m.paint);
  for (const side of [1, -1]) {
    b.add(side_pane(side, half - .005, belt + .03, roof - .08, 1.42, .68), m.glass, false);
    b.add(block(.05, roof - belt, .06, side * (half - .02), (belt + roof) / 2, .6), m.paint);
  }
  b.add(screen(half - .06, belt + .01, 1.56, roof - .08, 1.41), m.glass, false);
  // The cab's back wall (paint) and its small window.
  b.add(block(2 * half, roof - belt, .03, 0, (belt + roof) / 2, .575), m.paint);
  b.add(block(.8, .28, .012, 0, 1.45, .555), m.interior, false);
  // Bumper, head lamps, grille strip and the mirrors on the door frames.
  b.add(block(2 * half + .02, .14, .1, 0, .42, 1.6), m.trim);
  for (const side of [1, -1]) {
    b.add(block(.2, .14, .03, side * .45, .78, 1.6), m.headLens, false);
    b.add(block(.04, .12, .08, side * (half + .05), 1.18, 1.38), m.trim);
  }
  b.add(block(.6, .06, .02, 0, .72, 1.605), m.trim);
  // The bed: floor, drop sides and tail gate (paint), the cab guard's frame (trim), the chassis under it.
  const bedFront = .5, bedRear = -1.6, floor = .7, gate = .32;
  b.add(block(2 * half, .05, bedFront - bedRear, 0, floor, (bedFront + bedRear) / 2), m.paint);
  for (const side of [1, -1]) b.add(block(.04, gate, bedFront - bedRear, side * (half - .02), floor + gate / 2, (bedFront + bedRear) / 2), m.paint);
  b.add(block(2 * half, gate, .04, 0, floor + gate / 2, bedRear + .02), m.paint);
  b.add(block(2 * half - .1, .55, .03, 0, roof - .4, bedFront + .02), m.trim);
  b.add(block(2 * half - .2, .25, 2.9, 0, .45, 0), m.under, false);
  // Rear lamps (red and amber on the gate's corners), the yellow kei plate below the gate.
  for (const side of [1, -1]) b.add(block(.12, .14, .03, side * (half - .1), .64, bedRear - .01), m.tailLens, false);
  b.add(pane([-.17, .48, bedRear - .04], [.17, .48, bedRear - .04], [.17, .64, bedRear - .04], [-.17, .64, bedRear - .04]).rotateY(Math.PI).translate(0, 0, 2 * (bedRear - .04)), m.plate, false);
  b.wheels(.27, .15, .58, [1.0, -.92]);
  return b.group;
}

/** A light delivery van: 4.2 x 1.7 x 1.95 m, one box, the cab over the front wheels, panel sides, two small rear windows. */
export function buildVan(m: BodyMaterials): THREE.Group {
  const b = new Builder(m, 'SORA parked van');
  const half = .84, belt = 1.1, roof = 1.95, nose = 2.1, tail = -2.1;
  // The body to the belt, and the panel sides above it behind the front doors (paint); the cabin's glass at the front.
  b.add(profile([[nose, .34], [nose, .66], [nose - .04, belt], [tail, belt], [tail, .34]], 2 * half), m.paint);
  b.add(profile([[1.22, belt - .01], [1.22, roof - .04], [tail, roof - .04], [tail, belt - .01]], 2 * half, .03), m.paint);
  b.add(profile([[nose - .07, belt - .01], [nose - .3, roof - .07], [1.24, roof - .07], [1.24, belt - .01]], 2 * half - .06, .01), m.interior, false);
  b.add(profile([[nose - .28, roof - .08], [nose - .3, roof], [tail + .02, roof], [tail + .02, roof - .08]], 2 * half, .03), m.paint);
  for (const side of [1, -1]) {
    b.add(side_pane(side, half - .005, belt + .03, roof - .1, nose - .2, 1.3), m.glass, false);
    b.add(block(.04, .1, .1, side * (half + .05), 1.25, nose - .2), m.trim);
  }
  b.add(screen(half - .07, belt + .02, nose - .06, roof - .1, nose - .3), m.glass, false);
  // A wagon's three side windows behind the front doors (a bare panel side read as a wall), its rubbing strip low.
  for (const side of [1, -1]) {
    for (const [z0, z1] of [[1.1, .3], [.18, -.62], [-.74, -1.86]] as const) {
      b.add(side_pane(side, half + .003, belt + .1, roof - .2, z0, z1), m.interior, false);
      b.add(side_pane(side, half + .006, belt + .1, roof - .2, z0, z1), m.glass, false);
    }
    b.add(block(.03, .07, 3.9, side * (half + .015), .64, -.05), m.trim);
  }
  // The rear doors' two windows over a dark back.
  for (const side of [1, -1]) b.add(block(.6, .42, .02, side * .4, 1.5, tail - .005), m.glass, false);
  b.add(block(2 * half - .2, .5, .03, 0, 1.5, tail + .03), m.interior, false);
  // Bumpers, lamps, the grille and the plate.
  b.add(block(2 * half + .02, .14, .1, 0, .42, nose), m.trim);
  b.add(block(2 * half + .02, .14, .1, 0, .42, tail), m.trim);
  for (const side of [1, -1]) {
    b.add(block(.22, .16, .03, side * .58, .8, nose + .005), m.headLens, false);
    b.add(block(.14, .3, .03, side * (half - .1), .78, tail - .01), m.tailLens, false);
  }
  b.add(block(.8, .14, .02, 0, .8, nose + .005), m.trim);
  b.add(pane([-.17, .5, tail - .06], [.17, .5, tail - .06], [.17, .66, tail - .06], [-.17, .66, tail - .06]).rotateY(Math.PI).translate(0, 0, 2 * (tail - .06)), m.plate, false);
  b.add(block(2 * half - .2, .25, 3.9, 0, .4, 0), m.under, false);
  b.wheels(.3, .18, .72, [1.35, -1.12]);
  return b.group;
}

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
