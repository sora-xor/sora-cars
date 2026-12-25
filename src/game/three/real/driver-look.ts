import * as THREE from 'three';
import { CAST_ORBIT } from './driver-likeness';
import { FOLLOW_LOCK } from './driver-hair-curves';
import blink from './ubuge.generated.json';
import { bindReactions, driverReactions, EXPRESSION, glance } from './driver-expression';

/** Shared across a single seat's face, fringe, eyes and jacket. Derive
 * the pose directly from race time so cuts and rewinds cannot accumulate
 * an offset. The hands continue to follow the steering column. */
export function lookIntoBend(pose: THREE.Vector4, slot: number, steer: number, speed: number, time: number) {
  const phase = (slot * .61803399 + .42) % 1;
  const scan = Math.sin(2.14 * time + slot * 2.6) + .6 * Math.sin(3.65 * time + 4.1 * slot);
  const bend = Math.tanh(steer * 2.6) * Math.min(1, Math.abs(speed) * .19);
  const yaw = .218 * bend + .012 * scan;
  // The eye leads the turn slightly. Travel measured on the cornea.
  const fixation = glance(slot,time);
  const iris = .00017 * scan + .00163 * bend + .00091 * fixation * (1-.86*Math.abs(bend));
  const interval = 3.12 + 1.84 * phase;
  const dt = time - interval * (Math.round(time / interval - phase) + phase);
  // A quick close and a longer return. The delay between successive
  // blinks varies without introducing per-frame randomness.
  const t = dt - .28 * Math.sin(1.72 * (time - dt) + 4. * phase);
  const blink = 1 - THREE.MathUtils.smoothstep(Math.abs(t), .012, t < 0 ? .072 : .124);
  return pose.set(Math.cos(yaw), Math.sin(yaw), iris, blink);
}

/** Mesh-local translations after skinning inherit the uniform scale of
 * the authored SeatedDriver node. The free hair mesh is a sibling of
 * that node. Keep both in the seat frame until the pose is complete. */
export function driverFrame(driver: THREE.Object3D) {
  const rig = driver.getObjectByName('SeatedDriver');
  if (!rig) return new THREE.Vector4(0,0,0,1);
  return new THREE.Vector4(rig.position.x,rig.position.y,rig.position.z,rig.scale.x);
}

const LOOK = /* glsl */ `
  ${EXPRESSION}
  uniform vec4 soraLook;
  uniform vec3 soraFit;
  float driverClosure() {
    // Upper lid travel follows vertical fixation. The lower lid
    // already moves with the cheek. Keep both margins, the tear
    // film and lashes on their shared trajectory during a blink.
    float follow = clamp(-.071*soraBearing.y,-.061,.112);
    float set = .115 + cheekSquint() - .086*soraFaceKeys.w + follow;
    return mix(clamp(set-soraFit.z,0.,.72),1.,soraLook.w);
  }
  vec2 driverTurn(vec2 v) {
    return mat2(soraLook.x,-soraLook.y,soraLook.y,soraLook.x) * v;
  }
`;

export function poseDriver(shader: THREE.WebGLProgramParametersWithUniforms, seat: THREE.Vector4, frame = new THREE.Vector4(0,0,0,1),
  reaction = driverReactions(), groom = false) {
  bindReactions(shader,reaction);
  shader.uniforms.soraSway = { value: groom ? reaction.sway : new THREE.Vector2() };
  shader.uniforms.soraSeatFrame = { value: frame };
  shader.uniforms.soraLook = { value: seat };
  shader.fragmentShader = LOOK + shader.fragmentShader;
  if (groom) shader.defines = { ...shader.defines, SORA_GROOM: 1 };
  shader.vertexShader = /* glsl */ `
    uniform vec4 soraSeatFrame;
    attribute float soraRadius;
    attribute float soraTravel;
    varying float soraCoverage;
    varying vec4 soraCurve;
    #ifdef SORA_GROOM
      uniform float soraHairHeight;
      attribute vec4 soraLash;
    #endif
    #ifdef SORA_FILAMENT
      attribute vec4 soraBend;
    #endif
  ` + LOOK + shader.vertexShader
    .replace('#include <defaultnormal_vertex>', /* glsl */ `
      float swivel = smoothstep(.927,.986,position.y) * (1.-smoothstep(-.088,.013,position.z));
      objectNormal.xz = mix(objectNormal.xz,driverTurn(objectNormal.xz),swivel);
      objectNormal = mix(objectNormal,tiltHead(objectNormal),swivel);
      #include <defaultnormal_vertex>`)
    .replace('#include <project_vertex>', /* glsl */ `
      // The cervical pivot stays behind the jaw. Apply the same
      // rotation to both hair layers and to all the face fittings.
      // A ribbon thinner than a sample breaks into isolated points.
      // Keep a continuous thread at portrait distance and reduce its
      // contrast in proportion to the projected width. The scalp,
      // mouth, eyes and distant cut have no signed radius.
      soraCoverage = 1.;
      float strandEdge = 0.;
      #ifdef SORA_GROOM
      soraCurve = vec4(0.);
      if (soraFibre.w >= 0. && soraFibre.w < 3.5 && fract(soraFibre.w) > .05 && soraLash.x > 0.) {
        // Interpolate the distance across the lock. Dividing by the
        // local width in the fragment keeps hairs straight across a
        // triangle diagonal even on the rapidly tapering ends.
        soraCurve = soraLash;
        soraComb.x *= soraCurve.x;
        // This varying holds coverage on individual hairs and the
        // visibility tile number on the disjoint supporting ribbons.
        soraCoverage = floor(255.*soraTravel+.5);
      }
      #ifdef SORA_FILAMENT
      ${FOLLOW_LOCK}
      #endif
      if (soraFibre.w > 3.5 && soraFibre.w < 7.5 && abs(soraRadius) > .00000001) {
        if (soraFibre.w < 4.5) soraComb.y = sign(soraRadius);
        vec3 radial = soraFibre.w < 4.5
          ? vec3((soraPart.x+.3528)*1.66,soraPart.y-1.088,soraPart.z+.22)
          : vec3((soraPart.x+.3528)*7.,soraFibre.w>5.5?.76:0.,1.);
        vec3 across = cross(radial,soraFibre.xyz);
        across *= inversesqrt(max(1.e-12,dot(across,across)));
        float distanceZ = abs((modelViewMatrix*vec4(transformed,1.)).z);
        // Keep the minimum stable in raster pixels across render scales.
        float minRadius = min(.000155, 1.18*distanceZ / (projectionMatrix[1][1]*soraHairHeight));
        float width = max(abs(soraRadius),minRadius);
        #ifdef SORA_FILAMENT
          // Extend the support just past the two pixel centres on
          // either side, then integrate the true diameter per fragment.
          float sampleWidth = distanceZ / (projectionMatrix[1][1]*soraHairHeight);
          width = max(abs(soraRadius),min(.00046,max(2.45*sampleWidth,abs(soraRadius)+1.24*sampleWidth)));
        #endif
        // A loose hair is approximately round. Recover its centre now
        // and find its visible edges after posing the face and the lashes.
        transformed -= across*soraRadius;
        // Both rails must see the same orbital displacement. Otherwise
        // widening the socket puts part of the original strip back.
        if (soraFibre.w>5.5) {
          mm -= across.xy*soraRadius*vec2(1000.,-1000.);
          if (fract(soraFibre.w)>.05) {
            float lens = length((modelViewMatrix*vec4(-.3528,1.0858,-.122,1.)).xyz);
            soraCurve.z = 1.-smoothstep(.72,1.10,lens);
          }
        }
        strandEdge = sign(soraRadius)*width;
        soraCoverage = sqrt(abs(soraRadius)/width);
      }
      #endif
      #ifndef USE_SKINNING
        if (soraFibre.w >= 0. && soraFibre.w <= 4.) {
          // Short wisps move with the supporting lock even where their
          // own length starts at zero. The card itself uses V directly.
          float along = soraComb.y;
          #ifdef SORA_GROOM
            if (soraFibre.w > 3.5) along = soraTravel;
          #endif
          float fringe = smoothstep(-.196,-.115,soraPart.z);
          float bend = along*along * (.28+.72*fringe);
          transformed.x += soraSway.x*bend;
          transformed.z -= soraSway.y*bend;
          transformed.y += .35*soraSway.y*bend;
        }
      #endif
      float restHeight = transformed.y;
      #ifdef SORA_LIDS
        float close = driverClosure();
        float upper = 1. - step(8.5,soraFibre.w);
        transformed.yz += close * soraFibre.xy;
        transformed.z += 4.*close*(1.-close)*soraFibre.z;
        transformed.y += .0014*cheekSquint()*(1.-soraLook.w)*(1.-upper)*(1.-soraComb.y);
        // Measure the stretched crease in millimetres so skin detail
        // unrolls with the fold and remains continuous at the fixed edge.
        soraPart.y += close * soraFibre.x;
        vMargin = vec3(soraComb,upper);
      #elif defined(SORA_GROOM)
        if (soraFibre.w > 5.5) {
          // The root moves on the same quadratic as its Suiren triangle.
          // Rotate the shaft and its tangent together to preserve length.
          float closing = driverClosure();
          float lower = step(6.5,soraFibre.w);
          float angle = closing * mix(${blink.turn[0]},${blink.turn[1]},lower);
          mat2 turn = mat2(cos(angle),-sin(angle),sin(angle),cos(angle));
          vec4 lash = soraLash*.000001;
          transformed.yz += turn*lash.xy - lash.xy;
          soraFibre.yz = turn*soraFibre.yz;
          transformed.y += driverClosure() * soraComb.y;
          if (lower>.5) {
            // Match the cheek's displacement at this follicle's actual
            // station on the open lid. Rotate only the free shaft.
            float margin = eyeEdges(abs(mm.x-.03)-31.52).y+.19;
            float along = clamp((margin+mm.y+1000.*lash.x)/1.65,0.,1.);
            transformed.y += .0014*(1.-along)*cheekSquint()*(1.-soraLook.w);
          }
          transformed.z += closing*(lash.z + 4.*(1.-closing)*lash.w);
        }
        if (soraFibre.w > 4.5) soraComb.y = sign(soraRadius);
      #endif
      if (soraActor >= 0.) soraShift += sculptShift;
      #ifndef SORA_ACCESSORY
        ${CAST_ORBIT}
      #endif
      // Keep lid and lash travel in the same space as the seated head.
      transformed.y += seatStretch * (transformed.y - restHeight);
      vec2 pivot = vec2(-.3528,-.128);
      #ifdef USE_SKINNING
        // Carry the belt and both layers of the jacket with the upper
        // arms. Fade towards the hips, wrists and underside of the jaw.
        if (soraActor >= 0. && soraPart.y < .99 && soraPart.z < .14) {
          float torso = smoothstep(.56,.795,soraPart.y)*(1.-smoothstep(-.052,.14,soraPart.z));
          float collar = smoothstep(.843,.933,soraPart.y)*(1.-smoothstep(.073,.145,abs(soraPart.x-pivot.x)));
          float jaw = smoothstep(.919,.987,soraPart.y)*smoothstep(-.192,-.132,soraPart.z);
          float width = mix(soraFit.x,soraFit.y,collar);
          torso *= 1.-max(jaw,smoothstep(.934,.99,soraPart.y));
          transformed.x += (soraPart.x-pivot.x)*(width-1.)*torso*soraSeatFrame.w;
        }
      #endif
      vec2 delta = transformed.xz - pivot;
      transformed.xz = pivot + mix(delta,driverTurn(delta),swivel);
      vec3 neck = vec3(pivot.x,1.052,pivot.y);
      transformed = mix(transformed,neck+tiltHead(transformed-neck),swivel);
      // Rigid above the collar, with a softer transition to the
      // shoulders. Keep the wrists on the wheel and the hips seated.
      float shoulderLift = smoothstep(.596,.963,soraPart.y)
        * (1.-smoothstep(-.044,.147,soraPart.z));
      transformed += shoulderLift * soraChest;
      if (strandEdge != 0.) {
        vec3 tangent = soraFibre.xyz;
        tangent.xz = driverTurn(tangent.xz);
        tangent = tiltHead(tangent);
        vec3 sight = -(modelViewMatrix * vec4(transformed,1.)).xyz * mat3(modelViewMatrix);
        vec3 edge = cross(sight,tangent);
        // When a strand points into the lens, taper the end-on edge
        // instead of flipping a wide strip as the camera passes it.
        float span = inversesqrt(max(1.e-12, dot(edge,edge) + .012*dot(sight,sight)));
        transformed += edge * (strandEdge * span);
      }
      #ifdef USE_SKINNING
        transformed = (transformed - soraSeatFrame.xyz) / soraSeatFrame.w;
      #endif
      #include <project_vertex>`);
}
