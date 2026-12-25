import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { wheelGeometry } from '../src/game/three/period-cars/kit';

test('every stud sits below a drilled lip with air between its washer and the hub', () => {
  const material = new THREE.MeshBasicMaterial();
  // Include the two smallest clearances, beside the badge on the mesh
  // casting and near the outer edge on the small pressed-steel flange.
  for (const style of ['mesh','steel','hachi','star','disc','dish'] as const) {
    const wheel = wheelGeometry(style,.29,.19);
    const parts = wheel.spin.filter(p => p.material === 'rim' || p.material === 'wheelTrim');
    const models = parts.map(p => new THREE.Mesh(p.geometry, material));
    for (let i = 0; i < 4; ++i) {
      const a = Math.PI * (.5*i + .125), y = .0525*Math.cos(a), z = .0525*Math.sin(a);
      const cast = (angle: number, r: number) => {
        const origin = new THREE.Vector3(.4, y+r*Math.cos(angle), z+r*Math.sin(angle));
        return new THREE.Raycaster(origin, new THREE.Vector3(-1,0,0)).intersectObjects(models)[0]!;
      };
      const centre = cast(a, .00001);
      const front = centre.point.x - .0104;
      for (let j = 0; j < 12; ++j) {
        const angle = a + j*Math.PI/6;
        const plate = cast(angle,.01245), chamfer = cast(angle,.01165);
        const well = cast(angle,.01082), washer = cast(angle,.00991);
        assert.ok(Math.abs(plate.point.x-front) < .00002, style);
        assert.ok(chamfer.point.x < front-.0002 && chamfer.point.x > front-.00075, style);
        assert.ok(Math.abs(well.point.x - front + .0038) < .00002 && well.uv!.y > .99, style);
        assert.ok(Math.abs(washer.point.x - front + .0015) < .00002 && washer.uv!.y < .01, style);
      }
    }
  }
  material.dispose();
});

test('the enamel has a rounded lens from centre to bezel and continuous artwork coordinates', () => {
  const wheel = wheelGeometry('mesh',.29,.19);
  const trim = new THREE.Mesh(wheel.spin.find(p => p.material === 'wheelTrim')!.geometry, new THREE.MeshBasicMaterial());
  const at = (t: number) => {
    const ray = new THREE.Raycaster(new THREE.Vector3(.4, (.039 - .0025)*t, 0), new THREE.Vector3(-1,0,0));
    return ray.intersectObject(trim)[0]!;
  };
  const centre = at(0), shoulder = at(.54), edge = at(.96);
  assert.ok(centre.point.x > shoulder.point.x);
  assert.ok(shoulder.point.x - edge.point.x > 1.5 * (centre.point.x - shoulder.point.x));
  for (const t of [.49,.54,.59]) assert.ok(Math.abs(at(t).uv!.y - (.5+.375*t)) < .0001);
  trim.material.dispose();
});

test('the castings and valve caps retain distinct triangle corners after welding', () => {
  for (const style of ['mesh','steel','hachi','star','disc','dish'] as const) {
    const wheel = wheelGeometry(style,.29,.19);
    for (const { geometry, material } of wheel.spin) {
      if (material !== 'wheelTrim' && material !== 'rim') continue;
      const indices = geometry.index!.array;
      for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i]!, b = indices[i+1]!, c = indices[i+2]!;
        assert.ok(a !== b && b !== c && c !== a, `${style} ${material} at index ${i}`);
      }
    }
  }
});
