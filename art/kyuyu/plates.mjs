/** Original signwriting and mechanical counter numerals for the Kyokko pumps. */
import { writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { launchChromium } from '../../scripts/lib/browser-launch.mjs';
const browser = await launchChromium({ headless: true });
try {
  const png = await (await browser.newPage()).evaluate(() => {
    const sheet = document.createElement('canvas');
    sheet.width = sheet.height = 1024;
    const p = sheet.getContext('2d', { willReadFrequently: true });
    const black='#27272a', blue='#0e3051', paper='#fff8df', red='#ce2b1b', amber='#ffb11a';
    function rect(x,y,w,h,c) { p.fillStyle=c; p.fillRect(x,y,w,h); }
    function circle(x,y,r,c) { p.fillStyle=c; p.beginPath(); p.arc(x,y,r,0,Math.PI*2); p.fill(); }
    function word(x,y,w,size,title,c=blue,font='"Hiragino Kaku Gothic StdN",sans-serif') {
      p.save(); p.translate(x,y); p.font='bold '+size+'px '+font;
      p.scale(w/p.measureText(title).width,1); p.textBaseline='middle';p.fillStyle=c;
      p.fillText(title,0,1);p.restore();
    }
    function sun(x,y,r) {
      circle(x,y,r,red); p.save();
      p.beginPath();p.arc(x,y,r,0,Math.PI*2);p.clip();
      for(let i=0;i<3;i++) rect(x-r,y+r*i*.32,r*2,.11*r,paper);
      rect(x-r,y+r*.11,r*2,r*.21,amber); p.restore();
    }
    rect(0,0,1024,1024,'#161617');
    rect(0,0,590,223,paper); sun(118,112,82);
    word(229,89,319,78,'旭光石油'); word(235,161,302,37,'KYOKKO OIL',red,'Arial');
    rect(0,236,590,168,red); word(39,322,511,103,'レギュラー',paper);
    rect(0,418,590,155,paper); rect(21,439,548,111,red); rect(27,445,536,99,paper);
    word(52,496,485,82,'火  気  厳  禁',red);
    rect(0,587,590,296,'#bfbcb0');rect(26,615,538,238,black);
    word(58,658,476,55,'液 体 計 量 機',paper);
    rect(49,694,491,3,paper);
    for(const [i,line] of ['型 式  AS-61     製 造  61 年 3 月','器 番  609774    流 量  40 ℓ/min','旭光機器株式会社   日 光 工 場'].entries())
      word(58,726+46*i,472,32,line,paper);
    rect(611,0,413,639,paper);
    for(const [i,name] of ['金　額','給油量','単　価'].entries()){
      const h=56+i*190;
      word(657,h,142,44,name,black);
      word(882,h,94,29,['YEN','LITRE','YEN / L'][i],red,'Arial');
      rect(656,h+39,324,89,'#373338');rect(658,h+41,320,83,'#0f1014');
      word(936,h+85,33,38,['円','ℓ','円'][i],paper);
      if(i===1) circle(865,h+102,5,paper);
    }
    word(674,599,289,22,'KYOKKO   •   A S  –  6 1',blue,'Arial');
    rect(611,652,413,231,blue); word(655,754,324,93,'無　鉛',paper);
    word(680,828,272,28,'UNLEADED',paper,'Arial');
    for(let i=0;i<10;i++){
      const x=13+i*100; rect(x,895,98,129,black);
      word(x+18,959,63,101,String(i),paper,'Arial');
    }
    // A light tooth in the silkscreen. Keep the outer margin of each plate
    // clear to guard the numerals as they shrink down the mip pyramid.
    const frame=p.getImageData(0,0,1024,1024); let seed=61;
    for(let i=0;i<frame.data.length;i+=4){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const noise=(seed/4294967296-.5)*10;
      for(let j=0;j<3;j++) frame.data[i+j]+=noise;
    }
    p.putImageData(frame,0,0);
    return sheet.toDataURL().split(',')[1];
  });
  const webp=execFileSync('cwebp',['-quiet','-q','84','-sharp_yuv','-o','-','--','-'],{
    input: Buffer.from(png,'base64'),maxBuffer:8<<20 });
  await writeFile(new URL('../../public/assets/models/kyuyu/meter.webp',import.meta.url),webp);
  console.log('Kyokko',webp.length,'bytes');
} finally { await browser.close(); }
