"""Front elevations in metres. The street is +Y in Blender."""
from math import sin, cos, tau, pi
from pathlib import Path
import runpy

ART = Path(__file__).resolve().parent.parent
Joiner = runpy.run_path(str(ART/'hashira/fittings.py'))['Joiner']


def circle(x,y,r,z,n):
    return [(x+r*cos(i*tau/n),y+r*sin(i*tau/n),z) for i in range(n)]


def demado():
    """A projecting light bay with opaque returns and a clear central view."""
    w=Joiner('出窓')
    ash=w.paint('Hinoki','dca55f',.48,.04,.122)
    paper=w.paint('Oil paper','ffc884',.81,.021,.92)
    straw=w.paint('Amber paper','ffa44f',.84,.026,.62)
    glaze=w.paint('Celadon','427173',.24,.15,.054)
    chalk=w.paint('Slip','e2cea3',.31,.088,.135)
    light=w.paint('Washi lantern','ffdc9e',.85,.009,2.01)
    # A copper rain hood and two shoulders under the long projecting sill.
    w.box(w.cedar,0,.212,.048,2.242,.451,.096,.009)
    w.box(ash,0,.436,.054,2.243,.014,.024)
    w.box(w.inner,0,.207,1.647,2.245,.455,.078)
    w.bar(w.copper,(0,-.005,1.731),(0,.493,1.684),2.293,.052)
    w.box(w.brass,0,.494,1.666,2.291,.02,.025)
    for s in (-1,1):
        w.bar(w.brown,(s*.852,.017,-.158),(s*.852,.296,.01),.083,.071)
        w.box(w.wood,s*.852,.164,-.018,.114,.361,.067)
        w.box(w.cedar,s*1.057,.014,.846,.075,.089,1.588)
        w.box(w.cedar,s*1.058,.381,.846,.078,.086,1.588)
        w.box(w.brown,s*1.054,.195,.821,.056,.305,1.562)
        w.box(straw,s*1.085,.191,.911,.011,.267,1.314)
        for j in range(1,7):
            w.box(w.brown,s*1.094,.192,.26+.185*j,.017,.273,.02)
        w.box(w.cedar,s*1.095,.195,.891,.019,.024,1.364)
        w.box(w.brass,s*1.057,.429,.213,.063,.023,.179,.007)
    w.finish('01 • Deep cheeks, drip edge and cantilevered sill')

    # The leaf nearer the street is shifted out on its own runner.
    # Split the paper into bands, losing light towards the outside of the bay.
    for side in (-1,1):
        y=.327 if side<0 else .372
        x=.818*side
        w.box(w.brown,x,y,.744,.438,.051,1.324)
        for j in range(5):
            z=.29+.212*j
            w.box(straw if j in (0,4) else paper,x,y+.03,z+.101,.384,.012,.201)
            w.box(w.wood,x,y+.048,z,.41,.023,.019)
        for j in (-1,0,1):
            w.box(w.brown,x+.088*j,y+.048,.818,.013,.022,1.059)
        w.box(w.cedar,side*.599,y+.038,.749,.044,.073,1.341)
        w.box(w.iron,side*.599,y+.079,.66,.035,.019,.167)
        w.box(w.brass,side*.599,y+.09,.66,.014,.008,.098)
    w.box(straw,0,.329,1.512,2.055,.032,.219)
    for h,t in ((1.382,.052),(1.612,.057)):
        w.box(w.cedar,0,.376,h,2.111,.084,t)
        w.box(ash,0,.421,h,2.101,.013,.011)
    # Compress a repeating double-diamond fanlight into the eave shadow.
    for j in range(-4,5):
        x=j*.225
        for k in (-1,1):
            for s in (-1,1):
                w.bar(w.brown,(x+k*.114,.385,1.499),(x,.385,1.499+s*.096),.021,.019)
        if j%2==0:
            w.rod(w.brass,(x,.342,1.499),(x,.401,1.499),.019,6)
    w.finish('02 • Paired screens and pierced diamond fanlight')

    # A small andon and two glazed flasks. The camera sees into the room
    # between the objects and above them even with the sashes partly drawn.
    x,y=-.394,.186
    w.box(w.brown,x,y,.19,.235,.221,.188,.025)
    w.box(light,x,y,.511,.207,.202,.445,.011)
    for z in (.279,.735):
        w.box(w.cedar,x,y,z,.255,.249,.042,.009)
        w.box(w.brass,x,y,z+.017,.255,.25,.009)
    for i in (-1,1):
        for j in (-1,1):
            w.box(w.brown,x+i*.104,y+j*.101,.505,.018,.018,.446)
    for x,y,scale,mat in ((.412,.157,1,glaze),(.229,.232,.74,chalk)):
        w.loft(mat,[circle(x,y,r*scale,.096+scale*z,10) for z,r in
                    ((0,.068),(.047,.1),(.23,.089),(.31,.038),(.369,.031),(.383,.043))])
        w.rod(w.inner,(x,y,.096+scale*.382),(x,y,.096+scale*.387),.024*scale,9)
        for z in (.062,.19):
            w.loft(chalk if mat==glaze else glaze,[circle(x,y,(.106-.048*z)*scale,.096+scale*u,10)
                                                  for u in (z,z+.018)],False)
    w.finish('03 • Andon with a pair of celadon flasks')


def tsuribi():
    """Three folded chochin hung from one double-braced wooden bracket."""
    w=Joiner('吊り提灯')
    ink=w.paint('Lacquered silk','361e25',.71,.012,.099)
    bone=w.paint('Pasted crest','ffe9bc',.83,.01,1.62)
    w.box(w.cedar,0,.356,0,1.918,.087,.072,.012)
    w.box(w.wood,0,.405,.009,1.886,.013,.015)
    for s in (-1,1):
        w.box(w.iron,s*.841,.16,.017,.052,.52,.058)
        w.bar(w.copper,(s*.841,-.062,-.009),(s*.841,.364,-.146),.033,.027)
        w.box(w.brass,s*.841,.359,-.071,.057,.056,.171)
    w.finish('01 • Iron hangers and the long rail')
    for i in (-1,0,1):
        x,y=i*.6,.36
        middle=i==0
        body=w.paint('Lit folds %d'%i,'ffbf6e' if middle else 'e24020',.81,.009,1.32 if middle else 1.13)
        ends=w.paint('Pleats %d'%i,'da7733' if middle else 'b92816',.79,.01,.73)
        w.rod(w.iron,(x,y,-.178),(x,y,-.021),.018,6)
        # The waist is wider than the reinforced paper collars.
        for s in (-1,1):
            z=-.39+s*.256
            w.rod(w.inner,(x,y,z-.021),(x,y,z+.021),.115,12)
            w.loft(w.brass,[circle(x,y,.117,z+h,12) for h in (-.012,-.001)],False)
            w.loft(ends,[circle(x,y,r,-.39+s*h,14) for h,r in
                         ([(.172,.161),(.237,.108)] if s>0 else [(.237,.108),(.172,.161)])],False)
        w.loft(body,[circle(x,y,r,-.39+h,14) for h,r in
                     ((-.172,.161),(-.11,.182),(0,.189),(.11,.182),(.172,.161))],False)
        # The marks follow the surface on the front and both returns.
        for a in (0,pi/2,-pi/2):
            def point(r,v):
                t=a+r*sin(v)/.189
                h=r*cos(v)
                radius=.193-.057*abs(h)
                return x+radius*sin(t),y+radius*cos(t),-.39+h
            pigment=ink if middle else bone
            for j in range(6):
                ang=tau*j/6
                w.sheet(pigment,[point(r,ang+v) for r,v in
                    ((.021,0),(.076,-.371),(.101,0),(.076,.371))],(sin(a),cos(a),0))
        w.finish('0%d • Paper and ribbing'%(3+i))
