// Printable sizes sheet. Every number comes from room.js, the same source as the 3D room.
import { ROOM, FLOOR, GEAR, COUNTER, IN, buildLayout, wallInsetAt } from './room.js';

const R = ROOM, W = R.width, L = R.length, H = R.height, T = R.wallThickness;
const cm = (m) => Math.round(m * 100);
const inch = (m) => Math.round(m / IN);
const r1 = (v) => Math.round(v * 10) / 10;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lay = buildLayout('four');   // the 3D room's default line-up
const four = lay;
const full = buildLayout('fourtt');
const mock = buildLayout('mockup');
const ord = buildLayout('ordered');
const get = (l, id) => l.items.find((i) => i.id === id);
const SHORT = { cdj: 'CDJ-3000X', djm: 'DJM-V10', tt: 'SL-1200MK7' };
const MADE = '5 Dec 2026';

// ------------------------------------------------------------------ drawing helpers (units are cm)
const slash = (x, y) => `<line class="tick" x1="${r1(x - 2)}" y1="${r1(y + 2)}" x2="${r1(x + 2)}" y2="${r1(y - 2)}"/>`;
function dimH(x0, x1, y, text, { below = false, ext = null } = {}) {
  const ty = below ? y + 7.4 : y - 2.3;
  const e = ext == null ? '' : `<line class="ext" x1="${r1(x0)}" y1="${r1(ext)}" x2="${r1(x0)}" y2="${r1(y)}"/><line class="ext" x1="${r1(x1)}" y1="${r1(ext)}" x2="${r1(x1)}" y2="${r1(y)}"/>`;
  return `<g class="dim">${e}<line x1="${r1(x0)}" y1="${r1(y)}" x2="${r1(x1)}" y2="${r1(y)}"/>${slash(x0, y)}${slash(x1, y)}<text x="${r1((x0 + x1) / 2)}" y="${r1(ty)}">${esc(text)}</text></g>`;
}
function dimV(y0, y1, x, text, { right = false, ext = null } = {}) {
  const tx = right ? x + 7.4 : x - 2.3;
  const e = ext == null ? '' : `<line class="ext" x1="${r1(ext)}" y1="${r1(y0)}" x2="${r1(x)}" y2="${r1(y0)}"/><line class="ext" x1="${r1(ext)}" y1="${r1(y1)}" x2="${r1(x)}" y2="${r1(y1)}"/>`;
  return `<g class="dim">${e}<line x1="${r1(x)}" y1="${r1(y0)}" x2="${r1(x)}" y2="${r1(y1)}"/>${slash(x, y0)}${slash(x, y1)}<text transform="translate(${r1(tx)} ${r1((y0 + y1) / 2)}) rotate(-90)">${esc(text)}</text></g>`;
}
const chainH = (xs, y, texts, o) => xs.slice(1).map((x, i) => dimH(xs[i], x, y, texts[i], o)).join('');
const chainV = (ys, x, texts, o) => ys.slice(1).map((y, i) => dimV(ys[i], y, x, texts[i], o)).join('');
const txt = (x, y, s, cls = 'd-lbl', rot = 0, extra = '') => rot
  ? `<text class="${cls}" transform="translate(${r1(x)} ${r1(y)}) rotate(${rot})"${extra}>${esc(s)}</text>`
  : `<text class="${cls}" x="${r1(x)}" y="${r1(y)}"${extra}>${esc(s)}</text>`;
const svgOpen = (vb, scale, label) => {
  const [x, y, w, h] = vb;
  const size = scale ? ` style="width:${r1((w * 10) / scale)}mm;height:${r1((h * 10) / scale)}mm"` : ' style="width:100%;height:auto"';
  return `<svg class="${scale ? 'scaled' : ''}" viewBox="${r1(x)} ${r1(y)} ${r1(w)} ${r1(h)}"${size} role="img" aria-label="${esc(label)}">`;
};
const boxOf = (it) => it.box || (it.circle && {
  x0: it.circle.cx - it.circle.r, x1: it.circle.cx + it.circle.r, z0: it.circle.cz - it.circle.r, z1: it.circle.cz + it.circle.r,
  y0: it.y0 || 0, y1: (it.y0 || 0) + it.size[2] });

// ------------------------------------------------------------------ plan (looking down, window at the top, decks wall on the left)
function planSVG(l) {
  const X = (x) => r1(x * 100), Z = (z) => r1(z * 100);
  const vb = [-58, -60, W * 100 + 58 + 60, L * 100 + 60 + 40];
  const s = [];
  const rect = (b, cls, extra = '') => `<rect class="${cls}" x="${X(b.x0)}" y="${Z(b.z0)}" width="${X(b.x1 - b.x0)}" height="${Z(b.z1 - b.z0)}"${extra}/>`;
  const it = (id) => get(l, id);

  // shell
  s.push(`<rect class="d-wall" x="${X(-T)}" y="${Z(-T)}" width="${X(W + 2 * T)}" height="${Z(L + 2 * T)}"/>`);
  s.push(`<polygon class="d-floor" points="${FLOOR.map(([x, z]) => `${X(x)},${Z(z)}`).join(' ')}"/>`);
  s.push(rect({ x0: R.window.x0, x1: R.window.x1, z0: -T, z1: 0 }, 'd-glass'));
  s.push(`<line class="d-pane" x1="${X(R.window.x0)}" y1="${Z(-T / 2)}" x2="${X(R.window.x1)}" y2="${Z(-T / 2)}"/>`);
  const d = R.door, leaf = d.x1 - d.x0;
  s.push(`<rect class="d-floor" x="${X(d.x0)}" y="${r1(Z(L) - 0.4)}" width="${X(leaf)}" height="${r1(Z(T) + 0.4)}"/>`);
  s.push(`<path class="d-swing" d="M${X(d.x0)},${Z(L)} A${X(leaf)},${X(leaf)} 0 0 1 ${X(d.x1)},${Z(L - leaf)}"/>`);
  s.push(rect({ x0: d.x1 - 0.045, x1: d.x1, z0: L - leaf, z1: L }, 'd-leaf'));
  s.push(txt(X(R.pier.x1 / 2), Z(R.pier.z1 / 2) + 2, 'pier', 'd-walltext'));
  s.push(txt(X(-T / 2) + 1.8, Z(1.9), 'DECKS WALL', 'd-walltext', -90));
  s.push(txt(X(W + T / 2) - 1.8, Z(1.2), 'RECORDS WALL', 'd-walltext', 90));
  s.push(txt(X(R.pier.x1 / 2), Z(-T / 2) + 1.8, 'WINDOW WALL', 'd-walltext'));
  s.push(txt(X(d.x0 / 2), Z(L + T / 2) + 1.8, 'ENTRANCE WALL', 'd-walltext'));

  // rug, under everything else
  const rug = it('rug').box;
  s.push(rect(rug, 'd-rug'));
  s.push(rect({ x0: rug.x0 + 0.07, x1: rug.x1 - 0.07, z0: rug.z0 + 0.07, z1: rug.z1 - 0.07 }, 'd-rug-in'));
  s.push(txt(X((rug.x0 + rug.x1) / 2), Z(rug.z1 - 0.3), `Rug ${cm(it('rug').size[0])} x ${cm(it('rug').size[1])}`));

  // ceiling curve edge
  s.push(`<line class="d-curve" x1="${X(R.curveReach)}" y1="${Z(R.pier.z1)}" x2="${X(R.curveReach)}" y2="${Z(L)}"/>`);
  s.push(txt(X(R.curveReach) - 2, Z(L - 0.05), 'ceiling curves down', 'd-small', -90, ' text-anchor="start" style="text-anchor:start"'));

  // counter, rack, gear, mesh, decor
  const c = it('counter').box;
  s.push(rect(c, 'd-counter'));
  const rk = it('rack').box;
  s.push(rect(rk, 'd-dash'));
  s.push(txt(X(c.x1) + 4.5, Z((rk.z0 + rk.z1) / 2), 'rack under', 'd-small', -90));
  const ms = it('mesh').box;
  s.push(rect(ms, 'd-mesh'));
  const gear = l.items.filter((i) => i.gear);
  gear.forEach((g) => {
    const b = g.box, cx = X((b.x0 + b.x1) / 2), cz = Z((b.z0 + b.z1) / 2);
    s.push(rect(b, 'd-gear', ' rx="1.4"'));
    s.push(`<text class="d-gtext" x="${cx}" y="${r1(cz - 0.6)}" style="font-size:5.3px">${SHORT[g.gear]}</text>`);
    s.push(`<text class="d-gtext" x="${cx}" y="${r1(cz + 5.6)}" style="font-size:4.8px;font-weight:600">${cm(g.size[0])} x ${cm(g.size[1])}</text>`);
  });
  l.items.filter((i) => i.circle && i.wall === 'decks').forEach((i) => {
    s.push(`<circle class="${i.lamp ? 'd-lamp' : 'd-plant'}" cx="${X(i.circle.cx)}" cy="${Z(i.circle.cz)}" r="${X(i.circle.r)}"/>`);
  });
  const gz0 = Math.min(...gear.map((g) => g.box.z0)), gz1 = Math.max(...gear.map((g) => g.box.z1));
  const lampW = get(l, 'lamp-counter-window');
  if (lampW && gz0 - (lampW.circle.cz + lampW.circle.r) > 0.16) {
    const freeZ = (gz0 + lampW.circle.cz + lampW.circle.r) / 2;
    s.push(txt(X(c.x1 / 2), Z(freeZ) - 1, 'DJ counter'));
    s.push(txt(X(c.x1 / 2), Z(freeZ) + 6, `${cm(c.z1 - c.z0)} x ${cm(c.x1 - c.x0)}`, 'd-small'));
  } else { // no room at the top: label the counter along its front edge instead
    s.push(txt(X(c.x1) + 4.5, Z((gz0 + gz1) / 2), `DJ counter ${cm(c.z1 - c.z0)} x ${cm(c.x1 - c.x0)}`, 'd-small', -90));
  }

  // records wall
  const rs = it('records').box;
  s.push(rect(rs, 'd-walnut'));
  for (let k = 1; k < 4; k++) {
    const z = rs.z0 + 0.015 + k * 0.36;
    s.push(`<line class="d-walnut-line" x1="${X(rs.x0)}" y1="${Z(z)}" x2="${X(rs.x1)}" y2="${Z(z)}"/>`);
  }
  s.push(`<text class="d-gtext" transform="translate(${r1(X((rs.x0 + rs.x1) / 2) + 2)} ${Z((rs.z0 + rs.z1) / 2)}) rotate(-90)" style="font-size:5.6px">Record shelf ${cm(rs.z1 - rs.z0)} x ${cm(rs.x1 - rs.x0)}</text>`);
  const hk = it('hooks').box;
  s.push(rect(hk, 'd-coats'));
  s.push(txt(X((hk.x0 + hk.x1) / 2) + 2, Z((hk.z0 + hk.z1) / 2), 'Coat hooks', 'd-small', -90));

  // window wall
  const bn = it('bench').box;
  s.push(rect(bn, 'd-oak'));
  s.push(txt(X((bn.x0 + bn.x1) / 2), Z((bn.z0 + bn.z1) / 2) + 2.2, `Bench ${cm(bn.x1 - bn.x0)} x ${cm(bn.z1 - bn.z0)}`));
  const st = it('sidetable').circle;
  s.push(`<circle class="d-oak" cx="${X(st.cx)}" cy="${Z(st.cz)}" r="${X(st.r)}"/>`);
  s.push(txt(X(st.cx), Z(st.cz) - 0.8, 'side', 'd-small'), txt(X(st.cx), Z(st.cz) + 5, 'table', 'd-small'));
  const bd = it('bird').circle;
  s.push(`<circle class="d-plant" cx="${X(bd.cx)}" cy="${Z(bd.cz)}" r="${X(bd.r)}"/>`);
  s.push(txt(X(bd.cx), Z(bd.cz) - 0.8, 'bird of', 'd-small'), txt(X(bd.cx), Z(bd.cz) + 5, 'paradise', 'd-small'));

  // overhead
  const ln = it('lantern'), db = it('disco');
  s.push(`<circle class="d-dash" cx="${X(ln.pos.x)}" cy="${Z(ln.pos.z)}" r="${X(ln.r)}"/>`);
  s.push(txt(X(ln.pos.x), Z(ln.pos.z) - 0.8, 'lantern', 'd-small'), txt(X(ln.pos.x), Z(ln.pos.z) + 5, 'overhead', 'd-small'));
  s.push(`<circle class="d-dash" cx="${X(db.pos.x)}" cy="${Z(db.pos.z)}" r="${X(db.r)}"/>`);
  s.push(txt(X(db.pos.x + db.r) + 2, Z(db.pos.z) + 2, 'mirror ball', 'd-small', 0, ' style="text-anchor:start"'));

  // dimensions
  const wtop = -T * 100;
  s.push(chainH([0, R.pier.x1, R.window.x0, R.window.x1, W].map(X), wtop - 13,
    [`${cm(R.pier.x1)} pier`, `${cm(R.window.x0 - R.pier.x1)}`, `${cm(R.window.x1 - R.window.x0)} window`, `${cm(W - R.window.x1)}`]));
  s.push(dimH(0, X(W), wtop - 34, `${cm(W)} wide (${inch(W)} in)`, { ext: wtop - 2 }));
  const lx = -T * 100;
  s.push(chainV([0, R.pier.z1, c.z0, L].map(Z), lx - 13, [`${cm(R.pier.z1)}`, `${cm(c.z0 - R.pier.z1)} plant`, `${cm(L - c.z0)} counter`]));
  s.push(chainV([c.z0, gz0, gz1, L].map(Z), lx - 34, [`${cm(gz0 - c.z0)} spare`, `${cm(gz1 - gz0)} decks`, `${cm(L - gz1)} spare`]));
  const bot = Z(L) + T * 100;
  s.push(chainH([0, COUNTER.depth, d.x0, d.x1, W].map(X), bot + 12,
    [`${cm(COUNTER.depth)}`, `${cm(d.x0 - COUNTER.depth)}`, `${cm(leaf)} door`, `${cm(W - d.x1)}`], { below: true }));
  const rx = X(W) + T * 100;
  s.push(chainV([0, rs.z0, rs.z1, hk.z0, hk.z1, L].map(Z), rx + 13,
    [`${cm(rs.z0)}`, `${cm(rs.z1 - rs.z0)} shelf`, `${cm(hk.z0 - rs.z1)}`, `${cm(hk.z1 - hk.z0)} hooks`, `${cm(L - hk.z1)}`], { right: true }));
  s.push(dimV(0, Z(L), rx + 36, `${cm(L)} long (${inch(L)} in)`, { right: true, ext: rx + 2 }));
  const wz = Z((rug.z1 + (L - leaf)) / 2);
  s.push(dimH(X(COUNTER.depth), X(rs.x0), wz, `${cm(rs.x0 - COUNTER.depth)} walkway`, { below: true }));
  s.push(dimH(X(d.x1), X(hk.x0), Z(hk.z0 + 0.3), `${cm(hk.x0 - d.x1)}`));

  return `${svgOpen(vb, 25, 'Floor plan with sizes')}${s.join('')}</svg>`;
}

// ------------------------------------------------------------------ section (cut across the room at the DJ spot, looking at the window)
function sectionSVG(l) {
  const X = (x) => r1(x * 100), Y = (y) => r1((H - y) * 100);
  const vb = [-76, -38, W * 100 + 76 + 62, H * 100 + 38 + 36];
  const s = [];
  const rect = (x0, x1, y0, y1, cls, extra = '') => `<rect class="${cls}" x="${X(x0)}" y="${Y(y1)}" width="${X(x1 - x0)}" height="${r1((y1 - y0) * 100)}"${extra}/>`;

  // shell with the curved wall
  s.push(`<rect class="d-wall" x="${X(-T)}" y="${Y(H + T)}" width="${X(W + 2 * T)}" height="${r1((H + 2 * T) * 100)}"/>`);
  const pts = [[0, 0], [W, 0], [W, H]];
  for (let i = 0; i <= 32; i++) { const ph = (Math.PI / 2) * (1 - i / 32); pts.push([R.curveReach * (1 - Math.cos(ph)), R.curveStart + R.curveRise * Math.sin(ph)]); }
  s.push(`<polygon class="d-room" points="${pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')}"/>`);
  s.push(txt(X(-T / 2) + 1.8, Y(0.45), 'DECKS WALL', 'd-walltext', -90));
  s.push(txt(X(W + T / 2) - 1.8, Y(1.2), 'RECORDS WALL', 'd-walltext', 90));

  // far wall: window, mirror ball
  const win = R.window;
  s.push(rect(win.x0, win.x1, win.sill, win.top, 'd-ghost'));
  s.push(txt(X(win.x1) - 3, Y(win.sill) - 3, `window, sill ${cm(win.sill)}`, 'd-small', 0, ' style="text-anchor:end"'));
  const db = get(l, 'disco');
  s.push(`<line class="d-cord" x1="${X(db.pos.x)}" y1="${Y(H)}" x2="${X(db.pos.x)}" y2="${Y(db.pos.y + db.r)}"/>`);
  s.push(`<circle class="d-ghost" cx="${X(db.pos.x)}" cy="${Y(db.pos.y)}" r="${X(db.r)}"/>`);
  s.push(txt(X(db.pos.x + db.r) + 2, Y(db.pos.y) + 2, 'mirror ball', 'd-small', 0, ' style="text-anchor:start"'));

  // door height reference
  s.push(`<line class="d-curve" x1="${X(1.1)}" y1="${Y(R.door.h)}" x2="${X(W - 0.02)}" y2="${Y(R.door.h)}"/>`);
  s.push(txt(X(2.12), Y(R.door.h) - 2, `door top ${cm(R.door.h)}`, 'd-small', 0, ' style="text-anchor:end"'));

  // counter and frame
  const D = COUNTER.depth, fy = COUNTER.top - COUNTER.thick;
  s.push(rect(0.015, 0.055, 0, fy, 'd-steel'), rect(D - 0.055, D - 0.015, 0, fy, 'd-steel'));
  s.push(rect(0.015, D - 0.015, 0.10, 0.14, 'd-steel'), rect(0.06, D - 0.06, 0.14, 0.152, 'd-steel'));
  s.push(rect(0.015, D - 0.015, fy - 0.04, fy, 'd-steel'));
  s.push(rect(0, D, fy, COUNTER.top, 'd-oak'));
  // gear: the mixer at the cut, a player behind it
  const djm = l.items.find((i) => i.gear === 'djm'), cdj = l.items.find((i) => i.gear === 'cdj');
  s.push(rect(cdj.box.x0, cdj.box.x1, cdj.box.y0, cdj.box.y1, 'd-gear-ghost'));
  s.push(rect(djm.box.x0, djm.box.x1, djm.box.y0, djm.box.y1, 'd-gear'));
  s.push(`<text class="d-gtext" x="${X((djm.box.x0 + djm.box.x1) / 2)}" y="${r1(Y((djm.box.y0 + djm.box.y1) / 2) + 2)}" style="font-size:5.4px">DJM-V10</text>`);
  s.push(txt(X(cdj.box.x0) + 1, Y(cdj.box.y1) - 2, 'CDJ behind', 'd-small', 0, ' style="text-anchor:start"'));
  const ms = get(l, 'mesh').box;
  s.push(rect(ms.x0, ms.x1, ms.y0, ms.y1, 'd-mesh'));
  const led = get(l, 'led').box;
  s.push(`<circle cx="${X(led.x1)}" cy="${Y((led.y0 + led.y1) / 2)}" r="4" fill="#ffd28a" opacity="0.45"/>`);
  s.push(rect(led.x0, led.x1, led.y0, led.y1, 'd-led'));
  s.push(txt(X(0.07), Y(1.19), 'LED strip', 'd-small', 0, ' style="text-anchor:start"'));
  const py = 1.385;
  s.push(`<line class="d-cord" style="stroke-width:1.4" x1="${X(wallInsetAt(py))}" y1="${Y(py)}" x2="${X(0.27)}" y2="${Y(py)}"/>`);
  s.push(rect(0.255, 0.305, py - 0.01, py + 0.07, 'd-steel'));
  s.push(txt(X(0.07), Y(py) - 3, 'phone arm', 'd-small', 0, ' style="text-anchor:start"'));

  // a 180 cm person at the decks
  const fx = D + 0.08;
  s.push(`<path class="d-person" d="M${X(fx + 0.04)},${Y(0)} L${X(fx + 0.04)},${Y(0.93)} Q${X(fx + 0.02)},${Y(1.22)} ${X(fx + 0.04)},${Y(1.47)} Q${X(fx + 0.1)},${Y(1.53)} ${X(fx + 0.2)},${Y(1.52)} Q${X(fx + 0.27)},${Y(1.45)} ${X(fx + 0.25)},${Y(1.2)} L${X(fx + 0.22)},${Y(0)} Z"/>`);
  s.push(`<ellipse class="d-person" cx="${X(fx + 0.1)}" cy="${Y(0.02)}" rx="${X(0.13)}" ry="2"/>`);
  s.push(rect(fx + 0.07, fx + 0.15, 1.48, 1.63, 'd-person'));
  s.push(`<circle class="d-person" cx="${X(fx + 0.1)}" cy="${Y(1.70)}" r="${X(0.1)}"/>`);
  s.push(`<path class="d-arm" d="M${X(fx + 0.12)},${Y(1.43)} L${X(fx - 0.04)},${Y(1.18)} L${X(fx - 0.25)},${Y(1.08)}"/>`);
  s.push(txt(X(fx + 0.12), Y(0.6), '180 cm', 'd-small'));
  // curve and head clearance
  const faceY = 1.62;
  s.push(dimH(X(wallInsetAt(faceY)), X(fx), Y(faceY), `${cm(fx - wallInsetAt(faceY))} to the wall`));
  s.push(txt(X(0.17), Y(1.95), `wall leans in ${cm(wallInsetAt(1.65))} cm at head height`, 'd-small', 0, ' style="text-anchor:start"'));

  // records wall: shelf, lamp, posters, neon, plant shelf
  const rs = get(l, 'records').box;
  s.push(rect(rs.x0, rs.x1, 0, rs.y1, 'd-walnut'));
  [[0.04, 0.37], [0.40, 0.73]].forEach(([a, b]) => {
    s.push(rect(rs.x0 + 0.02, rs.x1 - 0.01, a, b, 'd-room'));
    s.push(rect(rs.x0 + 0.04, rs.x1 - 0.04, a, a + 0.315, 'd-poster'));
  });
  const lp = get(l, 'lamp-shelf');
  const lcx = lp.circle.cx, lr = lp.circle.r, ly = lp.y0;
  s.push(rect(lcx - 0.06, lcx + 0.06, ly, ly + 0.02, 'd-lamp'), rect(lcx - 0.015, lcx + 0.015, ly + 0.02, ly + 0.2, 'd-lamp'));
  s.push(`<path class="d-lantern" d="M${X(lcx - lr)},${Y(ly + 0.2)} Q${X(lcx - lr)},${Y(ly + lp.size[2])} ${X(lcx)},${Y(ly + lp.size[2])} Q${X(lcx + lr)},${Y(ly + lp.size[2])} ${X(lcx + lr)},${Y(ly + 0.2)} Z"/>`);
  s.push(rect(W - 0.025, W, 1.12, 1.82, 'd-poster'));
  s.push(rect(W - 0.05, W - 0.03, 1.66, 1.84, 'd-neon'));
  s.push(txt(X(W - 0.07), Y(1.4), 'posters', 'd-small', 0, ' style="text-anchor:end"'));
  s.push(txt(X(W - 0.07), Y(1.74), 'neon', 'd-small', 0, ' style="text-anchor:end"'));
  const ps = get(l, 'plantshelf').box;
  s.push(rect(ps.x0, ps.x1, ps.y0, ps.y1, 'd-walnut'));
  [ps.x0 + 0.06, ps.x0 + 0.15].forEach((px, k) => {
    s.push(`<path class="d-lamp" d="M${X(px - 0.045)},${Y(ps.y1 + 0.12)} L${X(px + 0.045)},${Y(ps.y1 + 0.12)} L${X(px + 0.035)},${Y(ps.y1)} L${X(px - 0.035)},${Y(ps.y1)} Z"/>`);
  });

  // lantern
  const ln = get(l, 'lantern');
  s.push(`<line class="d-cord" x1="${X(ln.pos.x)}" y1="${Y(H)}" x2="${X(ln.pos.x)}" y2="${Y(ln.pos.y + ln.r)}"/>`);
  s.push(`<circle class="d-lantern" cx="${X(ln.pos.x)}" cy="${Y(ln.pos.y)}" r="${X(ln.r)}"/>`);
  s.push(txt(X(ln.pos.x), Y(ln.pos.y) + 2, 'lantern', 'd-small'));
  s.push(dimV(Y(0), Y(ln.pos.y - ln.r), X(ln.pos.x), `${cm(ln.pos.y - ln.r)} to the lantern`));

  // dimensions
  const left = X(-T);
  s.push(chainV([0, R.curveStart, H].map(Y), left - 12, [`${cm(R.curveStart)} straight`, `${cm(R.curveRise)} curve`]));
  s.push(dimV(Y(0), Y(COUNTER.top), left - 32, `${cm(COUNTER.top)} worktop`, { ext: left - 2 }));
  s.push(dimV(Y(0), Y(H), left - 52, `${cm(H)} ceiling (${inch(H)} in)`, { ext: left - 2 }));
  const top = Y(H + T);
  s.push(chainH([0, R.curveReach, W].map(X), top - 12, [`${cm(R.curveReach)} curve`, `${cm(W - R.curveReach)} flat ceiling`]));
  const bot = Y(-T);
  s.push(chainH([0, D, rs.x0, W].map(X), bot + 12, [`${cm(D)}`, `${cm(rs.x0 - D)} walkway`, `${cm(W - rs.x0)}`], { below: true }));
  const right = X(W + T);
  s.push(dimV(Y(0), Y(rs.y1), right + 12, `${cm(rs.y1)} shelf`, { right: true, ext: right + 2 }));
  s.push(dimV(Y(0), Y(ps.y1), right + 32, `${cm(ps.y1)} plant shelf`, { right: true, ext: right + 2 }));

  return `${svgOpen(vb, 25, 'Cross section through the room at the DJ spot')}${s.join('')}</svg>`;
}

// ------------------------------------------------------------------ counter strip (top view of the worktop)
function stripSVG(l) {
  const c = l.counter, D = COUNTER.depth;
  const Zs = (z) => r1((z - c.z0) * 100), Xs = (x) => r1(x * 100);
  const vb = [-14, -24, c.len * 100 + 28, D * 100 + 24 + 26];
  const s = [];
  s.push(`<rect class="d-wall" x="-6" y="-6" width="${r1(c.len * 100 + 12)}" height="6"/>`);
  s.push(`<rect class="d-counter" x="0" y="0" width="${r1(c.len * 100)}" height="${Xs(D)}"/>`);
  s.push(`<text class="d-walltext" x="${r1(c.len * 50)}" y="-1.6">WALL</text>`);
  const gear = l.items.filter((i) => i.gear);
  gear.forEach((g) => {
    const b = g.box, cx = r1((Zs(b.z0) + Zs(b.z1)) / 2), cy = r1((Xs(b.x0) + Xs(b.x1)) / 2);
    s.push(`<rect class="d-gear" x="${Zs(b.z0)}" y="${Xs(b.x0)}" width="${r1(Zs(b.z1) - Zs(b.z0))}" height="${r1(Xs(b.x1) - Xs(b.x0))}" rx="1.4"/>`);
    s.push(`<text class="d-gtext" x="${cx}" y="${r1(cy - 0.5)}" style="font-size:5.2px">${SHORT[g.gear]}</text>`);
    s.push(`<text class="d-gtext" x="${cx}" y="${r1(cy + 5.6)}" style="font-size:4.6px;font-weight:600">${cm(g.size[0])} x ${cm(g.size[1])}</text>`);
  });
  l.items.filter((i) => i.circle && i.wall === 'decks').forEach((i) => {
    s.push(`<circle class="${i.lamp ? 'd-lamp' : 'd-plant'}" cx="${Zs(i.circle.cz)}" cy="${Xs(i.circle.cx)}" r="${Xs(i.circle.r)}"/>`);
  });
  const gz0 = Math.min(...gear.map((g) => g.box.z0)), gz1 = Math.max(...gear.map((g) => g.box.z1));
  s.push(dimH(0, r1(c.len * 100), -13, `${cm(c.len)} counter`));
  const xs = [c.z0, gz0, gz1, c.z1].map(Zs);
  s.push(chainH(xs, Xs(D) + 9, [`${cm(gz0 - c.z0)} spare`, `${cm(gz1 - gz0)} of gear`, `${cm(c.z1 - gz1)} spare`], { below: true }));
  return `${svgOpen(vb, 0, 'Counter top view')}${s.join('')}</svg>`;
}

// ------------------------------------------------------------------ tables
const WORD = { ok: 'Fits', tight: 'Tight', check: 'Measure', no: 'Does not fit' };
function checksTable(l) {
  return `<table class="checks"><thead><tr><th style="width:84px">Result</th><th>Check</th></tr></thead><tbody>${
    l.checks.map((c) => `<tr><td><span class="tag ${c.ok}">${WORD[c.ok]}</span></td><td><b>${esc(c.t)}</b><span class="v">${esc(c.v)}</span>${esc(c.n)}</td></tr>`).join('')
  }</tbody></table>`;
}

function roomTable() {
  const d = R.door, w = R.window;
  const area = W * L - R.pier.x1 * R.pier.z1 - (W - R.step.x0) * (L - R.step.z0);
  const meas = '<span class="tag meas">Measured</span>', guess = '<span class="tag guess">Guess, measure</span>';
  const rows = [
    ['Floor', `${cm(W)} x ${cm(L)} cm (${inch(W)} x ${inch(L)} in), ${area.toFixed(2)} m² of floor`, meas],
    ['Ceiling', `Flat at ${cm(H)} cm (${inch(H)} in)`, meas],
    ['Decks wall', `${cm(L - R.pier.z1)} cm (${inch(L - R.pier.z1)} in, corrected from 119 in)`, meas],
    ['Records wall', `${cm(R.step.z0)} cm (${inch(R.step.z0)} in) up to the step`, meas],
    ['Entrance wall', `${cm(R.step.x0)} cm (${inch(R.step.x0)} in), plus a ${cm(W - R.step.x0)} x ${cm(L - R.step.z0)} cm step in the corner`, meas],
    ['Window end pier', `${cm(R.pier.x1)} x ${cm(R.pier.z1)} cm (${inch(R.pier.x1)} x ${inch(R.pier.z1)} in), in the decks wall corner`, meas],
    ['Curved wall', `Straight up to ${cm(R.curveStart)} cm, then curves in to meet the ceiling ${cm(R.curveReach)} cm into the room`, guess],
    ['Window', `${cm(w.x1 - w.x0)} cm wide, sill ${cm(w.sill)} cm, top ${cm(w.top)} cm. ${cm(w.x0 - R.pier.x1)} cm from the pier, ${cm(W - w.x1)} cm from the records wall`, guess],
    ['Door', `${cm(d.x1 - d.x0)} x ${cm(d.h)} cm, ${cm(d.x0)} cm from the decks wall. Hinged on the records side, opens into the room`, guess],
    ['Walls', `Drawn ${cm(T)} cm thick`, '<span class="tag meas">Drawing only</span>'],
  ];
  return `<table class="room"><tbody>${rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td style="text-align:right">${r[2]}</td></tr>`).join('')}</tbody></table>`;
}

const GROUPS = [
  ['Decks wall', (i) => i.wall === 'decks' || i.wall === 'pier'],
  ['Records wall', (i) => i.wall === 'records'],
  ['Window wall', (i) => i.wall === 'window'],
  ['Floor and ceiling', (i) => i.wall === 'floor' || i.wall === 'ceiling'],
  ['Entrance wall', (i) => i.wall === 'entrance'],
];
function srcCell(it) {
  const s = it.source || '';
  if (s.startsWith('http')) return `<a href="${esc(s)}" target="_blank" rel="noopener">maker spec</a>`;
  if (/measured/i.test(s)) return 'measured';
  if (/assumption/i.test(s)) return 'guess';
  return 'mockup';
}
const gap = (m) => Math.max(0, cm(m));
function itemsTable(l) {
  let n = 0;
  const rows = [];
  for (const [title, test] of GROUPS) {
    const list = l.items.filter(test);
    if (!list.length) continue;
    rows.push(`<tr class="group"><td colspan="9">${title}</td></tr>`);
    for (const it of list) {
      n += 1;
      const b = boxOf(it);
      const [a, d, h] = it.size.map(cm);
      const buy = [it.weight ? `${it.weight} kg.` : '', it.buy || ''].filter(Boolean).join(' ');
      rows.push(`<tr><td class="num">${n}</td><td class="name"><b>${esc(it.name)}</b><span class="buy">${esc(buy)}</span></td>
        <td class="size">${a} x ${d} x ${h}</td><td class="num">${gap(b.x0)}</td><td class="num">${gap(W - b.x1)}</td><td class="num">${gap(b.z0)}</td><td class="num">${gap(L - b.z1)}</td>
        <td class="num">${cm(b.y0 ?? it.y0 ?? 0)} to ${cm(b.y1 ?? 0)}</td><td class="src">${srcCell(it)}</td></tr>`);
    }
  }
  return `<table class="items"><colgroup><col style="width:3.5%"><col style="width:35%"><col style="width:12.5%"><col style="width:7.5%"><col style="width:7.5%"><col style="width:7.5%"><col style="width:7.5%"><col style="width:9.5%"><col class="src" style="width:9.5%"></colgroup><thead><tr><th class="num">#</th><th>Item and what to buy</th><th>Size W x D x H</th>
    <th class="num gap">Decks<br>wall</th><th class="num gap">Records<br>wall</th><th class="num gap">Window<br>wall</th><th class="num gap">Entrance<br>wall</th><th class="num">Height</th><th class="src">Source</th></tr></thead>
    <tbody>${rows.join('')}</tbody></table>`;
}

// ------------------------------------------------------------------ page
function page() {
  const o = lay;
  const tt = GEAR.tt;
  const counts = o.checks.reduce((a, c) => { a[c.ok] = (a[c.ok] || 0) + 1; return a; }, {});
  return `
  <h1>DJ rehearsal room: sizes and fit</h1>
  <p class="sub">Doppler, Leicester. ${MADE}. All sizes in cm, width x depth x height. Same numbers as the 3D room.</p>

  <section id="verdict" class="verdict">
    <p class="big">4 decks fit. 4 decks plus turntables do not.</p>
    <ul>
      <li>Counter: ${cm(o.counter.len)} cm. It stops ${cm(o.counter.z0 - R.pier.z1)} cm short of the window pier, so the bird of paradise stands there, as in the mockups.</li>
      <li>4 x CDJ-3000X and a DJM-V10 (the 3D room default): ${cm(four.span)} cm of gear, ${cm(four.endSpace)} cm spare each end.</li>
      <li>Adding the 2 Technics SL-1200MK7 needs ${cm(full.span)} cm, ${cm(full.span - full.counter.len)} cm too long. Turntables only fit with 2 decks.</li>
      <li>2 CDJs and the mixer: ${cm(ord.span)} cm of gear, or ${cm(mock.span)} cm with the 2 turntables (the mockup line-up).</li>
      <li>${cm(o.walkway)} cm walkway. ${counts.ok} of ${o.checks.length} checks pass. Measure the decks wall, door, window and ceiling curve before buying.</li>
    </ul>
  </section>

  <h2 id="plan">Plan</h2>
  <figure>${planSVG(o)}
    <div class="key"><span><i style="background:#d9622b"></i>DJ gear</span><span><i style="background:#dcc09a"></i>oak</span><span><i style="background:#8c5d3c"></i>walnut</span><span><i style="background:#a7cc93"></i>plants</span><span><i style="background:#b07a4f"></i>lamps</span><span><i style="border:1px dashed #6d655d"></i>overhead or under the counter</span></div>
    <figcaption>Looking down, window at the top. Scale 1:25 when printed on A4 at 100%.</figcaption>
  </figure>

  <h2 id="section" class="page-break">Section through the DJ spot</h2>
  <figure>${sectionSVG(o)}
    <figcaption>Cut across the room at the mixer, looking at the window. The curved wall only leans in above ${cm(R.curveStart)} cm, so the worktop meets it flush. Scale 1:25 on A4.</figcaption>
  </figure>

  <h2 id="decks">Decks on the counter</h2>
  <h3>4 x CDJ-3000X and a DJM-V10 (the 3D room default)</h3>
  <figure>${stripSVG(four)}<figcaption>Top view. Window end on the left, wall at the top.</figcaption></figure>
  <h3>2 x CDJ-3000X, a DJM-V10 and 2 Technics SL-1200MK7 (the mockup line-up)</h3>
  <figure>${stripSVG(mock)}<figcaption>Top view. Window end on the left, wall at the top.</figcaption></figure>
  <h3>2 x CDJ-3000X and a DJM-V10</h3>
  <figure>${stripSVG(ord)}<figcaption>Top view. Window end on the left, wall at the top.</figcaption></figure>
  <p class="note">Units sit ${(COUNTER.gap * 100).toFixed(1)} cm apart with their fronts ${cm(COUNTER.frontSetback)} cm back from the edge. Each turntable is ${cm(tt.w)} x ${cm(tt.d)} x ${cm(tt.h)} cm and ${tt.kg} kg.</p>

  <h2 id="checks">Fit checks</h2>
  ${checksTable(o)}
  <p class="note">Checks are for 4 decks, the 3D room default. Only the first check changes with other gear: 2 decks with turntables, ${esc(mock.checks[0].v)} (${WORD[mock.checks[0].ok].toLowerCase()}); 2 decks, ${esc(ord.checks[0].v)} (${WORD[ord.checks[0].ok].toLowerCase()}); 4 decks with turntables, ${esc(full.checks[0].v)} (${WORD[full.checks[0].ok].toLowerCase()}).</p>

  <h2 id="room">The room</h2>
  ${roomTable()}

  <h2 id="items">Every item</h2>
  <p class="note" style="margin-top:0">Gaps in cm from each wall to the nearest edge of the item, height from the floor. Gaps to the decks wall are at floor level: above ${cm(R.curveStart)} cm the wall curves in (${cm(wallInsetAt(1.65))} cm at 165 cm, ${cm(wallInsetAt(1.85))} cm at 185 cm).</p>
  ${itemsTable(o)}

  <h2 id="sources">Sources</h2>
  <ul class="src">
    <li>Room sizes: the measured plan in <b>Rehearsal room 3D views and dimensions</b> (working plan, 28 Oct 2026) and the <b>DJ room model guide</b>. Door, window and ceiling curve are marked there as chosen starting guesses.</li>
    <li>CDJ-3000X: <a href="${GEAR.cdj.src}" target="_blank" rel="noopener">AlphaTheta spec page</a>, 344.6 x 490.4 x 130.1 mm, ${GEAR.cdj.kg} kg.</li>
    <li>DJM-V10: <a href="${GEAR.djm.src}" target="_blank" rel="noopener">Pioneer DJ spec page</a>, 437.6 x 467 x 107.9 mm, ${GEAR.djm.kg} kg.</li>
    <li>SL-1200MK7: <a href="${GEAR.tt.src}" target="_blank" rel="noopener">Technics spec page</a>, 453 x 353 x 169 mm, ${GEAR.tt.kg} kg.</li>
    <li>The order: Nico's WhatsApp, 23 Nov 2026 ("V10 and 3000x", for the rehearsal room). The number of CDJs is not stated. The 3D room shows 4 decks by default (chosen 5 Dec 2026). Since the counter was shortened for the plant (also 5 Dec 2026), turntables only fit with 2 decks.</li>
    <li>Look and furniture: the 10 WhatsApp mockups, 5 Dec 2026. Furniture sizes are chosen to match them.</li>
  </ul>
  <p class="foot">Made ${MADE} from the same file as the 3D room, so the two always agree.</p>`;
}

document.getElementById('sheet').innerHTML = page();
document.title = 'DJ rehearsal room sizes';
