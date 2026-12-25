import * as THREE from 'three';

/**
 * The cars' rear plates. Each race slot has its own four-digit serial, drawn in two pairs as Japanese plates carry them
 * (13-54): the pixel-art car stage letters the near plates with it (pixel-art/cars.ts) and the cars' own plate
 * textures read the same, so the clean picture and the pixel picture agree. The first two are the Kanda repaint's.
 */
export const PLATE_SERIALS = [1354, 1724, 8619, 2468, 5586, 3192, 7045, 9361] as const;

/** A slot's serial as the plate writes it: two pairs and a hyphen. */
export function plateSerialText(slot: number): string {
  const count = PLATE_SERIALS.length, serial = PLATE_SERIALS[((Math.trunc(slot) % count) + count) % count]!;
  return `${String(Math.trunc(serial / 100)).padStart(2, '0')}-${String(serial % 100).padStart(2, '0')}`;
}

/** Ground and lettering. White is a private car, green a taxi or bus for hire, yellow a private kei car (from 1975). */
export const PLATE_INKS = {
  private: ['#f4f1e6', '#2e5a47'], hire: ['#1f5a41', '#f4f1e6'], kei: ['#e9bf3a', '#23231f'], moped: ['#f1efe6', '#2b3f73'],
} as const;

/** Draw in a 512 by 256 frame, shared by the material and the race atlas. */
export function drawPlate(ctx: CanvasRenderingContext2D, office: string, kana: string, serial: string,
  [ground, ink]: readonly [string, string] = PLATE_INKS.private) {
  ctx.fillStyle = ground; ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = ink; ctx.lineWidth = 8; ctx.strokeRect(10, 10, 492, 236);
  ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '700 46px sans-serif'; ctx.fillText(office, 256, 60);
  ctx.font = '700 128px monospace'; ctx.fillText(serial, 280, 170);
  ctx.font = '700 54px sans-serif'; ctx.fillText(kana, 70, 172);
}

const textures = new Map<string, THREE.CanvasTexture>();
/**
 * A Japanese private-car plate of the period (white, green lettering): the office and its two-digit class above, a
 * kana and the serial below. Without a slot it is the garage's show plate (19-86); with one, that slot's serial.
 * Shared per text; undefined where there is no canvas (tests).
 */
export function plateTexture(slot?: number, office = '品川 58', kana = 'そ'): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const serial = slot === undefined ? '19-86' : plateSerialText(slot), key = `${office}|${kana}|${serial}`;
  const known = textures.get(key);
  if (known) return known;
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  drawPlate(ctx, office, kana, serial);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  texture.name = `Plate ${office} ${kana} ${serial}`;
  textures.set(key, texture);
  return texture;
}
