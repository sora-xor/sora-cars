import { ACTORS } from '../driver-actors';
import * as THREE from 'three';
import { TEAR_RIM } from './driver-eyes';
import fit from './suiren.generated.json';

// Four ribbons fitted to the actual globe and inner orbital rim. Each
// station stores Y, Z, stroke Y/Z and the mid-blink bulge in 10 µm.
let surface: THREE.BufferGeometry | undefined;
const fabric = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
fabric.name = 'Suiren folds';

function fittedSurface() {
  const positions: number[] = [], motion: number[] = [], uv: number[] = [], triangles: number[] = [];
  const step = fit.stations.length;
  let j = 0;
  for (const side of [-1,1]) for (const lid of [8,9]) {
    for (let col=0; col<fit.columns; col++) {
      const x = -10.12 + 22.32 * col / (fit.columns-1);
      for (const t of fit.stations) {
        const i = positions.length / 3;
        positions.push(-.35277 + side*(31.52+x)*.001,1.0858+fit.rows[j++]!*.00001,fit.rows[j++]!*.00001);
        motion.push(fit.rows[j++]!*.00001,fit.rows[j++]!*.00001,fit.rows[j++]!*.00001,lid);
        uv.push(x,t);
        if (t && col) {
          const a=i-1-step,b=i-1,c=i,d=i-step;
          if ((side>0)===(lid===8)) triangles.push(a,b,c, a,c,d);
          else triangles.push(a,c,b, a,d,c);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('soraLay',new THREE.Float32BufferAttribute(motion,4));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return geometry;
}

/** One shared surface for extreme close-ups. The original moving aperture
 * remains underneath and handles the smaller on-screen eyes by itself. */
export function driverLids() {
  const lod = new THREE.LOD();
  lod.name = 'Suiren';
  const folds = new THREE.Mesh(surface ??= fittedSurface(),fabric);
  lod.position.set(-.35277,1.0858,-.118);
  folds.position.copy(lod.position).negate();
  lod.addLevel(folds,0);
  lod.addLevel(new THREE.Group(),2.4,.08);
  return lod;
}

// Relief, pigment variation, surface film and the reference cheek.
// The final channel chooses a Suhada cell, independent of grid position.
const skinProfiles = {
  [ACTORS.aki]:    [.88, .97, .46, 2],
  [ACTORS.ren]:    [.97, .89, .54, 0],
  [ACTORS.mei]:    [.93, 1.1, .42, 3],
  [ACTORS.daichi]: [1.13,1.1, .49, 1],
  [ACTORS.yui]:    [.85, .93, .38, 2],
  [ACTORS.jun]:    [1.04,.96, .51, 0],
  [ACTORS.rei]:    [.89, .88, .44, 3],
  [ACTORS.toru]:   [1.09,1.1, .47, 1],
} as const;

// Use one diffuse return at the join between the head and the moving
// surface. They have different normals and texture coordinates. Matching
// the reflected light here prevents a hard outline at the fixed rim.
export const ORBIT_LIGHT = /* glsl */ `
  uniform sampler2D soraSurface;
  uniform float soraSurfaceReady;

  // One registered Kinu sample supplies both the colour of the surface
  // and its response to the windows. Distances are millimetres.
  const vec4 skinProfiles[${Object.keys(skinProfiles).length}] = vec4[](
    ${Object.values(skinProfiles).map(row => 'vec4(' + row.join(',') + ')').join(',\n    ')}
  );
  vec4 skinProfile(float slot) {
    return skinProfiles[clamp(int(slot),0,skinProfiles.length()-1)];
  }
  struct SkinFinish {
    vec3 tint;
    float sparkle;
    float coverage;
    float film;
    vec2 normalXY;
  };
  SkinFinish skinFinish(vec2 mm, float slot, float pixel) {
    if (soraSurfaceReady < .5 || pixel > .83) return SkinFinish(vec3(0.),0.,0.,0.,vec2(0.));
    float seed = fract(.618034*slot);
    vec2 eye = vec2(abs(mm.x)-31.52,mm.y);
    float tissue = 1.-smoothstep(.73,1.51,length(eye/vec2(18.,9.)));
    float arc = eye.y-.068*eye.x+.011*eye.x*eye.x;
    vec2 mapAt = mm + vec2(.7,.54)*sin(.32*mm.yx+seed*6.);
    mapAt += .093*sin(3.03*mm.yx+.73*mm);
    mapAt.y += tissue*(.47*arc+.114*sin(eye.x*.97+eye.y*.4));
    vec2 uv = mat2(.96,.28,-.28,.96)*mapAt/48.+vec2(seed,2.7*seed);
    float lod = log2(max(1.,pixel*14.));
    vec3 pores = textureLod(soraSurface,uv,lod).rgb - vec3(.488,.523,.45);
    // Separate the local slope from the skin colour. Measure the
    // height derivatives on two orthogonal axes at the resolved mip.
    // Turn them back from the patch into the moving head frame.
    vec4 profile = skinProfile(slot);
    vec2 normalXY = vec2(0.);
    float cavity = 0.;
    float closeUp = 1.-smoothstep(.075,.28,pixel);
    if (closeUp > .01) {
      vec2 dx = vec2(.82*exp2(lod)/768.,0.);
      vec2 dy = dx.yx;
      vec2 minus = vec2(textureLod(soraSurface,uv-dx,lod).r,textureLod(soraSurface,uv-dy,lod).r);
      vec2 plus = vec2(textureLod(soraSurface,uv+dx,lod).r,textureLod(soraSurface,uv+dy,lod).r);
      vec2 slope = mat2(.96,-.28,.28,.96)*(minus-plus);
      // The same four neighbours distinguish a recessed pore from a
      // dark pigment spot. Only a hollow traps light on all four sides.
      vec2 recess = .5*(minus+plus) - vec2(.488+pores.r);
      cavity = smoothstep(.013,.146,min(recess.x,recess.y))*closeUp;
      // Tame the deepest sampled pits so they cannot flash white.
      normalXY = slope*inversesqrt(1.+6.*dot(slope,slope))*(.92-.32*tissue)*profile.x*closeUp;
    }
    float relief = dot(normalXY,vec2(-.71,.70));
    float oil = smoothstep(.04,.27,pores.z+.19*relief);
    float gain = (1.-smoothstep(.27,.83,pixel))*(1.-.30*tissue);
    vec3 tint = profile.y*pores.g*vec3(.20,.31,.39);
    tint += (.28*min(.035,pores.r)+.27*relief+.09*pores.r)*closeUp;
    tint -= profile.x*vec3(.21,.249,.26)*cavity;
    // Slow shifts in capillary colour travel with the tissue rather
    // than the cabin light. Preserve the broad tone of the portrait.
    vec2 patchUV = mat2(.38,-.29,.29,.38)*uv+vec2(.31,.23);
    vec2 mottling = textureLod(soraSurface,patchUV,max(1.45,lod-1.)).gb-vec2(.523,.45);
    float cheek = 1.-smoothstep(8.,30.,length(eye-vec2(6.,-27.)));
    float blood = (.83*mottling.y-.41*mottling.x)*(.56+.57*cheek);
    tint += vec3(.165,-.136,-.182)*blood + vec3(.14,.18,.20)*mottling.x;
    // Wrinkles gather into short, uneven arcs alongside the lower
    // rim. Their fine shadows stay registered across the mesh seam.
    float band = smoothstep(2.66,4.4,-arc)*(1.-smoothstep(5.,9.1,-arc));
    float line = arc+.21*sin(.7*eye.x+seed)+.16*pores.g;
    float fold = sin(4.2*line+.49*sin(.41*eye.x-1.48*line));
    float breakup = smoothstep(-.14,.25,pores.g+.13*cos(.67*eye.x+line));
    tint += tissue*band*breakup*closeUp*(.08*fold+.042*sin(11.1*line+.4*eye.x));
    // Less light comes back from a pore than from the raised, oily
    // rim beside it. As the pits recede only the wider film remains.
    float film = clamp(profile.z+2.31*pores.b+.65*mottling.y+.72*closeUp*pores.r-.44*cavity,0.,1.);
    return SkinFinish(gain*tint,gain*.009*oil*closeUp,gain*(1.-tissue),film,normalXY);
  }

  // Sample bare cheek skin from the same study, losing the baked
  // colour and illumination. Both meshes use orbital millimetres so
  // fine texture stays registered at the fixed edge during a blink.
  float orbitRelief(vec2 mm, float identity, float pixel) {
    if (soraDermisReady < .5 || pixel > .48) return 0.;
    float seed = fract(identity*.618034);
    vec2 p = vec2(abs(mm.x)-31.52,mm.y);
    float side = sign(mm.x)*(mod(identity,2.)<1. ? 1. : -1.);
    int tile = int(mod(floor(mod(identity,6.)*.25),4.));
    #ifdef SORA_SEATED_CAST
      if (soraActor>=0.) tile = int(skinProfile(identity).w);
    #endif
    vec2 origin = skinEyes[tile].xy+vec2(0.,1024.*float(tile/2));
    vec2 patchAt = vec2(185.+12.*seed,166.+16.*side);
    // Follow the curve of the orbit and stretch fine lines laterally.
    patchAt += vec2(5.5*p.x+1.32*p.y,8.5*p.y-.85*p.x+.038*p.x*p.x);
    patchAt += vec2(1.8*sin(.83*p.y+seed),1.2*sin(.74*p.x+side));
    vec2 uv = (origin + patchAt*vec2(side,1.))/vec2(1536.,2048.);
    float lod = log2(max(1.,pixel*7.));
    vec3 fine = textureLod(soraDermis,uv,lod).rgb;
    vec3 smoothSkin = textureLod(soraDermis,uv,lod+2.25).rgb;
    float variation = dot((fine-smoothSkin)/max(vec3(.09),smoothSkin),vec3(.29,.54,.17));
    return clamp(variation,-.25,.22)*(1.-smoothstep(.11,.48,pixel));
  }

  vec3 rimReturn(float upper, float x, float seed, float night, vec3 street) {
    vec3 tint = mix(vec3(.478,.254,.198),vec3(.384,.191,.146),upper);
    float corner = smoothstep(6.3,11.,abs(x-.7));
    float skin = 1. - .14*seed - .17*corner + .037*sin(.76*x+seed);
    #ifdef SORA_SEATED_CAST
      // The upper lid comes out from under the brow as it rolls over
      // the globe. Match the illumination on both sides of the join.
      if (soraActor >= 0.) {
        float shut = smoothstep(.22,.95,driverClosure());
        skin *= mix(1.57+.16*shut,1.+1.41*shut,upper);
        // Both rims meet the same patch of skin at the canthus. Keep
        // that patch still as the upper lid rolls over the eye.
        float anchor = smoothstep(7.95,10.93,abs(x-1.));
        tint = mix(tint*skin,canthusTint(x,seed),anchor);
        skin = 1.;
      }
    #endif
    return tint * skin * lidIrradiance(night,street);
  }
`;

export const SOCKET_RETURN = /* glsl */ `
  vec2 orbital = vec2(abs(soraPart.x+.35277)-.03152,soraPart.y-1.0858)*1000.;
  if (abs(orbital.x-1.)<19. && abs(orbital.y)<16. && soraPart.z>-.149) {
    vec2 contour = eyeEdges(orbital.x);
    float top = contour.x+1.74, low = contour.y-1.46;
    float upper = step(.5*(top+low),orbital.y);
    float d = abs(orbital.y-mix(low,top,upper));
    float blend = (1.-smoothstep(.12,2.08,d)) * (1.-smoothstep(11.2,13.8,abs(orbital.x-1.)));
    #ifdef SORA_SEATED_CAST
      if (soraActor>=0.) {
        // The visible edge cuts across the ribbon before its final
        // row, especially on the lower lid and at the tear duct.
        float end = abs(orbital.x-1.);
        float across = smoothstep(8.86,10.85,end)*(1.-smoothstep(11.19,14.6,end));
        float bridge = 1.-smoothstep(1.35,4.41,abs(orbital.y-.5*(top+low)));
        // The fold ends *above* the visible cheek. A symmetric plateau
        // around that line leaves a dark band under the lower lashes.
        // Keep the shared light up to the join. Let it scatter over the
        // cheek on two scales, shortening the roll as the cheek rises.
        float below = low-orbital.y + .26*cheekSquint();
        float roll = .68*smoothstep(-.68,2.17,below)+.32*smoothstep(-.21,4.36,below);
        float lowerBlend = (1.-roll)*(1.-smoothstep(10.2,14.3,end));
        float upperBlend = (1.-smoothstep(.56,2.31,d))*(1.-smoothstep(10.4,12.9,end));
        blend = max(mix(lowerBlend,upperBlend,upper),across*bridge);
      }
    #endif
    float local = smoothstep(-.149,-.139,soraPart.z);
    vec3 glow = rimReturn(upper,orbital.x,fract(.618*soraSlot),night,street);
    skin = mix(skin,glow/max(.13,shadow),blend*local);
    float cheek = (1.-upper)*smoothstep(1.,2.1,d)*(1.-smoothstep(2.7,5.4,d));
    skin *= 1.+.085*local*cheek*(1.-smoothstep(6.,13.,abs(orbital.x-1.)));
    float soften = (1.-smoothstep(12.,18.8,abs(orbital.x-1.))) * (1.-smoothstep(10.,15.9,abs(orbital.y)));
    float relief = orbitRelief(vec2((soraPart.x+.35277)*1000.,orbital.y),soraSlot,orbitPixel);
    float detail = 1.-smoothstep(.14,.63,orbitPixel);
    // Tuck the upper edge into the brow with a narrow contact shadow
    // and a soft roll above it. Both die out towards the tear duct.
    float hood = orbital.y-top-.32-.20*sin(.41*orbital.x+soraSlot)-.32*relief;
    float roll = .069*exp(-1.81*(hood-.88)*(hood-.88)) - .133*exp(-4.4*hood*hood);
    float pleat = smoothstep(-10.,-5.,orbital.x)*(1.-smoothstep(7.,12.,orbital.x));
    skin *= 1. + local*soften*(.71*relief + detail*pleat*roll);
    #ifdef SORA_SEATED_CAST
      if (soraActor>=0.) {
        // A soft fold above the upper lash bed, deeper towards the
        // outer corner. It flattens as the lid rolls down in a blink.
        float offset = soraLidArc.z+.053*orbital.x+.11*sign(soraPart.x+.35277);
        float furrow = hood-offset-.09*sin(.87*orbital.x+soraSlot);
        // Integrate both sides of the fold across the pixel footprint
        // so the crease survives the pull back to a dialogue framing.
        float blur = .33*orbitPixel*orbitPixel;
        float groove = .27+blur;
        float pad = .75+blur;
        float hoodShade = .20*exp(-furrow*furrow/groove)*sqrt(.27/groove);
        float topLight = .093*exp(-(furrow+.86)*(furrow+.86)/pad)*sqrt(.75/pad);
        float fold = (1.-driverClosure())*soraLidArc.w*(1.+.28*cheekSquint());
        float visible = 1.-smoothstep(.92,2.4,orbitPixel);
        skin *= 1.+local*soften*pleat*fold*visible*(topLight-hoodShade);
        // The underside of the pad returns warm cheek light. It
        // gathers beneath the lower lashes as the cheeks rise.
        float bag = orbital.y-low+2.15-.017*orbital.x*orbital.x+.75*cheekSquint();
        float cushion = exp(-.42*bag*bag)-.69*exp(-1.54*(bag+1.62)*(bag+1.62));
        skin *= 1.+vec3(.124,.098,.081)*local*pleat*cushion*(.54+1.6*cheekSquint());
      }
    #endif
  }
  skin += skinMask*(skin*cheekFinish.tint + incident*cheekFinish.sparkle);
`;

export const LID_SURFACE = /* glsl */ `
  float edge = 1. - vMargin.y;
  float x = vMargin.x;
  float closing = driverClosure();
  float upper = vMargin.z;
  // Follow the Suiren stroke at this column. At the corners the
  // upper margin travels less than a millimetre during a full blink.
  vec2 aperture = eyeEdges(x);
  float span = aperture.x-aperture.y;
  float travel = mix(.14*span-.155,.86*span-.425,upper);
  float depth = mix(1.65,2.20,upper) + closing*travel
    - (1.-upper)*1.4*cheekSquint()*(1.-soraLook.w);
  float gap = vMargin.y * depth;
  float fade = 1. - smoothstep(8.6,11.42,abs(x-1.));
  float pixel = clamp(.5*(fwidth(gap)+fwidth(x)),.035,1.2);
  float seed = fract(.618*soraSlot);
  // The inner lip of the lid is wet and pink. The darker outer roll
  // is where the lash roots enter. Avoid a solid eyeliner stripe.
  float rimWidth = mix(.198,.312,upper)+.023*sin(2.1*x+seed);
  float freckle = sin(3.41*x)*sin(1.87*x+4.1*seed);
  float fine = 1.-smoothstep(.08,.43,pixel);
  float side = sign(soraPart.x+.35277);
  float ink = 0.;
  #ifdef SORA_SEATED_CAST
    if (soraActor>=0.) {
      // Groups of follicles break up the outer edge of the waterline.
      // Keep the pale inner lip continuous under the tear reflection.
      float roots = 6.43*x+side+5.23*seed+.73*sin(3.11*x+side);
      ink = fine*(.54*sin(roots)+.46*sin(1.83*roots+.55*freckle));
      rimWidth += fine*(.043*freckle+.026*sin(1.4*x+side))-.034*ink;
    }
  #endif
  float rimLight = 1.-smoothstep(rimWidth-.14,rimWidth+.13+pixel,gap);
  float lash = exp(-pow(abs(gap-rimWidth-.14-.032*freckle)*mix(3.7,2.53,upper),2.));
  vec3 front = (incident*.45 + vec3(.056,.041,.034) + dash*.21);
  vec3 flesh = vec3(.43,.204,.147) * (1.-.13*seed);
  float grain;
  vec2 skinAt = vec2(side*(38.+x), 28.+mix(9.,0.,upper)+gap);
  float grainAmount = .57;
  #ifdef SORA_SEATED_CAST
    if (soraActor>=0.) {
      // Thin lid skin gathers along the lash bed. Spread the bare
      // cheek sample into finer, lateral folds as the lid unrolls.
      skinAt.y += .47*gap+.13*sin(x*.8+side)+.14*freckle;
      grainAmount *= mix(.73,.38,upper*closing);
    }
  #endif
  flesh = skinDetail(flesh,skinAt,mod(soraSlot,6.),pixel,grainAmount,0.,grain);
  float pleat = sin(12.57*vMargin.y + .34*x + sin(x*1.73)) * sin(1.09*x + .8*seed);
  flesh *= 1. + .163*grain + .035*pleat*upper*(1.-smoothstep(.11,.46,pixel));
  // The lid runs into the existing outer skin at a soft crease.
  // Keep the pattern attached to the margin through the downstroke.
  float crease = gap-1.38-.29*sin(x*.49)-closing*travel*.32;
  float fall = smoothstep(.50,1.,vMargin.y);
  flesh *= 1. - .20*exp(-crease*crease*4.)*upper*mix(1.,.14,closing)*soraLidArc.w;
  flesh *= 1. + .37*fall*upper - .085*fall*(1.-upper);
  flesh *= 1. - .23*upper*edge + .09*sin(3.14159*vMargin.y);
  float clump = sin(2.1*x+.47*side);
  float tuft = 1. + (.12*clump+.11*freckle)*fine;
  #ifdef SORA_SEATED_CAST
    if (soraActor>=0.) {
      tuft = clamp(tuft*.83+.28*ink,.47,1.23);
      float offset = gap-rimWidth-.07;
      float bed = exp(-offset*offset/(.022+.5*pixel*pixel))*fade*fine;
      flesh *= 1.-bed*vec3(.18,.23,.21)*(.54+.46*ink);
    }
  #endif
  flesh *= 1. - lash*mix(.26,.63,upper)*fade*tuft;
  vec3 wet = mix(vec3(.43,.159,.125),vec3(.209,.083,.064),upper);
  #ifdef SORA_SEATED_CAST
    if (soraActor >= 0.) {
      float shut = smoothstep(.22,.95,closing);
      float convex = sin(3.14159*vMargin.y)*fade;
      front *= mix(1.24+.15*shut,1.+(.92+.43*convex)*shut,upper);
      // A soft, interrupted highlight follows the convex face of
      // the lid. Leave the lash roots matte and the inner rim wet.
      float ridge = gap-.94-.14*clump-.24*closing*travel;
      float pad = exp(-3.7*ridge*ridge)*convex*(1.-.78*shut);
      front += vec3(.097,.104,.112)*pad*(.85+.35*freckle+.18*grain);
      float duct = smoothstep(5.6,10.2,-x);
      wet *= 1.+vec3(.24,-.07,-.05)*duct;
      flesh *= 1.+vec3(.071,-.018,-.024)*duct*edge;
      // The wet margin becomes a narrow contact shadow on closure.
      // Suppress the broad pink band, preserving the fine wet seam.
      float seal = shut*smoothstep(.02,.38,gap);
      wet = mix(wet,flesh,.81*seal);
      wet *= 1.+fine*(.052*clump+.05*ink)*smoothstep(.06,.25,gap);
    }
  #endif
  vec3 light = mix(flesh,wet,rimLight)*front;
  float lowerFilm = (1.-upper)*exp(-pow(abs(gap-.112)*7.,2.))*fade;
  float spark = smoothstep(.21,.9,sin(.86*x+.58*sin(1.33*x)));
  #ifdef SORA_SEATED_CAST
    if (soraActor >= 0. && upper < .5 && gap < .72) {
      // Continue the wet reflection over the outer edge. The globe
      // and moving lid run in opposite directions from the same seam.
      float rimX = x, rimY = -gap, rimSide = side, rimPixel = pixel;
      vec2 rimView = (normalize(vViewPosition)*mat3(viewMatrix)*mat3(soraCabinFrame)).xy;
      ${TEAR_RIM}
      light += tearLight*fade*(1.-closing)*(1.-smoothstep(.24,.72,gap));
      spark = .085+.26*breakUp;
    }
  #endif
  light += (vec3(.17,.19,.23)+street*.52) * (.026+.19*spark)*lowerFilm*(1.-closing);
  light += vec3(.023,.016,.014)*fall*(.72+.28*upper)*(.64+.36*closing);
  light += vec3(.015,.007,.006)*upper*closing;
  light *= 1.-.59*closing*exp(-gap*3.8);
  float join = smoothstep(.32+.15*upper*closing,.97,vMargin.y);
  vec3 surround = rimReturn(upper,x,seed,night,street);
  // The outer corner meets the socket at a steeper angle. Blend
  // across its last millimetre as well as along the upper rim.
  float corner = smoothstep(8.28,10.91,abs(x-1.));
  join = max(join,corner*smoothstep(.01,.38,vMargin.y));
  float end = smoothstep(9.87,11.09,abs(x-1.));
  float blend = max(join,end*.89);
  float returnGain = 1.-corner*.09;
  #ifdef SORA_SEATED_CAST
    if (soraActor>=0.) {
      // The lower cheek crosses roughly a third of the way into
      // the strip. Reach the shared skin colour before that cut.
      float anchor = smoothstep(8.65,10.96,abs(x-1.));
      float merge = smoothstep(.037+.25*upper,.315+.455*upper,vMargin.y);
      blend = max(blend,max(merge,anchor));
      returnGain = 1.;
    }
  #endif
  light = mix(light,surround*returnGain,blend);
  float socketCrease = abs(x-1.)-9.2;
  light *= 1.-.13*exp(-.51*socketCrease*socketCrease-.79*gap*gap)*(1.-end);
  float relief = orbitRelief((soraPart.xy-vec2(-.35277,1.0858))*1000.,soraSlot,pixel);
  float hood = (vMargin.y-1.)*depth-.32-.20*sin(.41*x+soraSlot)-.32*relief;
  float pleatEnd = smoothstep(-10.,-5.,x)*(1.-smoothstep(7.,12.,x));
  light *= 1. + (.71*relief - .133*upper*pleatEnd*exp(-4.4*hood*hood)*(1.-smoothstep(.14,.63,pixel)))
    * smoothstep(.12,.52,gap);
  vec2 mm = (soraPart.xy-vec2(-.35277,1.0858))*1000.;
  float dry = smoothstep(.12,.53,gap);
  SkinFinish finish = skinFinish(mm,soraSlot,pixel);
  light += dry*(light*finish.tint + incident*finish.sparkle);
  if (soraLakeReady > .5 && upper < .5 && gap < .4 && pixel < .34) {
    vec2 uv = vec2((x+11.)/24.,.875-gap/3.84);
    vec3 film = textureLod(soraLake,uv,log2(max(1.,pixel*24.))).rgb;
    float shine = smoothstep(.046,.21,film.g-.5);
    float amount = fade*(1.-closing)*(1.-smoothstep(.08,.34,pixel));
    light += amount*vec3(.082,.09,.1)*shine*max(.0,film.b-.125);
  }
  gl_FragColor.rgb = light / soraEnamel.x;
`;
