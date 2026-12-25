import * as THREE from 'three';

type Dial = { value: number };

const noise = /* glsl */ `
  float grain(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031,.103,.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float wash(vec2 p) {
    vec2 cell = floor(p), t = fract(p);
    t = t*t*(3. - 2.*t);
    return mix(mix(grain(cell),grain(cell+vec2(1.,0.)),t.x),
               mix(grain(cell+vec2(0.,1.)),grain(cell+1.),t.x),t.y);
  }`;

const vertexShader = /* glsl */ `
  varying vec2 tile;
  varying vec3 hue, world, facing;
  void main() {
    tile = uv;
    hue = color;
    facing = mat3(modelMatrix) * normal;
    vec4 v = modelMatrix * vec4(position,1.);
    world = v.xyz;
    gl_Position = projectionMatrix * viewMatrix * v;
  }`;

/** Split faces of the Daiya stone fence. Pigment sits in the chips, with a
 * thin line of reflected sky on cut edges and moss catching on the cap.
 * The painted courses' stone; the photographed ones light it (real/dressed-granite.ts). */
export const PAINTED_GRANITE = {
  glsl: /* glsl */ `
      uniform float graniteNight;
      ${noise}
      vec3 paintedGranite(vec2 tile, vec3 hue, vec3 world, vec3 facing) {
        vec2 p = world.xz + vec2(.83, -.87) * world.y;
        float fine = wash(p * 52.);
        float fleck = wash(p * 17.);
        float patina = wash(p * 3.7);
        float brush = .5 * patina + .31 * fleck + .19 * fine;
        vec2 bevel = min(tile, 1.-tile);
        float edge = min(bevel.x, bevel.y);
        float light = dot(facing,normalize(vec3(-.48,.85,.65)));
        vec3 fill = mix(vec3(.29,.28,.4),vec3(1.15,.96,.84),.51+.49*light);
        vec3 stone = hue * fill * (.071 + .82 * brush);
        stone *= .63 + .37 * smoothstep(.0,.079,edge+.046*(fleck-.5));
        stone += vec3(.049,.039,.031) * (1.-smoothstep(.0,.05,1.-tile.y)) * (.55+fine);
        float moss = smoothstep(.59,.74,brush + .10 * facing.y);
        stone = mix(stone,vec3(.117,.109,.026) * (.24+fleck) * fill, moss);
        return stone * mix(vec3(1.),vec3(.24,.24,.43),clamp(graniteNight,0.,1.));
      }`,
  call: 'paintedGranite(dgTile, vColor.rgb, dgWorld, dgFacing)',
};

/** The stone before its finish: matte and lit like the rest of the street. */
export function graniteMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, metalness: 0 });
  material.name = 'Daiya weathered granite';
  return material;
}

/** Soft, backlit columns of vapour. The centre meanders as the steam rises
 * off the water, dissolving into smaller eddies near the eaves. */
export function steamMaterial(clock: Dial) {
  const material = new THREE.ShaderMaterial({
    name: 'Hakone hot springs', uniforms: { clock }, vertexColors: true,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    vertexShader, fragmentShader: /* glsl */ `
      varying vec2 tile;
      varying vec3 hue;
      uniform float clock;
      ${noise}
      void main() {
        float h = tile.y;
        vec2 p = vec2(tile.x-.5,h);
        vec2 drift = vec2(33. * hue.g - .094 * clock, -.28 * clock);
        float billow = wash(p*3.6 + drift);
        vec2 curl = vec2(billow-.5, wash(p*5. - drift.yx)-.5);
        float veil = wash(p*8.4 + 2.*drift + curl*1.64);
        float lace = wash(p*21. + 5.*drift + curl*4.);
        float radius = .17 + .32 * sqrt(h);
        float r = abs(p.x + (.09+.43*h) * curl.x + .057*(veil-.5));
        float a = (1.-smoothstep(.0,radius,r)) * smoothstep(.0,.09,h) * (1.-smoothstep(.14,1.,h));
        a *= 1.-smoothstep(.38,.5,abs(p.x));
        a *= smoothstep(.12,.82,billow*.54 + veil*.34 + lace*.12);
        vec3 lit = mix(hue,vec3(.42,.48,.73),smoothstep(.05,.78,h));
        gl_FragColor = vec4(lit,.57*a);
      }`,
  });
  material.forceSinglePass = true;
  return material;
}
