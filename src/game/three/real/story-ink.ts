import * as THREE from 'three';
import colours from './story-colours.json';
import type { RealFrame } from './frame';

const layers = Object.values(colours.cubes);
const index = Object.fromEntries(Object.keys(colours.cubes).map((name, i) => [name, i])) as Record<keyof typeof colours.cubes, number>;

/** Follow the shop lighting when a mountain road enters town again.
 * The fixture list already covers the nearest 12 openings within 70 m.
 * Fade well inside that distance. A lone roadside lamp is not a town. */
export function streetExposure(openRoad: number, position: THREE.Vector3, fixtures: readonly {position: THREE.Vector3}[]): number {
  if (openRoad <= 0 || fixtures.length < 2) return openRoad;
  let frontage = 0;
  for (const fixture of fixtures) {
    frontage += 1 - THREE.MathUtils.smoothstep(fixture.position.distanceToSquared(position), 14 ** 2, 46 ** 2);
  }
  return openRoad * (1 - THREE.MathUtils.smoothstep(frontage, 1, 6));
}

/** Two volume indices and the weight of the second. Use the actual light
 * driving the street sky, so holds, replay seeks and chapter fades all agree. */
export function selectPaintings(out: THREE.Vector3, frame: Pick<RealFrame, 'route' | 'courseStyle' | 'daylight' | 'openRoad'>) {
  const road = frame.openRoad ?? 0;
  switch (frame.courseStyle) {
    case 0: return out.set(index.hakone, index.forest, road);
    case 1: return out.set(index.yokohama, index.cranes, road);
    case 2: return out.set(index.nikko, index.cherry, road);
  }
  switch (frame.route) {
    case 'tokyo-1986': {
      const d = frame.daylight ?? 0;
      return d < .45 ? out.set(index.kanda, index.dusk, THREE.MathUtils.smoothstep(d, .07, .45))
        : out.set(index.dusk, index.dawn, THREE.MathUtils.smoothstep(d, .45, .94));
    }
    case 'kyoto-1986': return out.set(index.kyoto, index.kyoto, 0);
    case 'aizu-wakamatsu-1986': return out.set(index.aizu, index.aizu, 0);
    case 'nara-1986': return out.set(index.nara, index.nara, 0);
    case 'irohazaka-1986': return out.set(index.iroha, index.iroha, 0);
    default: return out.set(-1, -1, 0);
  }
}

/** Stack the colour volumes along blue. Sample the texel centres at
 * both ends of each cube so trilinear filtering never crosses into the next
 * course. Generated offline by scripts/build-story-colours.mjs. */
export function storyPalette() {
  const { size } = colours;
  const data = new Uint8Array(size ** 3 * layers.length * 4);
  let cursor = 0;
  for (const cube of layers) {
    const rgb = atob(cube);
    for (let i = 0; i < rgb.length; i += 3) {
      data[cursor++] = rgb.charCodeAt(i);
      data[cursor++] = rgb.charCodeAt(i + 1);
      data[cursor++] = rgb.charCodeAt(i + 2);
      data[cursor++] = 255;
    }
  }
  const texture = new THREE.Data3DTexture(data, size, size, size * layers.length);
  texture.name = 'Course painting colours';
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Course colour and aerial perspective. All texture, contours and clouds
 * come from the scene, including in the mirrors and reflection pass. */
export const COURSE_GRADE_GLSL = /* glsl */ `
uniform highp sampler3D storyColours;
uniform vec3 paintings;
uniform vec4 morningSun;
uniform float storyNight;

// The inns light the nearby air from below. In the gaps the sky is
// the dominant source. Keep this separation out of the forest, in
// daylight, and during the blend to the mountain grade.
float innStreet() {
  return paintings.x == ${index.hakone}. ? storyNight * (1. - paintings.z) : 0.;
}

float stationStreet() {
  return paintings.x == ${index.nikko}. ? (1. - storyNight) * (1. - paintings.z) : 0.;
}

// Estimate the compact part of a warm source already resolved by the
// glow pyramid. Subtracting the broad footprint prevents a bank of
// amber windows from fogging the whole frame. Keep the colours in
// linear scene units until the film curve, including on HDR displays.
vec3 lanternScatter(vec3 localGlow, vec3 wideGlow, float z, float exposureScale) {
  float night = innStreet();
  float morning = stationStreet();
  float power = night + .59 * morning;
  if (power <= .0 || z > 375.) return vec3(0.);
  vec3 source = max(vec3(0.),localGlow - .53 * wideGlow);
  float warmth = smoothstep(.025,.27,exposureScale * (source.r - source.b));
  // A brake light lacks the broad green component of an incandescent
  // bulb. Filter by its spectrum so tail lamps retain their red core.
  float green = smoothstep(.08,.34,source.g / max(.0001,source.r));
  float flux = power * warmth * green;
  float level = realGradeLuma(source);
  float air = (.25 + .75 * smoothstep(1.4,19.,z)) * (1.-smoothstep(175.,375.,z));
  vec3 colour = mix(vec3(1.,.55,.205),vec3(1.,.412,.093),night);
  return colour * (flux * air * level / (1. + .74 * exposureScale * level));
}

// Under the eaves most light comes from the blue sky and the nearby
// rooms. Weight these by the resolved local light before tone mapping.
// Broad light preserves the depth of the street. Small amber pools
// return to the surrounding wood. Never recolour a light source.
vec3 valleyBounce(vec3 c, vec3 glow, float z) {
  float dawn = stationStreet(), dusk = innStreet();
  if (dawn + dusk <= .0 || z > 280.) return c;
  float grey = realGradeLuma(c);
  float peak = max(c.r,max(c.g,c.b));
  float shadow = (1. - smoothstep(.024,.38,grey)) * (1. - smoothstep(.22,.71,peak));
  float fade = (1. - smoothstep(95.,280.,z)) * smoothstep(.35,3.,z);
  float warm = smoothstep(.0001,.026,glow.r - glow.b)
    * smoothstep(.12,.42,glow.g/max(.0001,glow.r));
  float cool = shadow * (1. - .76 * warm);
  vec3 reflected = dawn * vec3(.958,.977,1.122) + dusk * vec3(.72,.878,1.23);
  vec3 chroma = c * (reflected - vec3(dawn+dusk)) * cool;
  vec3 light = glow / (1. + 4. * glow);
  // The apron of light below a glazed shopfront spreads onto the
  // brackets and jambs before it reaches the pavement. Give textured
  // midtones more return than deep doorways and unlit slats.
  float reveal = smoothstep(.006,.056,grey) * (1. - smoothstep(.085,.29,grey));
  vec3 bounce = dawn * vec3(.69,.425,.149) + dusk * vec3(1.04,.69,.194);
  vec3 pool = warm * shadow * light * bounce * (.8 + .83*reveal);
  // Warm sun across the ridge leaves the recessed timber in cool
  // shade. Keep separation between rails and the illuminated room
  // behind them. At dusk a little more of the window light reaches
  // the edges of the wood and the blue shadows between floors.
  float canopy = smoothstep(3.,11.,z) * (1. - smoothstep(48.,110.,z));
  float wood = canopy * reveal * (1. - smoothstep(.14,.42,peak));
  pool *= 1. + wood * (.62*dusk - .48*dawn);
  chroma += wood * (vec3(.009,.009,.026)*dusk - c*vec3(.28,.235,.106)*dawn);
  // Behind the first bank of windows the rails see a large part of
  // the illuminated street. Keep the contact gaps black and the unlit
  // side of the next building cool. Leave nearby faces out of the pool.
  float shield = canopy * smoothstep(.001,.018,grey) * (1. - smoothstep(.031,.087,grey));
  vec3 opposite = mix(vec3(.010,.014,.035),vec3(.029,.016,.009),warm);
  chroma += shield * dusk * opposite;
  // A small change in key-to-fill ratio, restricted to the low middle
  // of the scene. Retain the colour of the deepest contact shadows.
  float toe = smoothstep(.001,.027,grey) * (1. - smoothstep(.06,.44,grey));
  vec3 lift = vec3(.0016,.0022,.0055) * dawn * cool;
  return max(vec3(0.), c + .18 * fade * (chroma + pool + toe * (lift - c * (.142*dawn + .073*dusk))));
}

// Recover colour lost in the film shoulder. Bright incandescent paper
// and the sunlit faces of the clouds move toward gold, but a white sign,
// brake lamp or violet reflection has no warm green-to-blue separation.
// Work in the display range, leaving extended highlights intact.
vec3 valleyPrint(vec3 c, float z) {
  float night = innStreet(), dawn = stationStreet();
  float street = night + dawn;
  if (street <= 0.) return c;
  float warm = smoothstep(.032,.25,c.r-c.b) * smoothstep(.0,.082,c.g-c.b);
  float shoulder = smoothstep(.49,.89,c.r) * (1. - smoothstep(.89,1.,c.b))
    * (1. - smoothstep(1.,1.15,c.r));
  float distanceFade = smoothstep(170.,450.,z);
  vec3 amber = mix(vec3(1.,.989,.81),vec3(1.,.92,.63),night);
  vec3 filtered = c * mix(vec3(1.), amber, warm * shoulder);
  filtered.r += max(0., 1. - c.r) * (.14 + .046 * night) * warm * shoulder;
  // The cool, shaded side of timber keeps detail between the laths.
  // Hold the black point at zero, taper back out before open sky.
  float shade = (1. - smoothstep(.14,.71,max(c.r,max(c.g,c.b)))) * (1. - distanceFade);
  vec3 shadow = mix(vec3(.956,.982,1.012),vec3(.87,.935,1.12),night);
  filtered *= mix(vec3(1.), shadow, shade);
  // The low sun leaves a little skylight on the shaded asphalt.
  // Fade the toe back to black in the deepest occlusion.
  float toe = smoothstep(.0,.105,c.b) * (1. - smoothstep(.105,.32,c.b));
  filtered += vec3(.037,.037,.047) * toe * shade * dawn;
  // A warm filament fades to ivory at its centre. Preserve the colour
  // of the paper around it and keep the deep red lettering separate.
  float filament = warm * smoothstep(.825,1.,c.r) * smoothstep(.42,.79,c.g)
    * (1. - smoothstep(.62,.92,c.b)) * (1. - smoothstep(1.,1.08,c.r));
  filtered.gb += vec2(.12,.26) * filament * night * (1. - filtered.gb);
  return mix(c, filtered, street * .23);
}

// Forward scatter from lighted windows between successive rows of inns.
// The two broader levels of the light pyramid average across neighbouring
// panes. The optical path ends at the visible surface, so a close silhouette
// stays dark. Use only light with an incandescent spectrum, avoiding neon,
// the sky, brake lamps and the short reflections under the player.
vec3 innMist(vec3 field, float z) {
  float night = innStreet(), dawn = stationStreet();
  float density = night + .42 * dawn;
  if (density <= 0. || z <= 8. || z >= 245.) return vec3(0.);
  float path = 1. - exp2(-.032 * (z-8.));
  float yellow = max(0., min(.63*field.r,field.g)-field.b);
  float source = yellow / (.045 + yellow) * smoothstep(.11,.45,field.g/max(.0001,field.r));
  vec3 light = mix(vec3(.033,.015,.008),vec3(.047,.021,.007),night);
  return light * density * source * path * (1.-smoothstep(120.,245.,z));
}

// Atmospheric extinction between the camera and the first rows of buildings.
// Hand off to the world fog before the far skyline. Work before the curve so
// a lamp is attenuated by the same path as the wall that carries it.
vec3 streetAir(vec3 radiance, float z) {
  float metres = max(z - 5., 0.);
  float depth = 1. - exp2(-.011 * metres);
  float amount = depth * (1. - smoothstep(180., 460., z));
  vec3 scatter = mix(vec3(.242,.224,.212), vec3(.024,.030,.037), storyNight);
  // The near air gets the same colour separation as the distant banks.
  // Avoid dragging the rose horizon and the moonlit street towards grey.
  if (paintings.x == ${index.nikko}.) {
    float distance = smoothstep(18.,155.,z);
    scatter = mix(vec3(.145,.075,.109),vec3(.307,.164,.207),distance);
  }
  if (paintings.x == ${index.hakone}.) {
    scatter = mix(vec3(.018,.015,.055), vec3(.013,.015,.053), innStreet());
  }
  return mix(radiance, scatter, amount * mix(.28,.39,storyNight));
}

// Warm haze in the line of sight to the sun. Integrate light already visible
// between the boughs at 1/8 resolution. A building hiding the sun extinguishes
// the shafts, and the nearby road stays clear. Never sample stale bloom.
vec3 sunriseAir(vec3 colour, float z) {
  vec2 ray = morningSun.xy - vUv;
  float r = length(ray * vec2(resolution.x / resolution.y, 1.));
  // Integrate only up to the visible surface. At street level the air
  // accumulates through several blocks before reaching optical depth.
  float path = 1. - exp2(-.033 * max(0.,z - 6.));
  float air = morningSun.z * path * (1. - smoothstep(.18, .56, r));
  if (air < .005) return colour;
  float disc = textureLod(bloom2, morningSun.xy, 0.).r * exposure.r;
  float light = 0.;
  for (int i = 0; i < 7; i++) {
    vec2 uv = vUv + ray * (.19 + float(i) * .116);
    float red = textureLod(bloom2, uv, 0.).r * exposure.r;
    light += red / (.24 + red);
  }
  // Forward scatter in the low valley. Sunlit gaps have a golden core
  // and a broader rose fringe. Use the integrated gaps as transmittance
  // so the shadow of an intervening tree extends into the air beyond it.
  float clear = smoothstep(.13, .82, light / 7.);
  float glow = air * smoothstep(.14,1.42,disc) * (.08 + .92 * clear);
  // The densest scattering stays in the valley below the disc.
  float layer = smoothstep(-.18, .035, ray.y);
  vec3 lightCone = vec3(.69,.39,.037) * exp(-7.6 * r)
                 + vec3(.15,.034,.018) * exp(-3.9 * r);
  // Restrict the pale centre to the line of sight to the sun. Leave
  // cooler gaps between the trees when the street crosses the light.
  float pass = stationStreet();
  lightCone *= mix(vec3(1.), vec3(.76,.635,.53), pass);
  lightCone += vec3(.31,.171,.047) * pass * exp(-26. * r) * clear;
  // Narrow rays from openings in the tree line. Use the same
  // visibility integral rather than a fixed radial mask on the lens.
  float shaft = 4. * clear * (1. - clear);
  // The warm rim is confined to partially occluded rays, away from
  // the solar disc. Retain the clear, cooler strip behind a roof.
  lightCone += pass * vec3(.43,.199,.043) * shaft * exp(-5.9*r);
  glow *= 1. - pass * (.31 - .24*clear) * smoothstep(.05,.29,r);
  glow *= .24 + .76 * layer;
  return colour + max(1. - colour, 0.) * lightCone * glow;
}

// Preserve the course-specific colour relationships of the concept art
// without replacing luminance detail in the lit materials. Reduce the tint
// near both ends of the display range, especially on emissive surfaces.
vec3 courseColour(vec3 c) {
  if (paintings.x < 0.) return c;
  vec3 uvw = (clamp(c, 0., 1.) * ${colours.size - 1}. + .5) / ${colours.size}.;
  vec2 z = (uvw.z + paintings.xy) / ${layers.length}.;
  if (paintings.z >= 1.) return textureLod(storyColours, vec3(uvw.xy,z.y), 0.).rgb;
  vec3 start = textureLod(storyColours, vec3(uvw.xy,z.x), 0.).rgb;
  if (paintings.z <= 0.) return start;
  return mix(start, textureLod(storyColours, vec3(uvw.xy,z.y), 0.).rgb, paintings.z);
}

// Retain some course colour in the midtones. Do not add a colour cast
// to neutral stone, paper or asphalt when the light itself is neutral.
vec3 filmColour(vec3 colour) {
  float y = realGradeLuma(colour);
  // White-balanced negative for the two fixed-light courses. The other
  // chapters still interpolate their colour volumes as the clock changes.
  if (paintings.x == ${index.hakone}. || paintings.x == ${index.nikko}.) {
    float density = smoothstep(.03,.52,y);
    vec3 balanced = colour * mix(vec3(1.013,1.039,1.002),vec3(.996,1.016,.986),density);
    float saturation = mix(.77,.95,density) - .14 * smoothstep(.68,1.,y);
    return max(vec3(0.),mix(vec3(realGradeLuma(balanced)),balanced,saturation));
  }
  vec3 delta = courseColour(colour) - colour;
  float dusk = smoothstep(.32, .94, storyNight);
  float range = max(max(colour.r,colour.g),colour.b) - min(min(colour.r,colour.g),colour.b);
  float chroma = mix(.15,.18,dusk) * smoothstep(.03,.19,y) * (1. - smoothstep(.55,.93,y));
  vec3 print = colour + chroma * smoothstep(.015,.15,range) * (delta - realGradeLuma(delta));
  // In very low light, hold the brightness of the fine detail while the
  // colour separation drops. Protect emitters and their reflections by
  // peak channel, so a bright brake light is not treated as a dark patch.
  float peak = max(max(colour.r,colour.g),colour.b);
  float shade = 1. - smoothstep(.085,.46,peak);
  float loss = mix(.17,.42,dusk) * shade;
  return max(vec3(0.), mix(print, vec3(y), loss));
}
`;
