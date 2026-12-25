import * as THREE from 'three';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { hashInts, seeded, type PeriodSide } from './layout';

/** Individual blossoms on the low branches. The branches turn as they reach
 * for the open light, so a flower faces a different direction on each twig. */
export function flowerMaterial(clock: { value: number }, night: { value: number }) {
  return new THREE.ShaderMaterial({
    name: 'Yoshino flower cups', uniforms: { clock, night },
    vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec2 petal;
      varying vec3 hue;
      varying float facing;
      uniform float clock;
      void main() {
        vec4 v = modelMatrix * vec4(position,1.);
        // A breeze ruffles the end of a spray. Correlate the motion in world
        // metres so flowers on a twig stay together even at chunk boundaries.
        v.xz += vec2(.026,.015) * sin(v.x*.94 + v.z*.67 + 1.71*clock);
        facing = .5 + .5 * abs(normal.y);
        hue = color;
        petal = uv * 2. - 1.;
        gl_Position = projectionMatrix * viewMatrix * v;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 petal;
      varying vec3 hue;
      varying float facing;
      uniform float night;
      void main() {
        float r = length(petal);
        float phi = atan(petal.y,petal.x + .0001) + 22. * hue.g;
        float lobe = .5 + .5 * cos(phi * 5.);
        float radius = .54 + .46 * sqrt(lobe) - .107 * pow(lobe, 14.);
        float aa = min(.33, fwidth(r));
        if (r > radius) discard;
        float vein = .06 * cos(phi*15.) * smoothstep(.056,.38,r) * (1.-aa*3.);
        vec3 rim = mix(vec3(.51,.073,.159),vec3(.98,.57,.72),hue.g);
        vec3 ink = mix(vec3(.276,.01,.074),rim,smoothstep(.062,.61,r));
        ink *= .74 + .3*lobe + vein;
        // A dark rose notch, fine catching edge, then the little gold stamens.
        ink *= 1. - .41*smoothstep(radius - .085,radius,r);
        ink += vec3(.23,.085,.055) * smoothstep(.44,.87,r) * lobe;
        float pollen = 1. - smoothstep(.012,.052+aa*.33,abs(r-.167));
        ink += vec3(.89,.57,.104) * pollen * smoothstep(-.6,.65,cos(10.*phi));
        ink *= .66 * hue.r * facing * mix(1.,.32,clamp(night,0.,1.));
        gl_FragColor = vec4(ink,1.);
      }`,
  });
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const xyz = (a: THREE.Vector3): Vec3 => [a.x, a.y, a.z];

/** Tapered branch with a darker underside. */
function limb(b: CityMeshBuilder, root: THREE.Vector3, tip: THREE.Vector3, radius: number, end: number) {
  const vec = tip.clone().sub(root).normalize();
  const u = vec.clone().cross(v(0, 0, 1)).normalize(), w = vec.clone().cross(u);
  const n = radius > .063 ? 6 : 4;
  const radial = (i: number) => u.clone().multiplyScalar(Math.cos(2 * Math.PI * i / n))
    .addScaledVector(w, Math.sin(2 * Math.PI * i / n));
  for (let i = 0; i < n; i++) {
    const a = radial(i), c = radial(i + 1), normal = radial(i + .5);
    b.tint(normal.y > .36 ? '#865048' : normal.y < -.19 ? '#392331' : '#56383d');
    b.face('metal', [xyz(root.clone().addScaledVector(a,radius)), xyz(root.clone().addScaledVector(c,radius)),
      xyz(tip.clone().addScaledVector(c,end)), xyz(tip.clone().addScaledVector(a,end))], xyz(normal));
  }
}

/** Root and reach are in the tree's local frame. The lowest flowers over
 * the roadway clear both traffic and the highest position of the chase boom. */
export function cherryBough(b: CityMeshBuilder, rootX: number, side: PeriodSide, station: number, flowersPerTwig = 26, reach = 1) {
  const rand = seeded(hashInts(831, station, side));
  const root = v(rootX, 2.28, 0);
  const bend = v(rootX - .92 * side * reach, 4.62, rand() * .75 - .38);
  limb(b, root, bend, .25, .171);
  for (let k = 0; k < 3; k++) {
    const fork = bend.clone().add(v(-side * reach * (1.17 + .6 * rand()), .71 + rand(), (k - 1) * 1.21));
    const tip = fork.clone().add(v(-side * reach * (1.8 + .75 * rand()), .23 + .95 * rand(), (k - 1) * 1.16));
    limb(b, bend, fork, .143, .093);
    limb(b, fork, tip, .093, .027);
    for (let j = 0; j < 9; j++) {
      const start = j < 3 ? bend.clone().lerp(fork,(j+1)/3) : fork.clone().lerp(tip,(j-2)/6);
      const end = start.clone().add(v(-side * reach * (.37 + .77 * rand()), rand() - .41, (j % 2 ? 1 : -1) * (.47 + .69 * rand())));
      limb(b,start,end,.041,.012);
      for (let i = 0; i < flowersPerTwig; i++) {
        const t = rand(), a = i * 2.4, r = Math.sqrt(rand()) * (.18 + .33 * t);
        const p = start.clone().lerp(end,t).add(v(.46 * r * Math.sin(2*a), r * Math.cos(a), r * Math.sin(a)));
        const normal = v(rand() - .5, Math.cos(a) * .69, Math.sin(a) * .77 - .33).normalize();
        const size = .084 + .103 * rand();
        const u = v(0,1,0).cross(normal).normalize().multiplyScalar(size), w = normal.clone().cross(u);
        const corner = (x: number, y: number) => xyz(p.clone().addScaledVector(u,x).addScaledVector(w,y));
        b.colour.setRGB(.55 + .65 * rand(), .12 + .57 * rand() + .26 * t, 1);
        b.face('flower', [corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1)],xyz(normal));
      }
    }
  }
}
