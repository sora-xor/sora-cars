import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { cityNight } from '../src/game/three/period-city/materials';
import { paintEnamel } from '../src/game/three/real/car-enamel';
import { KIND_SIZE, parkedCars, parkedSpots } from '../src/game/three/real/parked-spots';
import { TaxiRank } from '../src/game/three/real/parked-taxi';

registerHooks({
  load(url, context, next) {
    const loaded = next(url, context);
    if (!url.includes('/src/') || loaded.source == null) return loaded;
    return { ...loaded, source: String(loaded.source).replaceAll('import.meta.env.BASE_URL', '"/"') };
  },
});

async function loadCab() {
  const bytes = await readFile(new URL('../public/assets/models/showa/taxi.glb', import.meta.url));
  assert.ok(bytes.length < 450_000);
  return decodeModel(Uint8Array.from(bytes).buffer);
}

test('the cab fits its original rank, has ground contact, a separate glass draw and emissive lantern', async () => {
  const rank = new TaxiRank(await loadCab());
  try {
    const geo = rank.mesh.geometry;
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox!;
    const [x, z] = KIND_SIZE.taxi;
    assert.ok(min.x >= -x && max.x <= x && min.z >= -z && max.z <= z);
    assert.ok(Math.abs(min.y) < .001 && max.y > 1.58 && max.y < 1.62);
    assert.equal(geo.groups.length, 2);
    assert.ok(geo.groups[1].count > 110 && geo.index!.count / 3 < 17_000);
    const finish = geo.getAttribute('_finish'), pos = geo.getAttribute('position');
    let lamp = 0;
    for (let i = 0; i < finish.count; i++) if (pos.getY(i) > 1.49 && finish.getZ(i) > 1) lamp++;
    assert.ok(lamp > 8);
  } finally {
    rank.dispose();
  }
});

test('taxi paint and glass share the racing paint’s street lights without the private car pass', async t => {
  const rank = new TaxiRank(await loadCab());
  t.after(() => rank.dispose());
  const standard = () => ({ ...THREE.ShaderLib.standard, uniforms: {} }) as THREE.WebGLProgramParametersWithUniforms;
  const racer = standard();
  paintEnamel(racer);
  const shared = ['soraLamps', 'soraLampColour', 'soraNeon', 'soraWet'];
  const privateInputs = Object.keys(racer.uniforms).filter(name => !shared.includes(name));
  assert.ok(privateInputs.includes('soraEnamel'));
  const [body, glazing] = rank.mesh.material.map(material => {
    const shader = standard();
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    for (const name of shared) {
      assert.ok(racer.uniforms[name], name);
      assert.equal(shader.uniforms[name], racer.uniforms[name], name);
    }
    assert.equal(shader.uniforms.cabNight, cityNight);
    for (const name of privateInputs) {
      assert.equal(shader.uniforms[name], undefined, name);
      assert.doesNotMatch(shader.fragmentShader, new RegExp(`\\b${name}\\b`));
    }
    assert.equal(shader.fragmentShader.match(/\bvec3\s+streetLamps\s*\(/g)?.length, 1);
    assert.match(shader.fragmentShader, /streetLamps\(cabWorld,\s*cabRay,/);
    return shader;
  });
  // The running boards lose fill after dark, but emission baked into the
  // roof sign stays separate from the height-dependent sky and paint.
  assert.match(body.vertexShader, /vCabHeight\s*=\s*position\.y/);
  assert.match(body.fragmentShader, /cabSky\s*=\s*smoothstep\([^;]+vCabHeight\)/);
  assert.match(body.fragmentShader, /fill\s*=\s*mix\([^;]+cabSky[^;]+cabNight/);
  assert.match(body.fragmentShader, /totalEmissiveRadiance\s*=\s*diffuseColor\.rgb\s*\*\s*\([^;]+\+\s*vCabFinish\.z\)/);
  assert.match(glazing.fragmentShader, /diffuseColor\.a\s*\+=[^;]+cabEdge/);
  assert.doesNotMatch(glazing.fragmentShader, /vCabFinish/);
});

test('the Nikkō start switches to the finished rank and hides the matching saloon draw, then releases it', async () => {
  const { ParkedCars } = await import('../src/game/three/real/parked-cars');
  const d = localArcadeCourse(2);
  const layout = createPeriodCityLayout({ length: d.finish, circuit: false, poses: courseDrawing(d) },
    { ...arcadePeriodScenery(2, d.roadRevision, d.periodWidths), real: true, groundHeightAt: () => 0 });
  const cab = parkedSpots(layout).find(s => s.kind === 'taxi' && s.p > 0)!;
  assert.ok(cab.p < 45);
  const geometry = await loadCab();
  let released = 0;
  geometry.addEventListener('dispose', () => released++);
  const cars = new ParkedCars(async () => geometry);
  parkedCars.viewKnown = false;
  try {
    cars.update(layout, cab.p);
    const slot = parkedCars.objects.findIndex(o => o?.name.includes('taxi') && o.position.x === cab.x);
    assert.ok(slot >= 0);
    const batches = parkedCars.drawn!.children.filter(m => (m as THREE.BatchedMesh).isBatchedMesh) as THREE.BatchedMesh[];
    assert.ok(batches.some(batch => batch.getVisibleAt(slot)));
    await Promise.resolve();
    cars.update(layout, cab.p);
    const body = cars.group.children.find(m => (m as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh;
    assert.ok(body.visible && body.count >= 1);
    assert.ok(batches.every(batch => !batch.getVisibleAt(slot)));
    const colours = body.geometry.getAttribute('cabLower');
    assert.equal(new THREE.Color().fromBufferAttribute(colours, 0).getHexString(), cab.lower!.slice(1));
    parkedCars.ladder = false;
    cars.update(layout, cab.p);
    assert.equal(body.visible, false);
    parkedCars.ladder = true;
    cars.update(layout, cab.p);
    assert.equal(body.visible, true);
    cars.update(null, 0);
    assert.equal(released, 1);
    assert.equal(body.parent, null);
  } finally {
    parkedCars.ladder = true;
    cars.dispose();
  }
  assert.equal(released, 1);
});
