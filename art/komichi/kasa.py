"""Eight-gore umbrella for the wet commute. Dimensions in mm in the hand frame."""
from math import cos, sin, tau
from pathlib import Path
import runpy

tools=runpy.run_path(str(Path(__file__).with_name('tailor.py')))
Cut,P,H=(tools[k] for k in ('Cut','point','H'))

# Projected radius, height, gap to the taut chord, pull at mid-gore.
# Ease the rolled hem upward between the extended tips.
GORES=[(534,1776,.068,24),(526,1789,.066,18),(493,1837,.058,1),
       (434,1895,.048,-7),(365,1934,.039,-9),(271,1971,.028,-6),
       (162,1993,.021,-4),(86,2002,.012,-2),(9,2006,0,0)]


def axis(h):
    return P(129.29-.114*(h-1168),h,204.08-.221*(h-1168))


def gore(s,r,h,inset=0,pull=0):
    a=s*tau/8
    t=4*(s%1)*(1-s%1)
    x=r*(1-inset*t)*sin(a)
    f=r*(1-inset*t)*cos(a)
    return axis(2006)+P(x,h-2006+.096*x+.166*f+t*pull,f)


def build(group,key):
    c=Cut(group,key,'洋傘 • Gores and stretchers')
    fabric=c.cloth('Taffeta',0xffffff,.34,24)
    enamel=c.cloth('Enamelled steel',0x3b3835,.32,35)
    nickel=c.cloth('Nickel',0x9c9b91,.23,35)
    resin=c.cloth('Amber crook',0x583329,.27,35)
    ferrule=c.cloth('Ferrule and rib caps',0xba8953,.30,35)
    black=c.cloth('Runner',0x252429,.41,35)
    for m in (ferrule,nickel,enamel):
        m.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value=.78
    # Split at each seam. Keep the fold hard enough to catch the sky from below.
    for k in range(8):
        prev=None
        for ring in GORES:
            row=[]
            for j in range(9):
                s=k+j/8
                row.append(c.v(gore(s,*ring),(s,ring[0]/534,0)))
            if prev: c.join(fabric,prev,row,False)
            prev=row
        rib=[gore(k,r,h-3.6) for r,h,_,_ in GORES]
        c.tube(enamel,rib,2.05,5)
        pivot=rib[5]
        runner=axis(1806)
        c.tube(nickel,[runner,pivot],1.85,5)
        c.tube(black,[pivot+(runner-pivot)*.057,pivot],3.55,6)
        c.tube(ferrule,[rib[0].lerp(rib[1],-.38),rib[0].lerp(rib[1],.65)],3.55,6)
    c.tube(nickel,[axis(1213),axis(2015)],4.85,10)

    def lathe(mat,profile):
        c.sweep(mat,[[axis(h)+P(r*sin(tau*i/12),0,r*cos(tau*i/12))
                     for i in range(12)] for h,r in profile])
    lathe(black,[(1762,7),(1766,11),(1793,10),(1798,17),(1812,17),(1815,8)])
    lathe(nickel,[(1800,17.7),(1804,17.7)])
    lathe(black,[(1982,7),(1990,17),(2005,21),(2010,19),(2017,7)])
    lathe(ferrule,[(2015,8),(2019,9),(2047,5),(2050,3)])
    # Anchor the handle to the very same line as the fingers of grip.py.
    bend=axis(1089)
    hook=[axis(1224),axis(1111)]
    for i in range(17):
        a=tau*i/32
        hook.append(bend+P(9*(1-cos(a)),-42*sin(a),42*(1-cos(a))))
    tip=hook[-1]
    c.tube(resin,hook+[tip+16*H],10,16)
    c.tube(ferrule,[tip+14*H,tip+20*H],10.8,16)
    lathe(ferrule,[(1218,11.1),(1220,11.6),(1226,11.6),(1229,10.5),(1233,6.8)])
    lathe(black,[(1232,7.1),(1236,6.9),(1238,5.4)])
    return c.finish()
