import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as THREE from 'three';
import { createLocalCarReflections } from '../src/game/three/reflections';
import { setDrawablePictures, setPicture, type Picture } from '../src/game/three/graphics';
import { realOptions } from '../src/game/three/real/options';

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
