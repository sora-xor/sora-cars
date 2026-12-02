import * as THREE from 'three';

/**
 * The guard rail's W-beam by daylight (finish pass, round twenty-two). As dark, mostly metallic steel the beam took
 * its tone from the dim environment: a bright highlight where its upper fold mirrors the sky toward the camera
 * (Irohazaka), one flat dark bar everywhere else (Nara's sunlit rails), where the dry repaints separate a lighter upper
 * fold from the trough and the lower fold. Galvanized zinc is a lighter, half-metallic grey: by day the beam keeps the
 * steel's highlight (the same smoothness, a brighter base) and its folds take the sun and the sky by their own normals.
 *
 * - A matte finish (`#7f868c`, metalness .3, roughness .7) shaded the folds as well but lost the highlight: Umagaeshi's
 *   and the maples' pale rails turned dull grey, visibly so at race size.
 * - Paler (`#a9adb2`) the lit fold went near-white cream.
 * - The posts keep the steel: with any lighter finish their broad faces turned to pale slabs in the sun.
 * - After dark and at dusk the share is 0 and the beam is back on the posts' own material (setRailBeam).
 */
export const RAIL_STEEL = { color: '#727b80', metalness: 0.65, roughness: 0.55 } as const;
export const RAIL_DAY = { color: '#8d9399', metalness: 0.5, roughness: 0.5 } as const;

const day = new THREE.Color(RAIL_DAY.color);

/** How far the beam takes its day finish: a late-day route's golden hours or a spring dawn, whichever is further. */
export function railDayShare(golden: number, sunrise: number): number {
  const share = Math.max(Number.isFinite(golden) ? golden : 0, Number.isFinite(sunrise) ? sunrise : 0);
  return THREE.MathUtils.clamp(share, 0, 1);
}

/** Sets the beam's material between the steel (0) and the day finish (1). */
export function applyRailFinish(material: THREE.MeshStandardMaterial, share: number): void {
  const t = Number.isFinite(share) ? THREE.MathUtils.clamp(share, 0, 1) : 0;
  material.color.set(RAIL_STEEL.color).lerp(day, t);
  material.metalness = THREE.MathUtils.lerp(RAIL_STEEL.metalness, RAIL_DAY.metalness, t);
  material.roughness = THREE.MathUtils.lerp(RAIL_STEEL.roughness, RAIL_DAY.roughness, t);
}

/**
 * Puts the beam mesh on its day finish, or back on the posts' steel. With no share the beam uses the posts' own
 * material, as built: three.js orders opaque draws by material first and by depth only within one, so a second
 * material, even with the steel's exact values, changed the order the posts and the beam draw in, and with it a few
 * art cells where they meet (two at Nara Park, two to seven elsewhere with the materials created in another order;
 * counted against the shared material in one capture run). Sharing it, night and the switch's 0 are the frame as built.
 */
export function setRailBeam(rails: THREE.Mesh, steel: THREE.Material, beam: THREE.MeshStandardMaterial, share: number): void {
  const t = Number.isFinite(share) ? THREE.MathUtils.clamp(share, 0, 1) : 0;
  const material = t > 0 ? beam : steel;
  if (rails.material !== material) rails.material = material;
  if (t > 0) applyRailFinish(beam, t);
}
