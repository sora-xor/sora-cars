import { carPartBytes } from './car-part-bytes';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addDetailLevels } from '../detail-levels';
import { decodeModel } from '../period-city/baked-model';
import { enamelLight, lensLighting } from './car-enamel';
import { SORA_BADGE_GLSL, SORA_INLAY_GLSL } from './car-badge';
import { CAR_WATER_GLSL } from './car-water';
import { realFrame } from './frame';
import { RUBBER_ALPHA, ALLOY_ALPHA, BRAKE_ALPHA } from './wheel-exposure';

/** One outboard face along +X. A half turn around Y fits the opposite side
 * without mirroring either the mould lettering or the winding of the spokes. */
export class CoupeWheels {
  readonly radius: number;
  readonly shadow: THREE.BufferAttribute | undefined;
  constructor(readonly radial: THREE.BufferGeometry, readonly alloy: THREE.BufferGeometry) {
    radial.computeBoundingBox();
    this.radius = radial.boundingBox!.max.y;
    this.shadow = casingShadow(radial);
  }

  fit(mesh: THREE.Mesh, centre: THREE.Vector3) {
    if (centre.x < 0) mesh.rotation.y = Math.PI;
    // The original axle sits 2 mm higher than the nominal 195/60 R15.
    // Match its rolling radius without widening the section or shifting track.
    mesh.scale.y = mesh.scale.z = centre.y / this.radius;
  }
}

// Keep the actual vertices on the two shoulders, bead seats and crown.
// The letter faces, mould ribs and sipes occupy much less than a texel
// on the directional shadow map. No second set of vertices is uploaded.
function casingShadow(radial: THREE.BufferGeometry) {
  const contour: [number,number][] = [[-.077,.181],[-.084,.201],[-.097,.258],[-.093,.276],
    [-.085,.294],[-.075,.301],[-.041,.305],[0,.3075]];
  for (let j = contour.length - 2; j >= 0; j--) contour.push([-contour[j]![0],contour[j]![1]]);
  const steps = 48;
  const points = radial.getAttribute('position');
  const best = new Float32Array(steps * contour.length).fill(Infinity);
  const pick = new Uint32Array(best.length);
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
    const theta = Math.atan2(z,y);
    const angle = Math.round(theta*steps/(2*Math.PI));
    const radius = Math.hypot(y,z);
    const tangent = .2 * radius * (theta - angle*2*Math.PI/steps);
    const k = (angle + steps) % steps;
    for (let j = 0; j < contour.length; j++) {
      const [axial, r] = contour[j]!, q = k + j*steps;
      const d2 = (x-axial)**2 + (radius-r)**2 + tangent*tangent;
      if (d2 < best[q]!) { best[q] = d2; pick[q] = i; }
    }
  }
  // An older offline wheel with a different section keeps its own LOD.
  if (best.some(e => e > .014**2)) return;
  const indices: number[] = [];
  for (let j = 0; j < contour.length-1; j++) for (let i = 0; i < steps; i++) {
    const a = j*steps+i, b = j*steps+(i+1)%steps;
    indices.push(pick[a]!,pick[b]!,pick[a+steps]!,pick[b]!,pick[b+steps]!,pick[a+steps]!);
  }
  return points.count <= 65536 ? new THREE.Uint16BufferAttribute(indices,1) : new THREE.Uint32BufferAttribute(indices,1);
}

// The narrow air gap beyond the disc sees the back of the wheel well.
// Give it a pressed dust shield behind the caliper. Its own tag lets a
// passing spoke cover this dark crescent during the angular exposure.
// It shares the existing draw and LODs. The shield is axisymmetric, so
// rotating its vertices around the axle leaves it stationary in the image.
function addDustShield(alloy: THREE.BufferGeometry) {
  const ring = new THREE.RingGeometry(.089, .206, 64).rotateY(Math.PI / 2).translate(-.121, 0, 0);
  ring.deleteAttribute('uv');
  const count = ring.getAttribute('position').count;
  const colour = new THREE.Uint16BufferAttribute(new Uint16Array(count * 4), 4, true);
  const finish = new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3);
  for (let i = 0; i < count; i++) {
    colour.setXYZW(i, .014, .015, .018, 1);
    finish.setXYZ(i, .16, .68, -1);
  }
  ring.setAttribute('color', colour);
  ring.setAttribute('_finish', finish);
  return mergeGeometries([alloy, ring]) ?? alloy;
}

async function loadPart(base: string, name: string) {
  // The original K casting and its replacement share an asset path. Check
  // the cached pair once per fleet so a warm reload picks up the SORA cast.
  const source = await decodeModel(await carPartBytes(base, `komachi/${name}.glb`, 'no-cache'));
  const geometry = name === 'alloy' ? addDustShield(source) : source;
  await addDetailLevels(geometry);
  return geometry;
}

// Keep a matched pair. An old cache containing just one of the two would
// otherwise put the original low profile tyre around a much smaller rim.
let shared: Promise<CoupeWheels | undefined> | undefined;
export function loadCoupeWheels(base: string): Promise<CoupeWheels | undefined> {
  return shared ??= Promise.all([loadPart(base, 'radial'), loadPart(base, 'alloy')])
    .then(([radial, alloy]) => new CoupeWheels(radial, alloy))
    .catch(error => {
      shared = undefined;
      console.warn('Keeping the original coupe wheels.', error);
      return undefined;
    });
}

// These uniforms stay dormant when the same car is drawn into a mirror or
// another renderer. Wetness follows water left on the road after rain stops.
const wheelWater = { get value() { return Math.max(realFrame.wetness, realFrame.rain); } };

const wheelVaryings = /* glsl */ `
  varying vec3 wheelPoint;
  varying vec3 wheelCoat;
  varying vec4 wheelWorld;
  varying vec3 wheelSpoke;
`;

/** Keep the baked metal, rubber compounds and moulding in their authored
 * coordinate frame. Use world-space lighting so a turning wheel carries its
 * lettering with it, while the bright side stays under the lamp. */
export const wheelFinish = {
  key: 'komachi-wheel-v5',
  compile(shader: THREE.WebGLProgramParametersWithUniforms, garage = false) {
    shader.uniforms.wheelLight = enamelLight;
    shader.uniforms.wheelWater = wheelWater;
    Object.assign(shader.uniforms, lensLighting);
    const studAxes = garage ? `
      // Garage studs lie on a 105 mm circle, rotated by pi/8.
      const vec2 first = vec2(.04850368,.02009088);
      const vec2 second = vec2(-.02009088,.04850368);` : `
      const vec2 first = vec2(.05715,.0);
      const vec2 second = vec2(.0,.05715);`;
    // The garage casts have no baked attributes. Their enamel uses the
    // centre of the UV atlas and the unwrapped silver has UV (0,0).
    const coat = garage ? `
      #ifdef USE_MAP
        wheelCoat = uv.x > .1 ? vec3(.08,.19,0.) : vec3(.83,.2,0.);
      #else
        wheelCoat = vec3(.58,.34,0.);
        // A slight crown breaks up the reflection across the flat cast spokes.
        if (objectNormal.x > .98) objectNormal = normalize(vec3(1.,position.yz * .87));
      #endif
    ` : 'wheelCoat = _finish;';
    shader.vertexShader = wheelVaryings + (garage ? '' : 'attribute vec3 _finish;\n') + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        ${coat}
        // The crowns on the six-flat nuts are shallow domes. Keep the
        // hexagonal sides sharp but smooth the fan at each closed end.
        if (wheelCoat.x > .67 && length(position.yz) < .071 && objectNormal.x > .8) {
          ${studAxes}
          vec2 delta = vec2(dot(position.yz,first),dot(position.yz,second));
          vec2 pin = abs(delta.x) > abs(delta.y) ? sign(delta.x)*first : sign(delta.y)*second;
          vec2 offset = position.yz - pin;
          if (length(offset) < ${garage ? '.00682' : '.00915'}) {
            objectNormal = normalize(vec3(1.,offset * ${garage ? '85.' : '29.'}));
          }
        }
        // A shallow convex clear coat spans the inlay and the red field.
        // The radial slope is continuous as the two materials rotate.
        if (wheelCoat.x > .04 && wheelCoat.x < .10 && objectNormal.x > .9) {
          objectNormal = normalize(vec3(1.,position.yz * 5.2));
        }`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        wheelPoint = position;
        mat4 wheelPose = modelMatrix;
        #ifdef USE_INSTANCING
          wheelPose *= instanceMatrix;
        #endif
        wheelSpoke = mat3(wheelPose) * vec3(0.,position.yz);`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        wheelWorld.xyz = (wheelPose * vec4(transformed,1.)).xyz;
        wheelWorld.w = wheelWorld.y - wheelPose[3].y;`);
    shader.fragmentShader = wheelVaryings + SORA_INLAY_GLSL + CAR_WATER_GLSL + /* glsl */ `
      uniform vec2 wheelLight;
      // Smooth the foundry grain across cell boundaries. Two independent
      // projections of the alloy keep detail along the sides of spokes
      // as well as on the outward faces. The wheel frame turns with it.
      float alloyGrain(vec2 p) {
        vec2 t = fract(p);
        t = t*t*(3.-2.*t);
        vec2 base = mod(floor(p), 251.);
        vec4 k = dot(base,vec2(1.,73.)) + vec4(0.,1.,73.,74.);
        vec4 h = fract(k*.1031);
        h *= h+33.33;
        h = fract(h*(h+h));
        return mix(mix(h.x,h.y,t.x),mix(h.z,h.w,t.x),t.y)-.5;
      }
      uniform float wheelWater;
      uniform vec4 layerStreetLights[4];
      uniform vec3 layerStreetColour;
    ` + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        bool rubber = wheelCoat.x < .04;
        float radius = length(wheelPoint.yz);
        float cellSize = max(length(dFdx(wheelPoint)),length(dFdy(wheelPoint)));
        float closeWheel = 1. - smoothstep(.0028,.010,cellSize);
        vec3 radial = wheelSpoke / max(.0001,length(wheelSpoke));
        float shoulder = smoothstep(.276,.302,radius);
        float wall = smoothstep(.08,.096,abs(wheelPoint.x));
        float proud = smoothstep(.199,.235,radius) * (1. - shoulder) * wall;
        float lettering = 1. - smoothstep(.63,.70,wheelCoat.y);
        vec2 mouldSlope = vec2(0.);
        #if defined(USE_BUMPMAP) && defined(USE_MAP)
          // The garage radial carries both SORA and construction marks in
          // its height map. Reuse the filtered sample from map_fragment.
          lettering = smoothstep(.39,.64,sampledDiffuseColor.r) * proud;
        #endif
        float cut = smoothstep(.68,.8,wheelCoat.x);
        float film = wheelWater * (rubber ? (.56 * shoulder + .94 * proud) : .36);
        float roughnessFactor = clamp(wheelCoat.y - film * (rubber ? .44 : .17),.13,.95);
        // Fine lathe tracks on the alloy and concentric mould ribs on the
        // sidewall disappear before they can alias into a distant wheel.
        float pitch = rubber ? .0046 : .00128;
        float relief = sin(radius * (6.2831853 / pitch)) * (1. - smoothstep(.18,.55,fwidth(radius)/pitch));
        // Turn marks follow the polished lip. Never run them across
        // the nuts and washers mounted on top of the machined flange.
        float ridges = relief * (rubber ? proud * (1. - lettering) : .44 * cut * smoothstep(.071,.085,radius));
        roughnessFactor += .042 * ridges;
        float castShade = 1.;
        float toolSlope = .0;
        if (rubber) {
          float shoulderBlock = smoothstep(.285,.296,radius);
          vec2 p = wheelPoint.yz;
          // Slightly mottled carbon-black compound. The noise is fixed to
          // the carcass and suppressed once the grain is smaller than a cell.
          vec2 grain = floor(p * 415.);
          vec3 seed = fract(vec3(grain.xyx) * vec3(.1031,.11369,.13787));
          seed += dot(seed,seed.yzx + 19.19);
          float speck = fract((seed.x + seed.y) * seed.z) - .5;
          float grainScale = 1. - smoothstep(.0009,.0029,length(fwidth(p)));
          float grainLevel = speck * grainScale * proud;
          roughnessFactor += .13 * grainLevel;
          diffuseColor.rgb *= 1. + .19 * grainLevel;
          float blocks = 10.185916 * atan(p.y,p.x);
          float phase = blocks + abs(wheelPoint.x) * 12.;
          float groove = (1. - smoothstep(.03,.095,abs(fract(phase) - .5))) *
            (1. - smoothstep(.21,.6,fwidth(phase))) * shoulderBlock;
          // Mould parting line and the clipped vent tips below the shoulder.
          // The lip is a little burnished next to the keyed sidewall.
          float seam = radius - .280;
          vec2 nib = vec2(.055 * (fract(.5*blocks) - .5), seam + .0032);
          float tip = (1. - smoothstep(.0006,.0018,length(nib))) * closeWheel;
          float edge = (1. - smoothstep(.0003,.0018,abs(seam))) * closeWheel;
          mouldSlope.y += .118 * edge * clamp(seam*1400.,-1.,1.) + .026 * ridges;
          mouldSlope += tip * nib * 200.;
          float mould = proud * (1. - lettering);
          float bloom = sin(103.*p.x + sin(54.*p.y))*sin(83.*p.y+41.*p.x);
          bloom += .47 * sin(329.*p.y+173.*p.x)*sin(211.*p.x-192.*p.y);
          bloom *= closeWheel * mould;
          roughnessFactor += .045*bloom - .101*edge - .037*lettering;
          diffuseColor.rgb *= 1. + .075*bloom + .22*edge - .32*tip;
          diffuseColor.rgb *= (1. + .16 * ridges + .36 * lettering - .47 * groove) * (1. - .28 * film);
        } else {
          // Preserve the garage finish switch without flattening the valve,
          // zinc nuts and enamel centre cap into the same polished metal.
          #ifndef USE_ROUGHNESSMAP
            roughnessFactor += (roughness - .30) * .32;
          #endif
          // Cast alloy has a fine granular skin under the clear coat.
          // Sample it in the wheel frame and fade it with distance.
          if (cellSize < .0014 && wheelCoat.x > .25) {
            float grain = alloyGrain(1371.*(wheelPoint.yz + wheelPoint.x*vec2(.7,-.4)));
            vec2 fleck = wheelPoint.yz + wheelPoint.x*vec2(-.53,.86);
            grain += 1.4 * alloyGrain(mat2(3491.,2167.,-2167.,3491.)*fleck)
                   * (1. - smoothstep(.00009,.00038,cellSize));
            grain *= 1. - smoothstep(.00028,.0014,cellSize);
            roughnessFactor += grain * mix(.072,.033,cut);
            diffuseColor.rgb *= 1. + .049 * grain;
          }
          diffuseColor.rgb *= 1. + .10 * ridges;
          // Occlusion in the four pressed sockets and at the spoke roots.
          // Keep the closed nuts and the enamel out of the recess.
          ${studAxes}
          vec2 seats = abs(vec2(dot(wheelPoint.yz,first),dot(wheelPoint.yz,second))) / length(first);
          float seat = length(vec2(max(seats.x,seats.y) - length(first),min(seats.x,seats.y)));
          float well = smoothstep(.007,.010,seat) * (1. - smoothstep(.011,.016,seat));
          float root = smoothstep(.066,.069,radius) * (1. - smoothstep(.069,.089,radius));
          castShade -= (.52 * well + .29 * root) * closeWheel;
          diffuseColor.rgb *= castShade;
          // A finer tool pitch on the mounting face. Displace the
          // specular lobe radially. Stop before each washer and bore,
          // leaving the polished nuts and vitreous enamel untouched.
          float flange = smoothstep(.036,.041,radius)*(1.-smoothstep(.061,.066,radius));
          flange *= smoothstep(.0122,.014,seat)*smoothstep(.24,.47,wheelCoat.x);
          if (flange > .0 && cellSize < .00043) {
            float phase = radius * 10134.;
            float weight = flange * (1. - smoothstep(.00014,.00043,cellSize));
            toolSlope = .009 * sin(phase + .27*sin(radius*703.))*weight;
            roughnessFactor += (.011*cos(phase) + .009*sin(radius*1609.))*weight;
          }
        }
      `)
      .replace('#include <metalnessmap_fragment>', garage ? `
        #ifdef USE_METALNESSMAP
          float metalnessFactor = wheelCoat.x;
        #else
          float metalnessFactor = metalness;
        #endif
      ` : 'float metalnessFactor = wheelCoat.x;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        if (rubber) {
          vec3 along = mat3(viewMatrix) * radial;
          vec3 across = cross(along,normal);
          normal = normalize(normal + mouldSlope.x * across + mouldSlope.y * along);
        } else if (toolSlope != .0) {
          normal = normalize(normal + toolSlope*(mat3(viewMatrix) * radial));
        }
        if (wheelCoat.x > .04 && wheelCoat.x < .10) {
          ${garage ? `#ifdef USE_MAP
            soraInlay(.5 + (vMapUv - .5)*vec2(1.,-1.)/.75, -vViewPosition, normal, diffuseColor.rgb, roughnessFactor);
          #endif` : `soraInlay(.5 - wheelPoint.zy/.063, -vViewPosition, normal, diffuseColor.rgb, roughnessFactor);`}
        }`)
      .replace('#include <opaque_fragment>', /* glsl */ `#include <opaque_fragment>
        // The lathe cut scatters along a radius. Its broad pair of glints
        // follows the light across the wheel, never an individual spoke.
        vec3 viewSpoke = mat3(viewMatrix) * radial;
        vec2 key = normalize(vec2(-.42,.91) + .36*normalize(vViewPosition).xy);
        float sweep = abs(dot(viewSpoke.xy,key)) / max(.4,length(viewSpoke.xy));
        float fan = pow(min(1.,sweep),10.);
        float turned = cut * smoothstep(.08,.19,diffuseColor.r) * smoothstep(.073,.085,radius);
        float satin = smoothstep(.26,.45,wheelCoat.x) * (1. - cut) * smoothstep(.0,.04,wheelPoint.x);
        float polish = turned * (.64 + .36*closeWheel) * (1. + .16*ridges);
        if (wheelLight.x > 0.) {
          vec3 n = inverseTransformDirection(normal,viewMatrix);
          vec3 eye = normalize(cameraPosition - wheelWorld.xyz);
          vec3 ray = reflect(-eye,n);
          float fresnel = pow(1. - clamp(dot(n,eye),0.,1.),4.);
          float sky = smoothstep(-.08,.8,ray.y);
          float up = smoothstep(-.6,.85,n.y);
          float arch = smoothstep(.115,.30,wheelWorld.w);
          float cavity = rubber ? smoothstep(.191,.216,radius) : smoothstep(-.06,.055,wheelPoint.x);
          float ao = (.43 + .57 * cavity) * (1. - .62 * arch) * (.39 + .61 * smoothstep(-.306,-.23,wheelWorld.w));
          vec3 base = outgoingLight * wheelLight.x;
          ${garage ? `
          #ifndef USE_MAP
            // The wide satin faces see some neutral skylight even in raking
            // sun. Preserve the chosen wheel paint and the moving lamp colour.
            const vec3 luma = vec3(.2126,.7152,.0722);
            vec3 fill = diffuseColor.rgb * dot(base,luma) / max(.1,dot(diffuseColor.rgb,luma));
            base = mix(base,.76 * fill,.63 * (1. - wheelLight.y));
          #endif` : ''}
          float peak = max(base.r,max(base.g,base.b));
          vec3 finish = base / (1. + .91 * peak);
          vec3 cool = mix(vec3(.83,.89,1.),vec3(.55,.68,.99),wheelLight.y);
          float gloss = 1. - roughnessFactor;
          if (rubber) {
            finish += diffuseColor.rgb * (.26 + .40 * up + .15 * proud);
            finish += cool * (.003 + .013 * sky + .012 * up) * (.46 + film + .35 * lettering);
            finish += cool * (.04 + .16 * film) * fresnel * (.25 + sky);
            // Two changes in curvature across the bulged sidewall give the
            // damp shoulder a narrow catch and the bead a softer roll-off.
            float roll = 1. - smoothstep(.001,.022,abs(radius - .261));
            float bead = 1. - smoothstep(.004,.025,abs(radius - .209));
            float wrap = smoothstep(-.32,.66,wheelWorld.w / max(radius,.001));
            finish += cool * wall * (roll + .63 * bead) * (.003 + .010 * wrap + .018 * wrap * film);
            // Soft return across the shoulder, a narrow shadow where the
            // rubber curls under the rim and light on the upper die edges.
            float fold = 1. - smoothstep(.002,.012,abs(radius - .204));
            float flank = 1. - smoothstep(.005,.022,abs(radius - .279));
            finish *= 1. - wall * (.32*fold + .17*flank) * closeWheel;
            finish += cool * (.018 + .024*film) * max(0.,n.y-.18) * (flank*wall + lettering);
          } else {
            // A warm road under a cool sky gives the rounded cast spokes
            // and the polished lip a distinct moving horizon.
            vec3 bounce = mix(vec3(.23,.17,.14),cool,smoothstep(-.33,.24,ray.y));
            finish += diffuseColor.rgb * (.071 + .24 * up + .34 * sky) * bounce;
            finish += bounce * wheelCoat.x * gloss * (.025 + .082 * sky + .21 * fresnel);
            float edge = 1. - smoothstep(.01,.19,abs(ray.y - .39));
            finish += cool * edge * gloss * gloss * wheelCoat.x * (.23 + .12 * cut);
            // The bent lip picks up a hard sky line. On softer cast
            // shoulders it broadens, breaking at the dark shop eaves.
            float horizon = ray.y + .17*ray.x - .11*ray.z;
            float strip = 1. - smoothstep(.011,.056+.23*roughnessFactor,abs(horizon-.155));
            float eaves = 1. - smoothstep(.036,.165,abs(horizon+.025));
            float metal = satin + polish;
            finish *= 1. - .24 * metal * eaves;
            finish += cool * gloss * (.13 * strip * metal + (.17*fan + .28*fan*fan*fan)*polish);
            finish += mix(diffuseColor.rgb,cool,.48) * satin * (.027 + .093*edge + .051*fan);
            finish *= castShade;
            // The red disc and raised white inlay are dielectric enamel.
            // Give them diffuse skylight even when the metal reflects asphalt.
            if (wheelCoat.x < .10) {
              float light = .41 + .28 * up - .21 * wheelLight.y;
              float seat = 1. - .26 * smoothstep(.86,1.,radius / ${garage ? '.036' : '.0315'});
              float glint = 1. - smoothstep(.012,.084,abs(ray.y - .115));
              finish += diffuseColor.rgb * mix(vec3(1.),cool,.22) * light * seat;
              finish += cool * (.054 * smoothstep(.02,.24,ray.y) + .029 * glint);
            }
          }
          if (gloss > .38 && ao > .3) {
            float width = .002 + .052 * roughnessFactor * roughnessFactor;
            float shine = 0.;
            for (int i = 0; i < 4; ++i) {
              vec4 source = layerStreetLights[i];
              vec3 d = source.xyz - wheelWorld.xyz;
              float d2 = max(.01,dot(d,d));
              float miss = max(0.,1. - dot(ray,d * inversesqrt(d2)));
              float spot = (width + .04/d2) / (width + .04/d2 + miss);
              shine += source.w * spot * spot * 100. / (68. + d2);
            }
            finish += layerStreetColour * shine * gloss * (.095 + .92 * wheelCoat.x + .15 * film + fresnel);
          }
          float tag = wheelCoat.z < -.5 ? ${BRAKE_ALPHA} : rubber ? ${RUBBER_ALPHA} : ${ALLOY_ALPHA};
          // Water clings to the low-velocity centre. The shutter integrates
          // these glints over the same angle as the SORA inlay.
          if (wheelWater > .0 && wheelCoat.x > .04 && wheelCoat.x < .10 && cellSize < .009) {
            vec3 bead = coatBeads(wheelPoint.zy,cellSize,.78*wheelWater);
            finish = beadLight(finish,cool*(.22 + .33*sky),bead,.6);
          }
          gl_FragColor = vec4(finish * ao / wheelLight.x, tag);
        } else {
          // The curved wheel housing blocks the upper bank of diffusers.
          // It stays fixed to the body even as the wheel is steered.
          float arch = smoothstep(.107,.308,wheelWorld.w);
          float foot = 1. - smoothstep(-.31,-.225,wheelWorld.w);
          if (!rubber) {
            vec3 light = mix(vec3(.45),outgoingLight,.48);
            gl_FragColor.rgb = (outgoingLight + light * fan * (.23*polish + .047*satin)) * castShade;
          }
          gl_FragColor.rgb *= (1.-.53*arch)*(1.-.63*foot);
        }`);
  },
};

/** The brushed iron catches a pair of opposing fans of light. Carry
 * the radial direction in world space so the highlight stays under the
 * lamp as the disc turns. Only the concentric wear marks are in metres. */
export const discFinish = {
  key: 'komachi-disc-v3',
  compile(shader: THREE.WebGLProgramParametersWithUniforms) {
    shader.uniforms.wheelLight = enamelLight;
    shader.vertexShader = 'varying vec4 discRadius;\n' + shader.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING
          discRadius.xyz = mat3(modelMatrix * instanceMatrix) * vec3(0.,position.yz);
        #else
          discRadius.xyz = mat3(modelMatrix) * vec3(0.,position.yz);
        #endif
        #if defined(USE_COLOR) && !defined(USE_MAP)
          discRadius.w = uv.x;
        #else
          // The authored coupe has a 314 mm rotor and its own wear map.
          discRadius.w = .157;
        #endif`);
    shader.fragmentShader = 'varying vec4 discRadius; uniform vec2 wheelLight;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', /* glsl */ `#include <roughnessmap_fragment>
        float r = length(discRadius.xyz);
        float px = max(.0002,fwidth(r));
        float inset = discRadius.w - r;
        float band = smoothstep(.081-px,.085+px,r) * smoothstep(.004-px,.006+px,inset);
        float score = .56*sin(r * 1627.) * (1. - smoothstep(.0008,.002,px))
                    + .44*sin(r * 5112.) * (1. - smoothstep(.00018,.00066,px));
        float wear = .52*sin(r * 473.) + .48*sin(r * 816.);
        wear *= 1. - smoothstep(.001,.004,px);
        roughnessFactor = mix(roughnessFactor,.33 + .05*wear + .067*score,band);
        diffuseColor.rgb *= 1. + (.14*score + .052*wear)*band;
        // The pads polish a clean track, leaving two narrow raised lips
        // of oxidised iron. Keep the bright bevel at the outer edge.
        float ridge = min(abs(inset-.0032),abs(r-.080));
        float oxide = clamp(.5 + (.00165-ridge)/px,0.,min(1.,.0033/px));
        oxide *= (1. - smoothstep(.003,.008,px)) * (1. - band);
        diffuseColor.rgb *= mix(vec3(1.),vec3(.82,.48,.31),oxide);
        roughnessFactor = mix(roughnessFactor,.79,oxide);
      `)
      .replace('#include <opaque_fragment>', /* glsl */ `#include <opaque_fragment>
        vec3 radial = discRadius.xyz / max(.001,r);
        vec3 eye = normalize(vViewPosition);
        vec3 ray = reflect(-eye,normal);
        vec3 spoke = mat3(viewMatrix) * radial;
        // Grazing view displaces the specular stripe towards the eye.
        vec2 key = normalize(vec2(-.46,.88) + .45*eye.xy);
        float sweep = min(1.,abs(dot(spoke.xy,key)) / max(.34,length(spoke.xy)));
        float fan = pow(sweep,4.);
        float glint = pow(sweep,20.);
        float cut = (1. + .23*score + .09*wear) * (.38 + .62*band) * (1. - .73*oxide);
        float sky = smoothstep(-.6,.7,ray.y);
        if (wheelLight.x > 0.) {
          vec3 tint = mix(vec3(1.,.935,.88),vec3(.62,.72,.91),wheelLight.y);
          vec3 brushed = tint * (.009 + .017*fan + .039*glint + .008*sky);
          vec3 reflected = outgoingLight * wheelLight.x;
          vec3 iron = reflected / (1. + 3. * max(reflected.r,max(reflected.g,reflected.b)));
          vec3 finish = iron * (.54 + .18*fan) + brushed * cut;
          gl_FragColor = vec4(finish / wheelLight.x, ${BRAKE_ALPHA});
        } else {
          // In the workshop let the softbox colour through. The cavity
          // is sheltered behind the spokes and the raised centre hat.
          vec3 tint = mix(vec3(.91,.84,.78),vec3(.79,.87,1.),sky);
          float strength = .62 + .38*smoothstep(.0,.18,max(outgoingLight.r,outgoingLight.b));
          vec3 sheen = tint * (.021 + .042*fan + .080*glint) * strength;
          gl_FragColor.rgb = outgoingLight * (.42 + .36*fan) + sheen * cut;
        }`);
  },
};

// The caliper and its backing plate stay put while the spokes flash past.
// Paint a small transfer on the raised boss. Leave the mapped coupe alone.
export const brakeFinish = {
  key: 'komachi-caliper-v2',
  compile(shader: THREE.WebGLProgramParametersWithUniforms) {
    shader.uniforms.wheelLight = enamelLight;
    shader.vertexShader = 'varying vec4 brakePoint;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nbrakePoint = vec4(position.yz,uv);');
    shader.fragmentShader = 'uniform vec2 wheelLight; varying vec4 brakePoint;\n' + SORA_BADGE_GLSL + shader.fragmentShader
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        #ifdef USE_COLOR
          bool casting = vColor.r > 2. * vColor.g;
          float cell = length(fwidth(brakePoint.xy));
          vec2 p = brakePoint.zw - vec2(3.,0.);
          if (casting) {
            vec3 grain = fract(floor(brakePoint.xyx*674.) * vec3(.1031,.11369,.13787));
            grain += dot(grain,grain.yzx + 19.19);
            float stipple = fract((grain.x+grain.y)*grain.z) - .5;
            diffuseColor.rgb *= .87 + .19 * stipple * (1. - smoothstep(.0005,.002,cell));
          }
          if (brakePoint.z > 2.) {
            vec3 printColour = soraBadge(diffuseColor.rgb,p/.0118,.89);
            diffuseColor.rgb = mix(printColour,diffuseColor.rgb,smoothstep(.004,.012,cell));
          }
        #endif`)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `#include <roughnessmap_fragment>
        #ifdef USE_COLOR
          roughnessFactor = casting ? .275 : vColor.r > .25 ? .23 : .63;
        #endif`)
      .replace('#include <metalnessmap_fragment>', /* glsl */ `#include <metalnessmap_fragment>
        #ifdef USE_COLOR
          metalnessFactor = casting ? .12 : .65;
        #endif`)
      .replace('#include <opaque_fragment>', /* glsl */ `#include <opaque_fragment>
        if (wheelLight.x > 0.) gl_FragColor.a = ${BRAKE_ALPHA};`);
  },
};
export const garageRimFinish = {
  key: 'garage-rim-v4',
  compile(shader: THREE.WebGLProgramParametersWithUniforms) {
    wheelFinish.compile(shader, true);
  },
};
