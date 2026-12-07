import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as THREE from 'three';
import { createLocalCarReflections } from '../src/game/three/reflections';
import { setDrawablePictures, setPicture, type Picture } from '../src/game/three/graphics';
import { realOptions } from '../src/game/three/real/options';
import { createScaleController } from '../src/game/three/real/scale';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');

// ---- #3: the local reflection probe at racing speed on a slow machine ----

/** The probe's cadence option, registered here as real/pass.ts ships it (pass.ts needs Vite's import.meta.glob). */
const probeOptions = realOptions('pipeline', { probeEvery: 0 });

function probeRenderer(): THREE.WebGLRenderer {
  const noop = () => {};
  return {
    coordinateSystem: THREE.WebGLCoordinateSystem, xr: { enabled: false }, shadowMap: {},
    getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    getViewport: noop, getScissor: noop, getClearColor: noop, getClearAlpha: () => 1, getScissorTest: () => false,
    setRenderTarget: noop, setViewport: noop, setScissor: noop, setClearColor: noop, setScissorTest: noop,
    compile: noop, render: noop,
  } as unknown as THREE.WebGLRenderer;
}

/**
 * Drives the probe in a straight line, one update per displayed frame. Returns its publications and its schedule:
 * one letter per frame, `c` a face rendered, `f` the filter (a publication), `.` nothing drawn.
 */
function drive(picture: Picture, kmh: number, fps: number, frames = 300) {
  setPicture(picture);
  const probe = createLocalCarReflections(probeRenderer()), scene = new THREE.Scene();
  const paint = new THREE.MeshStandardMaterial({ name: 'Primary' }), car = new THREE.Mesh(new THREE.BoxGeometry(), paint);
  const position = new THREE.Vector3(), stride = kmh / 3.6 / fps;
  let schedule = '';
  try {
    for (let frame = 0; frame < frames; frame++) {
      position.set(frame * stride, 1.1, 0);
      const { stage } = probe.update(scene, [car], position, 10 + frame / fps);
      schedule += stage === 'capture' ? 'c' : stage === 'filter' ? 'f' : '.';
    }
  } finally { probe.dispose(); car.geometry.dispose(); paint.dispose(); }
  return { published: schedule.split('f').length - 1, schedule };
}

test('review 3 #3: the real picture\'s local probe still publishes at racing speed on a slow machine', async t => {
  const shipped = /\n  probeEvery: (\d+),/.exec(await source('game/three/real/pass.ts'));
  assert.ok(shipped, 'real/pass.ts registers pipeline.probeEvery');
  probeOptions.probeEvery = Number(shipped[1]);
  assert.equal(probeOptions.probeEvery, 2);
  setDrawablePictures(null);
  t.after(() => setPicture('pixel'));
  const table: string[] = [];
  for (const fps of [60, 30, 20]) for (const kmh of [100, 180, 225, 260]) {
    const clean = drive('clean', kmh, fps).published, real = drive('real', kmh, fps).published;
    table.push(`${kmh} km/h ${fps} fps: clean ${clean}, real ${real}`);
    // Wherever the probe publishes in the clean picture, it publishes in the real picture too.
    if (clean > 0) assert.ok(real > 0, `the real probe never published at ${kmh} km/h and ${fps} fps (clean ${clean})\n${table.join('\n')}`);
  }
  // Codex's run: 225 km/h at 30 fps, 300 frames.
  const codex = drive('real', 225, 30);
  assert.ok(codex.published >= 20, `real at 225 km/h, 30 fps: ${codex.published} publications\n${codex.schedule}`);
});

test('review 3 #3: the capture schedule is unchanged for the pixel and clean pictures, and for real at 60 fps', () => {
  setDrawablePictures(null);
  try {
    // Pixel and clean: one face a frame, the filter on the seventh, the next capture as soon as the car has moved
    // 2.5 m from the published position (or half a second), whatever the speed and frame rate.
    for (const picture of ['pixel', 'clean'] as const) for (const [kmh, fps] of [[0, 60], [100, 60], [225, 60], [225, 30], [260, 20]] as const) {
      const { schedule } = drive(picture, kmh, fps, 120);
      const captures = schedule.match(/c+f/g) ?? [];
      assert.ok(captures.length > 0 && captures.every(capture => capture === 'ccccccf'), `${picture} ${kmh} km/h ${fps} fps: ${schedule}`);
    }
    // Not moving: a capture every half second at 60 fps, each face on every frame.
    assert.equal(drive('clean', 0, 60, 120).schedule, `ccccccf${'.'.repeat(23)}`.repeat(4));
    // Real at 60 fps and racing speeds: one step every other frame, as before (a capture is 14 frames).
    for (const kmh of [0, 100, 180, 225]) {
      const { schedule } = drive('real', kmh, 60, 120);
      const captures = schedule.match(/[c.]*f/g) ?? [];
      assert.ok(captures.length > 0, `real ${kmh} km/h: ${schedule}`);
      for (const capture of captures) assert.match(capture, /(\.c){6}\.f$/, `real ${kmh} km/h 60 fps: ${schedule}`);
    }
  } finally { setPicture('pixel'); }
});

// ---- #7: the frame-interval ladder after successful recoveries ----

test('review 3 #7: a successful probe back to full quality does not lengthen the next recovery', () => {
  const c = createScaleController();
  const frame = (interval: number) => c.update(interval, null);
  const waits: number[] = [];
  for (let slowdown = 0; slowdown < 6; slowdown++) {
    // An independent slowdown: dropped frames until the ladder steps down one rung.
    let frames = 0;
    while (c.index === 0) { frame(33.3); assert.ok(++frames < 100, 'steps down under dropped frames'); }
    // Then frames on budget: the ladder probes back to full quality, and the probe holds for 600 frames.
    frames = 0;
    while (c.index !== 0) { frame(16.7); assert.ok(++frames < 10_000, 'recovers'); }
    waits.push(frames);
    for (let good = 0; good < 600; good++) frame(16.7);
    assert.equal(c.index, 0);
  }
  // The cool-down (12 frames) and the probe wait (120): the same for every recovery, as for the first.
  assert.deepEqual(waits, Array(6).fill(132), `frames on budget before each recovery: ${waits.join(', ')}`);
});

test('review 3 #7: a failed probe still doubles the wait; one that holds at full quality keeps it from doubling again', () => {
  const c = createScaleController({ downFrames: 4, upFrames: 10 });
  const feed = (frames: number, interval: number) => { for (let i = 0; i < frames; i++) c.update(interval, null); };
  feed(4, 33.3); assert.equal(c.index, 1);
  feed(4 + 10, 16.7); assert.equal(c.index, 0, 'probes up after the cool-down and the wait');
  feed(4 + 4, 33.3); assert.equal(c.index, 1, 'the probe dropped frames: back down');
  feed(4 + 19, 16.7); assert.equal(c.index, 1, 'the next probe waits twice as long');
  feed(1, 16.7); assert.equal(c.index, 0);
  // This probe holds (downFrames x 4 frames on budget at rung zero): a later slowdown starts from the doubled wait
  // the failure earned, not from a wait doubled again.
  feed(4 + 16, 16.7);
  feed(4, 33.3); assert.equal(c.index, 1);
  feed(4 + 19, 16.7); assert.equal(c.index, 1);
  feed(1, 16.7); assert.equal(c.index, 0, 'the same wait as before the successful probe');
});
