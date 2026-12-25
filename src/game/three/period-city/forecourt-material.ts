import * as THREE from 'three';
import { ManagedTextureLoader } from '../asset-texture-loader';
import { realFrame } from '../real/frame';
import { scannedSurface } from '../surfaces';
import { decorateWorldGi } from '../world-gi';

/** Two optional sheets for all the service stations on a course. The scan
 * belongs to the same cache as the roadside concrete and is never disposed here. */
export function serviceFinish(night: THREE.IUniform<number>) {
  const mat = new THREE.MeshStandardMaterial({ name: 'Kyokko • service point', vertexColors: true });
  const availability = new THREE.Vector2();
  const sheet = (file: string, channel: 'x' | 'y') => {
    const result = new ManagedTextureLoader().loadOptional(import.meta.env.BASE_URL + 'assets/models/kyuyu/' + file + '.webp',
      () => { availability[channel] = 1; });
    result.map.colorSpace = THREE.SRGBColorSpace;
    result.map.anisotropy = 4;
    return result;
  };
  const room = sheet('office', 'x'), copy = sheet('service', 'y');
  const concrete = scannedSurface('grey_plaster_03');
  mat.userData.ready = Promise.all([room.ready, copy.ready]);
  mat.userData.warmTextures = [room.map, copy.map];
  mat.addEventListener('dispose', () => { room.map.dispose(); copy.map.dispose(); });
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      fcCopy: { value: copy.map }, fcRoom: { value: room.map }, fcScan: { value: concrete.map },
      fcReady: { value: availability }, fcNight: night, fcWet: { get value() { return realFrame.wetness; } },
    });
    shader.vertexShader = 'varying vec2 fcUv;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfcUv = uv;');
    shader.fragmentShader = declarations + shader.fragmentShader
      .replace('#include <color_fragment>', finish)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fcRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fcMetal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = fcGlow;');
  };
  mat.customProgramCacheKey = () => 'forecourt-1';
  decorateWorldGi(mat, { fill: 1, shops: .65, lamps: .82, key: 'forecourt' });
  return mat;
}

const declarations = `
varying vec2 fcUv;
uniform sampler2D fcRoom, fcCopy, fcScan;
uniform vec2 fcReady;
uniform float fcWet, fcNight;

// Filter narrow seams and stamped holes as their width falls below a pixel.
float fcLine(float d, float radius, float pixel) {
  float w = max(.0001, pixel * .5);
  return (1. - smoothstep(radius - w, radius + w, abs(d))) * min(1., radius / w);
}
float fcGrain(vec2 p) {
  return dot(texture2D(fcScan, p).rgb, vec3(.3,.57,.13));
}
float fcDistance(vec2 p, vec2 halfBox) {
  vec2 q = abs(p) - halfBox;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.);
}
// Four fittings in each of the two rows. Work in the frame of the closest
// lamp, folded about the centre aisle and halfway between the two islands.
vec2 fcLamp(vec2 p, vec2 size) {
  vec2 q = abs(p);
  return vec2(abs(q.x - size.x * .245) - size.x * .095, q.y - size.y * .15);
}
`;

const finish = `
float fcKind = floor(.5 * fcUv.x + .001);
vec2 fc = fcUv - vec2(2. * fcKind, 0.);
vec2 dx = dFdx(fc), dy = dFdy(fc), pixel = max(abs(dx) + abs(dy), vec2(.0001));
vec3 vx = -dFdx(vViewPosition), vy = -dFdy(vViewPosition);
vec3 eye = normalize(vViewPosition);
float facing = abs(dot(normalize(vNormal), eye));
float det = dx.x * dy.y - dx.y * dy.x;
vec2 slant = vec2(0.);
if (abs(det) > 1e-14) {
  vec3 across = normalize((vx * dy.y - vy * dx.y) * sign(det));
  vec3 upward = normalize((vy * dx.x - vx * dy.x) * sign(det));
  slant = -vec2(dot(eye, across), dot(eye, upward)) / max(.065, facing);
}
float fcRough = .44, fcMetal = .08;
vec3 fcGlow = vec3(0.);
vec3 tubes = vec3(.93,1.,.96) * mix(.32, 1., fcNight);
if (fcKind < 1.5) {
  vec2 size = vColor.rg;
  bool floorSlab = fcKind < .5;
  vec2 span = size * (floorSlab ? vec2(1.) : vec2(.84,.7));
  vec2 p = span * (fc - .5);
  if (floorSlab) p.y += size.y * .1;
  vec2 fw = pixel * span, fromLamp = fcLamp(p, size);
  vec2 fromPost = abs(p) - size * vec2(.25,.15);
  vec2 g = p + vColor.b * 19.;
  float grain = fcGrain(g * .32);
  float cloud = fcGrain(g.yx * .117 + .36);
  float grit = fcGrain(g * 1.81);
  if (floorSlab) {
    float a = fcDistance(fromPost, vec2(1.4,.50));
    float kiosk = fcDistance(p - vec2(-.125,.50) * size, vec2(.225,.1) * size);
    float rack = fcDistance(vec2(p.x + size.x * .42, p.y + .4 * size.y - .95), vec2(.73,.33));
    float contact = max(0., min(a, min(kiosk, rack)));
    float shade = 1. - .47 * exp(-contact * 1.7) - .37 * exp(-contact * 16.);
    float shelter = 1. - smoothstep(-1.6, 1.35, fcDistance(p, size * vec2(.42,.35)));
    vec2 pitch = size / vec2(6., 5.);
    vec2 cut = abs(fract(p / pitch + .5) - .5) * pitch;
    float joint = max(fcLine(cut.x, .008, fw.x), fcLine(cut.y, .008, fw.y));
    float spoor = abs(abs(fromPost.x) - 2.5);
    float tread = 1. - smoothstep(.043, .305, abs(spoor - .72 + .054 * sin(p.y * 1.1)));
    float oil = (1. - smoothstep(.08, .86, length((fromPost - vec2(.8,.87)) * vec2(.82,1.4))))
      * smoothstep(.12, .6, 1. - grain - .4 * cloud);
    float wet = fcWet * smoothstep(.04,.5, .86 - cloud * .63 - grain * .42 - shelter * .32);
    float aggregate = clamp(.26 * grain + .14 * cloud + .15 * grit + .044, .075, .47);
    diffuseColor.rgb = vec3(1.,.98,.91) * aggregate * shade * (1. - .62 * joint)
      * (1. - .56 * oil - .19 * tread) * (1. - .31 * shelter) * (1. - .36 * wet);
    float pool = .6 / (1. + .31 * dot(fromLamp, fromLamp)) + .4 * shelter;
    fcGlow = tubes * diffuseColor.rgb * (.12 + .65 * fcNight) * pool;
    // Reflected fluorescent fittings in the damp apron. Only the lamp
    // above the reflected sightline can contribute, even in a side view.
    vec2 image = fcLamp(p + slant * 4.81, size);
    float blur = .12 + .39 * (1. - wet) + abs(grit - .4) * .48;
    float line = fcDistance(image, vec2(.66,.108));
    float sheen = exp(-max(0.,line) / blur) * (.13 + .64 * wet) * shade;
    fcGlow += tubes * sheen * (.22 + .75 * (1. - facing)) * (.31 + .66 * grain);
    fcRough = clamp(.84 - .54 * wet - .27 * oil + .14 * (grit - .37), .18, .93);
    // A recessed slot drain where the paved apron meets the approach.
    float drain = abs(p.y + .4 * size.y - .31);
    float iron = fcLine(drain,.109,fw.y);
    float slot = fcLine(fract(p.x * 14.) - .5, .19, fw.x * 14.) * fcLine(drain,.076,fw.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.117,.109,.095) * (.48 + grain) * (1. - .89 * slot), iron);
    fcRough = mix(fcRough, .34, iron);
    fcMetal = .43 * iron;
  } else {
    float seam = fcLine(fract(p.y / .29 + .5) - .5, .019, fw.y / .29);
    float rib = fcLine(fract(p.x / 3. + .5) - .5, .005, fw.x / 3.);
    float shadow = (1. - .41 * exp(-3.1 * abs(fromPost.x))) * (1. - .36 * seam - .31 * rib);
    float distanceToLamp = max(0., fcDistance(fromLamp, vec2(.70,.17)));
    float spill = .23 * exp(-distanceToLamp * .78) + .48 * exp(-distanceToLamp * 5.);
    diffuseColor.rgb = vec3(.49,.49,.46) * (.78 + .32 * grain) * shadow;
    fcGlow = tubes * (.055 + spill) * shadow * (.79 + .32 * cloud);
    fcRough = .59;
  }
} else if (fcKind < 2.5) {
  float seam = fcLine(fract(fc.x * 9.) - .5, .005, pixel.x * 9.);
  float stain = fcGrain(fc * vec2(6.,.64));
  float paint = .84 + .27 * stain - .4 * seam - .14 * exp(-fc.y * 10.);
  diffuseColor.rgb = vColor.rgb * paint;
  fcGlow = diffuseColor.rgb * fcNight * .16;
  fcRough = .29 + .22 * stain;
  fcMetal = .14;
} else if (fcKind < 4.5) {
  vec2 dims = vColor.rg;
  // Glazing and a shallow wall return in front of a separate back plate.
  vec2 rear = fc + slant * .21 / dims;
  vec2 inside = min(rear, 1. - rear) * dims;
  float edge = smoothstep(-.02,.015,min(inside.x,inside.y));
  vec2 uv = clamp((rear - .5) * .945 + .5, vec2(.014,.019), vec2(.986,.981));
  uv.y = .5 * (uv.y + step(fcKind, 3.5));
  vec3 room = mix(vec3(.27,.21,.15),texture2D(fcRoom,uv).rgb,fcReady.x);
  float fresnel = pow(max(1. - facing, 0.), 4.);
  float reveal = edge * (1. - .68 * fresnel);
  float transom = smoothstep(.68,.99,fc.y);
  diffuseColor.rgb = room * (.14 + .12 * transom) * reveal + vec3(.016,.022,.023);
  fcGlow = room * vec3(1.,.967,.912) * mix(.49,1.12,fcNight) * reveal;
  fcGlow += vec3(.094,.134,.159) * (.24 + fresnel) * (1. - fcNight * .76);
  vec2 reflected = (fc - .5) * dims + slant * 4.;
  float light = fcDistance(vec2(abs(reflected.x) - 2.38, reflected.y - 3.58), vec2(.67,.08));
  fcGlow += tubes * .37 * exp(-max(0., light) * 9.);
  fcRough = .173; fcMetal = .02;
} else if (fcKind < 5.5) {
  vec3 printInk = mix(vec3(.062,.098,.15), texture2D(fcCopy, fc).rgb, fcReady.y);
  float edge = smoothstep(.0,.052,min(fc.y,1. - fc.y));
  vec3 ink = printInk * vColor.rgb * (.89 + .11 * edge);
  diffuseColor.rgb = ink * .61;
  fcGlow = ink * mix(.25,.98,fcNight);
  fcRough = .335; fcMetal = .012;
} else if (fcKind < 6.5) {
  vec2 p = (fc - .5) * vec2(2.8, 1.);
  float post = length(vec2(abs(p.x) - 1.24, p.y)) - .1;
  float footing = min(fcDistance(p, vec2(.274)), fcDistance(p - vec2(.8,0.), vec2(.27,.31)));
  float kit = length(p + vec2(.73,0.)) - .14;
  float ao = 1. - .78 * exp(-14. * max(0., min(min(footing, post), kit)));
  diffuseColor.rgb = vColor.rgb * ao * (.32 + .5 * fcGrain(p * .61) + .31 * fcGrain(p * 3.2));
  fcGlow = tubes * diffuseColor.rgb * .52 * fcNight;
  fcRough = .78;
} else if (fcKind < 7.5) {
  vec2 edge = min(fc, 1. - fc);
  float seam = fcLine(edge.x - .059, .008, pixel.x);
  float screws = fcLine(length((edge - vec2(.104,.073)) * vec2(.47,1.)), .009, pixel.y);
  float grit = fcGrain(fc * vec2(.35,.87));
  float scuff = smoothstep(.43, .61, fcGrain(fc * vec2(.93, 6.1))) * exp(-3. * fc.y);
  vec3 paint = mix(vColor.rgb * (.71 + .41 * grit), vec3(.29,.26,.23), min(1., scuff + screws));
  diffuseColor.rgb = paint * (1. - .41 * seam - .47 * exp(-11. * fc.y));
  fcGlow = tubes * diffuseColor.rgb * (.21 + .19 * fc.y) * fcNight;
  fcRough = .35 + .31 * grit; fcMetal = .15 + .31 * screws;
} else {
  // Cool bounce from the apron under the fittings. Resolve it in object
  // space, so the pier stays lit when all eight tubes are out of frame.
  float rise = abs(dot(normalize(vNormal), viewMatrix[1].xyz));
  float incident = .2 + .24 * rise;
  if (fcKind < 8.5) {
    float y = 5. * fc.y;
    float bayShadow = 1. - .55 * exp(-3. * abs(y - 3.08));
    incident = (.2 + .36 * fc.y + .18 * exp(-2. * abs(y - 2.85))) * bayShadow;
    diffuseColor.rgb = vColor.rgb * (.73 + .32 * fcGrain(fc * vec2(.26,2.1))) * bayShadow;
  } else {
    diffuseColor.rgb = vColor.rgb;
  }
  fcGlow = diffuseColor.rgb * tubes * incident * fcNight;
  fcRough = .47; fcMetal = .14;
}
`;
