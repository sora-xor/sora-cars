// Two signed grain codes in joineryLight.w. The geometry and the lamp
// anchors are in metres in the +Y-up frames exported by art/ajiro.
export const ROUND_WINDOW = 12, INN_DOOR = 24;
export const opalCentre = [.34, 1.375, .014] as const;
export const panelCentre = [.946, 1.394, .186] as const;
export const signCentre = [-1.347, 1.389, -.314] as const;
// The two sources behind the inner screens are mirrored about the
// passage centreline. The rear shoji is perpendicular to the side pair.
export const passageCentre = [.902, 1.375, 1.098] as const;
export const landingCentre = [.614, 1.384, 1.812] as const;

// A light behind paper spreads across the grain. Light entering milk
// glass travels farther at the rim. Neither surface is a bare bulb.
export const AJIRO_DIFFUSER = /* glsl */ `
  if (roundWindow && vFinish.z > 1.1 && vFinish.y < .44) {
    vec3 offset = vHull - vec3(${opalCentre.join(',')});
    float core = 1. - grazing*grazing;
    float shade = 1. - .48*smoothstep(.062,.137,offset.y);
    float fog = salt(floor(section*338.))-.5;
    float body = (.63 + .74*core) * shade * (1.+.10*fog*rings);
    totalEmissiveRadiance *= mix(vec3(.89,.54,.31),vec3(1.23,1.09,.93),core)
      * body * (.93+.24*vHouse.y);
  } else if (innDoor && vFinish.z > .34 && vHull.z > .45) {
    bool back = vHull.z > 1.677;
    vec2 uv = back ? vec2(abs(vHull.x), vHull.y) - vec2(${landingCentre[0]},${landingCentre[1]})
                   : vHull.zy - vec2(${passageCentre[2]},${passageCentre[1]});
    // Wide pools of light across the walls turn into tall narrow slots
    // beside the rear doorway. Keep the shadow under each cedar strip.
    vec2 delta = uv * (back ? vec2(4.8,1.79) : vec2(1.86,1.53));
    float halo = 1./(1. + dot(delta,delta));
    float pitch = .159;
    float joint = abs(fract((vHull.z-.585)/pitch+.5)-.5);
    float rib = back ? 0. : (1.-smoothstep(.064,.202,joint))*(1.-smoothstep(.011,.044,span));
    float pulp = salt(floor(uv*vec2(374.,717.) + vHouse.xy*51.))-.5;
    float paper = 1.+.23*pulp*(1.-smoothstep(.001,.006,span));
    totalEmissiveRadiance *= lampColour * vec3(1.,.904,.785) * paper * (1.-.42*rib)
      * (.16 + 1.63*halo*halo) * (1.-.38*grazing*grazing);
  } else if (innDoor && vFinish.z > .34) {
    bool atSign = vHull.z < -.12;
    vec2 side = vec2(abs(vHull.x),vHull.y) - vec2(${panelCentre[0]},${panelCentre[1]});
    vec2 uv = atSign ? vHull.xy - vec2(${signCentre[0]},${signCentre[1]}) : side;
    vec2 edge = atSign ? vec2(.133,.411) : vec2(.325,.30);
    vec2 clearance = edge - abs(uv);
    float frame = smoothstep(-span,.043 + span,min(clearance.x,clearance.y));
    vec2 delta = uv * (atSign ? vec2(4.,1.8) : vec2(1.8,1.5));
    float spread = 1./(1. + dot(delta,delta));
    float fibres = salt(floor(section*vec2(249.,501.)+37.*vHouse.y))-.5;
    // Leave the stencilled bamboo and lettering in the model paint.
    float pulp = 1. + .25*fibres * (1.-smoothstep(.001,.005,span));
    float wrap = (.62 + .38*frame) * (.41 + 1.29*spread*spread);
    totalEmissiveRadiance *= pulp * wrap * lampColour * (1. - .35*grazing*grazing);
  } else
`;

// The hard glaze holds the inverted image of the pendant. Its solid
// angle grows towards the upper lip of a pot. The amber return sits over
// a broader strip of cool street reflected from the opposite direction.
export const AJIRO_GLAZE = /* glsl */ `
  if (roundWindow && fired > .5 && vHull.y < .57 && vFinish.z < .29) {
    vec3 fromLamp = vHull - vec3(${opalCentre.join(',')});
    float disk = .153 * .153 / max(.035,dot(fromLamp,fromLamp));
    float rough = .011 + .34*vFinish.y*vFinish.y + span*span;
    float angle = max(.0,1. - dot(shine,lamp));
    float blurred = disk + rough;
    float bulb = exp(-2.*angle/blurred) * disk/blurred;
    float glazeEdge = .12 + .88 * edge*edge*grazing;
    float street = exp(-31.*(skyAngle-.13)*(skyAngle-.13));
    reflectedLight.indirectSpecular += (vec3(1.38,.97,.59) * bulb * (.49 + .51*dusk)
      + vec3(.16,.21,.32)*street*glazeEdge) * dull;
  }
`;
