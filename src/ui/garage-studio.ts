import * as THREE from 'three';
import { COUPE_WINDOW_LIMITS } from '../game/three/real/car-enamel';
import { CAR_WATER_GLSL } from '../game/three/real/car-water';
import { lacquerGrain, STUDIO_ENVIRONMENT, STUDIO_PAINT, STUDIO_VINYL } from './garage-reflections';
import { COUPE_COVER, PLATE_LIGHT, STUDIO_LAMPS, STUDIO_SPILL, studioLamps } from './garage-lamps';

// The garage has its own weather. Only change materials on the assembled
// display model, never the fleet, a shared driver, or the race uniforms.
const exterior = /^(Primary|Secondary|Windows|LampCovers|Indicator|Reverse|Trim[12]|TireMaterial|RimMaterial|SORA wheel trim|SORA enamel pins|Rear fittings|Reflector|TailightFrame|LicensePlate)$/;

// The clear eye shell, lashes and skin share the race's window lighting.
// Give the garage's own copies of these materials two diffusers and a
// separate exposure. No traffic lights or driver coverage tags on the deck.
export function lightStudioDriver(driver: THREE.Object3D, exposure: THREE.IUniform<THREE.Vector2>) {
  const sources = { value: [
    new THREE.Vector4(-4,1.77,.1,.31), new THREE.Vector4(4,1.77,.1,.16),
    new THREE.Vector4(0,0,0,0), new THREE.Vector4(0,0,0,0),
  ] };
  const seen = new Set<THREE.Material>();
  driver.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    for (const m of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!(m instanceof THREE.MeshStandardMaterial) || seen.has(m)) continue;
      seen.add(m);
      const apply = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.customProgramCacheKey = () => key + '|studio-figure';
      m.onBeforeCompile = (shader,renderer) => {
        apply.call(m,shader,renderer);
        if (!shader.uniforms.soraCabinFrame) return;
        Object.assign(shader.uniforms, {
          soraEnamel: exposure, cabinOwner: { value: new THREE.Vector4(0,0,0,0) },
          layerStreetLights: sources, layerStreetColour: { value: new THREE.Color(.8,.85,1) },
        });
        shader.fragmentShader = shader.fragmentShader.replace('#include <tonemapping_fragment>',
          'gl_FragColor.a = 1.;\n#include <tonemapping_fragment>');
      };
    }
  });
}
export function fitStudioWater(car: THREE.Group, wet: THREE.IUniform<number>, light: THREE.IUniform<THREE.Color>,
  lamps = studioLamps().uniforms) {
  const seen = new Set<THREE.Material>();
  car.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const material = object.material;
    if (!(material instanceof THREE.MeshStandardMaterial) || seen.has(material)) return;
    const print = material.transparent && material.map && material.polygonOffset;
    if (!exterior.test(material.name) && !print) return;
    seen.add(material);
    const plate = material.name === 'LicensePlate';
    const coupe = object.name.startsWith('Detailed coupe ');
    const cover = coupe && material.name === 'LampCovers' && !object.userData.headlampLens;
    const body = !/^(TireMaterial|RimMaterial|SORA wheel trim)$/.test(material.name);
    if (plate && material.map) {
      material.bumpMap = material.map;
      material.bumpScale = -.65;
      material.roughness = .34;
    }
    // The coupe uses a single glazing mesh for both the instrument cover
    // and the windows. In the studio the cover gets its own transmission,
    // independent of the selected window film and the water outside.
    const coupeGlass = material.name === 'Windows' && !!material.defines?.SORA_COUPE_GLASS;
    if (coupeGlass) {
      material.blendSrc = THREE.SrcAlphaFactor;
      material.blendDst = THREE.OneMinusSrcAlphaFactor;
      material.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    }
    const finish = material.onBeforeCompile, key = material.customProgramCacheKey();
    const surface = cover ? 'cover' : plate ? (coupe ? 'coupe-plate' : 'plate') : print ? 'print' : body ? 'exterior' : 'wheel';
    material.customProgramCacheKey = () => key + '|studio-water-v3-' + surface;
    material.onBeforeCompile = (shader, renderer) => {
      finish.call(material, shader, renderer);
      if (shader.uniforms.soraLampLight) shader.uniforms.soraLampLight = lamps.studioLamp;
      if (shader.uniforms.soraLens) shader.uniforms.soraEnamel = lamps.studioLamp;
      shader.uniforms.studioWet = wet;
      shader.uniforms.studioLight = light;
      if (coupeGlass) shader.uniforms.studioFilm = { value: material.blendAlpha };
      if (shader.uniforms.wheelWater) shader.uniforms.wheelWater = wet;
      shader.vertexShader = 'varying vec3 studioPoint;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n studioPoint = position;');
      // Paint, vinyl and glass already carry the same functions for the
      // street. Lens covers and alloy caps need them here for the first time.
      const water = shader.fragmentShader.includes(CAR_WATER_GLSL) ? '' : CAR_WATER_GLSL;
      const paint = shader.fragmentShader.includes('varying vec4 soraPanelAxis;');
      if (paint) shader.uniforms.studioGrain = { value: lacquerGrain() };
      if (body) Object.assign(shader.uniforms,lamps,{ studioFrame: { value: car.matrixWorld } });
      shader.fragmentShader = shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>', STUDIO_ENVIRONMENT);
      shader.fragmentShader = water + /* glsl */ `
        varying vec3 studioPoint;
        ${paint ? 'uniform sampler2D studioGrain;' : ''}
        ${body ? STUDIO_LAMPS + 'uniform mat4 studioFrame;' : ''}
        uniform float studioWet;
        uniform vec3 studioLight;
        #ifdef SORA_COUPE_GLASS
          uniform float studioFilm;
        #endif
      ` + shader.fragmentShader.replace('#include <lights_physical_fragment>', /* glsl */ `
        vec3 studioBead = vec3(0.);
        ${paint ? STUDIO_PAINT : ''}
        ${print ? STUDIO_VINYL : ''}
        bool outside = true;
        #ifdef SORA_COUPE_GLASS
          outside = studioPoint.y >= ${COUPE_WINDOW_LIMITS.height} || abs(studioPoint.x) >= ${COUPE_WINDOW_LIMITS.side};
        #endif
        if (outside && studioWet > 0.) {
          vec3 sx = dFdx(studioPoint), sy = dFdy(studioPoint);
          float footprint = max(length(sx),length(sy));
          vec3 plane = abs(cross(sx,sy));
          bool side = ${shader.uniforms.wheelWater ? 'true' : 'plane.x > max(plane.y,plane.z)'};
          bool top = !side && plane.y > plane.z;
          vec2 sheet = side ? studioPoint.zy : top ? studioPoint.xz : studioPoint.xy;
          float load = studioWet * (top ? 1. : .77);
          roughnessFactor = mix(roughnessFactor,min(.137,roughnessFactor),.67*load);
          if (footprint < .018) {
            studioBead = coatBeads(sheet,footprint,load);
            // Reconstruct the dome's tangent on the actual curved surface.
            // This turns the HDR light boxes across each drop as the car turns.
            vec3 dx = -dFdx(vViewPosition), dy = -dFdy(vViewPosition);
            vec3 u = cross(dy,normal), v = cross(normal,dx);
            vec2 du = side ? sx.zy : top ? sx.xz : sx.xy;
            vec2 dv = side ? sy.zy : top ? sy.xz : sy.xy;
            vec3 slope = dot(du,studioBead.xy)*u + dot(dv,studioBead.xy)*v;
            float area = dot(dx,u);
            float lens = studioBead.z * (1. - smoothstep(.54,1.1,dot(studioBead.xy,studioBead.xy)));
            vec3 dome = .73 * lens * slope * sign(area) / max(abs(area),1.e-10);
            normal = normalize(normal + dome);
            #ifdef USE_CLEARCOAT
              clearcoatNormal = normalize(clearcoatNormal + dome);
            #endif
            roughnessFactor = mix(roughnessFactor,.063,lens);
          }
        }
        #include <lights_physical_fragment>`)
        .replace('#include <tonemapping_fragment>', /* glsl */ `
          ${cover ? '{' + COUPE_COVER + '}' : ''}
          ${body ? STUDIO_SPILL : 'vec3 litBead = studioLight;'}
          ${plate ? 'const bool sideLights = ' + coupe + ';' + PLATE_LIGHT : ''}
          ${shader.uniforms.fittingLight ? 'gl_FragColor.rgb += diffuseColor.rgb * (vFitting.z * studioLamp.y);' : ''}
          if (studioBead.z > .0)
            gl_FragColor.rgb = beadLight(gl_FragColor.rgb,litBead,studioBead,.68);
          #ifdef SORA_COUPE_GLASS
            gl_FragColor.a = outside ? studioFilm : .055;
          #endif
          #include <tonemapping_fragment>`);
    };
  });
}

/** A small photographic studio for the turntable. The lamps are fixed in the
 * room, so their reflections move across the clear coat when the car turns.
 * Bake just the empty room once for each lighting setup. */
function lightBoxes(renderer: THREE.WebGLRenderer, night: boolean) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(night ? 0x0a0e1a : 0x252937);
  const face = new THREE.PlaneGeometry();
  function panel(x: number, y: number, z: number, width: number, height: number, tint: number, power: number) {
    const material = new THREE.MeshBasicMaterial({ color: tint, toneMapped: false });
    material.color.multiplyScalar(power);
    // A diffuser is brightest along the tube. The edges and the ends
    // fall away differently, which is particularly visible in chrome.
    // This runs only when baking the two room textures.
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec2 boxUV;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n boxUV = uv * 2. - 1.;');
      shader.fragmentShader = 'varying vec2 boxUV;\n' + shader.fragmentShader.replace(
        '#include <opaque_fragment>', /* glsl */ `
          vec2 wall = abs(boxUV);
          float end = 1. - smoothstep(.46,1.,wall.x);
          float wrap = 1. - smoothstep(.12,1.,wall.y);
          outgoingLight *= (.23 + 1.21*wrap) * (.38 + .83*end);
          #include <opaque_fragment>`);
    };
    const light = new THREE.Mesh(face, material);
    light.scale.set(width, height, 1);
    light.position.set(x, y, z);
    light.lookAt(0, 0, 0);
    room.add(light);
  }
  // Suspended banks of diffusers, a waist-high strip for the flanks,
  // and vertical flags with a gap for the operator at each end of the car.
  for (const side of [-1, 1]) {
    const warm = side < 0;
    const edge = night ? (warm ? 0xff6540 : 0x419dff) : (warm ? 0xffebd2 : 0xb2dfff);
    panel(side*2.2, 4, 0, 6.8, 1.2, night ? 0x839bff : 0xfff8ef, night ? 1.55 : 4.4);
    panel(side*4, 1.77, .1, 7.4, .68, edge, night ? 4.7 : 4.2);
    panel(side*4, 1.31, .1, 7.4, .075, edge, 3.2);
    // A dim floor bounce and a narrow standing strip reflected in
    // recessed hardware that cannot see the overhead lights.
    panel(side*3.6,-.79,.34,5.4,.82,edge,night ? .2 : .37);
    panel(side*3.7,.63,1.98,.22,2.15,night ? 0xffb28c : 0xfff5e6,night ? 1.35 : 2.85);
    panel(side*2.7, .65, -3.2, .44, 2.9, edge, 4);
    panel(side*2.7, .6, 3.2, .75, 2.8, edge, 3.2);
  }
  panel(-4, .55, -.65, 1.42, .165, 0xfffbef, 2.75);
  panel(0, 1, 4, 4.5, .75, night ? 0x8fbcff : 0xfff5ed, night ? 1.2 : 2);
  panel(0, 1, -4, 4, .18, night ? 0xff3229 : 0xffd9ad, 3.8);
  const pmrem = new THREE.PMREMGenerator(renderer);
  try {
    return pmrem.fromScene(room, 0, .1, 15, { size: 128 });
  } finally {
    pmrem.dispose();
    face.dispose();
    for (const light of room.children) (light as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>).material.dispose();
  }
}

/** Contact shadows and a softly reflected floor share the deck's material.
 * The deck turns with the vehicle. Its mirror looks up from beneath y = 0. */
export function createGarageStudio(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const stage = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.62, .08, 128),
    new THREE.MeshStandardMaterial({ color: 0x272833, metalness: .31, roughness: .53 }));
  const glow = new THREE.Mesh(new THREE.TorusGeometry(2.555, .011, 8, 160), new THREE.MeshBasicMaterial());
  deck.position.y = -.04;
  glow.rotation.x = Math.PI / 2;
  glow.position.y = -.007;
  stage.add(deck, glow);
  scene.add(stage);

  const contacts = new THREE.Vector4();
  const mirror = new THREE.PerspectiveCamera();
  const reflection = { value: null as THREE.Texture | null };
  const sheen = { value: 0 };
  const wet = { value: 0 }, light = { value: new THREE.Color() };
  const occupant = { value: new THREE.Vector2(2,0) };
  const lamps = studioLamps();
  let reflected: THREE.WebGLRenderTarget | undefined;
  deck.material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, lamps.uniforms, { axles: { value: contacts }, reflection, sheen, studioWet: wet });
    shader.vertexShader = 'varying vec2 deckPoint; varying vec4 deckClip; varying float deckTop;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n deckPoint = position.xz; deckClip = gl_Position; deckTop = normal.y;');
    shader.fragmentShader = /* glsl */ `
      varying vec2 deckPoint;
      varying vec4 deckClip;
      varying float deckTop;
      uniform vec4 axles;
      uniform sampler2D reflection;
      uniform float sheen;
      uniform float studioWet;
      ${STUDIO_LAMPS}
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
      float lateral = abs(deckPoint.x) - axles.x;
      float end = max(deckPoint.y - axles.y, axles.z - deckPoint.y);
      float underbody = 1. - smoothstep(-.22,.32,max(lateral,end - .53));
      vec2 contact = vec2(lateral, min(abs(deckPoint.y - axles.y), abs(deckPoint.y - axles.z)));
      float footprint = length(contact * vec2(1., .76));
      float penumbra = 1. - smoothstep(.025,.44,footprint);
      float tread = 1. - smoothstep(.065,.145,footprint);
      if (axles.w > 0.) outgoingLight *= (1. - .91*underbody) * (1. - .85*penumbra) * (1. - .94*tread);
      float r = length(deckPoint);
      float pixel = max(.0001,fwidth(r));
      float seam = abs(r - 2.466);
      outgoingLight *= 1. - .65 * (1. - smoothstep(.003,.006+pixel,seam));
      if (studioWet > 0.) outgoingLight *= .67;
      if (deckTop > .99 && studioLamp.y + studioBrake > 0.) {
        bool front = deckPoint.y > 0.;
        vec4 source = front ? studioHead : studioStop;
        float depth = abs(deckPoint.y) - abs(source.z);
        float width = source.w + .115 + .46*max(0.,depth);
        float side = (abs(deckPoint.x) - source.x) / width;
        float pool = smoothstep(-.11,.26,depth) * exp2(-2.04*side*side);
        vec3 spill = lampPower(front) * (front ? .054 : .115) * pool;
        outgoingLight += spill / (.28 + source.y*source.y + depth*depth);
      }
      // The chamfer's normal has an upward component too. Only the
      // horizontal face belongs to the ground-plane reflection.
      if (sheen > 0. && deckTop > .99) {
        vec2 st = .5 + .5 * vec2(1.,-1.) * deckClip.xy / deckClip.w;
        float blur = smoothstep(.0,.53,footprint);
        float lod = .5 + 1.74 * blur;
        if (studioWet > 0.) {
          vec2 p = deckPoint;
          float pools = .5 + .25 * sin(11.*p.x + 4.*sin(7.*p.y)) + .25*cos(16.*p.y - 3.*p.x);
          float film = smoothstep(.08,.79,pools);
          vec2 ripple = sin(p*vec2(107.,192.) + 1.8*sin(p.yx*43.));
          st += ripple * vec2(.00093,.0024) * blur * (1. - .56*film);
          lod *= .91 - .62*film;
        }
        vec3 gloss = textureLod(reflection,st,lod).rgb;
        gloss /= 1. + .89 * max(gloss.r, max(gloss.g,gloss.b));
        outgoingLight += gloss * sheen * (1. - .54*blur) * (1. - .8*tread);
      }
      #include <opaque_fragment>`);
  };
  const sky = new THREE.HemisphereLight();
  const key = new THREE.DirectionalLight(), rim = new THREE.DirectionalLight(), fill = new THREE.DirectionalLight();
  const keyOffset = new THREE.Vector3(-3, 4, 3.5);
  key.position.copy(keyOffset);
  rim.position.set(3.5, 2.3, -3);
  fill.position.set(-3, 1, -2.5);
  scene.add(sky, key, key.target, rim, fill);
  // The inspection cameras orbit a stationary part. Centre a light-space
  // crop on that part, with enough depth for the rest of the body to cast
  // into it. Sliding both ends keeps the direction of the key unchanged.
  const origin = new THREE.Vector3();
  function focus(part?: { target: THREE.Vector3; height: number }, aspect = 1, changed = false) {
    const shadow = key.shadow;
    const enabled = !!part;
    const refresh = enabled !== key.castShadow;
    if (!enabled && !refresh) return;
    key.castShadow = renderer.shadowMap.enabled = enabled;
    const centre = part?.target ?? origin;
    const span = part ? Math.max(.43,part.height * Math.hypot(1,aspect) * 1.32) : 0;
    const moved = shadow.camera.right !== .5*span || !key.target.position.equals(centre);
    key.target.position.copy(centre);
    key.position.addVectors(centre,keyOffset);
    if (!part) return;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    shadow.mapSize.set(1536,1536);
    const camera = shadow.camera;
    camera.near = .12;
    camera.far = 11;
    camera.top = camera.right = .5*span;
    camera.bottom = camera.left = -.5*span;
    camera.updateProjectionMatrix();
    shadow.radius = 2.4;
    shadow.normalBias = 1.5 * span / shadow.mapSize.x;
    shadow.bias = -.000025;
    shadow.intensity = .79;
    // A drag changes the steering on Dash. On the other lenses only
    // the camera moves, so reuse the map across drags and light colours.
    shadow.autoUpdate = false;
    shadow.needsUpdate ||= refresh || moved || changed;
  }
  const rooms = new Map<boolean, THREE.WebGLRenderTarget>();
  let night: boolean;
  function illuminate(next: boolean) {
    if (next === night) return;
    night = next;
    occupant.value.set(night ? 2.6 : 2, night ? 1 : 0);
    light.value.set(night ? 0x98bcff : 0xfff6e8).multiplyScalar(night ? .68 : 1.55);
    if (!rooms.has(night)) rooms.set(night, lightBoxes(renderer, night));
    scene.environment = rooms.get(night)!.texture;
    scene.environmentIntensity = night ? .74 : .86;
    sky.color.set(night ? 0x98baff : 0xf4f5ff);
    sky.groundColor.set(night ? 0x35131b : 0x554645);
    sky.intensity = night ? .43 : .76;
    key.color.set(night ? 0xffdbba : 0xffecd6);
    key.intensity = night ? .92 : 1.65;
    rim.color.set(night ? 0x529bff : 0xb9d8ff);
    rim.intensity = night ? 2.1 : 1.25;
    fill.color.set(night ? 0xff4d35 : 0xe4efff);
    fill.intensity = night ? .49 : .64;
    glow.material.color.set(night ? 0xff3c1d : 0xffbb72).multiplyScalar(1.45);
  }
  function reflect(camera: THREE.PerspectiveCamera, enabled: boolean) {
    sheen.value = 0;
    if (!enabled) return;
    reflected ??= new THREE.WebGLRenderTarget(448, 280, {
      type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true,
    });
    mirror.copy(camera);
    mirror.position.y *= -1;
    mirror.quaternion.x *= -1;
    mirror.quaternion.z *= -1;
    const previous = renderer.getRenderTarget();
    stage.visible = false;
    try {
      renderer.setRenderTarget(reflected);
      renderer.clear();
      renderer.render(scene, mirror);
    } finally {
      renderer.setRenderTarget(previous);
      stage.visible = true;
    }
    reflection.value = reflected.texture;
    sheen.value = (night ? .26 : .145) * (wet.value ? 2.45 : 1);
  }
  return { stage, contacts, illuminate, reflect, wet, light, focus, occupant, lamps };
}
