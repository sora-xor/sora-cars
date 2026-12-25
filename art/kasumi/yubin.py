"""郵〒便 • Vermilion cast-iron pillar with enamelled slip and postal timetable.

No. 1 round post box, adapted to the 560 mm space allotted in the streets.
Form and finish reference: Postal Museum Japan, Research Bulletin 6, pp. 85–87
https://www.postalmuseum.jp/publication/research/docs/research_06_06.pdf#page=11
Dimensions, collection times and hand-drawn lettering belong to this street.
"""
from math import pi, tau, sin, cos, hypot, ceil
from pathlib import Path
from random import Random
import runpy
import bpy

Workshop = runpy.run_path(str(Path(__file__).parents[1] / 'roads/coachworks.py'))['Workshop']


def build(group):
    h = Workshop('郵便差出箱 • Round pillar')
    p, r = h.paint, h.rod
    red = p('Vermilion enamel', 'c02e19', .31, .125)
    vermilion = p('Sunlit primer', 'ce3721', .36, .105)
    lip = p('Polished rim', 'de4828', .277, .146)
    join = p('Oxide under collar', '801e18', .46, .18)
    shadow = p('Recessed iron', '461e1b', .54, .28)
    rust = p('Flakes of old paint', '893c20', .62, .33)
    iron = p('Black cast iron', '3e3330', .42, .55)
    brass = p('Brass escutcheon', 'be8e48', .32, .69)
    steel = p('Bright steel', 'a09885', .26, .74)
    enamel = p('Baked ivory lettering', 'fff2d9', .29, .065, .108)
    stone = p('Granite root stone', '756d64', .85, .012)
    salt = p('Aggregate', 'aba395', .74, .009)
    black = p('Chute', '160e0e', .65, .012)
    ink = p('Faded navy ink', '25333e', .53, .015)
    paper = p('Collection times', 'efdfbb', .6, .017, .12)

    # Separate the fine cast texture from the coarser grain of the footing.
    # The web asset keeps the material finish, colour and baked cavity light.
    for mat in (red,vermilion,lip,join,stone):
        t = mat.node_tree
        tex = t.nodes.new('ShaderNodeTexNoise')
        tex.location=(-510,0)
        tex.inputs['Scale'].default_value=156 if mat==stone else 325
        tex.inputs['Detail'].default_value=2
        bump = t.nodes.new('ShaderNodeBump')
        bump.location=(-210,0)
        bump.inputs['Strength'].default_value=.23 if mat==stone else .135
        bump.inputs['Distance'].default_value=.0019 if mat==stone else .00042
        t.links.new(tex.outputs['Fac'],bump.inputs['Height'])
        t.links.new(bump.outputs[0],t.nodes['Principled BSDF'].inputs['Normal'])

    def turned(stops,n=52):
        last=None
        for m,radius,z in stops:
            ring=h.ring([(radius*cos(i*tau/n),radius*sin(i*tau/n),z) for i in range(n)])
            if last is None:
                h.face(m,ring[::-1])
            else:
                h.bridge(m,last,ring)
            last=ring
        # At 17 mm radius the meshopt grid can collapse tiny slivers from
        # n-gon triangulation. The centre fan survives the same compression.
        centre=h.ring([(0,0,z)])[0]
        for j in range(n):
            h.face(m,[last[j-1],last[j],centre])

    def finish_turn(label):
        h.finish(label)
        # Lathed faces retain their sharp ledges and continuous horizontal
        # highlights. Split the normals where a rim meets its shoulder.
        mesh = group.objects[-1].data
        for face in mesh.polygons:
            if len(face.vertices)==4: face.use_smooth=True
        mesh.set_sharp_from_angle(angle=.51)

    turned([(stone,.267,0),(stone,.277,.011),(stone,.277,.076),(stone,.269,.087),
            (stone,.243,.097),(shadow,.237,.097),(iron,.237,.106),(join,.242,.108),
            (red,.243,.124),(lip,.236,.13),(red,.217,.134),(red,.211,.155),
            (vermilion,.215,.161),(vermilion,.215,.169),(join,.207,.173),
            (red,.207,.619),(join,.21,.624),(lip,.217,.63),(red,.217,.644),
            (join,.211,.648),(iron,.211,.655),(vermilion,.217,.657),(red,.217,.671),
            (red,.21,.676),(red,.207,.68),(red,.207,1.127),(join,.213,1.13),
            (red,.217,1.14),(lip,.216,1.15),(red,.211,1.158),(red,.212,1.181)])
    finish_turn('01 • Turned root stone, skirt and barrel castings')

    # The slight undercut is the drip at the edge of the cap. Its dome
    # picks up the part of the sky just above the roof opposite.
    turned([(shadow,.213,1.151),(join,.218,1.162),(red,.224,1.169),
            (red,.242,1.175),(join,.246,1.168),(red,.252,1.169),
            (vermilion,.258,1.182),(lip,.258,1.193),(red,.253,1.204),
            (vermilion,.232,1.217),(red,.211,1.24),(red,.179,1.26),
            (red,.141,1.277),(red,.092,1.289),(vermilion,.061,1.293),
            (join,.055,1.292),(lip,.052,1.3),(vermilion,.046,1.309),
            (red,.017,1.315)])
    finish_turn('02 • Storm cap and rolled drip edge')

    # Arc-length coordinates keep the lettering and the two shaped doors
    # just clear of the body even when they wrap well around either side.
    R=.207
    def cyl(x,z,radius):
        return (-radius*sin(x/R),radius*cos(x/R),z)

    def band(mat,x0,x1,z0,z1,depth,radius):
        count=max(1,ceil((x1-x0)/.024))
        rings = []
        for i in range(count+1):
            x=x0+(x1-x0)*i/count
            rings.append([cyl(x,z,v) for v,z in ((depth,z1),(depth,z0),(radius,z0),(radius,z1))])
        # Increasing arc length runs toward -X at the centre. Sweep this
        # profile back toward +X so the outside faces the pavement.
        h.loft(mat,rings[::-1])

    def seam(mat,x0,x1,z0,z1,radius,width,corner=.014):
        path=h.rect((x0+x1)*.5,(z0+z1)*.5,x1-x0,z1-z0,corner,4)
        points=[]
        for (x,z),(u,w) in zip(path,path[1:]+path[:1]):
            n=max(1,ceil(abs(u-x)/.024))
            points.extend(cyl(x+(u-x)*j/n,z+(w-z)*j/n,radius) for j in range(n))
        h.tube(mat,points,width,7,True)

    def stud(x,z,radius,mat=lip,size=.006):
        r(mat,cyl(x,z,radius-.003),cyl(x,z,radius+.003),size,8)

    # Rib on the mirror plate. The curved panel contains a real deep
    # recess behind the letter slot, flanked by two cast cheeks.
    seam(join,-.164,.164,.706,1.102,.208,.009,.036)
    seam(vermilion,-.164,.164,.706,1.102,.213,.005,.036)
    for x in (-.139,.139):
        for z in (.732,1.068): stud(x,z,.21)
    band(black,-.126,.126,.968,1.043,.202,.211)
    band(shadow,-.126,.126,.954,.968,.205,.229)
    band(red,-.135,.135,.939,.961,.205,.242)
    band(lip,-.125,.125,.956,.963,.221,.247)
    band(iron,-.122,.122,.965,.969,.206,.244)
    band(steel,-.121,.121,.969,.971,.215,.24)
    for s in (-1,1):
        band(join,s*.125-.01,s*.125+.01,.96,1.053,.204,.233)
        band(vermilion,s*.132-.008,s*.132+.008,.944,1.051,.204,.244)
        stud(s*.13,.955,.243,brass,.004)
        stud(s*.13,1.027,.243,red,.004)
    # Eaves of the hood turn down at each side, with a channel for rain.
    rings=[]
    for j in range(23):
        q=(j-11)/11
        front=.279-.012*q*q
        top=1.071-.027*q**4
        rings.append([cyl(q*.15,top+z,radius) for radius,z in
                      ((.203,.01),(.203,-.015),(front-.009,-.029),(front-.008,-.036),
                       (front,-.036),(front,-.023),(front-.004,-.016),(.225,.01))])
    h.loft(vermilion,rings[::-1])
    h.tube(lip,[ring[5] for ring in rings],.0027,6)
    h.tube(join,[ring[2] for ring in rings],.0021,5)
    h.finish('03 • Raised mirror plate and enamel letter slide')

    # 郵〒便 above POST. Strokes are drawn in the local tangent plane and
    # extruded radially, with darker sides below the ivory top coat.
    glyphs={
        '郵': [[(.5,8.7),(3.2,9.2),(5.3,9.8)],[(.3,7.2),(5.7,7.2)],
              [(0,5),(5.9,5)],[(.3,2.8),(5.7,2.8)],
              [(1.2,7.2),(1.2,2.8)],[(4.8,7.2),(4.8,2.8)],
              [(3,9.1),(3,.8)],[(.4,.4),(5.9,1.4)],
              [(6.6,.1),(6.6,9.3),(9.6,9.3),(8.1,6.3),(9.2,5),(9.7,3.9),(9.5,2.8),(8.8,2.3),(7.6,2.4)]],
        '〒': [[(.4,8.8),(9.6,8.8)],[(.4,5.9),(9.6,5.9)],[(5,6.2),(5,.1)]],
        '便': [[(2.9,9.9),(1.8,7.2),(.07,4.7)],[(1.85,7.1),(1.85,.1)],
              [(3.3,9.2),(9.9,9.2)],[(3.6,3.5),(3.6,7.3),(9.3,7.3),(9.3,3.5),(3.6,3.5)],
              [(3.6,5.4),(9.3,5.4)],[(6.4,9.2),(6.4,3.8),(6,2.3),(5,1.35),(3,.3)],
              [(3.86,2.7),(5.8,1.5),(7.7,.78),(10,.3)]],
        'P': [[(1,0),(1,9.1),(6.8,9.1),(8.7,8.1),(9.2,6.6),(8.7,5.2),(6.9,4.2),(1,4.2)]],
        'O': [[(5,.7),(2.3,1.24),(.95,3.3),(.95,6.7),(2.3,8.76),(5,9.3),(7.7,8.76),
               (9.05,6.7),(9.05,3.3),(7.7,1.24),(5,.7)]],
        'S': [[(8.9,7.19),(7.8,8.7),(5.2,9.3),(2.3,8.8),(.95,7.5),(1.14,6.1),
               (2.6,5.37),(7.5,4.25),(9,3.3),(9,2),(7.2,.9),(4.9,.65),(2.3,1.04),(.9,2.65)]],
        'T': [[(.04,9.1),(9.96,9.1)],[(5,9.2),(5,0)]],
    }
    def cast_letter(ch,cx,cz,size,weight):
        for line in glyphs[ch]:
            for (a,b),(c,d) in zip(line,line[1:]):
                k=size*.1
                l=hypot(c-a,d-b)
                dx,dz=(c-a)*weight/l*.5,(d-b)*weight/l*.5
                x0,z0=cx+(a-5)*k-dx*.57,cz+(b-5)*k-dz*.57
                x1,z1=cx+(c-5)*k+dx*.57,cz+(d-5)*k+dz*.57
                steps=max(1,ceil(abs(x1-x0)/.021))
                for j in range(steps):
                    points=[cyl(x0+(x1-x0)*s/steps-dz*t,z0+(z1-z0)*s/steps+dx*t,.214)
                            for s,t in [(j,-1),(j+1,-1),(j+1,1),(j,1)]]
                    h.sheet(enamel,points,cyl(cx,0,1))
                    bottom=[(x*.959,y*.959,z) for x,y,z in points]
                    for i in range(4):
                        if (i==1 and j+1<steps) or (i==3 and j>0): continue
                        a,b=i,(i+1)%4
                        h.face(join,h.ring([bottom[a],bottom[b],points[b],points[a]]))
    for i,ch in enumerate('郵〒便'):
        cast_letter(ch,(i-1)*.095,.877,.073 if i!=1 else .068,.0063 if i!=1 else .0104)
    for i,ch in enumerate('POST'):
        cast_letter(ch,(i-1.5)*.058,.778,.044,.0074)
    # A second postal mark, facing people approaching along the pavement.
    for side in (-1,1):
        cast_letter('〒',side*.326,.85 if side>0 else .943,.09,.013)
    h.finish('04 • White-faced cast lettering')

    # Lower collection hatch, hard rubber lining, inlaid door and three
    # separately turned knuckles on each of its two hinges.
    band(iron,-.174,.174,.21,.583,.203,.211)
    band(red,-.17,.17,.214,.579,.209,.218)
    seam(join,-.158,.158,.224,.566,.219,.006,.024)
    seam(vermilion,-.155,.155,.228,.564,.221,.004,.024)
    for z in (.287,.508):
        for x in (-.217,-.139):
            band(red,x-.023,x+.023,z-.02,z+.02,.205,.227)
            for dz in (-.011,.011): stud(x,dz+z,.227)
        for j in (-1,0,1):
            r(vermilion if j else red,cyl(-.18,z+j*.025-.012,.226),
              cyl(-.18,z+j*.025+.012,.226),.0135,10)
        r(iron,cyl(-.18,z-.039,.226),cyl(-.18,z+.039,.226),.006,9)
    for x in (-.143,.143):
        for z in (.242,.549): stud(x,z,.22,red)
    for m,depth,size in [(join,.223,.041),(vermilion,.231,.036),(iron,.235,.027),
                         (brass,.237,.02),(shadow,.24,.009)]:
        r(m,cyl(.104,.4,.217),cyl(.104,.4,depth),size,18)
    band(black,.1,.108,.382,.402,.237,.241)
    for dz in (-.03,.03): stud(.104,.4+dz,.23,brass,.003)
    band(red,-.092,.002,.38,.392,.218,.238)
    band(lip,-.092,.002,.392,.396,.23,.238)
    band(shadow,-.09,.0,.374,.381,.218,.233)
    # Anchor studs seated into the cast foot.
    for i in range(6):
        x=R*(i+.5)*tau/6
        r(iron,cyl(x,.117,.233),cyl(x,.129,.233),.009,6)
    h.finish('05 • Collection hatch, double hinges and brass lock')

    # Side schedule at eye level, angled toward the letter slot. The tilted
    # timetable has a glazed brass frame held under four round-head screws.
    angle=1.1
    def point(x,z,v):
        return (v*sin(angle)-x*cos(angle),v*cos(angle)+x*sin(angle),z)
    def plaque(m,width,height,z,v0,v1,corner=.004):
        h.loft(m,[[point(x,y,v) for x,y in h.rect(0,z,width,height,corner,2)]
                  for v in (v0,v1)])
    def rule(m,x,z,w,height,depth=.227):
        h.sheet(m,[point(x+dx*w/2,z+dz*height/2,depth) for dx,dz in
                   [(-1,-1),(1,-1),(1,1),(-1,1)]],point(0,0,1))
    plaque(join,.171,.184,1.005,.181,.214,.01)
    plaque(vermilion,.165,.177,1.005,.211,.218,.008)
    plaque(brass,.149,.156,1.005,.217,.222)
    plaque(iron,.144,.151,1.005,.221,.224)
    plaque(paper,.138,.145,1.005,.223,.225)
    for sx in (-1,1):
        for sz in (-1,1):
            x,z=sx*.074,1.005+sz*.079
            r(steel,point(x,z,.215),point(x,z,.222),.003,7)
    for z in (.954,.983,1.012,1.041,1.061):
        rule(ink,0,z,.12,.0012)
    for x in (-.06,0,.06):
        rule(ink,x,1.0075,.0012,.108)
    for x in (-.03,.03):
        rule(red if x>0 else ink,x,1.051,.058,.018)
        for j in range(3):
            rule(paper,x+(j-1)*.009,1.051,.006,.008,.228)
    # The little numbers are geometry, down to the minutes of collection.
    digits=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg']
    segs=[(0,1,1.1,.19),(.5,.5,.18,1),(.5,-.5,.18,1),(0,-1,1.1,.19),
          (-.5,-.5,.18,1),(-.5,.5,.18,1),(0,0,1.1,.19)]
    def numerals(x,z,time,colour):
        for i,ch in enumerate(time):
            cx=x+.009*(i-2)
            if ch=='.':
                for y in (-.003,.003): rule(colour,cx,z+y,.0016,.0017)
                continue
            for key in digits[int(ch)]:
                u,v,w,d=segs[ord(key)-97]
                rule(colour,cx+u*.006,z+v*.006,w*.006,d*.006)
    for i,t in enumerate(['09.30','13.45','17.00']):
        numerals(-.03,1.026-i*.029,t,ink)
    for i,t in enumerate(['09.10','14.15']):
        numerals(.03,1.026-i*.029,t,red)
    rule(red,.03,.969,.012,.0018)
    for x in (-.028,.028): rule(ink,x,.943,.046,.0015)
    h.finish('06 • Street-side collection schedule')

    # Wear is concentrated on the exposed lower rim, cap and door edges.
    rng=Random(198603)
    for z,rad,n in ((.118,.243,43),(.64,.217,23),(1.185,.258,25),(.166,.215,24),(.045,.277,110)):
        for _ in range(n):
            x=rng.uniform(-pi,pi)*R
            y=z+rng.uniform(-.003,.003) if z>.1 else rng.uniform(.014,.07)
            w=rng.uniform(.001,.009)
            d=rng.uniform(.0006,.0031)
            mat=rng.choice((salt,iron)) if z<.1 else rng.choice((join,red,rust,iron))
            points=[cyl(x+w*i,y+d*j,rad+.0008) for i,j in ((-1,.3),(-.6,-.9),(.9,-.34),(.3,1))]
            h.sheet(mat,points,cyl(x,0,1))
    h.finish('07 • Exposed enamel edges and stone aggregate')
