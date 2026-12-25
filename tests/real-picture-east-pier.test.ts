import assert from 'node:assert/strict';
import test from 'node:test';
import { BASIN, openingBasin, PIER_LIGHTS } from '../src/game/three/real/port-basin';
import type { PortBatch } from '../src/game/three/real/port-cranes';

test('the grid faces a lit container pier with a clear channel to the promenade liner', () => {
  const batch: PortBatch = { vertices: [], face: [], colors: [], indices: [] };
  openingBasin(batch);
  const [x, z, yaw, scale] = BASIN.eastPier;
  const [shipX, shipZ, shipYaw, size] = BASIN.eastLiner;
  // Use the full beam at both ends, allowing extra clearance at the bow.
  const reach = size * (52 * Math.abs(Math.sin(shipYaw)) + 8.5 * Math.abs(Math.cos(shipYaw)));
  assert.ok(shipX > 0 && shipZ + reach < z - 12.4 * scale);
  let peak = 0, roofLight = false, boxes = 0, lamps = 0;
  for (let i = 0; i < batch.vertices.length; i += 12) {
    const dx = batch.vertices[i]! - x, dz = batch.vertices[i + 2]! - z;
    const u = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / scale;
    const v = (dz * Math.cos(yaw) + dx * Math.sin(yaw)) / scale;
    if (Math.abs(v) > 13 || u < -20 || u > 50) continue;
    const height = batch.vertices[i + 1]!;
    peak = Math.max(peak,height);
    if (height > 10 && batch.colors[i]! > 2 && batch.colors[i + 1]! < .02) roofLight = true;
    if (batch.face[i + 2] === -2) boxes++;
    if (v < -12 && batch.colors[i]! > 2) lamps++;
  }
  assert.ok(peak > 11 && roofLight, 'warning lamp on the high mast');
  assert.ok(boxes >= 20, 'both corrugated faces of each load');
  assert.ok(lamps > 8, 'berth lights in front of the quay wall');
});

test('the reflected work lights coincide with the near faces of the truss and platform', () => {
  const batch: PortBatch = { vertices: [], face: [], colors: [], indices: [] };
  openingBasin(batch);
  const [x,z,yaw,scale] = BASIN.eastPier;
  const { truss, platform } = PIER_LIGHTS;
  const lamps: number[][] = [];
  for (let i=0;i<batch.vertices.length;i+=12) {
    if (batch.colors[i]! < 8 || batch.colors[i+1]! < 4) continue;
    const centre = (axis: number) => (batch.vertices[i+axis]! + batch.vertices[i+6+axis]!) * .5;
    const dx=centre(0)-x, dz=centre(2)-z;
    const u=(dx*Math.cos(yaw)-dz*Math.sin(yaw))/scale;
    const v=(dx*Math.sin(yaw)+dz*Math.cos(yaw))/scale;
    if (v<0 && v>-6 && u>-20 && u<41) lamps.push([u,(centre(1)+2.2)/scale-2.2,v]);
  }
  const expectLamp = (u:number,h:number,depth:number) => assert.ok(
    lamps.some(([a,b,c]) => Math.hypot(a!-u,b!-h,c!+depth)<1e-5), 'light at '+[u,h,-depth]
  );
  for (const sign of [-1,1]) expectLamp(sign*platform.x,platform.y,platform.depth);
  for (let i=1;i<truss.spans;i+=4) expectLamp(truss.start+i*truss.pitch,truss.y,truss.depth);
});
