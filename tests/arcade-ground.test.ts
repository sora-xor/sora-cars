import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial } from 'three';
import { createArcadeGround, createArcadeGroundField, type ArcadeGroundPose } from '../src/game/three/arcade-ground';

const pose = (x: number, z: number, y: number, p: number, width = 30): ArcadeGroundPose =>
  ({ x, z, y, p, width, heading: 0 });
const flat = () => ({ edge: Infinity, flat: true });

test('equidistant ground stations prefer the inner ring, then ascending cell order', () => {
  const inner = createArcadeGroundField([pose(10, 0, 1, 0), pose(40, 0, 5, 5)], flat);
  assert.equal(inner.heightAt(25, 0), 5 - .08);
  const outer = createArcadeGroundField([pose(37.5, 12.5, 3, 0), pose(-12.5, 12.5, 9, 5)], flat);
  assert.equal(outer.heightAt(12.5, 12.5), 9 - .08);
});

test('a cell corner keeps every station in the blend and includes the boundary of the field', () => {
  const poses = [pose(-41, 12.5, 1, 0, 4), pose(89, 24, 4, 5, 4), pose(134, 24, 30, 10, 4)];
  const field = createArcadeGroundField(poses, flat);
  // The middle station is closest at this corner. The final station is exactly 45 m farther.
  let sum = 0, weight = 0;
  for (const s of poses) {
    const distance = Math.hypot(24 - s.x, 24 - s.z);
    const w = 1 / (distance * distance + 16) ** 1.5;
    sum += w * (s.y - .08); weight += w;
  }
  assert.equal(field.heightAt(24, 24), sum / weight);
  assert.equal(typeof field.heightAt(284, 24), 'number');
  assert.equal(field.heightAt(284.001, 24), null);
  assert.equal(field.heightAt(24, 6424), null);
  assert.equal(field.heightAt(24, 24), sum / weight);
});

test('clearance includes the search radius and excludes the exact road edge and own leg', () => {
  const field = createArcadeGroundField([pose(0, 0, 1, 0, 25)], flat);
  assert.equal(field.clearOfOtherLegs(20, 0, 31, 0), false);
  assert.equal(field.clearOfOtherLegs(20.001, 0, 31, 0), true);
  assert.equal(field.clearOfOtherLegs(20, 0, 30, 0), true);
  const narrow = createArcadeGroundField([pose(0, 0, 1, 0, 17)], flat);
  assert.equal(narrow.clearOfOtherLegs(20, 0, 31, 3), true);
  assert.equal(narrow.clearOfOtherLegs(19.99, 0, 31, 3), false);
});

test('a station can own a small interior region without winning at the cell centre or corners', () => {
  const sites = [[0, 0], [25, 0], [0, 25], [25, 25], [12.5, 12.5], [7, 13]] as const;
  for (const offset of [0, -400000]) {
    const field = createArcadeGroundField(sites.map(([x, z], i) => pose(x + offset, z + offset, i, i * 5)), flat);
    for (const [i, [x, z]] of sites.entries()) assert.equal(field.heightAt(x + offset, z + offset), i - .08);
    assert.equal(field.heightAt(offset + 7.1, offset + 13.2), 5 - .08);
  }
});

test('welded terrain vertices keep their coordinates when a field shares sample objects', () => {
  const material = new MeshBasicMaterial(), materials = { strip: material, bank: material };
  const poses = [pose(.00002, -20, 0, 0, 3), pose(0, 20, 0, 40, 3)];
  const land = { height: 1, strip: true }, water = { height: null, strip: true };
  const sample = (x: number) => x < 5.125 ? land : water;
  const field = { sample, heightAt: (x: number) => sample(x).height, clearOfOtherLegs: () => true };
  const shared = createArcadeGround(poses, field, materials);
  const copied = createArcadeGround(poses, { ...field, sample: x => ({ ...sample(x) }) }, materials);
  try {
    assert.ok(shared.children.length > 0);
    assert.equal(shared.children.length, copied.children.length);
    for (let i = 0; i < shared.children.length; i++) {
      const a = (shared.children[i] as Mesh).geometry, b = (copied.children[i] as Mesh).geometry;
      assert.ok(a.getAttribute('position').count >= 3);
      assert.deepEqual(a.getAttribute('position').array, b.getAttribute('position').array);
      assert.deepEqual(a.getIndex()!.array, b.getIndex()!.array);
    }
  } finally {
    for (const chunk of [...shared.children, ...copied.children]) (chunk as Mesh).geometry.dispose();
    material.dispose();
  }
});

test('overlapping, repeated and separated terrain discs cover each grid tile exactly once', () => {
  // A zero-width centreline keeps the pavement subtraction out of this footprint check.
  const centres = [[-8, -6], [-8, -6], [-5, 12], [-42, -45], [-3, -12], [-8, -6]] as const;
  const poses = centres.flatMap(([x, z], i) => Array.from({ length: 4 }, (_, j) => pose(x * 8, z * 8, 0, i * 4 + j, 0)));
  const field = { sample: () => ({ height: 0, strip: true }), heightAt: () => 0, clearOfOtherLegs: () => true };
  const material = new MeshBasicMaterial(), ground = createArcadeGround(poses, field, { strip: material, bank: material });
  const expected = new Set<string>(), count = new Map<string, number>();
  const radius = Math.ceil((150 + 8) / 8);
  for (const [cx, cz] of centres) for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) {
    if (dx * dx + dz * dz <= radius * radius) expected.add(`${cx + dx},${cz + dz}`);
  }
  try {
    for (const mesh of ground.children) {
      const geometry = (mesh as Mesh).geometry, index = geometry.getIndex()!, position = geometry.getAttribute('position');
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
        const x = Math.min(position.getX(a), position.getX(b), position.getX(c)) / 8;
        const z = Math.min(position.getZ(a), position.getZ(b), position.getZ(c)) / 8;
        const key = `${x},${z}`;
        count.set(key, (count.get(key) ?? 0) + 1);
      }
    }
    assert.deepEqual(new Set(count.keys()), expected);
    for (const triangles of count.values()) assert.equal(triangles, 2);
  } finally {
    for (const mesh of ground.children) (mesh as Mesh).geometry.dispose();
    material.dispose();
  }
});

test('flat ground carries no canopy in either material, so the banks’ crowns thin out to it instead of ending at a triangle edge', () => {
  // A straight road north, a quay's flat ground on one side from 100 m to 200 m, wooded banks everywhere else.
  const poses = Array.from({ length: 76 }, (_, i) => pose(0, i * 4, 0, i * 4, 4));
  const field = createArcadeGroundField(poses, (p, side) => ({ edge: Infinity, flat: side > 0 && p >= 100 && p <= 200 }));
  const strip = new MeshBasicMaterial(), bank = new MeshBasicMaterial();
  const ground = createArcadeGround(poses, field, { strip, bank });
  try {
    let flatCornersOfBanks = 0, crowned = 0;
    const shares = new Map<string, number>();
    for (const mesh of ground.children as Mesh[]) {
      const position = mesh.geometry.getAttribute('position'), canopy = mesh.geometry.getAttribute('terrainCanopy');
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), z = position.getZ(i), share = canopy.getX(i), sample = field.sample(x, z);
        if (mesh.material === strip) { assert.equal(share, 0, 'no canopy on the strip’s material'); continue; }
        if (sample.strip) {
          if (sample.beyond! > 34) flatCornersOfBanks++;
          assert.equal(share, 0, `a bank triangle's corner on flat ground at (${x}, ${z}), ${sample.beyond!.toFixed(1)} m out`);
        } else if (share === 1) crowned++;
        // One share per place across the banks' chunks.
        const key = `${x.toFixed(2)},${z.toFixed(2)}`, seen = shares.get(key);
        if (seen === undefined) shares.set(key, share); else assert.equal(share, seen);
      }
    }
    assert.ok(flatCornersOfBanks > 0, 'some bank triangles reach a corner well out on the flat ground');
    assert.ok(crowned > 100, 'the wooded banks still stand under full crowns');
  } finally {
    for (const chunk of ground.children) (chunk as Mesh).geometry.dispose();
    strip.dispose(); bank.dispose();
  }
});
