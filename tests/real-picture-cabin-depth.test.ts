import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { CABIN_DEPTH_GLSL } from '../src/game/three/real/cabin-depth';
import { cabinGrain } from '../src/game/three/real/cabin-vinyl';

test('the vinyl slopes share a mipmapped tile, with no preferred light direction', () => {
  const grain = cabinGrain();
  assert.equal(grain,cabinGrain());
  assert.equal(grain.wrapS,THREE.RepeatWrapping);
  assert.equal(grain.wrapT,THREE.RepeatWrapping);
  assert.ok(grain.generateMipmaps && grain.minFilter === THREE.LinearMipmapLinearFilter);
  const bytes = grain.image.data;
  assert.ok(bytes instanceof Uint8Array);
  for (const channel of [0,1]) {
    let sum = 0, energy = 0;
    for (let i = channel; i < bytes.length; i += 4) {
      const slope = bytes[i]! - 128;
      sum += slope;
      energy += slope*slope;
    }
    assert.ok(Math.abs(4*sum/bytes.length) < .5);
    assert.ok(4*energy/bytes.length > 400);
  }
});

test('paired horizons darken recesses while preserving a raked face, bright dials and glass edges', async t => {
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const shots = await page.evaluate(fragment => {
    const canvas = document.createElement('canvas');
    canvas.width = 8; canvas.height = 1;
    const gl = canvas.getContext('webgl2')!, program = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER,'void main(){gl_Position=vec4(4.*float(gl_VertexID & 1)-1.,4.*float(gl_VertexID >> 1)-1.,0.,1.);}'],
      [gl.FRAGMENT_SHADER,fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader,'#version 300 es\n'+source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
    gl.useProgram(program);
    return [[540,1,1],[1080,1,2],[540,0,1]].map(lens => {
      gl.uniform3fv(gl.getUniformLocation(program,'cockpitLens'),lens);
      gl.drawArrays(gl.TRIANGLES,0,3);
      const pixels = new Uint8Array(32);
      gl.readPixels(0,0,8,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return [...pixels.filter((_,i) => i%4 === 0)];
    });
  },`precision highp float;
    float carLayerDistanceAt(vec2 pixel) {
      int i = int(gl_FragCoord.x);
      vec2 d = pixel-gl_FragCoord.xy;
      // A nearly flat surface alternating between adjacent half floats.
      if (i == 0) return d.y < .0 ? .5 : .5-1./4096.;
      if (i == 1) return .5/(1.+.005*(d.x-.32*d.y));
      if (i == 2 && d.x <= .0) return .5;
      if (i == 4) return d.x > .0 ? .47 : 0.;
      if (i == 5) return d.x > .0 ? .47 : 7.;
      return i == 7 ? 1.18 : .48;
    }
    ${CABIN_DEPTH_GLSL}
    out vec4 result;
    void main() {
      int i = int(gl_FragCoord.x);
      result = vec4(cabinAccess(i == 7 ? 1.2 : .5, i == 6 ? .48 : .01));
    }`);
  for (const row of shots.slice(0,2)) {
    assert.ok(row[3]! < row[2]! && row[2]! < 224 && row[3]! > 85);
    assert.deepEqual([row[0],row[1],...row.slice(4)],Array(6).fill(255));
  }
  assert.deepEqual(shots[0],shots[1]);
  assert.deepEqual(shots[2],Array(8).fill(255));
});
