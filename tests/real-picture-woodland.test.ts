import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { FarLand } from '../src/game/three/period-city/far-land';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { decorateRealFarAutumn, realRouteAutumn } from '../src/game/three/real/nature-farland';
import { realCanopyTile, realTerrainUniforms, terrainOptions, updateRealTerrain } from '../src/game/three/real/nature-terrain';
import { buildStreetTree, cedarHabit, natureMaterials, realFloraTrees } from '../src/game/three/real/nature-trees';
import { paintedRidges } from '../src/game/three/real/painted-ridges';

test('cedars have distinct, stable forms while their feet, normal axes and planted heights stay intact', () => {
  const widths = new Set<number>(), foot = new THREE.Vector3(12, 3, 19);
  for (let i = 0; i < 64; i++) {
    const planted = new THREE.Matrix4().makeRotationY(i * .617).scale(new THREE.Vector3(1.4, .97, 1.4)).setPosition(foot);
    const form = cedarHabit(planted.clone(), i);
    assert.ok(form.equals(cedarHabit(planted.clone(), i)));
    assert.ok(new THREE.Vector3().setFromMatrixPosition(form).equals(foot));
    const x = new THREE.Vector3().setFromMatrixColumn(form, 0);
    const y = new THREE.Vector3().setFromMatrixColumn(form, 1);
    const z = new THREE.Vector3().setFromMatrixColumn(form, 2);
    assert.ok(Math.max(Math.abs(x.dot(y)), Math.abs(y.dot(z)), Math.abs(z.dot(x))) < 1e-8);
    assert.ok(Math.abs(y.length() - .97) < 1e-8 && y.y > .969);
    assert.ok(x.length() <= 1.400001 && z.length() <= 1.400001);
    widths.add(Math.round(x.length() * 100));
  }
  assert.ok(widths.size > 20);
});

test('cedar bark and foliage follow the same placement when the camera changes detail levels', () => {
  const planted = new THREE.Matrix4().makeRotationY(.82).setPosition(16, 11, 23);
  const original = planted.clone(), expected = cedarHabit(original.clone(), 17);
  for (const level of [0, 1] as const) {
    const parts = realFloraTrees([{ species: 'sugi', variant: 17, matrix: planted, colour: new THREE.Color() }], level);
    assert.equal(parts.length, 2);
    for (const mesh of parts) {
      assert.deepEqual(mesh.instanceMatrix.array, new Float32Array(expected.elements));
      if (mesh.name.endsWith('bark')) {
        const p = mesh.geometry.getAttribute('position'), vertex = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) {
          vertex.fromBufferAttribute(p, i).applyMatrix4(expected);
          if (vertex.y > 11 + 1.5) continue;
          assert.ok(Math.hypot(vertex.x - 16, vertex.z - 23) <= .9, 'the foot fits the roadside planting envelope');
        }
      }
      mesh.dispose();
    }
    assert.ok(planted.equals(original));
  }
});

test('the terminal shoot remains narrow at the skyline and each distant branch carries one spray', () => {
  for (const variant of [0, 1]) {
    for (const level of [0, 1, 2] as const) {
      const { bark, leaves } = buildStreetTree('sugi', 7, level, variant);
      const p = leaves.getAttribute('position');
      let top = 0, radius = 0;
      for (let i = 0; i < p.count; i++) {
        top = Math.max(top, p.getY(i));
        if (p.getY(i) > 19.67) radius = Math.max(radius, Math.hypot(p.getX(i), p.getZ(i)));
      }
      assert.ok(top > 19.8 && top < 20.2 && radius < .58 && radius > .2);
      if (level) {
        // Measure the distribution of the foliage along the leader, excluding
        // the two crossed tip cards and the opaque inner core.
        const tips = new Set<number>();
        const ix = leaves.index!, colour = leaves.getAttribute('color');
        let longBranches = 0;
        for (let i = 0; i < leaves.userData.coreFrom - 12; i += 6) {
          const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2), d = ix.getX(i + 5);
          const y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3;
          tips.add(Math.round(10 * y));
          // The spray grows from an older, shaded section within the
          // crown to a tapering, brighter tip. A detached ball of needles
          // at the branch end would miss the inner part altogether.
          const inner = Math.hypot(p.getX(a) + p.getX(d), p.getZ(a) + p.getZ(d)) / 2;
          const outer = Math.hypot(p.getX(b) + p.getX(c), p.getZ(b) + p.getZ(c)) / 2;
          if (outer > 1.6) {
            assert.ok(inner < outer * .42);
            assert.ok(p.getY(c) - p.getY(b) < (p.getY(d) - p.getY(a)) * .65);
            assert.ok(colour.getY(c) > colour.getY(d));
            longBranches++;
          }
        }
        assert.ok(longBranches > 16);
        assert.ok(tips.size >= 35 && leaves.userData.coreFrom <= 312);
      }
      bark.dispose();
      leaves.dispose();
    }
  }
});

test('mature cedar shoulders stay fuller than the slender form at all three distances', () => {
  for (const level of [0, 1, 2] as const) {
    const reach = [0, 1].map(variant => {
      const { bark, leaves } = buildStreetTree('sugi', 7, level, variant);
      const p = leaves.getAttribute('position');
      let radius = 0;
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) >= 18 && p.getY(i) < 19)
          radius = Math.max(radius, Math.hypot(p.getX(i), p.getZ(i)));
      }
      assert.ok(leaves.index!.count / 3 <= [698, 230, 174][level]!, 'existing spray budget');
      bark.dispose();
      leaves.dispose();
      return radius;
    });
    assert.ok(reach[0]! > 1.4 && reach[0]! > reach[1]! * 1.3);
    assert.ok(reach[1]! > .75);
  }
});

test('mature cedars fill out from every side above the low boughs and hide the base of the solid core', () => {
  for (const level of [0, 1, 2] as const) {
    const spread = [0, 1].map(variant => {
      const { bark, leaves } = buildStreetTree('sugi', 7, level, variant);
      try {
        const p = leaves.getAttribute('position'), core = leaves.index!.getX(leaves.userData.coreFrom);
        // Looking up the trunk, the first ring must end well inside
        // the forks. A wide, solid cap reads as a flat disk from below.
        for (let i = core; i < p.count; i++) {
          if (p.getY(i) < p.getY(core) + .4) assert.ok(Math.hypot(p.getX(i), p.getZ(i)) < .45);
        }
        // Project the sprays from all sides. A lone long branch won't
        // fill in the spaces between trees when the road turns.
        const reach = Array.from({ length: 16 }, (_, k) => {
          const x = Math.cos(k * Math.PI / 8), z = Math.sin(k * Math.PI / 8);
          let radius = 0;
          for (let i = 0; i < core; i++) if (p.getY(i) >= 9 && p.getY(i) < 14)
            radius = Math.max(radius, p.getX(i) * x + p.getZ(i) * z);
          return radius;
        });
        if (!variant) assert.ok(Math.min(...reach) > 3);
        return reach.reduce((sum, r) => sum + r) / reach.length;
      } finally {
        bark.dispose(); leaves.dispose();
      }
    });
    assert.ok(spread[0]! > 1.17 * spread[1]!);
  }
});

test('cedars retain the same spray tips, shading and gaps through the middle to far transition', () => {
  for (const variant of [0, 1]) {
    const middle = buildStreetTree('sugi', 7, 1, variant);
    const far = buildStreetTree('sugi', 7, 2, variant);
    try {
      // Only the opaque interior loses triangles. Even a small increase in
      // spray size on a coarser mesh makes gaps visibly blink against sky.
      const count = middle.leaves.userData.coreFrom as number;
      const strip = (g: THREE.BufferGeometry) => g.index!.array.slice(0, count);
      assert.equal(far.leaves.userData.coreFrom, count);
      assert.deepEqual(strip(far.leaves), strip(middle.leaves));
      assert.ok(far.leaves.index!.count < middle.leaves.index!.count);
      const end = Math.max(...strip(far.leaves)) + 1;
      for (const name of ['position', 'uv', 'normal', 'color', 'natureCrown']) {
        const data = (g: THREE.BufferGeometry) => {
          const a = g.getAttribute(name);
          return a.array.slice(0, end * a.itemSize);
        };
        assert.deepEqual(data(far.leaves), data(middle.leaves), name);
      }
    } finally {
      middle.bark.dispose(); middle.leaves.dispose();
      far.bark.dispose(); far.leaves.dispose();
    }
  }
});

test('cedar branches and fine gaps follow the same plant through the daylight and shadow passes', () => {
  function prepare(atlas: 'conifer' | 'mountain', depth: boolean) {
    const material = natureMaterials(atlas)[depth ? 'depth' : 'foliage'];
    const program = THREE.ShaderLib[depth ? 'depth' : 'standard'];
    const shader = { uniforms: THREE.UniformsUtils.clone(program.uniforms), defines: {} as Record<string, string>,
      vertexShader: program.vertexShader, fragmentShader: program.fragmentShader };
    material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    return shader;
  }
  const daylight = prepare('conifer', false), shadow = prepare('conifer', true);
  const pattern = (source: string, from: string, to: string) => {
    const start = source.indexOf(from), end = source.indexOf(to, start);
    assert.ok(start >= 0 && end > start);
    return source.slice(start, end);
  };
  for (const program of [daylight, shadow]) {
    assert.ok('NATURE_NEEDLES' in program.defines);
    const growth = pattern(program.vertexShader, 'float naturePhase', 'float natureBend');
    assert.match(growth, /if \(uv.y > .5\)/, 'leave the pine rows untouched');
    assert.doesNotMatch(growth, /cameraPosition|natureTime/);
    assert.equal(growth, pattern(daylight.vertexShader, 'float naturePhase', 'float natureBend'));
    const fans = pattern(program.fragmentShader, 'float fanDetail', 'natureAlpha -=');
    assert.equal(fans, pattern(daylight.fragmentShader, 'float fanDetail', 'natureAlpha -='));
    assert.doesNotMatch(fans, /texture|gl_FragCoord/, 'reuse the atlas coverage without extra reads or screen-space dither');
  }
  assert.ok(!prepare('mountain', false).fragmentShader.includes('float fanDetail'));
  assert.ok(daylight.fragmentShader.includes('sampledDiffuseColor.a'));
});

test('the wooded foothills avoid tree-sized spikes in the coarse ridge under the crown cutouts', () => {
  for (const route of ['hakone', 'nikko'] as const) {
    const poses = courseDrawing(localArcadeCourse(route === 'nikko' ? 2 : 0));
    const range = paintedRidges(false, poses, route);
    try {
      const { position, band } = range.geometry.attributes;
      assert.ok(range.geometry.index!.array instanceof Uint16Array);
      // Each strip alternates foot and crest. Subtract the local grade
      // so a steep climb still passes but a sawtooth skyline fails.
      for (const layer of [1, 2]) {
        let largest = 0;
        for (let i = 3; i + 2 < position.count; i += 2) {
          if (band.getX(i - 2) !== layer || band.getX(i + 2) !== layer) continue;
          const grade = (position.getY(i - 2) + position.getY(i + 2)) * .5;
          largest = Math.max(largest, Math.abs(position.getY(i) - grade));
        }
        assert.ok(largest > 0 && largest < 15, `${route}, layer ${layer}: ${largest} m`);
      }
    } finally {
      range.geometry.dispose(); range.material.dispose();
    }
  }
});

test('the surveyed basin shares the seasonal canopy and keeps its snow and upper volcano separate', () => {
  const picture = getPicture(), autumn = realRouteAutumn(), relief = terrainOptions.canopyRelief!;
  let land: FarLand | undefined;
  try {
    setPicture('real');
    const plan = streetScene('irohazaka-1986', false, true)!.distant.find(entry => entry.land)!.land!;
    land = new FarLand(plan);
    const mesh = land.group.getObjectByName('Period far land') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    assert.equal(decorateRealFarAutumn(land.group, 1), 1);
    const { uniforms, fragmentShader } = mesh.material;
    assert.equal(uniforms.natureRangeMap!.value, realCanopyTile(true));
    assert.equal(uniforms.natureCanopyRelief, realTerrainUniforms.natureCanopyRelief);
    const gradient = fragmentShader.indexOf('dFdx(canopyFace)'), summit = fragmentShader.indexOf('return;', gradient);
    const reliefPass = fragmentShader.indexOf('natureRangeContrast(canopyFace'), snow = fragmentShader.indexOf('ridge = mix(ridge, farSnow');
    assert.ok(gradient > 0 && gradient < summit && summit < reliefPass && reliefPass < snow);
    assert.equal(decorateRealFarAutumn(land.group, 0), 0);
    assert.equal(uniforms.natureRangeMap!.value, realCanopyTile(false));
    assert.equal(mesh.material.fragmentShader, fragmentShader);
    for (const value of [-1, .45, 2]) {
      terrainOptions.canopyRelief = value;
      updateRealTerrain();
      assert.equal(uniforms.natureCanopyRelief!.value, Math.max(0, Math.min(1, value)));
    }
  } finally {
    terrainOptions.canopyRelief = relief;
    updateRealTerrain();
    if (land) {
      decorateRealFarAutumn(land.group, autumn);
      land.dispose();
    }
    setPicture(picture);
  }
});
