/* thu-ao-3d.js — thử áo thun 3D "may" bằng Blender lên người trên webcam (hoặc ảnh).
   Áo là mô hình 3D thật (vải đã mô phỏng rủ trên ma-nơ-canh, có độ dày, nếp nhăn, bóng đổ nướng sẵn) gắn khung xương:
   hông, ngực, 2 bắp tay. MediaPipe Pose cho 33 điểm cơ thể kèm độ sâu -> xoay/uốn khung xương -> áo uốn theo người.
   Thêm: cẳng tay và bàn tay thật được vẽ đè lên áo khi đưa ra trước, ánh sáng lấy theo phòng, bóng cổ áo.
   Không dùng máy chủ: mọi thứ chạy trên trình duyệt. */
import * as THREE from './vendor/three.module.js';

const $ = s => document.querySelector(s);
const VER = '1.2.3';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}`;
const MODEL_CDN = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task';
const FILE = 'img/3d/ao-7-3d';
const SIZES = [['S', .93], ['M', 1], ['L', 1.06], ['XL', 1.12]];
const NAMES = { xam: 'xám tro', be: 'be', trang: 'trắng', den: 'đen' };
const opts = { light: true, hands: true, sway: true, bones: false };
let meta = null, colorKey = 'xam', size = SIZES[1];

/* ---------- Toán vector nhỏ ---------- */
const v3 = (x, y, z) => ({ x, y, z });
const add = (a, b) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a, b) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const mul = (a, k) => v3(a.x * k, a.y * k, a.z * k), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const len = a => Math.hypot(a.x, a.y, a.z), norm = a => { const l = len(a) || 1; return mul(a, 1 / l); };
const lerp = (a, b, t) => add(a, mul(sub(b, a), t));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth01 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/* ma trận 3x3 (hàng) + tịnh tiến: { m, t } */
const applyV = (M, p) => v3(M.m[0] * p.x + M.m[1] * p.y + M.m[2] * p.z, M.m[3] * p.x + M.m[4] * p.y + M.m[5] * p.z, M.m[6] * p.x + M.m[7] * p.y + M.m[8] * p.z);
const apply = (M, p) => add(applyV(M, p), M.t);
function inv3(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C || 1e-9;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}
const mm = (a, b) => [0, 1, 2].flatMap(r => [0, 1, 2].map(c => a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]));
const cols = (x, y, z) => [x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z];
function rotAB(a, b) {                                     /* phép quay nhỏ nhất đưa hướng a về hướng b */
  a = norm(a); b = norm(b); const v = cross(a, b), c = dot(a, b);
  if (c < -.999) return [-1, 0, 0, 0, -1, 0, 0, 0, 1];
  const k = 1 / (1 + c), { x, y, z } = v;
  return [x * x * k + c, x * y * k - z, x * z * k + y, y * x * k + z, y * y * k + c, y * z * k - x, z * x * k - y, z * y * k + x, z * z * k + c];
}

/* ---------- Giao diện ---------- */
function renderPickers() {
  $('#colors').innerHTML = meta.colors.map(k => `<button class="sw" data-k="${k}" style="background:${meta.hex[k]}" title="${NAMES[k] || k}" aria-pressed="${k === colorKey}"></button>`).join('');
  $('#sizes').innerHTML = SIZES.map(s => `<button data-s="${s[0]}" aria-pressed="${s === size}">${s[0]}</button>`).join('');
  $('#colorName').textContent = NAMES[colorKey] || colorKey;
}
$('#colors').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; colorKey = b.dataset.k; renderPickers(); loadTexture(); });
$('#sizes').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; size = SIZES.find(s => s[0] === b.dataset.s); renderPickers(); });
for (const [id, k] of [['#tLight', 'light'], ['#tHands', 'hands'], ['#tSway', 'sway'], ['#tBones', 'bones']])
  $(id).addEventListener('click', e => { opts[k] = !opts[k]; e.currentTarget.setAttribute('aria-pressed', opts[k]); });
const status = t => { $('#status').textContent = t; };

/* ---------- Three.js: camera trực giao khớp đúng điểm ảnh của khung hình ---------- */
const c3d = $('#c3d');
const renderer = new THREE.WebGLRenderer({ canvas: c3d, alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
let W = 640, H = 480;
const camera = new THREE.OrthographicCamera(0, W, 0, -H, -5000, 5000);
const hemi = new THREE.HemisphereLight(0xffffff, 0x6f6660, .9); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-.35, .7, 1); scene.add(sun);
const fill = new THREE.DirectionalLight(0xffffff, .35); fill.position.set(.7, -.2, .7); scene.add(fill);
const mat = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, roughness: .92, metalness: 0, sheen: .35, sheenRoughness: .8, sheenColor: new THREE.Color(0xffffff) });
/* cổ ảo: chỉ ghi chiều sâu, che phần sau cổ áo nằm sau gáy */
const occMat = new THREE.MeshBasicMaterial({ colorWrite: false });
/* thân người ảo (đặt bên trong áo, chỉ ghi chiều sâu): che mặt trong của lưng áo và cổ áo sau, như người thật đang mặc */
const BODY = [[1.30, .16, .095], [1.36, .17, .098], [1.42, .16, .086], [1.46, .10, .07], [1.49, .062, .056], [1.66, .058, .058]];
const BSEG = 28, bodyRest = [];
for (let i = 0; i < BODY.length; i++) for (let j = 0; j < BSEG; j++) { const a = j / BSEG * Math.PI * 2, [y, hw, hd] = BODY[i]; bodyRest.push(v3(hw * Math.cos(a), y, hd * Math.sin(a) + (y > 1.45 ? -.01 : 0))); }
const bodyGeo = new THREE.BufferGeometry(), bIdx = [];
for (let i = 0; i < BODY.length - 1; i++) for (let j = 0; j < BSEG; j++) { const a = i * BSEG + j, b = i * BSEG + (j + 1) % BSEG; bIdx.push(a, b, b + BSEG, a, b + BSEG, a + BSEG); }
bodyGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bodyRest.length * 3), 3)); bodyGeo.setIndex(bIdx);
const neckOcc = new THREE.Mesh(bodyGeo, occMat); neckOcc.renderOrder = -1; neckOcc.visible = false; neckOcc.frustumCulled = false; scene.add(neckOcc);
occMat.side = THREE.DoubleSide;
const geo = new THREE.BufferGeometry(), mesh = new THREE.Mesh(geo, mat); mesh.visible = false; scene.add(mesh);

/* ---------- Đọc file .glb (áo + khung xương) ---------- */
async function loadGLB(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const buf = await r.arrayBuffer(), dv = new DataView(buf);
  const jl = dv.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl)));
  const binOff = 20 + jl + 8;
  const acc = i => {
    const a = json.accessors[i], bv = json.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
    const T = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array, 5121: Uint8Array }[a.componentType];
    const o = binOff + (bv.byteOffset || 0) + (a.byteOffset || 0);
    return new T(buf.slice(o, o + a.count * n * T.BYTES_PER_ELEMENT));
  };
  const pr = json.meshes[0].primitives[0], sk = json.skins[0];
  return { pos: acc(pr.attributes.POSITION), uv: acc(pr.attributes.TEXCOORD_0), idx: acc(pr.indices),
    joints: acc(pr.attributes.JOINTS_0), weights: acc(pr.attributes.WEIGHTS_0), names: sk.joints.map(j => json.nodes[j].name) };
}

let G = null;
async function loadGarment() {
  meta = await (await fetch(FILE + '.json')).json(); renderPickers();
  const g = await loadGLB(FILE + '.glb'), n = g.pos.length / 3;
  /* gộp các đỉnh trùng vị trí (đường nối UV) thành 1 điểm -> pháp tuyến liền, không lộ đường nối */
  const map = new Map(), pid = new Int32Array(n); let P = 0;
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(g.pos[i * 3] * 4000)},${Math.round(g.pos[i * 3 + 1] * 4000)},${Math.round(g.pos[i * 3 + 2] * 4000)}`;
    let p = map.get(k); if (p === undefined) { p = P++; map.set(k, p); } pid[i] = p;
  }
  const R = new Float32Array(P * 3), J4 = new Uint8Array(P * 4), W4 = new Float32Array(P * 4);
  for (let i = 0; i < n; i++) { const p = pid[i]; for (let k = 0; k < 3; k++) R[p * 3 + k] = g.pos[i * 3 + k]; for (let k = 0; k < 4; k++) { J4[p * 4 + k] = g.joints[i * 4 + k]; W4[p * 4 + k] = g.weights[i * 4 + k]; } }
  const tri = new Uint32Array(g.idx.length); for (let t = 0; t < g.idx.length; t++) tri[t] = pid[g.idx[t]];
  /* độ "lay" của từng điểm: vai/cổ bám chặt, gấu áo và cửa tay có quán tính */
  const j = meta.joints, yS = j.shL[1];
  const sway = new Float32Array(P);
  for (let p = 0; p < P; p++) {
    const y = R[p * 3 + 1], x = Math.abs(R[p * 3]);
    sway[p] = .55 * smooth01(yS - .15, meta.hem + .02, y) * (x < .26 ? 1 : 0) + .4 * smooth01(.27, .36, x) * smooth01(yS - .05, yS - .25, y);
  }
  const JV = {}; for (const k in j) JV[k] = v3(...j[k]);
  JV.hipC = lerp(JV.hipL, JV.hipR, .5); JV.shC = lerp(JV.shL, JV.shR, .5);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2));
  geo.setIndex(new THREE.BufferAttribute(g.idx, 1));
  G = { P, n, pid, R, J4, W4, names: g.names, tri, sway, JV, X: null, NP: new Float32Array(P * 3) };
  await loadTexture();
  status(`Đã tải áo 3D: ${P.toLocaleString('vi')} điểm, ${(g.idx.length / 3).toLocaleString('vi')} tam giác`);
}
let texReady = false;
async function loadTexture() {
  const tex = await new THREE.TextureLoader().loadAsync(`${FILE}-${colorKey}.jpg`);
  tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  if (mat.map) mat.map.dispose(); mat.map = tex; mat.needsUpdate = true; texReady = true;
  mat.sheenColor.set(colorKey === 'den' ? 0x8a8a96 : 0xffffff); mat.sheen = colorKey === 'den' ? .8 : .3;
}

/* ---------- Khung xương: từ tư thế lúc may -> tư thế người trong khung hình ---------- */
function boneMats(C) {
  const r = G.JV, f = size[1] * fit.f;
  const Xr = sub(r.shL, r.shR), Yr = sub(r.shC, r.hipC);
  const X = sub(C.shL, C.shR), Y = sub(C.shC, C.hipC);
  const s = len(X) / len(Xr);                                   /* số điểm ảnh cho 1 mét */
  let Zd = norm(cross(X, Y)); if (Zd.z < 0) Zd = mul(Zd, -1);
  /* ngực: trục ngang theo 2 vai, trục dọc theo vai-hông, cỡ áo nới rộng theo chiều ngang và chiều sâu */
  const cx = r.shC.x, mT0 = mm(cols(mul(X, f), Y, mul(Zd, s * f)), inv3(cols(Xr, Yr, v3(0, 0, 1))));
  const nguc = { m: mT0, t: sub(C.hipC, applyV({ m: mT0 }, v3(cx, r.hipC.y, 0))) };
  /* hông: xoay theo 2 hông (nếu thấy), cùng tỉ lệ với ngực */
  let hong = nguc;
  if (C.hipL) {
    const Xh = sub(C.hipL, C.hipR), Xhr = sub(r.hipL, r.hipR);
    let Xn = norm(v3(Xh.x, Xh.y, Xh.z * .6)); Xn = mul(Xn, len(Xhr) * s * f);
    let Zh = norm(cross(Xn, Y)); if (Zh.z < 0) Zh = mul(Zh, -1);
    const mH = mm(cols(Xn, Y, mul(Zh, s * f)), inv3(cols(Xhr, Yr, v3(0, 0, 1))));
    hong = { m: mH, t: sub(C.hipC, applyV({ m: mH }, r.hipC)) };
  }
  /* nâng/hạ cả áo theo đỉnh vai thật đo từ hình */
  const lift = mul(norm(Y), fit.lift * s); nguc.t = add(nguc.t, lift); if (hong !== nguc) hong.t = add(hong.t, lift);
  const out = { hong, nguc, s };
  for (const sd of ['L', 'R']) {
    const dr = applyV(nguc, sub(r['el' + sd], r['sh' + sd]));   /* hướng bắp tay lúc may sau khi theo thân */
    const head = apply(nguc, r['sh' + sd]);
    /* không thấy khuỷu: coi như tay thả xuôi dọc thân */
    let dc = C['el' + sd] ? sub(C['el' + sd], C['sh' + sd]) : add(mul(norm(sub(C.hipC, C.shC)), 1), mul(norm(sub(C['sh' + sd], C.shC)), .25));
    const m = mm(rotAB(dr, dc), nguc.m);
    out['canhtay' + sd] = { m, t: sub(head, applyV({ m }, r['sh' + sd])) };
  }
  return out;
}

/* ---------- Áp khung xương lên áo + lay nhẹ theo quán tính ---------- */
function skin(B, dt, fresh) {
  const { P, R, J4, W4, names, sway } = G, Ms = names.map(nm => B[nm]);
  if (!G.X || fresh) G.X = null;
  const T = new Float32Array(P * 3);
  for (let p = 0; p < P; p++) {
    const q = v3(R[p * 3], R[p * 3 + 1], R[p * 3 + 2]); let x = 0, y = 0, z = 0;
    for (let k = 0; k < 4; k++) { const w = W4[p * 4 + k]; if (w <= 0) continue; const v = apply(Ms[J4[p * 4 + k]], q); x += v.x * w; y += v.y * w; z += v.z * w; }
    T[p * 3] = x; T[p * 3 + 1] = y; T[p * 3 + 2] = z;
  }
  if (!G.X || !opts.sway) { G.X = T; return T; }
  const X = G.X;
  for (let p = 0; p < P; p++) {
    const k = 1 - Math.pow(sway[p] * .7, dt * 30);          /* sway 0: bám ngay; sway lớn: trễ vài khung hình rồi đuổi theo */
    for (let c = 0; c < 3; c++) X[p * 3 + c] += (T[p * 3 + c] - X[p * 3 + c]) * k;
  }
  return X;
}
function updateMesh(Xs) {
  const { pid, n, tri, P, NP } = G, pa = geo.attributes.position.array, na = geo.attributes.normal.array;
  NP.fill(0);
  for (let t = 0; t < tri.length; t += 3) {                 /* pháp tuyến tính trên lưới đã gộp (không lộ đường nối UV) */
    const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
    const ux = Xs[b] - Xs[a], uy = Xs[b + 1] - Xs[a + 1], uz = Xs[b + 2] - Xs[a + 2], vx = Xs[c] - Xs[a], vy = Xs[c + 1] - Xs[a + 1], vz = Xs[c + 2] - Xs[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const o of [a, b, c]) { NP[o] += nx; NP[o + 1] += ny; NP[o + 2] += nz; }
  }
  for (let v = 0; v < n; v++) {
    const p = pid[v] * 3, l = Math.hypot(NP[p], NP[p + 1], NP[p + 2]) || 1;
    pa[v * 3] = Xs[p]; pa[v * 3 + 1] = Xs[p + 1]; pa[v * 3 + 2] = Xs[p + 2];
    na[v * 3] = NP[p] / l; na[v * 3 + 1] = NP[p + 1] / l; na[v * 3 + 2] = NP[p + 2] / l;
  }
  geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true; geo.computeBoundingSphere();
}
function resize(w, h) {
  W = w; H = h;
  for (const c of [cVideo, cTop, snap]) { c.width = W; c.height = H; }
  renderer.setSize(W, H, false); camera.right = W; camera.bottom = -H; camera.updateProjectionMatrix();
  $('#stage').style.aspectRatio = `${W} / ${H}`;
}

/* ---------- Khi chưa có người: áo 3D tự xoay để xem mọi phía ---------- */
let mode = 'idle';
function idleFrame(t) {
  const vx = cVideo.getContext('2d'), gr = vx.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#3a3034'); gr.addColorStop(1, '#171214'); vx.fillStyle = gr; vx.fillRect(0, 0, W, H);
  cTop.getContext('2d').clearRect(0, 0, W, H);
  const a = Math.sin(t / 1000 * .5) * 1.2, s = H * 1.05, cx = W / 2, cy = -H * .52, P = G.P, Xs = new Float32Array(P * 3), c = Math.cos(a), sn = Math.sin(a);
  for (let p = 0; p < P; p++) { const x0 = G.R[p * 3], y0 = G.R[p * 3 + 1] - 1.2, z0 = G.R[p * 3 + 2]; Xs[p * 3] = cx + (x0 * c + z0 * sn) * s; Xs[p * 3 + 1] = cy + y0 * s; Xs[p * 3 + 2] = (-x0 * sn + z0 * c) * s; }
  hemi.intensity = .9; sun.intensity = 1.6; sun.position.set(-.35, .7, 1);
  updateMesh(Xs); mesh.visible = true; neckOcc.visible = false; renderer.render(scene, camera);
}

/* ---------- Nguồn hình: webcam hoặc ảnh ---------- */
let lmk = null, stream = null, img = null;
async function fetchBytes(url) { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return new Uint8Array(await r.arrayBuffer()); }
async function loadModel() {
  if (lmk) return;
  status('Đang tải mô hình nhận dáng…');
  let vision, base;
  try { vision = await import('../mp/vision_bundle.mjs'); base = new URL('../mp/wasm', import.meta.url).href; }
  catch { vision = await import(CDN + '/vision_bundle.mjs'); base = CDN + '/wasm'; }
  let model; try { model = await fetchBytes('mp/pose_landmarker_full.task'); } catch { model = await fetchBytes(MODEL_CDN); }
  const fs = await vision.FilesetResolver.forVisionTasks(base);
  const mk = delegate => vision.PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetBuffer: model, delegate }, runningMode: 'VIDEO', numPoses: 1, outputSegmentationMasks: true });
  try { lmk = await mk('GPU'); } catch { lmk = await mk('CPU'); }
}
const video = document.createElement('video'); video.playsInline = true; video.muted = true;
$('#camBtn').addEventListener('click', async () => {
  if (mode === 'cam') { stopCam(); return; }
  try {
    await loadModel();
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  } catch (e) { status('Không bật được camera hoặc tải mô hình: ' + (e.message || e)); return; }
  video.srcObject = stream; await video.play(); mode = 'cam'; img = null; $('#camBtn').textContent = 'Tắt camera'; status('Đứng vào khung, thấy đầu và hai vai'); reset();
});
function stopCam() { stream?.getTracks().forEach(t => t.stop()); stream = null; mode = 'idle'; $('#camBtn').textContent = 'Bật camera'; status('Đã tắt camera'); resize(640, 480); }
async function usePhoto(url) {
  await loadModel();
  const im = new Image(); im.src = url; await im.decode();
  if (stream) stopCam();
  img = im; mode = 'photo'; reset(); status('Đang dò dáng người trong ảnh…');
}
$('#photoIn').addEventListener('change', e => { const f = e.target.files[0]; if (f) usePhoto(URL.createObjectURL(f)).catch(err => status('Không mở được ảnh: ' + err.message)); });

/* Lọc One Euro: đứng yên thì mượt, di chuyển thì bám ngay */
let oe = null;
function smoothLm(lm, t) {
  if (!oe || t - oe.t > .5) { oe = { t, s: lm.map(p => ({ x: p.x, y: p.y, z: p.z, dx: 0, dy: 0, dz: 0 })) }; return lm.map(p => ({ ...p })); }
  const dt = Math.max(1 / 120, t - oe.t); oe.t = t;
  const al = fc => 1 / (1 + 1 / (2 * Math.PI * fc * dt)), ad = al(1.2);
  return lm.map((p, i) => {
    const q = oe.s[i];
    for (const [k, dk, zc] of [['x', 'dx', 0], ['y', 'dy', 0], ['z', 'dz', 1]]) {
      const v = (p[k] - q[k]) / dt; q[dk] += (v - q[dk]) * ad;
      const a = al((zc ? .6 : 1.0) + (zc ? 6 : 18) * Math.abs(q[dk])); q[k] += (p[k] - q[k]) * a;
    }
    return { ...p, x: q.x, y: q.y, z: q.z };
  });
}
function reset() { oe = null; if (G) G.X = null; tPrev = 0; fit.n = 0; }
/* Đo người thật từ mặt nạ: bề ngang ngang vai (gồm cả bắp vai) và đỉnh vai cao hơn điểm khớp vai bao nhiêu */
function measureFit(C) {
  if (!maskA) return;
  const s3 = len(sub(C.shL, C.shR)) / .37; if (!(s3 > 1)) return;
  const at = (x, y) => { x = Math.round(x); y = Math.round(-y); return x < 0 || y < 0 || x >= W || y >= H ? -1 : maskA[y * W + x]; };
  const walk = (p, u, max) => { let miss = 0; for (let d = 0; d < max; d++) { const v = at(p.x + u.x * d, p.y + u.y * d); if (v < 0) return null; if (v < .5) { if (++miss >= 3) return d - 2; } else miss = 0; } return null; };
  let across = norm(v3(C.shL.x - C.shR.x, C.shL.y - C.shR.y, 0)), down = v3(across.y, -across.x, 0); if (down.y > 0) down = mul(down, -1);
  const P = add(C.shC, mul(down, .03 * s3));
  const l = walk(P, mul(across, -1), C.sw * 1.4), r = walk(P, across, C.sw * 1.4);
  let w = null; if (l != null && r != null) w = l + r; else if (l != null) w = 2 * l; else if (r != null) w = 2 * r;
  const ups = ['shL', 'shR'].map(k => walk(C[k], mul(down, -1), .25 * s3)).filter(v => v != null);
  const k = fit.n < 5 ? .5 : .12; fit.n++;
  if (w && w > C.sw * 1.0 && w < C.sw * 2.2) fit.f += (clamp(w / (.49 * s3), .85, 1.2) - fit.f) * k;     /* vai áo (gồm đầu tay áo) vừa phủ kín bề ngang vai thật */
  if (ups.length) { const top = ups.reduce((a, b) => a + b, 0) / ups.length / s3; fit.lift += (clamp(top - .045, -.03, .09) - fit.lift) * k; }
}

/* Mặt nạ người (để vẽ tay thật đè lên áo) */
let maskCv = null, maskImg = null, maskA = null;
const fit = { f: 1, lift: 0, n: 0 };
function buildMask(src, mirror) {
  if (!maskCv || maskCv.width !== W || maskCv.height !== H) { maskCv = document.createElement('canvas'); maskCv.width = W; maskCv.height = H; maskImg = maskCv.getContext('2d').createImageData(W, H); maskA = new Float32Array(W * H); }
  const d32 = new Uint32Array(maskImg.data.buffer);
  for (let y = 0; y < H; y++) { const r = y * W; for (let x = 0; x < W; x++) { const j = mirror ? r + W - 1 - x : r + x; maskA[j] = src[r + x]; d32[j] = ((Math.min(255, src[r + x] * 320) | 0) << 24) | 0xffffff; } }
  maskCv.getContext('2d').putImageData(maskImg, 0, 0);
}

/* Ánh sáng theo phòng: độ sáng, màu và hướng sáng ước lượng từ khung hình */
const lightCv = document.createElement('canvas'); lightCv.width = 32; lightCv.height = 24;
const L = { lum: .5, col: [1, 1, 1], dir: -.35 };
function estimateLight(C) {
  const x = lightCv.getContext('2d', { willReadFrequently: true }); x.drawImage(cVideo, 0, 0, 32, 24);
  const d = x.getImageData(0, 0, 32, 24).data; let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  const n = d.length / 4; r /= n * 255; g /= n * 255; b /= n * 255;
  const lum = .3 * r + .59 * g + .11 * b, m = Math.max(r, g, b) || 1;
  /* hướng sáng: so độ sáng 2 bên mặt/cổ (dưới tai một chút) */
  const side = sx => { const px = clamp(Math.round((C.shC.x + sx * C.sw * .18) / W * 32), 0, 31), py = clamp(Math.round((-C.shC.y - C.sw * .45) / H * 24), 0, 23), i = (py * 32 + px) * 4; return d[i] + d[i + 1] + d[i + 2]; };
  const lft = side(-1), rgt = side(1), dir = clamp((rgt - lft) / (lft + rgt + 1) * 3, -.9, .9);
  const k = .15; L.lum += (lum - L.lum) * k; L.dir += (dir - L.dir) * k; L.col = L.col.map((c, i) => c + ([r, g, b][i] / m - c) * k);
}
function applyLight() {
  if (!opts.light) { hemi.color.set(0xffffff); hemi.intensity = .9; sun.intensity = 1.6; sun.position.set(-.35, .7, 1); return; }
  const tint = new THREE.Color(.82 + .18 * L.col[0], .82 + .18 * L.col[1], .82 + .18 * L.col[2]);
  hemi.color.copy(tint); hemi.intensity = .18 + .5 * L.lum;
  sun.color.copy(tint); sun.intensity = 1.3 + 2.6 * L.lum; sun.position.set(L.dir * .8 - .45, .85, .6);
  fill.intensity = .2 + .3 * L.lum;
}

/* ---------- Vòng lặp chính ---------- */
const cVideo = $('#cVideo'), cTop = $('#cTop'), snap = document.createElement('canvas');
let fpsT = [], tPrev = 0, lastC = null;
function frame(now) {
  requestAnimationFrame(frame);
  fpsT.push(now); while (now - fpsT[0] > 1000) fpsT.shift(); $('#fps').textContent = `${fpsT.length} hình/giây`;
  if (!G || !texReady) return;
  if (mode === 'idle') { if (W !== 640 || H !== 480) resize(640, 480); idleFrame(now); return; }
  const src = mode === 'cam' ? video : img, sw = src.videoWidth || src.naturalWidth, sh = src.videoHeight || src.naturalHeight;
  if (!sw || (mode === 'cam' && video.readyState < 2)) return;
  const k = Math.min(1, 960 / Math.max(sw, sh)), w = Math.round(sw * k), h = Math.round(sh * k);
  if (w !== W || h !== H) resize(w, h);
  const mirror = mode === 'cam';
  snap.getContext('2d').drawImage(src, 0, 0, W, H);
  const res = lmk.detectForVideo(snap, now), raw = res.landmarks?.[0], mk = res.segmentationMasks?.[0];
  if (mk) { buildMask(mk.getAsFloat32Array(), mirror); mk.close?.(); }
  const vx = cVideo.getContext('2d');
  vx.save(); if (mirror) vx.setTransform(-1, 0, 0, 1, W, 0); vx.drawImage(snap, 0, 0); vx.restore();
  const top = cTop.getContext('2d'); top.clearRect(0, 0, W, H);
  const dt = tPrev ? Math.min(.1, (now - tPrev) / 1000) : 1 / 30; tPrev = now;
  const vis = i => raw && (raw[i].visibility ?? 1) > .5;
  if (!raw || !vis(11) || !vis(12)) { mesh.visible = neckOcc.visible = false; renderer.render(scene, camera); status('Đứng vào khung, thấy đầu và hai vai'); reset(); return; }
  /* webcam lật gương: đổi trái/phải để khung xương vẫn là phép quay (không lật áo) */
  let lm = raw.map(p => ({ ...p, x: mirror ? 1 - p.x : p.x }));
  if (mirror) { const sw2 = [[11, 12], [13, 14], [15, 16], [17, 18], [19, 20], [21, 22], [23, 24], [7, 8]]; const c = lm.slice(); for (const [a, b] of sw2) { lm[a] = c[b]; lm[b] = c[a]; } }
  lm = smoothLm(lm, now / 1000);
  const g = i => v3(lm[i].x * W, -lm[i].y * H, -lm[i].z * W * .3);
  const ok = i => (lm[i].visibility ?? 1) > .5;
  const C = { shL: g(11), shR: g(12), lm }; C.shC = lerp(C.shL, C.shR, .5);
  C.sw = Math.hypot(C.shL.x - C.shR.x, C.shL.y - C.shR.y);
  if (ok(23) && ok(24) && lm[23].y < 1.2 && lm[24].y < 1.2) { C.hipL = g(23); C.hipR = g(24); C.hipC = lerp(C.hipL, C.hipR, .5); }
  else {                                                    /* ngồi gần: ước lượng hông từ vai */
    const u = norm(v3(C.shL.x - C.shR.x, C.shL.y - C.shR.y, 0)); let dn = v3(u.y, -u.x, 0); if (dn.y > 0) dn = mul(dn, -1);
    C.hipC = add(C.shC, mul(dn, C.sw * .48 / .37)); C.hipC.z = C.shC.z;
  }
  /* giới hạn xoay người theo độ sâu (độ sâu từ webcam chỉ là ước lượng) */
  const dz = C.shL.z - C.shR.z, maxDz = C.sw * .55; if (Math.abs(dz) > maxDz) { const e = (Math.abs(dz) - maxDz) / 2 * Math.sign(dz); C.shL.z -= e; C.shR.z += e; }
  for (const [kk, i] of [['elL', 13], ['elR', 14], ['wrL', 15], ['wrR', 16], ['ixL', 19], ['ixR', 20]]) if (ok(i)) C[kk] = g(i);
  measureFit(C);
  const B = boneMats(C);
  updateMesh(skin(B, dt, false)); mesh.visible = true;
  /* bóng cổ áo đổ lên cổ (vẽ dưới lớp áo) */
  const s = B.s, up = norm(sub(C.shC, C.hipC)), nk = add(C.shC, mul(up, .06 * s));
  const gx = vx.createRadialGradient(nk.x, -nk.y, 0, nk.x, -nk.y, .09 * s);
  gx.addColorStop(0, 'rgba(0,0,0,.28)'); gx.addColorStop(1, 'rgba(0,0,0,0)');
  vx.save(); vx.translate(nk.x, -nk.y); vx.scale(1, .55); vx.translate(-nk.x, nk.y); vx.fillStyle = gx; vx.fillRect(nk.x - .1 * s, -nk.y - .1 * s, .2 * s, .2 * s); vx.restore();
  /* cổ ảo che phần sau cổ áo */
  { const pa = bodyGeo.attributes.position.array; for (let i = 0; i < bodyRest.length; i++) { const q = apply(B.nguc, bodyRest[i]); pa[i * 3] = q.x; pa[i * 3 + 1] = q.y; pa[i * 3 + 2] = q.z; }
    bodyGeo.attributes.position.needsUpdate = true; neckOcc.visible = true; }
  estimateLight(C); applyLight();
  renderer.render(scene, camera);
  /* cẳng tay + bàn tay thật vẽ đè lên áo khi ở phía trước thân: chỉ lấy điểm ảnh màu da (so với da mặt) trong vùng tay */
  if (opts.hands && maskCv) drawHands(top, C, s);
  if (opts.bones) drawBones(top, C);
  lastC = C;
  status(`Đang mặc thử: ${meta.name} · màu ${NAMES[colorKey]} · size ${size[0]}`);
  window.__thuAo = { ok: true, frames: (window.__thuAo?.frames || 0) + 1, W, H, s: B.s, fit: { ...fit }, sw: C.sw };
}
const handCv = document.createElement('canvas');
function skinRef(lm) {                                     /* màu da tham chiếu: vùng má và mũi */
  const x = cVideo.getContext('2d', { willReadFrequently: true });
  const pts = [lm[0], lerp(lm[0], lm[2], .5), lerp(lm[0], lm[5], .5), lerp(lm[9], lm[2], .5), lerp(lm[10], lm[5], .5)];
  let cr = 0, cb = 0, n = 0;
  for (const p of pts) {
    const px = clamp(Math.round(p.x * W) - 2, 0, W - 5), py = clamp(Math.round(p.y * H) - 2, 0, H - 5), d = x.getImageData(px, py, 5, 5).data;
    for (let i = 0; i < d.length; i += 4) { const [Y, Cr, Cb] = ycc(d[i], d[i + 1], d[i + 2]); if (Y > 40) { cr += Cr; cb += Cb; n++; } }
  }
  return n ? { cr: cr / n, cb: cb / n } : null;
}
const ycc = (r, g, b) => [.299 * r + .587 * g + .114 * b, 128 + .5 * r - .4187 * g - .0813 * b, 128 - .1687 * r - .3313 * g + .5 * b];
let skin0 = null;
function drawHands(top, C, s) {
  const torsoZ = (C.shL.z + C.shR.z) / 2; let x0 = W, y0 = H, x1 = 0, y1 = 0;
  top.save(); top.beginPath(); let any = false;
  for (const sd of ['L', 'R']) {
    const el = C['el' + sd], wr = C['wr' + sd]; if (!el || !wr) continue;
    if (wr.z < torsoZ - .05 * s) continue;                 /* tay ở sau lưng: để áo che */
    const a = lerp(el, wr, .02), ix = C['ix' + sd] ? C['ix' + sd] : add(wr, mul(sub(wr, el), .35)), tip = add(ix, mul(norm(sub(ix, wr)), .04 * s));
    capsule(top, a, wr, .06 * s); capsule(top, wr, tip, .075 * s); any = true;
    for (const p of [a, wr, tip]) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, -p.y); y1 = Math.max(y1, -p.y); }
  }
  if (!any || !C.lm) { top.restore(); return; }
  const ref = skinRef(C.lm); if (ref) skin0 = skin0 ? { cr: skin0.cr * .9 + ref.cr * .1, cb: skin0.cb * .9 + ref.cb * .1 } : ref;
  if (!skin0) { top.restore(); return; }
  top.clip(); top.drawImage(cVideo, 0, 0);
  top.globalCompositeOperation = 'destination-in'; top.drawImage(maskCv, 0, 0); top.globalCompositeOperation = 'source-over';
  top.restore();
  /* giữ lại điểm màu da (độ lệch màu nhỏ so với da mặt), mép mềm */
  const m = .08 * s, bx = clamp(Math.floor(x0 - m), 0, W - 1), by = clamp(Math.floor(y0 - m), 0, H - 1);
  const bw = clamp(Math.ceil(x1 + m), 1, W) - bx, bh = clamp(Math.ceil(y1 + m), 1, H) - by;
  if (bw < 2 || bh < 2) return;
  const im = top.getImageData(bx, by, bw, bh), d = im.data, A = new Float32Array(bw * bh), Bf = new Float32Array(bw * bh);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    if (d[i + 3] < 90) continue;                            /* chỉ lấy chỗ chắc chắn là người */
    const [Y, Cr, Cb] = ycc(d[i], d[i + 1], d[i + 2]);
    const dist = Math.hypot(Cr - skin0.cr, (Cb - skin0.cb) * 1.2);
    A[j] = Y < 35 ? 0 : 1 - smooth01(10, 20, dist);
  }
  /* làm mờ rồi lấy ngưỡng: bỏ lấm tấm (dây vợt, vải có màu gần da), giữ mảng tay liền, mép mềm */
  const R = 2;
  for (let y = 0; y < bh; y++) { let acc = 0; for (let x = -R; x < bw + R; x++) { if (x + R < bw) acc += A[y * bw + x + R]; if (x - R - 1 >= 0) acc -= A[y * bw + x - R - 1]; if (x >= 0 && x < bw) Bf[y * bw + x] = acc; } }
  for (let x = 0; x < bw; x++) { let acc = 0; for (let y = -R; y < bh + R; y++) { if (y + R < bh) acc += Bf[(y + R) * bw + x]; if (y - R - 1 >= 0) acc -= Bf[(y - R - 1) * bw + x]; if (y >= 0 && y < bh) A[y * bw + x] = acc / ((2 * R + 1) ** 2); } }
  for (let i = 0, j = 0; i < d.length; i += 4, j++) d[i + 3] = d[i + 3] * smooth01(.3, .6, A[j]);
  top.putImageData(im, bx, by);
}
function capsule(x, a, b, r) {
  const ang = Math.atan2(-(b.y - a.y), b.x - a.x);
  x.moveTo(a.x + Math.cos(ang + Math.PI / 2) * r, -a.y + Math.sin(ang + Math.PI / 2) * r);
  x.arc(a.x, -a.y, r, ang + Math.PI / 2, ang + Math.PI * 1.5);
  x.arc(b.x, -b.y, r, ang - Math.PI / 2, ang + Math.PI / 2);
  x.closePath();
}
function drawBones(x, C) {
  x.save(); x.strokeStyle = '#2fe0c0'; x.lineWidth = 3; x.fillStyle = '#ff6b4a';
  const seg = [['shL', 'shR'], ['shL', 'elL'], ['elL', 'wrL'], ['shR', 'elR'], ['elR', 'wrR'], ['shC', 'hipC']];
  for (const [a, b] of seg) if (C[a] && C[b]) { x.beginPath(); x.moveTo(C[a].x, -C[a].y); x.lineTo(C[b].x, -C[b].y); x.stroke(); }
  for (const k of ['shL', 'shR', 'elL', 'elR', 'wrL', 'wrR', 'hipC']) if (C[k]) { x.beginPath(); x.arc(C[k].x, -C[k].y, 5, 0, 7); x.fill(); }
  x.restore();
}

resize(640, 480);
loadGarment().then(() => {
  requestAnimationFrame(frame);
  const q = new URLSearchParams(location.search).get('anh');   /* ?anh=duong/dan/anh.jpg: thử áo lên ảnh có sẵn */
  if (q) usePhoto(q).catch(e => status('Không mở được ảnh: ' + e.message));
}).catch(e => status('Không tải được áo 3D: ' + e.message));
