import type { PortStores } from './port-stores';
import { WALL_PATTERN, WINDOW_KIND, type CityMeshBuilder } from './geometry';
import { seeded } from './layout';
import { saneiClubSign } from './port-roundel';
import { saneiShed } from './sanei-shed';
import { shopTileIndex, shopTilePrint } from './shop-tiles';
import { lanternIndex, neonPrint, noboriIndex, printSlice, signIndex, signPrint } from './signs';

const iron = '#443440', granite = '#a6857f';
const arches = [-4.14, -1.39, 1.39, 4.14];

/** The night shift above the sorting floor. Cut through the brick and
 * set the cabinets well back from the paperwork on the near counter.
 * Use the existing lamp stream for light baked into the room surfaces. */
function tallyOffice(b: CityMeshBuilder, x: number, bay: number) {
  const left = x - 1.34, right = x + 1.34;
  const light = (v: number) => b.colour.setRGB(v, v * .46, v * .147);
  light(.31);
  b.flat('lamp', left, right, 0, 2.63, 5.12);
  b.front('lamp', left, right, 5.12, 7.8, 2.63);
  light(.83);
  b.flat('lamp', left, right, 0, 2.63, 7.8, -1);
  for (const side of [-1, 1] as const) {
    // Painted brick reveal and wainscot. The return is visible at the
    // grazing angle from the grid, before the rear wall comes into view.
    light(.21);
    b.side('lamp', x - side * .735, -.13, .091, 5.38, 7.57, side);
    light(.16);
    b.side('lamp', x - side * 1.34, 0, 2.63, 5.12, 6.18, side);
    light(side === -1 ? .66 : .46);
    b.side('lamp', x - side * 1.34, 0, 2.63, 6.18, 7.8, side);
  }
  // The right return is the first wall seen on approach. Time sheets
  // hang from a cork board in the pool of light beneath the conduit.
  const board = bay % 2 ? .26 : .69;
  light(.11);
  b.side('lamp', right - .036, .04, 2.63, 7.42, 7.46, -1);
  b.side('lamp', right - .047, board, board + 1.23, 6.24, 6.99, -1);
  light(.24);
  b.side('lamp', right - .058, board + .045, board + 1.185, 6.29, 6.94, -1);
  for (let i = 0; i < 3; i++) {
    const z = board + .106 + .36 * i;
    const y = 6.48 - .057 * ((i + bay) % 3);
    light(i === 1 ? 1.08 : .72);
    b.side('lamp', right - .066, z, z + .291, y, y + .42, -1);
    b.colour.setRGB(.38, .046, .02);
    b.side('lamp', right - .071, z + .02, z + .27, y + .32, y + .373, -1);
  }
  const tube = x + (bay % 2 ? .32 : -.25);
  b.tint(iron).box('metal', tube - .61, tube + .61, 7.25, 7.32, .62, .86, 'tk');
  b.colour.setRGB(4.3, 2.86, 1.24);
  b.box('lamp', tube - .57, tube + .57, 7.18, 7.25, .66, .82, 'tk');
  // Steel filing cabinet, label holders and a shelf of bound manifests.
  const u = bay % 2 ? left + .09 : right - .92;
  light(.105);
  b.box('lamp', u, u + .84, 5.14, 6.94, 1.62, 2.59, 'bk');
  for (let i = 0; i < 5; i++) {
    const h = 5.22 + i * .331;
    light(.28);
    b.front('lamp', u + .045, u + .795, h, h + .303, 1.614);
    light(.81);
    b.front('lamp', u + .32, u + .52, h + .16, h + .228, 1.604);
  }
  light(.085);
  b.box('lamp', x - 1.2, x + 1.21, 5.21, 5.81, .21, .83, 'bk');
  light(.51);
  b.box('lamp', x - 1.22, x + 1.23, 5.81, 5.88, .17, .87, 'bk');
  const start = bay % 2 ? x + .08 : x - .85;
  for (let i = 0; i < 6; i++) {
    const a = start + i * .123;
    const h = 6.19 + .053 * ((bay + i * i) % 4);
    light([.062, .22, .095, .37][(bay + i) % 4]);
    b.box('lamp', a, a + .11, 5.88, h, .31, .58, 'bk');
    light(.71);
    b.front('lamp', a + .015, a + .095, h - .129, h - .05, .305);
  }
}

/** Arched lintel over the upper lights. The metal bars stand proud of
 * the sill, so the yellow panes disappear one by one as the car passes. */
function sash(b: CityMeshBuilder, x: number, level: number, office: boolean) {
  if (office) {
    b.tint(iron).box('metal', x - .89, x + .89, 7.55, 7.87, -.13, .04);
  } else {
    b.tint(iron).box('metal',x-.89,x+.89,5.25,7.87,-.13,.04);
    const previous = b.window;
    b.window = [level * .42, level < .04 ? WINDOW_KIND.dark : WINDOW_KIND.home];
    b.tint('#ad917b').front('glass',x-.735,x+.735,5.39,7.56,-.148);
    b.window = previous;
  }
  b.tint(granite).box('stone',x-.96,x+.96,5.18,5.34,-.27,0);
  for (const h of [5.37,6.12,6.84,7.56])
    b.tint('#3c3437').box('metal',x-.786,x+.786,h-.04,h+.04,-.212,-.139);
  b.box('metal',x-.056,x+.056,5.35,7.59,-.224,-.14);
  for (const side of [-1,1]) {
    const post = x + .772 * side;
    b.box('metal',post-.063,post+.063,5.36,7.61,-.215,-.144);
  }
  // Partly lowered blinds on some of the lit floors.
  if (level > .36 && !office) {
    for (let j=0; j<5; j++) {
      const h=7.46-.104*j;
      b.tint('#92745d').front('metal',x-.71,x+.71,h-.05,h,-.158);
    }
  }
  const arch = (a:number,r:number) => [x+r*Math.cos(a),7.58+.53*r*Math.sin(a),-.174] as const;
  for(let i=0;i<9;i++) {
    const a = i*Math.PI/9, c = a+Math.PI/9;
    b.tint(i===4 ? granite : '#ae5441');
    b.face('stone',[arch(a,.76),arch(c-.022,.76),arch(c-.022,1.05),arch(a,1.05)],[0,0,-1]);
    b.colour.setRGB(level*.53,level*.24,level*.095);
    b.face('lamp',[[x,7.6,-.17],arch(a,.71),arch(c-.04,.71)],[0,0,-1]);
  }
}

/** The end stores fly red nobori. The wider white pennants between them
 * use the lantern's silk print, including the name below the disc. */
function pennant(b: CityMeshBuilder, p: number) {
  b.tint(iron).box('metal',-6.1,-6,7.75,7.87,-2.55,0);
  b.box('metal',-6.17,-5.93,7.71,7.93,-2.66,-2.5);
  if (p<0) b.box('metal',-6.11,-4.05,7.75,7.87,-2.51,-2.42);
  b.colour.setRGB(Math.abs(p%17)/17,.83,1);
  if (p === 10 || p === 80) {
    const red = neonPrint('nobori', noboriIndex('SORA'));
    // Cut the name slightly shorter to keep the full roundel on the header.
    for (const [y0,y1,v0,v1] of [[3.5,5.82,0,.625],[5.82,7.74,.625,1]] as const) {
      b.print = printSlice(red, v0, v1);
      b.side('flag', -6.05, -2.42, -1.15, y0, y1, 1);
    }
    return;
  }
  const print = neonPrint('lantern',lanternIndex('SORA'));
  for (const [y0,y1,v0,v1] of [[3.5,4.8,.066,.416],[4.8,6.47,.416,.866],[6.47,7.74,.85,.87]] as const) {
    b.print=printSlice(print,v0,v1);
    if (p<0) b.front('flag',-6.03,-4.18,y0,y1,-2.45);
    else b.side('flag',-6.05,-2.42,-.57,y0,y1,1);
  }
}

/** Race-day cloth laced to two gallery posts, three railing bays either
 * side of the doors. The span can sag and bow clear of the ironwork. */
function galleryBanner(b: CityMeshBuilder, p: number) {
  for (const x of [-4.35, 4.35]) {
    b.tint('#a07152').box('metal', x - .026, x + .026, 4.75, 5.99, -1.86, -1.8, '');
    for (const y of [4.84, 5.89]) {
      b.tint(iron).box('metal', x - .046, x + .046, y - .04, y + .04, -1.88, -1.5, '');
      b.tint('#d3b481').front('metal', x - .032, x + .032, y - .025, y + .025, -1.89);
    }
  }
  b.print = neonPrint('banner', p === 24 ? 1 : 3); // SORA 1986 / SORA RACING
  b.colour.setRGB(p % 17 / 17, 1, 2);
  b.front('flag', -4.35, 4.35, 4.82, 5.9, -1.83);
}

function packingCase(b: CityMeshBuilder,x: number,y: number,z: number) {
  const pattern = b.pattern;
  b.pattern = WALL_PATTERN.siding;
  // The planks on the side away from the loading lamp sit in shadow.
  b.tint('#997044').box('wall', x, x+1.23, y+.072, y+.97, z, z+.89, 'bl');
  b.tint('#6e4931').side('wall', x, z, z+.89, y+.072, y+.97, -1);
  b.pattern = pattern;
  // Stamped inventory label and two lines of ink on each visible end.
  b.tint('#d6c0a2').front('metal', x+.72, x+1.04, y+.38, y+.57, z-.023);
  b.side('metal', x-.012, z+.49, z+.78, y+.38, y+.57, -1);
  for (const [v,w] of [[.43,.91],[.49,.99]]) {
    b.tint('#392f2c').front('metal', x+.76, x+w, y+v, y+v+.023, z-.03);
    b.side('metal', x-.018, z+.52, z+w-.24, y+v, y+v+.024, -1);
  }
  for (const a of [x+.09,x+1.04]) b.tint(iron).box('metal', a, a+.084, y, y+.98, z-.04, z+.9);
  for (const l of [y+.08,y+.8]) {
    b.tint('#875745').box('metal', x, x+1.23, l, l+.09, z-.061, z-.04);
    b.tint('#71492c').box('metal', x-.044, x+.01, l, l+.09, z-.04, z+.91, 'bk');
  }
}

/** The bent door runs along one side of the loading bay. The open half
 * looks into a store several metres deep with a glazed sorting office at
 * its end. On approach the near wall occludes the freight as you drive by. */
function sortingFloor(b: CityMeshBuilder, progress: number) {
  const print = b.print;
  const left = -.72, right = 3.08, end = 4.94;
  b.tint('#332b30').flat('metal', left, right, 0, end, 4.36, -1);
  b.tint('#736061').flat('stone', left, right, -.15, end, .232, 1);
  // The dock tiles are already in the shop atlas. Use a half-width crop
  // for the narrower rear office and a longer one along the stock aisle.
  b.colour.setRGB(.04, 1, 0);
  b.print = shopTilePrint(shopTileIndex('shipping-office'), .56);
  b.front('shop', left, right, .23, 4.36, end);
  for (const side of [-1, 1] as const) {
    const x = side < 0 ? right : left;
    const stock = ['drums', 'forklift', 'sacks', 'ropes'][Math.abs(progress + side) % 4];
    b.colour.setRGB(.04, 1, 0);
    b.print = shopTilePrint(shopTileIndex(stock), .76);
    b.side('shop', x, .26, end, .23, 4.36, side);
    b.tint('#653c32').box('wall', x-.054, x+.054, .2, 4.37, -.03, .27, 'bt');
    b.tint(iron).box('metal', x-.092, x+.092, .22, 4.36, -.28, -.028, 'bkt');
    for (let i = 0; i < 4; i++) {
      const h = .26 + i * .37;
      b.tint('#b47b35').box('metal', x-.103, x+.103, h, h+.164, -.3, -.053, 'bkt');
    }
  }
  b.print = print;
  for (const z of [.39, 2.78]) {
    b.tint(iron).box('metal', left, right, 4.03, 4.37, z, z+.16, '');
    b.tint('#8f6b55').box('metal', left, right, 4.02, 4.08, z-.058, z+.22, '');
    b.colour.setRGB(1.12, .67, .32);
    b.box('lamp', .35, 2.06, 3.97, 4.02, z+.03, z+.13, '');
  }
  // Leave a clear path from the door to the office.
  packingCase(b, 1.51, .24, 1.1);
  packingCase(b, 1.46, 1.22, 1.16);
}

// The façade shader resolves the fired-clay bond, mortar and lamp spill
// at the surface. Keep the wall open to shadowing under the loading hoist.
/** The edge is built down to the channel bed. Each store has a loading
 * shutter on tracks, iron tie beams, slate roof, pier and lit hoist bay. */
function store(b: CityMeshBuilder,p: number,open: boolean, modelled = false) {
  const random=seeded(414+p), brick=random()>.48 ? '#b06249' : '#984835';
  // At the three road-facing stores only. Keep the loading shutters
  // and the opposite quay on their existing, cheaper glass treatment.
  const staffed = arches.map((_, i) => p === 24 ? i !== 2 : p === 10 ? i < 2 : p === 66 && i > 1);
  const toe=p===-31 ? -10.08 : -3.08;
  b.tint('#746977').box('stone',-7,7,-3.1,.21,toe,17);
  b.tint(granite).box('stone',-7,7,-.17,.226,toe-.06,toe+.3);
  b.pattern=WALL_PATTERN.brick;
  b.tint(brick).box('wall',-6.92,6.92,.21,8.8,0,16,open ? 'btf' : 'bt');
  if (open) {
    b.front('wall', -6.92, modelled ? -3.08 : -.72, .21, 4.36, 0);
    b.front('wall', 3.08, 6.92, .21, 4.36, 0);
    if (staffed.includes(true)) {
      b.front('wall', -6.92, 6.92, 4.36, 5.39, 0);
      let start = -6.92;
      arches.forEach((x, i) => {
        if (!staffed[i]) return;
        b.front('wall', start, x - .735, 5.39, 7.56, 0);
        start = x + .735;
      });
      b.front('wall', start, 6.92, 5.39, 7.56, 0);
      b.front('wall', -6.92, 6.92, 7.56, 8.8, 0);
    } else b.front('wall', -6.92, 6.92, 4.36, 8.8, 0);
  }
  for (const z of [0,16]) b.face('wall',[[-6.92,8.8,z],[6.92,8.8,z],[0,12.84,z]],[0,0,z ? 1 : -1]);
  b.pattern=WALL_PATTERN.plain;
  for (const s of [-1,1]) {
    const e=7.14*s;
    b.tint('#625769').face('roof',[[0,12.87,-.48],[e,8.7,-.48],[e,8.7,16.5],[0,12.87,16.5]],[.5*s,.866,0]);
    b.tint(iron).face('metal',[[0,12.92,-.48],[e,8.75,-.48],[e,8.43,-.48],[0,12.6,-.48]],[0,0,-1]);
    const x=6.71*s;
    b.tint('#984239').box('wall',x-.24,x+.24,.2,8.8,-.2,.02);
    b.tint('#68505b').cylinder('metal',x,.2,-.32,.094,8.61,7);
    for (const y of [.51,3.61,6.33,8.46]) b.tint(iron).box('metal',x-.124,x+.124,y,y+.11,-.45,0);
  }
  b.tint(iron).box('metal',-6.51,6.51,4.63,4.81,-.28,0);
  b.box('metal',-.36,.36,9.14,11.47,-.04,0);
  for(let y=9.22;y<11.47;y+=.22) b.tint('#795254').box('metal',-.36,.36,y,y+.06,-.14,0);
  arches.forEach((x, i) => {
    const level = random() < .19 ? .038 : .18 + random() * .43;
    if (staffed[i]) tallyOffice(b, x, i + p / 2);
    sash(b, x, staffed[i] ? .76 : level, staffed[i]);
  });
  if (modelled) {
    // Mount the existing lightbox on the gallery so the fire doors slide
    // behind it. Keep the brick, glass, pennants and lamp spill in the city.
    const window = b.window;
    for (const x of [-2.82,3.38]) {
      b.window = [.08+random()*.19, x<0 && p===24 ? WINDOW_KIND.dark : WINDOW_KIND.office];
      b.tint('#917662').front('glass',x-1.111,x+1.111,2.984,3.656,-.702);
    }
    b.window = window;
    b.colour.setRGB(.04, 1, 0);
    b.print = shopTilePrint(shopTileIndex(p===10 ? 'customs' : p===24 ? 'canteen' : 'shipping-office'));
    b.front('shop',-2.97,2.97,1.43,2.893,6.178);
    for (const x of [-3.64,3.64]) {
      b.wallLamp(x,3.74,-1.31,2.76,p);
      b.beacon(x,3.78,-1.31,3.5,1.6,.32,.56);
    }
    for (const x of [3.56,5.67]) b.tint(iron).box('metal',x-.037,x+.037,3.18,4.87,-1.58,-1.5);
    b.tint(iron).box('metal',3.06,6.18,2.56,3.46,-1.71,-1.47);
    b.colour.setRGB(0,.38,1);
    b.print=signPrint('fascia',signIndex('fascia','三栄倉庫'));
    b.front('sign',3.12,6.12,2.64,3.39,-1.72);
    if (p === 24 || p === 66) galleryBanner(b, p);
    pennant(b,p);
    return;
  }
  if (open) sortingFloor(b,p);
  b.tint('#251f32').box('metal',-3.16,open ? -.72 : 3.16,.23,4.44,-.18,.02);
  b.tint('#715461').box('metal',-4.12,4.12,4.38,4.55,-.35,0);
  // Cast-iron rollers above the two ends of the sliding shutter.
  for (const x of [-2.74, open ? -1.02 : 2.71]) {
    b.tint(iron).box('metal', x-.096, x+.096, 4.11, 4.56, -.384, -.226, 'bk');
    b.tint('#7c5c4f').box('metal', x-.15, x+.15, 4.34, 4.46, -.421, -.352, 'bk');
  }
  b.pattern=WALL_PATTERN.sheet;
  const end=open ? -.72 : 3.1;
  b.tint('#8e8585').box('wall',-3.07,end,.23,4.32,-.24,-.18);
  b.pattern=WALL_PATTERN.plain;
  for(let x=-3.05;x<=end;x+=.74) b.tint(iron).box('metal',x,x+.06,.23,4.32,-.31,-.23);
  b.tint('#957866').box('metal',-3.07,end,.28,.4,-.346,-.235,'bk');
  for (const h of [.93,1.44]) b.tint('#936950').box('metal',end-.366,end-.216,h,h+.053,-.46,-.234);
  b.tint(iron).box('metal',end-.324,end-.269,.887,1.54,-.475,-.418,'bk');
  if(open) {
    for(const x of [-.53,.76,2.05]) packingCase(b,x,.22,-1.2);
    packingCase(b,.41,1.2,-1.15);
    packingCase(b,.65,.22,-2.2);
  }
  for(const x of [-4.93,4.93]) {
    b.tint(iron).cylinder('metal',x,.21,-1.43,.42,1.29,10);
    for(const y of [.35,1.24]) b.tint('#71667c').cylinder('metal',x,y,-1.43,.439,.074,10,false);
  }
  const lamp=open ? 1.26 : 4.91;
  b.tint(iron).box('metal',lamp-.044,lamp+.044,4,4.12,-1.15,0);
  b.cylinder('metal',lamp,3.81,-1.12,.36,.18,9);
  b.colour.setRGB(4.56,2.1,.58);
  b.cylinder('lamp',lamp,3.71,-1.12,.31,.11,9);
  b.wallLamp(lamp,3.64,-1.22,2.7,p);
  b.beacon(lamp,3.66,-1.12,3.5,1.6,.32,.56);
  if(open) {
    b.tint(iron).box('metal',3.26,6.38,2.84,3.74,-.14,.02);
    b.colour.setRGB(0,.38,1);
    b.print=signPrint('fascia',signIndex('fascia','三栄倉庫'));
    b.front('sign',3.32,6.32,2.92,3.67,-.16);
  }
  pennant(b,p);
}

/** The wharves form a right angle around the hairpin at the grid.
 * Each bay belongs to one road chunk, including those behind the start. */
export function portWharf(b: CityMeshBuilder,from: number,to: number, batch?: ReturnType<PortStores['batch']>) {
  const pattern=b.pattern, print=b.print;
  for (let i=0;i<6;i++) {
    const z=10+14*i, p=-31-14*i;
    // The two middle berths belong to one company under one roof.
    // Stream them by the mid-point of their shared apron.
    if (i === 2 && from <= 45 && to > 45) {
      b.frame(-12.1, .045, 45, -Math.PI / 2);
      saneiShed(b);
      saneiClubSign(b);
    }
    if (i !== 2 && i !== 3 && z>=from && z<to) {
      b.frame(-12.1,.001*z,z,-Math.PI/2);
      const open = i%3!==2;
      if (open) batch?.add(z);
      store(b,z,open,open && !!batch);
    }
    if (i<5 && p>=from && p<to) {
      b.frame(4+14*i,0,i===0 ? -52 : -45,Math.PI);
      store(b,p,i%3!==1);
    }
  }
  b.frame(0,0,0,0);
  b.print=print;
  b.pattern=pattern;
}
