// Retain the extended reflection of the street between local pools.
// Opposing lights cancel in the directional term, but both still feed
// the diffuse gather. Avoid normalizing an ill-defined direction there.
export const WINDOW_DIRECTION = /* glsl */ `
vec3 windowDirection(vec3 district, vec3 incident) {
  float flux = length(incident);
  float weight = flux / (.42 + flux);
  return district * (1. - .72 * weight) + incident * (1.16 / (.42 + flux));
}
`;

// From under the gallery a walker sees a strip of sky above the row
// opposite. Its bearing follows the kerb, independently of the nearest
// lamp. At night only the strip of occupied rooms below that sky is lit.
// Return an incident vector in view space, with length equal to coverage.
export const ARCADE_LIGHT = /* glsl */ `
vec3 arcadeOpening(vec3 shop, vec3 up, float night) {
  vec3 kerb = up * dot(shop,up) - shop;
  float span = length(kerb);
  float cover = smoothstep(.04,.89,span);
  vec3 ray = kerb + up * span * mix(.58,.19,night);
  return ray * (cover * inversesqrt(max(.00001, dot(ray,ray))));
}

// Integrate cosine across a finite opening. A surface facing away sees
// no aperture. Only part is visible as a fold turns through the horizon.
float arcadeCosine(float incidence) {
  float x = clamp(incidence + .22,0.,.44);
  return x * x / .88 + max(incidence - .22,0.);
}
`;

// Millimetres measured right and down from the midpoint of the eyes.
// The shadow on the far cheek moves with the posed head. Integrate a
// wider penumbra for the display window than for the low morning sun.
export const FACIAL_SHADE = /* glsl */ `
float facialShade(vec2 at, vec3 source, float blur) {
  // Project the raised bridge and tip onto the midface. Cap the
  // projection when the source is behind the head. The surface cosine
  // already accounts for the cheek turning away from it.
  float front = smoothstep(-.34,.23,source.z);
  vec2 slope = source.xy / max(.55,source.z);
  vec2 base = vec2(0.,4.) - 6.*slope;
  vec2 tip = vec2(0.,34.) - 16.*slope;
  vec2 axis = tip-base;
  float t = clamp(dot(at-base,axis) / max(.01,dot(axis,axis)),0.,1.);
  float distanceMm = length(at - (base + t*axis));
  float spread = blur + mix(1.6,4.4,t);
  float bridge = 1.-smoothstep(-spread,spread,distanceMm-mix(4.2,9.1,t));
  // The nose cannot shade its own ridge. Preserve the crease at the
  // wing and let the contact shadow continue down to the upper lip.
  float cheek = smoothstep(7.,16.,abs(at.x));
  float below = smoothstep(39.,47.,at.y);
  float wing = bridge * max(cheek,below);
  // The orbit is recessed beneath the brow. Only incident light
  // from above can project its shadow down onto the upper lid.
  float raised = smoothstep(.04,.73,-source.y);
  vec2 orbit = vec2(abs(at.x+5.*slope.x)-32.,at.y+6.+6.*slope.y);
  float brow = (1.-smoothstep(11.,25.+blur,abs(orbit.x))) *
    (1.-smoothstep(1.,7.+blur,abs(orbit.y))) * raised;
  return front * max(wing,.72*brow);
}
`;

// The narrow band of bright sky below the cloud deck is still visible
// under an eave. Use the scene's key for its bearing and colour. The
// moon, a grey overcast and high noon don't supply this amber return.
// x = diffuse wrap, y = light behind a silhouette, z = open horizon.
export const HORIZON_LIGHT = /* glsl */ `
vec3 horizonLight(vec3 n, vec3 view, vec3 up, vec3 key, vec3 colour) {
  float height = dot(key, up);
  float warm = max(0., colour.r - colour.b);
  float open = warm / (.52 + warm) * (1. - smoothstep(.19,.57,height));
  float edge = 1. - clamp(abs(dot(n,view)),0.,1.);
  float facing = dot(n,key);
  float incidence = smoothstep(-.21,.93,facing);
  float reverse = smoothstep(-.31,.96,-dot(view,key));
  float through = edge * edge * reverse * smoothstep(-.58,.44,facing);
  return open * vec3(incidence,through,1.);
}
`;

// The bright strip of sky over the street and the darker street below
// form a second, broad source. Sample that strip with the reflected ray,
// so that the light turns over a cheek instead of staying on the texture.
export const PORTRAIT_LIGHT = /* glsl */ `
  {
    vec3 V = normalize(vViewPosition);
    vec3 upLight = mat3(viewMatrix) * vec3(0.,1.,0.);
    vec3 R = reflect(-V,normal);
    float elevation = dot(R,upLight);
    float cover = visibleSkin * (1.-ocularMask) * (1.-.89*cavity);
    float skyPlate = smoothstep(-.29,.52,elevation);
    float paper = length(vWindowLight);
    vec3 bearing = vWindowLight / max(paper,.0001);
    float wall = dot(R,bearing);
    float room = smoothstep(.16,.91,wall) * paper;
    // The soft outer reflection is continuous across the whole face.
    // The smaller central reflection breaks on the film over the nose,
    // cheek bones and the lower lip. Both fade into the eye sockets.
    float atlas = mix(.78,1.,skySide);
    float oil = (.22 + .73*skinGloss + .37*lip) * cover;
    vec3 openSky = mix(vec3(.083,.091,.111),vec3(.031,.052,.101),walkNight);
    vec3 window = mix(vec3(.112,.066,.035),vec3(.169,.089,.042),walkNight);
    vec3 broad = openSky * skyPlate * atlas + window * room;
    float edge = .24 + .93*rimSkin;
    reflectedLight.indirectSpecular += broad * oil * edge;
    // The reflection of an upright bank of paper panes extends further
    // along the street than upwards. Orient it in the window plane.
    // Integrate a soft edge for the oil film, narrower over the lips.
    vec3 street = cross(upLight,bearing);
    float length2 = dot(street,street);
    vec3 upright = cross(bearing,street);
    vec2 offset = vec2(dot(R,street),dot(R,upright)) * inversesqrt(max(.01,length2));
    vec2 extent = abs(offset) * vec2(1.54,2.94);
    float rim = max(extent.x, extent.y);
    float pane = (1. - smoothstep(.21 + .31*lip,1.37,rim)) * room * length2;
    // Paper panels reflect as a soft rectangle. A narrower, warm core
    // crosses wet skin first and rolls off into the diffuse window.
    float core = (1. - smoothstep(.06,.72,rim)) * (skinGloss + .53*lip);
    reflectedLight.indirectSpecular += vec3(.141,.086,.046) * pane * oil * (.46 + rimSkin + .61*core);
    // A strip of sky breaks across the bridge and lower lip. Keep
    // these smaller glints off the matte cheek and the eye socket.
    float strip = (elevation-.28) * (5.1 + 3.7*lip);
    float trace = exp(-strip*strip)*cover*(.14+.86*skySide);
    reflectedLight.indirectSpecular += openSky * trace
      * (skinGloss*skinGloss*.32 + .46*lip + .37*noseTip);
    // A low incandescent return from the pavement reaches the nostril
    // wings and cheeks. Keep the mouth cavity and sclera uncoloured.
    float terminator = 1. - abs(dot(normal,bearing));
    float warmRim = cover * paper * terminator * (.18+.82*rimSkin);
    warm += vec3(.221,.067,.017) * warmRim;
    // Scatter the low, warm light across the cheek towards the ear.
    // Keep a cool return from above where a fringe shades the brow.
    float side = smoothstep(-.34,.82,dot(normal,bearing));
    float path = cover * paper * side * (.55 + .45 * (1. - skyPlate));
    warm += vec3(.233,.099,.036) * path * (1. - .49 * walkNight);
    // Low-lying sky fills the hollows between a shop and a car. Don't
    // use the warm channel to wash out the dark side of the face.
    float fill = (1. - smoothstep(.01,.23,vWalk.y)) * cover;
    reflectedLight.indirectDiffuse += diffuseColor.rgb * fill * (.39+.61*skySide)
      * mix(vec3(.064,.055,.035),vec3(.164,.147,.109),walkNight);
  }
`;

// Cross the two reflections of a hair fibre. One is the white highlight
// on its surface, the other has travelled through pigmented hair. Their
// separation is measured along the strand, which follows the head pose.
export const FIBRE_LIGHT = /* glsl */ `
    if (panel.z >= 1.75 && lockGloss > .001) {
      float back = saturate(-dot(normalize(vViewPosition),source));
      float facingLamp = saturate(.5 + .5*dot(normal,source));
      float transmission = slant + .23 + .042*jitter;
      float copper = exp(-23. * transmission * transmission);
      float grazingHair = grazing * (.14 + .86 * back);
      vec3 glints = vec3(.151,.061,.022) * copper * (.22+.78*back)
        + vec3(.137,.095,.053) * grazingHair;
      // At the far outline light gets through the spaces between
      // adjacent hairs. The tighter central bundle absorbs more of it.
      float cut = smoothstep(2.,5.6,panel.z);
      float fringe = grazingHair * (.13 + .87*cut) * (.49 + .51*skyView);
      glints += vec3(1.11,.517,.172) * fringe * (.69 + .31*jitter);
      // A lamp behind a lifted strand can still be seen through the
      // fibre after the surface highlight has rolled out of view.
      float forward = back*back * cut * (.28 + .72*grazing);
      reflectedLight.indirectSpecular += vec3(.53,.205,.061)
        * forward * power * copper * (.17 + .83*looseGlint);
      // The second reflection is broken into short pieces by the
      // varying tilt of the outer hairs. Keep the tips translucent
      // against the lamps even where the dense undercoat is black.
      // A loose end curves away from the comb. Its secondary highlight
      // travels across the lock ahead of the highlight on dense hair.
      float tip = smoothstep(.49,.97,panel.y) * cut;
      float shift = slant - .093 + (.055+.048*tip) * jitter - .031*tip;
      // Outer strands separate the reflection into fine lines. The
      // thicker bundle returns a broader band with a lower peak.
      float focus = .67 + .96 * cut;
      float streak = exp(-148. * focus * shift * shift) * sqrt(focus) * (.21 + .79 * grazing);
      // Local shafts turn toward the paper along a narrow band. The
      // warm transmitted lobe crosses it further down the same lock.
      float shaft = (.34 + .66 * cut) * (.26 + .74 * looseGlint);
      glints += vec3(.72,.337,.112) * shaft * (streak + .58 * copper * grazingHair);
      glints += vec3(.235,.103,.038) * tip * streak * (1. - .46*copper);
      glints += vec3(.153,.084,.027) * streak * (.27 + .73 * cut);
      reflectedLight.indirectSpecular += glints * lockGloss * power * facingLamp;
      // A tapered silvery line follows the comb, even when the room
      // behind the silhouette is unlit. Do not lift the dark roots.
      reflectedLight.indirectSpecular += vec3(.081,.097,.139)
        * exp(-47.*tilt*tilt) * lockGloss * skyView * (.21+.79*grazing);
    }
`;

// Use a local arc instead of a planar print. The tangent of the neck
// turns from the hollow above the clavicle to the jaw in profile. The
// back seam is in the hair shadow. Filter the creases in millimetres.
export const THROAT_SKIN = /* glsl */ `
    vec2 ring = normalize(vec2(2. * panel.x - 1., panel.z));
    float arc = atan(abs(ring.x),ring.y);
    float h = vCut.z;
    float muscleAxis = arc - (.28 + 1.44 * clamp((h + 18.) / 106.,0.,1.));
    float muscle = exp(-10. * muscleAxis * muscleAxis);
    float groove = exp(-16. * (muscleAxis+.44) * (muscleAxis+.44));
    float side = 1. - smoothstep(.21,.96,ring.y);
    float jaw = smoothstep(22.,69.,h - 15. * side);
    float collar = smoothstep(-12.,23.,h);
    float nape = smoothstep(.05,.98,-ring.y);
    float envelope = collar * (1. - .78 * jaw);
    // The patch behind the ear disappears into the hairline sooner
    // than the middle of the throat. Follow the slope of the hair.
    float roots = smoothstep(42.,116.,h) * smoothstep(-.19,.69,-ring.y);
    float roll = (.65+.35*collar) * (1. - .29 * jaw) * (1. - .37 * nape) * (1. - .7 * roots);
    float dye = 1. + envelope * (.115 * muscle - .12 * groove);
    vec3 flesh = vec3(.414,.192,.142) * roll * dye;
    diffuseColor.rgb = mix(diffuseColor.rgb, flesh, .89);
    warp = envelope * (.25 * muscle - .18 * groove);
    float detail = 1. - smoothstep(1.5,4.,footprint.y * 135.);
    if (detail > .0 && kinuReady > .5) {
      vec2 mm = vec2(53. * arc, h + 7. * ring.y - 2. * ring.x + 1.3 * sin(4.*arc));
      float line = abs(fract((mm.y + .8 * sin(1.7*arc)) / 18.) - .5);
      float fold = (1. - smoothstep(.0,.095,line)) * smoothstep(-.4,.5,ring.y);
      float lod = log2(max(1., 13. * max(footprint.x * 108.,footprint.y * 135.)));
      vec3 reliefSkin = textureLod(kinuSkin,mm / 62.,lod).rgb - vec3(.488,.523,.450);
      float resolve = detail * envelope;
      diffuseColor.rgb *= 1. + resolve * (reliefSkin.g * .32 - .062 * fold);
      warp += resolve * (.37 * reliefSkin.r - .105 * fold);
    }
`;

// A lock viewed against a light transmits a soft copper edge. Work on
// the already-shadowed direct light, before it is accumulated, so the
// crown returns to shade as the walker steps under an awning.
export const HAIR_TRANSMISSION = /* glsl */ `
    float back = max(0.,-dot(view,light.direction));
    float cover = 1. - clamp(abs(dot(n,view)),0.,1.);
    float side = dot(n,light.direction);
    float tilted = dot(fibreAxis,light.direction);
    float fringe = cover * cover * smoothstep(-.56,.22,side);
    float radial = max(0.,1. - tilted*tilted);
    vec3 edgeLight = light.color * vec3(.105,.053,.025);
    reflected.directDiffuse += edgeLight * (fringe*radial*back*back*fibreLight);
`;

// Filter the reflection of the nearest lantern in angular space. The
// small bright wick and the paper shade share their centre. As the eye
// recedes each subtends a smaller fraction of a pixel. Keep the energy
// of each lobe instead of letting individual highlights flash on and off.
export const CORNEA_LAMP = /* glsl */ `
    float flux = length(nearby);
    vec3 ray = reflect(-normalize(vViewPosition),corneaNormal);
    float miss = 1. - clamp(dot(ray,nearby)/max(.0001,flux),0.,1.);
    float spread = min(.17,.021 * dot(footprint,footprint));
    vec2 variance = vec2(.0046,.034);
    vec2 filtered = 1. / (variance + spread);
    vec2 lamp = exp(-miss * filtered) * (variance * filtered);
    float wet = corneaWeight * flux / (.42 + flux);
    reflectedLight.indirectSpecular += (vec3(1.05,.769,.502) * lamp.x
      + vec3(.099,.048,.018) * lamp.y) * wet;
`;

// The light reflected from a dark street into the face is softer than
// the light above the eaves. Shape the reflected component separately
// from the sun and lamps, which already carry their own shadows.
export const BOUNCE_SKIN = /* glsl */ `
    float intoSky = dot(normal,mat3(viewMatrix)[1]);
    float facing = dot(normal,vWindowLight);
    float exposed = smoothstep(-.38,.94,intoSky);
    float away = smoothstep(.09,.91,-facing);
    vec3 skySide = mix(vec3(.94,.88,.857),vec3(.716,.726,.858),walkNight);
    vec3 upper = mix(vec3(1.12,1.10,.999),vec3(.99,1.05,1.13),walkNight);
    vec3 balance = mix(skySide,upper,exposed);
    float form = (1. - ocularMask) * (1. - .65 * cavity);
    float flux = length(vWindowLight);
    float wall = smoothstep(-.19,.96,facing / max(.001,flux)) * min(1.,flux);
    // Where the warm light reaches the whole cheek, keep a cooler
    // shadow on its far side. Spare the film over the eye.
    // The shaded side of the head sees much less of the bright horizon
    // than the crown. The cool return is broad, the warmer return wraps
    // a shorter distance under the cheekbone. Preserve the eye film.
    float daylight = 1. - walkNight;
    float open = max(wall, horizon.x);
    // The turn below a cheek also loses the high part of the window.
    // Shadow the cool return and the warm fill together, leaving the
    // reflected image in the oil film independent of the diffuse light.
    float overhang = (1. - exposed) * (1. - .62 * open);
    float shelter = form * overhang * (1. - .63 * wall);
    vec3 shade = vec3(.832,.819,.906) - vec3(.22,.19,.094) * overhang;
    vec3 fill = mix(vec3(1.),shade, .27 + .73 * daylight);
    reflectedLight.indirectDiffuse *= mix(vec3(1.),balance * fill * (1. - .24 * away), form);
    reflectedLight.indirectDiffuse *= 1. - shelter * vec3(.165,.203,.19);
    warm *= mix(1.,.69 + .34 * wall + .09 * walkNight,form) * (1. - .34 * shelter);
    warm += vec3(.28,.131,.073) * wall * wall * form;
`;

// An area light has a finite angular extent. Where the amber window
// and the street probe overlap they both see some of the same room.
// Compress only that part of the fill. A cool skylight remains on the
// upper cheek, and transmitted light can still turn the ear red.
export const SKIN_APERTURE = /* glsl */ `
    float cheek = form * (1. - .72*thin) * (1. - .64*lip);
    float overlap = smoothstep(.19,1.35,warm.r) * cheek;
    float sharing = overlap * (.34 + .66*walkNight);
    warm *= 1. - vec3(.49,.29,.13) * sharing;
    float vault = exposed * (.32 + .68 * (1. - wall)) * cheek;
    vec3 openShade = mix(vec3(.047,.059,.091),vec3(.051,.089,.172),walkNight);
    reflectedLight.indirectDiffuse += diffuseColor.rgb * openShade * vault;
    // Grazing light from the sign rolls off the bridge before the
    // soft return on the cheek. Keep it out of hollows and eyebrows.
    float edgeOil = rimSkin * flesh * exposed * (.26 + .74 * skinGloss);
    reflectedLight.indirectSpecular += vec3(.051,.073,.114) * edgeOil;
`;
