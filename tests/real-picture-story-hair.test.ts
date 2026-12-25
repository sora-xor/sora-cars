import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { ACTORS } from '../src/game/three/driver-actors';
import type { LockTip } from '../src/game/three/real/car-driver';
import { driverAccessories } from '../src/game/three/real/driver-accessories';
import { driverStrands } from '../src/game/three/real/driver-strands';
import { storyHair } from '../src/game/three/real/story-hair';

const heads = Array.from({length:8}, (_,actor) => driverStrands(0,actor));

test('each speaker keeps both fitted cuts through a change of seat', () => {
  const anonymous = driverStrands(0);
  for (const level of [0,1]) {
    const cuts = new Set<THREE.BufferGeometry>();
    for (const [actor,head] of heads.entries()) {
      const mesh = head.levels[level]!.object as THREE.Mesh;
      const other = driverStrands(6,actor).levels[level]!.object as THREE.Mesh;
      const g = mesh.geometry;
      assert.equal(g,other.geometry);
      assert.notEqual(g,(anonymous.levels[level]!.object as THREE.Mesh).geometry);
      assert.equal(head.children.length,2);
      cuts.add(g);
      const p = g.getAttribute('position'), lay = g.getAttribute('soraLay');
      assert.ok(g.index!.array instanceof Uint16Array);
      assert.ok(level ? g.index!.count < 1800 : p.count < 24000);
      assert.equal(p.count,lay.count);
      for (let i=0;i<p.count;i++) {
        assert.ok(Number.isFinite(p.getX(i)+p.getY(i)+p.getZ(i)));
        assert.ok(Math.abs(Math.hypot(lay.getX(i),lay.getY(i),lay.getZ(i))-1)<.0001);
      }
      // Test the whole fringe including support triangles that the
      // comb shader feathers away. The lashes belong on the lid.
      for(const side of [-1,1]) for(const dx of [-.015,0,.015]) {
        const eye = new THREE.Vector3(-.3528 + side*.03152 + dx,1.0858,0);
        const ray = new THREE.Raycaster(eye,new THREE.Vector3(0,0,-1),0,.14);
        for (const hit of ray.intersectObject(mesh)) assert.ok(lay.getW(hit.face!.a)>4);
      }
    }
    assert.equal(cuts.size,8);
  }
});

test('the close comb tracks each tapered cross section without folding back at a bend', () => {
  for (const head of heads) {
    const g = (head.levels[0]!.object as THREE.Mesh).geometry;
    const p = g.getAttribute('position'), lay = g.getAttribute('soraLay');
    const curve = g.getAttribute('soraLash');
    const left = new THREE.Vector3(), right = new THREE.Vector3();
    let bends = 0;
    for (let i=0;i<p.count && lay.getW(i)<3.5;i+=3) {
      if (curve.getW(i)===0) continue; // Yui's elastic
      const width = curve.getX(i), bend = curve.getY(i);
      left.fromBufferAttribute(p,i);
      right.fromBufferAttribute(p,i+2);
      // The final collapsed tips retain a 0.1 mm denominator.
      assert.ok(width>0 && Math.abs(width - Math.max(10,1e5*left.distanceTo(right)))<1);
      // Undoing the chord deviation must stay within the feathered
      // margin even halfway between two stations, where it peaks.
      assert.ok(Math.abs(bend)/8 < .07*width);
      for (const j of [i+1,i+2]) {
        assert.equal(curve.getX(j),width);
        assert.equal(curve.getY(j),bend);
        assert.equal(curve.getZ(j),curve.getZ(i));
      }
      if (curve.getZ(i)>0) {
        assert.equal(curve.getZ(i),curve.getZ(i-3)+1);
        assert.equal(curve.getW(i),curve.getW(i-3));
      }
      if (Math.abs(bend)>20) bends++;
    }
    assert.ok(bends>100);
  }
});

test('the cut lengths, headband, high ponytail and low chignon survive the LOD change', () => {
  for (const level of [0,1]) {
    const geometry = (actor: number) => (heads[actor]!.levels[level]!.object as THREE.Mesh).geometry;
    const hem = (actor: number) => {
      const g = geometry(actor);
      g.computeBoundingBox();
      return g.boundingBox!.min.y;
    };
    assert.ok(hem(ACTORS.aki)>.93 && hem(ACTORS.aki)<.98);
    assert.ok(hem(ACTORS.mei)<hem(ACTORS.aki)-.04);
    const band = geometry(ACTORS.daichi), p = band.getAttribute('position'), lay = band.getAttribute('soraLay');
    for (let i=0;i<p.count;i++) {
      if (lay.getW(i)>4 || lay.getW(i)<0 || p.getZ(i)<-.135 || Math.abs(p.getX(i)+.3528)>.05) continue;
      assert.ok(p.getY(i)>1.12);
    }
    const ponytail = geometry(ACTORS.yui), tie = ponytail.getAttribute('color');
    let red = 0;
    for (let i=0;i<tie.count;i++) if (tie.getX(i)>.3 && tie.getY(i)<.05) {
      assert.ok(ponytail.getAttribute('position').getY(i)>1.15);
      red++;
    }
    assert.ok(red>36);
    // Only the knot reaches this far behind Rei's head. Keep it low
    // on the nape, including when the simpler mesh takes over.
    const bun = geometry(ACTORS.rei).getAttribute('position');
    let knot = 0;
    for (let i=0;i<bun.count;i++) if (bun.getZ(i)<-.33) {
      assert.ok(bun.getY(i)<1.1);
      knot++;
    }
    assert.ok(knot>0);
  }
});

test('Ren’s loose wave, Jun’s centre part and Toru’s diagonal fringe remain distinct at both distances', () => {
  const { ren, jun, toru } = ACTORS;
  for (const level of [0,1]) {
    // Probe the left curl, bridge and right curl, 38 mm above the pupils.
    // A shader can thin these locks but cannot move a part to the other side.
    const fringe = (actor: number) => {
      const mesh = heads[actor]!.levels[level]!.object as THREE.Mesh;
      return [-.014,0,.024].map(x => {
        const start = new THREE.Vector3(-.3528+x,1.124,0);
        const ray = new THREE.Raycaster(start,new THREE.Vector3(0,0,-1),0,.131);
        return ray.intersectObject(mesh).length > 0;
      });
    };
    assert.deepEqual(fringe(ren), [true,false,false]);
    assert.deepEqual(fringe(jun), [false,false,true]);
    // The broad curl in the boardroom crosses the left brow and the
    // bridge together, leaving the other brow exposed.
    assert.deepEqual(fringe(toru), [true,true,false]);
  }
});

test('the close hair guides curve continuously at the part, ears and headband', () => {
  const incoming = new THREE.Vector3(), outgoing = new THREE.Vector3();
  for (const actor of Object.values(ACTORS)) {
    const tips: LockTip[] = [];
    const cut = storyHair(actor,tips);
    assert.ok(tips.length);
    for (const { guide, lock } of tips) {
      assert.ok(lock);
      assert.deepEqual(guide,lock.slice(-guide.length));
      for (let i=1;i<lock.length-1;i++) {
        incoming.subVectors(lock[i]!,lock[i-1]!);
        outgoing.subVectors(lock[i+1]!,lock[i]!);
        assert.ok(incoming.angleTo(outgoing)<Math.PI/4, `sharp bend on driver ${actor} at knot ${i}`);
      }
    }
    cut.dispose();
  }
});

test('the roots beneath each falling curl cover the scalp at both distances', () => {
  // A camera above the bonnet sees into the roots between the banks.
  // Require the full body of a lock here, clear of the feathered ends.
  const parts = [[ACTORS.ren,12],[ACTORS.jun,-3],[ACTORS.rei,18],[ACTORS.toru,25]];
  for (const [actor,part] of parts) for (const {object} of heads[actor]!.levels) {
    const lay = (object as THREE.Mesh).geometry.getAttribute('soraLay');
    for (const y of [1.152,1.16]) for (const x of [part-6,part,part+6]) {
      const from = new THREE.Vector3(-.3528+x*.001,y,0);
      const ray = new THREE.Raycaster(from,new THREE.Vector3(0,0,-1),0,.145);
      const covered = ray.intersectObject(object).some(hit => {
        const uv = hit.uv!;
        return lay.getW(hit.face!.a)<3.5 && uv.x>.06 && uv.x<.94 && uv.y<.82;
      });
      assert.ok(covered,`exposed root on driver ${actor} at ${x}, ${y}`);
    }
  }
});

test('Ren and Toru keep the lifted wave against the crown in a three-quarter view', () => {
  // Look through the overlap between the front crest and the bank
  // behind it. Ignore the feathered edges and individual flyaways.
  for (const actor of [ACTORS.ren,ACTORS.toru]) for (const {object} of heads[actor]!.levels) {
    const lay = (object as THREE.Mesh).geometry.getAttribute('soraLay');
    for (const yaw of [Math.PI/6,Math.PI/4]) {
      const side = new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
      const view = new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
      for (const x of [-.076,-.068,-.06]) {
        const start = new THREE.Vector3(-.3528,1.195,-.198)
          .addScaledVector(side,x).addScaledVector(view,-.275);
        const ray = new THREE.Raycaster(start,view,0,.45);
        const covered = ray.intersectObject(object).some(({face,uv}) =>
          lay.getW(face!.a)<3.5 && uv!.x>.07 && uv!.x<.93 && uv!.y<.85);
        assert.ok(covered,`crown gap on driver ${actor} at ${x}, ${yaw}`);
      }
    }
  }
});

test('Aki’s fringe falls straight while Yui and Mei sweep theirs in opposite directions', () => {
  for (const level of [0,1]) {
    // Average the horizontal comb direction between the brows on the
    // supporting locks, including the distant cut without loose strands.
    const sweep = (actor: number) => {
      const g = (heads[actor]!.levels[level]!.object as THREE.Mesh).geometry;
      const p = g.getAttribute('position'), lay = g.getAttribute('soraLay');
      let total = 0, count = 0;
      for (let i=0;i<p.count;i++) {
        if (lay.getW(i)>=3.5 || p.getZ(i)<-.136 || Math.abs(p.getX(i)+.3528)>.031) continue;
        if (p.getY(i)<1.105 || p.getY(i)>1.13) continue;
        total += lay.getX(i);
        count++;
      }
      return total/count;
    };
    assert.ok(Math.abs(sweep(ACTORS.aki))<.15);
    assert.ok(sweep(ACTORS.yui)<-.35);
    assert.ok(sweep(ACTORS.mei)>.15);
  }
});

test('Aki’s bob and Mei’s waves leave the ear and earring clear between windscreen and side views', () => {
  const pendant = new THREE.Mesh(driverAccessories(ACTORS.mei)!);
  const bead = new THREE.Vector3(-.3528+.081,1.027,-.195);
  const rim = new THREE.Vector3(-.3528+.079,1.049,-.216);
  for (const angle of [12,25,45,70]) {
    const yaw = THREE.MathUtils.degToRad(angle);
    const towards = new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
    const ray = new THREE.Raycaster(bead.clone().addScaledVector(towards,-.2),towards,0,.2);
    const behind = new THREE.Raycaster(rim,towards.clone().negate(),0,.2);
    for (const {object} of heads[ACTORS.aki]!.levels) {
      assert.equal(behind.intersectObject(object).length,0,'Aki’s bob hides her ear at '+angle+'°');
    }
    for (const {object} of heads[ACTORS.mei]!.levels) {
      assert.equal(behind.intersectObject(object).length,0,'A lock crosses the ear rim at '+angle+'°');
      const hit = ray.intersectObjects([object,pendant])[0];
      assert.ok(hit?.object === pendant, 'A lock obscures the earring at '+angle+'°');
    }
  }
});
