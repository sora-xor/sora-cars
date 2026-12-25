import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WebGLRenderer } from 'three';
import { createHdrDisplay, raceCanvasContext } from '../src/game/three/real/hdr-display';

function fixture({ high = true, extended = true, legacy = false, float = true } = {}) {
  const media = { matches: high };
  const formats: number[] = [], modes: string[] = [];
  const contexts: unknown[] = [];
  const getContext = (_type: string, settings: { colorType?: string }) => ({
    getContextAttributes: () => ({
      colorType: float ? settings.colorType : 'unorm8',
      toneMapping: { mode: extended ? 'extended' : 'standard' },
    }),
  });
  const canvas = {
    ownerDocument: {
      defaultView: { matchMedia: () => media },
      createElement: () => ({ getContext }),
    },
    getContext(type: string, settings: { colorType?: string }) {
      contexts.push(settings);
      return getContext(type, settings);
    },
    configureHighDynamicRange: legacy ? ({ mode }: { mode: string }) => modes.push(mode) : undefined,
  } as unknown as HTMLCanvasElement;
  const gl = {
    RGBA8: 0x8058, RGBA16F: 0x881a, drawingBufferFormat: 0x8058, drawingBufferWidth: 640, drawingBufferHeight: 360,
    getContextAttributes: () => ({ alpha: true }),
    getExtension: (name: string): boolean => name === 'EXT_color_buffer_float',
    isContextLost: () => false,
    drawingBufferStorage(format: number, width: number, height: number) {
      assert.equal(width, this.drawingBufferWidth);
      assert.equal(height, this.drawingBufferHeight);
      formats.push(format);
      this.drawingBufferFormat = format;
    },
  };
  const renderer = { getContext: () => gl, domElement: { width: 640 } } as unknown as WebGLRenderer;
  assert.ok(raceCanvasContext(canvas));
  return { media, gl, renderer, canvas, formats, contexts, modes };
}

test('ordinary displays and browsers that ignore HDR keep the original opaque HUD canvas and WebGL buffer', () => {
  for (const options of [{ high: false }, { extended: false }, { float: false }]) {
    const { canvas, renderer, contexts, formats } = fixture(options);
    assert.deepEqual(contexts, [{ alpha: false }]);
    assert.equal(createHdrDisplay(renderer, canvas).update(true), false);
    assert.deepEqual(formats, []);
  }
});

test('the HUD and world both need extended range, and the WebGL buffer follows the display and picture', () => {
  const { media, gl, renderer, canvas, formats, contexts } = fixture();
  assert.deepEqual(contexts, [{ alpha: false, colorType: 'float16', toneMapping: { mode: 'extended' } }]);
  assert.equal(createHdrDisplay(renderer).update(true), false);
  const display = createHdrDisplay(renderer, canvas);
  assert.equal(display.update(false), false);
  assert.equal(display.update(true), true);
  gl.drawingBufferWidth = 800;
  assert.equal(display.update(true), true);
  media.matches = false;
  assert.equal(display.update(true), false);
  media.matches = true;
  assert.equal(display.update(true), true);
  assert.equal(renderer.domElement.width, 800, 'refresh the drawImage source at the new buffer size');
  assert.equal(display.update(false), false);
  assert.equal(display.update(true), true);
  display.dispose();
  display.dispose();
  assert.deepEqual(formats, [gl.RGBA16F, gl.RGBA8, gl.RGBA16F, gl.RGBA8, gl.RGBA16F, gl.RGBA8]);
});

test('a rejected or unsupported WebGL float buffer never enables HDR or repeatedly allocates', () => {
  const { gl, renderer, canvas, formats } = fixture();
  gl.getContextAttributes = () => ({ alpha: false });
  assert.equal(createHdrDisplay(renderer, canvas).update(true), false);
  gl.getContextAttributes = () => ({ alpha: true });
  gl.getExtension = () => false;
  assert.equal(createHdrDisplay(renderer, canvas).update(true), false);
  gl.getExtension = () => true;
  gl.drawingBufferStorage = format => { formats.push(format); };
  const display = createHdrDisplay(renderer, canvas);
  assert.equal(display.update(true), false);
  assert.equal(display.update(true), false);
  assert.deepEqual(formats, [gl.RGBA16F]);
});

test('legacy extended mode is restored when the world is released', () => {
  const { renderer, canvas, modes } = fixture({ extended: false, legacy: true });
  const display = createHdrDisplay(renderer, canvas);
  assert.equal(display.update(true), true);
  display.dispose();
  assert.deepEqual(modes, ['extended', 'default']);
});

test('a restored WebGL context reacquires float storage before drawing highlights', () => {
  const { gl, renderer, canvas, formats } = fixture();
  const display = createHdrDisplay(renderer, canvas);
  assert.equal(display.update(true), true);
  gl.isContextLost = () => true;
  assert.equal(display.update(true), false);
  gl.isContextLost = () => false;
  gl.drawingBufferFormat = gl.RGBA8;
  assert.equal(display.update(true), true);
  assert.deepEqual(formats, [gl.RGBA16F, gl.RGBA16F]);
});

test('only the live SDR overlay requests transparency and a supported HDR surface remains opaque', () => {
  const live = fixture({high:false});
  raceCanvasContext(live.canvas,true);
  assert.deepEqual(live.contexts.at(-1),{alpha:true});
  const hdr = fixture();
  raceCanvasContext(hdr.canvas,true);
  assert.deepEqual(hdr.contexts.at(-1),{alpha:false,colorType:'float16',toneMapping:{mode:'extended'}});
});
