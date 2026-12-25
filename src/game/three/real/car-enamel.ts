import { ACCESSORY } from './driver-accessories';
import { MOVE_FACE, type DriverReactions } from './driver-expression';
import { fitSculpt, SEATED_SCULPT } from './driver-sculpt';
import { fitSkin } from './skin-detail';
import { poseDriver } from './driver-look';
import { beamWater, fitBeamShader, sealedBeamOptics } from '../period-cars/beam-optics';
import { fitLips, SEATED_CONTACT } from './omokage';
import { LID_SURFACE, ORBIT_LIGHT, SOCKET_RETURN } from './driver-lids';
import { DRIVER_EYES } from './driver-eyes';
import { DRIVER_COMB, fitGroom } from './driver-groom';
import { irisStudy, lacrimalStudy, skinRelief } from './street-portraits';
import { DriverLikeness, EYE_FIT } from './driver-likeness';
import { DRIVER_UNDERSHIRT } from './driver-jacket';
import { CAST_WINDOWS, DRIVER_CLUB, DRIVER_FACE } from './driver-finish';
import { CAR_WATER_GLSL, RAIN_RUNOFF_GLSL } from './car-water';
import * as THREE from 'three';
import { GLOVE_GLSL, GLOVE_HAND_GLSL, GLOVE_CUFF_GLSL, GLOVE_SURFACE, wearGlove } from './driver-gloves';
import { SORA_BADGE_GLSL } from './car-badge';
import { CABIN_ALPHA, lightCabin } from './car-cabin';
import { realLocalProbe, type RealFrame } from './frame';
import { MOVING_LIGHT_GLSL, movingLightUniforms, updateMovingLights } from './car-reflections';
import { CAR_PROJECTION_GLSL, StreetPlanes } from './car-probe';
import { rearUniforms, REAR_GLSL } from './rear-view';
import { realTubeLights } from './city';
import type { BodyFrame } from '../period-cars/shell';

/** Only the private car pass sets the exposure. Other passes retain the stock shader. */
export const enamelLight = { value: new THREE.Vector2(0, 0) };

// This value is outside the two coverage intervals reserved by the resolve stage. A decal
// composited over it changes alpha, leaving that texel to the lettering and emblem stage.
export const ENAMEL_ALPHA = .796875;
// Keep the blades, rubber seats and plated trim out of the bodywork's
// generic panel creases, even where the grille cuts into the apron.
export const TRIM_ALPHA = .8046875;
// A cut through a triangle stretches its retained edge across the view.
// Cluster glass ends at .8426 m and the windscreen starts at .8682 m.
// The side panes extend lower, but all their vertices are outboard of .542 m.
export const COUPE_WINDOW_LIMITS = { height: .855, side: .54 } as const;
// In the procedural shells the side panes start above .61 in |normal.x|
// and the screens end below .23. The gap between screens is clear from
// z = -.60 (Kakeru roof) to -.28 m (Hokuto roof).
export const PERIOD_WINDOW_LIMITS = { normalX: .42, roofZ: -.44 } as const;
export const GLASS_ALPHA = .765625;

/** Reserve alpha for identifying the actual window triangles after the cabin has
 * been drawn. A constant RGB blend retains the selected tint and the driver.
 * Write the pane's own depth even when a ray through two windows misses a seat. */
export function fitGlazing(material: THREE.MeshStandardMaterial, coupe = true) {
  material.blending = THREE.CustomBlending;
  material.blendSrc = THREE.ConstantAlphaFactor;
  material.blendDst = THREE.OneMinusConstantAlphaFactor;
  // About 88% visible transmission before the selected window film.
  // Each shell carries the seals and heating wires for its own glass cuts.
  material.blendAlpha = 1 - .88 * (1 - material.opacity);
  if (coupe) material.defines = { ...material.defines, SORA_COUPE_GLASS: 1 };
  else material.defines = { ...material.defines, SORA_PERIOD_GLASS: 1 };
  material.blendSrcAlpha = THREE.OneFactor;
  material.blendDstAlpha = THREE.ZeroFactor;
  material.depthWrite = true;
}

const lampColour = { value: new THREE.Color() };
const lampHeads = { value: Array.from({ length: 4 }, () => new THREE.Vector4()) };
// The clear covers are resolved after the enamel pass. Share the ranked,
// faded lamp sample so a glint crosses both materials under the same light.
export const lensLighting = { layerStreetLights: lampHeads, layerStreetColour: lampColour };
const lampDistance = new Float64Array(lampHeads.value.length + 1);
const lampIndex = new Int32Array(lampDistance.length);
const lampOrigin = new THREE.Vector3();
const wet = { value: 0 };
const drops = { value: 0 };
const runoff = { value: new THREE.Vector2() };
const twilight = { value: 0 };
const player = { value: 0 };
const probe = { value: new THREE.Vector4(0, 0, 0, 0) };
const street = new StreetPlanes();
const walls = { value: street.walls }, roofs = { value: street.roofs };
const road = { value: street.road };

/** Small, sharp glints come from the actual street luminaires. The filtered environment
 * contains the broader sky, shop windows and foliage. Both use world directions. */
export function updateEnamelLights(frame: RealFrame, braking: readonly number[] = [], colours: readonly string[] = []) {
  updateMovingLights(frame, braking, colours);
  const capture = realLocalProbe();
  street.update(capture?.position);
  if (capture) probe.value.set(capture.position.x, capture.position.y, capture.position.z, capture.radius);
  else probe.value.set(0, 0, 0, 0);
  wet.value = Math.max(frame.rain, frame.wetness);
  // The night courses can start just after a shower. Leave some water on
  // exposed panels, but don't seed beads from ordinary damp asphalt.
  const left = .54 * frame.night * THREE.MathUtils.smoothstep(frame.wetness, .68, 1);
  drops.value = left + (1 - left) * frame.rain;
  beamWater.value = drops.value;
  // The interior windscreen has its own water and wiper simulation.
  runoff.value.set(frame.view === 'cockpit' ? 0 : frame.rain, frame.time);
  // The city lights come on before the night blend starts. In this interval
  // the open sky is still bright, but the road-facing panels see violet shade.
  const daylight = frame.daylight ?? 1 - frame.night;
  twilight.value = (1 - frame.night) * (1 - THREE.MathUtils.smoothstep(daylight, .49, .84));
  player.value = frame.playerSlot;
  // The road lights are sorted around a point ahead of the car. Reflections on
  // the hatch also need the pair of lamps just passed. Rank the same emitters
  // around the body, retaining the first omitted distance to fade the last
  // contribution out before its slot changes hands. No extra shader lights.
  const car = frame.cars[frame.playerSlot];
  if (car) lampOrigin.setFromMatrixPosition(car.matrixWorld);
  lampDistance.fill(Infinity);
  for (let j = 0; j < frame.lamps.length; j++) {
    const lamp = frame.lamps[j]!;
    if (lamp.intensity <= 0) continue;
    const d = car ? lampOrigin.distanceToSquared(lamp.position) : j;
    let rank = lampDistance.length - 1;
    if (d >= lampDistance[rank]!) continue;
    while (rank > 0 && d < lampDistance[rank - 1]!) {
      lampDistance[rank] = lampDistance[rank - 1]!;
      lampIndex[rank] = lampIndex[rank - 1]!;
      rank--;
    }
    lampDistance[rank] = d;
    lampIndex[rank] = j;
  }
  const cutoff = lampDistance[lampHeads.value.length]!;
  for (let i = 0; i < lampHeads.value.length; i++) {
    const head = lampHeads.value[i]!, d = lampDistance[i]!;
    if (!Number.isFinite(d)) { head.w = 0; continue; }
    const lamp = frame.lamps[lampIndex[i]!]!;
    if (i === 0) lampColour.value.copy(lamp.color);
    const fade = car && cutoff < Infinity ? THREE.MathUtils.smoothstep(cutoff - d, 0, .27 * cutoff) : 1;
    head.set(lamp.position.x, lamp.position.y, lamp.position.z, fade * THREE.MathUtils.clamp(lamp.intensity / 620, 0, 1));
  }
}

// The taxi rank lives in the scenery pass. Share the same light positions
// and integration footprint with the racing bodies, without their layer tags.
const streetReflection = /* glsl */ `
  uniform vec4 soraLamps[4];
  uniform vec3 soraLampColour;
  uniform vec4 soraNeon[8];
  uniform float soraWet;
  // Close lamps move too quickly for the filtered cube. Integrate a finite light
  // source over the footprint of the reflection, so a sharp glint fades over a
  // narrow fender instead of winking in and out from one sample to the next.
  vec3 streetLamps(vec3 world, vec3 ray, float rough, float footprint, vec3 surface, out vec3 wrap) {
    float spill = 0.;
    float highlight = 0.;
    float variance = .0014 + .035 * rough * rough + min(.065, .11 * footprint * footprint);
    for (int i = 0; i < 4; i++) {
      if (soraLamps[i].w == 0.) continue;
      vec3 delta = soraLamps[i].xyz - world;
      float d = max(.01, dot(delta,delta));
      if (d >= 1600.) continue;
      vec3 incident = delta * inversesqrt(d);
      float off = max(0., 1. - dot(ray, incident));
      float size = variance + .04 / d;
      float energy = soraLamps[i].w * (1. - smoothstep(200.,1600.,d)) * 155. / (92. + d);
      // Bounce from the wet street is broad and peaks below the fixture.
      // This is separate from the existing shadow-casting spotlight.
      float down = max(0.,incident.y);
      spill += energy * down * (.14 + .70 * max(0.,dot(surface,incident))
                             + .16 * max(0.,dot(surface,incident * vec3(1.,-1.,1.))));
      highlight += energy * (.42 * exp2(-33. * off) + (.007 / size) * exp2(-off / size));
    }
    vec3 bulb = mix(vec3(1.,.59,.34),soraLampColour,.62);
    wrap = bulb * (.28 * spill / (1. + .43 * spill));
    vec3 reflected = bulb * highlight;
    // The same projecting signs that light the facades. Find the closest
    // point on each luminous sleeve to the mirror ray. Its reflection rolls
    // over a moving panel continuously between street probe captures.
    for (int j = 0; j < 4; ++j) {
      vec4 gas = soraNeon[2*j+1];
      if (gas.w <= 0.) break;
      vec4 signLight = soraNeon[2*j];
      vec3 delta = signLight.xyz - world;
      float along = dot(delta.xz,ray.xz) / max(.001,dot(ray.xz,ray.xz));
      delta.y += clamp(along * ray.y - delta.y, -signLight.w,signLight.w);
      float d = max(.01,dot(delta,delta));
      vec3 incident = delta * inversesqrt(d);
      float off = max(0.,1. - dot(ray,incident));
      float size = .00055 + .021 * rough * rough + .058 / d;
      float area = size + min(.067,.09 * footprint * footprint);
      vec3 source = gas.rgb * (gas.w * 255. / (82. + d));
      float cosine = smoothstep(-.03,.24,dot(surface,incident));
      reflected += source * cosine * (1.68 * size / area * exp2(-off / area) + .14 * exp2(-33. * off));
      wrap += source * (.051 * max(0.,dot(surface,incident)));
    }
    return reflected;
  }
`;

export function addStreetReflections(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.soraLamps = lampHeads;
  shader.uniforms.soraLampColour = lampColour;
  shader.uniforms.soraNeon = realTubeLights;
  shader.uniforms.soraWet = wet;
  shader.fragmentShader = shader.fragmentShader.replace('void main() {', streetReflection + '\nvoid main() {');
}

/** The roughness whose cube level has texels one radian wide, per square root of a radian: sqrt(2 / pi) / 1.16. */
export const PROBE_SWEEP = Math.sqrt(2 / Math.PI) / 1.16;

const reflection = /* glsl */ `
  uniform float soraDrops;
  uniform vec2 soraRunoff;
  ${CAR_PROJECTION_GLSL}
  ${MOVING_LIGHT_GLSL}

  // The probe contains the actual street, wet road and sky around the player.
  // A soft shoulder avoids a clipped stripe where it crosses a white sign.
  vec3 streetMirror(vec3 world, vec3 ray, float rough) {
    #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
      if (soraStreetProbe.w > 0.) ray = streetDirection(world, ray);
      // The probe stood up to nine metres back. Following a hit from there turns the ray several times faster than the
      // panel does near the horizon, and a pixel then skipped over whole texels: single lit rows of the cube ran along
      // the sills as bright threads. Read the level whose texels are as wide as this pixel's sweep. The cube's level n
      // has 2^n texels to a quarter turn, and three reads n = -2 log2(1.16 roughness).
      vec3 sweepX = dFdx(ray), sweepY = dFdy(ray);
      float sweep = sqrt(max(dot(sweepX,sweepX), dot(sweepY,sweepY)));
      rough = max(rough, min(.53, ${PROBE_SWEEP.toFixed(3)} * sqrt(sweep)));
      vec3 scene = max(vec3(0.),textureCubeUV(envMap, envMapRotation * ray, rough).rgb * soraEnamel.x);
      return scene / (1. + .077 * max(scene.r, max(scene.g, scene.b)));
    #else
      return vec3(0.);
    #endif
  }

  vec3 coatShoulder(vec3 value) {
    float peak = max(max(value.r,value.g),value.b);
    // Retain HDR range through the optical bloom pass. A lamp crossing
    // dark glass can be several stops brighter than the painted roof.
    float over = max(peak - .67,0.);
    return value * ((.67 + over / (1. + .31 * over)) / max(.67,peak));
  }

${CAR_WATER_GLSL}
${RAIN_RUNOFF_GLSL}

  // Choose the projection in body coordinates. A fixed side view would
  // stretch the beads across the period cars' flat fronts and backs.
  vec2 beadPlane(vec3 plane, vec3 value) {
    return plane.x > max(plane.y,plane.z) ? value.zy
         : plane.y > plane.z ? value.xz : value.xy;
  }

  vec3 rainLenses(vec3 base, vec3 light, float strength) {
    if (soraDrops <= 0.) return base;
    vec3 dx = dFdx(soraPart), dy = dFdy(soraPart);
    float pixel = max(length(dx), length(dy));
    // rainBead has zero coverage beyond 1.89 * .142 cell widths. At
    // 32 cells/metre even the coarsest field has faded out by 8.5 mm.
    bool beads = pixel < .0085;
    if (pixel >= .044 || (!beads && soraRunoff.x <= 0.)) return base;
    vec3 plane = abs(cross(dx,dy));
    vec2 sheet = beadPlane(plane,soraPart);
    if (beads) {
      vec3 bead = coatBeads(sheet,pixel,soraDrops);
      base = beadLight(base,light,bead,strength);
    }
    // A wet roof can span 3 cm per pixel along the car but only a few
    // millimetres across it. Resolve each axis of the drop separately.
    if (soraRunoff.x > .0) {
      vec2 pixels = sqrt(beadPlane(plane,dx*dx + dy*dy));
      vec4 run = rainRunoff(sheet,pixels,soraRunoff.x,soraRunoff.y);
      vec3 lamp = light / (1. + .63*light);
      float fade = strength * (1. - smoothstep(.021,.044,pixel));
      base += fade * (run.w * (3.8*lamp + .12) - base * (.63*run.z + .27*run.y));
    }
    return base;
  }
`;

function addReflection(shader: THREE.WebGLProgramParametersWithUniforms) {
  addStreetReflections(shader);
  shader.uniforms.soraDrops = drops;
  shader.uniforms.soraRunoff = runoff;
  shader.uniforms.soraStreetProbe = probe;
  shader.uniforms.soraStreetWalls = walls;
  shader.uniforms.soraStreetRoofs = roofs;
  shader.uniforms.soraStreetRoad = road;
  movingLightUniforms(shader);
  shader.fragmentShader = shader.fragmentShader.replace('void main() {', reflection + '\nvoid main() {');
}

// The primary and lower coats share their own wheel positions and wear.
// Use a stable garage/race slot so the dry marks survive rewinds and
// camera cuts. The programme and the vehicle geometry stay shared.
export function fitRoadWear(material: THREE.Material, frame: BodyFrame, slot: number) {
  const { front, rear, radius } = frame.wheels;
  const seed = THREE.MathUtils.euclideanModulo((slot + 1) * .618034 + 3.71 * frame.front, 1);
  const wheelSpray = new THREE.Vector4(front, rear, radius, .35 + .65 * seed);
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    if (shader.uniforms.soraWheelSpray) shader.uniforms.soraWheelSpray.value = wheelSpray;
  };
}

export function paintEnamel(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.soraEnamel = enamelLight;
  shader.uniforms.soraTwilight = twilight;
  shader.uniforms.soraWheelSpray = { value: new THREE.Vector4() };
  shader.vertexShader = shader.vertexShader.replace('void main() {', /* glsl */ `
    varying vec3 soraPart;
    varying vec4 soraPanelAxis;
    varying vec3 soraCarUp;
    #ifdef SORA_PRESSED_COUPE
      varying vec3 soraCarFront;
    #endif
    void main() {
    soraPart = position;
    // The hatch is almost planar between the lock and each corner. Carry a
    // shallow transverse crown right over the deck and the painted rear lip.
    // Compute the correction in the coupe frame so the glints track yaw/roll.
    float tail = smoothstep(1.68,1.89,-position.z);
    float top = smoothstep(.95,1.23,position.y);
    float edge = position.x * position.x;
    vec3 panel = vec3(position.x * (.2 + .68 * edge),
      1.27 * (position.y - .853) * (1. - top), .067 * position.z * top);
    // Follow the actual wheel houses and shoulder. The stock metal already
    // rolls over the belt and around the wheel arch. Limit the extra crown
    // to the wide, shallow part of the door pressing.
    vec3 side = vec3(0., .23 * (position.y - .68), .043 * position.z);
    float door = smoothstep(.61,.79,abs(position.x)) * smoothstep(.38,.55,position.y)
      * (1. - smoothstep(.79,.94,position.y)) * (1. - smoothstep(1.68,2.02,abs(position.z)));
    float pressing = max(.71 * top, tail * smoothstep(.74,.8,position.y));
    // Broad pressed bonnet between the two pop-up headlamp doors.
    float hood = smoothstep(.66,1.03,position.z) * smoothstep(.62,.93,normal.y);
    vec3 bonnet = vec3(position.x * (.18 + .37 * edge), 0., .24 * (position.z - 1.34));
    // Roll the lacquer over the tail and the smaller radius of the
    // bumper. Only rear-facing paint takes this extra curvature.
    float rear = tail * smoothstep(.21,.86,-normal.z);
    float bumper = 1. - smoothstep(.51,.67,position.y);
    vec3 crown = vec3(.19 * position.x, .16 + .66 * (position.y - .82),0.);
    crown = mix(crown,vec3(.28 * position.x, 1.68 * (position.y - .41),0.),bumper);
    door *= smoothstep(.76,.99,abs(normal.x));
    soraCarUp = mat3(modelMatrix)[1];
    vec3 bend = door * side + pressing * panel + rear * crown + hood * bonnet;
    #ifdef SORA_PRESSED_COUPE
      soraCarFront = mat3(modelMatrix)[2];
      // On the stamped coupe the steel already sweeps 21 to 35 degrees
      // from the lamps to the sill below the rear screen. Adding the
      // generic deck crown there reflects the sky all the way to the lamps.
      // Tighten its roll instead so the street can pass across the panel.
      float back = rear * smoothstep(.709,.783,position.y) * (1. - top);
      // At each end the stamped steel rolls through 60 degrees in the
      // last 8 cm. Give the clear layer its own gentler cross-car bow.
      float rise = smoothstep(.801,.893,position.y);
      bend.x = mix(bend.x,position.x * (.27 + .11 * edge),back);
      bend.y = mix(bend.y, -.191 + .143 * rise - .125 * edge, back);
      // The bumper is nearly horizontal just 25 mm behind its rounded
      // front. Keep the wet shelf from reflecting the same sky as the lip.
      float cap = tail * smoothstep(.475,.487,position.y) * (1. - smoothstep(.515,.527,position.y));
      bend.y = mix(bend.y,-.17,cap);
    #endif
    // Project onto the local tangent plane so the lacquer never flips on
    // a thin return or stretches at the edges of the bonnet.
    soraPanelAxis = vec4(mat3(modelMatrix) * (bend - normal * dot(normal,bend)),door);`);
  shader.fragmentShader = shader.fragmentShader.replace('void main() {', `varying vec3 soraPart;
    varying vec4 soraPanelAxis;
    varying vec3 soraCarUp;
    #ifdef SORA_PRESSED_COUPE
      varying vec3 soraCarFront;
    #endif
    uniform vec2 soraEnamel;
    uniform float soraTwilight;
    uniform vec4 soraWheelSpray;
    void main() {`)
    .replace('#include <lights_physical_fragment>', /* glsl */ `
      // Behind each wheel the spray fan carries fine grey grit up the
      // flank, with heavier streaks low on the rocker and rear corners.
      // Both the workshop and race see the same change of pigment and gloss.
      float dust = 0.;
      float grainPx = max(length(dFdx(soraPart)), length(dFdy(soraPart)));
      if (soraWheelSpray.w > 0. && soraPart.y < .82 && grainPx < .041) {
        float seed = soraWheelSpray.w;
        vec2 behind = soraWheelSpray.xy - soraPart.z;
        float wake = behind.x > -.22 && behind.x < 1.36 ? behind.x : behind.y;
        float tyre = soraWheelSpray.z;
        float high = soraPart.y - tyre;
        float side = smoothstep(.59,.79,abs(soraPart.x));
        float band = 1. - smoothstep(.08,.46,high);
        float fan = smoothstep(.03,.38,wake) * (1. - smoothstep(.48,1.31,wake));
        fan *= 1. - smoothstep(.05,.29,abs(high - .25 * wake));
        float arch = 1. - smoothstep(.011,.103,abs(length(vec2(max(.0,high),wake)) - tyre - .046));
        float rim = side * (.42 * arch + .53 * fan);
        vec2 q = vec2(soraPart.z+.72*soraPart.x,high - .21*wake) + vec2(2.7,7.9)*seed;
        float wash = sin(q.y*95. + 1.8*sin(q.x*18.)) * (1. - smoothstep(.013,.032,grainPx));
        float grit = .0;
        if (grainPx < .008) {
          vec3 splat = rainBead(q,grainPx,1.,27.);
          grit = splat.z * (1. - smoothstep(.17,1.45,dot(splat.xy,splat.xy)));
        }
        dust = (.29 * band + rim) * seed * (.43 + .13*wash + .84*grit);
        dust = min(1., dust * (1. - smoothstep(.017,.041,grainPx)));
        vec3 sediment = mix(vec3(.144,.107,.076),vec3(.039,.033,.029),soraEnamel.x > 0. ? soraWet : 0.);
        diffuseColor.rgb = mix(diffuseColor.rgb,sediment,min(.62,.69*dust));
        roughnessFactor = mix(roughnessFactor,.72,min(.86,dust));
      }
      #include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat *= 1. - .68 * dust;
      #endif`)
    .replace('#include <opaque_fragment>', /* glsl */ `#include <opaque_fragment>
    if (soraEnamel.x > 0.) {
      vec3 world = cameraPosition - vViewPosition * mat3(viewMatrix);
      vec3 n = normalize(normal * mat3(viewMatrix));
      vec3 view = normalize(vViewPosition * mat3(viewMatrix));
      // A pressed door has a slight crown even on its longest flat panel.
      // Bend only the clear-coat reflection in the panel frame. Keep the
      // underlying metal, highlights at the wheel arches and decals intact.
      float door = soraPanelAxis.w;
      float access = 1.;
      #ifdef SORA_CAR_ACCESS
        access = vCarAccess;
      #endif
      // The paint texture stays in the metal's frame. Resolve a slight
      // waviness of the rolled sheet and a finer orange-peel lobe. Filter
      // the fine slopes out before their periods fall below two pixels.
      vec3 p = soraPart;
      float pixel = grainPx;
      float resolved = 1. - smoothstep(.0014,.0048,pixel);
      vec3 phase = vec3(dot(p,vec3(21.,37.,23.)), dot(p,vec3(-27.,52.,-9.)), dot(p,vec3(7.,36.,42.)));
      vec3 rollOff = sin(phase + sin(phase.zxy * .71));
      // Both uses of the fine lobe are multiplied by resolved. Only
      // evaluate its six sine terms inside the existing filter support.
      vec3 peel = resolved > 0. ? sin(phase.zxy * 13. + 2.1 * sin(phase * 9.)) : vec3(0.);
      vec3 upAxis = normalize(soraCarUp);
      vec3 slopeNoise = (upAxis * rollOff.x + cross(n,upAxis) * rollOff.y) * (.002 + .006 * door);
      // Sprayed enamel of the period stands two or three microns out of true
      // over a centimetre, a slope of a thousandth or two. More than that
      // saws the edge of every sign in the door into teeth.
      slopeNoise += .0015 * resolved * peel * (1. - .67 * soraWet);
      #ifdef SORA_PRESSED_COUPE
        // Measured from horizontal slices of the GLB. Retain the narrow
        // rolled returns even when they fall between two raster samples.
        float lower = max(0.,.48 - p.y);
        float upper = max(0.,p.y - .62);
        vec2 doors = vec2(-.619,.702) + vec2(.22,-.17) * lower
                   + vec2(.187,-.157) * upper;
        float gap = min(abs(p.z - doors.x),abs(p.z - doors.y));
        float flank = smoothstep(.685,.747,abs(p.x)) * smoothstep(.229,.252,p.y)
                    * (1. - smoothstep(.824,.843,p.y));
        float hoodZ = p.z - .78;
        float hoodCut = abs(abs(p.x) - (.687 - .017*hoodZ - .011*hoodZ*hoodZ));
        float wing = smoothstep(.72,.82,p.z) * (1. - smoothstep(1.70,1.79,p.z))
                   * smoothstep(.66,.74,p.y);
        float seam = min(gap + .08*(1. - flank),hoodCut + .08*(1. - wing));
        float footprint = max(.0001,fwidth(seam));
        float shut = clamp((.0024 - seam) / footprint + .5,0.,min(1.,.0048/footprint));
        access *= 1. - .89 * shut * (1. - smoothstep(.012,.035,footprint));
        // Bend the lacquer into the narrow flange on both sides of the
        // door and bonnet. Opposing lips pick up different moving signs.
        float z = p.z - (p.z < .04 ? doors.x : doors.y);
        float dx = abs(p.x) - (.687 - .017*hoodZ - .011*hoodZ*hoodZ);
        vec3 across = normalize(cross(upAxis,soraCarFront));
        vec3 lipNormal = gap + .08*(1. - flank) < hoodCut + .08*(1. - wing)
          ? sign(z) * soraCarFront : sign(p.x*dx) * across;
        float flange = smoothstep(.001,.0037,seam) * (1. - smoothstep(.004,.012,seam));
        slopeNoise -= .29 * lipNormal * flange * (1. - smoothstep(.002,.011,footprint));
      #endif
      vec3 curved = normalize(n + access * soraPanelAxis.xyz + slopeNoise);
      vec3 ray = reflect(-view, curved);
      float width = length(fwidth(ray));
      float up = smoothstep(-.5, .98, n.y);
      float night = soraEnamel.y;
      float dusk = night + soraTwilight;
      float wet = soraWet * (.32 + .68 * up);
      // The coloured ground coat keeps the garage finish. Water smooths
      // only the dielectric surface. Scattered grit stays below the sill.
      float mist = soraWet * (1. - smoothstep(.18,.55,p.y + .022 * rollOff.x));
      float rough = mix(roughnessFactor,.11,wet * access) + .095 * mist + .21 * dust * wet;
      float grazing = 1. - clamp(dot(curved,view), 0.,1.);
      float fresnel = .042 + .958 * pow(grazing,5.);
      vec3 pigment = clamp(diffuseColor.rgb, vec3(0.), vec3(1.));
      // The body colour comes from the same shadowed irradiance as the
      // street. A little diffuse return reaches the underside, falling
      // off in the door shuts and behind the tyre wells.
      float bounce = smoothstep(.12, .77, soraPart.y);
      vec3 diffusePanel = max(totalDiffuse * soraEnamel.x, vec3(0.));
      float peak = max(max(diffusePanel.r,diffusePanel.g),diffusePanel.b);
      diffusePanel *= (.93 + .20 * night) / (1. + .44 * peak);
      vec3 ambient = mix(vec3(.101,.102,.118),vec3(.057,.066,.092),dusk);
      vec3 body = diffusePanel + pigment * ambient * (.25 + 1.28 * up);
      // Resolve the broad lobe in the base paint and the sharp return
      // from the lacquer separately. Angular spread from the curved wing
      // must widen the probe footprint when its bevel goes subpixel.
      vec3 spec = max(vec3(0.),(outgoingLight - totalDiffuse) * soraEnamel.x);
      float intensity = max(spec.r,max(spec.g,spec.b));
      spec *= .55 / (1. + .55 * intensity);
      float spread = clamp(.033 + .23 * rough + .27 * width, .049, .53);
      vec3 field = streetMirror(world,ray,spread);
      vec3 wrap;
      vec3 lamps = streetLamps(world,ray,rough,width,curved,wrap);
      vec3 spill = trafficLight(world,n,ray,pigment,dusk,rough,field);
      float flake = clamp(metalnessFactor,0.,1.);
      float film = 1. - smoothstep(.25,.73,rough);
      float pearl = smoothstep(.18,.73,min(pigment.r,min(pigment.g,pigment.b))) * film;
      // Mica scatters a cooler lobe through the transparent binder at
      // grazing angles. Let the actual lamp spectrum light a pale door.
      body *= mix(vec3(1.),vec3(1.055,1.01,.95),pearl * (1. - grazing));
      body += pigment * wrap * (.48 + .54 * up);
      // Broad, nearly neutral scatter in the binder sits over the
      // pigment. It follows the local light level even in deep shade.
      body = mix(body,vec3(dot(body,vec3(.2126,.7152,.0722))),film * (.12 + .095 * flake));
      body *= (.19 + .81 * bounce) * (.14 + .86 * access);
      spec *= mix(vec3(1.),pigment,flake * wet);
      spec *= 1. + pearl * grazing * vec3(.05,.18,.37);
      // Light returned by the ground coat crosses the clear layer twice.
      // The same Fresnel term admits that light and reflects the street,
      // so the sky line follows the probe even on a sloping road.
      float transmission = 1. - film * fresnel;
      float sheen = transmission * transmission;
      body *= sheen * (1. - .17 * door * (1. - bounce));
      spec *= transmission * (.42 + .58 * bounce);
      // The wet clear layer is smoother. Keep the dilute reflection of
      // the pigment beneath it, especially in deep metallic finishes.
      float returnGain = 1. + .7 * dusk + (.47 + .35 * dusk) * wet;
      float weight = fresnel + (.067 + .077 * wet) * transmission;
      vec3 coat = (field + lamps * 1.95) * film * weight * returnGain;
      coat *= (.31 + .69 * bounce) * (1. - .55 * width / (1. + width));
      float clear = access * (.42 + .58 * access);
      // Directional sparkle belongs under the wet sheet. Use the actual
      // specular energy, so flakes go quiet in shade and disappear at range.
      float grains = resolved * dot(peel,vec3(.31,.24,.45));
      spec *= 1. + grains * (.08 * pearl + .64 * flake);
      coat *= (1. - mist * (.42 + .1 * rollOff.z)) * (1. - .71 * dust);
      vec3 enamel = body + (spec + coat) * clear + spill * access;
      enamel += mist * vec3(.006,.005,.004) * (.71 + .29 * grains) * access;
      #ifdef SORA_PRESSED_COUPE
        // The upper fold turns under the black window rubber. Its contact
        // softens at both ends, following the swept corners of the hatch.
        float side = abs(p.x);
        float corner = smoothstep(.533,.694,side);
        float tail = smoothstep(1.838,1.916,-p.z) * (1. - corner);
        float fold = smoothstep(.866,.925,p.y) * (1. - smoothstep(.925,.975,p.y));
        // The paint turns back under the edge of the lamp cluster on
        // both sides. The lower ledge of the tailgate shadows the bumper.
        float lip = smoothstep(.748,.78,p.y) * (1. - smoothstep(.78,.815,p.y));
        float apron = smoothstep(.465,.488,p.y) * (1. - smoothstep(.511,.53,p.y));
        float under = 1. - smoothstep(2.011,2.09,-p.z + .042*side*side);
        float shelf = apron * smoothstep(1.87,2.,-p.z) * (.12 + .54 * under);
        enamel *= vec3(1.) - vec3(.68,.635,.51) * (tail * fold);
        enamel *= 1. - .47 * tail * lip - shelf;
        // Slim contact shadows along the roof reveal, rear pillars
        // and the sill immediately below the side window weatherstrip.
        float roof = smoothstep(1.15,1.2,p.y);
        float rim = 1. - smoothstep(0.,.062,abs(p.z + 1.013 - .053*side*side));
        float pillar = smoothstep(.93,1.02,-p.z) * (1. - smoothstep(1.71,1.803,-p.z))
                     * smoothstep(.855,.92,p.y);
        float at = dot(p.yz - vec2(1.197,-1.028),vec2(-.359,-.933));
        float channel = 1. - smoothstep(0.,.048,abs(side - .513 - .148*at));
        float sill = smoothstep(.701,.754,side) * (1. - smoothstep(0.,.04,abs(p.y - .833 + .012*p.z)));
        float rubber = max(max(roof * rim,pillar * channel),sill);
        enamel *= 1. - .61 * rubber * (1. - smoothstep(.034,.106,pixel));
      #endif
      vec3 incident = vec3(.062,.081,.119) + 1.85 * wrap + .65 * field + .17 * lamps;
      enamel = rainLenses(enamel, incident, film * bounce * access * (.16 + .70 * up));
      gl_FragColor = vec4(coatShoulder(enamel) / soraEnamel.x, ${ENAMEL_ALPHA});
    }`);
  addReflection(shader);
}

/** The driver has textured skin, eyes, lashes and hair cards. Use their
 * actual colours and normals under the same window light as the cabin.
 * Keep the light in the car frame as the camera moves around the driver. */
const driverLight = /* glsl */ `
  // Hands and sleeves cross the coarse cabin bounds at the rim. Shade
  // the whole driver as an interior surface until real glass covers it.
  gl_FragColor.a = ${CABIN_ALPHA};
  vec3 p, n;
  vec3 street = cabinLight(vViewPosition, normal, p, n);
  // Use the same transmitted light for highlight metering and for
  // shading the finished surface after the glove material is selected.
  float cabinTransmission = cabinVisibility;
  float night = soraEnamel.y;
  float rim = pow(max(.0,1. - abs(dot(normal,normalize(vViewPosition)))),3.);
  float sky = .17 + .27 * max(.0,n.z) + .24 * max(.0,-n.x) + .1 * max(.0,n.y);
  vec3 incident = mix(vec3(.98,.97,1.04),vec3(.28,.35,.57),night) * sky + .55 * street;
  vec3 dash = cabinOwner.w > 0. && distance(soraCabinFrame[3].xyz,cabinOwner.xyz) < .2
    ? vec3(0.) : vec3(.014,.069,.056) * night * max(.0,n.z - .54 * n.y);
  vec3 base = max(vec3(.0),outgoingLight * soraEnamel.x);
  vec3 bounce = base / (1. + 2.7 * base) + 1.38 * cabinShine;
`;
const portrait = /* glsl */ `
  ${GLOVE_SURFACE}
  ${driverLight}
  // Carry the cheek and brow slope into the side-window light. Use
  // only the change in slope, retaining the original smooth normals.
  vec3 dx = dFdx(soraPart), dy = dFdy(soraPart);
  vec3 plane = cross(dx,dy);
  vec3 moved = cross(dx+dFdx(soraShift),dy+dFdy(soraShift));
  vec3 slope = moved*inversesqrt(max(1.e-23,dot(moved,moved)))
             - plane*inversesqrt(max(1.e-23,dot(plane,plane)));
  slope.xz = driverTurn(slope.xz);
  n = normalize(n + tiltHead(slope) * (.55*inversesqrt(1.+dot(slope,slope))));
  // The brow and fringe shade the socket. The real cornea retains its
  // specular lobe and the neck sits in soft shade below the chin.
  float brow = smoothstep(1.074,1.122,soraPart.y) * smoothstep(-.19,-.12,soraPart.z);
  float neck = smoothstep(.927,1.012,soraPart.y);
  float contact = soraContact;
  if (soraActor >= 0.) {
    // The ray cast stops in the back of the open socket. Its long
    // shadow belongs below the upper lid, never on the cheek below it.
    float roll = smoothstep(1.060,1.078,soraPart.y)*(1.-smoothstep(1.080,1.088,soraPart.y));
    contact = mix(1.,contact,.71-.69*roll);
  }
  float shadow = contact * mix(.48,1.,neck) * (1. - .38 * brow);
  vec2 socket = vec2((abs(soraPart.x + .3528) - .032) * .52,soraPart.y - 1.087);
  float socketDepth = soraActor < 0. ? .42 : (soraFeatures.w == 0. ? .26 : .36);
  if (soraActor >= 0.) socketDepth *= mix(.36,1.,smoothstep(1.078,1.086,soraPart.y));
  float socketShade = soraActor < 0. ? socketDepth-.18*soraLook.w : socketDepth*(1.-.43*soraLook.w);
  shadow *= 1. - socketShade * (1. - smoothstep(.004,.015,length(socket))) * smoothstep(-.16,-.12,soraPart.z);
  // Soft reflected light beneath the brow, with the bridge, cheek
  // and ear picking up different amounts of the side window's warmth.
  vec2 faceAt = vec2(abs(soraPart.x+.3528),soraPart.y);
  float cheek = 1.-smoothstep(.009,.037,length(faceAt-vec2(.047,1.053)));
  float front = smoothstep(-.205,-.146,soraPart.z);
  float shadeSide = clamp(.51+.49*dot(n,normalize(vec3(-.96,.51,.19))),0.,1.);
  float head = smoothstep(.948,1.009,soraPart.y);
  float lightSide = mix(1.,.68+.56*shadeSide,head);
  vec3 warm = vec3(.09,.025,.013) * cheek * front;
  ${DRIVER_FACE}
  ${DRIVER_UNDERSHIRT}
  if (soraActor >= 0.) {
    // The sculpt changes the plane at the jaw and the cheek. Give
    // the side window a broad return, falling away below the chin.
    float skylight = dot(n,normalize(vec3(-.74,.76,.64)));
    lightSide *= 1.+head*(.39*skylight-.12);
    warm *= .54;
  }
  vec3 skin = complexion * ((incident + dash) * lightSide + warm) + .23 * bounce;
  // Keep the same pore and oil sample on the moving folds and cheek.
  // The window reflection is shaded by the sculpt and fringe below,
  // while the fine pigmentation crosses the lid join after lighting.
  vec2 skinMM = (soraPart.xy-vec2(-.35277,1.0858))*1000.;
  vec2 skinPixel = fwidth(skinMM);
  float orbitPixel = max(skinPixel.x,skinPixel.y);
  float skinMask = front*smoothstep(-.165,-.128,soraPart.z)*(1.-smoothstep(57.,76.,abs(skinMM.x)));
  skinMask *= smoothstep(-95.,-78.,skinMM.y)*(1.-smoothstep(47.,65.,skinMM.y));
  SkinFinish cheekFinish = SkinFinish(vec3(0.),0.,0.,0.,vec2(0.));
  if (skinMask > .0) cheekFinish = skinFinish(skinMM,soraSlot,orbitPixel);
  float tip = smoothstep(-.111,-.090,soraPart.z) * (1.-smoothstep(.01,.027,faceAt.x));
  vec3 viewDir = normalize(vViewPosition) * mat3(viewMatrix) * mat3(soraCabinFrame);
  vec3 halfway = normalize(viewDir + vec3(-.74,.56,.43));
  float catchLight = max(0.,dot(halfway,n));
  float wetLip = (1.-smoothstep(.002,.007,abs(faceAt.y-1.008)))*(1.-smoothstep(.009,.023,faceAt.x));
  vec3 skinSheen = vec3(0.);
  float resolved = soraActor >= 0. ? skinMask*cheekFinish.coverage : 0.;
  skin += head * (.026 * tip + .012 * cheek * front) * (street + incident) * (1.-resolved);
  float oil = (.022*cheek + .046*tip + .012*brow)*(1.-resolved) + .046*wetLip;
  skin += (incident+.38*street) * front * head * oil * (1.+clamp(2.3*skinGrain,-.83,1.2))
    * pow(catchLight,18.+20.*wetLip);
  if (resolved > .0) {
    // The windscreen crosses the bridge of the nose. The higher side
    // window catches the round of the cheek as the head turns. Keep
    // these narrower highlights independent of the lip's wet margin.
    float bridge = (1.-smoothstep(3.,13.,abs(skinMM.x)))*smoothstep(-41.,-13.,skinMM.y)
      * (1.-smoothstep(9.,26.,skinMM.y));
    float ridge = max(tip,.57*bridge);
    vec3 perturb = vec3(cheekFinish.normalXY,0.);
    perturb.xz = driverTurn(perturb.xz);
    perturb = tiltHead(perturb);
    vec3 micro = normalize(n + perturb - n*dot(n,perturb));
    float window = max(0.,dot(micro,normalize(viewDir+vec3(-.13,.48,.87))));
    float oiliness = cheekFinish.film;
    float direct = pow(window,mix(29.,75.,oiliness));
    float side = pow(max(0.,dot(halfway,micro)),mix(17.,48.,oiliness));
    float reflection = (.062*ridge+.016*cheek+.008*brow)*direct
      + (.021*ridge+.041*cheek+.016*brow)*side;
    // Dry patches scatter a broader, warmer return. The narrow film
    // catches cooler light and breaks up at the pores.
    vec3 scatter = vec3(1.,.62,.46)*(.006*ridge+.004*cheek)*(.48+.52*shadeSide);
    vec3 sheen = vec3(.94,.99,1.04)*reflection*(.24+1.63*oiliness);
    skin += resolved*head*incident*scatter;
    skinSheen = resolved*head*(incident+.38*street)*sheen*(1.-.70*wetLip);
  }
  // Lip and crease coordinates stay in the resting mesh as their
  // vertices move. Pressure shortens the visible dark return.
  vec4 effort = faceKeys(1000.*(soraPart.x+.3528));
  vec2 lipAt = vec2(soraPart.x+.3528,1.01306-soraPart.y)*1000.;
  float lip = abs(lipAt.y-(soraActor>=0. ? seatedLip(lipAt.x) : lipContact(lipAt.x)));
  float seam = 1.-smoothstep(.27,1.97-.52*effort.x,lip);
  float corner = length(vec2(abs(lipAt.x)-19.6,1.58*(lipAt.y-1.62)));
  float pressed = soraActor>=0. ? .44+.17*effort.x-.12*effort.z : .55;
  shadow *= 1.-front*(pressed*seam*(1.-smoothstep(.015,.022,faceAt.x))
    + (soraActor>=0. ? .17 : .24)*(1.-smoothstep(.5,4.6,corner)));
  vec2 rest = vec2(faceAt.x,1.0858-faceAt.y)*1000.;
  vec4 accents = actionKeys(lipAt.x);
  float groove = rest.x - (17.+.63*(rest.y-42.)-.008*(rest.y-42.)*(rest.y-42.));
  float smileFold = exp(-.29*groove*groove-.005*(rest.y-57.)*(rest.y-57.));
  float browLine = rest.x - 3.7 + .094*(rest.y+17.);
  float pinch = exp(-.76*browLine*browLine-.02*(rest.y+17.)*(rest.y+17.));
  float arc = rest.y-4.-.31*(rest.x-47.);
  float crease = exp(-1.7*arc*arc-.034*(rest.x-51.)*(rest.x-51.));
  skin *= 1. - front * (.235*effort.y*smileFold + .27*effort.x*pinch
    + .22*crease*(effort.y+.45*effort.x));
  // Compression has a dark valley and a soft lit shoulder. Keep the
  // two in the same moving frame as the malar pad and the brow.
  float faceDetail = front*(1.-smoothstep(.41,1.32,max(fwidth(rest.x),fwidth(rest.y))));
  if (faceDetail > .0 && soraActionReady > .5) {
    float cheekRise = accents.x;
    float cheekFold = rest.y-10.7+.017*(rest.x-31.)*(rest.x-31.)+.11*(rest.x-31.);
    float gathered = exp(-.0047*(rest.x-37.)*(rest.x-37.));
    float underEye = gathered*(.068*exp(-.36*(cheekFold+1.49)*(cheekFold+1.49))
      -.087*exp(-1.34*cheekFold*cheekFold));
    float wing = exp(-.32*(groove-2.5)*(groove-2.5)-.004*(rest.y-59.)*(rest.y-59.));
    float dimple = exp(-.24*(rest.x-28.)*(rest.x-28.)-.034*(rest.y-70.)*(rest.y-70.));
    float gather = rest.x-6.2+.13*(rest.y+15.);
    float knit = exp(-.011*(rest.y+15.)*(rest.y+15.))
      * (.075*exp(-.47*(gather+1.5)*(gather+1.5))-.19*exp(-1.03*gather*gather));
    float pressure = cheekRise*(underEye+.11*wing-.17*dimple-.058*smileFold)
      + accents.y*knit-.075*accents.z*smileFold;
    skin *= 1.+faceDetail*(pressure+cheekRise*cheek*vec3(.061,.006,-.009));
  }
  ${CAST_WINDOWS}
  // The window bake is diffuse irradiance. Only fringe and frame
  // occlusion should modulate the separate reflection from surface oil.
  skin += skinSheen;
  if (soraShadeReady>.5 && soraActor>=0.) {
    // Inverse lookup in the moving head's rest frame. Each texel
    // measures light blocked by the actual cut, headband or frames.
    vec2 sampleAt = (soraPart.xy-vec2(-.3528,1.0858))*vec2(1000.,-1000.);
    vec2 local = vec2(88.)+sampleAt;
    vec2 radius = fwidth(sampleAt);
    float area = smoothstep(-.19,-.143,soraPart.z)
      * (1.-smoothstep(68.,84.,abs(sampleAt.x)))
      * (1.-smoothstep(45.,62.,sampleAt.y))*smoothstep(-86.,-68.,sampleAt.y);
    if (area>.0) {
      float mip = clamp(log2(max(1.,max(radius.x,radius.y))),0.,3.);
      vec2 cell = vec2(mod(soraActor,4.),floor(soraActor*.25));
      vec4 field = textureLod(soraShadeSheet,
        (cell*vec2(176.,152.)+clamp(local,vec2(5.),vec2(171.,147.)))/vec2(704.,304.),mip);
      float window = .32-.21*soraLook.y;
      float blockedLight = mix(field.r,field.g,window)*.65+.35*field.b;
      float contact = 2.*(1.-field.a);
      float blocked = (.57-.11*night)*blockedLight + .30*contact;
      // Preserve warm bounce under a dense fringe.
      skin *= 1.-vec3(.89,.98,1.)*area*blocked;
    }
  } else {
    shadow *= 1. - .25 * (1.-smoothstep(.005,.032,length(faceAt-vec2(.042,1.106)))) * front;
  }
  skin += vec3(.076,.031,.019) * rim * diffuseColor.r * (.65 + street.r);
  // Lower bounce beneath the jaw, feathered into the collar.
  float throat = (1.-smoothstep(.968,1.,soraPart.y)) * smoothstep(.876,.932,soraPart.y)
    * (1.-smoothstep(.038,.076,faceAt.x)) * (1.-smoothstep(-.075,-.025,soraPart.z));
  shadow *= 1. - .39*throat;
  if (soraActor >= 0.) {
    float underChin = smoothstep(.855,.962,soraPart.y)*(1.-smoothstep(.957,.991,soraPart.y));
    float larynx = 1.-smoothstep(.04,.084,faceAt.x);
    float sternum = 1.-smoothstep(.85,.97,soraPart.y);
    float tendon = faceAt.x-.019-.33*(soraPart.y-.895);
    float relief = exp(-19400.*tendon*tendon)-.65*exp(-11200.*(tendon+.009)*(tendon+.009));
    shadow *= 1.-.34*underChin*larynx;
    shadow *= 1.+sternum*larynx*smoothstep(.823,.867,soraPart.y)*(.23*relief+.16*shadeSide);
    // The mandible projects over the front of the throat. Follow its
    // depth around the jaw angle and leave the chin itself in the light.
    vec3 jaw = soraPart+soraShift;
    float back = smoothstep(.108,.157,-jaw.z);
    // Reach full shade on the front of the neck before the surface
    // turns up under the jaw. Keep a little warm light in the fold.
    float band = smoothstep(.854,.911,jaw.y)*(1.-smoothstep(.951,1.014,jaw.y));
    float wrap = (1.-smoothstep(.031,.077,faceAt.x))*(1.-smoothstep(.189,.249,-jaw.z));
    float chinShade = band*wrap*back;
    skin *= 1.-chinShade*vec3(.41,.54,.59);
    // Soften the bright helix where the hair lies across the ear.
    float ear = smoothstep(.066,.081,faceAt.x)*smoothstep(.163,.205,-soraPart.z)
      *smoothstep(.997,1.039,soraPart.y)*(1.-smoothstep(1.096,1.121,soraPart.y));
    skin *= 1.-ear*vec3(.34,.42,.43);
  }
  ${SOCKET_RETURN}
  vec2 lipPixel = fwidth(lipAt);
  vec2 lipSight = viewDir.xy;
  if (soraActor >= 0.) {
    lipSight = vec2(dot(viewDir,tiltHead(vec3(soraLook.x,0.,-soraLook.y))),
                    dot(viewDir,tiltHead(vec3(0.,1.,0.))));
  }
  skin = lipSurface(skin,lipAt,max(lipPixel.x,lipPixel.y),soraSlot,effort.z,front,lipSight);
  if (soraActor>=0. && head*front>0.) {
    // Compress the upper shoulder in linear light, preserving the
    // ratios of all channels when a sunlit cheek approaches saturation.
    float peak = max(skin.r,max(skin.g,skin.b))*shadow*cabinTransmission;
    float excess = max(0.,peak-.57);
    float rolled = .57 + .39*excess/(.39+excess);
    skin *= 1.-head*front*(1.-min(1.,rolled/max(.001,peak)));
  }
  ${wearGlove(false, 'skin * shadow')}
`;

// The opaque high-poly corneal shell covers the iris texture. Locate both
// irises on that actual curved surface about the eye joints in seated-fit.json.
// Use the same focal direction for each eye, along the road.
const eyes = /* glsl */ `
  ${driverLight}
  ${DRIVER_EYES}
`;

// Recover the weave, folded collar, stitched seams and jeans in the original
// normal and albedo maps. Tint the shirt without repainting the trousers.
const shirt = /* glsl */ `
  ${GLOVE_SURFACE}
  float chest = soraPart.x + .3528;
  vec3 dye = abs(soraPlayer - soraSlot) < .5 ? vec3(.037,.062,.102) : soraSuit * .6;
  float weave = clamp(dot(diffuseColor.rgb,vec3(4.,8.,2.)),.11,1.4);
  float shirt = smoothstep(.51,.60,soraPart.y - .12 * smoothstep(.04,.26,soraPart.z));
  vec3 cloth = mix(diffuseColor.rgb, dye * weave, .92 * shirt);
  ${DRIVER_CLUB}
  ${driverLight}
  float shade = .43 + .57 * smoothstep(.5,.9,p.y);
  shade *= .42 + .58 * smoothstep(-.24,-.112,p.z);
  shade *= .62 + .38 * smoothstep(.04,.15,abs(chest) + .72 * (.979 - soraPart.y));
  vec3 jacket = cloth * (incident + dash) + (.16 - .12 * belt) * bounce;
  // Nylon has a broad reflection off the weave, the raised zip tab
  // a sharper glint. The webbing picks up much less grazing light.
  vec3 sight = normalize(vViewPosition) * mat3(viewMatrix) * mat3(soraCabinFrame);
  float sheen = max(.0,dot(n,normalize(sight + vec3(-.63,.81,.32))));
  float satin = pow(sheen,9.) * (.031 + .018*nap) * shirt;
  jacket += (.036*rim + satin) * incident * (1.-.62*belt);
  jacket += nickel * (pow(sheen,46.) * incident + .4*street);
  ${wearGlove(true, 'jacket * shade')}
`;

// Inward limits in the coupe frame. Fold left and right about the
// centreline. The last three planes follow the side, windscreen and hatch.
const cabinPlanes = { value: [
  new THREE.Vector4(0,-1,0,.28), new THREE.Vector4(0,1,0,-1.20),
  new THREE.Vector4(0,0,1,-.65), new THREE.Vector4(0,0,-1,-1.68),
  new THREE.Vector4(1,.54,0,-1.176),
  new THREE.Vector4(0,1,.56,-1.25), new THREE.Vector4(0,1,-.38,-1.56),
] };

// A few coalesced drops remain after the fine mist disappears. Resolve their
// horizontal and vertical area separately. A sloped hatch can cover four times
// more glass along the line of sight than across it in a single pixel.
export const GLASS_DROPS_GLSL = /* glsl */ `
  vec4 glassDrops(vec2 sheet, vec2 pixel, float water) {
    mat2 turn = mat2(.9615,.2747,-.2747,.9615);
    vec2 cell = turn * sheet * vec2(24.,20.);
    cell.x += fract(floor(cell.y) * .618);
    vec3 seed = fract(floor(cell).xyx * vec3(.1031,.11369,.13787));
    seed += dot(seed,seed.yzx + 33.33);
    seed = fract((seed.xxy + seed.yzz) * seed.zyx);
    float load = smoothstep(.01,.18,water - 1.1*seed.z);
    if (load == 0.) return vec4(0.);
    vec2 d = ((fract(cell) - .19 - .62 * seed.xy) / vec2(24.,20.)) * turn;
    vec2 shape = fract(seed.yz * vec2(12.37,8.65));
    float radius = .0016 + .0039 * shape.x * shape.x;
    vec2 r = radius * vec2(1.,1. + .54*shape.y);
    vec2 variance = r*r + .18 * pixel*pixel;
    vec2 p = d * inversesqrt(variance);
    float area = r.x*r.y * inversesqrt(variance.x * variance.y);
    // The narrow film draining into a drop leaves a smaller, stretched
    // highlight above it. It narrows and disappears with the projected area.
    float trail = smoothstep(.0,.005,d.y) * (1. - smoothstep(.008,.020,d.y)) * smoothstep(.46,.78,shape.y) * (1. - smoothstep(.45,.74,seed.y));
    trail *= exp2(-4.4*p.x*p.x);
    float disc = (1. - smoothstep(.04,1.72,dot(p,p))) * load * area;
    // A dark middle separates the small image of the light on the
    // upper surface from the crescent concentrated at the lower edge.
    vec2 h = p - vec2(.16,.39);
    float focus = smoothstep(.08,.69,-p.y - .18*p.x);
    float gleam = (.31 * trail + exp2(-4.7 * dot(h,h))) * load * area + .86 * disc * focus;
    return vec4(p * disc,disc,gleam);
  }
`;

const glass = /* glsl */ `
  vec3 world = cameraPosition - vViewPosition * mat3(viewMatrix);
  vec3 view = normalize(vViewPosition * mat3(viewMatrix));
  vec3 n = normalize(normal * mat3(viewMatrix));
  vec3 curved = normalize(n + soraCrown.xyz);
  float rear = max(0.,soraCrown.w);
  float front = max(0.,-soraCrown.w);
  float x = abs(soraPart.x), y = soraPart.y, z = soraPart.z;
  float hatch = dot(soraPart.yz - vec2(1.197,-1.028),vec2(-.359,-.933));
  float screen = dot(soraPart.yz - vec2(.870,.766),vec2(.49,-.872));
  float reveal = .2;
  float wiped = 0.;
  float runoff = 0.;
  float outside = 1.;
  vec2 sheet;
  #ifdef SORA_COUPE_GLASS
    // The instrument cluster's clear cover shares the Windows material.
    outside = max(step(${COUPE_WINDOW_LIMITS.height},y),step(${COUPE_WINDOW_LIMITS.side},x));
    // Distances in metres from the glass cuts. Each screen tapers to
    // the roof, and the rear quarter ends in a long diagonal at the C post.
    float windscreenEdge = paneCorner(.727 - (.19 + .134*screen)*screen - x,
                                      min(screen - .139*x*x, .675 + .073*x*x - screen));
    float hatchEdge = paneCorner(.480 + .148 * hatch - x, min(hatch - .006, .769 - .029*x*x - hatch));
    float curve = max(z+.34,0.);
    float door = paneCorner(min(y - .841 + .012*z, 1.201 - .16*curve*curve - y),
                           min(z + .491 - .14*(y-.848), paneCorner(.407 - z, .86*(1.210 - .60*z - y))));
    float quarter = paneCorner(min(y - .83 + .019*z, 1.197 - y),
                              min(-.675 + .26*(y-.855) - z, .94*(1.520 + .38*z - y)));
    reveal = mix(mix(quarter,door,step(-.54,z)),windscreenEdge,front);
    reveal = mix(reveal,hatchEdge,rear);
    sheet = mix(soraPart.zy,vec2(soraPart.x,screen),front);
    sheet = mix(sheet,vec2(soraPart.x,-hatch),rear);
    // Twin overlapping arcs at the front, one shorter blade at the back.
    float blade = min(length(sheet-vec2(.035,-.019)), length(sheet-vec2(-.47,-.016)));
    float radius = length(sheet-vec2(0.,-.833));
    float radialWidth = max(.007,fwidth(radius));
    runoff = rear * (1. - smoothstep(.0,radialWidth,abs(radius-.549))) * min(.007/radialWidth,1.);
    wiped = front * smoothstep(.04,.08,screen) * (1. - smoothstep(.565,.581,blade))
          + rear * smoothstep(.10,.16,radius) * (1. - smoothstep(.525,.551,radius));
  #else
    // Keep a single metric along each curved pane. Choosing a projection
    // per triangle split the water where the backlight joins the roof.
    // Height increases uphill on both the rear and front screens.
    sheet = mix(soraPart.zy,vec2(soraPart.x,.665*y + .747*(rear-front)*z),rear+front);
    #ifdef SORA_PERIOD_GLASS
      reveal = paneCorner(min(soraPane.x,soraPane.y),min(soraPane.z,soraPane.w));
    #endif
  #endif

  // Small water lenses refract the *same* lamp and street sample as
  // the clear pane. Filter the footprint before deflecting the ray so
  // subpixel droplets never make a bright sign sparkle in the distance.
  float pixelSize = max(length(dFdx(soraPart)),length(dFdy(soraPart)));
  float water = soraDrops * outside * (1. - .62*wiped + .22*runoff);
  vec2 dx = dFdx(sheet), dy = dFdy(sheet);
  vec2 pixels = sqrt(dx*dx + dy*dy);
  vec2 lens = vec2(0.);
  vec4 drops = vec4(0.);
  if (soraDrops > 0. && pixelSize < .036) {
    drops = glassDrops(sheet,pixels,water) * (1. - smoothstep(.016,.036,pixelSize));
  }
  vec4 run = vec4(0.);
  if (soraRunoff.x > .0 && pixelSize < .036) {
    float flow = soraRunoff.x * outside * (1. - .81*wiped + .18*runoff);
    run = rainRunoff(sheet,pixels,flow,soraRunoff.y) * (1. - smoothstep(.017,.036,pixelSize));
    lens += .81 * run.xy;
  }
  float catchLight = 0.;
  // The finer 46-cell field reaches zero before 6 mm. Larger drops
  // and runoff retain their separate anisotropic footprints above.
  if (soraDrops > 0. && pixelSize < .006) {
    vec3 bead = rainBead(sheet,pixelSize,water,46.);
    float disc = bead.z * (1. - smoothstep(.28,1.4,dot(bead.xy,bead.xy)));
    lens += disc * bead.xy;
    catchLight = disc * max(0.,.36 + bead.y);
  }
  lens += drops.xy;
  vec3 right = cross(curved,vec3(0.,1.,0.));
  right *= inversesqrt(max(.0001,dot(right,right)));
  vec3 ray = reflect(-view,curved);
  float width = length(fwidth(ray));
  ray = reflect(-view,normalize(curved + .34*(right*lens.x + cross(right,curved)*lens.y)));
  float rough = clamp(.049 + .19*width + .018*water + .105*min(1.,drops.z+run.z),.047,.35);
  vec3 wrap;
  vec3 reflection = streetMirror(world,ray,rough);
  vec3 bounce = trafficLight(world,curved,ray,vec3(0.),soraEnamel.y,rough,reflection);
  vec3 lights = streetLamps(world,ray,rough,width,curved,wrap);

  // Outer and inner faces of laminated glass. The second return crosses
  // the tint twice. At grazing angles the uncoloured first surface wins.
  float cosine = clamp(dot(view,curved),0.,1.);
  float fresnel = .043 + .957 * pow(1. - cosine,5.);
  float film = (1. - opacity) * (1. - fresnel);
  float reflectance = fresnel * (1. + film*film) + .31 * metalnessFactor * (1. - fresnel);
  vec3 silver = mix(vec3(.73,.98,.95),vec3(1.31,.94,.48),metalnessFactor);
  silver = mix(silver,vec3(1.),fresnel);
  float weight = min(1.45,reflectance * (3.5 + 1.4*soraEnamel.y + .69*water));
  vec3 skyTint = mix(vec3(.005,.011,.013),vec3(.002,.004,.006),soraEnamel.y);
  #ifdef SORA_COUPE_GLASS
    // The curved shoulder of the liftback picks up a broader strip of
    // open sky. Keep the centre transparent over the seats and rear shelf.
    float bus = .449 + .148*hatch;
    float shoulder = smoothstep(.27,.96,x / max(.32,bus));
    float sky = smoothstep(.24,.78,ray.y) * (1. - smoothstep(.28,.91,hatch));
    vec3 horizon = mix(vec3(.011,.026,.032),vec3(.006,.013,.028),soraEnamel.y);
    skyTint += horizon * rear * (.28 + 1.32*shoulder) * (.18 + sky);
    // Clear float glass reflects the sky more strongly at a shallow view.
    // The moulded sides also return the upper storeys of passing buildings.
    weight += rear * (.18 + .41*shoulder + .085*sky + (.27 + .47*shoulder)*fresnel);
    // The thin layer of water on the unwiped shoulder scatters the
    // nearby storefronts and lamps more broadly than the dry crown.
    float bloom = water * rear * (.16 + shoulder);
    skyTint += bloom * (vec3(.012,.022,.039) + .096*wrap);
    // Oblique paths through the green edge of the rear glass filter
    // the second return. Leave the first-surface glints uncoloured.
    float longPath = (1. - cosine) * rear * smoothstep(.29,.91,shoulder);
    reflection *= mix(vec3(1.),vec3(.67,1.17,1.04),longPath);
  #endif
  vec3 pane = skyTint + .021*wrap + silver * (weight*reflection + (.14 + weight)*lights) + bounce;
  // Resolve the colour of the passing lamps and nearby traffic once for
  // both scales. In shade only a dim, cool skylight reaches each lens.
  vec3 incident = min(vec3(1.),reflection + lights + .52*bounce);
  vec3 glint = vec3(.078,.117,.16) + 3.8*wrap + 1.83*incident;
  pane += drops.w * glint
        + runoff * water * (.025 + .13*wrap)
        - drops.z * (.57*pane);
  pane += catchLight * (.24*glint);
  // Concentrate the passing street colour at the cap and in the
  // narrow trail. The dark core remains visible across bright signs.
  if (soraRunoff.x > .0) {
    pane += run.w * (1.2*glint) - .56*run.z*pane;
  }

  #if defined(SORA_COUPE_GLASS) || defined(SORA_PERIOD_GLASS)
    // Fired black border and the green, polished edge of the laminate.
    // Use pixel coverage so the narrow highlight fades with distance.
    float rim = .008 + .009*(rear + front);
    float aa = max(.0001,fwidth(reveal));
    float frit = 1. - smoothstep(rim - .5*aa,rim + .5*aa,reveal);
    float bevel = max(0.,1. - abs(reveal-rim)/max(.0018,aa)) * min(1.,.0018/aa);
    pane *= 1. - .64*frit;
    pane += bevel * vec3(.31,.69,.53) * (.061 + .72*reflection + lights);
  #endif
  #ifdef SORA_PERIOD_GLASS
    // Resistance wire follows the slope of this particular rear window.
    // Filter a single narrow stroke over the projected pixel footprint.
    float pitch = soraPane.z + .019*x*x;
    float size = max(.0001,fwidth(pitch));
    float filament = abs(mod(pitch,.053) - .0265);
    float line = clamp((.00072 + .5*size - filament)/size,0.,min(1.,.00144/size));
    float bus = min(soraPane.x,soraPane.y);
    float terminal = clamp((.0023 + .5*aa - abs(bus-.031))/aa,0.,min(1.,.0046/aa));
    float heater = max(.63*terminal,line*smoothstep(.028,.033,bus));
    float clear = smoothstep(.039,.053,min(soraPane.z,soraPane.w));
    float contact = rear * clear * heater * (1. - smoothstep(.012,.026,size));
    pane += contact * vec3(.23,.097,.036) * (.67 + wrap + .38*incident);
  #endif
  #ifdef SORA_COUPE_GLASS
    // Fired print under the outer face. Integrate each narrow trace
    // across the pixel just once. A second coverage factor erased it.
    vec2 pitch = vec2(x - bus, hatch + .026*x*x);
    vec2 pixel = max(fwidth(pitch),vec2(.0001));
    float detail = rear * (1. - smoothstep(.015,.029,pixel.y));
    if (detail > 0. && pitch.y > .18 && pitch.y < .73) {
      vec2 line = abs(vec2(pitch.x,mod(pitch.y,.056) - .028));
      vec2 gauge = vec2(.0027,.00082);
      vec2 conductor = clamp((gauge + .5*pixel - line) / pixel,vec2(0.),min(vec2(1.),2.*gauge/pixel));
      float wires = conductor.y * (1. - smoothstep(-.5*pixel.x,.5*pixel.x,pitch.x));
      // Soldered tabs connect the bus bars to leads under the rubber.
      vec2 tab = abs(pitch - vec2(.005,.596));
      vec2 pad = 1. - smoothstep(vec2(.011,.016) - .5*pixel,vec2(.011,.016) + .5*pixel,tab);
      float terminal = pad.x * pad.y;
      float heater = max(wires,max(terminal,.63*conductor.x));
      vec3 copper = mix(vec3(.32,.132,.051),vec3(.183,.066,.026),soraEnamel.y);
      copper += vec3(1.,.64,.38) * (.18 + .49*wrap) * min(reflection + lights + wrap,vec3(.7));
      vec3 contact = mix(vec3(.038,.035,.038),vec3(.26,.19,.113),1. - smoothstep(.003,.012,tab.x));
      // The outside street reflection runs uninterrupted over the grid.
      pane += (mix(copper,contact,terminal) - .74*skyTint) * heater * detail;
    }
    pane *= mix(.052,1.,outside);
  #endif
  gl_FragColor = vec4(coatShoulder(pane) / soraEnamel.x, ${GLASS_ALPHA});
`;

// Black moulded seals, intake vanes, mirror housings and bumper corners.
// Preserve the source's grain and fluting. Unlike paint, the rough plastic
// has a very broad, dim lobe until water settles on its upper faces.
const moulding = /* glsl */ `
  vec3 world = cameraPosition - vViewPosition * mat3(viewMatrix);
  vec3 view = normalize(vViewPosition * mat3(viewMatrix));
  vec3 n = normalize(normal * mat3(viewMatrix));
  vec3 ray = reflect(-view,n);
  float width = length(fwidth(ray));
  float up = smoothstep(-.58,.87,n.y);
  float film = soraWet * (.22 + .69 * up);
  float grazing = pow(1.-clamp(dot(n,view),0.,1.),4.);
  float rough = mix(clamp(.25 + .4 * roughnessFactor,.37,.64),.18,film);
  if (metalnessFactor > .5) rough = mix(.164,.089,film);
  vec3 field = streetMirror(world,ray,min(.7,rough + .09*width));
  vec3 wrap;
  vec3 lamps = streetLamps(world,ray,rough,width,n,wrap);
  float access = 1.;
  #ifdef SORA_CAR_ACCESS
    access = vCarAccess;
  #endif
  vec3 key = max(vec3(0.),outgoingLight * soraEnamel.x);
  vec3 cool = mix(vec3(.88,.94,1.12),vec3(.53,.64,.91),soraEnamel.y);
  vec3 plastic = max(diffuseColor.rgb,vec3(.007,.008,.010));
  vec3 base = plastic * ((.53 + .88 * up)*cool + wrap);
  base += .55 * key / (1. + 2.3 * max(max(key.r,key.g),key.b));
  float gloss = .041 + .096 * film + (.25 + .29 * film) * grazing;
  base += (field + .53 * lamps) * gloss;
  base += cool * (.019 + .034 * film) * (.32 + .68 * up) * smoothstep(-.21,.54,ray.y);
  base *= (.16 + .84*access) * (.33 + .67*smoothstep(.12,.53,soraPart.y));
  // Nickel strips and the bevel on a screw share this draw. Their
  // reflected street holds detail where the rough rubber sees diffuse sky.
  if (metalnessFactor > .5) {
    float horizon = smoothstep(-.19,.46,ray.y);
    vec3 rim = vec3(.027,.029,.034) + cool * (.082*horizon + .035*grazing);
    rim += .62 * field + .46 * lamps + .34 * key / (1. + .74 * key);
    base = rim * (.11 + .89 * access) * (.47 + .53 * up);
  }
  base = rainLenses(base,wrap + .23 * field,.54*access*up);
  gl_FragColor = vec4(coatShoulder(base) / soraEnamel.x, ${TRIM_ALPHA});
`;

// The factory mirror inserts have planar normals. Give the silver a shallow
// convex profile in the local frame so the rear kerb sweeps across the glass.
const mirror = /* glsl */ `
  vec3 world = cameraPosition - vViewPosition * mat3(viewMatrix);
  vec3 view = normalize(vViewPosition * mat3(viewMatrix));
  vec3 curved = normalize(normal * mat3(viewMatrix) + soraSilver);
  vec3 ray = reflect(-view,curved);
  vec2 lens = soraRear.xy;
  vec2 sheet = soraPart.xy;
  float pixel = length(fwidth(sheet));
  float width = length(fwidth(ray));
  vec3 silver;
  if (soraRear.z > .5) {
    // Driver's left is body +X. It already projects to the right of the
    // backwards-facing texture. Both inserts therefore read +U to the left.
    vec2 slope = vec2(sign(soraPart.x)*.246,-.046) + lens * vec2(.983,.56) * (.93 + .22*dot(lens,lens));
    vec2 coord = rearUV(slope);
    vec3 bead = coatBeads(sheet,pixel,.9*soraDrops);
    float cap = bead.z * (1. - smoothstep(.52,1.20,dot(bead.xy,bead.xy)));
    vec2 bent = coord - .024 * cap * bead.xy;
    vec3 field = texture(soraRearImage,bent).rgb * soraEnamel.x;
    // Blur bright cores in the film without lifting the black of the tyres.
    vec3 soft = textureLod(soraRearImage,coord,2.5).rgb * soraEnamel.x;
    vec3 broad = textureLod(soraRearImage,coord,4.1).rgb * soraEnamel.x;
    vec3 glare = max(vec3(0.), soft - .24) + .67 * max(vec3(0.),broad - .14);
    field += (.16 + .27*soraWet) * glare;
    float edge = smoothstep(.416,.52,max(abs(lens.x),abs(lens.y)));
    silver = vec3(.004,.006,.008) + vec3(.76,.85,.91) * field * (1. - .32 * edge);
    silver = beadLight(silver, .14 + min(vec3(1.),soft + broad), bead, .82);
  } else {
    vec3 wrap;
    vec3 field = streetMirror(world,ray,.056);
    field += streetLamps(world,ray,.056,width,curved,wrap);
    field += trafficLight(world,curved,ray,vec3(0.),soraEnamel.y,.056,field);
    silver = vec3(.009,.012,.016) + vec3(.78,.88,.94) * field;
  }
  gl_FragColor = vec4(coatShoulder(silver) / soraEnamel.x, ${GLASS_ALPHA});
`;

// The vinyl has a broader, dimmer highlight than the surrounding lacquer.
// Preserve the coverage of the original print and avoid tinting it twice.
const satin = /* glsl */ `
  vec3 n = normalize(normal * mat3(viewMatrix));
  vec3 view = normalize(vViewPosition * mat3(viewMatrix));
  float up = smoothstep(-.4,.92,n.y);
  float water = soraWet * (.36 + .64 * up);
  float inkPower = dot(diffuseColor.rgb,vec3(.3333));
  vec3 incident = max(vec3(0.),totalDiffuse * soraEnamel.x);
  float exposure = dot(incident,vec3(.3333)) / max(.04,inkPower);
  float graze = 1. - clamp(dot(view,n),0.,1.);
  vec3 fill = mix(vec3(.47,.44,.46),vec3(.237,.262,.341),soraEnamel.y);
  vec3 light = fill * (.65 + .55 * up) + .48 * exposure / (1. + exposure);
  vec3 scatter = max(vec3(0.),totalSpecular * soraEnamel.x);
  vec3 sheen = (.44 + .17 * water) * scatter / (1. + 7. * scatter)
             + (.036 + .057 * water) * graze * graze * fill;
`;

const vinylLight = /* glsl */ `
  ${satin}
  vec3 world = cameraPosition - vViewPosition * mat3(viewMatrix);
  vec3 ray = reflect(-view,n);
  float rough = mix(.51,.225,water);
  vec3 wrap;
  vec3 lamps = streetLamps(world,ray,rough,length(fwidth(ray)),n,wrap);
  // The satin finish resolves the beam and the fixture, but not a mirror
  // image of the surrounding cars. No extra environment lookup is needed.
  vec3 field = vec3(0.);
  vec3 beams = trafficLight(world,n,ray,printInk,soraEnamel.y,rough,field);
  vec3 spot = (.031 + .105 * water) * lamps + .43 * beams;
  // Preserve colour ratios when a very bright source crosses the print.
  // White ink returns more light than a black keyline or a scarlet disc.
  float peak = max(spot.r,max(spot.g,spot.b));
  sheen += spot * ((.38 + .62 * inkPower) / (1. + 5.4 * peak));
  light += .48 * wrap;
  vec3 ink = printInk * light * (1. - .085 * water) + sheen;
  // Continue the panel's drop field in local metres across the cut edge.
  vec3 glint = min(vec3(.34),.16 * fill + .52 * wrap + .42 * spot);
  ink = rainLenses(ink,glint,.22 + .29 * up);
  gl_FragColor.rgb = coatShoulder(ink) / soraEnamel.x;
`;

const transfer = /* glsl */ `
  vec3 printInk = diffuseColor.rgb;
  ${vinylLight}
`;

const roundel = /* glsl */ `
  #ifdef USE_MAP
    bool badge = soraPart.y < 1.06 && (abs(soraPart.x) > .6 || soraPart.z < 0. || soraPart.z > 1.94);
    vec3 printInk = diffuseColor.rgb;
    ${vinylLight}
    if (badge) {
      vec3 silver = soraBadge(vec3(.1),vMapUv*2.-1.,.63 + .22*up - .16*soraEnamel.y);
      gl_FragColor.rgb = rainLenses(silver + sheen,glint,.43) / soraEnamel.x;
    }
  #endif
`;

// Fluted glass and a glowing filament inside the actual pop-up cover. Use the same
// local coordinate on both sides even though the two covers share one geometry.
const headlight = /* glsl */ `
  vec2 uv = (vec2(abs(soraPart.x), soraPart.y) - soraLens.xy) / soraLens.zw;
  vec2 p = (2.*uv - 1.) * vec2(sign(soraPart.x),1.);
  vec3 eye = normalize(vViewPosition * mat3(modelViewMatrix));
  float aspect = soraLens.z / soraLens.w;
  float exposure = soraEnamel.x > 0. ? soraEnamel.x : 1.;
  float night = soraEnamel.y;
  bool amber = false, circular = false, twins = false;
  float mode = 1.;
  bool onTrack = soraEnamel.x > 0.;
  ${sealedBeamOptics}
`;

// The coupe's bumper indicators and wing markers: ribbed amber covers over a silvered dish and a 5 W parking bulb. The
// model gives them a flat orange texture, which close to the lens read as a card. Sizes in car metres, measured on the
// model (|x| .417-.622, y .435-.508 in the bumper; the marker runs back along the wing from z 1.94 to 1.77).
const indicator = /* glsl */ `
  if (soraPart.z > 0.) {
    bool marker = soraPart.y > .535;
    float hand = sign(soraPart.x);
    vec2 extent = marker ? vec2(.085,.0242) : vec2(.1025,.0368);
    vec2 face = marker ? vec2(1.853 - soraPart.z,soraPart.y - .5858) : vec2(abs(soraPart.x) - .5195,soraPart.y - .4713);
    vec3 across = marker ? vec3(hand * .396,0.,-.918) : vec3(hand,0.,0.);
    vec3 outward = marker ? vec3(hand * .918,0.,.396) : vec3(0.,0.,1.);
    vec3 eye = normalize(vViewPosition * mat3(modelViewMatrix));
    vec2 ray = vec2(dot(eye,across),eye.y) / clamp(dot(eye,outward),.36,1.);
    float px = max(.00004,max(fwidth(face.x),fwidth(face.y)));
    // Vertical flutes on the inside of the cover and three moulded steps.
    // Each fades to its mean before it gets as fine as a pixel.
    float fine = 1. - smoothstep(.0011,.0027,px), broad = 1. - smoothstep(.004,.011,px);
    vec2 inner = face - .0125 * ray;
    float flute = sin(inner.x * 1257.), step3 = abs(fract(inner.y / .0184 + .5) - .5) * .0368;
    vec2 bent = ray + vec2(.34 * cos(inner.x * 1257.),.0) * fine;
    // The dish stands 24 mm behind the cover: its bright lower wall and
    // the dark socket slide behind the flutes as the camera moves.
    vec2 dish = (face - .024 * bent) / extent;
    float r = length(dish * vec2(.86,1.));
    vec3 silver = vec3(.082,.088,.097) * (.8 - .5 * dish.y);
    #ifdef USE_ENVMAP
      vec3 pressed = normalize(across * (-.62 * dish.x) + vec3(0.,-.95 * dish.y,0.) + outward);
      silver += .82 * getIBLRadiance(normalize(vViewPosition),normalize(mat3(modelViewMatrix) * pressed),.21);
    #endif
    float socket = 1. - smoothstep(.13,.3,r), wall = 1. - smoothstep(.82,1.24,r);
    silver *= (.3 + .7 * wall) * (1. - .72 * socket);
    float night = soraEnamel.y;
    vec2 fromBulb = (face - .017 * bent) * vec2(44.,58.);
    float bulb = exp2(-dot(fromBulb,fromBulb)), spill = exp2(-.16 * dot(fromBulb,fromBulb));
    vec3 lens = vec3(.96,.262,.012) * (.02 + 1.25 * silver + night * (.05 + .3 * spill) * (.5 + .5 * wall));
    lens += vec3(1.,.47,.07) * (night * 1.35 * bulb);
    lens *= 1. + .3 * flute * fine - .34 * broad * (1. - smoothstep(.0005 + .4 * px,.0016 + px,step3));
    // The cover is 3 mm thick at its rim, glued into a black gasket.
    vec2 rim = extent - abs(face);
    float edge = marker ? rim.y : min(rim.x,rim.y);
    lens *= .22 + .78 * smoothstep(.0008,.0036 + px,edge);
    lens += vec3(.21,.12,.05) * (.35 + .65 * step(0.,face.y)) * (1. - smoothstep(.0,.0009 + .6 * px,abs(edge - .0045))) * broad;
    vec3 gloss = totalSpecular;
    #ifdef USE_CLEARCOAT
      gloss += material.clearcoat * (clearcoatSpecularDirect + clearcoatSpecularIndirect);
    #endif
    gl_FragColor = vec4((lens + gloss) / soraEnamel.x,1.);
  }
`;

// The window already carries wet optics. Keep the fine lettering free
// of duplicate beads and use just the broad response of its printed film.
const club = /* glsl */ `
  ${satin}
  gl_FragColor.rgb = (diffuseColor.rgb * light + .61 * sheen) / soraEnamel.x;
`;

const locks = /* glsl */ `
  ${driverLight}
  ${DRIVER_COMB}
`;
const lids = driverLight + LID_SURFACE;
const finishes = { accessory: driverLight + ACCESSORY, lids, transfer, moulding, locks, portrait, eyes, shirt, glass, mirror, roundel, headlight, indicator, club };

function shadePart(fragment: string, name: keyof typeof finishes) {
  const lights = '#include <lights_fragment_begin>', opaque = '#include <opaque_fragment>';
  const begin = fragment.indexOf(lights), end = fragment.indexOf(opaque);
  // The glass and silvering each supply all four channels from the street
  // probe, live lamps and glazing model. Keep Three's light accumulation
  // only for other views. The split follows alpha tests, normal maps and
  // studio water. Both branches still receive fog and output conversion.
  if ((name === 'glass' || name === 'mirror') && begin >= 0 && end > begin) {
    return fragment.replace(lights, `if (soraEnamel.x > 0.) { ${finishes[name]} } else {\n${lights}`)
      .replace(opaque, `${opaque}\n}`);
  }
  return fragment.replace(opaque, `${opaque}\n ${name === 'headlight' ? '' : 'if (soraEnamel.x > 0.)'} { ${finishes[name]} }`);
}

export function illustratedPart(name: keyof typeof finishes, covers?: THREE.BufferGeometry, slot = 0, frame?: THREE.Matrix4, patch?: THREE.Texture, seat?: THREE.Vector4, fit?: THREE.Vector4, reaction?: DriverReactions, identity?: DriverLikeness) {
  let lens: THREE.Vector4 | undefined;
  if (covers) {
    const points = covers.getAttribute('position');
    const box = new THREE.Box2(), point = new THREE.Vector2();
    for (let i = 0; i < points.count; i++) box.expandByPoint(point.set(Math.abs(points.getX(i)), points.getY(i)));
    lens = new THREE.Vector4(box.min.x, box.min.y, box.max.x - box.min.x, box.max.y - box.min.y);
  }
  return {
    key: `sora-illustrated-${name}` + (name === 'shirt' && patch ? '-club' : ''),
    compile(shader: THREE.WebGLProgramParametersWithUniforms) {
      shader.uniforms.soraEnamel = enamelLight;
      if (name === 'shirt') {
        if (patch) {
          shader.uniforms.soraClubPatch = { value: patch };
          shader.fragmentShader = '#define DRIVER_CLUB_PATCH\nuniform sampler2D soraClubPatch;\n' + shader.fragmentShader;
        }
        shader.uniforms.soraSuit = { value: new THREE.Color(['#f4dba9', '#405887', '#95605a', '#72949a'][slot % 4]!) };
        shader.uniforms.soraSlot = { value: slot };
        shader.uniforms.soraPlayer = player;
      }
      if (name === 'portrait' || name === 'lids') {
        const relief = skinRelief();
        shader.uniforms.soraSurface = { value: relief.map };
        shader.uniforms.soraSurfaceReady = relief.loaded;
        shader.fragmentShader = ORBIT_LIGHT + shader.fragmentShader;
      }
      if (name === 'eyes' || name === 'lids') {
        const lake = lacrimalStudy();
        shader.uniforms.soraLake = { value: lake.map };
        shader.uniforms.soraLakeReady = lake.loaded;
        shader.fragmentShader = 'uniform sampler2D soraLake;\nuniform float soraLakeReady;\n' + shader.fragmentShader;
      }
      if (name === 'lids') {
        shader.vertexShader = '#define SORA_LIDS\nvarying vec3 vMargin;\n' + shader.vertexShader;
        shader.fragmentShader = 'varying vec3 vMargin;\n' + shader.fragmentShader;
      }
      if (name === 'eyes') {
        const iris = irisStudy();
        shader.uniforms.soraIris = { value: iris.map };
        shader.uniforms.soraIrisReady = iris.loaded;
        shader.fragmentShader = 'uniform sampler2D soraIris;\nuniform float soraIrisReady;\n' + shader.fragmentShader;
      }
      if (name === 'portrait' || name === 'eyes' || name === 'lids') {
        if (name === 'portrait') fitLips(shader);
        fitSkin(shader);
      }
      if (name === 'portrait') {
        shader.fragmentShader = 'uniform sampler2D soraPlanes;\nuniform float soraPlanesReady;\n' + shader.fragmentShader;
        shader.fragmentShader = 'uniform sampler2D soraShadeSheet;\nuniform float soraShadeReady;\n' + shader.fragmentShader;
        shader.fragmentShader = 'uniform sampler2D soraCastSheet;\nuniform float soraCastReady;\nuniform vec4 soraCast;\n' + shader.fragmentShader;
      }
      if (lens) shader.uniforms.soraLens = { value: lens };
      if (name === 'headlight') fitBeamShader(shader);
      if (name === 'indicator') shader.fragmentShader = 'uniform mat4 modelViewMatrix;\n' + shader.fragmentShader;
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 soraPart;\nvoid main() {\n soraPart = position;');
      shader.fragmentShader = shader.fragmentShader.replace('void main() {',
        'varying vec3 soraPart;\nuniform vec4 soraLens;\nuniform vec3 soraSuit;\nuniform float soraPlayer, soraSlot;\nuniform vec2 soraEnamel;\nvoid main() {');
      shader.fragmentShader = shadePart(shader.fragmentShader,name);
      if (name === 'portrait' || name === 'eyes' || name === 'shirt' || name === 'locks' || name === 'lids' || name === 'accessory') {
        lightCabin(shader, frame ?? new THREE.Matrix4(), lensLighting);
        // The same vertex transform is shared by all parts of the seated
        // figure. Only the fringe consumes the extra comb coordinates.
        shader.vertexShader = 'attribute vec4 soraLay;\nvarying vec4 soraFibre;\nvarying vec2 soraComb;\n' + shader.vertexShader
          .replace('soraPart = position;', 'soraPart = position;\n soraComb = uv; soraFibre = soraLay;');
        const driver = identity ?? new DriverLikeness(slot);
        if (name === 'locks') {
          fitGroom(shader);
          driver.bindLocks(shader);
        }
        fitSculpt(shader, driver, name === 'portrait');
        const role = '#define SORA_SEATED_CAST\nuniform float soraActor;\nuniform vec4 soraFeatures, soraArch;\n'
          + EYE_FIT + SEATED_CONTACT;
        shader.vertexShader = role + shader.vertexShader;
        shader.fragmentShader = role + shader.fragmentShader;
        // Apply the torso lean after skinning. Keep the wrists free to steer.
        shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', /* glsl */ `
          // Lower the seat without compressing the skull. Undo the group
          // scale about the eye line and stop the lean at the neck.
          #ifdef USE_SKINNING
            transformed = transformed * soraSeatFrame.w + soraSeatFrame.xyz;
          #endif
          ${SEATED_SCULPT}
          ${MOVE_FACE}
          float headFit = smoothstep(.907,.976,soraPart.y);
          // Spread the lean and vertical stretch down to the collar.
          // A short transition folds the throat under the chin in the
          // seated pose. Keep the shoulders and belt on the torso fit.
          float carry = headFit;
          if (soraActor >= 0.) {
            float neck = (1.-smoothstep(.062,.116,abs(soraPart.x+.3528)))
              * (1.-smoothstep(-.109,-.045,soraPart.z));
            carry = mix(carry,smoothstep(.864,.976,soraPart.y),neck);
            headFit = mix(headFit,smoothstep(.847,.976,soraPart.y),neck);
          }
          float back = mix(soraPart.y,1.0858,carry);
          transformed.z += soraSeatFrame.w * .32 * max(0., back - .76) * (1. - smoothstep(.02,.22,soraPart.z));
          float seatStretch = soraSeatFrame.w * headFit * (1. / .83 - 1.);
          transformed.y += seatStretch * (soraPart.y - 1.0858);
          #include <project_vertex>`);
        poseDriver(shader, seat ?? new THREE.Vector4(1,0,0,0), fit, reaction, name === 'locks');
        if (name === 'accessory') {
          shader.defines = { ...shader.defines, SORA_ACCESSORY: 1 };
          shader.fragmentShader = 'varying vec2 soraComb;\n' + shader.fragmentShader;
        }
      }
      if (name === 'portrait' || name === 'shirt') {
        shader.fragmentShader = GLOVE_GLSL + (name === 'shirt' ? GLOVE_CUFF_GLSL : GLOVE_HAND_GLSL) + shader.fragmentShader;
      }
      if (name === 'roundel') shader.fragmentShader = SORA_BADGE_GLSL + shader.fragmentShader;
      if (name === 'club') {
        shader.uniforms.soraWet = wet;
        shader.fragmentShader = 'uniform float soraWet;\n' + shader.fragmentShader;
      }
      if (name === 'moulding' || name === 'transfer' || name === 'roundel') addReflection(shader);
      if (name === 'mirror') {
        Object.assign(shader.uniforms, rearUniforms);
        shader.vertexShader = shader.vertexShader.replace('void main() {', `varying vec3 soraSilver;
          varying vec3 soraRear;
          uniform vec4 soraRearMount;
          void main() {
            #ifdef SORA_FITTED_MIRROR
              vec2 lens = uv;
            #else
              vec2 lens = (position.xy - vec2(sign(position.x) * .859,.889)) / vec2(.17,.10);
            #endif
            mat4 mount = modelMatrix;
            #ifdef USE_INSTANCING
              mount *= instanceMatrix;
            #endif
            soraSilver = mat3(mount) * vec3(vec2(.228,.134) * lens,0.);
            #ifdef SORA_FITTED_MIRROR
              lens /= .81;
            #endif
            bool seated = distance(mount[3].xyz,soraRearMount.xyz) < .24;
            soraRear = vec3(lens, seated ? soraRearMount.w : 0.);`);
        shader.fragmentShader = shader.fragmentShader.replace('void main() {',
          REAR_GLSL + '\nvarying vec3 soraSilver;\nvarying vec3 soraRear;\nvoid main() {');
        addReflection(shader);
      }
      if (name === 'glass') {
        shader.uniforms.soraCabinPlanes = cabinPlanes;
        shader.vertexShader = shader.vertexShader.replace('void main() {', /* glsl */ `
          varying vec4 soraCrown;
          #ifdef SORA_PERIOD_GLASS
            attribute vec4 _pane;
            varying vec4 soraPane;
          #endif
          #ifdef SORA_COUPE_GLASS
            uniform vec4 soraCabinPlanes[${cabinPlanes.value.length}];
          #endif
          void main() {
            #ifdef SORA_PERIOD_GLASS
              soraPane = _pane;
            #endif
            // In the coupe's local frame each sloped pane occupies a
            // separate plane band, even at the radiused edges of the cut.
            #ifdef SORA_COUPE_GLASS
              // The isolated car buffer has no street behind the glass.
              // Leave that pixel to the world when looking out from inside.
              // The transposed normal matrix undoes the view's linear part.
              vec3 eye = -modelViewMatrix[3].xyz * normalMatrix;
              vec4 sampleEye = vec4(abs(eye.x),eye.yz,1.);
              bool cockpit = true;
              for (int i = 0; i < ${cabinPlanes.value.length}; ++i) {
                cockpit = cockpit && dot(sampleEye,soraCabinPlanes[i]) < 0.;
              }
              // The instrument covers are separate shells under the sill.
              if (cockpit && (position.y >= ${COUPE_WINDOW_LIMITS.height} || abs(position.x) >= ${COUPE_WINDOW_LIMITS.side})) {
                gl_Position = vec4(2.,2.,2.,1.);
                return;
              }
              float rear = step(1.545,position.y - .38*position.z);
              float front = step(1.23,position.y + .56*position.z);
            #else
              float endPane = 1. - step(${PERIOD_WINDOW_LIMITS.normalX},abs(normal.x));
              float rear = endPane * step(position.z,${PERIOD_WINDOW_LIMITS.roofZ});
              float front = endPane - rear;
            #endif
            float edge = position.x * position.x;
            float bow = position.x * (.073 + (.12 + 1.12*rear + .39*front) * edge);
            vec3 curve = vec3(bow, .14 * (position.y - 1.) - (.49*rear + .16*front)*edge, .072*position.z);
            #ifdef SORA_COUPE_GLASS
              // The glass rolls over the last hand's breadth to meet the seal.
              float corner = rear * smoothstep(.26,.57,abs(position.x));
              curve.x += .43 * corner * position.x;
              curve.y -= .16 * corner;
            #endif
            soraCrown = vec4(mat3(modelMatrix) * curve, rear - front);`);
        shader.fragmentShader = shader.fragmentShader.replace('void main() {', /* glsl */ `
          varying vec4 soraCrown;
          #ifdef SORA_PERIOD_GLASS
            varying vec4 soraPane;
          #endif
          ${GLASS_DROPS_GLSL}
          // Round the join between adjacent cuts without moving the straight seals.
          float paneCorner(float a, float b) {
            float r = .038;
            float k = max(0.,r - abs(a - b));
            return min(a,b) - .25 * k*k/r;
          }
          void main() {`);
        addReflection(shader);
      }
    },
  };
}
