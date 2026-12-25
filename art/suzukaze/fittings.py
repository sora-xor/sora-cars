"""Street-facing textile and entrance studies. Metres, Z up, +Y facing out."""
from math import sin, cos, tau, pi
from pathlib import Path
import runpy

ART = Path(__file__).resolve().parent.parent
Joiner = runpy.run_path(str(ART/'hashira/fittings.py'))['Joiner']


def plum(w, point, colour, centre, radius):
    """Five rounded ume petals and the ring of the house mark."""
    def polar(r, a):
        return point(radius*r*sin(a), radius*r*cos(a))
    for j in range(32):
        a,b = tau*j/32, tau*(j+1)/32
        w.sheet(colour,[polar(r,t) for r,t in ((1,a),(1,b),(.93,b),(.93,a))],(0,1,0))
    for i in range(5):
        a = tau*i/5
        def petal(b):
            return point(radius*(.53*sin(a)+.294*cos(b)),radius*(.53*cos(a)+.294*sin(b)))
        w.sheet(colour,[petal(tau*j/10) for j in range(10)],(0,1,0))
    w.sheet(centre,[polar(.18,tau*j/10) for j in range(10)],(0,1,0))


def umemaku():
    """Two tie points a metre and three quarters apart. Origin on the rail."""
    w = Joiner('梅幕')
    cream=w.paint('Rice paste resist','ffe8b9',.87,.01,.15)
    cloth=w.paint('Yarn dye','fff6e5',.89,.01,.071)
    cloth['dye']=True
    ochre=w.paint('Saffron','e7af51',.78,.01,.145)
    braid=w.paint('Braided red silk','b42621',.48,.07,.15)
    def panel(x, v, lift=0):
        # Side pleats deepen towards the free edge. Keep the centre
        # comparatively taut where the white resist pattern is printed.
        fold = x*x*(.046*sin(24*x+.89*v)+.019*cos(37*x-1.3*v))
        sag = .116*(1-x*x)
        return (x*(1+.028*v),.087+.051*v+fold*(.46+.54*v)+.032*sin(pi*v)+lift,
                -.024-sag-(.635-.16*x*x)*v+.018*sin(11*x+v)*v)
    bands = (0,.045,.071,.3,.55,.79,.84,.9,.924,1)
    for i in range(32):
        a,b = i/16-1, (i+1)/16-1
        for j,(lo,hi) in enumerate(zip(bands,bands[1:])):
            mat = ochre if j == 1 else cream if j in (5,7) else cloth
            w.sheet(mat,[panel(x,v) for x,v in ((a,lo),(b,lo),(b,hi),(a,hi))],(0,1,0))
    plum(w,lambda x,z: panel(x,.426-z/.635,.007),cream,ochre,.222)
    w.finish('01 • Gathered hem and reserved plum blossom')
    for s in (-1,1):
        x=.875*s
        w.tube(ochre,[(x,-.052,-.06),(x,-.051,.011),(x,.057,.012),panel(x,.085,.013)],.015,6)
        p=panel(x,.089,.014)
        for j in (-1,1):
            q=(p[0]+j*.036,p[1]+.024,p[2]-.09)
            w.rod(braid,p,q,.012,5)
            w.rod(w.brass,q,(q[0],q[1],q[2]-.025),.018,6)
            w.loft(braid,[[(q[0]+r*cos(i*tau/7),q[1]+r*sin(i*tau/7),q[2]-h)
                           for i in range(7)] for r,h in ((.03,.113),(.013,.02))])
    w.finish('02 • Knotted silk and tassels')


def rings(x,y,r,z,n):
    return [(x+r*cos(i*tau/n),y+r*sin(i*tau/n),z) for i in range(n)]


def wagasa():
    """Three folded paper parasols in a salt-glazed stoneware stand."""
    w=Joiner('和傘')
    blue=w.paint('Cobalt glaze','263948',.24,.14,.061)
    celadon=w.paint('Ash glaze','8baf98',.26,.08,.08)
    w.loft(blue,[rings(0,0,r,z,16) for r,z in ((.129,0),(.144,.036),(.151,.397),
        (.141,.466),(.16,.475),(.16,.507),(.134,.511),(.127,.407))])
    for z,h,r in ((.038,.012,.146),(.33,.024,.152),(.374,.009,.154),(.49,.016,.162)):
        w.loft(celadon,[rings(0,0,r,u,16) for u in (z,z+h)],False)
    w.finish('01 • Ash dipped rim and foot')
    for j,(s,t,h,c) in enumerate([(-1,-.49,1.21,'bb2820'),(.09,1,1.124,'e3b77e'),(1,-.42,1.303,'792331')]):
        paper=w.paint('Oiled paper %d'%j,c,.54,.02,.135)
        def centre(z):
            d=.081+(z-.46)*.254
            return s*d,t*d,z
        def fold(z,r):
            x,y,_=centre(z)
            return [(x+(r if i%2 else .72*r)*cos(i*tau/20+z*.51),
                     y+(r if i%2 else .72*r)*sin(i*tau/20+z*.51),z) for i in range(20)]
        w.loft(paper,[fold(z,r) for z,r in ((.412,.03),(h-.57,.046),(h-.379,.093),(h-.347,.078))])
        w.loft(w.inner,[fold(h-.422,.091),fold(h-.394,.096)],False)
        w.rod(w.inner,centre(h-.36),centre(h),.016,8)
        w.rod(w.wood,centre(h-.309),centre(h-.164),.017,8)
        for z in (h-.16,h-.033):
            w.rod(w.brass,centre(z),centre(z+.018),.019,8)
        w.tube(w.brown,[centre(h),centre(h+.059),(s*.36,t*.36,h-.018),centre(h-.035)],.006,4)
        w.finish('%02d • Waxed folds and lacquer handle'%(2+j))


def komodaru():
    """Straw-wrapped sake cask with a branded belly, on a low cedar trestle."""
    w=Joiner('菰樽')
    straw=w.paint('Split rice straw','ce9e55',.84,.012,.12)
    cream=w.paint('Bleached straw','f1dbab',.82,.013,.125)
    ink=w.paint('Sumi','1c2230',.91,.004)
    red=w.paint('Vermilion','bc2f1d',.82,.03,.13)
    for s in (-1,1):
        w.box(w.brown,s*.215,0,.144,.092,.494,.288,.009)
        w.box(w.wood,0,s*.152,.304,.706,.298,.065,.009)
    w.box(w.cedar,0,0,.135,.603,.093,.091)
    w.finish('01 • Cedar cradle')
    w.loft(cream,[rings(0,0,r,z,24) for z,r in ((.336,.253),(.42,.277),(.775,.277),(.853,.254))])
    for z,r in ((.356,.277),(.405,.286),(.788,.286),(.833,.277)):
        w.loft(straw,[rings(0,0,r+d,z+h,24) for d,h in ((-.022,-.022),(0,-.013),(0,.013),(-.022,.022))],False)
    for j in range(16):
        a=(j+.5)*tau/16
        x,y=.28*sin(a),.28*cos(a)
        if y>0 and abs(x)<.202:
            continue
        w.rod(straw,(x,y,.354),(x,y,.838),.013,5)
    w.finish('02 • Straw sacking and rope hoops')
    def point(x,z):
        return .284*sin(x/.28),.284*cos(x/.28),.595+z
    plum(w,point,ink,red,.159)
    for s in (-1,1):
        for j in range(5):
            x=s*(.182+j*.022)
            w.sheet(red if j%2 else ink,[point(x+s*u,z) for u,z in
                    ((0,-.121),(.013,-.145),(.016,.123),(.002,.145))],(0,1,0))
    w.finish('03 • Printed straw')
