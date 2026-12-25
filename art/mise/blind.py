"""Two runs of aluminium slats at different heights inside a bronze sash."""
from pathlib import Path
import runpy

Workshop = runpy.run_path(str(Path(__file__).parent.parent / 'roads/coachworks.py'))['Workshop']
h = Workshop('事務所')
bronze = h.paint('Anodised track', '6a6050', .39, .57)
edge = h.paint('Rubbed bronze', 'b4a691', .32, .57)
gasket = h.paint('Pile seal', '252425', .74, .05)
ivory = h.paint('Curved aluminium', 'cbc7ae', .42, .26, .14)
binding = h.paint('Woven ladder', '918e79', .74, .02)
cord = h.paint('Dacron cord', 'e3dcca', .73, .01)
pull = h.paint('Wooden pull', '633922', .52, .04)

for x in (-.883, 0, .883):
    h.box(bronze, x, .052, .75, .034, .09, 1.5)
    h.box(edge, x-.009, .099, .75, .007, .01, 1.5)
for z in (.019, 1.481):
    h.box(bronze, 0, .052, z, 1.79, .09, .038)
    h.box(edge, 0, .101, z, 1.79, .014, .009)
for side in (-1, 1):
    h.box(gasket, side*.024, .077, .75, .012, .012, 1.42)
    h.box(gasket, side*.858, .077, .75, .012, .012, 1.42)
h.box(bronze, 0, .106, .711, .073, .023, .071)
h.bar(edge, (-.011,.116,.709), (.053,.12,.773), .019, .014)
h.finish('01 • Bronze channels, seals and crescent lock')

for side, n in ((-1, 16), (1, 7)):
    centre = side * .441
    h.box(ivory, centre, .045, 1.434, .82, .064, .05)
    for i in range(n):
        # Fold the leading lip. Narrow highlights break up the long slats.
        z = 1.398 - i*.045
        profile = [(.017,.011), (.038,-.003), (.069,-.011), (.068,-.007), (.04,.002), (.018,.014)]
        h.loft(ivory, [[(x,y,z+dz) for y,dz in profile] for x in (centre-.408,centre+.408)])
    stop = 1.398 - n*.045 + .016
    h.box(ivory, centre, .045, stop, .82, .051, .025)
    for dx in (-.278, .278):
        h.box(binding, centre+dx, .072, (1.41+stop)/2, .017, .004, 1.41-stop)
    x = centre + side*.348
    h.tube(cord, [(x,.08,1.423),(x+.006,.083,.68),(x-.017,.088,.55),(x-.039,.079,1.426)],.0035,4)
    h.rod(pull, (x-.017,.088,.514), (x-.017,.088,.567), .013, 6)
    h.finish('02 • Long blind' if side<0 else '03 • Short blind')
