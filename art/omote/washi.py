"""The lettered halves meet along the side seams of a paper lantern."""
from math import atan2, pi

def half_wrap(p, side):
    # Never let a triangle straddle the seam. Blender X points to the
    # customer's left, while positive Y points out into the street.
    u=.5-atan2(p.x*side, max(0,p.y*side))/pi
    return max(0,min(1,u)), max(0,min(1,.5+p.z/.56))
