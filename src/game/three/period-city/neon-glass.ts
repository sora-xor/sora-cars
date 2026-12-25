import * as THREE from 'three';

type Level = { readonly value: number };

/**
 * The sign library's real glass, enamel pan and mounting hardware. The mask
 * on the pan is light returned by the tubes. Beyond the point where a tube
 * becomes subpixel the same mask supplies anti-aliased coverage at distance.
 */
export function neonGlass(atlas: THREE.Texture, clock: Level, night: Level, gain: Level = { value: 3.5 }) {
  return new THREE.ShaderMaterial({
    name: 'Shōwa / bent glass', fog: true, vertexColors: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      lampTime: clock, discharge: night, gasGain: gain, halo: { value: atlas },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <fog_pars_vertex>
      attribute vec3 _tube;
      varying vec3 vPigment, vEye, vShell, vPart;
      varying vec2 vPan;
      void main() {
        vec3 transformed = position;
        #include <project_vertex>
        #include <fog_vertex>
        vEye = -mvPosition.xyz;
        vPigment = color.rgb;
        vPart = _tube;
        vec3 n = normal;
        #ifdef USE_INSTANCING
          mat3 basis = mat3(instanceMatrix);
          n = basis * (n / vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2])));
        #endif
        vShell = normalMatrix * n;
        vec2 size = _tube.z < 15.5 ? vec2(1.6,.8) : vec2(.9,3.6);
        vPan = _tube.x < -1.5 ? uv : .5 + vec2(-position.x,position.y)/size;
      }
    `,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      uniform float lampTime, discharge, gasGain;
      uniform sampler2D halo;
      varying vec3 vPigment, vEye, vShell, vPart;
      varying vec2 vPan;
      vec4 transfer(float tile) {
        vec2 pixel = tile < 16.
          ? vec2(400.,200.)*(vec2(mod(tile,4.),floor(tile/4.))+vec2(vPan.x,1.-vPan.y))
          : vec2(0.,800.)+vec2(200.,800.)*(vec2(mod(tile,8.),floor((tile-16.)/8.))+vec2(vPan.x,1.-vPan.y));
        vec4 field = texture2D(halo,vec2(pixel.x/1600.,1.-pixel.y/2400.));
        return vec4(field.rgb*field.rgb,clamp((field.a-.247)*1.35,0.,1.));
      }
      void main(){
        float design = floor(vPart.z+.5);
        vec3 n = normalize(vShell), eye = normalize(vEye);
        float lit = clamp(discharge,0.,1.);
        float glint = pow(max(0.,dot(reflect(-eye,n),normalize(vec3(-.27,.61,.77)))),28.);
        float sky = .62 + .28 * n.y + .10 * n.z;
        vec3 reflected = vec3(.7,.79,.98) * glint * mix(.53,.13,lit);
        vec3 radiance;
        if (vPart.x < -.5) {
          vec4 t = transfer(design);
          float remote = vPart.x < -1.5 ? 1. : 0.;
          float mixIn = remote + (1.-remote)*smoothstep(12.,31.,length(vEye));
          float coverage = t.a * mixIn;
          vec3 can = vPigment * sky * mix(1.2,.42,lit) + .13*reflected;
          // The black enamel returns only a fraction of the tube light.
          // Preserve the shoulder outside thin strokes as they fall below a pixel.
          vec3 reflectedGas = t.rgb * ((.068 + .14*mixIn)*gasGain);
          vec3 strokes = t.rgb*(coverage*gasGain*2.16);
          radiance = mix(can,vec3(.50,.54,.52)*sky,coverage*(1.-lit)) + (reflectedGas+strokes)*lit;
        } else if (vPart.x > .5) {
          // The commercial message stays on. The relay only steps through
          // secondary ornaments, with short overlap as the next bank strikes.
          float phase = fract(lampTime/2.7 + design*.237);
          float wave = abs(fract(phase-(vPart.y-1.)/3.+.5)-.5);
          float relay = vPart.y < .5 ? 1. : mix(1.,.16,smoothstep(.183,.223,wave));
          float core = pow(max(0.,dot(n,eye)),3.);
          vec3 glass = mix(vec3(.46,.53,.51),vPigment,.22)*sky;
          vec3 plasma = vPigment * (.69 + 1.41 * core) + vec3(.17,.14,.135)*core;
          radiance = glass*(1.-lit*.88) + reflected + lit*gasGain*relay*plasma;
        } else {
          radiance = vPigment * sky * mix(1.16,.47,lit) + reflected*.52;
        }
        gl_FragColor = vec4(radiance,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
}
