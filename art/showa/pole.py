"""Concrete post, line fittings, local transformer and cable bundle, in metres.
Feed lines use the game's routed catenaries at ±0.6,0 / 8.62 and +0.18 / 6.9.
"""
from math import tau, sin, cos
from pathlib import Path
import runpy

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))['Workshop']
w = Workshop('電柱')
cement = w.paint('Rain on concrete', '938f85', .81, .06)
stone = w.paint('Cast shoe', '605e56', .91, .04)
sleeve = w.paint('Hard rubber', '252427', .51, .04)
amber = w.paint('Reflective wrap', 'e4ab3e', .36, .13, .31)
steel = w.paint('Galvanised bracket', '726a61', .46, .63)
oxide = w.paint('Red oxide', '78432a', .62, .27)
zinc = w.paint('Zinc strap', 'a39879', .34, .51)
can = w.paint('Grey enamel', '74807d', .41, .36)
fin = w.paint('Cooling fins', '485252', .38, .55)
pale = w.paint('Porcelain', 'cad5cb', .26, .06)
blue = w.paint('Street plate', '184468', .42, .19, .14)
ink = w.paint('Stencil', 'fff4cc', .52, .11, .22)
cable = w.paint('Cable sheath', '211f23', .53, .11)


def ring(x,z,r,n):
    return [(x+r*cos(tau*i/n),r*sin(tau*i/n),z) for i in range(n)]


def column(m,z,end,r,d=None,x=0,n=10):
    w.loft(m, [ring(x,z,r,n),ring(x,end,d or r,n)])


column(cement,-.1,9.345,.18,.092,n=12)
column(stone,-.14,.327,.222,.214)
column(steel,9.31,9.357,.104)
column(sleeve,.312,1.59,.196,.185,n=16)
for z in (.33,1.565):
    column(zinc,z,z+.033,.201,n=16)
# Follow the shaft round the back. Leave rubber showing between turns.
for row in range(3):
    for i in range(16):
        def at(j,h):
            t = j*tau/16
            r = .2-.004*row
            return (r*cos(t), r*sin(t), .53+row*.342+h+.121*sin(2*t))
        w.sheet(amber,[at(i,0),at(i+1,0),at(i+1,.161),at(i,.161)],at(i,0)[:2]+(0,))
for h in (1.94,2.39,3.5,4.47,5.1,5.56,6.33,6.89,7.62,8.38):
    column(steel,h,h+.057,.196-h*.0095)
# Two-sided inventory plate and enamel street block.
for s in (-1,1):
    w.box(blue,0,s*.17,2.181,.254,.045,.52,.014)
    w.box(ink,0,s*.194,2.307,.204,.008,.133)
    for i in (-1,0,1):
        w.box(blue,i*.052,s*.201,2.31,.024,.007,.072)
    for x in (-.073,.049):
        w.box(ink,x,s*.195,2.095,.019,.01,.17)
    for z in (2.022,2.095,2.17):
        w.box(ink,.05,s*.195,z,.089,.01,.018)
w.finish('01 • Spun concrete, enamel plate and reflective sleeve')

w.box(steel,0,0,8.395,1.668,.128,.135)
w.box(zinc,0,0,8.463,1.691,.16,.023)
for side in (-1,1):
    w.bar(steel,(0,0,7.638),(side*.673,0,8.34),.051)
    for i in range(6):
        h = 2.83 + i*.673 + .153*side
        w.rod(steel,(0,0,h),(.252*side,0,h+.013),.016,5)
for x in (-.6,0,.6):
    column(steel,8.47,8.65,.031,x=x,n=6)
    for h in (8.499,8.556,8.614):
        column(pale,h,h+.046,.092,.057,x,8)
    w.tube(cable,[(x-.09,.01,8.61),(x-.16,.06,8.72),(x,.11,8.82),
                  (x+.16,.07,8.71),(x+.074,0,8.5)],.018,5)
w.finish('02 • Line insulators and crossarm')

# The feed and return bends are part of the mesh, the long spans remain dynamic.
w.box(steel,.341,0,6.314,.745,.405,.102)
w.bar(oxide,(.07,0,5.934),(.554,0,6.284),.082)
column(can,6.376,7.366,.284,x=.463,n=14)
for i in range(14):
    t = i*tau/14
    x,y = .463+.263*cos(t),.263*sin(t)
    w.bar(fin,(x,y,6.883),(x+.078*cos(t),y+.078*sin(t),6.883),.039,.617)
for h,m in ((6.394,steel),(7.216,fin),(7.338,zinc)):
    column(m,h,h+.045,.307,x=.463,n=14)
column(can,7.38,7.432,.323,.283,.463,14)
for x in (.305,.617):
    for h in (7.43,7.48,7.53):
        column(pale,h,h+.05,.063,.037,x,7)
    d = -1 if x < .46 else 1
    w.tube(cable,[(x,0,7.566),(x+.066*d,.074,7.787),(x+.136*d,.098,7.982),
                  (x+.073*d,.136,8.144),(x,.15,8.3),(x,.104,8.412)],.022,6)
for z in (5.1,5.6,6.9):
    w.box(steel,0,0,z,.566,.093,.07)
    w.box(cable,.202,0,z,.11,.34,.144)
for yy in (-.13,.126):
    w.tube(cable,[(.178,yy,6.9),(.051,yy*1.76,6.142),(-.08,yy*1.72,5.6),
                  (-.276,yy,5.18),(-.28,yy,4.683),(-.07,yy,4.508),(.189,yy,4.748),(.22,yy,5.1)],.026,5)
w.finish('03 • Pot transformer and service loops')
