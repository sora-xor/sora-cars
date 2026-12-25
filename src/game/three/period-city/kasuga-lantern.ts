import type { CityMeshBuilder, Vec3 } from './geometry';

/** A Kasuga lantern in the local frame. Its carved stone courses share
 * their rims, including the lid's six upturned corners. */
export function kasugaLantern(b: CityMeshBuilder, scale: number, x0 = 0, z0 = 0): void {
  const granite = '#716466', shade = '#433a48', moss = '#676353';
  const point = (r: number, h: number, a: number): Vec3 =>
    [x0 + scale * r * Math.cos(a), scale * h, z0 + scale * r * Math.sin(a)];
  const course = (sides: number, r0: number, y0: number, r1: number, y1: number, tint: string, curl = 0) => {
    const slope = Math.atan2(r0 - r1, y1 - y0);
    const rim = (i: number, r: number, h: number) =>
      point(r, h + (i % 2 ? 0 : curl * r), 2 * Math.PI * i / sides);
    b.tint(tint);
    for (let i = 0; i < sides; i++) {
      const a = (i + .5) * 2 * Math.PI / sides;
      b.face('wall', [rim(i, r0, y0), rim(i + 1, r0, y0), rim(i + 1, r1, y1), rim(i, r1, y1)],
        [Math.cos(a) * Math.cos(slope), Math.sin(slope), Math.sin(a) * Math.cos(slope)]);
    }
  };
  // Broad footing, tapered shaft, collar and two bevels around the lotus.
  course(6, .5, -.07, .46, .16, shade);
  course(6, .46, .16, .22, .23, moss);
  course(12, .22, .23, .15, .32, granite);
  course(12, .15, .32, .135, 1.08, '#837572');
  course(12, .185, .58, .185, .67, shade);
  course(12, .185, .67, .144, .71, granite);
  course(12, .135, 1.08, .21, 1.14, granite);
  course(6, .21, 1.14, .45, 1.22, shade);
  course(6, .45, 1.22, .45, 1.3, granite);
  course(6, .45, 1.3, .25, 1.35, moss);

  // Two tones of firelight behind deep stone mullions.
  const previous = b.animation;
  b.animation = [0, 3];
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * i / 3, c = a + Math.PI / 3, m = (a + c) / 2;
    const paper = (low: number, high: number) => b.face('lamp', [point(.25, low, a), point(.25, low, c),
      point(.25, high, c), point(.25, high, a)], [Math.cos(m), 0, Math.sin(m)]);
    b.colour.setRGB(4.65, 1.27, .19); paper(1.35, 1.48);
    b.colour.setRGB(9.6, 4.69, 1.32); paper(1.48, 1.84);
    const [x, , z] = point(.279, 0, a), t = .05 * scale;
    b.tint(shade).box('wall', x - t, x + t, 1.32 * scale, 1.86 * scale, z - t, z + t, 'bt');
  }
  b.animation = previous;
  b.beacon(x0, 1.62 * scale, z0, 2.6, 1.04, .18, .25 * scale);
  course(6, .32, 1.33, .32, 1.37, granite);
  course(6, .32, 1.8, .32, 1.85, shade);
  course(12, .29, 1.81, .635, 1.79, '#3b303b', .12);
  course(12, .635, 1.79, .64, 1.88, shade, .12);
  course(12, .64, 1.88, .31, 1.96, moss, .12);
  course(12, .31, 1.96, .12, 2.09, granite, .12);
  course(12, .12, 2.09, .14, 2.14, shade, .12);
  course(12, .14, 2.14, .073, 2.17, granite, .12);
  course(12, .073, 2.17, .1, 2.24, shade, .12);
  course(12, .1, 2.24, .004, 2.4, granite, .12);
}
