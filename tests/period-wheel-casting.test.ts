import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WHEEL_STYLES } from '../src/game/car-builds';
import { wheelGeometry, type WheelGeometry } from '../src/game/three/period-cars/kit';

const radius = .29, width = .19, rim = radius*.62, face = width/2-.01;
function buckets(wheel: WheelGeometry) {
  return [...wheel.fixed, ...wheel.spin].map(piece => piece.material).sort();
}

test('formed wheels retain their paint buckets, with a valve beyond the lip and a bounded triangle count', () => {
  for (const style of WHEEL_STYLES) {
    if (style === 'stock') continue;
    const active = wheelGeometry(style, radius, width);
    const parked = wheelGeometry(style, radius, width, false, false);
    assert.deepEqual(buckets(active), buckets(parked));
    const pieces = [...active.spin,...active.fixed];
    const triangles = pieces.reduce((total,p) => total + p.geometry.index!.count/3, 0);
    assert.ok(triangles < 9600, `${style} costs ${triangles} triangles`);
    assert.ok(pieces.every(p => p.geometry.getAttribute('normal').array.every(Number.isFinite)));
    const points = active.spin.find(p => p.material === 'wheelTrim')!.geometry.getAttribute('position');
    let crown = 0;
    for (let i = 0; i < points.count; i++) {
      if (Math.hypot(points.getY(i),points.getZ(i)) > .8*rim) crown = Math.max(crown,points.getX(i));
    }
    assert.ok(crown > face+.016 && crown < face+.022, `${style} valve`);
  }
});

function probe(r: number, angle: number) {
  return new THREE.Raycaster(new THREE.Vector3(.25,-r*Math.sin(angle),r*Math.cos(angle)),new THREE.Vector3(-1,0,0));
}

test('opposing strands of the mesh wheel cross on distinct planes without hiding the rotor', () => {
  const wheel = wheelGeometry('mesh', radius, width);
  const material = new THREE.MeshBasicMaterial();
  const mesh = new THREE.Mesh(wheel.spin.find(p => p.material === 'rim')!.geometry, material);
  const r = .055 + (.95*rim-.055)*2/3;
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI/6;
    const hits = probe(r,a+Math.PI/12).intersectObject(mesh);
    assert.equal(hits.length, 2);
    assert.ok(hits[0]!.point.x-hits[1]!.point.x > .010);
    assert.equal(probe(r,a).intersectObject(mesh).length, 0);
  }
  material.dispose();
});

test('the six stamped steel cooling holes open onto the rotating disc', () => {
  const wheel = wheelGeometry('steel', radius, width);
  const material = new THREE.MeshBasicMaterial();
  const models = wheel.spin.map(p => new THREE.Mesh(p.geometry, material));
  function visible(angle: number) {
    const hit = probe(.64*rim,angle).intersectObjects(models)[0]!;
    return wheel.spin[models.findIndex(model => model === hit.object)]!.material;
  }
  for (let i = 0; i < 6; i++) {
    assert.equal(visible(i*Math.PI/3), 'disc');
    assert.equal(visible((i+.5)*Math.PI/3), 'rim');
  }
  material.dispose();
});
