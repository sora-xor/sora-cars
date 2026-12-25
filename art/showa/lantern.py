"""Twin lanterns for the shopping street. Z=0 at road grade, metres."""
from math import pi, sin, cos
from pathlib import Path
import runpy

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))['Workshop']
w = Workshop('街路灯')
iron = w.paint('Blackened iron', '372d2a', .42, .47)
patina = w.paint('Verdigris', '39615b', .52, .49)
rim = w.paint('Worn edges', 'a57047', .31, .65)
inside = w.paint('Lit recess', '885038', .53, .25, .38)
basalt = w.paint('Basalt', '78716a', .86, .04)
glass = [w.paint('Milk glass %d' % i, colour, .37, .05, strength)
         for i, (colour, strength) in enumerate([('ffad5e', 1.52), ('ffdc95', 2.48), ('fff1cb', 3.22)])]
boss = w.paint('Enamel crest', '9c4520', .29, .28, .53)


def lathe(x, spec, n=12):
    for (z, r, m), (end, radius, _) in zip(spec, spec[1:]):
        w.loft(m, [[(x+d*cos(2*pi*i/n), d*sin(2*pi*i/n), h) for i in range(n)]
                   for h, d in ((z, r), (end, radius))], False)


def square(x, z, d):
    return [(x+s*d, t*d, z) for s,t in ((-1,-1),(1,-1),(1,1),(-1,1))]


w.box(basalt, 0, 0, .213, .375, .375, .48, .038)
lathe(0, [(.415,.178,iron),(.47,.178,rim),(.486,.175,iron),(.51,.148,iron),
          (.84,.123,patina),(.86,.132,iron),(.91,.132,rim),(.925,.107,iron),
          (.98,.097,iron),(3.52,.078,rim),(3.57,.083,iron),(4.12,.074,patina),
          (4.18,.113,iron),(4.245,.112,rim),(4.268,.128,patina),(4.38,.046,rim),
          (4.44,.003,iron)])
for s in (-1,1):
    w.box(patina, 0, s*.094, 1.38, .112, .025, .24)
    for z in (1.305,1.453):
        w.rod(rim,(0,s*.102,z),(0,s*.117,z),.014,6)
    w.bar(iron, (s*.066,0,3.14),(s*.402,0,3.591),.064)
    w.bar(rim, (s*.071,0,3.391),(s*.269,0,3.534),.043)
w.box(iron,0,0,3.564,1.36,.116,.09,.022)
w.box(patina,0,0,3.608,1.47,.14,.03)
w.finish('01 • Turned column and shoe')

# Four nested tapered panes per light. A brass border and the cut-out flower
# sit proud of the glass, so their silhouettes survive an oblique approach.
for s in (-1,1):
    x = s*.548
    w.box(iron,x,0,3.626,.426,.426,.083)
    w.box(rim,x,0,3.667,.435,.435,.016)
    levels = [(3.67,.187),(3.725,.194),(3.828,.206),(4.002,.227),(4.114,.24),(4.146,.244)]
    for i, (lo,hi) in enumerate(zip(levels,levels[1:])):
        w.loft(glass[min(i,4-i)], [square(x,*lo),square(x,*hi)], False)
    for z,d in ((3.732,.199),(4.076,.238)):
        w.box(inside,x,0,z,2*d,2*d,.012)
    for a in range(4):
        w.bar(iron,square(x,3.656,.19)[a],square(x,4.16,.244)[a],.036,.036)
        sn,cs = round(sin(a*pi/2)),round(cos(a*pi/2))
        def petal(u,v):
            depth = .221 + v*.12
            return (x+cs*depth-sn*u, sn*depth+cs*u, 3.908+v)
        for j in range(5):
            t = 2*pi*j/5
            points = [petal(cos(t)*u-sin(t)*v, sin(t)*u+cos(t)*v)
                      for u,v in ((.022,0),(.058,-.036),(.097,-.019),(.084,0),(.097,.019),(.058,.036))]
            w.sheet(boss,points,(cs,sn,0))
    w.finish('02 • Glass and cinquefoil ' + str(s))
    w.box(iron,x,0,4.152,.52,.52,.057)
    # Lifted corners on the seams of the shallow copper cap.
    rimloop = [(x+u*.323,v*.323,4.185 + (.035 if u*v else 0))
               for u,v in ((-1,-1),(0,-1),(1,-1),(1,0),(1,1),(0,1),(-1,1),(-1,0))]
    shoulder = [(x+(u-x)*.28,v*.28,4.299) for u,v,z in rimloop]
    w.loft(patina,[rimloop,shoulder])
    w.loft(rim,[[(a,b,h-.021) for a,b,h in rimloop],rimloop],False)
    for i in range(0,8,2):
        w.bar(patina,rimloop[i],shoulder[i],.021)
    lathe(x,[(4.293,.068,iron),(4.322,.071,rim),(4.353,.052,patina),(4.411,.008,rim)],8)
    w.finish('03 • Copper cap ' + str(s))
