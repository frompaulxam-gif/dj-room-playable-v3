import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROOM, FLOOR, ceilingAt, wallInsetAt, COUNTER } from './room.js';
import { addDisco } from './assets.js';

const R = ROOM, T = ROOM.wallThickness, H = ROOM.height, CR = ROOM.curveReach;
const PI = Math.PI;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ------------------------------------------------------------------ helpers
function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

// Planar UVs in metres, so tiling textures keep real scale. grain = axis the texture's v runs along.
function metricUV(geo, grain = 'y', off = [0, 0]) {
  const p = geo.attributes.position, n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  const c = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < p.count; i++) {
    c.x = p.getX(i); c.y = p.getY(i); c.z = p.getZ(i);
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const na = ay >= ax && ay >= az ? 'y' : ax >= az ? 'x' : 'z';
    const plane = ['x', 'y', 'z'].filter((k) => k !== na);
    const va = plane.includes(grain) ? grain : plane[1];
    const ua = plane.find((k) => k !== va);
    uv[i * 2] = c[ua] + off[0];
    uv[i * 2 + 1] = c[va] + off[1];
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

function mesh(geo, mat, o = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = o.cast !== false;
  m.receiveShadow = o.receive !== false;
  return m;
}
const B = (x0, x1, y0, y1, z0, z1) => ({ x0, x1, y0, y1, z0, z1 });
function boxB(b, mat, o = {}) {
  const w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0;
  const g = o.round ? new RoundedBoxGeometry(w, h, d, 2, o.round) : new THREE.BoxGeometry(w, h, d);
  if (o.uv !== false && !Array.isArray(mat)) metricUV(g, o.grain || 'y', [b.x0 * 0.73 + b.z0 * 0.31, b.y0 * 0.57]);
  const m = mesh(g, mat, o);
  m.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
  return m;
}
function rod(p0, p1, r, mat, segs = 8, o = {}) {
  const a = p0.isVector3 ? p0 : V3(...p0), b = p1.isVector3 ? p1 : V3(...p1);
  const len = Math.max(1e-4, a.distanceTo(b));
  const m = mesh(new THREE.CylinderGeometry(r, r, len, segs, 1, false), mat, o);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(V3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}
function cyl(rt, rb, h, mat, segs = 24, o = {}) {
  return mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat, o);
}
// A plane facing +x, -x, +z or -z.
function wallPlane(w, h, mat, facing, o = {}) {
  const g = new THREE.PlaneGeometry(w, h);
  if (o.uvScale) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * o.uvScale[0], uv.getY(i) * o.uvScale[1]); }
  const m = mesh(g, mat, o);
  m.rotation.y = { '+z': 0, '-z': PI, '+x': PI / 2, '-x': -PI / 2 }[facing];
  return m;
}
function orientRect(light, emit, widthDir) {
  const z = emit.clone().normalize().negate();
  const x = widthDir.clone().sub(z.clone().multiplyScalar(widthDir.dot(z))).normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  light.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
function addLight(ctx, light, role, base) {
  light.userData.role = role;
  light.userData.base = base;
  ctx.lights.push(light);
  return light;
}

function socketTexture() {
  const c = document.createElement('canvas'); c.width = 292; c.height = 172;
  const g = c.getContext('2d');
  g.fillStyle = '#151515'; g.fillRect(0, 0, 292, 172);
  g.fillStyle = '#2b2b2b'; g.fillRect(6, 6, 280, 160);
  for (const x0 of [24, 160]) {
    g.fillStyle = '#060606';
    g.fillRect(x0 + 40, 40, 14, 34); g.fillRect(x0 + 12, 100, 32, 14); g.fillRect(x0 + 66, 100, 32, 14);
    g.fillStyle = '#3a3a3a'; g.fillRect(x0 + 10, 140, 26, 16);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function extraMaterials(M) {
  const std = (o) => addDisco(new THREE.MeshStandardMaterial(o));
  { // warm wash band the LED strip throws on the wall just above it
    const c = document.createElement('canvas'); c.width = 4; c.height = 128;
    const x = c.getContext('2d'), img = x.createImageData(4, 128);
    for (let j = 0; j < 128; j++) {
      const t = j / 127, v = Math.round(255 * Math.pow(1 - t, 2.2) * (0.35 + 0.65 * Math.exp(-t * 5)));
      for (let i = 0; i < 4; i++) { const k = (j * 4 + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255; }
    }
    x.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false;
    M.ledWash = new THREE.MeshBasicMaterial({ map: t, color: '#ff9440', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    M.ledWash.userData.base = new THREE.Color('#ff9440');
  }
  M.cut = std({ color: '#2b2927', roughness: 0.95 });
  M.btnGreen = std({ color: '#0a3', emissive: '#22ff66', emissiveIntensity: 0.8, roughness: 0.4 });
  M.btnOrange = std({ color: '#f80', emissive: '#ff8a1a', emissiveIntensity: 0.8, roughness: 0.4 });
  M.btnRed = std({ color: '#a11', emissive: '#ff2222', emissiveIntensity: 0.6, roughness: 0.4 });
  M.rackGlow = std({ color: '#140a04', emissive: '#ff6a1a', emissiveIntensity: 0.6, roughness: 0.8 });
  M.socket = std({ map: socketTexture(), roughness: 0.35 });
  M.smoke = std({ color: '#f4f2ee', roughness: 0.6 });
  M.rugSide = std({ color: '#8d4c3f', roughness: 1 });
  M.flightCase = std({ color: '#161616', roughness: 0.45, metalness: 0.3 });
  M.boxBlack = std({ color: '#1d1d1d', roughness: 0.7 });
  M.beam = new THREE.MeshBasicMaterial({ color: '#fff1da', transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  M.corridorWall = std({ color: '#3b3632', roughness: 0.9, side: THREE.BackSide });
  M.vinylStack.color.set('#b9ab98');
  M.terracotta.map.repeat.set(2, 1);
  M.posterBack = std({ color: '#0d0d0d', roughness: 0.5 });
}

// ------------------------------------------------------------------ shell
function wallFromShape(pts, holes, mats) {
  const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
  for (const h of holes || []) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false, curveSegments: 2, steps: 1 });
  return mesh(geo, mats);
}
function curvePts(xa, xb, n = 24) {
  const pa = Math.acos(THREE.MathUtils.clamp(1 - xa / CR, -1, 1));
  const pb = Math.acos(THREE.MathUtils.clamp(1 - xb / CR, -1, 1));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const p = pa + ((pb - pa) * i) / n;
    out.push([CR * (1 - Math.cos(p)), R.curveStart + R.curveRise * Math.sin(p)]);
  }
  return out;
}
// The curved part of the decks wall, faces into the room.
function curveSurface(z0, z1, xFrom, segs = 40) {
  const p0 = Math.acos(THREE.MathUtils.clamp(1 - xFrom / CR, -1, 1));
  const pos = [], nor = [], uv = [], idx = [];
  let s = 0, prev = null;
  for (let i = 0; i <= segs; i++) {
    const p = p0 + ((PI / 2 - p0) * i) / segs;
    const x = CR * (1 - Math.cos(p)), y = R.curveStart + R.curveRise * Math.sin(p);
    if (prev) s += Math.hypot(x - prev[0], y - prev[1]);
    prev = [x, y];
    const n = V3(R.curveRise * Math.cos(p), -CR * Math.sin(p), 0).normalize();
    for (const z of [z0, z1]) { pos.push(x, y, z); nor.push(n.x, n.y, n.z); uv.push(z, s + 0.889); }
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
    idx.push(a, c, b, c, d, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export function buildShell(M) {
  const root = new THREE.Group(); root.name = 'shell';
  const walls = [];
  const pickables = [];
  const addWall = (name, p, n, ...objs) => {
    const g = new THREE.Group(); g.name = 'wall-' + name;
    objs.forEach((o) => g.add(o));
    root.add(g);
    walls.push({ name, group: g, p, n });
    return g;
  };
  const hp = ceilingAt(R.pier.x1);
  const W = R.width, L = R.length;

  // floor slab
  {
    const shape = new THREE.Shape(FLOOR.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false });
    const m = mesh(geo, [M.floor, M.cut], { cast: false });
    m.rotation.x = -PI / 2; m.position.y = -0.1;
    m.name = 'floor';
    root.add(m);
  }

  // window wall (z = 0, faces +z)
  const win = R.window;
  const winHole = [[win.x0, win.sill], [win.x1, win.sill], [win.x1, win.top], [win.x0, win.top]];
  const ww = wallFromShape([[R.pier.x1, 0], [W + T, 0], [W + T, H], [CR, H], ...curvePts(CR, R.pier.x1).slice(1)], [winHole], [M.cream, M.cut]);
  ww.position.z = -T;
  const windowParts = buildWindow(M);
  addWall('window', V3(1.6, 1, 0), V3(0, 0, 1), ww, windowParts,
    boxB(B(R.pier.x1, win.x0, 0, 0.09, 0, 0.012), M.skirting), boxB(B(win.x1, W, 0, 0.09, 0, 0.012), M.skirting),
    boxB(B(win.x0, win.x1, 0, 0.09, 0, 0.012), M.skirting));

  // entrance wall (z = L, faces -z), door opening
  const d = R.door;
  const ewPts = [[T, 0], [-d.x0, 0], [-d.x0, d.h], [-d.x1, d.h], [-d.x1, 0], [-R.step.x0, 0], [-R.step.x0, H], [-CR, H],
    ...curvePts(CR, 0).slice(1).map(([x, y]) => [-x, y]), [T, R.curveStart]];
  const ew = wallFromShape(ewPts, [], [M.cream, M.cut]);
  ew.rotation.y = PI; ew.position.z = L + T;
  const door = buildDoor(M);
  pickables.push(...door.meshes);
  addWall('entrance', V3(1, 1, L), V3(0, 0, -1), ew, door.group,
    boxB(B(0, d.x0 - 0.07, 0, 0.09, L - 0.012, L), M.skirting), boxB(B(d.x1 + 0.07, R.step.x0, 0, 0.09, L - 0.012, L), M.skirting),
    switchPlate(M, 2.10, 1.05, L - 0.006, '-z'));

  // records wall (x = W, faces -x)
  const rw = wallFromShape([[-T, 0], [R.step.z0, 0], [R.step.z0, H], [-T, H]], [], [M.cream, M.cut]);
  rw.rotation.y = -PI / 2; rw.position.x = W + T;
  addWall('records', V3(W, 1, 1.6), V3(-1, 0, 0), rw, boxB(B(W - 0.012, W, 0, 0.09, 0, R.step.z0), M.skirting, { grain: 'z' }));

  // entrance step (small pilaster in the corner)
  const sa = wallFromShape([[R.step.z0, 0], [L + T, 0], [L + T, H], [R.step.z0, H]], [], [M.cream, M.cut]);
  sa.rotation.y = -PI / 2; sa.position.x = R.step.x0 + T;
  addWall('stepA', V3(R.step.x0, 1, (R.step.z0 + L) / 2), V3(-1, 0, 0), sa);
  const sb = wallFromShape([[-R.step.x0, 0], [-(W + T), 0], [-(W + T), H], [-R.step.x0, H]], [], [M.cream, M.cut]);
  sb.rotation.y = PI; sb.position.z = R.step.z0 + T;
  addWall('stepB', V3((R.step.x0 + W) / 2, 1, R.step.z0), V3(0, 0, -1), sb);

  // window pier (faces +x and +z): single faces, so no coplanar cut faces flicker at the corner
  const shapeGeo = (pts) => new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))));
  const ps = mesh(shapeGeo([[0, 0], [-R.pier.z1, 0], [-R.pier.z1, hp], [0, hp]]), M.cream);
  ps.rotation.y = PI / 2; ps.position.x = R.pier.x1;
  addWall('pierSide', V3(R.pier.x1, 1, R.pier.z1 / 2), V3(1, 0, 0), ps,
    boxB(B(R.pier.x1, R.pier.x1 + 0.012, 0, 0.09, 0, R.pier.z1), M.skirting, { grain: 'z' }));
  const pf = mesh(shapeGeo([[0, 0], [R.pier.x1, 0], [R.pier.x1, hp], ...curvePts(R.pier.x1, 0).slice(1)]), M.cream);
  pf.position.z = R.pier.z1;
  addWall('pierFront', V3(R.pier.x1 / 2, 1, R.pier.z1), V3(0, 0, 1), pf);
  // solid core of the pier, only seen from above in the dollhouse view
  root.add(boxB(B(-T, R.pier.x1 - 0.01, 0, R.curveStart, -T, R.pier.z1 - 0.01), M.cut, { uv: false, cast: false }));

  // decks wall: vertical green part + curve into the ceiling
  const dw = wallFromShape([[-R.pier.z1, 0], [-(L + T), 0], [-(L + T), R.curveStart], [-R.pier.z1, R.curveStart]], [], [M.green, M.cut]);
  dw.rotation.y = PI / 2; dw.position.x = -T;
  const cA = mesh(curveSurface(R.pier.z1, L, 0), M.green);
  const cB = mesh(curveSurface(0, R.pier.z1, R.pier.x1), M.green);
  const sockets = [0.80, 2.98].map((z) => socketPlate(M, 0.004, 1.03, z));
  addWall('decks', V3(0, 1, 1.8), V3(1, 0, 0), dw, cA, cB, ...sockets);

  // flat ceiling
  const cs = new THREE.Shape([[CR, 0], [W, 0], [W, R.step.z0], [R.step.x0, R.step.z0], [R.step.x0, L], [CR, L]].map(([x, z]) => new THREE.Vector2(x, z)));
  const ceil = mesh(new THREE.ShapeGeometry(cs), M.ceiling, { cast: false });
  ceil.rotation.x = PI / 2; ceil.position.y = H;
  const smoke = cyl(0.055, 0.06, 0.03, M.smoke, 24, { cast: false }); smoke.position.set(1.95, H - 0.015, 2.45);
  addWall('ceiling', V3(1.6, H, 1.6), V3(0, -1, 0), ceil, smoke);

  // outside: view through the window and a corridor behind the door
  const outside = new THREE.Group(); outside.name = 'outside';
  const backdrop = mesh(new THREE.PlaneGeometry(4.4, 3.2), M.outside, { cast: false, receive: false });
  backdrop.position.set((win.x0 + win.x1) / 2, (win.sill + win.top) / 2 + 0.15, -1.7);
  outside.add(backdrop);
  const corridor = mesh(new THREE.BoxGeometry(1.6, 2.5, 2.4), M.corridorWall, { cast: false });
  corridor.position.set((d.x0 + d.x1) / 2, 1.25, L + T + 1.2);
  outside.add(corridor);
  const corrFloor = mesh(new THREE.PlaneGeometry(1.6, 2.4), M.corridorFloor, { cast: false });
  corrFloor.rotation.x = -PI / 2; corrFloor.position.set((d.x0 + d.x1) / 2, 0.001, L + T + 1.2);
  outside.add(corrFloor);
  root.add(outside);

  return { root, walls, pickables, door, outside, backdrop };
}

function socketPlate(M, x, y, z) {
  const m = wallPlane(0.146, 0.086, M.socket, '+x', { cast: false });
  m.position.set(x, y, z);
  return m;
}
function switchPlate(M, x, y, z, facing) {
  const g = new THREE.Group();
  const p = boxB(B(-0.043, 0.043, -0.043, 0.043, -0.004, 0.004), M.blackPaint, { cast: false });
  const k = boxB(B(-0.012, 0.012, -0.02, 0.02, 0.004, 0.009), M.gearGrey, { cast: false });
  g.add(p, k);
  g.position.set(x, y, z);
  if (facing === '-z') g.rotation.y = PI;
  return g;
}

function buildWindow(M) {
  const g = new THREE.Group(); g.name = 'window-frame';
  const w = R.window, zf = -0.068, fd = 0.05, fw = 0.05, bw = 0.022;
  const k = M.blackPaint;
  const fb = (x0, x1, y0, y1, dz = fd) => g.add(boxB(B(x0, x1, y0, y1, zf - dz / 2, zf + dz / 2), k));
  fb(w.x0, w.x0 + fw, w.sill, w.top); fb(w.x1 - fw, w.x1, w.sill, w.top);
  fb(w.x0, w.x1, w.top - fw, w.top); fb(w.x0, w.x1, w.sill, w.sill + 0.07);
  const ym = (w.sill + w.top) / 2;
  fb(w.x0, w.x1, ym - 0.025, ym + 0.025, 0.07);
  // glazing bars: 3 x 2 panes per sash
  const ix0 = w.x0 + fw, ix1 = w.x1 - fw;
  for (const t of [1 / 3, 2 / 3]) { const x = ix0 + (ix1 - ix0) * t; fb(x - bw / 2, x + bw / 2, w.sill + 0.07, w.top - fw, 0.035); }
  for (const [a, b] of [[w.sill + 0.07, ym - 0.025], [ym + 0.025, w.top - fw]]) { const y = (a + b) / 2; fb(ix0, ix1, y - bw / 2, y + bw / 2, 0.035); }
  // glass
  const glass = mesh(new THREE.PlaneGeometry(w.x1 - w.x0, w.top - w.sill), M.glass, { cast: false, receive: false });
  glass.position.set((w.x0 + w.x1) / 2, (w.sill + w.top) / 2, zf - 0.005);
  g.add(glass);
  // inside window board
  g.add(boxB(B(w.x0 - 0.03, w.x1 + 0.03, w.sill - 0.025, w.sill, -T + 0.02, 0.035), k));
  return g;
}

function buildDoor(M) {
  const d = R.door, L = R.length;
  const group = new THREE.Group(); group.name = 'door';
  const meshes = [];
  // architrave
  const a = M.skirting, aw = 0.07;
  group.add(boxB(B(d.x0 - aw, d.x0, 0, d.h + aw, L - 0.018, L), a), boxB(B(d.x1, d.x1 + aw, 0, d.h + aw, L - 0.018, L), a),
    boxB(B(d.x0 - aw, d.x1 + aw, d.h, d.h + aw, L - 0.018, L), a));
  // leaf on a pivot at the hinge (records side)
  const pivot = new THREE.Group(); pivot.position.set(d.x1, 0, L);
  const lw = d.x1 - d.x0 - 0.006, lh = d.h - 0.008;
  const leaf = boxB(B(-lw - 0.003, -0.003, 0.004, lh, 0, 0.045), M.doorWood, { grain: 'y' });
  const pane = boxB(B(-lw / 2 - 0.13, -lw / 2 + 0.13, 1.45, 1.85, -0.002, 0.047), M.wiredGlass, { uv: false });
  const rose = cyl(0.026, 0.026, 0.012, M.alu, 20); rose.rotation.x = PI / 2; rose.position.set(-lw + 0.07, 1.02, -0.008);
  const lever = rod(V3(-lw + 0.07, 1.02, -0.05), V3(-lw + 0.19, 1.02, -0.05), 0.0095, M.alu, 12);
  const neck = rod(V3(-lw + 0.07, 1.02, -0.012), V3(-lw + 0.07, 1.02, -0.05), 0.009, M.alu, 12);
  const closer = boxB(B(-0.34, -0.06, lh - 0.085, lh - 0.03, -0.055, 0), M.alu, { uv: false });
  const kick = boxB(B(-lw, -0.006, 0.004, 0.2, -0.002, 0.0), M.alu, { uv: false });
  pivot.add(leaf, pane, rose, lever, neck, closer, kick);
  group.add(pivot);
  pivot.traverse((o) => { if (o.isMesh) { o.userData.itemId = 'door'; meshes.push(o); } });
  return { group, pivot, meshes, angle: 0, target: 0 };
}

// ------------------------------------------------------------------ contents
export function buildContents(M, layout) {
  const root = new THREE.Group(); root.name = 'contents';
  const ctx = { M, layout, lights: [], discoOnly: [], spin: [], leafMeshes: [] };
  for (const it of layout.items) {
    if (it.id === 'door') continue;
    const fn = builderFor(it);
    if (!fn) continue;
    const g = new THREE.Group(); g.name = it.id; g.userData.item = it;
    fn(g, it, ctx);
    g.traverse((o) => { if (o.isMesh) o.userData.itemId = it.id; });
    root.add(g);
  }
  return { root, lights: ctx.lights, discoOnly: ctx.discoOnly, spin: ctx.spin, leafMeshes: ctx.leafMeshes };
}

function builderFor(it) {
  if (it.gear === 'cdj') return buildCDJ;
  if (it.gear === 'djm') return buildDJM;
  if (it.gear === 'tt') return buildTT;
  if (it.lamp) return buildLamp;
  if (it.plant) return buildPlantItem;
  if (it.poster) return buildPoster;
  if (it.id.startsWith('speaker')) return buildSpeaker;
  return {
    counter: buildCounter, rack: buildRack, mesh: buildMeshGuard, led: buildLed, phone: buildPhone,
    records: buildRecords, amp: buildAmp, plantshelf: buildPlantShelf, neon: buildNeon, hooks: buildHooks,
    bench: buildBench, sidetable: buildSideTable, blind: buildBlind, rug: buildRug, lantern: buildLantern,
    disco: buildDisco, rules: buildRules,
  }[it.id];
}

// ---------------------------------------------------------------- counter
function buildCounter(g, it, { M }) {
  const b = it.box, top = COUNTER.top, th = COUNTER.thick, D = COUNTER.depth;
  const fy = top - th, len = b.z1 - b.z0;
  g.add(boxB(B(0, D, fy, top, b.z0, b.z1), M.oak, { grain: 'z' }));
  const lw = 0.04, lx = [0.035, D - 0.035];
  const rackZ = b.z1 - 0.62;
  const lzs = [b.z0 + 0.035, b.z0 + len * 0.36, b.z0 + len * 0.68];
  for (const x of lx) for (const z of lzs) g.add(boxB(B(x - lw / 2, x + lw / 2, 0, fy, z - lw / 2, z + lw / 2), M.steel));
  for (const x of lx) {
    g.add(boxB(B(x - 0.02, x + 0.02, fy - 0.04, fy, b.z0 + 0.015, b.z1 - 0.015), M.steel, { grain: 'z' }));
    g.add(boxB(B(x - 0.02, x + 0.02, 0.1, 0.14, b.z0 + 0.015, rackZ), M.steel, { grain: 'z' }));
  }
  for (const z of lzs) g.add(boxB(B(0.015, D - 0.015, 0.1, 0.14, z - 0.02, z + 0.02), M.steel));
  // black mesh fronts between the legs, warm glow behind
  for (let i = 0; i < lzs.length; i++) {
    const z0 = lzs[i] + 0.022, z1 = i + 1 < lzs.length ? lzs[i + 1] - 0.022 : rackZ - 0.01;
    const w = z1 - z0, h = fy - 0.04 - 0.14;
    const p = wallPlane(w, h, M.meshFine, '+x', { uvScale: [w / 0.2, h / 0.2] });
    p.position.set(D - 0.03, 0.14 + h / 2, (z0 + z1) / 2);
    g.add(p);
  }
  g.add(boxB(B(0.03, 0.045, fy - 0.075, fy - 0.06, b.z0 + 0.06, rackZ - 0.04), M.rackGlow, { cast: false, uv: false }));
  // a lower shelf inside with a flight case and a record bag
  g.add(boxB(B(0.06, D - 0.06, 0.14, 0.152, b.z0 + 0.06, rackZ - 0.03), M.steel, { grain: 'z' }));
  g.add(boxB(B(0.12, 0.50, 0.152, 0.40, b.z0 + 0.25, b.z0 + 0.73), M.flightCase, { round: 0.01, uv: false }));
  g.add(boxB(B(0.18, 0.52, 0.152, 0.48, b.z0 + 1.15, b.z0 + 1.55), M.duffel, { round: 0.04, uv: false }));
  // headphones on a hook at the front
  const hz = b.z0 + len * 0.55, hy = fy - 0.07;
  g.add(rod(V3(D, hy, hz), V3(D + 0.045, hy + 0.01, hz), 0.006, M.steel, 8));
  const band = mesh(new THREE.TorusGeometry(0.082, 0.011, 8, 28, PI), M.rubber);
  band.rotation.y = PI / 2; band.position.set(D + 0.04, hy - 0.08, hz);
  g.add(band);
  for (const s of [-1, 1]) {
    const cup = cyl(0.046, 0.046, 0.036, M.gearBody, 24); cup.rotation.x = PI / 2;
    cup.position.set(D + 0.04, hy - 0.09, hz + s * 0.088);
    g.add(cup);
  }
}

function buildRack(g, it, { M }) {
  const b = it.box, t = 0.014;
  const s = M.blackPaint;
  g.add(boxB(B(b.x0, b.x0 + t, 0.06, b.y1, b.z0, b.z1), s));
  g.add(boxB(B(b.x0, b.x1, 0.06, b.y1, b.z0, b.z0 + t), s), boxB(B(b.x0, b.x1, 0.06, b.y1, b.z1 - t, b.z1), s));
  g.add(boxB(B(b.x0, b.x1, b.y1 - t, b.y1, b.z0, b.z1), s), boxB(B(b.x0 + 0.02, b.x1 - 0.02, 0, 0.075, b.z0 + 0.02, b.z1 - 0.02), s));
  g.add(boxB(B(b.x0 + t, b.x0 + t + 0.004, 0.1, b.y1 - 0.05, b.z0 + 0.03, b.z1 - 0.03), M.rackGlow, { cast: false, uv: false }));
  for (const y of [0.22, 0.36, 0.5]) {
    const u = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.044, b.z1 - b.z0 - 0.06), [M.rackFront, s, s, s, s, s]);
    u.position.set(b.x1 - 0.25, y, (b.z0 + b.z1) / 2); u.castShadow = u.receiveShadow = true;
    g.add(u);
  }
  const dw = (b.z1 - b.z0) / 2 - 0.006, dh = b.y1 - 0.1;
  for (const k of [0, 1]) {
    const zc = b.z0 + 0.004 + dw / 2 + k * (dw + 0.004);
    const p = wallPlane(dw - 0.03, dh - 0.03, M.meshFine, '+x', { uvScale: [(dw - 0.03) / 0.2, (dh - 0.03) / 0.2] });
    p.position.set(b.x1 - 0.004, 0.075 + dh / 2 + 0.005, zc);
    g.add(p);
    const f = 0.015;
    g.add(boxB(B(b.x1 - 0.012, b.x1, 0.08, 0.08 + f, zc - dw / 2, zc + dw / 2), s), boxB(B(b.x1 - 0.012, b.x1, 0.08 + dh - f, 0.08 + dh, zc - dw / 2, zc + dw / 2), s));
    g.add(boxB(B(b.x1 - 0.012, b.x1, 0.08, 0.08 + dh, zc - dw / 2, zc - dw / 2 + f), s), boxB(B(b.x1 - 0.012, b.x1, 0.08, 0.08 + dh, zc + dw / 2 - f, zc + dw / 2), s));
    g.add(boxB(B(b.x1, b.x1 + 0.018, 0.42, 0.56, zc + (k ? -1 : 1) * (dw / 2 - 0.04) - 0.006, zc + (k ? -1 : 1) * (dw / 2 - 0.04) + 0.006), M.alu, { uv: false }));
  }
}

function placeGear(g, it) {
  const b = it.box;
  g.position.set((b.x0 + b.x1) / 2, b.y0, (b.z0 + b.z1) / 2);
  g.rotation.y = PI / 2; // local +z (front) faces the DJ (+x)
}
function topPlane(w, d, y, mat) {
  const p = mesh(new THREE.PlaneGeometry(w, d), mat, { cast: false });
  p.rotation.x = -PI / 2; p.position.y = y;
  return p;
}
const px2 = (px, py, cw, ch, w, d) => [-w / 2 + (px / cw) * w, -d / 2 + (py / ch) * d];

function buildCDJ(g, it, { M }) {
  const { w, d } = { w: it.size[0], d: it.size[1] };
  placeGear(g, it);
  const bh = 0.072;
  const body = mesh(new RoundedBoxGeometry(w, bh, d, 2, 0.007), M.gearBody); body.position.y = bh / 2;
  g.add(body, topPlane(w - 0.01, d - 0.01, bh + 0.0006, M.cdjTop));
  // raised screen housing at the back, screen tilted towards the DJ
  const hous = mesh(new RoundedBoxGeometry(w - 0.03, 0.05, 0.16, 2, 0.006), M.gearBody);
  hous.position.set(0, bh + 0.016, -d / 2 + 0.095); hous.rotation.x = 0.16;
  g.add(hous);
  const scr = mesh(new THREE.PlaneGeometry(0.205, 0.12), M.screen, { cast: false });
  scr.position.set(0, bh + 0.0425, -d / 2 + 0.1); scr.rotation.x = -PI / 2 + 0.16;
  g.add(scr);
  // jog wheel
  const [jx, jz] = px2(236, 490, 512, 728, w, d);
  const ring = cyl(0.106, 0.106, 0.008, M.knob, 48); ring.position.set(jx, bh + 0.004, jz);
  const jog = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.014, 48), [M.alu, M.jogTop, M.gearBody]);
  jog.position.set(jx, bh + 0.011, jz);
  g.add(ring, jog);
  // play, cue, tempo
  for (const [py, mat] of [[680, M.btnGreen], [610, M.btnOrange]]) {
    const [bx, bz] = px2(70, py, 512, 728, w, d);
    const btn = cyl(0.021, 0.022, 0.008, mat, 24); btn.position.set(bx, bh + 0.004, bz); g.add(btn);
  }
  const [tx, tz] = px2(455, 470, 512, 728, w, d);
  g.add(boxB(B(tx - 0.014, tx + 0.014, bh, bh + 0.014, tz - 0.008, tz + 0.008), M.knobCap, { uv: false }));
  // feet hidden under, a slight dark lip at the front
  g.add(boxB(B(-w / 2 + 0.01, w / 2 - 0.01, 0, 0.004, d / 2 - 0.02, d / 2), M.rubber, { uv: false, cast: false }));
}

function buildDJM(g, it, { M }) {
  const { w, d } = { w: it.size[0], d: it.size[1] };
  placeGear(g, it);
  const bh = 0.092;
  const body = mesh(new RoundedBoxGeometry(w, bh, d, 2, 0.007), M.gearBody); body.position.y = bh / 2;
  g.add(body, topPlane(w - 0.01, d - 0.01, bh + 0.0006, M.djmTop));
  const knobs = [];
  for (let c = 0; c < 6; c++) for (let r = 0; r < 7; r++) knobs.push(px2(65 + c * 70, 52 + r * 56, 640, 680, w, d));
  for (const x of [500, 545, 590]) for (const y of [380, 430, 480, 530, 580]) knobs.push(px2(x, y, 640, 680, w, d));
  const kg = new THREE.CylinderGeometry(0.0078, 0.0088, 0.017, 16);
  const km = new THREE.InstancedMesh(kg, M.knob, knobs.length);
  const cg = new THREE.CylinderGeometry(0.0035, 0.0035, 0.0015, 12);
  const cm = new THREE.InstancedMesh(cg, M.knobCap, knobs.length);
  const m4 = new THREE.Matrix4();
  knobs.forEach(([x, z], i) => { m4.makeTranslation(x, bh + 0.0085, z); km.setMatrixAt(i, m4); m4.makeTranslation(x, bh + 0.0175, z); cm.setMatrixAt(i, m4); });
  km.castShadow = true; km.receiveShadow = true; cm.receiveShadow = true;
  g.add(km, cm);
  for (let c = 0; c < 6; c++) {
    const [fx, fz] = px2(65 + c * 70, 540 + (c % 3) * 12, 640, 680, w, d);
    g.add(boxB(B(fx - 0.009, fx + 0.009, bh, bh + 0.016, fz - 0.014, fz + 0.014), M.knobCap, { uv: false }));
  }
  const [xx, xz] = px2(262, 646, 640, 680, w, d);
  g.add(boxB(B(xx - 0.014, xx + 0.014, bh, bh + 0.015, xz - 0.008, xz + 0.008), M.knobCap, { uv: false }));
  // level meters
  for (let c = 0; c < 6; c++) {
    const [mx, mz] = px2(65 + c * 70 + 22, 420, 640, 680, w, d);
    g.add(boxB(B(mx - 0.002, mx + 0.002, bh, bh + 0.0015, mz - 0.03, mz + 0.03), c % 2 ? M.btnGreen : M.btnOrange, { uv: false, cast: false }));
  }
}

function buildTT(g, it, { M }) {
  const { w, d } = { w: it.size[0], d: it.size[1] };
  placeGear(g, it);
  const fh = 0.025, bh = 0.09, top = fh + bh;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const f = cyl(0.03, 0.032, fh, M.rubber, 20); f.position.set(sx * (w / 2 - 0.05), fh / 2, sz * (d / 2 - 0.05)); g.add(f); }
  const body = mesh(new RoundedBoxGeometry(w, bh, d, 2, 0.008), M.gearBody); body.position.y = fh + bh / 2;
  g.add(body, topPlane(w - 0.01, d - 0.01, top + 0.0006, M.ttTop));
  const px = -0.03, pz = 0.0;
  const platter = mesh(new THREE.CylinderGeometry(0.166, 0.166, 0.022, 64), [M.strobe, M.rubber, M.rubber]);
  platter.position.set(px, top + 0.011, pz);
  const rec = mesh(new THREE.CylinderGeometry(0.1524, 0.1524, 0.002, 64), [M.rubber, M.record, M.rubber]);
  rec.position.set(px, top + 0.023, pz);
  const spindle = cyl(0.0035, 0.0035, 0.012, M.chrome, 10); spindle.position.set(px, top + 0.027, pz);
  g.add(platter, rec, spindle);
  // tonearm
  const pv = V3(0.172, top, -0.1);
  const base = cyl(0.034, 0.036, 0.02, M.alu, 28); base.position.set(pv.x, top + 0.01, pv.z);
  const post = cyl(0.012, 0.012, 0.03, M.chrome, 16); post.position.set(pv.x, top + 0.035, pv.z);
  g.add(base, post);
  const armA = V3(pv.x, top + 0.046, pv.z), armB = V3(0.035, top + 0.041, 0.105);
  g.add(rod(armA, armB, 0.0042, M.chrome, 10));
  const armDir = armA.clone().sub(armB).normalize();
  const cw = cyl(0.016, 0.016, 0.03, M.chrome, 16);
  cw.position.copy(armA).addScaledVector(armDir, 0.045);
  cw.quaternion.setFromUnitVectors(V3(0, 1, 0), armDir);
  g.add(cw);
  const head = boxB(B(-0.012, 0.012, -0.004, 0.004, -0.024, 0.024), M.gearGrey, { uv: false });
  head.position.copy(armB).add(V3(-0.005, -0.004, 0.01)); head.rotation.y = 0.45;
  g.add(head);
  const rest = cyl(0.006, 0.006, 0.03, M.gearGrey, 10); rest.position.set(0.19, top + 0.015, 0.06); g.add(rest);
  const [sx, sz] = px2(572, 340, 640, 500, w, d);
  g.add(boxB(B(sx - 0.012, sx + 0.012, top, top + 0.012, sz - 0.008, sz + 0.008), M.knobCap, { uv: false }));
  const [bx, bz] = px2(65, 443, 640, 500, w, d);
  g.add(boxB(B(bx - 0.034, bx + 0.034, top, top + 0.006, bz - 0.022, bz + 0.022), M.gearGrey, { uv: false }));
}

function buildMeshGuard(g, it, { M }) {
  const b = it.box, w = b.z1 - b.z0, h = b.y1 - b.y0;
  const p = wallPlane(w, h, M.mesh, '+x', { uvScale: [w / 0.2, h / 0.2] });
  p.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
  p.userData.noAO = true;
  g.add(p);
  g.add(rod(V3(0.04, b.y1, b.z0), V3(0.04, b.y1, b.z1), 0.004, M.steel, 8));
  for (const z of [b.z0, b.z1]) g.add(rod(V3(0.04, b.y0, z), V3(0.04, b.y1, z), 0.004, M.steel, 8));
}

function buildLed(g, it, ctx) {
  const { M } = ctx;
  const b = it.box, len = b.z1 - b.z0, zc = (b.z0 + b.z1) / 2;
  g.add(boxB(B(b.x0, b.x1, b.y0, b.y1, b.z0, b.z1), M.alu, { cast: false, uv: false }));
  g.add(boxB(B(b.x0 + 0.002, b.x1 - 0.002, b.y1, b.y1 + 0.002, b.z0 + 0.01, b.z1 - 0.01), M.ledDiffuser, { cast: false, uv: false }));
  const up = new THREE.RectAreaLight(0xffb066, 1, len - 0.04, 0.02);
  orientRect(up, V3(-0.5, 1, 0), V3(0, 0, 1)); up.position.set((b.x0 + b.x1) / 2 + 0.006, b.y1 + 0.004, zc);
  // the bright band on the wall right above the strip
  const rows = 10, y0 = b.y1 + 0.001, y1 = b.y1 + 0.30, pos = [], uv = [], idx = [];
  for (let j = 0; j <= rows; j++) {
    const y = y0 + (y1 - y0) * (j / rows), x = wallInsetAt(y) + 0.0035;
    pos.push(x, y, b.z0 + 0.03, x, y, b.z1 - 0.03); uv.push(0, j / rows, 1, j / rows);
    if (j < rows) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); wg.setIndex(idx);
  const wash = new THREE.Mesh(wg, M.ledWash); wash.renderOrder = 2; wash.userData.noAO = true;
  g.add(wash);
  addLight(ctx, up, 'ledUp', 1);
  const down = new THREE.RectAreaLight(0xffb066, 1, len - 0.04, 0.02);
  orientRect(down, V3(0.5, -1, 0), V3(0, 0, 1)); down.position.set(b.x1 + 0.004, b.y0 - 0.002, zc);
  addLight(ctx, down, 'ledDown', 1);
  g.add(up, down);
}

function buildPhone(g, it, { M }) {
  const b = it.box, zc = (b.z0 + b.z1) / 2;
  const plate = boxB(B(0.03, 0.042, 1.36, 1.46, zc - 0.035, zc + 0.035), M.blackPaint, { uv: false });
  g.add(plate);
  g.add(rod(V3(0.042, 1.42, zc), V3(0.22, 1.43, zc), 0.007, M.steel, 10));
  g.add(rod(V3(0.22, 1.43, zc), V3(0.27, 1.395, zc), 0.006, M.steel, 10));
  const phone = new THREE.Group();
  const body = mesh(new RoundedBoxGeometry(0.155, 0.009, 0.076, 2, 0.003), M.gearBody);
  const scr = mesh(new THREE.PlaneGeometry(0.145, 0.068), M.phoneScreen, { cast: false }); scr.rotation.x = -PI / 2; scr.position.y = 0.0046;
  const clamp = boxB(B(-0.012, 0.012, -0.012, 0.004, -0.045, 0.045), M.steel, { uv: false });
  phone.add(body, scr, clamp);
  phone.position.set(0.29, 1.385, zc); phone.rotation.z = -0.28;
  g.add(phone);
}

function buildSpeaker(g, it, { M }) {
  const p = it.pos, aim = it.aim;
  const spk = new THREE.Group();
  const body = mesh(new RoundedBoxGeometry(0.2, 0.28, 0.27, 2, 0.012), M.blackPaint);
  const front = mesh(new THREE.PlaneGeometry(0.188, 0.27), M.speakerFront, { cast: false }); front.position.z = 0.1352;
  spk.add(body, front);
  spk.position.set(p.x, p.y, p.z);
  spk.lookAt(aim.x, aim.y, aim.z);
  g.add(spk);
  // bracket to the wall behind
  const back = V3(0, 0, -0.135).applyQuaternion(spk.quaternion).add(spk.position);
  const wallPt = it.wall === 'pier' ? V3(p.x, p.y, R.pier.z1) : V3(p.x, p.y, R.length);
  g.add(rod(back, wallPt, 0.012, M.steel, 10));
  const pl = boxB(B(-0.05, 0.05, -0.07, 0.07, -0.006, 0.006), M.steel, { uv: false });
  pl.position.copy(wallPt).add(V3(0, 0, it.wall === 'pier' ? 0.006 : -0.006));
  g.add(pl);
}

// ---------------------------------------------------------------- records wall
function buildRecords(g, it, { M }) {
  const b = it.box, wd = M.walnut;
  const t = 0.03, tb = 0.04, cube = 0.33;
  g.add(boxB(B(b.x0, b.x1, b.y1 - tb, b.y1, b.z0, b.z1), wd, { grain: 'z' }));
  g.add(boxB(B(b.x0, b.x1, 0, tb, b.z0, b.z1), wd, { grain: 'z' }));
  g.add(boxB(B(b.x0, b.x1, tb + cube, tb + cube + t, b.z0 + t, b.z1 - t), wd, { grain: 'z' }));
  for (let k = 0; k <= 4; k++) {
    const z0 = b.z0 + k * (cube + t);
    g.add(boxB(B(b.x0, b.x1, tb, b.y1 - tb, z0, z0 + t), wd));
  }
  g.add(boxB(B(b.x1 - 0.006, b.x1 - 0.002, tb, b.y1 - tb, b.z0 + t, b.z1 - t), M.walnut, { uv: false }));
  let ti = 0;
  for (let row = 0; row < 2; row++) {
    for (let k = 0; k < 4; k++) {
      const z0 = b.z0 + t + k * (cube + t), y0 = row ? tb + cube + t : tb;
      if (row === 0 && k === 0) {
        g.add(boxB(B(b.x0 + 0.04, b.x1 - 0.03, y0, y0 + 0.22, z0 + 0.02, z0 + cube - 0.03), M.boxBlack, { round: 0.006, uv: false }));
        const pot = cyl(0.055, 0.045, 0.09, M.terracotta, 20); pot.position.set(b.x0 + 0.12, y0 + 0.22 + 0.045, z0 + 0.2);
        g.add(pot);
        const leaves = leafCluster(M, V3(b.x0 + 0.12, y0 + 0.3, z0 + 0.2), 9, 0.055, 913, V3(-1, 0, 0));
        g.add(leaves);
        continue;
      }
      const lean = (ti * 7) % 3 === 0 ? 0.02 : 0;
      const recM = M.recordsA[ti % M.recordsA.length];
      const blk = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.315, cube - 0.012 - lean), [M.paperWhite, recM, M.vinylStack, M.vinylStack, M.paperWhite, M.paperWhite]);
      blk.position.set(b.x1 - 0.165, y0 + 0.1575, z0 + (cube - lean) / 2);
      blk.castShadow = blk.receiveShadow = true;
      g.add(blk);
      ti++;
    }
  }
}

function buildAmp(g, it, { M }) {
  const b = it.box;
  const a = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, b.y1 - b.y0 - 0.01, b.z1 - b.z0), [M.alu, M.amp, M.alu, M.alu, M.alu, M.alu]);
  a.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2 + 0.005, (b.z0 + b.z1) / 2);
  a.castShadow = a.receiveShadow = true;
  g.add(a);
  for (const [x, z] of [[b.x0 + 0.04, b.z0 + 0.04], [b.x0 + 0.04, b.z1 - 0.04], [b.x1 - 0.04, b.z0 + 0.04], [b.x1 - 0.04, b.z1 - 0.04]]) {
    const f = cyl(0.016, 0.016, 0.01, M.rubber, 12); f.position.set(x, b.y0 + 0.005, z); g.add(f);
  }
}

function buildPoster(g, it, { M }) {
  const b = it.box, w = b.z1 - b.z0, h = b.y1 - b.y0;
  g.add(boxB(B(b.x0 + 0.004, b.x1, b.y0, b.y1, b.z0, b.z1), M.posterBack, { uv: false }));
  const mat = { live: M.posterLive, radio: M.posterRadio, sessions: M.posterSessions, geo: M.posterGeo }[it.poster];
  const p = wallPlane(w - 0.022, h - 0.022, mat, '-x', { cast: false });
  p.position.set(b.x0 + 0.0035, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
  g.add(p);
}

function buildNeon(g, it, ctx) {
  const { M } = ctx;
  const b = it.box, zc = (b.z0 + b.z1) / 2, yc = (b.y0 + b.y1) / 2, w = b.z1 - b.z0, h = b.y1 - b.y0;
  const back = wallPlane(w + 0.03, h + 0.03, M.acrylic, '-x', { cast: false, receive: false });
  back.position.set(R.width - 0.012, yc, zc);
  const sign = wallPlane(w, h, M.neon, '-x', { cast: false, receive: false });
  sign.position.set(R.width - 0.016, yc, zc);
  g.add(back, sign);
  for (const [dz, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(rod(V3(R.width, yc + dy * (h / 2 + 0.005), zc + dz * (w / 2 + 0.005)), V3(R.width - 0.012, yc + dy * (h / 2 + 0.005), zc + dz * (w / 2 + 0.005)), 0.004, M.alu, 8, { cast: false }));
  const l = new THREE.RectAreaLight(0xffb060, 1, w, h);
  orientRect(l, V3(-1, 0, 0), V3(0, 0, 1)); l.position.set(R.width - 0.02, yc, zc);
  addLight(ctx, l, 'neon', 1);
  g.add(l);
}

function buildHooks(g, it, { M }) {
  const b = it.box, W = R.width;
  g.add(boxB(B(W - 0.022, W, 1.585, 1.655, b.z0, b.z1), M.walnut, { grain: 'z' }));
  const hz = [0, 1, 2, 3, 4].map((k) => b.z0 + 0.06 + k * 0.12);
  for (const z of hz) {
    g.add(rod(V3(W - 0.022, 1.62, z), V3(W - 0.075, 1.645, z), 0.006, M.brass, 10));
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 8), M.brass); tip.position.set(W - 0.077, 1.648, z); tip.castShadow = true; g.add(tip);
  }
  // brown suede jacket on hook 2, canvas tote on hook 5
  g.add(coat(M.suede, V3(W - 0.11, 1.64, hz[1]), 0.42, 0.78, 0.09));
  const tote = new THREE.Group();
  const bag = mesh(new RoundedBoxGeometry(0.02, 0.4, 0.36, 2, 0.008), M.canvas); bag.position.y = -0.36;
  const strap = mesh(new THREE.TorusGeometry(0.09, 0.008, 6, 20, PI), M.canvas); strap.rotation.y = PI / 2; strap.position.y = -0.17;
  const strap2 = strap.clone(); strap2.position.x = 0.012;
  tote.add(bag, strap, strap2);
  tote.position.set(W - 0.06, 1.65, hz[4] - 0.01); tote.rotation.x = 0.03;
  g.add(tote);
}
function coat(mat, hook, wid, len, thick, tilt = 0.04) {
  // A jacket hanging from its loop: a draped body (narrow at the loop, sloped shoulders, soft vertical
  // folds, a V neck and front opening shaded in), sleeves hanging a little proud of the body, buttons.
  const hw = wid / 2, zb = -0.08; // back of the jacket sits 3 cm off the wall (the hook tip is at -0.033)
  const halfW = (y) => (y < 0.17 ? 0.05 + (hw - 0.08) * Math.sin((y / 0.17) * PI / 2) : hw - 0.03 + ((y - 0.17) / (len - 0.17)) * 0.04);
  const NX = 40, NY = 44, pos = [], uv = [], col = [], idx = [];
  for (let j = 0; j <= NY; j++) {
    const t = j / NY;
    for (let i = 0; i <= NX; i++) {
      const u = (i / NX) * 2 - 1;
      const y = t * len + (j === NY ? 0.012 * Math.sin(u * 5 + 1) : 0), w = halfW(y), x = u * w;
      const f1 = Math.sin(u * 7.5 + 0.6), f2 = Math.sin(u * 15 + 1.3);
      const fold = 0.009 * f1 * Math.min(1, t * 2.4) + 0.005 * f2 * t;
      const z = zb + thick * Math.sqrt(Math.max(0, 1 - u * u)) * (0.55 + 0.45 * Math.min(1, t * 3)) + fold;
      pos.push(x, -y, z); uv.push(x * 3, y * 3);
      // shading: V neck and the front opening, pocket flaps, fold valleys
      const vHalf = y < 0.3 ? 0.075 * (1 - y / 0.3) + 0.006 : 0.006;
      let c = 1 - 0.18 * Math.max(0, -f1) * Math.min(1, t * 2.4);
      if (Math.abs(x) < vHalf) c *= y < 0.3 ? 0.42 : 0.6;
      if (Math.abs(y - len * 0.6) < 0.008 && Math.abs(Math.abs(x) - 0.1) < 0.055) c *= 0.55;
      col.push(c, c, c);
    }
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const cm = mat.clone(); cm.vertexColors = true; cm.side = THREE.DoubleSide;
  const local = new THREE.Group();
  local.add(mesh(geo, cm));
  // sleeves: tapered, hanging just in front of the body edges, darker cuffs
  for (const sd of [-1, 1]) {
    const L = len * 0.64, x = sd * (hw - 0.04);
    const sl = mesh(new THREE.CylinderGeometry(0.047, 0.04, L, 16, 1), mat);
    sl.position.set(x, -0.19 - L / 2, zb + 0.058); sl.rotation.z = sd * 0.04; sl.scale.z = 0.85;
    const cuff = mesh(new THREE.CylinderGeometry(0.041, 0.041, 0.04, 16, 1), M_dark(mat));
    cuff.position.set(x + sd * 0.014, -0.19 - L + 0.012, zb + 0.058); cuff.scale.z = 0.85;
    local.add(sl, cuff);
  }
  // collar round the loop, and three buttons down the front
  const collar = mesh(new THREE.TorusGeometry(0.06, 0.02, 8, 20, PI), mat);
  collar.rotation.z = PI; collar.position.set(0, -0.035, zb + 0.052); collar.scale.set(1, 0.75, 0.8);
  local.add(collar);
  for (const by of [0.34, 0.47, 0.6]) {
    const btn = mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 12), M_dark(mat));
    btn.rotation.x = PI / 2; btn.position.set(0.014, -by, zb + thick + 0.004); local.add(btn);
  }
  local.rotation.y = -PI / 2; // front faces -x (into the room)
  local.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const g = new THREE.Group();
  g.add(local);
  g.position.copy(hook); g.rotation.z = tilt;
  return g;
}
const darkCache = new Map();
function M_dark(mat) {
  if (!darkCache.has(mat)) { const m = mat.clone(); m.color = mat.color.clone().multiplyScalar(0.45); darkCache.set(mat, m); }
  return darkCache.get(mat);
}

function buildPlantShelf(g, it, ctx) {
  const { M } = ctx;
  const b = it.box;
  g.add(boxB(B(b.x0, b.x1, b.y0, b.y1, b.z0, b.z1), M.walnut, { grain: 'z' }));
  const rect = { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, y: b.y1 };
  for (let k = 0; k < 6; k++) {
    const z = b.z0 + 0.1 + k * 0.28;
    const r = k % 2 ? 0.062 : 0.07;
    const pot = makePot(M, r, 0.12, k === 3 ? M.potBlack : M.terracotta);
    pot.position.set(b.x0 + 0.11, b.y1, z);
    g.add(pot);
    g.add(trailingPlant(ctx, V3(b.x0 + 0.11, b.y1 + 0.11, z), r, rect, V3(-1, 0, 0), 4 + (k % 3), 0.35 + ((k * 37) % 5) * 0.13, 400 + k * 31));
  }
}

// ---------------------------------------------------------------- plants
function makePot(M, r, h, mat) {
  const g = new THREE.Group();
  const body = mesh(new THREE.CylinderGeometry(r, r * 0.78, h, 28, 1, true), mat);
  body.position.y = h / 2;
  const rim = mesh(new THREE.CylinderGeometry(r * 1.06, r * 1.02, h * 0.16, 28, 1, true), mat); rim.position.y = h - h * 0.08;
  const rimTop = mesh(new THREE.RingGeometry(r * 0.94, r * 1.06, 28), mat); rimTop.rotation.x = -PI / 2; rimTop.position.y = h;
  const soil = mesh(new THREE.CircleGeometry(r * 0.95, 24), M.soil, { cast: false }); soil.rotation.x = -PI / 2; soil.position.y = h - 0.018;
  const base = mesh(new THREE.CircleGeometry(r * 0.78, 24), mat, { cast: false }); base.rotation.x = PI / 2; base.position.y = 0.001;
  g.add(body, rim, rimTop, soil, base);
  return g;
}

const leafGeo = (() => { const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); return g; })();
function leafMatrix(pos, dir, faceHint, len, aspect, out) {
  const Y = dir.clone().normalize();
  const Z = faceHint.clone().sub(Y.clone().multiplyScalar(faceHint.dot(Y)));
  if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1).sub(Y.clone().multiplyScalar(Y.z));
  Z.normalize();
  const X = new THREE.Vector3().crossVectors(Y, Z);
  out.makeBasis(X.multiplyScalar(len * aspect), Y.multiplyScalar(len), Z);
  out.setPosition(pos);
  return out;
}
function leafCluster(M, center, n, size, seed, away) {
  const rand = rng(seed);
  const im = new THREE.InstancedMesh(leafGeo, M.leaf, n);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const a = rand() * PI * 2;
    const out = V3(Math.cos(a), 0, Math.sin(a));
    if (away && out.dot(away) < -0.3) out.add(away.clone().multiplyScalar(0.8)).normalize();
    const dir = out.clone().multiplyScalar(0.7).add(V3(0, 0.6 + rand() * 0.4, 0));
    leafMatrix(center.clone().addScaledVector(out, 0.015), dir, V3(0, 1, 0).add(out.clone().multiplyScalar(0.4)), size * (0.75 + rand() * 0.5), 0.63, m4);
    im.setMatrixAt(i, m4);
  }
  im.castShadow = true; im.receiveShadow = true; im.userData.noAO = true;
  return im;
}

function keepOut(p, rect) {
  if (p.y < rect.y && p.x > rect.x0 && p.x < rect.x1 && p.z > rect.z0 && p.z < rect.z1) {
    const d = [p.x - rect.x0, rect.x1 - p.x, p.z - rect.z0, rect.z1 - p.z];
    const m = Math.min(...d);
    if (m === d[0]) p.x = rect.x0 - 0.004; else if (m === d[1]) p.x = rect.x1 + 0.004;
    else if (m === d[2]) p.z = rect.z0 - 0.004; else p.z = rect.z1 + 0.004;
  }
  p.x = THREE.MathUtils.clamp(p.x, 0.012, R.width - 0.012);
  p.z = THREE.MathUtils.clamp(p.z, 0.012, R.length - 0.012);
  p.y = Math.max(p.y, 0.01);
}
function growVine(rand, start, dir, length, rect) {
  const pts = [start.clone()];
  const step = 0.028;
  const p = start.clone();
  const v = V3(dir.x, 0.25, dir.z).normalize();
  let falling = false;
  for (let s = 0; s < length; s += step) {
    const inside = p.x >= rect.x0 && p.x <= rect.x1 && p.z >= rect.z0 && p.z <= rect.z1;
    if (!inside) falling = true;
    if (!falling && p.y <= rect.y + 0.014) { v.y = Math.max(v.y, 0); v.y *= 0.3; }
    else { v.y -= falling ? 0.35 : 0.18; }
    v.x += (rand() - 0.5) * (falling ? 0.06 : 0.25);
    v.z += (rand() - 0.5) * (falling ? 0.06 : 0.25);
    v.normalize();
    p.addScaledVector(v, step);
    if (!falling) p.y = Math.max(p.y, rect.y + 0.01);
    keepOut(p, rect);
    pts.push(p.clone());
  }
  return pts;
}
function trailingPlant(ctx, top, potR, rect, away, nVines, maxLen, seed) {
  const { M } = ctx;
  const rand = rng(seed);
  const g = new THREE.Group();
  const leaves = [];
  const tubes = [];
  for (let v = 0; v < nVines; v++) {
    const spread = (rand() - 0.5) * 2.2;
    const base = Math.atan2(away.z, away.x) + spread;
    const dir = V3(Math.cos(base), 0, Math.sin(base));
    const start = top.clone().addScaledVector(dir, potR * 0.8).add(V3(0, 0.01, 0));
    const len = maxLen * (0.45 + rand() * 0.55);
    const pts = growVine(rand, start, dir, len, rect);
    if (pts.length > 2) tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(4, pts.length * 2), 0.0022, 4, false));
    let side = 1;
    for (let i = 1; i < pts.length; i += 2) {
      const p = pts[i], prev = pts[i - 1];
      const tan = p.clone().sub(prev).normalize();
      const sideV = V3(-tan.z, 0, tan.x).normalize().multiplyScalar(side);
      side = -side;
      const hanging = tan.y < -0.6;
      const ldir = hanging ? sideV.clone().multiplyScalar(0.9).add(away.clone().multiplyScalar(0.5)).add(V3(0, -0.35, 0))
        : sideV.clone().add(V3(0, 0.45, 0)).add(tan.clone().multiplyScalar(0.3));
      const face = hanging ? away.clone().add(V3(0, 0.25, 0)) : V3(0, 1, 0).add(away.clone().multiplyScalar(0.3));
      const t = i / pts.length;
      const size = 0.055 * (1.15 - t * 0.55) * (0.8 + rand() * 0.4);
      leaves.push([p, ldir, face, size]);
    }
  }
  // crown of leaves over the pot
  for (let i = 0; i < 10; i++) {
    const a = rand() * PI * 2; const out = V3(Math.cos(a), 0, Math.sin(a));
    if (out.dot(away) < -0.2) out.add(away).normalize();
    leaves.push([top.clone().addScaledVector(out, potR * 0.4), out.clone().multiplyScalar(0.8).add(V3(0, 0.55 + rand() * 0.3, 0)), V3(0, 1, 0).add(out.clone().multiplyScalar(0.5)), 0.06 + rand() * 0.025]);
  }
  const im = new THREE.InstancedMesh(leafGeo, M.leaf, leaves.length);
  const m4 = new THREE.Matrix4();
  leaves.forEach(([p, d, f, s], i) => { leafMatrix(p, d, f, s, 0.63, m4); im.setMatrixAt(i, m4); });
  im.castShadow = true; im.receiveShadow = true; im.userData.noAO = true;
  ctx.leafMeshes.push(im);
  g.add(im);
  if (tubes.length) { const st = mesh(mergeGeometries(tubes), M.stem); st.userData.noAO = true; g.add(st); }
  return g;
}

function buildPlantItem(g, it, ctx) {
  const { M } = ctx;
  const c = it.circle, y0 = it.y0, [dia, , ph] = it.size;
  const r = dia / 2;
  const potH = it.plant === 'paddle' ? 0.36 : ph;
  const pot = makePot(M, r, potH, M.terracotta);
  pot.position.set(c.cx, y0, c.cz);
  g.add(pot);
  const top = V3(c.cx, y0 + potH - 0.01, c.cz);
  const away = it.wall === 'records' ? V3(-1, 0, 0) : it.wall === 'window' ? V3(0.4, 0, 1).normalize() : V3(1, 0, 0);
  if (it.plant === 'trailing') {
    const rect = it.wall === 'records'
      ? { x0: R.width - 0.39, x1: R.width, z0: 0.45, z1: 1.92, y: y0 }
      : { x0: 0, x1: COUNTER.depth, z0: R.pier.z1, z1: R.length, y: y0 };
    const towards = it.wall === 'records' ? V3(-1, 0, -0.5).normalize() : V3(1, 0, c.cz > 2 ? -0.6 : 0.6).normalize();
    g.add(trailingPlant(ctx, top, r, rect, towards, 6, it.wall === 'records' ? 0.75 : 0.5, Math.round(c.cz * 1000)));
  } else if (it.plant === 'leafy') {
    g.add(leafyPlant(ctx, top, r, away.clone().add(V3(0, 0, 0.8)).normalize(), 77));
  } else if (it.plant === 'paddle') {
    g.add(paddlePlant(ctx, top, r, V3(0.6, 0, 0.8).normalize(), 5));
  }
}

function leafyPlant(ctx, top, r, away, seed) {
  const { M } = ctx;
  const rand = rng(seed);
  const g = new THREE.Group();
  const n = 8;
  const im = new THREE.InstancedMesh(leafGeo, M.leaf, n);
  const m4 = new THREE.Matrix4();
  const stems = [];
  for (let i = 0; i < n; i++) {
    let a = (i / n) * PI * 2 + rand() * 0.5;
    let out = V3(Math.cos(a), 0, Math.sin(a));
    if (out.dot(away) < -0.1) out = out.add(away.clone().multiplyScalar(1.2)).normalize();
    const hgt = 0.14 + rand() * 0.2;
    const tip = top.clone().addScaledVector(out, 0.06 + rand() * 0.1).add(V3(0, hgt, 0));
    stems.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(top.clone(), top.clone().add(V3(0, hgt * 0.7, 0)), tip), 6, 0.0035, 5, false));
    const dir = out.clone().multiplyScalar(0.9).add(V3(0, 0.25 - rand() * 0.4, 0));
    leafMatrix(tip, dir, V3(0, 1, 0).add(out.clone().multiplyScalar(0.3)), 0.15 + rand() * 0.09, 0.66, m4);
    im.setMatrixAt(i, m4);
  }
  im.castShadow = true; im.receiveShadow = true; im.userData.noAO = true;
  ctx.leafMeshes.push(im);
  g.add(im, mesh(mergeGeometries(stems), M.stem));
  return g;
}

function paddlePlant(ctx, top, r, away, seed) {
  const { M } = ctx;
  const rand = rng(seed);
  const g = new THREE.Group();
  const n = 10;
  const im = new THREE.InstancedMesh(leafGeo, M.paddle, n);
  const m4 = new THREE.Matrix4();
  const stems = [];
  const baseA = Math.atan2(away.z, away.x);
  for (let i = 0; i < n; i++) {
    const a = baseA + (rand() - 0.5) * 2.6;
    const out = V3(Math.cos(a), 0, Math.sin(a));
    const hgt = 0.55 + rand() * 0.45;
    const lean = 0.06 + rand() * 0.2;
    const tip = top.clone().addScaledVector(out, hgt * lean).add(V3(0, hgt, 0));
    stems.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(top.clone().addScaledVector(out, 0.02), top.clone().addScaledVector(out, 0.03).add(V3(0, hgt * 0.5, 0)), tip), 8, 0.0065, 6, false));
    const dir = out.clone().multiplyScalar(0.35 + rand() * 0.5).add(V3(0, 1, 0));
    const face = V3(-out.z, 0, out.x).multiplyScalar(rand() > 0.5 ? 1 : -1).add(out.clone().multiplyScalar(0.6));
    leafMatrix(tip, dir, face, 0.38 + rand() * 0.16, 0.27, m4);
    im.setMatrixAt(i, m4);
  }
  im.castShadow = true; im.receiveShadow = true; im.userData.noAO = true;
  ctx.leafMeshes.push(im);
  g.add(im, mesh(mergeGeometries(stems), M.stem));
  // two orange flowers
  for (let f = 0; f < 2; f++) {
    const a = baseA + (f ? 0.7 : -0.5);
    const out = V3(Math.cos(a), 0, Math.sin(a));
    const at = top.clone().addScaledVector(out, 0.12).add(V3(0, 0.78 + f * 0.12, 0));
    g.add(rod(top.clone().addScaledVector(out, 0.03), at, 0.005, M.stem, 6));
    const beak = mesh(new THREE.ConeGeometry(0.016, 0.16, 8), M.stem);
    beak.position.copy(at).addScaledVector(out, 0.06); beak.quaternion.setFromUnitVectors(V3(0, 1, 0), out.clone().add(V3(0, 0.15, 0)).normalize());
    g.add(beak);
    for (let p = 0; p < 3; p++) {
      const petal = mesh(new THREE.ConeGeometry(0.008, 0.1, 6), M.flower);
      const pd = out.clone().multiplyScalar(0.4 + p * 0.25).add(V3(0, 1, 0)).normalize();
      petal.position.copy(at).addScaledVector(out, 0.02 + p * 0.02).addScaledVector(pd, 0.04);
      petal.quaternion.setFromUnitVectors(V3(0, 1, 0), pd);
      g.add(petal);
    }
  }
  return g;
}

// ---------------------------------------------------------------- lights and lamps
function buildLamp(g, it, ctx) {
  const { M } = ctx;
  const c = it.circle, y0 = it.y0, [D, , Ht] = it.size;
  const R0 = D / 2, capH = Ht * 0.34, rimY = Ht - capH;
  const lamp = new THREE.Group();
  if (it.lamp === 'orange') {
    const base = cyl(R0 * 0.42, R0 * 0.46, rimY, M.opal, 32, { cast: false });
    base.position.y = rimY / 2;
    lamp.add(base);
    const pl = new THREE.PointLight(0xffdcb4, 1, 0.9, 2);
    pl.position.y = rimY * 0.5;
    addLight(ctx, pl, 'opal', 1);
    lamp.add(pl);
  } else {
    const prof = [[R0 * 0.5, 0], [R0 * 0.52, 0.01], [R0 * 0.44, Ht * 0.08], [R0 * 0.24, Ht * 0.3], [R0 * 0.16, rimY - 0.03], [R0 * 0.2, rimY], [0.001, rimY + 0.002]].map(([x, y]) => new THREE.Vector2(x, y));
    const base = mesh(new THREE.LatheGeometry(prof, 40), M.ceramicBrown, { cast: false });
    lamp.add(base);
  }
  const dome = [new THREE.Vector2(R0 * 0.96, rimY - 0.008), new THREE.Vector2(R0, rimY)];
  for (let k = 1; k <= 14; k++) { const p = (k / 14) * (PI / 2); dome.push(new THREE.Vector2(Math.max(0.001, R0 * Math.cos(p)), rimY + capH * Math.sin(p))); }
  const shade = mesh(new THREE.LatheGeometry(dome, 48), it.lamp === 'orange' ? M.shadeOrange : M.shadeBrown, { cast: false });
  const glow = mesh(new THREE.CircleGeometry(R0 * 0.9, 32), M.lampGlow, { cast: false }); glow.rotation.x = PI / 2; glow.position.y = rimY + 0.012;
  lamp.add(shade, glow);
  lamp.position.set(c.cx, y0, c.cz);
  g.add(lamp);
  const s = new THREE.SpotLight(0xffdcb4, 1, y0 > 0.7 ? 1.0 : 1.6, 1.12, 0.85, 2);
  s.position.set(c.cx, y0 + rimY + 0.004, c.cz);
  s.target.position.set(c.cx, y0 - 1, c.cz);
  s.castShadow = true;
  s.shadow.mapSize.set(512, 512); s.shadow.bias = -0.0008; s.shadow.normalBias = 0.01;
  s.shadow.camera.near = 0.02; s.shadow.camera.far = 2;
  addLight(ctx, s, 'lamp', 1);
  g.add(s, s.target);
}

function buildLantern(g, it, ctx) {
  const { M } = ctx;
  const p = it.pos, r = it.r;
  const ball = mesh(new THREE.SphereGeometry(r, 48, 28), M.paper, { cast: false });
  ball.scale.set(1, 0.94, 1);
  ball.position.set(p.x, p.y, p.z);
  const cap = cyl(0.045, 0.05, 0.02, M.blackPaint, 20, { cast: false }); cap.position.set(p.x, p.y + r * 0.94, p.z);
  const cord = rod(V3(p.x, p.y + r * 0.94, p.z), V3(p.x, H, p.z), 0.003, M.blackPaint, 6, { cast: false });
  const rose = cyl(0.05, 0.05, 0.012, M.skirting, 24, { cast: false }); rose.position.set(p.x, H - 0.006, p.z);
  g.add(ball, cap, cord, rose);
  const l = new THREE.PointLight(0xffcf9c, 1, 0, 2);
  l.position.set(p.x, p.y - 0.02, p.z);
  l.castShadow = true;
  l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.002; l.shadow.normalBias = 0.02;
  l.shadow.camera.near = 0.3; l.shadow.camera.far = 7;
  addLight(ctx, l, 'lantern', 1);
  g.add(l);
}

function buildDisco(g, it, ctx) {
  const { M } = ctx;
  const p = it.pos, r = it.r;
  const ball = mesh(new THREE.SphereGeometry(r, 30, 20), M.mirror, { cast: false });
  ball.position.set(p.x, p.y, p.z);
  ball.name = 'mirrorball';
  g.add(ball);
  ctx.spin.push(ball);
  g.add(rod(V3(p.x, p.y + r, p.z), V3(p.x, H - 0.05, p.z), 0.0025, M.chrome, 6, { cast: false }));
  const motor = cyl(0.035, 0.035, 0.05, M.blackPaint, 20, { cast: false }); motor.position.set(p.x, H - 0.025, p.z);
  g.add(motor);
  // pin spot on the ceiling aimed at the ball
  const sp = V3(2.28, H - 0.06, 1.3);
  const can = cyl(0.026, 0.03, 0.075, M.blackPaint, 20, { cast: false });
  can.position.copy(sp); can.quaternion.setFromUnitVectors(V3(0, 1, 0), sp.clone().sub(V3(p.x, p.y, p.z)).normalize());
  g.add(can);
  const s = new THREE.SpotLight(0xffffff, 1, 0, 0.07, 0.4, 2);
  s.position.copy(sp); s.target.position.set(p.x, p.y, p.z);
  addLight(ctx, s, 'pin', 1);
  g.add(s, s.target);
  const len = sp.distanceTo(V3(p.x, p.y, p.z));
  const beam = mesh(new THREE.ConeGeometry(r * 1.1, len, 24, 1, true), M.beam, { cast: false, receive: false });
  beam.position.copy(sp).add(V3(p.x, p.y, p.z)).multiplyScalar(0.5);
  beam.quaternion.setFromUnitVectors(V3(0, 1, 0), sp.clone().sub(V3(p.x, p.y, p.z)).normalize());
  beam.visible = false;
  ctx.discoOnly.push(beam);
  g.add(beam);
}

// ---------------------------------------------------------------- window end
function buildBench(g, it, { M }) {
  const b = it.box, oak = M.walnut;
  const lw = 0.045, seatY = 0.40;
  for (const x of [b.x0 + lw / 2, b.x1 - lw / 2]) for (const z of [b.z0 + lw / 2, b.z1 - lw / 2]) g.add(boxB(B(x - lw / 2, x + lw / 2, 0, seatY, z - lw / 2, z + lw / 2), oak));
  g.add(boxB(B(b.x0, b.x1, seatY - 0.05, seatY, b.z0, b.z1), oak, { grain: 'x' }));
  g.add(boxB(B(b.x0 + lw, b.x1 - lw, 0.07, 0.09, b.z0 + 0.01, b.z1 - 0.01), oak, { grain: 'x' }));
  const cush = mesh(new RoundedBoxGeometry(b.x1 - b.x0 - 0.01, 0.065, b.z1 - b.z0 - 0.01, 3, 0.025), M.leather);
  metricUV(cush.geometry, 'x');
  cush.position.set((b.x0 + b.x1) / 2, seatY + 0.032, (b.z0 + b.z1) / 2);
  g.add(cush);
  for (const t of [1 / 3, 2 / 3]) {
    const x = b.x0 + (b.x1 - b.x0) * t;
    g.add(boxB(B(x - 0.002, x + 0.002, seatY + 0.064, seatY + 0.066, b.z0 + 0.03, b.z1 - 0.03), M.ceramicBrown, { uv: false, cast: false }));
  }
  // storage underneath: flight case, olive bag, records
  g.add(boxB(B(b.x0 + 0.08, b.x0 + 0.44, 0.09, 0.3, b.z0 + 0.05, b.z1 - 0.05), M.flightCase, { round: 0.01, uv: false }));
  const bag = mesh(new THREE.CapsuleGeometry(0.1, 0.22, 6, 16), M.duffel); bag.rotation.z = PI / 2; bag.scale.set(1, 1, 1.25);
  bag.position.set((b.x0 + b.x1) / 2 + 0.06, 0.19, (b.z0 + b.z1) / 2);
  g.add(bag);
  const recs = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.27, 0.3), [M.paperWhite, M.paperWhite, M.vinylStack, M.vinylStack, M.recordsA[3], M.paperWhite]);
  recs.position.set(b.x1 - 0.2, 0.09 + 0.135, (b.z0 + b.z1) / 2 + 0.03); recs.castShadow = recs.receiveShadow = true;
  g.add(recs);
  // two linen cushions against the window
  for (const [x, rot] of [[b.x0 + 0.22, 0.12], [b.x1 - 0.25, -0.1]]) {
    const c = mesh(new RoundedBoxGeometry(0.36, 0.34, 0.1, 3, 0.045), M.linen);
    c.position.set(x, seatY + 0.065 + 0.15, b.z0 + 0.08); c.rotation.set(-0.22, rot, 0);
    g.add(c);
  }
}

function buildSideTable(g, it, { M }) {
  const c = it.circle, h = it.size[2];
  const top = mesh(new THREE.CylinderGeometry(c.r, c.r, 0.025, 48), M.walnut);
  metricUV(top.geometry, 'z');
  top.position.set(c.cx, h - 0.0125, c.cz);
  g.add(top);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * PI * 2 + 0.4;
    const t = V3(c.cx + Math.cos(a) * c.r * 0.55, h - 0.025, c.cz + Math.sin(a) * c.r * 0.55);
    const f = V3(c.cx + Math.cos(a) * c.r * 0.92, 0, c.cz + Math.sin(a) * c.r * 0.92);
    g.add(rod(f, t, 0.014, M.walnut, 10));
  }
}

function buildBlind(g, it, { M }) {
  const b = it.box, w = b.x1 - b.x0 - 0.06, z = -0.03;
  const drop = b.y1 - b.y0 - 0.04;
  const fab = mesh(new THREE.PlaneGeometry(w, drop), M.linen);
  const uv = fab.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * drop);
  fab.position.set((b.x0 + b.x1) / 2, b.y1 - 0.04 - drop / 2, z);
  const roll = cyl(0.028, 0.028, w + 0.02, M.linen, 20); roll.rotation.z = PI / 2; roll.position.set((b.x0 + b.x1) / 2, b.y1 - 0.03, z - 0.005);
  const bar = cyl(0.009, 0.009, w, M.walnut, 12); bar.rotation.z = PI / 2; bar.position.set((b.x0 + b.x1) / 2, b.y0 + 0.04, z + 0.003);
  const pull = rod(V3((b.x0 + b.x1) / 2, b.y0 + 0.035, z + 0.006), V3((b.x0 + b.x1) / 2, b.y0 - 0.06, z + 0.01), 0.002, M.linen, 6);
  g.add(fab, roll, bar, pull);
}

function buildRug(g, it, { M }) {
  const b = it.box;
  const r = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0), [M.rugSide, M.rugSide, M.rug, M.rugSide, M.rugSide, M.rugSide]);
  r.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
  r.receiveShadow = true;
  g.add(r);
}

function buildRules(g, it, { M }) {
  const b = it.box, L = R.length, xc = (b.x0 + b.x1) / 2;
  g.add(boxB(B(xc - 0.125, xc + 0.125, 1.39, 1.72, L - 0.02, L), M.posterBack, { uv: false }));
  const sign = wallPlane(0.234, 0.314, M.rules, '-z', { cast: false }); sign.position.set(xc, 1.555, L - 0.0205);
  const disp = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.18, 0.07), [M.paperWhite, M.paperWhite, M.paperWhite, M.paperWhite, M.paperWhite, M.paperWhite]);
  disp.position.set(xc, 1.24, L - 0.035); disp.castShadow = disp.receiveShadow = true;
  const front = wallPlane(0.12, 0.17, M.earplugs, '-z', { cast: false }); front.position.set(xc, 1.24, L - 0.0705);
  g.add(sign, disp, front);
}
