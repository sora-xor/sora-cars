import { PAPER_LIGHT, WALL_PATTERN, WINDOW_KIND, type CityMeshBuilder } from './geometry';
import { crossGable } from './town-eaves';

/**
 * The pond's buildings are seen across fifty metres of open water. Vary the
 * ridge heights, dark eaves and lit bays at that scale. These are scenic
 * houses, drawn in the pond cell's existing batches, facing local -Z.
 */
export function naramachiHouse(b: CityMeshBuilder, random: () => number, width: number, depth: number): void {
  const style = random(), inn = style < .2, gallery = style < .5, low = style >= .5 && style < .8;
  // Stations are twelve metres apart. Leave room for the projecting tiles at each end.
  const half = Math.min(width / 2, 5.48), z = .28 + random() * .86;
  const bays = Math.round(half * 2 / (gallery ? 2.18 : 2.6)), pitch = 2 * half / bays;
  const floors = inn ? 3 : 2, storey = (low ? 2 : 2.85) + random() * .32;
  const height = 3 + (floors - 1) * storey, rise = 1.52 + random() * .64;
  const wood = random() < .5 ? '#593531' : '#412a29', tile = random() < .62 ? '#464254' : '#373b47';
  const plaster = gallery || style > .8 ? '#dac6a6' : '#a37b62';
  const oldPattern = b.pattern, oldWindow = b.window, oldShoji = b.shoji, oldMood = b.shojiMood;

  b.pattern = WALL_PATTERN.seams;
  b.tint(wood).box('wall', -half, half, -.6, 3, z, depth, 'bt');
  b.pattern = WALL_PATTERN.plain;
  b.tint(plaster).box('wall', -half, half, 3, height, z, depth, 'bt');
  b.gableEnds('wall', -half, half, z, depth, height, rise);
  b.tint(tile).gableRoof('roof', -half, half, z, depth, height, rise, .7);
  const ridge = (depth + z) / 2;
  b.tint('#302b38').box('roof', -half - .36, half + .36, height + rise - .06, height + rise + .21, ridge - .16, ridge + .16);
  if (inn || style > .8) crossGable(b, 0, height - .22, z - .8, half * .54, ridge - z + .8);

  // Exposed party walls catch the grazing sun between houses.
  for (const side of [-1, 1] as const) {
    const x = side * (half + .04);
    b.tint(wood).side('wall', x, z, depth, 2.87, 3.18, side);
    for (const at of [z, ridge, depth - .2]) b.side('wall', x, at, at + .19, 3.18, height, side);
    b.tint(wood).side('wall', x, z, depth, height - .12, height + .09, side);
    b.tint('#2d2322').side('wall', x, ridge - .73, ridge + .73, height + .18, height + .82, side);
    for (let i = 0; i < 4; i++) {
      const lip = height + .23 + .15 * i;
      b.tint('#785547').side('wall', x + .05 * side, ridge - .68, ridge + .68, lip, lip + .068, side);
    }
    const col = side * (half + .075);
    b.tint(wood).box('wall', col - .081, col + .081, 0, height, depth - .24, depth + .113, 'bt');
  }
  // The return road sees the service side across the pond. Leave a
  // blind bay for the stairs and vary the extent of the storm shutters.
  // Use the existing building proportions so the next house and its
  // front rooms draw exactly the same sequence of random numbers.
  const rear = depth + .055, blind = Math.floor(style * bays);
  for (let i = 0; i <= bays; i++) {
    const x = i * pitch - half;
    b.tint(wood).front('wall', x - .064, x + .064, .14, height, rear, 1);
  }
  b.tint('#47312c').box('wall', -half, half, 2.79, 3.15, depth, rear + .17, 'f');
  for (let floor = 0; floor < floors; floor++) {
    const deck = floor ? 3 + (floor - 1) * storey : 0;
    const top = deck + (floor ? storey : 3);
    b.tint(tile).box('roof', -half - .154, half + .154, top - .21, top - .075, depth, rear + (floor ? .16 : .42), 'ft');
    for (let i = 0; i < bays; i++) {
      if (floor ? i === blind : (i + blind) % 2) continue;
      const mid = (i + .5) * pitch - half, halfWindow = pitch * (gallery ? .366 : .294);
      const x0 = mid - halfWindow, x1 = mid + halfWindow;
      const sill = deck + (floor ? .6 : 1.32), head = top - .49;
      b.tint('#292327').front('wall', x0, x1, sill, head, rear, 1);
      b.tint(wood).box('wall', x0 - .106, x1 + .106, sill - .116, sill, depth, rear + .171, 'f');
      const shut = (i + floor + blind) % 3 === 0;
      if (!shut) {
        b.window = [(style + i * .377 + floor * .288) % 1, WINDOW_KIND.home];
        b.tint('#534a42').front('glass', x0 + .048, x1 - .048, sill + .026, head - .049, rear + .029, 1);
      }
      const bars = shut ? 6 : gallery ? 2 : 4;
      b.tint(shut ? '#77503b' : wood);
      for (let k = 0; k <= bars; k++) {
        const at = x0 + k * (x1 - x0) / bars;
        const span = shut ? .91 * halfWindow / bars : .042;
        b.front('wall', at - span, at + span, sill, head, rear + .076, 1);
      }
      b.tint(wood).front('wall', x0, x1, head - .112, head, rear + .113, 1);
    }
  }
  const entry = Math.floor(random() * bays), curtain = random() < .5 ? '#862f29' : '#283657';
  b.shoji = true;
  b.shojiMood = gallery ? 2 : random() < .45 ? 1 : 0;
  for (let floor = 0; floor < floors; floor++) {
    const base = floor ? 3 + (floor - 1) * storey : 0, top = floor ? base + storey : 3;
    const sill = base + (floor && !gallery ? .61 : .31), head = top - .55;
    const lip = z - (floor ? .7 : .98);
    if (floor + 1 < floors) {
      b.tint(tile).face('roof', [[-half - .24, top + .13, z], [half + .24, top + .13, z],
        [half + .24, top - .23, lip], [-half - .24, top - .23, lip]], [0, .92, -.39]);
    }
    b.tint('#342131').box('wall', -half - .26, half + .26, top - .41, top - .22, lip, z, 'kt');
    b.tint(wood).front('wall', -half, half, sill - .14, sill, z - .14);
    for (let bay = 0; bay < bays; bay++) {
      const x = -half + pitch * bay, left = x + .16, right = x + pitch - .16;
      const door = !floor && bay === entry;
      if (door || random() < (floor ? .36 : .66)) {
        const light = (door ? 1.1 : .36) + random() * .55;
        b.colour.setRGB(light, light * .48, light * .16);
        b.paperLight(PAPER_LIGHT.shoji, () => b.front('lamp', left, right, sill, head, z - .06));
      } else {
        b.window = [random(), floor ? WINDOW_KIND.home : WINDOW_KIND.shop];
        b.tint('#4d3f42').front('glass', left, right, sill, head, z - .06);
      }
      b.tint(wood).front('wall', x + pitch / 2 - .055, x + pitch / 2 + .055, sill, head, z - .12);
      if (door) {
        // Split noren and a cased lantern hung from the entrance eave.
        for (let i = 0; i < 3; i++) {
          const a = left + (right - left) * i / 3;
          b.tint(curtain).front('wall', a, a + (right - left) / 3 - .05, 1.56, 2.44, z - .35);
        }
        const lx = x + .16;
        b.tint('#2c2123').box('wall', lx - .24, lx + .24, 1.54, 2.61, z - .8, z - .45);
        b.colour.setRGB(1.76, .36, .065);
        b.paperLight(PAPER_LIGHT.andon, () => b.front('lamp', lx - .19, lx + .19, 1.64, 2.48, z - .83));
        b.beacon(lx, 2.05, z - .84, 1.4, .25, .04, .29);
      }
    }
    b.tint(wood);
    for (let i = 0; i <= bays; i++) {
      const x = -half + pitch * i;
      b.box('wall', x - .093, x + .093, base, top - .4, z - .23, z, 'bkt');
    }
    if (floor && gallery) {
      b.box('wall', -half, half, base + .16, base + .28, z - .79, z, 'k');
      b.box('wall', -half, half, base + .94, base + 1.08, z - .78, z - .59, 'bk');
      for (let i = 0; i <= bays * 4; i++) {
        const x = -half + i * pitch / 4;
        b.front('wall', x - .061, x + .061, base + .27, base + .95, z - .71);
      }
    }
  }
  b.pattern = oldPattern; b.window = oldWindow; b.shoji = oldShoji; b.shojiMood = oldMood;
}
