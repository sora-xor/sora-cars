import * as THREE from 'three';

/**
 * The real picture's air (round 26, LIGHT): the exp2 haze that dissolves the far city, plus a ground mist whose density
 * falls off with height (scale height MIST_HEIGHT), integrated analytically along each view ray. For a ray from the
 * camera (CAMERA_HEIGHT over the ground under it) rising dh over its length d:
 *
 *   optical depth = rho0 * d * e^(-hc/H) * (1 - e^(-dh/H)) / (dh/H)
 *
 * so the mist lies in the hollows and along the road, and the far towers' tops stand clearer than their feet.
 *
 * Three's fog chunks are patched once, and only in a page that draws the real picture (`installRealFog`): the pixel and
 * clean pictures compile the stock chunks. The patch keeps three's exp2 and linear branches as they are and adds one
 * more, chosen by a sentinel no stock fog uses: a linear `THREE.Fog` whose `far` is negative (`RealFog`). Its `near`
 * carries the haze density (exp2, per metre) and `-far` the mist's density at the ground (per metre). Every other fog
 * draws exactly as before. Cost: one varying and a few ALU per fogged fragment.
 */
export const MIST_HEIGHT = 6;
/** The chase camera's height over the road (m): the mist's ground is taken under the camera. */
export const CAMERA_HEIGHT = 2.5;
/** Deepest hollow (in scale heights below the camera's ground) the mist integral follows: valleys fill, never blow up. */
const HOLLOW = 3;

let installed = false;

/** Patches three's fog chunks (idempotent). Call before the first real-picture program compiles. */
export function installRealFog(): void {
  if (installed) return;
  const chunk = THREE.ShaderChunk as unknown as Record<string, string>;
  const stock = 'float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );';
  if (!chunk.fog_fragment!.includes(stock) || !chunk.fog_vertex!.includes('vFogDepth = - mvPosition.z;')) {
    console.warn('real picture: unexpected three.js fog chunks; ground mist off');
    return;
  }
  installed = true;
  const varying = 'varying float vFogDepth;';
  chunk.fog_pars_vertex = chunk.fog_pars_vertex!.replace(varying, `${varying}\n\tvarying float vSoraFogHeight;`);
  chunk.fog_pars_fragment = chunk.fog_pars_fragment!.replace(varying, `${varying}\n\tvarying float vSoraFogHeight;`);
  chunk.fog_vertex = chunk.fog_vertex!.replace('vFogDepth = - mvPosition.z;',
    'vFogDepth = - mvPosition.z;\n\tvSoraFogHeight = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).y + cameraPosition.y;');
  chunk.fog_fragment = chunk.fog_fragment!.replace(stock, /* glsl */ `float fogFactor;
		if ( fogFar < 0.0 ) {
			// The real picture's air (real/light-fog.ts): exp2 haze plus a ground mist thinning with height.
			float soraHaze = fogNear * vFogDepth;
			float soraRise = max( ( vSoraFogHeight - cameraPosition.y ) / ${MIST_HEIGHT.toFixed(1)}, - ${HOLLOW.toFixed(1)} );
			float soraPath = abs( soraRise ) > 1e-3 ? ( 1.0 - exp( - soraRise ) ) / soraRise : 1.0 - 0.5 * soraRise;
			float soraMist = - fogFar * vFogDepth * ${Math.exp(-CAMERA_HEIGHT / MIST_HEIGHT).toFixed(4)} * soraPath;
			fogFactor = 1.0 - exp( - soraHaze * soraHaze - soraMist );
		} else {
			fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
		}`);
}

/** Whether the patch is in (the real fog's sentinel would draw as no fog at all without it). */
export function realFogInstalled(): boolean { return installed; }

/** The real picture's fog: `haze` (exp2 density per metre) and `mist` (ground density per metre); colour as any fog. */
export class RealFog extends THREE.Fog {
  constructor() { super(0x000000, 0, -1e-9); this.name = 'Real picture air'; }
  set haze(density: number) { this.near = Math.max(density, 0); }
  get haze(): number { return this.near; }
  /** Kept strictly negative even with no mist: the sentinel selects the real branch. */
  set mist(density: number) { this.far = -Math.max(density, 1e-9); }
  get mist(): number { return -this.far; }
}

/** The same transmittance on the CPU (tests, the halos): `rise` is the target's height over the camera (m). */
export function airTransmittance(haze: number, mist: number, distance: number, rise: number): number {
  const r = Math.max(rise / MIST_HEIGHT, -HOLLOW);
  const path = Math.abs(r) > 1e-3 ? (1 - Math.exp(-r)) / r : 1 - 0.5 * r;
  return Math.exp(-((haze * distance) ** 2) - mist * distance * Math.exp(-CAMERA_HEIGHT / MIST_HEIGHT) * path);
}
