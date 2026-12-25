"""Timber and metalwork for the two onsen streets. X across, Y towards the road, Z up."""
from math import cos, exp, pi, sin, tau
from pathlib import Path
import runpy

Workshop = runpy.run_path(str(Path(__file__).parent.parent / 'roads/coachworks.py'))['Workshop']


def timber(w):
    cedar = w.paint('赤杉 • stain', 'ebe2d5', .43, .04)
    cedar['dye'] = True
    return (cedar, w.paint('Smoked oak', '44231b', .46, .03),
            w.paint('End grain', 'bd8255', .64, .03), w.paint('Urushi', '2b1815', .33, .12),
            w.paint('Old brass', 'bb893f', .38, .65))


def band(w, mat, xs, curve, y, depth, lo, hi):
    # The lower edge, back, shoulder and top are continuous even in the inflection.
    w.loft(mat, [[(x, y + dy, curve(x) + h)
                  for dy, h in ((-depth, lo), (0, lo), (0, hi), (-depth, hi))] for x in xs])


def crest(w, x, y, z, r, gold, dark):
    # Gilded plum blossom on a recessed black boss, each petal cast separately.
    def disc(m, u, v, size, h, n):
        w.rod(m, (x+u*r, y, z+v*r), (x+u*r, y+h*r, z+v*r), size*r, n)
    disc(gold, 0, 0, 1, .17, 20)
    disc(dark, 0, 0, .89, .22, 20)
    for i in range(5):
        a = tau*i/5
        disc(gold, .46*sin(a), .46*cos(a), .313, .27, 8)
    disc(gold, 0, 0, .139, .32, 8)


def karahafu():
    w = Workshop('唐破風')
    cedar, oak, grain, dark, gold = timber(w)
    pale = w.paint('Bamboo reed', 'c39153', .48, .06)
    shade = w.paint('Aged copper', '344440', .58, .38)
    rim = w.paint('Folded edge', '80a290', .4, .44)
    patina = [w.paint('Verdigris '+str(i), c, .55, .3)
              for i, c in enumerate(['578574', '5c8173', '577868', '51776e'])]
    silk = w.paint('絹 • light through silk', 'ffbe6f', .75, .02, 1.03)
    # Bell-shaped swept eave, slight upward kick at the tips. A continuous
    # rolled drip over a return and a pair of recessed gilded lines.
    def arc(x):
        return .268 + .868*exp(-1.04*x*x) + .098*(x/2)**8
    spans = [2.1*i/20 for i in range(-20,21)]
    band(w, oak, spans, arc, .887, 1.654, -.182, .019)
    band(w, cedar, spans, arc, .963, .159, -.173, .012)
    band(w, dark, spans, arc, .979, .046, -.132, -.02)
    band(w, gold, spans, arc, .986, .012, -.157, -.142)
    band(w, gold, spans, arc, .986, .013, -.025, -.01)
    band(w, shade, spans, arc, 1.01, 1.82, .016, .074)
    w.tube(rim, [(x,1.025,arc(x)+.05) for x in spans], .029, 6)
    for i,(a,b) in enumerate(zip(spans,spans[1:])):
        w.sheet(patina[(i//3*7)%4], [(x,y,arc(x)+z) for x,y,z in
                ((a,1,.074),(b,1,.074),(b,-.81,.16),(a,-.81,.16))], (0,0,1))
        if not i%2:
            w.bar(rim if i%6 else shade, (a,1,arc(a)+.076), (a,-.81,arc(a)+.16), .027, .046)
            w.box(cedar, a+.047, .35, arc(a+.047)-.194, .061, .99, .051)
            w.sheet(grain, [(a+u,.846,arc(a+.047)-z) for u,z in
                    ((.02,.17),(.074,.17),(.074,.218),(.02,.218))], (0,1,0))
    for s in (-1,1):
        for x in (1.78,2.01):
            w.box(gold, s*x, .979, arc(x)-.077, .045,.026,.134)
        w.rod(gold,(s*1.89,.967,arc(1.89)-.074),(s*1.89,.997,arc(1.89)-.074),.026,8)
    w.finish('Copper standing seams and swept fascia')

    # Scalloped back-lit transom sits behind the bargeboard and its deep shadow.
    # Three timber webs and two tiers of kumiko keep the centre open to the crest.
    xs = [x for x in spans if abs(x) <= 1.47]
    for a,b in zip(xs,xs[1:]):
        w.sheet(silk, [(a,.515,.048),(b,.515,.048),(b,.515,arc(b)-.163),
                        (a,.515,arc(a)-.163)], (0,1,0))
    band(w, cedar, xs, arc, .562, .12, -.236,-.176)
    for j in range(-13,14):
        x = j*.105
        stop = arc(x)-.205
        w.box(cedar if j%4==0 else oak,x,.546,(stop+.06)/2,
              .032 if j%4==0 else .013,.039,stop-.06)
    for z, half in [(.195,1.37),(.37,1.04),(.56,.793),(.747,.547)]:
        w.box(oak,0,.553,z,2*half,.025,.019)
    for s in (-1,1):
        for j in range(4):
            x = s*(.31+j*.184)
            w.bar(pale,(x,.603,.113),(x*1.43,.603,arc(x*1.43)-.203),.021,.023)
        w.bar(cedar,(s*.31,.617,.095),(s*.31,.617,.871),.083,.112)
        w.box(grain,.31*s,.622,.169,.148,.158,.097)
        w.box(cedar,s*.52,.665,.108,.93,.19,.095)
    w.box(dark,0,.546,-.002,3.49,.351,.155)
    w.box(cedar,0,.729,.036,3.37,.055,.082)
    w.box(gold,0,.766,-.014,3.42,.032,.019)
    w.box(cedar,0,.726,.475,.127,.22,.882)
    # Pendant gable ornament with open shoulders and a scalloped lower point.
    w.loft(oak, [[(x,y,z) for x,z in
                [(-.069,1.045),(.069,1.045),(.079,.861),(.18,.72),(.117,.493),
                 (0,.374),(-.117,.493),(-.18,.72),(-.079,.861)]] for y in (.792,1.009)])
    crest(w,0,1,.655,.178,gold,dark)
    w.finish('Back-lit transom and plum blossom pendant')

    # A corbelled cantilever leaves the stone threshold unobstructed.
    for s in (-1,1):
        x = s*1.324
        w.box(oak,x,-.35,-.118,.183,2.42,.158)
        w.box(cedar,x,.31,-.221,.118,1.042,.073)
        for i in range(3):
            y,z = .426+.16*i,-.307+.12*i
            w.box(cedar,x,y-.266,z,.247+i*.08,.632,.102,.019)
            w.box(grain,x,y+.055,z,.183+i*.066,.025,.071,.01)
            w.box(dark,x,y-.216,z-.049,.29+i*.075,.463,.033)
        w.bar(cedar,(x,.08,-.483),(x,.563,-.231),.14,.148)
        w.box(oak,x,.039,-.293,.209,.122,.435)
        # Hang each box lantern from the transom beyond the triangular
        # brace, ahead of the large paper shades on the original eave.
        u = s*.88
        w.rod(gold,(u,.561,-.169),(u,.561,-.064),.024,6)
        for mat,a,z,h in ((dark,.256,-.168,.053),(silk,.207,-.283,.191),
                          (dark,.239,-.399,.051),(gold,.154,-.433,.023)):
            w.box(mat,u,.561,z,a,a,h,.012)
        for i in (-1,1):
            for j in (-1,1):
                w.box(oak,u+i*.099,.561+j*.099,-.284,.024,.024,.198)
        w.box(oak,u,.561,-.292,.215,.215,.014)
        for i in range(5):
            u = s*(.077+.231*i)
            w.box(cedar,u,.14,.014,.043,1.04,.082)
    w.finish('Cedar brackets and threshold lanterns')


def chidori():
    w = Workshop('千鳥破風')
    cedar, oak, grain, dark, gold = timber(w)
    lime = w.paint('漆喰', 'eddbbc', .82, .014)
    tile = [w.paint('燻し瓦 '+str(i), c, .38, .26) for i,c in
            enumerate(['383d4a','2e313a','424854','363746'])]
    ash = w.paint('Tile arris', '81817d', .58, .21)
    paper = w.paint('格子', 'ffcb82', .91, .01, 1.16)

    # A shallow roof saddle. The rear falls into the main roof pitch.
    def arc(x):
        return 1.567-.799*abs(x)+.099*x*x
    xs = [.152*i for i in range(-12,13)]
    band(w, oak, xs, arc, .537, 2.472, -.158, 0)
    band(w, cedar, xs, arc, .583, .136, -.141, -.026)
    band(w, grain, xs, arc, .599, .028, -.142, -.12)
    band(w, tile[0], xs, arc, .636, 2.575, -.018,.028)
    for i in range(9):
        y = .612-i*.294
        for a,b in zip(xs,xs[1:]):
            w.sheet(tile[(abs(round(a*2))+i)%4], [(x,k,arc(x)+z) for x,k,z in
                ((a,y,.048),(b,y,.048),(b,y-.297,.048),(a,y-.297,.048))], (0,0,1))
        # Raised overlaps running down the slope. The uphill edge is in
        # shadow, with a narrower lip catching the cool light on each roll.
        for a,b in zip(xs[::2],xs[2::2]):
            for m,t,k in ((tile[1],-.042,.003),(tile[2],.003,.047)):
                w.sheet(m, [(x,y+j,arc(x)+z) for x,j,z in
                    ((a,t,.084 if t>0 else .044),(b,t,.084 if t>0 else .044),
                     (b,k,.044 if k>.01 else .084),(a,k,.044 if k>.01 else .084))], (0,0,1))
        for side in (-1,1):
            u = side*1.84
            w.rod(tile[(i+2)%4], (u,y,arc(u)+.022), (u,y-.299,arc(u)+.022), .075,8)
            w.rod(ash,(u,y+.012,arc(u)+.022),(u,y-.014,arc(u)+.022),.078,8)
    for s in (-1,1):
        # Overlapping end tiles; round tile ends repeat at each interlock.
        end = xs[:13] if s<0 else xs[12:]
        w.tube(tile[2], [(x,.641,arc(x)+.031) for x in end], .066)
        for x in end[::2]:
            if not x:
                continue
            w.rod(tile[1],(x,.581,arc(x)+.033),(x,.709,arc(x)+.033),.078,9)
            w.rod(ash,(x,.702,arc(x)+.033),(x,.718,arc(x)+.033),.056,8)
            w.rod(tile[0],(x,.708,arc(x)+.033),(x,.723,arc(x)+.033),.035,6)
    w.box(tile[1],0,-.632,1.6,.272,2.696,.096)
    w.rod(tile[2],(0,-1.985,1.674),(0,.726,1.674),.1,10)
    crest(w,0,.704,1.643,.156,ash,tile[1])
    w.finish('Swept tiled roof and ridge cap')

    # Rectangular loft vent and plaster cheeks set back from the roof edge.
    w.loft(lime, [[(x,y,z) for x,z in [(0,1.481),(1.512,.445),(1.512,-.028),(-1.512,-.028),(-1.512,.445)]]
                  for y in (-1.91,.163)])
    w.box(oak,0,.232,.065,3.372,.245,.153)
    w.box(grain,0,.361,.09,3.388,.045,.026)
    w.box(cedar,0,.234,.846,1.653,.166,.086)
    w.box(dark,0,.206,.48,1.391,.078,.69)
    w.box(paper,0,.251,.48,1.276,.031,.612)
    for j in range(-8,9):
        w.box(oak,j*.076,.299,.478,.031,.064,.624)
    for j in range(2):
        w.box(cedar,0,.333,.363+j*.22,1.317,.039,.027)
    for i in (-1,1):
        for u in (.716,1.078,1.429):
            height = arc(u) - .22
            w.box(cedar,i*u,.237,.091+height/2,.106,.197,height)
        w.bar(oak,(0,.298,1.387),(1.601*i,.298,.332),.167,.085)
        w.box(cedar,1.428*i,.255,.338,.116,.514,.104)
        w.box(grain,1.428*i,.516,.338,.096,.024,.074)
    w.box(dark,0,.446,1.226,.117,.251,.387)
    crest(w,0,.544,1.102,.109,gold,dark)
    w.finish('Plaster crib and illuminated attic grille')


def raintray():
    w = Workshop('軒樋')
    copper = w.paint('Aged copper', '7d5946', .4, .49)
    shade = w.paint('Rebate', '493b36', .57, .32)
    verdigris = w.paint('Seam', '668377', .51, .45)
    lead = w.paint('Folded rim', 'b69677', .36, .57)
    spike = w.paint('Forged iron', '494246', .6, .61)
    # Open six-facet trough. Closed returns and cradles follow the same arc.
    def cradle(mat, a, b, r, wall):
        w.loft(mat, [[(x,.077+t*cos(i*pi/6),.035-t*sin(i*pi/6))
            for t,steps in ((r-wall,range(7)),(r,range(6,-1,-1))) for i in steps] for x in (a,b)])
    for i in range(5):
        x = -3.5+i*1.4
        cradle(copper if i%2 else shade,x,x+1.4,.09,.008)
        if i:
            cradle(verdigris,x-.023,x+.023,.094,.007)
    for x in (-3.493,3.493):
        w.loft(verdigris, [[(u,.077+.096*cos(i*pi/6),.035-.096*sin(i*pi/6))
                              for i in range(6,-1,-1)] for u in (x-.011,x+.011)])
    w.rod(lead,(-3.504,.166,.038),(3.504,.166,.038),.012,6)
    w.box(copper,0,-.013,.058,7,.022,.076)
    for i in range(10):
        x = -3.176+i*6.352/9
        cradle(spike,x-.021,x+.021,.106,.014)
        w.bar(spike,(x,-.038,-.136),(x,.09,-.06),.037,.031)
        w.box(lead,x,.183,.034,.022,.019,.037)
    # Hopper with a swaged outlet and a dog-leg that returns under the eave.
    w.loft(verdigris,[[(3.12+t*cos(i*pi/5),.069+t*sin(i*pi/5),z) for i in range(10)]
                     for t,z in [(.053,-.189),(.069,-.144),(.112,-.091),(.122,.036)]])
    w.tube(copper,[(3.12,.069,-.149),(3.12,.069,-.238),(3.12,.031,-.291),
                   (3.12,-.284,-.382),(3.12,-1.052,-.418)], .047,8)
    for z in (-.069,-.173):
        w.rod(lead,(3.12,.069,z),(3.12,.069,z+.017),.114 if z>-.1 else .062,10)
    w.finish('Trough, iron cradles and swaged return')
