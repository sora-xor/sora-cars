import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { illustratedPart } from '../src/game/three/real/car-enamel';
import { DRIVER_EYES } from '../src/game/three/real/driver-eyes';
import { EYE_FIT } from '../src/game/three/real/driver-likeness';
import folds from '../src/game/three/real/suiren.generated.json';

test('only the two wet surfaces use the lacrimal map and both have an unloaded fallback', () => {
  for (const part of ['eyes','lids','portrait','locks'] as const) {
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
    illustratedPart(part).compile(shader);
    if (part === 'eyes' || part === 'lids') {
      assert.equal(shader.uniforms.soraLakeReady!.value,0);
      const map = shader.uniforms.soraLake!.value as THREE.Texture;
      assert.equal(map.colorSpace,THREE.NoColorSpace);
      assert.match(shader.fragmentShader,/if \(soraLakeReady\s*>/);
    } else assert.equal(shader.uniforms.soraLake,undefined);
    if (part === 'lids' || part === 'portrait') {
      assert.equal(shader.uniforms.soraSurfaceReady!.value,0);
      assert.equal(shader.uniforms.soraSurface!.value.wrapS,THREE.RepeatWrapping);
    } else assert.equal(shader.uniforms.soraSurface,undefined);
  }
});

// Use the production corneal fragment on a 24 × 12 mm sheet. Keep the
// head still and move the camera so a fixed painted highlight would fail.
const fragment = /* glsl */ `#version 300 es
precision highp float;
${EYE_FIT}
uniform sampler2D soraLake, soraIris;
uniform float soraLakeReady, soraIrisReady;
uniform vec4 soraLook, layerStreetLights[4];
uniform float yaw;
out vec4 outputPixel;
float driverClosure(){return mix(.115,1.,soraLook.w);}
float cheekSquint(){return 0.;}
vec2 driverTurn(vec2 v){return v;}
vec3 tiltHead(vec3 v){return v;}
vec3 skinDetail(vec3 c,vec2 p,float slot,float px,float f,float e,out float grain){grain=0.;return c;}
void main() {
  vec2 mm=gl_FragCoord.xy/24.-vec2(12.,4.);
  vec3 soraPart=vec3(-.35277+.03152+mm.x*.001,1.0858+mm.y*.001,-.12);
  vec3 vViewPosition=vec3(yaw,0.,1.),cameraPosition=vec3(0.),soraEnamel=vec3(.43);
  vec4 soraBearing=vec4(0.);
  mat4 viewMatrix=mat4(1.),soraCabinFrame=mat4(1.);
  float night=0.,soraSlot=0.;
  vec3 street=vec3(0.),layerStreetColour=vec3(0.),incident=vec3(.52),dash=vec3(0.);
  outputPixel=vec4(1.);
  ${DRIVER_EYES.replaceAll('gl_FragColor','outputPixel')}
}`;

test('the pooled tear stays in the corner, corneal highlights track the lens and a closed eye covers both', async t => {
  const bytes = await readFile(new URL('../public/assets/models/urumi/lake.png',import.meta.url));
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[512,512]);
  const browser = await launchChromium({headless:true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  // Compare against the actual open lower margin at resting tension.
  // It turns up past the eye line at the outer corner.
  const rail = Array.from({length:folds.columns}, (_,i) => {
    const at = (folds.columns*3+i)*folds.stations.length*5;
    return (folds.rows[at]!+.115*folds.rows[at+2]!)*.01;
  });
  const result = await page.evaluate(async ({fragment, url, rail}) => {
    const source = new Image();
    source.src = url;
    await source.decode();
    const canvas = document.createElement('canvas');
    canvas.width=576; canvas.height=288;
    const gl = canvas.getContext('webgl2',{antialias:false})!;
    const program = gl.createProgram()!;
    const vertex = `#version 300 es
      void main() { gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.); }`;
    for (const [type, code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const) {
      const shader=gl.createShader(type)!;
      gl.shaderSource(shader,code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
    gl.useProgram(program);
    gl.disable(gl.DITHER);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    gl.generateMipmap(gl.TEXTURE_2D);
    const images=[];
    for (const [close,yaw,ready] of [[0,0,1],[0,.29,1],[0,0,0],[1,0,1],[1,0,0]] as const) {
      gl.uniform4f(gl.getUniformLocation(program,'soraLook'),1,0,0,close);
      gl.uniform1f(gl.getUniformLocation(program,'yaw'),yaw);
      gl.uniform1f(gl.getUniformLocation(program,'soraLakeReady'),ready);
      gl.drawArrays(gl.TRIANGLES,0,3);
      const pixels=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      if (gl.getError()!==gl.NO_ERROR) throw Error('Invalid driver eye pass');
      images.push(pixels);
    }
    const [open,turned,bare,shut,dry]=images as [Uint8Array,Uint8Array,Uint8Array,Uint8Array,Uint8Array];
    let corner=0, film=0, stray=0, closed=0;
    const spots=[open,turned,shut].map(buffer=>{
      let x=0, count=0;
      for (let i=0;i<buffer.length;i+=4) {
        if (buffer[i+2]! < 225) continue;
        x += i/4%canvas.width;
        count++;
      }
      return {x:x/Math.max(1,count),count};
    });
    for (let i=0;i<open.length;i+=4) {
      const x=(i/4%canvas.width+.5)/24-12, y=(Math.floor(i/4/canvas.width)+.5)/24-4;
      closed+=Math.abs(shut[i]!-dry[i]!);
      if (Math.abs(open[i]!-bare[i]!)<=1) continue;
      const column=Math.max(0,(x+10.12)*(rail.length-1)/22.32);
      const j=Math.floor(column);
      const margin=rail[j]!+(column-j)*(rail[j+1]!-rail[j]!);
      if (x< -6) corner++;
      else if (Math.abs(y-margin)<.35) film++;
      else stray++;
    }
    return {spots,corner,film,stray,closed};
  },{fragment,rail,url:'data:image/png;base64,'+bytes.toString('base64')});
  const [front,side,shut]=result.spots;
  assert.ok(front!.count>0 && side!.count>0 && side!.x>front!.x+12,JSON.stringify(result));
  assert.ok(result.corner>200 && result.film>50,JSON.stringify(result));
  assert.equal(result.stray,0);
  assert.equal(result.closed+shut!.count,0);
});
