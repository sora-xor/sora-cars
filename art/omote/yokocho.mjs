/** Two-colour stencil layouts for the paper lanterns and four window cards.
 * One 512 px cell wraps halfway round the shade, with 16px of edge bleed. */
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchChromium } from '../../scripts/lib/browser-launch.mjs';

const root = new URL('../../', import.meta.url);
const music = JSON.parse(await readFile(new URL('src/game/music-assets.generated.json', root)));
const source = [];
for (const name of ['one-umbrella-two-chairs', 'two-places-set', 'milk-crates-at-midnight', 'emblem']) {
  const file = name === 'emblem' ? { path:'assets/branding/sora-emblem-source.png' } : music[name].cover;
  const data = await readFile(new URL('public/' + file.path, root));
  if (file.sha256 && createHash('sha256').update(data).digest('hex') !== file.sha256) throw Error(name);
  source.push('data:image/png;base64,' + data.toString('base64'));
}
const browser = await launchChromium({headless:true});
try {
  const png = await (await browser.newPage()).evaluate(async src => {
    const imgs = await Promise.all(src.map(async url => {
      const im = new Image();
      im.src = url;
      await im.decode();
      return im;
    }));
    const atlas = document.createElement('canvas'), sheet = document.createElement('canvas');
    atlas.width = atlas.height = 2048;
    const a = atlas.getContext('2d'), p = sheet.getContext('2d');
    function place(i) {
      const x=i%4*512+16, y=Math.floor(i/4)*512+16;
      a.imageSmoothingQuality='high';
      a.drawImage(sheet,x,y,480,480);
      for (const s of [0,1]) a.drawImage(atlas,x+479*s,y,1,480,x+(s?480:-16),y,16,480);
      for (const s of [0,1]) a.drawImage(atlas,x-16,y+479*s,512,1,x-16,y+(s?480:-16),512,16);
    }
    const ink='#281a1b', warm='#ffe5b3', red='#c51e0b', paper='#fff3d1', navy='#142438';
    function rect(c,x,y,w,h) {p.fillStyle=c;p.fillRect(x,y,w,h)}
    function letters(text,c,x,y,size,font='Hiragino Mincho ProN',width=576) {
      p.font='bold '+size+'px "'+font+'",serif';
      p.textAlign='center';p.textBaseline='middle';p.fillStyle=c;
      p.fillText(text,x,y,width);
    }
    function seal(x,y,r,c) {
      p.lineWidth=r*.075;p.strokeStyle=c;p.beginPath();p.arc(x,y,r,0,2*Math.PI);p.stroke();
      for(let k=0;k<5;k++){
        const t=k*2*Math.PI/5-Math.PI/2;
        p.fillStyle=c;p.beginPath();p.arc(x+r*.45*Math.cos(t),y+r*.45*Math.sin(t),r*.258,0,2*Math.PI);p.fill();
      }
      p.beginPath();p.arc(x,y,r*.093,0,2*Math.PI);p.fill();
    }
    sheet.width=768;sheet.height=768;
    const labels=['やきとり','酒','おでん','居酒屋','ラーメン','焼肉','寿司','SORA','そば','茶','ゆ','味処'];
    for (const [i,word] of labels.entries()) {
      const ground=[6,7,8,9,10].includes(i)?paper:i===1?'#af160a':red;
      const dye=[3,4,5,11].includes(i)?paper:[6,7,10].includes(i)?red:i===9?'#144633':ink;
      rect(ground,0,0,768,768);
      for(const y of [57,78,684,703])rect(dye,0,y,768,y===78||y===684?6:12);
      for (const x of [97,671]) seal(x,386,56,dye);
      if (i===7) {
        p.save();p.beginPath();p.arc(384,327,131,0,Math.PI*2);p.clip();
        p.drawImage(imgs[3],263,188,1071,1071,253,196,262,262);p.restore();
        letters('SORA',dye,384,546,94,'Arial');
      } else {
        const step=Math.min(312,530/word.length);
        for (const [j,ch] of [...word].entries()) {
          p.save();p.translate(384,390+(j-(word.length-1)/2)*step);
          if(ch==='ー') p.rotate(Math.PI*.5);
          p.scale(word.length>2?1.19:1,1);
          letters(ch,dye,0,0,step*.95,i===4?'Hiragino Kaku Gothic ProN':'Hiragino Mincho ProN');
          p.restore();
        }
      }
      place(i);
    }
    sheet.width=640;sheet.height=905;
    rect('#f6e7c7',0,0,640,905);
    p.lineWidth=4;p.strokeStyle=navy;p.strokeRect(18,18,604,869);
    rect(navy,26,26,588,168);
    seal(109,109,46,paper);
    letters('手 打 そ ば',paper,374,118,72);
    for(const [j,[label,yen]] of [['もりそば','350'],['ざるそば','400'],['月見そば','450'],['天ぷらそば','650']].entries()){
      const y=283+j*131;
      letters(label,ink,188,y,51,'Hiragino Mincho ProN',294);
      letters(yen+' 円',red,497,y,52);
      rect('#b7a27f',61,y+58,518,2);
    }
    letters('お 品 書 き',navy,319,817,39);
    place(12);
    for (const [i,head,body,c] of [
      [0,'雨 の 夜 に','串焼きと冷たいビール','#87251f'],
      [1,'ふ た り の 食 卓','にぎり二人前　お持ち帰りできます','#1f4247'],
      [2,'高 原 の 牛 乳','よく冷えてます　一本 ８０円','#284c71'],
    ]) {
      rect(paper,0,0,640,905);
      rect(c,11,11,618,883);
      letters(head,paper,320,69,60);
      p.drawImage(imgs[i],27,118,586,586);
      letters(body,warm,320,780,46,'Hiragino Mincho ProN',564);
      letters('昭和六十一年　　夏',paper,320,852,26);
      place(13+i);
    }
    return atlas.toDataURL().split(',')[1];
  },source);
  const out=execFileSync('cwebp',['-quiet','-sharp_yuv','-q','93','-m','5','-o','-','--','-'],
    { input:Buffer.from(png,'base64'),maxBuffer:12<<20 });
  await writeFile(new URL('public/assets/models/omote/yokocho.webp',root),out);
  console.log('12 half wraps, 4 prints, 3 verified covers',out.length,'bytes');
} finally { await browser.close() }
