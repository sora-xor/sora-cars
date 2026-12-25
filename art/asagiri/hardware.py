"""Route plates and the light distribution poles between transformer towers.
All dimensions are metres. The driver looks towards -Y in Blender.
"""
from math import cos, sin, tau
from pathlib import Path
import runpy

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))['Workshop']


def tube(w, mat, x, y, profile, n=12, caps=True):
    w.loft(mat, [[(x+r*cos(i*tau/n), y+r*sin(i*tau/n), z) for i in range(n)]
                 for z, r in profile], caps=caps)


def gantry():
    w = Workshop('朝霧 · Route guide')
    box, rod, bar = w.box, w.rod, w.bar
    steel = w.paint('Grey galvanising','767c82',.46,.54)
    zinc = w.paint('Worn edges','b5b6ad',.31,.62)
    enamel = w.paint('Enamel','e1dfcf',.44,.28)
    dark = w.paint('Seams','333239',.59,.4)
    backing = w.paint('Extruded aluminium','959c9d',.51,.51)
    oxide = w.paint('Oxide','884727',.74,.24)
    shoe = w.paint('Concrete','898477',.82,.02)
    rubber = w.paint('Gaskets','202127',.63,.03)
    wire = w.paint('Conduit','484844',.42,.18)
    glass = w.paint('Prismatic diffuser','abb4ae',.26,.12,.38)
    lamp = w.paint('Fluorescent','e4f1ff',.27,.06,3.1)
    blue = w.paint('Baked cobalt','214c8b',.39,.23)
    # The plinth straddles the heel of the post. Bolt heads, grout bed,
    # access hatch and a set of oxide-coloured washers at the shoe.
    tube(w,shoe,0,0,[(-.31,.33),(.21,.33),(.245,.29)],16)
    tube(w,steel,0,0,[(.24,.292),(.285,.292),(.29,.203),(.61,.19),(.69,.15),(7.48,.107)],16)
    for i in range(8):
        c,s = cos(tau*i/8),sin(tau*i/8)
        rod(oxide,(.245*c,.245*s,.282),(.245*c,.245*s,.298),.034)
        rod(zinc,(.245*c,.245*s,.297),(.245*c,.245*s,.344),.022,6)
        bar(steel,(.245*c,.245*s,.31),(.172*c,.172*s,.51),.022,.042)
    for h in (.63,.72,1.55,2.39,3.84,7.33,7.465):
        r = .161-.006*h if h>.7 else .196
        tube(w,zinc,0,0,[(h,r+.011),(h+.034,r+.011)])
    for h,r in [(7.497,.124),(7.518,.116)]:
        tube(w,dark if h<7.5 else zinc,0,0,[(h-.024,r),(h,r)])
    box(dark,0,.128,1.129,.187,.061,.544,.018,2)
    box(steel,0,.16,1.129,.167,.029,.497,.008)
    for z in (.932,1.331):
        rod(zinc,(0,.16,z),(0,.181,z),.018,6)
    for y in (-.143,.143):
        box(blue,0,y,2.04,.217,.052,.391,.022,2)
        for j in range(3):
            box(enamel,.016,y*1.21,1.921+j*.117,.127-.022*j,.012,.036)
    w.finish('01 • Footing, hatch and tapered mast')

    # Circular hollow sections with bolted saddle clamps and diagonal
    # bracing. The rear channels and their U bolts are visible from behind.
    for z in (5.29,6.91):
        tube(w,steel,0,0,[(z-.166,.158),(z+.166,.158)])
        for h in (z-.15,z+.119):
            tube(w,zinc,0,0,[(h,.172),(h+.031,.172)])
        rod(steel,(.06,0,z),(5.24,0,z),.092,12)
        for x in (.204,.395,2.52,5.22):
            rod(zinc,(x-.018,0,z),(x+.018,0,z),.112,12)
        for x in (.262,2.559):
            rod(steel,(x-.016,0,z),(x+.016,0,z),.164,10)
            for i in range(6):
                angle=i*tau/6
                y,h=.133*sin(angle),z+.133*cos(angle)
                rod(dark,(x-.032,y,h),(x+.032,y,h),.021,6)
    rod(steel,(.103,0,4.72),(1.72,0,5.27),.063,10)
    rod(steel,(.127,0,5.47),(1.665,0,6.91),.052,8)
    rod(steel,(.127,0,6.77),(1.665,0,5.29),.052,8)
    for x in (.804,1.998,3.842,5.056):
        box(steel,x,.186,6.092,.116,.12,2.316)
        box(zinc,x,.131,6.092,.174,.02,2.316)
        for z in (5.29,6.91):
            box(dark,x,-.128,z,.264,.04,.214)
            for s in (-1,1):
                for level in (z-.065,z+.065):
                    rod(zinc,(x+s*.102,-.182,level),(x+s*.102,.187,level),.018,6)
    w.finish('02 • Tube steel, saddle clamps and tension braces')

    # The game draws the destination lettering on a separate existing
    # atlas batch at Y=.432. Keep the retaining strips outside that print.
    box(dark,2.93,.288,6.10,4.862,.077,2.462)
    for j in range(6):
        z=5.10+.4*j
        box(backing,2.93,.362,z,4.808,.081,.395)
        box(zinc,2.93,.239,z-.17,4.811,.063,.043)
    for x in (.531,5.329):
        box(zinc,x,.372,6.1,.066,.194,2.452)
        box(blue,x,.462,6.1,.052,.029,2.44)
    for z in (4.896,7.304):
        box(backing,2.93,.36,z,4.865,.223,.061)
        box(zinc,2.93,.479,z,4.871,.035,.038)
    for i in range(9):
        for z in (4.898,7.302):
            x=.62+.578*i
            rod(steel,(x,.48,z),(x,.509,z),.013,6)
    w.finish('03 • Extruded panels, folded edge and seams')

    # Each double fluorescent trough projects ahead of the sign. Diffusers,
    # hoods, conduit loops, end caps, pivots and cleats are separate surfaces.
    for x in (1.811,4.049):
        for s in (-1,1):
            u=x+.439*s
            bar(steel,(u,.172,7.25),(u,.172,7.51),.059)
            bar(steel,(u,.172,7.51),(u,1.014,7.44),.055)
            bar(zinc,(u,.505,7.47),(u,.166,7.325),.03)
            box(zinc,u,.975,7.416,.123,.098,.116)
        box(steel,x,1.01,7.398,1.303,.24,.14,.035,2)
        box(dark,x,1.096,7.337,1.291,.071,.088)
        box(glass,x,.971,7.307,1.218,.177,.058,.023)
        for y in (.924,1.009):
            rod(lamp,(x-.578,y,7.28),(x+.578,y,7.28),.022,7)
        for s in (-1,1):
            box(enamel,x+.643*s,1.004,7.373,.046,.25,.171,.013)
            for dx in (.189,.246,.303):
                box(rubber,x+dx*s,1.134,7.397,.029,.01,.047)
        w.tube(wire,[(x-.496,.239,6.934),(x-.501,.124,7.246),(x-.52,.073,7.489),
                     (x-.48,.252,7.56),(x-.482,.81,7.474),(x-.476,.97,7.407)],.016)
    w.tube(wire,[(0,.123,1.21),(-.159,-.081,1.44),(-.159,-.095,6.486),
                 (.094,-.129,6.837),(.563,-.112,6.841),(4.48,-.12,6.842)],.024)
    w.finish('04 • Floodlights and junctions')


def linepost():
    # This lighter pole carries the same four wire anchors as the transformer
    # poles. The downlead, joint box and climbing irons vary the silhouette.
    w = Workshop('朝霧 · Distribution')
    stone=w.paint('Spun concrete','8b867c',.81,.05)
    base=w.paint('Weathered foot','58544c',.85,.02)
    iron=w.paint('Cold rolled steel','48494b',.49,.54)
    zinc=w.paint('Zinc strip','aba592',.41,.48)
    rubber=w.paint('Cable','242328',.59,.09)
    jade=w.paint('Green porcelain','b5ccc6',.27,.1)
    blue=w.paint('Number tag','235775',.38,.26)
    gold=w.paint('Yellow sleeve','df9c34',.47,.1,.14)
    ivory=w.paint('Parcel strip','f7edd5',.4,.08)
    tube(w,stone,0,0,[(-.19,.174),(9.35,.09)],10)
    tube(w,base,0,0,[(-.18,.208),(.237,.198),(.289,.176)],10)
    tube(w,rubber,0,0,[(.266,.184),(1.48,.175)],10)
    for h in (.29,1.444,2.14,2.53,3.84,5.31,6.94,7.74,8.41,9.318):
        radius=.198-.011*h
        tube(w,zinc,0,0,[(h,radius),(h+.051,radius)],10,False)
    for s in (-1,1):
        w.box(blue,0,s*.152,2.33,.219,.059,.413)
        for j in range(3):
            w.box(ivory,.014,s*.185,2.202+.116*j,.141-.02*j,.012,.042)
        for i in range(5):
            a=(i+(.5 if s>0 else 0))*tau/5
            b=a+tau/10
            for h in (.46,.85):
                def p(t,z):
                    return (.19*cos(t),.19*sin(t),z+.154*sin(2*t))
                w.sheet(gold,[p(a,h),p(b,h),p(b,h+.191),p(a,h+.191)],p(a,0)[:2]+(0,))
    w.finish('01 • Cast post, address tags and rubber wrap')
    w.bar(iron,(-.83,0,8.347),(.83,0,8.347),.133,.116)
    w.box(zinc,0,0,8.412,1.69,.162,.027)
    for s in (-1,1):
        w.bar(iron,(0,0,7.75),(.702*s,0,8.333),.05)
        for i in range(4):
            h=3.526+i*.721+s*.179
            w.bar(iron,(.093*s,0,h),(.274*s,0,h+.017),.032)
    for x in (-.6,0,.6):
        tube(w,jade,x,0,[(8.412,.051),(8.518,.092),(8.55,.042),(8.592,.09),(8.643,.044)],7)
        w.bar(iron,(x,0,8.623),(x,0,8.712),.04)
    w.box(iron,.145,0,6.875,.431,.158,.082)
    w.box(rubber,.19,-.045,6.495,.189,.195,.563,.034)
    w.box(iron,.191,-.045,6.566,.213,.22,.057)
    w.tube(rubber,[(.204,0,6.241),(.424,.04,6.028),(.579,.046,6.24),(.483,.043,6.754),(.18,.04,6.91)],.023,5)
    w.tube(rubber,[(.166,.052,6.211),(.171,.088,5.994),(.144,.097,5.853),(.128,.108,1.41)],.021,5)
    w.finish('02 • Yoke, pole steps, porcelain and cable joint')
