"""Compare animated shaft centrelines against the packed, rigid fan motion."""
from pathlib import Path
from math import sin, cos
from mathutils import Vector
import bpy
import json

def check():
    study = json.loads((Path(__file__).resolve().parents[2]/'src/game/three/real/ubuge.generated.json').read_text())
    scene = bpy.context.scene
    start = scene.frame_current
    highest = 0
    tested = 0
    try:
        for frame in range(8,23):
            scene.frame_set(frame)
            deps = bpy.context.evaluated_depsgraph_get()
            for key,suffix,knots,count in [('lashes',' lashes',5,184),('fine',' fine',9,108)]:
                cursor = 0
                for tag in ['L Upper','L Lower','R Upper','R Lower']:
                    obj = scene.objects[tag+suffix].evaluated_get(deps)
                    lid = scene.objects[tag+' fold'].evaluated_get(deps)
                    t = lid.data.shape_keys.key_blocks['Close'].value
                    assert abs(obj.data.shape_keys.eval_time/160-t)<.00001
                    n = obj['guide_count']
                    assert len(obj.data.vertices)==n*knots*6
                    for i,row in enumerate(study[key][cursor:cursor+n]):
                        kind,_,_,dy,dz,roll,*pts = row
                        assert kind == (6 if 'Upper' in tag else 7)
                        angle = t*study['turn'][kind-6]
                        for j in range(knots):
                            k = i*knots*6+j*6
                            centre = sum((obj.data.vertices[m].co for m in range(k,k+6)), Vector())*(1e6/6)
                            x,y,z = pts[j*3:j*3+3]
                            h, d = y-pts[1],z-pts[2]
                            y = pts[1]+dy*t+h*cos(angle)+d*sin(angle)
                            z = pts[2]+dz*t+4*roll*t*(1-t)+d*cos(angle)-h*sin(angle)
                            error = (centre-Vector((x,-z,y))).length
                            highest=max(error,highest)
                            tested+=1
                    cursor += n
                assert cursor==len(study[key])==count
    finally:
        scene.frame_set(start)
    print(f'Checked {tested} shaft centres over 15 frames. Peak deviation {highest:.3f} micrometres.')
    assert highest<9

if __name__=='__main__':
    check()
