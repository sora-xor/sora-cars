import { Matrix4 } from 'three';

// Metres, X points from rump to muzzle. Joint order is shared with art/kasumi/rig.py.
export const SIKA_BONES = 23;
const TAU = Math.PI * 2;
const reach = (x: number) => Math.acos(Math.max(-1, Math.min(1, x)));

/** An absolute-time pose also works in the replay, pause and camera tools.
 * Four separate contact phases, with a planted hoof for 60% of a stride. */
export class SikaPose {
  readonly joints = Array.from({ length: SIKA_BONES }, () => new Matrix4());
  private readonly work = new Matrix4();

  private turn(i: number, parent: number, x: number, y: number, z: number, pitch: number, yaw: number) {
    const m = this.joints[i].makeRotationY(yaw).multiply(this.work.makeRotationZ(pitch)), e = m.elements;
    m.setPosition(x - x*e[0] - y*e[4] - z*e[8], y - x*e[1] - y*e[5] - z*e[9], z - x*e[2] - y*e[6] - z*e[10]);
    m.premultiply(this.joints[parent]);
  }

  private hinge(i: number, x: number, y: number, tx: number, ty: number, angle: number) {
    const c = Math.cos(angle), s = Math.sin(angle);
    this.joints[i].makeRotationZ(angle).setPosition(tx - x*c + y*s, ty - x*s - y*c, 0);
  }

  private leg(i: number, phase: number, stride: number, rise: number, lying: boolean) {
    const front = i < 15, left = i === 7 || i === 15;
    const x = front ? .313 : -.341, y = .666;
    const ex = front ? .265 : -.264, ey = front ? .47 : .48;
    const cx = front ? .322 : -.415, cy = .295;
    const fx = front ? .322 : -.346, fy = .102;

    // A resting animal folds its carpi forward and its hocks back, with the
    // cannons tucked parallel to the ground and the toes beneath the chest.
    if (lying) {
      const s = front ? 1 : -1;
      const elbowX = x - s*.04, elbowY = .132;
      const jointX = elbowX + s*(front ? .181 : .221), jointY = left ? .06 : .076;
      const ankleX = jointX - s*.198, ankleY = left ? .06285 : .078;
      this.hinge(i, x, y, x, y+rise, Math.atan2(elbowX-x, y+rise-elbowY) - Math.atan2(ex-x, y-ey));
      this.hinge(i+1, ex, ey, elbowX, elbowY, Math.atan2(jointX-elbowX, elbowY-jointY) - Math.atan2(cx-ex, ey-cy));
      this.hinge(i+2, cx, cy, jointX, jointY, Math.atan2(ankleX-jointX, jointY-ankleY) - Math.atan2(fx-cx, cy-fy));
      this.hinge(i+3, fx, fy, ankleX, ankleY, -s*1.53);
      return;
    }

    const step = phase - Math.floor(phase);
    const u = Math.max(0, (step-.6)/.4);
    const swing = Math.sin(u*Math.PI);
    // The cubic also matches the velocity of the pavement at both ends.
    const along = .3 - step + u*u*(3-2*u);
    const lift = stride ? swing*swing : 0;
    const ankleX = fx + stride*along, ankleY = fy + lift*(front ? .093 : .076);
    const cannon = (front ? -.8 : .39)*lift + stride*along*1.12;
    const jointX = ankleX - (fx-cx)*Math.cos(cannon) + (fy-cy)*Math.sin(cannon);
    const jointY = ankleY - (fx-cx)*Math.sin(cannon) - (fy-cy)*Math.cos(cannon);
    // Solve shoulder–elbow–carpus and hip–stifle–hock in opposite directions.
    const ax = jointX-x, ay = y+rise-jointY, d = Math.hypot(ax, ay);
    const a = Math.hypot(ex-x, y-ey), b = Math.hypot(cx-ex, ey-cy);
    const theta = Math.atan2(ax, ay) + (front ? -1 : 1)*reach((a*a+d*d-b*b)/(2*a*d));
    const elbowX = x+a*Math.sin(theta), elbowY = y+rise-a*Math.cos(theta);
    this.hinge(i, x, y, x, y+rise, theta - Math.atan2(ex-x, y-ey));
    this.hinge(i+1, ex, ey, elbowX, elbowY, Math.atan2(jointX-elbowX, elbowY-jointY) - Math.atan2(cx-ex, ey-cy));
    this.hinge(i+2, cx, cy, jointX, jointY, cannon);
    this.hinge(i+3, fx, fy, ankleX, ankleY, -.35*lift*(1-u));
  }

  pose(action: number, stag: boolean, phase: number, time: number, scale: number) {
    const walk = action === 1, graze = action === 2, bow = action === 3, rest = action === 4;
    const beat = time*.94 + phase, t = beat*TAU;
    const slow = phase*TAU + time*1.47, breath = Math.sin(slow);
    const nod = bow ? Math.pow(.5 - .5*Math.cos(slow*1.8), 3) : 0;
    const rise = rest ? -.361 : walk ? -.024 - .009*Math.cos(t*2) : graze ? -.008 : 0;
    const stride = walk ? .55 / (.94*scale) : 0;
    this.joints[0].makeTranslation(0, rise, 0);
    this.leg(7, beat, stride, rise, rest);
    this.leg(11, beat+.5, stride, rise, rest);
    this.leg(15, beat+.24, stride, rise, rest);
    this.leg(19, beat+.74, stride, rise, rest);
    const bend = graze ? 1.802 + .018*breath : nod*.98 + (walk ? .205 + .048*Math.sin(t*2) : rest ? .23 : .02) + .018*breath;
    const look = graze ? .15*Math.sin(slow*.48) : .25*Math.sin(slow*.56) + .12*Math.sin(slow*.86);
    this.turn(1, 0, .302, .696, 0, -bend, look*.44);
    this.turn(2, 1, .562, 1.14, 0, graze ? 1.168 + .021*Math.sin(time*7+phase) : .37*bend - .062*Math.sin(slow*.87), look);
    const flick = Math.max(0, Math.sin(slow*1.31)) ** 36;
    this.turn(3, 0, -.474, .748, 0, -.48*flick, .34*Math.sin(slow*3)*flick);
    if (stag) this.joints[4].copy(this.joints[2]);
    else this.joints[4].makeScale(0, 0, 0);
    for (const side of [-1, 1]) {
      const tilt = Math.max(0, Math.sin(slow*1.83 + side*2.26)) ** 24;
      this.turn(side < 0 ? 5 : 6, 2, .54, 1.164, .049*side, .19*tilt, side*(.43*tilt + .062*breath));
    }
  }

  write(target: Float32Array, slot: number) {
    // Three texels per affine matrix, no padding and no per-frame allocations.
    let at = slot * SIKA_BONES * 12;
    for (const { elements: e } of this.joints) for (let row = 0; row < 3; row++) {
      target[at++] = e[row]; target[at++] = e[row+4]; target[at++] = e[row+8]; target[at++] = e[row+12];
    }
  }
}
