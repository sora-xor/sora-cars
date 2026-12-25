"""Three courses of overlapping san-gawara with rolled noses and tomoe end caps."""
from math import cos, sin, pi, tau
from pathlib import Path
import runpy
Workshop=runpy.run_path(str(Path(__file__).parent.parent/'roads/coachworks.py'))['Workshop']
w=Workshop('桟瓦')
b,r,p=w.box,w.rod,w.paint
tile=[p('Fired slate '+str(i),c,.31+i*.03,.17) for i,c in enumerate(['50535a','46494e','575b60','44484e'])]
for m in tile:m['tint']=True
edge=p('Glazed lip','767679',.29,.22)
soot=p('Soot and moss','212223',.69,.02)
stamp=p('Silver edge','898990',.43,.24)
batt=p('Sugi rafter','473227',.78,.02)
metal=p('Patinated copper','414542',.42,.59)
# Origin at the rolled eave. +Y points out over the street, negative Y up the roof.
for i in range(8):
    u=(i-3.5)*.30
    for k in range(3):
        y=-.24*k
        m=tile[(i*3+k*5+i//3)%4]
        profile=[(-.15,.02),(-.109,.009),(-.043,.004),(.044,.022),(.082,.067),(.108,.078),(.138,.055),(.15,.021)]
        # Top of each course is slightly canted up under its neighbour.
        for j,((a,z),(c,t)) in enumerate(zip(profile,profile[1:])):
            w.sheet(m,[(u+a,y+.03,z+.024),(u+c,y+.03,t+.024),(u+c,y-.225,t),(u+a,y-.225,z)],(0,0,1))
            w.sheet(m if j!=3 else edge,[(u+a,y+.03,z+.024),(u+c,y+.03,t+.024),(u+c,y+.03,t+.001),(u+a,y+.03,z+.001)],(0,1,0))
    b(batt,u,-.26,-.073,.064,.58,.125)
    b(soot,u,.025,-.064,.068,.022,.103)
    u+=.103
    r(tile[i%4],(u,-.03,.037),(u,.06,.037),.063,12)
    r(soot,(u,.06,.037),(u,.065,.037),.054,12)
    r(edge,(u,.065,.037),(u,.07,.037),.048,12)
    r(tile[1],(u,.07,.037),(u,.074,.037),.042,12)
    for j in range(3):
        a=tau*j/3
        x=u+.022*cos(a); z=.037+.022*sin(a)
        r(stamp,(x,.074,z),(x,.079,z),.011,5)
        w.sheet(stamp,[(x-.013*sin(a),.077,z+.013*cos(a)),(u+.012*cos(a+1.25),.078,.037+.012*sin(a+1.25)),(x+.012*sin(a),.077,z-.012*cos(a))],(0,1,0))
w.finish('01 • Clay courses, soffit blocks and three-comma stamps')
b(soot,0,-.014,-.023,2.4,.068,.087)
b(metal,0,.081,-.137,2.4,.136,.063)
b(soot,0,.081,-.104,2.4,.119,.005)
r(metal,(-1.2,.15,-.103),(1.2,.15,-.103),.012,6)
for i in range(4):
    x=(i-1.5)*.6
    w.bar(metal,(x,-.105,-.081),(x,.125,-.18),.024,.019)
    b(edge,x,.149,-.137,.018,.019,.064)
w.finish('02 • Box gutter, rolled hem and straps')
