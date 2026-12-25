import * as THREE from 'three';
import type { ArcadeRoadRevision } from '../../arcade-geography';
import { OFFICE_NIGHT } from './office-night';
import { openingBasin, PIER_LIGHTS } from './port-basin';
import { portCranes, type PortBatch } from './port-cranes';
import { seeded, type PeriodCityPose } from '../period-city/layout';

/** The office strip beyond the old customs sheds. Two staggered streets
 * leave gaps for the crane jibs and reveal the seaward side walls as the
 * race rounds the station. Each entry gives centre X, front Z, storeys
 * and bays across the front. */
const OFFICES = [
  [18, 574, 19, 10], [74, 536, 24, 8], [117, 623, 17, 13],
  [170, 551, 20, 9], [202, 518, 16, 11], [249, 557, 23, 8],
  [308, 624, 20, 13], [388, 534, 26, 9], [437, 609, 16, 12],
  [475, 545, 22, 8], [540, 601, 24, 10], [628, 566, 19, 11],
] as const;

function customsSkyline({ vertices, indices, colors, face }: PortBatch) {
  // Use the three wall orientations already shaded by shoreOffice. Only
  // the silhouette of the penthouse and aerial need extra faces here.
  function panel(x: number, z: number, dx: number, dz: number, foot: number, top: number,
    paint: number[], kind = -1, width = 0, height = 0) {
    const first = vertices.length / 3;
    vertices.push(x, foot, z, x, top, z, x + dx, top, z + dz, x + dx, foot, z + dz);
    face.push(0, 0, kind, 0, height, kind, width, height, kind, width, 0, kind);
    for (let i = 0; i < 4; i++) colors.push(...paint);
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const front = [.013, .012, .033], shade = [.003, .004, .016], beacon = [8, .045, .012];
  for (const [i, [x, z, floors, bays]] of OFFICES.entries()) {
    const w = bays * 3.25, h = floors * 3.72, id = -400 - i;
    panel(x - w / 2, z, w, 0, 0, h, front, id, bays, floors);
    for (const side of [-1, 1]) panel(x + side * w / 2, z, 0, 21, 0, h, shade, id - .25, 6, floors);
    const offset = (i % 2 ? .17 : -.17) * w;
    const roof = h + 3.4 + (i % 4) * 1.5, tip = roof + (i % 3 ? 1.9 : 8.2);
    // A single silhouette for the pump house, cooling tower, water tank
    // and service platform. Keep the obstruction light at its true height.
    const width = .94 * w;
    const run = (i % 2 ? 1 : -1) * width;
    const setback = z + 6;
    panel(x - run / 2, setback, run, 0, h, roof, shade, -8 - i % 4 * .125, 1, 1);
    panel(x + offset - .36, setback, .72, 0, roof, tip, shade);
    panel(x + offset - .64, setback, 1.28, 0, tip, tip + 1.12, beacon);
  }
}

/** Yokohama's far shore. The wall lights, crane beacons and windows share a single draw.
 * Keep the opposite quay outside the whole drive, with room for parallax past the piers.
 * nature-water.ts intersects this same ring at the bearing of each reflected ray. */
export function portSkyline(poses: readonly Pick<PeriodCityPose, 'x' | 'z'>[], revision?: ArcadeRoadRevision) {
  const bounds = new THREE.Box2();
  for (const p of poses) bounds.expandByPoint(new THREE.Vector2(p.x, p.z));
  const { x, y: z } = bounds.getCenter(new THREE.Vector2());
  const radius = poses.reduce((r, p) => Math.max(r, Math.hypot(p.x - x, p.z - z)), 0) + 2050;
  const random = seeded(19860718);
  const vertices: number[] = [], face: number[] = [], colors: number[] = [], indices: number[] = [];
  // Keep the reflected lamps at one degree intervals even where a building
  // spans several of them. Reserve the detail budget for the nearer quays.
  const lamps = 360, blocks = 260, span = 2 * Math.PI * radius / blocks;
  // The bend at the station looks across the inner channel. Behind the
  // oil sheds, scaled storey counts on the backdrop ring give a second
  // rise of buildings with a low stretch between the groups of offices.
  const inlandFloors = [15, 22, 29, 18, 13, 17, 23, 31, 24, 16, 20, 13, 15, 26, 18, 33, 22];
  const dark = [.003, .004, .019], steel = [.035, .018, .032], beacon = [2.7, .041, .009];
  const sodium = [.88, .31, .052], concrete = [.091, .067, .093], oxide = [.095, .014, .021];
  const atBearing = (a: number) => {
    const sin = Math.sin(a), cos = Math.cos(a);
    // A panel in local dock coordinates. Positive depth is inland on the far shore.
    return (u: number, y: number, depth: number, w: number, h: number, d: number,
      color: number[], windows = 0, rise = 0, footRise = rise) => {
      const start = vertices.length / 3;
      for (const j of [0, 1]) for (const k of [0, 1]) {
        const range = radius + depth + k * d, along = u + k * w;
        vertices.push(x + range * sin + along * cos, y + j * h + k * (j ? rise : footRise), z + range * cos - along * sin);
        face.push(k * Math.hypot(w, d) / 10, j * h / 10, windows);
        colors.push(...color);
      }
      indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
    };
  };
  for (let i = 0; i < blocks; i++) {
    const a = 2 * Math.PI * i / blocks, panel = atBearing(a);
    const cluster = .5 + .32 * Math.sin(a * 9) + .18 * Math.sin(a * 23);
    for (let row = 0; row < 2; row++) {
      // Low freight sheds and silos break up the lights of the offices inland.
      const shed = !row && (i % 5 < 3 || cluster < .38);
      const u = span * (row * .5 - .6), w = span * ((shed ? .89 : .54) + .44 * random());
      const height = shed ? 36 + 44 * random() : (row ? 58 : 31) + cluster * (row ? 285 : 119) * (.26 + .74 * random());
      const h = row ? Math.max(height, (inlandFloors[i - 103] ?? 0) * 10) : height;
      const d = row * 245 + 75 + 50 * random();
      const tone = .003 + .009 * random() + .011 * row;
      const tag = shed ? 0 : i + 1 + row * lamps;
      const front = [tone * .91, tone * .84, tone * 2.42];
      const side = row ? [.008, .007, .028] : dark;
      panel(u, -6, d, w, h, 0, front, tag);
      panel(u, -6, d, 0, h, 68, side, tag);
      panel(u + w, -6, d, 0, h, 68, side, tag);
      if (shed) {
        const rise = i % 3 ? 11 : 0;
        panel(u, h - 6, d, w / 2, 4, 0, steel, 0, rise, 0);
        panel(u + w / 2, h - 6, d, w / 2, 4 + rise, 0, steel, 0, -rise, 0);
        panel(u + w * .05, h - 23, d - 2, w * .9, 8, 0, dark, i + 1000);
      } else {
        panel(u + w * .18, h - 6, d + 8, w * .56, 10, 0, side);
        if (h > 180) {
          panel(u + 3, h - 6, d, 3, 21, 0, side);
          panel(u + 2, h + 15, d, 5, 4, 0, beacon);
        }
      }
    }
    if (i % 17 === 5 || i % 17 === 7) {
      // Paired legs, projecting boom, diagonal stays and the warning light at its tip.
      for (const side of [-1, 1]) {
        panel(side * 39, 0, 15, -side * 23, 18, 0, steel, 0, 99);
        panel(0, 148, 16, side * 84, 3, 0, dark, 0, -46);
      }
      panel(-17, 101, 15, 17, 5, 0, steel, 0, 48);
      panel(17, 101, 15, -17, 5, 0, steel, 0, 48);
      panel(-85, 98, 14, 238, 8, 0, steel);
      panel(-78, 101, 13, 204, 2, 0, sodium);
      panel(-83, 84, 14, 35, 15, 0, steel);
      panel(98, 53, 14, 2, 45, 0, dark);
      panel(148, 106, 14, 6, 5, 0, beacon);
    } else if (i % 31 === 9 || i % 31 === 10) {
      // Alternating safety paint, a shadowed side and a red obstruction lamp.
      const h = i % 31 === 9 ? 218 : 166;
      for (let j = 0; j < 7; j++) panel(-8, j * h / 7, 46, 16, h / 7, 0, j % 2 ? concrete : oxide);
      panel(-8, 0, 45, 5, h, 0, steel);
      panel(-12, h - 8, 43, 24, 4, 0, steel);
      panel(-3, h, 44, 6, 5, 0, beacon);
    }
    panel(-span * .55, -36, 0, span * 1.1, 49, 0, dark);
  }
  for (let i = 0; i < lamps; i++) {
    const panel = atBearing(2 * Math.PI * i / lamps);
    panel(-5, 12, -1, 10, 7, 0, i % 4 ? [4, 1.4, .23] : [.45, 1.45, 4]);
  }
  const isRoad = (points: typeof poses): points is readonly PeriodCityPose[] =>
    !!points.length && ['p','width','heading','y'].every(k => k in points[0]!);
  let quays: THREE.Vector4[] = [];
  if (isRoad(poses)) {
    const batch = { vertices, indices, colors, face };
    quays = portCranes(batch, poses, revision);
    openingBasin(batch);
    customsSkyline(batch);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('bay', new THREE.Float32BufferAttribute(face, 3));
  geometry.setAttribute('light', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const { truss, platform, fender } = PIER_LIGHTS;
  const material = new THREE.ShaderMaterial({
    name: 'Yokohama far shore', side: THREE.DoubleSide, fog: false, toneMapped: false,
    vertexShader: /* glsl */ `
      attribute vec3 bay, light;
      varying vec3 wall, base;
      varying float rangeMetres;
      void main() {
        wall = bay;
        base = light;
        vec3 ray = position - cameraPosition;
        float dist = length(ray);
        rangeMetres = dist;
        float radius = 505. + .008 * dist;
        if (bay.z < 0.) {
          // The working port has true depth at the quay. Continue the distant cranes
          // into the haze beyond the city chunks, still in front of the far shore.
          float beyond = max(0., dist - 320.);
          radius = min(dist, 320.) + 180. * beyond / (180. + beyond);
          base = mix(base, vec3(.011,.017,.029), .95 * smoothstep(155., 820., dist));
        }
        vec3 projected = cameraPosition + ray * (radius / max(.001, dist));
        gl_Position = projectionMatrix * viewMatrix * vec4(projected, 1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 wall, base;
      varying float rangeMetres;
      float unitHash(vec3 p) {
        vec3 v = fract(p * .1031);
        v += dot(v, v.yzx + 33.33);
        return fract((v.x + v.y) * v.z);
      }
      float dockNoise(vec2 p) {
        vec2 f = fract(p);
        f = f*f*(3.-2.*f);
        vec3 i = vec3(floor(p),1.);
        return mix(mix(unitHash(i),unitHash(i + vec3(1.,0.,0.)),f.x),
          mix(unitHash(i + vec3(0.,1.,0.)),unitHash(i + vec3(1.,1.,0.)),f.x),f.y);
      }
      // Integral of a train of rectangular windows. Taking the difference at
      // the pixel edges preserves coverage even for a subpixel mullion.
      vec2 coverage(vec2 p, vec2 width) {
        return floor(p) * width + clamp(fract(p) - .5 + .5 * width, vec2(0.), width);
      }
      vec2 windows(vec2 p, vec2 width) {
        vec2 footprint = max(vec2(.002), fwidth(p));
        return (coverage(p + footprint * .5, width) - coverage(p - footprint * .5, width)) / footprint;
      }
      ${OFFICE_NIGHT}
      vec3 quayEquipment() {
        // Four service racks. From across the channel the water tank's
        // stand, paired coolers and the mast resolve to a few pixels.
        float rack = floor((-wall.z-7.)*16.+.5);
        vec2 p = wall.xy;
        vec2 fw = max(vec2(.001),fwidth(p));
        float cap = 2.86 + rack*.53;
        float u = abs(p.x-.235);
        float legs = officeStrip((p.x-.126)*9.2+.5,.21,fw.x*9.2);
        float vent = officeStrip(p.y*2.6,.58,fw.y*2.6);
        float pipe = max(.006,.41*fw.x);
        if (p.y < .33) return base*2.;
        if (rack < 1.5) {
          if (u < .126 && p.y < cap && p.y > 1.42)
            return base*(1.9 + 4.*step(cap-.24,p.y) + 2.7*(1.-smoothstep(.005,.12,u)));
          if (u < .128 && p.y <= 1.42 && (legs > .29 || p.y > 1.23)) return base;
        } else if (p.y < cap*.64 && abs(u-.086) < .077) {
          return base*(1.7 + 1.53*vent + 4.*step(cap*.64-.21,p.y));
        }
        if (p.x > .48 && p.x < .91 && p.y < .9 + .32*rack) return base*(.81 + 1.3*vent);
        if (rack == 1. || rack == 3.) {
          float pole = abs(p.x-.71);
          if (pole < pipe || (pole < .047 && abs(p.y-3.73) < .13)) return base;
        }
        if (p.y > .68 || p.y < .52) discard;
        return base;
      }
      vec3 roofPlant() {
        vec2 p = wall.xy;
        // The twelve customs blocks have one of four heights. Offset
        // the plant to meet the mast and leave daylight below the tank.
        float machine = floor((-wall.z-8.)*8.+.5);
        vec2 fw = max(vec2(.001),fwidth(p));
        // Piping along the roof edge against the sky, three steel legs,
        // a raised tank with return lip and the slatted lift motor room.
        float screen = machine > 1.5 ? .41 : .63;
        bool plant = p.x > screen && p.x < .883;
        bool tank = p.x > .086 && p.x < .309;
        float ribs = officeStrip(p.y*5.,.54,fw.y*5.);
        float legs = officeStrip((p.x-.086)*13.5,.25,fw.x*13.5);
        // Merge unresolved legs into a dark support below the tank.
        legs = mix(legs,1.,smoothstep(.031,.064,fw.x));
        float lid = .65 + .071*machine;
        if (plant) return base * (.74 + .45*ribs);
        if (tank && p.y < lid && (p.y > .41*lid || legs > .39)) {
          return base * (1.1 + .85*step(.41*lid,p.y) - .64*step(lid-.095,p.y));
        }
        if (p.y > .13) discard;
        return base;
      }
      vec3 shoreOffice() {
        // A single building wraps its corners. Its returns have their own
        // rooms, while each floor shares the same lights and floor plate.
        float id = floor(.125-wall.z);
        float side = step(.125,-wall.z-id);
        float plane = id + .25 * side;
        float inland = step(400.,id);
        vec2 cell = floor(wall.xy);
        float building = unitHash(vec3(id,0.,3.));
        float concrete = step(.56,building);
        float vertical = step(.78,building);
        float floorLight = unitHash(vec3(cell.y,id,17.));
        float suite = unitHash(vec3(floor(cell.x / 2.),cell.y,plane));
        float room = unitHash(vec3(cell,plane));
        float weathering = unitHash(vec3(plane,cell.x,36.));

        // Broad bands of tinted glass on offices, narrow paired windows
        // between cast piers on the older customs buildings.
        vec2 size = vec2(.77-.26*concrete,.49-.11*concrete+.17*vertical) * (1.-.18*inland);
        vec2 pane = windows(wall.xy, size);
        float frame = windows(wall.xy*vec2(2.+concrete,1.),vec2(.84,1.)).x;
        float slab = windows(wall.xy,vec2(.94,.88)).y;
        float lintel = windows(wall.xy-vec2(0.,.5*(1.-size.y)),vec2(1.,.095)).y;
        float sky = smoothstep(1.,18.,wall.y);
        vec3 wallTint = mix(vec3(.70,.79,1.),vec3(1.47,1.08,.78),concrete);
        vec3 paint = base * wallTint * (.58+.47*slab+.36*lintel) * (.67+.49*weathering);
        paint *= .63+.56*sky;
        vec3 glass = vec3(.002,.004,.012)+vec3(.009,.016,.037)*sky*weathering;
        glass *= 1.-.61*side;
        paint = mix(paint,glass,pane.x*pane.y);

        // Venetian blinds stop at a different height per room. Sample with
        // the *unshifted* footprint so that two adjacent rooms with different
        // blinds don't make one another blur as the player passes.
        float stop = .29 * room * room;
        float dy = max(.002,fwidth(wall.y));
        float ceiling = 1.-smoothstep(-dy*.5,dy*.5,fract(wall.y)-.5-.5*size.y+stop);
        float open = smoothstep(.45,.62,.32*floorLight+.46*suite+.22*room-.056*inland);
        float light = open*(.15+1.37*room) + .036*floorLight;
        vec3 tungsten = mix(vec3(1.84,.70,.14),vec3(1.41,.88,.45),weathering);
        // The front row reflects sodium dock lights. On the frosted glass
        // of the offices behind it the fluorescent green cast survives.
        float fluorescent = smoothstep(.55,.82,.58*floorLight+.24*building+.18*suite);
        // Behind the tinted glass, the inland offices read as warm points.
        fluorescent *= 1. - .23*inland;
        vec3 bulb = mix(tungsten,vec3(.57,.99,1.19),fluorescent);
        float interior = pane.x*pane.y*(.34+.66*frame)*(.29+.71*ceiling);
        vec3 emission = bulb*light*(interior+.029*pane.y+.014*lintel)*(1.-.24*side);
        vec2 fw = max(vec2(.002),fwidth(wall.xy));
        offices(wall.xy,fw,building,floorLight,suite,room,size.y,pane.x*pane.y,paint,emission);
        // The two industrial quays mix ribbed precast, strip glazing
        // and bronze spandrels. Keep the frame pitch locked to the bays.
        if (id < 130.) {
          // Stagger the inland lots behind a separately built wharf.
          float style = (id >= 50. && id < 79.) ? mod(3.*id,7.)/7. : unitHash(vec3(id,52.,9.));
          float rib = officeStrip(wall.x+.5,.23,fw.x);
          float band = officeStrip(wall.y+.5,.33,fw.y);
          float fascia = officeStrip(wall.y+.38,.057,fw.y);
          float level = .36+.64*sky;
          if (style < .34) {
            paint = mix(paint,vec3(.115,.112,.135)*level*(1.-.39*side),rib);
            emission *= 1.-.65*rib;
            emission *= vec3(.8,1.,1.21);
          } else if (style < .68) {
            paint = mix(paint,vec3(.078,.053,.046)*level,band);
            paint += vec3(.057,.041,.033)*fascia;
            emission *= vec3(.87,1.01,1.25);
          } else {
            paint *= vec3(.61,.83,1.14);
            emission *= .38 + .88*smoothstep(.35,.84,floorLight);
          }
          // Dark mechanical floors and a pool of light from the quay.
          float service = (1.-smoothstep(.27,.43,abs(wall.y-4.5)))*step(.64,style);
          emission *= 1.-.95*service;
          paint += vec3(.101,.042,.009)*(1.-side*.8)*exp(-.56*abs(wall.y-1.));
        }
        // Integrate entire suites to floor and building means as they
        // recede. A distant room cannot blink out on a subpixel pan.
        float blurred = smoothstep(.53,1.39,max(fw.x,fw.y));
        emission = mix(emission,vec3(1.,.72,.49)*(.131+.173*floorLight)*pane.x*pane.y,blurred);
        paint += emission;
        // Leave a progressively cooler, dimmer third line of towers in the
        // haze. Keep the closest two rows distinct across the opening bend.
        float haze = smoothstep(128.,580.+145.*inland,rangeMetres);
        vec3 air = mix(vec3(.062,.038,.041),vec3(.021,.032,.067),sky);
        return mix(paint,air,.64*haze);
      }
      void main() {
        vec3 paint = base;
        if (wall.z < -9.) {
          paint = shoreOffice();
        } else if (wall.z < -7.5) {
          paint = roofPlant();
        } else if (wall.z < -6.5) {
          paint = quayEquipment();
        } else if (wall.z < -5.5) {
          // East pier only. The six-metre bays here are closer together
          // than the deep-water quay. Keep the runoff below each fixture.
          const float pitch = ${fender.pitch.toFixed(2)};
          float offset = mod(wall.x - (${fender.centre}) + .5 * pitch, pitch) - .5 * pitch;
          vec2 delta = vec2(offset, (wall.y - 2.32) * .65);
          float runoff = dockNoise(wall.xy * vec2(3.21,.29));
          float rim = smoothstep(-2.26,.72,wall.y+.39*runoff);
          paint *= .36 + .5*rim;
          paint += vec3(.47,.129,.025) * (.51 + .73*runoff) * rim / (1. + 1.4*dot(delta,delta));
        } else if (wall.z < -4.5) {
          // The underside of the boom is lit every fourth panel. Pool
          // this light on the flanges and fall back to cool steel between
          // the lamps. The two lower floods graze the legs and stairway.
          const float pitch = ${truss.pitch.toFixed(6)};
          float along = wall.x - (${truss.start.toFixed(2)});
          vec2 upper = vec2(mod(along + pitch,4.*pitch) - 2.*pitch,wall.y - ${truss.y});
          vec2 lower = vec2(abs(wall.x) - ${platform.x},wall.y - ${platform.y});
          float work = 1. / (1. + .52 * dot(upper,upper)) + 1. / (1. + .34 * dot(lower,lower));
          paint *= .27 + 2.81*work;
          paint += vec3(.005,.006,.014) + vec3(.315,.093,.015) * work * work;
        } else if (wall.z < -3.5) {
          // Pier fenders break up the reflection of the lights above the coping.
          float gap = abs(fract(wall.x / 10. + .5) - .5);
          float glow = max(0., 1. - length(vec2(gap * 2.1,wall.y * .21)));
          paint += vec3(.22,.067,.012) * glow * glow;
          paint *= .36 + .64 * smoothstep(.046,.066,abs(gap-.29));
        } else if (wall.z < -2.5) {
          // Staggered welds around the sheer, rust runs below the scuppers,
          // faded antifouling paint and deeper shade at the waterline.
          vec2 sheet = wall.xy / vec2(5.8,1.93);
          sheet.x += .5 * mod(floor(sheet.y),2.);
          vec2 seam = windows(sheet, vec2(.988,.971));
          float plate = unitHash(vec3(floor(sheet),7.));
          float wash = dockNoise(wall.xy * vec2(1.3,.119));
          float rust = dockNoise(wall.xy * vec2(6.1,.36));
          float run = smoothstep(.48,.79, .53*wash + .47*rust);
          float water = smoothstep(-2.4, 1.76, wall.y + wash);
          float drip = clamp(.42 + .085 * wall.y, .1, 1.);
          paint *= (.39 + .71 * water) * (.68 + .44 * plate) * (.64 + .36 * seam.x * seam.y);
          paint = mix(paint, vec3(.054,.024,.012), run * drip * .73);
          float pool = max(0.,1. - length(vec2(2. * fract((wall.x+50.)/12.) - 1., (wall.y-7.8)/6.)));
          paint += vec3(.121,.06,.018) * pool * pool * (.57 + .51 * wash);
          paint *= 1. - .49 * smoothstep(7.44,7.89,wall.y);
        } else if (wall.z < -1.5) {
          // Fluted steel panels and locking posts. Use metres for the
          // weathering so adjacent containers never share a texture stamp.
          vec2 cell = vec2(wall.x/12.4+.5,(wall.y-8.3)/2.72);
          vec2 p = fract(cell);
          float ribs = wall.x * 2.4;
          float detail = 1. - smoothstep(.21,.7,fwidth(ribs));
          float stain = dockNoise(wall.xy * vec2(1.32,.45));
          float wear = smoothstep(.48,.86,stain) * (.44 + .56 * p.y);
          vec2 inner = windows(cell, vec2(.957,.88));
          paint = mix(paint, vec3(.073,.045,.028), wear * .85);
          paint *= (.57 + .55 * inner.x * inner.y) * (1. + detail * .45 * sin(6.2831853*ribs));
          paint *= .42 + .64 * smoothstep(.04,.49,p.y);
          paint += vec3(.056,.037,.022) * (1. - inner.y) * smoothstep(.75,.92,p.y);
          vec2 mark = windows(cell + vec2(.316,-.18), vec2(.15,.194));
          paint += vec3(.105,.09,.07) * mark.x * mark.y * (.53 + .7 * stain);
        } else if (wall.z < -1.125) {
          // Hooded lenses above painted steel standards. Run the two
          // crossed faces right to the deck at the original lamp station.
          vec2 p = vec2(abs(wall.x),wall.y);
          float post = max(.071,.44*fwidth(wall.x));
          if (p.y < .12 && p.x < .36) paint = vec3(.135,.078,.053);
          else if (p.y < .44 && p.x < .267) paint = base*1.62;
          else if (p.y < .54 && p.x < .31) paint = base*.19;
          else if (p.x < post) paint = base*(.014 + .12*exp(-2.7*p.y));
          else discard;
        } else if (wall.z > 0.) {
          // At the horizon the lit suites shrink into individual points.
          // Keep a stable mean as the entire grid falls below pixel size.
          float id = floor(wall.z+.5);
          float shed = step(999., id);
          float building = unitHash(vec3(id,1.,2.));
          vec2 uv = wall.xy * vec2(.93+.49*building,.92+.56*building);
          vec2 cell = floor(uv);
          float suite = unitHash(vec3(cell,id));
          float floorLight = unitHash(vec3(cell.y,id,1.));
          vec2 pane = windows(uv,vec2(.52+.15*building,.39));
          vec2 footprint = fwidth(uv);
          float unresolved = smoothstep(.48,1.37,max(footprint.x,footprint.y));
          float lit = smoothstep(.50,.75,.3*floorLight+.7*suite+.16*shed);
          lit = mix(lit,.28+.22*shed,unresolved);
          vec3 tint = mix(vec3(1.28,.64,.25),vec3(.43,.69,.87),smoothstep(.47,.78,.78*building+.22*floorLight));
          paint += tint * pane.x * mix(pane.y,.69,shed) * lit;
          // A low layer of reflected amber light along the bay, with the
          // upper floors receding into cooler air. Leave dock lamps alone.
          float height = smoothstep(1.,19.,wall.y);
          vec3 vapour = mix(vec3(.079,.038,.039),vec3(.034,.047,.093),height);
          paint = mix(paint,vapour, .26 + .22 * smoothstep(2100.,5400.,rangeMetres));
        }
        gl_FragColor = vec4(paint, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = material.name;
  mesh.frustumCulled = false;
  return { mesh, x, z, radius, quays };
}
