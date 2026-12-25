"""Pavilion of the stream. Small roofed water basin, Z up, open face to +Y."""
from math import cos, sin, tau, pi
from pathlib import Path
import runpy
from mathutils import Vector


KIT = runpy.run_path(str(Path(__file__).with_name('belfry.py')), init_globals={'TOOLS_ONLY': True})
Workshop = KIT['Workshop']
X, Y, Z, SIGNS = [KIT[k] for k in ('X', 'Y', 'Z', 'SIGNS')]


class Spring(Workshop):
    def __init__(self):
        super().__init__('Chōzuya', 1901)
        self.red = self.finish('Heart of cypress', 'b47a43')
        self.wood = self.finish('Seasoned cedar', '805030')
        self.deep = self.finish('Charred cedar', '4a3326')
        self.cap = self.finish('Copper sheets', '43645e', .46, .63)
        self.ridge = self.finish('Copper caps', '537c70', .41, .42)
        self.glaze = self.finish('Worn caps', '95b995', .33, .35)
        self.lip = self.finish('Flashing', '283a35', .49, .38)
        self.moss = self.finish('Moss', '576032', .96)
        self.ichen = self.finish('Lichen', '747842', .91)
        self.reed = self.finish('Fresh bamboo', 'bf9d50', .52)
        self.node = self.finish('Cured bamboo', '926729', .53)
        self.skin = self.finish('Bamboo skin', '8b8739', .52)
        self.cut = self.finish('Split cane', 'e6c982', .61)
        self.line = self.finish('Rice straw', 'd7a755', .63)
        self.cord = self.finish('Straw shadow', 'ab803f', .68)
        self.patina = self.finish('Dragon scales', '497f72', .52, .58)
        self.polish = self.finish('Dragon highlights', '8db6a0', .35, .49)
        self.darkscale = self.finish('Recesses', '203e3b', .67, .49)
        self.crest = self.finish('Crest', '80a88d', .45, .44)
        self.eye = self.finish('Eye glint', 'ffcc6a', .33, .24, .4)
        self.pool = self.finish('Still water', '265759', .12, .62)
        self.ripple = self.finish('Wavelets', '70aaae', .16, .45)
        self.stream = self.finish('Spring water', '96ced2', .12, .54, .14)
        self.foam = self.finish('Glints', 'cdf3ea', .15, .3, .31)

    def stonework(self):
        def octagon(w,d,cut,z):
            return [(x,y,z) for x,y in [(w-cut,d),(-w+cut,d),(-w,d-cut),(-w,-d+cut),
                                          (-w+cut,-d),(w-cut,-d),(w,-d+cut),(w,d-cut)]]
        with self.part('01 • Individual paving stones and drainage'):
            self.block(self.shadow,0,0,.041,3.878,2.86,.082,.074)
            for j in range(5):
                for i in range(7):
                    self.block(self.rng.choice(self.stone),.559*(i-3),.575*(j-2),.094,
                               .548,.564,.066+self.rng.uniform(-.004,.005),.021)
            self.block(self.shadow,0,.919,.128,2.436,.214,.021)
            for i in range(27):
                self.block(self.dark,(i-13)*.09,.919,.143,.054,.209,.027)
            for dy in SIGNS:
                self.block(self.edge,0,.919+dy*.095,.15,2.453,.028,.022)

        with self.part('02 • Dressed granite water basin'):
            self.block(self.stone[4],0,0,.18,2.473,1.296,.144,.132)
            self.block(self.shadow,0,0,.245,2.37,1.23,.066,.083)
            self.block(self.stone[2],0,0,.32,2.27,1.05,.12,.116)
            path = [
                (.368,1.064,.481,.086,self.shadow),
                (.432,1.128,.518,.091,self.stone[4]),
                (.813,1.195,.619,.116,self.stone[0]),
                (.847,1.187,.62,.116,self.stone[3]),
                (.879,1.16,.591,.114,self.shadow),
                (.903,1.207,.612,.11,self.stone[0]),
                (.991,1.218,.638,.122,self.stone[1]),
                (1.023,1.197,.612,.114,self.stone[3]),
                (1.023,1.039,.47,.092,self.stone[1]),
                (1.002,1.026,.453,.081,self.stone[2]),
                (.701,.992,.414,.075,self.shadow),
            ]
            for i,(z,w,d,c,mat) in enumerate(path):
                ring = octagon(w,d,c,z)
                if i:
                    if last_z == z:
                        for j in range(8):
                            self.face(mat,[last[j-1],last[j],ring[j],ring[j-1]],Z)
                    else:
                        self.join(mat,last,ring,(0,0,last_z),inward=last_z>z)
                last,last_z=ring,z
            self.face(self.shadow,ring,Z)
            self.face(self.pool,octagon(1.023,.449,.08,.933),Z)
            # A rubbed roundel carved into the sloped front apron.
            self.rod(self.shadow,(0,.529,.637),(0,.599,.637),.184,20)
            self.rod(self.stone[2],(0,.593,.637),(0,.614,.637),.158,20)
            for j in range(9):
                u = X*cos(tau*j/9) + Z*sin(tau*j/9)
                v = Y.cross(u)
                mid = Vector((0,.616,.637))
                self.face(self.stone[4],[mid+.025*u,mid+.094*u+.023*v,
                          mid+.143*u,mid+.093*u-.021*v],Y)
            self.rod(self.stone[3],(0,.601,.637),(0,.627,.637),.033,9)

        with self.part('03 • Lichen and water stains'):
            rand = self.rng
            for i in range(92):
                s = rand.choice(SIGNS)
                x = s*rand.uniform(.63,1.02)
                y = rand.uniform(-.472,.478)
                if i%2:
                    y = rand.choice(SIGNS)*rand.uniform(.502,.551)
                    x = rand.uniform(-1.02,1.02)
                else:
                    x = s*rand.uniform(1.075,1.143)
                    y = rand.uniform(-.419,.419)
                self.rod(rand.choice([self.moss,self.ichen,self.shadow]),(x,y,1.018),(x,y,1.027),
                         rand.uniform(.011,.039),5,rand.uniform(.008,.028))
            for i in range(42):
                x = rand.uniform(-1.037,1.037)
                top = rand.uniform(.711,.808)
                bottom = top-rand.uniform(.06,.294)
                def stain(x,z):
                    return (x,.521+(z-.432)*.265,z)
                w=rand.uniform(.018,.052)
                self.face(rand.choice([self.stone[4],self.shadow,self.stone[0]]),
                          [stain(x-w,top),stain(x,top),stain(x-.005,bottom),stain(x-w/2,bottom-.02)],Y)

    def timber(self):
        with self.part('04 • Cedar posts & hand-cut brackets'):
            for sx in SIGNS:
                for sy in SIGNS:
                    x,y = 1.566*sx,.982*sy
                    self.block(self.stone[4],x,y,.192,.408,.366,.152,.046)
                    self.block(self.stone[1],x,y,.294,.359,.321,.094,.026)
                    self.block(self.wood,x,y,1.379,.195,.195,2.114,.022)
                    self.block(self.dark,x,y,.424,.212,.212,.21,.021)
                    self.block(self.edge,x,y,.531,.218,.218,.029,.022)
                    self.block(self.edge,x,y,2.103,.206,.206,.034,.018)
                    # Mortise keys at the base of the elbow brackets.
                    for z in (.404,2.103):
                        self.rod(self.brass,(x,y,z),(x+.119*sx,y,z),.02,6)
                        self.rod(self.brass,(x,y,z),(x,y+.119*sy,z),.02,6)
                    self.block(self.red,x,y,2.281,.263,.262,.154,.023)
                    for j in range(2):
                        self.block(self.wood,x,y,2.343+j*.071,.462 if j else .193,
                                   .154 if j else .453,.072)
                        for k in SIGNS:
                            px,py=x+k*.166*j,y+k*.154*(1-j)
                            self.block(self.wood,px,py,2.419,.123,.115,.194)
                            self.block(self.red,px,py,2.498,.15,.136,.051)
                    for along in (sx*X,sy*Y):
                        self.beam(self.red,(x,y,1.975),Vector((x,y,2.421))-along*.423,.086,.099)
                        centre=Vector((x,y,2.38))+along*.065
                        self.beam(self.wood,centre,centre+along*.335+Z*.083,.137,.116)
                        self.beam(self.edge,centre+along*.29+Z*.071,centre+along*.322+Z*.079,.144,.123)
                    self.beam(self.deep,(x,y,2.499),(1.976*sx,1.381*sy,2.685),.127,.16)
            for s in SIGNS:
                self.block(self.deep,1.562*s,0,2.535,.181,2.56,.127)
                self.block(self.red,0,.982*s,2.536,3.768,.167,.142)
                self.block(self.edge,0,1.067*s,2.489,3.692,.015,.018)
                self.block(self.deep,0,1.211*s,2.589,3.903,.1,.105)
                for z in [.617,.841]:
                    self.block(self.wood,s*1.559,0,z,.085,2.303,.122)
                    for t in SIGNS:
                        self.block(self.brass,s*1.559,t*1.132,z,.094,.039,.124)
                for j in range(11):
                    self.block(self.deep,s*1.559,(j-5)*.159,.727,.059,.041,.152)
            for i in range(15):
                self.block(self.wood,.227*(i-7),0,2.604,.067,2.436,.102)
            self.block(self.umber,0,0,2.686,3.653,2.441,.089)

        with self.part('05 • Sacred straw rope and paper streamers'):
            def curve(u):
                return Vector((u*1.523,.981,2.285+.137*u*u))
            self.pipe(self.cord,[curve(j/12) for j in range(-12,13)],.039,7)
            for j in range(-17,18):
                s=j/18
                a=curve(s-.012)+Vector((0,.031,-.024))
                b=curve(s+.012)+Vector((0,.031,.024))
                self.rod(self.line,a,b,.012,5, caps=False)
            for j in range(-2,3):
                mid=curve(j*.287)+Y*.021
                # The visible folds alternate faces as the strip doubles back.
                for k in range(3):
                    a = mid + Vector((-.041*(k%2),.007*k,-.032-.082*k))
                    b = a + Vector((.071*(-1)**(k+1),.005,-.116))
                    self.face(self.ivory,[a,a+X*.087,b+X*.087,b],Y)
                    self.face(self.ivory,[q-Y*.001 for q in (a,a+X*.087,b+X*.087,b)],-Y)
                tie = curve(j*.29+.093)
                self.rod(self.line,tie,tie-Z*.224,.021,6,.031)
                self.rod(self.cord,tie-Z*.063,tie-Z*.078,.028,6)
        with self.part('06 • Framed lanterns'):
            for s in SIGNS:
                self.light(1.30*s,1.2,2.05,.724,2.598)

    def ladles(self):
        with self.part('07 • Bamboo racks & bindings'):
            for s in SIGNS:
                for x in [.457,.842]:
                    self.rod(self.skin,(s*x,-.565,1.058),(s*x,.558,1.058),.039,10)
                    self.rod(self.cut,(s*x,.555,1.058),(s*x,.564,1.058),.031,8)
                    for y in (-.484,-.033,.516):
                        self.rod(self.node,(s*x,y-.009,1.058),(s*x,y+.009,1.058),.043,8)
                for y in (-.515,.519):
                    self.rod(self.skin,(s*.391,y,1.106),(s*.899,y,1.106),.03,8)
                    for x in [.457,.842]:
                        for j in [-1,1]:
                            self.pipe(self.cord,[(s*x+j*dx,y+dy,z) for dx,dy,z in
                                      [(-.051,-.041,1.024),(-.039,-.033,1.134),
                                       (.038,.034,1.134),(.049,.041,1.024)]],.008,4)
        with self.part('08 • Four rinsing scoops'):
            for s in SIGNS:
                for j in range(2):
                    x = s*(.505+.293*j)
                    y = -.189+.128*j
                    self.spindle((x,y),[(1.098,.114,self.reed),(1.111,.119,self.node),
                                        (1.214,.114,self.reed),(1.227,.118,self.cut),
                                        (1.227,.104,self.cut),(1.123,.107,self.node),
                                        (1.123,.004,self.node)],12,top=False)
                    self.rod(self.cut,(x,y+.094,1.186),(x+s*.044,.809+.052*j,1.145),.017,7,.024)
                    self.rod(self.node,(x,y+.096,1.183),(x,y+.123,1.183),.034,8)
                    self.rod(self.edge,(x+s*.044,.775+.052*j,1.146),
                             (x+s*.044,.789+.052*j,1.146),.025,7)

    def bead(self, mat, centre, dimensions, n=9):
        """Oval casting with a flattened contact patch."""
        x,y,z = centre
        w,d,h = dimensions
        for j,(a,b) in enumerate([(-.96,.29),(-.55,.835),(.13,1),(.68,.73),(.967,.257)]):
            level = z+a*h
            ring = [(x+w*b*cos(i*tau/n), y+d*b*sin(i*tau/n), level) for i in range(n)]
            if not j:
                self.face(mat,ring,-Z)
            else:
                self.join(mat,last,ring,(x,y,previous),smooth=True)
            last, previous = ring,level
        self.face(mat,ring,Z)

    def dragon(self):
        with self.part('09 • Dragon coil, scales and claws'):
            self.block(self.stone[4],0,-.66,.782,.815,.284,.659,.049)
            self.block(self.shadow,0,-.683,1.126,.837,.287,.084,.026)
            # An asymmetric coil crouching over the rear edge of the basin.
            body = [(-.602,-.552,1.043),(-.714,-.555,1.123),(-.681,-.591,1.219),
                    (-.56,-.635,1.238),(-.408,-.682,1.154),(-.258,-.684,1.183),
                    (-.156,-.708,1.253),(.041,-.708,1.296),(.245,-.663,1.266),
                    (.384,-.627,1.286),(.444,-.613,1.391),(.382,-.585,1.492),
                    (.241,-.563,1.516),(.09,-.537,1.497),(-.064,-.521,1.531),
                    (-.095,-.466,1.647),(-.04,-.346,1.723),(.015,-.23,1.728)]
            widths = [.018,.033,.04,.049,.064,.077,.099,.115,.123,.11,
                      .096,.103,.105,.113,.122,.123,.117,.128]
            self.pipe(self.patina,body,widths,12,True)
            for j in range(3,len(body)-1):
                p = Vector(body[j])
                heading = (Vector(body[j+1])-Vector(body[j-1])).normalized()
                radius = widths[j]
                self.rod(self.crest,p-heading*.026,p+heading*.016,
                         radius*1.095,10,radius*1.027,caps=False)
                fin = p+Z*radius
                self.pipe(self.edge,[fin-Z*.031,fin-heading*.03+Z*.033,
                                  fin-heading*.094+Z*.081],[.047,.034,.004],6)
                for k in range(2):
                    q = p+heading*(.04+k*.049)+Y*radius*.904
                    self.rod(self.polish,q-Y*.014,q+Y*.021,.027,6,.014)
            for s in SIGNS:
                joints = [(s*.074,-.604,1.246),(s*.198,-.583,1.294),(s*.269,-.529,1.188),
                          (s*.233,-.457,1.092),(s*.209,-.417,1.065)]
                self.pipe(self.patina,joints,[.051,.063,.067,.051,.039],7,True)
                for k in [-1,0,1]:
                    tip = Vector((s*(.21+k*.044),-.378+k*.009,1.036))
                    self.pipe(self.polish,[joints[-1],tip+Z*.041,tip,tip-Z*.063],
                              [.021,.024,.017,.004],6,True)

        with self.part('10 • Fanged spout with forked antlers'):
            self.bead(self.patina,(0,-.238,1.706),(.176,.162,.152),12)
            self.bead(self.crest,(0,-.132,1.667),(.148,.174,.107),10)
            self.bead(self.patina,(0,-.002,1.663),(.115,.102,.079),10)
            self.bead(self.darkscale,(0,-.031,1.616),(.102,.105,.045),9)
            self.bead(self.patina,(0,-.069,1.557),(.104,.117,.042),9)
            self.bead(self.edge,(0,.007,1.549),(.083,.043,.041),8)
            for s in SIGNS:
                for n in range(3):
                    self.pipe(self.crest,[(s*.092,-.219,1.745-.058*n),(s*.194,-.24,1.734-.064*n),
                                            (s*.284,-.32-.033*n,1.807-.061*n)],
                              [.051,.062,.003],7,True)
                self.pipe(self.edge,[(s*.082,-.29,1.801),(s*.126,-.318,1.918),
                                        (s*.188,-.422,1.979),(s*.193,-.49,2.091)],
                          [.051,.044,.026,.005],8,True)
                self.pipe(self.edge,[(s*.128,-.319,1.907),(s*.107,-.406,1.967),
                                        (s*.12,-.446,2.015)], [.026,.024,.002],7,True)
                # Black upper folds throw the inset gilt eyes into relief.
                self.bead(self.darkscale,(s*.101,-.091,1.729),(.063,.041,.053))
                self.bead(self.eye,(s*.097,-.067,1.73),(.039,.029,.035))
                self.bead(self.darkscale,(s*.093,-.045,1.728),(.012,.014,.023),7)
                self.pipe(self.polish,[(s*.028,-.052,1.742),(s*.094,-.041,1.778),
                                        (s*.155,-.118,1.805),(s*.183,-.191,1.889)],
                          [.021,.032,.032,.007],7,True)
                self.bead(self.crest,(s*.059,.053,1.697),(.043,.042,.043))
                self.bead(self.darkscale,(s*.061,.083,1.707),(.025,.021,.021),7)
                for k in range(3):
                    y=.021-.042*k
                    self.rod(self.brass,(s*.087,y,1.636),(s*.08,y+.015,1.569+.011*k),.014,6,.002)
                self.pipe(self.edge,[(s*.093,.029,1.658),(s*.173,.079,1.633),
                                  (s*.252,.034,1.576),(s*.306,-.051,1.559),
                                  (s*.357,-.132,1.611),(s*.353,-.143,1.689)],
                          [.017,.012,.011,.009,.008,.003],7,True)
                self.pipe(self.crest,[(s*.027,.014,1.533),(s*.049,.027,1.474),(s*.075,-.033,1.392)],
                          [.018,.016,.003],6,True)
            self.rod(self.darkscale,(0,.014,1.602),(0,.092,1.602),.031,8)

    def flow(self):
        with self.part('11 • Spout, ripples and spray'):
            def pour(t):
                return Vector((.007*sin(t*18),.084+.221*t,1.601-.67*t*t))
            self.pipe(self.stream,[pour(i/18) for i in range(19)],
                      [.019+.002*cos(i*1.4) for i in range(19)],7,True)
            self.pipe(self.foam,[pour(i/18)+Y*.015 for i in range(1,19)],.005,4,True)
            centre = pour(1)
            self.rod(self.foam,centre,centre+Z*.026,.058,9,.011)
            for j in range(5):
                radius=.058+.026*j
                for i in range(24):
                    if (i*7+j*13)%11<2:
                        continue
                    p = Vector((.0,centre.y,.937+j*.0004))
                    a,b = i*tau/24,(i+1)*tau/24
                    u,v=X*cos(a)+Y*sin(a),X*cos(b)+Y*sin(b)
                    self.face(self.foam if j==1 else self.ripple,
                              [p+u*radius,p+u*(radius-.005),p+v*(radius-.005),p+v*radius],Z)
            for i in range(21):
                u=X*cos(i*2.39996)+Y*sin(i*2.39996)
                node=centre+u*self.rng.uniform(.023,.122)+Z*self.rng.uniform(.016,.075)
                self.rod(self.foam,node,node+Z*.014,.007,4,.002)

    def build(self):
        self.stonework()
        self.timber()
        self.ladles()
        self.dragon()
        self.flow()
        with self.part('12 • Curved copper roof'):
            self.roof(2.108,1.447,1.109,2.798,.791,.147,.236,4)


Spring().build()
