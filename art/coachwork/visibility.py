"""Cosine-weighted near field occlusion on the measured, opaque coupe shell."""
import hashlib
import json
import math
from pathlib import Path
import struct
import sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree

directory = Path('public/assets/models/sora-ae86')
source = hashlib.sha256((directory / 'ae86.glb').read_bytes()).hexdigest()
manifest = json.loads((directory / 'shadow-indices.json').read_bytes())
assert source == manifest['sourceSha256']
counts = {r['key']: (r['vertexCount'], r['sourceIndexCount']) for r in manifest['records']}
batches = json.loads(Path(sys.argv[-1]).read_bytes())


def triples(values):
    return list(zip(*[iter(values)] * 3))


vertices, faces = [], []
for b in batches:
    offset = len(vertices)
    vertices.extend(triples(b['position']))
    faces.extend(triples([i + offset for i in b['index']]))
    if b['key'] in counts:
        assert (len(vertices) - offset, len(b['index'])) == counts[b['key']]

tree = BVHTree.FromPolygons(vertices, faces, all_triangles=True)
samples = 96
directions = []
for k in range(samples):
    r = math.sqrt((k + .5) / samples)
    a = math.tau * k * .61803398875
    directions.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - r*r))))


def occlusion(point, normal, reach):
    # Offset beyond quantization noise but still resolve millimetre reveals.
    n = Vector(normal).normalized()
    origin = Vector(point) + .00042 * n
    spin = Vector((0., 0., 1.)).rotation_difference(n)
    blocked = 0.
    for ray in directions:
        distance = tree.ray_cast(origin, spin @ ray, reach)[3]
        if distance is not None:
            blocked += (1. - (distance / reach)**2)**2
    return round(255 * blocked / samples)


output, records = bytearray(), {}
for b in batches:
    name = b['key'].split(':')[-1]
    cabin = name.startswith(('Interior', 'Seatbelt', 'SteeringWheel'))
    if not cabin and name not in ('Primary', 'Secondary', 'Trim1', 'Trim2'):
        continue
    points = triples(b['position'])
    records[b['key']] = [len(output), len(points), len(b['index'])]
    output.extend(occlusion(p, n, .38 if cabin else .14) for p, n in zip(points, triples(b['normal'])))
    print(b['key'], len(points), flush=True)

header = json.dumps(dict(source=source, records=records), separators=(',', ':')).encode()
(directory / 'occlusion.bin').write_bytes(struct.pack('<I', len(header)) + header + output)
