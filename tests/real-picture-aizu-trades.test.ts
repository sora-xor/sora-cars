import assert from 'node:assert/strict';
import test from 'node:test';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { seeded, type PeriodLot } from '../src/game/three/period-city/layout';
import { buildLot } from '../src/game/three/period-city/buildings';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { SIGN_REGIONS } from '../src/game/three/period-city/signs';
import { merchantOx } from '../src/game/three/period-city/aizu-trades';

const shop: PeriodLot = {
  id: 'omachi', district: 'nikko', character: 'nanokamachi', p: 853.323, seed: 1692641273, side: -1,
  typology: 'machiya', row: 1, width: 8.36, depth: 12, clearance: 3.63, storeys: 2, x: 0, z: 0, yaw: 0,
  base: 0, rise: 0, footprint: { x: 0, z: 6, yaw: 0, halfX: 4.18, halfZ: 6 },
};

test('the akabeko hangs above the pavement on the Aizu merchant blocks alone', () => {
  for (const lot of [shop, { ...shop, p: 1774, side: 1, character: 'aizuTown' } as const]) {
    const b = new CityMeshBuilder(0,0);
    assert.ok(!merchantOx(b,{ ...lot,clearance: 2 }));
    assert.ok(!merchantOx(b,{ ...lot,p: lot.p+13 }));
    assert.ok(!merchantOx(b,{ ...lot,typology: 'house' }));
    assert.equal(b.triangles,0);
    assert.ok(merchantOx(b,lot));
    assert.ok(b.triangles > 0 && b.triangles < 600);
    for (const mesh of b.finish().values()) {
      mesh.computeBoundingBox();
      const {min,max} = mesh.boundingBox!;
      assert.ok(min.y>3.6 && max.y<5.1 && min.z > .3-lot.clearance);
      assert.ok(min.x > -lot.width/2 && max.x < lot.width/2);
      mesh.dispose();
    }
  }
});

test('the projecting sign, lacquer displays and miso tubs respect the selected picture', () => {
  const previous=getPicture();
  const draw=(picture: Picture, region: keyof typeof SIGN_REGIONS, landmark?: 'shirokiya'|'mitsutaya')=>{
    setPicture(picture);
    const b=new CityMeshBuilder(0,0);
    b.signs = SIGN_REGIONS[region];
    if (landmark) buildLandmark(b,landmark,seeded(1986)); else buildLot(b,shop,[]);
    const meshes=b.finish();
    const light=meshes.get('lamp')?.getAttribute('position');
    let count=0;
    if (light) for (let i=0;i<light.count;i++) {
      const x=light.getX(i), y=light.getY(i), z=light.getZ(i);
      if (landmark) {
        assert.ok(z>=0 && y>0 && Math.abs(x)<=8);
        if (landmark==='shirokiya') assert.ok(Math.abs(x+3)>1.48);
        else assert.ok(Math.abs(x)>1.17);
        count++;
      } else if (y>3.7 && y<4.8 && z<-.83) count++;
    }
    for (const m of meshes.values()) m.dispose();
    return count;
  };
  try {
    assert.ok(draw('real','aizu')>500);
    assert.ok(draw('real','kyoto')<500);
    for (const landmark of ['shirokiya','mitsutaya'] as const) {
      assert.ok(draw('real','aizu',landmark)>0);
      for (const picture of ['pixel','clean'] as const) {
        assert.ok(draw(picture,'aizu')<500);
        assert.equal(draw(picture,'aizu',landmark),0);
      }
    }
  } finally { setPicture(previous); }
});
