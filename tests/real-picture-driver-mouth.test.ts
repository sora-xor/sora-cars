import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
import { ACTORS } from '../src/game/three/driver-actors';
import { driverStrands } from '../src/game/three/real/driver-strands';
import { EXPRESSION, MOVE_FACE } from '../src/game/three/real/driver-expression';
import { SEATED_CONTACT } from '../src/game/three/real/omokage';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';

function near(actor:number) {
  return (driverStrands(0,actor).levels[0]!.object as THREE.Mesh).geometry;
}

test('the four upper incisors stay in the opaque draw and have separate, forward-facing crowns', () => {
  const signatures = new Set<string>();
  for (const actor of Object.values(ACTORS)) {
    const shape = near(actor);
    const keys = shape.getAttribute('soraLay'), pos = shape.getAttribute('position'), uv = shape.getAttribute('uv');
    const first = Array.from({length:keys.count},(_,i)=>i).find(i=>keys.getW(i)<-1)!;
    assert.equal(keys.count-first,72);
    assert.equal(shape.groups.length,2);
    assert.equal(shape.groups[0]!.materialIndex,0);
    const triangles = [0,0,0,0], index = shape.index!;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i=0;i<index.count;i+=3) {
      const ids = [index.getX(i),index.getX(i+1),index.getX(i+2)];
      if (Math.max(...ids)<first) continue;
      const tooth = Math.floor((ids[0]!-first)/18);
      assert.ok(i<shape.groups[0]!.count);
      assert.ok(tooth>=0 && ids.every(j=>Math.floor((j-first)/18)===tooth));
      triangles[tooth]!++;
      a.fromBufferAttribute(pos,ids[0]!);
      b.fromBufferAttribute(pos,ids[1]!);
      c.fromBufferAttribute(pos,ids[2]!);
      assert.ok(b.sub(a).cross(c.sub(a)).z>0);
    }
    assert.deepEqual(triangles,[20,20,20,20]);
    const widths:number[] = [];
    for (let i=first;i<keys.count;i+=18) {
      const lateral = (i-first)%36!==0;
      const width = Math.abs(pos.getX(i+15)-pos.getX(i));
      widths.push(width);
      if (lateral) {
        assert.ok(width<widths[widths.length-2]!);
        assert.ok(pos.getZ(i+7)<pos.getZ(i+7-18));
        assert.ok(Math.abs(pos.getX(i)-pos.getX(i-3))<.00035);
      }
      for (let j=i;j<i+18;j++) {
        assert.equal(keys.getW(j),lateral ? -3 : -2);
        assert.ok(Math.abs(a.fromBufferAttribute(keys,j).length()-1)<1e-6);
        assert.ok(a.z>0);
        const u = (pos.getX(j)+.3528)/.025;
        assert.ok(pos.getZ(j)>-.1035-.012*u*u,'enamel in front of the mouth lining');
      }
      for (let j=i;j<i+18;j+=3) {
        assert.equal(uv.getY(j),0);
        assert.ok(pos.getY(j)<pos.getY(j+1) && pos.getY(j+1)<pos.getY(j+2));
        assert.ok(pos.getZ(j)<pos.getZ(j+1),'rounded cutting edge');
      }
    }
    signatures.add(widths.join(','));
  }
  assert.equal(signatures.size,Object.keys(ACTORS).length);
});

test('unnamed seats retain the simple mouth lining', () => {
  const keys = near(-1).getAttribute('soraLay');
  let lining = 0;
  for (let i=0;i<keys.count;i++) {
    assert.ok(keys.getW(i)>=-1);
    if (keys.getW(i)===-1) lining++;
  }
  assert.ok(lining>0);
});

test('the fitted mouth seals all the way to both corners without pinching the lips through one another', async t => {
  // Right-side stations on the seated scan (mm from centre, upper and
  // lower returns). The opposite corner ends 0.18 mm closer to centre.
  const samples = [
    [18.61,73.25,74.31], [19.21,73.23,74.37], [19.67,73.24,74.44],
    [20.01,73.34,74.46], [20.27,73.52,74.48], [20.49,73.74,74.50],
    [20.69,73.98,74.49], [20.86,74.23,74.49],
  ];
  // Run the actual movement shader at rest, isolating contact from
  // the recorded muscle keys. One pixel per station and one row per side.
  const fragment = `#version 300 es
    precision highp float;
    uniform sampler2D soraMuscles, soraActionSheet;
    out vec4 result;
    ${EXPRESSION.replace('varying vec3 soraShift;', 'vec3 soraShift;')}
    ${SEATED_CONTACT}
    float height(vec2 mm) {
      vec3 soraPart=vec3(0.,0.,-.10);
      vec4 soraFibre=vec4(0.), soraSeatFrame=vec4(1.);
      float soraActor=0.;
      bool soraSculptSkin=true;
      vec3 transformed=vec3(0.);
      ${MOVE_FACE}
      return mm.y/.83-1000.*transformed.y;
    }
    void main() {
      const vec3 scan[] = vec3[](${samples.map(v=>'vec3('+v.join(',')+')').join(',')});
      vec3 p=scan[int(gl_FragCoord.x)];
      float x=gl_FragCoord.y<1.?p.x:.18-p.x;
      float top=height(vec2(x,p.y)), bottom=height(vec2(x,p.z));
      result=vec4(.5+.25*(bottom-top),0.,0.,1.);
    }`;
  const browser = await launchChromium({headless:true});
  t.after(()=>browser.close());
  const gaps = await (await browser.newPage()).evaluate(({fragment,width})=>{
    const canvas = document.createElement('canvas');
    canvas.width=width; canvas.height=2;
    const gl = canvas.getContext('webgl2',{antialias:false})!;
    const program = gl.createProgram()!;
    const vertex = `#version 300 es
      void main() { gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.); }`;
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
    gl.useProgram(program);
    gl.uniform1f(gl.getUniformLocation(program,'soraMusclesReady'),1);
    gl.drawArrays(gl.TRIANGLES,0,3);
    const rgba = new Uint8Array(8*width);
    gl.readPixels(0,0,width,2,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    if (gl.getError()!==gl.NO_ERROR) throw Error('Unable to measure lip contact');
    return Array.from({length:width*2},(_,i)=>4*rgba[i*4]!/255-2);
  },{fragment,width:samples.length});
  for (const [i,gap] of gaps.entries()) {
    assert.ok(gap>-.2 && gap<.36,`station ${i} has a gap of ${gap} mm`);
  }
});
