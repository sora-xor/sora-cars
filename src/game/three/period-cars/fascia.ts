import { ShapeUtils, Vector2 } from 'three';
import type { BodySpec } from './bodies';
import { Buckets, cap, grid, lerp, roundedRect, type V3 } from './shapes';

/** Finish the shell on the same perimeter as the wings and bonnet. Keep
 * the sheet metal out of the apertures so the radiator really sits back. */
function panel(b: Buckets, paint: string, rim: V3[], opening: V3[]) {
  const xy = ([x, y]: V3) => new Vector2(x, y);
  const vertices = rim.concat(opening);
  for (const [a, c, d] of ShapeUtils.triangulateShape(rim.map(xy), [opening.map(xy)])) {
    b.flat(paint, vertices[a], vertices[c], vertices[d]);
  }
}

/** A shallow swage in the apron below the fixed headlights. The lip
 * turns down over a thin rubber joint and fades out into the wings. */
function apron(b: Buckets, rim: V3[], height: number, paint: string, trim: string) {
  const section = [[-.012, 0], [-.005, .005], [-.002, .003], [.001, .003], [.003, .009], [.008, .008], [.016, 0]];
  const rows = section.map(([dy, dz]) => {
    const y = height + dy;
    const i = rim.findIndex(p => p[1] >= y);
    const [x0, y0, z] = rim[i - 1], [x1, y1] = rim[i];
    const w = lerp(x0, x1, (y - y0) / (y1 - y0));
    return [-1, -.91, 0, .91, 1].map((t): V3 => [t * w, y, z + dz * (1 - t ** 24)]);
  });
  grid(b, rows, i => i === 2 ? trim : paint);
  const low = rows[0], high = rows.at(-1)!;
  return {
    upper: [...high, ...rim.filter(p => p[1] > high[0][1])],
    lower: [...rim.filter(p => p[1] < low[0][1] && p[0] > 0), ...low.reverse(),
      ...rim.filter(p => p[1] < low[0][1] && p[0] < 0)],
  };
}

export function frontPanel(b: Buckets, rim: V3[], spec: BodySpec, paint: string, trim: string, under: string, chrome: string) {
  const { nose, grille, bumpers, head } = spec;
  const bright = grille.kind === 'chrome', popup = head.kind === 'popup';

  function intake(half: number, y0: number, y1: number, taper: number, secondary = false) {
    const tall = !secondary && grille.kind !== 'slot', plated = !secondary && bright;
    const mid = (y0 + y1) / 2, h = y1 - y0;
    // The low coupes use a painted return, the wagon a moulded insert
    // and the saloon a bright rolled surround bedded on a rubber seal.
    const width = tall ? .018 : .009;
    const rise = secondary ? .004 : tall ? .016 : .007;
    const edge = plated ? chrome : tall ? trim : paint;
    const section = [
      [0, 0], [.13, rise * .64], [.33, rise * .95], [.64, rise],
      [.87, rise * .78], [1, -.003], [1.12, -.035],
    ];
    const rings = section.map(([frac, dz]) => {
      const inset = frac * width;
      const loop = roundedRect(2 * (half - inset), h - 2 * inset, width * 1.42 - inset, 2);
      // Split a straight edge so the normal at the join is continuous.
      const seam: V3 = [0, y0 + inset, nose + dz];
      return [seam, ...loop.map(([u, v]): V3 => [u * (1 + taper * v / half), mid + v, nose + dz]), seam];
    });
    grid(b, rings, i => i === 5 ? trim : plated && !i ? trim : edge);
    cap(b, under, rings.at(-1)!.slice(1), [0, 0, 1]);

    // The deeper set of ribs crosses behind the blades. Sink the ends
    // into the throat so oblique views never see an open end floating.
    const posts = plated ? 17 : secondary ? 9 : tall ? 7 : 11;
    const rails = plated ? 4 : tall ? 4 : secondary ? 2 : 1;
    for (let i = 1; i <= posts; i++) {
      const x = (i / (posts + 1) * 2 - 1) * (half - width);
      const tip = plated ? .015 - .005 * (x / half) ** 2 : -.012;
      const rib = plated ? [[-.006, -.026], [-.005, tip - .002], [0, tip], [.005, tip - .002], [.006, -.026]]
        : [[-.005, -.035], [-.003, tip], [.003, tip], [.005, -.035]];
      grid(b, [y0 + width * .95, y1 - width * .95].map(y =>
        rib.map(([dx, dz]): V3 => [x + dx, y, nose + dz])), () => plated ? chrome : trim);
    }
    for (let i = 1; i <= rails; i++) {
      const y = lerp(y0 + width, y1 - width, i / (rails + 1));
      const tip = plated ? -.016 : rise - .001;
      const blade = [[-.004, -.035], [-.004, tip - .003], [0, tip], [.004, tip - .002], [.008, -.035]];
      grid(b, blade.map(([dy, dz]) => {
        const span = (half - width * .95) * (1 + taper * (y + dy - mid) / half);
        return [-span, span].map((x): V3 => [x, y + dy, nose + dz]);
      }), () => trim);
    }
    return rings[0].slice(1);
  }

  const bumper = bumpers.front[1];
  if (popup) {
    // The stock low slots hide partly or entirely behind the bumper.
    // Keep their upper lip below the enamel mount on the painted nose.
    panel(b, paint, rim, intake(grille.half, bumper + .002, bumper + .044, .66));
  } else {
    const [low, high] = grille.y;
    const split = low - .027;
    const { upper, lower } = apron(b, rim, split, paint, trim);
    panel(b, paint, upper, intake(grille.half, low, high, bright ? .09 : .2));
    panel(b, paint, lower, intake(grille.half + .17, bumper + .019, split - .03, -.48, true));
  }
}
