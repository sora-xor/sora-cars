import { receiveStreetLight } from './street-light';
import * as THREE from 'three';

// A moving camera makes a screen-space rotated disk sparkle on sunlit
// latticework. Convolve the depth comparisons in light space instead.
// Interpolating a [w, 1, w] kernel across a texel gives four weights per
// axis. Pairing those weights lets hardware PCF evaluate the full 4 × 4
// footprint in four filtered reads. Keep grooves narrower than the broad
// ground penumbra so the gap between two bars can still pass light.
const tent = /* glsl */ `
				vec2 p = shadowCoord.xy * shadowMapSize - .5;
				vec2 f = fract(p);
				float w = clamp(.5 * shadowRadius, .001, 1.);
				vec2 left = w + (1. - f), right = w + f;
				vec2 centre = floor(p) + .5;
				vec2 lo = (centre - w * (1. - f) / left) / shadowMapSize;
				vec2 hi = (centre + 1. + w * f / right) / shadowMapSize;
				vec2 share = right / (1. + 2. * w);
				float z = shadowCoord.z;
				shadow = mix(
					mix(texture(shadowMap, vec3(lo, z)), texture(shadowMap, vec3(hi.x, lo.y, z)), share.x),
					mix(texture(shadowMap, vec3(lo.x, hi.y, z)), texture(shadowMap, vec3(hi, z)), share.x),
					share.y);
`;

// Keep Three's frustum test, comparison bias, shadow intensity, point
// lights and other filter modes. Fall back to stock on a chunk change.
const pcf = THREE.ShaderChunk.shadowmap_pars_fragment;
const start = pcf.indexOf('vec2 texelSize', pcf.indexOf('float getShadow( sampler2DShadow'));
const end = pcf.indexOf(') * 0.2;', start) + ') * 0.2;'.length;
const facadePcf = start >= 0 && pcf.slice(start, end).includes('vogelDiskSample( 4, 5, phi )')
  ? pcf.slice(0, start) + tent + pcf.slice(end) : pcf;

export function facadeShadows<T extends THREE.Material>(material: T): T {
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '/facade-pcf-1';
  material.onBeforeCompile = function(shader, renderer) {
    compile.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <shadowmap_pars_fragment>', facadePcf);
  };
  return receiveStreetLight(material);
}
