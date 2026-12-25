"""Named head shapes, in the same order as the game's speaker portraits."""
from pathlib import Path
import runpy

import numpy as np

HERE = Path(__file__).resolve().parent
atlas = HERE.parents[1] / 'public/assets/models/yakugara/sculpt.png'
base = runpy.run_path(str(HERE.parent / 'suhada/build.py'))
ramp = base['ramp']

# Each first row follows the Suhada cheek, jaw, chin, nose and mouth keys.
# Below it are independent vertical offsets (nose base, lip seam, chin),
# then taper below the mouth, upper cheek depth, and breadth at the temples.
# Positive vertical offsets shorten the face. All distances in millimetres.
roles = {
    # The third row controls the cheekbone, jaw angle, chin breadth,
    # flattening under the chin and the depth of the supraorbital ridge.
    # The fourth fits the two peaks of the upper lip, projection of
    # the lower cushions, resting corner lift, bias and lower lid pad.
    '01 Aki Soramoto':  ((-3.6, 2.3, -6.3, 0, -.7, -3.2,-3.5,-1.2,  .8, 1.6,  .6,   .48),
                         (5.2, 9.5, 15.1, 5.3, 1.9, -2.3), (1.6,-1.7, -.6,  .2,  .3),
                         (4.6, .57,  .52, .34,  .38,  .23, .66)),
    '02 Ren Sorai':     ((-3.6, 1.4, -5.9, 0, 1.3, -3.2,  1.1, 1.7, 3.4, 3.0,  .6, -1.38),
                         (2.2, 4.6,  7.3, 4.0, 1.1, -1.6), ( .5, -.3,-2.1,   0, 1.1),
                         (5.6, .28, -.31,-.11, -.23, -.31, .38)),
    '03 Mei Amaha':     ((-5.1, 2.0, -7.2, 0,  .1, -3.1, -2.5,  .2, 1.7,  .5, 1.2,  -.37),
                         (4.8, 8.7, 13.6, 5.6, 1.8, -3.5), (1.9, -.6,-1.9,  .1,  .4),
                         (4.3, .69,  .38, .71,  .19, -.16, .72)),
    '04 Daichi Kumono': (( -.7, 1.0,  -.9, 0, 2.2, -1.0,  1.6,  .9, 3.1, 3.0, 1.2,  1.24),
                         ( .6, 2.0,  3.1, 2.5,  .8,  -.5), ( .1, 3.6, 1.5, 1.2, 1.7),
                         (6.5, .21,  .17, .25,  .07,  .28, .58)),
    '05 Yui Utsugi':    ((-4.0, 1.7, -7.0, 0, 1.1, -3.2, -1.8,  .7, 2.3,  .7,  .8,  -.67),
                         (4.5, 8.1, 14.1, 5.9, 1.5, -2.7), (1.1,-1.6,-1.0,   0,  .7),
                         (4.9, .48,  .22, .02, -.33,  .15, .46)),
    '06 Jun Amano':     ((-5.8,  .5, -5.4, 0,  .5, -2.0,  2.2, 1.0, 1.9,  .8,  .7,   .37),
                         (1.6, 3.6,  3.9, 4.1, 1.1, -2.1), ( .7, 1.6,-1.4,  .3, 1.0),
                         (6.1, .18, -.16,-.34,  .51, -.49, .34)),
    '07 Rei Sorashiro': ((-3.4, 1.9, -6.8, 0, 1.1, -2.8,   .5, 1.4, 1.3,  .6, 1.0,  -.81),
                         (3.1, 6.0,  9.9, 4.9, 1.4, -1.7), ( .8,  .7,-1.6,   0,  .5),
                         (5.2, .61,  .41, .27,  .24,  .23, .41)),
    '08 Toru Amamiya':  ((-1.4, -.3,  -.4, 0, 3.3,  -.7,  4.9, 2.5, 1.3,-1.5,  .1,   .77),
                         (-1.0, -.5,-2.1, 2.6,  .2,   .9), ( .4, 4.4, 2.8, 1.8, 2.2),
                         (6.7, .14, -.37,-.44, 1.16, -.18, .27)),
}

# Distances along the profile, in mm. Seat the mouth and incisors as
# one unit, then shape the nasal dorsum and tip in front of them. The
# last three values move the cheek outline, jaw return and chin point.
# The first profile in the set has the softest, shortest lower face.
profiles = {
    '01 Aki Soramoto':   (8.9, 4.9, 3.1, 2.1, 1.7),
    '02 Ren Sorai':      (6.1, 3.7, 2.6, 1.8, 1.1),
    '03 Mei Amaha':      (8.1, 4.6, 2.5, 1.6, 2.2),
    '04 Daichi Kumono':  (5.8, 3.9, 1.8,  .8,  .4),
    '05 Yui Utsugi':     (8.3, 4.2, 3.7, 1.2, 2.0),
    '06 Jun Amano':      (5.4, 3.1, 2.4, 1.3, 1.2),
    '07 Rei Sorashiro':  (5.2, 4.3, 2.2, 1.8, 1.1),
    '08 Toru Amamiya':   (4.1, 2.7, 1.4,  .3,  .6),
}


def portrait(x, y, role):
    features, (nose, mouth, chin, taper, cheek, temple), profile, expression, contour = role
    projection, setback, hollow, return_width, point = contour
    span, bow, upper, lower, corner, bias, lid = expression
    zygoma, angle, chin_width, flat, brow = profile
    p = base['sculpt'](x, y, features)
    a = abs(x)
    side = np.tanh(x/9.)
    # Preserve the socket and lash contact. Move the mouth return and
    # philtrum with the lips, redistributing length above and below them.
    height = nose*ramp(8,44,y) + (mouth-nose)*ramp(44,68,y)
    height += (chin-mouth)*ramp(79,109,y)
    # Continue the lift around the underside. Releasing it at the front
    # of the chin draws a second point just behind the real one.
    p[...,1] += height * (1-ramp(120,140,y)) * (1-ramp(45,84,a))
    # The widest point of the jaw and the rounded point of the chin
    # are different landmarks. Continue the taper around the silhouette.
    p[...,0] -= taper*side*ramp(13,41,a)*ramp(60,100,y)*(1-ramp(99,130,y))*(1-ramp(55,80,a))
    p[...,0] += temple*side*ramp(48,68,a)*(1-ramp(72,89,a))*ramp(-29,0,y)*(1-ramp(25,58,y))
    # Anchor the profile beneath the orbit and above the neck. Carry
    # the jaw angle back towards the ear independently of the cheek.
    def pad(cx, cy, rx, ry):
        return np.exp(-((a-cx)/rx)**2-((y-cy)/ry)**2)
    # A little fullness behind the corner of the mouth carries the
    # plane of the cheek down into the jaw, without pinching the smile.
    jaw_mask = ramp(27,53,y)*(1-ramp(108,135,y))
    cheek_edge = hollow*pad(63,59,24,23)
    angle_edge = return_width*pad(46,84,17,20)
    tip_edge = point*pad(29,106,19,14)
    p[...,0] += jaw_mask*side*(angle_edge-cheek_edge-tip_edge)*(1-ramp(68,85,a))
    # Leave headroom for the lateral pad in the signed 8-step atlas.
    # Shorter chins already use most of the upward travel.
    lift = min(1., (15.8-chin)/2.45)
    p[...,1] += jaw_mask*lift*(.68*hollow*pad(53,81,20,26)+point*pad(30,104,16,15))
    p[...,2] -= .57*jaw_mask*hollow*pad(44,55,17,20)
    width = zygoma*pad(55,24,19,19)*ramp(6,18,y)
    width += angle*pad(53,82,18,19) + chin_width*pad(25,101,18,14)
    p[...,0] += side*width*(1-ramp(72,88,a))*ramp(2,10,y)*(1-ramp(112,137,y))
    p[...,1] -= flat*pad(23,106,15,12)*ramp(4,22,a)
    p[...,2] += brow*pad(27,-16,24,10)*ramp(-31,-22,y)*(1-ramp(-12,-6,y))
    p[...,2] += .35*zygoma*pad(42,26,18,16)*ramp(8,19,y)
    # Replace the common double fold under both eyes with the actor's
    # cheek plane. Zero displacement on the moving margin of the eye.
    under = np.exp(-((a-28)/18)**2)
    ridge = .68*under*np.exp(-((y-13)/4.6)**2)
    ridge -= .49*np.exp(-((a-25)/12)**2-((y-16)/3.2)**2)
    p[...,2] -= ridge*ramp(6,17,y)
    p[...,2] += cheek*np.exp(-((a-35)/21)**2-((y-16)/14)**2)*ramp(5,15,y)
    # Round the lower tarsal pad into the cheek. Stay off the mobile
    # eyelid and the globe. The outer corner climbs towards the temple.
    arc = y+.11*(a-30)+.009*(a-30)**2
    p[...,2] += lid*np.exp(-((a-31)/12)**2)*ramp(4,6.6,y)*(
        np.exp(-((arc-6.7)/2.65)**2)-.46*np.exp(-((arc-10.)/1.8)**2))
    # Keep both lip margins together. Carry the seam and recessed mouth
    # through the same bend. Shape the three upper and two lower volumes
    # on opposite sides of the seam without opening the resting lips.
    lobe = pad(span,71,3.1,7.)
    p[...,1] += bow*(lobe-.58*pad(0,71,3.1,7.))
    p[...,1] += (corner+bias*side)*pad(20,73,9.6,10.)
    p[...,2] += upper*pad(5,68,9,4.4)+lower*pad(6.8,77.7,8.6,3.7)
    p[...,2] += .57*bow*pad(.4,70.9,4,2.8)-.32*bow*pad(0,78,2.7,3.6)
    p[...,2] += .35*pad(16,73,4.9,4.7)-.31*pad(21.8,74,2.7,2.6)
    p[...,2] -= (.27+.28*lower)*pad(1.8,83.8,12,2.8)
    # Allow the tips of the nostrils to follow the narrower alar base.
    # Avoid a hard groove either side of the nose on shallow profiles.
    soft = np.clip(-features[5]/3.2,0.,1.)
    p[...,0] -= soft*side*1.2*np.exp(-((a-10)/9)**2-((y-31)/12)**2)
    p[...,2] += soft*.74*np.exp(-((a-17.6)/3.1)**2-((y-42)/7)**2)
    # Keep the root of the nose between the eyes and clear of Rei's
    # bridge. Projection peaks above the alar rim and rolls into the
    # philtrum. Fade out before the lip seal and the tooth samples.
    dorsum = .68*pad(1.8,35,10.6,13.6)+.32*pad(.2,29,9.,22.)
    p[...,2] += projection*dorsum*ramp(3,19,y)*(1-ramp(42,61,y))
    dental = ramp(41,66,y)*(1-.49*ramp(83,105,y))*(1-ramp(113,138,y))
    p[...,2] -= setback*dental*(1-ramp(17,48,a))
    return p


base['main']([(*role, profiles[name]) for name,role in roles.items()], list(roles), 'Yakugara', atlas, HERE, steps=8,
             deform=portrait, falloff=(157,216))
