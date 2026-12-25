import { PAPER_LIGHT, type CityMaterialKey, type CityMeshBuilder, type Vec3 } from './geometry';
import { siteBoard } from './signs';
import { paperLamp } from './town-eaves';

const TILE = '#494457', INK = '#34202a', CEDAR = '#89402a', VERMILION = '#b33925';
const GOLD = '#e4ae60', PLASTER = '#ffedcc';
const sides = [-1, 1] as const;

/** The west wall fills the view over Shijō Ōhashi. Continue the timber
 * galleries, lanterns and carved fascia around the corner onto Shijō. */
function elevation(b: CityMeshBuilder, west: boolean, maneki: boolean) {
  // u runs along the frontage, d out into the pavement.
  const p = (u: number, y: number, d: number): Vec3 => west ? [-7-d,y,u] : [u,y,-d];
  const normal = (u: number, y: number, d: number): Vec3 => west ? [-d,y,u] : [u,y,-d];
  const out = normal(0,0,1);
  const panel = (key: CityMaterialKey, a: number, c: number, y: number, h: number, d: number) => {
    if (west) b.side(key,-7-d,a,c,y,h,-1);
    else b.front(key,a,c,y,h,-d);
  };
  const beam = (key: CityMaterialKey, a: number, c: number, y: number, h: number, back: number, d: number) => {
    if (west) b.box(key,-7-d,-7-back,y,h,a,c,'r');
    else b.box(key,a,c,y,h,-d,-back,'k');
  };
  const plaque = (name: 'minamiza'|'kaomise', u: number, y: number, width: number, height: number, d: number) => {
    const a = u-width/2, c = u+width/2;
    b.tint(INK);
    beam('wall',a-.21,c+.21,y-.21,y+height+.21,.21,d-.02);
    b.colour.setRGB(.86,.39,.087);
    panel('lamp',a-.093,c+.093,y-.093,y+height+.093,d);
    const saved = b.print, [l,v0,r,v1] = siteBoard(name);
    // The board strip is four to one. Crop the margins around these short titles.
    const cut = (r-l)*(name==='minamiza' ? .25 : .16);
    b.print = [l+cut,v0,r-cut,v1];
    b.tint('#ffefdb');
    panel('sign',a,c,y,y+height,d+.024);
    b.print = saved;
  };

  // The convex crest and concave tails of a karahafu. A deep return under
  // the gilt border catches the light when the camera passes the corner.
  const gable = (centre: number, width: number, base: number, rise: number, depth: number) => {
    const h = (v: number) => base+rise*(.5+.5*Math.cos(v*Math.PI));
    const point = (v: number, d: number, dy: number) => p(centre+v*width,h(v)+dy,d);
    const segments = 8;
    for (let i=-segments; i<segments; i++) {
      const a = i/segments, c = (i+1)/segments;
      const dx = width*(c-a), dy = h(c)-h(a), len = Math.hypot(dx,dy);
      const band = (y: number, top: number) => [point(a,depth,y),point(c,depth,y),point(c,depth,top),point(a,depth,top)];
      b.tint(PLASTER).face('floodlit',[p(centre+a*width,base-.22,depth-.38),p(centre+c*width,base-.22,depth-.38),
        point(c,depth-.38,0),point(a,depth-.38,0)],out);
      b.tint(TILE).face('roof',[point(a,-.03,.42),point(c,-.03,.42),point(c,depth,.42),point(a,depth,.42)],
        normal(-dy/len,dx/len,0));
      if (base>17) {
        // Carry each dormer's crest back down into the main hip. Its back is
        // visible in silhouette when the bridge almost lines up with the wall.
        const slope = .8, scale = 1/Math.hypot(dy/dx,1,slope);
        b.face('roof',[point(a,-.03,.42),point(c,-.03,.42),point(c,-5.03,-3.58),point(a,-5.03,-3.58)],
          normal(-dy/dx*scale,scale,-slope*scale));
      }
      b.tint('#887786').face('roof',band(.27,.42),out);
      b.tint(INK).face('wall',band(-.13,.27),out);
      b.colour.setRGB(.84,.39,.076);
      b.face('lamp',band(-.22,-.13),out);
      b.tint(CEDAR).face('wall',[point(a,depth,-.22),point(c,depth,-.22),point(c,depth-.4,-.22),point(a,depth-.4,-.22)],
        normal(dy/len,-dx/len,0));
    }
    b.tint(CEDAR);
    beam('floodlit',centre-width,centre+width,base-.46,base-.19,.03,depth);
    b.tint(INK);
    beam('wall',centre-width,centre+width,base-.61,base-.46,.03,depth-.13);
    // Carved gilt fan between paired cedar struts.
    for (const s of sides) {
      b.tint(TILE).face('roof',[point(s,depth,-.22),point(s,depth,.42),point(s,-.03,.42),
        point(s,base>17 ? -.83 : -.03,-.22)],normal(s,0,0));
      const x = centre+s*width*.31;
      b.tint(CEDAR);
      beam('floodlit',x-.15,x+.15,base-.2,h(.31)-.11,depth-.44,depth-.21);
    }
    const fan = (i: number, r: number) => {
      const t = i*Math.PI/12;
      return p(centre+Math.sin(t)*r,base+.12+Math.cos(t)*r,depth-.18);
    };
    for (let i=-4;i<4;i++) {
      b.tint(i%2 ? GOLD : CEDAR).face('floodlit',[fan(i,.21),fan(i+1,.21),fan(i+1,rise*.62),fan(i,rise*.62)],out);
    }
  };

  const lo = west ? 0 : -7, hi = west ? 40 : 37.64, start = west ? 0 : -5;
  // The dark foot and two stepped canopies, with the warm slit of reflected
  // light below the drip edge and short rafter tails above the uprights.
  b.tint(INK);
  beam('wall',lo,hi,-.08,.53,0,.47);
  for (const y of [4.87,9.19,14.19,17.98]) {
    const d = y<5 ? 2.14 : y>17 ? 1.08 : 1.42;
    b.tint(TILE);
    beam('roof',lo,hi,y-.17,y,.04,d);
    b.tint(CEDAR);
    beam('floodlit',lo,hi,y-.41,y-.17,.04,d-.055);
    b.colour.setRGB(y<10 ? .57 : .3,.115,.032);
    panel('lamp',lo,hi,y-.35,y-.283,d-.038);
  }
  for (let j=0; j<=8; j++) {
    const u=start+5*j;
    for (const y of [4.87,9.19]) {
      b.tint(CEDAR);
      beam('floodlit',u-.24,u+.24,y-.84,y-.39,.05,1.31);
      b.tint(GOLD);
      panel('floodlit',u-.15,u+.15,y-.75,y-.49,1.325);
    }
    b.tint(INK);
    beam('wall',u-.19,u+.19,.16,8.91,.02,.45);
    for (const h of [.68,3.67,5.48,8.02]) {
      b.tint(GOLD);
      panel('floodlit',u-.19,u+.19,h,h+.11,.46);
    }
  }
  // Eight timber bays face the river. On Shijō the same framing fits over
  // the existing lobby panes. Keep their upper floor visible behind the rail.
  for (let i=0; i<8; i++) {
    const u=start+2.5+5*i;
    if (west) {
      b.tint(INK);
      panel('wall',u-2.34,u+2.34,.41,8.82,.084);
      for (const y of [.75,5.43,10.68]) {
        const height = y<1 ? 3.18 : 2.64;
        b.colour.setRGB(.46+.14*((i+1)%3),.21+.09*(i%3),.072);
        b.paperLight(y<1 ? PAPER_LIGHT.shoji : PAPER_LIGHT.fanlight,
          ()=>panel('lamp',u-1.96,u+1.96,y,y+height,.15));
        b.tint(CEDAR);
        for (const dx of [-2,-1,0,1,2]) panel('wall',u+dx-.072,u+dx+.072,y,y+height,.184);
        panel('wall',u-2,u+2,y+.72*height,y+.72*height+.1,.191);
        b.tint(INK);
        beam('wall',u-2.2,u+2.2,y-.19,y,.04,.4);
      }
    } else {
      b.tint(INK);
      panel('wall',u-2.29,u+2.29,.48,1.99,.09);
      b.colour.setRGB(.58,.24,.06);
      b.paperLight(PAPER_LIGHT.shoji,()=>panel('lamp',u-1.55,u+1.55,.54,3.82,.118));
      b.tint(CEDAR);
      for (const dx of [-1.55,-.775,0,.775,1.55]) panel('wall',u+dx-.055,u+dx+.055,.54,3.82,.15);
      if (!maneki) {
        b.colour.setRGB(.44,.207,.049);
        b.paperLight(PAPER_LIGHT.fanlight,()=>panel('lamp',u-1.42,u+1.42,10.78,13.21,.094));
      }
    }
    b.tint(INK);
    panel('wall',u-1.56,u+1.56,15.61,17.21,.056);
    for (let j=-4;j<=4;j++) {
      const x=u+j*.322;
      b.tint('#a26643');
      panel('floodlit',x-.054,x+.054,15.62,17.22,.08);
    }
    // Chōchin over the foyer doors. Red pairs bracket the central bays.
    const [x,y,z] = p(u,4.52,1.36);
    paperLamp(b,x,y,z,i===2 || i===5,1.59,west && i<=3);
    b.beacon(x,3.66,z,1.6,.48,.115,.76);
    if (i===1 || i===4 || i===7) {
      const [x1,y1,z1] = p(u-2.5,4.52,1.65);
      b.tint(INK).cylinder('metal',x1,y1-.14,z1,.145,.14,6,false);
      b.colour.setRGB(1.55,.083,.019);
      b.cylinder('lamp',x1,y1-1.05,z1,.32,.91,8,false);
      b.tint(INK).cylinder('metal',x1,y1-1.16,z1,.27,.11,6,false);
    }
  }
  for (const y of [5.56,6.27]) {
    b.tint(VERMILION);
    beam('floodlit',lo,hi,y,y+.16,.67,.91);
  }
  for (let i=0; i<=40; i++) {
    const u=start+i;
    b.tint(CEDAR);
    if (i%5===0) beam('wall',u-.089,u+.089,4.88,6.28,.71,.854);
    else panel('wall',u-.069,u+.069,4.88,6.28,.854);
  }

  if (west) {
    // Label the bridge end, where the full name can still be read at speed.
    plaque('minamiza',6.1,5.39,6.1,2.87,1.28);
    gable(8.95,7.02,18.36,3.71,1.73);
    gable(29.16,7.02,18.36,3.71,1.73);
  } else {
    plaque('minamiza',15,5.35,5.87,2.89,1.27);
    gable(15,7.04,14.32,3.19,2.38);
    // The two pre-existing roof triangles and the main hip start on
    // different levels. Close the gable ends under both curved caps.
    for (const x of [6,24]) {
      gable(x,6.46,18.22,3.94,1.83);
      b.tint(INK);
      beam('wall',x-6.45,x+6.45,17.74,18.2,.02,1.36);
    }
  }
}


/** Frame the twelve seasonal playbills. Set the three characters from
 * the horizontal 顔見世 board in a column, flanked by a vermilion seal. */
function playbills(b: CityMeshBuilder) {
  const [l,v0,r,v1] = siteBoard('kaomise'), saved = b.print;
  for (let i=0; i<12; i++) {
    const x = -4.25+i*3.5;
    b.tint(INK).box('wall',x-1.46,x+1.46,10.55,13.86,-.48,-.3,'k');
    b.tint('#efd4aa').front('floodlit',x-1.35,x+1.35,10.66,13.75,-.49);
    for (const s of sides) {
      const u=x+s*1.21;
      b.tint(VERMILION).front('floodlit',u-.046,u+.046,10.81,13.59,-.5);
    }
    if (i%3===1) {
      b.tint(VERMILION).front('floodlit',x-.98,x+.98,10.91,13.51,-.524);
      // An open fan in vermilion and gold.
      const point = (k: number, rad: number): Vec3 => [x+rad*Math.sin(k*.196),11.35+rad*Math.cos(k*.196),-.545];
      for (let k=-3; k<3; k++) b.tint(k%2 ? GOLD : PLASTER)
        .face('floodlit',[point(k,.29),point(k+1,.29),point(k+1,1.59),point(k,1.59)],[0,0,-1]);
    } else {
      for (let j=0; j<3; j++) {
        const u = (l+r)/2+(j-1)*(r-l)*45/255, h = 12.64-j*.871;
        const half = (r-l)*22.5/255;
        b.print = [u-half,v0,u+half,v1];
        b.tint('#e9dbb9').front('sign',x-.35,x+.35,h,h+.9,-.53);
      }
      b.tint(VERMILION).front('floodlit',x-.94,x-.62,10.91,11.26,-.538);
    }
  }
  b.print = saved;
}

export function minamizaFront(b: CityMeshBuilder, maneki: boolean) {
  elevation(b,true,maneki);
  elevation(b,false,maneki);
  // Turn the lamp fascia round the outer corner where both canopies meet.
  for (const y of [4.87,9.19,14.19,17.98]) {
    const d = y<5 ? 2.14 : y>17 ? 1.08 : 1.42;
    b.tint(TILE).box('roof',-7-d,-7,y-.17,y,-d,0,'rk');
    b.tint(CEDAR).box('floodlit',-7-d+.055,-7,y-.41,y-.17,-d+.055,0,'rk');
  }
  if (maneki) playbills(b);
  // Copper and gilt bands around the licence turret on the main pitch.
  for (const y of [23.14,26.6]) {
    b.tint(INK).box('wall',10.68,19.32,y,y+.33,5.56,12.44,'');
    b.colour.setRGB(.68,.32,.074);
    b.box('lamp',10.65,19.35,y+.12,y+.21,5.53,12.47,'bt');
  }
  b.tint('#fff7df').side('floodlit',10.97,6.14,11.86,23.44,26.61,-1);
  const saved = b.print;
  b.print = siteBoard('minamiza');
  b.tint('#ffefdf').front('sign',11.4,18.6,23.5,26.5,5.86);
  b.print = saved;
}
