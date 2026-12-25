"""Hokuto • station cab, 1986. X forward, metres, Z=0 at the tyre patches.

A short formal saloon for the existing rank bays. The pressed doors,
brightwork and sculpted steel wheels remain separate editable assemblies.
"""
from math import cos, sin, pi, tau
from pathlib import Path
import runpy

h = runpy.run_path(str(Path(__file__).resolve().parents[1]/'roads/coachworks.py'))['Workshop']('北斗 • 86')
box, rod, bar, sheet, paint = h.box, h.rod, h.bar, h.sheet, h.paint
ivory = paint('Warm ivory lacquer', 'e9dfc2', .234, .22)
pine = paint('Fleet enamel', '2f5d3a', .247, .24)
ivory['tint'] = pine['dye'] = 1
gold = paint('Gilt lining', 'f0b141', .36, .28)
tyre = paint('Tyre wall', '25242a', .81, 0)
rubber = paint('Vulcanised rubber', '16171a', .75, .02)
well = paint('Recess', '0e1012', .83, 0)
iron = paint('Pressed steel', '595961', .4, .42)
alloy = paint('Brushed alloy', '9ba2a8', .29, .61)
chrome = paint('Nickel plate', 'efefec', .17, .72)
seal = paint('Rubber seal', '27252b', .68, 0)
glass = paint('Smoke glass', '233846', .115, .43)
shade = paint('Top tint', '192937', .125, .4)
for pane in (glass,shade):
    # The two signs together mark window film for the game's glass pass.
    pane['tint'] = pane['dye'] = 1
    pane.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .46 if pane == glass else .7
lens = paint('Pressed glass', 'bec5c6', .14, .34)
reflection = paint('Sky return', '95b4bd', .12, .56)
red = paint('Brake lens', 'bd1517', .181, .18)
wine = paint('Reflector', '79121b', .16, .22)
orange = paint('Amber prism', 'fb7318', .185, .15)
white = paint('Linen', 'f8efd8', .56, .03)
enamel = paint('Licence plate', '105847', .36, .12)
ink = paint('Ultramarine', '102349', .38, .07)
milk = paint('Opal andon', 'fff0bf', .28, .085, 1.55)
ruby = paint('Hail lamp', 'fe3414', .25, .12, .77)
axles = (-1.25, 1.37)


def end(m, x, y, z, w, d, t, r=0):
    path = h.rect(y,z,w,d,r,2)
    h.loft(m, [[(a,b,c) for b,c in path] for a in (x-t/2, x+t/2)])


def strip(m, a, b, out):
    for i in range(len(a)-1):
        sheet(m, [a[i], a[i+1], b[i+1], b[i]], out)


def wheels():
    for x in axles:
        rod(iron, (x,-.71,.31), (x,.71,.31), .042)
        for s in (-1,1):
            rings = []
            count = 24
            z = .31*cos(pi/count)
            for m,d,r in ((iron,.628,.198), (rubber,.628,.273), (tyre,.644,.308),
                          (rubber,.791,.31), (tyre,.819,.283), (tyre,.822,.245),
                          (rubber,.82,.211), (alloy,.824,.198), (chrome,.83,.19),
                          (iron,.809,.177), (iron,.812,.128), (chrome,.824,.116),
                          (alloy,.835,.097), (chrome,.84,.062), (iron,.841,.042)):
                ring = h.ring((x+r*cos(t),s*d,z-s*r*sin(t)) for t in
                              [(i+.5)*tau/count for i in range(count)])
                if rings:
                    h.bridge(m,rings[-1],ring)
                else:
                    h.face(iron,ring[::-1])
                rings.append(ring)
            h.face(pine, rings[-1])
            for i in range(10):
                t = i*tau/10
                sheet(well, [(x+r*cos(t+a), s*.814,z+r*sin(t+a))
                             for r,a in [(.141,-.124),(.164,-.155),(.164,.155),(.141,.124)]], (0,s,0))
                if i%2 == 0:
                    u,v = x+.079*cos(t), z+.079*sin(t)
                    rod(alloy, (u,s*.831,v), (u,s*.843,v), .0115, 6)
            box(rubber,x-.364,s*.732,.212,.024,.178,.218)
    h.finish('Steel wheels, turned hubcaps and mudflaps')


def coachwork():
    # A rolled bead around the wheel openings and a deep return to the
    # liner. The door pressing tapers in at the sills and window ledges.
    path = [(-2.139,.252,.752),(-2.124,.252,.793),(-2.062,.252,.822)]
    for x in axles:
        path.append((x-.355,.25,.83))
        path.extend((x-.355*cos(t),.306+.355*sin(t),.83)
                    for t in [i*pi/16 for i in range(17)])
        path.append((x+.355,.25,.83))
    path.extend([(2.065,.252,.818),(2.125,.252,.785),(2.139,.252,.75)])
    box(well,0,0,.532,4.265,1.21,.59,.03)
    for s in (-1,1):
        bands = []
        for x,z,w in path:
            row = [(.595,z), (w-.018,z), (w+.003,z+.016), (w+.009,z+.033),
                   (w,z+.055), (w+.003,.718), (w+.004,.738),
                   (w+.004,.773), (w+.004,.78), (w+.003,.855),
                   (w-.008,.88), (w-.044,.9)]
            bands.append([(x,s*y,v) for y,v in row])
        # Use the path's winding on the undersides of the arches too.
        for a,b in zip(bands,bands[1:]):
            for i,m in enumerate((well,iron,pine,pine,pine,pine,ivory,gold,ivory,ivory,ivory)):
                ids = h.ring([a[i],a[i+1],b[i+1],b[i]])
                h.face(m,ids if s>0 else ids[::-1])
        for x in axles:
            box(well,x,s*.61,.498,.762,.032,.48)
        # Roof-to-sill door cuts, kick strip and push button pulls.
        for x0,x1 in ((-1.02,-.895),(-.117,-.117),(.798,.823)):
            bar(well,(x0,s*.836,.881),(x1,s*.838,.701),.007)
            bar(well,(x1,s*.838,.701),(x1,s*.831,.283),.007)
        for m,z,y,height in ((rubber,.46,.839,.049),(chrome,.474,.85,.012),
                             (alloy,.299,.837,.022)):
            box(m,.063,s*y,z,1.86,.013,height)
        for x in (-.8,.04):
            box(iron,x,s*.836,.814,.172,.014,.046)
            box(chrome,x,s*.848,.821,.166,.014,.022,.006)
            rod(iron,(x-.063,s*.846,.8),(x-.063,s*.854,.8),.008)
        for x in (-1.92,1.9):
            box(chrome,x,s*.827,.829,.16,.012,.046)
            box(orange if x>0 else red,x,s*.837,.829,.146,.009,.032)
        bar(chrome,(-1.404,s*.805,.917),(.838,s*.805,.917),.029,.02)
    # Convex engine and boot lids, with fine seams and a centre crease.
    for s in (-1,1):
        rows = []
        for x,d in ((.62,.033),(1.17,.024),(2.074,.011),(2.139,0)):
            rows.append([(s*x,y,.9+v+d) for y,v in
                         ((-.773,0),(-.68,.012),(-.655,.008),(-.643,.018),
                          (-.07,.033),(0,.039),(.07,.033),(.643,.018),
                          (.655,.008),(.68,.012),(.773,0))])
        for a,b in zip(rows,rows[1:]):
            strip(ivory,a,b,(0,0,1))
        for side in (-1,1):
            bar(iron,(s*.68,side*.655,.941),(s*2.079,side*.655,.919),.008,.007)
            strip(ivory,[(s*x,side*w,.89) for x,w in ((.62,.79),(2.074,.782),(2.139,.704))],
                  [(s*x,side*.773,z) for x,z in ((.62,.933),(2.074,.911),(2.139,.9))], (0,side,0))
        sheet(ivory,rows[-1]+[(s*2.139,.752,.87),(s*2.139,-.752,.87)],(s,0,0))
        end(ivory,s*2.13,0,.809,1.512,.19,.027,.022)
        end(pine,s*2.134,0,.51,1.504,.486,.023,.032)
        for m,z,w,l,t in ((rubber,.399,1.682,2.204,.166),
                          (chrome,.485,1.664,2.199,.038),
                          (iron,.309,1.604,2.178,.021)):
            box(m,s*(l-.145),0,z,.29,w,t,.079,3)
        for side in (-1,1):
            box(rubber,s*2.202,side*.539,.419,.03,.068,.189,.012)
    rod(iron,(-1.49,.476,.208),(-2.191,.476,.208),.038,12)
    rod(well,(-2.19,.476,.208),(-2.194,.476,.208),.031,12)
    h.finish('Lower body, doors, fender returns and brightwork')


def cabin():
    # Glazing follows the inward cant of the pillars. Each end bows away
    # from its straight chord across nine stations.
    def side_y(z):
        return .783-(z-.9)*.318

    for s in (-1,1):
        def pane(material, path, offset=0):
            sheet(material, [(x,s*(side_y(z)+offset),z) for x,z in path],(0,s,0))
        for outer,corners in [
                ([(-.16,.9),(.819,.9),(.177,1.374),(-.16,1.374)],
                 [(-.128,.94),(.702,.94),(.12,1.332),(-.128,1.332)]),
                ([(-1.41,.9),(-.16,.9),(-.16,1.374),(-.978,1.374)],
                 [(-1.162,.94),(-.191,.94),(-.191,1.332),(-.906,1.332)])]:
            cx = sum(x for x,_ in corners)/4
            for m,q in ((ivory,1.052),(chrome,1.027),(seal,1)):
                inner = [(cx+(x-cx)*q,1.136+(z-1.136)*q) for x,z in corners]
                for i in range(4):
                    pane(m, [outer[i-1],outer[i],inner[i],inner[i-1]])
                outer = inner
            a,b,c,d = corners
            p = (a[0]*.14+d[0]*.86,1.277)
            q = (b[0]*.14+c[0]*.86,1.277)
            pane(shade,[p,q,c,d])
            pane(glass,[a,b,q,p])
        pane(seal,[(-.19,.935),(-.126,.935),(-.126,1.338),(-.19,1.338)],.009)
        for x in (-.89,-.145):
            bar(chrome,(x,s*.782,.938),(x,s*.658,1.341),.014)
        for i in range(3):
            z = 1.041+i*.028
            bar(iron,(-1.224+i*.025,s*(side_y(z)+.003),z),(-1.132+i*.025,s*(side_y(z)+.003),z),.008)
        bar(chrome,(-.999,s*.642,1.375),(.211,s*.642,1.375),.019)
    for s in (-1,1):
        bottom,top = (.819,.177) if s>0 else (1.41,.978)

        def arc(t):
            return [(s*(bottom+(top-bottom)*t+.064*(1-u*u)),u*side_y(.9+.474*t),.9+.474*t)
                    for u in (-1,-.96,-.914,-.77,-.49,0,.49,.77,.914,.96,1)]

        last = arc(0)
        for t,m in ((.069,ivory),(.104,seal),(.807,glass),(.91,shade),(.944,seal),(1,ivory)):
            now = arc(t)
            for i in range(len(now)-1):
                mat = ivory if i in (0,9) else seal if i in (1,8) else m
                sheet(mat,[last[i],last[i+1],now[i+1],now[i]],(s,0,1))
            last = now
        if s>0:
            for x in (-.356,.255):
                bar(rubber,(.822,x-.22,.964),(.807,x+.234,.978),.016)
                bar(alloy,(.833,x-.29,.942),(.824,x+.047,.965),.015)
            end(well,.526,.397,1.012,.233,.088,.066,.012)
            end(ruby,.564,.397,1.012,.214,.068,.018,.013)
        else:
            for i in range(7):
                row = arc(.157+i*.095)
                line = [(x-.002,y,z) for x,y,z in row[2:-2]]
                for a,b in zip(line,line[1:]):
                    bar(iron,a,b,.002)
    rings = [[(x,y,z) for x,y in h.rect(-.399,0,l,w,r,3)] for z,l,w,r in
             ((1.359,1.317,1.283,.065),(1.393,1.288,1.249,.088),
              (1.416,1.168,1.124,.154),(1.425,.92,.801,.219))]
    h.loft(ivory,rings)
    h.finish('Pillars, tinted panes, rain gutters and wipers')


def interior():
    # Right-hand steering column, dispatch meter, ribbed rear seat back.
    plush = paint('Moquette', '664441', .77, .01)
    cotton = paint('Crochet covers', 'c9c0a7', .91, 0)
    box(iron,.613,0,.868,.318,1.439,.158,.06)
    box(seal,.407,0,.972,.182,.344,.122,.028)
    end(well,.309,0,.981,.277,.057,.018,.011)
    rod(iron,(.452,-.366,.777),(.247,-.366,.953),.032)
    hoop = [(.23-.59*.164*cos(t),-.366+.164*sin(t),.955+.807*.164*cos(t))
            for t in [i*tau/22 for i in range(22)]]
    h.tube(seal,hoop,.018,6,True)
    bar(iron,hoop[5],hoop[16],.036)
    end(seal,.211,-.366,.957,.139,.075,.064,.014)
    box(seal,-1.141,0,.878,.394,1.482,.116,.045)
    box(plush,-.918,0,.833,.18,1.35,.349,.045)
    for s in (-1,1):
        box(plush,-.079,s*.362,.813,.178,.546,.42,.076,3)
        for x in (-.931,-.105):
            box(cotton,x,s*.362,.986,.195,.46,.078,.037)
            for y in (.292,.432):
                rod(iron,(x,s*y,1.012),(x,s*y,1.127),.009)
            end(plush,x,s*.362,1.127,.311,.156,.141,.056)
            end(cotton,x,s*.362,1.156,.318,.111,.149,.052)
    bar(seal,(.151,0,1.372),(.14,0,1.278),.019)
    end(iron,.132,0,1.264,.263,.073,.033,.027)
    end(reflection,.111,0,1.264,.243,.06,.007,.022)
    h.finish('Right-hand drive, dispatch meter and seat covers')


def mirrors():
    for s in (-1,1):
        box(rubber,1.603,s*.726,.919,.177,.078,.032,.029)
        bar(iron,(1.63,s*.718,.914),(1.559,s*.768,1.031),.037,.029)
        bar(chrome,(1.649,s*.731,.923),(1.577,s*.78,1.026),.014,.019)
        end(seal,1.552,s*.763,1.058,.186,.119,.082,.027)
        end(alloy,1.508,s*.763,1.058,.18,.113,.011,.026)
        end(reflection,1.498,s*.763,1.058,.166,.099,.011,.021)
    rod(iron,(-1.79,-.699,.904),(-1.79,-.699,.964),.017)
    rod(alloy,(-1.79,-.699,.964),(-1.932,-.699,1.474),.004)
    h.finish('Fender mirrors and dispatch radio aerial')


def lamps():
    # A recessed central grille, fluted surrounds and sealed twin beams.
    end(chrome,2.148,0,.697,.79,.312,.026,.044)
    end(well,2.161,0,.697,.755,.279,.018,.036)
    for k in range(-3,4):
        end(alloy,2.177,0,.699+k*.036,.729,.008,.02)
    for k in range(-3,4):
        end(iron,2.173,k*.102,.698,.012,.253,.02)
    end(chrome,2.187,0,.706,.09,.092,.018,.015)
    end(ink,2.198,0,.706,.074,.076,.01,.011)
    for s in (-1,1):
        y = s*.571
        end(iron,2.152,y,.707,.36,.242,.018,.012)
        end(chrome,2.168,y,.707,.346,.221,.015,.023)
        end(well,2.178,y,.707,.328,.209,.014,.02)
        for d in (-.08,.08):
            end(alloy,2.188,y+d,.728,.148,.143,.011,.026)
            end(lens,2.197,y+d,.728,.133,.127,.012,.023)
            for j in range(5):
                end(chrome,2.206,y+d+(j-2)*.024,.714,.005,.078,.004)
        end(orange,2.19,y+s*.057,.628,.195,.033,.015)
        end(white,2.19,y-s*.096,.628,.093,.033,.015)
        end(orange,2.133,s*.757,.711,.068,.18,.041,.024)
        # Horizontal wraparound lenses with bright ridges over a dark bed.
        end(rubber,-2.151,s*.511,.712,.537,.228,.019,.021)
        end(chrome,-2.164,s*.511,.712,.519,.21,.016,.018)
        end(wine,-2.176,s*.511,.712,.496,.187,.018,.016)
        for off,w,m in ((-.198,.081,lens),(-.076,.15,red),(.085,.159,red),(.205,.067,orange)):
            for i in (0,1,2):
                end(m,-2.187,s*(.511+off),.655+i*.056,w,.048,.012,.007)
        end(orange,-2.116,s*.784,.714,.061,.162,.062,.017)
    for s in (-1,1):
        z = .399 if s>0 else .689
        x = 2.194 if s>0 else -2.167
        end(chrome,x,0,z,.356,.181,.024,.013)
        end(enamel,x+s*.014,0,z,.334,.16,.007,.005)
        for d in (-1,1):
            rod(alloy,(x+s*.018,d*.103,z+.059),(x+s*.021,d*.103,z+.059),.007)
        # Embossed white-on-green commercial registration, 18-86.
        for i,digit in enumerate(('bc','abcdefg','abcdefg','acdefg')):
            y = s*(i-1.5)*.064
            for code,dy,dz in (('a',0,.037),('b',.021,.019),('c',.021,-.019),
                               ('d',0,-.037),('e',-.021,-.019),('f',-.021,.019),('g',0,0)):
                if code in digit:
                    end(white,x+s*.021,y+s*dy,z-.018+dz,.009 if dy else .045,.038 if dy else .009,.004)
        end(white,x+s*.021,0,z-.018,.014,.008,.004)
    h.finish('Lamp optics, grille and registration')


def lettering():
    # A roof-mounted opal beacon. The two enamel faces both read タクシー.
    box(iron,-.342,0,1.435,.189,.463,.037,.041)
    end(pine,-.342,0,1.466,.533,.052,.19,.021)
    end(milk,-.342,0,1.519,.525,.151,.182,.058)
    for s in (-1,1):
        end(pine,-.34+s*.086,0,1.47,.51,.023,.019)
        for index,paths in enumerate((
                [[(-2,4),(-4,1)],[(-2.8,2.6),(3,2.6),(1.7,-1),(-.6,-3),(-3,-4)],[(-2,.6),(1,-1.6)]],
                [[(-1,4),(-4,.5)],[(-2,2.7),(3,2.7),(2,-.6),(0,-3),(-2.7,-4)]],
                [[(-3,3),(-.6,1.7)],[(-4,.4),(-1.5,-.9)],[(-3,-4),(.4,-2.8),(2.9,-.5),(4,2)]],
                [[(-4,0),(4,0)]])):
            for path in paths:
                def point(pt):
                    y,z = pt
                    return (-.342+s*.096,s*((index-1.5)*.091+y*.008),1.539+z*.008)
                for a,b in zip(path,path[1:]):
                    bar(ink,point(a),point(b),.009)
        # Door roundel with a four-point northern star and two gold wings.
        cx,cz = .343,.596
        for m,d,r in ((gold,.839,.107),(ivory,.841,.1),(pine,.843,.085)):
            sheet(m,[(cx+r*cos(i*tau/24),s*d,cz+r*sin(i*tau/24)) for i in range(24)],(0,s,0))
        sheet(white,[(cx+r*cos(i*pi/4),s*.846,cz+r*sin(i*pi/4))
                     for i,r in enumerate([.078,.027]*4)],(0,s,0))
        for u in (-1,1):
            for j in range(3):
                a = cx+u*.122
                bar(gold,(a,s*.84,.572+j*.024),(a+u*(.092+j*.034),s*.84,.572+j*.024),.006,.012)
        # The fixed rear passenger-door warning panel.
        box(white,-.483,s*.841,.594,.31,.008,.073)
        for i in range(3):
            box(ink,-.483+(i-1)*.092,s*.846,.593,.064,.004,.025)
    h.finish('Fleet crest and opal taxi beacon')


wheels()
coachwork()
cabin()
interior()
mirrors()
lamps()
lettering()
