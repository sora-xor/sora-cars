// Original shop copy. The top 6 × 7 signs and lower 8 × 6 stock designs
// each keep 8 pixels of bleed for oblique mip levels.
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../..', import.meta.url));
const browser=await chromium.launch({headless:true,args:['--disable-gpu']});
try {
  const page=await browser.newPage();
  const font=readFileSync(root+'/public/assets/fonts/noto-sans-jp.ttf','base64');
  const data=await page.evaluate(async font=>{
    const face=await new FontFace('Shop','url(data:font/ttf;base64,'+font+')',{weight:'100 900'}).load();
    document.fonts.add(face);
    const c=document.createElement('canvas');
    const ctx=c.getContext('2d');
    c.width=1920;c.height=3680;
    const paper='#faebc6', red='#be3a25', coal='#211e26';
    const series=[
      ['御漬物','自家製','茄子・胡瓜・大根','漬','#364431','#e7b554','一袋  180円'],
      ['御香・線香','香木','白檀　沈香　伽羅','香','#593249','#cc9858','香  立'],
      ['書 道 用 品','毛筆','墨　硯　半紙','筆','#26272c','#b53423','特  製'],
      ['手造りとうふ','豆腐','木綿　絹ごし　油揚','豆','#23445a','#4b9399','一丁  90円'],
      ['畳   表   替','畳店','表替　裏返し　新畳','畳','#354831','#c7a667','い草'],
      ['お 休 み 処','甘味','団子　ぜんざい　お茶','茶','#82362d','#bf9962','一服  150円'],
      ['鮮 魚 ・ 刺 身','大漁','まぐろ　あじ　いか','魚','#144666','#cf4b30','一尾  120円'],
      ['GAME  CENTER','遊技場','ビデオゲーム　営業中','遊','#18234c','#f05541','1 PLAY   50円'],
      ['クリーニング','白物','毛布　和服　学生服','洗','#11596b','#fe794b','当日仕上げ'],
      ['COFFEE  ROOM','珈琲','ブレンド　紅茶　トースト','珈','#43251f','#c78935','一杯  300円'],
      ['中 華 そ ば','拉麺','中華そば　餃子　焼飯','麺','#a3271c','#e8b844','一杯  350円'],
      ['御 饅 頭','蒸し立て','こしあん　つぶあん','菓','#602632','#bd975d','一個  80円'],
    ];
    const rect=(x,y,w,h,ink)=>{ctx.fillStyle=ink;ctx.fillRect(x,y,w,h)};
    const ring=(x,y,r,ink,l)=>{ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.strokeStyle=ink;ctx.lineWidth=l;ctx.stroke()};
    const type=(s,x,y,size,width,ink,weight=800)=>{
      ctx.font=weight+' '+size+'px Shop';ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(s,x,y,width);
    };
    function cell(id,bg,draw){
      const x=id%6*320,y=Math.floor(id/6)*320;
      ctx.save();ctx.translate(x,y);
      rect(0,0,320,320,bg);
      ctx.translate(8,8);ctx.scale(.95,.95);draw();ctx.restore();
    }
    let seed=198601;
    function noise(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
    series.forEach(([head,word,desc,mark,base,accent,tag],i)=>{
      cell(i,base,()=>{
        // The transom strips have a 3.5 : 1 aspect in the shop.
        for(const h of [16,288])rect(5,h,310,7,accent);
        ctx.save();ctx.scale(1,3.1);
        type(head,160,53,i===7||i===9?35:47,287,paper,i%2?650:850);
        ctx.restore();
      });
      cell(12+i,paper,()=>{
        rect(10,10,300,300,base);rect(15,15,290,290,paper);
        rect(22,22,276,140,base);
        for(let k=0;k<5;k++)rect(22,135+k*5,276,2,accent);
        type(word,160,84,74,254,paper);
        type(desc,160,189,22,265,coal,700);
        rect(42,212,236,2,base);
        type(tag,160,256,40,235,red);
        rect(266,260,25,26,red);type(mark,278,272,17,19,paper);
      });
      cell(24+i,base,()=>{
        ring(160,160,138,paper,9);ring(160,160,124,paper,3);
        type(mark,160,154,165,197,paper);
      });
    });
    for(let i=0;i<3;i++)cell(36+i,'#0b1822',()=>{
      for(let k=0;k<74;k++)rect(noise()*318,noise()*303,2,2,'#ace3eb');
      const a=['#ff5533','#22dcce','#eaaa1e'][i],b=['#1cbbe5','#fb506b','#c763db'][i];
      type(['TWIN STAR','CITY RACER','ORBITAL'][i],160,44,38,292,a);
      type('1P   006280      HIGH   084200',160,12,11,280,paper);
      if(i===1){
        for(let k=0;k<55;k++){let x=k*6,h=6+noise()*72;rect(x,165-h,5,h,b)}
        for(let v=0;v<130;v+=4){
          const w=5+v;rect(160-w,166+v,2*w,4,'#323648');rect(157-w,166+v,6,4,a);rect(157+w,166+v,6,4,a);
          if(v%28<12)rect(158,166+v,4,4,paper)
        }
        rect(98,241,68,34,a);rect(108,230,47,18,'#cad4b4');
        for(let x of [104,140])rect(x,252,17,8,'#fe3431');
      }else{
        for(let k=0;k<24;k++){
          const x=36+(k%6)*47,y=100+Math.floor(k/6)*31;
          const ink=k%2?b:a;
          rect(x-13,y,26,10,ink);rect(x-5,y-7,10,23,ink);
          rect(x-20,y-4,6,15,paper);rect(x+14,y-4,6,15,paper);
        }
        for(let k=0;k<9;k++)rect(160-k*2,239+k*3,4*k,3,paper);
        rect(159,219,3,10,a);
      }
      for(let y=0;y<320;y+=4)rect(0,y,320,1,'#0005');
    });
    ['日 替 り 定 食','本 日 の 品','お し な が き'].forEach((heading,i)=>cell(39+i,paper,()=>{
      rect(4,4,312,312,'#cdac74');rect(8,8,304,304,paper);
      type(heading,160,36,29,265,red);
      const lines=[['中華そば','餃子','焼そば','焼飯','ビール'],['絹ごし','木綿','油揚げ','がんも','厚揚げ'],['珈琲','紅茶','ソーダ','パフェ','トースト']][i];
      lines.forEach((s,k)=>{const x=266-k*53;for(let j=0;j<s.length;j++)type(s[j],x,90+32*j,30,38,coal);
        type([['三五〇','二〇〇','四〇〇','四五〇','三〇〇'],['九〇','九〇','三〇','八〇','一二〇'],['三〇〇','三〇〇','三五〇','五〇〇','二五〇']][i][k],x,265,18,46,red,600)});
    }));
    // Smaller cells below the sign sheet. The artwork is projected in
    // local space on the actual fish, tofu, steamed buns and folded paper.
    function item(i,bg,draw){
      const j=i-42;
      ctx.save();
      ctx.translate(240*(j%8),2240+240*Math.floor(j/8));
      rect(0,0,240,240,bg);
      ctx.translate(8,8);ctx.scale(.7,.7);
      ctx.beginPath();ctx.rect(-10,-10,340,340);ctx.clip();draw();ctx.restore();
    }
    function ellipse(x,y,a,b,colour,t=0){
      ctx.beginPath();ctx.ellipse(x,y,a,b,t,0,2*Math.PI);ctx.fillStyle=colour;ctx.fill()
    }
    function line(x,y,u,v,c,width=1){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke()
    }
    function ground(cols,vertical=true){
      const g=ctx.createLinearGradient(0,0,vertical?0:320,vertical?320:0);
      cols.forEach((v,i)=>g.addColorStop(i/(cols.length-1),v));rect(-12,-12,344,344,g)
    }
    // Layer several octaves of dye variation. Work in canvas pixels to
    // preserve the small scale pattern when WebGL generates its mip chain.
    function speckle(n,rx,ry,dark,light){
      for(let i=0;i<n;i++){
        const s=.085+noise()**2;
        ellipse(noise()*340-10,noise()*340-10,rx*s,ry*s,noise()<.55?dark:light,noise()*.32)
      }
    }
    const cards=[
      ['真あじ','一尾','120'],['さば','一尾','280'],['塩ざけ','一切','100'],
      ['いわし','一尾','60'],['真だい','一尾','680'],['まぐろ','一さく','550'],
      ['きゅうり','一本','80'],['梅干し','百グラム','250'],['たくあん','一本','180'],['なす漬','一袋','180'],
      ['酒まんじゅう','一個','80'],['草まんじゅう','一個','80'],['木綿豆腐','一丁','90'],['油揚げ','一枚','30']
    ];
    cards.forEach(([name,unit,price],k)=>item([42,43,44,45,46,47,56,57,58,59,70,71,78,79][k],k%3===1?'#fff6d6':'#fff9eb',()=>{
      const blue=k<6?'#153652':'#442927';
      rect(10,10,300,300,blue);rect(15,16,290,288,paper);
      ctx.save();ctx.translate(159,84);ctx.scale(1,1.6);ctx.rotate((noise()-.5)*.046);
      type(name,0,0,66,260,blue,900);ctx.restore();
      for(let n=0;n<4;n++)line(33,146+noise()*6,291,144+noise()*6,red,1.9);
      ctx.save();ctx.translate(163,221);ctx.scale(1,1.82);ctx.transform(1,0,-.08,1,0,0);
      type(price,-2,0,80,171,red,880);type('円',107,16,33,42,red);ctx.restore();
      [...unit].forEach((t,i)=>type(t,44,191+i*(85/(unit.length-1)),Math.min(34,103/unit.length),39,blue))
    }));
    for(let k=0;k<3;k++)item(48+k,'#cacbc3',()=>{
      ground([
        ['#192834','#234052','#406362','#92a58d','#d4deb4','#b5c4bd','#eeeeea','#e8ded3','#bcafa3'],
        ['#091f2a','#123846','#2a626e','#8daba6','#b6c4c8','#e6e9e8','#cad9df','#ecedeb','#ccd0ce'],
        ['#702b2d','#b74945','#d8685e','#eba283','#f7cead','#ffe1d1','#ffede1','#ebd4c5','#cfad98']][k]);
      speckle(800,5,9,'#20345217','#fff9d819');
      if(k===1)for(let j=0;j<33;j++){
        const x=74+j*7+noise()*3, h=75+noise()*57;
        for(let y=0;y<h;y+=2){
          const u=x+Math.sin(.15*y+j)*2+.041*(y-50);
          ellipse(u,y,1.32+noise(),4,'#0e252bb5');
        }
      }
      for(let j=0;j<42;j++)for(let i=0;i<47;i++){
        const x=64+i*5.5+2.75*(j%2)+noise()*.72, y=j*8.2+noise()*1.6;
        ellipse(x,y,3.35,5,'#18152222');ellipse(x+.45,y-.66,3.18,4.5,
          noise()<.13?'#fffdf156':k===2&&noise()<.045?'#82d1d8ab':'#ffffea28');
      }
      for(let i=0;i<3;i++){
        ctx.beginPath();ctx.moveTo(61,136+i*4);ctx.bezierCurveTo(111,91+i*5,172,178+i*3,320,157+i*3);
        ctx.lineWidth=1.6;ctx.strokeStyle=i?'#eee5bd8d':'#323531a8';ctx.stroke()
      }
      // Operculum, lip and small dark fleck at the gill opening.
      for(let i=0;i<5;i++){
        ctx.beginPath();ctx.moveTo(54+i*1.55,72);
        ctx.bezierCurveTo(86+i,106,79+i,211,50+i,222);
        ctx.lineWidth=2.4;ctx.strokeStyle=i<2?'#332733c7':'#faf1cf8e';ctx.stroke();
      }
      ellipse(70,121,4.3,10,k===2?'#8e322b':'#131f2a',.15);
      line(0,171,29,178,'#381c26db',3);line(2,175,29,182,'#f4d6b0db',2)
    });
    for(let k=0;k<2;k++)item(51+k,'#ba5342',()=>{
      ground(k?['#8c282f','#ca4651','#e5867d','#d05c5d','#962d39']:['#c34228','#ff8e64','#ea5d40','#ff996d','#fdc694'],false);
      for(let i=0;i<11;i++){
        ctx.beginPath();const y=i*38-48;
        ctx.moveTo(-15,y);ctx.bezierCurveTo(62,y-29,137,y+59,223,y+6);ctx.lineTo(336,y-18);
        ctx.strokeStyle=k?'#ffd5c764':'#ffebd0ba';ctx.lineWidth=k?1.7:4+noise()*5;ctx.stroke()
      }
      speckle(5000,1,6,'#91251516','#fffed521');
    });
    item(53,'#9cbcc8',()=>{
      for(let i=0;i<2700;i++){
        const x=noise()*337-9,y=noise()*337-9,s=noise()*12+2;
        ctx.save();ctx.translate(x,y);ctx.rotate(noise()*6);
        rect(-s,-s,1.7*s,1.6*s,noise()<.4?'#dfe9eacc':'#ffffff85');
        rect(-s,-s,1.64*s,2,'#ffffffbd');rect(-s,-s,2,1.55*s,'#638a9855');ctx.restore()
      }
    });
    item(54,'#f9f0d8',()=>{
      ring(160,160,153,coal,3);ring(160,160,131,'#796752',1.5);
      for(let j=0;j<100;j++){
        const a=j*Math.PI/50,dx=Math.sin(a),dy=-Math.cos(a),r=j%10===0?120:j%5===0?129:136;
        line(160+r*dx,160+r*dy,160+145*dx,160+145*dy,j%10?coal:red,j%10?1.4:3.2);
        if(!(j%10))type(j/10,160+105*dx,160+105*dy,24,34,j?coal:red,700);
      }
      type('ひ か り',160,106,16,93,'#18435d');type('10 kg',160,206,18,84,coal,650);
      type('最小目盛 100g',160,225,10,92,coal,500);ring(160,160,14,coal,3)
    });
    item(55,'#304820',()=>{
      ground(['#172f17','#447d39','#a6b855','#436328','#1b4a25']);
      for(let i=0;i<62;i++){
        const x=i*6; line(x,160,x-36,0,'#ffff913b',1.2);line(x,160,x-36,320,'#092e1680',1)
      }
      rect(-1,157,322,5,'#bfd177')
    });
    ['#527238','#ad3e39','#f6bc31','#49344a'].forEach((c,k)=>item(60+k,c,()=>{
      for(let j=0;j<4;j++)speckle(1500,14/(j+1),36/(j+2),'#1e0f1013','#ffe58711');
      speckle(2200,1.6,3.6,'#29100e37','#ffffec42')
    }));
    const sweets=['#f8e8c8','#c2bb73','#c87949'];
    ['福','茶','寿'].forEach((letter,k)=>{
      item(64+k,sweets[k],()=>{
        speckle(1700,5,4,'#8b431118','#fffee029');
        speckle(3000,1,1.4,'#54210d34','#ffffef63');
        ring(160,160,68,'#833419ab',5);type(letter,160,157,86,104,'#843813c9');
        speckle(1300,2,1,'#43170726','#fffbd738')
      });
      const ink=['#8b3546','#374933','#2a3a53'][k];
      item(67+k,ink,()=>{
        for(let j=0;j<9;j++)for(let i=-1;i<10;i++)
          for(let r=5;r<26;r+=5)ring(i*48+(j%2)*24,j*24,r,'#fedf9880',1);
        rect(0,206,322,112,'#f7db9c');rect(0,216,322,4,ink);
        rect(94,0,132,320,paper);rect(101,0,4,320,'#bb9854');rect(215,0,4,320,'#bb9854');
        [...['酒饅頭','草饅頭','黒糖饅頭'][k]].forEach((s,j)=>type(s,160,46+j*62,53,80,ink,650));
        type('御菓子司',160,281,17,80,ink);rect(250,230,44,70,red);type('銘',272,245,22,28,paper);type('菓',272,279,22,28,paper)
      })
    });
    ['白檀','沈香','伽羅'].forEach((s,k)=>item(72+k,['#37554b','#592942','#263b55'][k],()=>{
      for(let j=0;j<60;j++){
        const x=noise()*320,y=noise()*320;
        for(let i=0;i<5;i++){const a=i*1.256;ellipse(x+10*Math.sin(a),y+10*Math.cos(a),5,9,'#eedb9b45',-a)}
      }
      for(const r of [6,11,302,310])rect(r,0,2,320,'#e1bd68');
      rect(0,113,320,98,'#f7e6b9');rect(0,115,320,3,'#906338');rect(0,205,320,3,'#906338');
      type(s,160,160,62,146,coal,550);type('香舗',160,58,32,96,paper,500);
      rect(246,136,40,49,red);type('香',266,160,26,36,paper)
    }));
    item(75,paper,()=>{
      rect(0,0,320,54,'#355866');type('国 産 大 豆',160,28,26,245,paper);
      type('豆',160,138,120,180,'#28414a');type('乳',160,249,119,180,'#28414a');ring(254,222,36,red,3);type('生',254,220,38,49,red)
    });
    for(let i=0;i<2;i++)item(76+i,i?'#d18a38':'#fff8dd',()=>{
      speckle(1400,14,12,i?'#7f380b1b':'#c39d6c13','#ffebbd18');
      speckle(6800,2.8,2.6,i?'#74340748':'#b5986f25','#ffffe745');
      speckle(4300,1,1,i?'#501f1252':'#a17a4926','#fffed45b');
      if(!i) for(let j=0;j<110;j++){rect(j*3,0,1,320,'#a6856224');rect(0,j*3,320,1,'#95684217')}
    });
    ['TWIN STAR','CITY RACER','ORBITAL'].forEach((s,k)=>item(80+k,'#181731',()=>{
      const a=['#6bd8dc','#ff7e46','#d886ec'][k];
      for(let j=-9;j<12;j++)for(let r=0;r<3;r++)line(j*40+9*r,0,j*40-70+9*r,320,a,3)
      rect(-1,58,323,204,'#141632');rect(0,62,320,8,a);rect(0,249,320,9,'#e87335');
      ctx.scale(1,3.8);type(s,164,44,49,290,'#b63331',900);type(s,157,41,49,290,paper,900)
    }));
    item(83,coal,()=>{rect(10,10,300,300,paper);rect(18,18,284,284,coal);type('1 PLAY',160,72,71,273,paper);type('50円',160,207,127,244,'#ffc751')});
    item(84,'#8a4718',()=>{
      for(let i=0;i<65;i++){
        ctx.beginPath();ctx.ellipse(160+noise()*120-60,160+noise()*140-70,noise()*109+32,noise()*53+12,noise()*Math.PI,0,2*Math.PI);
        ctx.strokeStyle=noise()<.45?'#f6cc61bc':'#ffd4946c';ctx.lineWidth=3.7;ctx.stroke()
      }
      for(let i=0;i<41;i++)ring(171+noise()*101,76+noise()*143,noise()*8+3,i%2?'#5b8835':'#acd365',4);
      speckle(900,2,2,'#ac420f91','#fdd86575')
    });
    item(85,'#632e24',()=>{type('珈琲',160,136,114,271,paper,550);type('自 家 焙 煎',160,249,38,268,paper)});
    item(86,paper,()=>{rect(1,1,318,318,coal);rect(8,8,304,304,paper);type('だんご',160,88,81,264,coal);type('一本  80円',160,226,67,264,red)});
    item(87,'#efe2c1',()=>{rect(227,32,63,253,red);type('特',260,97,55,51,paper);type('製',260,227,55,51,paper);type('書道',113,87,76,172,coal);type('半紙',113,217,76,172,coal)});
    item(88,'#233954',()=>{
      for(let j=-1;j<4;j++)for(let i=-1;i<15;i++){
        const x=i*26+j%2*13,y=j*138;
        for(let t=0;t<2;t++)for(let k of [-1,1])line(x+k*11,y+66,x,y+132*t,'#d3ad73',2);
      }
    });
    item(89,'#f6e3b2',()=>{type('引換票',160,47,56,244,'#2f4446');rect(23,87,274,4,coal);type('第 365 号',160,151,57,270,red);type('上　仕　上',160,248,40,270,coal)});
    const image=ctx.getImageData(0,0,c.width,c.height);
    for(let i=0;i<image.data.length;i+=4){const d=noise()*9-5; for(let j=0;j<3;j++)image.data[i+j]+=d}
    ctx.putImageData(image,0,0);
    return c.toDataURL('image/webp',.89).split(',')[1];
  },font);
  mkdirSync(root+'/public/assets/models/shoten',{recursive:true});
  writeFileSync(root+'/public/assets/models/shoten/labels.webp',Buffer.from(data,'base64'));
} finally {await browser.close()}
