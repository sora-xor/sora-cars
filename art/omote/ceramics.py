"""A potter's sales room. Hollow celadon bowls, carved dishes and pouring vessels."""
from math import tau, sin, cos, pi
from pathlib import Path
import runpy

h = runpy.run_path(str(Path(__file__).with_name('craft.py')))['Craft']('器の店')
h.stocks(1957)
b, rod, bar = h.box, h.rod, h.bar
p, turn = h.paint, h.turn
ivory = p('Clouded ash','e0d7b9',.24,.09,.39)
porcelain = p('Bone white','f5e6c7',.16,.08,.45)
blue = p('Cobalt oxide','23406e',.23,.11,.33)
smoke = p('Tenmoku','342c28',.19,.21,.14)
jade = p('Celadon','71a49b',.21,.14,.34)
flame = p('Flashed clay','af623b',.36,.07,.23)
silver = p('Pale blue','99c5d2',.25,.06,.39)
straw = p('Woven trivet','cf9850',.62,.04,.23)
rust = p('Rust brown','744735',.47,.04,.18)
tones = [ivory,blue,smoke,jade,flame,silver,porcelain]

h.shell([-.665,.665],panes=1)
for s in (-1,1):
    h.case(s*1.64,h.rail,[-.522*s])
h.slider(-.402,-.222,.376,2.114,4,None,.289)
for dx in (-.607,.61):
    b(h.pine,dx,-.121,1.064,.025,.049,2.035)
h.finish('02 • Display window tracks and concealed fluorescent lights')


def vessel(x,y,z,w,ht,k,style=0,n=10):
    # Foot ring left unglazed. An iron band at the shoulder follows the glaze.
    main = tones[k%7]
    stripe = (blue,ivory,jade,smoke,ivory,blue,h.red)[k%7]
    neck = (.33,.24,.52)[style]
    turn(x,y,z,[(flame,w*.51,0),(rust,w*.51,.047*ht),
                 (main,w*.62,.09*ht),(main,w*.98,.35*ht),
                 (main,w,.51*ht),(stripe,w*.995,.552*ht),
                 (main,w*.89,.691*ht),(main,w*neck,.821*ht),
                 (main,w*neck,.945*ht),(stripe,w*(neck+.074),ht),
                 (stripe,w*neck,ht+.002),(smoke,w*(neck-.051),.892*ht)],n)


def bowl(x,y,z,r,k,stack=1):
    main = tones[k%7]
    for j in range(stack):
        z0 = z+j*r*.271
        profile = [(flame,.367*r,0),(main,.373*r,.097*r),
                   (main,.812*r,.34*r),(main,r,.761*r),
                   (blue if k%2==0 else straw,r,.831*r)]
        if j==stack-1:
            profile += [(ivory,r*.91,.842*r),(ivory,r*.78,.457*r),(main,r*.51,.249*r)]
        turn(x,y,z0,profile,9)


# A dark rear dresser. Lower sliding cupboards, then pale bowls and small
# tokkuri under individual recessed light strips. Space between the groups.
b(h.wood,.075,-2.355,1.259,4.831,.076,2.243)
for k in range(5):
    b(h.rail,(k-2)*1.191,-2.174,1.248,.043,.371,2.268)
for z in (.124,.816,1.31,1.816,2.302):
    b(h.rail,0,-2.162,z,4.808,.37,.048)
    b(h.pine,0,-1.967,z,4.797,.023,.024)
    if z>1.22:
        b(h.bulb,0,-2.017,z-.031,4.707,.027,.009)
for j in range(4):
    x = (j-1.5)*1.191
    for side in (-1,1):
        b(h.rng.choice(h.palin),x+side*.289,-2.046,.466,.56,.041,.632)
        b(h.sumi,x+side*.076,-2.021,.464,.037,.017,.164)
    for level,z in enumerate((.843,1.338,1.844)):
        if (level+j)%3==1:
            # Paper-wrapped presentation boxes, tied with red and white cord.
            for a in (-1,1):
                for k in (0,1):
                    u = x+a*.241
                    height = z+.067+k*.143
                    b(h.bamboo,u,-2.142,height,.416,.285,.133)
                    b(h.paper,u,-2.142,height,.152,.291,.138)
                    b(h.red,u,-1.993,height,.418,.004,.014)
        elif (level+j)%3==0:
            for col in range(3):
                bowl(x+(col-1)*.33,-2.143,z,.142,level+col+j)
        else:
            vessel(x-.21,-2.149,z,.131,.342,(level+j*3)%7,j%3,7)
            vessel(x+.148,-2.149,z,.124,.262,level+3,2,7)
        b(h.paper,x+.386,-1.949,z+.01,.21,.008,.065)
        b(h.sumi,x+.386,-1.943,z+.014,.139,.005,.009)
h.finish('03 • Wall dresser and small pouring flasks')


def plate(x,y,z,r,bg,ink,count):
    # Shallow curved platter. The normal points at the pavement.
    seg = count*4
    prev = None
    for tone,scale,d in ((flame,.58,-.39),(bg,.66,-.29),(bg,1,-.04),
                         (ink,.996,0),(bg,.94,-.013),(bg,.803,-.119),
                         (ink,.773,-.129),(bg,.66,-.163)):
        ring = h.ring([(x+r*scale*sin(t), y+r*d, z+r*scale*cos(t)) for t in (tau*j/seg for j in range(seg))])
        if prev is None:
            h.face(tone,ring[::-1])
        else:
            h.bridge(tone,prev,ring)
        prev = ring
    h.face(bg,prev)
    h.mark(ink,x,y-r*.158,z,r*.624,count)
    for j in range(count):
        a = (j+.5)*tau/count
        u,z1 = x+sin(a)*.515*r,z+cos(a)*.515*r
        rod(ink,(u,y-r*.165,z1),(u,y-r*.149,z1),.032*r,7)
    # Easel cleats and the taller sloping support behind the rim.
    for a in (-1,1):
        bar(h.wood,(x+a*r*.43,y-r*.664,z-r),(x+a*r*.22,y-r*.264,z+r*.46),.023)
        b(h.brass,x+a*r*.402,y-r*.116,z-r*.926,.034,r*.595,.028)
        b(h.pine,x+a*r*.402,y+r*.173,z-r*.872,.034,.024,.117)


# Stepped display surfaces. One wall has cobalt and celadon plates on easels.
for s in (-1,1):
    x = s*1.64
    b(h.dye,x,-.595,.426,1.724,.998,.025)
    for k in range(2):
        b(h.rng.choice(h.palin),x,-.781-k*.15,.532+k*.191,1.726,.683-k*.303,.192)
        b(h.pine,x,-.438-k*.301,.608+k*.19,1.724,.017,.023)
    b(h.wood,x,-1.126,1.272,1.737,.081,1.652)
    for j in range(19):
        b(h.rng.choice(h.palin),x+(j-9)*.088,-1.072,1.476,.084,.028,1.259)
    for u in (-.812,.812):
        b(h.wood,x+u,-.81,1.441,.03,.551,1.235)
    b(h.rail,x,-.806,1.283,1.697,.562,.056)
    b(h.bulb,x,-.565,1.245,1.56,.028,.018)
    b(h.brass,x,-.521,1.283,1.698,.015,.012)
plate(1.218,-.741,1.631,.32,porcelain,blue,7)
plate(1.872,-.754,1.562,.251,blue,ivory,6)
vessel(2.275,-.711,1.311,.147,.422,3,1,14)
plate(-1.529,-.75,1.666,.355,jade,smoke,8)
vessel(-2.145,-.772,1.311,.197,.59,4,2,14)
vessel(-1.091,-.726,1.311,.143,.421,6,1,11)
h.finish('04 • Painted platters, easels and glaze samples')

# Grouped dinner services and a tea set with a high wrapped handle.
for j in range(5):
    x = 1.64+(j-2)*.329
    vessel(x,-.905,.821,.117,.283+.11*(j%2),j+2,j%3,10)
    bowl(x,-.595,.63,.13,j*3,2-j%2)
for j in range(4):
    x = -1.65+(j-1.5)*.411
    bowl(x,-.89,.821,.168,j,2)
    bowl(x,-.585,.63,.139,j,2)
for j in range(4):
    bowl(1.65+(j-1.5)*.381,-.261,.438,.138,3 if j<2 else 0,2)
x,y,z = -1.637,-.316,.438
turn(x,y,z,[(straw,.173,0),(straw,.174,.018)],14)
turn(x,y,z+.018,[(smoke,.11,0),(blue,.15,.042),(blue,.155,.134),(jade,.107,.208),
                 (smoke,.113,.212),(blue,.117,.228),(blue,.04,.255),
                 (straw,.014,.256),(blue,.03,.283)],14)
h.tube(straw,[(x+.15*cos(i*pi/15),y,z+.14+.25*sin(i*pi/15)) for i in range(16)],.014,6)
h.tube(blue,[(x+.118,y,z+.099),(x+.197,y,z+.145),(x+.227,y,z+.208),(x+.277,y,z+.239)],.035,8)
for j in (-2,-1,1,2):
    x1 = x+j*.33
    turn(x1,y,.44,[(blue,.062,.0),(ivory,.073,.122),(blue,.071,.127),(ivory,.061,.128),(rust,.054,.08)],9)
for s in (-1,1):
    for j in (-1,0,1):
        u = s*1.64+j*.535
        b(h.paper,u,-.111,.487,.147,.007,.081)
        b(h.red,u-.044,-.105,.477,.025,.005,.025)
        b(h.wood,u+.012,-.105,.499,.083,.005,.01)
        b(h.wood,u+.022,-.105,.479,.054,.005,.007)
h.finish('05 • Tea set, rice bowls and shelf tickets')
h.pendant(.255,-.92,2.055,.144)
h.pendant(-.337,-1.399,2.192,.114)
h.finish('06 • Lanterns')
