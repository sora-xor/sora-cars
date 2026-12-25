import * as THREE from 'three';
import { realThinWire } from '../real/thin-wires';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { poseAt, seeded, type PeriodCityCourse } from './layout';

// A compressed garden composition for the view from Hibiya-dori. The open
// concert pavilion and the fountain each sit at the end of a gravel walk.
export const HIBIYA = { fountain: 4132, stage: 4280, depth: 16.4 } as const;
/** A break in the roadside trees as the driver approaches each garden walk. */
export function nearestWalk(p: number) {
  return p < (HIBIYA.fountain + HIBIYA.stage) / 2 ? HIBIYA.fountain : HIBIYA.stage;
}

export function hibiyaEntrance(p: number) {
  const entrance = nearestWalk(p);
  return p > entrance - 46 && p < entrance + 12;
}
const TAU = Math.PI * 2;
const IRON = '#224047', RIM = '#82a394', COPPER = '#47716b', BRASS = '#bc944c';

export function fountainBasin(b: CityMeshBuilder) {
  b.tint('#8c8384').cylinder('granite',0,-.26,0,8.6,.52,40);
  b.tint('#c8bbac').cylinder('stone',0,.26,0,8.2,.23,40);
  b.tint('#645d68').cylinder('granite',0,.49,0,7.8,.34,40);
  b.tint('#aea49a').cylinder('stone',0,.83,0,7.94,.14,40);
  b.tint('#ffffff').cylinder('water',0,.965,0,7.55,.04,40);
  b.tint(COPPER).cylinder('metal',0,1,0,1.12,.38,20);
  for (let i=0; i<16; i++) {
    const a = i * TAU / 16, c = Math.cos(a), s = Math.sin(a);
    const x = c*6.42, z = s*6.42;
    b.tint(IRON).cylinder('metal',x,1,z,.18,.17,7);
    b.colour.setRGB(.54,1.53,1.64);
    b.cylinder('lamp',x,1.12,z,.155,.08,7);
  }
}

/** Water follows a ballistic arc from the nozzle to the pool. Each stream has
 * a different phase, with a few wider, faster drops breaking the surface.
 * All streams share one draw, with no per-frame particle buffers. */
export function fountainSpray(course: PeriodCityCourse, origin: {x: number; z: number},
  clock: {value: number}, night: {value: number}) {
  const starts: number[] = [], jets: number[] = [], random = seeded(193108);
  const stream = (angle: number, start: number, landing: number, apex: number, count: number, scatter: number) => {
    const c = Math.cos(angle), s = Math.sin(angle);
    for (let i=0; i<count; i++) {
      const width = random() ** 3 * scatter;
      const elevation = apex * (.86 + random()*.27) + width*.26;
      const flight = Math.sqrt(8 * elevation / 9.81);
      starts.push(c*start,1.2,s*start);
      jets.push(c*(landing-start) + (random()-.5)*width, s*(landing-start) + (random()-.5)*width,
        flight,(i+random())/count);
    }
  };
  for (let i=0; i<16; i++) {
    const a = i*TAU/16;
    stream(a,6.42,2.42,2.28,85,.78);
    stream(a,.63,3.78,4.64,85,1.1);
    stream(a,.18,1.27,7.65,51,1.45);
    stream(a,2.44,3.1,.37,29,1.12);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(starts,3));
  geometry.setAttribute('jet',new THREE.Float32BufferAttribute(jets,4));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,5,0),9);
  const material = new THREE.ShaderMaterial({
    name: 'Hibiya fountain jets', uniforms: { clock, night, worldHeight: realThinWire.height },
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */ `
      attribute vec4 jet;
      uniform float clock;
      uniform float worldHeight;
      varying float intensity;
      varying float crest;
      void main() {
        float t = fract(clock / jet.z + jet.w);
        vec3 p = position;
        p.xz += t * jet.xy;
        p.y += 4.905 * jet.z * jet.z * t * (1. - t) - .19 * t;
        vec4 eye = modelViewMatrix * vec4(p,1.);
        gl_Position = projectionMatrix * eye;
        float glint = fract(jet.w * 191.);
        crest = smoothstep(1.,7.,p.y);
        float scale = worldHeight / 720.;
        float radius = scale * (91. + glint*56.) / max(1.,-eye.z);
        gl_PointSize = max(1.,min(radius,10.*scale));
        intensity = (.18 + .37 * glint * glint) * min(1.,radius*radius);
      }`,
    fragmentShader: /* glsl */ `
      uniform float night;
      varying float intensity;
      varying float crest;
      void main() {
        float alpha = 1. - smoothstep(.08,.5,length(gl_PointCoord - .5));
        vec3 sun = mix(vec3(.36,.64,.82),vec3(1.12,1.07,1.04),crest);
        vec3 lit = mix(vec3(.055,.44,.65),vec3(.49,.84,1.09),crest);
        vec3 water = mix(sun,lit,clamp(night,0.,1.));
        gl_FragColor = vec4(water,intensity*alpha);
      }`,
  });
  geometry.addEventListener('dispose', () => material.dispose());
  const spray = new THREE.Points(geometry,material);
  const s = poseAt(course,HIBIYA.fountain), d = s.width + HIBIYA.depth;
  spray.name = material.name;
  spray.rotation.y = Math.atan2(-Math.cos(s.heading), Math.sin(s.heading));
  spray.position.set(s.x - origin.x - Math.cos(s.heading)*d, s.y, s.z - origin.z + Math.sin(s.heading)*d);
  return spray;
}

/** Octagonal bandstand with a ribbed copper roof, scalloped corner braces,
 * a raised timber stage and an open stair facing the car. */
export function bandstand(b: CityMeshBuilder) {
  const oct = TAU/8;
  const corner = (i: number, y: number, r: number): Vec3 =>
    [Math.cos(oct*(i-.5))*r, y, Math.sin(oct*(i-.5))*r];
  for (const [y,r,h] of [[-.35,8.06,.67],[.32,7.68,.33],[.65,7.25,.36],[1.01,6.96,.45]])
    b.tint(y < 1 ? '#a79c91' : '#854330').cylinder('floodlit',0,y,0,r,h,16);
  b.tint('#cdad7c').cylinder('floodlit',0,1.46,0,6.82,.15,16);
  for (let i=0; i<8; i++) {
    const [x,,z] = corner(i,0,6.32), a = oct*i;
    b.tint('#415455').cylinder('floodlit',x,1.6,z,.23,5.46,10);
    for (const y of [1.68,2.76,6.24,6.75]) b.tint(BRASS).cylinder('metal',x,y,z,.32,.16,10);
    for (const [low,r,high,top] of [[6.87,7.92,7.16,7.92],[7.16,7.92,8.32,4.14],[8.32,4.14,10.32,1.42],[10.32,1.42,10.59,.86]]) {
      const nx = Math.cos(a), nz = Math.sin(a);
      const up = (r-top)*Math.cos(oct/2), length = Math.hypot(up,high-low);
      const normal: Vec3 = [nx*(high-low)/length,up/length,nz*(high-low)/length];
      b.tint(r===top ? IRON : COPPER).face('floodlit',[corner(i,low,r),corner(i+1,low,r),corner(i+1,high,top),corner(i,high,top)],normal);
      b.tint(RIM).face('floodlit',[corner(i,low+.08,r+.04),corner(i+.024,low+.08,r+.04),
        corner(i+.024,high+.08,top+.04),corner(i,high+.08,top+.04)],normal);
    }
    const pos = (t: number,h: number): Vec3 => {
      const v = corner(i,h,6.32), w = corner(i+1,h,6.32);
      return [v[0]+t*(w[0]-v[0]),h,v[2]+t*(w[2]-v[2])];
    };
    const facing: Vec3 = [Math.cos(a),0,Math.sin(a)];
    const bar = (start: number,end: number,y0: number,y1: number) =>
      b.face('metal',[pos(start,y0),pos(end,y0),pos(end,y1),pos(start,y1)],facing);
    b.tint(IRON);
    for (const s of [0,1]) b.face('metal',[pos(s,5.41),pos(s,5.95),pos(.41+s*.18,6.86),pos(.32+s*.36,6.86)],facing);
    bar(0,1,6.66,6.94);
    // Each pendant catches the brass trim over its bay. Keep the ends in shade.
    for (let j=0;j<7;j++) {
      const u = .04 + j*.132;
      b.colour.setRGB(.21,.088,.026).multiplyScalar(1-.24*Math.abs(j-3));
      b.face('lamp',[pos(u,6.53),pos(u+.132,6.53),pos(u+.132,6.66),pos(u,6.66)],facing);
    }
    b.tint(BRASS);
    if (i!==6) {
      bar(0,1,2.55,2.66);
      b.tint(IRON);
      bar(0,1,1.78,1.87);
      for (let j=1;j<12;j++) bar((j-.095)/12,(j+.095)/12,1.56,2.6);
    }
    const [lx,,lz] = pos(.5,0);
    b.cylinder('metal',lx,6.09,lz,.047,.67,6);
    b.tint(BRASS).cylinder('metal',lx,6.12,lz,.38,.12,8);
    b.cylinder('metal',lx,5.4,lz,.29,.09,8);
    b.colour.setRGB(1.82,.93,.32);
    b.cylinder('lamp',lx,5.49,lz,.28,.68,8);
    b.beacon(lx,5.82,lz,2,.97,.31,.63);
  }
  // Underside and finial.
  for (let i=0;i<8;i++) b.tint('#553921').face('lamp',[corner(i,6.88,7.92),corner(i+1,6.88,7.92),[0,6.88,0]],[0,-1,0]);
  b.tint(IRON).cylinder('metal',0,10.52,0,1.01,.24);
  b.tint(BRASS).cylinder('metal',0,10.74,0,.52,.2,10);
  b.cylinder('metal',0,10.94,0,.22,.48,10);
  for (let i=-2;i<=2;i++) b.cylinder('metal',0,11.65+i*.15,0,.39*Math.sqrt(1-(i*.4)**2),.15,10);
}
