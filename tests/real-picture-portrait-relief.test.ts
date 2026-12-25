import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { MathUtils, Ray, Vector3 } from 'three';
import { fitAuricles } from '../src/game/three/period-city/auricle';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { cheerCues } from '../src/game/three/period-city/cheering';
import { portraitForms, STREET_EXPRESSION, STREET_PROPORTIONS } from '../src/game/three/period-city/portrait-relief';

type Region = (typeof portraitForms)[keyof typeof portraitForms];
function ellipseRadiusSq(x: number, y: number, [cx, cy, rx, ry, lean = 0]: Region) {
  return ((x - cx + lean * (y - cy)) / rx) ** 2 + ((y - cy) / ry) ** 2;
}

test('portrait relief leaves the moving eye, lip contact and hat fit intact across all casts', async t => {
  const bytes = await readFile(new URL('../public/assets/models/hitomi/face.glb', import.meta.url));
  const face = await decodeModel(new Uint8Array(bytes).buffer);
  t.after(() => face.dispose());
  const p = face.getAttribute('position'), motion = face.getAttribute('_finish');
  const regions = Object.entries(portraitForms);
  const hits = new Set<string>();
  let lashes = 0, eyes = 0, lips = 0;
  for (let i = 0; i < p.count; i++) {
    if (p.getZ(i) <= .043) continue;
    const x = 1000 * Math.abs(p.getX(i)), y = 1000 * p.getY(i);
    const lash = motion.getZ(i) < 0;
    const eye = Math.abs(x - 32) <= 17 && Math.abs(y) <= 6;
    const lip = Math.abs(y + 68) < .31 && x < 27;
    if (lash) lashes++;
    else if (eye) eyes++;
    if (lip) lips++;
    for (const [name, region] of regions) {
      // Outside its ellipse both displacement and slope are exactly
      // zero, independent of the person's build or their cheer.
      const d2 = ellipseRadiusSq(x, y, region);
      if (lash || eye || lip || y >= 29) assert.ok(d2 >= 1, name + ' crosses a fitted edge');
      if (d2 < .5) hits.add(name);
    }
  }
  assert.ok(lashes > 180 && eyes > 100 && lips > 20);
  assert.equal(hits.size, regions.length, 'each oval changes the actual skin mesh');
});

test('the breath precedes the call, and the smile survives both kinds of release', () => {
  for (const [start, peak, release, end] of Object.values(cheerCues)) {
    assert.ok(0 < start && start < peak && peak < release && release < end && end < 1,
      'a change of emphasis at the phrase boundary must happen at rest');
  }
  const { inhale, grin, lead, answer, sustained, round, release } = cheerCues;
  assert.ok(inhale[2] < lead[0] && grin[0] < inhale[2] && inhale[3] < lead[1]);
  // At the split between syllables, a held note stays wide open. A
  // double call must have enough time to nearly close before the reply.
  const gap = (lead[3] + answer[0]) / 2;
  const ease = (from: number, to: number) => MathUtils.smoothstep(gap, from, to);
  assert.ok(sustained[1] < gap && sustained[2] > gap);
  assert.ok(1 - ease(lead[2], lead[3]) + ease(answer[0], answer[1]) < .4);
  assert.ok(round[0] < sustained[1] && round[2] < sustained[2] && round[3] < sustained[3]);
  assert.ok(release[0] > answer[2] && release[1] > sustained[3] && release[3] > grin[3],
    'the head settles last');
  assert.ok(grin[3] - Math.max(answer[3], sustained[3]) > .1, 'the cheeks relax after the jaw');
});

test('Kinu lash roots stay off the animated outer crease and brow', async t => {
  const bytes = await readFile(new URL('../public/assets/models/kinu/filaments.glb', import.meta.url));
  const fibres = await decodeModel(new Uint8Array(bytes).buffer);
  t.after(() => fibres.dispose());
  const p = fibres.getAttribute('position'), bank = fibres.getAttribute('_finish'), uv = fibres.getAttribute('_surface');
  const forms = Object.values(portraitForms);
  let roots = 0;
  for (let i = 0; i < p.count; i++) {
    if (bank.getX(i) !== 21 || uv.getY(i) !== 0) continue;
    const x = Math.abs(p.getX(i)) * 1000, y = p.getY(i) * 1000;
    assert.ok(y < 7.5, 'the lift begins above the lash line');
    for (const region of forms) assert.ok(ellipseRadiusSq(x, y, region) >= 1);
    roots++;
  }
  assert.ok(roots > 120);
});

test('the fitted ears meet the jaw and retain a recessed bowl and translucent helix', async t => {
  const bytes = await readFile(new URL('../public/assets/models/nagisa/groom.glb', import.meta.url));
  const groom = await decodeModel(new Uint8Array(bytes).buffer);
  t.after(() => groom.dispose());
  const p = groom.getAttribute('position'), old = p.clone(), n = groom.getAttribute('normal');
  const tags = groom.getAttribute('_finish'), uv = groom.getAttribute('_surface'), ink = groom.getAttribute('color');
  const indices = groom.index!;
  fitAuricles(groom, 5);
  assert.equal(groom.index, indices);
  assert.equal(groom.getAttribute('position').count, old.count);
  for (const side of [-1, 1]) {
    const points = Array.from({ length: p.count }, (_, i) => i)
      .filter(i => tags.getX(i) === 5 && side * p.getX(i) > 0);
    const reach = (i: number) => side * p.getX(i);
    const lobe = points.filter(i => p.getY(i) < -.052);
    const root = points.filter(i => uv.getX(i) > .91 && Math.abs(uv.getY(i) - .53) < .15);
    assert.ok(lobe.length > 10 && Math.max(...lobe.map(reach)) < .083);
    assert.ok(Math.min(...lobe.map(reach)) < .072 && Math.min(...root.map(reach)) < .074);
    assert.ok(root.every(i => uv.getZ(i) === 0), 'the skull blocks light at the attachment');
    const outer = (u: number, v: number) => {
      const area = points.filter(i => Math.abs(uv.getX(i) - u) < .04 && Math.abs(uv.getY(i) - v) < .04);
      assert.ok(area.length);
      return area.reduce((a, b) => reach(a) > reach(b) ? a : b);
    };
    const canal = outer(.57, .57), tragus = outer(.70, .57), fold = outer(.30, .52), rim = outer(.085, .51);
    assert.ok(reach(tragus) > reach(canal) + .002 && reach(fold) > reach(tragus) + .004);
    assert.ok(reach(rim) > reach(fold) + .003 && uv.getZ(rim) > .9);
    assert.ok(uv.getZ(canal) === 0 && ink.getX(canal) < .5 * ink.getX(fold));
    assert.ok(points.every(i => new Vector3().fromBufferAttribute(n, i).lengthSq() > .97));
  }
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  const cross = (xyz: typeof p, i: number) => {
    a.fromBufferAttribute(xyz, indices.getX(i));
    b.fromBufferAttribute(xyz, indices.getX(i + 1));
    c.fromBufferAttribute(xyz, indices.getX(i + 2));
    return b.sub(a).cross(c.sub(a));
  };
  for (let i = 0; i < indices.count; i += 3) {
    if (tags.getX(indices.getX(i)) !== 5) continue;
    assert.ok(cross(old, i).clone().dot(cross(p, i)) > 0, 'fitting must preserve the ear winding');
  }
});

test('Hitomi carries the breadth of the chin back to a distinct mandibular angle', async t => {
  const bytes = await readFile(new URL('../public/assets/models/hitomi/face.glb', import.meta.url));
  const face = await decodeModel(new Uint8Array(bytes).buffer);
  t.after(() => face.dispose());
  const p = face.getAttribute('position'), index = face.index!;
  // Measure the lower surface in millimetres, independently of the
  // density of the stations or the order in which Blender wrote them.
  function under(x: number, z: number) {
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3();
    const ray = new Ray(new Vector3(x / 1000, -.21, z / 1000), new Vector3(0, 1, 0));
    let y = Infinity;
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(p, index.getX(i));
      b.fromBufferAttribute(p, index.getX(i + 1));
      c.fromBufferAttribute(p, index.getX(i + 2));
      if (ray.intersectTriangle(a, b, c, false, hit)) y = Math.min(y, hit.y);
    }
    assert.ok(Number.isFinite(y));
    return 1578 + 1000 * y;
  }
  for (const side of [-1, 1]) {
    assert.ok(under(20 * side, 104) - under(0, 104) < 9, 'rounded chin pad');
    const angle = under(53 * side, 21);
    assert.ok(Math.abs(angle - 1488) < 5, 'neck contact remains under the ear');
    const forward = angle - under(53 * side, 38), behind = under(53 * side, 4) - angle;
    assert.ok(forward > 0 && behind > 1.4 * forward, 'the return is steeper behind the angle');
  }
});

test('individual jaw, chin, lip and nose proportions preserve the socket and throat', () => {
  const fit = new Function('smoothstep', `
    const { abs } = Math;
    return (position, shape, age = 0) => {
      const posed = position.clone(), front = smoothstep(.043,.088,position.z);
      ${STREET_PROPORTIONS.replace(/\bfloat\b/g, 'let')}
      return posed;
    };`)((a: number,b: number,x: number) => MathUtils.smoothstep(x,a,b)) as
      (p: Vector3, shape: {x:number; y:number; z:number; w:number}, age?: number) => Vector3;
  const lip = new Vector3(.022,1.51,.11), jaw = new Vector3(.043,1.485,.091);
  const anchors = [new Vector3(.032,1.571,.11), new Vector3(.053,1.493,.016)];
  for (const x of [-1,1]) for (const y of [-1,1]) {
    const shape = {x,y,z:-1,w:1};
    for (const p of anchors) assert.deepEqual(fit(p,shape,1),p);
    assert.ok(x * (fit(lip,shape).x - lip.x) > .0016);
    assert.ok(y * (fit(jaw,shape).x - jaw.x) > .003);
    const cheek = new Vector3(.046,1.541,.092);
    assert.ok(fit(cheek,shape).y - fit(cheek,shape,1).y > .002);
  }
  const tip = new Vector3(0,1.545,.133), wing = new Vector3(.014,1.542,.113);
  const up = {x:0,y:0,z:1,w:0}, down = {...up,z:-1};
  assert.ok(fit(tip,up).y - fit(tip,down).y > .004);
  assert.deepEqual(fit(wing,up),fit(wing,down), 'rotation falls away at the base of the wing');
  const pad = new Vector3(.017,1.482,.108), angle = new Vector3(.047,1.487,.086);
  const broad = {x:0,y:0,z:0,w:1}, narrow = {...broad,w:-1};
  assert.ok(fit(pad,broad).x - fit(pad,narrow).x > .003);
  assert.equal(fit(angle,broad).x,fit(angle,narrow).x, 'chin width is independent of jaw width');
});

test('a passer-by raises a brow before smiling and can still close both eyelids', () => {
  // Use the scalar pose code from the colour and shadow passes.
  const move = new Function('smoothstep', `
    const {abs,sign,max,floor} = Math, fract = x => x-floor(x);
    return (position, flagClock, build, lidClose, reliefSurface) => {
      const bearing = 0, hat = .5, casting = .96, pattern = { z: -.007 };
      const posed = { x:0, y:0, z:0 };
      let cheekRaise = 0, streetLookX = 0, streetLookY = 0;
      ${STREET_EXPRESSION.replace(/\bfloat\b/g, 'let')}
      return { ...posed, lidClose, cheekRaise, streetLookX, streetLookY };
    };`)((a: number, b: number, x: number) => MathUtils.smoothstep(x,a,b)) as
      (p: Vector3, time: number, build: number, lid: number, skin: boolean) =>
        { x: number; y: number; z: number; lidClose: number; cheekRaise: number;
          streetLookX: number; streetLookY: number };
  const brow = new Vector3(.032,1.594,.102), corner = new Vector3(.023,1.510,.108);
  const at = (p: Vector3, seconds: number, build = .4) => move(p,seconds,build,.06,true);
  assert.ok(at(brow,.45).streetLookX > 2, 'the glance leads the brow');
  assert.ok(at(brow,.45).y - at(brow,0).y < .0002);
  assert.ok(at(brow,2.2).streetLookX > .3 && at(brow,2.2).streetLookX < .8);
  assert.equal(at(brow,3).streetLookX,0);
  assert.ok(at(brow,1).y - at(brow,0).y > .0015);
  assert.ok(at(corner,2).y - at(corner,.9).y > .0015);
  assert.ok(at(corner,2).z < at(corner,.9).z - .001, 'a smile draws the lips around the teeth');
  const mid = new Vector3(0,1.51,.115), peak = new Vector3(.008,1.51,.114);
  assert.ok(at(peak,0).y - at(mid,0).y > .001, 'the resting lip seam dips at the centre');
  assert.ok(at(corner,2).y > at(corner,2,-.4).y, 'different leading corners');
  assert.ok(at(corner,2).cheekRaise > .16);
  assert.deepEqual(at(corner,0), at(corner,4.8), 'no jump as the next glance begins');
  const lash = new Vector3(.03,1.583,.102);
  assert.ok(at(lash,1).lidClose < at(lash,0).lidClose, 'the lid lifts with the brow');
  assert.ok(at(lash,2.1).lidClose > at(lash,2.9).lidClose + .09,
    'a brief narrowing accompanies the return glance');
  const dimple = new Vector3(.029,1.512,.108), cushion = new Vector3(.033,1.561,.102);
  assert.ok(at(dimple,2).z < at(corner,2).z - .001, 'the leading cheek dimples at the corner');
  assert.ok(at(cushion,2).z > at(cushion,0).z + .001, 'the cheek bunches below the lid');
  for (const time of [0,1,2,3,4]) {
    for (const close of [.054,.5,1]) {
      const skin = move(lash,time,.4,close,true);
      assert.deepEqual(skin,move(lash,time,.4,close,false), 'skin and lashes stay together');
      assert.ok(skin.lidClose >= 0 && skin.lidClose <= 1);
      if (close === 1) assert.equal(skin.lidClose, 1);
    }
  }
});
