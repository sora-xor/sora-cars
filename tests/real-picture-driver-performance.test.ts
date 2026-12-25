import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
import { ACTORS } from '../src/game/three/driver-actors';
import { driverReactions, reactDriver } from '../src/game/three/real/driver-expression';
import { lookIntoBend } from '../src/game/three/real/driver-look';
import { dressDriver } from '../src/game/three/real/driver-seat';

const { aki, ren, mei, daichi, yui, jun, rei, toru } = ACTORS;
function at(id: number, time: number, speed = 0) {
  const state = driverReactions();
  reactDriver(state,id,0,speed,false,false,time,id);
  return state;
}

test('Ren smiles first and Daichi holds the wider harbour grin after Ren lets go', () => {
  const opening = (id: number, time: number) => at(id,time).face.z;
  assert.ok(opening(ren,.75)>opening(daichi,.75)+.25);
  assert.ok(opening(daichi,1.25)>opening(ren,1.25)+.45);
  // Subsequent grins have their own cadence and strength.
  assert.ok(opening(daichi,6.35)>opening(ren,6.35)+.35);
  assert.ok(opening(ren,7.55)>opening(daichi,7.55)+.35);
  assert.ok(at(daichi,1.28).face.y>at(ren,1.28).face.y);
});

test('the radio exchange keeps opposite eyelines through a held camera and a replay seek', () => {
  // Read the actual uniform so a second render of the seat would expose
  // any accumulation of the portrait yaw or the horizontal gaze offset.
  let look!: THREE.Vector4;
  const rig = dressDriver(new THREE.Group(), 0, new THREE.Matrix4(), undefined, {value:1}, (material, _, program) => {
    if (material.name !== 'Swept hair') return;
    const shader = {...THREE.ShaderLib.standard, uniforms:{}} as THREE.WebGLProgramParametersWithUniforms;
    program!.compile(shader);
    look = shader.uniforms.soraLook!.value;
  }, true);
  for (const id of Object.values(ACTORS)) {
    rig.setDriver(id);
    rig.animate(0,0,false,false,.935);
    const pose = look.clone();
    assert.ok(Math.abs(Math.hypot(pose.x,pose.y)-1)<1e-12);
    if (id===aki) assert.ok(pose.y>.05 && pose.z>.0005);
    if (id===ren) assert.ok(pose.y<-.05 && pose.z<-.0005);
    rig.animate(0,0,false,false,.935);
    assert.ok(look.equals(pose));
    for (const speed of [10,25]) {
      rig.animate(-.27,speed,false,false,3.7);
      assert.ok(look.equals(lookIntoBend(new THREE.Vector4(),id,-.27,speed,3.7)));
    }
    rig.animate(0,0,false,false,.935);
    assert.ok(look.equals(pose));
    for (let i=0;i<360;i++) {
      const t=i/60;
      rig.animate(0,0,false,false,t);
      assert.equal(look.w,lookIntoBend(new THREE.Vector4(),id,0,0,t).w);
    }
  }
});

test('the two grins lift opposite corners, while a sealed smile survives the change from boost to braking', () => {
  const host=at(ren,.935), courier=at(daichi,.935);
  assert.ok(host.bearing.x<-.15 && courier.bearing.x>.12);
  assert.ok(host.face.z+.09<courier.face.z);
  for (const id of [aki,yui,jun,toru]) {
    const state=driverReactions();
    for (let i=0;i<600;i++) {
      const phase=i%90;
      reactDriver(state,id,0,24,phase>=45 && phase<67,phase>0 && phase<45,i/60,id);
      assert.ok(state.face.z<.08);
    }
  }
});

test('listening poses let the lips meet, and closed smiles stay shut between breaths', () => {
  for (const id of [aki,mei,yui,jun,rei,toru]) {
    const openings = Array.from({length:240},(_,i)=>at(id,i/24).face.z);
    assert.ok(Math.min(...openings)<.03);
    if (id===mei || id===rei) assert.ok(Math.max(...openings)>.15);
    else assert.ok(Math.max(...openings)<.08);
    // With the two listeners the jaw releases for just part of a breath.
    assert.ok(openings.filter(x=>x>.08).length<openings.length*.45);
  }
  assert.ok(at(mei,.935).face.z<.08 && at(rei,.935).face.z>.15);
  assert.ok(at(mei,1.65).face.z>.15 && at(rei,1.65).face.z<.08);
  assert.ok(at(aki,.935).face.y>at(yui,.935).face.y+.15);
  assert.ok(at(jun,.935).bearing.x<-.3);
  assert.ok(at(rei,.935).face.w>at(mei,.935).face.w+.13);
  assert.ok(at(yui,.935).bearing.y<at(toru,.935).bearing.y-.4);
});

test('boost reaches the cheeks and jaw differently across the cast, braking restores attention to the turn', () => {
  const drive = (id:number, brake=false, actor=id) => {
    const state=driverReactions();
    reactDriver(state,id,brake ? -.24 : .02,27,brake,!brake,.935,actor);
    return state;
  };
  // Aki gives a closed smile, Daichi shows his teeth and Yui stays focused.
  assert.ok(drive(aki).face.y>.4 && drive(aki).face.z<.08);
  assert.ok(drive(daichi).accents.x>drive(aki).accents.x+.13);
  assert.ok(drive(daichi).face.z>drive(ren).face.z+.09);
  assert.ok(drive(yui).face.x>drive(ren).face.x+.2);
  assert.ok(drive(yui,true).accents.y>drive(rei,true).accents.y+.25);
  for (const id of Object.values(ACTORS)) {
    const corner=drive(id,true);
    assert.ok(corner.face.x>.85 && corner.face.z<.08);
    assert.ok(corner.bearing.equals(drive(id,true,-1).bearing));
  }
});

test('the eyes lead the brow, and character differences persist on a straight', () => {
  const resting=at(aki,.5), looking=at(aki,.68), released=at(aki,1.39);
  assert.ok(looking.bearing.y>resting.bearing.y+.1);
  assert.ok(looking.face.w>resting.face.w+.07 && released.face.w<looking.face.w-.1);
  assert.ok(at(toru,.935,24).face.x>at(aki,.935,24).face.x+.15);
  assert.ok(at(yui,.935,24).accents.w>at(ren,.935,24).accents.w+.07);
  assert.ok(at(rei,.935,24).face.w>at(jun,.935,24).face.w+.1);
});

test('shoulders rise on the breath, brace in a turn and settle back into the seat on boost', () => {
  for (const id of Object.values(ACTORS)) {
    const breaths = Array.from({length:128},(_,i)=>at(id,i/24).chest);
    assert.ok(breaths.some(p=>p.y>.003 && p.z>.003));
    assert.ok(breaths.some(p=>p.lengthSq()===0));
    const load = (steer:number,brake:boolean,boost:boolean) => {
      const state=driverReactions();
      reactDriver(state,id,steer,26,brake,boost,1,id);
      return state.chest;
    };
    const left=load(-.7,true,false), right=load(.7,true,false);
    assert.ok(left.x>.006 && left.x===-right.x);
    assert.ok(left.z>.010 && left.length()<.017);
    assert.ok(load(0,false,true).z<at(id,1,26).chest.z-.0039);
  }
});

test('the named cast handles a brake, boost, held shot and replay seek at either frame rate', () => {
  for (const id of Object.values(ACTORS)) {
    const take = (rate: number) => {
      const s = at(id,0);
      for (let i=1;i<=2*rate;i++) {
        reactDriver(s,id,.48,25,i<=rate,i>rate && i<=1.5*rate,i/rate,id);
        for (const key of [...s.face.toArray(),...s.accents.toArray()]) assert.ok(key>=0 && key<=1);
        if (i===rate) assert.ok(s.face.x>.85 && s.face.z<.2);
      }
      const held=s.face.clone();
      reactDriver(s,id,.48,25,false,false,2,id);
      assert.ok(s.face.equals(held));
      return s;
    };
    const a=take(24), b=take(120);
    for (const key of ['face','bearing','accents'] as const) {
      assert.ok(a[key].clone().sub(b[key]).lengthSq()<1e-12);
    }
    assert.ok(a.chest.distanceToSquared(b.chest)<1e-12);
    reactDriver(a,id,0,0,false,false,.935,id);
    const replay=at(id,.935);
    assert.ok(a.face.equals(replay.face) && a.bearing.equals(replay.bearing) && a.accents.equals(replay.accents));
    assert.ok(a.chest.equals(replay.chest));
  }
});
