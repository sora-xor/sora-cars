"""銀河 / 明星. Tokyo street entrance, in metres. +Y is towards the street."""
from pathlib import Path
from math import pi, sin, cos
from random import Random
import runpy

HERE=Path(__file__).resolve().parent
Workshop=runpy.run_path(str(HERE.parent/'roads/coachworks.py'))['Workshop']


def uv(m,p):
    cx,cy,w,h=m['frame']
    a,b,width,height=m['window']
    return ((a + .5*width + (cx-p[0])*(width-9)/w)/2048,
            1-(b + .5*height + (cy-p[2])*(height-9)/h)/2048)


def samples(name,tree,positions,normals,materials):
    out=[]
    for p,m in zip(positions,materials):
        tx=uv(m,p) if 'window' in m else (0.,0.)
        out.extend((*tx,m.get('role',0)))
    return out


def build():
    rng=Random(6106)
    c=Workshop('銀河')
    box,rod,paint=c.box,c.rod,c.paint
    ash=paint('Lintel','312629',.56,.21)
    ink=paint('Bakelite','231c1b',.31,.1)
    seal=paint('Sash gasket','15151b',.75,.01)
    marble=paint('Terrazzo','8c8172',.48,.07)
    bronze=paint('Dark bronze','97734c',.32,.69)
    gold=paint('Yellow brass','e1af5b',.27,.67,.043)
    trim=paint('Chrome trim','dfdcd0',.17,.81)
    nickel=paint('Satin aluminium','a8a69f',.37,.64)
    lacquer=paint('Red enamel','922331',.28,.18)
    bottle=paint('Deep teal','045154',.36,.27)
    oak=paint('Oak veneer','835031',.42,.05)
    ceramic=paint('Porcelain handle','f4dfa8',.3,.035,.11)
    amber=paint('Frosted bulbs','ffd289',.23,.12,3.1)
    milk=paint('Fluorescent glass','fff3d9',.26,.014,2.95)
    ruby=paint('Rouge bulb','ff3d1d',.21,.13,1.72)
    amber['role']=-1
    ruby['role']=-1
    cut=paint('Brass reveal','bd945b',.28,.6)
    tile=[paint('Glazed tile '+str(i),col,.2,.24) for i,col in enumerate(['19272b','223234','323036','212b2f'])]
    def print_at(label,window,role,x,y,z,w,h,power):
        m=paint(label,'fffaf0',.226,.08,power)
        m['window']=window
        m['frame']=(x,z,w,h)
        m['role']=role
        vs=[(x+a*w,y,z+b*h) for a,b in ((.5,-.5),(-.5,-.5),(-.5,.5),(.5,.5))]
        c.sheet(m,vs,(0,1,0))
    def bezel(x,y,z,w,h,depth,r,material):
        for s in (-1,1):
            box(material,x+s*(w-r)*.5,y,z,r,depth,h)
            box(material,x,y,z+s*(h-r)*.5,w-2*r,depth,r)

    # Set the floor and hood into the existing seventy-centimetre recess.
    # Only the back, cheeks, and soffit of the open entrance are solid.
    box(ash,0,-.621,1.777,8.14,.036,3.55)
    box(marble,0,.067,.044,8.18,1.427,.088,.023)
    box(bronze,0,.76,.067,8.16,.049,.052)
    for x in (-1.3,-.65,0,.65,1.3):
        box(ash,x,.064,.089,.004,1.4,.002)
    for x in (-4,4):
        box(ash,x,.068,1.752,.145,1.36,3.49)
        box(nickel,x,.763,1.45,.156,.079,2.78)
    box(ash,0,.2,3.014,8.18,1.645,.997,.045)
    box(seal,0,.227,2.509,8.05,1.497,.026)
    for i in range(-2,3):
        box(nickel,1.52*i,.66,2.484,1.465,.162,.071)
        rod(milk,(1.52*i-.66,.66,2.445),(1.52*i+.66,.66,2.445),.026)
    c.finish('01 • Vestibule and soffit')

    # The shop lettering is under acrylic. Separate sockets take bulbs
    # in an amber race along each rolled return. All are actual geometry.
    box(lacquer,0,1.023,3.008,8.18,.086,.947,.022)
    for z in (2.54,3.47):
        box(cut,0,1.035,z,8.2,.182,.051,.024)
        box(trim,0,1.132,z+.008,8.19,.015,.012)
    print_at('Opal house name',(0,0,2048,192),1,0,1.091,3.006,7.822,.692,1.21)
    bezel(0,1.096,3.006,7.87,.728,.076,.022,gold)
    for row in (2.596,3.413):
        for j in range(46):
            x=.176*(j-22.5)
            rod(bronze,(x,1.063,row),(x,1.092,row),.045,8)
            rod(amber if j%6 else ruby,(x,1.087,row),(x,1.127,row),.032,8)
    for s in (-1,1):
        for i in range(5):
            x,z=4.005*s,2.72+.144*i
            rod(gold,(x,1.064,z),(x,1.11,z),.05,8)
            rod(milk,(x,1.085,z),(x,1.131,z),.032,8)
    c.finish('02 • Opal house sign and sockets')

    # The distant room continues behind sashes at three depths. Sliding
    # rails, weather strips and kick plates break the glass reflections.
    print_at('Rear hall',(0,1024,2048,1024),2,0,-.578,1.313,4.85,2.45,1.05)
    for s in (-1,1):
        x=s*1.685
        box(ink,x,-.215,1.287,.13,.776,2.46)
        box(gold,x,.203,1.258,.112,.051,2.376)
        for i in (0,1):
            centre=s*(.391+.786*i)
            y=.166-i*.089
            bezel(centre,y,1.244,.788,2.303,.048,.055,bronze)
            bezel(centre,y+.019,1.244,.692,2.214,.03,.014,trim)
            box(nickel,centre,y+.018,.206,.715,.037,.181)
            box(ink,centre,y+.028,.993,.726,.041,.063)
            box(gold,centre,y+.039,1.016,.719,.031,.013)
            if i==0:
                for z in (.76,1.15):
                    rod(trim,(s*.098,y,z),(s*.098,y+.102,z),.019)
                rod(gold,(s*.098,y+.102,.72),(s*.098,y+.102,1.19),.018,10)
            else:
                print_at('Hours '+str(s),(1252,704,794,108),3,centre,y+.053,1.295,.617,.093,.34)
        print_at('Sliding '+str(s),(1252,824,794,188),3,s*.397,.203,1.483,.513,.121,.31)
    for z in (.104,2.39):
        box(ink,0,.112,z,3.295,.213,.054)
        box(gold,0,.226,z,3.29,.02,.025)
    box(bronze,0,.161,2.319,3.24,.125,.181)
    print_at('Welcome',(1252,600,794,92),3,0,.228,2.321,1.466,.16,.82)
    for x in (-1.08,1.08):
        box(seal,x,.236,2.33,.222,.12,.06,.018)
    c.finish('03 • Bronze sliding doors')

    # Forward displays, a pair of banks separated by the entry.
    for s in (-1,1):
        x=2.851*s
        box(ash,x,.054,.375,2.2,1.335,.592)
        for row in range(3):
            for j in range(9):
                box(rng.choice(tile),x+.242*(j-4),.722,.195+.168*row,.237,.024,.163)
        for z in (.11,.628,.661,2.43):
            box(gold,x,.741,z,2.204,.044,.022)
        box(oak,x,.025,.684,2.181,1.443,.046)
        box(bronze,x,.748,.687,2.188,.026,.043)
        box(bottle,x,-.413,1.43,2.184,.34,1.468)
        for col in range(3):
            dx=x+(col-1)*.694
            box(oak,dx,-.106,1.37,.671,.317,1.235,.024)
            bezel(dx,.075,1.378,.657,1.226,.072,.036,nickel)
            box(ink,dx,.087,1.503,.598,.052,.832)
            # The coloured pin bed is inset beneath two chromed rings.
            z=1.507
            rod(trim,(dx,.11,z),(dx,.154,z),.298,24)
            rod(lacquer,(dx,.135,z),(dx,.157,z),.277,24)
            print_at('Field '+str((s,col)),((col+s+3)%3*416,600,408,416),4,dx,.16,z,.538,.546,.71)
            # Small ruby windows above the two scoring chutes, and the
            # brass spindle of the centre wheel set just above the print.
            for sign in [-1,1]:
                sx=dx+.192*sign
                rod(cut,(sx,.158,z+.15),(sx,.167,z+.15),.024,10)
                rod(ruby,(sx,.164,z+.15),(sx,.177,z+.15),.017,10)
            rod(bronze,(dx,.158,z),(dx,.172,z),.017,10)
            rod(trim,(dx,.171,z),(dx,.178,z),.009,8)
            # Return channels either side of the pin bed.
            for sign in (-1,1):
                box(nickel,dx+.293*sign,.139,1.526,.015,.051,.769)
            for i in range(7):
                box(seal,dx+(i-3)*.054,.192,.908,.031,.006,.004)
            box(seal,dx,.118,1.025,.587,.08,.137)
            box(nickel,dx,.143,.95,.563,.092,.237)
            box(ash,dx,.173,.965,.313,.042,.058)
            box(trim,dx,.2,.957,.278,.018,.011)
            box(oak,dx,.161,.793,.594,.161,.105)
            for h in (.795,1.042):
                box(trim,dx+.019,.24,h,.367,.18,.025,.011)
                box(bronze,dx+.019,.331,h+.018,.367,.024,.047)
            rod(ink,(dx-.224,.17,.932),(dx-.224,.283,.932),.073,12)
            rod(ceramic,(dx-.224,.261,.932),(dx-.224,.329,.932),.061,12)
            box(bottle,dx,.08,1.961,.64,.117,.135)
            for k in range(5):
                box(amber if (k+col)%2 else ruby,dx+.112*(k-2),.149,1.96,.062,.023,.026)
        for i in (-1.5,-.5,.5,1.5):
            xx=x+i*.694
            box(bronze,xx,.717,1.377,.038,.112,1.343)
            box(trim,xx-.008,.777,1.377,.01,.009,1.333)
        box(nickel,x,.715,2.04,2.149,.118,.037)
        box(cut,x,.229,2.226,2.196,.162,.364)
        print_at('Opening '+str(s),(576,400,848,184) if s<0 else (1440,400,608,184),
                 3,x,.316,2.226,1.973,.311,.76)
        if s>0:
            box(gold,x-.547,.754,.403,.95,.052,.322,.025)
            print_at('Club',(0,400,560,184),3,x-.547,.785,.403,.91,.293,.24)
        c.finish('04 • Machine island '+str(s))
