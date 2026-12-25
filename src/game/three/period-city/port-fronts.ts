import type { PortStores } from './port-stores';
import { dockPower, portSash, signalStack } from './port-power';
import { portWharf } from './port-wharf';
import { shippingCrest } from './port-roundel';
import { berth } from './port-berth';
import { siding } from './port-siding';
import { SHIOKAZE, SIDING } from './harbour';
import { workboats } from './port-timber';
import { warehouseEnd } from './warehouse-ends';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { hashInts, poseAt, seeded, type PeriodCityLayout, type PeriodLot, type PeriodSide, type arcadePeriodScenery } from './layout';
import { printSlice, signIndex, signPrint, verticalIndex, verticalWordSlice } from './signs';

/** In the course painting the grid crosses a harbour basin. Both wharves
 * use the quay's water and stone edge. Keep Sakuragichō station on the
 * landward face of the first turn, clear of the waterfront buildings. */
export function illustratedPort(base: ReturnType<typeof arcadePeriodScenery>) {
  // The stores along Shin-Yamashita stand across the road from the log basin.
  // Keep both ends of the neighbourhood lined with the local shopping street.
  const basin = base.street?.seaPark?.to ?? Infinity;
  const districtAt = (p: number, side: PeriodSide) => {
    if (p < 224 && (side === 1 || p < 100)) return 'quay' as const;
    if (side === -1 && p >= basin + 455 && p < basin + 836) return 'freight-yard' as const;
    return base.districtAt(p, side);
  };
  // The bookstall shares the entrance apron. Open the rail a little
  // upstream so trees and utility poles stay clear of the four kanji.
  const landmarks = base.landmarks.map(l => l.kind === 'sakuragicho-station'
    ? { ...l, p: 142, side: -1 as const, clearance: 9, approach: 14, approachOffset: -3 } : l);
  // The hairpin turns inland immediately. Hold the broadcast ship over
  // the harbour, clear of the station beams until the leaders round it.
  const airship = { p: 0, forward: 483, left: 68, height: 121, yaw: -.78 };
  // The quay walk runs behind the rail, well inside the bollards. Use
  // the stretches between the four loading bays and keep the shared
  // Sanei apron (including the packing cases by the kerb) clear.
  const quaySpectators = [
    { side: 1, from: -12, to: 95 },
    { side: -1, from: -8, to: 6 }, { side: -1, from: 14, to: 20 },
    { side: -1, from: 28, to: 36 }, { side: -1, from: 54, to: 62 },
    { side: -1, from: 70, to: 76 }, { side: -1, from: 84, to: 96 },
  ] as const;
  return { ...base, districtAt, landmarks, street: base.street && { ...base.street, airship, quaySpectators } };
}

const iron = '#4c3e48', steel = '#947871';
const shipping = ['海運 KAIUN','三栄海運','三栄海運','みなと丸'];
const trade = ['倉庫','海運','運送','冷蔵'];

/** Bracket lights, downpipes and the projecting trade signs of the bonded warehouses.
 * Work in the front wall's own frame to leave the doors and nameplate clear. */
function warehouse(b: CityMeshBuilder, lot: PeriodLot) {
  const rand = seeded(hashInts(1986, lot.seed)), end = lot.width / 2 - .45;
  // Match the two draws for structure and eaves in the lot builder without
  // advancing the random stream for the front's windows and signs.
  const shape = seeded(lot.seed ^ 0x9e3779b9), kind = shape();
  const height = (kind < .25 ? 9 : 7) + shape() * 3;
  if (kind < .75) warehouseEnd(b, lot, height, kind < .25);
  b.frame(lot.x, lot.base + lot.rise + .1, lot.z, lot.yaw);
  for (const side of [-1,1]) {
    const x = side * end;
    b.tint(steel).cylinder('metal',x,0,-.25,.092,6.8,6);
    for (const y of [.35,2.4,5.89]) b.tint(iron).box('metal',x-.14,x+.14,y,y+.14,-.4,0);
    b.box('metal',x-.06,x+.06,4.24,4.33,-1.25,0);
    b.box('metal',x-.33,x+.33,4.05,4.24,-1.37,-.85,'');
    b.colour.setRGB(3.2,1.14,.22);
    b.box('lamp',x-.27,x+.27,3.91,4.05,-1.33,-.89,'');
    b.beacon(x,3.93,-1.33,2.6,.95,.19,.46);
    b.wallLamp(x,3.97,-.65,1.33,lot.p);
    // A pair of black-and-yellow fender posts outside each bay.
    b.tint('#211c2a').cylinder('metal',x,0,-1.48,.16,1.19,7);
    for (const y of [.38,.86]) b.tint('#ffad2e').cylinder('metal',x,y,-1.48,.164,.21,7,false);
  }
  const windows = seeded(lot.seed ^ 0x189ff);
  if (kind < .25) {
    const columns = Math.max(3, Math.round(lot.width/3.4));
    for(let i=0;i<columns;i++) {
      const x = lot.width*((i+.5)/columns-.5);
      for (const y of [0,height*.5])
        portSash(b,x,y+.9,height*.5-1.8,windows()<.19 ? .027 : .48+windows()*.94,windows);
      if (i%2===0) {
        b.tint(iron).box('metal',x-1.23,x-1.06,0,height,-.12,0);
        b.tint(steel).box('metal',x-1.39,x-.9,2.21,2.93,-.33,-.11);
      }
    }
    // Warm loading lamps against the face brick.
    for (let i=0;i<columns;i+=2) {
      const x = lot.width*((i+.5)/columns-.5);
      b.wallLamp(x,height*.5-.58,-.57,1.66,lot.p);
    }
  } else if (kind<.75) {
    for (let dx=5.38;dx<end-1.28;dx+=1.65) for (const sign of [-1,1]) {
      const x=dx*sign;
      b.tint(iron).box('metal',x-.81,x+.81,height-1.86,height-.5,-.146,-.03);
      for (let i=0;i<4;i++) {
        const v = .53+windows()*.93;
        b.colour.setRGB(v,v*.52,v*.156);
        b.front('lamp',x-.73,x+.73,height-1.77+i*.3,height-1.55+i*.3,-.16);
      }
    }
    for (let x=-end+1;x<end-.6;x+=3.42) {
      b.colour.setRGB(1.43,.57,.16);
      b.front('lamp',x-.67,x+.67,5.23,5.34,-2.41);
    }
  }
  const near = lot.side * (end - .72);
  if (rand() < .55) {
    const word = verticalIndex(trade[Math.floor(rand()*trade.length)]!);
    const [lo,hi] = verticalWordSlice(word);
    b.tint(iron).box('metal',near-.15,near+.15,5.58,8.75,-2.4,-.55,'');
    for (const y of [5.8,6.6]) b.box('metal',near-.09,near+.09,y,y+.11,-.59,0);
    b.print = printSlice(signPrint('vertical',word),lo,hi);
    for (const s of [-1,1] as const) b.side('sign',near+s*.16,-2.27,-.68,5.73,8.6,s);
    b.colour.setRGB(.63,.14,.025);
    b.front('lamp',near-.08,near+.08,5.73,8.6,-2.41);
    b.beacon(near,7.2,-2.43,.78,.25,.035,.72);
    if (word === verticalIndex('海運')) shippingCrest(b, near);
  } else {
    // A lit company board mounted on steel uprights at the approach corner.
    const x = near - 2*lot.side;
    b.tint(iron);
    for (const z of [-.76,3.91]) b.box('metal',x-.1,x+.1,6.1,13.5,z-.09,z+.09);
    b.box('metal',x-.18,x+.18,11.15,14.98,-2.16,5.5,'');
    b.print = signPrint('board',signIndex('board',shipping[Math.floor(rand()*shipping.length)]!));
    b.colour.setRGB(0,.5,1); // Painted aluminium under floodlights.
    for (const s of [-1,1] as const) b.side('sign',x+s*.19,-2.02,5.36,11.28,14.87,s);
    b.colour.setRGB(2.51,.019,.01);
    b.box('lamp',x-.13,x+.13,15,15.31,-2.14,-1.9);
    b.beacon(x,15.15,-2.03,3,.06,.009,.29);
  }
}

/** Mooring lines sag between the existing iron bollards. Short marine lights and
 * sponsor boards face the approaching cars, below the silhouettes of the ships. */
function quay(b: CityMeshBuilder, layout: PeriodCityLayout, start: number, end: number, from: number, to: number, pier: number) {
  const station = (p: number) => {
    const a = poseAt(layout.course,p);
    return { ...a, x: a.x + (a.width+3.7)*Math.cos(a.heading), z: a.z - (a.width+3.7)*Math.sin(a.heading) };
  };
  for (let p = Math.ceil(Math.max(start,from)/8)*8; p < Math.min(end,to); p+=8) {
    const a = station(p);
    if (p+8 <= end) {
      const c = station(p+8);
      const point = (t:number): Vec3 => [a.x-b.originX+(c.x-a.x)*t, a.y+(c.y-a.y)*t+.56-1.39*t*(1-t), a.z-b.originZ+(c.z-a.z)*t];
      for (let i=0;i<6;i++) b.wires.push(...point(i/6),...point((i+1)/6));
    }
    if (p%24 || Math.abs(pier-p)<22) continue;
    b.frame(a.x,a.y,a.z,a.heading-.21);
    b.tint(iron).box('metal',-.14,.14,.59,1.73,-.13,.13);
    b.box('metal',-.24,.24,1.69,1.84,-.24,.24);
    b.box('metal',-.21,.21,2.34,2.43,-.21,.21);
    b.colour.setRGB(2.7,.74,.071);
    b.cylinder('lamp',0,1.84,0,.167,.5,8,false);
    b.beacon(0,2.11,0,3.7,.95,.19,.49);
    if (p%72) continue;
    b.tint(iron).box('metal',-1.18,1.18,.61,1.8,-.19,.19);
    // The white disk and SORA crest from the shipping board, centred on a red panel.
    b.colour.setRGB(.53,.012,.015);
    b.front('lamp',-1.13,1.13,.66,1.75,-.2);
    const [u,v,right,top] = signPrint('board',signIndex('board','海運 KAIUN'));
    b.print = [u+(right-u)*.36,v+(top-v)*.384,right-(right-u)*.36,top-(top-v)*.056];
    b.colour.setRGB(0,.5,1);
    b.front('sign',-.484,.484,.723,1.691,-.215);
  }
}

export function portFronts(b: CityMeshBuilder, layout: PeriodCityLayout, key: number, stores?: PortStores | null) {
  if (!layout.street.seaPark) return;
  const pier = layout.landmarks.find(l => l.kind==='osanbashi');
  if (!pier) return;
  const saved = b.print, from = key*layout.chunkLength;
  const batch = stores?.batch(b);
  if (layout.districtAt(0,-1)==='quay') portWharf(b,from,from+layout.chunkLength,batch);
  workboats(b,layout,from,from+layout.chunkLength);
  if (layout.street.namedWarehouse) {
    if (key === Math.floor(SIDING.p / layout.chunkLength)) siding(b, layout);
    if (key === Math.floor(SHIOKAZE.p / layout.chunkLength)) berth(b, layout, SHIOKAZE.p, SHIOKAZE.depth);
  }
  for (const lot of layout.chunks.get(key) ?? []) {
    // Paired aerials on the tall flats behind the first club. Start below
    // the parapet so they meet the roof for every seeded storey height.
    if (lot.p < 200 && lot.typology === 'mansion' && lot.storeys >= 10) {
      b.frame(lot.x, lot.base + lot.rise, lot.z, lot.yaw);
      for (const end of [-1, 1]) {
        const x = end * (lot.width / 2 - 1.1), z = lot.depth * .62;
        const top = lot.storeys * 3 + (end < 0 ? 4 : 6.5);
        b.tint(iron).box('metal', x - .11, x + .11, lot.storeys * 2.75, top, z - .11, z + .11);
        b.tint(steel).box('metal', x - .28, x + .28, top - .17, top, z - .25, z + .25);
        b.colour.setRGB(1.87, .004, .002);
        b.cylinder('lamp', x, top, z, .205, .39, 6);
        b.beacon(x, top + .2, z, 2.4, .008, .003, 1.08);
      }
    }
    if (lot.row===1 && lot.typology==='warehouse' && !lot.warehouseFlankName) {
      warehouse(b,lot);
      const basin=layout.street.seaPark.to;
      // The lot centres differ between the Shinkō alignment and the original road.
      if ([507,782].some(station=>Math.abs(lot.p-basin-station)<11)) signalStack(b,lot.depth*.79);
    }
  }
  for (const run of layout.open) if (run.district==='quay' && run.side===1) {
    quay(b,layout,run.start,run.end,from,from+layout.chunkLength,pier.p);
    if (run.start > layout.street.seaPark.to) dockPower(b,layout,from,from+layout.chunkLength,run.start+34,run.end-18);
  }
  b.frame(0,0,0,0);
  b.print = saved;
  return batch?.finish();
}
