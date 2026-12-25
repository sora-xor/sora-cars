import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { publishedStreetBundle } from './helpers/published-street';
import { createGroundHeightSampler } from '../src/game/three/ground-sampler';
import { createUrbanGround } from '../src/game/three/urban-ground';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { createPeriodCityLayout, periodCityChunksNear, periodCityGroundCut, periodCityOpenRuns, type PeriodDistrict,
  type PeriodSide } from '../src/game/three/period-city/layout';
import { PeriodCity, periodCityAttachments } from '../src/game/three/period-city';
import { countAttachments } from '../src/game/three/period-city/attachments';
import { SIGN_REGIONS } from '../src/game/three/period-city/signs';
import { setPicture } from '../src/game/three/graphics';
import { configureReal } from '../src/game/three/real/options';
import { realCity, realWallLamps } from '../src/game/three/real/city';
import { shopTilesFailed } from '../src/game/three/period-city/materials';
import { shopArt } from '../src/game/three/period-city/shop-tiles';

// Round 26 (CITY, the real picture): a period-city chunk far ahead streams in over several frames, a lot or one
// material's geometry per slice, its warm-up on a frame of its own, then its objects shown a few per frame; a course
// start, a seek and a chunk near the car build whole at once, and the other pictures build exactly as before.

function tokyoLayout() {
  const id = 'tokyo-1986';
  const track = publishedStreetBundle(id).track, samples = track.samples, scene = streetScene(id)!;
  const poses = samples.map(s => ({ p: s.progressMm! / 1000, x: -s.eastMm! / 1000, z: s.northMm! / 1000, y: s.elevationMm! / 1000,
    heading: -s.headingMicroturn! * Math.PI * 2 / 1e6, width: s.halfWidthMm! / 1000 }));
  const course = { length: track.lengthMm / 1000, circuit: track.topology === 'circuit', poses };
  const sectorAt = (p: number) => {
    const mm = ((p % course.length) + course.length) % course.length * 1000;
    let lo = 0, hi = samples.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >>> 1; if (samples[mid]!.progressMm! <= mm) lo = mid; else hi = mid - 1; }
    return samples[lo]!.sector!;
  };
  const districtAt = (p: number, side: PeriodSide): PeriodDistrict => {
    const lap = course.circuit ? ((p % course.length) + course.length) % course.length : p;
    const override = (scene.overrides ?? []).find(item => item.side === side && lap >= item.from && lap < item.to);
    if (override) return override.district;
    const row = scene.districts[sectorAt(p)] ?? scene.districts[0]!;
    return side < 0 ? row.right : row.left;
  };
  const open = periodCityOpenRuns(course, districtAt);
  const ground = createUrbanGround(poses, new THREE.MeshBasicMaterial(),
    periodCityGroundCut(course, open, scene.crossings, scene.street?.forestBanks, scene.street?.canals ?? []));
  const layout = createPeriodCityLayout(course, { districtAt, groundHeightAt: createGroundHeightSampler(ground), open, crossings: scene.crossings,
    landmarks: scene.landmarks, street: scene.street });
  return { layout, signs: scene.signs ? SIGN_REGIONS[scene.signs] : null };
}

const { layout, signs } = tokyoLayout();
const surface = new THREE.MeshBasicMaterial();

/** The city's own update and build methods over a course, without a renderer or its materials' images. */
function city(): PeriodCity & { warmed: THREE.Group[] } {
  const warmed: THREE.Group[] = [];
  return Object.assign(Object.create(PeriodCity.prototype), {
    group: new THREE.Group(), materials: new Proxy({}, { get: () => surface }), layout, chunks: new Map(), fixtureDistances: [],
    progress: 0, time: 0, snow: 0, signs, frame: 0, pending: null, warmNext: null, buildWithWorldGi: true, warmed,
    chunkBuilt: (group: THREE.Group) => { warmed.push(group); },
  });
}

const chunkGroup = (c: PeriodCity, key: number) => c.group.children.find(child => child.name === `Period city chunk ${key}`) as THREE.Group | undefined;
const shown = (group: THREE.Group) => group.children.filter(child => child.visible).length;

/** Each mesh's geometry by name: every attribute and the index, as arrays. */
function geometryOf(group: THREE.Group): Record<string, Record<string, number[]>> {
  const out: Record<string, Record<string, number[]>> = {};
  for (const child of group.children) {
    const geometry = (child as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (!geometry?.attributes?.position) continue;
    const entry: Record<string, number[]> = { index: [...(geometry.index?.array ?? [])] };
    for (const [name, attribute] of Object.entries(geometry.attributes)) entry[name] = [...(attribute as THREE.BufferAttribute).array];
    out[child.name] = entry;
  }
  return out;
}

const stride = layout.chunkLength;
const fresh = (from: number, p: number) => periodCityChunksNear(layout, p).filter(key => !periodCityChunksNear(layout, from).includes(key));
// A place where one chunk-length forward brings exactly one new chunk into the window, with at least three lots in it.
let start = 900;
while (fresh(start, start + stride).length !== 1 || (layout.chunks.get(fresh(start, start + stride)[0]!)?.length ?? 0) < 3) start += stride / 2;

test('the real picture streams a far chunk in by slices, warms it a frame later and shows it a little at a time', () => {
  const defaults = { streamMs: realCity.streamMs, streamMB: realCity.streamMB };
  try {
    setPicture('real');
    const real = city();
    real.update(start, true);
    const before = real.group.children.length, warmedAtStart = real.warmed.length;
    assert.equal(warmedAtStart, before, 'a course start builds and warms the whole window at once');
    // One slice per frame (any slice overruns a budget this small), one object shown per frame.
    configureReal('city', { streamMs: 1e-6, streamMB: 1e-9 });
    const p = start + stride, key = fresh(start, p)[0]!;
    const lots = layout.chunks.get(key)!.length;
    let frames = 0;
    while (!chunkGroup(real, key)) { real.update(p); frames++; assert.ok(frames < 400, 'the chunk completes'); }
    // A lot per slice, then the open ground, the street and each material's geometry, the last slice finishing it.
    assert.ok(frames > lots + 2, `built over ${frames} frames (${lots} lots)`);
    const group = chunkGroup(real, key)!;
    assert.equal(shown(group), 0, 'nothing of it shows in the frame its last slice ends');
    assert.equal(real.warmed.includes(group), false, 'its warm-up waits for the next frame');
    real.update(p);
    assert.equal(real.warmed.at(-1), group, 'warmed on a frame of its own');
    assert.equal(shown(group), 0, 'and nothing shown in that frame');
    const objects = group.children.length;
    for (let i = 1; i <= objects; i++) { real.update(p); assert.equal(shown(group), i, `object ${i} shown`); }
    // Streamed geometry is the same geometry a seek builds at once.
    const whole = city();
    whole.update(p, true);
    assert.deepEqual(geometryOf(group), geometryOf(chunkGroup(whole, key)!));
  } finally {
    configureReal('city', defaults);
    setPicture('pixel');
  }
});

test('a chunk the car has come near builds and shows whole at once in the real picture; the other pictures as before', () => {
  try {
    for (const picture of ['real', 'pixel'] as const) {
      setPicture(picture);
      const c = city();
      c.update(start, true);
      // Jump forward without a seek: the nearest missing chunk is within reach of the car.
      const p = start + 10 * stride, length = layout.course.length, near = Math.floor(((p % length) + length) % length / stride);
      assert.ok(periodCityChunksNear(layout, p).includes(near) && !chunkGroup(c, near), picture);
      c.update(p);
      const group = chunkGroup(c, near)!;
      assert.ok(group, `${picture}: built in one frame`);
      assert.equal(shown(group), group.children.length, `${picture}: shown whole`);
      assert.equal(c.warmed.at(-1), group, `${picture}: warmed at once`);
    }
    // Outside the real picture a far chunk too is built whole in the frame it is wanted (round 25's streaming).
    setPicture('pixel');
    const c = city();
    c.update(start, true);
    const p = start + stride, far = fresh(start, p);
    c.update(p);
    assert.ok(far.some(key => chunkGroup(c, key)?.children.every(child => child.visible)));
  } finally {
    setPicture('pixel');
  }
});

test('every chunk attached or detached moves the city\'s attachment count; showing its objects does not (Codex review #5)', () => {
  const defaults = { streamMs: realCity.streamMs, streamMB: realCity.streamMB };
  const source = readFileSync(new URL('../src/game/three/period-city/index.ts', import.meta.url), 'utf8');
  assert.ok(source.includes('countAttachments(this.group);'), 'the city counts its own group');
  try {
    setPicture('real');
    const real = city();
    countAttachments(real.group);
    let seen = periodCityAttachments.value;
    real.update(start, true);
    assert.equal(periodCityAttachments.value - seen, real.group.children.length, 'a course start: one per chunk');
    configureReal('city', { streamMs: 1e-6, streamMB: 1e-9 });
    const p = start + stride, key = fresh(start, p)[0]!;
    seen = periodCityAttachments.value;
    while (!chunkGroup(real, key)) { real.update(p); if (!chunkGroup(real, key)) assert.equal(periodCityAttachments.value, seen, 'slices attach nothing'); }
    assert.equal(periodCityAttachments.value, seen + 1, 'a streamed chunk counts in the frame it is attached');
    seen = periodCityAttachments.value;
    const group = chunkGroup(real, key)!;
    while (shown(group) < group.children.length) real.update(p);
    assert.equal(periodCityAttachments.value, seen, 'showing its objects counts nothing');
    // A seek far away evicts chunks: each detach counts.
    const far = p + 40 * stride;
    real.update(far, true);
    assert.ok(periodCityAttachments.value > seen, 'built and evicted chunks count');
  } finally {
    configureReal('city', defaults);
    setPicture('pixel');
  }
});

test('round 26 review3 #13: the pixel and clean pictures neither walk the chunks for hidden objects nor clear the wall-lamp slots', () => {
  const slots = realWallLamps.value;
  try {
    for (const picture of ['pixel', 'clean', 'real'] as const) {
      setPicture(picture);
      let walks = 0;
      const c = city();
      const spied = c as unknown as { reveal: (...args: unknown[]) => void; wallLampScores: number[] }, reveal = spied.reveal;
      spied.wallLampScores = [];
      spied.reveal = function (...args: unknown[]) { walks++; reveal.apply(this, args); };
      c.update(start, true);
      c.update(start + stride);
      c.update(start + stride);
      for (const slot of slots) slot.set(1, 2, 3, 7);
      c.placeSkyline(new THREE.Vector3(), 0);
      if (picture === 'real') {
        assert.ok(walks > 0, 'real: the streamed chunks\' objects are shown');
        assert.ok(slots.every(slot => slot.w !== 7), 'real: every slot placed or dark');
      } else {
        assert.equal(walks, 0, `${picture}: no walk for hidden objects`);
        assert.ok(slots.every(slot => slot.w === 7), `${picture}: the real picture's wall-lamp slots untouched`);
      }
    }
  } finally {
    for (const slot of slots) slot.set(0, 0, 0, 0);
    setPicture('pixel');
  }
});

test('round 26 review3 #14: a failed painted shop atlas builds the pixel and clean cities without it, never the real one', () => {
  const shopMeshes = (c: PeriodCity) => c.group.children.flatMap(chunk => chunk.children).filter(mesh => mesh.name.endsWith(' shop')).length;
  try {
    shopTilesFailed.value = true;
    setPicture('pixel');
    const pixel = city();
    pixel.update(start, true);
    assert.equal(shopArt.value, 0, 'pixel: the ground floors as before round 21');
    assert.equal(shopMeshes(pixel), 0);
    assert.equal(pixel.shopArt, 0);
    setPicture('real');
    const real = city();
    real.update(start, true);
    assert.equal(shopArt.value, 2, 'real: its photographed fronts do not need the painting');
    assert.ok(shopMeshes(real) > 0, 'real: the shop fronts are built');
    setPicture('clean');
    const clean = city();
    clean.update(start, true);
    assert.equal(shopArt.value, 0, 'clean: without the painting again');
    assert.equal(shopMeshes(clean), 0);
  } finally {
    shopTilesFailed.value = false;
    shopArt.value = 2;
    setPicture('pixel');
  }
});

test('the opening streets are built once before GO, stay hidden until needed and fit the existing cache', () => {
  setPicture('real');
  try {
    const real = city(), before = periodCityChunksNear(layout, start);
    Object.assign(real, { progress: start });
    real.update(start, true);
    let built = 0;
    while (!real.prepareOpening()) {
      assert.ok(++built <= 14);
      assert.equal(real.group.children.length, before.length + built);
      assert.equal(real.group.children.filter(o=>o.visible).length, before.length);
      real.update(start);
    }
    assert.ok(built >= 10);
    const key = fresh(start, start + stride)[0]!, block = chunkGroup(real, key)!;
    assert.equal(block.visible, false);
    real.update(start + stride);
    assert.equal(chunkGroup(real, key), block);
    assert.equal(block.visible, true);
    assert.equal(real.group.userData.periodCityFrame.builtThisFrame, 0);
    const whole = city();
    whole.update(start + stride, true);
    assert.deepEqual(geometryOf(block), geometryOf(chunkGroup(whole, key)!));
  } finally { setPicture('pixel'); }
});
