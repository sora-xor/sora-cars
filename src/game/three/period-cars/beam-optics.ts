import type * as THREE from 'three';
import { CAR_WATER_GLSL } from '../real/car-water';

// A binary16 surface tag, outside both reserved mask intervals. A fitted
// lens shades its own reflector so the race pass can use its linear HDR
// colour directly, even below the bumper or on a broken pop-up.
export const BEAM_ALPHA = .8359375;
export const beamWater = { value: 0 };

export function fitBeamShader(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.beamWater = beamWater;
  shader.vertexShader = 'varying vec2 beamPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n beamPoint = position.xy;');
  shader.fragmentShader = CAR_WATER_GLSL + 'uniform float beamWater; varying vec2 beamPoint; uniform mat4 modelViewMatrix;\n' + shader.fragmentShader;
}

// Local +Z is the beam axis. p spans the aperture from -1 to 1. The
// reflector, filament and inner surface of the glass are separate optical
// planes. Flute pitch is measured across the lens, never on the screen.
export const sealedBeamOptics = /* glsl */ `
  // Drops sit on the outer face in model metres. Bend the transmitted
  // ray before looking up the filament so water distorts the hot spot.
  float footprint = max(length(dFdx(beamPoint)),length(dFdy(beamPoint)));
  vec3 bead = vec3(0.);
  if (onTrack && beamWater > 0. && footprint < .012) {
    bead = coatBeads(beamPoint,footprint,.84 * beamWater);
    float coverage = bead.z * (1. - smoothstep(.41,1.21,dot(bead.xy,bead.xy)));
    eye = normalize(eye + vec3(.38 * coverage * bead.xy,0.));
  }
  vec2 face = p * vec2(aspect,1.);
  float px = max(.0005,max(fwidth(face.x),fwidth(face.y)));
  float cut = 1. - smoothstep(.032,.16,px);
  float bevel = min(.17,.16*aspect);
  vec2 corner = abs(face) - vec2(aspect,1.) + bevel;
  float edge = circular ? 1. - length(p) : bevel - length(max(corner,vec2(0.))) - min(0.,max(corner.x,corner.y));
  float depth = clamp(eye.z,.49,1.);
  // Transmitted ray in n=1.51 glass. The lower spreader fans the light
  // wider, with alternating moulded steps above the cut-off.
  vec2 entry = face - .066 * eye.xy * inversesqrt(2.28 - dot(eye.xy,eye.xy));
  float row = floor(3. * entry.y + .36);
  float lower = 1. - smoothstep(-.14-px,-.12+px,entry.y);
  float pitch = (circular ? 34.56 : amber ? 21.99 : 28.27);
  float phase = entry.x * pitch + 1.57*mod(row,2.);
  float spread = sin(phase), ridge = cos(phase);
  float crossCut = sin(18.85*entry.y + 2.26);
  vec2 slope = vec2((.108 + lower*.092)*spread, .049*crossCut) * cut;
  if (amber) slope += .21 * sin(entry*vec2(34.,31.)) * cut;
  vec2 ray = eye.xy / depth + slope;
  vec2 axis = entry;
  if (twins) axis.x -= sign(p.x) * .5*aspect;
  vec2 shape = vec2(mix(1.,twins ? .52*aspect : aspect,.77),1.);
  vec2 bowl = (axis - ray*.79) / shape;
  float r = length(bowl);
  // Reflect the actual room in the concave silvered pressing. The dark
  // socket and the bright return just inside the gasket travel with it.
  vec3 concave = normalize(vec3(-bowl * 1.23,1.));
  vec3 silver = vec3(.076,.084,.094) * (.78 - .44*bowl.y);
  #ifdef USE_ENVMAP
    vec3 curved = normalize(mat3(modelViewMatrix)*concave);
    vec3 incident = normalize(mat3(modelViewMatrix)*vec3(ray,1.));
    silver += .73*getIBLRadiance(incident,curved,.115 + .09*lower);
  #endif
  float lip = 1. - smoothstep(.008,.046+px,abs(r-.88));
  float socket = 1. - smoothstep(.14,.21+px,r);
  float well = 1. - smoothstep(.79,1.12,r);
  silver *= (.21+.79*well) * (1.-.95*socket);
  silver += vec3(.14 + .13*bowl.y) * lip;
  vec2 lamp = (axis - .44*ray)*vec2(.83,1.);
  vec2 coil = lamp * vec2(5.3,23.);
  float wire = exp2(-dot(coil,coil));
  float hot = exp2(-27.*dot(lamp,lamp));
  float focus = .08 + .92*smoothstep(.42,.99,eye.z);
  float outputLevel = mix(.016,1.,mode) * (.36 + night*1.19);
  vec3 bulb = emissive * (.47 + .53*focus) * outputLevel;
  float caustic = .5 + .5 * cos(27.*r - 6.*eye.y);
  vec3 lens = silver * (1.-.55*night) + bulb *
    (.026 + well * (.115 + .165*caustic + .086*lower) + 2.15*hot + 6.2*wire + .21*lip);
  if (amber) lens = vec3(.92,.19,.008) * (.17 + 1.42*silver + .19*well + .27*hot);
  // The diffusion pattern loses contrast before becoming subpixel.
  float stepLine = smoothstep(.445-.3*px,.49,abs(fract(3.*entry.y+.36)-.5));
  float flutes = .27*ridge + .103*crossCut + .135*ridge*crossCut;
  float groove = pow(max(0.,-ridge),9.);
  lens *= 1. + cut * (flutes - .23*stepLine - .26*groove);
  // Rolled edge of the retaining band. Its normal turns through the
  // studio light along a much smaller radius than the glass itself.
  vec2 outwards = circular ? p : sign(p)*max(vec2(.0001),corner);
  vec3 band = normalize(vec3(outwards * ((.86 - 22.*edge) / max(.0001,length(outwards))),1.));
  vec3 rim = vec3(.047,.05,.052);
  #ifdef USE_ENVMAP
    if (edge < .11) rim += .62*getIBLRadiance(normalize(vViewPosition),normalize(mat3(modelViewMatrix)*band),.147);
  #endif
  float weld = 1. - smoothstep(.002,.01+.45*px,abs(edge-.094));
  rim *= .09 + .91*smoothstep(.0,.018+px,edge)*(1.-smoothstep(.046,.067+px,edge));
  lens = mix(rim,lens,smoothstep(.074,.098+px,edge));
  lens += vec3(.19,.17,.14) * (.9+.65*p.y)*weld*cut;
  float grazing = pow(1. - clamp(dot(normal,normalize(vViewPosition)),0.,1.),5.);
  vec3 sheen = totalSpecular;
  #ifdef USE_CLEARCOAT
    sheen += material.clearcoat * (clearcoatSpecularDirect + clearcoatSpecularIndirect);
  #endif
  lens *= 1. - .91*grazing;
  lens += sheen / (1. + .23*sheen);
  vec3 farLamp = amber ? vec3(.68,.18,.015) : emissive * (.32 + .15*mode + night*.44);
  lens = mix(lens,farLamp,smoothstep(.14,.84,px));
  if (bead.z > 0.) lens = beadLight(lens,.22 + .52 * bulb + min(sheen,vec3(.95)),bead,.72);
  gl_FragColor = vec4(max(lens,vec3(0.)) / exposure, onTrack ? ${BEAM_ALPHA} : 1.);
`;
