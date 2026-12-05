import * as THREE from 'three';

// ------------------------------------------------------------------ loading
export function loadTextures(renderer, onProgress) {
  const manager = new THREE.LoadingManager();
  const loader = new THREE.TextureLoader(manager);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const list = {
    rug: ['rug.jpg', true], rugBump: ['rug_bump.jpg', false],
    oak: ['oak_diff.jpg', true], oakNor: ['oak_nor.jpg', false], oakRough: ['oak_rough.jpg', false],
    walnut: ['walnut_diff.jpg', true], walnutNor: ['walnut_nor.jpg', false], walnutRough: ['walnut_rough.jpg', false],
    leather: ['leather_diff.jpg', true], leatherNor: ['leather_nor.jpg', false], leatherRough: ['leather_rough.jpg', false],
    plaster: ['plaster_detail.jpg', true], plasterNor: ['plaster_nor.jpg', false], plasterRough: ['plaster_rough.jpg', false],
    linen: ['linen_diff.jpg', true], linenNor: ['linen_nor.jpg', false],
    slate: ['slate.jpg', true], terracotta: ['terracotta.jpg', true],
    posterRadio: ['poster_radio.jpg', true], posterSessions: ['poster_sessions.jpg', true], posterGeo: ['poster_geo.jpg', true],
    rules: ['rules.jpg', true], earplugs: ['earplugs.jpg', true],
    windowDay: ['window_day.jpg', true], windowNight: ['window_night.jpg', true],
    pothos: ['pothos_leaf.png', true], paddle: ['paddle_leaf.png', true],
  };
  for (let i = 0; i < 7; i++) list['rec' + i] = [`records_${i}.jpg`, true];
  const tex = {};
  return new Promise((resolve) => {
    manager.onProgress = (_u, done, total) => onProgress && onProgress(done / total);
    manager.onLoad = () => resolve(tex);
    for (const [k, [file, srgb]] of Object.entries(list)) {
      tex[k] = loader.load('tex/' + file, (t) => {
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = aniso;
      });
    }
  });
}

// ------------------------------------------------------------------ canvas helpers
function canvasTex(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

export function makeCanvasTextures(tex) {
  const C = {};
  const FONT = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';

  // Floor: 2 x 2 slate tiles (1.2 m square) with fine grout joints.
  C.floor = canvasTex(1024, 1024, (g, w, h) => {
    const img = tex.slate.image;
    const s = w / 2;
    const rot = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    for (let i = 0; i < 4; i++) {
      const x = (i % 2) * s, y = Math.floor(i / 2) * s;
      g.save(); g.translate(x + s / 2, y + s / 2); g.rotate(rot[i]);
      g.filter = `brightness(${0.92 + 0.12 * ((i * 37) % 5) / 5})`;
      g.drawImage(img, -s / 2, -s / 2, s, s); g.restore();
    }
    g.filter = 'none';
    g.strokeStyle = 'rgba(10,10,10,0.85)'; g.lineWidth = 3;
    for (const p of [0, s, w]) { g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
  }, { repeat: true });

  // Poster: Live at Doppler (drawn, so the plant vines in the mockup are not baked in)
  C.posterLive = canvasTex(500, 700, (g, w, h) => {
    g.fillStyle = '#141212'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e0533f'; g.font = `700 108px ${FONT}`; g.textBaseline = 'top';
    g.fillText('DOPPLER', 26, 30);
    g.strokeStyle = '#e0533f'; g.lineWidth = 4;
    // skyline line drawing with a spire
    g.beginPath(); g.moveTo(20, 520);
    const pts = [[60, 520], [60, 430], [110, 430], [110, 470], [160, 470], [160, 380], [200, 380], [200, 300], [222, 230], [244, 300], [244, 380], [290, 380], [290, 450], [340, 450], [340, 400], [400, 400], [400, 470], [470, 470], [470, 520]];
    pts.forEach(([x, y]) => g.lineTo(x, y)); g.stroke();
    g.fillStyle = 'rgba(224,83,63,0.85)'; g.fillRect(205, 320, 34, 60); g.fillRect(70, 450, 30, 70); g.fillRect(350, 420, 40, 50);
    for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(80 + i * 42, 200 + (i % 3) * 14, 6, 0, 7); g.fill(); }
    g.font = `600 56px ${FONT}`; g.fillText('LIVE', 26, 548); g.fillText('AT DOPPLER', 26, 600);
    g.font = `500 24px ${FONT}`; g.fillText('LEO ORCHESTRA', 28, 660);
  });

  // Neon: amber tubes (emissive map) on clear acrylic
  C.neon = canvasTex(1024, 264, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.font = `300 200px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(255,120,20,1)'; g.shadowBlur = 40;
    g.strokeStyle = '#ff8f2e'; g.lineWidth = 12; g.strokeText('DOPPLER', w / 2, h / 2 + 8);
    g.shadowBlur = 8; g.strokeStyle = '#ffc878'; g.lineWidth = 6; g.strokeText('DOPPLER', w / 2, h / 2 + 8);
  });

  // Amplifier front panel
  C.amp = canvasTex(1024, 310, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#d9d9d6'); grd.addColorStop(0.5, '#bdbdb9'); grd.addColorStop(1, '#a9a9a4');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.globalAlpha = 0.06; for (let x = 0; x < w; x += 2) { g.fillStyle = x % 4 ? '#fff' : '#000'; g.fillRect(x, 0, 1, h); } g.globalAlpha = 1;
    for (const x of [300, 520]) {
      const m = g.createLinearGradient(0, 40, 0, 170); m.addColorStop(0, '#ffd98a'); m.addColorStop(1, '#e8a23c');
      g.fillStyle = '#222'; g.fillRect(x - 6, 34, 192, 132); g.fillStyle = m; g.fillRect(x, 40, 180, 120);
      g.strokeStyle = '#333'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 90, 150); g.lineTo(x + 140, 70); g.stroke();
    }
    const knob = (x, y, r) => { const k = g.createRadialGradient(x - r / 3, y - r / 3, 2, x, y, r); k.addColorStop(0, '#f4f4f2'); k.addColorStop(1, '#7d7d79'); g.fillStyle = k; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#555'; g.lineWidth = 2; g.stroke(); };
    knob(130, 110, 62); knob(880, 110, 62);
    [170, 260, 350, 440, 560, 650, 740, 830].forEach((x) => knob(x, 245, 22));
    g.fillStyle = '#333'; g.font = `600 22px ${FONT}`; g.fillText('INTEGRATED AMPLIFIER', 40, 290);
  });

  // Monitor speaker front: woofer, tweeter, badge
  C.speaker = canvasTex(256, 360, (g, w, h) => {
    g.fillStyle = '#111'; g.fillRect(0, 0, w, h);
    const cone = (x, y, r) => {
      g.fillStyle = '#050505'; g.beginPath(); g.arc(x, y, r + 8, 0, 7); g.fill();
      const k = g.createRadialGradient(x, y, r * 0.15, x, y, r);
      k.addColorStop(0, '#2b2b2b'); k.addColorStop(0.25, '#1a1a1a'); k.addColorStop(0.9, '#262626'); k.addColorStop(1, '#3a3a3a');
      g.fillStyle = k; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.fillStyle = '#3c3c3c'; g.beginPath(); g.arc(x, y, r * 0.22, 0, 7); g.fill();
    };
    cone(128, 235, 92); cone(128, 78, 32);
    g.fillStyle = '#ddd'; g.fillRect(112, 338, 32, 10);
  });

  // Mesh: black welded wire grid with transparent holes (alphaTest)
  C.mesh = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = '#000'; g.lineWidth = 7;
    for (let i = 0; i <= 4; i++) { const p = (i * w) / 4; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
  }, { repeat: true });
  C.meshFine = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = '#000'; g.lineWidth = 3;
    for (let i = 0; i <= 8; i++) { const p = (i * w) / 8; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
  }, { repeat: true });

  // Paper lantern ribs (sphere UV: v runs pole to pole)
  C.lantern = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(120,50,10,0.55)';
    for (let i = 1; i < 22; i++) { g.fillRect(0, Math.round((i * h) / 22) - 2, w, 4); }
    g.fillStyle = 'rgba(120,50,10,0.18)';
    for (let i = 0; i < 8; i++) g.fillRect(Math.round((i * w) / 8), 0, 2, h);
    // crinkle
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 10, 1); }
  }, { srgb: true });

  // Dappled sunlight cookie for the day spot light
  C.cookie = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    g.filter = 'blur(10px)';
    let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 70; i++) {
      g.fillStyle = `rgba(0,0,0,${0.45 + rnd() * 0.45})`;
      g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 18 + rnd() * 50, 10 + rnd() * 26, rnd() * 3, 0, 7); g.fill();
    }
    g.filter = 'none';
    const fade = g.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.5);
    fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
    g.fillStyle = fade; g.fillRect(0, 0, w, h);
  });

  // Wired glass door pane
  C.wiredGlass = canvasTex(256, 320, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#dfe3e0'); grd.addColorStop(1, '#c9ceca');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,95,95,0.55)'; g.lineWidth = 1.5;
    for (let i = -h; i < w + h; i += 22) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); }
  });

  // CDJ top plate (u along unit width, v from back to front)
  C.cdjTop = canvasTex(512, 728, (g, w, h) => {
    g.fillStyle = '#18181a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0f0f10'; rr(g, 16, 16, w - 32, 230, 14); g.fill();
    // buttons row
    g.fillStyle = '#2a2a2d'; for (let i = 0; i < 8; i++) { rr(g, 30 + i * 58, 262, 44, 22, 4); g.fill(); }
    // jog wheel ring
    const cx = 236, cy = 490, R = 168;
    g.fillStyle = '#0b0b0c'; g.beginPath(); g.arc(cx, cy, R + 12, 0, 7); g.fill();
    // play and cue
    g.fillStyle = '#1d6e3a'; g.beginPath(); g.arc(70, 680, 28, 0, 7); g.fill();
    g.fillStyle = '#b8761a'; g.beginPath(); g.arc(70, 610, 28, 0, 7); g.fill();
    // tempo slider slot
    g.fillStyle = '#060606'; rr(g, 444, 330, 22, 330, 6); g.fill();
    g.fillStyle = '#2b2b2e'; for (let i = 0; i < 5; i++) { rr(g, 420, 300 - 40, 70, 22, 4); }
    g.fillStyle = '#9a9a9a'; g.font = `600 18px ${FONT}`; g.fillText('CDJ-3000X', 30, h - 16);
  });
  C.cdjScreen = canvasTex(512, 300, (g, w, h) => {
    g.fillStyle = '#05070c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0d1a2e'; g.fillRect(10, 10, w - 20, 60);
    for (let x = 12; x < w - 12; x += 2) {
      const a = 18 + 30 * Math.abs(Math.sin(x * 0.05) * Math.cos(x * 0.013)) + 10 * Math.random();
      g.fillStyle = x % 6 ? '#3a8bff' : '#ff9a3a'; g.fillRect(x, 150 - a, 2, a * 2);
    }
    g.fillStyle = '#e9eef7'; g.font = `600 26px ${FONT}`; g.fillText('124.00 BPM', 20, 50); g.fillText('-03:41', w - 120, 50);
    g.fillStyle = '#1b3a66'; g.fillRect(10, 220, w - 20, 70);
  });
  C.jogTop = canvasTex(256, 256, (g, w, h) => {
    const cx = w / 2, cy = h / 2;
    const k = g.createRadialGradient(cx, cy, 10, cx, cy, w / 2);
    k.addColorStop(0, '#3a3a3e'); k.addColorStop(0.55, '#202023'); k.addColorStop(0.58, '#8a8a8f'); k.addColorStop(0.62, '#2a2a2e'); k.addColorStop(1, '#151517');
    g.fillStyle = k; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0a1830'; g.beginPath(); g.arc(cx, cy, 52, 0, 7); g.fill();
    g.strokeStyle = '#4aa3ff'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, 52, -0.4, 1.9); g.stroke();
  });

  // Mixer top: 6 channel strips
  C.djmTop = canvasTex(640, 680, (g, w, h) => {
    g.fillStyle = '#1a1a1c'; g.fillRect(0, 0, w, h);
    const sw = 70;
    for (let c = 0; c < 6; c++) {
      const x = 30 + c * sw;
      g.fillStyle = '#141416'; rr(g, x + 4, 20, sw - 8, h - 60, 6); g.fill();
      g.fillStyle = '#050505'; rr(g, x + sw / 2 - 5, 470, 10, 150, 4); g.fill();
      g.fillStyle = '#d8d8d8'; g.font = `600 16px ${FONT}`; g.fillText(String(c + 1), x + sw / 2 - 4, 455);
    }
    g.fillStyle = '#141416'; rr(g, 460, 20, 160, h - 60, 6); g.fill();
    for (let i = 0; i < 6; i++) { g.fillStyle = '#2c2c30'; rr(g, 480, 40 + i * 50, 120, 30, 5); g.fill(); }
    g.fillStyle = '#050505'; rr(g, 150, h - 40, 220, 12, 4); g.fill();
    g.fillStyle = '#9a9a9a'; g.font = `600 18px ${FONT}`; g.fillText('DJM-V10', 480, h - 20);
  });

  // Turntable plinth top
  C.ttTop = canvasTex(640, 500, (g, w, h) => {
    g.fillStyle = '#121213'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#050505'; rr(g, 560, 230, 24, 220, 6); g.fill();
    g.fillStyle = '#2a2a2c'; rr(g, 30, 420, 70, 46, 6); g.fill();
    g.fillStyle = '#2a2a2c'; rr(g, 120, 440, 40, 26, 4); g.fill(); rr(g, 170, 440, 40, 26, 4); g.fill();
    g.fillStyle = '#c33'; g.beginPath(); g.arc(70, 120, 8, 0, 7); g.fill();
    g.fillStyle = '#8d8d8d'; g.font = `600 24px ${FONT}`; g.fillText('SL-1200MK7', 30, 40);
  });
  C.record = canvasTex(512, 512, (g, w, h) => {
    const cx = w / 2, cy = h / 2;
    g.fillStyle = '#0a0a0a'; g.beginPath(); g.arc(cx, cy, w / 2, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.05)';
    for (let r = 100; r < w / 2 - 6; r += 3) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); }
    g.fillStyle = '#e9e2d0'; g.beginPath(); g.arc(cx, cy, 88, 0, 7); g.fill();
    g.fillStyle = '#c8492f'; g.beginPath(); g.arc(cx, cy, 88, 0, 3.14); g.fill();
    g.fillStyle = '#111'; g.beginPath(); g.arc(cx, cy, 8, 0, 7); g.fill();
  });
  C.strobe = canvasTex(512, 32, (g, w, h) => {
    g.fillStyle = '#9b9b9e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2b2b2d'; for (let x = 0; x < w; x += 6) g.fillRect(x, 6, 3, 5);
    for (let x = 0; x < w; x += 7) g.fillRect(x, 16, 3, 5);
  }, { repeat: true });

  // Rack devices front (LEDs)
  C.rack = canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#121212'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffb347'; for (let i = 0; i < 6; i++) g.fillRect(20 + i * 12, 26, 5, 5);
    g.fillStyle = '#5ad16b'; g.fillRect(200, 26, 6, 6);
  });

  // Jacket (brown suede) and phone screen
  C.suede = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#5b3a22'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${Math.random() > 0.5 ? '255,220,180' : '0,0,0'},${Math.random() * 0.06})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  }, { repeat: true });
  return C;
}

// ------------------------------------------------------------------ disco dots
// Adds mirror-ball dots to every lit material through one shared set of uniforms.
export const disco = {
  uniforms: {
    uDisco: { value: 0 },
    uBallView: { value: new THREE.Vector3() },
    uViewToBall: { value: new THREE.Matrix3() },
  },
};
const DISCO_FRAG = `
uniform float uDisco; uniform vec3 uBallView; uniform mat3 uViewToBall;
float discoDots(vec3 d){
  float lat = asin(clamp(d.y,-1.0,1.0));
  float lon = atan(d.z, d.x);
  float rows = 58.0;
  float r = (lat/3.14159265 + 0.5)*rows;
  float ri = floor(r);
  float latc = ((ri+0.5)/rows - 0.5)*3.14159265;
  float cols = max(4.0, floor(rows*2.0*cos(latc)));
  float c = (lon/6.2831853 + 0.5)*cols;
  float ci = floor(c);
  vec2 f = vec2(fract(c)-0.5, fract(r)-0.5);
  float h = fract(sin(dot(vec2(ri,ci), vec2(12.9898,78.233)))*43758.5453);
  return step(0.40, h) * smoothstep(0.26, 0.10, length(f)) * (0.55 + 0.45 * fract(h * 7.31));
}
`;
export function addDisco(mat) {
  if (mat.userData.disco) return mat;
  mat.userData.disco = true;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, r) => {
    if (prev) prev(shader, r);
    Object.assign(shader.uniforms, disco.uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + DISCO_FRAG)
      .replace('#include <opaque_fragment>', `
        if (uDisco > 0.0) {
          vec3 fp = -vViewPosition;
          vec3 dv = fp - uBallView;
          float dist = length(dv);
          vec3 dn = dv / max(dist, 1e-4);
          float facing = max(dot(normal, -dn), 0.0);
          vec3 db = normalize(uViewToBall * dn);
          float dots = discoDots(db);
          outgoingLight += uDisco * dots * facing / max(dist*dist, 0.35) * vec3(1.0, 0.9, 0.75) * diffuseColor.rgb * 1.6;
        }
        #include <opaque_fragment>`);
  };
  const key = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.customProgramCacheKey = () => key() + '|disco';
  return mat;
}

// ------------------------------------------------------------------ materials
export function makeMaterials(tex, C, pal) {
  const M = {};
  const std = (o) => addDisco(new THREE.MeshStandardMaterial(o));
  const phys = (o) => addDisco(new THREE.MeshPhysicalMaterial(o));
  const rep = (t, s) => { const c = t.clone(); c.repeat.set(1 / s, 1 / s); c.needsUpdate = true; return c; };

  const plasterMap = rep(tex.plaster, 1.2), plasterNor = rep(tex.plasterNor, 1.2), plasterRough = rep(tex.plasterRough, 1.2);
  M.cream = std({ color: '#ece4d3', map: plasterMap, normalMap: plasterNor, normalScale: new THREE.Vector2(0.35, 0.35), roughnessMap: plasterRough, roughness: 0.95 });
  M.ceiling = std({ color: '#f1ebdf', map: plasterMap, normalMap: plasterNor, normalScale: new THREE.Vector2(0.25, 0.25), roughness: 0.97 });
  M.green = std({ color: '#5b6237', map: plasterMap, normalMap: plasterNor, normalScale: new THREE.Vector2(0.45, 0.45), roughnessMap: plasterRough, roughness: 0.93 });
  M.skirting = std({ color: '#efe8da', roughness: 0.55 });
  const floorMap = C.floor; floorMap.repeat.set(1 / 1.2, 1 / 1.2);
  M.floor = std({ color: '#ffffff', map: floorMap, roughness: 0.58, metalness: 0.0, bumpMap: floorMap, bumpScale: 0.6 });

  const oak = rep(tex.oak, 1.83), oakN = rep(tex.oakNor, 1.83), oakR = rep(tex.oakRough, 1.83);
  M.oak = std({ map: oak, normalMap: oakN, normalScale: new THREE.Vector2(0.5, 0.5), roughnessMap: oakR, roughness: 0.62 });
  const wal = rep(tex.walnut, 1.8), walN = rep(tex.walnutNor, 1.8), walR = rep(tex.walnutRough, 1.8);
  M.walnut = std({ map: wal, normalMap: walN, normalScale: new THREE.Vector2(0.4, 0.4), roughnessMap: walR, roughness: 0.6 });
  M.doorWood = std({ color: '#7a5640', map: wal, normalMap: walN, roughness: 0.55 });
  const lea = rep(tex.leather, 0.45), leaN = rep(tex.leatherNor, 0.45), leaR = rep(tex.leatherRough, 0.45);
  M.leather = phys({ map: lea, normalMap: leaN, normalScale: new THREE.Vector2(0.8, 0.8), roughnessMap: leaR, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.45 });
  M.steel = std({ color: '#141414', roughness: 0.5, metalness: 0.55 });
  M.blackPaint = std({ color: '#111111', roughness: 0.42 });
  M.brass = std({ color: '#c9a063', roughness: 0.32, metalness: 1 });
  M.bronze = std({ color: '#4b3a2c', roughness: 0.35, metalness: 0.8 });
  M.alu = std({ color: '#c9c9c9', roughness: 0.32, metalness: 1 });
  M.chrome = std({ color: '#e8e8e8', roughness: 0.12, metalness: 1 });
  M.gearBody = std({ color: '#151517', roughness: 0.42, metalness: 0.15 });
  M.gearGrey = std({ color: '#2a2a2d', roughness: 0.45, metalness: 0.3 });
  M.knob = std({ color: '#1e1e20', roughness: 0.35, metalness: 0.2 });
  M.knobCap = std({ color: '#b9b9bd', roughness: 0.3, metalness: 0.9 });
  M.rubber = std({ color: '#0b0b0b', roughness: 0.9 });
  M.terracotta = std({ map: rep(tex.terracotta, 0.6), roughness: 0.92, color: '#ffffff' });
  M.potBlack = std({ color: '#1c1c1c', roughness: 0.7 });
  M.soil = std({ color: '#2a1d14', roughness: 1 });
  M.linen = std({ map: rep(tex.linen, 0.27), normalMap: rep(tex.linenNor, 0.27), roughness: 0.95, side: THREE.DoubleSide });
  M.canvas = std({ color: '#e6dcc6', map: rep(tex.linen, 0.27), roughness: 0.95 });
  M.suede = std({ map: C.suede, roughness: 0.95 });
  M.ceramicBrown = phys({ color: '#7a4a2a', roughness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  M.shadeBrown = phys({ color: '#6e4127', roughness: 0.3, clearcoat: 0.5, side: THREE.DoubleSide });
  M.shadeOrange = phys({ color: '#c8470c', roughness: 0.28, clearcoat: 0.6, side: THREE.DoubleSide });
  M.opal = std({ color: '#fff4e4', emissive: '#ffd9a6', emissiveIntensity: 0.0, roughness: 0.4 });
  M.lampGlow = std({ color: '#fff2dc', emissive: '#ffcf96', emissiveIntensity: 0.0, roughness: 0.5 });
  M.paper = std({ color: '#ffffff', map: C.lantern, emissive: '#ff7400', emissiveMap: C.lantern, emissiveIntensity: 2.2, roughness: 0.95, side: THREE.DoubleSide });
  M.paper.color.set('#e8701e');
  { // light through paper: hot yellow centre, deeper orange towards the edges
    const prev = M.paper.onBeforeCompile;
    M.paper.onBeforeCompile = (sh, r) => {
      prev(sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float ndv = max(dot(normalize(normal), normalize(vViewPosition)), 0.0);
        float lum = max(max(totalEmissiveRadiance.r, totalEmissiveRadiance.g), totalEmissiveRadiance.b);
        totalEmissiveRadiance *= mix(0.5, 1.2, ndv);
        totalEmissiveRadiance += vec3(1.0, 0.48, 0.1) * lum * pow(ndv, 9.0) * 0.8;`);
    };
    const key = M.paper.customProgramCacheKey.bind(M.paper);
    M.paper.customProgramCacheKey = () => key() + '|paper';
  }
  M.mirror = new THREE.MeshStandardMaterial({ color: '#e9e9e9', roughness: 0.08, metalness: 1, flatShading: true });
  M.glass = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false });
  M.acrylic = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.1, transparent: true, opacity: 0.08, depthWrite: false });
  M.wiredGlass = std({ map: C.wiredGlass, emissive: '#ffffff', emissiveMap: C.wiredGlass, emissiveIntensity: 0.25, roughness: 0.3 });
  M.rug = phys({ map: tex.rug, bumpMap: tex.rugBump, bumpScale: 1.4, roughness: 1, sheen: 0.7, sheenRoughness: 0.75, sheenColor: new THREE.Color('#ffd7c4') });
  M.leaf = std({ map: tex.pothos, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.55 });
  M.paddle = std({ map: tex.paddle, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.5 });
  M.stem = std({ color: '#557a2b', roughness: 0.7 });
  M.flower = std({ color: '#ff6a1a', roughness: 0.5, emissive: '#401000' });
  M.mesh = std({ color: '#111', map: C.mesh, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.5 });
  M.meshFine = std({ color: '#111', map: C.meshFine, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.5 });
  M.rackFront = std({ map: C.rack, emissive: '#ffffff', emissiveMap: C.rack, emissiveIntensity: 1.2, roughness: 0.5 });
  M.ledDiffuser = std({ color: '#fff3dd', emissive: '#ff9a38', emissiveIntensity: 3.0, roughness: 0.4 });
  M.neon = new THREE.MeshBasicMaterial({ map: C.neon, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(1, 1, 1) });
  M.screen = std({ color: '#000', emissive: '#ffffff', emissiveMap: C.cdjScreen, emissiveIntensity: 0.9, roughness: 0.2 });
  M.phoneScreen = std({ color: '#050608', roughness: 0.1, metalness: 0.2 });
  M.vinylStack = std({ color: '#ffffff', roughness: 0.7 });
  M.paperWhite = std({ color: '#f3efe6', roughness: 0.8 });
  M.duffel = std({ color: '#4b4f2d', roughness: 0.9 });
  M.flight = std({ color: '#1b1b1b', roughness: 0.6, metalness: 0.3 });
  M.corridorRed = std({ color: '#8a2a1c', roughness: 0.9 });
  M.corridorFloor = std({ color: '#243248', roughness: 0.8 });
  M.outside = new THREE.MeshBasicMaterial({ map: tex.windowDay, toneMapped: true });

  const flat = (t) => std({ map: t, roughness: 0.6 });
  M.posterLive = flat(C.posterLive); M.posterRadio = flat(tex.posterRadio); M.posterSessions = flat(tex.posterSessions);
  M.posterGeo = flat(tex.posterGeo); M.rules = flat(tex.rules); M.earplugs = flat(tex.earplugs);
  M.amp = std({ map: C.amp, roughness: 0.35, metalness: 0.6, emissive: '#ffb050', emissiveMap: C.amp, emissiveIntensity: 0.0 });
  M.speakerFront = std({ map: C.speaker, roughness: 0.6 });
  M.cdjTop = std({ map: C.cdjTop, roughness: 0.4, metalness: 0.2 });
  M.jogTop = std({ map: C.jogTop, roughness: 0.3, metalness: 0.5, emissive: '#ffffff', emissiveMap: C.jogTop, emissiveIntensity: 0.15 });
  M.djmTop = std({ map: C.djmTop, roughness: 0.42, metalness: 0.2 });
  M.ttTop = std({ map: C.ttTop, roughness: 0.38, metalness: 0.25 });
  M.record = std({ map: C.record, roughness: 0.35, metalness: 0.1 });
  M.strobe = std({ map: C.strobe, roughness: 0.3, metalness: 0.9 });
  M.recordsA = [];
  for (let i = 0; i < 7; i++) M.recordsA.push(std({ map: tex['rec' + i], roughness: 0.75 }));
  M.cookie = C.cookie;
  return M;
}
