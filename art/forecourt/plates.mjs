/** Camera-ready copy for the fictional Kyokko and SORA service points.
 * Run with node from the checkout. Original master, cropped like sora-emblem.ts. */
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { launchChromium } from '../../scripts/lib/browser-launch.mjs';

const master = await readFile('public/assets/branding/sora-emblem-source.png');
const browser = await launchChromium({ headless: true });
try {
  const png = await (await browser.newPage()).evaluate(async source => {
    const badge = new Image();
    badge.src = source;
    await badge.decode();
    const sheet = document.createElement('canvas');
    sheet.width = 1536; sheet.height = 1024;
    const p = sheet.getContext('2d');
    const navy = '#0e3051', red = '#ce2b1b', cream = '#fff8df', amber = '#ffb11a', black = '#221f1d';
    function box(x,y,w,h,c) { p.fillStyle=c; p.fillRect(x,y,w,h); }
    function disc(x,y,r,c) { p.fillStyle=c; p.beginPath(); p.arc(x,y,r,0,Math.PI*2); p.fill(); }
    function title(x,y,w,size,word,c=navy,font='"Hiragino Kaku Gothic StdN",sans-serif',slant=0) {
      p.save(); p.translate(x,y); p.font='900 '+size+'px '+font;
      p.transform(w/p.measureText(word).width,0,-slant,1,0,0);
      p.textBaseline='middle'; p.fillStyle=c; p.fillText(word,0,1); p.restore();
    }
    function sun(x,y,r) {
      disc(x,y,r,red); p.save(); p.clip();
      for(let i=0;i<3;i++) box(x-r,y+r*i*.32,r*2,.11*r,cream);
      box(x-r,y+r*.11,r*2,.21*r,amber); p.restore();
    }
    function sora(x,y,r) {
      disc(x,y,r*1.09,'white'); disc(x,y,r,'white'); p.save(); p.clip();
      p.drawImage(badge,263,188,1071,1071,x-r,y-r,r*2,r*2); p.restore();
    }
    box(0,0,1536,1024,cream);
    // Illuminated race service panel and Japanese distributor name.
    box(0,0,1536,256,navy); sora(141,128,103);
    title(288,136,545,203,'SORA',cream,'Arial Black,Arial',.13);
    for(let j=0;j<3;j++) box(899+j*15,188-j*24,637,16,[red,amber,cream][j]);
    title(928,93,545,73,'MOTOR CLUB',cream,'Arial',.15);
    sun(128,395,104); title(263,365,537,119,'旭光石油');
    title(275,466,506,55,'KYOKKO OIL',red,'Arial');
    box(843,268,693,255,red); sora(970,396,96);
    title(1101,367,382,122,'SORA','white','Arial Black,Arial',.1);
    title(1096,460,399,48,'指定サービス店',cream);
    // Enamel bay numbers, safety yellow with a header strip.
    for(let i=0;i<4;i++) {
      const x = 214*i;
      box(x,542,200,223,navy); box(x+7,549,186,209,cream);
      title(x+30,643,140,199,String(i+1),navy,'Arial Black,Arial',.07);
      box(x+7,731,186,27,amber); title(x+25,745,149,19,'K Y O K K O',black,'Arial');
    }
    box(863,542,673,223,navy); title(905,660,591,128,'サービスルーム',cream);
    box(0,786,811,238,red); sora(122,905,92);
    title(249,881,507,113,'SORA','white','Arial Black,Arial',.12);
    title(243,978,524,51,'RACING SERVICE',cream,'Arial');
    box(831,788,390,236,cream); box(843,800,366,212,red);
    title(865,908,322,122,'営業中','white');
    // Tyre rack and oil counter.
    box(1240,785,296,239,navy); sora(1388,894,83);
    title(1294,997,187,38,'S O R A',cream,'Arial');
    return sheet.toDataURL().split(',')[1];
  }, 'data:image/png;base64,'+master.toString('base64'));
  const data=execFileSync('cwebp',['-quiet','-q','93','-sharp_yuv','-o','-','--','-'],{
    input:Buffer.from(png,'base64'),maxBuffer:8<<20 });
  await writeFile('public/assets/models/kyuyu/service.webp',data);
  console.log(data.length);
} finally { await browser.close(); }
