import * as THREE from 'three';
import type { lensLighting, enamelLight } from './car-enamel';
import { REAR_GLSL, rearUniforms } from './rear-view';
import { SORA_BADGE_GLSL } from './car-badge';
import { CABIN_LIGHT_GLSL, cabinLightField } from './cabin-light';
import { cabinGrain, VINYL_GLSL } from './cabin-vinyl';

type Shader = THREE.WebGLProgramParametersWithUniforms;

// In a view from the rear seat, keep the fascia and the padding out of
// the exterior panel and rain masks. A visible window overwrites this tag.
export const CABIN_ALPHA = .75;

/** Frame is the sprung body, shared by the skinned driver, instrument binnacle
 * and moving handwheel. Their individual model matrices don't agree on 'up'. */
export function lightCabin(shader: Shader, frame: THREE.Matrix4, lamps: typeof lensLighting) {
  Object.assign(shader.uniforms, lamps, cabinLightField.uniforms, { soraCabinFrame: { value: frame } });
  shader.fragmentShader = /* glsl */ `
    uniform mat4 soraCabinFrame;
    uniform vec4 layerStreetLights[4];
    uniform vec3 layerStreetColour;
    ${CABIN_LIGHT_GLSL}

    // Trace toward the four actual luminaires. A light passes through a side
    // pane, windscreen or hatch if it misses the roof and clears the sill.
    // The swept penumbra travels over the upholstery as the car moves.
    vec3 cabinLight(vec3 eye, vec3 n, out vec3 p, out vec3 facing) {
      vec3 world = cameraPosition - eye * mat3(viewMatrix);
      mat3 basis = mat3(soraCabinFrame);
      p = (world - soraCabinFrame[3].xyz) * basis;
      facing = n * mat3(viewMatrix) * basis;
      bool inside = cabinOwner.w > .0 && distance(soraCabinFrame[3].xyz,cabinOwner.xyz) < .2;
      cabinShine = vec3(0.);
      cabinVisibility = 1.;
      vec3 view = normalize(eye) * mat3(viewMatrix) * basis;
      vec3 reflection = reflect(-view,facing);
      if (inside) cabinContact(p,facing);
      float sum = 0.;
      for (int i = 0; i < 4; ++i) {
        vec4 lamp = layerStreetLights[i];
        if (lamp.w <= .0) continue;
        vec3 ray = (lamp.xyz - world) * basis;
        float d2 = max(.01, dot(ray,ray));
        vec3 dir = ray * inversesqrt(d2);
        float openSky;
        if (inside) {
          float bounce;
          openSky = paneTransmission(p,dir,bounce) * cabinOwner.w * cabinAperture(dir);
          // A lamp sweeps a small warm highlight across a rounded lip,
          // strongest at grazing incidence. The housing has finite width.
          float lobe = exp2(31.*min(.0,dot(reflection,dir)-1.));
          float grazing = 1. - clamp(dot(facing,view),.0,1.);
          float gain = lobe*(.136 + .47*lobe*lobe + .26*grazing*grazing);
          cabinShine += layerStreetColour * (lamp.w*openSky*gain*56./(22.+d2));
        } else {
          vec3 slope = ray / max(.2, ray.y);
          vec3 roof = p + slope * max(0., 1.218 - p.y);
          float edge = max(abs(roof.x) - .55, max(roof.z - .19, -roof.z - .99));
          vec3 sill = p + slope * max(0., .84 - p.y);
          float clear = min(.705 - abs(sill.x), min(.81 - sill.z, 1.77 + sill.z));
          openSky = smoothstep(-.065,.085,edge) * smoothstep(-.055,.085,clear);
        }
        float lambert = max(.0, dot(facing,dir));
        sum += lamp.w * openSky * (.052 + lambert) * 56. / (22. + d2);
      }
      vec3 street = sum * layerStreetColour;
      if (inside) street += cabinSpill(p,facing,view);
      return street;
    }
  ` + shader.fragmentShader;
}

// The original fluorescent cluster has a curved scale and a static reading.
// Keep its recessed face, printed graduations and symbols. Drive the speed
// digits in the measured 65 x 26 mm opening under its own cover glass.
const instruments = /* glsl */ `
  uniform float soraKph;
  float cabinDigit(vec2 local, int speed) {
    int cell = int(clamp(floor(local.x),0.,2.));
    int divisor = cell == 0 ? 100 : (cell == 1 ? 10 : 1);
    if (speed < divisor && cell != 2) return 1.;
    int digit = speed / divisor % 10;
    const int glyph[10] = int[10](63,6,91,79,102,109,125,7,127,111);
    int bars = glyph[digit];
    vec2 q = vec2(local.x - float(cell) - .5, local.y);
    q.x -= .065 * q.y;
    bool lower = q.y < .0;
    int side = q.x > .0 ? (lower ? 4 : 2) : (lower ? 16 : 32);
    int across = abs(q.y) < .32 ? 64 : (lower ? 8 : 1);
    vec2 v = abs(q);
    float a = (bars & side) != 0 ? length(vec2(v.x - .33, max(.0,abs(v.y - .325) - .23))) : 1.;
    float b = (bars & across) != 0 ? length(vec2(max(.0,v.x - .239),min(v.y,abs(v.y - .65)))) : 1.;
    return min(a,b);
  }
  vec3 cabinPanel(vec3 p, vec3 colour, vec3 printColour, float night, float pixel) {
    vec3 glow = vec3(.077,.92,.655) * (.56 + .35 * night);
    if (p.z > .558 && p.z < .577 && abs(p.x + .3644) < .141 && abs(p.y - .791) < .048) {
      vec2 uv = vec2((-.3598 - p.x) / .0217, (p.y - .7814) / .0165);
      if (uv.x > -.14 && uv.x < 3.14 && abs(uv.y) < .86) {
        float d = cabinDigit(uv,int(soraKph));
        float aa = clamp(pixel * 24.,.008,.28);
        float light = (1. - smoothstep(.078 - aa,.078 + aa,d)) * min(1.,.14 / aa);
        return vec3(.002,.006,.006) + glow * (light + .068 * exp(-9. * d));
      }
      float green = max(.0, printColour.g - printColour.r);
      float warm = max(.0, printColour.r - printColour.g);
      colour += glow * min(1.,green * 4.2) + vec3(.96,.223,.026) * min(1.,warm * 2.);
      // Follow the curved tachometer scale on the face. Integrate the thin
      // markings over the pixel, including the amber band at the high end.
      float x = -p.x;
      if (x > .287 && x < .428) {
        float t = clamp((.401 - x) / .114,0.,1.);
        float curve = .819 - .055 * pow(t,3.45);
        float slope = 1.66 * pow(t,2.45);
        float radial = (p.y - curve) * inversesqrt(1. + slope*slope);
        float stepWidth = max(.0002,.42 * pixel);
        float line = (1. - smoothstep(.0016-stepWidth,.0016+stepWidth,abs(radial))) * min(1.,.0016/stepWidth);
        float mark = abs(mod(x-.287,.014) - .007);
        float tick = (1. - smoothstep(.0008-stepWidth,.0008+stepWidth,mark)) * min(1.,.0008/stepWidth);
        tick *= 1. - smoothstep(.002-stepWidth,.002+stepWidth,abs(radial - .004));
        vec3 scaleLight = mix(glow,vec3(.99,.23,.043),step(.405,x));
        colour += scaleLight * (.57 * line + .36 * tick);
      }
    } else if (abs(p.x) < .145 && p.z > .38 && p.y > .49 && p.y < .86) {
      // Radio and heater legends in the centre stack use the same phosphor.
      colour += glow * min(.5, max(.0, printColour.g - printColour.r) * 3.);
    }
    return colour;
  }
`;

// The recessed glass is part of the Interior mesh, not the two outside
// mirror inserts. Recover its silvered face from the corners of the original
// 187 x 56 mm polygon. A shallow crown opens up the view at its sides.
const rearView = /* glsl */ `
  vec3 plate = cabinPanelPosition - vec3(.0005,1.126,.1755);
  if (abs(plate.x) < .096 && abs(plate.y) < .032 && abs(plate.z) < .024) {
    vec3 facing = normalize(vec3(-.187,-.151,-.971) + vec3(2.5*plate.x,1.6*plate.y,0.));
    vec3 reflectedRay = reflect(-view,facing);
    float horizon = smoothstep(-.25,.08,reflectedRay.y);
    vec3 silver = mix(vec3(.026,.024,.026),vec3(.135,.171,.23),horizon);
    #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
      vec3 direction = normalize(mat3(soraCabinFrame) * reflectedRay);
      vec3 street = textureCubeUV(envMap,envMapRotation * direction,.069).rgb * soraEnamel.x;
      silver = .11*silver + street / (1. + .86 * max(street.r,max(street.g,street.b)));
    #endif
    if (soraRearMount.w > .5 && distance(soraCabinFrame[3].xyz,soraRearMount.xyz) < .24) {
      // The inside glass sits above the dash. Aim between the two lanes
      // and keep it dry even in heavy weather.
      vec2 lens = plate.xy / vec2(.187,.056);
      vec2 uv = rearUV(vec2(0.,-.026) + vec2(1.11,.335)*lens * (.94 + .29*lens.x*lens.x));
      vec3 field = textureLod(soraRearImage,uv,0.).rgb * soraEnamel.x;
      field += .21 * max(vec3(0.),textureLod(soraRearImage,uv,3.).rgb * soraEnamel.x - .2);
      silver = field / (1. + .72*max(field.r,max(field.g,field.b)));
    }
    float rim = smoothstep(.80,1.,max(abs(plate.x)/.094,abs(plate.y)/.028));
    finish = vec3(.005,.008,.011) + silver * vec3(.62,.76,.78) * (1. - .43*rim);
  }
`;

// Coordinates on the original surfaces, before the steering column rotates.
// The two headrests have different heights and rake. Centre each roundel
// on the lower padded bridge and reverse the read direction on the back.
const cabinBadges = /* glsl */ `
  vec3 mount = cabinPanelPosition;
  vec2 badgeXY;
  float onPad;
  if (cabinRim > .5) {
    vec3 hub = mount - vec3(-.36449,.75162,.32339);
    vec2 up = vec2(.94738,.32013);
    float axial = dot(hub.yz,vec2(up.y,-up.x));
    badgeXY = vec2(-hub.x,dot(hub.yz,up) + .010) / .033;
    onPad = 1. - smoothstep(.004,.007,abs(axial + .014));
  } else {
    float driver = step(mount.x,0.);
    float frontZ = mix(-.347,-.386,driver);
    float back = step(mount.z,frontZ - .039);
    float y = mix(.915,.885,driver) - mix(.001,.007,driver) * back;
    float x = mix(.353,-.353,driver);
    badgeXY = vec2((mount.x - x) * (1. - 2.*back),mount.y - y) / .0245;
    onPad = 1. - smoothstep(.009,.018,abs(mount.z - frontZ + .078*back));
  }
  // The enamel push-button has a recessed surround. The upholstery patches
  // pick up the original nap and are less reflective than the metal button.
  float foot = max(.001,length(fwidth(badgeXY)));
  float rimWidth = max(.065,.5*foot);
  float recess = (1. - smoothstep(.0,rimWidth,abs(length(badgeXY) - 1.05))) * min(1.,.065/rimWidth);
  vec3 surround = finish * (1. - .63 * recess);
  float badgeLight = .53 - .13*night + .14*max(.0,n.y) + .23*lamp.g + gloss;
  vec3 badge = soraBadge(surround,badgeXY,clamp(badgeLight,.4,1.));
  if (cabinRim < .5) badge = soraEmbroidery(badge,badgeXY,.0245,.0245*foot);
  else {
    // Rounded transparent resin over the horn, with a polished steel lip.
    float r = length(badgeXY);
    vec2 gleam = badgeXY - vec2(-.26,.61);
    float softbox = exp(-9.*gleam.x*gleam.x - 116.*gleam.y*gleam.y);
    float edge = 1. - smoothstep(.01,.065,abs(r-.901));
    float shade = smoothstep(.69,.92,r) * (1. - smoothstep(.92,.95,r));
    badge = badge*(1. - .37*shade) + (.245*softbox + .15*edge*max(.0,badgeXY.y))*lamp;
  }
  float materialShare = mix(.65 + .12 * nap,1.,cabinRim);
  finish = mix(finish,badge,onPad * materialShare * (1. - smoothstep(.8,2.1,foot)));
`;

export function cabinFinish(name: string, frame: THREE.Matrix4, speed: { value: number },
  exposure: typeof enamelLight, lamps: typeof lensLighting) {
  if (!/^(Interior(Plastic2?)?|Seatbelt|SteeringWheel)$/.test(name)) return;
  const panel = name === 'Interior';
  const badged = name === 'SteeringWheel' || name === 'InteriorPlastic';
  return {
    key: panel ? 'coupe-dash-v2' : badged ? 'coupe-cabin-badges-v2' : 'coupe-cabin-v1',
    compile(shader: Shader) {
      shader.uniforms.soraEnamel = exposure;
      shader.uniforms.cabinWebbing = { value: name === 'Seatbelt' ? 1 : 0 };
      shader.uniforms.cabinRim = { value: name === 'SteeringWheel' ? 1 : 0 };
      if (panel) Object.assign(shader.uniforms, rearUniforms, { soraKph: speed });
      // Keep the moulding and the markings stable even kilometres from
      // the origin. Only the lighting calculation needs world positions.
      shader.uniforms.cabinVinyl = { value: cabinGrain() };
      shader.vertexShader = 'varying vec3 cabinPanelPosition;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\ncabinPanelPosition = position;');
      lightCabin(shader, frame, lamps);
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', /* glsl */ `
        #include <normal_fragment_maps>
        float emboss = 0.;
        if (soraEnamel.x > .0 && cabinWebbing < .5) {
          // Protect the printed gauges, mirror silver and enamel button.
          float skin = ${panel ? '1.-smoothstep(.86,.98,cabinPanelPosition.y)' : '1.'};
          ${panel ? `vec3 dialOffset = abs(cabinPanelPosition - vec3(-.3644,.791,.563));
          if (all(lessThan(dialOffset,vec3(.141,.048,.017)))) skin = .0;` : ''}
          ${badged ? `if (cabinRim > .5) skin = smoothstep(.045,.095,length(cabinPanelPosition-vec3(-.36449,.75162,.32339)));` : ''}
          vec3 embossed = normal;
          emboss = skin * cabinRelief(cabinPanelPosition,vViewPosition,embossed);
          normal = normalize(mix(normal,embossed,skin));
          roughnessFactor = clamp(roughnessFactor - .12*emboss,.08,1.);
        }`);
      shader.fragmentShader = `uniform vec2 soraEnamel;
        uniform float cabinWebbing, cabinRim;
        varying vec3 cabinPanelPosition;
        ${VINYL_GLSL}
        ${badged ? SORA_BADGE_GLSL : ''}
        ${panel ? REAR_GLSL + instruments : ''}
      ` + shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `#include <opaque_fragment>
        ${badged ? `if (soraEnamel.x <= 0.) {
          // A garage or mirror uses ordinary lighting, without the street
          // pass. Keep the horn and upholstery on the same local mounts.
          vec3 finish = gl_FragColor.rgb;
          vec3 lamp = min(vec3(1.),totalDiffuse / max(diffuseColor.rgb,vec3(.02)));
          vec3 n = inverseTransformDirection(normal,viewMatrix);
          float night = 0., nap = .5, gloss = min(.1,totalSpecular.g);
          // The bare spoke inserts have little surface detail in the
          // source map. Hold the satin highlights under the studio lamps.
          if (cabinRim > .5) finish /= 1. + 2.2*max(finish.r,max(finish.g,finish.b));
          ${cabinBadges}
          gl_FragColor.rgb = finish;
        }` : ''}
        ${panel ? `if (soraEnamel.x <= 0.) {
          gl_FragColor.rgb = cabinPanel(cabinPanelPosition, gl_FragColor.rgb, diffuseColor.rgb,
            .5, length(fwidth(cabinPanelPosition.xy)));
        }` : ''}
        if (soraEnamel.x > .0) {
          vec3 p, n;
          vec3 lamp = cabinLight(vViewPosition, normal, p, n);
          float night = soraEnamel.y;
          float height = smoothstep(.32,.97,p.y);
          float side = abs(n.x) * (.38 + .62 * smoothstep(.04,.62,abs(p.x)));
          float sky = (.15 + .3 * height) * (.69 + .54 * max(n.y,.0) + .31 * side);
          vec3 fill = mix(vec3(.92,1.,1.13),vec3(.45,.56,.8),night) * sky;
          float seat = smoothstep(.07,.16,abs(p.x)) * (1. - smoothstep(.54,.6,abs(p.x)))
            * (1. - smoothstep(-.16,.03,p.z)) * smoothstep(.43,.64,p.y);
          float edge = 1. - abs(dot(normal, normalize(vViewPosition)));
          // Keep the model's normal, grain, seams and roughness maps. Grazing
          // light rolls over the cloth pile and the ribbed belt more broadly.
          float nap = max(cabinWebbing,seat) * pow(max(.0,edge),2.6);
          vec3 reflected = max(vec3(.0), outgoingLight * soraEnamel.x);
          vec3 finish = reflected * (.084 + .54 * height) / (1. + 1.6 * reflected);
          finish += diffuseColor.rgb * (fill + lamp) + (.042 * fill + .026 * lamp) * nap;
          // Grazing backlight picked up by the cloth at the outer edges of
          // both headrests. A lower sill screens the cushion and rear bench.
          float rim = smoothstep(.71,.98,p.y) * smoothstep(-.64,-.51,p.z) * seat;
          float fibre = max(.0,n.y + .48 * side);
          finish += rim * ((.032 + .18*nap) * (lamp + .28*fill)
                    + (.053 + .21*nap) * fibre * (lamp + 1.64*fill));
          // Broad reflections of the windscreen in the padded instrument
          // hood and a narrower lobe on worn leather around the handwheel.
          float fascia = smoothstep(.28,.52,p.z) * smoothstep(.5,.75,p.y);
          vec3 view = normalize(vViewPosition) * mat3(viewMatrix) * mat3(soraCabinFrame);
          vec3 reflectedSky = reflect(-view,n);
          float window = max(.0,dot(reflectedSky,normalize(vec3(.12,.54,.84))));
          float gloss = mix(.043 * fascia,.095,cabinRim) * pow(window,6. + 13. * cabinRim);
          float grain = mix(1.45,.65,clamp(roughnessFactor,.0,1.));
          vec3 light = mix(vec3(.78,.89,1.),vec3(.34,.47,.66),night);
          finish += grain * gloss * (light + lamp);
          finish += grain * mix(.48,.88,cabinRim) * cabinShine;
          finish += (light + .68*lamp) * (.009*fascia + .024*cabinRim)
            * (max(.0,n.y) + pow(max(.0,edge),3.));
          #ifdef SORA_CAR_ACCESS
            finish *= mix(.22,1.,vCarAccess);
          #endif
          finish *= cabinVisibility * (1. + .39*emboss);
          ${panel ? 'finish = cabinPanel(cabinPanelPosition, finish, diffuseColor.rgb, night, length(fwidth(cabinPanelPosition.xy)));' : ''}
          ${panel ? rearView : ''}
          ${badged ? cabinBadges : ''}
          gl_FragColor = vec4(finish / soraEnamel.x, ${CABIN_ALPHA});
        }`);
    },
  };
}

/** The source steering pivot has a rake and an offset. Preserve both when
 * baking vertices into car coordinates, independent of the front axle. */
export function steeringColumn(pivot: THREE.Matrix4, normalization: THREE.Matrix4) {
  const transform = new THREE.Matrix4().multiplyMatrices(normalization, pivot);
  return {
    hub: new THREE.Vector3().setFromMatrixPosition(transform),
    axis: new THREE.Vector3().setFromMatrixColumn(transform, 2).normalize(),
  };
}

type Column = ReturnType<typeof steeringColumn>;

// Solve the two arm segments in unscaled rig coordinates. The authored elbow
// bend supplies a stable pole, including when the hands pass level on the rim.
// Work from the baked pose every frame so replays and resets have no drift.
function steeringArm(driver: THREE.Object3D, side: 'L' | 'R', column: Column) {
  const shoulder = driver.getObjectByName('upperarm01' + side);
  const elbow = driver.getObjectByName('lowerarm01' + side);
  const wrist = driver.getObjectByName('wrist' + side);
  if (!shoulder || !elbow || !wrist) return;
  const inverse = driver.matrixWorld.clone().invert();
  function rest(bone: THREE.Object3D) {
    const local = (object: THREE.Object3D) => new THREE.Matrix4().multiplyMatrices(inverse, object.matrixWorld);
    const pose = local(bone);
    const position = new THREE.Vector3().setFromMatrixPosition(pose);
    const orientation = new THREE.Quaternion().setFromRotationMatrix(pose.extractRotation(pose));
    const parent = local(bone.parent!);
    const toLocal = new THREE.Quaternion().setFromRotationMatrix(parent.extractRotation(parent)).invert();
    return { position, orient(turn: THREE.Quaternion, parentUndo?: THREE.Quaternion) {
      bone.quaternion.copy(toLocal);
      if (parentUndo) bone.quaternion.multiply(parentUndo);
      bone.quaternion.multiply(turn).multiply(orientation).normalize();
    } };
  }
  const a = rest(shoulder), b = rest(elbow), c = rest(wrist);
  const upper = b.position.clone().sub(a.position), lower = c.position.clone().sub(b.position);
  const first = upper.length(), second = lower.length();
  upper.normalize(); lower.normalize();
  const offset = c.position.clone().applyMatrix4(driver.matrix).sub(column.hub);
  const unseat = driver.matrix.clone().invert();
  const reach = new THREE.Vector3(), bend = new THREE.Vector3(), target = new THREE.Vector3();
  const upperTurn = new THREE.Quaternion(), lowerTurn = new THREE.Quaternion();
  const joint = offset.clone().add(column.hub);
  function pose(grip: THREE.Quaternion) {
    joint.copy(offset).applyQuaternion(grip).add(column.hub);
    target.copy(joint).applyMatrix4(unseat).sub(a.position);
    const distance = THREE.MathUtils.clamp(target.length(), Math.abs(first - second) + .0001, first + second - .0001);
    reach.copy(target).normalize();
    const along = (first * first + distance * distance - second * second) / (2 * distance);
    bend.copy(upper).addScaledVector(reach, -upper.dot(reach)).setLength(Math.sqrt(Math.max(0, first * first - along * along)));
    bend.addScaledVector(reach, along);
    lowerTurn.setFromUnitVectors(lower, target.sub(bend).normalize());
    upperTurn.setFromUnitVectors(upper, bend.normalize());
    a.orient(upperTurn);
    b.orient(lowerTurn, upperTurn.invert());
    c.orient(grip, lowerTurn.invert());
  }
  return { joint, pose };
}

export function linkSteering(wheel: THREE.Mesh, driver: THREE.Object3D | undefined, column: Column) {
  driver?.updateWorldMatrix(true, true);
  const left = driver && steeringArm(driver, 'L', column), right = driver && steeringArm(driver, 'R', column);
  const turn = new THREE.Quaternion();
  let previous = 0;
  function steerWheel(steer: number) {
    if (previous === steer) return;
    previous = steer;
    // Fast rack. Let the rim feed through the palms at large locks instead
    // of twisting the shoulders or sending an elbow through the door.
    const angle = 9 * steer;
    wheel.quaternion.setFromAxisAngle(column.axis, angle);
    wheel.position.copy(column.hub).applyQuaternion(wheel.quaternion).negate().add(column.hub);
    turn.setFromAxisAngle(column.axis, .82 * Math.tanh(angle / .82));
    left?.pose(turn); right?.pose(turn);
  }
  // Keep the light blockers on the actual wrists. At high lock the
  // wheel turns further than the hands, and the two poses diverge.
  return Object.assign(steerWheel, {
    grip: left && right ? { axis: column.axis, left: left.joint, right: right.joint } : undefined,
  });
}
