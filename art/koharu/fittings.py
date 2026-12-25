"""Koharu. Shop fittings for Nikkō and Hakone, in metres, Blender +Y to street."""
from pathlib import Path
from math import cos, sin, tau, pi, hypot
import runpy

import bpy

ART = Path(__file__).resolve().parent.parent
Joiner = runpy.run_path(str(ART/'hashira/fittings.py'))['Joiner']


class Cabinet(Joiner):
    """Turn the bottles and porcelain on shared rings. Keep the rims sharp."""
    def __init__(self,label):
        super().__init__(label)
        self.rounded = set()
        if hasattr(self,'ink'):
            return
        self.ink = self.paint('Blue black','161c27',.73,.014)
        self.blade = self.paint('Polished copper','d98750',.24,.67,.119)
        self.glass = self.paint('Amber bottle','673422',.163,.272,.092)
        self.jade = self.paint('Green bottle','25514a',.163,.272,.14)
        self.aqua = self.paint('Soda glass','458781',.163,.272,.226)
        self.ivory = self.paint('Printer stock','ffe7af',.78,.03,.271)
        self.ruby = self.paint('Red ink','c22b22',.714,.015,.23)
        self.snow = self.paint('Glazed china','f2e8cb',.225,.102,.22)
        self.line = self.paint('Bottle highlight','aadad2',.21,.27,.352)

    def turn(self,m,x,y,z,profile,n=12):
        start = len(self.faces)
        self.loft(m,[[(x+r*cos(i*tau/n),y+r*sin(i*tau/n),z+h) for i in range(n)]
                     for r,h in profile],False)
        self.rounded.update(range(start,len(self.faces)))

    def bend(self,m,x,y,z,curve,n=8):
        """Tube whose outer radius changes along a curve in the XZ plane."""
        rings=[]
        for i,(u,h,r) in enumerate(curve):
            a,b=curve[max(i-1,0)],curve[min(i+1,len(curve)-1)]
            du,dh=b[0]-a[0],b[1]-a[1]
            scale=r/hypot(du,dh)
            rings.append([(x+u-scale*dh*sin(t),y+r*cos(t),z+h+scale*du*sin(t))
                          for t in (j*tau/n for j in range(n))])
        start=len(self.faces)
        self.loft(m,rings,False)
        self.rounded.update(range(start,len(self.faces)))
        return rings[-1]

    def disk(self,m,x,y,z,r,n=12):
        self.sheet(m,[(x+r*cos(i*tau/n),y+r*sin(i*tau/n),z) for i in range(n)],(0,0,1))

    def finish(self,title):
        name,rounded = self.label+' / '+title,self.rounded
        super().finish(title)
        mesh = bpy.context.collection.objects[name].data
        for i in rounded:
            mesh.polygons[i].use_smooth = True


# Brush paths in a ten-square cell, left to right from the pavement.
LETTERS = {
    'コ': '1 1.6 8.6 1.6 8.6 9.3/1 8.3 8.6 8.3',
    'ー': '.6 5 9.4 5',
    'ヒ': '1.8 .5 1.8 7.8 2.8 8.8 9.4 8.8/1.8 4.5 5.6 3.9 9.2 2.7',
    'ラ': '2 1 8 1/.8 3.8 9 3.8 8.3 6.2 6.1 8.4 3.4 9.6',
    'ム': '5 .5 2.2 7.6 1.5 8.5/.4 8.6 8.6 7.6/6.6 4.6 9.5 9.2',
    'ネ': '3 0 6.4 1.9/1.3 2.9 8.4 2.9 5.6 5.6 3.7 6.8 .4 8/5.2 6 5.2 9.9/6 5.4 9.6 7.9',
    '8': '3 5 1.7 3 2.4 1 5 .6 7.6 1 8.3 3 7 5 3 5 1.5 7.2 2.1 9 5 9.4 7.9 9 8.5 7.2 7 5',
    '0': '2.4 1.2 5 .6 7.6 1.2 8 5 7.6 8.8 5 9.4 2.4 8.8 2 5 2.4 1.2',
    '1': '2.3 2.7 5.7 .6 5.7 9.4',
    '円': '1 9.7 1 1 9 1 9 9.4 7.1 9.4/1.3 5 8.8 5/5 1 5 5',
    '酒': '.6 .6 2.6 2.1/.1 3.4 2.1 4.8/2.3 6.4 .3 9.5/3.1 .6 10 .6/3.4 9.9 3.4 3.1 9.4 3.1 9.4 9.9/5.6 .7 5.6 4.4 4.2 5.8/7.3 .7 7.3 5.2 9.4 5.2/3.4 6.9 9.3 6.9/3.4 9.3 9.3 9.3',
}


def print_face(w,m,x,y,z,word,size,weight=.108,spacing=1.24,side=0):
    def map_point(u,h):
        return (side*y,-side*u,h) if side else (u,y,h)
    normal=(side,0,0) if side else (0,1,0)
    for i,ch in enumerate(word):
        cx=x+size*spacing*((len(word)-1)*.5-i)
        for stroke in LETTERS[ch].split('/'):
            v=list(map(float,stroke.split()))
            points=[(cx+size*(.5-u*.1),z+size*(.5-h*.1)) for u,h in zip(v[::2],v[1::2])]
            for (a,c),(b,d) in zip(points,points[1:]):
                dx,dh=b-a,d-c
                k=.5*weight*size/hypot(dx,dh)
                w.sheet(m,[map_point(u+k*(p*dx-q*dh),h+k*(p*dh+q*dx)) for u,h,p,q in
                       ((a,c,-.48,-1),(b,d,.48,-1),(b,d,.48,1),(a,c,-.48,1))],normal)


def grille(w,x,y,z,span,h):
    """A fabric-covered return panel with dark lacquer ribs."""
    w.box(w.inner,x,y,z,span,.054,h)
    for i in range(6):
        u=x+span*((i+.5)/6-.5)
        w.box(w.cedar,u,y+.033,z,span*.117,.022,h-.012)
    for t in (-1,1):
        w.box(w.brown,x,y+.044,z+t*(h*.5-.031),span,.026,.06)


def coffee_tools(w):
    """Counter from left to right, with the service opening between the tools."""
    cobalt = w.paint('Porcelain stripe','233957',.29,.09)
    brass = w.blade
    # Cast iron hand mill with tapered brass hopper, handle and grounds drawer.
    x,y,z=.697,.326,.498
    w.box(w.brown,x,y,z+.109,.297,.251,.215,.019)
    w.box(w.wood,x,y,z+.091,.241,.267,.151,.01)
    w.box(w.inner,x,y,z+.093,.204,.27,.129,.006)
    w.box(w.cedar,x,y+.14,z+.092,.198,.025,.121,.009)
    w.rod(brass,(x,y+.146,z+.094),(x,y+.178,z+.094),.019,12)
    w.box(w.brass,x,y+.131,z+.195,.121,.013,.029,.004)
    for r in (-1,1):
        w.box(w.inner,x,y+.138,z+.195+r*.004,.083,.003,.002)
    w.box(w.iron,x,y,z+.229,.323,.265,.049,.012)
    w.box(w.brass,x,y+.155,z+.094,.088,.007,.046,.003)
    for s in (-1,1):
        w.rod(w.iron,(x+.035*s,y+.156,z+.094),(x+.035*s,y+.16,z+.094),.004,6)
    w.turn(brass,x,y,z,[(.053,.237),(.051,.295),(.098,.351),(.121,.385),
                        (.127,.402),(.125,.425)],20)
    w.turn(w.brass,x,y,z,[(.125,.414),(.132,.422),(.13,.431),(.123,.436),
                        (.117,.432),(.112,.415),(.097,.387)],20)
    w.disk(w.inner,x,y,z+.417,.114,20)
    # A scattering of dark roasted beans beside the shaft below the rolled lip.
    roast=w.paint('French roast','53271a',.38,.09,.057)
    for i in range(17):
        t=i*2.4
        r=.039+.057*(i/17)**.8
        bx,by=x+r*cos(t),y+r*sin(t)
        h=z+.421+.005*cos(3*t)
        start=len(w.faces)
        rings=[[(bx+u*.019*cos(k+t),by+u*.014*sin(k+t),h+v)
                for k in (j*tau/5 for j in range(5))] for u,v in ((1,-.01),(.48,.008))]
        w.loft(roast if i%3 else w.brown,rings,False)
        w.rounded.update(range(start,len(w.faces)))
        w.sheet(w.inner,rings[-1],(0,0,1))
    w.turn(w.iron,x,y,z,[(.027,.396),(.026,.422),(.014,.438),(.013,.51)],10)
    w.bar(w.iron,(x,y,z+.497),(x+.151,y+.031,z+.494),.037,.014)
    w.rod(w.brass,(x,y,z+.501),(x,y,z+.518),.021,6)
    w.turn(w.brown,x+.151,y+.031,z,[(.015,.481),(.024,.511),(.026,.566),(.022,.583),(.017,.591)],10)
    w.disk(w.wood,x+.151,y+.031,z+.591,.017,10)
    # Copper pot on its trivet. The rolled mouth, fitted lid, handle mounts
    # and spout have their own profiles so highlights turn around the edges.
    x,y=.279,.418
    w.turn(w.iron,x,y,z,[(.093,0),(.097,.004),(.097,.015),(.092,.02)],18)
    w.turn(brass,x,y,z,[(.082,.017),(.094,.021),(.103,.031),(.109,.048),(.111,.071),
                         (.108,.102),(.098,.135),(.083,.165),(.073,.176),(.069,.185),(.071,.192)],20)
    w.turn(w.brass,x,y,z,[(.068,.184),(.074,.187),(.077,.193),(.075,.197),(.07,.199)],20)
    w.turn(brass,x,y,z,[(.071,.198),(.069,.201),(.055,.205),(.027,.209),(.012,.21)],18)
    w.turn(w.iron,x,y,z,[(.014,.208),(.012,.224),(.023,.228),(.024,.237),(.019,.242)],12)
    w.disk(w.wood,x,y,z+.242,.019,12)
    end=w.bend(brass,x,y,z,[(-.093,.046,.024),(-.111,.049,.022),(-.129,.056,.018),
                           (-.145,.072,.015),(-.154,.094,.014),(-.161,.137,.012),
                           (-.166,.155,.012),(-.175,.172,.012),(-.19,.188,.013),
                           (-.206,.196,.013),(-.217,.198,.016)])
    w.sheet(w.inner,end,(-1,0,.21))
    w.bend(w.iron,x,y,z,[(.1,.058,.011),(.137,.052,.012),(.154,.057,.013),
                         (.165,.07,.014),(.171,.094,.014),(.169,.125,.014),
                         (.158,.152,.014),(.143,.168,.014),(.126,.175,.013),(.07,.165,.011)])
    for mount in [((.095,.059,.023),(.111,.057,.022),(.121,.056,.014)),
                  ((.074,.166,.02),(.088,.168,.02),(.1,.17,.014))]:
        w.bend(w.brass,x,y,z,mount)
    # Fine china with a hollow lip, and coffee inside the single cup.
    espresso=w.paint('Dark coffee','38190f',.147,.162,.044)
    for i,(x,y,count) in enumerate(((-.164,.419,1),(-.379,.296,2))):
        w.turn(w.snow,x,y,z,[(.042,0),(.061,.005),(.078,.017),(.08,.022),(.078,.025),
                            (.059,.016),(.039,.014)],17)
        w.disk(w.snow,x,y,z+.014,.04,17)
        for j in range(count):
            a=z+.014+j*.077
            w.turn(w.snow,x,y,a,[(.032,0),(.033,.009),(.043,.017),(.051,.034),
                              (.055,.06),(.057,.09),(.055,.094),(.051,.094),
                              (.05,.089),(.048,.055),(.042,.027),(.032,.018)],17)
            w.turn(cobalt,x,y,a,[(.057,.078),(.058,.084)],17)
            if i==0:
                w.disk(espresso,x,y,a+.079,.051,17)
            else:
                w.disk(w.snow,x,y,a+.018,.032,17)
            w.bend(w.snow,x,y,a,[(-.044,.023,.009),(-.06,.028,.008),
                             (-.074,.038,.007),(-.082,.053,.007),(-.082,.066,.007),
                             (-.073,.077,.007),(-.063,.08,.008),(-.051,.077,.008)],6)
    # A cream cash register with stepped keys and a red indicator window.
    x,y=-.713,.343
    w.box(w.inner,x,y,z+.026,.333,.29,.051,.013)
    w.box(w.snow,x,y,z+.082,.321,.282,.08,.012)
    w.box(w.snow,x,y-.064,z+.189,.319,.15,.175,.011)
    w.box(w.iron,x,y+.021,z+.222,.239,.022,.068,.005)
    for i in range(5):
        w.box(w.ivory,x+(i-2)*.039,y+.034,z+.222,.023,.006,.036)
    print_face(w,w.ink,x,y+.039,z+.222,'100円',.022,.119,1.78)
    for j in range(3):
        for i in range(6):
            w.box(w.ink if i<5 else w.ruby,x+(i-2.5)*.046,y+.051+j*.033,z+.131,.032,.023,.022)
    w.finish('03 • Brass mill, copper kettle, china and register')


def kissamado():
    """Two-metre coffee counter mounted in the central gable opening."""
    w=Cabinet('喫茶窓')
    cloth=w.paint('Red canvas','8c2927',.78,.018,.093)
    gold=w.paint('Piped seam','debb84',.83,.022,.19)
    front=w.paint('Sign glass','ffcf86',.51,.07,.96)
    glow=w.paint('Milk glass','ffe3ac',.44,.01,2.11)
    pine=w.paint('Planed elm','cb8955',.39,.06,.097)
    # The cheeks close off the corner. Preserve the view beyond the open counter.
    w.box(w.brown,0,.24,.206,2.155,.49,.405,.009)
    for j in range(4):
        grille(w,(j-1.5)*.509,.484,.23,.506,.375)
    for side in (-1,1):
        x=1.022*side
        w.box(w.cedar,x,.018,1.081,.085,.088,2.167,.012)
        w.box(w.cedar,x,.493,1.071,.1,.089,2.163,.012)
        w.box(w.brown,x,.246,1.108,.079,.465,1.323)
        for j in range(4):
            w.box(w.wood,x+.039*side,.092+.097*j,1.106,.016,.016,1.209)
        w.box(w.brass,x,.542,.634,.101,.014,.063)
        w.box(w.brass,x,.542,1.566,.101,.014,.043)
        w.box(w.inner,x,.314,.361,.118,.583,.064)
        w.bar(w.cedar,(x,.59,.413),(x,.303,.159),.072,.087)
    w.box(w.brown,0,.308,.431,2.191,.655,.083,.016,2)
    w.box(pine,0,.31,.478,2.199,.668,.04,.015,2)
    w.box(w.brass,0,.647,.464,2.148,.014,.01)
    w.finish('01 • Elm counter, mortised posts, slatted apron')

    # Curved striped hood with a suspended scalloped valance.
    w.box(w.inner,0,.29,2.031,2.136,.585,.147,.012)
    w.box(w.brown,0,.512,1.804,2.117,.228,.321,.013)
    w.box(front,0,.625,1.811,2.023,.045,.241,.016)
    print_face(w,w.ink,0,.651,1.815,'コーヒー',.17,.128,1.41)
    for s in (-1,1):
        for h in (1.786,1.825):
            w.box(cloth,s*.726,.651,h,.322,.006,.012)
        w.bar(w.iron,(s*.983,.496,1.687),(s*.983,.781,1.944),.031)
    profile=((.024,2.253),(.317,2.22),(.516,2.175),(.689,2.1),(.776,2.034),(.804,1.975))
    for i in range(-4,5):
        a,b=(i-.5)*.244,(i+.5)*.244
        m=cloth if i%2==0 else gold
        for (u,v),(j,k) in zip(profile,profile[1:]):
            w.sheet(m,[(a,u,v),(b,u,v),(b,j,k),(a,j,k)],(0,1,1))
        w.sheet(m,[(x,.804,z) for x,z in ((a,1.975),(a,1.93),(a+.031,1.907),
                (a+.082,1.891),(b-.082,1.891),(b-.031,1.907),(b,1.93),(b,1.975))],(0,1,0))
        w.rod(w.brass,(a,.798,1.971),(b,.798,1.971),.008,5)
    w.rod(w.iron,(.42,.365,1.593),(.42,.365,1.985),.014)
    w.turn(w.brass,.42,.365,1.43,[(.167,.082),(.13,.119),(.041,.149),(.037,.177)],16)
    w.turn(glow,.42,.365,1.43,[(.026,-.128),(.064,-.113),(.093,-.091),
            (.112,-.055),(.12,-.012),(.115,.023),(.105,.046),(.086,.065),(.079,.088)],20)
    w.disk(glow,.42,.365,1.302,.027)
    w.finish('02 • Canvas hood, illuminated lettering and milk-glass pendant')
    coffee_tools(w)


def soda(w,x,y,z,style,cap):
    """Shaped glass neck with a marble well, or a straight returnable bottle."""
    bottle=(w.aqua,w.glass,w.jade)[style]
    if style==0:
        path=((.04,0),(.046,.016),(.044,.14),(.029,.168),(.038,.181),
              (.026,.208),(.018,.228),(.018,.252))
    else:
        path=((.043,0),(.046,.017),(.046,.15),(.039,.18),(.016,.21),(.015,.253))
    w.turn(bottle,x,y,z,path,8)
    w.rod(cap,(x,y,z+.245),(x,y,z+.261),.023 if style==0 else .018,8)
    # The glass and both paper sleeves share ring angles, keeping
    # the millimetre of clearance through the middle of every facet.
    for c in range(-2,2):
        a,b=c*pi/4,(c+1)*pi/4
        for m,r,bottom,top in ((w.ivory,.047,.042,.127),
                               (w.ruby if style else w.jade,.048,.084,.109)):
            w.sheet(m,[(x+r*sin(t),y+r*cos(t),z+h) for t,h in
                    ((a,bottom),(a,top),(b,top),(b,bottom))],(0,1,0))
    w.sheet(w.line,[(x+u,y+v,z+h) for u,v,h in
                    ((.006,.038,.182),(.011,.038,.182),(.006,.026 if style==0 else .02,.206),
                     (.004,.026 if style==0 else .02,.206))],(0,1,0))


def ramunebako():
    """A self-service upright bottle cooler with raised enamel side panels."""
    w=Cabinet('ラムネ')
    mint=w.paint('Sea green enamel','387975',.335,.19,.087)
    turquoise=w.paint('Old overpaint','205457',.335,.19,.064)
    trim=w.paint('Aluminium','ced5c0',.32,.59,.073)
    white=w.paint('Porcelain enamel','e8dec4',.338,.19,.142)
    red=w.paint('Screen ink','b12623',.58,.04,.256)
    lamp=w.paint('Frosted lightbox','ffefbe',.67,.016,1.26)
    tube=w.paint('Fluorescent','e7fffa',.54,.012,1.97)
    back=w.paint('Cold interior','bde2d4',.64,.071,.48)
    # The upper centre is open to the shelves. Keep the fridge back
    # recessed so the gaps between bottles read from both approaches.
    w.box(mint,0,-.192,.941,.724,.127,1.624,.036,3)
    w.box(back,0,-.119,.963,.654,.025,1.09)
    w.box(turquoise,0,.005,.212,.714,.516,.343,.041,2)
    w.box(mint,0,.009,.307,.733,.527,.236,.037,3)
    w.box(white,0,.264,.285,.662,.04,.215,.019)
    for i in range(-3,4):
        w.box(w.inner,0,.287,.284+i*.022,.597,.008,.009)
    for x in (-.203,-.071,.098,.233):
        w.box(trim,x,.292,.286,.006,.015,.168)
    for x in (-.282,.282):
        for y in (-.194,.198):
            w.rod(w.iron,(x,y,-.025),(x,y,.083),.038,7)
    for s in (-1,1):
        x=s*.344
        w.box(mint,x,.034,.962,.049,.442,1.113,.012,2)
        w.box(trim,x,.254,.962,.049,.047,1.143,.01)
        w.box(w.ink,s*.321,.257,.966,.012,.036,1.043)
        # Enamel bands carry around the sides. Two back-to-back
        # long-edge highlights describe the rolled corners.
        w.box(white,s*.369,.001,1.187,.007,.414,.273)
        w.box(red,s*.373,.001,1.229,.006,.416,.046)
        w.box(red,s*.373,.001,1.27,.006,.416,.009)
        print_face(w,red,0,.375,1.126,'ラムネ',.083,.139,1.41,s)
        for y in (-.166,.174):
            w.box(trim,s*.368,y,.659,.006,.012,.351)
        for j in range(3):
            w.box(turquoise,s*.368,.01,.608+.048*j,.006,.279,.017)
    w.finish('01 • Enamel cheeks, rolled jambs, feet and louvered compressor')

    # A baked acrylic headbox and the two sliding runners in front.
    w.box(mint,0,.01,1.626,.747,.531,.265,.048,3)
    w.box(turquoise,0,.012,1.749,.729,.518,.051,.043,2)
    w.box(trim,0,.275,1.619,.691,.034,.217,.013,2)
    w.box(lamp,0,.297,1.622,.65,.026,.184,.009)
    print_face(w,red,0,.312,1.625,'ラムネ',.132,.143,1.341)
    for s in (-1,1):
        for j in (-1,1):
            w.box(mint,s*.276,.313,1.621+j*.021,.061,.005,.009)
    for z in (.422,1.494):
        w.box(trim,0,.257,z,.723,.087,.047,.018)
        w.box(w.iron,0,.301,z,.654,.009,.011)
    for x,z in ((-.019,.986),(.006,.964)):
        w.box(trim,x,.26,z,.015,.031,1.048)
    for x in (-.286,.288):
        w.box(white,x,.297,.929,.021,.082,.017)
        w.box(white,x,.297,1.083,.021,.082,.017)
        w.rod(trim,(x,.329,.916),(x,.329,1.092),.013,8)
    w.finish('02 • Lightbox, sliding tracks and chromed handles')

    for row in range(3):
        z=.474+.331*row
        w.box(trim,0,.063,z,.635,.337,.024)
        w.box(w.ink,0,.222,z,.632,.029,.041)
        w.rod(tube,(-.301,.148,z+.298),(.301,.148,z+.298),.012,6)
        w.box(white,0,.17,z+.308,.635,.043,.017)
        # The warm caps and prices stay visible even when the rear
        # bottle wall is in the shadow of the projecting sign.
        for s in (-1,1):
            price='80円' if row==2 else '100円'
            w.box(w.ivory,s*.161,.242,z,.129,.011,.052)
            print_face(w,red,s*.161,.25,z,price,.026,.103,1.03)
        for i in range(5):
            if row==1 and i==3:
                continue
            x=(i-2)*.119
            style=(row+1)%3
            if i==0 and row==1:
                style=1
            soda(w,x,.106 if i!=1 else .079,z+.012,style,(mint,red,w.ivory)[style])
        w.finish('%02d • Open shelf, lip labels, tube and bottles'%(3+row))


def sakabako():
    """Two interlocking delivery cases and the returns at closing time."""
    w=Cabinet('酒箱')
    vermilion=w.paint('Red case','a83221',.533,.035,.127)
    umber=w.paint('Inside corner','652617',.663,.043)
    deep=w.paint('Dried lacquer','4c1f16',.68,.04)
    straw=w.paint('Faded yellow case','dda243',.59,.026,.084)
    for j,(colour,tone) in enumerate(((straw,w.brown),(vermilion,umber))):
        base=j*.281
        w.box(deep,0,0,base+.016,.562,.391,.033,.018)
        for s in (-1,1):
            # These dark inserts are set back between the moulded ribs.
            w.box(tone,s*.262,0,base+.13,.022,.37,.209)
            w.box(tone,0,s*.178,base+.131,.54,.016,.209)
            # A hand opening above the return stamp remains open on each side.
            for t in (-1,1):
                w.box(colour,s*.262,t*.147,base+.235,.042,.065,.079)
                w.box(colour,s*.258,t*.172,base+.146,.039,.043,.263,.006)
            w.box(colour,s*.266,0,base+.269,.032,.373,.028)
            w.box(colour,0,s*.183,base+.236,.525,.015,.041)
            w.box(colour,0,s*.187,base+.128,.361,.019,.131,.008)
            w.box(colour,s*.269,0,base+.128,.024,.208,.131)
            for i in (-1,1):
                w.box(colour,s*.274,i*.119,base+.121,.015,.022,.197)
                w.box(colour,i*.205,s*.186,base+.138,.018,.021,.239)
        for z in (.033,.206,.268):
            for s in (-1,1):
                w.box(colour,0,s*.188,base+z,.565,.025,.024)
        ink=w.ivory if j else w.ruby
        print_face(w,ink,0,.198,base+.125,'酒',.107,.099)
        for s in (-1,1):
            for dz in (-.014,.014):
                w.box(ink,.113*s,.198,base+.125+dz,.083,.005,.009)
        w.finish('%02d • Vented delivery case'%(j+1))
    for i in range(5):
        for j in range(3):
            if (i,j) in ((2,2),(0,0),(3,1)):
                continue
            x,y,z=(i-2)*.105,(j-1)*.111,.478+.009*((i*j)%3)
            bottle=w.jade if (i+j)%4==0 else w.glass
            w.turn(bottle,x,y,z,[(.044,0),(.043,.102),(.031,.136),(.015,.15),(.014,.237)],8)
            w.turn(w.ivory if i%3 else w.ruby,x,y,z,[(.018,.157),(.017,.199)],8)
            w.rod(w.brass,(x,y,z+.232),(x,y,z+.257),.019,7)
    w.finish('03 • Returned amber and green bottles')
