/** Original print plates for the neighbourhood sake shop, Shōwa 61.
 * Draw at double size. All designs have 8px of bleed on the final sheet. */
import { writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { launchChromium } from '../../scripts/lib/browser-launch.mjs';

const browser = await launchChromium({ headless: true });
try {
  const png = await (await browser.newPage()).evaluate(() => {
    const board = document.createElement('canvas'), page = document.createElement('canvas');
    board.width = board.height = 1024;
    page.width = page.height = 480;
    const atlas = board.getContext('2d'), p = page.getContext('2d', {willReadFrequently:true});
    const mincho = 'Toppan Bunkyu Midashi Mincho', brush = 'YuKyokasho', block = 'Hiragino Kaku Gothic StdN';
    const cream = '#fbecc8', vermilion = '#b52a15', gold = '#c69a51', ink = '#221916', blue = '#18273d';
    const turn = 2 * Math.PI;
    let seed = 1986;
    function roll() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    function place(id, cloth = false) {
      const field = p.getImageData(0, 0, 480, 480);
      for (let k = 0; k < field.data.length; k += 4) {
        const x = k / 4 % 480, y = Math.floor(k / 1920);
        const weave = cloth ? 13*Math.sin(y*1.73) + 7*Math.sin(x*2.14) : 0;
        const n = weave + (roll() + roll() - 1) * 30 - (roll() > .997 ? 65 : 0);
        for (let j = 0; j < 3; j++) field.data[k + j] += n;
      }
      p.putImageData(field, 0, 0);
      const u = id % 4 * 256 + 8, v = Math.floor(id/4) * 256 + 8;
      atlas.drawImage(page, u,v,240,240);
      for (const end of [0,1]) atlas.drawImage(board,u+end*239,v,1,240,u+(end?240:-8),v,8,240);
      for (const end of [0,1]) atlas.drawImage(board,u-8,v+end*239,256,1,u-8,v+(end?240:-8),256,8);
    }
    function text(str, x, y, px, c, max = 440, font = mincho, weight = 0) {
      p.font = 'bold '+px+'px "'+font+'", serif';
      p.fillStyle = p.strokeStyle = c;
      p.textAlign = 'center';
      p.textBaseline = 'middle';
      if (weight) {
        p.lineWidth = weight;
        p.strokeText(str,x,y,max);
      }
      p.fillText(str,x,y,max);
    }
    function column(str, x, y, step, c, size, font = mincho, weight) {
      Array.from(str).forEach((glyph,j) => text(glyph,x,y+j*step,size,c,430,font,weight));
    }
    function box(c,x=0,y=0,w=480,h=480) {
      p.fillStyle = c;
      p.fillRect(x,y,w,h);
    }
    function rule(c,d=10,w=3) {
      p.strokeStyle = c;
      p.lineWidth = w;
      p.strokeRect(d,d,480-2*d,480-2*d);
    }
    function disk(c,x,y,r,radY=r) {
      p.beginPath();
      p.ellipse(x,y,r,radY,0,0,turn);
      p.fillStyle = c;
      p.fill();
    }
    function blossom(x,y,r,c) {
      for (let j = 0; j < 5; j++) {
        const t = turn*j/5;
        disk(c,x+r*Math.sin(t),y-r*Math.cos(t),r*.69);
      }
      disk(c,x,y,r*.45);
    }
    function hills(c, offset=0) {
      p.save();
      for (let j = 0; j < 3; j++) {
        p.globalAlpha = .12+j*.16;
        p.beginPath();
        p.moveTo(0,480);
        let edge = 0;
        for (let x = 0; x <= 480; x+=3) {
          edge = edge*.86+(roll()-.5)*12;
          p.lineTo(x,offset+278+j*62+edge+32*Math.sin(x*.031+2*j)+44*Math.cos(x*.011-j*.82));
        }
        p.lineTo(480,480);
        p.fillStyle = c;
        p.fill();
      }
      p.restore();
    }
    function waves(c, base) {
      p.save();
      p.beginPath();
      p.rect(0,base,480,480-base);
      p.clip();
      p.lineWidth = 4;
      p.strokeStyle = c;
      for (let y = base+40; y<550; y+=24) {
        for (let x = (y-base)%48; x<540; x+=48) {
          for (let r = 9; r <= 32; r+=7) {
            p.beginPath();
            p.arc(x,y,r,3.56,5.86);
            p.stroke();
          }
        }
      }
      p.restore();
    }
    const stocks = [
      ['松雲',cream,ink,'#556846','本醸造'], ['初帆',blue,'#fff9df',gold,'辛口'],
      ['雪晴','#e5ece2','#2e3e49','#649398','純米'], ['白汐','#842518',cream,'#ba8749','清酒'],
      ['稲穂','#edcd8b','#461c0e','#b9762c','特撰'], ['夕霞','#ede0c8',ink,'#a54f4b','吟醸'],
      ['月舟','#224636','#fff6d3','#a2a464','上撰'], ['朝凪','#fcf4d8','#243754','#556884','生貯蔵酒'],
    ];
    stocks.forEach(([name,bg,fg,motif,kind], id) => {
      box(bg);
      if (id % 2) {
        waves(motif,344);
        disk(id===1 ? '#b54025' : gold,127,136,62);
      } else {
        disk(id===6 ? gold : '#bd492c',335,130,70);
        hills(motif);
      }
      if (id % 3 === 2) {
        for (let j=0; j<18; j++) blossom(18+roll()*141,148+roll()*164,roll()*10+4,bg);
      }
      rule(gold,10,5);
      rule(motif,20,2);
      box(motif,158,18,164,43);
      text('清　酒',240,41,33,bg,152);
      column('蔵元直送',57,135,32,fg,25);
      column(kind,415,121,39,fg,32);
      p.save();
      p.translate(240,226);
      p.rotate((id%3-1)*.048);
      column(name,0,-76,161,gold,170,brush,8);
      column(name,-3,-79,161,fg,170,brush,8);
      p.restore();
      box(vermilion,330,330,68,59);
      text(name[0],364,363,49,cream,53);
      box(bg,63,418,354,37);
      text('醸造元　'+name+'酒造株式会社',240,439,23,fg,335);
      place(id);
    });
    ['春','山','酒'].forEach((glyph,k) => {
      box('#f1dfb5');
      const c = [vermilion,blue,'#58321e'][k];
      waves('#c49156',370);
      hills('#778576',43);
      disk(c,240,222,151,207);
      disk(cream,240,222,144,196);
      disk(c,240,222,137,188);
      disk(cream,240,222,134,184);
      p.save();
      p.translate(240,228);
      p.scale(.72,1);
      if (k===1) {
        disk(vermilion,56,-60,58);
        const ridge = new Path2D('M-176 86 L-31 -84 L12 -92 L178 86 Z');
        p.fillStyle=blue; p.fill(ridge);
        p.fillStyle=cream; p.fill(new Path2D('M-97 -7 L-31 -84 L12 -92 L87 -11 L6 -39 L-17 -20 L-36 -32 Z'));
      } else {
        if(k===2) disk(vermilion,0,0,165);
        text(glyph,0,19,302,k===2?cream:ink,330,brush,13);
      }
      p.restore();
      column('清酒',51,122,59,c,46);
      column('御神酒',427,110,51,c,41);
      box(vermilion,395,273,58,79);
      text('印',424,316,57,cream,49);
      text('松 雲 酒 造',240,441,38,ink,230);
      place(k+8,true);
    });
    box('#872419');
    rule(cream,12,7);
    disk(cream,125,225,81,145);
    disk('#8b2718',125,225,73,130);
    text('酒',125,247,175,cream,117,brush,6);
    text('松雲酒店',316,184,112,cream,240,block);
    text('回収用通箱',316,311,71,cream,213,block);
    place(11);
    for (let i = 0; i < 2; i++) {
      box('#192e48');
      if (i===0) {
        disk('#e2d6b7',240,211,162);
        disk('#1e334f',240,211,150);
        blossom(240,211,76,'#e2d6b7');
        disk(blue,240,211,19);
      } else text('酒',240,246,347,'#e2d6b7',410,brush,11);
      box(cream,15,444,450,3);
      box(cream,15,454,450,2);
      place(12+i,true);
    }
    box('#f6efdc');
    box(vermilion,0,0,480,105);
    text('おすすめの地酒',240,61,89,cream,450,block);
    text('¥1,280',240,262,232,ink,434,'Klee',8);
    box(vermilion,18,369,444,9);
    text('松 雲 酒 店',240,429,65,ink,340);
    place(14);
    box(cream);
    rule(gold,11,7);
    rule(ink,22,2);
    hills('#9a7d42',-49);
    disk(gold,240,137,102);
    disk(cream,240,137,95);
    disk(vermilion,240,137,87);
    text('生',240,155,131,cream,128,brush,5);
    box(blue,0,246,480,113);
    text('朝 凪 麦 酒',240,311,100,cream,414,mincho);
    text('ASANAGI  BEER',240,411,47,ink,370,'Georgia');
    place(15);
    return board.toDataURL().split(',')[1];
  });
  const webp = execFileSync('cwebp', ['-quiet','-m','6','-sharp_yuv','-q','88','-o','-','--','-'],
    { input:Buffer.from(png,'base64'),maxBuffer:8<<20 });
  await writeFile(new URL('../../public/assets/models/mise/sakagura.webp',import.meta.url),webp);
  console.log('Sakagura / 16 plates,',webp.length,'bytes');
} finally { await browser.close(); }
