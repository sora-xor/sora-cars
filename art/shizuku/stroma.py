"""Stroma, contraction furrows and conjunctival vessels. Units in millimetres."""
from math import sin, pi
from random import Random
import bpy
import numpy as np

SIZE = 1024


def tissue(x, y):
    rng = np.random.default_rng(860721)
    angle = np.arctan2(y, x) / (2 * pi) + .5
    r = np.hypot(x, y)

    def noise(u, v, n, m):
        # Wrap across the iris seam, even for the warped radial bands.
        field = rng.normal(0, 1, (m, n)).astype('f')
        a, b = u*n, v*m
        i, j = np.floor(a).astype('i'), np.floor(b).astype('i')
        a -= i
        b -= j
        a *= a*(3-2*a)
        b *= b*(3-2*b)
        left = field[j%m, i%n]*(1-b) + field[(j+1)%m, i%n]*b
        right = field[j%m, (i+1)%n]*(1-b) + field[(j+1)%m, (i+1)%n]*b
        return left + (right-left)*a

    # A frill at the junction of the pupillary and ciliary zones.
    ripple = noise(angle, r/9, 26, 6)
    ragged = noise(angle, r/9, 92, 21)
    grain = noise(angle, r/9, 362, 87)
    v = r + .145*ripple + .043*ragged + .013*grain
    seam = v-3.58 - .23*noise(angle, .0, 16, 1)
    u = angle + .005*noise(angle, r/8, 13, 4) + .0012*ripple + .00068*ragged
    bow = np.exp(-seam**2/.085)
    w = u + .002*bow*noise(angle, r/9, 26, 3)
    bundles = noise(w, v/10, 86, 4)
    fibres = noise(w, v/10, 253, 8)
    threads = noise(w+.00039*grain, v/10, 593, 8)
    openings = noise(u, v/9, 59, 14) + .28*ragged - .79*seam**2
    crypts = np.clip((openings-.35)*1.75, 0., 1.)
    edge = np.exp(-20*(openings-.31)**2)*np.exp(-seam**2/2.1)
    # Interrupted arcs near the limbus, crossing the radial bundles.
    folds = 0.
    for i,rr in enumerate([4.66, 5., 5.38, 5.62]):
        d = .46*v+.54*r-rr-.08*noise(angle+i*.119,r/7,8,1)
        folds += np.exp(-d*d/.0022)*np.clip(.4+noise(u+i*.2,r/7,11,2),0,1)
    cords = .092*bundles+.086*fibres+.058*threads+.033*grain
    ridge = .48+cords + .088*edge+.086*bow-.136*crypts-.137*folds
    pigment = .47+.111*noise(u,r/9,34,5)+.087*ragged+.064*ripple+.061*bundles+.076*bow-.146*crypts
    return ridge, pigment


def vessels():
    """Dichotomous branches marching in from the two canthi. Keep
    the limbus clear and let the finest terminal vessels disappear."""
    rng = Random(198606)
    def twig(x, y, dx, dy, thickness, level):
        phase = rng.random()*pi*2
        n = max(7, int(abs(dx)*9))
        knots = []
        for i in range(n+1):
            t = i/n
            a = t*dx
            ripple = (.134*sin(a*2.7+phase)+.047*sin(a*6.1)+.041*sin(a*10.7+phase))
            ripple *= min(1,t*7)*(1.-.16*level)
            knots.append((x+a,y+dy*t+ripple+.25*sin(5*t)*sin(phase),thickness*(1-.79*t*t)))
        yield knots
        if level < 2:
            for i in range(2 if not level else 1):
                a,b,c = knots[int(n*rng.uniform(.21+.29*i,.49+.29*i))]
                yield from twig(a,b,dx*rng.uniform(.24,.49),
                                dy*.27+rng.choice([-1,1])*rng.uniform(.5,1.42),c*.72,level+1)
    for sign in (-1,1):
        for i in range(9):
            yield from twig(15.9*sign,(i-4)*1.08+rng.uniform(-.61,.61),-sign*rng.uniform(5.1,9.64),
                            rng.uniform(-2.05,2.05),rng.uniform(.026,.056),0)


def capillaries():
    # The same polylines are kept in Blender for inspection.
    paths = bpy.data.curves.new('Conjunctival branches', 'CURVE')
    paths.dimensions = '3D'
    paths.bevel_depth = .00004
    ob = bpy.data.objects.new(paths.name, paths)
    bpy.context.scene.collection.objects.link(ob)
    ob.location.z = -.025
    blue = np.zeros((SIZE,SIZE),dtype='f')
    for knots in vessels():
        line = paths.splines.new('POLY')
        line.points.add(len(knots)-1)
        for p,(x,y,r) in zip(line.points,knots):
            p.co = (x*.001,0,-y*.001,1)
            p.radius = r/.04
        for (x,y,r),(u,v,_) in zip(knots,knots[1:]):
            x0 = max(0,int((min(x,u)+16)*32)-5)
            x1 = min(SIZE,int((max(x,u)+16)*32)+6)
            y0 = max(0,int((min(y,v)+8)*64)-9)
            y1 = min(SIZE,int((max(y,v)+8)*64)+10)
            b,a = np.mgrid[y0:y1,x0:x1]
            q,w = (a+.5)/32-16-x,(b+.5)/64-8-y
            dx,dy = u-x,v-y
            t = np.clip((q*dx+w*dy)/(dx*dx+dy*dy),0,1)
            d2 = (q-t*dx)**2+(w-t*dy)**2
            radius = r*r+.00032
            density = (.73*np.exp(-d2/radius)+.27*np.exp(-d2/(6*radius)))*min(1,r/.043)
            np.maximum(blue[y0:y1,x0:x1],density,out=blue[y0:y1,x0:x1])
    return blue


def bake(dest):
    i,j = np.indices((SIZE,SIZE),dtype='f')
    ridge,pigment = tissue(((j+.5)/SIZE-.5)*14, ((i+.5)/SIZE-.5)*14)
    values = np.ones((SIZE,SIZE,4),dtype='f')
    values[:,:,0], values[:,:,1], values[:,:,2] = ridge, pigment, capillaries()
    image = bpy.data.images.new('Iris • stroma, pigment, vessels',width=SIZE,height=SIZE,alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    # Three's shared sheets use row zero at the top.
    image.pixels.foreach_set(np.clip(values[::-1],0,1).ravel())
    image.update()
    image.filepath_raw = str(dest/'iris.png')
    image.file_format = 'PNG'
    image.save()
    image.pack()
    image.use_fake_user = True
    return image
