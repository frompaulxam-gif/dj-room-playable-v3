import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { ROOM, FLOOR, buildLayout, fmt, whereText, PRESETS } from './room.js';
import { loadTextures, makeCanvasTextures, makeMaterials, disco } from './assets.js';
import { buildShell, buildContents, extraMaterials } from './build.js';

const $ = (s) => document.querySelector(s);
const W = ROOM.width, L = ROOM.length, H = ROOM.height;
const CENTER = new THREE.Vector3(W / 2, 0.9, L / 2);

// ------------------------------------------------------------------ state
const S = { view: 'walk', light: 'evening', gear: 'four', sizes: false, checks: false, eye: 1.65, sizesByView: { walk: false, orbit: false, plan: true } };
(function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (['walk', 'orbit', 'plan'].includes(h.get('view'))) S.view = h.get('view');
  if (['evening', 'day', 'disco'].includes(h.get('light'))) S.light = h.get('light');
  if (PRESETS[h.get('gear')]) S.gear = h.get('gear');
  if (S.gear === 'fourtt') S.gear = 'four'; // the full set no longer fits the shorter counter
  if (h.get('sizes') === '1') S.sizesByView[S.view] = true;
})();
function writeHash() {
  const h = `view=${S.view}&light=${S.light}&gear=${S.gear}${S.sizes ? '&sizes=1' : ''}`;
  try { history.replaceState(null, '', '#' + h); } catch (e) { /* some sandboxed frames refuse it; the room works without */ }
}

// Light levels per mode (candela for lamps, nits for strips and windows).
// wb and sat are the camera white balance and saturation, matched to the mockups' measured colour.
const LIGHTS = {
  evening: {
    exposure: 1.42, planExposure: 1.6, wb: [0.84, 1, 1.34], sat: 0.78, satHi: 0.85, vib: [0.6, 0.9], hot: [0.8, 2.0], env: 1.0, sun: 0, sky: ['#ffd2a0', 4], window: 'day', windowGain: 0.42, windowTint: '#ffd7a0',
    lamp: 3.2, opal: 0.35, lantern: 3.2, ledUp: 120, ledDown: 70, neon: 22, pin: 0,
    glow: { lampGlow: 2.6, paper: 0.7, opal: 1.6, led: 2.6, neon: 3.4, neonCore: 2.8, amp: 0.7, screen: 0.8, rackFront: 0.7, rackGlow: 0.0, jog: 1.2, wired: 0.35, wash: 0.85, ball: 0.2 },
    disco: 0.0, beam: false, spin: 0,
  },
  day: {
    exposure: 0.40, planExposure: 0.57, bloomT: 2.0, wb: [1.11, 1, 0.83], sat: 1.18, satHi: 0.9, env: 1.0, sun: 700, sky: ['#e2ecff', 42], window: 'day', windowGain: 1.0,
    lamp: 1.6, opal: 0.2, lantern: 1.3, ledUp: 60, ledDown: 30, neon: 10, pin: 0, bounce: 6,
    glow: { lampGlow: 1.3, paper: 0.6, opal: 0.9, led: 2.5, neon: 0.8, amp: 0.4, screen: 0.7, rackFront: 0.6, rackGlow: 0.05, jog: 0.8, wired: 0.6, wash: 0.35, ball: 0.1, ballEnv: 0.8, neonCore: 0.8 },
    disco: 0.5, beam: false, spin: 0,
  },
  disco: {
    exposure: 1.15, planExposure: 1.55, wb: [1, 1, 1], sat: 1, env: 0.9, sun: 0, sky: ['#6b7fa6', 1.5], window: 'night', windowGain: 0.35,
    lamp: 1.0, opal: 0.15, lantern: 1.2, ledUp: 45, ledDown: 25, neon: 18, pin: 60,
    glow: { lampGlow: 1.0, paper: 0.55, opal: 0.8, led: 2, neon: 1.3, amp: 0.6, screen: 0.8, rackFront: 1.0, rackGlow: 0.2, jog: 1.2, wired: 0.05, wash: 0.5, ball: 0.55, ballEnv: 1.3, neonCore: 1.3 },
    disco: 2.4, beam: true, spin: 0.35,
  },
};

const SHORT = {
  counter: 'DJ counter', rack: 'Rack cabinet', records: 'Record shelf', bench: 'Bench', sidetable: 'Side table', rug: 'Rug',
  plantshelf: 'Plant shelf', lantern: 'Lantern', disco: 'Mirror ball', hooks: 'Coat hooks', neon: 'Neon sign', bird: 'Bird of paradise',
  'speaker-window': 'Speaker', 'speaker-entrance': 'Speaker', door: 'Door', amp: 'Amp',
};
const gearShort = { cdj: 'CDJ-3000X', djm: 'DJM-V10', tt: 'SL-1200MK7' };

// ------------------------------------------------------------------ renderer
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const DPR = Math.min(window.devicePixelRatio || 1, 1.5);
renderer.setPixelRatio(DPR);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
RectAreaLightUniformsLib.init();

const scene = new THREE.Scene();
const BG_OUT = new THREE.Color('#f1efec'); // near white, like the dollhouse mockup
scene.background = BG_OUT.clone();

const persp = new THREE.PerspectiveCamera(55, 1, 0.03, 60);
persp.rotation.order = 'YXZ';
const ortho = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 30);
ortho.up.set(0, 0, -1);
let camera = persp;

const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.className = 'labels';
document.body.appendChild(labelRenderer.domElement);

// post
const size = () => [window.innerWidth, window.innerHeight];
let [vw, vh] = size();
const rt = new THREE.WebGLRenderTarget(vw * DPR, vh * DPR, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
const renderPass = new RenderPass(scene, camera);
const gtao = new GTAOPass(scene, camera, vw, vh);
gtao.blendIntensity = 0.9;
gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.4, thickness: 1.0, scale: 1.0, samples: 16 });
gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 16 });
{ // half-res AO, and keep see-through things (leaves, wire mesh, glass) out of it
  const gs = gtao.setSize.bind(gtao);
  gtao.setSize = (w, h) => gs(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
  const ov = gtao._overrideVisibility.bind(gtao);
  gtao._overrideVisibility = function () {
    ov();
    this.scene.traverse((o) => {
      if (!o.visible) return;
      const tr = o.isMesh && !Array.isArray(o.material) && (o.material.transparent || o.material.alphaTest > 0);
      if (o.userData.noAO || tr) { o.visible = false; this._visibilityCache.push(o); }
    });
  };
}
const bloom = new UnrealBloomPass(new THREE.Vector2(vw, vh), 0.32, 0.55, 0.92);
const output = new OutputPass();
const GrainShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAmount: { value: 0.03 }, uVig: { value: 0.22 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uAmount; uniform float uVig; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime * 7.13) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float n = h(gl_FragCoord.xy) + h(gl_FragCoord.xy + 0.37) - 1.0;
      float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb += n * uAmount * (1.0 - lum * 0.6);
      vec2 d = vUv - 0.5; c.rgb *= 1.0 - uVig * dot(d, d) * 2.0;
      gl_FragColor = c;
    }`,
};
const grain = new ShaderPass(GrainShader);
// Camera white balance and saturation, in linear light before tone mapping. A camera set for
// warm bulbs keeps cream walls cream; without it, 2700 K light reads orange (measured against the mockups).
const WBShader = {
  uniforms: { tDiffuse: { value: null }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uSat: { value: 1 }, uSatHi: { value: 1 }, uVib: { value: new THREE.Vector2(0.55, 0.95) }, uHot: { value: new THREE.Vector2(1e3, 2e3) } },
  vertexShader: GrainShader.vertexShader,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 uGain; uniform float uSat; uniform float uSatHi; uniform vec2 uVib; uniform vec2 uHot; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l0 = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb *= mix(uGain, vec3(1.0), smoothstep(uHot.x, uHot.y, l0)); // glowing sources (neon, lamps) keep their own warm colour
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      float mx = max(max(c.r, c.g), c.b), mn = min(min(c.r, c.g), c.b);
      float s = (mx - mn) / max(mx, 1e-4);
      float k = mix(uSat, uSatHi, smoothstep(uVib.x, uVib.y, s)); // pale colours (cream walls) and strong ones (green paint, oak) get their own amount
      k = mix(k, 1.0, smoothstep(0.8, 1.6, l)); // glowing lamp shades and strips stay amber
      c.rgb = max(mix(vec3(l), c.rgb, k), 0.0);
      gl_FragColor = c;
    }`,
};
const wb = new ShaderPass(WBShader);
composer.addPass(renderPass); composer.addPass(gtao); composer.addPass(bloom); composer.addPass(wb); composer.addPass(output); composer.addPass(grain);
// Outside the room (orbit and plan) the clear colour goes through exposure, white balance and
// tone mapping too, so pick the value that comes out as BG_OUT on screen.
function setBackground() {
  if (S.view === 'walk') { scene.background = new THREE.Color('#000'); return; }
  const g = wb.uniforms.uGain.value, e = renderer.toneMappingExposure;
  const inv = (y) => (y < 0.76 ? y : 0.0576 / (1 - Math.min(y, 0.99)) - 0.24 + 0.76) + 0.04; // undo NeutralToneMapping
  scene.background = new THREE.Color(inv(BG_OUT.r) / e / g.x, inv(BG_OUT.g) / e / g.y, inv(BG_OUT.b) / e / g.z);
}
function setWB(gain, sat, vib = [0.55, 0.95], satHi = 1) { // gains are normalised so white keeps its brightness
  const y = 0.2126 * gain[0] + 0.7152 * gain[1] + 0.0722 * gain[2];
  wb.uniforms.uGain.value.set(gain[0] / y, gain[1] / y, gain[2] / y);
  wb.uniforms.uSat.value = sat;
  wb.uniforms.uSatHi.value = satHi;
  const hot = LIGHTS[S.light]?.hot; wb.uniforms.uHot.value.set(hot ? hot[0] : 1e3, hot ? hot[1] : 2e3);
  wb.uniforms.uVib.value.set(vib[0], vib[1]);
}

// ------------------------------------------------------------------ world
let M, shell, contents, layout, ball = null;
const sunGroup = new THREE.Group();
let sun, sky, planFill;
const dims = new THREE.Group(); dims.name = 'dims';
const labels = new THREE.Group(); labels.name = 'labels';
let highlight = null, selected = null;

const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
const cubeCam = new THREE.CubeCamera(0.05, 20, cubeRT);
cubeCam.position.set(1.4, 1.45, 1.75);
const pmrem = new THREE.PMREMGenerator(renderer);
let envRT = null;

function setProgress(p) { $('#bar-fill').style.width = Math.round(p * 100) + '%'; }

async function init() {
  const tex = await loadTextures(renderer, setProgress);
  const C = makeCanvasTextures(tex);
  M = makeMaterials(tex, C);
  extraMaterials(M);
  M._tex = tex;
  shell = buildShell(M);
  scene.add(shell.root);

  // daylight: sun through the window (with a leaf pattern) and the sky glow
  sun = new THREE.SpotLight(0xfff0d8, 0, 0, 0.42, 0.55, 2);
  sun.position.set(2.65, 3.7, -2.9);
  sun.target.position.set(1.25, 0.2, 1.35);
  sun.castShadow = true; sun.map = M.cookie;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 10;
  sky = new THREE.RectAreaLight(0xdfe9ff, 0, ROOM.window.x1 - ROOM.window.x0, ROOM.window.top - ROOM.window.sill);
  sky.position.set((ROOM.window.x0 + ROOM.window.x1) / 2, (ROOM.window.sill + ROOM.window.top) / 2, -0.03);
  sky.lookAt(sky.position.x, sky.position.y, 5);
  sunGroup.add(sun, sun.target, sky);
  planFill = new THREE.HemisphereLight(0xffffff, 0x8a8178, 0);
  sunGroup.add(planFill);
  scene.add(sunGroup, dims, labels);

  buildDims();
  rebuildContents();
  setupUI();
  applyView(S.view, true);
  applyLight(S.light);
  $('#loading').classList.add('done');
  setTimeout(() => $('#loading').remove(), 700);
  if (S.view === 'walk') showHint();
  requestAnimationFrame(loop);
}

function rebuildContents() {
  if (contents) {
    scene.remove(contents.root);
    contents.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }
  layout = buildLayout(S.gear);
  contents = buildContents(M, layout);
  scene.add(contents.root);
  ball = contents.spin[0] || null;
  buildLabels();
  renderChecks();
  if (selected) { const it = layout.items.find((i) => i.id === selected); select(it || null); }
  renderer.shadowMap.needsUpdate = true;
}

// ------------------------------------------------------------------ lighting modes
function applyLight(mode) {
  S.light = mode;
  const P = LIGHTS[mode];
  renderer.toneMappingExposure = S.view === 'plan' ? P.planExposure : P.exposure;
  scene.environmentIntensity = P.env;
  for (const l of contents.lights) {
    const r = l.userData.role;
    const v = { lamp: P.lamp, opal: P.opal, lantern: P.lantern, ledUp: P.ledUp, ledDown: P.ledDown, neon: P.neon, pin: P.pin, bounce: P.bounce }[r];
    l.intensity = v ?? 0;
    l.visible = l.intensity > 0;
  }
  setWB(P.wb || [1, 1, 1], P.sat ?? 1, P.vib, P.satHi ?? 1);
  setBackground();
  bloom.threshold = P.bloomT ?? 0.92; // daylight values run higher before exposure, so bloom starts later
  sun.intensity = P.sun; sun.visible = P.sun > 0;
  sky.color.set(P.sky[0]); sky.intensity = P.sky[1];
  const g = P.glow;
  M.lampGlow.emissiveIntensity = g.lampGlow;
  M.paper.emissiveIntensity = g.paper;
  M.opal.emissiveIntensity = g.opal;
  M.ledDiffuser.emissiveIntensity = g.led;
  M.neon.color.setScalar(g.neon);
  M.neonCore.color.copy(M.neonCore.userData.base).multiplyScalar(g.neonCore ?? 1);
  M.mirror.emissiveIntensity = g.ball ?? 0.18; M.mirror.envMapIntensity = g.ballEnv ?? 1; // a bright ball for the party, no white glare by day
  M.amp.emissiveIntensity = g.amp;
  M.screen.emissiveIntensity = g.screen;
  M.rackFront.emissiveIntensity = g.rackFront;
  M.rackGlow.emissiveIntensity = g.rackGlow;
  M.jogTop.emissiveIntensity = g.jog;
  M.wiredGlass.emissiveIntensity = g.wired;
  M.ledWash.color.copy(M.ledWash.userData.base).multiplyScalar(g.wash);
  M.outside.map = P.window === 'day' ? M._tex.windowDay : M._tex.windowNight;
  M.outside.color.set(P.windowTint || '#ffffff').multiplyScalar(P.windowGain);
  M.outside.needsUpdate = true;
  contents.discoOnly.forEach((o) => { o.visible = P.beam; });
  disco.uniforms.uDisco.value = P.disco;
  renderer.shadowMap.needsUpdate = true;
  captureEnv();
  document.querySelectorAll('[data-k="light"] button').forEach((b) => b.classList.toggle('on', b.dataset.v === mode));
  writeHash();
  dirty = true;
}

function captureEnv() {
  const outV = shell.outside.visible, dimsV = dims.visible, hl = highlight && highlight.visible;
  showAll();
  shell.outside.visible = true; dims.visible = false; if (highlight) highlight.visible = false;
  const discoV = disco.uniforms.uDisco.value; disco.uniforms.uDisco.value = 0;
  const beams = contents.discoOnly.map((o) => o.visible); contents.discoOnly.forEach((o) => { o.visible = false; });
  const bg = scene.background; scene.background = new THREE.Color(0, 0, 0);
  const prevPlan = planFill.intensity; planFill.intensity = 0;
  // The paper lantern hangs just over the capture point. Seen from below, its open, lit inside filled a big patch of the map
  // and turned every glossy surface (the floor most of all) orange. Its own light still gives the real highlight.
  const lanterns = []; scene.traverse((o) => { if (o.isMesh && o.visible && o.material === M.paper) lanterns.push(o); });
  lanterns.forEach((o) => { o.visible = false; });
  for (let i = 0; i < 2; i++) {
    cubeCam.update(renderer, scene);
    const next = pmrem.fromCubemap(cubeRT.texture);
    scene.environment = next.texture;
    if (envRT) envRT.dispose();
    envRT = next;
  }
  lanterns.forEach((o) => { o.visible = true; });
  planFill.intensity = prevPlan;
  scene.background = bg;
  contents.discoOnly.forEach((o, i) => { o.visible = beams[i]; });
  disco.uniforms.uDisco.value = discoV;
  updateWallVisibility();
  shell.outside.visible = outV; dims.visible = dimsV; if (highlight) highlight.visible = hl;
}

// ------------------------------------------------------------------ views
const orbit = new OrbitControls(persp, renderer.domElement);
orbit.enableDamping = true; orbit.dampingFactor = 0.08;
orbit.minDistance = 2.2; orbit.maxDistance = 12; orbit.maxPolarAngle = 1.48;
orbit.target.copy(CENTER);
orbit.enabled = false;
const planCtl = new OrbitControls(ortho, renderer.domElement);
planCtl.enableRotate = false; planCtl.screenSpacePanning = true;
planCtl.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
planCtl.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
planCtl.minZoom = 0.5; planCtl.maxZoom = 6;
planCtl.enabled = false;

const walk = { x: 1.5, z: 3.0, yaw: 0, pitch: -0.06, keys: new Set(), joy: { x: 0, y: 0 } };
const WALK_PRESETS = {
  door: { x: 1.42, z: 3.12, yaw: 0.04, pitch: -0.1, label: 'From the door' },
  dj: { x: 0.98, z: 2.08, yaw: Math.PI / 2, pitch: -0.5, label: 'DJ spot' },
  window: { x: 1.5, z: 0.75, yaw: Math.PI, pitch: -0.08, label: 'From the window' },
  records: { x: 1.0, z: 1.3, yaw: -Math.PI / 2 + 0.1, pitch: -0.08, label: 'Records wall' },
};
Object.assign(walk, { x: WALK_PRESETS.door.x, z: WALK_PRESETS.door.z, yaw: WALK_PRESETS.door.yaw, pitch: WALK_PRESETS.door.pitch });
let orbitSaved = null;

function fitOrtho() {
  const a = vw / vh, padW = W + 1.3, padL = L + (a < 1 ? 1.9 : 1.2);
  let hw = padW / 2, hh = padL / 2;
  if (hw / hh > a) hh = hw / a; else hw = hh * a;
  ortho.left = -hw; ortho.right = hw; ortho.top = hh; ortho.bottom = -hh;
  ortho.updateProjectionMatrix();
}

let walkHFov = 80;
function setWalkFov() {
  const a = vw / vh;
  const vfov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(walkHFov) / 2) / a));
  persp.fov = THREE.MathUtils.clamp(vfov, 45, walkHFov === 80 ? 88 : 104);
  persp.updateProjectionMatrix();
}

function applyView(view, first = false) {
  const prev = S.view;
  if (!first && prev === 'orbit') orbitSaved = { pos: persp.position.clone(), target: orbit.target.clone() };
  S.view = view;
  orbit.enabled = view === 'orbit';
  planCtl.enabled = view === 'plan';
  camera = view === 'plan' ? ortho : persp;
  renderPass.camera = camera; gtao.camera = camera;
  gtao.enabled = view !== 'plan';
  shell.outside.visible = view === 'walk';
  planFill.intensity = view === 'plan' ? 2.2 : 0;
  renderer.toneMappingExposure = view === 'plan' ? LIGHTS[S.light].planExposure : LIGHTS[S.light].exposure;
  setBackground();
  if (view === 'walk') {
    persp.near = 0.03;
    setWalkFov();
    applyWalkCam();
    shell.walls.forEach((w) => { w.group.visible = true; });
  } else if (view === 'orbit') {
    persp.fov = 42; persp.near = 0.05; persp.updateProjectionMatrix();
    persp.rotation.set(0, 0, 0);
    if (orbitSaved) { persp.position.copy(orbitSaved.pos); orbit.target.copy(orbitSaved.target); }
    else { persp.position.set(2.35, 5.5, 6.4); orbit.target.copy(CENTER); }
    orbit.update();
  } else {
    fitOrtho();
    const zc = L / 2 - (vw / vh < 1 ? 0.35 : 0.15);
    ortho.position.set(W / 2, 12, zc); ortho.zoom = 1; ortho.lookAt(W / 2, 0, zc);
    ortho.updateProjectionMatrix();
    planCtl.target.set(W / 2, 0, zc); planCtl.update();
  }
  setSizes(S.sizesByView[view]);
  $('#walkbar').hidden = view !== 'walk';
  $('#joy').hidden = !(view === 'walk' && isTouch);
  document.querySelectorAll('[data-k="view"] button').forEach((b) => b.classList.toggle('on', b.dataset.v === view));
  updateWallVisibility();
  renderer.shadowMap.needsUpdate = true;
  writeHash();
  dirty = true;
}
const isHigh = (it) => ['lantern', 'disco', 'plantshelf'].includes(it.id);

function applyWalkCam() {
  persp.position.set(walk.x, S.eye, walk.z);
  persp.rotation.set(walk.pitch, walk.yaw, 0, 'YXZ');
  persp.updateMatrixWorld();
}

function goPreset(k) {
  const p = WALK_PRESETS[k];
  Object.assign(walk, { x: p.x, z: p.z, yaw: p.yaw, pitch: p.pitch });
  if (S.view !== 'walk') applyView('walk'); else { applyWalkCam(); dirty = true; }
}

const MOUNT = { neon: 'records', hooks: 'records', plantshelf: 'records', 'speaker-window': 'pierFront', 'speaker-entrance': 'entrance',
  rules: 'entrance', blind: 'window', phone: 'decks', led: 'decks', door: 'entrance' };
const mountOf = (id) => MOUNT[id] || (id.startsWith('poster') ? 'records' : null);
const PLAN_LABELS = new Set(['counter', 'rack', 'records', 'bench', 'sidetable', 'rug', 'bird', 'hooks', 'door']);
function updateWallVisibility() {
  const cam = camera.position;
  const vis = {};
  for (const w of shell.walls) {
    if (S.view === 'walk') w.group.visible = true;
    else w.group.visible = new THREE.Vector3().subVectors(cam, w.p).dot(w.n) > 0.02;
    vis[w.name] = w.group.visible;
  }
  const shown = {};
  for (const g of contents.root.children) {
    const it = g.userData.item; if (!it) continue;
    const m = mountOf(it.id);
    g.visible = !(S.view === 'plan' && isHigh(it)) && (m ? vis[m] : true);
    shown[it.id] = g.visible;
  }
  shown.door = vis.entrance;
  for (const o of labels.children) {
    const it = o.userData.item;
    o.visible = shown[it.id] !== false && (S.view !== 'plan' || !!it.gear || PLAN_LABELS.has(it.id));
  }
  for (const o of dims.children) if (o.userData.orbitOnly) o.visible = S.view === 'orbit';
}

// ------------------------------------------------------------------ walking and collisions
const PR = 0.2;
const SEGS = FLOOR.map((p, i) => [p, FLOOR[(i + 1) % FLOOR.length]]);
function pushSeg(p, a, b) {
  const abx = b[0] - a[0], abz = b[1] - a[1];
  const t = THREE.MathUtils.clamp(((p.x - a[0]) * abx + (p.z - a[1]) * abz) / (abx * abx + abz * abz), 0, 1);
  const qx = a[0] + abx * t, qz = a[1] + abz * t;
  const dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
  if (d < PR && d > 1e-6) { p.x = qx + (dx / d) * PR; p.z = qz + (dz / d) * PR; }
}
function pushRect(p, b) {
  const qx = THREE.MathUtils.clamp(p.x, b.x0, b.x1), qz = THREE.MathUtils.clamp(p.z, b.z0, b.z1);
  const dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
  if (d === 0) {
    const opts = [[p.x - b.x0, -1, 0], [b.x1 - p.x, 1, 0], [p.z - b.z0, 0, -1], [b.z1 - p.z, 0, 1]].sort((u, v) => u[0] - v[0])[0];
    if (opts[1] < 0) p.x = b.x0 - PR; else if (opts[1] > 0) p.x = b.x1 + PR; else if (opts[2] < 0) p.z = b.z0 - PR; else p.z = b.z1 + PR;
  } else if (d < PR) { p.x = qx + (dx / d) * PR; p.z = qz + (dz / d) * PR; }
}
function pushCircle(p, c) {
  const dx = p.x - c.cx, dz = p.z - c.cz, d = Math.hypot(dx, dz), m = c.r + PR;
  if (d < m && d > 1e-6) { p.x = c.cx + (dx / d) * m; p.z = c.cz + (dz / d) * m; }
}
function collide(p) {
  for (let k = 0; k < 4; k++) {
    for (const s of layout.solids) { if (s.box) pushRect(p, s.box); else if (s.circle) pushCircle(p, s.circle); }
    if (Math.abs(shell.door.angle) > 0.3) pushRect(p, { x0: ROOM.door.x1 - 0.05, x1: ROOM.door.x1, z0: L - 0.82, z1: L });
    for (const [a, b] of SEGS) pushSeg(p, a, b);
  }
}
function updateWalk(dt) {
  const k = walk.keys;
  let f = 0, s = 0, turn = 0;
  if (k.has('KeyW')) f += 1; if (k.has('KeyS')) f -= 1;
  if (k.has('ArrowUp')) f += 1; if (k.has('ArrowDown')) f -= 1;
  if (k.has('KeyD')) s += 1; if (k.has('KeyA')) s -= 1;
  if (k.has('ArrowLeft')) turn += 1; if (k.has('ArrowRight')) turn -= 1;
  f += -walk.joy.y; s += walk.joy.x;
  if (!f && !s && !turn) return false;
  const speed = (k.has('ShiftLeft') || k.has('ShiftRight') ? 2.0 : 1.25) * dt;
  walk.yaw += turn * 1.7 * dt;
  const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw);
  const rx = Math.cos(walk.yaw), rz = -Math.sin(walk.yaw);
  const len = Math.hypot(f, s) || 1;
  const p = { x: walk.x + ((fx * f + rx * s) / Math.max(1, len)) * speed, z: walk.z + ((fz * f + rz * s) / Math.max(1, len)) * speed };
  collide(p);
  walk.x = p.x; walk.z = p.z;
  applyWalkCam();
  return true;
}

// ------------------------------------------------------------------ door
function toggleDoor() {
  const d = shell.door;
  d.target = d.target ? 0 : -Math.PI / 2 * 0.96;
  dirty = true;
}
function stepDoor(dt) {
  const d = shell.door;
  if (Math.abs(d.angle - d.target) < 0.001) return false;
  d.angle += (d.target - d.angle) * Math.min(1, dt * 4.5);
  if (Math.abs(d.angle - d.target) < 0.002) d.angle = d.target;
  d.pivot.rotation.y = d.angle;
  renderer.shadowMap.needsUpdate = true;
  return true;
}

// ------------------------------------------------------------------ labels and dimension lines
function itemTop(it) {
  if (it.box) return new THREE.Vector3((it.box.x0 + it.box.x1) / 2, it.box.y1, (it.box.z0 + it.box.z1) / 2);
  if (it.circle) return new THREE.Vector3(it.circle.cx, (it.y0 || 0) + it.size[2], it.circle.cz);
  if (it.pos) return new THREE.Vector3(it.pos.x, it.pos.y + (it.r || 0.1), it.pos.z);
  return new THREE.Vector3();
}
function labelText(it) { return it.gear ? gearShort[it.gear] : SHORT[it.id]; }
function buildLabels() {
  for (const o of [...labels.children]) { o.element.remove(); labels.remove(o); }
  const items = [...layout.items, { id: 'door', name: 'Entrance door', size: [ROOM.door.x1 - ROOM.door.x0, 0.045, ROOM.door.h], box: { x0: ROOM.door.x0, x1: ROOM.door.x1, y0: 0, y1: ROOM.door.h, z0: L - 0.05, z1: L } }];
  for (const it of items) {
    const t = labelText(it);
    if (!t) continue;
    const el = document.createElement('button');
    el.className = 'lbl' + (it.gear ? ' gear' : '');
    el.innerHTML = `<b>${t}</b><span>${fmt.size(...it.size)}</span>`;
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => { e.stopPropagation(); select(layout.items.find((i) => i.id === it.id) || doorItem()); });
    const o = new CSS2DObject(el);
    const top = itemTop(it);
    o.position.copy(top).add(new THREE.Vector3(0, it.gear ? 0.06 : 0.05, 0));
    if (it.id === 'rug') o.position.y = 0.02;
    if (it.id === 'counter') o.position.set(0.32, 0.97, layout.counter.z0 + 0.32);
    if (it.id === 'sidetable') { o.position.z += 0.42; o.center.set(0.5, 0); }
    if (it.id === 'bird') o.center.set(0.9, 1);
    else if (it.id !== 'sidetable') o.center.set(0.5, 1);
    o.userData.item = it;
    labels.add(o);
  }
  labels.visible = S.sizes;
}
function doorItem() { return { id: 'door', name: 'Entrance door', kind: 'structure', size: [ROOM.door.x1 - ROOM.door.x0, 0.045, ROOM.door.h], box: { x0: ROOM.door.x0, x1: ROOM.door.x1, y0: 0, y1: ROOM.door.h, z0: L - 0.045, z1: L }, note: 'Opens into the room towards the records wall. Click the door in the room to open or close it.', buy: 'Existing door (its position is a chosen guess, measure it).', source: 'Plan assumption' }; }

function dimLine(a, b, text, offset = new THREE.Vector3()) {
  const mat = new THREE.LineBasicMaterial({ color: 0xe0662a, depthTest: false, transparent: true });
  const dir = new THREE.Vector3().subVectors(b, a).normalize();
  const n = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(0.06);
  const pts = [a, b, a.clone().add(n), a.clone().sub(n), b.clone().add(n), b.clone().sub(n)];
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const ls = new THREE.LineSegments(geo, mat);
  ls.renderOrder = 10;
  dims.add(ls);
  const el = document.createElement('div'); el.className = 'dim'; el.textContent = text;
  const o = new CSS2DObject(el);
  o.position.copy(a).add(b).multiplyScalar(0.5).add(offset);
  dims.add(o);
  return [ls, o];
}
function buildDims() {
  const y = 0.012;
  dimLine(new THREE.Vector3(0, y, -0.32), new THREE.Vector3(W, y, -0.32), '254 cm wide');
  dimLine(new THREE.Vector3(W + 0.32, y, 0), new THREE.Vector3(W + 0.32, y, L), '338 cm long');
  dimLine(new THREE.Vector3(0.62, y, 2.6), new THREE.Vector3(2.15, y, 2.6), '153 cm walkway');
  dimLine(new THREE.Vector3(ROOM.door.x0, y, L + 0.3), new THREE.Vector3(ROOM.door.x1, y, L + 0.3), '81 cm door');
  dimLine(new THREE.Vector3(ROOM.window.x0, y, -0.62), new THREE.Vector3(ROOM.window.x1, y, -0.62), '112 cm window');
  dimLine(new THREE.Vector3(-0.3, 0, 0.4), new THREE.Vector3(-0.3, H, 0.4), '292 cm ceiling').forEach((o) => { o.userData.orbitOnly = true; });
}

function setSizes(on) {
  S.sizes = on;
  labels.visible = on;
  dims.visible = on && S.view !== 'walk';
  labelRenderer.domElement.style.display = on ? '' : 'none';
  $('#bSizes').classList.toggle('on', on);
  writeHash();
  dirty = true;
}

// ------------------------------------------------------------------ selection
function select(it) {
  if (highlight) { scene.remove(highlight); highlight.geometry?.dispose(); highlight = null; }
  selected = it ? it.id : null;
  const card = $('#card');
  if (!it) { card.hidden = true; dirty = true; return; }
  const grp = it.id === 'door' ? shell.door.group : contents.root.getObjectByName(it.id);
  if (grp) {
    const box = new THREE.Box3();
    grp.traverse((o) => { if (o.isMesh && o.visible) box.expandByObject(o); });
    if (!box.isEmpty()) { highlight = new THREE.Box3Helper(box.expandByScalar(0.01), 0xe0662a); highlight.material.depthTest = false; highlight.renderOrder = 11; scene.add(highlight); }
  }
  const src = it.source && it.source.startsWith('http') ? `<a href="${it.source}" target="_blank" rel="noopener">maker's spec page</a>` : (it.source || '');
  card.innerHTML = `
    <h3>${it.name}</h3>
    <div class="sz">${fmt.size(...it.size)}</div>
    <p class="where">${whereText(it)}</p>
    ${it.note ? `<p>${it.note}</p>` : ''}
    ${it.buy ? `<p><b>To buy:</b> ${it.buy}</p>` : ''}
    ${src ? `<p class="src">Source: ${src}</p>` : ''}
    <button class="close">Close</button>`;
  card.querySelector('.close').addEventListener('click', () => select(null));
  card.hidden = false;
  dirty = true;
}

const ray = new THREE.Raycaster();
function visibleChain(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
function pickAt(cx, cy) {
  const r = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects([shell.root, contents.root], true).filter((h) => h.object.isMesh && visibleChain(h.object) && !(h.object.material && h.object.material.transparent && h.object.material.opacity < 0.2));
  const h = hits[0];
  if (!h || !h.object.userData.itemId) { select(null); return; }
  const id = h.object.userData.itemId;
  if (id === 'door') { toggleDoor(); select(doorItem()); return; }
  select(layout.items.find((i) => i.id === id));
}

// ------------------------------------------------------------------ checks panel
function renderChecks() {
  const el = $('#checks');
  const counts = { ok: 0, tight: 0, check: 0, no: 0 };
  layout.checks.forEach((c) => { counts[c.ok] = (counts[c.ok] || 0) + 1; });
  const word = { ok: 'Fits', tight: 'Tight', check: 'Measure', no: 'Does not fit' };
  el.innerHTML = `
    <h3>Does it fit?</h3>
    <p class="room">Room ${fmt.cm(W)} x ${fmt.cm(L)} cm. Flat ceiling ${fmt.cm(H)} cm, curving down to ${fmt.cm(ROOM.curveStart)} cm over the decks. ${layout.presetInfo.note}.</p>
    <p class="sum">${counts.ok} fit, ${counts.tight || 0} tight, ${counts.check || 0} to measure on site.</p>
    <ul>${layout.checks.map((c) => `<li class="${c.ok}"><span class="tag">${word[c.ok]}</span><b>${c.t}</b><span class="v">${c.v}</span><span class="n">${c.n}</span></li>`).join('')}</ul>
    <p><a class="sheet" href="sizes.html" target="_blank" rel="noopener">Open the printable sizes sheet</a><br>
    <a class="sheet" href="qc.html" target="_blank" rel="noopener">See the mockups next to the 3D room</a></p>`;
}

// ------------------------------------------------------------------ UI
// Gear line-ups: 2 or 4 decks, with or without the 2 turntables.
// 4 decks plus turntables needs 2.87 m and the counter is 2.60 m, so turntables only go with 2 decks.
const GEAR_KEY = { 2: 'ordered', '2tt': 'mockup', 4: 'four', '4tt': 'four' };
function gearParts(g) { return { decks: g === 'four' || g === 'fourtt' ? '4' : '2', tt: g === 'mockup' || g === 'fourtt' }; }
function syncGearUI() {
  const p = gearParts(S.gear);
  document.querySelectorAll('[data-k="decks"] button').forEach((x) => x.classList.toggle('on', x.dataset.v === p.decks));
  $('#bTT').classList.toggle('on', p.tt);
  $('#bTT').disabled = p.decks === '4';
}
function setGear(g) {
  if (!g || g === S.gear) return;
  S.gear = g; rebuildContents(); applyLight(S.light); applyView(S.view); syncGearUI();
}
const isTouch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
function setupUI() {
  document.querySelectorAll('.seg[data-k] button').forEach((b) => b.addEventListener('click', () => {
    const k = b.closest('.seg').dataset.k, v = b.dataset.v;
    if (k === 'view') applyView(v);
    if (k === 'light') applyLight(v);
    if (k === 'decks') setGear(GEAR_KEY[v + (gearParts(S.gear).tt ? 'tt' : '')]);
  }));
  $('#bTT').addEventListener('click', () => { const p = gearParts(S.gear); setGear(GEAR_KEY[p.decks + (p.tt ? '' : 'tt')]); });
  syncGearUI();
  $('#bSizes').addEventListener('click', () => { S.sizesByView[S.view] = !S.sizes; setSizes(S.sizesByView[S.view]); });
  $('#bChecks').addEventListener('click', () => { S.checks = !S.checks; $('#checks').hidden = !S.checks; $('#bChecks').classList.toggle('on', S.checks); });
  document.querySelectorAll('#walkbar [data-p]').forEach((b) => b.addEventListener('click', () => goPreset(b.dataset.p)));
  $('#eyeDown').addEventListener('click', () => setEye(S.eye - 0.05));
  $('#eyeUp').addEventListener('click', () => setEye(S.eye + 0.05));
  setEye(S.eye);

  // keyboard
  addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea')) return;
    if (S.view === 'walk' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    walk.keys.add(e.code);
  });
  addEventListener('keyup', (e) => walk.keys.delete(e.code));
  addEventListener('blur', () => walk.keys.clear());

  // pointer: drag to look in walk mode, click to pick everywhere
  let down = null;
  canvas.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: 0, id: e.pointerId };
    if (S.view === 'walk') canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!down || e.pointerId !== down.id) return;
    const dx = e.clientX - down.lx, dy = e.clientY - down.ly;
    down.lx = e.clientX; down.ly = e.clientY; down.moved += Math.abs(dx) + Math.abs(dy);
    if (S.view === 'walk') {
      const k = isTouch ? 0.006 : 0.0042;
      walk.yaw += dx * k; walk.pitch = THREE.MathUtils.clamp(walk.pitch + dy * k, -1.25, 1.1);
      applyWalkCam(); dirty = true;
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (down && e.pointerId === down.id && down.moved < 6) pickAt(e.clientX, e.clientY);
    down = null;
  });
  canvas.addEventListener('pointercancel', () => { down = null; });

  // touch joystick
  const joy = $('#joy'), knob = joy.querySelector('i');
  let jid = null;
  const jmove = (e) => {
    const r = joy.getBoundingClientRect();
    let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    walk.joy.x = x; walk.joy.y = y;
    knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
  };
  joy.addEventListener('pointerdown', (e) => { jid = e.pointerId; joy.setPointerCapture(jid); jmove(e); });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === jid) jmove(e); });
  const jend = () => { jid = null; walk.joy.x = walk.joy.y = 0; knob.style.transform = ''; };
  joy.addEventListener('pointerup', jend); joy.addEventListener('pointercancel', jend);

  addEventListener('resize', onResize);
  onResize();
}
function setEye(v) {
  S.eye = THREE.MathUtils.clamp(Math.round(v * 100) / 100, 1.4, 2.0);
  $('#eyeVal').textContent = `Eye height ${Math.round(S.eye * 100)} cm`;
  if (S.view === 'walk') { applyWalkCam(); dirty = true; }
}
let hintTimer = null;
function showHint() {
  const h = $('#hint');
  h.textContent = isTouch ? 'Drag to look around. Use the circle to walk. Tap anything for its size.' : 'Drag to look around. W A S D or the arrow keys to walk. Click anything for its size.';
  h.classList.add('show');
  clearTimeout(hintTimer); hintTimer = setTimeout(() => h.classList.remove('show'), 6500);
}

function onResize() {
  [vw, vh] = size();
  renderer.setSize(vw, vh, false);
  composer.setSize(vw, vh);
  labelRenderer.setSize(vw, vh);
  persp.aspect = vw / vh;
  if (S.view === 'walk') setWalkFov(); else persp.updateProjectionMatrix();
  fitOrtho();
  dirty = true;
}

// ------------------------------------------------------------------ loop
let dirty = true, last = performance.now();
const m3a = new THREE.Matrix3(), m3b = new THREE.Matrix3(), tv = new THREE.Vector3();
function updateDisco() {
  if (!ball) return;
  ball.updateMatrixWorld();
  ball.getWorldPosition(tv).applyMatrix4(camera.matrixWorldInverse);
  disco.uniforms.uBallView.value.copy(tv);
  m3a.setFromMatrix4(ball.matrixWorld).transpose();
  m3b.setFromMatrix4(camera.matrixWorld);
  disco.uniforms.uViewToBall.value.copy(m3a.multiply(m3b));
}
// Shadows are worked out with every wall and fitting in place, even when the cutaway hides some of them.
const tinyRT = new THREE.WebGLRenderTarget(2, 2);
function showAll() {
  shell.walls.forEach((w) => { w.group.visible = true; });
  contents.root.children.forEach((g) => { if (g.userData.item) g.visible = true; });
}
function render() {
  camera.updateMatrixWorld();
  if (renderer.shadowMap.needsUpdate && S.view !== 'walk') {
    showAll();
    renderer.setRenderTarget(tinyRT); renderer.render(scene, camera); renderer.setRenderTarget(null);
  }
  updateWallVisibility();
  updateDisco();
  grain.uniforms.uTime.value = (performance.now() / 1000) % 100;
  composer.render();
  if (S.sizes) labelRenderer.render(scene, camera);
}
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  let active = false;
  if (S.view === 'walk') active = updateWalk(dt) || active;
  else if (S.view === 'orbit') active = orbit.update() || active;
  else active = planCtl.update() || active;
  if (stepDoor(dt)) active = true;
  const spin = LIGHTS[S.light].spin;
  if (ball && spin > 0) { ball.rotation.y += spin * dt; active = true; }
  if (active || dirty) { render(); dirty = false; }
}
orbit.addEventListener('change', () => { dirty = true; });
planCtl.addEventListener('change', () => { dirty = true; });

// ------------------------------------------------------------------ hooks for QC shots
window.dj = {
  S, LIGHTS, scene, renderer, bloom, gtao, grain, wb, setWB, M: () => M, lights: () => contents.lights, layout: () => layout,
  view: (v) => applyView(v), light: (m) => applyLight(m), gear: (g) => { S.gear = g; rebuildContents(); applyLight(S.light); applyView(S.view); syncGearUI(); },
  walkTo: (x, z, yaw, pitch, eye, hfov) => { Object.assign(walk, { x, z, yaw, pitch }); if (eye) S.eye = eye; walkHFov = hfov || 80; if (S.view !== 'walk') applyView('walk'); setWalkFov(); applyWalkCam(); dirty = true; },
  camAt: (p, t, fov) => {
    if (S.view !== 'orbit') applyView('orbit');
    persp.position.set(...p); orbit.target.set(...t); if (fov) { persp.fov = fov; persp.updateProjectionMatrix(); } orbit.update(); dirty = true;
  },
  relight: () => applyLight(S.light),
  render: () => render(),
  camera: () => camera,
  shot(w, h) {
    const keep = [vw, vh];
    renderer.setPixelRatio(1);
    vw = w; vh = h;
    renderer.setSize(w, h, false); composer.setSize(w, h);
    persp.aspect = w / h; if (S.view === 'walk') setWalkFov(); else persp.updateProjectionMatrix();
    fitOrtho();
    render();
    const url = canvas.toDataURL('image/png');
    renderer.setPixelRatio(DPR);
    [vw, vh] = keep;
    onResize();
    return url;
  },
  door: () => toggleDoor(),
};

init().catch((e) => {
  console.error(e);
  $('#loading').innerHTML = `<p>Sorry, the room could not load: ${e.message}</p>`;
});
