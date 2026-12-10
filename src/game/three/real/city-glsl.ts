/**
 * GLSL of the real picture's city (round 26, CITY): the facades' finishes and the rooms behind the windows.
 *
 * Everything is filtered by its own screen footprint (box-filtered joints, tile tones that fade to their mean), so a
 * facade receding down the street turns to an even texture instead of crawling at 250 km/h.
 */

/** Hashes, value noise and the box-filtered joint function. Prefix `rc`. */
export const RC_COMMON_GLSL = /* glsl */ `
float rcHash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float rcHash1(float x) { return fract(sin(x * 91.3458) * 47453.5453); }
float rcNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(rcHash(i), rcHash(i + vec2(1., 0.)), u.x), mix(rcHash(i + vec2(0., 1.)), rcHash(i + vec2(1., 1.)), u.x), u.y);
}
float rcFbm(vec2 p) { return rcNoise(p) * .55 + rcNoise(p * 2.13 + 7.1) * .3 + rcNoise(p * 4.37 + 3.3) * .15; }
// The integral from 0 to x of a joint indicator: joints \`j\` wide centred on every multiple of the period \`p\`.
float rcJointI(float x, float p, float j) {
  float k = floor(x / p), r = x - k * p;
  return k * j + min(r, j * .5) + max(r - (p - j * .5), 0.);
}
// The share of joint over a footprint \`w\` wide round x: an exact box filter, so a course finer than a pixel is its mean.
float rcJoint(float x, float p, float j, float w) {
  w = max(w, 1e-5);
  return (rcJointI(x + w * .5, p, j) - rcJointI(x - w * .5, p, j)) / w;
}
// Schlick's Fresnel for a dielectric of normal-incidence reflectance f0.
float rcFresnel(float f0, float cosTheta) { float k = 1. - clamp(cosTheta, 0., 1.); float k2 = k * k; return f0 + (1. - f0) * k2 * k2 * k; }
`;

/**
 * The facade finish. Inputs: `m` metres on the face (x along, y up from the lot's grade), `fw` the footprint of a
 * pixel in metres (per axis), `pattern` (WALL_PATTERN rounded), `sheet` (painted iron sheet), `world` (world position).
 * Out: `albedo` multiplier, `height` (m, for the bump), `rough` roughness, `gloss` (0-1, wet reflectivity), `glazed`,
 * `tilt` (each tile's or panel's own small lean off the wall's plane, along and up, in radians: no wall of glazed tile is
 * flat, so the lamps and the sky glow break on it tile by tile and its grid shows at night), `jointMean` (the joints' share
 * of the face, the mean `joint` filters to: the night fill's occlusion in the joints keeps the wall's mean by it) and
 * `resolved` (1 where single tiles cover pixels, 0 where only their mean shows).
 */
export const RC_FACADE_GLSL = /* glsl */ `
struct RcFinish { float tone; float height; float rough; float gloss; float glazed; float joint; vec2 tilt; float jointMean; float resolved; };
// Round 26 (rcOpt7.y, realCity.stucco): painted boards and precast panels weather by day as the period's walls do, in
// broad stains and long runs down the face from the roof's edge and the ledges.
float rcWeathered(vec2 m, vec3 world) {
  float stain = rcFbm(m / vec2(2.3, 1.4) + world.xz * .011 + 5.3);
  float runs = rcNoise(vec2(m.x * 1.3 + world.x * .02 + world.z * .02, m.y * .08));
  return 1. - rcOpt7.y * (.14 * smoothstep(.5, .85, stain) + .12 * smoothstep(.55, .9, runs));
}
RcFinish rcFinish(vec2 m, vec2 fw, float pattern, bool sheet, vec3 world, float wet) {
  RcFinish f = RcFinish(1., 0., .9, 0., 0., 0., vec2(0.), 0., 1.);
  // x: unit along; y: course height; z: stagger; w: joint width (m). Real sizes: 二丁掛け tile 227 x 60, brick 210 x 60,
  // cladding panels, 45 mm mosaic, lapped boards 210, sheet ribs 76 mm.
  vec4 unit = pattern < .5 ? vec4(0.) : pattern < 1.5 ? vec4(.235, .068, .5, .009) : pattern < 2.5 ? vec4(.22, .07, .5, .011)
    : pattern < 3.5 ? vec4(.9, 0., 0., .012) : pattern < 4.5 ? vec4(1.8, 1.2, 0., .016) : pattern < 5.5 ? vec4(.05, .05, 0., .0045)
    : vec4(0., .21, 0., .012);
  if (pattern < .5) {
    // Mortar-washed stucco / painted concrete: broad blotches, fine trowel texture; round 26 (rcOpt7.y, realCity.stucco)
    // a storey-scale wash and the sprayed finish (吹付けタイル) of the period's walls as relief: a stipple of 2-4 cm bumps,
    // gone where it is sub-pixel.
    float blotch = rcFbm(m / vec2(1.7, 1.1) + world.xz * .013);
    float fine = 1. - smoothstep(.02, .08, max(fw.x, fw.y)), stipple = 1. - smoothstep(.008, .03, max(fw.x, fw.y));
    float wash = rcNoise(vec2(m.x * .21 + world.x * .01, m.y * .09 + world.z * .01));
    f.tone = 1. - mix(.16, .2, rcOpt7.y) * smoothstep(.45, .85, blotch) - .1 * rcOpt7.y * (wash - .5) + mix(.05, .06, rcOpt7.y) * (rcNoise(m * 7.3) - .5) * fine;
    float bump = rcNoise(m * 31.) * .6 + rcNoise(m * 67. + 3.1) * .4;
    f.height = (bump - .5) * .003 * stipple * rcOpt7.y;
    f.rough = .88; f.gloss = .02;
    return f;
  }
  float row = unit.y > 0. ? floor(m.y / unit.y) : 0.;
  float along = unit.x > 0. ? (m.x + row * unit.z * unit.x) / unit.x : 0.;
  float jy = unit.y > 0. ? rcJoint(m.y, unit.y, unit.w, fw.y * 1.2) : 0.;
  float jx = unit.x > 0. ? rcJoint(m.x + row * unit.z * unit.x, unit.x, unit.w, fw.x * 1.2) : 0.;
  float joint = clamp(jx + jy - jx * jy, 0., 1.);
  // How far a single tile is resolved (1: many pixels; 0: under a pixel, so only its mean shows).
  float resolved = 1. - smoothstep(.25, .7, max(fw.x / max(unit.x, 1e-3), fw.y / max(unit.y, 1e-3)));
  float id = rcHash(vec2(floor(along), row) + floor(world.xz * .07));
  f.joint = joint;
  float jmx = unit.x > 0. ? unit.w / unit.x : 0., jmy = unit.y > 0. ? unit.w / unit.y : 0.;
  f.jointMean = jmx + jmy - jmx * jmy;
  f.resolved = resolved;
  if (pattern < 2.5 || (pattern > 4.5 && pattern < 5.5)) {
    // Glazed tile or brick: each tile its own tone and glaze, recessed grey joints.
    bool brick = pattern > 1.5 && pattern < 2.5;
    float spread = brick ? .22 : .14;
    f.tone = mix(1., .88 + spread * id + .05 * rcNoise(vec2(along * .5, row * .3)), resolved);
    f.tone = mix(f.tone, brick ? .7 : 1.25, joint);
    f.height = -joint * .004;
    f.glazed = brick ? 0. : 1. - joint;
    f.rough = brick ? mix(.78, .9, joint) : mix(.3 + .14 * id * resolved, .85, joint);
    f.gloss = brick ? .03 : mix(.12 + .08 * id * resolved, .02, joint);
    // Each glazed tile set a little off true (up to about 2.5 degrees; a brick hardly), gone where tiles are sub-pixel.
    vec2 lean = vec2(rcHash(vec2(floor(along) * 1.7 + 3.1, row * .9 + 11.)), rcHash(vec2(row * 2.3 + 5.7, floor(along) * .6 + 1.3))) - .5;
    f.tilt = lean * (brick ? .012 : .085) * resolved * (1. - joint);
  } else if (pattern < 3.5) {
    if (sheet) {
      // Corrugated iron: ribs 76 mm apart, their slope in the bump, laps every 1.82 m, rust blooms.
      float rib = .076, w = fw.x / rib;
      float wave = sin(m.x / rib * 6.2832) * (1. - smoothstep(.3, .6, w));
      f.height = wave * .009;
      float lap = rcJoint(m.y, 1.82, .02, fw.y);
      float bloom = rcNoise(m / vec2(.55, 2.1)) * .6 + rcNoise(m / vec2(.16, 1.1) + 5.) * .4;
      float rust = smoothstep(.62, .76, bloom + .3 * (1. - smoothstep(.15, 2.4, m.y)) + (rcNoise(world.xz / 19.) - .5) * .34);
      f.tone = 1. - lap * .3 - rust * .2;
      f.rough = mix(.45, .85, rust); f.gloss = mix(.18, .03, rust);
      f.glazed = -rust; // negative: rust (the material reads it as an oxide tint)
    } else {
      // Vertical seams: painted board or metal panels.
      f.tone = (1. - joint * .45 + .06 * (id - .5) * resolved) * rcWeathered(m, world);
      f.height = -joint * .006; f.rough = .6; f.gloss = .08;
    }
  } else if (pattern < 4.5) {
    // Cladding panels (precast concrete): dark sealant joints, form-tie holes on a 600 x 450 grid, each panel its tone.
    f.tone = (mix(1., .9 + .16 * id, resolved) - joint * .5) * rcWeathered(m, world);
    f.tilt = (vec2(rcHash(vec2(floor(along) + 7.3, row + 2.1)), rcHash(vec2(row + 4.4, floor(along) + 9.2))) - .5) * .02 * resolved;
    vec2 tie = abs(fract(m / vec2(.6, .45)) - .5) * vec2(.6, .45);
    float hole = (1. - smoothstep(.012, .012 + max(fw.x, fw.y), length(tie))) * (1. - smoothstep(.02, .05, max(fw.x, fw.y)));
    f.tone *= 1. - hole * .35;
    f.height = -joint * .008 - hole * .006; f.rough = .82; f.gloss = .03;
  } else {
    // Lapped timber boards: each board's lower edge shadows the one below; grain from the scan.
    float fromBottom = fract(m.y / unit.y) * unit.y;
    float lip = 1. - smoothstep(0., max(.012, fw.y * 1.5), fromBottom);
    f.tone = 1. - lip * .35 + .1 * (rcHash(vec2(row, 3.)) - .5) * resolved;
    f.height = fromBottom * .08 - lip * .01; f.rough = .8; f.gloss = .02;
  }
  return f;
}
`;

/**
 * The rooms behind the windows (interior mapping, one ray-box per pane in the pane's own frame from screen derivatives).
 * Needs RC_COMMON_GLSL, the uniform `rcRooms` (the photographic back-wall atlas, 4 x 4) and `rcRoomsReady`.
 *
 * `rcRoom(o, d, dims, seed, kind, light, mpp, distanceM, albedo)`: o the entry point on the glass (m from the pane's lower left, z 0),
 * d the ray in the pane frame (x along, y up, z inward, d.z > 0), dims the pane (m), light the room's lamp colour times
 * level (0: unlit). Returns the radiance seen; `albedo` gets the lit albedo, which shows by day.
 */
export const RC_ROOM_GLSL = /* glsl */ `
// Round 27 (CITY): the last traced hit's depth behind the glass (m) and its lamp (a ceiling fitting's share), for the day's
// light falling in from the window (realGlassShader).
float rcHitZ = 0., rcHitLamp = 0.;
vec4 rcRoomAtlas(vec2 cell, vec2 at, float lod) {
  // A back-wall cell of the 4 x 4 atlas, inside a small margin (the gutters are cut away by the build).
  // Rows counted from the atlas's top; the texture's v runs up (flipY), as \`at\` does (floor 0, ceiling 1).
  vec2 uv = (vec2(cell.x, 3. - cell.y) + vec2(.02) + clamp(at, 0., 1.) * .96) / 4.;
  return textureLod(rcRooms, uv, lod);
}
// Round 27 (CITY, rcOpt7.w: realCity.furnish): an office floor's furniture, varied room by room, all traced in the pane's
// frame (no geometry): the desks' rows as boxes (their fronts and the gaps between them, not only their tops), chairs at
// them, a 1.8 m row of steel cabinets across the room in some, a potted plant by the glass in most, a column behind the
// pier, a schedule board on a side wall. Each a plane or a box against the room's hit so far (t), nearest wins.
void rcFurnish(vec3 o, vec3 d, vec2 dims, float seed, float x0, float x1, float y0, float y1, float D, float aa,
    inout float t, inout vec3 p, inout vec3 alb, inout float fall, inout float lamp) {
  float h4 = fract(seed * 173.3 + .37), h5 = fract(seed * 389.1 + .19), h6 = fract(seed * 57.7 + .83), h7 = fract(seed * 731.9 + .61);
  float detail = 1. - smoothstep(.02, .06, aa);
  float yd = y0 + .72;
  vec3 steel = h7 < .5 ? vec3(.46, .48, .46) : h7 < .8 ? vec3(.5, .5, .47) : vec3(.42, .46, .5);
  // The desks' rows (from 1.3 m in, a desk 1.32 m deep every 2.4 m): each row's front panel and, half a metre before it,
  // the chairs' backs (46 cm wide every 78 cm, from .45 to .98 m), seen through the gaps a ray finds between the rows.
  for (int k = 0; k < 3; k++) {
    float zf = 1.3 + 2.4 * float(k);
    if (zf > D - .9) break;
    float tf = (zf - o.z) / d.z;
    if (tf > 0. && tf < t) {
      vec3 q = o + d * tf;
      if (q.y > y0 && q.y < yd && q.x > x0 + .5 && q.x < x1 - .5) { t = tf; p = q; alb = steel * .5; fall = .55; lamp = 0.; }
    }
    float tc = (zf - .45 - o.z) / d.z;
    if (tc > 0. && tc < t) {
      vec3 q = o + d * tc;
      float slot = fract((q.x + float(k) * .31 + h5) / .78);
      if (q.y > y0 + .45 && q.y < y0 + .98 && slot < .59 && q.x > x0 + .6 && q.x < x1 - .6) {
        float back = smoothstep(y0 + .45, y0 + .55, q.y);
        t = tc; p = q; alb = mix(vec3(.08, .08, .09), h6 < .5 ? vec3(.12, .14, .2) : vec3(.18, .16, .14), back); fall = .7; lamp = 0.;
      }
    }
  }
  // A row of tall steel cabinets across the room in a third of the floors (the sections' files), doors 90 cm wide.
  if (h4 < .34) {
    float zc = D * (.5 + .16 * h5), tc = (zc - o.z) / d.z;
    if (tc > 0. && tc < t) {
      vec3 q = o + d * tc;
      float run = fract((q.x - x0) / 7.3 + h6);
      if (q.y > y0 && q.y < y0 + 1.8 && run < .55) {
        float seam = 1. - .45 * (1. - smoothstep(.006, .006 + aa, abs(fract((q.x - x0) / .9) - .5) * .9 - .44)) * detail;
        float handle = (1. - step(.02, abs(fract((q.x - x0) / .9) - .5) * .9 - .38)) * step(abs(q.y - y0 - 1.05), .07) * detail;
        float top = smoothstep(y0 + 1.75, y0 + 1.8, q.y);
        t = tc; p = q; alb = steel * seam * (1. - .5 * handle) * (1. + .3 * top); fall = .85; lamp = 0.;
      }
    }
  }
  // A potted plant by the glass in most rooms (a rubber plant, a weeping fig): pot, stem and a ragged crown of leaves,
  // dark against the lit room; under a few centimetres a pixel, its crown's mean coverage.
  if (h5 < .7) {
    float pz = .4 + .45 * h6, px = dims.x * (.15 + .7 * h7), tp = (pz - o.z) / d.z;
    if (tp > 0. && tp < t) {
      vec3 q = o + d * tp;
      vec2 r = vec2(q.x - px, q.y - y0);
      float potH = .4;
      float pot = step(abs(r.x), .19 - r.y * .06) * step(0., r.y) * step(r.y, potH);
      float stem = step(abs(r.x + sin(r.y * 6. + seed * 9.) * .03), .018) * step(potH, r.y) * step(r.y, 1.2);
      vec2 c = (r - vec2(0., 1.1 + .3 * h4)) / vec2(.36 + .16 * h6, .5 + .22 * h4);
      float rr = length(c);
      float leaf = rcNoise(r * vec2(11., 9.) + seed * 37.) * .7 + rcNoise(r * 23. + seed * 11.) * .3;
      float crown = mix(step(.3 + .45 * rr * rr, leaf), .62 * (1. - smoothstep(.75, 1., rr)), 1. - detail) * step(rr, 1.);
      float hit = max(max(pot, stem), step(.5, crown));
      if (hit > 0.) {
        t = tp; p = q; lamp = 0.;
        alb = pot > 0. ? (h4 < .5 ? vec3(.5, .26, .16) : vec3(.62, .6, .55)) : stem > 0. ? vec3(.12, .09, .06) : vec3(.06, .11, .05) * (.7 + .6 * leaf);
        fall = pot > 0. ? .7 : .5 + .4 * smoothstep(.3, 1., (r.y - 1.) / .8);
      }
    }
  }
  // A column behind the pier at one end of the pane (70 cm square, its face 25 cm in), in half the rooms.
  if (h6 < .5) {
    float cx = h7 < .5 ? -.15 : dims.x + .15;
    vec3 lo = vec3(cx - .35, y0, .25), hi = vec3(cx + .35, y1, .95);
    vec3 inv = 1. / vec3(abs(d.x) > 1e-5 ? d.x : 1e-5, abs(d.y) > 1e-5 ? d.y : 1e-5, d.z);
    vec3 ta = (lo - o) * inv, tb = (hi - o) * inv, tn = min(ta, tb), tx = max(ta, tb);
    float t0 = max(max(tn.x, tn.y), tn.z), t1 = min(min(tx.x, tx.y), tx.z);
    if (t0 > 0. && t0 < t1 && t0 < t) {
      t = t0; p = o + d * t0; lamp = 0.;
      alb = vec3(.6, .58, .54) * (t0 == tn.z ? 1. : .8); fall = .8;
    }
  }
  // A department's plate (部署名板) hung from the ceiling on two wires over the desks, in half the rooms: white, the name in
  // black, 90 by 22 cm, its top half a metre under the ceiling.
  if (h4 > .5) {
    float zp = 1.9 + 2.4 * floor(h6 * 2.), tp = (zp - o.z) / d.z;
    if (tp > 0. && tp < t) {
      vec3 q = o + d * tp;
      float px = dims.x * (.3 + .4 * h5), top = y1 - .5;
      vec2 r = vec2(q.x - px, q.y - top);
      float plate = step(abs(r.x), .45) * step(-.22, r.y) * step(r.y, 0.);
      float wire = step(abs(abs(r.x) - .38), .006 + aa * .5) * step(0., r.y) * step(r.y, .5);
      if (plate + wire > 0.) {
        vec2 cell = floor(vec2((r.x + .36) / .12, (r.y + .17) / .12));
        float ink = plate * step(abs(r.x), .36) * step(-.17, r.y) * step(r.y, -.05) * step(.35, rcHash(cell + seed * 7.)) * detail;
        t = tp; p = q; lamp = 0.; fall = .9;
        alb = wire > 0. && plate < .5 ? vec3(.2) : mix(vec3(.88, .88, .85), vec3(.05), ink * .85);
      }
    }
  }
  // A schedule board (予定表) on a side wall in some rooms: white enamel ruled in a grid, a few names in black.
  if (h7 > .7 && abs(p.x - x0) < .01 + aa || h7 > .7 && abs(p.x - x1) < .01 + aa) {
    vec2 b = vec2(p.z - D * .3, p.y - y0 - 1.05);
    if (b.x > 0. && b.x < 1.8 && b.y > 0. && b.y < .9) {
      vec2 g = abs(fract(b / vec2(.3, .15)) - .5);
      float rule = (1. - smoothstep(.45, .47, max(g.x * 1.0, g.y))) ;
      float ink = step(.72, rcHash(floor(b / vec2(.3, .15)) + seed)) * detail;
      alb = vec3(.86, .87, .85) * mix(.75, 1., rule) * (1. - .7 * ink); fall = max(fall, .8);
    }
  }
}
vec3 rcRoom(vec3 o, vec3 d, vec2 dims, float seed, float kind, vec3 light, float mpp, float distanceM, out vec3 albedoOut) {
  bool office = kind > .5 && kind < 1.5, lobby = kind > 3.5, home = kind < .5;
  float h1 = fract(seed * 517.37 + .13), h2 = fract(seed * 911.71 + .57), h3 = fract(seed * 263.9 + .71);
  // The room's box (m, the pane's lower left at the origin): wider than the pane, floor under the sill, ceiling over the head.
  float sill = lobby ? .05 : dims.y > 1.85 ? .08 : .88;
  // An office is open plan: it runs on past the pane (its photographs repeat every 4.5 m along it), so a driving view
  // down the facade looks along the floor into the depth, not at a plaster wall beside each pane.
  float x0 = -(office ? 4.2 : lobby ? 2.2 : .45), x1 = dims.x - x0;
  float y0 = -sill, y1 = dims.y + (office ? .42 : lobby ? .7 : .3);
  float D = office ? 5.6 + 1.6 * h3 : lobby ? 7. : 3.4 + .8 * h3;
  // A ray parallel to a pair of walls never meets them (the back wall bounds it).
  float tz = (D - o.z) / max(d.z, 1e-4);
  float tx = d.x > 1e-5 ? (x1 - o.x) / d.x : d.x < -1e-5 ? (x0 - o.x) / d.x : tz;
  float ty = d.y > 1e-5 ? (y1 - o.y) / d.y : d.y < -1e-5 ? (y0 - o.y) / d.y : tz;
  float t = min(tx, min(ty, tz));
  vec3 p = o + d * t;
  float aa = mpp * (distanceM + t) / max(distanceM, .01);
  vec3 alb; float lamp = 0.;
  // The light falling on a point of the room: bright under the ceiling, falling toward the floor and the back.
  float fall = mix(.55, 1., smoothstep(y0, y1, p.y)) * mix(1., .72, clamp(p.z / D, 0., 1.));
  if (t == tz) {
    // The back wall: the photographic atlas (offices rows 0-1, homes rows 2-3), its width spread over the room's.
    vec2 cell = vec2(floor(h1 * 4.), home ? 2. + step(.5, h2) : step(.5, h2));
    float span = office ? 4.5 : x1 - x0, bay = floor((p.x - x0) / span);
    if (office) cell.x = mod(cell.x + bay, 4.);
    vec2 at = vec2((p.x - x0 - bay * span) / span, (p.y - y0) / (y1 - y0));
    float lod = log2(max(aa * 380. / max(span, .5), 1.));
    alb = rcRoomsReady > .5 ? rcRoomAtlas(cell, at, lod).rgb * .9 : vec3(.45, .42, .38);
    fall = 1.;
  } else if (t == ty && d.y > 0.) {
    // The ceiling: offices a grid of acoustic tiles with rows of twin-tube fittings; homes a plain ceiling with a ring lamp.
    alb = vec3(.62, .62, .6);
    fall = .45;
    if (office || lobby) {
      vec2 g = abs(fract(p.xz / .6) - .5) * .6;
      alb *= 1. - .25 * (1. - smoothstep(.006, .006 + aa, min(g.x, g.y)));
      float rowZ = fract((p.z - .9) / 1.8) * 1.8, alongX = fract((p.x + 10.) / 1.85) * 1.85;
      float fitting = (1. - smoothstep(.09, .09 + aa, abs(rowZ - .9))) * (1. - smoothstep(.62, .62 + aa, abs(alongX - .92)));
      lamp = fitting * 3.2;
      if (office && rcOpt7.w > 0.) {
        // Round 27 (furnish): bare twin tubes on an inverted-Fuji housing (逆富士), the white housing between them lit, the
        // ceiling round each fitting brighter and darker between the rows (the room's light falls from the fittings).
        float across = abs(rowZ - .9), along = abs(alongX - .92);
        float inRun = 1. - smoothstep(.62, .62 + aa, along);
        float tubes = (1. - smoothstep(.016, .016 + aa, abs(across - .06))) * inRun;
        float housing = (1. - smoothstep(.1, .1 + aa, across)) * inRun;
        float pool = exp(-across * across * 3.5 - max(along - .5, 0.) * max(along - .5, 0.) * 5.);
        float fine = 1. - smoothstep(.015, .05, aa);
        lamp = mix(fitting * 1.9, tubes * 4.2 + housing * .55, fine);
        fall = .2 + .45 * pool;
      }
    } else {
      vec2 c = vec2((x0 + x1) * .5 + (h2 - .5) * .6, D * .45);
      float r = length(p.xz - c);
      lamp = (1. - smoothstep(.2, .2 + aa, r)) * (h3 < .5 ? 3. : 2.2);
      alb *= 1. + .4 * (1. - smoothstep(.2, 1.4, r));
    }
  } else if (t == ty) {
    // The floor: vinyl tile in offices, tatami or boards in homes.
    vec2 g = abs(fract(p.xz / (home ? vec2(.9, 1.8) : vec2(.3))) - .5);
    alb = (home ? vec3(.42, .36, .22) : vec3(.2, .22, .2)) * (1. - .2 * step(.47, max(g.x, g.y)));
    fall = .8;
  } else {
    // A side wall: painted plaster; offices steel cabinets along its foot, homes a tansu. Seen at a driving angle a near
    // room is mostly side wall: there it shows another of the atlas's photographs (shelves, a calendar, a doorway)
    // along its depth, a little darker than the back wall.
    alb = home ? vec3(.62, .55, .44) : vec3(.6, .6, .56);
    float wallPhoto = rcRoomsReady > .5 ? 1. - smoothstep(.02, .045, aa) : 0.;
    if (wallPhoto > 0.) {
      vec2 cell2 = vec2(floor(fract(h1 + .5 + (d.x > 0. ? .25 : 0.)) * 4.), home ? 2. + step(.5, fract(h2 + .5)) : step(.5, fract(h2 + .5)));
      vec2 at2 = vec2(clamp(p.z / D, 0., 1.), (p.y - y0) / (y1 - y0));
      alb = mix(alb, rcRoomAtlas(cell2, at2, log2(max(aa * 380. / max(D, .5), 1.))).rgb * .8, wallPhoto);
    }
    float tall = office ? 1.1 : .9;
    float cabinet = step(p.y, y0 + tall) * step(.6, p.z) * step(p.z, D - .5);
    float drawers = 1. - .4 * (1. - smoothstep(.01, .01 + aa, abs(fract((p.y - y0) / .37) - .5) * .37 - .17));
    alb = mix(alb, (office ? vec3(.36, .37, .37) : vec3(.3, .18, .1)) * drawers, cabinet);
  }
  // Offices: rows of desks at .72 m, their tops catching the tubes, their fronts dark.
  if (office || lobby) {
    float yd = y0 + .72;
    if (d.y < 0. && o.y > yd) {
      float td = (yd - o.y) / d.y;
      vec3 q = o + d * td;
      float band = fract((q.z - 1.3) / 2.4);
      if (td < t && q.z > 1.3 && q.z < D - .8 && band < .55 && q.x > x0 + .5 && q.x < x1 - .5) {
        t = td; p = q;
        float paper = step(.6, rcHash(floor(q.xz / vec2(.45, .3)) + seed * 13.)) * .25;
        alb = vec3(.42, .45, .42) + paper; fall = .95; lamp = 0.;
      }
    }
    float tf = (1.3 - o.z) / d.z;
    vec3 f = o + d * tf;
    if (tf < t && tf > 0. && f.y < yd && f.y > y0 && f.x > x0 + .5 && f.x < x1 - .5) {
      t = tf; p = f; alb = vec3(.16, .17, .17); fall = .5; lamp = 0.;
    }
  }
  if (office && rcOpt7.w > 0.) {
    // (Round 27, second pass, rcOpt11.z: realCity.furnishPx: the furniture only where the pane's shorter side spans that many pixels
    // or more; under it the room reads as its walls, ceiling and fittings alone.)
    if (min(dims.x, dims.y) > rcOpt11.z * mpp) rcFurnish(o, d, dims, seed, x0, x1, y0, y1, D, aa, t, p, alb, fall, lamp);
    // A night office reads by its fittings: its walls and furniture a little under round 26's, so the photographs and the
    // furniture show instead of a pale wash (the tubes as bright as before). After hours most floors keep only the
    // fittings over the desks still in use on: a lit stretch of the floor (2.5-7.5 m) and the rest in its shade, the
    // fittings there off; a third of the rooms lit throughout.
    float zoneC = mix(x0 + 2., x1 - 2., h3), zoneW = 2.5 + 5. * h1;
    float fx = (floor((p.x + 10.) / 1.85) + .5) * 1.85 - 10.;
    float zone = h2 < .34 ? 1. : 1. - smoothstep(zoneW, zoneW + 2.5, abs(p.x - zoneC));
    float fittingOn = h2 < .34 ? 1. : step(abs(fx - zoneC), zoneW + .9);
    // (Round 27, second pass: after hours only; by day the whole floor works, its fittings on.)
    float evening = rcOpt9.y > 0. ? clamp(cityNight, 0., 1.) : 1.;
    if (t == ty && d.y > 0.) lamp *= mix(1., fittingOn, evening);
    fall *= mix(1., .72 * mix(.16, 1., zone), evening);
  }
  rcHitZ = p.z; rcHitLamp = lamp;
  albedoOut = alb * fall;
  return alb * light * fall + light * lamp;
}
`;
