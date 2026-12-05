import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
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
    M.ledWash = new THREE.MeshBasicMaterial({ map: t, color: '#ff8a2c', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    M.ledWash.userData.base = new THREE.Color('#ff8a2c');
  }
  M.cut = std({ color: '#2b2927', roughness: 0.95 });
  M.btnGreen = std({ color: '#0a3', emissive: '#22ff66', emissiveIntensity: 0.3, roughness: 0.4 });
  M.btnOrange = std({ color: '#f80', emissive: '#ff8a1a', emissiveIntensity: 0.3, roughness: 0.4 });
  M.btnRed = std({ color: '#a11', emissive: '#ff2222', emissiveIntensity: 0.6, roughness: 0.4 });
  M.ringGreen = std({ color: '#0a3', emissive: '#2bff6a', emissiveIntensity: 1.4, roughness: 0.4 });
  M.ringOrange = std({ color: '#f80', emissive: '#ff8a1a', emissiveIntensity: 1.4, roughness: 0.4 });
  M.rackGlow = std({ color: '#140a04', emissive: '#ff6a1a', emissiveIntensity: 0.6, roughness: 0.8 });
  M.socket = std({ map: socketTexture(), roughness: 0.35 });
  M.smoke = std({ color: '#f4f2ee', roughness: 0.6 });
  M.rugSide = std({ color: '#8d4c3f', roughness: 1 });
  M.flightCase = std({ color: '#161616', roughness: 0.45, metalness: 0.3 });
  M.trunk = std({ color: '#141414', roughness: 0.5, metalness: 0.15 });
  M.strap = std({ color: '#2f2d1f', roughness: 0.85 });
  M.ttBody = std({ color: '#151517', roughness: 0.3, metalness: 0.45 }); // satin plinth that catches edge light, like the mockup decks
  { // the bench cushion: same leather, plus vertex colours that darken the creases
    const L = M.leather;
    M.cushion = addDisco(new THREE.MeshPhysicalMaterial({ color: L.color.clone(), map: L.map, normalMap: L.normalMap, normalScale: L.normalScale.clone(),
      roughnessMap: L.roughnessMap, roughness: L.roughness, clearcoat: L.clearcoat, clearcoatRoughness: L.clearcoatRoughness, vertexColors: true }));
  }
  M.boxBlack = std({ color: '#1d1d1d', roughness: 0.7 });
  M.beam = new THREE.MeshBasicMaterial({ color: '#fff1da', transparent: true, opacity: 0.022, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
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
    switchPlate(M, 0.885, 1.0, L - 0.006, '-z'));

  // records wall (x = W, faces -x)
  const rw = wallFromShape([[-T, 0], [R.step.z0, 0], [R.step.z0, H], [-T, H]], [], [M.cream, M.cut]);
  rw.rotation.y = -PI / 2; rw.position.x = W + T;
  addWall('records', V3(W, 1, 1.6), V3(-1, 0, 0), rw, boxB(B(W - 0.012, W, 0, 0.09, 0, R.step.z0), M.skirting, { grain: 'z' }));

  // entrance step (small pilaster in the corner): single faces like the pier, so its two
  // faces no longer share a plane with each other's cut edges (that flickered as a striped post)
  const stepFace = (pts) => new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))));
  const sa = mesh(stepFace([[R.step.z0, 0], [L, 0], [L, H], [R.step.z0, H]]), M.cream);
  sa.rotation.y = -PI / 2; sa.position.x = R.step.x0;
  addWall('stepA', V3(R.step.x0, 1, (R.step.z0 + L) / 2), V3(-1, 0, 0), sa);
  const sb = mesh(stepFace([[-W, 0], [-R.step.x0, 0], [-R.step.x0, H], [-W, H]]), M.cream);
  sb.rotation.y = PI; sb.position.z = R.step.z0;
  addWall('stepB', V3((R.step.x0 + W) / 2, 1, R.step.z0), V3(0, 0, -1), sb);
  root.add(boxB(B(R.step.x0 + 0.01, W + T, 0, H, R.step.z0 + 0.01, L + T), M.cut, { uv: false, cast: false }));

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
  const p = boxB(B(-0.043, 0.043, -0.043, 0.043, -0.004, 0.004), M.brass, { cast: false }); // brass plate, as in the mockup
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
  const pane = boxB(B(-lw / 2 - 0.21, -lw / 2 + 0.21, 1.31, 1.85, -0.002, 0.047), M.wiredGlass, { uv: false });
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
  // daylight bounce: a soft panel mid-room, facing the window wall, stands in for the daylight the floor
  // and walls throw back onto it (three.js has no bounce light of its own); day mode only
  const bounce = new THREE.RectAreaLight(0xffd8a8, 1, R.width - 0.4, 1.6);
  bounce.position.set(R.width / 2, 1.3, 1.9); bounce.lookAt(R.width / 2, 1.3, 0);
  addLight(ctx, bounce, 'bounce', 1);
  root.add(bounce);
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
  // open black steel frame under the worktop, like the front mockup: only the rack cabinet at the entrance end is closed
  // headphones on a hook at the front
  const hz = b.z0 + len * 0.55, hy = fy - 0.07;
  g.add(rod(V3(D, hy, hz), V3(D + 0.045, hy + 0.01, hz), 0.006, M.steel, 8));
  const band = mesh(new THREE.TorusGeometry(0.075, 0.009, 8, 28, PI), M.rubber);
  band.rotation.y = PI / 2; band.position.set(D + 0.04, hy - 0.075, hz);
  g.add(band);
  for (const s of [-1, 1]) {
    // tapered shell with a soft ear pad on the inside, like closed-back DJ headphones
    const cup = cyl(0.03, 0.04, 0.026, M.gearBody, 24); cup.rotation.x = s * PI / 2;
    cup.position.set(D + 0.04, hy - 0.1, hz + s * 0.082);
    const pad = mesh(new THREE.TorusGeometry(0.031, 0.011, 10, 24), M.rubber);
    pad.position.set(D + 0.04, hy - 0.1, hz + s * 0.064);
    g.add(cup, pad);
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
  for (const [py, mat] of [[680, M.ringGreen], [610, M.ringOrange]]) {
    const [bx, bz] = px2(70, py, 512, 728, w, d);
    const btn = cyl(0.0155, 0.0165, 0.007, M.knob, 24); btn.position.set(bx, bh + 0.004, bz);
    const lit = mesh(new THREE.TorusGeometry(0.0172, 0.0017, 6, 36), mat, { cast: false });
    lit.rotation.x = -PI / 2; lit.position.set(bx, bh + 0.0062, bz);
    g.add(btn, lit);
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
  const cg = new THREE.CylinderGeometry(0.0072, 0.0072, 0.0012, 16);
  const cm = new THREE.InstancedMesh(cg, M.knobTop, knobs.length);
  const pg = new THREE.BoxGeometry(0.0012, 0.0008, 0.0055); pg.translate(0, 0, -0.0035);
  const pm = new THREE.InstancedMesh(pg, M.knobMark, knobs.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = V3(1, 1, 1), up = V3(0, 1, 0);
  knobs.forEach(([x, z], i) => {
    m4.makeTranslation(x, bh + 0.0085, z); km.setMatrixAt(i, m4);
    m4.makeTranslation(x, bh + 0.0176, z); cm.setMatrixAt(i, m4);
    q.setFromAxisAngle(up, ((i * 2.399) % 4.4) - 2.2); m4.compose(V3(x, bh + 0.0184, z), q, one); pm.setMatrixAt(i, m4);
  });
  km.castShadow = true; km.receiveShadow = true; cm.receiveShadow = true;
  g.add(km, cm, pm);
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
  const fh = 0.03, bh = 0.09, top = fh + bh;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    // chunky insulator feet with a silver band, as on the mockup decks
    const fx = sx * (w / 2 - 0.055), fz = sz * (d / 2 - 0.055);
    const f = cyl(0.036, 0.04, fh, M.rubber, 24); f.position.set(fx, fh / 2, fz); g.add(f);
    const band = cyl(0.0405, 0.0405, 0.008, M.chrome, 28); band.position.set(fx, fh * 0.62, fz); g.add(band);
  }
  const body = mesh(new RoundedBoxGeometry(w, bh, d, 3, 0.011), M.ttBody); body.position.y = fh + bh / 2;
  g.add(body, topPlane(w - 0.01, d - 0.01, top + 0.0006, M.ttTop));
  const px = -0.03, pz = 0.0;
  const platter = mesh(new THREE.CylinderGeometry(0.166, 0.166, 0.022, 64), [M.strobe, M.rubber, M.rubber]);
  platter.position.set(px, top + 0.011, pz);
  // the first deck shows the Technics slipmat, the second a record, as in the mockups
  const onTop = it.id.endsWith('-1') ? M.slipmat : M.record;
  const rec = mesh(new THREE.CylinderGeometry(0.1524, 0.1524, 0.002, 64), [M.rubber, onTop, M.rubber]);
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
  // Fine wire basket round the decks and mixer: a back panel and two sides, open at the front (the mockup's cable guard).
  const b = it.box, w = b.z1 - b.z0, h = b.y1 - b.y0, dpt = b.x1 - b.x0, yc = (b.y0 + b.y1) / 2;
  const back = wallPlane(w, h, M.wire, '+x', { uvScale: [w / 0.2, h / 0.2], cast: false });
  back.position.set(b.x0, yc, (b.z0 + b.z1) / 2);
  back.userData.noAO = true;
  g.add(back);
  for (const [z, f] of [[b.z0, '+z'], [b.z1, '-z']]) {
    const s = wallPlane(dpt, h, M.wire, f, { uvScale: [dpt / 0.2, h / 0.2], cast: false });
    s.position.set((b.x0 + b.x1) / 2, yc, z); s.userData.noAO = true;
    g.add(s);
  }
  // frame wire round the top edge and the corner posts
  const r = 0.0028;
  g.add(rod(V3(b.x0, b.y1, b.z0), V3(b.x0, b.y1, b.z1), r, M.wireRod, 6));
  for (const z of [b.z0, b.z1]) {
    g.add(rod(V3(b.x0, b.y1, z), V3(b.x1, b.y1, z), r, M.wireRod, 6));
    g.add(rod(V3(b.x1, b.y0, z), V3(b.x1, b.y1, z), r, M.wireRod, 6));
    g.add(rod(V3(b.x0, b.y0, z), V3(b.x0, b.y1, z), r, M.wireRod, 6));
  }
}

function buildLed(g, it, ctx) {
  const { M } = ctx;
  const b = it.box, len = b.z1 - b.z0, zc = (b.z0 + b.z1) / 2;
  g.add(boxB(B(b.x0, b.x1, b.y0, b.y1, b.z0, b.z1), M.alu, { cast: false, uv: false }));
  g.add(boxB(B(b.x0 + 0.002, b.x1 - 0.002, b.y1, b.y1 + 0.002, b.z0 + 0.01, b.z1 - 0.01), M.ledDiffuser, { cast: false, uv: false }));
  const up = new THREE.RectAreaLight(0xffa048, 1, len - 0.04, 0.02);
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
  const down = new THREE.RectAreaLight(0xffa048, 1, len - 0.04, 0.02);
  orientRect(down, V3(0.5, -1, 0), V3(0, 0, 1)); down.position.set(b.x1 + 0.004, b.y0 - 0.002, zc);
  addLight(ctx, down, 'ledDown', 1);
  g.add(up, down);
}

function buildPhone(g, it, { M }) {
  // phone upright on a desk stand behind the mixer, filming the mix (as in the front mockup)
  const b = it.box, zc = (b.z0 + b.z1) / 2, x = 0.05, y0 = COUNTER.top;
  const foot = cyl(0.045, 0.05, 0.012, M.blackPaint, 24); foot.position.set(x, y0 + 0.006, zc);
  g.add(foot, rod(V3(x, y0 + 0.012, zc), V3(x, 1.2, zc), 0.0075, M.blackPaint, 10));
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), M.blackPaint); ball.position.set(x, 1.205, zc); g.add(ball);
  const phone = new THREE.Group();
  const body = mesh(new RoundedBoxGeometry(0.009, 0.155, 0.076, 2, 0.003), M.gearBody);
  const clamp = boxB(B(-0.008, 0.008, -0.02, 0.02, -0.044, 0.044), M.steel, { uv: false });
  phone.add(body, clamp);
  phone.position.set(x + 0.012, 1.285, zc); phone.rotation.z = -0.12;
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
      blk.position.set(b.x0 + 0.02 + 0.155, y0 + 0.1575, z0 + (cube - lean) / 2);
      blk.castShadow = blk.receiveShadow = true;
      g.add(blk);
      ti++;
    }
  }
}

function buildAmp(g, it, { M }) {
  const b = it.box;
  // walnut case with a brushed silver face, like the mockup's amplifier
  g.add(boxB(B(b.x0, b.x1, b.y0 + 0.01, b.y1, b.z0, b.z1), M.walnut, { grain: 'z' }));
  const face = wallPlane(b.z1 - b.z0 - 0.004, b.y1 - b.y0 - 0.014, M.amp, '-x', { cast: false });
  face.position.set(b.x0 - 0.0015, (b.y0 + b.y1) / 2 + 0.005, (b.z0 + b.z1) / 2);
  g.add(face);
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
  const core = wallPlane(w, h, M.neonCore, '-x', { cast: false, receive: false });
  core.position.set(R.width - 0.017, yc, zc);
  g.add(back, sign, core);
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
  for (const z of hz) g.add(brassHook(M, W - 0.022, 1.615, z));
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
// Classic brass double coat hook: round rose on the rail, a tall upper arm and a short lower arm, ball ends.
function brassHook(M, wx, y, z) {
  const g = new THREE.Group();
  const P = (u, v) => V3(wx - u, y + v, z);
  const arm = (pts, r) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([u, v]) => P(u, v)));
    g.add(mesh(new THREE.TubeGeometry(curve, 24, r, 8, false), M.brass));
    const end = new THREE.Mesh(new THREE.SphereGeometry(r * 1.9, 14, 10), M.brass);
    end.position.copy(curve.getPoint(1)); end.castShadow = true; g.add(end);
  };
  arm([[0, 0], [0.02, 0.004], [0.04, 0.02], [0.052, 0.048], [0.05, 0.075]], 0.0052);
  arm([[0, -0.004], [0.018, -0.018], [0.036, -0.03], [0.052, -0.026], [0.06, -0.01]], 0.0048);
  const rose = cyl(0.017, 0.019, 0.007, M.brass, 20); rose.rotation.z = PI / 2; rose.position.copy(P(0.0035, -0.002));
  g.add(rose);
  return g;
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
  for (let k = 0; k < 7; k++) {
    const z = b.z0 + 0.1 + k * 0.28;
    const r = k % 2 ? 0.062 : 0.07;
    const pot = makePot(M, r, 0.12, k === 3 ? M.potBlack : M.terracotta);
    pot.position.set(b.x0 + 0.11, b.y1, z);
    g.add(pot);
    // long trails at the two ends frame the posters; the three pots over the neon stay short so the sign shows (as in the mockups)
    const trail = k === 0 || k === 6 ? 1.0 + (k ? 0.1 : 0) : k === 1 ? 0.5 : 0.18 + (k % 2) * 0.06;
    // no cast shadows: right against the wall the vines printed hard leaf stencils the mockups do not have
    // the two end pots throw their vines outwards, away from the neon, as in the mockups
    const away = k === 0 ? V3(-1, 0, -0.9).normalize() : k === 6 ? V3(-1, 0, 0.9).normalize() : V3(-1, 0, 0);
    const tp = trailingPlant(ctx, V3(b.x0 + 0.11, b.y1 + 0.11, z), r, rect, away, 8 + (k % 3), trail, 400 + k * 31);
    tp.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    g.add(tp);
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
// a leaf that arches back along its length and folds at the midrib (z is in metres: the leaf frame's normal axis is not scaled)
function curvedLeaf(droop, fold) {
  const g = new THREE.PlaneGeometry(1, 1, 4, 10); g.translate(0, 0.5, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, -droop * y * y + fold * Math.abs(x) * 2); }
  g.computeVertexNormals();
  return g;
}
const paddleGeo = curvedLeaf(0.07, 0.03), monsteraGeo = curvedLeaf(0.035, 0.018);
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
      const size = 0.082 * (1.15 - t * 0.5) * (0.8 + rand() * 0.4);
      leaves.push([p, ldir, face, size]);
    }
  }
  // crown of leaves over the pot
  for (let i = 0; i < 16; i++) {
    const a = rand() * PI * 2; const out = V3(Math.cos(a), 0, Math.sin(a));
    if (out.dot(away) < -0.2) out.add(away).normalize();
    leaves.push([top.clone().addScaledVector(out, potR * 0.4), out.clone().multiplyScalar(0.8).add(V3(0, 0.55 + rand() * 0.3, 0)), V3(0, 1, 0).add(out.clone().multiplyScalar(0.5)), 0.075 + rand() * 0.03]);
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
      ? { x0: R.width - 0.39, x1: R.width, z0: 0.70, z1: 1.92, y: y0 }
      : { x0: 0, x1: COUNTER.depth, z0: R.pier.z1, z1: R.length, y: y0 };
    // the shelf-top pothos trails down the front, clear of the side table, so the table shows beside the bench
    const towards = it.wall === 'records' ? V3(-1, 0, 0.35).normalize() : V3(1, 0, c.cz > 2 ? -0.6 : 0.6).normalize();
    g.add(trailingPlant(ctx, top, r, rect, towards, 8, it.wall === 'records' ? 0.6 : 0.5, Math.round(c.cz * 1000)));
  } else if (it.plant === 'leafy') {
    g.add(leafyPlant(ctx, top, r, away.clone().add(V3(0, 0, 0.8)).normalize(), 77));
  } else if (it.plant === 'paddle') {
    g.add(paddlePlant(ctx, top, r, V3(0.6, 0, 0.8).normalize(), 5));
  }
}

function leafyPlant(ctx, top, r, away, seed) {
  // Monstera: about nine big split leaves on arching stalks, held out and slightly up, like the mockup's counter plant.
  const { M } = ctx;
  const rand = rng(seed);
  const g = new THREE.Group();
  const n = 9;
  const im = new THREE.InstancedMesh(monsteraGeo, M.monstera, n);
  const m4 = new THREE.Matrix4();
  const stems = [];
  for (let i = 0; i < n; i++) {
    let a = (i / n) * PI * 2 + rand() * 0.5;
    let out = V3(Math.cos(a), 0, Math.sin(a));
    if (out.dot(away) < -0.1) out = out.add(away.clone().multiplyScalar(1.2)).normalize();
    const hgt = 0.12 + rand() * 0.22;
    const tip = top.clone().addScaledVector(out, 0.08 + rand() * 0.1).add(V3(0, hgt, 0));
    stems.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(top.clone(), top.clone().add(V3(0, hgt * 0.8, 0)), tip), 6, 0.004, 5, false));
    const dir = out.clone().multiplyScalar(0.95).add(V3(0, 0.35 - rand() * 0.45, 0));
    leafMatrix(tip, dir, V3(0, 1, 0).add(out.clone().multiplyScalar(0.25)), 0.2 + rand() * 0.1, 0.92, m4);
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
  const im = new THREE.InstancedMesh(paddleGeo, M.paddle, n);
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
    leafMatrix(tip, dir, face, 0.4 + rand() * 0.16, 0.33, m4);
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
  const ball = mesh(new THREE.SphereGeometry(r, 48, 32), M.mirror, { cast: false });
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
function cushionGeo(w, h, d, r, seed) {
  // Subdivided rounded block with a soft crown, two worn seat dips and creases running in from the edges,
  // so the light catches folds like the mockup's leather cushion. Vertex colours darken the creases.
  let geo = new THREE.BoxGeometry(w, h, d, 240, 8, 40);
  geo.deleteAttribute('normal'); geo.deleteAttribute('uv');
  geo = mergeVertices(geo);
  const pos = geo.attributes.position, n = pos.count;
  const hx = w / 2, hy = h / 2, hz = d / 2, rand = rng(seed), clamp = THREE.MathUtils.clamp, ss = THREE.MathUtils.smoothstep;
  const creases = [];
  const ns = Math.max(2, Math.round(w / 0.62)), sp = (w - 0.3) / ns; // one worn seat dip per sitter
  const seats = Array.from({ length: ns }, (_, i) => (i - (ns - 1) / 2) * sp);
  for (let i = 0, nc = Math.round(12 * Math.max(1, w / 1.4)); i < nc; i++) creases.push({ x: -hx + 0.05 + rand() * (w - 0.1), a: (rand() - 0.5) * 0.9, len: 0.05 + rand() * 0.12, dep: 0.001 + rand() * 0.0016, front: rand() > 0.25 });
  const col = new Float32Array(n * 3);
  const v = new THREE.Vector3(), q = new THREE.Vector3(), nr = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i);
    q.set(clamp(v.x, -hx + r, hx - r), clamp(v.y, -hy + r, hy - r), clamp(v.z, -hz + r, hz - r));
    nr.subVectors(v, q); const l = nr.length();
    if (l > 1e-6) { nr.divideScalar(l); v.copy(q).addScaledVector(nr, r); } else nr.set(0, 1, 0);
    const up = (v.y + hy) / h, ex = v.x / hx, ez = v.z / hz;
    let dy = 0.01 * (1 - ex ** 4) * (1 - ez ** 4);
    for (const sx of seats) dy -= 0.007 * Math.exp(-(((v.x - sx) / 0.17) ** 2) - (((v.z - 0.02) / 0.13) ** 2));
    let c = 0;
    for (const k of creases) {
      const t = k.front ? hz - v.z : v.z + hz;
      if (t > k.len + 0.03) continue;
      const along = Math.max(0, t);
      const dist = Math.abs(v.x - (k.x + along * Math.tan(k.a)));
      c += k.dep * Math.exp(-((dist / 0.009) ** 2)) * (1 - ss(along, k.len * 0.5, k.len));
    }
    v.y += dy * up;
    v.addScaledVector(nr, -c * up * up);
    pos.setXYZ(i, v.x, v.y, v.z);
    const shade = 1 - Math.min(0.16, c * 70) - 0.07 * (1 - up);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = shade;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  // metric UVs unfolded over the rounded edges, so the leather grain wraps without smearing
  const uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), drop = hy - y;
    uv[i * 2] = x + Math.sign(x) * drop * ss(Math.abs(x), hx - r, hx);
    uv[i * 2 + 1] = z + Math.sign(z) * drop * ss(Math.abs(z), hz - r, hz);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

function trunk(M, x0, x1, z0, z1, h) {
  // black travel trunk with metal edging, corner caps, two latches and a lock (the mockup's under-bench trunk)
  const g = new THREE.Group(), t = 0.004, c = 0.045;
  g.add(boxB(B(x0, x1, 0, h, z0, z1), M.trunk, { round: 0.008, uv: false }));
  for (const y of [0.006, h * 0.64, h - 0.016]) g.add(boxB(B(x0 - t, x1 + t, y, y + 0.012, z1 - 0.012, z1 + t), M.alu, { uv: false, cast: false }));
  for (const [cx, sx] of [[x0, 1], [x1, -1]]) for (const [cy, sy] of [[0, 1], [h, -1]]) for (const [cz, sz] of [[z0, 1], [z1, -1]]) {
    const xa = cx - sx * t, xb = cx + sx * c, ya = cy === 0 ? 0 : cy + t, yb = cy + sy * c, za = cz - sz * t, zb = cz + sz * c;
    g.add(boxB(B(Math.min(xa, xb), Math.max(xa, xb), Math.min(ya, yb), Math.max(ya, yb), Math.min(za, zb), Math.max(za, zb)), M.alu, { uv: false, cast: false }));
  }
  for (const xc of [x0 + (x1 - x0) * 0.24, x1 - (x1 - x0) * 0.24, (x0 + x1) / 2]) g.add(boxB(B(xc - 0.015, xc + 0.015, h * 0.55, h * 0.75, z1, z1 + 0.009), M.chrome, { uv: false, cast: false }));
  return g;
}

function duffel(M, xc, zc, len, rad) {
  // soft olive canvas holdall lying along the bench, with webbing straps round each end and two carry handles
  const g = new THREE.Group();
  const soft = new THREE.Group(); soft.scale.set(1, 0.85, 1.12); soft.position.set(xc, rad * 0.85, zc);
  const body = mesh(new THREE.CapsuleGeometry(rad, len - 2 * rad, 8, 20), M.duffel); body.rotation.z = PI / 2; soft.add(body);
  for (const s of [-1, 1]) { const band = mesh(new THREE.TorusGeometry(rad + 0.002, 0.005, 6, 28), M.strap, { cast: false }); band.rotation.y = PI / 2; band.position.x = s * len * 0.28; soft.add(band); }
  g.add(soft);
  for (const s of [-1, 1]) {
    const hnd = mesh(new THREE.TorusGeometry(0.055, 0.007, 6, 18, PI), M.strap, { cast: false });
    hnd.position.set(xc, rad * 1.7 - 0.004, zc + s * 0.03); hnd.rotation.x = s * 0.35;
    g.add(hnd);
  }
  return g;
}

function buildBench(g, it, { M }) {
  // light oak frame with a puffy creased cognac cushion; the storage sits on the floor underneath, as in the mockup
  const b = { ...it.box, x0: it.box.x0 + 0.002, x1: it.box.x1 - 0.002 }, oak = M.oak, lw = 0.042, seatY = 0.35, ch = 0.11; // runs wall to wall, kept 2 mm off each wall
  for (const x of [b.x0 + lw / 2, b.x1 - lw / 2]) for (const z of [b.z0 + lw / 2, b.z1 - lw / 2]) g.add(boxB(B(x - lw / 2, x + lw / 2, 0, seatY, z - lw / 2, z + lw / 2), oak));
  for (const [z0, z1] of [[b.z0, b.z0 + 0.022], [b.z1 - 0.022, b.z1]]) g.add(boxB(B(b.x0, b.x1, seatY - 0.055, seatY, z0, z1), oak, { grain: 'x' }));
  for (const [x0, x1] of [[b.x0, b.x0 + lw], [b.x1 - lw, b.x1]]) {
    g.add(boxB(B(x0, x1, seatY - 0.055, seatY, b.z0, b.z1), oak, { grain: 'z' }));
    g.add(boxB(B(x0 + 0.008, x1 - 0.008, 0.07, 0.095, b.z0 + lw, b.z1 - lw), oak, { grain: 'z' }));
  }
  g.add(boxB(B(b.x0 + lw, b.x1 - lw, seatY - 0.02, seatY - 0.006, b.z0 + 0.022, b.z1 - 0.022), oak, { grain: 'x' }));
  const cush = mesh(cushionGeo(b.x1 - b.x0 - 0.006, ch, b.z1 - b.z0 - 0.006, 0.04, 17), M.cushion);
  cush.position.set((b.x0 + b.x1) / 2, seatY + ch / 2, (b.z0 + b.z1) / 2);
  g.add(cush);
  g.add(trunk(M, b.x0 + 0.08, b.x0 + 0.41, b.z0 + 0.05, b.z1 - 0.035, 0.25));
  g.add(duffel(M, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2 + 0.01, 0.38, 0.105));
  const recs = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.3), [M.paperWhite, M.paperWhite, M.vinylStack, M.vinylStack, M.recordsA[3], M.paperWhite]);
  recs.position.set(b.x1 - 0.24, 0.14, (b.z0 + b.z1) / 2 + 0.02); recs.castShadow = recs.receiveShadow = true;
  g.add(recs);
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
  const fab = mesh(new THREE.PlaneGeometry(w, drop), M.blind);
  const uv = fab.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * drop);
  fab.position.set((b.x0 + b.x1) / 2, b.y1 - 0.04 - drop / 2, z);
  // woven bamboo blind, mostly rolled up: a fat roll at the bottom of the drop, tied with two cords
  const roll = mesh(new THREE.CylinderGeometry(0.035, 0.035, w + 0.01, 24), M.blind);
  const ruv = roll.geometry.attributes.uv; for (let i = 0; i < ruv.count; i++) ruv.setXY(i, ruv.getX(i) * 0.22, ruv.getY(i) * w);
  roll.rotation.z = PI / 2; roll.position.set((b.x0 + b.x1) / 2, b.y0 + 0.035, z + 0.012);
  const head = boxB(B(b.x0 + 0.02, b.x1 - 0.02, b.y1 - 0.045, b.y1 - 0.005, z - 0.012, z + 0.012), M.blind, { uv: false });
  g.add(fab, roll, head);
  for (const t of [0.22, 0.78]) {
    const x = b.x0 + 0.03 + w * t;
    g.add(rod(V3(x, b.y1 - 0.04, z + 0.014), V3(x, b.y0 + 0.0, z + 0.05), 0.002, M.linen, 6));
  }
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
