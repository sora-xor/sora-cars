import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as THREE from 'three';
import { setPicture, type Picture } from '../src/game/three/graphics';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder, PAPER_LIGHT, ROUND_LAMP } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { mountainShop, paintedBay } from '../src/game/three/period-city/mountain-shops';
import { INN_ART, paintedFront } from '../src/game/three/period-city/painted-shops';
import { createPeriodCityLayout, type PeriodLot } from '../src/game/three/period-city/layout';
import { BOX_REGION, NEON_COUNTS, neonPrint, SIGN_REGIONS, type SignPools } from '../src/game/three/period-city/signs';
import { merchantFront, paperLamp, townCrest, townEaves } from '../src/game/three/period-city/town-eaves';
import { Wayside } from '../src/game/three/period-city/wayside';

const inn: PeriodLot = {
  id: 'inn', seed: 127, typology: 'ryokan', district: 'town', row: 1, side: 1, p: 10,
  x: 0, z: 0, yaw: 0, base: 0, rise: 0, clearance: 4, width: 15, depth: 10, storeys: 3,
  footprint: { x: 0, z: 5, yaw: 0, halfX: 7.5, halfZ: 5 },
};

test('fitted chōchin keep both lit crest panels and a continuous round normal across the paper seams', t => {
  for (const red of [false, true]) {
    const b = new CityMeshBuilder(5, 7), scale = .83;
    b.frame(5, 0, 7, .83);
    paperLamp(b, 0, .54 * scale, 0, red, scale, red, (x, y, z, s) => {
      assert.deepEqual([x, y, z, s], [0, 0, 0, scale]);
    });
    const parts = b.finish();
    t.after(() => parts.forEach(g => g.dispose()));
    assert.equal(parts.has('metal'), false, 'no second set of caps');
    assert.equal(parts.has('painted'), red);
    const approaches = new Set<number>();
    const normals = new Map<string, THREE.Vector3>();
    for (const [key, part] of parts) {
      const p = part.getAttribute('position'), n = part.getAttribute('normal'), uv = part.getAttribute('uv');
      for (let i = 0; i < p.count; i++) {
        const point = new THREE.Vector3().fromBufferAttribute(p, i), normal = new THREE.Vector3().fromBufferAttribute(n, i);
        const id = point.toArray().map(v => Math.round(v * 1e4)).join();
        const height = point.y / scale;
        assert.ok(Math.abs(normal.length() - 1) < 1e-5 && point.dot(normal) > 0);
        assert.ok(!normals.has(id) || normals.get(id)!.distanceTo(normal) < 1e-5);
        normals.set(id, normal);
        if (key === 'painted') {
          assert.ok(Math.abs(part.getAttribute('color').getY(i) - 1.35) < 1e-5);
          assert.ok(Math.abs(point.y) <= .285 * scale + 1e-5);
          // Unpack the half-turn from the inn atlas. Both prints must
          // put the disc on axis, with the same rib phase as the ends.
          const { cell, pad, columns, keys } = INN_ART;
          const rows = Math.ceil(keys.length / columns);
          const sheet = (value: number) => ((value % 1) * cell - pad) / (cell - 2 * pad);
          const u = sheet(uv.getX(i) * columns), v = sheet(uv.getY(i) * rows);
          assert.ok(Math.abs((v - .5) * .57 - height) < 1e-5);
          const localX = point.x * Math.cos(.83) - point.z * Math.sin(.83);
          if (Math.abs(u - .5) < 1e-5 && Math.abs(height) < 1e-5) {
            assert.ok(Math.abs(Math.abs(localX) - .336 * scale) < 1e-5);
            approaches.add(Math.sign(localX));
          }
        } else {
          assert.ok(uv.getX(i) >= ROUND_LAMP && uv.getX(i) <= ROUND_LAMP + 1);
          assert.equal(Math.floor(-uv.getY(i) * .5), PAPER_LIGHT.chochin);
          const v = -uv.getY(i) - PAPER_LIGHT.chochin * 2;
          assert.ok(Math.abs((v - .5) * .79 - height) < 1e-5);
        }
      }
    }
    assert.equal(approaches.size, red ? 2 : 0);
  }
});

test('the brass edging and silk fringe share one lantern draw and stay within the shade footprint', async t => {
  const bytes = await readFile(new URL('../public/assets/models/roads/chochin.glb', import.meta.url));
  const frame = await decodeModel(new Uint8Array(bytes).buffer);
  t.after(() => frame.dispose());
  const p = frame.getAttribute('position'), finish = frame.getAttribute('_finish');
  const tips = new THREE.Box3();
  let brass = 0;
  for (let i = 0; i < p.count; i++) {
    const point = new THREE.Vector3().fromBufferAttribute(p, i);
    if (point.y < -.52) {
      tips.expandByPoint(point);
      assert.ok(Math.hypot(point.x, point.z) < .046 && finish.getX(i) < .01);
    } else if (Math.abs(point.y) > .41 && finish.getX(i) > .5 && finish.getZ(i) > .05) brass++;
  }
  assert.ok(tips.min.y > -.59 && tips.min.y < -.57);
  assert.ok(tips.max.x - tips.min.x > .05 && brass > 80);
  assert.ok(frame.index!.count / 3 < 2000);
});

test('the same mountain frontage keeps its matched bulbs and house seals as the chunks change', t => {
  setPicture('real');
  t.after(() => setPicture('pixel'));
  function lamps(origin: number, seed: number) {
    const b = new CityMeshBuilder(origin, 0);
    b.frame(3, 0, 5, 0);
    const sizes: number[] = [];
    b.paperFrame = (_, y, __, scale) => {
      assert.ok(Math.abs(y + .54 * scale - 2.92) < 1e-5);
      sizes.push(scale);
    };
    townEaves(b, { ...inn, seed, width: 7.6, district: 'nikko' }, 1);
    assert.ok(sizes.length === 3 && sizes.every(s => s > .76 && s < 1));
    const parts = b.finish();
    const print = parts.get('painted')!.getAttribute('color');
    const lamp = parts.get('lamp')!, paper = lamp.getAttribute('color'), uv = lamp.getAttribute('uv');
    const pairs = new Map<number, number>();
    for (let j = 0; j < print.count; j++) if (print.getY(j) > 1.25) {
      const gain = print.getX(j), stamp = print.getZ(j);
      assert.ok(gain >= .67 && gain <= 1 && Number.isInteger(stamp));
      pairs.set(gain, stamp);
    }
    for (const gain of pairs.keys()) {
      let match = false;
      for (let j = 0; j < paper.count; j++) {
        if (uv.getY(j) <= -2 && Math.abs(gain * 1.58 - paper.getX(j)) < 1e-5) match = true;
      }
      assert.ok(match, 'the red ends have the same bulb as the print');
    }
    parts.forEach(g => g.dispose());
    return [...pairs];
  }
  const street = Array.from({ length: 18 }, (_, i) => lamps(-125, i));
  assert.deepEqual(street, street.map((_, i) => lamps(92, i)));
  const seals = new Set(street.flat().map(([, stamp]) => stamp));
  assert.ok(seals.has(0) && seals.size >= 3);
});

test('the backlit box region spans each small sign exactly once and excludes hanging lanterns', () => {
  const { left, top, across, high } = BOX_REGION;
  for (let i = 0; i < NEON_COUNTS.box; i++) {
    const [x0, y0, x1, y1] = neonPrint('box', i);
    assert.ok(x0 > left && y1 < top);
    assert.ok(Math.abs((x1-x0)*across - 127/128) < 1e-6 && Math.abs((y1-y0)*high - 127/128) < 1e-6);
  }
  assert.ok(neonPrint('lantern', -1)[2] < left);
});

for (const fitted of [true, false]) {
  test(`the ${fitted ? 'turned' : 'fallback'} chōchin reach the cedar rail on both kinds of frontage`, async t => {
    const poses = Array.from({ length: 11 }, (_, i) => ({ p: i * 10, x: 0, z: i * 10, width: 4, heading: 0, y: 0 }));
    const layout = createPeriodCityLayout({ length: 100, circuit: false, poses },
      { districtAt: () => 'nikko', real: true, groundHeightAt: () => 0 });
    const warn = t.mock.method(console, 'warn', () => {});
    const models = new Wayside(layout, 'nikko', { value: 1 }, async name => {
      if (name !== 'chochin') return new THREE.BufferGeometry();
      if (!fitted) throw Error('offline');
      const bytes = await readFile(new URL('../public/assets/models/roads/chochin.glb', import.meta.url));
      return decodeModel(new Uint8Array(bytes).buffer);
    });
    t.after(() => models.dispose());
    await models.ready;
    assert.equal(warn.mock.callCount(), fitted ? 0 : 1);
    setPicture('real');
    t.after(() => setPicture('pixel'));
    const b = new CityMeshBuilder(5, 7), chunk = models.chunk(b)!, group = new THREE.Group();
    const lot: PeriodLot = { ...inn, district: 'nikko', width: 6, clearance: 1.9, storeys: 2 };
    b.frame(5, 0, 7, Math.PI / 2);
    townEaves(b, lot, 1);
    b.frame(17, 0, 7, -Math.PI / 2);
    merchantFront(b, { ...lot, typology: 'shophouse' }, 3.2, 2.8, 6, 2);
    chunk.finish(group, 0, 100);
    const parts = b.finish(), trim = new THREE.Mesh(parts.get('metal')!, new THREE.MeshBasicMaterial());
    t.after(() => {
      trim.material.dispose();
      group.children.forEach(m => (m as THREE.InstancedMesh).dispose());
      parts.forEach(g => g.dispose());
    });
    const frame = group.getObjectByName('Wayside / chochin') as THREE.InstancedMesh | undefined;
    assert.equal(frame?.count ?? 0, fitted ? 4 : 0);
    const up = new THREE.Vector3(0, 1, 0);
    if (frame) {
      // Both collars cover the folded end of the paper all the way round.
      // At the return the tapered shade has a 161 mm outer radius.
      const collar = new THREE.Mesh(frame.geometry, trim.material);
      for (const side of [-1, 1]) for (let k = 0; k < 24; k++) {
        const angle = k * Math.PI / 12;
        const start = new THREE.Vector3(.161 * Math.cos(angle), 0, .161 * Math.sin(angle));
        const ray = new THREE.Raycaster(start, up.clone().multiplyScalar(side), .36, .395);
        assert.ok(ray.intersectObject(collar).length, 'paper tucked into the turned rim');
      }
      frame.geometry.computeBoundingBox();
    }
    for (let i = 0; i < 4; i++) {
      const origin = new THREE.Vector3(i < 2 ? -1.27 : 13.33, i < 2 ? 2.38 : 2.65, (i === 0 || i === 3) ? 1.5 : -1.5);
      const ray = new THREE.Raycaster(origin.clone().addScaledVector(up, .49), up, 0, .1);
      const rail = ray.intersectObject(trim)[0];
      assert.ok(rail && rail.distance > .03, 'rail over the suspension');
      if (frame) {
        const placement = new THREE.Matrix4();
        frame.getMatrixAt(i, placement);
        assert.ok(new THREE.Vector3().setFromMatrixPosition(placement).distanceTo(origin) < 1e-5);
        const { min, max } = frame.geometry.boundingBox!;
        assert.ok(max.y >= rail.distance + .49 && min.y < -.395);
        assert.ok(Math.max(max.x, max.z, -min.x, -min.z) <= .2, 'hardware stays inside the shade footprint');
      } else {
        const cross = new THREE.Raycaster(rail.point.clone().add(new THREE.Vector3(-.1, -.01, 0)),
          new THREE.Vector3(1, 0, 0), 0, .2);
        assert.ok(cross.intersectObject(trim).length, 'procedural hanger still runs into the rail');
      }
    }
  });
}

function build(lot: PeriodLot, picture: Picture, signs: SignPools | null) {
  setPicture(picture);
  try {
    const b = new CityMeshBuilder(0, 0);
    b.signs = signs;
    buildLot(b, lot, []);
    assert.deepEqual(b.animation, [0, 0], 'the next lot inherits no lamp animation');
    const meshes = b.finish(), lamp = meshes.get('lamp'), tones = new Set<string>();
    if (lamp) {
      const p = lamp.getAttribute('position'), uv = lamp.getAttribute('uv'), colour = lamp.getAttribute('color');
      for (let i = 0; i < p.count; i++) {
        if (uv.getX(i) !== ROUND_LAMP || p.getZ(i) > -.9 || p.getY(i) < 1.9) continue;
        assert.ok(p.getZ(i) > -lot.clearance, 'hanging lamp stays inside the frontage');
        tones.add(colour.getY(i) < colour.getX(i) * .1 ? 'red' : 'amber');
      }
    }
    return { meshes, tones, triangles: b.triangles };
  } finally { setPicture('pixel'); }
}

test('the full-height Yumoto race print preserves the round crest on both sides of the street', t => {
  for (const side of [-1, 1] as const) {
    const b = new CityMeshBuilder(0, 0), before = b.print;
    townCrest(b, { ...inn, district: 'onsen', character: 'yumoto', side });
    assert.equal(b.print, before);
    const parts = b.finish();
    t.after(() => { for (const part of parts.values()) part.dispose(); });
    const flag = parts.get('flag')!;
    flag.computeBoundingBox();
    const { min, max } = flag.boundingBox!;
    assert.ok(Math.abs((max.y - min.y) / (max.z - min.z) - 4) < 1e-5);
    assert.equal(flag.getAttribute('normal').getX(0), side);
  }
});

test('town inns hang red and amber lamps under the eaves and face the crest along both sides of the street', () => {
  for (const side of [-1, 1] as const) {
    const { tones, meshes, triangles } = build({ ...inn, side }, 'real', SIGN_REGIONS.kyoto);
    assert.deepEqual(tones, new Set(['red', 'amber']));
    const flag = meshes.get('flag')!, p = flag.getAttribute('position'), n = flag.getAttribute('normal');
    let crest = 0;
    for (let i = 0; i < p.count; i++) {
      if (p.getZ(i) >= -1.92) continue;
      assert.equal(n.getX(i), side);
      assert.ok(p.getZ(i) > -inn.clearance);
      crest++;
    }
    assert.equal(crest, 12, 'two hems and a square crest');
    assert.ok(triangles - build({ ...inn, side }, 'real', null).triangles < 2000);
  }
});

test('lamps stay off distant, narrow and non-town fronts and out of the other pictures', () => {
  for (const picture of ['pixel', 'clean'] as const) assert.equal(build(inn, picture, SIGN_REGIONS.kyoto).tones.size, 0);
  assert.equal(build(inn, 'real', null).tones.size, 0);
  assert.equal(build({ ...inn, row: 2 }, 'real', SIGN_REGIONS.kyoto).tones.size, 0);
  assert.equal(build({ ...inn, clearance: 1.6 }, 'real', SIGN_REGIONS.nara).tones.size, 0);
  assert.equal(build(inn, 'real', SIGN_REGIONS.aizu).tones.size, 2);
});

test('timber gables meet the actual ridge of each roof, with the louvres on the approach side', () => {
  for (const side of [-1, 1] as const) for (const typology of ['ryokan', 'shophouse'] as const) {
    for (const seed of [127, 237, 415]) {
      const lot = { ...inn, typology, side, seed };
      const { meshes } = build(lot, 'real', SIGN_REGIONS.kyoto);
      const centre = (lot.depth + (typology === 'shophouse' ? .3 : 0)) * .5;
      const ridge = (key: 'wall' | 'roof') => {
        const p = meshes.get(key)!.getAttribute('position');
        let y = -Infinity;
        for (let i = 0; i < p.count; i++) {
          if (Math.abs(p.getZ(i) - centre) < .001 && p.getX(i) * side >= lot.width / 2 - .001) y = Math.max(y, p.getY(i));
        }
        return y;
      };
      assert.ok(ridge('roof') > 8);
      assert.equal(ridge('wall'), ridge('roof'));
      const frames = meshes.get('metal')!, p = frames.getAttribute('position'), n = frames.getAttribute('normal');
      let blades = 0;
      for (let i = 0; i < p.count; i++) {
        if (Math.abs(n.getY(i) - .667) > .001 || Math.abs(p.getZ(i) - centre) > .8) continue;
        assert.ok(n.getX(i) * side > .74 && p.getX(i) * side > lot.width / 2);
        assert.ok(p.getY(i) < ridge('roof'));
        blades++;
      }
      assert.ok(blades >= 4);
    }
  }
});

test('Nara houses keep their framed gate lights on the garden wall, clear of the road', () => {
  const lot = { ...inn, typology: 'house' as const, clearance: 6 };
  const lamp = build(lot, 'real', SIGN_REGIONS.nara).meshes.get('lamp')!;
  const p = lamp.getAttribute('position'), sides = new Set<number>();
  for (let i = 0; i < p.count; i++) {
    if (p.getZ(i) > -3.5) continue;
    assert.ok(p.getZ(i) > -4.2 && p.getY(i) > 1.5 && p.getY(i) < 2);
    sides.add(Math.sign(p.getX(i) - lot.width * .27));
  }
  assert.deepEqual(sides, new Set([-1, 1]));
});

test('the resort stations keep their original halls in Pixel and Clean and open the kiosks only in Real', () => {
  try {
    for (const name of ['yumoto-station', 'nikko-station'] as const) {
      const draws = new Set<number>();
      for (const picture of ['pixel', 'clean', 'real'] as const) {
        setPicture(picture);
        const b = new CityMeshBuilder(0, 0);
        let count = 0;
        buildLandmark(b, name, () => { count++; return .32; });
        draws.add(count);
        const shops = b.finish().get('shop');
        if (picture !== 'real') { assert.equal(shops, undefined); continue; }
        assert.ok(shops);
        const p = shops.getAttribute('position'), n = shops.getAttribute('normal');
        assert.equal(p.count, 4 * (name === 'yumoto-station' ? 13 : 11));
        const faces = new Set<number>();
        for (let i = 0; i < p.count; i++) {
          assert.ok(p.getZ(i) > 0 && p.getZ(i) < 20);
          faces.add(n.getX(i));
        }
        assert.deepEqual(faces, new Set([-1, 0, 1]), 'stalls face the road and both approaches');
      }
      assert.equal(draws.size, 1, 'the new details leave the landmark stream alone');
    }
  } finally { setPicture('pixel'); }
});

test('both mountain towns dress the inns even on Arcade courses without a regional sign pool', () => {
  for (const district of ['onsen', 'nikko'] as const) {
    const lot = { ...inn, district };
    const { tones, meshes } = build(lot, 'real', null);
    assert.equal(tones.size, 2);
    const lights = meshes.get('lamp')!.getAttribute('position');
    let upper = false;
    for (let i = 0; i < lights.count; i++) if (lights.getY(i) > 5 && lights.getZ(i) > 0) upper = true;
    assert.ok(upper, 'light through the upper-floor transoms');
    assert.equal(build(lot, 'clean', null).tones.size, 0);
  }
});

test('printed paper emitters carry continuous face UVs and restore the next ordinary print and lamp', () => {
  const b = new CityMeshBuilder(0, 0);
  b.animation = [.3125, 1];
  b.print = [.1, .3, .8, .6];
  b.paperLight(PAPER_LIGHT.shoji, () => b.front('lamp', 0, 1, 0, 2, .1));
  b.front('lamp', 0, 1, 0, 2, .2);
  assert.deepEqual(b.print, [.1, .3, .8, .6]);
  const uv = b.finish().get('lamp')!.getAttribute('uv');
  const v = -2 * PAPER_LIGHT.shoji;
  assert.deepEqual(Array.from(uv.array), [0, v, 1, v, 1, v - 1, 0, v - 1, .3125, 1, .3125, 1, .3125, 1, .3125, 1]);
});

test('merchant windows and lanterns occupy the street facade and respect clearance and picture selection', () => {
  const shop = { ...inn, typology: 'shophouse' as const, width: 8 };
  for (const picture of ['pixel', 'clean', 'real'] as const) {
    const { meshes } = build(shop, picture, SIGN_REGIONS.kyoto);
    const lamp = meshes.get('lamp');
    if (!lamp) { assert.notEqual(picture, 'real'); continue; }
    const positions = lamp.getAttribute('position'), uv = lamp.getAttribute('uv');
    const prints = new Set<number>();
    for (let i = 0; i < positions.count; i++) {
      if (uv.getY(i) >= 0) continue;
      assert.ok(positions.getZ(i) > -shop.clearance && positions.getZ(i) < 0);
      prints.add(Math.floor(-uv.getY(i) * .5));
    }
    assert.deepEqual(prints, picture === 'real' ? new Set([PAPER_LIGHT.shoji, PAPER_LIGHT.fanlight, PAPER_LIGHT.chochin]) : new Set());
  }
  assert.equal(build({ ...shop, clearance: 1.5 }, 'real', SIGN_REGIONS.kyoto).tones.size, 0);
});

test('mountain street galleries turn only into open side alleys and the signs stay behind the kerb', () => {
  for (const side of [-1, 1] as const) {
    const lot = { ...inn, width: 8, depth: 9, district: 'nikko' as const, typology: 'shophouse' as const, clearance: 3.3, side };
    const b = new CityMeshBuilder(0, 0);
    mountainShop(b, { ...lot, realFlankGap: side < 0 ? [1.45, .5] : [.5, 1.45] }, 'soba', null);
    const meshes = b.finish();
    assert.ok(meshes.has('neon'), 'a standing menu at the door');
    assert.ok(meshes.has('shop'), 'a dining room on the side');
    assert.ok(b.triangles < 2400);
    let corner = false;
    for (const geometry of meshes.values()) {
      const p = geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const beyond = p.getX(i) * side - lot.width / 2;
        assert.ok(beyond < 1.45 / 2 && -p.getX(i) * side - lot.width / 2 < .5 / 2);
        assert.ok(p.getZ(i) >= 1 - lot.clearance && p.getZ(i) < lot.depth);
        if (beyond > .5 && p.getY(i) > 4 && p.getZ(i) > 3) corner = true;
      }
    }
    assert.ok(corner, 'a railing along the clear flank');
  }
});

test('the mountain paintings stay inside their padded cells and don’t leak state into adjacent prints', () => {
  const b = new CityMeshBuilder(0, 0);
  b.print = [.2, .25, .45, .5];
  b.colour.setRGB(.35, .5, .77);
  for (const key of INN_ART.keys) paintedFront(b, key, 0, 1, 0, 2, .01);
  assert.deepEqual(b.print, [.2, .25, .45, .5]);
  assert.deepEqual(b.colour.toArray(), [.35, .5, .77]);
  const uv = b.finish().get('painted')!.getAttribute('uv');
  const { cell, columns, keys, pad } = INN_ART;
  const width = columns * cell, height = Math.ceil(keys.length / columns) * cell;
  assert.equal(uv.count, keys.length * 4);
  for (let i = 0; i < uv.count; i++) {
    const index = Math.floor(i / 4);
    const x = uv.getX(i) * width - (index % columns) * cell;
    const y = (1 - uv.getY(i)) * height - Math.floor(index / columns) * cell;
    for (const dim of [x, y]) assert.ok(dim >= pad - .001 && dim <= cell - pad + .001);
  }
  for (const picture of ['pixel', 'clean', 'real'] as const) {
    const { meshes } = build({ ...inn, district: 'nikko' }, picture, null);
    assert.equal(meshes.has('painted'), picture === 'real');
  }
});

test('the cedar frame leaves the photographic shop visible through the display and sliding door', () => {
  for (const swap of [false, true]) {
    const b = new CityMeshBuilder(0, 0);
    paintedBay(b, 'tea', 0, 4.8, 0, 2.5, -.069, swap);
    const parts = b.finish();
    const p = parts.get('painted')!.getAttribute('position');
    for (let i = 0; i < p.count; i += 4) {
      const width = Math.abs(p.getX(i) - p.getX(i + 1));
      const high = Math.max(p.getY(i), p.getY(i + 2));
      assert.ok(high <= .43 || width < .14, 'only skirting and jambs are opaque');
    }
    for (const g of parts.values()) g.dispose();
  }
});
