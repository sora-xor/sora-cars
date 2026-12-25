"""Bake linear paint, metal, roughness and emission from Blender collections to meshopt GLBs."""
from contextlib import contextmanager
import math

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


# A fixed cosine-weighted hemisphere, so even the shadow detail is reproducible.
RAYS = []
for i in range(14):
    theta = i * 2.3999632297
    r = math.sqrt((i + .5) / 14)
    RAYS.append((r * math.cos(theta), r * math.sin(theta), math.sqrt(1 - r*r)))


def occlusion(tree, point, normal, radius):
    u = normal.orthogonal().normalized()
    v = normal.cross(u)
    start = point + normal * .007
    shade = 0.
    for a, b, c in RAYS:
        hit = tree.ray_cast(start, u * a + v * b + normal * c, radius)[3]
        if hit is not None:
            shade += 1 - hit/radius
    return 1 - .77 * shade/len(RAYS)


@contextmanager
def precision(bits):
    """Scope the Blender 5.3 glTF add-on's meshopt precision to this export."""
    if bits is None:
        yield
        return
    # Blender exposes this setting in the encoder only. At 12 bits two
    # millimetres can map to a single point near the edges of a shop.
    from io_scene_gltf2.io.exp import meshopt
    previous = meshopt.EXP_FILTER_BITS
    try:
        meshopt.EXP_FILTER_BITS = bits
        yield
    finally:
        meshopt.EXP_FILTER_BITS = previous


def bake(name, group, offset, dest, surface=None, refine=None, *, precision_bits=None):
    positions, normals, materials, faces = [], [], [], []
    indices = {}
    offset = Vector(offset)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for source in group.objects:
        ob = source.evaluated_get(depsgraph)
        data = ob.to_mesh()
        try:
            data.calc_loop_triangles()
            frame = ob.matrix_world
            nframe = frame.to_3x3().inverted().transposed()
            corners = data.corner_normals
            for tri in data.loop_triangles:
                material = data.materials[tri.material_index]
                face = []
                for vi, li in zip(tri.vertices, tri.loops):
                    p = frame @ data.vertices[vi].co - offset
                    n = (nframe @ corners[li].vector).normalized()
                    key = (p.to_tuple(5), n.to_tuple(4), material.name)
                    if key not in indices:
                        indices[key] = len(positions)
                        positions.append(p)
                        normals.append(n)
                        materials.append(material)
                    face.append(indices[key])
                if len(set(face)) == 3:
                    faces.append(face)
        finally:
            ob.to_mesh_clear()
    tree = BVHTree.FromPolygons(positions, faces, all_triangles=True)
    if refine:
        faces = refine(positions, normals, materials, faces)
    rgb, finish = [], []
    for p, n, mat in zip(positions, normals, materials):
        emission = mat.get('emit', 0)
        # The architectural finish includes weakly emissive surfaces that
        # still receive contact shadows. Exempt the lamps themselves.
        self_lit = emission >= .8 if surface else bool(emission)
        ao = 1 if self_lit else occlusion(tree, p, n, 4 if name == 'coaster' else 1.6)
        if not emission and name != 'coaster':
            ao *= .68 + .32 * min(1, max(0, p.z * 1.6))
        rgb.extend([channel * ao for channel in mat.diffuse_color[:3]] + [1])
        # Signs carry the interchangeable enamel and fabric masks. Absolute
        # values are still the original PBR metalness and roughness.
        finish.extend((-mat.metallic if mat.get('tint') else mat.metallic,
                       -mat.roughness if mat.get('dye') else mat.roughness, emission))
    samples = surface(name, tree, positions, normals, materials) if surface else None
    with precision(precision_bits):
        write_model(name, dest, positions, normals, faces, rgb, finish, samples)


def write_model(name, dest, positions, normals, faces, rgb, finish, samples=None):
    """Write a single mesh with the two packed gameplay attributes."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(positions, [], faces)
    mesh.update()
    mesh.polygons.foreach_set('use_smooth', [True] * len(faces))
    mesh.normals_split_custom_set_from_vertices(normals)
    mesh.color_attributes.new(name='Paint', type='FLOAT_COLOR', domain='POINT').data.foreach_set('color', rgb)
    mesh.attributes.new(name='_finish', type='FLOAT_VECTOR', domain='POINT').data.foreach_set('vector', finish)
    if samples is not None:
        mesh.attributes.new(name='_surface', type='FLOAT_VECTOR', domain='POINT').data.foreach_set('vector', samples)
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.context.view_layer.update()
    try:
        path = dest / (name + '.glb')
        result = bpy.ops.export_scene.gltf(filepath=str(path), use_selection=True, export_materials='NONE',
            export_attributes=True, export_vertex_color='ACTIVE', export_meshopt_compression_enable=True,
            export_meshopt_extension='EXT_meshopt_compression', export_yup=True, export_extras=False)
        assert result == {'FINISHED'}
        print(name, len(faces), 'triangles,', path.stat().st_size, 'bytes')
    finally:
        bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.meshes.remove(mesh)
