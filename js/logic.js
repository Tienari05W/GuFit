/* =====================================================================
   logic.js — phần logic thuần (không đụng DOM) của demo gợi ý trang phục.
   Dùng chung cho giao diện (app.js) và bộ kiểm thử (tests/).
   MỌI dữ liệu sản phẩm, bảng size, ngưỡng và trọng số ở đây là SỐ LIỆU MINH HỌA.
   ===================================================================== */

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

/* ---------------- Dữ liệu minh họa ---------------- */
export const COLORS = { pastel: 'Pastel', trung: 'Trung tính', toi: 'Tối', ruc: 'Rực rỡ', dat: 'Tông đất' };
export const COLOR_DOT = { pastel: '#f4c7d0', trung: '#e9e2d6', toi: '#262626', ruc: '#d8352a', dat: '#9a6a43' };
export const STYLES = { toigian: 'Tối giản', nutinh: 'Nữ tính', congso: 'Công sở', nangdong: 'Năng động', cati: 'Cá tính' };
export const HIDE = { bung: 'Bụng', baptay: 'Bắp tay', dui: 'Đùi', hong: 'Hông' };
export const SHOW = { eo: 'Eo', vai: 'Vai', chan: 'Chân' };
export const UNDER = { warm: 'Ấm', cool: 'Lạnh', neutral: 'Không rõ' };
export const AREA = { ...HIDE, ...SHOW };
export const TAG = {
  'co-v': 'cổ V', 'nhan-vai': 'nhấn vai', 'do-vai': 'độn vai', 'tay-phong': 'tay phồng', 'peplum': 'peplum tạo eo',
  'layer': 'layer', 'chiet-eo': 'chiết eo', 'that-lung': 'thắt lưng', 'qua-rong': 'dáng quá rộng',
  'suong-thang': 'suông thẳng', 'ong-rong': 'ống rộng', 'quan-suong-toi': 'quần suông tối màu',
  'quan-bo-sang': 'quần bó màu sáng', 'chu-a': 'chữ A', 'bo-bung': 'bó bụng'
};
export const SHAPES = {
  hourglass: { name: 'Đồng hồ cát', sign: 'Vai ≈ hông, eo nhỏ rõ', prio: ['chiet-eo', 'that-lung'], avoid: ['qua-rong'] },
  pear: { name: 'Quả lê', sign: 'Hông > vai', prio: ['nhan-vai', 'quan-suong-toi'], avoid: ['quan-bo-sang'] },
  inverted: { name: 'Tam giác ngược', sign: 'Vai > hông', prio: ['co-v', 'ong-rong'], avoid: ['do-vai', 'tay-phong'] },
  rectangle: { name: 'Chữ nhật', sign: 'Vai ≈ eo ≈ hông', prio: ['peplum', 'layer'], avoid: ['suong-thang'] },
  apple: { name: 'Quả táo', sign: 'Eo ≥ vai, hông', prio: ['co-v', 'chu-a'], avoid: ['chiet-eo', 'that-lung', 'bo-bung'] }
};
/* Sản phẩm nhiều màu: mỗi màu là một biến thể {key, name, hex, fam, temp}; ảnh đặt tên <mã>-<key>.png.
   p.color luôn trỏ tới màu đang chọn (mặc định màu đầu) để chấm điểm theo đúng màu đó. */
const withColors = (p, colors) => { p.colors = colors; p.color = colors[0]; return p; };
const P = (id, name, kind, price, cname, hex, fam, temp, style, tags, shows, covers, fit, sizes, draw) =>
  ({ id, name, kind, price, color: { name: cname, hex, fam, temp }, style, tags, shows, covers, fit, sizes, draw });
export const CATALOG = [
  withColors(P(1, 'Áo blouse lụa cổ V', 'top', 459000, 'hồng phấn', '#f2b8c3', 'pastel', 'warm', 'nutinh', ['co-v'], [], ['baptay'], 'vua', ['S', 'M', 'L', 'XL'], { neck: 'v', sleeve: 'short', len: 'hip' }), [
    { key: 'hong', name: 'hồng phấn', hex: '#f0c9cd', fam: 'pastel', temp: 'warm' },
    { key: 'be', name: 'be', hex: '#e9e4db', fam: 'trung', temp: 'warm' },
    { key: 'xanh', name: 'xanh baby', hex: '#c8d6e7', fam: 'pastel', temp: 'cool' }
  ]),
  withColors(P(2, 'Sơ mi độn vai', 'top', 529000, 'trắng ngà', '#efe8dc', 'trung', 'neutral', 'congso', ['do-vai', 'nhan-vai'], ['vai'], ['baptay'], 'vua', ['S', 'M', 'L'], { neck: 'round', sleeve: 'padded', len: 'hip' }), [
    { key: 'trang', name: 'trắng', hex: '#e7e7ea', fam: 'trung', temp: 'neutral' },
    { key: 'xanh', name: 'xanh coban', hex: '#2a508b', fam: 'ruc', temp: 'cool' },
    { key: 'den', name: 'đen', hex: '#232323', fam: 'toi', temp: 'neutral' }
  ]),
  withColors(P(3, 'Áo peplum cổ vuông', 'top', 489000, 'xanh mint', '#a9dccb', 'pastel', 'cool', 'nutinh', ['peplum'], ['eo'], ['bung'], 'om', ['S', 'M', 'L', 'XL'], { neck: 'square', sleeve: 'short', len: 'peplum' }), [
    { key: 'hong', name: 'hồng phấn', hex: '#e7cac9', fam: 'pastel', temp: 'warm' },
    { key: 'trang', name: 'trắng', hex: '#e6e6e3', fam: 'trung', temp: 'neutral' }
  ]),
  withColors(P(4, 'Áo croptop thun', 'top', 259000, 'đỏ cam', '#d9412e', 'ruc', 'warm', 'nangdong', ['bo-bung'], ['bung', 'eo'], [], 'om', ['S', 'M', 'L'], { neck: 'round', sleeve: 'short', len: 'crop' }), [
    { key: 'trang', name: 'trắng', hex: '#e1e1e1', fam: 'trung', temp: 'neutral' },
    { key: 'den', name: 'đen', hex: '#181818', fam: 'toi', temp: 'neutral' }
  ]),
  withColors(P(5, 'Áo hai dây', 'top', 219000, 'đen', '#1f1f22', 'toi', 'neutral', 'cati', [], ['baptay', 'vai'], [], 'om', ['S', 'M', 'L', 'XL'], { neck: 'square', sleeve: 'none', len: 'hip' }), [
    { key: 'navy', name: 'xanh navy', hex: '#252b3d', fam: 'toi', temp: 'cool' },
    { key: 'trang', name: 'trắng', hex: '#e2e2df', fam: 'trung', temp: 'neutral' }
  ]),
  withColors(P(6, 'Áo tay phồng', 'top', 499000, 'vàng bơ', '#f3dc8b', 'pastel', 'warm', 'nutinh', ['tay-phong', 'nhan-vai'], ['vai'], ['baptay'], 'vua', ['S', 'M'], { neck: 'round', sleeve: 'puff', len: 'hip' }), [
    { key: 'be', name: 'be', hex: '#d7c9b3', fam: 'trung', temp: 'warm' },
    { key: 'hong', name: 'hồng phấn', hex: '#e5c4c0', fam: 'pastel', temp: 'warm' },
    { key: 'trang', name: 'trắng', hex: '#e5e4e1', fam: 'trung', temp: 'neutral' }
  ]),
  withColors(P(7, 'Áo thun oversize', 'top', 349000, 'xám tro', '#9a9ca3', 'trung', 'cool', 'toigian', ['qua-rong', 'suong-thang'], [], ['bung', 'baptay', 'hong'], 'rong', ['S', 'M', 'L', 'XL'], { neck: 'round', sleeve: 'short', len: 'long' }), [
    { key: 'be', name: 'be', hex: '#d0c7b1', fam: 'trung', temp: 'warm' },
    { key: 'trang', name: 'trắng', hex: '#e6e8ee', fam: 'trung', temp: 'neutral' },
    { key: 'den', name: 'đen', hex: '#37363d', fam: 'toi', temp: 'neutral' }
  ]),
  withColors(P(8, 'Cardigan len mỏng', 'top', 559000, 'kem', '#e8dcc2', 'trung', 'warm', 'toigian', ['layer', 'co-v'], [], ['baptay', 'bung'], 'vua', ['S', 'M', 'L', 'XL'], { neck: 'v', sleeve: 'long', len: 'hip', open: true }), [
    { key: 'kem', name: 'kem', hex: '#e1dbcc', fam: 'trung', temp: 'warm' },
    { key: 'xam', name: 'xám', hex: '#6c6b6c', fam: 'trung', temp: 'cool' },
    { key: 'den', name: 'đen', hex: '#1d1d1d', fam: 'toi', temp: 'neutral' }
  ]),
  withColors(P(9, 'Quần ống rộng', 'bottom', 489000, 'be', '#cdb48f', 'dat', 'warm', 'toigian', ['ong-rong'], [], ['dui', 'hong'], 'rong', ['S', 'M', 'L', 'XL'], { cut: 'wide' }), [
    { key: 'nau', name: 'nâu', hex: '#6d4b34', fam: 'dat', temp: 'warm' },
    { key: 'trang', name: 'trắng', hex: '#dedcd6', fam: 'trung', temp: 'neutral' },
    { key: 'den', name: 'đen', hex: '#252524', fam: 'toi', temp: 'neutral' }
  ]),
  P(10, 'Quần jean bó', 'bottom', 429000, 'xanh nhạt', '#a7c3df', 'pastel', 'cool', 'nangdong', ['quan-bo-sang'], ['dui', 'hong', 'chan'], [], 'om', ['S', 'M', 'L', 'XL'], { cut: 'skinny' }),
  withColors(P(11, 'Quần suông', 'bottom', 459000, 'đen', '#24242a', 'toi', 'neutral', 'congso', ['quan-suong-toi'], [], ['dui', 'hong'], 'vua', ['S', 'M', 'L', 'XL'], { cut: 'straight' }), [
    { key: 'den', name: 'đen', hex: '#1c1c1d', fam: 'toi', temp: 'neutral' },
    { key: 'trang', name: 'trắng', hex: '#e1e0df', fam: 'trung', temp: 'neutral' }
  ]),
  withColors(P(12, 'Chân váy chữ A', 'bottom', 399000, 'nâu đất', '#8a5a3b', 'dat', 'warm', 'nutinh', ['chu-a'], ['eo', 'chan'], ['hong', 'dui'], 'vua', ['S', 'M', 'L'], { cut: 'aline' }), [
    { key: 'nau', name: 'nâu chấm bi', hex: '#5b3a28', fam: 'dat', temp: 'warm' },
    { key: 'kem', name: 'kem chấm bi', hex: '#e3d5c3', fam: 'trung', temp: 'warm' },
    { key: 'den', name: 'đen chấm bi', hex: '#1c1c1b', fam: 'toi', temp: 'neutral' }
  ]),
  withColors(P(13, 'Đầm thắt eo', 'dress', 699000, 'xanh navy', '#26345c', 'toi', 'cool', 'congso', ['chiet-eo', 'that-lung'], ['eo'], ['dui'], 'om', ['S', 'M', 'L'], { neck: 'v', sleeve: 'short', skirt: 'aline' }), [
    { key: 'den', name: 'đen', hex: '#1e1e1e', fam: 'toi', temp: 'neutral' },
    { key: 'hong', name: 'hồng phấn', hex: '#deb8b4', fam: 'pastel', temp: 'warm' },
    { key: 'kem', name: 'kem', hex: '#dbd1c2', fam: 'trung', temp: 'warm' }
  ]),
  withColors(P(14, 'Đầm suông', 'dress', 589000, 'tím lavender', '#c9bde8', 'pastel', 'cool', 'toigian', ['suong-thang'], [], ['bung', 'hong', 'dui'], 'rong', ['S', 'M', 'L', 'XL'], { neck: 'round', sleeve: 'short', skirt: 'straight' }), [
    { key: 'xanh', name: 'xanh baby', hex: '#adc1d3', fam: 'pastel', temp: 'cool' },
    { key: 'hong', name: 'hồng phấn', hex: '#dbb9af', fam: 'pastel', temp: 'warm' },
    { key: 'kem', name: 'kem', hex: '#dfd8ca', fam: 'trung', temp: 'warm' },
    { key: 'den', name: 'đen', hex: '#242422', fam: 'toi', temp: 'neutral' }
  ]),
  withColors(P(15, 'Áo khoác cổ đứng khuy đồng', 'top', 689000, '', '', '', '', 'cati', ['nhan-vai'], ['vai'], ['bung'], 'vua', ['S', 'M', 'L', 'XL'], { neck: 'round', sleeve: 'long', len: 'hip' }), [
    { key: 'nau', name: 'nâu chocolate', hex: '#4a3226', fam: 'dat', temp: 'warm' },
    { key: 'kem', name: 'kem', hex: '#ece3cf', fam: 'trung', temp: 'warm' },
    { key: 'den', name: 'đen', hex: '#1c1c1e', fam: 'toi', temp: 'neutral' }
  ])
];
export const SIZES = ['S', 'M', 'L', 'XL'];
/* Bảng size minh họa (cm, tâm mỗi size) */
export const CHART = { S: { N: 80, E: 62, M: 86 }, M: { N: 84, E: 66, M: 90 }, L: { N: 88, E: 70, M: 94 }, XL: { N: 93, E: 75, M: 99 } };
/* Trọng số từng chiều đo theo loại sản phẩm (minh họa) */
export const DIMW = { top: { N: .7, E: .3 }, bottom: { E: .5, M: .5 }, dress: { N: .4, E: .3, M: .3 } };
export const DIMN = { N: 'Ngực', E: 'Eo', M: 'Mông' };
/* Thang Monk Skin Tone (Google, 2022) — 10 mã màu công bố */
export const MONK = ['#f6ede4', '#f3e7db', '#f7ead0', '#eadaba', '#d7bd96', '#a07e56', '#825c43', '#604134', '#3a312a', '#292420'];
export const DEFAULT_WEIGHTS = { a: 0.5, b: 0.3, c: 0.2 };
export const DEFAULT_THRESHOLDS = { t: 0.05, th: 0.75, ta: 0.9 };

/* ---------------- Màu: sRGB → CIELAB (D65), ITA, Monk ---------------- */
export const hex2rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export function rgb2lab([r, g, b]) {
  const lin = c => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
  const R = lin(r), G = lin(g), B = lin(b);
  let x = (R * .4124 + G * .3576 + B * .1805) / .95047, y = R * .2126 + G * .7152 + B * .0722, z = (R * .0193 + G * .1192 + B * .9505) / 1.08883;
  const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  x = f(x); y = f(y); z = f(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
/* ITA (Chardon 1991) = arctan((L* − 50) / b*) × 180/π, dùng atan2 để b* ≈ 0 không lỗi */
export const ita = ([L, , b]) => Math.atan2(L - 50, b) * 180 / Math.PI;
export function itaCat(v) {
  return v > 55 ? 'rất sáng' : v > 41 ? 'sáng' : v > 28 ? 'trung bình' : v > 10 ? 'ngăm (tan)' : v > -30 ? 'nâu' : 'tối';
}
export const MONKLAB = MONK.map(h => rgb2lab(hex2rgb(h)));
export const MONK_ITA = MONKLAB.map(ita);
/* ITA → Monk: chọn tông Monk có góc ITA gần nhất (ITA của 10 mẫu Monk giảm dần đơn điệu) */
export function itaToMonk(v) {
  let best = 0, bd = Infinity;
  MONK_ITA.forEach((m, i) => { const d = Math.abs(m - v); if (d < bd) { bd = d; best = i; } });
  return best;
}
export function nearestMonkLab(lab) {
  let best = 0, bd = Infinity;
  MONKLAB.forEach((m, i) => { const d = Math.hypot(m[0] - lab[0], m[1] - lab[1], m[2] - lab[2]); if (d < bd) { bd = d; best = i; } });
  return { i: best, d: bd };
}
/* Từ RGB trung bình vùng da → toàn bộ kết quả phân tích tông da */
export function skinFromRgb(rgb) {
  const lab = rgb2lab(rgb), it = ita(lab), monk = itaToMonk(it);
  const dE = Math.hypot(...MONKLAB[monk].map((m, k) => m - lab[k]));
  return { rgb: rgb.map(Math.round), lab, ita: it, cat: itaCat(it), monk, dE };
}

/* ---------------- FFIT (Lee, Istook, Nam & Park 2007; đổi inch → cm) ----------------
   Đầu vào: N = vòng ngực, E = vòng eo, M = vòng mông, HH = vòng mông cao (tùy chọn), đơn vị cm.
   Xét lần lượt từ trên xuống, dáng đầu tiên thỏa mọi điều kiện được chọn. */
export function ffit(m) {
  const { N, E, M, HH } = m || {};
  if (!(N > 0 && E > 0 && M > 0)) return null;
  const NM = N - M, MN = M - N, NE = N - E, ME = M - E, HE = HH ? HH / E : null;
  const r1 = v => Math.round(v * 10) / 10;
  const rows = [];
  const c = (t, v, ok) => ({ t, v, ok });
  const add = (name, group, conds) => rows.push({ name, group, conds, ok: conds.every(x => x.ok === true) });
  add('Quả táo (nhóm bổ sung)', 'apple', [c('E ≥ N và E ≥ M', `E=${E}; N=${N}; M=${M}`, E >= N && E >= M)]);
  add('Đồng hồ cát', 'hourglass', [c('N − M ≤ 2,5', r1(NM), NM <= 2.5), c('M − N < 9,1', r1(MN), MN < 9.1), c('N − E ≥ 22,9 hoặc M − E ≥ 25,4', `${r1(NE)} / ${r1(ME)}`, NE >= 22.9 || ME >= 25.4)]);
  add('Đồng hồ cát dưới', 'hourglass', [c('9,1 ≤ M − N < 25,4', r1(MN), MN >= 9.1 && MN < 25.4), c('M − E ≥ 22,9', r1(ME), ME >= 22.9), c('mông cao / E < 1,193', HE ? HE.toFixed(3) : 'thiếu số đo', HE ? HE < 1.193 : null)]);
  add('Đồng hồ cát trên', 'hourglass', [c('2,5 < N − M < 25,4', r1(NM), NM > 2.5 && NM < 25.4), c('N − E ≥ 22,9', r1(NE), NE >= 22.9)]);
  add('Thìa (spoon)', 'pear', [c('M − N > 5,1', r1(MN), MN > 5.1), c('M − E ≥ 17,8', r1(ME), ME >= 17.8), c('mông cao / E ≥ 1,193', HE ? HE.toFixed(3) : 'thiếu số đo', HE ? HE >= 1.193 : null)]);
  add('Tam giác (quả lê)', 'pear', [c('M − N ≥ 9,1', r1(MN), MN >= 9.1), c('M − E < 22,9', r1(ME), ME < 22.9)]);
  add('Tam giác ngược', 'inverted', [c('N − M ≥ 9,1', r1(NM), NM >= 9.1), c('N − E < 22,9', r1(NE), NE < 22.9)]);
  add('Chữ nhật', 'rectangle', [c('|N − M| < 9,1', r1(Math.abs(NM)), Math.abs(NM) < 9.1), c('N − E < 22,9', r1(NE), NE < 22.9), c('M − E < 25,4', r1(ME), ME < 25.4)]);
  const hit = rows.find(r => r.ok) || null;
  return { rows, hit };
}

/* ---------------- Dáng từ ảnh: tỉ lệ vai / eo / hông (px) ----------------
   t = ngưỡng chênh vai–hông (mặc định 5%). */
export function photoShape(pm, thr = DEFAULT_THRESHOLDS) {
  if (!pm || !(pm.sh > 0) || !(pm.hi > 0) || !(pm.wa > 0)) return null;
  const t = thr.t ?? .05, th = thr.th ?? .75, ta = thr.ta ?? .9;
  const { sh, wa, hi } = pm;
  const r = hi / sh, wAvg = wa / ((sh + hi) / 2), wMax = wa / Math.max(sh, hi);
  const pct = Math.round(t * 100);
  const steps = [
    { t: `Eo / max(vai, hông) = ${wMax.toFixed(2)} ≥ ${ta}`, ok: wMax >= ta, g: 'apple' },
    { t: `Hông / vai = ${r.toFixed(3)} > ${(1 + t).toFixed(2)} (hông rộng hơn vai trên ${pct}%)`, ok: r > 1 + t, g: 'pear' },
    { t: `Vai / hông = ${(1 / r).toFixed(3)} > ${(1 + t).toFixed(2)} (vai rộng hơn hông trên ${pct}%)`, ok: 1 / r > 1 + t, g: 'inverted' },
    { t: `Eo / TB(vai, hông) = ${wAvg.toFixed(2)} ≤ ${th}`, ok: wAvg <= th, g: 'hourglass' },
    { t: 'Còn lại: vai ≈ eo ≈ hông', ok: true, g: 'rectangle' }
  ];
  const hit = steps.find(s => s.ok);
  return { steps, hit, r, wAvg, wMax };
}

/* Dáng dùng để gợi ý: người dùng ghi đè > FFIT > ảnh > mặc định chữ nhật */
export function resolveShape({ override, meas, photoMetrics, thresholds } = {}) {
  if (override && SHAPES[override]) return { g: override, src: 'bạn tự chọn' };
  const ff = ffit(meas);
  if (ff && ff.hit) return { g: ff.hit.group, src: `FFIT từ số đo (${ff.hit.name})` };
  const ps = photoShape(photoMetrics, thresholds);
  if (ps) return { g: ps.hit.g, src: 'tỉ lệ đo từ ảnh' };
  if (ff) return { g: 'rectangle', src: 'FFIT không khớp nhóm nào, tạm coi chữ nhật' };
  return { g: 'rectangle', src: 'chưa đủ dữ liệu, tạm coi chữ nhật' };
}

/* ---------------- Size ---------------- */
/* Điểm 1 chiều: 1 tại tâm, 0,5 khi lệch 2 cm, sau đó giảm 0,125 mỗi cm, không âm */
export function dimScore(v, c) {
  const d = Math.abs(v - c);
  return d <= 2 ? 1 - .5 * (d / 2) ** 2 : Math.max(0, .5 - .125 * (d - 2));
}
/* Gộp số đo nhập tay (hệ số tin cậy 1) với ước lượng từ ảnh (0,6) */
export function bodyDims(manual = {}, photoCirc = null) {
  const out = {};
  for (const k of ['N', 'E', 'M']) {
    if (manual[k] > 0) out[k] = { v: manual[k], src: 'nhập tay', f: 1 };
    else if (photoCirc && photoCirc[k] > 0) out[k] = { v: photoCirc[k], src: 'ước lượng từ ảnh', f: .6 };
  }
  return out;
}
/* Gợi ý size + độ chắc chắn (0–1). fit: 'om' | 'vua' | 'rong' */
export function sizeAdvice(kind, fit, D) {
  const W = DIMW[kind]; const keys = Object.keys(W).filter(k => D[k]);
  if (!keys.length) return { best: null, conf: .5, rows: [], keys: Object.keys(W), D, note: 'Chưa có số đo, dùng độ chắc chắn trung tính 0,5.', missing: Object.keys(W), raw: null, srcF: null };
  const wsum = keys.reduce((a, k) => a + W[k], 0);
  const rows = SIZES.map(s => { const per = {}; let sc = 0; keys.forEach(k => { per[k] = dimScore(D[k].v, CHART[s][k]); sc += W[k] * per[k]; }); return { s, per, sc: sc / wsum }; });
  const sorted = [...rows].sort((a, b) => b.sc - a.sc); let best = sorted[0]; const second = sorted[1]; let note = '', between = null;
  if (second && second.sc >= best.sc - .12 && best.sc >= .25 && Math.abs(SIZES.indexOf(best.s) - SIZES.indexOf(second.s)) === 1) {
    const lo = SIZES.indexOf(best.s) < SIZES.indexOf(second.s) ? best : second, up = lo === best ? second : best;
    const pick = fit === 'om' ? up : fit === 'rong' ? lo : best;
    between = [lo.s, up.s];
    note = `Bạn nằm giữa ${lo.s} và ${up.s}. Form ${fit === 'om' ? 'ôm nên chọn size lớn hơn' : fit === 'rong' ? 'rộng nên chọn size nhỏ hơn' : 'vừa, chọn size có điểm cao hơn'}: ${pick.s}.`;
    best = pick;
  }
  const srcF = keys.reduce((a, k) => a + W[k] * D[k].f, 0) / wsum;
  const missing = Object.keys(W).filter(k => !D[k]);
  const conf = clamp(best.sc * srcF * (missing.length ? .85 : 1));
  return { best: best.s, conf, raw: best.sc, srcF, rows, keys: Object.keys(W), D, note, missing, between };
}

/* ---------------- Chấm điểm ---------------- */
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
/* prefs: {color:Set, style:Set, hide:Set, show:Set, under:'warm'|'cool'|'neutral'}; monkIndex 0–9 */
export function scoreItem(p, shape, prefs, monkIndex, D) {
  const why = [], warn = [];
  const cm = prefs.color.has(p.color.fam) ? 1 : .2, st = prefs.style.has(p.style) ? 1 : .2;
  if (cm === 1) why.push(`Bạn chọn nhóm màu ${COLORS[p.color.fam].toLowerCase()}`);
  if (st === 1) why.push(`Đúng phong cách ${STYLES[p.style].toLowerCase()}`);
  const u = prefs.under === 'neutral' || p.color.temp === 'neutral' ? .7 : (prefs.under === p.color.temp ? 1 : .4);
  const skinL = MONKLAB[clamp(monkIndex ?? 3, 0, 9)][0], pl = rgb2lab(hex2rgb(p.color.hex))[0];
  const con = clamp(Math.abs(pl - skinL) / 40);
  const tone = .6 * u + .4 * con;
  const pref = .5 * cm + .4 * st + .1 * tone;
  const sh = SHAPES[shape]; let fit = .6, fitWhy = 'trung tính';
  const pr = p.tags.filter(t => sh.prio.includes(t)), av = p.tags.filter(t => sh.avoid.includes(t));
  if (pr.length && !av.length) { fit = 1; fitWhy = 'ưu tiên'; why.push(`${cap(TAG[pr[0]])} hợp dáng ${sh.name.toLowerCase()}`); }
  else if (av.length && !pr.length) { fit = .2; fitWhy = 'hạ điểm'; warn.push(`Lưu ý: ${TAG[av[0]]} thường không tôn dáng ${sh.name.toLowerCase()}`); }
  else if (pr.length && av.length) { fit = .6; fitWhy = 'vừa ưu tiên vừa hạ điểm'; warn.push(`${cap(TAG[pr[0]])} hợp dáng, nhưng ${TAG[av[0]]} thì không`); }
  let adjSum = 0;
  prefs.hide.forEach(a => {
    if (p.shows.includes(a)) { adjSum -= .3; warn.push(`Làm lộ vùng bạn muốn che: ${AREA[a].toLowerCase()}`); }
    else if (p.covers.includes(a)) { adjSum += .1; why.push(`Che được ${AREA[a].toLowerCase()}`); }
  });
  prefs.show.forEach(a => { if (p.shows.includes(a)) { adjSum += .15; why.push(`Khoe ${AREA[a].toLowerCase()} như bạn muốn`); } });
  adjSum = Math.round(adjSum * 1000) / 1000;
  const fitF = clamp(fit + adjSum);
  const sz = sizeAdvice(p.kind, p.fit, D);
  const inStock = !sz.best || p.sizes.includes(sz.best);
  if (sz.best) why.push(`Size ${sz.best}, chắc chắn ${sz.conf.toFixed(2).replace('.', ',')}`);
  return { p, pref, cm, st, tone, u, con, fit, fitWhy, adjSum, fitF, sz, inStock, why, warn };
}
/* Điểm = a×Sở thích + b×Hợp dáng + c×Size, chia tổng trọng số để luôn về thang 0–1 */
export function totalScore(pref, fitF, sizeConf, w = DEFAULT_WEIGHTS) {
  const s = (w.a + w.b + w.c) || 1;
  return (w.a * pref + w.b * fitF + w.c * sizeConf) / s;
}
/* Bước 1 lọc hết size; bước 2 xếp hạng theo điểm giảm dần */
export function rankCatalog(catalog, { shape, prefs, monkIndex, D, weights = DEFAULT_WEIGHTS, kind = 'all' }) {
  const items = catalog.filter(p => kind === 'all' || p.kind === kind).map(p => {
    const r = scoreItem(p, shape, prefs, monkIndex, D);
    r.total = totalScore(r.pref, r.fitF, r.sz.conf, weights);
    return r;
  });
  const ins = items.filter(r => r.inStock).sort((a, b) => b.total - a.total || a.p.id - b.p.id);
  const outs = items.filter(r => !r.inStock);
  return { ins, outs };
}

/* ---------------- Ảnh: quy đổi độ rộng px → vòng cm (ước lượng thô) ---------------- */
/* Chu vi elip (xấp xỉ Ramanujan II) với bề rộng w, tỉ lệ sâu/rộng k */
export function ellipseC(w, k) {
  const a = w / 2, b = w * k / 2; const h = ((a - b) / (a + b)) ** 2;
  return Math.PI * (a + b) * (1 + 3 * h / (10 + Math.sqrt(4 - 3 * h)));
}
export function photoCirc(pm, heightCm) {
  if (!pm || !pm.hpx || !(heightCm > 0)) return null;
  const k = heightCm / pm.hpx;
  return { k, N: pm.bustW ? ellipseC(pm.bustW * k, .75) : null, E: ellipseC(pm.wa * k, .75), M: ellipseC(pm.hi * k, .72) };
}

/* ---------------- Quyền riêng tư: chỉ lưu SỐ, không lưu ảnh ---------------- */
/* Tạo bản ghi chỉ gồm số và mã lựa chọn; loại bỏ mọi thứ không phải số/chuỗi ngắn */
export function buildStoredProfile(state) {
  const n = v => (typeof v === 'number' && Number.isFinite(v)) ? Math.round(v * 1000) / 1000 : null;
  const pm = state.photoRatios;
  return {
    v: 1,
    savedAt: new Date().toISOString().slice(0, 10),
    quiz: { color: [...state.color], style: [...state.style], hide: [...state.hide], show: [...state.show], under: state.under },
    meas: { H: n(state.meas.H), N: n(state.meas.N), E: n(state.meas.E), M: n(state.meas.M), HH: n(state.meas.HH) },
    photoRatios: pm ? { hipToShoulder: n(pm.r), waistToAvg: n(pm.wAvg), waistToMax: n(pm.wMax) } : null,
    monk: state.monk == null ? null : n(state.monk),
    monkAuto: state.monkAuto == null ? null : n(state.monkAuto),
    ita: n(state.ita),
    override: state.override || '',
    weights: { a: n(state.weights.a), b: n(state.weights.b), c: n(state.weights.c) }
  };
}
/* Kiểm tra bản ghi không chứa ảnh: không có chuỗi dài, không data URL */
export function isNumbersOnly(obj) {
  let ok = true;
  const walk = v => {
    if (v == null || typeof v === 'number' || typeof v === 'boolean') return;
    if (typeof v === 'string') { if (v.length > 40 || /^data:|^blob:/i.test(v)) ok = false; return; }
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (typeof v === 'object') { Object.values(v).forEach(walk); return; }
    ok = false;
  };
  walk(obj);
  return ok;
}

/* ---------------- Khung hình webcam: đã thấy đủ người chưa? ----------------
   lm: 33 điểm mốc MediaPipe (x, y chuẩn hóa 0–1, visibility). Trả về các phần thấy được
   và một lời nhắc cụ thể để người dùng lùi ra / bước vào. */
export function framingCheck(lm, minVis = 0.5) {
  if (!lm || lm.length < 33) return { person: false, full: false, upper: false, parts: {}, msg: 'Chưa thấy người. Đứng vào giữa khung hình, cách camera khoảng 2–2,5 m.' };
  const seen = i => { const p = lm[i]; return !!p && (p.visibility ?? 1) >= minVis && p.x > 0.01 && p.x < 0.99 && p.y > 0.005 && p.y < 0.995; };
  const both = (a, b) => seen(a) && seen(b);
  const parts = { head: seen(0), shoulders: both(11, 12), hips: both(23, 24), knees: both(25, 26), ankles: both(27, 28) };
  const ys = [0, 11, 12, 23, 24, 25, 26, 27, 28].filter(seen).map(i => lm[i].y);
  const span = ys.length ? Math.max(...ys) - Math.min(...ys) : 0;
  const upper = parts.shoulders && parts.hips;
  const full = upper && parts.knees && parts.ankles && parts.head;
  let msg;
  if (!parts.shoulders && !parts.hips) msg = 'Mới thấy một phần cơ thể (có thể chỉ thấy mặt). Lùi ra xa camera để thấy từ đầu đến chân.';
  else if (!parts.shoulders) msg = 'Chưa thấy đủ hai vai. Đứng vào giữa khung hình, thẳng người.';
  else if (!parts.hips) msg = 'Mới thấy phần trên. Lùi ra xa thêm khoảng 1 m để thấy hông.';
  else if (!parts.knees) msg = 'Lùi thêm để thấy đầu gối.';
  else if (!parts.ankles) msg = 'Lùi thêm một chút để thấy cả bàn chân (cần để đo chiều cao).';
  else if (!parts.head) msg = 'Hạ camera xuống hoặc lùi ra để thấy cả đầu.';
  else if (span < 0.45) msg = 'Bạn đứng hơi xa, bước lại gần hơn một chút.';
  else msg = 'Đã thấy đủ người. Đứng yên, tay hơi dang khỏi người.';
  return { person: true, full: full && span >= 0.45, upper, parts, span, msg };
}

/* ---------------- Ảnh quần áo thật: điểm neo trên ảnh ----------------
   Tọa độ tương đối theo khung bao (bounding box) của phần không trong suốt trong ảnh.
   top/dress: sy = độ cao đường vai, sw = khoảng cách 2 đường may vai / bề rộng ảnh.
   bottom: wy = độ cao lưng quần, ww = bề rộng lưng / bề rộng ảnh, ay = độ cao gấu. */
export const GARMENT_ANCHORS = {
  top: { sy: 0.07, sw: 0.56 },
  dress: { sy: 0.05, sw: 0.5 },
  bottom: { wy: 0.02, ww: 0.62, ay: 0.98 }
};
/* Phép biến đổi đặt ảnh áo lên người: trả về {cx, cy, angle, sx, sy, ox, oy}
   a, b: 2 điểm vai (hoặc hông) trên hình người, a là điểm bên trái màn hình.
   imgW, imgH: kích thước ảnh đã cắt khung. */
export function garmentTransform(kind, a, b, imgW, imgH, opt = {}) {
  const an = { ...GARMENT_ANCHORS[kind], ...(opt.anchors || {}) };
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
  const angle = Math.atan2(dy, dx);
  const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
  if (kind === 'bottom') {
    const waistPx = opt.waistPx || d * 1.55;          /* khớp háng nằm trong người → nhân rộng ra */
    const sx = waistPx / (an.ww * imgW);
    let sy = sx;
    if (opt.lengthPx && opt.stretch) {                /* quần dài: kéo theo chiều hông → cổ chân, giới hạn méo ±30% */
      sy = Math.min(sx * 1.3, Math.max(sx * 0.7, opt.lengthPx / ((an.ay - an.wy) * imgH)));
    }
    return { cx, cy, angle, sx, sy, ox: -imgW / 2, oy: -an.wy * imgH, lift: opt.liftPx || 0 };
  }
  const sx = (d * (opt.ease || 1.12)) / (an.sw * imgW);
  return { cx, cy, angle, sx, sy: sx, ox: -imgW / 2, oy: -an.sy * imgH, lift: 0 };
}
