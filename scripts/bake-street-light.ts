/** Offline only. Extract the two arcade streets using the game's lot builders.
 * Run npx tsx scripts/bake-street-light.ts from the project root. */
import { closeSync, mkdirSync, mkdtempSync, openSync, rmSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { localArcadeCourse } from '../src/game/drive/setup';
import { courseDrawing } from '../src/game/drive/course';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { setPicture } from '../src/game/three/graphics';
import { setTerrainRelief } from '../src/game/three/terrain';
import { PASS_KEY_AZIMUTH, KEY_LOWEST } from '../src/game/three/real/sunrise';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { illustratedApproach, riverside } from '../src/game/three/period-city/riverside';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityRouteFrame, periodCityOpenRuns, poseAt } from '../src/game/three/period-city/layout';
import { acrossGorge, hakoneGround } from '../src/game/three/period-city/hakone-ground';
import { yumotoGround } from '../src/game/three/period-city/yumoto-plan';
import { kanayaGround } from '../src/game/three/period-city/kanaya-plan';
import { daiyaGround } from '../src/game/three/period-city/daiya-plan';
import { yasukawaGround } from '../src/game/three/period-city/yasukawa-plan';
import { pavedFrontage } from '../src/game/three/urban-paving';

function geometry(track: number, file: string) {
  const drive = localArcadeCourse(track);
  const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
  const plan = illustratedApproach(arcadePeriodScenery(track, drive.roadRevision, drive.periodWidths), track);
  const { street, districtAt, crossings } = plan;
  const frame = periodCityRouteFrame(course, 120);
  setTerrainRelief(plan.bankAt);
  const raw = createArcadeGroundField(course.poses, (p, side) => ({
    flat: acrossGorge(crossings, p) || !!(street?.nikkoStations && ((side < 0 && p < 420) || (p >= 2225 && p <= 2428)))
      || !!(street?.hakone1986 && yumotoGround(p, side).flat),
    paved: pavedFrontage(districtAt(p, side)),
    edge: acrossGorge(crossings, p) ? 0 : street?.hakone1986 ? yumotoGround(p, side).edge : districtAt(p, side) === 'ravine' ? .56 : Infinity,
  }), track === 0 ? 104 : 0);
  const field = track === 0 ? hakoneGround(raw, course) :
    yasukawaGround(daiyaGround(kanayaGround(raw, course), course), course, frame);
  const layout = createPeriodCityLayout(course, {
    ...plan, groundHeightAt: (x, z) => field.heightAt(x, z),
    real: true, open: periodCityOpenRuns(course, districtAt),
  });
  const fd = openSync(file, 'w');
  const pack = (numbers: number[]) => writeSync(fd, new Float32Array(numbers));
  const count = 2 * (course.length + 160);
  pack([count, PASS_KEY_AZIMUTH, KEY_LOWEST]);
  // Section centres at 50 cm intervals. The first/last 80 m include the starts and runoffs.
  for (let i = 0; i < count; ++i) {
    const r = poseAt(course, (i + .5) / 2 - 80);
    pack([r.x, r.y, r.z, Math.cos(r.heading), -Math.sin(r.heading), r.width]);
  }

  const albedo: Record<string, number> = {
    wall: .27, metal: .15, roof: .11, stone: .24, glass: .09,
    shop: .16, painted: .19, lamp: .3, sign: .26, neon: .13, awning: .2,
  };
  const emission: Record<string, number> = { lamp: 2.8, neon: 1.6, shop: .48, glass: .19 };
  let total = 0;
  function save(builder: CityMeshBuilder) {
    for (const [key, g] of builder.finish()) {
      if (!(key in albedo)) { g.dispose(); continue; }
      const points = g.getAttribute('position'), corners = g.index!.array, c = g.getAttribute('color');
      const data: number[] = [];
      // Triangle in street-light.cpp is an origin, two edges and two material coefficients.
      for (let k = 0; k < corners.length; k += 3) {
        const a = corners[k], b = corners[k + 1], d = corners[k + 2];
        const x = points.getX(a), y = points.getY(a), z = points.getZ(a);
        const u = points.getX(b) - x, v = points.getY(b) - y, w = points.getZ(b) - z;
        const i = points.getX(d) - x, j = points.getY(d) - y, l = points.getZ(d) - z;
        // Skip fittings below a few centimetres. The live material handles fine occlusion.
        const area2 = (v * l - w * j) ** 2 + (w * i - u * l) ** 2 + (u * j - v * i) ** 2;
        if (area2 < (key === 'lamp' ? .000012 : .0004)) continue;
        const glow = key === 'painted' ? Math.min(1, c.getY(a)) * .48 : (emission[key] ?? 0);
        data.push(x, y, z, u, v, w, i, j, l, albedo[key], glow);
      }
      total += data.length / 11;
      pack(data);
      g.dispose();
    }
  }
  for (let start = -96; start < course.length + 80; start += 96) {
    const b = new CityMeshBuilder(0, 0);
    riverside(b, layout, start, start + 96);
    save(b);
  }
  for (const lots of layout.chunks.values()) {
    const b = new CityMeshBuilder(0, 0);
    b.snow = track === 0 ? .9 : 0;
    for (const lot of lots) {
      if (lot.row > 2) continue;
      // Streamed model replacements use the underlying lot as the transport shell.
      buildLot(b, lot, [], layout.course, layout.groundHeightAt);
    }
    save(b);
  }
  closeSync(fd);
  console.log(track, layout.lots.length, 'lots,', total, 'triangles');
}

setPicture('real');
const dir = mkdtempSync(join(tmpdir(), 'sora-street-'));
try {
  const dest = 'public/assets/lighting';
  mkdirSync(dest, { recursive: true });
  const exe = join(dir, 'street');
  execFileSync('c++', ['-O3', '-std=c++17', '-pthread', 'scripts/street-light.cpp', '-o', exe], { stdio: 'inherit' });
  for (const [track, name] of [[0, 'hakone'], [2, 'nikko']] as const) {
    const input = join(dir, name);
    geometry(track, input);
    execFileSync(exe, [input, join(dest, 'bounce-' + name + '.bin')], { stdio: 'inherit' });
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
