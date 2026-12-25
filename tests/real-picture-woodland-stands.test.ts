import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { FarLand } from '../src/game/three/period-city/far-land';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { basinRanges } from '../src/game/three/real/basin-ranges';
import { realLight } from '../src/game/three/real/light-state';
import { decorateRealFarAutumn, realRouteAutumn } from '../src/game/three/real/nature-farland';
import { woodlandTile } from '../src/game/three/real/nature-stands';
import { surveyCrests } from '../src/game/three/real/nature-survey';
import { paintedRidges } from '../src/game/three/real/painted-ridges';

test('mountain stands have overlapping species, shaded boughs and eight independent mipmapped skylines', () => {
  const tile = woodlandTile(), { data, width, height } = tile.image;
  assert.ok(data instanceof Uint8Array);
  assert.equal(tile, woodlandTile());
  assert.equal(tile.colorSpace, THREE.NoColorSpace);
  assert.equal(tile.wrapS, THREE.RepeatWrapping);
  assert.equal(tile.wrapT, THREE.RepeatWrapping);
  assert.ok(tile.generateMipmaps && tile.minFilter === THREE.LinearMipmapLinearFilter);
  let dark = 0, bright = 0, sugi = 0, broad = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i]! < 120) dark++;
    if (data[i]! > 185) bright++;
    if (data[i+2]! < 75) sugi++;
    if (data[i+2]! > 175) broad++;
  }
  assert.ok(Math.min(dark, bright) > .10 * width * height);
  assert.ok(Math.min(sugi, broad) > .28 * width * height);
  const belts = new Set<string>();
  for (let row = 0; row < 8; row++) {
    const at = (x: number, y: number) => data[4 * (width * y + x) + 3]!;
    const y = row * height / 8;
    const tips = Array.from({ length: width }, (_, x) => at(x,y));
    assert.ok(Math.min(...tips) > 0 && Math.min(...tips) < 115 && Math.max(...tips) > 220);
    // Keep vertical filtering within the same belt even at the coarsest
    // footprint used in the fragment shader (32 texels).
    assert.ok(tips.every((h,x) => h === at(x,y + height / 8 - 1)));
    belts.add(tips.join(','));
  }
  assert.equal(belts.size, 8);
});

test('survey treelines follow convex wooded edges only, with the correct silhouette when viewed from either side', () => {
  const map = new THREE.BufferGeometry();
  const position = new THREE.Float32BufferAttribute([-100,20,0, 100,20,0, 0,0,-100, 0,0,100], 3);
  const wood = new THREE.Float32BufferAttribute([1,1,1,1],1);
  map.setAttribute('position',position);
  map.setAttribute('landWood',wood);
  map.setIndex([0,1,2,1,0,3]);
  const ridge = surveyCrests(map)!;
  try {
    assert.equal(ridge.index!.count,6);
    const gradient = ridge.getAttribute('gradient'), contour = ridge.getAttribute('contour');
    assert.equal(contour.getY(2) - contour.getY(0),200);
    for (let i = 0; i < 4; i++) {
      const first = gradient.getY(i), second = gradient.getW(i);
      assert.ok(first * second < 0 && Math.abs(first + second) < .00001);
      for (const z of [-800,800]) {
        // At ground level the crest separates the visible and hidden faces.
        assert.ok((first*z - 20) * (second*z - 20) < 0);
        // From overhead, the viewer sees both slopes and no raised edge.
        assert.ok((first*z + 200) * (second*z + 200) > 0);
      }
    }
    wood.setX(0,0);
    assert.equal(surveyCrests(map),null);
    wood.setX(0,1);
    position.setY(0,-20).setY(1,-20);
    assert.equal(surveyCrests(map),null);
    position.setY(0,2100).setY(1,2100);
    assert.equal(surveyCrests(map),null);
  } finally { ridge.dispose(); map.dispose(); }
});

test('survey, mountain silhouettes and painted passes share a live atmosphere and release the extra ridge draw', () => {
  const old = getPicture(), last = realRouteAutumn(), rain = realLight.rain;
  try {
    setPicture('real');
    for (const id of ['nara-1986','aizu-wakamatsu-1986','irohazaka-1986'] as const) {
      const plan = streetScene(id,false,true)!.distant.find(entry => entry.land)!.land!;
      const far = new FarLand(plan);
      const land = far.group.getObjectByName('Period far land') as THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial>;
      const index = land.geometry.index;
      let freed = 0;
      try {
        assert.equal(decorateRealFarAutumn(far.group,1),1);
        assert.equal(decorateRealFarAutumn(far.group,1),0);
        const rim = land.getObjectByName('Survey treelines') as THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial>;
        assert.equal(land.children.length,1);
        assert.equal(land.geometry.index,index);
        assert.ok(rim.geometry.index!.count > 60);
        assert.equal(rim.material.uniforms.farShell,land.material.uniforms.farShell);
        assert.equal(rim.material.uniforms.farDepth,land.material.uniforms.farDepth);
        for (const resource of [rim.geometry,rim.material]) resource.addEventListener('dispose', () => freed++);
        for (const material of [land.material,rim.material]) {
          assert.equal(material.uniforms.forestProfiles!.value,woodlandTile());
          assert.equal(material.uniforms.forestKey!.value,realLight.key.direction);
          assert.equal(material.uniforms.forestAir!.value,realLight.fog);
          for (const value of [.03,.94]) {
            realLight.rain = value;
            assert.equal(material.uniforms.forestRain!.value,value);
          }
        }
      } finally { far.dispose(); }
      assert.equal(freed,2);
      assert.equal(land.children.length,0);
    }
    for (const mesh of [paintedRidges(true),paintedRidges(false,[{x:2,z:3040}],'nikko'),
      paintedRidges(false,[{x:2,z:3040}],'hakone')]) {
      assert.equal(mesh.material.uniforms.forestProfiles!.value,woodlandTile());
      assert.equal(mesh.material.uniforms.forestAir!.value,realLight.fog);
      mesh.geometry.dispose(); mesh.material.dispose();
    }
  } finally {
    realLight.rain = rain;
    decorateRealFarAutumn(new THREE.Group(),last);
    setPicture(old);
  }
});

test('closing a full circular ridge never interpolates the entire forest across one triangle', () => {
  const mesh = basinRanges('daiya',true);
  try {
    const { arc,position } = mesh.geometry.attributes, ix = mesh.geometry.index!.array;
    const layerSize = position.count / 3;
    for (let i = 0; i < ix.length; i += 3) {
      const x = arc.getX(ix[i]!), y = arc.getX(ix[i+1]!), z = arc.getX(ix[i+2]!);
      const width = Math.max(x,y,z) - Math.min(x,y,z);
      assert.ok(width > 15 && width < 35);
    }
    for (let i = 0; i < position.count; i += layerSize) {
      assert.equal(arc.getX(i),0);
      assert.ok(arc.getX(i+layerSize-1) > 40000);
      assert.deepEqual(position.array.slice(3*i,3*i+9),position.array.slice(3*(i+layerSize)-9,3*(i+layerSize)));
    }
  } finally { mesh.geometry.dispose(); mesh.material.dispose(); }
});
