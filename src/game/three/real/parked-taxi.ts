import * as THREE from 'three';
import { decodeModel, separateGlass } from '../period-city/baked-model';
import { decorateWorldGi } from '../world-gi';
import { cityNight } from '../period-city/materials';
import { addStreetReflections } from './car-enamel';
import { PARKED_SLOTS, parkedCars, type ParkedSpot } from './parked-spots';

export async function loadTaxi(signal: AbortSignal) {
  const response = await fetch(`${import.meta.env.BASE_URL}assets/models/showa/taxi.glb`, { signal });
  if (!response.ok) throw Error(`taxi.glb: ${response.status}`);
  return decodeModel(await response.arrayBuffer());
}

// Use the street's current lamp heads for both the paint and the glass.
// No private car pass for the stationary fleet. The eye, surface and
// reflected directions are in the same world frame as the race cars.
function cabReflections(shader: THREE.WebGLProgramParametersWithUniforms, glass: boolean) {
  addStreetReflections(shader);
  shader.uniforms.cabNight = cityNight;
  shader.fragmentShader = 'uniform float cabNight;\n' + shader.fragmentShader
    .replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      vec3 cabWorld = (vec4(-vViewPosition, 0.) * viewMatrix).xyz + cameraPosition;
      vec3 cabEye = normalize(cameraPosition - cabWorld);
      vec3 cabNormal = normalize((vec4(normal, 0.) * viewMatrix).xyz);
      vec3 cabRay = reflect(-cabEye, cabNormal);
      float cabWidth = length(fwidth(cabRay));
      float cabEdge = 1. - clamp(dot(cabEye, cabNormal), 0., 1.);
      float cabLobe = .16 + .84 * pow(cabEdge, 4.);
      vec3 cabWrap;
      vec3 cabLights = streetLamps(cabWorld, cabRay, ${glass ? '.105' : 'roughnessFactor * .65'},
        cabWidth, cabNormal, cabWrap);
      ${glass ? `
        // The low angle catches the window edge, leaving a clear view of
        // the seat covers near the centre of the windscreen.
        totalEmissiveRadiance += cabLights * cabLobe + cabWrap * vec3(.031,.045,.065);
        diffuseColor.a += .29 * cabEdge * cabEdge;
      ` : `
        float lacquer = 1. - smoothstep(.30, .55, vCabFinish.y);
        float film = mix(.61, 1., soraWet);
        totalEmissiveRadiance += lacquer * (cabLights * (film * cabLobe) +
          diffuseColor.rgb * cabWrap * .67) * (1. - min(1., vCabFinish.z));
      `}
    `);
}

// Keep the two liveries per instance, and the baked shadow, brushed metal,
// diffusion and lamp brightness per vertex. Only the enamel takes fleet dye.
function cabEnamel() {
  const material = new THREE.MeshStandardMaterial({ name: 'Hokuto cab', vertexColors: true });
  material.onBeforeCompile = shader => {
    shader.vertexShader = `
      attribute vec3 _finish;
      attribute vec3 cabUpper, cabLower;
      varying vec3 vCabFinish;
      varying float vCabHeight;
    ` + shader.vertexShader.replace('#include <color_vertex>', `
      #include <color_vertex>
      vCabFinish = abs(_finish);
      vCabHeight = position.y;
      // Undo the daylight paint used by the Blender studio, preserving AO.
      if (_finish.x < 0.) vColor.rgb = cabUpper * (color.r / .815);
      else if (_finish.y < 0.) vColor.rgb = cabLower * (color.g / .1095) * 1.28;
    `);
    shader.fragmentShader = 'varying vec3 vCabFinish; varying float vCabHeight;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(.26, vCabFinish.y);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vCabFinish.x;')
      .replace('#include <emissivemap_fragment>', `
        // The roof sees the sky. The running boards are in the shadow
        // of the doors and the kerb. Keep the roof sign independently lit.
        float cabSky = smoothstep(.075, 1.57, vCabHeight);
        float fill = mix(1., .12 + .33 * cabSky, clamp(cabNight, 0., 1.));
        vec3 skylight = vec3(.081,.111,.139) * fill;
        totalEmissiveRadiance = diffuseColor.rgb * (skylight + emissive * (.05 + .24 * cabSky) + vCabFinish.z);
      `);
    cabReflections(shader, false);
  };
  decorateWorldGi(material, { fill: .68, shops: .65, lamps: .61, floor: .008, key: 'hokuto-cab' });
  return material;
}

/** One draw for all visible taxi bodies, one for their inset transparent windows.
 * Same axles, contact points and slot bounds as the saloon stand-in. */
export class TaxiRank {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial[]>;
  private readonly upper = new THREE.InstancedBufferAttribute(new Float32Array(PARKED_SLOTS * 3), 3);
  private readonly lower = new THREE.InstancedBufferAttribute(new Float32Array(PARKED_SLOTS * 3), 3);
  private readonly colour = new THREE.Color();
  private pending = true;

  constructor(geometry: THREE.BufferGeometry) {
    separateGlass(geometry);
    geometry.rotateY(-Math.PI / 2); // Blender +X nose to the parking slot's +Z
    geometry.setAttribute('cabUpper', this.upper);
    geometry.setAttribute('cabLower', this.lower);
    const film = new THREE.MeshStandardMaterial({ name: 'Windows', transparent: true, opacity: .48,
      vertexColors: true, metalness: .32, roughness: .095, depthWrite: false });
    film.onBeforeCompile = shader => cabReflections(shader, true);
    this.mesh = new THREE.InstancedMesh(geometry, [cabEnamel(), film], PARKED_SLOTS);
    this.mesh.name = 'Hokuto station taxis';
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.matrixAutoUpdate = this.mesh.visible = false;
    this.mesh.count = 0;
  }

  /** Commit a finished load together with hiding the ordinary cabs at a frame boundary. */
  get readyToSwap() { return this.pending; }

  update(slots: readonly (ParkedSpot | null)[], visible: readonly boolean[], moved: boolean) {
    const mesh = this.mesh;
    mesh.material[0].emissive.setScalar(parkedCars.glow);
    const enabled = parkedCars.wanted && parkedCars.ladder;
    if (!moved && !this.pending) { mesh.visible = enabled && mesh.count > 0; return; }
    this.pending = false;
    let n = 0;
    for (let i = 0; i < slots.length; i++) {
      const spot = slots[i];
      if (spot?.kind !== 'taxi' || !visible[i]) continue;
      mesh.setMatrixAt(n, parkedCars.objects[i]!.matrix);
      this.colour.set(spot.paint).toArray(this.upper.array, n * 3);
      this.colour.set(spot.lower ?? spot.paint).toArray(this.lower.array, n * 3);
      n++;
    }
    mesh.count = n;
    mesh.visible = enabled && n > 0;
    if (n) {
      mesh.instanceMatrix.needsUpdate = this.upper.needsUpdate = this.lower.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    for (const material of this.mesh.material) material.dispose();
    this.mesh.dispose();
  }
}
