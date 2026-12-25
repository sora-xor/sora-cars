import type { CityMeshBuilder } from './geometry';

/** A hipped-and-gabled (irimoya) roof centred on the frame, its ridge along x. Heights are eaves, gable foot and ridge. */
export interface HipGable {
  readonly hx: number; readonly hz: number; readonly over: number;
  readonly eave: number; readonly foot: number; readonly ridge: number;
  /** Half length and half depth of the gabled part. */
  readonly gx: number; readonly gz: number;
  readonly roof: string; readonly edge: string; readonly under: string; readonly gable: string;
}

/** Four slopes falling outward from an inner rectangle to an outer one, with the underside and the edge of the eaves. */
export function skirt(b: CityMeshBuilder, ex: number, ez: number, ix: number, iz: number, low: number, high: number, roof: string, edge: string, under: string): void {
  const n = Math.hypot(high - low, ez - iz), m = Math.hypot(high - low, ex - ix);
  for (const s of [-1, 1] as const) {
    b.tint(roof);
    b.face('roof', [[-ex, low, s * ez], [ex, low, s * ez], [ix, high, s * iz], [-ix, high, s * iz]], [0, (ez - iz) / n, s * (high - low) / n]);
    b.face('roof', [[s * ex, low, -ez], [s * ex, low, ez], [s * ix, high, iz], [s * ix, high, -iz]], [s * (high - low) / m, (ex - ix) / m, 0]);
    b.tint(edge).front('roof', -ex, ex, low - .16, low, s * ez, s); b.side('roof', s * ex, -ez, ez, low - .16, low, s);
    b.tint(under).face('wall', [[-ex, low - .16, s * ez], [ex, low - .16, s * ez], [ix, low - .06, s * iz], [-ix, low - .06, s * iz]], [0, -1, 0]);
    b.face('wall', [[s * ex, low - .16, -ez], [s * ex, low - .16, ez], [s * ix, low - .06, iz], [s * ix, low - .06, -iz]], [0, -1, 0]);
  }
}

export function hipGable(b: CityMeshBuilder, r: HipGable): void {
  skirt(b, r.hx + r.over, r.hz + r.over, r.gx, r.gz, r.eave, r.foot, r.roof, r.edge, r.under);
  b.tint(r.roof).gableRoof('roof', -r.gx - .3, r.gx + .3, -r.gz, r.gz, r.foot - .02, r.ridge - r.foot, .25);
  b.tint(r.gable).gableEnds('wall', -r.gx, r.gx, -r.gz, r.gz, r.foot - .02, r.ridge - r.foot - .1);
  b.tint(r.edge).box('roof', -r.gx - .4, r.gx + .4, r.ridge - .05, r.ridge + .28, -.2, .2, 'b');
  for (const s of [-1, 1]) b.box('roof', s * (r.gx + .35) - .14, s * (r.gx + .35) + .14, r.ridge, r.ridge + .6, -.16, .16, 'b');
}
