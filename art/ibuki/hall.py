"""Sakuragichō, 1986. Model the surrounds for the game's working clock hall.
Use local game coordinates (X left across the facade, Y up, Z into the lot).
"""
from math import pi, tau, sin, cos
from pathlib import Path
import runpy

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))['Workshop']


def pt(x, y, z):
    return x, -z, y


def model():
    w = Workshop('桜木町駅')
    paint = w.paint
    ash = paint('Bush hammered granite', '867670', .86, .02)
    gilt = paint('Warm brass', 'c9a161', .31, .68)
    bronze = paint('Weathered bronze', '5c483a', .52, .52)
    frame = paint('Bronze sash', '372d31', .4, .45)
    sill = paint('Dripstone', 'c7ae85', .67, .06)
    sand = paint('Oatmeal stucco', 'b69a7e', .84, .01)
    lintel = paint('Cream precast', 'e4cfa9', .77, .03)
    oxide = paint('Painted copper', '455453', .55, .29)
    dark = paint('Underside', '24212c', .72, .13)
    cream = paint('Enamel trim', 'e3c089', .38, .31)
    tile = paint('Copper flashing', '647270', .46, .37)
    iron = paint('Cast iron', '3b3032', .57, .44)
    bulb = paint('Opal globe', 'ffdc99', .32, .08, 3.38)
    strip = paint('Tube light', 'fff1cc', .25, .07, 2.63)
    wash = paint('Brass reveal', 'f89b45', .44, .29, .64)
    panes = [paint('Amber glass '+str(i), h, .19, .23, v)
             for i,(h,v) in enumerate([('eead65',.73),('e3a56a',.48),('ffe2a1',1.04),('e1b57c',.32),('d4874c',.52)])]
    blue = paint('Dark blue glass', '344051', .17, .37)
    scarlet = paint('Signal red', 'b73824', .35, .22)
    route = paint('Railway blue', '186895', .38, .25)

    def box(m, x,y,z, a,b,c):
        w.box(m, *pt(x,y,z), a,c,b)
    def rod(m, a, b, r, n=8):
        w.rod(m,pt(*a),pt(*b),r,n)
    def bar(m, a, b, width, depth=None):
        w.bar(m,pt(*a),pt(*b),width,depth)
    def face(m, points, n=(0,0,-1)):
        w.sheet(m,[pt(*p) for p in points],pt(*n))
    def pane(m, x,y,z, a,b):
        face(m,[(x+i*a/2,y+j*b/2,z) for i,j in ((-1,-1),(-1,1),(1,1),(1,-1))])
    def pendant(x,y,z,r):
        # A cast socket, brass collar, four-corner cage and frosted shade.
        for h,rad,material,height in [(.42, .52, bronze,.09),(.29,.96,iron,.18),
                                     (.165,1.08,gilt,.055),(.117,.84,bulb,.43),
                                     (-.322,.79,bronze,.057),(-.39,.38,gilt,.074)]:
            rod(material,(x,y+h,z),(x,y+h-height,z),r*rad,10)
        for a in (0,pi*.5,pi,pi*1.5):
            u,v=x+cos(a)*r*.85,z+sin(a)*r*.85
            rod(bronze,(u,y+.161,v),(u,y-.352,v),.018,5)
    # Circular clock case behind the existing dial. Stepped reveal keeps
    # the twelve marks and both hands unobstructed even on the approach.
    def ring(material, inner, outer, z, depth):
        for j in range(48):
            a,c=tau*j/48,tau*(j+1)/48
            def p(t,r,d):
                return (r*cos(t),12.4+r*sin(t),d)
            face(material,[p(a,inner,z),p(a,outer,z),p(c,outer,z),p(c,inner,z)])
            if depth:
                for r,s in ((inner,-1),(outer,1)):
                    face(material,[p(a,r,z),p(c,r,z),p(c,r,z+depth),p(a,r,z+depth)],
                         (s*cos(a),s*sin(a),0))
    # A stepped gable with vertical seams and narrow eaves shadows.
    for side in (-1,1):
        def edge(x):
            return 15.3 - x * (5.1/10.7)
        face(sand, [(0,10.26,1.946),(10*side,10.26,1.946),(0,15.05,1.946)])
        for j in range(1,17):
            u=j*.56
            top=edge(u)-.52
            if top>10.34:
                box(sill,u*side,(10.25+top)/2,1.916,.047,top-10.25,.061)
        for m,drop,z,d,h in [(oxide,.023,1.27,.49,.21),(bronze,.18,1.24,.38,.16),
                            (cream,.297,1.207,.34,.074),(iron,.389,1.27,.194,.092)]:
            bar(m,(0,edge(0)-drop,z),(side*10.96,edge(10.96)-drop,z),d,h)
        for j in range(24):
            u=side*(j+.63)*.445
            box(sill,u,edge(abs(u))-.474,1.377,.156,.19,.293)
        for x in (.83,1.73,2.62,3.52,4.43,5.32,6.22,7.11,8.,8.91,9.8):
            box(oxide,x*side,edge(x)+.048,9.97,.068,.103,17.41)
        for j in range(14):
            z=1.51+j*1.292
            bar(tile,(0,15.331,z),(10.72*side,10.223,z),.065,.059)
        for h,d,m,z in ((.31,.71,oxide,10.26),(.14,.62,bronze,10.02),(.071,.74,cream,9.92)):
            box(m,10.49*side,z,9.91,d,h,17.46)
        rod(tile,(10.82*side,10.13,1.12),(10.82*side,10.13,18.71),.12)
        # Rain water returns round the corner onto the pilaster.
        x=side*10.18
        w.tube(oxide,[pt(*a) for a in [(10.83*side,10.14,2.28),(10.83*side,9.71,2.28),
              (x,9.28,2.28),(x,4.24,2.28),(x,3.84,2.73),(x,.04,2.73)]],.106,8)
        for y in (1.42,3.15,5.64,7.33,9.17):
            z=2.28 if y>4 else 2.73
            rod(bronze,(x,y,z),(x,y+.092,z),.143)
    rod(oxide,(0,15.36,1.02),(0,15.36,18.68),.15,10)
    for material,y,h,z,d in [(ash,10.21,.45,1.476,.46),(cream,10.515,.132,1.354,.46),
                              (bronze,10.09,.106,1.216,.18),(wash,10.187,.061,1.199,.107)]:
        box(material,0,y,z,20.84,h,d)
    ring(bronze,1.034,1.379,1.712,.239)
    ring(lintel,1.14,1.299,1.604,.11)
    ring(gilt,1.018,1.107,1.537,.18)
    ring(iron,1.306,1.375,1.641,.11)
    for s in (-1,1):
        for i in range(3):
            l=3.68-i*.88
            box(bronze,s*(1.326+l*.5),12.41-i*.247,1.79,l,.133,.25)
            box(gilt,s*(1.326+l*.5),12.452-i*.247,1.636,l,.04,.067)
        for j in range(4):
            box(iron,s*6.54,10.86+j*.175,1.763,1.376-j*.25,.108,.22)
    w.finish('01 • Clock surround and standing seam roof')

    # Pilasters, bronze spandrels, stone returns and two projecting lanterns.
    for s in (-1,1):
        for a in (2.6,7.65,9.65):
            x=s*a
            box(sand,x,7.22,1.762,1.014,5.84,.482)
            for y,width,h,z,m in [(4.44,1.267,.353,1.513,sill),(4.651,1.173,.1,1.428,bronze),
                                  (4.788,1.066,.195,1.537,lintel),(9.477,1.111,.14,1.542,sill),
                                  (9.618,1.201,.113,1.473,bronze),(9.872,1.33,.33,1.498,lintel)]:
                box(m,x,y,z,width,h,.52)
            for i in (-1,0,1):
                box(sill,x+i*.244,7.17,1.466,.16,4.53,.19)
                box(lintel,x+i*.244-.052,7.18,1.363,.047,4.42,.038)
        x=s*8.64
        box(bronze,x,7.13,1.462,.57,3.46,.16)
        for y in (5.71,8.62):
            box(cream,x,y,1.18,.394,.116,.636)
        box(bulb,x,7.126,.94,.263,2.79,.214)
        for u in (-.19,.19):
            box(gilt,x+u,7.12,.838,.053,2.88,.081)
        for j in range(5):
            box(bronze,x,5.91+j*.608,.793,.43,.039,.066)
    for x in (-5.2,0,5.2):
        # Keep the base window visible. Add projecting sills and a line
        # of transom lights above its original mullions.
        for y,h,d,z,m in [(4.512,.14,.73,1.487,bronze),(4.713,.116,.48,1.539,cream),
                          (9.814,.137,.54,1.53,iron),(9.94,.113,.68,1.508,sill)]:
            box(m,x,y,z,4.04,h,d)
        for s in (-1,1):
            box(bronze,x+s*1.795,7.204,1.678,.149,5.09,.31)
            box(gilt,x+s*1.846,7.204,1.503,.066,5.14,.095)
        for i in range(4):
            cx=x+(i-1.5)*.85
            pane(panes[(i+1)%4],cx,9.174,1.873,.724,1.116)
            bar(bronze,(cx-.336,8.627,1.821),(cx+.336,9.713,1.821),.075,.061)
            bar(bronze,(cx+.336,8.627,1.821),(cx-.336,9.713,1.821),.075,.061)
        for j in range(-2,3):
            box(bronze,x+j*.85,7.21,1.689,.073,5.08,.111)
        box(wash,x,8.496,1.604,3.541,.062,.085)
    w.finish('02 • Pilasters and plaza lights')

    # Side galleries above the bookshop and post office. Each bay has a
    # different blind drop and backlight. Fit the low gable of the annexe.
    for s in (-1,1):
        for i in range(5):
            z = 3.82 + 3.075*i
            box(frame,10.058*s,7.83,z,.153,3.932,2.612)
            for j in range(3):
                u=z+.78*(j-1)
                for k in range(3):
                    y=6.612+k*1.203
                    m=panes[(i+abs(j-1)+k)%len(panes)]
                    if i==3 and j!=0 or k==0 and (i+j)%3==0:
                        m=blue
                    face(m,[(10.159*s,y+.552*v,u+.36*t) for v,t in
                            ((-1,-1),(-1,1),(1,1),(1,-1))],(s,0,0))
            for j in range(4):
                box(gilt,10.187*s,7.841,z+.78*(j-1.5),.124,3.713,.044)
                box(bronze,10.189*s,6.005+1.203*j,z,.143,.086,2.446)
            for j in range(2+(i*3)%5):
                box(ash,10.253*s,9.563-.136*j,z,.092,.083,2.356)
            for y,mat,width in [(5.856,lintel,.44),(5.716,bronze,.31),(9.83,sill,.37)]:
                box(mat,10.153*s,y,z,width,.155,2.956)
            block=z+1.529
            box(sand,10.073*s,7.815,block,.278,4.32,.388)
            box(sill,10.24*s,7.815,block,.13,4.282,.192)
        for y in (4.34,4.719,5.326):
            box(sill,10.143*s,y,10.11,.346,.133,15.75)
    w.finish('03 • Clerestories over the bookstall')

    # Canopy ahead of the lit ground floor. Keep the centreline of the
    # existing 桜木町駅 sign, the travel counter and all five shop bays.
    for x in (-9.76,-4.96,4.96,9.76):
        box(iron,x,1.946,-2.253,.284,3.862,.33)
        for y,h,d,m in [(.29,.721,.59,ash),(.693,.117,.536,sill),(.932,.352,.405,bronze),
                        (3.264,.166,.411,bronze),(3.403,.142,.5,gilt),(3.593,.29,.642,iron)]:
            box(m,x,y,-2.253,d,h,d)
        for s in (-1,1):
            bar(bronze,(x,2.949,-2.253),(x+s*.792,3.681,-2.253),.115,.138)
        box(gilt,x,2.139,-2.432,.081,2.179,.042)
    for s in (-1,1):
        x=7.66*s
        box(oxide,x,3.942,-2.896,6.693,.45,.224)
        box(sill,x,4.216,-2.946,6.723,.117,.267)
        box(gilt,x,3.723,-2.986,6.693,.064,.149)
        for i in range(19):
            box(iron,(4.626+i*.338)*s,3.969,-3.035,.047,.283,.068)
        for u in (3.819,7.257):
            rod(bronze,(s*u,3.699,-2.239),(s*u,3.377,-2.239),.033)
            pendant(s*u,3.037,-2.239,.206)
        for u in (1.269,6.142,9.221):
            box(iron,s*u,3.592,-.27,1.372,.13,.328)
            for z in (-.329,-.207):
                rod(strip,(s*u-.616,3.495,z),(s*u+.616,3.495,z),.043)
        # Lower sash, kick plates and pull bars at the main doors.
        for j in range(4):
            x=s*(j*1.852+.932)
            box(bronze,x,1.819,1.53,.107,3.59,.173)
            box(cream,x,1.258,1.373,.03,.608,.092)
        for y,h in [(.205,.19),(.357,.061),(2.686,.094),(3.3,.061)]:
            box(frame,s*4.113,y,1.576,8.23,h,.128)
        # Low cast rail guides the ticket queue.
        for u in (2.741,8.649):
            x=s*u
            for z in (-1.612,-.438,.733):
                rod(bronze,(x,0,z),(x,1.087,z),.049)
                rod(ash,(x,-.07,z),(x,.2,z),.119)
            for h in (.416,1.082):
                rod(gilt,(x,h,-1.633),(x,h,.752),.046)
    # Fluted border inset just outside the four lit enamel characters.
    for y in (3.673,5.312):
        box(bronze,0,y,-3.173,8.747,.087,.098)
    for s in (-1,1):
        box(bronze,s*4.309,4.503,-3.167,.101,1.652,.15)
    w.finish('04 • Platform entrance ironwork')

    # The single-storey wing occupies X = -26 .. -10. The old glass
    # shopfronts, travel posters and lettering remain in the city mesh.
    for y,h,m,z in [(3.76,.41,oxide,1.928),(3.548,.07,wash,1.856),(3.97,.092,cream,1.845),
                    (5.345,.128,bronze,3.671),(5.557,.196,oxide,3.56)]:
        box(m,-18.07,y,z,16.42,h,.245)
    for j in range(29):
        x=-25.993+j*.555
        box(iron,x,3.762,1.77,.044,.398,.118)
    for x in (-25.41,-18.04,-10.76):
        box(ash,x,1.826,3.682,.564,3.68,.506)
        box(sill,x,3.433,3.665,.725,.284,.677)
        box(bronze,x,1.85,2.283,.156,3.7,.154)
        box(ash,x,.249,2.283,.353,.549,.353)
        for s in (-1,1):
            bar(bronze,(x,3.017,2.279),(x+s*.58,3.62,2.279),.087,.092)
    for x in (-23,-19.76,-16.42,-13.18):
        box(frame,x,4.651,3.773,3.177,1.163,.104)
        for j in range(4):
            u=x+(j-1.5)*.762
            pane(panes[(j+int(-x))%5],u,4.655,3.682,.704,.982)
        box(bronze,x,4.863,3.611,3.161,.063,.097)
        rod(strip,(x-1.08,3.484,2.456),(x+1.08,3.484,2.456),.052)
    # A timetable recess and small steel post boxes at the end of the wing.
    x=-25.135
    box(frame,x,1.957,3.342,1.502,1.895,.196)
    pane(panes[2],x,1.977,3.228,1.371,1.73)
    for i in range(3):
        u=x+(i-1)*.432
        pane(route if i else scarlet,u,2.583,3.19,.406,.284)
        for j in range(9):
            pane(iron,u,2.329-.125*j,3.189,.372-.028*((i+j)%3),.039)
    for i in range(2):
        u=-11.742+i*.743
        box(scarlet,u,.777,3.146,.709,1.337,.672)
        box(bronze,u,.173,3.135,.756,.219,.709)
        box(iron,u,1.22,2.794,.543,.135,.11)
        box(cream,u,1.316,2.735,.62,.047,.174)
        pane(cream,u,.754,2.776,.309,.246)
    w.finish('05 • Wing canopy and timetable')
