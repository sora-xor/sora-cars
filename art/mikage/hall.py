"""海運会館, the shipping hall. Blender +Y faces the street, -X the canal.
Origin at the central door. Match ministry() and the quay's 14-bay facade.
"""
from pathlib import Path
from math import pi, sin, cos, tau
import runpy

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))['Workshop']
HALF = 41.663453903 / 2
BAY = HALF / 7

# Centre lines of the cast lettering, in a ten-unit square.
WORDS = [
    # 海
    [[(0,1),(1.6,2)],[(0,4),(1.5,4.9)],[(0,9.6),(1.8,6.3)],
     [(4.2,.2),(2.4,3.6)],[(3.6,1.6),(10,1.6)],[(2.4,5.8),(10,5.8)],
     [(3,8.4),(4.1,3.1),(8.9,3.1),(8.5,9.6),(7,9.6)],[(3,8.4),(9.9,8.4)],
     [(5.8,3.7),(6.8,5)],[(5.5,6.4),(6.6,7.7)]],
    # 運
    [[(.3,.8),(2.1,2.2)],[(.1,4.2),(1.8,4.2),(1.8,8.2),(.1,9.6)],
     [(1.8,8.2),(4,9.4),(10,9.4)],[(3.1,2.1),(3.1,.6),(9.6,.6),(9.6,2.1)],
     [(4,2.2),(8.8,2.2)],[(3.7,3.6),(9,3.6),(9,6.5),(3.7,6.5),(3.7,3.6)],
     [(3.7,5),(9,5)],[(2.8,7.9),(10,7.9)],[(6.35,1.3),(6.35,8.9)]],
    # 会
    [[(0,4),(2.5,2.6),(5,.2),(7.5,2.6),(10,4)],[(2.3,4),(7.7,4)],
     [(.5,6),(9.5,6)],[(4,6),(1.8,9.2),(8.4,8.5)],[(6.7,7.1),(9.1,9.9)]],
    # 館
    [[(0,3),(2,.3),(4,2.3)],[(2,1.9),(2,3.1)],[(.6,9.6),(.6,3.1),(3.6,3.1),(3.6,6.4),(.6,6.4)],
     [(.6,4.7),(3.6,4.7)],[(.6,9.6),(3.2,8.4)],[(2.4,7.5),(4,9.6)],
     [(4.7,3.2),(4.7,1.6),(9.7,1.6),(9.7,3.2)],[(7,.2),(7.4,1.6)],
     [(5.5,9.7),(5.5,3.1),(8.8,3.1),(8.8,5.3),(5.5,5.3)],[(5.5,6.8),(9.2,6.8),(9.2,9.4),(5.5,9.4)]]
]


def hall():
    w = Workshop('海運会館')
    p, box, rod, bar = w.paint, w.box, w.rod, w.bar
    lime = p('Limestone', 'bcab90', .77,.02)
    buff = p('Ribbed terra cotta', 'a69078', .63,.04)
    stone = p('Granite', '695b54',.67,.08)
    glaze = p('Glazed black tile', '282536',.24,.36)
    gilt = p('Gilt', 'dbad60',.29,.69)
    bronze = p('Dark bronze', '503935',.39,.55)
    brass = p('Cast window stile','997042',.42,.55)
    shadow = p('Joint', '352d2b', .7,.06)
    patina = p('Copper flashing','466561',.51,.42)
    blue = p('Marine blue enamel','173853',.32,.31,.41)
    pipe = p('Tube','ffdc97',.35,.05,3.35)
    plaque = p('Metal letters','ffd483',.34,.49,1.29)
    white = p('Porcelain letters','ffffdf',.3,.09,2.71)
    lit = p('Lantern opal','ffd28a',.33,.1,2.86)
    lamp = p('Golden diffuser','ffac45',.46,.08,1.57)
    foyer = p('Translucent pane', 'ffd190',.26,.08,.82)
    amber = p('Reeded amber glass','c87634',.31,.12,.68)
    def pane(m,x,y,z,a,h):
        w.sheet(m,[(x+i*a*.5,y,z+j*h*.5) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))],(0,1,0))

    # Entrance. The five existing square cores carry these stepped stone
    # bases and the fluted pilasters. Four doors sit on the original landing.
    for i in range(-2,3):
        x=i*1.9
        for lo,hi,a,m in [
            (.027,.28,.98,stone),(.28,.36,.91,lime),(.36,1.27,.817,buff),
            (1.27,1.38,.93,lime),(1.38,1.5,.81,stone),
            (1.5,7.17,.712,buff),(7.17,7.32,.788,lime),(7.32,7.68,.894,buff),
            (7.68,7.84,1.04,lime),(7.84,8.11,1.14,stone)]:
            box(m,x,2.1,(lo+hi)*.5,a,a,hi-lo,.035)
        for j in range(-2,3):
            box(lime,x+j*.129,2.478,4.334,.071,.054,5.61)
            box(gilt,x+j*.155,2.558,7.485,.067,.038,.29)
        for y in [4.03,6.89]:
            box(brass,x,2.556,y,.35,.15,.19)
        # Bronze lamps cast into the pilasters, with stepped crown and foot.
        box(lit,x,2.586,5.46,.245,.163,2.69,.036,2)
        for u in (-.09,.09):
            box(bronze,x+u,2.674,5.46,.023,.03,2.71)
        for h in (4.18,4.35,6.57,6.74):
            box(bronze,x,2.592,h,.28,.211,.044)
        for h in (1.28,3.27,7.09):
            box(gilt,x,2.502 if h>2 else 2.56,h,.73 if h>2 else .88,.038,.051)
    for x in (-2.85,-.95,.95,2.85):
        for s in (-1,1):
            a=x+s*.405
            box(bronze,a,.182,1.595,.81,.151,3.127)
            pane(foyer,a,.267,1.89,.707,2.253)
            pane(amber,a,.269,2.694,.701,.48)
            pane(glaze,a,.269,.457,.671,.44)
            for z in (.156,.697,2.45,3.071):
                box(brass,a,.285,z,.765,.036,.054)
            rod(gilt,(x+s*.125,.38,1.1),(x+s*.125,.38,1.703),.022)
            for h in (1.12,1.68):
                box(brass,x+s*.125,.325,h,.064,.14,.048)
        for h in (3.604,5.668):
            a=.391 if h<4 else 1.312
            pane(amber,x,.379,h,1.72,2*a)
            for j in range(-2,3):
                box(brass,x+j*.335,.42,h,.044,.077,2*a)
            for hh in (-a,0,a): box(bronze,x,.428,h+hh,1.76,.104,.068)
        box(shadow,x,1.17,4.136,1.91,2.34,.266)
        box(pipe,x,1.24,3.978,1.16,.374,.053)
    w.finish('01 • Colonnade, glazed entrance and lanterns')

    # Entablature. Light from a concealed strip falls over raised bronze text.
    for z,y,width,depth,height,m in [
        (8.335,1.538,9.56,3.11,.46,buff),(8.593,1.62,9.84,3.28,.132,lime),
        (8.729,1.55,9.56,3.148,.139,bronze),(9.282,1.457,9.33,2.97,1.02,glaze),
        (9.841,1.546,9.62,3.16,.128,gilt),(10.03,1.642,9.87,3.27,.273,lime),
        (10.24,1.735,10.1,3.49,.153,patina)]:
        box(m,0,y,z,width,depth,height)
    for i in range(-17,18):
        box(lime,i*.269,3.132,8.361,.163,.13,.344)
    for s in (-1,1):
        for i in range(7):
            box(brass,s*(2.82+.241*i),2.987,9.264,.09,.131,.797)
    def text(m,where,size,thickness):
        for i,kanji in enumerate(WORDS):
            for line in kanji:
                for a,b in zip(line,line[1:]):
                    bar(m,where(i,*a),where(i,*b),thickness*size,thickness*size)
    text(plaque,lambda i,x,y: ((1.5-i)*1.18+(.5-x*.1)*.835,3.02,9.301+(.5-y*.1)*.823),.83,.067)
    # Stylised admiralty anchor, in a cast ring over the entrance.
    def hoop(m,x,y,z,r,g,n=24):
        def pt(i,t): return x+cos(tau*i/n)*t,y,z+sin(tau*i/n)*t
        for i in range(n):
            w.sheet(m,[pt(i,r),pt(i+1,r),pt(i+1,r-g),pt(i,r-g)],(0,1,0))
    rod(patina,(0,2.22,10.94),(0,2.87,10.94),1.14,32)
    rod(blue,(0,2.87,10.94),(0,2.91,10.94),1.02,32)
    hoop(gilt,0,2.929,10.94,1.089,.092,32)
    hoop(plaque,0,2.94,11.495,.165,.076,16)
    box(plaque,0,2.973,10.79,.109,.088,1.212)
    box(plaque,0,2.973,11.176,.831,.092,.098)
    for s in (-1,1):
        bar(plaque,(0,2.976,10.18),(s*.485,2.976,10.422),.108)
        bar(plaque,(s*.485,2.976,10.422),(s*.67,2.976,10.828),.108)
        for j in range(3): box(brass,s*(1.923-j*.176),2.4,11.144-j*.181,1.76-j*.31,.4,.115)
    w.finish('02 • Cast lettering, anchor and copper cornice')

    # The window openings below the string course line up with ministry().
    # Tapered voussoirs, grilles and deep granite sills around the original glass.
    for s in (-1,1):
        for i in range(1,7):
            x=s*BAY*(i+.5)
            for k in (-1,1):
                box(lime,x+k*.745,.181,2.13,.199,.343,2.64)
                box(bronze,x+k*.596,.273,2.133,.071,.085,2.51)
                box(stone,x+k*.761,.254,3.382,.277,.484,.136)
            box(stone,x,.234,.81,1.902,.509,.194)
            box(buff,x,.12,.411,1.667,.244,.58)
            pane(foyer if (i+s)%4 else amber,x,.164,3.19,1.15,.403)
            box(brass,x,.235,2.961,1.2,.1,.07)
            for j in (-1,0,1): box(bronze,x+.295*j,.227,1.954,.039,.052,2.07)
            box(brass,x,.271,1.317,1.24,.09,.075)
            for j in range(9):
                a,b=pi*j/9+.009,pi*(j+1)/9-.009
                r=.943 if j==4 else .866
                def arc(t,v): return x+v*cos(t),.371,3.373+v*sin(t)*.81
                w.sheet(lime if j%2 else buff,[arc(a,r),arc(b,r),arc(b,.618),arc(a,.618)],(0,1,0))
                w.sheet(amber if j%2 else foyer,[arc(a,.616),arc(b,.616),(x,.371,3.373)],(0,1,0))
        for z,depth,h,m in [(.216,.319,.196,stone),(4.195,.511,.147,buff),(4.41,.64,.149,lime),
                            (4.542,.591,.075,patina),(23.21,.69,.174,lime),(26.55,.84,.32,buff),
                            (26.83,.98,.17,patina)]:
            box(m,12.744*s,depth/2,z,16.226,depth,h)
        for i in range(2,8):
            x=s*(i*BAY-(.206 if i==7 else 0))
            box(buff,x,.19,13.79,.45,.391,18.28)
            box(lime,x,.37,13.79,.288,.129,18.28)
            for z in (4.728,22.737): box(stone,x,.256,z,.67,.544,.242)
            for j in range(5):
                z=7.76+3.7*j
                box(lime,x-BAY*s*.5,.129,z,2.75,.366,.186)
            if i%2:
                x-=s*.24
                box(bronze,x,.519,2.64,.317,.218,1.47)
                box(lamp,x,.615,2.64,.248,.23,1.13,.042)
                for z in (2.03,3.25): box(brass,x,.643,z,.341,.329,.122)
    w.finish('03 • Arched bays, carved piers and drip mouldings')

    # Double-sided enamel blade across the canal. The four rows read down
    # either face. The braces land on the corner pier, clear of the glazing.
    x=-20.34
    for z in (5.28,8.38,11.46):
        box(bronze,x,.631,z,.29,1.32,.188)
        bar(brass,(x,.09,z+.68),(x,1.32,z),.073)
        box(gilt,x,.78,z,.453,.117,.262)
    box(blue,x,2.008,8.38,.434,1.71,7.096,.058,2)
    for s in (-1,1):
        text(white,lambda i,a,b:(x+.263*s,2.008+s*(a-5)*.127,10.813-1.628*i+(.5-b*.1)*1.31),1.26,.074)
        box(brass,x,2.008+s*.869,8.38,.511,.082,7.208)
    for h in (4.8,11.96): box(gilt,x,2.009,h,.533,1.932,.148)
    box(pipe,x,2.939,8.38,.12,.039,6.921)
    # Glazed tiles and sconce banks on the canal side, seen from the bridge.
    for i in range(7):
        y=-.8-i*(21.203-1.6)/6
        if i%2==0:
            box(bronze,-21.184,y,5.962,.221,.401,5.238)
            box(lit,-21.31,y,5.962,.194,.3,4.928,.057)
            for j in (-2,-1,0,1,2):
                box(brass,-21.295,y,5.962+j*1.163,.29,.377,.068)
            for z in (3.4,8.524):
                box(gilt,-21.225,y,z,.51,.58,.177)
        for j in range(4):
            box(lime,-21.052,y,10.4+3.2*j,.325,.461,.342)
    for z,d,m in [(22.06,.54,lime),(22.38,.411,stone),(26.41,.566,buff),(26.75,.69,patina)]:
        box(m,-HALF-d/2,-10.6,z,d,21.25,.196)
    w.finish('04 • Enamel blade and canal lamps')

    # Folded gates and entrance lanterns. Stay within the masonry
    # forecourt behind the original fence (7.25 m from the wall).
    for s in (-1,1):
        x=4.91*s
        for z,a,h,m in [(.072,1.03,.295,stone),(.312,.852,.186,lime),(.884,.691,.958,buff),
                         (1.424,.824,.142,lime),(1.541,.695,.092,patina)]:
            box(m,x,3.15,z,a,a,h,.041)
        for z,r,h,m in [(1.594,.28,.131,bronze),(1.725,.187,.116,gilt),(1.841,.111,.653,bronze),
                        (2.494,.158,.162,brass),(2.656,.326,.147,bronze),(2.803,.279,.91,lit),
                        (3.713,.331,.122,gilt),(3.835,.395,.12,bronze),(3.955,.151,.126,patina),
                        (4.081,.064,.232,gilt)]:
            rod(m,(x,3.15,z),(x,3.15,z+h),r,8)
        for j in range(8):
            a=tau*j/8
            box(bronze,x+.28*cos(a),3.15+.28*sin(a),3.258,.032,.032,.926)
        for y in (3.65,4.74,5.83):
            rod(brass,(s*2.92,y,-.1),(s*2.92,y,.898),.034)
        rod(gilt,(s*2.92,3.57,.893),(s*2.92,5.93,.893),.049)
        for j in range(6):
            box(bronze,s*3.771,3.78+j*.408,.532,.083,.083,1.248)
        for z in (.39,.98,1.16):
            box(brass,s*3.771,4.81,z,.107,2.186,.056)
    w.finish('05 • Brass handrails, gate and plaza lanterns')

    # The club gallery looking over the water. The floor is carried on
    # curved brackets. Shadows of the verticals cross the opal balustrade.
    def endpane(m,x,y,z,a,h):
        w.sheet(m,[(x,y+i*a*.5,z+j*h*.5) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))],(-1,0,0))
    pitch=(21.203-1.6)/6
    box(stone,-21.35,-10.6,2.677,1.126,20.218,.236)
    box(patina,-21.439,-10.6,2.822,1.13,20.39,.093)
    for i in range(7):
        y=-.8-i*pitch
        for k in (-1,1):
            bar(bronze,(-21,y+k*.098,1.895),(-21.854,y+k*.098,2.57),.072)
        box(lime,-21.1,y,15.452,.381,.304,13.6)
        for k in (-1,1):
            box(brass,-21.312,y+k*.125,15.452,.053,.054,13.66)
        box(buff,-21.199,y,21.891,.648,.71,.452)
        box(lime,-21.14,y,22.235,.599,.884,.204)
        for h in (2.982,3.82):
            box(gilt,-21.837,y,h,.159,.177,.194)
        box(bronze,-21.837,y,3.331,.099,.089,1.032)
        if i==6:
            continue
        c=y-pitch/2
        # The parapet runs in front of the windows rather than across the panes.
        for h,m in [(3.003,bronze),(3.737,brass),(3.826,gilt)]:
            box(m,-21.839,c,h,.092,pitch,.064)
        for k in range(10):
            t=y-pitch*(k+.5)/10
            box(bronze,-21.837,t,3.369,.032,.031,.702)
        for k in range(3):
            a=c+(k-1)*.832
            endpane(foyer if (i+k)%3 else amber,-21.16,a,3.714,.712,1.277)
            box(brass,-21.19,a-.384,3.714,.09,.054,1.371)
            endpane(amber if (i+k)%4 else lamp,-21.179,a,4.49,.712,.218)
            if (k-i)%3==0:
                for j in range(4):
                    endpane(bronze,-21.195,a,4.269-j*.097,.721,.041)
        for k in (-1,1):
            box(buff,-21.166,c+1.34*k,3.945,.449,.186,2.177)
        box(lime,-21.258,c,5.144,.652,2.94,.274)
        box(patina,-21.274,c,5.342,.813,3.01,.132)
        box(pipe,-21.424,c,4.988,.134,1.379,.037)
        # Keep the existing office panes, occupants and daylight response
        # above the gallery. Model sills at the true width of each opening.
        for j in range(1,6):
            z=3.2*(1+j)
            for t in (-1,1):
                box(stone,-20.985,c+1.285*t,z+1.06,.262,.119,2.139)
            box(lime,-21.029,c,z-.081,.39,2.724,.148)
            box(bronze,-21.014,c,z+2.232,.348,2.699,.133)
    w.finish('06 • Canal gallery and console brackets')
