"""Kinu • A continuous 48 mm patch of skin, in linear data channels."""
import bpy
import numpy as np
from pathlib import Path

SIZE = 768
OUT = Path(__file__).resolve().parents[2]/'public/assets/models/kinu'


def field():
    rng = np.random.default_rng(198603)
    y, x = np.indices((SIZE,SIZE), dtype=np.float32)
    def noise(n, aspect=1):
        # Hermite interpolation of periodic independent lattices.
        h = int(n*aspect)
        grid = rng.normal(size=(h,n)).astype('f')
        fx, fy = x*(n/SIZE), y*(h/SIZE)
        i, j = fx.astype('i'), fy.astype('i')
        fx -= i
        fy -= j
        fx *= fx*(3.-2.*fx)
        fy *= fy*(3.-2.*fy)
        a = (1-fx)*grid[j,i] + fx*grid[j,(i+1)%n]
        b = (1-fx)*grid[(j+1)%h,i] + fx*grid[(j+1)%h,(i+1)%n]
        return (a + (b-a)*fy).astype('f')

    # Intersecting shallow grooves between the fine ridges of the skin.
    # Two directions, broken into patches with different grain and lengths.
    low = noise(6)
    mid = noise(18)
    grain = noise(86)
    woven = noise(127, .49)
    line = np.exp(-12*(woven+.28*grain)**2)
    cross = np.exp(-21*(noise(65,2)+.34*grain)**2)
    furrows = (line+.63*cross)*np.clip(.66+.26*mid,.15,1.12)
    relief = .52+.038*grain+.021*noise(290)+.034*woven-.107*furrows
    melanin = .54+.062*low+.058*mid+.052*noise(38)+.041*noise(112)
    oil = .48+.084*noise(13)+.051*noise(44)+.038*grain-.11*furrows

    # Scatter irregular elliptical depressions with a soft, raised rim.
    # Stamp with periodic boundaries so even pores straddling a seam wrap.
    def stamps(count, reach, radius, freckle=False):
        xx,yy = rng.integers(SIZE,size=(2,count,1))
        v,u = np.mgrid[-reach:reach+1,-reach:reach+1].reshape(2,-1).astype('f')
        s = rng.uniform(*radius,(count,1))
        a = rng.uniform(-1.5,1.5,(count,1))
        t = rng.uniform(.60,1.,(count,1))
        dx = u+rng.uniform(-.5,.5,(count,1))
        dy = v+rng.uniform(-.5,.5,(count,1))
        r2 = ((dx*np.cos(a)-dy*np.sin(a))**2+((dy*np.cos(a)+dx*np.sin(a))/t)**2)/(s*s)
        at = ((yy+v.astype('i'))%SIZE,(xx+u.astype('i'))%SIZE)
        depth = rng.uniform(.53,1.1,(count,1))
        well = depth*np.exp(-r2)
        if freckle:
            np.add.at(melanin,at,-.245*well)
        else:
            rim = depth*np.exp(-3.1*(np.sqrt(r2)-1.46)**2)
            np.add.at(relief,at,.084*rim-.418*well)
            np.add.at(melanin,at,-.141*well)
            np.add.at(oil,at,.096*rim-.222*well)
    stamps(4060,6,(.85,2.16))
    stamps(112,18,(1.6,8.6),True)
    return np.clip(np.stack([relief,melanin,oil],axis=-1),0.,1.)


def bake():
    OUT.mkdir(parents=True,exist_ok=True)
    data=field()
    img=bpy.data.images.new('Kinu • height, pigment, lipid film',width=SIZE,height=SIZE,alpha=False)
    img.colorspace_settings.name='Non-Color'
    rgba=np.ones((SIZE,SIZE,4),dtype='f')
    rgba[:,:,:3]=data
    img.pixels.foreach_set(rgba.ravel())
    img.update()
    img.filepath_raw=str(OUT/'dermis.png')
    img.file_format='PNG'
    img.save()
    print('Kinu relief',img.size[:],data.mean((0,1)),data.std((0,1)),Path(img.filepath_raw).stat().st_size)
    return img


if __name__=='__main__':
    bake()
