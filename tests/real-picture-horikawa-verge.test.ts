import assert from 'node:assert/strict';
import test from 'node:test';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { STREET_LAMP } from '../src/game/three/world-gi';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { kyotoOpening } from '../src/game/three/period-city/kyoto-sites';
import { createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { SIGN_REGIONS } from '../src/game/three/period-city/signs';

// Straighten the temple stretch for measurements. Keep the circuit length,
// so that the lamp next to the 12080 m chunk boundary still falls there.
const length = 13176.292;
const layout = createPeriodCityLayout({
  length, circuit: true,
  poses: [0, length].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 12 })),
}, {
  real: true, street: { footbridges: [], guides: [] }, crossings: [], landmarks: [],
  districtAt: (p, side) => side < 0 && p >= 11936 && p < 12516 ? 'temple' : 'forest',
  groundHeightAt: () => 0,
});

function frontage(from: number, to: number) {
  const b = new CityMeshBuilder(0, 12080);
  b.signs = SIGN_REGIONS.kyoto;
  buildOpenGround(b, layout, from, to);
  return b;
}

test('Horikawa tree wells leave the gate views and the lamp and lantern bases clear', () => {
  const was = getPicture();
  try {
    setPicture('real');
    const step = length / Math.ceil(length / STREET_LAMP.spacing);
    const { flora } = frontage(11936, 12516);
    let count = 0;
    for (let i = 0; i < flora.length; i += FLORA_STRIDE) {
      const d = -flora[i + 1]! - 12, p = Math.round(flora[i + 3]! + 12080);
      if (d > 4.8) continue;
      assert.ok(d > 2.3 && d < 3.5 && !kyotoOpening(p, -1));
      assert.ok(Math.abs(p - Math.round(p / step) * step) > 3.6);
      assert.equal(p % 16, 8);
      assert.ok(flora[i + 7]! > flora[i + 6]!);
      count++;
    }
    assert.ok(count > 10);
    setPicture('pixel');
    assert.equal(frontage(11936, 12516).flora.length, 0);
  } finally { setPicture(was); }
});

test('a Horikawa lamp casts one continuous wash across streamed wall and pavement sections', () => {
  const was = getPicture();
  function seam(from: number) {
    const b = frontage(from, from + 4), meshes = b.finish();
    try {
      const light = meshes.get('pool')!;
      const position = light.getAttribute('position'), uv = light.getAttribute('uv');
      const edges = [];
      for (let i = 0; i < position.count; i++) {
        assert.ok(position.getX(i) < -12, 'light extends into the carriageway');
        // The shader discards the ends of each wash outside its UV span.
        if (Math.abs(position.getZ(i)) < .001 && uv.getX(i) > 0 && uv.getX(i) < 1)
          edges.push([position.getX(i), position.getY(i), uv.getX(i), uv.getY(i)]);
      }
      return edges.sort();
    } finally { for (const mesh of meshes.values()) mesh.dispose(); }
  }
  try {
    setPicture('real');
    const before = seam(12076);
    assert.ok(before.length >= 6);
    assert.deepEqual(seam(12080), before);
  } finally { setPicture(was); }
});
