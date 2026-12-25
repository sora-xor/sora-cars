import * as THREE from 'three';

type Point = [number, number, number];

// The utility cycle uses the rider's existing batch and shop lighting. Local
// X is across the axle and +Z is forwards. The pedals are 4 m of travel per
// turn, like the street clock. Two turns of a 0.64 m wheel cover that distance.
export function cityCycle(vertices: number[], indices: number[], colors: number[], surface: number[], basket: boolean) {
  const tyre = 0x201f1e, metal = 0xbcbab2, steel = 0x696966, enamel = basket ? 0x863327 : 0x264551;
  const color = new THREE.Color();
  // Joints 8 frame, 9 rotating spokes, ±10 crank arms and ±11 flat pedals.
  function rod(hex: number, from: Point, to: Point, radius: number, joint = 8, sides = 5) {
    const axis = new THREE.Vector3().fromArray(to).sub(new THREE.Vector3(...from)).normalize();
    const a = new THREE.Vector3(0, 1, 0);
    if (Math.abs(axis.y) > .95) a.set(1, 0, 0);
    a.cross(axis).normalize().multiplyScalar(radius);
    const b = new THREE.Vector3().crossVectors(axis, a);
    const start = vertices.length / 3;
    color.setHex(hex);
    for (const point of [from, to]) for (let i = 0; i < sides; i++) {
      const theta = i * 2 * Math.PI / sides, c = Math.cos(theta), s = Math.sin(theta);
      vertices.push(point[0] + a.x * c + b.x * s, point[1] + a.y * c + b.y * s, point[2] + a.z * c + b.z * s);
      colors.push(color.r, color.g, color.b);
      surface.push(joint, hex === metal ? .36 : .72, 0, -1);
    }
    for (let i = 0; i < sides; i++) {
      const j = start + i, k = start + (i + 1) % sides;
      indices.push(j, k, j + sides, k, k + sides, j + sides);
    }
    for (let i = 1; i < sides - 1; i++) indices.push(start, start + i + 1, start + i,
      start + sides, start + sides + i, start + sides + i + 1);
  }

  for (const end of [-1, 1]) {
    const z = .535 * end;
    const at = (i: number, r: number): Point => [0, .32 + r * Math.cos(i * Math.PI / 12), z + r * Math.sin(i * Math.PI / 12)];
    for (let i = -12; i < 12; i++) {
      // An octagonal section puts the tread on the radial axis even at
      // bottom dead centre, without lifting the wheel onto a chord.
      rod(tyre, at(i, .301), at(i + 1, .301), .019, 8, 8);
      rod(metal, at(i, .28), at(i + 1, .28), .009);
      if (i % 2 === 0) rod(steel, [.025 * (i % 4 ? 1 : -1), .32, z], at(i, .28), .0027, 9, 3);
      if (i >= -5 && i < 5) rod(steel, at(i, .34), at(i + 1, .34), .013);
    }
    rod(metal, [-.063, .32, z], [.063, .32, z], .028);
  }
  const crank: Point = [0, .305, 0], seat: Point = [0, .81, -.121];
  rod(enamel, crank, seat, .024);
  rod(enamel, crank, [0, .638, .435], .023);
  rod(enamel, [0, basket ? .47 : .733, -.063], [0, .769, .417], .02);
  rod(metal, [0, .591, .459], [0, 1.06, .398], .021);
  rod(metal, [-.26, 1.07, .39], [.26, 1.07, .39], .014);
  rod(tyre, [0, .798, -.205], [0, .795, -.046], .062);
  rod(steel, [0, .718, -.704], [0, .718, -.234], .016);
  rod(0xa41918, [-.036, .687, -.716], [.036, .687, -.716], .028);
  rod(0xeed191, [0, .696, .639], [0, .696, .72], .046);
  for (const sign of [-1, 1]) {
    const x = sign * .047;
    rod(enamel, [x, .32, .535], [0, .662, .434], .014);
    rod(enamel, [x, .32, -.535], crank, .014);
    rod(enamel, [x, .32, -.535], [0, .703, -.096], .012);
    rod(steel, [x, .32, -.535], [x, .712, -.64], .008);
    rod(tyre, [.183 * sign, 1.07, .39], [.278 * sign, 1.07, .39], .024);
    rod(steel, [x, .305, 0], [x, .305 + sign * .153, 0], .014, sign * 10);
    rod(tyre, [x, .305 + sign * .153, 0], [sign * .149, .305 + sign * .153, 0], .019, sign * 11);
  }
  // Chain guard, carrier stays, wire basket and rolled upper lip.
  rod(enamel, [.049, .355, -.515], [.049, .37, .06], .039);
  if (basket) {
    for (const h of [.748, .83, .915, .989]) {
      for (const side of [-1, 1]) {
        const z = .605 + .14 * side, radius = h > .95 ? .009 : .005;
        rod(steel, [-.192, h, z], [.192, h, z], radius);
        rod(steel, [side * .192, h, .465], [side * .192, h, .745], radius);
      }
    }
    for (let i = -3; i <= 3; i++) rod(steel, [i * .064, .748, .745], [i * .064, .989, .745], .004, 8, 4);
    for (const side of [-1, 1]) {
      rod(steel, [.041 * side, .339, .535], [.114 * side, .748, .65], .007);
      rod(steel, [.192 * side, .748, .465], [.192 * side, .989, .465], .006);
    }
  }
}

// Solve the two equivalent leg segments in the sagittal plane. The shoes
// move with their pedals, the hips stay over the saddle and the knees lead.
export const CYCLE_POSE = /* glsl */ `
    if (joint >= 6.) {
      vec2 pedal = side * .153 * gait.yx;
      posed = position;
      if (joint == 6.) {
        vec2 ankle = vec2(.403, -.07) + pedal;
        vec2 hip = vec2(.89, -.12), span = ankle - hip;
        vec2 forward = normalize(vec2(span.y, -span.x));
        vec2 knee = (ankle + hip) * .5 + forward * sqrt(max(.0, .1584 - .25 * dot(span, span)));
        float h = position.y;
        vec2 axis = h < .462 ? knee - ankle : hip - knee;
        tilt = -atan(axis.y, axis.x) * smoothstep(.109, .28, h);
        vec2 centre = h < .462 ? mix(ankle, knee, (h - .08) / .382) : mix(knee, hip, (h - .462) / .434);
        posed.yz = h < .109 ? ankle + vec2(h - .08, position.z)
          : centre + position.z * vec2(sin(tilt), cos(tilt));
      } else if (joint == 7.) {
        posed.z += -.12 + .19 * smoothstep(.88, 1.44, position.y);
        posed.x += gait.z * smoothstep(1., 1.55, position.y);
      } else if (joint == 9. || joint == 10.) {
        vec2 pivot = joint == 9. ? vec2(.32, .535 * sign(position.z)) : vec2(.305, 0.);
        tilt = -atan(gait.x, gait.y) * (joint == 9. ? 2. : 1.);
        posed.yz = pivot + mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * (position.yz - pivot);
      } else if (joint == 11.) {
        posed.yz += pedal - vec2(side * .153, 0.);
      }
    }
`;
