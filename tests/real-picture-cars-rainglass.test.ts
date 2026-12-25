import assert from 'node:assert/strict';
import test from 'node:test';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { bodyTemplate } from '../src/game/three/period-cars/shell';
import { GLASS_DROPS_GLSL, PERIOD_WINDOW_LIMITS } from '../src/game/three/real/car-enamel';
import { RAIN_RUNOFF_GLSL } from '../src/game/three/real/car-water';

test('each pressed glass panel keeps one rain projection right up to the roof', () => {
  const { normalX, roofZ } = PERIOD_WINDOW_LIMITS;
  for (const { id, cabin } of Object.values(BODY_SPECS)) {
    const { pieces, frame } = bodyTemplate(id, true);
    const glass = pieces.find(p => p.material === 'glass')!.geometry;
    const pos = glass.getAttribute('position'), normal = glass.getAttribute('normal');
    const panes = new Set<string>();
    for (let i = 0; i < pos.count; i++) {
      // Check the shader's classification against the body builder's cuts.
      // Kakeru's short backlight sits entirely forward of several hatch roofs.
      const z = Math.min(cabin.cowl, Math.max(cabin.tail, pos.getZ(i)));
      const side = Math.abs(pos.getX(i)) > frame.cabin(z)!.topHalf - cabin.pillar / 2;
      const actual = Math.abs(normal.getX(i)) >= normalX ? 'side' : z <= roofZ ? 'rear' : 'front';
      const expected = side ? 'side' : z <= cabin.roofRear + 1e-5 ? 'rear' : 'front';
      assert.equal(actual, expected, id + ' window at ' + z);
      panes.add(actual);
    }
    assert.equal(panes.size, 3, id);
  }
});

// Draw the same metre of glass at chase distance and close up. A hatch
// receding from the camera has a much larger pixel footprint vertically.
test('rain on a raked pane retains its area at chase distance and clears in the wiper track', { timeout: 120_000 }, async () => {
  const browser = await launchChromium({ headless: true });
  try {
    const page = await browser.newPage();
    const readings = await page.evaluate(source => {
      const canvas = document.createElement('canvas');
      canvas.width = 500;
      canvas.height = 400;
      const gl = canvas.getContext('webgl2', { antialias: false })!;
      const program = gl.createProgram()!;
      const vertex = `
        void main() {
          gl_Position = vec4(gl_VertexID == 1 ? 3. : -1.,gl_VertexID == 2 ? 3. : -1.,0.,1.);
        }`;
      const fragment = source + `
        uniform vec2 footprint;
        uniform float clockTime;
        out vec4 sampleWater;
        vec4 measure(vec2 sheet, float load) {
          return clockTime < 0. ? glassDrops(sheet,footprint,.54*load)
                               : rainRunoff(sheet,footprint,load,clockTime);
        }
        void main() {
          vec2 sheet = gl_FragCoord.xy * footprint - vec2(.5,.8);
          vec4 drops = measure(sheet,1.);
          sampleWater = vec4(drops.zw,measure(sheet,clockTime < 0. ? .38 : .19).z,measure(sheet,0.).z);
        }`;
      for (const stage of [gl.VERTEX_SHADER,gl.FRAGMENT_SHADER]) {
        const shader = gl.createShader(stage)!;
        gl.shaderSource(shader, '#version 300 es\nprecision highp float;\n' + (stage === gl.VERTEX_SHADER ? vertex : fragment));
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
      gl.useProgram(program);
      const footprint = gl.getUniformLocation(program, 'footprint');
      const time = gl.getUniformLocation(program, 'clockTime');
      const results = [];
      let prior: Uint8Array | undefined;
      for (const [w,h] of [[500,400],[200,64],[150,48]] as const) for (const clock of [-1,7,7+1/60,8]) {
        gl.viewport(0,0,w,h);
        gl.uniform2f(footprint,1/w,.8/h);
        gl.uniform1f(time,clock);
        gl.drawArrays(gl.TRIANGLES,0,3);
        const samples = new Uint8Array(w*h*4);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,samples);
        let wet = 0, glints = 0, wiped = 0, dry = 0, outside = 0, change = 0;
        for (let i = 0; i < samples.length; i += 4) {
          wet += samples[i]!;
          glints += samples[i+1]!;
          wiped += samples[i+2]!;
          dry += samples[i+3]!;
          if (clock > 7) change += Math.abs(samples[i]! - prior![i]!);
          if (samples[i+2]! > samples[i]!) outside++;
        }
        if (clock === 7) prior = samples;
        results.push({ clock, change: change/wet, wet: wet/(255*w*h), glints: glints/(255*w*h), wiped: wiped/(255*w*h), dry, outside });
      }
      return results;
    }, GLASS_DROPS_GLSL + RAIN_RUNOFF_GLSL);
    for (const sample of readings) {
      const close = readings.find(r => r.clock === sample.clock)!;
      if (sample.clock > 7 && sample.clock < 8)
        assert.ok(sample.change > 0 && sample.change < .3, 'adjacent frames retain the same trails');
      if (sample.clock === 8) assert.ok(sample.change > .4, 'the caps move down the pane over time');
      assert.equal(sample.dry, 0);
      assert.equal(sample.outside, 0, 'a wipe only removes drops');
      assert.ok(sample.wiped > 0 && sample.wiped < .5 * sample.wet);
      assert.ok(sample.wet > .002 && sample.wet < .04);
      assert.ok(sample.glints > .001 && sample.glints < .04);
      assert.ok(Math.abs(sample.wet / close.wet - 1) < .25, JSON.stringify(readings));
    }
  } finally { await browser.close(); }
});
