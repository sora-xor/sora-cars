import * as THREE from 'three';
import { realThinWire } from './thin-wires';
import { MOUTH_RETURN } from './driver-expression';
import { assetUrl } from '../../../asset-url';
import { ManagedTextureLoader } from '../asset-texture-loader';

let sheet: { map: THREE.Texture; ready: { value: number } } | undefined;

/** Coverage, relative intensity, cross-strand slope. This is linear data,
 * and the whole fleet uses the same four bundles. */
function strandSheet() {
  if (sheet) return sheet;
  const ready = { value: 0 };
  if (typeof Image === 'undefined') return { map: null, ready };
  const {map} = new ManagedTextureLoader().loadOptional(assetUrl('assets/models/kasuri/comb.png'), tex => {
    if (tex.image.width === 1024 && tex.image.height === 512) ready.value = 1;
  });
  map.name = 'Kasuri • comb';
  map.flipY = false;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.addEventListener('dispose', () => {
    ready.value = 0;
    if (sheet?.map === map) sheet = undefined;
  });
  return sheet = {map,ready};
}

export function fitGroom(shader: THREE.WebGLProgramParametersWithUniforms) {
  const atlas = strandSheet();
  shader.uniforms.soraHairHeight = realThinWire.height;
  shader.uniforms.soraCombSheet = {value:atlas.map};
  shader.uniforms.soraCombReady = atlas.ready;
  shader.fragmentShader = /* glsl */ `
    varying vec2 soraComb;
    varying vec4 soraFibre;
    varying vec4 soraCurve;
    varying float soraCoverage;
    uniform sampler2D soraCombSheet;
    uniform float soraCombReady;
    uniform sampler2D soraLockSheet;
    uniform float soraLockReady;
    // A continuous random profile along the width of a lock. Stay in
    // comb coordinates so the pattern turns with the individual hairs.
    float soraStrandProfile(float x) {
      vec2 lanes = floor(x) + vec2(0.,1.);
      vec2 h = fract(lanes*.1031);
      h *= h+33.33;
      h = fract(h*(h+h));
      return mix(h.x,h.y,smoothstep(.0,1.,fract(x)))*2.-1.;
    }
  ` + shader.fragmentShader;
}

export const DRIVER_COMB = /* glsl */ `
  vec3 tangent = normalize(soraFibre.xyz);
  tangent.xz = driverTurn(tangent.xz);
  tangent = tiltHead(tangent);
  vec3 sight = normalize(vViewPosition) * mat3(viewMatrix) * mat3(soraCabinFrame);
  vec3 halfDir = normalize(vec3(-.44,.86,.55) + .77*sight);
  vec3 sideRay = normalize(vec3(.96,.37,.23) + .81*sight);
  if (soraFibre.w < -.5) {
    ${MOUTH_RETURN}
  } else if (soraFibre.w > 3.5) {
    // Individual curved filaments catch an oblique reflection along
    // the shaft. Keep the shadow under the fringe and lashes dark.
    float fibreAngle = dot(halfDir,tangent) - .076;
    float reflection = exp(-58.*fibreAngle*fibreAngle);
    float specular = soraFibre.w < 4.5 ? .085 : (soraFibre.w < 5.5 ? .021 : .012);
    float filament = (.59+.46*soraComb.x)*specular;
    float sideAngle = dot(tangent,sideRay) + .081;
    if (soraFibre.w < 4.5) reflection += .48*exp(-43.*sideAngle*sideAngle);
    float underBrow = 1. - smoothstep(.17,.92,soraComb.x);
    vec3 dyed = diffuseColor.rgb * (.39+.65*incident);
    #ifdef SORA_FILAMENT
      // Integrate a tapered fibre across one pixel, including the
      // partial samples beyond both edges of a very thin lash. The
      // signed transverse coordinate is independent of head motion.
      float radius = soraCoverage*soraCoverage;
      float pixel = max(.001,length(vec2(dFdx(soraComb.y),dFdy(soraComb.y))));
      float distance = abs(soraComb.y);
      float left = smoothstep(-.62*pixel,.62*pixel,distance+radius);
      float right = smoothstep(-.62*pixel,.62*pixel,distance-radius);
      float area = max(0.,left-right);
      float brow = step(4.5,soraFibre.w)*(1.-step(5.5,soraFibre.w));
      float lash = step(5.5,soraFibre.w);
      float pressure = mix(1.,.80,step(6.5,soraFibre.w));
      float taper = 1.-.43*smoothstep(.72,1.,soraComb.x);
      float root = mix(1.,smoothstep(0.,.18,soraComb.x),brow);
      float shaft = mix(.89,.76,brow)*taper*pressure*(.63+.37*root);
      float angle = dot(tangent,normalize(vec3(-.28,.91,.32)+sight))-.084;
      float sky = exp(-42.*angle*angle);
      vec3 thread = vec3(.079,.095,.121)*sky + vec3(.054,.04,.025)*exp(-44.*sideAngle*sideAngle);
      vec3 strand = dyed + filament*(.07+reflection)*(.61*incident+.38*street)
        + brow*vec3(.029,.013,.008)*incident*(.38+.62*underBrow)
        + thread*incident*(1.-lash-.8*brow)*smoothstep(.06,.5,soraComb.x);
      if (lash>.5) {
        float lower = step(6.5,soraFibre.w);
        float t = soraComb.x;
        float fine = step(.05,fract(soraFibre.w+.001));
        // Fade out of the warm shadow of the follicle. The translucent
        // tip scatters light before the actual diameter falls below a pixel.
        float rootShadow = smoothstep(.0,.19,t);
        float end = smoothstep(.41,1.,t);
        shaft = mix(.79,.55,lower)*(.42+.58*rootShadow)*(1.-.64*end);
        shaft *= mix(1.,.84*soraCurve.z,fine);
        vec3 bounce = mix(vec3(.048,.020,.013),vec3(.092,.042,.024),lower);
        strand += incident*bounce*(.22+.51*end+.28*(1.-rootShadow)+.23*fine);
        strand += (.43*incident+.21*street)*thread*rootShadow*(1.-.55*end);
      }
      if (soraCurve.w > .5) {
        // Comb the same window visibility as the underlying lock. Only
        // the raised shafts see much light between the overlapping banks.
        float id = floor(soraCurve.w+.5)-1.;
        vec2 tile = vec2(mod(id,64.),floor(id/64.)+2.*soraActor);
        vec2 at = tile*vec2(8.,32.)+vec2(.5)+vec2(7.*soraCurve.x,31.*soraComb.x);
        vec3 windows = soraLockReady>.5 ? textureLod(soraLockSheet,at/512.,0.).rgb : vec3(1.);
        float variance = soraCurve.y;
        float light = dot(windows,vec3(.41,.31,.28));
        // A lifted fibre catches the edge of the window before its
        // neighbours. Vary cuticle angle along the shaft, in rest space.
        float shift = .064*(variance-.5)+.029*sin(14.*soraComb.x+id+6.28*variance);
        float crest = angle-shift;
        float returnAngle = sideAngle+.83*shift;
        float flash = smoothstep(.46,.97,variance);
        vec3 lift = vec3(.206,.216,.236)*exp(-105.*crest*crest)*windows.b
          + vec3(.186,.117,.069)*windows.r*exp(-51.*returnAngle*returnAngle);
        strand = dyed*(.46+1.48*variance)*(.57+.62*light)
          + (.48*incident+.33*street+.16)*(.26+1.52*flash)
          * (lift+vec3(.074,.079,.09)*reflection*windows.g+vec3(.027,.019,.015)*light);
        #if NUM_DIR_LIGHTS > 0
          // Forward scattering through the loose tips is warmest
          // against a low sun. Keep the overlap shadow of this lock
          // and roll the lobe with the actual direction of the hair.
          vec3 sun = directionalLights[0].direction * mat3(viewMatrix) * mat3(soraCabinFrame);
          float low = 1.-smoothstep(.14,.49,sun.y);
          float back = smoothstep(.04,.87,-dot(sun,sight));
          float axis = dot(tangent,sun+sight)+shift;
          float scatter = exp(-9.*axis*axis)*smoothstep(.33,.96,soraComb.x);
          vec3 energy = directionalLights[0].color * soraEnamel.x;
          strand += vec3(.31,.136,.054)*energy/(1.+energy)
            * light*low*back*scatter*(.54+.78*variance)*(1.-night);
        #endif
        shaft = .94*soraCurve.z;
      }
      gl_FragColor = vec4(strand / soraEnamel.x,clamp(area*shaft,0.,1.));
    #else
    if (soraFibre.w > 4.5 && soraFibre.w < 5.5)
      dyed += (.38+.62*underBrow)*vec3(.033,.017,.012)*incident;
    vec3 strand = dyed + filament*(.07+reflection)*(.56*incident+.38*street);
    float temple = smoothstep(-.174,-.122,soraPart.z)*(1.-smoothstep(1.102,1.14,soraPart.y));
    float strandBase = soraFibre.w < 4.5 ? .40*temple : (soraFibre.w < 5.5 ? .74 : .48);
    vec3 behind = vec3(.010,.009,.008) + strandBase*vec3(.245,.116,.078)*incident;
    float fibreCoverage = soraCoverage;
    if (soraFibre.w > 4.5) {
      float brow = 1.-step(5.5,soraFibre.w);
      float lower = step(6.5,soraFibre.w);
      float softness = clamp(.52*fwidth(soraComb.y),.18,1.14);
      float gather = 1.-smoothstep(1.-softness,1.+softness,abs(soraComb.y));
      float lightness = .18*brow + .39*lower + .09;
      float taper = smoothstep(.29,.99,soraComb.x);
      float root = 1.-smoothstep(.02,.28,soraComb.x);
      fibreCoverage *= (.34+.62*gather)*(.91-.11*lower-.38*taper-.29*root);
      // At the exposed ends the fine cuticle transmits more of the
      // surrounding colour. Keep the roots in the shadow of the margin.
      strand *= (.76+.24*gather)*(1.-.32*brow);
      behind = mix(vec3(.034,.015,.011),vec3(.42,.213,.146)*incident,lightness+.24*taper+.09*root);
      // The centre of the brow is backed by other hairs in the shade
      // of the fringe. Its edges pick up more reflected skin colour.
      float centreBrow = 1.-smoothstep(.006,.022,abs(abs(soraPart.x+.3528)-.034));
      behind *= 1.-.39*centreBrow*brow;
      // Strands in front of the pupil reflect the dark eye. Let the
      // same hairs pick up skin bounce once they turn over the cheek.
      float overEye = (1.-brow)*(1.-lower)*smoothstep(.3,.57,driverClosure())
        * (1.-smoothstep(.78,.97,driverClosure()));
      behind *= 1.-.42*overEye;
      behind += vec3(.021,.009,.007)*driverClosure()*taper*(1.-brow);
    }
    if (soraFibre.w < 4.5) {
      // Blend the widening fringe into the appropriate local return.
      // A stray hair over the brow is backed by warm skin while one on
      // the crown has a much darker layer of hair immediately below.
      float side = abs(soraPart.x+.3528);
      float forehead = 1.-smoothstep(.063,.083,side);
      float sideburn = smoothstep(.05,.075,side)*(1.-smoothstep(1.043,1.097,soraPart.y));
      float skin = max(temple*forehead,sideburn*smoothstep(-.205,-.146,soraPart.z));
      // The fringe shades the skin just above the brows. A translucent
      // tip there picks up much less light than one beside the cheek.
      float shade = (1.-smoothstep(.042,.06,side))*(1.-smoothstep(1.105,1.129,soraPart.y));
      float endLight = smoothstep(.43,1.,soraComb.x);
      float footprint = clamp(fwidth(soraComb.y),.08,2.);
      float centre = smoothstep(-.44*footprint,.66*footprint,1.-abs(soraComb.y));
      fibreCoverage *= (.18+.82*centre)*(1.-.72*endLight*skin);
      vec3 bounceSkin = (vec3(.38,.186,.13)*incident + vec3(.018,.008,.005))*(1.-.56*shade);
      behind = mix(vec3(.012,.01,.009)+.14*strand,bounceSkin,skin*(.21+.66*endLight));
      strand += .018*endLight*incident*(1.-.56*shade);
      if (soraActor >= 0.) {
        // Keep a narrow, intermittent window reflection on loose hairs
        // as they cross the darker roots and turn back into the cut.
        float thread = smoothstep(.03,.4,soraComb.x)*(1.-.82*endLight);
        strand += thread*incident*(vec3(.094,.113,.14)*reflection
          + vec3(.073,.044,.03)*exp(-84.*sideAngle*sideAngle));
        float thickness = smoothstep(.16,.83,soraCoverage);
        fibreCoverage *= (.53+.47*thickness)*(1.-.25*endLight);
      }
    }
    gl_FragColor.rgb = mix(behind,strand,fibreCoverage) / soraEnamel.x;
    #endif
  } else {
    float u = soraComb.x, t = soraComb.y;
    vec3 windowLight = vec3(1.);
    if (soraCurve.x > 0.) {
      // The quadratic deviation from the chord is zero at both
      // sampled stations. Preserve the outer rails of the ribbon.
      float phase = fract(soraCurve.z);
      u /= soraCurve.x;
      if (soraLockReady>.5 && soraActor>=0. && soraCoverage>.5) {
        float lock = floor(soraCoverage+.5)-1.;
        vec2 cell = vec2(mod(lock,64.),floor(lock/64.)+2.*soraActor);
        vec2 at = cell*vec2(8.,32.)+vec2(.5)+vec2(7.*u,31.*t);
        windowLight = textureLod(soraLockSheet,at/512.,0.).rgb;
      }
      float lateral = .5*phase*(1.-phase)*soraCurve.y/soraCurve.x;
      u += lateral * smoothstep(0.,.19,min(u,1.-u));
    }
    float card = floor(soraFibre.w+.5);
    // Reuse the four bundles, but break up their repeating comb lines.
    // Distant geometry has integer atlas keys and skips the close detail.
    float lockSeed = soraFibre.w - card;
    float closeLayer = step(.05,lockSeed);
    float foundation = step(.32,lockSeed);
    float looseLayer = step(.21,lockSeed) - foundation;
    float lockPhase = 153. * lockSeed;
    float split = 0.;
    float crossGrain = 0.;
    float atlasT = t;
    if (closeLayer > .5) {
      u = mix(u,1.-u,step(.5,fract(lockSeed*101.)));
      u += .19*u*(1.-u)*sin(6.1*t+lockPhase+2.*u);
      // Vary both the grouping and the length within each section.
      // Shorter neighbours expose the next layer instead of a hard hem.
      split = soraStrandProfile(lockPhase*13. + u*mix(13.,6.,looseLayer));
      crossGrain = soraStrandProfile(lockPhase*19. + u*mix(111.,32.,looseLayer));
      atlasT += .29*t*(1.-t)*sin(lockPhase) + t*t*.065*split;
    }
    // Neighbouring ends vary in length. Measuring the screen footprint
    // after that variation forces the shaft to sample a very coarse mip
    // and leaves flat, streaky bands on the crown.
    vec2 pixels = fwidth(vec2(u,t)) * vec2(255.,511.);
    float detail = 1.-smoothstep(16.,78.,max(pixels.x,pixels.y));
    float resolved = 1.-smoothstep(1.,4.,pixels.x*(1.-.67*looseLayer));
    crossGrain *= resolved;
    atlasT += t*t*.029*crossGrain;
    vec2 sheet = vec2((256.*card+.5+255.*u)/1024., (.5+511.*atlasT)/512.);
    float tint, slope, cover;
    if (soraCombReady > .5) {
      // Keep coverage at oblique angles without mixing in an adjacent tile.
      float mip = clamp(log2(max(1.,max(pixels.x,pixels.y)*(.55+.23*closeLayer))),0.,5.);
      float guard = .5*exp2(ceil(mip))/1024.;
      sheet.x = clamp(sheet.x,.25*card+guard,.25*(card+1.)-guard);
      vec3 bundle = textureLod(soraCombSheet,sheet,mip).rgb;
      cover = bundle.r;
      tint = mix(.52,bundle.g,detail);
      slope = (bundle.b-.5)*detail;
    } else {
      // Silhouette and broad sheen stay in place while the data streams.
      float clump = sin(u*32.+t*4.+lockPhase);
      cover = 1.-smoothstep(.76,.95,t+.19*abs(2.*u-1.)+.045*clump);
      tint = .52+.09*clump*detail;
      slope = .09*clump;
    }
    // Stagger the ends of the dense sections before the squared
    // support edge. Fine ends continue on their own curves.
    float edge = abs(2.*u-1.);
    float taper = t + .072*edge + detail*(.062*slope + .015*sin(73.*u+card+lockPhase));
    taper += .064*split + .039*crossGrain + looseLayer*.038*sin(11.*u+lockPhase);
    // The finest individual filaments merge at the tips. Keep their
    // parent tufts visible until those, too, project below one pixel.
    // Their paths stay fixed to the sweep as the driver turns.
    float tuftLane = u*mix(25.,9.,looseLayer) + lockPhase
      + .57*sin(4.4*t+lockPhase+3.8*u) + .23*sin(8.7*t+2.*lockPhase+5.1*u);
    float tuftPixel = fwidth(tuftLane);
    float tuft = soraStrandProfile(tuftLane) * closeLayer * (1.-smoothstep(.31,.95,tuftPixel));
    // Vary the ends of neighbouring tufts, then fade out the last
    // possible samples before the physical edge of the support.
    taper += .062*tuft;
    float endFall = smoothstep(.85,1.04,taper);
    float strandGap = closeLayer * (smoothstep(.76,1.,edge)*.34 + endFall*.14);
    // Local spacing is wider on the backing and finer on the raised
    // locks. Carry dye, glint and split ends on the same curving shafts.
    // Filter the profile before clipping so it stays still on a pan.
    float strands = mix(148.,39.,looseLayer);
    float frequency = strands*(pixels.x+.056*pixels.y)/255.;
    float closeHair = closeLayer*(1.-smoothstep(.32,1.03,frequency));
    float lane = u*strands + .57*sin(5.6*t + 4.*u + lockPhase) + lockPhase;
    // Split the coarse comb into overlapping families of a few hairs.
    // Evaluate the footprint before discarding the broken ends, keeping
    // the light on each wavy filament stable through head turns.
    float family = u*mix(37.,15.,looseLayer) + lockPhase
      + .48*sin(6.3*t + lockPhase + 2.8*u) + .24*sin(10.3*t-4.1*u+card);
    float cuticle = family*2.71 + .21*sin(11.*t+card+3.*u);
    float width = fwidth(family);
    float fibreAA = fwidth(cuticle);
    float named = soraActor >= 0. ? closeLayer : 0.;
    // Use the swept width at the shoulder of the lock to keep the same
    // number of strands from root to tip. A small cluster becomes a
    // single return at a distance. Resolve the fibres only at close range.
    float bundle = u * (.035*soraCurve.w) + lockPhase*3.13
      + 1.04*sin(4.3*t+3.5*u+lockPhase) + .43*sin(13.2*t+lockPhase+6.5*u);
    // The lobe follows the strand through a turn. Measure the width
    // perpendicular to it, independent of its angle to the pixel grid.
    float pixel = length(vec2(dFdx(bundle),dFdy(bundle)));
    float brush = named * step(1.,soraCurve.w) * (1.-smoothstep(.45,1.43,pixel));
    // The broad groups still resolve at portrait distance. Fade them
    // on their own footprint, including the bend along the lock.
    float groupLane = .286*bundle+.37*sin(5.8*t+lockPhase+4.1*u);
    float groupPixel = length(vec2(dFdx(groupLane),dFdy(groupLane)));
    float grouping = named * step(1.,soraCurve.w) * (1.-smoothstep(.42,1.32,groupPixel));
    float bank = grouping>0. ? grouping*soraStrandProfile(groupLane) : 0.;
    float shaft = 0., neighbour = 0., crossing = 0.;
    if (brush>0.) {
      shaft = brush*soraStrandProfile(bundle);
      neighbour = soraStrandProfile(1.83*bundle+1.3+.19*sin(9.*u+5.*t+lockPhase))
        * (1.-smoothstep(.21,.73,pixel));
      // A few shafts slip out of the comb and change neighbours on
      // the long sweep from the crown to the temple. The much narrower
      // glint here must integrate away before the camera pulls back.
      float drift = bundle*.79+2.6*sin(6.*t+lockPhase+u*4.)+.8*cos(9.*t+6.*u);
      crossing = smoothstep(.58,.96,soraStrandProfile(drift))
        * (1.-smoothstep(.33,.88,pixel));
    }
    float strandLight = 0., section = 0.;
    float fineShaft = 0., reflectionEdge = 0.;
    if (named > .5 && width < 1.3) {
      section = soraStrandProfile(family)*(1.-smoothstep(.49,1.3,width));
      float along = soraStrandProfile(cuticle+2.6);
      float bevel = sin(6.2831853*cuticle)*(1.-smoothstep(.14,.68,fibreAA));
      strandLight = along*(1.-smoothstep(.35,1.17,fibreAA)) + .46*bevel;
      // Follow the longer sweep across triangle boundaries. Individual
      // shaft reflections narrow towards the tips, then average away
      // when more than one strand occupies a pixel.
      float thread = 1.65*family+.29*sin(14.3*t+lockPhase+5.*u);
      float phase = fract(thread+.19*section);
      float widthAA = 1.-smoothstep(.17,.57,width);
      float ridge = 1.-smoothstep(.03,.21+.4*width,abs(phase-.42));
      float dye = soraStrandProfile(thread+.33*section-1.8);
      fineShaft = (dye+.32*strandLight)*widthAA;
      reflectionEdge = ridge*widthAA*smoothstep(-.24,.67,dye+.43*section);
    }
    float wire = 0., lobe = 0.;
    if (closeHair > .0) {
      wire = soraStrandProfile(lane)*closeHair;
      lobe = soraStrandProfile(lane*1.86+.38*sin(7.3*t+lockPhase))
        * (1.-smoothstep(.17,.57,frequency));
    }
    // The free edge needs to break along the fibre, even where a
    // tapered support foreshortens into a broad, flat shape.
    float templeLight = 0.;
    float fray = (.16*wire+.10*lobe+.091*split+.17*tuft)*smoothstep(.55,.94,t);
    float coverage = cover - (.29+.069*detail + .58*endFall + strandGap + fray);
    coverage -= looseLayer*smoothstep(.76,.99,edge)*(.18+.12*split);
    if (closeLayer > .5) {
      // A partially resolved tuft can open a slit all the way back to
      // the next layer. Shorter fibres leave the gathered shaft first.
      float ends = smoothstep(.65,.935,t);
      coverage -= ends*smoothstep(.13,.85,tuft+.28*wire)*.49;
      coverage = min(coverage,.88-smoothstep(.87,.991,t));
      float whorl = .095*tuft+.074*wire+.032*lobe;
      float freeEdge = smoothstep(.61,.95,edge+whorl)*smoothstep(.35,.78,t);
      coverage -= freeEdge*(.23+.16*wire+.13*tuft);
      coverage -= ends*(.17+.16*wire)*smoothstep(.18,.78,edge+whorl);
      if (named>.5) {
        // The outermost row of a lock peels away in groups before
        // the ends. Do this at the part as well as above the eyebrows.
        float peel = smoothstep(.59,.98,edge+.13*section+.055*strandLight);
        coverage -= peel*(.30+.24*looseLayer+.17*section)*detail;
        coverage -= (.13*section+.12*strandLight)*smoothstep(.53,.94,t);
        coverage -= .21*fineShaft*(peel+ends);
        // A few roots emerge above the part. Break the exposed foot
        // up along the comb before the first complete row of fibres.
        float root = .058+.032*section+.043*tuft+.02*strandLight;
        coverage -= .89*(1.-smoothstep(.0,.087,t-root))*looseLayer;
        float scatterEnds = .64*peel+.43*ends+.42*(1.-smoothstep(.02,.24,t));
        coverage -= brush*(.13+.43*shaft+.32*neighbour-.15*crossing)*scatterEnds;
        // Thin the backing below the fine hairs. Vary the contact line
        // along the comb so the part cannot print a square end on skin.
        float foot = 1.-smoothstep(.07,.27,t);
        float fringe = smoothstep(.62,.93,t)+.72*foot;
        coverage -= brush*fringe*(.27+.31*section+.21*tuft+.23*neighbour);
        coverage -= foot*smoothstep(.51,.98,edge)*(.45+.17*section);
      }
    }
    // The temple undercoat sits behind the swept side locks. Keep a
    // continuous dark backing at the roots. Part the last few millimetres
    // in the direction of the comb rather than across the whole card.
    if (foundation > .5) {
      float brokenEnd = t+.061*split+.062*tuft+.045*wire;
      float loose = smoothstep(.67,.91,brokenEnd);
      // The exposed edge follows the intersection with the curved
      // cheek, several columns inside the support. Keep the dense
      // backing at the silhouette beyond the cheekbone.
      float join = .334+.11*(1.-smoothstep(1.067,1.112,soraPart.y));
      float tooth = soraComb.x+.026*tuft+.052*wire+.019*split+.028*lobe;
      float fineEdge = (1.-smoothstep(.068,.072,abs(soraPart.x+.3528)))*smoothstep(.35,.64,t);
      float front = (1.-smoothstep(join-.086,join+.104,tooth))*fineEdge;
      templeLight = (1.-smoothstep(join-.074,join+.17,tooth))*fineEdge;
      coverage = mix(.66,coverage,max(loose,front));
      coverage -= (.37+.16*wire+.12*tuft)*front + .10*loose;
      coverage = min(coverage,.57-1.04*front+.12*wire);
      coverage = min(coverage,.81-smoothstep(.84,.99,t));
    }
    if (coverage < -.065*closeLayer) discard;
    // Modulate the sheen across neighbouring fibres. Filter out fine
    // variations when the camera pulls back to the front of the car.
    float flow = sin(9.*u+5.*t+lockPhase);
    float pitch = 6.28318 * (u*mix(28.,13.,looseLayer) + .38*flow + .23*sin(t*10.+card+lockPhase));
    float grain = (.61*sin(pitch)+.39*cos(pitch*1.64)) * (1.-smoothstep(1.9,6.,pixels.x*(1.-.54*looseLayer)));
    float axis = dot(tangent,halfDir) + .31*slope + .067*grain + .068*looseLayer*flow;
    axis += .078*split + .092*crossGrain + .058*wire + .034*lobe + .103*tuft;
    float facing = max(.0,dot(n,halfDir));
    float spec = exp(-46.*(axis-.075)*(axis-.075));
    float glow = exp(-12.*(axis+.31)*(axis+.31));
    float scatter = (.105+1.55*tint+.17*grain) * (.43+.57*cover);
    scatter *= (.73+.27*smoothstep(.05,.35,t)) * (1.+looseLayer*(.07+.15*flow));
    scatter *= max(.31,1. + .095*split + .21*crossGrain + .37*wire + .28*lobe + .35*tuft);
    vec3 dye = diffuseColor.rgb * (.17+.49*incident);
    vec3 reflected = (.023*incident+.042*bounce+.046*street) * (.23+.77*facing);
    // Cooler glints at the cuticle, broader warm return through the hair.
    vec3 hair = scatter * (dye + reflected * (.15 + vec3(1.62,1.73,1.83)*spec + vec3(.52,.4,.33)*glow));
    // Fine isolated tips pick up skin bounce below the hairline.
    float tips = smoothstep(.68,.985,t) * (1.-smoothstep(.054,.08,abs(soraPart.x+.3528)));
    hair += tips * (1.-smoothstep(.32,.88,cover)) * vec3(.054,.026,.014) * incident;
    hair += closeLayer*(.19 + .32*spec + .28*glow)*reflected;
    if (closeLayer > .5) {
      // Transmitted light at sparse ends softens their transition to
      // skin. Retain a dark silhouette above the ears and at the neck.
      float forehead = smoothstep(-.164,-.115,soraPart.z)*(1.-smoothstep(1.105,1.144,soraPart.y));
      float thin = 1.-smoothstep(-.065,.29,coverage);
      float edgeLight = (.24+.39*endFall+.37*edge)*(.22+.78*thin);
      hair += tips*forehead*edgeLight*vec3(.255,.126,.089)*incident;
      // The gloss across a curled bank runs across many shafts. Pick
      // out a few narrow, offset reflections along its lit shoulder.
      float band = exp(-23.*(axis-.14)*(axis-.14));
      float glint = smoothstep(.06,.91,.37*grain+.52*crossGrain+.58*wire+.36*lobe+.19*flow+.37*tuft);
      // A second, warmer band turns towards the passenger window. Shift
      // the two lobes in opposite directions across the cuticle.
      float side = dot(sideRay,tangent)+.13-.072*wire+.063*split+.04*lobe;
      float lateral = exp(-38.*side*side);
      float raised = (.2+.8*looseLayer)*smoothstep(.02,.41,t);
      vec3 amber = vec3(.036,.025,.016)*(street+.55*incident);
      vec3 sky = vec3(.047,.059,.073)*incident;
      hair *= vec3(.91,.925,.947) * (1.+.095*wire);
      hair += raised*(.19+1.13*glint)*(.36+.64*facing)
        * (amber*lateral + sky*band)*(.42+.58*cover);
      hair += (.003+.029*glint*band*detail)*incident*(.18+.82*facing)*(.7+.3*flow);
      // The broad sky response should cross the part, with narrower
      // secondary returns on the surface of the raised locks.
      float fan = dot(tangent,normalize(vec3(.28,.86,.19)+.78*sight));
      float coast = fan-.035+.047*split+.029*tuft+.022*crossGrain;
      float highlight = exp(-36.*coast*coast);
      float lifted = smoothstep(.13,.52,t)*(1.-smoothstep(.74,.98,t));
      hair += vec3(.018,.021,.026)*incident*highlight*lifted
        * (.53+.37*looseLayer+.64*glint)*(.54+.46*cover);
      hair = mix(hair,.51*hair+vec3(.006,.004,.003)*incident,foundation);
      // Window-facing fibres transmit warm light from the cheek.
      // Hold a narrow glint on a few shafts running through each tuft.
      float down = smoothstep(.53,.93,t);
      float edgeGlow = max(templeLight,thin*forehead*down*.65);
      vec3 skinLight = vec3(.29,.145,.097)*(.67*incident+.18*street);
      hair = mix(hair,skinLight,edgeGlow*(.29+.21*thin+.13*wire));
      float sparkle = smoothstep(.21,.87,wire+.43*lobe)*closeHair;
      hair += (.012*incident+.008*street)*sparkle*(.27+band+.61*lateral)*(.31+.69*lifted);
      if (named>.5) {
        // A broad reflection from the windscreen crosses the separate
        // locks. Offset the reflection from the side window in the
        // opposite direction, as on a tilted cuticle. Keep the dark
        // roots under the crossing strands out of the brightest lobe.
        float tilt = .062*section+.041*strandLight+.034*tuft+.037*split;
        float windowAxis = dot(tangent,normalize(vec3(-.68,.68,.4)+sight));
        float film = windowAxis-.083+tilt;
        float secondary = dot(tangent,sideRay)+.22-.8*tilt;
        float silk = exp(-52.*film*film);
        float warm = exp(-26.*secondary*secondary);
        float depth = smoothstep(.025,.35,t)*(.54+.46*looseLayer);
        float lit = max(.04,.76+.44*section+.54*strandLight+.29*wire);
        float crest = smoothstep(.27,.98,strandLight+.29*section);
        float room = (.26+.74*max(0.,dot(n,sight)))*(.48+.52*cover);
        vec3 highlightColour = vec3(.069,.079,.099)*silk+vec3(.055,.033,.019)*warm;
        vec3 sheen = highlightColour*(.78+.8*crest)+vec3(.012,.009,.008)*crest;
        hair *= max(.24,.98+.27*section+.33*strandLight+.43*fineShaft);
        hair += depth*lit*room*(incident+.31*street)*sheen;
        float gloss = .031+.095*silk+.083*warm+.013*grain;
        hair += vec3(1.,.95,.90)*incident*reflectionEdge*gloss
          * (.28+.72*max(depth,lifted))*(.35+.65*max(0.,dot(n,sight)));
        // Fine hairs at the hairline transmit a small amount of warm
        // skin colour. Retain silhouette density beyond the temple.
        float hairline = smoothstep(-.149,-.107,soraPart.z)
          *(1.-smoothstep(.051,.071,abs(soraPart.x+.3528)))
          *(1.-smoothstep(1.124,1.164,soraPart.y));
        float fringe = smoothstep(.73,.99,edge+.09*section+.06*strandLight);
        hair += hairline*fringe*vec3(.073,.031,.017)*incident;
        if (soraCurve.x>0.) {
          // The side windows move past the part as the head turns.
          // Use the baked visibility of this exact lock. Light enters
          // between the separate raised tufts even in a dark cabin.
          float key = mix(windowLight.r,windowLight.g,clamp(.36+.31*soraLook.y,.1,.9));
          float fill = dot(windowLight,vec3(.26,.24,.50));
          float visibility = .23+.77*sqrt(fill);
          float sweep = .64*shaft+.39*neighbour+.21*section+(.57-.3*brush)*bank;
          float dye = clamp(.98+.39*sweep+.15*crossing,.28,1.72);
          // Broad soft reflections run across several waves. Tilt the
          // two sharper lobes differently for each shaft, so they catch
          // the glass at slightly different moments in the turn.
          float bankTilt = .16*sweep+.048*tuft+.035*flow;
          float wind = dot(tangent,normalize(vec3(-.09,.97,.68)+.86*sight))-.068;
          float rimAxis = dot(tangent,normalize(vec3(-.89,.51,.35)+.82*sight))+.112;
          float cool = exp(-(49.+31.*brush)*(wind+bankTilt)*(wind+bankTilt));
          float gold = exp(-38.*(rimAxis-.72*bankTilt)*(rimAxis-.72*bankTilt));
          float glimmer = smoothstep(.23,.94,sweep+.27*wire+.29*crossing);
          float crown = smoothstep(.025,.3,t)*(1.-smoothstep(.76,.99,t));
          vec3 filmLight = vec3(.084,.091,.104)*cool*windowLight.b
            + vec3(.096,.065,.042)*gold*key;
          vec3 light = .47*incident+.21*street+.11*vec3(.82,.84,.9);
          vec3 glints = (filmLight*(.32+1.47*glimmer)+vec3(.032,.025,.018)*glimmer*fill)
            * (.41+.59*crown) * (.36+.64*cover);
          // Restore the irregular, dark transmission colour of the
          // layer below the highlights. Avoid a uniform plastic streak
          // around folds facing the light at grazing incidence.
          float resolvedMass = max(grouping,brush);
          vec3 body = mix(hair,.55*hair+vec3(.012,.007,.005)*incident,resolvedMass);
          hair = body*mix(1.,dye,resolvedMass)*visibility
            + light*glints*(.48+.52*resolvedMass)
            + light*vec3(.085,.068,.052)*crossing*(.13+.87*cool)*fill;
        }
      }
    }
    // The hair against the scalp lies beneath the swept temple locks.
    // It receives only the light transmitted through the outer layer.
    if (named>.5) hair *= 1.-.59*foundation;
    gl_FragColor.rgb = (hair+.005*rim*incident) / soraEnamel.x;
  }
`;
