import type { Color } from 'three';
import { WALL_PATTERN, type CityMeshBuilder } from './geometry';
import { hashInts } from './layout';
import { AWNING_VALANCE, awningPrint } from './awnings';
import { printSlice } from './signs';

/** Bowed tent frames and folding shop shades. Keep the hem at the original
 * anchor so the existing light tube, flags and hanging lamps still fit. */
export function tentFrame(b: CityMeshBuilder, seed: number, x0: number, x1: number, y: number,
  reach: number, drop: number, tint: Color, design: number): boolean {
  const code = hashInts(seed, Math.round(x0 * 100), 526);
  if (reach < .32 || drop < .34 || code % 5 === 0) return false;
  const bowed = code % 5 <= 2;
  const sections = bowed ? 6 : 3;
  const cloth = awningPrint(design), stripe = awningPrint(0);
  const lip = .26; // The paper lantern hooks hang from this seam.
  const support = code & 256 ? '#65554a' : '#797d77';
  const trim = code & 1024 ? '#c8bba4' : '#a59a89';
  const profile = Array.from({ length: sections + 1 }, (_, i) => {
    const f = i / sections, a = f * Math.PI * .5;
    return { z: -reach * (bowed ? Math.sin(a) : f),
      h: y - drop * (bowed ? 1 - Math.cos(a) : f + .042 * Math.sin(2 * a)), length: 0 };
  });
  // Allocate the original print by developed length to preserve the type.
  for (let i = 1; i <= sections; i++) {
    const p = profile[i - 1], q = profile[i];
    q.length = p.length + Math.hypot(p.h - q.h, p.z - q.z);
  }
  const total = profile[sections].length, pattern = b.pattern;
  b.pattern = WALL_PATTERN.plain;
  for (let i = 1; i <= sections; i++) {
    const p = profile[i - 1], q = profile[i];
    const length = q.length - p.length, ny = (p.z - q.z) / length, nz = (q.h - p.h) / length;
    b.colour.copy(tint).multiplyScalar(.935 + (i & 1) * .065);
    b.print = printSlice(cloth, 1 - (1 - AWNING_VALANCE) * q.length / total, 1 - (1 - AWNING_VALANCE) * p.length / total);
    b.face('awning', [[x1,q.h,q.z],[x0,q.h,q.z],[x0,p.h,p.z],[x1,p.h,p.z]], [0,ny,nz]);
    if (bowed) {
      const a = (i - 1) * Math.PI / (2 * sections), c = i * Math.PI / (2 * sections);
      const normal = (t: number) => {
        const up = reach * Math.cos(t), front = -drop * Math.sin(t), norm = Math.hypot(up,front);
        return [0, up/norm, front/norm] as const;
      };
      b.smoothPaper('awning', normal(c), normal(c), normal(a), normal(a));
    }
    b.colour.copy(tint).multiplyScalar(.42);
    b.face('wall', [[x0,p.h-.024,p.z],[x1,p.h-.024,p.z],[x1,q.h-.024,q.z],[x0,q.h-.024,q.z]], [0,-ny,-nz]);
    for (const x of [x0, x1]) {
      const side = x === x0 ? -1 : 1;
      if (bowed) {
        b.colour.copy(tint).multiplyScalar(.78);
        b.face('wall', [[x,p.h,p.z],[x,q.h,q.z],[x,y-drop,0]], [side,0,0]);
      }
      // Tubular edge binding, visible even looking along the street.
      b.tint(trim).face('metal', [[x,p.h,p.z],[x,q.h,q.z],[x,q.h-.033,q.z],[x,p.h-.033,p.z]], [side,0,0]);
    }
  }
  const h = y - drop;
  b.colour.copy(tint);
  b.print = printSlice(cloth, 0, AWNING_VALANCE);
  b.front('awning', x0, x1, h - lip, h, -reach);
  b.tint(support).box('metal',x0-.028,x1+.028,h-.034,h+.009,-reach+.012,-reach+.056,'k');
  b.tint(trim).box('metal',x0-.024,x1+.024,y-.03,y+.048,-.052,.018,'k');
  for (const x of [x0+.051, x1-.051]) {
    const side = x < (x0 + x1) / 2 ? -1 : 1;
    b.tint(support).box('metal',x-.023,x+.023,h-.041,h+.004,-reach+.024,.01,'k');
    if (!bowed) {
      b.tint(trim).face('metal', [[x,h,-reach+.047],[x,h-.047,-reach+.047],[x,h+.191,0],[x,h+.238,0]], [side,0,0]);
      b.box('metal',x-.05,x+.05,h-.08,h+.11,-.099,0,'k');
    }
    b.tint(trim).box('metal',x-.048,x+.048,h-.063,h+.028,-reach-.018,-reach+.084,'k');
  }
  b.colour.copy(tint).multiplyScalar(.4);
  b.print = printSlice(stripe, AWNING_VALANCE, 1);
  b.pattern = pattern;
  return true;
}
