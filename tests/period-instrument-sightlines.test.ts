import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { handwheelColumn } from '../src/game/three/period-cars/handwheel';
import { instrumentPanel } from '../src/game/three/period-cars/instrument-panel';
import { bodyFrame } from '../src/game/three/period-cars/shell';
import { CockpitCamera } from '../src/game/three/real/cockpit';

test('the fitted eye sees the ends of each scale below the visor and into both centre air outlets', () => {
  for (const spec of Object.values(BODY_SPECS)) {
    const frame = bodyFrame(spec), { hub } = handwheelColumn(frame);
    const { mesh } = instrumentPanel(frame,new THREE.Matrix4(),spec.id);
    const seat = new CockpitCamera();
    seat.place(new THREE.PerspectiveCamera(),new THREE.Group(),{ body: spec.id, hub, drop: 0, wipers: { value: 0 } },
      { speed: 32, steer: 0, slip: 0, boosting: false, braking: false },0,true,false);
    const trace = (at: THREE.Vector3) =>
      new THREE.Raycaster(seat.eye,at.clone().sub(seat.eye).normalize()).intersectObject(mesh)[0]!;
    // The long ticks run out to 94% of the card. The top one sits
    // closest to the underside of the shroud on the two taller cars.
    for (const [i,x] of [.063,-.063,.155,-.155].entries()) {
      const r = .94 * (i < 2 ? .054 : .026), end = i < 2 ? 2*Math.PI/3 : 1.25;
      for (const a of [-end,0,end]) {
        const aim = hub.clone().add(new THREE.Vector3(x-r*Math.sin(a),.056+r*Math.cos(a),.143));
        const hit = trace(aim);
        assert.equal(mesh.geometry.attributes._dial.getX(hit.face!.a),i+1,spec.id);
        assert.ok(hit.point.distanceTo(aim) < .0001);
      }
    }
    // Look past the rolled nose into the slot below. The rib or dark
    // backing should appear before the console face 125 mm from the hub.
    const h = Math.min(hub.y+.103,frame.cabin(frame.cowl)!.base+.053)-.054;
    for (const x of [-.066,.066]) {
      const depth = (dy: number) => trace(new THREE.Vector3(x+.019,h+dy,hub.z+.116)).point.z - hub.z;
      const vane = depth(0), slot = depth(-.002);
      assert.ok(vane < .118 && slot > .123 && slot < .125,spec.id);
    }
    mesh.material.dispose();
  }
});
