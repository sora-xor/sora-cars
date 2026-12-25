/** Pack the original 表 jackets for window displays. The last four cells hold
 * a calendar, an apothecary notice and two B-series record promotions. */
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchChromium } from '../../scripts/lib/browser-launch.mjs';

const base = new URL('../../', import.meta.url);
const files = JSON.parse(await readFile(new URL('./sleeves.json', import.meta.url)));
const catalogue = JSON.parse(await readFile(new URL('src/game/music-assets.generated.json', base)));
const jackets = [];
for (const slug of [...files, 'three-weeks-of-paper']) {
  const { path, sha256 } = catalogue[slug].cover;
  const bytes = await readFile(new URL('public/' + path, base));
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw Error('Unexpected art for ' + slug);
  jackets.push('data:image/png;base64,' + bytes.toString('base64'));
}

const browser = await launchChromium({ headless: true });
try {
  const page = await browser.newPage();
  const png = await page.evaluate(async src => {
    const art = await Promise.all(src.map(async url => {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (image.width !== image.height) throw Error('Expected a square front cover');
      return image;
    }));
    const sheet = document.createElement('canvas');
    const step = 448, bleed = 12, side = step - bleed * 2;
    sheet.width = step * 4;
    sheet.height = step * 5;
    const atlas = sheet.getContext('2d', { alpha: false });
    atlas.imageSmoothingQuality = 'high';
    // Duplicate the outer rows and columns so oblique mip samples stay in the jacket.
    function place(i, img) {
      const l = (i%4)*step + bleed, t = Math.floor(i/4)*step + bleed;
      atlas.drawImage(img, l, t, side, side);
      for (const dx of [0, 1]) atlas.drawImage(sheet, l+dx*(side-1), t, 1, side, l+(dx?side:-bleed), t, bleed, side);
      for (const dy of [0, 1]) atlas.drawImage(sheet, l-bleed, t+dy*(side-1), step, 1, l-bleed, t+(dy?side:-bleed), step, bleed);
    }
    for (let i = 0; i < 16; i++) place(i, art[i]);
    const card = document.createElement('canvas');
    card.width = 640; card.height = 905;
    const pen = card.getContext('2d');
    const ivory = '#fff0cd', navy = '#15304a', red = '#c73b20', jade = '#005455';
    function bar(c, x, y, w, h) {
      pen.fillStyle = c;
      pen.fillRect(x, y, w, h);
    }
    function text(c, x, y, size, str, font = '"Hiragino Kaku Gothic ProN", sans-serif') {
      pen.fillStyle = c;
      pen.font = 'bold '+size+'px '+font;
      pen.textAlign = 'center';
      pen.fillText(str, x, y, 620);
    }
    // May 1986. The calendar illustration is the Paper sleeve, in full.
    bar(ivory,0,0,640,905);
    pen.drawImage(art[16],0,0,640,640);
    text(red,76,764,112,'5','Georgia');
    text(navy,76,811,24,'昭和61年');
    text(navy,76,855,20,'M A Y');
    for (let i=0; i<7; i++) text(i?navy:red,178+i*70,685,24,'日月火水木金土'[i]);
    for (let d=1; d<=31; d++) {
      const col = (d+3)%7;
      text(!col || [3,5].includes(d) ? red:navy,178+col*70,726+Math.floor((d+3)/7)*35,29,d,'Arial');
    }
    place(16,card);
    // Hand-set window notice, two colours over cream stock.
    bar(jade,0,0,640,905);
    bar(ivory,14,14,612,877);
    bar(jade,23,23,594,684);
    text(ivory,320,126,78,'生 薬 と 漢 方','"Hiragino Mincho ProN", serif');
    text(ivory,320,182,27,'ひとりひとりに、ていねいに。');
    pen.save();
    pen.translate(320,472);
    for(let i=0;i<8;i++) {
      pen.rotate(Math.PI/4);
      pen.fillStyle = i%2 ? '#abcb89' : '#74aa88';
      pen.fill(new Path2D('M0 -10 Q -137 -114 0 -230 Q 122 -118 0 -10'));
      pen.strokeStyle=jade;pen.lineWidth=4;
      pen.stroke(new Path2D('M0 -5 L0 -208 M0 -116 L-38 -158 M0 -90 L41 -125'));
    }
    for(const [r,c] of [[99,ivory],[86,red]]) {
      pen.fillStyle=c;pen.beginPath();pen.arc(0,0,r,0,Math.PI*2);pen.fill();
    }
    text(ivory,0,41,109,'薬');
    pen.restore();
    text(red,320,801,70,'漢 方 相 談');
    text(jade,320,858,29,'処方せんをお持ちください');
    place(17,card);
    for (const [i,cover,head,title,foot] of [
      [18,0,'S O R A    R E C O R D S','OUTRUN THE DAWN','新 譜 発 売 中　　LP　2,800円'],
      [19,1,'S T E R E O    F A I R','録音の楽しみ。','カセットデッキ　試聴できます'],
    ]) {
      bar(navy,0,0,640,905);
      text(ivory,320,65,33,head,'Arial');
      pen.drawImage(art[cover],22,100,596,596);
      text(ivory,320,788,i===18?51:68,title);
      bar(red,0,818,640,87);
      text(ivory,320,878,38,foot);
      place(i,card);
    }
    return sheet.toDataURL('image/png').split(',')[1];
  }, jackets);
  const webp = execFileSync('cwebp', ['-quiet','-sharp_yuv','-q','91','-m','5','-o','-','--','-'],
    { input:Buffer.from(png, 'base64'), maxBuffer: 16<<20 });
  await writeFile(new URL('public/assets/models/omote/sleeves.webp',base), webp);
  console.log('Packed', jackets.length, 'authenticated front sleeves in', webp.length, 'bytes');
} finally {
  await browser.close();
}
