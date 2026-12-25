import { ACTORS } from '../driver-actors';
import { driverAccessories, spectacleLenses } from './driver-accessories';
import * as THREE from 'three';
import type { Dissolve } from '../period-cars/model';
import { illustratedPart } from './car-enamel';
import { driverFrame, lookIntoBend } from './driver-look';
import { driverReactions, reactDriver } from './driver-expression';
import { driverLids } from './driver-lids';
import { DriverLikeness } from './driver-likeness';
import { driverStrands } from './driver-strands';
import { closeHair } from './driver-hair-curves';
import { refineDriverSkin } from './driver-surface';

/** One binding for the production driver in the factory coupe, tuned cars
 * and other bodies. Geometry and texture sheets belong to the shared library.
 * Only the faded materials and motion state belong to this particular seat. */
export function dressDriver(driver: THREE.Object3D, slot: number, frame: THREE.Matrix4, emblem: THREE.Texture | undefined,
  opacity: { value: number }, dissolve: Dissolve, detailed: boolean) {
  const materials = new Map<THREE.Material, THREE.Material>();
  const pose = new THREE.Vector4(1,0,0,0), fit = driverFrame(driver);
  const reaction = driverReactions(), identity = new DriverLikeness(slot);
  const hair = detailed ? driverStrands(slot) : undefined;
  if (hair) {
    driver.add(hair, driverLids());
    // Lower the seated head beneath the sun strip. The driver shader
    // restores the head proportions and the hand rig keeps its grip.
    driver.scale.y *= .83;
    driver.position.y += .17 * .725;
  }
  function dress(source: THREE.Material) {
    let material = materials.get(source);
    if (!material) {
      material = source.clone();
      const part = source.name === 'Suiren folds' ? 'lids' : source.name === 'Swept hair' ? 'locks'
        : source.name.includes('casualsuit') ? 'shirt' : source.name.includes('high-poly') ? 'eyes' : 'portrait';
      // The shoes are skinned to the pedals, entirely below the torso.
      // Keep their own leather and normal maps. Binding the portrait
      // sheets here would exceed the 16 texture units on mobile GPUs.
      const footwell = /\.shoes\d*$/.test(source.name);
      dissolve(material, opacity, detailed && !footwell
        ? illustratedPart(part, undefined, slot, frame, emblem, pose, fit, reaction, identity)
        : undefined);
      materials.set(source, material);
    }
    return material;
  }
  let skin: { mesh: THREE.SkinnedMesh, original: THREE.BufferGeometry } | undefined;
  driver.traverse(object => {
    if (detailed && object instanceof THREE.SkinnedMesh && object.material.name==='GenericDriver.body') {
      skin = {mesh:object, original:object.geometry};
    }
    if (object instanceof THREE.Mesh) object.material = Array.isArray(object.material) ? object.material.map(dress) : dress(object.material);
  });
  let accessory: THREE.Mesh | undefined;
  let glass: THREE.Mesh | undefined;
  let groom: THREE.Material[] | undefined;
  let curves: THREE.LOD | undefined;
  driver.userData.prototype = false;
  return {
    materials,
    setDriver(actor: number) {
      if (!hair || !identity.select(actor)) return;
      if (skin) skin.mesh.geometry = identity.actor.value<0 ? skin.original : refineDriverSkin(skin.original);
      const cut = driverStrands(slot, actor);
      hair.levels.forEach(({object}, i) => {
        (object as THREE.Mesh).geometry = (cut.levels[i]!.object as THREE.Mesh).geometry;
      });
      // Separate the fine shafts on the detailed cast only. Their
      // fractional coverage blends into the actual eye, cheek or curl
      // behind them, preserving the car layer's surface ID in alpha.
      const near = hair.levels[0]!.object as THREE.Mesh;
      const backing = (hair.levels[1]!.object as THREE.Mesh).material as THREE.Material;
      if (near.geometry.groups.length && !groom) {
        const fine = new THREE.MeshStandardMaterial({
          transparent:true, depthWrite:false, vertexColors:true, side:THREE.DoubleSide,
          blending:THREE.CustomBlending, blendSrc:THREE.SrcAlphaFactor, blendDst:THREE.OneMinusSrcAlphaFactor,
          blendSrcAlpha:THREE.ZeroFactor, blendDstAlpha:THREE.OneFactor,
        });
        fine.name = 'Driver filaments';
        fine.forceSinglePass = true;
        fine.defines = {...fine.defines, SORA_FILAMENT:1};
        dissolve(fine,opacity,illustratedPart('locks',undefined,slot,frame,emblem,pose,fit,reaction,identity));
        materials.set(fine,fine);
        groom = [backing,fine];
        curves = closeHair(near,fine);
      }
      if (curves) curves.visible = !!near.geometry.groups.length;
      near.material = near.geometry.groups.length ? groom! : backing;
      const fittings = driverAccessories(actor);
      if (fittings && !accessory) {
        const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
        material.name = 'Driver accessories';
        dissolve(material, opacity, illustratedPart('accessory', undefined, slot, frame, undefined, pose, fit, reaction, identity));
        materials.set(material, material);
        accessory = new THREE.Mesh(fittings, material);
        accessory.name = material.name;
        driver.add(accessory);
      }
      if (accessory) {
        accessory.visible = !!fittings;
        if (fittings) accessory.geometry = fittings;
      }
      if (actor===ACTORS.rei && !glass) {
        // The cabin pass uses destination alpha as a surface ID. Only
        // blend reflected light into RGB, preserving the underlying ID.
        const material = new THREE.MeshStandardMaterial({
          transparent:true, depthWrite:false, blending:THREE.CustomBlending,
          blendSrc:THREE.SrcAlphaFactor, blendDst:THREE.OneMinusSrcAlphaFactor,
          blendSrcAlpha:THREE.ZeroFactor, blendDstAlpha:THREE.OneFactor,
        });
        material.name = 'Spectacle lenses';
        dissolve(material, opacity, illustratedPart('accessory', undefined, slot, frame, undefined, pose, fit, reaction, identity));
        materials.set(material, material);
        glass = new THREE.Mesh(spectacleLenses(),material);
        glass.name = material.name;
        driver.add(glass);
      }
      if (glass) glass.visible = actor===ACTORS.rei;
      reaction.time = NaN;
    },
    animate(steer: number, speed: number, braking: boolean, boosting: boolean, time: number) {
      if (!detailed) return;
      const id = identity.index.value;
      lookIntoBend(pose, id, steer, speed, time);
      reactDriver(reaction, id, steer, speed, braking, boosting, time, identity.actor.value, pose);
    },
  };
}
