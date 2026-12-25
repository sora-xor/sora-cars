import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { resolvedBuild, stockBuild } from '../src/game/car-builds';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { kitPieces } from '../src/game/three/period-cars/kit';
import { createPeriodCar } from '../src/game/three/period-cars/model';
import { bodyTemplate, PART, type BodyTemplate } from '../src/game/three/period-cars/shell';

const specs = Object.values(BODY_SPECS);

test('Real pressings reuse the panel and material batches, preserving breakaway pieces', () => {
  const keys = (t: BodyTemplate) => t.pieces.map(p => [p.material, p.part].join('|')).sort();
  const triangles = (t: BodyTemplate) => t.pieces.reduce((sum, p) => sum + p.geometry.index!.count / 3, 0);
  for (const { id } of specs) {
    const source = bodyTemplate(id), shell = bodyTemplate(id, true);
    assert.notEqual(source, shell);
    assert.equal(bodyTemplate(id, true), shell);
    assert.equal(bodyTemplate(id), source);
    assert.deepEqual(keys(shell), keys(source), id);
    assert.ok(triangles(shell) <= triangles(source) * 1.15, id);
    for (const piece of shell.pieces) {
      const { position, normal } = piece.geometry.attributes;
      assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite), id);
    }
    for (const part of [PART.trunk, PART.frontBumper, PART.rearBumper]) {
      assert.ok(shell.breakage[part]!.pieces.length && shell.breakage[part]!.size > .45, id);
    }
  }
});

test('bumper wraps clear the body, and the plates and optical covers are visible from behind', () => {
  const material = new THREE.MeshBasicMaterial();
  for (const spec of specs) {
    const { pieces, frame } = bodyTemplate(spec.id, true);
    const meshes = pieces.map(p => new THREE.Mesh(p.geometry, material));
    const hit = (x: number, y: number, sign: number) => {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, y, sign * 3), new THREE.Vector3(0, 0, -sign));
      const intersection = ray.intersectObjects(meshes, false)[0]!;
      assert.ok(intersection, `${spec.id} at ${x},${y}`);
      return pieces[meshes.indexOf(intersection.object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>)]!;
    };
    for (const sign of [1, -1]) {
      const [low, high] = sign > 0 ? spec.bumpers.front : spec.bumpers.rear;
      const rail = low + (high - low) * .62;
      const half = frame.half(sign > 0 ? spec.nose : spec.tail);
      for (const side of [-1, 1]) for (const inset of [.15, .09, .05, .02, .005]) {
        assert.equal(hit(side * (half - inset), rail, sign).part,
          sign > 0 ? PART.frontBumper : PART.rearBumper, `${spec.id} rail at ${side * (half - inset)}`);
      }
    }
    const backing = pieces.find(p => p.part === PART.rearPlate && p.material === 'plate')!;
    const plate = backing.geometry.boundingBox!.getCenter(new THREE.Vector3());
    for (const x of [-.16, 0, .16]) for (const dy of [-.077, 0, .077])
      assert.equal(hit(x, plate.y + dy, -1).part, PART.rearPlate, spec.id);
    const { kind, y } = spec.tailLamps;
    const lensX = kind === 'round' ? frame.half(spec.tail) - .144 : kind === 'blocks' ? .58 : .46;
    for (const side of [-1, 1]) {
      const glass = hit(side * lensX, .5 * (y[0] + y[1]), -1);
      assert.equal(glass.material, 'tail', spec.id);
      assert.ok(glass.geometry.boundingBox!.min.z <= spec.tail - .02, spec.id);
    }
  }
  material.dispose();
});

test('door and wing mirror boots meet the actual paint and stay with their breakaway trim', () => {
  const prior = getPicture(), material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  setPicture('real');
  try {
    for (const { id } of specs) {
      const { frame, pieces } = bodyTemplate(id, true);
      const paint = pieces.filter(p => p.material === 'paint').map(p => new THREE.Mesh(p.geometry, material));
      for (const mirrors of ['stock', 'fender'] as const) {
        const build = { ...stockBuild(0, id), mirrors }, door = resolvedBuild(build).mirrors === 'door';
        const kit = kitPieces(id, frame, build);
        const z = door ? frame.cowl - .12 : frame.wheels.front + .22;
        const x = door ? frame.cabin(z)!.baseHalf + .02 : frame.half(z) - .17;
        for (const side of [-1, 1]) {
          const part = side > 0 ? PART.mirrorLeft : PART.mirrorRight;
          const trim = kit.filter(p => p.part === part && p.material === 'trim');
          assert.equal(trim.length, 1);
          const mount = new THREE.Mesh(trim[0]!.geometry, material);
          const ray = new THREE.Raycaster(new THREE.Vector3(side * x, 2, z), new THREE.Vector3(0, -1, 0));
          const skin = ray.intersectObjects(paint, false)[0]!.point.y;
          const hits = ray.intersectObject(mount, false);
          assert.ok(hits.length >= 2 && hits[0]!.point.y > skin && hits.at(-1)!.point.y < skin, id + ' ' + mirrors);
        }
      }
    }
  } finally { setPicture(prior); material.dispose(); }
});

test('switching picture selects the matching roof and decal projection', () => {
  const prior = getPicture();
  const emblem = new THREE.Texture();
  const inspect = (mode: Picture) => {
    setPicture(mode);
    const model = createPeriodCar('hokuto', stockBuild(0, 'hokuto'), { emblem }, { dissolve() {}, night: () => () => {} });
    const roof = model.group.getObjectByName('hokuto paint') as THREE.Mesh;
    const decal = model.group.getObjectByName('SORA emblem decal') as THREE.Mesh;
    const result = { shell: roof.geometry, emblem: decal.geometry };
    model.dispose!();
    return result;
  };
  try {
    const flat = inspect('clean'), real = inspect('real'), pixel = inspect('pixel');
    assert.notEqual(flat.shell, real.shell);
    assert.notEqual(flat.emblem, real.emblem);
    assert.equal(flat.shell, pixel.shell);
    assert.equal(flat.emblem, pixel.emblem);
  } finally { setPicture(prior); emblem.dispose(); }
});
