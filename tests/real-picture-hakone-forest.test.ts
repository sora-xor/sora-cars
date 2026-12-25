import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { localArcadeCourse } from '../src/game/drive/setup';
import { courseDrawing } from '../src/game/drive/course';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { buildDeyama } from '../src/game/three/period-city/deyama';
import { CityMeshBuilder, type CityMaterialKey } from '../src/game/three/period-city/geometry';
import { hakoneForest } from '../src/game/three/period-city/hakone-forest';
import { hydrangea } from '../src/game/three/period-city/hakone-verge';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';

test('Hakone mopheads use the baked flowers and folded foliage without leaking UVs into other prints', () => {
  const b = new CityMeshBuilder(0, 0), prior = b.print;
  hydrangea(b, [0, 0, 0], 1, 0, 1986);
  assert.equal(b.print, prior);
  assert.equal(b.flora.length, FLORA_STRIDE);
  assert.ok(b.triangles <= 96);
  const meshes = b.finish();
  assert.equal(meshes.has('lamp'), false);
  const stems = meshes.get('metal')!;
  assert.equal(stems.getAttribute('position').count, 30);
  const geometry = meshes.get('ajisai')!, uv = geometry.getAttribute('uv');
  const rows = new Set<number>();
  for (let i = 0; i < uv.count; i += 4) {
    const u = uv.getX(i), v = uv.getY(i);
    assert.ok(u >= 0 && u < 1 && v >= 0 && v < 1);
    assert.equal(uv.getY(i + 2), v + .25);
    assert.equal(uv.getX(i + 2), u + (v >= .5 ? .25 : .5));
    rows.add(v);
  }
  assert.deepEqual([...rows].sort(), [0, .25, .5, .75]);
  stems.dispose();
  geometry.dispose();
});

function courseLayout() {
  const drive = localArcadeCourse(0), poses = courseDrawing(drive);
  const field = createArcadeGroundField(poses, () => ({ edge: Infinity, flat: false }));
  return createPeriodCityLayout({ length: drive.finish, circuit: false, poses },
    { ...illustratedApproach(arcadePeriodScenery(0), 0), groundHeightAt: field.heightAt, real: true });
}

test('the Tozan coaches stay on the Deyama deck and the driver can stop without stopping the train', () => {
  const layout = courseLayout(), { street, course, chunkLength } = layout;
  const p = street.arches!.find(a => a.kind === 'rail-girder')!.p;
  const at = poseAt(course, p), key = Math.floor(p / chunkLength);
  const b = new CityMeshBuilder(197, 118), group = new Group(), material = new MeshBasicMaterial();
  const materials = { metal: material, lamp: material } as Record<CityMaterialKey, MeshBasicMaterial>;
  assert.equal(buildDeyama(b, layout, key - 1, group, materials), undefined);
  assert.equal(buildDeyama(b, { ...layout, street: { ...street, riverside: 'nikko' } }, key, group, materials), undefined);
  assert.equal(b.triangles, 0);
  const move = buildDeyama(b, layout, key, group, materials)!;
  assert.equal(group.children.length, 1);
  const train = group.children[0];
  const along = (time: number) => {
    move(time, p - 55);
    train.updateMatrixWorld();
    const local = (v: Vector3) => v.add(new Vector3(b.originX - at.x, -at.y, b.originZ - at.z))
      .applyAxisAngle(new Vector3(0, 1, 0), -at.heading);
    for (const car of train.children) {
      const vertices = (car as Mesh).geometry.getAttribute('position');
      for (let i = 0; i < vertices.count; i++) {
        const v = local(new Vector3().fromBufferAttribute(vertices, i).applyMatrix4(car.matrixWorld));
        assert.ok(Math.abs(v.z) < 1.45 && v.y > 8.27 && v.y < 13.25);
        assert.ok(v.x >= -at.width - 65.2 && v.x <= at.width + 21.2);
      }
    }
    return local(train.position.clone()).x;
  };
  const still = along(0);
  assert.ok(Math.abs(still) < at.width + 4.2);
  assert.ok(along(30) < along(32));
  assert.equal(along(98), along(99));
  assert.equal(along(0), still);
  for (const g of b.finish().values()) g.dispose();
  for (const car of train.children) (car as Mesh).geometry.dispose();
  material.dispose();
});

test('Hakone oak roots follow the real climb and the retaining walls clear every bend', () => {
  const layout = courseLayout(), { course, chunkLength } = layout;
  let trees = 0, walls = 0;
  for (let p = 0; p < course.length; p += chunkLength) {
    const builder = new CityMeshBuilder(24, -54);
    hakoneForest(builder, layout, p, p + chunkLength);
    const { flora, originX, originZ } = builder;
    for (let i = 0; i < flora.length; i += FLORA_STRIDE) {
      const x = flora[i + 1] + originX, z = flora[i + 3] + originZ;
      assert.ok(roadPlantingClear(course, x, z, .85));
      if (flora[i] === FLORA_KIND.maple) {
        const h = layout.groundHeightAt(x, z);
        assert.ok(h !== null && Math.abs(h - flora[i + 2]) < 1e-6);
        trees++;
      }
    }
    for (const [key, g] of builder.finish()) {
      if (key === 'stone' || key === 'granite' || key === 'metal') {
        const v = g.getAttribute('position');
        for (let i = 0; i < v.count; i++)
          assert.ok(roadPlantingClear(course, v.getX(i) + originX, v.getZ(i) + originZ, .5));
        if (key === 'granite') walls++;
      }
      g.dispose();
    }
  }
  assert.ok(trees > 200 && walls > 30);
});

test('the individual courses of masonry resume at the same station on the bend, and nothing in the forest lights itself', () => {
  const layout = courseLayout();
  const build = (from: number, to: number) => {
    const b = new CityMeshBuilder(14, -23);
    hakoneForest(b, layout, from, to);
    return b.finish();
  };
  const all = build(2110, 2150), a = build(2110, 2128), b = build(2128, 2150);
  for (const meshes of [a, b, all]) assert.equal(meshes.has('lamp'), false, 'no painted glint or walk in the self-lit material');
  for (const key of ['granite'] as const) {
    const coords = (meshes: ReturnType<typeof build>) => {
      const pos = meshes.get(key)!.getAttribute('position');
      const vertices = [];
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        assert.ok(Number.isFinite(x + y + z));
        assert.ok(roadPlantingClear(layout.course, x + 14, z - 23, 0));
        vertices.push(x + ',' + y + ',' + z);
      }
      return vertices;
    };
    assert.deepEqual(coords(all).sort(), [...coords(a), ...coords(b)].sort());
  }
  for (const meshes of [a, b, all]) for (const g of meshes.values()) g.dispose();
});

test('Hakone forest keeps the bridges, rock shed and town open, and plants the same trees after a chunk split', () => {
  const layout = courseLayout();
  const draw = (from: number, to: number, plan = layout) => {
    const b = new CityMeshBuilder(0, 0);
    hakoneForest(b, plan, from, to);
    return b;
  };
  for (const [from, to] of [[0, 510], [645, 745], [955, 1340], [1955, 1965], [4280, 4610]]) {
    const b = draw(from, to);
    assert.equal(b.triangles + b.flora.length, 0);
  }
  const all = draw(1900, 2450), a = draw(1900, 2093), b = draw(2093, 2450);
  assert.equal(all.triangles, a.triangles + b.triangles);
  const plants = (builder: CityMeshBuilder) => {
    const sites: string[] = [];
    for (let i = 0; i < builder.flora.length; i += FLORA_STRIDE)
      sites.push(builder.flora.slice(i, i + FLORA_STRIDE).join(','));
    return sites;
  };
  assert.deepEqual(plants(all).sort(), [...plants(a), ...plants(b)].sort());
  assert.equal(draw(1900, 2450, { ...layout, street: { ...layout.street, riverside: 'nikko' } }).triangles, 0);
});
