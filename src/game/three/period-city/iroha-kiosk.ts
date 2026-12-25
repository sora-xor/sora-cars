import { FLORA_STRIDE } from './flora';
import { type CityMeshBuilder, PAPER_LIGHT } from './geometry';
import { type PeriodCityLayout, poseAt } from './layout';
import { paintedFront, paintedSide } from './painted-shops';
import { roadPlantingClear } from './planting';
import { signIndex, signPrint } from './signs';

export const TEA_STOP = 6965;

/** The small tea counter above the outside wall, before the summit apron. */
export function irohaKiosk(b: CityMeshBuilder, layout: PeriodCityLayout, key: number): void {
  const owner = Math.floor(TEA_STOP / layout.chunkLength);
  if (!layout.street.akechidairaSummit || layout.street.mountainWoods !== 'irohazaka' ||
    layout.course.length < TEA_STOP || Math.abs(owner - key) > 1) return;
  const at = poseAt(layout.course, TEA_STOP), d = at.width + 5.2;
  const x = at.x - Math.cos(at.heading) * d, z = at.z + Math.sin(at.heading) * d;
  const yaw = at.heading - Math.PI / 2, c = Math.cos(yaw), s = Math.sin(yaw);
  const ground = layout.groundHeightAt(x, z);
  if (ground === null || !Number.isFinite(ground) || !roadPlantingClear(layout.course, x, z, 3.5)) return;

  // Planting from the adjoining stretches can overlap the eaves.
  for (let i = b.flora.length - FLORA_STRIDE; i >= 0; i -= FLORA_STRIDE) {
    const dx = b.flora[i + 1]! + b.originX - x, dz = b.flora[i + 3]! + b.originZ - z;
    if (Math.abs(dx * c - dz * s) < 3.6 && Math.abs(dx * s + dz * c) < 2.9) b.flora.splice(i, FLORA_STRIDE);
  }
  if (key !== owner) return;
  const floor = at.y + .36;
  b.frame(x, floor, z, yaw);
  b.tint('#594959').box('stone', -2.6, 2.6, Math.min(-1, ground - floor - 1), .12, -1.8, 1.8, 'b');
  if (b.frontage?.summit()) {
    // Back the original vertical tea sign with its own board on the new return wall.
    b.tint('#452b1d').box('wall', -2.565, -2.37, .82, 2.6, .88, 1.48);
    b.wallLamp(0, 2.4, -1.7, .63, TEA_STOP);
  } else {
    kioskShell(b);
  }
  const print = b.print;
  b.print = signPrint('vertical', signIndex('vertical', '茶屋'));
  b.tint('#fff1dd').side('sign', -2.58, .92, 1.46, .86, 2.57, -1);
  b.print = print;
  b.colour.setRGB(2.3, 1.12, .31);
  b.paperLight(PAPER_LIGHT.andon, () => b.box('lamp', -2.76, -2.48, 1.82, 2.55, -1.56, -1.26));
  b.beacon(-2.78, 2.18, -1.58, 2.4, 1.04, .22, .53);
  b.frame(0, 0, 0, 0);
}

function kioskShell(b: CityMeshBuilder) {
  b.tint('#824531').box('wall', -2.4, 2.4, .12, 2.95, -1.5, 1.5, 'bt');
  b.tint('#633330').gableEnds('wall', -2.4, 2.4, -1.5, 1.5, 2.95, .88);
  paintedSide(b, 'tea', -2.412, -1.4, 1.4, .76, 2.48, -1, 1.68);
  paintedFront(b, 'counter', -2.3, 2.3, .76, 2.48, -1.52, 1.55);
  b.tint('#3b2227');
  for (const u of [-2.4, -1.32, -.4, .54, 1.45, 2.4]) b.box('wall', u - .06, u + .06, .14, 2.86, -1.63, -1.46);
  for (const v of [-1.5, .24, 1.5]) b.box('wall', -2.51, -2.39, .14, 2.86, v - .06, v + .06);
  for (const y of [.68, 2.11, 2.46, 2.72]) {
    const h = y === 2.11 ? .04 : .12;
    b.box('wall', -2.54, 2.54, y, y + h, -1.66, -1.5);
    b.box('wall', -2.55, -2.4, y, y + h, -1.62, 1.62);
  }
  b.tint('#312b40').gableRoof('roof', -2.4, 2.4, -1.5, 1.5, 2.95, .88, .48);
  b.tint('#46405a').box('roof', -2.79, 2.79, 3.76, 3.91, -.1, .1);
  for (const side of [-1, 1]) {
    const eave = 1.96 * side;
    b.tint('#2a2132').box('roof', -2.71, 2.71, 2.62, 2.75, eave - .06, eave + .06);
    for (let i = -12; i <= 12; i++) {
      const u = i * .22;
      b.tint('#54485c').face('roof', [[u-.028, 2.75, eave], [u+.028, 2.75, eave],
        [u+.028, 3.85, 0], [u-.028, 3.85, 0]], [0, .874, .486 * side]);
    }
  }
}
