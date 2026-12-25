import * as THREE from 'three';

/**
 * The real picture's ambient occlusion (round 27, FRAME): walls meeting pavements, eaves meeting walls, crowns meeting
 * trunks, a door's recess and a kerb's foot lose some of the sky's and the ambient's light, never the sun's or a lamp's.
 *
 * It costs no pass of its own. The reflection trace pass (half the output's size) already reads the world's depth: it
 * also estimates each texel's occlusion from that depth (a few samples of the scalable ambient obscurance estimator about
 * the depth normal, turned a little every frame), blends it with the last frame's estimate reprojected (camera motion
 * only: the world pass holds no cars, so its depth never moves on its own) and writes the result beside the trace (a
 * second colour target: visibility, distance and two bands of incoming diffuse light). The next frame's world pass reads it in every lit,
 * opaque built-in material: a depth-aware bilinear lookup at the fragment's place in that frame, reprojected, that
 * multiplies only the indirect light (three's `reflectedLight.indirectDiffuse`, the clearcoat's and the environment's
 * specular through three's specular occlusion). One frame late is invisible for a still world; a texel whose depth no
 * longer agrees is left open.
 *
 * Three's `aomap` chunks are patched once while a real pass lives (`holdRealAo` and the release it returns, counted), as LIGHT
 * patches the fog and light chunks: the pixel and clean pictures compile the stock chunks. The uniforms are shared by
 * every built-in lit program (ShaderLib; each value clones to itself) and stay off (`soraRealAo.x` 0) outside the world
 * pass: the reflection probe, the car layer and the shadow maps never read it.
 */

/** One value shared by every program (three clones a built-in material's uniforms: this one clones to itself). */
function shared<T extends { clone(): unknown }>(value: T): T { (value as { clone: () => T }).clone = () => value; return value; }

/**
 * The occlusion the world pass reads: an external texture wrapping the trace pass's second target (three binds its
 * `sourceTexture`; a render target's own texture cannot be shared through ShaderLib, three refuses to clone it).
 */
export const realAoMap = shared(new THREE.ExternalTexture());

/** The lit libraries the occlusion reaches (as LIGHT's street canyon). */
export const REAL_AO_LIBS = ['standard', 'physical', 'lambert', 'phong', 'toon'] as const;

export const realAoUniforms = {
  /** x strength (0 off: outside the world pass, before the first estimate), y diffuse return, zw 1 / the map's size in texels. */
  soraRealAo: { value: shared(new THREE.Vector4(0, 0, 1, 1)) },
  /** This frame's view space to the clip space of the frame the map was estimated in. */
  soraRealAoReproject: { value: shared(new THREE.Matrix4()) },
  soraRealAoMap: { value: realAoMap },
};

/**
 * GLSL shared by the material lookup and the trace pass's history: the depth-aware bilinear lookup of an occlusion map
 * (r occlusion, g the texel's view distance, ba reflected warm and cool light) at a clip position of the map's frame. Texels whose distance disagrees
 * with the expected one drop out; with none left the point stays open (1). Pure function of its inputs.
 */
export const REAL_AO_LOOKUP_GLSL = /* glsl */ `
vec3 soraAoLookup( sampler2D map, vec4 clip, vec2 texel, float fallback ) {
  vec3 open = vec3(fallback, 0., 0.);
  if ( clip.w <= 0.0 ) return open;
  vec2 uv = clip.xy / clip.w * 0.5 + 0.5;
  if ( uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0 ) return open;
  vec2 size = 1.0 / texel;
  vec2 p = uv * size - 0.5;
  ivec2 base = ivec2( floor( p ) ), last = ivec2( size ) - 1;
  vec2 f = p - floor( p );
  vec3 sum = vec3(0.);
  float weights = 0.0, tolerance = 0.019 * clip.w + 0.045;
  for ( int k = 0; k < 4; k ++ ) {
    ivec2 o = ivec2( k & 1, k >> 1 );
    vec4 s = texelFetch( map, clamp( base + o, ivec2( 0 ), last ), 0 );
    float w = ( o.x == 1 ? f.x : 1.0 - f.x ) * ( o.y == 1 ? f.y : 1.0 - f.y ) + 1e-4;
    w *= clamp( 1.0 - abs( s.g - clip.w ) / tolerance, 0.0, 1.0 );
    sum += w * s.rba; weights += w;
  }
  return weights > 1e-3 ? sum / weights : open;
}
`;

/**
 * The programs the occlusion reaches: lit and opaque, unless a material defines SORA_NO_REAL_AO (its fragment stage
 * already binds the 16 texture units ANGLE allows: the lookup's map would be one too many).
 */
const GATE = '#if defined( OPAQUE ) && ( defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) || defined( TOON ) ) && !defined( SORA_NO_REAL_AO )';

/** Appended to three's `aomap_pars_fragment` (declarations; every lit library includes it after `common`). */
export const REAL_AO_PARS = /* glsl */ `
${GATE}
uniform vec4 soraRealAo;
uniform mat4 soraRealAoReproject;
uniform sampler2D soraRealAoMap;
${REAL_AO_LOOKUP_GLSL}
#endif
`;

/**
 * Appended to three's `aomap_fragment` (after the lights, before the outgoing light is summed): the indirect light only.
 * Programs without the uniforms (a ShaderMaterial that includes the chunks) read strength 0 and are unchanged.
 */
export const REAL_AO_APPLY = /* glsl */ `
${GATE}
	if ( soraRealAo.x > 0.0 ) {
		vec3 soraIndirect = soraAoLookup( soraRealAoMap, soraRealAoReproject * vec4( - vViewPosition, 1.0 ), soraRealAo.zw, 1.0 );
		float soraAo = mix( 1.0, soraIndirect.x, soraRealAo.x );
		// Broad spectral bands preserve tungsten and skylight through history.
		// Only a diffuse surface returns colour. Do not tint the glass or coat.
		vec3 soraReturn = vec3(soraIndirect.y, dot(soraIndirect.yz, vec2(.46, .54)), soraIndirect.z);
		#ifdef STANDARD
			soraReturn *= 1.0 - metalnessFactor;
		#endif
		reflectedLight.indirectDiffuse += soraReturn * diffuseColor.rgb * (soraRealAo.x * soraRealAo.y);
		reflectedLight.indirectDiffuse *= soraAo;
		#if defined( USE_CLEARCOAT )
			clearcoatSpecularIndirect *= soraAo;
		#endif
		#if defined( USE_SHEEN )
			sheenSpecularIndirect *= soraAo;
		#endif
		#if defined( USE_ENVMAP ) && defined( STANDARD )
			reflectedLight.indirectSpecular *= computeSpecularOcclusion( saturate( dot( geometryNormal, geometryViewDir ) ), soraAo, material.roughness );
		#endif
	}
#endif
`;

const AO_CHUNKS = ['aomap_pars_fragment', 'aomap_fragment'] as const;
type AoChunk = typeof AO_CHUNKS[number];
let saved: { readonly stock: Record<AoChunk, string>; readonly patched: Record<AoChunk, string> } | null = null;
let holders = 0;

/** Patches three's aomap chunks and the lit libraries' uniforms (idempotent). Exported for tests; passes use holdRealAo. */
export function installRealAo(): void {
  if (saved) return;
  const chunk = THREE.ShaderChunk as unknown as Record<string, string>;
  if (!chunk.aomap_fragment?.includes('reflectedLight.indirectDiffuse') || chunk.aomap_pars_fragment === undefined) {
    console.warn('real picture: unexpected three.js aomap chunks; ambient occlusion off');
    return;
  }
  const stock = { aomap_pars_fragment: chunk.aomap_pars_fragment, aomap_fragment: chunk.aomap_fragment };
  chunk.aomap_pars_fragment += REAL_AO_PARS;
  chunk.aomap_fragment += REAL_AO_APPLY;
  for (const name of REAL_AO_LIBS) Object.assign(THREE.ShaderLib[name].uniforms, realAoUniforms);
  saved = { stock, patched: { aomap_pars_fragment: chunk.aomap_pars_fragment!, aomap_fragment: chunk.aomap_fragment! } };
}

/** Puts the stock chunks and uniforms back (a chunk patched again since is left as it is, with a warning). */
export function uninstallRealAo(): void {
  if (!saved) return;
  const chunk = THREE.ShaderChunk as unknown as Record<string, string>;
  for (const name of AO_CHUNKS) {
    if (chunk[name] === saved.patched[name]) chunk[name] = saved.stock[name];
    else console.warn(`real picture: ${name} was patched again after the ambient occlusion; left as it is`);
  }
  const keys = Object.keys(realAoUniforms) as (keyof typeof realAoUniforms)[];
  for (const name of REAL_AO_LIBS) {
    const uniforms = THREE.ShaderLib[name].uniforms;
    for (const key of keys) if (uniforms[key] === realAoUniforms[key]) delete uniforms[key];
  }
  saved = null;
}

export function realAoInstalled(): boolean { return saved !== null; }

/** A real pass holds the patch while it lives (each pass once); the last release puts three's chunks back. */
export function holdRealAo(): () => void {
  installRealAo();
  holders++;
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    if (--holders === 0) { uninstallRealAo(); realAoMap.sourceTexture = null; realAoUniforms.soraRealAo.value.x = 0; }
  };
}

/** The number of passes holding the patch (tests). */
export function realAoHolders(): number { return holders; }

/**
 * GLSL for the trace pass (needs COMMON's viewDistance / depthUv and the trace pass's uniforms worldDepth, worldRect,
 * depthJitter, projection, traceSize): `soraAoEstimate(uv, distance, pixel)` is the texel's raw occlusion (1 open) by the
 * scalable ambient obscurance estimator (McGuire et al. 2012): `AO_SAMPLES` staggered points within `aoParams.x`
 * metres about the depth-normal plane, falloff (r^2 - d^2)^3, turned per texel and per frame.
 */
export const AO_SAMPLES = 6;
export const REAL_AO_ESTIMATE_GLSL = /* glsl */ `
uniform vec4 aoProjection;   // P[0], P[5], P[8], P[9]: view position from a uv and a view distance
uniform vec4 aoParams;       // x radius (m), y intensity, z bias (m per m of distance), w the frame's turn (0..1)
uniform float aoMaxPixels;   // the estimate's widest reach in trace texels
vec3 aoView( vec2 uv, float d ) { return vec3( ( uv * 2.0 - 1.0 + aoProjection.zw ) * d / aoProjection.xy, -d ); }
// A whole world texel, chosen the same way for every trace texel: a half-size trace texel's centre falls on the edge
// between two world texels, where a nearest lookup picks either (rows of false occlusion on flat ground).
float aoDistance( vec2 uv ) {
  vec2 at = depthUv( uv, worldRect, depthJitter ) / worldRect.zw - 0.5;
  return viewDistance( texelFetch( worldDepth, ivec2( floor( at + 1e-3 ) ), 0 ).r, projection );
}
uniform sampler2D aoSource;
vec3 soraAoEstimate( vec2 uv, float d, vec2 pixel ) {
  float radius = aoParams.x, r2 = radius * radius;
  float reach = min( radius * aoProjection.y * 0.5 * traceSize.y / d, aoMaxPixels );
  if ( reach < 1.0 ) return vec3(1.,0.,0.);
  vec2 texel = 1.0 / traceSize;
  vec3 p = aoView( uv, d );
  // The depth normal from the nearer neighbour on each axis (no bleeding across silhouettes).
  float l = aoDistance( uv - vec2( texel.x, 0.0 ) ), r = aoDistance( uv + vec2( texel.x, 0.0 ) );
  float b = aoDistance( uv - vec2( 0.0, texel.y ) ), t = aoDistance( uv + vec2( 0.0, texel.y ) );
  vec3 dx = abs( r - d ) < abs( l - d ) ? aoView( uv + vec2( texel.x, 0.0 ), r ) - p : p - aoView( uv - vec2( texel.x, 0.0 ), l );
  vec3 dy = abs( t - d ) < abs( b - d ) ? aoView( uv + vec2( 0.0, texel.y ), t ) - p : p - aoView( uv - vec2( 0.0, texel.y ), b );
  vec3 n = normalize( cross( dx, dy ) );
  if ( dot( n, p ) > 0.0 ) n = -n;
  // Interleaved gradient noise plus the frame's turn: neighbours and frames sample different directions.
  float turn = 6.2831853 * fract( 52.9829189 * fract( dot( pixel, vec2( 0.06711056, 0.00583715 ) ) ) + aoParams.w );
  float sum = 0.0, bias = aoParams.z * d;
  vec2 bounce = vec2(0.);
  for ( int i = 0; i < ${AO_SAMPLES}; i ++ ) {
    float a = ( float( i ) + 0.5 ) / ${AO_SAMPLES}.0;
    // Two offset triangles. Six samples over three full revolutions
    // landed on one diameter, printing the noise pattern on curved skin.
    float angle = turn + 2.0943951 * float(i) + (i < 3 ? 0.0 : 1.04719755);
    vec2 at = uv + vec2( cos( angle ), sin( angle ) ) * ( a * reach ) * texel;
    if ( at.x <= 0.0 || at.y <= 0.0 || at.x >= 1.0 || at.y >= 1.0 ) continue;
    vec3 v = aoView( at, aoDistance( at ) ) - p;
    float vv = dot( v, v ), vn = dot( v, n );
    float f = max( r2 - vv, 0.0 );
    if (vn <= bias || f <= 0.) continue;
    float weight = (vn - bias) / (vv + .008 * r2);
    sum += f * f * f * weight;
    // The same visible patch that blocks the sky also returns light.
    // Use its linear world colour at precisely the sampled depth texel,
    // excluding the car overlay, bloom and screen-space reflections.
    ivec2 cell = ivec2(floor(depthUv(at, worldRect, depthJitter) / worldRect.zw - .5 + 1e-3));
    vec3 incoming = max(texelFetch(aoSource, cell, 0).rgb, vec3(0.));
    // Bound feedback from hot lamps and subpixel highlights. The cosine
    // and radial falloff keep light on surfaces facing a nearby source.
    incoming /= 1. + .46 * max(incoming.r, max(incoming.g, incoming.b));
    float cosine = (vn - bias) * inversesqrt(vv + .008 * r2);
    bounce += (.78 * incoming.rb + .22 * incoming.gg) * cosine * (f / r2);
  }
  float visibility = max( 0.0, 1.0 - sum * aoParams.y * 5.0 / ( r2 * r2 * r2 * ${AO_SAMPLES}.0 ) );
  return vec3(visibility, bounce / ${AO_SAMPLES}.0);
}
`;

/**
 * Pure: the clip-space of `frame` (projection x view of the frame the map was estimated in) as seen from a view whose
 * camera-to-world matrix is `cameraWorld`: what `soraRealAoReproject` holds. Writes into `out`.
 */
export function aoReprojection(frameViewProjection: THREE.Matrix4, cameraWorld: THREE.Matrix4, out: THREE.Matrix4): THREE.Matrix4 {
  return out.multiplyMatrices(frameViewProjection, cameraWorld);
}
