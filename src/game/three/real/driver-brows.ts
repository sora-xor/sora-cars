import { ACTORS } from '../driver-actors';

// Inner end, arch and tail heights in millimetres above the pupils and
// thickness relative to the base groom. Use one curve for both the close
// hairs and the pigment when a driver is seen across the starting grid.
export const arches = {
  [ACTORS.aki]:    [15.2, 19.1, 17.2, .84],
  [ACTORS.ren]:    [14.2, 17.0, 15.6, .99],
  [ACTORS.mei]:    [16.3, 18.5, 12.5, .72],
  [ACTORS.daichi]: [11.1, 17.5, 16.5, 1.16],
  [ACTORS.yui]:    [14.2, 16.7, 17.0, .76],
  [ACTORS.jun]:    [12.5, 15.0, 15.4, .97],
  [ACTORS.rei]:    [18.6, 18.4, 13.1, .84],
  [ACTORS.toru]:   [10.0, 14.8, 16.5, 1.22],
} as const;

export function browHeight(actor: number, x: number) {
  const [inner,peak,tail] = arches[actor as keyof typeof arches];
  const t = Math.min(1,Math.max(0,(Math.abs(x)-12)/42));
  return inner + (tail-inner)*t + (peak-.5*(inner+tail))*4*t*(1-t);
}
