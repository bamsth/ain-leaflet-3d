"""3단·4단 접지를 실제 치수로 만들어 접힘 단계(셰이프 키)를 GLB로 내보내고, 책상 위 장면을 렌더링한다.
blender -b -P blender/leaflet.py            → 모델 + 렌더링
blender -b -P blender/leaflet.py -- glb     → 모델만
단위: 1 = 100mm. 단면 곡선을 접는 각도에 따라 적분하므로 종이가 겹쳐도 서로 뚫고 지나가지 않는다."""
import json, math, sys
from pathlib import Path
import bpy

ROOT = Path(__file__).resolve().parent.parent
A = ROOT / "assets"
H, THICK, STEPS, SEG = 210, .22, 48, 12
# w: 접히는 부분의 폭(mm). 바깥에서 감싸는 접힘일수록 넓어야 안쪽 종이를 덮는다. sign: +안쪽으로 / -바깥쪽으로
SPEC = {
    3: dict(widths=[100, 100, 97], base=1, folds=[(4, 1), (1.5, 1)]),
    4: dict(widths=[100, 100, 100, 100], base=3, folds=[(1.5, 1), (1.5, -1), (1.5, 1)]),
}
ease = lambda t: (lambda x: x * x * x * (x * (6 * x - 15) + 10))(min(1, max(0, t)))
mix = lambda a, b, t: a + (b - a) * ease(t)
REST = 7  # 다 펴도 남는 접힌 자국의 각도


def angles(n, t):
    if n == 3:  # 표지를 왼쪽으로 열고, 안으로 접힌 칸을 오른쪽으로 연다
        return [mix(180, REST, t / .56), mix(180, REST, (t - .44) / .56)]
    pull = mix(180, REST, (t - .38) / .62)  # 표지를 연 다음, 표지 쪽을 잡고 왼쪽으로 당긴다
    return [mix(180, REST, t / .48), pull, pull]


def standing(n, t):
    """세워서 펴는 동작: (접는 각도, 전체 회전). 다 펴도 서 있을 만큼은 꺾어 둔다"""
    if n == 3:
        return [mix(180, 32, t / .58), mix(180, 32, (t - .42) / .58)], 0
    a = mix(180, 36, (t - .16) / .84)
    return [mix(180, 36, t / .84), a, a], math.radians(a / 2) * ease((180 - a) / 125)


def profile(n, ang, rot=0):
    """단면: [(s, x, z, 진행각)]. 바닥 칸을 z=0에 두고 양쪽으로 적분한다"""
    sp = SPEC[n]
    edge = [0]
    for w in sp["widths"]:
        edge.append(edge[-1] + w)
    s = [0]
    for i, (w, _) in enumerate(sp["folds"]):
        c = edge[i + 1]
        s += [c - w / 2 + w * k / SEG for k in range(SEG + 1)]
    s.append(edge[-1])

    def turn(a, b):
        """a~b 구간에서 꺾이는 각도"""
        tot = 0
        for i, (w, sign) in enumerate(sp["folds"]):
            lo, hi = edge[i + 1] - w / 2, edge[i + 1] + w / 2
            tot += sign * math.radians(ang[i]) * max(0, min(b, hi) - max(a, lo)) / w
        return tot
    mid = edge[sp["base"]] + sp["widths"][sp["base"]] / 2
    phi = [rot + (turn(mid, v) if v > mid else -turn(v, mid)) for v in s]
    k0 = max(i for i, v in enumerate(s) if v <= mid)
    x, z = [0] * len(s), [0] * len(s)
    x[k0] = s[k0]
    for i in range(k0 + 1, len(s)):
        m, d = (phi[i] + phi[i - 1]) / 2, s[i] - s[i - 1]
        x[i], z[i] = x[i - 1] + d * math.cos(m), z[i - 1] + d * math.sin(m)
    for i in range(k0 - 1, -1, -1):
        m, d = (phi[i] + phi[i + 1]) / 2, s[i + 1] - s[i]
        x[i], z[i] = x[i + 1] - d * math.cos(m), z[i + 1] - d * math.sin(m)
    c, low = (min(x) + max(x)) / 2, min(z)
    return [(a, b - c, d - low, p) for a, b, d, p in zip(s, x, z, phi)]


def points(prof, side):
    """side: in(위) / out(아래) / edge(종이 두께)"""
    up, dn = [], []
    for _, x, z, p in prof:
        nx, nz = -math.sin(p) * THICK / 2, math.cos(p) * THICK / 2
        up.append((x + nx, z + nz + THICK / 2)); dn.append((x - nx, z - nz + THICK / 2))
    y = (-H / 2, H / 2)
    if side == "edge":
        v = [(*q, yy) for yy in y for line in (dn, up) for q in line] + [(*q, yy) for i in (0, -1) for q in (dn[i], up[i]) for yy in y]
    else:
        v = [(*q, yy) for yy in y for q in (up if side == "in" else dn)]
    return [(a / 100, c / 100, b / 100) for a, b, c in v]


def build(n, side, mat, profs):
    pr = profs[0]
    k = len(pr)
    if side == "edge":
        faces = [(i, i + 1, k + i + 1, k + i) for i in range(k - 1)] + [(2 * k + i + 1, 2 * k + i, 3 * k + i, 3 * k + i + 1) for i in range(k - 1)]
        q = 4 * k
        faces += [(q + 1, q, q + 2, q + 3), (q + 4, q + 5, q + 7, q + 6)]
    else:
        faces = [(i, i + 1, k + i + 1, k + i) if side == "in" else (i + 1, i, k + i, k + i + 1) for i in range(k - 1)]
    me = bpy.data.meshes.new(f"fold{n}-{side}")
    me.from_pydata(points(pr, side), [], faces)
    if side != "edge":
        uv, W = me.uv_layers.new(name="UVMap"), pr[-1][0]
        for lp in me.loops:
            i = lp.vertex_index
            u = pr[i % k][0] / W
            uv.data[lp.index].uv = (u if side == "in" else 1 - u, i // k)
        me.shade_smooth()
    me.materials.append(mat)
    ob = bpy.data.objects.new(me.name, me)
    bpy.context.collection.objects.link(ob)
    if len(profs) > 1:
        ob.shape_key_add(name="Basis")
        for j, p in enumerate(profs[1:], 1):
            key = ob.shape_key_add(name=f"s{j:02d}")
            for a, co in zip(key.data, points(p, side)):
                a.co = co
    return ob


def material(name, img=None, color=(1, 1, 1)):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = .62
    b.inputs["Base Color"].default_value = (*color, 1)
    if img:
        t = m.node_tree.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(str(img), check_existing=True)
        m.node_tree.links.new(t.outputs[0], b.inputs["Base Color"])
    return m


def leaflet(n, profs, tex):
    return [build(n, s, material(f"{n}-{s}", A / f"fold{n}-{s}.webp" if tex and s != "edge" else None, (.93, .92, .9)), profs) for s in ("in", "out", "edge")]


bpy.ops.wm.read_factory_settings(use_empty=True)
info = {}
for n in SPEC:
    lie = [profile(n, angles(n, j / STEPS)) for j in range(STEPS + 1)]
    up = [profile(n, *standing(n, j / STEPS)) for j in range(STEPS + 1)]
    profs = lie + up  # 셰이프 키: 0~48 눕혀서, 49~97 세워서
    obs = leaflet(n, profs, False)
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(A / f"fold{n}.glb"), use_selection=True, export_format="GLB", export_morph=True, export_morph_normal=True, export_animations=False)
    size = lambda qs: {"w": [round((max(p[1] for p in q) - min(p[1] for p in q)) / 100, 4) for q in qs], "h": [round(max(p[2] for p in q) / 100, 4) for q in qs]}
    info[n] = {"lie": size(lie), "up": size(up)}
    for o in obs:
        bpy.data.objects.remove(o)
(A / "folds.json").write_text(json.dumps({"steps": STEPS, **info}))
print("folded(mm)", {n: i["lie"]["w"][0] for n, i in info.items()}, "open", {n: (i["lie"]["w"][-1], i["up"]["w"][-1]) for n, i in info.items()})
if "glb" in sys.argv:
    sys.exit()

# ── 책상 위 장면: 접은 것(눕힘) + 반쯤 편 것(세움)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.samples, sc.cycles.use_denoising = 96, True
try:
    pf = bpy.context.preferences.addons["cycles"].preferences
    pf.compute_device_type = "METAL"; pf.get_devices()
    for d in pf.devices:
        d.use = True
    sc.cycles.device = "GPU"
except Exception as e:
    print("GPU 없이 렌더링:", e)
sc.render.resolution_x, sc.render.resolution_y = 1600, 1000
sc.view_settings.view_transform = "Standard"
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (1, .97, .94, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = .7
bpy.ops.mesh.primitive_plane_add(size=80); fl = bpy.context.object
fl.data.materials.append(material("desk", None, (.62, .5, .4)))
bpy.ops.object.light_add(type="AREA", location=(-5, -3, 7)); li = bpy.context.object
li.data.energy, li.data.size = 560, 4
li.rotation_euler = (math.radians(30), math.radians(-35), 0)
bpy.ops.object.camera_add(location=(-.1, -7.2, 5.2)); cam = bpy.context.object; sc.camera = cam
bpy.ops.object.empty_add(location=(.05, 0, .72)); aim = bpy.context.object
c = cam.constraints.new("TRACK_TO"); c.target = aim; c.track_axis, c.up_axis = "TRACK_NEGATIVE_Z", "UP_Y"
cam.data.lens = 50


def place(obs, loc, rot):
    bpy.ops.object.empty_add(location=loc, rotation=[math.radians(r) for r in rot]); e = bpy.context.object
    for o in obs:
        o.parent = e
    return e


stand = {3: [62, 62], 4: [50, 50, 50]}
turn = {3: 0, 4: -25}  # 지그재그가 정면을 보게 하는 회전
for n in SPEC:
    es = [place(leaflet(n, [profile(n, [180] * len(SPEC[n]["folds"]))], True), (-1.75, -.75, 0), (0, 0, 8)),
          place(leaflet(n, [profile(n, stand[n])], True), (.75 if n == 3 else .95, .5, H / 200), (90, 0, turn[n]))]
    sc.render.filepath = str(A / f"desk{n}.png")
    bpy.ops.render.render(write_still=True)
    for e in es:
        for o in list(e.children):
            bpy.data.objects.remove(o)
        bpy.data.objects.remove(e)
