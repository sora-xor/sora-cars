import * as THREE from 'three';
import { OFFICE_NIGHT } from '../real/office-night';
import { realCity } from '../real/city';
import { realLight } from '../real/light-state';
import { seeded } from './layout';
import type { CityMeshBuilder } from './geometry';

type Crown = 'flat' | 'step' | 'mast';
type Site = { readonly x: number; readonly z: number; readonly y?: number };
interface Slab {
  x: number; y: number; z: number; yaw: number;
  w: number; d: number; h: number; paint: THREE.Color; crown: Crown; sign?: THREE.Color | null;
}
const MASONRY = ['#afa7a1', '#867778', '#b6a89c', '#87807f', '#bdbcb2', '#817780', '#ab917d', '#968780'];
const LAMP = new THREE.Color(3.8, .092, .037);

/** Collect the office blocks in their original street coordinates. Their walls,
 * lit and dark offices, roof structures and red lenses all share one draw. */
export class TokyoRoofs {
  private readonly blocks: Slab[] = [];
  private readonly random = seeded(19861105);

  // A local frame also accounts for the splayed wings of the two hotels.
  add(site: Site, b: CityMeshBuilder, w: number, d: number, h: number, paint: THREE.Color, crown: Crown, sign?: THREE.Color | null) {
    const at = b.world(new THREE.Vector3()), across = b.world(new THREE.Vector3(1,0,0)).sub(at);
    this.blocks.push({ x: site.x + at.x, y: (site.y ?? 10) + at.y, z: site.z + at.z,
      yaw: Math.atan2(-across.z, across.x), w, d, h, paint, crown, sign });
  }

  /** Estimated streets beyond the four sides of the Palace loop. Relative to
   * Manaita Bridge at the start, with their own grades on the west plateau
   * and the lowlands east of the moat. Keep Hibiya Park, the shrine, and the
   * plots around the named towers clear. */
  private streets(bridge: Site) {
    const random = this.random;
    const reserved = this.blocks.slice();
    const row = (x: number, z: number, y: number, yaw: number, span: number, high: number) => {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      for (let t = 0; t < span;) {
        const w = 18 + random() * 31, d = 16 + random() * 19;
        const along = t + .5 * w, side = 6 * random();
        const px = bridge.x + x + along * c + s * side, pz = bridge.z + z - along * s + c * side;
        t += w + 6 + random() * 13;
        if (reserved.some(o => Math.abs(px - o.x) < .65 * (o.w + w) && Math.abs(pz - o.z) < .65 * (o.d + d))) continue;
        const floors = 4 + Math.floor(random() ** 1.5 * (high - 3));
        const paint = new THREE.Color(MASONRY[Math.floor(random() * MASONRY.length)]);
        this.blocks.push({ x: px, z: pz, y, yaw, w, d, h: floors * 3.8 + 1.5, paint, crown: 'flat' });
      }
    };
    for (let i = 0; i < 3; i++) {
      const depth = [0,155,415][i], height = [10,13,14][i];
      row(-1220 - depth, 305 + depth, 12, -.024, 2400 + 2 * depth, height);
      row(1040 + depth, 230 + depth, 23, 1.542, 2950 + 2 * depth, height);
      row(-1230 - depth, -2650 - depth, 7, .036, 2280 + 2 * depth, height);
      row(-1120 - depth, 220 + depth, 6, 1.602, 2840 + 2 * depth, height);
    }
    // A row of lower hotels behind the park and a broken ridge of roofs
    // beyond the turn from Kudanzaka into the residential street.
    row(-930, -2500, 6, .03, 870, 8);
    row(915, 120, 24, 1.43, 880, 8);
  }

  build(bridge: Site, late: readonly [number, number] | null) {
    this.streets(bridge);
    const position: number[] = [], ink: number[] = [], bay: number[] = [], indices: number[] = [];
    const random = this.random;
    for (const block of this.blocks) {
      const { x, y, z, yaw, w, d, h, paint, crown, sign } = block;
      const seed = random() * 97 + 1;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      // Each facade receives its own lighting and a whole number of bays.
      // Negative tags identify opaque trim, signs and obstruction lamps.
      const panel = (u: number, v: number, bottom: number, du: number, dv: number, top: number,
        colour: THREE.Color, tag: number, shade = 1) => {
        const start = position.length / 3;
        const nx = -Math.sign(dv), nz = Math.sign(du);
        const solar = .5 + .5 * (-.93 * (nx * c + nz * s) + .36 * (nz * c - nx * s));
        const bayWidth = 2.9 + 1.05 * (seed % 1);
        const bays = Math.max(1, Math.round(Math.hypot(du,dv) / bayWidth));
        for (let i=0; i<4; i++) {
          const k = i >> 1, a = u + du * k, b = v + dv * k;
          const up = i % 2 ? top : bottom;
          position.push(x + a * c + b * s, y + up, z - a * s + b * c);
          ink.push(colour.r * shade,colour.g * shade,colour.b * shade);
          if (tag === -2) bay.push(k, i % 2, tag, solar);
          else bay.push(k * bays, (up - 1.5) / 3.8, tag, solar);
        }
        indices.push(start,start+2,start+1, start+1,start+2,start+3);
      };
      const box = (a: number, b: number, bottom: number, width: number, depth: number, top: number,
        tag: number, shade: number) => {
        const l = a - width * .5, r = a + width * .5, f = b - depth * .5, back = b + depth * .5;
        panel(r,f,bottom,-width,0,top,paint,tag,shade);
        panel(l,back,bottom,width,0,top,paint,tag,shade);
        panel(l,f,bottom,0,depth,top,paint,tag,shade);
        panel(r,back,bottom,0,-depth,top,paint,tag,shade);
      };
      box(0,0,-28,w,d,h,seed,1);
      // Offset lift overruns, parapets and the service plant on the street side.
      const cap = crown === 'step' ? 9 : 2.2 + random() * 3.2;
      const u = crown === 'step' ? 0 : w * (random() - .5) * .55;
      const pw = w * (crown === 'step' ? .6 : .2 + .25 * random());
      box(u,0,h,pw,d * .55,h + cap,0,.7);
      if (h > 42) box(0,0,h - 1.8,w + .48,d + .48,h,0,.65);
      const hasMast = crown === 'mast' || h > 54 || random() < .18;
      if (hasMast) {
        const peak = h + (crown === 'mast' ? 28 : cap + 4 + random() * 7);
        box(u,0,h + cap,.88,.88,peak,0,.35);
        if (h > 54) box(u,0,h + cap,pw * .75,d * .4,h + cap + 1.6,0,.4);
        if (h > 72 || crown === 'mast') {
          panel(u-1,0,peak,2,0,peak+1.5,LAMP,-1);
          panel(u,-1,peak,0,2,peak+1.5,LAMP,-1);
        }
      }
      // Water tank stands and horizontal TV aerials, most legible against
      // the morning sky over the low residential blocks.
      if (h < 44 && seed % 1 < .26) {
        const end = u + (u < 0 ? .34 : -.34) * w;
        // Two narrow frames leave the sky visible under the cistern.
        for (const dx of [-1.5,1.5]) box(end+dx,0,h,.32,2.5,h + 2.8,0,.28);
        box(end,0,h + 2.8,4.2,3.7,h + 5.9,0,.89);
      } else if (h < 72 && seed % 1 > .68) {
        const peak = h + cap + (hasMast ? 4 : 5);
        if (!hasMast) box(u,0,h + cap,.56,.56,peak,0,.3);
        panel(u - 2.3,0,peak - 1.3,4.6,0,peak - .83,paint,0,.3);
        panel(u,-1.8,peak - 1.9,0,3.6,peak - 1.44,paint,0,.3);
        for (const dx of [-1.65,1.65]) panel(u+dx,-1.22,peak-1.27,0,2.44,peak-.98,paint,0,.3);
      }
      if (sign) {
        const width = Math.min(w * .6,18), top = h + width * .22;
        // The light box stands above the parapet on a pair of short
        // supports. Its rear carries the same word, facing inland.
        for (const dx of [-.41,.41]) panel(width*dx,-d*.5,h,.36,0,h+.88,paint,0,.4);
        panel(-width*.5,-d*.5,h+.84,width,0,top+.84,sign,-2);
      }
    }
    // The last two lines of trees across the shrine grounds and Hibiya
    // break up the foot of the buildings. Vary their depth as well as their
    // crowns so the gaps shift against the windows through the bends.
    const grove = (x: number,z: number,y: number,dx: number,dz: number,height: number) => {
      const span = Math.hypot(dx,dz);
      let t = 0;
      while (t < span) {
        const width = 7 + 9 * random(), peak = height + 5 * random();
        const shift = 12 * random(), sun = .32 + .55 * random();
        for (let i = 0; i < 6; i++) {
          const fraction = i / 6, along = t + fraction * width;
          const px = bridge.x + x + (dx * along + dz * shift) / span;
          const pz = bridge.z + z + (dz * along - dx * shift) / span;
          const h = peak - 4 * (1 - Math.sqrt(4 * fraction * (1 - fraction))) + 1.4 * random();
          const start = position.length / 3;
          position.push(px,y - 14,pz, px,y + h,pz);
          ink.push(.02,.018,.033, .148,.158,.09);
          bay.push(along,-14,-3,sun, along,h,-3,sun);
          if (along > 0) indices.push(start-2,start,start-1, start-1,start,start+1);
        }
        t += width;
      }
    };
    grove(860,155,25,120,-920,8);
    grove(823,155,25,120,-920,4);
    grove(-985,-2450,5,960,-16,8);
    grove(-985,-2418,5,940,-16,4);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
    geometry.setAttribute('ink',new THREE.Float32BufferAttribute(ink,3));
    geometry.setAttribute('bay',new THREE.Float32BufferAttribute(bay,4));
    geometry.setIndex(indices);
    const material = new THREE.ShaderMaterial({
      name: 'Tokyo office windows', side: THREE.DoubleSide, fog: false, toneMapped: false,
      uniforms: {
        daylight: { value: 0 }, lampGain: { value: 1 }, haze: { value: realLight.haze },
        density: { value: 0 }, lateRooms: { value: new THREE.Vector2() },
      },
      vertexShader: /* glsl */ `
        attribute vec3 ink;
        attribute vec4 bay;
        varying vec3 stone;
        varying vec4 wall;
        varying float depth;
        void main() {
          stone = ink; wall = bay;
          vec4 view = viewMatrix * vec4(position,1.);
          depth = length(view.xyz);
          // Preserve perspective and parallax. Compress only z, starting
          // past the nearby blocks, and stay in front of the roof silhouette.
          vec4 clip = projectionMatrix * view;
          if (view.z < -250.) {
            float farPart = -view.z - 250.;
            float z = 250. + 205. * farPart / (205. + farPart);
            vec4 band = projectionMatrix * vec4(0.,0.,-z,1.);
            clip.z = clip.w * band.z / band.w;
          }
          gl_Position = clip;
        }`,
      fragmentShader: /* glsl */ `
        uniform float daylight, lampGain, density;
        uniform vec2 lateRooms;
        uniform vec3 haze;
        varying vec3 stone;
        varying vec4 wall;
        varying float depth;
        float noiseAt(vec3 key) {
          vec3 q = fract(key * .1031);
          q += dot(q,q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        ${OFFICE_NIGHT}
        float tubeDistance(vec2 p, vec2 a, vec2 b) {
          vec2 d = b - a;
          vec2 q = p - a;
          return length(q - d * clamp(dot(q,d) / dot(d,d), 0., 1.));
        }
        // Bent white tubes spelling ソラ on the coloured rooftop cases.
        // Dark end caps and twin horizontal rules keep the case legible
        // once the characters themselves are below a pixel.
        vec3 roofSign(vec2 uv) {
          vec2 p = (uv - .5) * vec2(4.545,1.);
          if (!gl_FrontFacing) p.x = -p.x;
          vec2 footprint = fwidth(p);
          float fw = max(.002, max(footprint.x,footprint.y));
          float tube = tubeDistance(p,vec2(-.86,.29),vec2(-.73,.044));
          tube = min(tube,tubeDistance(p,vec2(-.25,.31),vec2(-.35,.01)));
          tube = min(tube,tubeDistance(p,vec2(-.35,.01),vec2(-.68,-.31)));
          tube = min(tube,tubeDistance(p,vec2(.26,.31),vec2(.76,.31)));
          tube = min(tube,tubeDistance(p,vec2(.16,.10),vec2(.83,.10)));
          tube = min(tube,tubeDistance(p,vec2(.83,.10),vec2(.74,-.14)));
          tube = min(tube,tubeDistance(p,vec2(.74,-.14),vec2(.40,-.32)));
          float lettering = 1. - smoothstep(.068-fw*.5,.068+fw*.5,tube);
          float stripes = 1. - smoothstep(.054-fw*.5,.054+fw*.5,abs(abs(p.y)-.132));
          lettering = max(lettering, stripes*smoothstep(1.,1.13,abs(p.x)));
          vec3 printed = stone * .31 + vec3(1.43,1.33,1.16)*lettering;
          return mix(printed,.59*stone, smoothstep(.19,.58,fw));
        }
        vec2 integral(vec2 p, vec2 width) {
          return floor(p) * width + clamp(fract(p) - .5 + .5 * width,vec2(0.),width);
        }
        void main() {
          float day = smoothstep(.24,.96,daylight);
          float seed = wall.z;
          float sun = wall.w;
          vec3 dawn = vec3(.14,.088,.144) + vec3(.61,.31,.139) * sun;
          vec3 base = stone * mix(vec3(.015,.012,.039), dawn, day);
          vec3 light = vec3(0.);
          if (seed > 0.) {
            // Concrete spandrels and closely spaced mullions. Integrating at
            // both sides of the pixel avoids flicker as a floor recedes.
            vec2 cells = wall.xy;
            float type = fract(seed);
            // Three street fronts: punched openings, continuous ribbons
            // of glazing, and taller vertical lights between concrete piers.
            vec2 width = type < .35 ? vec2(.56,.51) : type < .72 ? vec2(.9,.43) : vec2(.69,.81);
            vec2 footprint = max(fwidth(cells),vec2(.001));
            vec2 panes = (integral(cells + footprint * .5,width) - integral(cells - footprint * .5,width)) / footprint;
            float glass = panes.x * panes.y * smoothstep(-.1,.6,cells.y);
            vec2 cell = floor(cells);
            float suite = noiseAt(vec3(floor(cell.x / 3.),cell.y,seed));
            float row = noiseAt(vec3(cell.y,seed,25.));
            float room = noiseAt(vec3(cell,seed));
            float share = mix(lateRooms.x,lateRooms.y,fract(seed * 7.));
            float lit = smoothstep(1. - share,1.21 - share,.53 * suite + .35 * row + .12 * room);
            // The concrete between continuous office windows holds a cool
            // shadow. Upper floors catch broken patches of the orange sky.
            float rise = smoothstep(-2.,12.,cells.y);
            float reveal = type < .35 ? 1. : type < .72 ? panes.y : panes.x;
            base *= (.56 + .44 * rise) * (1. - .31 * reveal) * (.87 + .21 * suite);
            vec3 sky = mix(vec3(.039,.031,.061),vec3(.15,.074,.083),sun);
            float glint = smoothstep(.64,.96,.7 * suite + .3 * room) * sun * rise;
            sky = sky * (.47 + .64 * room) + glint * vec3(.35,.154,.04);
            base = mix(base, mix(vec3(.002,.002,.014),sky,day),glass);
            vec3 fluorescent = mix(vec3(.56,.92,1.1),vec3(1.22,.64,.27),smoothstep(.36,.79,.58*row+.23*suite+.19*type));
            light = fluorescent * glass * lit * (.51 + 1.54 * room);
            offices(cells,footprint,type,row,suite,room,width.y,glass,base,light);
            // Leave a dim ribbon on the horizon once individual rooms
            // can no longer be resolved, preserving the late-shift share.
            float blurred = smoothstep(.57,1.4,max(footprint.x,footprint.y));
            light = mix(light,vec3(.84,.69,.59)*glass*share*.72,blurred);
          } else if (seed < -2.5) {
            float dapples = noiseAt(vec3(floor(wall.xy * 1.4),seed));
            base *= (.5 + .72 * dapples) * smoothstep(-3.,10.,wall.y);
          } else if (seed < -1.5) {
            light = roofSign(wall.xy);
            base = light * day * .15;
          } else if (seed < 0.) {
            light = stone;
            base = stone * day * .054;
          }
          float mist = 1. - smoothstep(0.,16.,wall.y);
          float d = density * (min(depth,400.) + .16 * max(depth - 400.,0.));
          float fog = 1. - exp(-d * (.47 + .28*mist));
          vec3 air = mix(vec3(.008,.005,.032),vec3(.23,.138,.197),day) * .58 + .42 * haze;
          vec3 colour = mix(base,air,fog);
          colour += light * lampGain * (1. - .83 * fog);
          gl_FragColor = vec4(colour,1.);
        }`,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'Tokyo offices and side streets';
    mesh.frustumCulled = false;
    const update = (daylight: number, lamps: number) => {
      material.uniforms.daylight.value = daylight;
      material.uniforms.lampGain.value = lamps;
      material.uniforms.density.value = realCity.skylineAir > 0 ? realLight.fogDensity : 0;
      const share = late && realCity.lateRooms > 0 ? late : [.38,.61];
      material.uniforms.lateRooms.value.set(share[0],share[1]);
    };
    return { mesh, update };
  }
}
