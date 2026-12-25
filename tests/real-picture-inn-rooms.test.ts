import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { ManagedTextureLoader } from '../src/game/three/asset-texture-loader';
import { INN_ART } from '../src/game/three/period-city/painted-shops';
import { RC_COMMON_GLSL } from '../src/game/three/real/city-glsl';
import { realInnShader } from '../src/game/three/real/city-inn';
import { INN_ROOMS, INN_ROOMS_GLSL, loadInnSheet } from '../src/game/three/real/inn-rooms';

test('inn interiors are optional, use the project asset root and detach from the shader on disposal', async () => {
  const loader = new ManagedTextureLoader(), map = new THREE.Texture<HTMLImageElement>();
  let publish!: (texture: THREE.Texture<HTMLImageElement>) => void;
  loader.loadOptional = (url, show) => {
    assert.equal(url, '/race/' + INN_ROOMS.path);
    publish = show;
    return { map, ready: Promise.resolve() };
  };
  const scenes = loadInnSheet('/race/', INN_ROOMS, loader);
  await scenes.ready;
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} as Record<string, THREE.IUniform> };
  realInnShader(shader, { value: 1 }, { texture: new THREE.Texture(), ready: { value: 0 } }, scenes);
  const active = shader.uniforms.innScenesReady, sampler = shader.uniforms.innScenes;
  assert.equal(active.value, 0);
  assert.equal(sampler.value, null);
  for (const [width, height] of [[1536, 1030], [1440, 1024], [1536, 1024]]) {
    map.image = { width, height } as HTMLImageElement;
    publish(map);
    assert.equal(active.value, Number(width === 1536 && height === 1024));
  }
  assert.equal(sampler.value, map);
  assert.equal(map.flipY, false);
  assert.equal(map.colorSpace, THREE.SRGBColorSpace);
  map.dispose();
  assert.equal(active.value, 0);
  assert.equal(sampler.value, null);
});

test('room photographs decode and remain isolated at the glass, in the distance and on oblique views', async t => {
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const data = readFileSync('public/' + INN_ROOMS.path);
  assert.ok(data.byteLength < 400 * 1024);
  const results = await page.evaluate(async ({ url, source }) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 32; canvas.height = 12;
    const gl = canvas.getContext('webgl2')!;
    const p = gl.createProgram()!;
    for (const [type, code] of [
      [gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(4.*float(gl_VertexID & 1)-1.,4.*float(gl_VertexID >> 1)-1.,0.,1.);}'],
      [gl.FRAGMENT_SHADER, source],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, '#version 300 es\n' + code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
      gl.attachShader(p, shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)!);
    gl.useProgram(p);
    // Each cell has its own red ID and green/blue ramps. A reversed
    // vertical axis, neighbouring room or folded diner gives the wrong ID.
    const { width, height } = image;
    const bytes = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x), u = x * 4 / width, v = y * 3 / height;
      bytes[i] = 8 + 10 * (Math.floor(u) + 4 * Math.floor(v));
      bytes[i + 1] = 100 * (u % 1);
      bytes[i + 2] = 100 * (v % 1);
      bytes[i + 3] = 255;
    }
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const out = new Uint8Array(32 * 12 * 4);
    gl.readPixels(0,0,32,12,gl.RGBA,gl.UNSIGNED_BYTE,out);
    if (gl.getError()) throw Error('Inn shader probe failed');
    return { width, height, rgba: Array.from(out) };
  }, {
    url: 'data:image/webp;base64,' + data.toString('base64'),
    source: `precision highp float;
      ${RC_COMMON_GLSL}
      ${INN_ROOMS_GLSL}
      out vec4 result;
      void main() {
        int i = int(gl_FragCoord.x);
        float room = floor(gl_FragCoord.y);
        if (i < 20) {
          vec2 uv = vec2(float(i & 1), float((i >> 1) & 1));
          result = vec4(innPhoto(room, uv, exp2(float(i / 4))), 1.);
        } else if (i < 24) {
          vec2 slant = vec2(i == 23 ? 4. : .55 * float(i - 21), 0.);
          result = vec4(innView(vec4(0.), vec2(.5), vec2(2.), vec2(.003), slant, .0), 1.);
        } else if (i == 24) {
          result = vec4(innVariants(int(room)).xyz / 12., 1.);
        } else {
          // Trace either side of a post, then move the pane and
          // compensate with the view direction to hit the same spot.
          float x = i == 27 ? 4.34 : 3.26;
          float slope = i == 26 ? .05 : i == 27 ? -1.08/17.5 : .0;
          vec2 footprint = vec2(i == 28 ? .72 : .003);
          vec2 ray = vec2(slope,i == 29 ? .85 : .0);
          result = vec4(innOpposite(vec2(x,0.),ray,footprint,4.,1.),1.);
        }
      }`,
  });
  assert.deepEqual([results.width, results.height], [INN_ROOMS.width, INN_ROOMS.height]);
  const read = (i: number, y: number, channel: number) => results.rgba[4 * (32 * y + i) + channel];
  for (let room = 0; room < 12; room++) for (let i = 0; i < 20; i++) {
    assert.ok(Math.abs(read(i, room, 0) - 8 - 10 * room) < 2);
    assert.equal(read(i, room, 1) > 50, !!(i & 1));
    assert.equal(read(i, room, 2) > 50, !(i & 2));
  }
  assert.ok(read(20, 0, 1) < read(21, 0, 1) && read(21, 0, 1) < read(22, 0, 1), 'parallax behind the sash');
  assert.ok(read(23, 0, 0) > 28, 'at a glancing angle we reach the unoccupied shelves');
  for (const kind of ['shoji', 'slats'] as const)
    assert.equal(read(24, INN_ART.keys.indexOf(kind), 1), 0, 'keep traditional screens');
  assert.ok(read(24, INN_ART.keys.indexOf('dining'), 1) > 0);
  assert.ok(read(25, 0, 1) > 0 && read(26, 0, 1) > read(25, 0, 1), 'the opposite room moves across the glass');
  assert.ok(Math.abs(read(27, 0, 1) - read(25, 0, 1)) < 2, 'neighbouring panes share a reflected room');
  assert.equal(read(28, 0, 1),0,'subpixel reflections fade away');
  assert.equal(read(29, 0, 1),0,'no floating upper floors above the roof');
});
