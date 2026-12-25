"""A night-service conversion of the Hokuto. Keep the original car intact."""
import runpy
from pathlib import Path
from math import pi

import bpy

# The two station fleets share the pressings, cabin and running gear.
cab = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'showa/taxi.py'))
h = cab['h']
box, bar, sheet = h.box, h.bar, h.sheet
seal, chrome = cab['seal'], cab['chrome']


def repaint(key, code, glow=0):
    old = cab[key]
    layer = h.paint(key + ' • night service', code, old.roughness, old.metallic, glow)
    for ob in bpy.context.collection.objects:
        for slot in ob.material_slots:
            if slot.material == old:
                slot.material = layer
    return layer


# A fixed pearl upper shell. The renderer dyes only the lower enamel.
repaint('ivory', 'e2d9bf', .145)
fleet = repaint('pine', 'c8c6c0')
fleet['dye'] = 1
# Render the first station livery in Cycles. Keep neutral vertex paint
# and the dye mask for the other liveries of the instanced game model.
fleet.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.018,.098,.074,1)
repaint('alloy', '96a2ae', .17)
repaint('chrome', 'e0d8c8', .31)
repaint('red', 'fd2d10', 1.86)
repaint('orange', 'ffa833', 1.28)
repaint('lens', 'fff1c8', 1.65)
repaint('ruby', 'ff2c17', 3.85)
repaint('milk', 'fff3c7', 3.65)
amber = h.paint('Clearance lamp', 'ffc660', .18, .24, 2.4)
pearl = h.paint('Porcelain white', 'fff1ca', .35, .26, .25)
trim = h.paint('Anodised copper', 'c17c3d', .27, .42, .15)
awning = h.paint('Acrylic rain shade', '394249', .18, .21)
plate = h.paint('Blanking plate', '142c3e', .26, .15)
scarlet = h.paint('Cabinet lamp', 'ff4210', .2, .16, 3)
for s in (-1, 1):
    # Rain visors follow the slant of the A and C pillars. Bright edge
    # under each brow, clear polycarbonate return and central clip.
    for a,b in ((-.977,-.181),(-.138,.171)):
        sheet(awning, [(a,s*.64,1.354),(a-.024,s*.745,1.31),
                       (b+.041,s*.745,1.31),(b,s*.64,1.354)], (0,s,1))
        bar(trim,(a-.024,s*.745,1.304),(b+.041,s*.745,1.304),.011,.028)
        bar(chrome,(a,s*.642,1.36),(b,s*.642,1.36),.016,.012)
        box(seal,(a+b)*.5,s*.696,1.334,.028,.092,.022)
    # Painted carriage line, sidelights and amber wing repeaters.
    for a,b in ((-1.99,-.975),(-.958,-.129),(-.101,.793),(.826,2.01)):
        for z,d,m in ((.735,.028,pearl),(.718,.012,trim)):
            bar(m,(a,s*.842,z),(b,s*.842,z),.009,d)
    box(plate,1.135,s*.841,.806,.298,.018,.052,.008)
    box(amber,1.172,s*.854,.806,.177,.011,.036)
    bar(chrome,(-1.075,s*.833,.264),(.977,s*.833,.264),.04,.021)
h.finish('Window rain shields, repeaters and coach lines')

# A small crimson 空車 lamp reads out from both sides of the ashtray shelf.
box(plate,.586,.134,1.02,.069,.273,.124,.017)
for j,paths in enumerate((
    [[(4,9),(5,8)],[(1,6),(1,8),(9,8),(9,6)],[(4,7),(1,5)],[(6,7),(9,5)],
     [(2,4),(8,4)],[(5,4),(5,1)],[(1,1),(9,1)]],
    [[(1,8),(9,8)],[(2,3),(2,7),(8,7),(8,3),(2,3)],[(2,5),(8,5)],
     [(1,2),(9,2)],[(5,0),(5,10)]])):
    for path in paths:
        for (y,z),(v,w) in zip(path,path[1:]):
            bar(scarlet,(.623,.024+j*.11+y*.01,.971+z*.01),(.623,.024+j*.11+v*.01,.971+w*.01),.008)
for s in (-1,1):
    # Side face of the opal roof lantern and the rain gutter clips.
    box(trim,-.342,.261*s,1.515,.153,.012,.082,.005)
    box(amber,-.342,.269*s,1.518,.131,.01,.055,.004)
    for i in (-1,1):
        box(plate,-.342+i*.038,.276*s,1.518,.009,.009,.056)
    h.tube(seal, [(-.384,s*.201,1.46),(-.465,s*.343,1.433),
                  (-.486,s*.62,1.367),(-.498,s*.642,1.337)],.008)
h.finish('Vacant lamp, wiring and side lenses')

# Taxi bays run along Three +Z. Convert the original +X nose here, once.
for ob in bpy.context.collection.objects:
    ob.rotation_euler.z = -pi/2
