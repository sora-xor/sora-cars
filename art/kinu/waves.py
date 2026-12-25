"""Close sections of the original combed locks. Measurements in mm."""
from pathlib import Path
from math import pi, sin, exp
import runpy
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

salon=runpy.run_path(str(Path(__file__).resolve().parents[1]/'nagisa'/'combs.py'))
ease=salon['ease']


def blend(values,j,f):
    # Uniform cubic B-spline. Extrapolate the two end controls so the
    # first and last points meet the original parting and fringe.
    a,b=values[j],values[j+1]
    prev=values[j-1] if j else a*2-b
    nxt=values[j+2] if j+2<len(values) else b*2-a
    return (prev*((1-f)**3)+a*(4-6*f*f+3*f**3)+b*(1+3*f+3*f*f-3*f**3)+nxt*(f**3))/6


def sections(cut,fine,outer):
    mesh=salon['outer_locks'](cut) if outer else salon['sweep'](cut,fine)
    lanes=2 if fine else 3
    rows=[]
    for i in range(0,len(mesh.xyz),lanes):
        a,b=(Vector(mesh.xyz[k]) for k in (i,i+lanes-1))
        p=a.lerp(b,.5) if fine else Vector(mesh.xyz[i+1])
        u=(mesh.pattern[i][0]+mesh.pattern[i+lanes-1][0])*.5
        rows.append((p,a-p,b-p,u,Vector(mesh.colour[i+1])))
        if mesh.pattern[i][1]==0:
            yield list(zip(*reversed(rows)))
            rows=[]


def emergence(scalp,path):
    """Locate where a guide rises through the foundation. Only a few
    hairs emerge together. Broaden the wave gradually above that point."""
    previous=0
    for i in range(5):
        p=blend(path,i,0.)
        axis=Vector((p.x,max(0,p.y-1598)*1.24,p.z-10)).normalized()
        hit=scalp.ray_cast(p+axis*24,-axis,48)[0]
        if hit is None:
            break
        d=(p-hit).dot(axis)
        if d>0:
            return (i-d/(d-previous))/(len(path)-1)
        previous=d
    return .2


def taper(t,root,fine):
    # The central lock ends before the finer fan of independent hairs.
    # Pinch the two banks in towards the spine as the curl turns in.
    rise=ease((t-root+.042)/.264)
    fall=ease((1-t)/.354)
    if fine:
        return (.51+.21*rise)*(.21+.79*fall)
    return (.073+.927*rise)*(.083+.917*fall)


def sculpt(kit,cut):
    # Use two curved shoulders at the crest of each broad section.
    # Narrow the entire cross section to one point at either end.
    first=len(kit.points)
    face_start=len(kit.faces)
    mesh=salon['base'](cut)
    scalp=BVHTree.FromPolygons(mesh.xyz,mesh.faces)
    for fine,outer in [(False,False),(True,False),(False,True)]:
        for path,left,right,offset,ink in sections(cut,fine,outer):
            steps=len(path)-1
            # Curl the forward ends of the pageboy back into the
            # cheek-length bank. Roll the short crop under the
            # occipital ridge, leaving the ear open on both sides.
            x,y,z=path[-1]
            tuck=0
            if not fine and cut==2 and abs(x)>54 and y<1564 and z>65:
                tuck=z-64
            if not fine and cut==0 and y<1558 and z<0:
                tuck=6*ease(-z/19)
            if tuck:
                for i,point in enumerate(path):
                    point.z-=tuck*ease((i/steps-.52)/.48)
            root=emergence(scalp,path)
            # Where a curled section ends in a sideburn, narrow it
            # earlier and let the lighter free hairs carry the tip.
            end=path[-1]
            temple=exp(-((end.z-44)/22)**2-((end.y-1567)/21)**2)
            cheek=exp(-((end.z-59)/19)**2-((end.y-1530)/31)**2) if cut==2 else 0
            front=end.z>10
            divisions=(4 if fine else 3) if front else 2
            if outer:
                divisions=2
            count=steps*divisions
            lanes=(-1,1) if fine else (-1,-.375,0,.375,1)
            phase=offset[0]*69.7+cut*1.65
            for k in range(count+1):
                t=k/count
                # Group samples more closely around the turned end.
                t+=.41*t**3*(1-t)
                j=min(int(t*steps),steps-1)
                f=t*steps-j
                centre=blend(path,j,f)
                a,b=blend(left,j,f),blend(right,j,f)
                tone=blend(ink,j,f)
                # Round the wave as it turns through the forehead,
                # with shallower sides under the emerging fine hairs.
                tangent=blend(path,j,min(1,f+.035))-blend(path,j,max(0,f-.035))
                axis=(b-a).normalized()
                n=tangent.cross(axis).normalized()
                radial=Vector((centre.x,max(0,centre.y-1598)*1.24,centre.z-10)).normalized()
                if n.dot(radial)<0:n.negate()
                opening=ease((t-root+.037)/.235)
                n=n.lerp(radial,.26+.47*(1-opening)).normalized()
                # Let light slide over a rounded crest and down the tucked
                # edge. Drifting the division breaks up parallel bands.
                roll=sin(7.4*t+35*offset[0]+cut)
                scale=taper(t,root,fine)
                if not fine:
                    scale*=1-.67*temple*ease((t-.64)/.24)
                    scale*=1-.61*cheek*ease((t-.58)/.29)
                    # Thin the shoulders at different distances from
                    # the tip. The fine hairs continue beyond the
                    # broad section, breaking up the combed outline.
                    scale*=1-(.33+.14*sin(phase))*ease((t-.45)/.45)
                    # Let the fine strands carry more of the edge.
                    # Flatten a broad wave into unequal overlapping
                    # sections, softening the regular ribbon outline.
                    scale*=.92+.07*sin(phase+5.1*t)
                    # Fine ends sit on one shoulder of each heavier
                    # outer wave. Round the spine earlier at the tip
                    # to leave space between the crossing locks.
                    if outer:
                        scale*=1-.43*ease((t-.32)/.55)
                start=len(kit.points)
                end=k in (0,count)
                # The ridge twists along the length of a wave. One
                # shoulder picks up sky while the fold under the next
                # lock turns away. Carry the same roll into its normals.
                twist=.16*sin(8.9*t+phase)+.12*roll
                # The two shoulders turn at different rates. Catch a
                # narrow ribbon of window light, offset from the spine
                # and winding along it as the lock turns over.
                ripple=sin(13.1*t+1.87*phase)
                for lane in ((0,) if end else lanes):
                    edge=(a if lane<0 else b)*abs(lane)*scale
                    if lane:
                        edge=edge.normalized()*max(edge.length,.065 if fine else .174*abs(lane))
                    w=edge.dot(axis)
                    slope=.345*lane-.146*roll
                    if not fine:
                        side=1 if lane>0 else -1
                        roll_off=.237+.051*sin(phase+4.7*t+side)+.043*side*ripple
                        # The input guide is already creased. Replace
                        # its normal component with a rounded profile.
                        # Two ridges share one broad lock. Either one
                        # can emerge as the comb turns into the light.
                        groove=.089*(1+.65*sin(phase+4.4*t+side))
                        shoulder=groove*(1-abs(lane))
                        rise=abs(w)*(twist*side-roll_off*abs(lane)+shoulder)
                        edge+=n*(rise-edge.dot(n))
                        slope=2*roll_off*lane-twist+side*(groove-2*shoulder)
                    p=centre+edge
                    normal=(n+slope*axis).normalized()
                    kit.points.append(Vector((p.x,-p.z,p.y-1578))*.001)
                    kit.normals.append(Vector((normal.x,-normal.z,normal.y)))
                    shade=(.91 if fine else 1.-.29*abs(lane)**1.6+.11*lane*roll)*(.86+.14*sin(pi*t))
                    shade*=.79+.21*opening
                    if not fine:
                        shade*=.99+.16*sin(phase+lane*4.6+4.2*t)+.12*ripple*lane
                        shade*=.76 if lane==0 else 1+.11*sin(phase+lane*3.17)
                    kit.paint.extend([v*shade for v in tone]+[1.])
                    kit.finish.extend((cut,0.,2. if fine else 1.))
                    kit.uv.extend((offset[0]+.0035*w,t,float(lane)))
                if k:
                    for l in range(len(lanes)-1):
                        if k>1:
                            kit.faces.append((prev+l,start if end else start+l,prev+l+1))
                        if not end:
                            kit.faces.append((prev if k==1 else prev+l+1,start+l,start+l+1))
                prev=start
    # The combed sections remain editable in a separate collection.
    name=salon['CUTS'][cut]+' • wave'
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(kit.points[first:],[],[tuple(i-first for i in face) for face in kit.faces[face_start:]])
    assert not mesh.validate()
    mesh.update()
    mesh.polygons.foreach_set('use_smooth',[True]*len(mesh.polygons))
    mesh.materials.append(kit.objects[cut].data.materials[0])
    ob=bpy.data.objects.new(name,mesh)
    ob.location.x=(cut-2)*.29
    print(name,len(mesh.vertices),'vertices')
    return ob
