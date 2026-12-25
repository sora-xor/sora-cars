import type * as THREE from 'three';
import { KUMIKO_GLSL } from '../real/kumiko';
import { WASHI_GLSL } from '../real/washi';
import { bakedEnamel } from './baked-model';

const houses = { kura: 0, machiya: 1, yuba: 2 } as const;
type House = keyof typeof houses;

// Match each sheet in the Blender assemblies in its original metres. The
// wooden bars are separate solid meshes. Project their soft shadows onto
// the paper underneath, with the same pitches even on a scaled instance.
const FRONT = /* glsl */ `
  uniform float paperHouse;
  varying vec3 toGlazeEye;
  ${WASHI_GLSL}
  ${KUMIKO_GLSL}

  vec3 shopScreen(vec3 p, vec3 footprint) {
    vec2 centre, dims, pitch;
    vec2 m = p.xy, fw = footprint.xy;
    float shadow = 0.;
    if (paperHouse < .5) {
      // art/roads/kura.py • side openings, fire shutters, cabinet, door
      if (abs(p.x) > 3.5) {
        m.x = p.z; fw.x = footprint.z;
        centre = vec2(p.z > 4. ? 6.39 : 2.21, 5.064);
        dims = vec2(.949,1.184); pitch = vec2(.194,.59);
      } else if (p.y > 3.) {
        centre = vec2(sign(p.x) * 1.702,4.85);
        dims = vec2(1.281,1.546); pitch = vec2(.182,.503);
      } else if (abs(p.x) > 1.) {
        centre = vec2(sign(p.x) * 2.199,1.851);
        dims = vec2(2.208,1.604); pitch = vec2(.277,.48);
        // Deep shelves and the feet of the two rows of bowls intercept
        // light from the cabinet. Keep shadows on the backboard.
        float shelf = min(abs(p.y - 1.686), abs(p.y - 2.166));
        shelf = min(shelf, min(abs(p.y - 1.119), abs(p.y - 2.547)));
        shadow = .64 * (1. - smoothstep(.005,.125+fw.y,shelf));
      } else {
        centre = vec2(0.,1.551);
        dims = vec2(1.995,2.263); pitch = vec2(.147,.79);
      }
    } else if (paperHouse < 1.5) {
      // art/roads/machiya.py • recessed doors and paired sliding screens
      if (p.z > 1.) {
        centre = vec2(p.x < 2.4 ? 1.793 : 3.05,1.656);
        dims = vec2(1.021,1.39); pitch = vec2(.29,.4);
      } else {
        float a = abs(p.x);
        float bay = a > 2.5 ? (p.x < 0. ? -3.077 : 3.067)
                  : a > 1.2 ? (p.x < 0. ? -1.898 : 1.891) : (p.x < 0. ? -.602 : .571);
        centre = vec2(bay,p.y > 3. ? 4.653 : 1.492);
        dims = vec2(1.049,p.y > 3. ? 2.054 : 1.868);
        pitch = vec2(1.175/6.,p.y > 3. ? 2.18/7. : 1.994/6.);
      }
    } else {
      // art/yuba/build.py • kitchen, alley windows and upper rooms
      if (abs(p.x) > 3.55 && p.y < 3.) {
        m.x = p.z; fw.x = footprint.z;
        centre = vec2(1.322,1.822); dims = vec2(2.381,1.354); pitch = vec2(.275,.36);
      } else if (p.x > 3.8) {
        m.x = p.z; fw.x = footprint.z;
        centre = vec2(p.z > 2. ? 3.476 : 1.264,4.52);
        dims = vec2(1.411,1.361); pitch = vec2(.174,.35);
      } else {
        centre = vec2((floor(p.x / 1.23) + .5) * 1.23,4.63);
        dims = vec2(1.14,2.09); pitch = vec2(.19,.267);
      }
    }
    vec2 xy = m - centre;
    vec2 contact = woodBars((xy + .006) / pitch, vec2(.026,.022)/pitch, (fw + .049)/pitch);
    float shade = (1. - shadow) * (1. - .49 * woodCross(contact));
    float seed = dot(centre, vec2(3.73,1.493)) + sign(p.x) * float(abs(p.x) > 3.5 && paperHouse < .5);
    return screenLight(xy / dims + .5, dims, fw, seed) * shade;
  }

  float cupAxis(float x) {
    float first = sign(x)*2.199 - .778;
    return first + .529 * floor((x-first) / .529 + .5);
  }

  // The gold branch wraps around the side of the tea caddy. Work on the
  // cylinder in metres so neither the stroke nor the leaves slide with
  // the reflections. Neighbouring pieces face slightly different ways.
  float inlay(vec2 p, float width) {
    float stem = abs(p.y + .043 - .49*p.x - 2.1*p.x*p.x);
    float d = max(stem - .00134, abs(p.x) - .065);
    float x = clamp(floor((p.x + .052)/.029),0.,3.)*.029 - .04;
    vec2 shoot = p - vec2(x, -.043+.49*x+2.1*x*x);
    vec2 leaf = vec2(shoot.x - .31*shoot.y,shoot.y);
    float sprig = abs(leaf.x)*1.37 + abs(leaf.y-.021)*.48 - .0102;
    float bud = length(shoot - vec2(.014, .034)) - .0047;
    d = min(d,min(sprig,bud));
    return (1. - smoothstep(-width,width,d)) * (1. - smoothstep(.003,.012,width));
  }

  // Approximate the soft storefront windows opposite the turned lacquer.
  // Work in object space and follow the curved profile of each vessel,
  // independent of the flat triangles on the silhouette.
  vec3 urushi(vec3 p, vec3 toEye, vec3 footprint) {
    bool bowl = p.y > 1.5;
    float axis = cupAxis(p.x);
    vec2 radial = p.xz - vec2(axis, bowl ? 1.073 : .352);
    float radius = length(radial), width = max(.0005,max(footprint.x,footprint.z));
    float h = p.y - (p.y < 1.5 ? 1. : p.y < 2.1 ? 1.714 : 2.194);
    if (radius < .006) return vec3(0.);
    vec2 unit = radial / radius;
    float slope = bowl ? -.52*smoothstep(.04,.075,h) : -.145*smoothstep(.21,.255,h);
    vec3 n = normalize(vec3(unit.x, slope, unit.y));
    vec3 ray = reflect(-normalize(toEye),n);
    float angle = ray.x + axis * .18;
    float blur = min(.56, width * 12.);
    vec2 spot = vec2(abs(angle+.54),abs(angle-.15));
    vec2 glint = 1. - smoothstep(vec2(0.),vec2(.19,.093)+blur,spot);
    float light = (.92*glint.x + .45*glint.y) * (1. - .8*blur) * smoothstep(-.92,-.33,ray.z);
    float edge = smoothstep(.48,.96,abs(ray.x));
    float lip = 1. - smoothstep(.002,.016+footprint.y,abs(h - (bowl ? .207 : .252)));
    vec3 glaze = vec3(.31,.174,.09)*light + vec3(.14,.064,.021)*(lip+.31*edge);
    if (!bowl && unit.y < -.3 && width < .012) {
      float arc = .113 * atan(unit.x,-unit.y);
      float turn = .065 * (fract(axis * 13.7) - .5);
      float leaf = inlay(vec2(arc + turn,h - .127),width);
      glaze += vec3(.54,.279,.067) * leaf * (.85 + .36*light);
    }
    return glaze * smoothstep(.006,.065,radius) * (.23+.77*smoothstep(.001,.101,h));
  }
`;

const LIGHT = /* glsl */ `
  vec3 footprint = fwidth(vHull);
  bool kura = paperHouse < .5;
  float paperFinish = kura ? (vFinish.z > 1.2 ? .55 : .6) : (paperHouse < 1.5 ? .71 : .69);
  if (abs(vFinish.y-paperFinish) < .003 && vFinish.z > .4 && vFinish.z < 1.5) {
    vec3 paper = shopScreen(vHull,footprint);
    totalEmissiveRadiance *= paper;
    diffuseColor.rgb *= mix(vec3(.76),paper,.47);
  } else if (vFinish.z > 2. && (paperHouse < 1.5 || vFinish.z < 3.)) {
    float height = kura ? 1.933 : paperHouse > 1.5 ? 1.949 : vHull.y > 4. ? 5.388 : 1.985;
    float span = kura ? .767 : paperHouse > 1.5 ? .716 : vHull.y > 4. ? .62 : .88;
    vec2 sheet = vec2(vHull.x + vHull.z,(vHull.y-height)/span+.5);
    float facing = abs(dot(normalize(vViewPosition),normal));
    float bulb = clamp(1. - 3.8 * (sheet.y-.5)*(sheet.y-.5),0.,1.);
    float fold = washiSheet(sheet,vec2(footprint.x+footprint.z,footprint.y/span));
    totalEmissiveRadiance *= fold * (.26 + .81*facing*facing)
      * mix(vec3(.52,.22,.09),vec3(1.07,.96,.87),bulb);
  } else if (kura && (abs(vFinish.y-.186)<.003 || abs(vFinish.y-.246)<.003)) {
    totalEmissiveRadiance += urushi(vHull, toGlazeEye, footprint) * (.25+.75*dusk);
  } else if (vFinish.z < .01 && vFinish.x < .01 && abs(vFinish.y-.56)<.004) {
    // Fine grain on the stained structural timber. A warm return from
    // the shop lights catches the reveal and sides of each upright.
    float detail = 1. - smoothstep(.005,.037,max(footprint.x,footprint.y));
    bool counter = kura && vHull.y > .85 && vHull.y < 1.01 && abs(vHull.x) > 1.02 && vHull.z < .52;
    bool beam = counter || (kura && abs(vHull.x) < 1.01 && vHull.z > .23 && vHull.z < .294);
    vec2 wood = beam ? vec2(vHull.y+vHull.z,vHull.x) : vec2(vHull.x+vHull.z,vHull.y);
    float grain = washiNoise(wood * vec2(63.,3.6));
    grain += .46 * washiNoise(wood * vec2(173.,7.9));
    if (counter && vHull.y > .99) {
      vec2 delta = vHull.xz - vec2(cupAxis(vHull.x),.352);
      float shade = 1. - smoothstep(.095,.21,length(delta));
      totalEmissiveRadiance *= 1. - .71*shade;
      diffuseColor.rgb *= 1. - .8*shade;
    }
    diffuseColor.rgb *= 1. + detail * grain * .55;
    float reveal = 1. - smoothstep(.06,.61,abs(vHull.z-.17));
    totalEmissiveRadiance += diffuseColor.rgb * vec3(.43,.24,.092)*dusk*reveal;
  }
`;

/** Reuse the existing instanced batches, baked ambient occlusion and dyes.
 * All three buildings use one shader variant, no additional texture units. */
export function paperFront(name: House, night: THREE.IUniform<number>) {
  const mat = bakedEnamel(night), paint = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.name = 'Wayside / paper and lacquer';
  mat.onBeforeCompile = (shader, renderer) => {
    paint.call(mat, shader, renderer);
    shader.uniforms.paperHouse = { value: houses[name] };
    shader.vertexShader = 'varying vec3 toGlazeEye;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      mat3 axes = mat3(modelViewMatrix);
      #ifdef USE_INSTANCING
        axes = axes * mat3(instanceMatrix);
      #endif
      toGlazeEye = -mvPosition.xyz * mat3(normalize(axes[0]),normalize(axes[1]),normalize(axes[2]));
    `);
    shader.fragmentShader = FRONT + shader.fragmentShader.replace('#include <lights_physical_fragment>',
      LIGHT + '\n#include <lights_physical_fragment>');
  };
  mat.customProgramCacheKey = () => key + '/paper-front-2';
  return mat;
}
