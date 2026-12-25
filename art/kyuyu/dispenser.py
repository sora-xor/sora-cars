"""Kyokko AS-61 • a fictional two-sided mechanical petrol dispenser.

Metres above the concrete plinth. +Y points to the street in Blender.
Both faces have separate recessed counter drums in the case. The two
hoses and handsets are opposite each other, clear of the column.
"""
from math import sin, cos, pi, tau
from pathlib import Path
import runpy

import bpy
from mathutils import Vector


ART = Path(__file__).resolve().parents[1]
Workshop = runpy.run_path(str(ART/'roads'/'coachworks.py'))['Workshop']


def dispenser(study, atlas):
    w = Workshop('給油機')
    box, rod, tube, bar = w.box, w.rod, w.tube, w.bar
    plates = {}
    image = bpy.data.images.load(str(atlas), check_existing=True)

    def paint(name, colour, roughness, metal=.08, emit=.04, kind=0):
        m = w.paint(name, colour, roughness, metal, emit)
        m['kind'] = kind
        if kind == 1:
            m['dye'] = 1
            if study:
                m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.025,.099,.319,1)
        if kind >= 4 and study:
            tree = m.node_tree
            tex = tree.nodes.new('ShaderNodeTexImage')
            tex.image = image
            tex.location = (-475, 202)
            for port in ['Base Color', 'Emission Color']:
                tree.links.new(tex.outputs['Color'],tree.nodes['Principled BSDF'].inputs[port])
        return m

    white = paint('Ivory enamel','efe6cd',.31,.17,.096)
    livery = paint('Service station enamel','fcfaf7',.28,.26,.107,1)
    guard = paint('Porcelain safety line','eea734',.35,.17,.078)
    red = paint('Handset cover','d03923',.37,.08,.071)
    chrome = paint('Rolled chrome','dce2dd',.215,.78,.115,3)
    cast = paint('Cast alloy','868983',.395,.55,.115,3)
    brass = paint('Brass union','ba874b',.302,.63,.084,3)
    black = paint('Rubber hose','211e21',.56,.02,.086,2)
    graphite = paint('Bakelite grip','262531',.46,.03,.054)
    gasket = paint('Rubber gasket','242226',.52,.07)
    slot = paint('Inside shadow','0f1515',.89,.01)
    sticker = paint('Screenprint','fffefd',.47,.035,.134,4)
    fascia = paint('Opal acrylic','fffcf5',.33,.05,.64,5)
    drum = paint('Mechanical drum','fffbf4',.29,.12,.44,6)
    lamp = paint('Fluorescent strip','fff4ce',.35,.01,1.6)
    seal = paint('Verification tab','229476',.47,.31,.14)
    gauge = paint('Red pointer','cb251e',.44,.07,.61)
    segs = 6 if study else 2
    round_n = 22 if study else 7

    def print_quad(mat, outward, corners, rect):
        # Top-left to bottom-right in canvas pixel coordinates.
        x, y, a, b = rect
        for p,(u,v) in zip(corners,[(x,y),(a,y),(a,b),(x,b)]):
            plates[Vector(p).to_tuple(5)] = (u / 1024,1 - v / 1024)
        w.sheet(mat,corners,outward)

    def sign(mat, s, x, y, z, width, height, rect, side=False):
        corners = [(x-s*u*width/2,s*y,z+v*height/2) for u,v in [(-1,1),(1,1),(1,-1),(-1,-1)]]
        if side:
            print_quad(mat,(s,0,0),[(b,-a,c) for a,b,c in corners],rect)
        else:
            print_quad(mat,(0,s,0),corners,rect)

    def case(mat, width, length, radius, levels):
        w.loft(mat, [[(x,y,z) for x,y in w.rect(0,0,width-d,length-d,radius-d/2,segs)]
                     for z,d in levels])

    case(cast,.591,.613,.051,[(0,.009),(.018,0),(.071,0),(.089,.021)])
    box(gasket,0,0,.098,.557,.575,.021,.029,segs)
    case(livery,.544,.554,.049,[(.099,.018),(.126,0),(.887,0),(.908,.012)])
    box(gasket,0,0,.919,.553,.561,.024,.031,segs)
    case(chrome,.591,.609,.059,[(.929,.023),(.937,0),(.96,0)])
    case(white,.578,.602,.054,[(.960,.007),(.967,0),(1.572,0),(1.603,.015)])
    box(gasket,0,0,1.608,.564,.608,.017,.035,segs)
    case(livery,.622,.659,.066,[(1.614,.025),(1.632,0),(1.831,0),(1.854,.021)])
    box(chrome,0,0,1.852,.604,.646,.012,.057,segs)
    for s in (-1,1):
        # Inspection lid, folded lower flutes and two-tone kick strip.
        box(gasket,0,s*.279,.513,.455,.011,.701)
        box(livery,0,s*.286,.513,.446,.01,.693)
        box(white,0,s*.294,.217,.446,.008,.046)
        box(guard,0,s*.294,.251,.446,.008,.011)
        for i in range(5):
            h=.311+i*.036
            box(slot,0,s*.292,h,.351,.005,.021)
            bar(livery,(-.182,s*.298,h+.009),(.182,s*.298,h+.009),.016,.012)
        for x in (-.202,.202):
            for z in (.183,.827):
                rod(chrome,(x,s*.287,z),(x,s*.297,z),.008,round_n)
                if study: box(slot,x,s*.2973,z,.011,.002,.0012)
        rod(cast,(0,s*.29,.828),(0,s*.303,.828),.017,round_n)
        box(slot,0,s*.304,.828,.007,.002,.016)
        sign(sticker,s,0,.293,.68,.368,.118,(15,430,575,558))
        sign(sticker,s,0,.333,1.735,.505,.172,(15,13,575,210))
        sign(sticker,s,0,.313,1.718,.387,.102,(14,244,576,396),True)
        sign(sticker,s,0,.274,.657,.227,.107,(10,599,580,871),True)
        sign(sticker,s,0,.274,.473,.196,.092,(624,665,1010,868),True)
        for z in (.28,.32,.36):
            box(slot,s*.274,0,z,.005,.346,.018)
            box(livery,s*.28,0,z+.007,.012,.354,.012)
        box(guard,s*.311,0,1.806,.006,.517,.014)
        box(white,s*.311,0,1.791,.006,.517,.009)
    w.finish('01 • Enamel cabinet and inspection lids')

    for s in (-1,1):
        # Projection follows the face of each wheel. Leave a black border
        # between drums. The sight line is raised above the lower handrail.
        box(cast,0,s*.302,1.274,.462,.025,.589)
        box(gasket,0,s*.319,1.274,.443,.019,.569)
        box(white,0,s*.33,1.274,.404,.008,.542)
        sign(fascia,s,0,.335,1.274,.392,.537,(621,10,1013,627))
        for x in (-.204,.204):
            box(chrome,x,s*.345,1.273,.012,.042,.558)
            for h in (1.016,1.527):
                rod(cast,(x,s*.359,h),(x,s*.369,h),.007,round_n)
        for h in (1.001,1.548):
            box(chrome,0,s*.35,h,.409,.046,.017)
        box(gasket,0,s*.349,1.56,.435,.064,.012)
        box(white,0,s*.351,1.571,.451,.07,.014)
        box(lamp,0,s*.369,1.552,.375,.011,.008)
        for i, (digits, offsets) in enumerate([('003540',[681,724,767,810,853,896]),
                                               ('00300',[688,732,776,820,898]),
                                               ('118',[778,831,884])]):
            level = 1.274 + (318.5 - (140+190*i)) * .537/617
            # The chromium slot lips sit ahead of the numerals.
            for h in (level-.038, level+.038):
                box(cast,s*.029,s*.341,h,.266,.01,.004)
            for ix, (digit,offset) in enumerate(zip(digits,offsets)):
                x = s*(817-offset)*.001
                q = int(digit)*100 + 18
                if study:
                    rod(slot,(x-.019,s*.311,level),(x+.019,s*.311,level),.041,34)
                slices = 16 if study else 4
                def rim(k,j):
                    u = k/slices
                    a = (.5-u)*1.63
                    return x-s*j*.019, s*(.311+.043*cos(a)), level+.043*sin(a)
                for k in range(slices):
                    print_quad(drum,(0,s,0),[rim(k,-1),rim(k,1),rim(k+1,1),rim(k+1,-1)],
                               (q,906+108*k/slices,q+88,906+108*(k+1)/slices))
        # The glass is resolved in the game by a view-dependent reflection
        # over the dial. In Cycles a real plate covers the rollers.
        if study:
            glass = paint('Dial glass','fffefd',.052,0,0)
            glass.node_tree.nodes['Principled BSDF'].inputs['Transmission Weight'].default_value=1
            box(glass,0,s*.36,1.274,.397,.003,.522)
        box(red,0,s*.315,.858,.428,.038,.124,.01,segs)
        sign(sticker,s,0,.335,.858,.414,.11,(12,241,578,397))
        # Round inspection seal with ridged rim.
        x = s*.176
        rod(chrome,(x,s*.301,.973),(x,s*.331,.973),.018,round_n)
        rod(seal,(x,s*.331,.973),(x,s*.335,.973),.016,round_n)
        if study:
            for j in range(12):
                a=tau*j/12
                bar(white,(x+.012*cos(a),s*.336,.973+.012*sin(a)),(x+.014*cos(a),s*.336,.973+.014*sin(a)),.001)
    w.finish('02 • Recessed mechanical registers and plate glass')

    def hose(s):
        def q(x,y,z): return Vector((s*x,s*y,z))
        # Bent rubber feed, coupled to the crown. Cubic interpolation keeps
        # the centreline and bend radius identical in both editions.
        controls = [q(.212,.186,1.877), q(.224,.272,2.017),q(.263,.483,2.064),q(.308,.68,1.968),
                    q(.318,.746,1.728),q(.302,.813,.916),q(.247,.886,.412),q(.195,.83,.257),
                    q(.183,.679,.222),q(.207,.542,.321),q(.226,.493,.649),q(.228,.487,.851)]
        path=[]
        for i in range(1,len(controls)):
            a,b,c,d=controls[max(i-2,0)],controls[i-1],controls[i],controls[min(i+1,len(controls)-1)]
            count = 15 if study else 4
            for k in range(count):
                u=k/count
                path.append(.5*(2*b+(c-a)*u+(2*a-5*b+4*c-d)*u*u+(3*(b-c)+d-a)*u*u*u))
        tube(black,path+[controls[-1]],.0215,round_n)
        for z,r,h,m in [(1.852,.053,.025,chrome),(1.877,.039,.029,brass),(1.906,.029,.027,black)]:
            rod(m,q(.212,.186,z),q(.212,.186,z+h),r,round_n if m!=brass else 6)
        for z,r,m in [(.806,.029,black),(.838,.033,chrome),(.857,.028,brass),(.878,.031,cast)]:
            rod(m,q(.228,.487,z),q(.228,.487,z+.026),r,round_n)
        # Red and black cover on a cast-aluminium handset in its recessed boot.
        x=s*.233
        box(gasket,x,s*.315,1.094,.077,.075,.308,.022,segs)
        box(cast,x,s*.356,1.004,.077,.059,.065,.016,segs)
        rod(cast,q(.228,.493,.886),q(.225,.449,1.076),.028,round_n)
        rod(graphite,q(.228,.49,.907),q(.226,.45,1.057),.033,round_n)
        tube(cast,[q(.228,.479,.918),q(.228,.411,.913),q(.228,.38,.934),q(.228,.393,1.051),q(.228,.449,1.075)],.009,round_n)
        bar(chrome,q(.228,.408,1.036),q(.228,.439,.933),.012,.016)
        tube(red,[q(.226,.458,1.043),q(.226,.452,1.097),q(.226,.427,1.137),q(.226,.388,1.151)],.048,round_n)
        rod(cast,q(.226,.388,1.151),q(.226,.304,1.207),.026,round_n)
        rod(chrome,q(.198,.435,1.12),q(.279,.435,1.12),.013,round_n)
        if study:
            for i in range(13):
                h=i*.01
                rod(black,q(.228,.486-.258*h,.922+h),q(.228,.485-.258*h,.926+h),.034,round_n)
            # Shallow rings pressed into the lower ferrule.
            for i in range(5):
                h=.813+.008*i
                rod(chrome,q(.228,.487,h),q(.228,.487,h+.003),.031,round_n)

    for s in (-1,1): hose(s)
    w.finish('03 • Rubber drop loops, brass fittings and hose holsters')
    return image,plates
