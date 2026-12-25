import assert from 'node:assert/strict';
import { BANK, bankCrest, bankHeight } from '../src/game/three/period-city/ploughed-bank';
import { test } from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGround, createArcadeGroundField } from '../src/game/three/arcade-ground';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { ASAHI, LANDING, landingReach } from '../src/game/three/period-city/asahi-landing-plan';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { acrossGorge, hakoneGround } from '../src/game/three/period-city/hakone-ground';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { buildRoadStructures } from '../src/game/three/period-city/road-structures';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { yumotoGround } from '../src/game/three/period-city/yumoto-plan';
import { setTerrainRelief } from '../src/game/three/terrain';

const drive = localArcadeCourse(0), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = illustratedApproach(arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths), 0);
setTerrainRelief(plan.bankAt);
const gorge = (p: number) => acrossGorge(plan.crossings, p);
const field = hakoneGround(createArcadeGroundField(course.poses, (p, side) => ({ flat: gorge(p) || yumotoGround(p, side).flat,
  edge: gorge(p) ? 0 : yumotoGround(p, side).edge }), 104), course);
const strip = new THREE.MeshBasicMaterial(), soil = createArcadeGround(course.poses.filter(a => a.p > 380 && a.p < 640), field, { strip, bank: strip });
soil.updateMatrixWorld(true);
setTerrainRelief(null);
const layout = createPeriodCityLayout(course, { ...plan, groundHeightAt: field.heightAt, real: true });
const origin = poseAt(course, ASAHI);

/** The bridge and its verges as a picture builds them on a snowy night, by material. */
function built(picture: Picture) {
  const previous = getPicture(); setPicture(picture);
  try {
    const bridge = new CityMeshBuilder(origin.x, origin.z), verge = new CityMeshBuilder(origin.x, origin.z);
    bridge.snow = verge.snow = .9;
    buildRoadStructures(bridge, layout, ASAHI - .1, ASAHI + .1);
    buildOpenGround(verge, layout, 400, 600, .9);
    return { bridge: bridge.finish(), verge: verge.finish() };
  } finally { setPicture(previous); }
}
const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
function top(objects: THREE.Object3D[], p: number, across: number, x0 = 0, z0 = 0): THREE.Intersection | undefined {
  const a = poseAt(course, p);
  ray.set(new THREE.Vector3(a.x + Math.cos(a.heading) * across - x0, a.y + 1.4, a.z - Math.sin(a.heading) * across - z0), down);
  return ray.intersectObjects(objects, true)[0];
}
const meshes = (g?: THREE.BufferGeometry) => g ? [new THREE.Mesh(g, strip)] : [];

test('no soil comes through the paving where Shin-Asahi-bashi joins the road, and none is dug away past it', () => {
  const { bridge } = built('real'), paving = meshes(bridge.get('ground'));
  let paved = 0;
  for (let d = LANDING.from + 3; d <= LANDING.to + 8; d += .5) for (const end of [-1, 1]) {
    const p = ASAHI + end * d, a = poseAt(course, p);
    for (let x = .6; x < 14; x += .4) {
      const ground = top([soil], p, -(a.width + x)), over = top(paving, p, -(a.width + x), origin.x, origin.z);
      if (!ground) continue;
      assert.ok(ground.point.y > a.y - .36, `a ditch at ${p} m, ${x.toFixed(1)} m out`);
      if (!over) continue;
      paved++;
      assert.ok(ground.point.y < over.point.y - .03, `soil through the paving at ${p} m, ${x.toFixed(1)} m out`);
    }
  }
  assert.ok(paved > 400);
  assert.ok(landingReach(LANDING.from) > 11 && landingReach(LANDING.to) < .5);
});

test('the lane is bare asphalt in the Real picture, and the drawn pictures keep theirs', () => {
  const { bridge } = built('real'), colour = bridge.get('ground')!.getAttribute('color');
  for (let i = 0; i < colour.count; i++) {
    const tint = [colour.getX(i), colour.getY(i), colour.getZ(i)], high = Math.max(...tint);
    assert.ok(high > .09 && high < .45 && (high - Math.min(...tint)) / high < .16, 'a grey the worn asphalt takes, with no snow on it');
  }
  for (const picture of ['pixel', 'clean'] as const) assert.equal(built(picture).bridge.get('ground'), undefined);
});

test('the plough leaves the junctions and the bridge open in the Real picture only', () => {
  const heaped = (picture: Picture) => {
    const bank = meshes(built(picture).verge.get('ground')), at: number[] = [];
    for (let p = 440; p <= 560; p += 1) {
      const a = poseAt(course, p), hit = top(bank, p, -(a.width + 2.1), origin.x, origin.z);
      if (hit && hit.point.y > a.y + .05) at.push(p);
    }
    return at;
  };
  const real = heaped('real'), drawn = heaped('pixel');
  assert.ok(drawn.some(p => p > 450 && p < 465) && drawn.some(p => p > 516 && p < 530));
  // How much snow lines the open road is counted over 300 m in the next test: heaps leave gaps longer than this window.
  assert.ok(real.every(p => p < 447 || p > 533), `snow across a junction at ${real.filter(p => p >= 447 && p <= 533).join(', ')} m`);
});

test('the towns have cleared the snow from their fronts in the Real picture, and only the open road keeps the banks', () => {
  const previous = getPicture(); setPicture('real');
  try {
    const mid = (from: number, to: number) => {
      const at = poseAt(course, from), b = new CityMeshBuilder(at.x, at.z); b.snow = .9;
      buildOpenGround(b, layout, from, to, .9);
      const colour = b.finish().get('ground')?.getAttribute('color'); let bank = 0;
      // The mask of real/ploughed-snow.ts: the bank's own paint is the brightest ground there is.
      for (let i = 0; i < (colour?.count ?? 0); i++) if (colour!.getZ(i) > .888) bank++;
      return bank;
    };
    assert.equal(mid(120, 440), 0, 'Yumoto');
    assert.equal(mid(1150, 1340), 0, 'Tonosawa');
    assert.ok(mid(600, 900) > 200, 'the forest road');
  } finally { setPicture(previous); }
});

test('the heaps are uneven, leave bare verge between them and keep off the footpath', () => {
  for (const side of [-1, 1] as const) {
    let bare = 0, count = 0, high = 0, low = Infinity;
    for (let p = 560; p < 960; p += .7) {
      const crest = bankCrest(p, side); count++;
      if (crest < .05) bare++; else { high = Math.max(high, crest); low = Math.min(low, crest); }
      assert.equal(bankHeight(p, side, BANK.inner), 0); assert.equal(bankHeight(p, side, BANK.outer), 0);
    }
    assert.ok(bare / count > .2 && bare / count < .6, `${bare} of ${count} bare`);
    assert.ok(high < .5 && high > .3 && low < .1, `${low} to ${high} m`);
  }
});
