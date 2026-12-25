/** Hand-set light boxes, menus, coffee tin labels and service plates for the side street. */
import { writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { launchChromium } from '../../scripts/lib/browser-launch.mjs';

const browser = await launchChromium({ headless: true, channel: 'chrome', args: ['--disable-gpu'] });
try {
  const image = await (await browser.newPage()).evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const pen = canvas.getContext('2d');
    const bone = '#fff3cb', black = '#210e16', amber = '#ffc466', flame = '#de3425';
    const red = '#a00d1a', jade = '#065756', cobalt = '#0b3573';
    const mincho = '"Hiragino Mincho ProN",serif', gothic = '"Hiragino Kaku Gothic StdN",sans-serif';
    function box(x,y,w,h,color) {
      pen.fillStyle = color; pen.fillRect(x,y,w,h);
    }
    function line(x,y,u,v,width,c) {
      pen.lineWidth=width; pen.strokeStyle=c; pen.beginPath(); pen.moveTo(x,y); pen.lineTo(u,v); pen.stroke();
    }
    function word(x,y,w,h,text,color,font=mincho) {
      pen.save();
      pen.translate(x,y);
      pen.font='bold '+h+'px '+font;
      pen.scale(w/pen.measureText(text).width,1);
      pen.textBaseline='middle'; pen.textAlign='center'; pen.fillStyle=color;
      pen.fillText(text,0,0);
      pen.restore();
    }
    function cup(x,y,s,ink) {
      pen.save(); pen.translate(x,y); pen.scale(s,s);
      pen.strokeStyle=ink; pen.lineWidth=7; pen.beginPath();pen.arc(39,-4,14,0,7);pen.stroke();
      pen.beginPath(); pen.ellipse(0,-14,40,39,0,0,Math.PI); pen.fillStyle=ink; pen.fill();
      line(-52,30,52,30,6,ink);
      for(let k=-1;k<=1;k++) {
        const a=k*18; pen.beginPath();pen.moveTo(a,-25);
        pen.bezierCurveTo(a+16,-41,a-15,-41,a+2,-58);pen.stroke();
      }
      pen.restore();
    }
    box(0,0,1024,1024,black);
    // Reverse-painted glass transom.
    box(0,0,1024,112,'#441424');
    for(const y of [8,101]) box(10,y,1004,3,amber);
    cup(81,66,.85,bone);
    word(285,56,229,52,'純 喫 茶',amber);
    word(597,54,301,80,'す み れ',bone);
    word(886,44,170,26,'COFFEE',bone,'Georgia');
    word(887,77,154,23,'&  TEA',amber,'Georgia');
    // Projecting red opal cabinet.
    box(0,120,180,900,'#bc131a');
    for(const x of [6,171]) box(x,126,3,886,amber);
    cup(90,226,1.18,bone);
    word(90,306,137,25,'COFFEE',bone,'Georgia');
    for (const [i,c] of [...'すみれ'].entries()) word(90,428+i*162,138,153,c,bone);
    box(1,850,178,169,bone);
    word(90,907,154,46,'純喫茶',red,gothic);
    word(90,973,143,24,'SUMIRE',black,'Georgia');
    // The vending machine has two cold shelves and a hot shelf.
    box(188,120,300,440,'#bde9e5');
    for(let row=0;row<3;row++){
      const y=120+row*147;
      box(188,y+104,300,42,row===2?red:cobalt);
      for(let i=0;i<7;i++){
        const x=195+i*42, orange=i<2&&row===0;
        const c=[flame,red,'#f88600',jade,cobalt,black,'#692e16'][(i+row*2)%7];
        const top=y+(orange?30:12);
        box(x,top,33,y+99-top,c);
        box(x+1,top,31,5,'#ddd7c4'); box(x,y+94,33,5,'#8b8580');
        box(x+4,top+6,3,y+86-top,'#ffffff40');
        word(x+16,y+64,28,14,row===2?'豆':i<3?'果汁':'ソラ',bone,gothic);
        word(x+16,y+121,24,12,'100',bone,'Arial');
        box(x+9,y+133,13,7,'#71ffd8');
      }
    }
    box(188,574,300,105,cobalt);
    word(338,623,260,52,'みなと飲料',bone,gothic);
    // Two menu boards with a dark rosewood surround.
    for(let i=0;i<2;i++) {
      const x=500+260*i, ink=i?bone:black;
      box(x,120,248,384,i?'#144638':bone);
      cup(x+124,195,1.05,i?amber:red);
      word(x+124,263,198,26,i?'本日のおすすめ':'お品書き',i?amber:red);
      const items=i?['ブレンド　 ３００','プリン　　 ２５０','ピラフ　　 ５００','ナポリタン ５５０']:['珈琲　　 ３００','紅茶　　 ３００','トースト ２５０','ケーキ　 ３００'];
      for(let j=0;j<4;j++)word(x+124,317+39*j,198,22,items[j],ink);
      line(x+19,289,x+229,289,2,ink);
      line(x+19,461,x+229,461,2,ink);
    }
    box(500,520,508,158,jade);
    word(754,598,427,97,'関 内  四 丁 目',bone,gothic);
    for(const [i,txt] of ['すみれビル','関内商事','搬 出 入 口'].entries()){
      const y=700+104*i;
      box(192,y,382,96,i===2?red:bone);
      word(383,y+48,328,65,txt,i===2?bone:cobalt,gothic);
      box(590,y,414,96,jade);
      word(797,y+48,322,63,['非常口','従業員通用口','関内通り'][i],bone,gothic);
    }
    // Translucent dust and flyspecks stay fixed on the printed surfaces.
    let seed=1986;
    const rnd=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    for(let i=0;i<14000;i++) box(rnd()*1024,rnd()*1024,1.7,rnd()*3,i%3?'#381e111a':'#fffad21c');
    return canvas.toDataURL().split(',')[1];
  });
  const webp=execFileSync('cwebp',['-quiet','-q','94','-sharp_yuv','-o','-','--','-'],{
    input:Buffer.from(image,'base64'),maxBuffer:8<<20 });
  await writeFile(new URL('../../public/assets/models/sumire/print.webp',import.meta.url),webp);
  console.log('Sumire print',webp.length,'bytes');
} finally { await browser.close(); }
