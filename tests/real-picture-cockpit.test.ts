import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { BODY_IDS, stockBuild, type BodyId } from '../src/game/car-builds';
import { copyRace, createRace } from '../src/game/engine';
import { blendRace, RacePresentation } from '../src/game/presentation';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { HACHIROKU_FRAME } from '../src/game/three/period-cars/hachiroku';
import { handwheelColumn } from '../src/game/three/period-cars/handwheel';
import { cabinLining } from '../src/game/three/period-cars/footwell';
import { kitPieces } from '../src/game/three/period-cars/kit';
import { bodyFrame, bodyTemplate } from '../src/game/three/period-cars/shell';
import { setPicture } from '../src/game/three/graphics';
import { CockpitCamera } from '../src/game/three/real/cockpit';
import { realFrame } from '../src/game/three/real/frame';
import { windscreenUniforms } from '../src/game/three/real/windscreen';
import { bladeReach, blades, CYCLE, STROKE, wiperAngle, wiperSpeed, WINDSCREENS, WIPER_ARC } from '../src/game/three/real/wipers';

const cruising = { speed: 36, steer: 0, slip: 0, braking: false, boosting: false };
function mount(body: BodyId, drop = 0) {
  const hub = body === 'hachiroku' ? new THREE.Vector3(-.36449,.75162,.32339) : handwheelColumn(bodyFrame(BODY_SPECS[body])).hub;
  return { body, hub, drop, wipers: { value: 0 } };
}

test('the eyeline and per-pixel glass rays follow the actual column, ride height, yaw and grade', () => {
  const seat = new CockpitCamera(), group = new THREE.Group();
  group.position.set(1123, 53, -987);
  group.rotation.set(-.19, 2.5, 0, 'YXZ');
  for (const body of BODY_IDS) for (const drop of [-.05, 0, .045]) for (const aspect of [.46, 1, 16/9, 2.2]) {
    const camera = new THREE.PerspectiveCamera(58, aspect, .205, 600);
    const fit = mount(body, drop);
    seat.place(camera, group, fit, cruising, 2, true, false);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const local = (p: THREE.Vector3) => p.clone().setY(p.y + drop).applyQuaternion(group.quaternion).add(group.position);
    assert.ok(local(seat.eye).distanceTo(camera.position) < 1e-8);
    const centre = local(fit.hub).project(camera);
    assert.ok(centre.y > -.92 && centre.y < -.45 && Math.abs(centre.x) < .05, body);
    const horizon = local(seat.eye.clone().add(new THREE.Vector3(0,0,25))).project(camera);
    assert.ok(horizon.y > .1 && horizon.y < .29, body);
    for (const [u,v] of [[0,0],[-.8,.91],[.75,-.33]]) {
      const q = seat.eye.clone().add(new THREE.Vector3(u,v,1).applyMatrix3(seat.rays));
      const pixel = local(q).project(camera);
      assert.ok(Math.hypot(pixel.x - u, pixel.y - v) < 1e-8);
    }
  }
});

test('a hard turn eases at the same rate across refresh rates, pauses hold and cuts reset', () => {
  const group = new THREE.Group(), fit = mount('hibari'), turn = { ...cruising, steer: .28, slip: .15, braking: true };
  function run(hz: number) {
    const seat = new CockpitCamera(), camera = new THREE.PerspectiveCamera();
    seat.place(camera, group, fit, cruising, 0, true, false);
    for (let i = 1; i <= hz/6; i++) seat.place(camera, group, fit, turn, i/hz, false, false);
    const pos = camera.position.clone(), direction = camera.quaternion.clone();
    seat.place(camera, group, fit, cruising, 1/6, false, false);
    assert.deepEqual(camera.position, pos);
    assert.ok(camera.quaternion.equals(direction));
    seat.place(camera, group, fit, cruising, 0, true, false);
    const reset = camera.position.clone();
    seat.place(camera, group, fit, turn, 1, false, true);
    assert.ok(camera.position.distanceTo(reset) < 1e-9);
    assert.equal(seat.travel, 0);
    assert.equal(seat.seconds, 0);
    return { pos, direction };
  }
  const a = run(30), b = run(120);
  assert.ok(a.pos.distanceTo(b.pos) < 1e-9 && a.direction.angleTo(b.direction) < 1e-7);
});

test('wheel interpolation preserves the recorded steering samples locally and on a live feed', () => {
  const before = createRace(0, 2);
  before.cars[0]!.wheel = -.18;
  const after = copyRace(before);
  after.tick++;
  after.cars[0]!.wheel = .24;
  const feed = new RacePresentation();
  feed.sample(before, 0);
  feed.sample(after, 100);
  for (const halfway of [blendRace(before, after, .5), feed.sample(after, 100 + 1000/60)]) {
    assert.ok(Math.abs(halfway.cars[0]!.wheel! - .03) < 1e-8);
  }
  assert.equal(before.cars[0]!.wheel, -.18);
  assert.equal(after.cars[0]!.wheel, .24);
});

test('the crank parks at both boundaries and the two rubber lips stay on each pane', () => {
  assert.equal(wiperAngle(0), 0);
  assert.equal(wiperAngle(STROKE + .1), 0);
  assert.equal(wiperAngle(CYCLE), 0);
  assert.ok(Math.abs(wiperAngle(STROKE/2) - WIPER_ARC) < 1e-8);
  for (const body of BODY_IDS) {
    const reach = bladeReach(body), size = WINDSCREENS[body].edges;
    for (const arm of blades(body)) for (let step = 0; step <= 30; step++) {
      const elapsed = STROKE * step / 30;
      const a = wiperAngle(elapsed) + arm.w;
      assert.ok(Math.abs(wiperAngle(elapsed - 9*CYCLE) + arm.w - a) < 1e-8);
      for (const u of [reach.x,reach.y]) {
        const x = arm.x + u * Math.cos(a) - arm.z * Math.sin(a);
        const s = arm.y + u * Math.sin(a) + arm.z * Math.cos(a);
        const half = body === 'hachiroku' ? .727 - (.19 + .134*s)*s : THREE.MathUtils.lerp(size.y,size.z,Math.min(1,1.15*s/size.x));
        assert.ok(Math.abs(x) < half && s >= 0 && s < size.x, body + ' ' + [x,s]);
      }
    }
  }
});

test('water travels with the rotating rubber and settles at reversal, pause and park', () => {
  const glass = windscreenUniforms(), seat = new CockpitCamera();
  const camera = new THREE.PerspectiveCamera(), car = new THREE.Group();
  for (const body of BODY_IDS) {
    const fit = mount(body);
    const travel = (time: number, still: boolean) => {
      seat.place(camera,car,fit,cruising,time,true,still);
      glass.update({ ...realFrame, view: 'cockpit', cockpit: seat, rain: 1 },false);
      const at = still ? 0 : wiperAngle(time);
      const speed = still ? 0 : wiperSpeed(time);
      for (const [i,sweep] of glass.uniforms.windscreenSweep.value.entries()) {
        const angle = at + blades(body)[i]!.w;
        assert.ok(sweep.distanceTo(new THREE.Vector3(Math.cos(angle),Math.sin(angle),speed)) < 1e-7);
      }
    };
    for (const time of [.23,STROKE/2,.83,STROKE+.04,.23-11*CYCLE]) {
      const rate = (wiperAngle(time+.00001)-wiperAngle(time-.00001))/.00002;
      assert.ok(Math.abs(wiperSpeed(time)-rate) < 1e-6);
      travel(time,false);
      travel(time,true);
    }
  }
});

test('residual tyre spray reaches the front glass with the blades parked, and clears on a cut', () => {
  const seat = new CockpitCamera(), glass = windscreenUniforms(), uniforms = glass.uniforms;
  const player = new THREE.Group(), rival = new THREE.Group();
  seat.place(new THREE.PerspectiveCamera(),player,mount('kakeru'),cruising,.31,true,false);
  const frame = { ...realFrame, view: 'cockpit' as const, cars: [player,rival], cockpit: seat, wetness: 1, rain: 0 };
  rival.position.set(0,0,7);
  seat.spray.update(frame,[cruising,cruising]);
  glass.update(frame,false);
  assert.ok(uniforms.windscreenActive.value);
  assert.equal(uniforms.windscreenState.value.x,0);
  assert.ok(uniforms.windscreenSpray.value.some(b => b.w > 0));
  assert.ok(uniforms.windscreenSweep.value.every(arm => arm.z === 0));
  glass.update({ ...frame, view: 'chase' },false);
  assert.ok(!uniforms.windscreenActive.value);
  rival.visible = false;
  seat.spray.update(frame,[cruising,cruising]);
  glass.update(frame,false);
  assert.ok(!uniforms.windscreenActive.value);
});

test('the pillar lining closes the gap up to the rubber door seal from both seats', () => {
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  for (const { id } of Object.values(BODY_SPECS)) {
    const template = bodyTemplate(id,true,true);
    const { frame } = template;
    const lining = new THREE.Mesh(cabinLining(template,material),material);
    for (const sign of [-1,1]) {
      const eye = mount(id).hub.clone().add(new THREE.Vector3(0,.28,-.42));
      eye.x = sign*Math.abs(eye.x);
      for (const f of [.24,.4,.56,.72]) {
        const z = THREE.MathUtils.lerp(frame.roofFront,frame.cowl,f);
        const { topHalf,top,baseHalf,base } = frame.cabin(z)!;
        // Aim between the upper door seal and the rolled inside edge.
        const lip = topHalf + .045*(baseHalf-topHalf)/(top-base);
        const aim = new THREE.Vector3(sign*(lip+topHalf-.004)*.5,top-.044,z);
        const ray = new THREE.Raycaster(eye,aim.sub(eye).normalize());
        assert.ok(ray.intersectObject(lining,false).length, id+' '+sign+' at '+f);
      }
    }
  }
  material.dispose();
});

test('fitted blades use complete trim triangles', () => {
  setPicture('real');
  try {
    for (const spec of Object.values(BODY_SPECS)) {
      const template = bodyTemplate(spec.id, true, true);
      const trim = template.pieces.find(p => p.material === 'trim' && p.part === -1)!.geometry;
      const uv = trim.getAttribute('uv'), triangles = trim.index!;
      const arms = new Set<number>();
      for (let t = 0; t < triangles.count; t+=3) {
        const keys = [0,1,2].map(i => uv.getX(triangles.getX(t+i)));
        if (keys.some(u => u < -2.5)) {
          assert.ok(keys.every(u => u === keys[0]));
          arms.add(keys[0]!);
        }
      }
      assert.deepEqual(arms, new Set([-3,-4]));
    }
  } finally { setPicture('pixel'); }
});

test('door and fender inserts sample the rear image upright and in the same direction on both sides', () => {
  setPicture('real');
  try {
    for (const body of BODY_IDS) {
      const frame = body === 'hachiroku' ? HACHIROKU_FRAME : bodyFrame(BODY_SPECS[body]);
      for (const mirrors of ['stock','fender'] as const) {
        // The stock coupe has its own door glass in the GLB.
        if (body === 'hachiroku' && mirrors === 'stock') continue;
        const faces = kitPieces(body, frame, { ...stockBuild(0,body), mirrors }).filter(p => p.material === 'mirror');
        assert.equal(faces.length, 2);
        for (const face of faces) {
          const uv = face.geometry.getAttribute('uv'), p = face.geometry.getAttribute('position');
          face.geometry.computeBoundingBox();
          const box = face.geometry.boundingBox!, size = box.getSize(new THREE.Vector3());
          const centre = box.getCenter(new THREE.Vector3());
          // Each silver insert covers 81% of its casing. Both faces use
          // body +X (driver's left) and +Y, including the right-hand one.
          for (let i = 0; i < p.count; i++) {
            assert.ok(Math.abs(uv.getX(i) - .81 * (p.getX(i) - centre.x) / size.x) < 1e-6, body);
            assert.ok(Math.abs(uv.getY(i) - .81 * (p.getY(i) - centre.y) / size.y) < 1e-6, body);
          }
        }
      }
    }
  } finally { setPicture('pixel'); }
});

test('drops leave the lens on a cut, in dry weather and in debug views', () => {
  const glass = windscreenUniforms(), seat = new CockpitCamera();
  const input = { ...realFrame, view: 'cockpit' as const, cockpit: seat, rain: .9 };
  seat.place(new THREE.PerspectiveCamera(), new THREE.Group(), mount('kakeru'), cruising, 5, true, false);
  const state = glass.uniforms.windscreenState.value;
  glass.update(input, false);
  assert.equal(state.x, .9);
  assert.ok(state.y > .9);
  assert.equal(glass.uniforms.windscreenSheet.value, WINDSCREENS.kakeru.sheet);
  for (const view of ['bumper','aerial','chase'] as const) {
    glass.update({ ...input, view }, false);
    assert.equal(state.x, 0);
  }
  glass.update(input, true);
  assert.equal(state.x, 0);
  glass.update({ ...input, rain: 0, wetness: 1 }, false);
  assert.equal(state.x, 0);
});
