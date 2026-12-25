"""Fluorescent awning light with end caps, hangers and a folded reflector."""
from pathlib import Path
import runpy
Workshop=runpy.run_path(str(Path(__file__).parent.parent/'roads'/'coachworks.py'))['Workshop']
h=Workshop('庇灯')
shell=h.paint('Cream enamel','bdb99f',.42,.28,.11)
metal=h.paint('Bracket','584f44',.38,.58)
tube=h.paint('Daylight phosphor','ffecc6',.29,.01,2.19)
rubber=h.paint('Cord','12171d',.55,.03)
h.box(shell,0,0,.04,1.266,.126,.063,.018)
for side in (-1,1):
    h.box(metal,side*.408,0,.083,.032,.061,.076)
    h.box(shell,side*.602,0,-.008,.056,.091,.088,.023)
    h.bar(shell,(-.61,side*.063,.04),(.61,side*.063,.04),.019,.077)
h.rod(tube,(-.57,0,-.024),(.57,0,-.024),.021,9)
h.tube(rubber,[(-.39,0,.071),(-.38,.074,.035),(-.305,.111,.01),(-.262,.077,.041),(-.24,0,.091)],.005,5)
h.finish('01 • Fluorescent and flex')
