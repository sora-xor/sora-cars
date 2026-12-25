/** Original 1986 double bill and lettering. Top-left rectangles match cinema.py. */
import { writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { launchChromium } from '../../scripts/lib/browser-launch.mjs';

const browser = await launchChromium({ headless: true, channel: 'chrome', args: ['--disable-gpu'] });
try {
  const image = await (await browser.newPage()).evaluate(() => {
    const sheet = document.createElement('canvas');
    sheet.width = 2048;
    sheet.height = 1024;
    const p = sheet.getContext('2d');
    const paper = '#fff1cf', blue = '#11223c', ink = '#291624', red = '#ba1b19', gold = '#ffbd4a';
    const serif = '"Hiragino Mincho ProN",serif', gothic = '"Hiragino Kaku Gothic StdN",sans-serif';
    const box = (x, y, w, h, c) => { p.fillStyle = c; p.fillRect(x,y,w,h); };
    function disc(x,y,r,c) {
      p.fillStyle=c; p.beginPath(); p.arc(x,y,r,0,2*Math.PI); p.fill();
    }
    function type(x,y,width,h,s,c=ink,f=gothic) {
      p.save(); p.translate(x,y); p.font='bold '+h+'px '+f;
      p.scale(width/p.measureText(s).width,1); p.textBaseline='middle'; p.textAlign='center';
      p.fillStyle=c; p.fillText(s,0,0); p.restore();
    }
    let seed=86;
    const rand=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
    box(0,0,2048,1024,'#602128');
    // Marquee. A ruby enamel panel separates the two letter boards.
    box(0,0,1536,128,paper);
    for(let i=0;i<5;i++) box(0,7+29*i,1536,1,'#c9ab87');
    box(516,0,504,128,red);
    for(const x of [528,1008]) for(let y=14;y<128;y+=20) disc(x,y,3,gold);
    type(768,54,408,84,'水 仙 座',paper,serif);
    type(768,111,344,19,'Y O K O H A M A    S U I S E N Z A',gold,'Arial');
    for(const [x,a,b] of [[258,'封 切 り','港の残照'],[1278,'同 時 上 映','夏の信号']]) {
      type(x,21,188,24,a,red);
      type(x,83,405,75,b,blue);
    }
    // Double-faced blade and side returns.
    box(1560,0,270,994,red);
    for(let i=0;i<3;i++){
      type(1699,151+i*257,226,221,'水仙座'[i],'#740d22',serif);
      type(1693,143+i*257,226,221,'水仙座'[i],paper,serif);
    }
    box(1560,797,270,196,paper);
    type(1695,890,224,135,'映画',red);
    box(0,703,830,294,'#a91919');
    type(415,855,750,227,'水仙座',paper,serif);
    box(850,703,651,139,blue);type(1176,774,596,97,'入  場  口',paper);
    box(850,863,651,134,red);type(1176,930,553,94,'本日上映',paper);
    function cover(x) {
      p.save(); p.translate(x,158); p.beginPath(); p.rect(0,0,340,506); p.clip();
    }
    // Two-colour graphic, a freighter passing a harbour at dusk.
    cover(0);
    const sky=p.createLinearGradient(0,0,0,315);
    sky.addColorStop(0,'#711539'); sky.addColorStop(.58,'#fe563c'); sky.addColorStop(1,'#f3a658');
    box(0,0,340,506,sky);
    disc(203,202,102,paper);
    box(0,280,340,226,blue);
    for(let i=0;i<100;i++)box(212+(rand()-.5)*216,281+rand()*76,rand()*25,2,gold);
    for(let i=0;i<18;i++){
      const y=213+rand()*62;
      box(i*19,y,18,283-y,ink);
      for(let j=0;j<3;j++)box(i*19+rand()*12,y+rand()*(277-y),4,3,paper);
    }
    for(let i=0;i<2;i++){
      p.save();p.translate(i*75+28,207-i*21);box(-4,0,8,69,blue);
      p.rotate(-.65);box(-24,0,115,7,blue);p.restore();
    }
    box(0,337,340,169,blue);
    type(167,35,228,15,'あなたを待つ、最後の波止場。',paper);
    type(170,399,309,76,'港の残照',paper,serif);
    type(170,461,246,16,'LAST LIGHT ON THE BAY',gold,'Arial');
    p.restore();
    // Summer rail crossing, stars above the bay and a mountain silhouette.
    cover(370);
    box(0,0,340,506,'#136f90');disc(92,182,68,'#fff38b');
    for(let i=0;i<43;i++)disc(rand()*340,rand()*176,rand()*2,paper);
    for(let j=0;j<3;j++)for(let k=0;k<340;k++){
      const y=207+j*42+28*Math.sin(k*.021+j)+6*Math.cos(k*.052+j)+rand()*5;
      box(k,y,1,367-y,['#488297','#233c6b',blue][j]);
    }
    box(0,349,340,157,paper);
    box(212,124,14,232,ink);
    for(const a of [-.8,.8]){
      p.save();p.translate(219,153);p.rotate(a);
      box(-80,-9,160,18,ink);
      for(let j=-70;j<75;j+=30)box(j,-9,16,18,gold);
      p.restore();
    }
    for(const x of [180,255]) {disc(x,253,38,ink);disc(x,253,24,x<200?'#ff3a22':'#670e23');}
    type(170,48,216,21,'七月、海までの二人。',paper,serif);
    type(170,405,302,69,'夏の信号',red);
    type(170,472,202,18,'SUMMER SIGNAL',ink,'Arial');
    p.restore();
    // Printed schedule beside the ticket window.
    cover(740);
    box(0,0,340,506,paper);box(0,0,340,72,red);
    type(170,38,277,41,'上映時間',paper);
    for(const [i,title] of ['港の残照','夏の信号'].entries()){
      const y=115+i*119;
      type(170,y,223,36,title,blue,serif);
      type(170,y+48,276,22,['10:00   14:00   18:00','12:00   16:00   20:00'][i],ink,'Arial');
      box(20,y+74,300,2,ink);
    }
    type(170,350,263,26,'一般　１３００円');
    type(170,396,264,26,'学生　１０００円');
    type(170,463,229,24,'横浜　水仙座',red);
    p.restore();
    cover(1110);
    box(0,0,340,506,blue);
    for(const i of [0,1,2])disc(170,170,135-i*19,[paper,blue,red][i]);
    for(let i=0;i<5;i++){
      const a=i*Math.PI*.4;
      disc(170+Math.sin(a)*59,170+Math.cos(a)*59,28,paper);
    }
    disc(170,170,13,blue);
    type(170,369,265,49,'前売券',paper);
    type(170,445,278,39,'発売中',gold);
    p.restore();
    return sheet.toDataURL().split(',')[1];
  });
  const webp = execFileSync('cwebp',['-quiet','-q','93','-sharp_yuv','-o','-','--','-'],{
    input: Buffer.from(image,'base64'), maxBuffer: 8<<20 });
  await writeFile(new URL('../../public/assets/models/suisen/bill.webp',import.meta.url),webp);
  console.log('Double bill',webp.length,'bytes');
} finally { await browser.close(); }
