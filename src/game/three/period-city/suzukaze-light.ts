// The sign of the cut byte stays available to the cedar under the
// display. Its magnitude identifies the fitting across the entire draw.
export const CASK = 16, CLOTH = 28, PARASOLS = 40;

// Work in the unscaled metres of the joiner's model. Coverage is
// measured on the mesh, before wrapping the angle at the back of the
// cask. The ropes, straw and dye share the same cylindrical coordinates.
export const SUZUKAZE_SURFACE = /* glsl */ `
  if (vHouse.z == ${CASK}. && vHull.y > .335 && vFinish.y > .77) {
    float u = dot(vHull.xz,vHull.xz) < .0001 ? .0 : atan(vHull.x,-vHull.z) * .28;
    float h = vHull.y;
    float hoop = min(abs(abs(h-.5945)-.2385),abs(abs(h-.5965)-.1915));
    float binding = 1. - smoothstep(.013,.025,hoop);
    float shade = 1. - smoothstep(.012,.041,hoop);
    float rope = float(vFinish.x > .011 && vFinish.x < .0126);
    float radial = saturate(-vHull.z/.28);
    float stalk = u*206. + .12*sin(h*64.+u*17.) + .32*sin(h*16.-u*42.);
    float rib = sin(6.2831853*stalk);
    float split = salt(vec2(floor(stalk),vHouse.x)) - .5;
    float fibre = salt(floor(vec2(stalk*2.,h*44.))) - .5;
    float line = 1. - smoothstep(.0012,.0045,span);
    float bundle = 1. - smoothstep(.004,.021,span);
    float mat = .5 + .5*cos(stalk*.713 + .51*sin(77.*u));
    // Lashings twist around the hoops and down the vertical stays.
    float cords = mix(h-.56*u,u+.63*h,binding);
    float twist = sin(486.*cords + 1.13*sin(112.*cords));
    float twine = cos(h*334. + .76*sin(97.*u));
    float weave = mix(.46*split + .18*rib + .13*fibre, .32*twist + .14*rib,rope);
    float contact = mix(1. - .49*shade, .74 + .26*binding,rope);
    float edge = smoothstep(.333,.418,h) * (1. - smoothstep(.779,.87,h));
    float value = (.55 + .35 * radial) * (.73 + .27*edge) * contact;
    value *= 1. + line*weave + bundle*(.13*twine+.22*(mat-.5)+.18*twist*rope);
    diffuseColor.rgb *= vec3(.83,.738,.61) * value;
    roughnessFactor = clamp(.86 - line*weave*.22,.57,1.);
  } else if (vHouse.z == ${CLOTH}. && vFinish.y > .75) {
    // Pleats fall from the knots, across both the resist and the dye.
    float x = vHull.x, h = -vHull.y;
    float v = h-.116*(1.-x*x);
    float crease = sin(23.*x + 1.6*v + .73*sin(6.2*x));
    float slope = .7*crease + .3*sin(41.*x - 2.4*v);
    float warp = salt(floor(vec2(369.*x,88.*v))) - .5;
    float weft = salt(floor(vec2(74.*x,416.*v))) - .5;
    float linen = 1. - smoothstep(.001,.005,span);
    float folds = .68 + .22*smoothstep(.0,.21,v) + (.13+.28*x*x)*slope;
    diffuseColor.rgb *= folds * (1. + .28 * (warp+weft)*linen);
  } else if (vHouse.z == ${PARASOLS}.) {
    if (vFinish.y < .3 && vFinish.x < .2) {
      // Ash pooled in the grooves left by the potter's thumb.
      float thrown = sin(251.*vHull.y + .72*sin(49.*vHull.x));
      float speck = salt(floor(section*358.));
      float pits = smoothstep(.92,1.,speck) * (1.-smoothstep(.001,.006,span));
      diffuseColor.rgb *= (.52+.48*smoothstep(.0,.19,vHull.y)) *
        (1. + .115*thrown*distanceMask - .59*pits);
      roughnessFactor = clamp(roughnessFactor + .067*thrown*distanceMask + .35*pits,.14,.68);
    } else if (vFinish.z > .12 && vFinish.y > .5) {
      float oil = salt(floor(section*vec2(424.,93.))) - .5;
      float hem = .60 + .36*smoothstep(.43,.78,vHull.y);
      diffuseColor.rgb *= hem * (1. + oil*.24*(1.-smoothstep(.001,.006,span)));
    }
  }
`;
