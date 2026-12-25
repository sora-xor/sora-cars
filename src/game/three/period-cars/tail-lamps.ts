import { Buckets, circle, roundedRect, type V2, type V3 } from './shapes';

// The indicators share one material with the bumper repeaters. Negative
// UV tiles identify the rear faces, leaving the front and kit UVs intact.
const STOP = 1, ROUND_STOP = 2, CLEAR = 3, ROUND_CLEAR = 4, INDICATOR = 5, LOW_CLEAR = 6, LOW_INDICATOR = 7;
type Lens = 'tail' | 'reverse' | 'amber';

// The race compositor measures the red lenses alone. Share the adjacent
// windows' apertures with it so the black mullions stay in the same place.
export const BAND_LENSES = {
  amber: { x: .31, width: .088 },
  reverse: { x: .234, width: .05 },
} as const;

/** A shallow pillow of acrylic with a rolled shoulder. Keep the rim at
 * the measured aperture so the car layer can still place the filaments
 * and the light shafts by the red covers' bounding rectangle. */
export function tailLens(b: Buckets, key: string, colour: Lens, [x, y, z]: V3,
  w: number, h: number, round = false, fitted = false) {
  const tile = colour === 'tail' ? (round ? ROUND_STOP : STOP)
    : colour === 'amber' ? (h < .05 ? LOW_INDICATOR : INDICATOR)
    : round ? ROUND_CLEAR : h < .05 ? LOW_CLEAR : CLEAR;
  const bevel = Math.min(.004, .12 * h), crown = Math.min(.006, h * .07, w * .065);
  const radius = round ? w / 2 : Math.min(.014, .24 * h);
  function vertex(u: number, v: number, inset: number, slope: number, roll: number): { p: V3; n: V3; uv: V2 } {
    const dx = 2 * u / w, dy = 2 * v / h;
    const rise = crown * (round ? 1 : .5);
    // The normal turns from a broad crown to the local edge normal.
    const ex = Math.sign(u) * Math.max(0, Math.abs(u) - (w / 2 - radius));
    const ey = Math.sign(v) * Math.max(0, Math.abs(v) - (h / 2 - radius));
    const nx = 4 * rise * dx / w + slope * ex / (radius - inset);
    const ny = 4 * rise * dy / h + slope * ey / (radius - inset);
    const l = Math.hypot(nx, ny, 1);
    return {
      p: [x + u, y + v, z + roll + rise * (dx * dx + dy * dy)],
      n: [nx / l, ny / l, -1],
      uv: [-2 * tile - .5 + .5 * dx, .5 + .5 * dy],
    };
  }
  const centre = vertex(0, 0, 0, 0, 0);
  let previous: ReturnType<typeof vertex>[] | undefined;
  const shells: [number, number, number, number][] = [
    [bevel, 0, 0, .54], [bevel, 0, 0, 1], [bevel * .29, 1, bevel * .29, 1], [0, 4, bevel, 1],
  ];
  // Round bezels surround the edge. A rectangular cover instead runs
  // straight back into the frame so a raking view can't see underneath.
  if (!round) shells.push([0, 40, .013, 1]);
  for (const [inset, slope, roll, scale] of shells) {
    const border = round ? circle(radius - inset, 32) : roundedRect(w - 2 * inset, h - 2 * inset, radius - inset);
    const ring: ReturnType<typeof vertex>[] = [];
    for (const [i, [u, v]] of border.entries()) {
      ring.push(vertex(u * scale, v * scale, inset, slope, roll));
      // Keep the crown on the long spans too. Joining just the corner
      // arcs flattens the lip and gives a diagonal crease in raking light.
      if (fitted && !round && i % 4 === 3) {
        const [s, t] = border[(i + 1) % border.length]!;
        ring.push(vertex((u + s) * .5 * scale, (v + t) * .5 * scale, inset, slope, roll));
      }
    }
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      const a = previous?.[i] ?? centre, c = ring[i]!, d = ring[j]!;
      b.triangle(key, a.p, d.p, c.p, a.n, d.n, c.n, a.uv, d.uv, c.uv);
      if (previous) {
        const e = previous[j]!;
        b.triangle(key, a.p, e.p, d.p, a.n, e.n, d.n, a.uv, e.uv, d.uv);
      }
    }
    previous = ring;
  }
}

// In the street's private car pass layerOptics supplies the brake filament,
// smoked tint and the energy for bloom and reflections. Preserve the source
// colours it classifies. The garage and direct render use these optics.
export const tailOptics = /* glsl */ `
  if (soraLampLight.x <= 0. && soraLampUv.x < -1.5) {
    float style = floor(-.5 * soraLampUv.x);
    bool roundLens = style == ${ROUND_STOP}. || style == ${ROUND_CLEAR}.;
    bool stop = style == ${STOP}. || style == ${ROUND_STOP}.;
    bool amber = style == ${INDICATOR}. || style == ${LOW_INDICATOR}.;
    bool narrow = style >= ${LOW_CLEAR}.;
    vec2 p = vec2(2. * (soraLampUv.x + 2. * style) + 1., 2. * soraLampUv.y - 1.);
    vec3 eye = normalize(soraLampEye);
    float aspect = roundLens ? 1. : stop ? 1.55 : narrow ? 6. : amber ? .77 : .46;
    vec2 face = p * vec2(aspect,1.);
    float px = max(fwidth(face.x), fwidth(face.y));
    float fine = 1. - smoothstep(.027,.14,px);
    float lip = roundLens ? 1. - length(p) : min(aspect - abs(face.x), 1. - abs(p.y));
    float smoke = (!amber && diffuseColor.r < .12) ? 1. : 0.;
    float brake = stop ? smoothstep(1.9,2.6,emissive.r) : 0.;

    // Vertical spreaders over alternating rows of corner prisms. Each
    // facet redirects the view into the silvered bowl behind the cover.
    vec2 phase = face * (narrow ? vec2(9.4,7.85) : vec2(42.4,31.42));
    vec2 ridges = cos(phase) * fine;
    vec2 bias = eye.xy * vec2(.31,.4);
    vec2 ray = p - bias + .044 * sin(phase) * fine;
    float r = length(ray * vec2(roundLens ? 1. : 1.22,1.));
    float rings = cos(44. * r) * fine;
    float prisms = dot(ridges,vec2(.19,.22)) + .23 * ridges.x * ridges.y;
    float facets = roundLens ? .22 * rings + .14 * prisms : prisms;
    float rim = 1. - smoothstep(.024,.072 + px * .5,abs(lip - .127));
    float bowl = 1. - smoothstep(.01,.103 + px,abs(r - .69));
    float arc = bowl * (.63 - .33 * ray.y);
    float direction = .4 + .6 * smoothstep(.35,.99,-eye.z);
    vec3 glass;
    if (stop) {
      // Deep ruby acrylic around a tungsten core. Only the hotter stop
      // filament lights the wider part of the reflector.
      float halo = exp2(-(4.4 - 2.1 * brake) * r * r);
      float hot = exp2(-(44. - 24. * brake) * r * r);
      float power = emissive.r * direction;
      vec3 housing = vec3(.22,.004,.011) * (1. + facets + .35 * p.y + .62 * arc);
      vec3 filament = vec3(.37,.016,.007) * halo + vec3(.18,.027,.008) * arc;
      filament += vec3(1.04,.29,.079) * hot * (1. + .67 * brake);
      glass = housing * (1. - .73 * smoke) + power * filament * (1. + .93 * facets);
    } else {
      // The reversing pane and the turn signal are unlit in cruise.
      float returnLight = .28 + .23 * arc + .14 * cos(12. * r) + .095 * ridges.x;
      returnLight *= (1. + facets - .26 * p.y) * (1. - .66 * smoke);
      glass = (amber ? vec3(1.7,.43,.017) : vec3(.95,.99,1.06)) * max(.016,returnLight);
    }
    vec3 tint = stop ? vec3(.63,.046,.031) : amber ? vec3(.79,.36,.05) : vec3(.79,.82,.87);
    glass += tint * rim * (.36 + .15 * p.y) * fine;
    glass *= .21 + .79 * smoothstep(.0,.09 + .32 * px,lip);
    vec3 spec = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
    glass += min(spec,vec3(.85)) * (.66 + .21 * ridges.x + .09 * ridges.y);
    float shoulder = abs(p.y - .79 + .26 * eye.y + .089 * p.x * p.x);
    glass += vec3(.24,.21,.19) * fine * exp2(-45. * shoulder);
    gl_FragColor.rgb = mix(glass,gl_FragColor.rgb,smoothstep(.19,.81,px));
  }
`;

// Half-float tags separate the actual stop glasses from passive inserts
// without using the colour of a reflection to identify the light.
export const STOP_GLASS_ALPHA = .7890625, PASSIVE_GLASS_ALPHA = .7734375;
export const detailedTailOptics = /* glsl */ `
  if (soraLampUv.x < -1.5) {
    float style = floor(-.5 * soraLampUv.x);
    bool roundLens = style == ${ROUND_STOP}. || style == ${ROUND_CLEAR}.;
    bool stop = style == ${STOP}. || style == ${ROUND_STOP}.;
    bool amber = style == ${INDICATOR}. || style == ${LOW_INDICATOR}.;
    bool narrow = style >= ${LOW_CLEAR}.;
    vec2 p = vec2(2. * (soraLampUv.x + 2. * style) + 1., 2. * soraLampUv.y - 1.);
    vec3 eye = normalize(soraLampEye);
    float night = soraLampLight.y;
    float smoke = !amber && diffuseColor.r < .12 ? 1. : 0.;
    float brake = stop ? smoothstep(1.9,2.6,emissive.r) : 0.;

    // p runs from -1 to 1 on every face. Its slope against the view
    // vector in car space gives the true aperture in metres, even on the
    // low slits of the Hibari. Keep a common pitch across adjacent lenses.
    vec2 span = fwidth(soraLampEye.xy);
    vec2 extent = clamp(span / max(fwidth(p), vec2(1.e-6)), vec2(.012), vec2(.14));
    float foot = max(.00003, max(span.x, span.y));
    float px = foot / extent.y;
    vec2 face = p * extent;
    float corner = min(.014,.48 * extent.y);
    vec2 d = abs(face) - extent + corner;
    float edge = roundLens ? extent.y - length(face)
      : corner - length(max(d,vec2(0.))) - min(0.,max(d.x,d.y));
    float inner = smoothstep(.001,.005 + .4 * foot,edge);
    float detail = 1. - smoothstep(.0015,.0046,foot);

    // Refraction through 3 mm of acrylic, followed by flutes on its back.
    // The round units redirect light in concentric steps. On the long
    // covers the vertical spreaders cross shallower horizontal prisms.
    bool onTrack = soraLampLight.x > 0.;
    vec3 bead = vec3(0.);
    if (onTrack && beamWater > 0. && foot < .012) {
      bead = coatBeads(beamPoint,foot,.75 * beamWater);
      float coverage = bead.z * (1. - smoothstep(.41,1.21,dot(bead.xy,bead.xy)));
      eye = normalize(eye + vec3(.31 * coverage * bead.xy,0.));
    }
    vec2 entry = face - .003 * eye.xy * inversesqrt(2.22 - dot(eye.xy,eye.xy));
    vec2 phase = entry * vec2(960.,508.);
    vec2 ribs = cos(phase) * detail;
    vec2 slope = sin(phase) * vec2(.157,.068);
    float crest = .22 * ribs.x - .11 * ribs.y;
    if (roundLens) {
      float radius = length(entry);
      float rings = radius * 1337.;
      vec2 axis = entry / max(.003,radius);
      slope = .116 * sin(rings) * axis + .35 * slope;
      crest = .23 * detail * cos(rings) + .23 * crest;
    }
    vec2 ray = eye.xy / max(.71,-eye.z) + slope * detail;
    vec2 bulb = entry - .024 * ray;
    vec2 cup = (entry - .042 * ray) / extent;
    float r = length(cup);

    // The lower wall of the silvered reflector sees the ceiling. Its
    // return travels behind the fixed diffuser as the camera moves.
    vec3 mirrorRay = reflect(normalize(vec3(-ray,1.)),normalize(vec3(-cup,-1.)));
    float sky = smoothstep(-.21,.32,mirrorRay.y);
    float strip = exp2(-18. * abs(mirrorRay.y - .58));
    float socket = 1. - smoothstep(.12,.34 + px,r);
    float rim = 1. - smoothstep(.012,.11 + px,abs(r - .81));
    float silver = (.11 + .48 * sky + 1.6 * strip + rim * (.16 + .39 * sky)) * (1. - .89 * socket);
    silver *= (1. + crest) * (1. - .78 * smoothstep(.8,1.19,r));
    float room = clamp(.18 + totalDiffuse.r / max(.03,diffuseColor.r),.21,.84) * (1. - .55 * night);
    vec3 pigment = stop ? vec3(.58,.004,.009) : amber ? vec3(1.,.235,.006) : vec3(.8,.84,.91);
    vec3 glass = pigment * room * (.077 + silver) * (1. - .78 * smoke);

    // The thin tungsten coil and the flood reflected off the bowl have
    // different depths and widths. The second winding comes on under
    // braking. Integrate over a pixel as its wire narrows in the distance.
    if (stop) {
      vec2 wire = vec2(.0048,.0016) * (1. + .55 * brake);
      vec2 variance = wire * wire + .31 * foot * foot;
      float core = exp2(-dot(bulb * bulb,1. / variance)) * wire.x * wire.y * inversesqrt(variance.x * variance.y);
      float scatter = exp2(-dot(bulb,bulb) * (5700. - 2600. * brake));
      float flood = exp2(-(3.2 - 1.58 * brake) * r * r);
      float returnLight = flood * (.21 + .16 * silver) + rim * (.043 + .16 * sky);
      float beam = .32 + .68 * smoothstep(.24,.98,-eye.z);
      float power = emissive.r * beam * (.66 + .84 * night);
      vec3 filament = vec3(2.9,.63,.22) * core + vec3(.87,.047,.011) * scatter;
      filament += vec3(1.,.009,.004) * (.028 + returnLight);
      glass += power * filament * (1. + crest) * (1. - .18 * smoke);
    }

    // Polished weld bead inside the rolled shoulder and a dark rubber
    // seat. The exposed surface reflects the room, including the droplets
    // on the outer face, independently of the colour of the acrylic.
    float line = 1. - smoothstep(.00015,.00085 + .55 * foot,abs(edge - (narrow ? .0037 : .0063)));
    glass += pigment * line * (.081 + .31 * sky) * (1. - .72 * smoke) * min(1.,.0013 / foot);
    float fresnel = pow(1. - clamp(dot(normal,normalize(vViewPosition)),0.,1.),5.);
    glass *= (.095 + .905 * inner) * (1. - .89 * fresnel);
    vec3 spec = totalSpecular;
    #ifdef USE_CLEARCOAT
      spec += material.clearcoat * (clearcoatSpecularDirect + clearcoatSpecularIndirect);
    #endif
    glass += spec / (1. + .28 * spec);
    if (onTrack) {
      // Preserve emitted radiance separately from the paint. A clear
      // reverse lens can reflect warm street light without ever braking.
      if (bead.z > 0.) glass = beadLight(glass,.22 + min(spec,vec3(1.)) + .35*glass,bead,.73);
      gl_FragColor = vec4(glass / soraLampLight.x,stop ? ${STOP_GLASS_ALPHA} : ${PASSIVE_GLASS_ALPHA});
    } else {
      gl_FragColor.rgb = mix(glass,gl_FragColor.rgb,smoothstep(.19,.81,px));
    }
  }
`;
