import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { EYE_FIT } from '../src/game/three/real/driver-likeness';
import { LID_SURFACE, ORBIT_LIGHT } from '../src/game/three/real/driver-lids';

// Unroll the lid ribbon and compare its light against the return used
// by the underlying socket, independently of optional skin textures.
const fragment = /* glsl */ `#version 300 es
precision highp float;
#define SORA_SEATED_CAST
uniform sampler2D soraDermis, soraLake;
uniform float soraLakeReady, soraDermisReady, lid, blink;
uniform float skinPixel, actor;
const vec4 skinEyes[4] = vec4[4](vec4(0.),vec4(0.),vec4(0.),vec4(0.));
const float soraSlot=0., soraActor=0.;
float driverClosure(){return blink;}
float cheekSquint(){return 0.;}
vec3 skinDetail(vec3 c,vec2 p,float s,float f,float a,float e,out float grain){grain=0.;return c;}
${EYE_FIT}
${ORBIT_LIGHT}
out vec4 result;
void main() {
  if (skinPixel>0.) {
    SkinFinish study=skinFinish(gl_FragCoord.xy*.058+vec2(31.,-28.),actor,skinPixel);
    result=vec4(.5+study.normalXY,study.film,study.coverage);
    return;
  }
  vec3 vMargin=vec3(gl_FragCoord.x*.1-10.15,gl_FragCoord.y/64.,lid);
  vec3 soraPart=vec3(-.35277+.03152+vMargin.x*.001,1.0858,-.12);
  vec3 vViewPosition=vec3(0.,0.,1.), soraEnamel=vec3(1.);
  mat4 viewMatrix=mat4(1.), soraCabinFrame=mat4(1.);
  vec4 soraLook=vec4(1.,0.,0.,blink);
  float night=0.;
  vec3 street=vec3(0.), incident=vec3(.52), dash=vec3(0.);
  result=vec4(1.);
  ${LID_SURFACE.replaceAll('gl_FragColor','result')}
  result.rgb=abs(result.rgb-rimReturn(lid,vMargin.x,0.,night,street));
}`;

test('the wet lid and lash bed meet the cheek, and only resolved skin carries pore normals', async t => {
  const url = new URL('../public/assets/models/kinu/dermis.png',import.meta.url);
  const image = 'data:image/png;base64,'+(await readFile(url)).toString('base64');
  const browser = await launchChromium({headless:true,args:['--use-angle=swiftshader']});
  t.after(()=>browser.close());
  const page = await browser.newPage();
  const {samples,patches} = await page.evaluate(async ({code,image}) => {
    const canvas=document.createElement('canvas');
    canvas.width=224; canvas.height=64;
    const gl=canvas.getContext('webgl2',{antialias:false})!;
    const program=gl.createProgram()!;
    const vertex=`#version 300 es
      void main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.);}`;
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,code]] as const) {
      const shader=gl.createShader(type)!;
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
    gl.useProgram(program);
    gl.disable(gl.DITHER);
    const pixels=new Uint8Array(canvas.width*canvas.height*4);
    const output=[];
    for (const lid of [0,1]) for (const blink of [.1,.6,1]) {
      gl.uniform1f(gl.getUniformLocation(program,'lid'),lid);
      gl.uniform1f(gl.getUniformLocation(program,'blink'),blink);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      if (gl.getError()!==gl.NO_ERROR) throw Error('Lid margin draw failed');
      let corners=0, cheek=0, bed=0;
      for(let y=0;y<64;y++) for(let x=0;x<224;x++) {
        const i=(224*y+x)*4;
        const delta=Math.max(pixels[i]!,pixels[i+1]!,pixels[i+2]!);
        if (x===0 || x===223) corners=Math.max(corners,delta);
        if (x>70 && x<150 && !lid && y>=22) cheek=Math.max(cheek,delta);
        if (x>70 && x<150 && y<10) bed=Math.max(bed,delta);
      }
      output.push({corners,cheek,bed});
    }
    // Sample a small patch of the actual linear atlas at three footprints.
    const img=new Image();
    img.src=image;
    await img.decode();
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1f(gl.getUniformLocation(program,'soraSurfaceReady'),1);
    const patches=[];
    for (const pixel of [.058,.35,.86]) for (let actor=0;actor<8;actor++) {
      gl.uniform1f(gl.getUniformLocation(program,'skinPixel'),pixel);
      gl.uniform1f(gl.getUniformLocation(program,'actor'),actor);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      if (gl.getError()!==gl.NO_ERROR) throw Error('Skin finish draw failed');
      let x=0,y=0,lo=255,hi=0;
      for (let i=0;i<pixels.length;i+=4) {
        x=Math.max(x,Math.abs(pixels[i]!-127.5));
        y=Math.max(y,Math.abs(pixels[i+1]!-127.5));
        lo=Math.min(lo,pixels[i+2]!);
        hi=Math.max(hi,pixels[i+2]!);
      }
      patches.push({actor,pixel,x,y,lo,hi});
    }
    return {samples:output,patches};
  },{code:fragment,image});
  for (const sample of samples) {
    assert.ok(sample.corners<=1 && sample.cheek<=1,JSON.stringify(samples));
    assert.ok(sample.bed>5,JSON.stringify(samples));
  }
  for (const p of patches) {
    if (p.pixel<.1) assert.ok(Math.min(p.x,p.y)>12 && Math.max(p.x,p.y)<115,JSON.stringify(p));
    else assert.ok(Math.max(p.x,p.y)<=.5,JSON.stringify(p));
    if (p.pixel<.83) assert.ok(p.hi-p.lo>40,JSON.stringify(p));
    else assert.equal(p.hi,0);
  }
});
