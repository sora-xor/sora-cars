import * as THREE from 'three';
import { ManagedTextureLoader } from '../game/three/asset-texture-loader';
import type { CarBuild } from '../game/car-builds';
import { addDissolve, carNight, loadDetailedCar } from '../game/three/asset-car';
import type { CarModel } from '../game/three/car';
import { createDetailedDriver } from '../game/three/driver';
import { createGarageStudio, fitStudioWater, lightStudioDriver } from './garage-studio';
import { studioLens, STUDIO_CONTACT } from './garage-contact';
import { studioBloom } from './garage-bloom';
import { getPicture } from '../game/three/graphics';
import { plateTexture, raceNumberTexture } from '../game/three/period-cars/fleet';
import { loadKakeruTrim } from '../game/three/real/car-urushi';
import { loadCarFittings } from '../game/three/real/car-fittings';
import { createPeriodCar, type CarDecals } from '../game/three/period-cars/model';
import { soraEmblemTexture, soraStripTexture, soraWordmarkTexture } from '../game/three/sora-emblem';
import { CSS_PER_ART_PIXEL } from './part-viewer';
import { GARAGE_FOV, GARAGE_VIEWS, INSPECTION_ARC, inspectionShots, inspectionSteering, inspectPart, lampBounds, type GarageView } from './car-inspection';

/**
 * The garage's turntable: your car as built, turning on a lit deck. With the pixel finish it is drawn
 * like the race, at the cutscenes' art-pixel size in full colour with an ink outline; without it, smooth. One offscreen
 * WebGL renderer draws into whichever <canvas data-car-view> the garage page shows. Drag to turn it.
 */
const SPIN = 0.45, REST = -0.75, ELEVATION = THREE.MathUtils.degToRad(17);
const RESOLVE_VERTEX = /* glsl */ `precision highp float;
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0., 1.); }`;
// Each art cell is the average of its samples, tone mapped; empty cells beside the car take the cutscenes' ink.
const RESOLVE_FRAGMENT = /* glsl */ `precision highp float;
precision highp sampler2D;
uniform sampler2D sceneColor;
uniform sampler2D halo;
uniform float scatter;
uniform ivec2 artSize;
uniform int supersample;
uniform bool pixel;
uniform bool backdrop;
uniform bool night;
uniform float exposure;
out vec4 fragColor;
${STUDIO_CONTACT}
vec4 cell(ivec2 at) {
  if (at.x < 0 || at.y < 0 || at.x >= artSize.x || at.y >= artSize.y) return vec4(0.);
  vec4 sum = vec4(0.);
  for (int y = 0; y < 4; y++) { if (y >= supersample) break;
    for (int x = 0; x < 4; x++) { if (x >= supersample) break; sum += texelFetch(sceneColor, at * supersample + ivec2(x, y), 0); } }
  return sum / float(supersample * supersample);
}
vec3 tonemap(vec3 c) { c *= exposure; return clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.); }
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 here = cell(at);
  if (pixel && here.a < .5) {
    float near = max(max(cell(at + ivec2(1, 0)).a, cell(at - ivec2(1, 0)).a), max(cell(at + ivec2(0, 1)).a, cell(at - ivec2(0, 1)).a));
    fragColor = near >= .5 ? vec4(.086, .086, .145, 1.) : vec4(0.);
    return;
  }
  if (lens.x > 0. && here.a > .99) {
    ivec2 p = at * supersample + ivec2(supersample / 2);
    float z = studioZ(p);
    float access = studioAccess(p,z);
    here.rgb = macroLens(here.rgb,z);
    // Let luminous instruments, lamp filaments and specular glints through.
    here.rgb *= mix(access,1.,smoothstep(.73,2.7,max(here.r,max(here.g,here.b))));
  }
  vec2 st = gl_FragCoord.xy / vec2(artSize);
  vec3 flare = scatter > 0. ? scatter * texture(halo,st).rgb : vec3(0.);
  vec3 lit = srgb(tonemap(here.rgb / max(here.a,.001) + flare));
  if (backdrop) {
    vec2 p = (st - vec2(.5,.47)) * vec2(1.25,1.);
    float falloff = max(0.,1. - dot(p,p) * 1.72);
    vec3 wall = night ? mix(vec3(.14,.04,.07),vec3(.025,.1,.2),st.x) : vec3(.18,.196,.245);
    float sweep = exp(-19. * abs(p.y + .15));
    vec3 bg = vec3(.036,.039,.057) + wall * (falloff + .39*sweep);
    if (scatter > 0.) bg += (1. - bg) * srgb(tonemap(flare));
    fragColor = vec4(mix(bg,lit,clamp(here.a,0.,1.)),1.);
  } else {
    fragColor = here.a > 0. ? vec4(lit * (pixel ? 1. : here.a), pixel ? 1. : here.a) : vec4(0.);
  }
}`;

interface Gpu {
  readonly renderer: THREE.WebGLRenderer; readonly scene: THREE.Scene; readonly camera: THREE.PerspectiveCamera; readonly studio: ReturnType<typeof createGarageStudio>;
  readonly resolve: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>; readonly resolveScene: THREE.Scene; readonly resolveCamera: THREE.Camera;
  target: THREE.WebGLRenderTarget | null; readonly decals: CarDecals;
  readonly bloom: ReturnType<typeof studioBloom>;
}

export class CarViewer {
  #gpu: Gpu | null = null;
  #failed = false;
  #canvas: HTMLCanvasElement | null = null;
  #context: CanvasRenderingContext2D | null = null;
  #model: CarModel | null = null;
  #driver?: THREE.Object3D;
  #key = '';
  #generation = 0;
  #angle = REST;
  #view: GarageView = 'car';
  #shots: ReturnType<typeof inspectionShots> | null = null;
  #turn = 0;
  #night = false;
  #wet = false;
  #brake = false;
  #dirty = true;
  #newModel = false;
  #textureVersion = -1;
  #held = 0;
  #drag: { x: number } | null = null;
  #frame = 0;
  #last = 0;
  #loading = false;
  readonly #reduced = matchMedia('(prefers-reduced-motion: reduce)');
  constructor(private readonly active: () => boolean, private readonly onLoading: (loading: boolean) => void = () => {}) {}

  /** Show `build` in the turntable canvas under `root`, after the page re-renders. */
  attach(root: ParentNode, build: CarBuild): void {
    const canvas = root.querySelector<HTMLCanvasElement>('canvas[data-car-view]');
    if (!canvas) return;
    if (canvas !== this.#canvas) {
      this.#drag = null;
      this.#dirty = true;
      this.#canvas = canvas; this.#context = canvas.getContext('2d');
      const controls = root.querySelector('.car-angles');
      if (!controls?.querySelector(`[data-inspect="${this.#view}"]`)) this.#view = 'car';
      const lightButtons = root.querySelectorAll<HTMLButtonElement>('[data-studio]');
      const rain = root.querySelector<HTMLButtonElement>('[data-studio-wet]');
      const brake = root.querySelector<HTMLButtonElement>('[data-studio-brake]');
      const updateLighting = () => {
        for (const button of lightButtons) button.setAttribute('aria-pressed', String(this.#night === (button.dataset.studio === 'night')));
        rain?.setAttribute('aria-pressed', String(this.#wet));
        brake?.setAttribute('aria-pressed', String(this.#brake));
        this.#dirty = true;
      };
      rain?.addEventListener('click', () => {
        this.#wet = !this.#wet;
        updateLighting();
      });
      brake?.addEventListener('click', () => {
        this.#brake = !this.#brake;
        updateLighting();
      });
      for (const button of lightButtons) button.addEventListener('click', () => {
        this.#night = button.dataset.studio === 'night';
        updateLighting();
      });
      updateLighting();
      const label = canvas.getAttribute('aria-label') ?? '';
      const turn = (angle: number) => {
        this.#turn = THREE.MathUtils.clamp(angle, -INSPECTION_ARC, INSPECTION_ARC);
        if (this.#view === 'dash') canvas.setAttribute('aria-valuenow', String(Math.round(100 * this.#turn / INSPECTION_ARC)));
        this.#dirty = true;
      };
      const select = (view: GarageView) => {
        this.#view = view;
        this.#dirty = true;
        canvas.toggleAttribute('data-pixel', view === 'car' && getPicture() === 'pixel');
        if (view === 'dash') {
          canvas.tabIndex = 0;
          canvas.setAttribute('role', 'slider');
          canvas.setAttribute('aria-label', 'ハンドル操作 / Drag or use arrow keys to steer');
          canvas.setAttribute('aria-valuemin', '-100');
          canvas.setAttribute('aria-valuemax', '100');
          turn(this.#turn);
        } else {
          for (const key of ['role', 'tabindex', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow']) canvas.removeAttribute(key);
          canvas.setAttribute('aria-label', label);
        }
        for (const button of controls?.querySelectorAll<HTMLButtonElement>('button[data-inspect]') ?? []) {
          button.setAttribute('aria-pressed', String(button.dataset.inspect === view));
        }
      };
      select(this.#view);
      canvas.addEventListener('keydown', event => {
        if (this.#view !== 'dash') return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') turn(this.#turn - INSPECTION_ARC * .1);
        else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') turn(this.#turn + INSPECTION_ARC * .1);
        else if (event.key === 'Home') turn(-INSPECTION_ARC);
        else if (event.key === 'End') turn(INSPECTION_ARC);
        else if (event.key === '0') turn(0);
        else return;
        event.preventDefault();
        event.stopPropagation();
      });
      for (const { id } of GARAGE_VIEWS) {
        controls?.querySelector(`[data-inspect="${id}"]`)?.addEventListener('click', () => {
          this.#turn = 0;
          select(id);
        });
      }
      canvas.addEventListener('pointerdown', event => { canvas.setPointerCapture(event.pointerId); this.#drag = { x: event.clientX }; });
      canvas.addEventListener('pointermove', event => {
        if (!this.#drag) return;
        this.#dirty = true;
        const delta = event.clientX - this.#drag.x;
        if (this.#view === 'car') this.#angle += delta * .012;
        else turn(this.#turn + delta * .006);
        this.#drag.x = event.clientX; this.#held = performance.now() / 1000 + 1.5;
      });
      const release = () => { this.#drag = null; };
      canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
    }
    if (!this.#gpu && !this.#failed) this.#setup();
    this.show(build);
    if (!this.#frame) this.#frame = requestAnimationFrame(this.#tick);
  }

  /** Swap the turntable's car to `build` (a detailed hachiroku loads its model first). */
  show(build: CarBuild): void {
    const key = getPicture() + JSON.stringify(build), gpu = this.#gpu;
    if (key === this.#key || !gpu) return;
    this.#key = key;
    const generation = ++this.#generation;
    this.#setLoading(true);
    const make = async (): Promise<CarModel> => {
      if (build.body === 'hachiroku') return loadDetailedCar(build, gpu.decals);
      const [driver] = await Promise.all([
        createDetailedDriver().catch(() => null),
        getPicture() === 'real' && loadCarFittings(import.meta.env.BASE_URL),
        build.body === 'kakeru' && getPicture() === 'real' && loadKakeruTrim(import.meta.env.BASE_URL),
      ]);
      return createPeriodCar(build.body, build, gpu.decals, { dissolve: addDissolve, night: carNight }, driver?.group);
    };
    void make().then(model => {
      if (generation !== this.#generation) { model.dispose?.(); return; }
      if (this.#model) { gpu.scene.remove(this.#model.group); this.#model.dispose?.(); }
      const lights = lampBounds(model.group);
      if (getPicture() === 'real') {
        gpu.studio.lamps.fit(build,lights);
        fitStudioWater(model.group, gpu.studio.wet, gpu.studio.light, gpu.studio.lamps.uniforms);
      }
      this.#model = model; model.animate(0, 0, false, false, 0); gpu.scene.add(model.group);
      this.#driver = model.group.getObjectByName('DetailedSeatedDriver');
      if (this.#driver && getPicture() === 'real') lightStudioDriver(this.#driver, gpu.studio.occupant);
      this.#shots = inspectionShots(build, model.group, lights);
      this.#newModel = true;
      this.#dirty = true;
      const front = model.group.getObjectByName('WheelFrontR')!, rear = model.group.getObjectByName('WheelRearR')!;
      gpu.studio.contacts.set(Math.abs(front.position.x), front.position.z, rear.position.z, front.position.y);
      this.#setLoading(false);
    }, error => { console.error('The garage could not build this car.', error); this.#setLoading(false); });
  }

  #setLoading(loading: boolean): void { if (loading !== this.#loading) { this.#loading = loading; this.onLoading(loading); } }

  #setup(): void {
    try {
      const renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), alpha: true, antialias: false, premultipliedAlpha: true });
      renderer.setPixelRatio(1); renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false;
      renderer.domElement.addEventListener('webglcontextlost', () => { this.#failed = true; });
      const scene = new THREE.Scene(), studio = createGarageStudio(renderer, scene);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
      const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: RESOLVE_VERTEX, fragmentShader: RESOLVE_FRAGMENT, depthTest: false, depthWrite: false,
        uniforms: { sceneColor: { value: null }, sceneDepth: { value: null }, lens: { value: new THREE.Vector3() }, focusMetres: { value: 0 },
          artSize: { value: new THREE.Vector2(1, 1) }, supersample: { value: 3 }, pixel: { value: true },
          halo: { value: null }, scatter: { value: 0 }, backdrop: { value: false }, night: { value: false }, exposure: { value: 1.05 } } });
      const resolve = new THREE.Mesh(geometry, material); resolve.frustumCulled = false;
      const resolveScene = new THREE.Scene(); resolveScene.add(resolve);
      const flag = new ManagedTextureLoader().load(`${import.meta.env.BASE_URL}assets/sora-flag.png`); flag.colorSpace = THREE.SRGBColorSpace;
      const emblemUrl = `${import.meta.env.BASE_URL}assets/branding/sora-emblem-source.png`;
      this.#gpu = { renderer, scene, camera: new THREE.PerspectiveCamera(24, 1, 0.1, 60), studio, resolve, resolveScene, resolveCamera: new THREE.Camera(), target: null, bloom: studioBloom(geometry),
        decals: { flag, emblem: soraEmblemTexture(emblemUrl, 512, .3), strip: soraStripTexture(emblemUrl), wordmark: soraWordmarkTexture(emblemUrl), plate: plateTexture(), number: raceNumberTexture } };
    } catch {
      this.#failed = true;
    }
  }

  #tick = (time: number): void => {
    this.#frame = 0;
    if (!this.#canvas?.isConnected || !this.active() || this.#failed) { this.#last = 0; return; }
    const seconds = time / 1000, dt = this.#last ? Math.min(0.1, seconds - this.#last) : 0; this.#last = seconds;
    if (this.#view === 'car' && !this.#drag && seconds > this.#held) {
      const change = this.#reduced.matches ? (REST - this.#angle) * Math.min(1, dt * 4) : dt * SPIN;
      this.#angle += change;
      if (Math.abs(change) > .00001) this.#dirty = true;
    }
    this.#draw(seconds);
    this.#frame = requestAnimationFrame(this.#tick);
  };

  #draw(seconds: number): void {
    const gpu = this.#gpu, canvas = this.#canvas, context = this.#context;
    if (!gpu || !canvas || !context) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    // Keep the pixel-art option on the turntable. Inspection always shows
    // the actual surfaces and lettering without changing the race setting.
    const detail = this.#view === 'car' ? null : this.#shots?.[this.#view];
    const pixel = !detail && getPicture() === 'pixel';
    const custom = canvas.classList.contains('car-view');
    const night = custom && this.#night;
    const width = pixel ? Math.max(16, Math.round(rect.width / CSS_PER_ART_PIXEL)) : Math.round(rect.width * Math.min(2, devicePixelRatio || 1));
    const height = pixel ? Math.max(16, Math.round(rect.height / CSS_PER_ART_PIXEL)) : Math.round(rect.height * Math.min(2, devicePixelRatio || 1));
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; this.#dirty = true; }
    // Once parked, redraw only for camera, build, lighting or artwork changes.
    // The badge image and web font can arrive after the model's first frame.
    const { flag, emblem, strip, wordmark } = gpu.decals;
    const version = (flag?.version ?? 0) + (emblem?.version ?? 0) + (strip?.version ?? 0) + (wordmark?.version ?? 0);
    if (!this.#dirty && this.#textureVersion === version) return;
    this.#textureVersion = version;
    this.#dirty = false;
    // Macro views hold still between gestures, so spend more samples on
    // the enamel edges, stamped lettering and small specular highlights.
    const supersample = pixel ? 3 : width * height < (detail ? 1250000 : 550000) ? 2 : 1;
    const { renderer, scene, camera } = gpu;
    gpu.studio.wet.value = custom && this.#wet && getPicture() === 'real' ? 1 : 0;
    gpu.studio.illuminate(night);
    gpu.studio.lamps.uniforms.studioLamp.value.y = night && getPicture() === 'real' ? 1 : 0;
    const braking = custom && this.#brake && getPicture() === 'real';
    gpu.studio.lamps.uniforms.studioBrake.value = braking ? 1 : 0;
    gpu.studio.stage.rotation.y = detail ? 0 : this.#angle;
    if (this.#model) {
      const dash = this.#view === 'dash';
      // Inspect from the driver's seat without looking through the driver.
      if (this.#driver) this.#driver.visible = !dash;
      this.#model.group.rotation.y = gpu.studio.stage.rotation.y;
      this.#model.animate(0, dash ? inspectionSteering(this.#turn) : 0, braking, false, seconds);
    }
    // Frame the deck (a 4.45 m car turns inside its 2.55 m radius) and the roof from a little above, whatever the heading.
    camera.aspect = width / height;
    if (detail) inspectPart(camera, detail, this.#turn);
    else {
      camera.fov = GARAGE_FOV;
      const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      const distance = Math.max(1.6 / tanV, 2.8 / (tanV * camera.aspect)) * 1.04;
      const pitch = custom && !pixel ? .212 : ELEVATION;
      camera.position.set(0, 0.45 + Math.sin(pitch) * distance, Math.cos(pitch) * distance);
      camera.lookAt(0, 0.45, 0);
      camera.updateProjectionMatrix();
    }
    const w = width * supersample, h = height * supersample;
    // On high-DPI turntables use coverage samples at silhouettes instead of
    // evaluating the entire physical material several times per pixel.
    const samples = custom && supersample === 1 && w * h <= 1600000 ? Math.min(4, renderer.capabilities.maxSamples) : 0;
    const inspect = !!detail && getPicture() === 'real';
    if (!gpu.target || gpu.target.width !== w || gpu.target.height !== h || gpu.target.samples !== samples || !!gpu.target.depthTexture !== inspect) {
      gpu.target?.dispose();
      gpu.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: true, samples,
        depthTexture: inspect ? new THREE.DepthTexture(w, h, THREE.UnsignedIntType) : null });
    }
    renderer.setClearColor(0x000000, 0);
    gpu.studio.focus(inspect && detail ? detail : undefined, camera.aspect, this.#newModel || this.#view === 'dash');
    this.#newModel = false;
    const ends = inspect && (this.#view === 'front' || this.#view === 'rear');
    gpu.studio.reflect(camera, !!this.#model && custom && !pixel && (!detail || ends));
    renderer.setRenderTarget(gpu.target); renderer.clear(); renderer.render(scene, camera);
    const output = renderer.domElement;
    if (output.width < width || output.height < height) renderer.setSize(Math.max(output.width, width), Math.max(output.height, height), false);
    const uniforms = gpu.resolve.material.uniforms;
    const scatter = night && getPicture() === 'real' && (!detail || ['front','rear','lamp','tail'].includes(this.#view));
    uniforms.halo!.value = scatter ? gpu.bloom(renderer,gpu.target) : null;
    uniforms.scatter!.value = scatter ? (this.#wet ? .31 : .185) : 0;
    uniforms.sceneDepth!.value = gpu.target.depthTexture;
    uniforms.focusMetres!.value = inspect && detail && (this.#view === 'hub' || this.#view === 'wheel' || this.#view === 'lamp' || this.#view === 'tail')
      ? camera.position.distanceTo(detail.target) : 0;
    studioLens(uniforms.lens!.value, camera, inspect ? h : 0);
    uniforms.sceneColor!.value = gpu.target.texture; (uniforms.artSize!.value as THREE.Vector2).set(width, height);
    uniforms.supersample!.value = supersample; uniforms.pixel!.value = pixel;
    uniforms.backdrop!.value = custom && !pixel; uniforms.night!.value = night;
    uniforms.exposure!.value = night ? .88 : .99;
    renderer.setRenderTarget(null); renderer.setViewport(0, 0, width, height); renderer.clear(); renderer.render(gpu.resolveScene, gpu.resolveCamera);
    context.clearRect(0, 0, width, height);
    context.drawImage(output, 0, output.height - height, width, height, 0, 0, width, height);
  }
}
