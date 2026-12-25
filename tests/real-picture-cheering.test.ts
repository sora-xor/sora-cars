import assert from 'node:assert/strict';
import test from 'node:test';
import { MathUtils } from 'three';
import { CHEER_BREATH, CHEERING } from '../src/game/three/period-city/cheering';

// Evaluate the two scalar shader chunks directly so changes to the
// animation cannot silently leave a separate CPU approximation passing.
const pose = new Function('mix', 'smoothstep', `
  const { floor, sign } = Math;
  const fract = x => x-floor(x);
  return (height, flagClock, gesture, x) => {
    const bearing = fract(72.55*height), casting = fract(71.27*height);
    const hat = fract(84.22*height), position = { x };
    let voicePitch = 0, cheer = 0, cheekRaise = 0;
    ${(CHEER_BREATH+CHEERING).replace(/\bfloat\b/g,'let')}
    return { beat, cheer, voicePitch, smileStrength, cheekRaise, squeeze, flare, browRaise, soften };
  };
`)(MathUtils.lerp, (a: number, b: number, t: number) => MathUtils.smoothstep(t,a,b)) as
  (height: number, seconds: number, gesture: number, x: number) => {
    beat: number; cheer: number; voicePitch: number; smileStrength: number; cheekRaise: number;
    squeeze: number; flare: number; browRaise: number; soften: number;
  };

test('leading sides vary while the jaw and nod agree and a blink closes completely', () => {
  const leads = new Set<number>();
  let intake = 0, recovery = 0, open = 0;
  for (let i=0; i<24; i++) {
    const height = .89+.0083*i, rest = .054+.059*(72.55*height % 1);
    for (let frame=0; frame<360; frame++) {
      const t = frame/60, gesture = .91*Math.sin(4*t+i);
      const a = pose(height,t,gesture,-1), b = pose(height,t,gesture,1);
      assert.equal(a.cheer,b.cheer);
      assert.equal(a.voicePitch,b.voicePitch);
      assert.ok(a.cheer >= 0 && a.cheer <= 1);
      for (const side of [a,b]) {
        assert.ok(side.flare >= 0 && side.flare < 1.25);
        assert.ok(side.smileStrength >= 0 && side.smileStrength < 1);
        assert.ok(side.cheekRaise >= 0 && side.cheekRaise < 1.11);
        for (const blink of [rest,.5,1]) {
          const closed = blink+(1-blink)*side.squeeze;
          assert.ok(closed >= 0 && closed <= 1);
          if (blink === 1) assert.equal(closed,1);
        }
      }
      if (a.beat > .11 && a.beat < .15) {
        assert.ok(a.flare > .6 && a.browRaise > .45 && a.squeeze < 0);
        intake++;
      }
      if (a.beat < .34 && Math.abs(a.smileStrength-b.smileStrength) > .04)
        leads.add(Math.sign(a.smileStrength-b.smileStrength));
      if (a.cheer > .8 && a.cheekRaise > .48 && a.squeeze > .11) open++;
      if (a.soften > .5 && a.cheer < .1 && a.cheekRaise > .3) recovery++;
    }
  }
  assert.equal(leads.size,2);
  assert.ok(intake && open && recovery, 'sample the entire reaction, including a quiet release');
});

test('a change in call or leading side never snaps the face at a phrase boundary', () => {
  for (const height of [.911,.967,1.001,1.032,1.084]) {
    const bearing = 72.55*height % 1, casting = 71.27*height % 1, hat = 84.22*height % 1;
    const boundary = (9-4.73*casting-2.29*hat)/(.314+.177*((5.17*bearing+hat)%1));
    for (const x of [-1,0,1]) {
      const { beat: before, ...a } = pose(height,boundary-.001,0,x);
      const { beat: after, ...b } = pose(height,boundary+.001,0,x);
      assert.ok(before>.99 && after<.01);
      assert.deepEqual(a,b);
    }
  }
});
