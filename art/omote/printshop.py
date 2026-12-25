"""Offset posters, notices and record jackets for the storefronts.

Run with Python 3, Pillow and numpy on macOS. Each physically upright sheet
uses the inner 736 pixels of one 768-pixel square, with edge bleed for mipmaps.
The first twelve sheets have B-series proportions, the last four are square.
All of the pictures, lettering layouts and fictional record designs are drawn
here. No artwork or fonts are embedded in the exported file.
"""
from functools import lru_cache
from io import BytesIO
from math import cos, pi, sin, sqrt, tau
from pathlib import Path
from random import Random
import unicodedata

import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUTPUT = Path(__file__).resolve().parents[2] / 'public/assets/models/omote/printshop.webp'
SCALE = 2
WIDTH, HEIGHT = 720, 1016
CELL, BLEED = 768, 16
FACE = CELL - BLEED * 2
FONTS = Path('/System/Library/Fonts')
TYPES = {
    'min': ('ヒラギノ明朝 ProN.ttc', 0),
    'minb': ('ヒラギノ明朝 ProN.ttc', 2),
    'round': ('ヒラギノ丸ゴ ProN W4.ttc', 0),
    'sans': ('Helvetica.ttc', 0),
    'bold': ('Helvetica.ttc', 1),
    'roman': ('Times.ttc', 0),
    'display': ('Supplemental/Bodoni 72.ttc', 2),
    'script': ('Supplemental/SignPainter.ttc', 1),
    'serif': ('Supplemental/Baskerville.ttc', 0),
    'italic': ('Supplemental/Baskerville.ttc', 3),
    'narrow': ('Supplemental/Futura.ttc', 3),
    'heavy': ('Supplemental/Futura.ttc', 4),
    'black': ('HelveticaNeue.ttc', 9),
    'futura': ('Supplemental/Futura.ttc', 2),
    'gill': ('Supplemental/GillSans.ttc', 0),
    **{i: ('ヒラギノ角ゴシック W%d.ttc' % i, 0) for i in (3, 5, 6, 7, 8, 9)}
}
PAPER, IVORY, GOLD, RED = 'fffaf0', 'f6e5be', 'ffcd3c', 'cd3020'
INK, NIGHT, NAVY = '202129', '151732', '153f6b'


@lru_cache(1024)
def rgb(value):
    return tuple(bytes.fromhex(value))


@lru_cache(120)
def font(key, size):
    path, i = TYPES[key]
    return ImageFont.truetype(str(FONTS / unicodedata.normalize('NFD', path)), size, index=i)


def scale(*coords):
    return tuple(round(a * SCALE) for a in coords)


def pairs(points):
    return [scale(*pt) for pt in points]


def bezier(a,b,c,d,n=24):
    return [tuple(p*(1-t)**3 + 3*q*t*(1-t)**2 + 3*r*t*t*(1-t) + s*t**3
                  for p,q,r,s in zip(a,b,c,d)) for t in (i/n for i in range(n+1))]


class Sheet:
    def __init__(self, paper, square=False):
        self.h = WIDTH if square else HEIGHT
        self.paper = Image.new('RGB', scale(WIDTH, self.h), rgb(paper))
        self.pen = ImageDraw.Draw(self.paper)

    def gradient(self, stops, x=0, right=WIDTH):
        start, end = stops[0][0], stops[-1][0]
        w,h = scale(right-x, end-start)
        cols = [rgb(c) for _, c in stops]
        strip = np.stack([np.interp(np.linspace(start, end, h), [y for y,_ in stops], channel)
                          for channel in zip(*cols)], axis=1).astype('uint8')
        self.paper.paste(Image.fromarray(strip[:, None]).resize((w,h)), scale(x,start))

    def box(self, c, x, y, w, h, radius=0, outline=0):
        col = rgb(c)
        f = dict(outline=col,width=round(outline*SCALE)) if outline else dict(fill=col)
        self.pen.rounded_rectangle(scale(x,y,x+w,y+h),round(radius*SCALE),**f)

    def poly(self, c, *points):
        self.pen.polygon(pairs(points),fill=rgb(c))

    def line(self, c, w, *points):
        self.pen.line(pairs(points),rgb(c),width=max(1,round(w*SCALE)),joint='curve')

    def oval(self, c, x, y, r, ry=None, outline=0):
        if ry is None:
            ry = r
        col = rgb(c)
        f = dict(outline=col,width=round(outline*SCALE)) if outline else dict(fill=col)
        self.pen.ellipse(scale(x-r,y-ry,x+r,y+ry),**f)

    def text(self, c, face, x, y, w, h, s, slant=0, track=0):
        # Fit each line within the type area, like a hand cut paste-up.
        f = font(face, max(22,round(h*SCALE)))
        if track:
            pieces = list(s)
            advances = [0]
            for ch in pieces:
                advances.append(advances[-1] + f.getlength(ch) + track*SCALE)
        else:
            pieces, advances = [s], [0]
        bounds = [f.getbbox(ch) for ch in pieces]
        left = min(x0+dx for (x0,_,_,_),dx in zip(bounds,advances))
        right = max(x1+dx for (_,_,x1,_),dx in zip(bounds,advances))
        top, bottom = min(bb[1] for bb in bounds), max(bb[3] for bb in bounds)
        bits = Image.new('L', (int(right-left+2),int(bottom-top+2)), 0)
        pen = ImageDraw.Draw(bits)
        for ch,dx in zip(pieces,advances):
            pen.text((dx-left,-top),ch,fill=255,font=f)
        mask = bits.crop(bits.getbbox()).resize(scale(w,h),Image.Resampling.LANCZOS)
        if slant:
            dx = round(slant*h*SCALE)
            mask = mask.transform((mask.width+dx,mask.height), Image.Transform.AFFINE,
                                  (1,slant,-dx,0,1,0),Image.Resampling.BICUBIC)
        self.paper.paste(rgb(c),scale(x,y),mask)

    def vertical(self,c,face,x,y,w,h,s,spacing=.12):
        size=h/(len(s)*(1+spacing)-spacing)
        for i,ch in enumerate(s):
            if ch=='一':
                self.text(c,face,x,y+i*size*(1+spacing)+.41*size,w,.15*size,ch)
            else:
                self.text(c,face,x,y+i*size*(1+spacing),w,size,ch)


def stereo():
    p=Sheet('11396e')
    p.gradient([(0,'101842'),(240,'023477'),(762,'00a1bd'),(904,'0553a1')])
    for j,col in enumerate(('f69228','fc5428','eeede3')):
        p.poly(col,(138+j*114,0),(183+j*114,0),(-80+j*57,225),(-100+j*57,225))
    p.text(PAPER,7,430,30,258,21,'ステレオラジオカセット')
    p.text(GOLD,'black',122,89,448,185,'BEAT',slant=.22)
    p.text(PAPER,'black',490,288,182,99,'77',slant=.22)
    p.text(PAPER,8,32,302,385,52,'どこでも、いい音。',slant=.15)
    p.text(PAPER,5,39,379,303,15,'新型重低音スピーカー搭載　出力１０Ｗ')
    # Foreshortened satin metal housing, raised handle and a bank of keys.
    p.line('d9e3e8',6,(288,473),(443,371))
    p.line('a9b1bb',4,(381,412),(443,371))
    p.line(INK,7,(440,373),(453,365))
    p.box('101424',165,411,395,137,10,31)
    p.line('93afc1',3,(168,477),(168,417),(174,413),(551,413))
    p.line('495061',5,(224,439),(532,439),(532,470))
    p.oval('065883',357,767,338,31)
    p.poly('768497',(42,495),(667,495),(690,469),(74,469))
    p.poly('273548',(667,495),(690,469),(690,727),(667,760))
    for i in range(6):
        p.box(RED if i==2 else INK,280+i*29,458,24,17,2)
        p.box('8396a5',280+i*29,458,24,4)
    p.gradient([(494,'c3d4d9'),(516,'8997a3'),(683,'364856'),(755,'a7b1b9')],40,667)
    p.box('233040',44,500,618,250,6,4)
    p.box('212f3f',51,510,601,232,4)
    p.box('0c1729',63,519,581,34)
    for i in range(116):
        p.line('b8e7ed' if i<90 else 'e78321',1.2,(89+i*4.66,527),(89+i*4.66,535+(i%5==0)*8))
    p.box('fb5c30',232,521,4,30)
    p.text('bacbd9','bold',65,524,18,6,'FM')
    p.text('bacbd9','bold',65,541,18,6,'AM')
    p.text('f67124','bold',590,526,46,15,'STEREO')
    for x in (158,546):
        for radius,col in [(89,'8a9ba6'),(86,'090e17'),(80,'394453'),(68,'141727'),
                           (65,'555961'),(48,'323a40'),(32,'171c23'),(24,'767a7e'),(20,'333a40')]:
            p.oval(col,x,647,radius)
        for j in range(-20,21):
            span=sqrt(80**2-(3.85*j)**2)
            p.line('0c1521',1.6,(x-span,647+j*3.85),(x+span,647+j*3.85))
            p.line('0c1521',1.1,(x+3.85*j,647-span),(x+3.85*j,647+span))
        p.oval('10161b',x,647,73,outline=2)
    p.box('99a5a9',257,563,187,167,3)
    p.gradient([(569,'0c101b'),(602,'434a5a'),(630,'10172b'),(725,'10121d')],262,440)
    p.text(PAPER,'bold',298,577,104,10,'AUTO REVERSE')
    p.box('090e15',280,597,141,78,3)
    p.box('e0ddd3',286,603,128,54,2)
    p.box('384f74',287,609,126,22)
    p.box('14283a',314,632,72,19,8)
    for x in (306,395):
        p.oval('101821',x,641,13)
        p.oval('f7dfb9',x,641,7,outline=3)
    for j in range(8):
        p.box('fd5435' if j>4 else '48d7b6',283+j*18,687,15,5)
    p.text('d2ecff','bold',312,705,79,10,'SR-77')
    p.text(GOLD,'black',54,805,219,42,'STEREO',.14)
    p.text(PAPER,'bold',299,819,84,23,'SR-77')
    p.text(PAPER,6,411,794,114,17,'標準価格')
    p.text(PAPER,'black',413,818,240,42,'¥39,800')
    p.box(IVORY,0,884,720,132)
    for j,t in enumerate(('高感度ＦＭ・ＡＭチューナー内蔵　　オートリバース機構採用',
                          '電源は乾電池・家庭用コンセント兼用　　マイク端子付き',
                          'お求めはお近くの電器店で。カタログを差し上げます。')):
        p.text(NAVY,6,31,907+26*j,349,14,t)
    p.text('bc2523',9,440,912,242,53,'東雲電気')
    return p


def palm(p, x, y, size, sway, c, seed):
    rng=Random(seed)
    trunk=bezier((x,y),(x+sway*.7,y-size*.1),(x+sway,y-size*.6),(x+sway,y-size))
    for i,(a,b) in enumerate(zip(trunk,trunk[1:])):
        p.line(c,size*(.048-i*.0008),a,b)
    top=trunk[-1]
    for j in range(14):
        t=(j//2)*.299-.86
        sign=(-1,1)[j%2]
        span=size*rng.uniform(.26,.46)
        vx=sign*cos(t)*span
        center=(top[0]+vx*.45,top[1]+sin(t)*span*.52)
        end=(top[0]+vx,top[1]+sin(t)*span+.34*span)
        branch=bezier(top,center,(top[0]+vx*.91,end[1]-.34*span),end,27)
        p.line(c,size*.006,*branch)
        for i,((a,b),(d,e)) in enumerate(zip(branch[3:],branch[4:])):
            lt=span*rng.uniform(.10,.17)*(26-i)/21
            for side in (-1,1):
                pt=(a+sign*lt*(.29+side*.3), b+lt*(1+side*.19))
                p.poly(c,(a,b),(d,e),pt)


def summer():
    p=Sheet('076ab3')
    p.gradient([(0,'064682'),(281,'328dbf'),(413,'fecdc1'),(563,'fd7c61'),(580,'ec8366')])
    rng=Random(127)
    for j in range(38):
        x,y=rng.randrange(-32,725),rng.randint(252,508)
        p.oval('fcd4cb' if y>388 else 'f1c8ce',x,y,rng.randint(24,107),rng.uniform(.5,1.8))
    p.oval('fff5bd',456,526,81)
    p.poly('b4798d',(0,480),(160,491),(235,540),(349,559),(370,584),(0,577))
    p.poly('825f82',(720,504),(545,562),(521,577),(720,577))
    p.gradient([(571,'7e6899'),(686,'3673a1'),(787,'123972')])
    for j in range(377):
        x,y=rng.randrange(-16,730),rng.randrange(573,789)
        lit=abs(x-456)<rng.uniform(28,103) and y<744
        p.box(rng.choice(('fbc28f','fff3b4','f58c63')) if lit else rng.choice(('cc8e98','80beda','225a8d')),
              x,y,rng.uniform(2,36),rng.uniform(.5,2.7))
    # Marina, sailboat and a little headland of white apartments.
    for i in range(17):
        x=rng.uniform(29,279)
        y=548+(x-116)*.14
        p.box('574677',x,y-8,rng.uniform(9,30),24)
        p.box('f0c8bd',x,y-8,14,23)
    p.poly(IVORY,(351,575),(351,633),(324,626))
    p.poly(PAPER,(355,570),(357,631),(371,630))
    p.line(NIGHT,1.3,(353,562),(353,647))
    p.poly(NIGHT,(317,634),(377,638),(373,644),(328,643))
    p.poly('193661',(0,720),(720,674),(720,794),(0,812))
    for x in range(7,736,69):
        p.box('25274a',x,678-x*.066,8,54)
    p.line(NIGHT,8,(0,686),(720,638))
    p.line('e49994',2,(0,680),(720,632))
    palm(p,572,727,378,49,'26305a',11)
    palm(p,90,754,426,70,NIGHT,7)
    palm(p,17,732,285,-13,NIGHT,9)
    p.text(PAPER,'script',58,70,617,132,'Seaside Express')
    p.text(IVORY,'sans',222,216,280,16,'H A R U K A    A O N O')
    p.text(PAPER,7,48,29,221,22,'青野 遥　ニューアルバム')
    p.text(IVORY,'bold',601,29,87,15,'STEREO')
    p.gradient([(741,'1b2852'),(826,'181739'),(1016,'101734')])
    p.text(PAPER,'minb',43,773,630,74,'九月の海岸線')
    p.text('fa978a','black',43,884,312,67,'9.21 ON SALE')
    p.text(PAPER,6,381,888,288,23,'ＬＰ盤　 定価２,８００円')
    p.text(PAPER,5,381,928,284,15,'全１０曲　カラー歌詞カード付　ＨＳ−１０３６')
    p.line(IVORY,1,(40,972),(676,972))
    p.text('65b1d1',5,43,983,338,13,'初回プレス限定  特製ポスターをプレゼント')
    p.text(PAPER,7,533,981,144,17,'海星レコード')
    return p


def barber():
    p=Sheet('f7ecdb')
    jade='06787b'
    rose='d13c31'
    p.box(jade,35,36,650,850)
    for i,c in enumerate((PAPER,rose,IVORY,NAVY)):
        p.poly(c,(35,493+77*i),(35,532+77*i),(685,240+77*i),(685,201+77*i))
    # Profile with a high pompadour. A second ink picks out the comb lines.
    p.oval('f0d5ad',335,463,188)
    p.poly('f0d5ad',(189,445),(493,293),(566,369),(549,414),(555,471),
           (564,496),(546,521),(571,556),(538,577),(548,596),(531,609),
           (539,617),(532,634),(519,637),(527,668),(502,682),(453,677),
           (436,717),(445,783),(308,777),(245,726),(268,595),(212,551))
    p.poly(NIGHT,*bezier((258,656),(226,558),(112,570),(113,400)),
           *bezier((113,400),(104,283),(175,257),(214,249)),
           *bezier((214,249),(199,210),(327,239),(402,199)),
           *bezier((402,199),(649,109),(646,349),(538,394)),
           *bezier((538,394),(537,335),(427,380),(406,412)),
           (376,477),(363,482),(352,437),(316,419),(279,458),(301,535),
           (339,548),(305,591))
    p.poly(NIGHT,(493,443),(544,467),(541,480),(502,467),(480,470))
    p.poly(NIGHT,(516,493),(545,491),(533,499),(529,509),(516,502))
    p.poly(NIGHT,(517,568),(529,572),(540,567),(536,577),(524,577))
    p.line(NIGHT,4,(508,604),(522,609),(537,608))
    p.poly('c25745',(449,653),(501,682),(453,677),(436,717),(383,636))
    p.line(rose,6,*bezier((298,486),(312,420),(346,461),(351,508)))
    p.line(rose,4,(309,491),(322,468),(334,482),(329,506),(315,508))
    for i in range(14):
        p.line('47687a',2+i*.07,*bezier((119+i*6,404+i*10),(175+i*8,240+i*15),
               (412,298+i*4),(450-i*3,220+i*12)))
    for i in range(10):
        p.line('45657a',3,*bezier((430+i*7,202),(533+i*6,174),(605-i,258+i*4),(567-i*7,341+i*2)))
    p.poly(NIGHT,(35,883),(35,842),(242,698),(437,792),(531,882))
    p.poly(PAPER,(228,705),(266,662),(433,741),(480,810),(504,883),(464,883))
    p.poly(NIGHT,(436,737),(464,728),(482,761),(462,789))
    p.poly(rose,(35,883),(35,754),(567,791),(685,735),(685,886))
    p.text(PAPER,'futura',65,69,570,67,"AUTUMN  '86")
    p.text(PAPER,6,60,157,221,19,'男のヘアカタログ')
    p.text(PAPER,8,68,804,562,54,'サイドが、決め手。')
    p.text(NIGHT,'heavy',37,910,284,65,'NEW CUT')
    p.text(NIGHT,7,363,920,319,24,'秋のヘアスタイル相談会')
    p.text(NIGHT,5,365,956,312,17,'髪のお手入れはお近くの理容店へ')
    return p


def maple(p,x,y,size,angle,col):
    pts=[]
    for k in range(7):
        a=angle+(k-3)*.68
        for off,r in ((-.34,.25),(-.18,.54),(0,1),(.18,.54)):
            radius=r*size*(1-.057*abs(k-3)**2)
            pts.append((x+sin(a+off)*radius,y-cos(a+off)*radius))
    p.line(col,size*.05,(x,y),(x-.48*size*sin(angle),y+.48*size*cos(angle)))
    p.poly(col,*pts)


def autumn():
    p=Sheet('dad3be')
    rng=Random(706)
    p.gradient([(0,'456476'),(240,'95afaf'),(557,'f5dda4')])
    p.oval('fff2ca',245,311,99)
    # Across the ravine, successive ridges dissolve into evening haze.
    for j,c in enumerate(('839999','4d7982','346672','28505b','254046')):
        points=[(-6,1025)]
        for x in range(-6,739,5):
            height=374+j*68+62*sin(x*.008+j*3.7)+18*cos(x*.023-j)+rng.uniform(-9,7)
            points.append((x,height))
        p.poly(c,*points,(738,1025))
    def tree(x,y,w,h,c):
        p.line(c,3,(x,y),(x,y-h))
        for i in range(7):
            u=(i+1)/7
            p.poly(c,(x,y-h+(u-.36)*h),(x-w*.55*u,y-h+h*u),(x+w*.55*u,y-h+u*h))
    for _ in range(64):
        x=rng.uniform(-30,750)
        tree(x,742-abs(x-368)*.322,rng.uniform(25,64),rng.uniform(72,168),'17363b')
    ochre=('9f2e1c','ba3723','d37822','e1a826','cf4e1c','832c24')
    for _ in range(280):
        x=rng.uniform(-30,760)
        y=rng.uniform(655,742)-abs(x-436)*.237
        p.oval(rng.choice(ochre),x,y,rng.uniform(14,33))
    p.box('142e33',0,747,720,214)
    # Red mountain railway, with enamel trim and warm carriage windows.
    for x in (-251,161,573):
        p.box('18272c',x+31,586,101,25)
        p.box('153b47',x,607,406,141,11)
        p.box('ba3b24',x,613,388,114,7)
        p.box('d8c592',x,624,388,69)
        p.box(IVORY,x,707,388,5)
        p.box('ece1c0',x,595,384,16,7)
        for j in range(8):
            bx=x+11+j*46
            p.box('1f3a46',bx,634,37,47,3)
            p.box('dca766',bx+3,638,31,28)
            p.box('4f5a54',bx+3,649,31,3)
            p.line('304652',1.6,(bx+18,638),(bx+18,669))
            if rng.random()<.74:
                p.oval('273337',bx+16,661,5,7)
                p.oval('273337',bx+16,672,11,9)
        for wheel in (51,90,286,325):
            p.oval(INK,x+wheel,734,12)
    p.line('1e3036',3,(274,597),(328,574),(278,553),(242,553))
    p.line('1e3036',2,(224,593),(293,574),(251,553))
    p.box('d2b486',0,746,720,5)
    p.line('2d424b',2,(0,563),(720,537))
    p.line('1a3134',6,(151,746),(151,487))
    p.line('1a3134',3,(151,501),(202,536),(206,556))
    p.line('1a3134',4,(127,531),(233,536))
    p.box('8c3c29',0,766,720,12)
    for i in range(15):
        p.line('c45333',6,(i*56,774),((i+1)*56,858))
        p.line('b2492c',6,(i*56,858),((i+1)*56,774))
    for j in range(430):
        x=rng.uniform(-20,745)
        y=rng.uniform(818,1024)-abs(x-369)*.284
        p.oval(rng.choice(ochre),x,y,rng.uniform(9,32),rng.uniform(8,20))
    p.poly('202d31',(0,40),(134,61),(394,14),(237,64),(125,86),(0,110))
    p.line('202d31',8,(124,74),(165,122),(272,178))
    p.line('202d31',6,(37,90),(42,191),(98,239))
    for i in range(89):
        x=rng.uniform(-45,417)
        y=rng.uniform(-58,160)-x*.291
        maple(p,x,y,rng.uniform(25,61),rng.uniform(-3,3),rng.choice(ochre))
    for x,y,size,angle in ((93,215,62,2.1),(182,168,39,2.4),(269,174,48,1.7),(127,310,26,2.7)):
        maple(p,x,y,size,angle,RED)
    p.vertical('193f41','minb',551,52,110,476,'錦秋の箱根')
    p.vertical(PAPER,'minb',547,50,110,476,'錦秋の箱根')
    p.vertical(PAPER,'min',481,61,30,260,'登山電車の旅')
    p.box('b7281f',470,338,49,53,3)
    p.vertical(PAPER,'minb',483,343,22,44,'秋旅')
    p.box('efe5c9',0,911,720,105)
    p.text('1f4453','minb',32,939,376,55,'紅葉を訪ねて')
    p.text('b6271f',8,464,932,217,29,'日帰り・一泊')
    p.text(INK,5,460,976,223,18,'ご予約は旅行案内所まで')
    return p


def hours():
    blue='11497d'
    p=Sheet('f5efdb')
    p.box(blue,17,18,686,980,5,7)
    p.box(blue,18,18,683,225,4)
    for i in range(4):
        p.box('cfe0dd',50+i*11,76,5,101)
    p.text(PAPER,7,119,82,535,89,'営業時間')
    p.text(blue,5,217,281,286,47,'平　日・土曜日')
    for j,(k,n) in enumerate((('午前','10'),('午後','７'))):
        y=365+156*j
        p.text(blue,8,93,y+36,141,69,k)
        p.text(RED,'bold' if not j else 8,274,y,178,134,n)
        p.text(blue,8,486,y+12,133,122,'時')
    p.box(blue,39,708,643,5)
    p.box(RED,69,755,182,79,7)
    p.text(PAPER,7,89,772,140,42,'定休日')
    p.text(blue,7,293,766,346,57,'毎週水曜日')
    p.box(blue,39,880,643,4)
    p.text(INK,'minb',62,918,599,34,'毎度お引き立てありがとうございます')
    return p


def inn():
    p=Sheet('f4e7c9')
    brown='4c312b'
    p.box(brown,29,25,662,967,0,4)
    p.box(brown,43,40,634,938,0,1.5)
    for x in (124,596):
        p.oval(brown,x,131,45,outline=5)
        for k in range(6):
            a=k*pi/3
            p.oval(brown,x+21*cos(a),131+21*sin(a),9)
    p.text(brown,'minb',197,87,326,85,'御宿泊')
    p.box(brown,46,219,629,4)
    p.box(brown,46,229,629,2)
    # Read down each column, from the rightmost to the leftmost.
    p.vertical(brown,'minb',559,265,68,486,'御料金の御案内')
    p.box(brown,521,254,2,554)
    for i,(label,price) in enumerate((('一泊二食付','八千五百円'),('一泊朝食付','六千五百円'),('御素泊り','五千円'))):
        x=406-148*i
        p.vertical(brown,'min',x,270,46,243,label)
        p.vertical(brown,'minb',x,561,40,len(price)*46,price)
    p.box(brown,45,825,630,3)
    p.text(brown,'min',79,855,420,28,'お一人様あたりの料金です')
    p.text(brown,'min',78,910,415,30,'お部屋は帳場までお尋ね下さい')
    p.box(RED,545,850,98,97,4,5)
    for j,part in enumerate(('旅館','組合')):
        p.text(RED,'minb',556,860+39*j,76,35,part)
    return p


def bowls():
    c='18386d'
    p=Sheet('fff1d2')
    p.box(c,0,0,720,44)
    p.text(PAPER,6,67,9,587,23,'産地直送　　　暮らしの器　　　特別ご奉仕')
    p.text(RED,9,39,84,643,161,'陶器まつり')
    p.text(c,'minb',44,274,632,41,'湯呑から大皿まで大放出')
    # Concentric brush rings and a fan of indigo decoration across the charger.
    x,y=301,572
    for r,m in ((221,c),(216,PAPER),(209,c),(204,PAPER),(185,c),(179,PAPER),
                              (121,c),(117,PAPER),(110,c),(106,PAPER),(93,c),(88,PAPER)):
        p.oval(m,x,y,r)
    for j in range(24):
        t=j*tau/24
        p.poly(c,*[(x+cos(t+a)*r,y+sin(t+a)*r) for a,r in
                   ((-.087,162),(0,130),(.087,162),(0,177))])
    for j in range(7):
        t=j*tau/7
        p.oval(c,x+53*cos(t),y+53*sin(t),18)
    p.oval(c,x,y,18)
    for a,b,wide,hue in ((541,566,87,RED),(497,594,85,RED),(205,703,161,c),(466,722,153,c)):
        r=wide*.43
        p.box(hue,a-r,b+r*1.73,r*2,32,radius=5)
        p.box(PAPER,a-r+5,b+r*1.8,r*2-10,20)
        p.poly(hue,(a-wide,b),(a+wide,b),(a+wide*.85,b+r*1.25),(a+r,b+r*2),
               (a-r,b+r*2),(a-wide*.85,b+r*1.25))
        for i in range(6):
            p.oval(PAPER,a+(i-2.5)*wide*.26,b+r*1.16,r*.18)
        p.oval(hue,a,b,wide,r*.91)
        p.oval(PAPER,a,b,wide-6,r*.83)
        p.oval(hue,a,b+8,wide-16,r*.59,3)
    p.oval(RED,559,440,101)
    p.text(PAPER,8,493,392,127,39,'全　品')
    p.text(PAPER,8,483,448,149,52,'三割引')
    p.box(c,0,904,720,112)
    p.text(PAPER,7,61,934,596,54,'掘り出し物市 開催中')
    return p


def flower(p, x, y, r, c, paper):
    for j in range(16):
        a=j*tau/16
        def pt(u,v):
            return (x+r*(u*cos(a)-v*sin(a)),y+r*(u*sin(a)+v*cos(a)))
        p.poly(c,pt(.04,0),*bezier(pt(.14,0),pt(1.24,-.45),pt(1.24,.45),pt(.14,0)))
        p.line(paper,1.25,pt(.12,0),pt(.71,0))
    p.oval(paper,x,y,r*.17)
    p.oval(c,x,y,r*.124)


def silk():
    p=Sheet('f6e9cf')
    wine='812e36'
    p.gradient([(0,'6b1831'),(510,'c65445'),(912,'d19a53')],0,317)
    for i in range(-1,18):
        for j in range(11):
            x,y=j*34+(i%2)*17,i*54
            p.line('e0b677',1,(x-17,y),(x,y-54),(x+17,y))
            p.line('e0b677',1,(x-17,y),(x-17,y-35),(x,y-54))
    p.box('f6e9cf',317,0,403,1016)
    p.box('b67e3d',308,0,8,1016)
    for x,y,r,c in ((110,306,151,IVORY),(281,483,107,'dba752'),(35,605,89,IVORY),
                    (251,777,158,wine),(218,91,72,'dfb371')):
        flower(p,x,y,r,c,'aa4041')
    p.vertical(wine,'minb',510,53,121,644,'秋の装い展')
    p.vertical(INK,'min',403,62,55,524,'きものと帯の会')
    p.box(RED,414,632,38,79,3,3)
    p.vertical(RED,'minb',419,638,28,65,'呉服')
    p.box(wine,0,916,326,100)
    p.box(wine,315,748,405,268)
    p.box(wine,0,837,324,82)
    p.text(PAPER,'minb',351,789,323,45,'京友禅と西陣織')
    p.text(IVORY,'min',56,890,609,42,'お仕立ても承ります')
    p.text(PAPER,5,58,959,604,22,'お気軽にお立ち寄りくださいませ')
    return p


def open_sign():
    p=Sheet('e8dcb3')
    green='0c554b'
    p.box(green,17,18,686,980,23)
    p.box(IVORY,36,37,648,942,10,3)
    for i in range(3):
        p.box(IVORY,97+13*i,105,5,802)
        p.box(IVORY,590+13*i,105,5,802)
    p.vertical('093431',9,229,94,270,863,'営業中')
    p.vertical(PAPER,9,221,84,270,863,'営業中')
    return p


def slide():
    p=Sheet('f4eed6')
    p.box(RED,30,32,659,952,8,14)
    p.text(RED,9,93,114,526,249,'引戸')
    p.poly(RED,(82,524),(408,524),(408,411),(644,588),(408,762),(408,650),(82,650))
    p.text(INK,6,87,814,544,65,'右にお引き下さい')
    return p


def fire_notice():
    p=Sheet('e9dcc1')
    p.box('b22819',16,15,688,986,0,5)
    p.text(INK,7,81,54,556,47,'秋の全国火災予防運動')
    p.text('b22819',9,52,140,617,161,'火の用心')
    p.box('1d3651',44,333,633,475)
    p.oval('773725',345,580,209)
    p.oval('c43223',345,580,199)
    p.poly('fb7520',*bezier((348,358),(422,532),(644,578),(383,753)),
           *bezier((383,753),(227,774),(152,612),(269,514)),(259,631),
           *bezier((259,631),(308,527),(414,534),(348,358)))
    p.poly('ffcf57',*bezier((358,442),(390,552),(531,590),(383,745)),
           *bezier((383,745),(278,774),(218,674),(348,570)),(339,652),
           *bezier((339,652),(409,557),(412,557),(358,442)))
    for x in (61,365,531):
        p.line(IVORY,6,(x,747),(x+64,695),(x+128,747))
        for dx in (16,112):
            p.line(IVORY,6,(x+dx,735),(x+dx,803))
    p.line(PAPER,5,(176,795),(186,691),(246,691),(255,798))
    # White fireman's watchtower and a tiled roofline.
    p.poly(PAPER,(157,671),(216,634),(275,671))
    p.box(PAPER,172,672,88,10)
    p.line(PAPER,5,(182,654),(182,687),(248,687),(248,654))
    p.line(PAPER,6,(216,634),(216,587))
    p.box(PAPER,187,689,60,14)
    p.text(INK,7,56,830,610,59,'お出かけ前に火の始末')
    p.text('b22819',6,122,925,476,42,'町内会　・　消防団')
    return p


def tariff():
    p=Sheet('fff3d6')
    p.box(NAVY,23,23,674,970,3,6)
    for i in range(28):
        x=i*23+43
        p.line((RED,'f2e1c3',NAVY)[i%3],16,(x+10,42),(x-6,68))
    p.text(NAVY,'minb',98,115,524,92,'理容料金表')
    p.box(NAVY,62,239,596,6)
    p.box(NAVY,62,251,596,2)
    for i,(item,price) in enumerate((('総合調髪','2,800'),('高校生','2,300'),('中学生','1,900'),
                                    ('小学生','1,500'),('顔そり','1,200'),('洗髪','800'),('毛染め','3,000'))):
        y=289+i*89
        c=RED if not i else INK
        p.text(c,'minb',72,y,196,46,item,track=4)
        p.text(c,'serif',397 if i!=5 else 459,y+4,172 if i!=5 else 110,50,price)
        p.text(c,'minb',593,y+9,43,42,'円')
        for j in range(7):
            p.oval(c,289+14*j,y+31,1.9)
        p.box(NAVY,64,y+70,592,1)
    p.text(NAVY,6,78,928,564,31,'毎度ご来店ありがとうございます')
    return p


def obi(p, ground, ink, top, title, bottom, catalog):
    # The printed band wrapped around the left edge of domestic sleeves.
    p.box(ground,0,0,87,720)
    p.box(ink,0,0,87,54)
    p.text(ground,7,9,18,67,18,top)
    p.vertical(ink,'minb',19,79,50,365,title)
    p.box(ink,11,471,65,2)
    p.vertical(ink,6,29,491,28,116,bottom)
    p.text(ink,'bold',8,632,67,13,'STEREO')
    p.text(ink,'bold',8,657,67,14,catalog)
    p.text(ink,5,7,688,71,14,'¥2,800')
    p.box(INK,87,0,2,720)


def bay():
    p=Sheet('00acc3',True)
    p.gradient([(0,'006299'),(326,'17bbcd'),(438,'f8ddc0'),(526,'f79b82')])
    p.oval('ffffd4',264,369,102)
    for y in (398,418,443):
        p.box('f7beaa',136,y,246,9)
    p.text(PAPER,'futura',115,54,546,87,'BAY RUNNER',slant=.19)
    p.text(NIGHT,'bold',117,163,287,22,'NORTH COAST BAND',track=3)
    p.poly('3d7891',(104,458),(247,447),(321,398),(408,411),(495,377),(555,386),(657,357),
           (726,387),(738,516),(0,516))
    p.box('2b9bb3',0,483,720,137)
    for y in (489,505,512,527):
        p.box('beeacf',0,y,720,2)
    palm(p,646,565,334,-69,NIGHT,7822)
    p.box('f2b196',0,566,720,154)
    p.poly(NIGHT,(188,611),(396,598),(692,621),(365,639))
    # Low two-door coupe. Contrasting sills and cut-back wheel wells.
    p.poly(RED,(171,567),(199,543),(261,540),(342,474),(468,466),(554,515),
            (664,549),(681,584),(641,605),(217,597),(171,579))
    p.poly('ef6432',(198,543),(264,541),(344,475),(470,467),(562,520),(657,550),
           (260,560),(175,567))
    p.poly(NIGHT,(286,537),(349,481),(461,477),(527,520))
    p.poly('77b0b6',(360,485),(455,483),(502,517),(359,526))
    p.poly('4a8097',(373,525),(421,486),(442,485),(398,524))
    p.line(PAPER,3,(360,483),(463,478),(519,518))
    p.line(NIGHT,5,(171,571),(667,576))
    p.box(NIGHT,336,546,24,6)
    p.box(IVORY,632,558,38,11)
    p.box('feaa46',589,561,37,8)
    p.box(NIGHT,215,592,401,15)
    for x in (276,573):
        for c,r in ((NIGHT,43),(INK,36),('dbccae',26),('5c5c63',20)):
            p.oval(c,x,594,r)
        for j in range(5):
            a=j*tau/5
            p.line(PAPER,4,(x,594),(x+cos(a)*20,594+sin(a)*20))
    p.text(NIGHT,'sans',115,672,212,13,'COASTLINE SOUND  •  KS-40')
    obi(p,'f5d445',NIGHT,'話題盤','湾岸急行楽団','第一集','KS-40')
    return p


def jazz():
    p=Sheet('f5e5c3',True)
    ochre='da9234'
    p.box(NIGHT,0,196,720,443)
    p.oval('c53a2b',405,429,189)
    p.text(INK,'display',112,36,581,98,'AFTER HOURS')
    p.text(RED,'gill',118,151,322,28,'T. AOKI QUARTET',track=5)
    p.text(INK,'bold',543,159,149,14,'MONAURAL MIX')
    # The trumpet runs diagonally up the sleeve. Keep the brass paths in one frame.
    def pt(x,y):
        return (206+.90*x+.44*y,560-.44*x+.90*y)
    rim=bezier((270,-14),(365,-15),(415,-26),(434,-106))
    p.poly(ochre,*[pt(x,y) for x,y in rim],*[pt(x,-y) for x,y in rim[::-1]])
    p.poly('ffcc4f',pt(313,0),pt(426,-50),pt(435,-91),pt(426,-14))
    for d in range(-12,13):
        p.line(IVORY if d in (-6,-5,-4) else ochre,2,pt(427+d,-106),pt(427+d,106))
    p.poly('e79129',pt(-22,-18),pt(18,-9),pt(18,9),pt(-22,18))
    p.line(IVORY,6,pt(-22,-16),pt(-22,16))
    p.line(ochre,17,pt(0,0),pt(328,0))
    p.line(PAPER,3,pt(0,-3),pt(328,-3))
    p.line(ochre,13,pt(282,5),pt(323,45),pt(302,78),pt(82,78),pt(61,49),pt(82,23),pt(225,23))
    for j in range(3):
        x=131+j*44
        p.line(ochre,14,pt(x,-68),pt(x,92))
        p.line(IVORY,5,pt(x-3,-68),pt(x-3,92))
        p.line(ochre,18,pt(x,-44),pt(x,68))
        p.line(PAPER,6,pt(x-15,-68),pt(x+13,-68))
        p.line(INK,4,pt(x-7,-30),pt(x+7,-30))
    p.text(INK,'serif',121,666,524,23,'MIDNIGHT SESSIONS   /   LIVE IN TOKYO')
    obi(p,RED,IVORY,'新録音','深夜の四重奏','青木徹','HJ-289')
    return p


def lights():
    p=Sheet(NIGHT,True)
    p.gradient([(0,'101331'),(229,'312668'),(418,'d64872'),(543,'49297a'),(720,'121533')])
    p.oval('ff707d',552,315,118)
    rng=Random(922)
    for _ in range(156):
        p.oval('8c80a7',rng.randrange(94,731),rng.randrange(18,262),rng.uniform(.4,1.5))
    # Lights at different setbacks, reflected in a canal beneath them.
    for i,c in enumerate(('6a3573','332463','18183c')):
        x=76
        while x<720:
            w=rng.randint(19,54)
            y=rng.randrange(229+i*55,431)
            p.box(c,x,y,w,489-y)
            for dx in range(5,w-3,7):
                for dy in range(y+9,471,13):
                    if rng.random()<.4:
                        ink=rng.choice(('31bec1','ffc777','f1589c','897cbd'))
                        p.box(ink,x+dx,dy,3,5)
                        p.box(ink,x+dx+rng.uniform(-9,9),953-dy,rng.uniform(5,14),1.5)
            p.line(c,1.7,(x+w*.31,y),(x+w*.31,y-23))
            x+=w
    p.line('4cbccc',2,(87,499),(720,499))
    for i in range(5):
        p.line('d44590',1,(87,514+i*8),(720,514+i*8))
    p.text('7eeee9','script',104,37,485,139,'Moonlighting')
    p.text(IVORY,'sans',289,192,214,14,'AKANE  &  TONE',track=3)
    p.text(PAPER,'minb',413,641,256,43,'雨の街角')
    obi(p,'d93681',PAPER,'特選盤','夜の都会へ','茜と音','MZ-224')
    return p


def moon():
    p=Sheet('f6eacf',True)
    p.oval('cb452f',419,268,220)
    for i in range(13):
        y=384+i*11
        p.line(IVORY if i%3==0 else '284c69',5,
               *bezier((71,y),(359,y+196),(488,y-94),(731,y+42)))
    # Folded-wing white cranes, each head tilted at a different angle.
    for x,y,r in ((466,188,.69),(368,307,1.15),(252,349,.64)):
        def pt(u,v):
            return (x+r*u,y+r*v)
        p.poly(NIGHT,pt(0,0),pt(48,-74),pt(117,-104),pt(83,-58),pt(85,-46),pt(20,20))
        p.poly(PAPER,pt(0,0),pt(48,-74),pt(92,-94),pt(38,-40),pt(66,-52),pt(26,21))
        p.poly(NIGHT,pt(-72,12),pt(24,-8),pt(99,11),pt(15,24))
        p.poly(PAPER,pt(-48,12),pt(24,-8),pt(75,13),pt(15,24))
        p.poly(NIGHT,pt(-2,9),pt(-48,-84),pt(-115,-133),pt(-96,-91),
               pt(-103,-96),pt(-48,-19),pt(-62,-27))
        p.poly(PAPER,pt(6,16),pt(-41,-81),pt(-92,-116),pt(-56,-53),pt(-81,-67),pt(-29,10))
        p.line(NIGHT,2.4,pt(-70,12),pt(-134,11))
        p.line(PAPER,5,pt(44,17),pt(88,5),pt(114,-16))
        p.oval(NIGHT,*pt(115,-16),5*r)
        p.line(NIGHT,2,pt(115,-16),pt(138,-15))
    p.text(NIGHT,'minb',191,600,449,66,'鶴 の 舞')
    p.text(NIGHT,'serif',262,686,302,13,'TRADITIONAL MUSIC OF JAPAN')
    obi(p,'143f54',IVORY,'名曲選','箏の名曲集','古典編','KN-73')
    return p


def finish(sheet,index):
    # Screened inks on the illustrations. Broad creases and fine cellulose
    # grain remain at the same scale when the vertical sheets are stretched.
    is_square=sheet.h==WIDTH
    size=(FACE, FACE if is_square else round(FACE*HEIGHT/WIDTH))
    image=sheet.paper.resize(size,Image.Resampling.LANCZOS)
    pixels=np.asarray(image,dtype=np.float32)
    rng=np.random.default_rng(198610+index)
    y,x=np.indices(pixels.shape[:2],dtype=np.float32)
    if index<4 or index>=12:
        pixels[:,:,0]=np.roll(pixels[:,:,0],1,axis=1)*.51+pixels[:,:,0]*.49
        line=np.sin(x*1.57+y*.7)*np.sin(y*1.57-x*.7)
        pixels += (np.minimum(238.,pixels)-np.minimum(43.,pixels))*(253-pixels)*line[:,:,None]/1650.
    # Faint yellowing around the trim and very small irregularities in the paper.
    edge=np.minimum.reduce((x,y,size[0]-x,size[1]-y))
    fiber=rng.normal(0,2.18,size=x.shape)+rng.normal(0,.65,size=(size[1],1))
    fiber+=1.1*np.sin(x*.019+y*.015+index)*np.sin(x*.041-y*.024)
    if index in (1,3,4,5,6,7,10):
        fold=y-.509*size[1]-.0045*x
        fiber+=11*np.exp(-(fold/2.27)**2)-7.4*np.exp(-((fold+4)/6)**2)
    color=np.clip(pixels+fiber[:,:,None]-np.exp(-edge[:,:,None]/12.)*[6,10,18],0,255)
    out=Image.fromarray(color.astype('uint8'))
    out=out.resize((FACE,FACE),Image.Resampling.LANCZOS)
    padded=np.pad(np.asarray(out),((BLEED,BLEED),(BLEED,BLEED),(0,0)),mode='edge')
    return Image.fromarray(padded)


def build():
    prints=(stereo,summer,barber,autumn,hours,inn,bowls,silk,open_sign,slide,fire_notice,tariff,
            bay,jazz,lights,moon)
    atlas=Image.new('RGB',(4*CELL,4*CELL))
    for i,make in enumerate(prints):
        tile=finish(make(),i)
        atlas.paste(tile,((i%4)*CELL,(i//4)*CELL))
    OUTPUT.parent.mkdir(exist_ok=True,parents=True)
    # Stop before the single compressed atlas exceeds the street's texture budget.
    for quality in (86,83,80,77,74):
        encoded=BytesIO()
        atlas.save(encoded,'WEBP',quality=quality,method=4)
        if encoded.tell()<1_350_000:
            break
    OUTPUT.write_bytes(encoded.getvalue())
    print(OUTPUT,OUTPUT.stat().st_size,'bytes')


if __name__=='__main__':
    build()
