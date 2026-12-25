"""Route 12 • six-cylinder mountain coach, 1986.

Metres, +X forward, passenger door to +Y. The tyre contact plane is Z=0.
Each assembly is linked into the active Blender collection on execution.
"""
from math import cos, sin, pi, tau
from pathlib import Path
import runpy


kit = runpy.run_path(str(Path(__file__).with_name('coachworks.py')))
h = kit['Workshop']('12 • Alpine')
box, rod, bar, plate, paint = h.box, h.rod, h.bar, h.sheet, h.paint

cream = paint('Rice ivory', 'fff0ce', .38)
scarlet = paint('Vermilion enamel', 'c82627', .34, .24)
scarlet['tint'] = 1
sunset = paint('Orange pinstripe', 'ff8c25')
maroon = paint('Oxblood skirting', '781d28')
wine = paint('Plush moquette', '9d3a35', .8, 0)
rubber = paint('Rubber', '151923', .85, 0)
tyre = paint('Sidewalls', '343640', .8, .02)
slate = paint('Pressed iron', '51515a', .49, .33)
steel = paint('Window alloy', '9aa6ab', .35, .43)
polish = paint('Chrome', 'eae7e3', .22, .59)
glass = paint('Pale blue sun tint', '2c596d', .22, .34)
glint = paint('Sun strip reflection', '8ebaca', .19, .48, .27)
oak = paint('Maple handrails', 'ba7046', .55)
straw = paint('Curtains', 'dbab6b', .83, 0)
handle = paint('Rail covers', 'e97823')
forest = paint('Commercial plate green', '12534b')
cloth = paint('White cotton antimacassars', 'f9e7ba', .9, 0, .11)
canvas = paint('Waxed canvas', '3d5a52', .7, 0)
sand = paint('Valise', 'b17c50', .68, .05)
bulb = paint('Tungsten headlamp', 'ffe5ae', .18, .14, 4.2)
amber = paint('Amber marker', 'ff7a11', .19, .16, 2.8)
ruby = paint('Tail light', 'fe2512', .23, .2, 2.4)
linen = paint('Destination blind', 'fff0bc', .75, .02, .99)
brass = paint('Brass buckles', 'e3a955', .33, .51)
inside = paint('Warm light', 'ffd899', .4, .08, 1.35)


def front_panel(mat,x,y,z,w,d,t,r=0):
    path = h.rect(y,z,w,d,r)
    h.loft(mat,[[(u,v,k) for v,k in path] for u in (x-t/2,x+t/2)])


def side(mat,s,y,points):
    plate(mat,[(x,s*y,z) for x,z in points], (0,s,0))


def axle_group():
    # A two-tread rear axle and a single front steering axle. The flanges
    # return inside the rims, leaving a dished face and room for the studs.
    steps = 20
    centre = .471*cos(pi/steps)
    for x in [-2.64,2.64]:
        rod(slate,(x,-.89,centre),(x,.89,centre),.095)
        for s in [-1,1]:
            rings = []
            def ring(y,r,m):
                ids = h.ring((x+r*cos(a),s*y,centre-s*r*sin(a))
                             for a in [(i+.5)*tau/steps for i in range(steps)])
                if rings:
                    h.bridge(m,rings[-1],ids)
                else:
                    h.face(slate,ids[::-1])
                rings.append(ids)
            if x < 0:
                ring(.584,.261,slate)
                ring(.584,.419,tyre)
                ring(.62,.471,rubber)
                ring(.784,.471,rubber)
                ring(.813,.417,tyre)
                ring(.813,.278,tyre)
            ring(.835,.272,slate)
            ring(.835,.432,tyre)
            ring(.876,.471,rubber)
            ring(1.071,.471,rubber)
            ring(1.114,.437,tyre)
            ring(1.125,.387,tyre)
            ring(1.119,.301,rubber)
            ring(1.132,.287,steel)
            ring(1.132,.253,polish)
            offset = 1.143 if x > 0 else 1.069
            ring(offset,.22,steel)
            ring(offset,.14,steel)
            ring(offset+.026,.126,polish)
            ring(offset+.043,.087,scarlet)
            h.face(cream,rings[-1])
            for i in range(8):
                a = pi*i/4
                xx = x+.138*cos(a)
                zz = centre+.138*sin(a)
                rod(polish,(xx,s*offset,zz),(xx,s*(offset+.036),zz),.018,6)
                u = a+pi/8
                side(rubber,s,offset+.0018,
                     [(x+.187*cos(u)+.028*cos(t),centre+.187*sin(u)+.028*sin(t))
                      for t in (i*pi/3 for i in range(6))])
            box(rubber,x-.602,s*.946,.397,.046,.394,.434)
            box(cream,x-.628,s*.946,.237,.009,.359,.041)
            for a in [-1,1]:
                bar(slate,(x,s*.511,.524),(x+a*.612,s*.511,.649),.091,.097)
    box(slate,0,0,.741,9.06,1.142,.584,.116)
    box(rubber,-.46,0,1.009,8.19,2.169,.104)
    box(tyre,-.04,0,.645,3.917,2.145,.585,.075)


def skirt():
    box(cream,0,0,1.112,9.27,2.326,.129,.206,4)
    for s in [-1,1]:
        box(cream,0,s*1.118,1.475,8.991,.09,.601)
        box(cream,s*4.547,0,1.475,.175,2.171,.601,.079,3)
        box(slate,s*4.471,0,1.452,.066,2.144,.528)

    for x,w in [(-3.937,1.371),(0,4.042),(3.937,1.371)]:
        box(scarlet,x,0,.711,w,2.326,.695, .194 if x else .013,4 if x else 1)
        box(maroon,x,0,.367,w,2.326,.116,.179 if x else .012,3 if x else 1)
    for s in [-1,1]:
        # Cut-outs are open above each tyre, with a rolled trim and a
        # dark liner. Fill only the metal outside the circular profile.
        for x in [-2.64,2.64]:
            arch = [(x+.591*cos(a),.462+.636*sin(a)) for a in [j*pi/12 for j in range(13)]]
            for (u,z),(v,k) in zip(arch,arch[1:]):
                side(scarlet,s,1.164,[(u,z),(u,1.112),(v,1.112),(v,k)])
                bar(rubber,(u,s*1.039,z),(v,s*1.039,k),.261,.088)
                bar(steel,(u,s*1.177,z),(v,s*1.177,k),.038,.051)
            for a in [-1,1]:
                box(scarlet,x+.601*a,s*1.113,.703,.059,.099,.717)
                box(maroon,x+.599*a,s*1.112,.389,.064,.098,.157)
        # Rear access hatches, louvres over the diesel and luggage bay locks.
        for a in [-1,0,1]:
            x = 1.279*a
            box(maroon,x,s*1.166,.699,1.259,.015,.521)
            box(scarlet,x,s*1.179,.699,1.223,.012,.484)
            box(rubber,x,s*1.193,.833,.179,.027,.055)
            box(polish,x,s*1.212,.841,.145,.014,.029)
        box(maroon,-3.834,s*1.171,.763,1.021,.018,.409)
        for i in range(6):
            box(slate,-3.834,s*1.188,.59+i*.066,.967,.029,.031)
        for x in [-4.19,-2.006,-.174,2.002,3.356]:
            box(steel,x,s*1.176,.451,.154,.042,.065)
            box(amber,x,s*1.204,.451,.11,.018,.037)
        box(polish,0,s*1.167,1.021,8.96,.032,.058)
        box(maroon,0,s*1.175,1.001,8.933,.021,.022)
        # The upward sweep rolls around the rear pillars below the
        # luggage windows. The mountain and rising sun are enamel inlays.
        for mat,lo,hi in [(scarlet,1.017,1.213),(sunset,1.235,1.288)]:
            side(mat,s,1.167,[(-4.448,lo+.414),(-3.47,lo+.414),(-2.494,lo),
                              (4.452,lo),(4.452,hi),(-2.363,hi),(-3.327,hi+.414),(-4.448,hi+.414)])
        side(scarlet,s,1.174,[(.379+.115*cos(t),1.509+.115*sin(t)) for t in
                               (i*pi/8 for i in range(16))])
        side(cream,s,1.181,[(-.926,1.346),(.071,1.647),(.74,1.346)])
        side(scarlet,s,1.183,[(-.926,1.345),(.067,1.635),(.298,1.49),(.492,1.573),
                                (.859,1.345),(.566,1.401),(.522,1.463),(.387,1.397),
                                (.034,1.527),(-.12,1.467)])
        side(sunset,s,1.186,[(-.671,1.34),(.04,1.463),(.282,1.34)])
        # Horizontal glazing sill and horizontal rain gutter.
        box(rubber,0,s*1.162,1.776,8.965,.026,.055)
        box(polish,0,s*1.173,1.746,8.973,.019,.023)


def salon():
    # Thirty-two separate high-back seats around a walk-through aisle.
    box(slate,-.611,0,1.127,7.69,2.152,.138)
    box(wine,-.601,0,1.203,7.684,.536,.019)
    for i in range(8):
        x = 2.36 - i*.902
        for s in [-1,1]:
            box(slate,x,s*.692,1.359,.141,.51,.337)
            box(wine,x,s*.692,1.582,.483,.832,.127)
            bar(wine,(x-.204,s*.692,1.531),(x-.363,s*.692,2.07),.819,.132)
            for y in [.48,.898]:
                box(wine,x-.364,s*y,2.086,.139,.391,.195,.032)
                box(cloth,x-.36,s*y,2.137,.154,.302,.114,.02)
            bar(oak,(x-.209,s*.283,1.737),(x+.143,s*.283,1.737),.045,.049)
    # Overhead rails, centre lights and pulled-back window curtains.
    for s in [-1,1]:
        box(slate,-.621,s*.914,2.525,7.584,.383,.034)
        for y in [.67,.703]:
            rod(steel,(-4.384,s*y,2.55),(3.166,s*y,2.55),.018)
        for i in range(8):
            x = -4.228 + 1.079*i
            box(steel,x,s*.69,2.622,.038,.04,.157)
            for j in range(3):
                bar(straw if j!=1 else oak,(x-.047+j*.047,s*1.083,1.783),
                    (x-.117+j*.071,s*1.087,2.556),.044,.061)
            box(wine,x-.044,s*1.085,1.962,.208,.104,.055)
    for x in [-3.621,-1.647,.406,2.445]:
        box(steel,x,0,2.626,1.193,.223,.058,.032)
        box(inside,x,0,2.591,1.125,.183,.029)
    # Raised driver platform, dashboard, fare box and wheel on the right.
    box(wine,3.601,-.658,1.719,.563,.612,.16,.042)
    bar(wine,(3.375,-.658,1.733),(3.218,-.658,2.177),.598,.127)
    box(cloth,3.195,-.658,2.225,.171,.476,.124,.033)
    box(slate,4.236,-.549,1.69,.369,1.112,.255,.055)
    box(rubber,4.111,-.631,1.842,.343,.747,.137,.04)
    rod(steel,(4.024,-.639,1.576),(3.883,-.639,1.941),.052)
    h.tube(rubber,[(3.885+.23*cos(t),-.639+.238*sin(t),1.941+.092*cos(t))
                   for t in (i*pi/8 for i in range(16))],.025,6,True)
    box(slate,3.881,-.639,1.939,.093,.431,.056)
    box(forest,3.845,.043,1.784,.33,.254,.458,.023)
    box(steel,3.845,.043,2.018,.369,.278,.058)
    box(rubber,3.877,.05,2.054,.127,.077,.023)
    bar(handle,(3.178,.219,1.781),(3.178,.219,2.587),.048)
    bar(handle,(3.178,.219,2.357),(3.178,1.087,2.357),.043)


def glazing():
    # Opening side windows. The central glass stays optically clear with
    # only fillets, reflected highlights and the dark upper vents opaque.
    for s in [-1,1]:
        for i in range(8):
            x = -4.228 + 1.079*i
            box(cream,x,s*1.112,2.195,.093,.098,.852)
            box(rubber,x,s*1.164,2.197,.136,.028,.854)
            box(steel,x,s*1.182,2.198,.062,.02,.844)
            if i < 7:
                box(glass,x+.54,s*1.129,2.518,1.028,.023,.172)
                box(steel,x+.54,s*1.162,2.419,1.031,.034,.036)
                box(steel,x+.505,s*1.157,2.101,.031,.028,.613)
                side(glint,s,1.144,[(x+.164,2.446),(x+.234,2.446),(x+.339,2.594),(x+.27,2.594)])
                side(glint,s,1.145,[(x+.408,2.446),(x+.427,2.446),(x+.532,2.594),(x+.513,2.594)])
        box(cream,-4.364,s*1.089,2.187,.28,.142,.854,.046)
        box(cream,-4.539,s*.983,2.187,.155,.176,.856,.067)
        box(cream,-4.597,s*.895,2.187,.076,.195,.847)
        bar(cream,(4.522,s*1.062,1.716),(4.378,s*1.062,2.654),.173,.158)
        box(cream,4.316,s*1.11,2.165,.168,.092,.919)
        box(glass,4.195,s*1.12,2.5,.624,.026,.195)
    # Split windscreens with two independently articulated wipers.
    def pane(mat,yz):
        plate(mat,[(4.62-.151*(z-1.644),y,z) for y,z in yz],(1,0,.151))
    bar(rubber,(4.625,0,1.646),(4.478,0,2.621),.078,.044)
    bar(polish,(4.65,0,1.646),(4.503,0,2.621),.026,.017)
    for s in [-1,1]:
        bar(rubber,(4.604,s*.967,1.64),(4.457,s*.967,2.618),.041,.056)
        pane(glass,[(s*y,z) for y,z in [(.037,2.415),(.981,2.415),(.981,2.614),(.037,2.614)]])
        pane(glint,[(s*y,z) for y,z in [(.037,2.397),(.981,2.397),(.981,2.417),(.037,2.417)]])
        pane(glint,[(s*y,z) for y,z in [(.582,2.167),(.644,2.179),(.792,2.37),(.744,2.367)]])
        rod(slate,(4.608,s*.202,1.682),(4.69,s*.202,1.682),.039)
        bar(rubber,(4.687,s*.202,1.682),(4.64,s*.617,1.819),.026)
        bar(rubber,(4.643,s*.32,1.783),(4.61,s*.913,1.877),.024)
        # Rear-view mirror and its triangular chromed support.
        h.tube(slate,[(4.407,s*1.064,2.442),(4.574,s*1.215,2.469),
                      (4.689,s*1.293,2.46),(4.704,s*1.301,2.254)],.024)
        bar(steel,(4.467,s*1.142,2.321),(4.643,s*1.278,2.447),.021)
        front_panel(rubber,4.708,s*1.273,2.116,.191,.345,.08,.022)
        front_panel(steel,4.745,s*1.273,2.116,.158,.311,.024,.024)
        front_panel(glint,4.666,s*1.273,2.116,.167,.309,.014,.02)
    box(glass,-4.592,0,2.497,.041,1.71,.187)
    box(steel,-4.621,0,2.403,.034,1.683,.031)
    box(steel,-4.626,0,2.19,.034,.042,.811)
    # Folding passenger doors with a glazed upper leaf and kick strip.
    for j in range(2):
        x = 3.612+j*.437
        box(rubber,x,1.179,1.023,.441,.035,1.412)
        box(cream,x,1.204,1.061,.396,.021,1.327)
        box(glass,x,1.225,1.272,.309,.025,.63)
        box(glint,x,1.238,1.481,.301,.008,.023)
        box(steel,x,1.227,.533,.342,.021,.153)
        for dx in [-.201,.201]:
            box(rubber,x+dx,1.179,2.174,.051,.056,.877)
        box(glass,x,1.177,2.514,.411,.03,.179)
    box(steel,3.821,1.155,.311,1.012,.216,.074)
    box(amber,3.79,1.265,.321,.518,.016,.037)
    box(steel,3.5,-1.162,2.176,.038,.031,.864)
    box(steel,3.837,-1.161,2.412,1.213,.041,.04)


def panelwork():
    # Bulging chrome waist and paired sealed beams under a central badge.
    for s in [-1,1]:
        x = 4.658*s
        front_panel(cream,x,0,1.321,2.104,.832,.145,.127)
        front_panel(scarlet,x+s*.074,0,1.078,2.123,.314,.036,.093)
        front_panel(sunset,x+s*.079,0,1.285,2.073,.073,.036)
        front_panel(polish,x+s*.081,0,1.702,2.068,.052,.036)
        front_panel(rubber,x,0,.492,2.37,.231,.228,.055)
        front_panel(steel,x+s*.062,0,.471,2.362,.187,.152,.038)
        front_panel(polish,x+s*.13,0,.545,2.263,.046,.037)
        # Commercial 12-57 plate and its two fixing screws.
        front_panel(forest,x+s*.144,0,.529,.504,.218,.036,.018)
        for y in [-.22,.22]:
            box(polish,x+s*.165,y,.583,.012,.016,.015)
        for y,segments in zip((-.158,-.081,0,.081,.158), ('bc','abdeg','g','acdfg','abc')):
            for segment in segments:
                a,b,w,d = {'a':(0,.06,.054,.015),'b':(.027,.03,.015,.06),
                           'c':(.027,-.03,.015,.06),'d':(0,-.06,.054,.015),
                           'e':(-.027,-.03,.015,.06),'f':(-.027,.03,.015,.06),
                           'g':(0,0,.054,.015)}[segment]
                box(cream,x+s*.167,s*(y+a),.524+b,.011,w,d)
    front_panel(steel,4.714,0,.977,.909,.539,.082,.061)
    front_panel(rubber,4.763,0,.978,.836,.506,.041,.075)
    for k in range(6):
        front_panel(polish,4.79,0,.786+.074*k,.77,.028,.037,.007)
    front_panel(maroon,4.82,0,.997,.24,.188,.033,.084)
    for s in [-1,1]:
        plate(polish,[(4.841,s*y,z) for y,z in
                      [(0,1.071),(.124,.952),(.073,.952),(0,1.013)]],(1,0,0))
        front_panel(steel,4.691,s*.819,.91,.647,.358,.096,.042)
        front_panel(rubber,4.744,s*.819,.91,.587,.318,.033,.077)
        for y in [.681,.953]:
            rod(polish,(4.755,s*y,.909),(4.781,s*y,.909),.133,16)
            rod(bulb if y>.9 else cream,(4.78,s*y,.909),(4.793,s*y,.909),.109,16)
        front_panel(steel,4.728,s*.911,1.239,.311,.149,.052,.029)
        front_panel(amber,4.754,s*.911,1.239,.263,.115,.035,.027)
        front_panel(cream,4.783,s*.769,.427,.239,.084,.054,.031)
        # Paired chromed rear lamp bezels and rear engine vent.
        for i in range(3):
            z = 1.174-i*.182
            front_panel(polish,-4.749,s*.954,z,.189,.162,.032,.047)
            front_panel([amber,ruby,ruby][i],-4.775,s*.954,z,.158,.127,.031,.042)
        for i in range(3):
            box(steel,-4.719,s*.69,.88+i*.142,.047,.076,.043)
    front_panel(maroon,-4.719,0,1.014,1.238,.447,.068,.034)
    for i in range(6):
        box(slate,-4.767,0,.824+i*.069,.063,1.164,.031)
    rod(slate,(-4.414,-.696,.304),(-4.787,-.696,.304),.067)
    rod(rubber,(-4.763,-.696,.304),(-4.79,-.696,.304),.053)


def roof():
    # A continuously tapered roof with rounded corners over a thin gutter.
    box(cream,-.058,0,2.711,9.169,2.348,.223,.213,4)
    box(steel,-.059,0,2.619,9.221,2.392,.058,.226,4)
    box(polish,-.062,0,2.663,9.186,2.385,.031,.225,4)
    h.loft(cream,[[(x,y,z) for x,y in h.rect(-.06,0,w,d,r,4)] for z,w,d,r in
                   [(2.812,9.167,2.343,.207),(2.934,9.021,2.262,.241),
                    (3.021,8.831,2.044,.272),(3.063,8.676,1.787,.262)]])
    for s in (-1,1):
        front_panel(steel,4.518,s*.937,2.761,.241,.118,.065,.027)
        front_panel(amber,4.553,s*.937,2.761,.205,.092,.047,.025)
        front_panel(ruby,-4.611,s*.923,2.75,.171,.094,.092,.033)
        for y in [.882,.72,.546]:
            box(cream,-.139,s*y,3.066,7.589,.062,.023)
    # Station-bound linen roller blind, with a separate green route panel.
    front_panel(scarlet,4.497,0,2.79,1.629,.421,.287,.123)
    front_panel(polish,4.639,0,2.79,1.483,.339,.038,.048)
    front_panel(rubber,4.668,0,2.79,1.441,.307,.035,.029)
    front_panel(linen,4.691,.171,2.79,1.052,.263,.019)
    front_panel(forest,4.691,-.535,2.79,.325,.263,.019)
    for (x0,z0),(x1,z1) in kit['characters']('駅前'):
        bar(rubber,(4.707,.171+x0*.029,2.79+z0*.021),
            (4.707,.171+x1*.029,2.79+z1*.021),.012,.019)
    for y,pattern in ((-.603,'bc'),(-.495,'abdeg')):
        for token in pattern:
            a,b,w,d = {'a':(0,.073,.076,.018),'b':(.038,.037,.018,.077),
                       'c':(.038,-.037,.018,.077),'d':(0,-.073,.076,.018),
                       'e':(-.038,-.037,.018,.077),'g':(0,0,.076,.018)}[token]
            box(linen,4.707,y+a,2.79+b,.011,w,d)
    # Raised air-conditioning grille and two rotary cooling fans.
    box(steel,1.493,0,3.124,2.371,1.622,.144,.137,3)
    box(cream,1.493,0,3.245,2.36,1.623,.173,.167,3)
    for s in [-1,1]:
        box(slate,1.49,s*.819,3.253,1.929,.024,.088)
        for i in range(16):
            box(cream,.572+i*.122,s*.84,3.252,.031,.021,.102)
    for x in [.953,2.051]:
        rod(slate,(x,0,3.302),(x,0,3.337),.474,20)
        rod(steel,(x,0,3.329),(x,0,3.369),.117,12)
        for i in range(8):
            t = i*pi/4
            plate(steel,[(x+r*cos(t+a),r*sin(t+a),3.343) for r,a in
                         [(.106,0),(.42,.242),(.415,.583),(.106,.53)]],(0,0,1))
        for j in range(-3,4):
            reach = (.465**2-(.11*j)**2)**.5
            box(cream,x+j*.11,0,3.379,.024,2*reach,.022)


def baggage():
    # A tubular rack with checker runners and two strapped canvas loads.
    for s in [-1,1]:
        for i in range(6):
            x = -3.957 + .633*i
            box(slate,x,s*.88,3.092,.066,.267,.068)
            box(steel,x,s*.955,3.207,.043,.041,.289)
            if s>0:
                box(oak,x,0,3.119,.105,1.86,.031)
    for z in (3.191,3.34):
        h.tube(polish,[(x,y,z) for x,y in h.rect(-2.379,0,3.254,1.939,.103,2)],.019,6,True)
    for x,y,w,d,height,mat in [(-3.18,.119,1.331,1.366,.447,canvas),
                                 (-1.713,-.327,1.031,.863,.526,maroon),
                                 (-1.63,.521,1.19,.636,.383,sand)]:
        h.loft(mat,[[(u,v,3.137+z) for u,v in h.rect(x,y,w-delta,d-delta,.092,2)]
                    for z,delta in [(0,.04),(.08,0),(height-.087,.014),(height,.162)]])
        for s in [-1,1]:
            u = x+s*.307*w
            for v in [-1,1]:
                bar(slate,(u,y+v*d*.506,3.126),(u,y+v*d*.506,3.068+height),.055,.018)
                bar(slate,(u,y+v*d*.506,3.067+height),(u,y+v*(d*.5-.08),3.15+height),.056,.018)
                box(brass,u,y+v*d*.514,3.127+height*.68,.078,.036,.069)
            box(slate,u,y,3.145+height,.057,d-.141,.02)
        box(oak,x,y+d*.519,3.13+height*.61,.269,.052,.052,.015)


for build,label in [
    (axle_group,'Running gear & dished hubs'),
    (skirt,'Body, wheel arches & enamel inlays'),
    (salon,'Seats, luggage rails & driving desk'),
    (glazing,'Screen, sliding lights & folding doors'),
    (panelwork,'Grilles, bumpers & sealed beams'),
    (roof,'Roof pan, fans & linen blind'),
    (baggage,'Roof rack, luggage & straps'),
]:
    build()
    h.finish(label)
