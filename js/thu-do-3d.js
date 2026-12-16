/* thu-do-3d.js — bản xem thử: áo 3D mặc lên khung người lấy từ webcam (Three.js + MediaPipe Pose).
   Không dùng máy chủ: mọi xử lý chạy trên trình duyệt. */
import * as THREE from './vendor/three.module.js';

const $ = s => document.querySelector(s);
const VER = '1.2.3';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}`;
const MODEL_CDN = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task';

/* ---------- Món đồ mẫu: điểm mốc trên ảnh (tỉ lệ 0–1 của ảnh đã cắt sát viền) ---------- */
const ITEMS = [
  {
    id: 8, name: 'Cardigan len mỏng', colors: [['kem', '#e1dbcc'], ['xam', '#6c6b6c'], ['den', '#1d1d1d']],
    torso: [[0, .30, .70], [.07, .12, .88], [.30, .20, .80], [.60, .20, .80], [.97, .20, .80]], shoulderRow: 1, hemT: 1.05,
    sleeve: { top: [[.08, .10], [.19, .30]], elbow: [[.02, .55], [.18, .55]], cuff: [[0, .95], [.14, .98]] }
  },
  {
    id: 15, name: 'Áo khoác khuy đồng', colors: [['nau', '#4a3226'], ['kem', '#ece3cf'], ['den', '#1c1c1e']],
    torso: [[0, .38, .62], [.11, .20, .80], [.32, .22, .78], [.60, .21, .79], [.88, .20, .80]], shoulderRow: 1, hemT: 1.02,
    sleeve: { top: [[.19, .11], [.25, .31]], elbow: [[.04, .55], [.21, .55]], cuff: [[.01, .96], [.20, .96]] }
  }
];
let item = ITEMS.find(i => i.id === 15) || ITEMS[0], colorKey = item.colors[0][0];
const opts = { cloth: true, light: true, bg: false, bones: false };

/* ---------- Giao diện ---------- */
function renderPickers() {
  $('#items').innerHTML = ITEMS.map(it => `<button data-id="${it.id}" aria-pressed="${it === item}">${it.name}</button>`).join('');
  $('#colors').innerHTML = item.colors.map(([k, h]) => `<button class="sw" data-k="${k}" style="background:${h}" title="${k}" aria-pressed="${k === colorKey}"></button>`).join('');
}
$('#items').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; item = ITEMS.find(i => i.id === +b.dataset.id); colorKey = item.colors[0][0]; renderPickers(); loadTexture(); });
$('#colors').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; colorKey = b.dataset.k; renderPickers(); loadTexture(); });
for (const [id, k] of [['#tCloth', 'cloth'], ['#tLight', 'light'], ['#tBg', 'bg'], ['#tBones', 'bones']])
  $(id).addEventListener('click', e => { opts[k] = !opts[k]; e.currentTarget.setAttribute('aria-pressed', opts[k]); if (k === 'light') applyLight(); });
const status = t => { $('#status').textContent = t; };
renderPickers();

/* ---------- Three.js: camera trực giao khớp đúng điểm ảnh của video ---------- */
const c3d = $('#c3d');
const renderer = new THREE.WebGLRenderer({ canvas: c3d, alpha: true, antialias: true, premultipliedAlpha: false });
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
let W = 640, H = 480;
const camera = new THREE.OrthographicCamera(0, W, 0, -H, -5000, 5000);
const amb = new THREE.AmbientLight(0xffffff, 1.0); scene.add(amb);
const sun = new THREE.DirectionalLight(0xffffff, 0); sun.position.set(-.4, .6, 1); scene.add(sun);
const fill = new THREE.DirectionalLight(0xffffff, 0); fill.position.set(.6, -.1, .8); scene.add(fill);
function applyLight() { amb.intensity = opts.light ? .55 : 1.0; sun.intensity = opts.light ? 1.25 : 0; fill.intensity = opts.light ? .35 : 0; }
applyLight();
const mat = new THREE.MeshStandardMaterial({ transparent: true, alphaTest: .35, side: THREE.DoubleSide, roughness: .9, metalness: 0 });

/* Ảnh áo → cắt sát viền → texture */
let texInfo = null;
async function loadTexture() {
  const im = new Image(); im.src = `img/sanpham/${item.id}-${colorKey}.png`; await im.decode();
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let X = 0; X < c.width; X++) if (d[(y * c.width + X) * 4 + 3] > 24) { if (X < x0) x0 = X; if (X > x1) x1 = X; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(c, -x0, -y0);
  const tex = new THREE.CanvasTexture(o); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.flipY = false;
  if (mat.map) mat.map.dispose(); mat.map = tex; mat.needsUpdate = true;
  texInfo = { w: o.width, h: o.height };
  springs = null;
}
loadTexture();

/* ---------- Lưới áo: thân (ống) + 2 tay (ống) ---------- */
const SEG = 28, TR = 10, SR = 12;            /* số đỉnh quanh vòng, số vòng thân, số vòng mỗi tay */
function tube(rings, seg) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rings * (seg + 1) * 3), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(rings * (seg + 1) * 2), 2));
  const idx = [];
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1; idx.push(a, c, b, b, c, d);
  }
  g.setIndex(idx); return g;
}
const gTorso = tube(TR, SEG), gSL = tube(SR, SEG), gSR = tube(SR, SEG);
const mTorso = new THREE.Mesh(gTorso, mat), mSL = new THREE.Mesh(gSL, mat), mSR = new THREE.Mesh(gSR, mat);
scene.add(mTorso, mSL, mSR);
const garment = [mTorso, mSL, mSR];

/* ---------- Toán vector nhỏ ---------- */
const v3 = (x, y, z) => ({ x, y, z });
const add = (a, b) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a, b) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const mul = (a, k) => v3(a.x * k, a.y * k, a.z * k), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const len = a => Math.hypot(a.x, a.y, a.z), norm = a => { const l = len(a) || 1; return mul(a, 1 / l); };
const lerp = (a, b, t) => add(a, mul(sub(b, a), t));

/* Lò xo cho vải: tâm mỗi vòng đuổi theo vị trí đích; vòng trên cứng, vòng dưới mềm → gấu áo, cổ tay lay nhẹ */
let springs = null;
function spring(key, i, target, stiff, dt) {
  springs ??= {}; const s = springs[key] ??= [];
  let p = s[i]; if (!p || !opts.cloth) { s[i] = { p: { ...target }, v: v3(0, 0, 0) }; return target; }
  const k = stiff, c = 2 * Math.sqrt(k) * .55;                    /* hơi thiếu cản → có độ đung đưa */
  const n = Math.min(40, Math.ceil(dt / .004)), h = Math.min(dt, .16) / n;   /* chia nhỏ bước để máy chậm (ít hình/giây) vẫn ổn định */
  for (let it = 0; it < n; it++) {
    const a = sub(mul(sub(target, p.p), k), mul(p.v, c));
    p.v = add(p.v, mul(a, h)); p.p = add(p.p, mul(p.v, h));
  }
  const off = sub(p.p, target), L = len(off), max = 40;           /* không cho lệch quá xa */
  if (L > max) p.p = add(target, mul(off, max / L));
  return p.p;
}

/* ---------- Dựng áo theo khung người ---------- */
function rowAt(t) {                                    /* nội suy hàng ảnh của thân áo theo tham số t (0 = vai, 1 = gấu) */
  const R = item.torso, y0 = R[item.shoulderRow][0], y1 = R[R.length - 1][0];
  const yImg = Math.min(y1, Math.max(R[0][0], y0 + t * (y1 - y0)));
  let i = 0; while (i < R.length - 2 && R[i + 1][0] < yImg) i++;
  const a = R[i], b = R[i + 1], f = (yImg - a[0]) / ((b[0] - a[0]) || 1);
  return { y: yImg, l: a[1] + (b[1] - a[1]) * f, r: a[2] + (b[2] - a[2]) * f };
}
function buildGarment(P, measured, dt) {
  const { Sa, Sb, Ha, Hb, Ea, Eb, Wa, Wb } = P;
  const sw = len(sub(Sb, Sa)) || 1;
  const tw = texInfo.w, th = texInfo.h, R = item.torso, sr = R[item.shoulderRow];
  const shoulderPx = measured || sw * 1.3;                         /* bề ngang vai thật (đo từ vùng người) */
  const k = shoulderPx * 1.04 / ((sr[2] - sr[1]) * tw);            /* px màn hình / px ảnh */
  const Cj = lerp(Sa, Sb, .5), Ch = lerp(Ha, Hb, .5);
  const up = norm(sub(Cj, Ch)), Cs = add(Cj, mul(up, sw * .07));
  const rs = norm(sub(Sb, Sa)), rh = norm(sub(Hb, Ha));
  let fwd = norm(cross(rs, up)); if (fwd.z < 0) fwd = mul(fwd, -1); /* hướng ngực: về phía camera */
  const pos = gTorso.attributes.position.array, uv = gTorso.attributes.uv.array;
  const yTop = R[0][0], yS = sr[0], yHem = R[R.length - 1][0];
  const torsoRows = [];
  for (let i = 0; i < TR; i++) {
    const yImg = yTop + (yHem - yTop) * i / (TR - 1);
    const t = (yImg - yS) / (yHem - yS) * item.hemT, tc = Math.max(0, Math.min(1, t));
    const row = rowAt((yImg - yS) / (yHem - yS));
    const right = norm(lerp(rs, rh, tc));
    let half = (row.r - row.l) * tw * k / 2;
    if (P.hipHalf) {                                   /* nới dần ra theo hông thật, không nhảy bậc */
      const w = Math.max(0, Math.min(1, (t - .35) / .45)), hh = Math.max(half, P.hipHalf * 1.08);
      half = half + (hh - half) * w * w * (3 - 2 * w);
    }
    const depth = half * (yImg < yS ? .75 : .58);
    const target = lerp(Cs, Ch, t);
    const c = spring('t', i, target, 900 - 760 * tc, dt);
    torsoRows.push({ c, right, half, depth });
    for (let j = 0; j <= SEG; j++) {
      const th2 = Math.PI * 2 * j / SEG, cs = Math.cos(th2), sn = Math.sin(th2);
      /* bụng phẳng hơn lưng một chút cho giống dáng người */
      const p = add(add(c, mul(right, cs * half)), mul(fwd, sn * depth * (sn > 0 ? .9 : 1)));
      const o = (i * (SEG + 1) + j) * 3; pos[o] = p.x; pos[o + 1] = -p.y; pos[o + 2] = p.z;
      const u = row.l + (row.r - row.l) * (cs + 1) / 2;
      const q = (i * (SEG + 1) + j) * 2; uv[q] = u; uv[q + 1] = row.y;
    }
  }
  gTorso.attributes.position.needsUpdate = true; gTorso.attributes.uv.needsUpdate = true; gTorso.computeVertexNormals();
  /* tay áo: ống đi qua vai → khuỷu → cổ tay */
  const sleeve = (g, key, S, E, Wr, mirror) => {
    const sv = item.sleeve, pt = q => mirror ? [1 - q[0], q[1]] : q;
    const sec = [sv.top, sv.elbow, sv.cuff].map(s => [pt(s[0]), pt(s[1])]);
    const halfOf = s => Math.hypot((s[1][0] - s[0][0]) * tw, (s[1][1] - s[0][1]) * th) * k / 2;
    const hw = sec.map(halfOf);
    hw[0] = Math.min(hw[0], hw[1] * 1.3); hw[1] = Math.min(hw[1], sw * .22); hw[2] = Math.min(hw[2], hw[1]);   /* tay áo không phồng quá cánh tay */
    const down = mul(up, -1);
    const e = E.v > .3 ? E : add(S, mul(down, sw * .85)), w = Wr.v > .3 ? Wr : add(e, mul(down, sw * .8));
    /* tay áo bắt đầu ở mép vai của thân áo (không phải ở khớp vai), hơi thấp xuống để không chìa lên trên vai */
    const edge = shoulderPx * 1.04 / 2 * .9;
    const start = add(add(Cs, mul(rs, mirror ? edge : -edge)), mul(down, sw * .06));
    const p = g.attributes.position.array, u = g.attributes.uv.array;
    for (let i = 0; i < SR; i++) {
      const s = i / (SR - 1);
      const a = s < .5 ? lerp(start, e, s * 2) : lerp(e, w, s * 2 - 1);
      const T = norm(s < .5 ? sub(e, start) : sub(w, e));
      const c = spring(key, i, a, 900 - 700 * s, dt);
      const f = s < .5 ? s * 2 : s * 2 - 1, A = s < .5 ? 0 : 1;
      const taper = s < .2 ? .5 + .5 * Math.sin(s / .2 * Math.PI / 2) : 1;   /* đầu tay áo thu nhỏ để chui vào trong thân */
      const half = (hw[A] + (hw[A + 1] - hw[A]) * f) * taper;
      const so = sec[A][0].map((v, n) => v + (sec[A + 1][0][n] - v) * f), si = sec[A][1].map((v, n) => v + (sec[A + 1][1][n] - v) * f);
      let n1 = norm(cross(T, fwd)); if (dot(n1, sub(c, Cj)) < 0) n1 = mul(n1, -1);      /* n1 hướng ra ngoài */
      let n2 = norm(cross(n1, T)); if (n2.z < 0) n2 = mul(n2, -1);
      for (let j = 0; j <= SEG; j++) {
        const th2 = Math.PI * 2 * j / SEG, cs = Math.cos(th2), sn = Math.sin(th2);
        const P3 = add(add(c, mul(n1, cs * half)), mul(n2, sn * half * .85));
        const o = (i * (SEG + 1) + j) * 3; p[o] = P3.x; p[o + 1] = -P3.y; p[o + 2] = P3.z;
        const m = (1 - cs) / 2, q = (i * (SEG + 1) + j) * 2;
        u[q] = so[0] + (si[0] - so[0]) * m; u[q + 1] = so[1] + (si[1] - so[1]) * m;
      }
    }
    g.attributes.position.needsUpdate = true; g.attributes.uv.needsUpdate = true; g.computeVertexNormals();
  };
  sleeve(gSL, 'l', Sa, Ea, Wa, false); sleeve(gSR, 'r', Sb, Eb, Wb, true);
}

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
let fpsT = [];
function loop() {
  if (!running) return;
  requestAnimationFrame(loop);
  if (!video.videoWidth || video.readyState < 2) return;
  const now = performance.now();
  if (video.videoWidth !== W || video.videoHeight !== H || cVideo.width !== W) {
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
  if (opts.bg && maskCv) {             /* người rõ nét trên nền mờ */
    const t = cTop.getContext('2d'); t.clearRect(0, 0, W, H); t.save(); t.setTransform(-1, 0, 0, 1, W, 0); t.drawImage(snap, 0, 0); t.restore();
    t.globalCompositeOperation = 'destination-in'; t.drawImage(maskCv, 0, 0); t.globalCompositeOperation = 'source-over'; vx.drawImage(cTop, 0, 0);
  }
  const top = cTop.getContext('2d'); top.clearRect(0, 0, W, H);
  fpsT.push(now); while (now - fpsT[0] > 1000) fpsT.shift(); $('#fps').textContent = `${fpsT.length} hình/giây`;
  const visible = i => raw && (raw[i].visibility ?? 1) > .5;
  if (!raw || !visible(11) || !visible(12) || !texInfo) { garment.forEach(m => m.visible = false); renderer.render(scene, camera); status('Đứng vào khung, thấy đầu và hai vai'); oe = null; return; }
  const lm = smooth(raw.map(p => ({ ...p, x: 1 - p.x })));
  const g = i => ({ ...v3(lm[i].x * W, lm[i].y * H, -lm[i].z * W * .45), v: lm[i].visibility ?? 1 });
  let Sa = g(11), Sb = g(12); let A = 'l'; if (Sb.x < Sa.x) { [Sa, Sb] = [Sb, Sa]; A = 'r'; }
  const pick = (li, ri) => A === 'l' ? [g(li), g(ri)] : [g(ri), g(li)];
  let [Ha, Hb] = pick(23, 24); const [Ea, Eb] = pick(13, 14), [Wa, Wb] = pick(15, 16);
  const sw2 = Math.hypot(Sb.x - Sa.x, Sb.y - Sa.y);
  if (Ha.v < .5 || Hb.v < .5 || Ha.y > H * 1.15) {         /* ngồi gần: ước lượng hông từ vai */
    const u = norm(v3(Sb.x - Sa.x, Sb.y - Sa.y, 0)); let n = v3(-u.y, u.x, 0); if (n.y < 0) n = mul(n, -1);
    const m = add(lerp(Sa, Sb, .5), mul(n, sw2 * 1.35));
    Ha = { ...add(m, mul(u, -sw2 * .36)), v: 1 }; Hb = { ...add(m, mul(u, sw2 * .36)), v: 1 };
  }
  /* đo vai thật trên vùng người */
  let meas = maskArr ? measureShoulders(lerp(Sa, Sb, .5), norm(v3(Sb.x - Sa.x, Sb.y - Sa.y, 0)), sw2) : null;
  if (meas) wSm = wSm ? wSm * .7 + meas * .3 : meas;
  const dt = Math.min(.05, fpsT.length > 1 ? 1 / fpsT.length : 1 / 30);
  garment.forEach(m => m.visible = true);
  buildGarment({ Sa, Sb, Ha, Hb, Ea, Eb, Wa, Wb, hipHalf: null }, wSm, dt);
  /* hòa sáng theo khung hình */
  if (opts.light) { const L = lumaOf(snap); sun.intensity = .6 + L * 1.2; amb.intensity = .3 + L * .6; }
  renderer.render(scene, camera);
  /* đầu và bàn tay thật vẽ đè lên áo */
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
