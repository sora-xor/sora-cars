"""Check Blender shape keys against the data read by the game."""
from pathlib import Path
import json
import bpy
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parents[2]
scene = bpy.context.scene
eye = bpy.data.objects['Cornea • CC0'].data
globe = BVHTree.FromPolygons([v.co for v in eye.vertices],
                             [tuple(face.vertices) for face in eye.polygons], all_triangles=True)
fit = json.loads((root/'src/game/three/real/suiren.generated.json').read_text())
cols, width = fit['columns'], len(fit['stations'])
size = cols * width
assert len(fit['rows']) == 4 * size * 5
folds = ('L Upper fold', 'L Lower fold', 'R Upper fold', 'R Lower fold')
start = scene.frame_current
try:
    for frame in range(8, 23):
        scene.frame_set(frame)
        graph = bpy.context.evaluated_depsgraph_get()
        clearance = []
        for k, name in enumerate(folds):
            obj = bpy.data.objects[name].evaluated_get(graph)
            assert len(obj.data.vertices) == size
            keys = obj.data.shape_keys.key_blocks
            close, roll = keys['Close'].value, keys['Roll'].value
            assert abs(roll - 4*close*(1-close)) < .0001
            for i, vertex in enumerate(obj.data.vertices):
                j = 5 * (size * k + i)
                y, z, dy, dz, bulge = fit['rows'][j:j+5]
                x, depth, height = vertex.co
                column, row = divmod(i, width)
                # Conversion to 10 micrometres, including Blender's reversed depth axis.
                assert abs(z + dz*close + bulge*roll + depth*100000) < 1.6
                assert abs(y + dy*close - height*100000) < 1.1
                # The free margin runs in front of the globe. At the corners
                # and the outer seam the mesh deliberately enters the face.
                if row < 4 and 7 <= column < cols-7:
                    hit = globe.ray_cast((x,.084,height), (0,1,0), .06)[0]
                    assert hit is not None
                    clearance.append(1000 * (hit.y - depth))
        print(f'Frame {frame:2d}   closed {close:.3f}   minimum clearance {min(clearance):.4f} mm')
        assert min(clearance) > .02
finally:
    scene.frame_set(start)
