import * as THREE from 'three';
import { ACTORS } from '../driver-actors';
import { expressionAccents, expressionStudy } from './street-portraits';

/** One set per seat. All four materials keep references to the same
 * vectors, even when an LOD or reflection first appears mid-gesture. */
export function driverReactions() {
  return {
    // Concentration, smile, parted lips, frontalis.
    face: new THREE.Vector4(0,0,0,0),
    // Left/right emphasis, vertical gaze in mm, pitch, roll.
    bearing: new THREE.Vector4(0,0,0,0),
    // Cheek lift, brow tension, nasal flare and pursing of the lips.
    accents: new THREE.Vector4(),
    trailing: new THREE.Vector2(),
    sway: new THREE.Vector2(),
    chest: new THREE.Vector3(),
    brake: 0, boost: 0, cheek: 0, brow: 0, time: NaN,
  };
}

export type DriverReactions = ReturnType<typeof driverReactions>;

const ramp = THREE.MathUtils.smoothstep;
const phase = (x: number) => x - Math.floor(x);
function pulse(t: number, a: number, b: number, c: number, d: number) {
  return ramp(t,a,b) * (1 - ramp(t,c,d));
}

/** A short fixation with a faster outward glance than return. The
 * target is stable between saccades and independent of frame rate. */
export function glance(slot: number, time: number) {
  const cycle = time * (.361 + .037 * (slot % 3)) + .418 * slot;
  const target = .84 * Math.sin(2.47 * Math.floor(cycle) + 2.1 + slot);
  return target * pulse(phase(cycle),.19,.22,.39,.438);
}

// From the radio, harbour, ledger, office and boardroom portraits.
// Pitch and roll are radians, gaze is in mm at the cornea. Favour one
// cheek on the smile and let the opposite brow lift a little further.
const delivery = {
  [ACTORS.aki]:    { focus:.08, smile:.40, jaw:0,   lift:.15, purse:.03, side: .24, gaze:-.14, pitch: .014, roll: .085 },
  [ACTORS.ren]:    { focus:.12, smile:.26, jaw:0,   lift:.23, purse:.04, side:-.16, gaze: .04, pitch: .008, roll:-.066 },
  [ACTORS.mei]:    { focus:.11, smile:.14, jaw:.19, lift:.11, purse:.06, side:-.09, gaze:-1.23,pitch: .065, roll: .086 },
  [ACTORS.daichi]: { focus:.23, smile:.32, jaw:0,   lift:.09, purse:.03, side: .13, gaze: .08, pitch:-.027, roll: .025 },
  [ACTORS.yui]:    { focus:.46, smile:.07, jaw:0,   lift:.06, purse:.23, side: .11, gaze:-1.34,pitch: .094, roll: .046 },
  [ACTORS.jun]:    { focus:.27, smile:.18, jaw:0,   lift:.04, purse:.13, side:-.37, gaze:-.68, pitch: .048, roll:-.046 },
  [ACTORS.rei]:    { focus:.09, smile:.10, jaw:.25, lift:.36, purse:.05, side: .16, gaze: .15, pitch: .014, roll:-.089 },
  [ACTORS.toru]:   { focus:.46, smile:.22, jaw:0,   lift:.03, purse:.07, side:-.14, gaze: .25, pitch:-.016, roll: .019 },
} as const;

// Signed eyeline in mm at the cornea in each dialogue portrait. The
// radio hosts face one another. The ledger draws Yui's eyes down, and
// Jun looks across the desk. Daichi turns furthest towards the window.
const eyeline = {
  [ACTORS.aki]: .83,    [ACTORS.ren]: -.95,
  [ACTORS.mei]: -.64,   [ACTORS.daichi]: -1.23,
  [ACTORS.yui]: .43,    [ACTORS.jun]: -1.01,
  [ACTORS.rei]: -.80,   [ACTORS.toru]: .87,
} as const;

// Lip corner lift and jaw opening on boost, then tension between the
// brows under braking. Ren lets a breath out, Yui sets her jaw, and
// Daichi keeps his harbour grin long enough for the cheeks to catch up.
const exertion = {
  [ACTORS.aki]:    [.51, .05, .67],
  [ACTORS.ren]:    [.65, .49, .56],
  [ACTORS.mei]:    [.29, .08, .58],
  [ACTORS.daichi]: [.78, .64, .83],
  [ACTORS.yui]:    [.11, .01, .93],
  [ACTORS.jun]:    [.38, .04, .68],
  [ACTORS.rei]:    [.21, .19, .49],
  [ACTORS.toru]:   [.25, .01, .86],
} as const;

function playPortrait(state: DriverReactions, actor: number, time: number, motion: number, effort: number, breath: number,
  look?: THREE.Vector4) {
  const pose = delivery[actor as keyof typeof delivery];
  if (!pose) return;
  const [boostSmile,boostJaw,knit] = exertion[actor as keyof typeof exertion];
  const blend = THREE.MathUtils.lerp;
  const { face, accents, bearing } = state;
  // Keep the original head and eye direction under load. Carry the
  // individual smile into acceleration, then press the lips together
  // as the driver brakes. The cheek follows the pedal more slowly.
  const drive = state.boost*(1-effort);
  face.x = blend(face.x,pose.focus+.05,drive);
  face.y = blend(face.y,boostSmile,state.boost)*(1-.66*effort);
  // Suppress the generic intake between a boost and a brake. Otherwise
  // even a driver with sealed lips can flash teeth during the handoff.
  face.z = blend(.14*face.z,boostJaw,state.cheek)*(1-effort);
  face.w = blend(face.w,.07+.40*pose.lift,drive);
  accents.x = blend(accents.x,.86*boostSmile,state.cheek)*(1-.51*effort);
  accents.y = blend(accents.y,knit,effort);
  accents.w = blend(accents.w,.46*pose.purse+.06,effort);
  bearing.x = blend(bearing.x,.74*pose.side,drive);
  const free = (1-effort)*(1-Math.max(state.cheek,state.boost));
  if (free <= 0) return;
  const rest = free*(1-motion);
  const weight = free*(1-.44*motion);

  // While the eyes hold a new target the brow follows. Let the lips
  // relax a moment later. Use the same fixation as the horizontal gaze.
  const check = Math.abs(glance(actor,time));
  const aim = glance(actor,time-.092);
  const follow = Math.abs(aim);
  const settle = Math.abs(glance(actor,time-.23));
  if (look && rest > 0) {
    // A quick glance interrupts eye contact. The neck follows with a
    // short delay. Fade the listening pose early as the car takes off.
    const target = eyeline[actor as keyof typeof eyeline];
    const attention = rest*(1-motion);
    const yaw = (.097*target+.042*aim)*attention;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    look.set(c*look.x-s*look.y, s*look.x+c*look.y,
      look.z+.001*target*attention*(1-.67*check), look.w);
  }
  const pitch = pose.pitch - .016*follow + .012*settle;
  bearing.z += rest*pitch;
  bearing.w += rest*pose.roll*(1-.32*settle);
  bearing.y += rest*(pose.gaze+pitch*6.) + weight*(.35*check-.26*settle);
  bearing.x += weight*(pose.side-bearing.x*.73-.12*aim);

  // Ren's half-smile breaks quickly, Daichi holds a wider grin. Time
  // the cheeks and jaw separately. Vary successive takes using the
  // absolute race clock so a rewind always finds the same expression.
  const radio = actor === ACTORS.ren;
  let grin = 0, cheek = 0, laugh = 0;
  if (motion < 1 && (radio || actor === ACTORS.daichi)) {
    const period = radio ? 6.7 : 5.3;
    const take = Math.floor(time/period);
    const pace = Math.sin(take*2.47);
    const t = (time-period*take)*(1+.22*pace);
    const strength = (1-motion)*(1-.32*pace*pace);
    grin = strength*(radio ? pulse(t,.07,.63,.96,1.77) : pulse(t,.17,.92,1.26,2.16));
    cheek = strength*(radio ? pulse(t,.18,.78,1.09,1.96) : pulse(t,.28,.99,1.39,2.54));
    laugh = strength*(radio ? pulse(t,.40,.76,.86,1.30) : pulse(t,.56,1.0,1.28,1.93));
    // One corner leads the smile. As the other cheek catches up the
    // face levels, but the jaw still has room to drop on the laugh.
    bearing.x += free*(radio ? -.20 : .15)*(grin-.71*cheek);
    bearing.z += free*(.014*cheek-.037*laugh);
  }

  // Keep some of the breathing and attention changes in the cheeks
  // and brows. Mei and Rei listen with their lips just apart, pressing
  // them together as they breathe out. Aki smiles with her lips closed.
  const listen = actor === ACTORS.mei ? pulse(breath,.01,.13,.21,.39) : pulse(breath,.32,.50,.56,.74);
  const opening = pose.jaw*(1-motion)*listen;
  const exhale = pulse(breath,.61,.78,.83,.99);
  face.x = blend(face.x,pose.focus*(1-.56*grin)+.14*follow,.86*weight);
  // Toru's sculpt has downturned corners. Keep just enough lift to
  // hold his boardroom expression level while his eyes move.
  face.y = actor === ACTORS.toru ? blend(face.y,pose.smile,free)
    : blend(face.y,pose.smile*(1-.28*motion-.16*check+.18*exhale)+(radio ? .39 : .47)*grin,(.85+.15*grin)*weight);
  face.z = blend(face.z,opening+.04*settle+(radio ? .56 : .68)*laugh,free);
  face.w = blend(face.w,pose.lift+.24*follow+.13*grin,.84*weight);
  accents.x = blend(accents.x,.72*pose.smile+.52*cheek+.07*settle+.06*exhale,.86*weight);
  accents.y = blend(accents.y,.47*pose.focus+.19*follow,.88*weight);
  // Reserve the full nasal flare for exertion. Otherwise even a quiet
  // breath widens the nostrils by over 3 mm on the fitted face.
  accents.z *= 1-weight*(.69-.31*cheek);
  accents.w = blend(accents.w,pose.purse*(1-.9*grin)+.07*check,.86*weight);
}

/** When supplied, look is the fresh result of lookIntoBend for this
 * sample. The idle eyeline adjusts that pose without changing its blink. */
export function reactDriver(state: DriverReactions, slot: number, steer: number, speed: number,
  braking: boolean, boosting: boolean, time: number, actor = -1, look?: THREE.Vector4) {
  // Discrete pedal changes have an attack and a slightly longer release.
  // Repeated passes at one instant leave the expression exactly alone.
  // Start a new take on a seek, with no carry-over from the previous shot.
  const dt = time - state.time;
  const reset = !Number.isFinite(dt) || dt < 0 || dt > .45;
  const damp = (v: number, on: boolean, attack: number, decay: number) => reset ? Number(on)
    : THREE.MathUtils.damp(v,Number(on),on ? attack : decay,dt);
  state.brake = damp(state.brake,braking,10,5);
  state.boost = damp(state.boost,boosting,10,5);
  // Let the eye area catch up with the smile, then relax more slowly
  // than the mouth. A pedal change is felt first at the brow.
  state.cheek = damp(state.cheek,boosting,5.6,3.8);
  state.brow = damp(state.brow,braking,17,6.2);
  state.time = time;

  const seed = phase(slot * .618034);
  const inMotion = ramp(Math.abs(speed),.8,10);
  const turn = Math.tanh(4 * steer) * inMotion;
  const strain = Math.abs(turn);
  const brakingLoad = inMotion * state.brake;
  // Small changes of pace keep successive breaths from lining up with
  // the same blinks. The guest rig keeps the original Blender timing.
  const clock = actor < 0 ? time : time + .21*(1-inMotion)*Math.sin(.73*time+slot);
  const tick = phase(clock / (5.91 + 1.54*seed) + .629*slot);
  const notice = pulse(tick,.034,.099,.123,.208) * (1-.93*Math.min(1,strain+brakingLoad));
  const ease = pulse(tick,.17,.29,.393,.573);
  const breath = phase(clock / (3.57 + .66*seed) + .376*slot);
  const intake = pulse(breath,.501,.705,.771,.984);
  const release = pulse(breath,.646,.764,.801,.975);
  const effort = Math.min(1,.74*strain + .65*brakingLoad);
  const focus = Math.min(1,.16 + .23*inMotion + .64*effort + .075*Math.sin(5.61*time+slot)
    + .085*seed) * (1-.66*state.boost) * (1-.49*notice);
  const smile = Math.min(1,(.092 + .34*ease + .075*seed)*(1-.74*inMotion)
    + state.boost*(.85-.22*seed)) * (1-.61*effort);
  // The jaw hangs open briefly on a relieved smile. Give the teeth
  // time to show, then let the mouth settle as the driver concentrates.
  const relieved = state.cheek * (.66-.18*seed) * (1-.87*effort);
  const inhale = Math.min(1,.055+.74*intake+.09*smile+relieved) * (1-.92*focus) * (1-.17*smile);
  const lift = (.64*notice + .14*release + .21*state.boost) * (1-.81*effort);
  state.face.set(focus,smile,inhale,lift);

  // The cheek rises after the corner of the mouth. The nose leads
  // the intake and the lips narrow on the exhale, never during a grin.
  const mask = Math.min(1,.84*state.cheek+.43*pulse(tick,.19,.32,.44,.59)*(1-.64*inMotion));
  const cheek = mask*(1-.58*effort);
  const pinch = Math.min(1,.86*inMotion*state.brow+.49*strain+.39*notice);
  const flare = Math.min(1,.81*pulse(breath,.435,.60,.692,.84)+.33*effort+.37*cheek);
  const purse = pulse(breath,.79,.921,.947,1.)*(1-.89*smile)*(1-.82*focus);
  state.accents.set(cheek,pinch,flare,purse);

  // The window-side brow and the smile reach their peaks at slightly
  // different times. The head dips on the brake and leans into the bend.
  const lead = Math.sin(slot*2.11+1.44);
  const side = .21*lead + .19*Math.sin(time*2.02+slot) + .13*turn;
  const gaze = .18*Math.sin(time*1.84+slot) - .50*release + .38*notice - .32*brakingLoad;
  const pitch = .039*brakingLoad + .012*focus - .018*notice - .014*intake
    + .008*Math.sin(1.73*time+slot);
  const roll = -.046*turn + .026*smile*lead + .008*Math.sin(1.42*time+slot);
  state.bearing.set(side,gaze,pitch,roll);
  if (actor >= 0) playPortrait(state,actor,time,inMotion,effort,breath,look);

  // The clavicles rise first. The shoulders brace against the belt
  // on the brake and settle back into the seat under acceleration.
  // Distances are in seat metres. Keep these changes on the same
  // clock as the nostrils, exhale and the movement of the mouth.
  const ribs = (intake - .33 * release) * (1 - .49 * effort);
  state.chest.set(-.007 * turn, .0039 * ribs + .0015 * brakingLoad,
    .0047 * ribs + .011 * brakingLoad - .004 * inMotion * state.boost);

  // A short lag at the free ends, measured relative to the head.
  // There is no persistent wind inside the closed cabin.
  const turnTarget = .0055*turn - .024*state.bearing.w;
  const nodTarget = .061*state.bearing.z;
  if (reset) state.trailing.set(turnTarget,nodTarget);
  const lag = reset ? 0 : Math.exp(-9*dt);
  state.sway.set(
    THREE.MathUtils.clamp((state.trailing.x-turnTarget)*lag,-.0032,.0032),
    THREE.MathUtils.clamp((state.trailing.y-nodTarget)*lag,-.0022,.0022));
  state.trailing.set(turnTarget+state.sway.x,nodTarget+state.sway.y);
}

export function bindReactions(shader: THREE.WebGLProgramParametersWithUniforms, state: DriverReactions) {
  const sheet = expressionStudy();
  const accents = expressionAccents();
  shader.uniforms.soraAccents = { value: state.accents };
  shader.uniforms.soraActionSheet = { value: accents.map };
  shader.uniforms.soraActionReady = accents.loaded;
  shader.uniforms.soraFaceKeys = { value: state.face };
  shader.uniforms.soraBearing = { value: state.bearing };
  shader.uniforms.soraChest = { value: state.chest };
  shader.uniforms.soraMuscles = { value: sheet.map };
  shader.uniforms.soraMusclesReady = sheet.loaded;
  shader.vertexShader = 'uniform sampler2D soraMuscles, soraActionSheet;\nuniform vec2 soraSway;\nuniform vec3 soraChest;\n' + shader.vertexShader;
}

export const EXPRESSION = /* glsl */ `
  uniform vec4 soraFaceKeys, soraBearing, soraAccents;
  uniform float soraMusclesReady, soraActionReady;
  varying vec3 soraShift;

  vec4 faceKeys(float x) {
    float side = soraBearing.x * clamp(x / 22.,-1.,1.);
    return min(vec4(1.),soraFaceKeys * vec4(1.-.36*side,1.+side,1.,1.-side)) * soraMusclesReady;
  }
  vec4 actionKeys(float x) {
    float bias = soraBearing.x * clamp(x / 27.,-1.,1.);
    return min(vec4(1.),soraAccents * vec4(1.+.69*bias,1.-.61*bias,1.+.32*bias,1.))
      * soraActionReady * soraMusclesReady;
  }
  // Raise the outer lower lid with the cheek, separately from a blink.
  float cheekSquint() {
    vec4 detail = actionKeys(0.);
    return .205*soraFaceKeys.y + .116*soraFaceKeys.x
      + (.105*detail.x+.053*detail.y-.091*soraFaceKeys.y*soraActionReady*soraMusclesReady);
  }
  vec3 tiltHead(vec3 v) {
    vec2 angle = soraBearing.zw;
    vec2 c = 1.-.5*angle*angle;
    v.yz = mat2(c.x,angle.x,-angle.x,c.x) * v.yz;
    v.xy = mat2(c.y,angle.y,-angle.y,c.y) * v.xy;
    return v;
  }
`;

/** The Blender keys use the unposed head. The follicles share the brow
 * key. The recessed teeth remain fixed to the skull through every pose. */
export const MOVE_FACE = /* glsl */ `
  soraShift = vec3(0.);
  bool follicle = soraFibre.w > 4.5 && soraFibre.w < 5.5;
  if (soraMusclesReady > .5 && (soraSculptSkin || follicle)
      && abs(mm.x)<79. && mm.y> -51. && mm.y<138.
      && soraPart.z>-.194 && soraPart.z<-.07) {
    vec4 control = faceKeys(mm.x);
    vec2 point = (mm*2. + vec2(160.5,104.5)) / vec2(640.,768.);
    vec3 force = textureLod(soraMuscles,point,0.).rgb * 255. - 128.;
    vec3 grin = textureLod(soraMuscles,point+vec2(.5,0.),0.).rgb * 255. - 128.;
    vec3 jaw = textureLod(soraMuscles,point+vec2(0.,.5),0.).rgb * 255. - 128.;
    vec3 lift = textureLod(soraMuscles,point+vec2(.5,.5),0.).rgb * 255. - 128.;
    // Preserve the soft arc beneath the philtrum as the corners lift.
    grin.y += 16.*exp(-.017*mm.x*mm.x-.006*(mm.y-73.)*(mm.y-73.));
    vec3 action = force*control.x + grin*control.y + jaw*control.z + lift*control.w;
    // Four more shape keys, 32 steps/mm. Use the same rest point as
    // Iki, with the tear duct and the attachment of each lid pinned.
    if (soraActionReady > .5) {
      vec4 keys = actionKeys(mm.x);
      vec3 cheek = textureLod(soraActionSheet,point,0.).rgb;
      vec3 brow = textureLod(soraActionSheet,point+vec2(.5,0.),0.).rgb;
      vec3 nose = textureLod(soraActionSheet,point+vec2(0.,.5),0.).rgb;
      vec3 lips = textureLod(soraActionSheet,point+vec2(.5,.5),0.).rgb;
      mat4x3 accents = mat4x3(cheek,brow,nose,lips);
      action += .5*(255.*(accents*keys)-128.*dot(keys,vec4(1.)));
    }
    // The scan was captured with the lips apart. Bring both margins
    // into contact at rest, accounting for the pressure already applied
    // by the concentration key. Coordinates are measured in mm on the
    // unposed scan, before the seat compensates for the torso scale.
    if (soraActor >= 0. && soraSculptSkin && abs(mm.y-73.)<8. && abs(mm.x)<21.2) {
      float x = abs(mm.x);
      // The scan still has 1.2 mm of daylight at 19.7 mm. Only the
      // final 1.4 mm of the opening pinches out, slightly sooner on
      // the left. Tapering early leaves a triangular gap at each end.
      float run = x-.09*sign(mm.x);
      float corner = smoothstep(19.58,21.06,run);
      float h = mm.y - (72.74+seatedLip(mm.x));
      float gap = .94+.20*smoothstep(1.,9.,x)-.40*smoothstep(10.,15.,x)
        + .38*smoothstep(15.,19.,x)+.13*smoothstep(17.,19.5,x);
      float stretch = 1.+soraSeatFrame.w*(1./.83-1.);
      float pressure = .73*control.x*(1.-smoothstep(11.,21.,x));
      float closeBy = gap*stretch-.10+.19*smoothstep(0.,.06,control.z)-pressure;
      float margin = (1.-corner)*(1.-smoothstep(1.,6.,abs(h)));
      // The corners stay pinched as the lip rolls change volume.
      // Stop easing the two edges apart before the commissure.
      float roll = smoothstep(.06,.57,control.z+.18*control.y);
      action.z += (1.-corner)*smoothstep(0.,.96,abs(h))*
        (1.-smoothstep(1.2,5.8,abs(h)))*(5.4*roll-3.6*control.x);
      // Hold the corner as the jaw drops. Ease the centre of both lips
      // over the incisors so the smile rolls through the philtrum.
      float release = smoothstep(.08,.52,control.z)*(1.-smoothstep(12.,20.,x));
      float bow = exp(-.051*mm.x*mm.x-.026*h*h);
      action.y += 9.6*control.y*bow*(1.-smoothstep(6.,8.,abs(mm.y-73.)));
      action.y += 16.*closeBy*(smoothstep(-.23,.23,h)-.43)*margin*(1.-release);
    }
    soraShift = action * (.0000625 * smoothstep(-.194,-.147,soraPart.z));
    transformed += soraShift;
  }
`;

// The recessed mesh is attached to the skull. All distances below are
// millimetres in the undeformed scan, even as the lips move past it.
export const MOUTH_RETURN = /* glsl */ `
  vec2 at = vec2(soraPart.x+.3528,1.0858-soraPart.y)*1000.;
  float span = abs(at.x);
  float aa = clamp(fwidth(at.y),.13,1.4);
  #ifdef SORA_SEATED_CAST
  if (soraActor >= 0.) {
    float pixel = clamp(max(fwidth(at.x),fwidth(at.y)),.045,1.4);
    float detail = 1.-smoothstep(.15,.84,pixel);
    // Light reaches the back of the mouth through the moving aperture.
    // The lip blocks the top of each tooth even with the jaw lowered.
    vec4 face = faceKeys(at.x);
    vec4 muscle = actionKeys(at.x);
    float top = 72.02-1.58*face.y-1.06*muscle.x-.62*face.z;
    top -= .008*span*span*face.y+.11*cos(.49*at.x);
    float reach = at.y-top;
    float opening = smoothstep(.06,.48,face.z+.19*face.y);
    float arch = 1.-smoothstep(4.,17.,span);
    float floorY = at.y-74.65-2.3*face.z+.017*span*span;
    float tongue = exp(-.56*floorY*floorY)*arch*opening;
    float bounce = smoothstep(.2,3.9,reach)*(.46+.54*arch);
    vec3 recess = vec3(.012,.002,.0017) + bounce*vec3(.035,.005,.004)
      + tongue*vec3(.057,.012,.009);
    recess *= .44+.56*opening;
    // Light returns from the folded cheek where the lips meet.
    recess += vec3(.056,.014,.010)*smoothstep(14.,21.,span)*(.85-.34*opening);

    if (soraFibre.w < -1.5) {
      // Here the hair-direction attribute carries the turned normal
      // of the enamel. UVs measure the crown from side to side and
      // the distance in millimetres above its bevelled incisal edge.
      float lateral = step(2.5,-soraFibre.w);
      float u = soraComb.x;
      float distanceToTip = soraComb.y;
      float root = smoothstep(.72,4.8,distanceToTip);
      float joint = smoothstep(0.,.29+.09*pixel,1.-abs(u));
      float through = smoothstep(.035,.43,face.z)*soraMusclesReady;
      float penumbra = smoothstep(-.36,1.78+.58*lateral,reach);
      float shade = (.078+.922*penumbra)*(.25+.75*arch)*(.26+.74*through);
      float rim = exp(-3.2*abs(distanceToTip-.23));
      float seed = soraActor*1.73+sign(at.x)*1.21+2.58*lateral;
      float ridge = .035*sin(8.4*u+seed)+.023*sin(16.5*u+.72*seed);
      vec3 axis = tiltHead(vec3(soraLook.x,0.,-soraLook.y));
      vec3 crown = normalize(tangent+axis*ridge*detail);
      float lit = clamp(.62+.41*dot(crown,normalize(vec3(-.38,.57,.81))),.36,1.);
      float facing = max(0.,dot(sight,crown));
      float contact = mix(.64+.36*joint,.97,1.-detail);
      vec3 ivory = mix(vec3(.303,.251,.199),vec3(.209,.194,.173),rim);
      ivory *= mix(vec3(1.),vec3(.86,.76,.63),root);
      ivory *= (.93+.045*sin(seed)+ridge*detail)*(1.-.19*lateral);
      float gleam = max(0.,dot(crown,halfDir));
      float shine = (.032*pow(gleam,14.)+.094*detail*pow(gleam,92.))*joint;
      vec3 enamel = ivory*lit*contact*(.69+.31*facing)
        + vec3(1.,.98,.94)*(shine+.019*rim*joint);
      float visible = opening*smoothstep(-.34,.26,reach+.22);
      recess = mix(recess,.28*recess+enamel*shade,visible);
    }
    gl_FragColor.rgb = recess*(.36+.49*incident)/soraEnamel.x;
  } else
  #endif
  {
    // Guest drivers retain their original shorter row.
    float tooth = span < 8.42 ? span/8.42 : 1.+(span-8.42)/6.39;
    float roundEdge = abs(fract(tooth)-.5)*2.;
    float edge = 73.04 - .0058*at.x*at.x - .52*pow(roundEdge,4.) + .13*sign(at.x);
    float visible = (1.-smoothstep(edge-aa,edge+aa,at.y)) * (1.-smoothstep(9.,17.,span));
    visible *= smoothstep(.12,.57,soraFaceKeys.z+.32*soraFaceKeys.y) * soraMusclesReady;
    float ridge = (.47+.53*smoothstep(.0,.29,1.-roundEdge))*smoothstep(69.4,72.8,at.y);
    float rim = exp(-2.65*(at.y-edge+.37)*(at.y-edge+.37));
    vec3 enamel = vec3(.212,.155,.122)*ridge*(.93+.24*rim);
    float floorLight = smoothstep(72.62,75.38,at.y)*(1.-smoothstep(12.,19.,span));
    vec3 recess = vec3(.024,.004,.003)+vec3(.061,.009,.007)*floorLight;
    enamel *= .83+.17*ridge;
    gl_FragColor.rgb = (recess + enamel*visible)*(.36+.49*incident)/soraEnamel.x;
  }
`;
