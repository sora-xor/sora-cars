"""SORA TV, 1986. Hull longitudinal axis X, nose at +31 m, Z up."""
from pathlib import Path
from math import cos, sin, tau, pi, sqrt
import runpy
import bpy

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1]/'roads/coachworks.py'))['Workshop']


def radius(x):
    t = (x-5)/(26 if x>5 else 36)
    return 7.64 * max(0.,1.-t*t) ** (.488 if t>0 else .71)


def hull_point(x,a,p=.0):
    r = radius(x) + p
    return x, r*cos(a), r*sin(a)


def make():
    w = Workshop('中継')
    paint, rod, box, bar = w.paint, w.rod, w.box, w.bar
    cloth = paint('Lacquered cloth','eee6ce',.74,.018)
    cloth['tint']=True
    cerise = paint('Tail red','ca2d28',.39,.091)
    rudder = paint('Movable planes','a31c26',.45,.065)
    stripe = paint('Cream pinstripe','ebc999',.49,.054)
    iron = paint('Cable','423d42',.51,.51)
    nickel = paint('Brushed duralumin','aeb0b1',.33,.61)
    band = paint('Reinforcement','807671',.48,.19)
    white = paint('Fibreglass','d3cdbb',.4,.11)
    edge = paint('Nose trim','c9a67c',.32,.48)
    engine = paint('Nacelle','655459',.34,.33)
    tyre = paint('Rubber','171722',.85,.03)
    frame = paint('Charcoal','272430',.34,.26)
    blue = paint('Blue plexiglass','44516c',.16,.58)
    lamp = paint('Working light','ffd898',.21,.14,2.28)
    glass = paint('Cabin window','eba24f',.27,.14,1.4)
    strobe = paint('Beacon','ff2013',.3,.14,6)
    flash = paint('Strobe','fff0ce',.2,.09,9)
    screw = paint('Propeller','322730',.45,.11)
    tip = paint('Blade tip','ffb22d',.43,.06)
    screw['dye'] = tip['dye'] = True

    def cylinder(m,x,y,z,profile,n=12):
        w.loft(m,[[(x+u,y+r*cos(i*tau/n),z+r*sin(i*tau/n)) for i in range(n)] for u,r in profile])

    # Welded panels with a slight scallop between tapes. The fan at each end
    # of the envelope closes against a metal cone. Avoid a stack of pole vertices.
    sections = [-31*cos(pi*i/36) for i in range(1,36)]
    w.loft(cloth,[[hull_point(x,tau*k/64, -.021 if k%4==0 else 0.) for k in range(64)]
                 for x in sections])
    w.finish('01 • Envelope')
    hull = bpy.context.collection.objects[-1]
    for face in hull.data.polygons:
        face.use_smooth=True
    cylinder(band,0,0,0,[(-31.46,.2),(-30.8,.46),(-30.22,radius(-30.22)+.029)],20)
    cylinder(iron,0,0,0,[(30.54,radius(30.54)+.03),(31.03,.622),(31.277,.361)],24)
    cylinder(nickel,0,0,0,[(31.261,.283),(31.671,.201),(31.7,.143)],12)
    for x,mat,size in [(29.81,edge,.088),(-27.91,band,.167),(-21.2,cerise,.41)]:
        w.loft(mat,[[hull_point(u,k*tau/40,.067) for k in range(40)] for u in (x-size,x+size)],False)
    for j in range(12):
        theta=j*tau/12
        points=[hull_point(x,theta,.029) for x in (27.6,28.35,29.28,29.86,30.54)]
        w.tube(band,points,.048,4)
        rod(edge,points[0],points[1],.089,6)
    w.finish('02 • Mooring fittings')

    # Four tapered foils, a clearance gap at the hinge line and two
    # separate trim bands. The bracing wires stop at the forward spar.
    for j in range(4):
        t=tau*j/4
        def point(x,r,d=0):
            return (x,r*cos(t)-d*sin(t),r*sin(t)+d*cos(t))
        def plane(mat,corners):
            for side in (-1,1):
                w.sheet(mat,[point(x,r,side*d) for x,r,d in corners],(0,-side*sin(t),side*cos(t)))
            for a,b in zip(corners,corners[1:]+corners[:1]):
                x,r,d=a
                u,s,c=b
                w.sheet(mat,[point(x,r,d),point(x,r,-d),point(u,s,-c),point(u,s,c)],
                        (s-r,(x-u)*cos(t),(x-u)*sin(t)))
        # Windward leading edge follows the envelope well aft of the print.
        plane(cerise,[(-27.2,1.48,.32),(-19.07,3.69,.29),(-24.82,10.03,.118),(-28.2,10.34,.11)])
        plane(rudder,[(-30.45,1.17,.065),(-27.36,1.64,.283),(-28.33,10.337,.108),(-30.67,10.28,.045)])
        for s in (-1,1):
            for h in (7.68,8.1):
                w.sheet(stripe,[point(x,r,s*d) for x,r,d in
                         ((-26.27,h,.272),(-22.88-.91*(h-7.68),h,.272),
                          (-23.08-.91*(h-7.68),h+.206,.268),(-26.29,h+.206,.268))],
                        (0,-s*sin(t),s*cos(t)))
            rod(iron,point(-25.25,9.33,s*.125),hull_point(-16.15,t+s*.54),.035,4)
        for r in (3.3,5.8,8.94):
            x=-27.31-(r-1.5)*.12
            rod(iron,point(x,r),point(x,r+.186),.314 if r<5 else .212,6)
        if j == 1:
            rod(frame,point(-27.34,10.27),point(-27.34,10.57),.359,10)
            rod(strobe,point(-27.34,10.553),point(-27.34,11.09),.302,10)
        if j == 0:
            rod(flash,point(-30.57,9.32),point(-30.91,9.32),.277,8)
    w.finish('03 • Rudders and elevators')

    # Lower fairing, belt, five separately framed cabin windows per side.
    def car(m,zs):
        w.loft(m,[[(x,y,z) for x,y in w.rect(1.35+off,0,width,depth,r,3)]
                  for z,width,depth,r,off in zs])
    car(frame,[(-10.32,8.5,2.26,.89,.15),(-9.68,11.41,3.16,1.081,0),
               (-9.27,11.73,3.38,1.12,.03),(-7.63,11.83,3.26,1.17,-.076)])
    car(white,[(-10.04,10.35,2.83,.967,.06),(-9.563,11.675,3.274,1.033,.07),(-9.211,11.851,3.42,1.12,.059)])
    car(cerise,[(-9.63,11.647,3.29,1.03,.07),(-9.384,11.81,3.41,1.12,.068)])
    car(iron,[(-7.91,12.282,3.58,1.14,0),(-7.416,14.78,3.21,1.12,-.463),(-6.71,16.33,3.01,1.17,-.75)])
    for side in (-1,1):
        for i in range(5):
            x=-2.673+1.829*i
            box(nickel,x,side*1.681,-8.56,1.648,.049,1.143)
            box(blue if i==1 else glass if i in (0,3) else lamp,x,side*1.719,-8.56,1.514,.042,.984)
            box(iron,x,side*1.75,-8.537,.068,.044,1.081)
        for x in (-4.54,-1.2,6.72):
            a=(x,1.112*side,-7.45)
            b=hull_point(x-2.03,-pi/2+side*.674)
            rod(iron,a,b,.061,5)
            rod(nickel,b,hull_point(x-1.04,-pi/2+side*.671,.04),.13,6)
        for off in (.0,.35):
            bar(edge,(-2.7,1.18*side,-10.1-off),(5.07,1.18*side,-10.1-off),.076)
        w.sheet(blue,[(6.036,1.561*side,-9.07),(7.329,.17*side,-9.071),
                      (7.217,.17*side,-8.021),(6.036,1.565*side,-8.021)],(1,side,0))
    rod(iron,(1.41,0,-10.12),(1.41,0,-11.29),.568,10)
    cylinder(frame,1.54,0,-11.189,[(-.829,.33),(-.392,.813),(.467,.759),(1.07,.54)])
    cylinder(blue,2.585,0,-11.19,[(0,.491),(.071,.494),(.154,.265)])
    rod(iron,(4.37,0,-10.21),(4.61,0,-11.612),.084,6)
    rod(strobe,(-1.525,0,-10.23),(-1.525,0,-10.668),.264,8)
    w.finish('04 • Broadcast car and camera')
    for side in (-1,1):
        y,z=side*3.24,-8.66
        for x in (-4.377,-2.8):
            bar(iron,(x,side*1.35,-7.25),(x,y,z),.206)
            bar(nickel,(x,side*1.35,-9.55),(x,y,z),.155)
        cylinder(engine,0,y,z,[(-6.38,.465),(-5.815,.778),(-2.769,.849),(-2.24,.603),(-2.116,.32)],14)
        for x in (-5.79,-3.11,-2.869):
            cylinder(nickel,0,y,z,[(x,.865),(x+.11,.865)],12)
        for x in (-4.86,-4.51,-4.16,-3.81):
            box(frame,x,y+.781*side,z,.185,.097,.564)
        cylinder(frame,0,y,z,[(-7.255,.123),(-6.961,.37),(-6.33,.32)],10)
        for blade in range(3):
            a=blade*tau/3+side*.29
            def blade_at(r,offset):
                return (-6.753, y+r*cos(a)-offset*sin(a), z+r*sin(a)+offset*cos(a))
            bar(screw,blade_at(.18,0),blade_at(1.944,.128),.282,.119)
            bar(tip,blade_at(1.944,.128),blade_at(2.24,.135),.254,.102)
    w.finish('05 • Engines')
