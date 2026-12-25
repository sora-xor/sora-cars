import { arches } from './driver-brows';
import * as THREE from 'three';
import { ACTORS } from '../driver-actors';
import { driverRegistration } from './driver-finish';
import { castLocks, castPlanes, castPortraits, castSculpt, castShade, seatedSculpt, streetPortraits } from './street-portraits';

// Mid-pupil x/y, separation, distance to lip seam (pixels), then eye
// width, height, lateral canthus rise (mm) and beard shadow. The shoulders
// and lighting are independent of the colour grade of the dialogue art.
export const likeness = {
  [ACTORS.aki]:    [227.5, 193.5, 136, 147, 1.23, 1.38,  .57, 0],
  [ACTORS.ren]:    [673,   186,   136, 155, 1.13, 1.21,  .76, .12],
  [ACTORS.mei]:    [1111,  192,   136, 146, 1.19, 1.26, -.06, 0],
  [ACTORS.daichi]: [1556,  171,   136, 156, 1.04, 1.11,  .29, .63],
  [ACTORS.yui]:    [228,   631,   136, 159, 1.17, 1.19, 1.07, 0],
  [ACTORS.jun]:    [666,   627,   134, 157, 1.08, 1.02, -.36, .19],
  [ACTORS.rei]:    [1109,  627,   136, 155, 1.14, 1.29, -.21, 0],
  [ACTORS.toru]:   [1557,  618,   136, 160, 1.07,  .96,  .93, .52],
} as const;

// Width across the jacket and neck relative to the seated scan, then
// opening of the upper lid at rest (fraction of a full blink).
export const build = {
  [ACTORS.aki]:    [.876, .75, .084],
  [ACTORS.ren]:    [.948, .88, .079],
  [ACTORS.mei]:    [.855, .72, .065],
  [ACTORS.daichi]: [1.01, .97, .042],
  [ACTORS.yui]:    [.887, .76, .067],
  [ACTORS.jun]:    [.924, .83, .036],
  [ACTORS.rei]:    [.867, .74, .079],
  [ACTORS.toru]:   [.987, .93, .025],
} as const;

// Radius of the lower margin at the pupil (extra drop in mm), arch
// of the upper lid in mm, height of its fold and depth of the crease.
// The last two values belong to the fold, independent of eye size.
export const eyelids = {
  [ACTORS.aki]:    [.68,  .32, 1.54, .68],
  [ACTORS.ren]:    [.45, -.34, 1.26, .83],
  [ACTORS.mei]:    [.61,  .12, 1.76, .71],
  [ACTORS.daichi]: [.38, -.36, 1.41, .96],
  [ACTORS.yui]:    [.44, -.61, 1.06, .67],
  [ACTORS.jun]:    [.34, -.54,  .89, .62],
  [ACTORS.rei]:    [.55,  .43, 1.89, .88],
  [ACTORS.toru]:   [.33, -.18, 1.13, .98],
} as const;

type Sheet = ReturnType<typeof streetPortraits>;

/** Swap the portrait and sculpt in place as the grid changes. A single
 * light field covers the named cast. Keep the readiness flags on the
 * active sheets when a replay cut overtakes an asynchronous load. */
export class DriverLikeness {
  readonly actor = { value: -1 };
  readonly index: { value: number };
  readonly eyes = { value: new THREE.Vector4(1,1,0,0) };
  readonly lids = { value: new THREE.Vector4(0,0,1.4,1) };
  readonly frame = { value: new THREE.Vector3(1,1,0) };
  readonly brow = { value: new THREE.Vector4() };
  readonly registration = { value: new THREE.Vector4() };
  portrait?: Sheet;
  sculpt?: Sheet;
  shade?: Sheet;
  locks?: Sheet;
  planes?: Sheet;

  constructor(private readonly slot: number) {
    this.index = { value: slot };
    this.registration.value.fromArray(driverRegistration(slot));
  }

  select(id: number) {
    if (this.actor.value === id) return false;
    const role = likeness[id as keyof typeof likeness];
    this.actor.value = role ? id : -1;
    this.index.value = role ? id : this.slot;
    this.portrait = role ? castPortraits() : streetPortraits();
    this.sculpt = role ? castSculpt() : seatedSculpt();
    this.shade = role ? castShade() : undefined;
    this.locks = role ? castLocks() : undefined;
    this.planes = role ? castPlanes() : undefined;
    if (role) {
      const [x,y,span,mouth,width,height,rise,shadow] = role;
      this.registration.value.set(x,y,span/.06304,mouth/.0728);
      this.frame.value.fromArray(build[id as keyof typeof build]);
      this.brow.value.fromArray(arches[id as keyof typeof arches]);
      this.eyes.value.set(width,height,rise,shadow);
      this.lids.value.fromArray(eyelids[id as keyof typeof eyelids]);
    } else {
      this.registration.value.fromArray(driverRegistration(this.slot));
      this.frame.value.set(1,1,0);
      this.brow.value.set(0,0,0,0);
      this.eyes.value.set(1,1,0,0);
      this.lids.value.set(0,0,1.4,1);
    }
    return true;
  }

  bindLocks(shader: THREE.WebGLProgramParametersWithUniforms) {
    const seat = this;
    shader.uniforms.soraLockSheet = { get value() { return seat.locks?.map ?? null; } };
    shader.uniforms.soraLockReady = { get value() { return seat.locks?.loaded.value ?? 0; } };
  }

  bind(shader: THREE.WebGLProgramParametersWithUniforms, skin: boolean) {
    const seat = this, u = shader.uniforms;
    this.sculpt ??= seatedSculpt();
    u.soraActor = this.actor;
    u.soraFit = this.frame;
    u.soraArch = this.brow;
    u.soraFeatures = this.eyes;
    u.soraLidArc = this.lids;
    u.soraSlot = this.index;
    u.soraSculptSlot = { get value() { return Math.abs(seat.index.value) % 8; } };
    u.soraSculpt = { get value() { return seat.sculpt!.map; } };
    u.soraSculptReady = { get value() { return seat.sculpt!.loaded.value; } };
    if (skin) {
      this.portrait ??= streetPortraits();
      u.soraCast = this.registration;
      u.soraCastSheet = { get value() { return seat.portrait!.map; } };
      u.soraCastReady = { get value() { return seat.portrait!.loaded.value; } };
      u.soraShadeSheet = { get value() { return seat.shade?.map ?? null; } };
      u.soraShadeReady = { get value() { return seat.actor.value < 0 ? 0 : seat.shade?.loaded.value ?? 0; } };
      u.soraPlanes = { get value() { return seat.planes?.map ?? null; } };
      u.soraPlanesReady = { get value() { return seat.planes?.loaded.value ?? 0; } };
    }
  }
}

export const EYE_FIT = /* glsl */ `
  // The globe, the moving folds and the socket meet at two narrow
  // corners. The same tissue must give the same return on all three.
  vec3 lidIrradiance(float night, vec3 street) {
    return .222*mix(vec3(.98,.97,1.04),vec3(.28,.35,.57),night) + .33*street + .024;
  }
  vec3 canthusTint(float x, float seed) {
    vec3 temple = vec3(.491,.249,.196);
    vec3 duct = vec3(.552,.251,.205);
    return mix(temple,duct,step(x,0.))*(1.-.14*seed);
  }

  uniform vec4 soraLidArc;
  // The two edges of the scanned eye, in mm. Keep in sync with
  // art/suiren/build.py. X increases from tear duct to temple.
  vec2 eyeEdges(float x) {
    float u = clamp((x-1.)/11.,-1.06,1.06);
    return vec2(6.196+u*(.648+u*(-3.108+u*(-1.753+u*(-1.721+u*2.103)))),
               -2.125+u*(-.324+u*(-.47+u*(1.526+u*2.154))));
  }
  // Use the same continuous displacement on both moving edges. The
  // upper arch peaks nearer the nose, the lower one nearer the temple.
  // Both taper to zero at the canthi. Preserve the pupil in eye space.
  float lidOffset(vec2 p) {
    float u = (p.x-1.)/11.;
    float span = max(0.,1.-u*u);
    float height = mix(-soraLidArc.x*(1.+.69*u),soraLidArc.y-.94*u,smoothstep(-2.,5.8,p.y));
    return height*span*span*(1.-smoothstep(7.,15.,abs(p.y)));
  }
`;

// Mould the socket, globe, fold and lashes together AFTER lid travel. The
// moving surfaces still meet when the eyes are shut. Feather into the malar
// pad and temple, leaving the bridge, hairline and jaw undisturbed.
export const CAST_ORBIT = /* glsl */ `
  if (soraActor >= 0. && soraPart.z > -.171 && abs(mm.y) < 29.) {
    float hinge = abs(mm.x) - 31.52;
    float influence = (1.-smoothstep(13.,27.,abs(hinge)))
      * (1.-smoothstep(8.,28.,abs(mm.y))) * smoothstep(-.171,-.142,soraPart.z);
    float movedY = -mm.y + 1000.*(transformed.y-restHeight);
    float contour = lidOffset(vec2(abs(mm.x-.03)-31.52,movedY));
    vec2 shift = vec2(sign(mm.x)*hinge*(soraFeatures.x-1.),
      movedY*(soraFeatures.y-1.) + soraFeatures.z*hinge/12. + contour);
    transformed.xy += shift*.001*influence*soraSeatFrame.w;
  }
`;
