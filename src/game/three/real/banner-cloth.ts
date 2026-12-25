import * as THREE from 'three';
import type { RealShader } from './city';

/**
 * Subdivide the city's rectangular prints once, before the flag batch is
 * uploaded. A single pennant may have three atlas strips (top, crest, hem).
 * Give their shared edges identical cloth coordinates even where the print
 * jumps from the end of the atlas cell back to its middle.
 */
export function prepareBannerCloth(geometry: THREE.BufferGeometry): void {
  const p = geometry.getAttribute('position'), n = geometry.getAttribute('normal');
  const c = geometry.getAttribute('color'), uv = geometry.getAttribute('uv');
  const pos: number[] = [], normal: number[] = [], color: number[] = [], print: number[] = [];
  const cloth: number[] = [], indices: number[] = [];
  const match = (a: number, b: number) =>
    p.getX(a) === p.getX(b) && p.getY(a) === p.getY(b) && p.getZ(a) === p.getZ(b);
  for (let first = 0; first < p.count;) {
    let end = first + 4;
    while (end < p.count && match(end - 1, end) && match(end - 2, end + 1)) end += 4;
    const y0 = p.getY(first), height = p.getY(end - 1) - y0;
    const x0 = p.getX(first), z0 = p.getZ(first);
    const dx = p.getX(first + 1) - x0, dz = p.getZ(first + 1) - z0, width = Math.hypot(dx, dz);
    const phase = c.getX(first), hanging = c.getY(first), tie = c.getZ(first);
    const span = tie > 1.5, wall = hanging > .95;
    const twoBars = wall || (end === first + 4 && hanging > .4 && hanging < .75);
    const cols = span ? 24 : 7;
    for (let k = first; k < end; k += 4) {
      const bottom = p.getY(k), top = p.getY(k + 3);
      const rows = span ? 4 : Math.max(2, Math.round(9 * (top - bottom) / height));
      const u0 = uv.getX(k), du = uv.getX(k + 1) - u0, v0 = uv.getY(k), dv = uv.getY(k + 3) - v0;
      const forward = geometry.index!.getX(k / 4 * 6 + 1) === k + 1;
      for (let j = 0; j <= rows; j++) {
        const f = j / rows, y = bottom + (top - bottom) * f, v = (y - y0) / height;
        // Horizontal battens hold both edges on lamps and building fronts.
        // A shop flag's free bottom corner catches the most wind.
        const drop = twoBars ? 4 * v * (1 - v) : (1 - v) * (1 + .6 * v);
        for (let i = 0; i <= cols; i++) {
          const u = i / cols, a = pos.length / 3;
          const free = wall ? 1 : tie > .5 ? 1 - u : u;
          const travel = span ? .15 * 4 * u * (1 - u)
            : drop * free * (wall ? .044 : Math.min(.155, width * .24) * (1 - .46 * hanging));
          pos.push(x0 + u * dx, y, z0 + u * dz);
          normal.push(n.getX(k), n.getY(k), n.getZ(k));
          color.push(phase, hanging, tie);
          print.push(u0 + u * du, v0 + f * dv);
          cloth.push(u, v, width, travel);
          if (i === cols || j === rows) continue;
          const d = a + cols + 1;
          if (forward) indices.push(a, a + 1, d + 1, a, d + 1, d);
          else indices.push(a, d + 1, a + 1, a, d, d + 1);
        }
      }
    }
    first = end;
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(print, 2));
  geometry.setAttribute('cityCloth', new THREE.Float32BufferAttribute(cloth, 4));
  geometry.setIndex(indices);
  // A street banner can bow 15 cm in the wind and sag 16.8 cm at once.
  geometry.boundingBox?.expandByScalar(.17);
  if (geometry.boundingSphere) geometry.boundingSphere.radius += .23;
}

/** The attachment weights and the race clock drive both the shape and
 * the lighting. All strips use the same phase, including on a replay seek. */
export function bannerClothShader(shader: RealShader): void {
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', /* glsl */ `
      attribute vec3 color;
      attribute vec4 cityCloth;
      uniform float cityTime;
      varying vec4 vCloth;
      varying float vLampCloth;
      void main() {`)
    .replace('#include <beginnormal_vertex>', /* glsl */ `
      #include <beginnormal_vertex>
      bool span = color.b > 1.5;
      float u = cityCloth.x, v = cityCloth.y, travel = cityCloth.w;
      float clock = cityTime * 2.3 + color.r * 23.;
      float frequency = span ? 17. : 6.3;
      float swell = u * frequency + 2.4 * v - clock;
      float crease = u * (frequency * 2.) - 4.2 * v - 1.53 * clock;
      float wave = .71 * sin(swell) + .29 * sin(crease);
      float bend = (.71 * cos(swell) + .58 * cos(crease)) * frequency * travel / max(.1, cityCloth.z);
      vec3 tangentU = cross(vec3(0., 1., 0.), normal);
      objectNormal = normalize(normal - tangentU * bend);
      // Only the 63 cm pennants held between the two arms of a resort
      // lantern hang directly below the opal pane. Each pole is mirrored.
      vLampCloth = 0.;
      if (!span && abs(cityCloth.z - .63) < .001 && abs(color.g - .68) < .001) {
        float horizontal = .63 * (color.b > .5 ? 1. - u : u) - .448;
        float down = 2.41 - 1.94 * v;
        float inv = 1. / (.13 + down * down + horizontal * horizontal);
        vLampCloth = inv * (.49 + .18 * wave + .15 * bend);
      }
      vCloth = vec4(u, v, span ? 2. : 16., wave * min(1., travel * 15.));`)
    .replace('#include <begin_vertex>', /* glsl */ `
      #include <begin_vertex>
      transformed += normal * (travel * wave);
      if (span) transformed.y -= travel * 1.12;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', 'uniform float cityBannerGlow; varying vec4 vCloth; varying float vLampCloth;\nvoid main() {')
    .replace('#include <map_fragment>', /* glsl */ `
      vec2 printUv = vMapUv;
      float columns = vCloth.z;
      if (!gl_FrontFacing) printUv.x = (floor(printUv.x * columns) + 1. - fract(printUv.x * columns)) / columns;
      diffuseColor *= texture2D(map, printUv);
      // Double fabric along the sewn edge, fading under one pixel.
      vec2 edge = min(vCloth.xy, 1. - vCloth.xy);
      vec2 stepUv = max(fwidth(vCloth.xy), vec2(.0001));
      vec2 hem = clamp((vec2(columns < 3. ? .003 : .026, .011) - edge) / stepUv + .5, 0., 1.);
      diffuseColor.rgb *= (1. - .26 * max(hem.x, hem.y)) * (1. + .15 * vCloth.w);`)
    .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
      // The pole side is shaded. The damp hem and stitched border
      // interrupt the reflected light, including on the back face.
      vec3 transmission = vec3(1.);
      if (vLampCloth > 0.) {
        float sky = smoothstep(.02,.23,vCloth.y);
        float fibre = .9 + .1 * vCloth.w;
        transmission = vec3(.51 + .17 * sky) + vec3(1.37,.832,.46) * vLampCloth * fibre;
      }
      totalEmissiveRadiance += diffuseColor.rgb * transmission * cityBannerGlow;`);
}
