"""水仙座. Local frame in metres. X increases to screen left, Y towards the road."""
from math import sin, cos, pi, tau
from pathlib import Path
import runpy
import bpy

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1]/'roads/coachworks.py'))['Workshop']

# Pixel extents on bill.webp, top left first.
TITLE = (0,0,1536,128)
BLADE = (1560,0,270,994)
END = (0,703,830,294)
ENTRY = (850,703,651,139)
TODAY = (850,863,651,134)
POSTERS = [(370*i,158,340,506) for i in range(4)]


def uv(mat, p):
    # p is a point in Blender coordinates. Read across the face from
    # the spectator's left, for both sides of the projecting cabinet.
    x, y, z = p
    u,v,w,h = mat['print']
    a,b,c,width,height,side = mat['mount']
    s = (side*(y-b) if side else a-x)/width
    t = (z-c)/height
    return ((u+w*.5+s*(w-7))/2048, 1-(v+h*.5-t*(h-7))/1024)


def plates(name, tree, positions, normals, materials):
    return [v for mat,p in zip(materials,positions)
            for v in ((*uv(mat,p), 1) if 'print' in mat else (0,0,0))]


def assembly():
    w = Workshop('水仙座')
    box, bar, rod, paint = w.box, w.bar, w.rod, w.paint
    lacquer = paint('Red oxide enamel','87232a',.32,.28,.08)
    wine = paint('Marquee returns','631d2b',.36,.38,.14)
    brass = paint('Spun gold','dcab61',.29,.71,.17)
    brass2 = paint('Aged brass','866247',.48,.62,.13)
    nickel = paint('Brushed aluminium','aca99a',.32,.68,.08)
    steel = paint('Steelwork','34363c',.53,.45)
    edge = paint('Granite','4d4544',.47,.26,.08)
    rubber = paint('Door seal','211e27',.78,.04)
    opal = paint('Fluted light','ffe8bb',.2,.12,3.35)
    coral = paint('Coral neon','ff3928',.27,.17,4.8)
    amber = paint('Tungsten','ffbc53',.22,.12,5.3)
    bright = paint('New filament','ffe5a5',.25,.07,6.7)
    ink = paint('Back wall','22181c',.87,.02,.05)
    velvet = paint('Auditorium curtain','ac2830',.8,.02,.27)
    pleat = paint('Wine velvet','66182d',.89,.03,.25)
    glass = paint('Bronze door glass','493b3b',.19,.52,.28)
    ceramic = paint('Tiled walls','c48864',.49,.17,.13)
    matinee = paint('Foyer','ffb878',.54,.04,.67)
    lamps = paint('Sconce','faab5f',.23,.22,1.22)
    cords = paint('Velour rope','ad2231',.84,.07,.27)

    # The bake rounds positions to roughly 8 mm. Leave at least 20 mm
    # in front of each backplate so ink cannot coincide with its backing.
    def print_panel(label, region, x, y, z, width, height, gain, side=0):
        mat=paint(label,'fffdf8',.31,.05,gain)
        mat['print']=region
        mat['mount']=(x,y,z,width,height,side)
        quad=[(x if side else x-i*width/2,y+i*side*width/2,z+j*height/2)
              for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        w.sheet(mat,quad,(side,0 if side else 1,0))

    # Deep maroon canopy with rolled corners, return panels and a gutter.
    box(steel,0,1.55,4.11,19.16,3.02,1.72,.136,4)
    box(wine,0,1.564,4.157,19.25,3.047,1.63,.193,4)
    box(steel,0,1.49,5.018,19.38,3.08,.063,.165,3)
    for z in (3.245,5.018):
        box(brass,0,1.596,z,19.445,3.145,.056,.17,4)
        box(wine,0,1.596,z-.06,19.38,3.12,.062,.17,4)
        box(coral,0,1.596,z-.115,19.335,3.104,.04,.165,4)
    box(brass2,0,3.079,4.095,18.72,.09,1.29)
    box(rubber,0,3.125,4.095,18.59,.024,1.221)
    print_panel('Main attraction',TITLE,0,3.16,4.095,18.48,1.155,1.38)
    for x in (-3.034,3.034):
        box(brass,x,3.171,4.095,.045,.044,1.21)
    for s in (-1,1):
        box(brass2,s*9.614,1.59,4.095,.049,2.65,1.18)
        print_panel('Theatre return',END,s*9.664,1.59,4.095,2.54,1.069,1.91,s)
        for z in (3.41,4.813):
            rod(brass,(s*9.644,.24,z),(s*9.644,2.97,z),.034)
        for i in range(4):
            x=s*(9.316+.047*i)
            box(brass,x,3.11,4.094,.022,.068,1.348)
    for sign in (-1,1):
        for i in range(69):
            x=(i-34)*.27
            z=4.10+sign*.713
            m=bright if (i+sign)%5 else amber
            if i in ((5,48) if sign<0 else (14,55,56)):
                m=brass2
            # Low poly caps on the sign board. The glass follows the front
            # of the cap and turns inwards to the gilded reflector.
            def bulb_loop(y,r):
                return [(x+r*cos(i*tau/7),y,z-r*sin(i*tau/7)) for i in range(7)]
            w.loft(m,[bulb_loop(3.089,.049),bulb_loop(3.163,.033)])
    for x in range(-9,10):
        box(brass2,x,1.51,3.055,.015,2.905,.035)
    for x in (-7.8,-4.68,-1.56,1.56,4.68,7.8):
        box(steel,x,1.816,3.081,2.81,.52,.094)
        for dy in (-.13,.13):
            box(opal,x,1.816+dy,3.023,2.66,.112,.033)
    w.finish('01 • Theatre marquee and twin filament rows')

    # Enamel hanging sign. The outer edge faces the street directly,
    # with two fluorescent faces readable from the two approaches.
    sx, sy = 8.80, 1.964
    for z in (5.73,8.533,11.894):
        box(steel,sx,.335,z,.61,.67,.67)
        for sign in (-1,1):
            x=sx+sign*.137
            box(steel,x,1.361,z,.14,2.10,.144)
            bar(steel,(x,.36,z-.537),(x,1.33,z),.073)
            for h in (-.198,.198):
                rod(nickel,(x,.635,z+h),(x,.711,z+h),.044,6)
    box(wine,sx,sy,8.921,.564,2.172,7.354,.103,4)
    for h in (5.262,12.58):
        box(brass,sx,sy,h,.692,2.348,.117,.122,3)
        box(coral,sx,sy,h+.069,.638,2.325,.035,.133,3)
    for s in (-1,1):
        box(steel,sx+s*.281,sy,8.926,.052,2.054,7.106)
        print_panel('Blade',BLADE,sx+s*.331,sy,8.926,1.886,6.992,2.12,s)
        for v in (-1,1):
            box(brass,sx+s*.304,sy+v*.99,8.91,.06,.086,7.189)
            box(amber,sx+s*.345,sy+v*.999,8.91,.024,.029,7.136)
    for i in (-1,0,1):
        x=sx+.116*i
        rod(coral if i else amber,(x,3.063,5.45),(x,3.063,12.4),.029,8)
    # The crown is a backlit film reel with five brass-edged holes.
    for r,a,b,m in ((.801,-.238,.238,wine),(.734,-.255,.255,brass),(.686,-.262,.262,opal)):
        rod(m,(sx+a,sy,13.32),(sx+b,sy,13.32),r,32)
    for s in (-1,1):
        x=sx+s*.264
        for i in range(5):
            a=tau*i/5
            y,h=sy+.429*cos(a),13.32+.429*sin(a)
            rod(wine,(x,y,h),(x+s*.015,y,h),.174,12)
        rod(steel,(x,sy,13.32),(x+s*.029,sy,13.32),.101,12)
    w.finish('02 • Projecting two-sided cinema sign')

    # Marble steps, brass nosings and the three recessed bays. Floors and
    # foundations dip below the sill to meet the sloping pavement.
    box(ink,0,.347,1.584,19.1,.804,3.316)
    box(edge,0,.987,-.071,19.15,2.11,.301)
    box(nickel,0,2.041,.065,19.1,.039,.035)
    box(edge,0,.718,.105,19.06,1.619,.096)
    box(brass2,0,1.529,.13,19.03,.039,.036)
    for i in range(-12,13):
        box(steel,i*.74,1.794,.082,.012,.473,.006)
    for s in (-1,1):
        for x in (s*3.081,s*9.245):
            box(lacquer,x,.774,1.644,.645,.619,2.98,.092,4)
            for z in (.272,.444,2.816,2.96):
                box(brass,x,.78,z,.701,.652,.064,.102,3)
            for i in range(-2,3):
                box(brass2,x+.108*i,1.085,1.604,.034,.056,2.26)
            box(brass2,x,1.167,1.92,.292,.237,1.408)
            box(opal,x,1.224,1.92,.217,.196,1.286,.043,3)
            for z in (1.401,1.87,2.46):
                box(brass,x,1.229,z,.238,.21,.027)
        box(ceramic,s*6.15,.796,1.621,5.46,.128,2.94)
        for z in (.22,.36,2.62,2.71,2.89):
            box(brass2,s*6.15,.871,z,5.46,.061,.038)
        for i in range(12):
            box(brass2,s*(3.6+i*.46),.868,1.472,.02,.036,2.33)
        for i,id in enumerate([0,1,2] if s<0 else [1,0,3]):
            x=s*(4.433+1.732*i)
            box(lacquer,x,.912,1.504,1.605,.127,2.13)
            box(brass,x,.989,1.504,1.532,.048,2.082)
            box(ink,x,1.011,1.504,1.411,.043,2.009)
            print_panel('Lightbox',POSTERS[id],x,1.055,1.504,1.304,1.924,1.09)
            box(brass,x,1.109,2.592,1.493,.319,.102)
            box(bright,x,1.122,2.522,1.284,.262,.024)
    w.finish('03 • Backlit posters and fluted pilasters')

    # Four glazed doors with folded curtains and kick plates.
    for s in (-1,1):
        for j in range(2):
            x=s*(1.326+j*.936)
            box(brass2,x,.916,1.459,.925,.211,2.58)
            box(rubber,x,1.015,1.565,.831,.042,2.213)
            for i in range(9):
                rod(velvet if i%3 else pleat,(x+(i-4)*.085,1.06,.551),
                    (x+(i-4)*.085,1.06,2.619),.059,6)
            for z in (.46,.53,1.183,2.653):
                box(brass,x,1.145,z,.873,.088,.052)
            for dx in (-.406,.406):
                box(nickel,x+dx,1.1,1.524,.056,.097,2.358)
            u=x+s*(1 if j==0 else -1)*.25
            rod(brass,(u,1.281,.88),(u,1.281,1.561),.023)
            for z in (.921,1.526):rod(brass,(u,1.139,z),(u,1.281,z),.019)
        print_panel('Admission',ENTRY,s*1.79,1.15,2.862,1.867,.362,1.28)
    # The little projecting ticket booth with a change tray and brass grille.
    box(brass2,0,1.067,1.55,1.543,.81,2.829,.145,4)
    box(lacquer,0,1.13,.637,1.51,.804,.957,.126,4)
    box(glass,0,1.393,1.826,1.344,.202,1.35)
    box(matinee,0,1.485,1.826,1.146,.036,1.174)
    for i in range(-5,6):
        rod(brass,(.106*i,1.519,1.247),(.106*i,1.519,2.411),.012,6)
    box(brass,0,1.302,1.13,1.67,.941,.107,.132,3)
    box(ink,0,1.58,1.192,.506,.29,.026)
    for m,r,y in ((brass,.232,1.539),(steel,.177,1.568)):
        rod(m,(0,y,1.703),(0,y+.034,1.703),r,20)
    for j in range(-2,3):box(brass2,0,1.61,1.703+j*.052,.273,.008,.017)
    print_panel('Now playing',TODAY,0,1.501,2.732,1.315,.327,1.73)
    for s in (-1,1):
        # The near pair stands on the step. The pair towards the street
        # extends below pavement level to follow the slope of the bend.
        for y,foot in ((1.51,.067),(2.292,-.174)):
            x=s*.795
            cap=.203 if y < 2 else .028
            rod(steel,(x,y,foot),(x,y,cap),.117,10)
            rod(brass,(x,y,cap-.035),(x,y,.981),.029)
            rod(brass,(x,y,.9),(x,y,1.008),.061,10)
        w.tube(cords,[(s*.795,1.51+.782*i/10,.925-.148*sin(i*pi/10)) for i in range(11)],.029,6)
    w.finish('04 • Ticket booth, velvet and lobby doors')
