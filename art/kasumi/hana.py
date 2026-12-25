"""花箱 • Cedar street planters, local origin under the box, +Y towards the road.

Build in the active collection. The game uses the same meshes and vertex paint,
with double-sided leaf and corolla surfaces. Material tags separate the timber,
iron, soil, living foliage and flowers for the shared export shader.
"""
from math import cos, sin, pi, tau, sqrt
from pathlib import Path
from random import Random
import runpy

import bpy
from mathutils import Vector

Workshop = runpy.run_path(str(Path(__file__).parents[1] / 'roads/coachworks.py'))['Workshop']
UP = Vector((0, 0, 1))
X = Vector((1, 0, 0))
Y = Vector((0, 1, 0))
GOLDEN_ANGLE = pi * (3 - sqrt(5))


def radial(a):
    return Vector((cos(a), sin(a), 0))


def frame(normal):
    t = UP.cross(normal) if abs(normal.z) < .99 else Y.cross(normal)
    t.normalize()
    return t, normal.cross(t)


def weather(mat, kind):
    """Relief in the editable scene. The game uses its own shader by tag."""
    tree = mat.node_tree
    link = tree.links.new
    def node(label,x,y):
        value = tree.nodes.new('ShaderNode'+label)
        value.location = (x,y)
        return value
    position = node('TexCoord',-1380,210).outputs['Object']
    scale = node('VectorMath',-1170,210)
    scale.operation = 'MULTIPLY'
    link(position,scale.inputs[0])
    scale.inputs[1].default_value = {1:(3.7,3.7,142),2:(235,235,235),3:(119,119,119)}[kind]
    field = node('TexNoise',-957,210)
    field.inputs['Scale'].default_value = 1
    field.inputs['Detail'].default_value = 6
    field.inputs['Distortion'].default_value = .54 if kind == 1 else .16
    link(scale.outputs[0],field.inputs[0])
    grain = node('ValToRGB',-727,210)
    ramp = grain.color_ramp.elements
    ramp[0].position = .26
    ramp[1].position = .73
    a,b = (.33,1.24) if kind==1 else (.17,1.35)
    for key,value in ((0,a),(1,b)):
        ramp[key].color = tuple(c*value for c in mat.diffuse_color[:3])+(1.,)
    link(field.outputs['Fac'],grain.inputs['Fac'])
    surface = tree.nodes['Principled BSDF']
    link(grain.outputs['Color'],surface.inputs['Base Color'])
    link(grain.outputs['Color'],surface.inputs['Emission Color'])
    relief = node('Bump',-393,-133)
    relief.inputs['Distance'].default_value = (.0012,.00052,.008)[kind-1]
    relief.inputs['Strength'].default_value = (.38,.57,.87)[kind-1]
    link(field.outputs['Fac'],relief.inputs['Height'])
    link(relief.outputs['Normal'],surface.inputs['Normal'])


class Garden:
    def __init__(self, group, spring):
        self.group = group
        self.spring = spring
        self.w = Workshop('さつき' if spring else '紫陽花')
        self.rng = Random(6105 if spring else 6106)

    def part(self, name, smooth=False):
        self.w.finish(name)
        if smooth:
            mesh = self.group.objects[-1].data
            mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
            mesh.set_sharp_from_angle(angle=1.17)

    def paints(self, kind, label, colors, rough=.58, metal=.015, glow=.055):
        result = []
        for i, code in enumerate(colors.split()):
            mat = self.w.paint(f'{label} {i+1}', code, rough, metal, glow)
            mat['hana'] = kind
            if kind <= 3:
                weather(mat,kind)
            if kind == 5:
                node = mat.node_tree.nodes['Principled BSDF']
                node.inputs['Sheen Weight'].default_value = .18
            result.append(mat)
        return result

    def box(self):
        w, rng = self.w, self.rng
        wood = self.paints(1, 'Sugi', '524036 634330 81543a 86563d 8b5136 9a674a 986042')
        gap, split, ray, scratch = self.paints(1, 'End grain', '35241c 522e21 965634 b57d55')
        iron, bloom, edge = self.paints(2, 'Forged straps', '373333 683c26 63533f', .42, .59)
        zinc, = self.paints(2, 'Nickel', 'a08e70', .33, .74)
        # Individual boards with planed bevels. The outer frame has a dark
        # recess at the joints and two wide sleepers to lift it off the road.
        for side in (-1, 1):
            w.box(wood[0], side*.348, 0, .031, .118, .383, .062, .007)
            w.box(gap, side*.348, 0, .01, .12, .386, .02, .006)
        w.box(gap, 0, 0, .234, .908, .401, .35, .008)
        for side in (-1, 1):
            for axis, out, half, off in ((X, Y * side, .466, .207), (Y, X * side, .174, .465)):
                # Traverse the section counterclockwise around the length.
                facing = UP.cross(axis)
                for row in range(4):
                    top = row == 3
                    z = .107 + .104 * row
                    if top:
                        z = .412
                    span = (.5 if axis == X else .18) if top else half
                    width = (.23 if axis == X else .5) if top else off
                    mat = wood[5 if side == 1 else 6] if top else wood[row + rng.randrange(3)]
                    cross = w.rect(0, 0, .05 if top else .031, .076 if top else .102,
                                   .005 if top else .003)
                    centre = out * (width-(.025 if top else .0155)) + UP*z
                    w.loft(mat, [[centre + axis * u + facing*d + UP*h for d,h in cross]
                                 for u in (-span, span)])
                    # Broken highlights, darker cuts and small age checks in
                    # the grain follow the boards, below the raised ironwork.
                    for _ in range(14 if axis == X else 5):
                        a = rng.uniform(-span + .006, span - .056)
                        b = min(span - .003, a + rng.uniform(.023, .212))
                        c = centre + out*(.0255 if top else .016) + UP*rng.uniform(-.029,.029)
                        sliver = UP*rng.uniform(.0007,.0021)
                        mid = c + axis*(a*.54+b*.46) + UP*rng.uniform(-.002,.002)
                        w.sheet(rng.choice((split, ray, scratch, wood[row])), [
                            c + axis*a, mid-sliver, c + axis*b, mid+sliver], out)
        self.part('01 • Chamfered cedar boards and feet')

        # Two bands of flat bar wrap under the bottom. Domed bolts are set
        # on oxidised washers. The handles on the ends hang from two eyes.
        for side in (-1, 1):
            direction = side*Y
            for x in (-.348, .348):
                w.box(iron, x, side*.21, .216, .049, .008, .319, .002)
                w.box(edge, x-.02, side*.2145, .205, .0011, .001, .269)
                for z in (.099, .212, .322):
                    c = X*x + direction*.214 + UP*z
                    w.rod(bloom, c, c + direction*.0016, .013, 8)
                    w.rod(edge, c + direction*.0016, c + direction*.004, .011, 8)
                    w.rod(zinc, c + direction*.004, c + direction*.0095, .0075, 6)
                    w.sheet(bloom, [c+direction*.0007-X*.006, c+direction*.0007+X*.003,
                                    c+direction*.0007-UP*rng.uniform(.017,.042)], direction)
            direction = side*X
            for d in (-.077,.077):
                c = direction*.469 + Y*d + UP*.289
                w.box(iron, c.x, d, c.z, .011, .034, .065,.004)
                for k in (-1,1):
                    p = c + UP*.022*k
                    w.rod(edge, p, p + direction*.011, .0055,6)
                w.rod(zinc, c - Y*.011 + direction*.009, c + Y*.011 + direction*.009, .011,6)
            path = [direction*(.478 + .013*sin(q)) + Y*(.077*cos(q)) + UP*(.289-.068*sin(q))
                    for q in (pi*j/8 for j in range(9))]
            w.tube(iron, path, .005, 6)
            w.rod(edge, path[0], path[-1], .003, 5)
        self.part('02 • Iron bands, capped bolts and drop handles')

        soil, mulch, bark, grit, moss, lichen = self.paints(3, 'Leaf mould',
            '30201a 473424 66412b 927453 555429 686431', .84, 0, .02)
        w.box(soil, 0, 0, .414, .915, .377, .023)
        for i in range(109):
            c = Vector((rng.uniform(-.433,.433),rng.uniform(-.173,.173),.4255))
            a = i*GOLDEN_ANGLE
            depth = rng.uniform(.003,.012)
            scale = rng.uniform(.005,.021)
            mat = rng.choice((mulch, bark, grit, moss, lichen))
            loop = w.ring([c + radial(a+j*tau/5)*scale*rng.uniform(.65,1.2) - UP*.001 for j in range(5)])
            v, = w.ring([c+UP*depth])
            for j in range(5):
                w.face(mat, [loop[j-1],loop[j],v])
        chips = Random(180)
        for i in range(144):
            a = i*GOLDEN_ANGLE
            c = Vector((chips.uniform(-.415,.415), chips.uniform(-.151,.151), .4263))
            u = radial(a)*chips.uniform(.012,.034)
            v = radial(a+pi/2)*chips.uniform(.004,.012)
            peak = c + UP*chips.uniform(.002,.009)
            mat = chips.choice((mulch,bark,moss,soil))
            w.sheet(mat,[c-u,c-v,peak,c+v],UP)
            w.sheet(mat,[peak,c-v,c+u,c+v],UP)
        self.part('03 • Pea gravel, moss and bark chips')

    def grow(self):
        self.stem, self.twig, self.stalk, self.calyx = self.paints(
            4,'Twig','59402b 775132 66652c 739447',.58,.01,.09)
        self.leaves = self.paints(4, 'Foliage', '193923 294e29 41642a 527a32 708742 89933e 886032'
            if self.spring else '153929 224b2e 2d5831 44692e 5f823b 839846 967630', .43,.01,.13)
        self.rib, self.fresh = self.paints(4, 'Midrib', '829341 a0ac54', .54,.01,.15)
        # Fan branches from a few roots. Most tips fall between plantings,
        # with a smaller plant leaning out over one end of the box.
        self.blooms = []
        if self.spring:
            self.satsuki()
        else:
            self.ajisai()
        self.volunteers()

    def volunteers(self):
        # Self-sown tufts in damp pockets among the bark. The stems share
        # a base but fall to different heights and do not repeat in rows.
        rng = self.rng
        for i in range(18):
            p = Vector((rng.uniform(-.409,.409), rng.choice((-1,1))*rng.uniform(.1,.151),.425))
            for j in range(6):
                a = i+GOLDEN_ANGLE*j
                out = radial(a)
                side = radial(a+pi/2)*rng.uniform(.0015,.0041)
                size = rng.uniform(.02,.063)
                m = p + out*.013 + UP*(size*.81)
                end = p + out*size + UP*(size*rng.uniform(.14,1.21))
                mat = rng.choice((self.rib,self.stalk,self.fresh))
                self.w.sheet(mat,[p-side*.45,m-side,m+side,p+side*.45],UP)
                self.w.sheet(mat,[m-side,end,m+side],UP)
        self.part('06 • Grasses at the rim',True)

    def leaf(self, base, angle, length, lift, sag, index, young=False):
        """A folded lamina with a turned tip, lifted midrib and asymmetric edge."""
        w, rng = self.w, self.rng
        direction, across = radial(angle), radial(angle+pi/2)
        # A few leaves roll over enough to show the paler underside.
        bank = rng.uniform(-.73,.73)
        lateral = across*cos(bank) + UP*sin(bank)
        bend = rng.uniform(-.14,.14)
        width = length*rng.uniform(.173,.24) if self.spring else length*rng.uniform(.246,.327)
        def at(t):
            return (base + direction*(length*t) + across*(length*bend*t*t)
                    + UP*(lift*t + 4*sag*t*(1-t)))
        count = 4 if self.spring else 8
        spine = w.ring([at(k/count) for k in range(count+1)])
        for side in (-1,1):
            left, mid = spine[0], spine[1]
            paint = self.leaves[index if side < 0 else min(index + rng.randrange(2), 6)]
            for k in range(1,count):
                t = k / count
                # Slightly saw-toothed margin on the broad hydrangea leaves.
                width_at = width * sin(pi*t)**.72 * (.85 + .25*(1-t))
                edge = (at(t) + lateral*(width_at*side) +
                        UP*(width_at*(.20 + .077*sin(k*1.9))) - direction*width_at*.16)
                if not self.spring and k%2:
                    edge += direction*.005 + across*side*.003
                vi, = w.ring([edge])
                ids = [spine[0],mid,vi] if k==1 else [spine[k-1], spine[k], vi, left]
                w.face(paint, ids if side>0 else ids[::-1])
                left = vi
            ids = [spine[count-1],spine[count],left]
            w.face(paint, ids if side>0 else ids[::-1])
        if not self.spring or young:
            # The vein follows the same arc and tip deflection as the blade.
            width = .00056 if self.spring else .00097
            mat = self.fresh if young else self.rib
            for i in range(count-1):
                w.sheet(mat, [at(t)+UP*.00074+lateral*(width*s*(1-.67*t))
                              for t,s in ((i/count,-1),((i+1)/count,-1),
                                          ((i+1)/count,1),(i/count,1))], UP)

    def vine(self, start, end, width, color=None):
        """Tapered open-ended branch buried in its parent and new growth."""
        u,v = frame((end-start).normalized())
        unit = [u*cos(a)+v*sin(a) for a in (i*tau/4 for i in range(4))]
        self.w.loft(color or self.stalk,[[c+d*r for d in unit]
                    for c,r in ((start,width),(end,width*.68))],False)

    def ajisai(self):
        w, rng = self.w, self.rng
        # Each inflorescence has its own colour cast and axis. Roots share
        # the trough but separate before they reach the upper leaf pairs.
        clusters = [
            (-.392,.086,.663,.089, 0), (-.288,-.077,.794,.102, 1),
            (-.145,.115,.724,.107, 2), (.002,-.059,.858,.102, 0),
            (.114,.125,.706,.095, 1), (.242,-.073,.759,.084, 2),
            (.367,.082,.777,.102, 0),
        ]
        for i,(x,y,z,size,color) in enumerate(clusters):
            tip = Vector((x,y,z))
            axis = Vector((x*.86,y*5.55,1)).normalized()
            root = Vector((x*.82, y*.25, .412))
            joint = root.lerp(tip,.48) + Vector((rng.uniform(-.047,.047),.004,.005))
            self.vine(root,joint,.011,self.twig)
            self.vine(joint,tip,.007)
            self.blooms.append((tip,axis,size,color))
            # Opposite leaves in alternating pairs around each rising shoot.
            for layer in range(5):
                foot = root.lerp(joint, .39+.24*layer) if layer<3 else joint.lerp(tip,(layer-2)*.24)
                for s in (-1,1):
                    a = i*GOLDEN_ANGLE + layer*pi/2 + (pi if s == 1 else 0) + rng.uniform(-.18,.18)
                    length = rng.uniform(.115,.181)
                    base = foot + radial(a)*.021 + UP*.018
                    self.vine(foot,base,.0034,self.calyx)
                    drop = rng.uniform(-.112,.024) if layer>0 else rng.uniform(-.032,.041)
                    self.leaf(base,a,length,drop,rng.uniform(.029,.072),rng.randint(1,3))
            for j in range(3):
                a = i*GOLDEN_ANGLE + j*tau/3
                start = joint.lerp(tip,.33)
                lead = start + radial(a)*.107 + UP*.065
                self.vine(start,lead,.0035)
                self.leaf(lead,a+.32,.083,.004,.02,rng.randint(3,4),True)
        # Last season's side shoots have leaves without flowers. Pull them
        # towards the open edge of the trough, especially under the heads.
        for x,y,z,size,color in clusters:
            foot = Vector((x*.82, y*.25, .415))
            for s in (-1,1):
                a = s*pi/2+rng.uniform(-.65,.65)
                shoot = foot + radial(a)*.112 + UP*rng.uniform(.103,.18)
                self.vine(foot,shoot,.0054)
                for k in range(3):
                    self.leaf(shoot,a+(k-1)*1.1, rng.uniform(.118,.163),
                              rng.uniform(-.112,.023),.027,rng.randint(1,4))
        self.part('04 • Hydrangea stems and folded leaves',True)

        petals = [self.paints(5, name, codes,.58,0,.245) for name,codes in (
            ('Cornflower','54559e 6a6ec1 827ad4 a6a7e8 c6c4ef'),
            ('French blue','455c99 5672b4 6d90d4 91adea bbc8f3'),
            ('Lilac','7a529e 944fab a876c0 b583d1 dbb2e7'))]
        cobalt, bud, pollen = self.paints(5,'Fertile eye','403a91 a7c3bf f9e9bd',.48,0,.19)
        for i,(tip,n,r,color) in enumerate(self.blooms):
            u,v = frame(n)
            shades = petals[color]
            count = round(56*r/.1)
            for j in range(count):
                a = (i+j)*GOLDEN_ANGLE
                h = 1 - 1.48*(j+.4)/count
                d = (u*cos(a) + v*sin(a))*sqrt(1-h*h) + n*h
                p = tip + d*r*rng.uniform(.88,1.07)
                normal = (d + UP*rng.uniform(.06,.35)).normalized()
                c,dv = frame(normal)
                span = rng.uniform(.029,.036)
                spin = rng.uniform(0,tau)
                tone = rng.choice((0,0,1,1,1,2,2,3))
                centre, = w.ring([p])
                for k in range(4):
                    theta = spin + k*pi/2
                    out = (c*cos(theta)+dv*sin(theta))*span*rng.uniform(.84,1.17)
                    across = normal.cross(out)
                    # Four folded, lobed sepals share one tiny fertile eye.
                    lip = [p + out*x + across*y + normal*(z*span)
                           for x,y,z in ((.27,-.254,.064),(.72,-.493,.247),
                           (.963,-.221,.181),(1.025,.088,.143),(.853,.37,.209),(.522,.436,.178),(.25,.22,.043))]
                    ring = w.ring(lip)
                    mat = shades[min(4, tone+rng.randrange(2))]
                    w.face(mat,[centre,*ring])
                eye = w.ring([p + (c*cos(t)+dv*sin(t))*.0049 + normal*.0018
                              for t in (j*tau/5 for j in range(5))])
                apex, = w.ring([p+normal*.0071])
                for k in range(5):
                    w.face(pollen if k==1 else bud if k==3 else cobalt, [eye[k-1],eye[k],apex])
        self.part('05 • Blue and lilac mopheads',True)

    def satsuki(self):
        w, rng = self.w, self.rng
        # Three rootstocks with different cultivars. The shorter lateral
        # sprays hang over the rim and the centre shoots grow almost upright.
        for i in range(3):
            root = Vector(((i-1)*.301,.014*cos(i*2.4),.412))
            fork = root + Vector((rng.uniform(-.028,.028),-.009,.113))
            self.vine(root,fork,.021,self.stem)
            for j in range(11):
                a = j*GOLDEN_ANGLE + i*1.68
                extent = sqrt((j+.57)/11)
                reach = radial(a)*(.203*extent)
                reach.x *= .862
                crown = fork + reach + UP*(.081+.176*(1-extent*extent) + rng.uniform(-.037,.035))
                elbow = fork.lerp(crown,.51) + radial(a+.74)*.03 - UP*.036
                self.vine(fork, elbow,.0082,self.twig)
                self.vine(elbow, crown,.0054,self.stalk)
                for level, start in enumerate([elbow, elbow.lerp(crown,.68), crown]):
                    for k in range(5):
                        t = a + k*tau/5 + level*.584 + rng.uniform(-.23,.23)
                        lift = rng.uniform(-.048,.009) + level*.013
                        self.leaf(start,t,rng.uniform(.063,.102),lift, rng.uniform(.009,.029),
                                  rng.randint(1,3)+int(level==2),level==2)
                for k in range(3 if (i+j)%4 else 2):
                    direction = radial(a + (k-1)*1.48)
                    n = ((UP + reach*4.88).normalized() + direction*.766 +
                         UP*rng.uniform(-.42,.23)).normalized()
                    bud = (i*3 + j + k*7) % 8 == 0
                    stalk = crown + n*rng.uniform(.016,.038)
                    self.vine(crown,stalk,.0029,self.calyx)
                    self.blooms.append((stalk,n,i,bud))
        self.part('04 • Woody azalea stems and glossy foliage',True)

        colors = [self.paints(5, name, codes,.56,0,.207) for name,codes in (
            ('Coral','9e2446 d13259 ec4e6f f6677f ff888a'),
            ('Peony','ad2056 c32d6d e33782 f161a3 fa8fbe'),
            ('Shell pink','b04060 e76480 f98f9d fcb5c1 fcd1c5'))]
        nectar,style,anther = self.paints(5,'Anther','8b1940 fff4d2 e6aa46',.57,0,.204)
        for p,n,color,bud in self.blooms:
            shades = colors[color]
            radius = rng.uniform(.036,.047)
            u,v = frame(n)
            def axis(a):
                return u*cos(a) + v*sin(a)
            def local(a,x,y,z):
                return p + (axis(a)*x + axis(a+pi/2)*y + n*z)*radius
            phase = rng.uniform(0,tau)
            if bud:
                # Developing buds and the pointed sepal clasp.
                loop = [axis(phase+k*tau/6) for k in range(6)]
                w.loft(shades[1], [[p + n*h + a*r for a in loop]
                                   for h,r in ((0,.004),(.016,.009),(.032,.006),(.04,.001))],False)
                for k in range(3):
                    a = phase + k*tau/3
                    w.sheet(self.calyx, [p+axis(a-.69)*.005,p+axis(a+.69)*.005,
                                        p+n*.018+axis(a)*.009],axis(a))
                continue
            # The tube opens into joined flaring petals. A deeper-coloured
            # throat leads up to undulating lips with a very shallow cleft.
            base = w.ring([local(phase+(k-.5)*tau/5,.093,0,0) for k in range(5)])
            rim = w.ring([local(phase+(k-.5)*tau/5,.42,0,.63) for k in range(5)])
            w.bridge(shades[0],base,rim)
            w.face(shades[0],base)
            for k in range(5):
                a = phase + k*tau/5
                s = rng.uniform(.925,1.09)
                curl = rng.uniform(-.094,.078)
                outline = [local(a,x*s,y,z+curl*x) for x,y,z in (
                    (.571,-.36,.878),(.785,-.386,.927),(.973,-.25,.873),
                    (1.024,-.097,.803),(.968,.01,.793),(1,.169,.917),
                    (.863,.357,.952),(.558,.354,.896))]
                border = [rim[k], *w.ring(outline),rim[(k+1)%5]]
                mid, = w.ring([local(a,.625*s,0,.798+curl*.625)])
                mat = shades[rng.choice((2,2,3,3,4))]
                for j in range(len(border)):
                    w.face(shades[1] if j==0 else mat,[border[j-1],border[j],mid])
                # Freckles leading into the throat of the uppermost lobe.
                if k==1:
                    for _ in range(6):
                        x = rng.uniform(.43,.76)
                        y = rng.uniform(-.122,.122)
                        z = .546 + x*(.47+curl)
                        w.sheet(nectar,[local(a,x-.039,y,z-.016),local(a,x+.014,y-.031,z+.015),
                                        local(a,x+.028,y+.024,z+.01)],n)
            # Curved filaments with pollen at the tips.
            for k in range(4):
                a = phase + k*pi/2
                c = local(a,.086,0,.403)
                mid = local(a,.135,0,.866)
                end = local(a,rng.uniform(.154,.259),.046,rng.uniform(1.068,1.285))
                width = axis(a+pi/2)*.00066
                w.sheet(style,[c-width,c+width,mid+width,mid-width],axis(a))
                w.sheet(style,[mid-width,mid+width,end+width,end-width],axis(a))
                cap = w.ring([end+axis(a+j*tau/3)*.00225 for j in range(3)])
                tip, = w.ring([end+n*.003])
                for j in range(3):
                    w.face(anther,[cap[j-1],cap[j],tip])
        self.part('05 • Satsuki flowers and buds',True)


def build(group, spring):
    """Create either one-metre trough in the active Blender collection."""
    if bpy.context.collection != group:
        raise ValueError('Activate the planter collection first')
    garden = Garden(group, spring)
    garden.box()
    garden.grow()
