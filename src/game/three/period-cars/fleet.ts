import * as THREE from 'three';
import { plateTexture } from '../car-plates';
import { BUILD_KEYS, isFactoryHachiroku, type CarBuild } from '../../car-builds';
import { addDissolve, carNight, loadDetailedCar } from '../asset-car';
import type { CarModel } from '../car';
import { createDetailedDriver } from '../driver';
import { isRealPicture } from '../graphics';
import { createPeriodCar, type CarDecals } from './model';

/**
 * The race's cars by build: each grid slot shows the car its build asks for. The factory hachiroku is the detailed
 * fleet loaded at start (unchanged); any other build is made once for the race, the procedural bodies at once and a
 * built hachiroku when its model is ready, and released when the slot's build changes.
 */
export const buildKey = (build: CarBuild) => BUILD_KEYS.map(key => String(build[key])).join('|');
const HOOKS = { dissolve: addDissolve, night: carNight };
/** Seated drivers kept ready for the next procedural car. */
const SPARE_DRIVERS = 3;

export class CarFleet {
  private stock: CarModel[] = [];
  private readonly shown: string[] = [];
  private readonly built = new Set<CarModel>();
  private readonly finished = new Map<string, CarModel>();
  private readonly loading = new Set<string>();
  private readonly drivers: THREE.Group[] = [];
  private fetching = 0;
  private driversFailed = false;
  private disposed = false;

  constructor(private readonly scene: THREE.Scene, private readonly decals: CarDecals) {}

  /** The detailed factory fleet has loaded: one stock hachiroku per slot, now on the road. */
  setStock(models: CarModel[]): void {
    this.stock = models; this.shown.length = 0;
    for (let slot = 0; slot < models.length; slot++) this.shown.push('stock');
    this.topUp();
  }

  /**
   * Swap each slot's car to its build (undefined: the factory hachiroku). `cars` is the race's slot list, changed in
   * place. True when any slot changed, so the caller can refresh what keeps per-car state (pixel-art movers).
   */
  sync(cars: CarModel[], builds: readonly (CarBuild | undefined)[]): boolean {
    if (!this.stock.length) return false;
    let changed = false;
    for (let slot = 0; slot < cars.length && slot < this.stock.length; slot++) {
      const build = builds[slot], key = !build || isFactoryHachiroku(build) ? 'stock' : buildKey(build);
      if (this.shown[slot] === key) continue;
      const model = key === 'stock' ? this.stock[slot]! : this.make(slot, key, build!);
      if (!model) continue;
      const old = cars[slot]!;
      this.scene.remove(old.group);
      if (this.built.delete(old)) old.dispose?.();
      if (model !== this.stock[slot]) this.built.add(model);
      cars[slot] = model; this.scene.add(model.group); this.shown[slot] = key; changed = true;
    }
    return changed;
  }

  private make(slot: number, key: string, build: CarBuild): CarModel | null {
    if (build.body !== 'hachiroku') {
      const driver = this.drivers.pop();
      this.topUp();
      if (!driver && !this.driversFailed) return null;
      // Round 22: each slot's own plate (its serial matches the pixel-art plate's). The real picture prints its rear
      // plates with this office and kana (real/car-layer.ts), and a car carries one registration.
      const plate = (isRealPicture() ? plateTexture(slot, '群 55', 'ね') : plateTexture(slot)) ?? this.decals.plate;
      return createPeriodCar(build.body, build, { ...this.decals, plate }, HOOKS, driver, undefined, slot);
    }
    const job = `${slot}|${key}`, done = this.finished.get(job);
    if (done) { this.finished.delete(job); return done; }
    if (!this.loading.has(job)) {
      this.loading.add(job);
      void loadDetailedCar(build, this.decals, slot)
        .then(model => { if (this.disposed) model.dispose?.(); else this.finished.set(job, model); }, error => console.error('A built hachiroku failed to load.', error))
        .finally(() => this.loading.delete(job));
    }
    return null;
  }

  /**
   * The world is gone (round 27): every car the fleet made or holds lets go of its materials (asset-car.ts's night
   * registries kept them, and the cars with them), and a car still loading is released when it arrives.
   */
  dispose(): void {
    this.disposed = true;
    for (const model of new Set([...this.stock, ...this.built, ...this.finished.values()])) model.dispose?.();
    this.stock = []; this.built.clear(); this.finished.clear();
  }

  private topUp(): void {
    while (this.drivers.length + this.fetching < SPARE_DRIVERS && !this.driversFailed) {
      this.fetching++;
      void createDetailedDriver().then(driver => { this.drivers.push(driver.group); }, error => {
        this.driversFailed = true; console.error('Seated driver failed to load; period cars race without one.', error);
      }).finally(() => { this.fetching--; });
    }
  }
}

export { plateSerialText, plateTexture } from '../car-plates';

const numberTextures = new Map<number, THREE.CanvasTexture>();
/** A racing number (1 to 99): black on a white roundel, as the period's club racers wore them. Shared per number. */
export function raceNumberTexture(value: number): THREE.Texture {
  let texture = numberTextures.get(value);
  if (texture) return texture;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!, text = String(value);
  ctx.fillStyle = '#f6f3ea'; ctx.beginPath(); ctx.arc(128, 128, 122, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#17171b'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(128, 128, 111, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#17171b'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = '900 150px "Helvetica Neue", Helvetica, Arial, sans-serif';
  // Centred on the glyphs themselves, two digits narrowed to fit the ring.
  const metrics = ctx.measureText(text);
  ctx.fillText(text, 128, 128 + (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2, 176);
  texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4; texture.name = `Racing number ${text}`;
  numberTextures.set(value, texture);
  return texture;
}
