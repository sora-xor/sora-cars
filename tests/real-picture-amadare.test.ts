import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { ShoppingStreet } from '../src/game/three/period-city/mise';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { isAmadare, amadareFittings, type AmadareFitting } from '../src/game/three/period-city/amadare';
import { Wayside } from '../src/game/three/period-city/wayside';

async function part(name: AmadareFitting) {
  const bytes = await readFile(new URL('../public/assets/models/amadare/' + name + '.glb', import.meta.url));
  assert.ok(bytes.length < 49000);
  return decodeModel(new Uint8Array(bytes).buffer);
}

function plan(track: 0 | 2) {
  const d = localArcadeCourse(track);
  const options = illustratedApproach(arcadePeriodScenery(track, d.roadRevision, d.periodWidths), track);
  return createPeriodCityLayout({ length: d.finish, circuit: false, poses: courseDrawing(d) },
    { ...options, real: true, groundHeightAt: () => 0 });
}

test('six screened lantern panels, open reeds and cast rain fittings', async t => {
  let triangles = 0;
  const mat = new THREE.MeshBasicMaterial();
  t.after(() => mat.dispose());
  for (const name of amadareFittings) {
    const geo = await part(name), mesh = new THREE.Mesh(geo, mat);
    t.after(() => geo.dispose());
    const p = geo.getAttribute('position'), index = geo.index!, finish = geo.getAttribute('_finish');
    triangles += index.count / 3;
    const tri = new THREE.Triangle();
    for (let i = 0; i < index.count; i += 3) {
      tri.a.fromBufferAttribute(p, index.getX(i));
      tri.b.fromBufferAttribute(p, index.getX(i + 1));
      tri.c.fromBufferAttribute(p, index.getX(i + 2));
      assert.ok(tri.getArea() > 0, name + ' triangle ' + i / 3);
    }
    const hit = (x: number, y: number) =>
      new THREE.Raycaster(new THREE.Vector3(x,y,-1), new THREE.Vector3(0,0,1)).intersectObject(mesh)[0];
    if (name === 'hanaakari') {
      for (let i = 0; i < 6; i++) {
        const a = Math.PI * (i + .5) / 3;
        const d = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
        const origin = d.clone().setY(-.4);
        const glow = new THREE.Raycaster(origin, d.negate()).intersectObject(mesh)[0]!;
        assert.ok(finish.getZ(glow.face!.a) > 1);
        assert.ok(glow.distance > .8 && glow.distance < .86);
      }
      assert.ok(hit(.033, -.508)!.point.z < -.165); // The plum emblem stands off the paper.
    } else if (name === 'misu') {
      let opaque = 0, slats = 0;
      for (let j = 0; j < 400; j++) {
        const visible = +!!hit(.166, -.044 - .00168 * j);
        if (visible && !opaque) slats++;
        opaque = visible;
      }
      assert.ok(slats >= 21);
      assert.ok(hit(.19,-.828)!.point.z < -.14); // Rolled foot ahead of the reed.
    } else if (name === 'shusui') {
      assert.ok(hit(.099,-.14)!.point.z < -.22);
      assert.ok(hit(0,-.95)!.point.z < -.15);
      assert.ok(hit(0,-2.104)!.point.z > 0);
    } else {
      assert.ok(hit(0,-.052)!.point.z < -.155); // Bolt head.
      assert.ok(hit(.25,-.052)!.point.z > -.148);
    }
  }
  assert.ok(triangles < 4900);
});

for (const [track, region, p, inn] of [
  [2,'nikko',85.4,false], [0,'hakone',72,false], [2,'nikko',66.6,true], [0,'hakone',51.9,true],
] as const) {
  test('rain fittings clear the ' + region + (inn ? ' gallery' : ' side rooms') + ' and original lanterns', async t => {
    const saved = getPicture();
    t.after(() => setPicture(saved));
    setPicture('real');
    const layout = plan(track);
    const site = layout.lots.find(l => l.row === 1 && Math.abs(l.p - p) < .15);
    assert.ok(site);
    const lot = { ...site, x: 0, z: 0, yaw: 0, base: 0, rise: 0 };
    const block = { ...layout, lots: [lot], landmarks: [] };
    const night = { value: track === 2 ? 0 : 1 };
    const shops = new ShoppingStreet(block, night, async () => new THREE.BufferGeometry());
    const way = new Wayside(block, region, night,
      async name => isAmadare(name) ? part(name) : new THREE.BufferGeometry());
    t.after(() => { shops.dispose(); way.dispose(); });
    await Promise.all([shops.ready, way.ready]);
    function build() {
      const b = new CityMeshBuilder(0, 0), chunk = way.chunk(b)!, group = new THREE.Group();
      shops.chunk(b);
      buildLot(b, lot, []);
      chunk.finish(group, 0, 80);
      for (const g of b.finish().values()) g.dispose();
      t.after(() => group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); }));
      return (name: AmadareFitting) => {
        const mesh = group.getObjectByName('Wayside / ' + name) as THREE.InstancedMesh | undefined;
        if (!mesh) return [];
        assert.ok(mesh.instanceColor && mesh.geometry.hasAttribute('joineryLight'));
        mesh.geometry.computeBoundingBox();
        return Array.from({ length: mesh.count }, (_, i) => {
          const m = new THREE.Matrix4();
          mesh.getMatrixAt(i, m);
          return mesh.geometry.boundingBox!.clone().applyMatrix4(m);
        });
      };
    }
    const placed = build(), pipes = placed('shusui'), roll = placed('misu');
    assert.equal(pipes.length, 1);
    const pipe = pipes[0]!;
    if (inn) {
      assert.ok(pipe.min.z > 1.12 - lot.clearance && pipe.max.z < -1.2);
      assert.ok(Math.abs(pipe.min.y - 3.368) < .01);
      if (track === 2) assert.ok(roll.length > 1);
      for (const shade of roll) assert.ok(shade.min.z > -1.13 && shade.min.y > 4.36);
    } else {
      const span = Math.min(8.2, lot.depth - .36), pitch = span / 3;
      assert.ok(Math.abs(pipe.min.y - 2.974) < .01);
      const gutter = placed('amadoi').sort((a,b) => a.min.z - b.min.z);
      assert.equal(gutter.length, 3);
      for (let i = 1; i < 3; i++) assert.ok(Math.abs(gutter[i - 1]!.max.z - gutter[i]!.min.z) < .001);
      assert.ok(pipe.intersectsBox(gutter[0]!));
      const lamps = placed('hanaakari').filter(box => box.min.z > 0);
      if (track === 0) {
        const front = placed('hanaakari').find(box => box.max.z < 0);
        assert.ok(front && front.min.z > 1.12 - lot.clearance && front.min.y > 2.35);
        assert.ok(front.max.z > -1.44 && front.min.z < -1.95);
      }
      assert.equal(lamps.length, track === 2 ? 2 : 1);
      assert.equal(roll.length, 2);
      for (const box of [pipe, ...lamps, ...roll, ...gutter]) {
        assert.ok(Math.max(-box.min.x, box.max.x) < lot.width / 2 + 1.02);
        assert.ok(box.min.x * lot.side > lot.width / 2);
      }
      for (const lamp of lamps) assert.ok(lamp.min.y > 1.94 && lamp.max.y < pipe.min.y);
      for (const box of [...lamps, ...roll]) {
        assert.ok(box.max.z < pitch || box.min.z > 2 * pitch);
        assert.ok(!pipe.intersectsBox(box));
      }
    }
    setPicture('pixel');
    const pixel = build();
    for (const name of amadareFittings) assert.equal(pixel(name).length, 0);
  });
}

test('the first Hakone corner lamp meets the eave and leaves the cabinet clear', async t => {
  const saved = getPicture();
  t.after(() => setPicture(saved));
  setPicture('real');
  const start = plan(0).lots.find(l => l.row === 1 && Math.abs(l.p - 72) < .15);
  assert.ok(start);
  const b = new CityMeshBuilder(0, 0);
  const anchors: THREE.Vector3[] = [];
  b.joinery = (name, x, y, z, _sx, _sy, _wood, side) => {
    if (name === 'hanaakari' && !side) anchors.push(new THREE.Vector3(x, y + .1, z));
    return true;
  };
  buildLot(b, { ...start, x: 0, z: 0, yaw: 0, base: 0, rise: 0 }, []);
  assert.equal(anchors.length, 1);
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const roof = [...b.finish().values()].map(geometry => new THREE.Mesh(geometry, material));
  t.after(() => { roof.forEach(o => o.geometry.dispose()); material.dispose(); });
  const up = new THREE.Vector3(0, 1, 0);
  for (const dx of [-.117, 0, .117]) for (const dz of [-.123, 0, .123]) {
    const origin = anchors[0]!.clone().add(new THREE.Vector3(dx, -.66, dz));
    assert.equal(new THREE.Raycaster(origin, up, 0, .476).intersectObjects(roof).length, 0);
  }
  for (const reach of [.31,.45]) {
    const beam = anchors[0]!.clone().add(new THREE.Vector3(0, -.21, reach));
    const contact = new THREE.Raycaster(beam, up, 0, .234).intersectObjects(roof)[0];
    assert.ok(contact && contact.distance > .11);
  }
});
