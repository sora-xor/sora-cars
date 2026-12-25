import * as THREE from 'three';
import { BODY_SPECS } from '../period-cars/bodies';
import { bodyFrame } from '../period-cars/shell';
import type { CockpitCamera } from './cockpit';

/** Door coordinates stay in the sprung body, just like the windscreen.
 * The coupe has curved glass, the five pressed shells have straight
 * sections between a sloping belt and the upper seal. */
export function doorRainUniforms() {
  const sill = new THREE.Vector4(), top = new THREE.Vector4(), edge = new THREE.Vector2();
  const uniforms = { doorSill: { value: sill }, doorRoof: { value: top }, doorEdge: { value: edge } };
  let last: CockpitCamera['body'] | undefined;
  return {
    uniforms,
    update(view: CockpitCamera) {
      if (view.body === last) return;
      last = view.body;
      if (last === 'hachiroku') {
        // Width and tangent at y=1 on the normalized coupe mesh.
        sill.set(.6726,.841,-.012,.53);
        top.set(0,.407,1.201,0);
        edge.set(-.491,0);
        return;
      }
      const spec = BODY_SPECS[last], frame = bodyFrame(spec);
      const a = frame.cabin(frame.roofFront)!, b = frame.cabin(frame.cowl)!;
      sill.set(a.baseHalf,a.base,(b.base-a.base)/(frame.cowl-frame.roofFront),
        (a.baseHalf-a.topHalf)/(a.top-a.base));
      top.set(frame.roofFront,frame.cowl,a.top,a.topHalf);
      edge.set(spec.cabin.bPillar+.045,1+spec.cabin.screenCurve);
    },
  };
}

export const DOOR_RAIN_GLSL = /* glsl */ `
  uniform vec4 doorSill, doorRoof;
  uniform vec2 doorEdge;

  // Intersect the side plane first, then correct its inclination at
  // this station along the door. Return distance to the nearest seal.
  float doorOpening(vec3 ray, float depth, out vec2 sheet, out float z) {
    bool coupe = doorEdge.y == 0.;
    float side = sign(ray.x);
    float lean = doorSill.w;
    float gap = doorSill.x - side*windscreenEye.x;
    float along = windscreenEye.z - doorRoof.x;
    float base = coupe ? 1. : doorSill.y + doorSill.z*along;
    float dy = windscreenEye.y - base;
    float climb = ray.y - (coupe ? .0 : doorSill.z*ray.z);
    z = (gap - lean*dy) / max(.001,abs(ray.x) + lean*climb);
    if (z <= .0 || z > depth + .04 || windscreenEye.z + z*ray.z > doorRoof.y + .085) return -1.;
    if (coupe) {
      float y = dy + z*climb;
      float normal = abs(ray.x) + (lean+.98*y)*climb;
      z -= (z*abs(ray.x) + y*(lean+.49*y) - gap) / max(.12,normal);
    } else {
      float u = clamp((along + z*ray.z)/(doorRoof.y - doorRoof.x),.0,1.);
      float lower = doorSill.y + doorSill.z*(doorRoof.y - doorRoof.x);
      float upper = mix(doorRoof.z,lower,pow(u,doorEdge.y));
      float halfTop = mix(doorRoof.w,.97*doorSill.x,max(.0,1.-1.15*(1.-u)));
      lean = (doorSill.x - halfTop) / max(.055,upper-base-z*ray.z*doorSill.z);
      z = (gap - lean*dy) / max(.001,abs(ray.x) + lean*climb);
    }
    sheet = windscreenEye.zy + z*ray.zy;
    if (z <= .0 || z > depth - .002) return -1.;
    float rear = sheet.x - doorEdge.x;
    float front = doorRoof.y - sheet.x;
    float bottom = doorSill.y + doorSill.z*(sheet.x-doorRoof.x);
    if (coupe) {
      float arc = max(.0,sheet.x+.34);
      float ceiling = min(doorRoof.z-.16*arc*arc,1.21-.6*sheet.x);
      return min(min(rear-.14*(sheet.y-.848),front),min(sheet.y-bottom,ceiling-sheet.y));
    }
    float u = clamp((sheet.x - doorRoof.x)/(doorRoof.y - doorRoof.x),.0,1.);
    float upper = mix(doorRoof.z,doorSill.y+doorSill.z*(doorRoof.y-doorRoof.x),pow(u,doorEdge.y));
    float h = .3*max(.0,upper-bottom);
    return min(min(rear,front-.03),min(sheet.y-bottom-min(.03,h),upper-sheet.y-min(.045,h)));
  }

  // A drop detaches, speeds up, then leaves a long thin wake. The
  // major axis runs down the pane at rest and aft as airflow builds.
  vec3 doorRun(vec2 p, float blur, float flow) {
    vec2 scale = vec2(.117,.039);
    vec2 cell = floor(p/scale);
    vec3 seed = glassNoise(vec3(cell,71.));
    float age = fract(windscreenState.z*(.36+.87*seed.y) + seed.z);
    float t = age*age*(1.8-.8*age);
    vec2 run = vec2(.078*flow,.018-.013*flow);
    vec2 q = (fract(p/scale)-.5)*scale + run*(t-.5);
    q.y += .009*(seed.x-.5) + .0013*sin(13.*t+20.*seed.z);
    q.x += .018*(seed.y-.5);
    vec2 axis = normalize(run);
    float along = dot(q,axis);
    vec2 across = q - along*axis;
    float radius = .0016+.0026*seed.x;
    float lengthen = 1.+flow*(.34+.63*t);
    vec2 bulb = across + axis*(along/lengthen);
    float bead = 1. - smoothstep(radius-blur,radius+blur,length(bulb));
    float trail = smoothstep(.0,.006,along)*(1.-smoothstep(.0,t*length(run)+.001,along));
    trail *= .58*exp2(-dot(across,across)/(.000001+blur*blur));
    float fade = smoothstep(.0,.096,age)*(1.-smoothstep(.74,1.,age));
    return vec3(mix(bulb/(radius+blur),across/blur,step(bead,trail)),
      max(bead,trail)*fade*min(1.,radius/blur));
  }

  vec3 throughDoorRain(vec3 source, vec3 glare, float depth, vec3 ray) {
    vec2 p;
    float z;
    float margin = doorOpening(ray,depth,p,z);
    if (margin <= .002) return source;
    float rain = windscreenState.x * smoothstep(.002,.022,margin);
    float flow = windscreenState.y;
    // Analytic pixel footprint. This path runs only on rays that missed
    // the windscreen, so screen derivatives would cross divergent branches.
    float blur = .00165 + .93*z / (resolution.y * max(.32,abs(ray.x)));
    vec3 run = doorRun(p,blur,flow);
    vec2 cells = p*vec2(53.,68.);
    vec3 seed = glassNoise(vec3(floor(cells),19.));
    vec2 q = (fract(cells)-.23-.54*seed.xy)/vec2(53.,68.);
    float radius = .00054+.00161*seed.z*seed.z;
    float bead = (1.-smoothstep(radius-blur,radius+blur,length(q)))*min(1.,radius/blur);
    vec3 drop = bead > run.z ? vec3(q/(radius+blur),bead) : run;
    if (drop.z < .014) return source;
    vec2 bend = vec2(sign(ray.x)*resolution.y/resolution.x*drop.x,-drop.y);
    vec3 through = textureLod(hdr,vUv+.015*bend,0.).rgb;
    vec3 shine = textureLod(hdr,vUv-.036*bend,0.).rgb;
    float glint = smoothstep(-.14,.55,drop.y-.36*drop.x);
    vec3 water = .68*through + (.08+.78*glint)*shine + (.36+1.5*glint)*glare;
    return mix(source,min(water,source+1.64),.66*rain*drop.z);
  }
`;
