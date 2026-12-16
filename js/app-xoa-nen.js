/* app.js — giao diện, MediaPipe, AR 2D và quyền riêng tư. Logic thuần nằm ở logic.js */
import {
  clamp, COLORS, COLOR_DOT, STYLES, HIDE, SHOW, UNDER, TAG, SHAPES, CATALOG, SIZES, CHART, DIMW, DIMN, MONK,
  DEFAULT_WEIGHTS, hex2rgb, skinFromRgb, ffit, photoShape, resolveShape, bodyDims, sizeAdvice, rankCatalog,
  photoCirc, buildStoredProfile, isNumbersOnly, framingCheck, garmentTransform
} from './logic.js';

const $ = s => document.querySelector(s);
const f2 = (x, d = 2) => Number.isFinite(x) ? x.toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–';
const STORE_KEY = 'mocLan.profile.v1', CONSENT_KEY = 'mocLan.consent.v1';

/* ---------------- Trạng thái ---------------- */
const S = {
  color: new Set(['pastel', 'trung']), style: new Set(['toigian', 'nutinh']), hide: new Set(['baptay']), show: new Set(), under: 'warm',
  photo: null, /* {metrics, skin} — chỉ trong bộ nhớ */ monk: null, monkAuto: null, override: '',
  sizeFor: 1, arTop: 1, arBottom: 11, arDress: null, consent: null /* {mode:'all'|'numbers', save:bool} */
};

/* ---------------- Đồng ý & lưu trữ ---------------- */
function loadConsent() { try { return JSON.parse(localStorage.getItem(CONSENT_KEY) || 'null'); } catch { return null; } }
function setConsent(mode) {
  S.consent = { mode, save: $('#cSave').checked };
  localStorage.setItem(CONSENT_KEY, JSON.stringify(S.consent));
  $('#consent').hidden = true;
  if (!S.consent.save) localStorage.removeItem(STORE_KEY);
  applyConsent(); save(); render();
}
function applyConsent() {
  const allow = S.consent?.mode === 'all';
  $('#file').disabled = !allow; $('#fileLbl').classList.toggle('disabled', !allow);
  $('#camBtn').disabled = !allow; $('#arCam').disabled = !allow;
  $('#consentState').textContent = !S.consent ? 'Chưa đồng ý.' :
    `Đã đồng ý: ${allow ? 'dùng cả ảnh/camera (xử lý trên máy)' : 'chỉ dùng số đo'} · ${S.consent.save ? 'có lưu số trên trình duyệt' : 'không lưu gì'}.`;
  if (!allow) { setStatus('Bạn chọn chỉ dùng số đo nên ảnh và camera đang tắt. Bấm "Quyền riêng tư" để đổi.', false); }
  else setStatus('');
}
function currentMeas() {
  const num = id => { const v = parseFloat($(id).value); return Number.isFinite(v) && v > 0 ? v : null; };
  return { H: num('#mH'), N: num('#mN'), E: num('#mE'), M: num('#mM'), HH: num('#mHH') };
}
function weights() { return { a: +$('#wP').value, b: +$('#wD').value, c: +$('#wS').value }; }
function thresholds() {
  const n = (id, d) => { const v = parseFloat($(id).value); return Number.isFinite(v) ? v : d; };
  return { t: n('#tShape', 5) / 100, th: n('#tHour', .75), ta: n('#tApple', .9) };
}
function profile() {
  const ps = photoShape(S.photo?.metrics, thresholds());
  return buildStoredProfile({ ...S, meas: currentMeas(), photoRatios: ps, ita: S.photo?.skin?.ita ?? null, weights: weights() });
}
function save() {
  const p = profile();
  if (!isNumbersOnly(p)) { console.error('Từ chối lưu: bản ghi có dữ liệu không phải số'); return; }
  if (S.consent?.save) localStorage.setItem(STORE_KEY, JSON.stringify(p));
  $('#storeView').textContent = S.consent?.save
    ? `localStorage["${STORE_KEY}"] =\n` + JSON.stringify(p, null, 2)
    : !S.consent ? 'Chưa có dữ liệu nào được lưu trên trình duyệt này.'
      : 'Không lưu gì trên trình duyệt (bạn đã tắt lưu). Mọi thứ mất khi đóng tab.';
}
function restore() {
  let p; try { p = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch { p = null; }
  if (!p || p.v !== 1) return;
  const q = p.quiz || {};
  if (q.color) S.color = new Set(q.color); if (q.style) S.style = new Set(q.style);
  if (q.hide) S.hide = new Set(q.hide); if (q.show) S.show = new Set(q.show); if (q.under) S.under = q.under;
  const m = p.meas || {};
  [['#mH', 'H'], ['#mN', 'N'], ['#mE', 'E'], ['#mM', 'M'], ['#mHH', 'HH']].forEach(([id, k]) => { $(id).value = m[k] ?? ''; });
  S.monk = p.monk ?? null; S.monkAuto = p.monkAuto ?? null; S.override = p.override || '';
  if (p.weights) { $('#wP').value = p.weights.a ?? .5; $('#wD').value = p.weights.b ?? .3; $('#wS').value = p.weights.c ?? .2; }
}
function deleteAll() {
  stopCam();
  localStorage.removeItem(STORE_KEY); localStorage.removeItem(CONSENT_KEY);
  S.photo = null; photoCanvas = null; S.monk = null; S.monkAuto = null; S.override = '';
  S.color = new Set(); S.style = new Set(); S.hide = new Set(); S.show = new Set(); S.under = 'neutral';
  ['#mH', '#mN', '#mE', '#mM', '#mHH'].forEach(id => $(id).value = '');
  $('#wP').value = DEFAULT_WEIGHTS.a; $('#wD').value = DEFAULT_WEIGHTS.b; $('#wS').value = DEFAULT_WEIGHTS.c;
  $('#ovShape').value = ''; $('#file').value = '';
  const cv = $('#cv'); cv.width = cv.height = 0; cv.hidden = true; $('#ph').hidden = false;
  $('#photoTbl').innerHTML = 'Chưa có ảnh.';
  syncChips(); S.consent = null; applyConsent(); render(); drawARPhoto();
  toast('Đã xóa toàn bộ dữ liệu: số đo, lựa chọn, kết quả ảnh và sự đồng ý.');
  $('#consent').hidden = false;
}
let toastT = 0;
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 3500); }

/* ---------------- Quiz ---------------- */
const chipSyncs = [];
function chips(el, map, key, multi, dots) {
  const box = $(el);
  box.innerHTML = Object.entries(map).map(([k, v]) => `<button class="chip" data-k="${k}" aria-pressed="false">${dots ? `<i style="background:${dots[k]}"></i>` : ''}${v}</button>`).join('');
  const sync = () => box.querySelectorAll('.chip').forEach(b => b.setAttribute('aria-pressed', multi ? S[key].has(b.dataset.k) : S[key] === b.dataset.k));
  box.addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return; const k = b.dataset.k;
    if (multi) { S[key].has(k) ? S[key].delete(k) : S[key].add(k); } else S[key] = k;
    sync(); render();
  });
  chipSyncs.push(sync);
}
const syncChips = () => chipSyncs.forEach(f => f());

/* ---------------- Vẽ trang phục 2D ---------------- */
const L = (lm, i, w, h) => lm[i] ? { x: lm[i].x * w, y: lm[i].y * h, v: lm[i].visibility ?? 1 } : null;
function mix(hex, k) { const c = hex2rgb(hex).map(v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)); return `rgb(${c})`; }
function shade(ctx, hex, x0, x1) { const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, mix(hex, -.22)); g.addColorStop(.35, hex); g.addColorStop(.65, hex); g.addColorStop(1, mix(hex, -.22)); return g; }
function frame(a, b, toward) {
  const o = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; let ux = b.x - a.x, uy = b.y - a.y; const len = Math.hypot(ux, uy) || 1; ux /= len; uy /= len;
  let vx = -uy, vy = ux; if ((toward.x - o.x) * vx + (toward.y - o.y) * vy < 0) { vx = -vx; vy = -vy; }
  return { o, len, ux, uy, vx, vy, toL: p => ({ x: (p.x - o.x) * ux + (p.y - o.y) * uy, y: (p.x - o.x) * vx + (p.y - o.y) * vy }) };
}
function drawTop(ctx, pts, item, hipHalfPx, dressSkirt) {
  const { ls, rs, lh, rh, le, re } = pts;
  const a = rs.x < ls.x ? rs : ls, b = a === rs ? ls : rs;
  const ea = a === rs ? re : le, eb = a === rs ? le : re;
  const hm = { x: (lh.x + rh.x) / 2, y: (lh.y + rh.y) / 2 };
  const F = frame(a, b, hm); const sw = F.len; const T = Math.max(F.toL(hm).y, sw * .8);
  const d = item.draw, fitK = { om: .9, vua: 1, rong: 1.2 }[item.fit] || 1;
  const hipH = (hipHalfPx ? hipHalfPx : sw * .52);
  ctx.save(); ctx.translate(F.o.x, F.o.y); ctx.transform(F.ux, F.uy, F.vx, F.vy, 0, 0);
  const so = sw * .5 * (d.sleeve === 'padded' ? 1.24 : 1.1) * (item.fit === 'rong' ? 1.08 : 1);
  const ch = sw * .5 * fitK * .98, wa = Math.min(ch, hipH) * ({ om: .86, vua: .95, rong: 1.12 }[item.fit] || 1);
  const armY = T * .3, waY = T * .62;
  const hemY = d.len === 'crop' ? T * .55 : d.len === 'long' ? T * 1.18 : d.len === 'peplum' ? T * 1.0 : T * 1.06;
  const hemH = d.len === 'crop' ? wa : hipH * fitK * (d.len === 'peplum' ? 1.3 : 1.02);
  const col = item.color.hex, stroke = mix(col, -.4);
  const sleeve = (side, el) => {
    if (d.sleeve === 'none') return;
    const sx = side * so * .96, sy = -sw * .005;
    let dir = { x: side * .45, y: 1 }; if (el) { const e = F.toL(el); dir = { x: e.x - sx, y: e.y - sy }; }
    const dl = Math.hypot(dir.x, dir.y) || 1; dir.x /= dl; dir.y /= dl; const n = { x: -dir.y, y: dir.x };
    const lenK = d.sleeve === 'long' ? 1.02 : d.sleeve === 'puff' ? .5 : .42, up = el ? Math.hypot(F.toL(el).x - sx, F.toL(el).y - sy) : sw * .75;
    const Ls = up * lenK, w0 = sw * (d.sleeve === 'puff' ? .27 : .19), w1 = sw * (d.sleeve === 'puff' ? .3 : d.sleeve === 'long' ? .12 : .16);
    const e = { x: sx + dir.x * Ls, y: sy + dir.y * Ls };
    ctx.beginPath(); ctx.moveTo(sx + n.x * w0, sy + n.y * w0);
    if (d.sleeve === 'puff') { const m = { x: sx + dir.x * Ls * .5, y: sy + dir.y * Ls * .5 }; ctx.quadraticCurveTo(m.x + n.x * w0 * 1.9, m.y + n.y * w0 * 1.9, e.x + n.x * w1 * .6, e.y + n.y * w1 * .6); ctx.lineTo(e.x - n.x * w1 * .6, e.y - n.y * w1 * .6); ctx.quadraticCurveTo(m.x - n.x * w0 * 1.9, m.y - n.y * w0 * 1.9, sx - n.x * w0, sy - n.y * w0); }
    else { ctx.lineTo(e.x + n.x * w1, e.y + n.y * w1); ctx.lineTo(e.x - n.x * w1, e.y - n.y * w1); ctx.lineTo(sx - n.x * w0, sy - n.y * w0); }
    ctx.closePath(); ctx.fillStyle = mix(col, -.1); ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(1, sw * .012); ctx.stroke();
  };
  sleeve(-1, ea); sleeve(1, eb);
  const nw = sw * .17, nd = d.neck === 'v' ? T * .36 : d.neck === 'square' ? T * .16 : sw * .13;
  ctx.beginPath(); ctx.moveTo(-nw, -sw * .1);
  ctx.quadraticCurveTo(-so * .7, -sw * .1, -so, -sw * .01);
  ctx.lineTo(-ch, armY); ctx.quadraticCurveTo(-wa * 1.02, (armY + waY) / 2, -wa, waY);
  if (dressSkirt) { const kn = dressSkirt.kneeY, hw = dressSkirt.half; ctx.quadraticCurveTo(-hipH * 1.02, T * .95, -hw, kn); ctx.lineTo(hw, kn); ctx.quadraticCurveTo(hipH * 1.02, T * .95, wa, waY); }
  else if (d.len === 'peplum') { ctx.bezierCurveTo(-wa * 1.1, waY + T * .1, -hemH, hemY - T * .06, -hemH, hemY); ctx.quadraticCurveTo(0, hemY + T * .06, hemH, hemY); ctx.bezierCurveTo(hemH, hemY - T * .06, wa * 1.1, waY + T * .1, wa, waY); }
  else { ctx.quadraticCurveTo(-hemH * 1.01, (waY + hemY) / 2, -hemH, hemY); ctx.quadraticCurveTo(0, hemY + T * .025, hemH, hemY); ctx.quadraticCurveTo(hemH * 1.01, (waY + hemY) / 2, wa, waY); }
  ctx.quadraticCurveTo(wa * 1.02, (armY + waY) / 2, ch, armY); ctx.lineTo(so, -sw * .01); ctx.quadraticCurveTo(so * .7, -sw * .1, nw, -sw * .1);
  if (d.neck === 'v') { ctx.lineTo(0, nd); } else if (d.neck === 'square') { ctx.lineTo(nw, nd); ctx.lineTo(-nw, nd); } else { ctx.quadraticCurveTo(0, nd * 1.2, -nw, -sw * .1); }
  ctx.closePath();
  ctx.fillStyle = shade(ctx, col, -ch, ch); ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(1, sw * .012); ctx.stroke();
  ctx.strokeStyle = mix(col, -.25); ctx.lineWidth = Math.max(1, sw * .008);
  if (d.open) { ctx.beginPath(); ctx.moveTo(0, nd); ctx.lineTo(0, hemY); ctx.stroke(); for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.arc(sw * .04, nd + (hemY - nd) * i / 5, sw * .014, 0, 7); ctx.fillStyle = stroke; ctx.fill(); } }
  if (item.tags.includes('that-lung')) { ctx.fillStyle = mix(col, -.45); ctx.fillRect(-wa * 1.02, waY - T * .035, wa * 2.04, T * .07); }
  if (d.len === 'peplum') { ctx.beginPath(); ctx.moveTo(-wa, waY); ctx.quadraticCurveTo(0, waY + T * .03, wa, waY); ctx.stroke(); }
  ctx.restore();
}
function drawBottom(ctx, pts, item, hipHalfPx) {
  const { ls, rs, lh, rh, lk, rk, la, ra } = pts;
  const a = rh.x < lh.x ? rh : lh, b = a === rh ? lh : rh; const ka = a === rh ? rk : lk, kb = a === rh ? lk : rk; const aa = a === rh ? ra : la, ab = a === rh ? la : ra;
  const sm = { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 }, hm = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const F = frame(a, b, { x: (ka.x + kb.x) / 2, y: (ka.y + kb.y) / 2 });
  const T = Math.hypot(hm.x - sm.x, hm.y - sm.y); const hw = F.len; const hipH = hipHalfPx || hw * 1.0;
  const col = item.color.hex, stroke = mix(col, -.4), cut = item.draw.cut;
  const waistY = -T * .16, waistH = hipH * .88;
  const K = [F.toL(ka), F.toL(kb)], A = [aa ? F.toL(aa) : null, ab ? F.toL(ab) : null];
  ctx.save(); ctx.translate(F.o.x, F.o.y); ctx.transform(F.ux, F.uy, F.vx, F.vy, 0, 0);
  ctx.lineWidth = Math.max(1, hw * .02); ctx.strokeStyle = stroke;
  if (cut === 'aline') {
    const hemY = Math.max(K[0].y, K[1].y) * .92, hh = hipH * 1.45;
    ctx.beginPath(); ctx.moveTo(-waistH, waistY); ctx.lineTo(waistH, waistY); ctx.quadraticCurveTo(hipH * 1.05, 0, hh, hemY); ctx.quadraticCurveTo(0, hemY + T * .05, -hh, hemY); ctx.quadraticCurveTo(-hipH * 1.05, 0, -waistH, waistY); ctx.closePath();
    ctx.fillStyle = shade(ctx, col, -hh, hh); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = mix(col, -.25);[-.4, 0, .4].forEach(k => { ctx.beginPath(); ctx.moveTo(k * waistH, waistY + T * .08); ctx.lineTo(k * hh * 1.1, hemY); ctx.stroke(); });
  } else {
    const W = { skinny: [.5, .34, .24], straight: [.56, .48, .44], wide: [.6, .62, .72] }[cut];
    for (const s of [-1, 1]) {
      const k = K[s < 0 ? 0 : 1], an = A[s < 0 ? 0 : 1] || { x: k.x, y: k.y * 1.9 };
      const wk = hipH * W[1], wan = hipH * W[2];
      ctx.beginPath(); ctx.moveTo(s * waistH, waistY);
      ctx.quadraticCurveTo(s * hipH * 1.04, T * .05, k.x + s * wk, k.y); ctx.lineTo(an.x + s * wan, an.y); ctx.lineTo(an.x - s * wan, an.y); ctx.lineTo(k.x - s * wk, k.y);
      ctx.lineTo(s * hipH * .05, T * .22); ctx.lineTo(0, waistY); ctx.closePath();
      ctx.fillStyle = shade(ctx, col, s < 0 ? -hipH * 1.3 : 0, s < 0 ? 0 : hipH * 1.3); ctx.fill(); ctx.stroke();
    }
  }
  ctx.fillStyle = mix(col, -.3); ctx.fillRect(-waistH, waistY, waistH * 2, T * .05);
  ctx.restore();
}
function getPts(lm, w, h) { const g = i => L(lm, i, w, h); return { ls: g(11), rs: g(12), le: g(13), re: g(14), lw: g(15), rw: g(16), lh: g(23), rh: g(24), lk: g(25), rk: g(26), la: g(27), ra: g(28) }; }
const byId = id => CATALOG.find(p => p.id === id);
/* ---------- Ảnh quần áo thật (img/sanpham/<mã>.png|.jpg|.webp) ---------- */
const GIMG = {}; /* id -> {canvas, w, h, anchors} */
function removePlainBackground(c) {
  const ctx = c.getContext('2d', { willReadFrequently: true }); const W = c.width, H = c.height;
  const id = ctx.getImageData(0, 0, W, H), d = id.data;
  const corners = [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]].map(([x, y]) => (y * W + x) * 4);
  if (corners.every(i => d[i + 3] < 20)) return; /* đã có nền trong suốt */
  const ref = [0, 1, 2].map(k => corners.reduce((a, i) => a + d[i + k], 0) / 4);
  const tol = 38, near = i => Math.abs(d[i] - ref[0]) + Math.abs(d[i + 1] - ref[1]) + Math.abs(d[i + 2] - ref[2]) < tol * 3 && d[i + 3] > 0;
  const seen = new Uint8Array(W * H), st = [];
  for (let x = 0; x < W; x++) { st.push(x, (H - 1) * W + x); } for (let y = 0; y < H; y++) { st.push(y * W, y * W + W - 1); }
  while (st.length) {
    const p = st.pop(); if (seen[p]) continue; seen[p] = 1; const i = p * 4; if (!near(i)) continue;
    d[i + 3] = 0; const x = p % W, y = (p / W) | 0;
    if (x > 0) st.push(p - 1); if (x < W - 1) st.push(p + 1); if (y > 0) st.push(p - W); if (y < H - 1) st.push(p + W);
  }
  ctx.putImageData(id, 0, 0);
}
function trimAlpha(c) {
  const ctx = c.getContext('2d', { willReadFrequently: true }); const W = c.width, H = c.height; const d = ctx.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return c;
  const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(c, -x0, -y0); return o;
}
const GIMGV = {}; /* id -> {key màu -> ảnh} cho sản phẩm nhiều màu */
async function loadOneImage(base, anc) {
  for (const ext of ['png', 'webp', 'jpg', 'jpeg']) {
    try {
      const r = await fetch(`img/sanpham/${base}.${ext}`, { cache: 'no-store' }); if (!r.ok) continue;
      const bm = await createImageBitmap(await r.blob());
      const sc = Math.min(1, 900 / Math.max(bm.width, bm.height));
      let c = document.createElement('canvas'); c.width = Math.round(bm.width * sc); c.height = Math.round(bm.height * sc);
      c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
      removePlainBackground(c); c = trimAlpha(c);
      return { canvas: c, w: c.width, h: c.height, anchors: anc || null, file: `${base}.${ext}` };
    } catch (e) { console.warn('Không đọc được ảnh sản phẩm', base, e); }
  }
  return null;
}
async function loadGarmentImages() {
  let anchors = {}; try { const r = await fetch('img/sanpham/anchors-xem-thu.json', { cache: 'no-store' }); if (r.ok) anchors = await r.json(); } catch { }
  await Promise.all(CATALOG.map(async p => {
    if (p.colors) {
      GIMGV[p.id] = {};
      await Promise.all(p.colors.map(async c => { const g = await loadOneImage(`${p.id}-${c.key}`, anchors[p.id]); if (g) GIMGV[p.id][c.key] = g; }));
      const g = GIMGV[p.id][p.color.key] || await loadOneImage(String(p.id), anchors[p.id]); if (g) GIMG[p.id] = g;
      return;
    }
    const g = await loadOneImage(String(p.id), anchors[p.id]); if (g) GIMG[p.id] = g;
  }));
  const n = Object.keys(GIMG).length;
  $('#imgInfo').textContent = n ? `Đang dùng ${n}/${CATALOG.length} ảnh quần áo thật từ thư mục img/sanpham; sản phẩm còn lại dùng hình vẽ.` : 'Chưa có ảnh quần áo thật trong thư mục img/sanpham nên đang dùng hình vẽ. Xem README để thêm ảnh.';
}
/* ---------- Uốn ảnh áo theo cơ thể (lưới tam giác, mỗi ô một phép biến đổi affine) ---------- */
function drawTri(ctx, img, s, d) {
  const cx = (d[0].x + d[1].x + d[2].x) / 3, cy = (d[0].y + d[1].y + d[2].y) / 3;
  const e = d.map(p => { const dx = p.x - cx, dy = p.y - cy, l = Math.hypot(dx, dy) || 1; return { x: p.x + dx / l * .9, y: p.y + dy / l * .9 }; }); /* nới 0,9 px để không lộ đường nối */
  const s1x = s[1].x - s[0].x, s1y = s[1].y - s[0].y, s2x = s[2].x - s[0].x, s2y = s[2].y - s[0].y;
  const D = s1x * s2y - s1y * s2x; if (Math.abs(D) < 1e-6) return;
  const d1x = d[1].x - d[0].x, d1y = d[1].y - d[0].y, d2x = d[2].x - d[0].x, d2y = d[2].y - d[0].y;
  const a = (d1x * s2y - s1y * d2x) / D, c = (s1x * d2x - d1x * s2x) / D, b = (d1y * s2y - s1y * d2y) / D, dd = (s1x * d2y - d1y * s2x) / D;
  const ex = d[0].x - a * s[0].x - c * s[0].y, fy = d[0].y - b * s[0].x - dd * s[0].y;
  ctx.save(); ctx.beginPath(); ctx.moveTo(e[0].x, e[0].y); ctx.lineTo(e[1].x, e[1].y); ctx.lineTo(e[2].x, e[2].y); ctx.closePath(); ctx.clip();
  ctx.transform(a, b, c, dd, ex, fy); ctx.drawImage(img, 0, 0); ctx.restore();
}
/* Vùng người (mặt nạ phân đoạn) của khung hình webcam hiện tại, đã lật gương cho khớp hình hiển thị */
let liveMask = null, fitSm = null;
function buildLiveMask(src, W, H) {
  let L = liveMask; if (!L || L.W !== W || L.H !== H) { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; L = { W, H, m: new Float32Array(W * H), cv, img: cv.getContext('2d').createImageData(W, H) }; }
  const m = L.m, d32 = new Uint32Array(L.img.data.buffer);
  for (let y = 0; y < H; y++) { const r = y * W; for (let x = 0; x < W; x++) { const j = r + W - 1 - x, v = SMOOTH ? m[j] * .3 + src[r + x] * .7 : src[r + x]; m[j] = v; d32[j] = ((Math.min(255, v * 255) | 0) << 24) | 0xffffff; } }
  L.cv.getContext('2d').putImageData(L.img, 0, 0); liveMask = L;
}
/* Đi từ giữa hai vai ra hai bên đến mép vùng người. Bỏ bên nào chạm mép khung hình. */
function measureShoulders(C, u, sw) {
  const { m, W, H } = liveMask, at = (x, y) => { x = Math.round(x); y = Math.round(y); return x < 1 || y < 0 || x >= W - 1 || y >= H ? -1 : m[y * W + x]; };
  const walk = s => { let miss = 0; for (let d = 0; d < sw * 1.3; d++) { const v = at(C.x + u.x * d * s, C.y + u.y * d * s); if (v < 0) return null; if (v < .5) { if (++miss >= 3) return d - 2; } else miss = 0; } return null; };
  const l = walk(-1), r = walk(1);
  let w, off;
  if (l != null && r != null) { w = l + r; off = (r - l) / 2; } else if (l != null) { w = 2 * l; off = 0; } else if (r != null) { w = 2 * r; off = 0; } else return null;
  return w > sw * 1.02 && w < sw * 2 ? { w, off } : null;
}
/* Cằm, tóc, cổ thật vẽ đè lên cổ áo: lấy vùng đầu (theo điểm mốc khuôn mặt) giao với vùng người */
function drawHead(ctx, src, mirror, lm, W, H) {
  if (!liveMask) return;
  const g = i => ({ x: lm[i].x * W, y: lm[i].y * H, v: lm[i].visibility ?? 1 });
  const eL = g(2), eR = g(5), mL = g(9), mR = g(10), ea = g(7), eb = g(8); if (Math.min(eL.v, eR.v) < .5) return;
  const e = lerpP(eL, eR, .5), mo = lerpP(mL, mR, .5), dv = { x: mo.x - e.x, y: mo.y - e.y };
  const chin = { x: mo.x + dv.x * 1.1, y: mo.y + dv.y * 1.1 }, top = { x: e.x - dv.x * 2.4, y: e.y - dv.y * 2.4 };
  const rx = Math.max(Math.hypot(ea.x - eb.x, ea.y - eb.y), Math.hypot(eL.x - eR.x, eL.y - eR.y) * 2) * .75;
  const c = lerpP(top, chin, .5), ry = Math.hypot(chin.x - top.x, chin.y - top.y) / 2, ang = Math.atan2(dv.y, dv.x) - Math.PI / 2;
  const t = cvOf('head', W, H), x = t.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, W, H);
  x.save(); x.beginPath(); x.ellipse(c.x, c.y, rx, ry * 1.02, ang, 0, Math.PI * 2); x.clip();
  if (mirror) { x.translate(W, 0); x.scale(-1, 1); } x.drawImage(src, 0, 0, W, H); x.restore();
  x.globalCompositeOperation = 'destination-in'; x.drawImage(liveMask.cv, 0, 0); x.globalCompositeOperation = 'source-over';
  ctx.drawImage(t, 0, 0);
}
const lerpP = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const unit = (x, y) => { const l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l }; };
/* Vẽ một dải lưới giữa các mặt cắt (mỗi mặt cắt = [ngoài, trong]) */
function drawStrip(ctx, img, src, dst) {
  for (let i = 0; i < src.length - 1; i++) {
    const S0 = src[i], S1 = src[i + 1], D0 = dst[i], D1 = dst[i + 1];
    const sm0 = lerpP(S0[0], S0[1], .5), sm1 = lerpP(S1[0], S1[1], .5), dm0 = lerpP(D0[0], D0[1], .5), dm1 = lerpP(D1[0], D1[1], .5);
    for (const [a0, a1, b0, b1, c0, c1, e0, e1] of [[S0[0], sm0, S1[0], sm1, D0[0], dm0, D1[0], dm1], [sm0, S0[1], sm1, S1[1], dm0, D0[1], dm1, D1[1]]]) {
      drawTri(ctx, img, [a0, a1, b1], [c0, c1, e1]); drawTri(ctx, img, [a0, b1, b0], [c0, e1, e0]);
    }
  }
}
/* Áo có khai báo "mesh" trong anchors.json: thân áo bám vai→hông (nghiêng, cúi, xoay theo người, nở theo bề ngang thân),
   tay áo gập theo vai→khuỷu→cổ tay. */
function drawGarmentMesh(ctx, pts, item, hipHalf, g) {
  const M = g.anchors.mesh, iw = g.w, ih = g.h, P = (x, y) => ({ x: x * iw, y: y * ih });
  const A = pts.rs.x < pts.ls.x ? 'r' : 'l', B = A === 'r' ? 'l' : 'r';           /* A = vai nằm bên trái màn hình */
  const Sa = pts[A + 's'], Sb = pts[B + 's'], Ha = pts[A + 'h'], Hb = pts[B + 'h'];
  const Ea = pts[A + 'e'], Eb = pts[B + 'e'], Wa = pts[A + 'w'], Wb = pts[B + 'w'];
  const sw = Math.hypot(Sb.x - Sa.x, Sb.y - Sa.y) || 1;
  /* điểm mốc vai là khớp vai, nằm trong người: đường may vai áo rộng hơn khoảng 25–35% */
  const ease = { om: 1.22, vua: 1.3, rong: 1.42 }[item.fit] || 1.3;
  const sr = M.torso[M.shoulderRow]; let k = sw * ease / ((sr.r - sr.l) * iw);     /* px màn hình / px ảnh */
  let Ch = lerpP(Ha, Hb, .5); const Cj = lerpP(Sa, Sb, .5), dn = unit(Ch.x - Cj.x, Ch.y - Cj.y);
  let Cs = { x: Cj.x - dn.x * sw * .07, y: Cj.y - dn.y * sw * .07 };               /* đỉnh vai cao hơn khớp vai một chút */
  const us = unit(Sb.x - Sa.x, Sb.y - Sa.y), uh = unit(Hb.x - Ha.x, Hb.y - Ha.y);
  /* Webcam: đo bề ngang vai THẬT trên vùng người (segmentation) rồi đặt áo theo đó,
     vì điểm mốc vai hay lệch khi ngồi gần camera */
  const fm = liveMask ? measureShoulders(Cj, us, sw) : null;
  if (fm) {
    fitSm = fitSm ? { w: fitSm.w * .7 + fm.w * .3, off: fitSm.off * .2 + fm.off * .8 } : fm;   /* bề rộng mượt, vị trí bám ngay */
    const adj = { om: .98, vua: 1.04, rong: 1.12 }[item.fit] || 1.04;
    k = fitSm.w * adj / ((sr.r - sr.l) * iw);
    const sx = us.x * fitSm.off, sy = us.y * fitSm.off; Cs = { x: Cs.x + sx, y: Cs.y + sy }; Ch = { x: Ch.x + sx, y: Ch.y + sy };
  }
  const y0 = sr.y, y1 = M.torso[M.torso.length - 1].y, hemT = M.hemT || 1;
  const rows = M.torso.map(r => {
    const t = (r.y - y0) / (y1 - y0) * hemT, tc = Math.max(0, Math.min(1, t));
    const c = { x: Cs.x + (Ch.x - Cs.x) * t, y: Cs.y + (Ch.y - Cs.y) * t };
    const u = unit(us.x + (uh.x - us.x) * tc, us.y + (uh.y - us.y) * tc);
    let half = (r.r - r.l) * iw * k / 2;
    if (hipHalf && t > .45) half = Math.max(half, hipHalf * 1.06 * Math.min(1, (t - .45) / .45 + .6)); /* nở theo bề ngang thân thật */
    return { src: [P(r.l, r.y), P(r.r, r.y)], dst: [{ x: c.x - u.x * half, y: c.y - u.y * half }, { x: c.x + u.x * half, y: c.y + u.y * half }] };
  });
  const COLS = 4, img = g.canvas;
  const sleeve = (side, S, E, W, out) => {
    const sv = M[side]; if (!sv) return;
    const down = dn;
    const okE = E && E.v > .25, okW = W && W.v > .25;
    const e = okE ? E : { x: S.x + down.x * sw * .85, y: S.y + down.y * sw * .85 };
    const w = okW ? W : { x: e.x + down.x * sw * .8, y: e.y + down.y * sw * .8 };
    const sec = (c, dir, srcSec) => {
      const half = Math.hypot(srcSec[1][0] - srcSec[0][0], (srcSec[1][1] - srcSec[0][1]) * ih / iw) * iw * k / 2;
      let n = { x: -dir.y, y: dir.x }; const away = (c.x - Cs.x) * n.x + (c.y - Cs.y) * n.y; if (away < 0) n = { x: -n.x, y: -n.y };
      return [{ x: c.x + n.x * half, y: c.y + n.y * half }, { x: c.x - n.x * half, y: c.y - n.y * half }];
    };
    const dU = unit(e.x - S.x, e.y - S.y), dL = unit(w.x - e.x, w.y - e.y), dE = unit(dU.x + dL.x, dU.y + dL.y);
    /* mặt cắt đầu tay áo vuông góc với bắp tay, đặt ở mép vai áo → tay áo xoay theo khi giơ tay */
    const edge = rows[M.shoulderRow].dst[out ? 0 : 1], pit = rows[Math.min(M.shoulderRow + 1, rows.length - 1)].dst[out ? 0 : 1];
    const perp = sec({ x: edge.x + dU.x * sw * .1, y: edge.y + dU.y * sw * .1 }, dU, sv.top);
    const lift = Math.max(0, Math.min(1, 1 - (dU.x * dn.x + dU.y * dn.y)));             /* 0 = tay buông, 1 = tay ngang/giơ */
    const top = [lerpP(edge, perp[0], lift), lerpP(pit, perp[1], lift)];
    const mid = (a, b) => [lerpP(a[0], b[0], .5), lerpP(a[1], b[1], .5)];
    if (!sv.cuff) {                                  /* tay ngắn: gấu tay áo nằm trên bắp tay, theo hướng vai → khuỷu */
      const r = sv.reach || .45, hc = { x: S.x + (e.x - S.x) * r, y: S.y + (e.y - S.y) * r };
      const s0 = [P(...sv.top[0]), P(...sv.top[1])], s1 = [P(...sv.hem[0]), P(...sv.hem[1])], d1 = sec(hc, dU, sv.hem);
      drawStrip(ctx, img, [s0, mid(s0, s1), s1], [top, mid(top, d1), d1]); return;
    }
    const srcS = [sv.top, sv.elbow, sv.cuff].map(q => [P(...q[0]), P(...q[1])]);
    const dstS = [top, sec(e, dE, sv.elbow), sec(w, dL, sv.cuff)];
    /* thêm mặt cắt trung gian để tay áo uốn mềm */
    drawStrip(ctx, img, [srcS[0], mid(srcS[0], srcS[1]), srcS[1], mid(srcS[1], srcS[2]), srcS[2]], [dstS[0], mid(dstS[0], dstS[1]), dstS[1], mid(dstS[1], dstS[2]), dstS[2]]);
  };
  /* thân áo */
  for (let i = 0; i < rows.length - 1; i++) {
    const R0 = rows[i], R1 = rows[i + 1];
    for (let j = 0; j < COLS; j++) {
      const t0 = j / COLS, t1 = (j + 1) / COLS;
      const s = [lerpP(R0.src[0], R0.src[1], t0), lerpP(R0.src[0], R0.src[1], t1), lerpP(R1.src[0], R1.src[1], t1), lerpP(R1.src[0], R1.src[1], t0)];
      const d = [lerpP(R0.dst[0], R0.dst[1], t0), lerpP(R0.dst[0], R0.dst[1], t1), lerpP(R1.dst[0], R1.dst[1], t1), lerpP(R1.dst[0], R1.dst[1], t0)];
      drawTri(ctx, img, [s[0], s[1], s[2]], [d[0], d[1], d[2]]); drawTri(ctx, img, [s[0], s[2], s[3]], [d[0], d[2], d[3]]);
    }
  }
  /* tay áo vẽ sau thân để khi khoanh tay / đưa tay trước người thì tay áo nằm trên */
  sleeve('sleeveL', Sa, Ea, Wa, true); sleeve('sleeveR', Sb, Eb, Wb, false);
}
function drawGarmentImg(ctx, pts, item, hipHalf) {
  const g = GIMG[item.id]; const kind = item.kind;
  if (kind === 'top' && g.anchors?.mesh) { drawGarmentMesh(ctx, pts, item, hipHalf, g); return; }
  let a, b, opt = { anchors: g.anchors };
  if (kind === 'bottom') {
    a = pts.rh.x < pts.lh.x ? pts.rh : pts.lh; b = a === pts.rh ? pts.lh : pts.rh;
    const sm = { x: (pts.ls.x + pts.rs.x) / 2, y: (pts.ls.y + pts.rs.y) / 2 }, hm = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const torso = Math.hypot(hm.x - sm.x, hm.y - sm.y); opt.liftPx = torso * .16;
    if (hipHalf) opt.waistPx = hipHalf * 2 * .92;
    if (item.draw.cut !== 'aline' && pts.la && pts.ra && Math.min(pts.la.v, pts.ra.v) > .4) {
      const am = { x: (pts.la.x + pts.ra.x) / 2, y: (pts.la.y + pts.ra.y) / 2 };
      opt.lengthPx = Math.hypot(am.x - hm.x, am.y - hm.y) + opt.liftPx; opt.stretch = true;
    }
  } else {
    a = pts.rs.x < pts.ls.x ? pts.rs : pts.ls; b = a === pts.rs ? pts.ls : pts.rs;
    opt.ease = { om: 1.06, vua: 1.12, rong: 1.22 }[item.fit] || 1.12;
  }
  const T = garmentTransform(kind, a, b, g.w, g.h, opt);
  ctx.save(); ctx.translate(T.cx, T.cy); ctx.rotate(T.angle); ctx.translate(0, -T.lift); ctx.scale(T.sx, T.sy);
  ctx.drawImage(g.canvas, T.ox, T.oy); ctx.restore();
}
function drawOutfit(ctx, lm, w, h, hipHalf, sel = { top: S.arTop, bottom: S.arBottom, dress: S.arDress }) {
  const pts = getPts(lm, w, h);
  if (!pts.ls || !pts.rs || !pts.lh || !pts.rh) return;
  if (sel.dress) {
    const it = byId(sel.dress);
    if (GIMG[it.id]) { drawGarmentImg(ctx, pts, it, hipHalf); return; }
    const a = pts.rs.x < pts.ls.x ? pts.rs : pts.ls, b = a === pts.rs ? pts.ls : pts.rs; const hm = { x: (pts.lh.x + pts.rh.x) / 2, y: (pts.lh.y + pts.rh.y) / 2 };
    const F = frame(a, b, hm); const kneeY = F.toL({ x: (pts.lk.x + pts.rk.x) / 2, y: (pts.lk.y + pts.rk.y) / 2 }).y * .98;
    const hh = (hipHalf || Math.hypot(pts.ls.x - pts.rs.x, pts.ls.y - pts.rs.y) * .52) * (it.draw.skirt === 'aline' ? 1.45 : 1.12);
    drawTop(ctx, pts, it, hipHalf, { kneeY, half: hh }); return;
  }
  if (sel.bottom && pts.lk && pts.rk && Math.min(pts.lk.v, pts.rk.v) > .3 && pts.lk.y < h * 1.05) {
    const it = byId(sel.bottom); GIMG[it.id] ? drawGarmentImg(ctx, pts, it, hipHalf) : drawBottom(ctx, pts, it, hipHalf);
  }
  if (sel.top) { const it = byId(sel.top); GIMG[it.id] ? drawGarmentImg(ctx, pts, it, hipHalf) : drawTop(ctx, pts, it, hipHalf); }
}
/* Tư thế chuẩn để vẽ ảnh thu nhỏ và ma-nơ-canh */
const CANON = (() => {
  const lm = []; for (let i = 0; i < 33; i++) lm.push({ x: .5, y: .5, visibility: 1 });
  const set = (i, x, y) => lm[i] = { x, y, visibility: 1 };
  set(11, .66, .2); set(12, .34, .2); set(13, .76, .42); set(14, .24, .42); set(15, .8, .62); set(16, .2, .62); set(17, .81, .66); set(18, .19, .66); set(19, .8, .67); set(20, .2, .67); set(23, .6, .55); set(24, .4, .55); set(25, .6, .78); set(26, .4, .78); set(27, .6, .98); set(28, .4, .98); return lm;
})();
/* Đổi màu sản phẩm: đổi màu dùng để chấm điểm và đổi ảnh (thẻ sản phẩm + AR) */
function setColor(pid, key) {
  const p = byId(pid); const c = p?.colors?.find(c => c.key === key); if (!c) return;
  p.color = c; if (GIMGV[pid]?.[key]) GIMG[pid] = GIMGV[pid][key];
  render(); drawARPhoto();
}
const swatches = p => p.colors ? `<div class="cols" role="group" aria-label="Chọn màu">${p.colors.map(c => `<button class="csw" data-pid="${p.id}" data-ck="${c.key}" style="background:${c.hex}" title="${c.name}" aria-label="Màu ${c.name}" aria-pressed="${p.color.key === c.key}"></button>`).join('')}<span class="note">${p.colors.length} màu</span></div>` : '';
function thumb(cv, p) {
  const w = cv.width = 192, h = cv.height = 240; const ctx = cv.getContext('2d'); ctx.clearRect(0, 0, w, h);
  const g = GIMG[p.id];
  if (g) { const k = Math.min((w - 16) / g.w, (h - 16) / g.h); ctx.drawImage(g.canvas, (w - g.w * k) / 2, (h - g.h * k) / 2, g.w * k, g.h * k); return; }
  const sel = { top: p.kind === 'top' ? p.id : null, bottom: p.kind === 'bottom' ? p.id : null, dress: p.kind === 'dress' ? p.id : null };
  ctx.save();
  if (p.kind === 'bottom') { ctx.translate(w * .5, 0); ctx.scale(.9, .9); ctx.translate(-w * .5, -h * .42); }
  else if (p.kind === 'top') { ctx.translate(w * .5, 0); ctx.scale(1.5, 1.5); ctx.translate(-w * .5, -h * .1); }
  else { ctx.translate(w * .5, 0); ctx.scale(1.08, 1.08); ctx.translate(-w * .5, -h * .12); }
  drawOutfit(ctx, CANON, w, h, w * .17, sel); ctx.restore();
}

/* ---------------- MediaPipe (ưu tiên file trong ./mp, nếu không có thì CDN) ---------------- */
const VER = '1.2.3';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}`;
const MODEL_CDN = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task';
const SEG_CDN = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
let lmk = null, lmkP = null, mode = 'IMAGE', seg = null;
const hasGL = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
const mpErr = e => 'Không chạy được MediaPipe: ' + (e?.message || e) + '. Kiểm tra kết nối mạng (lần đầu cần tải mô hình) hoặc chạy "tai-mediapipe-offline.bat" để dùng không cần mạng. Quiz, FFIT, chấm điểm, size vẫn dùng bình thường.';
function setStatus(t, err, el = '#status') { const s = $(el); s.textContent = t; s.classList.toggle('err', !!err); }
async function fetchBytes(url, onp) {
  const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
  const total = +r.headers.get('content-length') || 9.4e6; const rd = r.body.getReader(); const parts = []; let got = 0;
  for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onp && onp(got, total); }
  const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
async function loadModel() {
  if (lmk) return lmk; if (lmkP) return lmkP;
  lmkP = (async () => {
    const bar = $('#loadbar'); bar.hidden = false;
    setStatus('Đang tải MediaPipe (chỉ lần đầu)…');
    let vision, base;
    try { vision = await import('../mp/vision_bundle.mjs'); base = new URL('../mp/wasm', import.meta.url).href; }
    catch { vision = await import(CDN + '/vision_bundle.mjs'); base = CDN + '/wasm'; }
    const onp = (g, t) => { bar.firstElementChild.style.width = Math.min(100, g / t * 100) + '%'; setStatus(`Đang tải mô hình dáng người: ${(g / 1e6).toFixed(1)} / ${(t / 1e6).toFixed(1)} MB`); };
    let model;
    try { model = await fetchBytes('mp/pose_landmarker_full.task', onp); } catch { model = await fetchBytes(MODEL_CDN, onp); }
    setStatus('Đang khởi động bộ chạy WebAssembly…');
    const fs = await vision.FilesetResolver.forVisionTasks(base);
    const mk = delegate => vision.PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetBuffer: model, delegate }, runningMode: 'IMAGE', numPoses: 1, outputSegmentationMasks: true });
    try { if (location.hash === '#cpu' || !hasGL) throw new Error('no webgl2'); lmk = await mk('GPU'); }
    catch (e) {
      console.warn('GPU không dùng được, chuyển sang CPU', e);
      lmk = await mk('CPU');
    }
    /* bộ tách nền dự phòng khi mặt nạ của Pose không có */
    try {
      let sb; try { sb = await fetchBytes('mp/selfie_segmenter.tflite'); } catch { sb = await fetchBytes(SEG_CDN); }
      seg = await vision.ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetBuffer: sb, delegate: 'CPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
    } catch (e2) { console.warn('Không tạo được bộ tách nền', e2); seg = null; }
    bar.hidden = true; mode = 'IMAGE'; setStatus('Đã sẵn sàng.'); return lmk;
  })();
  try { return await lmkP; } catch (e) { lmkP = null; $('#loadbar').hidden = true; throw e; }
}
async function setMode(m) { if (mode !== m) { await lmk.setOptions({ runningMode: m }); mode = m; } }

/* ---------------- Phân tích ảnh ---------------- */
let photoCanvas = null;
function maskWidth(mask, W, H, y, cx, minX = 0, maxX = W - 1) {
  y = Math.round(y); cx = Math.round(cx); if (y < 0 || y >= H || cx < 0 || cx >= W) return null;
  minX = Math.max(0, Math.round(minX)); maxX = Math.min(W - 1, Math.round(maxX));
  const at = x => mask[y * W + x] > .5;
  if (!at(cx)) { let f = null; for (let d = 1; d < W * .05; d++) { if (cx + d < W && at(cx + d)) { f = cx + d; break; } if (cx - d >= 0 && at(cx - d)) { f = cx - d; break; } } if (f == null) return null; cx = f; }
  let l = cx, r = cx; while (l > minX && at(l - 1)) l--; while (r < maxX && at(r + 1)) r++; return { l, r, w: r - l + 1 };
}
/* Vị trí x của cánh tay (vai→khuỷu→cổ tay→ngón tay) tại hàng y; null nếu tay không đi qua hàng đó */
function armXAt(g, ids, y) {
  const pts = ids.map(g);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1]; if (a.v < .3 || b.v < .3) continue;
    const y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y); if (y < y0 || y > y1 || y1 - y0 < 1) continue;
    const t = (y - a.y) / (b.y - a.y); return a.x + (b.x - a.x) * t;
  }
  return null;
}
function analyze(res, W, H, img, ext) {
  const lm = res.landmarks?.[0]; if (!lm) return null;
  const mk = res.segmentationMasks?.[0] || ext; const mask = mk ? mk.getAsFloat32Array() : null;
  const g = i => ({ x: lm[i].x * W, y: lm[i].y * H, v: lm[i].visibility ?? 1 });
  const ls = g(11), rs = g(12), lh = g(23), rh = g(24);
  const sy = (ls.y + rs.y) / 2, hy = (lh.y + rh.y) / 2, T = hy - sy;
  const cxAt = y => { const t = (y - sy) / T; return (ls.x + rs.x) / 2 * (1 - t) + (lh.x + rh.x) / 2 * t; };
  const shLm = Math.hypot(ls.x - rs.x, ls.y - rs.y), hipLm = Math.hypot(lh.x - rh.x, lh.y - rh.y);
  /* Giới hạn bề ngang thân: không vượt qua mép trong của cánh tay (tay buông sát người
     làm mặt nạ dính liền thân + tay) và không quá xa tâm hông. */
  const armHalf = shLm * .12, capHalf = Math.max(hipLm, shLm * .55) * 1.05;
  const bounds = y => {
    const cx = cxAt(y); let lo = cx - capHalf, hi = cx + capHalf;
    for (const ids of [[11, 13, 15, 19], [12, 14, 16, 20]]) {
      const ax = armXAt(g, ids, y); if (ax == null) continue;
      if (ax < cx) lo = Math.max(lo, ax + armHalf); else hi = Math.min(hi, ax - armHalf);
    }
    return [cx, lo, hi];
  };
  const mw = y => { const [cx, lo, hi] = bounds(y); return lo < hi ? maskWidth(mask, W, H, y, cx, lo, hi) : null; };
  let waist = null, hip = null, bust = null; const warn = [];
  if (mask) {
    /* Ngực: chỗ rộng nhất của thân (giữa hai tay) trong 15–40% đoạn vai→hông */
    for (let y = sy + .15 * T; y <= sy + .4 * T; y += 1) { const r = mw(y); if (r && (!bust || r.w > bust.w)) { bust = r; bust.y = y; } }
    /* Eo tự nhiên: chỗ hẹp nhất trong 55–90% đoạn vai→hông (dưới ngực, trên hông) */
    for (let y = sy + .55 * T; y <= sy + .9 * T; y += 1) { const r = mw(y); if (r && (!waist || r.w < waist.w)) { waist = r; waist.y = y; } }
    for (let y = hy - .05 * T; y <= hy + .3 * T; y += 1) { const r = mw(y); if (r && (!hip || r.w > hip.w)) { hip = r; hip.y = y; } }
  }
  if (!waist || !hip) warn.push('Không đọc được mặt nạ cơ thể, dùng khoảng cách điểm mốc thay thế.');
  const sh = shLm, wa = waist ? waist.w : hipLm * 1.2, hi = hip ? hip.w : hipLm * 1.55;
  if (hip && waist && hip.w > waist.w * 1.7) warn.push('Độ rộng hông lớn bất thường, có thể tay đang chạm người. Hãy dang tay ra một chút.');
  if (Math.abs(ls.y - rs.y) > shLm * .15) warn.push('Vai nghiêng, nên đứng thẳng và nhìn thẳng camera.');
  let top = null; const nose = g(0);
  /* Đỉnh đầu: đi từ mũi lên trên theo mặt nạ cơ thể, dừng ở mép tóc (tránh nhiễu nền phía trên) */
  if (mask) {
    const cx = Math.round(nose.x), y0 = Math.round(nose.y); let miss = 0;
    if (cx >= 0 && cx < W && y0 >= 0 && y0 < H) { top = y0; for (let y = y0; y >= 0; y--) { if (mask[y * W + cx] > .5) { top = y; miss = 0; } else if (++miss > H * .01) break; } }
  }
  const feet = [29, 30, 31, 32].map(g).filter(p => p.v > .5 && p.y < H * 1.02);
  const bottom = feet.length ? Math.max(...feet.map(p => p.y)) : null;
  const hpx = top != null && bottom != null ? bottom - top : null;
  const skin = sampleSkin(img, lm, W, H);
  mk && mk.close && mk.close();
  return { metrics: { sh, wa, hi, shLm, hipLm, T, waist, hip, bust, bustW: bust?.w ?? null, top, bottom, hpx, warn, lm, W, H }, skin };
}
function sampleSkin(img, lm, W, H) {
  const ctx = img.getContext('2d', { willReadFrequently: true });
  const g = i => ({ x: lm[i].x * W, y: lm[i].y * H });
  const eL = g(2), eR = g(5), mL = g(9), mR = g(10), eyeD = Math.hypot(eL.x - eR.x, eL.y - eR.y);
  if (eyeD < 6) return null;
  const sz = Math.max(3, Math.round(eyeD * .28));
  const cheek = (e, m) => ({ x: e.x + (m.x - e.x) * .55 + (e.x - (eL.x + eR.x) / 2) * .25, y: e.y + (m.y - e.y) * .55 });
  const pts = [cheek(eL, mL), cheek(eR, mR)]; const px = [];
  for (const c of pts) {
    const x0 = Math.round(c.x - sz / 2), y0 = Math.round(c.y - sz / 2); if (x0 < 0 || y0 < 0 || x0 + sz > W || y0 + sz > H) continue;
    const d = ctx.getImageData(x0, y0, sz, sz).data; for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2]]);
  }
  if (px.length < 9) return null;
  const lum = p => .299 * p[0] + .587 * p[1] + .114 * p[2]; px.sort((a, b) => lum(a) - lum(b));
  const core = px.slice(Math.floor(px.length * .2), Math.ceil(px.length * .8));
  const avg = [0, 1, 2].map(j => core.reduce((a, p) => a + p[j], 0) / core.length);
  return { ...skinFromRgb(avg), patches: pts.map(c => ({ x: c.x - sz / 2, y: c.y - sz / 2, s: sz })) };
}
function circNow() { const m = S.photo?.metrics; return m ? photoCirc(m, currentMeas().H) : null; }
function drawAnalysis() {
  const cv = $('#cv'); if (!photoCanvas || !S.photo?.metrics?.lm) return;
  const m = S.photo.metrics; cv.width = photoCanvas.width; cv.height = photoCanvas.height; const ctx = cv.getContext('2d');
  ctx.drawImage(photoCanvas, 0, 0);
  const W = cv.width, lw = Math.max(2, W / 300);
  const lm = m.lm, g = i => ({ x: lm[i].x * W, y: lm[i].y * cv.height });
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = lw;
  [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]].forEach(([a, b]) => { const p = g(a), q = g(b); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); });
  ctx.fillStyle = '#fff'; for (let i = 0; i < 33; i++) { const p = g(i); ctx.beginPath(); ctx.arc(p.x, p.y, lw * 1.4, 0, 7); ctx.fill(); }
  const fs = Math.max(12, W / 45); ctx.font = `600 ${fs}px "Segoe UI",sans-serif`;
  const line = (x1, x2, y, c, t) => { ctx.strokeStyle = c; ctx.lineWidth = lw * 1.6; ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); const tw = ctx.measureText(t).width; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x2 + 6, y - fs * .8, tw + 8, fs * 1.2); ctx.fillStyle = '#fff'; ctx.fillText(t, x2 + 10, y + fs * .25); };
  const ls = g(11), rs = g(12);
  line(Math.min(ls.x, rs.x), Math.max(ls.x, rs.x), (ls.y + rs.y) / 2, '#f0755f', `Vai ${Math.round(m.sh)} px`);
  if (m.bust) line(m.bust.l, m.bust.r, m.bust.y, '#c79ad8', `Ngực ${m.bust.w} px`);
  if (m.waist) line(m.waist.l, m.waist.r, m.waist.y, '#6fc2b6', `Eo ${m.waist.w} px`);
  if (m.hip) line(m.hip.l, m.hip.r, m.hip.y, '#e3bb57', `Hông ${m.hip.w} px`);
  if (m.top != null && m.bottom != null) {
    /* Thước chiều cao đặt ngay cạnh người (bên trái thân), từ đỉnh đầu đến gót chân */
    const xs = [11, 12, 13, 14, 15, 16, 23, 24, 27, 28].map(i => g(i).x), minX = Math.min(...xs);
    const tw = ctx.measureText('Cao 0000 px').width + 8; let x = minX - W * .05; if (x < tw + 8) x = Math.max(...xs) + W * .05;
    const left = x < minX, tick = W * .015;
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = lw; ctx.setLineDash([lw * 3, lw * 3]); ctx.beginPath(); ctx.moveTo(x, m.top); ctx.lineTo(x, m.bottom); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x - tick, m.top); ctx.lineTo(x + tick, m.top); ctx.moveTo(x - tick, m.bottom); ctx.lineTo(x + tick, m.bottom); ctx.stroke();
    const ty = (m.top + m.bottom) / 2, tx = left ? x - tw - 6 : x + 6;
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(tx, ty - fs, tw, fs * 1.3); ctx.fillStyle = '#fff'; ctx.fillText(`Cao ${Math.round(m.hpx)} px`, tx + 4, ty);
  }
  const sk = S.photo.skin; if (sk) { ctx.strokeStyle = '#fff'; ctx.lineWidth = lw; sk.patches.forEach(p => ctx.strokeRect(p.x, p.y, p.s, p.s)); }
  cv.hidden = false; $('#ph').hidden = true;
}
/* Điền vòng ngực/eo/mông ước lượng từ ảnh vào ô trống (hoặc ô đã tự điền lần trước).
   Ô bạn tự gõ thì giữ nguyên. */
function fillFromPhoto() {
  const c = circNow(); if (!c) return;
  [['#mN', c.N], ['#mE', c.E], ['#mM', c.M]].forEach(([id, v]) => {
    const el = $(id); if (!(v > 0)) return;
    if (el.value === '' || el.dataset.auto === '1') { el.value = Math.round(v); el.dataset.auto = '1'; }
  });
  save();
}
['#mN', '#mE', '#mM'].forEach(id => $(id).addEventListener('input', e => { delete e.target.dataset.auto; }));
async function handleImage(src) {
  if (S.consent?.mode !== 'all') { setStatus('Cần đồng ý dùng ảnh trước (nút "Quyền riêng tư").', true); return; }
  try {
    const det = await loadModel(); await setMode('IMAGE');
    const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
    const sc = Math.min(1, 900 / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * sc); c.height = Math.round(im.naturalHeight * sc);
    c.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0, c.width, c.height);
    if (src.startsWith('blob:')) URL.revokeObjectURL(src);
    setStatus('Đang dò 33 điểm mốc…');
    const res = det.detect(c);
    let ext = null;
    if (!res.segmentationMasks?.length && seg) { try { const sr = seg.segment(c); const cm = sr.confidenceMasks; ext = cm[cm.length - 1]; } catch (e) { console.warn(e); } }
    const a = analyze(res, c.width, c.height, c, ext);
    if (!a) { setStatus('Không thấy người trong ảnh. Thử ảnh khác, đứng thẳng, đủ sáng.', true); return; }
    photoCanvas = c; S.photo = a;
    if (a.skin) { S.monkAuto = a.skin.monk; S.monk = null; }
    setStatus('Đã phân tích ảnh ngay trên máy. Kết quả ở mục 3 và 4.' + (a.metrics.warn.length ? ' ' + a.metrics.warn.join(' ') : ''), a.metrics.warn.length > 0);
    fillFromPhoto(); drawAnalysis(); render(); drawARPhoto();
  } catch (e) { console.error(e); setStatus(mpErr(e), true); }
}
$('#file').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; handleImage(URL.createObjectURL(f)); });
/* Tỉ lệ mẫu (không cần ảnh / mạng) — để trình bày khi không có MediaPipe */
$('#sampleBtn').addEventListener('click', () => {
  S.photo = { metrics: { sh: 300, wa: 236, hi: 336, shLm: 300, hipLm: 210, hpx: null, warn: [], sample: true }, skin: null };
  photoCanvas = null; setStatus('Đang dùng tỉ lệ mẫu (vai 300 px, eo 236 px, hông 336 px). Đây là số minh họa, không phải ảnh thật.');
  render(); drawARPhoto();
});

/* ---------------- Camera ---------------- */
let stream = null, raf = 0, lastT = -1, hipSm = null;
async function startCam(statusEl) {
  if (S.consent?.mode !== 'all') { setStatus('Cần đồng ý dùng camera trước (nút "Quyền riêng tư").', true, statusEl); return false; }
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('no-api');
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: SMOOTH ? 640 : 960 }, height: { ideal: SMOOTH ? 480 : 720 } }, audio: false });
  } catch (e) {
    const why = !window.isSecureContext ? 'Trang không chạy trên http://localhost nên trình duyệt chặn camera. Hãy mở bằng "chay-demo.bat".'
      : e.name === 'NotAllowedError' ? 'Bạn (hoặc trình duyệt) đã chặn quyền camera. Bấm biểu tượng ổ khóa trên thanh địa chỉ để cho phép.'
        : e.name === 'NotFoundError' ? 'Không tìm thấy webcam.' : 'Không bật được camera: ' + (e.message || e);
    setStatus(why + ' Bạn vẫn có thể dùng "Tải ảnh lên".', true, statusEl); return false;
  }
  const v = $('#vid'); v.srcObject = stream; await v.play(); return true;
}
let paused = false, snapArmed = false, fullSince = 0, lastMsg = '', measureMode = false;
function stopCam() {
  liveMask = null; fitSm = null;
  cancelAnimationFrame(raf); stream?.getTracks().forEach(t => t.stop()); stream = null; snapArmed = false; fullSince = 0;
  $('#arStop').hidden = true; $('#arCam').hidden = false; $('#snapBtn').hidden = true;
  if (measureMode) { /* trả mục 2 về ảnh đã phân tích (nếu có) */
    measureMode = false; $('#camStop').hidden = true; $('#camBtn').hidden = false;
    if (photoCanvas && S.photo?.metrics?.lm) drawAnalysis(); else { const cv = $('#cv'); cv.hidden = true; $('#ph').hidden = false; }
  }
  drawARPhoto();
}
/* Vẽ khung hướng dẫn + lời nhắc lên hình (hình đã lật gương nên chữ đọc bình thường) */
function drawGuide(ctx, fc, W, H, countdown) {
  const fs = Math.max(16, Math.round(W / 34));
  if (!fc.full) {
    ctx.save(); ctx.setLineDash([fs * .6, fs * .5]); ctx.lineWidth = Math.max(2, W / 320); ctx.strokeStyle = 'rgba(255,255,255,.85)';
    const gw = H * .36, gx = (W - gw) / 2, gy = H * .04, gh = H * .92;
    ctx.beginPath(); ctx.arc(W / 2, gy + gh * .07, gh * .06, 0, 7); ctx.stroke();
    ctx.strokeRect(gx, gy + gh * .14, gw, gh * .86); ctx.restore();
  }
  const pad = fs * .5, msg = fc.msg;
  ctx.font = `600 ${fs}px "Segoe UI",sans-serif`;
  const tw = Math.min(W - 2 * pad, ctx.measureText(msg).width + 2 * pad);
  ctx.fillStyle = fc.full ? 'rgba(31,90,83,.85)' : 'rgba(139,29,18,.85)';
  ctx.fillRect((W - tw) / 2, pad, tw, fs * 1.7);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(msg, W / 2, pad + fs * 1.15, W - 3 * pad);
  const P = fc.parts || {}; const items = [['Đầu', P.head], ['Vai', P.shoulders], ['Hông', P.hips], ['Gối', P.knees], ['Chân', P.ankles]];
  const line = items.map(([t, ok]) => `${ok ? '✓' : '✗'} ${t}`).join('   ');
  ctx.font = `600 ${Math.round(fs * .8)}px "Segoe UI",sans-serif`;
  const lw = ctx.measureText(line).width + 2 * pad;
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect((W - lw) / 2, H - fs * 1.9, lw, fs * 1.4);
  ctx.fillStyle = '#fff'; ctx.fillText(line, W / 2, H - fs * .9);
  if (countdown != null) {
    ctx.font = `700 ${Math.round(H / 4)}px "Segoe UI",sans-serif`; ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.fillText(String(countdown), W / 2, H * .58);
  }
  ctx.textAlign = 'start';
}
async function snapFromVideo() {
  const v = $('#vid'); snapArmed = false; fullSince = 0; $('#snapBtn').disabled = false;
  const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
  const x = c.getContext('2d'); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(v, 0, 0); /* lưu giống hình gương người dùng thấy */
  paused = true;
  try { await handleImage(c.toDataURL('image/jpeg', .92)); } finally {
    try { await setMode('VIDEO'); } catch { }
    if (measureMode) { /* đo xong ở mục 2: tắt camera, giữ ảnh phân tích */
      measureMode = false; paused = false; cancelAnimationFrame(raf); stream?.getTracks().forEach(t => t.stop()); stream = null;
      $('#camStop').hidden = true; $('#camBtn').hidden = false; drawARPhoto(); return;
    }
    paused = false; if (stream) { lastT = -1; raf = requestAnimationFrame(liveLoop); }
  }
  setStatus('Đã đo dáng từ khung hình (xem mục 3, 4). Bạn vẫn đang soi gương trực tiếp.', false, '#arStatus');
}
function liveLoop() {
  if (!stream || paused) return;
  const v = $('#vid'), cv = measureMode ? $('#cv') : panelMode ? panelFull : $('#arCv'), stEl = measureMode ? '#status' : panelMode ? '#toStatus' : '#arStatus';
  if (v.videoWidth && v.currentTime !== lastT) {
    lastT = v.currentTime; const W = cv.width = v.videoWidth, H = cv.height = v.videoHeight; const ctx = cv.getContext('2d');
    /* chụp đúng 1 khung hình rồi dùng nó cho MỌI bước (dò dáng, vẽ người, vẽ áo, đầu, tay, nền).
       Trước đây mỗi bước đọc thẳng từ camera nên có thể lấy các khung hình khác nhau → áo lệch, trễ so với người */
    let fr = v; if (SMOOTH) { fr = cvOf('snap', W, H); fr.getContext('2d').drawImage(v, 0, 0, W, H); }
    ctx.save(); ctx.translate(W, 0); ctx.scale(-1, 1); ctx.drawImage(fr, 0, 0); ctx.restore();
    const res = lmk.detectForVideo(fr, performance.now()); const raw = res.landmarks?.[0];
    const mk = res.segmentationMasks?.[0];
    const lm = raw ? raw.map(p => ({ ...p, x: 1 - p.x })) : null;
    const fc = framingCheck(lm);
    if (raw && mk && fc.upper) {
      const mask = mk.getAsFloat32Array(); const hy = (raw[23].y + raw[24].y) / 2 * H, cx = (raw[23].x + raw[24].x) / 2 * W;
      const r = maskWidth(mask, W, H, hy + .05 * H, cx); if (r) hipSm = hipSm ? hipSm * .8 + r.w / 2 * .2 : r.w / 2;
    }
    if (mk && !measureMode) buildLiveMask(mk.getAsFloat32Array(), W, H); else liveMask = null;
    mk && mk.close && mk.close();
    if (panelMode && liveMask && BG !== 'none') replaceBg(ctx, fr, W, H);
    /* Chế độ thử áo gần camera: chỉ cần thấy hai vai (đứng/ngồi gần), không bắt buộc thấy hông và chân */
    let gfc = fc;
    const topOnly = !measureMode && !snapArmed && S.arTop && !S.arDress;
    const now = performance.now(); let gA = 1;
    if (panelMode) {                                                     /* khung nổi: hiện áo sau khi đã thấy người ổn định */
      if (fc.parts.shoulders) { lostSince = 0; if (!seenSince) seenSince = now; if (!revealT && now - seenSince > 700) revealT = now; }
      else { if (!lostSince) lostSince = now; if (now - lostSince > 1500) { seenSince = 0; revealT = 0; } }
      gA = revealT ? Math.min(1, (now - revealT) / 900) : 0;
    }
    if (lm && !measureMode && gA > 0) {
      const sm = smoothLm(lm), lay = layerCtx(W, H);
      if (fc.upper) drawOutfit(lay, sm, W, H, hipSm);
      else if (topOnly && fc.parts.shoulders) drawOutfit(lay, withEstimatedHips(sm, W, H), W, H, null, { top: S.arTop });
      compositeGarment(ctx, fr, true, W, H, gA); drawHead(ctx, fr, true, sm, W, H); drawHands(ctx, fr, true, sm, W, H);
      if (!fc.upper && topOnly && fc.parts.shoulders) {
        gfc = { ...fc, full: true, msg: 'Chế độ thử áo gần: chỉ cần thấy đầu và hai vai. Lùi xa nếu muốn thử cả quần, váy.' };
      }
    }
    let countdown = null;
    if (snapArmed) {
      if (fc.full) { if (!fullSince) fullSince = performance.now(); const left = 3 - (performance.now() - fullSince) / 1000; countdown = Math.max(1, Math.ceil(left)); if (left <= 0) { drawGuide(ctx, fc, W, H); snapFromVideo(); return; } }
      else fullSince = 0;
    }
    if (panelMode) { drawPanel(cv, fc, gfc, now); raf = requestAnimationFrame(liveLoop); return; }
    drawGuide(ctx, gfc, W, H, countdown);
    const msg = (snapArmed && !fc.full ? 'Sẽ tự chụp khi thấy đủ người. ' : '') + gfc.msg;
    if (msg !== lastMsg) { lastMsg = msg; setStatus(msg, !gfc.full, stEl); }
  }
  raf = requestAnimationFrame(liveLoop);
}
/* Ước lượng vị trí hông từ hai vai khi hông nằm ngoài khung hình hoặc bị che (ngồi sau bàn).
   Tỉ lệ người trung bình: vai→hông ≈ 1,35 × bề rộng vai; hai khớp hông ≈ 0,72 × bề rộng vai. */
function withEstimatedHips(lm, W, H) {
  const out = lm.map(p => ({ ...p }));
  const a = { x: lm[11].x * W, y: lm[11].y * H }, b = { x: lm[12].x * W, y: lm[12].y * H };
  const ux = b.x - a.x, uy = b.y - a.y, sw = Math.hypot(ux, uy) || 1, hx = ux / sw, hy = uy / sw;
  let nx = -hy, ny = hx; if (ny < 0) { nx = -nx; ny = -ny; }          /* pháp tuyến hướng xuống dưới */
  const mx = (a.x + b.x) / 2 + nx * sw * 1.35, my = (a.y + b.y) / 2 + ny * sw * 1.35;
  const set = (i, s) => { out[i] = { ...out[i], x: (mx + s * hx * sw * .36) / W, y: (my + s * hy * sw * .36) / H, visibility: 1 }; };
  set(23, -1); set(24, 1);
  return out;
}
/* ---------- Làm "mặc thật" hơn: làm mượt, hòa sáng, nếp gấp, bóng đổ, bàn tay đè lên áo ---------- */
let lmSm = null;
let oe = null, SMOOTH = true, BG = 'blur', fpsT = [], fpsShow = 0;
function smoothLm(lm) {
  if (SMOOTH) {
    /* Bộ lọc One Euro: đứng yên thì lọc mạnh (hết rung), di chuyển nhanh thì gần như không lọc (không trễ),
       cộng thêm dự đoán nửa khung hình theo vận tốc để bù thời gian xử lý */
    const t = performance.now() / 1000;
    if (!lmSm || lmSm.length !== lm.length || !oe || t - oe.t > .5) { oe = { t, s: lm.map(p => ({ x: p.x, y: p.y, dx: 0, dy: 0 })) }; lmSm = lm.map(p => ({ ...p })); return lmSm; }
    const dt = Math.max(1 / 120, t - oe.t); oe.t = t;
    const al = fc => { const tau = 1 / (2 * Math.PI * fc); return 1 / (1 + tau / dt); }, ad = al(1.2);
    lmSm = lm.map((p, i) => {
      const q = oe.s[i], vx = (p.x - q.x) / dt, vy = (p.y - q.y) / dt;
      q.dx += (vx - q.dx) * ad; q.dy += (vy - q.dy) * ad;
      const a = al(1.0 + 18 * Math.hypot(q.dx, q.dy));
      q.x += (p.x - q.x) * a; q.y += (p.y - q.y) * a;
      const lead = Math.min(dt, 1 / 30) * .5; return { ...p, x: q.x + q.dx * lead, y: q.y + q.dy * lead };
    });
    return lmSm;
  } /* lọc mượt thích ứng: đứng yên thì mượt, cử động nhanh thì bám sát */
  if (!lmSm || lmSm.length !== lm.length) { lmSm = lm.map(p => ({ ...p })); return lmSm; }
  lmSm = lm.map((p, i) => { const q = lmSm[i], sp = Math.hypot(p.x - q.x, p.y - q.y), a = Math.min(1, .3 + sp * 12); return { ...p, x: q.x + (p.x - q.x) * a, y: q.y + (p.y - q.y) * a }; });
  return lmSm;
}
const CV = {};
function cvOf(name, W, H) { let c = CV[name]; if (!c) c = CV[name] = document.createElement('canvas'); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } return c; }
function layerCtx(W, H) { const c = cvOf('layer', W, H), x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); return x; }
function frameLuma(src, mirror) { const c = cvOf('luma', 16, 12), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, 16, 12); const d = x.getImageData(0, 0, 16, 12).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]; return s / (d.length / 4) / 255; }
let lumaSm = null;
function compositeGarment(ctx, src, mirror, W, H, alpha = 1) {
  const layer = CV.layer; if (!layer) return;
  if (liveMask && mirror) {                    /* áo chỉ nằm trong vùng người (nới mềm 1 chút ở mép) */
    const lx = layer.getContext('2d'); lx.save(); lx.setTransform(1, 0, 0, 1, 0, 0); lx.globalCompositeOperation = 'destination-in';
    lx.filter = SMOOTH ? 'none' : `blur(${Math.max(2, W / 240)}px)`; lx.drawImage(liveMask.cv, 0, 0); lx.restore();
  }
  /* 1) chuyển nếp nhăn, vùng sáng tối của áo thật đang mặc sang áo ảo (nhân với ảnh xám tương phản cao) */
  /*    chỉ lấy chi tiết cục bộ: xám / xám-làm-mờ (phép chia làm bằng color-dodge với ảnh đảo), tính ở 1/4 độ phân giải */
  const qw = Math.max(1, W >> 2), qh = Math.max(1, H >> 2), hp = cvOf('hp', qw, qh), h = hp.getContext('2d');
  h.setTransform(1, 0, 0, 1, 0, 0); h.globalCompositeOperation = 'source-over'; h.filter = 'grayscale(1)';
  if (mirror) { h.translate(qw, 0); h.scale(-1, 1); } h.drawImage(src, 0, 0, qw, qh);
  h.globalCompositeOperation = 'color-dodge'; h.filter = `grayscale(1) blur(${Math.max(2, qw / 40)}px) invert(1)`; h.drawImage(src, 0, 0, qw, qh);
  h.setTransform(1, 0, 0, 1, 0, 0); h.filter = 'none'; h.globalCompositeOperation = 'source-over';
  const sh = cvOf('shade', W, H), x = sh.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.filter = 'none'; x.clearRect(0, 0, W, H); x.drawImage(layer, 0, 0);
  x.globalCompositeOperation = 'multiply'; x.globalAlpha = SMOOTH ? .3 : .6; x.filter = 'contrast(1.4)'; x.drawImage(hp, 0, 0, W, H);
  /* bóng tối nhẹ ở hai mép thân áo cho có khối */
  x.filter = 'none'; x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; x.drawImage(layer, 0, 0); x.globalCompositeOperation = 'source-over';
  /* 2) hòa sáng theo độ sáng khung hình + 3) bóng đổ mềm lên người */
  const L0 = frameLuma(src); lumaSm = lumaSm == null ? L0 : lumaSm * .9 + L0 * .1;
  const br = Math.max(.62, Math.min(1.08, .5 + lumaSm * 1.1));
  ctx.save(); ctx.globalAlpha = alpha; ctx.filter = `brightness(${br.toFixed(3)})`; if (!SMOOTH) { ctx.shadowColor = 'rgba(0,0,0,.38)'; ctx.shadowBlur = W / 70; ctx.shadowOffsetY = W / 300; }
  ctx.drawImage(sh, 0, 0); ctx.restore();
}
/* Bàn tay thật vẽ đè lên áo (khi tay đưa ra trước người, áo không che mất tay).
   Chỉ lấy điểm ảnh có màu da (luật YCbCr) trong vùng quanh bàn tay, để không lộ áo thật phía sau. */
function drawHands(ctx, src, mirror, lm, W, H) {
  for (const [w, p, i] of [[15, 17, 19], [16, 18, 20]]) {
    const a = lm[w], b = lm[p], c = lm[i]; if (!a || !b || !c || (a.visibility ?? 1) < .5) continue;
    const cx = (a.x + b.x + c.x) / 3 * W, cy = (a.y + b.y + c.y) / 3 * H;
    const r = Math.round(Math.max(Math.hypot((c.x - a.x) * W, (c.y - a.y) * H), Math.hypot((b.x - a.x) * W, (b.y - a.y) * H)) * 1.1 + 6);
    const x0 = Math.max(0, Math.round(cx - r)), y0 = Math.max(0, Math.round(cy - r)), x1 = Math.min(W, Math.round(cx + r)), y1 = Math.min(H, Math.round(cy + r));
    const bw = x1 - x0, bh = y1 - y0; if (bw < 4 || bh < 4) continue;
    const ax = a.x * W, ay = a.y * H, fx = c.x * W - ax, fy = c.y * H - ay, fl = (fx * fx + fy * fy) || 1;
    const t = cvOf('hand', bw, bh), tx = t.getContext('2d', { willReadFrequently: true });
    tx.setTransform(1, 0, 0, 1, 0, 0); tx.clearRect(0, 0, bw, bh);
    if (mirror) { tx.translate(bw, 0); tx.scale(-1, 1); tx.drawImage(src, W - x1, y0, bw, bh, 0, 0, bw, bh); } else tx.drawImage(src, x0, y0, bw, bh, 0, 0, bw, bh);
    tx.setTransform(1, 0, 0, 1, 0, 0);
    const id = tx.getImageData(0, 0, bw, bh), d = id.data;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const k = (y * bw + x) * 4, R = d[k], G = d[k + 1], B = d[k + 2];
      const cr = 128 + .5 * R - .4187 * G - .0813 * B, cb = 128 - .1687 * R - .3313 * G + .5 * B;
      const dist = Math.hypot(x0 + x - cx, y0 + y - cy) / r;
      const fwd = ((x0 + x - ax) * fx + (y0 + y - ay) * fy) / fl;                         /* chỉ phần từ cổ tay trở ra */
      const skin = fwd > -.1 && cr > 136 && cr < 180 && cb > 80 && cb < 132 && R > 60 && R > B;
      d[k + 3] = skin && dist < 1 ? Math.round(255 * Math.min(1, (1 - dist) * 4)) : 0;
    }
    tx.putImageData(id, 0, 0); ctx.drawImage(t, x0, y0);
  }
}
/* ---------- Khung thử đồ trực tiếp nổi (giống trải nghiệm "Try-On" trên trang sản phẩm) ---------- */
const panelFull = document.createElement('canvas');
let panelMode = false, panelPid = null, seenSince = 0, lostSince = 0, revealT = 0, sparks = [];
function setTryItem(p) {
  if (p.kind === 'dress') S.arDress = p.id; else { S.arDress = null; if (p.kind === 'top') S.arTop = p.id; else S.arBottom = p.id; }
}
function updatePanelInfo() {
  const p = byId(panelPid); if (!p) return;
  $('#toName').textContent = p.name; $('#toPrice').textContent = `${p.color.name} · ${p.price.toLocaleString('vi-VN')} đ`;
  $('#toCols').innerHTML = swatches(p);
}
async function openTryOn(pid) {
  const p = byId(pid); if (!p) return; panelPid = pid; setTryItem(p);
  $('#tryon').hidden = false; render(); drawARPhoto();
  if (panelMode && stream) { revealT = 0; seenSince = 0; return; }   /* đổi món: phát lại hiệu ứng mặc */
  if (S.consent?.mode !== 'all') { setStatus('Cần đồng ý dùng camera (nút "Quyền riêng tư").', true, '#toStatus'); return; }
  if (stream) stopCam();
  panelMode = true; seenSince = 0; lostSince = 0; revealT = 0; sparks = [];
  setStatus('Đang tải mô hình nhận dáng…', false, '#toStatus');
  try { await loadModel(); } catch (e) { setStatus(mpErr(e), true, '#toStatus'); panelMode = false; return; }
  if (!panelMode) return;
  if (!(await startCam('#toStatus'))) { panelMode = false; return; }
  if (!panelMode) { stopCam(); return; }
  await setMode('VIDEO');
  hipSm = null; lastT = -1; lastMsg = ''; paused = false; lmSm = null; lumaSm = null;
  liveLoop();
}
function closeTryOn() {
  const was = panelMode; panelMode = false; $('#tryon').hidden = true;
  if (was && stream) stopCam();
}
/* Bóng người (đầu + vai) làm khung hướng dẫn, trong khung sáng, ngoài khung tối */
function silhouette(c, w, h) {
  c.beginPath(); c.arc(w / 2, h * .33, w * .15, 0, Math.PI * 2);
  c.moveTo(w * .08, h); c.lineTo(w * .08, h * .72); c.quadraticCurveTo(w * .1, h * .55, w * .32, h * .52);
  c.quadraticCurveTo(w * .42, h * .5, w * .43, h * .46); c.lineTo(w * .57, h * .46); c.quadraticCurveTo(w * .58, h * .5, w * .68, h * .52);
  c.quadraticCurveTo(w * .9, h * .55, w * .92, h * .72); c.lineTo(w * .92, h); c.closePath();
}
function drawPanel(full, fc, gfc, now) {
  const out = $('#toCv'), ow = out.width, oh = out.height, c = out.getContext('2d');
  fpsT.push(now); while (fpsT.length && now - fpsT[0] > 1000) fpsT.shift();
  const k = Math.max(ow / full.width, oh / full.height), dw = full.width * k, dh = full.height * k;
  c.drawImage(full, (ow - dw) / 2, (oh - dh) / 2, dw, dh);
  const p = byId(panelPid); let msg;
  if (!revealT) {
    c.save(); c.fillStyle = 'rgba(8,10,18,.6)'; c.beginPath(); c.rect(0, 0, ow, oh); silhouette(c, ow, oh); c.fill('evenodd');
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 2; c.setLineDash([6, 6]); silhouette(c, ow, oh); c.stroke(); c.restore();
    msg = !fc.person ? 'Đưa mặt và vai vào khung' : !fc.parts.shoulders ? 'Lùi lại một chút để thấy hai vai' : 'Giữ yên…';
  } else {
    const needFull = p && p.kind !== 'top';
    msg = needFull && !fc.upper ? 'Lùi lại để thấy hông và chân' : `Đang mặc thử: ${p?.name || ''}${p?.colors ? ' (' + p.color.name + ')' : ''}`;
  }
  /* hiệu ứng lấp lánh + vệt quét sáng khi áo đang "mặc" vào */
  const t = revealT ? (now - revealT) / 1000 : -1, magic = t >= 0 && t < 1.6;
  if (magic) {
    const y = oh * (.25 + t / 1.6 * .8), g = c.createLinearGradient(0, y - 40, 0, y + 40);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, y - 40, ow, 80);
  }
  const nNew = magic ? 7 : !revealT ? 1 : 0;
  for (let i = 0; i < nNew; i++) sparks.push({ x: ow * (.15 + Math.random() * .7), y: oh * (.3 + Math.random() * .65), vx: (Math.random() - .5) * .6, vy: -.3 - Math.random() * .9, life: 1, s: 1 + Math.random() * 2.5 });
  c.save(); c.globalCompositeOperation = 'lighter';
  sparks = sparks.filter(s => (s.life -= .022) > 0);
  for (const s of sparks) {
    s.x += s.vx; s.y += s.vy; const r = s.s * 3, g = c.createRadialGradient(s.x, s.y, 0, s.x, s.y, r);
    g.addColorStop(0, `rgba(255,255,255,${.9 * s.life})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(s.x - r, s.y - r, r * 2, r * 2);
  }
  c.restore();
  c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(8, 8, 74, 22); c.fillStyle = '#fff'; c.font = '600 13px "Segoe UI",sans-serif'; c.fillText(`${fpsT.length} hình/giây`, 14, 24);
  if (msg !== lastMsg) { lastMsg = msg; setStatus(msg, false, '#toStatus'); }
}
$('#toClose').addEventListener('click', closeTryOn);
$('#toCols').addEventListener('click', e => { const b = e.target.closest('button.csw'); if (b) { setColor(+b.dataset.pid, b.dataset.ck); revealT = revealT && performance.now(); } });
const stepItem = d => { const i = CATALOG.findIndex(p => p.id === panelPid); const n = CATALOG[(i + d + CATALOG.length) % CATALOG.length]; openTryOn(n.id); };
$('#toPrev').addEventListener('click', () => stepItem(-1)); $('#toNext').addEventListener('click', () => stepItem(1));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#tryon').hidden) closeTryOn(); });
/* Thay phông nền: nền mờ hoặc nền trơn kiểu studio, người giữ nguyên theo vùng người */
function replaceBg(ctx, v, W, H) {
  const b = cvOf('bg', W, H), x = b.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.filter = 'none';
  if (BG === 'blur') {
    const q = cvOf('bgq', W >> 2, H >> 2), qx = q.getContext('2d'); qx.setTransform(-1, 0, 0, 1, q.width, 0); qx.filter = 'blur(4px)'; qx.drawImage(v, 0, 0, q.width, q.height); qx.filter = 'none';
    x.drawImage(q, 0, 0, W, H); x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(0, 0, W, H);
  } else {
    const g = x.createRadialGradient(W / 2, H * .45, H * .1, W / 2, H * .5, H * .9); g.addColorStop(0, '#f6f1ec'); g.addColorStop(1, '#d9ccc4');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  }
  /* người: khung hình gốc cắt theo vùng người (mép mềm) rồi đặt lên nền mới */
  const pc = cvOf('person', W, H), px = pc.getContext('2d'); px.setTransform(1, 0, 0, 1, 0, 0); px.globalCompositeOperation = 'source-over'; px.clearRect(0, 0, W, H);
  px.drawImage(ctx.canvas, 0, 0); px.globalCompositeOperation = 'destination-in'; px.filter = 'blur(1.5px)'; px.drawImage(liveMask.cv, 0, 0); px.filter = 'none'; px.globalCompositeOperation = 'source-over';
  x.drawImage(pc, 0, 0); ctx.drawImage(b, 0, 0);
}
$('#toBg').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.bg === 'fit') { SMOOTH = !SMOOTH; b.textContent = 'Bản mượt: ' + (SMOOTH ? 'bật' : 'tắt'); if (panelMode && panelPid) { const id = panelPid; closeTryOn(); openTryOn(id); } return; }
  BG = b.dataset.bg; $('#toBg').querySelectorAll('button[data-bg]:not([data-bg=fit])').forEach(x => x.setAttribute('aria-pressed', x === b));
});
async function arLive() {
  if (panelMode) closeTryOn();
  if (stream && measureMode) stopCam();
  if (stream) return;
  setStatus('Đang bật camera…', false, '#arStatus');
  try { await loadModel(); } catch (e) { setStatus(mpErr(e), true, '#arStatus'); return; }
  if (!(await startCam('#arStatus'))) return;
  await setMode('VIDEO');
  $('#arStop').hidden = false; $('#arCam').hidden = true; $('#snapBtn').hidden = false; $('#snapBtn').disabled = false;
  const cv = $('#arCv'); cv.hidden = false; $('#arPh').hidden = true; cv.classList.remove('mirror');
  hipSm = null; lastT = -1; lastMsg = ''; paused = false; lmSm = null; lumaSm = null;
  liveLoop();
}
$('#arCam').addEventListener('click', arLive); $('#arStop').addEventListener('click', stopCam);
$('#snapBtn').addEventListener('click', () => { snapArmed = true; fullSince = 0; $('#snapBtn').disabled = true; setStatus('Lùi ra để thấy từ đầu đến chân; khi đủ người sẽ đếm 3 giây rồi tự chụp.', false, '#arStatus'); });
$('#fsBtn').addEventListener('click', () => { const st = $('#arStage'); document.fullscreenElement ? document.exitFullscreen() : st.requestFullscreen?.(); });
/* Đo dáng trực tiếp bằng webcam ngay tại mục 2 (không thử đồ) */
async function measureLive() {
  if (panelMode) closeTryOn();
  if (stream) stopCam();
  setStatus('Đang bật camera…');
  try { await loadModel(); } catch (e) { setStatus(mpErr(e), true); return; }
  measureMode = true;
  if (!(await startCam('#status'))) { measureMode = false; return; }
  await setMode('VIDEO');
  $('#camBtn').hidden = true; $('#camStop').hidden = false;
  const cv = $('#cv'); cv.hidden = false; $('#ph').hidden = true;
  hipSm = null; lastT = -1; lastMsg = ''; paused = false; snapArmed = true; fullSince = 0;
  liveLoop();
}
$('#camBtn').addEventListener('click', measureLive);
$('#camStop').addEventListener('click', () => { stopCam(); setStatus('Đã tắt camera.'); });
function drawARPhoto() {
  if (stream) return; const cv = $('#arCv');
  if (!photoCanvas || !S.photo?.metrics?.lm) {
    cv.width = 480; cv.height = 640; const c = cv.getContext('2d'); c.fillStyle = '#efe4df'; c.fillRect(0, 0, 480, 640);
    const lm = CANON.map(p => ({ x: p.x, y: p.y * .86 + .1, visibility: 1 })); const g = i => ({ x: lm[i].x * 480, y: lm[i].y * 640 });
    c.fillStyle = 'rgba(120,100,100,.35)'; c.strokeStyle = 'rgba(120,100,100,.35)'; c.lineCap = 'round';
    c.beginPath(); c.arc(240, g(11).y - 70, 38, 0, 7); c.fill(); c.lineWidth = 40;
    [[11, 13], [12, 14], [13, 15], [14, 16], [23, 25], [24, 26], [25, 27], [26, 28]].forEach(([a, b]) => { const p = g(a), q = g(b); c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke(); });
    c.beginPath(); const A = g(12), B = g(11), C = g(23), D = g(24); c.moveTo(A.x, A.y); c.lineTo(B.x, B.y); c.lineTo(C.x, C.y); c.lineTo(D.x, D.y); c.closePath(); c.fill();
    drawOutfit(c, lm, 480, 640, 480 * .12);
    c.fillStyle = 'rgba(0,0,0,.55)'; c.font = '600 14px "Segoe UI",sans-serif'; c.fillText('Ma-nơ-canh mẫu: tải ảnh hoặc bật webcam để thử trên người', 14, 628);
    cv.hidden = false; $('#arPh').hidden = true; return;
  }
  cv.width = photoCanvas.width; cv.height = photoCanvas.height; const ctx = cv.getContext('2d'); ctx.drawImage(photoCanvas, 0, 0);
  const m = S.photo.metrics, lay = layerCtx(cv.width, cv.height); drawOutfit(lay, m.lm, cv.width, cv.height, m.hi / 2);
  lumaSm = null; compositeGarment(ctx, photoCanvas, false, cv.width, cv.height); drawHands(ctx, photoCanvas, false, m.lm, cv.width, cv.height); lumaSm = null;
  cv.hidden = false; $('#arPh').hidden = true;
}

/* ---------------- Render ---------------- */
function render() {
  const m = currentMeas(), thr = thresholds();
  const shape = resolveShape({ override: S.override, meas: m, photoMetrics: S.photo?.metrics, thresholds: thr });
  const ff = ffit(m), ps = photoShape(S.photo?.metrics, thr);
  const sh = SHAPES[shape.g];
  $('#verdict').innerHTML = `<div class="verdict"><span>Dáng dùng để gợi ý:</span><b>${sh.name}</b><span class="note">nguồn: ${shape.src}</span></div>
  <div class="note">Ưu tiên: ${sh.prio.map(t => TAG[t]).join(', ')}. Hạ điểm: ${sh.avoid.map(t => TAG[t]).join(', ')}.</div>`;
  /* bảng ảnh */
  const pm = S.photo?.metrics, circ = circNow();
  if (pm) {
    const k = circ?.k; const cm = v => k ? f2(v * k, 1) + ' cm' : '–';
    $('#photoTbl').innerHTML = `<div class="scroll"><table><thead><tr><th>Đại lượng</th><th>Cách đo</th><th class="num">px</th><th class="num">cm (quy đổi)</th></tr></thead><tbody>
   <tr><td>Vai</td><td>Khoảng cách điểm mốc 11–12</td><td class="num">${f2(pm.sh, 0)}</td><td class="num">${cm(pm.sh)}</td></tr>
   <tr><td>Ngực</td><td>Chỗ rộng nhất của thân (bỏ phần tay), 15–40% đoạn vai→hông</td><td class="num">${pm.bustW ? f2(pm.bustW, 0) : '–'}</td><td class="num">${pm.bustW ? cm(pm.bustW) : '–'}</td></tr>
   <tr><td>Eo</td><td>Chỗ hẹp nhất của thân (bỏ phần tay), 55–90% đoạn vai→hông</td><td class="num">${f2(pm.wa, 0)}</td><td class="num">${cm(pm.wa)}</td></tr>
   <tr><td>Hông</td><td>Chỗ rộng nhất của mặt nạ quanh điểm mốc 23–24</td><td class="num">${f2(pm.hi, 0)}</td><td class="num">${cm(pm.hi)}</td></tr>
   <tr><td>Chiều cao trong ảnh</td><td>Đỉnh đầu (mặt nạ) đến gót/mũi chân (29–32)</td><td class="num">${pm.hpx ? f2(pm.hpx, 0) : (pm.sample ? 'mẫu' : 'không thấy chân')}</td><td class="num">${k ? `1 px = ${f2(k, 3)} cm` : '–'}</td></tr>
  </tbody></table></div>
  ${ps ? `<div class="formula">Tỉ lệ: hông/vai = ${f2(ps.r, 3)} · eo/TB(vai,hông) = ${f2(ps.wAvg)} · eo/max = ${f2(ps.wMax)} · ngưỡng chênh ${Math.round(thr.t * 100)}%</div>
  <ol style="margin:6px 0;padding-left:20px;font-size:14px">${ps.steps.map(s => `<li class="${s === ps.hit ? 'ok' : 'no'}">${s.t} ${s === ps.hit ? '→ <b>' + SHAPES[s.g].name + '</b>' : s.ok ? '(đúng)' : '(sai)'}</li>`).join('')}</ol>` : ''}
  ${circ ? `<div class="note">Ảnh chỉ cho độ rộng, không cho vòng. Nếu bạn không nhập số đo, demo ước lượng thô vòng = chu vi elip: ngực ≈ ${f2(circ.N, 0)}, eo ≈ ${f2(circ.E, 0)}, mông ≈ ${f2(circ.M, 0)} cm. Độ tin cậy thấp (hệ số 0,6).</div>` : '<div class="note">Cần thấy cả bàn chân và nhập chiều cao để quy đổi px sang cm.</div>'}`;
  } else $('#photoTbl').innerHTML = 'Chưa có ảnh.';
  /* FFIT */
  if (ff) {
    $('#ffitTbl').innerHTML = `<table><thead><tr><th>Dáng FFIT</th><th>Điều kiện</th><th>Giá trị</th><th>Kết quả</th></tr></thead><tbody>${ff.rows.map(r => r.conds.map((c, i) => `<tr${r === ff.hit ? ' style="background:var(--blush)"' : ''}>${i === 0 ? `<td rowspan="${r.conds.length}"><b>${r.name}</b>${r === ff.hit ? '<br><span class="ok">← chọn</span>' : ''}</td>` : ''}<td>${c.t}</td><td>${String(c.v).replace('.', ',')}</td><td class="${c.ok ? 'ok' : 'no'}">${c.ok === null ? 'thiếu dữ liệu' : c.ok ? 'đúng' : 'sai'}</td></tr>`).join('')).join('')}</tbody></table>
  <div class="note" style="margin-top:6px">N = ${m.N}, E = ${m.E}, M = ${m.M}${m.HH ? `, mông cao = ${m.HH}` : ''} cm. ${ff.hit ? `Kết quả: <b>${ff.hit.name}</b> → nhóm ${SHAPES[ff.hit.group].name}.` : 'Không khớp nhóm nào.'}</div>`;
  } else $('#ffitTbl').innerHTML = '<div class="note">Nhập đủ vòng ngực, eo, mông để chạy FFIT.</div>';
  $('#ovShape').value = S.override;
  renderSkin();
  /* trọng số */
  const W = weights(); const ws = (W.a + W.b + W.c) || 1;
  $('#wPv').textContent = f2(W.a); $('#wDv').textContent = f2(W.b); $('#wSv').textContent = f2(W.c);
  $('#fx').innerHTML = `Điểm = ${f2(W.a)} × Sở thích + ${f2(W.b)} × Hợp dáng + ${f2(W.c)} × Size${Math.abs(ws - 1) > .001 ? ` <span class="note">(chia cho tổng ${f2(ws)} để về thang 0–1)</span>` : ''} <span class="note">· trọng số minh họa, cần chỉnh bằng A/B test</span>`;
  /* sản phẩm */
  const D = bodyDims(m, circ);
  const { ins, outs } = rankCatalog(CATALOG, { shape: shape.g, prefs: S, monkIndex: S.monk ?? S.monkAuto ?? 3, D, weights: W, kind: $('#kind').value });
  $('#prods').innerHTML = [...ins, ...outs].map((r, i) => {
    const p = r.p, segw = (v, c) => `<i style="width:${(v * 100).toFixed(1)}%;background:${c}"></i>`;
    return `<article class="prod${i === 0 && r.inStock ? ' top1' : ''}${r.inStock ? '' : ' out'}" data-pid="${p.id}">
  <canvas data-id="${p.id}" width="192" height="240" aria-label="${p.name}"></canvas>
  <div>
   <div class="hd"><div><h3>${r.inStock ? `<span class="rank">#${i + 1}</span>` : ''}${p.name}</h3><div class="note">${p.color.name} · ${STYLES[p.style]} · form ${({ om: 'ôm', vua: 'vừa', rong: 'rộng' })[p.fit]} · ${p.price.toLocaleString('vi-VN')} đ</div>${swatches(p)}</div>
   <div class="sc">${r.inStock ? f2(r.total) : 'đã lọc'}</div></div>
   ${r.inStock ? `<div class="stack">${segw(W.a * r.pref / ws, 'var(--acc)')}${segw(W.b * r.fitF / ws, 'var(--acc2)')}${segw(W.c * r.sz.conf / ws, 'var(--c3)')}</div>
   <div class="brk">Sở thích ${f2(r.pref)} (màu ${f2(r.cm, 1)}, kiểu ${f2(r.st, 1)}, tông da ${f2(r.tone)}) · Hợp dáng ${f2(r.fitF)} (${r.fitWhy} ${f2(r.fit, 1)}${r.adjSum ? ` ${r.adjSum > 0 ? '+' : '−'} ${f2(Math.abs(r.adjSum))} che/khoe` : ''}) · Size ${f2(r.sz.conf)}</div>`
        : `<div class="brk">Bước 1, lọc: hết size ${r.sz.best} (còn ${p.sizes.join(', ')}).</div>`}
   <ul class="why">${r.why.map(t => `<li>${t}</li>`).join('')}${r.warn.map(t => `<li class="warn">${t}</li>`).join('')}</ul>
   <div class="acts"><button data-size="${p.id}" aria-pressed="${S.sizeFor === p.id}">Xem size</button><button data-ar="${p.id}" aria-pressed="${[S.arTop, S.arBottom, S.arDress].includes(p.id)}">Thử trực tiếp</button>${p.tags.map(t => `<span class="tag">${TAG[t]}</span>`).join('')}</div>
  </div></article>`;
  }).join('');
  $('#prods').querySelectorAll('canvas').forEach(c => thumb(c, byId(+c.dataset.id)));
  renderSize(D); renderARPick(); syncChips(); save();
}
function renderSkin() {
  const sk = S.photo?.skin; const cur = S.monk ?? S.monkAuto ?? 3;
  $('#skinOut').innerHTML = sk ? `<div class="skinrow"><div class="patch" style="background:rgb(${sk.rgb})"></div><div>
  <table><tbody><tr><td>RGB trung bình 2 vùng má</td><td class="num">${sk.rgb.join(', ')}</td></tr>
  <tr><td>CIELAB (L*, a*, b*)</td><td class="num">${sk.lab.map(v => f2(v, 1)).join(', ')}</td></tr>
  <tr><td>ITA = arctan((L* − 50) / b*) × 180/π</td><td class="num">${f2(sk.ita, 1)}° → ${sk.cat}</td></tr>
  <tr><td>Tông Monk theo ITA gần nhất</td><td class="num">Monk ${sk.monk + 1} (ΔE ${f2(sk.dE, 1)})</td></tr></tbody></table></div></div>
  <div class="note">Nhóm ITA (Chardon): rất sáng &gt; 55°, sáng 41–55°, trung bình 28–41°, ngăm 10–28°, nâu −30–10°, tối ≤ −30°.</div>`
    : `<div class="note">Chưa có ảnh nên đang dùng tông chọn tay (mặc định Monk 4). Bấm một ô để chọn.</div>`;
  $('#monk').innerHTML = MONK.map((h, i) => `<button class="sw" data-i="${i}" style="background:${h};color:${i > 4 ? '#fff' : '#333'}" aria-pressed="${i === cur}" aria-label="Monk ${i + 1}">${i + 1}</button>`).join('');
  $('#skinNote').innerHTML = S.monk != null && S.monkAuto != null && S.monk !== S.monkAuto
    ? `<div class="note" style="margin-top:6px">Bạn đã chọn lại Monk ${S.monk + 1} thay cho Monk ${S.monkAuto + 1} máy đo. <button class="btn ghost" id="monkAutoBtn" style="min-height:32px;padding:4px 10px">Dùng lại kết quả máy đo</button></div>` : '';
}
$('#monk').addEventListener('click', e => { const b = e.target.closest('.sw'); if (!b) return; S.monk = +b.dataset.i; render(); });
$('#skinNote').addEventListener('click', e => { if (e.target.id === 'monkAutoBtn') { S.monk = null; render(); } });
function renderSize(D) {
  const p = byId(S.sizeFor); const a = sizeAdvice(p.kind, p.fit, D);
  const dims = a.keys;
  const head = `<h3>${p.name} <span class="note">(${({ top: 'áo', bottom: 'quần/váy', dress: 'đầm' })[p.kind]}, form ${({ om: 'ôm', vua: 'vừa', rong: 'rộng' })[p.fit]})</span></h3>`;
  if (!a.best) { $('#sizeOut').innerHTML = head + `<p class="note">${a.note}</p>`; return; }
  const avail = p.sizes.includes(a.best);
  const lvl = a.conf >= .75 ? 'cao' : a.conf >= .5 ? 'trung bình' : 'thấp';
  $('#sizeOut').innerHTML = head + `
  <div class="row" style="gap:18px;margin:10px 0"><div><div class="note">Size khuyên dùng</div><div class="big">${a.best}</div></div>
  <div style="flex:1;min-width:200px"><div class="note">Độ chắc chắn: <b>${lvl}</b></div><div class="conf"><div class="m"><i style="width:${a.conf * 100}%"></i></div><b>${f2(a.conf)}</b></div>
  <div class="note">= điểm khớp ${f2(a.raw)} × hệ số nguồn số đo ${f2(a.srcF)}${a.missing.length ? ` × 0,85 (thiếu ${a.missing.map(k => DIMN[k].toLowerCase()).join(', ')})` : ''}</div></div></div>
  ${a.note ? `<p>${a.note}</p>` : ''}${avail ? '' : `<p style="color:var(--acc);font-weight:600">Sản phẩm này hết size ${a.best}, nên bị lọc khỏi gợi ý.</p>`}
  <div class="scroll"><table><thead><tr><th>Size</th>${dims.map(k => `<th class="num">${DIMN[k]} (tâm ±2)</th>`).join('')}<th class="num">Điểm khớp</th><th>Còn hàng</th></tr></thead><tbody>
  ${a.rows.map(r => `<tr><td><b>${r.s}</b></td>${dims.map(k => `<td class="num${r.s === a.best ? ' hit' : ''}">${CHART[r.s][k]}${r.per[k] != null ? ` <span class="note">(${f2(r.per[k])})</span>` : ''}</td>`).join('')}<td class="num${r.s === a.best ? ' hit' : ''}">${f2(r.sc)}</td><td>${p.sizes.includes(r.s) ? 'có' : '<span class="no">hết</span>'}</td></tr>`).join('')}
  </tbody></table></div>
  <div class="note" style="margin-top:8px">Số đo của bạn: ${dims.map(k => `${DIMN[k]} ${D[k] ? f2(D[k].v, 0) + ' cm (' + D[k].src + ')' : 'chưa có'}`).join(' · ')}. Trọng số chiều: ${dims.map(k => DIMN[k] + ' ' + f2(DIMW[p.kind][k], 1)).join(', ')}. Điểm từng chiều = 1 tại tâm, 0,5 khi lệch 2 cm, giảm tiếp 0,125 mỗi cm. Bảng size là số liệu minh họa.</div>`;
}
function renderARPick() {
  const n = id => byId(id)?.name;
  const ids = S.arDress ? [S.arDress] : [S.arTop, S.arBottom].filter(Boolean);
  if (panelPid && !$('#tryon').hidden) updatePanelInfo();
  $('#arPick').innerHTML = 'Đang thử: ' + (ids.length ? ids.map(id => { const p = byId(id); return `<b>${p.name}</b>${p.colors ? ` (${p.color.name})` : ''}${swatches(p)}`; }).join(' + ') : 'chưa chọn');
}
$('#arPick').addEventListener('click', e => { const b = e.target.closest('button.csw'); if (b) setColor(+b.dataset.pid, b.dataset.ck); });
$('#prods').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.ck) { setColor(+b.dataset.pid, b.dataset.ck); return; }
  if (b.dataset.size) { S.sizeFor = +b.dataset.size; render(); $('#size').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  if (b.dataset.ar) { openTryOn(+b.dataset.ar); }
});

/* ---------------- Khởi động ---------------- */
chips('#qColor', COLORS, 'color', true, COLOR_DOT); chips('#qStyle', STYLES, 'style', true); chips('#qHide', HIDE, 'hide', true); chips('#qShow', SHOW, 'show', true); chips('#qUnder', UNDER, 'under', false);
['#mH', '#mN', '#mE', '#mM', '#mHH', '#tShape', '#tHour', '#tApple', '#wP', '#wD', '#wS', '#kind'].forEach(id => $(id).addEventListener('input', render));
$('#clearM').addEventListener('click', () => { ['#mN', '#mE', '#mM', '#mHH'].forEach(id => $(id).value = ''); render(); });
$('#resetW').addEventListener('click', () => { $('#wP').value = DEFAULT_WEIGHTS.a; $('#wD').value = DEFAULT_WEIGHTS.b; $('#wS').value = DEFAULT_WEIGHTS.c; render(); });
$('#ovShape').innerHTML = '<option value="">Tự động</option>' + Object.entries(SHAPES).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('');
$('#ovShape').addEventListener('change', e => { S.override = e.target.value; render(); });
$('#cAll').addEventListener('click', () => setConsent('all'));
$('#cNum').addEventListener('click', () => setConsent('numbers'));
const openConsent = () => { $('#cSave').checked = S.consent ? !!S.consent.save : true; $('#consent').hidden = false; $('#cAll').focus(); };
$('#openPriv').addEventListener('click', openConsent); $('#reConsent').addEventListener('click', openConsent);
$('#delData').addEventListener('click', () => { if (confirm('Xóa toàn bộ số đo, lựa chọn quiz, kết quả phân tích và sự đồng ý trên trình duyệt này?')) deleteAll(); });
window.addEventListener('pagehide', stopCam);

S.consent = loadConsent();
if (S.consent?.save) restore();
applyConsent();
if (!S.consent) $('#consent').hidden = false;
render(); drawARPhoto();
loadGarmentImages().then(() => { render(); drawARPhoto(); });
window.__demo = { S, render, handleImage, deleteAll, setConsent, GIMG, framingCheck };
