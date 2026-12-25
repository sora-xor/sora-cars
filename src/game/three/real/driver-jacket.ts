import { ACTORS } from '../driver-actors';

/** Pattern fitted to the seated driver's original casualsuit01. In its
 * 2048-square sheet the body ends at x=699, the two sleeve pieces begin
 * at x=1478, and the turned collar occupies the gap between them. */
export const jacketPattern = {
  collarBand: [1040, 1460], sleeveStart: 1460, size: 2048,
  zipTop: .855, crest: [.082, .812, .031],
  webbingHalf: .0235, webbingAxis: [.735,.6762,.035], webbingAt: [.782,-.012],
} as const;

// Measured in the seated suit. The sides of the neck opening run back
// towards the turned collar, so continue the front down the sloping chest.
export const shirtFront = {
  neck: [.859,-.063], slope: .38,
  jacket: [.046,.27], vest: [.044,.38], suit: [.041,.31],
  knot: [.016,.009,.025],
} as const;

// Crew necks bridge the gap between the skin mesh and the existing
// V-shaped coat opening. All coordinates use the unposed seat frame.
export const neckBinding = {
  bottom: .837, top: .926, back: -.196, front: -.036, half: .070,
  jersey: .881, dark: .892, roll: .007, curve: 8.6,
} as const;

const ivory = 'vec3(.84,.777,.652)';
const navy = 'vec3(.016,.021,.038)';
const blouse = 'vec3(.202,.286,.411)';
const roles = Object.entries(ACTORS).map(([name,id]) => `bool ${name} = soraActor == ${id}.;`).join('\n    ');

/** Only skin inside the neck opening receives the underlayer. Use the
 * same dyed cotton on both meshes, including the rounded rib binding. */
export const DRIVER_UNDERSHIRT = /* glsl */ `
  #ifndef USE_ALPHATEST
  if (soraActor >= 0. && soraPart.y > ${neckBinding.bottom} && soraPart.y < ${neckBinding.top}
      && soraPart.z > ${neckBinding.back} && soraPart.z < ${neckBinding.front}
      && abs(soraPart.x+.3528) < ${neckBinding.half}) {
    ${roles}
    float x = soraPart.x+.3528, side = abs(x), y = soraPart.y;
    float aa = max(.00016,.51*pixel);
    bool pale = aki || mei || daichi;
    float rimY = (pale ? ${neckBinding.jersey} : ${neckBinding.dark}) + ${neckBinding.curve}*x*x;
    if (rei) rimY = .864+.86*side;
    if (toru) rimY = .890+.57*side;
    float binding = rimY-y;
    float insert = smoothstep(-aa,aa,binding)*(1.-smoothstep(.917,${neckBinding.top},y));
    vec3 cotton = rei ? ${blouse} : pale || toru ? ${ivory} : ${navy};
    float grain = gloveGrain(vec2(x,y)*vec2(533.,658.),pixel);
    float welt = gloveLine(binding-.5*${neckBinding.roll},.5*${neckBinding.roll},aa);
    float rib = sin(2150.*x)*(1.-smoothstep(.00058,.0021,pixel));
    cotton *= .93+.14*grain + welt*(.10+.07*rib) - .39*gloveLine(binding-${neckBinding.roll},.0012,aa);
    if (toru) {
      // Carry the top of the knot up to the collar between the points.
      float d = .890-y;
      float silk = side - mix(.009,${shirtFront.knot[0]},smoothstep(0.,.031,d));
      float stripe = gloveLine(mod(d+.66*x,.019)-.0095,.0014,aa);
      vec3 tie = mix(vec3(.012,.023,.05),vec3(.26,.065,.033),stripe);
      cotton *= 1.-.46*gloveLine(silk-.002,.004,aa);
      cotton = mix(cotton,tie,1.-smoothstep(-aa,aa,silk));
    }
    shadow = mix(shadow,.63,insert);
    bounce *= 1.-.78*insert;
    complexion = mix(complexion,cotton,insert);
  }
  #endif
`;

// Upper arm coordinates on casualsuit01. Each sleeve has a separate
// island. The left carries the club roundel above the rolled edge.
export const sleevePattern = {
  patch: [1627,1562], metresPerTexel: [.00081,.00094], radius: .028, small: .018,
  leftRoll: 1676, rightRoll: 620,
} as const;

export const bib = {
  strap: .084, half: .019, buckle: .836, width: .120, top: .812,
  crest: [.087,.766,.017],
} as const;

// The red mechanic's bib in bubble-dispatch-run, under the black belt.
// A short doubled tab loops around each nickel adjuster.
const coveralls = /* glsl */ `
    float strap = side - ${bib.strap} - .104*(y-${bib.top}) + .0024*sin(30.*y+chest);
    float high = y - ${bib.top} + .008*cos(20.*side) + .18*(z+.018);
    float width = ${bib.width} - .024*smoothstep(-.058,.015,high);
    float cut = max(high,side-width);
    float web = abs(strap)-${bib.half};
    float boundary = min(cut,web);
    // Continue both straps over the shoulder as far as the backrest.
    float canvas = max(front,smoothstep(.80,.88,y));
    float bibFront = (1.-smoothstep(-aa,aa,boundary))*canvas;
    float hem = gloveLine(boundary+.003,.00081,aa)*stitch;
    float topEdge = gloveLine(high+.006,.0023,aa)*(1.-smoothstep(.09,.10,side));
    float foldBack = gloveLine(high+.017,.001,aa)*smoothstep(-.002,.004,-web);
    // Let the canvas wrap round the torso at the waist.
    float tucked = 1.-smoothstep(.605,.657,y);
    vec3 red = vec3(.48,.022,.017)*weave;
    red *= .94+.26*hem-.23*topEdge-.32*foldBack;
    cloth *= 1.-.41*gloveLine(boundary-.0018,.0029,aa)*canvas;
    cloth = mix(cloth,red,max(bibFront,tucked)*shirt);
    rise += .003*bibFront - .0008*hem - .001*topEdge;
    vec2 clasp = vec2(strap,y-${bib.buckle}+.14*(z+.04));
    vec2 loop = abs(clasp)-vec2(${bib.half}+.001,.008);
    float frame = max(loop.x,loop.y);
    float rivet = length(vec2(strap,high+.007));
    float buckle = gloveLine(frame,.0019,aa)+gloveLine(clasp.y,.0016,aa)*gloveLine(clasp.x,.019,aa);
    float stud = gloveLine(rivet,.0048,aa);
    nickel = min(1.,buckle+stud)*torso;
    cloth *= 1.-.53*gloveLine(frame-.001,.0036,aa)*torso;
    cloth = mix(cloth,vec3(.42,.38,.34)*(.86+.24*sign(clasp.y)),nickel);
    rise += .0029*nickel;
`;

// The folded cotton points, vest and suit meet the opening at different
// angles. The tailored wool catches a broad highlight along its roll.
const lapels = /* glsl */ `
    float point = down + abs(side-.038)*1.32 - .009;
    float leaf = (1.-smoothstep(-aa,aa,point))*torso;
    float shadeLeaf = gloveLine(point-.002,.005,aa)*torso;
    cloth = mix(cloth*(1.-.46*shadeLeaf),underDye*weave*(1.22-.30*gloveLine(point+.003,.00086,aa)),leaf);
    rise += .0036*leaf-.0013*shadeLeaf;
    if (toru) {
      float roll = opening - .035 + .14*down;
      float notch = .0038 + .37*(side-.085) - abs(down+.021);
      float border = max(roll,notch);
      float wool = (1.-smoothstep(-aa,aa,border))*torso*(1.-max(leaf,under));
      cloth *= 1.+.38*wool-.53*gloveLine(border-.001,.004,aa)*torso*(1.-under);
      rise += .0043*wool;
    } else {
      float placket = gloveLine(chest-.003,.008,aa)*under;
      float pointAt = length(vec2(chest-.003,mod(down+.008,.048)-.024));
      float stud = gloveLine(pointAt,.0039,aa)*placket;
      cloth *= 1.-.37*gloveLine(abs(chest-.003)-.008,.0016,aa)*under;
      cloth = mix(cloth,vec3(.53,.58,.61),stud);
      rise += .0014*placket+.0012*stud;
    }
`;

// Patch pockets sit under the yoke, beside the front placket. A faded
// roll follows both topstitched edges on the denim and cotton jackets.
const workwear = /* glsl */ `
    float flapX = side-.108;
    float flapY = down-.048+.17*flapX;
    float flapEdge = flapY-.034+.22*abs(flapX);
    float panel = abs(flapX)-.047;
    float outer = max(panel,max(-flapY,flapY-.099));
    float border = max(panel,max(-flapY,flapEdge));
    float work = torso*(1.-under);
    float flap = (1.-smoothstep(-aa,aa,border))*work;
    float pocket = (1.-smoothstep(-aa,aa,outer))*work;
    float roll = min(abs(outer),abs(border));
    float rim = gloveLine(roll,.001,aa)*work;
    float wear = gloveLine(roll-.003,.0031,aa)*work;
    float thread = gloveLine(roll-.003,.00054,aa)*stitch*work;
    float studRadius = min(length(vec2(flapX,flapY-.022)),
      length(vec2(opening-.011,mod(down+.017,.074)-.037)));
    float stud = gloveLine(studRadius,.0056,aa)*torso*step(.012,chest)*step(0.,down);
    float ring = gloveLine(studRadius-.0041,.00089,aa);
    float yokeEdge = down-.029+.22*(side-.09);
    float topstitch = gloveLine(abs(yokeEdge)-.002,.00062,aa)*work;
    cloth *= 1.+.11*flap-.07*pocket-.38*rim+.13*wear
              -.39*gloveLine(yokeEdge,.0017,aa)*work;
    cloth *= 1.-.38*gloveLine(flapEdge-.003,.004,aa)*pocket;
    vec3 yarn = mei ? vec3(.38,.21,.08) : .43*dye;
    cloth += yarn*(thread+.76*stitch*topstitch);
    nickel = stud*(1.-.68*ring);
    cloth = mix(cloth,vec3(.31,.19,.085)*(.9+.51*ring),stud);
    rise += .0018*flap+.00098*pocket-.0014*rim+.0029*stud+.00073*topstitch;
`;

// Keep the existing twill and folds on both sides of the open coat.
const storyShirt = /* glsl */ `
    if (aki && !sleeve) {
      ${coveralls}
    } else if (torso > 0.) {
      vec2 cut = rei ? vec2(${shirtFront.vest}) : toru ? vec2(${shirtFront.suit}) : vec2(${shirtFront.jacket});
      float down = ${shirtFront.neck[0]} - y + ${shirtFront.slope}*(z - (${shirtFront.neck[1]}));
      float opening = side - cut.x + cut.y*down;
      float under = (1.-smoothstep(-aa,aa,opening))*torso;
      float edge = gloveLine(opening,.0021,aa)*torso;
      float hem = gloveLine(opening-.005,.00075,aa)*torso;
      float contact = gloveLine(opening+.003,.006,aa)*torso;
      vec3 layer = underDye*mix(.82,weave,.31);
      if (toru) {
        // A narrow regimental stripe runs diagonally across the tie.
        const vec3 knot = vec3(${shirtFront.knot});
        float tuck = 1.-smoothstep(knot.z-aa,knot.z+aa,down);
        float width = mix(knot.y+.1*(down-knot.z),mix(knot.x,knot.y,clamp(down/knot.z,0.,1.)),tuck);
        float silk = abs(chest-.009*down) - width;
        float tie = (1.-smoothstep(-aa,aa,silk))*smoothstep(-.019-aa,-.019+aa,down);
        float repeatAt = down + mix(.66,-.61,tuck)*chest;
        float stripe = gloveLine(mod(repeatAt,.019)-.0095,.0014,aa);
        vec3 silkDye = mix(vec3(.012,.023,.05),vec3(.26,.065,.033),stripe);
        layer *= 1.-.4*gloveLine(silk-.001,.004,aa);
        layer = mix(layer,silkDye*weave*(.92+.33*tuck-.43*gloveLine(down-knot.z,.002,aa)),tie);
        rise += under*tie*(.0027+.004*tuck);
      }
      cloth = mix(cloth,layer,under);
      cloth *= 1.-.48*contact-.3*edge;
      cloth += .21*stitch*hem*(mei ? cream : dye);
      rise += .0018*edge-.0031*under-.00081*hem;
      if (rei || toru) {
        ${lapels}
      } else if (ren || mei || jun) {
        ${workwear}
      } else if (daichi || yui) {
        // Plated zip on cotton tape. Stitches resolve into an even
        // narrow rail as the window recedes.
        float links = .71+.29*sin(1850.*down)*(1.-smoothstep(.0009,.0026,pixel));
        float rail = gloveLine(opening-.0016,.0018,aa)*torso;
        cloth *= 1.-.35*gloveLine(opening-.005,.0053,aa)*torso;
        nickel = rail*links;
        cloth = mix(cloth,vec3(.58,.42,.21),nickel);
        rise += .0015*nickel;
      }
      // Pointed collars fold over the front yoke.
      if (ren || mei || jun || yui) {
        float tip = down+.004;
        float tab = max(.087-side+.86*tip,side-.089+.69*tip);
        tab = max(tab,side-.118);
        float leaf = (1.-smoothstep(-aa,aa,tab))*torso;
        float stitchLine = gloveLine(tab+.003,.00082,aa)*leaf;
        cloth *= 1.-.44*gloveLine(tab-.0018,.0038,aa)*torso;
        cloth = mix(cloth,dye*weave*1.22,leaf);
        cloth += (.26*cream+.22*dye)*stitch*stitchLine;
        rise += .0037*leaf-.0008*stitchLine;
      }
    }
`;

// Localise the patches before sampling. The left sleeve carries a large
// embroidered disc, while the vest and suit use small polished pins.
const sponsor = /* glsl */ `
  bool pin = rei || toru;
  bool armPatch = yui || jun || ren || mei;
  vec3 crestFit = vec3(${jacketPattern.crest});
  if (aki) crestFit = vec3(${bib.crest});
  if (pin) crestFit = vec3(.073,.841,.010);
  vec2 breast = vec2(chest - crestFit.x, .94*(y - crestFit.y) - .11*(z + .013));
  #ifdef USE_MAP
    if (armPatch) {
      breast = (piece-vec2(${sleevePattern.patch})) * vec2(${sleevePattern.metresPerTexel}) * vec2(1.,-1.);
      crestFit.z = ren || mei ? ${sleevePattern.small} : ${sleevePattern.radius};
    }
  #else
    armPatch = false;
  #endif
  #ifdef DRIVER_CLUB_PATCH
    vec4 badge = texture2D(soraClubPatch,clamp(breast/(2.*crestFit.z) + .5,0.,1.));
  #endif
`;

const armRoll = /* glsl */ `
  #ifdef USE_MAP
    if (aki && sleeve) {
      // Two folded hems at the end of the white sleeve. The old sleeve
      // normal map contains deep wrinkles. Fade it out over bare skin.
      float arm = (piece.y-(chest>0. ? ${sleevePattern.leftRoll}. : ${sleevePattern.rightRoll}.))*.00092;
      float rolled = gloveLine(arm+.014,.014,aa);
      float rollEdge = gloveLine(arm+.026,.002,aa)+gloveLine(arm+.003,.002,aa);
      float bare = smoothstep(-aa,aa,arm);
      float sun = .84+.16*smoothstep(-.12,.23,z);
      vec3 skin = vec3(.666,.354,.231)*sun*(1.+.24*nap);
      skin *= 1.-.39*(1.-smoothstep(0.,.013,arm));
      cloth *= 1.+.25*rolled-.28*rollEdge;
      cloth = mix(cloth,skin,bare);
      rise = mix(rise+.004*rolled-.0014*rollEdge,.00016*nap,bare);
      normal = normalize(mix(normal,nonPerturbedNormal,.87*bare));
    }
  #endif
`;

/** Cut in rest space, before forearm rotation and torso lean. Heights are
 * in metres and join the normal map before the moving cabin lights run. */
export const DRIVER_CLUB = /* glsl */ `
  float y = soraPart.y, z = soraPart.z, side = abs(chest);
  float aa = max(.00016,.51 * pixel);
  float closeCloth = 1. - smoothstep(.003,.011,pixel);
  float weaveScale = 1. - smoothstep(.00036,.0012,pixel);
  float belt = 0., nap = 0., nickel = 0., rise = 0.;
  #ifdef USE_MAP
    vec2 piece = vMapUv * ${jacketPattern.size}.;
    bool extension = piece.x > ${jacketPattern.sleeveStart}.;
    bool facing = extension && piece.y > ${jacketPattern.collarBand[0]}. && piece.y < ${jacketPattern.collarBand[1]}.;
    bool sleeve = extension && !facing;
  #else
    vec2 piece = soraPart.xy * 1024.;
    bool facing = y > .92;
    bool sleeve = side > .18 || z > .14;
  #endif
  ${roles}
  ${sponsor}
  if (shirt > 0.) {
    float front = smoothstep(-.233,-.152,z);
    float torso = (facing || sleeve) ? 0. : front;
    bool story = soraActor >= 0.;
    // Local fabric colours in linear light. Guest drivers retain club colours.
    vec3 ivory = ${ivory};
    vec3 underDye = ${navy};
    if (story) {
      if (aki) {
        dye = ivory;
        weave = mix(.84,weave,.54);
      }
      if (ren) dye = vec3(.62,.475,.319);
      if (mei) dye = vec3(.054,.115,.205);
      if (daichi) dye = vec3(.024,.021,.04);
      if (yui) dye = vec3(.61,.266,.033);
      if (jun) dye = vec3(.045,.288,.244);
      if (rei) dye = vec3(.037,.037,.056);
      if (toru) dye = vec3(.02,.026,.045);
      if (mei || daichi || toru) underDye = ivory;
      if (rei) underDye = ${blouse};
      // Rei's blouse sleeves and collar extend beyond the waistcoat.
      if (rei && (sleeve || facing)) dye = underDye;
      if (toru && facing) dye = ivory;
      cloth = mix(diffuseColor.rgb,dye*weave,shirt);
    }
    float join = .70 * side - .76 * (y - ${jacketPattern.zipTop});
    float collar = facing ? 1. : (1.-smoothstep(.018-aa,.020+aa,join)) * torso;
    float fold = 0.;
    if (closeCloth > 0.) {
      // Creases converge at the armhole and fan out from the bend of
      // the elbow. Leave the taut cloth under the patch nearly smooth.
      float gather = side - .14 - .41*(y-.82) + .08*z + .005*sin(52.*y);
      fold = (gloveFold(gather,.014) + .54*gloveFold(gather+.023-.16*z,.009))
           * smoothstep(.052,.135,side) * torso;
      fold += .72*gloveFold(y-.760-.29*side+.24*z+.005*sin(61.*chest),.017)
           * smoothstep(.055,.15,side) * torso;
      if (sleeve) {
        float elbow = y + .39*z + .27*(side-.19) - .733;
        fold = gloveFold(elbow-.008*sin(57.*chest),.016)
             + .81*gloveFold(elbow-.043+.24*z,.012)
             + .52*gloveFold(elbow-.075+.31*z,.013);
      }
      fold *= closeCloth * (1.-collar);
      rise += .0034*fold;
      nap = gloveGrain(piece*.68,pixel) * .22 + .095*sin(3.4*piece.x+1.36*piece.y)*weaveScale;
      rise += .00048*nap;
    }
    // Vermilion shoulder inserts, with cream cord set into either seam.
    // Turn the insert into the neck binding instead of fading the ink.
    float course = y + .25*side - .105*(z+.105) - .903;
    float inset = abs(course);
    float yoke = facing || (story && !daichi) ? 0. : front * (1.-smoothstep(-.006,.021,z));
    float tape = gloveLine(inset,.012,aa) * yoke;
    float piping = gloveLine(inset-.019,.0024,aa)*yoke;
    float seam = gloveLine(inset-.013,.0015,aa)*yoke;
    float stitch = .64 + .36*sin(1580.*chest+721.*z)*(1.-smoothstep(.0008,.0027,pixel));
    vec3 cream = vec3(.80,.712,.555);
    cloth = mix(cloth,vec3(.48,.016,.012)*weave,tape);
    cloth = mix(cloth,cream*weave,piping);
    cloth += .21 * cream * stitch * gloveLine(inset-.023,.00046,aa)*yoke;
    cloth *= 1. - .36*seam;
    rise += .00094*piping - .00068*seam + .00043*tape;

    // Rib-knit facing around the V, with a turned edge and fine topstitch.
    float wale = sin(2330.*(side+.72*y-.38*z)) * (1.-smoothstep(.00054,.0019,pixel));
    float cord = gloveLine(join-.016,.0011,aa)*torso;
    if (!aki) {
      cloth = mix(cloth,dye * (story ? .85+.06*wale : .48+.18*wale)*weave,collar);
      cloth += .145*(story ? dye : cream)*cord*stitch;
      rise += (.0024+.00048*wale)*collar - .00093*cord;
    }
    if (story && !sleeve && !rei && !toru) {
      // Smooth out the old ribbed V inside each cotton crew neck.
      float jersey = (1.-smoothstep(.039,.052,side))*(1.-smoothstep(.014,.031,join))*front;
      normal = normalize(mix(normal,nonPerturbedNormal,.96*jersey));
      weave = mix(weave,.84,jersey);
      if (aki) cloth = mix(cloth,dye*weave,jersey);
    }
    if (story) {
      ${storyShirt}
    }
    cloth *= 1. + nap + .41*min(0.,fold) + .25*max(0.,fold);

    ${armRoll}

    if (torso > 0. && !story) {
      // Recessed chain on a dark woven tape. The pull hangs at a slight
      // angle, with a slot punched through the nickel-plated tab.
      float along = ${jacketPattern.zipTop} - y;
      float xZip = chest - .002 + .0026*sin(27.*along);
      float closed = torso * smoothstep(-aa,aa,along);
      float facingZip = gloveLine(xZip,.0105,aa)*closed;
      float rail = gloveLine(abs(xZip)-.009,.0016,aa)*closed;
      float teeth = gloveLine(xZip,.0025,aa)*closed;
      float tooth = sin(2290.*along + 2.3*sign(xZip))*(1.-smoothstep(.00058,.002,pixel));
      vec2 pull = vec2(abs(xZip+.156*along),abs(along-.015));
      float slider = gloveLine(xZip,.005,aa)*gloveLine(along-.005,.005,aa);
      float tab = gloveLine(pull.x,.0041,aa)*gloveLine(pull.y,.012,aa)
                * (1.-gloveLine(pull.x,.0016,aa)*gloveLine(pull.y,.005,aa));
      float clasp = max(slider,tab)*torso;
      nickel = max(clasp,teeth*(.37+.21*tooth));
      cloth *= 1.-.73*facingZip;
      cloth += .043*rail + vec3(.41,.358,.29)*nickel;
      rise += .0012*rail - .0013*facingZip + .0014*teeth + .0031*clasp;
    }

    #ifdef DRIVER_CLUB_PATCH
      float patchArea = armPatch ? float(sleeve) : torso;
      if (patchArea > 0.) {
        // Reuse the glove's radial embroidery around the full-size roundel.
        float edge = length(breast)-crestFit.z;
        float disc = patchArea*(1.-smoothstep(-aa,aa,edge));
        float bound = gloveLine(edge-.0008,pin ? .00084 : .0016,aa)*patchArea;
        float seat = gloveLine(edge-.002,.0028,aa)*patchArea;
        vec3 thread = soraEmbroidery(mix(cream,badge.rgb,badge.a),breast/crestFit.z,crestFit.z,pixel);
        cloth = mix(cloth*(1.-.56*seat),thread*weave*(.87+.6*nap),disc);
        cloth = mix(cloth,pin ? vec3(.55,.38,.16) : cream*(.66+nap),bound);
        if (pin) nickel = bound+.17*disc;
        rise += .0012*disc + .0013*bound - .0008*seat;
      }
    #endif

    float restraint = story && !sleeve ? smoothstep(-.30,-.216,z) : torso;
    if (restraint > 0.) {
      // Width is measured across the diagonal. Let the shoulder webbing
      // flatten the jacket, with a contact shadow under both selvedges.
      vec3 offset = vec3(chest, soraPart.yz - vec2(${jacketPattern.webbingAt}));
      float across = dot(offset,vec3(${jacketPattern.webbingAxis}));
      float edgeBelt = abs(across) - ${jacketPattern.webbingHalf};
      belt = (1.-smoothstep(-aa,aa,edgeBelt))*restraint;
      float lip = gloveLine(edgeBelt+.0024,.0013,aa);
      float rib = cos(2460.*across)*(1.-smoothstep(.00048,.0019,pixel));
      float shadow = gloveLine(edgeBelt-.0018,.0062,aa)*restraint;
      cloth = mix(cloth*(1.-.65*shadow),vec3(.012,.014,.018)*(1.+.28*rib+.26*nap)+.020*lip,belt);
      rise = mix(rise-.001*shadow,.0021+.00055*lip+.00013*rib,belt);
      nickel *= 1.-belt;
    }
  }
  normal = gloveBump(normal,vViewPosition,rise*closeCloth*shirt);
`;
