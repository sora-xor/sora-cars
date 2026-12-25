import * as THREE from 'three';
import type { Tint } from '../../car-builds';
import type { CarModel } from '../car';
import { BODY_SPECS } from '../period-cars/bodies';
import { curve } from '../period-cars/shapes';
import { DASH_TRIM, TINT } from '../period-cars/trim';
import type { RealFrame } from './frame';
import type { createWetLights } from './wet-lights';
import { WINDSCREENS } from './wipers';

type Mount = NonNullable<CarModel['cockpit']>;
type Sources = ReturnType<typeof createWetLights>['uniforms'];
// Match the argument order used in the window shader below.
const smoothstep = (low: number, high: number, x: number) => THREE.MathUtils.smoothstep(x,low,high);

// Two headlights, two tail lamps, one bank of shop fronts on each side.
// Sum flux and the first spatial moment instead of switching abruptly to
// another light when two approaching rivals trade places.
const CHANNELS = 6;
export function createCabinLight() {
  const centres = Array.from({ length: CHANNELS }, () => new THREE.Vector4());
  const colours = Array.from({ length: CHANNELS }, () => new THREE.Vector3());
  const owner = new THREE.Vector4(0,0,0,0);
  const sill = new THREE.Vector4(), roof = new THREE.Vector4(), seat = new THREE.Vector4();
  const deck = new THREE.Vector4(), cluster = new THREE.Vector4(), dial = new THREE.Color();
  const hub = new THREE.Vector4(0,0,0,0), axis = new THREE.Vector3();
  const hands = Array.from({ length: 4 }, () => new THREE.Vector3());
  let lastBody: Mount['body'] | undefined;
  const uniforms = {
    cabinOwner: { value: owner }, cabinSource: { value: centres }, cabinFlux: { value: colours },
    cabinSill: { value: sill }, cabinRoof: { value: roof }, cabinSeat: { value: seat },
    cabinDeck: { value: deck }, cabinCluster: { value: cluster }, cabinDial: { value: dial },
    cabinHub: { value: hub }, cabinAxis: { value: axis }, cabinHands: { value: hands },
  };
  const inverse = new THREE.Matrix4(), toBody = new THREE.Matrix3();
  const local = new THREE.Vector3(), centre = new THREE.Vector3(), aim = new THREE.Vector3();
  const side = new THREE.Vector3(), delta = new THREE.Vector3(), sample = new THREE.Vector3();
  const blocker = new THREE.Vector3(), blocked = new THREE.Vector3();
  const red = new THREE.Vector3(1,.041,.017), cool = new THREE.Vector3(.51,.74,1), warm = new THREE.Vector3(1,.48,.23);

  function fit(body: Mount['body']) {
    const screen = WINDSCREENS[body];
    const spec = body === 'hachiroku' ? undefined : BODY_SPECS[body];
    const shape = spec?.cabin;
    sill.set(screen.edges.y,screen.sheet.x,screen.sheet.y,shape?.tail ?? -1.72);
    roof.set(screen.edges.z,screen.sheet.x + screen.sheet.z*screen.edges.x,
      shape?.roofFront ?? .177,shape?.roofRear ?? -.95);
    if (spec) {
      const belt = curve(spec.belt);
      deck.set(curve(spec.deck)(sill.w),spec.cabin.quarter,belt(sill.z)+.036,belt(sill.w)+.036);
      dial.setHex(DASH_TRIM[spec.id].light);
    } else {
      deck.set(.91,-1.12,.83,.894);
      dial.setRGB(.077,.92,.655);
    }
    seat.z = shape?.bPillar ?? -.37;
    lastBody = body;
  }

  function add(index: number, source: THREE.Vector3, light: THREE.Vector3 | THREE.Vector4, gain: number) {
    if (!(gain > .0001)) return;
    const c = centres[index]!, flux = colours[index]!;
    c.x += gain * source.x; c.y += gain * source.y; c.z += gain * source.z;
    c.w += gain;
    flux.x += gain * light.x; flux.y += gain * light.y; flux.z += gain * light.z;
  }

  // Trace from a measured bulb to the window. Test each bulb separately:
  // the outer lamp reappears first when a following car pulls out to pass.
  function transmission(frame: RealFrame, origin: THREE.Vector3, span: number) {
    let open = 1;
    for (let i = 0; i < frame.cars.length; ++i) {
      const car = frame.cars[i];
      if (!car?.visible || i === frame.playerSlot) continue;
      blocker.set(0,.68,0).applyQuaternion(car.quaternion).add(car.position).applyMatrix4(inverse).sub(origin);
      const travel = blocker.dot(delta) / span;
      if (travel < .2 || travel >= span) continue;
      blocked.copy(blocker).addScaledVector(delta, -travel / span);
      const cover = (1 - smoothstep(.54,1.05,Math.abs(blocked.y))) *
        (1 - smoothstep(.62,1.15,Math.hypot(blocked.x,blocked.z)));
      open *= 1 - cover * smoothstep(.2,1.5,travel);
    }
    return open;
  }

  function update(frame: RealFrame, mount: Mount | undefined, lights: Sources, tubes: THREE.Vector4[], walls: THREE.Vector4[]) {
    owner.w = 0;
    hub.w = 0;
    const car = frame.cars[frame.playerSlot];
    if (frame.view !== 'cockpit' || !car?.visible || !mount) return;
    if (lastBody !== mount.body) fit(mount.body);
    const tint: Tint = car.userData.build?.tint ?? 'stock';
    const glass = (1 - TINT[tint][0]) / (1 - TINT.stock[0]);
    // The steelwork and its windows move with the suspension. The lights
    // come from the unsprung group and include their own suspension drops.
    // The cars are world children. matrixWorld can still hold the last
    // frame's transform until the renderer starts drawing.
    local.set(0,mount.drop,0).applyQuaternion(car.quaternion).add(car.position);
    owner.set(local.x,local.y,local.z,glass);
    // A tapered shadow from either wrist to the padded grip. Project
    // onto the actual plane of the wheel, not a vertical circle.
    if (mount.grip) {
      axis.copy(mount.grip.axis);
      hub.set(mount.hub.x,mount.hub.y,mount.hub.z,.155);
      for (let i = 0; i < 4; i += 2) {
        const wrist = hands[i]!.copy(i ? mount.grip.right : mount.grip.left);
        const palm = hands[i+1]!.subVectors(wrist,mount.hub);
        palm.addScaledVector(axis,-axis.dot(palm)).setLength(hub.w).add(mount.hub);
        wrist.lerp(palm,.15);
        palm.addScaledVector(axis,.015);
      }
    }
    inverse.makeRotationFromQuaternion(car.quaternion).setPosition(local).invert();
    toBody.setFromMatrix4(inverse);
    seat.set(-mount.hub.x,mount.hub.z - .65,seat.z,Math.max(frame.wetness, frame.rain));
    if (mount.body === 'hachiroku') cluster.set(-.3644,.791,.563,frame.night);
    else cluster.set(mount.hub.x,mount.hub.y+.056,mount.hub.z+.143,frame.night);
    for (let i = 0; i < CHANNELS; ++i) { centres[i]!.set(0,0,0,0); colours[i]!.set(0,0,0); }

    for (let kind = 0; kind < 2; ++kind) {
      const head = kind === 0;
      const count = head ? lights.wetPairCount.value : lights.wetTailCount.value;
      for (let i = 0; i < count; ++i) {
        const p = (head ? lights.wetCentre : lights.wetTailCentre).value[i]!;
        const a = (head ? lights.wetAxis : lights.wetTailAxis).value[i]!;
        const s = (head ? lights.wetSide : lights.wetTailSide).value[i]!;
        const bulb = lights.wetBulb.value[i]!;
        centre.set(p.x,p.y,p.z).applyMatrix4(inverse);
        aim.set(a.x,a.y,a.z).applyMatrix3(toBody);
        side.set(s.x,s.y,s.z).applyMatrix3(toBody);
        // Our own lights point out of the car. Reject rearward spill and
        // lamps too far away to contribute before doing any shadow tests.
        const along = -centre.dot(aim) + .96*aim.y;
        if (along <= 0 || along > 26) continue;
        for (let k = 0; k < 2; ++k) {
          sample.copy(centre).addScaledVector(side,k === 0 ? -p.w : p.w);
          delta.set(0,.96,0).sub(sample);
          const d = delta.length();
          const front = along / d;
          const cone = head ? smoothstep(.69,.98,front) : smoothstep(.15,.86,front);
          if (cone <= 0) continue;
          const open = transmission(frame,sample,d);
          // A dipped beam has a broad, softer return above the cutoff.
          const rise = delta.y / d - aim.y;
          const energy = head ? bulb.w * 54 * (1 - .86*smoothstep(.042,.235,rise))
            : a.w * 1.18 * (.3 + .7*frame.night);
          const gain = energy * cone * open * (1 - smoothstep(14,26,d)) / (18 + d*d);
          // Sort by the side of the receiving car. Two rivals on
          // opposite sides should never merge into a light dead ahead.
          const left = smoothstep(-.48,.48,sample.x);
          add(2*kind,sample,head ? bulb : red,gain * (1-left));
          add(2*kind+1,sample,head ? bulb : red,gain * left);
        }
      }
    }
    // Gather the same coloured sleeves and wall lamps used by the street
    // materials. Fade the overlap through the centre of a sweeping corner.
    function shop(p: THREE.Vector4, rgb: THREE.Vector4 | THREE.Vector3, watts: number) {
      if (watts <= 0) return;
      local.set(p.x,p.y,p.z).applyMatrix4(inverse);
      const d = local.lengthSq();
      if (d >= 625) return;
      const gain = watts * frame.night * (1 - smoothstep(140,625,d)) / (38 + d);
      const left = smoothstep(-2,2,local.x);
      add(4,local,rgb,gain * (1-left)); add(5,local,rgb,gain * left);
    }
    for (let i = 0; i+1 < tubes.length; i += 2) shop(tubes[i]!,tubes[i+1]!,tubes[i+1]!.w * 60);
    for (const p of walls) shop(p,p.w < 0 ? cool : warm,Math.abs(p.w)*6);
    for (let i = 0; i < CHANNELS; ++i) {
      const c = centres[i]!, power = c.w;
      if (power > 0) {
        c.multiplyScalar(1/power);
        colours[i]!.multiplyScalar(glass/(1 + .49*power));
      }
    }
  }
  return { uniforms, update };
}

export const cabinLightField = createCabinLight();

export const CABIN_LIGHT_GLSL = /* glsl */ `
  uniform vec4 cabinOwner, cabinSill, cabinRoof, cabinSeat, cabinDeck, cabinCluster;
  uniform vec3 cabinDial;
  uniform vec4 cabinSource[${CHANNELS}];
  uniform vec3 cabinFlux[${CHANNELS}];
  uniform vec4 cabinHub;
  uniform vec3 cabinAxis, cabinHands[4];
  vec3 cabinShine;
  float cabinVisibility;
  vec3 cabinBlock;

  // Solid angle of a soft blocker in the visible hemisphere. A surface
  // facing away from its own centre cannot shadow itself. Retain the
  // direction of missing light to mask specular highlights as well.
  void cabinCover(vec3 v, vec3 n, float radius) {
    float inv = inversesqrt(max(1.e-7,dot(v,v)));
    vec3 d = v*inv;
    float size = min(1.,radius*inv);
    float cover = size*size*smoothstep(-.18,.81,dot(d,n));
    cabinVisibility *= 1. - .68*cover;
    cabinBlock += d*cover;
  }

  void cabinContact(vec3 p, vec3 n) {
    cabinBlock = vec3(0.);
    cabinVisibility = 1.;
    vec3 rel = p - cabinHub.xyz;
    if (cabinHub.w <= .0 || dot(rel,rel) > .15) return;
    vec3 radial = rel - cabinAxis*dot(rel,cabinAxis);
    if (dot(radial,radial) > .0004) cabinCover(normalize(radial)*cabinHub.w - rel,n,.019);
    for (int i = 0; i < 4; i += 2) {
      vec3 v = cabinHands[i] - p;
      vec3 span = cabinHands[i+1] - cabinHands[i];
      float t = clamp(-dot(span,v)/max(.0001,dot(span,span)),.0,1.);
      cabinCover(v + span*t,n,.031+.009*t);
    }
  }

  float cabinAperture(vec3 dir) {
    return 1. - min(.94,1.55*max(.0,dot(dir,cabinBlock)));
  }

  // Intersect the ray with the four sloping panes, including the rake
  // of the windscreen and hatch. The sill and roof bound their openings.
  float paneTransmission(vec3 p, vec3 d, out float bounce) {
    vec3 base = vec3(cabinSill.yy,cabinDeck.x);
    vec3 slope = (cabinRoof.xzw - cabinSill.xzw) / (cabinRoof.y - base);
    vec3 extent = cabinSill.xzw + slope * (p.y - base);
    vec4 gap = vec4(extent.x - p.x,extent.x + p.x,extent.y - p.z,p.z - extent.z);
    vec4 speed = vec4(d.x,-d.x,d.z,-d.z) - d.y * vec4(slope.xxy,-slope.z);
    vec4 t = max(gap,vec4(0.)) / max(speed,vec4(.0001));
    t = mix(vec4(1e3),t,step(vec4(.0001),speed));
    float side = min(t.x,t.y), end = min(t.z,t.w);
    vec3 hit = p + min(side,end) * d;
    float flank = 1. - smoothstep(-.025,.025,side - end);
    float belt = mix(cabinDeck.z,cabinDeck.w,clamp((hit.z-cabinSill.z)/(cabinSill.w-cabinSill.z),0.,1.));
    float glass = mix(t.z < t.w ? cabinSill.y : cabinDeck.x,belt,flank);
    float open = smoothstep(-.082,.052,hit.y - glass)
               * smoothstep(-.04,.076,cabinRoof.y - hit.y);
    float jamb = smoothstep(.018,.148,abs(side - end));
    float pillar = smoothstep(.018,.125,abs(hit.z - cabinSeat.z));
    pillar *= smoothstep(-.032,.071,hit.z - cabinDeck.y);
    open *= jamb * mix(1.,pillar,flank);
    bounce = (.34 + .66*smoothstep(-.29,.062,hit.y-glass)) * (.74 + .26*jamb);
    // Each headrest casts a soft-edged shadow onto the hands and trim.
    if (d.z < -.015 && p.z > cabinSeat.y) {
      float travel = (p.z - cabinSeat.y) / -d.z;
      vec2 seat = p.xy + travel*d.xy;
      float width = .24 - .092*smoothstep(.85,1.,seat.y);
      float cover = 1. - smoothstep(width-.065,width+.074,abs(abs(seat.x) - cabinSeat.x));
      cover *= (1. - smoothstep(1.,1.13,seat.y)) * (1. - smoothstep(side-.1,side+.1,travel));
      open *= 1. - cover;
      bounce *= 1. - .72*cover;
    }
    return open;
  }

  vec3 cabinSpill(vec3 p, vec3 n, vec3 view) {
    vec3 sheen = reflect(-view,n);
    float grazing = 1. - clamp(dot(view,n),0.,1.);
    float fresnel = grazing * grazing * grazing;
    vec3 diffuse = vec3(0.);
    for (int i = 0; i < ${CHANNELS}; ++i) {
      if (cabinSource[i].w < .5) continue;
      vec3 d = normalize(cabinSource[i].xyz - p);
      float bounce;
      float open = paneTransmission(p,d,bounce);
      open *= cabinAperture(d);
      // The bulb itself is usually below the window line. Spray and
      // the road return a broader, dimmer source over the sill.
      float wrap = (.072 + .151*cabinSeat.w) * bounce;
      if (i == 2 || i == 3) wrap *= 1.6;
      float direct = max(.0,dot(n,d));
      float scatter = max(.0,.29 + .65*dot(n,d) + .21*n.y);
      vec3 flux = cabinFlux[i];
      diffuse += flux * (open * (.086 + .84*direct) + wrap*scatter);
      float glint = exp2(8.*min(.0,dot(d,sheen)-1.));
      // Preserve the narrow hot core as the image of a lamp crosses
      // a radius. The broader shoulder belongs to the wet street below.
      float core = glint*glint*glint*glint;
      float lobe = .21*core + .38*core*core + (.025+.19*glint)*fresnel;
      float veil = .005 + .096*glint + .07*core + (.031+.1*glint)*fresnel;
      cabinShine += flux * (open*lobe + wrap*veil) * (.24 + .76*scatter);
    }
    // Short throw from the illuminated dials. Confine it to the
    // instrument hood and the fingers curled around the steering rim.
    vec3 delta = cabinCluster.xyz - p;
    float falloff = cabinCluster.w * smoothstep(-.014,.064,delta.z)
                  / (1. + 42.*dot(delta,delta));
    vec3 dialDir = delta * inversesqrt(.001 + dot(delta,delta));
    vec3 light = cabinDial * falloff * cabinAperture(dialDir);
    float facing = max(.0,dot(n,dialDir));
    diffuse += light * (.079 + .74*facing);
    cabinShine += light * (.006 + .062*facing + .028*fresnel);
    cabinShine /= 1. + 2.2 * max(cabinShine.r,max(cabinShine.g,cabinShine.b));
    return diffuse;
  }
`;
