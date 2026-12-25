"""Joinery for the exposed ends of houses, with +Y facing the square and Z up."""
from math import cos, sin, sqrt, pi, tau
from pathlib import Path
import runpy

ART = Path(__file__).resolve().parent.parent
Kawara = runpy.run_path(str(ART/'kawara.py'))['Kawara']
Workshop = runpy.run_path(str(ART / 'roads/coachworks.py'))['Workshop']


class Joiner(Workshop):
    def __init__(self, label):
        super().__init__(label)
        # Workshop.finish resets the vertex arrays. Preserve the palette
        # across the separately editable parts of each assembly.
        if hasattr(self, 'cedar'):
            return
        self.cedar = self.paint('Oiled cedar', 'ffe4c0', .51, .035)
        self.cedar['dye'] = True
        self.brown = self.paint('Chestnut', '633628', .59, .045)
        self.inner = self.paint('Rebate', '301d20', .62, .03)
        self.wood = self.paint('Planed ends', 'c38149', .56, .034, .083)
        self.red = self.paint('Bengara', 'a04728', .45, .05)
        self.copper = self.paint('Verdigris', '546259', .5, .54)
        self.brass = self.paint('Antique brass', 'd7a054', .35, .66, .11)
        self.iron = self.paint('Blackened iron', '382a2c', .51, .68)
        self.tile = [self.paint('Ibushi %d'%i,c,.38,.28) for i,c in enumerate(
            ('36333b','5b5760','4b4753','66606a'))]

    def boss(self, x, y, z, r):
        """Petalled nail cover, holding a hammered bronze centre."""
        self.rod(self.iron,(x,y-.012,z),(x,y+.015,z),1.09*r,12)
        for i in range(6):
            a = i*tau/6
            def pt(u,v):
                return x+r*(u*cos(a)-v*sin(a)), y+.017, z+r*(u*sin(a)+v*cos(a))
            self.sheet(self.brass,[pt(u,v) for u,v in ((.17,0),(.68,-.31),(.99,0),(.68,.31))],(0,1,0))
        self.rod(self.brass,(x,y+.011,z),(x,y+.036,z),.27*r,8)


def hafu():
    """8.4 metre tile span. Origin at the level of the bottom of the roof."""
    w = Joiner('破風')
    lime = w.paint('Shikkui','e2c8a5',.85,.012,.074)
    w.sheet(lime,[(-3.67,.014,.238),(0,.014,2.093),(3.67,.014,.238)],(0,1,0))
    w.box(w.brown,0,.042,.144,7.34,.096,.254)
    w.box(w.cedar,0,.105,.259,7.56,.184,.183,.014)
    w.box(w.wood,0,.186,.316,7.62,.043,.037,.008)
    w.box(w.inner,0,.073,.06,7.35,.158,.078)
    w.box(w.brown,0,.107,1.623,.196,.209,.906)
    for s in (-1,1):
        # Half-timbered infill and paired projecting beam ends.
        for j,dist in enumerate((.81,1.74,2.67)):
            top = 2.1 - dist*.5
            x = s*dist
            w.box(w.cedar,x,.077,(top+.274)/2,.134,.151,top-.274)
            w.box(w.brown,x,.142,.426,.412,.258,.126)
            w.box(w.red,x,.239,.509,.256,.272,.118)
            w.box(w.inner,x,.334,.492,.222,.144,.215,.018)
            w.box(w.wood,x,.408,.495,.175,.022,.163,.009)
            w.rod(w.iron,(x,.411,.495),(x,.437,.495),.031,8)
        w.bar(w.brown,(s*.755,.104,.317),(s*1.82,.104,1.128),.107,.135)
        w.bar(w.wood,(s*.797,.161,.323),(s*1.77,.161,1.066),.026,.024)
        w.bar(w.cedar,(s*1.825,.103,.332),(s*2.643,.103,.746),.109,.117)
    w.finish('01 • Lime infill, tie beam and exposed through-tenons')

    # Recessed mushiko-style vent with a deep lintel and vertical bars.
    w.box(w.inner,0,.07,.813,1.479,.087,.887)
    vent = w.paint('Interior glow', 'c97836', .91, .02, .27)
    for j in range(-5,6):
        x=j*.132
        w.box(w.cedar,x,.168,.792,.052,.119,.834,.009)
        w.box(w.wood,x-.018,.22,.792,.012,.022,.808)
        if j < 5:
            for k in range(3):
                w.box(vent,x+.065,.119,.479+k*.279,.061,.015,.204)
    for h in (.387,1.207):
        w.box(w.brown,0,.151,h,1.615,.27,.089,.018)
        w.box(w.red,0,.291,h+.032,1.661,.033,.039)
    w.box(w.copper,0,.198,1.309,1.938,.437,.094,.018)
    w.box(w.brass,0,.413,1.282,1.925,.025,.023)
    w.finish('02 • Attic grille and copper drip moulding')

    for s in (-1,1):
        # Layered bargeboard. Individual curved half tiles overhang the
        # reed underlay. Stepped lips cast an edge beneath each course.
        for y,h,thick,wide,m in (
            (.207,-.14,.458,.282,w.inner),(.432,-.126,.083,.232,w.cedar),
            (.481,-.202,.048,.035,w.wood),(.493,-.046,.033,.052,w.red),
            (.252,.015,.536,.082,w.tile[0])):
            w.bar(m,(0,y,2.1+h),(4.205*s,y,h),thick,wide)
        for i in range(15):
            def tube_point(dx,y,z):
                x=(i+dx)*.281
                return x*s,y,2.1-.5*x+z
            w.rod(w.tile[(i*7+1)%4],tube_point(-.05,.419,.086),tube_point(1.097,.419,.103),.103,8)
            w.rod(w.tile[1],tube_point(.033,.419,.102),tube_point(.166,.419,.102),.113,8)
        for j in range(6):
            x=s*(.57+j*.632)
            h=2.1-abs(x)*.5
            w.box(w.brown,x,.207,h-.269,.143,.447,.193)
            w.box(w.wood,x,.429,h-.313,.133,.026,.094)
        w.rod(w.tile[0],(4.214*s,.419,-.028),(4.214*s,.544,-.028),.164,12)
        w.boss(4.214*s,.55,-.028,.097)
    w.finish('03 • Layered bargeboards and rolled smoked tile')

    # Joined ridge stop with a curved apron. The original game ridge
    # ends at 50 cm. This finial projects just beyond its end.
    for s in (-1,1):
        x=s*.327
        w.box(w.tile[0],x,.429,2.218,.413,.245,.166,.049,2)
        w.rod(w.tile[1],(x,.227,2.253),(x,.572,2.253),.149,12)
        w.rod(w.tile[3],(x,.532,2.253),(x,.596,2.253),.107,12)
        w.rod(w.tile[0],(x,.581,2.253),(x,.607,2.253),.065,10)
    w.box(w.tile[0],0,.387,2.291,.545,.391,.51,.094,2)
    w.rod(w.tile[2],(0,.151,2.434),(0,.598,2.434),.24,16)
    w.rod(w.tile[0],(0,.575,2.426),(0,.619,2.426),.177,16)
    w.boss(0,.625,2.426,.111)
    # Suspended gegyo under the ridge, with flanking wave cutouts.
    outline=[(-.05,1.388),(.176,1.547),(.144,1.661),(.376,1.729),(.462,1.851),
             (.234,1.834),(.134,2.042),(-.134,2.042),(-.234,1.834),
             (-.462,1.851),(-.376,1.729),(-.144,1.661),(-.176,1.547)]
    w.loft(w.cedar,[[(x,y,h) for x,h in outline] for y in (.579,.459)])
    w.boss(0,.586,1.768,.163)
    w.finish('04 • Onigawara and carved ridge pendant')


def tsumado():
    """Two sliding leaves under a pierced fanlight. Room remains visible."""
    w = Joiner('妻窓')
    # Set the meeting rails on separate tracks. The front sliding
    # screen on the right is pulled back by a third of its width.
    for s in (-1,1):
        w.box(w.cedar,s*1.029,.021,.993,.102,.146,2.188,.009)
        w.box(w.wood,s*.972,.072,.991,.021,.036,1.956)
        w.box(w.inner,0,.05,.953+s*.974,2.173,.118,.096)
    w.box(w.brown,0,.074,.009,2.218,.207,.087,.013)
    w.box(w.copper,0,.149,.051,2.206,.081,.024)
    w.box(w.wood,0,.157,1.911,2.15,.046,.033)
    w.box(w.cedar,0,.108,1.98,2.239,.19,.089)
    # A short open diamond grille across the transom.
    for i in range(11):
        x=(i-5)*.181
        for s in (-1,1):
            w.bar(w.red,(x-.093*s,.089+s*.012,2.023),(x+.093*s,.089+s*.012,2.267),.024,.029)
    w.box(w.inner,0,.078,2.269,2.145,.177,.067)
    w.finish('01 • Twin tracks and open diamond fanlight')

    for i,(a,c,y) in enumerate(((-.983,-.351,.055),(-.395,.228,.103),(.413,.988,.059),(.242,.824,.135))):
        x=(a+c)*.5
        for u in (a,c):
            w.box(w.brown if i%2 else w.cedar,u,y,.986,.045,.061,1.866)
        for z,h in ((.091,.072),(.67,.032),(1.587,.033),(1.887,.052)):
            w.box(w.brown,x,y,z,c-a,.044,h)
        if i in (0,3):
            for j in (-1,0,1):
                u=x+(c-a)*.26*j
                w.box(w.cedar,u,y+.009,.976,.019,.021,1.734)
            for j in (0,1,3,4):
                w.box(w.brown,x,y+.019,.236+j*.327,c-a,.019,.021)
            for j in (-1,1):
                w.box(w.wood,x+(c-a)*j*.245,y+.026,.321,.019,.023,.418)
        if i == 1 or i == 3:
            u = c if i == 1 else a
            w.box(w.iron,u,y+.034,.913,.051,.019,.206,.006)
            w.box(w.brass,u,y+.047,.917,.016,.012,.11)
    w.finish('02 • Overlapping kōshi screens and bronze finger pulls')


def hisashi():
    """A 6.86 metre pent eave, reaching 71 cm out from the wall."""
    w = Joiner('庇')
    glow = w.paint('Warm underside','d7834d',.71,.054,.36)
    # Projecting rafters and separate tongue-and-groove soffit boards.
    for j in range(4):
        y=.095+j*.151
        w.box(w.brown if j%2 else w.inner,0,y,.004-y*.104,6.969,.153,.061)
        w.box(glow,0,y+.062,-.03-y*.104,6.974,.017,.02)
    for i in range(-11,12):
        x=i*.306
        w.bar(w.cedar,(x,.044,-.047),(x,.642,-.127),.092,.118)
        w.box(w.wood,x,.653,-.129,.083,.027,.086)
        if i % 5 == 0:
            w.box(w.brown,x,.166,-.139,.273,.352,.164)
            w.box(w.red,x,.244,-.096,.448,.234,.114)
            w.box(w.wood,x,.35,-.129,.232,.051,.073)
    # A thin dark fascia with a line of warm reflected light.
    w.box(w.inner,0,.583,-.034,7.028,.134,.141)
    w.box(glow,0,.656,-.064,7.029,.025,.024)
    w.box(w.copper,0,.659,.031,7.052,.046,.049)
    w.finish('01 • Boarded soffit and projecting rafters')

    # The concave pan and half-round cap tiles have distinct thickness
    # at the drip edge. Ridge lips repeat in staggered grey glazes.
    w.box(w.tile[0],0,.338,.049,7.027,.663,.075)
    tiles = Kawara(w)
    for i in range(25):
        x=.285*(i-12)
        tiles.roll(i,x,(.035,.173),(.714,.079),.089,n=7)
        tiles.end(i,x,.778,.076,.106,n=15)
    for s in (-1,1):
        w.bar(w.brown,(s*3.51,0,.111),(s*3.51,.687,.052),.063,.169)
        w.bar(w.wood,(s*3.546,0,.111),(s*3.546,.687,.052),.027,.048)
    tiles.finish('02 • Overlapping tiled lip and round eave caps')
