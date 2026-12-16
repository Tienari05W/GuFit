/* Kiểm thử tự động cho logic thuần: FFIT, ảnh 5%, ITA→Monk, chấm điểm, size, quyền riêng tư */
import * as L from '../js/logic.js';

const results = [];
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
function test(group, name, fn) {
  try { const r = fn(); if (r === false) throw new Error('trả về false'); results.push({ group, name, ok: true }); }
  catch (e) { results.push({ group, name, ok: false, err: e.message || String(e) }); }
}
function eq(a, b, msg = '') { if (a !== b) throw new Error(`${msg} mong đợi ${JSON.stringify(b)}, nhận ${JSON.stringify(a)}`); }
function ok(c, msg = 'điều kiện sai') { if (!c) throw new Error(msg); }

/* ---------- FFIT ---------- */
const F = m => L.ffit(m)?.hit;
test('FFIT', 'Bạn Lan (88/66/90) → Chữ nhật', () => { eq(F({ N: 88, E: 66, M: 90 }).name, 'Chữ nhật'); eq(F({ N: 88, E: 66, M: 90 }).group, 'rectangle'); });
test('FFIT', '90/64/91 → Đồng hồ cát', () => eq(F({ N: 90, E: 64, M: 91 }).name, 'Đồng hồ cát'));
test('FFIT', 'Biên N − M = 2,5 vẫn là Đồng hồ cát', () => eq(F({ N: 92.5, E: 66, M: 90 }).name, 'Đồng hồ cát'));
test('FFIT', '84/70/98 + mông cao 80 → Đồng hồ cát dưới', () => eq(F({ N: 84, E: 70, M: 98, HH: 80 }).name, 'Đồng hồ cát dưới'));
test('FFIT', '100/74/88 → Đồng hồ cát trên', () => eq(F({ N: 100, E: 74, M: 88 }).name, 'Đồng hồ cát trên'));
test('FFIT', '84/70/98 + mông cao 86 → Thìa (nhóm quả lê)', () => { const h = F({ N: 84, E: 70, M: 98, HH: 86 }); eq(h.name, 'Thìa (spoon)'); eq(h.group, 'pear'); });
test('FFIT', '84/76/96 → Tam giác (quả lê)', () => { const h = F({ N: 84, E: 76, M: 96 }); eq(h.name, 'Tam giác (quả lê)'); eq(h.group, 'pear'); });
test('FFIT', '100/80/88 → Tam giác ngược', () => eq(F({ N: 100, E: 80, M: 88 }).group, 'inverted'));
test('FFIT', 'Eo lớn nhất 90/95/94 → Quả táo (nhóm bổ sung)', () => eq(F({ N: 90, E: 95, M: 94 }).group, 'apple'));
test('FFIT', 'Thiếu mông cao → điều kiện "thiếu dữ liệu" (null), không chọn Thìa', () => {
  const r = L.ffit({ N: 84, E: 70, M: 98 }); const spoon = r.rows.find(x => x.name.startsWith('Thìa'));
  eq(spoon.conds[2].ok, null); eq(spoon.ok, false);
});
test('FFIT', 'Thiếu vòng → trả về null', () => { eq(L.ffit({ N: 88, E: 66 }), null); eq(L.ffit({}), null); eq(L.ffit(null), null); });
test('FFIT', 'Có đủ 8 hàng điều kiện, theo đúng thứ tự', () => eq(L.ffit({ N: 88, E: 66, M: 90 }).rows.length, 8));

/* ---------- Dáng từ ảnh, ngưỡng 5% ---------- */
const PS = (sh, wa, hi, thr) => L.photoShape({ sh, wa, hi }, thr)?.hit.g;
test('Ảnh 5%', 'Hông/vai = 1,053 (> 5%) → Quả lê', () => eq(PS(300, 250, 316), 'pear'));
test('Ảnh 5%', 'Hông/vai = 1,047 (< 5%) → không phải quả lê (Chữ nhật)', () => eq(PS(300, 250, 314), 'rectangle'));
test('Ảnh 5%', 'Vai/hông = 1,10 → Tam giác ngược', () => eq(PS(330, 250, 300), 'inverted'));
test('Ảnh 5%', 'Eo/TB = 0,69 ≤ 0,75 → Đồng hồ cát', () => eq(PS(300, 210, 305), 'hourglass'));
test('Ảnh 5%', 'Eo/max = 0,97 ≥ 0,9 → Quả táo', () => eq(PS(300, 300, 310), 'apple'));
test('Ảnh 5%', 'Đổi ngưỡng lên 10% thì 1,053 không còn là quả lê', () => eq(PS(300, 250, 316, { t: .10, th: .75, ta: .9 }), 'rectangle'));
test('Ảnh 5%', 'Thiếu số liệu → null', () => { eq(L.photoShape(null), null); eq(L.photoShape({ sh: 0, wa: 1, hi: 1 }), null); });

/* ---------- Thứ tự nguồn dáng ---------- */
test('Nguồn dáng', 'Ghi đè của người dùng thắng FFIT', () => eq(L.resolveShape({ override: 'pear', meas: { N: 88, E: 66, M: 90 } }).g, 'pear'));
test('Nguồn dáng', 'FFIT thắng ảnh', () => eq(L.resolveShape({ meas: { N: 100, E: 80, M: 88 }, photoMetrics: { sh: 300, wa: 250, hi: 316 } }).g, 'inverted'));
test('Nguồn dáng', 'Không có số đo → dùng ảnh', () => eq(L.resolveShape({ meas: {}, photoMetrics: { sh: 300, wa: 250, hi: 316 } }).g, 'pear'));
test('Nguồn dáng', 'Không có gì → mặc định Chữ nhật', () => eq(L.resolveShape({}).g, 'rectangle'));

/* ---------- Màu, ITA → Monk ---------- */
test('ITA→Monk', 'Trắng → L*≈100, a*≈0, b*≈0', () => { const [l, a, b] = L.rgb2lab([255, 255, 255]); ok(near(l, 100, .01) && near(a, 0, .05) && near(b, 0, .05), `${l},${a},${b}`); });
test('ITA→Monk', 'Đen → L* = 0', () => ok(near(L.rgb2lab([0, 0, 0])[0], 0, 1e-9)));
test('ITA→Monk', 'Công thức ITA: L*=50 → 0°; L*=60,b*=10 → 45°', () => { ok(near(L.ita([50, 0, 20]), 0)); ok(near(L.ita([60, 0, 10]), 45)); });
test('ITA→Monk', 'Phân nhóm ITA theo Chardon', () => {
  eq(L.itaCat(56), 'rất sáng'); eq(L.itaCat(55), 'sáng'); eq(L.itaCat(41), 'trung bình'); eq(L.itaCat(30), 'trung bình');
  eq(L.itaCat(20), 'ngăm (tan)'); eq(L.itaCat(0), 'nâu'); eq(L.itaCat(-40), 'tối');
});
test('ITA→Monk', 'ITA của 10 mẫu Monk giảm dần đơn điệu', () => { for (let i = 1; i < 10; i++) ok(L.MONK_ITA[i] < L.MONK_ITA[i - 1], `Monk ${i + 1}`); });
test('ITA→Monk', 'Mỗi mẫu Monk được gán lại đúng chính nó (10/10)', () => { for (let i = 0; i < 10; i++) eq(L.skinFromRgb(L.hex2rgb(L.MONK[i])).monk, i, `Monk ${i + 1}`); });
test('ITA→Monk', 'ITA rất cao (90°) → Monk 1; rất thấp (−90°) → Monk 10', () => { eq(L.itaToMonk(90), 0); eq(L.itaToMonk(-90), 9); });
test('ITA→Monk', 'Da ngăm RGB(170,125,90) → Monk 6, nhóm ngăm/nâu', () => { const s = L.skinFromRgb([170, 125, 90]); eq(s.monk, 5); ok(['ngăm (tan)', 'nâu'].includes(s.cat), s.cat); });

/* ---------- Chấm điểm ---------- */
const prefs = () => ({ color: new Set(['pastel', 'trung']), style: new Set(['toigian', 'nutinh']), hide: new Set(['baptay']), show: new Set(), under: 'warm' });
const D0 = L.bodyDims({ N: 88, E: 66, M: 90 });
test('Chấm điểm', 'Công thức mặc định 0,5/0,3/0,2', () => { ok(near(L.totalScore(.8, .6, .5), .68)); ok(near(L.totalScore(1, 1, 1), 1)); });
test('Chấm điểm', 'Trọng số chỉnh tay được chuẩn hóa về 0–1', () => { ok(near(L.totalScore(.8, .4, 0, { a: 1, b: 1, c: 0 }), .6)); ok(near(L.totalScore(1, 1, 1, { a: 1, b: 1, c: 1 }), 1)); });
test('Chấm điểm', 'Tất cả trọng số = 0 → điểm 0, không lỗi chia 0', () => eq(L.totalScore(1, 1, 1, { a: 0, b: 0, c: 0 }), 0));
test('Chấm điểm', 'Blouse cổ V + dáng tam giác ngược → Hợp dáng 1 (ưu tiên), có lý do', () => {
  const r = L.scoreItem(L.CATALOG[0], 'inverted', prefs(), 3, D0); eq(r.fit, 1); eq(r.fitF, 1); ok(r.why.some(t => t.toLowerCase().includes('cổ v')), r.why.join('; '));
});
test('Chấm điểm', 'Áo hai dây lộ bắp tay (muốn che) → −0,3 và có cảnh báo', () => {
  const r = L.scoreItem(L.CATALOG[4], 'rectangle', prefs(), 3, D0); ok(near(r.fitF, .3), r.fitF); ok(r.warn.some(t => t.includes('bắp tay')));
});
test('Chấm điểm', 'Áo oversize với dáng đồng hồ cát → hạ điểm 0,2', () => eq(L.scoreItem(L.CATALOG[6], 'hourglass', prefs(), 3, D0).fit, .2));
test('Chấm điểm', 'Sở thích: khớp màu + kiểu → ≥ 0,9; không khớp → ≤ 0,3', () => {
  ok(L.scoreItem(L.CATALOG[0], 'rectangle', prefs(), 3, D0).pref >= .9);
  ok(L.scoreItem(L.CATALOG[4], 'rectangle', prefs(), 3, D0).pref <= .3);
});
test('Chấm điểm', 'Mọi điểm thành phần và tổng đều trong 0–1', () => {
  const { ins, outs } = L.rankCatalog(L.CATALOG, { shape: 'apple', prefs: prefs(), monkIndex: 7, D: D0 });
  [...ins, ...outs].forEach(r => [r.pref, r.fitF, r.sz.conf, r.total].forEach(v => ok(v >= 0 && v <= 1, `${r.p.name}: ${v}`)));
});
test('Chấm điểm', 'Xếp hạng giảm dần theo điểm', () => {
  const { ins } = L.rankCatalog(L.CATALOG, { shape: 'rectangle', prefs: prefs(), monkIndex: 3, D: D0 });
  for (let i = 1; i < ins.length; i++) ok(ins[i].total <= ins[i - 1].total);
});
test('Chấm điểm', 'Bước 1 lọc: hết size khuyên dùng (XL) → bị đưa ra ngoài xếp hạng', () => {
  const D = L.bodyDims({ N: 93, E: 75, M: 99 });
  const { ins, outs } = L.rankCatalog(L.CATALOG, { shape: 'rectangle', prefs: prefs(), monkIndex: 3, D });
  ok(outs.some(r => r.p.id === 6), 'Áo tay phồng (chỉ S, M) phải bị lọc'); ok(!ins.some(r => r.p.id === 6));
});
test('Chấm điểm', 'Kéo trọng số Hợp dáng = 1 → sản phẩm đầu bảng có Hợp dáng cao nhất', () => {
  const { ins } = L.rankCatalog(L.CATALOG, { shape: 'pear', prefs: prefs(), monkIndex: 3, D: D0, weights: { a: 0, b: 1, c: 0 } });
  const mx = Math.max(...ins.map(r => r.fitF)); ok(near(ins[0].fitF, mx));
});
test('Chấm điểm', 'Lọc theo loại "bottom" chỉ trả về quần/váy', () => {
  const { ins, outs } = L.rankCatalog(L.CATALOG, { shape: 'pear', prefs: prefs(), monkIndex: 3, D: D0, kind: 'bottom' });
  ok([...ins, ...outs].every(r => r.p.kind === 'bottom'));
});

/* ---------- Size ---------- */
test('Size', 'Điểm 1 chiều: tâm 1; lệch 2 cm 0,5; lệch 4 cm 0,25; lệch 16 cm 0', () => {
  ok(near(L.dimScore(84, 84), 1)); ok(near(L.dimScore(86, 84), .5)); ok(near(L.dimScore(88, 84), .25)); eq(L.dimScore(100, 84), 0);
});
test('Size', 'Áo, N84 E66 → size M, chắc chắn 1,00', () => { const a = L.sizeAdvice('top', 'vua', L.bodyDims({ N: 84, E: 66 })); eq(a.best, 'M'); ok(near(a.conf, 1)); });
test('Size', 'Giữa M và L: form ôm → L', () => { const a = L.sizeAdvice('top', 'om', L.bodyDims({ N: 86, E: 68 })); eq(a.best, 'L'); ok(a.note.includes('giữa')); });
test('Size', 'Giữa M và L: form rộng → M', () => eq(L.sizeAdvice('top', 'rong', L.bodyDims({ N: 86, E: 68 })).best, 'M'));
test('Size', 'Số đo lệch xa mọi size → không báo "nằm giữa" 2 size không liền kề', () => { const a = L.sizeAdvice('top', 'vua', L.bodyDims({ N: 120, E: 100 })); eq(a.between, null); ok(a.conf < .1); });
test('Size', 'Thiếu 1 chiều → nhân 0,85', () => { const a = L.sizeAdvice('top', 'vua', L.bodyDims({ N: 84 })); eq(a.best, 'M'); ok(near(a.conf, .85)); });
test('Size', 'Số đo ước lượng từ ảnh → hệ số 0,6', () => { const a = L.sizeAdvice('bottom', 'vua', L.bodyDims({}, { E: 66, M: 90 })); eq(a.best, 'M'); ok(near(a.conf, .6)); });
test('Size', 'Nhập tay được ưu tiên hơn ước lượng từ ảnh', () => { const d = L.bodyDims({ E: 70 }, { E: 60, M: 90 }); eq(d.E.v, 70); eq(d.E.src, 'nhập tay'); eq(d.M.src, 'ước lượng từ ảnh'); });
test('Size', 'Không có số đo → không khuyên size, chắc chắn trung tính 0,5', () => { const a = L.sizeAdvice('dress', 'vua', {}); eq(a.best, null); eq(a.conf, .5); });
test('Size', 'Quy đổi px → cm: chu vi elip của hình tròn = πd', () => ok(near(L.ellipseC(10, 1), Math.PI * 10, 1e-9)));

/* ---------- Quyền riêng tư ---------- */
const st = { ...prefs(), meas: { H: 160, N: 88, E: 66, M: 90, HH: null }, photoRatios: L.photoShape({ sh: 300, wa: 250, hi: 316 }), monk: 4, monkAuto: 5, ita: 21.37, override: '', weights: { a: .5, b: .3, c: .2 } };
test('Riêng tư', 'Bản ghi lưu chỉ chứa số và mã lựa chọn', () => { const p = L.buildStoredProfile(st); ok(L.isNumbersOnly(p)); eq(p.meas.N, 88); eq(p.photoRatios.hipToShoulder, 1.053); });
test('Riêng tư', 'Bản ghi không có trường ảnh, không có data URL', () => { const s = JSON.stringify(L.buildStoredProfile(st)); ok(!/data:|blob:|image|photo"/i.test(s), s); });
test('Riêng tư', 'Bộ kiểm tra chặn ảnh base64', () => { eq(L.isNumbersOnly({ img: 'data:image/jpeg;base64,AAAA' }), false); eq(L.isNumbersOnly({ x: 'a'.repeat(500) }), false); });

/* ---------- Khung hình webcam ---------- */
const body = (over = {}) => { const lm = Array.from({ length: 33 }, () => ({ x: .5, y: .5, visibility: .9 }));
  const set = (i, x, y) => lm[i] = { x, y, visibility: .95 };
  set(0, .5, .08); set(11, .58, .22); set(12, .42, .22); set(23, .56, .52); set(24, .44, .52); set(25, .56, .72); set(26, .44, .72); set(27, .56, .92); set(28, .44, .92);
  for (const [i, v] of Object.entries(over)) lm[i] = { ...lm[i], ...v }; return lm; };
test('Khung hình', 'Thấy từ đầu đến chân → đủ người', () => { const f = L.framingCheck(body()); eq(f.full, true); ok(f.msg.includes('đủ người')); });
test('Khung hình', 'Chỉ thấy mặt (vai, hông ra khỏi khung) → nhắc lùi ra xa', () => {
  const off = { visibility: .1 }; const f = L.framingCheck(body({ 11: off, 12: off, 23: off, 24: off, 25: off, 26: off, 27: off, 28: off }));
  eq(f.full, false); eq(f.upper, false); ok(f.msg.includes('Lùi ra xa'), f.msg);
});
test('Khung hình', 'Thấy tới hông, chưa thấy gối → nhắc lùi thêm, vẫn thử được áo', () => {
  const f = L.framingCheck(body({ 25: { y: 1.1 }, 26: { y: 1.1 }, 27: { y: 1.3 }, 28: { y: 1.3 } })); eq(f.upper, true); eq(f.full, false); ok(f.msg.includes('đầu gối'));
});
test('Khung hình', 'Thiếu bàn chân → nhắc thấy cả bàn chân', () => ok(L.framingCheck(body({ 27: { y: 1.05 }, 28: { y: 1.05 } })).msg.includes('bàn chân')));
test('Khung hình', 'Không có người → nhắc đứng vào khung', () => { const f = L.framingCheck(null); eq(f.person, false); ok(f.msg.includes('Chưa thấy người')); });

/* ---------- Đặt ảnh quần áo thật ---------- */
test('Ảnh quần áo', 'Áo: vai ảnh khớp vai người (có độ rộng thêm), không xoay khi vai ngang', () => {
  const T = L.garmentTransform('top', { x: 100, y: 200 }, { x: 300, y: 200 }, 500, 600, { ease: 1 });
  ok(near(T.angle, 0)); ok(near(T.sx * .56 * 500, 200, 1e-9)); eq(T.sx, T.sy); ok(near(T.cx, 200) && near(T.cy, 200));
});
test('Ảnh quần áo', 'Áo xoay theo độ nghiêng vai', () => { const T = L.garmentTransform('top', { x: 0, y: 0 }, { x: 100, y: 100 }, 400, 400); ok(near(T.angle, Math.PI / 4)); });
test('Ảnh quần áo', 'Quần dài: kéo dọc theo chân nhưng giới hạn méo ±30%', () => {
  const T = L.garmentTransform('bottom', { x: 0, y: 0 }, { x: 100, y: 0 }, 300, 900, { waistPx: 186, lengthPx: 5000, stretch: true });
  ok(near(T.sy, T.sx * 1.3));
});
test('Ảnh quần áo', 'Điểm neo riêng của từng ảnh ghi đè mặc định', () => {
  const T = L.garmentTransform('top', { x: 0, y: 0 }, { x: 100, y: 0 }, 400, 400, { ease: 1, anchors: { sw: .25 } }); ok(near(T.sx, 1));
});

/* ---------- Kiểm tra nội dung ---------- */
async function sourceChecks() {
  const files = ['../index.html', '../js/app.js', '../js/logic.js', '../README.md', '../YEU-CAU.md'];
  for (const f of files) {
    let txt = null; try { const r = await fetch(f, { cache: 'no-store' }); if (r.ok) txt = await r.text(); } catch { }
    test('Nội dung', `${f.slice(3)} tồn tại và không hứa "giảm đổi trả"`, () => { ok(txt != null, 'không đọc được file'); ok(!/giảm\s+(tỉ lệ\s+)?đổi\s+trả/i.test(txt.normalize('NFC')), 'có cụm từ cấm'); });
  }
  let html = ''; try { html = await (await fetch('../index.html', { cache: 'no-store' })).text(); } catch { }
  test('Nội dung', 'Trang có nhãn "minh họa", màn hình đồng ý và nút xóa dữ liệu', () => { ok(html.includes('minh họa')); ok(html.includes('id="consent"')); ok(html.includes('id="delData"')); });
  let app = ''; try { app = await (await fetch('../js/app.js', { cache: 'no-store' })).text(); } catch { }
  test('Nội dung', 'Ứng dụng không gửi ảnh đi (không có FormData / POST / sendBeacon)', () => {
    ok(app.length > 1000, 'không đọc được app.js'); ok(!/FormData|method:\s*['"]POST|sendBeacon|XMLHttpRequest/i.test(app));
  });
}

export async function run() {
  await sourceChecks();
  return results;
}
