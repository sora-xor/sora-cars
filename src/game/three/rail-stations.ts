import type * as THREE from 'three';
import { modulo } from '../rules';
import type { PedestrianRails } from './infrastructure';
import type { ClubBanners } from './real/club-banners';

type PipeRun = Parameters<PedestrianRails['add']>;
interface Station {
  beams: THREE.TypedArray;
  posts: THREE.TypedArray;
  cloth?: THREE.TypedArray;
  ink?: THREE.TypedArray;
  pipes: PipeRun[];
}

interface RailWindow {
  course: object;
  refresh: boolean;
  start: number;
  circuitStations: number;
  beams: THREE.InstancedMesh;
  posts: THREE.InstancedMesh;
  banners?: ClubBanners;
  pipes?: PedestrianRails | null;
}

/**
 * The 490 m window normally advances by four 5 m stations at a time.
 * Copy the retained stations in road order, including empty gaps and both
 * kerbs. Keep only one window between calls, even after a long replay seek.
 * Pipe rails hold a different, longer-lived window, so feed their original
 * endpoints through the normal begin/add/end path on every pass.
 */
export class RailStations {
  private held = new Map<number, Station>();
  private course?: object;
  private pipes?: PedestrianRails | null;

  place(window: RailWindow, draw: (index: number, pipe: (...run: PipeRun) => void) => void): void {
    const { course, start, circuitStations, beams, posts, banners, pipes } = window;
    if (window.refresh || this.course !== course || this.pipes !== pipes) this.held.clear();
    this.course = course;
    this.pipes = pipes;
    const next = new Map<number, Station>();
    const ink = banners?.geometry.getAttribute('clubInk');
    for (let station = start; station < start + 98; station++) {
      const index = circuitStations ? modulo(station, circuitStations) : station;
      const cached = this.held.get(index);
      const b = beams.count, p = posts.count, c = banners?.count ?? 0;
      if (cached && b + cached.beams.length / 16 <= beams.instanceMatrix.count &&
          p + cached.posts.length / 16 <= posts.instanceMatrix.count &&
          (!banners || c + (cached.ink?.length ?? 0) <= banners.instanceMatrix.count)) {
        beams.instanceMatrix.array.set(cached.beams, b * 16);
        posts.instanceMatrix.array.set(cached.posts, p * 16);
        beams.count += cached.beams.length / 16;
        posts.count += cached.posts.length / 16;
        if (banners && ink && cached.ink && cached.cloth) {
          banners.instanceMatrix.array.set(cached.cloth, c * 16);
          ink.array.set(cached.ink, c);
          banners.count += cached.ink.length;
        }
        if (pipes) for (const run of cached.pipes) pipes.add(...run);
        next.set(index, cached);
        continue;
      }
      const runs: PipeRun[] = [];
      draw(index, (...run) => { runs.push(run); pipes?.add(...run); });
      // An overflowing station must be rebuilt if it later moves away from
      // the end of a full buffer and every one of its posts fits again.
      if (beams.count > beams.instanceMatrix.count || posts.count > posts.instanceMatrix.count ||
          banners && banners.count > banners.instanceMatrix.count) continue;
      next.set(index, {
        beams: beams.instanceMatrix.array.slice(b * 16, beams.count * 16),
        posts: posts.instanceMatrix.array.slice(p * 16, posts.count * 16),
        cloth: banners?.instanceMatrix.array.slice(c * 16, banners.count * 16),
        ink: ink?.array.slice(c, banners?.count),
        pipes: runs,
      });
    }
    this.held = next;
  }
}
