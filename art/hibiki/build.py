"""Two-way course PA on a street lamp. Run from an empty Blender scene.

Build in metres. Blender X follows the verge, Y reaches over the pavement,
Z is height above road level. The collars stay centred on the lamp origin.
"""
import runpy
from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ART = HERE.parent
ASSETS = ART.parent / 'public/assets'
DEST = ASSETS / 'models/hibiki'
Workshop = runpy.run_path(str(ART/'roads/coachworks.py'))['Workshop']
bake = runpy.run_path(str(ART/'bake.py'))['bake']
Y, Z, R = .622, 4.784, .354


def face_uv(p):
    # Observer right is toward the road on +X, away from it on -X.
    return (.5 + (1 if p.x > 0 else -1)*(p.y-Y)/(2*R), .5+(p.z-Z)/(2*R))


def assembly(study):
    scene = bpy.context.scene
    if scene.objects:
        raise RuntimeError('Start with an empty Blender scene')
    scene.name = 'Hibiki • 1986'
    group = bpy.data.collections.new('沿道放送 / SORA')
    scene.collection.children.link(group)
    bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection.children[group.name]
    w = Workshop('沿道放送')
    bell = w.paint('Baked ivory', 'd7cbb0', .37, .13)
    bore = w.paint('Inner cone', 'ab9f86', .48, .06)
    plate = w.paint('Pressed rim', 'e4decb', .29, .28)
    oxide = w.paint('Junction box', '767e77', .54, .25)
    rubber = w.paint('Cable', '24252a', .66, 0)
    steel = w.paint('Galvanized steel', '979891', .41, .63)
    stud = w.paint('Nickel', 'c6bfb2', .26, .8)
    iron = w.paint('Clamps', '4a5152', .45, .46)
    red = w.paint('Baked lacquer', 'b92c25', .33, .28)
    glass = w.paint('Opal acrylic', 'fff9ed', .29, .035, 1.06)
    smooth = set()

    def turn(base, direction, sections, sides):
        # Consecutive pairs are axial distance and radius. Return along
        # the bore to keep both the outer bell and the interior visible.
        n = Vector(direction).normalized()
        u, v = w.axes((0, 0, 0), n)
        rays = [u*cos(tau*i/sides)+v*sin(tau*i/sides) for i in range(sides)]
        prev = None
        for height, radius, surface in sections:
            o = Vector(base)+n*height
            ring = w.ring(o+e*radius for e in rays)
            if prev is not None:
                w.bridge(surface, prev, ring)
            prev = ring

    # A pair of split clamps, sealed line transformer and braced hanger.
    for h in (4.64, 4.96, 5.31):
        w.rod(iron, (0, 0, h-.046), (0, 0, h+.046), .098, 22 if study else 12)
        w.rod(steel, (0, 0, h-.031), (0, 0, h+.031), .103, 22 if study else 12)
        w.box(steel, 0, .082, h, .236, .07, .066, .012)
        for side in (-1, 1):
            x = side*.093
            w.rod(stud, (x, .024, h), (x, .13, h), .014, 6)
            w.rod(iron, (x, .116, h), (x, .123, h), .019, 8)
        if h < 5:
            w.box(iron, 0, .19, h, .117, .17, .046)
            w.box(red, 0, .262, h, .138, .062, .096, .007)
        else:
            w.box(steel, 0, .32, h, .088, .48, .057)
            w.bar(iron, (0, .095, 5.18), (0, .42, 5.296), .042)
            w.box(iron, 0, .513, h, .402, .109, .039)
    w.box(oxide, 0, .113, 5.119, .168, .129, .164, .014)
    w.box(iron, 0, .18, 5.119, .176, .017, .17, .008)
    w.finish('Saddle clamps / transformer')
    for sign in (-1, 1):
        n = Vector((sign, .308, -.136)).normalized()
        foot = Vector((sign*.062, .464, 5.479))
        def at(k):
            return foot+n*k
        w.rod(iron, at(-.011), at(.145), .087, 40 if study else 12)
        w.rod(oxide, at(.008), at(.095), .098, 40 if study else 16)
        w.rod(stud, at(.081), at(.09), .101, 40 if study else 16)
        w.rod(red, at(.098), at(.129), .092, 40 if study else 16)
        w.box(steel, sign*.148, .505, 5.365, .055, .082, .113)
        w.rod(iron, (sign*.148,.39,5.41), (sign*.148,.617,5.41), .02)
        w.rod(stud, (sign*.148,.39,5.41), (sign*.148,.63,5.41), .016, 6)
        wire = [(sign*x,y,z) for x,y,z in [
            (.082,.139,5.12),(.113,.14,5.104),(.152,.165,5.08),
            (.173,.195,5.083),(.189,.233,5.116),(.193,.27,5.188),
            (.186,.303,5.304),(.156,.347,5.399),(.129,.412,5.438)]]
        w.tube(rubber, wire, .009, 12 if study else 5)
        w.finish('Yoke and driver ' + str(sign))
        # Rolled lip, two steps in the throat and a folded re-entrant cone.
        turn(foot, n, [
            (.122,.067,None),(.176,.071,bell),(.257,.084,bell),
            (.328,.104,bell),(.388,.128,bell),(.436,.155,bell),
            (.479,.182,bell),(.499,.198,red),(.503,.205,plate),
            (.514,.207,plate),(.521,.203,plate),(.522,.193,plate),
            (.516,.19,iron),(.508,.188,iron),(.474,.166,bell),
            (.424,.136,bell),(.361,.105,bore),(.296,.083,bore),
            (.243,.071,bore),(.206,.064,iron),(.143,.058,rubber),
            (.139,.03,rubber),(.143,.024,rubber)], 88 if study else 22)
        turn(foot, n, [
            (.132,.030,None),(.262,.033,iron),(.342,.047,oxide),
            (.382,.057,iron),(.396,.057,iron),(.401,.055,plate),
            (.406,.045,plate),(.413,.018,bell),(.413,.002,bell)], 44 if study else 14)
        w.rod(bell, at(.41), at(.413), .018, 12)
        w.finish('Exponential horn ' + str(sign))
        smooth.add(group.objects[-1].name)

    # Double-sided light box. Keep cap vertices separate from the rolled
    # rim so their UVs and the specular reflection stay planar.
    count = 112 if study else 40
    w.rod(red, (-.078,Y,Z), (.078,Y,Z), .384, count)
    for side in (-1,1):
        turn((0,Y,Z),(side,0,0), [
            (.069,.381,None),(.07,.392,iron),(.08,.394,red),
            (.089,.391,red),(.093,.386,stud),(.095,.379,stud),
            (.095,.359,plate),(.093,.354,plate),(.09,.351,iron),
            (.084,.35,iron)], count)
        for i in range(8):
            phi = tau*(i+.5)/8
            y,z = Y+.37*cos(phi), Z+.37*sin(phi)
            w.rod(iron, (.094*side,y,z), (.098*side,y,z), .0065, 6)
        w.sheet(glass, [(.088*side,Y+R*cos(tau*i/count),Z+R*sin(tau*i/count))
                        for i in range(count)], (side,0,0))
    w.finish('両面電飾 / SORA')
    for ob in group.objects:
        data = ob.data
        uv = data.uv_layers.new(name='Roundel') if study else None
        for f in data.polygons:
            if ob.name in smooth:
                f.use_smooth = True
            if uv and data.materials[f.material_index] == glass:
                for k in f.loop_indices:
                    u,v = face_uv(data.vertices[data.loops[k].vertex_index].co)
                    uv.data[k].uv = ((263+1071*(.5+(u-.5)/.916))/1678,
                                     1-(188+1071*(.5+(.5-v)/.916))/1432)
        if study and ob.name not in smooth:
            bevel = ob.modifiers.new('Pressed edges', 'BEVEL')
            bevel.limit_method = 'ANGLE'
            bevel.width, bevel.segments, bevel.harden_normals = .0018, 3, True
            ob.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL')
        data.update()
    bpy.context.view_layer.update()
    return group, glass


def game():
    group, glass = assembly(False)
    def surface(name, tree, positions, normals, materials):
        samples = []
        for p, m in zip(positions, materials):
            # The depsgraph supplies evaluated copies of each material.
            samples.extend((*face_uv(p+Vector((0,0,5))),1) if m.name == glass.name else (0,0,0))
        assert sum(samples[2::3]) == 80, 'Both sides need a roundel'
        return samples
    DEST.mkdir(exist_ok=True,parents=True)
    # Centre the export on the fitting so meshopt preserves the thin
    # rolled edge. The loader restores the five-metre mounting height.
    bake('hibiki', group, (0,0,5), DEST, surface)
    for ob in list(group.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    bpy.data.collections.remove(group)
    bpy.data.orphans_purge(do_recursive=True)


def studio():
    group, glass = assembly(True)
    scene = bpy.context.scene
    image = bpy.data.images.load(str(ASSETS/'branding/sora-emblem-source.png'))
    image.pack()
    image.filepath = '//../../public/assets/branding/sora-emblem-source.png'
    tree = glass.node_tree
    paint = tree.nodes.new('ShaderNodeTexImage')
    paint.image = image
    paint.location = (-500,350)
    bsdf = tree.nodes['Principled BSDF']
    for key in ['Base Color','Emission Color']:
        tree.links.new(paint.outputs['Color'], bsdf.inputs[key])
    bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection
    w = Workshop('Studio')
    w.rod(w.paint('Pole','697576',.46,.56), (0,0,0), (0,0,7), .071, 60)
    w.box(w.paint('Backdrop','2a333b',.68,0), -2.2,0,4, .2,20,12)
    w.finish('Streetlamp mock-up')
    scene.world = bpy.data.worlds.new('Evening')
    scene.world.color = (.083,.103,.16)

    def place(data, pos, target):
        ob = bpy.data.objects.new(data.name,data)
        scene.collection.objects.link(ob)
        ob.location = pos
        ob.rotation_euler = (Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()
        return ob

    def light(name,pos,watt,width,height,tint):
        lamp = bpy.data.lights.new(name,'AREA')
        lamp.shape = 'RECTANGLE'
        lamp.energy, lamp.size, lamp.size_y, lamp.color = watt, width, height, tint
        place(lamp,pos,(0,.5,5))
    light('Streetlight',(.84,1.2,6.51),62,1.06,.31,(1,.83,.58))
    light('Rim',(-1.48,.4,5.84),133,1.2,.21,(.69,.82,1))
    light('Sky',(.25,-1.4,5.2),76,.34,2.2,(.65,.77,1))
    light('Road',(1,2.12,4.4),38,.21,1.45,(.97,.72,.55))
    lens = bpy.data.cameras.new('Broadcast / 59 mm')
    lens.lens = 59
    scene.camera = place(lens,(2.39,2.21,4.56),(0,.54,5.025))
    scene.render.engine = 'CYCLES'
    scene.render.resolution_x,scene.render.resolution_y = 1480,1360
    scene.render.resolution_percentage = 100
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = '//../../output/real-minato/hibiki.png'
    scene['source'] = 'art/hibiki/build.py'
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    print('Studio triangles', sum(len(ob.evaluated_get(deps).data.loop_triangles) for ob in group.objects))
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Hibiki.blend'),compress=True)


if __name__ == '__main__':
    game()
    studio()
