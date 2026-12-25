import { Vector4 } from 'three';
import { type ArcadeRoadRevision, SHINKO_1986, shinkoStation } from '../../arcade-geography';
import { poseAt, seeded, type PeriodCityPose } from '../period-city/layout';

type Triple = readonly [number, number, number];
type Ink = Triple;
export interface PortBatch {
  vertices: number[];
  colors: number[];
  indices: number[];
  face: number[];
}

// Prelight the steel and stays just as the far shore is painted. Keep the whole port in one
// draw so a tall boom never pops into view with the 80 m chunk holding the nearby buildings.
const steel: Ink = [.064,.029,.024], rust: Ink = [.34,.073,.022], amber: Ink = [.82,.24,.069];
const shadow: Ink = [.008,.005,.021], deck: Ink = [.066,.045,.07], bulb: Ink = [5,1.95,.38];
const warning: Ink = [6,.026,.009], glass: Ink = [.42,.66,1.05], white: Ink = [.27,.19,.18];
const freight: Ink[] = [[.097,.01,.012],[.014,.031,.11],[.032,.076,.084],[.16,.061,.019],[.04,.015,.053]];

/** Local x faces seaward, y is height above the quay, z runs along the berth. */
function berth(batch: PortBatch, pose: PeriodCityPose, offshore: number, angle: number) {
  const { vertices, colors, indices, face } = batch;
  const x0 = pose.x + offshore * Math.cos(pose.heading), z0 = pose.z - offshore * Math.sin(pose.heading);
  const c = Math.cos(pose.heading + angle), s = Math.sin(pose.heading + angle);
  const quad = (ink: Ink, points: readonly Triple[], shade = 1, kind = -1) => {
    const n = vertices.length / 3;
    for (const [x,y,z] of points) {
      vertices.push(x0 + x * c + z * s, pose.y + y, z0 + z * c - x * s);
      colors.push(ink[0] * shade, ink[1] * shade, ink[2] * shade);
      face.push(z,y,kind);
    }
    indices.push(n,n+1,n+2, n,n+2,n+3);
  };
  // Open bottoms for the quay, hull, cargo and cabins. Facing the lamps the
  // seaward panels pick up the orange light, the ends fall into shade.
  const box = (ink: Ink, x: number, y: number, z: number, w: number, h: number, d: number, kind = -1) => {
    const a = x-w*.5, b = x+w*.5, f = z-d*.5, k = z+d*.5, t = y+h;
    quad(ink, [[a,y,f],[a,t,f],[a,t,k],[a,y,k]], 1, kind);
    quad(ink, [[b,y,f],[b,t,f],[b,t,k],[b,y,k]], .67, kind);
    for (const l of [f,k]) quad(ink, [[a,y,l],[a,t,l],[b,t,l],[b,y,l]], .48);
    quad(ink, [[a,t,f],[b,t,f],[b,t,k],[a,t,k]], 1.36);
  };
  // The flat diagonal braces are behind the box girders when seen end on.
  // Save the second strip for members which need a silhouette at both angles.
  const beam = (ink: Ink, [x,y,z]: Triple, [u,v,w]: Triple, width: number, flat = false) => {
    const r = width*.5, k = r/(Math.hypot(u-x,v-y) || 1);
    if (u === x && v === y) {
      quad(ink, [[x,y+r,z],[x,y-r,z],[x,y-r,w],[x,y+r,w]]);
      quad(ink, [[x-r,y,z],[x+r,y,z],[x+r,y,w],[x-r,y,w]], .65);
      return;
    }
    const dx = (v-y)*k, dy = (x-u)*k;
    quad(ink, [[x+dx,y+dy,z],[x-dx,y-dy,z],[u-dx,v-dy,w],[u+dx,v+dy,w]]);
    if (!flat) quad(ink, [[x,y,z-r],[x,y,z+r],[u,v,w+r],[u,v,w-r]], .65);
  };
  // Each beacon is a pair of crossed faces. From a moving car the lens has
  // a silhouette down the pier and across the water without five box faces.
  const lens = (ink: Ink, x: number, y: number, z: number, w: number, h: number) => {
    const r = w*.5;
    quad(ink,[[x-r,y,z],[x+r,y,z],[x+r,y+h,z],[x-r,y+h,z]]);
    quad(ink,[[x,y,z-r],[x,y,z+r],[x,y+h,z+r],[x,y+h,z-r]]);
  };
  // The quay lights share the two crossed planes of the crane beacons.
  // Measure up from the deck so the standard always meets the concrete.
  function quayLight(ink: Ink, x: number, foot: number, z: number, w: number, lift: number) {
    const start = face.length;
    lens(ink, x, foot, z, w, lift);
    for (let i = 0; i < 8; i++) {
      const u = i % 4;
      face[start + 3*i] = (u === 1 || u === 2 ? .5 : -.5) * w;
      face[start + 3*i + 1] = u < 2 ? lift : 0;
      face[start + 3*i + 2] = -1.25;
    }
  }
  const waterline = (x: number, half: number) => new Vector4(x0+x*c, z0-x*s, s*half, c*half);
  return { box, beam, quad, lens, quayLight, waterline };
}
type Berth = ReturnType<typeof berth>;

// The half vector points west. The water uses the very same line to project
// the lights of the front apron, even when the source is outside the viewport.
export const basinShore = new Vector4(152, 353, -34 * 6, 0);

/** The face coordinates run in bays and storeys. The material on the far
 * shore integrates the pane coverage as each grid recedes below a pixel. */
function officeWall(batch: PortBatch, dock: Berth, x: number, z: number, dx: number, dz: number,
  h: number, id: number, bays = Math.round(Math.hypot(dx,dz) / 3), floors = Math.round(h / 3.8)) {
  const index = batch.face.length;
  // Keep the floor plates level round the corner. The narrow returns are
  // turned away from the floodlit dock and reflect less of the apron.
  dock.quad(dx ? [.005,.006,.019] : [.016,.018,.041],[[x,0,z],[x,h,z],[x+dx,h,z+dz],[x+dx,0,z+dz]]);
  for (let j=0;j<4;j++) {
    batch.face[index+j*3] = j<2 ? 0 : bays;
    batch.face[index+j*3+1] = j===0 || j===3 ? 0 : floors;
    batch.face[index+j*3+2] = -10-id-(dx ? .25 : 0);
  }
}

// Match the three faces of the office below. Its roof and rear face
// are out of view from the road, including the water reflection.
function roofPlant(dock: Berth, ink: Ink, x: number, y: number, z: number, w: number, h: number, d: number) {
  const a = x-w*.5, b = x+w*.5, f = z-d*.5, k = z+d*.5, t = y+h;
  dock.quad(ink, [[a,y,f],[a,t,f],[a,t,k],[a,y,k]]);
  for (const l of [f,k]) dock.quad(ink, [[a,y,l],[a,t,l],[b,t,l],[b,y,l]], .48);
}

/** An offset lift head with its own end walls. The narrow equipment rack
 * between it and the parapet is seen in silhouette at 200–600 metres. */
function quayRoof(batch: PortBatch, dock: Berth, id: number, x: number, z: number,
  width: number, depth: number, roof: number, rise: number) {
  const rand = seeded(198611 + id * 193);
  const side = rand() < .5 ? -1 : 1;
  const offset = (.08 + .14 * rand()) * side;
  const cx = x + depth * (.47 + .14 * rand()), cz = z + width * (.5 + offset);
  const colour: Ink = rand() < .6 ? [.029,.032,.062] : [.063,.042,.045];
  const size = width * (.25 + .23 * rand());
  const height = rise * (.72 + .39 * rand());
  roofPlant(dock, colour, cx, roof - .06, cz, depth * .49, height + .06, size);
  // Set the plant back from the edge. The rack's horizontal UV runs
  // towards the lift, so the tank always occupies the opposite end.
  const start = batch.face.length;
  const edge = x + depth * .22, mid = z + width * .5, span = width * .44 * side;
  const top = roof + 4.4 + 2.8 * rand();
  dock.quad(shadow, [[edge,roof,mid-span],[edge,top,mid-span],[edge,top,mid+span],[edge,roof,mid+span]]);
  const pattern = -7 - Math.floor(4 * rand()) * .0625;
  for (let j = 0; j < 4; j++) {
    batch.face[start + j*3] = j < 2 ? 0 : 1;
    batch.face[start + j*3 + 1] = j === 0 || j === 3 ? 0 : top - roof;
    batch.face[start + j*3 + 2] = pattern;
  }
  if (id % 4 !== 0) facing(dock, deck, x - .08, roof - .46, mid, width + .28, .57);
  // Lift housings occasionally project down through the façade. They
  // conceal a vertical stack of bays, interrupting the horizontal bands.
  if (id % 3 === 1) {
    const bays = Math.round(width / 3), pitch = width / bays;
    const core = z + (side > 0 ? bays - 1 : 1) * pitch;
    const w = pitch * 1.96;
    facing(dock, colour, x - .51, 2, core, w, roof - 1.4);
    facing(dock, shadow, x - .57, 2, core + side * w * .32, .65, roof - 1.4);
  }
  // Low obstruction beacons on the taller headhouses. The pole and
  // crossed lens share a centre and attach directly to the roof slab.
  const back = id >= 40 && id < 69;
  if (roof > (back ? 72 : 42)) {
    const mount = x + 1.3;
    dock.beam(deck,[mount,roof,z+2],[mount,roof+1.46,z+2],.23);
    dock.lens(warning,mount,roof+1.46,z+2,.91,.78);
  }
}

// Thin elements on the front elevation only need one strip facing the bay.
function facing(dock: Berth, ink: Ink, x: number, y: number, z: number, w: number, h: number) {
  dock.quad(ink, [[x,y,z-w/2],[x,y+h,z-w/2],[x,y+h,z+w/2],[x,y,z+w/2]]);
}

/** A pair of luffing cranes on the rails behind the transit sheds. Their jibs
 * are at different angles, with the open lattice seen against the clouds
 * over Sakuragichō. Keep both sides of the portal for the turn at the station. */
function yardCrane(dock: Berth, centre: number, reach: number, height: number) {
  const direction = Math.sign(reach);
  const x = 49, back = centre - 10 * direction, tip = centre + reach;
  const apex = centre - 4*direction;
  // Unlike the container cranes the jib swings along the quay. Keep each
  // web in its vertical plane with the same width on steep and shallow runs.
  function member(colour: Ink, depth: number, a: number, y: number, b: number, h: number, w: number) {
    const k = w / (2 * Math.hypot(b-a,h-y)), u = (h-y)*k, v = (a-b)*k;
    dock.quad(colour, [[depth,y-v,a-u],[depth,y+v,a+u],[depth,h+v,b+u],[depth,h-v,b-u]]);
  }
  for (const side of [-1,1]) {
    const depth = x + 4*side, edge = side < 0 ? rust : steel;
    for (const end of [-1,1]) {
      const foot = centre + 8*end, top = centre + 3*end;
      member(edge,depth,foot,2,top,29,1.66);
      member(edge,depth,foot,10,centre,22,.74);
      member(edge,depth,centre+8*end,35,apex,51,.89);
    }
    member(edge,depth,centre-6,21,centre+6,21,1.35);
    member(edge,depth,apex,51,tip,height,.38);
    member(edge,depth,back,34,apex,51,.47);
  }
  // Machinery house, projecting counterweight, winch deck and head sheaves.
  roofPlant(dock,deck,x,28,centre,10,1.8,14);
  roofPlant(dock,steel,x,29.8,centre-2*direction,9,5.4,20);
  roofPlant(dock,shadow,x,31,back-3*direction,8,5.6,5.5);
  roofPlant(dock,steel,x,50.3,apex,9,1.51,2.2);
  roofPlant(dock,steel,x,34.9,centre+4*direction,7,2.9,4);
  facing(dock,glass,x-3.6,35.6,centre+4*direction,3.37,1.56);
  facing(dock,amber,x-4.6,34.7,centre-2*direction,20,.44);
  for (let i=-2;i<=2;i++) facing(dock,i===-1 ? deck : bulb,x-4.6,31.5,centre+i*2,1.53,1.36);
  member(rust,x-4,centre-6*direction,41,centre+3.5*direction,41,.56);
  member(rust,x-4,centre-6*direction,41,centre-direction,45,.52);
  member(shadow,x,back-5*direction,36.6,apex,51,.33);
  const heel = centre + 6*direction;
  const along = (t: number) => heel + (tip-heel)*t;
  const rise = (t: number, upper: boolean) => 31+(height-31)*t+(upper ? 6.5-5*t : 0);
  member(rust,x,heel,31,tip,height,1.07);
  member(amber,x,heel,rise(0,true),tip,rise(1,true),.67);
  member(shadow,x,apex,51,along(.66),rise(.66,true),.36);
  for (let i=0;i<14;i++) {
    const a=i/14, b=(i+1)/14;
    const up = i%2 === 0;
    member(up ? steel : rust,x,along(a),rise(a,up),along(b),rise(b,!up),.56);
    if (i%4 === 1) facing(dock,bulb,x-.2,rise(a,false)-.9,along(a),1.04,.88);
  }
  roofPlant(dock,rust,x,height-.54,tip,3,2.38,1.72);
  dock.lens(warning,x,height+1.84,tip,1.26,1.2);
  dock.lens(warning,x-4,51.81,apex,1.18,1.05);
  dock.lens(bulb,x-5,28,centre+6*direction,1.32,1.32);
  const hook = height-16;
  for (const end of [-1,1]) member(shadow,x,tip+.65*end,height,tip+.25*end,hook,.28);
  facing(dock,steel,x,hook-2,tip,1.64,2);
  facing(dock,amber,x-.01,hook-2,tip,1.64,.53);
}

/** Keep the old office centres behind the service yards. Their stepped
 * roofs and aerials show between the raised jibs on the opening bend. */
function inlandOffices(batch: PortBatch, dock: Berth, half: number) {
  const rng = seeded(86103);
  const floors = [12, 7, 14, 8, 6, 10, 8, 12, 7, 9, 14];
  for (const [i, count] of floors.entries()) {
    const x = 124 + 6 * rng(), z = 34 * i - half + 19 + 7 * rng();
    const bays = 7 + i % 3, w = 2.85 * bays, h = 3.76 * count, d = 13.5;
    const id = 300 + i;
    officeWall(batch, dock, x, z-w/2, 0, w, h, id, bays, count);
    for (const end of [-1,1]) officeWall(batch, dock, x, z+end*w/2, d, 0, h, id, 5, count);
    roofPlant(dock,shadow,x+6,h-.1,z,11,2.78,w*.86);
    const roof = h+2.68, centre = z + (i%2 ? -1 : 1)*w*.13;
    const top = roof + 2 + rng()*5;
    roofPlant(dock,[.014,.014,.037],x+6,roof,centre,8,top-roof,w*.48);
    if (i%3 === 0) facing(dock,amber,x+1.91,roof+.15,centre,w*.44,.47);
    if (count > 11) {
      const mast = top + (i%3 === 1 ? 11 : 5);
      facing(dock,shadow,x+5,top,centre,.61,mast-top);
      dock.lens(warning,x+5,mast,centre,1.11,1.06);
      dock.lens(warning,x+2,roof, z-w*.39,.82,.76);
    }
  }
}

/** Customs offices and storehouses beyond the launch basin.
 * Heights are in storeys, east to west. */
function basinOffices(batch: PortBatch) {
  const dock = berth(batch, { x: basinShore.x, z: basinShore.y, heading: -Math.PI/2, y: 0, p: 0, width: 0 }, 0, 0);
  const half = -basinShore.z, rng = seeded(3186);
  dock.box(shadow, 72, -6, 0, 144, 8, half * 2, -4);
  inlandOffices(batch, dock, half);
  yardCrane(dock, -6, -25, 77);
  yardCrane(dock, 103, 40, 69);
  const blocks = [
    [7, 9, 5, 4, 6, 11, 9, 8, 11, 5, 10, 6],
    [4, 3, 6, 3, 2, 4, 6, 3, 3, 2, 4, 5],
  ];
  blocks.forEach((row, r) => row.forEach((floors, i) => {
    const z = i * 34 - half + (r ? 17 : 13), x = r ? 6 + 7*rng() : 71 + 18*rng();
    const shed = r === 1 && floors <= 3;
    const bays = shed ? 9 : 5 + Math.floor(rng()*4), w = bays * (r ? 3.3 : 2.93), d = 15 + rng()*13, h = floors * 3.85;
    const corner = z - w/2, id = 200 + 2*i + 48*r;
    officeWall(batch, dock, x, corner, 0, w, h, id, bays, floors);
    for (const edge of [corner,corner+w]) officeWall(batch, dock, x, edge, d, 0, h, id, Math.round(d/3.65), floors);
    roofPlant(dock,shadow, x+d/2, h-.1, z, d+.6, 1.1, w+.6);
    const plant = 1.7 + rng()*3.7;
    if (shed) {
      // Paired gables over the stores, with a sodium-lit loading canopy.
      for (const end of [-1,1]) {
        const edge = z + end*w/2, ridge = z + end*w/4;
        dock.quad(steel, [[x,h+1,z],[x,h+4,ridge-.21*end],[x,h+4,ridge+.21*end],[x,h+1,edge]]);
        for (const eave of [z,edge])
          dock.quad(deck, [[x,h+1,eave],[x,h+4,ridge],[x+d,h+4,ridge],[x+d,h+1,eave]]);
      }
      roofPlant(dock,shadow,x-1,5.9,z,2.5,.97,w);
      for (let j=-2;j<=2;j++) facing(dock,amber,x-1,5.56,z+j*5.56,3.4,.37);
    } else roofPlant(dock,[.012,.011,.043], x+d*.47, h+1, z-1, d*.59, plant, w*.58);
    // Elevator overruns, paired air handlers and aerials on the towers.
    if (floors > 6) {
      const plantTop = h+1+plant, sign = i%2 ? 1 : -1;
      if (i%3 === 1) {
        roofPlant(dock,steel,x+d*.47,plantTop,z-1, d*.58,.34,w*.6);
        roofPlant(dock,shadow,x+d*.47,plantTop+.34,z-1, d*.46,2.73,w*.44);
        facing(dock,glass,x+d*.225,plantTop+1.24,z-1,w*.4,.44);
      } else {
        for (const edge of [-1,1]) roofPlant(dock,deck,x+d*.48,plantTop,z-1+edge*w*.132,d*.31,1.29,w*.22);
      }
      const m = z+sign*w*.35;
      facing(dock,shadow,x+2,h,m,.46,plantTop+3-h);
      for (const y of [plantTop+.87,plantTop+2.15]) facing(dock,shadow,x+2,y,m,2.92,.31);
    }
    if (r) {
      for (const off of [4,12,23,29])
        dock.lens(off === 12 ? glass : bulb, 0, 2.1+rng()*1.8, i*34-half+off, 1.38, 1.05);
    }
  }));
}

function crane({ box, beam, lens, quad }: Berth, lift: number, seaward: boolean) {
  const front = seaward ? 59 : -39, rear = seaward ? -28 : 48;
  for (const z of [-4,4]) {
    // Splayed portal with a catwalk and a ladder of lit cross-bracing.
    for (const sign of [-1,1]) {
      box(shadow, sign*11,0,z,3.5,2.4,5);
      beam(rust, [sign*11,2,z],[sign*7,38,z], 1.47);
      beam(amber, [sign*10.4,2,z],[sign*6.4,38,z], .28);
      beam(steel,[sign*10,10,z],[sign*3,18,z],.76,true);
      beam(rust,[sign*7,38,z],[0,57,z],.97);
      beam(amber,[0,57,z],[sign*21,38,z],.22,true);
    }
    // Stairs zigzag from landing to landing inside the splayed support.
    beam(rust,[7.5,2,z],[5.83,17,z],.44);
    for (let i=0; i<6; i++) {
      const y = 2 + i*2.5, edge = 11 - i*2.5/9;
      beam(amber,[edge-(i%2 ? 3.5 : 0),y,z],[edge-2.5/9-(i%2 ? 0 : 3.5),y+2.5,z],.26,true);
      beam(steel,[edge,y,z],[edge-3.5,y,z],.24,true);
    }
    beam(amber,[-10,18.3,z],[10,18.3,z],.15,true);
    for (let i=-9; i<=9; i+=3) beam(rust,[i,17,z],[i,18.3,z],.13,true);
    beam(rust,[0,57,z],[front*.89,38,z],.3,true);
    beam(rust,[0,57,z],[rear,38,z],.3,true);
    for (const y of [17,34.6,38]) {
      const from = y === 17 ? -10 : rear, to = y === 17 ? 10 : front;
      beam(rust,[from,y,z],[to,y,z],.72);
      beam(amber,[from,y+.34,z],[to,y+.34,z],.19);
    }
    const n = 30, pitch = (front-rear)/n;
    for (let i=0; i<n; i++) {
      const x = rear + i*pitch;
      beam(i%2 ? amber : rust, [x,i%2 ? 38 : 34.6,z],[x+pitch,i%2 ? 34.6 : 38,z],.4,true);
      if (i%4 === 1) lens(bulb, x,33.71,z,.89,.83);
    }
  }
  box(steel,0,16.42,0,20,.55,8);
  box(steel,0,56.5,0,1,1,9);
  for (const sign of [-1,1]) {
    beam(rust, [sign*11,2,-4],[sign*11,2,4],.91);
    beam(amber, [sign*8.7,17,-4],[sign*8.7,17,4],.36);
  }
  for (const x of [front,rear,0]) lens(warning, x,x ? 38 : 57.5,-4,1.28,1.14);
  box(deck,rear*.66,38,0,10,5,7.9);
  box(white,rear*.66,43,0,10.6,.39,8.5);
  // Flush glazing. The counterweight already closes the back of each pane.
  for (let i=-1; i<=1; i++) {
    const x = rear*.66+i*2.2;
    quad(glass, [[x-.925,40.2,-4.09],[x-.925,41.73,-4.09],[x+.925,41.73,-4.09],[x+.925,40.2,-4.09]], .48);
  }
  // Trolley, operator's cab, reeving and a suspended spreader.
  const x = front * .65;
  box(steel,x,32.9,0,5,1.6,9);
  box(white,x+1,30.2,-3,2.6,2.7,2.55);
  box(bulb,x+1,31.2,-3,2.76,1.17,2.68);
  for (const side of [-1,1]) {
    beam(shadow,[x+side*1.6,33,0],[x+side*2.6,lift,0],.21);
    box(bulb,x+side*2.8,lift,0,.48,.49,.48);
  }
  box(amber,x,lift,0,5.6,.68,2.87);
}

function freighter({ box, beam, quad, lens }: Berth, seed: number) {
  const rand = seeded(seed);
  box([.015,.028,.046],0,-5,0,16,13,94,-3);
  box([.21,.021,.025],0,-2.4,0,16.1,1.8,94.1,-3);
  box(white,0,7.8,0,16.25,.36,94.3);
  for (const side of [-8,8]) {
    // A flared bow with a rising deck line. The stem rakes farther out
    // above the waterline. Follow its curve with the rub rail and gunwale.
    const bow = (fraction: number, upper: boolean): Triple => {
      const width = 1 - fraction * fraction;
      return [side * width * (upper ? 1 : .99 - .18 * fraction),
        upper ? 8 + 2 * fraction ** 2 : -4, -47 - fraction * (upper ? 20 : 12)];
    };
    for (let i=0; i<7; i++) {
      const a=i/7, b=(i+1)/7;
      const p=bow(a,true), q=bow(b,true);
      quad([.015,.028,.046],[bow(a,false),p,q,bow(b,false)],1-.46*a,-3);
      beam(white,p,q,.31);
      beam(deck,[p[0],p[1]+.87,p[2]],[q[0],q[1]+.87,q[2]],.09,true);
      beam(deck,p,[p[0],p[1]+.88,p[2]],.09,true);
    }
    for (const y of [1.3,7.24]) beam(deck,[side*1.002,y,-47],[side*1.002,y,47],.13);
    // Portholes, interrupted by groups of three bollards, with two rails over the sheer strake.
    for (let i=-44;i<46;i+=3) {
      const lit = rand() > .56;
      const x = side*1.006;
      quad(lit ? amber : shadow, [[x,5.36,i],[x,5.36,i+.65],[x,5.83,i+.65],[x,5.83,i]]);
      quad(deck,[[side,8,i],[side,9.18,i],[side,9.18,i+.11],[side,8,i+.11]]);
      if ((i+44)%12===0) box(bulb,side,8.03,i,.39,.31,.43);
    }
    for (const y of [8.53,9.17]) beam(white,[side,y,-47],[side,y,47],.078);
  }
  // Different silhouettes for loaded and partly empty holds.
  for (let i=-3;i<2;i++) {
    const stack = 1 + Math.floor(rand()*3);
    for (let j=0;j<stack;j++) for (const x of [-6.1,-1.2,3.7])
      box(freight[Math.floor(rand()*freight.length)]!, x,8.3+j*2.72,i*12.4,4.73,2.63,12.16,-2);
  }
  box(white,0,8,33,11,9.4,15);
  for (const y of [10,13,16]) {
    box(deck,0,y-1.31,33,12.7,.3,16.5);
    for (let j=0;j<7;j++) {
      const open = rand()>.36;
      box(open ? bulb : shadow,-5.54,y-.5,26.6+2.13*j,.21,.89,1.39);
    }
  }
  box(white,0,17.4,30,16,3.1,8);
  box(deck,0,20.5,30,16.7,.5,8.4);
  for (let x=-7;x<=7;x+=2) box(x%3 ? bulb : glass,x,18.5,26,1.52,1.12,.32);
  for (let i=0;i<3;i++) box(amber,-8,18.5,27.5+i*2, .35,1.12,1.69);
  box(shadow,0,16.5,38,5,6.6,4.8);
  box(rust,0,20.2,38,5.2,1.6,5);
  for (const z of [-44,17]) {
    box(deck,0,8,z,.53,19,.53);
    box(warning,0,27,z,.79,.73,.79);
    box(steel,0,23.4,z,9,.34,.41);
    for (const side of [-1,1]) {
      beam(white,[0,26,z],[side*7,8,z],.17);
      box(bulb,side*4.35,23.5,z,.58,.4,.53);
    }
    beam(white,[0,26,z],[0,11,z-11],.29);
  }
  for (let i=0;i<=20;i++) lens(bulb,0,26-4*Math.sin(i*Math.PI/20),-44+61*i/20,.47,.54);
}

// Stations measured on the original road. Some terminals sit behind the
// warehouse roofs, others have their own concrete apron out in the basin.
const BERTHS = [
  [968, 105, .24], [1292, 156, -.22], [1987, 153, -.28],
  [3363, 135, .22], [3755, 122, -.07], [3930, 78, -.05], [4270, 87, .03],
  [4930, 86, .2], [5290, 67, -.15], [5566, 112, .23], [6035, 105, -.09],
  [6160, 79, -.18], [6500, 89, .21], [6770, 84, -.11], [7020, 96, .05], [7270, 116, -.05],
] as const;

export function portCranes(batch: PortBatch, poses: readonly PeriodCityPose[], revision?: ArcadeRoadRevision) {
  basinOffices(batch);
  const course = { poses, length: poses.at(-1)!.p, circuit: false };
  const station = (p: number) => poseAt(course, revision === SHINKO_1986 ? shinkoStation(p) : p);
  for (const [i,[p,d,angle]] of BERTHS.entries()) {
    const dock = berth(batch,station(p),d,angle);
    dock.box(shadow,0,-6,0,48,6,66,-4);
    dock.box(deck,0,-.55,0,49,.57,67);
    for (let j=-30;j<=30;j+=10) dock.quayLight(bulb,-24,.02,j,1.16,1.06);
    crane(dock,14+i%5*3,i%3===0);
    if (p >= 3300) {
      // A few awaiting loads and a yard light on the inland edge of each apron.
      const rng = seeded(p);
      for (const z of [-21,-8.6,3.8,16.2]) for (let j=0, h=1+Math.floor(rng()*3); j<h; j++)
        dock.box(freight[Math.floor(rng()*freight.length)]!, 18, .05+2.72*j, z, 4.73,2.63,12.16,-2);
      dock.beam(deck,[-17,0,-21],[-17,11,-21],.33);
      dock.beam(white,[-18.6,11,-21],[-15.4,11,-21],.55);
      for (const x of [-18,-16]) dock.lens(bulb,x,10.5,-21.4,.86,.62);
      // Structural flood lamps, the working apron and red obstruction lights.
      for (const side of [-1,1]) {
        for (const y of [8.8,17.1,23.6,34.3])
          dock.lens(bulb, side*(11-y/9),y,-4.43,.68,.68);
        for (const z of [-25,25]) dock.quayLight(bulb,side*21,.02,z,1.52,1.44);
      }
      dock.lens(warning,0,57.74,4,1.5,1.5);
    }
  }
  for (const [p,d] of [[3287,83],[3753,49],[7136,70]] as const)
    freighter(berth(batch,station(p),d,0),p);

  // The opposite wharves have their own parallax against the distant city.
  // Their windows face both along the channel and across it.
  const quays: Vector4[] = [];
  for (const [p,offshore,angle,n] of [[3770,306,-.14,23],[6970,328,.09,16]] as const) {
    const dock = berth(batch,station(p),offshore,angle);
    // The water uses the light row's centre and half-vector in world XZ.
    quays.push(dock.waterline(-49, n*34/2));
    const rng = seeded(p);
    const wall = (x: number, z: number, dx: number, dz: number, h: number, id: number) =>
      officeWall(batch, dock, x, z, dx, dz, h, id);
    const length = n*34;
    dock.box(shadow,0,-5,0,99,7,length);
    for (let j=0; j<n; j++) {
      const z = j*34-length/2, d = 15+rng()*16, x = -34+rng()*52;
      // A lower waterfront leaves open sky through the web of each boom.
      const h = 13 + rng()**1.9 * 37;
      const id = j + (p === 3770 ? 1 : 101);
      wall(x,z,0,d,h,id);
      wall(x,z,25,0,h,id);
      wall(x,z+d,25,0,h,id);
      quayRoof(batch,dock,id,x,z,d,25,h,3.35);
      for (const s of [4,12,23,29]) dock.quayLight(s===12 ? glass : bulb,-49,2,z+s,1.59,1.86+rng()*2);
    }
    // Stagger the inland offices behind the working apron. A few taller
    // buildings are visible between the shipping offices and crane legs.
    if (p === 3770) {
      dock.box(shadow,86,-5,340,68,7,810);
      for (let j=0; j<29; j++) {
        const z = -60+j*27.5, d = 13 + rng()*12, x = 55 + rng()*25;
        const h = 19 + rng()**1.6 * (j%9 === 4 ? 60 : 39);
        wall(x,z,0,d,h,40+j);
        wall(x,z,21,0,h,40+j);
        wall(x,z+d,21,0,h,40+j);
        quayRoof(batch,dock,40+j,x,z,d,21,h,2+rng()*6);
      }
    }
  }
  return quays;
}
