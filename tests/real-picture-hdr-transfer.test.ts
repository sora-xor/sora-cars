import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import type { WebGLRenderer } from 'three';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';

type Hdr = typeof import('../src/game/three/real/hdr-display');

test('an SDR loading frame does not clip later HDR frames on the race HUD', async t => {
  const args = ['--enable-experimental-web-platform-features'];
  if (process.platform === 'darwin') args.push('--use-angle=metal');
  const browser = await launchChromium({ headless: true, args }).catch(error => {
    if (/Executable doesn't exist|Chromium distribution .* is not found/i.test(String(error))) return null;
    throw error;
  });
  if (!browser) return t.skip('No Chromium browser installed');
  try {
    const page = await browser.newPage();
    const entry = fileURLToPath(new URL('../src/game/three/real/hdr-display.ts', import.meta.url));
    const bundle = await build({ entryPoints: [entry], write: false, bundle: true, format: 'iife', globalName: 'hdr' });
    await page.addScriptTag({ content: bundle.outputFiles[0]!.text });
    const result = await page.evaluate(async () => {
      // Emulate an HDR monitor only. Both canvas formats and drawImage are real.
      const match = window.matchMedia.bind(window);
      window.matchMedia = q => match(q === '(dynamic-range: high)' ? '(min-width: 1px)' : q);
      const { createHdrDisplay, raceCanvasContext } = (window as unknown as { hdr: Hdr }).hdr;
      const world = document.createElement('canvas'), hud = document.createElement('canvas');
      world.width = world.height = hud.height = 64;
      hud.width = 4 * world.width;
      const gl = world.getContext('webgl2', { alpha: true, antialias: false });
      if (!gl || !('drawingBufferStorage' in gl) || !('drawingBufferFormat' in gl) ||
          !gl.getExtension('EXT_color_buffer_float')) return { skip: 'WebGL float drawing buffers unavailable' };
      // Establish support independently so a broken HUD setup fails this test.
      const probe = document.createElement('canvas').getContext('2d',
        { alpha: false, colorType: 'float16', toneMapping: { mode: 'extended' } } as CanvasRenderingContext2DSettings);
      const attrs = probe?.getContextAttributes?.() as { colorType?: string; toneMapping?: { mode: string } } | undefined;
      if (attrs?.colorType !== 'float16' || (attrs.toneMapping?.mode !== 'extended' && !('configureHighDynamicRange' in hud)))
        return { skip: 'Extended float16 canvas unavailable' };
      const ctx = raceCanvasContext(hud)!;
      const renderer = { domElement: world, getContext() { return gl; } } as unknown as WebGLRenderer;
      const display = createHdrDisplay(renderer, hud);
      const sequence = [false, true, false, true], active: boolean[] = [];
      // Keep all four frames side by side. Per-frame readbacks can force a software canvas.
      for (const enable of sequence) {
        active.push(display.update(enable));
        gl.clearBufferfv(gl.COLOR, 0, [2, .5, .25, 1]);
        ctx.drawImage(world, (active.length - 1) * world.width, 0);
        await new Promise(requestAnimationFrame);
      }
      display.dispose();
      const settings = { colorSpace: 'srgb', pixelFormat: 'rgba-float16' } as ImageDataSettings;
      const row = ctx.getImageData(0, 0, hud.width, 1, settings).data;
      if (row.BYTES_PER_ELEMENT !== 2) return { skip: 'Float16 readback unavailable' };
      return { active, red: sequence.map((_, i) => row[4 * i * world.width]), error: gl.getError() };
    });
    if (result.skip) return t.skip(result.skip);
    assert.equal(result.error, 0);
    assert.deepEqual(result.active, [false, true, false, true]);
    assert.deepEqual(result.red, [1, 2, 1, 2]);
  } finally { await browser.close(); }
});
