import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { assetUrl } from '../../../asset-url';
import type { PeriodCityLayout } from '../period-city/layout';

// scripts/bake-street-light.ts produces a pair of 40 cm high probe stacks
// at each half metre of road. Both sides share a page with two gutter columns.
const WIDTH = 2048, ROWS = 32, RUN = WIDTH - 2;
const maps = new WeakMap<PeriodCityLayout, StreetTransport>();
const region = new THREE.Vector4();
const returnSun = new THREE.Vector3(), returnShop = new THREE.Vector3();
const transport = { value: null as THREE.DataTexture | null };
const uniforms = {
  soraTransport: transport, soraTransportFrame: {value:region},
  soraReturnSun: {value:returnSun}, soraReturnShop: {value:returnShop},
};

export function streetAtlas(layout: PeriodCityLayout) {
  if (layout.course.circuit || layout.course.storySummer) return null;
  if (layout.street?.hakone1986 && layout.course.length === 6000) return 'hakone';
  if (layout.street?.nikkoStations && layout.course.length === 5400) return 'nikko';
  return null;
}

export function decodeStreetLight(bytes: ArrayBuffer, length: number) {
  const height = 2*ROWS*Math.ceil(2*(length+160)/RUN);
  if (bytes.byteLength !== WIDTH*height*4) throw new Error('Unexpected street light map size');
  const map = new THREE.DataTexture(new Uint8Array(bytes),WIDTH,height);
  map.name = 'Street diffuse transport';
  map.colorSpace = THREE.NoColorSpace;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = false;
  map.needsUpdate = true;
  return map;
}

export class StreetTransport {
  private readonly controller = new AbortController();
  readonly ready: Promise<void>;
  map?: THREE.DataTexture;
  dawn?: THREE.DataTexture;
  constructor(private readonly layout: PeriodCityLayout, name: 'hakone'|'nikko') {
    maps.set(layout,this);
    const {signal} = this.controller;
    const bounce = fetch(assetUrl('assets/lighting/bounce-'+name+'.bin'), {signal})
      .then(r => {
        if(!r.ok) throw new Error(String(r.status));
        return r.arrayBuffer();
      }).then(bytes => {
        if (!signal.aborted) this.map = decodeStreetLight(bytes,layout.course.length);
      }).catch(error => {
        if(!signal.aborted) console.warn('Using analytic street light', error);
      });
    const sky = name === 'nikko' ? new HDRLoader().loadAsync(assetUrl('assets/lighting/pink-sunrise.hdr'))
      .then(map => {
        if (signal.aborted) map.dispose();
        else this.dawn = map;
      }).catch(error => {
        if (!signal.aborted) console.warn('Using modelled sunrise', error);
      }) : undefined;
    this.ready = Promise.all([bounce,sky]).then(() => {});
  }

  dispose() {
    this.controller.abort();
    maps.delete(this.layout);
    if (this.map === transport.value) {
      transport.value = null;
      region.z = 0;
    }
    this.dawn?.dispose();
    this.dawn = undefined;
    this.map?.dispose();
    this.map = undefined;
  }
}

export function dawnCapture(layout?:PeriodCityLayout|null) {
  return layout ? maps.get(layout)?.dawn ?? null : null;
}

/** Share the texture only among architectural receivers. Neither the road
 * nor the car materials can afford another sampler. */
export function bindStreetLight(layout:PeriodCityLayout|null, offset:number) {
  const atlas = layout && maps.get(layout)?.map;
  transport.value = atlas ?? null;
  region.set(offset,atlas ? 1/atlas.image.height : 0,atlas ? 1 : 0,layout?.course.length ?? 0);
}
export function streetSources(key:THREE.Color, intensity:number, shop:readonly number[], windows:number) {
  returnSun.set(key.r, .82*key.g, .67*key.b).multiplyScalar(intensity);
  // Set the diffuse exitance of the paper panels relative to the
  // window intensity after accounting for their opaque printed areas.
  returnShop.set(shop[0]!,shop[1]!,shop[2]!).multiplyScalar(1.56 * windows);
}

export function receiveStreetLight<T extends THREE.Material>(material:T):T {
  const compile=material.onBeforeCompile, key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+'/street-transport-1';
  material.onBeforeCompile=function(shader,renderer) {
    compile.call(this,shader,renderer);
    Object.assign(shader.uniforms,uniforms);
    shader.fragmentShader=declarations+shader.fragmentShader;
  };
  return material;
}

// The shader chunk used by the real lighting rig supplies the cross section
// and the projection weight. Inject before Three evaluates the diffuse BRDF.
// Changing the sun, bounce strength or window brightness never changes the
// separately shadowed direct illumination.
const declarations = /* glsl */ `
#define SORA_STREET_LIGHT
uniform sampler2D soraTransport;
uniform vec4 soraTransportFrame;
uniform vec3 soraReturnSun, soraReturnShop;
vec4 soraFacadeLight = vec4(0.);
void soraReadTransport(vec2 route, float height, float across, float inside) {
  float p = route.x + soraTransportFrame.x;
  float h = height - route.y;
  float weight = inside * soraTransportFrame.z * smoothstep(.32,.82,abs(across))
    * (1.-smoothstep(10.,12.5,h)) * smoothstep(-1.,.1,h);
  if (weight <= 0. || p < -80. || p > soraTransportFrame.w + 80.) return;
  float x = 2.*(p+80.);
  float page = floor(x / ${RUN}.);
  float row = page*64. + (across < 0. ? 32. : 0.) + clamp(h*2.5,.5,31.5);
  vec4 light = textureLod(soraTransport,vec2((x-page*${RUN}.+1.)/${WIDTH}.,row*soraTransportFrame.y),0.);
  soraFacadeLight = vec4(light.rgb * light.rgb, weight * light.a);
}
`;
