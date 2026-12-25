import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { decorateWorldGi } from '../world-gi';
import { AGED_TIMBER_GLSL } from '../real/aged-timber';
import { photoCourse } from '../real/photo-course';
import { isRealPicture } from '../graphics';

// Blender stores baked occlusion in the vertex paint, plus metal, roughness and
// emission per corner. Only tagged fabric and enamel take dye.
// Keep the original hardware, safety markings and lettering on every instance.
export function bakedEnamel(night?: { value: number }): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true });
  mat.name = night ? 'Wayside / baked paint' : 'Honmoku / baked enamel';
  // Set once per world, like the rest of the Real picture's finishes. Port enamel has no exposed timber.
  const aged = Boolean(night) && isRealPicture();
  mat.onBeforeCompile = shader => {
    if (night) shader.uniforms.roadNight = night;
    if (aged) shader.uniforms.soraTimberAge = photoCourse;
    shader.vertexShader = `
      attribute vec3 _finish;
      varying vec3 vFinish;
      varying vec3 vHull;
      #ifdef SANNAI_BRIDGE
        varying float vRunoff;
      #endif
    ` + shader.vertexShader.replace('#include <color_vertex>', `
      #include <color_vertex>
      vFinish = vec3(abs(_finish.xy), _finish.z);
      vHull = position;
      #ifdef SANNAI_BRIDGE
        vRunoff = 1. - smoothstep(.28, .80, abs(normal.y));
      #endif
      #ifdef USE_BATCHING_COLOR
        vec3 instanceColor = getBatchingColor(getIndirectIndex(gl_DrawID)).rgb;
      #endif
      #if defined(USE_INSTANCING_COLOR) || defined(USE_BATCHING_COLOR)
        if (_finish.x < 0.) vColor.rgb = color.r * 1.95 * instanceColor;
        else if (_finish.y < 0.) vColor.rgb = max(color.r, max(color.g, color.b)) * instanceColor;
        else vColor.rgb = color.rgb;
      #endif
    `);
    shader.fragmentShader = `
      ${night ? 'uniform float roadNight;' : ''}
      ${aged ? AGED_TIMBER_GLSL : ''}
      varying vec3 vFinish;
      varying vec3 vHull;
      #ifdef SANNAI_BRIDGE
        varying float vRunoff;
      #endif
      float salt(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x+q.y)*q.z);
      }
    ` + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        // Broken rain streaks, with a wider tide mark close to the water.
        // Measure in model space and fade subpixel detail in the distance.
        vec2 panel = vec2(vHull.x + vHull.z, vHull.y);
        vec2 grid = panel * vec2(8., .71);
        vec2 cell = floor(grid);
        float stripe = mix(salt(cell), salt(cell+vec2(0.,1.)), smoothstep(0.,1.,fract(grid.y)));
        float detailWeight = 1. - smoothstep(.4, 1.4, fwidth(grid.x));
        // Runoff belongs on the vertical timbers. Here the origin is
        // the landing, well above the river's high water mark.
        #ifdef SANNAI_BRIDGE
          detailWeight *= vRunoff;
          float weatherHeight = vHull.y + 7.;
        #else
          float weatherHeight = vHull.y;
        #endif
        float dirt = (.29 * detailWeight * smoothstep(.58,.93,stripe)
          + .36 * (1. - smoothstep(.03,.52,weatherHeight))) * (1. - min(1.,vFinish.z));
        diffuseColor.rgb *= 1. - vec3(.54,.78,.86)*dirt;
        float roughnessFactor = min(1.,vFinish.y + .22*dirt);
      `)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.x;')
      .replace('#include <emissivemap_fragment>', night ? `
        ${aged ? `// Weather the bare wood before the bounce below is taken from its colour.
        if (vFinish.z < .12) diffuseColor.rgb = soraAgedTimber(diffuseColor.rgb,
          cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz, (vec4(normal, 0.) * viewMatrix).y);` : ''}
        // Wash the shadows with sky by day. At dusk let paper lanterns,
        // tube lights and painted glass take over from the daylight.
        float dusk = clamp(roadNight, 0., 1.);
        vec3 bounce = mix(vec3(.048,.06,.073), vec3(.255,.208,.18), dusk);
        totalEmissiveRadiance = diffuseColor.rgb * (bounce + vFinish.z * mix(.46,1.,dusk));
      ` : `
        // Cool skylight and the warmer light returned by the concrete apron.
        float deck = smoothstep(-1.8, 1., vHull.y);
        totalEmissiveRadiance = diffuseColor.rgb * (vFinish.z +
          mix(vec3(.044,.069,.099), vec3(.31,.26,.23), deck));
      `);
  };
  decorateWorldGi(mat, { fill: 2.2, shops: 1, lamps: 1, floor: .04, key: night ? 'wayside' : 'honmoku' });
  return mat;
}

/** Single-mesh Blender exports, in metres, Y up. */
export async function decodeModel(bytes: ArrayBuffer): Promise<THREE.BufferGeometry> {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '');
  const mesh = gltf.scene.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  if (!mesh?.isMesh || !mesh.geometry.hasAttribute('_finish')) throw new Error('Missing baked vertex paint');
  mesh.material.dispose();
  return mesh.geometry;
}

/** Both paint masks together mark the transparent glass of the call box
 * and the two taxi fleets. Keep the existing vertices and their baked AO. */
export function separateGlass(geometry: THREE.BufferGeometry): void {
  const finish = geometry.getAttribute('_finish'), index = geometry.getIndex();
  if (!finish || !index || !geometry.hasAttribute('color')) throw Error('Missing glass finish');
  const solid: number[] = [], glass: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const k = index.getX(i);
    const group = finish.getX(k) < 0 && finish.getY(k) < 0 ? glass : solid;
    group.push(k, index.getX(i + 1), index.getX(i + 2));
  }
  if (!glass.length || !solid.length) throw Error('Missing shell or glazing');
  geometry.setIndex(solid.concat(glass));
  geometry.clearGroups();
  geometry.addGroup(0, solid.length, 0);
  geometry.addGroup(solid.length, glass.length, 1);
}
