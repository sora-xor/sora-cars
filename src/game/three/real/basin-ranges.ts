import * as THREE from 'three';
import { seeded } from '../period-city/layout';
import { realLight } from './light-state';
import { STANDS_GLSL, woodlandUniforms } from './nature-stands';
import { RANGE_CANOPY_GLSL, realCanopyTile, realTerrainUniforms } from './nature-terrain';

export type Basin = 'kasuga' | 'aizu' | 'daiya';

// World-space centres of the three basins. Bearings run from east through
// north. The shoulder of Kasuga drops into the notch over Sarusawa pond.
const centres = {
  kasuga: [-1100, 86, 0],
  aizu: [-680, 230, -1220],
  daiya: [100, 1050, -740],
} as const;

function rise(basin: Basin, a: number, layer: number) {
  const peak = (bearing: number, span: number) =>
    Math.max(0, 1 - Math.abs(2 * Math.sin(.5 * (a - bearing))) / span);
  const phase = a + layer * 2.36;
  const spur = .016 * Math.sin(phase * 7) + .009 * Math.sin(phase * 15)
    + .004 * Math.sin(phase * 43) + .002 * Math.sin(phase * 85);
  if (basin === 'kasuga') {
    const east = THREE.MathUtils.smoothstep(Math.cos(a), -.12, .67);
    const profile = layer === 0 ? .112 + .139 * peak(.16, .48) + .04 * peak(-.58, .28)
      : layer === 1 ? .085 + .106 * peak(.29, .47) + .049 * peak(-.48, .44)
      : .064 + .069 * peak(.5, .47) + .066 * peak(-.36, .45);
    return (.063 + spur) * (1 - east) + (profile + spur) * east;
  }
  if (basin === 'aizu') {
    // The southern forest and the northern range seen over the castle moat.
    return .104 - .031 * layer + .064 * peak(1.27 + .28 * layer, .53)
      + .11 * peak(-1.69 - .22 * layer, .82) + 1.07 * spur;
  }
  // Leave a saddle at the head of the gorge and the mapped cone of
  // Nantai clear. The eastern wall climbs above the lower hairpins.
  return .159 - .049 * layer + .126 * peak(.38 + layer * .31, .75)
    + .093 * peak(-2.7 + .3 * layer, .63) + 1.6 * spur;
}

/** Three folded slopes beyond the elevation survey. Their feet and crowns
 * have different radii, so the painted folds have parallax on the climb.
 * Only clip depth is compressed, into the last few metres of the far shell.
 * One indexed draw, no additional texture downloads or per-frame rebuild. */
export function basinRanges(basin: Basin, autumn: boolean) {
  const [cx, cy, cz] = centres[basin], rand = seeded(19861109);
  const position: number[] = [], ink: number[] = [], indices: number[] = [];
  const profiles: number[] = [], arcs: number[] = [];
  const segments = 2560, rows = 3;
  const point = (i: number, out: THREE.Vector3) => out.fromArray(position, 3 * i);
  const climb = new THREE.Vector3(), across = new THREE.Vector3(), temp = new THREE.Vector3();
  for (let layer = 0; layer < 3; layer++) {
    const radius = [13000, 9300, 6600][layer]!;
    const start = position.length / 3;
    for (let i = 0; i < segments; i++) {
      const a = 2 * Math.PI * i / segments, phase = a + layer * 3.7;
      const h = radius * rise(basin, a, layer) + (rand() - .5) * 8;
      const fold = .019 * Math.sin(phase * 23) + .012 * Math.sin(phase * 71) + .005 * Math.sin(phase * 163);
      const r = radius * (1 + .056 * Math.sin(phase * 5) + fold);
      for (let j = 0; j < rows; j++) {
        const t = j / (rows - 1), d = r - radius * (1 - t) * (.18 + 2 * fold);
        position.push(cx - Math.cos(a) * d, cy - 180 + t * (h + 180), cz + Math.sin(a) * d);
        // Carry the unfolded coordinates of the crest down the face.
        // Projecting texture along XZ stretches the pigment on steep rock.
        ink.push(layer, t, Math.cos(a) * radius, Math.sin(a) * radius);
        arcs.push(a * radius);
        if (!j) continue;
        const p = start + i * rows + j, q = p + rows;
        indices.push(p - 1, p, q, q, q - 1, p - 1);
      }
    }
    // Measure the aspect of a spur over several crowns. A face normal
    // from the narrow triangles would turn treetop jitter into stripes.
    // The last component is the vertical distance to the local crest.
    for (let i = 0; i < segments; i++) {
      const foot = start + i * rows, top = foot + rows - 1;
      point(top, climb).sub(point(foot, temp));
      const next = start + ((i + 3) % segments) * rows;
      const prev = start + ((i + segments - 3) % segments) * rows;
      for (let j = 0; j < rows; j++) {
        point(next + j, across).sub(point(prev + j, temp));
        temp.crossVectors(climb, across).normalize();
        profiles.push(temp.x, temp.y, temp.z, position[top * 3 + 1]! - position[(foot + j) * 3 + 1]!);
      }
    }
    // Close the strip with identical world vertices at the far end of
    // the arc. Interpolation back to zero would squash a whole forest
    // into the final twenty metres of the ridge.
    for (let j = start; j < start + rows; j++) {
      position.push(...position.slice(j * 3, j * 3 + 3));
      ink.push(...ink.slice(j * 4, j * 4 + 4));
      profiles.push(...profiles.slice(j * 4, j * 4 + 4));
      arcs.push(2 * Math.PI * radius);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('ink', new THREE.Float32BufferAttribute(ink, 4));
  geometry.setAttribute('profile', new THREE.Float32BufferAttribute(profiles, 4));
  geometry.setAttribute('arc', new THREE.Float32BufferAttribute(arcs, 1));
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    name: 'Basin ranges', side: THREE.DoubleSide, fog: false, toneMapped: false,
    uniforms: { ...woodlandUniforms(), daylight: { value: .5 }, autumn: { value: autumn ? 1 : 0 }, aizu: { value: basin === 'aizu' },
      natureRangeMap: { value: realCanopyTile(autumn) }, natureCanopyRelief: realTerrainUniforms.natureCanopyRelief,
      rangeKey: { value: realLight.key.direction }, rangeCloud: { get value() { return realLight.cloud; } } },
    vertexShader: /* glsl */ `
      attribute vec4 ink;
      attribute vec4 profile;
      attribute float arc;
      varying float courseArc;
      varying vec4 slope;
      varying vec4 crest;
      varying vec3 world;
      void main() {
        slope = ink;
        courseArc = arc;
        crest = profile;
        world = position;
        vec4 clip = projectionMatrix * viewMatrix * vec4(position, 1.);
        vec4 band = projectionMatrix * vec4(0., 0., -595. + 2.8 * ink.x, 1.);
        clip.z = clip.w * band.z / band.w;
        gl_Position = clip;
      }`,
    fragmentShader: /* glsl */ `
      uniform float daylight, autumn;
      uniform bool aizu;
      uniform vec3 rangeKey;
      uniform float rangeCloud;
      ${RANGE_CANOPY_GLSL}
      ${STANDS_GLSL}
      varying float courseArc;
      varying vec4 slope;
      varying vec4 crest;
      varying vec3 world;
      float grain(vec2 p) {
        vec3 v = fract(p.xyx * vec3(.1031,.103,.0973));
        v += dot(v,v.yzx + 33.33);
        return fract((v.x + v.y) * v.z);
      }
      float stipple(vec2 uv) {
        vec2 p = floor(uv), w = fract(uv);
        w = w * w * (3. - 2. * w);
        return mix(mix(grain(p), grain(p + vec2(1,0)), w.x),
                   mix(grain(p + vec2(0,1)), grain(p + 1.), w.x), w.y);
      }
      void main() {
        float nearHill = .5 * slope.x, sun = smoothstep(.29, .95, daylight);
        vec2 axis = normalize(slope.zw), along = vec2(-axis.y,axis.x);
        vec2 p = slope.zw + (axis * 1.35 - along * .58) * world.y;
        float bough = stipple(p / 54.) * .57 + stipple(p / 23.) * .43;
        float relief = natureRangeContrast(p, dFdx(p), dFdy(p));
        // Measure each crest in metres. Keep the same physical tree height
        // around the low Kasuga saddle as on the steep slopes above Daiya.
        float pixel = max(length(dFdx(p)), length(dFdy(p)));
        vec4 site = forestSite(world);
        vec2 forestFace = vec2(courseArc, world.y) + forestShift(site);
        vec3 crowns = forestSample(forestFace,dFdx(forestFace),dFdy(forestFace));
        float width = fwidth(courseArc);
        float resolved = 1. - smoothstep(6., 21., width);
        if (crest.w < 26.) {
          float below = forestCrest(courseArc, width * .67, slope.x, site, 21. - crest.w, crowns);
          if (mix(crest.w - 6., below + 1.7 * relief, resolved) < 0.) discard;
        }
        bough = clamp(bough + relief * .42 * nearHill, 0., 1.);
        float grove = stipple(p / 193. + bough * .47);
        float lit = smoothstep(.27,.78, grove * .56 + bough * .44);
        vec3 cool = mix(vec3(.039,.041,.053), vec3(.012,.016,.021), nearHill);
        vec3 shadow = mix(vec3(.019,.02,.036), vec3(.003,.005,.009), nearHill);
        vec3 land = mix(shadow, cool, sun) * (.85 + .25 * lit + .22 * (bough - .4));
        land *= 1. + relief * .51 * nearHill;
        // Low light reaches exposed faces first. Cloud softens the cast
        // across the spur but leaves the layer of mist below it alone.
        float incidence = dot(normalize(crest.xyz), rangeKey);
        float face = smoothstep(-.21, .55, incidence + .14 * (bough - .5));
        float exposed = smoothstep(.22, .9, slope.y + .16 * (grove - .5));
        float direct = sun * (1. - .81 * rangeCloud) * (.47 + .53 * nearHill);
        vec3 aspect = mix(vec3(.66, .79, .93), vec3(1.63, 1.32, 1.08), face * exposed);
        land *= mix(vec3(1.), aspect, direct);
        // Warm light on the high spurs. Break up the edge into small stands
        // of maple, with fine blue mist pooling between the foothills.
        float edge = smoothstep(.56,1.,slope.y) * smoothstep(.44,.86,lit);
        land += mix(vec3(.006,.014,.012), vec3(.025,.008,.005), autumn)
              * edge * (.18 + .82 * sun) * smoothstep(.28,.77,bough) * (.48 + .78 * face);
        float mist = 1. - smoothstep(.12,.84,slope.y + .11 * (grove - .5));
        float veil = stipple((slope.zw + axis * world.y * 7.) / 475.);
        land += vec3(.026,.023,.026) * mist * (.32 + .68 * sun) * (.7 + .75 * veil);
        // Aizu's distant blue slopes catch the last light long after the
        // nearer, wooded foothills have fallen into shade.
        if (aizu) land += vec3(.013,.013,.025) * (.46 + .54 * lit)
          * (1. - .84 * nearHill) * smoothstep(.12, .53, daylight);
        float tangentSun = dot(rangeKey.xz,along);
        float range = length(world - cameraPosition);
        land = forestLight(land, crowns, tangentSun, face * sun, autumn, grove, range, mist, site,world);
        // Air between the viewer and the back wall of the basin. Keep the
        // spurs in front in silhouette even through breaks in the cloud.
        land += min(forestAir, vec3(.32)) * vec3(.056,.067,.085)
          * (1. - .79 * nearHill) * (.47 + .53 * sun);
        // As the afterglow retreats under the clouds the high forest
        // loses its warm reflected light before the town lights appear.
        if (aizu) {
          float evening = 1. - smoothstep(.38,.66,daylight);
          vec3 blue = vec3(.71,.80,.99) * dot(land,vec3(.2126,.7152,.0722));
          land = mix(land,blue,evening * .38) * (1. - .29 * evening);
        }
        // Keep window lights low on the settled side of the Aizu basin.
        // The higher forest contours and other ridges stay unlit. Thin
        // lights fade into a broader patch of radiance as they recede.
        if (aizu && slope.x > .5 && world.y < 465. && daylight < .65) {
          vec2 uv = p / 34.;
          vec2 cell = floor(uv);
          float window = grain(cell + 8.);
          float ridge = world.y + 13. * sin(.007 * p.x + .011 * p.y);
          float houses = (1. - smoothstep(12.,63.,abs(ridge - 347.)))
            * smoothstep(.29,.58,grove) * step(.43,window);
          vec2 delta = fract(uv) - .5;
          float blur = 1. + .016 * pixel * pixel;
          land += mix(vec3(.35,.4,.57),vec3(1.,.43,.095),window) * houses
               * exp(-41. * dot(delta,delta) / blur) * (1. - smoothstep(.15, .65, daylight)) / blur;
        }
        gl_FragColor = vec4(land, 1.);
      }`,
  });
  const ranges = new THREE.Mesh(geometry, material);
  ranges.name = 'Basin ranges ' + basin;
  ranges.frustumCulled = false;
  return ranges;
}
