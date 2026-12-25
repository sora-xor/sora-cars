"""Akatsuki. Local road frame, X to driver left, +Y faces traffic, Z up.
The bridge deck and the two flights of stairs are fitted by the game."""
from math import cos, sin, pi, tau
from pathlib import Path
import runpy

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))['Workshop']
CENTRE = 2.19
SIGNAL = 5.57
LIGHT = 6.49


def assembly():
    w = Workshop('Akatsuki')
    paint, box, rod, bar, tube = w.paint, w.box, w.rod, w.bar, w.tube
    steel = paint('Marine primer','48777c',.42,.37)
    lip = paint('Sun bleached enamel','92bab6',.42,.28)
    deep = paint('Recesses','283941',.56,.3)
    nickel = paint('Fasteners','bdbdb0',.28,.73)
    alloy = paint('Spun aluminium','919991',.34,.66)
    cable = paint('Rubber','201f20',.69,.04)
    black = paint('Baffles','171a1c',.7,.08)
    cold = paint('Opal glass','e0f5ff',.19,.1,3.2)
    warm = paint('Old ballast','ffe6b2',.17,.07,4.75)
    mask = paint('Back plate','193b65',.52,.16)
    scar = paint('Rust','845239',.76,.07)
    fresh = paint('Repainted patches','628789',.57,.2)
    # Vertical boxes with a radius on the four visible corners.
    def cabinet(mat,x,y,z,a,d,h,r):
        outline = w.rect(x,z,a,h,r,3)
        w.loft(mat,[[(u, v, t) for u,t in outline] for v in (y+d/2,y-d/2)])

    def bolt(x,y,z,r=.022):
        rod(nickel,(x,y,z),(x,y+.024,z),r,6)

    # Sign frames and the drip noses over the approach side. Leave the
    # actual lettering open for the sign painter's per-route atlas.
    for s in (-1,1):
        x=s*CENTRE
        cabinet(deep,x,1.491,5.807,4.363,.205,1.365,.073)
        cabinet(nickel,x,1.593,5.807,4.331,.046,1.329,.064)
        cabinet(mask,x,1.619,5.807,4.266,.035,1.268,.045)
        for dx in (-1.99,-1.43,-.33,.33,1.43,1.99):
            box(steel,x+dx,1.34,5.848,.088,.112,1.16)
            box(alloy,x+dx,1.369,5.714,.181,.051,.072)
        for dz in (-.572,.572):
            for dx in (-2.104,2.104):
                bolt(x+dx,1.635,5.807+dz,.018)
        for h in (5.137,6.478):
            box(lip,x,1.573,h,4.295,.185,.035)
        # Down-facing fluorescent battens on six projecting cleats.
        for dx in (-1.92,-.18,.18,1.92):
            bar(alloy,(x+dx,1.41,6.487),(x+dx,1.947,6.668),.051,.04)
            bar(steel,(x+dx,1.50,6.484),(x+dx,1.968,6.575),.04,.028)
        for dx in (-1.046,1.046):
            a=x+dx
            box(steel,a,1.931,6.659,1.909,.244,.092,.031,2)
            box(deep,a,1.938,6.601,1.852,.235,.045)
            box(cold,a,1.94,6.563,1.748,.15,.043)
            for m in (-1,1):
                box(nickel,a+.863*m,1.934,6.582,.034,.214,.094)
        for z in (5.42,6.05):
            box(alloy,x,1.386,z,4.273,.091,.073)
    w.finish('01 • Drip edges, guide frames and battens')

    # Hollow pressed shells, lipped semicircular shades, ribbed glass and
    # the incandescent optic. The left aperture in road view is green.
    body=paint('Pale signal enamel','b2bbb0',.41,.36)
    rim=paint('Bakelite','303438',.47,.19)
    optics=[
        [paint('Green outer','16877d',.26,.11,1.38),paint('Green inner','26ebb2',.21,.08,3.7),paint('Green hotspot','8affd7',.16,.07,6.1)],
        [paint('Amber rim','442a19',.26,.2),paint('Amber prism','996235',.28,.22),paint('Amber core','512c16',.26,.23)],
        [paint('Red rim','370f16',.24,.15),paint('Red prism','8c2722',.25,.17),paint('Red core','5e1315',.22,.15)]
    ]
    def arc(cx,y,z,r,start=0,end=tau,n=20):
        return [(cx+r*cos(a), y, z+r*sin(a)) for a in [start+(end-start)*i/n for i in range(n+1)]]
    for side in (-1,1):
        centre=side*SIGNAL
        z=5.88
        for h in (5.302,6.392):
            box(steel,centre,1.392,h,1.771,.136,.093)
            box(lip,centre,1.461,h+.047,1.766,.033,.042)
        for s in (-1,1):
            u=centre+s*.581
            box(steel,u,1.399,5.846,.076,.178,1.149)
            box(deep,u,1.61,z,.131,.344,.162)
            for h in (5.3,6.391):
                bolt(u,1.475,h,.033)
            box(nickel,u,1.499,z+.27,.114,.04,.072)
        cabinet(deep,centre,1.705,z,1.549,.189,.573,.096)
        cabinet(body,centre,1.792,z,1.552,.111,.564,.083)
        for i,x in enumerate([centre+.487,centre,centre-.487]):
            cabinet(alloy,x,1.867,z,.472,.059,.512,.047)
            cabinet(body,x,1.902,z,.449,.037,.487,.038)
            for r,y,mat,d in [(.208,1.91,rim,.049),(.185,1.952,alloy,.024),(.172,1.968,cable,.02)]:
                rod(mat,(x,y,z),(x,y+d,z),r,20)
            for j,(r0,r1,d0,d1) in enumerate([(.161,.135,1.989,2.007),(.135,.081,2.007,2.021),(.081,.031,2.021,2.026)]):
                outer=arc(x,d0,z,r0)
                inner=arc(x,d1,z,r1)
                for k in range(20):
                    w.sheet(optics[i][j],[outer[k],outer[k+1],inner[k+1],inner[k]],(0,1,0))
            rod(optics[i][-1],(x,2.023,z),(x,2.026,z),.031,20)
            # Dome hoods have a turned lip and a short skirt either side.
            rear=arc(x,1.96,z,.19,-.23,pi+.23,12)
            front=[(a,2.059+.264*(c-z)/.19,c) for a,b,c in rear]
            for j in range(len(rear)-1):
                edge=[rear[j],front[j],front[j+1],rear[j+1]]
                n=(rear[j][0]-x,0,rear[j][2]-z)
                w.sheet(body,edge,n)
                w.sheet(black,[(x+(a-x)*.973,b,z+(c-z)*.973) for a,b,c in edge],(-n[0],0,-n[2]))
            tube(alloy,front,.009,4)
            for h in (-.19,.19):
                bolt(x-.197,1.919,z+h,.014)
                box(nickel,x+.211,1.922,z+h,.027,.045,.064)
        tube(cable,[(centre-.64,1.616,z),(centre-.71,1.512,5.53),(centre-.66,1.41,5.39),(centre-.28,1.365,5.337)],.023)
    w.finish('02 • Incandescent traffic signals')

    # Raised fittings light the walkway. Their heads face across the
    # deck, clear of both stair landings at the narrowest supported span.
    for side in (-1,1):
        x=side*LIGHT
        box(steel,x,1.412,5.798,.264,.201,1.31)
        for dz in (5.269,5.543,6.395):
            box(lip,x,1.484,dz,.312,.156,.085)
            for dx in (-.121,.121):
                bolt(x+dx,1.556,dz)
        for r,z0,z1,mat in [(.119,6.39,6.828,deep),(.139,6.438,6.54,alloy),
                            (.083,6.77,8.784,steel),(.112,6.771,6.86,lip),
                            (.092,7.36,7.427,alloy),(.093,8.43,8.52,alloy)]:
            rod(mat,(x,1.405,z0),(x,1.405,z1),r,12)
        tube(steel,[(x,1.405,8.75),(x,1.405,8.846),(x,1.32,8.947),(x,1.12,9.015),(x,.671,9.015)],.068,10)
        bar(alloy,(x,1.4,8.566),(x,.883,9.005),.047,.04)
        # Spun metal crown and opal diffuser.
        def crown(levels,mat):
            w.loft(mat,[[(x+r*cos(a),.455+1.42*r*sin(a),h) for a in (i*tau/16 for i in range(16))] for h,r in levels])
        crown([(8.84,.282),(8.88,.293),(8.994,.218),(9.054,.12)],alloy)
        crown([(8.788,.278),(8.84,.292)],deep)
        crown([(8.68,.089),(8.714,.175),(8.759,.245),(8.795,.26)],warm)
        for y in (.186,.715):
            box(alloy,x,y,8.812,.052,.036,.113)
    w.finish('03 • Walkway lanterns')

    # Under-deck services, conduit clamps, alternating splice plates and
    # chipped flange ends. Nothing projects below the existing soffit.
    for v,z,r,mat in [(1.419,5.223,.042,steel),(1.408,5.366,.033,alloy),
                      (-1.4,5.267,.041,deep),(-1.407,5.384,.032,alloy)]:
        rod(mat,(-6.692,v,z),(6.692,v,z),r)
    for i in range(-5,6):
        x=i*1.31
        for s in (-1,1):
            y=1.416*s
            box(steel,x,y,5.317,.142,.137,.416)
            box(lip,x,y+s*.081,5.317,.118,.035,.38)
            for z in (5.183,5.442):
                bolt(x,y+.103*s,z)
        for dz in (-.953,.953):
            bar(deep,(x-.35,dz,5.305),(x+.35,dz,5.305),.045,.05)
    for i in (-3,-1,1,3):
        x=i*1.62
        box(steel,x,0,5.273,1.356,.439,.193,.043,2)
        box(nickel,x,0,5.173,1.3,.38,.038)
        box(cold,x,0,5.142,1.22,.30,.049)
        for u in (-.57,.57):
            box(alloy,x+u,0,5.164,.033,.378,.107)
        tube(cable,[(x,0,5.282),(x,.687,5.275),(x,1.128,5.357)],.027)
    for s in (-1,1):
        for i in range(14):
            x=s*(4.486+.123*i)
            box(scar if i%5==1 else fresh,x,1.306,5.125,.042+.019*(i%4),.015,.024)
    w.finish('04 • Underpass fluorescents and cable trays')
