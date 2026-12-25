"""すみれビル, Kannai. Blender X runs left along the wall and Y points out into the alley."""
from math import pi, sin, cos
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent
Workshop = runpy.run_path(str(HERE.parent/'roads/coachworks.py'))['Workshop']


def uv(material, p):
    x, z, w, h = material['frame']
    a, b, width, height = material['print']
    return ((a + .5*width + (x-p[0])*(width-8)/w)/1024,
            1 - (b + .5*height + (z-p[2])*(height-8)/h)/1024)


def samples(name, tree, positions, normals, materials):
    return [v for m,p in zip(materials,positions)
            for v in ((*uv(m,p),1.) if 'print' in m else (0.,0.,m.get('relief',0.)))]


def build():
    w = Workshop('すみれビル')
    paint, box, bar, rod = w.paint, w.box, w.bar, w.rod
    mall = paint('Washed copper','417272',.51,.47)
    iron = paint('Painted channel','33404c',.38,.43)
    lip = paint('Galvanised edge','95aba7',.33,.59)
    bolt = paint('Blackened steel','211e22',.53,.22)
    rust = paint('Oxide stains','764737',.75,.15)
    stucco = paint('Painted concrete','817777',.79,.03)
    umber = paint('Walnut','542e21',.52,.14)
    oak = paint('Oak panel','965634',.4,.23)
    trim = paint('Antique brass','ddaa57',.34,.62,.12)
    gold = paint('Amber glass','ffc271',.41,.17,1.88)
    cool = paint('Old tubes','d4fcf7',.18,.08,3.9)
    dark = paint('Smoke','180f17',.35,.18)
    burgundy = paint('Oxblood','6e1b22',.47,.24)
    garnet = paint('Red enamel','ac2529',.3,.26)
    cream = paint('Canvas','dca976',.8,.04,.13)
    cherry = paint('Canvas stripes','9d2022',.78,.06,.14)
    opal = paint('Porcelain globe','ffdb98',.2,.02,4.2)
    neon = paint('Neon','ff3927',.18,.12,4.3)
    tile = paint('Mosaic stove','223537',.42,.17)
    sage = paint('Lacquer','a6b9a0',.52,.19)
    brick = paint('Ochre brick','904f39',.7,.08)
    azure = paint('Cobalt enamel','145295',.36,.19)
    steel = paint('Cast riser','485257',.46,.54)
    glow = paint('Green lamps','43ffac',.24,.04,1.6)

    def sign(name, frame, x, y, z, width, height, strength):
        # Allow more than two quantisation steps between printed glass and metalwork.
        mat = paint(name,'fffdf6',.32,.05,strength)
        mat['print'],mat['frame'] = frame,(x,z,width,height)
        w.sheet(mat,[(x+i*width*.5,y,z+j*height*.5)
                     for i,j in [(-1,-1),(-1,1),(1,1),(1,-1)]],(0,1,0))

    # Cement-faced panels over the blockwork. Leave a return at the
    # forty windows so the game and the Blender study share the openings.
    stone=paint('Washed aggregate','7e7871',.83,.05)
    stone['relief']=-1.
    def panel(a,b,z0,z1):
        w.sheet(stone,[(a,.086,z0),(a,.086,z1),(b,.086,z1),(b,.086,z0)],(0,1,0))
    panel(-9.652,9.652,-.14,3.17)
    for k in range(1,9):
        u=-9.652
        h=k*3.2
        for j in range(-2,3):
            x=j*3.553
            panel(u,x-.706,h-.03,h+1.43)
            u=x+.706
        panel(u,9.652,h-.03,h+1.43)
        panel(-9.652,9.652,h+1.43,h+3.17)
        box(steel,0,.116,h-.195,19.326,.126,.049)
    w.finish('00 • Aggregate panels')

    # A landing sits in the gap between two columns of windows. Two
    # half flights lead up to the next door, with a full-depth return.
    for x in (1.16,2.37,4.74,5.91):
        for y in (.22,2.32):
            box(iron,x,y,12.97,.106,.11,26.42)
            box(lip,x,y,.115,.21,.21,.113)
            box(stucco,x,y,-.056,.35,.37,.369)
            box(mall,x+.049,y,13.02,.045,.171,26.09)
    for floor in range(9):
        z = .165 + floor * 3.2
        box(iron,1.77,.14,z+1.047,1.26,.24,2.145)
        box(mall,1.77,.28,z+1.033,1.095,.132,2.017)
        box(bolt,1.77,.362,z+1.487,.421,.04,.509)
        box(sage if floor%3 else gold,1.77,.404,z+1.49,.348,.03,.439)
        box(lip,2.196,.397,z+.933,.182,.1,.05)
        box(iron,1.77,.52,z+2.264,1.16,.832,.12)
        box(cool,1.77,.925,z+2.212,1.037,.075,.084)
        box(lip,1.77,.925,z+2.303,1.22,.21,.049)
        if floor < 3:
            sign('Exit',(590,700,414,96),1.77,.404,z+1.884,.573,.142,1.76)
        for k in range(1 if floor==8 else 2):
            z0 = z + 1.6*k
            gate = 5.33 if k else 1.77
            box(iron,gate,1.241,z0-.105,1.257,2.302,.213)
            box(lip,gate,2.399,z0-.042,1.263,.04,.052)
            box(rust,gate+.28,2.407,z0-.145,.364,.036,.067)
            for h in (.38,.71,1.035):
                if k or floor: bar(mall,(gate-.6,2.336,z0+h),(gate+.6,2.336,z0+h),.044)
                x = gate+(.57 if k else -.57)
                bar(mall,(x,.167,z0+h),(x,2.32,z0+h),.047)
            if k or floor: bar(mall,(gate,2.32,z0),(gate,2.32,z0+1.06),.05)
            bar(mall,(x,1.25,z0),(x,1.25,z0+1.06),.05)
            if floor==8: break
            x0,x1 = (4.755,2.348) if k else (2.348,4.755)
            y0 = 1.811 if k else .738
            for i in range(9):
                u = (i+.5)/9
                box(steel,x0+(x1-x0)*u,y0,z0+(i+1)*1.6/9-.047,.282,1.043,.087)
            for side in [-1,1]:
                y=y0+side*.493
                bar(iron,(x0,y,z0-.06),(x1,y,z0+1.524),.1,.197)
                for h in (.514,1.018):
                    bar(mall if h<1 else lip,(x0,y,z0+h),(x1,y,z0+1.6+h),.052)
                for i in (1,2):
                    x=x0+(x1-x0)*i/3
                    bar(mall,(x,y,z0+1.6*i/3),(x,y,z0+1.6*i/3+1.04),.043)
        for x in (1.16,2.37,4.74,5.91):
            box(lip,x,2.409,z-.077,.194,.038,.239)
    box(stucco,1.77,2.57,-.045,1.216,.354,.242)
    box(lip,1.77,2.734,.049,1.221,.084,.038)
    for h in (.38,.71,1.035):
        bar(mall,(2.37,.22,25.765+h),(2.37,2.32,25.765+h),.044)
    w.finish('01 • Eight storeys of switchback stairs')

    # The exposed risers go around the window openings. Mounts, unions,
    # collars and drain heads sit proud of the wall.
    for i,x in enumerate((-8.38,-8.13,-1.023,.99,6.145,8.588,8.836)):
        r = .097 if i in (0,3,5) else .052
        top = (26.82,17.99,13.44,22.12,25.95,17.3,11.32)[i]
        w.tube(steel if i%2 else lip,[(x,.24,-.14),(x,.24,top-.19),(x,.16,top),(x,-.04,top)],r,7)
        for j in range(1,int(top/3.2)+1):
            h=j*3.2-.246
            rod(iron,(x,.24,h),(x,.24,h+.123),r+.028,7)
            box(rust,x,.136,h,.208,.25,.073)
    for x in (-7.105,-3.553,0,3.553,7.105):
        for j in range(1,9):
            h=3.2*j
            box(steel,x,.124,h-.09,1.61,.319,.106)
            box(lip,x,.282,h-.037,1.64,.048,.045)
            if x>0 or j<5:
                for dx in (-.738,.738):
                    box(iron,x+dx,.077,h+.687,.061,.15,1.493)
                box(iron,x,.126,h+1.44,1.56,.258,.109)
    for x,h in [(7.105,5.64),(7.105,8.84),(-7.105,5.64),(-3.553,12.04),(-3.553,8.84)]:
        box(sage,x,.345,h,1.24,.592,.742,.04,2)
        for dx in (-.46,.46):
            box(steel,x+dx,.32,h-.406,.077,.74,.09)
            bar(iron,(x+dx,.06,h-.95),(x+dx,.57,h-.423),.076)
        rod(iron,(x+.18,.624,h),(x+.18,.66,h),.308,16)
        for j in range(-4,5):
            box(lip,x+.18,.684,h+j*.063,.627,.028,.022)
        for j in range(4):
            box(iron,x-.415,.65,h+.097*j,.257,.032,.038)
        w.tube(steel,[(x-.54,.394,h-.2),(x-.846,.395,h-.23),(x-.92,.264,h-.72),(x-.92,0,h-.851)],.037)
    w.finish('02 • Coolers, pipe unions and lintels')

    # A low kissaten under the first windows. The counter is open behind
    # the window mullions so its lights and cups show real motion parallax.
    centre=-3.61
    box(dark,centre,.213,1.421,8.38,.28,2.936)
    box(tile,centre,1.412,-.08,8.49,2.827,.364)
    box(trim,centre,2.815,.096,8.46,.038,.046)
    for x in (-7.693,.461):
        box(umber,x,1.241,1.43,.269,2.26,2.866)
    box(oak,centre,1.31,2.74,8.26,2.31,.176)
    for x in (-6.1,-1.1):
        box(brick,x,2.11,.346,2.972,.22,.52)
        for h in (.2,.34,.48): box(umber,x,2.239,h,2.99,.04,.025)
        box(oak,x,2.207,.646,3.07,.294,.121)
        for j in range(4):
            box(umber,x+.984*(j-1.5),2.165,1.672,.064,.133,2.046)
        for z in (1.762,2.29,2.595):
            box(umber,x,2.165,z,3.01,.12,.056)
        for j in range(14):
            box(cream,x,2.016,1.893+j*.049,2.902,.114,.022)
        for j in range(3):
            xx=x+.898*(j-1)
            box(oak,xx,.56,1.629,.861,.519,1.983)
            box(gold,xx,.841,1.684,.768,.068,1.767)
            for z in (.874,1.236,1.612,2.06,2.482):
                box(umber,xx,.93,z,.862,.213,.062)
                if z<1 or z>2: continue
                for k in (-1,0,1):
                    h=.118+((j+k*2+int(z*10))%4)*.05
                    box([tile,oak,burgundy,cream][(k+j)%4],xx+k*.209,.983,z+h/2+.036,.135,.099,h)
                    box(trim,xx+k*.209,.982,z+h+.041,.14,.107,.04)
        box(umber,x,1.32,.64,2.98,.67,.902)
        box(trim,x,1.32,1.093,3.025,.725,.067)
        for dx in (-1,0,1):
            xx=x+dx*.933
            rod(iron,(xx,1.51,2.654),(xx,1.51,2.184),.022,5)
            w.loft(burgundy,[[(xx+r*cos(i*pi/6),1.51+r*sin(i*pi/6),z) for i in range(12)]
                              for z,r in ((2.006,.235),(2.19,.097),(2.235,.045))])
            rod(opal,(xx,1.51,1.918),(xx,1.51,2.01),.118,9)
            box(burgundy,xx,1.872,.927,.715,.136,.522,.055,2)
            box(oak,xx,1.834,1.197,.749,.193,.046)
    for x in (-7.635,-4.57,-2.64,.405):
        box(umber,x,2.244,1.47,.161,.231,2.95)
        box(trim,x,2.371,1.478,.034,.048,2.817)
    for s in [-1,1]:
        x=centre+s*.444
        box(oak,x,1.906,1.38,.867,.149,2.52)
        box(dark,x,2.003,1.697,.744,.057,1.587)
        box(gold,x,2.06,1.721,.646,.035,1.396)
        for i in range(-2,3):
            box(umber,x+i*.128,2.106,1.727,.022,.048,1.436)
        box(umber,x,2.084,1.91,.731,.06,.052)
        box(trim,centre+s*.128,2.155,1.36,.06,.144,.603)
    box(iron,centre,2.41,.122,1.844,.646,.043)
    box(oak,centre,2.767,3.09,8.282,1.102,.687)
    sign('Transom',(0,0,1024,112),centre,3.374,3.098,7.844,.573,2.56)
    for i in range(27):
        x=centre+(i-13)*.311
        mat=cream if i%3==1 else cherry
        bar(mat,(x,3.311,2.796),(x,3.902,2.481),.311,.064)
        box(mat,x,3.898,2.408,.311,.064,.141)
    for x in (-7.66,-4.563,-2.65,.408):
        bar(iron,(x,2.3,2.218),(x,3.863,2.461),.047)
        box(trim,x,2.409,1.797,.237,.132,.562)
        box(opal,x,2.51,1.797,.163,.161,.446,.056,2)
    box(iron,centre,3.27,3.478,8.39,.32,.079)
    box(trim,centre,3.425,3.49,8.395,.059,.043)
    box(iron,centre,3.379,2.776,8.287,.109,.056)
    for x in (-7.58,-5.309,-2.054,.367):
        bar(iron,(x,.05,3.896),(x,3.19,3.43),.059)
        box(iron,x,3.316,3.094,.047,.06,.617)
    # The little ruby tower fits between windows two and three.
    x=-5.326
    for h in (3.84,6.67,9.61,12.12):
        box(iron,x,.689,h,1.68,1.381,.144)
        for dx in (-.641,.641):
            bar(iron,(x+dx,.088,h-.672),(x+dx,1.069,h),.081)
    box(bolt,x,1.272,7.954,1.824,.64,9.183,.163,3)
    box(garnet,x,1.554,7.954,1.722,.249,9.092,.118,3)
    sign('Sumire',(0,120,180,900),x,1.727,7.954,1.525,8.833,2.97)
    for side in (-1,1):
        for dx in (.828,.604):
            box(neon,x+side*dx,1.24 if dx>.7 else 1.004,7.949,.046,.483,8.963)
    box(iron,-1.27,.514,6.187,.602,1.035,.097)
    box(iron,-1.27,.514,4.301,.602,1.035,.097)
    box(umber,-1.27,.999,5.243,.846,.26,2.121)
    for j in range(3):
        zz=5.949-.7*j
        sign('Tenants',(192,700+104*j,382,96),-1.27,1.179,zz,.746,.535,1.733)
    for i,x in enumerate([-5.206,-2.064]):
        box(umber,x,3.123,.667,.76,.291,1.115)
        for dx in (-.334,.334):
            box(iron,x+dx,3.142,.113,.067,.243,.625)
        sign('Menu',(500+260*i,120,248,384),x,3.313,.681,.628,.973,.782)
    w.finish('03 • Sumire coffee room and awning')

    # Goods entrance. A city plate, pair of lamps, old shutter and drinks machine.
    box(iron,7.52,.167,1.48,2.64,.36,3.044)
    for i in range(21):
        box(steel,7.519,.39,.057+.117*i,2.529,.106,.102)
    box(sage,7.519,.483,2.74,2.649,.623,.408)
    box(cool,7.519,.77,2.554,2.153,.091,.089)
    sign('Receiving',(192,908,382,96),7.52,.853,2.805,1.18,.284,1.116)
    box(azure,6.863,1.03,.877,1.17,.849,1.924,.072,2)
    box(bolt,6.863,1.437,1.241,1.058,.157,1.108)
    sign('Selection',(188,120,300,440),6.976,1.557,1.25,.748,.954,1.973)
    for i in range(3):
        for k in range(7):
            box(glow,6.66+k*.104,1.591,.801+.318*i,.067,.055,.029)
    box(iron,6.451,1.521,.997,.195,.138,.616)
    box(neon,6.45,1.603,1.195,.142,.074,.066)
    sign('Cold drinks',(188,574,300,105),6.893,1.521,.508,.945,.271,1.718)
    box(bolt,6.907,1.473,.205,.703,.097,.189)
    for y in (1.46,2.488):
        rod(garnet,(8.295,y,-.169),(8.295,y,.863),.076,9)
        for z in (.63,.777):rod(cream,(8.295,y,z),(8.295,y,z+.061),.088,9)
    for x in (-8.522,8.81):
        box(iron,x,.508,3.922,1.049,.219,.431)
        sign('Street',(500,520,508,158),x,.667,3.917,.963,.313,.846)
    # Crates, folded bottle carriers and one returnable glass case.
    for j,(x,y) in enumerate([(3.27,.946),(4.15,.934),(4.15,.938),(5.09,.943)]):
        z=.128+(.414 if j==2 else 0.)
        crate=brick if j%2 else mall
        box(crate,x,y,z,.743,.584,.395,.063,2)
        for h in (.154,-.136):box(crate,x,y,z+h,.773,.611,.043,.055,2)
        for i in range(4):
            box(bolt,x+(i-1.5)*.155,y+.302,z,.079,.042,.168)
            if j!=1:
                rod(tile,(x+(i-1.5)*.155,y+.081,z+.181),(x+(i-1.5)*.155,y+.081,z+.338),.039,6)
    w.finish('04 • Service door and drinks cabinet')
