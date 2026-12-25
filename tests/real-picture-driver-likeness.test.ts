import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import pngjs from 'pngjs';
import * as THREE from 'three';
import { ACTORS } from '../src/game/three/driver-actors';
import { driverAccessories, spectacleLenses } from '../src/game/three/real/driver-accessories';
import { arches, browHeight } from '../src/game/three/real/driver-brows';
import { driverReactions, reactDriver } from '../src/game/three/real/driver-expression';
import { driverRegistration } from '../src/game/three/real/driver-finish';
import { build, likeness } from '../src/game/three/real/driver-likeness';
import { dressDriver } from '../src/game/three/real/driver-seat';
import { driverStrands } from '../src/game/three/real/driver-strands';

test('each speaker has a front-on pigment cell and a separate jaw, nose and mouth fit', () => {
  const asset = (f:string) => readFileSync(new URL('../public/assets/models/yakugara/'+f, import.meta.url));
  const photo = asset('cast.webp');
  assert.equal(photo.toString('ascii',12,16),'VP8 ');
  assert.equal(photo.readUInt16LE(26),1774);
  assert.equal(photo.readUInt16LE(28),887);
  const shapes = asset('sculpt.png');
  assert.equal(shapes.readUInt32BE(16),768);
  assert.equal(shapes.readUInt32BE(20),352);
  const data = inflateSync(shapes.subarray(41,41+shapes.readUInt32BE(33)));
  const signatures = new Set<string>();
  const jaws: number[] = [];
  for (const id of Object.values(ACTORS)) {
    const [cx,cy,span,lip] = likeness[id];
    // Include the full allowed excursion of the projected texture.
    for (const x of [cx-150,cx+150]) for (const y of [cy-133,cy+212]) {
      assert.equal(Math.floor(x/443.5) + 4*Math.floor(y/443.5),id);
    }
    assert.ok(lip>span && lip<1.24*span);
    const offset = (x:number,y:number) => {
      const at = (176*(id>>2)+32+y)*3073+1+4*(192*(id%4)+96+x);
      return [...data.subarray(at,at+3)].map(k=>k-128);
    };
    assert.deepEqual(offset(31,0),[0,0,0]);
    assert.deepEqual(offset(-31,0),[0,0,0]);
    // The three vertical landmarks move independently. Check the baked
    // surface for a foldover along the nose, lips and point of the chin.
    for (const x of [-20,0,20]) {
      let last = 0;
      for (let y=1; y<139; y++) {
        const down = y-offset(x,y)[1]!/8;
        assert.ok(down>last,`reversed profile on driver ${id} at ${x}, ${y}`);
        last = down;
      }
    }
    jaws[id] = 108-offset(0,108)[1]!/8;
    signatures.add(JSON.stringify([offset(53,77),offset(2,35),offset(18,73)]));
  }
  assert.equal(signatures.size,8);
  assert.equal(new Set(jaws).size,8);
  assert.ok(jaws[ACTORS.aki]!+10<jaws[ACTORS.toru]!);
  assert.ok(jaws[ACTORS.yui]!<jaws[ACTORS.rei]! && jaws[ACTORS.mei]!<jaws[ACTORS.jun]!);
});

test('the nose leads the upper lip in profile and the sampled face never folds back on itself', () => {
  const field = pngjs.PNG.sync.read(readFileSync('public/assets/models/yakugara/sculpt.png'));
  for (const id of Object.values(ACTORS)) {
    const base = 4*(192*(id%4)+176*(id>>2)*field.width);
    const row = 4*field.width, bytes = field.data;
    // Midline points from the production scan, in millimetres behind
    // the seat origin. Both are inside the full-strength depth range.
    const depth = (y:number, original:number) =>
      original-(bytes[base+(32+y)*row+96*4+2]!-128)/8;
    const lead = depth(66,88.91)-depth(34,89.9);
    assert.ok(lead>6 && lead<14,`driver ${id}, tip to upper lip ${lead} mm`);

    // The determinant of a bilinear warp reaches its minimum at a
    // cell corner. Check all four corners after byte quantisation.
    // Y increases down the texture and displacement points upwards.
    let smallest = Infinity;
    for (let y=0; y<175; y++) for (let x=0; x<191; x++) {
      const first = base+y*row+x*4;
      for (let j=0;j<2;j++) for (let i=0;i<2;i++) {
        const h=first+j*row, v=first+i*4;
        const dx=8+bytes[h+4]!-bytes[h]!, dy=bytes[h+1]!-bytes[h+5]!;
        const ex=bytes[v+row]!-bytes[v]!, ey=8+bytes[v+1]!-bytes[v+row+1]!;
        smallest=Math.min(smallest,dx*ey-dy*ex);
      }
    }
    assert.ok(smallest>0,`driver ${id}, minimum projected cell area ${smallest/64}`);
  }
});

test('sunlight through each groom follows its part and leaves the bridge clear', () => {
  const field = pngjs.PNG.sync.read(readFileSync('public/assets/models/yakugara/shade.png'));
  assert.deepEqual([field.width,field.height],[704,304]);
  const front = (id:number,x:number,y:number) =>
    field.data[4*((152*(id>>2)+88+y)*704+176*(id%4)+88+x)]!;
  for (const id of Object.values(ACTORS)) {
    assert.ok(front(id,0,30)<16);
    assert.ok(front(id,40,-35)>80);
  }
  for (const id of [ACTORS.aki,ACTORS.mei,ACTORS.daichi,ACTORS.yui]) assert.ok(front(id,0,-30)>160);
  for (const id of [ACTORS.ren,ACTORS.jun,ACTORS.rei]) assert.ok(front(id,0,-30)<85);
});

test('the two windows light opposite cheeks and the chin turns out of the sky', () => {
  const field = pngjs.PNG.sync.read(readFileSync('public/assets/models/yakugara/planes.png'));
  assert.deepEqual([field.width,field.height],[640,352]);
  for (const id of Object.values(ACTORS)) {
    const light = (x:number,y:number,channel:number) => {
      const u=160*(id%4)+80+x, v=176*(id>>2)+44+y;
      return field.data[4*(v*field.width+u)+channel]!;
    };
    assert.ok(light(-38,30,0)>light(-38,30,1)+25);
    assert.ok(light(38,30,1)>light(38,30,0)+25);
    assert.ok(light(38,30,2)>light(0,108,2)+60);
    assert.equal(light(0,38,3),255);
  }
});

test('each swept lock keeps its own light across the diagonal and the elastic has none', () => {
  const map = pngjs.PNG.sync.read(readFileSync('public/assets/models/yakugara/locks.png'));
  assert.deepEqual([map.width,map.height],[512,512]);
  for (const actor of Object.values(ACTORS)) {
    const cut = (driverStrands(0,actor).levels[0]!.object as THREE.Mesh).geometry;
    const ids = cut.getAttribute('soraTravel'), lay = cut.getAttribute('soraLay');
    const rails = cut.getAttribute('soraLash');
    let count = 0;
    for (let i=0;i<lay.count && lay.getW(i)<3.5;i++) {
      if (rails.getW(i)===0) {
        assert.equal(ids.getX(i),0);
        continue;
      }
      if (i%3===0 && rails.getZ(i)===0) count++;
      assert.equal(Math.round(ids.getX(i)*255),count);
    }
    assert.ok(count>100 && count<=128);
    let sky = 0, hidden = 0;
    for (let lock=0;lock<128;lock++) {
      const u = (lock%64)*8, v = actor*64+32*(lock>>6);
      for (let y=v;y<v+32;y++) for (let x=u;x<u+8;x++) {
        const value=map.data[4*(map.width*y+x)+2]!;
        if (lock>=count) assert.equal(value,0);
        else if (value>203) sky++;
        else if (value<24) hidden++;
      }
    }
    assert.ok(sky>250 && hidden>250);
  }
});

test('both curved lenses cover the iris without reversing the front face', () => {
  const mesh = new THREE.Mesh(spectacleLenses(),new THREE.MeshBasicMaterial());
  for (const side of [-1,1]) {
    const depth = (x:number) => {
      const from=new THREE.Vector3(-.3528+x*side*.001,1.0841,.01);
      const hits=new THREE.Raycaster(from,new THREE.Vector3(0,0,-1)).intersectObject(mesh);
      assert.ok(hits.length && hits[0]!.uv!.x>1.5);
      return hits[0]!.distance;
    };
    assert.ok(depth(31.52)+.001 < .5*(depth(12)+depth(55)));
  }
});

test('switching a reused seat changes both cuts, accessories and all compiled surfaces without recasting neighbours', () => {
  const seat = () => {
    const group = new THREE.Group();
    for (const name of ['face','high-poly','casualsuit01']) {
      const m=new THREE.MeshStandardMaterial();
      m.name=name;
      group.add(new THREE.Mesh(new THREE.BufferGeometry(),m));
    }
    const shader = new Map<string, THREE.WebGLProgramParametersWithUniforms>();
    const rig = dressDriver(group, 2, new THREE.Matrix4(), undefined, {value:1}, (m,_,program) => {
      const stage = { uniforms: {}, fragmentShader:THREE.ShaderLib.standard.fragmentShader, vertexShader:THREE.ShaderLib.standard.vertexShader } as THREE.WebGLProgramParametersWithUniforms;
      program!.compile(stage);
      shader.set(m.name,stage);
    },true);
    return { rig,group,shader };
  };
  const {rig,shader,group} = seat();
  const other = seat();
  const face = shader.get('face')!.uniforms;
  const comb = shader.get('Swept hair')!.uniforms;
  const lockLight = () => comb.soraLockSheet!.value;
  const planes = () => face.soraPlanes!.value;
  assert.equal(lockLight(),null);
  assert.equal(planes(),null);
  const shade = () => face.soraShadeSheet!.value;
  assert.equal(shade(),null);
  const generic = face.soraCastSheet!.value;
  const hair = group.getObjectByName('Manazashi') as THREE.LOD;
  const original = hair.levels.map(l=>(l.object as THREE.Mesh).geometry);
  rig.setDriver(ACTORS.rei);
  const near = hair.levels[0]!.object as THREE.Mesh;
  const far = hair.levels[1]!.object as THREE.Mesh;
  const materials = near.material as THREE.MeshStandardMaterial[];
  assert.equal(materials.length,2);
  assert.equal(materials[0],far.material);
  assert.equal(materials[1]!.defines?.SORA_FILAMENT,1);
  assert.ok(materials[1]!.transparent && !materials[1]!.depthWrite && materials[1]!.forceSinglePass);
  assert.equal(materials[1]!.blendSrcAlpha,THREE.ZeroFactor);
  assert.equal(materials[1]!.blendDstAlpha,THREE.OneFactor);
  assert.equal(shader.get('Driver filaments')!.uniforms.soraLockSheet!.value,lockLight());
  assert.ok(lockLight() instanceof THREE.Texture);
  assert.ok(planes() instanceof THREE.Texture);
  assert.equal(other.shader.get('Swept hair')!.uniforms.soraLockSheet!.value,null);
  const specs = group.getObjectByName('Driver accessories') as THREE.Mesh;
  const lens = group.getObjectByName('Spectacle lenses') as THREE.Mesh<THREE.BufferGeometry,THREE.Material>;
  assert.equal(lens.geometry,spectacleLenses());
  assert.ok(lens.visible && lens.material.transparent && !lens.material.depthWrite);
  assert.equal(lens.material.blendSrcAlpha,THREE.ZeroFactor);
  assert.equal(lens.material.blendDstAlpha,THREE.OneFactor);
  assert.ok(shade() instanceof THREE.Texture);
  assert.equal(specs.geometry,driverAccessories(ACTORS.rei));
  assert.notEqual(face.soraCastSheet!.value,generic);
  assert.equal(face.soraSculptSlot!.value,ACTORS.rei);
  assert.deepEqual(face.soraArch!.value.toArray(),arches[ACTORS.rei]);
  assert.deepEqual(face.soraFit!.value.toArray(),build[ACTORS.rei]);
  for (const surface of shader.values()) assert.equal(surface.uniforms.soraActor!.value,ACTORS.rei);
  assert.equal(other.shader.get('face')!.uniforms.soraActor!.value,-1);
  const expected = driverStrands(5,ACTORS.rei);
  hair.levels.forEach(({object}, i) => assert.equal((object as THREE.Mesh).geometry,(expected.levels[i]!.object as THREE.Mesh).geometry));
  const count=rig.materials.size;
  for (const id of [ACTORS.rei,ACTORS.aki,ACTORS.daichi,ACTORS.daichi]) rig.setDriver(id);
  assert.equal(rig.materials.size,count);
  assert.equal(specs.geometry,driverAccessories(ACTORS.daichi));
  assert.equal(lens.visible,false);
  assert.equal(specs.visible,true);
  rig.setDriver(-1);
  assert.equal(near.material,far.material);
  assert.equal(specs.visible,false);
  assert.equal(shade(),null);
  assert.equal(face.soraShadeReady!.value,0);
  assert.equal(lockLight(),null);
  assert.equal(comb.soraLockReady!.value,0);
  assert.equal(planes(),null);
  assert.equal(face.soraPlanesReady!.value,0);
  assert.deepEqual(face.soraArch!.value.toArray(),[0,0,0,0]);
  assert.deepEqual(face.soraFit!.value.toArray(),[1,1,0]);
  assert.equal(face.soraCastSheet!.value instanceof THREE.Texture,true);
  assert.deepEqual(face.soraCast!.value.toArray(),driverRegistration(2));
  hair.levels.forEach(({object},i)=>assert.equal((object as THREE.Mesh).geometry,original[i]));
  for (const surface of shader.values()) assert.equal(surface.uniforms.soraActor!.value,-1);
});

test('only fine hairs use fractional coverage, leaving the mouth and locks opaque', () => {
  for (const id of Object.values(ACTORS)) {
    const [near,far] = driverStrands(0,id).levels.map(l=>(l.object as THREE.Mesh).geometry);
    assert.equal(far!.groups.length,0);
    const g=near!, index=g.index!, lay=g.getAttribute('soraLay');
    assert.equal(g.groups.length,2);
    let total=0, teeth=0;
    for (const group of g.groups) {
      assert.equal(group.start,total);
      assert.equal(group.count%3,0);
      for (let i=0;i<group.count;i++) {
        const lane=lay.getW(index.getX(total+i));
        assert.equal(lane>3.5,group.materialIndex===1);
        if (lane<0) teeth++;
      }
      total+=group.count;
    }
    assert.equal(total,index.count);
    assert.ok(teeth>0);
  }
});

test('the close brow hairs follow the speaker’s arch on both sides of the face', () => {
  for (const id of Object.values(ACTORS)) {
    const geometry = (driverStrands(0,id).levels[0]!.object as THREE.Mesh).geometry;
    const position = geometry.getAttribute('position');
    const kind = geometry.getAttribute('soraLay');
    for (const side of [-1,1]) {
      let count=0, distance=0;
      for (let i=0;i<position.count;i+=2) {
        if (kind.getW(i)!==5) continue;
        const x=(position.getX(i)+.3528)*1000;
        if (x*side<12 || x*side>54) continue;
        const y=(position.getY(i)-1.0858)*1000;
        distance+=Math.abs(browHeight(id,x)-y);
        count++;
      }
      assert.ok(count>200 && distance/count<2.5,`${id} side ${side} mean error ${distance/count} mm`);
    }
  }
});

test('resting head tilts fade out on the road and return after a replay seek', () => {
  const postures = new Set<number>();
  for (const id of Object.values(ACTORS)) {
    const state = driverReactions();
    reactDriver(state,id,0,0,false,false,.935,id);
    const pose = state.bearing.clone();
    postures.add(pose.w);
    const moving = driverReactions();
    reactDriver(moving,id,.4,26,true,false,3.8);
    reactDriver(state,id,.4,26,true,false,3.8,id);
    assert.ok(state.bearing.equals(moving.bearing));
    reactDriver(state,id,0,0,false,false,.935,id);
    assert.ok(state.bearing.equals(pose));
  }
  assert.equal(postures.size,8);
});

test('Ren and Daichi lead a resting grin with the cheeks and relax the jaw as the car moves', () => {
  for (const actor of [ACTORS.ren,ACTORS.daichi]) {
    const at = (time:number, speed=0) => {
      const state=driverReactions();
      reactDriver(state,actor,0,speed,false,false,time,actor);
      return state;
    };
    const start=at(.03), lead=at(.45), grin=at(.935), moving=at(.935,25);
    assert.ok(lead.face.y>start.face.y && lead.accents.x>start.accents.x);
    assert.ok(grin.face.z>lead.face.z+.35);
    assert.ok(grin.face.y>moving.face.y+.25 && grin.face.z>moving.face.z+.35);
    // At the peak of a grin the corners can rise 7 mm and move
    // outside the original 50 mm wide mouth opening on either side.
    const mesh=driverStrands(0,actor).levels[0]!.object as THREE.Mesh;
    const kind=mesh.geometry.getAttribute('soraLay');
    for (const side of [-1,1]) {
      const from=new THREE.Vector3(-.3528+side*.029,1.021,0);
      const ray=new THREE.Raycaster(from,new THREE.Vector3(0,0,-1),0,.14);
      assert.ok(ray.intersectObject(mesh).some(hit=>kind.getW(hit.face!.a)<-.5));
    }
  }
});

test('the red wrap and wire rims stay clear of the driving eye line', () => {
  for (const id of Object.values(ACTORS)) {
    const g = driverAccessories(id);
    if (!g) continue;
    assert.equal(g,driverAccessories(id));
    const p = g.getAttribute('position');
    assert.equal(p.count,g.getAttribute('color').count);
    for (let i=0;i<p.count;i++) {
      const x=Math.abs(p.getX(i)+.3528), y=p.getY(i);
      assert.ok(Number.isFinite(x+y+p.getZ(i)));
      if (id===ACTORS.daichi && p.getZ(i)>-.14) assert.ok(y>1.103);
      if (id===ACTORS.rei && x>.016 && x<.048) assert.ok(Math.abs(y-1.0858)>.009);
    }
  }
});

test('cast expressions stay with the driver through a replay cut and allow a full braking reaction', () => {
  function evaluate(actor: number, time: number, state = driverReactions()) {
    reactDriver(state, actor, 0, 0, false, false, time, actor);
    return state;
  }
  for (const id of Object.values(ACTORS)) {
    const state = evaluate(id, 1.1);
    const rest = state.face.clone();
    for (let i=0;i<120;i++) {
      reactDriver(state,id,.46,28,true,false,1.2+i/60,id);
      assert.ok(state.face.toArray().every(x=>x>=0 && x<=1));
    }
    assert.ok(state.face.x>.85 && state.face.z<.2);
    evaluate(id,1.1,state);
    assert.ok(rest.equals(state.face));
  }
  const light = [ACTORS.ren,ACTORS.daichi].map(id=>evaluate(id,.17).face.y);
  const serious = [ACTORS.yui,ACTORS.toru].map(id=>evaluate(id,.17).face.y);
  assert.ok(Math.min(...light)>Math.max(...serious));
});
