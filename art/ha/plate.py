"""A compact, self-contained Cycles botanical plate for the nine editable meshes."""
from math import pi, tau, sin, cos
from random import Random
from pathlib import Path
import bpy
from mathutils import Vector

HERE=Path(__file__).resolve().parent

# Linear RGB colours for the study. In the game each site and season
# chooses its own palette and multiplies it by the same Pigment layer.
COLOURS={
 'maple':((.24,.006,.009),(.86,.077,.013),(.86,.284,.025)),
 'plane':((.094,.132,.011),(.59,.402,.044),(.634,.533,.095)),
 'ginkgo':((.39,.224,.004),(.982,.681,.028),(.99,.802,.25)),
 'cherry':((.127,.036,.006),(.72,.158,.021),(.923,.372,.066)),
 'keyaki':((.036,.062,.004),(.26,.355,.025),(.486,.447,.045)),
 'oak':((.051,.094,.009),(.323,.392,.043),(.62,.474,.113)),
 'beech':((.037,.048,.005),(.43,.337,.044),(.802,.622,.181)),
 'sugi':((.004,.029,.012),(.039,.159,.039),(.104,.186,.037)),
 'pine':((.013,.029,.009),(.091,.157,.021),(.247,.232,.04))
}


def leaf_material(key):
    """Read the two editable attributes. Side veins follow the rib in
    material space, so a bent or folded lobe still catches raking light."""
    mat=bpy.data.materials.new('葉 • '+key)
    mat.use_nodes=True
    dark,light,pale=COLOURS[key]
    mat.diffuse_color=(*[.45*a+.55*b for a,b in zip(dark,light)],1.)
    nt=mat.node_tree
    nt.nodes.clear()
    row={}
    def feed(node,k,value):
        if isinstance(value,bpy.types.NodeSocket):
            nt.links.new(value,node.inputs[k])
        else:
            node.inputs[k].default_value=value
    def node(name,*inputs):
        ob=nt.nodes.new('ShaderNode'+name)
        for k,v in enumerate(inputs):
            if v is not None: feed(ob,k,v)
        return ob
    def math(op,*args):
        ob=node('Math')
        ob.operation=op
        for k,v in enumerate(args):
            feed(ob,k,v)
        return ob.outputs[0]
    mul=lambda a,b: math('MULTIPLY',a,b)
    add=lambda a,b: math('ADD',a,b)
    sub=lambda a,b: math('SUBTRACT',a,b)
    pos=lambda a: math('MAXIMUM',0.,a)
    mag=lambda a: math('ABSOLUTE',a)
    def mix(mode,f,a,b):
        ob=node('MixRGB',f,a,b)
        ob.blend_type=mode
        return ob.outputs[0]
    def colour(rgb):return (*rgb,1.)
    attr=node('Attribute')
    attr.attribute_name='Pigment'
    coords=node('UVMap')
    coords.uv_map='Veins'
    xy=node('SeparateXYZ',coords.outputs[0])
    u,v=xy.outputs[0],xy.outputs[1]
    x=mag(u)
    stem=math('LESS_THAN',v,0.)
    if key=='ginkgo':
        angle=math('DIVIDE',u,math('MAXIMUM',v,.025))
        line=mag(math('SINE',mul(96.,angle)))
        nerve=pos(sub(1.,mul(3.7,line)))
    elif key in ('sugi','pine'):
        nerve=pos(sub(1.,mul(x,250 if key=='pine' else 32)))
    else:
        tapered=math('DIVIDE',x,sub(.007 if key!='maple' else .0047,mul(.0036,v)))
        main=pos(sub(1.,tapered))
        # Alternating laterals curve toward the tip. Each of the five or
        # seven lobes has its own Y axis and its own diminishing branches.
        step=add(mul(.73,sub(1.,x)),mul(.31,v))
        offset=mul(.35,math('GREATER_THAN',u,0.))
        cycle=mul(8 if key!='maple' else 6,sub(v,mul(step,x)))
        phase=add(cycle,add(offset,mul(.17,math('SINE',mul(8.,v)))))
        side=pos(sub(1.,mul(12.,mag(math('SINE',mul(pi,phase))))))
        nerve=math('MAXIMUM',main,mul(.74,mul(side,pos(sub(1.,mul(3.,x))))))
    xyz=node('TexCoord').outputs[0]
    def noise(scale,detail):
        noise=node('TexNoise')
        feed(noise,'Vector',xyz)
        feed(noise,'Scale',scale)
        feed(noise,'Detail',detail)
        return noise.outputs['Fac']
    mottle=noise(4.8,6.)
    wax=noise(127.,2.)
    strength=add(mul(1.49,sub(mottle,.25)),mul(.226,v))
    flat=mix('MIX',strength,colour(dark),colour(light))
    base=mix('MULTIPLY',.94,flat,attr.outputs['Color'])
    shade=mix('MIX',mul(.64,nerve),base,colour(pale))
    shade=mix('MIX',mul(.8,stem),shade,colour((.214,.067,.012)))
    bump=node('Bump')
    feed(bump,'Strength',.39)
    feed(bump,'Distance',.0035)
    feed(bump,'Height',add(mul(.38,wax),nerve))
    principal=node('BsdfPrincipled')
    feed(principal,'Base Color',shade)
    feed(principal,'Roughness',add(.29,mul(.33,wax)))
    feed(principal,'Normal',bump.outputs[0])
    translucent=node('BsdfTranslucent',shade)
    mixed=node('MixShader',.173,principal.outputs[0],translucent.outputs[0])
    end=node('OutputMaterial',mixed.outputs[0])
    # Arrange by distance from the output so individual parameters can
    # be adjusted directly in the shader editor.
    depth={end:0}
    for _ in range(len(nt.nodes)):
        for link in nt.links:
            d=depth.get(link.to_node)
            if d is not None:
                depth[link.from_node]=max(depth.get(link.from_node,0),d+1)
    for ob in nt.nodes:
        d=depth.get(ob,0)
        ob.location=(1300-261*d,row.get(d,0))
        row[d]=ob.location.y-615
    return mat


def place(scene,leaves):
    """Lay each sample on paper with its own angle. The petiole base stays
    at the mesh origin. The attached needles link to the two source meshes."""
    index=[('ginkgo','Ginkgo',-.231),('keyaki','Zelkova',.174),('plane','Plane',-.089),
           ('cherry','Cherry',-.24),('maple','Maple',.061),('beech','Beech',.271),
           ('oak','Oak',.19),('sugi','Cedar',-.37),('pine','Pine',.265)]
    ink=bpy.data.collections.new('装丁 • Paper and captions')
    scene.collection.children.link(ink)
    sprig=bpy.data.collections.new('針葉 • Linked needles')
    scene.collection.children.link(sprig)
    lamps=bpy.data.collections.new('採光 • Cameras and lights')
    scene.collection.children.link(lamps)
    def create(group,material,tag,vertices,faces):
        data=bpy.data.meshes.new(tag)
        data.from_pydata(vertices,[],faces)
        data.materials.append(material)
        data.update()
        ob=bpy.data.objects.new(tag,data)
        group.objects.link(ob)
        return ob

    def plain(name,color):
        mat=bpy.data.materials.new(name)
        mat.diffuse_color=(*color,1.)
        mat.use_nodes=True
        node=mat.node_tree.nodes.get('Principled BSDF')
        node.inputs['Base Color'].default_value=mat.diffuse_color
        node.inputs['Roughness'].default_value=.81
        return mat

    canvas=plain('楮 • Warm paper',(.857,.814,.708))
    sumi=plain('墨 • Charcoal',(.019,.036,.029))
    ruby=plain('朱 • Seal',(.381,.043,.019))
    pencil=plain('線 • Hairlines',(.544,.482,.329))
    wood=plain('小枝 • Stem',(.163,.072,.024))
    def sheet(x,y,w,h,z,mat):
        vertices=[(x+w*a,y+h*b,z) for a,b in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]]
        return create(ink,mat,mat.name,vertices,[(0,1,2,3)])
    sheet(0,0,20,20,0,canvas)
    # Convert the letterforms to geometry. Opening the finished plate
    # neither depends on the font files nor loads external links.
    fontfile=Path('/System/Library/Fonts/ヒラギノ角ゴシック W5.ttc')
    if not fontfile.exists():
        fontfile=HERE.parents[1]/'public/assets/fonts/noto-sans-jp.ttf'
    jp=bpy.data.fonts.load(str(fontfile))
    def text(body,x,y,size,mat,align='CENTER'):
        letters=bpy.data.curves.new(body,'FONT')
        letters.body=body
        letters.font=jp
        letters.size=size
        letters.align_x=align
        letters.align_y='CENTER'
        ob=bpy.data.objects.new(body,letters)
        ink.objects.link(ob)
        ob.location=(x,y,.0013)
        ob.data.materials.append(mat)
        return ob
    text('街道の木々',-2.03,2.33,.186,sumi,'LEFT')
    text('S O R A   C A R S     /     昭 和 六 十 一 年',2.03,2.31,.068,ruby,'RIGHT')
    sheet(0,2.15,4.06,.007,.0006,sumi)
    sheet(0,-2.15,4.06,.007,.0006,sumi)
    for y in (.716,-.716):
        sheet(0,y,4.06,.0033,.0006,pencil)
    text('F O L I A G E     S T U D I E S',-2.03,-2.315,.067,sumi,'LEFT')
    text('J A P A N     /     1 9 8 6',2.03,-2.315,.067,ruby,'RIGHT')

    centers={}
    def axis(seedling,base,size,tilt,bend,angle):
        seedling.location=base
        seedling.scale=(size,size,size)
        seedling.rotation_euler=(tilt,bend,angle)
    for i,(name,label,angle) in enumerate(index):
        specimen=leaves[name]
        specimen.data.materials.append(leaf_material(name))
        x=1.403*(i%3-1)
        y=1.433*(1-i//3)
        centers[name]=(x,y+.085)
        text('%02d'%(i+1),x-.267,y-.534,.069,ruby)
        text(label,x+.045,y-.534,.094,sumi)
        if name not in ('pine','sugi'):
            scale=.941 if name=='ginkgo' else .976
            axis(specimen,(x+.52*sin(angle)*scale,y+.072-.5*cos(angle)*scale,0),scale,
                 .062 if name=='ginkgo' else .105,.103*cos(i*4),angle)
            bpy.context.view_layer.update()
            specimen.location.z=.004-min((specimen.matrix_world@v.co).z for v in specimen.data.vertices)
            continue
        dice=Random(i*17)
        sugi=name=='sugi'
        origin=Vector((x+.43*sin(angle),y-.437,.045))
        def point(t):
            return origin+Vector((-sin(angle)*t+.037*sin(t*5),t*cos(angle),.024*sin(t*3)))
        verts,faces=[],[]
        for m in range(13):
            ctr=point(.062*m)
            r=.017-.00085*m
            for k in range(8):
                q=k*tau/8
                verts.append(tuple(ctr+Vector((r*cos(q),0,-r*sin(q)))))
                if m:
                    a=(m-1)*8+k;b=(m-1)*8+(k+1)%8
                    faces.append((a,b,b+8,a+8))
        wood_ob=create(sprig,wood,label+' • twig',verts,faces)
        wood_ob.data.shade_smooth()
        count=62 if sugi else 24
        for j in range(count):
            needle=specimen
            if j:
                needle=bpy.data.objects.new(label+' • %02d'%j,specimen.data)
                sprig.objects.link(needle)
            t=.084+.65*(j/count) if sugi else .103+.62*((j//2)/(count//2))
            spread=(1.07-.34*t) if sugi else .53
            yaw=angle+(spread+dice.uniform(-.14,.11))*(-1 if (j if sugi else j//2)%2 else 1)
            if not sugi and j%2:yaw+=.177
            size=(.28 if sugi else .53)*(1-.42*t*t)*dice.uniform(.8,1.13)
            pitch=dice.uniform(-.17,.36) if sugi else dice.uniform(-.08,.15)
            axis(needle,point(t),size,pitch,dice.uniform(-.65,.66),yaw)

    bpy.context.view_layer.update()
    deps=bpy.context.evaluated_depsgraph_get()
    for lettering in [obj for obj in ink.objects if obj.type=='FONT']:
        data=bpy.data.meshes.new_from_object(lettering.evaluated_get(deps))
        # Font em dimensions vary between platforms. Measure the visible
        # outlines to set the height and fit longer names beside their number.
        width,height,_=lettering.dimensions
        limit=1.75 if abs(lettering.location.y)>2.2 else .414
        scale=min(.835*lettering.data.size/height,limit/width)
        for point in data.vertices:
            point.co*=scale
        data.update()
        body=bpy.data.objects.new(lettering.name,data)
        ink.objects.link(body)
        body.location=lettering.location
        bpy.data.objects.remove(lettering,do_unlink=True)
    bpy.data.orphans_purge(do_recursive=True)
    lighting(scene,lamps,centers)


def lighting(scene,group,centers):
    def mount(data,eye,focus):
        ob=bpy.data.objects.new(data.name,data)
        group.objects.link(ob)
        ob.location=eye
        ob.rotation_euler=(Vector(focus)-ob.location).to_track_quat('-Z','Y').to_euler()
        return ob
    cam=mount(bpy.data.cameras.new('00 • Nine specimens'),(0,0,7),(0,0,0))
    cam.data.type='ORTHO'
    cam.data.ortho_scale=5.115
    scene.camera=cam
    marker=scene.timeline_markers.new('All',frame=1)
    marker.camera=cam
    for i,(k,(x,y)) in enumerate(centers.items(),2):
        camera=bpy.data.cameras.new('%02d • %s'%(i-1,k.capitalize()))
        camera.lens=79
        camera.clip_start=.015
        focus=Vector((x,y+.037,.103))
        eye=focus+Vector((-.49,-.817,1.97))
        ob=mount(camera,tuple(eye),tuple(focus))
        camera.dof.use_dof=True
        camera.dof.focus_distance=(eye-focus).length
        camera.dof.aperture_fstop=3.4
        marker=scene.timeline_markers.new(k.capitalize(),frame=i)
        marker.camera=ob
    scene.frame_end=len(centers)+1
    scene.frame_set(1)
    for label,eye,intensity,tint,radius in [
        ('Window',(-3.7,4.1,6.7),750,(1,.938,.803),3.55),
        ('Sky',(3.76,-1.72,5.41),230,(.773,.906,1),4.63)]:
        data=bpy.data.lights.new(label,'AREA')
        data.shape='DISK'
        data.size=radius
        data.color=tint
        data.energy=intensity
        mount(data,eye,(0,0,.11))
    scene.world=bpy.data.worlds.new('Open sky')
    scene.world.color=(.28,.31,.37)
    scene.render.engine='CYCLES'
    scene.render.resolution_x,scene.render.resolution_y=1920,2160
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG'
    scene.cycles.samples=24
    scene.cycles.max_bounces=4
    scene.cycles.use_denoising=True
    scene.view_settings.view_transform='AgX'
    scene.view_settings.exposure=-.05
    scene.render.filepath='//../../output/realism/thirtythird/ha/Plate.png'
    if bpy.context.screen:
        for area in bpy.context.screen.areas:
            if area.type=='VIEW_3D':
                view=area.spaces.active
                view.shading.color_type='MATERIAL'
                view.region_3d.view_perspective='CAMERA'
                view.region_3d.view_camera_zoom=11
                view.overlay.show_overlays=False
