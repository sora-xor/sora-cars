import { TAILPIPE } from './car-brightwork';
import { MAX_MOVERS } from '../pixel-art/surfaces';

// The export's local-space drawing. The measured profile runs down the glass from the roof to the hatch sill.
// A number plate, lamp or body emblem keeps its own paint from the parts stage.
export const CAR_DETAILS_GLSL = /* glsl */ `
uniform vec4 layerWheels[${MAX_MOVERS}]; // rear and front axle z, radius, wheel-house radius
uniform vec4 layerSeams[${MAX_MOVERS}]; // door cut pair, deck lip z, bumper height
uniform vec4 layerHatch[${MAX_MOVERS}]; // local top yz, bottom yz
uniform vec4 layerSpan[${MAX_MOVERS}];  // half widths, top and bottom, body height offset, shape (0 none, 1 period, 2 detailed coupe, 3 coupe with stock sleeve)

float coachLine(float d, float halfWidth, float pixel) {
  return 1. - smoothstep(halfWidth - pixel * .5, halfWidth + pixel * .5, abs(d));
}
float roundInset(vec2 p, vec2 size, float radius) {
  vec2 d = abs(p) - size + radius;
  return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - radius;
}

// Shell tail plane, lamp centre and height, signed model row. A negative
// row has separate corner lamps on a painted hatch rather than a black band.
uniform vec4 layerGarnish[${MAX_MOVERS}];
vec3 rearGarnish(ivec2 cell, int slot, float depth, vec3 base) {
  vec4 mount = layerGarnish[slot];
  if (mount.w == 0.) return base;
  vec3 p = (layerToLocal[slot] * vec4(artWorldPosition(vec2(cell) + .5, depth), 1.)).xyz;
  if (p.z > mount.x + .036 || p.y < .18) return base;
  float px = max(.001,artCellWorldSize(depth));
  float close = 1. - smoothstep(.010,.022,px);
  bool wagon = mount.w < 0.;
  float x = abs(p.x), y = p.y - mount.y;
  float halfLens = mount.z * .5;
  float shoulder = halfLens + .014;
  float edge = wagon ? .48 : .205;
  float seam = abs(y) - shoulder;
  // Occlusion in the pressing below the light cluster and the hot return
  // from the bulbs. The licence plate is a separate, independently lit part.
  float aboveBumper = p.y - layerSpan[slot].z - layerSeams[slot].w;
  if (seam > 0. && y < 0. && aboveBumper > .009 && x > edge) {
    float radius = exp2(-seam * 24.);
    base *= 1. - .47 * radius;
    float lamp = max(layerFinish.z * .54, layerBrake(slot + 1));
    base += vec3(.24,.013,.006) * lamp * radius * smoothstep(edge,edge + .18,x) / layerExposure;
  }
  if (aboveBumper > -.025 && aboveBumper < .11) {
    float cut = coachLine(aboveBumper - .009, .006, px);
    base *= 1. - .46 * cut * smoothstep(.20, .28, x);
  }
  // The lower valance rolls under into the chassis shadow. The paint in
  // the recess returns much less sky than the curved bumper below it.
  if (aboveBumper < -.01 && x > .208) {
    float rolled = smoothstep(-.235,-.082,aboveBumper);
    base *= .46 + .54 * rolled;
    base += vec3(.054,.049,.046) * coachLine(aboveBumper + .048,.008,px)
         * (.28 + .72 * layerFinish.z) / layerExposure;
  }
  if (x > edge && !wagon) return base;
  if (!wagon && seam < 0.) {
    // Smoked acrylic bridge between the lamp lenses with a bright upper
    // bevel, a shaded lower seam and red light entering from the ends.
    float v = .5 + .5 * y / shoulder;
    vec3 acrylic = mix(vec3(.052,.047,.051),vec3(.147,.147,.157),smoothstep(.34,.94,v));
    acrylic += vec3(.33,.30,.255) * coachLine(y - shoulder + .009,.004,px);
    acrylic += vec3(.139,.066,.052) * coachLine(y + shoulder - .009,.004,px);
    acrylic += vec3(.204,.016,.009) * exp2(-25. * (edge - x)) * layerFinish.z;
    base = layerRadiance(acrylic);
  }
  if (wagon && x < .236) return base;
  if (wagon && y < .13 && aboveBumper > .02) {
    float fold = x - .422 + .06 * y;
    base *= 1. - .62 * coachLine(fold,.005,px) - .19 * coachLine(fold + .012,.011,px);
    base += vec3(.037,.034,.029) * coachLine(fold - .009,.004,px) / layerExposure;
  }
  if (close <= 0.) return base;
  vec2 size = wagon ? vec2(.159,.075) : vec2(.327,.131);
  vec2 uv = vec2(.5) + vec2((wagon ? -.331 : 0.) - p.x, y + (wagon ? .047 : 0.)) / size;
  if (any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.)))) return base;
  vec2 at = vec2(.5 + uv.x * .5,(abs(mount.w) - 1. + uv.y) / float(${MAX_MOVERS}));
  float lod = max(0., log2(px * 256. / size.x) - .33);
  float face = textureLod(layerPrint,at,lod).r;
  float shade = textureLod(layerPrint,at + vec2(0., .006 / (size.y * float(${MAX_MOVERS}))),lod).r;
  vec3 nickel = mix(vec3(.46,.42,.38),vec3(.906,.886,.807),smoothstep(.33,.61,uv.y));
  return mix(base * (1. - .89 * shade * close),layerRadiance(nickel),face * close);
}

vec3 centreStop(vec3 glass, vec3 film, vec2 lamp, float stop, vec2 slope, float px,
  float facing, vec3 ray, float brake) {
  // The centre stop lamp sits just inside the hatch. Its reflector moves
  // behind the fluted cover, while a little red light reaches the shelf
  // and scatters back from the glass. Keep the flutes below Nyquist.
  if (stop < .174) {
    float foot = px * max(1.,.63 / facing);
    float housing = 1. - smoothstep(.009 - foot,.009 + foot,stop);
    float lens = 1. - smoothstep(-foot,foot,stop);
    float flute = cos(lamp.x * 263.) * (1. - smoothstep(.006,.014,px));
    vec2 bulb = lamp + .022 * vec2(ray.x, dot(ray.yz,normalize(slope))) / max(facing,.3);
    bulb /= vec2(.088,.023);
    float centre = exp2(-dot(bulb,bulb));
    float stopLight = brake * (.61 + .32 * centre + .09 * flute);
    vec3 red = vec3(.156,.031,.047) + vec3(1.,.18 + .26 * centre,.074) * stopLight;
    glass = mix(glass,vec3(.055,.039,.051) + film * .28,housing);
    glass = mix(glass,red,lens);
    float spread = exp2(-max(0.,stop) * 31.) * (1. - smoothstep(.11,.174,stop));
    glass += vec3(.235,.02,.008) * brake * spread * (1. - .88 * lens);
  }
  return glass;
}

vec3 rearWindow(ivec2 c, int slot, vec3 light, float night, float brake, vec3 glazing) {
  vec4 hatch = layerHatch[slot];
  vec2 span = layerSpan[slot].xy;
  vec3 street = min(artLinearToDisplay(glazing * layerLevelExposure), vec3(.93,.84,.81));
  if (span.x <= 0.) return light;
  mat4 toLocal = layerToLocal[slot];
  vec3 origin = (toLocal * artCameraWorld[3]).xyz;
  vec3 worldRay = normalize(artWorldRay(vec2(c) + .5));
  vec3 ray = mat3(toLocal) * worldRay;
  vec2 slope = hatch.zw - hatch.xy;
  vec2 normal = normalize(vec2(-slope.y, slope.x));
  float facing = -dot(normal, ray.yz);
  if (facing < .12 || ray.z < .15) return light;
  float distance = dot(origin.yz - hatch.xy, normal) / facing;
  vec3 p = origin + distance * ray;
  float t = dot(p.yz - hatch.xy, slope) / dot(slope, slope);
  float halfWidth = mix(span.x, span.y, clamp(t, 0., 1.));
  float x = p.x / halfWidth;
  vec2 lamp = vec2(p.x, (t - .876) * length(slope));
  float stop = roundInset(lamp,vec2(.119,.044 * length(slope)), .015);
  // The detailed coupe has its own cabin, defroster and reflected street.
  // Project only the lamp onto its measured rear pane. Keep the reflection
  // on the outside of the glass, in front of the recessed housing.
  if (layerSpan[slot].w > 1.5) {
    if (distance < 0. || t < .5 || t > .985 || stop >= .174) return light;
    float px = max(.001, artCellWorldSize(distance));
    vec3 coated = centreStop(street, layerLinear(street), lamp, stop, slope, px, facing, ray, brake);
    return mix(light,layerRadiance(coated),.94 * (1. - smoothstep(.025,.068,px)));
  }
  if (distance < 0. || t < -.03 || t > 1.03 || abs(x) > 1.04) {
    // The actual glass pass carries the sky, lit windows and the motion of
    // nearby headlights. Darken the transmitted cabin, retaining those highlights.
    vec3 sideTint = mix(vec3(.092,.117,.135), vec3(.053,.071,.090), night);
    vec3 pane = max(sideTint,street * vec3(.72,.82,.85));
    return mix(min(light, .18 / layerExposure), layerRadiance(pane), .91);
  }
  float px = max(.001, artCellWorldSize(distance));
  float row = px / (facing * length(slope));
  float detail = 1. - smoothstep(.036, .077, row);
  // Leave the club transfer across the top and the original parked wiper visible. A double seal
  // follows the trapezoid of the actual rear window, including on the inside of a bend.
  float edge = min((halfWidth - abs(p.x)) / px, min(t, 1. - t) / row);
  if (edge < 1.85) {
    vec3 rubber = mix(vec3(.026,.027,.031), vec3(.146,.155,.167), coachLine(edge - 1.15, .35, 1.));
    return mix(light, layerRadiance(rubber), .88 * detail);
  }
  if (t < .245) return max(min(light, vec3(.58) / layerExposure), layerRadiance(street * .94));
  // The seatbacks, mirror and parcel shelf sit behind the surface of the glass. The deeper shapes
  // slide farther across the pane as the view turns. Keep the model's own lighting in the reflection.
  float across = abs(p.x + .39 * ray.x / ray.z);
  float seat = roundInset(vec2(across - .326, t - .8), vec2(.132 + .084 * smoothstep(.45, .91, t), .354), .075);
  float shoulder = roundInset(vec2(across - .326, t - 1.), vec2(.224, .26), .085);
  vec2 mirrorUV = vec2(p.x + .72 * ray.x / ray.z, t - .411);
  float mirror = roundInset(mirrorUV, vec2(.116, .056), .028);
  float gap = min(mirror, min(seat, shoulder));
  float shadow = 1. - smoothstep(-px, px, gap);
  // Light through the windscreen is filtered twice. Keep the parcel shelf and
  // the tops of the seats cool, with a little piping where they catch the sky.
  float horizon = smoothstep(.34,.65,t) * (1. - smoothstep(.65,.86,t));
  vec3 cabin = mix(vec3(.123,.152,.170), vec3(.064,.077,.094), night);
  cabin += mix(vec3(.085,.082,.065), vec3(.056,.041,.029), night) * horizon;
  vec3 seatTone = mix(vec3(.036,.043,.055), vec3(.072,.082,.096), smoothstep(.48,.84,t));
  seatTone += vec3(.057,.037,.044) * (1. - smoothstep(-.062,-.018,shoulder)) * (1. - .53 * night);
  seatTone += vec3(.138,.078,.093) * coachLine(gap + .012, .006, px);
  seatTone *= 1. - .41 * coachLine(shoulder, .006, px);
  // A slim reflected sky inside the dark frame of the rearview mirror.
  float silver = 1. - smoothstep(-px,px,mirror + .019);
  seatTone += vec3(.127,.099,.151) * silver * detail * (1. - smoothstep(-.027,.029,mirrorUV.y + .18 * mirrorUV.x));
  vec3 glass = mix(cabin, seatTone, shadow) * (1. - .37 * smoothstep(.78,.97,t));
  // The private HDR pass is filtered at the curved window normal. Decode the
  // reflected street independently of the dark glass so that bright objects
  // can sweep across a seatback and continue unbroken over the gap between seats.
  float pillar = smoothstep(.41, .97, abs(x));
  float glancing = 1. - clamp(facing,0.,1.);
  // Subtract the absorption floor in linear light. A fixed subtraction
  // from the transfer curve erased the dim reflections between lamps.
  vec3 image = max(layerLinear(street) - vec3(.005,.007,.009), vec3(0.));
  vec3 film = image * vec3(.49,.655,.72) * (.52 + .31 * pillar + .51 * glancing);
  glass = min(artLinearToDisplay(layerLinear(glass) + film), vec3(.92));
  float border = coachLine(abs(x) - .961,.009,px / halfWidth);
  glass += vec3(.117,.118,.112) * border * detail;
  float gasket = coachLine(t - .956,.012,row);
  glass = mix(glass, vec3(.044,.049,.063), gasket * detail);
  glass = centreStop(glass, film, lamp, stop, slope, px, facing, ray, brake);
  // Copper heater filaments. Fade the rule away before two traces cover the same cell.
  float trace = abs(fract(t * 10. + .12 * x * x) - .5) * .1;
  float wire = max(coachLine(trace, .004, row), coachLine(abs(x) - .932, .005, px / halfWidth));
  float tint = .225 * wire * detail * (1. - smoothstep(.935,.95,abs(x))) * smoothstep(.0,.012,stop);
  glass = mix(glass, vec3(.75,.354,.118), tint);
  return mix(light, layerRadiance(glass), .94 * (1. - smoothstep(.035,.135,row)));
}

// A bright piece of the dashboard can survive the dark-cabin mask as body paint.
// Test the segment to the eye against the inside of the measured window. Keep
// the pillars, club strip, wiper and everything in front of the glass untouched.
bool throughRearWindow(int slot, vec3 part) {
  vec4 hatch = layerHatch[slot];
  vec2 span = layerSpan[slot].xy;
  if (layerCabinGlass < .5 || span.x <= 0. || part.z <= hatch.w || part.y >= hatch.x) return false;
  vec3 eye = (layerToLocal[slot] * artCameraWorld[3]).xyz;
  if (eye.z >= hatch.w) return false;
  vec2 slope = hatch.zw - hatch.xy;
  vec2 normal = normalize(vec2(-slope.y, slope.x));
  float behind = dot(hatch.xy - part.yz, normal);
  float front = dot(eye.yz - hatch.xy, normal);
  if (behind < .05 || front <= 0.) return false;
  vec3 hit = mix(part, eye, behind / (behind + front));
  float t = dot(hit.yz - hatch.xy, slope) / dot(slope, slope);
  return t > .27 && t < .93 && abs(hit.x) < .88 * mix(span.x, span.y, t);
}

// The cars' wheel centres and arch radii are the same measured anchors the body kits use.
// Local projected line widths stay above a cell until the car recedes past the level of detail.
vec3 bodywork(ivec2 cell, int slot, float depth, vec3 base, vec3 glint, vec3 n) {
  float px = max(artCellWorldSize(depth), .001);
  float detail = 1. - smoothstep(.018,.044,px);
  if (layerSpan[slot].w < .5 || detail <= 0.) return glint.r > 0. ? base + layerRadiance(glint) : base;
  vec3 p = (layerToLocal[slot] * vec4(artWorldPosition(vec2(cell) + .5, depth), 1.)).xyz;
  if (layerSpan[slot].w < 1.5 && throughRearWindow(slot, p)) {
    vec3 tint = min(base, vec3(.018,.013,.037) / layerExposure);
    return rearWindow(cell, slot, tint, layerFinish.y, layerBrake(slot + 1), tint);
  }
  p.y -= layerSpan[slot].z;
  // The original outlet catches daylight a few centimetres inside the
  // rolled sleeve. Project its front opening onto that geometry so soot
  // shadows the bore at oblique angles too. Leave the physical rim exposed.
  if (layerSpan[slot].w == 3. && p.z < -1.94 && p.y < .31 && abs(p.x - .465) < .13) {
    vec3 ray = mat3(layerToLocal[slot]) * artWorldRay(vec2(cell) + .5);
    vec3 end = vec3(${TAILPIPE.join(',')});
    if (ray.z > .28 && p.z >= end.z - .005) {
      float bore = length((p.xy - end.xy) - ray.xy * ((p.z - end.z) / ray.z));
      float lip = smoothstep(.032 - px * .5,.038 + px * .5,bore);
      base *= .058 + .942 * lip;
      glint *= lip;
    }
  }
  p.x = abs(p.x);
  vec4 wheels = layerWheels[slot], seams = layerSeams[slot];
  bool coupe = layerSpan[slot].w > 1.5;
  float edge = 0., line = 0., fill = 1.;
  float tooth = artHash01(ivec3(floor(p * 94.)));
  float sheen = artValueNoise(p * vec3(5.,18.,24.), 13);
  float pen = max(.0025, px * .29);
  // Terminate the belt lines at the quarter panel. On a wide car they
  // otherwise continue across the ends of the bumpers and lamp housings.
  if (p.x > .67 && p.y < .91 && p.z > seams.z + .055) {
    // The wheel-house lip, satin alloy rim, side rubbing strip and door cuts.
    vec2 wheel = vec2(p.z - (p.z < 0. ? wheels.x : wheels.y), p.y + layerSpan[slot].z - wheels.z);
    float d = length(wheel);
    float arch = length(vec2(wheel.x, p.y - wheels.z - (coupe ? 0. : .02))) - wheels.w;
    // The sharp return at the tyre, a brushed, flared shoulder and a second
    // thin seam at the trailing edge of the stamping.
    float archLight = smoothstep(-.12,.22,wheel.y + .31 * wheel.x);
    edge = coachLine(arch - .01, pen * 1.4, px) * (.11 + .5 * archLight);
    line = coachLine(arch + .003, pen * 1.94, px);
    line = max(line, .31 * coachLine(arch - .036,pen,px) * archLight);
    fill *= 1. - .23 * coachLine(arch - .028,.012,px);
    if (arch < .0) fill *= .66 + .21 * archLight;
    if (arch < -.03) {
      float rim = .616 * wheels.z;
      float sweep = smoothstep(-.14,.105,wheel.y + .72 * wheel.x);
      float wheelLight = .23 + .71 * sweep;
      wheelLight += .31 * (1. - smoothstep(.039,.067,abs(wheel.x + .42 * wheel.y)));
      float ring = coachLine(d - rim, pen * 1.38, px);
      // The rolled lip catches a warm arc, the recessed hub a thinner cool one.
      edge = max(edge, wheelLight * (.92 * ring + .59 * coachLine(d - rim + .024,pen,px)));
      line = max(line, coachLine(d - rim + .012,pen,px));
      float sidewall = coachLine(d - .84 * wheels.z,.009,px);
      edge = max(edge,.39 * sidewall * wheelLight * (.62 + .38 * tooth));
      line = max(line,coachLine(d - .92 * wheels.z,.008,px));
      if (d < rim - .025) {
        float bevel = smoothstep(.12,.68,abs(n.y));
        // Allow the actual spoke pattern, painted rim and dark openings
        // between spokes to survive the reflected road and sky.
        vec3 alloy = mix(vec3(.066,.071,.088),vec3(.44,.392,.338),bevel * wheelLight);
        base = max(base, layerRadiance(alloy) * detail);
        edge = max(edge, .53 * coachLine(d - .049,.004,px));
      }
    } else if (arch > .028) {
      float door = min(abs(p.z - seams.x), abs(p.z - seams.y));
      line = max(line, .67 * coachLine(door, pen, px));
      edge = max(edge, .38 * coachLine(door - .01, pen, px));
      edge = max(edge, .6 * coachLine(p.y - .525, pen, px));
      line = max(line, .82 * coachLine(p.y - .506, pen, px));
      float waist = p.y + .021 * p.z - .668;
      fill *= .51 + .3 * smoothstep(.46,.55,p.y) + .29 * smoothstep(-.015,.0,waist);
      line = max(line, .43 * coachLine(waist,pen,px));
      edge = max(edge, .77 * coachLine(waist - .014,pen,px) * smoothstep(.32,.59,sheen));
      // Ground bounce along the sill and sharp upper shoulder of the door pressing.
      edge = max(edge, .54 * coachLine(p.y - .288,pen * 1.2,px));
      edge = max(edge, .46 * coachLine(p.y - .802,pen,px) * sheen);
    }
  }
  // Only the coupe has this marker layout. The other five bumpers
  // already carry separate fluted amber covers and a recessed opening.
  if (coupe && p.z > 1.95 && p.y > .18 && p.y < .55 && layerPlateBox[slot].z > layerPlateBox[slot].x) {
    edge = max(edge,.67 * coachLine(p.y - .455,pen,px));
    edge = max(edge,.46 * coachLine(p.y - .246,pen,px));
    if (p.x > .403 && p.x < .711 && p.y > .42 && p.y < .54) {
      // Fluting in the two lower amber marker lenses.
      base *= vec3(.85,.45,.19) * (.93 + .21 * cos(p.x * 194.));
    }
  }
  if (p.z > .84 && p.z < 1.93 && p.y > .642 && p.y < .935 && n.y > .41) {
    float hood = p.x - (.574 - .058 * (p.z - .84));
    line = max(line, .76 * coachLine(hood,pen,px));
    edge = max(edge, .73 * coachLine(hood - .011,pen,px));
    float valley = hood + .105 - .05 * (p.z - .84);
    float lip = smoothstep(.04,.13,p.z - .84) * (1. - smoothstep(1.69,1.91,p.z));
    fill *= 1. - .27 * lip * smoothstep(-.025,.0,valley) * (1. - smoothstep(.04,.085,valley));
    edge = max(edge, .59 * coachLine(valley + .007,pen,px) * lip);
    edge = max(edge, .57 * coachLine(p.z - 1.895,.007,px * 2.));
  }
  if (p.z < seams.z + .16 && p.y > .2) {
    // The coupe has a separate brightwork mesh at the trailing edge. Let
    // that lip shade the pressing just below it. Other cars roll into the
    // rear panel over 49 mm, following the shell's actual cross sections.
    if (p.y > .855) {
      float crease = p.z - seams.z - .036 * p.x * p.x;
      float gate = 1. - smoothstep(.6,.675,p.x);
      if (coupe) {
        float lip = p.y - (.909 - .014 * smoothstep(.54,.63,p.x));
        fill *= 1. - gate * .53 * exp2(-abs(lip + .006) * 84.);
        float cut = p.x - .612 + .074 * (p.z + 1.91);
        line = max(line, .87 * coachLine(cut, pen, px));
        edge = max(edge, .38 * coachLine(cut - .009,pen,px));
      } else {
        edge = max(edge, .45 * gate * coachLine(crease + .043, .009, px * 2.));
        line = max(line, .61 * gate * coachLine(crease + .059, pen, px * 2.));
      }
    }
    if (p.z < seams.z - .06) {
      float belt = p.y - seams.w;
      vec4 lens = layerLens[slot];
      float top = lens.w - layerSpan[slot].z + (coupe ? .034 : .012);
      float trim = p.y - top;
      if (lens.y > lens.x) {
        // The seal is darkest at the edge of the housing and recesses into
        // the tail panel. Tall corner lamps leave a painted centre panel.
        float width = lens.y - lens.x;
        float extent = 1. - smoothstep(lens.y,lens.y + .03,p.x);
        if (width < .29) extent *= smoothstep(lens.x - .028,lens.x,p.x);
        line = max(line,.81 * coachLine(trim,pen,px) * extent);
        edge = max(edge,.33 * coachLine(trim + .011,pen,px) * extent);
        fill *= 1. - .23 * exp2(-abs(trim) * 29.) * extent;
        if (!coupe && width > .29) {
          float lock = length(vec2(p.x,trim - .034));
          line = max(line,1. - smoothstep(.007,.015,lock));
          edge = max(edge,.54 * coachLine(lock - .013,.003,px));
        }
        float stop = max(.24 * layerFinish.z, .58 * layerBrake(slot + 1));
        float pool = smoothstep(lens.x - .08,lens.x + .09,p.x) * extent;
        glint += vec3(1.,.165,.083) * pool * stop * exp2(-abs(belt - .013) * 30.);
      }
      // The backing plate sits in a press-formed recess. Measure its position
      // per body so the shadow goes with a low or high-mounted plate.
      vec4 plate = layerPlateBox[slot];
      if (plate.z > plate.x) {
        vec2 xy = vec2(p.x, p.y + layerSpan[slot].z - .5 * (plate.y + plate.w));
        float recess = roundInset(xy, .5 * (plate.zw - plate.xy) + vec2(.022,.014), .018);
        fill *= .54 + .46 * smoothstep(-.005,.025,recess);
        line = max(line,.62 * coachLine(recess,pen,px));
        edge = max(edge,.42 * coachLine(recess + .008,pen,px) * smoothstep(.01,.08,-xy.y));
      }
      // Stock bumper sampled at the centre, 45 cm and 65 cm from the car's
      // axis. The return curves up at each end and the bottom falls into
      // shadow. Leave the body-colour bumpers on the other cars painted.
      float rise = .028 * smoothstep(.57,.78,p.x);
      float contour = belt - rise;
      edge = max(edge,.34 * coachLine(contour + .013,pen,px));
      line = max(line,.71 * coachLine(contour - .006,pen,px));
      if (coupe && belt < -.029 && p.z < -1.91) {
        float undercut = contour + .13;
        float roll = smoothstep(-.074,.035,undercut);
        fill *= .32 + .55 * roll;
        vec3 rubber = mix(vec3(.042,.039,.052),vec3(.133,.127,.149),roll);
        base = max(base, layerRadiance(rubber * (.91 + .17 * sheen)));
        edge = max(edge,.28 * coachLine(undercut + .008,pen,px));
        line = max(line,.6 * coachLine(undercut + .022,.006,px));
      } else if (!coupe && belt < -.028) {
        fill *= .48 + .52 * smoothstep(-.264,-.155,contour);
      }
    }
  }
  // Stray reflected light on the shoulder, fine stipple and variation in the painted panels.
  if (p.x > .49 && p.y > .79) {
    edge = max(edge, .32 * smoothstep(.58,.79,n.y) * (1. - smoothstep(.84,.97,n.y)));
  }
  // At driving distances only broad changes in the clearcoat resolve.
  fill *= 1. + .035 * (tooth - .5) + .071 * (sheen - .5);
  base *= mix(1., fill * (1. - .68 * line), detail);
  vec3 metal = mix(vec3(.59,.62,.71), vec3(.97,.86,.74), sheen);
  // The moulding above the bumper is painted to match the rest of the car.
  // A little reflected paint remains in its glint as the lip rolls away.
  if (p.z < seams.z && p.y > .45) {
    float peak = max(max(base.r,base.g),base.b);
    vec3 paint = clamp(base / max(peak,.01), 0., 1.);
    metal *= .33 + .67 * paint;
    glint *= .29 + .71 * paint;
  }
  glint = max(glint, metal * edge * detail * (.43 + .04 * tooth));
  return glint.r > 0. ? base + layerRadiance(min(glint, vec3(.94))) : base;
}
`;
