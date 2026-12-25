import * as THREE from 'three';

/**
 * The close portrait wears an outer layer over the same 20-section cut
 * as the distant head. A section is an angle around the head, zero over
 * the nose. Rows run up from the brow to the crown. Interpolate the
 * actual wardrobe so even the older, swept-back and cycling cuts fit.
 */
export function combHair(body: THREE.BufferGeometry, start: number) {
  const p = body.getAttribute('position'), cloth = body.getAttribute('garment');
  const patch = cloth.getW(start), joint = cloth.getX(start), group = cloth.getZ(start);
  const cheering = group === 2, grey = patch === 15, swept = grey || patch === 12;
  const paint = new THREE.Color(grey ? 0x747170 : 0x211c1b);
  const position: number[] = [], colour: number[] = [], indices: number[] = [];
  const garment: number[] = [], pattern: number[] = [];
  const point = new THREE.Vector3(), radial = new THREE.Vector3(), tangent = new THREE.Vector3();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), across = new THREE.Vector3();
  function row(v: THREE.Vector3, n: number, s: number) {
    const i = Math.floor(s), base = start + 20 * n;
    v.fromBufferAttribute(p, base + (20 + i) % 20);
    return v.lerp(a.fromBufferAttribute(p, base + (21 + i) % 20), s - i);
  }
  function scalp(s: number, y: number) {
    const n = Math.min(6, Math.floor(y));
    row(point, n, s).lerp(row(b, n + 1, s), y - n);
    // Lock the lift to the cranium, not to the normal of one polygon.
    radial.set(point.x, Math.max(0, point.y - 1.608), (point.z - .011) * .76).normalize();
  }

  // Lay a curved ridge across each broad lock. The finer offshoots are
  // just two vertices wide. All tips turn inwards, tapering to less than
  // a millimetre. Negative pattern.z distinguishes these strand coordinates
  // from the photographic roots on the body.
  const previous = new THREE.Vector3(), vertex = new THREE.Vector3();
  let serial = 0;
  function ribbon(width: number, segments: number, bob: boolean, guide: (t: number) => void) {
    const seed = (++serial * .618034) % 1;
    const phase = 6.283 * seed;
    const count = width > .006 ? 3 : 2;
    const begin = position.length / 3;
    guide(0);
    previous.copy(point);
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      guide(Math.min(1, t + .04));
      tangent.copy(point).sub(previous).normalize();
      guide(t);
      previous.copy(point);
      across.crossVectors(radial, tangent).normalize();
      const bow = Math.sin(Math.PI * t);
      const radius = width * (.47 + .53 * bow) * (1 - .94 * t ** 4);
      for (let j = 0; j < count; j++) {
        const u = j / (count - 1), x = u * 2 - 1;
        vertex.copy(point).addScaledVector(across, x * radius)
          .addScaledVector(radial, (1 - x*x) * .25 * radius);
        const shade = (.78 + .37 * seed) * (.5 + .55 * bow) * (1. - x * (.17 * x + .14 * Math.cos(phase)));
        position.push(vertex.x, vertex.y, vertex.z);
        colour.push(paint.r * shade, paint.g * shade, paint.b * shade);
        garment.push(joint, .59, group, patch);
        // The second bank carries the fine tips on the fallback cut.
        pattern.push(u, t, (bob ? -3 : -1) - seed - (count === 2 ? 4 : 0));
        if (i && j) {
          const k = begin + i * count + j;
          indices.push(k-count-1, k-1, k-count, k-count, k-1, k);
        }
      }
    }
  }

  // Part the front hair off centre. A section leaves the part on the
  // opposite side of its eventual tip and fans back over its neighbours.
  // The fine upper layer crosses the outline in a few places only.
  function wave(end: number, fine: boolean, phase: number) {
    const side = end < -.27 ? -1 : 1;
    const front = 1 - THREE.MathUtils.smoothstep(Math.abs(end), 2, 5);
    const part = swept ? .85 : -.52;
    const curl = side * (.28 + .77 * front) * (1 + .32 * Math.cos(phase));
    const root = end + (part - end) * (.49 * front) - .44 * side;
    // The flyaways start below the crown. At the temples the fitted
    // short cut sits several millimetres inside the distant volume.
    // Keep the roots inside both silhouettes as the head turns.
    const height = fine ? 4.32 + 1.24 * Math.cos(phase) : 6.91;
    const loft = (fine ? .0056 : .009) * (.79 + .28 * Math.sin(phase));
    const length = (.009 + .005 * Math.sin(phase)) * (fine ? 1.27 - .51 * front : 1);
    const width = (fine ? .00078 : .0138) * (.96 + .27 * Math.sin(phase * 1.4));
    const turn = fine ? .32 * Math.sin(phase * 1.63) - side * .17 : 0;
    ribbon(width, cheering ? 10 : 7, false, t => {
      const bow = Math.sin(Math.PI * t);
      const s = root + (end - root) * t - curl * bow * (1.08 - t)
        + .106 * bow * Math.sin(phase + 7 * t) + turn * t ** 4;
      scalp(s, height + (1.09 - height) * t);
      const inset = fine ? (.009 + .007 * (1 - front)) * (1 - t) ** 1.5 : .004 * (1 - t) ** 4;
      const offset = loft * bow - inset + .002 * t;
      point.addScaledVector(radial, offset);
      point.y -= length * t ** 3;
      if (point.z > .084) point.y = Math.max(point.y, fine ? 1.609 + .004 * Math.cos(phase) : 1.598);
    });
  }
  const main = cheering ? 29 : 18;
  for (let i = 0; i < main; i++) {
    const end = (i + .37) * 20 / main - 10;
    wave(end, false, i * 2.4);
  }
  const wisps = cheering ? 34 : 12;
  for (let i = 0; i < wisps; i++) wave((i + .21) * 10.6 / wisps - 5.3, true, 1.6 + i * 3.883);

  if (cheering) for (const side of [-1,1]) {
    // A feathered bob falls outside the ear and curls away over the
    // shoulder. Use the actual long cut here instead of stretching the
    // sides of the short cut. The pose shader hides it on short styles.
    for (let i = 0; i < 14; i++) {
      const fine = i % 2 === 1, t = i / 13;
      const phase = 1.8 * i + .6 * side;
      const wave = Math.sin(phase), back = .069 - .121 * t;
      const path = new THREE.CubicBezierCurve3(
        new THREE.Vector3(.074 * side, 1.655, back * .71),
        new THREE.Vector3((.103 + .012 * wave) * side, 1.562, back + .007),
        new THREE.Vector3((.089 - .011 * wave) * side, 1.445, back - .028),
        new THREE.Vector3((.122 + .018 * wave) * side, 1.373 + .032 * wave, back - .047));
      ribbon(fine ? .0011 : .015, 10, true, u => {
        path.getPoint(u, point);
        point.x += side * .004 * Math.sin(phase + u * 12);
        radial.set(side, .15, 1.26 - 1.72 * t).normalize();
      });
    }
  }
  const hair = new THREE.BufferGeometry();
  hair.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  hair.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  hair.setAttribute('pattern', new THREE.Float32BufferAttribute(pattern, 3));
  hair.setAttribute('garment', new THREE.Float32BufferAttribute(garment, 4));
  hair.setIndex(indices);
  hair.computeVertexNormals();
  return hair;
}
