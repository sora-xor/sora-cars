import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CAR_PARTS } from '../src/game/drive/damage';
import { newBody, type CarBody } from '../src/game/drive/parts';
import type { CarModel } from '../src/game/three/car';
import { createCarDamage, dentGeometry, dentRoom, dentPoint, type Shell } from '../src/game/three/car-damage';
import { createCrashEffects } from '../src/game/three/crash-effects';
import { dimBrokenHeadlights, placeHeadlights } from '../src/game/three/headlight-pose';

const SHELL: Shell = { front: 2, rear: -2, side: 0.8 };
const HOOD = CAR_PARTS.findIndex(part => part.id === 'hood');
const crushed = (values: Partial<Record<number, number>>): CarBody => { const body = newBody(); for (const [i, v] of Object.entries(values)) body.crush[Number(i)] = v!; return body; };

/** A plain box car with a bonnet: the parts of a CarModel the damage view works on. */
function boxCar() {
  const group = new THREE.Group(), body = new THREE.Group(); body.name = 'Body'; body.position.y = 0.05; group.add(body);
  const paint = new THREE.MeshBasicMaterial(); paint.name = 'Primary';
  const shell = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 4, 12, 8, 30).translate(0, 0.65, 0), paint); shell.name = 'Primary shell';
  const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 1, 8, 1, 8).translate(0, 0.95, 1.3), paint); bonnet.name = 'bonnet';
  body.add(shell, bonnet);
  for (const [i, name] of ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'].entries()) {
    const wheel = new THREE.Group(); wheel.name = name; wheel.position.set(i % 2 ? -0.7 : 0.7, 0.3, i < 2 ? 1.2 : -1.2); group.add(wheel);
  }
  let detached = 0;
  const model = { group, setAppearance() {}, setOpacity() {}, animate() {}, setDamage(mask: number) { detached = mask; bonnet.visible = Math.floor(mask / 2 ** HOOD) % 2 === 0; },
    breakPart(bit: number) {
      if (bit !== HOOD) return null;
      const object = new THREE.Group(); object.add(new THREE.Mesh(bonnet.geometry.clone().translate(0, -0.95, -1.3), paint)); object.position.set(0, 1, 1.3);
      return { object, size: 0.8 };
    } } satisfies CarModel;
  return { model, group, body, shell, bonnet, detached: () => detached };
}

test('crushed metal moves in from the side that was hit, and only there', () => {
  const out = new THREE.Vector3(), front = crushed({ 0: 0.4, 1: 0.4, 2: 0.4 }).crush;
  assert.equal(dentPoint(newBody().crush, SHELL, 0.2, 0.5, 2, out), false);
  assert.ok(dentPoint(front, SHELL, 0, 0.5, 2, out)); assert.ok(out.z < 1.7 && out.z > 1.45, `the bumper is ${(2 - out.z).toFixed(2)} m back`);
  assert.equal(dentPoint(front, SHELL, 0, 0.5, -1, out), false, 'the tail is untouched');
  // The driver's left is +x: an offset hit on the left leaves the right corner nearly straight.
  const corner = crushed({ 0: 0.4 }).crush;
  dentPoint(corner, SHELL, 0.7, 0.5, 2, out); const left = 2 - out.z;
  dentPoint(corner, SHELL, -0.7, 0.5, 2, out);
  assert.ok(left > 0.3 && 2 - out.z < 0.02);
  // Fore-aft order survives a heavy hit: metal never folds through itself.
  for (const x of [-0.7, 0, 0.7]) { let last = -Infinity; for (let z = -1; z <= 2; z += 0.05) { dentPoint(crushed({ 0: 0.62, 1: 0.62, 2: 0.62 }).crush, SHELL, x, 0.5, z, out); assert.ok(out.z > last - 0.012); last = out.z; } }
  dentPoint(crushed({ 7: 0.3 }).crush, SHELL, 0.8, 0.5, 0, out); assert.ok(out.x < 0.62, 'a door is pushed in');
  dentPoint(crushed({ 7: 0.3 }).crush, SHELL, 0.8, 1.25, 0, out); assert.ok(out.x > 0.7, 'the roof rail holds');
});

test('a dented car can switch to another view of the same surface', () => {
  // Losing a panel swaps in a geometry that shares the dented one's vertices but that nothing has measured yet.
  const { model, shell } = boxCar(), whole = shell.geometry, other = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(whole.attributes)) other.setAttribute(name, attribute);
  other.setIndex(whole.index);
  const setDamage = model.setDamage; model.setDamage = mask => { setDamage(mask); (shell as THREE.Mesh).geometry = mask ? other : whole; };
  const view = createCarDamage(model), body = crushed({ 0: 0.3, 1: 0.35, 2: 0.3 });
  view.update(body, 0, 0, 0, false);
  const dented = shell.geometry; assert.notEqual(dented, whole);
  view.update(body, 1, 0, 1 / 60, false);
  assert.notEqual(shell.geometry, other, 'the new view is dented too');
  assert.equal(shell.geometry.getAttribute('position'), dented.getAttribute('position'), 'with the same dents');
  assert.ok(shell.geometry.boundingBox && shell.geometry.boundingSphere);
  view.update(body, 0, 0, 2 / 60, false); assert.equal(shell.geometry, dented);
});

test('a dented surface keeps its triangles, unit normals and shared attributes', () => {
  const source = new THREE.BoxGeometry(1.6, 0.9, 4, 12, 8, 30).translate(0, 0.65, 0); source.clearGroups();
  const dented = dentGeometry(source, crushed({ 0: 0.3, 1: 0.35, 2: 0.3 }).crush, SHELL)!;
  assert.equal(dented.index, source.index); assert.equal(dented.getAttribute('uv'), source.getAttribute('uv'));
  assert.notEqual(dented.getAttribute('position'), source.getAttribute('position'));
  const normal = dented.getAttribute('normal');
  for (let i = 0; i < normal.count; i++) assert.ok(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) < 1e-4);
  // The box's top edge is at roof height, where the structure hardly moves; its bumper goes back.
  const at = (geometry: THREE.BufferGeometry) => { const p = geometry.getAttribute('position'); let most = -Infinity; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.7) most = Math.max(most, p.getZ(i)); return most; };
  assert.ok(at(dented) < at(source) - 0.2, `${at(dented)}`);
  assert.equal(dentGeometry(source, newBody().crush, SHELL), null);
});

test('damage is drawn on the car, hangs its loose panels, and is undone by a replay seek', () => {
  const car = boxCar(), view = createCarDamage(car.model), whole = car.shell.geometry;
  view.update(newBody(), 0, 20, 0, false);
  assert.equal(car.shell.geometry, whole); assert.equal(car.group.userData.detached, 0);
  const hurt = crushed({ 0: 0.3, 1: 0.3, 2: 0.3 }); hurt.loose = 2 ** HOOD; hurt.bent = [0.8, 0, 0, 0];
  for (let i = 1; i < 90; i++) view.update(hurt, 0, 30, i / 60, false);
  assert.notEqual(car.shell.geometry, whole); assert.ok(car.group.userData.detached, 'the shared draws leave this car alone');
  const mount = car.body.getObjectByName('Loose hood')!;
  assert.ok(mount && !car.bonnet.visible && mount.rotation.x < -0.2, 'the bonnet stands up in the wind');
  assert.ok(car.group.getObjectByName('WheelFrontL')!.rotation.z > 0.1);
  // It tears off from where it hung.
  const gone = { ...hurt, loose: 0 };
  view.update(gone, 2 ** HOOD, 30, 1.5, false);
  assert.ok(!car.body.getObjectByName('Loose hood'));
  const piece = view.take(HOOD)!;
  assert.ok(piece.object.quaternion.angleTo(new THREE.Quaternion()) > 0.2); piece.object.userData.release();
  view.update(newBody(), 0, 20, 0, false);
  assert.equal(car.shell.geometry, whole); assert.equal(car.detached(), 0); assert.equal(car.group.userData.detached, 0); assert.ok(car.bonnet.visible);
  assert.equal(car.group.getObjectByName('WheelFrontL')!.rotation.z, 0);
  view.dispose();
});

test('two crushed cars share one frame\'s time, and the dents come out as if worked out at once', t => {
  // A clock that moves a quarter of a millisecond each time it is read, which is once per slice of work.
  let clock = 0; t.mock.method(performance, 'now', () => clock += 0.25);
  const cars = [boxCar(), boxCar()], body = crushed({ 0: 0.3, 1: 0.35, 2: 0.3 }); body.loose = 2 ** HOOD;
  for (const car of cars) car.shell.geometry = new THREE.BoxGeometry(1.6, 0.9, 4, 40, 30, 60).translate(0, 0.65, 0) as typeof car.shell.geometry;
  const views = cars.map(car => createCarDamage(car.model)), whole = cars.map(car => car.shell.geometry);
  views.forEach(view => view.update(newBody(), 0, 20, 0, false));
  const position = whole[0]!.getAttribute('position').count; assert.ok(position > 8000);
  // A decal on the paint, a large piece of trim and a cabin that nobody sees through the dents.
  const extra = cars.map(car => ['decal', 'Trim', 'Interior'].map(name => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 3.9, ...(name === 'decal' ? [4, 4, 8] : [30, 30, 40])).translate(0, 0.65, 0), new THREE.MeshBasicMaterial()); mesh.name = name;
    car.body.add(mesh); return { mesh, whole: mesh.geometry };
  }));
  const when = cars.map(() => ({ paint: -1, decal: -1, Trim: -1, Interior: -1 })), finished = () => when.every(at => Object.values(at).every(i => i >= 0));
  let frames = 0, most = 0;
  for (; frames < 400 && !finished(); frames++) {
    const before = clock; views.forEach(view => view.update(body, 0, 20, (frames + 1) / 60, false)); most = Math.max(most, clock - before);
    when.forEach((at, i) => {
      if (at.paint < 0 && cars[i]!.shell.geometry !== whole[i]) at.paint = frames;
      for (const { mesh, whole: first } of extra[i]!) if (at[mesh.name as 'decal'] < 0 && mesh.geometry !== first) at[mesh.name as 'decal'] = frames;
    });
  }
  const told = JSON.stringify(when);
  assert.ok(finished() && most < 6, `at most ${most} ms in one frame, ${told}`);
  const [one, two] = when as [typeof when[0], typeof when[0]];
  assert.ok(Math.min(one.paint, two.paint) > 0, `spread over frames, ${told}`);
  // The first car has the frame of the contact to itself, before the second is known to need any.
  assert.ok(Math.abs(one.paint - two.paint) <= 2, `neither car waits for the other, ${told}`);
  for (const at of when) assert.ok(at.decal - at.paint <= 2 && at.decal < at.Trim && at.Trim < at.Interior, `what shows most comes first, ${told}`);
  assert.ok(Math.max(one.paint, two.paint) < Math.min(one.Trim, two.Trim), told);
  for (let i = 0; i < 40; i++) views.forEach(view => view.update(body, 0, 20, (frames + 1 + i) / 60, false));
  // The view measures the outline from the vertices, which are stored in 32 bits.
  const shell = { front: 2, rear: -2, side: Math.fround(0.8) };
  cars.forEach((car, i) => {
    const once = dentGeometry(whole[i]!, body.crush, shell)!;
    for (const name of ['position', 'normal']) assert.deepEqual(car.shell.geometry.getAttribute(name).array, once.getAttribute(name).array, name);
  });
  // The hanging bonnet is dented too, and is thrown in the very shape it hung in.
  const hung = (cars[0]!.body.getObjectByName('Loose hood')!.children[0]!.children[0] as THREE.Mesh).geometry;
  assert.notEqual(hung.getAttribute('position').getZ(0), new THREE.BoxGeometry(1.2, 0.04, 1, 8, 1, 8).getAttribute('position').getZ(0));
  views[0]!.update({ ...body, loose: 0 }, 2 ** HOOD, 20, 9, false);
  views.forEach(view => view.dispose());
  const later = createCarDamage(cars[1]!.model); cars[1]!.shell.geometry = whole[1]!;
  later.update(newBody(), 0, 20, 0, false); for (let i = 1; i < 120; i++) later.update(body, 0, 20, i / 60, false);
  const kept = (cars[1]!.body.getObjectByName('Loose hood')!.children[0]!.children[0] as THREE.Mesh).geometry;
  later.update({ ...body, loose: 0 }, 2 ** HOOD, 20, 2, false);
  const piece = later.take(HOOD)!; assert.equal((piece.object.children[0] as THREE.Mesh).geometry, kept);
  let freed = false; kept.addEventListener('dispose', () => { freed = true; }); piece.object.userData.release(); assert.ok(freed);
  later.dispose();
});

test('denting takes less of a frame that is nearly full, all it may of a quick one, and still ends', t => {
  let clock = 0; t.mock.method(performance, 'now', () => clock += 0.05);
  const run = (plain: number) => {
    const car = boxCar(), body = crushed({ 0: 0.3, 1: 0.35, 2: 0.3 });
    car.shell.geometry = new THREE.BoxGeometry(1.6, 0.9, 4, 60, 60, 90).translate(0, 0.65, 0) as typeof car.shell.geometry;
    const whole = car.shell.geometry, view = createCarDamage(car.model);
    view.update(newBody(), 0, 20, 0, false);
    for (let i = 0; i < 60; i++) dentRoom(plain);
    let most = 0, frames = 0;
    for (; frames < 400 && car.shell.geometry === whole; frames++) {
      const before = clock; view.update(body, 0, 20, (frames + 1) / 60, false); const took = clock - before;
      most = Math.max(most, took); dentRoom(plain + took);
    }
    assert.notEqual(car.shell.geometry, whole, `never dented at ${plain} ms`); view.dispose();
    return { most, frames };
  };
  const quick = run(6), full = run(12), over = run(20);
  dentRoom(0); for (let i = 0; i < 60; i++) dentRoom(6);
  assert.ok(quick.most > 3 && quick.most < 4.6, `quick: ${quick.most}`);
  assert.ok(full.most < 2.6 && over.most < 2.6, `full: ${full.most}, over: ${over.most}`);
  assert.ok(full.frames > quick.frames && over.frames < 400, `${quick.frames}, ${full.frames}, ${over.frames} frames`);
});

test('a panel torn off by the first hit is dented in the air', () => {
  const car = boxCar(), view = createCarDamage(car.model), body = crushed({ 0: 0.3, 1: 0.35, 2: 0.3 });
  view.update(newBody(), 0, 20, 0, false); view.update(body, 2 ** HOOD, 20, 1 / 60, false);
  const mesh = view.take(HOOD)!.object.children[0] as THREE.Mesh, straight = mesh.geometry;
  for (let i = 2; i < 60; i++) view.update(body, 2 ** HOOD, 20, i / 60, false);
  assert.notEqual(mesh.geometry, straight); view.dispose();
});

test('a hit rocks the body on its springs and it settles', () => {
  const car = boxCar(), view = createCarDamage(car.model), body = newBody();
  view.update(body, 0, 20, 0, false); view.jolt(0, -10);
  let most = 0;
  for (let i = 1; i < 240; i++) { view.update(body, 0, 10, i / 60, false); most = Math.max(most, car.body.rotation.x); }
  assert.ok(most > 0.02 && most < 0.12, `the nose dives ${most.toFixed(3)} rad`);
  assert.equal(car.body.rotation.x, 0); assert.equal(car.body.position.y, 0.05);
});

test('thrown panels tumble as rigid boxes, come to rest flat on the road, stay on the course and can be knocked along', () => {
  const scene = new THREE.Scene(), crash = createCrashEffects(scene), camera = new THREE.Vector3();
  const panel = new THREE.Group(); panel.add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 1), new THREE.MeshBasicMaterial()));
  let released = false; panel.userData.release = () => { released = true; };
  panel.position.set(0, 1, 0); panel.rotation.set(0.5, 0.2, 0.9);
  crash.debris(panel, new THREE.Vector3(0, 3, 22), new THREE.Vector3(4, 1, -3), 0, 0.8, 0, position => { position.x = Math.max(-2, Math.min(2, position.x)); return 0; });
  let time = 0;
  const run = (seconds: number, cars: Parameters<typeof crash.update>[0] = []) => { for (const end = time + seconds; time < end;) { time += 1 / 60; crash.update(cars, time, false, camera); assert.ok(panel.position.y > -0.1); } };
  run(8);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(panel.quaternion), rest = panel.position.clone();
  assert.ok(Math.abs(up.y) > 0.99, `it lies flat (${up.y.toFixed(3)})`);
  assert.ok(panel.position.y > 0 && panel.position.y < 0.06, `on the road (${panel.position.y.toFixed(3)} m)`);
  assert.ok(rest.z > 8 && rest.z < 60 && Math.abs(rest.x) <= 2.01, `it slid ${rest.z.toFixed(1)} m`);
  run(1); assert.deepEqual(panel.position.toArray(), rest.toArray());
  const car = new THREE.Object3D(); car.position.copy(rest).setY(0); car.updateMatrixWorld();
  run(0.5, [{ visible: true, object: car, velocity: new THREE.Vector3(0, 0, 25), damage: 0, wreck: false }]);
  assert.ok(panel.position.z > rest.z + 3, 'a passing car knocks it down the road');
  crash.reset(); assert.ok(released); assert.equal(panel.parent, null); crash.dispose();
});

test('a broken headlamp goes out and a loose one droops, without changing the number of lights', () => {
  const lights = [new THREE.SpotLight(), new THREE.SpotLight()], place = () => placeHeadlights(lights, new THREE.Vector3(), 0, 0, 0xffedc3);
  place(); const level = lights[1]!.target.position.y, bright = lights[0]!.color.r;
  dimBrokenHeadlights(lights, 8, 4);
  assert.equal(lights[0]!.color.r, 0, 'bit 3 is the right lamp'); assert.ok(lights[1]!.color.r < bright && lights[1]!.color.r > 0 && lights[1]!.target.position.y < level);
  assert.ok(lights.every(light => light.visible)); place(); assert.equal(lights[0]!.color.r, bright);
});
