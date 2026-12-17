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
  return new Promise((resolve, reject) => {
    manager.onError = () => reject(new Error("Room texture unavailable"));
    manager.onProgress = (_u, done, total) => onProgress && onProgress(done, total);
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
    // the mockups show no tile grid, only the faintest joints
    g.strokeStyle = 'rgba(10,10,10,0.18)'; g.lineWidth = 1.5;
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
    // thick warm white tubes with a soft halo, as in the mockups
    g.shadowColor = 'rgba(255,150,40,1)'; g.shadowBlur = 90;
    g.strokeStyle = 'rgba(255,150,40,0.55)'; g.lineWidth = 34; g.strokeText('DOPPLER', w / 2, h / 2 + 8);
    g.shadowColor = 'rgba(255,160,50,1)'; g.shadowBlur = 52;
    g.strokeStyle = '#ffa636'; g.lineWidth = 19; g.strokeText('DOPPLER', w / 2, h / 2 + 8);
    // the tubes are the thin letters themselves (filled, one line per stroke), not outlines of them
    g.shadowBlur = 14; g.fillStyle = '#ffab3d'; g.fillText('DOPPLER', w / 2, h / 2 + 8);
  });

  // the lit tubes themselves, drawn solid (not added to the wall) so they stay gold on a bright wall
  C.neonCore = canvasTex(1024, 264, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.font = `300 200px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffffff'; g.fillText('DOPPLER', w / 2, h / 2 + 8);
  });

  // Amplifier front panel
  C.amp = canvasTex(1024, 310, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#d9d9d6'); grd.addColorStop(0.5, '#bdbdb9'); grd.addColorStop(1, '#a9a9a4');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.globalAlpha = 0.06; for (let x = 0; x < w; x += 2) { g.fillStyle = x % 4 ? '#fff' : '#000'; g.fillRect(x, 0, 1, h); } g.globalAlpha = 1;
    // dark display window, as on the mockup's amplifier
    g.fillStyle = '#2a2a28'; g.fillRect(244, 44, 352, 122); g.fillStyle = '#121513'; g.fillRect(250, 50, 340, 110);
    g.fillStyle = '#6f8a76'; g.font = `600 40px ${FONT}`; g.fillText('-32.5 dB', 300, 122);
    const knob = (x, y, r) => { const k = g.createRadialGradient(x - r / 3, y - r / 3, 2, x, y, r); k.addColorStop(0, '#f4f4f2'); k.addColorStop(1, '#7d7d79'); g.fillStyle = k; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#555'; g.lineWidth = 2; g.stroke(); };
    knob(120, 105, 40); knob(760, 105, 62);
    [170, 260, 350, 440, 560, 650, 740, 830].forEach((x) => knob(x, 238, 22));
    g.fillStyle = '#333'; g.font = `600 22px ${FONT}`; g.fillText('INTEGRATED AMPLIFIER', 40, 290);
  });

  // only the display text glows
  C.ampGlow = canvasTex(1024, 310, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff'; g.font = `600 40px ${FONT}`; g.fillText('-32.5 dB', 300, 122);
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
  // Fine basket wire: 8 squares per 20 cm tile, thin wire; used with real transparency so it fades like wire does at distance
  C.wire = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 4;
    for (let i = 0; i <= 8; i++) { const p = (i * w) / 8; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
  }, { repeat: true, srgb: false });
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
    // dim corridor seen through the glass, a warm lamp reflection at the top, square wire mesh in front
    const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, '#6d6a62'); grd.addColorStop(0.55, '#4b4a45'); grd.addColorStop(1, '#3a3a37');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    const lamp = g.createRadialGradient(w * 0.5, h * 0.12, 4, w * 0.5, h * 0.12, w * 0.45);
    lamp.addColorStop(0, 'rgba(255,214,160,0.95)'); lamp.addColorStop(0.3, 'rgba(255,190,120,0.45)'); lamp.addColorStop(1, 'rgba(255,190,120,0)');
    g.fillStyle = lamp; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(25,25,25,0.6)'; g.lineWidth = 1.6;
    for (let x = 6; x < w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 6; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });

  // Woven bamboo blind: fine horizontal reeds, darker warp threads every few centimetres
  C.weave = canvasTex(512, 512, (g, w, h) => {
    let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    g.fillStyle = '#b89462'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) {
      const l = 0.82 + rnd() * 0.3;
      g.fillStyle = `rgb(${Math.round(196 * l)},${Math.round(160 * l)},${Math.round(108 * l)})`; g.fillRect(0, y, w, 3);
      g.fillStyle = 'rgba(70,45,20,0.35)'; g.fillRect(0, y + 3, w, 1);
    }
    g.fillStyle = 'rgba(60,38,18,0.55)';
    for (let x = 18; x < w; x += 64) g.fillRect(x, 0, 3, h);
  }, { repeat: true });

  // Monstera leaf: deep green heart shape with the typical splits from the edge towards the midrib.
  // Drawn upright (stalk at the bottom centre) on a transparent background for alphaTest.
  C.monstera = canvasTex(512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const cx = w / 2;
    g.beginPath();
    g.moveTo(cx, h * 0.96);
    g.bezierCurveTo(w * 0.02, h * 0.86, w * 0.0, h * 0.30, cx - 6, h * 0.05);
    g.lineTo(cx + 6, h * 0.05);
    g.bezierCurveTo(w * 1.0, h * 0.30, w * 0.98, h * 0.86, cx, h * 0.96);
    g.closePath();
    const lg = g.createLinearGradient(0, 0, w, h); lg.addColorStop(0, '#2f6a2a'); lg.addColorStop(1, '#1f4d1d');
    g.fillStyle = lg; g.fill();
    // splits: cut wedges from the edge in towards the midrib
    g.globalCompositeOperation = 'destination-out';
    for (const side of [-1, 1]) {
      for (let k = 0; k < 5; k++) {
        const y = h * (0.22 + k * 0.14);
        g.beginPath();
        g.moveTo(cx + side * w * 0.5, y - 10);
        g.lineTo(cx + side * w * 0.09, y + 18 - k * 2);
        g.lineTo(cx + side * w * 0.5, y + 6);
        g.closePath(); g.fill();
      }
    }
    g.globalCompositeOperation = 'source-over';
    // midrib and veins
    g.strokeStyle = 'rgba(160,200,120,0.55)'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(cx, h * 0.96); g.lineTo(cx, h * 0.07); g.stroke();
    g.lineWidth = 2; g.strokeStyle = 'rgba(150,190,110,0.35)';
    for (let k = 0; k < 7; k++) { const y = h * (0.2 + k * 0.1); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx, y + 30); g.quadraticCurveTo(cx + s * w * 0.2, y + 10, cx + s * w * 0.42, y - 10); g.stroke(); } }
    // soft sheen
    const sh = g.createRadialGradient(w * 0.38, h * 0.35, 10, w * 0.38, h * 0.35, w * 0.45);
    sh.addColorStop(0, 'rgba(255,255,255,0.12)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = sh; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
  });

  // Mirror ball tiles: a grid of slightly different mirror squares with a few hot glints
  C.facets = canvasTex(512, 256, (g, w, h) => {
    let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    g.fillStyle = '#1b1b1b'; g.fillRect(0, 0, w, h);
    const n = 64, m = 32, sx = w / n, sy = h / m;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const v = rnd(), c = v > 0.965 ? 255 : Math.round(55 + v * 150); // darker on average: a ball reflects a dim room, with a few bright glints
      g.fillStyle = `rgb(${c},${c},${c})`; g.fillRect(i * sx + 0.7, j * sy + 0.7, sx - 1.4, sy - 1.4);
    }
  });

  // CDJ top plate (u along unit width, v from back to front)
  const PADS = ['#3ddc84', '#3b8bff', '#a855f7', '#ff4fa3', '#ff453a', '#ff9f1c', '#ffd60a', '#32d4e6']; // CDJ-3000X hot cue colours
  C.cdjGlow = canvasTex(512, 728, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    PADS.forEach((c, i) => { g.shadowColor = c; g.shadowBlur = 8; g.fillStyle = c; rr(g, 32 + i * 58, 264, 40, 18, 4); g.fill(); });
  });
  C.cdjTop = canvasTex(512, 728, (g, w, h) => {
    g.fillStyle = '#18181a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0f0f10'; rr(g, 16, 16, w - 32, 230, 14); g.fill();
    // buttons row
    PADS.forEach((c, i) => { g.fillStyle = c; rr(g, 30 + i * 58, 262, 44, 22, 4); g.fill(); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fill(); });
    // jog wheel ring
    const cx = 236, cy = 490, R = 168;
    g.fillStyle = '#0b0b0c'; g.beginPath(); g.arc(cx, cy, R + 12, 0, 7); g.fill();
    // play and cue
    g.fillStyle = '#0c0c0d'; g.beginPath(); g.arc(70, 680, 31, 0, 7); g.fill(); g.beginPath(); g.arc(70, 610, 31, 0, 7); g.fill();
    // tempo slider slot
    g.fillStyle = '#060606'; rr(g, 444, 330, 22, 330, 6); g.fill();
    g.fillStyle = '#2b2b2e'; for (let i = 0; i < 5; i++) { rr(g, 420, 300 - 40, 70, 22, 4); }
    g.fillStyle = '#ececec'; g.font = `700 24px ${FONT}`; g.fillText('Pioneer DJ', 122, h - 16);
    g.fillStyle = '#8a8a8a'; g.font = `600 16px ${FONT}`; g.fillText('CDJ-3000X', 30, 312);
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
  C.jogTop = canvasTex(512, 512, (g, w, h) => {
    const cx = w / 2, cy = h / 2;
    g.fillStyle = '#101012'; g.fillRect(0, 0, w, h);
    // brushed metal edge ring
    const ring = g.createRadialGradient(cx, cy, w * 0.43, cx, cy, w * 0.5);
    ring.addColorStop(0, '#2a2a2d'); ring.addColorStop(0.15, '#a9a9ae'); ring.addColorStop(0.55, '#d6d6da'); ring.addColorStop(0.85, '#8c8c91'); ring.addColorStop(1, '#3a3a3e');
    g.fillStyle = ring; g.beginPath(); g.arc(cx, cy, w * 0.5, 0, 7); g.fill();
    // black platter with fine concentric texture
    g.fillStyle = '#121214'; g.beginPath(); g.arc(cx, cy, w * 0.43, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.035)'; g.lineWidth = 1;
    for (let r = w * 0.15; r < w * 0.43; r += 3) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); }
    // on-jog display: dark glass with a lit blue ring and a white position marker
    g.fillStyle = '#05070b'; g.beginPath(); g.arc(cx, cy, w * 0.15, 0, 7); g.fill();
    g.strokeStyle = '#3d8dff'; g.lineWidth = 7; g.beginPath(); g.arc(cx, cy, w * 0.125, 0, 7); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 9; g.beginPath(); g.arc(cx, cy, w * 0.125, -1.9, -1.55); g.stroke();
    g.fillStyle = '#cfe2ff'; g.font = `600 22px ${FONT}`; g.textAlign = 'center'; g.fillText('124.0', cx, cy + 8);
  });

  // glow map for the jog: only the centre display lights up
  C.jogDisp = canvasTex(512, 512, (g, w, h) => {
    const cx = w / 2, cy = h / 2;
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#3d8dff'; g.lineWidth = 7; g.beginPath(); g.arc(cx, cy, w * 0.125, 0, 7); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 9; g.beginPath(); g.arc(cx, cy, w * 0.125, -1.9, -1.55); g.stroke();
    g.fillStyle = '#9fc4ff'; g.font = `600 22px ${FONT}`; g.textAlign = 'center'; g.fillText('124.0', cx, cy + 8);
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
    g.fillStyle = '#dcdcdc'; g.font = `700 34px ${FONT}`; g.fillText('Technics', 30, 402);
  });
  C.record = canvasTex(512, 512, (g, w, h) => {
    const cx = w / 2, cy = h / 2;
    g.fillStyle = '#0a0a0a'; g.beginPath(); g.arc(cx, cy, w / 2, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.05)';
    for (let r = 100; r < w / 2 - 6; r += 3) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); }
    // plain off-white label with a thin printed ring, like the mockup's record
    g.fillStyle = '#ece6d8'; g.beginPath(); g.arc(cx, cy, 86, 0, 7); g.fill();
    g.strokeStyle = 'rgba(40,40,40,0.55)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 64, 0, 7); g.stroke();
    g.fillStyle = 'rgba(40,40,40,0.6)'; g.fillRect(cx - 40, cy - 44, 80, 7); g.fillRect(cx - 28, cy + 34, 56, 5);
    g.fillStyle = '#111'; g.beginPath(); g.arc(cx, cy, 8, 0, 7); g.fill();
  });
  // Slipmat: black felt with the white Technics script, as on the mockup decks
  C.slipmat = canvasTex(512, 512, (g, w, h) => {
    const cx = w / 2, cy = h / 2;
    g.fillStyle = '#101010'; g.beginPath(); g.arc(cx, cy, w / 2, 0, 7); g.fill();
    for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.035})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.save(); g.translate(cx, cy); g.rotate(-0.42);
    g.fillStyle = '#f2f0ea'; g.font = 'italic 700 92px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('Technics', 0, -4);
    g.restore();
    g.fillStyle = '#2a2a2a'; g.beginPath(); g.arc(cx, cy, 9, 0, 7); g.fill();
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
  float rows = 38.0;
  float r = (lat/3.14159265 + 0.5)*rows;
  float ri = floor(r);
  float latc = ((ri+0.5)/rows - 0.5)*3.14159265;
  float cols = max(4.0, floor(rows*2.0*cos(latc)));
  float c = (lon/6.2831853 + 0.5)*cols;
  float ci = floor(c);
  vec2 f = vec2(fract(c)-0.5, fract(r)-0.5);
  float h = fract(sin(dot(vec2(ri,ci), vec2(12.9898,78.233)))*43758.5453);
  f -= (vec2(fract(h * 13.71), fract(h * 29.13)) - 0.5) * 0.24;
  float rad = 0.17 + 0.2 * fract(h * 5.37);
  return step(0.45, h) * smoothstep(rad, rad * 0.3, length(f)) * (0.55 + 0.45 * fract(h * 7.31));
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
          outgoingLight += uDisco * dots * facing / max(dist*dist, 0.35) * vec3(1.0, 0.74, 0.48) * diffuseColor.rgb * 1.9;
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

  // Pull a photo texture's colour towards grey (k = 1 keeps it), for textures stronger than the mockups.
  const satMap = (mat, k, gain = 1) => {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), diffuseColor.rgb, ${k.toFixed(3)}) * ${gain.toFixed(3)};`);
    };
    const key = mat.customProgramCacheKey.bind(mat);
    mat.customProgramCacheKey = () => key() + '|sat' + k + '|' + gain;
    return mat;
  };
  const plasterMap = rep(tex.plaster, 1.2), plasterNor = rep(tex.plasterNor, 1.2), plasterRough = rep(tex.plasterRough, 1.2);
  M.cream = std({ color: '#f2ebdf', map: plasterMap, normalMap: plasterNor, normalScale: new THREE.Vector2(0.35, 0.35), roughnessMap: plasterRough, roughness: 0.95 });
  M.ceiling = std({ color: '#f1ebdf', map: plasterMap, normalMap: plasterNor, normalScale: new THREE.Vector2(0.25, 0.25), roughness: 0.97 });
  M.green = std({ color: '#6f7650', map: plasterMap, normalMap: plasterNor, normalScale: new THREE.Vector2(0.45, 0.45), roughnessMap: plasterRough, roughness: 0.93 });
  M.skirting = std({ color: '#efe8da', roughness: 0.55 });
  const floorMap = C.floor; floorMap.repeat.set(1 / 1.2, 1 / 1.2);
  M.floor = std({ color: '#a9a9b0', map: floorMap, roughness: 0.24, metalness: 0.0, bumpMap: floorMap, bumpScale: 0.25 });
  satMap(M.floor, 0.45); // polished slate: soft reflections like the mockups

  const oak = rep(tex.oak, 1.83), oakN = rep(tex.oakNor, 1.83), oakR = rep(tex.oakRough, 1.83);
  M.oak = std({ map: oak, normalMap: oakN, normalScale: new THREE.Vector2(0.5, 0.5), roughnessMap: oakR, roughness: 0.62 });
  const wal = rep(tex.walnut, 1.8), walN = rep(tex.walnutNor, 1.8), walR = rep(tex.walnutRough, 1.8);
  M.walnut = std({ map: wal, normalMap: walN, normalScale: new THREE.Vector2(0.4, 0.4), roughnessMap: walR, roughness: 0.6 });
  M.doorWood = std({ color: '#5f4636', map: wal, normalMap: walN, roughness: 0.5 }); // dark walnut, like the mockup door
  const lea = rep(tex.leather, 0.45), leaN = rep(tex.leatherNor, 0.45), leaR = rep(tex.leatherRough, 0.45);
  M.leather = phys({ color: '#dccf86', map: lea, normalMap: leaN, normalScale: new THREE.Vector2(0.8, 0.8), roughnessMap: leaR, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  satMap(M.leather, 0.9);
  M.steel = std({ color: '#141414', roughness: 0.5, metalness: 0.55 });
  M.blackPaint = std({ color: '#111111', roughness: 0.42 });
  M.brass = std({ color: '#c9a063', roughness: 0.32, metalness: 1 });
  M.bronze = std({ color: '#4b3a2c', roughness: 0.35, metalness: 0.8 });
  M.alu = std({ color: '#c9c9c9', roughness: 0.32, metalness: 1 });
  M.chrome = std({ color: '#e8e8e8', roughness: 0.12, metalness: 1 });
  M.gearBody = std({ color: '#131315', roughness: 0.5, metalness: 0.1 });
  M.gearGrey = std({ color: '#2a2a2d', roughness: 0.45, metalness: 0.3 });
  M.knob = std({ color: '#1e1e20', roughness: 0.35, metalness: 0.2 });
  M.knobCap = std({ color: '#b9b9bd', roughness: 0.3, metalness: 0.9 });
  M.knobTop = std({ color: '#2b2b2f', roughness: 0.35, metalness: 0.4 });
  M.knobMark = std({ color: '#f2f2f2', roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.15 });
  M.rubber = std({ color: '#0b0b0b', roughness: 0.9 });
  M.terracotta = std({ map: rep(tex.terracotta, 0.6), roughness: 0.92, color: '#ffffff' });
  M.potBlack = std({ color: '#1c1c1c', roughness: 0.7 });
  M.soil = std({ color: '#2a1d14', roughness: 1 });
  M.linen = std({ map: rep(tex.linen, 0.27), normalMap: rep(tex.linenNor, 0.27), roughness: 0.95, side: THREE.DoubleSide });
  M.canvas = std({ color: '#f3ecde', map: rep(tex.linen, 0.27), roughness: 0.95 });
  M.blind = std({ map: C.weave, roughness: 0.85, side: THREE.DoubleSide });
  M.suede = std({ map: C.suede, roughness: 0.95 });
  M.ceramicBrown = phys({ color: '#7a4a2a', roughness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  M.shadeBrown = phys({ color: '#6e4127', roughness: 0.3, clearcoat: 0.5, side: THREE.DoubleSide });
  M.shadeOrange = phys({ color: '#c0540f', roughness: 0.28, clearcoat: 0.6, side: THREE.DoubleSide });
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
  M.mirror = new THREE.MeshStandardMaterial({ color: '#ffffff', map: C.facets, roughness: 0.06, metalness: 1, flatShading: true, emissive: '#ffffff', emissiveMap: C.facets, emissiveIntensity: 0.18 });
  M.glass = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false });
  M.acrylic = new THREE.MeshPhysicalMaterial({ color: '#ffc98a', roughness: 0.1, transparent: true, opacity: 0.12, depthWrite: false });
  M.wiredGlass = std({ map: C.wiredGlass, emissive: '#ffffff', emissiveMap: C.wiredGlass, emissiveIntensity: 0.25, roughness: 0.3 });
  M.rug = phys({ map: tex.rug, bumpMap: tex.rugBump, bumpScale: 1.4, roughness: 1, sheen: 0.45, sheenRoughness: 0.75, sheenColor: new THREE.Color('#f3e4d8') });
  satMap(M.rug, 0.62, 1.15);
  M.leaf = std({ map: tex.pothos, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.6, envMapIntensity: 0.6 });
  M.paddle = std({ map: tex.paddle, color: '#b8c2b0', alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.42, envMapIntensity: 0.6 });
  M.monstera = std({ map: C.monstera, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.55, envMapIntensity: 0.6 });
  M.stem = std({ color: '#557a2b', roughness: 0.7 });
  M.flower = std({ color: '#ff6a1a', roughness: 0.5, emissive: '#401000' });
  M.mesh = std({ color: '#111', map: C.mesh, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.5 });
  M.meshFine = std({ color: '#111', map: C.meshFine, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.5 });
  M.wire = std({ color: '#2b231c', alphaMap: C.wire, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.45, metalness: 0.6 });
  M.wireRod = std({ color: '#2b231c', roughness: 0.4, metalness: 0.7 });
  M.rackFront = std({ map: C.rack, emissive: '#ffffff', emissiveMap: C.rack, emissiveIntensity: 1.2, roughness: 0.5 });
  M.ledDiffuser = std({ color: '#fff3dd', emissive: '#ff8a1e', emissiveIntensity: 3.0, roughness: 0.4 });
  M.neon = new THREE.MeshBasicMaterial({ map: C.neon, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(1, 1, 1) });
  M.neonCore = new THREE.MeshBasicMaterial({ map: C.neonCore, transparent: true, depthWrite: false, color: new THREE.Color(1.0, 0.72, 0.3) });
  M.neonCore.userData.base = new THREE.Color(1.0, 0.72, 0.3);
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
  M.amp = std({ map: C.amp, roughness: 0.35, metalness: 0.6, emissive: '#9fd0a8', emissiveMap: C.ampGlow, emissiveIntensity: 0.0 });
  M.speakerFront = std({ map: C.speaker, roughness: 0.6 });
  M.cdjTop = std({ map: C.cdjTop, roughness: 0.62, metalness: 0.05, emissive: '#ffffff', emissiveMap: C.cdjGlow, emissiveIntensity: 0.9 });
  M.jogTop = std({ map: C.jogTop, roughness: 0.38, metalness: 0.35, emissive: '#ffffff', emissiveMap: C.jogDisp, emissiveIntensity: 0.15 });
  M.djmTop = std({ map: C.djmTop, roughness: 0.58, metalness: 0.05 });
  M.ttTop = std({ map: C.ttTop, roughness: 0.36, metalness: 0.3 });
  M.record = std({ map: C.record, roughness: 0.35, metalness: 0.1 });
  M.slipmat = std({ map: C.slipmat, roughness: 0.9 });
  M.strobe = std({ map: C.strobe, roughness: 0.3, metalness: 0.9 });
  M.recordsA = [];
  for (let i = 0; i < 7; i++) M.recordsA.push(std({ map: tex['rec' + i], roughness: 0.75 }));
  M.cookie = C.cookie;
  return M;
}
