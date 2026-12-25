import * as THREE from 'three';
import { FrontageInstances } from './frontage-mesh';
import { decorateWorldGi } from '../world-gi';
import { harbourNight, realTubeLights } from '../real/city';
import { bindRelief, CUT_CEDAR_GLSL, RELIEF_GLSL } from '../real/keshou';
import { realLight } from '../real/light-state';
import { RC_GLASS_GLSL } from '../real/city-glsl';
import { realFrame, realLocalProbe } from '../real/frame';
import { cornerDoors, cornerShops, shopCentres } from './machikado';
import { shopEntrances, shopGlass } from './shoten';
import { SHOP_TILE_GRID } from './shop-tiles';

type Night = { value: number };
type Placed = { matrix: THREE.Matrix4; active: boolean };
type Pane = readonly [left: number, right: number, sill: number, head: number, recess: number, turns?: number];

// In the same local metres as art/omote. Keep the rolling half-door open.
const shop = (centre: number, width: number): Pane[] => {
  const left = centre - width / 2, right = centre + width / 2;
  return [[-2.594, left - .04, .08, 2.1, .065], [right + .04, 2.594, .08, 2.1, .065],
    [left + .078, left + .325, .2, 2.03, .136], [-2.59, 2.59, 2.19, 2.485, .097]];
};
const craft: Pane[] = [[-2.54, -.74, .42, 2.13, .072], [.74, 2.54, .42, 2.13, .072]];
const gallery: Pane[] = [[1.085, 2.357, .184, 2.67, .099], [-2.374, 1.005, .30, 2.416, .107]];
const galleryDoor = [1.721, 1.272] as const;
/** Centre and clear width, local metres. The street also uses these to
 * reserve a path from the door through the parked bicycles. */
export const shopDoors: Readonly<Partial<Record<string, readonly [number, number]>>> = {
  ...cornerDoors, ...shopEntrances,
  electronics: [0, 1.08], records: [-.928, 1.112], barber: [1.756, .998],
  sushi: [0, 1.18], yakitori: [1.38, 1.12], soba: [0, 1.38],
  clocks: [-1.366, 1.12], pharmacy: [1.432, 1.076],
  lobby: [0, 1.784], counter: [1.693, 1.366],
  atelier: galleryDoor, bunko: galleryDoor, lounge: galleryDoor,
  ceramics: [0, 1.48], kimono: [0, 1.48],
};
const panes: Readonly<Record<string, readonly Pane[]>> = {
  ...shopGlass,
  ...Object.fromEntries(cornerShops.map(key => {
    const spans = shop(shopCentres[key], 1.1);
    // Open sales hatch in front of the red telephone. Cut flowers sit
    // behind the low sill with the upper half of both sashes raised.
    if (key === 'kado') spans[0] = [-2.59, 1.05, .115, .872, .065];
    if (key === 'hana') for (const i of [0, 1]) spans[i] = [spans[i]![0], spans[i]![1], .08, .44, .065];
    return [key, spans];
  })),
  // A quarter turn places a side pane. The first two coordinates then
  // span the depth, and the last distance is the offset from the centre.
  denwa: [[-.367,-.033,.226,2.157,.029], [.033,.367,.226,2.157,.029],
    [-.396,.396,.226,2.157,.878,2], [.054,.846,.226,2.157,-.428,1], [.054,.846,.226,2.157,.428,-1]],
  ceramics: craft, kimono: craft, soba: craft, sushi: shop(...shopDoors.sushi!),
  // Leave the hatch above the charcoal grill open. The other sash slides left.
  yakitori: [[-2.585, -1.205, .08, 1.016, .065], [-2.585, -1.205, 1.805, 2.1, .065],
    [-1.166, .78, .08, 2.1, .065], ...shop(...shopDoors.yakitori!).slice(1)],
  electronics: shop(...shopDoors.electronics!), records: shop(...shopDoors.records!), barber: shop(...shopDoors.barber!),
  clocks: shop(...shopDoors.clocks!), pharmacy: shop(...shopDoors.pharmacy!),
  lobby: [[-.892, .892, .184, 2.67, .099], [-2.42, -.95, .072, 2.79, .107], [.95, 2.42, .072, 2.79, .107]],
  counter: [[1.01, 2.376, .184, 2.67, .099], [-2.37, -.501, .365, 2.735, .107], [-.501, .95, .365, 2.735, .107]],
  atelier: gallery, bunko: gallery, lounge: gallery,
};

/** A single transparent batch for all storefronts in this chunk. Its subset
 * follows the same near/far switch as the opaque interiors, including turns. */
export function windowPanes(group: THREE.Group, rooms: ReadonlyMap<string, readonly Placed[]>, material: THREE.Material) {
  const instances: { owner: Placed; matrix: THREE.Matrix4; x: number; y: number }[] = [];
  for (const [name, placements] of rooms) {
    const spans = panes[name];
    if (!spans) continue;
    const scale = new THREE.Vector3();
    for (const owner of placements) {
      scale.setFromMatrixScale(owner.matrix);
      for (const [x0, x1, y0, y1, z, turns = 0] of spans) {
        const x = (x0 + x1) * .5, y = (y0 + y1) * .5;
        const local = new THREE.Matrix4().makeScale(x1 - x0, y1 - y0, 1).setPosition(x, y, z);
        if (turns) {
          local.premultiply(new THREE.Matrix4().makeRotationY(turns * Math.PI / 2));
          if (turns % 2) local.setPosition(z, y, x);
          else local.setPosition(x, y, z);
        }
        instances.push({ owner, matrix: local.premultiply(owner.matrix), x: x * (turns % 2 ? scale.z : scale.x), y: y * scale.y });
      }
    }
  }
  if (!instances.length) return;
  const geometry = new THREE.PlaneGeometry().rotateY(Math.PI);
  const centres = new THREE.InstancedBufferAttribute(new Float32Array(instances.length * 2), 2);
  geometry.setAttribute('omCentre', centres);
  const mesh = new FrontageInstances(geometry, material, instances.length);
  mesh.name = 'Omotedōri / glazing';
  mesh.userData.sharedGeometry = true;
  mesh.addEventListener('dispose', () => geometry.dispose());
  instances.forEach(({ matrix }, i) => mesh.setMatrixAt(i, matrix));
  mesh.computeBoundingSphere();
  mesh.count = 0;
  group.add(mesh);
  return {
    get triangles() { return mesh.count * 2; },
    update() {
      mesh.count = 0;
      for (const { owner, matrix, x, y } of instances) if (owner.active) {
        centres.setXY(mesh.count, x, y);
        mesh.setMatrixAt(mesh.count++, matrix);
      }
      centres.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
      return mesh.count * 2;
    },
  };
}

// Work in metres on the dominant plane of the original mesh. The surface
// detail stays put even when the city rebases or the camera changes direction.
const noise = /* glsl */ `
  float omHash(vec2 uv) {
    vec3 p = fract(uv.xyx * vec3(.1031, .1030, .0973));
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y)*p.z);
  }
  float omNoise(vec2 p) {
    vec2 f = fract(p);
    f *= f * (3. - 2.*f);
    vec2 q = floor(p);
    return mix(mix(omHash(q), omHash(q + vec2(1.,0.)), f.x),
               mix(omHash(q + vec2(0.,1.)), omHash(q + vec2(1.,1.)), f.x), f.y);
  }
`;

type Atlas = { value: THREE.Texture | null };
export function buildingFinish(night: Night, press: Atlas = { value: null }, sleeves: Atlas = { value: null }) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true });
  material.name = 'Omotedōri / light and surface';
  const vary = 'varying vec3 omFinish, omSurface, omP, omN; varying vec2 omOffset;\n';
  material.onBeforeCompile = shader => {
    bindRelief(shader);
    shader.uniforms.omRain = { get value() { return THREE.MathUtils.clamp(realLight.wet, 0, 1); } };
    shader.uniforms.omNight = night;
    shader.uniforms.omHarbourNight = harbourNight;
    shader.uniforms.omPrint = press;
    shader.uniforms.omHasPrint = { get value() { return press.value ? 1 : 0; } };
    shader.uniforms.omSleeves = sleeves;
    shader.uniforms.omHasSleeves = { get value() { return sleeves.value ? 1 : 0; } };
    shader.vertexShader = vary + 'attribute vec3 _finish, _surface;\n' +
      shader.vertexShader.replace('#include <color_vertex>', /* glsl */ `
        #include <color_vertex>
        omP = position;
        omN = abs(normal);
        omSurface = _surface;
        omOffset = vec2(0.);
        #ifdef USE_INSTANCING
          // Independent sections of the same stock, fixed to the bay.
          omOffset = fract(instanceMatrix[3].xz * vec2(.731,.483));
        #endif
        omFinish = vec3(abs(_finish.xy), _finish.z);
        #ifdef USE_INSTANCING_COLOR
          // A lamp carries the same half-wrap on both sides. Pick the
          // cell per instance so a row of mixed shades still draws once.
          if (_surface.z > 6.5) {
            float cell = floor(instanceColor.r+.5);
            vec2 local = (vec2(16.5) + 479.*_surface.xy) / 2048.;
            omSurface.xy = vec2(mod(cell,4.)*.25, .75-floor(cell*.25)*.25) + local;
          }
          if (_finish.x < 0.) vColor.rgb = color.r * 1.95 * instanceColor;
          else if (_finish.y < 0.) vColor.rgb = max(color.r, max(color.g, color.b)) * instanceColor;
          else vColor.rgb = color.rgb;
        #endif
      `);
    shader.fragmentShader = vary + 'uniform float omNight, omHarbourNight, omHasPrint, omHasSleeves, omRain; uniform sampler2D omPrint, omSleeves;\n' + noise + RELIEF_GLSL + CUT_CEDAR_GLSL + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        vec2 metres = omN.y > max(omN.x, omN.z) ? omP.xz : (omN.x > omN.z ? omP.zy : omP.xy);
        float footprint = max(length(fwidth(metres)), .0001);
        float detail = 1. - smoothstep(.002, .022, footprint);
        // Use the exporter tags, keeping paper, lamps and merchandise
        // outside the paint pass. Quarter-sawn grain runs up the posts
        // and along the sill. Terrazzo gets the aggregate study.
        float kind = floor(omSurface.z+.5);
        // The fractional tag marks a wrap on a solid (skin, ice, dough).
        // Use the print luminance for shallow relief at counter distance.
        bool omFood = omSurface.z > 5.12 && omSurface.z < 5.38;
        float omRelief = 0.;
        bool ksPost = kind == 1. && omN.y < .5 && omP.y > .19 && omP.y < 2.22;
        float ksId = kind == 1. ? 4. : kind == 3. ? (omN.y > .6 ? 6. : 0.) : kind == 4. ? 7. : 3.;
        vec2 saw = ksPost ? metres.yx : metres;
        vec2 ksModelUv = saw /
          (kind == 1. ? vec2(.91,.42) : kind == 4. ? vec2(.138,.162) : vec2(.69)) + omOffset;
        float ksStock = kind == 0. ? .34 : 1.;
        float ksWeight = kind > 4. || omFinish.z >= .8 ? 0. : ksStock;
        KsFinish ksFitting = ksRead(ksId, ksModelUv, ksWeight);
        vec2 cutDx = dFdx(saw.yx), cutDy = dFdy(saw.yx);
        float pulp = omNoise(metres * 5.7) - .5;
        float fleck = detail > 0. ? (omNoise(metres * 185.)-.5)*detail : 0.;
        float tooth = .08*pulp + .11*fleck;
        float omVarnish = 0.;
        if (omSurface.z > .5 && omSurface.z < 1.5) {
          // Sample the continuous scan across the full display case,
          // with its grain following each post and lintel.
          if (ksWeight > 0.) ksCut(ksFitting,saw.yx,cutDx,cutDy,.187,omOffset.x);
          tooth += .13*pulp;
          // Sliding a door polishes its stiles at hand height. Below it
          // the exposed end grain wicks rain up from the stone threshold.
          float street = (1.-smoothstep(.045,.49,omP.z)) * (1.-smoothstep(.058,.24,footprint));
          float rubbed = (1.-smoothstep(.05,.33,abs(omP.y-.93+.11*pulp)))
            * smoothstep(-.23,.24,pulp+.24*(omOffset.x-.5)) * street * float(ksPost);
          float wick = street * (1.-smoothstep(.051,.39+.14*pulp,omP.y));
          diffuseColor.rgb *= 1. + vec3(.29,.21,.095)*rubbed - vec3(.23,.18,.15)*wick;
          omVarnish = -.17*rubbed + (.084-.22*omRain)*wick;
        } else if (omSurface.z > 1.5 && omSurface.z < 2.5) {
          tooth += .17*(omNoise(metres*vec2(4.,290.))-.5)*detail;
        } else if (omSurface.z > 2.5 && omSurface.z < 3.5) {
          tooth += .24*fleck + .15*(omNoise(metres*23.)-.5)*(1.-smoothstep(.025,.10,footprint));
        } else if (omSurface.z > 4.5) {
          // Press sheets carry UVs in place of the two lamp channels. During
          // a failed load let the original card or album artwork show through.
          if (omSurface.z > 5.5 && omSurface.z < 6.5) {
            if (omHasSleeves < .5) discard;
            diffuseColor.rgb *= texture2D(omSleeves,omSurface.xy).rgb;
          } else if (omHasPrint > .5) {
            vec3 ink = texture2D(omPrint,omSurface.xy).rgb;
            diffuseColor.rgb *= ink;
            if (omFood) omRelief = dot(ink,vec3(.2126,.7152,.0722)) - .36;
          } else {
            if (!omFood) discard;
            diffuseColor.rgb *= vec3(.61,.49,.32);
          }
          tooth += .18*fleck;
        } else if (omSurface.z > 3.5) {
          tooth += .075*detail*sin(836.*metres.x)*sin(871.*metres.y);
        }
        if (omSurface.z > 6.5) {
          // Warm translucency through the hanging paper. Fine shadows
          // collect against each split bamboo hoop, fading to the mean
          // before the ribs are smaller than two pixels.
          float turn = (omP.y+.28)*(24./.56);
          float resolve = 1.-smoothstep(.14,.54,fwidth(turn));
          float shadow = pow(.5+.5*cos(6.2831853*turn),6.);
          float fiber = omNoise(omP.xy*vec2(158.,456.))-.5;
          diffuseColor.rgb *= .94 + resolve*(.06 - .26*shadow + .135*fiber);
        }
        float hem = (1.-smoothstep(0.,.226,omP.y))*(.17+.1*pulp);
        float wear = (1.-min(omFinish.z,1.))*(tooth - hem);
        diffuseColor.rgb *= 1.+vec3(.92,1.,1.09)*wear;
        float roughnessFactor = clamp(omFinish.y-.56*wear,.115,1.);
        if (omFood) {
          // Brine and fish skin catch the strip light. Dry, porous surfaces
          // scatter it over a wider area. Keep the change below mip distance.
          float moisture = 1.-smoothstep(.28,.56,omFinish.y);
          roughnessFactor += detail * mix(.065*fleck,-.115*omRelief,moisture);
        }
        float ksLip = (1.-smoothstep(.04,.55,omP.z))*(1.-smoothstep(.03,1.34,omP.y));
        float ksRain = omRain*ksFitting.weight*ksLip;
        float ksScratch = ksFitting.rough - (kind == 1. ? .54 : kind >= 3. ? .78 : .40);
        diffuseColor.rgb *= ksFitting.gain * (1.-.18*ksRain);
        roughnessFactor = clamp(roughnessFactor + .7*ksFitting.weight*ksScratch - .19*ksRain + omVarnish,.105,.98);
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        #include <normal_fragment_maps>
        // Convert the slope of the grain into a small surface normal change.
        // Screen-space derivatives stay continuous through scaled instances.
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
        vec3 a = cross(dy,normal), b = cross(normal,dx);
        float det = dot(dx,a);
        float relief = mix(.00015,.00132,step(2.5,omSurface.z)) *
          (1.-step(3.5,omSurface.z)) + .00061*(1.-step(1.5,omSurface.z));
        float bump = (relief*wear + .00048*omRelief)*detail;
        vec3 slope = (a*dFdx(bump)+b*dFdy(bump))*sign(det);
        normal = normalize(max(abs(det),1e-10)*normal - slope);
        normal = ksNormal(normal,-vViewPosition,ksModelUv,ksFitting.slope);
      `)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = omFinish.x;')
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        // Two irradiance channels baked by BVH visibility rays from actual
        // shelf and ceiling strips. Emitting lamps keep independent intensities.
        vec3 exposure = omSurface.x * vec3(1.05,.697,.407) + omSurface.y * vec3(.85,.97,1.);
        if (omSurface.z > 4.5) exposure = vec3(.22,.195,.16);
        vec3 bounce = mix(vec3(.048,.058,.077),vec3(.105,.081,.066),omNight);
        float depth = smoothstep(.02, 1.95, omP.z);
        // The fitted lobbies take the same night shift as the distant
        // storefront cards. Keep the baked shadows between shelves and
        // let the warm and cool lamp channels retain their own colours.
        if (omHarbourNight > 0. && omSurface.z < 4.5) {
          float inside = omHarbourNight * smoothstep(.08,.58,omP.z);
          exposure *= 1. + inside * vec3(2.34,1.84,1.43);
          bounce += inside * vec3(.17,.095,.043);
        }
        totalEmissiveRadiance = diffuseColor.rgb * (bounce * (1.-.36*depth)
          + omFinish.z*mix(.49,1.,omNight) + exposure*mix(.53,.79,omNight));
        if (omSurface.z > 6.5) {
          // The socket sits slightly high. The light has to cross more
          // of the dyed paper towards the shoulders and around the rim.
          float socket = omP.y - (.018+.042*omOffset.y);
          float edge = abs(dot(normal,normalize(vViewPosition)));
          float core = 1./(1.+33.*socket*socket);
          float tuck = 1.-.68*smoothstep(.193,.285,abs(omP.y));
          float power = tuck * (.51+.35*omOffset.x) * mix(.14,1.32,omNight);
          vec3 lamp = mix(vec3(.32,.14,.047),vec3(1.92,1.54,1.03),core*edge*edge);
          totalEmissiveRadiance = diffuseColor.rgb * lamp * power;
          diffuseColor.rgb *= vec3(.58,.34,.23)*tuck;
        }
      `);
  };
  decorateWorldGi(material, { fill: 1.6, shops: .75, lamps: .94, floor: .025, key: 'omote-press-10' });
  return material;
}

export function displayGlass(night: Night) {
  const mat = new THREE.MeshStandardMaterial({
    transparent: true, depthWrite: false, opacity: .14, roughness: .085, color: 0x728985,
  });
  mat.name = 'Omotedōri / plate glass';
  const { columns, rows, width, height, pad } = SHOP_TILE_GRID;
  const street = { value: null as THREE.Texture | null };
  const probe = { value: null as THREE.Texture | null };
  const centre = { value: new THREE.Vector4(0, 0, 0, 0) };
  const weather = { value: new THREE.Vector2() };
  mat.onBeforeRender = (_renderer, _scene, camera) => {
    // Read the last completed PMREM only in the main view. Never feed the
    // shop reflection back into the next capture of the same street.
    const local = camera.parent instanceof THREE.CubeCamera ? null : realLocalProbe();
    probe.value = local?.texture ?? null;
    if (local) centre.value.set(local.position.x, local.position.y, local.position.z, local.radius);
    else centre.value.set(0, 0, 0, 0);
    weather.value.set(realFrame.rain, realFrame.wetness);
  };
  // The opaque city already owns this atlas. The gallery can omit it.
  mat.userData.omoteAtlas = street;
  mat.customProgramCacheKey = () => 'omote-glass-6';
  const vary = 'varying vec2 omUv, omCoord, omSize; varying vec3 omView, omWorld; varying float omSheet;\n';
  mat.onBeforeCompile = shader => {
    shader.uniforms.omNight = night;
    shader.uniforms.omAtlas = street;
    shader.uniforms.omProbe = probe;
    shader.uniforms.omCentreRadius = centre;
    shader.uniforms.omWet = weather;
    shader.uniforms.omTubes = realTubeLights;
    shader.uniforms.omHasAtlas = { get value() { return street.value?.image ? 1 : 0; } };
    shader.vertexShader = vary + 'attribute vec2 omCentre;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      omUv = uv;
      #ifdef USE_INSTANCING
        mat4 frame = modelViewMatrix * instanceMatrix;
        vec3 at = (frame * vec4(position,1.)).xyz;
        omWorld = (modelMatrix * instanceMatrix * vec4(position,1.)).xyz;
        omView = at * mat3(normalize(frame[0].xyz),normalize(frame[1].xyz),normalize(frame[2].xyz));
        omSize = vec2(length(frame[0].xyz),length(frame[1].xyz));
        omCoord = omCentre + position.xy * omSize;
        // Use the mounting point and the pane centre, independent of the
        // camera or the order of the currently visible shop instances.
        omSheet = fract(dot(omCentre,vec2(.317,.847)) + dot(instanceMatrix[3].xz,vec2(.219,.177)));
      #else
        omSheet = .5;
        omView = vec3(0.,0.,1.);
        omCoord = vec2(0.);
        omSize = vec2(1.);
        omWorld = (modelMatrix * vec4(position,1.)).xyz;
      #endif
    `);
    shader.fragmentShader = vary + `
      #define SORA_DISPLAY_GLASS
      uniform float omNight, omHasAtlas;
      uniform sampler2D omAtlas, omProbe;
      uniform vec4 omCentreRadius;
      uniform vec4 omTubes[8];
      uniform vec2 omWet;
    ` + noise + RC_GLASS_GLSL + shader.fragmentShader
      .replace('#include <opaque_fragment>', /* glsl */ `
        vec3 eye = normalize(vViewPosition);
        // Measure the gasket on the finished pane. The thin transom
        // above the door uses the same seal as the full shop window.
        vec2 rim = min(omUv,1.-omUv) * omSize;
        vec2 aa = max(fwidth(omCoord),vec2(.001));
        vec2 local = vec2(1.-omUv.x,omUv.y) * omSize;
        vec2 back = local + .011 * clamp(omView.xy / max(.2,omView.z),-4.,4.);
        vec2 seal = min(rim,min(back,omSize-back));
        vec2 packing = clamp((.009 - seal) / aa + .5,0.,1.) * (1. - smoothstep(.018,.076,aa));
        float gasket = max(packing.x,packing.y);
        // The green cut edge just inside the seal catches a line of light.
        vec2 edge = clamp((.0025 + .5 * aa - abs(seal-.013)) / aa,vec2(0.),min(vec2(1.),.005/aa));
        float lip = max(edge.x,edge.y) * (1.-gasket);
        float haze = omNoise(omCoord*vec2(23.,3.) + omSheet*23.);
        float dust = (.074 + .09*haze)*(1.-smoothstep(.006,.081,min(seal.x,seal.y)));
        // At close range, water gathers at the bottom seals. Leave much of
        // the sheltered upper glass dry. Fade droplets before they shimmer.
        float footprint = length(aa);
        float rain = max(omWet.x,.48*smoothstep(.68,1.,omWet.y));
        float exposed = rain*(1.-smoothstep(.5,2.43,omCoord.y));
        vec2 trail = rcRunoff(local, omSize, aa, omSheet, exposed);
        float wet = exposed*(1.-smoothstep(.004,.019,footprint));
        vec2 bead = vec2(0.);
        float lens = 0., rivulet = 0.;
        if (wet > 0.) {
          vec2 cells = omCoord*vec2(53.,38.) + 37.*omSheet;
          vec2 grid = floor(cells);
          bead = fract(cells)-.25-.50*vec2(omHash(grid),omHash(grid+87.1));
          lens = (1.-smoothstep(.093,.216,length(bead)))*step(.62,omHash(grid-41.))*wet;
          rivulet = smoothstep(.68,.85,omNoise(omCoord*vec2(77.,2.7)))*wet;
        }
        vec2 ripple = rcDrawnSlope(local,omSize,aa,omSheet)
          + .91*bead*lens + vec2(.034,-.01)*rivulet + vec2(.096*trail.y,-.009*trail.x);
        // The glass bends the reflected ray only. Keep labels and stock
        // behind the pane at their actual positions.
        vec3 up = viewMatrix[1].xyz;
        vec3 acrossPane = normalize(cross(normal,up));
        vec3 wetN = normalize(normal + ripple.x * acrossPane + ripple.y * up);
        float f = .04 + .96 * pow(1.-clamp(dot(wetN,eye),0.,1.), 5.);
        float faces = 2. * f / (1. + f);
        vec3 reflected = reflect(-eye,wetN);
        vec3 ray = transformDirectionByInverseViewMatrix(reflected, viewMatrix);
        vec3 reflection = vec3(.071,.086,.109);
        #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
          reflection = textureCubeUV(envMap,envMapRotation * ray,.067+.027*omSheet+.42*dust).rgb;
          reflection /= 1. + .28*max(reflection.r,max(reflection.g,reflection.b));
        #endif
        // Intersect the reflected ray with the opposite frontage. Rays
        // over the eaves or into the road retain the captured sky or road.
        vec3 wallHit = vec3(0.,1.,0.);
        #ifdef SORA_PANE_SECTION
          wallHit = soraPaneHit(ray,omCoord.y+.13);
        #endif
        if (omHasAtlas > .5 && wallHit.y > 0.) {
          float path = mix(10.6 / max(.24,dot(reflected,normal)),wallHit.x,wallHit.z);
          vec2 across = omCoord + path * vec2(dot(reflected,acrossPane),dot(reflected,up));
          across.y = abs(across.y);
          float block = floor(across.x/5.3);
          float suite = floor(across.y/3.3);
          float index = floor(omHash(vec2(block+7.,suite+2.))*24.);
          vec2 tile = vec2(mod(index,${columns}.),${rows - 1}.-floor(index/${columns}.));
          vec2 texel = fract(across/vec2(5.3,3.3));
          vec2 st = (tile+(texel*vec2(${width}.,${height}.)+${pad}.)/
            vec2(${width+pad*2}.,${height+pad*2}.))/vec2(${columns}.,${rows}.);
          // Project the original footprint instead of differentiating
          // the already filtered water and gasket at the glass edge.
          float pitch = footprint * (1. + path/max(.45,length(omView)));
          float blur = clamp(log2(max(1.,pitch*55.)) + .71*trail.x,1.42,5.);
          vec3 opposite = textureLod(omAtlas,st,blur).rgb;
          float level = (1.-smoothstep(3.,9.,across.y)) * (1.-.69*step(1.,suite));
          reflection += opposite * level * mix(.54,.84,omNight) * wallHit.y;
        }
        #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
          if (omCentreRadius.w > 0.) {
            vec3 delta = omWorld-omCentreRadius.xyz;
            float reach = 1.-smoothstep(.49,1.07,length(delta)/omCentreRadius.w);
            // Approximate the opposite side of the street as a plane, and
            // intersect downward rays with the roadway first.
            vec3 outward = transformDirectionByInverseViewMatrix(normal,viewMatrix);
            float span = clamp(-dot(outward,delta)+5.3,7.6,22.);
            float t = mix(span/max(.23,dot(outward,ray)),wallHit.x,wallHit.z);
            if (ray.y < -.035) t = min(t, max(.05,omCoord.y+.13)/-ray.y);
            vec3 dir = normalize(delta + t*ray);
            // The car and sky PMREMs differ in resolution. The sharpest face
            // occupies one quarter of the local texture's height.
            vec2 size = vec2(textureSize(omProbe,0));
            float side = size.y*.25;
            float face = getFace(dir);
            vec2 uvLocal = getUV(dir,face)*(side-2.)+1.;
            uvLocal += side * vec2(mod(face,3.),step(2.5,face));
            vec3 nearby = textureLod(omProbe,uvLocal/size,0.).rgb;
            nearby /= 1. + .19*max(nearby.r,max(nearby.g,nearby.b));
            reflection = mix(reflection, nearby, .78*reach);
          }
        #endif
        if (omTubes[1].w > 0. && footprint < .15) {
          reflection += rcTubeImage(omWorld,ray,footprint,omTubes)
            * (2.25 * (1.-smoothstep(.035,.15,footprint)));
        }
        float water = .32*lens + .046*rivulet + .12*trail.x;
        float loss = mix(.066,.041,omNight) + dust + .031*haze + water;
        diffuseColor.a = mix(clamp(faces + (1.-faces)*loss + .32*lip,.06,.86), .97, gasket);
        outgoingLight = reflection*vec3(.83,.94,.98) + .26*outgoingLight + .16*dust
          + .32*lens*(.37-bead.y) + .014*rivulet + .042*trail.x + .027*trail.y;
        outgoingLight = mix(outgoingLight, reflection*.86 + vec3(.072,.132,.103),.65*lip);
        outgoingLight = mix(outgoingLight, .052*reflection + vec3(.009,.007,.006), gasket);
        #include <opaque_fragment>
      `);
  };
  return mat;
}
