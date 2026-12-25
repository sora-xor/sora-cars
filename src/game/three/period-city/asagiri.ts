import { REAL_ROAD_GUIDE } from '../real/city';
import type { CityMeshBuilder } from './geometry';
import { signPrint } from './signs';

/** The interchangeable face sits on the six aluminium extrusions in
 * art/asagiri/hardware.py. Keep the route lettering in the sign batch
 * so changing destination never duplicates a texture or a mesh. */
export function guideFace(b: CityMeshBuilder, pole: number, destination: number) {
  const print = b.print, colour = b.colour.clone();
  b.print = signPrint('guide', destination);
  b.colour.setRGB(...REAL_ROAD_GUIDE);
  b.front('sign', pole + .56, pole + 5.30, 4.918, 7.282, -.432);
  b.print = print;
  b.colour.copy(colour);
}
