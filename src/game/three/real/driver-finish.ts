export { DRIVER_CLUB } from './driver-jacket';

/**
 * Six adult faces already carried on the street sheet. Measure from the
 * midpoint of the pupils in each cell. The second pair are the full eye
 * separation and the distance down to the lip seam, in atlas pixels.
 */
const faces = [
  [6, -6, 72, 77], [4, -3, 68, 77], [2.5, -5, 69, 76],
  [3, -3, 66, 78], [6.5, -14.5, 75, 82.5], [5.5, -14.5, 75, 82.5],
] as const;

export function driverRegistration(slot: number) {
  const tile = Math.abs(slot) % faces.length;
  const [x, y, separation, lip] = faces[tile]!;
  return [tile * 256 + 128 + x, 6 * 384 + 192 + y, separation / .06304, lip / .0728] as const;
}

/** Diffuse response of the sculpted heads, registered to the resting
 * scan. The live mesh still supplies the response to the moving jaw,
 * cheek and brow. The eyelids and tear film have their own lighting. */
export const CAST_WINDOWS = /* glsl */ `
  #ifndef USE_ALPHATEST
  if (soraActor>=0. && soraPlanesReady>.5) {
    vec2 mm = vec2(soraPart.x+.3528,1.0858-soraPart.y)*1000.;
    vec2 pixel = fwidth(mm);
    float mip = clamp(log2(max(1.,max(pixel.x,pixel.y))),0.,3.);
    vec2 eye = vec2((abs(mm.x)-31.52)*.55,mm.y);
    float area = smoothstep(-.204,-.148,soraPart.z)*smoothstep(-41.,-24.,mm.y)
      * (1.-smoothstep(105.,129.,mm.y))*(1.-smoothstep(65.,77.,abs(mm.x)));
    area *= smoothstep(6.3,13.,length(eye));
    float resolve = 1.-smoothstep(1.4,4.6,max(pixel.x,pixel.y));
    if (area>.0) {
      vec2 cell = vec2(mod(soraActor,4.),floor(soraActor*.25));
      vec2 local = clamp(vec2(80.,44.)+mm,vec2(4.),vec2(156.,172.));
      vec2 uv = (cell*vec2(160.,176.)+local)/vec2(640.,352.);
      vec4 field = textureLod(soraPlanes,uv,mip);
      float turn = clamp(soraLook.y*1.76,-.46,.46);
      float key = mix(field.r,field.g,.21+.41*turn);
      float soft = .38*key+.62*field.b;
      float mouth = (1.-smoothstep(20.,32.,abs(mm.x)))*(1.-smoothstep(4.,14.,abs(mm.y-73.)));
      // Soft transmission through the cheek has a warmer shadow than
      // the reflection of the sky on the forehead and nose. Suppress
      // the resting lip shadow as the mouth opens into a smile.
      vec3 direct = mix(vec3(.97,.99,1.04),vec3(.82,.92,1.09),night);
      vec3 diffuse = vec3(.48,.404,.38)+vec3(.87,.99,1.02)*direct*soft;
      vec3 window = vec3(.24,.215,.18)*(key-.52);
      vec3 scatter = vec3(.062,.024,.011)*cheek*(1.-soft);
      if (resolve>.0) {
        // The irradiance bake is sampled at 1 mm spacing. Red light
        // travels further through the tissue than green and blue. Mix
        // two diffusion radii on the irradiance, before adding the oily
        // reflection. Tile borders are padded by half an 8 mm footprint.
        vec4 wide = textureLod(soraPlanes,uv,2.62);
        float diffuseKey = mix(wide.r,wide.g,.21+.41*turn);
        float broad = .38*diffuseKey+.62*wide.b;
        float coverage = resolve*smoothstep(.76,.985,wide.a);
        vec3 weight = vec3(.69,.24,.083) * (.62+.38*cheek);
        diffuse += coverage * weight * (broad-soft);
        // The window-side malar pad is warmer than the temple. Let
        // the blush travel with the cheek, fading below the jaw.
        float perfusion = (.63+.37*accents.x)*cheek+.54*tip;
        diffuse *= 1.+coverage*perfusion*vec3(.079,-.033,-.058);
      }
      float amount = area*smoothstep(.56,.97,field.a)*(1.-mouth*(.71+.25*effort.z));
      skin *= mix(vec3(1.),diffuse+window+scatter,amount);
    }
    // A grazing source behind the head can shine through the helix,
    // nasal wing and fleshy rim of the cheek. Test the actual rake of
    // the panes before allowing the low sun through the roof or pillars.
    float ear = smoothstep(64.,80.,abs(mm.x))*smoothstep(.161,.203,-soraPart.z)
      * smoothstep(-37.,-6.,mm.y)*(1.-smoothstep(52.,89.,mm.y));
    float wing = (1.-smoothstep(3.,9.,length((abs(mm)-vec2(11.,41.))*vec2(1.,.71))))
      * smoothstep(25.,36.,mm.y)*front;
    float thin = max(ear,max(.63*wing,.35*cheek*front));
    if (resolve*thin>.001) {
      float side = sign(mm.x);
      vec3 light = vec3(.04,.026,.022)*incident + .32*street;
      #if NUM_DIR_LIGHTS > 0
        vec3 source = directionalLights[0].direction * mat3(viewMatrix) * mat3(soraCabinFrame);
        float through = smoothstep(-.04,.85,-dot(viewDir,source));
        float reach = smoothstep(-.39,.58,side*source.x+.33*source.z);
        float open = 1.-smoothstep(.24,.62,source.y);
        if (cabinOwner.w > .0 && distance(soraCabinFrame[3].xyz,cabinOwner.xyz)<.2) {
          float bounce;
          open = paneTransmission(p,source,bounce);
        }
        vec3 radiance = directionalLights[0].color * soraEnamel.x;
        light += radiance/(1.+radiance) * open * reach * (.16+.84*through) * (1.-night);
      #endif
      float path = .41+.59*smoothstep(-.78,.12,dot(viewDir,n));
      skin += vec3(.39,.068,.027)*light*resolve*thin*path;
    }
  }
  #endif
`;

/** Register skin detail on the original rounded head. Preserve the geometry
 * of the nose, jaw and lids, and keep the eyeballs independent of the dye. */
export const DRIVER_FACE = /* glsl */ `
  vec3 complexion = diffuseColor.rgb;
  float skinGrain = 0.;
  #ifdef USE_ALPHATEST
    // The original cutout brows and lashes have a heavy serrated edge at
    // this scale. Retain them as the fallback for an unloaded portrait.
    if (soraCastReady > .5 && soraPart.z > -.141
      && soraPart.y > 1.077 && soraPart.y < 1.106) discard;
    // Keep the original short hair beneath the swept locks. Its
    // cutout tips otherwise protrude below the earlobe as dark flecks.
    // Trim along the nape in head space, easing back into the full cut
    // behind the ear. A few fine ends catch warm light from the neck.
    if (soraActor >= 0. && soraPart.y < 1.041) {
      float drop = (1.014-soraPart.y)*1000.;
      float depth = (-soraPart.z-.236)*1000.;
      float edge = depth-.48*drop+116.*smoothstep(1.014,1.041,soraPart.y);
      float flow = depth+.37*drop+8.*(soraPart.x+.3528);
      float ends = edge+.68*sin(2.1*flow)+.42*sin(5.8*flow);
      if (ends < 0.) discard;
      float soft = 1.-smoothstep(.0,5.,ends);
      complexion += vec3(.17,.069,.039)*soft*soft;
    }
  #else
    vec2 portraitAt = (soraPart.xy - vec2(-.35277,1.0858)) * vec2(1.,-1.);
    vec2 px = portraitAt * soraCast.zw;
    bool named = soraActor >= 0.;
    vec2 texel = fwidth(px);
    vec2 stepPx = texel * (named ? .55 : 1.);
    float level = clamp(log2(max(1., max(texel.x,texel.y) * .63)),0.,4.);
    float skinArea = smoothstep(-.181,-.129,soraPart.z)
      * (1. - smoothstep(.05,.075,abs(portraitAt.x)))
      * (1. - smoothstep(.089,.118,portraitAt.y))
      * smoothstep(-.07,-.04,portraitAt.y);
    float grainArea = smoothstep(-.192,-.138,soraPart.z)
      * (1. - smoothstep(.101,.123,portraitAt.y))
      * smoothstep(-.064,-.038,portraitAt.y);
    if (soraCastReady > .5 && max(skinArea,grainArea) > 0.) {
      // The screen-space portrait fades before it can alias. Keep the
      // sample inside this tile even where the chin turns underneath.
      vec2 uv = (soraCast.xy + clamp(px,vec2(-104.,-89.),vec2(104.,128.))) / vec2(2048.,3072.);
      if (named) {
        // Pupils and lip corners pin the coloured skin. The nose in
        // the frontal photographs sits a little lower on the face.
        // The front projection runs beyond the jaw at a three-quarter
        // angle. Compress the outer few millimetres into bare cheek
        // before the chin turns under, keeping studio grey off the skin.
        vec2 at = px;
        float taper = smoothstep(.032,.083,portraitAt.y);
        float side = max(0.,abs(portraitAt.x)-.029);
        at.x -= sign(portraitAt.x)*side*taper*.51*soraCast.z;
        vec2 noseAt = (portraitAt-vec2(0.,.043))/vec2(.023,.015);
        at.y += 7.*exp(-dot(noseAt,noseAt));
        // Match the corner of the mouth to the raised or resting seam
        // on the rig. Fade the photographed nostrils into the alar rim.
        float corners = smoothstep(.009,.024,abs(portraitAt.x));
        at.y -= 7.*corners*exp(-abs(portraitAt.y-.0728)*92.);
        uv = (soraCast.xy+clamp(at,vec2(-150.,-133.),vec2(150.,212.))) / vec2(1774.,887.);
      }
      vec4 pigment = textureLod(soraCastSheet,uv,level);
      // Retain the change of tone at the orbital rim and upper lip
      // without a second iris over the physical lid during a blink.
      vec3 lowPass = textureLod(soraCastSheet,uv,max(level,1.58)).rgb;
      vec3 contrast = clamp(pigment.rgb-lowPass,vec3(-.058),vec3(.053));
      pigment.rgb += contrast * (.54*(1.-smoothstep(.82,1.67,level)));
      float socketRadius = length(vec2(abs(portraitAt.x)-.03152,2.42*portraitAt.y));
      float socketBlend = smoothstep(.011,.017,socketRadius);
      // The source lower lashes extend below its iris. Exclude just
      // this crescent from both projections, including the detail map.
      float orbitX = (abs(portraitAt.x)-.03152)/.016;
      float troughY = portraitAt.y*1000. + 2.3*orbitX*orbitX + .75*orbitX;
      float trough = (1.-smoothstep(.68,1.1,abs(orbitX))) * smoothstep(2.,5.,troughY)
        * (1.-smoothstep(8.6,12.7,troughY));
      socketBlend *= 1.-.96*trough;
      // The source inner corner is nearer the bridge and slightly
      // lower than the fitted tear duct. Leave the local skin here.
      vec2 innerCorner = vec2(abs(portraitAt.x)-.017, portraitAt.y-.004);
      socketBlend *= smoothstep(.0013,.0059,length(innerCorner));
      // The new atlas has no transparent gutter around the eyes or
      // jaw. Never project the sclera or background onto turning skin.
      if (named) {
        float outline = .071-.46*max(0.,portraitAt.y-.049);
        skinArea *= 1.-smoothstep(outline-.025,outline,abs(portraitAt.x));
        float nostril = length(vec2(abs(portraitAt.x)-.010,2.*(portraitAt.y-.045)));
        pigment.rgb = mix(lowPass,pigment.rgb,smoothstep(.004,.010,nostril));
        socketBlend *= smoothstep(.016,.022,length(vec2(abs(portraitAt.x)-.03152,2.38*portraitAt.y)));
        // Keep the photographed eyebrows and lower lashes out of the
        // moving groom. Fade back onto the temple and the cheekbone.
        vec2 socket = vec2(abs(portraitAt.x)-.032,portraitAt.y*.92);
        float clearBrow = length((socket+vec2(0.,.016))*vec2(.62,1.));
        float clearLid = length((socket-vec2(0.,.004))*vec2(.67,1.));
        socketBlend *= smoothstep(.011,.020,clearBrow)*smoothstep(.007,.018,clearLid);
      }
      float cover = pigment.a * skinArea * (1.-smoothstep(2.45,4.,level-(named ? .86 : 0.)));
      // The cutscene study is already exposed for diffuse daylight.
      // Allow the two windows to light it without bleaching the cheek.
      vec3 gain = named ? vec3(1.105,1.078,1.047) : vec3(1.18,1.16,1.14);
      if (named && socketBlend < 1.) {
        // Fill the exposed ring around the lids from the same cheek.
        // Follow the light change across the nose, but keep the sampled
        // skin below the source eye even while the driver is blinking.
        vec2 bone = vec2(clamp(abs(portraitAt.x),.020,.046)*sign(portraitAt.x),
          .017+.26*abs(portraitAt.y));
        vec2 sampleUV = (soraCast.xy+bone*soraCast.zw)/vec2(1774.,887.);
        vec3 pad = textureLod(soraCastSheet,sampleUV,max(level,1.25)).rgb;
        complexion = mix(complexion,pad*gain,.65*cover*(1.-socketBlend));
      }
      complexion = mix(complexion, pigment.rgb * gain, (named ? .94 : .89) * cover * socketBlend);
      // Use the extra dermis for fine grain only on the named cast.
      // A full-strength second face would duplicate its nostrils, lip
      // corners and age lines over the actor's own skin.
      float grainId = mod(soraSlot,named ? 4. : 6.);
      float micro = named ? .32*smoothstep(.017,.037,abs(portraitAt.x)) : 1.;
      complexion = skinDetail(complexion,portraitAt*1000.,grainId,
        max(stepPx.x,stepPx.y), micro*grainArea*(1.-.94*trough), 0., skinGrain);
      // Shade the lid itself. Leave the highlight on the cornea free
      // to move with the viewer, independently of this crease.
      float arc = (abs(portraitAt.x)-.03152) / .016;
      float lid = portraitAt.y + .005 * (1.-arc*arc) + .0015*arc;
      float lash = (1.-smoothstep(.0004,.0018+.0006*stepPx.y,abs(lid)))
        * (1.-smoothstep(.71,1.06,abs(arc))) * (1.-smoothstep(1.,2.5,level));
      complexion *= 1.-.58*lash*skinArea*(1.-.86*soraLook.w);
      // Keep the finest pores irregular in size and placement, and
      // fade them before they can resolve as isolated dark pixels.
      float poreScale = 1.-smoothstep(.067,.26,max(stepPx.x,stepPx.y));
      // The measured relief already supplies pits at macro distance.
      // Use stippling only as a fallback while it loads on a named head.
      if (poreScale > .0 && (!named || soraSurfaceReady < .5)) {
        vec2 cell = mat2(.81,-.59,.59,.81)*px*2.45;
        cell += .31*sin(.87*cell.yx+vec2(.27,.42)*cell+soraSlot);
        vec3 rnd = fract(floor(cell).xyx * vec3(.1031,.1030,.0973));
        rnd += dot(rnd,rnd.yzx+33.33);
        vec2 spot = fract(cell)-.21-.58*fract((rnd.xx+rnd.yz)*rnd.zy);
        float size = fract((rnd.z+rnd.x)*rnd.y);
        float pit = exp(-(29.+33.*size)*dot(spot,spot));
        complexion *= 1.-.079*(pit-.063)*size*skinArea*poreScale;
      }
      // Blend the orbit back into skin without projecting the second
      // eye on the cheek. Break up the otherwise smooth lower roll.
      float recess = max(1.-smoothstep(.007,.018,socketRadius),trough);
      if (recess > .0 && skinArea > .0) {
        float fleck;
        vec2 sampleAt = vec2(portraitAt.x*1000.,29.+portraitAt.y*890.);
        complexion = skinDetail(complexion,sampleAt,grainId,
          max(stepPx.x,stepPx.y),(named ? .21 : .53)*recess*skinArea,0.,fleck);
        float fold = troughY - 5.29 + .17*sin(5.42*arc+soraSlot) + .42*fleck;
        float roll = .074*exp(-1.38*(fold+.81)*(fold+.81)) - .135*exp(-3.85*fold*fold);
        if (named) roll *= .26+.52*soraFeatures.w;
        float fine = 1.-smoothstep(.16,.65,max(stepPx.x,stepPx.y));
        complexion *= 1. + .20*fleck + recess*(.52+.48*fine)*roll;
      }
      // Short, dark regrowth between shaves. The individual shafts lie
      // down and out along the jaw. Integrate to a faint cool veil as
      // they fall below the size of a pixel.
      vec2 beardAt = 1000.*portraitAt;
      float age = named ? soraFeatures.w : fract(.29+.417*soraSlot);
      float jawMask = smoothstep(22.,42.,abs(beardAt.x))*smoothstep(51.,79.,beardAt.y)
        + (1.-smoothstep(22.,42.,abs(beardAt.x)))*smoothstep(85.,98.,beardAt.y);
      float philtrum = abs(abs(beardAt.x)-10.5);
      float shave = (1.-smoothstep(3.,12.,philtrum))*(1.-smoothstep(1.,5.,abs(beardAt.y-61.8)));
      float regrowth = max(jawMask,.56*shave)*skinArea*age;
      if (regrowth>.001) {
        float detail = 1.-smoothstep(.076,.38,max(stepPx.x,stepPx.y));
        vec2 site = beardAt*1.39 + soraSlot*17.;
        vec3 seed = fract(floor(site).xyx*vec3(.1041,.1127,.0932));
        seed += dot(seed,seed.zyx+22.41);
        vec3 rnd = fract((seed.xyx+seed.yzz)*seed.zyx);
        vec2 fibre = fract(site)-(.235+.53*rnd.xy);
        fibre.x -= fibre.y*(.54*sign(beardAt.x)+.51*(rnd.y-.5));
        float shaft = exp(-dot(fibre*fibre,vec2(177.,43.)))*smoothstep(.27,.76,rnd.z);
        complexion *= 1.-regrowth*(vec3(.044,.035,.029)+detail*.57*shaft);
      }
      // A feathered brow follows the outer corner, under the fringe.
      float browX = (abs(portraitAt.x) - .035) / .025;
      float line = portraitAt.y + .014 + .004*browX - .005*browX*browX;
      if (named) {
        // Same quadratic arc as the groom, in resting head space.
        float t = clamp((abs(portraitAt.x)-.012)/.042,0.,1.);
        float rise = mix(soraArch.x,soraArch.z,t)
          + (soraArch.y-.5*(soraArch.x+soraArch.z))*4.*t*(1.-t);
        line = (portraitAt.y+.001*rise)/soraArch.w;
        browX = (abs(portraitAt.x)-.033)/.022;
      }
      float resolveBrow = 1.-smoothstep(.43,1.48,stepPx.y);
      float filaments = .00045 * sin(2710.*(line+.66*portraitAt.x)) * resolveBrow;
      float hairs = (1.-smoothstep(.0012,.0048,abs(line+filaments)))
                  * (1.-smoothstep(.64,1.03,abs(browX)));
      // A diffuse root shadow lies beneath the individual brow shafts.
      float density = smoothstep(.18,.61,abs(browX));
      float browShade = 1.-smoothstep(.0008,.0058,abs(line+.54*filaments));
      float root = named ? mix(.54,.74,smoothstep(.70,1.15,soraArch.w)) : .22;
      complexion *= 1.-skinArea*(root*hairs + .16*browShade*(1.-.73*density));
      // Smooth, shallow contact shadow on the forehead under the part.
      float fall = portraitAt.y + .029 + .006*sin(portraitAt.x*87.);
      if (soraShadeReady < .5) complexion *= 1.-.36*skinArea*(1.-smoothstep(-.016,.019,fall));

    }
  #endif
`;
