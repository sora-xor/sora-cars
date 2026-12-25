"""Relief work and fitted tiles of the timber galleries, +Y to the street."""
from math import tau, sin, cos


def cut(w, mat, outline, back, front, side=False):
    """Saw through a board, facing the street or the open end of an eave."""
    back,front=sorted((back,front))
    area = sum(outline[i-1][0]*z-x*outline[i-1][1] for i,(x,z) in enumerate(outline))
    if (area < 0) == side:
        outline = outline[::-1]
    w.loft(mat,[[(t,x,z) if side else (x,t,z) for x,z in outline] for t in (back,front)])


def roundel(w, mat, x, z, profile, n=16):
    # Profile proceeds from the foot to the face of a turned bronze cap.
    w.soft(mat,[[(x+r*cos(j*tau/n),y,z-r*sin(j*tau/n)) for j in range(n)] for r,y in profile])


def pine(w):
    """A pierced pine and mountain transom, set between two rows of battens."""
    bark=w.paint('Aged zelkova','794327',.59,.032,.071)
    straw=w.paint('Chisel edge','be7742',.55,.031,.107)
    bronze=w.paint('Burnished cloud','a07442',.39,.54,.142)
    limbs=w.paint('Dark heartwood','42231c',.56,.031)
    leaves=w.paint('Wax finish','8d562d',.536,.047,.081)
    # A silhouette at the back and low relief on the front give the ridge
    # a receding edge. Deep openings between them let the paper show through.
    cut(w,bark,[(-.25,.311),(-.183,.381),(-.109,.358),(.049,.456),
        (.089,.434),(.197,.536),(.292,.421),(.341,.433),(.436,.377),(.554,.412),
        (.554,.31)],-.094,-.049)
    cut(w,straw,[(.07,.418),(.197,.536),(.277,.44),(.214,.476),(.206,.463),
        (.173,.486),(.148,.46),(.145,.478)],-.05,-.03)
    cut(w,bronze,[(-.082,.361),(.017,.375),(.175,.379),(.157,.398),(.074,.405),
        (.285,.412),(.256,.397),(.418,.392),(.453,.371),(.284,.368),
        (.341,.352),(.071,.349)],-.054,-.016)
    # Raised sun, parted by a cloud band. The right end of the cloud is
    # housed in the outermost upright.
    roundel(w,bronze,.394,.497,[(.062,-.126),(.063,-.086),(.055,-.078),(.006,-.076)])
    cut(w,w.bronze,[(.276,.494),(.35,.503),(.554,.507),(.554,.482),
        (.472,.477),(.507,.463),(.383,.47),(.406,.483)],-.085,.012)
    # Trunk and lateral branches are cut from one board with the grain
    # running along the sill. The far left shoulder is tenoned into the post.
    cut(w,limbs,[(-.565,.386),(-.491,.379),(-.439,.409),(-.387,.423),
        (-.342,.41),(-.408,.371),(-.454,.304),(-.311,.304),(-.361,.351),
        (-.286,.392),(-.195,.412),(-.063,.403),(-.013,.431),(.044,.436),
        (-.018,.453),(-.084,.419),(-.194,.444),(-.087,.516),(-.049,.526),
        (-.062,.552),(-.116,.531),(-.199,.491),(-.27,.523),(-.213,.55),
        (-.285,.552),(-.323,.519),(-.406,.506),(-.322,.491),(-.253,.476),
        (-.281,.442),(-.347,.462),(-.42,.45),(-.515,.413),(-.563,.424)],-.045,.055)
    cut(w,straw,[(-.424,.312),(-.369,.378),(-.296,.409),(-.248,.45),
        (-.281,.399),(-.354,.363),(-.383,.313)],.053,.069)
    # Pruned pine pads vary in depth. Small carved flutes separate the tips.
    shape=[(-1,0),(-.92,.38),(-.67,.61),(-.41,.58),(-.29,.87),(.04,1),
           (.26,.69),(.39,.77),(.62,.61),(.71,.34),(.9,.32),(1,.03),
           (.61,.09),(.69,-.055),(.23,.064),(.11,-.12),(-.27,.051),(-.56,-.1),(-.53,.07)]
    for i,(x,z,r,h) in enumerate([(-.368,.493,.146,.059),(-.197,.542,.136,.062),
            (-.017,.522,.131,.045),(-.036,.435,.129,.041),(-.478,.411,.087,.051)]):
        y=.069+i%2*.014
        cut(w,leaves,[(x+u*r,z+v*h) for u,v in shape],.027,y)
        for j in (-1,0,1):
            a=x+j*.44*r
            cut(w,straw,[(a-.22*r,z+.25*h),(a-.1*r,z+.44*h),
                          (a+.12*r,z+.39*h),(a+.19*r,z+.313*h)],y-.003,y+.006)
    for z in (.312,.618):
        w.box(w.cedar,0,.035,z,1.14,.145,.034)
        w.box(straw,0,.11,z+.006,1.124,.014,.011)
    w.finish('04 • Pierced zelkova, layered mountain and pine')


def pendant(w):
    """Hanging gable board with curled shoulders and a chased copper crest."""
    dark=w.paint('Weathered cypress','6c3822',.57,.023,.047)
    gold=w.paint('Worn gilding','c6893e',.37,.61,.22)
    shadow=w.paint('Black copper','462f26',.44,.48,.026)
    # Mirrored shoulder curves terminate in a single point at the foot.
    half=[(.094,1.081),(.129,1.021),(.179,.992),(.249,.983),(.323,.928),
          (.306,.88),(.282,.854),(.237,.842),(.198,.856),(.192,.888),
          (.215,.9),(.239,.886),(.265,.904),(.235,.931),(.172,.914),
          (.154,.86),(.162,.819),(.138,.78),(.103,.765),(.064,.771),
          (.056,.733),(.021,.705)]
    outline=half+[(0,.678)]+[(-x,z) for x,z in reversed(half)]
    cut(w,dark,outline,.418,.475)
    cut(w,w.cedar,[(x*.959,.902+(z-.902)*.93) for x,z in outline],.471,.488)
    # The folded copper border is narrower at the foot and double-folded
    # along the top, with a rolled bead visible from street level.
    for s in (-1,1):
        w.tube(w.bronze,[(s*x,.487,z) for x,z in half[:9]],.011,5)
        cut(w,shadow,[(s*x,z) for x,z in [(.016,.805),(.085,.939),(.129,.918),
            (.112,.833),(.066,.789)]],.482,.499)
        cut(w,gold,[(s*x,z) for x,z in [(.041,.822),(.095,.913),(.089,.859),
            (.067,.815)]],.498,.507)
    roundel(w,shadow,0,.934,[(.123,.484),(.124,.501),(.109,.509),(.012,.51)],20)
    roundel(w,gold,0,.934,[(.116,.502),(.115,.508),(.11,.515),(.106,.509)],20)
    for i in range(8):
        a=i*tau/8
        def petal(r,t,y):
            return (r*cos(a)-t*sin(a),y,.934+r*sin(a)+t*cos(a))
        rim=[petal(r,t,.511) for r,t in [(.018,0),(.069,-.023),(.094,-.014),
             (.101,0),(.094,.014),(.069,.023)]]
        for j,p in enumerate(rim):
            w.sheet(gold if j%3 else w.bronze,[rim[j-1],p,petal(.065,0,.528)],(0,1,0))
    w.rod(w.nail,(0,.502,.934),(0,.538,.934),.027,12)
    w.finish('05 • Cut hanging board, folded copper shoulders and gilt chrysanthemum')


def eave_tiles(w):
    """Interlocking smoked clay courses over the weather-tight copper tray."""
    kiln=[w.paint('Ibushi %d'%i,c,.389,.276,.043) for i,c in enumerate(
        ('444551','363e4d','514f53','454955','55585f'))]
    edge=w.paint('Worn ceramic nosing','7a7771',.357,.259,.052)
    bed=w.paint('Overlapping clay','34343a',.40,.273,.026)
    # Each trough laps the crown beside it. The flared last course ends
    # at a narrow nib above the copper edge and between the isolators.
    pitch=4.508/14
    profile=[(-.5,.072),(-.43,.06),(-.22,.04),(.08,.042),
             (.23,.056),(.305,.092),(.374,.116),(.464,.121),(.5,.113)]
    for i in range(14):
        centre=(i-6.5)*pitch
        mat=kiln[(i*7+i//3)%5]
        # Surface and nose share a curve. Separate the rolled edge from
        # the top for the sharp break in reflections at the return.
        def row(y,drop):
            return [(centre+u*pitch,y,h+drop) for u,h in profile]
        rear,tip,nose,under=row(-1.187,.018),row(.178,0),row(.201,-.005),row(.198,-.033)
        for j in range(len(profile)-1):
            for a,b,m,n in ((rear,tip,mat,(0,0,1)),(tip,nose,edge,(0,1,1)),
                            (nose,under,mat,(0,1,0))):
                w.sheet(m,[a[j],a[j+1],b[j+1],b[j]],n)
        x=centre+.395*pitch
        # Raised scallop in the thickened end of the roll.
        cut(w,bed,[(x-.061,.029),(x-.042,.067),(x-.019,.086),(x+.032,.079),
                   (x+.039,.039),(x+.023,.025)],.138,.19)
        roundel(w,edge,x,.056,[(.027,.187),(.026,.199),(.018,.207),(.014,.204)],8)
    for s in (-1,1):
        x=s*2.253
        w.box(bed,x,-.489,.048,.034,1.393,.101,.009)
        w.box(edge,x,-.49,.087,.042,1.421,.031,.006)
    w.finish('03 • Hand-laid ibushi drip tiles with rolled noses')


def corbels(w):
    """Two deep shoulders in solid cedar with a carved flowing cloud profile."""
    ox=w.paint('Ferric wash','823823',.57,.038,.058)
    worn=w.paint('Sapwood edge','af7443',.61,.04,.112)
    # Y,Z sections of the two through braces. The broad curves, stepped
    # seats and negative space under the scarf read from the pavement.
    shoulder=[(-.995,-.197),(.094,-.199),(.127,-.225),(.135,-.265),(.093,-.299),
              (.021,-.296),(-.008,-.311),(-.044,-.354),(-.111,-.367),(-.183,-.349),
              (-.231,-.338),(-.301,-.355),(-.365,-.411),(-.434,-.442),
              (-.518,-.445),(-.614,-.491),(-.669,-.552),(-.686,-.623),
              (-.716,-.646),(-.972,-.631)]
    fillet=[(-.806,-.541),(-.774,-.467),(-.695,-.408),(-.593,-.386),
            (-.512,-.401),(-.444,-.386),(-.374,-.323),(-.332,-.309),
            (-.278,-.322),(-.324,-.333),(-.368,-.362),(-.436,-.414),
            (-.491,-.423),(-.573,-.411),(-.66,-.427),(-.739,-.465)]
    for s in (-1,1):
        x=s*1.725
        cut(w,w.cedar,shoulder,x-.081,x+.081,True)
        w.box(w.brown,x,-.503,-.217,.191,1.169,.078,.014)
        w.box(ox,x,-.814,-.575,.219,.269,.115,.019)
        w.box(w.iron,x,-.811,-.604,.237,.277,.027,.017)
        w.box(w.cedar,x,-.069,-.25,.234,.391,.079,.021)
        for d in (-1,1):
            cut(w,worn,fillet,x+d*.079,x+d*.091,True)
            # A rim of darker wood follows the outside shoulder.
            cut(w,ox,[(a,.9*b-.022) for a,b in shoulder[5:15]] +
                [(-.49,-.304),(-.343,-.253),(-.26,-.273)],x+d*.079,x+d*.088,True)
        w.rod(w.bronze,(x-.116,-.611,-.316),(x+.116,-.611,-.316),.048,9)
        w.rod(w.nail,(x-.119,-.611,-.316),(x+.119,-.611,-.316),.023,9)
        # Tapered underside of each tie beam carries two stacking blocks.
        w.box(w.brown,x,.088,-.28,.294,.221,.064,.016)
        w.box(worn,x,.126,-.302,.264,.158,.032,.011)
        w.box(w.bronze,x,.074,-.282,.183,.251,.014)
    w.finish('04 • Through braces with stepped cloud cuts and wedged pins')


def shutters(w):
    """A sliding light with a bronze grille strap and inset waist panel."""
    cedar=w.paint('Chamfered oak','915335',.59,.037,.082)
    bevel=w.paint('Exposed oak','bc8759',.61,.027,.094)
    copper=w.paint('Oxidised copper','6f7161',.412,.52,.098)
    # The diagonal inner bead is proud of the vertical panel. Above,
    # stepped rebates throw dark lines behind the bright edges of the oak.
    for s in (-1,1):
        w.box(w.brown,s*.26,.023,.419,.037,.053,.528)
        w.box(bevel,s*.246,.051,.419,.009,.014,.482)
        for h in (.167,.671):
            w.box(cedar,s*.136,.036,h,.271,.054,.052)
        for h,d in ((.204,1),(.638,-1)):
            a,b=(s*.232,.061,h),(s*.036,.061,h+d*.184)
            w.bar(cedar,a,b,.034,.034)
            w.bar(bevel,(a[0],.079,a[2]),(b[0],.079,b[2]),.009,.008)
        for j in (0,1,2):
            x=s*(j+1)*.068
            z=1.826-(2-j)*.055
            w.box(cedar,x,.08,z,.038,.034,1.908-z)
            w.box(copper,x,.097,1.697,.041,.016,.031)
    for h in (1.697,1.812):
        w.box(cedar,0,.076,h,.631,.041,.03)
        w.box(bevel,0,.098,h+.007,.627,.008,.008)
    w.box(w.bronze,0,.092,.422,.536,.025,.037,.008)
    roundel(w,copper,0,.425,[(.092,.087),(.084,.113),(.066,.121),(.06,.114)],14)
    w.finish('03 • Raised diamond panel and bronze grille straps')


def sweep(w,crown):
    """Rebated, stepped raking moulding between the plaster and copper."""
    red=w.paint('Oxide red wash','90422b',.536,.023,.067)
    honey=w.paint('Rubbed moulding','ba7543',.55,.02,.095)
    brass=w.paint('Bronze cramp','967145',.341,.56,.137)
    # A rolled sheet on the copper weathering lip. The shaped lower
    # moulding has a return that reads clearly from below the eave.
    for mat,y,h,r in ((w.bronze,.466,-.02,.014),(honey,.448,-.134,.01)):
        w.tube(mat,[(j*.1,y,crown(j*.1)+h) for j in range(-24,25)],r,6)
    profile=[(.335,-.251),(.341,-.268),(.406,-.269),(.423,-.253),
             (.425,-.228),(.437,-.221),(.437,-.204),(.409,-.198),(.399,-.224)]
    w.loft(red,[[(i*.15,y,crown(i*.15)+h) for y,h in profile] for i in range(-16,17)])
    # Seams and two staggered lines of square-headed nails divide the
    # fascia into real board lengths. Their highlights stay off the paper.
    for i in (-6,-4,-2,2,4,6):
        x=i*.30
        slope=(crown(x+.006)-crown(x-.006))/.012
        a=x+.025*slope
        w.bar(w.bronze,(x,.461,crown(x)-.044),(a,.452,crown(a)-.219),.016,.017)
        w.rod(brass,(a,.436,crown(a)-.19),(a,.466,crown(a)-.19),.015,6)
    # Half-round rainwater saddles on the tips of the bargeboard.
    for s in (-1,1):
        x=s*2.306
        roundel(w,w.bronze,x,.115,[(.114,.417),(.122,.442),(.113,.458),(.089,.467),(.074,.459)],14)
        roundel(w,brass,x,.115,[(.106,.463),(.097,.469),(.09,.466)],14)
    w.finish('06 • Raked mouldings, rolled copper edge and cramp plates')
