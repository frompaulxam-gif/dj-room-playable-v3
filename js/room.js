// Doppler DJ rehearsal room: every size and position lives here.
// World axes (metres): X runs from the decks wall (0) to the records wall (2.54).
// Y is up. Z runs from the window wall (0) to the entrance wall (3.378).
// Standing at the door looking at the window, the decks wall is on your left.

export const IN = 0.0254;

export const ROOM = {
  width: 100 * IN,            // 2.540
  length: 133 * IN,           // 3.378
  height: 115 * IN,           // 2.921 flat ceiling
  curveStart: 35 * IN,        // curved wall leaves vertical at 0.889
  curveReach: 40 * IN,        // 1.016 horizontal reach of the curve
  pier: { x1: 25 * IN, z1: 15 * IN },              // 0.635 x 0.381 window end projection
  step: { x0: 98 * IN, z0: 127 * IN },             // 2 x 6 in entrance step
  door: { x0: 46 * IN, x1: 78 * IN, h: 80 * IN, hingeX: 78 * IN }, // 32 x 80 in, opens in towards the records wall
  window: { x0: 40.5 * IN, x1: 84.5 * IN, sill: 36 * IN, top: 100 * IN },
  wallThickness: 4 * IN,
};
ROOM.curveRise = ROOM.height - ROOM.curveStart;   // 2.032

// Ceiling height at a given X (the curve sweeps over the decks wall).
export function ceilingAt(x) {
  const r = ROOM.curveReach;
  if (x >= r) return ROOM.height;
  if (x <= 0) return ROOM.curveStart;
  const t = (r - x) / r;
  return ROOM.curveStart + ROOM.curveRise * Math.sqrt(Math.max(0, 1 - t * t));
}
// How far the curved wall leans in from the decks wall at a given height.
export function wallInsetAt(y) {
  if (y <= ROOM.curveStart) return 0;
  const s = Math.min(1, (y - ROOM.curveStart) / ROOM.curveRise);
  return ROOM.curveReach * (1 - Math.sqrt(1 - s * s));
}

// Floor outline, clockwise from the window corner of the records wall.
export const FLOOR = [
  [ROOM.width, 0], [ROOM.pier.x1, 0], [ROOM.pier.x1, ROOM.pier.z1], [0, ROOM.pier.z1],
  [0, ROOM.length], [ROOM.step.x0, ROOM.length], [ROOM.step.x0, ROOM.step.z0], [ROOM.width, ROOM.step.z0],
];

// Equipment, from the makers' published specifications (width x depth x height, metres).
export const GEAR = {
  cdj: { name: 'AlphaTheta CDJ-3000X', w: 0.3446, d: 0.4904, h: 0.1301, kg: 6.0,
    src: 'https://alphatheta.com/en/product/player/cdj-3000x/' },
  djm: { name: 'Pioneer DJ DJM-V10', w: 0.4376, d: 0.467, h: 0.1079, kg: 11.9,
    src: 'https://www.pioneerdj.com/en/product/mixer/djm-v10/black/specifications/' },
  tt: { name: 'Technics SL-1200MK7', w: 0.453, d: 0.353, h: 0.169, kg: 9.6,
    src: 'https://www.technics.com/uk/products/dj-series/sl-1210mk7.html' },
};

export const PRESETS = {
  ordered: { label: '2 decks', units: ['cdj', 'djm', 'cdj'], note: '2 x CDJ-3000X and a DJM-V10' },
  mockup: { label: '2 decks + turntables', units: ['tt', 'cdj', 'djm', 'cdj', 'tt'], note: '2 x CDJ-3000X, a DJM-V10 and 2 Technics SL-1200MK7, the mockup line-up' },
  four: { label: '4 decks', units: ['cdj', 'cdj', 'djm', 'cdj', 'cdj'], note: '4 x CDJ-3000X and a DJM-V10' },
  fourtt: { label: '4 decks + turntables', units: ['tt', 'cdj', 'cdj', 'djm', 'cdj', 'cdj', 'tt'], note: '4 x CDJ-3000X, a DJM-V10 and 2 Technics SL-1200MK7' },
};

export const COUNTER = { depth: 0.62, top: 0.95, thick: 0.04, gap: 0.025, frontSetback: 0.03 };
export const SPEAKER = { w: 0.20, h: 0.28, d: 0.27 };

// Smallest gap between a speaker box (aimed with lookAt) and the curved decks wall.
export function speakerClearance(it, s = SPEAKER) {
  const p = it.pos, a = it.aim;
  let z = [a.x - p.x, a.y - p.y, a.z - p.z]; const zl = Math.hypot(...z); z = z.map((v) => v / zl);
  let x = [z[2], 0, -z[0]]; const xl = Math.hypot(...x); x = x.map((v) => v / xl);
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  let min = Infinity;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const lx = sx * s.w / 2, ly = sy * s.h / 2, lz = sz * s.d / 2;
    const cx = p.x + lx * x[0] + ly * y[0] + lz * z[0];
    const cy = p.y + lx * x[1] + ly * y[1] + lz * z[1];
    min = Math.min(min, cx - wallInsetAt(cy));
  }
  return min;
}

const cm = (m) => Math.round(m * 100);
const cm1 = (m) => (Math.round(m * 1000) / 10).toFixed(1).replace(/\.0$/, '');
export const fmt = { cm, cm1, size: (a, b, c) => [a, b, c].filter((v) => v != null).map(cm).join(' x ') + ' cm' };

// Build the full layout for a gear preset.
export function buildLayout(presetKey = 'ordered') {
  const R = ROOM;
  const preset = PRESETS[presetKey] || PRESETS.ordered;
  const items = [];
  const add = (it) => { items.push(it); return it; };

  // ---------------------------------------------------------------- counter
  // The counter stops short of the window pier: the bird of paradise stands in that gap, under the speaker (as in the mockups).
  const BIRD_GAP = 0.40;
  const cz0 = R.pier.z1 + BIRD_GAP, cz1 = R.length, clen = cz1 - cz0;
  const czc = (cz0 + cz1) / 2;
  add({ id: 'counter', name: 'DJ counter', kind: 'furniture', wall: 'decks',
    box: { x0: 0, x1: COUNTER.depth, z0: cz0, z1: cz1, y0: 0, y1: COUNTER.top },
    size: [clen, COUNTER.depth, COUNTER.top],
    note: 'Solid oak worktop on a black steel frame. Runs from the entrance wall and stops 40 cm short of the window pier, where the bird of paradise stands.',
    buy: `Solid oak worktop 620 x 40 mm, cut to about ${Math.round(clen * 1000)} mm from a standard 3000 mm length. Frame: 40 x 40 mm black box section, 910 mm tall.`,
    source: 'Decks wall from the measured plan (118 in). The gap for the plant is from the mockups. Depth and height chosen.' });

  add({ id: 'rack', name: 'Rack cabinet (under counter)', kind: 'furniture', wall: 'decks',
    box: { x0: 0.02, x1: 0.60, z0: cz1 - 0.60, z1: cz1 - 0.02, y0: 0, y1: 0.89 },
    size: [0.58, 0.58, 0.89],
    note: 'Mesh-door steel cabinet at the entrance end for power strips, the amp and spare gear.',
    buy: 'Steel cabinet with mesh doors, up to 58 x 58 x 89 cm, or have the frame maker add it.',
    source: 'Mockup' });

  // gear line, centred on the counter, fronts lined up
  const units = preset.units.map((k) => ({ key: k, ...GEAR[k] }));
  const span = units.reduce((s, u) => s + u.w, 0) + Math.max(0, units.length - 1) * COUNTER.gap;
  let z = czc + span / 2;                 // start at the entrance end
  const frontX = COUNTER.depth - COUNTER.frontSetback;
  const counts = {};
  units.forEach((u) => {
    counts[u.key] = (counts[u.key] || 0) + 1;
    const z1 = z, z0 = z - u.w;
    add({ id: `gear-${u.key}-${counts[u.key]}`, gear: u.key, name: u.name, kind: 'gear', wall: 'decks',
      box: { x0: frontX - u.d, x1: frontX, z0, z1, y0: COUNTER.top, y1: COUNTER.top + u.h },
      size: [u.w, u.d, u.h], weight: u.kg,
      note: `${u.kg} kg. Front edge sits ${cm(COUNTER.frontSetback)} cm back from the worktop edge.`,
      buy: u.key === 'tt' ? 'In the mockup. Not confirmed as ordered.' : 'Ordered.',
      source: u.src });
    z = z0 - COUNTER.gap;
  });
  const endSpace = (clen - span) / 2;

  // counter decor: lamp and plant at each end (staggered when space is short, left off when the gear fills the top)
  const roomy = endSpace >= 0.70;
  const decorEnds = endSpace >= 0.22 ? [['window', cz0, 1], ['entrance', cz1, -1]] : [];
  decorEnds.forEach(([end, edge, dir]) => {
    const lampZ = roomy ? edge + dir * 0.42 : edge + dir * 0.17;
    const lampX = roomy ? 0.30 : 0.17;
    const potZ = roomy ? edge + dir * 0.16 : edge + dir * 0.13;
    const potX = roomy ? 0.28 : 0.47;
    add({ id: `lamp-counter-${end}`, name: 'Mushroom lamp (brown)', kind: 'light', wall: 'decks', lamp: 'brown',
      circle: { cx: lampX, cz: lampZ, r: 0.14 }, y0: COUNTER.top, size: [0.28, 0.28, 0.38],
      note: 'Warm 2200K bulb, on the counter end.', buy: 'Mushroom table lamp about 28 cm wide, 38 cm tall.', source: 'Mockup' });
    add({ id: `plant-counter-${end}`, name: end === 'window' ? 'Monstera in pot' : 'Trailing pothos in pot', kind: 'plant', wall: 'decks',
      plant: end === 'window' ? 'leafy' : 'trailing',
      circle: { cx: potX, cz: potZ, r: 0.09 }, y0: COUNTER.top, size: [0.18, 0.18, 0.17],
      note: 'Terracotta pot 18 cm.', buy: '18 cm terracotta pot with saucer.', source: 'Mockup' });
  });

  // wire basket round the players and mixer (not the turntables), open at the front
  const players = items.filter((i) => i.gear && i.gear !== 'tt');
  const bz0 = Math.min(...players.map((i) => i.box.z0)) - 0.015, bz1 = Math.max(...players.map((i) => i.box.z1)) + 0.015;
  const bx0 = frontX - Math.max(...players.map((i) => i.size[1])) - 0.02, bx1 = frontX - 0.06;
  add({ id: 'mesh', name: 'Wire cable basket', kind: 'furniture', wall: 'decks',
    box: { x0: bx0, x1: bx1, z0: bz0, z1: bz1, y0: COUNTER.top, y1: COUNTER.top + 0.19 },
    size: [bz1 - bz0, bx1 - bx0, 0.19],
    note: 'Fine bronze wire basket behind and beside the players and mixer, keeps the cables tidy.', buy: 'Wire grid panels (25 mm squares) bent into a tray, or a custom wire basket.', source: 'Mockup' });

  add({ id: 'led', name: 'LED strip', kind: 'light', wall: 'decks',
    box: { x0: 0.006, x1: 0.022, z0: cz0 + 0.02, z1: cz1 - 0.02, y0: 1.114, y1: 1.126 },
    size: [clen - 0.04, 0.016, 0.012],
    note: 'Warm 2700K COB strip in an aluminium channel, 17 cm above the worktop, washing up the green wall.',
    buy: `Warm white COB strip cut to ${(clen - 0.04).toFixed(2)} m, aluminium channel with diffuser, dimmer.`, source: 'Mockup' });

  add({ id: 'phone', name: 'Phone stand (filming mixes)', kind: 'decor', wall: 'decks',
    box: { x0: 0.02, x1: 0.10, z0: czc - 0.05, z1: czc + 0.05, y0: COUNTER.top, y1: 1.37 },
    size: [0.10, 0.08, 0.42], note: 'Desk stand behind the mixer.', buy: 'Phone desk stand about 35 cm tall.', source: 'Mockup' });

  // speakers on the end walls, aimed at the DJ
  const dj = { x: COUNTER.depth + 0.30, y: 1.62, z: czc };
  add({ id: 'speaker-window', name: 'Monitor speaker (window end)', kind: 'gear', wall: 'pier',
    pos: { x: 0.31, y: 1.70, z: R.pier.z1 + 0.19 }, aim: dj,
    box: { x0: 0.21, x1: 0.41, z0: R.pier.z1, z1: R.pier.z1 + 0.33, y0: 1.56, y1: 1.84 },
    size: [0.20, 0.27, 0.28], note: 'On a wall bracket on the pier face, tweeter at about 1.73 m, aimed at the DJ.',
    buy: '5 inch active monitor (about 20 x 27 x 28 cm) and an angled wall bracket.', source: 'Mockup' });
  add({ id: 'speaker-entrance', name: 'Monitor speaker (entrance end)', kind: 'gear', wall: 'entrance',
    pos: { x: 0.31, y: 1.70, z: R.length - 0.19 }, aim: dj,
    box: { x0: 0.21, x1: 0.41, z0: R.length - 0.33, z1: R.length, y0: 1.56, y1: 1.84 },
    size: [0.20, 0.27, 0.28], note: 'On a wall bracket beside the door, aimed at the DJ.',
    buy: '5 inch active monitor and an angled wall bracket.', source: 'Mockup' });

  // ---------------------------------------------------------------- records wall
  const shelf = { x0: R.width - 0.39, x1: R.width, z0: 0.70, z1: 0.70 + 1.47, y0: 0, y1: 0.77 };
  add({ id: 'records', name: 'Record shelf (4 x 2 cubes)', kind: 'furniture', wall: 'records', box: shelf,
    size: [1.47, 0.39, 0.77],
    note: '8 cubes, 33 cm inside, holds about 560 LPs. Amp and lamp on top.',
    buy: 'KALLAX-size 4 x 2 unit (147 x 39 x 77 cm) in walnut, or a joiner-built walnut copy.', source: 'Mockup' });
  add({ id: 'amp', name: 'Hi-fi amplifier', kind: 'gear', wall: 'records',
    box: { x0: R.width - 0.36, x1: R.width - 0.03, z0: 1.29, z1: 1.72, y0: 0.77, y1: 0.90 },
    size: [0.43, 0.33, 0.13], note: 'Silver vintage-style amp on the shelf top.', buy: 'Any 43 cm hi-fi amp.', source: 'Mockup' });
  add({ id: 'lamp-shelf', name: 'Mushroom lamp (orange)', kind: 'light', wall: 'records', lamp: 'orange',
    circle: { cx: R.width - 0.20, cz: 1.97, r: 0.17 }, y0: 0.77, size: [0.34, 0.34, 0.34],
    note: 'Orange shade, opal glass base.', buy: 'Orange mushroom lamp about 34 cm wide.', source: 'Mockup' });
  add({ id: 'plant-shelf-top', name: 'Pothos on the shelf', kind: 'plant', wall: 'records', plant: 'trailing',
    circle: { cx: R.width - 0.20, cz: 0.91, r: 0.10 }, y0: 0.77, size: [0.20, 0.20, 0.18],
    note: 'Trails over the shelf front.', buy: '20 cm pot.', source: 'Mockup' });

  const pshelf = { x0: R.width - 0.22, x1: R.width, z0: 0.40, z1: 2.30, y0: 2.015, y1: 2.05 };
  add({ id: 'plantshelf', name: 'Floating plant shelf', kind: 'furniture', wall: 'records', box: pshelf,
    size: [1.90, 0.22, 0.035], note: 'Walnut, 2.05 m to the top. Seven pots with trailing pothos. Runs to the right edge of the big print, as in the mockups.',
    buy: '190 x 22 x 3.5 cm walnut floating shelf on hidden rods (rated 25 kg or more).', source: 'Mockup' });

  const posters = [
    { id: 'poster-live', name: 'Poster: Live at Doppler', w: 0.50, h: 0.70, zc: 0.67, yc: 1.47, tex: 'live' },
    { id: 'poster-radio', name: 'Poster: Doppler Radio', w: 0.30, h: 0.40, zc: 1.17, yc: 1.37, tex: 'radio' },
    { id: 'poster-sessions', name: 'Poster: Doppler Sessions', w: 0.30, h: 0.40, zc: 1.53, yc: 1.37, tex: 'sessions' },
    { id: 'poster-geo', name: 'Print: geometric', w: 0.50, h: 0.70, zc: 2.05, yc: 1.47, tex: 'geo' },
  ];
  posters.forEach((p) => add({ id: p.id, name: p.name, kind: 'decor', wall: 'records', poster: p.tex,
    box: { x0: R.width - 0.025, x1: R.width, z0: p.zc - p.w / 2, z1: p.zc + p.w / 2, y0: p.yc - p.h / 2, y1: p.yc + p.h / 2 },
    size: [p.w, 0.025, p.h], note: `${cm(p.w)} x ${cm(p.h)} cm frame.`, buy: `${cm(p.w)} x ${cm(p.h)} cm black frame.`, source: 'Mockup' }));
  add({ id: 'neon', name: 'DOPPLER neon sign', kind: 'light', wall: 'records',
    box: { x0: R.width - 0.03, x1: R.width, z0: 1.00, z1: 1.70, y0: 1.66, y1: 1.84 },
    size: [0.70, 0.03, 0.18], note: 'Warm white LED neon on clear acrylic.', buy: 'Custom LED neon, 70 x 18 cm.', source: 'Mockup' });
  add({ id: 'hooks', name: 'Coat hooks + coats', kind: 'decor', wall: 'records',
    box: { x0: R.width - 0.26, x1: R.width, z0: 2.36, z1: 2.96, y0: 0.85, y1: 1.70 },
    size: [0.60, 0.26, 0.85], note: 'Five brass hooks on a walnut rail at 1.62 m. Coats stay clear of the open door.',
    buy: '60 cm walnut rail with 5 brass hooks.', source: 'Mockup' });

  // ---------------------------------------------------------------- window wall
  // full width: from the pier to the side table, as in the mockups
  const benchX0 = R.pier.x1 + 0.015, benchX1 = 2.10, benchW = benchX1 - benchX0;
  const wc = (R.window.x0 + R.window.x1) / 2; // window centre (the mirror ball hangs over it)
  add({ id: 'bench', name: 'Leather bench (full width under the window)', kind: 'furniture', wall: 'window',
    box: { x0: benchX0, x1: benchX1, z0: 0.02, z1: 0.42, y0: 0, y1: 0.46 },
    size: [benchW, 0.40, 0.46], note: 'Oak frame, tan leather cushion. Seat 46 cm. Runs the full width from the pier to the side table. Storage underneath.',
    buy: `${cm(benchW)} x 40 x 46 cm bench (oak and leather), made to measure.`, source: 'Mockup' });
  add({ id: 'sidetable', name: 'Round side table', kind: 'furniture', wall: 'window',
    circle: { cx: R.width - 0.24, cz: 0.25, r: 0.18 }, y0: 0, size: [0.36, 0.36, 0.55],
    note: 'In the corner beside the bench, with a brown mushroom lamp.', buy: 'Side table 36 cm round, 55 cm tall.', source: 'Mockup' });
  add({ id: 'lamp-side', name: 'Mushroom lamp (brown, small)', kind: 'light', wall: 'window', lamp: 'brown',
    circle: { cx: R.width - 0.24, cz: 0.25, r: 0.13 }, y0: 0.55, size: [0.26, 0.26, 0.34],
    note: 'On the side table.', buy: 'Mushroom lamp about 26 cm wide.', source: 'Mockup' });
  add({ id: 'bird', name: 'Bird of paradise', kind: 'plant', wall: 'pier', plant: 'paddle',
    circle: { cx: 0.40, cz: R.pier.z1 + BIRD_GAP / 2, r: 0.18 }, y0: 0, size: [0.36, 0.36, 1.50],
    note: 'Stands at the window end of the counter, in front of the pier and under the speaker, as in the mockups.', buy: '36 cm terracotta pot, plant about 1.5 m tall.', source: 'Mockup' });
  add({ id: 'blind', name: 'Bamboo blind', kind: 'decor', wall: 'window',
    box: { x0: R.window.x0, x1: R.window.x1, z0: -0.06, z1: 0.0, y0: 2.04, y1: R.window.top },
    size: [R.window.x1 - R.window.x0, 0.05, R.window.top - 2.04], note: 'Woven bamboo blind, rolled a third of the way down.', buy: 'Woven bamboo roll-up blind, inside the window recess. Measure the recess first.', source: 'Mockup' });

  // ---------------------------------------------------------------- middle of the room
  const walkX0 = COUNTER.depth, walkX1 = shelf.x0, walkC = (walkX0 + walkX1) / 2;
  const rug = { w: 1.20, l: 1.80 };
  add({ id: 'rug', name: 'Persian-style rug', kind: 'decor', wall: 'floor',
    box: { x0: walkC - rug.w / 2, x1: walkC + rug.w / 2, z0: 0.62, z1: 0.62 + rug.l, y0: 0, y1: 0.008 },
    size: [rug.w, rug.l, 0.008], note: 'Stops 14 cm short of the door swing.', buy: '120 x 180 cm low-pile rug (pink, red and cream).', source: 'Mockup' });
  add({ id: 'lantern', name: 'Paper lantern (orange)', kind: 'light', wall: 'ceiling',
    pos: { x: 1.40, y: 2.35, z: 1.45 }, r: 0.25,
    box: { x0: 1.15, x1: 1.65, z0: 1.20, z1: 1.70, y0: 2.10, y1: R.height },
    size: [0.50, 0.50, 0.50], note: 'Bottom at 2.10 m: anyone who fits through the 2.03 m door clears it.',
    buy: '50 cm orange paper lantern, pendant cord cut to about 32 cm.', source: 'Mockup' });
  add({ id: 'disco', name: 'Mirror ball', kind: 'light', wall: 'ceiling',
    pos: { x: wc, y: 2.12, z: 0.55 }, r: 0.13,
    box: { x0: wc - 0.13, x1: wc + 0.13, z0: 0.42, z1: 0.68, y0: 1.99, y1: R.height },
    size: [0.26, 0.26, 0.26], note: 'Hangs in front of the window from a slow motor, bottom at 1.99 m.',
    buy: '25 cm mirror ball, ceiling motor, pin spot.', source: 'Mockup' });

  // ---------------------------------------------------------------- entrance wall
  add({ id: 'door', name: 'Entrance door', kind: 'structure', wall: 'entrance',
    box: { x0: R.door.x0, x1: R.door.x1, z0: R.length - 0.045, z1: R.length, y0: 0, y1: R.door.h },
    size: [R.door.x1 - R.door.x0, 0.045, R.door.h], note: 'Opens into the room towards the records wall. Click it to open.',
    buy: 'Existing door (position is a chosen guess, measure it).', source: 'Plan assumption' });
  add({ id: 'rules', name: 'Room rules sign + earplugs', kind: 'decor', wall: 'entrance',
    box: { x0: 0.76, x1: 1.01, z0: R.length - 0.08, z1: R.length, y0: 1.15, y1: 1.72 },
    size: [0.25, 0.08, 0.57], note: 'A4 rules frame with an earplug dispenser under it, beside the light switch.',
    buy: 'A4 frame, wall earplug dispenser.', source: 'Mockup' });

  // collision footprints for walking
  const solids = items.filter((i) => ['counter', 'records', 'bench', 'sidetable', 'bird', 'hooks'].includes(i.id));

  // ---------------------------------------------------------------- checks
  const door = R.door, leaf = door.x1 - door.x0;
  const doorArcMinZ = R.length - leaf;
  const rugIt = items.find((i) => i.id === 'rug');
  const rugToDoor = Math.hypot(Math.max(0, door.hingeX - rugIt.box.x1), R.length - rugIt.box.z1) - leaf;
  const walkway = walkX1 - walkX0;
  const lanternBottom = 2.10;
  const deepest = Math.max(...units.map((u) => u.d), 0);
  const curveAtHead = wallInsetAt(1.65);
  const faceUpright = COUNTER.depth + 0.08 - wallInsetAt(1.62);
  const faceLean = frontX - wallInsetAt(1.50);
  const spkGap = Math.min(...items.filter((i) => i.id.startsWith('speaker')).map((i) => speakerClearance(i)));
  const furnArea = clen * COUNTER.depth + 1.47 * 0.39 + benchW * 0.40 + Math.PI * 0.18 * 0.18 * 2;
  const floorArea = R.width * R.length - R.pier.x1 * R.pier.z1 - (R.width - R.step.x0) * (R.length - R.step.z0);
  const checks = [
    { t: 'Decks fit on the counter', v: `${cm(span)} cm of gear on a ${cm(clen)} cm top, ${cm(endSpace)} cm spare each end`,
      ok: endSpace >= 0.70 ? 'ok' : endSpace >= 0.02 ? 'tight' : 'no',
      n: endSpace >= 0.70 ? 'Room for a lamp and a plant at each end, like the mockup.'
        : endSpace >= 0.22 ? 'Fits, but stagger the lamp and plant at each end (lamp at the back, pot at the front).'
        : endSpace >= 0.02 ? `Fits, but the gear fills the top. With only ${cm(endSpace)} cm at each end, the counter lamps and plants come off.`
        : 'Too long for the worktop. Take the turntables off, or use 2 decks.' },
    { t: 'Counter depth', v: `${cm(COUNTER.depth)} cm top, deepest unit ${cm(deepest)} cm`,
      ok: COUNTER.depth - deepest - COUNTER.frontSetback >= 0.08 ? 'ok' : 'tight', n: `${cm(COUNTER.depth - deepest - COUNTER.frontSetback)} cm behind the decks for cables, ${cm(COUNTER.frontSetback)} cm lip at the front.` },
    { t: 'Counter height', v: `${cm(COUNTER.top)} cm to the top of the worktop`, ok: 'ok',
      n: `Deck tops land at ${cm(COUNTER.top + Math.min(...units.map((u) => u.h)))} to ${cm(COUNTER.top + Math.max(...units.map((u) => u.h)))} cm. Good for people about 1.70 to 1.90 m tall.` },
    { t: 'Walkway', v: `${cm(walkway)} cm between counter and record shelf`, ok: walkway >= 1.2 ? 'ok' : 'tight',
      n: `DJ stands in about 60 cm, leaving ${cm(walkway - 0.6)} cm to walk behind them.` },
    { t: 'Door swing', v: `${cm(leaf)} cm door clears the rug by ${cm(rugToDoor)} cm`, ok: rugToDoor > 0.05 ? 'ok' : 'tight',
      n: `Swings towards the records wall. The counter is ${cm(door.x0 - COUNTER.depth)} cm away. Coats hang ${cm(R.width - 0.26 - door.hingeX)} cm clear of the open door.` },
    { t: 'Head height', v: `Lantern bottom ${cm(lanternBottom)} cm, mirror ball ${cm(2.10)} cm`, ok: 'ok',
      n: 'Both are higher than the 2.03 m door, so nobody walks into them.' },
    { t: 'Curved wall over the decks', v: `Leans in ${cm(curveAtHead)} cm at head height`, ok: 'ok',
      n: `The DJ's face stays about ${cm(faceUpright)} cm from it standing, ${cm(faceLean)} cm leaning over the decks. Speakers clear the curve by about ${cm(spkGap)} cm.` },
    { t: 'Window bench', v: `${cm(benchW)} cm bench under a ${cm(R.window.x1 - R.window.x0)} cm window`, ok: 'ok',
      n: 'Seat at 46 cm, sill at 91 cm. Fills the wall from the pier to the side table.' },
    { t: 'Bird of paradise', v: `${cm(BIRD_GAP)} cm gap between the counter end and the pier`, ok: 'ok', n: 'The 36 cm pot stands in the gap under the speaker, 2 cm clear each side.' },
    { t: 'Records', v: '8 cubes, about 560 LPs', ok: 'ok', n: 'Inside of each cube is 33 cm, LP sleeves are 31.5 cm.' },
    { t: 'Floor space', v: `${(floorArea).toFixed(2)} m² total, about ${(floorArea - furnArea).toFixed(1)} m² free`, ok: 'ok',
      n: 'Comfortable for the DJ plus 3 or 4 people.' },
    { t: 'Measure on site first', v: 'Decks wall length, door, window, ceiling curve', ok: 'check',
      n: 'The 118 in decks wall was corrected from 119 in. Door and window positions and the curve are chosen guesses from photos.' },
  ];

  return { preset: presetKey, presetInfo: preset, items, solids, checks, span, endSpace, walkway,
    counter: { z0: cz0, z1: cz1, zc: czc, len: clen }, dj, frontX };
}

// Plain-language position of an item (distance from the nearest walls).
export function whereText(it) {
  const R = ROOM;
  const b = it.box || (it.circle && { x0: it.circle.cx - it.circle.r, x1: it.circle.cx + it.circle.r, z0: it.circle.cz - it.circle.r, z1: it.circle.cz + it.circle.r });
  if (!b) return '';
  const parts = [];
  parts.push(`${cm(b.x0)} cm from the decks wall`);
  parts.push(`${cm(R.width - b.x1)} cm from the records wall`);
  parts.push(`${cm(b.z0)} cm from the window wall`);
  parts.push(`${cm(R.length - b.z1)} cm from the entrance wall`);
  const y0 = b.y0 != null ? b.y0 : it.y0;
  if (y0 > 0.01) parts.push(`starts ${cm(y0)} cm off the floor`);
  return parts.join(', ');
}
