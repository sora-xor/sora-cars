// Hitomi's orbital rims and eyelash rows are posed in the vertex shader.
// Work in their original millimetres. Local Y increases down the portrait.
// The flat portrait at distance has no moving rim and keeps its printed eye.
export const corneaRadius = 7.86;
export const SPECTATOR_EYES = /* glsl */ `
  float browGuard = 0.;
  if (resolve > 0. && abs(eye.x) < 29. && eye.y > -32. && eye.y < 14.) {
    float handed = sign(local.x - mark.x);
    float grain = max(footprint.x,footprint.y);
    // Kinu brow centres at 14, 34 and 54 portrait pixels from the
    // bridge (art/kinu/brows.py). Follow the two sides independently.
    const vec3 arches[32] = vec3[32](
      vec3(13.4,17.5,17.6),vec3(13.1,17.4,17.2),
      vec3(14.9,18.8,17.6),vec3(14.2,18.6,17.4),
      vec3(12.5,14.4,15.1),vec3(12.5,14.5,14.6),
      vec3(15.8,19.5,17.9),vec3(15.5,18.8,17.9),
      vec3(13.7,17.9,17.6),vec3(13.4,17.4,16.6),
      vec3(18.4,23.2,21.6),vec3(17.7,22.1,20.1),
      vec3(20.1,26.1,26.2),vec3(19.3,24.5,24.8),
      vec3(20.6,23.1,16.7),vec3(20.1,21.7,15.9),
      vec3(15.5,19.7,18.1),vec3(15.7,20.4,19.5),
      vec3(15.1,19.6,19.0),vec3(16.1,20.5,19.2),
      vec3(17.3,22.1,21.5),vec3(17.9,21.8,20.6),
      vec3(14.9,19.4,18.3),vec3(15.6,20.6,19.1),
      vec3(17.1,21.0,19.6),vec3(16.8,21.1,19.2),
      vec3(15.9,21.2,21.3),vec3(16.3,20.5,19.1),
      vec3(18.7,24.2,23.7),vec3(18.0,23.0,21.8),
      vec3(19.0,23.6,24.1),vec3(18.6,23.7,21.1));
    vec3 guide = arches[2*index + (handed > 0. ? 1 : 0)];
    float t = (abs(local.x-mark.x)-34.)*.05;
    float centreY = guide.y + .5*t*(guide.z-guide.x+t*(guide.z+guide.x-2.*guide.y));
    vec2 arch = vec2(20.*t, local.y-mark.y+centreY);
    // Leave each person's actual brow shape intact. Short, upright hairs
    // at the bridge give way to finer, overlapping strokes at the tail.
    float cut = resolve*(1.-smoothstep(20.,28.8,abs(eye.x)))*(1.-smoothstep(27.,32.,-eye.y));
    browGuard = cut * (1. - smoothstep(3.8,8.4,abs(arch.y)));
    if (browGuard > 0. && grain < 1.2) {
      float angle = smoothstep(-20.,9.,arch.x);
      float strand = mix(.88,.33,angle) * arch.x + mix(.33,1.,angle) * arch.y
        + .18 * sin(.73 * arch.x + float(index));
      float brush = sin(2.94 * strand + .46 * sin(.8 * arch.x)) * .5
        + sin(4.82 * strand + 1.23 * handed) * .5;
      float strands = (1. - smoothstep(.29,1.2,grain)) * browGuard
        * (1. - smoothstep(.11,.34,skin.r));
      // At macro distances the separate curved brow hairs carry the
      // silhouette. Retain only soft pigment under their roots.
      skin.rgb *= 1. + .065 * strands * brush;
      skin.rgb += vec3(.044,.029,.021) * strands * (.68 + .14 * brush);
    }

    if (vWalk.x < -.5) {
      // Work in the original moving head frame. Inverting the two
      // different print scales across the eye line kinked the pupil.
      vec2 orbit = vec2((local.x - mark.x)/1.1 - 32.*handed, vEyeRight.w);
      float e = clamp(orbit.x * handed / 16.5,-1.,1.);
      float span = max(0.,1. - e*e);
      float top = -1.2*e - 5.22 * pow(span,.73) * (1.-.11*e);
      float bottom = -1.2*e + 4.08 * pow(span,.80) * (1.+.10*e);
      float aa = clamp(.51*grain,.036,2.9);
      float ends = (1. - smoothstep(14.6,16.3,abs(orbit.x))) * resolve;
      float gap = min(orbit.y - top, bottom - orbit.y);
      float openLid = 1. - smoothstep(.81,.993,vCut.y);
      float wet = smoothstep(-aa-.045,aa+.085,gap)*ends*openLid;
      float squeeze = min(.94,1. - .5/max(.5,bottom-top));
      float aperture = 1. - squeeze*vCut.y;
      float upper = (orbit.y-top)*aperture;
      float lower = (bottom-orbit.y)*aperture;
      float inner = -orbit.x*handed;

      // Replace the strip of photographic sclera tucked behind the
      // eyelid. During closure this becomes the underside of the roll.
      float plate = (1.-smoothstep(.01,2.1,abs(orbit.y-bottom-.18)))*ends;
      float seamSkin = max(plate,ends*(1.-smoothstep(.0,1.64,-gap))*(1.-openLid));
      // Remove only displaced photographic ink below the brow and
      // lash rows. The old corners can fall beyond either canthus.
      float below = orbit.y-bottom;
      // The detail study and the printed portrait both contain lashes.
      // Neither row follows the physical lower rim when the cheek lifts.
      // Continue the subject's cheek colour up through the shallow roll,
      // retaining the separate pore field and its animated normal.
      // On the first Suhada study the outer lash tips reach past the
      // bottom of the roll. Fade into bare skin beyond those tips.
      float tail = index < 4 ? smoothstep(-.19,.39,e) : 0.;
      float roll = ends*smoothstep(-.32,1.28,below)
          * (1.-smoothstep(3.08+2.14*tail,6.04+1.76*tail,below));
      float upperPlate = ends*smoothstep(-.16,.41,top-orbit.y)
          * (1.-smoothstep(1.6,3.74,top-orbit.y));
      float cornerInk = smoothstep(8.,14.,abs(inner)) * (1.-smoothstep(16.,23.,abs(inner)));
      float lowerInk = (1.-smoothstep(2.5,6.6,abs(below-1.25))) * (.36+.64*cornerInk)
          * (1.-smoothstep(16.,23.,abs(inner))) * smoothstep(-1.,.44,below);
      float browInk = smoothstep(2.8,6.1,arch.y) * smoothstep(4.6,9.1,-orbit.y)
          * (1.-smoothstep(11.,17.,arch.y));
      float ghost = cut*max(lowerInk,browInk) * (1.-smoothstep(.13,.36,skin.r));
      if (seamSkin > .001 || ghost > .001 || roll+upperPlate > .001) {
        vec2 sampleAt = vec2(local.x,mark.y+15.3);
        vec3 cheek = textureLod(streetSheet,(tile+.5+sampleAt/vec2(256.,384.))*.125,1.6).rgb;
        vec3 lid = mix(vec3(.449,.224,.152)*complexionFit[index],cheek,.51);
        skin.rgb = mix(skin.rgb,lid*vec3(.77,.65,.61),.93*seamSkin);
        vec3 socket = lid*vec3(.69,.59,.56);
        skin.rgb += max(socket-skin.rgb,vec3(0.)) * ghost * .82;
        vec3 under = lid * mix(vec3(.81,.79,.83),vec3(.72,.72,.78),smoothstep(1.,4.8,below));
        skin.rgb = mix(skin.rgb,under,(.85+.10*tail)*roll);
        skin.rgb = mix(skin.rgb,lid*vec3(.73,.62,.60),.53*upperPlate);
        cavity *= 1.-.51*roll-.29*upperPlate;
        warp *= 1.-.77*roll;
      }

      if (wet > 0.) {
        float clearance = smoothstep(.24,1.42,(bottom-top)*aperture);
        // The lids slide over a stationary, curved surface. Uncompress
        // their travel before following the wearer's glance.
        float y = orbit.y + vCut.y * (squeeze * (bottom - orbit.y) - 1.46 * span);
        // The lid opens less on the far side of a turned head. Compress
        // only the end of a glance, keeping translation, refraction and
        // the surface normal in the same eye frame.
        vec2 glance = vLook.xy;
        glance.x *= inversesqrt(1. + .046 * glance.x * glance.x);
        vec2 centre = vec2(orbit.x,y+.34) - glance * vec2(.84,.69);
        vec3 right = normalize(vEyeRight.xyz);
        vec3 down = -normalize(vEyeUp.xyz);
        vec3 front = cross(down,right)*sign(vEyeUp.w);
        vec3 sight = normalize(vViewPosition);
        vec2 slant = vec2(dot(sight,right),dot(sight,down));
        float seed = abs(vEyeUp.w)-1.;
        // View the recessed iris through a convex refracting interface.
        // Parallax decreases as the dome meets the limbus.
        vec2 ray = slant - .074*glance;
        float bend = 1.44 - .64*smoothstep(0.,7.4,length(centre));
        vec2 iris = centre - bend*ray;
        iris += .217*ray*dot(iris,ray);
        float radius = length(iris);
        float pupil = 2.20 + .91*walkNight + .29*seed;
        float rim = 6.03 + .23 * sin(31.*seed);
        float at = clamp((radius-pupil)/(rim-pupil),0.,1.);
        float angle = 31.71*seed+2.23*handed;
        vec2 axis = vec2(cos(angle),sin(angle));
        vec2 direction = iris / max(.05,radius);
        vec2 sampleAt = mat2(axis,vec2(-axis.y,axis.x))*direction*(2.24+3.81*at);
        vec3 study = vec3(.48,.47,0.);
        float vessels = 0.;
        if (irisReady > .5 && grain < 1.7) {
          study = textureLod(irisSheet,.5+sampleAt/14.,log2(max(1.,grain*62.))).rgb;
          vec2 sclera = vec2(orbit.x*handed,y+(seed-.5)*1.1);
          vec2 uvWhite = .5+sclera/vec2(32.,16.);
          if (handed < 0.) uvWhite.y = 1.-uvWhite.y;
          vessels = textureLod(irisSheet,clamp(uvWhite,.01,.99),log2(max(1.,grain*45.))).b;
        }
        float cords = study.r-.48;
        float pigment = study.g-.47;
        float edge = radius-rim + .19*cords + .066*pigment;
        float irisMask = 1.-smoothstep(-.27-aa,.35+aa,edge);
        float frill = radius-pupil+.107*cords;
        float ring = smoothstep(-1.05,-.14,edge);
        vec3 brown = mix(vec3(.048,.019,.008),vec3(.082,.037,.016),seed);
        // Crypt shadows in the collarette. Thin ridges transmit more
        // amber light, broken up by the darker contraction furrows.
        float fibre = max(.21,1.+2.13*cords+1.19*pigment);
        brown *= fibre * (.51+.71*smoothstep(-2.8,3.8,iris.y));
        // The collarette catches a thin, uneven crescent of light
        // beneath the pupil, most visible when the iris is in shade.
        float ridge = frill - .97 - .25*pigment - .22*sin(8.*direction.x+angle);
        brown += vec3(.034,.015,.003)*exp(-5.9*ridge*ridge)*fibre*smoothstep(-1.,2.,iris.y);
        brown *= 1.-.76*ring;
        brown *= .45+.55*smoothstep(.0,.54,frill);
        brown += vec3(.018,.007,.002)*smoothstep(.24,.56,cords+pigment);
        brown = mix(vec3(.0026,.0014,.0011),brown,smoothstep(-.043-aa,.043+aa,frill));
        // Cool grey under the clear cornea, warming into fine branches
        // near the two corners. The folds meet at the pink inner mound.
        float corner = smoothstep(7.4,15.9,abs(orbit.x));
        vec3 white = mix(vec3(.358,.341,.314),vec3(.265,.164,.131),corner);
        white *= 1.-vec3(.14,.67,.73)*vessels*smoothstep(5.9,9.3,radius);
        white *= 1.-vec3(.21,.15,.084)*exp(-abs(edge)*1.28);
        float canthus = smoothstep(10.3,13.39,inner+.108*y*y);
        vec2 duct = vec2(inner-13.21,y-1.12);
        float mound = exp(-dot(duct*vec2(.75,1.16),duct));
        float fold = exp(-pow(abs(inner-11.62+.15*y*y),2.)/(.16+aa*aa));
        white = mix(white,vec3(.261,.092,.068)+vec3(.165,.067,.041)*mound,canthus);
        white += vec3(.017,-.013,-.014)*fold;
        white *= 1.-.12*smoothstep(5.8,10.7,inner);
        float shadeEdge = smoothstep(5.5,13.3,abs(orbit.x));
        // In profile the upper lid occludes the curved white before
        // it covers the central dome. Keep the tear film separate.
        float recess = smoothstep(4.1,11.5,radius) * (.31 + .69*abs(slant.x));
        white *= vec3(.94,.96,.99)*(1.-.19*shadeEdge)*(1.-.33*recess);
        // Side light through the thin translucent fold beside the duct.
        white += vec3(.072,.019,.009)*fold*exp(-.64*(y-.9)*(y-.9));
        // Separate the eyelash shadow from the broader upper-lid shade.
        float shade = .64 + .56*seed;
        float light = .34+.66*smoothstep(.0,3.87+shade,upper);
        light *= .76+.24*smoothstep(.0,1.45,lower);
        light *= 1.-.21*exp(-max(upper,0.)*2.6);
        // Break up the shadow under the brow into small groups of lashes.
        float row = inner + .36*sin(.61*inner+8.*seed) + .2*handed;
        float shafts = sin(1.87*row+.62*upper+16.*seed)+sin(3.09*row-1.2*upper);
        light *= 1.-.09*smoothstep(-.27,1.36,shafts)*exp(-.93*max(0.,upper))
                   *(1.-smoothstep(.21,.77,grain));
        float pool = exp(-pow(abs(lower-.22),2.)/(.027+aa*aa)) * inversesqrt(1.+37.*aa*aa);
        // The lower hemisphere of the globe still sees the pavement
        // under the eyelid. The recessed iris sees less of it. Preserve
        // the narrow cast shadow from the lash roots and the dark limbus.
        float skyGap = clearance * smoothstep(.08,.93,upper) * (1.-.53*canthus);
        float returnLight = skyGap*(.16+.21*walkNight)*(1.-.45*recess);
        vec3 colour = mix(white*(light + returnLight*(1.-light)),brown*light,irisMask);
        colour += vec3(.019,.009,.007)*pool*clearance;
        skin.rgb = mix(skin.rgb,colour,wet);
        ocularMask = wet;
        eyeFilm = wet * (1. - smoothstep(5.11,7.3,length(centre)));
        irisFill = irisMask * wet * light * smoothstep(.8,4.,iris.y)*fibre
          * smoothstep(-aa,.53+aa,frill)*(1.-.74*ring);
        // The tangent turns continuously out to the sclera. Blending
        // two radii directly turned the normal back at the limbus and
        // repeated reflections there. Tilt the entire frame with gaze.
        vec2 lean = glance * vec2(.073,.058);
        float apex = ${corneaRadius};
        vec2 slope = centre + apex*lean;
        vec3 dome = normalize(right*slope.x + down*slope.y + front*(apex-dot(lean,centre)));
        float surface = smoothstep(.02,.77,min(upper,lower))*(1.-smoothstep(8.5,12.2,length(centre)));
        corneaNormal = dome;
        corneaWeight = wet*surface;
        irisPoint = centre;
        // Moisture gathers at the foot of the inner fold. The vertical
        // face of that fold remains pink even beside a bright window.
        vec2 spot = duct-vec2(-.33,.22)-.31*vec2(-handed*slant.x,slant.y);
        float lake = exp(-dot(spot,spot)/(.084+aa*aa)) * .084/(.084+aa*aa);
        float foot = fold * exp(-2.3*(y-1.54)*(y-1.54));
        tear += wet*clearance*(.21*foot+.62*lake);

        // Follow the sliding lid in millimetres. Separate a diffuse
        // meniscus from its smaller moving highlight and conserve the
        // line's brightness as either one drops below a pixel.
        float phase = 12.7*seed + 2.33*handed;
        float along = orbit.x - 6.1*slant.x;
        float scallop = .031*sin(1.84*inner+phase)+.017*sin(4.21*inner-phase);
        float bead = (bottom-orbit.y)*max(.64,aperture) - .216 + scallop;
        float depth = .137 + .038*smoothstep(6.,13.,inner);
        float width = depth*depth+aa*aa;
        float film = exp(-bead*bead/width)*depth*inversesqrt(width);
        float ribbon = .52+.27*sin(.72*along+phase)+.19*sin(2.27*along-phase);
        float crest = exp(-bead*bead/(.003+aa*aa))*inversesqrt(1.+333.*aa*aa);
        float glimmer = exp(-.054*(along-3.7)*(along-3.7));
        float arc = smoothstep(.04,.64,span) * (.34 + .66*glimmer);
        tear += wet*clearance*arc*((.135+.41*ribbon)*film
            + (.75+1.18*glimmer)*smoothstep(.38,.94,ribbon)*crest);
      }
      float lashShadow = 1. - smoothstep(.08,.55+aa,abs(orbit.y-top));
      float distanceToFold = orbit.y-top+3.32+.55*e;
      distanceToFold += span*(.93*(abs(vEyeUp.w)-1.5)+.12*handed+.056*sin(1.34*inner));
      float crease = 1. - smoothstep(.11,.62+aa,abs(distanceToFold));
      float hood = 1. - smoothstep(.2,1.85+aa,abs(distanceToFold-.77));
      skin.rgb *= 1. + vec3(.088,.071,.059) * hood * span * (1.-vCut.y);
      float line = exp(-pow(abs(below-4.75-.16*e),2.)/(.24+aa*aa));
      skin.rgb *= 1. - vec3(.056,.081,.099) * span * (1.-vCut.y) * line;
      // Two margins, the pink skin behind the lashes and a wet,
      // scalloped lip in front of it. Neither runs through a closed lid.
      float edge = below-.32;
      float margin = exp(-edge*edge/(.43+aa*aa));
      float joint = exp(-pow(abs(edge-.60),2.)/(.083+aa*aa));
      float lipRoll = exp(-pow(abs(orbit.y-top+.76),2.)/(.31+aa*aa));
      float wetFold = exp(-pow(abs(edge-.04),2.)/(.027+aa*aa));
      float glancing = .71+.23*sin(.86*inner)+.06*sin(4.21*inner);
      float roots = exp(-pow(abs(below-.69),2.)/(.219+aa*aa));
      skin.rgb *= 1.+ends*(.091*lipRoll-.11*wetFold-.084*roots);
      skinGloss += (.21*lipRoll+.19*wetFold*openLid)*ends*glancing;
      skin.rgb = mix(skin.rgb,vec3(.364,.165,.121),.56*margin*ends*openLid);
      skin.rgb *= 1. - ends * (.42 * lashShadow + .19 * crease * (1.-vCut.y) + .083*joint);
    }
  }
`;

// Reflection in the wet globe. The highlight travels across the iris
// independently of the radial pattern, with a different source at night.
export const CORNEA_REFLECTION = /* glsl */ `
if (corneaWeight > 0.) {
  normal = normalize(mix(normal,corneaNormal,corneaWeight));
  vec3 sight = normalize(vViewPosition);
  vec3 ray = reflect(-sight,corneaNormal);
  float blur = clamp(length(footprint)*.15,.005,.42);
  float coat = corneaWeight*(1.-smoothstep(5.3,7.12,length(irisPoint)));
  // Keep the skyline level as the head tilts. Reject the rear
  // hemisphere so the same pane cannot appear twice on one dome.
  vec3 right = normalize(vEyeRight.xyz)*sign(vEyeUp.w);
  vec3 front = cross(right,normalize(vEyeUp.xyz));
  vec3 up = mat3(viewMatrix)*vec3(0.,1.,0.);
  vec3 across = normalize(cross(up,front));
  float altitude = dot(ray,up);
  vec2 pin = vec2(dot(ray,across),altitude);
  float skySide = smoothstep(-.09,.31,dot(ray,cross(across,up)));
  float skylight = smoothstep(.034-blur,.46+blur,altitude-.041*sin(13.*pin.x));
  // A soft opening above the awning and one much smaller bright source
  // inside it. Retain a faint overcast reflection after sundown.
  vec2 pane = pin - vec2(-.321,.362);
  pane.y -= .10*pane.x + .18*pane.x*pane.x;
  pane.x += .13*pane.y;
  float h = max(abs(pane.x)-.204-.074*pane.y,abs(pane.y)-.15);
  float window = 1.-smoothstep(-.021-blur,.045+blur,h);
  float bar = 1.-smoothstep(.005,.021+blur,abs(pane.x+.072));
  float tone = (.37+.63*smoothstep(-.174,.168,pane.y))*(1.-.55*bar);
  float radius = .0032+blur*blur;
  vec2 fleck = pane-vec2(.083,-.018);
  float point = exp(-dot(fleck,fleck)/radius)*.0032/radius;
  float halo = exp(-dot(fleck,fleck)/(.0062+blur*blur))*.0062/(.0062+blur*blur);
  float spread = dot(pane,pane*vec2(.74,1.14));
  float openSky = 1. - .53*clamp(hairCover,0.,1.);
  // A narrow bright core and a soft skirt are filtered separately.
  // At a grazing angle, the upper lid hides the core before its halo.
  glint = coat*openSky*(.014*skylight + skySide*(.078*window*tone
      + .93*point + .12*halo + .019*exp(-spread/.11)))*(1.-.59*walkNight);
  float fresnel = pow(1.-clamp(dot(sight,corneaNormal),0.,1.),3.);
  float edgeSky = .021+.082*skylight+.066*smoothstep(-.43,.04,altitude);
  streetReflection = vec3(.61,.78,1.)*edgeSky*fresnel*corneaWeight*(.85-.53*walkNight)*openSky;
  // A softer return from the far kerb stays visible when a narrowed
  // upper lid covers the sky. It follows the same reflected ray.
  vec2 low = pin - vec2(.207,.046);
  low.x -= .14*low.y;
  float haze = .011+blur*blur;
  float bounce = exp(-dot(low,low*vec2(1.,.31))/haze)*.011/haze;
  streetReflection += vec3(.016,.021,.027)*bounce*coat*skySide*openSky*(1.-.42*walkNight);
  // A broken strip of light under the eaves. Use the same horizon as
  // the sky so the strip slides across the pupil during a head turn.
  float sill = altitude+.014+.038*pin.x;
  float width = .00059+blur*blur;
  float strip = exp(-sill*sill/width)*sqrt(.00059/width);
  float posts = (.53+.47*sin(24.*pin.x+1.6*sin(8.*pin.x)))*(1.-smoothstep(.023,.14,blur));
  streetReflection += vec3(.014,.012,.009)*strip*(.14+.86*posts)*coat*skySide*openSky
      * (1.-smoothstep(.33,.85,abs(pin.x)));
  // The lower iris catches light transmitted past the pupil. Keep
  // the radial texture in this return, including under a shop canopy.
  streetReflection += vec3(.055,.026,.009)*irisFill*openSky;
  // The luminous band of opposite windows follows the horizon. A
  // clear pane and the warm bulb behind it travel over the *dome*,
  // losing peak intensity as a pixel grows wider than the image.
  vec2 lantern = pin - vec2(.16,.16);
  float variance = .0038 + blur*blur;
  float wick = exp(-dot(lantern,lantern)/variance) * .0038/variance;
  float shade = exp(-dot(lantern*vec2(1.8,.76),lantern)/(.038+blur*blur));
  streetReflection += (vec3(.83,.64,.45)*wick + vec3(.066,.047,.038)*shade)
    * coat * openSky * skySide * walkNight;
  // Place the warm reflection in the direction of the actual shop.
  // A longer sign and a shorter, softer echo curve over the cornea.
  float power = length(vWindowLight);
  if (power > .001) {
    vec3 source = vWindowLight/power;
    vec3 delta = ray-source;
    vec3 horizontal = cross(up,source);
    horizontal *= inversesqrt(max(.0001,dot(horizontal,horizontal)));
    vec2 shop = vec2(dot(delta,horizontal),dot(delta,cross(source,horizontal)));
    float gap = dot(delta,delta);
    float core = .009+blur*blur;
    amberGlint = coat*(.38*exp(-gap/core)*.009/core+.076*exp(-gap/.116));
    float spreadX = .0024+blur*blur;
    float tube = exp(-shop.x*shop.x/spreadX);
    tube += .31*exp(-(shop.x-.111)*(shop.x-.111)/spreadX);
    float signLight = tube*exp(-shop.y*shop.y/.052)*inversesqrt(1.+416.*blur*blur);
    streetReflection += vec3(.15,.069,.048)*signLight*coat*power*walkNight
        * (1.-smoothstep(.31,.72,gap));
  }
}
`;
