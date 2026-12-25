// Sample one uninterrupted steering, braking and release sequence from
// the production driver. Blender interpolates only between these frames.
import {writeFileSync} from 'node:fs';
import {driverReactions,reactDriver} from '../../src/game/three/real/driver-expression';

const state = driverReactions();
const frames = Array.from({length:145},(_,i)=>{
  const t = i/24;
  const bend = Math.sin(Math.PI*Math.max(0,Math.min(1,(t-1.1)/1.2)));
  reactDriver(state,0,.27*bend,22,t>=1.32&&t<2.12,t>2.72&&t<4.32,t);
  return [...state.face.toArray(),...state.accents.toArray(),state.bearing.x].map(v=>+v.toFixed(6));
});
writeFileSync(new URL('./motion.json',import.meta.url),JSON.stringify(frames)+'\n');
