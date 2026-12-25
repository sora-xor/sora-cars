import type { CityMeshBuilder } from './geometry';
import type { PeriodLot } from './layout';
import { printSlice, signPrint, verticalIndex, verticalWordSlice } from './signs';

// From the station to the bank street. The two faces of a box belong to
// the same tenant. Shorter cabinets above the cafés advertise upstairs rooms.
const tenants: readonly (readonly string[])[] = [
  ['喫茶','写真'], ['海運'], ['書店','英会話'], ['時計'], ['理容','内科'],
  ['カメラ'], ['中華','麻雀'], ['不動産'], ['時計','歯科'], ['洋食'],
  ['薬局','写真'], ['運送'], ['そば','碁会所'], ['居酒屋'], ['金融'],
];

/** Two-sided Showa lightboxes at the upstream pier, a position kept
 * clear of the scattered sleeves in realStreetSigns. All distances are
 * measured from the wall, including the gap for projecting window fins. */
export function kannaiDirectory(b: CityMeshBuilder, lot: PeriodLot): void {
  if (lot.character !== 'kannai' || lot.row !== 1 || lot.typology !== 'office' ||
      lot.style || lot.p > 620 || lot.width < 15 || lot.storeys < 4 || lot.clearance < 3.8) return;
  const { side, seed } = lot;
  const words = tenants[(Math.floor(lot.p / 9) + (side === 1 ? 4 : 0)) % tenants.length]!;
  const x = side * (lot.width * .5 - .46);
  const paint = ['#79372c','#264354','#38433d','#79372c','#68473a'][seed % 5]!;
  const steel = '#464345', lip = '#d7bb87';
  const width = (lot.width > 30 ? 1.43 : 1.13) + (seed % 5) * .057;
  const back = -.75, front = back - width, base = 3.68 + (seed % 7) * .24;
  const saved = b.print, colour = b.colour.clone();
  b.frame(lot.x, lot.base + lot.rise + .1, lot.z, lot.yaw);
  let y = base;
  for (const word of words) {
    const tenant = verticalIndex(word), slice = verticalWordSlice(tenant, 20, .5);
    const h = width * 4 * (slice[1] - slice[0]) + .24;
    const high = y + h;
    // Close the undersides above the driver. Recess the backing behind the acrylic.
    b.tint(paint).box('metal', x-.163,x+.163, y,high, front,back,'');
    for (const z of [front,back]) {
      b.tint(steel).box('metal', x-.185,x+.185,y,high,z-.046,z+.046,'');
      b.tint(lip).box('metal',x-.188,x+.188,y,high,z-.024,z+.024,'');
    }
    for (const u of [y+.056,high-.056]) {
      b.tint(steel).box('metal',x-.193,x+.193,u-.056,u+.056,front-.09,back+.09,'');
      b.tint(lip).box('metal',x-.201,x+.201,u-.022,u+.022,front-.099,back+.099,'');
      b.tint(steel).box('metal',x-.079,x+.079,u-.084,u+.084,back+.061,0,'');
      b.box('metal',x-.153,x+.153,u-.216,u+.216,-.12,.01,'');
    }
    b.print = printSlice(signPrint('vertical',tenant),...slice);
    b.tint('#fff6ed');
    for (const s of [-1,1] as const) b.side('sign',x+.174*s,front+.053,back-.053,y+.123,high-.123,s);
    // The luminous edge is visible down the street after the face slips out of view.
    b.colour.setRGB(1.71,.71,.24);
    b.front('lamp',x-.042,x+.042,y+.184,high-.184,front-.049);
    b.wallLamp(x,(high+y)*.5,back-.11,1.28,lot.p);
    y=high+.178;
  }
  b.colour.setRGB(2.21,1.31,.54);
  b.flat('lamp',x-.136,x+.136,front+.12,back-.09,base-.012,-1);
  b.print=saved;
  b.colour.copy(colour);
}
