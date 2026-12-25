"""Lay dense and sparse bundles into the local frame of the sweep.
The data map stores projected coverage, reflectance and cross-strand
slope. Use the exact same trajectories on the 3D comb in Blender.
"""
import numpy as np
import struct
import zlib

WIDTH, HEIGHT = 256, 512

def bundle(tile, t):
    rng = np.random.default_rng(198604 + tile)
    groups, density = [(33,27),(29,23),(25,9),(21,6)][tile]
    count = groups * density
    def clump():
        return np.repeat(rng.uniform(-1,1,(groups,1)),density,axis=0)
    def single():
        return rng.uniform(-1,1,(count,1))
    u = np.repeat(np.linspace(-.83,.83,groups)[:,None],density,axis=0)
    # A part of each lock separates as it falls. Tips of neighbouring
    # fibres stay together. Some drift away earlier towards the temple.
    weight = np.abs(u)
    root = u + .069 * single() + .025 * clump()
    tip = u * (.81 if tile < 2 else .74) + .126 * clump() + .119 * single()
    reach = (.924 if tile < 2 else .893) - .138 * weight ** 2 + .069*clump() + .083*single()
    reach = np.clip(reach,.52,.998)
    arch = (.092 * clump() + .044 * single())
    wave = 6.3 * clump()
    reflectance = .523 + .298 * clump() + .212 * single()
    thickness = rng.uniform(.75,1.32,(count,1))
    drift = .049 * clump() + .026 * single()
    along = np.clip(t / reach,0,1)
    w = along * along * (3. - 2. * along)
    u = root * (1. - w) + tip * w
    u += np.sin(np.pi * along) * (arch + drift*np.cos(wave + 4.9*t))
    u += .023 * np.sin(wave + 9.6*t + .82*single()) + .101 * (2*tile%3-1)*along**4
    u = np.clip(u,-.985,.985)
    radius = thickness * np.clip((1.-along)*10.,0,1)
    shine = reflectance + .069*np.sin(10*t + wave + 3*single())
    return u, radius, shine

def atlas():
    rows = np.arange(HEIGHT)[None,:]
    t = rows / (HEIGHT-1)
    output=[]
    for tile in range(4):
        u,r,shine = bundle(tile,t)
        x = (u*.5+.5)*(WIDTH-1)
        centre = x.astype(int)
        coverage = np.zeros((HEIGHT,WIDTH))
        pigment = coverage.copy()
        slope = coverage.copy()
        # Bilinear bins and a signed moment. A tangent change bends
        # the specular response independently of the value of the dye.
        for offset in (0,1):
            dx = x - centre - offset
            idx = ((centre + offset) + WIDTH * rows).ravel()
            value = r * (1.-np.abs(dx))
            def deposit(a):
                return np.bincount(idx,weights=a.ravel(),minlength=WIDTH*HEIGHT).reshape(HEIGHT,WIDTH)
            coverage += deposit(value)
            pigment += deposit(value*shine)
            slope += deposit(value*dx)
        weight = np.maximum(.12,coverage)
        fields=np.stack([1.-np.exp(-1.5*coverage),pigment/weight,.5+1.13*slope/weight],axis=-1)
        output.append(np.rint(np.clip(fields,0,1)*255).astype(np.uint8))
    return np.concatenate(output,axis=1)

def save_data(path, data):
    # Raw, linear data. No transfer curve, ICC transform or premultiplication.
    def chunk(kind,body):
        return struct.pack('>I',len(body))+kind+body+struct.pack('>I',zlib.crc32(kind+body))
    header=struct.pack('>IIBBBBB',data.shape[1],data.shape[0],8,2,0,0,0)
    pixels=b''.join(b'\x00'+row.tobytes() for row in data)
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',header)+chunk(b'IDAT',zlib.compress(pixels,9))+chunk(b'IEND',b''))
