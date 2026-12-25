"""Contact light for the two close-range portrait models. Dimensions in metres."""
from math import sqrt, sin, cos
from mathutils import Vector
from mathutils.bvhtree import BVHTree

UP = Vector((0, 0, 1))


def hemisphere(count):
    # Cosine-weighted disk, lifted to the upper hemisphere. Use the same
    # directions at neighbouring samples to avoid speckling on smooth skin.
    for i in range(count):
        r = sqrt((i + .5) / count)
        a = 2.3999632297 * i
        yield Vector((r*cos(a), r*sin(a), sqrt(1-r*r)))


def contact(tree, origin, rays, radius):
    shade = 0
    for ray in rays:
        hit = tree.ray_cast(origin, ray, radius)[3]
        if hit is not None:
            shade += 1 - hit / radius
    return shade / len(rays)


def silhouettes(panels):
    # The display offsets of the five cuts in the barber's study do not
    # belong in the bake. Align them all to the nose of the same head.
    cuts = [([], []) for _ in range(5)]
    for panel in panels:
        if panel.style == 5:
            continue
        points, faces = cuts[panel.style]
        base = len(points)
        points.extend(Vector((x,-z,y-1578))*.001 for x,y,z in panel.xyz)
        faces.extend(tuple(base+i for i in f) for f in panel.faces)
    return [BVHTree.FromPolygons(p, f) for p, f in cuts]


def face_light(panels, points, normals, faces, channels):
    skin = BVHTree.FromPolygons(points, faces, all_triangles=True)
    styles = silhouettes(panels)
    samples = tuple(hemisphere(64))
    surface = []
    for i, (p, n) in enumerate(zip(points, normals)):
        if channels[3*i+2] < 0:  # lashes are already dark
            surface.extend((0, 0, 0))
            continue
        start = p + n * .00018
        rotate = UP.rotation_difference(n)
        rays = [rotate @ ray for ray in samples]
        channels[3*i+2] = contact(skin, start, rays, .023)
        # Store each pair of 6-bit masks as an exactly representable float.
        # Decode once at load, before interpolation across each triangle.
        a,b,c,d,e = [round(63 * contact(tree, start, rays, .074)) for tree in styles]
        surface.extend((a + 64*b, c + 64*d, e))
    return surface


def lock_light(vertices, normals, faces, channels, colour):
    # Each overlapping cut needs its own acceleration structure. Ears are
    # shared and have a shorter sampling radius for the folds of the pinna.
    triangles = [[] for _ in range(6)]
    for face in faces:
        triangles[channels[3*face[0]]].append(face)
    trees = [BVHTree.FromPolygons(vertices, group, all_triangles=True) for group in triangles]
    samples = tuple(hemisphere(32))
    for i, (p, n) in enumerate(zip(vertices, normals)):
        style = channels[3*i]
        rotate = UP.rotation_difference(n)
        rays = [rotate @ ray for ray in samples]
        shade = contact(trees[style], p+n*.00014, rays, .009 if style == 5 else .016)
        channels[3*i+1] = shade
        for c in range(3):
            colour[4*i+c] *= 1 - (.55 if style == 5 else .67) * shade
