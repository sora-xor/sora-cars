"""Interiors of the onsen inns, in metres. The street is towards +Y."""
from math import cos, pi, sin, tau


def landing(w):
    """A sunken stone genkan and a raised agari-kamachi. The old granite
    slab ends 447 mm behind the front. Leave the andon and bud vase on it.
    The two deep rails align the mat ends towards the room at the rear.
    """
    stone=w.paint('Rough andesite','645245',.724,.051,.074)
    sill=w.paint('Polished keyaki','a75d2d',.293,.043,.199)
    hinoki=w.paint('Worn cypress','dfaa6d',.466,.042,.156)
    reed=w.paint('Rush mat','c19761',.768,.012,.224)
    border=w.paint('Indigo cotton border','2b3142',.735,.018,.127)
    w.box(stone,0,-.573,.135,2.645,.26,.132)
    w.box(w.inner,0,-.703,.257,2.624,.068,.117)
    w.box(hinoki,0,-.753,.277,2.638,.159,.068)
    w.box(w.brown,0,-.79,.354,2.64,.05,.103)
    w.box(sill,0,-.833,.395,2.658,.163,.047,.013)
    w.box(hinoki,0,-.748,.405,2.641,.009,.012)
    for i in range(7):
        w.box(hinoki if i%3 else sill,(i-3)*.237,-1.031,.392,.234,.231,.052)
    w.box(reed,0,-1.506,.383,1.657,.718,.071)
    for s in (-1,1):
        w.box(border,s*.365,-1.506,.42,.06,.718,.006)
        w.box(hinoki,s*.365,-1.506,.424,.004,.715,.006)
        w.box(w.brown,s*.699,-1.15,.495,.229,1.387,.188)
    w.finish('上がり框 • Recessed stone floor, polished step and tatami')


def slippers(w):
    """A pair of guest slippers facing the exit. Sweep a padded tongue
    over the sole, then return the sewn edge inside its hollow mouth.
    """
    leather=w.paint('Oxblood leather','843f2d',.356,.046,.174)
    welt=w.paint('Seam cord','d6a36e',.604,.047,.162)
    lining=w.paint('Insole','c58553',.633,.058,.178)
    for s in (-1,1):
        def pt(x,y,z):
            return x+s*(.111+.104*y),-1.028+.021*s+y,.418+z
        outline=[(-.05,-.093),(-.034,-.136),(.034,-.136),(.05,-.093),
                 (.051,.081),(.042,.126),(.019,.14),(-.019,.14),(-.042,.126),(-.051,.081)]
        w.loft(leather,[[pt(x,y,z) for x,y in outline] for z in (0,.02)])
        w.sheet(lining,[pt(.92*x,.96*y,.021) for x,y in outline],(0,0,1))
        # One loop around the outside and inside faces of each arch.
        def arch(y,h,r):
            ts=[pi*j/6 for j in range(7)]
            return [pt((r-o)*cos(t),y,.016+(h-o)*sin(t)) for o,angles in
                    [(0,ts),(.006,ts[::-1])] for t in angles]
        w.loft(leather,[arch(y,h,r) for y,h,r in
               ((-.018,.076,.054),(.015,.076,.054),(.078,.054,.049),(.115,.029,.041))])
        w.loft(welt,[arch(-.011,.078,.056),arch(-.004,.078,.056)])
        # Small embroidered mountain on the toe. Follow the crown of
        # the arch so that the tips settle into the leather at the sides.
        def stitch(u,v):
            return pt(u,v,.095-.35*(v-.015)-.386*abs(u))
        for side in (-1,1):
            w.sheet(welt,[stitch(u*side,v) for u,v in
                [(0,.045),(.022,.068),(.026,.067),(0,.036)]],(0,0,1))
    w.finish('履物 • Slippers on the upper landing')


def gallery(w):
    """Backlit side walls and transverse timbers. Keep the central
    opening clear and finish the alcove just short of the painted hall.
    """
    beam=w.paint('Red cedar','854325',.512,.04,.113)
    cypress=w.paint('Cypress beading','d78a52',.498,.054,.094)
    paper=w.paint('Rice paper','ffc280',.74,.017,.895)
    lining=w.paint('Oiled lining','bf6d3c',.63,.026,.199)
    for s in (-1,1):
        x=s*.788
        # The panel faces the opposing partition. The two glazed
        # areas on either side of the handrail have different depths.
        w.box(lining,x,-1.102,.658,.061,1.18,.21)
        w.box(paper,x,-1.098,1.486,.026,1.144,1.508)
        for z,h in ((.748,.039),(1.081,.021),(1.474,.039),(1.784,.023),(2.189,.069)):
            w.box(beam,x-s*.032,-1.095,z,.057,1.178,h)
        for i in range(7):
            w.box(beam,x-s*.032,-.585-.159*i,1.458,.054,.024,1.437)
        w.box(cypress,x-s*.053,-1.097,1.49,.034,1.168,.011)
        # A coffer follows the sliding tracks over the short passage.
        for i in range(3):
            y=-.509-.561*i
            u=x-s*.074
            w.box(beam,u,y,1.351,.104,.112,1.859)
            w.box(cypress,u-s*.049,y+.049,1.345,.012,.016,1.793)
            w.box(w.iron,u,y,.513,.12,.125,.191)
            w.box(w.bronze,u,y,.579,.124,.127,.018)
            w.box(w.brown,u,y,2.184,.147,.167,.096)
            w.bar(beam,(u,y,1.902),(u-s*.324,y,2.247),.046,.081)
    for i in range(3):
        y=-.509-.561*i
        w.box(beam,0,y,2.291,1.689,.123,.175)
        w.box(cypress,0,y+.051,2.203,1.654,.043,.016)
    w.box(lining,0,-1.125,2.403,1.649,1.476,.056)
    for i in range(-2,3):
        w.box(w.brown,.284*i,-1.125,2.351,.042,1.476,.051)
    w.finish('格天井 • Coffered passage and illuminated side screens')

    # A cross-wall with a half-open shoji. Its upper panel has broad
    # cells with paired fine lines. A short strip of the seated room
    # remains visible from both approaches behind the heavier stiles.
    for s in (-1,1):
        x=s*.614
        w.box(beam,s*.448,-1.653,1.334,.044,.083,1.841)
        w.box(cypress,s*.432,-1.61,1.34,.011,.012,1.772)
        w.box(w.brown,x,-1.697,.593,.311,.044,.331)
        w.box(paper,x,-1.693,1.475,.31,.025,1.427)
        for z in (.767,1.011,1.274,1.808,2.14):
            w.box(beam,x,-1.657,z,.303,.047,.023)
        for dx in (-.038,.009,.084):
            w.box(beam,x+s*dx,-1.661,1.451,.017,.031,1.328)
        # Two hexagonal cells, each assembled from short cedar strips.
        # Both sides of each narrow strip remain visible at an oblique angle.
        for mid in (1.409,1.67):
            def corner(k,r):
                angle=k*tau/6+pi/2
                return x+r*cos(angle),-1.636,mid+r*sin(angle)
            for k in range(6):
                w.bar(beam,corner(k,.132),corner(k+1,.132),.021,.013)
                w.bar(cypress,corner(k,.132),corner(k,.014),.018,.01)
            w.rod(w.nail,(x,-1.664,mid),(x,-1.605,mid),.019,8)
    w.finish('障子 • Partly opened passage screens')


def foyer(w):
    landing(w)
    slippers(w)
    gallery(w)


def chazutsu(w):
    """A pair of rolled-edge tea canisters in front of the alcove screen.
    Printed panels sit on individual facets of the cylindrical bodies.
    """
    blue=w.paint('Indigo brocade','2e5578',.498,.037,.142)
    red=w.paint('Vermilion brocade','be4828',.468,.052,.135)
    shiro=w.paint('Deckle edge','ffe6a2',.694,.029,.169)
    foil=w.paint('Hammered gilt','e8bb69',.282,.591,.189)
    lacquer=w.paint('Ebony lid','3b2824',.233,.091,.093)
    for i,x in enumerate((.449,.593)):
        y,z=-.134,.661
        mat=(blue,red)[i]
        h=(.222,.179)[i]
        w.turn(mat,x,y,[(.056,z),(.059,z+.013),(.059,z+h),(.047,z+h+.009)],12)
        w.turn(foil,x,y,[(.058,z),(.061,z+.004),(.061,z+.013),(.059,z+.016)],12)
        w.turn(lacquer,x,y,[(.06,z+h-.031),(.061,z+h-.004),(.055,z+h+.013),(.003,z+h+.013)],12)
        w.turn(foil,x,y,[(.062,z+h-.033),(.062,z+h-.024)],12)

        # Four pairs of gilt chevrons turn around each jacket. Each label
        # is a separate piece of cream paper with a dark maker's seal.
        for j in range(6):
            a=(j+.5)*tau/12
            face=(cos(a),sin(a),0)
            def pt(u,v,layer=0):
                r=.059*cos(pi/12)+.001+layer
                return x+r*cos(a)-u*sin(a), y+r*sin(a)+u*cos(a), z+v
            if j==2+i:
                for r,low,high,material,layer in (
                    (.014,.028,h-.043,shiro,0),(.009,.034,.049,red,.001),
                    (.006,.063,h-.054,blue,.001)):
                    w.sheet(material,[pt(u,v,layer) for u,v in
                            [(-r,low),(r,low),(r,high),(-r,high)]],face)
            else:
                for row in range(2):
                    base=.044+.058*row+.009*(j%2)
                    w.sheet(foil,[pt(u,v+base) for u,v in
                          [(-.014,0),(0,-.018),(.014,0),(0,.018)]],face)
    w.finish('茶筒 • Gilt seams and printed paper')


def chawan(w):
    """A nested pair of blue-rimmed bowls and the dark hollow beneath."""
    glaze=w.paint('Pale Oribe','c1ad76',.26,.053,.201)
    deep=w.paint('Pooled glaze','283843',.198,.087,.125)
    for x,y,z in ((.408,-.132,.448),(.403,-.133,.511)):
        w.turn(glaze,x,y,[(.035,z),(.037,z+.015),(.061,z+.026),(.084,z+.071),
            (.086,z+.103),(.079,z+.103),(.075,z+.073),(.053,z+.036),(.002,z+.033)],12)
        w.turn(deep,x,y,[(.086,z+.092),(.087,z+.104),(.079,z+.106)],12)
    # Two lacquer trays seen edge-on beneath the projecting shelf.
    for z in (.47,.494):
        w.turn(w.iron,.568,-.134,[(.026,z-.022),(.068,z-.005),(.069,z)],12)
        w.turn(w.nail,.568,-.134,[(.069,z-.004),(.07,z+.002),(.005,z+.002)],12)
    w.finish('茶碗 • Nested bowls and lacquer saucers')


def cabinet(w):
    """A stepped display in the circular opening. Fit inside the 236 mm
    reveal at its shallowest mounting. A shoji return and the scalloped
    rail frame the view without a mullion across the diners' faces.
    """
    wood=w.paint('Fumed chestnut','67402b',.552,.061,.097)
    light=w.paint('Paper facing the dining room','f7b758',.658,.034,.416)
    # Left-hand shelving seen from the street. The free ends project just
    # past the bracket. The opposite ends are let into the curved return.
    for x0,x1,h in ((.261,.625,.431),(.307,.738,.644)):
        w.box(wood,(x0+x1)/2,-.118,h,x1-x0,.222,.034,.011)
        w.box(w.ash,(x0+x1)/2,-.006,h+.007,x1-x0,.008,.007)
        w.box(w.bronze,x0+.008,-.116,h,.016,.216,.036,.006)
    w.box(w.brown,.312,-.152,.43,.036,.125,.408)
    w.bar(w.brown,(.31,-.092,.339),(.463,-.092,.432),.033,.042)
    # Folded shoji leaf on the opposite side. Actual depth between each
    # rank of strips, and clearance for the flower sprays at the front.
    for x in (-.619,-.706):
        w.box(wood,x,-.161,.979,.022,.103,1.054)
    w.box(light,-.716,-.21,.978,.183,.019,1.006)
    for i in range(5):
        h=.563+.211*i
        w.box(wood,-.719,-.17,h,.197,.054,.023)
    # The top corners of the room, above the line of sight. Omit the
    # crosspiece behind the pendant to preserve the lit silhouette.
    for s in (-1,1):
        x=.603*s
        w.box(wood,x,-.137,1.341,.205,.151,.044)
        w.box(w.ash,x,-.059,1.354,.193,.009,.01)
        w.bar(wood,(s*.521,-.101,1.342),(s*.443,-.101,1.671),.039,.046)
        for i in range(3):
            z=1.356+.073*i
            w.box(w.wood,s*(.586-.024*i),-.154,z+.022,.152-.011*i,.041,.022)
    w.finish('違い棚 • Staggered shelves, tenons and side screen')
    chazutsu(w)
    chawan(w)
