"""Eyebrow guides for the sixteen street portraits, in atlas order."""

from random import Random
from math import sin


# Count per side, half depth and two independent guides in portrait pixels.
# Each guide gives the inner and outer limits, then heights above the fitted
# eye line at 14, 24, 34, 44, 54 and 64 px from the bridge, moving outwards.
# Negative X first. Continue arches hidden by a fringe from the visible hairs.
ARCHES = (
    (106, 4.5, (12, 60, 13.4, 16.1, 17.5, 18.0, 17.6, 13.0),
               (13, 61, 13.1, 15.8, 17.4, 18.6, 17.2, 13.9)),
    (100, 4.2, (14, 60, 14.9, 17.8, 18.8, 19.1, 17.6, 13.7),
               (12, 60, 14.2, 17.2, 18.6, 18.0, 17.4, 13.0)),
    (110, 4.7, (11, 59, 12.5, 13.6, 14.4, 14.9, 15.1, 11.8),
               (13, 61, 12.5, 13.6, 14.5, 14.8, 14.6, 11.6)),
    (101, 4.3, (14, 61, 15.8, 18.8, 19.5, 19.2, 17.9, 14.6),
               (13, 60, 15.5, 18.2, 18.8, 18.3, 17.9, 13.6)),
    (104, 4.3, (11, 63, 13.7, 17.1, 17.9, 18.1, 17.6, 14.5),
               (12, 64, 13.4, 16.2, 17.4, 16.7, 16.6, 13.6)),
    ( 99, 4.4, (13, 64, 18.4, 21.9, 23.2, 22.8, 21.6, 15.1),
               (15, 64, 17.7, 21.6, 22.1, 21.8, 20.1, 17.0)),
    ( 86, 4.9, (16, 62, 20.1, 24.1, 26.1, 26.8, 26.2, 20.2),
               (15, 63, 19.3, 23.8, 24.5, 25.0, 24.8, 19.6)),
    ( 77, 4.5, (15, 57, 20.6, 24.2, 23.1, 20.2, 16.7, 13.2),
               (14, 56, 20.1, 23.3, 21.7, 19.0, 15.9, 12.8)),
    ( 91, 3.6, (14, 63, 15.5, 18.4, 19.7, 20.1, 18.1, 12.5),
               (14, 64, 15.7, 19.2, 20.4, 20.5, 19.5, 14.7)),
    ( 92, 3.7, (13, 63, 15.1, 18.6, 19.6, 19.9, 19.0, 14.2),
               (13, 62, 16.1, 19.5, 20.5, 21.0, 19.2, 14.4)),
    ( 90, 3.7, (15, 64, 17.3, 20.9, 22.1, 22.3, 21.5, 16.0),
               (14, 63, 17.9, 20.8, 21.8, 22.2, 20.6, 15.3)),
    ( 82, 3.4, (16, 61, 14.9, 17.6, 19.4, 19.5, 18.3, 13.6),
               (14, 60, 15.6, 19.1, 20.6, 20.9, 19.1, 13.1)),
    ( 93, 3.6, (13, 61, 17.1, 19.8, 21.0, 22.2, 19.6, 14.1),
               (12, 59, 16.8, 19.8, 21.1, 21.9, 19.2, 14.9)),
    ( 83, 3.3, (16, 61, 15.9, 19.6, 21.2, 22.6, 21.3, 15.8),
               (14, 59, 16.3, 19.8, 20.5, 21.8, 19.1, 14.4)),
    ( 75, 3.3, (17, 60, 18.7, 21.4, 24.2, 26.8, 23.7, 17.5),
               (16, 58, 18.0, 21.0, 23.0, 25.4, 21.8, 16.8)),
    ( 73, 3.7, (18, 62, 19.0, 22.0, 23.6, 25.1, 24.1, 17.4),
               (17, 59, 18.6, 22.6, 23.7, 26.7, 21.1, 16.2)),
)


def _arch(x, heights):
    """Cubic through the six measurements with one-sided end tangents."""
    u = (x - 14) / 10
    i = min(4, max(0, int(u)))
    t = u - i
    a, b = heights[i:i+2]
    m = (b - heights[i-1]) / 2 if i else b - a
    n = (heights[i+2] - a) / 2 if i < 4 else b - a
    return a + (b-a)*t*t*(3-2*t) + t*(1-t)*(m*(1-t)-n*t)


def brows(index):
    """Yield a seven-point root-to-tip path in Hitomi mm, full width and tone."""
    count, depth, left, right = ARCHES[index]
    rng = Random(1986 + index)
    for side, (inner, outer, *heights) in ((-1, left), (1, right)):
        for j in range(count):
            # Stagger follicles along the arch. The medial hairs grow almost
            # vertically. Upper and lower hairs overlap towards the temple.
            t = (j + rng.random()) / count
            s = t * (.84 + .10*t)
            head = max(0, 1-s/.30)**2
            tail = max(0, (s-.48)/.52)**1.6
            # The middle third grows in overlapping fans. The lower
            # fibres rise through the shorter hairs of the top row.
            fan = sin(29.7*s+.82*index+.91*side)
            x = inner + (s+.013*fan)*(outer-inner)
            run = min(outer-x, rng.uniform(3.6, 7.2)*(1-.71*head))
            band = depth * (1-.25*head-.65*tail)
            root = rng.uniform(-1, 1)*(1-.44*head) - .44*head
            tip = root*rng.uniform(.28, .79) + rng.uniform(-.31, .31)
            tip += (1-head)*(.19*fan-.34*root)
            tip += head*(.87-tip)
            bend = rng.uniform(.05, .26)+.15*head-.21*root+.11*fan
            path = []
            for u in (0., 1/6, 2/6, .5, 4/6, 5/6, 1.):
                px = x + run*u*(1-.62*head*(1-u))
                across = root + u*(tip-root) + 4*u*(1-u)*bend
                py = _arch(px, heights) + band*across
                # Inverse of fitPortrait above the eyes, with Y up.
                path.append((side*px/1.10, 1578 + py/1.02))
            width = rng.uniform(.101, .188) * (1-.22*tail)
            tone = rng.uniform(.65, 1.30) + .10*tail
            yield path, width, tone
