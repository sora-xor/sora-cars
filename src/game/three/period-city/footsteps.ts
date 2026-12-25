import * as THREE from 'three';

// Each cycle advances 1.5 m. Both the actual shoe and its contact on
// the street must travel at constant speed during the stance half.
export const SHOE_TRAVEL = /* glsl */ `
float shoeReach(vec2 gait, float side, float heightScale) {
  float amplitude = length(gait);
  float phase = asin(clamp(gait.x * side / max(.001, amplitude), -1., 1.)) * .63661977;
  float swing = phase * (1.5 - .5 * phase * phase);
  return .375 * amplitude * mix(phase, swing, step(0., gait.y * side)) / heightScale;
}
vec2 shoeStance(float side, float forward, float bearing, float build) {
  return side * vec2(.003 + .051 * bearing + .17 * forward, .163 * build);
}
`;

// Keep the card shadow draw and its slope offset. Use local metres for the
// two soles. The x scale and z scale of this plane can be different.
export function fitFootsteps(plane: THREE.PlaneGeometry, material: THREE.MeshBasicMaterial, feet: THREE.InstancedBufferAttribute) {
  plane.setAttribute('footstep', feet);
  material.onBeforeCompile = shader => {
    const vary = 'varying vec4 vPavement, vLeftSole, vRightSole;\n';
    shader.vertexShader = vary + SHOE_TRAVEL + /* glsl */ `
      attribute vec4 footstep;
      vec4 sole(float side) {
        vec2 gait = footstep.xy;
        float size = footstep.z;
        vec2 origin = vec2(side * footstep.w, shoeReach(gait, side, size));
        if (gait == vec2(0.))
          origin += shoeStance(side, 0., fract(72.55 * size), fract(19.71 * size) - .5);
        float lift = max(0., side * gait.y);
        return vec4(origin, .098, .37 * side * gait.x) * vec4(1., 1., lift*lift, lift*lift);
      }
    ` + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      #include <begin_vertex>
      vPavement = vLeftSole = vRightSole = vec4(0.);
      if (footstep.z > 0.) {
        // Make space for the full stride, taking the plane's yaw from
        // the existing card. Move closer to the paving at walking range.
        transformed.z *= 1.87;
        transformed.y -= .009;
        vec2 halfSize = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
        vPavement = vec4(transformed.xz * halfSize / footstep.z,
          footstep.w < .08 ? .886 : 1., footstep.xy == vec2(0.) ? .17 : 0.);
        vLeftSole = sole(-1.);
        vRightSole = sole(1.);
      }
    `);
    shader.fragmentShader = vary + /* glsl */ `
      float soleShade(vec4 foot, float side) {
        vec2 p = vPavement.xy - foot.xy;
        float clearance = max(0., foot.z + foot.w * p.y);
        p.x -= side * vPavement.w * p.y;
        p /= vPavement.z;
        // A narrower block under the heel and a rounded toe beyond
        // the raised arch. The swinging foot loses its sharp contact.
        vec2 heel = vec2(p.x, p.y - clamp(p.y, -.053, -.022));
        vec2 toe = vec2(p.x + side * .003, p.y - clamp(p.y, .066, .126));
        float d = min(length(heel) - .037, length(toe) - .051);
        float blur = clearance * .84;
        float contact = 1. - smoothstep(-.018 - blur, .033 + blur, d);
        float falloff = 1. - smoothstep(-.04, .135 + blur, d);
        return (.69 * contact + .31 * falloff) / (1. + 29. * clearance);
      }
    ` + shader.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      #include <map_fragment>
      if (vPavement.z > 0.) {
        float contact = max(soleShade(vLeftSole, -1.), soleShade(vRightSole, 1.));
        diffuseColor.a = mix(.38 * diffuseColor.a, .86, contact);
      }
    `);
  };
  material.customProgramCacheKey = () => 'sora-shoe-contact-1';
}
