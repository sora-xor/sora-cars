import type * as THREE from 'three';
import { skinStudy } from './street-portraits';

export function fitSkin(shader: THREE.WebGLProgramParametersWithUniforms) {
  const study = skinStudy();
  shader.uniforms.soraDermis = { value: study.map };
  shader.uniforms.soraDermisReady = study.loaded;
  shader.fragmentShader = SKIN_DETAIL + shader.fragmentShader;
}

// Points in mm, measured downwards from the midpoint between the pupils.
// Each study has a different centre line and a different eye to mouth ratio.
// Only transfer the high frequencies in regions shared by all expressions.
const SKIN_DETAIL = /* glsl */ `
  uniform sampler2D soraDermis;
  uniform float soraDermisReady;
  const vec4 skinEyes[4] = vec4[4](
    vec4(400.5,388.,295.,4.7),vec4(1179.,383.,302.,4.9),
    vec4(405.,389.,334.,5.4),vec4(1178.,380.,334.,5.35)
  );
  const vec4 skinAnchors[4] = vec4[4](
    vec4(406.,600.,411.,741.),vec4(1184.,598.,1180.,742.),
    vec4(413.,640.,417.,780.),vec4(1182.,624.,1181.,780.)
  );

  vec3 skinDetail(vec3 albedo, vec2 point, float identity, float pixel, float amount,
                  float expression, out float grain) {
    grain = 0.;
    float blend = amount * (1.-smoothstep(.78,2.65,pixel));
    vec2 q = vec2(abs(point.x),point.y);
    blend *= (1.-smoothstep(60.,80.,q.x))*smoothstep(-48.,-27.,q.y)*(1.-smoothstep(96.,112.,q.y));
    // The real lids slide over the eyes. Never project the iris or a
    // second eyebrow on top of them, even partway through a blink.
    vec2 orbit = (q-vec2(31.52,0.))/vec2(15.9,6.7);
    blend *= smoothstep(.99,1.38,length(orbit));
    blend *= 1.-smoothstep(6.,20.,q.x)*(1.-smoothstep(49.,64.,q.x))
                 *smoothstep(4.,10.,-q.y)*(1.-smoothstep(17.,26.,-q.y));
    if (soraDermisReady < .5 || blend < .001) return albedo;

    int type = int(mod(floor(identity*.25),4.));
    vec4 eyes = skinEyes[type], anchor = skinAnchors[type];
    float nostril = 1.-smoothstep(14.,25.,q.x);
    float mouth = (1.-smoothstep(19.,29.,q.x))*(1.-smoothstep(5.,14.,abs(q.y-72.8)));
    float nose = nostril*(1.-smoothstep(5.,14.,abs(q.y-43.)));
    float mid = clamp(q.y/43.,0.,1.);
    vec2 axis = mix(eyes.xy,anchor.xy,mid);
    axis.y += min(0.,q.y)*eyes.w;
    axis += (anchor.zw-anchor.xy)*clamp((q.y-43.)/29.8,0.,1.);
    axis.y += max(0.,q.y-72.8)*eyes.w;
    // Match the alar width and lip arc independently from the eye span.
    float scale = mix(eyes.z/63.04, (anchor.w-anchor.y)/28.2,nose);
    scale = mix(scale, (anchor.w-anchor.y)/26.6,mouth);
    float signX = mod(identity,2.) < 1. ? 1. : -1.;
    float seed = fract(.618034*identity);
    vec2 offset = vec2(5.*seed-2.5,2.4*sin(identity*4.1));
    vec2 at = axis + vec2(point.x*signX*scale,0.);
    at += offset*smoothstep(16.,44.,q.x)*smoothstep(4.,25.,q.y);
    at.y += 3.8*expression*sign(q.y-72.8)*mouth;
    vec2 cell = vec2(mod(float(type),2.),floor(float(type)*.5));
    at.x = clamp(at.x,cell.x*768.+18.,cell.x*768.+750.);
    at.y = clamp(at.y,18.,1006.)+cell.y*1024.;
    vec2 uv = at / vec2(1536.,2048.);
    float level = log2(max(1.,pixel*3.62));
    vec3 fine = textureLod(soraDermis,uv,level).rgb;
    vec3 soft = textureLod(soraDermis,uv,max(3.55,level+1.)).rgb;
    // Around the ear the front projection is nearly edge-on. Continue
    // only the residual of bare cheek skin here, never the source hairline.
    float temple = smoothstep(43.,61.,q.x);
    if (temple > .01) {
      vec2 patchAt = vec2(eyes.x + sign(point.x)*signX*(271.-3.11*(q.x-42.)),
        eyes.y + 174. + 2.07*(q.y-41.) + cell.y*1024.);
      vec2 sampleUv = patchAt / vec2(1536.,2048.);
      vec3 sideFine = textureLod(soraDermis,sampleUv,level).rgb;
      vec3 sideSoft = textureLod(soraDermis,sampleUv,max(3.55,level+1.)).rgb;
      fine = mix(fine,sideFine,temple);
      soft = mix(soft,sideSoft,temple);
    }
    // Suppress baked light from the reference. Retain existing complexion,
    // beard growth and makeup. A filtered residual drives pore relief.
    vec3 band = clamp((fine-soft)/max(vec3(.062),soft),-.78,.68);
    float feature = max(nose,mouth);
    float clear = smoothstep(.055,.26,albedo.r);
    float fold = (1.-.76*expression*mouth) * (.39+.61*clear);
    vec3 detail = clamp(soft * vec3(.93,.96,1.04),albedo*.48,albedo*1.51);
    vec3 tint = mix(albedo,detail,mix(.41,.59,feature)*fold*(1.-temple));
    float strength = mix(1.17,.80,feature)*fold;
    float micro = dot(band,vec3(.30,.55,.15));
    grain = micro * blend * (1.-feature) * clear;
    return mix(albedo,tint*(1.+strength*mix(band,vec3(micro),.49)),blend);
  }
`;
