import { ACTORS } from '../driver-actors';

// Radius in mm after fitting the lid aperture, then the brown pigment
// in linear light. Use stable portrait order across race and replay seats.
const irises = {
  [ACTORS.aki]:    [6.68, .074, .033, .017],
  [ACTORS.ren]:    [6.37, .057, .025, .014],
  [ACTORS.mei]:    [6.58, .062, .026, .013],
  [ACTORS.daichi]: [6.09, .065, .034, .019],
  [ACTORS.yui]:    [6.42, .051, .022, .011],
  [ACTORS.jun]:    [6.05, .047, .023, .015],
  [ACTORS.rei]:    [6.49, .060, .029, .018],
  [ACTORS.toru]:   [6.13, .041, .020, .014],
} as const;

// Use the same light and ripple across the two meshes at the lower
// margin. The meniscus is anchored to the lid while the reflected sky
// travels along it. The strip narrows wherever the lashes touch.
export const TEAR_RIM = /* glsl */ `
  float wave = .81*rimX + .64*sin(.51*rimX+soraSlot) + 1.37*rimSide;
  float pool = smoothstep(4.2,9.6,-rimX);
  float lineAt = .082 + .038*sin(wave) + .017*sin(3.3*wave) + .046*rimView.y;
  float radius = .061 + .036*pool;
  float area = radius*radius+.33*rimPixel*rimPixel;
  float lineDist = rimY - lineAt;
  float sharp = exp(-lineDist*lineDist/area)*radius*inversesqrt(area);
  float face = .22*rimSide*rimX + rimView.x;
  float openSky = smoothstep(-.36,.84,sin(wave+face)+.56*cos(2.8*wave-face));
  float breakUp = smoothstep(.42,.99,openSky)*(.66+.34*sin(4.6*wave));
  vec3 windowLight = mix(vec3(.56,.71,.83),vec3(.107,.158,.26),night);
  vec3 tearLight = (windowLight+.83*street)*sharp*(.006+.17*breakUp+.042*pool);
`;

/** Corneal shell of the seated driver. Fit each edge separately to the
 * visible contact of the eyelid and the actual globe. Distances within
 * this shader are in millimetres about the two eye joints. */
export const DRIVER_EYES = /* glsl */ `
  float side = sign(soraPart.x + .35277);
  vec2 q = vec2(abs(soraPart.x+.35277)-.03152,soraPart.y-1.0858)*1000.;
  vec2 edges = eyeEdges(q.x);
  float top = edges.x, low = edges.y;
  float seam = mix(low,top,.14);
  float upper = mix(top-.49,seam,driverClosure());
  float lower = mix(low+.17,seam,driverClosure()) + 1.4*cheekSquint()*(1.-soraLook.w);
  float aa = clamp(.42*length(fwidth(q)),.028,2.6);
  float fine = 1.-smoothstep(.24,.88,aa);
  float clear = smoothstep(-aa,aa,min(upper-q.y,q.y-lower))*(1.-smoothstep(.88,.998,soraLook.w));

  // Undo the posed head rotation for the pupil, but keep reflected
  // glass, pillars and street lights fixed in the sprung cabin.
  vec3 cabinView = normalize(vViewPosition) * mat3(viewMatrix)*mat3(soraCabinFrame);
  vec3 eyeView = cabinView;
  vec2 headAngle = soraBearing.zw;
  vec2 cs = 1.-.5*headAngle*headAngle;
  eyeView.xy = eyeView.xy*mat2(cs.y,headAngle.y,-headAngle.y,cs.y);
  eyeView.yz = eyeView.yz*mat2(cs.x,headAngle.x,-headAngle.x,cs.x);
  eyeView.xz = eyeView.xz*mat2(soraLook.x,-soraLook.y,soraLook.y,soraLook.x);
  vec2 localEye = vec2(side*q.x,q.y-1.43);
  vec2 centre = vec2(soraLook.z*1000.,soraBearing.y);
  vec2 surfaceAt = localEye-centre;
  #ifdef SORA_SEATED_CAST
    const vec4 portraits[${Object.keys(irises).length}] = vec4[](
      ${Object.values(irises).map(row => 'vec4(' + row.join(',') + ')').join(',\n      ')}
    );
    vec4 stroma = portraits[clamp(int(soraActor),0,portraits.length()-1)];
    if (soraActor >= 0.) {
      // Invert the nonuniform aperture fit and outer corner rise.
      // Keep the gaze centre fixed. The wet dome and iris stay round
      // together as the upper lid rolls over them.
      surfaceAt.y = (surfaceAt.y*soraFeatures.y + surfaceAt.x*side*soraFeatures.z/12. + lidOffset(q))
        / soraFeatures.x;
    }
  #endif
  vec2 slant = eyeView.xy - centre*.071;
  float dome = 1.-smoothstep(3.2,8.1,length(surfaceAt));
  // The pigment sits behind the polished surface. Use the outer
  // iris as the pivot so the pupil appears recessed at grazing angles.
  float vault = max(0.,1.-.028*dot(surfaceAt,surfaceAt));
  vec2 at = surfaceAt - (.93+.63*dome+.34*vault*vault)*slant;
  at += .31*slant*dot(at,slant);
  float r = length(at);
  float seed = fract(.618034*soraSlot+.427);
  float pupilSize = 2.24+1.12*night+.37*seed;
  float limbus = 5.91+.18*(seed-.5);
  #ifdef SORA_SEATED_CAST
    if (soraActor >= 0.) {
      limbus = stroma.x/soraFeatures.x;
      pupilSize = limbus*(.451+.141*night+.056*(seed-.5));
    }
  #endif
  float distanceToEdge = r-limbus;
  float angle = atan(at.y,at.x+.00001);
  float radial = clamp((r-pupilSize)/(limbus-pupilSize),0.,1.);
  float spin = side*1.79+seed*14.77;
  vec2 axis = vec2(cos(spin),sin(spin));
  vec2 ray = mat2(axis,vec2(-axis.y,axis.x))*at/max(r,.03);
  float footprint = max(.015,.5*length(fwidth(at)));
  float rays = .048*sin(31.*angle+1.6*r) + .062*sin(53.*angle-.58*r);
  vec2 tissue = vec2(.48+fine*rays,.47);
  vec2 depthTissue = vec2(.48,.47);
  float veins = 0.;
  if (soraIrisReady>.5 && footprint<1.63) {
    // Hold the collarette and the limbal ring in place as the
    // pupil adapts. Vessels are attached to the sclera instead.
    vec2 uvIris = .5+ray*(2.24+3.81*radial)/14.;
    tissue = textureLod(soraIris,uvIris,log2(max(1.,footprint*46.))).rg;
    #ifdef SORA_SEATED_CAST
      if (soraActor >= 0. && footprint < .29 && abs(radial-.5)<.5) {
        // A second layer of the same stroma shows through the gaps
        // in the surface fibres. The two layers separate in profile.
        // Use a different sector in each eye and taper the displacement
        // to zero at the moving pupil and fixed outer rim.
        float arch = 4.*radial*(1.-radial);
        vec2 deep = ray*(2.24+3.81*radial)
          - arch*(.28*mat2(axis,vec2(-axis.y,axis.x))*slant+.31*(tissue.x-.48)*ray);
        vec2 underUV = .5+vec2(-deep.y,deep.x)*side/14.;
        depthTissue = textureLod(soraIris,underUV,log2(max(1.,footprint*64.))).rg;
      }
    #endif
    vec2 wetAt = vec2(q.x-.71*centre.x*side,(q.y-1.+1.38*(seed-.5))*side);
    veins = textureLod(soraIris,clamp(.5+wetAt/vec2(32.,16.),.01,.99),
                         log2(max(1.,footprint*34.))).b;
  }
  vec2 fibre = tissue-vec2(.48,.47);
  float outer = distanceToEdge+.29*fibre.x+.045*fibre.y;
  float iris = 1.-smoothstep(-.31-aa,.42+aa,outer);
  float fringeCut = (.018*sin(angle*23.+1.3*fibre.x)+.012*sin(angle*47.+seed))*fine;
  float edge = r-pupilSize+.11*fibre.x+fringeCut;
  float pupil = 1.-smoothstep(-.084-aa,.072+aa,edge);
  float ring = smoothstep(-1.08,-.12,outer);
  float web = max(.19,1.+2.02*fibre.x+1.68*fibre.y);
  // Radial striae show beneath the clear coat. Attenuate the finer
  // group before it contracts below two screen samples at the pupil.
  float reach = 1.-smoothstep(.066,.23,footprint);
  float striae = sin(126.*angle + 7.*fibre.x + 1.5*sin(29.*angle+.6*r));
  web *= 1. + .116*striae*reach*smoothstep(1.9,3.1,r);
  float foldLine = .98+.14*sin(angle*8.+1.6*sin(angle*5.))+.22*fibre.y;
  float brass = exp(-pow(abs(edge-foldLine)*2.4,2.));
  vec3 brown = mix(vec3(.052,.021,.011),vec3(.095,.041,.017),seed);
  #ifdef SORA_SEATED_CAST
    if (soraActor >= 0.) {
      brown = stroma.yzw;
      // The collarette divides the two muscle zones in the baked
      // field at 3.58 mm. It moves with dilation, as do its crypts.
      float collar = 3.81*radial-1.34 + .17*sin(8.*angle+spin)
        + fine*(.32*fibre.y+.19*fibre.x);
      float amber = smoothstep(-.17,.25,fibre.y+.43*fibre.x);
      brass = exp(-collar*collar/(.135+footprint*footprint))*(.13+.58*amber);
      float socket = 1.-smoothstep(-.26,.04,fibre.y+.38*fibre.x);
      vec2 bed = depthTissue-vec2(.48,.47);
      float recess = reach*smoothstep(.02,.19,radial)*(1.-smoothstep(.78,.98,radial));
      float below = (.83*bed.x+.72*bed.y)*recess;
      web = clamp(.72*web+.22 + below*(.48+.65*socket),.26,1.52);
      // More pigment at the pupil, less at the broken amber frill.
      // The outer iris is seen through the milky edge of the cornea.
      brown *= mix(vec3(.68,.63,.59),vec3(.94,.99,1.03),smoothstep(-1.,.05,collar));
      brown *= 1.+vec3(.42,.23,.11)*recess*(fibre.y-bed.y);
      ring *= .82+.09*seed;
    }
  #endif
  brown *= (.41+.78*smoothstep(-2.41,3.1,-at.y)) * web;
  brown += vec3(.029,.015,.005)*brass*web;
  // A warmer return near the lower collarette, broken up by pigment.
  brown += vec3(.019,.008,.002)*web*exp(-.68*abs(edge-.95))*smoothstep(.5,3.4,-at.y);
  // Dark pockets in the collarette have a fine lit lip facing
  // the windscreen. Keep its angular thickness stable through dilation.
  float hollow = smoothstep(.05,.24,-fibre.y-.38*fibre.x)*brass;
  brown *= 1. + reach*(.52*fibre.x-.31*hollow);
  brown += vec3(.022,.009,.003)*brass*reach*smoothstep(.14,.35,fibre.x-fibre.y);
  brown *= (1.-.76*ring) * (.49+.51*smoothstep(.0,.62,edge));
  brown = mix(brown,vec3(.0018,.0011,.0012),pupil);

  float corner = smoothstep(5.4,11.9,abs(q.x-.84));
  float inner = -q.x+.075*q.y*q.y;
  float duct = smoothstep(7.36,9.25,inner);
  float flare = exp(-abs(outer)*1.63);
  vec3 white = mix(vec3(.397,.37,.345),vec3(.202,.125,.103),corner);
  white *= 1.-vec3(.23,.15,.082)*flare;
  float capillary = (.65*veins+.35*sqrt(max(0.,veins)))*smoothstep(5.3,7.34,r);
  white *= 1.-vec3(.076,.67,.57)*capillary;
  white *= 1.+fine*(.015*sin(q.x*3.+q.y)*sin(q.y*6.1-q.x)+.046*sin(q.y*1.7+q.x*.33));
  white += vec3(.024,.014,.007)*fine*smoothstep(5.9,10.,abs(q.x))*sin(.77*q.x+.38*q.y);
  white *= 1.+.048*(veins-.12)*fine;
  white += vec3(.016,.004,.003)*smoothstep(6.,10.,abs(q.x));
  white *= vec3(.88,.90,.94) * (1. - .16*corner);
  #ifdef SORA_SEATED_CAST
    if (soraActor >= 0.) {
      // Soft, slightly cool transition from the dark limbus through
      // the translucent sclera. Let vessels fade under the edge.
      float haze = 1.-smoothstep(-.15,1.14+.35*aa,outer+.16*fibre.y);
      white *= 1.-vec3(.41,.34,.27)*haze;
      white += vec3(.018,.007,.004)*capillary;
      // Warm transmitted light at the ends of the palpebral fissure
      // gives way to a cooler band where the sclera meets the iris.
      float through = smoothstep(5.7,9.8,abs(q.x))*(1.-haze);
      white *= mix(vec3(1.04,1.01,.98),vec3(1.15,.99,.89),through);
      brown += vec3(.011,.015,.02)*smoothstep(-1.,-.03,outer)*fine;
    }
  #endif
  float flesh = exp(-.81*pow(abs(inner-9.54),2.)-1.47*pow(abs(q.y+.66),2.));
  white = mix(white,vec3(.18,.061,.044)+vec3(.112,.043,.031)*flesh,duct);
  // The pink inner mound is sheltered from the sky. Light reaches
  // the small fold on its outer edge and just the top of the tear.
  float foldAt = inner-8.63+.126*(q.y+.24)*(q.y+.24);
  float plica = exp(-foldAt*foldAt/(.052+aa*aa))*smoothstep(6.,8.6,inner);
  float ductShade = exp(-pow(abs(inner-9.16)*3.2,2.));
  white *= 1.-.22*ductShade;
  white += vec3(.075,.034,.029)*plica;
  // Urumi stores the slope and height of the folded inner corner
  // in a fixed eye frame. Only the tear strip below travels with the lid.
  float lacrimal = 0.;
  vec2 pocketNormal = vec2(0.);
  if (soraLakeReady>.5 && q.x < -5.96 && fine>.0) {
    vec2 uv = vec2((q.x+11.7)/6.,(q.y+2.5)/6.);
    vec3 sampleAt = textureLod(soraLake,clamp(uv,vec2(.042),vec2(.958,.712)),
                                log2(max(1.,aa*84.))).rgb;
    pocketNormal = (sampleAt.xy-.5)*vec2(side,1.)/.55;
    float relief = (sampleAt.b-.125)/.84;
    lacrimal = fine*smoothstep(6.61,8.81,inner);
    float red = smoothstep(.006,.29,relief);
    float lambert = clamp(dot(pocketNormal,vec2(-.38,.67)), -.58,.58);
    vec3 mound = mix(vec3(.226,.093,.079),vec3(.435,.147,.096),red);
    mound *= 1.+.92*lambert+.34*relief-.27*ductShade-.69*capillary;
    white = mix(white,mound,lacrimal*.86);
  }
  float gap = upper-q.y;
  float lowerGap = q.y-lower;
  float under = smoothstep(.04,3.52,gap);
  float shade = (.34+.64*under)*(.61+.39*smoothstep(.02,1.53,lowerGap));
  shade *= (1.-.31*corner)*(1.-.33*exp(-2.76*max(0.,gap)));
  // A thin penumbra below each group of upper lashes, strongest
  // where the light grazes the fold. The lower margin is translucent.
  float fringe = sin(2.1*q.x+.47*side+.64*gap)+.66*sin(4.52*q.x-.26*gap);
  shade *= 1.-.16*exp(-max(0.,gap)*1.14)*smoothstep(-.58,1.42,fringe)*fine;
  #ifdef SORA_SEATED_CAST
    // Reflected daylight from the dash reaches the lower iris, even
    // under a fringe. Retain the dark upper rim cast by the lid.
    if (soraActor >= 0.) {
      float spill = smoothstep(.25,2.65,gap);
      shade += (1.-shade)*(.12+.23*spill)*(1.-.5*corner)*(1.-.55*night);
      shade *= 1.-.24*exp(-max(0.,lowerGap)*2.65);
      // Occlusion grows over the whole globe when the lids approach.
      // Keep the strongest penumbra on the recessed iris.
      float aperture = smoothstep(.24,4.76,upper-lower);
      shade *= (.63+.37*aperture)*(1.-.22*iris*(1.-spill));
    }
  #endif
  vec3 colour = mix(white,brown,iris)*(incident+dash)*shade;

  // The tear film is convex. Its normal changes quickly across the
  // cornea, then more gently around the sclera, with no slope reversal.
  vec2 slope = surfaceAt * (.075+.054*inversesqrt(1.+dot(surfaceAt,surfaceAt)*.034));
  vec3 wetNormal = normalize(vec3(slope+centre*.075,1.));
  wetNormal.xz = driverTurn(wetNormal.xz);
  wetNormal = tiltHead(wetNormal);
  vec3 reflected = reflect(-cabinView,wetNormal);
  vec2 glass = reflected.xy/max(.2,reflected.z);
  #ifdef SORA_SEATED_CAST
    // Each cornea sees the near windscreen and its pillars from a
    // slightly different origin. Distant lights keep their direction.
    if (soraActor >= 0.) glass.x += .043*side;
  #endif
  float rimFade = smoothstep(.11,.53,reflected.z);
  float blur = .017+.41*aa;
  float horizon = glass.y+.091*glass.x+.17*glass.x*glass.x-.187;
  float pane = (1.-smoothstep(.72-blur,.84+blur,abs(glass.x-.04))) *
    smoothstep(-blur,.055+blur,horizon)*(1.-smoothstep(.386,.44+blur,horizon))*rimFade;
  float sideLight = (1.-smoothstep(.11,.235+blur,abs(reflected.x+.795))) *
    (1.-smoothstep(.21,.31+blur,abs(reflected.y-.14))) * smoothstep(.08,.34,reflected.z);
  // Two panes and a narrow strip of the road beneath the mirror.
  float mirror = (1.-smoothstep(.14,.19+blur,abs(glass.x-.24))) *
    smoothstep(.28,.39+blur,horizon);
  pane *= 1.-.84*mirror;
  float edgeLight = exp(-abs(horizon-.042)*19.)*smoothstep(.15,.72,abs(glass.x));
  vec3 skyLight = mix(vec3(.44,.65,.88),vec3(.125,.182,.32),night);
  vec2 glint = reflected.xy - vec2(-.394,.318);
  float spread = .00065+.044*aa*aa;
  float energy = .00079;
  #ifdef SORA_SEATED_CAST
    if (soraActor >= 0.) {
      // A sloping break in the light above the windscreen trim,
      // clipped by the upper lid. Integrate its energy at a distance.
      glint += vec2(.038*side,.033);
      glint.y += .28*glint.x;
      glint *= vec2(.73,1.37);
      spread += .00128;
      energy = .0036*(1.-.87*night)*smoothstep(.07,1.74,gap);
    }
  #endif
  float catchLight = exp(-dot(glint,glint)/spread)*(energy/spread)*rimFade;
  float glow = exp(-dot(glint,glint)*23.)*rimFade;
  // A narrow mirror stem, mullions and roof trim interrupt the sky.
  float post = 1.-smoothstep(.011,.025+blur*.5,abs(glass.x-.158));
  float trim = smoothstep(.05,.41,horizon)*(1.-.83*post);
  pane *= (.21+.79*trim)*(.84+.16*cos(7.*glass.x));
  // A pillar, roof edge and tree silhouettes break up the
  // skylight into darker panes. Keep the lash shadows in lid space.
  float lip = glass.y-.237+.076*glass.x+.15*glass.x*glass.x;
  float leaves = .017*sin(glass.x*85.+1.47*sin(glass.x*17.))+.033*sin(29.*glass.x);
  float peaks = .048+.036*cos(glass.x*9.4)+.053*sin(glass.x*16.7);
  float trees = smoothstep(-blur,blur,lip-peaks-leaves*fine);
  float pillar = smoothstep(.012,.024+blur,abs(glass.x+.53-.26*lip));
  float lashGap = q.x+.27*gap*side+.25*sin(.68*q.x);
  float wisps = smoothstep(-.22,.51,sin(9.8*lashGap)+.71*sin(17.*lashGap));
  float lashes = (1.-smoothstep(.03,2.18,gap))*fine*(.125+.32*wisps);
  pane *= (.24+.76*trees)*(.19+.81*pillar)*(1.-lashes);
  vec3 polish = skyLight*(pane*(.084+.031*edgeLight)+sideLight*.051+glow*.044);
  polish += (skyLight+vec3(.29,.23,.161)+.43*street)*catchLight;
  // A small secondary light, offset across the bevel of the window.
  vec2 secondGlint = glint+vec2(.063,-.008);
  float pin = exp(-dot(secondGlint,secondGlint)/(.27*spread))*(.00068/spread);
  #ifdef SORA_SEATED_CAST
    if (soraActor >= 0.) {
      pin = 0.;
      // The rim of the reflected window breaks around the pillar
      // and the moving fringe of the lid. Avoid a second white dot.
      float grazing = 1.-clamp(dot(cabinView,wetNormal),0.,1.);
      float reflection = .65+1.47*grazing*grazing;
      // The curving film spreads a dimmer return around the small
      // clear break in the windscreen. Retain the bright core in daylight.
      polish *= mix(reflection,1.,smoothstep(.027,.31,catchLight))
        * (.57+.43*pillar)*(1.-.81*lashes);
      polish += vec3(.10,.108,.121)*glow*(1.-night)*(.18+.32*catchLight);
    }
  #endif
  polish += vec3(.165,.161,.147)*pin*rimFade*fine;
  // The far edge of the side window and the lower windscreen trim
  // make two much dimmer, elongated returns on the damp surface.
  vec2 sill = reflected.xy-vec2(.46,.178);
  sill.y += .215*sill.x;
  float strip = exp(-dot(sill,sill*vec2(126.,1980.)))*rimFade;
  float arc = glass.y+.064+.091*glass.x-.154*glass.x*glass.x;
  float rail = exp(-arc*arc*449.)*exp(-4.4*glass.x*glass.x)*rimFade;
  polish += (skyLight*(.066*strip+.006*rail)+street*.069*strip)*fine;
  vec3 movingLight = vec3(0.);
  vec3 inCar = cameraPosition-vViewPosition*mat3(viewMatrix);
  for (int i=0;i<4;i++) {
    vec4 lamp = layerStreetLights[i];
    if (lamp.w <= 0.) continue;
    vec3 delta = (lamp.xyz-inCar)*mat3(soraCabinFrame);
    float d2 = max(1.,dot(delta,delta));
    float align = max(0.,dot(reflected,delta*inversesqrt(d2)));
    movingLight += layerStreetColour * lamp.w * (11./(12.+d2)) *
      (.09*pow(align,46.)+.71*pow(align,310.));
  }
  #ifdef STANDARD
    if (fine > .0 && clear > .0 && cabinOwner.w > .0 && distance(soraCabinFrame[3].xyz,cabinOwner.xyz)<.2) {
      // Trace the convex tear film through the actual cabin once per
      // pixel. Both the lamp and the elongated bank of shop windows
      // vanish behind the swept pillars, belt line and headrests.
      float bounce;
      float path = paneTransmission(p,reflected,bounce)*cabinAperture(reflected);
      movingLight *= mix(1.,path,fine);
      if (path>.0) {
        for (int i=0; i<cabinSource.length(); i++) {
          if (cabinSource[i].w < .5) continue;
          vec3 toSource = normalize(cabinSource[i].xyz-p);
          vec3 distanceToRay = reflected-toSource;
          bool shop = i>=4;
          vec3 extent = shop ? vec3(29.,155.,29.) : vec3(316.);
          float arc = dot(distanceToRay*extent,distanceToRay);
          float footprint = 1.+(shop ? 4. : 15.)*aa*aa;
          float core = exp(-arc/footprint)/footprint;
          movingLight += cabinFlux[i]*(shop ? .27 : .64)*core*path*fine;
        }
      }
    }
  #endif
  polish += movingLight;
  #ifdef SORA_SEATED_CAST
    // The bottom lid hides the road reflection before it meets the
    // upper lid. Only the separate reflection on the rim survives.
    if (soraActor>=0.) polish *= smoothstep(.02,.47,lowerGap)*
      smoothstep(.15,1.72,upper-lower);
  #endif
  colour += polish * (.29+.77*dome) * smoothstep(.0,.83,gap) * (1.-.69*corner);
  // The meniscus pools on the lower rim. Its thin top edge picks
  // up the open sky in broken segments, with a broader pink return.
  float ripple = lowerGap-.176+.024*sin(q.x*2.3+side)+.013*sin(q.x*4.18-seed);
  float wet = exp(-ripple*ripple/(.012+aa*aa))*inversesqrt(1.+83.*aa*aa);
  float sparks = .5+.5*sin(1.236*q.x+.5*sin(2.31*q.x)+seed*5.);
  #ifdef SORA_SEATED_CAST
    if (soraActor >= 0.) {
      float rimX = q.x, rimY = lowerGap, rimSide = side, rimPixel = aa;
      vec2 rimView = cabinView.xy;
      ${TEAR_RIM}
      float fade = 1.-smoothstep(8.6,11.42,abs(q.x-1.));
      colour += tearLight*fade*(1.-driverClosure())*fine;
      // Let the returning edges of the lake map read through the
      // broken reflection. Keep the stationary pink line subordinate.
      wet *= .22;
      sparks = .13+.36*breakUp;
    }
  #endif
  colour += vec3(.098,.041,.035)*exp(-3.4*abs(lowerGap-.22))*(.54+.46*fine);
  float canthus = smoothstep(9.07,11.13,abs(q.x-1.));
  wet *= 1.-.86*canthus;
  colour += wet*vec3(.19,.205,.213)*(.032+.19*pow(sparks,4.))*(1.-.56*corner)*fine;
  vec2 pool = vec2(foldAt-.23, q.y+.48)-.52*slant;
  float bead = exp(-dot(pool,pool)/(.038+aa*aa))/(1.+26.*aa*aa);
  float film = smoothstep(.06,.74,upper-lower)*(1.-driverClosure());
  if (soraLakeReady>.5 && fine>.0) {
    if (lowerGap > -.33 && lowerGap < .32) {
      vec2 uv = vec2((q.x+11.)/24.,.875+lowerGap/3.84);
      vec3 layer = textureLod(soraLake,uv,log2(max(1.,aa*29.))).rgb;
      float slopeY = (layer.g-.5)/.55;
      float wave = slopeY-.28-.11*eyeView.y+.059*sin(1.29*q.x+side);
      float line = exp(-wave*wave/(.004+aa*aa*1.75));
      float reflectedSky = smoothstep(.091,.35,slopeY);
      float relief = smoothstep(.124,.32,layer.b);
      float glimmer = .27+.49*sparks+.31*sin(q.x*.82);
      #ifdef SORA_SEATED_CAST
        // Avoid adding the whole strip of sky twice where the
        // moving meniscus overlaps the baked tear film.
        if (soraActor >= 0.) glimmer = max(0.,glimmer)*(.24+1.53*sparks);
      #endif
      colour += (1.-smoothstep(.02,.285,aa))*relief*glimmer*
        (skyLight*(.069*reflectedSky+.174*line)+street*.13*line)*(1.-driverClosure());
    }
    if (lacrimal > .0) {
      vec2 d = pocketNormal-.33*eyeView.xy-vec2(-.073,.216);
      float gleam = exp(-dot(d,d)/(.009+.49*aa*aa));
      float glisten = exp(-dot(d,d)*14.);
      colour += (vec3(.12,.092,.081)*gleam + skyLight*.042*glisten)
        *lacrimal*film*smoothstep(.08,.6,gap);
    }
  }
  colour += film*vec3(.25,.185,.159)*(.28*plica*flesh+.48*bead);
  colour += film*wet*pow(sparks,8.)*(.125*skyLight+.042*street);
  float curl = smoothstep(-.3,1.2,abs(gap+1.74+.96*soraLook.w));
  float roll = exp(-.16*(q.y-1.55)*(q.y-1.55));
  vec3 fold = vec3(.47,.235,.164)*(.54*incident+.023+.2*dash);
  #ifdef SORA_SEATED_CAST
    // The exposed sliver at the two corners meets the rolling lid.
    if (soraActor >= 0.) fold *= 1.+.91*smoothstep(.22,.95,driverClosure());
  #endif
  fold *= (.85+.21*roll)*(.89+.11*curl)*(1.-.18*corner);
  // A rolling crease and the small radial folds at the outer canthus
  // move with the lid instead of staying fixed on the cornea.
  float furrow = exp(-2.65*abs(gap + 1.27 + .36*sin(q.x*.49)));
  float wrinkle = sin(7.6*q.y+q.x*.32+sin(q.x*.93))*sin(q.x*2.1+q.y*.53);
  fold *= 1.-.18*furrow + fine*(.025+.045*corner)*wrinkle;
  // Sample an unobstructed patch of the same skin study for the
  // moving lids. Its grain follows the margin during a blink.
  if (clear < 1. && fine > 0.) {
    float lidGrain;
    vec2 tissue = vec2(side*(37.+q.x*.92),29.+.78*gap);
    fold = skinDetail(fold,tissue,mod(soraSlot,6.),aa*1.68,.76*fine,0.,lidGrain);
    fold *= .91 + .14*smoothstep(.16,2.6,abs(gap)) + .27*lidGrain;
  }
  // Ease the opening into the two canthi. Otherwise the exposed
  // end of the globe meets the vertical cut of the lid all at once.
  vec2 end = vec2(q.x-1.04,q.y-seam);
  float tip = smoothstep(10.03,11.5,abs(end.x)+.33*abs(end.y));
  float line = 1.-smoothstep(.078,.374+aa,abs(gap));
  float eyelidShade = smoothstep(.0,1.56,q.y-low)*smoothstep(.0,1.86,top-q.y);
  vec3 surface = mix(fold,colour,clear)*(1.-.67*line);
  surface *= 1.-(.27-.21*soraLook.w)*(1.-eyelidShade);
  vec3 shadeAtTip = vec3(.407,.191,.141)*(.264*incident+.042+.145*street);
  surface = mix(surface,shadeAtTip,.84*tip);
  #ifdef SORA_SEATED_CAST
    if (soraActor >= 0.) {
      // At full closure the last visible triangles of the corneal
      // shell are surrounded by skin. Carry the colour of the rim
      // over them, leaving the open tear pool further inboard.
      float seal = smoothstep(.71,.98,driverClosure());
      float distanceAlong = abs(end.x)+.31*abs(end.y);
      float join = smoothstep(9.9-.81*seal,11.04-.42*seal,distanceAlong);
      vec3 corner = canthusTint(q.x,fract(.618*soraSlot))*lidIrradiance(night,street);
      surface = mix(surface,corner,join);
    }
  #endif
  gl_FragColor.rgb = surface / soraEnamel.x;
`;
