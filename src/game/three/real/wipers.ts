import * as THREE from 'three';
import type { BodyId } from '../../car-builds';
import { Buckets, sweep, type V3 } from '../period-cars/shapes';

/**
 * Body-space fit to the six glass meshes. The sheet coordinates are x across,
 * s uphill along the cowl-to-roof chord. The outward bow perpendicular to
 * that chord is a + b*s + c*s² + d*x². Both the blades and the water use
 * this surface, including when the whole body rides lower over the axles.
 */
function screen(y: number, z: number, top: number, front: number, baseHalf: number, roofHalf: number,
  a: number, b: number, c: number, d: number) {
  const length = Math.hypot(top - y, front - z);
  return { sheet: new THREE.Vector4(y, z, (top - y) / length, (front - z) / length),
    bow: new THREE.Vector4(a, b, c, d), edges: new THREE.Vector3(length, baseHalf, roofHalf) };
}
export const WINDSCREENS = {
  hachiroku: screen(.87, .766, 1.201, .177, .727, .537, .0076, .0166, -.0197, -.0634),
  kakeru: screen(.79, .62, 1.27, -.02, .661, .525, -.0147, .271, -.308, -.0474),
  hokuto: screen(.875, .36, 1.34, -.28, .673, .545, -.0081, .255, -.306, -.05),
  mikazuki: screen(.84, .5, 1.32, -.12, .634, .53, -.0052, .329, -.405, -.067),
  raimei: screen(.905, .75, 1.41, .08, .693, .59, -.014, .205, -.221, -.028),
  hibari: screen(.95, .95, 1.5, .26, .634, .58, -.0194, .19, -.182, -.0415),
} satisfies Record<BodyId, ReturnType<typeof screen>>;

// Pivot x,s, blade offset from pivot axis and parked angle in the sheet.
// The coupe's blades are part of its authored trim. The others share a linkage.
const coupe = [new THREE.Vector4(-.594, -.051, .1215, -.08), new THREE.Vector4(.035, -.096, .1133, .1095)];
const period = [new THREE.Vector4(-.49, -.026, .064, .068), new THREE.Vector4(.035, -.026, .064, .068)];
export const blades = (body: BodyId) => body === 'hachiroku' ? coupe : period;
// The inboard 4 cm of the original blade runs off the glass over the
// cowl at full stroke. Restrict the contact patch to the rubber on glass.
const originalReach = new THREE.Vector2(.09, .627), fittedReach = new THREE.Vector2(.068, .551);
export const bladeReach = (body: BodyId) => body === 'hachiroku' ? originalReach : fittedReach;
export const WIPER_ARC = 1.35, STROKE = 1.14, CYCLE = 1.47;
export const bladeTime = (seconds: number, slot: number) => seconds + slot * .317;

/** A crank runs through a double stroke, then parks for the remainder of the cycle. */
export function wiperAngle(seconds: number) {
  const phase = THREE.MathUtils.euclideanModulo(seconds, CYCLE);
  return phase >= STROKE ? 0 : .5 * WIPER_ARC * (1 - Math.cos(phase * (2 * Math.PI / STROKE)));
}

/** Signed angular velocity, in radians per race second. */
export function wiperSpeed(seconds: number) {
  const phase = THREE.MathUtils.euclideanModulo(seconds, CYCLE);
  return phase >= STROKE ? 0 : (Math.PI * WIPER_ARC / STROKE) * Math.sin(phase * (2 * Math.PI / STROKE));
}

/** A sprung rail, rubber lip, pivot and cranked arm. Batch both wipers in
 * the existing trim. Negative U tags the pivots on this untextured mesh. */
export function fitWipers(buckets: Buckets, trim: string, body: Exclude<BodyId, 'hachiroku'>) {
  const { sheet: t, bow: k } = WINDSCREENS[body];
  period.forEach((pivot, index) => {
    const parts = new Buckets();
    const co = Math.cos(pivot.w), sn = Math.sin(pivot.w);
    const side: V3 = [-sn, t.z * co, t.w * co], up: V3 = [0, -t.w, t.z];
    function section(u: number, v: number, lift: number) {
      const x = pivot.x + u * co - v * sn, s = pivot.y + u * sn + v * co;
      const h = k.x + s * (k.y + k.z * s) + k.w * x * x + lift;
      const at: V3 = [x, t.x + t.z * s - t.w * h, t.y + t.w * s + t.z * h];
      return { at, side, up };
    }
    function bar(width: number, depth: number, path: ReturnType<typeof section>[]) {
      sweep(parts, trim, [[-width,-depth],[width,-depth],[width,depth],[-width,depth]], path);
    }
    const span = [fittedReach.x, .19, .31, .43, fittedReach.y];
    bar(.002, .0025, span.map(u => section(u, pivot.z, .003)));
    bar(.004, .002, span.map(u => section(u, pivot.z, .007)));
    bar(.003, .0017, [.14,.21,.31,.41,.48].map(u => section(u, pivot.z, .016 - .28 * (u - .31) ** 2)));
    bar(.006, .003, [section(0,0,.01), section(.052,.006,.018), section(.29,pivot.z,.019), section(.324,pivot.z,.019)]);
    bar(.016, .014, [section(-.013,0,.006), section(.02,0,.006)]);
    const mesh = parts.build().get(trim)!, uv = mesh.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, -3 - index);
    buckets.geometry(trim, mesh);
  });
}

type Finish = { key: string; compile(shader: THREE.WebGLProgramParametersWithUniforms): void };

/** Move the existing trim vertices through the same arc the water sees.
 * Each car owns its crank. Materials with the same fit share one program. */
export function wiperFinish(body: BodyId, angle: { value: number }, finish?: Finish): Finish {
  const { sheet, bow } = WINDSCREENS[body];
  return {
    key: (finish?.key ?? 'trim') + '-wipers',
    compile(shader) {
      finish?.compile(shader);
      Object.assign(shader.uniforms, {
        wipeAngle: angle, wipeSheet: { value: sheet }, wipeBow: { value: bow }, wipeBlades: { value: blades(body) },
      });
      // This open volume isolates both complete blade assemblies on Trim2
      // in the normalized coupe. No cowl or window surround shares a vertex.
      const select = body === 'hachiroku' ? `
        bool blade = abs(position.x) < .67 && position.y > .8 && position.y < .93 && position.z > .66 && position.z < .89;
        int arm = position.x + .52 * (position.z - .76) > .05 ? 1 : 0;` : `
        bool blade = uv.x < -2.5;
        int arm = uv.x < -3.5 ? 1 : 0;`;
      shader.vertexShader = /* glsl */ `
        uniform float wipeAngle;
        uniform vec4 wipeSheet, wipeBow, wipeBlades[2];
        float windscreenHeight(vec2 p) {
          return wipeBow.x + p.y * (wipeBow.y + wipeBow.z * p.y) + wipeBow.w * p.x * p.x;
        }
      ` + shader.vertexShader.replace('#include <defaultnormal_vertex>', /* glsl */ `
        ${select}
        vec3 wipedPosition = position;
        if (blade && wipeAngle > .0) {
          vec2 t = wipeSheet.zw, n = vec2(-t.y,t.x);
          vec2 pivot = wipeBlades[arm].xy;
          float c = cos(wipeAngle), s = sin(wipeAngle);
          mat2 turn = mat2(c,s,-s,c);
          vec2 p = vec2(position.x, dot(t, position.yz - wipeSheet.xy));
          vec2 q = pivot + turn * (p - pivot);
          wipedPosition = vec3(q.x, position.yz + t * (q.y - p.y) + n * (windscreenHeight(q) - windscreenHeight(p)));
          vec2 axis = turn * vec2(objectNormal.x,dot(t,objectNormal.yz));
          objectNormal = vec3(axis.x, t * axis.y + n * dot(n,objectNormal.yz));
        }
        #include <defaultnormal_vertex>`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = wipedPosition;');
    },
  };
}
