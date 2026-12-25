import assert from 'node:assert/strict';
import test from 'node:test';
import { arcadeCourse, localArcadeCourse } from '../src/game/drive/setup';
import { courseDrawing } from '../src/game/drive/course';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { approachAt, fixtureStation } from '../src/game/three/period-city/fixtures';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedPort, portFronts } from '../src/game/three/period-city/port-fronts';
import { portWharf } from '../src/game/three/period-city/port-wharf';

for (const drive of [localArcadeCourse(1),arcadeCourse(1)]) {
  test('Both wharves clear the grid on ' + (drive.roadRevision ?? 'original') + ' Harbor Run', () => {
    const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
    const source = arcadePeriodScenery(1,drive.roadRevision);
    const illustrated = illustratedPort(source);
    assert.equal(illustrated.districtAt(-32,-1),'quay');
    assert.equal(illustrated.districtAt(41,1),'quay');
    const station = illustrated.landmarks.find(l => l.kind==='sakuragicho-station')!;
    assert.notEqual(illustrated.districtAt(station.p,station.side),'quay');
    // Keep a way in from the kerb, without clearing the whole avenue.
    assert.equal(approachAt([station], 136, station.side, 2.5), station);
    assert.equal(approachAt([station], 120, station.side, 2.5), undefined);
    assert.equal(fixtureStation(132, station.side, [], [], [station]), null);
    assert.deepEqual(illustrated.landmarks.filter(l => l.kind!==station.kind),source.landmarks.filter(l => l.kind!==station.kind));
    const layout = createPeriodCityLayout(course,{ ...illustrated, real:true, groundHeightAt:()=>0 });
    const b = new CityMeshBuilder(0,0);
    for(let i=-2;i<=2;i++) portFronts(b,layout,i);
    const surfaces = b.finish();
    assert.ok(surfaces.has('flag') && surfaces.has('lamp') && surfaces.has('roof'));
    for(const surface of surfaces.values()) {
      const vertices = surface.getAttribute('position');
      for(let i=0;i<vertices.count;i++) {
        const x=vertices.getX(i), z=vertices.getZ(i);
        assert.ok(roadPlantingClear(course,x,z,0),'road at ' + [x,z]);
      }
      surface.dispose();
    }
  });
}

test('Pier bays stream exactly once at each boundary', () => {
  const counts = (cuts: number[]) => {
    const b = new CityMeshBuilder(0,0);
    for(let i=1;i<cuts.length;i++) portWharf(b,cuts[i-1]!,cuts[i]!);
    const out = new Map<string,number>();
    for(const [kind,surface] of b.finish()) {
      out.set(kind,surface.getAttribute('position').count);
      surface.dispose();
    }
    return out;
  };
  assert.deepEqual(counts([-100,-45,-31,0,10,24,80,100]),counts([-100,100]));
});

test('the two Sanei berths keep a single loading apron, a ribbed sign and occupied dispatch rooms', t => {
  const b = new CityMeshBuilder(0, 0);
  const { pattern, print, window } = b;
  portWharf(b, 45, 46);
  assert.equal(b.print, print);
  assert.equal(b.pattern, pattern);
  assert.equal(b.window, window);
  const meshes = b.finish();
  t.after(() => { for (const mesh of meshes.values()) mesh.dispose(); });
  const signs = meshes.get('sign')!, windows = meshes.get('glass')!;
  signs.computeBoundingBox();
  const name = signs.boundingBox!;
  assert.ok(name.max.z - name.min.z > 18);
  assert.ok(name.min.y > 5 && name.max.y > 10);
  // The dispatch office and the short lights in the two shutter doors
  // share a glass mesh. Check every pane against its own part of the shed.
  const panes = windows.getAttribute('position');
  let rooms = 0, shutters = 0;
  for (let i = 0; i < panes.count; i += 4) {
    const office = panes.getY(i + 2) - panes.getY(i) > 2;
    if (office) rooms++;
    else shutters++;
    for (let j = i; j < i + 4; j++) {
      const z = panes.getZ(j);
      if (office) assert.ok(z > name.max.z && z < 59);
      else assert.ok(z > name.min.z && z < name.max.z && panes.getY(j) < name.min.y);
    }
  }
  assert.equal(rooms, 3 * 3);
  assert.equal(shutters, 2 * 4);
  assert.ok(b.triangles < 5500, `the double bay fits in the old brickwork budget (${b.triangles} triangles)`);
});
