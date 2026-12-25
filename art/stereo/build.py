"""Blender 5.3 • moulded shelf speakers and high stop lamp, dimensions in mm."""
from math import cos, sin, pi, tau
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/stereo'
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']


def paint(name, colour, rough=.65, metal=.0, glow=.0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = tuple((c / 255)**2.2 for c in bytes.fromhex(colour)) + (1,)
    m.roughness, m.metallic, m['emit'] = rough, metal, glow
    return m


def build():
    scene = bpy.context.scene
    if len(scene.objects):
        raise RuntimeError('Open an empty Blender scene')
    scene.name = 'SORA • Grand Stereo'
    group = bpy.data.collections.new('Rear shelf')
    scene.collection.children.link(group)
    dark = paint('Graphite ABS', '303138', .46)
    grille = paint('Expanded steel', '171922', .42, .39)
    slat = paint('Satin ribs', '4c4e56', .32, .22)
    cone = paint('Pressed charcoal paper', '383840')
    silver = paint('Hairline aluminium', 'b1ae9f', .32, .72)
    trim = paint('Champagne stripe', 'ccb081', .31, .62)
    ruby = paint('Deep red lens', '830e09', .17, .04, .67)
    facets = paint('Reflector facets', 'c62716', .22, .14, 1)
    felt = paint('Shelf liner', '27262b', .97)

    def mesh(name, coords, faces, material, radius=0):
        data = bpy.data.meshes.new(name)
        data.from_pydata([(x/1000, y/1000, z/1000) for x, y, z in coords], [], faces)
        data.update()
        data.materials.append(material)
        obj = bpy.data.objects.new(name, data)
        group.objects.link(obj)
        if radius:
            edge = obj.modifiers.new('Rolled edges', 'BEVEL')
            edge.width = radius / 1000
            edge.segments = 2
            edge.harden_normals = True
            obj.modifiers.new('Weighted corners', 'WEIGHTED_NORMAL')
        return obj

    def case(name, x, y, z, width, depth, height, material, radius=0, taper=0):
        coords = [(x + a * (width/2 - taper*h), y + b * (depth/2 - taper*h), z + h*height)
                  for h in [0, 1] for a, b in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        faces = [(3,2,1,0),(4,5,6,7)] + [(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)]
        return mesh(name, coords, faces, material, radius)

    # The original shelf rises from 858 to 876 mm towards the outside lip.
    case('Liner', 0, 1450, 846, 1035, 402, 21, felt, 3)
    # Stand the lens above the wiper as seen from the low trailing camera.
    # Moving the cowl forward leaves daylight between its top and the rake.
    case('Cast base', 0, 1409, 866, 277, 160, 22, grille, 6, 5)
    case('Pedestal', 0, 1409, 882, 208, 131, 41, dark, 4, 13)
    case('Lower return', 0, 1409, 911, 222, 147, 9, slat, 3)
    case('Lamp cowl', 0, 1408, 917, 248, 166, 66, dark, 7, 18)
    case('Rubber boot', 0, 1487, 925, 227, 34, 50, grille, 5)
    case('Prismatic lens', 0, 1503, 930, 210, 9, 37, ruby, 3)
    for i in range(-9, 10):
        case('Vertical flute', i*10.6, 1507, 932, 6.3, 4, 32, facets)
    case('Lower bezel', 0, 1505, 927, 211, 5, 2, slat)
    for side in [-1, 1]:
        x, y = 339*side, 1409
        case('Rubber foot', x, y, 862, 290, 180, 18, grille, 5)
        case('Ported enclosure', x, y, 872, 296, 190, 77, dark, 9, 14)
        case('Waist reveal', x, y, 900, 287, 181, 7, grille, 2)
        case('Brushed inlay', x, y, 905, 285, 179, 2, trim)
        case('Badge plate', x, y+85, 914, 101, 6, 21, grille, 2)
        case('Script rail', x, y+89, 916, 87, 1, 2, silver)
        # Open stencil lettering on a sloping, rear-facing badge.
        for left, strokes in enumerate(['abgcd','abcdef','abefgh','abcefg']):
            for stroke in strokes:
                u, v, w, h = dict(a=(0,5,11,2), b=(-5,2.5,2,5), c=(5,-2.5,2,5),
                                  d=(0,-5,11,2), e=(5,2.5,2,5), f=(-5,-2.5,2,5),
                                  g=(0,0,11,2), h=(3,-3,3,5))[stroke]
                case('Badge', x + (1.5-left)*18 - u, y+89, 925+v, w, 1.8, h, silver)
        for r, offset, rx, ry, count in [('Oval bass', -34, 82, 68, 32), ('Tweeter', 86, 30, 30, 20)]:
            cx = x + side*offset
            # Concentric turned collars, recessed cone and dust cap.
            profile = [(.025,951),(.24,951),(.45,949.4),(.79,950),(.83,955),(.88,957),(.92,957),(.97,955),(1,946)]
            for k, m in enumerate([slat,cone,cone,grille,slat,silver,dark,grille]):
                points = [(cx + rx*t*cos(tau*i/count), y + ry*t*sin(tau*i/count), z)
                          for t,z in profile[k:k+2] for i in range(count)]
                mesh(r, points, [(i,i+count,(i+1)%count+count,(i+1)%count) for i in range(count)], m)
            for i in range(-5, 6):
                v = i/6
                case('Basket rib', cx, y+ry*v*.86, 952, rx*1.78*(1-v*v)**.5, ry*.068, 4, grille)
            for dx in [-1, 1]:
                for dy in [-1, 1]:
                    case('Retaining pin', cx+dx*rx*.81, y+dy*ry*.78, 948, 5, 5, 2, silver)
    bpy.context.view_layer.update()
    DEST.mkdir(parents=True, exist_ok=True)
    bake('shelf', group, (0,0,0), DEST)
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.overlay.show_overlays = False
            view.shading.color_type = 'MATERIAL'
            view.shading.show_cavity = True
            view.region_3d.view_rotation = Vector((.28,-1,-.59)).to_track_quat('-Z','Y')
            view.region_3d.view_distance = 1.23
            view.region_3d.view_location = (0,1.45,.90)
    dest = HERE / 'Grand-Stereo.blend'
    copy = HERE / '.stereo.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(copy), compress=True, copy=True)
    copy.replace(dest)


if __name__ == '__main__':
    build()
