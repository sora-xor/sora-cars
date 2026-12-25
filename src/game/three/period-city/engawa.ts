import { Vector3, type IUniform } from 'three';
import { bakedEnamel } from './baked-model';

export type WindowSeat = 'tsukimi' | 'tsubaki';

/** Lamp centre in the exported room's own frame. Falloff stays with the
 * paper screens as the car moves and is independent of the streamed origin.
 * The timber and pottery retain the normal street lighting and baked AO. */
export function windowSeatFinish(name: WindowSeat, night: IUniform<number>) {
  const material = bakedEnamel(night);
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  const centre = name === 'tsukimi' ? new Vector3(-.185, 1.278, -.4) : new Vector3(.887, .724, -.36);
  material.name = 'Engawa / ' + name;
  material.customProgramCacheKey = () => key + ':window-seat';
  material.onBeforeCompile = function(shader, renderer) {
    compile.call(this, shader, renderer);
    shader.uniforms.roomBulb = { value: centre };
    shader.fragmentShader = 'uniform vec3 roomBulb;\n' + shader.fragmentShader.replace('#include <lights_physical_fragment>', `
      vec3 fromShade = vHull - roomBulb;
      float nearLamp = .59 / (.16 + dot(fromShade, fromShade));
      // The outer frame and leaves sit in front of the lamp. Only their
      // inward surfaces catch its light. The paper shade carries its own glow.
      float frame = smoothstep(.605,.7,-vHull.z);
      float body = 1. - smoothstep(.62,1.32,vFinish.z);
      float warm = mix(.39,1.,dusk) * nearLamp * body * (1. - .94 * frame);
      totalEmissiveRadiance += diffuseColor.rgb * vec3(1.39,.726,.29) * warm;
      #include <lights_physical_fragment>
    `);
  };
  return material;
}

/** The twin lanterns have a hot core behind four tapered panes. Shade the
 * edges where they slot into the copper channels, leaving the crest intact. */
export function milkGlass(night: IUniform<number>) {
  const material = bakedEnamel(night);
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.name = 'Resort / opal glass';
  material.customProgramCacheKey = () => key + ':opal';
  material.onBeforeCompile = function(shader, renderer) {
    compile.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>', `
      vec2 local = vec2(abs(vHull.x) - .548, vHull.z);
      float along = min(abs(local.x),abs(local.y));
      float height = vHull.y - 3.908;
      vec2 paper = vec2(along / (.216 + .12 * height), height / .238);
      float radius = dot(paper,paper);
      float clear = 1. - smoothstep(.72,1.,max(paper.x,abs(paper.y)));
      if (vFinish.z > 1.) {
        float core = 1. / (1. + 2.65 * radius);
        totalEmissiveRadiance *= (.32 + 1.18 * core) * (.71 + .29 * clear);
        totalEmissiveRadiance *= mix(vec3(1.,.51,.23),vec3(1.17,1.08,1.),core);
      } else {
        // Light returned by the panes onto the cap, struts and centre post.
        float d = dot(local,local) + height * height;
        totalEmissiveRadiance += diffuseColor.rgb * vec3(.89,.48,.16) * dusk * (.28 / (.064 + d));
      }
      #include <lights_physical_fragment>
    `);
  };
  return material;
}
