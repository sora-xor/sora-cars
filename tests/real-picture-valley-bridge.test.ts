import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { valleyBridge } from '../src/game/three/period-city/valley-bridge';

test('Nikkō footbridge sits beyond either kerb, reaches the other bank and belongs to exactly one chunk', () => {
  const heading = .76, c = Math.cos(heading), s = Math.sin(heading), width = 6, station = 80, elevation = 445;
  const layout = createPeriodCityLayout({
    length: 160, circuit: false,
    poses: [0, 160].map(p => ({ x: 120 + s * (p - station), z: 370 + c * (p - station), y: elevation, heading, width, p })),
  }, { groundHeightAt: () => elevation, districtAt: () => 'forest', street: { guides: [], footbridges: [] } });
  for (const side of [-1, 1] as const) {
    const b = new CityMeshBuilder(110, 382);
    valleyBridge(b, layout, 0, station, station, side);
    assert.equal(b.triangles, 0);
    valleyBridge(b, layout, station, 160, station, side);
    const meshes = b.finish();
    assert.ok(b.triangles < 6500);
    const lanterns = new Set<string>();
    let crown = false, feet = false;
    for (const [material, geometry] of meshes) {
      const p = geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) - 10, z = p.getZ(i) + 12, y = p.getY(i) - elevation;
        const across = side * (c * x - s * z) - width, along = s * x + c * z;
        assert.ok(across >= 2 && across <= 37 && along > -3 && along < 8);
        if (material === 'metal' && Math.abs(y - 2.2) < .001 && Math.abs(across - 19.5) < .5) crown = true;
        if (material === 'stone' && y < -7) feet = true;
        if (material === 'lamp' && geometry.getAttribute('uv').getY(i) < 0)
          lanterns.add(across < 10 ? (along < 0 ? 'near left' : 'near right') : (along < 5 ? 'far left' : 'far right'));
      }
    }
    assert.ok(crown && feet);
    assert.equal(lanterns.size, 4);
  }
});
