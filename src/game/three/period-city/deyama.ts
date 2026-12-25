import { Group, Mesh, type Material } from 'three';
import { CityMeshBuilder, type CityMaterialKey } from './geometry';
import { poseAt, type PeriodCityLayout } from './layout';
import { DEYAMA_RAIL as RAIL, DEYAMA_WIRE as WIRE } from './deyama-plan';

// Local X points from the valley into the cutting. Both spans in railGirder
// carry a single track, with the top of the rail above the plate girder's floor.
function track(b: CityMeshBuilder, bank: number) {
  const far = -bank - 61, hill = bank + 17;
  b.tint('#4d4340').box('metal', far, hill, 7.69, 8.1, -1.17, 1.17);
  for (const z of [-.72, .72]) b.tint('#8a827c').box('metal', far, hill, 8.1, RAIL, z - .05, z + .05);
  // Carry the contact wire from the truss to the first mast on the hillside.
  b.tint('#867668').box('metal', far, hill, WIRE, WIRE + .034, -.018, .018, '');
  for (let i = 0; i <= 8; i += 2) {
    const x = -bank - 61 * i / 8;
    b.tint('#476453').box('metal', x - .12, x + .12, 15.79, 16.09, -2.17, 2.17, '');
    b.tint('#687673').box('metal', x - .04, x + .04, WIRE, 15.8, -.04, .04);
  }
  for (const x of [bank + 1, hill - 1]) {
    b.tint('#909295').cylinder('metal', x, 8, 2.1, .11, 6.5);
    b.box('metal', x - .06, x + .06, 13.82, 13.96, -.46, 2.1, '');
    b.box('metal', x - .04, x + .04, WIRE, 13.82, -.04, .04);
  }
  // Transverse web stiffeners, flanges and the low-pressure lamps under the
  // girder keep the crossing legible from below as the carriage leaves view.
  for (const side of [-1, 1] as const) {
    const z = 1.78 * side;
    for (let i = 0; i <= 12; i++) {
      const x = bank * (i / 6 - 1);
      b.tint('#637064').box('metal', x - .064, x + .064, 7.6, 9.5, z - .09, z + .09, '');
      b.colour.setRGB(.038, .059, .055);
      b.front('lamp', x - .052, x + .052, 7.72, 9.43, 1.88 * side, side);
    }
    for (const y of [7.6, 9.42]) b.tint('#768375').box('metal', -bank, bank, y, y + .09, z - .12, z + .12, '');
    const x = (bank - 4) * side;
    b.tint('#6a6861').box('metal', x - .21, x + .21, 7.48, 7.82, -.78, .78);
    b.colour.setRGB(2.15, 1.46, .67);
    b.flat('lamp', x - .17, x + .17, -.69, .69, 7.48, -1);
  }
}

/** A short Tozan coach in orange-vermilion and grey. Centre its frame on
 * the rail head with the cab pointing to the given end along local X. */
export function tozanCoach(b: CityMeshBuilder, end: -1 | 1) {
  b.tint('#373439').box('metal', -6.87, 6.87, .37, 1, -1, 1, '');
  for (const x of [-4.55, 4.55]) b.box('metal', x - 1.07, x + 1.07, 0, .7, -1.12, 1.12, '');
  b.tint('#e8451c').box('metal', -6.97, 6.97, .85, 3.38, -1.24, 1.24, '');
  b.tint('#afabaa').box('metal', -6.99, 6.99, 1.77, 3.23, -1.25, 1.25, 'bt');
  b.tint('#938988').box('metal', -6.93, 6.93, 3.37, 3.56, -1.15, 1.15);
  for (const x of [-3, 0, 3]) b.box('metal', x - .85, x + .85, 3.56, 3.8, -.76, .76);
  for (const side of [-1, 1] as const) {
    const pane = (x: number, w: number, low: number, high: number, z: number) =>
      b.front('lamp', x - w, x + w, low, high, side * z, side);
    b.colour.setRGB(.44, .054, .016); pane(0, 6.95, 1.32, 1.77, 1.251);
    b.colour.setRGB(.16, .028, .01); pane(0, 6.95, .88, 1.32, 1.251);
    b.colour.setRGB(.61, .085, .024); pane(0, 6.95, 3.23, 3.37, 1.251);
    b.colour.setRGB(.32, .28, .26); pane(0, 6.96, 1.77, 3.23, 1.255);
    for (let i = -5; i <= 5; i++) {
      const x = i * 1.21, door = Math.abs(i) === 4, w = door ? .31 : .517;
      if (door) {
        b.tint('#43373d').front('metal', x - .56, x + .56, 1, 3.19, side * 1.26, side);
        b.colour.setRGB(.25, .22, .19); pane(x, .52, 1.04, 3.15, 1.27);
      }
      b.tint('#271f23').front('metal', x - w - .04, x + w + .04, 1.9, 3.097, side * 1.28, side);
      const gain = i === 5 * end ? .21 : door ? .6 : .86 + .24 * Math.sin(i * 7 + end);
      b.colour.setRGB(1.34, .87, .47).multiplyScalar(gain); pane(x, w, 1.95, 3.04, 1.29);
      b.colour.setRGB(2.35, 1.94, 1.48).multiplyScalar(gain); pane(x, w, 2.84, 3.04, 1.3);
      if (!door) {
        b.tint('#896053').front('metal', x - w, x + w, 2.73, 2.77, side * 1.31, side);
        if (i !== 5 * end && (i + end) % 3) {
          const u = x + .24 * Math.cos(i * 4 + end);
          const h = 2.23 + .09 * Math.sin(6 * i - end * 3), z = side * 1.31;
          b.face('metal', [[u - .23, 1.95, z], [u - .16, h, z], [u + .13, h + .02, z], [u + .22, 1.95, z]], [0, 0, side]);
          b.front('metal', u - .099, u + .099, h - .02, h + .17, z, side);
          b.face('metal', [[u - .099, h + .17, z], [u - .053, h + .226, z],
            [u + .047, h + .23, z], [u + .099, h + .17, z]], [0, 0, side]);
        }
      }
    }
    b.tint('#253339').side('metal', end * 7, .15 * side, 1.12 * side, 1.88, 3.1, end);
    if (end === 1) b.colour.setRGB(4.1, 3.4, 2.4);
    else b.colour.setRGB(3.5, .054, .012);
    b.side('lamp', end * 7, .72 * side, .97 * side, 1.38, 1.58, end);
  }
  b.colour.setRGB(.23, .033, .013);
  b.side('lamp', end * 6.99, -1.24, 1.24, .91, 1.77, end);
  // Raised diamond collector, its shoe level with the contact wire.
  const x = -4.61 * end, top = WIRE - RAIL;
  for (const side of [-1, 1] as const) {
    const z = .42 * side;
    for (const d of [-1, 1]) for (const y of [3.56, top]) {
      const u = x + d * .93;
      b.tint('#92958b').face('metal', [[x - .06, y, z], [x + .06, y, z], [u + .06, 4.23, z], [u - .06, 4.23, z]], [0, 0, side]);
    }
  }
  b.box('metal', x - .12, x + .12, top - .08, top, -.93, .93, '');
}

export function buildDeyama(b: CityMeshBuilder, layout: PeriodCityLayout, key: number,
  group: Group, materials: Record<CityMaterialKey, Material>) {
  if (layout.street.riverside !== 'hakone') return;
  const arch = layout.street.arches?.find(a => a.kind === 'rail-girder');
  if (!arch || key !== Math.floor(arch.p / layout.chunkLength)) return;
  const { x, y, z, width, heading } = poseAt(layout.course, arch.p);
  b.frame(x, y, z, heading);
  if (!layout.street.hakone1986) track(b, width + 4.2);
  b.frame(0, 0, 0, 0);
  const train = new Group(), coaches = new CityMeshBuilder(0, 0);
  train.name = 'Hakone Tozan Railway';
  train.rotation.y = heading;
  for (const end of [-1, 1] as const) {
    coaches.frame(end * 7.14, RAIL, 0, 0);
    tozanCoach(coaches, end);
  }
  for (const [k, g] of coaches.finish()) train.add(new Mesh(g, materials[k]));
  group.add(train);
  b.triangles += coaches.triangles;

  // Start the crossing on approach. The train moves on the scenery clock,
  // even if the driver stops or reverses.
  const { originX, originZ } = b;
  if (layout.street.hakone1986) {
    let entered: number | undefined;
    let previousTime = 0, previousProgress = 0;
    return (time: number, progress: number) => {
      const approach = progress - arch.p + 176;
      // Seek or race restart. A stopped driver still sees the train move,
      // and a camera jumping between positions receives that site's phase.
      if (time < previousTime || (time === previousTime && Math.abs(progress - previousProgress) > 3)) entered = undefined;
      previousTime = time; previousProgress = progress;
      if (approach < -80 || !time) entered = undefined;
      else if (approach >= 0) entered ??= time - approach / 26;
      // With animation disabled keep the pair entirely over the river.
      const along = !time ? -32 : -48 + 6.25 * Math.max(0, time - (entered ?? time));
      train.visible = along < 28;
      train.position.set(x - originX + Math.cos(heading) * along, y, z - originZ - Math.sin(heading) * along);
    };
  }
  // Archived illustrated courses retain the original crossing cue.
  const speed = 4.8, start = -19, stop = width + 6;
  // Two seconds of braking keep the lead cab inside the hillside cutting.
  const cruise = (stop - start) / speed - 1;
  let entered: number | undefined;
  return (time: number, progress: number) => {
    const approach = progress - arch.p + 108;
    if (approach < -110 || time === 0) entered = undefined;
    else if (approach >= 0) entered ??= time - approach / 27;
    const elapsed = time === 0 ? 3 : Math.max(0, time - (entered ?? time));
    const braking = Math.min(1, Math.max(0, (elapsed - cruise) * .5));
    const along = start + speed * (Math.min(cruise, elapsed) + braking * (2 - braking));
    train.position.set(x - originX + Math.cos(heading) * along, y, z - originZ - Math.sin(heading) * along);
  };
}
