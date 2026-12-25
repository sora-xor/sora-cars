"""ソラビール · A returnable twenty-bottle case on the shop step.

The 460 × 340 mm rim carries the next crate at a pitch of 290 mm. The two
long faces carry different prints so a stack can be turned end for end.
"""
from math import cos, sin, pi, tau, hypot
from pathlib import Path
from random import Random
import runpy

Workshop = runpy.run_path(str(Path(__file__).parents[1] / 'roads/coachworks.py'))['Workshop']


def build(group):
    h = Workshop('中びん • Sora Beer')
    p, b = h.paint, h.box
    rng = Random(6109)

    # The maximum channel supplies the plastic's lightness to the instance
    # paint. In Blender the original case is the faded sunflower version.
    def polymer(name, colour, roughness):
        m = p(name, colour, roughness, .017)
        m['dye'] = True
        return m

    skin = polymer('Moulded polyethylene', 'f5be31', .39)
    light = polymer('Polished lip', 'ffda58', .31)
    ribs = polymer('Strengthening webs', 'e7a52a', .42)
    valley = polymer('Dirt in seams', 'b78729', .57)
    interior = polymer('Cell dividers', 'cb9528', .58)
    ink = p('Oxide red screen ink', 'a52116', .51, .013, .05)
    ivory = p('Warm enamel keyline', 'fff0c8', .45, .01, .084)
    umber = p('Brewery stamp', '502b24', .49, .015)
    scratches = p('Chalked plastic', 'dbbe82', .65, .02)

    # Rolled, hollow rims. The floor sits clear of the flared foot when the
    # crates are stacked, leaving a line of shadow between cases.
    def rim(m, profile):
        h.loft(m, [[(x,y,z) for x,y in h.rect(0,0,.46-2*i,.34-2*i,.018-i,3)]
                   for i,z in (*profile, profile[0])], False)

    rim(valley, [(.011,0),(.008,.005),(.008,.011),(.014,.011),(.014,0)])
    b(interior,0,0,.012,.436,.316,.011,.007,2)
    rim(ribs, [(.006,.002),(.002,.005),(.002,.016),(.005,.019),(.013,.019),(.013,.002)])
    rim(skin, [(.006,.016),(.006,.198),(.012,.198),(.012,.016)])
    rim(valley, [(.004,.035),(.004,.042),(.007,.042),(.007,.035)])
    rim(light, [(.005,.04),(.001,.041),(.001,.045),(.003,.047),(.007,.047),(.007,.04)])
    rim(ribs, [(.006,.19),(.002,.192),(.002,.199),(.004,.201),(.012,.201),(.012,.19)])
    rim(skin, [(.005,.251),(.004,.269),(.013,.269),(.013,.251)])
    rim(light, [(.007,.247),(.002,.249),(.002,.254),(.013,.254),(.013,.247)])
    rim(valley, [(.003,.266),(.003,.274),(.006,.274),(.006,.266)])
    rim(skin, [(.003,.273),(0,.275),(0,.285),(.003,.29),(.012,.29),(.014,.286),(.014,.273)])
    # Four separate solid corner webs continue through the handle tier.
    for sx in (-1,1):
        for sy in (-1,1):
            b(skin,sx*.211,sy*.157,.143,.034,.022,.261,.008,3)
            b(ribs,sx*.222,sy*.136,.148,.012,.038,.255,.004,2)
            b(light,sx*.196,sy*.161,.145,.009,.018,.256,.002)
    h.finish('01 • Stacking rim, corners and hollow shell')

    # Front and back are read from the outside. The image goes left to right
    # along −X for the front and +X for the back.
    sides = (
            ((-1,0),(0,1),.23,.17), ((1,0),(0,-1),.23,.17),
            ((0,1),(1,0),.17,.23), ((0,-1),(-1,0),.17,.23))

    def xyz(x,y,z):
        return (x*u[0] + y*v[0], x*u[1] + y*v[1], z)

    def block(mat,x,y,z,w,d,height,r=0):
        a,c,_ = xyz(x,y,z)
        b(mat,a,c,z,*( (w,d) if side<2 else (d,w) ),height,r)

    def plate(mat,path,y):
        h.sheet(mat,[xyz(x,y,z) for x,z in path], (*v,0))

    for side, (u,v,extent,depth) in enumerate(sides):
        # Pillars flare into the rim above and the bearer below. Fillets leave
        # actual through-holes for the fingers, with a wider grip in the middle.
        grip = .078 if side<2 else .066
        for s in (-1,1):
            for anchor in (grip,extent-.026):
                profile = [(-.016,.198),(.016,.198),(.009,.203),(.006,.209),
                           (.006,.239),(.009,.245),(.016,.251),(-.016,.251),
                           (-.009,.245),(-.006,.239),(-.006,.209),(-.009,.203)]
                h.loft(skin, [[xyz(s*anchor+x,depth-d,z) for x,z in profile] for d in (.013,.0012)])
                block(light,s*anchor,depth-.005,.225,.006,.009,.052,.001)
            for x in (extent-.048,extent-.036):
                block(ribs,s*x,depth-.006,.117,.004,.011,.15,.0014)
            for j in range(5):
                block(ribs,s*(j+.5)*(extent-.02)/5,depth-.004,.027,.005,.008,.025,.0014)
        block(light,0,depth-.007,.256,2*grip,.011,.008,.003)
        # Scuffs worn into the outside rails. A few flakes in each print
        # let the plastic below the ink show through.
        for i in range(22):
            z,y = rng.choice([(.044,.0006),(.012,.0016),(.196,.0016),(.28,-.0003)])
            x = rng.uniform(-extent+.038,extent-.038)
            w = rng.uniform(.003,.022)
            plate(rng.choice([scratches,valley,light]),
                  [(x,z),(x+w,z-.0009),(x+.002,z+.0012)],depth-y)
        if side<2:
            for x in (-.12,-.04,.04,.12):
                for offset in (0,.003):
                    block(ribs,x,depth-.003,.26+offset,.052,.006,.001)
    # The dividers key together half-way up each row.
    for col in (-1.5,-.5,.5,1.5):
        b(interior,.084*col,0,.085,.003,.316,.14)
        b(ribs,.084*col,0,.156,.004,.316,.003)
    for row in (-1,0,1):
        b(interior,0,.076*row,.091,.436,.003,.15)
        b(ribs,0,.076*row,.161,.436,.005,.004)
    h.finish('02 • Hand holes, combs and worn reinforcing ribs')

    # Original brewery lettering. Stroke coordinates use a ten-unit em.
    paths = {
        'ソ': [[(1,9),(3.3,5.5)],[(9,9.5),(8.1,5.4),(6.9,3.3),(5.1,1.8),(2.4,.6)]],
        'ラ': [[(1.6,9.1),(8.5,9.1)],[(.6,6.1),(9,6.1),(8.5,4.3),(7.1,2.3),(5,1.1),(2.8,.6)]],
        'ビ': [[(1.3,9),(1.3,2),(1.8,1.2),(3,1),(9.3,1.1)],[(1.3,5.2),(6.1,6.3),(8.6,7.2)],
               [(6.35,9.8),(7.36,8.15)],[(8.15,10.1),(9.32,8.5)]],
        'ー': [[(.5,5),(9.5,5)]],
        'ル': [[(3.2,8.9),(3,4.4),(2.3,2.3),(.5,.64)],[(5.8,9.6),(5.8,1.2),(8,2.5),(9.7,5.5)]],
        '中': [[(.8,2.6),(.8,7.7),(9.2,7.7),(9.2,2.6),(.8,2.6)],[(5,.1),(5,10)]],
        '2': [[(1.3,6.7),(2.1,8.5),(3.4,9.3),(6.3,9.3),(8.3,8.2),(8.6,6.4),(7.8,5.1),(1.6,1),(8.9,1)]],
        '0': [[(3,1),(1.5,2.7),(1.5,7.3),(3,9),(7,9),(8.5,7.3),(8.5,2.7),(7,1),(3,1)]],
    }

    for side, (u,v,extent,depth) in enumerate(sides):
        def stroke(mat,line,x,z,w,height,thickness,level):
            coords = [(x+(i-5)*w*.1,z+(j-5)*height*.1) for i,j in line]
            prev = None
            for (a,c),(d,e) in zip(coords,coords[1:]):
                length = hypot(d-a,e-c)
                dx,dz = (c-e)*thickness*.5/length,(d-a)*thickness*.5/length
                plate(mat,[(a+dx,c+dz),(a-dx,c-dz),(d-dx,e-dz),(d+dx,e+dz)],level)
                if prev:
                    plate(mat,[(a,c),(a+dx,c+dz),(a+prev[0],c+prev[1])],level)
                    plate(mat,[(a,c),(a-dx,c-dz),(a-prev[0],c-prev[1])],level)
                prev = dx,dz

        def legend(chars,mid,z,size,step,mat,level):
            for i,ch in enumerate(chars):
                x = mid + (i-(len(chars)-1)/2)*step
                for line in paths[ch]:
                    stroke(mat,line,x,z,size,size,size*.144,level)

        face = depth-.006
        if side == 1:
            # Alternate print on the reverse of the case.
            legend('ソラビール',0,.142,.061,.072,ivory,face+.00065)
            legend('ソラビール',.0015,.14,.061,.072,ink,face+.0015)
            legend('中20',0,.079,.03,.036,umber,face+.0012)
            continue

        # Sloped block wordmark with the lettering punched through to plastic.
        scale = 1 if side == 0 else .658
        def screen(mat,shape,d,offset=0):
            points = [((x-19+.14*(z-5))*.0084*scale+offset,.135+(z-5)*.0081*scale-offset)
                      for x,z in shape]
            plate(mat,points,face+d)

        for m,d,off in [(ivory,.00065,.003),(ink,.0014,0)]:
            screen(m,[(.5,.1),(7.2,.1),(8.7,1.6),(8.7,4.2),(7.4,5.6),(3.2,6.2),
                      (3.2,7.4),(8.4,7.4),(8.4,9.8),(1.7,9.8),(.2,8.3),(.2,5.2),
                      (1.4,4.2),(5.7,3.6),(5.7,2.5),(.5,2.5)],d,off)
            screen(m,[(11.6,.1),(17.4,.1),(19,1.8),(19,8.2),(17.4,9.8),
                      (11.6,9.8),(10,8.2),(10,1.8)],d,off)
            screen(m,[(20.4,.1),(23.3,.1),(23.3,3.7),(24.3,3.7),(26.3,.1),
                      (29.8,.1),(27.15,4.1),(29,5.4),(29,8.3),(27.4,9.8),(20.4,9.8)],d,off)
            screen(m,[(29.55,.1),(32.3,.1),(32.85,2.2),(36.2,2.2),
                      (36.85,.1),(39.8,.1),(36.75,9.8),(32.8,9.8)],d,off)
        screen(skin,[(13,3.1),(13.7,2.5),(15.5,2.5),(16.1,3.1),(16.1,6.9),(15.5,7.5),
                     (13.7,7.5),(13,6.9)],.002)
        screen(skin,[(23.3,5.8),(25.7,5.8),(26.2,6.4),(26.2,6.95),(25.7,7.5),(23.3,7.5)],.002)
        screen(skin,[(33.5,4.35),(35.7,4.35),(34.6,7.8)],.002)
        legend('ソラビール',-.047*scale,.074 if side==0 else .082,.031*scale,.039*scale,umber,face+.001)
        legend('中20',.112*scale,.074 if side==0 else .082,.023*scale,.025*scale,umber,face+.001)
        if not side:
            for _ in range(35):
                x = rng.uniform(-.138,.138)
                z = rng.choice([.099,.173])+rng.uniform(-.002,.002)
                plate(skin,[(x,z),(x+rng.uniform(.001,.007),z+.0004),(x+.002,z+.002)],face+.0025)
    h.finish('03 • Two-colour brewery stencil')

    # Returnable medium bottles. Actual open mouths, double beads and a dark
    # inner bore keep a clear rim highlight at glancing angles.
    glass = [p('Brown glass',hexcode,.156,.17,.07) for hexcode in ('462319','382018','53291a')]
    amber = p('Amber lip', '84471b',.167,.18,.12)
    inside = p('Inside neck','1f1610',.22,.04)
    paper = [p('Collar',hexcode,.48,.014,.09) for hexcode in ('d2b78a','ecd4aa','f2e6c9')]
    neck = p('Gilt neck band','d8a84d',.28,.46,.14)
    for row in range(4):
        for col in range(5):
            x = (col-2)*.084+rng.uniform(-.001,.001)
            y = (row-1.5)*.076+rng.uniform(-.001,.001)
            bottle = rng.choice(glass)
            label = rng.choice(paper)
            angle = rng.uniform(0,tau)
            def turn(radius,z):
                return h.ring([(x+radius*cos(a), y+radius*sin(a), z)
                              for i in range(12) for a in (angle+tau*i/12,)])
            last = turn(.034,.018)
            for mat,rad,z in ((bottle,.034,.167),(bottle,.032,.185),(bottle,.026,.198),
                              (bottle,.018,.212),(bottle,.015,.224),(label,.0144,.233),
                              (ink,.0142,.237),(label,.0138,.244),(neck,.0137,.246),
                              (bottle,.012,.26),(amber,.014,.262),(bottle,.014,.265),
                              (bottle,.0125,.266),(bottle,.0125,.271),(amber,.0146,.272),
                              (bottle,.0146,.278),(amber,.0133,.28),(amber,.0095,.28),
                              (inside,.0095,.249)):
                loop = turn(rad,z)
                h.bridge(mat,last,loop)
                last = loop
            h.face(inside,last)
    h.finish('04 • Twenty returnable amber bottles')
    glass_mesh = group.objects[-1].data
    for face in glass_mesh.polygons:
        if len(face.vertices)==4: face.use_smooth=True
    glass_mesh.set_sharp_from_angle(angle=.76)
