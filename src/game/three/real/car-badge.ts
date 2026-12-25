import { EMBLEM_MARK as mark } from '../sora-emblem';

// Unit coordinates within the master's circle, +Y down. Negative inside
// the white inlay. Its silhouette drives both print coverage and relief.
const strokes = /* glsl */ `
  float soraMarkDistance(vec2 uv) {
    float x = abs(uv.x-.5);
    float span = max(${mark.barLeft} - uv.x,uv.x - ${mark.barRight});
    float upper = max(${mark.topBar[0]} - uv.y,uv.y - ${mark.topBar[1]});
    float lower = max(${mark.bottomBar[0]} - uv.y,uv.y - ${mark.bottomBar[1]});
    float bars = max(span,min(upper,lower));
    float bridge = max(x - ${mark.connectorHalf},max(.29-uv.y,uv.y-.46));
    float inside = ${mark.legSlope}*(uv.y-${mark.legInnerFrom});
    float outside = ${mark.legOuterAt} + ${mark.legSlope}*(uv.y-${mark.bottomBar[1]});
    float legs = max(.49-uv.y,max(inside-x,x-outside));
    return min(min(bars,bridge),legs);
  }
`;

// On the enamel parts, roll the edge of the white inlay and round the
// resin where it meets its bezel. Differentiate the height in metres in
// view space so the glint follows the lights as the casting rotates.
export const SORA_INLAY_GLSL = strokes + /* glsl */ `
  void soraInlay(vec2 uv, vec3 point, inout vec3 n, inout vec3 pigment, inout float glossRoughness) {
    float r = length(uv - .5) * 2.;
    float stroke = soraMarkDistance(uv);
    float cell = max(length(dFdx(uv)),length(dFdy(uv)));
    float edge = smoothstep(.91,1.,r);
    float white = 1. - smoothstep(-.006,.004,stroke);
    float h = .00031 * white - .00048 * edge;
    vec3 dx = dFdx(point), dy = dFdy(point);
    vec3 u = cross(dy,n), v = cross(n,dx);
    float area = dot(dx,u);
    vec3 slope = (dFdx(h)*u + dFdy(h)*v) * sign(area) / max(abs(area),1.e-11);
    float detail = 1. - smoothstep(.008,.038,cell);
    n = normalize(n - slope * detail);
    // A thin pool of darker enamel sits along the raised white strokes.
    float seat = 1. - smoothstep(.001,.012,abs(stroke - .004));
    pigment *= 1. - detail * (.32*edge + .23*seat);
    glossRoughness = mix(glossRoughness, mix(.146,.215,white),detail);
  }
`;

// The horn button and small printed pins use coordinates in radii, +Y up.
export const SORA_BADGE_GLSL = strokes + /* glsl */ `
  vec3 soraBadge(vec3 base, vec2 xy, float illumination) {
    vec2 uv = vec2(.5) + xy * vec2(.546,-.546);
    vec2 dx = fwidth(uv);
    float aa = max(.001,.5*max(dx.x,dx.y));
    float r = length(xy);
    if (r > 1. + 2.*aa) return base;
    float ink = 1. - smoothstep(-aa,aa,soraMarkDistance(uv));
    ink = mix(ink,.25,smoothstep(.067,.22,aa));
    vec3 enamel = mix(vec3(.68,.009,.017),vec3(.99,.951,.86),ink);
    float sky = smoothstep(-.45,.86,xy.y - .36*xy.x);
    vec3 metal = mix(vec3(.22,.21,.2),vec3(.94,.96,1.),sky);
    vec3 face = mix(enamel + .048*sky,metal,smoothstep(.915-2.*aa,.915+2.*aa,r));
    return mix(base, face*illumination,1. - smoothstep(1.-2.*aa,1.+2.*aa,r));
  }

  // Satin thread runs across the white strokes, at a bias on the red
  // ground, and radially around the bound edge. Fade before the threads
  // alias in a moving view. Coordinates and pitch are in metres.
  vec3 soraEmbroidery(vec3 badge, vec2 xy, float radius, float pixel) {
    float r = length(xy);
    if (r > 1.05 || pixel >= .0011) return badge;
    vec2 p = xy * radius;
    float mark = soraMarkDistance(.5 + xy * vec2(.546,-.546));
    float white = 1. - smoothstep(-.008,.008,mark);
    float field = dot(p,vec2(.71,.71));
    float satin = xy.y > .015 ? p.x : dot(vec2(abs(p.x),p.y),vec2(.5,-.866));
    float row = mix(field,satin,white);
    float fiber = cos(row*4050. + .4*sin(1100.*p.y));
    float border = cos(floor(radius*4300.) * atan(xy.y,xy.x + .000001));
    float stitch = mix(.16*fiber,.29*border,smoothstep(.91,.93,r));
    float welt = smoothstep(.91,.94,r) * (1. - smoothstep(.97,1.,r));
    float shade = 1. - smoothstep(.0,.016,abs(mark-.006));
    return badge * (1. + (stitch + .18*welt - .26*shade) * (1. - smoothstep(.00034,.0011,pixel)));
  }
`;
