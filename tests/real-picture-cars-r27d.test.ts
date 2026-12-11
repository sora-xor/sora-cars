import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

/** A renderer that draws nothing: every method a no-op unless listed; records the cube faces drawn into. */
function stubRenderer(faces: number[]): THREE.WebGLRenderer {
  const shadowMap = { autoUpdate: true, needsUpdate: false, enabled: true };
  let target: THREE.WebGLRenderTarget | null = null, face = 0;
  const known: Record<string, unknown> = {
    capabilities: { maxSamples: 4, isWebGL2: true }, xr: { enabled: false }, shadowMap, toneMapping: THREE.NoToneMapping,
    autoClear: true, autoClearColor: true, autoClearDepth: true, autoClearStencil: true, outputColorSpace: THREE.SRGBColorSpace,
    coordinateSystem: THREE.WebGLCoordinateSystem, domElement: undefined,
    getRenderTarget: () => target, getActiveCubeFace: () => face, getActiveMipmapLevel: () => 0,
    setRenderTarget(next: THREE.WebGLRenderTarget | null, nextFace = 0) { target = next; face = nextFace; },
    getScissorTest: () => false, getClearAlpha: () => 1, getPixelRatio: () => 1,
    getClearColor: (c: THREE.Color) => c.set(0), getViewport: (v: THREE.Vector4) => v.set(0, 0, 1, 1), getScissor: (v: THREE.Vector4) => v.set(0, 0, 1, 1),
    getSize: (v: THREE.Vector2) => v.set(1280, 720), getDrawingBufferSize: (v: THREE.Vector2) => v.set(1280, 720),
    render() { if (target?.texture.name === 'SORA local reflection HDR capture') faces.push(face); },
    async compileAsync() {},
  };
  return new Proxy(known, { get: (t, k: string) => k in t ? t[k] : () => undefined, set: (t, k: string, v) => { t[k] = v; return true; } }) as unknown as THREE.WebGLRenderer;
}

test('fourth pass: a still frame\'s reflection probe captures again when the real sky\'s light changes in place', async () => {
  const { createLocalCarReflections } = await import('../src/game/three/reflections');
  const faces: number[] = [];
  const probe = createLocalCarReflections(stubRenderer(faces));
  const scene = new THREE.Scene();
  scene.environment = new THREE.Texture();
  const at = new THREE.Vector3(0, 1.1, 0);
  try {
    // A still frame (one time, one place): the first capture's six faces and filter, then nothing more.
    for (let i = 0; i < 12; i++) probe.update(scene, [], at, 5, undefined, 1, 4);
    assert.deepEqual(faces, [0, 1, 2, 3, 4, 5]);
    assert.equal(probe.update(scene, [], at, 5, undefined, 1, 4).generations, 1);
    // The real sky's rebuild swaps in and fades (its environment texture is the same object): the probe captures again,
    // so a fresh load (the sky rebuilt after the first capture began) and a later shot of that place agree.
    faces.length = 0;
    for (let i = 0; i < 7; i++) probe.update(scene, [], at, 5, undefined, 1, 5);
    assert.deepEqual(faces, [0, 1, 2, 3, 4, 5]);
    assert.equal(probe.update(scene, [], at, 5, undefined, 1, 5).generations, 2);
    // The old pictures pass no sky: nothing moves on.
    faces.length = 0;
    for (let i = 0; i < 7; i++) probe.update(scene, [], at, 5, undefined, 1, undefined);
    assert.deepEqual(faces, []);
  } finally { probe.dispose(); }
});
