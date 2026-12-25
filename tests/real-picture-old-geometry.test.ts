import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import type * as THREE from 'three';
import { setPicture, type Picture } from '../src/game/three/graphics';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout, type PeriodDistrict } from '../src/game/three/period-city/layout';

// Round 27, final sweep: the pixel and clean pictures do not change. CITY's fifth pass put a real-picture line between
// machiya()'s `if (painted)` and its `else`, so the `else` became that line's and every painted townhouse front built the
// plain lattice front behind it as well, in every picture (the switch proof's arcade 0 frames moved by 0.06% of pixels
// against the round's base). This pins every lot of a street through all the districts, as the round's base c69e000
// builds it: positions, colours, every attribute and index, material by material. To renew the pin after an approved
// change to the old pictures, run this file's hashing at the new base.

const DISTRICTS: readonly PeriodDistrict[] = ['kanda', 'residential', 'town', 'office', 'government', 'moat', 'park', 'shrine',
  'temple', 'pond', 'onsen', 'rural', 'nikko', 'harbour', 'freight-yard', 'forest', 'quay'];
/** sha256 of each lot's geometry hash, lot by lot, as c69e000 builds the street (pixel and clean share a world).
 * Renewed on 2026-12-23: the pennant sheet had four identical club cloths, and three of those cells now hold the town's
 * cloths of the photographed courses, so every club pick is the first cell. The base's own source, made to pick only
 * that cell, hashes to this same value; as shipped it was 21e65f27deae94d3. The drawn cloth is the same print. */
const BASE = 'e96ec4cf02fd9d8907361eb56f4146e1b1d21721f4e86925a36144016b00550c';

function streetDigest(picture: Picture): { digest: string; lots: number; typologies: Set<string> } {
  const length = DISTRICTS.length * 400;
  const poses = [0, length].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 5.4 }));
  const layout = createPeriodCityLayout({ length, circuit: false, poses }, {
    groundHeightAt: () => 0, districtAt: p => DISTRICTS[Math.min(DISTRICTS.length - 1, Math.max(0, Math.floor(p / 400)))]!,
    street: { footbridges: [], guides: [] },
  });
  const lines: string[] = [], typologies = new Set<string>();
  for (const lot of layout.lots) {
    setPicture(picture);
    try {
      const builder = new CityMeshBuilder(0, 0);
      buildLot(builder, lot, []);
      const geometries: Map<string, THREE.BufferGeometry> = builder.finish();
      const hash = createHash('sha256');
      for (const key of [...geometries.keys()].sort()) {
        const geometry = geometries.get(key)!;
        hash.update(key);
        for (const name of Object.keys(geometry.attributes).sort()) {
          const array = geometry.attributes[name]!.array as unknown as ArrayBufferView;
          hash.update(name); hash.update(Buffer.from(array.buffer, array.byteOffset, array.byteLength));
        }
        if (geometry.index) { const array = geometry.index.array as unknown as ArrayBufferView; hash.update(Buffer.from(array.buffer, array.byteOffset, array.byteLength)); }
      }
      lines.push(`${lot.id} ${lot.typology} ${lot.district} ${hash.digest('hex').slice(0, 16)}`);
      typologies.add(lot.typology);
    } finally { setPicture('pixel'); }
  }
  const digest = createHash('sha256');
  for (const line of lines.sort()) digest.update(`${line}\n`);
  return { digest: digest.digest('hex'), lots: lines.length, typologies };
}

test('final sweep: the pixel and clean pictures build every lot of a street as the round\'s base does (painted townhouse fronts too)', () => {
  for (const picture of ['pixel', 'clean'] as const) {
    const { digest, lots, typologies } = streetDigest(picture);
    assert.equal(lots, 918, `${picture}: the street's lots`);
    assert.ok(typologies.has('machiya') && typologies.has('ryokan') && typologies.has('office'), `${picture}: ${[...typologies].join(' ')}`);
    assert.equal(digest, BASE, `${picture}: the street's geometry differs from c69e000's`);
  }
});
