import * as THREE from 'three';

// The colour target can be supersampled. Measure *all* offsets here
// in its texels. Keep depth in metres, including when changing lenses.
export function studioLens(lens: THREE.Vector3, camera: THREE.PerspectiveCamera, height: number) {
  lens.set(.5 * height * camera.projectionMatrix.elements[5]!,
    1 / camera.near, 1 / camera.far - 1 / camera.near);
}

/** Occlusion from the actual turned model, including kit parts, nuts,
 * wires and trim. Inverse depth on a projected plane is affine. Opposite
 * horizons cancel on the plane, leaving the solid angle closed by nearby
 * surfaces. This also works on an oblique face with no normal buffer. */
export const STUDIO_CONTACT = /* glsl */ `
  uniform highp sampler2D sceneDepth;
  uniform vec3 lens;
  uniform float focusMetres;

  float studioZ(ivec2 p) {
    return 1. / (lens.y + lens.z * texelFetch(sceneDepth,p,0).r);
  }
  float studioHorizon(ivec2 p, vec2 dir, float z, float reach, float range, ivec2 extent) {
    float highest = -1.;
    for (int i = 0; i < 4; ++i) {
      vec2 delta = round(dir*reach);
      ivec2 q = p + ivec2(delta);
      if (any(lessThan(q,ivec2(0))) || any(greaterThanEqual(q,extent))) break;
      float other = studioZ(q);
      float rise = z - other;
      float run = length(delta) * other / lens.x;
      float slope = rise * inversesqrt(max(1.e-12, rise*rise + run*run));
      // No distant tyre shadows over the sill, or door-shaped fringe
      // across the floor. Taper the influence of a separate depth layer.
      float local = 1. - smoothstep(.28*range,range,abs(rise));
      highest = max(highest,min(slope,local));
      reach *= 2.65;
    }
    return highest;
  }
  float studioAccess(ivec2 p, float z) {
    if (z >= 12.) return 1.;
    ivec2 extent = textureSize(sceneDepth,0);
    // Cover tiny contacts first. Widen the footprint just enough to
    // reach behind a spoke without blurring the engraving on its face.
    float range = clamp(.18*z,.045,.16);
    float pixel = z/lens.x;
    float stepSize = clamp(.00055/pixel,1.28,3.4);
    float covered = 0.;
    // Vary both angle and reach to avoid printing a ring of repeated
    // spoke edges onto the disc. There is no time or frame dependence.
    float phase = fract(52.982 * fract(dot(vec2(p),vec2(.06711,.005837)))) - .5;
    vec2 axis = vec2(cos(.38*phase),sin(.38*phase));
    for (int i = 0; i < 8; ++i) {
      float reach = stepSize*(.84+.45*fract(phase+float(i)*.618));
      float a = studioHorizon(p,axis,z,reach,range,extent);
      float b = studioHorizon(p,-axis,z,reach,range,extent);
      covered += clamp(a+b-.044,0.,1.5);
      axis = mat2(.92388,.382683,-.382683,.92388) * axis;
    }
    return max(.26,1.-.071*covered);
  }

  // A small aperture keeps the badge and the whole fastener stack
  // in focus. Intricate parts beyond that plane (especially the disc
  // behind the spokes) go slightly soft. Average radiance before the
  // highlight roll-off. Never spread a sharp foreground edge behind it.
  vec3 macroLens(vec3 original, float z) {
    if (focusMetres <= 0. || z > 12.) return original;
    float focus = clamp(z,focusMetres-.025,focusMetres+.025);
    float r = min(.0035*float(artSize.y*supersample),.003*lens.x*abs(1./focus-1./z));
    if (r < .7) return original;
    vec2 uv = gl_FragCoord.xy/vec2(artSize);
    vec2 pixel = 1./vec2(textureSize(sceneDepth,0));
    vec2 dir = vec2(.84,.5426);
    vec3 sum = original;
    float weight = 1.;
    for (int i=0; i<12; ++i) {
      vec2 d = dir*r*sqrt((float(i)+.5)/12.);
      vec2 q = uv + d*pixel;
      if (all(greaterThan(q,vec2(0.))) && all(lessThan(q,vec2(1.)))) {
        float other = 1. / (lens.y + lens.z * textureLod(sceneDepth,q,0.).r);
        float w = 1. - smoothstep(.007,.025,abs(z-other));
        vec4 sampleLight = textureLod(sceneColor,q,0.);
        sum += sampleLight.rgb*w;
        weight += sampleLight.a*w;
      }
      dir = mat2(-.737369,.67549,-.67549,-.737369)*dir;
    }
    return mix(original,sum/weight,smoothstep(.7,1.9,r));
  }
`;
