import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { illustratedPort } from '../src/game/three/period-city/port-fronts';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { PeriodPeople } from '../src/game/three/period-city/people';
import { SPRITE_LADDER_ROWS } from '../src/game/three/period-city/street-sprites';
import { StreetWalkers } from '../src/game/three/period-city/walkers';
import { installWalkerDetail, WALKER_INDEX_FILE } from '../src/game/three/period-city/walker-detail';

const poses = [0, 6000].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 6 }));
const street = createPeriodCityLayout({ length: 6000, circuit: false, poses }, { groundHeightAt: () => null, districtAt: () => 'onsen' });

test('Nikkō school-trip companions keep their paths and vary their coats, strides and posture on both pavements', () => {
  const old = getPicture();
  try {
    setPicture('real');
    const road = localArcadeCourse(2);
    const layout = createPeriodCityLayout({ length: road.finish, circuit: false, poses: courseDrawing(road) },
      { ...arcadePeriodScenery(2, road.roadRevision, road.periodWidths), real: true, groundHeightAt: () => 0 });
    const people = new PeriodPeople(undefined, undefined, ['a.png', 'b.png']);
    type Figure = { row: number; side: number; p: number; e: number; phase: number; span: number; step: number;
      turn?: number; scale: number; facing: number; tint?: number };
    const cast = people as unknown as { station(l: typeof layout, k: number): Figure[] };
    const groups = () => Array.from({ length: 12 }, (_, i) => cast.station(layout, 70 + i));
    const before = groups(), sides = new Set<number>(), dyes = new Set<number>();
    for (const station of before) for (let i = 1; i < station.length; i++) {
      const a = station[i - 1]!, b = station[i]!;
      if (!a.span || a.phase !== b.phase || SPRITE_LADDER_ROWS[a.row]!.name !== 'schoolgirl') continue;
      sides.add(a.side);
      assert.equal(a.side, b.side);
      assert.ok(a.turn! * b.turn! < 0 && a.turn! * (b.e - a.e) * a.side * a.facing > 0);
      assert.ok(Math.abs(b.step - a.step - .5) > .0001);
      assert.ok(Math.abs(b.scale - a.scale) >= .028);
      if (SPRITE_LADDER_ROWS[b.row]!.name !== 'schoolboy') {
        assert.notEqual(!!a.tint, !!b.tint);
        dyes.add(a.tint!); dyes.add(b.tint!);
      }
    }
    assert.equal(sides.size, 2);
    assert.ok(dyes.size >= 3);
    people.clear();
    assert.deepEqual(groups(), before, 'streaming out and back restores the same classmates');
  } finally { setPicture(old); }
});

test('each portrait follows a single connected face, including the nose, lips and eyes', () => {
  const rows = SPRITE_LADDER_ROWS.flatMap((row, i) => ['walker', 'cheer', 'signal', 'rider'].includes(row.layout) ? [i] : []);
  const walkers = new StreetWalkers(rows.length);
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), rows.length);
  const attribute = () => new THREE.InstancedBufferAttribute(new Float32Array(4 * rows.length), 4);
  const a = attribute(), b = attribute();
  rows.forEach((row, i) => {
    a.setX(i, row);
    b.setZ(i, 1);
  });
  walkers.update(cards, a, b, { x: 0, z: 0 }, 0, 1);
  const { mesh } = walkers, index = mesh.geometry.getIndex()!;
  const part = mesh.geometry.getAttribute('garment'), p = mesh.geometry.getAttribute('position');
  const outfit = (name: string) => mesh.getGeometryIdAt(rows.findIndex(row => SPRITE_LADDER_ROWS[row]!.name === name));
  assert.equal(outfit('obaachan-painted'), outfit('obaachan'), 'repainted cards reuse the original model');
  for (const [instance, row] of rows.entries()) {
    const range = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(instance))!;
    const edges = new Map<number, number[]>();
    for (let i = range.indexStart; i < range.indexStart + range.indexCount; i += 3) {
      const triangle = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      if (part.getW(triangle[0]!) < 48) continue;
      for (const v of triangle) {
        assert.equal(part.getW(v), part.getW(triangle[0]!));
        if (!edges.has(v)) edges.set(v, []);
        edges.get(v)!.push(...triangle);
      }
    }
    const name = SPRITE_LADDER_ROWS[row]!.name;
    assert.ok(edges.size, name);
    const connected = new Set<number>([edges.keys().next().value!]);
    for (const vertex of connected) for (const adjacent of edges.get(vertex)!) connected.add(adjacent);
    assert.equal(connected.size, edges.size, name);
    const profile = (y: number) => Math.max(...[...connected].filter(v => Math.abs(p.getY(v) - y) < .008).map(v => p.getZ(v)));
    const eyes = profile(1.578), lips = profile(1.51), nose = profile(1.545);
    assert.ok(eyes > .09 && lips > .09 && nose > Math.max(eyes, lips) + .01, name);
  }
});

test('close 3D walkers follow the same cast, placement, clock and weather as the street crowd', () => {
  const old = getPicture();
  try {
    for (const picture of ['pixel', 'clean'] as const) {
      setPicture(picture);
      const people = new PeriodPeople();
      assert.equal(people.walkers, null);
      assert.equal(people.mesh.geometry.getAttribute('spriteCovered'), undefined);
    }
    setPicture('real');
    const people = new PeriodPeople(undefined, undefined, ['a.png', 'b.png']);
    const { mesh, covered } = people.walkers!;
    assert.ok(mesh.isBatchedMesh && mesh.receiveShadow && mesh.castShadow && mesh.customDepthMaterial);
    assert.ok(!mesh.userData.pixelInhabitant);
    assert.ok(mesh.geometry.getAttribute('position').count < 65536);
    for (const attr of Object.values(mesh.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
    const a = people.mesh.geometry.getAttribute('spriteA'), b = people.mesh.geometry.getAttribute('spriteB');
    const source = new THREE.Matrix4(), actual = new THREE.Matrix4(), pose = new THREE.Vector4(), bounds = new THREE.Box3();
    let dry = 0, wet = 0, standing = 0, walking = 0, distant = 0;
    function snapshot(p: number, t: number, rain: number) {
      people.update(street, p, t, rain);
      const seen: number[][] = [];
      for (let i = 0; i < people.mesh.count; i++) {
        people.mesh.getMatrixAt(i, source);
        const row = SPRITE_LADDER_ROWS[a.getX(i)]!, z = source.elements[14];
        const modelled = row.layout === 'walker' || row.layout === 'rider' || row.layout === 'signal' || row.layout === 'cheer';
        if (!modelled || Math.abs(z - p) > 75) {
          assert.equal(covered.getX(i), 0);
          distant++;
        } else if (Math.abs(z - p) < 60) assert.equal(covered.getX(i), 1);
        if (!covered.getX(i)) continue;
        const id = seen.length;
        assert.ok(mesh.getVisibleAt(id));
        mesh.getMatrixAt(id, actual);
        assert.deepEqual(actual.elements.slice(12), source.elements.slice(12));
        assert.ok(Math.abs(Math.sin(b.getX(i)) - actual.elements[8] / actual.elements[5]) < 1e-6);
        mesh.getBoundingBoxAt(mesh.getGeometryIdAt(id), bounds);
        assert.equal(bounds.min.y, 0);
        if (row.name.startsWith('umbrella-')) {
          wet++;
          assert.equal(rain, 1);
          assert.ok(bounds.max.y > 2 && bounds.max.x - bounds.min.x >= 1);
        } else if (row.layout === 'cheer') {
          assert.ok(bounds.max.y > 1.9 && bounds.max.y < 2);
        } else {
          dry++;
          assert.ok(bounds.max.y >= 1.65 && bounds.max.y < 1.8);
        }
        mesh.getColorAt(id, pose);
        if (a.getZ(i) === 1 || row.layout === 'rider') {
          walking++;
          assert.ok(Math.hypot(pose.x, pose.y) > .55);
        } else {
          standing++;
          assert.equal(Math.hypot(pose.x, pose.y), 0);
        }
        assert.equal(pose.w, b.getW(i));
        seen.push([...actual.elements, ...pose.toArray(), mesh.getGeometryIdAt(id)]);
      }
      for (let i = seen.length; i < mesh.instanceCount; i++) assert.ok(!mesh.getVisibleAt(i));
      return seen;
    }
    const first = snapshot(540, 2, 1);
    assert.notDeepEqual(snapshot(540, 2.18, 1), first);
    for (let p = 700; p < 2600; p += 230) {
      snapshot(p, 2, 0);
      snapshot(p, 2, 1);
    }
    assert.ok(dry && wet && standing && walking && distant);
    assert.deepEqual(snapshot(540, 2, 1), first);
    people.clear();
    for (let i = 0; i < mesh.instanceCount; i++) assert.ok(!mesh.getVisibleAt(i));
  } finally { setPicture(old); }
});

test('SORA flags cover both kerbs past the race line, including on open roads with a run-up', () => {
  const old = getPicture();
  try {
    setPicture('real');
    const grid = createPeriodCityLayout({
      length: 6000, circuit: false, poses: [{ ...poses[0]!, p: -100, z: -100 }, ...poses],
    }, { groundHeightAt: () => null, districtAt: () => 'onsen' });
    const flag = new THREE.Texture();
    const people = new PeriodPeople(undefined, undefined, ['a.png', 'b.png'], flag);
    const a = people.mesh.geometry.getAttribute('spriteA'), b = people.mesh.geometry.getAttribute('spriteB');
    const { mesh, covered } = people.walkers!;
    const snapshot = (time: number) => {
      people.update(grid, 55, time);
      const points: number[][] = [], phase = new Set<number>();
      const side = [0, 0];
      for (let i = 0; i < people.mesh.count; i++) {
        if (SPRITE_LADDER_ROWS[a.getX(i)]!.layout !== 'cheer') continue;
        const m = people.mesh.instanceMatrix.array, x = m[16 * i + 12]!, z = m[16 * i + 14]!;
        if (z < 35 || z > 100) continue;
        assert.equal(covered.getX(i), 1);
        assert.ok(Math.abs(x) >= 7 && Math.abs(x) <= 7.61);
        assert.ok(b.getY(i) > 0);
        phase.add(a.getW(i) >= .5 ? 1 : 0);
        side[Number(x > 0)]++;
        points.push([x, z, b.getY(i), a.getW(i)]);
      }
      assert.ok(side.every(n => n >= 5), String(side));
      assert.equal(phase.size, 2);
      return points;
    };
    const points = snapshot(.1);
    assert.deepEqual(snapshot(.38), points);
    const compiled = (material: THREE.Material) => {
      const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
      material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
      return shader;
    };
    const colour = compiled(mesh.material as THREE.Material), depth = compiled(mesh.customDepthMaterial!);
    assert.equal(colour.uniforms.supporterFlag!.value, flag);
    assert.equal(colour.uniforms.flagClock, depth.uniforms.flagClock);
    assert.equal(colour.uniforms.flagView, depth.uniforms.flagView);
    // A change in Three's shadow chunk must not silently bring the
    // rotating screen-space dot pattern back to the close faces.
    assert.match(colour.fragmentShader, /vogelDiskSample/);
    assert.doesNotMatch(colour.fragmentShader, /interleavedGradientNoise\(\s*gl_FragCoord\.xy/);
    assert.equal(depth.uniforms.flagClock!.value, .38);
    // The print stays full-size even while the shared twill and the
    // doubled edges fade out. Only the colour pass needs the fabric.
    const shader = colour.fragmentShader;
    const cloth = shader.slice(shader.indexOf('if (layer == 16.)'), shader.indexOf('} else if (layer == 33.'));
    assert.ok(cloth.includes('textureGrad(supporterFlag, panel.xy'));
    assert.ok(cloth.includes('textureLod(wardrobeSheet'));
    assert.ok(cloth.includes('wardrobeReady > .5 && detail > 0.'));
    assert.ok(cloth.includes('warp ='));
    // A sewn sleeve and a loose flag need different normal relief.
    // The flag must still reach the stronger fold path.
    assert.match(shader, /if \(woven\) \{[^{}]*threadHeight \* inversesqrt[^{}]*\} else if \(layer >= 0\. && layer <= 16\.\) \{\s*normal = normalize\(normal - relief/);
    // A shop can light the reverse of a flag, but a shadowed flag
    // must not glow. Keep Three's light loop for spotlight culling.
    assert.ok(shader.includes('#define RE_Direct flagDirect') && shader.includes('#include <lights_fragment_begin>'));
    assert.match(shader, /flagTransmission \* back \* light\.color/);
    assert.ok(shader.indexOf('flagTransmission * walkNight') > shader.indexOf('#include <aomap_fragment>'),
      'screen-space occlusion of the front cannot block light arriving at the back');
    assert.doesNotMatch(cloth, /totalEmissiveRadiance/);
    assert.doesNotMatch(depth.fragmentShader, /wardrobeSheet|supporterFlag|flagTransmission/);
    // A contraction of the UVs or a change in the flat sheet's aspect
    // ratio would alter the emblem and stretch the hem on one axis.
    const dimensions = /vec2 cut = vec2\(([\d.]+), ([\d.]+)\)/.exec(cloth);
    assert.ok(dimensions);
    const pos = mesh.geometry.getAttribute('position');
    const part = mesh.geometry.getAttribute('garment'), uv = mesh.geometry.getAttribute('pattern');
    const cols = new Set<number>(), rows = new Set<number>();
    for (let i = 0; i < part.count; i++) {
      if (part.getW(i) !== 16) continue;
      assert.equal(part.getX(i), 4);
      assert.ok(Math.abs(pos.getX(i) - .318 - uv.getX(i) * Number(dimensions[1])) < 1.e-6);
      assert.ok(Math.abs(pos.getY(i) - 1.66 - uv.getY(i) * Number(dimensions[2])) < 1.e-6);
      cols.add(uv.getX(i)); rows.add(uv.getY(i));
    }
    assert.ok(cols.size > 8 && rows.size > 3 && cols.has(0) && cols.has(1) && rows.has(0) && rows.has(1));
  } finally { setPicture(old); }
});

test('a cheer parts the lips around a recessed mouth and closes back onto the same portrait', t => {
  const walkers = new StreetWalkers(1);
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), 1);
  const row = SPRITE_LADDER_ROWS.findIndex(r => r.layout === 'cheer');
  walkers.update(cards, new THREE.InstancedBufferAttribute(new Float32Array([row, 0, 0, .2]), 4),
    new THREE.InstancedBufferAttribute(new Float32Array([0, 1, 1, 0]), 4), { x: 0, z: 0 }, 2, 1);
  const { mesh } = walkers;
  t.after(() => { cards.dispose(); mesh.dispose(); });
  const g = mesh.geometry, pos = g.getAttribute('position'), panel = g.getAttribute('pattern');
  const cloth = g.getAttribute('garment');
  assert.ok(g.index!.array instanceof Uint16Array);
  const { vertexStart, vertexCount } = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(0))!;
  const all = Array.from({ length: vertexCount }, (_, i) => i + vertexStart);
  const lips = all.filter(v => cloth.getW(v) >= 48 && Math.abs(pos.getY(v) - 1.51) < .001 && pos.getZ(v) > .1);
  const vault = all.filter(v => cloth.getW(v) === 31), teeth = all.filter(v => cloth.getW(v) === 32);
  assert.ok(lips.length > 8 && vault.length > lips.length && teeth.length > 12);
  // Every contact on the inset piece has a matching point and motion
  // on the photographed face. Otherwise a bright shop shines through.
  for (const v of lips) {
    assert.ok(vault.some(k => pos.getX(v) === pos.getX(k) && pos.getY(v) === pos.getY(k)
      && pos.getZ(v) === pos.getZ(k) && panel.getY(v) === panel.getY(k)));
  }
  const middle = lips.filter(v => pos.getX(v) === 0);
  assert.equal(middle.length, 2);
  const gap = (weight: number) => {
    const y = middle.map(v => pos.getY(v) + weight * panel.getY(v));
    return Math.max(...y) - Math.min(...y);
  };
  assert.ok(gap(0) < .001 && gap(1) >= .016 && gap(1) < .022);
  // Moving the peaks of the upper lip independently keeps the central
  // dip visible. No turn of the jaw may fold the inset back onto itself.
  const upperLift = Math.max(...middle.map(v => panel.getY(v)));
  for (const side of [-1, 1]) {
    assert.ok(lips.some(v => Math.sign(pos.getX(v)) === side && panel.getY(v) > upperLift + .0008));
  }
  for (const x of new Set(lips.filter(v => panel.getY(v) > 0).map(v => pos.getX(v)))) {
    const strip = vault.filter(v => pos.getX(v) === x).sort((a, b) => panel.getX(a) - panel.getX(b));
    assert.equal(panel.getX(strip[0]!), 0);
    assert.equal(panel.getX(strip.at(-1)!), 1);
    assert.ok(strip.some(v => panel.getX(v) > .7 && panel.getX(v) < .9), 'tongue behind the lower lip');
    for (const weight of [0, 1]) {
      const y = strip.map(v => pos.getY(v) + weight * panel.getY(v));
      assert.ok(y.every((h, i) => !i || h < y[i - 1]!));
    }
  }
  assert.ok(teeth.every(v => panel.getY(v) === 0 && pos.getZ(v) < pos.getZ(middle[0]!) - .004));
  assert.ok(vault.some(v => pos.getX(v) === 0 && pos.getZ(v) < .1));
  // Geometry and timing are identical under the street lights and in
  // their shadow maps. Eyelid detail is on the portrait only.
  const material = (m: THREE.Material) => {
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
    m.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    return shader;
  };
  const colour = material(mesh.material as THREE.Material), depth = material(mesh.customDepthMaterial!);
  const pose = (s: string) => s.slice(s.indexOf('float phrase'), s.indexOf('vec3 flagNormal'));
  assert.ok(pose(colour.vertexShader).includes('float jaw = pattern.y * cheer'));
  assert.equal(pose(colour.vertexShader), pose(depth.vertexShader));
  const wave = (s: string) => s.slice(s.indexOf('vec3 flagNormal'), s.indexOf('float body = smoothstep'));
  assert.match(wave(colour.vertexShader), /pronation \* \(posed.xz - grip\)/);
  assert.equal(wave(colour.vertexShader), wave(depth.vertexShader), 'wrist and hoist turn together in both passes');
  // Ease the free sleeve over the elbow. At the pocket, the hand and
  // the cuff must already have reached the full angle of the wrist.
  const fold = colour.vertexShader.match(/float fold = ([\d.]+) \* smoothstep\(\.0,([\d.]+),([\d.]+) - position.y\)/);
  assert.ok(fold);
  const angle = (y: number) => Number(fold[1]) * THREE.MathUtils.smoothstep(Number(fold[3])-y, 0, Number(fold[2]));
  assert.equal(angle(1.18), 0);
  assert.equal(angle(.98), .65);
  assert.equal(angle(.84), .65);
  for (let y = .98; y < 1.18; y += .005) {
    assert.ok(angle(y) - angle(y + .005) < .027, 'no sharp turn across a 5 mm strip');
  }
  assert.match(colour.vertexShader, /float blink/);
  assert.match(depth.vertexShader, /float blink/);
  const lids = (s: string) => s.slice(s.indexOf('float lidClose'), s.indexOf('float breath'));
  assert.match(lids(colour.vertexShader), /lidClose \* pattern.z/);
  assert.equal(lids(depth.vertexShader), lids(colour.vertexShader), 'the eyelids move in the shadow pass too');
});

test('the curved bill and tied cotton band fit the supporter above the eyes in a single indexed batch', t => {
  const walkers = new StreetWalkers(1);
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), 1);
  const row = SPRITE_LADDER_ROWS.findIndex(r => r.layout === 'cheer');
  walkers.update(cards, new THREE.InstancedBufferAttribute(new Float32Array([row, 0, 0, 0]), 4),
    new THREE.InstancedBufferAttribute(new Float32Array([0, .8, 1, 0]), 4), { x: 0, z: 0 }, 0, 1);
  const { mesh } = walkers, g = mesh.geometry;
  t.after(() => { cards.dispose(); mesh.dispose(); });
  const { vertexStart, vertexCount, indexStart, indexCount } = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(0))!;
  const part = g.getAttribute('garment'), p = g.getAttribute('position'), indices = g.index!;
  assert.ok(indices.array instanceof Uint16Array);
  const points = (layer: number) => Array.from({ length: vertexCount }, (_, i) => vertexStart + i)
    .filter(i => part.getW(i) === layer).map(i => new THREE.Vector3().fromBufferAttribute(p, i));
  const peak = points(23).filter(v => v.z > .04);
  const front = peak.filter(v => v.z > .19);
  assert.ok(front.length > 1 && front.every(v => v.y > 1.59));
  assert.ok(peak.some(v => Math.abs(v.x) > .09 && v.y < 1.595), 'bill curves down at the temple');
  const band = points(28);
  assert.ok(band.some(v => v.z > .12 && v.y > 1.635));
  assert.ok(band.every(v => v.z < .08 || v.y > 1.58));
  assert.ok(band.some(v => v.z < -.1 && v.y < 1.58), 'cotton angles down to the knot');
  const tails = points(29).filter(v => v.y < 1.45);
  assert.deepEqual(new Set(tails.map(v => Math.sign(v.x))), new Set([-1, 1]));
  for (let i = indexStart; i < indexStart + indexCount; i += 3) {
    const ids = [indices.getX(i), indices.getX(i + 1), indices.getX(i + 2)];
    const layer = part.getW(ids[0]!);
    if (![18, 23, 28, 29, 30].includes(layer)) continue;
    assert.ok(ids.every(v => part.getW(v) === layer && part.getZ(v) === 2));
    const [a, b, c] = ids.map(v => new THREE.Vector3().fromBufferAttribute(p, v));
    assert.ok(new THREE.Triangle(a, b, c).getArea() > 1e-9, 'no degenerate stitches');
  }
});

test('supporters change pace between strokes and resume on the same beat after a camera cut', () => {
  const walkers = new StreetWalkers(1), pose = new THREE.Vector4();
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), 1);
  const row = SPRITE_LADDER_ROWS.findIndex(r => r.layout === 'cheer');
  const a = new THREE.InstancedBufferAttribute(new Float32Array([row, 0, 0, 0]), 4);
  const b = new THREE.InstancedBufferAttribute(new Float32Array([0, .8, 1, 0]), 4);
  const at = (time: number) => {
    walkers.update(cards, a, b, { x: 0, z: 0 }, time, 1);
    walkers.mesh.getColorAt(0, pose);
    assert.equal(Math.hypot(pose.x, pose.y), 0, 'feet stay planted');
    return pose.z;
  };
  for (const seed of [.03, .34, .81]) {
    a.setW(0, seed);
    let prior = at(0), slow = Infinity, fast = 0;
    for (let i = 1; i <= 300; i++) {
      const t = i / 30, phase = at(t);
      const nominal = 2 * Math.PI * (seed + t * b.getY(0));
      assert.ok(Math.abs(phase - nominal) < .5, 'stay close to the distant card tempo');
      const step = phase - prior;
      assert.ok(step > 0 && step < .27, 'no pauses, jumps or backward phase changes');
      slow = Math.min(slow, step);
      fast = Math.max(fast, step);
      prior = phase;
    }
    assert.ok(fast > 1.35 * slow);
    const before = at(1.71);
    walkers.update(cards, a, b, { x: 0, z: 120 }, 8, 1);
    assert.equal(walkers.covered.getX(0), 0);
    assert.equal(at(1.71), before);
  }
});

test('the close batch keeps the fingers wrapped around the pole and either hand in view', () => {
  const walkers = new StreetWalkers(1);
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), 1);
  const row = SPRITE_LADDER_ROWS.findIndex(r => r.layout === 'cheer');
  walkers.update(cards, new THREE.InstancedBufferAttribute(new Float32Array([row, 0, 0, 0]), 4),
    new THREE.InstancedBufferAttribute(new Float32Array([0, .8, 1, 0]), 4), { x: 0, z: 0 }, 0, 1);
  const { mesh } = walkers, bounds = new THREE.Sphere();
  const id = mesh.getGeometryIdAt(0);
  const { vertexStart, vertexCount, indexStart, indexCount } = mesh.getGeometryRangeAt(id)!;
  const part = mesh.geometry.getAttribute('garment'), p = mesh.geometry.getAttribute('position');
  const panel = mesh.geometry.getAttribute('pattern'), index = mesh.geometry.index!;
  const grip: THREE.Vector3[] = [];
  const shaft: number[] = [], button: THREE.Vector3[] = [], hoist: number[] = [];
  for (let i = vertexStart; i < vertexStart + vertexCount; i++) {
    assert.equal(part.getZ(i), 2, 'every part of the supporter shares the wave clock');
    if (part.getX(i) !== 4) continue;
    if (part.getW(i) === 19) grip.push(new THREE.Vector3().fromBufferAttribute(p, i));
    if (part.getW(i) === 16 && panel.getX(i) === 0) hoist.push(p.getY(i));
    if (part.getW(i) === 33) {
      assert.ok(Math.abs(Math.hypot(p.getX(i) - .318, p.getZ(i) - .25) - .007) < 1.e-6, '14 mm shaft');
      shaft.push(p.getY(i));
    }
    if (part.getW(i) < 0 && p.getY(i) > 1.95) button.push(new THREE.Vector3().fromBufferAttribute(p, i));
  }
  assert.ok(Math.min(...shaft) < 1.484 && Math.max(...shaft) >= Math.max(...hoist), 'pole reaches from palm to top of sleeve');
  const base = Math.min(...button.map(v => v.y));
  assert.ok(Math.abs(base - Math.max(...hoist)) < .001, 'button rests on the top hem');
  const radius = (v: THREE.Vector3) => Math.hypot(v.x - .318, v.z - .25);
  const top = Math.max(...button.map(v => v.y));
  assert.ok(button.some(v => v.y > base && v.y < top && radius(v) > .01)
    && button.every(v => v.y !== top || radius(v) < .007), 'turned shoulder and tapered crown');
  // Cross-sections through the four fingers on the 14 mm shaft. Each
  // curls back behind the wood on both sides and touches its front.
  for (const y of [1.484, 1.50, 1.518, 1.537]) {
    const slice = grip.filter(v => Math.abs(v.y - y) < .005);
    assert.ok(slice.some(v => v.x < .304 && v.z < .247), 'fingertip');
    assert.ok(slice.some(v => v.x > .334 && v.z < .247), 'knuckle');
    assert.ok(slice.some(v => Math.abs(v.x - .318) < .005 && Math.abs(v.z - .257) < .003), 'shaft contact');
  }
  assert.ok(grip.some(v => v.y > 1.52 && v.z > .284), 'opposing thumb crosses the fingers');
  // The palm, each finger and the thumb are separate closed surfaces.
  // Cast a ray out from each root to catch detached fingers, even ones
  // that still look plausible when seen from the front of the crowd.
  const palm: THREE.Triangle[] = [], fingers: THREE.Triangle[] = [];
  const point = (v: number) => new THREE.Vector3().fromBufferAttribute(p, v);
  for (let i = indexStart; i < indexStart + indexCount; i += 3) {
    const v = index.getX(i);
    if (part.getX(v) !== 4 || part.getW(v) !== 19) continue;
    const triangle = new THREE.Triangle(point(v), point(index.getX(i + 1)), point(index.getX(i + 2)));
    if (panel.getZ(v) < 1.5) palm.push(triangle);
    else if (panel.getZ(v) < 4.5) fingers.push(triangle);
  }
  const ray = new THREE.Ray(), hit = new THREE.Vector3();
  const contacts = new Set<number>();
  let roots = 0, thumb = false;
  for (let v = vertexStart; v < vertexStart + vertexCount; v++) {
    if (part.getX(v) !== 4 || part.getW(v) !== 19 || panel.getZ(v) < 1.5) continue;
    const q = point(v);
    if (panel.getX(v) === 0) {
      ray.origin.copy(q);
      const exits = palm.filter(({ a, b, c }) => ray.intersectTriangle(a, b, c, false, hit));
      assert.equal(exits.length % 2, 1, 'root must stay inside the palm');
      roots++;
    }
    if (panel.getZ(v) > 4.5) {
      if (panel.getX(v) > .7 && fingers.some(f => f.closestPointToPoint(q, hit).distanceTo(q) < .002)) thumb = true;
    } else {
      const radius = Math.hypot(q.x - .318, q.z - .25);
      assert.ok(radius > .006, 'a curled finger cannot cut through the shaft');
      if (radius < .0075) contacts.add(Math.round(q.y * 100));
    }
  }
  assert.ok(roots >= 5 && thumb, 'the thumb pad reaches across the fingers');
  assert.equal(contacts.size, 4, 'all four fingers reach the shaft within half a millimetre');
  mesh.getBoundingSphereAt(id, bounds);
  for (const hand of [-1, 1]) {
    assert.ok(bounds.containsPoint(new THREE.Vector3(hand * .15, 0, .18)), 'shoes');
    assert.ok(bounds.containsPoint(new THREE.Vector3(hand * .84, 2.07, .32)), 'upright flag');
    assert.ok(bounds.containsPoint(new THREE.Vector3(hand * 1.16, 1.76, .32)), 'outward swing');
  }
});

test('the port grid has flag bearers behind the rail on both sides, clear of the warehouse apron', () => {
  const old = getPicture();
  try {
    setPicture('real');
    const drive = localArcadeCourse(1);
    const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
    const plan = illustratedPort(arcadePeriodScenery(1, drive.roadRevision, drive.periodWidths));
    const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: () => 0 });
    const people = new PeriodPeople(undefined, undefined, ['a.png', 'b.png']);
    const a = people.mesh.geometry.getAttribute('spriteA');
    function inspect() {
      const sides = new Set<number>();
      for (let i = 0; i < people.mesh.count; i++) {
        const m = people.mesh.instanceMatrix.array, x = m[16*i+12]!, z = m[16*i+14]!;
        // On the straight before the bend, x drifts less than five cm.
        if (z < 0 || z > 62) continue;
        assert.ok(Math.abs(x) > 8.9 && Math.abs(x) < 9.4, 'on the raised pavement');
        if (x < 0) assert.ok(z < 36.1 || z > 53.9, 'clear of the shared Sanei loading apron');
        if (SPRITE_LADDER_ROWS[a.getX(i)]!.layout === 'cheer') sides.add(Math.sign(x));
      }
      return sides;
    }
    people.update(layout, 32, .7, 1);
    assert.deepEqual(inspect(), new Set([-1, 1]));
    people.update({ ...layout, street: { ...layout.street, raceCrowds: false } }, 32, .7, 1);
    assert.equal(inspect().size, 0, 'working streets do not acquire a race crowd');
  } finally { setPicture(old); }
});

test('the far kerb and shadow map share lighter triangles while zoom restores the full pose', async t => {
  const walkers = new StreetWalkers(1);
  const { mesh } = walkers;
  t.after(() => mesh.dispose());
  await walkers.ready;
  const bytes = await readFile(new URL('../public/'+WALKER_INDEX_FILE,import.meta.url));
  await installWalkerDetail(mesh,new Uint8Array(bytes).buffer);
  const camera = new THREE.PerspectiveCamera(58,1,.1,100);
  const draw = mesh.customSort!;
  const ranges = [4,32,62].map(z => ({start:0,count:0,z}));
  const full = mesh.getGeometryRangeAt(0)!;
  for (const range of ranges) {
    range.start = full.indexStart;
    range.count = full.indexCount;
  }
  draw.call(mesh,ranges,camera);
  const [near,middle,far] = ranges;
  assert.equal(near!.count, full.indexCount);
  assert.ok(middle!.count < .4 * full.indexCount && middle!.count > far!.count);
  assert.ok(far!.count > 0 && far!.count < .2 * full.indexCount);
  const index = mesh.geometry.index!;
  for (let i=far!.start; i<far!.start+far!.count; i++) {
    const v = index.getX(i);
    assert.ok(v >= full.vertexStart && v < full.vertexStart + full.vertexCount);
  }
  camera.zoom = 3;
  camera.updateProjectionMatrix();
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0,-.8,-32));
  mesh.setVisibleAt(0,true);
  mesh.setMatrixAt(mesh.addInstance(0),new THREE.Matrix4().makeTranslation(0,-.8,4));
  let count = 0;
  mesh.setCustomSort(function (list, camera) {
    assert.equal(list.length,1,'off-screen actor culled before detail selection');
    draw.call(this,list,camera);
    count = list[0]!.count;
  });
  const pass = [{} as THREE.WebGLRenderer,new THREE.Scene(),camera] as const;
  const group = new THREE.Group();
  mesh.onBeforeShadow(...pass,camera,mesh.geometry,mesh.customDepthMaterial!,group);
  assert.equal(count,far!.count);
  mesh.onAfterShadow(...pass,camera,mesh.geometry,mesh.customDepthMaterial!,group);
  mesh.onBeforeRender(...pass,mesh.geometry,mesh.material,group);
  assert.equal(count,near!.count);
  camera.zoom = 1;
  camera.updateProjectionMatrix();
  mesh.onBeforeRender(...pass,mesh.geometry,mesh.material,group);
  assert.equal(count,middle!.count);
  const large = {getRenderTarget:()=>({height:2160})} as THREE.WebGLRenderer;
  mesh.onBeforeRender(large,pass[1],camera,mesh.geometry,mesh.material,group);
  assert.equal(count,near!.count,'a resolved close-up keeps the same detail as optical zoom');
});
