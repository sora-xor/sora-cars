"""理容 • Two-chair neighbourhood barber with a lit spiral pole and porcelain sinks."""
from pathlib import Path
from math import pi,tau,sin,cos
from random import Random
import runpy

Case = runpy.run_path(str(Path(__file__).with_name('showcase.py')))['Case']
s=Case('理容')
h=s.h
b,r,p=h.box,h.rod,h.paint
panel,disc,line=s.panel,s.disc,s.line
rng=Random(196109)
black,silver,grey,paper=s.dark,s.edge,s.grey,s.paper
white=p('Warm ceramic','efe6cf',.19,.035,.2)
ivory=p('Enamel over steel','e0d6ba',.27,.18,.13)
green=p('Pale celadon','9bb7a1',.26,.11,.15)
pine=p('Forest enamel','245550',.33,.17,.14)
tile=p('Celadon tile','7fa994',.32,.12,.12)
tile2=p('Firing variation','769782',.36,.1,.11)
chrome=p('Chrome','b8c4c8',.14,.72,.1)
bright=p('Chrome glint','f5f8ec',.13,.61,.35)
globe=p('Opal glass','ffeeca',.18,.08,1.4)
sky=p('Mirror blue','628795',.14,.49,.26)
cloud=p('Mirror grey','8c9da2',.21,.41,.19)
ghost=p('Reflected window','d3cfad',.12,.43,.39)
mahogany=p('Sapele','713c29',.41,.06,.105)
brass=p('Lacquered brass','c99448',.26,.48,.15)
ox=p('Oxblood vinyl','8a3026',.36,.04,.16)
leather=p('Leather welt','b55338',.46,.02,.12)
crease=p('Seam','56221e',.53,.025,.11)
rubber=p('Foot pad','37352f',.68,.04)
blue=p('Cobalt stripe','274b9d',.27,.19,.57)
candy=p('Marine vermilion','e93121',.24,.14,.6)
bone=p('Terrycloth','eee0c4',.89,.04,.14)
amber=p('Bay rum','784018',.21,.14,.24)
mint=p('Shaving lotion','1d736d',.13,.39,.36)
jade=p('Shampoo','477b64',.42,.09,.17)
coral=p('Aftershave','d36b49',.37,.046,.24)
s.room([s.wall,paper],pine,1.756,.998,True)

def turn(x,y,levels,n=12):
    """Lathed enamel and porcelain with a separate finish on each profile band."""
    ring=None
    for mat,height,radius in levels:
        loop=h.ring([(x+cos(t)*radius,y+sin(t)*radius,height) for t in (j*tau/n for j in range(n))])
        if ring is None:
            h.face(mat,loop[::-1])
        else:
            h.bridge(mat,ring,loop)
        ring=loop
    h.face(mat,ring)


# Satin pinlines on the shopfront and celadon skirting under the street panes.
b(cloud,0,-.176,2.331,5.25,.028,.356)
for side in (-1,1):
    b(brass,0,-.009,2.336+.145*side,5.321,.019,.013)
b(pine,-.705,-.09,2.342,1.418,.157,.298,.018)
b(s.pearl,-.706,-.008,2.341,1.339,.03,.244,.008)
s.label(black,-.716,.01,2.348,.202,'理容',.088,1.665)
for side in (-1,1):
    for k in range(3):
        line(blue if k!=1 else candy,-.714+side*(.376+.069*k),.009,2.261,
             -.634+side*(.376+.069*k),2.424,.038)
for x in (-1.507,-.064):
    b(pine,x,-.054,1.105,.055,.07,2.013,.013)
    b(brass,x,-.014,1.105,.009,.008,2.009)
b(pine,-.691,-.046,.221,3.838,.091,.332)
b(brass,-.686,-.008,.367,3.83,.016,.023)
b(chrome,-.686,-.06,.418,3.83,.12,.042,.005)
for i in range(24):
    for j in range(2):
        b(green if (i+j)%5 else tile,-2.518+i*.159,.005,.157+.134*j,.155,.007,.129)
# Discreet service menu with prices in the right-hand window.
b(mahogany,-2.185,-.131,1.207,.477,.028,.652)
b(paper,-2.185,-.114,1.207,.446,.008,.61)
for j in range(7):
    z=1.434-j*.073
    panel(candy if j==0 else black,-2.095,-.109,z,.125+.04*rng.random(),.017)
    panel(grey,-2.189,-.109,z-.032,.339,.003)
    for i in range(4):
        panel(black,-2.263-.025*i,-.109,z,.014,.024)
for x in (-2.373,-2.004):
    r(brass,(x,-.13,1.525),(x,-.095,2.124),.0035,5)
h.finish('03 • Glazed stall riser, price list and transom')

# A cylindrical barber pole recessed in the narrow window beside the door.
x,y=2.434,-.136
for z in (.362,1.96):
    b(chrome,2.503,-.112,z,.294,.136,.057,.016)
    b(s.rail,2.576,-.128,z,.088,.149,.18,.019)
turn(x,y,[(black,.278,.069),(chrome,.296,.125),(bright,.318,.147),
          (chrome,.384,.146),(grey,.398,.132),(chrome,.438,.143),
          (bright,.451,.116),(black,.472,.111)],20)
turn(x,y,[(grey,1.772,.114),(chrome,1.805,.142),(bright,1.833,.14),
          (chrome,1.875,.142),(grey,1.887,.117),(bright,1.902,.137),
          (chrome,1.929,.087),(black,1.936,.087)],20)
turn(x,y,[(globe,1.931,.068),(globe,1.959,.094),(globe,2.001,.1),
          (globe,2.056,.077),(globe,2.081,.043),(globe,2.092,.009)],16)

# Four twisted strips sweep continuously around a common axis. Progressive
# angular offsets form a real helix rather than printed diagonal quads.
n=24
segments=76
layers=[]
for k in range(segments+1):
    z=.46+k*(1.788-.46)/segments
    layers.append(h.ring([(x+.109*cos(a), y+.109*sin(a), z)
                           for a in (i*tau/n+(z-.46)*tau/.386 for i in range(n))]))
for lower,upper in zip(layers,layers[1:]):
    for i in range(n):
        j=(i+1)%n
        h.face((s.pearl,candy,globe,blue)[i//(n//4)],[lower[i],lower[j],upper[j],upper[i]])
# Long, narrow reflections on the outer clear sleeve.
for dx,w in ((.061,.007),(.075,.002),(-.092,.004)):
    panel(s.pearl,x+dx,y+(.114**2-dx**2)**.5,1.123,w,1.336)
h.finish('04 • Spiral sign, reflective sleeve and milk-glass finial')


def pad(x,y,z,width,length,height):
    # Real lofted upholstery with a rolled piping edge and separate underside.
    last=None
    for material,dz,inset in ((crease,-.5,.042),(ox,-.326,.016),(ox,.199,.0),
                              (leather,.232,.002),(ox,.461,.031),(ox,.5,.076)):
        pts=h.rect(x,y,width-inset,length-inset,.052,2)
        loop=h.ring([(a,c,z+dz*height)for a,c in pts])
        if last is None:
            h.face(material,loop[::-1])
        else:
            h.bridge(material,last,loop)
        last=loop
    h.face(ox,last)


def chair(x,y,angle):
    begin=len(h.verts)
    # Foot-operated hydraulic stand, pedal and skirt.
    turn(x,y,[(rubber,.057,.332),(chrome,.07,.35),(bright,.092,.348),(ivory,.115,.319),
              (ivory,.148,.238),(chrome,.159,.158),(white,.247,.142),(chrome,.278,.12),
              (bright,.278,.104),(chrome,.446,.104),(grey,.468,.13)],16)
    h.tube(chrome,[(x-.084,y-.04,.241),(x-.243,y+.139,.147),
                   (x-.361,y+.156,.144),(x-.408,y+.146,.151)],.018,7)
    b(rubber,x-.382,y+.154,.164,.145,.095,.036,.026)
    b(ivory,x,y,.482,.517,.512,.124,.088,3)
    pad(x,y,.59,.548,.528,.155)
    # Backrest slightly reclined. A contour seam catches the ceiling light.
    start=len(h.verts)
    b(ivory,x,y-.273,.908,.56,.115,.645,.055,3)
    b(chrome,x,y-.208,.914,.536,.046,.624,.019)
    b(ox,x,y-.167,.917,.526,.122,.606,.05,2)
    for j in range(5):
        for d in (-1,1):
            line(leather if d==1 else crease,x-.203+j*.101+d*.003,y-.105,.734,
                 x-.203+j*.101+d*.003,1.124,.005)
    for side in (-1,1):
        r(chrome,(x+.084*side,y-.258,1.18),(x+.084*side,y-.258,1.396),.015,7)
    b(ivory,x,y-.239,1.367,.325,.104,.155,.042,2)
    b(ox,x,y-.197,1.366,.34,.141,.137,.052,2)
    for j in range(start,len(h.verts)):
        a,c,e=h.verts[j]
        h.verts[j]=a,c-.18*(e-.628),e
    # Swept arms and brass footrest fitted with rubber anti-slip tread.
    for side in (-1,1):
        u=x+.32*side
        b(ivory,u,y,.673,.096,.438,.302,.036,2)
        b(pine,u,y+.209,.669,.068,.046,.213,.016)
        b(chrome,u,y-.009,.824,.124,.508,.043,.04)
        b(ox,u,y-.009,.856,.113,.506,.068,.043,2)
        h.tube(chrome,[(x+.178*side,y+.208,.51),(x+.178*side,y+.348,.472),
                       (x+.178*side,y+.518,.282),(x+.178*side,y+.596,.251)],.018,7)
        r(brass,(u+.044*side,y+.135,.71),(u+.088*side,y+.135,.71),.04,9)
    b(black,x,y+.37,.436,.324,.082,.137,.035)
    b(bright,x,y+.593,.25,.484,.227,.04,.036,2)
    b(rubber,x,y+.591,.275,.455,.20,.021,.032)
    for i in range(8):
        b(black,x,y+.515+i*.021,.291,.419,.011,.009)
    for j in range(begin,len(h.verts)):
        a,c,e=h.verts[j]
        h.verts[j]=(x+(a-x)*cos(angle)-(c-y)*sin(angle),
                    y+(a-x)*sin(angle)+(c-y)*cos(angle),e)


chair(.4,-.96,-.377)
chair(-1.035,-1.059,.622)
h.finish('05 • Hydraulic chairs, oxblood upholstery and tread plates')

# Staggered fired tile behind the basin area.
for j in range(6):
    for i in range(24):
        panel(tile if rng.random()>.27 else tile2,-2.486+i*.214,-2.415,.181+j*.179,.208,.171)
for x in (-1.172,.468):
    b(mahogany,x,-2.353,1.616,1.428,.126,1.38,.012)
    b(brass,x,-2.278,1.618,1.352,.028,1.294,.008)
    b(sky,x,-2.257,1.617,1.286,.018,1.228)
    # The virtual room in the mirrors is shallow. Broken slats and an
    # off-axis second frame pick up the reflected transom across the street.
    panel(cloud,x,-2.246,1.638,1.271,1.154)
    for i in range(9):
        z=2.115-i*.043
        panel(ghost,x,-2.244,z,1.261,.024)
        panel(grey,x,-2.242,z-.014,1.26,.005)
    for i in range(3):
        a=x-.434+i*.422
        panel(sky,a,-2.244,1.396,.408,.643)
        for j in range(3):
            panel(ghost,a+.117-j*.113,-2.242,1.626-j*.026,.071,.043)
    for u in (-.59,-.184,.347):
        panel(grey,x+u,-2.238,1.632,.023,1.154)
    line(ghost,x-.585,-2.233,1.18,x+.223,2.136,.012)
    for side in (-1,1):
        a=x+.665*side
        b(chrome,a,-2.244,1.705,.053,.073,1.148)
        r(globe,(a,-2.174,1.208),(a,-2.174,2.186),.026,9)
        for z in (1.187,2.204):
            b(white,a,-2.197,z,.071,.096,.067,.011)
    b(jade,x,-2.084,.439,1.432,.658,.757)
    for k in range(2):
        a=x+(k-.5)*.691
        b(green,a,-1.738,.443,.679,.027,.681)
        b(chrome,a,-1.711,.706,.228,.031,.021,.007)
    b(white,x,-2.087,.835,1.482,.651,.066,.025)
    # Bowl: broad rolled rim with a recessed plug and a bright mixer tap.
    ring=None
    for material,z,d in ((ivory,.86,.193),(white,.958,.244),(white,.967,.213),
                         (green,.907,.126),(green,.871,.042)):
        loop=h.ring([(x+cos(t)*d*1.33,-2.039+sin(t)*d,z)for t in (j*tau/18 for j in range(18))])
        if ring is not None:
            h.bridge(material,ring,loop)
        ring=loop
    h.face(chrome,ring)
    h.tube(chrome,[(x,-2.307,.862),(x,-2.307,1.053),(x,-2.284,1.086),
                   (x,-2.217,1.098),(x,-2.167,1.075),(x,-2.152,1.04)],.012,7)
    for side in (-1,1):
        u=x+.106*side
        r(chrome,(u,-2.298,.865),(u,-2.298,.966),.019,7)
        b(candy if side<0 else blue,u,-2.297,.974,.074,.033,.017,.012)
h.finish('06 • Mirrors, wall sconces and twin washstands')


def bottle(x,y,z,m,t):
    turn(x,y,[(m,z,.039),(m,z+t*.606,.041),(m,z+t*.738,.024),
              (m,z+t*.855,.018),(black,z+t*.867,.019),(black,z+t,.019)],8)
    panel(bone,x,y+.042,z+t*.353,.054,t*.334)
    panel(pine,x,y+.044,z+t*.374,.04,.009)

for x in (-1.17,.468):
    for j in range(3):
        bottle(x+.382+.112*j,-1.886,.869,rng.choice((amber,jade,mint,coral)),.165+.059*(j%2))
    for j in range(3):
        b(bone,x-.508,-1.927,.899+.057*j,.32,.265,.054,.045,2)
        b(s.wall,x-.508,-1.788,.911+.057*j,.219,.006,.004)
# Frosted timber cabinet by the entrance with a stock of bottled lotions.
b(mahogany,1.958,-2.229,1.023,1.136,.363,1.918,.018)
for j in range(4):
    b(s.wood,1.966,-1.95,.738+j*.306,1.124,.337,.037)
    for k in range(6):
        bottle(1.526+.168*k,-1.883,.759+j*.306,(amber,mint,ivory)[j%3],.187+.033*(k%2))
for side in (-1,1):
    b(green,1.957+.277*side,-2.031,.384,.523,.052,.581)
    b(brass,1.957+.063*side,-1.991,.465,.028,.053,.143)
h.finish('07 • Towel folds, shaving lotions and dispensary')

