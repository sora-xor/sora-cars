// Fractions of one breath, from onset through attack, hold and release.
// Both ends of every envelope are flat. The next response can have a
// different length and emphasis without a jump at the change of breath.
type Cue = [onset: number, peak: number, release: number, end: number];
export const cheerCues = {
  attend: [.012, .096, .158, .319],
  inhale: [.022, .127, .162, .274],
  grin: [.124, .342, .620, .963],
  gather: [.202, .394, .648, .892],
  lead: [.226, .331, .387, .532],
  answer: [.471, .572, .632, .787],
  sustained: [.236, .361, .555, .753],
  round: [.289, .423, .491, .683],
  release: [.636, .782, .816, .971],
  soften: [.709, .759, .777, .861],
} satisfies Record<string, Cue>;

function envelope([start, peak, release, end]: Cue, phase = 'beat') {
  return `(smoothstep(${start},${peak},${phase}) * (1. - smoothstep(${release},${end},${phase})))`;
}

// The head, ears, fine hair and headwear need one breath in both
// passes. No pose history is needed when the car makes another lap.
export const CHEER_BREATH = /* glsl */ `
  float phrase = flagClock * (.314 + .177 * fract(5.17 * bearing + hat))
      + 4.73 * casting + 2.29 * hat + .012 * gesture;
  float response = fract(.618034 * floor(phrase) + 2.17 * hat + casting);
  float accent = fract(.414214 * floor(phrase) + 3.43 * bearing + hat);
  float beat = fract(phrase);
  // Some people launch into the first syllable. Others linger on
  // the intake and rush the second, arriving at the same rest pose.
  beat += .47 * (accent - .5) * beat * (1. - beat);
  float inhale = ${envelope(cheerCues.inhale)};
  float grin = ${envelope(cheerCues.grin)};
  float release = ${envelope(cheerCues.release)};
  voicePitch = (.012 + .008 * accent) * inhale + (.007 + .019 * response) * grin
      - (.009 + .014 * response) * release;
`;

// Only the two head resolutions and the inset mouth need the syllables.
export const CHEERING = /* glsl */ `
  float lead = ${envelope(cheerCues.lead)};
  float answer = ${envelope(cheerCues.answer)};
  float sustained = ${envelope(cheerCues.sustained)};
  float roundLip = ${envelope(cheerCues.round)};

  // A quiet smile, a short call, a reply on the second beat or
  // a held note. Keep the caller's usual volume across the variations.
  float volume = .32 + .68 * smoothstep(.06,.56,fract(2.73 * bearing + hat));
  float reply = answer * smoothstep(.31,.53,response) * (.53 + .46 * accent);
  float pair = lead * (.96 - .33 * accent);
  pair += reply * (1. - pair);
  float call = mix(pair, sustained, smoothstep(.65,.81,response)) * smoothstep(.072,.207,response);
  cheer = volume * (.156 * inhale + call * (1. - .156 * inhale));
  float roundness = mix(.13 + .49 * accent, .94 - .51 * accent, roundLip);
  // A habitual leading side survives changes of syllable and handedness.
  // Delay just the soft tissues on the other side. The jaw, breath and
  // catchlights share the same time on both halves of the face.
  float temperament = fract(3.17 * bearing + 5.63 * hat);
  float bias = .74 * (2. * fract(4.71 * casting + 2.19 * bearing) - 1.)
      + .26 * (2. * accent - 1.) * grin;
  float expressionSide = sign(position.x) * bias;
  float sideBeat = beat + .061 * expressionSide * beat * (1. - beat);
  float attend = ${envelope(cheerCues.attend,'sideBeat')};
  float pull = ${envelope(cheerCues.grin,'sideBeat')};
  float gather = ${envelope(cheerCues.gather,'sideBeat')};
  float soften = ${envelope(cheerCues.soften)} * smoothstep(.62,.93,accent) * volume;
  // Closed smiles pull wide. Rounded vowels release the corners while
  // the cheek pads and eye corners remain lifted a little longer.
  float rounded = roundness * cheer;
  float smileStrength = .105 + .144 * bearing + .045 * gesture - .048 * inhale
      + pull * (.44 + .19 * temperament + .093 * (1. - volume)) - .19 * rounded;
  cheekRaise = smileStrength + gather * (.087 + .072 * expressionSide)
      + .14 * rounded - .058 * release;
  float browRaise = (.79 + .41 * temperament + .28 * expressionSide) * attend
      + (.22 + .34 * expressionSide) * pull + (.41 - .77 * temperament) * cheer
      - .23 * soften;
  float flare = (.88 * inhale + .52 * cheer + .21 * gather) * (1. + .17 * expressionSide);
  float squeeze = .134 * cheekRaise + gather * (.042 + .054 * temperament)
      + .044 * cheer + .21 * soften - .05 * attend;
`;
