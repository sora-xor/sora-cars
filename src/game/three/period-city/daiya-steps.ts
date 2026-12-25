import type { CityMeshBuilder } from './geometry';
import { siteBoard } from './signs';
import { face } from './valley-bank';

function lantern(b: CityMeshBuilder, x: number, y: number, z: number) {
  b.tint('#716e60').box('granite', x - .47, x + .47, y - .28, y + .25, z - .47, z + .47);
  b.tint('#98917a').cylinder('granite', x, y + .24, z, .34, .23, 8);
  b.tint('#746f63').cylinder('stone', x, y + .45, z, .16, 1.22, 8);
  b.tint('#98917a').cylinder('granite', x, y + 1.61, z, .46, .15, 8);
  b.tint('#ecc48a').box('lamp', x - .236, x + .236, y + 1.78, y + 2.26, z - .236, z + .236);
  for (const dx of [-.26,.26]) for (const dz of [-.26,.26])
    b.tint('#7f7663').box('granite', x + dx - .063, x + dx + .063, y + 1.71, y + 2.3, z + dz - .063, z + dz + .063);
  b.tint('#555a4a').cylinder('granite', x, y + 2.26, z, .58, .15, 8);
  b.tint('#6b6e5a').cylinder('granite', x, y + 2.41, z, .41, .11, 8);
  b.tint('#85846d').cylinder('granite', x, y + 2.52, z, .16, .23, 8);
}

/** Facing the old path at the north end of Nikkō-bashi. The path forks
 * before the steps on the right. Distances here are in the bridge frame. */
export function daiyaSteps(b: CityMeshBuilder) {
  face(b.tint('#807463'), 'ground', [[-6,-.127,23.4], [2,-.08,29.4], [6,.09,36], [-8,.09,36]]);
  b.tint('#777267').box('granite', -8, 6, -.64, .091, 36, 39);
  for (const x of [-7.15, 4.84]) lantern(b, x, .07, 36.2);
  b.tint('#422c1f').box('wall', .26, .57, -.36, 3.04, 34.25, 34.51);
  b.box('wall', -1.03, 1.98, 2.12, 2.85, 34.16, 34.34);
  const print = b.print;
  b.print = siteBoard('hongu');
  b.tint('#fff3de').front('sign', -.99, 1.94, 2.14, 2.83, 34.14);
  b.print = print;

  const flight = (x: number, w: number, z: number, y: number, steps: number, depth: number, rise: number) => {
    for (let i = 0; i < steps; i++) {
      const front = z + depth * i, top = y + (i + 1) * rise;
      b.tint(i % 3 ? '#9c9787' : '#918d7d').box('granite', x - w, x + w, -.41, top, front, front + depth, 'bk');
      b.tint('#b6ae98').box('stone', x - w, x + w, top - .061, top + .003, front - .022, front + .064, 'bk');
      for (const sign of [-1,1]) {
        const u = x + (w + .21) * sign;
        b.tint('#696a5b').box('stone', u - .21, u + .21, -.42, top + .34, front, front + depth, 'bk');
        b.tint('#a19d88').box('granite', u - .248, u + .248, top + .32, top + .42, front, front + depth);
        if (i === 0 || i === steps - 1) lantern(b, u, top + .37, front + .28);
      }
    }
    return y + steps * rise;
  };
  for (const x of [-4.5, 2.33]) {
    const w = x < 0 ? 2.32 : 2.01;
    const landing = flight(x, w, 39, .09, 16, .46, .178);
    b.tint('#837c70').box('stone', x - w - .42, x + w + .42, -.46, landing, 46.36, 51);
    const top = flight(x, w, 51, landing, 17, .5, .169);
    b.tint('#857e6c').box('ground', x - w, x + w, -.31, top, 59.5, 83);
  }
  // Undressed retaining stones continue out into the cedar bank.
  for (const s of [-1,1]) for (let i = 0; i < 7; i++) {
    const x = s < 0 ? -8 - i * 1.35 : 5 + i * 1.35;
    b.tint(i % 3 ? '#626154' : '#6a6c5e').box('stone', x - .7, x + .7, -.44, 2 + .23 * i, 39, 50);
  }
  b.tint('#585d4e').box('stone', -1.76, -.11, -.43, 2.89, 39, 55);
  // The small western approach and its weathered crossbeam.
  for (const x of [-6.66, -2.34]) {
    b.tint('#8d8977').cylinder('granite', x, 2.73, 48.8, .31, 4.33, 12);
    b.tint('#555548').cylinder('stone', x, 2.85, 48.8, .43, .44, 10);
  }
  b.tint('#8a8779').box('granite', -7.22, -1.78, 5.88, 6.21, 48.57, 49.03);
  b.box('granite', -7.61, -1.39, 6.96, 7.25, 48.41, 49.19);
  b.tint('#4f5349').box('stone', -7.76, -1.24, 7.23, 7.49, 48.33, 49.27);
  b.tint('#786e59').box('granite', -4.86, -4.14, 6.17, 7.1, 48.45, 48.93);
}
