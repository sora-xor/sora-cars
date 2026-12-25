"""喫茶 • Jazz and siphon coffee. The open oak frontage faces +Y."""
from pathlib import Path
from math import cos, sin, tau, pi
import runpy

CLOSE = globals().get('CLOSE',False)
press = runpy.run_path(str(Path(__file__).with_name('paper.py')))
imprint, soft = press['imprint'], press['soft']

Store = runpy.run_path(str(Path(__file__).with_name('merchant.py')))['Store']
h = Store('純喫茶')
h.furnish('純喫茶')
b, r, t, p = h.box, h.rod, h.turned, h.paint
if CLOSE:
    def t(x,y,z,rings,n=9):
        radius=max(d for m,d,hgt in rings)
        sides=12 if radius<.03 else 26 if radius<.08 else 34 if radius<.12 else 42
        h.turned(x,y,z,rings,max(n,sides))
    def r(m,a,b,radius,n=8):
        h.rod(m,a,b,radius,max(n,10 if radius<.01 else 16))
oak = p('Smoked oak', '502a1c', .53, .03, .12)
burl = p('Polished burl', '924226', .28, .14, .22)
brass = p('Brushed brass', 'c38841', .31, .62, .28)
foil = p('Gold leaf', 'ffc773', .29, .43, .58)
cream = p('Ivory silk', 'ffe6b8', .54, .05, .3)
red = p('Oxblood leather', '8a1924', .4, .07, .24)
high = p('Ruby piping', 'd1412c', .3, .06, .3)
port = p('Cordovan shadow', '450f17', .46, .04, .12)
jasper = p('Green marble', '21433f', .29, .23, .17)
peat = p('Roasted beans', '321813', .6, .04, .09)
china = p('Bone china', 'fff6db', .22, .04, .52)
lamp = p('Milk glass', 'fff4ce', .3, .04, 2.3)
rose = p('Ruby glass', 'd32717', .26, .04, 1.36)
lemon = p('Marigold', 'ffa338', .29, .04, 1.7)
green = p('Malachite', '10ac88', .23, .04, .98)
jazz = p('Midnight', '112032', .62, .01, .15)
glass = p('Glass blue', '8ca29c', .12, .57, .23)
lead = p('Leaded joints', '2b1a19', .63, .24, .13)
ice = p('Melon soda', '1cb774', .21, .19, .76)


def panel(m, x, y, z, w, height):
    h.sheet(m, [(x+u*w/2, y, z+v*height/2) for u,v in ((1,-1),(1,1),(-1,1),(-1,-1))], (0,1,0))


def medallion(m,x,y,z,d,n=14):
    if CLOSE: n=max(36,n)
    h.sheet(m, [(x+d*cos(i*tau/n),y,z+d*sin(i*tau/n)) for i in range(n)], (0,1,0))


# Slatted ceiling, inlaid floor, bevelled marble jambs and square timber panels.
b(oak,0,-1.25,.026,5.4,2.5,.052)
for i in range(18):
    for j in range(8):
        x,y = -2.55+.30*i, -.15-.30*j
        h.sheet(h.random.choice(h.meranti),[(x+u*.147,y+v*.147,.053) for u,v in ((-1,-1),(1,-1),(1,1),(-1,1))],(0,0,1))
b(brass,0,-.027,.058,5.3,.052,.026)
b(oak,0,-1.25,2.549,5.4,2.5,.102)
b(oak,0,-2.443,1.3,5.4,.114,2.6)
for i in range(22):
    b(h.random.choice(h.meranti),-2.52+i*.24,-1.215,2.477,.115,2.35,.067)
for s in (-1,1):
    b(oak,s*2.652,-1.25,1.3,.096,2.5,2.6)
    for k in range(7):
        b(h.random.choice(h.meranti),s*2.587,-.345-.312*k,1.27,.044,.295,2.39)
    for z in (.144,1.23,2.29):
        b(oak,s*2.55,-1.23,z,.073,2.32,.117)
    b(jasper,s*2.553,-.081,1.30,.268,.236,2.6,.017)
    for u in (-.085,.085):
        b(brass,2.553*s+u,.044,1.29,.016,.021,2.54)
    for z in (.122,2.31):
        b(brass,2.553*s,-.073,z,.287,.264,.044,.008)
b(oak,0,-.063,2.427,4.86,.159,.342)
for z in (2.268,2.498):
    b(brass,0,.022,z,4.84,.02,.021)
# Leaded transom with diamond lights, a different accent on each block.
for i in range(24):
    if 8 <= i < 16: continue
    x=(i-11.5)*.199
    panel(jasper,x,.018,2.383,.184,.201)
    for size,m,y in ((.086,brass,.023),(.069,lemon if i%3==1 else h.blue,.025)):
        h.sheet(m,[(x+u*size,y,2.383+v*size) for u,v in ((0,-1),(1,0),(0,1),(-1,0))],(0,1,0))
for z in (.14,1.23,2.28):
    b(burl,0,-2.33,z,5.16,.128,.144)
# The central transom lightbox is just proud of the jewel panes so the
# lettering stays clear of the hanging shades from the road.
b(brass,0,.022,2.383,1.579,.032,.215)
panel(jasper,0,.039,2.383,1.554,.196)
glyphs = {
    'C': [[(.94,.89),(.78,1),(.22,1),(0,.82),(0,.18),(.22,0),(.78,0),(.94,.11)]],
    'O': [[(.78,1),(.22,1),(0,.82),(0,.18),(.22,0),(.78,0),(1,.18),(1,.82),(.78,1)]],
    'F': [[(0,0),(0,1),(1,1)],[(0,.52),(.76,.52)]],
    'E': [[(1,0),(0,0),(0,1),(1,1)],[(0,.52),(.76,.52)]],
}
for i,ch in enumerate('COFFEE'):
    for path in glyphs[ch]:
        pts=[(.532-i*.187-u*.129,.053,2.308+v*.151) for u,v in path]
        for a,c in zip(pts,pts[1:]): h.bar(lamp,a,c,.016,.018)
for s in (-1,1):
    medallion(lemon,s*.666,.041,2.383,.046,10)
    medallion(jasper,s*.666,.042,2.383,.027,10)
h.finish('01 • Oak surround and diamond transom')

# Wall case and the old coffee urns.
b(jasper,1.286,-2.332,1.231,2.469,.081,2.248)
for x in (.084,1.279,2.48):
    b(burl,x,-2.21,1.191,.074,.294,2.175)
for z in (.86,1.17,1.52,1.869):
    b(burl,1.288,-2.217,z,2.374,.313,.052)
    b(brass,1.288,-2.052,z,2.35,.02,.016)
    if z>1: b(foil,1.288,-2.086,z-.034,2.331,.022,.02)
for i in range(10):
    x=.214+.219*i+(.126 if i>4 else 0)
    m = (h.ink,oak,jasper,peat)[i%4]
    if CLOSE:
        t(x,-2.2,1.198,[(brass,.077,0),(brass,.084,.005),(brass,.084,.012),
                        (m,.083,.015),(m,.083,.201),(lead,.084,.204),
                        (brass,.089,.208),(brass,.089,.232),(brass,.087,.236),
                        (brass,.081,.238),(m,.074,.235),(brass,.018,.235),
                        (brass,.018,.245),(brass,.023,.251),(brass,.017,.259)],32)
    else:
        t(x,-2.2,1.198,[(m,.083,0),(m,.083,.204),(brass,.089,.21),(brass,.089,.238)],8)
    imprint(h,68+i%4,x,-2.2,1.32,.149,.108,.086,segments=16 if CLOSE else 6)
    t(x,-2.189,1.546,[(china,.047,0),(china,.074,.095),(brass,.074,.103)],8)
    t(x,-2.189,1.649,[(china,.047,0),(china,.074,.095),(brass,.074,.103)],8)
# Enamelled gooseneck pots kept on the high shelf.
for i,x in enumerate((.611, .987, 1.569, 1.946)):
    y,z=-2.193,1.895
    m=(cream, h.ink, h.ink, cream)[i]
    t(x,y,z,[(brass,.101,0),(m,.097,.034),(m,.071,.166),
              (brass,.073,.177),(m,.079,.19),(m,.039,.208),(lead,.017,.211),(lead,.018,.245)],9)
    h.tube(m,[(x-.07,y,z+.045),(x-.117,y,z+.06),(x-.14,y,z+.14),
              (x-.148,y,z+.158),(x-.183,y,z+.176)],.012,12 if CLOSE else 5)
    h.tube(lead,[(x+.063,y,z+.152),(x+.14,y,z+.167),(x+.158,y,z+.151),
                 (x+.145,y,z+.076),(x+.079,y,z+.062)],.011,12 if CLOSE else 5)
h.finish('02 • Coffee jars, cups and enamelled pots')

# Scrolled counter with brass kick rail. Nominal 930 mm finished height.
b(oak,1.24,-.935,.465,2.367,.542,.824)
b(brass,1.24,-.648,.186,2.331,.054,.031)
for i in range(18):
    b(h.random.choice(h.meranti),.147+i*.128,-.645,.523,.093,.048,.604,.011)
for i in range(5):
    x=.266+.474*i
    r(brass,(x,-.666,.197),(x,-.502,.253),.021,6)
r(brass,(.116,-.502,.253),(2.338,-.502,.253),.018,8)
b(burl,1.254,-.904,.929,2.475,.704,.119,.069,2)
b(brass,1.253,-.544,.929,2.307,.012,.02)
for x in (.445,1.214,1.983):
    t(x,-.299,.055,[(lead,.195,0),(brass,.195,.029),(brass,.043,.078),(brass,.041,.511),
                     (lead,.137,.54),(oak,.189,.553),(red,.198,.602),(red,.194,.658),(high,.175,.676)],12)
    r(lead,(x-.114,-.414,.249),(x+.114,-.414,.249),.012,6)
h.finish('03 • Counter and swivelling stools')


soft(china)
soft(ice)
soft(glass)
coffee=soft(p('Fresh coffee','341705',.18,.02,.21))
cherry=soft(p('Candied cherry','af1710',.21,.04,.32))
cream_foam=soft(p('Crema','bd8a4f',.32,.03,.29))
def cup(x,y,z):
    if CLOSE:
        # Concave saucer, curved porcelain foot and gilt lip. A meniscus
        # separates the dark coffee and the little islands of foam.
        t(x,y,z,[(china,.052,0),(china,.068,.002),(china,.091,.01),(china,.104,.018),
                 (brass,.104,.021),(brass,.102,.023),(china,.088,.017),
                 (china,.062,.012),(china,.039,.012),(china,.038,.022),(china,.043,.026),
                 (china,.052,.043),(china,.059,.068),(china,.062,.088),
                 (china,.063,.104),(brass,.064,.108),(brass,.063,.11),(china,.059,.11),
                 (china,.057,.107),(china,.055,.098),(cream_foam,.052,.097),(coffee,.05,.096)])
        for j in range(10):
            a=j*.526
            d=.001+.0017*(.5+.5*cos(j*3))
            r(cream_foam,(x+.047*cos(a),y+.047*sin(a),z+.096),
                         (x+.047*cos(a),y+.047*sin(a),z+.0965),d,8)
        handle=[(x+.052+.036*cos(a),y,z+.073+.026*sin(a))
                for a in [pi*(.48-i/15) for i in range(16)]]
        h.tube(china,handle,.007,12)
        # Polished spoon with an oval bowl and a tapered handle.
        h.bar(h.bright,(x-.084,y-.075,z+.024),(x+.049,y-.067,z+.019),.007,.0028)
        h.loft(h.bright,[[(x+.064+.024*d*cos(a),y-.067+.015*d*sin(a),z+level)
                         for a in (tau*i/20 for i in range(20))]
                         for d,level in ((.36,.016),(.79,.018),(1,.023),(.94,.024),(.71,.021),(.3,.019))])
        return
    t(x,y,z,[(china,.08,0),(china,.104,.018),(brass,.102,.022),(china,.038,.023),
             (china,.059,.073),(china,.063,.102),(brass,.064,.109),(china,.056,.107),
             (cream_foam,.053,.098),(coffee,.05,.098)],16)
    # Silver spoon tucked across the front of each saucer.
    h.rod(h.bright,(x-.082,y-.075,z+.019),(x+.053,y-.069,z+.026),.004,6)
    t(x+.062,y-.067,z+.019,[(h.bright,.017,.003),(h.bright,.02,.01)],8)
    h.tube(china,[(x+.053,y,z+.104),(x+.084,y,z+.1),(x+.086,y,z+.064),(x+.047,y,z+.048)],.008,5)


# Siphon stands. Bottom globe with coffee, cork neck, collar and upper hopper.
for j,x in enumerate((1.247,1.655,2.063)):
    y,z=-.997,.989
    t(x,y,z,[(oak,.157,0),(brass,.157,.024),(brass,.133,.031),(lead,.057,.032),
             (brass,.058,.074),(lemon,.024,.088)],10)
    r(brass,(x+.122,y,z+.03),(x+.122,y,z+.43),.013,7)
    r(brass,(x+.124,y,z+.373),(x,y,z+.373),.012,7)
    globe=[(glass,.056,.127),(peat,.104,.184),(peat,.106,.22),(glass,.096,.277),(glass,.034,.33)]
    if CLOSE:
        globe=[(glass,.036,.118),(glass,.055,.124),(peat,.078,.142),(peat,.096,.168),
               (peat,.105,.193),(peat,.108,.217),(coffee,.108,.221),(glass,.106,.244),
               (glass,.099,.263),(glass,.085,.284),(glass,.067,.302),
               (glass,.047,.316),(glass,.037,.322),(glass,.034,.33)]
        t(x+.122,y,z,[(brass,.018,.352),(brass,.022,.356),(brass,.022,.392),(brass,.018,.396)])
        r(lead,(x+.122,y+.018,z+.373),(x+.122,y+.043,z+.373),.008)
        r(foil,(x+.122,y+.042,z+.373),(x+.122,y+.05,z+.373),.014)
    t(x,y,z,globe+[(lead,.034,.362),(brass,.044,.373),(brass,.042,.397),
                   (glass,.078,.423),(glass,.082,.548),(brass,.084,.559)],16)
    for i in range(5):
        w=.022 if not i%2 else .014
        panel(cream,x+.012,y+.083,z+.437+i*.02,w,.003)
    t(x,y,z+.557,[(lead,.086,0),(lead,.086,.012),(brass,.029,.024),
                  (lead,.028,.039),(lead,.019,.043)],14)
    t(x,y,z+.035,[(brass,.052,0),(foil,.055,.032),(lead,.042,.043)],12)
    r(foil,(x-.073,y+.052,z+.43),(x-.073,y+.052,z+.539),.006,5)
    h.tube(foil,[(x-.065,y+.075,z+.196),(x-.064,y+.081,z+.233),(x-.049,y+.062,z+.283)],.005,5)
    r(oak,(x-.024,y,z+.376),(x-.17,y,z+.411),.019,7)
for x in (.363,.731): cup(x,-.803,.989)
# A freestanding folded price card on the bar.
b(oak,.936,-.651,1.124,.197,.017,.266,.005)
b(brass,.936,-.651,1.003,.214,.118,.026,.008)
imprint(h,73,.936,-.64,1.137,.18,.219)
h.finish('04 • Three brass siphons and demitasses')

# Wine-red banquette wraps the corner. Separate cushions and piping.
for side in (False, True):
    def block(m,u,v,z,w,d,height,rad=.01):
        if side:b(m,-2.542+v,-1.1+u,z,d,w,height,rad)
        else:b(m,-1.32+u,-2.345+v,z,w,d,height,rad)
    length=1.155 if side else 2.331
    block(port,0,.312,.246,length,.57,.39,.035)
    block(red,0,.378,.471,length,.572,.119,.041)
    block(high,0,.664,.51,length-.025,.022,.013,.004)
    block(port,0,.092,.758,length,.153,.922,.04)
    count=6 if side else 12
    for i in range(count):
        u=length*((i+.5)/count-.5)
        block(red,u,.178,.862,length/count-.009,.124,.724,.043)
        for z in (.728,1.02):
            block(high,u,.239,z,.023,.012,.023,.005)
    block(burl,0,.103,1.234,length,.169,.047)
    block(brass,0,.19,1.235,length,.02,.015,.005)
# Tulip pedestal with parquet top.
for x in (-1.616,-.645):
    y=-1.258
    t(x,y,.055,[(lead,.246,0),(brass,.229,.031),(lead,.054,.124),(lead,.049,.596),(brass,.138,.673)],10)
    b(burl,x,y,.766,.849,.647,.078,.065,2)
    b(jasper,x,y,.808,.801,.598,.013,.063,2)
    cup(x-.104,y-.054,.815)
    b(h.blue,x+.181,y+.051,.825,.203,.282,.019,.007)
    panel(foil,x+.182,y+.193,.826,.14,.011)
    # Tall glass, green soda, ice cream, cherry and a striped straw.
    u=x+.098
    sundae=[(china,.062,.23),(china,.051,.278),(china,.023,.299),(cherry,.023,.318),(cherry,.01,.333)]
    if CLOSE:
        sundae=[(glass,.06,.224),(glass,.061,.229),(china,.058,.23),(china,.057,.251),
                (china,.051,.27),(china,.04,.286),(china,.019,.299),(cherry,.022,.305),
                (cherry,.023,.315),(cherry,.019,.325),(cherry,.012,.331),(cherry,.005,.333)]
    t(u,y-.143,.815,[(glass,.057,0),(glass,.017,.015),(glass,.015,.058),(ice,.037,.084),
                     (ice,.057,.224)]+sundae,14)
    for i in range(7):
        a=tau*i/7
        t(u+.042*cos(a),y-.143+.042*sin(a),1.027,[(china,.014,0),(china,.021,.021),(china,.015,.046)],7)
    h.tube(h.wood,[(u,y-.143,1.147),(u-.004,y-.149,1.181),(u-.023,y-.153,1.195)],.0025,5)
    r(china,(u+.011,y-.164,1.025),(u+.085,y-.186,1.195),.006,6)
    for k in range(5):
        p=lambda q:(u+.011+q*.074,y-.164-q*.022,1.025+q*.17)
        r(cherry,p(k*.18+.08),p(k*.18+.155),.0067,6)
h.finish('05 • Corner banquette and cream sodas')

# Walnut loudspeakers and a framed paper print of a jazz record at the back.
for x in (-2.148,-.466):
    b(oak,x,-2.167,1.736,.425,.364,.82,.031)
    panel(lead,x,-1.982,1.736,.383,.769)
    for z,d in ((1.613,.164),(1.99,.071)):
        for i,(m,f) in enumerate(((brass,1),(lead,.94),(h.iron,.75),(h.black,.43))):
            medallion(m,x,-1.979+.004*i,z,d*f)
    panel(foil,x,-1.97,1.401,.105,.023)
b(brass,-1.303,-2.31,1.764,.888,.067,.904)
panel(cream,-1.303,-2.272,1.764,.86,.881)
panel(jazz,-1.303,-2.267,1.764,.807,.826)
for i in range(7):panel(burl,-1.303,-2.264,1.485+i*.059,.739,.021)
for i,(m,d) in enumerate(((lemon,.291),(rose,.249),(lead,.201),(brass,.067),(jazz,.013))):
    medallion(m,-1.285,-2.26+i*.003,1.801,d,26)
imprint(h,72,-1.303,-2.243,1.764,.807,.807)
h.finish('06 • Jazz print and sound system')

# Three pendant shades. The jewel panels have their own dark leading.
for j,x in enumerate((-1.341,.544,1.93)):
    y=-1.025 if j==0 else -.658
    z=1.785 if j==0 else 1.862
    r(lead,(x,y,2.511),(x,y,z+.281),.012,6)
    t(x,y,z,[(lamp,.106,-.036),(lamp,.145,.012),(lemon,.064,.11)],10)
    t(x,y,z,[(brass,.104,.228),(brass,.076,.277),(brass,.035,.285),(brass,.027,.321)],10)
    for k in range(12):
        def pt(u,rad,v):
            a=(k+u)*tau/12
            return (x+rad*cos(a),y+rad*sin(a),z+v)
        A,B=pt(0,.263,0),pt(1,.263,0)
        C,D=pt(1,.227,.112),pt(0,.227,.112)
        E,F=pt(1,.09,.247),pt(0,.09,.247)
        out=(cos((k+.5)*tau/12),sin((k+.5)*tau/12),.21)
        h.sheet(rose if k%2 else green,[A,B,C,D],out)
        h.sheet(lemon if k%2 else lamp,[D,C,E,F],out)
        for a,q in ((A,B),(A,D),(C,D),(D,F)):
            r(lead,a,q,.008,4)
h.finish('07 • Leaded-glass pendants')
