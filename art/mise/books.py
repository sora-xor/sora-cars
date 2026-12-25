"""古書・雑誌 · open-front neighbourhood bookseller, Shōwa 61. Street at +Y."""
from pathlib import Path
from random import Random
from math import sin, cos, tau
import runpy

CLOSE = globals().get('CLOSE',False)
press = runpy.run_path(str(Path(__file__).with_name('paper.py')))
imprint, soft = press['imprint'], press['soft']

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads' / 'coachworks.py'))['Workshop']
w = Workshop('古書・雑誌')
p, box, bar, rod = w.paint, w.box, w.bar, w.rod
rng = Random(198607)

case = p('Sugi', '884431', .62, .04)
grain = p('Planed cedar', 'b37147', .51, .04, .08)
waist = p('Mahogany', '5b2f23', .6, .04)
veneer = p('Stained oak', '3b2221', .47, .06)
dark = p('Shelf shadow', '211b24', .73, .01)
paper = p('Acid paper', 'ebd1a4', .62, .03, .2)
white = p('Fresh paper', 'fff3d7', .56, .03, .28)
stone = p('Worn terrazzo', '806c5e', .74, .06)
ivory = p('Plaster', 'cda879', .83, .04, .1)
ink = p('Sumi', '171723', .58, .03)
saffron = p('Canary', 'ffbf1e', .37, .04, .23)
crimson = p('Inkpad red', 'da2116', .46, .06, .26)
blue = p('Blue-black', '192743', .42, .08, .04)
turquoise = p('Peacock blue', '097a92', .37, .07, .23)
peach = p('Peach', 'ef967b', .5, .06, .15)
pink = p('Magenta', 'db3278', .53, .04, .21)
lamp = p('Warm fluorescent', 'ffecd4', .21, .07, 1.94)
brass = p('Tarnished brass', 'bc8c51', .28, .67, .07)
oxide = p('Oxide', '283235', .59, .39)
glass = p('Bulb', 'ffd287', .24, .04, 2.19)
linen = p('Edge braid', 'efdebe', .74, .05)
linen['dye']=True
bookcloth=[p('Cloth %02d'%i,clr,.58,.04,.075) for i,clr in enumerate((
    'a55c43','c68454','a8a17f','4a7563','31596a','2f3e5b','8a3842','953521','793550','bc9052','396376','5c4a35'))]
bookcloth += [crimson,blue,paper,white,white,paper,paper,ink,turquoise]
pigment = [crimson, blue, turquoise, saffron, pink, paper]


def panel(m,x,y,z,width,height,tilt=0):
    pts=[(x+u*width*.5+tilt*v*.5,y,z+v*height*.5)
         for u,v in ((1,-1),(-1,-1),(-1,1),(1,1))]
    w.sheet(m,pts,(0,1,0))


def disk(m,x,y,z,r,n=9):
    w.sheet(m,[(x+cos(tau*i/n)*r,y,z+sin(tau*i/n)*r) for i in range(n)],(0,1,0))


def brush(m,x,y,z,size,text,slant=0):
    """A brush pen. Square bodies on a ten-unit grid read down from the top."""
    marks={
      '古':'0,3 10,3/5,0 5,6/2,10 2,6 8,6 8,10/2,9.5 8,9.5',
      '書':'1,1 8,1 8,3.6 1,3.6/0,2.3 10,2.3/5,0 5,6/1,4.8 9,4.8/0,6 10,6/2,10 2,7.2 8,7.2 8,10 2,10/2,8.6 8,8.6',
      '本':'0,3 10,3/5,0 5,10/4.5,3 2,6.5 0,8/5.5,3 8,6 10,8/2.5,8 7.5,8',
      '文':'4.4,0 5.5,1.7/0,2.5 10,2.5/2.6,2.7 4,5.8 6.2,8 9.7,10/7.4,2.8 6,5.7 3.6,8.5 .3,10',
      '庫':'5,0 6,1/10,1.6 1.5,1.6 1.5,6 0,10/2.5,3 10,3/6,2 6,10/3,4 9,4 9,7.3 3,7.3 3,4/3,5.7 9,5.7/2,8.6 10,8.6',
      '円':'1,10 1,.7 9,.7 9,10 7,10/1,5 9,5/5,1 5,5',
      '1':'3,2 5,0 5.5,10',
      '0':'4,0 6,0 8.5,2 8,8 6,10 4,10 2,8 2,3 4,0',
      '5':'8,0 2,0 2,4 6,3.8 8,5 8,8 6,10 2,9.6'
    }
    for i,c in enumerate(text):
        for j,segment in enumerate(marks[c].split('/')):
            pts=[list(map(float,v.split(','))) for v in segment.split()]
            for (u,v),(q,r) in zip(pts,pts[1:]):
                dx=u-q+(r-v)*slant
                dz=v-r
                t=(.36 if c in '書庫' else .55)/(dx*dx+dz*dz)**.5
                pts2=[(x+size*((len(text)*.5-i-.5)*1.18+.5-a*.1+slant*(b*.1-.5)-s*t*dz*.1),
                       y+j*.00024,z+size*(.5-b*.1+s*t*dx*.1))
                      for a,b,s in ((u,v,1),(q,r,1),(q,r,-1),(u,v,-1))]
                w.sheet(m,pts2,(0,1,0))


# Scuffed threshold and a visible run of the shop's raised timber floor.
box(stone,0,-1.25,.024,5.4,2.5,.048)
for j in range(14):
    box(case if j%3 else waist,0,-.23-.164*j,.063,5.34,.161,.027)
box(grain,0,-.126,.064,5.36,.042,.032)
for u in (-1,1):
    box(ivory,2.66*u,-1.25,1.313,.08,2.49,2.574)
    box(veneer,2.596*u,-1.24,.406,.056,2.4,.683)
    box(grain,2.607*u,-1.241,.765,.061,2.415,.052)
box(ivory,0,-2.463,1.324,5.4,.074,2.552)
box(waist,0,-1.25,2.568,5.4,2.5,.064)
for i in range(15):
    box(case,-2.45+i*.35,-1.255,2.507,.046,2.38,.074)
for y in (-1.95,-1.32,-.735):
    box(veneer,0,y,2.444,5.29,.13,.083)
for x in (-1.548,.011,1.548):
    box(ivory,x,-1.33,2.38,1.31,.175,.06)
    for dy in (-.042,.042):
        rod(lamp,(x-.596,-1.33+dy,2.337),(x+.596,-1.33+dy,2.337),.019,6)
for x in (-2.616,-1.433,-.245,2.616):
    box(veneer,x,-.062,1.319,.122,.171,2.55)
    box(case,x,.021,1.32,.092,.016,2.456)
    box(grain,x-.045,.032,1.32,.008,.01,2.452)
    box(oxide,x,-.05,.176,.13,.181,.244)
    for z in (.105,.248):
        disk(brass,x,.044,z,.01,7)
for z,height in ((2.475,.125),(2.104,.085)):
    box(waist,0,-.054,z,5.36,.144,height)
    box(grain,0,.022,z-.01,5.319,.012,.019)
box(ink,0,-.125,2.279,5.187,.039,.289)
for i in range(-22,23):
    x=i*.114
    box(ivory if (i+2)%5 else paper,x,-.096,2.28,.104,.012,.247)
    box(waist,x+.056,-.063,2.28,.019,.078,.273)
box(case,.89,-.025,2.291,1.38,.122,.399)
box(brass,.89,.04,2.291,1.342,.013,.366)
box(blue,.89,.049,2.291,1.321,.014,.34)
brush(white,.903,.058,2.292,.249,'古書')
for x in (.391,1.39):
    disk(crimson,x,.059,2.292,.065)
    disk(white,x,.06,2.292,.043)
    disk(crimson,x,.061,2.292,.034)
w.finish('01 • Sugi lintels, dogwood crest and 古書 plaque')


def spines(x1,x2,y,z,ht,bay,near=False):
    x=x1+.008
    group=0
    while x<x2-.036:
        if group==0:
            width=rng.uniform(.036,.076) if near else rng.uniform(.051,.089)
            h=ht*rng.uniform(.69,.97)
            m=rng.choice(bookcloth)
            group=rng.choice((1,1,1,2,2,3,5,7))
        group-=1
        ht1=h+rng.uniform(-.004,.004)
        width=min(x2-x-.002,width)
        cx=x+width*.5
        fy=y-rng.uniform(0,.022)
        # Deeper stacks only need their visible spines. Give the street
        # stock sides, real page blocks, gilt bands and publisher marks.
        if near:
            # Boards project beyond the top of the leaf block, and
            # the shoulders of a cloth spine curl over both covers.
            box(m,cx,fy-.102,z+ht1*.5,width-.001,.204,ht1,.005,4 if CLOSE else 1)
            box(paper,cx,fy-.111,z+ht1+.001,width-.008,.182,.002)
            panel(veneer,cx,fy+.001,z+ht1*.595,width*.845,ht1*.71)
            if CLOSE:
                # Cloth hinges, a pair of foil rules and the headband
                # between the two boards above the page signatures.
                for k in (-1,1):
                    panel(waist,cx+k*(width*.5-.005),fy+.0007,z+ht1*.5,.0013,ht1-.004)
                    panel(brass,cx,fy+.002,z+ht1*(.59+k*.372),width*.73,.0014)
                box(m,cx,fy-.016,z+ht1+.001,width-.009,.005,.005,.001,2)
                for k in (-1,1):
                    box(veneer,cx+k*width*.164,fy-.113,z+ht1+.0024,.0007,.177,.0008)
        else:
            panel(m,cx,fy,z+ht1*.5,width-.001,ht1)
            w.sheet(paper,[(u,v,z+ht1) for u,v in ((x,fy),(x+width,fy),(x+width,fy-.19),(x,fy-.19))],(0,0,1))
        contrasting = ink if m in (white,paper) else rng.choice([white,paper,brass])
        panel(contrasting,cx,fy+.001,z+ht1*.68,width*rng.uniform(.27,.56),ht1*.22)
        if near or rng.random()<.42:
            panel(contrasting,cx,fy+.001,z+ht1*.14,width*.76,.012)
        if near and rng.random()<.4:
            panel(saffron if bay%2 else crimson,cx,fy+.002,z+ht1*.33,width*.969,.044)
        if near:
            imprint(w,25+int(x*171+z*23)%8,cx,fy+.004,z+ht1*.595,width*.81,ht1*.69)
        x+=width+.001


def rack(cx,y,bays,width,depth,n,step,start,near=False):
    span=bays*width
    top=start+n*step
    box(dark,cx,y-depth+.013,(top+start)*.5,span,.025,top-start)
    for k in range(bays+1):
        x=cx-span*.5+k*width
        box(waist,x,y-depth*.5,(top+.061)*.5,.057,depth,top-.061)
        box(case,x,y+.004,(top+.061)*.5,.036,.009,top-.061)
    box(veneer,cx,y-depth*.5,(start+.055)*.5,span,depth,start-.055)
    for row in range(n+1):
        z=start+row*step
        box(case,cx,y-depth*.5,z,span+.038,depth,.036)
        box(grain,cx,y+.003,z+.006,span+.031,.012,.013)
        if row==n: break
        for k in range(bays):
            x=cx-span*.5+k*width
            spines(x+.03,x+width-.03,y-.012,z+.019,step-.047,k,near)


rack(0,-2.082,5,1.002,.318,6,.334,.216)
# Worker's walkway behind the register and battered paper bags.
box(case,-.884,-1.635,.48,1.135,.538,.819)
box(grain,-.884,-1.631,.914,1.182,.577,.056,.012)
for u in (-1.154,-.863,-.572):
    box(waist,u,-1.345,.763,.275,.041,.187)
    box(brass,u,-1.321,.762,.094,.017,.018)
for j in range(11):
    box(rng.choice(bookcloth),-1.199+rng.uniform(-.023,.02),-1.634,.96+.033*j,.245,.337,.031)
box(paper,-.722,-1.675,1.026,.263,.34,.156,.02)
box(oxide,-.722,-1.531,1.117,.234,.049,.034)
for i in range(6):
    box(brass,-.804+.032*i,-1.507,1.113,.015,.009,.014)
w.finish('02 • Antiquarian shelves and cashier')

# A bank of illustrated comics and periodicals. Each cover has separately
# cut shapes and ink bands. Sport, romance, travel and city motifs repeat.
def cover(x,y,z,a,b,i):
    cloth=pigment[i%len(pigment)]
    alt=pigment[(i+2)%len(pigment)]
    title=ink if cloth in (saffron,paper) else white
    # Folded jacket, trimmed page block and slightly offset back cover.
    depth = .018 + (i%3)*.006
    box(cloth,x,y-depth,z,a,.003,b)
    box(paper if i%3 else white,x,y-depth*.5,z,a-.009,depth-.003,b-.008)
    box(cloth,x+a*.5-.003,y-depth*.5,z,.006,depth,b,.002)
    box(cloth,x,y,z,a,.003,b)
    if CLOSE:
        # A curved fold running from the back wrapper to the front.
        shoulder=x+a*.5-.002
        loops=[w.ring([(shoulder+.005*sin(t),y-depth*(.5+.5*cos(t)),level)
                       for t in [tau*k/16 for k in range(9)]]) for level in (z-b*.5,z+b*.5)]
        for k in range(8):
            w.face(cloth,[loops[0][k],loops[0][k+1],loops[1][k+1],loops[1][k]])
        for k in range(1,6):
            box(veneer,x,y-depth*k/6,z+b*.5-.0036,a-.013,.0007,.0007)
        for k in (-1,1):
            rod(brass,(shoulder+.0054,y-depth*.5,z+b*.28*k-.007),
                      (shoulder+.0054,y-depth*.5,z+b*.28*k+.007),.00085,6)
    # Keep the simple cut-paper fallback if the image is unavailable.
    imprint(w,(i*7+3)%25,x,y+.008,z,a-.002,b-.002)
    def fill(m,d,u,v,c,h):
        panel(m,x+a*u,y+.002+d*.00065,z+b*v,a*c,b*h)
    def circle(m,d,u,v,r):
        disk(m,x+a*u,y+.002+d*.00065,z+b*v,a*r)
    def shape(m,d,points):
        w.sheet(m,[(x+a*u,y+.002+.00065*d,z+b*v) for u,v in points],(0,1,0))
    mode=(i//2+i)%4
    if mode==0:
        # Night issue with city lights.
        circle(saffron,1,-.183,.08,.244)
        for k,h in enumerate((.282,.377,.577,.441,.336)):
            fill(ink,2,.356-.178*k,-.399+.5*h,.175,h)
        for k in range(7):
            fill(white,3,.178*(k%4-1),-.271+.106*(k//4),.06,.025)
    elif mode==1:
        # First volume of a sports story, cropped profile and baseball cap.
        shape(alt,1,[(.439,-.428),(.348,-.244),(.066,-.101),(-.18,-.113),(-.389,-.304),(-.422,-.437)])
        circle(ink,2,.017,.015,.342)
        circle(paper,3,-.012,-.05,.26)
        circle(ink,4,-.15,-.048,.038)
        fill(crimson,5,-.076,.101,.782,.109)
        fill(white,6,-.13,.121,.092,.077)
    elif mode==2:
        # Full moon, snowy pass and contrasting foothill.
        circle(saffron,1,-.227,.102,.159)
        shape(blue,2,[(.46,-.42),(.46,-.212),(.28,-.064),(.16,.174),(.075,.182),(-.28,-.176),(-.44,-.24),(-.46,-.42)])
        shape(white,3,[(.236,.022),(.16,.174),(.075,.182),(-.091,.02),(.031,.062),(.075,.013),(.141,.081)])
        fill(turquoise,4,0,-.326,.918,.095)
    else:
        circle(ink,1,.036,-.06,.336)
        circle(peach,2,0,-.043,.267)
        shape(ink,3,[(-.26,.06),(-.14,.24),(.214,.216),(.223,-.037),(-.042,.072),(-.105,.01)])
        for u in (-.108,.108):
            circle(ink,4,u,-.06,.035)
        fill(crimson,5,0,-.156,.103,.025)
        fill(alt,6,0,-.327,.702,.099)
    for k in range(4):
        fill(title,7,.31-k*.178,.361,.139,.129-rng.random()*.055)
    fill(title,7,-.351,.352,.064,.159)
    fill(white,8,-.317,-.426,.294,.042)


# Face-out magazine racks slanted in shallow steps toward the pavement.
box(veneer,1.827,-.522,1.044,1.456,.392,1.921)
for row in range(5):
    z=.311+.349*row
    y=-.021-row*.054
    box(waist,1.827,(y-.367)*.5,z+.112,1.423,.335+y,.347)
    box(grain,1.827,y+.012,z-.036,1.46,.101,.046)
    for j in range(5):
        issue=row*5+j
        cover(1.263+j*.282,y+.023+.002*(issue%3),z+.15+.004*(issue%2),
              .249+.003*(issue%3),.301+.007*(issue%2),issue)
    box(linen,1.827,y+.071,z+.016,1.426,.008,.018)
    for x in (1.127,2.523):
        bar(brass,(x,y-.02,z+.013),(x,y+.071,z+.013),.012)
for x in (1.11,2.54):
    box(case,x,-.276,1.058,.044,.533,1.935)
    for z in (.335,.988,1.738):
        disk(brass,x,-.007,z,.01,6)
w.finish('03 • Twenty-five covers, wire retainers and stepped display')

# Book bins flanking the open entry.
rack(-2.017,-.252,1,1.023,.33,6,.315,.139,True)
rack(.427,-.544,1,1.21,.369,5,.356,.26,True)
for x,wide in ((.423,1.207),(-2.03,1.03)):
    box(waist,x,-.127,.495,wide,.191,.10)
    box(grain,x,-.029,.728,wide,.022,.32)
    for i in range(14):
        u=x+(i-6.5)*wide/14
        cover_ink=rng.choice(bookcloth)
        height=.406+rng.random()*.039
        box(cover_ink,u,-.136,.545+height*.5,wide/14-.002,.16,height)
        box(paper,u,-.135,.546+height,wide/14-.012,.141,.003)
    box(waist,x,-.024,.504,wide,.043,.121)
    for k in (-1,1):
        box(case,x+k*wide*.46,-.151,.271,.063,.068,.399)
        box(oxide,x+k*wide*.46,-.151,.123,.068,.073,.103)
    box(ink,x,.004,.635,.412,.017,.169)
    box(paper,x,.015,.635,.384,.011,.151)
    brush(crimson,x,.022,.636,.072,'100円' if x>0 else '150円',.16)
box(white,.427,-.51,1.787,.63,.027,.17)
brush(ink,.426,-.493,1.788,.105,'文庫')
w.finish('04 • Pocket editions, price slips and discount bins')

# Frosted bare bulbs under pressed shades.
for x in (.054,1.003,-2.024):
    rod(ink,(x,-.359,2.514),(x,-.359,2.135),.008,5)
    rod(brass,(x,-.359,2.1),(x,-.359,2.201),.035)
    n=44 if CLOSE else 12
    rings=[[(x+cos(tau*i/n)*r,-.359+sin(tau*i/n)*r,z) for i in range(n)]
           for z,r in [(2.027,.157),(2.037,.161),(2.127,.051)]]
    w.loft(oxide,rings)
    rod(brass,(x,-.359,2.021),(x,-.359,2.032),.159,n)
    if CLOSE:
        w.loft(glass,[[(x+r*cos(tau*k/32),-.359+r*sin(tau*k/32),z) for k in range(32)]
                      for r,z in ((.011,1.974),(.032,1.979),(.048,1.99),(.059,2.006),(.063,2.025))])
    else:
        rod(glass,(x,-.359,1.979),(x,-.359,2.025),.063,10)
w.finish('05 • Enamel pendant lamps')
