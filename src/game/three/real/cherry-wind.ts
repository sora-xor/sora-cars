import * as THREE from 'three';
import { hashInts, poseAt, seeded, type PeriodCityCourse } from '../period-city/layout';
import { petalGeometry, petalSite } from './road-petals';

const SPAN = 8, REACH = 6, FALLING = 19, PER_SPAN = FALLING + 21;
const CAPACITY = (REACH * 2 + 1) * PER_SPAN;
interface Runner { p: number; lateral: number; speed: number; retired?: boolean }

/** Two trailing vortices on either side of a moving car. Sample the
 * instantaneous field so particles resume in the same place after a seek. */
export function petalWake(cars: readonly Runner[], p: number, offset: number) {
  let wake = 0;
  for (const car of cars) {
    const gap = car.p - p;
    if (car.retired || car.speed <= 9 || gap < 1.9 || gap > 21) continue;
    const u = (gap - 1.9) / Math.min(19, car.speed * .49);
    if (u >= 1) continue;
    const dx = Math.abs(offset - car.lateral) - (.78 + .68 * u);
    const trail = Math.max(0, 1 - dx * dx / (1.1 + u));
    const pulse = 6.75 * u * (1-u)**2 * THREE.MathUtils.smoothstep(car.speed, 9, 39);
    wake = Math.max(wake, trail * pulse);
  }
  return wake;
}

/** The same cupped geometry as the verge drifts, tumbling off the boughs.
 * The phases are absolute, so even after a seek a car at a given point stirs
 * exactly the same petals. An approaching car doesn't disturb the air ahead. */
export class CherryWind {
  readonly mesh: THREE.InstancedMesh;
  private readonly place = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly angle = new THREE.Euler();
  private readonly spin = new THREE.Quaternion();
  private readonly transform = new THREE.Matrix4();
  private readonly tint = new THREE.Color();
  private readonly seeds = new Float32Array(9 * CAPACITY);
  private lastCell = Infinity;

  constructor(private readonly course: PeriodCityCourse) {
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: .75, side: THREE.DoubleSide, emissive: 0x872940,
    });
    const mesh = this.mesh = new THREE.InstancedMesh(petalGeometry(), material, CAPACITY);
    mesh.geometry.addEventListener('dispose', () => mesh.dispose());
    mesh.name = material.name = 'Blossom on the wind';
    mesh.frustumCulled = mesh.matrixAutoUpdate = false;
    mesh.setColorAt(0, this.tint);
    mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
  }

  private prepare(cell: number): void {
    let k = 0;
    for (let q = cell - REACH; q <= cell + REACH; q++) {
      const random = seeded(hashInts(q, 618));
      for (let j = 0; j < PER_SPAN; j++) {
        const p = SPAN * (q + random()), a = poseAt(this.course, p);
        this.seeds[k++] = p;
        this.seeds[k++] = a.x;
        this.seeds[k++] = a.y;
        this.seeds[k++] = a.z;
        this.seeds[k++] = a.heading;
        const side = random() > .5 ? -1 : 1;
        this.seeds[k++] = side * a.width * ((j < FALLING ? .32 : .04) + .74 * random());
        this.seeds[k++] = random();
        this.seeds[k++] = random();
        const size = p === a.p ? .061 + .082 * random() : 0;
        this.seeds[k++] = petalSite(this.course, p) ? size : 0;
      }
    }
    this.lastCell = cell;
  }

  update(at: number, eye: THREE.Vector3, time: number, cars: readonly Runner[], reduced: boolean) {
    const mesh = this.mesh;
    mesh.visible = !reduced;
    mesh.count = 0;
    if (reduced) return;
    const cell = Math.floor(at / SPAN);
    if (cell !== this.lastCell) this.prepare(cell);
    const seed = this.seeds;
    for (let i = 0; i < seed.length; i += 9) {
      const p = seed[i]!, a = seed[i+4]!, phase = seed[i+6]!, speed = seed[i+7]!;
      const distance = Math.abs(p - at);
      if (distance > 43 || !seed[i+8]) continue;
      // A second set of petals only lifts off the surface in a passing
      // car's wake. It stays in the same instanced draw as the canopy.
      const loose = (i / 9) % PER_SPAN >= FALLING;
      const drift = loose ? petalWake(cars, p, seed[i+5]!) : 0;
      if (loose && drift < .015) continue;
      if (!loose && speed > (p < 1740 || (p > 2440 && p < 2920) ? .34 : .84)) continue;
      const t = time * (.11 + .067 * speed) + phase, age = t - Math.floor(t);
      const roll = t * 29 + .83 * Math.sin(2.1 * time + p);
      let offset = seed[i+5]! * (1 - .59*age) + .41 * Math.sin(roll*.58) + .95 * Math.sin(.97*time + p*.13);
      let height = (1-age) * (4.7+1.69*speed) + .13 * Math.sin(roll);
      let travel = .51 * Math.cos(.49 * roll);
      if (loose) {
        const spin = 6.28 * phase + 4.5 * drift;
        height = .045 + drift * (.36 + 1.1 * speed + .18 * Math.cos(spin));
        offset = seed[i+5]! + drift * (.95 * Math.sin(spin) + .32 * Math.sign(seed[i+5]!));
        travel = drift * (.88 + .61 * phase);
      } else {
        // A broad wave travels along each row. Lighter petals respond first.
        const gust = Math.sin(time * 1.49 - p * .147 + .59 * speed);
        offset += .68 * gust * Math.sin(Math.PI * age);
        height += .24 * gust * Math.sin(Math.PI * age);
      }
      const swirl = loose ? drift : height < 2 ? petalWake(cars, p, offset) * (1 - .5 * height) : 0;
      if (!loose) {
        height += swirl * (1.27 + .21 * Math.sin(roll));
        offset += swirl * Math.cos(roll);
        travel += swirl * 1.33;
      }
      const c = Math.cos(a), s = Math.sin(a);
      this.place.set(seed[i+1]! + c*offset + s*travel,seed[i+2]! + height,seed[i+3]! - s*offset + c*travel);
      const clear = THREE.MathUtils.smoothstep(this.place.distanceToSquared(eye), 5, 17);
      const fade = loose ? .84 * THREE.MathUtils.smoothstep(drift,.05,.35) : Math.min(1, age*12, (1-age)*15);
      const size = seed[i+8]! * clear * Math.min(fade,(43-distance)*.17);
      if (size <= .003 || height < .07) continue;
      this.spin.setFromEuler(this.angle.set(.95*Math.cos(roll*.61)+5*swirl, roll, .74*Math.sin(roll)+.2));
      this.transform.compose(this.place,this.spin,this.scale.setScalar(size));
      const rim = .5 + .5 * Math.cos(roll + 1.1);
      this.tint.setRGB(1.12 + .55*rim,.44 + .68*phase + .27*rim,.67 + .42*phase);
      mesh.setMatrixAt(mesh.count,this.transform);
      mesh.setColorAt(mesh.count++,this.tint);
    }
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
  }
}
