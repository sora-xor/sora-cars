"""Rain and sun protection for Hakone and Nikkō. Metres, +Y to the street."""
from math import cos, sin, pi, tau, hypot
from pathlib import Path
import runpy

import bpy

ART = Path(__file__).resolve().parent.parent
Joiner = runpy.run_path(str(ART/'hashira/fittings.py'))['Joiner']


class Smith(Joiner):
    """Rolled copper has continuous highlights except at soldered joints."""
    def __init__(self,label):
        super().__init__(label)
        self.smooth = set()
        if hasattr(self,'patina'):
            return
        self.patina = self.paint('Green copper','567267',.46,.47,.068)
        self.flashing = self.paint('Turned hem','94997d',.32,.64,.142)
        self.sheeting = self.paint('Patinated seam','385251',.46,.47,.031)
        self.bronze = self.paint('Cast bronze','6d4837',.37,.58,.091)
        self.nail = self.paint('Rubbed edge','d4994e',.32,.64,.156)
        self.ash = self.paint('Fir end grain','ce8a4e',.56,.042,.107)
        self.tallow = self.paint('Darkened iron','28242a',.45,.47,.033)

    def soft(self,mat,rings):
        start=len(self.faces)
        self.loft(mat,rings,False)
        self.smooth.update(range(start,len(self.faces)))

    def turn(self,mat,x,y,profile,n=12):
        self.soft(mat,[[(x+r*cos(j*tau/n),y+r*sin(j*tau/n),z)
                         for j in range(n)] for r,z in profile])

    def finish(self,title):
        name,smooth = self.label+' / '+title,self.smooth
        super().finish(title)
        mesh=bpy.context.collection.objects[name].data
        for i in smooth:
            mesh.polygons[i].use_smooth=True


def hanaakari():
    """Six warm paper lights in a brass cage with a turned bottom finial."""
    w=Smith('花灯')
    light=w.paint('Oiled washi','ffba68',.71,.012,1.2)
    vermilion=w.paint('Dyed border','b2271a',.74,.03,.61)
    red=w.paint('Lacquer','8e3528',.47,.072,.087)
    # A carved shoulder reaches the wall, and the brass eye is just
    # forward of the bottom edge of the wooden arm.
    arm=[(-.492,.024),(.127,.024),(.164,-.012),(.156,-.053),(.118,-.089),
         (.063,-.084),(.052,-.072),(-.182,-.072),(-.236,-.105),(-.276,-.158),
         (-.32,-.163),(-.341,-.194),(-.38,-.221),(-.492,-.221)]
    w.loft(w.cedar,[[(u,y,z) for y,z in arm] for u in (.062,-.062)])
    w.box(w.brown,0,-.453,-.113,.218,.096,.26,.02)
    w.box(w.ash,0,-.413,-.228,.222,.087,.054)
    w.box(w.bronze,0,.093,-.039,.142,.041,.13)
    for s in (-1,1):
        w.bar(w.brown,(s*.064,-.402,-.175),(s*.064,-.226,-.035),.022,.041)
        w.rod(w.nail,(s*.055,.094,-.039),(s*.077,.094,-.039),.013,6)
        w.rod(w.nail,(s*.055,-.349,-.105),(s*.074,-.349,-.105),.024,8)
        w.box(w.brown,s*.067,-.194,-.008,.016,.397,.025)
    w.box(w.ash,0,.156,-.033,.099,.019,.042,.008)
    w.rod(w.tallow,(0,0,-.183),(0,0,-.064),.016,7)
    w.rod(w.bronze,(0,0,-.123),(0,0,-.073),.029)
    w.finish('01 • Scrolled beam with mortise plate and pegs')

    # The six broad copper panels flare into upturned corners. A raised
    # bead follows each perimeter seam and encloses the pierced soffit.
    def hexagon(r,z):
        return [(r*cos(t),r*sin(t),z) for t in (i*tau/6 for i in range(6))]
    def roof(r,z,lift):
        points=[]
        for i,(x,y,h) in enumerate(hexagon(r,z)):
            u,v,_=hexagon(r,z)[(i+1)%6]
            points.extend(((x,y,h+lift),((x+u)/2,(y+v)/2,h)))
        return points
    w.loft(w.bronze,[roof(.271,-.291,.019),roof(.28,-.279,.022),
                    roof(.185,-.253,.008),roof(.1,-.21,.002),roof(.053,-.16,0)])
    w.loft(w.nail,[roof(.271,-.294,.019),roof(.282,-.285,.022)],False)
    for j in range(6):
        t=j*pi/3
        points=[(r*cos(t),r*sin(t),z) for r,z in ((.05,-.16),(.104,-.204),(.181,-.238),(.267,-.256),(.298,-.237))]
        w.tube(w.patina,points,.012,5)
    w.turn(w.nail,0,0,[(.066,-.183),(.057,-.161),(.054,-.15),(.029,-.138)])
    w.loft(w.tallow,[hexagon(.213,-.329),hexagon(.224,-.3),hexagon(.221,-.287)])
    w.loft(red,[hexagon(.218,-.314),hexagon(.222,-.307)],False)
    w.finish('02 • Six-fold copper canopy with raised standing seams')

    # Panels are tangent to the frame. Leave the round mon bright
    # behind a five-petalled plum on each face of the lantern.
    w.loft(light,[hexagon(.178,-.71),hexagon(.204,-.298)],False)
    for i in range(6):
        t=tau*(i+.5)/6
        def panel(u,h,d=.004):
            r=.15416+.05465*(h+.71)+d
            return r*cos(t)-u*sin(t),r*sin(t)+u*cos(t),h
        normal=(cos(t),sin(t),-.055)
        def strip(m,a,b,h,k,d):
            w.sheet(m,[panel(u,v,d) for u,v in ((a,h),(b,h),(b,k),(a,k))],normal)
        for h in (-.675,-.36):
            strip(vermilion,-.098,.098,h-.021,h+.021,.003)
            strip(w.nail,-.094,.094,h-.004,h+.004,.005)
        w.bar(w.tallow,panel(.086,-.698),panel(.099,-.307),.016,.024)
        for sign in (-1,1):
            strip(w.bronze,sign*.072,sign*.077,-.68,-.342,.005)
        for j in range(14):
            a,b=tau*j/14,tau*(j+1)/14
            w.sheet(red,[panel(r*cos(v),-.508+r*sin(v),.006) for r,v in
                         ((.054,a),(.054,b),(.062,b),(.062,a))],normal)
        for j in range(5):
            a=j*tau/5+pi/2
            w.sheet(w.tallow,[panel(r*cos(a+v),-.508+r*sin(a+v),.006)
                              for r,v in ((.009,-.24),(.037,-.48),(.048,-.27),
                                          (.047,.25),(.036,.49),(.009,.24))],normal)
    w.loft(w.bronze,[hexagon(.141,-.749),hexagon(.196,-.715),hexagon(.196,-.689)])
    w.loft(w.nail,[hexagon(.196,-.704),hexagon(.198,-.697)],False)
    w.turn(w.tallow,0,0,[(.043,-.798),(.051,-.778),(.115,-.747)],10)
    w.turn(w.nail,0,0,[(.006,-.856),(.027,-.837),(.034,-.811),(.024,-.795),(.044,-.782)],10)
    w.finish('03 • Plum-blossom screens, foot casting and pendant drop')


def misu():
    """A hanging summer screen. Reed slats are separate all the way across."""
    w=Smith('御簾')
    dark=w.paint('Indigo edging','473342',.84,.016,.158)
    tape=w.paint('Faded woven line','ad6748',.73,.029,.23)
    thread=w.paint('Twine','513422',.84,.017,.14)
    reeds=[w.paint('Reed %d'%i,c,.77,.018,g)
           for i,(c,g) in enumerate((('9d6034',.119),('c68548',.174),
                        ('d8a05d',.219),('b17945',.23),('dda646',.148)))]
    # The slats sag between the tied edges. The open areas between them
    # reveal the bright paper sash at the back of the room.
    def reed(x,t,d=0):
        return x,.021+.023*t+.045*t*t+d,-.031-.843*t+.029*t*x*x
    for j in range(28):
        lo=j/28
        for s in (-1,1):
            for a,b,c,d,m in ((lo,lo+.009,.002,.011,reeds[(j+3)%5]),
                              (lo+.009,lo+.025,.011,.005,reeds[(j*j+j//4)%5])):
                w.sheet(m,[reed(x,t,v) for x,t,v in
                      ((0,a,c),(s*1.039,a,c),(s*1.039,b,d),(0,b,d))],(0,1,0))
    for s in (-1,1):
        for x,r,d,m in ((.26,.006,.013,thread),(.646,.006,.013,thread),
                         (.962,.009,.013,thread),(1.017,.045,.014,dark),
                         (1.046,.006,.017,tape),(.986,.008,.017,tape)):
            for j in range(4):
                w.sheet(m,[reed(s*(x+u),t,d) for u,t in
                        ((-r,j/4),(r,j/4),(r,(j+1)/4),(-r,(j+1)/4))],(0,1,0))
        for j in range(9):
            t=(.42+j)/9
            w.sheet(reeds[2],[reed(s*(1.017+u),t+v,.018) for u,v in
                    ((-.014,0),(0,-.021),(.014,0),(0,.021))],(0,1,0))
    w.finish('01 • Split reed, knotted warp and sewn indigo binding')

    # The roll at the foot of the shade bows slightly between two cords.
    w.box(w.cedar,0,.018,-.031,2.156,.083,.077,.008)
    w.box(w.nail,0,.064,-.009,2.137,.008,.009)
    for r,z,m in ((.057,-.835,reeds[3]),(.041,-.906,reeds[1])):
        w.soft(m,[[(x,.103+r*cos(t),z+.024*x*x+r*sin(t)) for t in (j*tau/12 for j in range(12))]
                  for x in (-1.047,-.53,0,.53,1.047)])
        for s in (-1,1):
            w.rod(dark,(1.038*s,.103,z+.024),(1.065*s,.103,z+.024),r*1.022,10)
    for s in (-1,1):
        x=s*.653
        w.rod(thread,(x,.112,-.817),(x,.112,-.97),.013,6)
        w.rod(w.bronze,(x,.025,-.03),(x,.025,.093),.017,6)
        w.box(tape,x,.061,-.035,.044,.012,.076)
        w.tube(thread,[(x,y,z) for y,z in ((.166,-.814),(.164,-.872),(.13,-.93),
                      (.09,-.948),(.046,-.899),(.041,-.821))],.011,5)
        w.rod(w.nail,(x,.112,-.963),(x,.112,-.994),.019,6)
    w.finish('02 • Lift cords, bronze eyelets and double roll')


def amadoi():
    """A 2.40 m run of folded copper below the ends of the clay tiles."""
    w=Smith('雨樋')
    copper=w.paint('Streaked copper','687764',.46,.47,.077)
    # A continuous trough, with the hem curled away from the lip. The
    # dark internal return and irregular solder line catch the rain.
    def along(m,a,b,profile,caps=False):
        w.loft(m,[[(x,y,z) for y,z in profile] for x in (a,b)],caps)
    basin=[(-.031,.004),(-.021,-.064),(-.002,-.095),(.032,-.116),
           (.067,-.119),(.102,-.11),(.129,-.086),(.14,-.042),(.14,-.015)]
    along(w.patina,-1.2,1.2,basin)
    along(w.flashing,-1.2,1.2,[(.131,-.032),(.15,-.036),(.158,-.024),
                              (.15,-.011),(.126,-.009),(.119,-.022)])
    along(w.sheeting,-1.2,1.2,[(-.029,.001),(-.014,-.073),(.029,-.11),
                              (.091,-.105),(.125,-.074),(.138,-.014)][::-1])
    w.box(w.iron,0,-.041,-.101,2.397,.112,.091)
    w.box(w.ash,0,.011,-.136,2.398,.021,.015)
    # Joints and hangers. Narrow streaks follow the direction of runoff.
    for j in range(3):
        x=(j-1)*.8
        w.box(w.tallow,x,-.05,-.079,.065,.179,.108)
        band=[(.04,-.122),(.096,-.118),(.132,-.093),(.149,-.056),(.15,-.025),
              (.156,-.025),(.158,-.059),(.14,-.101),(.097,-.128),(.04,-.132)]
        along(w.bronze,x-.024,x+.024,band[::-1],True)
        w.rod(w.nail,(x,.152,-.053),(x,.165,-.053),.015,6)
        m=copper if j%2 else w.sheeting
        along(m,x+.304,x+.321,[(u+.002,v-.002) for u,v in basin])
        for k in range(3):
            dx=x-.109-.047*k
            lower=-.068-.008*((j*3+k)%4)
            w.sheet(m,[(dx,.143,-.036),(dx+.024,.143,-.036),
                       (dx+.007,.133,lower),(dx+.003,.133,lower)],(0,1,0))
    w.finish('01 • Half-round gutter, curled edge, seams and riveted hangers')


def shusui():
    """Flared rain collector with a round downpipe to the lower pent roof."""
    w=Smith('集水器')
    iron=w.paint('Oxidized copper','465751',.46,.47,.089)
    # A separate timber post stands outside the sash. The backing plates
    # of the pipe brackets bolt directly into the face of the post.
    w.box(w.cedar,0,-.186,-1.079,.147,.163,2.1,.011)
    w.box(w.brown,0,-.246,-.197,.23,.319,.235,.014)
    w.box(w.ash,0,-.137,-.183,.227,.124,.104)
    w.box(w.tallow,0,-.185,-2.048,.162,.172,.146,.008)
    for h in (-.403,-1.721):
        w.box(w.bronze,0,-.18,h,.159,.173,.089,.008)
        for s in (-1,1):
            w.rod(w.nail,(s*.072,-.155,h),(s*.089,-.155,h),.016,7)
    for s in (-1,1):
        w.bar(w.brown,(s*.035,-.196,-.458),(s*.035,-.41,-.121),.069,.072)
        w.box(w.inner,s*.067,-.109,-1.027,.02,.021,1.767)
    w.finish('01 • Stained upright, split knee and copper boot')
    # Square hopper tapering into a flute. The mouth sits immediately
    # beneath a break in the gutter. The raised bands follow the taper.
    def funnel(m,profile):
        w.loft(m,[[(x,y,z) for x,y in w.rect(0,.102,width,d,.023)]
                 for z,width,d in profile],False)
    funnel(w.patina,[(-.366,.131,.134),(-.305,.161,.17),(-.239,.282,.239),
                     (-.208,.305,.259),(-.14,.305,.259),(-.073,.358,.286)])
    funnel(w.flashing,[(-.119,.346,.28),(-.088,.374,.297),(-.072,.373,.296)])
    funnel(w.sheeting,[(-.215,.323,.262),(-.192,.324,.272)])
    funnel(w.bronze,[(-.321,.169,.174),(-.306,.178,.188)])
    w.box(w.iron,0,.095,-.097,.34,.268,.021,.019)
    for s in (-1,1):
        w.rod(w.nail,(s*.111,.221,-.146),(s*.111,.24,-.146),.014,6)
    w.boss(0,.235,-.162,.043)
    w.finish('02 • Splayed hopper, folded hem and embossed face')

    # Rolled tube with an offset shoe. Two shaped brackets hold the pipe
    # off the posts. The elbow and all slip joints are distinct profiles.
    w.turn(iron,0,.102,[(.054,-1.813),(.054,-.344)],14)
    for h in (-.41,-1.146,-1.776):
        w.turn(w.patina,0,.102,[(.054,h-.021),(.066,h-.012),(.066,h+.046),(.057,h+.053)])
        w.turn(w.flashing,0,.102,[(.067,h+.029),(.068,h+.046)])
    for h in (-.581,-1.423):
        w.box(w.tallow,0,-.002,h,.054,.207,.039)
        w.box(w.bronze,0,-.102,h,.185,.03,.115,.011)
        w.turn(w.bronze,0,.102,[(.06,h-.027),(.065,h-.023),(.065,h+.023),(.06,h+.027)])
        for s in (-1,1):
            w.box(w.bronze,s*.068,.095,h,.033,.027,.044)
            w.rod(w.nail,(s*.072,.074,h),(s*.072,.121,h),.009,6)
    curve=[(.102,-1.79),(.1,-1.877),(.072,-1.918),(.016,-1.962),
           (-.042,-1.985),(-.071,-2.021),(-.077,-2.057),(-.077,-2.118)]
    radial=[]
    for j,(y,h) in enumerate(curve):
        a,b=curve[max(0,j-1)],curve[min(len(curve)-1,j+1)]
        dy,dh=b[0]-a[0],b[1]-a[1]
        r=.055/hypot(dy,dh)
        radial.append([(.055*cos(t),y+r*dh*sin(t),h-r*dy*sin(t)) for t in (tau*i/12 for i in range(12))])
    w.soft(w.patina,radial)
    w.turn(w.flashing,0,-.077,[(.062,-2.128),(.062,-2.098),(.055,-2.095)])
    w.rod(w.tallow,(0,-.077,-2.119),(0,-.077,-2.105),.055,12)
    w.finish('03 • Lapped pipe, saddles, rolled joints and offset shoe')
