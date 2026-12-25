import * as THREE from 'three';

/** Carry a small coloured cross section down the hatch or around the tailpipe. */
function roll(profile: [u: number, v: number, tint: number][], count: number, closed: boolean,
  point: (u: number, v: number, t: number) => [number, number, number]) {
  const segments = closed ? count : count - 1;
  const points: number[] = [], colours: number[] = [], indices: number[] = [];
  for (const [u, v, tint] of profile) {
    const first = points.length / 3, colour = new THREE.Color(tint);
    for (let i = 0; i < count; i++) {
      points.push(...point(u, v, i / segments));
      colours.push(colour.r, colour.g, colour.b);
      if (!first || i === segments) continue;
      const a = first + i, b = first + (i + 1) % count;
      indices.push(a - count, a, b - count, b - count, a, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export const TAILPIPE = [.465, .241, -2.08] as const;

function coupeTrim() {
  // Follow the slight bow of the stock hatch. Tuck both ends into the pressing.
  const lip = roll([
    [.914, -1.908, 0x171322], [.919, -1.910, 0x302634], [.919, -1.917, 0x725e5e],
    [.918, -1.922, 0x221a2a], [.909, -1.926, 0x0c0b14], [.908, -1.918, 0x151323],
  ], 17, false, (y, z, t) => {
    const x = 1 - 2 * t;
    return [.624 * x, y - (Math.abs(x) === 1 ? .014 : 0), z + .016 * x ** 4];
  });
  // Turned stainless sleeve over the original 84 mm outlet under the bumper.
  const outlet = roll([
    [.043, .088, 0x242136], [.052, .056, 0x756572], [.052, .007, 0xb3a4ac],
    [.048, 0, 0xfff0d5], [.037, 0, 0xffdec5], [.035, .005, 0x252435], [.035, .09, 0x070713],
  ], 20, true, (r, z, t) => [r * Math.cos(2 * Math.PI * t), r * Math.sin(2 * Math.PI * t), z]).translate(...TAILPIPE);
  return { lip, outlet };
}

let shared: ReturnType<typeof coupeTrim> | undefined;
export function coupeBrightwork() { return shared ??= coupeTrim(); }
