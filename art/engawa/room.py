"""A pair of 2.45 m timber window bays. The street is at +Y, the sill at Z=0.
Keep the open sash clear. The shade, furniture and rear screens have distinct depths.
"""
from math import sin, cos, pi, tau
from pathlib import Path
from random import Random
import runpy

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))['Workshop']


def make(tea):
    w = Workshop('月見' if tea else '椿')
    box, rod, paint, sheet = w.box, w.rod, w.paint, w.sheet
    rng = Random(86)
    ink = paint('Ebony', '251b1a', .38, .03)
    frame = paint('Oxidised cedar', '643825', .53, .04)
    join = paint('Waxed hinoki', 'bc7b43', .39, .05)
    brass = paint('Worn brass', 'cc904d', .27, .68)
    plaster = paint('Earthen plaster', 'c3a277', .88, .01)
    silk = paint('Straw brocade', 'b5844c', .82, .02)
    mica = paint('Lamp lining', 'fff1ba', .42, .03, 3.9)
    washi = paint('Rice paper', 'ffcf83' if tea else 'ffe4ae', .7, .01, .59 if tea else .35)
    gilt = paint('Gilded rim', 'f6a345', .35, .54, .4)
    rust = paint('Persimmon', 'a7321e', .51, .01)
    black = paint('Urushi', '3a1716', .19, .11)
    green = paint('Celadon', '477069', .19, .06)
    china = paint('Porcelain', 'e7ddc1', .19, .14)
    blue = paint('Indigo', '304061', .24, .08)

    def turn(m, x, y, z, profile, n=12, caps=True):
        w.loft(m, [[(x+r*cos(i*tau/n), y+r*sin(i*tau/n), z+h) for i in range(n)]
                   for h, r in profile], caps)

    # Dado, ceiling and returns. Set the paper doors back from the reveal.
    box(plaster, 0, .028, .96, 2.45, .054, 1.92)
    for s in [-1, 1]:
        box(frame, s*1.194, .365, .96, .062, .72, 1.92)
        box(ink, 0, .376, .96+s*.934, 2.45, .74, .052)
        for x in [.4, 1.18]:
            box(frame, s*x, .072, .96, .069, .08, 1.91)
            box(join, s*x, .116, .96, .045, .015, 1.91)
    for j in range(8):
        box(frame if j%2 else join, 0, .091+j*.08, .059, 2.35, .078, .018)
    # The open centre of the alcove carries a silk hanging in the flower room.
    for j, x in enumerate([-.79, 0, .79]):
        if j == 1 and not tea:
            box(blue, 0, .075, 1.075, .48, .016, 1.32)
            box(silk, 0, .085, 1.05, .427, .022, .966)
            box(plaster, 0, .098, 1.05, .372, .008, .88)
            for z in [.407, 1.744]:
                rod(black,(-.287,.087,z),(.287,.087,z),.018)
            # Hand-cut landscape in two washes, a vermilion sun and a seal.
            for k, m in enumerate([green, blue]):
                for i in range(12):
                    def p(t):
                        return (t*.031-.186, .107+k*.002, .91-.12*k+.07*sin(t*.51+k*3)+.055*sin(t*1.21+k))
                    sheet(m,[p(i),p(i+1),(p(i+1)[0],p(i)[1],.63),(p(i)[0],p(i)[1],.63)], (0,1,0))
            rod(rust, (.074,.102,1.22),(.074,.11,1.22),.062,16)
            box(rust,-.148,.111,.685,.044,.003,.05)
            continue
        box(washi, x, .067, 1.047, .73, .018, 1.62)
        for i in [-1,0,1]:
            box(frame,x+i*.182,.092,1.045,.016,.028,1.627)
        for i in range(9):
            box(frame,x,.101,.24+i*.202,.738,.034,.019)
        for i in range(6):
            box(frame, x-.306+.122*i,.09,.157,.114,.044,.147)
    w.finish('01 • Recess, shōji and alcove')

    # Sliding leaves in separate channels. A brass pull catches passing lights.
    for i, x in enumerate([-1.18,-.78,.364,1.18] if tea else [-1.18,-.49,.67,1.18]):
        box(ink,x,.688,.962,.057,.081,1.874,.006)
        box(join,x-.018,.733,.962,.012,.008,1.78)
        if i in (1,2):
            box(brass,x,.732,.671,.035,.008,.144,.002)
            box(ink,x,.738,.671,.019,.006,.111)
    for h, thick in [(.08,.088),(1.585,.06),(1.86,.10)]:
        box(frame,0,.705,h,2.45,.13,thick,.008)
        box(brass,0,.771,h+.012,2.43,.007,.009)
    for i in range(17):
        box(ink, .14*(i-8),.688,1.724,.016,.041,.219)
    box(black,0,.7,.007,2.45,.203,.064,.012)
    box(join,0,.805,.025,2.409,.013,.017)
    w.finish('02 • Mortised sash and transom')

    if tea:
        # Pleated silk pendant, turned cap, lower aperture and a thin bamboo spiral.
        x, y, z = -.185, .40, 1.278
        rod(ink,(x,y,z+.23),(x,y,1.918),.012)
        turn(brass,x,y,1.824,[(0,.03),(.055,.078),(.067,.078)])
        paper = [paint('Mulberry paper %d' % i, c, .8, .01, e)
                 for i,(c,e) in enumerate([('f7a542',1.69),('ffd075',2.94),('ffe6a2',4.16),('fff7d3',6.2)])]
        for i in range(10):
            def ring(j):
                a = (j-5)*.219
                return (.286*sin(a),.307*cos(a))
            h,r = ring(i)
            turn(paper[min(3,i,9-i)],x,y,z,[(h,r),ring(i+1)],20,False)
            turn(join,x,y,z,[(h-.004,r+.003),(h+.004,r+.003)],20,False)
        for s in [-1,1]:
            turn(frame,x,y,z+s*.257,[(-.013,.15),(.013,.15)],20)
        turn(mica,x,y,z,[(-.276,.118),(-.270,.118)],16)
        w.finish('03 • Pleated silk pendant')

        box(black,.013,.387,.414,1.592,.536,.069,.043,2)
        box(gilt,.013,.387,.43,1.595,.538,.008,.039)
        for a in [-.64,.64]:
            for d in [.203,.558]:
                box(black,a,d,.228,.089,.089,.36,.018)
        for a in [-.43,.42]:
            turn(rust,a,.435,.451,[(0,.107),(.014,.119),(.021,.119)])
            turn(china,a,.435,.471,[(0,.042),(.022,.047),(.11,.062),(.119,.061),(.119,.052),(.092,.05)])
            turn(blue,a,.435,.471,[(.076,.058),(.087,.06)],12,False)
            turn(frame,a,.435,.561,[(0,.05),(.008,.05)])
            for i in [0,1]:
                rod(join,(a-.14,.587+.016*i,.46),(a+.105,.595+.023*i,.46),.006,5)
        x,y,z=.024,.341,.452
        turn(green,x,y,z,[(0,.078),(.019,.089),(.068,.121),(.141,.108),(.17,.063)],16)
        turn(brass,x,y,z,[(.165,.074),(.178,.076),(.19,.036),(.207,.022),(.218,.022)])
        rod(green,(x+.07,y,z+.083),(x+.207,y,z+.172),.028)
        rod(green,(x-.08,y,z+.083),(x-.234,y+.087,z+.127),.025)
        w.finish('04 • Lacquer table, kyūsu and cups')
    else:
        x,y = .887,.36
        paper_warm = paint('Oiled washi','ffc777',.79,.01,2.22)
        turn(black,x,y,.069,[(0,.176),(.038,.175),(.084,.078),(.33,.037),(.39,.138)])
        for i in range(10):
            m = mica if i%3 else paper_warm
            turn(m,x,y,.434,[(i*.058,.157),((i+1)*.058,.157)],14,False)
            turn(frame,x,y,.434,[(i*.058,.16),(i*.058+.007,.16)],14,False)
        for z in [.417,1.019]:
            turn(ink,x,y,z,[(-.016,.17),(.016,.17)],14)
        for i in range(4):
            angle=tau*i/4+.29
            a, d=x+.163*cos(angle),y+.163*sin(angle)
            rod(frame,(a,d,.402),(a,d,1.037),.011,6)
        # Half-lowered split reed blind, dark bindings and a rolled foot.
        for j in range(19):
            box(silk if j%4 else join, .659,.639,1.846-j*.026,1.02,.016,.022)
        for x in [.253,.993]:
            box(black,x,.654,1.61,.021,.015,.509)
        rod(frame,(.127,.641,1.356),(1.193,.641,1.356),.037,8)
        w.finish('03 • Andon and sudare')
        box(frame,-.495,.369,.194,.916,.484,.269,.018)
        box(black,-.495,.369,.329,.983,.528,.047,.022)
        turn(green,-.54,.401,.352,[(0,.104),(.043,.128),(.197,.147),(.287,.063),(.41,.052),(.437,.063)],16)
        turn(gilt,-.54,.401,.35,[(.402,.058),(.419,.059)],16,False)
        w.finish('04 • Celadon vase on a plinth')

    leaf = paint('Camellia leaf','345031',.47,.07)
    lightleaf = paint('Young leaf','879339',.41,.02)
    petals = [rust,paint('Scarlet silk','ec4226',.55,.01,.19),paint('Petal fold','c82b30',.57,.01,.07)]
    # Fanned branches, pointed leaves folded along the midrib and nested cups of petals.
    x, y, z = ((.831,.407,.286) if tea else (-.54,.401,.769))
    if tea:
        turn(blue,x,y,.07,[(0,.129),(.168,.167),(.2,.164),(.24,.18)])
        turn(china,x,y,.07,[(.19,.169),(.215,.17)],12,False)
    for i,(dx,dz) in enumerate([(-.41,.48),(-.145,.55),(.19,.84),(.47,.49),(.04,.36)]):
        if tea:
            dx *= .60
            dz *= .86
        end = (x+dx,y+.081*sin(i*4.3),z+dz)
        bend = (x+dx*.27,y+.033,z+dz*.57)
        w.tube(frame,[(x,y,z),bend,end],.009,5)
        for j in range(5):
            t = .12 + .21*j
            a = bend[0]+t*(end[0]-bend[0])
            d = bend[1]+t*(end[1]-bend[1])
            h = bend[2]+t*(end[2]-bend[2])
            side = (-1)**(j+i)
            length = rng.uniform(.085,.155)
            for sign in [-1,1]:
                sheet(lightleaf if sign>0 else leaf,
                      [(a,d,h),(a+.41*side*length,d+.032,h+.053+sign*.038),
                       (a+side*length,d+.036,h+.083),(a+.62*side*length,d+.068,h+.056)],(0,1,0))
        if not tea and i%2==0:
            a,d,h=end
            for j in range(9):
                t=tau*j/9
                def pt(r,v,k):
                    return (a+cos(t)*r-sin(t)*v,d+.032+k,h+sin(t)*r+cos(t)*v)
                sheet(petals[j%3],[pt(.006,0,0),pt(.056,-.033,.023),pt(.085,0,.036),pt(.046,.031,.047)],(0,1,0))
            rod(gilt,(a,d+.04,h),(a,d+.077,h),.024,8)
    w.finish('05 • Cut camellia')
