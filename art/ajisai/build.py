"""Four Hakone hydrangeas, real geometry for a single ortho Cycles bake.

blender --background --factory-startup --python art/ajisai/build.py
cwebp -q 94 -m 6 art/ajisai/heads.png -o public/assets/models/ajisai.webp
"""
from math import cos, pi, sin, sqrt
from pathlib import Path
from random import Random
import bpy
from mathutils import Vector as V

out = Path(__file__).resolve().parent
scene = bpy.context.scene
if bpy.data.filepath or set(bpy.data.objects.keys()) - {'Camera', 'Cube', 'Light'}:
    raise RuntimeError('Start with a fresh factory scene')
for obj in list(bpy.data.objects):
    bpy.data.objects.remove(obj, do_unlink=True)
scene.name = '紫陽花 • Hakone • inflorescences'
scene.render.engine = 'CYCLES'
scene.render.film_transparent = True
scene.render.resolution_x = 512
scene.render.resolution_y = 1024
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.cycles.samples = 18
scene.cycles.seed = 1986
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = True
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('Overcast skylight')
scene.world.color = (.19, .2, .25)
scene.render.filepath = str(out/'heads.png')
rng = Random(1986)
jitter = rng.uniform


def place(data, pos):
    obj = bpy.data.objects.new(data.name, data)
    scene.collection.objects.link(obj)
    obj.location = pos
    return obj


def glaze(name, tint, roughness):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*tint, 1.)
    surface = mat.node_tree.nodes.get('Principled BSDF')
    surface.inputs['Base Color'].default_value = mat.diffuse_color
    surface.inputs['Roughness'].default_value = roughness
    return mat


palette = [glaze('Indigo calyx', (.064, .08, .18), .52),
           glaze('Unopened bud', (.23, .33, .43), .31),
           glaze('Pollen', (.86, .79, .53), .31),
           glaze('Rain', (.51, .65, .8), .115)]
for i in range(6):
    t = i / 5
    palette.append(glaze('Sepal %d' % (i + 1), (.22+t*.33, .255+t*.285, .55+t*.295), .39))
for i in range(4):
    t = .16 + i*.072
    palette.append(glaze('Foliage %d' % (i+1), (t*.7, t, t*.76), .315))
palette.append(glaze('Midrib', (.35, .48, .26), .45))


class Spray:
    def __init__(self):
        self.points, self.faces, self.shades = [], [], []

    def ring(self, row, last, shade, close=False):
        indices = list(range(len(self.points), len(self.points) + len(row)))
        self.points.extend(row)
        if last:
            for j in range(0 if close else 1, len(row)):
                self.faces.append((last[j-1], last[j], indices[j], indices[j-1]))
                self.shades.append(shade)
        return indices

    def bead(self, c, radius, shade):
        last = None
        for k in range(5):
            a = (k - 2) * .74
            row = [c + V((cos(t) * cos(a), sin(t) * cos(a), sin(a))) * radius
                   for t in (i * pi / 4 for i in range(8))]
            last = self.ring(row, last, shade, True)

    def flower(self, point, axis, r, opening):
        side = axis.cross(V((0, 1, 0))).normalized()
        up = axis.cross(side)
        phase = jitter(0, pi / 2)
        tint = rng.randint(4, 8)
        self.bead(point - .085*r*axis, .24*r, 0)
        for j in range(4):
            a = phase + j*pi/2 + jitter(-.16, .16)
            radial, across = cos(a)*side + sin(a)*up, cos(a)*up - sin(a)*side
            scale = r * jitter(.8, 1.08)
            curl, twist = jitter(.07, .25), jitter(-.18, .18)
            last = None
            # Cupped sepals overlap at the throat, thinning to a folded
            # round tip. Unequal shoulders keep the silhouette off-axis.
            for k, w in enumerate((.035, .19, .33, .442, .478, .386, .24, .018)):
                t = k / 7
                row = []
                for s in (-1, -.65, -.18, 0, .18, .65, 1):
                    h = opening*t + .12*sin(pi*t) + curl*s*s*w + twist*t*s - .12*t**4
                    h += .021*abs(sin(6*s))*sin(pi*t) + jitter(-.012, .012)
                    row.append(point + scale*((.068+t)*radial + w*s*across + h*axis))
                last = self.ring(row, last, min(9, tint + (j%2)) if k > 1 else 0)
            if rng.random() < .093:
                self.bead(self.points[-17] + axis*.026*r, r*jitter(.03, .062), 3)
        self.bead(point + .084*r*axis, r*.146, 1)
        self.bead(point + .197*r*axis, r*.064, 2)

    def blade(self, base, tip, width):
        stem = tip - base
        across = V((-stem.y, stem.x, 0)).normalized()
        fold, twist = jitter(.16, .61), jitter(-.51, .51)
        last = ridge = None
        tone = rng.randint(10, 13)
        for k in range(57):
            t = (k + .06) / 56.12
            arc = sin(pi*t)
            w = width * arc**.71 * (1.27 - t * .54) * (.92 if k%2 else 1)
            c = base + stem*t + V((0, 0, .13*arc))
            row = []
            for j in range(-7, 8):
                u = j/7
                height = w*(abs(u)*fold + twist*u + .055*sin(15*pi*t-8*abs(u)))
                row.append(c + across*(u*w) + V((0, 0, height)))
            last = self.ring(row, last, tone)
            a = across * (.011-.008*t)
            ridge = self.ring([c-a, c+V((0,0,.014)), c+a], ridge, 14)

    def link(self, name, position):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        for mat in palette:
            mesh.materials.append(mat)
        mesh.polygons.foreach_set('material_index', self.shades)
        mesh.polygons.foreach_set('use_smooth', [True] * len(self.faces))
        mesh.update()
        place(mesh, position)


for n, count in enumerate([94, 76, 106, 83]):
    head = Spray()
    bulge = [.82, .69, .77, .93][n]
    for i in range(count):
        t = 1 - (i+.46)/count * 1.19
        a = i * pi * (3-sqrt(5)) + n + jitter(-.043, .043)
        rad = sqrt(1-t*t)
        ray = V((cos(a)*rad, sin(a)*rad, t))
        centre = ray * jitter(.814, .993)
        centre.y *= [1., .92, .95, .85][n]
        centre.z *= bulge
        aim = (ray + V((jitter(-.26,.26), jitter(-.26,.26), jitter(.06,.48)))).normalized()
        head.flower(centre, aim, jitter(.146, .238) * sqrt(90/count), jitter(.01,.48))
        if rng.random() < .64:
            head.bead(centre*.93 + V((.11, .08, .04)), jitter(.048,.089), 1)
    head.link('Hand of flowers %d' % (n+1), (-1.3 + (n%2)*2.6, 1.3 + (n//2)*2.6, 0))

for n in range(4):
    leaves = Spray()
    origin = V((0, -.46, 0))
    if n < 2:
        for i in range(4):
            a = -.24 + 1.17*i + jitter(-.16, .16)
            tip = V((1.11*cos(a), sin(a)*.91, jitter(-.25,.24)))
            leaves.blade(origin, tip, jitter(.268, .405))
    else:
        for side in (-1, 1):
            for i in range(6):
                t = i/6
                root = V((.14*sin(t*5), -1+1.87*t, jitter(-.08, .08)))
                tip = V((side*jitter(.65,1.1)*(1-.42*t), root.y+jitter(.14,.49), jitter(-.31,.41)))
                leaves.blade(root, tip, jitter(.118, .246))
        leaves.blade(V((0,.46,0)), V((.14,1.13,.39)), .16)
    leaves.link('Bough %d' % (n+1), (-1.3 + (n%2)*2.6, -3.9 + (n//2)*2.6, 0))

camera = bpy.data.cameras.new('Orthographic bake')
camera.type = 'ORTHO'
camera.ortho_scale = 10.4
scene.camera = place(camera, (0, 0, 8))
for name, pos, colour, power, diameter in [
        ('Lantern', (-6, 15, 11), (1, .91, .83), 4560, 6.5),
        ('Cool rim', (9, 10, -3), (.72, .83, 1), 2990, 6.4)]:
    lamp = bpy.data.lights.new(name, 'AREA')
    lamp.energy, lamp.size, lamp.color = power, diameter, colour
    place(lamp, pos).rotation_euler = (-V(pos)).to_track_quat('-Z', 'Y').to_euler()
print('Faces', sum(len(m.polygons) for m in bpy.data.meshes if m.users))
bpy.ops.wm.save_as_mainfile(filepath=str(out/'ajisai.blend'), relative_remap=False, compress=True)
bpy.ops.render.render(write_still=True)

