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
import { dressWindow, innThreshold, isShopFitting, shopFittings, type ShopFitting } from '../src/game/three/period-city/ajiro';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { LOBBY_DEPTH } from '../src/game/three/period-city/tategu';
import { Wayside } from '../src/game/three/period-city/wayside';

async function part(name: ShopFitting) {
  const bytes = await readFile(new URL('../public/assets/models/ajiro/' + name + '.glb', import.meta.url));
  const limits = { hikido: 264000, marumado: 220000, sudare: 60000 };
  assert.ok(bytes.length < limits[name], name + ' byte budget');
  return decodeModel(new Uint8Array(bytes).buffer);
}

test('Ajiro leaves real sight lines through the doorway, round window and reeds', async t => {
  let count = 0;
  for (const name of shopFittings) {
    const model = await part(name), paint = new THREE.MeshBasicMaterial();
    const mesh = new THREE.Mesh(model, paint);
    t.after(() => { model.dispose(); paint.dispose(); });
    const index = model.index!, position = model.getAttribute('position');
    const finish = model.getAttribute('_finish');
    assert.ok(index && finish && model.getAttribute('color'));
    const triangle = new THREE.Triangle();
    for (let i = 0; i < index.count; i += 3) {
      triangle.a.fromBufferAttribute(position, index.getX(i));
      triangle.b.fromBufferAttribute(position, index.getX(i + 1));
      triangle.c.fromBufferAttribute(position, index.getX(i + 2));
      assert.ok(triangle.getArea() > 0, 'zero area triangle in ' + name);
    }
    count += index.count / 3;
    const hit = (x: number, y: number) => new THREE.Raycaster(new THREE.Vector3(x,y,-1),
      new THREE.Vector3(0,0,1)).intersectObject(mesh)[0]?.point.z;
    if (name === 'hikido') {
      assert.equal(hit(0,1.35), undefined, 'keep the painted hall visible');
      assert.ok(hit(.741,1.2)! > .02 && hit(.741,1.2)! < .23, 'door behind the cloth');
      assert.ok(hit(-1.34,1.34)! < -.46, 'lettered light in front of outer post');
      assert.ok(hit(0,.055)! < -.56, 'projecting granite step');
      assert.ok(hit(-1.347,1.83)! < -.421, 'folded shelter above the paper light');
      assert.ok(hit(.598,1.2)! < .04, 'grip stands clear of door');
      assert.ok(hit(.813,1.2)! + .07 < hit(.845,1.2)!, 'bamboo stands away from the paper');
      assert.ok(hit(.19,.131)! < -.44, 'bronze drain crosses the new step');
      const floor = (x: number, z: number) => new THREE.Raycaster(new THREE.Vector3(x,1,z),
        new THREE.Vector3(0,-1,0)).intersectObject(mesh)[0]!.point.y;
      for (const sign of [-1,1]) {
        const side = new THREE.Raycaster(new THREE.Vector3(0,1.3,.978),
          new THREE.Vector3(sign,0,0)).intersectObject(mesh)[0]!.point.x;
        assert.ok(Math.abs(sign * side - .775) < .002, 'both sides enclose the recess');
        assert.ok(floor(.11 * sign,1.007) > .48, 'raised slipper on each side');
        assert.ok(hit(.448 * sign,1.455)! > 1.6, 'second pair of stiles behind the flowers and lamp');
        assert.ok(hit(.56 * sign,1.375)! + .045 < hit(.535 * sign,1.355)!, 'inner rosette stands off its paper');
      }
      const stone = floor(.213,.533), timber = floor(.213,.686), mat = floor(.213,1.323);
      assert.ok(stone + .095 < timber && timber + .095 < mat && mat < .42, 'the two risers reach the tatami');
    } else if (name === 'marumado') {
      assert.equal(hit(.17,.99), undefined);
      assert.ok(hit(.855,.98)! < -.04 && hit(1.035,.997)! > .10, 'annular frame and inset paper');
      assert.ok(hit(-.58,.237)! < -.3, 'vessel on projecting sill');
      assert.ok(hit(.34,1.36)! < -.13 && hit(.34,1.49)! > -.08, 'flared opal shade');
      assert.ok(hit(.222,.265)! < -.369, 'tea pot on the forward tray');
      assert.ok(hit(.22,.092)! < -.375, 'deep shelf');
      assert.ok(hit(.449,.703)! > .07 && hit(.593,.709)! > .07, 'two canisters behind the front edge');
      assert.ok(hit(.402,.596)! + .02 < hit(.449,.703)!, 'lower bowl projects past the upper tier');
      assert.ok(hit(-.642,.823)! > .19, 'inset shoji behind the flower arrangement');
      // The back of the teapot and the vase must clear the 84 mm
      // projecting brass bead. A front-facing ray misses this collision.
      let ceramic = 0;
      for (let i = 0; i < position.count; i++) {
        const m = finish.getX(i), r = finish.getY(i);
        if (position.getY(i) > .5 || m < .075 || m > .15 || r < .18 || r > .265) continue;
        assert.ok(position.getZ(i) < -.085, 'a turned vessel touches the surround');
        ceramic++;
      }
      assert.ok(ceramic > 800);
    } else {
      assert.ok(hit(.15,-.034)! < -.06);
      assert.equal(hit(.15,-.0435), undefined, 'reed spacing');
      assert.ok(hit(.15,-.788)! < -.17, 'lower roll clears screen');
      assert.ok(hit(.15,-.034)! + .005 < hit(1.145,-.034)!, 'bamboo bows between tapes');
    }
  }
  // Includes both the outer fittings and the passage up to the inner doors.
  assert.ok(count < 21500);
});

for (const [track,region] of [[2,'nikko'],[0,'hakone']] as const) {
  test('Ajiro fits the working frontages of ' + region + ' only in Real mode', async t => {
    const previous = getPicture();
    t.after(() => setPicture(previous));
    setPicture('real');
    const d = localArcadeCourse(track);
    const options = illustratedApproach(arcadePeriodScenery(track, d.roadRevision, d.periodWidths), track);
    const plan = createPeriodCityLayout({length: d.finish, circuit: false, poses: courseDrawing(d)}, {
      ...options, real: true, groundHeightAt: () => 0,
    });
    const lots = plan.lots.filter(l => l.row === 1 && !l.roadFront && l.p > 20 && l.p < 240);
    const inn = lots.find(l => l.typology === 'ryokan' && l.width > 18)!;
    const shop = lots.find(l => l.typology === 'machiya' && l.p > 110)!;
    assert.ok(inn && shop);
    const way = new Wayside({ ...plan, lots: [inn,shop], landmarks: [] }, region, {value: .8}, async name =>
      isShopFitting(name) ? part(name) : new THREE.BufferGeometry());
    t.after(() => way.dispose());
    await way.ready;
    const build = (real: boolean) => {
      setPicture(real ? 'real' : 'pixel');
      const b = new CityMeshBuilder(3, -20), group = new THREE.Group(), chunk = way.chunk(b)!;
      for (const lot of [inn,shop]) buildLot(b,{...lot, x: 3, yaw: 0, z: -20, base: 0, rise: 0},[]);
      chunk.finish(group, 0, 80);
      for (const g of b.finish().values()) g.dispose();
      t.after(() => { group.traverse(ob => { if (ob instanceof THREE.InstancedMesh) ob.dispose(); }); });
      return group;
    };
    const real = build(true), pixel = build(false);
    let screens = 0;
    for (const name of shopFittings) {
      const id = 'Wayside / ' + name;
      assert.equal(pixel.getObjectByName(id), undefined);
      const mesh = real.getObjectByName(id) as THREE.InstancedMesh;
      assert.ok(mesh?.isInstancedMesh && mesh.userData.sharedGeometry && mesh.instanceColor, name);
      if (name === 'hikido') assert.equal(mesh.count, 1);
      else screens += mesh.count;
      for (let i=0; i<mesh.count; i++) {
        const m = new THREE.Matrix4();
        mesh.getMatrixAt(i,m);
        const box = new THREE.Box3().setFromBufferAttribute(mesh.geometry.getAttribute('position') as THREE.BufferAttribute).applyMatrix4(m);
        assert.ok(box.min.z > -.84);
        if (name === 'hikido') assert.ok(Math.abs(box.max.z - LOBBY_DEPTH) < .001);
        else assert.ok(box.max.z < .56);
        if (name === 'sudare') assert.ok(box.min.y > 1.31);
      }
    }
    assert.ok(screens >= 3, 'side bays and merchant display');
    // The original pane was 50 cm behind the threshold. It must move
    // with the rear wall, and stay put if the entrance fails to load.
    setPicture('real');
    for (const fitted of [true,false]) {
      const facade = new CityMeshBuilder(0,0);
      let entrance = NaN;
      facade.joinery = (name,x) => {
        if (name === 'hikido') entrance = x;
        return fitted && (name === 'hikido' || name === 'genkan');
      };
      buildLot(facade,{...inn, x: 0, yaw: 0, z: 0, base: 0, rise: 0},[]);
      const pieces = facade.finish();
      t.after(() => { for (const piece of pieces.values()) piece.dispose(); });
      const glass = pieces.get('glass')!.getAttribute('position');
      let count = 0;
      for (let i=0; i<glass.count; i++) {
        if (glass.getY(i) > .25 || Math.abs(Math.abs(glass.getX(i) - entrance) - 1.4) > .001) continue;
        assert.ok(Math.abs(glass.getZ(i) - (fitted ? LOBBY_DEPTH + .031 : .5)) < .001);
        count++;
      }
      assert.ok(count >= 2, 'both lower corners of the room are present');
      if (fitted) {
        const room = pieces.get('painted')!.getAttribute('position');
        let atBack = 0;
        for (let i=0; i<room.count; i++) if (Math.abs(room.getZ(i) - LOBBY_DEPTH) < .001) atBack++;
        assert.ok(atBack >= 4, 'the room starts at the rear of the new passage');
      }
    }
    const b = new CityMeshBuilder(0,0);
    const names: string[] = [];
    b.joinery = name => { names.push(name); return name !== 'marumado'; };
    dressWindow(b, {...inn,clearance:1.5}, -1.32, 1.32, .54, 2.48, -.13, 0, true);
    assert.equal(names.length, 0);
    dressWindow(b, inn, -1.32, 1.32, .54, 2.48, -.13, 0, true);
    assert.deepEqual(names, ['marumado','sudare'], 'fall back independently when one asset is missing');
    const stairs = new CityMeshBuilder(0,0);
    stairs.joinery = () => true;
    innThreshold(stairs, { ...inn, x: 0, z: 0, yaw: 0, base: 0, rise: .74 }, 0, x => .11 + x * .22);
    const group = stairs.finish();
    const stone = group.get('stone')!;
    stone.computeBoundingBox();
    assert.ok(stone.boundingBox!.min.y < -1, 'outer corner sits below sloped pavement');
    assert.ok(stone.boundingBox!.min.z < -1.32 && stone.boundingBox!.min.z > -inn.clearance + 1,
      'risers reach the yard and leave the kerb free');
    for (const g of group.values()) g.dispose();
    const empty = new CityMeshBuilder(0,0);
    empty.joinery = () => false;
    innThreshold(empty, inn, 0, () => 0);
    assert.equal(empty.finish().size, 0, 'no disconnected stair when the source model is missing');
  });
}
