// Hinagata • printed matter for six Shōwa 61 storefronts. All titles,
// advertising copy, sales cards and pack designs are fictional.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchChromium } from '../../scripts/lib/browser-launch.mjs';

const base = new URL('../../', import.meta.url);
const music = JSON.parse(await readFile(new URL('src/game/music-assets.generated.json', base)));
const album = ['outrun-the-dawn','blank-side-promise','sakura-express','midnight-transistor',
  'jun-the-first-light','side-b-press-record','harbor-signals','sora-dawn-broadcast','meet-me-at-yasukuni',
  'deer-park-afterglow','evening-over-tsuruga','paper-towers','forty-eight-turns','in-her-own-hand',
  'after-the-last-train','kamogawa-lights','three-weeks-of-paper'];
const jackets = [];
for (const slug of album) {
  const { path, sha256 } = music[slug].cover;
  const bytes = await readFile(new URL('public/' + path, base));
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw Error('Unexpected cover for ' + slug);
  jackets.push('data:image/png;base64,' + bytes.toString('base64'));
}
const font = (await readFile(new URL('public/assets/fonts/noto-sans-jp.ttf',base))).toString('base64');
const browser = await launchChromium({headless:true});
try {
  const encoded = await (await browser.newPage()).evaluate(async ([font,cover]) => {
    document.fonts.add(await new FontFace('Local','url(data:font/ttf;base64,'+font+')',{weight:'100 900'}).load());
    const art = await Promise.all(cover.map(async src=>{
      const image=new Image();
      image.src=src;
      await image.decode();
      return image;
    }));
    const sheet=document.createElement('canvas'), cell=document.createElement('canvas');
    sheet.width=2048; sheet.height=2560;
    const d=sheet.getContext('2d',{alpha:false}), g=cell.getContext('2d',{alpha:false});
    d.imageSmoothingQuality='high';
    const red='#b6261c', ink='#182032', paper='#fbf0d9', yellow='#ffcb3a', jade='#0e5043';
    const colours=[ink,red,jade,'#346784','#8b4541','#213146','#77582f','#902130'];
    const jp='Local', serif='"Hiragino Mincho ProN",Local', script='"Hiragino Maru Gothic ProN",Local';
    function rect(c,x,y,w,h){g.fillStyle=c;g.fillRect(x,y,w,h)}
    function circle(c,x,y,r){g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=c;g.fill()}
    function type(c,t,x,y,h,w,f=jp,b=800){
      g.fillStyle=c;g.font=b+' '+h+'px '+f;g.textAlign='center';g.textBaseline='middle';
      g.fillText(t,x,y,w);
    }
    function down(c,t,x,y,s,font=serif){
      [...t].forEach((k,i)=>type(c,k,x,y+i*s*1.1,s,s,font));
    }
    function card(id,w,h,bg,draw){
      cell.width=w;cell.height=h;rect(bg,0,0,w,h);draw(w,h);
      // Extrude the outside texels into a ten-pixel border including corners.
      const x=id%8*256+10,y=Math.floor(id/8)*256+10;
      d.drawImage(cell,x,y,236,236);
      for (const a of [0,1]) d.drawImage(sheet,x+235*a,y,1,236,x+(a?236:-10),y,10,236);
      for (const a of [0,1]) d.drawImage(sheet,x-10,y+235*a,256,1,x-10,y+(a?236:-10),256,10);
    }
    const titles=['自動車生活','カセット手帖','鉄道の旅','放送技術','音楽教室','音の世界','港町紀行','ラジオ時代','東京散歩','奈良公園','折り紙入門','建築写真','峠と旅','書斎の友','夜行列車','京都の灯'];
    const english=['AUTO LIFE','TAPE GUIDE','RAIL FAN','ON AIR','PIANO LESSON','HI-FI','SEASIDE','RADIO','WALK TOKYO','DEER PARK','ORIGAMI','ARCHITECTURE','DRIVE','LETTER','LAST TRAIN','KYOTO'];
    for(let i=0;i<16;i++){
      const c=colours[i%8], light=i%3!==0, bg=light?paper:c, fg=light?c:paper;
      card(i,440,544,bg,()=>{
        type(fg,titles[i],192,42,65,348,i%2?serif:jp,900);
        rect(light?red:paper,369,0,58,76);
        type(light?paper:red,1+i%10,397,32,47,49);
        type(light?paper:ink,'月号',398,63,13,42);
        type(fg,english[i]+'　　昭和61年　　月刊',184,81,13,350);
        // Whole, unmodified original jacket printed inside the page margins.
        g.drawImage(art[i],13,94,414,414);
        type(fg,'特集　'+titles[i]+'　　保存版　　定価 480円',220,524,18,410);
      });
    }
    const issues=['写真と光','音と波','日本の美','都市計画','現代詩集','山の四季','星の図鑑','暮らし','音楽の友'];
    for(let i=0;i<9;i++){
      const c=['#a3422d','#3c667d','#818140','#792e33','#af6755','#346f5e','#1e2f53','#dca039','#405865'][i];
      card(16+i,440,544,paper,()=>{
        const light=i%3!==1;
        const fg=light?c:paper;
        if(!light) rect(c,0,0,440,544);
        rect(fg,17,14,406,4);
        type(fg,issues[i],220,77,81,402,i%2?serif:jp,900);
        type(fg,'第 '+(i+3)+' 巻　　　昭 和 六 十 年　　　 秋 季 号',220,145,17,389);
        g.save();g.translate(220,323);g.rotate(i*.64);
        if(i%3===0){
          circle(c,0,0,151);
          for(let a=0;a<12;a++){
            g.rotate(Math.PI/6);
            rect(paper,-5,-151,10,70);
            circle(yellow,0,110,15);
          }
          circle(ink,0,0,78);circle(paper,0,0,67);circle(red,0,0,55);
        }else if(i%3===1){
          for(let a=0;a<13;a++){
            g.save();g.rotate(a*.17);rect(a%2?ink:paper,-10,-146,20,292);g.restore();
          }
          circle(yellow,0,0,57);
        }else{
          for(let a=0;a<11;a++){
            g.rotate(.571);g.fillStyle=a%2?c:red;
            g.beginPath();g.ellipse(0,76,18,70,0,0,Math.PI*2);g.fill();
          }
          circle(yellow,0,0,37);circle(c,0,0,31);
        }
        g.restore();
        rect(fg,17,493,406,3);
        type(fg,'季 刊　　S O R A　　文 庫 別 冊',220,517,20,400);
      });
    }
    ['山の手帳','現代詩集','古都の道','風と雲','短篇小説','花だより','東京地図','夏の日記'].forEach((title,i)=>{
      card(25+i,104,500,i%2?colours[i]:paper,()=>{
        const c=i%2?paper:colours[i];
        rect(c,12,11,80,4);rect(c,12,21,80,2);
        down(c,title,52,64,59);
        rect(i%2?red:ink,0,376,104,68);
        type(paper,'文庫',52,409,27,94);
        type(c,10+i,52,469,26,88);
      });
    });
    const ticket=(index,title,price,sub='')=>card(index,540,236,paper,()=>{
      rect(red,6,6,528,224);rect(paper,11,11,518,214);
      type(ink,title,270,48,59,476,serif);
      rect(ink,32,88,476,3);
      type(red,price,sub?322:270,151,109,sub?350:468,script,900);
      if(sub)type(ink,sub,84,157,35,102);
    });
    [12400,18800,24800,23500,35800,29800].forEach((p,i)=>ticket(33+i,['一眼レフ　標準付','中古　美品','ズーム付き','特価品','本体・レンズ','保証付き'][i],'¥'+p.toLocaleString('en-US')));
    [100,200,400,100,400,200].forEach((v,i)=>card(39+i,512,406,['#12845c','#ec5f2a','#fdbe12','#2462ab','#c73728','#073854'][i],()=>{
      const c=i===2?ink:paper;
      type(c,'SORA',137,68,78,224,'Arial',900);
      type(c,'COLOR',387,74,49,207);
      ['#ae2026','#f87116','#ffcf27','#109b77','#1c5394'].forEach((t,j)=>rect(t,0,138+j*10,512,11));
      type(c,'ISO',78,235,39,101);type(c,v,273,262,142,230,'Arial',900);
      rect(paper,410,213,82,81);
      type(ink,i%2?'24':'36',451,255,52,75);
      type(c,'135　　昼光用　　カラーネガフィルム',255,370,26,475);
    }));
    ['豆大福','桜餅','草餅','栗きんとん','おはぎ','柚子餅'].forEach((k,i)=>ticket(45+i,k,[100,120,80,150,120,110][i]+'円','一個'));
    ['中華そば','月見うどん','焼豚麺','きつねうどん','味噌ラーメン','天ぷらそば'].forEach((k,i)=>ticket(51+i,k,[350,360,500,370,420,480][i]+'円'));
    ['りんご','みかん','キャベツ','紅玉','大根','なし','温州みかん'].forEach((k,i)=>ticket(57+i,k,[120,250,180,130,80,150,300][i]+'円',['１個','１袋','１玉','１個','１本','１個','１袋'][i]));
    ['煎茶','玉露','抹茶','番茶'].forEach((k,i)=>card(64+i,204,426,paper,()=>{
      rect(colours[i],7,7,190,412);rect(paper,14,14,176,398);
      type(red,'銘　茶',102,58,36,156,serif);
      down(ink,k,102,158,104);
      rect(red,113,338,49,48);type(paper,'茶',137,362,35,48);
    }));
    ['モカ','キリマンジャロ','ブラジル','ブレンド'].forEach((k,i)=>card(68+i,340,230,paper,()=>{
      rect(ink,6,6,328,218);rect(paper,11,11,318,208);
      type(red,'珈　琲',170,46,41,294,serif);type(ink,k,170,120,58,290);
      type(ink,'自 家 焙 煎',170,189,24,294);
    }));
    card(72,450,450,ink,()=>g.drawImage(art[16],0,0,450,450));
    card(73,336,420,ink,()=>{
      rect(paper,10,10,316,400);rect(ink,15,15,306,390);
      type(yellow,'喫茶',168,69,56,302,serif);
      type(paper,'COFFEE & TEA',168,127,21,295);
      ['珈琲　300円','紅茶　300円','ソーダ　350円','トースト　250円','パフェ　500円'].forEach((t,k)=>type(paper,t,168,190+43*k,29,280));
    });
    ['みかん','青森りんご','大根','梨','玉ねぎ','にんじん'].forEach((k,i)=>card(74+i,448,298,'#c9985f',()=>{
      const c=i%2?red:jade;
      type(c,'産 地 直 送',224,43,34,400);
      rect(c,18,83,412,4);type(c,k,224,147,84,408);
      rect(c,18,212,412,4);type(ink,'優　　青果市場　　10 kg',224,250,33,398);
    }));
    return sheet.toDataURL().split(',')[1];
  },[font,jackets]);
  const bytes=execFileSync('cwebp',['-quiet','-sharp_yuv','-q','92','-m','5','-o','-','--','-'],
    {input:Buffer.from(encoded,'base64'),maxBuffer:32<<20});
  await writeFile(new URL('public/assets/models/mise/hinagata.webp',base),bytes);
  console.log('80 prints,',bytes.length,'bytes');
} finally {await browser.close()}
