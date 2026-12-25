import type * as THREE from 'three';
import { fitBeamShader, sealedBeamOptics } from './beam-optics';
import { enamelLight } from '../real/car-enamel';
import type { BodySpec } from './bodies';
import type { BodyFrame } from './shell';
import { Buckets, cap, circle, grid, roundedRect, type V2, type V3 } from './shapes';
import { detailedTailOptics, tailOptics } from './tail-lamps';

// Each lens has its own optical axis, even where two share a breakaway
// panel. Tile zero keeps the lightweight accessory lenses unmodified.
const ROUND = 1, RECT = 2, TWIN = 3, AMBER = 4;
const ROUND_SPOT = 5, RECT_SPOT = 6, WIDE = 7, MIRRORED_TWIN = 8;

// A short bevel and a flat drive face, welded into the breakaway socket.
// The fitted trim also carries the wipers, which use negative U.
function adjuster(b: Buckets, trim: string, x: number, y: number, z: number, r: number) {
  const ring = circle(1, 6);
  const face: V3 = [0,0,1], origin: V2 = [3,3];
  const vertices = ring.map(([u,v]) => ({
    base: [x+r*u,y+r*v,z-.0004] as V3,
    lip: [x+r*u*.8,y+r*v*.8,z+r*.5] as V3,
    normal: [u*.8,v*.8,.6] as V3,
    uv: [3+u,3+v] as V2,
  }));
  for (const [i,a] of vertices.entries()) {
    const c = vertices[(i+1) % vertices.length]!;
    b.triangle(trim,a.base,c.base,a.lip,a.normal,c.normal,face,a.uv,c.uv,a.uv);
    b.triangle(trim,a.lip,c.base,c.lip,face,c.normal,face,a.uv,c.uv,c.uv);
    b.triangle(trim,[x,y,z+r*.5],a.lip,c.lip,face,face,face,origin,a.uv,c.uv);
  }
}

export const adjusterFinish = {
  key: 'fitted-socket',
  compile(shader: THREE.WebGLProgramParametersWithUniforms) {
    const varying = 'varying vec2 screw;\n';
    shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n screw = uv - 3.;');
    shader.fragmentShader = varying + shader.fragmentShader.replace('#include <metalnessmap_fragment>', /* glsl */ `
      #include <metalnessmap_fragment>
      if (screw.x > -1.5) {
        vec2 slot = abs(screw);
        float crossHead = max(min(slot.x,slot.y)-.113,max(slot.x,slot.y)-.57);
        float aa = max(.015,.52*fwidth(crossHead));
        diffuseColor.rgb = mix(vec3(.006),vec3(.38,.36,.34),smoothstep(-aa,aa,crossHead));
        metalnessFactor = .83;
        roughnessFactor = .255;
      }`);
  },
};

/** Rolled front edge and a narrower heel. A pop-up pivots at the rear of
 * the bonnet cut-out, where the lid runs back down into the sheet metal. */
function housing(b: Buckets, key: string, [x, y, z]: V3, w: number, h: number,
  depth: number, roll: number, heel = h): void {
  const section = (inset: number, dz: number, height = h) => {
    const profile = roundedRect(w - 2 * inset, height - 2 * inset, roll * 1.6 - inset, 2);
    return [...profile, profile[0]!].map(([u, v]): V3 => [x + u, y + v - (h - height) / 2, z + dz]);
  };
  const back = section(0, -depth, heel), face = section(roll, 0);
  grid(b, [back, section(0, -roll), section(roll * .293, -roll * .293), face], () => key);
  cap(b, key, face.slice(0, -1), [0, 0, 1]);
  cap(b, key, back.slice(0, -1), [0, 0, -1]);
}

/** A shallow glass dome goes into the rubber seat at z. Only the cover
 * is transparent. The opaque moulding underneath still writes depth. */
function lens(b: Buckets, key: string, [x, y, z]: V3, w: number, h: number, tile: number, pressed: boolean): void {
  const round = tile === ROUND || tile === ROUND_SPOT;
  const crown = round ? .008 : tile === AMBER ? .004 : .007;
  // Split each long edge so the lens rolls all the way down to its
  // seat along the centreline too. Keep the smaller marker's face count.
  const segments = pressed && tile === AMBER ? 2 : 3;
  const rect = roundedRect(w, h, h * .16, segments);
  const border = round ? circle(w / 2, pressed ? 32 : 28) : !pressed ? rect
    : rect.flatMap((pt, i): V2[] => {
      if ((i + 1) % (segments + 1)) return [pt];
      const next = rect[(i + 1) % rect.length]!;
      return [pt, [(pt[0] + next[0]) / 2, (pt[1] + next[1]) / 2]];
    });
  const vertex = (u: number, v: number, t: number) => {
    const dx = t * 2 * u / w, dy = t * 2 * v / h;
    // A rectangular pillow has constant depth around its perimeter.
    // Derive the normal from that same surface for continuous highlights.
    const pillow = pressed && !round, slope = round ? 1 : .5;
    const rise = pillow ? (1 - dx * dx) * (1 - dy * dy) : 1 - slope * (dx * dx + dy * dy);
    const sx = 4 * crown * dx * (pillow ? 1 - dy * dy : slope) / w;
    const sy = 4 * crown * dy * (pillow ? 1 - dx * dx : slope) / h;
    const l = Math.hypot(sx, sy, 1);
    const p: V3 = [x + t * u, y + t * v, z + crown * rise];
    const normal: V3 = [sx / l, sy / l, 1 / l], uv: V2 = [tile * 2 + .5 + dx * .5, .5 + dy * .5];
    return { p, normal, uv };
  };
  const centre = vertex(0, 0, 0);
  let previous: ReturnType<typeof vertex>[] | undefined;
  for (const t of [.42, .75, 1]) {
    const ring = border.map(([u, v]) => vertex(u, v, t));
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      const a = previous?.[i] ?? centre, c = ring[i]!, d = ring[j]!;
      b.triangle(key, a.p, c.p, d.p, a.normal, c.normal, d.normal, a.uv, c.uv, d.uv);
      if (previous) {
        const e = previous[j]!;
        b.triangle(key, a.p, d.p, e.p, a.normal, d.normal, e.normal, a.uv, d.uv, e.uv);
      }
    }
    previous = ring;
  }
}

/** The auxiliary lamp's stamped cup rolls over the glass at its outer edge.
 * The back and the opaque seat stay with the bumper when it comes off. */
export function drivingLamp(b: Buckets, trim: string, glass: string, [x,y,z]: V3, radius: number): void {
  const profile: V2[] = [[.59,-.065],[.86,-.047],[1,.019],[.985,.028],[.94,.032],[.853,.032],[.84,.026]];
  const cup = profile.map(([scale,dz]) => {
    const ring = circle(radius * scale, 32);
    return [...ring, ring[0]!].map(([u,v]): V3 => [x+u, y+v, z+dz]);
  });
  grid(b, cup, () => trim);
  cap(b, trim, cup[0]!.slice(0,-1), [0,0,-1]);
  cap(b, trim, cup[cup.length-1]!.slice(0,-1), [0,0,1]);
  lens(b, glass, [x,y,z+.030], 1.73*radius, 1.73*radius, ROUND, true);
}

export function sealedBeams(b: Buckets, frame: BodyFrame, spec: BodySpec, side: number, paint: string, trim: string, head: string, pressed = false): void {
  const { kind, x: [left, right], y: [bottom, top] } = spec.head;
  const x = side * (left + right) / 2, w = right - left, h = top - bottom;
  if (kind === 'popup') {
    const z = spec.head.z! + .042, y = frame.top(spec.head.z!, x) + h * .47;
    housing(b, paint, [x, y, z], w, h + .022, .236, .009, .042);
    housing(b, trim, [x, y, z + .006], w - .014, h + .002, .017, .005);
    for (const direction of [-1, 1]) {
      const cx = x + direction * w * .237;
      if (pressed) for (const row of [-1, 1]) adjuster(b,trim,x+direction*(w/2-.026),y+row*.041,z+.006,.0054);
      // Rolled socket around each sealed beam.
      const seat = [[.054, .005], [.052, .011], [.05, .013], [.044, .013]].map(([r, dz]) => {
        const ring = circle(r!, pressed ? 48 : 28);
        return [...ring, ring[0]!].map(([u, v]): V3 => [cx + u, y + v, z + dz!]);
      });
      grid(b, seat, () => trim);
      lens(b, head, [cx, y, z + .0135], .094, .094, pressed && side !== direction ? ROUND_SPOT : ROUND, pressed);
    }
  } else {
    const y = (top + bottom) / 2, z = spec.nose + .011;
    housing(b, trim, [x, y, z], w, h, .039, .006);
    const seat = z + (pressed ? .00025 : .001);
    if (kind === 'quad') {
      if (pressed) adjuster(b,trim,x,y,z,.0058);
      for (const direction of [-1, 1]) {
        lens(b, head, [x + direction * w / 4, y, seat], w * .453, h - .026, pressed && side !== direction ? RECT_SPOT : RECT, pressed);
      }
    } else {
      if (pressed) for (const sign of [-1,1]) adjuster(b,trim,x+sign*(w/2-.007),y,z,.0036);
      // The long low Hokuto cluster has two reflectors behind one glass.
      const tile = w / h > 4 ? (pressed && side < 0 ? MIRRORED_TWIN : TWIN) : pressed ? WIDE : RECT;
      lens(b, head, [x, y, seat], w - .022, h - .018, tile, pressed);
    }
  }
}

/** Mount just ahead of the recessed rubbing strip. */
export function frontIndicator(b: Buckets, trim: string, amber: string, [x, y, z]: V3, pressed = false): void {
  housing(b, trim, [x, y, z + .005], .189, .056, .022, .004);
  lens(b, amber, [x, y, z + (pressed ? .00525 : .0055)], .177, .045, AMBER, pressed);
}

// The optical axis is fixed to the car. As the eye moves, the filament
// shifts behind the embossed glass and a different part of the bowl lights.
const optics = /* glsl */ `
  if (soraLampUv.x > 1.5) {
    float style = floor(.5 * soraLampUv.x);
    bool circular = style == ${ROUND}.;
    bool twins = style == ${TWIN}.;
    bool amber = style == ${AMBER}.;
    vec2 p = 2. * vec2(soraLampUv.x - 2. * style, soraLampUv.y) - 1.;
    vec3 eye = normalize(soraLampEye);
    float exposure = soraLampLight.x > 0. ? soraLampLight.x : 1.;
    float night = soraLampLight.y;
    float aspect = circular ? 1. : twins ? 6. : amber ? 3.8 : 2.;
    vec2 face = p * vec2(aspect, 1.);
    float edge = circular ? length(p) : 1. + min(0.,max(abs(face.x) - aspect, abs(p.y) - 1.));
    float border = (1. - edge);
    float px = min(1., max(fwidth(face.x), fwidth(face.y)));
    float fine = 1. - smoothstep(.045, .22, px);

    // Alternating vertical flutes, with a coarser horizontal spreader
    // below the filament. Reduce the contrast as they become subpixel.
    float pitch = face.x * (circular ? 37.7 : 25.13) + (p.y < -.14 ? 1.57 : 0.);
    float flute = cos(pitch) * fine;
    float rung = cos(p.y * 15.7) * (1. - smoothstep(.09, .37, px));
    float split = 1. - smoothstep(.006, .028 + .4 * px, abs(p.y + .14));
    float prisms = 1. + .19 * flute + .12 * rung - .14 * split + .13 * flute * rung;
    vec2 axis = vec2(twins ? (2. * abs(p.x) - 1.) : p.x, p.y);
    axis -= vec2(twins ? sign(p.x) : 1., 1.) * eye.xy * vec2(.23,.32);
    axis.x += .032 * sin(pitch) * fine;
    axis.y += .027 * rung;
    float radius = length(axis);
    float fresnel = pow(1. - clamp(eye.z, 0., 1.), 3.);
    float beam = .44 + .56 * smoothstep(.38, .98, eye.z);
    float centre = exp(-19. * radius * radius) + .20 * exp(-64. * axis.y * axis.y - 3. * axis.x * axis.x);
    float halo = exp(-3.5 * radius * radius);
    float lip = 1. - smoothstep(.008, .052 + px * .4, abs(border - .094));
    float bowl = .5 + .5 * cos(14. * radius - eye.y * 4. + .8 * flute);
    vec3 reflected = min((reflectedLight.directSpecular + reflectedLight.indirectSpecular) * exposure, vec3(.68));
    vec3 metal = vec3(.068,.075,.086) * (.7 + .3 * p.y) + vec3(.27,.28,.3) * lip * (.65 + .35*p.y);
    vec3 glow;
    if (amber) {
      // Small marker bulb under the amber diffuser and its square facets.
      glow = vec3(.54,.115,.012) * (.58 + .31 * bowl + .69 * halo + .44 * centre) * prisms;
      glow += vec3(.29,.104,.012) * max(0., flute * rung + .14);
      metal *= vec3(1.,.46,.17);
    } else {
      vec3 tint = emissive / max(.001, emissive.r);
      vec3 bulb = tint * vec3(1.,.91,.74);
      vec3 shell = mix(vec3(.062,.073,.092), vec3(.21,.195,.164), bowl) * (1. - .52 * night);
      float heat = .12 + .53 * halo + 1.62 * centre;
      glow = (shell + bulb * beam * heat * (1. + .28 * night)) * prisms;
      glow += bulb * (.06 + .1 * bowl) * (1. - smoothstep(.06,.24,abs(radius - .66)));
      if (twins) glow *= .52 + .48 * smoothstep(.0,.04 + .08 * px,abs(p.x));
    }
    vec3 lens = mix(metal, glow, smoothstep(.10, .19, border));
    lens += reflected * (.34 + .2 * flute + .18 * lip) + vec3(.082,.105,.139) * fresnel;
    lens += vec3(.24,.23,.21) * fine * smoothstep(.64,.99,flute) * (.6 + .4*p.y);
    // At a distance integrate the hot core across the whole lamp footprint.
    vec3 average = amber ? vec3(.49,.13,.018) : emissive * (.38 + .29 * night);
    lens = mix(lens, average, smoothstep(.22, .89, px));
    gl_FragColor = vec4(lens / exposure, 1.);
  }
`;

const fittedBeams = /* glsl */ `
  if (soraLampUv.x > 1.5) {
    float style = floor(.5*soraLampUv.x);
    bool circular = style == ${ROUND}. || style == ${ROUND_SPOT}.;
    bool twins = style == ${TWIN}. || style == ${MIRRORED_TWIN}.;
    bool amber = style == ${AMBER}.;
    vec2 p = 2. * vec2(soraLampUv.x - 2.*style,soraLampUv.y) - 1.;
    vec3 eye = normalize(soraLampEye);
    float exposure = soraLampLight.x > 0. ? soraLampLight.x : 1.;
    float night = soraLampLight.y;
    float aspect = circular ? 1. : twins ? 6.42 : amber ? 3.93 : style == ${WIDE}. ? 2.61 : 1.71;
    float mode = twins ? step(0.,p.x * (style == ${TWIN}. ? 1. : -1.))
      : (style == ${ROUND_SPOT}. || style == ${RECT_SPOT}. ? 0. : 1.);
    bool onTrack = soraLampLight.x > 0.;
    ${sealedBeamOptics}
  }`;

function compileLamps(shader: THREE.WebGLProgramParametersWithUniforms, body: string) {
  shader.uniforms.soraLampLight = enamelLight;
  const varying = 'varying vec2 soraLampUv; varying vec3 soraLampEye;\n';
  shader.vertexShader = varying + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    soraLampUv = uv;
    soraLampEye = -mvPosition.xyz * mat3(modelViewMatrix);`);
  shader.fragmentShader = varying + 'uniform vec2 soraLampLight;\n' + shader.fragmentShader
    .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${body}`);
}

// The bumper and rear indicators share one material. A rear-only
// program keeps the front reflector branch out of the brake light draw.
export const lampFinish = {
  key: 'sora-sealed-beams',
  compile(shader: THREE.WebGLProgramParametersWithUniforms) { compileLamps(shader, optics + tailOptics); },
};
export const tailFinish = {
  key: 'sora-rear-lamps',
  compile(shader: THREE.WebGLProgramParametersWithUniforms) { compileLamps(shader, tailOptics); },
};
export const fittedLampFinish = {
  key: 'sora-fitted-beams',
  compile(shader: THREE.WebGLProgramParametersWithUniforms) {
    fitBeamShader(shader);
    compileLamps(shader, fittedBeams + detailedTailOptics);
  },
};
export const fittedTailFinish = {
  key: 'sora-fitted-rear-lamps',
  compile(shader: THREE.WebGLProgramParametersWithUniforms) {
    fitBeamShader(shader);
    compileLamps(shader, detailedTailOptics);
  },
};
