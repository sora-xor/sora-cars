import { REAL_SHUTTER_PATTERN, WALL_PATTERN, type CityMeshBuilder } from './geometry';
import type { PeriodLot } from './layout';
import { servicePrint } from './signs';

/** The gas line, meter and register fit in the original 20 cm envelope.
 * Only a walkable alley has space for a second cabinet and service board.
 * All the pieces are part of the front row's existing material batches. */
export function meterBoard(b: CityMeshBuilder, lot: PeriodLot, s: -1 | 1, z: number) {
  const gap = lot.realFlankGap?.[s < 0 ? 0 : 1] ?? .2;
  if (gap < .2 || lot.row !== 1 || z < .5 || z + .54 > lot.depth) return;
  const saved = b.colour.clone(), print = b.print;
  const x = (depth: number) => s * (lot.width * .5 + depth);
  const block = (at: number, width: number, low: number, high: number, depth: number, colour: string) =>
    b.tint(colour).box('metal', Math.min(x(0),x(depth)),Math.max(x(0),x(depth)),low,high,
      z + at, z + at + width, s > 0 ? 'l' : 'r');
  const label = (kind: 'gas' | 'electric' | 'fire', at: number, width: number, y: number, depth: number) => {
    b.print = servicePrint(kind);
    b.colour.setRGB(0,0,1);
    b.side('sign',x(depth),z + at,z + at + width,y,y + .25 * width,s);
  };
  // Stained plaster behind the riser. Keep the original patch visible
  // below the replacement fittings and the pipe in front of the board.
  b.tint('#54483e').side('wall',x(.007),z+.33,z+.52,.15,2.4,s);
  block(0,.3,1.1,1.45,.18, lot.seed & 4 ? '#a7a59b' : '#918e79');
  label('gas',.038,.224,1.286,.187);
  b.tint('#858980').cylinder('metal',x(.077),-.12-lot.rise,z+.425,.033,2.58+lot.rise,6,false);
  block(.275,.18,1.171,1.223,.091,'#726557');
  block(.381,.087,.32,.4,.129,'#8a593a');
  block(.384,.082,2.42,2.5,.131,'#50473c');
  if (gap >= .5) {
    // The feed enters through the wall above the cabinet. A strip of
    // later zinc flashing stands proud of the old mounting board.
    block(-.097,.486,1.5,2.08,.035,'#655140');
    block(-.038,.354,1.565,2.036,.206, lot.seed & 8 ? '#90958d' : '#788078');
    block(-.061,.4,2.036,2.066,.252,'#706d62');
    block(.07,.042,2.066,2.84,.075,'#aba394');
    label('electric',.012,.249,1.84,.213);
    b.tint('#332e2a').side('metal',x(.214),z+.044,z+.225,1.678,1.704,s);
    if (lot.seed % 3 !== 0) label('fire',-.021,.315,1.571,.215);
  }
  b.print = print;
  b.colour.copy(saved);
}

/** A replacement shoe discharges over a cast-iron grate. Continue the
 * concrete curb below the uphill plinth so the shoe never hangs in air. */
export function downpipeDrain(b: CityMeshBuilder, x: number, rise: number, seed: number) {
  const saved = b.colour.clone(), paint = b.paint, pattern = b.pattern;
  const centre = x - Math.sign(x)*.065;
  b.paint = null;
  b.pattern = WALL_PATTERN.plain;
  b.tint('#796f61').box('wall',centre-.17,centre+.17,-.21-rise,.024,-.324,0,'bk');
  b.paint = paint;
  b.pattern = pattern;
  b.tint('#2e2c2b').flat('metal',centre-.141,centre+.141,-.295,-.024,.03);
  b.tint('#67584b');
  for (let k=0; k<5; k++) {
    const z = -.273 + .05*k;
    b.flat('metal',centre-.143,centre+.143,z,z+.023,.035);
  }
  b.tint(seed & 8 ? '#87634d' : '#6a6861').box('metal',x-.057,x+.057,.068,.185,-.186,-.028,'k');
  b.tint('#343332').front('metal',x-.041,x+.041,.073,.103,-.192);
  b.colour.copy(saved);
}

/** One door per unfitted opening. The notice and inset pull sit on
 * the slats just above the heavy bar, including on half-shut shops. */
export function rollerDoor(b: CityMeshBuilder, opening: { x0: number; x1: number; top: number }, drop: number, seed: number) {
  const { x0, x1, top } = opening;
  const pattern = b.pattern, print = b.print, saved = b.colour.clone();
  const bottom = top-drop, centre = (x0+x1)*.5;
  b.tint('#7a7c7a').box('metal',x0-.05,x1+.05,top-.02,top+.28,-.3,0,'bk');
  b.pattern = REAL_SHUTTER_PATTERN;
  b.tint(seed & 1 ? '#9ea09c' : '#879292').front('wall',x0,x1,bottom,top-.02,-.12);
  b.pattern = pattern;
  b.tint('#5a5c5a').box('metal',x0,x1,bottom-.06,bottom,-.152,-.088,'kt');
  b.tint('#313536').front('metal',centre-.127,centre+.127,bottom+.028,bottom+.081,-.129);
  b.tint('#beb7a3').front('metal',centre-.109,centre+.109,bottom+.061,bottom+.083,-.137);
  if (drop >= .68 && seed % 4 !== 0) {
    const words = ['closed','preparing','delivery','tuesday','wednesday'] as const;
    b.print = servicePrint(words[(seed >>> 4) % words.length]!);
    b.colour.setRGB(0,0,1);
    const px = centre + (seed & 8 ? .25 : -.25), y = bottom + .203, skew = seed & 2 ? .018 : -.016;
    b.face('sign',[[px+.366,y,-.136],[px-.366,y+skew,-.136],[px-.366,y+.183+skew,-.129],
      [px+.366,y+.183,-.129]],[0,.038,-.99928]);
  }
  b.print = print;
  b.colour.copy(saved);
}
