import * as THREE from 'three';
import { ManagedTextureLoader } from '../asset-texture-loader';
import { INN_ART } from '../period-city/painted-shops';
import type { RealShader } from './city';
import { RC_COMMON_GLSL, RC_PLATE_GLSL } from './city-glsl';
import { decorateRealGloss } from './gloss';
import { INN_ROOMS, INN_ROOMS_GLSL, loadInnSheet } from './inn-rooms';
import { bindRelief, CUT_CEDAR_GLSL, RELIEF_GLSL } from './keshou';
import { realLight } from './light-state';
import { WASHI_GLSL } from './washi';
import { SHOP_STAMP_GLSL } from './kumiko';

const { cell, columns, keys, pad } = INN_ART;
const rows = Math.ceil(keys.length / columns);

/** Shoji and slats filter the residential room atlas. Clear windows have
 * their own interiors, with the painted screens as a loading fallback. */
const INN_ROOM = /* glsl */ `
const vec2 innGrid = vec2(${columns}., ${rows}.);
const float innScale = ${cell}. / ${cell - 2 * pad}.;
uniform float innWet;

// The translucent paper lies behind a 24 mm deep grid. Filter each
// member's projected return independently so narrow ribs still obstruct
// the correct fraction of a distant pixel. Split the reflected and
// transmitted lobes at the same edge.
float innScreen(vec2 p, vec2 dims, vec2 fw, vec2 slant, bool slats) {
  vec2 pitch = dims / max(vec2(1.),floor(dims / (slats ? vec2(.134,.93) : vec2(.264,.198))+.5));
  vec2 width = slats ? vec2(.048,.042) : vec2(.018,.014);
  vec2 run = clamp(slant*.024,-.72*pitch,.72*pitch);
  vec2 band = p + .5*run;
  width = min(pitch,width+abs(run));
  return (1.-rcJoint(band.x,pitch.x,width.x,fw.x)) *
         (1.-rcJoint(band.y,pitch.y,width.y,fw.y));
}

// Only apply these finishes to the atlas cells that represent solids.
// The original artwork remains the label and the fallback for other
// cells. Reconstruct the surface axes from the geometry in view space.
void innSolid(int id, vec2 uv, vec2 ax, vec2 ay, vec3 along, vec3 up, vec3 variation,
              inout vec3 albedo, inout vec3 bend, inout float rough, inout float gloss) {
  vec2 sizeM = max(vec2(length(along),length(up)),vec2(.001));
  along /= sizeM.x;
  up /= sizeM.y;
  vec2 pos = uv*sizeM;
  vec2 dx = ax*sizeM, dy = ay*sizeM;
  vec2 fw = max(abs(dx)+abs(dy),vec2(.0001));
  float wash = rcNoise(variation.xz*.62 + variation.y*vec2(.17,-.54));
  if (id == ${keys.indexOf('timber')} || id == ${keys.indexOf('boards')}) {
    // Continuous grain across the rafter lining. On a skirting board
    // leave a dark rebate between individual planks of uneven value.
    bool casing = id == ${keys.indexOf('timber')} && sizeM.x < .26;
    float count = casing ? 1. : max(1.,floor(sizeM.x/.179+.5));
    float pitch = sizeM.x/count;
    float centre = min(floor(pos.x/pitch),count-1.)+.5;
    float seed = rcHash(vec2(centre,floor(vColor.r*71.+.5)));
    vec2 cut = vec2(pos.x-centre*pitch,pos.y);
    float visible = 1. - smoothstep(.26,.96,fw.x/pitch);
    float edge = max(.5*pitch-abs(cut.x),0.);
    float seam = clamp((.003+.5*fw.x-edge)/fw.x,0.,1.)*visible;
    float bevel = clamp((.010+.5*fw.x-edge)/fw.x,0.,1.)*visible;
    vec2 grain = vec2(.42,.91);
    KsFinish timber = ksField(4.,(cut/grain).yx+seed*vec2(.53,1.37),
                              (dx/grain).yx,(dy/grain).yx,visible);
    ksCut(timber,cut,dx,dy,pitch,seed);
    float sun = clamp(.72*wash+.5*(seed-.26)*visible,0.,1.);
    float soak = (1.-smoothstep(.02,.14+.18*wash,pos.y))*(.48+.52*innWet);
    vec3 wood = casing ? vec3(.159,.061,.023) : vec3(.074,.026,.012);
    wood = mix(wood,wood*vec3(1.23,1.81,2.32),sun*sun);
    float value = mix(1.,timber.gain*(.64+.74*seed),visible);
    albedo = wood * value * (1.-.68*seam-.38*soak+.13*bevel) * vColor.r;
    bend = along * (timber.slope.y + sign(cut.x)*.38*(bevel-seam)) + up * timber.slope.x;
    rough = clamp(timber.rough+.17*sun+.19*seam-.17*innWet-.15*soak,.19,.94);
    gloss = (.11+.19*innWet)*(1.-.73*seam)*(1.-.52*sun);
  } else if (id == ${keys.indexOf('tile')} || id == ${keys.indexOf('roof')}) {
    // Curved glazed caps on deep pans. Orient the slope rather than
    // reflecting the highlight painted on the original roof print.
    vec2 pitch = vec2(sizeM.x/max(1.,floor(sizeM.x/.291+.5)),.243);
    vec2 q = pos/pitch;
    vec2 resolved = 1.-smoothstep(.21,.66,fw/pitch);
    float clay = (rcHash(floor(q))-.5)*resolved.x*resolved.y;
    float roll = .5+.5*cos(6.2831853*q.x);
    float nose = rcJoint(pos.y,pitch.y,.027,fw.y);
    float moss = smoothstep(.55,.81,wash+.18*nose-.12*roll*resolved.x);
    float glaze = (1.-.79*moss)*(.49+.21*innWet+.23*clay);
    albedo = mix(vec3(.071,.081,.104),vec3(.034,.046,.021),moss)
      * vColor.r * (1.+.69*clay-.57*nose+.35*resolved.x*(roll-.5));
    bend = along*(.71*roll*sin(6.2831853*q.x)*resolved.x)
      + up*(.072-.68*nose)*resolved.y;
    rough = .63 - .51*glaze;
    gloss = .12+.66*glaze;
  } else if (id == ${keys.indexOf('blind')}) {
    // Suspended split bamboo. Three cords form the warp, separate
    // from the geometry of the two thick external straps.
    float turn = pos.y/.014 + .22*wash;
    float resolved = 1.-smoothstep(.003,.013,fw.y);
    float cord = rcJoint(pos.x,.181,.004,fw.x);
    float groove = rcJoint(turn,1.,.19,fw.y/.014);
    float reed = (rcHash(vec2(floor(turn),3.))-.5)*resolved;
    albedo = mix(vec3(.244,.101,.038),vec3(.43,.255,.118),wash)
      * vColor.r * (1.-.55*groove-.64*cord+.32*reed);
    bend = up * (-.67*sin(turn*6.2831853)*resolved);
    rough = .66+.13*reed-.16*innWet;
    gloss = .081+.057*innWet;
  }
}

// The outer edge of the old painted crest is cropped in the inn tile.
// Recreate the stencil from assets/sora-flag.png in disc radii, with
// the lantern's reversed ink. The printed area spans 120 degrees of
// the belly (.04 to .96 in the cropped UVs) and .57 m vertically.
vec3 innLanternInk(vec2 uv, vec2 pixel, vec3 paint, float stamp) {
  vec2 scale = vec2(4.13, 3.08);
  vec2 p = (uv - .5) * scale;
  p.x = abs(p.x);
  float aa = max(.004, .5 * max(pixel.x * scale.x, pixel.y * scale.y));
  float bars = max(p.x - .61, abs(abs(p.y - .25) - .167) - .083);
  float stem = max(p.x - .083, abs(p.y - .25) - .25);
  float legs = max(p.y, abs(.83205 * p.x + .5547 * p.y) - .083);
  float mark = 1. - smoothstep(-aa, aa, min(min(bars, stem), legs));
  float disc = 1. - smoothstep(1. - aa, 1. + aa, length(p));
  // Keep the dye variation of the photographed paper under the print.
  float density = mix(1., .87 + .19 * paint.r, 1. - smoothstep(.6, 1.65, aa));
  // A fine border and an inked field leave a narrow paper keyline.
  // The shop's seal is upright on both approaches, including asymmetric
  // crests such as a sunrise over the pass.
  float ring = 1. - smoothstep(.029-aa, .029+aa, abs(length(p)-1.092));
  vec3 field = mix(washiRed, vec3(.22, .016, .011), ring);
  vec3 ink = mix(vec3(.35, .009, .008), vec3(1., .69, .31), mix(mark, .32, smoothstep(.11, .55, aa)));
  if (stamp > .5) {
    float seal = shopStamp((uv - .5) * scale, stamp - 1., aa);
    ink = mix(vec3(.97, .46, .16), vec3(.039, .012, .009), seal);
  }
  return density * mix(field, ink, disc);
}

// A padded cell is always sampled inside its border, even at a grazing angle.
vec3 innInterior(vec2 uv, vec3 screen, vec2 dims, vec2 footprint, vec2 slant, float seed) {
  // Residential cells from rooms-v1, counted from the bottom. Bookcases,
  // a scroll, painted doors and a drinks counter sit in different bays.
  vec2 cell = seed < .24 ? vec2(2., 1.) : seed < .47 ? vec2(3., 1.)
    : seed < .67 ? vec2(1., 0.) : seed < .88 ? vec2(2., 0.) : vec2(1., 1.);
  // A continuous room extends a metre beyond the opening. At a shallow
  // angle the ray meets a return wall first. Continue the print around it.
  vec2 pos = uv * dims;
  float extra = .84 + .51 * seed;
  vec2 span = dims + vec2(2. * extra, .88);
  vec2 at = pos + vec2(extra, .58);
  float depth = 1.47 + .52 * seed;
  vec2 limit = mix(at, span - at, step(vec2(0.), slant)) / max(abs(slant), vec2(1e-4));
  float t = min(depth, min(limit.x, limit.y));
  vec2 hit = (at + t * slant) / span;
  float side = 1. - t / depth;
  if (limit.x < limit.y) hit.x -= sign(slant.x) * side * .63;
  else hit.y -= sign(slant.y) * side * .5;
  float lod = clamp(log2(max(footprint.x * 410. / span.x, footprint.y * 270. / span.y)), 0., 5.);
  vec3 furniture = textureLod(innRooms, (cell + .03 + .94 * clamp(hit, 0., 1.)) * .25, lod).rgb;
  // The paper scatters some light from the adjacent room. Keep silhouettes
  // and timber opaque, with fine detail coming through the lit spans only.
  float clarity = smoothstep(.075, .54, screen.r);
  vec3 transmission = mix(vec3(.36), vec3(.16) + 2.65 * sqrt(furniture), .8 - .36 * side);
  return mix(vec3(1.), transmission, clarity * (1. - smoothstep(.09, .33, max(footprint.x, footprint.y))));
}`;

export function realInnShader(shader: RealShader, night: THREE.IUniform<number>,
  rooms: { texture: THREE.Texture; ready: THREE.IUniform<number> }, scenes?: ReturnType<typeof loadInnSheet>): void {
  bindRelief(shader);
  shader.uniforms.innWet = { get value() { return THREE.MathUtils.clamp(realLight.wet,0,1); } };
  shader.uniforms.innScenes = { get value() { return scenes?.loaded.value ? scenes.map : null; } };
  shader.uniforms.innScenesReady = scenes?.loaded ?? { value: 0 };
  shader.uniforms.innNight = night;
  shader.uniforms.innRooms = { value: rooms.texture };
  shader.uniforms.innReady = rooms.ready;
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `uniform float innNight, innReady;
uniform sampler2D innRooms;
${RC_COMMON_GLSL}
${RC_PLATE_GLSL}
${WASHI_GLSL}
${SHOP_STAMP_GLSL}
${RELIEF_GLSL}
${CUT_CEDAR_GLSL}
${INN_ROOM}
${INN_ROOMS_GLSL}
void main() {`)
    .replace('#include <map_fragment>', /* glsl */ `
    vec3 ink = texture2D(map, vMapUv).rgb;
    float nightInk = clamp(innNight, 0., 1.);
    float glazing = vColor.g;
    bool room = abs(glazing - 1.) < .01;
    float innGloss = room ? .47 : vColor.b;
    float innRough = glazing > .5 ? .51 : (innGloss > .2 ? .34 : .78);
    vec3 innLight = ink * mix(.31, 1.31, nightInk) * glazing;
    vec3 bow = vec3(0.);
    diffuseColor.rgb = ink * (glazing > .5 ? .19 : .82) * vColor.r;

    // Derivatives are evaluated before the room, sign, tile and lamp branches.
    vec2 ax = dFdx(vMapUv) * innGrid * innScale, ay = dFdy(vMapUv) * innGrid * innScale;
    vec3 px = -dFdx(vViewPosition), py = -dFdy(vViewPosition);
    vec3 eye = normalize(vViewPosition);
    float facing = abs(dot(normalize(vNormal), eye));
    float det = ax.x * ay.y - ax.y * ay.x;
    vec2 uv = clamp((fract(vMapUv * innGrid) - .5) * innScale + .5, 0., 1.);
    vec2 pixel = abs(ax) + abs(ay);
    vec2 cell = floor(vMapUv * innGrid);
    int id = int(cell.x + (innGrid.y - 1. - cell.y) * innGrid.x);
    if (room && abs(det) > 1e-13) {
      vec3 along = (px * ay.y - py * ax.y) / det, up = (py * ax.x - px * ay.x) / det;
      vec2 dims = max(vec2(length(along), length(up)), vec2(.025));
      along /= dims.x; up /= dims.y;
      vec2 fw = max(pixel * dims, vec2(.001));
      vec2 edge = min(uv, 1. - uv) * dims;
      float seed = vColor.b;
      vec2 slant = -vec2(dot(eye, along), dot(eye, up)) / max(facing, .04);
      // A 55 mm timber reveal in front of a sliding glass leaf, with a
      // dark felt seal. Its side takes up more of the pane as the car passes.
      vec2 rear = uv * dims + slant * .055;
      vec2 gap = min(rear, dims - rear) - vec2(.021, .032);
      vec2 openArea = smoothstep(-.5 * fw, .5 * fw, gap);
      float glass = mix(1., openArea.x * openArea.y, 1. - smoothstep(.08, .26, max(fw.x, fw.y)));
      float fres = rcFresnel(.041, facing);
      RcPlate plate = rcPlate(uv * dims, dims, fw, edge, seed, fres);
      // Incandescent light through amber paper. A few bays have a
      // cooler fluorescent fitting. The same seed follows each sash
      // through the mirror pass and a change of viewing distance.
      float tube = smoothstep(.81,.97,fract(seed * 13.8));
      vec3 bulb = mix(vec3(1.49,.65,.195), vec3(.94,1.09,1.21), tube);
      float level = .16 + 1.46 * smoothstep(.06, .69, fract(seed * 7.39));
      vec2 penumbra = smoothstep(vec2(0.), vec2(.19, .13) + fw, edge);
      float frameShadow = mix(.32, 1., penumbra.x * penumbra.y);
      // The upper reveal catches very little of the light below it.
      // Average over the pixel as the rail becomes unresolved.
      float lintel = smoothstep(-.5 * fw.y, .18 + .5 * fw.y, dims.y * (1. - uv.y));
      frameShadow *= .53 + .47 * lintel;
      vec4 variants = innVariants(id);
      if (innScenesReady > .5 && variants.x >= 0.) {
        float openSash = glass * innSash(uv * dims, dims, fw, slant, seed);
        vec2 pass = uv + rcPlateOffset(slant * max(facing,.04),facing,.004)
          * (1. - smoothstep(.012,.045,max(fw.x,fw.y))) / dims;
        vec3 view = innView(variants, pass, dims, fw, slant, seed);
        vec3 light = mix(vec3(1.21, .86, .53), bulb, .63) * mix(.83, 3.78, nightInk);
        // A row of incandescent rooms has a mix of ceiling fittings
        // and lower table lamps. Project the light onto the back wall,
        // behind the sliding sash. The frame stays in its own plane.
        vec2 wall = pass + clamp(slant * .29 / dims, vec2(-.34), vec2(.34));
        vec2 centre = vec2(.16 + .68 * fract(seed * 19.17),
          mix(.34,.79,smoothstep(.33,.74,fract(seed * 41.3))));
        vec2 delta = (wall - centre) * min(dims, vec2(3.8,2.4));
        float lamp = 1. / (1. + 2.7*dot(delta,delta) + dot(fw,fw)*.23);
        vec3 paper = mix(vec3(.58,.492,.443),vec3(1.89,1.739,1.435),lamp);
        // A shallow band of bounced light follows the low tables and
        // rear wall. The source stays fixed behind the sliding leaf.
        // Retain the dark timber across it as the viewer moves past.
        float belt = (wall.y-.31) * 4.3;
        float bounced = (1. - .74*lamp) / (1. + belt*belt + fw.y*fw.y);
        paper += vec3(.41,.245,.096)*bounced*nightInk;
        view *= mix(paper, vec3(1.), .58 * tube);
        float lit = smoothstep(.1,.73,level);
        innLight = view * light * (.16 + .34 * lit + .68 * level) * frameShadow * openSash * (1. - fres) * plate.through;
        diffuseColor.rgb = mix(vec3(.098, .043, .022), view * (.054 + .081 * lit), openSash) * vColor.r;
        // The dark pane still reflects the street. The ray travels
        // out through both sides of the plate, past the front sash.
        vec3 paneNormal = normalize(vNormal + along * plate.slope.x + up * plate.slope.y);
        vec3 ray = reflect(-eye, paneNormal);
        vec2 reflectedSlope = vec2(dot(ray,along),dot(ray,up)) / max(.08,abs(dot(ray,paneNormal)));
        vec3 worldAlong = (vec4(along,0.) * viewMatrix).xyz;
        vec2 origin = vec2(dot(cameraPosition,worldAlong)-dot(vViewPosition,along), (uv.y-.5)*dims.y);
        vec3 reflected = innOpposite(origin,reflectedSlope,fw,length(vViewPosition)*facing,nightInk);
        innLight += reflected * (openSash * fres * (1. - plate.rough)) * (1. + plate.through);
        glass = openSash;
      } else {
        if (id == ${keys.indexOf('shoji')} || id == ${keys.indexOf('slats')}) {
          // Keep the room's shadow and the paper on separate planes.
          // In particular, a dark slat must not emit the paper's light.
          glass *= innScreen(uv*dims,dims,fw,slant,id == ${keys.indexOf('slats')});
          float pulp = rcNoise(uv*dims*vec2(7.,14.) + seed*4.);
          ink = mix(vec3(.34,.253,.169),vec3(.54,.412,.278),pulp);
          innLight = ink * mix(.31,1.31,nightInk);
        }
        // Seen through the paper, light from a low table lamp falls off
        // faster than a pendant hung high in the middle of a dining room.
        // Some rooms have only the dim light from the corridor.
        float table = step(.68, fract(seed * 41.3));
        vec2 bulbAt = vec2(.21 + .58 * seed, mix(.77, .39, table));
        vec2 delta = (uv - bulbAt) * dims;
        delta.x *= 1. - .57 * tube;
        // Irradiance on the paper from a shade set back inside the
        // room. Include incidence and integrate the footprint's variance
        // so distant lamps don't pop on and off under the eaves.
        float setback2 = mix(.58, .245, table);
        float radius2 = dot(delta, delta) + dot(fw, fw) / 12.;
        float pool = sqrt(setback2 / (setback2 + radius2));
        pool *= pool * pool;
        float shoulder = smoothstep(.24, .91, pool);
        vec3 layer = vec3(1.);
        if (innReady > .5 && max(fw.x, fw.y) < .33)
          layer = innInterior(uv, ink, dims, fw, slant, seed);
        // The last few centimetres of the screen are shaded by the
        // lintel and posts. The paper stays dark behind opaque silhouettes.
        float filament = smoothstep(.03, .27, ink.r);
        vec3 light = (.39 + 3.21 * pool) * bulb + vec3(.54,.49,.23) * shoulder;
        innLight *= layer * light * level * frameShadow * glass * (1. - fres) * plate.through;
        innLight *= mix(.48, 1., filament);
        diffuseColor.rgb = mix(vec3(.108,.044,.026), ink * layer * .095, glass) * vColor.r;
      }
      bow = glass * (along * plate.slope.x + up * plate.slope.y);
      innRough = mix(.68, plate.rough, glass);
      innGloss = mix(.045, .56, glass);
    } else if (glazing > 1.25) {
      // The crest takes only the centre 570 mm of the shade. Continue
      // the ribs across both joins and use the actual curved normals.
      vec2 scale = vec2(1., .57 / .79);
      vec2 sheet = (uv - .5) * scale + .5;
      float shade = washiSheet(sheet, pixel * scale);
      vec3 paper = innLanternInk(uv, pixel, ink, floor(vColor.b + .5));
      innLight = paper * washiBulb(sheet.y, facing, nightInk) * shade;
      diffuseColor.rgb = paper * .19 * shade * vColor.r;
      innRough = .82;
      innGloss = .065;
    } else if (glazing == 0. && id != ${keys.indexOf('noren')} && abs(det) > 1e-13) {
      vec3 where = cameraPosition - (vec4(vViewPosition,0.)*viewMatrix).xyz;
      innSolid(id,uv,ax,ay,(px*ay.y-py*ax.y)/det,(py*ax.x-px*ay.x)/det,
        where,diffuseColor.rgb,bow,innRough,innGloss);
    } else if (all(equal(floor(vMapUv * innGrid), vec2(${keys.indexOf('noren') % columns}., ${rows - 1 - Math.floor(keys.indexOf('noren') / columns)}.)))) {
      // A little warm light from the paper lamps either side of the door
      // passes through the cotton. The double hem below the rail stays dark.
      float hem = smoothstep(.015, .14, 1. - uv.y);
      float side = abs(uv.x - .5) * 2.;
      float lamp = (.13 + .30 * side * side) * (.55 + .45 * facing);
      // Indigo noren sag between loops. The lower edge is twice as
      // thick as the body. Resolve the two rows of hem stitching only
      // close to the doorway, before they become subpixel.
      vec2 cloth = vec2(uv.x + .007 * sin(14. * uv.y + 8. * uv.x),uv.y);
      float flute = 40. * cloth.x + 1.3 * sin(12. * cloth.x) + 1.1 * cloth.y;
      float folded = sin(flute) + .33 * sin(2. * flute + 1.5);
      float resolve = 1. - smoothstep(.012,.085,pixel.x);
      float contact = .5 + .5 * cos(flute);
      float line = min(abs(uv.y - .948),abs(uv.y - .972));
      float stitches = (1. - smoothstep(.001,.002 + pixel.y,line))
        * (1. - smoothstep(.002,.012,max(pixel.x,pixel.y))) * (.58 + .42*cos(414.*uv.x));
      if (abs(det) > 1e-13) {
        vec3 weave = (px * ay.y - py * ax.y) / det;
        bow = weave * inversesqrt(max(.001,dot(weave,weave))) * (.225 * folded * resolve);
      }
      diffuseColor.rgb *= 1. - .39 * contact * resolve;
      diffuseColor.rgb += vec3(.048,.049,.082) * stitches;
      innLight = ink * vec3(1.24, .90, .71) * nightInk * lamp * (.38 + .62 * hem)
        * (1. - .38 * resolve * contact);
      innRough = .93;
    }
    `)
    .replace('#include <color_fragment>', '')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = innRough;')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + bow);')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = innLight * vColor.r;');
}

export function realInnMaterial(night: THREE.IUniform<number>, rooms: { texture: THREE.Texture; ready: THREE.IUniform<number> }, root: string): THREE.MeshStandardMaterial {
  const loader = new ManagedTextureLoader();
  const { map, ready } = loader.loadOptional(root + INN_ART.path, () => {});
  const scenes = loadInnSheet(root, INN_ROOMS, loader);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .73 });
  material.name = 'period-city-painted-inns';
  material.userData.ready = Promise.all([ready, scenes.ready]).then(() => undefined);
  material.userData.warmTextures = [scenes.map];
  material.addEventListener('dispose', () => scenes.map.dispose());
  material.onBeforeCompile = shader => realInnShader(shader, night, rooms, scenes);
  material.customProgramCacheKey = () => 'period-city-inn-paint-v11';
  decorateRealGloss(material, 'innGloss');
  return material;
}
