import { SORA_BADGE_GLSL } from './car-badge';

// The authored fingers and the end of the suit are separate skinned meshes.
// Measure in the seated rest pose, before elbows bend and the handwheel turns.
// Both forearms end at y=.79993, z=.24855, 149.23 mm either side of the hub.
// +x in the folded frame points in towards the thumb, +y down the arm towards
// the fingers, +z through the back of the wrist. Dimensions are metres.
export const gloveFit = {
  hubX: -.36449, wrist: [.14923,.79993,.24855], fore: [-.19,.452,.872],
  across: [-.872,0,-.19], cuff: -.046, reach: .132, half: .052, palm: -.105, back: .049,
} as const;
export const GLOVE_GLSL = /* glsl */ `
  vec3 gloveFit(vec3 p) {
    vec3 joint = vec3(abs(p.x - (${gloveFit.hubX})),p.yz) - vec3(${gloveFit.wrist});
    const vec3 fore = normalize(vec3(${gloveFit.fore}));
    const vec3 across = normalize(vec3(${gloveFit.across}));
    return joint * mat3(across,fore,cross(across,fore));
  }

  float gloveLine(float d, float w, float aa) {
    return min(1.,w/aa) * (1. - smoothstep(w-aa,w+aa,abs(d)));
  }

  // Interpolated grain, in the skin's rest frame. Filter the small
  // pores away before a moving wrist can resolve them as isolated dots.
  float gloveGrain(vec2 p, float pixel) {
    vec4 x = floor(p.x) + vec4(0.,1.,0.,1.);
    vec4 y = floor(p.y) + vec4(0.,0.,1.,1.);
    vec4 h = fract(x*.1031 + y*.11369);
    h *= 33.33 + h;
    h = fract(2.*h*h) - .5;
    vec2 t = fract(p);
    t *= t*(3. - 2.*t);
    vec2 row = mix(h.xz,h.yw,t.x);
    return mix(row.x,row.y,t.y) * (1. - smoothstep(.00047,.00182,pixel));
  }

  // Compressed leather has a narrow valley between two round shoulders.
  float gloveFold(float distanceToFold, float width) {
    float t = min(1.,abs(distanceToFold)/width);
    float w = 1. - t*t;
    return (5.*t*t-1.)*w*w;
  }

  // Convert a height measured in metres to a normal in the moving hand's
  // view space. Bound the slope where a sleeve turns away from the lens.
  vec3 gloveBump(vec3 n, vec3 eye, float h) {
    vec3 dx = -dFdx(eye), dy = -dFdy(eye);
    vec3 u = cross(dy,n), v = cross(n,dx);
    float area = dot(dx,u);
    vec3 slope = (dFdx(h)*u + dFdy(h)*v) * sign(area) / max(1.e-10,abs(area));
    return normalize(n - slope*inversesqrt(1. + 6.*dot(slope,slope)));
  }

  vec3 gloveLeather(vec3 q, vec3 n, vec3 light, vec3 bounce, float rim) {
    // Grain wrapped across the back, with a dulled palm and a burnished
    // shoulder catching a broad highlight as the fingers roll over the rim.
    float worn = smoothstep(-.016,.02,q.z);
    float sheen = pow(max(0.,dot(n,normalize(vec3(-.15,.96,-.24)))),9.);
    vec3 hide = mix(vec3(.017,.017,.019),vec3(.039,.04,.047),worn);
    vec3 leather = hide * (.125 + light) + .037*bounce;
    return leather + (.013 + .093*sheen + .081*rim) * (.11 + light) * (.44 + .56*worn);
  }
`;

// The perforated panel sits above the curled fingers. A cord follows the
// outer knuckle and runs back into the two halves of the wrist closure.
export const GLOVE_HAND_GLSL = /* glsl */ `
  vec2 gloveRelief(vec3 q, float pixel, float side, out vec2 trim) {
    float aa = .48*pixel;
    vec2 sheet = vec2(q.x - .33*q.z + .003, q.y - .24*q.z);
    float welt = abs(sheet.x) - (.014 + .059*q.y);
    float panel = smoothstep(-.005,.012,q.z) * (1. - smoothstep(.068,.09,sheet.y));
    vec2 pitch = sheet/.0048;
    pitch.x += .5*mod(floor(pitch.y),2.);
    float hole = length(fract(pitch)-.5)*.0048;
    float punched = gloveLine(hole,.00065,aa) * (1. - smoothstep(.001,.0028,pixel));
    punched *= panel * (1. - smoothstep(-.004,-.001,welt));
    float piping = panel * gloveLine(welt,.00089,aa);
    float seam = panel * gloveLine(welt,.0024,aa);
    trim = vec2(piping,punched);
    // The cuff compresses the heel of the hand. A second, oblique
    // crease runs back from the thumb where it curls around the rim.
    float x = sheet.x;
    float fold = gloveFold(sheet.y - .01 + (.23 + 9.*x)*x + .0013*side,.0048);
    fold += .78 * gloveFold(sheet.y - .038 + .54*x + 10.*x*x - .002*side,.0059)
      * smoothstep(-.018,.009,x);
    fold *= panel;
    float grain = gloveGrain(sheet*vec2(641.,509.) + 4.*side,pixel);
    float height = .00072*fold + .00085*piping - .00034*seam - .00055*punched + .00026*grain;
    return vec2(height, .23*grain + .42*min(0.,fold) - .46*seam);
  }

  vec3 gloveHand(vec2 trim, vec3 leather, vec3 light) {
    return mix(leather * (1. - .77*trim.y), vec3(.37,.012,.011)*(.13 + light),trim.x);
  }
`;

// A cylindrical cuff with two rows of lockstitch and an embroidered patch.
// Project onto the upper quadrant only so the mark cannot repeat underneath.
export const GLOVE_CUFF_GLSL = SORA_BADGE_GLSL + /* glsl */ `
  vec2 gloveRelief(vec3 q, float pixel, float side, out vec2 trim) {
    float x = q.x - .315*q.z;
    float grain = gloveGrain(vec2(x*567.,q.y*718.) + 8.*side,pixel);
    float back = smoothstep(-.013,.012,q.z);
    float aa = .48*pixel;
    float along = q.y + .017;
    float edge = abs(along) - .025;
    float cord = gloveLine(edge,.00117,aa);
    float seam = gloveLine(edge + .0036,.00056,aa);
    trim = vec2(cord,seam);
    // Rolled edge of the strap and a raised embroidered patch. Seat
    // the patch in the leather, with a narrow shadow outside the binding.
    float d = length(vec2(.949*q.x - .315*q.z,along)) - .012;
    float patchTop = (1. - smoothstep(-.001-aa,.0003+aa,d)) * back;
    float seat = gloveLine(d-.0005,.00145,aa) * back;
    float height = .00077*cord - .00024*seam + .00085*patchTop - .00039*seat;
    // The looser suit bunches just below the wrist closure. Vary the
    // pinch direction on each arm and flatten the fabric up the sleeve.
    float fold = gloveFold(q.y + .055 - .006*sin(82.*x+side),.0076);
    fold += .72*gloveFold(q.y + .076 + .48*x - .007*sin(71.*x-.7*side),.011);
    fold *= back * smoothstep(-.154,-.086,q.y) * (1. - smoothstep(-.053,-.044,q.y));
    height += .00165*fold + .00025*grain;
    return vec2(height, .21*grain + .39*min(0.,fold) - .58*seat);
  }

  // Tape sewn into the outer sleeve. Use arc length around the forearm
  // so the two stripes stay parallel over the folds of the fabric.
  vec3 sleeveTape(vec3 q, float pixel, vec3 jacket, vec3 light) {
    if (q.y >= -.043 || q.y < -.253 || abs(q.x) > .083 || q.z < -.019 || q.z > .083) return jacket;
    float aa = max(.00014,.55*pixel);
    float across = (atan(q.x,q.z) + .025) * (.027 - .11*q.y);
    float width = .010 - .004*smoothstep(.202,.244,-q.y);
    float top = abs(across) - width;
    float tape = 1. - smoothstep(-aa,aa,top);
    float stripe = 1. - smoothstep(.003-aa,.003+aa,abs(across+.002));
    float thread = .64 + .36*cos(1780.*q.y)*(1.-smoothstep(.00055,.0017,pixel));
    vec3 twill = mix(vec3(.67,.61,.49),vec3(.54,.016,.012),stripe);
    float grain = sin(3060.*q.y + 1510.*across) * (1.-smoothstep(.00026,.00135,pixel));
    vec3 fabric = mix(jacket,twill * light * (.82 + .12*thread),tape);
    fabric *= 1. - .54*gloveLine(top-.0005,.00068,aa);
    fabric += light * .26*thread*gloveLine(top-.0022,.00042,aa);
    fabric *= 1. - .48*exp(-226.*abs(q.y+.045));
    return mix(jacket,fabric*(1.+.12*grain),smoothstep(-.249,-.222,q.y));
  }

  vec3 gloveCuff(vec3 q, float pixel, vec2 trim, vec3 leather, vec3 light) {
    float aa = .48*pixel;
    float along = q.y + .017;
    float edge = abs(along) - .025;
    float loop = abs(fract(atan(q.x,q.z)*6.) - .5);
    float thread = mix(.57,1. - smoothstep(.17,.4,loop),1. - smoothstep(.001,.0035,pixel));
    leather *= 1. - .51*gloveLine(edge,.0026,aa);
    leather += (.16 + light) * (vec3(.44,.009,.012)*trim.x + vec3(.52,.36,.24)*trim.y*thread);
    vec2 uv = vec2(.949*q.x - .315*q.z,along)/.012;
    float cuffMask = smoothstep(.012,.02,q.z);
    float power = clamp(.26 + dot(light,vec3(.21,.53,.16)),.29,.93);
    vec3 badge = soraBadge(leather,uv,power);
    return mix(leather,soraEmbroidery(badge,uv,.012,pixel),cuffMask);
  }
`;

// Read the rest pose before the cabin lighting runs. Keep both derivative
// operations outside the wrist branch, including over a moving silhouette.
export const GLOVE_SURFACE = /* glsl */ `
  vec3 glove = gloveFit(soraPart);
  float pixel = max(.00008,max(length(dFdx(soraPart)),length(dFdy(soraPart))));
  vec2 gloveTrim = vec2(0.), relief = vec2(0.);
  if (pixel < .0049 && glove.y > -.16 && glove.y < ${gloveFit.reach} && abs(glove.x) < .064
      && glove.z > ${gloveFit.palm} && glove.z < .062) {
    float side = sign(soraPart.x - (${gloveFit.hubX}));
    float detail = 1. - smoothstep(.0019,.0049,pixel);
    relief = gloveRelief(glove,pixel,side,gloveTrim) * detail;
    gloveTrim *= detail;
  }
  normal = gloveBump(normal,vViewPosition,relief.x);
`;

export function wearGlove(cuff: boolean, base: string) {
  return /* glsl */ `
    vec3 finish = ${base};
    ${cuff ? 'if (soraActor < 0. || soraActor == 3.) finish = sleeveTape(glove,pixel,finish,(incident + dash + .045)*(.42 + .58*weave)*shade);' : ''}
    if (glove.y > ${gloveFit.cuff} - pixel && glove.y < ${gloveFit.reach} && abs(glove.x) < ${gloveFit.half}
        && glove.z > ${gloveFit.palm} && glove.z < ${gloveFit.back}) {
      vec3 light = incident + dash;
      vec3 leather = gloveLeather(glove,n,light,bounce,rim);
      leather += cabinShine * (.32 + .48*smoothstep(-.016,.02,glove.z));
      ${cuff ? `finish = mix(finish,gloveCuff(glove,pixel,gloveTrim,leather,light),smoothstep(${gloveFit.cuff}-pixel,${gloveFit.cuff}+pixel,glove.y));`
             : `finish = gloveHand(gloveTrim,leather,light);`}
    }
    gl_FragColor.rgb = finish * (max(.12,1. + relief.y)*cabinTransmission / soraEnamel.x);
  `;
}
