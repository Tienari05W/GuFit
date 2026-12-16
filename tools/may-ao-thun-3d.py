# may-ao-thun-3d.py — "May" áo thun oversize (món số 7) thành áo 3D thật bằng Blender, xuất file .glb để thử đồ trên webcam.
#
# Các bước: (1) dựng ma-nơ-canh  (2) dựng khối áo: thân rộng, vai rớt, tay lửng, gộp thành MỘT tấm vải liền
# (3) cắt cổ tròn, gấu, cửa tay  (4) mô phỏng vải: áo rơi xuống, vắt lên vai, rủ và nhăn theo người
# (5) gắn khung xương (hông, ngực, 2 bắp tay)  (6) trải UV, "nướng" bóng đổ (AO), viền cổ và đường may vào ảnh phủ
# (7) cho vải dày 3 mm rồi xuất .glb + ảnh phủ cho từng màu.
#
# Cách chạy (Blender 4.x/5.x, không cần mở giao diện):
#   blender -b -P tools/may-ao-thun-3d.py -- img/3d
# hoặc với module bpy của Python (pip install bpy):  python tools/may-ao-thun-3d.py img/3d
import bpy, bmesh, math, sys, os, json
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
OUT = os.path.abspath(args[0] if args else os.path.join(os.getcwd(), 'img', '3d'))
PREVIEW = '--xem' in args                     # thêm --xem để render vài ảnh xem trước
TEX = 2048
NAME = 'ao-7-3d'
COLORS = {'xam': (0x9a, 0x9c, 0xa3), 'be': (0xd0, 0xc7, 0xb1), 'trang': (0xe6, 0xe8, 0xee), 'den': (0x37, 0x36, 0x3d)}
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def smooth01(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)

# ---------- Khung người chuẩn (mét, Z hướng lên, người nhìn về -Y), cao ~1,75 m, tay dang chữ A 35° ----------
ARM = math.radians(35)     # lúc dựng áo: tay dang 35° để may tay áo
ARM1 = math.radians(25)    # trong lúc mô phỏng, hạ tay xuống 25° (gần tư thế đứng thả tay) -> nách áo nhăn tự nhiên
J = {'hipL': Vector((.10, 0, .95)), 'hipR': Vector((-.10, 0, .95)), 'spine': Vector((0, 0, 1.15)),
     'shL': Vector((.185, 0, 1.43)), 'shR': Vector((-.185, 0, 1.43)), 'neck': Vector((0, 0, 1.49))}
DIR = {}
for s, sg in (('L', 1), ('R', -1)):
    d = Vector((sg * math.sin(ARM), 0, -math.cos(ARM))); DIR[s] = d
    J['el' + s] = J['sh' + s] + d * .29
    J['wr' + s] = J['el' + s] + d * .25
DIR0 = dict(DIR)

def lerp_table(tab, z):
    if z <= tab[0][0]: return tab[0][1:]
    for a, b in zip(tab, tab[1:]):
        if z <= b[0]:
            f = (z - a[0]) / (b[0] - a[0]); return tuple(a[k] + (b[k] - a[k]) * f for k in range(1, len(a)))
    return tab[-1][1:]

# nửa bề ngang, nửa bề dày, độ lệch trước/sau của thân người theo độ cao
BODY = [(.70, .16, .105, 0), (.86, .17, .11, .01), (.95, .165, .105, .01), (1.05, .145, .095, 0), (1.15, .15, .10, -.005),
        (1.25, .165, .11, -.012), (1.33, .175, .115, -.015), (1.39, .18, .11, -.01), (1.43, .17, .095, 0),
        (1.46, .12, .075, .005), (1.49, .062, .055, .01), (1.52, .055, .052, .015), (1.60, .055, .055, .02)]

def ellipse(cz, hw, hd, seg, cy=0.0):
    return [Vector((hw * math.cos(2 * math.pi * j / seg), cy - hd * math.sin(2 * math.pi * j / seg), cz)) for j in range(seg)]

def new_obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob); return ob

def loft(name, rings, cap=False):
    bm = bmesh.new(); seg = len(rings[0])
    vs = [[bm.verts.new(p) for p in r] for r in rings]
    for i in range(len(vs) - 1):
        for j in range(seg):
            bm.faces.new((vs[i][j], vs[i][(j + 1) % seg], vs[i + 1][(j + 1) % seg], vs[i + 1][j]))
    if cap:
        bmesh.ops.holes_fill(bm, edges=bm.edges, sides=0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_obj(name, bm)

def tube(name, a, d, length, rfn, seg=24, rings=16, cap=False):
    up = Vector((0, 1, 0)); n1 = up.cross(d).normalized(); n2 = d.cross(n1).normalized(); out = []
    for i in range(rings):
        s = i / (rings - 1); c = a + d * (length * s); r = rfn(s)
        out.append([c + (n1 * math.cos(2 * math.pi * j / seg) + n2 * math.sin(2 * math.pi * j / seg)) * r for j in range(seg)])
    return loft(name, out, cap)

def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); objs[0].name = name; return objs[0]

def apply_mods(ob):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear(); old = ob.data; ob.data = me; bpy.data.meshes.remove(old)

# ---------- 1. Ma-nơ-canh (vật va chạm cho vải) ----------
zs = [.70 + .015 * i for i in range(int((1.62 - .70) / .015) + 1)]
body = loft('nguoi', [ellipse(z, *lerp_table(BODY, z)[:2], 40, cy=lerp_table(BODY, z)[2]) for z in zs], cap=True)
head = bpy.data.objects.new('dau', bpy.data.meshes.new('dau')); scene.collection.objects.link(head)
bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=.095); bmesh.ops.scale(bm, vec=(.85, 1, 1.15), verts=bm.verts)
bmesh.ops.translate(bm, vec=(0, .0, 1.70), verts=bm.verts); bm.to_mesh(head.data); bm.free()
parts = [body, head]
arms = []
for s in 'LR':
    d = DIR[s]
    # cánh tay: từ trong vai ra khuỷu, cẳng tay tới cổ tay
    ta = join([tube('canhtay' + s, J['sh' + s] + d * .02, d, .27, lambda t: .05 - .006 * t, cap=True),
               tube('cangtay' + s, J['el' + s], d, .27, lambda t: .045 - .012 * t, cap=True)], 'tay' + s)
    ta.data.transform(__import__('mathutils').Matrix.Translation(-J['sh' + s])); ta.location = J['sh' + s]
    sg = 1 if s == 'L' else -1
    for fr, ang in ((1, 0), (12, 0), (45, sg * (ARM - ARM1))):           # hạ tay từ khung 12 tới 45
        ta.rotation_euler = (0, ang, 0); ta.keyframe_insert('rotation_euler', frame=fr)
    m = ta.modifiers.new('va_cham', 'COLLISION'); ta.collision.thickness_outer = .006; ta.collision.cloth_friction = 5
    arms.append(ta)
    # bắp vai (cơ delta): khối tròn trùm khớp vai
    dm = bpy.data.objects.new('delta' + s, bpy.data.meshes.new('delta' + s)); scene.collection.objects.link(dm)
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=.05)
    bmesh.ops.translate(bm, vec=J['sh' + s] + Vector((-(1 if s == 'L' else -1) * .02, 0, -.045)), verts=bm.verts); bm.to_mesh(dm.data); bm.free(); parts.append(dm)
body = join(parts, 'nguoi')
body.modifiers.new('va_cham', 'COLLISION')
body.collision.thickness_outer = .006; body.collision.cloth_friction = 5; body.collision.damping = .5

# ---------- 2. Khối áo: thân rộng thẳng, vai rớt, tay lửng rộng ----------
HEM = .855                 # gấu áo (dài qua hông, kiểu oversize)
SLEEVE = .25               # tay áo dài 25 cm tính từ khớp vai (lửng trên khuỷu)
TORSO = [(.83, .222, .155, 0), (1.25, .222, .155, -.005), (1.34, .224, .148, -.008), (1.40, .226, .132, -.004),
         (1.44, .212, .116, 0), (1.465, .17, .10, .003), (1.485, .12, .084, .006), (1.50, .085, .072, .01), (1.515, .072, .066, .012),
         (1.54, .068, .064, .014)]
zt = [.83 + .012 * i for i in range(int((1.54 - .83) / .012) + 1)] + [1.54]
torso = loft('than', [ellipse(z, *lerp_table(TORSO, z)[:2], 64, cy=lerp_table(TORSO, z)[2]) for z in zt], cap=True)
sleeves = []
for s in 'LR':
    d = DIR[s]; a = J['sh' + s] + d * .05          # tay áo bắt đầu ngoài đầu vai (vai rớt), rộng rồi thu nhẹ về cửa tay
    sleeves.append(tube('tay' + s, a, d, SLEEVE - .05 + .025, lambda t: .08 - .012 * t, seg=40, rings=20, cap=True))
ao = join([torso] + sleeves, 'ao')
rm = ao.modifiers.new('gop', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = .011; rm.adaptivity = 0
apply_mods(ao)
sm = ao.modifiers.new('muot', 'SMOOTH'); sm.factor = .7; sm.iterations = 10; apply_mods(ao)   # bo tròn chỗ nách

# ---------- 3. Cắt cổ tròn, gấu, cửa tay ----------
# cổ: mặt phẳng nghiêng qua gáy (sau, cao) và hõm cổ (trước, thấp) -> đường cổ tròn tự nhiên
B, F = Vector((0, .075, 1.515)), Vector((0, -.10, 1.458))
nrm = Vector((1, 0, 0)).cross(F - B).normalized()
if nrm.z < 0: nrm = -nrm
bm = bmesh.new(); bm.from_mesh(ao.data)
kill = []
for f in bm.faces:
    c = f.calc_center_median()
    if c.z < HEM: kill.append(f); continue
    if (c - B).dot(nrm) > 0 and math.hypot(c.x, c.y) < .2: kill.append(f); continue
    for s in 'LR':
        q = c - J['sh' + s]; al = q.dot(DIR0[s])
        if al > SLEEVE and (q - DIR0[s] * al).length < .12 and c.x * (1 if s == 'L' else -1) > .25: kill.append(f); break
bmesh.ops.delete(bm, geom=list(set(kill)), context='FACES')
# chỉ giữ mảnh lớn nhất (bỏ vụn)
bm.verts.ensure_lookup_table(); seen = set(); best = None
for v in bm.verts:
    if v in seen: continue
    comp, st = [], [v]; seen.add(v)
    while st:
        x = st.pop(); comp.append(x)
        for e in x.link_edges:
            o = e.other_vert(x)
            if o not in seen: seen.add(o); st.append(o)
    if best is None or len(comp) > len(best): best = comp
keep = set(best); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in keep], context='VERTS')
# làm mượt các mép cắt (răng cưa của lưới voxel) bằng cách nắn dọc theo mép
for _ in range(60):
    bnd = [v for v in bm.verts if v.is_boundary]
    newp = {}
    for v in bnd:
        nb = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
        if len(nb) == 2: newp[v] = v.co * .5 + (nb[0].co + nb[1].co) * .25
    for v, p in newp.items(): v.co = p
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(ao.data); bm.free()
print('Áo trước mô phỏng:', len(ao.data.vertices), 'đỉnh')

# ---------- 4. Mô phỏng vải: áo rơi lên vai, rủ và nhăn theo người ----------
FR = 80
pin = ao.vertex_groups.new(name='ghim')          # vai và cổ áo được "ghim" lên ma-nơ-canh, phần còn lại rơi tự do
for v in ao.data.vertices:
    w = smooth01(1.40, 1.44, v.co.z) * (1 - smooth01(.21, .24, abs(v.co.x)))
    if w > 0: pin.add([v.index], w, 'REPLACE')
cl = ao.modifiers.new('vai', 'CLOTH'); st = cl.settings
st.vertex_group_mass = 'ghim'; st.pin_stiffness = 1
st.quality = 7; st.mass = .2; st.air_damping = 1.5
st.tension_stiffness = 20; st.compression_stiffness = 25; st.shear_stiffness = 8; st.bending_stiffness = .7
cl.collision_settings.distance_min = .004; cl.collision_settings.use_self_collision = True
cl.collision_settings.self_distance_min = .003
cl.point_cache.frame_start = 1; cl.point_cache.frame_end = FR
scene.frame_start, scene.frame_end = 1, FR
for f in range(1, FR + 1):
    scene.frame_set(f)
    if f % 10 == 0: print('  mô phỏng khung', f, '/', FR, flush=True)
# từ đây trở đi: tư thế "nghỉ" của áo là tay 25°
for s, sg in (('L', 1), ('R', -1)):
    d = Vector((sg * math.sin(ARM1), 0, -math.cos(ARM1))); DIR[s] = d
    J['el' + s] = J['sh' + s] + d * .29; J['wr' + s] = J['el' + s] + d * .25
apply_mods(ao)
sm = ao.modifiers.new('muot', 'CORRECTIVE_SMOOTH'); sm.factor = .5; sm.iterations = 6; sm.use_only_smooth = True
sm.smooth_type = 'LENGTH_WEIGHTED'; apply_mods(ao)                     # bỏ gợn nhỏ do lưới, giữ nếp nhăn lớn

# ---------- 5. Khung xương + trọng số (hông, ngực, 2 bắp tay) ----------
arm_data = bpy.data.armatures.new('khung'); arm = bpy.data.objects.new('khung', arm_data); scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
hipC = (J['hipL'] + J['hipR']) / 2
def bone(name, h, t, parent=None):
    b = arm_data.edit_bones.new(name); b.head = h; b.tail = t
    if parent: b.parent = arm_data.edit_bones[parent]
bone('hong', hipC, J['spine']); bone('nguc', J['spine'], J['neck'], 'hong')
for s in 'LR': bone('canhtay' + s, J['sh' + s], J['el' + s], 'nguc')
bpy.ops.object.mode_set(mode='OBJECT')

me = ao.data
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
W = []
for v in bm.verts:
    p = v.co; w = {}
    side = 'L' if p.x > 0 else 'R'; sg = 1 if p.x > 0 else -1
    # mặt phẳng nách: tách thân và tay áo (gần như thẳng đứng, nghiêng ra ở dưới)
    h = abs(p.x) - (.215 + .03 * max(0, 1.45 - p.z) / .2)
    along = (p - J['sh' + side]).dot(DIR[side])
    a = smooth01(-.035 - .05 * smooth01(1.33, 1.43, p.z), .045, h) * smooth01(-.08, .0, along)   # đầu vai đi theo bắp tay
    c = smooth01(1.0, 1.28, p.z)                     # phần trên theo ngực, phần dưới theo hông
    w['canhtay' + side] = a; w['nguc'] = (1 - a) * c; w['hong'] = (1 - a) * (1 - c)
    W.append(w)
# làm mượt trọng số theo lưới (tránh gãy nếp)
for _ in range(6):
    NW = []
    for v in bm.verts:
        acc = dict(W[v.index]); n = 1
        for e in v.link_edges:
            for k, x in W[e.other_vert(v).index].items(): acc[k] = acc.get(k, 0) + x
            n += 1
        NW.append({k: x / n for k, x in acc.items()})
    W = NW
bm.free()
groups = {n: ao.vertex_groups.new(name=n) for n in ['hong', 'nguc', 'canhtayL', 'canhtayR']}
for i, w in enumerate(W):
    tot = sum(w.values()) or 1
    for k, x in w.items():
        if x / tot > .002: groups[k].add([i], x / tot, 'REPLACE')
ao.parent = arm; am = ao.modifiers.new('khung', 'ARMATURE'); am.object = arm

# ---------- 6. Khoảng cách tới mép cổ / gấu (để vẽ bo cổ và đường may) ----------
import heapq
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
def dist_from(seed):
    D = [1e9] * len(bm.verts); hq = []
    for v in seed: D[v.index] = 0; hq.append((0, v.index))
    heapq.heapify(hq)
    while hq:
        dd, i = heapq.heappop(hq)
        if dd > D[i] or dd > .1: continue
        v = bm.verts[i]
        for e in v.link_edges:
            o = e.other_vert(v); nd = dd + e.calc_length()
            if nd < D[o.index]: D[o.index] = nd; heapq.heappush(hq, (nd, o.index))
    return D
bnd = [v for v in bm.verts if v.is_boundary]
neck_b = [v for v in bnd if v.co.z > 1.3 and math.hypot(v.co.x, v.co.y) < .2]
hem_b = [v for v in bnd if v not in neck_b]
Dn, Dh = dist_from(neck_b), dist_from(hem_b)
bm.free()
an = me.attributes.new('d_co', 'FLOAT', 'POINT'); ah = me.attributes.new('d_gau', 'FLOAT', 'POINT')
for i in range(len(me.vertices)): an.data[i].value = min(Dn[i], .1); ah.data[i].value = min(Dh[i], .1)

# ---------- 7. Trải UV ----------
bpy.ops.object.select_all(action='DESELECT'); ao.select_set(True); bpy.context.view_layer.objects.active = ao
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=.004, area_weight=0, correct_aspect=True, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')

# ---------- 8. "Nướng" ảnh: bóng đổ AO + mặt nạ viền cổ / đường may ----------
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 64
scene.render.bake.margin = 8
def bake_img(name, kind, mat_setup):
    img = bpy.data.images.new(name, TEX, TEX, float_buffer=False); img.colorspace_settings.name = 'Non-Color'
    mat = bpy.data.materials.new(name); mat.use_nodes = True; nt = mat.node_tree
    for n in list(nt.nodes): nt.nodes.remove(n)
    outn = nt.nodes.new('ShaderNodeOutputMaterial'); mat_setup(nt, outn)
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = img; nt.nodes.active = tn
    ao.data.materials.clear(); ao.data.materials.append(mat)
    bpy.ops.object.select_all(action='DESELECT'); ao.select_set(True); bpy.context.view_layer.objects.active = ao
    bpy.ops.object.bake(type=kind, margin=8, use_clear=True)
    import numpy as np
    px = np.empty(TEX * TEX * 4, dtype=np.float32); img.pixels.foreach_get(px)
    return px.reshape(TEX, TEX, 4)[::-1]                    # hàng 0 = trên cùng ảnh
def emit_masks(nt, outn):
    a1 = nt.nodes.new('ShaderNodeAttribute'); a1.attribute_name = 'd_co'
    a2 = nt.nodes.new('ShaderNodeAttribute'); a2.attribute_name = 'd_gau'
    cmb = nt.nodes.new('ShaderNodeCombineXYZ')
    m1 = nt.nodes.new('ShaderNodeMath'); m1.operation = 'MULTIPLY'; m1.inputs[1].default_value = 10
    m2 = nt.nodes.new('ShaderNodeMath'); m2.operation = 'MULTIPLY'; m2.inputs[1].default_value = 10
    nt.links.new(a1.outputs['Fac'], m1.inputs[0]); nt.links.new(a2.outputs['Fac'], m2.inputs[0])
    nt.links.new(m1.outputs[0], cmb.inputs[0]); nt.links.new(m2.outputs[0], cmb.inputs[1])
    em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(cmb.outputs[0], em.inputs['Color']); nt.links.new(em.outputs[0], outn.inputs['Surface'])
def plain(nt, outn):
    b = nt.nodes.new('ShaderNodeBsdfDiffuse'); nt.links.new(b.outputs[0], outn.inputs['Surface'])
print('Nướng mặt nạ viền…', flush=True)
scene.cycles.samples = 4
masks = bake_img('mat_na', 'EMIT', emit_masks)
print('Nướng bóng đổ AO…', flush=True)
scene.cycles.samples = 96; scene.world = bpy.data.worlds.new('w')
aoimg = bake_img('bong', 'AO', plain)

# ---------- 9. Ghép ảnh phủ cho từng màu ----------
import numpy as np
from PIL import Image, ImageFilter
dco = masks[..., 0] * .1; dg = masks[..., 1] * .1; occ = aoimg[..., 0]
cover = masks[..., 3] > .5
def band(d, a, b, soft=.0012):
    return np.clip((d - a) / soft + .5, 0, 1) * np.clip((b - d) / soft + .5, 0, 1)
rib = band(dco, -.01, .022)                              # bo cổ dệt gân rộng 2,2 cm
stitch = band(dco, .0245, .027) + band(dg, .019, .0215) + band(dg, .0245, .027)   # đường may dưới bo cổ, gấu & cửa tay (2 đường)
stitch = np.clip(stitch, 0, 1)
rng = np.random.default_rng(7)
noise = np.asarray(Image.fromarray((rng.random((TEX, TEX)) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.2)), dtype=np.float32) / 255 - .5
shade = (.32 + .68 * np.clip(occ, 0, 1) ** 1.6)            # bóng tối ở nách, dưới cổ, trong áo
shade *= 1 - .06 * rib - .22 * stitch                       # bo cổ hơi đậm, đường chỉ
shade *= 1 + .035 * noise                                   # thớ vải
for key, rgb in COLORS.items():
    base = np.array(rgb, dtype=np.float32) / 255
    lin = base ** 2.2 * shade[..., None]
    if key == 'den': lin = lin + .012 * stitch[..., None]   # chỉ may hơi sáng trên áo đen
    col = np.clip(lin ** (1 / 2.2) * 255, 0, 255).astype('uint8')
    # vùng ngoài UV lấp bằng màu nền để mép không lộ vệt
    col[~cover] = (base * 255 * .9).astype('uint8')
    Image.fromarray(col).resize((1024, 1024), Image.LANCZOS).save(os.path.join(OUT, f'{NAME}-{key}.jpg'), quality=90)
Image.fromarray((np.clip(occ, 0, 1) * 255).astype('uint8')).save('/tmp/work/ao_bake.png')

# ---------- 10. Vải dày 3 mm (thấy độ dày ở cổ, gấu, cửa tay) rồi xuất .glb ----------
sol = ao.modifiers.new('day', 'SOLIDIFY'); sol.thickness = .003; sol.offset = -1; sol.use_rim = True
ao.modifiers.move(len(ao.modifiers) - 1, 0)
mat = bpy.data.materials.new('vai'); mat.use_nodes = True
bsdf = mat.node_tree.nodes.get('Principled BSDF'); bsdf.inputs['Roughness'].default_value = .9
tn = mat.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = bpy.data.images.load(os.path.join(OUT, f'{NAME}-xam.jpg'))
mat.node_tree.links.new(tn.outputs['Color'], bsdf.inputs['Base Color'])
ao.data.materials.clear(); ao.data.materials.append(mat)
bpy.ops.object.select_all(action='DESELECT'); ao.select_set(True); bpy.context.view_layer.objects.active = ao
bpy.ops.object.shade_smooth()
# áp dụng độ dày vào lưới (giữ khung xương)
dg_ = bpy.context.evaluated_depsgraph_get()
am.show_viewport = False; dg_.update()
me2 = bpy.data.meshes.new_from_object(ao.evaluated_get(dg_), preserve_all_data_layers=True, depsgraph=dg_)
ao.modifiers.remove(sol); old = ao.data; ao.data = me2; am.show_viewport = True
nv = len(me2.vertices)

if PREVIEW:
    for ob in (ao, body): ob.hide_render = False
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = .95
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); scene.collection.objects.link(sun)
    sun.data.energy = 3; sun.rotation_euler = (math.radians(50), 0, math.radians(-30))
    scene.world.use_nodes = True; scene.world.node_tree.nodes['Background'].inputs[1].default_value = .6
    bm_ = bpy.data.materials.new('da'); bm_.use_nodes = True; bm_.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.55, .42, .35, 1)
    body.data.materials.clear(); body.data.materials.append(bm_)
    scene.render.resolution_x = scene.render.resolution_y = 640; scene.cycles.samples = 24
    for k, ang in (('truoc', 0), ('nghieng', 40), ('sau', 180)):
        a = math.radians(ang); cam.location = (3 * math.sin(a), -3 * math.cos(a), 1.2); cam.rotation_euler = (math.radians(90), 0, a)
        scene.render.filepath = f'/tmp/work/xem-{k}.png'; bpy.ops.render.render(write_still=True)

# xuất: chỉ áo + khung xương
bpy.data.objects.remove(body)
for ta in arms: bpy.data.objects.remove(ta)
for o in list(scene.objects):
    if o not in (ao, arm): bpy.data.objects.remove(o)
glb = os.path.join(OUT, f'{NAME}.glb')
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=False, export_skins=True, export_animations=False,
                          export_apply=False, export_yup=True, export_image_format='NONE', export_materials='NONE')
info = {k: [round(x, 4) for x in (v.x, v.z, -v.y)] for k, v in J.items()}    # Y hướng lên (giống glTF)
json.dump({'id': '7', 'name': 'Áo thun oversize', 'file': NAME, 'colors': list(COLORS), 'hex': {k: '#%02x%02x%02x' % c for k, c in COLORS.items()},
           'joints': info, 'hem': HEM, 'sleeve': SLEEVE, 'verts': nv}, open(os.path.join(OUT, f'{NAME}.json'), 'w'), ensure_ascii=False, indent=1)
print('Xong:', glb, nv, 'đỉnh')
