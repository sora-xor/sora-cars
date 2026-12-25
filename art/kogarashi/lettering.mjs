/** The front is built from printed glass, chrome trim and individual bulbs.
 * Compose the signwriter's artwork and the distant room in one sRGB atlas. */
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { launchChromium } from '../../scripts/lib/browser-launch.mjs';

const browser = await launchChromium({ headless: true, channel: 'chrome', timeout: 180000, args: ['--disable-gpu'] });
try {
  const bitmap = async name => 'data:image/png;base64,' + (await readFile(new URL(name, import.meta.url))).toString('base64');
  const data = await (await browser.newPage()).evaluate(async ([backdrop, crest, pinboards]) => {
    const image = async url => { const i = new Image(); i.src=url; await i.decode(); return i; };
    const c = document.createElement('canvas');
    c.width=2048; c.height=2048;
    const g=c.getContext('2d');
    const warm='#fff0bf', cream='#fff6e3', amber='#f9a326', claret='#6f1122', red='#bb2126', ink='#0c2130', teal='#075356';
    const mincho='"Hiragino Mincho ProN",serif', kaku='"Hiragino Kaku Gothic StdN",sans-serif';
    function box(x,y,w,h,col){ g.fillStyle=col;g.fillRect(x,y,w,h); }
    function text(x,y,w,h,str,col,font=kaku,edge=null) {
      g.save();g.translate(x,y);g.font='900 '+h+'px '+font;
      g.scale(w/g.measureText(str).width,1);g.textBaseline='middle';g.textAlign='center';
      if(edge){ g.strokeStyle=edge;g.lineJoin='round';g.lineWidth=h*.08;g.strokeText(str,0,0); }
      g.fillStyle=col;g.fillText(str,0,0);g.restore();
    }
    function sun(x,y,r,col,count=8) {
      g.fillStyle=col;g.beginPath();
      for(let k=0;k<count*2;k++){
        const t=k*Math.PI/count,d=r*(k%2?.27:1);
        g.lineTo(x+d*Math.cos(t),y+d*Math.sin(t));
      }
      g.closePath();g.fill();
    }
    function disc(x,y,r,col) {g.beginPath();g.fillStyle=col;g.arc(x,y,r,0,7);g.fill();}
    box(0,0,2048,2048,ink);
    // Bronze capitals and a vermilion five-character enamel fascia. The
    // two treatments use the same steel shell but different house names.
    for(const i of [0,1]) {
      const y=i*200;
      box(0,y,2048,192,i?claret:teal);
      for(let k=0;k<5;k++)for(const s of [-1,1]){
        box(s===1?2048-436:0,y+39+k*24,436,12,[red,'#f16b22',amber,warm,cream][k]);
      }
      sun(434,y+94,87,warm); sun(1614,y+94,87,warm);
      for(let k=0;k<5;k++){
        const x=538+126*k;
        disc(x,y+96,58,amber);disc(x,y+96,52,i?teal:red);
        text(x,y+95,79,84,'パチンコ'[k]??'★',cream,kaku);
      }
      for(const off of [6,0]){
        text(1332+off,y+77+off,365,129,i?'明星':'銀河',off?claret:cream,mincho,off?null:amber);
        text(1332,y+164,306,22,i?'M Y O J O':'G I N G A',warm,'Georgia');
      }
    }
    const logo=await image(crest);
    box(0,400,560,184,cream);
    disc(84,492,72,'white');
    g.save();g.beginPath();g.arc(84,492,66,0,Math.PI*2);g.clip();
    g.drawImage(logo,263,188,1071,1071,18,426,132,132);g.restore();
    text(359,466,331,80,'SORA',red,'Arial');
    text(359,538,326,33,'MOTOR CLUB',ink,'Arial');
    box(576,400,848,184,red);
    for(const y of [412,567])box(596,y,804,5,amber);
    text(1000,490,728,136,'新 装 開 店',cream);
    box(1440,400,608,184,ink);
    text(1744,448,462,55,'昭 和 六 十 一 年',warm,mincho);
    text(1744,535,508,57,'大　感　謝　祭',cream);
    // Preserve a gutter between the enamel boards for filtering.
    const boards=await image(pinboards);
    for(let i=0;i<3;i++) {
      const w=boards.naturalWidth/3;
      g.drawImage(boards,i*w,0,w,boards.naturalHeight,i*416,600,408,416);
    }
    box(1252,600,794,92,teal); text(1649,644,738,55,'いらっしゃいませ',cream);
    box(1252,704,794,108,cream);text(1649,758,720,67,'営業時間　10時 ～ 22時',ink);
    box(1252,824,794,188,red);text(1649,914,687,113,'←　自 動　→',cream);
    // Speckle only the enamel and hand-painted prints.
    let seed=8610;
    const next=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    for(let i=0;i<34500;i++) box(next()*2048,next()*1024,1.6,2.5*next(),i%3?'#43221728':'#fffac428');
    g.drawImage(await image(backdrop),0,1024,2048,1024);
    return c.toDataURL('image/png').split(',')[1];
  }, [await bitmap('interior.png'), await bitmap('../../public/assets/branding/sora-emblem-source.png'), await bitmap('pinboards.png')]);
  const webp=execFileSync('cwebp',['-quiet','-q','91','-sharp_yuv','-o','-','--','-'],{
    input:Buffer.from(data,'base64'),maxBuffer:32<<20 });
  await writeFile(new URL('../../public/assets/models/kogarashi/glass.webp',import.meta.url),webp);
  console.log('Kogarashi print',webp.length,'bytes');
} finally { await browser.close(); }
