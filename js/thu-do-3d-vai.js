/* thu-do-3d-vai.js — bản xem thử: áo 3D "may" bằng Blender (mô phỏng vải), mặc lên người 3D dựng từ webcam,
   vải rủ và lay theo người bằng mô phỏng hạt (Position Based Dynamics). Không dùng máy chủ: mọi thứ chạy trên trình duyệt. */
import * as THREE from './vendor/three.module.js';

const $ = s => document.querySelector(s);
const VER = '1.2.3';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}`;
const MODEL_CDN = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task';

const ITEMS = [
  { id: 15, name: 'Áo khoác cổ đứng khuy đồng', colors: [['nau', '#4a3226'], ['kem', '#ece3cf'], ['den', '#1c1c1e']] },
  { id: 8, name: 'Cardigan len mỏng', colors: [['kem', '#e1dbcc'], ['xam', '#6c6b6c'], ['den', '#1d1d1d']] }
];
let item = ITEMS[0], colorKey = item.colors[0][0];
const opts = { cloth: true, light: true, bg: false, bones: false };

/* ---------- Giao diện ---------- */
function renderPickers() {
  $('#items').innerHTML = ITEMS.map(it => `<button data-id="${it.id}" aria-pressed="${it === item}">${it.name}</button>`).join('');
  $('#colors').innerHTML = item.colors.map(([k, h]) => `<button class="sw" data-k="${k}" style="background:${h}" title="${k}" aria-pressed="${k === colorKey}"></button>`).join('');
}
$('#items').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || +b.dataset.id === item.id) return;
  item = ITEMS.find(i => i.id === +b.dataset.id); colorKey = item.colors[0][0]; renderPickers();
  texReady = false; G = null; mesh.visible = false; status('Đang tải áo 3D…');
  loadGarment().catch(err => status('Không tải được áo 3D: ' + err.message));
});
$('#colors').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; colorKey = b.dataset.k; renderPickers(); loadTexture(); });
for (const [id, k] of [['#tCloth', 'cloth'], ['#tLight', 'light'], ['#tBg', 'bg'], ['#tBones', 'bones']])
  $(id).addEventListener('click', e => { opts[k] = !opts[k]; e.currentTarget.setAttribute('aria-pressed', opts[k]); if (k === 'light') applyLight(); if (k === 'cloth') springs = null; });
const status = t => { $('#status').textContent = t; };
renderPickers();

/* ---------- Three.js: camera trực giao khớp đúng điểm ảnh của video ---------- */
const c3d = $('#c3d');
const renderer = new THREE.WebGLRenderer({ canvas: c3d, alpha: true, antialias: true });
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
let W = 640, H = 480;
const camera = new THREE.OrthographicCamera(0, W, 0, -H, -5000, 5000);
const amb = new THREE.HemisphereLight(0xffffff, 0x8a7f78, 1.0); scene.add(amb);
const sun = new THREE.DirectionalLight(0xffffff, 0); sun.position.set(-.4, .6, 1); scene.add(sun);
const fill = new THREE.DirectionalLight(0xffffff, 0); fill.position.set(.6, -.1, .8); scene.add(fill);
function applyLight() { amb.intensity = opts.light ? .75 : 1.3; sun.intensity = opts.light ? 1.4 : 0; fill.intensity = opts.light ? .35 : 0; }
applyLight();
const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .88, metalness: 0 });
/* thân người ảo (cổ) chỉ ghi chiều sâu: che phần sau cổ áo nằm sau gáy */
const occMat = new THREE.MeshBasicMaterial({ colorWrite: false });
const neckOcc = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20), occMat); neckOcc.renderOrder = -1; scene.add(neckOcc);

/* ---------- Đọc file .glb (áo + khung xương) ---------- */
async function loadGLB(url) {
  const buf = await (await fetch(url)).arrayBuffer(), dv = new DataView(buf);
  const jl = dv.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl)));
  const binOff = 20 + jl + 8;
  const acc = i => {
    const a = json.accessors[i], bv = json.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
    const T = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array, 5121: Uint8Array }[a.componentType];
    return new T(buf.slice(binOff + (bv.byteOffset || 0) + (a.byteOffset || 0), binOff + (bv.byteOffset || 0) + (a.byteOffset || 0) + a.count * n * T.BYTES_PER_ELEMENT));
  };
  const pr = json.meshes[0].primitives[0], sk = json.skins[0];
  return {
    pos: acc(pr.attributes.POSITION), uv: acc(pr.attributes.TEXCOORD_0), idx: acc(pr.indices),
    joints: acc(pr.attributes.JOINTS_0), weights: acc(pr.attributes.WEIGHTS_0), names: sk.joints.map(j => json.nodes[j].name)
  };
}

/* ---------- Toán vector nhỏ ---------- */
const v3 = (x, y, z) => ({ x, y, z });
const add = (a, b) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a, b) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const mul = (a, k) => v3(a.x * k, a.y * k, a.z * k), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const len = a => Math.hypot(a.x, a.y, a.z), norm = a => { const l = len(a) || 1; return mul(a, 1 / l); };
const lerp = (a, b, t) => add(a, mul(sub(b, a), t));

/* ---------- Áo: lưới, hạt mô phỏng, ràng buộc ---------- */
let G = null;            /* dữ liệu áo đã chuẩn bị */
let springs = null;      /* trạng thái mô phỏng vải (null = khởi tạo lại) */
const geo = new THREE.BufferGeometry(), mesh = new THREE.Mesh(geo, mat); mesh.visible = false; scene.add(mesh);
async function loadGarment() {
  const meta = await (await fetch(`img/3d/ao-${item.id}.json`)).json();
  const g = await loadGLB(`img/3d/ao-${item.id}.glb`);
  const n = g.pos.length / 3;
  /* gộp các đỉnh trùng vị trí (đường nối UV) thành 1 hạt */
  const key = i => `${Math.round(g.pos[i * 3] * 2000)},${Math.round(g.pos[i * 3 + 1] * 2000)},${Math.round(g.pos[i * 3 + 2] * 2000)}`;
  const map = new Map(), pid = new Int32Array(n), rest = [];
  for (let i = 0; i < n; i++) { const k = key(i); let p = map.get(k); if (p === undefined) { p = rest.length; map.set(k, p); rest.push(i); } pid[i] = p; }
  const P = rest.length;
  const R = new Float32Array(P * 3), J4 = new Uint8Array(P * 4), W4 = new Float32Array(P * 4);
  rest.forEach((i, p) => { for (let k = 0; k < 3; k++) R[p * 3 + k] = g.pos[i * 3 + k]; for (let k = 0; k < 4; k++) { J4[p * 4 + k] = g.joints[i * 4 + k]; W4[p * 4 + k] = g.weights[i * 4 + k]; } });
  /* cạnh (ràng buộc giữ độ dài vải) + cạnh chéo bỏ 1 (giữ độ cứng uốn) */
  const es = new Set(), edges = [];
  const addE = (a, b) => { if (a === b) return; const k = a < b ? a * P + b : b * P + a; if (es.has(k)) return; es.add(k); edges.push(a, b); };
  for (let t = 0; t < g.idx.length; t += 3) { const a = pid[g.idx[t]], b = pid[g.idx[t + 1]], c = pid[g.idx[t + 2]]; addE(a, b); addE(b, c); addE(c, a); }
  const nb = Array.from({ length: P }, () => []); for (let e = 0; e < edges.length; e += 2) { nb[edges[e]].push(edges[e + 1]); nb[edges[e + 1]].push(edges[e]); }
  const bend = []; const bs = new Set();
  for (let a = 0; a < P; a++) for (const b of nb[a]) for (const c of nb[b]) if (c > a && !nb[a].includes(c)) { const k = a * P + c; if (!bs.has(k)) { bs.add(k); bend.push(a, c); } }
  const restLen = e => Math.hypot(R[e[0] * 3] - R[e[1] * 3], R[e[0] * 3 + 1] - R[e[1] * 3 + 1], R[e[0] * 3 + 2] - R[e[1] * 3 + 2]);
  const EL = new Float32Array(edges.length / 2).map((_, i) => restLen([edges[i * 2], edges[i * 2 + 1]]));
  const BL = new Float32Array(bend.length / 2).map((_, i) => restLen([bend[i * 2], bend[i * 2 + 1]]));
  /* độ "bám" của từng hạt: vai, cổ, đầu tay áo bám chặt; xuống gấu và cổ tay thì lỏng dần để vải rủ, lay */
  const j = meta.joints, yS = j.shL[1], yHem = Math.min(...Array.from({ length: P }, (_, p) => R[p * 3 + 1]));
  const pin = new Float32Array(P);
  const names = g.names;
  for (let p = 0; p < P; p++) {
    const y = R[p * 3 + 1]; let w = 0, wt = 0;
    for (let k = 0; k < 4; k++) { const nm = names[J4[p * 4 + k]], ww = W4[p * 4 + k]; if (nm === 'than') wt += ww; }
    const tTorso = Math.max(0, Math.min(1, (yS - .03 - y) / (yS - .03 - yHem)));      /* 0 ở vai → 1 ở gấu */
    const pT = 1 - .9 * Math.pow(tTorso, .7);
    /* tay áo: theo khoảng cách tới vai */
    const side = R[p * 3] > 0 ? 'L' : 'R', sh = j['sh' + side], wr = j['wr' + side];
    const ds = Math.hypot(R[p * 3] - sh[0], y - sh[1], R[p * 3 + 2] - sh[2]), L = Math.hypot(wr[0] - sh[0], wr[1] - sh[1], wr[2] - sh[2]);
    const pS = 1 - .75 * Math.max(0, Math.min(1, (ds - .08) / (L - .08)));
    w = wt * pT + (1 - wt) * pS; pin[p] = Math.max(.08, Math.min(1, w));
  }
  /* toạ độ khớp lúc may (mét, trục Y lên) */
  const JV = {}; for (const k in j) JV[k] = v3(...j[k]);
  JV.hipC = lerp(JV.hipL, JV.hipR, .5); JV.shC = lerp(JV.shL, JV.shR, .5);
  /* lưới hiển thị */
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2));
  geo.setIndex(new THREE.BufferAttribute(g.idx, 1));
  G = { meta, P, n, pid, R, J4, W4, names, edges: new Uint32Array(edges), EL, bend: new Uint32Array(bend), BL, pin, JV };
  springs = null;
  await loadTexture();
  status(`Đã tải áo 3D: ${P} điểm vải, ${g.idx.length / 3} tam giác`);
}
let texReady = false;
async function loadTexture() {
  const tex = await new THREE.TextureLoader().loadAsync(`img/3d/ao-${item.id}-${colorKey}.png`);
  tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  if (mat.map) mat.map.dispose(); mat.map = tex; mat.needsUpdate = true; texReady = true;
  if (!running) idle();
}

/* ---------- Biến đổi khung: từ tư thế lúc may → tư thế người trên webcam ---------- */
/* Ma trận affine 3x4 dạng { m: [9], t: v3 }, áp lên điểm p: m·p + t */
const apply = (M, p) => v3(M.m[0] * p.x + M.m[1] * p.y + M.m[2] * p.z + M.t.x, M.m[3] * p.x + M.m[4] * p.y + M.m[5] * p.z + M.t.y, M.m[6] * p.x + M.m[7] * p.y + M.m[8] * p.z + M.t.z);
const applyV = (M, p) => v3(M.m[0] * p.x + M.m[1] * p.y + M.m[2] * p.z, M.m[3] * p.x + M.m[4] * p.y + M.m[5] * p.z, M.m[6] * p.x + M.m[7] * p.y + M.m[8] * p.z);
function inv3(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C || 1e-9;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}
const mm = (a, b) => [0, 1, 2].flatMap(r => [0, 1, 2].map(c => a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]));
const cols = (x, y, z) => [x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z];
/* phép quay nhỏ nhất đưa hướng a về hướng b */
function rotAB(a, b) {
  a = norm(a); b = norm(b); const v = cross(a, b), c = dot(a, b);
  if (c < -.999) return [-1, 0, 0, 0, -1, 0, 0, 0, 1];
  const k = 1 / (1 + c), [x, y, z] = [v.x, v.y, v.z];
  return [x * x * k + c, x * y * k - z, x * z * k + y, y * x * k + z, y * y * k + c, y * z * k - x, z * x * k - y, z * y * k + x, z * z * k + c];
}
/* Từ khớp hiện tại (px) → ma trận cho từng xương: than, canhtayL, cangtayL, canhtayR, cangtayR */
function boneMats(C) {
  const r = G.JV;
  const Xr = sub(r.shL, r.shR), Yr = sub(r.shC, r.hipC), Zr = v3(0, 0, 1);
  const X = sub(C.shL, C.shR), Y = sub(C.shC, C.hipC);
  const s = len(X) / len(Xr);                                  /* số px cho 1 mét */
  let Z = norm(cross(X, Y)); if (Z.z < 0) Z = mul(Z, -1); Z = mul(Z, s);
  const mT = mm(cols(X, Y, Z), inv3(cols(Xr, Yr, Zr)));
  const T = { m: mT, t: sub(C.hipC, applyV({ m: mT }, r.hipC)) };
  const out = { than: T, s };
  for (const sd of ['L', 'R']) {
    const chain = [['canhtay' + sd, 'sh' + sd, 'el' + sd], ['cangtay' + sd, 'el' + sd, 'wr' + sd]];
    let prev = T;
    for (const [name, a, b] of chain) {
      const dr = applyV(T, sub(r[b], r[a]));                  /* hướng xương lúc may sau khi theo thân */
      const head = C[a] || apply(prev, r[a]);
      const dc = C[b] ? sub(C[b], head) : applyV(prev, sub(r[b], r[a]));
      const Rm = rotAB(dr, dc);
      const m = mm(Rm, mT);
      /* kéo dài/thu ngắn theo trục xương cho khớp chiều dài tay */
      const k = Math.max(.6, Math.min(1.6, len(dc) / (len(dr) || 1))), u = norm(dc);
      const S = [1 + (k - 1) * u.x * u.x, (k - 1) * u.x * u.y, (k - 1) * u.x * u.z, (k - 1) * u.y * u.x, 1 + (k - 1) * u.y * u.y, (k - 1) * u.y * u.z, (k - 1) * u.z * u.x, (k - 1) * u.z * u.y, 1 + (k - 1) * u.z * u.z];
      const m2 = mm(S, m);
      out[name] = prev = { m: m2, t: sub(head, applyV({ m: m2 }, r[a])) };
    }
  }
  return out;
}

/* ---------- Mô phỏng vải (Position Based Dynamics) ---------- */
let X = null, Xp = null, TG = null;
function simulate(B, C, dt) {
  const { P, R, J4, W4, names, edges, EL, bend, BL, pin } = G, s = B.s;
  if (!springs || !X || X.length !== P * 3) { X = new Float32Array(P * 3); Xp = new Float32Array(P * 3); TG = new Float32Array(P * 3); springs = { fresh: true }; }
  const Ms = names.map(nm => B[nm]);
  /* 1) vị trí đích = áo bám theo xương (skinning) */
  for (let p = 0; p < P; p++) {
    let x = 0, y = 0, z = 0; const q = v3(R[p * 3], R[p * 3 + 1], R[p * 3 + 2]);
    for (let k = 0; k < 4; k++) { const w = W4[p * 4 + k]; if (w <= 0) continue; const v = apply(Ms[J4[p * 4 + k]], q); x += v.x * w; y += v.y * w; z += v.z * w; }
    TG[p * 3] = x; TG[p * 3 + 1] = y; TG[p * 3 + 2] = z;
  }
  if (springs.fresh || !opts.cloth) { X.set(TG); Xp.set(TG); springs.fresh = false; return X; }
  /* 2) quán tính + trọng lực */
  const h = Math.min(dt, 1 / 20), gy = -9.8 * s * h * h, damp = .92;
  for (let i = 0; i < P * 3; i += 3) {
    const vx = (X[i] - Xp[i]) * damp, vy = (X[i + 1] - Xp[i + 1]) * damp, vz = (X[i + 2] - Xp[i + 2]) * damp;
    Xp[i] = X[i]; Xp[i + 1] = X[i + 1]; Xp[i + 2] = X[i + 2];
    X[i] += vx; X[i + 1] += vy + gy; X[i + 2] += vz;
  }
  /* 3) kéo về đích theo độ bám + giữ độ dài vải + tránh xuyên vào người */
  const T = B.than, Ti = { m: inv3(T.m) }; Ti.t = mul(applyV(Ti, T.t), -1);
  const r = G.JV, maxOff = .07 * s;
  for (let it = 0; it < 4; it++) {
    for (let p = 0; p < P; p++) {
      const i = p * 3, a = pin[p] * (it === 0 ? 1 : .35);
      X[i] += (TG[i] - X[i]) * a; X[i + 1] += (TG[i + 1] - X[i + 1]) * a; X[i + 2] += (TG[i + 2] - X[i + 2]) * a;
    }
    const relax = (E, L, k) => {
      for (let e = 0; e < E.length; e += 2) {
        const a = E[e] * 3, b = E[e + 1] * 3, dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2];
        const d = Math.hypot(dx, dy, dz) || 1e-6, L0 = L[e >> 1] * s, f = (d - L0) / d * .5 * k;
        const wa = 1 - pin[E[e]] * .8, wb = 1 - pin[E[e + 1]] * .8, ws = wa + wb || 1;
        X[a] += dx * f * 2 * wa / ws; X[a + 1] += dy * f * 2 * wa / ws; X[a + 2] += dz * f * 2 * wa / ws;
        X[b] -= dx * f * 2 * wb / ws; X[b + 1] -= dy * f * 2 * wb / ws; X[b + 2] -= dz * f * 2 * wb / ws;
      }
    };
    relax(edges, EL, .9); relax(bend, BL, .25);
    /* va chạm thân người: hình elip đứng trong hệ toạ độ thân lúc may */
    for (let p = 0; p < P; p++) {
      const i = p * 3, q = apply(Ti, v3(X[i], X[i + 1], X[i + 2]));
      if (q.y > r.shL[1] - .02 || q.y < .78) continue;
      const hw = .185, hd = .125, ex = q.x / hw, ez = q.z / hd, e2 = ex * ex + ez * ez;
      if (e2 < 1 && e2 > 1e-6 && Math.abs(q.x) < .2) {
        const f = 1 / Math.sqrt(e2), np = apply(T, v3(q.x * f, q.y, q.z * f)); X[i] = np.x; X[i + 1] = np.y; X[i + 2] = np.z;
      }
      /* không lệch quá xa vị trí bám */
      const dx = X[i] - TG[i], dy = X[i + 1] - TG[i + 1], dz = X[i + 2] - TG[i + 2], d = Math.hypot(dx, dy, dz);
      if (d > maxOff) { const k = maxOff / d; X[i] = TG[i] + dx * k; X[i + 1] = TG[i + 1] + dy * k; X[i + 2] = TG[i + 2] + dz * k; }
    }
  }
  return X;
}
function updateMesh(Xs) {
  const pa = geo.attributes.position.array, { pid, n } = G;
  for (let v = 0; v < n; v++) { const p = pid[v] * 3; pa[v * 3] = Xs[p]; pa[v * 3 + 1] = Xs[p + 1]; pa[v * 3 + 2] = Xs[p + 2]; }
  geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
}

/* ---------- Khi chưa bật camera: xoay áo 3D để xem ---------- */
let idleOn = false;
function idle() {
  if (idleOn || running || !G) return; idleOn = true;
  const cv = $('#cVideo'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#3a3034'); gr.addColorStop(1, '#171214'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
  renderer.setSize(W, H, false); camera.right = W; camera.bottom = -H; camera.updateProjectionMatrix();
  const t0 = performance.now();
  const step = () => {
    if (running) { idleOn = false; return; }
    requestAnimationFrame(step);
    if (!G) return;
    const a = (performance.now() - t0) / 1000 * .6, s = 520, cx = W / 2, cy = -H * .5;
    const r = G.JV, P = G.P, Xs = new Float32Array(P * 3), c = Math.cos(a), sn = Math.sin(a);
    for (let p = 0; p < P; p++) { const x0 = G.R[p * 3], y0 = G.R[p * 3 + 1] - 1.2, z0 = G.R[p * 3 + 2]; Xs[p * 3] = cx + (x0 * c + z0 * sn) * s; Xs[p * 3 + 1] = cy + y0 * s; Xs[p * 3 + 2] = (-x0 * sn + z0 * c) * s; }
    updateMesh(Xs); mesh.visible = true; neckOcc.visible = false; renderer.render(scene, camera);
  };
  step();
}
loadGarment().catch(e => status('Không tải được áo 3D: ' + e.message));

/* ---------- Webcam + MediaPipe ---------- */
let lmk = null, stream = null, running = false;
async function fetchBytes(url) { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return new Uint8Array(await r.arrayBuffer()); }
async function loadModel() {
  status('Đang tải mô hình nhận dáng…');
  let vision, base;
  try { vision = await import('../mp/vision_bundle.mjs'); base = new URL('../mp/wasm', import.meta.url).href; }
  catch { vision = await import(CDN + '/vision_bundle.mjs'); base = CDN + '/wasm'; }
  let model; try { model = await fetchBytes('mp/pose_landmarker_full.task'); } catch { model = await fetchBytes(MODEL_CDN); }
  const fs = await vision.FilesetResolver.forVisionTasks(base);
  const mk = delegate => vision.PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetBuffer: model, delegate }, runningMode: 'VIDEO', numPoses: 1, outputSegmentationMasks: true });
  try { lmk = await mk('GPU'); } catch { lmk = await mk('CPU'); }
}
$('#camBtn').addEventListener('click', async () => {
  if (running) { stop(); return; }
  try {
    if (!lmk) await loadModel();
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
  } catch (e) { status('Không bật được camera hoặc tải mô hình: ' + (e.message || e)); return; }
  video.srcObject = stream; await video.play(); running = true; $('#camBtn').textContent = 'Tắt camera'; status('Đứng vào khung, thấy đầu và hai vai');
  oe = null; springs = null; loop();
});
function stop() { running = false; stream?.getTracks().forEach(t => t.stop()); stream = null; $('#camBtn').textContent = 'Bật camera'; status('Đã tắt camera'); }
const video = document.createElement('video'); video.playsInline = true; video.muted = true;

/* Lọc One Euro: đứng yên thì mượt, di chuyển thì bám ngay */
let oe = null;
function smooth(lm) {
  const t = performance.now() / 1000;
  if (!oe || t - oe.t > .5) { oe = { t, s: lm.map(p => ({ x: p.x, y: p.y, z: p.z, dx: 0, dy: 0, dz: 0 })) }; return lm.map(p => ({ ...p })); }
  const dt = Math.max(1 / 120, t - oe.t); oe.t = t;
  const al = fc => 1 / (1 + 1 / (2 * Math.PI * fc * dt)), ad = al(1.2);
  return lm.map((p, i) => {
    const q = oe.s[i];
    for (const [k, dk, zc] of [['x', 'dx', 0], ['y', 'dy', 0], ['z', 'dz', 1]]) {
      const v = (p[k] - q[k]) / dt; q[dk] += (v - q[dk]) * ad;
      const a = al((zc ? .6 : 1.0) + (zc ? 6 : 18) * Math.abs(q[dk])); q[k] += (p[k] - q[k]) * a;
    }
    const lead = Math.min(dt, 1 / 30) * .5;
    return { ...p, x: q.x + q.dx * lead, y: q.y + q.dy * lead, z: q.z };
  });
}

/* Vùng người (mặt nạ), lật gương cho khớp hình hiển thị */
let maskArr = null, maskCv = null, maskImg = null;
function buildMask(src) {
  if (!maskCv || maskCv.width !== W || maskCv.height !== H) { maskCv = document.createElement('canvas'); maskCv.width = W; maskCv.height = H; maskImg = maskCv.getContext('2d').createImageData(W, H); maskArr = new Float32Array(W * H); }
  const d32 = new Uint32Array(maskImg.data.buffer);
  for (let y = 0; y < H; y++) { const r = y * W; for (let x = 0; x < W; x++) { const j = r + W - 1 - x, v = maskArr[j] * .3 + src[r + x] * .7; maskArr[j] = v; d32[j] = ((Math.min(255, v * 255) | 0) << 24) | 0xffffff; } }
  maskCv.getContext('2d').putImageData(maskImg, 0, 0);
}
function measureShoulders(C, u, sw) {
  const at = (x, y) => { x = Math.round(x); y = Math.round(y); return x < 1 || y < 0 || x >= W - 1 || y >= H ? -1 : maskArr[y * W + x]; };
  const walk = s => { let miss = 0; for (let d = 0; d < sw * 1.3; d++) { const v = at(C.x + u.x * d * s, C.y + u.y * d * s); if (v < 0) return null; if (v < .5) { if (++miss >= 3) return d - 2; } else miss = 0; } return null; };
  const l = walk(-1), r = walk(1); let w;
  if (l != null && r != null) w = l + r; else if (l != null) w = 2 * l; else if (r != null) w = 2 * r; else return null;
  return w > sw * 1.02 && w < sw * 2 ? w : null;
}
let wSm = null;


const cVideo = $('#cVideo'), cTop = $('#cTop'), snap = document.createElement('canvas');
let fpsT = [], tPrev = 0;
function loop() {
  if (!running) return;
  requestAnimationFrame(loop);
  if (!video.videoWidth || video.readyState < 2) return;
  const now = performance.now();
  if (video.videoWidth !== W || video.videoHeight !== H || snap.width !== W || snap.height !== H) {
    W = video.videoWidth; H = video.videoHeight;
    for (const c of [cVideo, cTop, snap]) { c.width = W; c.height = H; }
    renderer.setSize(W, H, false); camera.right = W; camera.bottom = -H; camera.updateProjectionMatrix();
  }
  /* 1 khung hình dùng chung cho mọi bước */
  snap.getContext('2d').drawImage(video, 0, 0, W, H);
  const res = lmk.detectForVideo(snap, now), raw = res.landmarks?.[0], mk = res.segmentationMasks?.[0];
  if (mk) { buildMask(mk.getAsFloat32Array()); mk.close?.(); }
  const vx = cVideo.getContext('2d');
  vx.save(); vx.setTransform(-1, 0, 0, 1, W, 0);
  if (opts.bg && maskCv) { vx.filter = 'blur(10px)'; vx.drawImage(snap, 0, 0); vx.filter = 'none'; }
  else vx.drawImage(snap, 0, 0);
  vx.restore();
  if (opts.bg && maskCv) {
    const t = cTop.getContext('2d'); t.clearRect(0, 0, W, H); t.save(); t.setTransform(-1, 0, 0, 1, W, 0); t.drawImage(snap, 0, 0); t.restore();
    t.globalCompositeOperation = 'destination-in'; t.drawImage(maskCv, 0, 0); t.globalCompositeOperation = 'source-over'; vx.drawImage(cTop, 0, 0);
  }
  const top = cTop.getContext('2d'); top.clearRect(0, 0, W, H);
  fpsT.push(now); while (now - fpsT[0] > 1000) fpsT.shift(); $('#fps').textContent = `${fpsT.length} hình/giây`;
  const dt = tPrev ? Math.min(.1, (now - tPrev) / 1000) : 1 / 30; tPrev = now;
  const visible = i => raw && (raw[i].visibility ?? 1) > .5;
  if (!raw || !visible(11) || !visible(12) || !G || !texReady) { mesh.visible = neckOcc.visible = false; renderer.render(scene, camera); status('Đứng vào khung, thấy đầu và hai vai'); oe = null; springs = null; return; }
  const lm = smooth(raw.map(p => ({ ...p, x: 1 - p.x })));
  /* khớp hiện tại trong không gian 3D (px, trục Y hướng lên, Z hướng về camera) */
  const g = i => v3(lm[i].x * W, -lm[i].y * H, -lm[i].z * W * .45);
  const ok = i => (lm[i].visibility ?? 1) > .5;
  const C = { shL: g(11), shR: g(12) };
  C.shC = lerp(C.shL, C.shR, .5);
  const swp = Math.hypot(C.shL.x - C.shR.x, C.shL.y - C.shR.y);
  if (ok(23) && ok(24) && lm[23].y < 1.15 && lm[24].y < 1.15) { C.hipL = g(23); C.hipR = g(24); C.hipC = lerp(C.hipL, C.hipR, .5); }
  else {                                                    /* ngồi gần: ước lượng hông từ vai */
    const u = norm(v3(C.shL.x - C.shR.x, C.shL.y - C.shR.y, 0)); let dn = v3(u.y, -u.x, 0); if (dn.y > 0) dn = mul(dn, -1);
    C.hipC = add(C.shC, mul(dn, swp * .47 / .36)); C.hipC.z = C.shC.z;
  }
  for (const [k, i] of [['elL', 13], ['elR', 14], ['wrL', 15], ['wrR', 16]]) if (ok(i)) C[k] = g(i);
  if (!C.elL) delete C.wrL; if (!C.elR) delete C.wrR;
  const B = boneMats(C);
  updateMesh(simulate(B, C, dt)); mesh.visible = true;
  /* cổ ảo che phần sau cổ áo */
  const up = norm(sub(C.shC, C.hipC)), s = B.s;
  neckOcc.visible = true; neckOcc.scale.set(.06 * s, .16 * s, .05 * s);
  neckOcc.position.set(C.shC.x + up.x * .1 * s, C.shC.y + up.y * .1 * s, C.shC.z - .02 * s);
  neckOcc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(up.x, up.y, up.z));
  if (opts.light) { const L = lumaOf(snap); sun.intensity = .7 + L * 1.3; amb.intensity = .45 + L * .7; }
  renderer.render(scene, camera);
  drawHead(top, lm); drawHands(top, lm);
  if (opts.bones) drawBones(top, lm);
  status(`Đang mặc thử: ${item.name}`);
}
const lc = document.createElement('canvas'); lc.width = 16; lc.height = 12;
function lumaOf(src) { const x = lc.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, 16, 12); const d = x.getImageData(0, 0, 16, 12).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]; return s / (d.length / 4) / 255; }
const hc = document.createElement('canvas');
function drawHead(ctx, lm) {
  if (!maskCv) return;
  const g = i => ({ x: lm[i].x * W, y: lm[i].y * H, v: lm[i].visibility ?? 1 });
  const eL = g(2), eR = g(5), mL = g(9), mR = g(10), ea = g(7), eb = g(8); if (Math.min(eL.v, eR.v) < .5) return;
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const e = mid(eL, eR), mo = mid(mL, mR), dv = { x: mo.x - e.x, y: mo.y - e.y };
  const chin = { x: mo.x + dv.x * 1.1, y: mo.y + dv.y * 1.1 }, top = { x: e.x - dv.x * 2.4, y: e.y - dv.y * 2.4 };
  const rx = Math.max(Math.hypot(ea.x - eb.x, ea.y - eb.y), Math.hypot(eL.x - eR.x, eL.y - eR.y) * 2) * .75;
  const c = mid(top, chin), ry = Math.hypot(chin.x - top.x, chin.y - top.y) / 2, ang = Math.atan2(dv.y, dv.x) - Math.PI / 2;
  hc.width = W; hc.height = H; const x = hc.getContext('2d');
  x.save(); x.beginPath(); x.ellipse(c.x, c.y, rx, ry, ang, 0, Math.PI * 2); x.clip(); x.setTransform(-1, 0, 0, 1, W, 0); x.drawImage(snap, 0, 0); x.restore();
  x.globalCompositeOperation = 'destination-in'; x.drawImage(maskCv, 0, 0); ctx.drawImage(hc, 0, 0);
}
const hd = document.createElement('canvas');
function drawHands(ctx, lm) {
  for (const [w, p, i] of [[15, 17, 19], [16, 18, 20]]) {
    const a = lm[w], b = lm[p], c = lm[i]; if ((a.visibility ?? 1) < .5) continue;
    const cx = (a.x + b.x + c.x) / 3 * W, cy = (a.y + b.y + c.y) / 3 * H;
    const r = Math.round(Math.max(Math.hypot((c.x - a.x) * W, (c.y - a.y) * H), Math.hypot((b.x - a.x) * W, (b.y - a.y) * H)) * 1.1 + 6);
    const x0 = Math.max(0, Math.round(cx - r)), y0 = Math.max(0, Math.round(cy - r)), x1 = Math.min(W, Math.round(cx + r)), y1 = Math.min(H, Math.round(cy + r));
    const bw = x1 - x0, bh = y1 - y0; if (bw < 4 || bh < 4) continue;
    hd.width = bw; hd.height = bh; const t = hd.getContext('2d', { willReadFrequently: true });
    t.setTransform(-1, 0, 0, 1, bw, 0); t.drawImage(snap, W - x1, y0, bw, bh, 0, 0, bw, bh); t.setTransform(1, 0, 0, 1, 0, 0);
    const id = t.getImageData(0, 0, bw, bh), d = id.data, ax = a.x * W, ay = a.y * H, fx = c.x * W - ax, fy = c.y * H - ay, fl = (fx * fx + fy * fy) || 1;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const k = (y * bw + x) * 4, R = d[k], G = d[k + 1], B = d[k + 2];
      const cr = 128 + .5 * R - .4187 * G - .0813 * B, cb = 128 - .1687 * R - .3313 * G + .5 * B;
      const dist = Math.hypot(x0 + x - cx, y0 + y - cy) / r, fwd = ((x0 + x - ax) * fx + (y0 + y - ay) * fy) / fl;
      d[k + 3] = fwd > -.1 && cr > 136 && cr < 180 && cb > 80 && cb < 132 && R > 60 && R > B && dist < 1 ? Math.round(255 * Math.min(1, (1 - dist) * 4)) : 0;
    }
    t.putImageData(id, 0, 0); ctx.drawImage(hd, x0, y0);
  }
}
function drawBones(ctx, lm) {
  const g = i => [lm[i].x * W, lm[i].y * H];
  ctx.strokeStyle = 'rgba(80,255,180,.9)'; ctx.lineWidth = 3;
  for (const [a, b] of [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]]) { ctx.beginPath(); ctx.moveTo(...g(a)); ctx.lineTo(...g(b)); ctx.stroke(); }
  ctx.fillStyle = '#fff'; for (const i of [11, 12, 13, 14, 15, 16, 23, 24]) { ctx.beginPath(); ctx.arc(...g(i), 4, 0, 7); ctx.fill(); }
}
window.__3d = { THREE, scene, opts, ITEMS };
