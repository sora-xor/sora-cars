import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { ACTORS } from '../src/game/three/driver-actors';
import { DRIVER_EYES } from '../src/game/three/real/driver-eyes';
import { CABIN_LIGHT_GLSL } from '../src/game/three/real/cabin-light';
import { EYE_FIT, eyelids, likeness } from '../src/game/three/real/driver-likeness';

// Hold incident light constant and omit the separate tear map to
// distinguish iris structure, corneal reflections and pupil dilation.
const fragment = /* glsl */ `#version 300 es
precision highp float;
#define STANDARD
#define SORA_SEATED_CAST
${CABIN_LIGHT_GLSL}
uniform sampler2D soraLake, soraIris;
uniform float soraLakeReady, soraIrisReady, soraActor, yaw, night;
uniform vec4 soraLook, layerStreetLights[4], soraFeatures;
${EYE_FIT}
out vec4 outputPixel;
float driverClosure(){return mix(.115,1.,soraLook.w);}
float cheekSquint(){return 0.;}
vec2 driverTurn(vec2 v){return v;}
vec3 tiltHead(vec3 v){return v;}
vec3 skinDetail(vec3 c,vec2 p,float slot,float px,float f,float e,out float grain){grain=0.;return c;}
void main() {
  vec2 mm=gl_FragCoord.xy/16.-vec2(12.,4.);
  vec3 soraPart=vec3(-.35277+.03152+mm.x*.001,1.0858+mm.y*.001,-.12);
  vec3 p=soraPart;
  cabinBlock=vec3(0.);
  vec3 vViewPosition=vec3(yaw,0.,1.),cameraPosition=vec3(0.),soraEnamel=vec3(.43);
  vec4 soraBearing=vec4(0.);
  mat4 viewMatrix=mat4(1.),soraCabinFrame=mat4(1.);
  float soraSlot=max(0.,soraActor);
  vec3 street=vec3(0.),layerStreetColour=vec3(0.),incident=vec3(.52),dash=vec3(0.);
  outputPixel=vec4(1.);
  ${DRIVER_EYES.replaceAll('gl_FragColor','outputPixel')}
}`;

test('cast irises hold their pigment while the cabin reflection follows the lens and eyelid', async t => {
  const browser = await launchChromium({headless:true,args:['--use-angle=swiftshader']});
  t.after(() => browser.close());
  const page = await browser.newPage();
  const iris = await readFile(new URL('../public/assets/models/shizuku/iris.png',import.meta.url));
  const result = await page.evaluate(async ({fragment, roles, lids, actors, url}) => {
    const canvas=document.createElement('canvas');
    canvas.width=384; canvas.height=192;
    const gl=canvas.getContext('webgl2',{antialias:false})!;
    const program=gl.createProgram()!;
    const vertex=`#version 300 es
      void main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.);}`;
    for (const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const) {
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
    const source = new Image();
    source.src = url;
    await source.decode();
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    gl.generateMipmap(gl.TEXTURE_2D);
    const pixels=new Uint8Array(canvas.width*canvas.height*4);
    const aki=actors.aki;
    // Actor, camera yaw, night, closure and iris map (0 absent, 1 loaded, 2 masked).
    gl.uniform4f(gl.getUniformLocation(program,'cabinSill'),.72,.79,.86,-1.6);
    gl.uniform4f(gl.getUniformLocation(program,'cabinDeck'),.76,-1.1,.76,.82);
    gl.uniform4f(gl.getUniformLocation(program,'cabinSeat'),.35,-.46,-.51,0);
    gl.uniform3f(gl.getUniformLocation(program,'cabinFlux[4]'),.56,.02,.01);
    const poses=[...roles.map((_,id)=>[id]),[aki,.29],[aki,0,0,1],[aki,0,1],[-1],
      [aki,0,0,0,1],[aki,0,1,0,1],[aki,0,0,1,1],[aki,0,0,.62,1],
      [aki,0,0,0,1,-2],[aki,0,0,0,1,2],[aki,0,0,0,1,2,1],[aki,0,0,0,2]];
    const frames=poses.map(([id,yaw=0,night=0,closed=0,map=0,shopX=0,blocked=0]) => {
      if (map===2) {
        // Aki's visible fibres below the catchlight sample the central
        // columns. Darken only the left sector seen through them, leaving
        // the surface sample unchanged, to isolate the second layer.
        const width=Math.floor(.3*source.width);
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,width,source.height,gl.RGBA,gl.UNSIGNED_BYTE,
          new Uint8Array(width*source.height*4));
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      gl.uniform1f(gl.getUniformLocation(program,'soraIrisReady'),map ? 1 : 0);
      gl.uniform1f(gl.getUniformLocation(program,'soraActor'),id);
      gl.uniform4fv(gl.getUniformLocation(program,'soraFeatures'),roles[id] ?? [1,1,0,0]);
      gl.uniform4fv(gl.getUniformLocation(program,'soraLidArc'),lids[id] ?? [0,0,1.4,1]);
      gl.uniform4f(gl.getUniformLocation(program,'soraLook'),1,0,0,closed);
      gl.uniform1f(gl.getUniformLocation(program,'night'),night);
      gl.uniform1f(gl.getUniformLocation(program,'yaw'),yaw);
      gl.uniform4f(gl.getUniformLocation(program,'cabinOwner'),0,0,0,1);
      gl.uniform4f(gl.getUniformLocation(program,'cabinRoof'),.57,blocked ? .94 : 1.28,.2,-.95);
      gl.uniform4f(gl.getUniformLocation(program,'cabinSource[4]'),shopX,1.1,6,shopX===0 ? 0 : 1);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      if (gl.getError()!==gl.NO_ERROR) throw Error('Invalid corneal pass');
      let spots=0, totalX=0, brown=0, samples=0, belt=0, beltSamples=0;
      for (let i=0;i<pixels.length;i+=4) {
        const x=(i/4%canvas.width+.5)/16-12, y=(Math.floor(i/4/canvas.width)+.5)/16-4;
        if (pixels[i+2]!>204) { spots++; totalX+=x; }
        // Sample below the reflected sky, between the pupil and limbus.
        if (x>3.45 && x<4.45 && y>.2 && y<1.2) {
          brown+=pixels[i]!-pixels[i+2]!;
          samples++;
        }
        // The iris here in daylight should disappear into the pupil at night.
        if (x>2.78 && x<3.02 && y>1.1 && y<1.65) {
          belt+=pixels[i]!-pixels[i+2]!;
          beltSamples++;
        }
      }
      return {spots, glint:totalX/Math.max(1,spots), brown:brown/samples,
        belt:belt/beltSamples, data:pixels.slice()};
    });
    const cast=frames.slice(0,roles.length);
    const [turned,shut,night,guest,baked,dilated,blink,squint,left,right,occluded,darkBed]=frames.slice(roles.length);
    const reflections=[left,right,occluded].map(frame=>{
      let weight=0,total=0;
      for (let i=0;i<frame.data.length;i+=4) {
        const diff=Math.abs(frame.data[i]!-baked.data[i]!);
        const x=(i/4%canvas.width+.5)/16-12;
        weight+=diff;
        total+=diff*x;
      }
      return {energy:weight,x:total/Math.max(weight,1)};
    });
    let pupil=0, stroma=0, eyelid=0, cornerError=0;
    for (let i=0;i<pixels.length;i+=4) {
      const x=(i/4%canvas.width+.5)/16-12, y=(Math.floor(i/4/canvas.width)+.5)/16-4;
      const r=Math.hypot(x,y-1.43);
      const delta=Math.abs(baked.data[i]!-cast[aki]!.data[i]!);
      if (r<1.5) pupil+=delta;
      if (r>3.2 && r<4.8 && y<1.4) stroma+=delta;
      eyelid+=Math.abs(blink.data[i]!-shut.data[i]!);
      // At full closure both tips of the corneal shell have to match
      // the stationary rim, including the slivers above the seam.
      if ((x < -9.72 && x > -10.12) || (x > 11.72 && x < 12)) {
        const tissue=x<0 ? [.552,.251,.205] : [.491,.249,.196];
        for (let channel=0;channel<3;channel++) {
          const light=.222*[.98,.97,1.04][channel]!+.024;
          const expected=255*tissue[channel]!*light/.43;
          cornerError=Math.max(cornerError,Math.abs(blink.data[i+channel]!-expected));
        }
      }
    }
    return {cast:cast.map(({spots,glint,brown})=>({spots,glint,brown})),
      turned:{spots:turned.spots,glint:turned.glint}, shut:shut.spots, night:night.spots,
      guest:guest.spots, pupil, stroma, eyelid, cornerError, squint:squint.spots,
      left:reflections[0]!,right:reflections[1]!,occluded:reflections[2]!,
      dayBelt:baked.belt, nightBelt:dilated.belt, deepReturn:baked.brown-darkBed.brown};
  },{fragment,roles:Object.values(likeness).map(row=>row.slice(4)),lids:Object.values(eyelids).map(row=>[...row]),actors:ACTORS,
    url:'data:image/png;base64,'+iris.toString('base64')});
  const aki=result.cast[ACTORS.aki]!, toru=result.cast[ACTORS.toru]!;
  const report=JSON.stringify(result);
  assert.ok(result.cast.every(eye=>eye.brown>0 && eye.spots>0),report);
  assert.ok(aki.brown>toru.brown+3,report);
  assert.ok(result.turned.spots>0 && result.turned.glint>aki.glint+.5,report);
  assert.equal(result.night+result.shut+result.squint,0,report);
  assert.ok(result.guest>0,report);
  assert.ok(result.stroma>0 && result.dayBelt>result.nightBelt+2,report);
  assert.ok(result.deepReturn>.5,report);
  assert.ok(result.left.energy>200 && result.right.energy>200 && result.right.x>result.left.x+1,report);
  assert.ok(result.occluded.energy<result.right.energy*.05,report);
  assert.equal(result.pupil+result.eyelid,0,report);
  assert.ok(result.cornerError<=1,report);
});
