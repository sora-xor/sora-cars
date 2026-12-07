import * as THREE from 'three';
import { isRealPicture } from './graphics';

// One entry per street lamp or shop. Store the indices of the pools reaching each 8 m square as
// two exact 24-bit integers (six four-bit indices per channel, zero terminates each list).
const POOLS = 11, GRID = 16, CELL = 8;
/**
 * The real picture's street-lamp distribution (round 26, LIGHT sets it from real/light.ts). x > 0: a road luminaire's
 * batwing: x is the share straight down, rising as the square of a smoothstep to its peak 60-70 degrees from nadir along
 * the road (where a wet road's long streaks are lit from). x < 0: the spot's own cone (the pool under the lamp) over a
 * flat skirt at -x of its peak, so the lamp still reaches the road and its paint between the pools and lights the long
 * streaks on the wet road. Both cut off toward the horizontal: z and w are the cos where the cut-off starts and ends; y
 * the cos the batwing's peak is reached at. x 0 keeps the spot's own cone alone. Read only by the real picture's
 * receivers; a lamp slot carries it when x is not 0 (its reach stored negative).
 */
export const streetLampProfile = { value: new THREE.Vector4(0, 0.423, 0.309, 0.139) };
const TEXELS = GRID * (GRID + 3);
type Receiver = 'diffuse' | 'steel';

/** A receiver reads one world-space tile, then gathers only its local sources. Wrapped grid
 * addresses can add candidates at a distant switchback. The full 3-D range test rejects them. */
function gather(receiver: Receiver, physical = false): string {
  // The real picture lights every receiver through the full BRDF: on wet ground the lamp's own specular is the long
  // streak down the film, and the diffuse pool stays soft.
  if (physical) receiver = 'steel';
  return /* glsl */ `
  {
    vec3 poolWorld = (vec4(-vViewPosition, 0.) * viewMatrix).xyz + cameraPosition;
    ivec2 tile = ivec2(floor(poolWorld.xz / ${CELL}.));
    if (all(greaterThanEqual(vec2(tile), soraPoolBounds.xy)) && all(lessThanEqual(vec2(tile), soraPoolBounds.zw))) {
      uvec2 list = uvec2(texelFetch(soraStreetPools, tile & ivec2(${GRID - 1}), 0).rg);
      ${receiver === 'diffuse' ? 'vec3 poolIrradiance = vec3(0.);' : ''}
      while (list.x != 0u) {
        int slot = int(list.x & 15u) - 1;
        list.x >>= 4;
        if (list.x == 0u) { list.x = list.y; list.y = 0u; }
        vec4 at = texelFetch(soraStreetPools, ivec2(slot, ${GRID}), 0);
        vec3 delta = at.xyz - poolWorld;
        float d2 = dot(delta, delta), relative = d2 * ${physical ? 'abs(at.w)' : 'at.w'};
        if (relative >= 1.) continue;
        vec3 dir = delta * inversesqrt(max(d2, 1.e-8));
        vec4 aim = texelFetch(soraStreetPools, ivec2(slot, ${GRID + 1}), 0);
        float cosine = dot(dir, aim.xyz);
        ${physical ? `// A street lamp's batwing or cone over a skirt (streetLampProfile), or the spot's own cone.
        bool soraBatwing = at.w < 0.;
        if (cosine <= (soraBatwing ? soraLampProfile.w : aim.w)) continue;
        vec4 source = texelFetch(soraStreetPools, ivec2(slot, ${GRID + 2}), 0);
        float shape = smoothstep(aim.w, source.w, cosine);
        if (soraBatwing) {
          float soraCut = smoothstep(soraLampProfile.w, soraLampProfile.z, cosine);
          float soraRise = 1. - smoothstep(soraLampProfile.y, 1., cosine);
          shape = soraLampProfile.x > 0. ? mix(soraLampProfile.x, 1., soraRise * soraRise) * soraCut
            : max(shape, -soraLampProfile.x * soraCut);
        }
        float edge = 1. - relative * relative;
        float energy = shape * edge * edge / max(.01, d2);` : `if (cosine <= aim.w) continue;
        vec4 source = texelFetch(soraStreetPools, ivec2(slot, ${GRID + 2}), 0);
        float edge = 1. - relative * relative;
        float energy = smoothstep(aim.w, source.w, cosine) * edge * edge / max(.01, d2);`}
        vec3 directionView = mat3(viewMatrix) * dir;
        ${receiver === 'diffuse' ? `poolIrradiance += source.rgb * (energy * max(dot(geometryNormal, directionView), 0.));`
          : `// Keep Three's one-sided response on the beam and posts. A wrapped albedo floor
        // would light the shaded side of the galvanized beam even in full daylight.
        IncidentLight poolLight;
        poolLight.direction = directionView; poolLight.color = source.rgb * energy; poolLight.visible = true;
        RE_Direct(poolLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);`}
      }
      ${receiver === 'diffuse' ? `// Irradiance times the receiver's Lambert reflectance. The road and wet paving's existing
      // pool dimmer follows this term, and their painted reflections remain view-dependent.
      reflectedLight.directDiffuse += poolIrradiance * BRDF_Lambert(material.diffuseContribution) * (1. - material.specularColor);` : ''}
    }
  }`;
}

/**
 * The near street's bounce pools supplement the round-23 night fill and spill. The source colour,
 * mount, throw, reach and daylight schedule come from the same fixtures as their wet-road paint.
 * One texture contains both an XZ index and the bounded emitters it points to. Upload once on a
 * change, even when many materials or cube-camera faces visit the field.
 */
export class StreetPoolField {
  private readonly data = new Float32Array(TEXELS * 4);
  private readonly texture = new THREE.DataTexture(this.data, GRID, GRID + 3, THREE.RGBAFormat, THREE.FloatType);
  private readonly sampler = { value: this.texture };
  private readonly bounds = { value: new THREE.Vector4(1, 1, 0, 0) };
  private readonly counts = new Uint8Array(GRID * GRID);
  private readonly radii = new Float32Array(POOLS);
  private readonly position = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly materials = new Set<THREE.MeshStandardMaterial>();
  private active = false;

  constructor() { this.texture.name = 'World-space street pools'; }

  get enabled(): boolean { return this.active; }
  set enabled(active: boolean) {
    if (this.active === active) return;
    this.active = active;
    for (const material of this.materials) material.needsUpdate = true;
  }

  /** Install after a receiver's own hooks. Off uses their exact source and cache key. */
  decorate(material: THREE.MeshStandardMaterial, receiver: Receiver = 'diffuse'): void {
    if (this.materials.has(material)) return;
    this.materials.add(material);
    const forget = () => { this.materials.delete(material); material.removeEventListener('dispose', forget); };
    material.addEventListener('dispose', forget);
    const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
    const baseKey = previousKey === THREE.Material.prototype.customProgramCacheKey ? () => previous.toString() : () => previousKey.call(material);
    const physical = isRealPicture();
    material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer);
      // Three reuses the latest uniforms table when switching back to a cached variant.
      shader.uniforms.soraPoolBounds = this.bounds;
      shader.uniforms.soraStreetPools = this.sampler;
      if (physical) shader.uniforms.soraLampProfile = streetLampProfile;
      if (!this.active) return;
      const end = '#include <lights_fragment_end>';
      if (!shader.fragmentShader.includes(end)) throw new Error('Unsupported material shader layout for street pools');
      shader.fragmentShader = 'uniform highp sampler2D soraStreetPools; uniform vec4 soraPoolBounds;\n'
        + (physical ? 'uniform vec4 soraLampProfile;\n' : '')
        + shader.fragmentShader.replace(end, gather(receiver, physical) + '\n' + end);
    };
    material.customProgramCacheKey = () => this.active ? `${baseKey()}:sora-street-pools-${receiver}-1${physical ? '-real' : ''}` : baseKey();
    material.needsUpdate = true;
  }

  /** Read the bounded, inverse-square shop and lamp fixtures after updating their world matrices.
   * Supply an empty bank for sources still drawn by Three. The two player headlights stay direct. */
  update(shops: readonly THREE.SpotLight[], lamps: readonly THREE.SpotLight[]): void {
    if (!this.active) return;
    let reindex = false, changed = false;
    for (let slot = 0; slot < POOLS; slot++) {
      const light = slot < shops.length ? shops[slot] : lamps[slot - shops.length];
      const radius = Math.fround(light && light.visible && light.intensity > 0 ? light.distance : 0);
      const was = this.radii[slot];
      if (radius !== was) { this.radii[slot] = radius; reindex = true; }
      if (!(radius > 0) || !light) continue;
      const p = this.position.setFromMatrixPosition(light.matrixWorld);
      const axis = this.aim.setFromMatrixPosition(light.target.matrixWorld).sub(p).normalize().negate();
      // The real picture's lamps carry its profile (streetLampProfile, batwing or skirt): their reach is stored negative.
      const batwing = slot >= shops.length && streetLampProfile.value.x !== 0 && isRealPicture();
      if (this.write(slot, GRID, p.x, p.y, p.z, (batwing ? -1 : 1) / (radius * radius))) reindex = true;
      if (this.write(slot, GRID + 1, axis.x, axis.y, axis.z, Math.cos(light.angle))) changed = true;
      const intensity = light.intensity, colour = light.color;
      if (this.write(slot, GRID + 2, colour.r * intensity, colour.g * intensity, colour.b * intensity,
        Math.cos(light.angle * (1 - light.penumbra)))) changed = true;
    }
    if (reindex) this.index();
    if (reindex || changed) this.texture.needsUpdate = true;
  }

  private write(slot: number, row: number, x: number, y: number, z: number, w: number): boolean {
    const i = (GRID * row + slot) * 4, data = this.data;
    x = Math.fround(x); y = Math.fround(y); z = Math.fround(z); w = Math.fround(w);
    if (data[i] === x && data[i + 1] === y && data[i + 2] === z && data[i + 3] === w) return false;
    data[i] = x; data[i + 1] = y; data[i + 2] = z; data[i + 3] = w;
    return true;
  }

  private index(): void {
    this.counts.fill(0); this.data.fill(0, 0, GRID * GRID * 4);
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (let slot = 0; slot < POOLS; slot++) {
      const radius = this.radii[slot];
      if (!(radius > 0)) continue;
      const at = (GRID * GRID + slot) * 4, x = this.data[at], z = this.data[at + 2];
      const x0 = Math.floor((x - radius) / CELL), x1 = Math.floor((x + radius) / CELL);
      const z0 = Math.floor((z - radius) / CELL), z1 = Math.floor((z + radius) / CELL);
      minX = Math.min(minX, x0); minZ = Math.min(minZ, z0);
      maxX = Math.max(maxX, x1); maxZ = Math.max(maxZ, z1);
      for (let tz = z0; tz <= Math.min(z1, z0 + GRID - 1); tz++) {
        for (let tx = x0; tx <= Math.min(x1, x0 + GRID - 1); tx++) {
          const tile = (tz & (GRID - 1)) * GRID + (tx & (GRID - 1)), count = this.counts[tile]++;
          const channel = count < 6 ? 0 : 1;
          this.data[4 * tile + channel] += (slot + 1) << ((count % 6) * 4);
        }
      }
    }
    if (maxX < minX) this.bounds.value.set(1, 1, 0, 0);
    else this.bounds.value.set(minX, minZ, maxX, maxZ);
  }

  dispose(): void { this.texture.dispose(); this.materials.clear(); }
}
