import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { basinRanges } from '../src/game/three/real/basin-ranges';
import { realLight } from '../src/game/three/real/light-state';
import { GroundCover, type GroundSite } from '../src/game/three/real/nature-ground';
import { buildStreetTree, GROUND } from '../src/game/three/real/nature-trees';

test('each basin faces the current key and measures its treeline in metres on all three slopes', () => {
  const cloud = realLight.cloud;
  for (const basin of ['kasuga', 'aizu', 'daiya'] as const) {
    const { geometry, material } = basinRanges(basin, true);
    try {
      const profile = geometry.getAttribute('profile'), position = geometry.getAttribute('position');
      assert.equal(profile.count, position.count);
      assert.ok(geometry.index!.array instanceof Uint16Array);
      assert.equal(material.uniforms.rangeKey!.value, realLight.key.direction);
      for (const overcast of [.08, .91]) {
        realLight.cloud = overcast;
        assert.equal(material.uniforms.rangeCloud!.value, overcast);
      }
      const normal = new THREE.Vector3(), climb = new THREE.Vector3(), base = new THREE.Vector3();
      for (let i = 0; i < profile.count; i += 3) {
        base.fromBufferAttribute(position, i);
        climb.fromBufferAttribute(position, i + 2).sub(base).normalize();
        for (let j = i; j <= i + 2; j++) {
          normal.fromBufferAttribute(profile, j);
          assert.ok(Math.abs(normal.length() - 1) < 1e-6 && normal.y > 0);
          assert.ok(Math.abs(normal.dot(climb)) < .00001);
          assert.ok(Math.abs(position.getY(j) + profile.getW(j) - position.getY(i + 2)) < .001);
        }
      }
    } finally {
      realLight.cloud = cloud;
      geometry.dispose();
      material.dispose();
    }
  }
});

test('bank plants share a root, curve into the light and stay inside the full planting envelope', () => {
  const cover = new GroundCover();
  const site: GroundSite = {
    length: 45, from: 0, to: 45, circuit: false, season: 'spring',
    pose: p => ({ x: 0, y: 0, z: p, width: 4, heading: 0 }),
    groundAt: () => 0, clear: () => true, cover: () => 'wood',
  };
  for (const season of ['summer', 'spring', 'autumn'] as const) {
    cover.setCourse({ ...site, season });
    cover.place(22, new THREE.Vector3(0, 1.7, 22));
    const radius = season === 'autumn' ? .69 : .5;
    const plants = cover.group.children.filter(m => m instanceof THREE.InstancedMesh && !m.name.includes('thickets'));
    assert.equal(plants.length, 5);
    for (const plant of plants) {
      assert.ok(plant instanceof THREE.InstancedMesh);
      const geometry = plant.geometry, p = geometry.getAttribute('position');
      const uv = geometry.getAttribute('uv'), colour = geometry.getAttribute('color');
      assert.ok(geometry.index!.count <= 24 * 3);
      let roots = 0;
      const tipHeights = new Set<number>();
      for (let i = 0; i < p.count; i++) {
        const d = Math.hypot(p.getX(i), p.getZ(i));
        assert.ok(d <= radius + 1e-6);
        if (season !== 'autumn') {
          assert.ok(uv.getY(i) >= GROUND.sasa[0]![1] - 1e-5 || uv.getX(i) >= GROUND.moss[0] - 1e-5,
            'no orange seedlings beneath green crowns');
        }
        if (p.getY(i) === 0 && d < 1e-6) {
          roots++;
          assert.ok(colour.getY(i) < .51);
        }
        if (p.getY(i) > .82 && d < radius * .6) {
          assert.ok(d > .08 && colour.getY(i) > 1);
          tipHeights.add(p.getY(i));
        }
      }
      assert.equal(roots, 3);
      assert.equal(tipHeights.size, 3);
    }
  }
});

test('maple and beech sprays turn around the stem without adding triangles', () => {
  for (const species of ['maple', 'beech'] as const) {
    for (const level of [0, 1, 2] as const) {
      const { bark, leaves } = buildStreetTree(species, 7, level);
      try {
        const normal = leaves.getAttribute('normal');
        assert.equal(leaves.index!.count, normal.count / 4 * 6);
        const a = new THREE.Vector3(), b = new THREE.Vector3();
        let folded = 0;
        for (let i = 0; i < normal.count; i += 4) {
          a.fromBufferAttribute(normal, i);
          b.fromBufferAttribute(normal, i + 2);
          if (a.dot(b) < .92) folded++;
        }
        assert.ok(folded > .85 * normal.count / 4);
      } finally {
        bark.dispose();
        leaves.dispose();
      }
    }
  }
});
