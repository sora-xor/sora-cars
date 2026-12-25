import * as THREE from 'three';

/**
 * The real picture's air (round 26, LIGHT): the exp2 haze that dissolves the far city, plus a ground mist whose density
 * falls off with height (scale height MIST_HEIGHT), integrated analytically along each view ray. For a ray from the
 * camera (hc over the ground under it: the chase camera's CAMERA_HEIGHT, the bumper's, the aerial view's) rising dh over
 * its length d:
 *
 *   optical depth = rho0 * d * e^(-hc/H) * (1 - e^(-dh/H)) / (dh/H)
 *
 * so the mist lies in the hollows and along the road, and the far towers' tops stand clearer than their feet.
 *
 * Three's fog chunks are patched once, while a real world lives (`installRealFog`, put back by `uninstallRealFog` when the
 * last real world is disposed: real/light.ts counts them): the pixel and clean pictures compile the stock chunks. The patch keeps three's exp2 and linear branches as they are and adds one
 * more, chosen by a sentinel no stock fog uses: a linear `THREE.Fog` whose `far` is negative (`RealFog`). Its `near`
 * carries the haze density (exp2, per metre) and `-far` the mist's density at the camera's height (per metre: the
 * ground's times e^(-hc/H), set on the CPU per frame). Every other fog draws exactly as before. Cost: one varying and a few ALU per fogged fragment.
 */
export const MIST_HEIGHT = 6;

/** Move the same banks of mist through the headlights and the warm pools
 * below the street lamps. Distances are in metres, time is the replay clock. */
export function worldToMist(out: THREE.Matrix4, time: number, wind: number) {
  const drift = time * wind * .55;
  return out.makeScale(1 / 7, 1 / 2.2, 1 / 7).setPosition(-drift / 7, 0, -.35 * drift / 7);
}

export const MIST_LATTICE_GLSL = /* glsl */ `
uniform highp sampler3D mistLattice;
float mistDensity(vec3 p) {
  vec3 f = fract(p);
  vec3 uvw = (floor(p) + .5 + f * f * (3. - 2. * f)) / vec3(textureSize(mistLattice, 0));
  return .38 + 1.24 * textureLod(mistLattice, uvw, 0.).r;
}
`;
/** The chase camera's height over the road (m), until the frame's own is known: the mist's ground is under the camera. */
export const CAMERA_HEIGHT = 2.5;
/** Deepest hollow (in scale heights below the camera) the mist integral follows: valleys fill, never blow up. */
const HOLLOW = 3;

let installed = false;
/** The fog chunks as three ships them and as patched, while installed (uninstallRealFog puts the stock ones back). */
const FOG_CHUNKS = ['fog_pars_vertex', 'fog_pars_fragment', 'fog_vertex', 'fog_fragment'] as const;
let saved: { readonly stock: Record<string, string>; readonly patched: Record<string, string> } | null = null;

/** One value shared by every program (three clones a built-in material's uniforms: this one clones to itself). */
function shared<T extends { clone(): unknown }>(value: T): T { (value as { clone: () => T }).clone = () => value; return value; }
/**
 * The haze toward the light (round 26, critique 2's C3): morning haze is bright and warm toward the sun and blue-grey away
 * from it (Mie's forward lobe), so the fog's colour is the horizon's away from the light (`fogColor`) mixed toward its
 * horizon toward the light (`soraFogToward`, w 1 once set) by a Henyey-Greenstein phase of g `soraFogLight.w` against
 * the light's direction (`soraFogLight.xyz`). Built-in programs share them (ShaderLib); a ShaderMaterial without them
 * reads zeros (w 0): one colour, as before.
 */
export const realFogUniforms = {
  soraFogToward: { value: shared(new THREE.Vector4(0, 0, 0, 0)) },
  soraFogLight: { value: shared(new THREE.Vector4(0, 1, 0, .7)) },
};

/** Patches three's fog chunks (idempotent). Call before the first real-picture program compiles. */
export function installRealFog(): void {
  if (installed) return;
  const chunk = THREE.ShaderChunk as unknown as Record<string, string>;
  const stock = 'float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );';
  const mix = 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );';
  if (!chunk.fog_fragment!.includes(stock) || !chunk.fog_fragment!.includes(mix) || !chunk.fog_vertex!.includes('vFogDepth = - mvPosition.z;')) {
    console.warn('real picture: unexpected three.js fog chunks; ground mist off');
    return;
  }
  installed = true;
  const stockChunks = Object.fromEntries(FOG_CHUNKS.map(name => [name, chunk[name]!]));
  const varying = 'varying float vFogDepth;';
  chunk.fog_pars_vertex = chunk.fog_pars_vertex!.replace(varying, `${varying}\n\tvarying float vSoraFogHeight;\n\tvarying vec3 vSoraFogRay;`);
  chunk.fog_pars_fragment = chunk.fog_pars_fragment!.replace(varying,
    `${varying}\n\tvarying float vSoraFogHeight;\n\tvarying vec3 vSoraFogRay;\n\tuniform vec4 soraFogToward;\n\tuniform vec4 soraFogLight;`);
  chunk.fog_vertex = chunk.fog_vertex!.replace('vFogDepth = - mvPosition.z;',
    'vFogDepth = - mvPosition.z;\n\tvSoraFogRay = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;\n\tvSoraFogHeight = vSoraFogRay.y + cameraPosition.y;');
  chunk.fog_fragment = chunk.fog_fragment!.replace(stock, /* glsl */ `float fogFactor;
		bool soraAir = fogFar < 0.0;
		if ( soraAir ) {
			// The real picture's air (real/light-fog.ts): exp2 haze plus a ground mist thinning with height.
			float soraHaze = fogNear * vFogDepth;
			float soraRise = max( ( vSoraFogHeight - cameraPosition.y ) / ${MIST_HEIGHT.toFixed(1)}, - ${HOLLOW.toFixed(1)} );
			float soraPath = abs( soraRise ) > 1e-3 ? ( 1.0 - exp( - soraRise ) ) / soraRise : 1.0 - 0.5 * soraRise;
			float soraMist = - fogFar * vFogDepth * soraPath;
			fogFactor = 1.0 - exp( - soraHaze * soraHaze - soraMist );
		} else {
			fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
		}`).replace(mix, /* glsl */ `vec3 soraFogColour = fogColor;
	#ifndef FOG_EXP2
	if ( soraAir && soraFogToward.w > 0.5 ) {
		// Henyey-Greenstein against the light, as a share from its value straight away (0) to straight toward it (1).
		float soraCos = dot( normalize( vSoraFogRay ), soraFogLight.xyz ), soraG = soraFogLight.w, soraG2 = soraG * soraG;
		float soraPhase = ( 1.0 - soraG2 ) / pow( max( 1.0 + soraG2 - 2.0 * soraG * soraCos, 1e-4 ), 1.5 );
		float soraAway = ( 1.0 - soraG2 ) / pow( 1.0 + soraG, 3.0 ), soraToward = ( 1.0 - soraG2 ) / pow( max( 1.0 - soraG, 1e-2 ), 3.0 );
		soraFogColour = mix( fogColor, soraFogToward.rgb, clamp( ( soraPhase - soraAway ) / max( soraToward - soraAway, 1e-4 ), 0.0, 1.0 ) );
	}
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, soraFogColour, fogFactor );`);
  // Built-in materials, and shader materials that merge three's fog uniforms after this.
  for (const lib of Object.values(THREE.ShaderLib)) if ('fogColor' in lib.uniforms) Object.assign(lib.uniforms, realFogUniforms);
  Object.assign(THREE.UniformsLib.fog, realFogUniforms);
  saved = { stock: stockChunks, patched: Object.fromEntries(FOG_CHUNKS.map(name => [name, chunk[name]!])) };
}

/**
 * Puts three's fog chunks and fog uniforms back as shipped (review 2 #4: a pixel or clean world built after a real one
 * compiles the stock programs, as on a fresh load). A chunk someone patched again since is left as it is, with a warning.
 */
export function uninstallRealFog(): void {
  if (!installed || !saved) return;
  const chunk = THREE.ShaderChunk as unknown as Record<string, string>;
  for (const name of FOG_CHUNKS) {
    if (chunk[name] === saved.patched[name]) chunk[name] = saved.stock[name]!;
    else console.warn(`real picture: ${name} was patched again after the real fog; left as it is`);
  }
  const keys = Object.keys(realFogUniforms) as (keyof typeof realFogUniforms)[];
  for (const uniforms of [...Object.values(THREE.ShaderLib).map(lib => lib.uniforms), THREE.UniformsLib.fog as Record<string, THREE.IUniform>]) {
    for (const key of keys) if (uniforms[key] === realFogUniforms[key]) delete uniforms[key];
  }
  installed = false; saved = null;
}

/** Whether the patch is in (the real fog's sentinel would draw as no fog at all without it). */
export function realFogInstalled(): boolean { return installed; }

/**
 * The real picture's fog: `haze` (exp2 density per metre), `mist` (ground density per metre) and the camera's height
 * over the ground under it (m); colour as any fog.
 */
export class RealFog extends THREE.Fog {
  /** The sky owns the density lattice. Direct light also sees it at the scale of ground mist. */
  lattice: THREE.Data3DTexture | null = null;
  wind = 0;
  private ground = 0;
  private height = CAMERA_HEIGHT;
  constructor() { super(0x000000, 0, -1e-9); this.name = 'Real picture air'; }
  set haze(density: number) { this.near = Math.max(density, 0); }
  get haze(): number { return this.near; }
  set mist(density: number) { this.ground = Math.max(density, 0); this.place(); }
  get mist(): number { return this.ground; }
  set cameraHeight(metres: number) { this.height = Number.isFinite(metres) ? Math.max(metres, 0) : CAMERA_HEIGHT; this.place(); }
  get cameraHeight(): number { return this.height; }
  /** The mist's density at the camera; kept strictly negative even with no mist: the sentinel selects the real branch. */
  private place(): void { this.far = -Math.max(this.ground * Math.exp(-this.height / MIST_HEIGHT), 1e-9); }
}

/**
 * The same transmittance on the CPU (tests, the halos): `rise` is the target's height over the camera (m),
 * `cameraHeight` the camera's over the ground under it.
 */
export function airTransmittance(haze: number, mist: number, distance: number, rise: number, cameraHeight = CAMERA_HEIGHT): number {
  const r = Math.max(rise / MIST_HEIGHT, -HOLLOW);
  const path = Math.abs(r) > 1e-3 ? (1 - Math.exp(-r)) / r : 1 - 0.5 * r;
  return Math.exp(-((haze * distance) ** 2) - mist * distance * Math.exp(-cameraHeight / MIST_HEIGHT) * path);
}
