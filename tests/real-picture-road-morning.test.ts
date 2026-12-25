import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { decorateRealAsphalt, setRealRoadCrossings, setRealRoadMarks, updateRealGround, updateRealRoadLamps } from '../src/game/three/real/road';
import type { RoadPlanInput } from '../src/game/three/real/road-marks';
import { bakeEaveShade, CHERRY_ROWS, type Frontage } from '../src/game/three/real/road-cherries';
import { KEY_LOWEST, PASS_KEY_AZIMUTH } from '../src/game/three/real/sunrise';

const pass = {
  key: 2, circuit: false, length: 240,
  poses: Array.from({ length: 16 }, (_, i) => ({ p: 16 * i, x: 0, y: 0, z: 16 * i, heading: i * .08, width: 4 })),
};
const site: Omit<RoadPlanInput, 'oneWay'> = {
  course: pass, districtAt: p => p < 80 ? 'town' : 'forest', crossings: [48], bridges: [{ p: 144, half: 12 }],
};

test('the first row of inns casts oblique shade, leaving parking bays and the far kerb open', () => {
  const course = { ...pass, poses: pass.poses.map(at => ({ ...at, heading: 0, width: 6 })) };
  const lot: Frontage = { p: 66, x: -10, z: 66, yaw: -Math.PI / 2, width: 8, storeys: 2,
    base: 0, row: 1, typology: 'ryokan' };
  const width = 15, field = new Float32Array(CHERRY_ROWS * width * 4);
  const sample = (m: number, i: number) =>
    field[((m % 16 * 8 + Math.floor(i / 4)) * width + Math.floor(m / 16)) * 4 + i % 4]!;
  bakeEaveShade(field, width, course, [{ ...lot, typology: 'parking' }, { ...lot, row: 2 }, { ...lot, base: -12 }]);
  assert.ok(field.every(v => v === 0));
  bakeEaveShade(field, width, course, [lot]);
  assert.equal(sample(47, 16), 1);
  assert.equal(sample(48, 16), 1);
  assert.equal(sample(48, 0), 0);
  assert.equal(sample(48, 31), 0);
  assert.equal(sample(59, 0), 1);
  assert.equal(sample(38, 31), 1);
});

test('the Street asphalt finish follows the loaded course and clears when switching back to Arcade', () => {
  const material = new THREE.MeshStandardMaterial();
  decorateRealAsphalt(material);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  const finish = shader.uniforms.soraStreetFinish.value as THREE.Vector2;
  try {
    for (const [id, sun, wet] of [['nara-1986', 1, 0], ['kyoto-1986', 0, 1],
      ['aizu-wakamatsu-1986', 0, 1], ['tokyo-1986', 0, 0], ['irohazaka-1986', 0, 0], ['kyoto-1986', 0, 1]] as const) {
      const course = { ...pass, key: { id } };
      setRealRoadCrossings(site.crossings, id);
      setRealRoadMarks({ ...site, course });
      assert.deepEqual(finish.toArray(), [sun, wet]);
      assert.equal(shader.uniforms.soraIroha.value, id === 'irohazaka-1986' ? 1 : 0);
      assert.equal(shader.uniforms.soraTokyo.value, id === 'tokyo-1986' ? 1 : 0);
      assert.equal(shader.uniforms.soraKyoto.value, id === 'kyoto-1986' ? 1 : 0);
      assert.equal(shader.uniforms.soraQuay.value, 0);
    }
    setRealRoadCrossings([]);
    setRealRoadMarks(site);
    assert.deepEqual(finish.toArray(), [0, 0]);
    assert.equal(shader.uniforms.soraIroha.value, 0);
    assert.equal(shader.uniforms.soraTokyo.value, 0);
    assert.equal(shader.uniforms.soraKyoto.value, 0);
  } finally {
    material.dispose();
  }
});

test('morning light follows the bends, clearing bridge decks without overwriting the zebra crossings', () => {
  const material = new THREE.MeshStandardMaterial();
  decorateRealAsphalt(material);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  const populate = (course: typeof pass & { storySummer?: boolean }) => {
    setRealRoadCrossings(site.crossings);
    setRealRoadMarks({ ...site, course });
    const texture = shader.uniforms.soraRealCrossings.value as THREE.DataTexture;
    const data = texture.image.data;
    assert.ok(data instanceof Float32Array);
    return (i: number) => Array.from(data.slice(i * 4, (i + 1) * 4));
  };
  const spring = populate(pass);
  assert.equal(shader.uniforms.soraArcadeNight.value, 0);
  assert.equal(spring(3)[0], 48);
  assert.equal(spring(3)[3], 0, 'shops');
  assert.equal(spring(6)[3], 1, 'forest');
  assert.equal(spring(9)[3], 0, 'river');
  assert.ok(spring(3)[1] < spring(6)[1]);
  assert.ok(Math.abs(Math.hypot(spring(6)[1], spring(6)[2]) - 1) < 1e-6);
  for (const course of [{ ...pass, storySummer: true }, { ...pass, key: 0 }, { ...pass, key: 1 }]) {
    const other = populate(course);
    assert.equal(shader.uniforms.soraArcadeNight.value, course.key === 2 ? 0 : 1);
    assert.equal(shader.uniforms.soraQuay.value, course.key === 1 ? 1 : 0);
    assert.deepEqual(other(3), [48, 0, 0, 0], 'same crossing, no leftover bearing');
    assert.deepEqual(other(6).slice(1), [0, 0, 0], 'no leftover canopy');
    assert.equal(shader.uniforms.soraRoadBlossom.value, 0);
  }
  material.dispose();
});

test('a cherry casts continuous shade across the 48 m bucket boundary without changing paint or summer roads', () => {
  const material = new THREE.MeshStandardMaterial();
  decorateRealAsphalt(material);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  const course = { ...pass, poses: pass.poses.map(at => ({ ...at, heading: 0, width: 6 })) };
  const reach = 6.4 / Math.tan(KEY_LOWEST);
  const p = 47.5 + Math.sin(PASS_KEY_AZIMUTH) * reach;
  const tree = { p, wx: Math.cos(PASS_KEY_AZIMUTH) * reach, wz: p, scale: 1, ground: 0 };
  const table = () => (shader.uniforms.soraRealCrossings.value as THREE.DataTexture).image;
  try {
    setRealRoadCrossings(site.crossings);
    setRealRoadMarks({ ...site, course });
    const clear = table();
    assert.equal(clear.height, 5);
    setRealRoadMarks({ ...site, course }, undefined, [tree]);
    const { data, width, height } = table();
    assert.ok(data instanceof Float32Array);
    assert.equal(height, 5 + CHERRY_ROWS);
    assert.deepEqual(data.subarray(0, 5 * width * 4), clear.data);
    const sample = (m: number, i: number) =>
      data[((5 + m % 16 * 8 + Math.floor(i / 4)) * width + Math.floor(m / 16)) * 4 + i % 4]!;
    for (const m of [47, 48]) {
      assert.ok(sample(m, 15) > .8 && sample(m, 16) > .8);
      assert.ok(sample(m, 0) < .1 && sample(m, 31) < .1);
    }
    assert.equal(sample(90, 16), 0, 'sunward side stays clear');
    setRealRoadMarks({ ...site, course }, undefined, [{ ...tree, ground: 9 }]);
    assert.equal((table().data as Float32Array).subarray(5 * width * 4).some(v => v > 0), false,
      'the rays pass below a tree on a high bank');
    setRealRoadMarks({ ...site, course: { ...course, storySummer: true } }, undefined, [tree]);
    assert.equal(table().height, 5);
  } finally {
    setRealRoadCrossings([]); setRealRoadMarks(site);
    material.dispose();
  }
});

test('distant lamp reflections extend to 150 metres on the wet Arcade and Street roads and reset on course changes', () => {
  const material = new THREE.MeshStandardMaterial();
  decorateRealAsphalt(material);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  const camera = new THREE.PerspectiveCamera();
  const lamps = [99, 100, 149, 150].map(distance => ({ lens: new THREE.Vector3(0, 6, -distance) }));
  const fixture = { colour: new THREE.Color(1, .6, .1), intensity: 420 };
  try {
    updateRealGround(1, 0, 0);
    for (const key of [0, 1, 2, 'street']) {
      const course = { ...pass, key };
      setRealRoadMarks({ ...site, course });
      updateRealRoadLamps(camera, lamps, fixture, []);
      assert.equal(shader.uniforms.soraLampCount.value, key === 0 || key === 1 ? 3 : 1);
    }
    for (const route of ['tokyo-1986', 'kyoto-1986', 'aizu-wakamatsu-1986', 'nara-1986', undefined]) {
      setRealRoadCrossings(site.crossings, route);
      updateRealRoadLamps(camera, lamps, fixture, []);
      assert.equal(shader.uniforms.soraLampCount.value, !route || route === 'nara-1986' ? 1 : 3);
    }
  } finally {
    updateRealGround(0, 0, 0);
    material.dispose();
  }
});

test('Tokyo reflects distant trade colours in the rain and keeps the dawn bearing in the moat row', () => {
  const material = new THREE.MeshStandardMaterial();
  decorateRealAsphalt(material);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  const u = shader.uniforms, camera = new THREE.PerspectiveCamera();
  const windows = [-11, 11].map(x => ({ position: new THREE.Vector3(x, 3, -44), target: new THREE.Vector3(), hue: x < 0 ? 3 : 1 }));
  const draw = () => updateRealRoadLamps(camera, [], { colour: new THREE.Color(), intensity: 420 }, [], windows);
  try {
    const street = { ...site, route: 'tokyo-1986', course: { ...pass, key: { id: 'tokyo-1986' } },
      districtAt: () => 'moat' as const };
    setRealRoadCrossings(site.crossings, street.route);
    setRealRoadMarks(street, 92);
    const data = (u.soraRealCrossings.value as THREE.DataTexture).image.data as Float32Array;
    assert.ok(Math.abs(data[3]! - .86) < 1e-5);
    assert.ok(Math.abs(data[1]! - Math.sin(92 * Math.PI / 180)) < 1e-5);
    assert.equal(data[39], 0, 'bridge remains unplanted');
    updateRealGround(1, 1, 0); draw();
    assert.equal(u.soraShopCount.value, 2);
    const scatter = u.soraShopScatter.value as THREE.Color[];
    assert.ok(scatter[0]!.r > scatter[1]!.r && scatter[0]!.b < scatter[1]!.b);
    camera.rotation.y = Math.PI; draw();
    assert.equal(u.soraShopCount.value, 0);
    camera.rotation.y = 0;
    updateRealGround(.2, 0, 0); draw();
    assert.equal(u.soraShopCount.value, 0);
    setRealRoadCrossings([]); setRealRoadMarks(site);
    updateRealGround(1, 1, 0); draw();
    assert.equal(u.soraShopCount.value, 0);
  } finally {
    setRealRoadCrossings([]); setRealRoadMarks(site);
    updateRealGround(0, 0, 0);
    material.dispose();
  }
});

test('one busy pavement cannot crowd out the opposite shop or double a light shared by both searches', () => {
  const material = new THREE.MeshStandardMaterial();
  decorateRealAsphalt(material);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  const u = shader.uniforms, camera = new THREE.PerspectiveCamera();
  const windowAt = (x: number, z: number) => ({ position: new THREE.Vector3(x, 3, z), target: new THREE.Vector3() });
  const busy = Array.from({ length: 10 }, (_, i) => windowAt(-8, -28 - i));
  const opposite = windowAt(13, -44);
  const light = { colour: new THREE.Color(), intensity: 420 };
  try {
    setRealRoadMarks({ ...site, route: 'tokyo-1986' });
    updateRealGround(1, 1, 0);
    updateRealRoadLamps(camera, [], light, [], [...busy, opposite]);
    const rays = u.soraShopDirections.value as THREE.Vector4[];
    const colours = u.soraShopScatter.value as THREE.Color[];
    assert.ok(rays.some((ray, i) => ray.x > 0 && colours[i]!.r > 0));
    assert.ok(rays.some((ray, i) => ray.x < 0 && colours[i]!.r > 0));
    assert.ok(u.soraShopCount.value <= 8);
    updateRealRoadLamps(camera, [], light, [], [opposite]);
    assert.equal(u.soraShopCount.value, 1);
    assert.ok(rays.slice(1).every(ray => ray.lengthSq() === 0));
  } finally {
    setRealRoadMarks(site);
    updateRealGround(0, 0, 0);
    material.dispose();
  }
});

test('Horikawa has two distant rows and a nearby shop reflection only when looking up the wet avenue', () => {
  const material = new THREE.MeshStandardMaterial();
  decorateRealAsphalt(material);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  const u = shader.uniforms, camera = new THREE.PerspectiveCamera();
  const rows = u.soraQuayRows.value as THREE.Vector3[];
  const lamps = [-10, 10].flatMap(x => [155,177,199,221].map(p => ({ lens: new THREE.Vector3(x, 6, -p) })));
  const shop = { position: new THREE.Vector3(-11, 3, -53), target: new THREE.Vector3(), hue: 1 };
  const reflect = () => updateRealRoadLamps(camera, lamps, { colour: new THREE.Color(), intensity: 420 }, [], [shop]);
  try {
    const id = 'kyoto-1986';
    setRealRoadCrossings(site.crossings, id);
    const course = { ...pass, key: { id } };
    setRealRoadMarks({ ...site, route: id, course });
    updateRealGround(1, 0, 0); reflect();
    assert.equal(u.soraShopCount.value, 1);
    assert.ok(rows.every(row => row.z > .7 && row.y < -.99) && rows[0]!.x * rows[1]!.x < 0);
    assert.equal(u.soraLampCount.value, 0);
    camera.rotation.y = Math.PI; reflect();
    assert.equal(u.soraShopCount.value, 0);
    assert.ok(rows.every(row => row.lengthSq() === 0));
    camera.rotation.y = 0;
    updateRealGround(0, 0, 0); reflect();
    assert.equal(u.soraShopCount.value, 0);
    assert.ok(rows.every(row => row.lengthSq() === 0));
  } finally {
    setRealRoadCrossings([]); setRealRoadMarks(site);
    updateRealGround(0, 0, 0); material.dispose();
  }
});

test('Yumoto uses the inn windows on both pavements, then fades back to the unlit pass', () => {
  const material = new THREE.MeshStandardMaterial();
  decorateRealAsphalt(material);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  const camera = new THREE.PerspectiveCamera(), u = shader.uniforms;
  const windows = [-8, 9].map(x => ({ position: new THREE.Vector3(x, 3, -18), target: new THREE.Vector3() }));
  const draw = (z: number) => {
    camera.position.z = z;
    updateRealRoadLamps(camera, [], { colour: new THREE.Color(), intensity: 420 }, [], windows);
    return u.soraOnsen.value as number;
  };
  try {
    const course = { ...pass, key: 0 };
    setRealRoadMarks({ ...site, course, districtAt: () => 'onsen' });
    updateRealGround(1, 0, 0);
    assert.equal(draw(0), 1);
    assert.equal(u.soraShopCount.value, 2);
    assert.ok(u.soraShopDirections.value[0].x * u.soraShopDirections.value[1].x < 0);
    const lampWorld = () => (u.soraLanternDirections.value as THREE.Vector4[]).slice(0, 2)
      .map(v => new THREE.Vector3(v.x / v.w, v.z, v.y / v.w).add(camera.position))
      .sort((a, b) => a.x - b.x);
    const first = lampWorld();
    first.forEach((point, i) => {
      const window = windows[i]!;
      const shift = point.clone().sub(window.position);
      const outward = window.target.clone().sub(window.position);
      outward.y = 0;
      assert.ok(Math.abs(shift.y + .37) < 1e-6, 'paper lantern hangs below the lintel');
      assert.ok(Math.abs(shift.dot(outward.normalize()) - .78) < 1e-6, 'lantern faces the road');
    });
    camera.position.x = 1.25;
    draw(2);
    lampWorld().forEach((point, i) => assert.ok(point.distanceTo(first[i]!) < 1e-6,
      'lamp remains fixed to its own wall when the driver changes lanes'));
    camera.position.x = 0;
    const edge = draw(21);
    assert.ok(edge < 1 && edge > 0);
    assert.equal(draw(51), 0);
    assert.ok(u.soraShopScatter.value.every((light: THREE.Color) => light.r === 0));
    assert.equal(draw(-38), 1);
    assert.equal(u.soraShopCount.value, 0, 'no mirror image of a shop behind the lens');
    assert.ok(u.soraLanternDirections.value.every((ray: THREE.Vector4) => ray.w === 0));
    updateRealGround(.1, 0, 0);
    assert.equal(draw(0), 0);
    updateRealGround(1, 0, 0);
    assert.equal(draw(0), 1);
    setRealRoadMarks(site);
    assert.equal(draw(0), 0);
  } finally {
    setRealRoadMarks(site);
    updateRealGround(0, 0, 0);
    material.dispose();
  }
});

test('quay lights beyond the spot pool reflect only ahead, fading to the end of the pier and clearing on the pass', () => {
  const material = new THREE.MeshStandardMaterial();
  decorateRealAsphalt(material);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  const u = shader.uniforms, camera = new THREE.PerspectiveCamera();
  const docks = [46, 74, 85, -10].map(p => ({ position: new THREE.Vector3(11, 4, -p), target: new THREE.Vector3(), hue: 1 }));
  const lamps = [-1, 1].flatMap(side => [154, 176, 198, 220, 242, 264].map(p => ({
    lens: new THREE.Vector3(side * 10, 6, -p), row: side < 0 ? 0 : 1,
  })));
  const rows = u.soraQuayRows.value as THREE.Vector3[];
  const drive = (key: number) => {
    const course = { ...pass, key };
    setRealRoadMarks({ ...site, course });
    updateRealRoadLamps(camera, lamps, { colour: new THREE.Color(), intensity: 420 }, [], docks);
  };
  try {
    updateRealGround(.85, 0, 0);
    drive(1);
    assert.equal(u.soraShopCount.value, 2);
    const lights = u.soraShopScatter.value as THREE.Color[];
    assert.ok(lights[0]!.r > lights[1]!.r && lights[1]!.r > 0);
    assert.equal(u.soraLampCount.value, 0, 'distant rows leave all near lamp slots free');
    assert.ok(rows[0]!.x < 0 && rows[1]!.x > 0 && rows.every(row => row.y < -.99 && row.z > .95));
    camera.rotation.y = Math.PI;
    drive(1);
    assert.ok(rows.every(row => row.length() === 0), 'no light behind the car');
    camera.rotation.y = 0;
    for (const lamp of lamps) lamp.lens.x += .007 * (lamp.lens.z + 154) ** 2;
    drive(1);
    assert.ok(rows.every(row => row.z === 0), 'separate lamps around a corner cannot form a straight streak');
    drive(0);
    assert.ok(rows.every(row => row.length() === 0));
    assert.equal(u.soraShopCount.value, 0);
    assert.equal(u.soraQuay.value, 0);
    assert.ok(lights.every(light => light.r === 0));
  } finally {
    setRealRoadMarks(site);
    updateRealGround(0, 0, 0);
    material.dispose();
  }
});

test('autumn light turns with the route sun and leaves no light or shadow data on a summer drive', () => {
  const material = new THREE.MeshStandardMaterial();
  decorateRealAsphalt(material);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  const bearing = shader.uniforms.soraMapleBearing.value as THREE.Vector2;
  const course = { ...pass, key: 'street' };
  const row = () => (shader.uniforms.soraRealCrossings.value as THREE.DataTexture).image.data as Float32Array;
  try {
    setRealRoadCrossings(site.crossings, 'nara-1986');
    for (const sun of [240, 245]) {
      setRealRoadMarks({ ...site, course }, sun);
      const a = THREE.MathUtils.degToRad(sun);
      assert.ok(Math.abs(bearing.x - Math.cos(a)) < 1e-6);
      assert.ok(Math.abs(row()[25]! - Math.sin(a + .48)) < 1e-6);
      assert.equal(row()[27], 1);
      assert.equal(row()[39], 0);
    }
    setRealRoadMarks({ ...site, course: { ...course, storySummer: true } }, 240);
    assert.equal(bearing.length(), 0);
    assert.equal(row()[27], 0);
  } finally {
    setRealRoadCrossings([]); setRealRoadMarks({ ...site, course });
    material.dispose();
  }
});
