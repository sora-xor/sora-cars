import * as THREE from 'three';
import { AJIRO_DIFFUSER, AJIRO_GLAZE, INN_DOOR, landingCentre, opalCentre, panelCentre, passageCentre, ROUND_WINDOW, signCentre } from './ajiro-light';
import { HEX_LAMP, REEDS, COPPER_EAVE, HOPPER, EAVE_LIGHT, EAVE_SURFACE } from './amadare-light';
import { bakedEnamel } from './baked-model';
import { fitJoineryWeather } from './joinery-weather';
import { bindRelief, CUT_CEDAR_GLSL, RELIEF_GLSL } from '../real/keshou';
import { CASK, CLOTH, PARASOLS, SUZUKAZE_SURFACE } from './suzukaze-light';
import { CASES, COFFEE, COOLER, COUNTER_LIGHT, COUNTER_SURFACE } from './koharu-light';
import { frontageCut, FRONTAGE_LIGHT, FRONTAGE_SURFACE, LIGHTBOX, TRANSOM, WAVE } from './yoimachi-light';

const CLERESTORY = 44, SHUTTER = 60, BRACKET = 82;
const BAY = 76, LANTERN_ROW = 88, STANDARD = 92;

// The fittings use +Y up, -Z towards the street. Pack the direction to
// the local emitter and the direction of the cut in four signed bytes.
// The magnitude of the cut distinguishes screens, textiles and pottery.
// This data stays on the shared GLB, independent of the number of lots.
export function fitJoineryLight(shape: THREE.BufferGeometry, name: string) {
  const p = shape.getAttribute('position');
  if (!p?.count) return;
  const index = shape.index;
  const packed = new Int8Array(p.count * 4);
  const longest = new Float32Array(p.count);
  // The span of a long triangle follows the timber. Take the strongest
  // edge at a corner, so a chamfer doesn't turn the grain across the beam.
  for (let t = 0, n = index?.count ?? p.count; t < n; t += 3) {
    const a = index ? index.getX(t) : t, b = index ? index.getX(t+1) : t+1, c = index ? index.getX(t+2) : t+2;
    const x = Math.max(p.getX(a),p.getX(b),p.getX(c)) - Math.min(p.getX(a),p.getX(b),p.getX(c));
    const y = Math.max(p.getY(a),p.getY(b),p.getY(c)) - Math.min(p.getY(a),p.getY(b),p.getY(c));
    const size = Math.max(x,y);
    for (const i of [a,b,c]) if (size > longest[i]) {
      longest[i] = size;
      packed[4*i+3] = x > y ? 127 : -127;
    }
  }
  const cabinet = name === 'chatansu' || name === 'marumado';
  const paper = name === 'yukimi', pendant = name === 'tsuridoro';
  const bay = name === 'demado', row = name === 'tsuribi';
  const screens = bay || paper || cabinet || name === 'shoin' || name === 'hikido' || name === 'sudare';
  const gate = name === 'yakuimon', foyer = name === 'genkan';
  const cafe = name === 'kissamado', cooler = name === 'ramunebako';
  const lantern = name === 'hanaakari', blind = name === 'misu';
  const clerestory = name === 'mukuriyane', shutter = name === 'tatekoshi', bracket = name === 'udegi';
  const standard = name === 'bonbori', maple = name === 'momijibachi';
  const roundWindow = name === 'marumado', innDoor = name === 'hikido';
  const cut = roundWindow ? ROUND_WINDOW : innDoor ? INN_DOOR : standard ? STANDARD : clerestory ? CLERESTORY : shutter ? SHUTTER : bracket ? BRACKET : frontageCut(name) || (lantern ? HEX_LAMP : blind ? REEDS : name === 'amadoi' ? COPPER_EAVE : name === 'shusui' ? HOPPER
    : cafe ? COFFEE : cooler ? COOLER : name === 'sakabako' ? CASES
    : bay ? BAY : row ? LANTERN_ROW : screens ? 64 : name === 'komodaru' ? CASK : name === 'umemaku' ? CLOTH : name === 'wagasa' ? PARASOLS : 127);
  const transom = cut === TRANSOM, lightbox = cut === LIGHTBOX, wave = cut === WAVE;
  for (let i=0; i<p.count; ++i) {
    packed[4*i+3] = packed[4*i+3] < 0 ? -cut : cut;
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    // Gate lamps sit on the two front posts. The display cabinet has a
    // high, recessed pendant. A broad source behind the lattice follows
    // the extent of the window, lighting the inside of each reveal.
    // The sliding screens sit in front of a low lamp, just behind the
    // open leaf. The hanging lamp is centred 52 cm below the hook.
    // The floor lamp stands on the shoe chest facing the arrangement.
    // A projecting window has a small desk lamp on the left. In the
    // lantern row each cylinder and its fittings see the nearest bulb.
    // Each shelf of the cooler faces a fluorescent tube. Its nearest
    // point moves along the tube until it reaches one of the end caps.
    // The hexagonal lantern encloses a single filament. The warm sash
    // behind a reed shade extends 80 cm to either side of its centre.
    // The transom bulbs sit 79 cm apart. A projecting sign has
    // two vertical tubes and sends light to both sides of the case.
    // A lamp behind the small vent sits much lower than a full-height
    // sash. Along a projecting eave use the nearest stretch of window.
    // The gallery standard stands on the floor. Leaves are backlit
    // by the nearest pane even where the standard is absent.
    // The projecting lamp is on the outside of the left doorpost. On
    // either leaf use the paper behind that leaf, including the right
    // stile. Never flip the lamp with the grain of a horizontal rail.
    const sign = innDoor && x < -1.19 && z < -.082;
    const source = roundWindow ? opalCentre : sign ? signCentre : !innDoor ? null
      : z > 1.503 ? landingCentre : z > .45 ? passageCentre : panelCentre;
    const dx = source ? (innDoor && !sign && x < 0 ? -source[0] : source[0]) - x
      : standard || maple ? -x : clerestory ? Math.max(-.44,Math.min(.44,x))-x : shutter ? -.078-x
      : bracket ? Math.max(-1.73,Math.min(1.73,x))-x : transom ? (x < -.395 ? -.79 : x > .395 ? .79 : 0)-x
      : lightbox ? (x < 0 ? -.136 : .136)-x : wave ? Math.max(-1,Math.min(1,x))-x
      : lantern ? -x : blind ? Math.max(-.8, Math.min(.8,x)) - x : cafe ? .42-x : cooler ? Math.max(-.301,Math.min(.301,x))-x
      : bay ? -.40-x : row ? (x < -.30 ? -.60 : x > .30 ? .60 : 0)-x
      : foyer ? -.418 - x : pendant ? -x : paper ? .124 - x : gate ? (x < 0 ? -.944 : .944) - x
      : screens ? Math.max(-.49, Math.min(.49,x)) - x : -.21;
    const dy = source ? source[1] - y : standard || maple ? 1.381-y : clerestory ? .402-y : shutter ? 1.374-y : bracket ? -.677-y
      : transom ? -.449-y : lightbox ? Math.max(.116,Math.min(1.052,y))-y : wave ? -.31-y
      : lantern ? -.505-y : blind ? -.45-y : cafe ? 1.43-y : cooler ? (y > 1.122 ? 1.434 : y > .791 ? 1.103 : .772)-y
      : bay ? .49-y : row ? -.39-y : foyer ? 1.006-y : pendant ? -.52-y : paper ? 1.197-y : gate ? 1.635-y : screens ? (cabinet ? 1.41 : 1.24)-y : -.57;
    const dz = source ? source[2] - z : standard ? -z : maple ? .48-z : clerestory ? .459-z : shutter ? .41-z : bracket ? .97-z
      : transom ? -.072-z : lightbox ? -z : wave ? .38-z
      : lantern ? -z : blind ? .31-z : cafe ? -.365-z : cooler ? -.148-z : bay ? -.16-z : row ? -.36-z : foyer ? .313-z : pendant ? -z : paper ? .56-z : gate ? -.243-z : screens ? .35-z : .53;
    const dist2 = dx*dx + dy*dy + dz*dz;
    const area = roundWindow ? .285 : sign ? .097 : source === passageCentre ? .67 : source === landingCentre ? .26 : innDoor ? .37
      : standard ? .175 : maple ? .54 : clerestory ? .429 : shutter ? .372 : bracket ? .92 : transom ? .034 : lightbox ? .068 : wave ? .52
      : lantern ? .047 : blind ? .64 : cafe ? .2 : cooler ? .081 : bay ? .21 : row ? .074 : foyer ? .125 : pendant ? .052 : paper ? .92 : gate ? .24 : screens ? .88 : .46;
    const weight = 127 * Math.sqrt(area / ((area+dist2) * Math.max(.0001,dist2)));
    packed[i*4] = Math.round(weight*dx);
    packed[i*4+1] = Math.round(weight*dy);
    packed[i*4+2] = Math.round(weight*dz);
  }
  shape.setAttribute('joineryLight',new THREE.BufferAttribute(packed,4,true));
  fitJoineryWeather(shape);
}

const surface = /* glsl */ `
  vec2 section = vec2(vHull.x+.71*vHull.z, vHull.y+.67*vHull.z);
  vec2 across = vHouse.w > .0 ? section.yx : section;
  // Cut each board from a different part of the scan. A second fitting
  // from the same template has a different stain, even on a shared draw.
  float stock = fract(floor(abs(vHouse.w)) * (1./256.) + vHouse.x + .419*vHouse.y);
  float chamfer = 2. * fract(abs(vHouse.w));
  float rainReach = vOpening.w;
  vec3 coverage = fwidth(vHull);
  float span = max(coverage.x,max(coverage.y,coverage.z));
  float distanceMask = 1. - smoothstep(.005,.052,span);
  float rings = 1. - smoothstep(.004,.017,span);
  float wood = float(vFinish.x < .103 && vFinish.y > .41 && vFinish.y < .65 && vFinish.z < .12);
  // The clay pan takes the stippled mineral relief, independent of
  // its orientation. Keep the bottles in the cooler on their own glass.
  bool displayCase = vHouse.z == ${COOLER}. || vHouse.z == ${CASES}.;
  bool roofGlaze = !displayCase && vFinish.x > .24 && vFinish.x < .36 && vFinish.y < .421 && vFinish.z < .09;
  vec2 cedarUv = (roofGlaze ? section / .71 : across.yx / vec2(.91,.42))
    + vHouse.xy + stock * vec2(.751,1.617);
  KsFinish cedar = ksRead(roofGlaze ? 0. : 4., cedarUv, roofGlaze ? .57 : wood);
  vec2 sawX = dFdx(across), sawY = dFdy(across);
  if (wood > .5) {
    float wide = 1. - smoothstep(.08,.23,span);
    ksCut(cedar,across,sawX,sawY,.218,stock);
    float stain = 1. - smoothstep(.41,1.43,cedar.gain);
    float faded = rainReach * (.32 + .68*stock);
    diffuseColor.rgb *= (1. + .38*(stock-.5)) * (1. - vec3(.081,.184,.232) * (stain * wide));
    // Sun and rain take the red out of the oil first. Under the cap
    // retain the darker amber varnish and its tighter reflection.
    diffuseColor.rgb *= mix(vec3(.93,.90,.86),vec3(1.14,1.48,1.77),faded);
    // Projecting chamfers lose varnish unevenly. The open ends of
    // checks stay dark even when the bordering fibres bleach out.
    float scuff = chamfer * smoothstep(.71,1.21,cedar.gain) * distanceMask;
    float bleach = (.09 + .47 * stain + .22*faded) * scuff;
    diffuseColor.rgb *= max(.19, 1. + 1.23 * (cedar.gain - 1.));
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.34,.178,.081),bleach);
    roughnessFactor = clamp(roughnessFactor + .83 * cedar.weight * (cedar.rough - .57)
      + .19 * scuff + .23 * faded - .057, .19, .91);
  }
  // The rolled eave and its clay end cap meet at a raised rim. Follow
  // the firing variation across that rim in metres, independent of the
  // arbitrary grain direction assigned to the neighbouring boards.
  float glaze = 0.;
  if (roofGlaze) {
    vec2 kiln = section + vHouse.xy * 2.9 + stock;
    float fleck = salt(floor(kiln * 263.)) - .5;
    float runoff = sin(83.*kiln.x + 7.*kiln.y + 2.8*sin(23.*kiln.y + 34.*kiln.x));
    glaze = (.15 * runoff + .59 * fleck * (1.-smoothstep(.001,.005,span))) * distanceMask
      + .81*(cedar.gain-1.);
    // Firing gives each clay roll a warm or cool cast. Damp pockets
    // under raised rims dull the reflected strip of sky with olive bloom.
    float bloom = smoothstep(.53,.91,stock - .37*rainReach - glaze);
    diffuseColor.rgb *= (1. + glaze * vec3(.92,1.,1.09) + (stock-.5) * vec3(.42,.34,.24))
      * (1. - bloom * vec3(.37,.16,.49));
    roughnessFactor = clamp(roughnessFactor + .27 * glaze + .22*bloom + .1*(stock-.5), .215, .69);
    glaze = clamp(glaze + .38*bloom,-.37,.81);
  }
  ${SUZUKAZE_SURFACE}
  ${COUNTER_SURFACE}
  ${EAVE_SURFACE}
  ${FRONTAGE_SURFACE}
  float metalnessFactor = vFinish.x;
`;

// The room lights the cut edges of timber and the sides of pots, while
// the exposed faces reflect open sky. Evaluate the highlights in view
// space so that they travel with the camera, including on mirrored bays.
const opening = /* glsl */ `
  float strength = length(vOpening.xyz);
  vec3 lamp = vOpening.xyz / max(.0001,strength);
  vec3 eye = normalize(vViewPosition);
  vec3 sky = mat3(viewMatrix) * vec3(.0,1.,.0);
  float elevation = dot(normal,sky);
  float skylight = saturate(.44 + .56 * elevation);
  float incidence = dot(normal,lamp);
  float reveal = saturate(.44 + .56 * incidence);
  float grazing = 1. - abs(dot(normal,eye));
  // Keep each room's light level and colour temperature attached to
  // its building. Reflections and the shadow pass can use other cameras.
  float occupied = smoothstep(.09,.61,vHouse.x);
  bool bay = vHouse.z == ${BAY}.;
  bool clerestory = vHouse.z == ${CLERESTORY}.;
  bool shutter = vHouse.z == ${SHUTTER}.;
  bool roundWindow = vHouse.z == ${ROUND_WINDOW}.;
  bool innDoor = vHouse.z == ${INN_DOOR}.;
  float screen = float(vHouse.z == 64. || bay || shutter || clerestory || roundWindow || innDoor);
  vec3 bulb = mix(vec3(1.,.75,.57),vec3(.84,1.,1.27),vHouse.y*vHouse.y);
  vec3 lampColour = bulb * mix(.82 + .27*vHouse.x,.18 + 1.04*occupied,screen);
  vec3 ember = mix(vec3(.71,.318,.104),vec3(1.22,.518,.127),dusk) * lampColour;
  vec3 cool = mix(vec3(.226,.253,.417),vec3(.086,.133,.327),dusk);
  bool cooler = vHouse.z == ${COOLER}.;
  if (cooler) ember = vec3(.67,.932,1.07);
  if (lightbox) ember = vec3(.904,.95,1.07);
  if (cafe) ember = vec3(1.71,.801,.282) * (.78 + .33*vHouse.x);
  float dull = 1. - smoothstep(.14,.61,vFinish.z);
  // The bake contains the tint and contact shadow. Don't replace deep
  // mortises with a uniform light or brighten the paper itself.
  totalEmissiveRadiance += diffuseColor.rgb * dull * (
    ember * strength * (.071 + 1.02 * reveal * reveal) + cool * skylight * skylight);
  ${AJIRO_DIFFUSER}
  if (cooler || cafe) {
    // A long milk-glass box falls off at its end caps. The round
    // tungsten bulb under the awning and its hand-painted sign have
    // different diffusion. Preserve the red lettering on the cooler.
    float extent = abs(vHull.x) / (cooler ? .36 : 1.08);
    float diffuser = 1. - .48*smoothstep(.65,1.,extent);
    float globe = cafe ? 1. - smoothstep(1.55,1.75,vHull.y) : 0.;
    float core = mix(diffuser, .35 + 1.33*strength*strength * (1.-grazing*grazing), globe);
    vec3 tint = cooler ? vec3(.846,1.,1.08) : vec3(1.42,1.,.656);
    totalEmissiveRadiance *= mix(vec3(1.),tint * core,1.-dull);
  } else if (vFinish.z > .5 && screen > .5) {
    // The paper transmits diffuse light. Resolve the pool on the
    // sheet itself, without interpolating the four corners of a pane.
    vec2 shadeAt = vec2(1.47*(vHouse.y-.5),.91+.72*vHouse.x);
    if (bay) shadeAt = vec2(-.40,.49);
    if (clerestory) shadeAt = vec2(.21*(vHouse.y-.5),.407);
    if (shutter) shadeAt = vec2(-.08,1.39);
    vec2 offset = vHull.xy - shadeAt;
    float setback = .27 + .32*vHouse.y;
    float falloff = inversesqrt(1. + (dot(offset,offset) + span*span/6.) / setback);
    float pool = falloff * falloff * falloff;
    float fibres = salt(floor(vHull.xy * vec2(224.,640.) + vHouse.xy*83.)) - .5;
    float pulp = salt(floor(vHull.xy * vec2(63.,96.) + vHouse.xy*71.)) - .5;
    float sheet = 1. + .21*fibres*(1.-smoothstep(.001,.004,span))
      + .093*pulp*(1.-smoothstep(.004,.018,span));
    float edgeDarkening = 1. - .57*grazing*grazing;
    vec3 glow = vec3(.27,.173,.092) + vec3(2.94,2.67,2.27) * pool;
    // The battens intercept the warmer spill on the paper. Fade the
    // narrow contact bands at distance before the slats become subpixel.
    if (clerestory || shutter) {
      float pitch = shutter ? .068 : .109;
      float occluded = abs(fract(vHull.x/pitch + .5) - .5);
      // The carved transom takes the place of the middle 30 cm of
      // each batten. Its two shoulders darken the paper along the cut.
      float frame = 1.;
      if (clerestory) {
        vec2 border = vec2(.546,.153) - abs(vHull.xy - vec2(0.,.465));
        float edge = min(border.x,border.y);
        float blur = .009 + span*.48;
        frame = 1. - smoothstep(-blur,blur,edge);
        float shadow = 1. - smoothstep(.0,.066+blur,abs(edge));
        sheet *= 1. - (.43*shadow + .18*(1.-frame)) * (1.-smoothstep(.061,.21,span));
      }
      sheet *= 1. - .54 * frame * (1.-smoothstep(.13,.37,occluded))
        * (1.-smoothstep(.11,.48,span/pitch));
    }
    totalEmissiveRadiance *= lampColour * glow * sheet * edgeDarkening;
  } else if (vFinish.z > .5 && !lightbox && !transom) {
    float fibre = salt(floor(section * 510.))-.5;
    float detail = 1. - smoothstep(.001,.005,span);
    // As the cylinder turns away, the longer path through the paper
    // and the shadow of the bronze cage restore colour to the edges.
    float lampCore = smoothstep(.22,.96,strength) * (1.-.73*grazing*grazing);
    vec3 washi = mix(vec3(.75,.478,.241),vec3(1.24,1.097,.884),lampCore);
    bool standard = vHouse.z == ${STANDARD}.;
    if (vHouse.z == ${LANTERN_ROW}. || standard) {
      // 12 mm bamboo hoops show through translucent paper. The
      // filament brightens the centre between adjacent turns.
      float height = vHull.y + (standard ? -1.381 : .39);
      float turn = fract(height / .012 + .073*sin(31.*vHull.x+17.*height));
      float rib = 1. - smoothstep(.032,.21,abs(turn-.5));
      float fine = 1. - smoothstep(.002,.007,coverage.y);
      // The bulb position is interpolated across each paper face.
      // Use that radial vector for the gradual falloff round the sides.
      float facing = saturate(-dot(eye,lamp));
      float shade = smoothstep(.024,standard ? .32 : .225,abs(height));
      float wrap = (.26 + .84*facing*facing) * (1. - .51*shade);
      float pulp = salt(floor(section * vec2(128.,222.))) - .5;
      washi *= (1. + (.074-.63*rib+.24*pulp)*fine) * wrap;
    }
    totalEmissiveRadiance *= lampColour * washi * (.52 + 1.08*lampCore + .23*fibre*detail);
  }
  float fired = float(vFinish.y < .305 && vFinish.x < .2);
  float tile = float(vFinish.x > .18 && vFinish.x < .38);
  float bronze = step(.42,vFinish.x);
  float polish = fired + .49*tile + .14*wood + .88*bronze;
  vec3 shine = reflect(-eye, normal);
  float source = saturate(.5 + .5*dot(lamp,shine));
  float skyAngle = dot(shine,sky);
  float horizon = exp(-17.*(skyAngle-.22)*(skyAngle-.22));
  float window = pow(source, 8. + 22.*fired);
  float edge = grazing*grazing;
  vec3 skyReflection = cool * (.09 + .23*horizon + .18*edge) * skylight;
  vec3 roomReflection = ember * strength * (.45+.55*reveal) * window * (.21+.58*edge);
  vec3 metal = mix(vec3(1.),sqrt(max(diffuseColor.rgb,vec3(0.))),.78 * bronze);
  vec3 kick = vec3(1.,.63,.291) * pow(source,54.) * strength * reveal;
  reflectedLight.indirectSpecular += dull * polish * metal
    * (skyReflection + roomReflection + kick * (.29*fired + 1.46*bronze));
  ${AJIRO_GLAZE}
  ${COUNTER_LIGHT}
  ${EAVE_LIGHT}
  ${FRONTAGE_LIGHT}
  if (displayCase && vFinish.x > .24 && vFinish.x < .30 && vFinish.y < .19) {
    // Dark returnable bottle glass. The cylindrical wall stretches
    // the opposite shop into a bright vertical strip. The shoulder
    // reflects the tube above the shelf, then loses it at the neck.
    float angle = dot(shine,eye);
    float width = .052 + .16 * (1. - distanceMask);
    float v = (angle - .36) / width;
    float strip = exp(-v*v) * (1. - smoothstep(.16,.93,abs(elevation)));
    float tube = pow(source, 27.) * strength * reveal;
    float fresnel = .042 + .958 * edge * edge * grazing;
    reflectedLight.indirectSpecular += (cool * (1.7*horizon + .69) + ember * tube) * fresnel
      + (ember * (.23*strip + .39*tube)) * (.23 + .77*distanceMask);
  }
  if (roofGlaze) {
    // Catch the thin strip of sky between the opposite eaves and the
    // ridge. A second, warmer glint rolls over the circular end cap as
    // it faces the lanterns below. Broaden both at driving distance.
    float width = .069 + .13 * span + .052 * glaze;
    float strip = (skyAngle - .32) / width;
    float arc = exp(-strip*strip) * (.26 + .74 * skylight);
    float bulbImage = pow(source, mix(17.,51.,distanceMask)) * strength * reveal;
    reflectedLight.indirectSpecular += (.38 + .62 * edge) * (1. - glaze)
      * (cool * .46 * arc + ember * .51 * bulbImage);
  }
  #include <aomap_fragment>
`;

export function joineryFinish(night: THREE.IUniform<number>) {
  const mat = bakedEnamel(night);
  const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.name = 'Wayside / lit joinery';
  mat.customProgramCacheKey = () => key + '/joinery-16';
  mat.onBeforeCompile = function(shader, renderer) {
    compile.call(this, shader, renderer);
    bindRelief(shader);
    const varyings = 'flat varying vec4 vHouse; varying vec4 vOpening;\n';
    shader.vertexShader = 'attribute vec4 joineryLight; attribute vec2 joineryWeather; ' + varyings + shader.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec3 axis = joineryLight.xyz;
        // The bevels are cut into the model. Identify their angled
        // faces before a fitting is rotated, mirrored or stretched.
        vec3 cutNormal = abs(normal);
        float bevel = 1. - smoothstep(.74,.98,max(cutNormal.x,max(cutNormal.y,cutNormal.z)));
        // Keep the cut direction and stock number flat across the face.
        // The fractional half retains the chamfer without another varying.
        float cutStock = 1. + floor(255.*joineryWeather.x + .5) + .5*bevel;
        vHouse = vec4(.71,.42,floor(abs(joineryLight.w)*127. + .5),sign(joineryLight.w)*cutStock);
        #ifdef USE_BATCHING
          mat4 instanceMatrix = batchingMatrix;
        #endif
        #if defined(USE_INSTANCING) || defined(USE_BATCHING)
          // Quantize the translation, never a batch index. A fitting
          // therefore keeps its light when the road streams back in.
          vec3 place = floor(instanceMatrix[3].xyz * 10. + .5);
          vec3 hash = fract(place * vec3(.1031,.11369,.13787));
          hash += dot(hash,hash.yzx + 19.19);
          vHouse.xy = fract((hash.xy+hash.yz)*hash.zx);
          mat3 basis = mat3(instanceMatrix);
          axis = mat3(normalize(basis[0]),normalize(basis[1]),normalize(basis[2])) * axis;
        #endif
        vOpening = vec4(mat3(modelViewMatrix)*axis, joineryWeather.y);
      `);
    shader.fragmentShader = varyings + RELIEF_GLSL + CUT_CEDAR_GLSL + shader.fragmentShader
      .replace('float metalnessFactor = vFinish.x;',surface)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        #include <normal_fragment_maps>
        normal = ksNormal(normal,-vViewPosition,cedarUv,cedar.slope*.89);
      `)
      .replace('#include <aomap_fragment>', opening);
  };
  return mat;
}
