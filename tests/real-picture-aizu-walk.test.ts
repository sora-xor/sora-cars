import assert from 'node:assert/strict';
import test from 'node:test';
import { publishedStreetBundle } from './helpers/published-street';
import { hairpinCorrection, streetLens } from '../src/game/three/real/chase';
import { periodStreetTrack } from '../src/game/street/period-road';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { ATAGO, CASTLE_GATE, JOKOJI, TENNEIJI, aizuOpening } from '../src/game/three/period-city/aizu-walk';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { createPeriodCityLayout, poseAt, type PeriodOpenRun } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { SIGN_REGIONS } from '../src/game/three/period-city/signs';

const id = 'aizu-wakamatsu-1986';
const { track } = publishedStreetBundle(id);
const moat: PeriodOpenRun = { district:'moat', side:-1, start:3324, end:4488 };
const temple: PeriodOpenRun = { district:'temple', side:-1, start:5160, end:5312 };
const hillside: PeriodOpenRun = { district:'temple', side:-1, start:5780, end:6932 };

function aizu(road = periodStreetTrack(track)) {
  const course = {
    circuit: false, length: road.lengthMm/1000,
    poses: road.samples.map(s => ({ p:s.progressMm!/1000, x:-s.eastMm!/1000, z:s.northMm!/1000,
      y:s.elevationMm!/1000, heading:-s.headingMicroturn!*Math.PI*2/1e6, width:s.halfWidthMm!/1000 })),
  };
  return createPeriodCityLayout(course, { real:true, open:[moat,temple,hillside], districtAt:()=>'forest',
    groundHeightAt:()=>null, landmarks:[], street:streetScene(id,false,true)!.street });
}
const city = aizu();

function build(from: number, to: number, mode: Picture = 'real', summer = false, layout = city) {
  const previous = getPicture(), b = new CityMeshBuilder(0,0);
  try {
    setPicture(mode);
    b.signs = SIGN_REGIONS.aizu;
    buildOpenGround(b,{...layout, course:{...layout.course,storySummer:summer}},from,to);
    const meshes = b.finish();
    const positions = (key: 'lamp'|'metal'|'floodlit') => Array.from(meshes.get(key)?.getAttribute('position').array ?? []);
    const result = { lamp:positions('lamp'), metal:positions('metal'), lit:positions('floodlit'), flora:b.flora, lights:b.beacons };
    for (const [key,mesh] of meshes) {
      const pos = mesh.getAttribute('position');
      assert.ok(pos.array.every(Number.isFinite));
      if (mode==='real') for (let i=0;i<pos.count;i++)
        assert.ok(roadPlantingClear(layout.course,pos.getX(i),pos.getZ(i),1.2),key+' enters the road at '+from);
      mesh.dispose();
    }
    return result;
  } finally { setPicture(previous); }
}

test('the moat stair and both hillside approaches stay in place across streamed chunks', () => {
  for (const [from,split,to] of [[3520,3600,3680],[5160,5200,5280],[6080,6160,6240],[6240,6320,6400]] as const) {
    const whole = build(from,to), left = build(from,split), right = build(split,to);
    for (const key of ['lamp','metal','lit','flora','lights'] as const) {
      assert.deepEqual(whole[key],[...left[key],...right[key]],key);
      if (key!=='lit') assert.ok(whole[key].length>0);
    }
  }
  for (const p of [CASTLE_GATE,JOKOJI,TENNEIJI,ATAGO]) {
    assert.ok(aizuOpening(p-40,-1) && aizuOpening(p,-1,true));
    assert.ok(!aizuOpening(p-80,-1));
  }
});

test('the camera clears the mirrors and both kerbs on the last narrow town bend', () => {
  for (const distance of [streetLens(1,0,0).distance, 10.2]) {
    let limited = false;
    for (let p=7610; p<7680; p+=.25) {
      const car = poseAt(city.course,p), behind = poseAt(city.course,p-distance);
      const x = car.x-distance*Math.sin(car.heading), z = car.z-distance*Math.cos(car.heading);
      const offset = (x-behind.x)*Math.cos(behind.heading) - (z-behind.z)*Math.sin(behind.heading);
      if (Math.abs(offset)>behind.width) limited = true;
      const eye = offset + hairpinCorrection(offset,behind.width);
      assert.ok(Math.abs(eye)<behind.width-.6);
    }
    assert.ok(limited,'the uncorrected boom crosses the rail');
  }
});

test('the trees turn green in summer and the backstreet opens only in Real', () => {
  const native = aizu(track);
  for (const run of [temple,hillside]) {
    const autumn = build(run.start,run.end);
    const summer = build(run.start,run.end,'real',true,native);
    const reds = (values: number[]) => values.some((v,i)=>i%FLORA_STRIDE===0 && v===FLORA_KIND.maple && values[i+6]!>.8);
    assert.ok(reds(autumn.flora));
    assert.ok(!reds(summer.flora));
    assert.ok(summer.lights.length>0);
    const clean = build(run.start,run.end,'clean');
    assert.deepEqual(clean,build(run.start,run.end,'pixel'));
    assert.equal(clean.flora.length,0);
    assert.equal(clean.lit.length,0);
  }
  for (const summer of [true,false]) {
    const district = (real: boolean) => streetScene(id,summer,real)!.overrides?.find(r=>r.from<=5500 && r.to>5500 && r.side===-1)?.district;
    assert.equal(district(true),'town');
    assert.equal(district(false),undefined);
  }
});
