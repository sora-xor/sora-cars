"""A Tokyo hifi dealer, circa 1986. Street face at Y=0, shop opens towards +Y."""
import bpy
from math import pi, sin, cos
from pathlib import Path
from random import Random
import runpy

kit = runpy.run_path(str(Path(__file__).with_name('machiya.py')),
                     init_globals={'CART_KIT': True, 'PREFIX': 'Sora Sound • '})
Assembly, finish = kit['Assembly'], kit['finish']
rand = Random(865)
steel = finish('Brushed aluminium','aaa89e',.31,.67)
nickel = finish('Nickel caps','d9dfdd',.23,.73)
night = finish('Blue grey paint','253a49',.42,.32)
black = finish('Black vinyl','171b24',.52)
charcoal = finish('Speaker surround','353435',.45)
paper = finish('Bass cone','c08959')
gold = finish('Copper coil','b8813b',.28,.56)
cherry = finish('Walnut','723e29')
birch = finish('Oiled timber','bb7245')
cream = finish('Fired porcelain','d2b699',.54)
mortar = finish('Grout','876f64')
tile = finish('Celadon trim','588e8b')
deep = finish('Mountain blue','084457')
blue = finish('Prussian sign enamel','07345a')
maroon = finish('Sign box','701f28')
red = finish('Scarlet','de2c1c')
aqua = finish('Phosphor','5cefff',.36,0,2.9)
warm = finish('Idle tuner','ffab41',.36,0,1.8)
tube = finish('Show lamps','ffe7b3',.25,.03,3.8)
redlight = finish('Neon red','ff3625',.22,0,3.2)
indigo = finish('Blue fascia','307795',.36,.05,.59)
glass = [finish('Reflected sky','203343',.19,.45),finish('Smoky hallway','85574a',.29,.18,.42),
         finish('Tungsten lobby','ffad69',.29,.14,.94),finish('Workshop','e3efdf',.31,.14,.8)]


def typeface(text, name, mat, x, y, z, size, side=0):
    font = bpy.data.curves.new(name, 'FONT')
    font.body, font.align_x, font.align_y = text, 'CENTER', 'CENTER'
    font.size, font.extrude, font.resolution_u, font.shear = size, .006, 2, .13
    font.materials.append(mat)
    label = bpy.data.objects.new(name, font)
    bpy.context.collection.objects.link(label)
    label.location = (x,y,z)
    label.rotation_euler = (pi/2,0,pi if not side else side*pi/2)
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(label.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ob = bpy.data.objects.new(name, mesh)
    ob.matrix_world = label.matrix_world.copy()
    bpy.context.collection.objects.link(ob)
    bpy.data.objects.remove(label,do_unlink=True)
    bpy.data.curves.remove(font)


def shell():
    a = Assembly('01   •   Stone plinth and ceramic curtain wall')
    a.box(night,0,-5,.072,7.2,10,.144)
    a.box(mortar,0,-6,1.8,7.19,8,3.46)
    for s in [-1,1]:
        a.box(night,s*3.48,-1.02,1.815,.239,2.08,3.54)
        a.box(steel,s*3.31,.03,1.62,.122,.15,3.24)
    a.box(night,0,-4.99,7.11,7.16,9.98,7.24)
    for z in [3.85,6.92,9.97]:
        for j in range(3):
            h=z-.43+j*.33
            # A 10 mm return over the ground floor. At 7.20 m, meshopt
            # rounded the ceramic and shop side onto precisely one plane.
            a.box(cream,0,-5,h,7.22 if z == 3.85 else 7.2,10.018,.312)
            for i in range(-7,8):
                a.box(mortar,i*.468,.013,h,.011,.014,.312)
        a.box(deep,0,-4.985,z+.44,7.23,10.06,.083)
        a.box(tile,0,-4.965,z+.51,7.23,10.09,.062)
    for s in [-1,1]:
        a.box(cream,s*3.472,.018,7.17,.228,.15,6.69)
        a.box(steel,s*3.47,.11,7.17,.05,.053,6.69)
    a.build()
    a = Assembly('02   •   Repair shop and listening room')
    for storey,z in enumerate([5.48,8.55]):
        for j in range(7):
            x = (j-3)*.938
            a.box(steel,x,.044,z,.924,.106,2.12)
            a.box(glass[([3,3,0,2,2,2,1],[0,0,1,1,0,0,0])[storey][j]],x,.102,z,.835,.028,1.97)
            a.box(night,x,.126,z+.612,.852,.04,.046)
            a.box(cream,x,.132,z-.84,.836,.055,.068)
            # Venetian blinds stop at different heights behind each sash.
            for k in range(3+rand.randrange(6)):
                a.box(steel,x,.13,z+.941-k*.119,.817,.027,.043)
            if not storey:
                a.box(black,x,.26,z-.697,.035,.053,.528)
        if not storey:
            for k in range(3):
                a.box(steel,0,.26,z-.93+.212*k,6.53,.036,.048)
        a.box(steel,0,.167,z-1.06,6.8,.38,.097)
        for s in [-1,1]:
            for j in range(5):
                y = -1.26-j*1.56
                a.box(steel,3.591*s,y,z,.039,1.26,1.712)
                a.box(glass[rand.randrange(4)],3.62*s,y,z,.027,1.18,1.59)
                a.box(night,3.64*s,y,z,.06,.056,1.593)
                a.box(night,3.64*s,y,z+.53,.06,1.24,.055)
                a.box(steel,3.642*s,y,z-.873,.158,1.36,.071)
    a.build()


def service():
    # The footbridge looks straight down both side alleys. A weather
    # hood shields the meter glass. Clamps hold the supply off the wall.
    a = Assembly('08   •   Meter boards, conduits and side vents')
    for s in (-1,1):
        a.box(night,s*3.606,-5.98,.214,.067,7.98,.316)
        a.tube(steel,(s*3.656,-9.164,2.93),(s*3.656,-.48,2.93),.023,8)
        for y in (-8.4,-6.8,-5.2,-3.6,-2.15,-.71):
            a.box(night,s*3.64,y,2.93,.102,.048,.094)
        a.tube(steel,(s*3.661,-2.6,.12),(s*3.661,-2.6,2.93),.029,8)
        for h in (.46,1.02,2.42,2.9):
            a.box(steel,s*3.649,-2.6,h,.118,.091,.037)
        a.box(night,s*3.662,-2.6,1.677,.15,.433,.656)
        a.box(steel,s*3.749,-2.6,1.677,.04,.393,.604)
        a.box(night,s*3.725,-2.6,2.016,.28,.492,.039)
        a.box(black,s*3.776,-2.6,1.733,.026,.281,.225)
        a.box(glass[0],s*3.795,-2.6,1.733,.017,.24,.195)
        a.box(cream,s*3.81,-2.6,1.761,.015,.174,.048)
        a.box(black,s*3.783,-2.723,1.476,.032,.04,.095)
        for y in (-1.038,-6.426):
            a.box(steel,s*3.625,y,2.376,.096,.842,.566)
            a.box(black,s*3.681,y,2.376,.037,.769,.493)
            for i in range(7):
                a.box(night,s*3.723,y,2.171+i*.069,.098,.735,.029)
            a.box(mortar,s*3.695,y,2.688,.244,.948,.064)
    a.build()


def speaker(a,x,y,z):
    a.box(cherry,x,y,z+.48,.506,.484,.96)
    a.box(black,x,y+.248,z+.48,.478,.046,.919)
    for centre,r in [(.33,.201),(.68,.106),(.842,.035)]:
        for mat,rad,offset in [(steel,1,0),(charcoal,.9,.009),(paper,.72,.018),(black,.375,.024)]:
            a.tube(mat,(x,y+.268+offset,z+centre),(x,y+.279+offset,z+centre),rad*r,12)


def hi_fi(a,x,y,z):
    # Two VU meters and analogue tuner behind a walnut veneer.
    a.box(black,x,y,z+.395,.89,.462,.79)
    for k in range(3):
        h = z+.136+.257*k
        a.box(steel,x,y+.238,h,.865,.042,.224)
        for i in [-1,0,1]:
            a.tube(charcoal,(x-.278+i*.108,y+.249,h),(x-.278+i*.108,y+.303,h),.04,7)
        a.box(night,x+.16,y+.263,h,.459,.029,.163)
        if k:
            for i in range(2):
                a.box(warm,x+.056+i*.21,y+.284,h,.164,.015,.102)
        else:
            a.box(aqua,x+.16,y+.284,h,.422,.015,.056)
    a.box(birch,x,y,z+.801,.899,.489,.033)


def display():
    a = Assembly('03   •   Display cases and analogue hi-fi systems')
    a.box(birch,0,-1.89,1.54,7.08,.169,2.84)
    a.box(night,0,-.735,2.987,7.18,2.23,.17)
    for s in [-1,1]:
        x=s*2.181
        a.box(cherry,x,-.759,.292,2.26,1.39,.37)
        a.box(black,x,-.68,1.554,2.26,1.37,.077)
        a.box(night,x,-.65,2.571,2.27,1.31,.056)
        for h in [1.486,2.495]:
            a.box(tube,x,-.239,h,2.12,.054,.037)
            a.box(steel,x,-.004,h+.063,2.28,.078,.09)
        for j in [-1,1]:
            speaker(a,x+.797*j,-.456,.49)
        hi_fi(a,x,-.48,.49)
        for j in range(2):
            dx=x+j*1.076-.548
            a.box(cherry,dx,-.435,2,1.026,.594,.83)
            a.box(black,dx,-.125,2,.974,.071,.76)
            # Stacked colour CRTs in the upper window. Bezel returns catch the strips above.
            a.box(aqua if s<0 else warm,dx+.093,-.077,2,.731,.042,.61)
            for k in range(2):
                a.tube(steel,(dx-.357,-.082,2.147-k*.168),(dx-.357,-.04,2.147-k*.168),.061,9)
            for k in range(5):
                a.box(steel,dx-.355,-.08,1.742+.03*k,.15,.037,.011)
        for j in [-1,1]:
            a.box(nickel,x+j*1.136,.029,1.546,.058,.116,2.896)
    for s in [-1,1]:
        a.box(glass[1],s*.502,-1.365,1.423,.931,.083,2.54)
        a.box(steel,s*.048,-1.297,1.403,.056,.076,2.57)
        a.box(steel,s*.15,-1.223,1.306,.042,.095,.629)
        a.box(night,s*.542,-1.31,.341,1.02,.052,.356)
    a.box(tube,0,-.537,2.864,1.574,.119,.098)
    a.box(black,0,-.614,.167,1.76,.833,.053)
    a.build()


def marquee():
    a=Assembly('04   •   Radial neon and enamel fascia')
    for z in (2.94,4.36):
        a.box(nickel,0,.391,z,7.21,1.18,.084)
    a.box(maroon,0,.423,3.65,7.19,.91,1.353)
    a.box(blue,0,.902,3.65,7.1,.11,1.237)
    for i in range(11):
        a.box(indigo,0,.961,3.078+i*.114,7,.017,.053)
    for z in [3.121,4.181]:
        a.tube(redlight,(-3.49,.99,z),(3.49,.99,z),.029)
    for i in range(11):
        a.box(tube,2.719-i*.085,1.013,3.653,.039,.051,.12+.547*abs(sin(.866*i)))
    for s in [-1,1]:
        x=s*3.213
        for z in [4.72,7.116,9.344]:
            a.box(night,x,.496,z,.214,.936,.131)
            a.beam(steel,(x,.32,z+.3),(x,.748,z),.055,.042)
        a.box(maroon,x,.962,7.222,.477,.927,5.183)
        a.box(redlight,x,1.431,7.222,.316,.035,5.11)
        for u in [-1,1]:
            plane=x+u*.246
            a.box(blue,plane,.962,7.222,.045,.876,5.111)
            for y in [.589,1.339]:
                a.box(redlight,plane+u*.042,y,7.222,.04,.025,5.066)
            # ラ ジ オ read from the pavement on either side of the sign.
            glyphs=[
                [[(.2,.95),(.82,.95)],[(.06,.68),(.96,.68),(.8,.31),(.53,.1),(.28,.02)]],
                [[(.04,.68),(.31,.57)],[(.15,.91),(.41,.82)],[(.14,.05),(.58,.19),(.96,.64)],[(.62,.97),(.73,.84)],[(.8,1),(.91,.87)]],
                [[(.01,.7),(.96,.7)],[(.676,.98),(.676,.046),(.47,.064)],[(.612,.68),(.34,.355),(.04,.18)]]]
            for j,lines in enumerate(glyphs):
                def project(pair):
                    px,py=pair
                    return (plane+.064*u,.965+u*(px-.5)*.631,8.04-1.31*j+py*.993)
                for line in lines:
                    for p,q in zip(line,line[1:]):
                        a.tube(tube,project(p),project(q),.047,7)
            for i in range(4):
                a.box(aqua,plane+u*.041,.724+i*.158,5.118,.05,.071,.19+.199*(i%2))
    a.build()
    typeface('SORA SOUND','05   •   Channel letters',tube,-.567,1.018,3.65,.768)
    typeface('HI - FI    /    RECORDS','06   •   Listening room',tube,0,.13,6.938,.27)


def rooftop():
    a=Assembly('07   •   Roof access, condensers and receiving aerials')
    a.box(steel,0,-4.991,10.74,7.31,10.11,.134)
    for s in [-1,1]:
        a.box(cream,0,-5+s*4.85,11.025,7.15,.14,.557)
        a.box(cream,3.5*s,-5,11.025,.146,9.699,.557)
        a.tube(mortar,(3.608*s,-9.174,.066),(3.608*s,-9.174,10.954),.071)
        a.box(steel,1.644*s,-1.644,11.46,2.03,1.37,1.412)
        for i in range(12): a.box(night,1.644*s,-.946,10.944+.087*i,1.836,.044,.056)
        a.tube(night,(1.644*s,-1.62,12.165),(1.644*s,-1.62,12.322),.54,14)
        a.tube(steel,(1.644*s,-1.62,12.3),(1.644*s,-1.62,12.355),.396,14)
    a.box(tile,1.57,-8,12,3,2.85,2.4)
    a.box(night,1.57,-8,13.26,3.12,2.93,.18)
    a.tube(steel,(1.344,-8,13.3),(1.344,-8,16),.038,6)
    for i in range(7):
        a.tube(nickel,(1.344,-8.875+i*.26,15.9),(1.344,-8.875+i*.26,15.977),.033,6)
        a.tube(steel,(.45+i*.067,-8.875+i*.26,15.964),(2.238-i*.067,-8.875+i*.26,15.964),.022,6)
    a.tube(steel,(1.344,-8.914,15.945),(1.344,-7.19,15.945),.032)
    a.build()


shell()
display()
marquee()
rooftop()
service()
