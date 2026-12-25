import type { ReplayCamera } from '../game/renderer';
import { isRealPicture } from '../game/three/graphics';

export const CAMERA_NAMES: Record<ReplayCamera, string> = {
  chase: '追走', cockpit: '運転席', bumper: '路面', aerial: '上空',
};

const standard: readonly ReplayCamera[] = ['chase', 'bumper', 'aerial'];
const driving: readonly ReplayCamera[] = ['chase', 'cockpit', 'bumper', 'aerial'];
const playback: readonly ReplayCamera[] = [...standard, 'cockpit'];

/** One tap from chase to the driver's seat. Replays keep their original first three angles. */
export function cameraChoices(replay: boolean): readonly ReplayCamera[] {
  return !isRealPicture() ? standard : replay ? playback : driving;
}

export function nextCamera(camera: ReplayCamera, replay: boolean): ReplayCamera {
  const choices = cameraChoices(replay);
  return choices[(choices.indexOf(camera) + 1) % choices.length];
}

export function cameraLabel(camera: ReplayCamera): string {
  return `${CAMERA_NAMES[camera]} / ${camera.toUpperCase()}`;
}
