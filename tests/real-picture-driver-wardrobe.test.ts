import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { bib, jacketPattern, neckBinding, shirtFront, sleevePattern } from '../src/game/three/real/driver-jacket';

test('each open front clears the embroidered SORA badge and its binding', () => {
  const { neck, slope, jacket, vest, suit } = shirtFront;
  const [x, y, radius] = jacketPattern.crest;
  // Sample around the outside of the binding on both ends of the chest
  // depth range. The opening must clear its 5 mm seam and contact shadow.
  for (const [halfWidth, taper] of [jacket, vest, suit]) {
    for (const z of [-.065,.02]) for (let i = 0; i < 64; i++) {
      const angle = i * Math.PI / 32;
      const px = x + (radius+.004)*Math.cos(angle);
      const py = y + ((radius+.004)*Math.sin(angle) + .11*(z+.013))/.94;
      const down = neck[0] - py + slope*(z-neck[1]);
      assert.ok(px - halfWidth + taper*down > .006);
    }
  }
});

test('Toru’s knot fits inside both lapels and above the seat belt', () => {
  const { neck, slope, suit, knot } = shirtFront;
  const { webbingAxis, webbingAt, webbingHalf } = jacketPattern;
  assert.ok(knot[0] > knot[1] && knot[1] > 0);
  for (const t of [0,1]) {
    const down = t*knot[2];
    const width = knot[0]*(1-t) + knot[1]*t;
    assert.ok(width + .006 < suit[0] - down*suit[1]);
    for (const z of [neck[1],-.034]) {
      const y = neck[0] - down + slope*(z-neck[1]);
      const across = -width*webbingAxis[0] + (y-webbingAt[0])*webbingAxis[1] + (z-webbingAt[1])*webbingAxis[2];
      assert.ok(across > webbingHalf);
    }
  }
});

test('Aki’s bib holds the full crest clear of the seat belt, stitched edge and buckle', () => {
  const { webbingAxis, webbingAt, webbingHalf } = jacketPattern;
  const [x, y, radius] = bib.crest;
  for (const z of [-.021,.029]) for (let i = 0; i < 64; i++) {
    const angle = i * Math.PI / 32;
    const px = x + (radius+.004)*Math.cos(angle);
    const py = y + ((radius+.004)*Math.sin(angle) + .11*(z+.013))/.94;
    const across = px*webbingAxis[0] + (py-webbingAt[0])*webbingAxis[1] + (z-webbingAt[1])*webbingAxis[2];
    assert.ok(across > webbingHalf + .0062);
    const high = py - bib.top + .008*Math.cos(20*px) + .18*(z+.018);
    const t = Math.max(0, Math.min(1, (high+.058)/.073));
    const width = bib.width - .024*t*t*(3-2*t);
    assert.ok(high < -.011 && px < width-.004);
    assert.ok(py + .14*(z+.04) < bib.buckle-.010);
  }
});

test('the crew neck covers the tip of the V and stays below the jaw and behind the gloves', () => {
  const file = new URL('../public/assets/models/driver/authoring/seated-fit.json', import.meta.url);
  const { bones } = JSON.parse(readFileSync(file,'utf8'));
  const { bottom, top, back, front, half, jersey, dark, roll, curve } = neckBinding;
  const [y,z] = shirtFront.neck;
  assert.ok(bottom < y && back < z && front > z);
  for (const rim of [jersey,dark]) {
    assert.ok(rim - roll > y);
    assert.ok(rim + curve*shirtFront.jacket[0]**2 < top);
  }
  assert.ok(half > shirtFront.jacket[0]);
  assert.ok(top < bones.jaw.tail[1]-.025);
  for (const side of ['L','R']) assert.ok(front < bones['wrist.' + side].head[2]-.12);
});

test('both sizes of sleeve badge fit between the shoulder seam and the folded cuff', () => {
  const { patch, metresPerTexel, radius, small, leftRoll } = sleevePattern;
  // Measured on the left sleeve island of casualsuit01. The seam
  // slopes up from v=1515 to v=1487 across this part of the upper arm.
  for (const r of [small,radius]) {
    const du = (r+.004)/metresPerTexel[0], dv = (r+.004)/metresPerTexel[1];
    assert.ok(patch[0]-du > 1585 && patch[0]+du < 1670);
    assert.ok(patch[1]-dv > 1515);
    assert.ok((leftRoll - patch[1] - dv)*metresPerTexel[1] > .028);
  }
});
