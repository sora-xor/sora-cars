/** Export the actual racing groom and fittings to the head study in
 * Blender. Store both in the seated head's local, Z-up frame. */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { BufferGeometry } from 'three';
import { ACTORS } from '../../src/game/three/driver-actors';
import { storyHair } from '../../src/game/three/real/story-hair';
import { driverAccessories } from '../../src/game/three/real/driver-accessories';

function surface(g: BufferGeometry) {
  const position = g.getAttribute('position');
  const points = Array.from({length:position.count},(_,i) =>
    [position.getX(i)+.3528,-position.getZ(i),position.getY(i)-1.0858]);
  const index = g.index;
  const faces = Array.from({length:(index?.count ?? position.count)/3},(_,i) =>
    [0,1,2].map(j=>index ? index.getX(3*i+j) : 3*i+j));
  return {points,faces};
}

const heads = Object.values(ACTORS).map(id => {
  const trim = driverAccessories(id);
  const hair = storyHair(id,[]);
  const rails = hair.getAttribute('soraLash');
  const starts = [];
  for (let i=0;i<rails.count && rails.getW(i)>0;i+=3) {
    if (rails.getZ(i)===0) starts.push(i);
  }
  const end = rails.array.findIndex((v,i)=>i%4===3 && v===0);
  starts.push(end<0 ? rails.count : Math.floor(end/4));
  return {hair:{...surface(hair), starts}, trim:trim && surface(trim)};
});
mkdirSync('output/real-utsushi',{recursive:true});
writeFileSync('output/real-utsushi/heads.json', JSON.stringify(heads));
