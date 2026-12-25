/** Reproject the existing linear panorama into both the visible and reflection
 * cubes. Sample only the sky, never the mountains or buildings in the capture.
 * Low cloud and rain still come from the moving, route-local atmosphere. */
export const CAPTURED_SKY = /* glsl */ `
uniform sampler2D skyPhotograph;
uniform float skyCapture;
vec3 skyExposure(vec3 d, vec3 model) {
  float mixIn = skyCapture * smoothstep(.006,.094,d.y)
    * (1. - smoothstep(.12,.88,skyLayers.z));
  if (mixIn <= 0.) return model;
  // Align the bright part of the horizon with the visible sun. The
  // photograph's lower 4 degrees include trees, so lift that edge.
  vec2 east = normalize(skyDisc.xz + 1e-6);
  vec2 ray = vec2(dot(d.xz,east),dot(d.xz,vec2(-east.y,east.x)));
  bool sunrise = skyValley.x > .5;
  float u = fract((sunrise ? .578 : .605) + atan(ray.y,ray.x)*.15915494);
  float altitude = asin(clamp(d.y,0.,1.));
  // The far side of the dawn panorama contains a coastal hillside.
  // Increase the lower crop only over its actual angular extent.
  float coast = 1.-smoothstep(.494,.555,u) + smoothstep(.768,.84,u);
  float hill = smoothstep(.09,.245,u) * (1.-smoothstep(.455,.527,u));
  float trim = sunrise ? .046 + .17*coast + .445*hill : .09;
  float v = .5 + (trim + (1.-trim*.63661977)*altitude)*.31830989;
  vec3 plate = texture2D(skyPhotograph, vec2(u,v)).rgb;
  float high = smoothstep(.035,.42,sin((v-.5)*3.14159265));
  // Undo the blue-hour adaptation made for the other picture modes.
  if (!sunrise) plate /= mix(vec3(1.,.80,.95),vec3(.80,.62,.85),high);
  vec3 exposed;
  if (sunrise) {
    // A warm layer of haze close to the ridge, neutral daylight above.
    float angle = max(0.,1. - dot(d,skyDisc));
    vec3 daylight = plate * mix(vec3(.236,.163,.097),vec3(.113,.166,.222),smoothstep(.056,.55,d.y));
    float peak = max(daylight.r,max(daylight.g,daylight.b));
    daylight = mix(daylight,vec3(dot(daylight,vec3(.2126,.7152,.0722))),.126);
    daylight *= 1. / (1. + .19*peak);
    // The solar disc is absent from the capture. Insert it before PMREM
    // and exposure, with the same angular diameter used by the key.
    exposed = daylight + vec3(1.,.71,.36) * (1.23/(1.+410.*angle)+5./(1.+5200.*angle));
    exposed += skySun * (1.-smoothstep(.000009,.000013,angle));
    // Thin cloud is still visible through the low atmospheric glow.
    // Reduce exposure in the upper field to retain its colour.
    exposed *= 1. - .39 * smoothstep(.09,.51,d.y);
    mixIn *= .976;
  } else {
    float haze=exp(-4.6*d.y);
    float luminance=dot(plate,vec3(.2126,.7152,.0722));
    vec3 blue=vec3(.010,.022,.043) * (luminance/(1.+.64*luminance));
    exposed=blue+vec3(.019,.021,.026)*haze;
    mixIn *= .67;
  }
  return mix(model,exposed,mixIn);
}
`;
