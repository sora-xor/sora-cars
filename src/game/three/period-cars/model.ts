import { dressDriver } from '../real/driver-seat';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BONNET_FACING, projectCarDecal, ROOF_FACING } from '../car-decal';
import { TINT_HEX, buildColours, resolvedBuild, type CarBuild, type Tint } from '../../car-builds';
import type { CarModel } from '../car';
import { BODY_SPECS, type ProceduralBody } from './bodies';
import { bodyBadges } from './body-badges';
import { TINT } from './trim';
import { sportsSeats } from './sports-seats';
import { handwheel } from './handwheel';
import { instrumentPanel } from './instrument-panel';
import { cabinLining } from './footwell';
import { cabinFinish, linkSteering } from '../real/car-cabin';
import { addDetailLevels, selectDetailByScreen } from '../detail-levels';
import { HACHIROKU_FRAME } from './hachiroku';
import { adjusterFinish, fittedLampFinish, fittedTailFinish, lampFinish, tailFinish } from './headlamps';
import { flareTrack, kitPieces, wheelGeometry, type KitPiece } from './kit';
import { wheelTrimMaterial } from './wheel-roundel';
import { radialMaterial, TYRE_RADIUS, TYRE_WIDTH } from './radial';
import { applyFinish, stripeShader, stripeUniforms, type StripeFrame } from './paint';
import { NO_PART, PART, PART_COUNT, bodyTemplate, type BodyFrame, type BodyTemplate, type PieceMaterial } from './shell';
import { EMBLEM_ROUGHNESS, EMBLEM_SKY } from '../sora-emblem';
import { carFittings, fittingsFinish, fittingsMaterial } from '../real/car-fittings';
import { engineCover, lampCarriers } from '../real/car-urushi';
import { brakeFinish, discFinish, garageRimFinish, wheelFinish } from '../real/car-wheels';
import { WheelExposure } from '../real/wheel-exposure';
import { mountRunningGear } from '../real/car-running-gear';
import { fixedCarFinish, registerPeriodRacer } from '../real/car-batches';
import { wiperFinish } from '../real/wipers';
import { enamelLight, fitGlazing, fitRoadWear, illustratedPart, lensLighting } from '../real/car-enamel';
import { isRealPicture } from '../graphics';

/**
 * A period car built to order: a procedural body (shell.ts) with the build's paint, stripes, wheels, kit, lights and
 * stance, the exact SORA flag on its doors and the emblem on its roof and bonnet, and a seated driver. It answers the
 * race exactly as the detailed hachiroku does (car.ts CarModel): paint, fade, wheels, lamps, boost and breakaway panels.
 */
export interface CarDecals {
  /** Round 27: no flag for the real picture's parked cars (real/parked-cars.ts). */
  readonly flag?: THREE.Texture; readonly wordmark?: THREE.Texture; readonly emblem?: THREE.Texture; readonly strip?: THREE.Texture; readonly plate?: THREE.Texture;
  /** A racing number's roundel (1 to 99), drawn in the browser (fleet.ts raceNumberTexture). */
  readonly number?: (value: number) => THREE.Texture;
}
/** How a car's materials take the race's screen-door fade and lamp cap (asset-car.ts addDissolve). */
export type Dissolve = (material: THREE.Material, opacity: { value: number }, extra?: { compile: (shader: THREE.WebGLProgramParametersWithUniforms) => void; key: string }) => void;
export interface PeriodCarHooks {
  /** Parked geometry is merged in body space and has no individual axle pivots. */
  readonly parked?: boolean;
  readonly dissolve: Dissolve;
  /** Registers paint, emblems and underglow for the night's street light; returns the release. */
  readonly night: (paint: THREE.MeshStandardMaterial[], emblems: THREE.MeshStandardMaterial[], glows?: THREE.Material[]) => () => void;
}

/** Stance: body drop (m), wheel camber (rad). */
export const STANCE = { stock: { drop: 0, camber: 0 }, low: { drop: -0.045, camber: 0.03 }, oni: { drop: -0.05, camber: 0.2 }, rally: { drop: 0.045, camber: 0 } } as const;

/** `bonnet` overrides the bonnet's top (the licensed hachiroku's, hachiroku.ts). */
export function stripeFrame(frame: BodyFrame, bonnet?: StripeFrame['bonnet']): StripeFrame {
  const rear = frame.tail + 0.2, front = frame.nose - 0.2, [h0, h1] = frame.hood;
  return { belt: [rear, frame.belt(rear), front, frame.belt(front)], sill: frame.sill, lowerLine: frame.lowerLine, front: frame.front, rear: frame.rear,
    bonnet: bonnet ?? [h0, frame.front + 0.05, frame.half((h0 + h1) / 2) - 0.09, frame.bumpers.front[1] + 0.05] };
}

export function tintGlass(material: THREE.MeshStandardMaterial, tint: Tint): void {
  const [opacity, metalness] = TINT[tint];
  material.color.set(TINT_HEX[tint]); material.opacity = opacity; material.metalness = metalness; material.roughness = metalness ? 0.06 : 0.075;
}
/** Tail lamps' glow, cruising and braking: smoked lenses glow darker. */
export const tailGlow = (build?: CarBuild): readonly [number, number] => build?.tails === 'smoked' ? [1.1, 2.6] : [1.8, 3.2];
/** Headlamp bulbs: the lens and its glow. */
export const headLamp = (build?: CarBuild) => build?.headlights === 'yellow' ? { color: '#f3d36e', emissive: '#ffc43c' } : { color: '#f6eee0', emissive: '#ffedd4' };
/**
 * Round 25 (cars, carWheelFinish): satin alloy that the sun, the sky and the lamps light, so a rim reads silver against
 * its black tyre as the paintings draw it. At the stock metalness (0.75-0.8) a rim mirrored the dark road under the car
 * and merged with its tyre into one dark disc. Each rim keeps its stock finish on userData (a capture's before | after).
 */
export const RIM_FINISH = { metalness: 0.35, roughness: 0.42 } as const;
export function setRimFinish(material: THREE.MeshStandardMaterial, on: boolean): void {
  // `lift` brightens a rim whose map is dark gunmetal (the detailed coupe's), so it reads as the paintings' silver.
  const stock = material.userData.stockFinish as { metalness: number; roughness: number; color?: THREE.Color; lift?: number } | undefined;
  if (!stock) return;
  material.metalness = on ? Math.min(stock.metalness, RIM_FINISH.metalness) : stock.metalness;
  material.roughness = on ? Math.max(stock.roughness, RIM_FINISH.roughness) : stock.roughness;
  if (stock.color) material.color.copy(stock.color).multiplyScalar(on ? stock.lift ?? 1 : 1);
}
/**
 * Round 25 (cars, carFxPaint): a boost flame rooted at its nozzle (the pulse stretches each flame along its own axis;
 * pulsing the exhaust group moved the root about 0.3 m, the flame's whole length), longer, white-hot at the nozzle and
 * deep blue at its tip (vertex colours on the cone, root at z 0, tip toward -z). Off: one cyan cone as before.
 */
export const BOOST_FLAME = { length: 1.45, root: [0.92, 0.98, 1] as const, tip: [0.16, 0.42, 1] as const } as const;
export function flameColours(geometry: THREE.BufferGeometry): void {
  const position = geometry.getAttribute('position'), colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const t = THREE.MathUtils.clamp(-position.getZ(i) / 0.38, 0, 1);
    for (let c = 0; c < 3; c++) colours[i * 3 + c] = THREE.MathUtils.lerp(BOOST_FLAME.root[c]!, BOOST_FLAME.tip[c]!, t);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
}
/** Switch a flame material between the painted (vertex-coloured, white) and the original cyan look. */
export function setFlamePaint(material: THREE.MeshBasicMaterial, on: boolean): void {
  if (material.vertexColors === on) return;
  material.vertexColors = on; material.color.set(on ? '#ffffff' : '#72d0ff'); material.needsUpdate = true;
}
/** The pulse of a boosting flame (or the exhaust group's z scale, off). */
export function flamePulse(now: number, boosting: boolean, painted: boolean): number {
  return boosting ? (painted ? BOOST_FLAME.length : 1) * (0.9 + Math.sin(now * 37) * 0.14) : 1;
}
/** How bright the underglow's pool of light is: faint by day, full after dark (asset-car.ts carNight). */
export const neonGlowOpacity = (night: number) => 0.3 + 0.7 * THREE.MathUtils.clamp(night, 0, 1);

/** One car's materials, named as the detailed model's are so the pixel-art car stages read plates, lamps and glass. */
export function carMaterials(build: CarBuild, detailedTyre = true): Record<PieceMaterial, THREE.MeshStandardMaterial> {
  const colours = buildColours(build);
  const physical = (name: string, color: string) => { const m = new THREE.MeshPhysicalMaterial({ name, color }); m.envMapIntensity = 1; return m; };
  const paint = physical('Primary', colours.paint); applyFinish(paint, colours.finish);
  const lower = physical('Secondary', colours.lower ?? colours.paint); applyFinish(lower, colours.lower ? 'solid' : colours.finish);
  if (colours.lower) { lower.roughness = 0.34; lower.clearcoat = 0.7; lower.clearcoatRoughness = 0.2; }
  // Black plastic aero; body-coloured aero is drawn in the paint itself (model.ts and asset-car.ts pick the material).
  const aero = physical('Trim2', '#22252b'); aero.roughness = 0.42; aero.clearcoat = 0.4;
  const ski = physical('Ski', '#d83a2e'); ski.roughness = 0.28; ski.clearcoat = 0.8;
  const standard = (name: string, parameters: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ name, ...parameters });
  const lens = (name: string, color: string, emissive: string, intensity: number) => {
    const m = new THREE.MeshPhysicalMaterial({ name, color, emissive, emissiveIntensity: intensity, roughness: 0.13, clearcoat: 0.7, clearcoatRoughness: 0.13 });
    m.transparent = true; m.opacity = 0.9; m.depthWrite = false; return m;
  };
  const glass = new THREE.MeshPhysicalMaterial({ name: 'Windows', color: '#33444f', roughness: 0.075, metalness: 0, transparent: true, opacity: 0.36, depthWrite: false });
  tintGlass(glass, build.tint);
  const head = headLamp(build), smoked = build.tails === 'smoked';
  const rim = standard('RimMaterial', { color: colours.wheel, metalness: build.wheelColour === 'white' ? 0.2 : 0.75, roughness: build.wheelColour === 'white' ? 0.4 : 0.3 });
  rim.userData.stockFinish = { metalness: rim.metalness, roughness: rim.roughness };
  setRimFinish(rim, true);
  const mirror = standard('Mirror', { color: '#bdcbd3', roughness: .055, metalness: .93 });
  mirror.defines = { ...mirror.defines, SORA_FITTED_MIRROR: 1 };
  return {
    paint, lower, aero, ski, mirror,
    under: standard('Shadow', { color: '#121317', roughness: 0.92, side: THREE.DoubleSide }),
    trim: standard('Trim1', { color: '#1b1d22', roughness: 0.55, metalness: 0.1 }),
    chrome: standard('Reflector', { color: '#c9ccd0', metalness: 0.9, roughness: 0.16 }),
    glass,
    head: lens('LampCovers', head.color, head.emissive, 1.8),
    tail: lens('LampCovers', smoked ? '#4c1418' : '#c0202c', '#ff2a2a', tailGlow(build)[0]),
    tailFrame: standard('TailightFrame', { color: '#141418', roughness: 0.45, metalness: 0.2 }),
    amber: lens('Indicator', '#e08a26', '#ff9a30', 0.25),
    reverse: lens('Reverse', smoked ? '#3c3c3e' : '#e8e8e4', '#ffffff', 0.05),
    fittings: fittingsMaterial(),
    plate: standard('LicensePlate', { color: '#fff5d9', roughness: 0.6 }),
    interior: standard('Interior', { color: '#1d1c22', roughness: 0.95, side: THREE.DoubleSide }),
    seat: standard('Interior', { color: '#2a2832', roughness: 0.98 }),
    tyre: radialMaterial(detailedTyre),
    rim,
    wheelTrim: wheelTrimMaterial(),
    disc: standard('Brake_Disc', { color: detailedTyre ? '#ffffff' : '#56585c', vertexColors: detailedTyre, metalness: 0.7, roughness: 0.42 }),
    caliper: standard('BrakeCaliper', { color: detailedTyre ? '#ffffff' : '#a8262a', vertexColors: detailedTyre, roughness: 0.4, metalness: 0.2 }),
    neon: standard('Neon', { color: '#101013', emissive: colours.neon ?? '#000000', emissiveIntensity: 2.6, roughness: 0.4 }),
  };
}

let glowMask: THREE.DataTexture | null = null;
/** A soft rounded rectangle: full under the car, fading out past its sides and ends. Shared by every car. */
function neonGlowMask(): THREE.DataTexture {
  if (glowMask) return glowMask;
  const width = 64, height = 128, data = new Uint8Array(width * height * 4);
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    const s = Math.abs((i + 0.5) / width * 2 - 1), t = Math.abs((j + 0.5) / height * 2 - 1);
    const d = Math.min(1, Math.hypot(Math.max(0, s - 0.5) / 0.5, Math.max(0, t - 0.72) / 0.28)), a = Math.round(255 * (1 - d) ** 2);
    data.set([a, a, a, a], (j * width + i) * 4);
  }
  glowMask = new THREE.DataTexture(data, width, height);
  glowMask.magFilter = glowMask.minFilter = THREE.LinearFilter; glowMask.needsUpdate = true;
  return glowMask;
}
/**
 * Underglow's pool of light on the road round the car, drawn additively at the tyres' contact plane (it stays on the
 * road whatever the stance). Transparent, so the pixel-art pass keeps the road under it world-anchored.
 */
export function neonGlow(frame: BodyFrame, colour: string): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  const geometry = new THREE.PlaneGeometry(2 * (frame.half(0) + 0.45), frame.front - frame.rear + 0.7);
  geometry.rotateX(-Math.PI / 2); geometry.translate(0, 0.02, (frame.front + frame.rear) / 2);
  const material = new THREE.MeshBasicMaterial({ name: 'Neon glow', color: colour, alphaMap: neonGlowMask(), transparent: true, opacity: neonGlowOpacity(0),
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const mesh = new THREE.Mesh(geometry, material); mesh.name = 'Neon underglow'; mesh.castShadow = mesh.receiveShadow = false;
  return mesh;
}

/** A racing number's roundel (m across), on each side between the front door and the rear wheel. */
export const NUMBER_SIZE = 0.23;

// The coupe has a deeper footwell than the other cars. Lift the feet
// using the hips, keeping the pedal angle, hands and seated height fixed.
function fitFootwell(driver: THREE.Object3D, sill: number) {
  const sole = new THREE.Box3().setFromObject(driver).min.y;
  const clearance = sill + .018 - sole;
  if (clearance <= 0) return;
  const axis = new THREE.Vector3(1, 0, 0);
  for (const side of ['L', 'R']) {
    const hip = driver.getObjectByName('upperleg01' + side);
    const foot = driver.getObjectByName('foot' + side);
    if (!hip?.parent || !foot?.parent) continue;
    const reach = foot.getWorldPosition(new THREE.Vector3()).z - hip.getWorldPosition(new THREE.Vector3()).z;
    if (reach <= 0) continue;
    const raise = new THREE.Quaternion().setFromAxisAngle(axis, -Math.asin(Math.min(.22, clearance / reach)));
    const ankle = foot.getWorldQuaternion(new THREE.Quaternion());
    const thigh = hip.getWorldQuaternion(new THREE.Quaternion()).premultiply(raise);
    hip.quaternion.copy(hip.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(thigh));
    foot.quaternion.copy(foot.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(ankle));
  }
}

// A grid of identical cars can request the same casting before its first
// simplification has finished. Keep full detail available while it loads.
const preparedControls = new WeakSet<THREE.BufferGeometry>();
function fitControlDetail(mesh: THREE.Mesh) {
  const geometry = mesh.geometry;
  if (!preparedControls.has(geometry)) {
    preparedControls.add(geometry);
    void addDetailLevels(geometry, { keepSourceIndex: true }).catch(error => {
      console.warn('The controls retain their full geometry.', error);
    });
  }
  selectDetailByScreen(mesh);
}

/** A procedural period car, ready to race. `driver` is a seated driver posed for the hachiroku's cabin. */
export function createPeriodCar(body: ProceduralBody, build: CarBuild, decals: CarDecals, hooks: PeriodCarHooks, driver?: THREE.Object3D, driverSeat?: THREE.Vector3, slot = 0): CarModel {
  const spec = BODY_SPECS[body], template = bodyTemplate(body, isRealPicture(), !hooks.parked), frame = template.frame, resolved = resolvedBuild(build);
  const detailedTyre = !hooks.parked, rolling = detailedTyre && isRealPicture();
  const colours = buildColours(build), materials = carMaterials(build, detailedTyre), opacity = { value: 1 };
  const bodyGroup = new THREE.Group(); bodyGroup.name = 'Body';
  const seats = rolling ? sportsSeats(template, materials.seat, bodyGroup.matrixWorld) : undefined;
  const lining = rolling ? cabinLining(template, materials.interior) : undefined;
  // A transparent pane with no opaque triangle behind it otherwise
  // leaves a hole in the private vehicle depth buffer. Preserve the
  // chosen window tint and the glass surface independently.
  if (rolling) {
    fitGlazing(materials.glass, false);
    for (const cover of [materials.head, materials.amber, materials.tail, materials.reverse]) {
      cover.depthWrite = true;
      cover.blending = THREE.NoBlending;
    }
  }
  const wipers = { value: 0 };
  const stripes = stripeUniforms(build, colours.stripe, stripeFrame(frame));
  hooks.dissolve(materials.paint, opacity, stripeShader(stripes));
  const rubber = illustratedPart('moulding');
  const trimFinish = {
    key: rubber.key + '-' + adjusterFinish.key,
    compile(shader: THREE.WebGLProgramParametersWithUniforms) {
      adjusterFinish.compile(shader);
      rubber.compile(shader);
    },
  };
  const rollingFinishes: Partial<Record<PieceMaterial, Parameters<Dissolve>[2]>> = rolling
    ? { wheelTrim: garageRimFinish, rim: garageRimFinish, tyre: wheelFinish, disc: discFinish, caliper: brakeFinish, seat: seats,
      // The front plate has no lamp of its own: as plain paint it fell to black between the headlamps.
      plate: illustratedPart('transfer'),
      trim: wiperFinish(body, wipers, trimFinish), tailFrame: rubber, aero: rubber, chrome: rubber, interior: cabinFinish('InteriorPlastic2', bodyGroup.matrixWorld, { value: 0 }, enamelLight, lensLighting) } : {};
  if (!hooks.parked) {
    rollingFinishes.head = rollingFinishes.amber = rolling ? fittedLampFinish : lampFinish;
    rollingFinishes.tail = rollingFinishes.reverse = rolling ? fittedTailFinish : tailFinish;
  }
  for (const key of Object.keys(materials) as PieceMaterial[]) {
    const material = materials[key];
    if (key !== 'paint') hooks.dissolve(material, opacity, key === 'fittings' ? fittingsFinish : rollingFinishes[key]);
    if (key === 'plate' && decals.plate) material.map = decals.plate;
  }
  const group = new THREE.Group(); group.name = `SORA ${body} ${build.paint}`;
  group.userData.asset = `SORA ${body}`; group.userData.build = build;
  group.add(bodyGroup);
  const stance = STANCE[build.stance];
  bodyGroup.position.y = stance.drop;
  const parted: THREE.Mesh[] = [], shadowMeshes: THREE.Mesh[] = [];
  // Body-coloured aero is painted with the body, stripes and all.
  const materialOf = (material: PieceMaterial) => material === 'aero' && build.aeroColour === 'body' ? materials.paint : materials[material];
  const addPiece = (parent: THREE.Object3D, material: PieceMaterial, part: number, geometry: THREE.BufferGeometry, name: string) => {
    const mesh = new THREE.Mesh(geometry, materialOf(material)); mesh.name = name;
    mesh.castShadow = !['glass', 'head', 'tail', 'amber', 'reverse', 'interior', 'fittings'].includes(material); mesh.receiveShadow = true;
    if (seats && material === 'seat') mesh.castShadow = false;
    if (material === 'glass') mesh.renderOrder = 1;
    mesh.userData.part = part;
    if (part !== NO_PART) parted.push(mesh);
    if (mesh.castShadow) shadowMeshes.push(mesh);
    parent.add(mesh);
    return mesh;
  };
  for (const piece of template.pieces) {
    const geometry = seats && piece.material === 'seat' ? seats.geometry
      : lining && piece.material === 'interior' ? lining : piece.geometry;
    addPiece(bodyGroup, piece.material, piece.part, geometry, `${body} ${piece.material}`);
  }
  const kit: KitPiece[] = kitPieces(body, frame, build, { parked: !!hooks.parked });
  const fittings = isRealPicture() && carFittings();
  if (fittings) {
    const face = template.pieces.find(piece => piece.material === 'plate' && piece.part === PART.rearPlate)!;
    kit.push({ material: 'fittings', part: PART.rearPlate, geometry: fittings.onPlate(face.geometry) });
    if (rolling) {
      const front = template.pieces.find(piece => piece.material === 'plate' && piece.part === PART.frontPlate)!;
      kit.push({ material: 'fittings', part: PART.frontPlate, geometry: fittings.onPlate(front.geometry) });
    }
  }
  const kakeru = rolling && body === 'kakeru';
  const vents = kakeru && engineCover();
  if (vents) kit.push({ material: 'fittings', part: PART.trunk, geometry: vents });
  for (const piece of kit) addPiece(bodyGroup, piece.material, piece.part, piece.geometry,
    piece.geometry === vents ? 'Kakeru engine grille' : `Kit ${piece.material}`);
  const lamps = kakeru && lampCarriers(build.tails === 'smoked');
  if (lamps) addPiece(bodyGroup, 'fittings', NO_PART, lamps, 'Kakeru lamp carriers');

  // The supplied flag on both doors, SORA's emblem centred on the roof and the bonnet, the club strip on the backlight
  // (and the windscreen's banner), and the build's racing numbers.
  const decalMaterial = (map: THREE.Texture, finish: 'roundel' | 'club' | 'transfer' = 'transfer') => {
    const emissive = finish === 'roundel';
    // The emblem (emissive) is matte, so a bright sky cannot wash its red disc out (asset-car.ts).
    const material = new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: emissive ? 0.5 : 0.03, roughness: emissive ? EMBLEM_ROUGHNESS : 0.42, metalness: 0.02,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      ...(emissive ? { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0, envMapIntensity: EMBLEM_SKY } : {}) });
    hooks.dissolve(material, opacity, isRealPicture() ? illustratedPart(finish) : undefined); return material;
  };
  const flagMaterial = decals.flag ? decalMaterial(decals.flag) : null, emblemMaterial = decals.emblem ? decalMaterial(decals.emblem, 'roundel') : null;
  const wordmarkMaterial = decals.wordmark ? decalMaterial(decals.wordmark) : null;
  const stripMaterial = decals.strip ? decalMaterial(decals.strip, 'club') : null;
  const numberMaterial = build.number > 0 && decals.number ? decalMaterial(decals.number(build.number)) : null;
  const patches = bodyDecals(template, frame, { wordmark: !!wordmarkMaterial, emblem: !!decals.emblem, strip: !!decals.strip, banner: build.banner, number: !!numberMaterial });
  for (const { mesh, material, part } of patches) {
    const target = material === 'flag' ? flagMaterial : material === 'emblem' ? emblemMaterial
      : material === 'wordmark' ? wordmarkMaterial : material === 'number' ? numberMaterial : stripMaterial;
    if (!target) { mesh.geometry.dispose(); continue; }
    mesh.material = target; mesh.userData.part = part; if (part !== NO_PART) parted.push(mesh);
    bodyGroup.add(mesh);
  }
  // Race pins share the stationary hardware lighting and the car's fade.
  const badges = hooks.parked ? null : bodyBadges(body);
  if (badges) {
    hooks.dissolve(badges.material, opacity, isRealPicture() ? fittingsFinish : undefined);
    bodyGroup.add(badges);
  }
  // Underglow lights the road round the car.
  const glow = colours.neon ? neonGlow(frame, colours.neon) : null;
  if (glow) { hooks.dissolve(glow.material, opacity); group.add(glow); }
  const release = hooks.night([materials.paint, materials.lower], emblemMaterial ? [emblemMaterial] : [], glow ? [glow.material] : []);

  let occupant: ReturnType<typeof dressDriver> | undefined;
  if (driver) {
    // The driver is seated for the hachiroku's cabin: move them to this body's seat.
    const seat = new THREE.Vector3(...spec.seat), from = driverSeat ?? new THREE.Vector3(...HACHIROKU_FRAME.seat);
    driver.position.add(seat.sub(from));
    // The authored pose grips the centreline. Seat the fingers one grip
    // radius forward so they curl around the rim before binding the arms.
    if (seats && !driverSeat) driver.position.z -= .08;
    if (!driverSeat) fitFootwell(driver, spec.sill);
    bodyGroup.add(driver);
    occupant = dressDriver(driver, slot, bodyGroup.matrixWorld, decals.emblem, opacity, hooks.dissolve, !!seats && !driverSeat);
  }

  const controls = rolling ? handwheel(frame, bodyGroup.matrixWorld) : undefined;
  const panel = rolling ? instrumentPanel(frame, bodyGroup.matrixWorld, body) : undefined;
  for (const part of [controls, panel]) {
    if (!part) continue;
    hooks.dissolve(part.mesh.material, opacity, part.finish);
    fitControlDetail(part.mesh);
    bodyGroup.add(part.mesh);
  }
  const steerCabin = controls && linkSteering(controls.mesh, driverSeat ? undefined : driver, controls.column);

  // Wheels: each steers on its own group, turns about its axle, and leans with the stance's camber.
  const w = spec.wheels, track = w.track + flareTrack(build, spec.blisters);
  const wheels = wheelGeometry(resolved.wheels as Exclude<typeof resolved.wheels, 'stock'>, w.radius, w.width, false, detailedTyre);
  // The dark slots between a wheel's vanes turn with it. In the body's trim they carried no wheel tag, so the shutter
  // left them sharp over the blurred disc.
  const slots = rolling ? new THREE.MeshStandardMaterial({ name: materials.trim.name, color: '#0c0d10', roughness: .7, metalness: .1 }) : null;
  if (slots) hooks.dissolve(slots, opacity, garageRimFinish);
  const wheelGroups = [[1, w.front], [-1, w.front], [1, w.rear], [-1, w.rear]].map(([side, z], index) => {
    const steering = new THREE.Group(), orientation = new THREE.Group(), spin = new THREE.Group();
    steering.name = ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'][index]!;
    steering.position.set(side! * track, w.radius, z!); steering.rotation.z = -side! * stance.camber;
    orientation.rotation.y = side! > 0 ? 0 : Math.PI;
    steering.add(orientation); orientation.add(spin); group.add(steering);
    for (const piece of wheels.spin) {
      const mesh = addPiece(spin, piece.material, NO_PART, piece.geometry, `Wheel ${piece.material}`);
      if (slots && piece.material === 'trim') mesh.material = slots;
      // Keep the shader's radial coordinates in metres on the reference carcass.
      if (piece.material === 'tyre' && detailedTyre) mesh.scale.set(w.width / TYRE_WIDTH, w.radius / TYRE_RADIUS, w.radius / TYRE_RADIUS);
    }
    for (const piece of wheels.fixed) addPiece(orientation, piece.material, NO_PART, piece.geometry, `Brake ${piece.material}`);
    return { steering, spin, front: index < 2, side: side! };
  });
  const exposure = rolling && new WheelExposure(group, wheelGroups[0]!.steering.position, wheelGroups[2]!.steering.position, w.radius, stance.camber);
  if (exposure) {
    registerPeriodRacer(group, bodyGroup, opacity);
    // Paint, wipers, tyres and instruments retain their own controls.
    for (const finish of [materials.under,materials.mirror,materials.chrome,materials.tailFrame,
      materials.fittings,materials.aero,materials.wheelTrim,materials.disc,materials.caliper]) fixedCarFinish(finish);
    if (badges) fixedCarFinish(badges.material);
    if (slots) fixedCarFinish(slots, 'WheelSlots');
    exposure.fitTyre(materials.tyre);
    fitRoadWear(materials.paint, frame, slot);
    fitRoadWear(materials.lower, frame, slot);
    mountRunningGear(group, bodyGroup, frame, materials.fittings);
  }
  group.userData.tyreContacts = wheelGroups.map(wheel => [wheel.steering.position.x, 0, wheel.steering.position.z]);
  group.userData.rearTyreContacts = group.userData.tyreContacts.slice(2);

  // Boost: flames from the tailpipes (the takeyari's tips stand high).
  const flameMaterial = new THREE.MeshBasicMaterial({ color: '#72d0ff', transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  hooks.dissolve(flameMaterial, opacity);
  const exhaust = new THREE.Group(); exhaust.name = 'Boost exhaust'; exhaust.visible = false;
  const flameGeometry = new THREE.ConeGeometry(0.064, 0.38, 12, 1, true); flameGeometry.rotateX(-Math.PI / 2); flameGeometry.translate(0, 0, -0.19);
  flameColours(flameGeometry);
  let flamePaint = false;
  const tailpipes: [number, number, number, number][] = resolved.exhaust === 'takeyari'
    ? [[-0.5 - 0.154, Math.max(0.17, spec.bumpers.rear[0] - 0.02) + 1.15, spec.rear - 0.85, -0.9], [-0.5 + 0.154, Math.max(0.17, spec.bumpers.rear[0] - 0.02) + 1.15, spec.rear - 0.85, -0.9]]
    : [[-0.5, Math.max(0.17, spec.bumpers.rear[0] - 0.02), spec.rear - 0.05, 0]];
  for (const [x, y, z, pitch] of tailpipes) { const flame = new THREE.Mesh(flameGeometry, flameMaterial); flame.position.set(x, y, z); flame.rotation.x = pitch; exhaust.add(flame); }
  bodyGroup.add(exhaust);

  let lastTime: number | null = null, angle = 0, lastColor = '', lastDetached = -1;
  const thrown = new Map<number, THREE.BufferGeometry[]>(), tails = tailGlow(build);
  // The pixel-art car stage draws the rear lamps from this (pixel-art/cars.ts): lit wider under braking, darker when smoked.
  const tailLamp = { braking: false, smoked: build.tails === 'smoked' }; group.userData.tailLamp = tailLamp;
  const car: CarModel = {
    group,
    setDriver: occupant?.setDriver,
    cockpit: controls ? { hub: controls.column.hub, body, drop: stance.drop, wipers, grip: steerCabin?.grip } : undefined,
    setFinish(wheels, flame) { setRimFinish(materials.rim, wheels); flamePaint = flame; setFlamePaint(flameMaterial, flame); },
    setDamage(detached) {
      if (detached === lastDetached) return;
      lastDetached = detached;
      if (rolling) group.userData.detached = detached;
      for (const mesh of parted) mesh.visible = !(Math.floor(detached / 2 ** mesh.userData.part) % 2 === 1);
    },
    breakPart(bit) {
      if (bit < 0 || bit >= PART_COUNT) return null;
      // The panel's own pieces, and the build's parts bolted to it (a lip on the bumper, a wing on the boot, mirrors).
      const part = template.breakage[bit]!, bolted = kit.filter(piece => piece.part === bit);
      if (!part.pieces.length && !bolted.length) return null;
      const bounds = new THREE.Box3();
      for (const piece of bolted) { piece.geometry.computeBoundingBox(); bounds.union(piece.geometry.boundingBox!); }
      const centre = part.pieces.length ? new THREE.Vector3(...part.centre) : bounds.getCenter(new THREE.Vector3());
      const object = new THREE.Group(); object.name = `Broken-off panel ${bit}`;
      const add = (geometry: THREE.BufferGeometry, material: PieceMaterial) => {
        const mesh = new THREE.Mesh(geometry, materialOf(material)); mesh.castShadow = true; mesh.receiveShadow = true; object.add(mesh);
      };
      for (const { material, geometry } of part.pieces) add(geometry, material);
      for (const patch of patches) if (patch.part === bit && patch.mesh.parent) {
        const decal = new THREE.Mesh(patch.mesh.geometry, patch.mesh.material);
        decal.position.copy(centre).negate();
        object.add(decal);
      }
      // Centred copies of the bolted parts, made once per car (a panel breaks once a race) and released with it.
      let copies = thrown.get(bit);
      if (!copies) thrown.set(bit, copies = bolted.map(piece => piece.geometry.clone().translate(-centre.x, -centre.y, -centre.z)));
      bolted.forEach((piece, i) => add(copies![i]!, piece.material));
      object.position.set(centre.x, centre.y + stance.drop, centre.z);
      return { object, size: part.pieces.length ? part.size : Math.max(0.15, bounds.getSize(new THREE.Vector3()).length() / 2) };
    },
    setAppearance(color) {
      if (color !== lastColor) { materials.paint.color.set(color); if (!colours.lower) materials.lower.color.set(color); lastColor = color; }
    },
    setOpacity(value) {
      const next = Number.isFinite(value) ? THREE.MathUtils.clamp(value, 0, 1) : 1;
      if (opacity.value === next) return;
      opacity.value = next;
      for (const mesh of shadowMeshes) mesh.castShadow = next === 1;
    },
    animate(speedMetersPerSecond, steerRadians, braking, boosting, time, stopLamp = braking ? 1 : 0) {
      const speed = Number.isFinite(speedMetersPerSecond) ? speedMetersPerSecond : 0, now = Number.isFinite(time) ? time : 0;
      if (lastTime !== null && now < lastTime) angle = 0;
      const elapsed = lastTime === null ? 0 : THREE.MathUtils.clamp(now - lastTime, 0, 0.1); lastTime = now;
      angle = (angle + speed * elapsed / w.radius) % (Math.PI * 2000);
      const steering = Number.isFinite(steerRadians) ? THREE.MathUtils.clamp(steerRadians, -0.52, 0.52) : 0;
      steerCabin?.(steering);
      occupant?.animate(steering, speed, braking, boosting, now);
      panel?.setSpeed(speed);
      if (exposure) exposure.update(speed, elapsed, steering, braking);
      for (const wheel of wheelGroups) {
        wheel.steering.rotation.y = wheel.front ? steering : 0;
        // The right wheel's local axle points the other way after its half-turn.
        wheel.spin.rotation.x = angle * wheel.side;
      }
      materials.tail.emissiveIntensity = THREE.MathUtils.lerp(tails[0]!, tails[1]!, stopLamp);
      tailLamp.braking = braking;
      exhaust.visible = boosting;
      // Round 25: painted, each flame stretches from its own nozzle; off, the group pulses as before.
      exhaust.scale.z = flamePaint ? 1 : flamePulse(now, boosting, false);
      for (const flame of exhaust.children) flame.scale.z = flamePaint ? flamePulse(now, boosting, true) : 1;
    },
    dispose() {
      release();
      occupant?.materials.forEach(material => material.dispose());
      for (const material of [...Object.values(materials), flagMaterial, emblemMaterial, wordmarkMaterial, stripMaterial, numberMaterial, flameMaterial, glow?.material]) material?.dispose();
      badges?.material.dispose(); slots?.dispose();
      controls?.mesh.material.dispose();
      panel?.mesh.material.dispose();
      flameGeometry.dispose(); glow?.geometry.dispose();
      for (const copies of thrown.values()) for (const geometry of copies) geometry.dispose();
    },
  };
  car.setAppearance(colours.paint);
  return car;
}

type DecalKind = 'flag' | 'wordmark' | 'emblem' | 'strip' | 'banner' | 'number';
// Projection depends on the roof and glass topology. A change of picture
// can select another shell for the same car without a page reload.
const decalCache = new WeakMap<BodyTemplate, { geometry: THREE.BufferGeometry; material: DecalKind; part: number }[]>();
/**
 * The body's decals, projected once per body onto its own panels: the flag, the roof and bonnet emblems, the club strip
 * on the backlight and the windscreen's banner, and a racing number's roundel on each side.
 */
function bodyDecals(template: ReturnType<typeof bodyTemplate>, frame: BodyFrame, show: { wordmark: boolean; emblem: boolean; strip: boolean; banner: boolean; number: boolean }):
  { mesh: THREE.Mesh; material: Exclude<DecalKind, 'banner'>; part: number }[] {
  let entries = decalCache.get(template);
  if (!entries) {
    entries = [];
    const pieces = (material: PieceMaterial, part?: number) => template.pieces.filter(piece => piece.material === material && (part === undefined || piece.part === part));
    const project = (targets: readonly { geometry: THREE.BufferGeometry; part: number }[], at: THREE.Vector3, rotation: THREE.Euler, size: THREE.Vector3) => {
      const out: { geometry: THREE.BufferGeometry; part: number }[] = [];
      for (const target of targets) {
        const decal = projectCarDecal(target.geometry, at, rotation, size);
        if (decal.getAttribute('position').count) out.push({ geometry: decal, part: target.part }); else decal.dispose();
      }
      return out;
    };
    const spec = BODY_SPECS[template.id];
    // Doors: the flag centred on the (front) door, as on the hachiroku.
    const [d0, d1] = spec.panels.doors[0]!, doorZ = (d0 + d1) / 2, doorY = (frame.sill + frame.lowerLine + frame.belt(doorZ)) / 2 + 0.05;
    for (const [side, part] of [[1, 10], [-1, 11]] as const) {
      for (const { geometry } of project(pieces('paint', part), new THREE.Vector3(side * frame.half(doorZ), doorY, doorZ), new THREE.Euler(0, side * Math.PI / 2, 0), new THREE.Vector3(0.34, 0.21, 0.2))) {
        entries.push({ geometry, material: 'flag', part });
      }
      // Keep the lettering between the lower door moulding and sill.
      const wordY = frame.sill + (frame.lowerLine + .06) * .5;
      const width = Math.min(.62, d1 - d0 - .12, (frame.lowerLine - .068) * 6.25);
      for (const patch of project(pieces('lower', part), new THREE.Vector3(side * frame.half(doorZ), wordY, doorZ),
        new THREE.Euler(0, side * Math.PI / 2, 0), new THREE.Vector3(width, width * .16, .1))) {
        entries.push({ ...patch, material: 'wordmark' });
      }
    }
    const [bottom, top] = frame.bumpers.rear;
    const rear = new THREE.Vector3(-.412, bottom + (top - bottom) * .26, frame.rear + .011);
    for (const patch of project(pieces(spec.bumpers.colour === 'body' ? 'paint' : 'trim', PART.rearBumper),
      rear, new THREE.Euler(0, Math.PI, 0), new THREE.Vector3(.32, .051, .034))) {
      entries.push({ ...patch, material: 'wordmark' });
    }
    // Numbers between the door and the rear wheel; a midship's intakes are there, so its numbers sit on the door behind the flag.
    const w = frame.wheels, numberZ = spec.vent ? (d0 + doorZ - 0.17) / 2 : (d0 + w.rear + w.arch) / 2;
    const numberY = (frame.sill + frame.lowerLine + frame.belt(numberZ)) / 2 + 0.05;
    for (const side of [1, -1]) {
      for (const { geometry, part } of project(pieces('paint'), new THREE.Vector3(side * frame.half(numberZ), numberY, numberZ), new THREE.Euler(0, side * Math.PI / 2, 0),
        new THREE.Vector3(NUMBER_SIZE, NUMBER_SIZE, 0.2))) entries.push({ geometry, material: 'number', part });
    }
    const roofZ = (frame.roofFront + frame.roofRear) / 2, roof = frame.cabin(roofZ)!, roofSize = Math.min(0.8, (frame.roofFront - frame.roofRear) * 0.9, roof.topHalf * 1.5);
    // Fit one club badge to each front wing between the door and the arch.
    // The short hatch has less room, so its pair sit above the arch.
    // These patches stay with the shell and share the roof emblem's draw.
    const shell = pieces('paint', NO_PART);
    const fixed = project(shell, new THREE.Vector3(0, roof.top + 0.03, roofZ), ROOF_FACING, new THREE.Vector3(roofSize, roofSize, 0.3));
    const wingZ = Math.max(d1 + .12, w.front - w.arch - .12);
    for (const side of [-1, 1]) {
      const centre = new THREE.Vector3(side * frame.half(wingZ), frame.belt(wingZ) - .13, wingZ);
      fixed.push(...project(shell, centre, new THREE.Euler(0, side * Math.PI / 2, 0), new THREE.Vector3(.094,.094,.15)));
    }
    const badges = mergeGeometries(fixed.map(patch => patch.geometry));
    if (badges) {
      entries.push({ geometry: badges, material: 'emblem', part: NO_PART });
      for (const patch of fixed) patch.geometry.dispose();
    } else for (const patch of fixed) entries.push({ ...patch, material: 'emblem' });
    const hoodZ = spec.panels.hood[0] + (spec.panels.hood[1] - spec.panels.hood[0]) * 0.55;
    for (const { geometry } of project(pieces('paint', 4), new THREE.Vector3(0, frame.top(hoodZ, 0), hoodZ), BONNET_FACING, new THREE.Vector3(0.46, 0.46, 0.3))) entries.push({ geometry, material: 'emblem', part: 4 });
    // The club strip across the top of the backlight, read upright from the chase camera.
    const stripZ = frame.roofRear - 0.06, a = frame.cabin(stripZ), b = frame.cabin(stripZ - 0.05);
    if (a && b) {
      const slope = new THREE.Vector3(0, a.top - b.top, 0.05).normalize(), across = new THREE.Vector3(-1, 0, 0);
      const facing = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, slope, across.clone().cross(slope)));
      const width = Math.min(1.0, a.topHalf * 1.6);
      for (const { geometry } of project(pieces('glass', NO_PART), new THREE.Vector3(0, a.top - 0.06, stripZ - 0.04), facing, new THREE.Vector3(width, 0.15, 0.2))) entries.push({ geometry, material: 'strip', part: NO_PART });
    }
    // The banner (ハチマキ) across the top of the windscreen, its centre 7 cm below the roof line, read from ahead.
    const roofLine = frame.cabin(frame.roofFront)!.top;
    let bannerZ = frame.roofFront + 0.04;
    for (let z = frame.roofFront; z < frame.cowl; z += 0.005) if ((frame.cabin(z)?.top ?? 0) <= roofLine - 0.07) { bannerZ = z; break; }
    const high = frame.cabin(bannerZ - 0.03), low = frame.cabin(bannerZ + 0.03), banner = frame.cabin(bannerZ);
    if (high && low && banner) {
      const slope = new THREE.Vector3(0, high.top - low.top, -0.06).normalize(), across = new THREE.Vector3(1, 0, 0);
      const facing = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, slope, across.clone().cross(slope)));
      for (const { geometry } of project(pieces('glass', NO_PART), new THREE.Vector3(0, banner.top + 0.02, bannerZ), facing, new THREE.Vector3(Math.min(1.0, banner.topHalf * 1.6), 0.12, 0.2))) {
        entries.push({ geometry, material: 'banner', part: NO_PART });
      }
    }
    decalCache.set(template, entries);
  }
  const shown = (kind: DecalKind) => kind === 'flag' || (kind === 'banner' ? show.strip && show.banner : show[kind]);
  return entries.filter(entry => shown(entry.material)).map(entry => {
    const mesh = new THREE.Mesh(entry.geometry); mesh.name = `SORA ${entry.material} decal`;
    // The windscreen banner is the club strip's texture.
    return { mesh, material: entry.material === 'banner' ? 'strip' : entry.material, part: entry.part };
  });
}
