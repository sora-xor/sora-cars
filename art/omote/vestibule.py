"""Stone, glass and metal joinery shared by the three 3.6 metre office bays."""
import runpy
from math import cos, sin, tau, pi
from pathlib import Path
from random import Random

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1]/'roads'/'coachworks.py'))['Workshop']


def fittings(name, seed):
    h = Workshop(name)
    h.rng = Random(seed)
    p = h.paint
    h.shadow = p('Expansion gap','201e20',.61,.07)
    h.bronze = p('Brown bronze extrusion','544639',.32,.65,.07)
    h.metal = p('Brushed champagne','b29a72',.33,.6,.12)
    h.wire = p('Rubbed arris','f1d6a3',.23,.67,.32)
    h.silk = p('Silk enamel','ecdfbb',.36,.04,.29)
    h.china = p('Recessed diffuser','ffefd1',.23,.02,2.1)
    h.ceiling = p('Sand plaster','a3957f',.82,.01,.12)
    h.wall = [p('Honed shell '+str(i),rgb,.34,.14) for i,rgb in enumerate(
        ['bead99','ac9986','b19f8a','b6a48e','c5b49d'])]
    h.floor = [p('Chipped stone '+str(i),rgb,.31,.19) for i,rgb in enumerate(
        ['8b8077','938576','85786b','908674','8f8272'])]
    h.wood = [p('Quarter cut '+str(i),rgb,.46,.02) for i,rgb in enumerate(
        ['553122','644132','6b4632','633924','764830'])]
    h.smoke = p('Smoked clerestory','293735',.14,.54)
    h.haze = p('Reflected sky','5e716e',.2,.48,.14)
    return h


def face(h,m,x,y,z,w,height):
    h.sheet(m,[(x+w*u*.5,y,z+height*v*.5) for u,v in
               [(1,-1),(-1,-1),(-1,1),(1,1)]], (0,1,0))


def disk(h,m,x,y,z,r,n=16):
    h.sheet(m,[(x+r*cos(k*tau/n),y,z+r*sin(k*tau/n)) for k in range(n)],(0,1,0))


def turn(h,x,y,z,sections,n=12):
    prev = None
    for m,r,dz in sections:
        row = h.ring([(x+r*cos(k*tau/n),y+r*sin(k*tau/n),z+dz) for k in range(n)])
        if prev is None: h.face(m,row[::-1])
        else: h.bridge(m,prev,row)
        prev = row
    h.face(m,prev)


def shell(h, lining, trim, transom):
    b, pick = h.box,h.rng.choice
    # The exterior and the back sides overlap the jambs by two centimetres.
    b(h.shadow,0,-1.25,.023,5.4,2.5,.046)
    for i in range(12):
        for j in range(6):
            x,y = (i-5.5)*.45,-(j+.5)*.41
            h.sheet(pick(h.floor),[(x+a*.222,y+c*.202,.047) for a,c in
                                    [(-1,-1),(1,-1),(1,1),(-1,1)]],(0,0,1))
    b(h.metal,0,-.015,.053,5.286,.062,.022)
    b(h.shadow,0,-2.469,1.8,5.4,.062,3.6)
    for i in range(9):
        for j in range(4):
            b(pick(lining),(i-4)*.582,-2.424,.49+.838*j,.575,.036,.829)
    for s in (-1,1):
        b(h.shadow,s*2.66,-1.25,1.8,.08,2.5,3.6)
        for j in range(4):
            for i in range(4):
                b(pick(lining),s*2.611,-.322-.594*i,.49+.838*j,.042,.585,.83)
        b(trim,s*2.558,-1.235,.138,.076,2.38,.182)
        b(trim,s*2.555,-.086,1.8,.277,.227,3.6,.023)
        for q in (-.105,.105):
            b(h.metal,s*2.555+q,.031,1.786,.014,.014,3.528)
        for z in (.154,3.14):
            b(h.bronze,s*2.552,-.083,z,.293,.25,.24,.024)
            b(h.wire,s*2.552,-.083,z+.128,.292,.25,.012,.022)
    b(trim,0,-2.38,.135,5.12,.074,.178)
    b(h.shadow,0,-1.25,3.539,5.4,2.50,.122)
    for i in range(9):
        for j in range(4):
            b(h.ceiling,(i-4)*.581,-.33-j*.595,3.451,.569,.58,.064)
    # The transom reads as three panes of smoked glass and a weather-strip.
    b(trim,0,-.089,3.19,4.88,.15,.82)
    for z in (2.809,3.007,3.498):
        b(h.metal,0,-.004,z,4.86,.073,.037)
        b(h.wire,0,.035,z+.011,4.85,.01,.008)
    for i in range(3):
        x=(i-1)*1.596
        face(h,h.smoke,x,-.005,3.252,1.573,.435)
        for dx,w in ((.44,.19),(.599,.045),(-.63,.032)):
            h.sheet(h.haze,[(x+dx+a*w*.5+c*.117,-.002,3.252+.215*c) for a,c in
                            [(1,-1),(-1,-1),(-1,1),(1,1)]],(0,1,0))
    for i in range(4):
        b(h.metal,(i-1.5)*1.596,.003,3.24,.035,.042,.462)
    b(h.shadow,0,-.005,2.906,4.82,.022,.145)
    for i in range(4):
        b(h.bronze,0,.011,2.848+i*.033,4.808,.036,.018)
    for i in range(13):
        b(trim,(i-6)*.395,.022,2.91,.021,.038,.146)
    h.finish('01 • Portal, smoked clerestory and stonework')


def doorway(h,x,w):
    # Frameless doors, two brass rails, a waist-high band of frosted dots,
    # paired tubular pulls and the little white safety seals at eye height.
    b,r = h.box,h.rod
    for s in (-1,1):
        u=x+s*w*.25
        b(h.bronze,x+s*(w*.5+.016),-.115,1.42,.072,.145,2.731)
        b(h.metal,x+s*(w*.5-.015),-.031,1.42,.026,.031,2.731)
        for z,t in ((.123,.129),(2.724,.113)):
            b(h.bronze,u,-.102,z,w*.5-.015,.082,t)
            face(h,h.metal,u,-.057,z,w*.5-.02,t-.022)
        b(h.haze,x+.009*s,-.095,1.43,.011,.015,2.51)
        for i in range(8):
            disk(h,h.silk,x+s*w*(.115+.047*i),-.084,1.383,.012,8)
        u=x+s*.135
        for z in (.798,1.326):
            r(h.bronze,(u,-.147,z),(u,-.059,z),.038)
            r(h.metal,(u,-.059,z),(u,.027,z),.018)
        r(h.metal,(u,.028,.739),(u,.028,1.397),.024,12)
        for z in (.746,1.386):
            r(h.wire,(u,.028,z-.007),(u,.028,z+.007),.025,12)
    h.finish('02 • Double doors and polished handles')


def light(h,x,y):
    turn(h,x,y,3.36,[(h.china,.084,0),(h.wire,.112,.01),
                     (h.bronze,.122,.026),(h.metal,.122,.068)],12)


def rubber_tree(h,x,y,size=1):
    p = h.paint
    clay=p('Celadon','51726a',.21,.26,.1)
    stalk=p('Branch','62452b',.72,.02)
    leaves=[p('Ficus '+str(i),rgb,.33,.02,.12) for i,rgb in enumerate(
            ['38503c','253c29','627844','59622e','779044'])]
    turn(h,x,y,.047,[(m,r*size,z*size) for m,r,z in
        [(h.shadow,.167,0),(clay,.184,.035),(clay,.242,.424),(h.metal,.254,.431),
         (clay,.251,.474),(h.wire,.246,.486),(clay,.231,.491),(clay,.222,.462),
         (h.shadow,.216,.455)]],16)
    for i in range(3):
        a=i*2.399
        def stem(t):
            return (x+cos(a)*t*.176*size,y+sin(a)*t*.176*size,.047+(.5+t*(1.25-i*.26))*size)
        h.rod(stalk,(x,y,.047+.44*size),stem(1),.019*size,6)
        for j in range(10):
            sx,sy,sz=stem(.238+.084*j)
            t=a+2.399*j
            length=h.rng.uniform(.223,.305)*size
            m=h.rng.choice(leaves)
            def pt(u,v,dz):
                return (sx+cos(t)*length*u-sin(t)*v*size,sy+sin(t)*length*u+cos(t)*v*size,sz+dz*size)
            rows=[]
            for u,w,dz in ((0,.004,0),(.24,.042,.076),(.5,.084,.103),(.82,.067,.096),(1,.005,.03)):
                rows.append([pt(u,-w,dz-w*.32),pt(u,0,dz),pt(u,w,dz-w*.41)])
            for k in range(4):
                for q in (0,1):
                    a0,b0=rows[k],rows[k+1]
                    quad=[a0[q],b0[q],b0[q+1],a0[q+1]]
                    h.sheet(m,quad,(0,0,1))
                    h.sheet(m,quad,(0,0,-1))
            if j%3==0:
                h.tube(leaves[4],[row[1] for row in rows],.0027*size,4)
    h.finish('03 • Celadon bowl and rubber tree')


def digits(h, value, m, x, y, z, height):
    paths = ('abcefg','cf','acdeg','acdfg','bcdf','abdfg','abdefg','acf','abcdefg','abcdfg')
    for i,d in enumerate(str(value)):
        for k,(u,v) in enumerate(((0,1),(1,.5),(-1,.5),(0,0),(1,-.5),(-1,-.5),(0,-1))):
            if 'abcdefg'[k] in paths[int(d)]:
                face(h,m,x+((len(str(value))-1-i*2)*.414+.28*u)*height,y,z+.47*v*height,
                     (.093 if u else .565)*height,(.469 if u else .084)*height)


# A few painted legends drawn on a ten-unit body, read from +Y.
letters = {
    '館':'0 4 2 1 4 3/2 3 2 4/1 4 1 9 3 8/1 4 3 4 3 7 1 7/1 5.5 3 5.5/2.5 7.6 4 9/6.5 1 7 2/4 3.5 4 2 9.5 2 9.5 3.5/5 9 5 3.6 8.4 3.6 8.4 5.4 5 5.4/5 6.9 9 6.9 9 9 5 9',
    '内':'1 9 1 3 9 3 9 9 7.5 9/5 1 5 4 4 6 2.5 7/5 4 7.5 7',
    '案':'5 1 5 2/1 3 1 2 9 2 9 3/0 3.5 10 3.5/4 2.5 2.5 4.5 6 5 8 5.8/7 3.5 6 4.5 4 5.5 1 5.7/0 6.7 10 6.7/5 5.6 5 10/5 6.7 3 8.5 0 9.5/5 6.7 7 8.5 10 9.5',
    '受':'8 1 5 1.5 1 2/2 2.5 2.6 3.5/4.8 2.2 5.4 3.4/8 2 7 3.6/1 5.5 1 4 9 4 9 5.5/2 5.6 8 5.6 6 7.8 3.4 9 1 9.5/3 6 5 7.8 7 9 9 9.5',
    '付':'3.4 1 2 3.5 .3 5.5/2.1 3 2.1 9.5/3.5 3.4 10 3.4/8 1 8 9.1 6 9.1/4 5 5.5 7',
    '窓':'4.5 1 5 2/1 3.5 1 2 9 2 9 3.5/4 2.4 2 4/6 2.4 8 4/4.5 3.5 2.5 6 7.5 5.6/6.5 4.2 8 6.2/2 7 1 9/3 7 3.5 9 7 9 7 8/4.5 6.6 5.5 8/8 6.8 9.2 8.8',
    '口':'1.5 9.5 1.5 2 8.5 2 8.5 9.5/1.5 8.8 8.5 8.8',
    '旅':'2 1 2.5 2.5/0 3 4 3/2 3 2 6 .5 9/2 5 3.4 5 3.4 9 2 9/6 1 4.5 3.5/5 2.5 10 2.5/8.5 3.5 5 5/5.5 5 5.5 9.2 7 8.5/7 4.5 7.5 7 9.5 9.4/9.5 5 7.5 6.5',
    '行':'4 1 1 3/4 3.5 1 6/2.8 5 2.8 9.5/5.4 1.8 9.4 1.8/4.5 4.3 10 4.3/8 4.3 8 9.2 6.5 9.2',
    'Ｌ':'2 1 2 9 8 9',
    'Ａ':'1 9 5 1 9 9/3 5.5 7 5.5',
    'Ｍ':'1 9 1 1 5 7 9 1 9 9',
    'Ｅ':'8 1 2 1 2 9 8 9/2 5 7 5',
    'Ｒ':'2 9 2 1 6.7 1 8 2 8 4 6.7 5 2 5/5 5 8.5 9',
}


def legend(h, words, m, x, y, z, size):
    # A strip per stroke keeps the writing light even on the smallest panels.
    r = size*.037
    for i,ch in enumerate(words):
        cx = x + ((len(words)-1)/2-i)*size*1.22
        for path in letters[ch].split('/'):
            ns = list(map(float,path.split()))
            pts = [(cx+(5-u)*size*.1,z+(5-v)*size*.1) for u,v in zip(ns[::2],ns[1::2])]
            for (a,b),(c,d) in zip(pts,pts[1:]):
                s = r/((a-c)**2+(b-d)**2)**.5
                dx,dz=(b-d)*s,(c-a)*s
                h.sheet(m,[(a+dx,y,b+dz),(c+dx,y,d+dz),(c-dx,y,d-dz),(a-dx,y,b-dz)],(0,1,0))
