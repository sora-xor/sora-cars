import * as THREE from 'three';
import { decorateRealGloss } from './gloss';
import { natureUniforms } from './nature-trees';

// A shoot has the phase of its parent tree. The same displacement runs
// in both passes. Only the flexible part turns in a breeze, keeping
// the base of each petiole at its socket.
const motion = /* glsl */ `
  attribute vec4 haMotion;
  uniform float natureTime, natureWind;
  vec3 haBreeze(vec3 p, vec2 vein) {
    #ifdef USE_INSTANCING
      if (vein.x < 1.5) {
        float flutter = sin(natureTime * 2.3 + dot(instanceMatrix[3].xyz, vec3(1.7,2.3,1.1)));
        p.z += natureWind * flutter * p.y*p.y * (.039 + .04*haMotion.w);
      }
      // Resolve the parent's world displacement in this blade's scaled,
      // orthogonal frame before projection, shadow lookup or depth output.
      float sway = sin(natureTime * .83 + haMotion.x) * .62 + sin(natureTime * 1.61 + haMotion.x * 1.7) * .28;
      vec3 delta = vec3(haMotion.y,0.,haMotion.z) * (.075 * natureWind * haMotion.w * sway);
      mat3 basis = mat3(instanceMatrix);
      vec3 scale2 = vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
      p += (delta * basis) / max(scale2,vec3(1.e-15));
    #endif
    return p;
  }
`;

const irradiance = /* glsl */ `
  varying vec2 vHaVein;
  varying vec3 vHaLeaf;
  varying vec4 vHaLamp;
  uniform vec4 natureLamps[16];
  uniform float natureLampLevel;
  uniform vec2 natureFloraLamp, natureLampCone;
  void haSurface(vec3 point) {
    vHaVein = uv;
    // Seed the variations at the stalk so that moving the camera and
    // changing batches keep the same pigment pattern on each blade.
    float seed = .37;
    #ifdef USE_INSTANCING
      seed = fract(dot(instanceMatrix[3].xyz,vec3(7.711,9.317,3.893)));
    #endif
    vHaLeaf = vec3(position.xy, seed);
    // Carry the incident direction and total energy together. Using one
    // weighted direction lets the fragment normal catch the lamp glint
    // without scanning all sixteen light heads again at each pixel.
    vec3 toward = vec3(0.);
    float power = 0., pool = 0.;
    if (natureLampLevel > 0.) {
      for (int i=0;i<16;++i) {
        vec4 lamp = natureLamps[i];
        vec3 L = lamp.xyz - point;
        float d2 = max(dot(L,L),1.);
        float down = clamp(L.y * inversesqrt(d2), 0., 1.);
        float edge = 1. - smoothstep(48.,196.,d2);
        float falloff = lamp.w * edge / d2;
        float spill = falloff * smoothstep(.1,.75,down);
        power += spill;
        float cone = smoothstep(natureLampCone.x, max(natureLampCone.x+.001,natureLampCone.y), down);
        float spot = cone * edge * falloff;
        pool += spot;
        toward += L * inversesqrt(d2) * (spill + 3.*spot);
      }
    }
    float direct = pool * natureFloraLamp.x / max(.001,natureFloraLamp.y);
    vec3 ray = mat3(viewMatrix) * toward * inversesqrt(max(1.e-12,dot(toward,toward)));
    vHaLamp = vec4(ray, natureLampLevel * power + .57 * direct/(1. + .14*direct));
  }
`;
const pigment = /* glsl */ `
  varying vec2 vHaVein;
  varying vec3 vHaLeaf;
  varying vec4 vHaLamp;
  uniform vec3 natureLampColour;
  uniform float natureWet, natureWetSheen, natureNight, natureTranslucency;
  float haHash(vec2 p) {
    vec3 a = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    a += dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  // Fade the width of a vein across its pixel footprint.
  float haLine(float phase, float halfWidth) {
    float pix = max(.0005,fwidth(phase));
    float edge = abs(fract(phase+.5)-.5);
    return (1.-smoothstep(0.,halfWidth+.55*pix,edge))
      * (1.-smoothstep(.085,.5,pix)) * min(1.,1.55*halfWidth/pix);
  }
  float haNoise(vec2 p) {
    vec2 c=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(haHash(c),haHash(c+vec2(1,0)),f.x),
               mix(haHash(c+vec2(0,1)),haHash(c+1.),f.x),f.y);
  }
`;

// The blade UV is a local coordinate along the midrib of each lobe.
// The ribs taper and branch towards the margin. Fine colour and relief
// fade at the pixel footprint, before they can shimmer in a moving car.
const ribs = /* glsl */ `
  vec2 leaf = vHaLeaf.xy;
  float seed = vHaLeaf.z;
  bool fan = vHaVein.x < -1.5;
  float v = max(0., vHaVein.y);
  float signedU = vHaVein.x + (fan ? 3. : 0.);
  float u = abs(signedU);
  float lamina = float(vHaVein.x < 1.5 && vHaVein.y >= 0.);
  float petal = float(vHaVein.x > 1.5 && vHaVein.x < 2.5 && vHaVein.y >= 0.);
  float tissue = float(vHaVein.x < 2.5 || vHaVein.x > 3.5);
  float footprint = max(length(dFdx(leaf)),length(dFdy(leaf)));
  float detail = 1. - smoothstep(.008,.038,footprint);
  vec2 sampleAt = leaf + vec2(seed,1.-seed)*3.17;
  float mottling = haNoise(sampleAt*17.)-.5;
  float lattice = haNoise(sampleAt*71.);
  float pore = (haNoise(sampleAt*224.)-.5) * (1. - smoothstep(.001,.008,footprint));
  // The smaller veins peel off the secondary ribs, then fade into the
  // network between them. Alternate the rows either side of the rib.
  float warp = mottling*.069 + .012*(lattice-.5);
  float sidePhase = (v - u*(.43+.15*v) - .018*sin(11.*u+v*4.))*11.
    + .125*sin(v*7.+seed*2.) + sign(signedU)*.171 + warp;
  float phase = fract(sidePhase+.5)-.5;
  float width = .048*(1.-smoothstep(.05,.3,u))+.009;
  float secondary = haLine(sidePhase,width);
  float tertiary = haLine(53.*u+abs(phase)*1.64+v*2.3+warp*3.,.076);
  float mainRib = 1.-smoothstep(.00055,.002+.004*(1.-v)+.56*fwidth(u),u);
  float veins = max(mainRib, .62*secondary+.24*tertiary*(1.-abs(phase)*1.8));
  // The pleated ginkgo fan has splitting radial veins. Cherry petals
  // have looser, nearly translucent channels from the dark pink base.
  float radial = signedU/max(.06,v)*20.1;
  float rays = haLine(radial+warp,.077)+.43*haLine(2.*radial+warp,.086)*smoothstep(.14,.67,v);
  float q = (vHaVein.x-2.)*4.;
  float silk = haLine(q*6.2+.29*sin(q*3.1+v*3.7)+warp,.104);
  veins = detail * (lamina*(fan ? rays*.56 : veins) + petal*silk*.39);
  float stain = lamina * detail * smoothstep(.52,.74,mottling+.39*lattice-.05*seed);
  // The x coordinate and signed depth around a twig meet smoothly at
  // the back. Follow the growth of the bark with long fibres. Narrow
  // lenticels cut across it. Only the green stem has these cork pores.
  float cortex = 1.-tissue;
  float bud = cortex * float(vHaVein.y < 0.);
  float barkRelief = 0.;
  if (cortex > .5) {
    vec2 roundStem = vec2(leaf.x, (vHaVein.x-3.)/.38);
    float along = mix(leaf.y, -.055*vHaVein.y, bud);
    float scale = max(length(fwidth(roundStem)),80.*fwidth(along));
    vec2 p = vec2(dot(roundStem,vec2(.86,.51)),along*29.) + 37.3*seed;
    float wash = haNoise(p*vec2(2.7,.64))-.5;
    // Fine, converging fibres follow the lip on the closing bracts.
    // A separate scale for the buds keeps them finer than cork pores.
    vec2 grain = vec2(dot(roundStem,vec2(-.42,.91))*(14.+12.*bud)+wash*1.4,along*82.);
    grain.x += bud * (.49*sin(1.53*grain.y + seed*7.) + .23*grain.y);
    float fibres = (haNoise(grain)-.5) * (1.-smoothstep(.047,.34,scale));
    float speckle = (haNoise(p*vec2(45.,123.))-.5) * (1.-smoothstep(.018,.12,scale));
    diffuseColor.rgb *= (1.+.36*wash+(.21+.26*bud)*fibres+.24*speckle);
    barkRelief = .13*wash+.205*fibres+.102*speckle;
    // Each lenticel has a raised edge and a shallow transverse slit.
    // Fade the slit first, before the finer edges fall below a pixel.
    if (bud < .5 && scale < .16) {
      vec2 cells = p*vec2(2.83,3.52) + vec2(.28,.09)*wash;
      vec2 id = floor(cells);
      float size = haHash(id + 1.81);
      vec2 d = fract(cells)-.5-.42*(vec2(haHash(id),haHash(id+37.))-.5);
      d.y += d.x*(.37*d.x+.24*(haHash(id+2.93)-.5));
      float r = length(d*vec2(5.8,13.)) / (.63+.54*size);
      float fade = smoothstep(.19,.61,size)*(1.-smoothstep(.035,.16,scale));
      float lip = (1.-smoothstep(.61,1.18,r))*fade;
      float slit = (1.-smoothstep(.13,.54,r+9.*abs(d.y))) * (1.-smoothstep(.009,.054,scale));
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.431,.272,.125),.46*lip);
      diffuseColor.rgb *= 1.-.48*slit*lip;
      barkRelief += lip*(.32-.48*slit);
    }
    // Obscure the exposed cut with the darker pigment at a node.
    if (vHaVein.y > 2.9) {
      float neck = vHaVein.y > 5. ? 1.-leaf.y : leaf.y;
      float unionWeight = 1.-smoothstep(.006,.052,neck);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.076,.032,.013)*(.98+.25*wash),.68*unionWeight);
      barkRelief *= 1.-.49*unionWeight;
    }
    mottling = wash;
    pore = 0.;
    lattice = .5;
  }
  float variation = .19*mottling + .14*pore + .126*(lattice-.5)*detail;
  diffuseColor.rgb *= (1. + variation*(1.-.57*petal))*(1.-.16*natureWet);
  diffuseColor.rgb *= mix(vec3(1.),vec3(.55,.30,.19),stain);
  diffuseColor.rgb *= mix(vec3(1.),vec3(1.03,.79,.80),petal*(1.-v)*(.48+.52*silk));
  diffuseColor.rgb = mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.23,1.13,.89)+vec3(.045,.031,.009),veins);
  float relief = barkRelief + veins + pore*.13 + .21*mottling;`;

export function shootMaterials() {
  const beauty = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .67, vertexColors: true });
  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, depthPacking: THREE.RGBADepthPacking });
  function bend(shader: THREE.WebGLProgramParametersWithUniforms) {
    Object.assign(shader.uniforms, natureUniforms);
    shader.vertexShader = motion + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = haBreeze(transformed, uv);');
  }
  depth.onBeforeCompile = bend;
  depth.customProgramCacheKey = () => 'ha-wind-1';
  beauty.onBeforeCompile = shader => {
    bend(shader);
    shader.vertexShader = irradiance + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      #ifdef USE_INSTANCING
        haSurface((instanceMatrix * vec4(transformed, 1.)).xyz);
      #else
        haSurface((modelMatrix * vec4(transformed, 1.)).xyz);
      #endif`);
    // The spur ends at the same point where the twigs begin. Roll
    // the normals of all three shoulders towards their common sphere
    // before shading. Measure the falloff in radii, so it stays local
    // on a long stem and does not affect a bud or a leaf.
    shader.vertexShader = shader.vertexShader.replace('#include <defaultnormal_vertex>', `
      #include <defaultnormal_vertex>
      #ifdef USE_INSTANCING
        if (uv.y > 2.9 && uv.x > 2.5 && uv.x < 3.5) {
          bool spur = uv.y > 5.;
          vec3 pointFromFork = mat3(instanceMatrix) * (position - vec3(0., spur ? 1. : 0., 0.));
          float radius = max(length(instanceMatrix[0].xyz),1.e-7);
          float d = length(pointFromFork);
          float join = 1. - smoothstep(spur ? .92 : 1.75, spur ? 1.78 : 3.7, d / radius);
          vec3 radial = normalMatrix * pointFromFork;
          radial *= inversesqrt(max(1.e-15, dot(radial,radial)));
          transformedNormal = mix(normalize(transformedNormal),radial,.83 * join);
        }
      #endif`);
    shader.fragmentShader = pigment + shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + ribs)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(.63 + .17*mottling + .13*(1.-tissue) - .25*natureWet - .12*veins - .19*bud, .24,.94);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 haDx = dFdx(-vViewPosition), haDy = dFdy(-vViewPosition);
        vec3 haX = cross(haDy,normal), haY = cross(normal,haDx);
        float haDet = dot(haDx,haX);
        normal = normalize(normal - sign(haDet) * .00011 * (haX*dFdx(relief) + haY*dFdy(relief))/max(abs(haDet),1.e-11));`)
      .replace('#include <opaque_fragment>', `
        // Cooler bounced skylight still reaches the underside beyond
        // the street lamp cone. Thin petals transmit more light.
        float back = gl_FrontFacing ? 0. : 1.;
        if (vHaLamp.w > .0001) {
          vec3 ray = vHaLamp.xyz * inversesqrt(max(.0001,dot(vHaLamp.xyz,vHaLamp.xyz)));
          float incidence = dot(normal,ray);
          float through = tissue * natureTranslucency * max(0.,-incidence)
                        * (.38 + .41*petal) * (1. - .57*veins);
          vec3 halfRay = ray + normalize(vViewPosition);
          halfRay *= inversesqrt(max(.0001,dot(halfRay,halfRay)));
          float gleam = pow(clamp(dot(halfRay,normal),0.,1.),mix(26.,79.,natureWet))
                      * natureWetSheen * (.015+.095*natureWet) * smoothstep(0.,.35,incidence);
          float diffuse = (.14 + .92*max(0.,incidence) + through) * (.09 + .17*tissue + .075*petal);
          outgoingLight += natureLampColour * vHaLamp.w * (diffuseColor.rgb*diffuse + gleam);
        }
        outgoingLight += diffuseColor.rgb * tissue * natureNight * vec3(.012,.018,.027) * (.72+.28*back);
        outgoingLight *= mix(vec3(1.),vec3(.94,1.04,.98),back*lamina);
        #if NUM_DIR_LIGHTS > 0
          vec3 L = directionalLights[0].direction;
          float scatter = max(0.,-dot(normal,L)) * (.21 + .79*pow(max(dot(-L,normalize(vViewPosition)),0.),3.));
          outgoingLight += diffuseColor.rgb * directionalLights[0].color * vec3(.12,.106,.062)
            * scatter * tissue * natureTranslucency * (1.15 + .91*petal - .65*veins);
        #endif
        #include <opaque_fragment>`);
  };
  beauty.name = 'Ha / leaf and shoot';
  depth.name = 'Ha / moving silhouette';
  beauty.customProgramCacheKey = () => 'ha-lamina-6';
  decorateRealGloss(beauty, '.09 * natureWet * natureWetSheen');
  return { beauty, depth };
}
