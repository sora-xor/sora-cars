import assert from 'node:assert/strict';
import test from 'node:test';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { BEACON_STRIDE } from '../src/game/three/period-city/far-lights';
import { minamizaFront } from '../src/game/three/period-city/minamiza-front';
import { siteBoard } from '../src/game/three/period-city/signs';

test('Minami-za turns its lanterns and foyer lights around the bridge corner inside the theatre plot', () => {
  const b = new CityMeshBuilder(0,0);
  const print = b.print, animation = b.animation, windows = b.window;
  minamizaFront(b,true);
  assert.equal(b.print,print);
  assert.equal(b.animation,animation);
  assert.equal(b.window,windows);
  assert.ok(b.triangles < 7000);
  const meshes = b.finish();
  try {
    for (const g of meshes.values()) {
      const pos = g.getAttribute('position');
      assert.ok(pos.array.every(Number.isFinite));
      for (let i=0; i<pos.count; i++) {
        assert.ok(pos.getX(i)>=-11 && pos.getX(i)<=37.9);
        assert.ok(pos.getZ(i)>=-2.5 && pos.getZ(i)<=42);
        assert.ok(pos.getY(i)>=-.3 && pos.getY(i)<27);
      }
    }
    const faces = meshes.get('lamp')!.getAttribute('position');
    const west = new Set<number>(), front = new Set<number>();
    for (let i=0;i<faces.count;i++) {
      const y=faces.getY(i);
      if (y<.6 || y>8.2) continue;
      if (faces.getX(i)<-7 && faces.getZ(i)>0) west.add(Math.floor(faces.getZ(i)/5));
      if (faces.getZ(i)<0 && faces.getX(i)>-5) front.add(Math.floor((faces.getX(i)+5)/5));
    }
    for (let i=0;i<8;i++) assert.ok(west.has(i) && front.has(i));
    assert.equal(b.beacons.length,16*BEACON_STRIDE);
  } finally { for (const g of meshes.values()) g.dispose(); }
});

test('the theatre retains its two entrance signs and turret name when the kaomise boards come down', () => {
  const within = (n: number, a: number, c: number) => n>=a-1e-6 && n<=c+1e-6;
  for (const november of [true,false]) {
    const b = new CityMeshBuilder(0,0);
    minamizaFront(b,november);
    const meshes=b.finish();
    try {
      const signs=meshes.get('sign')!, uv=signs.getAttribute('uv'), p=signs.getAttribute('position');
      const plays=siteBoard('kaomise'), name=siteBoard('minamiza');
      let playGlyphs=0, titles=0;
      for (let i=0;i<uv.count;i+=4) {
        const play = p.getY(i)>10 && p.getY(i)<14;
        if (play) playGlyphs++;
        else titles++;
        const [u,v,right,top]=play ? plays : name;
        for (let j=i; j<i+4; j++) {
          assert.ok(within(uv.getX(j),u,right));
          assert.ok(within(uv.getY(j),v,top));
        }
      }
      assert.equal(titles,3);
      assert.equal(playGlyphs,november ? 8*3 : 0);
    } finally { for (const g of meshes.values()) g.dispose(); }
  }
});
