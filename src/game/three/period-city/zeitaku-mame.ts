import { type CityMeshBuilder, WINDOW_KIND } from './geometry';
import { siteBoard } from './signs';

/** Sanjō-dōri, 角振町. The 1977 street photograph shows the upper lattice,
 * a hooded board and an open shop with low counters. See nara-1986.md. */
export function zeitakuMame(b: CityMeshBuilder, random: () => number): void {
  const plaster = '#413938', timber = '#583328', tile = '#45434a', trim = '#d4bda0';
  const oldWindow = b.window, oldPrint = b.print;
  // 12.8 × 10.4 m approximates the registered 133 m² plan. Recess the
  // counters beneath the upper storey, with a view through the centre.
  b.tint('#9c8f7f').box('stone', -6.4, 6.4, -.4, .25, .42, 11.6);
  b.tint(timber).box('wall', -6.4, 6.4, .25, 2.95, 2.46, 11.6, 'bt');
  b.tint(plaster).box('wall', -6.4, 6.4, 2.95, 5.7, 1.2, 11.6, 't');
  b.gableEnds('wall', -6.4, 6.4, 1.2, 11.6, 5.7, 1.85);
  b.tint(tile).gableRoof('roof', -6.4, 6.4, 1.2, 11.6, 5.7, 1.85, .6);
  b.box('roof', -6.72, 6.72, 7.46, 7.73, 6.23, 6.57);
  b.tint('#312827').box('wall', -6.75, 6.75, 5.33, 5.51, .6, 1.21, 'k');
  for (const s of [-1, 1] as const) {
    const x = s * 6.28;
    b.tint(plaster).box('wall', x - .12, x + .12, .25, 2.96, .63, 2.48);
    // Short projecting end walls (sode-udatsu) with their own tiled caps.
    b.tint(trim).box('wall', x - .12, x + .12, 3.1, 5.38, .48, 1.22, 'k');
    b.tint(tile).box('roof', x - .2, x + .2, 5.28, 5.48, .36, 1.14, '');
    b.tint(timber).side('wall', s * 6.42, 1.21, 11.6, 2.85, 3.12, s);
  }

  // Three recessed barred openings in dark plaster, crossed by the
  // finer diagonal strips visible above the lower roof in the photograph.
  for (const x of [-4.04, 0, 4.04]) {
    b.tint('#201f23').front('wall', x - 1.49, x + 1.49, 3.54, 5.14, 1.17);
    for (let i = -6; i <= 6; i++) {
      const u = x + i * .22;
      b.tint('#584b45').front('wall', u - .045, u + .045, 3.54, 5.14, 1.13);
    }
  }
  for (let i = -5; i < 5; i++) {
    const x = i * 1.01;
    for (let row = 0; row < 2; row++) {
      const y = 3.28 + row * 1.04, d = (i + row) % 2 ? 1.01 : -1.01;
      const a = x + (d < 0 ? 1.01 : 0);
      b.tint('#8e7057').face('wall', [[a - .05, y, 1.08], [a + .05, y, 1.08],
        [a + d + .05, y + 1.04, 1.08], [a + d - .05, y + 1.04, 1.08]], [0, 0, -1]);
    }
  }
  b.tint(tile).face('roof', [[-6.53, 2.93, .04], [6.53, 2.93, .04],
    [6.53, 3.35, 1.24], [-6.53, 3.35, 1.24]], [0, .944, -.33]);
  for (const s of [-1, 1]) {
    const x = s * 6.53;
    b.face('roof', [[x, 2.93, .04], [x, 2.93, 1.24], [x, 3.35, 1.24]], [s, 0, 0]);
  }
  b.tint('#352427').box('wall', -6.53, 6.53, 2.7, 2.94, .04, 1.24, 'k');
  b.tint('#e7d7af').box('wall', -6.37, 6.37, 2.48, 2.72, .1, .17, 't');
  b.tint(timber).box('wall', -1.38, 1.38, 3.34, 4.47, .42, 1.23);
  b.tint('#ad7766').box('metal', -1.52, 1.52, 4.43, 4.58, .19, 1.22, '');
  b.print = siteBoard('zeitakuMame');
  b.tint('#fff2cc').front('sign', -1.31, 1.31, 3.49, 4.32, .39);
  b.print = oldPrint;

  for (const x of [-6.21, -3.66, -1.17, 1.17, 3.66, 6.21]) {
    b.tint('#412725').box('wall', x - .089, x + .089, .23, 2.97, 1.08, 1.27, 'bt');
  }
  for (const x of [-4.95, -2.42, 0, 2.42, 4.95]) {
    b.window = [random(), WINDOW_KIND.shop];
    b.tint('#885233').front('glass', x - 1.1, x + 1.1, .26, 2.64, 2.42);
    b.tint(timber).front('wall', x - 1.13, x + 1.13, 2.15, 2.23, 2.39);
    if (x === 0) continue;
    b.box('wall', x - 1.1, x + 1.1, .25, .83, .91, 1.84);
    b.tint('#c8925e').box('wall', x - 1.13, x + 1.13, .8, .92, .84, 1.91);
    // Stacks of gift boxes with pale paper bands, set back from the pavement.
    for (let i = -2; i <= 2; i++) {
      const u = x + i * .42, top = 1.44 - Math.abs(i) * .13;
      b.tint(['#a53a29', '#d3974d', '#d9b685', '#58653d', '#c26940'][i + 2]!)
        .box('wall', u - .18, u + .18, .92, top, 1.02, 1.56);
      b.tint('#f5e4bb').front('wall', u - .045, u + .045, .92, top, 1.003);
      b.flat('wall', u - .045, u + .045, 1.02, 1.56, top + .012);
      for (let y = 1.04; y < top - .03; y += .13) {
        b.tint('#613629').front('wall', u - .18, u + .18, y, y + .018, .99);
      }
    }
  }
  b.window = oldWindow;
}
