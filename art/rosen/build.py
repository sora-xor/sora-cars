"""Rosen • refractor and street lamp head. Run in a fresh Blender 5.3 scene."""
import base64
import json
from math import pi
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
BAKE = HERE.parents[1] / "src/game/three/real/rosen.json"
WIDTH, HEIGHT = 64, 96
N, M = 8 * WIDTH, 2 * HEIGHT
STRETCH = 1.89
THETA = np.arange(N) * (2 * pi / N)
SCENE = bpy.context.scene


def material(name, colour, roughness=.3, metal=0, transmission=0, strength=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*colour, 1)
    m.use_nodes = True
    bs = m.node_tree.nodes.get("Principled BSDF")
    for key, value in {
        "Base Color": (*colour, 1), "Metallic": metal, "Roughness": roughness,
        "Transmission Weight": transmission, "IOR": 1.51,
        "Emission Color": (*colour, 1), "Emission Strength": strength,
    }.items():
        bs.inputs[key].default_value = value
    return m


def grain(mat, scale, depth):
    tree = mat.node_tree
    bs = tree.nodes.get("Principled BSDF")
    texture = tree.nodes.new("ShaderNodeTexNoise")
    texture.location = (-735, 0)
    texture.inputs["Scale"].default_value = scale
    texture.inputs["Detail"].default_value = 4
    bump = tree.nodes.new("ShaderNodeBump")
    bump.location = (-475, 0)
    bump.inputs["Distance"].default_value = depth
    tree.links.new(texture.outputs["Fac"], bump.inputs["Height"])
    tree.links.new(bump.outputs["Normal"], bs.inputs["Normal"])


def mesh_object(name, mat, verts, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    SCENE.collection.objects.link(obj)
    mesh.materials.append(mat)
    return obj


def station(q, heights, slopes):
    # Cubic Hermite through the four game rings, with a horizontal centre
    # tangent underneath and a vertical lip under the compression gasket.
    i = np.minimum(2, (3 * q).astype(int))
    u = 3 * q - i
    h, t = np.array(heights), np.array(slopes)
    return h[i] + (h[i + 1] - h[i]) * u**2 * (3 - 2*u) + u * (1 - u) * (t[i]*(1 - u) - t[i + 1]*u)


def refractor(mat):
    # Inner glass has annular sawtooth prisms with rounded ridges. Flutes
    # around the sides redistribute some light along the pavement. The
    # first and last few millimetres are clear for the use of a press tool.
    q = np.linspace(0, 1, M + 1)[:, None]
    r = station(q, [0, .105, .164, .180], [.116, .090, .034, 0])
    h = station(q, [0, .019, .072, .124], [0, .037, .056, .051])
    x, y = np.sin(THETA), -STRETCH * np.cos(THETA)
    outside = np.stack(np.broadcast_arrays(r*x, r*y, h), axis=-1)
    tangent = np.broadcast_to(np.stack((np.cos(THETA), STRETCH*np.sin(THETA), x*0), axis=-1), outside.shape)
    normal = np.cross(tangent, np.gradient(outside, axis=0))
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    s = np.clip((q - .065) * 10, 0, 1) * np.clip((.975 - q) * 18, 0, 1)
    pitch = (q * 12) % 1
    tooth = np.minimum(pitch / .6875, (1 - pitch) / .3125)
    flutes = (.5 + .5 * np.cos(48 * THETA)) * np.sin(THETA)**2
    depth = .005 + s * (.0032 * tooth + .00185 * flutes)
    inside = outside - normal * depth[..., None]
    inside[0, :, :] = [0, 0, .005]

    # Circumferential rows on the optical face come first, in bake order.
    # One contiguous shell, closed at the top with a lip and the two fans.
    rings = np.concatenate((inside[1:], outside[M:0:-8]), axis=0)
    verts = rings.reshape(-1, 3).tolist() + [[0, 0, .005], [0, 0, 0]]
    last = len(verts) - 2
    faces = [(last, i, (i+1) % N) for i in range(N)]
    for ring in range(len(rings)-1):
        for i in range(N):
            a, b = ring * N + i, ring * N + (i+1) % N
            faces.append((a, a+N, b+N, b))
    faces.extend((last+1, last-N + (i+1) % N, last-N+i) for i in range(N))
    obj = mesh_object("Pressed prism drop • 12 bands, 48 flutes", mat, verts, faces)
    for p in obj.data.polygons:
        p.use_smooth = p.index >= (M+1) * N
    return obj


def bake(obj):
    # One quadrant of the actual inward-facing prisms. Approximate the arc
    # tube by three patches and integrate the incidence at each glass facet.
    # Include the side reflector, then reduce at 2x2 into linear R8. The
    # angular quadrants mirror, so the runtime sees no azimuthal seam.
    mesh = obj.data
    def field(key):
        data = np.empty(len(mesh.polygons) * 3, dtype=np.float32)
        mesh.polygons.foreach_get(key, data)
        return data.reshape(-1, 3)[:N*M].reshape(M, N, 3)[:, :N//4]

    p, n = field("center"), field("normal")
    q = (np.arange(M)[:, None] + .5) / M
    energy = np.zeros_like(p[..., 0])
    for a, weight in [(-.068, .25), (0, .50), (.068, .25)]:
        ray = np.array([0, a, .143]) - p
        d2 = np.sum(ray**2, axis=-1)
        cosine = np.maximum(0, np.sum(ray*n, axis=-1) / np.sqrt(d2))
        # Direct arc image plus a broad return from the spun reflector.
        energy += weight * (.22 + 1.7*cosine**3 + .34*cosine) * .022 / d2
    energy += .21 + .36 * n[..., 2]**2
    # Separate the shallow prism ramp from its steep return face. Compare
    # each facet normal with the tangent spanning one entire prism. Light
    # on the return goes across the bowl and only a small diffuse component
    # reaches the street. This keeps the dark bands through the lens glow.
    extended = np.pad(p, ((8, 8), (0, 0), (0, 0)), mode="edge")
    tangent = extended[16:] - extended[:-16]
    tangent /= np.linalg.norm(tangent, axis=-1, keepdims=True)
    steep = np.sum(tangent*n, axis=-1)
    energy *= 1 - .985 * np.clip((steep - .045) / .15, 0, 1)
    energy *= .72 + .28 * np.maximum(0, 1 - np.abs(n[..., 1]))
    energy *= .22 + .78 * np.clip((.985-q)*16, 0, 1)
    energy = energy.reshape(HEIGHT, 2, WIDTH, 2).mean(axis=(1, 3))

    # Match the triangle areas of the in-game oval, including the collapsed
    # pole and the opposite diagonal of the two mirrored quadrants.
    radii = np.array([0, .105, .164, .180])
    height = np.array([0, .019, .072, .124])
    angles = np.linspace(0, pi/2, 7)[:, None]
    points = np.stack(np.broadcast_arrays(radii * np.sin(angles),
                      -STRETCH * radii * np.cos(angles), height), axis=-1)
    a, b = points[:-1, :-1], points[1:, :-1]
    c, d = points[1:, 1:], points[:-1, 1:]
    lower = np.linalg.norm(np.cross(b-a, d-a), axis=2)
    upper = np.linalg.norm(np.cross(b-c, d-c), axis=2)
    u = (np.arange(WIDTH)[None, :] + .5) * 6 / WIDTH
    v = (np.arange(HEIGHT)[:, None] + .5) * 3 / HEIGHT
    tri = u.astype(int), v.astype(int)
    weights = np.where((u % 1) + (v % 1) < 1, lower[tri], upper[tri])
    energy /= np.average(energy, weights=weights + weights[:, ::-1])
    pixels = np.clip(np.rint(energy * 64), 0, 255).astype(np.uint8)
    packed = {"width": WIDTH, "height": HEIGHT, "unity": 64,
              "red": base64.b64encode(pixels.tobytes()).decode("ascii")}
    payload = json.dumps(packed, indent=2) + "\n"
    if not BAKE.exists() or BAKE.read_text() != payload:
        BAKE.write_text(payload)
    print("Refractor", len(mesh.polygons), "faces. Map", pixels.min(), pixels.max(),
          "strip means", pixels.reshape(3, -1).mean(axis=1))


def turn(name, mat, profile, stretch=STRETCH, steps=96):
    verts, faces = [], []
    for i, (r, h) in enumerate(profile):
        for j in range(steps):
            a = 2*pi*j/steps
            verts.append((r*np.sin(a), -stretch*r*np.cos(a), h))
            if i:
                k, l = i*steps+j, i*steps+(j+1)%steps
                faces.append((k-steps, l-steps, l, k))
    obj = mesh_object(name, mat, verts, faces)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def fixture():
    glass = material("Pressed glass", (.936, .995, 1), .075, transmission=.99)
    aluminium = material("Silver spun edge", (.45, .48, .51), .28, .78)
    black = material("Compression gasket", (.007, .01, .014), .61)
    paint = material("Hammertone", (.125, .163, .195), .37, .33)
    arc = material("Discharge capsule", (1, .43, .115), .19, strength=12)
    reflector = material("Reflector", (.80, .77, .72), .33, .82)
    grain(paint, 57, .00048)
    grain(aluminium, 83, .00015)
    grain(glass, 19, .000036)
    bake(refractor(glass))
    turn("Hood", paint, [(.236,.163), (.243,.17), (.241,.185), (.232,.236),
          (.220,.271), (.201,.294), (.152,.338), (.110,.357), (.067,.368), (0,.377)])
    turn("Reflector", reflector, [(0,.316), (.08,.306), (.124,.285), (.152,.238),
          (.169,.189), (.173,.125)])
    turn("Lower bezel", aluminium, [(.188,.126), (.218,.125), (.222,.126), (.245,.137),
          (.25,.141), (.251,.147), (.249,.151), (.244,.164), (.239,.166)])
    turn("Compression seal", black, [(.171,.129), (.178,.121), (.187,.120),
          (.191,.122), (.191,.126), (.184,.129)])
    turn("Retaining strip", black, [(.234,.164), (.245,.165), (.245,.169), (.234,.17)])
    lamp = turn("Arc lamp", arc, [(.001,-.118), (.024,-.105), (.037,-.078), (.042,-.043),
                (.043,.035), (.038,.063), (.023,.101), (.021,.15), (0,.15)], 1)
    lamp.rotation_euler.x = -pi/2
    lamp.location.z = .156
    for i, a in enumerate(np.linspace(0, 2*pi, 8, endpoint=False)):
        nut = turn("Captive screw %d" % (i+1), aluminium,
                   [(0,0), (.0095,0), (.012,.002), (.012,.007), (.015,.007), (.015,.010)], 1, 6)
        nut.location = (.205*np.sin(a), -.205*STRETCH*np.cos(a), .1155)
    for i, (name, radius, extent, colour) in enumerate([
            ("Clamp", .068, .15, aluminium), ("Spigot", .052, .24, paint)]):
        obj = turn(name, colour, [(radius-.009, 0), (radius, .009),
                   (radius, extent-.01), (radius-.004, extent), (radius-.014, extent)], 1)
        obj.location = (0, .307 + i*.135, .246)
        obj.rotation_euler.x = -pi/2


def studio():
    def aim(obj, point=(0,.02,.14)):
        obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()
    bpy.ops.object.camera_add(location=(1.36, -1.1, -.81))
    camera = bpy.context.object
    camera.data.lens = 61
    SCENE.camera = camera
    aim(camera, (0,.04,.205))
    for xyz, colour, power, size in [
            ((-.66,-.41,-.25), (.53,.77,1), 24, .17),
            ((.5,.66,.62), (1,.86,.61), 35, .65),
            ((.45,-.68,.16), (1,.95,.92), 12, .37),
            ((-.17,.91,-.57), (.55,.76,1), 14, .22)]:
        bpy.ops.object.light_add(type="AREA", location=xyz)
        obj = bpy.context.object
        obj.data.energy, obj.data.color = power, colour
        obj.data.shape = "RECTANGLE"
        obj.data.size, obj.data.size_y = size, .72
        aim(obj)
    SCENE.world = bpy.data.worlds.new("Night studio")
    SCENE.world.use_nodes = True
    bg = SCENE.world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (.006, .012, .023, 1)
    SCENE.render.engine = "CYCLES"
    SCENE.render.resolution_x, SCENE.render.resolution_y = 1200, 800
    SCENE.cycles.samples = 32
    SCENE.cycles.use_denoising = True
    SCENE.cycles.max_bounces = 7
    SCENE.cycles.transmission_bounces = 6
    SCENE.render.image_settings.file_format = "PNG"
    SCENE.unit_settings.system = 'METRIC'


if __name__ == "__main__":
    if SCENE.objects:
        raise RuntimeError("Open an empty Blender scene before building the street lamp.")
    fixture()
    studio()
    files = bpy.context.preferences.filepaths
    original = files.save_version
    try:
        files.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "Rosen.blend"), compress=True)
    finally:
        files.save_version = original
