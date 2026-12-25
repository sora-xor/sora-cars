import { type CityMeshBuilder, type Vec3, PAPER_LIGHT } from './geometry';
import { shopTileIndex, shopTilePrint } from './shop-tiles';

const iron = '#312535', bronze = '#b68d5e', cream = '#ecd194';

/** Four enamel letters across the front of the canopy. The strokes have
 * their own edges so the thinner uprights hold up on the long approach. */
function nameboard(b: CityMeshBuilder) {
  b.tint(iron).box('metal', -4.35,4.35,3.63,5.36,-3.09,-2.58);
  b.colour.setRGB(1.25,.85,.39);
  b.front('lamp',-4.23,4.23,3.72,5.27,-3.11);
  const glyphs = [
    // 桜
    [[0,3,4,3],[2,0,2,10],[2,3,0,7],[2,4,3.6,6],[4,0,5,2.3],[6,0,7,2.3],[10,0,8,3],
     [4,5,10,5],[7,3,5,7],[5,7,10,10],[9,5,7,8],[7,8,4,10]],
    // 木
    [[0,3,10,3],[5,0,5,10],[5,3,0,9],[5,3,10,9]],
    // 町
    [[0,1,0,9],[0,1,5,1],[5,1,5,9],[0,8,5,8],[0,4.5,5,4.5],[2.5,1,2.5,8],[5.7,1,10,1],[8,1,8,10],[6,10,8,10]],
    // 駅
    [[.5,.4,4.7,.4],[.5,0,.5,6],[.5,2.3,4,2.3],[.5,4,4,4],[.5,6,4.4,6],[2.5,.4,2.5,6],[4.4,6,4,10],
     [.6,7,.1,9.7],[1.6,7,1.8,9],[2.6,7,3,8.6],[6,.4,9.6,.4],[6,0,6,7],[6,7,5,10],[9.6,0,9.6,5],[6,4.5,10,4.5],[7.7,4.5,10,10]],
  ] as const;
  b.tint(iron);
  glyphs.forEach((strokes, i) => {
    for (const [a,c,d,e] of strokes) {
      const angle = Math.atan2(e - c, d - a), u = .059 * Math.cos(angle), v = .059 * Math.sin(angle);
      const p = (x: number, y: number, sign: number): Vec3 =>
        [3.4 - i * 1.86 - .122 * x + v * sign, 5.1 - .122 * y - u * sign, -3.144];
      b.face('metal', [p(a,c,1),p(a,c,-1),p(d,e,-1),p(d,e,1)], [0,0,-1]);
    }
  });
}

/** Clock hall on the inland bank. The platform canopy continues along the
 * existing concrete viaduct, with the catenary portals still above it. */
export function sakuragichoHall(b: CityMeshBuilder): void {
  b.stationModel?.();
  const { print } = b;
  for (const x of [-5.2, 0, 5.2]) {
    b.colour.setRGB(1.07, .46, .105);
    b.paperLight(PAPER_LIGHT.shoji, () => b.front('lamp',x-1.7,x+1.7,4.8,9.8,1.94));
    for (let j = -2; j <= 2; j++) {
      const at = x + j * .85;
      b.tint(iron).box('metal',at-.056,at+.056,4.72,9.81,1.78,1.96,'bt');
    }
    for (const y of [4.71,6.05,7.47,8.42,9.72])
      b.box('metal',x-1.83,x+1.83,y,y+.134,1.72,1.96,'bk');
    b.tint(cream).box('wall',x-2,x+2,4.52,4.72,1.56,2);
  }
  for (const x of [-9,-7.6,-2.6,2.6,7.6,9]) {
    b.tint(bronze).box('metal',x-.13,x+.13,4.18,10.28,1.61,2,'bt');
    b.tint(iron).box('metal',x-.23,x+.23,9.92,10.32,1.5,1.99);
  }
  // Raking timber verge with cream pinstripe and a lintel below the clock.
  for (const s of [-1,1]) {
    const at = (d: number, y: number): Vec3 => [d*s,15.3 - .477*d + y,1.34];
    b.tint(iron).face('metal',[at(0,0),at(10.7,0),at(10.7,-.4),at(0,-.4)],[0,0,-1]);
    b.colour.setRGB(.45,.22,.053);
    b.face('lamp',[at(0,-.4),at(10.7,-.4),at(10.7,-.49),at(0,-.49)],[0,0,-1]);
  }
  b.tint(iron).box('metal',-10.4,10.4,10.08,10.46,1.34,2.03);
  b.colour.setRGB(.52,.231,.051);
  b.front('lamp',-10.34,10.34,10.17,10.25,1.31);
  b.tint('#ffe0a5').soffit(-10.95,10.95,-2.75,1.85,3.68);
  nameboard(b);
  const bay = (x: number, z: number, tile: string) => {
    b.print = shopTilePrint(shopTileIndex(tile));
    b.colour.setRGB(.14,1.19,0);
    b.front('shop',x-2.72,x+2.72,.12,3.55,z);
    b.tint(iron).box('metal',x-2.75,x+2.75,3.4,3.65,z-.16,z+.03);
    for (const post of [-2.65,-.92,.92,2.65])
      b.box('metal',x+post-.073,x+post+.073,0,3.6,z-.15,z+.03,'bt');
    b.colour.setRGB(1.54,.88,.37);
    b.front('lamp',x-2.38,x+2.38,3.25,3.36,z-.176);
  };
  bay(-5.6,1.87,'travel');
  bay(0,1.87,'lifts');
  bay(5.6,1.87,'reception');
  bay(-21.1,3.83,'post');
  bay(-14.9,3.83,'books');
  for (const x of [-9.8,-5.8,5.8,9.8]) {
    b.tint(iron).box('metal',x-.105,x+.105,-.05,3.7,-2.6,-2.4,'bt');
    b.tint(bronze).box('metal',x-.18,x+.18,.04,.61,-2.68,-2.32);
    b.colour.setRGB(1.9,.73,.19);
    b.box('lamp',x-.26,x+.26,2.88,3.48,-2.77,-2.23);
    b.beacon(x,3.12,-2.84,2.1,.66,.13,.56);
  }
  for (const x of [-24,-20.8,-17.6,-14.4,-11.2]) {
    b.colour.setRGB(.68,.316,.074);
    b.front('lamp',x-1.37,x+1.37,4.17,5.19,3.93);
    b.tint(iron).box('metal',x-.05,x+.05,4.14,5.24,3.78,4.01);
  }
  b.tint(iron).box('metal',-26.2,-10,3.64,3.98,2.04,4.05);
  b.tint('#fed69e').soffit(-26.1,-10,2.13,3.98,3.61);
  // Waiting rooms stand behind the front line of columns. The upper
  // fascia projects over the tubes, still below the catenary gantries.
  b.tint(iron).box('metal',-31,31,10.92,11.43,23.5,32);
  for (let x=-28; x<=28; x+=7) {
    b.tint(bronze).box('metal',x-.13,x+.13,7.37,11,24.5,24.8,'bt');
    b.colour.setRGB(.78,.47,.17);
    b.front('lamp',x-2.72,x+2.72,10.76,10.94,23.53);
    if (Math.abs(x) < 14) continue;
    b.tint(iron).box('metal', x-2.91,x+2.91,7.38,10.97,26,30,'bt');
    b.colour.setRGB(.41,.18,.063);
    for (let i=-2; i<=2; i++)
      b.front('lamp',x+i*1.1-.49,x+i*1.1+.49,8.49,10.4,25.94);
  }
  b.print = print;
}
