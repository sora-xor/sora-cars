import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { CLOTH_DYE, CLOTH_LIGHT, CLOTH_SURFACE } from '../src/game/three/real/street-cloth';
import { WARDROBE } from '../src/game/three/real/street-portraits';

// Run the same two fragments as a spectator. Each row has an identical
// swatch. The first three rows change only the direction of the shop light.
test('woven clothing responds to the shop and loses its fine grain at driving distance', async t => {
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const atlas = await readFile(new URL('../public/'+WARDROBE,import.meta.url));
  const rows = await page.evaluate(async ({sheet,fragment}) => {
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 14;
    const gl = canvas.getContext('webgl2', { antialias: false })!;
    const program = gl.createProgram()!;
    for (const [kind, text] of [
      [gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(4.*float(gl_VertexID&1)-1.,4.*float(gl_VertexID>>1)-1.,0.,1.);}'],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, '#version 300 es\n' + text);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
    gl.useProgram(program);
    const image = new Image();
    image.src = sheet;
    await image.decode();
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.disable(gl.DITHER);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const pixels = new Uint8Array(4 * canvas.width * canvas.height);
    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if (gl.getError()) throw Error('Cloth probe failed');
    const lines = [];
    for (let i=0; i<canvas.height; i++) lines.push(Array.from(pixels.slice(i*192,(i+1)*192)));
    return lines;
  }, {sheet:'data:image/webp;base64,'+atlas.toString('base64'),fragment:`precision highp float;
    #define saturate(x) clamp(x,0.,1.)
    uniform sampler2D wardrobeSheet;
    struct Return { vec3 directDiffuse, indirectDiffuse, indirectSpecular; };
    out vec4 result;
    void main() {
      float row = floor(gl_FragCoord.y);
      float layer = row == 4. ? 25. : row == 5. ? 48. : row == 6. ? 12. : 2.;
      if (row>=7. && row<13.) {
        // Use identical pattern coordinates on the two denim swatches.
        // The front photograph has buttons and pockets, the back is plain.
        layer = row == 7. ? 3. : row <= 9. ? 7. : row == 10. ? 8. : row == 11. ? 2. : 12.;
        float level = row == 9. ? 4. : 0.;
        vec2 local = vec2(gl_FragCoord.x / 48.,.23);
        float response = row<10. ? dot(textureLod(wardrobeSheet,(vec2(3.,floor(layer/4.))+local)*.25,level).rgb,
                                       vec3(.21,.72,.07)) / .31 : local.x*2.;
        ${CLOTH_DYE}
        result = vec4(.5*response,0.,0.,1.);
        return;
      }
      vec3 panel = vec3(gl_FragCoord.x/395.,.6,.8);
      float walkNight = 1.;
      vec3 normal = vec3(0.,0.,1.), vViewPosition = normal, vWalk = vec3(0.,0.,.5);
      vec3 vWindowLight = normal * (row == 1. ? -1. : row == 2. ? 0. : 1.);
      // Three supplies the camera transform in the game. Row 13 tips
      // the swatch into the opening between the eaves with no shop light.
      mat4 viewMatrix = mat4(1.);
      if (row == 13.) {
        vWindowLight = vec3(0.);
        viewMatrix[1].yz = vec2(sqrt(1.-.46*.46),.46);
        viewMatrix[2].yz = vec2(-.46,viewMatrix[1].y);
      }
      vec2 footprint = vec2(row == 3. ? .08 : .0004);
      float warp = 0.;
      bool supporterCoat = false, clubSleeve = false;
      vec4 diffuseColor = vec4(.24);
      ${CLOTH_SURFACE}
      Return reflectedLight = Return(vec3(0.),vec3(0.),vec3(0.));
      if (woven) { ${CLOTH_LIGHT} }
      result = vec4(5. * (reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular),.5+warp);
    }`});
  const [lit, away, dark, far, printed, skin, hair] = rows;
  assert.ok(lit && away && dark && far && printed && skin && hair);
  for (let i = 0; i < lit.length; i += 4) {
    assert.ok(lit[i]! > lit[i+2]! && lit[i]! > away[i]! && lit[i]! > dark[i]!);
    assert.ok(printed[i]! > dark[i]!);
    assert.deepEqual(skin.slice(i,i+3), [0,0,0]);
    assert.deepEqual(hair.slice(i,i+3), [0,0,0]);
  }
  assert.ok(rows[13]!.every((v,i) => i%4 !== 2 || v > dark[i]!),
    'a reflection of the opening brings blue skylight into the unlit yarn');
  const heights = (r: number[]) => new Set(r.filter((_,i) => i%4 === 3));
  assert.ok(heights(lit).size > 8);
  assert.deepEqual(heights(lit), heights(away));
  assert.equal(heights(far).size, 1);
  const dye = (i: number) => rows[i]!.filter((_,j) => j%4===0);
  const denim = dye(7);
  assert.deepEqual(denim,dye(8),'modeled denim has only one set of pockets');
  assert.ok(new Set(denim).size>5,'visible yarn flecks at arm’s length');
  assert.ok(denim.every(v=>v>=106 && v<=151),'no false highlights on the chest');
  assert.equal(new Set(dye(9)).size,1,'flecks fade out before the street view');
  for (const i of [10,11]) {
    const values=dye(i);
    assert.ok(values[0]!>94 && values.at(-1)!<161,'gentle contrast on sleeves and jersey');
    assert.ok(values.every((v,j)=>j===0 || v>=values[j-1]!),'preserve light and shade order');
  }
  assert.ok(dye(12)[0]! < 8 && dye(12).at(-1)!>246,'hair dye is independent');
});
