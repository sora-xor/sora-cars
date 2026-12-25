import * as THREE from 'three';
import { bakedEnamel, decodeModel } from './baked-model';
import type { CityMeshBuilder } from './geometry';

async function loadStore(signal: AbortSignal) {
  const response = await fetch(`${import.meta.env.BASE_URL}assets/models/minato/sanei.glb`, { signal });
  if (!response.ok) throw new Error(`sanei.glb: ${response.status}`);
  return decodeModel(await response.arrayBuffer());
}

/** The pair of tungsten shades on the gallery and the cool suspended tubes
 * inside the loading hall move together with the model. Light them locally
 * so they do not compete for the street's limited number of wall lamps. */
function freightPaint() {
  const material = bakedEnamel();
  const paint = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.name = 'Sanei / loading lights';
  material.customProgramCacheKey = () => key + '/sanei';
  material.onBeforeCompile = (shader, renderer) => {
    paint.call(material, shader, renderer);
    const varying = 'varying vec3 dockNormal; varying vec3 dockEye;\n';
    shader.vertexShader = varying + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      dockNormal = normal;
      dockEye = (vec4(-mvPosition.xyz, 0.) * modelViewMatrix * instanceMatrix).xyz;
    `);
    shader.fragmentShader = varying + shader.fragmentShader.replace('void main() {', `
      float grain(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f *= f*(3.-2.*f);
        return mix(mix(salt(i), salt(i+vec2(1.,0.)), f.x),
                   mix(salt(i+vec2(0.,1.)), salt(i+1.), f.x), f.y);
      }
      vec3 storeLamp(vec3 n, vec3 eye, vec3 ray, float gloss) {
        float d2 = dot(ray,ray);
        vec3 l = ray * inversesqrt(d2+.01);
        float facing = max(0.,dot(n,l));
        float hot = pow(max(0.,dot(n,normalize(l+eye))), 36.);
        return (vec3(.05+facing) + gloss * hot * vec3(5.,4.,3.))/(.41 + d2);
      }
      void main() {
    `).replace('#include <color_fragment>', `
      #include <color_fragment>
      // Dark water marks follow the tin folds. At glancing angles filter
      // the chipped surface back to its mean instead of sparkling in motion.
      vec2 st = vec2(vHull.x+vHull.z, vHull.y+.37*vHull.z);
      float wear = grain(st*vec2(4.,1.7));
      float speckle = grain(st*74.);
      float fade = 1.-smoothstep(.007,.033,length(fwidth(st)));
      float weather = (.43+.38*wear+.42*mix(.5,speckle,fade));
      float rain = (1.-smoothstep(.19,.69,vHull.y))+.43*(1.-wear);
      diffuseColor.rgb *= mix(weather*(1.-vec3(.29,.39,.44)*rain),vec3(1.),min(1.,vFinish.z));
    `).replace('#include <lights_fragment_begin>', `
      #include <lights_fragment_begin>
      vec3 localN = normalize(dockNormal), eye = normalize(dockEye);
      vec3 reach = vec3(sign(vHull.x)*3.64, 3.73, -1.31) - vHull;
      float gloss = (1.-roughnessFactor)*(.09+vFinish.x);
      vec3 fill = vec3(6.8,2.97,1.04) * storeLamp(localN, eye, reach, gloss);
      vec3 strip = vec3(sign(vHull.x)*1.68,4.04,2.45) - vHull;
      strip.z = clamp(strip.z, -1., 1.);
      fill += vec3(1.69,2.89,3.21) * storeLamp(localN, eye, strip, gloss)
        * smoothstep(-.87,1.06,vHull.z);
      totalEmissiveRadiance *= mix(.31,1.,min(1.,vFinish.z));
      totalEmissiveRadiance += diffuseColor.rgb * fill * (1.-smoothstep(4.27,5.19,vHull.y));
    `);
  };
  return material;
}

/** Shared paint and geometry belong to the drive. Each chunk owns only its instance buffer. */
export class PortStores {
  readonly ready: Promise<void>;
  private readonly request = new AbortController();
  private readonly paint = freightPaint();
  private shape?: THREE.BufferGeometry;

  constructor(load = loadStore) {
    const { signal } = this.request;
    this.ready = load(signal).then(geometry => {
      if (signal.aborted) geometry.dispose();
      else this.shape = geometry;
    }).catch(error => {
      if (!signal.aborted) console.warn('Could not load the Sanei freight house', error);
    });
  }

  batch(b: CityMeshBuilder) {
    const shape = this.shape;
    if (!shape) return;
    const placements: { matrix: THREE.Matrix4; paint: string }[] = [];
    const material = this.paint;
    return {
      add(p: number) {
        const origin = b.world(new THREE.Vector3());
        origin.x -= b.originX;
        origin.z -= b.originZ;
        placements.push({
          matrix: new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(origin),
          paint: p === 10 ? '#934632' : p === 24 ? '#837865' : '#336670',
        });
      },
      finish() {
        if (!placements.length) return;
        const mesh = new THREE.InstancedMesh(shape, material, placements.length);
        mesh.name = '三栄倉庫 / open bays';
        mesh.castShadow = mesh.receiveShadow = mesh.userData.sharedGeometry = true;
        placements.forEach(({ matrix, paint }, i) => {
          mesh.setMatrixAt(i, matrix);
          mesh.setColorAt(i, new THREE.Color(paint));
        });
        return mesh;
      },
    };
  }

  dispose() {
    this.request.abort();
    this.shape?.dispose();
    this.shape = undefined;
    this.paint.dispose();
  }
}
