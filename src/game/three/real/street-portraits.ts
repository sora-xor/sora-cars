import * as THREE from 'three';
import { assetUrl } from '../../../asset-url';
import { ManagedTextureLoader } from '../asset-texture-loader';

/**
 * One shared sRGB atlas for the pavement, articulated walkers and shop interiors.
 * Straight alpha, top-left origin, eight 256 × 384 cells in each row.
 * Full figures occupy y=.05 to .95. The last two rows are face textures.
 */
export const PORTRAITS = 'assets/r27/city/street-portraits-v1.webp';

// Four rows of fronts, backs, tailoring details and hair. The samples
// encode tonal variation only, so keep this sheet in its original range.
export const WARDROBE = 'assets/r27/city/wardrobe-v1.webp';

interface PortraitTexture {
  map: THREE.Texture;
  ready: Promise<void>;
  loaded: { value: number };
}

const sheets = new Map<string, PortraitTexture>();

function sharedSheet(path: string, width: number, height: number, name: string, srgb = false): PortraitTexture {
  const texture = sheets.get(path);
  if (texture) return texture;
  const loaded = { value: 0 };
  if (typeof Image === 'undefined') return { map: new THREE.Texture(), loaded, ready: Promise.resolve() };
  const { map, ready } = new ManagedTextureLoader().loadOptional(assetUrl(path), t => {
    if (t.image.width === width && t.image.height === height) loaded.value = 1;
  });
  map.name = name;
  if (srgb) map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.addEventListener('dispose', () => {
    loaded.value = 0;
    if (sheets.get(path)?.map === map) sheets.delete(path);
  });
  const sheet = { map, ready, loaded };
  sheets.set(path, sheet);
  return sheet;
}

export function streetPortraits() { return sharedSheet(PORTRAITS, 2048, 3072, 'SORA street and shop portraits', true); }
export function streetWardrobe() { return sharedSheet(WARDROBE, 1254, 1254, 'SORA cloth and hair'); }
export function skinStudy() { return sharedSheet('assets/models/suhada/skin.webp', 1536, 2048, 'Suhada • complexions', true); }
export function seatedSculpt() { return sharedSheet('assets/models/suhada/sculpt.png', 768, 352, 'Suhada • seated heads'); }

export function skinRelief() {
  const sheet = sharedSheet('assets/models/kinu/dermis.png', 768, 768, 'Kinu • height, pigment, oil');
  sheet.map.wrapS = sheet.map.wrapT = THREE.RepeatWrapping;
  return sheet;
}

export function expressionStudy() {
  return sharedSheet('assets/models/iki/expressions.png', 640, 768, 'Iki • facial movements');
}

export function expressionAccents() {
  return sharedSheet('assets/models/hohoemi/actions.png', 640, 768, 'Hohoemi • expression detail');
}

export function lacrimalStudy() {
  return sharedSheet('assets/models/urumi/lake.png', 512, 512, 'Urumi • wet relief');
}

export function lipStudy() {
  return sharedSheet('assets/models/omokage/lips.png', 1024, 512, 'Omokage • lip relief');
}

export function irisStudy() {
  return sharedSheet('assets/models/shizuku/iris.png', 1024, 1024, 'Shizuku • iris fibres and vessels');
}

export function castPortraits() { return sharedSheet('assets/models/yakugara/cast.webp', 1774, 887, 'Yakugara • cast pigment', true); }
export function castSculpt() { return sharedSheet('assets/models/yakugara/sculpt.png', 768, 352, 'Yakugara • cast shapes'); }
export function castShade() { return sharedSheet('assets/models/yakugara/shade.png', 704, 304, 'Utsushi • hair and fittings'); }
export function castLocks() { return sharedSheet('assets/models/yakugara/locks.png', 512, 512, 'Utsushi • light between locks'); }
export function castPlanes() { return sharedSheet('assets/models/yakugara/planes.png', 640, 352, 'Utsushi • window light on skin'); }
