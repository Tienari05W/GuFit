# may-ao-3d.py — "May" áo khoác 3D bằng Blender (miễn phí), mô phỏng vải rủ trên ma-nơ-canh, xuất file .glb
#
# Cách chạy (cần Blender 4.x/5.x, không cần mở giao diện):
#   blender -b -P tools/may-ao-3d.py -- 15
# hoặc với module bpy của Python:  python may-ao-3d.py 15
#
# Kết quả: img/3d/ao-<id>.glb (áo có khung xương để bám theo người) và img/3d/ao-<id>-<màu>.png (ảnh phủ áo).
# Mỗi món chỉ cần khai báo kích thước áo và các điểm mốc trên ảnh sản phẩm trong ITEMS bên dưới.
import bpy, bmesh, math, sys, os, json
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')) if '__file__' in dir() else os.getcwd()
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
ITEM_ID = args[0] if args else '15'
OUT = args[1] if len(args) > 1 else os.path.join(ROOT, 'img', '3d')
IMG = args[2] if len(args) > 2 else os.path.join(ROOT, 'img', 'sanpham')

ITEMS = {
  '15': dict(name='Áo khoác cổ đứng khuy đồng', colors=['nau', 'kem', 'den'],
             hem=0.95,            # độ cao gấu áo (m), người cao ~1,75 m
             ease=0.035,          # độ rộng thêm so với người (m)
             collar=0.035,        # cao cổ đứng (m)
             sleeve_end=0.05,     # tay áo dài quá cổ tay (m)
             # điểm mốc trên ảnh đã cắt sát viền (tỉ lệ 0–1), giống anchors.json
             torso=[[0, .38, .62], [.11, .20, .80], [.32, .22, .78], [.60, .21, .79], [.88, .20, .80]], shoulderRow=1,
             sleeveL=dict(top=[[.19, .11], [.25, .31]], elbow=[[.04, .55], [.21, .55]], cuff=[[.01, .96], [.20, .96]]),
             sleeveR=dict(top=[[.81, .11], [.75, .31]], elbow=[[.96, .55], [.79, .55]], cuff=[[.99, .96], [.80, .96]])),
  '8': dict(name='Cardigan len mỏng', colors=['kem', 'xam', 'den'],
            hem=0.97, ease=0.022, collar=0.0, sleeve_end=0.04,          # cổ tròn, ôm người hơn áo khoác
            torso=[[0, .30, .70], [.07, .12, .88], [.30, .20, .80], [.60, .20, .80], [.97, .20, .80]], shoulderRow=1,
            sleeveL=dict(top=[[.08, .10], [.19, .30]], elbow=[[.02, .55], [.18, .55]], cuff=[[0, .95], [.14, .98]]),
            sleeveR=dict(top=[[.92, .10], [.81, .30]], elbow=[[.98, .55], [.82, .55]], cuff=[[1, .95], [.86, .98]])),
}
it = ITEMS[ITEM_ID]

# ---------- Khung người chuẩn (mét, trục Z hướng lên, mặt người nhìn về -Y) ----------
ARM = math.radians(22)                               # tay dang chữ A
J = {'hipL': Vector((.10, 0, .98)), 'hipR': Vector((-.10, 0, .98)),
     'shL': Vector((.18, 0, 1.45)), 'shR': Vector((-.18, 0, 1.45)), 'neck': Vector((0, 0, 1.50))}
for s, sg in (('L', 1), ('R', -1)):
    d = Vector((sg * math.sin(ARM), 0, -math.cos(ARM)))
    J['el' + s] = J['sh' + s] + d * .29
    J['wr' + s] = J['el' + s] + d * .26

def body_half(z):
    """nửa bề ngang / nửa bề dày thân người ở độ cao z"""
    pts = [(.80, .17, .11), (.98, .17, .115), (1.12, .145, .10), (1.30, .17, .115), (1.42, .185, .10), (1.48, .09, .07), (1.52, .06, .06)]
    if z <= pts[0][0]: return pts[0][1:]
    for a, b in zip(pts, pts[1:]):
        if z <= b[0]:
            f = (z - a[0]) / (b[0] - a[0]); return (a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f)
    return pts[-1][1:]

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def loft(name, rings, seg, close_top=False):
    """rings: list of list of Vector (mỗi vòng seg điểm) → mesh ống"""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in r] for r in rings]
    for i in range(len(vs) - 1):
        for j in range(seg):
            a, b = vs[i][j], vs[i][(j + 1) % seg]; c, d = vs[i + 1][(j + 1) % seg], vs[i + 1][j]
            bm.faces.new((a, b, c, d))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)          # pháp tuyến hướng ra ngoài (để va chạm đúng phía)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob

def ellipse(cz, hw, hd, seg, cx=0):
    return [Vector((cx + hw * math.cos(2 * math.pi * j / seg), -hd * math.sin(2 * math.pi * j / seg), cz)) for j in range(seg)]

def frame_of(a, b):
    t = (b - a).normalized(); n1 = Vector((0, -1, 0)).cross(t).normalized(); n2 = t.cross(n1).normalized(); return t, n1, n2

def arm_tube(name, a, b, r0, r1, seg, rings, extend=0.0, rfn=None):
    t, n1, n2 = frame_of(a, b); L = (b - a).length + extend; out = []
    for i in range(rings):
        s = i / (rings - 1); c = a + t * (L * s); r = rfn(s) if rfn else r0 + (r1 - r0) * s
        out.append([c + (n1 * math.cos(2 * math.pi * j / seg) + n2 * math.sin(2 * math.pi * j / seg)) * r for j in range(seg)])
    return loft(name, out, seg)

# ---------- 1. Ma-nơ-canh để vải va chạm ----------
clear()
SEGB = 32
rings = [ellipse(z, *body_half(z), SEGB) for z in [.80 + .02 * i for i in range(37)]]
body = loft('nguoi', rings, SEGB)
parts = [body]
for s in 'LR':
    parts.append(arm_tube('canhtay' + s, J['sh' + s] + Vector((0, 0, -.02)), J['el' + s], .055, .045, 16, 8))
    parts.append(arm_tube('cangtay' + s, J['el' + s], J['wr' + s], .045, .036, 16, 8))
bpy.ops.object.select_all(action='DESELECT')
for p in parts: p.select_set(True)
bpy.context.view_layer.objects.active = body; bpy.ops.object.join()
col = body.modifiers.new('va_cham', 'COLLISION'); body.collision.thickness_outer = .006; body.collision.cloth_friction = 8

# ---------- 2. Rập áo: thân + cổ đứng + 2 tay ----------
SEG = 48
zS, zN = 1.45, 1.50
chest = body_half(1.30)
torso_r = []
zs = []
z = it['hem']
while z < zS - 1e-6: zs.append(z); z += .018
zs += [zS, 1.47, 1.49, zN]
if it['collar'] > 0: zs += [zN + it['collar'] * f for f in (.35, .7, 1.0)]
for z in zs:
    hw, hd = body_half(min(z, zN))
    if z < 1.30:                                              # dưới ngực: áo buông thẳng, không ôm eo
        hw = max(hw, chest[0] - (1.30 - z) * .05); hd = max(hd, chest[1] - (1.30 - z) * .04)
    if z <= zS: hw += it['ease']; hd += it['ease'] * .8
    elif z <= zN: f = (z - zS) / (zN - zS); f = f ** .7; hw = (chest[0] + it['ease'] * .6) * (1 - f) + .08 * f; hd = (.10 + it['ease']) * (1 - f) + .07 * f
    else: hw, hd = .072, .066                                  # cổ đứng
    torso_r.append(ellipse(z, hw, hd, SEG))
torso = loft('than_ao', torso_r, SEG)
sleeves = []
for s, sg in (('L', 1), ('R', -1)):
    a = J['sh' + s] + Vector((-sg * .005, 0, -.05)); b = J['wr' + s]
    # đầu tay áo nhỏ, nằm gọn trong thân (không chìa góc ở vai), rồi nở ra bằng bắp tay và thu dần về cổ tay
    prof = lambda x: (.05 + .026 * (lambda u: u * u * (3 - 2 * u))(min(1, x / .2))) if x < .2 else .076 + (.056 - .076) * (x - .2) / .8
    sl = arm_tube('tay_ao' + s, a, b, .076, .056, 32, 34, extend=it['sleeve_end'], rfn=prof)
    sleeves.append(sl)

def add_cloth(ob, pin_fn):
    vg = ob.vertex_groups.new(name='ghim')
    for v in ob.data.vertices:
        w = pin_fn(v.co)
        if w > 0: vg.add([v.index], w, 'REPLACE')
    m = ob.modifiers.new('vai', 'CLOTH'); st = m.settings
    st.quality = 6; st.mass = .25; st.tension_stiffness = 12; st.compression_stiffness = 12
    st.shear_stiffness = 4; st.bending_stiffness = .4; st.air_damping = 1
    st.vertex_group_mass = 'ghim'; st.pin_stiffness = 1
    m.collision_settings.use_self_collision = False; m.collision_settings.distance_min = .004
    m.point_cache.frame_end = 40

add_cloth(torso, lambda c: 1.0 if c.z >= zS - .01 else 0)
for sl, s in zip(sleeves, 'LR'):
    top = J['sh' + s].z
    add_cloth(sl, lambda c, top=top: 1.0 if c.z > top - .05 else 0)

scene = bpy.context.scene; scene.frame_start = 1; scene.frame_end = 40
def hem_r(ob):
    dg = bpy.context.evaluated_depsgraph_get(); me = ob.evaluated_get(dg).to_mesh()
    zs_ = [v.co.z for v in me.vertices]; zmin = min(zs_); r = [math.hypot(v.co.x, v.co.y) for v in me.vertices if v.co.z < zmin + .02]
    return round(zmin, 3), round(sum(r) / len(r), 3)
print('gấu trước mô phỏng', hem_r(torso))
for f in range(1, 41): scene.frame_set(f)
print('gấu sau mô phỏng', hem_r(torso))                     # chạy mô phỏng vải: áo rủ xuống theo trọng lực, chạm người

def bake(ob):
    dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev); ob.modifiers.clear(); old = ob.data; ob.data = me; bpy.data.meshes.remove(old)
for ob in [torso] + sleeves: bake(ob)

# ---------- 3. Ảnh phủ (UV): mặt trước lấy từ ảnh sản phẩm, mặt sau dùng nửa phải của ảnh ghép ----------
def row_at(R, yimg):
    i = 0
    while i < len(R) - 2 and R[i + 1][0] < yimg: i += 1
    a, b = R[i], R[i + 1]; f = (yimg - a[0]) / ((b[0] - a[0]) or 1); f = max(0, min(1, f))
    return a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f

R = it['torso']; yS = R[it['shoulderRow']][0]; yH = R[-1][0]; ztop = zs[-1]
def uv_torso(co, back):
    z = co.z
    if z >= zS: yimg = yS * (1 - (z - zS) / (ztop - zS))
    else: yimg = yS + (yH - yS) * (zS - z) / (zS - it['hem'])
    l, r = row_at(R, yimg)
    hw = max(abs(c.x) for c in [co]) or 1
    hw, _ = body_half(min(z, zN)); hw = max(hw + it['ease'], .08)
    x = max(-1, min(1, co.x / hw)); u = l + (r - l) * (x + 1) / 2
    return (u * .5 + (.5 if back else 0), 1 - yimg)

def uv_sleeve(co, s):
    sv = it['sleeveR' if s == 'L' else 'sleeveL']           # tay trái người mặc nằm bên phải ảnh
    a = J['sh' + s]; b = J['wr' + s]; t, n1, n2 = frame_of(a, b)
    L = (b - a).length + it['sleeve_end']; p = co - a; sp = max(0, min(1, p.dot(t) / L))
    secs = [sv['top'], sv['elbow'], sv['cuff']]; k = 0 if sp < .5 else 1; f = sp * 2 - k
    o = [secs[k][0][n] + (secs[k + 1][0][n] - secs[k][0][n]) * f for n in (0, 1)]
    i_ = [secs[k][1][n] + (secs[k + 1][1][n] - secs[k][1][n]) * f for n in (0, 1)]
    ang = math.atan2(p.dot(n2), p.dot(n1))                     # 0 = phía ngoài, ±pi = phía trong
    m = abs(ang) / math.pi
    return o[0] + (i_[0] - o[0]) * m, o[1] + (i_[1] - o[1]) * m

def set_uv(ob, fn):
    me = ob.data; uvl = me.uv_layers.new(name='UVMap')
    for poly in me.polygons:
        back = sum((me.vertices[v].co.y for v in poly.vertices)) / len(poly.vertices) > 0
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            u, v = fn(co, back)
            uvl.data[li].uv = (u, v)

set_uv(torso, uv_torso)
for sl, s in zip(sleeves, 'LR'):
    set_uv(sl, lambda co, back, s=s: (lambda uv: (uv[0] * .5 + (.5 if back else 0), 1 - uv[1]))(uv_sleeve(co, s)))

# ---------- 4. Khung xương để áo bám theo người trên webcam ----------
bpy.ops.object.select_all(action='DESELECT')
for ob in [torso] + sleeves: ob.select_set(True)
bpy.context.view_layer.objects.active = torso; bpy.ops.object.join(); garment = torso; garment.name = 'ao'
for vg in list(garment.vertex_groups): garment.vertex_groups.remove(vg)
for m in list(garment.modifiers): garment.modifiers.remove(m)

arm_data = bpy.data.armatures.new('khung'); arm = bpy.data.objects.new('khung', arm_data); bpy.context.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
hipC = (J['hipL'] + J['hipR']) / 2
def bone(name, h, t, parent=None):
    b = arm_data.edit_bones.new(name); b.head = h; b.tail = t
    if parent: b.parent = arm_data.edit_bones[parent]
bone('than', hipC, J['neck'])
for s in 'LR':
    bone('canhtay' + s, J['sh' + s], J['el' + s], 'than'); bone('cangtay' + s, J['el' + s], J['wr' + s], 'canhtay' + s)
bpy.ops.object.mode_set(mode='OBJECT')

groups = {n: garment.vertex_groups.new(name=n) for n in ['than', 'canhtayL', 'cangtayL', 'canhtayR', 'cangtayR']}
def seg_param(p, a, b):
    t = (b - a); L2 = t.length_squared; return max(-.5, min(1.5, (p - a).dot(t) / L2))
for v in garment.data.vertices:
    c = v.co; w = {}
    side = 'L' if c.x > 0 else 'R'
    sh, el, wr = J['sh' + side], J['el' + side], J['wr' + side]
    s1 = seg_param(c, sh, el)
    dist_axis = ((c - sh) - (el - sh).normalized() * (c - sh).dot((el - sh).normalized())).length
    on_sleeve = abs(c.x) > .19 and c.z < 1.47 and dist_axis < .11 and s1 > -.15
    if not on_sleeve:
        w['than'] = 1
    else:
        s2 = seg_param(c, el, wr)
        if s1 < .25:  a = max(0, min(1, (s1 + .15) / .4)); w['than'] = 1 - a; w['canhtay' + side] = a
        elif s2 < -.12: w['canhtay' + side] = 1
        elif s2 < .12: a = (s2 + .12) / .24; w['canhtay' + side] = 1 - a; w['cangtay' + side] = a
        else: w['cangtay' + side] = 1
    for n, x in w.items():
        if x > 0: groups[n].add([v.index], x, 'REPLACE')
garment.parent = arm; mod = garment.modifiers.new('khung', 'ARMATURE'); mod.object = arm

# ---------- 5. Ảnh phủ và vật liệu ----------
os.makedirs(OUT, exist_ok=True)
try:
    from PIL import Image, ImageFilter
    def atlas(src, dst):
        im = Image.open(src).convert('RGBA'); a = im.split()[-1].point(lambda v: 255 if v > 24 else 0); im = im.crop(a.getbbox())
        im = im.resize((1024, 1024), Image.LANCZOS)
        # lấp phần trong suốt bằng màu vải lân cận (để mép áo không bị lủng)
        al = im.split()[-1].point(lambda v: 255 if v > 160 else 0)          # chỉ giữ điểm ảnh chắc chắn là vải (bỏ lấm tấm mờ quanh viền)
        base = im.convert('RGB')
        acc = Image.composite(base, Image.new('RGB', im.size, (0, 0, 0)), al)
        for r in (4, 12, 32, 80):
            bc = acc.filter(ImageFilter.GaussianBlur(r)); ba = al.filter(ImageFilter.GaussianBlur(r))
            fill = Image.eval(ba, lambda v: v)
            import numpy as np
            B = np.asarray(bc, dtype=np.float32); A = np.asarray(ba, dtype=np.float32)[..., None] / 255.
            F = np.clip(B / np.maximum(A, 1e-3), 0, 255)
            cur = np.asarray(acc, dtype=np.float32); m = (np.asarray(al) > 0)[..., None]
            acc = Image.fromarray(np.where(m, cur, F).astype('uint8')); al = Image.fromarray(np.maximum(np.asarray(al), (np.asarray(ba) > 8) * 255).astype('uint8'))
        front = acc
        # mặt sau: giữ màu và đổ bóng lớn, bỏ chi tiết (khuy, khóa) của mặt trước
        back = front.filter(ImageFilter.GaussianBlur(40))
        import numpy as np
        f = np.asarray(front, dtype=np.float32); b = np.asarray(back, dtype=np.float32)
        lum = f.mean(axis=2, keepdims=True); blum = b.mean(axis=2, keepdims=True)
        tex = np.clip(b + (lum - blum) * .12, 0, 255).astype('uint8')
        out = Image.new('RGB', (2048, 1024)); out.paste(front, (0, 0)); out.paste(Image.fromarray(tex), (1024, 0))
        out.save(dst)
    for c in it['colors']:
        atlas(os.path.join(IMG, f'{ITEM_ID}-{c}.png'), os.path.join(OUT, f'ao-{ITEM_ID}-{c}.png'))
except ImportError:
    print('Thiếu Pillow/numpy: bỏ qua bước tạo ảnh phủ')

mat = bpy.data.materials.new('vai'); mat.use_nodes = True
nt = mat.node_tree; bsdf = nt.nodes.get('Principled BSDF'); bsdf.inputs['Roughness'].default_value = .85
tex_path = os.path.join(OUT, f"ao-{ITEM_ID}-{it['colors'][0]}.png")
if os.path.exists(tex_path):
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = bpy.data.images.load(tex_path); nt.links.new(tn.outputs['Color'], bsdf.inputs['Base Color'])
garment.data.materials.append(mat)
bpy.ops.object.select_all(action='DESELECT'); garment.select_set(True); bpy.context.view_layer.objects.active = garment
bpy.ops.object.shade_smooth()

# ---------- 6. Xuất .glb (chỉ áo + khung xương) ----------
bpy.data.objects.remove(body)
glb = os.path.join(OUT, f'ao-{ITEM_ID}.glb')
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=False, export_skins=True, export_animations=False,
                          export_apply=False, export_yup=True, export_image_format='AUTO')
info = {k: [round(x, 4) for x in (v.x, v.z, -v.y)] for k, v in J.items()}     # toạ độ khớp theo trục Y hướng lên (giống glTF)
json.dump({'id': ITEM_ID, 'name': it['name'], 'colors': it['colors'], 'joints': info, 'verts': len(garment.data.vertices)},
          open(os.path.join(OUT, f'ao-{ITEM_ID}.json'), 'w'), ensure_ascii=False, indent=1)
print('Xong:', glb, len(garment.data.vertices), 'đỉnh')
