import type * as THREE from 'three';
import { lipStudy } from './street-portraits';

// Signed millimetres below the central point of contact. Use the
// scanned line for the moving margins, their shadow and the lip bake.
export const SEATED_CONTACT = /* glsl */ `
  float seatedLip(float x) {
    float a = abs(x);
    return .98*smoothstep(8.,17.,a)+.25*smoothstep(17.,21.,a)
      +.52*smoothstep(19.8,21.2,a-.09*sign(x));
  }
`;

export function fitLips(shader: THREE.WebGLProgramParametersWithUniforms) {
  const lips = lipStudy();
  shader.uniforms.soraLips = { value: lips.map };
  shader.uniforms.soraLipsReady = lips.loaded;
  shader.fragmentShader = LIP_RELIEF + shader.fragmentShader;
}

// Rest-space, millimetres down from the mouth. The centred slopes use
// the same scale on both axes. No screen-space noise on moving lips.
const LIP_RELIEF = /* glsl */ `
  uniform sampler2D soraLips;
  uniform float soraLipsReady;
  float lipContact(float x) {
    float a = abs(x);
    float c = (a-6.)*.25;
    return -.21*exp(-c*c)+.93*smoothstep(9.,17.,a)+1.42*smoothstep(17.,22.,a);
  }

  vec3 lipSurface(vec3 skin, vec2 mm, float pixel, float identity, float opened,
      float weight, vec2 sight) {
    weight *= soraLipsReady*(1.-smoothstep(.56,1.65,pixel));
    if (weight <= .0 || abs(mm.x)>25. || abs(mm.y)>13.) return skin;
    float side = fract(.385*identity);
    float mirrorLip = side < .5 ? 1. : -1.;
    float h = mm.y-lipContact(mm.x);
    #ifdef SORA_SEATED_CAST
      if (soraActor >= 0.) h = mm.y-seatedLip(mm.x);
    #endif
    // Keep the corners and seam registered. Vary the fan of vertical
    // creases within it, flipping their asymmetry between faces.
    float x = mm.x*mirrorLip + side*.7*sin(mm.x*.59);
    vec2 rest = vec2(x,lipContact(x)+h*(1.+.12*side));
    vec2 uv = .5+rest/vec2(56.,28.);
    float mip = log2(max(1.,pixel*18.29));
    vec3 field = textureLod(soraLips,uv,mip).rgb;
    vec2 slope = (field.rg-.5)*vec2(mirrorLip,1.);
    // The same slope would read as a second seam where the roll
    // pinches out at the two corners. Return to the original albedo.
    float bed = smoothstep(.12,.7,field.b)*(1.-smoothstep(10.5,18.5,abs(x)));
    slope = clamp(slope,vec2(-.23),vec2(.23));
    float lower = smoothstep(-.36,.73,h);
    float relief = dot(slope,vec2(-.59,-.69)+sight*.4);
    float cut = clamp(field.b-.76,-.13,.15);
    vec3 dye = mix(vec3(.93,.83,.81),vec3(1.,.966,.947),lower);
    vec3 tint = skin*dye*(1.+.92*relief+.44*cut);
    // Reflections break at dry furrows, mostly at the inner margin.
    // A narrow, offset return on the lower roll survives the jaw opening.
    float roll = abs(h)-(1.67+lower*(1.1+.68*sight.y)-.49*opened);
    float lobe = exp(-.55*roll*roll);
    vec2 normalError = slope-vec2(.09*sight.x-.047,-.058-.08*sight.y);
    float wet = exp(-74.*dot(normalError,normalError));
    float light = clamp(skin.r*2.9,.0,.87);
    #ifdef SORA_SEATED_CAST
    if (soraActor >= 0. && bed > .0 && pixel < .48) {
      // Separate the short furrows from the slope of the whole lip.
      // Follow the radial fan in the bake as the smile pulls it taut.
      float detail = 1.-smoothstep(.10,.48,pixel);
      vec3 broad = textureLod(soraLips,uv,max(2.5,mip+.7)).rgb;
      vec2 form = (broad.rg-.5)*vec2(mirrorLip,1.);
      vec4 pose = faceKeys(mm.x);
      float smile = pose.y;
      float fan = x/(1.+.018*h);
      float stagger = sin(.83*fan+identity)+.56*sin(1.61*fan-1.7*identity);
      float reach = abs(h)-3.46+stagger;
      float fold = exp(-.52*reach*reach)*(1.-.42*smile);
      float valley = clamp(broad.b-field.b,-.04,.12);
      float flank = clamp(form.x-slope.x,-.18,.18);
      tint *= 1.+detail*((.56*fold-.19)*flank-.76*fold*valley);

      // The window reflection travels over a thin film. Break it at
      // the valleys and let it soften where the roll turns away.
      float band = h-3.52+.61*sight.y+.42*opened+.37*smile+.23*stagger;
      float across = form.x+.019*mm.x+.074-.25*sight.x;
      float film = exp(-2.3*band*band-14.*across*across);
      float dry = smoothstep(.008,.082,valley+.22*abs(flank));
      float glint = film*lower*(1.-.88*dry)*(.56+.44*fold);
      wet *= 1.-detail*lower*(.34+.34*dry);

      // Trace just the two high points of the upper vermilion border.
      float peak = (abs(x)-5.4+.035*x)/3.5;
      float bow = exp(-peak*peak);
      float ridge = h*(1.+.12*side)+.86*(6.22-5.7*smoothstep(3.,22.,abs(x))+1.31*bow);
      float rim = bow*exp(-5.4*ridge*ridge)*(.76-.23*clamp(mm.x,-1.,1.)*(sight.x+.48));
      // Broken, directional wetness on the inner roll. The highlights
      // travel with the passenger window and narrow under pressure.
      float grain = clamp(1.-9.*valley-.54*abs(flank)-.38*dry,.0,1.);
      float inner = abs(h)-(1.23+.54*lower+.28*stagger-.33*pose.x);
      float edge = exp(-4.6*inner*inner)*(.23+.77*grain);
      float sideLight = smoothstep(.22,.88,1.-abs(.044*mm.x+.19-.56*sight.x));
      float filmLight = edge*sideLight*(.33+.67*lower)*(.48+.62*opened);
      float colour = clamp(1.-.65*dry+.18*stagger,.24,1.1);
      tint *= 1.+vec3(.057,-.046,-.037)*colour*(1.-.54*pose.x);
      tint *= 1.+detail*(.44*flank-.72*valley)*(.38+.62*fold);
      tint += light*detail*vec3(1.,.94,.88)*(.106*glint+.041*rim+.09*filmLight);
    }
    #endif
    tint += light*vec3(.088,.079,.074)*(.16+.84*lower)*wet*lobe
      * (.58+2.2*max(cut,-.18)+.32*opened);
    return mix(skin,tint,bed*weight);
  }
`;
