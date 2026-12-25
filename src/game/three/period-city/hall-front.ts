import type { CityMeshBuilder } from './geometry';
import type { PeriodLot } from './layout';

/** Two signs flank the 8.2 m entrance. The apron must also leave a
 * clear footpath outside the plinth, even on a narrow pavement. */
export function pachinkoEntrance(lot: PeriodLot): boolean {
  return lot.typology === 'pachinko' && lot.row === 1 && lot.width >= 11 && lot.clearance >= 2.6;
}

/** Keep both sliding doors and the outer display windows clear. The
 * cloth hangs towards negative X, so measure to its centre. */
export function hallFlags(width: number): number[] {
  const end = width / 2 - .77;
  const poles = [end, -end + .43];
  if (end >= 6.11) poles.push(end - 1.33, -end + 1.76);
  return poles;
}

/** The house sign is already on the marquee. The supplier's painted
 * board above it has a 2:1 print, with a grille behind the raised case. */
export function hallBoard(b: CityMeshBuilder, lot: PeriodLot, base: number, parapet: number, close: boolean) {
  const w = lot.width * .5;
  const half = Math.min(w - 1.26, parapet - base - 1.52, 5.4);
  const sill = base + .75 + Math.max(0, parapet - base - 1.5 - half) * .17;
  const top = sill + half;
  const colour = ['#42423d','#673531','#315455'][lot.seed % 3]!;
  b.tint(colour).front('metal', -w+.1, w-.1, base+.05, parapet-.08, -.035);
  if (close) {
    const bays = Math.ceil(w / .19), pitch = (w - .19) / bays;
    b.tint('#786f60');
    for (let i = -bays; i <= bays; i++) {
      const x = pitch*i;
      b.box('metal', x-.021, x+.021, base+.08, parapet-.1, -.126, -.04, 'bk');
    }
    // A row of narrow louvers fills the space above the case.
    for (let y = top+.54; y < parapet-.27; y+=.27)
      b.box('metal', -w+.4, w-.4, y, y+.06, -.179, -.105, 'bk');
  }
  b.tint('#272429').box('metal', -half-.21, half+.21, sill-.195, top+.2, -.276, -.04, 'bk');
  b.tint('#9d8459');
  for (const x of [-half-.055, half+.055]) b.box('metal', x-.045, x+.045, sill-.115, top+.115, -.36, -.27, 'bk');
  for (const y of [sill-.056,top+.056]) b.box('metal', -half, half, y-.046, y+.046, -.36, -.27, 'bk');
  b.tint('#aea997').box('metal', -half-.238, half+.238, top+.15, top+.235, -.437, -.05, 'bk');
  return { half, sill, top };
}
