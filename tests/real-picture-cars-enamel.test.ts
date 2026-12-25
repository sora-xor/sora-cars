import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { illustratedPart, paintEnamel, updateEnamelLights } from '../src/game/three/real/car-enamel';
import { realFrame } from '../src/game/three/real/frame';
import { realTubeLights } from '../src/game/three/real/city';
import { placeHeadlights } from '../src/game/three/headlight-pose';
import { stockBuild } from '../src/game/car-builds';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { createPeriodCar } from '../src/game/three/period-cars/model';
import { PART } from '../src/game/three/period-cars/shell';

test('pearl paint enters street shade before night and releases it on a course change', () => {
  const paint = { ...THREE.ShaderLib.physical, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
  paintEnamel(paint);
  const twilight = paint.uniforms.soraTwilight!;
  try {
    updateEnamelLights({ ...realFrame, daylight: .55, night: 0 });
    assert.ok(twilight.value > .8 && twilight.value < 1);
    updateEnamelLights({ ...realFrame, daylight: .225, night: .5 });
    assert.equal(twilight.value, .5);
    updateEnamelLights({ ...realFrame, daylight: 0, night: 1 });
    assert.equal(twilight.value, 0);
    updateEnamelLights({ ...realFrame, daylight: 1, night: 0 });
    assert.equal(twilight.value, 0);
  } finally { updateEnamelLights(realFrame); }
});

test('paint and glass share the current lamps and release the last street’s highlights', () => {
  const shader = () => ({ ...THREE.ShaderLib.physical, uniforms: {} }) as Parameters<THREE.Material['onBeforeCompile']>[0];
  const paint = shader(), window = shader(), transfer = shader();
  paintEnamel(paint);
  illustratedPart('glass').compile(window);
  illustratedPart('club').compile(transfer);
  assert.equal(window.uniforms.soraLamps, paint.uniforms.soraLamps);
  assert.equal(window.uniforms.soraWet, paint.uniforms.soraWet);
  assert.equal(window.uniforms.soraNeon, realTubeLights);
  assert.equal(paint.uniforms.soraNeon, realTubeLights);
  assert.equal(transfer.uniforms.soraNeon, undefined);
  assert.equal(transfer.uniforms.soraLamps, undefined);
  const heads: THREE.Vector4[] = window.uniforms.soraLamps!.value;
  const lamp = { position: new THREE.Vector3(5, 6, 3), intensity: 310, color: new THREE.Color() };
  try {
    updateEnamelLights({ ...realFrame, wetness: .4, rain: .7, lamps: [lamp] });
    assert.deepEqual(heads[0]!.toArray(), [5, 6, 3, .5]);
    assert.equal(paint.uniforms.soraWet!.value, .7);
    updateEnamelLights({ ...realFrame, wetness: 0, rain: 0, lamps: [] });
    assert.ok(heads.every(head => head.w === 0));
    assert.equal(window.uniforms.soraWet!.value, 0);
  } finally { updateEnamelLights(realFrame); }
});

test('water persists after a night shower and clears on dry paint without duplicating beads over the window strip', () => {
  const make = () => ({ ...THREE.ShaderLib.physical, uniforms: {} }) as Parameters<THREE.Material['onBeforeCompile']>[0];
  const paint = make(), glass = make(), strip = make();
  paintEnamel(paint);
  illustratedPart('glass').compile(glass);
  illustratedPart('club').compile(strip);
  const drops = paint.uniforms.soraDrops!;
  assert.equal(drops, glass.uniforms.soraDrops);
  assert.equal(strip.uniforms.soraDrops, undefined);
  const load = (night: number, wetness: number, rain: number) => {
    updateEnamelLights({ ...realFrame, night, wetness, rain });
    return drops.value as number;
  };
  try {
    const shower = load(1, 1, 1), drizzle = load(1, 1, .5), residual = load(1, 1, 0);
    assert.equal(shower, 1);
    assert.ok(shower > drizzle && drizzle > residual && residual > 0);
    assert.ok(residual > load(1, .8, 0));
    assert.equal(load(1, .6, 0), 0);
    assert.equal(load(0, 1, 0), 0);
    assert.equal(load(0, .8, .72), .72);
    assert.equal(load(0, 0, 0), 0);
  } finally { updateEnamelLights(realFrame); }
});

test('skipped bead fields lie beyond the largest filtered radius, with runoff still active', () => {
  const shader = { ...THREE.ShaderLib.physical, uniforms:{} } as THREE.WebGLProgramParametersWithUniforms;
  illustratedPart('glass').compile(shader);
  const text = shader.fragmentShader;
  assert.match(text,/float r = \.042 \+ \.1\*size\*size/);
  assert.match(text,/smoothstep\(\.61\*r,1\.89\*r,footprint\)/);
  const last = 1.89 * (.042 + .1);
  const coat = Number(text.match(/bool beads = pixel < ([\d.]+);/)?.[1]);
  const glass = Number(text.match(/pixelSize < ([\d.]+)\) \{\s*vec3 bead = rainBead/)?.[1]);
  for (const density of [32,81]) assert.ok(coat*density > last);
  assert.ok(glass*46 > last);
  assert.match(text,/!beads && soraRunoff.x <= 0\./);
  assert.match(text,/soraRunoff.x > \.0 && pixelSize < \.036/);
  assert.equal(text.split('if (load == 0.) return vec4(0.);').length,3);
});

test('flow follows replay time on wet exterior paint and glass, independently of the cockpit windscreen', () => {
  const make = () => ({ ...THREE.ShaderLib.physical, uniforms: {} }) as Parameters<THREE.Material['onBeforeCompile']>[0];
  const paint = make(), pane = make(), film = make();
  paintEnamel(paint);
  illustratedPart('glass').compile(pane);
  illustratedPart('club').compile(film);
  const flow = paint.uniforms.soraRunoff!;
  assert.equal(flow, pane.uniforms.soraRunoff);
  assert.equal(film.uniforms.soraRunoff, undefined);
  try {
    const frame = { ...realFrame, time: 12, rain: .83, wetness: 1, night: 1 };
    updateEnamelLights(frame);
    assert.deepEqual(flow.value.toArray(), [.83, 12]);
    updateEnamelLights({ ...frame, time: 2, view: 'cockpit' });
    assert.deepEqual(flow.value.toArray(), [0, 2]);
    updateEnamelLights({ ...frame, time: 3, rain: 0 });
    assert.deepEqual(flow.value.toArray(), [0, 3]);
    assert.ok(paint.uniforms.soraDrops!.value > 0, 'beads remain after the shower stops');
  } finally { updateEnamelLights(realFrame); }
});

test('vinyl follows the same moving lamps, rain and exposure as the panel, preserving the printed alpha', () => {
  const make = () => ({ ...THREE.ShaderLib.standard, uniforms: {} }) as Parameters<THREE.Material['onBeforeCompile']>[0];
  const paint = make(), strip = make(), headlight = make();
  paintEnamel(paint);
  illustratedPart('club').compile(strip);
  illustratedPart('headlight').compile(headlight);
  assert.equal(strip.uniforms.soraWet, paint.uniforms.soraWet);
  assert.equal(strip.uniforms.soraTraffic, undefined);
  assert.equal(headlight.uniforms.soraWet, undefined);
  for (const key of ['transfer', 'roundel'] as const) {
    const decal = make();
    illustratedPart(key).compile(decal);
    for (const light of ['soraEnamel', 'soraWet', 'soraDrops', 'soraLamps', 'soraNeon', 'soraTraffic', 'soraForward', 'soraBulb']) {
      assert.ok(decal.uniforms[light]);
      assert.equal(decal.uniforms[light], paint.uniforms[light]);
    }
    assert.match(decal.fragmentShader, /rainLenses\(ink,/);
    assert.match(decal.fragmentShader, /trafficLight\(world,n,ray,printInk,/);
    assert.doesNotMatch(decal.fragmentShader, /gl_FragColor(\.a)?\s*=/);
  }
});

test('bonnet roundels read from the nose and roof roundels read from behind on every pressed shell', () => {
  const picture = getPicture(), emblem = new THREE.Texture();
  const hooks = { dissolve: () => {}, night: () => () => {} };
  try {
    setPicture('real');
    for (const { id } of Object.values(BODY_SPECS)) {
      const car = createPeriodCar(id, stockBuild(0,id), { emblem }, hooks);
      try {
        const seen = new Set<string>();
        car.group.traverse(object => {
          if (!(object instanceof THREE.Mesh) || object.name !== 'SORA emblem decal') return;
          const p = object.geometry.getAttribute('position'), uv = object.geometry.getAttribute('uv');
          const bonnet = object.userData.part === PART.hood;
          for (let i = 0; i < p.count; i++) {
            const x = p.getX(i), z = p.getZ(i);
            assert.equal(Math.abs(x) < .5 && z > .8 && z < 1.94, bonnet, id);
            const wing = Math.abs(x) > .6;
            seen.add(wing ? 'wing' : bonnet ? 'bonnet' : 'roof');
            if (wing) continue;
            assert.ok((uv.getX(i) - .5) * x * (bonnet ? 1 : -1) >= -1e-6, id);
          }
        });
        assert.deepEqual([...seen].sort(), ['bonnet','roof','wing'], id);
      } finally { car.dispose?.(); }
    }
  } finally { setPicture(picture); emblem.dispose(); }
});

test('the hatch catches lamps behind the player even when the road lights are ordered ahead', () => {
  const paint = { ...THREE.ShaderLib.physical, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
  paintEnamel(paint);
  const heads = paint.uniforms.soraLamps!.value as THREE.Vector4[];
  const car = new THREE.Group();
  const parent = new THREE.Group();
  parent.position.z = 100;
  parent.add(car);
  parent.updateMatrixWorld();
  const lamps = [108,108,130,130,86,86].map((z, i) => ({
    position: new THREE.Vector3(i % 2 ? 8 : -8, 6, z),
    color: new THREE.Color(), intensity: 620
  }));
  const frame = { ...realFrame, lamps, playerSlot: 1, cars: [new THREE.Group(), car] };
  try {
    updateEnamelLights(frame);
    assert.deepEqual(heads.map(h => [h.z,h.w]), [[108,1],[108,1],[86,1],[86,1]]);
    car.position.z = 7;
    parent.updateMatrixWorld();
    updateEnamelLights(frame);
    assert.ok(heads.slice(2).every(h => h.z === 86 && h.w > 0 && h.w < 1));
    car.position.z = 8;
    parent.updateMatrixWorld();
    updateEnamelLights(frame);
    assert.deepEqual(heads.map(h => h.w), [1,1,0,0]);
    car.position.z = 15;
    parent.updateMatrixWorld();
    updateEnamelLights(frame);
    assert.deepEqual(heads.map(h => [h.z,h.w]), [[108,1],[108,1],[130,1],[130,1]]);
    assert.deepEqual(lamps.map(l => l.position.z), [108,108,130,130,86,86]);
  } finally { updateEnamelLights(realFrame); }
});

test('reflected traffic follows the nearest four visible cars and resets on a new grid', () => {
  const paint = { ...THREE.ShaderLib.physical, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
  const pane = { ...THREE.ShaderLib.physical, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
  paintEnamel(paint);
  illustratedPart('glass').compile(pane);
  for (const key of ['soraTraffic', 'soraForward', 'soraLampColour']) {
    assert.equal(pane.uniforms[key], paint.uniforms[key]);
  }
  const traffic = paint.uniforms.soraTraffic!.value as THREE.Vector4[];
  const forward = paint.uniforms.soraForward!.value as THREE.Vector3[];
  const cars = [112, 95, 100, 101, 90, 65, 96].map(x => {
    const car = new THREE.Group();
    car.position.set(x, 1, 3);
    car.rotation.y = Math.PI / 2;
    car.updateMatrixWorld();
    return car;
  });
  cars[3]!.visible = false;
  try {
    updateEnamelLights({ ...realFrame, cars, playerSlot: 2 }, [0, 1, 0, 0, 0, 0, 0]);
    assert.deepEqual(traffic.map(p => [p.x,p.w]), [[100,1],[96,1],[95,2],[90,1]]);
    assert.ok(forward.every(v => v.distanceTo(new THREE.Vector3(1,0,0)) < 1e-5));
    updateEnamelLights({ ...realFrame, cars: [cars[0]!,cars[5]!], playerSlot: 0 });
    assert.deepEqual(traffic.map(p => p.w), [1,0,0,0]);
    updateEnamelLights({ ...realFrame, cars: [] });
    assert.ok(traffic.every(p => !p.w));
  } finally { updateEnamelLights(realFrame); }
});

test('daylight skips only unlit traffic bulbs after resolving the reflected vehicle', () => {
  const paint = { ...THREE.ShaderLib.physical, uniforms:{} } as THREE.WebGLProgramParametersWithUniforms;
  paintEnamel(paint);
  const fragment = paint.fragmentShader;
  const skip = fragment.indexOf('if (dusk == 0. && (head || brake == 0.)) continue;');
  assert.ok(fragment.indexOf('reflected = vec4(body,') < skip);
  assert.ok(skip < fragment.indexOf('beam *='));
  for (const dusk of [0,.0001,.5,1]) {
    for (const head of [true,false]) for (const brake of [0,1]) {
      const energy = head ? dusk : .16 * dusk + .89 * brake;
      assert.equal(dusk === 0 && (head || brake === 0),energy === 0);
    }
  }
  // The direct loop can stop at its first unused slot. Test every subset
  // of an eight-car grid and retain an active brake on the farthest car.
  const traffic = paint.uniforms.soraTraffic!.value as THREE.Vector4[];
  const cars = Array.from({length:8},(_,i)=>{
    const car = new THREE.Group();
    car.matrixWorld.makeTranslation(i*3,0,0);
    return car;
  });
  try {
    for (let mask = 0; mask < 256; mask++) {
      cars.forEach((car,i)=>{car.visible = !!(mask & (1<<i));});
      updateEnamelLights({...realFrame,cars,playerSlot:0,view:'chase'},[0,0,0,0,0,0,0,1]);
      const active = cars.filter(car=>car.visible).slice(0,4);
      assert.deepEqual(traffic.map(t=>t.w),traffic.map((_,i)=>!active[i] ? 0 : active[i] === cars[7] ? 2 : 1));
    }
  } finally { updateEnamelLights(realFrame); }
});

test('bumper view retains the player’s physical lamp pose and bulb colour, excluding other hidden cars', () => {
  const paint = { ...THREE.ShaderLib.physical, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
  paintEnamel(paint);
  const lamps = [new THREE.SpotLight(), new THREE.SpotLight()];
  const player = new THREE.Group(), retired = new THREE.Group();
  player.visible = retired.visible = false;
  player.userData.build = { headlights: 'yellow' };
  player.position.set(8, 2, -12);
  const frame = { ...realFrame, cars: [retired, player], playerSlot: 1, view: 'bumper' as const };
  const sources = paint.uniforms.soraTraffic!.value as THREE.Vector4[];
  const axis = paint.uniforms.soraForward!.value as THREE.Vector3[];
  const bulbs = paint.uniforms.soraBulb!.value as THREE.Color[];
  try {
    for (const pitch of [-.13,0,.08]) {
      player.rotation.set(0, 1.12, 0);
      player.rotateX(pitch);
      player.updateMatrixWorld();
      placeHeadlights(lamps, player.position, 1.12, pitch, 0xffd27a);
      updateEnamelLights(frame);
      assert.deepEqual(sources.map(s => s.w), [1,0,0,0]);
      const centre = new THREE.Vector3().copy(sources[0]!).addScaledVector(axis[0]!, 2);
      const expected = new THREE.Vector3().lerpVectors(lamps[0]!.position, lamps[1]!.position, .5);
      assert.ok(centre.distanceTo(expected) < 1e-6);
      assert.ok(bulbs[0]!.equals(lamps[0]!.color));
    }
    updateEnamelLights({ ...frame, view: 'chase' });
    assert.ok(sources.every(s => !s.w));
  } finally { updateEnamelLights(realFrame); }
});

test('passing cars carry their paint into the clear coat in distance order across a fresh probe', async () => {
  const { useRealLocalProbe, releaseRealLocalProbe } = await import('../src/game/three/real/frame');
  const make = () => ({ ...THREE.ShaderLib.physical, uniforms: {} }) as Parameters<THREE.Material['onBeforeCompile']>[0];
  const paint = make(), glass = make();
  paintEnamel(paint);
  illustratedPart('glass').compile(glass);
  const cube = { texture: new THREE.Texture(), position: new THREE.Vector3(1, 2, 3), radius: 24 };
  const source = () => cube;
  const cars = [5, 7, 0, 9, 3].map(x => {
    const car = new THREE.Group();
    car.position.x = x;
    car.updateMatrixWorld();
    return car;
  });
  const frame = { ...realFrame, cars, playerSlot: 2 };
  const colours = ['#e02842', '#214697', '#eee0d3', '#e39f26', '#145736'];
  const field = paint.uniforms.soraLivery!;
  const origin = paint.uniforms.soraStreetProbe!;
  const rgb = () => (field.value as THREE.Color[]).map(c => '#' + c.getHexString());
  try {
    useRealLocalProbe(source);
    updateEnamelLights(frame, [], colours);
    assert.equal(glass.uniforms.soraLivery, field);
    assert.equal(glass.uniforms.soraStreetProbe, origin);
    assert.deepEqual(origin.value.toArray(), [1, 2, 3, 24]);
    assert.deepEqual(rgb(), [2, 4, 0, 1].map(i => colours[i]));
    cars[3]!.position.set(-1, 0, 0);
    cars[3]!.updateMatrixWorld();
    colours[2] = '#683db0';
    cube.position.z += 7;
    updateEnamelLights(frame, [], colours);
    assert.deepEqual(rgb(), [2, 3, 4, 0].map(i => colours[i]));
    assert.deepEqual(origin.value.toArray(), [1, 2, 10, 24]);
  } finally {
    releaseRealLocalProbe(source);
    updateEnamelLights(realFrame);
    cube.texture.dispose();
  }
  assert.deepEqual(origin.value.toArray(), [0, 0, 0, 0]);
});
