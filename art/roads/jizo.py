"""A little wayside Jizō with hand-folded bib, sheltered by a split cedar gable.

The stonework extends under the sloping forest floor. The front is Blender +Y.
"""
from math import cos, sin, pi, tau, sqrt
from pathlib import Path
import runpy
from mathutils import Vector


KIT = runpy.run_path(str(Path(__file__).with_name('belfry.py')), init_globals={'TOOLS_ONLY': True})
Workshop = KIT['Workshop']
X, Y, Z, SIGNS = [KIT[k] for k in ('X', 'Y', 'Z', 'SIGNS')]


class Jizo(Workshop):
    def __init__(self):
        super().__init__('Ojizō-san', 4831)
        self.grain = self.finish('Warm granite', '999288', .88)
        self.skin = self.finish('Polished stone', 'b8afa1', .79, emit=.042)
        self.crease = self.finish('Chisel cut', '4d453d', .84)
        self.wear = self.finish('Worn stone', '797469', .94)
        self.bib = self.finish('Nichirin red', 'dc3828', .92, emit=.056)
        self.trim = self.finish('Hem', 'ff7543', .84)
        self.dye = self.finish('Dark thread', '9c2118', .93)
        self.ribbon = self.finish('Faded saffron', 'f4bb54', .78)
        self.cedar = self.finish('Restored cedar', '764426', .73)
        self.bar = self.finish('Cypress', 'ae6d3b', .69)
        self.wood = self.finish('Split timber', '5b3924', .83)
        self.board = [self.finish('Shakes '+str(k),c,.89)
                      for k,c in enumerate(['42372c','564534','463927','63513b','463c35'])]
        self.twig = self.finish('Bamboo', '887044')
        self.moss = [self.finish('Moss '+str(k),c,.93)
                     for k,c in enumerate(['47562d','637437','798240','375133'])]
        self.leaves = [self.finish('Leaf '+str(k),c,.87)
                       for k,c in enumerate(['345030','a7b446','578238','79963b'])]
        self.peel = self.finish('Satsuma', 'ff9326', .54)
        self.cup = self.finish('Cobalt glaze', '324572', .29)
        self.petal = self.finish('Aster', 'fff2d7', .53, emit=.11)

    def carve(self, mat, path, n=14, smooth=True):
        """Elliptic cross sections of the sculpture, with a wandering central axis."""
        for j,(x,y,z,w,d) in enumerate(path):
            ring=[(x+w*cos(tau*k/n),y+d*sin(tau*k/n),z) for k in range(n)]
            if j:
                self.join(mat,base,ring,origin,smooth)
            else:
                self.face(mat,ring,-Z)
            base,origin=ring,(x,y,z)
        self.face(mat,base,Z)

    def oval(self, mat, centre, dimensions, n=8, bands=4):
        x,y,z = centre
        a,b,c=dimensions
        self.carve(mat,[(x,y,z+c*sin(.457*pi*(2*j/bands-1)),
                         a*cos(.457*pi*(2*j/bands-1)),
                         b*cos(.457*pi*(2*j/bands-1))) for j in range(bands+1)],n)

    def pedestal(self):
        with self.part('01 • Lotus seat and carved mandorla'):
            self.block(self.wear,0,-.087,.309,.936,.745,.141,.058)
            self.spindle((0,-.069),[(.37,.385,self.shadow),(.396,.403,self.grain),
                          (.449,.397,self.wear),(.467,.333,self.grain),
                          (.542,.309,self.wear),(.588,.329,self.grain),
                          (.625,.326,self.grain)],16)
            for j in range(14):
                a = tau*j/14
                u=X*cos(a)+Y*sin(a)
                v=Z.cross(u)
                p=Vector((0,-.069,.416))
                for s in SIGNS:
                    self.face(self.grain,[p+u*.371,p+u*.339+v*s*.079+Z*.063,
                                         p+u*.314+Z*.166,p+u*.393+Z*.085],u)
            # Tall stone backing, with a softly pointed arch behind the head.
            arc=[(-.423,.4),(-.423,1.54),(-.402,1.768),(-.35,1.879),(-.257,1.965),
                 (-.131,2.024),(0,2.066),(.131,2.024),(.257,1.965),(.35,1.879),
                 (.402,1.768),(.423,1.54),(.423,.4)]
            a,b=[[(x,y,z) for x,z in arc] for y in (-.429,-.327)]
            self.face(self.shadow,a,-Y)
            self.face(self.wear,b,Y)
            for k in range(len(a)):
                self.face(self.grain,[a[k-1],b[k-1],b[k],a[k]],
                          (a[k-1][0]+a[k][0],0,a[k-1][2]+a[k][2]-2.3))
            self.pipe(self.grain,[(x,-.327,z) for x,z in arc],.021,6)
            halo=[(.387*cos(i*tau/26),-.313,1.621+.397*sin(i*tau/26)) for i in range(27)]
            self.pipe(self.edge,halo,.014,5,caps=False)

    def monk(self):
        with self.part('02 • Robe, sleeves and joined hands'):
            self.carve(self.grain,[(0,-.07,.623,.221,.191),(0,-.07,.701,.233,.205),
                       (0,-.08,.799,.204,.189),(0,-.079,1.015,.226,.213),
                       (0,-.087,1.251,.241,.205),(0,-.072,1.296,.197,.17),
                       (0,-.057,1.357,.141,.116),(0,-.05,1.426,.139,.106)],18)
            for sx in SIGNS:
                self.oval(self.skin,(.113*sx,.081,.643),(.082,.093,.059),10)
                self.carve(self.grain,[(.199*sx,.039,.792,.041,.049),
                          (.221*sx,.021,.84,.087,.085),(.221*sx,.037,1.011,.115,.145),
                          (.201*sx,.024,1.159,.117,.15),(.194*sx,-.01,1.236,.101,.113),
                          (.167*sx,-.036,1.286,.058,.081)],11)
                # Deep chisel grooves follow the folds on each sleeve.
                for j in range(3):
                    z=.903+.098*j
                    self.pipe(self.wear,[(sx*.319,.05,z+.037),(sx*.299,.119,z),
                                   (sx*.252,.168,z-.025),(sx*.206,.17,z-.015)],.012,5,True)
                self.pipe(self.grain,[(.246*sx,.084,1.038),(.196*sx,.171,1.025),(.138*sx,.218,1.014),
                                     (.094*sx,.23,1.047)], [.094,.098,.087,.073],10,True)
                self.carve(self.skin,[(sx*.09,.225,1.009,.032,.039),(.062*sx,.239,1.034,.038,.05),
                              (.031*sx,.252,1.089,.033,.063),(.024*sx,.269,1.174,.025,.052),
                              (.019*sx,.269,1.209,.016,.032),(.018*sx,.264,1.223,.009,.019)],10)
                self.oval(self.skin,(sx*.048,.293,1.089),(.024,.027,.048),7)
                for j in range(3):
                    yy=.247+j*.023
                    self.rod(self.wear,(sx*.059,yy,1.126),(sx*.036,yy,1.204),.0038,4)
                for j in range(3):
                    u=.051+j*.052
                    self.pipe(self.wear,[(sx*u,.122,.678),(sx*(u-.031),.123,.729),
                              (sx*(u-.008),.132,.822),(sx*(u+.01),.101,.875)],
                              [.005,.008,.007,.004],4,True)

        with self.part('03 • Sleeping eyes and smiling face'):
            self.oval(self.skin,(0,-.047,1.627),(.299,.291,.311),22,11)
            for sx in SIGNS:
                self.oval(self.grain,(sx*.284,-.054,1.568),(.055,.054,.109),10)
                self.oval(self.wear,(sx*.299,-.006,1.568),(.024,.012,.069),8)
                self.oval(self.skin,(sx*.283,-.021,1.513),(.035,.044,.051))
            # The eyelids and mouth closely follow the curvature of the stone.
            def skin(x,z):
                return -.047+.291*sqrt(1-(x/.299)**2-((z-1.627)/.311)**2)
            for s in SIGNS:
                for brows in [False,True]:
                    path=[]
                    for i in range(7):
                        t=i/6
                        x=(.047+.129*t)*s
                        z=1.678+.022*sin(pi*t) if brows else 1.613-.019*sin(pi*t)
                        path.append((x,skin(x,z)-.004,z))
                    self.pipe(self.grain if brows else self.crease,path,
                              [.006,.009,.011,.011,.01,.009,.005],6,True)
            smile=[]
            for i in range(9):
                x=(i-4)*.017
                z=1.473+.022*(x/.068)**2
                smile.append((x,skin(x,z)-.004,z))
            self.pipe(self.crease,smile,.008,6,True)
            self.oval(self.skin,(0,.218,1.555),(.039,.041,.052),10)
            self.oval(self.edge,(0,.231,1.71),(.017,.014,.016))

    def cloth(self):
        with self.part('04 • Pleated votive bib, cap and sash'):
            for j in range(6):
                t=j/5
                ring=[]
                for i in range(25):
                    a=(i/24-.5)*pi
                    u=cos(a)
                    x=sin(a)*(.171+.017*t)
                    y=.055+(.102+.026*t)*u+.015*sin(a*16)*t
                    z=1.361-(.226+.249*u)*t+.013*sin(a*11)*t
                    ring.append(Vector((x,y,z)))
                if j:
                    for i in range(24):
                        self.face(self.bib,[last[i],last[i+1],ring[i+1],ring[i]],
                                  (ring[i].x,.091,0),True)
                last=ring
            self.pipe(self.trim,ring,.014,5)
            self.rod(self.dye,(0,-.06,1.309),(0,-.06,1.369),.209,18)
            self.rod(self.trim,(0,-.06,1.339),(0,-.06,1.363),.214,18)
            self.carve(self.bib,[(0,-.044,1.747,.287,.287),(0,-.044,1.82,.275,.269),
                                (.019,-.071,1.904,.218,.216),(.049,-.089,1.958,.12,.138),
                                (.054,-.095,1.984,.034,.05)],19)
            self.spindle((0,-.044),[(1.732,.285,self.dye),(1.75,.296,self.bib),
                                     (1.794,.292,self.bib),(1.801,.28,self.trim)],20,True)
            for i in range(28):
                x=.293*cos(tau*i/28)
                y=-.044+.293*sin(tau*i/28)
                self.rod(self.trim,(x,y,1.744),(x,y,1.792),.006,5)
            self.oval(self.dye,(.057,-.094,1.989),(.049,.047,.033))

    def canopy(self):
        with self.part('05 • Wedged joins & carved lintel'):
            for s in SIGNS:
                x=s*.704
                self.block(self.wear,x,-.232,.301,.231,.226,.244,.024)
                self.block(self.cedar,x,-.232,1.239,.121,.144,1.798,.014)
                for z in [.448,1.806,1.951]:
                    self.block(self.lip,x,-.232,z,.131,.153,.052,.009)
                    self.rod(self.edge,(x,-.18,z),(x,-.145,z),.018,6)
                self.beam(self.wood,(x,-.232,1.75),(x,.258,2.14),.086,.099)
                self.block(self.bar,x,-.188,2.047,.162,.268,.12,.021)
                self.block(self.cedar,x,0,2.127,.153,1.229,.097)
                self.block(self.bar,x,.542,2.138,.166,.032,.117)
            self.block(self.wood,0,-.232,.463,1.566,.07,.098)
            self.block(self.cedar,0,-.235,1.93,1.664,.089,.136)
            self.block(self.wood,0,.475,2.134,1.67,.123,.118)
            self.block(self.bar,0,.48,2.193,1.724,.147,.041)
            self.block(self.cedar,0,.417,2.398,.123,.092,.416)
            for s in SIGNS:
                self.beam(self.bar,(.437*s,.42,2.195),(.056*s,.42,2.553),.067,.065)
                self.beam(self.cedar,(0,.488,2.594),(.854*s,.488,2.096),.168,.129)
                self.beam(self.edge,(0,.577,2.608),(.854*s,.577,2.109),.032,.035)
            self.rod(self.lip,(0,.485,2.448),(0,.591,2.448),.117,10)
            self.rod(self.brass,(0,.586,2.448),(0,.602,2.448),.063,9)
        with self.part('06 • Split-cedar canopy with mossy ends'):
            self.block(self.lip,0,0,2.718,.183,1.427,.157,.018)
            self.block(self.edge,0,0,2.791,.135,1.434,.041)
            for s in SIGNS:
                # Overlap the upper courses slightly, preserving the irregular split edge.
                for j in range(3):
                    for k in range(10):
                        a=.319*j
                        b=a+.356+self.rng.uniform(-.016,.022)
                        y=(k-4.5)*.137
                        def roof(t):
                            return 2.714-.581*t-.026*j
                        self.beam(self.rng.choice(self.board),(s*a,y,roof(a)),(s*b,y,roof(b)),.136,.074)
                        if j==2 and self.rng.random()<.72:
                            self.oval(self.rng.choice(self.moss),(s*(b-.048),y,roof(b)+.058),
                                      (.052,.053,.025),6,2)
                for j in range(6):
                    y=(j-2.5)*.232
                    self.beam(self.cedar,(s*.021,y,2.597),(s*.988,y,1.996),.081,.077)
                self.beam(self.lip,(0,.691*s,2.713),(1.017,.691*s,2.074),.049,.078)
                self.beam(self.lip,(0,.691*s,2.713),(-1.017,.691*s,2.074),.049,.078)
        with self.part('07 • Paper votive and tassel'):
            self.light(-.585,.259,1.162,.465,2.092)
            self.block(self.wood,-.585,.315,2.172,.092,.457,.136)
            self.pipe(self.ribbon,[(-.585,.259,.977),(-.565,.257,.88),(-.586,.231,.791)],
                      [.011,.013,.029],6)
            self.rod(self.dye,(-.565,.257,.894),(-.565,.257,.88),.015,6)
    def garden(self):
        rng=self.rng
        with self.part('08 • Stream boulders and moss'):
            self.block(self.shadow,0,-.008,-.069,1.823,1.179,.48,.093)
            self.block(self.stone[4],0,-.008,.194,1.91,1.198,.137,.066)
            rocks=[]
            for j in range(21):
                a=tau*j/21
                x=1.041*cos(a)
                y=.598*sin(a)
                h=rng.uniform(.163,.42)*(.589 if y>.38 else 1)
                rocks.append((x,y,h,rng.uniform(.138,.197),rng.uniform(.104,.163)))
            for x,y,h,w,d in rocks:
                levels=[(-.173,.72),(.077,.995),(h*.821+.02,.895),(h,.563)]
                for j,(z,r) in enumerate(levels):
                    ring=[]
                    for i in range(7):
                        a=i*tau/7
                        ring.append(Vector((x+cos(a)*w*r*rng.uniform(.92,1.13),
                                            y+sin(a)*d*r*rng.uniform(.92,1.13),
                                            z+rng.uniform(-.008,.008))))
                    if j:
                        self.join(rng.choice(self.stone) if j<3 else rng.choice(self.moss),
                                  last,ring,(x,y,levels[j-1][0]))
                    else:
                        self.face(self.shadow,ring,-Z)
                    last=ring
                self.face(rng.choice(self.moss),ring,Z)
                if h>.2:
                    self.oval(rng.choice(self.moss),(x,y,h),(.085,.065,.027),6,2)
        with self.part('09 • Broad ferns and stems'):
            for s in SIGNS:
                for j in range(3):
                    base=Vector((s*rng.uniform(.811,.949),(j-1)*.388,.214))
                    for i in range(9):
                        a=tau*i/9+rng.random()
                        u=X*cos(a)+Y*sin(a)
                        v=Z.cross(u)
                        reach=rng.uniform(.154,.262)
                        h=rng.uniform(.107,.469)
                        mid=base+reach*.578*u+Z*h*.84
                        tip=base+reach*u+Z*h*.736
                        for side in SIGNS:
                            end=mid+v*side*.043-Z*.036
                            self.face(rng.choice(self.leaves),[base,end,mid],Z)
                            self.face(rng.choice(self.leaves),[mid,end,tip],Z)
                    if j==2:
                        for i in range(4):
                            pos=base+Vector((rng.uniform(-.102,.101),rng.uniform(-.07,.07),rng.uniform(.26,.454)))
                            self.rod(self.leaves[1],base,pos,.005,4)
                            for k in range(6):
                                u=X*cos(tau*k/6)+Z*sin(tau*k/6)
                                v=Y.cross(u)
                                self.face(self.petal,[pos,pos+u*.032+v*.015,pos+u*.044,
                                                     pos+u*.032-v*.015],Y)
                            self.rod(self.brass,pos-Y*.006,pos+Y*.007,.013,6)

    def offerings(self):
        with self.part('10 • Fruit, glazed water bowl & incense'):
            self.block(self.cedar,0,.411,.311,.507,.236,.093,.017)
            self.block(self.bar,0,.411,.375,.587,.254,.044,.019)
            self.spindle((-.151,.428),[(.396,.042,self.cup),(.423,.053,self.cup),(.496,.074,self.cup),
                         (.51,.076,self.ivory),(.51,.066,self.ivory),(.484,.064,self.cup)],10)
            for x,y,z in [(.141,.464,.461),(.212,.379,.467),(.064,.356,.46),(.13,.408,.543)]:
                self.oval(self.peel,(x,y,z),(.064,.059,.057))
                self.rod(self.leaves[0],(x,y,z+.048),(x,y,z+.061),.013,4)
            self.spindle((.499,.298),[(.261,.118,self.edge),(.28,.076,self.edge),
                          (.399,.115,self.lip),(.417,.111,self.brass)],9)
            for j in range(3):
                x=.467+j*.034
                self.rod(self.twig,(x,.294,.417),(x,.32,.629),.005,5)
                self.rod(self.fire,(x,.32,.628),(x,.321,.64),.007,5)

    def build(self):
        self.garden()
        self.pedestal()
        self.monk()
        self.cloth()
        self.canopy()
        self.offerings()


Jizo().build()
