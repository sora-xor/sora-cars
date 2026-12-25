import * as THREE from 'three';
import type { RealFrame } from './frame';
import { DOOR_RAIN_GLSL, doorRainUniforms } from './door-rain';
import { blades, bladeReach, CYCLE, STROKE, WINDSCREENS, WIPER_ARC, wiperAngle, wiperSpeed } from './wipers';

/** The finish reads the current HDR colour through the film of water, after
 * temporal reconstruction. No previous camera image or feedback texture. */
export function windscreenUniforms() {
  const state = new THREE.Vector4();
  const sweep = [new THREE.Vector3(), new THREE.Vector3()];
  const door = doorRainUniforms();
  const uniforms = {
    ...door.uniforms,
    windscreenState: { value: state }, windscreenRays: { value: new THREE.Matrix3() },
    windscreenEye: { value: new THREE.Vector3() }, windscreenEdges: { value: new THREE.Vector3() },
    windscreenSheet: { value: new THREE.Vector4() }, windscreenBow: { value: new THREE.Vector4() },
    windscreenBlades: { value: blades('hachiroku') }, windscreenReach: { value: bladeReach('hachiroku') },
    windscreenSweep: { value: sweep }, windscreenSpray: { value: [new THREE.Vector4(),new THREE.Vector4()] },
    windscreenCoupe: { value: 0 }, windscreenActive: { value: false },
  };
  return {
    uniforms,
    update(frame: RealFrame, debug: boolean) {
      const view = frame.cockpit;
      state.x = 0;
      uniforms.windscreenActive.value = false;
      if (!view || debug || frame.view !== 'cockpit') return;
      // Residual tyre spray can still reach the glass between showers,
      // even with the crank parked. It only wets the front pane.
      const rain = frame.rain > .025 ? frame.rain : 0;
      if (!rain && (view.still || !view.spray.bands.some(band => band.w > .001))) return;
      uniforms.windscreenActive.value = true;
      const { sheet, bow, edges } = WINDSCREENS[view.body];
      door.update(view);
      uniforms.windscreenSheet.value = sheet;
      uniforms.windscreenBow.value = bow;
      uniforms.windscreenEdges.value = edges;
      uniforms.windscreenBlades.value = blades(view.body);
      uniforms.windscreenReach.value = bladeReach(view.body);
      uniforms.windscreenCoupe.value = view.body === 'hachiroku' ? 1 : 0;
      uniforms.windscreenSpray.value = view.spray.bands;
      const wiping = rain > 0 && !view.still;
      const stroke = wiping ? wiperAngle(view.seconds) : 0, speed = wiping ? wiperSpeed(view.seconds) : 0;
      for (let i = 0; i < sweep.length; ++i) {
        const a = uniforms.windscreenBlades.value[i]!.w + stroke;
        sweep[i]!.set(Math.cos(a),Math.sin(a),speed);
      }
      uniforms.windscreenRays.value.copy(view.rays);
      uniforms.windscreenEye.value.copy(view.eye);
      state.set(rain, view.travel, view.seconds,
        wiping ? THREE.MathUtils.euclideanModulo(view.seconds, CYCLE) : -1);
    },
  };
}

export const WINDSCREEN_GLSL = /* glsl */ `
uniform mat3 windscreenRays;
uniform vec3 windscreenEye, windscreenEdges;
uniform vec4 windscreenSheet, windscreenBow, windscreenState, windscreenBlades[2];
uniform vec2 windscreenReach;
uniform vec3 windscreenSweep[2];
uniform vec4 windscreenSpray[2];
uniform float windscreenCoupe;
uniform bool windscreenActive;

// Invert the crank at this point on the glass. The blade can pass it twice
// per cycle. The more recent crossing wins, including in overlapping arcs.
float sinceBlade(vec2 p, vec4 arm, out float lip) {
  vec2 d = p - arm.xy;
  float r = length(d);
  float along = sqrt(max(0., r*r - arm.z*arm.z));
  float angle = atan(d.y, d.x) - atan(arm.z, max(along,.001)) - arm.w;
  float edge = min(min(along - windscreenReach.x, windscreenReach.y - along),
                   r * min(angle, ${WIPER_ARC} - angle));
  lip = 1. - smoothstep(.001,.012,abs(edge + .003));
  float crossTime = acos(clamp(1. - 2. * angle / ${WIPER_ARC},-1.,1.)) * ${STROKE / (2*Math.PI)};
  float age = min(mod(windscreenState.w - crossTime, ${CYCLE}),
                  mod(windscreenState.w - (${STROKE} - crossTime), ${CYCLE}));
  if (windscreenState.w < 0.) age = .12;
  return mix(4., age, smoothstep(-.005,.005,edge));
}

vec3 glassNoise(vec3 p) {
  p = fract(p * vec3(.1031,.103,.0973));
  p += dot(p,p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

// Local crossing speed in m/s goes to zero at both stops. Pack the
// direction, thickness and bright edge into one sample per rubber lip.
vec4 bladeWater(vec2 p, vec4 arm, vec3 sweep, float pixel) {
  vec2 n = vec2(-sweep.y,sweep.x);
  vec2 d = p - arm.xy;
  float station = dot(d,sweep.xy);
  float speed = station * abs(sweep.z);
  float ahead = (dot(d,n) - arm.z) * sign(sweep.z);
  if (ahead < -.004 || ahead > .035 || speed < .01 ||
      station < windscreenReach.x - .006 || station > windscreenReach.y + .006) return vec4(0.);
  // A wave breaking up into scallops and individual beads at the tip.
  // Travel along the rubber rather than shimmering with the camera.
  float travel = station - .09 * windscreenState.z;
  float knot = sin(travel*183.) + .46*sin(421.*travel + 2.1);
  float tip = smoothstep(windscreenReach.y-.093,windscreenReach.y,station);
  float width = (.0032 + .0035*speed + .004*tip) * (1. + .21*knot);
  float h = (ahead - .004)/width;
  float aa = min(.8,pixel/width);
  float crest = 1. - smoothstep(.55-aa,1.14+aa,abs(h-.65));
  float edge = min(station - windscreenReach.x,windscreenReach.y - station);
  float water = crest * smoothstep(-.006,.014,edge) * smoothstep(.01,.8,speed);
  float turn = clamp(1.62*h - 1.,-1.,1.);
  return vec4(n*sign(sweep.z)*turn + .17*knot*sweep.xy,water,turn);
}

// A few fine rings of water remain in the grooves of the rubber. Use
// distance from the pivot so each ring follows the actual circular sweep.
float bladeTracks(vec2 p, vec2 pivot, float pixel) {
  float r = distance(p,pivot);
  float groove = sin(737.*r + sin(108.*r)*1.9) + .54*sin(2021.*r)*(1.-smoothstep(.001,.0027,pixel));
  return (.08 + .92*pow(max(0.,.64*groove),4.)) * (1.-smoothstep(.002,.005,pixel));
}

float sprayDensity(vec2 p, vec4 band) {
  if (band.w <= .0) return .0;
  vec2 q = (p - band.xy) / vec2(band.z,.24);
  return band.w * exp2(-.72*dot(q,q));
}

// A rolling drop has a rounded leading end and a narrower wet tail.
// Reserve enough room for its whole footprint, even at full speed.
vec3 waterLens(vec2 p, float width, float film, float rate, float seed) {
  vec2 cell = floor(p), loc = fract(p);
  vec3 random = glassNoise(vec3(cell,seed));
  float clock = windscreenState.z * rate * (.45 + .92 * random.x) + random.y;
  vec3 pick = glassNoise(vec3(cell,seed + floor(clock)));
  float t = fract(clock);
  float life = smoothstep(.0,.063,t) * (1. - smoothstep(.77,1.,t));
  float fade = life * smoothstep(random.z - .13, random.z + .13,film) * smoothstep(.024,.16,film);
  float stream = windscreenState.y * smoothstep(.42,.97,pick.z) * smoothstep(.27,.93,t);
  float radius = (.064 + .139*pick.z*pick.z) * (.66 + .34*life);
  vec2 at = .23 + .54 * pick.xy;
  at += vec2(.032 * sin(5.*t + 12.*pick.x),.24) * stream;
  vec2 below = vec2(1.,1. + 1.28*stream);
  vec2 above = vec2(1.,1. + .26*stream);
  at = clamp(at,radius*below,1.-radius*above);
  vec2 q = loc - at;
  q /= q.y < .0 ? below : above;
  q.x *= 1. + .84*stream*smoothstep(.0,radius,-q.y);
  // Preserve the energy of highlights that are smaller than a pixel.
  float blur = max(.047, width);
  float mask = (1. - smoothstep(radius - blur, radius + blur, length(q))) * fade;
  mask *= smoothstep(.0,blur,min(.5-abs(loc.x-.5),.5-abs(loc.y-.5)));
  return vec3(q / (radius + .54*blur), mask * min(1., radius / blur));
}
${DOOR_RAIN_GLSL}
vec3 throughWindscreen(vec3 source, vec3 glare, float depth) {
  vec3 ray = windscreenRays * vec3(2.*vUv - 1., 1.);
  vec2 t = windscreenSheet.zw, n = vec2(-t.y,t.x);
  vec2 v = vec2(ray.x,dot(ray.yz,t));
  vec2 eye = windscreenEye.yz - windscreenSheet.xy;
  vec2 p = vec2(windscreenEye.x,dot(eye,t));
  vec4 k = windscreenBow;
  // Intersect the camera ray with the bowed sheet. Its view depth is
  // comparable to the combined car and street depth, even over a rival.
  float a = -dot(k.wz,v*v);
  float b = dot(n,ray.yz) - k.y*v.y - 2.*dot(k.wz,v*p);
  float c = dot(n,eye) - k.x - k.y*p.y - dot(k.wz,p*p);
  float z = -2.*c / max(.001,b + sqrt(max(0.,b*b - 4.*a*c)));
  p += v*z;
  float pixel = clamp(max(length(dFdx(p)),length(dFdy(p))),.00042,.009);
  float s = p.y / windscreenEdges.x;
  float halfWidth = mix(windscreenEdges.y, windscreenEdges.z, clamp(1.15*s,0.,1.));
  if (windscreenCoupe > .5) halfWidth = .727 - (.19 + .134*p.y)*p.y;
  float margin = min(halfWidth - abs(p.x), min(p.y,windscreenEdges.x - p.y));
  if (margin <= .0 || z <= .0 || z > depth + .004)
    return windscreenState.x > .0 ? throughDoorRain(source,glare,depth,ray) : source;
  float left = 0., right = 0., ageL = 4., ageR = 4.;
  if (windscreenState.x > .0) {
    ageL = sinceBlade(p,windscreenBlades[0],left);
    ageR = sinceBlade(p,windscreenBlades[1],right);
  }
  float age = min(ageL,ageR);
  // The other rubber can remove a ridge at the end of the first arc.
  float rim = max(left*smoothstep(.0,.26,ageR), right*smoothstep(.0,.26,ageL));
  float flow = windscreenState.y;
  float seal = smoothstep(.0,.014,margin);
  float rain = windscreenState.x * seal;
  float spray = min(1.,sprayDensity(p,windscreenSpray[0]) + sprayDensity(p,windscreenSpray[1])) * seal;
  // Fresh impact brings mist back first. Coarse beads take longer to
  // build and slide upwards under the flow over the bonnet.
  float wet = age * (.85 + .74*flow + 1.8*spray);
  float mist = spray * smoothstep(.016,.19,age);
  float film = min(1.,(.014 + .94*smoothstep(.035,1.47,wet) + .49*rim)*rain + .46*mist*(1.-rain));
  vec2 sheet = p + .0026*sin(p.yx*vec2(123.,77.) + p*vec2(43.,27.));
  vec3 big = waterLens(sheet * 37.,pixel*51.,film,.71,4.);
  vec3 fine = waterLens(sheet * 102.,pixel*114.,min(1.,film+.42*mist),1.32,29.);
  vec3 bead = big.z > .65*fine.z ? big : fine*vec3(.72,.72,.65);
  if (mist > .01) {
    vec3 impacts = waterLens(sheet * 173.,pixel*173.,mist,3.6,61.);
    if (impacts.z*.69 > bead.z) bead = impacts*vec3(.61,.61,.69);
  }

  vec4 aWave = bladeWater(p,windscreenBlades[0],windscreenSweep[0],pixel);
  vec4 bWave = bladeWater(p,windscreenBlades[1],windscreenSweep[1],pixel);
  vec4 wave = aWave.z > bWave.z ? aWave : bWave;
  float crest = wave.z * rain;
  float track = .0;
  if (age < .57 && windscreenState.w >= .0) {
    vec2 pivot = ageL < ageR ? windscreenBlades[0].xy : windscreenBlades[1].xy;
    track = bladeTracks(p,pivot,pixel) * rain * (1.-smoothstep(.0,.57,age));
  }
  float haze = rain * (.14*film + .23*rim + .19*exp(-16.*age)) + .47*mist + .54*track;
  vec3 light = source + glare*haze;
  vec2 aspect = vec2(resolution.y/resolution.x,1.);
  if (bead.z > .005) {
    // Sample the HDR street through the crown and the inverted edge of
    // the bead. Keep the colour of a stop lamp inside the small caustic.
    vec2 offset = vec2(bead.x,-bead.y) * aspect;
    vec3 refracted = textureLod(hdr,vUv + .031*offset,0.).rgb;
    vec3 reflection = textureLod(hdr,vUv - .061*offset,0.).rgb;
    float glint = smoothstep(.12,.63,bead.y-.26*bead.x);
    vec3 lens = .48*refracted + (.11 + 1.24*glint)*reflection + (.51 + 2.85*glint)*glare;
    light = mix(light,min(lens,vec3(2.5)+source),.89*bead.z);
  }
  if (crest + track > .007) {
    // A moving meniscus bends the scene across the lip. Thin grooves
    // behind the blade leave a much weaker version of the same streak.
    vec2 bend = vec2(-wave.x,wave.y) * crest;
    vec2 offset = aspect * (.012*bend + vec2(.002,.003)*track);
    vec3 streak = textureLod(hdr,vUv + offset,0.).rgb;
    vec3 edge = textureLod(hdr,vUv - 1.56*offset,0.).rgb;
    float shine = smoothstep(.13,.81,wave.w) * crest;
    vec3 ridge = (.51+.56*shine)*edge + .36*streak + (1.3+3.*shine)*glare;
    light = mix(light,min(ridge,source+vec3(2.5)),.72*crest+.24*track);
  }
  return light;
}
`;
