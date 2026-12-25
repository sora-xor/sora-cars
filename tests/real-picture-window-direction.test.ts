import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { GI_EMITTERS, GI_SHOPS, WORLD_GI_GLSL } from '../src/game/three/world-gi';
import { ARCADE_LIGHT, CORNEA_LAMP, FACIAL_SHADE, HORIZON_LIGHT, PORTRAIT_LIGHT, WINDOW_DIRECTION } from '../src/game/three/real/portrait-light';

test('the window reflection follows the light across a walker without changing diffuse GI', async t => {
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  // A window at x=0 and a lamp at x=2. Walk between them, then one metre below both.
  const cases = {
    // x, y, normal.x, shops, lamps
    left: [-1, 0, 1, 1, 0], right: [1, 0, -1, 1, 0], back: [1, 0, 1, 1, 0],
    mixed: [1, -1, 1, 1, 1], lamp: [1, -1, 1, 0, 1], opposed: [1, 0, 1, 1, 1],
    off: [1, 0, 1, 0, 0], far: [9, 0, 1, 1, 1], centre: [0, 0, 1, 1, 0],
  };
  const [plain, lit] = await page.evaluate(({ cases, slots, lamps, source }) => {
    const canvas = document.createElement('canvas');
    canvas.width = 27;
    canvas.height = 1;
    const gl = canvas.getContext('webgl2', { antialias: false })!;
    gl.disable(gl.DITHER);
    const emitters = new Float32Array(slots * 12);
    for (const slot of [0, lamps]) {
      emitters.set([slot ? 2 : 0, 0, 0, 5], 4 * slot);
      emitters.set([.8, .56, .28, 1], 4 * (slots + slot));
    }
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, slots, 3, 0, gl.RGBA, gl.FLOAT, emitters);
    const runs = [];
    for (const define of ['', '#define SORA_GI_DIRECTION']) {
      const program = gl.createProgram()!;
      for (const [kind, code] of [
        [gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(4.*float(gl_VertexID&1)-1.,4.*float(gl_VertexID>>1)-1.,0.,1.);}'],
        [gl.FRAGMENT_SHADER, define + '\n' + source],
      ] as const) {
        const shader = gl.createShader(kind)!;
        gl.shaderSource(shader, '#version 300 es\n' + code);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
      gl.useProgram(program);
      const run: Record<string, number[]> = {};
      for (const [name, [x, y, nx, shops, street]] of Object.entries(cases)) {
        gl.uniform3f(gl.getUniformLocation(program, 'pose'), x, y, nx);
        gl.uniform4f(gl.getUniformLocation(program, 'soraGiLevel'), shops, 0, 0, street);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const pixels = new Uint8Array(canvas.width * 4);
        gl.readPixels(0, 0, canvas.width, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        if (gl.getError()) throw Error('Window light probe failed');
        run[name] = Array.from(pixels);
      }
      runs.push(run);
    }
    return runs;
  }, { cases, slots: GI_EMITTERS, lamps: GI_SHOPS, source: `precision highp float;
    ${WORLD_GI_GLSL}
    ${WINDOW_DIRECTION}
    ${ARCADE_LIGHT}
    ${FACIAL_SHADE}
    ${HORIZON_LIGHT}
    uniform vec3 pose;
    out vec4 result;
    struct Return { vec3 indirectDiffuse, indirectSpecular; };
    // Look straight at a cheek and move the paper window to either
    // side, overhead, or completely out of reach of the surface.
    vec3 glint(float x) {
      vec3 normal = vec3(0.,0.,1.), vViewPosition = normal;
      vec3 vWindowLight = x == 2. ? normal : x == 3. ? vec3(.5,0.,.8660254)
        : x == 4. ? vec3(0.,.5,.8660254) : x == 5. ? vec3(0.,1.,0.)
        : x == 6. ? vec3(0.) : -normal;
      mat4 viewMatrix = mat4(1.);
      float visibleSkin=1., ocularMask=0., cavity=0., skinGloss=1., lip=0., noseTip=0., rimSkin=0.;
      float skySide=.5, walkNight=1.;
      vec3 vWalk = vec3(0.), warm = vec3(0.);
      vec4 diffuseColor = vec4(1.);
      Return reflectedLight = Return(vec3(0.),vec3(0.));
      ${PORTRAIT_LIGHT}
      return 5. * reflectedLight.indirectSpecular;
    }
    void main() {
      vec3 world = vec3(pose.xy, 0.), n = vec3(pose.z, 0., 0.);
      vec3 diffuse = soraGiShops(world, n, .25);
      diffuse += soraGiLamps(world, n, .25);
      vec3 light = vec3(0., 0., .25);
      #ifdef SORA_GI_DIRECTION
        light = windowDirection(light, soraGiDirection);
      #endif
      vec3 value = gl_FragCoord.x < 1. ? diffuse : .5 + .25 * light;
      float x = floor(gl_FragCoord.x);
      if (x >= 2.) value = glint(x);
      if (x >= 8. && x < 13.) {
        vec3 up = vec3(0.,1.,0.), eye = vec3(0.,0.,1.);
        vec3 key = x == 11. ? up : normalize(vec3(.49,.14,-.86));
        vec3 colour = x == 12. ? vec3(.37,.54,1.) : vec3(2.,1.,.41);
        vec3 surface = x == 8. ? eye : vec3(x == 10. ? -1. : 1.,0.,0.);
        value = horizonLight(surface,eye,up,key,colour);
      }
      if (x >= 13. && x < 18.) {
        vec3 vViewPosition = vec3(0.,0.,1.), corneaNormal = vViewPosition;
        vec3 nearby = x == 16. ? -vViewPosition : x == 17. ? vec3(0.) : vViewPosition;
        float corneaWeight = x == 15. ? 0. : 1.;
        vec2 footprint = x == 14. ? vec2(.75) : vec2(.014);
        Return reflectedLight = Return(vec3(0.),vec3(0.));
        ${CORNEA_LAMP}
        value = reflectedLight.indirectSpecular;
      }
      if (x >= 18.) {
        vec3 up = vec3(0.,1.,0.);
        vec3 shop = x == 20. ? vec3(0.) : x == 21. ? up : vec3(x == 22. ? 1. : -1.,0.,0.);
        vec3 opening = arcadeOpening(shop,up,x == 19. ? 1. : 0.);
        value = dot(opening,opening) * vec3(arcadeCosine(opening.x),
          arcadeCosine(opening.y),arcadeCosine(-opening.x));
      }
      if (x >= 23.) {
        vec3 ray = x == 23. ? vec3(.8,0.,.6) : x == 24. ? vec3(-.8,0.,.6)
          : x == 25. ? vec3(0.,-.8,.6) : vec3(0.,0.,-1.);
        value = vec3(facialShade(vec2(-20.,32.),ray,1.2),
          facialShade(vec2(20.,32.),ray,1.2),facialShade(vec2(32.,2.),ray,5.));
      }
      result = vec4(value, any(isnan(value)) || any(isinf(value)) ? 0. : 1.);
    }` });
  for (const name of Object.keys(cases)) {
    assert.deepEqual(lit[name].slice(0, 4), plain[name].slice(0, 4), name + ' diffuse');
    assert.ok(lit[name][3] === 255 && lit[name][7] === 255, name + ' finite');
  }
  assert.ok(lit.left[4] > 150 && lit.right[4] < 105, 'bearing reverses across the window');
  assert.deepEqual(lit.back.slice(4), lit.right.slice(4));
  assert.ok(lit.back[0] < lit.right[0] / 2, 'back-facing cloth keeps the bearing but receives less diffuse');
  assert.ok(lit.lamp[4] > 140 && lit.lamp[5] > 140);
  assert.ok(Math.abs(lit.mixed[4] - 128) <= 1 && lit.mixed[5] > lit.lamp[5]);
  for (const name of ['off', 'far', 'centre', 'opposed']) {
    assert.deepEqual(lit[name].slice(4), plain.off.slice(4), name + ' retains the district light');
  }
  assert.ok(lit.off[0] === 0 && lit.far[0] === 0 && lit.opposed[0] > lit.right[0]);
  const glints = lit.off.slice(8,32);
  assert.ok(glints.every((v, i) => i % 4 !== 3 || v === 255), 'finite even along the vertical axis');
  assert.ok(glints[0] > glints[4] && glints[4] > glints[8], 'the window extends further across than up');
  assert.ok(glints[0] > glints[1] && glints[1] > glints[2], 'the oil film reflects the warm source');
  assert.deepEqual(glints.slice(12,16), glints.slice(16,20), 'overhead is outside the window');
  assert.deepEqual(glints.slice(16,20), glints.slice(20,24), 'the window behind the cheek adds no glint');
  const band = lit.off.slice(32,52);
  assert.equal(band[1],0,'no transmission at the centre of the face');
  assert.ok(band[4] > band[8] && band[5] > band[9] + 80, 'only the sunward edge lights up');
  assert.deepEqual(band.slice(12), [0,0,0,255,0,0,0,255], 'overhead and moonlight have no amber edge');
  const lamp = lit.off.slice(52,72);
  assert.ok(lamp[0] > lamp[1] && lamp[1] > lamp[2], 'the small source is warm');
  assert.ok(lamp[0] > lamp[4] && lamp[4] > 0, 'a subpixel source spreads its peak');
  assert.deepEqual(lamp.slice(8), [0,0,0,255,0,0,0,255,0,0,0,255], 'covered, behind, and absent');
  const opening = lit.off.slice(72,92);
  assert.ok(opening[0] > 205 && opening[2] === 0, 'the cheek facing the street gets the open sky');
  assert.ok(opening[1] > opening[5] + 65, 'upper folds see more sky at dawn than windows at night');
  assert.deepEqual(opening.slice(8,16), [0,0,0,255,0,0,0,255], 'an absent or vertical wall has no inferred aperture');
  assert.deepEqual(opening.slice(16), [0,opening[1],opening[0],255], 'side light follows the opposite pavement');
  const shade = lit.off.slice(92);
  assert.deepEqual(shade.slice(0,8),[255,0,0,255,0,255,0,255], 'the nose shadows the cheek away from the light');
  assert.ok(shade[10] > 140 && shade[10] < 220, 'the brow softens a light above the eye');
  assert.deepEqual(shade.slice(12),[0,0,0,255], 'backlight leaves the front of the face alone');
});
