// Half face in Hitomi millimetres from the eye line. Each oval has
// compact support so the blink, mouth opening and hairline stay put.
// A positive lean turns the lower end out towards the ear.
type Oval = [x: number, y: number, rx: number, ry: number, lean?: number];
export const portraitForms = {
  brow: [31, 18, 26, 10],
  socket: [31, 11.25, 22, 4],
  hood: [42, 13.4, 12.5, 4.8, -.25],
  tearTrough: [27, -12, 17, 6, .54],
  outerCrease: [57, -5, 7.25, 3.2],
  lowerLid: [51, -12, 12, 5],
  eyeBag: [36, -11.7, 14, 4.8, .35],
  temple: [59, 1, 9, 14, -.12],
  root: [0, 4, 13.8, 15],
  bridge: [0, -19, 14, 28],
  tip: [0, -32, 15, 14],
  wing: [13, -38, 8, 9, .16],
  alarFold: [18.8, -37.5, 4.8, 8.6, .31],
  cheekbone: [42, -31.5, 31, 24],
  cheek: [36, -47, 19, 20, .26],
  fold: [24, -53, 6.4, 13, .42],
  hollow: [51, -58, 17, 26, .18],
  jowl: [40, -70, 13, 22, -.18],
  jaw: [45, -75, 16, 20, -.36],
  upperLip: [0, -62.7, 21, 4.1],
  lowerLip: [0, -73.6, 20, 4.3],
  philtrum: [5.4, -55.6, 4.3, 7.4, .1],
  chinFold: [7, -82, 15, 4.9],
  chin: [0, -97, 33, 21],
} satisfies Record<string, Oval>;

function oval([x, y, rx, ry, lean = 0]: Oval) {
  return `faceOval(p - vec2(${x}, ${y}), vec2(${rx}, ${ry}), ${lean.toFixed(2)})`;
}

const f = portraitForms;

export const PORTRAIT_RELIEF = /* glsl */ `
  // Height and both partial derivatives of a smooth elliptical bulge.
  // The derivatives let a passing street lamp pick up the new profile.
  vec3 faceOval(vec2 d, vec2 radius, float lean) {
    vec2 q = vec2(d.x + lean * d.y, d.y) / radius;
    float t = max(0., 1. - dot(q, q));
    vec2 slope = -4. * t * q / radius;
    return vec3(t * t, slope.x, slope.y + lean * slope.x);
  }

  vec3 portraitRelief(vec2 p, vec4 shape, float age, float smile, float asymmetry) {
    // Independent brow and bridge projections. Leave the margin of
    // the moving eyelid free between the upper socket and tear trough.
    // Limit brow travel below the sloping hem of the hachimaki.
    vec3 relief = (1.05 * shape.x) * ${oval(f.brow)}
        - (.41 + .19 * shape.x) * ${oval(f.socket)}
        + (.59 * shape.y + .73 * age + .31 * asymmetry) * ${oval(f.hood)}
        - (.18 + .64 * age + .22 * smile) * ${oval(f.tearTrough)}
        + (.84 * age + .34 * shape.w) * ${oval(f.eyeBag)}
        - (.93 * age + .54 * shape.x) * ${oval(f.temple)};
    // The rising cheek bunches just below the outer canthus. Let
    // the short crease relax with the smile after the jaw closes.
    relief += smile * (.94 * ${oval(f.lowerLid)}
        - (.27 + .17 * age) * ${oval(f.outerCrease)});
    // The depth where the bridge meets the brows varies separately
    // from tip projection. The wings can flare unevenly in a smile.
    relief += (2.26 * shape.x - .97 * shape.w - .6) * ${oval(f.root)}
        + (2.41 * shape.y - .52) * ${oval(f.bridge)}
        + (1.64 * shape.y + .76 * shape.x - .23) * ${oval(f.tip)}
        + (.44 - 1.1 * shape.x + .38 * smile + .42 * asymmetry) * ${oval(f.wing)}
        - (.31 + .48 * age + .48 * shape.w + .37 * smile) * ${oval(f.alarFold)};

    // A cheek rises over the cheekbone during a call, compressing
    // the fold which runs down and out from the wing of the nose.
    // Share the swell over a wider area, below the socket. A
    // narrow cheekbone otherwise comes to a peak in side light.
    float fullness = 2.42 * shape.z + .55 * asymmetry;
    relief += (.48 + fullness + 1.64 * smile) * ${oval(f.cheekbone)}
        + (.48 + .72 * fullness + 1.72 * smile) * ${oval(f.cheek)}
        - (.22 + .79 * age + .95 * smile) * ${oval(f.fold)}
        + (1.18 + 2.56 * shape.z - 1.71 * age) * ${oval(f.hollow)}
        + (1.74 * age + .92 * shape.x) * ${oval(f.jowl)}
        + (1.19 * shape.z - 2.37 * shape.w + .71 * asymmetry) * ${oval(f.jaw)}
        + (2.64 * shape.w + .68 * shape.y) * ${oval(f.chin)};
    // Two small rolls leave the seam and the cheering mouth vault
    // fixed. As the lips stretch, take volume out of both rolls.
    // The ridges supporting the upper lip and the break below
    // the lower one catch side light independently of lip volume.
    relief += (.71 * shape.z - .48 * shape.y - .36 * age - .37 * smile) * ${oval(f.upperLip)}
        + (.81 * shape.w + .63 * shape.z - .31 * age - .54 * smile) * ${oval(f.lowerLip)}
        + (.32 + .51 * shape.x - .37 * age + .22 * asymmetry) * ${oval(f.philtrum)}
        - (.56 + .63 * shape.y + .24 * smile) * ${oval(f.chinFold)};
    return relief;
  }
`;

// Adjust the lower face in three dimensions as one continuous surface.
// The mouth stays closed on the ordinary cast. Stop short of the eye
// assembly, the fitted ear and the join under the chin.
export const STREET_PROPORTIONS = /* glsl */ `
        float breadth = abs(position.x);
        float lowerFace = front * (1. - smoothstep(1.552,1.568,position.y));
        float midline = 1. - smoothstep(.038,.058,breadth);
        float lips = lowerFace * midline * (1. - smoothstep(.007,.031,abs(position.y - 1.51)));
        float jaw = lowerFace * smoothstep(.014,.044,breadth)
            * (1. - smoothstep(1.486,1.541,position.y));
        float malar = lowerFace * smoothstep(.019,.046,breadth)
            * (1. - smoothstep(.005,.033,abs(position.y - 1.541)));
        // Keep the pitch of the lip seam independent of its width.
        // A fuller cheek can sit above a narrower lower jaw.
        posed.x += position.x * (.109 * shape.x * lips + .098 * shape.y * jaw
            + .057 * shape.z * malar);
        posed.y += lips * (.0033 * shape.y + .054 * position.x * shape.z)
            + malar * (.0026 * shape.w - .0021 * age);
        posed.z += .0024 * shape.w * lips + .0012 * shape.z * malar;
        // Vary nasal length without dragging the inner eye corner.
        float bridge = lowerFace * (1. - smoothstep(.009,.022,breadth))
            * (1. - smoothstep(.004,.021,abs(position.y - 1.543)));
        // Tip rotation is independent of the width of the wings.
        // The insert remains together as the nostrils turn with it.
        float tip = bridge * smoothstep(.114,.132,position.z);
        posed.y += .0028 * bridge * shape.x + .0025 * tip * (shape.z - .46 * age);
        posed.x += position.x * (.128 * bridge * shape.w + .078 * tip * shape.y);
        // Vary the breadth of the chin pad separately from the jaw.
        // Pull the lower cheek gently towards the ear on a narrow chin.
        float pad = lowerFace * (1. - smoothstep(.016,.037,breadth))
            * (1. - smoothstep(.008,.024,abs(position.y - 1.482)));
        posed.x += position.x * pad * (.12 * shape.w - .052);
        posed.z += pad * (.0017 * shape.x - .0014 * age);
`;

// Ordinary passers-by hold the lips closed. Let a change of attention
// reach the brows a little before the corners of the mouth. The pause
// on both ends allows the next glance to have a different intensity.
export const STREET_EXPRESSION = /* glsl */ `
      float cycle = flagClock * (.165 + .08 * hat) + bearing;
      float phase = fract(cycle);
      float interest = fract(.618034 * floor(cycle) + casting);
      float notice = smoothstep(.087,.18,phase) * (1. - smoothstep(.24,.41,phase));
      float ease = smoothstep(.15,.34,phase) * (1. - smoothstep(.52,.86,phase));
      float warmth = .47 * bearing - .08 + ease * (.57 * interest - .095);
      float press = smoothstep(.24,.33,phase) * (1. - smoothstep(.38,.68,phase)) * (1. - interest);
      // A short fixation leads the brow. Return in two steps, with a
      // smaller correction before the person looks ahead again.
      float glanceOut = smoothstep(.064,.082,phase) - smoothstep(.36,.38,phase);
      float settleEye = smoothstep(.38,.40,phase) - smoothstep(.53,.56,phase);
      streetLookX = (glanceOut + .29 * settleEye) * (4.9 * interest - 2.45);
      streetLookY = 1.14 * (hat-.5) - (.35 + .57*casting) * glanceOut;
      cheekRaise = max(0.,warmth);
      // The eye opens as the brow goes up, then the cheek catches
      // up underneath it. Carry the same opening into the wet surface
      // and every lash. A fully closed blink has no travel left.
      float focus = notice * (.43 + .57 * interest);
      // A short partial squint settles the gaze after the return
      // movement. Let the lids lead the release of the cheeks.
      float settle = smoothstep(.38,.43,phase) - smoothstep(.43,.55,phase);
      float narrow = (1. - lidClose) * max(-lidClose,.173 * cheekRaise
          + .024 - .087 * focus + .065 * hat + .094 * press + .116 * settle);
      posed.y += narrow * pattern.z;
      lidClose += narrow;
      if (reliefSurface) {
        float x = abs(position.x);
        float side = sign(position.x) * build;
        float front = smoothstep(.056,.092,position.z);
        float arch = smoothstep(1.5855,1.593,position.y) * (1. - smoothstep(1.598,1.611,position.y))
            * smoothstep(.004,.019,x) * (1. - smoothstep(.042,.064,x));
        float inner = 1. - smoothstep(.016,.046,x);
        float attention = notice * interest;
        posed.y += front * arch * (.0031 * side + .0039 * (casting-.5) * (1.-2.*inner)
            + (.0032 + .0017 * side + .0015 * inner) * attention - .0017 * inner * press);
        posed.x -= .0014 * sign(position.x) * front * arch * inner * (.62 * attention - warmth);
        float pad = smoothstep(.017,.04,x) * (1. - smoothstep(.041,.063,x))
            * (1. - smoothstep(.003,.024,abs(position.y - 1.545)));
        posed.y += front * pad * .0067 * cheekRaise;
        // Bunch the cheek just below the lower lid and crease it
        // against the nose, keeping the moving eyelid seat clear.
        float cushion = front * smoothstep(.012,.028,x) * (1. - smoothstep(.04,.054,x))
            * (1. - smoothstep(.001,.008,abs(position.y - 1.561)));
        posed.z += .0031 * cushion * (cheekRaise + .24 * settle);
        posed.y += .0028 * cushion * cheekRaise;
        // Lift the wing slightly with the cheek. A mild deviation from
        // the centreline carries through the bridge into the soft tip.
        float nose = front * (1. - smoothstep(.005,.021,x))
            * (1. - smoothstep(.003,.021,abs(position.y - 1.546)));
        posed.x += .0027 * nose * (hat - .5);
        posed.y += nose * (.0015 * cheekRaise + .0008 * side);
        float corner = smoothstep(.003,.023,x) * (1. - smoothstep(.024,.052,x))
            * (1. - smoothstep(.003,.027,abs(position.y - 1.51)));
        float pull = front * corner * (warmth + (.21 + .24 * ease) * side);
        // Stretch outward and back around the teeth. The two corners
        // dimple beside the advancing cheek on the stronger side.
        posed.y += .0093 * pull;
        posed.x += .0067 * sign(position.x) * pull;
        posed.z -= .0048 * pull;
        float dimple = (1. - smoothstep(.001,.008,abs(x-.029)))
            * (1. - smoothstep(.001,.009,abs(position.y-1.512)));
        posed.z -= .0034 * dimple * max(0.,pull);
        // A closed lip can compress or relax without separating the
        // two coincident rows along the contact line.
        float lip = front * (1. - smoothstep(.008,.026,x))
            * (1. - smoothstep(.004,.018,abs(position.y - 1.51)));
        // The middle of the contact line dips beneath the tubercle.
        // The neighbouring rises merge into a shallower outer arc.
        // Bend both sides of the seam with one continuous section.
        float bead = 1. - smoothstep(.0004,.0076,x);
        float peak = 1. - smoothstep(.0018,.0096,abs(x-.0092));
        posed.y += lip * (.00053 * peak - (.00061 + .00027 * casting) * bead)
            * (1. - .51 * press);
        posed.y += lip * (position.y - 1.51) * (.25 * (hat-.5) - .14 * cheekRaise - .19 * press);
        posed.z += .002 * lip * (casting - .45 - warmth + .63 * press);
      }
`;
