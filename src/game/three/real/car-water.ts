// Water on paint and vinyl, shared by the street and custom garage.
export const CAR_WATER_GLSL = /* glsl */ `
  // A staggered, randomly occupied field in body-space metres. Use one
  // rotated frame per surface so rows don't follow the sills. Return
  // coordinates in radii and coverage after filtering by the pixel area.
  vec3 rainBead(vec2 uv, float pixel, float water, float density) {
    mat2 turn = mat2(.941,.339,-.339,.941);
    vec2 cell = turn * uv * density;
    cell.x += fract(floor(cell.y) * .618);
    vec3 seed = fract(floor(cell).xyx * vec3(.1031,.11369,.13787));
    seed += dot(seed,seed.yzx + 33.33);
    seed = fract((seed.xxy + seed.yzz) * seed.zyx);
    vec2 d = (fract(cell) - .19 - .62 * seed.xy) * turn;
    float size = fract(31.7*seed.z);
    d.y *= 1. - .22*size;
    float r = .042 + .1*size*size;
    float footprint = pixel*density;
    float area = r*r + .24*footprint*footprint;
    float load = smoothstep(0.,.24,water - 1.29*seed.z);
    // Fade each size independently so a bright reflection never jumps
    // between single pixels, even in a moving view of a dark car.
    float coverage = load * (1. - smoothstep(.61*r,1.89*r,footprint)) * r*r / area;
    return vec3(d * inversesqrt(area),coverage);
  }

  // Large drops collect small ones. Use one footprint at their overlap
  // so the same light is never counted twice. The fine field disappears
  // before the larger drops as the car recedes.
  vec3 coatBeads(vec2 uv, float pixel, float load) {
    vec3 bead = rainBead(uv,pixel,load,32.);
    if (pixel < .007) {
      vec3 mist = rainBead(uv.yx + vec2(.321,.163),pixel,load,81.).yxz;
      mist.z *= .78;
      if (dot(bead.xy,bead.xy) > 1.42 || bead.z < mist.z*.1) bead = mist;
    }
    return bead;
  }

  // Light concentrates at the opposite edge of the cap from the
  // specular image of the source. Both fall away with pixel coverage.
  vec3 beadLight(vec3 base, vec3 incident, vec3 bead, float strength) {
    if (bead.z == 0.) return base;
    float d2 = dot(bead.xy,bead.xy);
    float lens = 1. - smoothstep(.4,1.36,d2);
    vec2 h = bead.xy - vec2(.19,.36);
    float catchLight = exp2(-18.*dot(h,h));
    float edge = 1. - smoothstep(.03,.47,abs(d2 - .71));
    float focus = edge * smoothstep(.1,.82,-bead.y - .22*bead.x);
    vec3 lit = incident * (1.32*catchLight + .39*focus + .043*edge);
    return base + strength * bead.z * (lit - base * (.37*lens + .27*edge));
  }
`;

// Joined drops creep down the glass and pull a much narrower thread of
// water behind them. Distances are in surface metres. Returning bend, area
// and light separately lets a small drop glisten without displacing a
// whole pixel's reflection, especially on a nearly edge-on hatch.
export const RAIN_RUNOFF_GLSL = /* glsl */ `
  vec4 rainRunoff(vec2 sheet, vec2 pixel, float water, float time) {
    const vec2 stride = vec2(.046,.105);
    vec2 cell = sheet / stride;
    // Stagger the columns independently. A constant offset between
    // neighbours made diagonals across broad horizontal panels.
    float column = fract(floor(cell.x)*.1031);
    cell.y += fract(column * (column + 31.32));
    vec3 seed = fract(floor(cell).xyx * vec3(.1131,.1271,.1733));
    seed += dot(seed, seed.yzx + 31.32);
    seed = fract((seed.xxy + seed.yzz) * seed.zyx);
    float phase = fract(time * (.13 + .47*seed.y) + seed.x*7.29);
    float load = smoothstep(.04,.31,water - .87*seed.z)
               * smoothstep(0.,.14,phase) * (1. - smoothstep(.8,1.,phase));
    // Both the drop and its trail are proportional to this load.
    if (load == 0.) return vec4(0.);
    vec3 shape = fract(seed.zyx*vec3(23.67,13.48,31.17));
    // Each drop follows a fixed track in surface space. The cap and
    // the receding thread follow the same shallow bends as it moves.
    vec2 at = fract(cell);
    float path = (.5 - smoothstep(.24,.66,at.y)) * (shape.x - .5);
    float start = .42 + .16*shape.y;
    vec2 centre = vec2(.22 + .56*seed.x, mix(start,.16,phase*phase));
    vec2 d = (at - centre) * stride;
    d.x += .014*path;
    float run = .009 + .033*seed.y;
    float radius = .002 + .0037*shape.z*shape.z;
    vec2 r = vec2(radius, radius*(1.15 + .86*seed.y));
    vec2 variance = r*r + .18*pixel*pixel;
    vec2 p = d*inversesqrt(variance);
    float area = load * r.x*r.y * inversesqrt(variance.x*variance.y);
    float disc = area * (1. - smoothstep(.13,1.52,dot(p,p)));
    // The wet trail tapers and catches the lamp on the edge opposite
    // the dark centre. Use the narrower of the trail and pixel widths.
    float head = smoothstep(.0,r.y,d.y);
    float thread = radius * (.47 - .26*smoothstep(0.,run,d.y));
    float width = thread*thread + .18*pixel.x*pixel.x;
    float q = d.x*inversesqrt(width);
    float tail = load * head * (1. - smoothstep(.67*run,run,d.y))
               * thread*inversesqrt(width) * exp2(-1.53*q*q);
    vec2 h = p - vec2(.19,.32);
    float gleam = area * exp2(-3.4*dot(h,h))
                + disc * .65*smoothstep(.24,.8,-p.y) + .47*tail;
    return vec4(p*disc + vec2(q,0.)*tail,disc + .53*tail,gleam);
  }
`;
