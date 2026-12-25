import * as THREE from 'three';
import { SORA_BADGE_GLSL } from '../real/car-badge';
import { CABIN_ALPHA, lightCabin } from '../real/car-cabin';
import { enamelLight, lensLighting } from '../real/car-enamel';
import type { BodyTemplate } from './shell';

// Paired cloth and leather colours, headrest width and backrest rake. Keep
// the small coupes' shoulders close to the seat; the wagon sits more upright.
const trims = {
  kakeru:   { cloth: 0x773e3b, leather: 0x342b2c, width: .255, rake: .23 },
  hokuto:   { cloth: 0x415775, leather: 0x272b34, width: .277, rake: .25 },
  mikazuki: { cloth: 0x5c475b, leather: 0x2d2931, width: .264, rake: .24 },
  raimei:   { cloth: 0x61534c, leather: 0x302b29, width: .285, rake: .20 },
  hibari:   { cloth: 0x465c5c, leather: 0x262c30, width: .269, rake: .18 },
};
const seats = new WeakMap<BodyTemplate, THREE.BufferGeometry>();
const LEATHER = 0, BACK = 1, INSERT = 2, HEADREST = 3, STEEL = 4;
type Ring = readonly [height: number, halfWidth: number, halfDepth: number, z: number, lateral?: number];

/** A single indexed seat mesh in body space. Loft horizontal sections so
 * the bolsters can wrap around the occupant, then narrow at the shoulders.
 * The original seated driver's hips, head and arm reach stay clear. */
function makeSeats({ frame, id }: BodyTemplate) {
  const { cloth, leather, width, rake } = trims[id];
  const [driverX, base, seatZ] = frame.seat;
  const floor = frame.sill + .12 - base;
  const position: number[] = [], colour: number[] = [], uv: number[] = [], surface: number[] = [], indices: number[] = [];

  function pad(x: number, dye: number, kind: number, rings: readonly Ring[], segments = 16, exponent = .48) {
    const pigment = new THREE.Color(dye);
    const rounded = (t: number) => Math.sign(t) * Math.pow(Math.abs(t), exponent);
    const start = position.length / 3;
    function vertex([y, w, d, z, shift = 0]: Ring, u: number, v: number) {
      position.push(x + shift + w * u, base + y, seatZ + z + d * v);
      // Contact shade where the cushions meet and on the return under the
      // headrest. These seams remain visible in the unlit side of the cabin.
      const light = kind === STEEL ? 1 : kind === HEADREST
        ? .55 + .45 * THREE.MathUtils.smoothstep(y, .566, .635)
        : .48 + .52 * THREE.MathUtils.smoothstep(y, .015, .44);
      colour.push(pigment.r * light, pigment.g * light, pigment.b * light);
      uv.push(w * u, kind === HEADREST ? y - .661 : y);
      surface.push(v, kind);
    }
    for (const ring of rings) {
      for (let i = 0; i < segments; i++) {
        const angle = 2 * Math.PI * i / segments;
        vertex(ring, rounded(Math.cos(angle)), rounded(Math.sin(angle)));
      }
    }
    const bottom = position.length / 3;
    vertex(rings[0]!, 0, 0);
    vertex(rings[rings.length - 1]!, 0, 0);
    for (let i = 0; i < segments; i++) {
      let a = start + i, b = start + (i + 1) % segments;
      indices.push(bottom, a, b);
      for (let j = 1; j < rings.length; j++) {
        indices.push(a, a + segments, b, b, a + segments, b + segments);
        a += segments; b += segments;
      }
      indices.push(bottom + 1, b, a);
    }
  }

  for (const x of [driverX, -driverX]) {
    const spine = (y: number) => -.064 - rake * y;
    // Spend the finer sections at eye level, above the door cards.
    pad(x, leather, LEATHER, [[floor,.196,.201,.172],[.025,.23,.24,.172],[.06,.226,.232,.175],[.077,.185,.211,.175]], 12);
    pad(x, leather, BACK, [
      [.027,.186,.053,spine(.027)], [.179,.216,.071,spine(.179)], [.31,.231,.064,spine(.31)],
      [.401,.234,.061,spine(.401)], [.479,.207,.055,spine(.479)], [.521,.181,.047,spine(.521)],
      [.538,.154,.036,spine(.538)], [.542,.125,.022,spine(.542)],
    ], 24);
    // Ribbed velour insert and the two forward-curling side bolsters.
    pad(x, cloth, INSERT, [
      [.074,.13,.018,spine(.074)+.059],[.147,.159,.029,spine(.147)+.064],
      [.322,.161,.023,spine(.322)+.058],[.428,.159,.025,spine(.428)+.054],
      [.492,.138,.022,spine(.492)+.05],[.508,.101,.008,spine(.508)+.046],
    ]);
    const restraint = spine(.53) - (x === driverX ? .044 : .018);
    for (const side of [-1, 1]) {
      pad(x, leather, LEATHER, [
        [.063,.035,.145,.119,side*.184],[.105,.048,.122,.071,side*.181],
        [.237,.049,.088,spine(.237)+.069,side*.182],[.38,.053,.078,spine(.38)+.068,side*.19],
        [.42,.054,.074,spine(.42)+.064,side*.188],[.472,.045,.057,spine(.472)+.055,side*.172],
        [.505,.023,.028,spine(.505)+.05,side*.152],
      ]);
      const pin = x + side * .068;
      pad(pin, 0x19191e, LEATHER, [[.531,.019,.018,spine(.53)],[.551,.017,.016,spine(.53)]], 10, 1);
      pad(pin, 0xbcc0c8, STEEL, [[.548,.007,.007,spine(.53)],[.598,.007,.007,restraint]], 10, 1);
    }
    const r = width * .5;
    pad(x, leather, HEADREST, [
      [.572,r-.046,.031,restraint], [.578,r-.022,.05,restraint],
      [.585,r-.012,.057,restraint], [.594,r-.006,.061,restraint], [.622,r,.066,restraint],
      [.684,r-.001,.064,restraint-.004], [.719,r-.011,.059,restraint-.008],
      [.732,r-.019,.052,restraint-.009], [.741,r-.032,.043,restraint-.01], [.748,r-.057,.027,restraint-.01],
    ], 24, .51);
  }
  if (frame.roofRear - frame.cabinTail > .5 || !frame.hatch) {
    const half = frame.half((frame.cabinTail + frame.cowl) / 2) - .14;
    const rear = Math.max(frame.cabinTail + .06 - seatZ, -.95);
    const depth = (-.62 - rear) / 2, centre = rear + depth;
    if (depth > .03) pad(0, leather, LEATHER, [[floor,half-.02,depth,centre],[.157,half,depth,centre],[.2,half-.04,depth-.026,centre]], 8);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('_seat', new THREE.Float32BufferAttribute(surface, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  return geometry;
}

// The studio and the race use the same diffuse embroidery. The UVs are
// metres on each pad. Filter the individual stitches as they get smaller
// than a pixel, keeping the red disc and cream mark visible through glass.
const upholstery = /* glsl */ `
  vec2 pad = vSeat.xy;
  float face = abs(vSeat.z);
  vec2 footprint = max(fwidth(pad),vec2(.00001));
  float pixel = max(footprint.x,footprint.y);
  // Grain follows the pad instead of swimming with the camera. The
  // contrasting insert has a fine twill under its broader pressed ribs.
  if (vSeat.w < 3.5 && pixel < .0016) {
    vec2 cell = floor(pad * vec2(1350.,1620.));
    vec3 hash = fract(cell.xyx * vec3(.1031,.1030,.0973));
    hash += dot(hash,hash.yzx+33.33);
    float grain = fract((hash.x+hash.y)*hash.z) - .5;
    float weave = abs(vSeat.w - 2.) < .5 ? .14*cos(dot(pad,vec2(3050.,-2390.))) : .0;
    diffuseColor.rgb *= 1. + (.39*grain + weave) * (1. - smoothstep(.0004,.0016,pixel));
  }
  if (abs(vSeat.w - ${HEADREST}.) < .5) {
    vec2 badgeXY = vec2(sign(vSeat.z)*pad.x,pad.y) / .049;
    float radius = length(pad);
    float edge = 1. - smoothstep(.0008,.0013+pixel,abs(radius-.049));
    float stitch = .7 + .3 * cos(72. * atan(pad.y,pad.x+.000001)) * (1. - smoothstep(.001,.003,pixel));
    vec3 thread = soraEmbroidery(soraBadge(diffuseColor.rgb,badgeXY,.8),badgeXY,.049,pixel);
    thread += vec3(.39,.31,.23) * edge * stitch * min(1.,.002/pixel);
    diffuseColor.rgb = mix(diffuseColor.rgb,thread,smoothstep(.58,.85,face) * (1. - smoothstep(.025,.06,pixel)));
  } else if (abs(vSeat.w - ${INSERT}.) < .5) {
    float rib = abs(fract(pad.y/.048)-.5)*.048;
    diffuseColor.rgb *= 1. - .45 * (1. - smoothstep(.0006,.003+pixel,rib)) * min(1.,.003/pixel);
  }
  if (abs(vSeat.w - ${BACK}.) < .5 || abs(vSeat.w - ${HEADREST}.) < .5) {
    float path = vSeat.w > 2.5 ? .096 - 3.*pad.y*pad.y : .146 - .55*max(.0,pad.y-.38);
    float seam = abs(abs(pad.x) - path);
    diffuseColor.rgb *= 1. - .42 * (1. - smoothstep(.0008,.0038 + pixel,seam)) * min(1.,.003/pixel);
    float coverage = (1. - smoothstep(.0004,.0011 + footprint.x,seam)) * min(1.,.0015/footprint.x);
    float stitch = .57 + .43 * sin(916.*pad.y) * (1. - smoothstep(.002,.006,footprint.y));
    diffuseColor.rgb += vec3(.21,.126,.086) * stitch * coverage * smoothstep(.35,.7,face);
  }
`;

export function sportsSeats(template: BodyTemplate, material: THREE.MeshStandardMaterial, frame: THREE.Matrix4) {
  let geometry = seats.get(template);
  if (!geometry) seats.set(template, geometry = makeSeats(template));
  material.color.setHex(0xffffff);
  material.vertexColors = true;
  return {
    geometry,
    key: 'period-sports-seats-v1',
    compile(shader: THREE.WebGLProgramParametersWithUniforms) {
      lightCabin(shader, frame, lensLighting);
      shader.uniforms.seatExposure = enamelLight;
      shader.vertexShader = 'attribute vec2 _seat;\nvarying vec4 vSeat;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nvSeat = vec4(uv,_seat);');
      shader.fragmentShader = 'uniform vec2 seatExposure;\nvarying vec4 vSeat;\n' + SORA_BADGE_GLSL + shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + upholstery)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSeat.w > 3.5 ? .23 : (abs(vSeat.w-2.) < .5 ? .94 : .63);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSeat.w > 3.5 ? .86 : .0;')
        .replace('#include <opaque_fragment>', /* glsl */ `#include <opaque_fragment>
          if (seatExposure.x > .0) {
            vec3 local, facing;
            vec3 passing = cabinLight(vViewPosition,normal,local,facing);
            float sky = .18 + .34 * max(.0,facing.y) + .14 * abs(facing.x);
            float nap = pow(max(.0,1. - abs(dot(normal,normalize(vViewPosition)))),2.8);
            vec3 fill = mix(vec3(.94,.97,1.),vec3(.39,.52,.76),seatExposure.y) * sky;
            vec3 returnLight = max(vec3(.0),outgoingLight * seatExposure.x);
            vec3 cushion = returnLight / (1. + 1.16 * returnLight) + diffuseColor.rgb * (fill + .65*passing);
            cushion += (.047*fill + .023*passing) * nap;
            gl_FragColor = vec4(cushion / seatExposure.x,${CABIN_ALPHA});
          }`);
    },
  };
}
