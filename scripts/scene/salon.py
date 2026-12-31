"""BolSeva: a salon mirror ringed with bulbs. Each bulb row is rendered alone, so that the page can mix the light live.
python salon.py [tall=1] [k=0.5] [layers=room,b0,...] [all=1]"""
from kit import *

tall = ARGS.get("tall") == "1"
s = fresh(*((900, 1500) if tall else (1920, 1080)), 160, look="AgX - Medium High Contrast")
s.cycles.sample_clamp_indirect = 6
s.cycles.max_bounces = 10
world("#000000", 0)

# units: decimetres. Mirror centre at the origin, wall at y = 0.6, camera at -y.
MW, MH = (5.6, 9.6) if tall else (11.2, 7.4)
ROWS = 7

# wall: glazed green tiles, laid like bricks
tile = mat("tile", "#0d4a3a", rough=0.12, coat=0.6)
bt = node(tile, "ShaderNodeTexBrick")
tc = node(tile, "ShaderNodeTexCoord")
mp = node(tile, "ShaderNodeMapping")
mp.inputs["Rotation"].default_value = (math.radians(90), 0, 0)
link(tile, tc.outputs["Object"], mp.inputs[0])
link(tile, mp.outputs[0], bt.inputs["Vector"])
bt.inputs["Color1"].default_value = (*rgb("#0e5a45"), 1)
bt.inputs["Color2"].default_value = (*rgb("#083a2f"), 1)
bt.inputs["Mortar"].default_value = (*rgb("#0a1d18"), 1)
bt.inputs["Scale"].default_value = 1.0
bt.inputs["Mortar Size"].default_value = 0.022
bt.inputs["Mortar Smooth"].default_value = 0.6
bt.inputs["Brick Width"].default_value = 2.0
bt.inputs["Row Height"].default_value = 0.72
link(tile, bt.outputs["Color"], bsdf(tile).inputs["Base Color"])
wav = node(tile, "ShaderNodeTexNoise")
wav.inputs["Scale"].default_value = 1.3
link(tile, tc.outputs["Object"], wav.inputs["Vector"])
hgt = node(tile, "ShaderNodeMath", operation="MULTIPLY_ADD")
link(tile, wav.outputs[0], hgt.inputs[0])
hgt.inputs[1].default_value = 0.55
inv = node(tile, "ShaderNodeMath", operation="MULTIPLY")
link(tile, bt.outputs["Fac"], inv.inputs[0])
inv.inputs[1].default_value = -1.0
link(tile, inv.outputs[0], hgt.inputs[2])
bp = node(tile, "ShaderNodeBump")
bp.inputs["Strength"].default_value = 0.6
bp.inputs["Distance"].default_value = 0.08
link(tile, hgt.outputs[0], bp.inputs["Height"])
link(tile, bp.outputs[0], bsdf(tile).inputs["Normal"])
box("wall", (60, 0.2, 40), (0, 0.7, 6), tile, 0)

brass = mat("brass", "#d9a441", rough=0.24, metal=1)
noise_bump(brass, 40, 0.05)
dark = mat("dark", "#14100e", rough=0.35, coat=0.4)
plum = mat("plum", "#4a0f22", rough=0.4, coat=0.3)

# the lacquered board that carries the bulbs, with a brass edge
RIM = 0.95
box("edge", (MW + RIM * 2 + 0.16, 0.5, MH + RIM * 2 + 0.16), (0, 0.38, 0), brass, 0.12, seg=6)
box("board", (MW + RIM * 2 - 0.06, 0.6, MH + RIM * 2 - 0.06), (0, 0.27, 0), plum, 0.10, seg=6)
box("inner", (MW + 0.16, 0.7, MH + 0.16), (0, 0.24, 0), brass, 0.07, seg=6)
glass = mat("mirror", "#a9bab5", rough=0.07, metal=1)
box("mirror", (MW, 0.7, MH), (0, 0.215, 0), glass, 0.03)

# bulbs
bulbs = [[] for _ in range(ROWS)]
R = 0.36
for row in range(ROWS):
    z = -MH / 2 + (row + 0.5) * MH / ROWS
    for side in (-1, 1):
        x = side * (MW / 2 + RIM / 2)
        cyl("cup", 0.26, 0.26, (x, -0.1, z), brass, (math.pi / 2, 0, 0), 0.03)
        g = mat(f"bulb{row}", "#fff3e0", rough=0.25, emit="#ffb765", power=0.0)
        bsdf(g).inputs["Subsurface Weight"].default_value = 0.4
        ball("bulb", R, (x, -0.5, z), g)
        bulbs[row].append(g)

# marble shelf
marble = mat("marble", "#e9e3da", rough=0.12, coat=0.5)
n1 = node(marble, "ShaderNodeTexNoise")
n1.inputs["Scale"].default_value, n1.inputs["Detail"].default_value, n1.inputs["Distortion"].default_value = 0.5, 12, 2.4
t1 = node(marble, "ShaderNodeTexCoord")
link(marble, t1.outputs["Object"], n1.inputs["Vector"])
r1 = ramp(marble, n1.outputs[0], [(0.44, "#efe9e0"), (0.5, "#7d8783"), (0.56, "#ece5db")])
link(marble, r1.outputs[0], bsdf(marble).inputs["Base Color"])
SHELF = -MH / 2 - RIM - 0.75
box("shelf", (60, 5.0, 0.5), (0, -1.9, SHELF - 0.25), marble, 0.08)
box("front", (60, 4.4, 8), (0, -1.6, SHELF - 4.6), mat("wood", "#2a1410", rough=0.3, coat=0.5), 0.02)

# things on the shelf
chrome = mat("chrome", "#e6e6e6", rough=0.08, metal=1)
amber = mat("amber", "#c4560f", rough=0.03, trans=0.95, ior=1.5)
green = mat("greenglass", "#1e7a4f", rough=0.03, trans=0.95, ior=1.5)
cream = mat("cream", "#f0dcc4", rough=0.35, coat=0.3, sub=0.1)
rosy = mat("rosy", "#c92a4e", rough=0.25, coat=0.7)
black = mat("black", "#0c0b0b", rough=0.3, coat=0.6)
bristle = mat("bristle", "#3a2013", rough=0.8)


def bottle(x, y, m, h=2.0, r=0.42, cap=brass):
    lathe("bottle", [(0, 0), (r * 0.94, 0), (r, 0.06), (r, h * 0.62), (r * 0.86, h * 0.72), (r * 0.36, h * 0.8), (r * 0.33, h * 0.9), (0, h * 0.9)], m).location = (x, y, SHELF)
    cyl("cap", r * 0.42, h * 0.2, (x, y, SHELF + h * 0.98), cap, bevel=0.02)


def brush(x, y, lean, turn, m, length=2.6):
    """A round salon brush standing in a jar."""
    o = lathe("handle", [(0, 0), (0.1, 0.02), (0.13, 0.4), (0.09, 1.0), (0.11, 1.35), (0, 1.36)], m)
    b = lathe("brush", [(0, 1.3), (0.24, 1.32), (0.3, 1.5), (0.3, length - 0.15), (0.2, length), (0, length)], bristle)
    noise_bump(bristle, 60, 1.0, dist=0.06)
    for q in (o, b):
        q.location = (x, y, SHELF + 0.15)
        q.rotation_euler = (lean, 0, turn)


side = MW / 2 + RIM
if tall:
    spots = dict(bot=[(-side + 0.3, -1.6, amber, 1.9), (-side + 1.25, -2.2, cream, 1.3)], jar=side - 1.2, phone=0.0)
else:
    spots = dict(bot=[(-side - 1.0, -1.2, amber, 2.6), (-side + 0.25, -1.9, green, 1.9), (-side - 2.2, -1.9, cream, 1.5), (side + 3.0, -1.2, rosy, 2.3), (side + 4.1, -1.8, amber, 1.7)], jar=side + 0.9, phone=-side + 2.9)
for x, y, m, h in spots["bot"]:
    bottle(x, y, m, h, 0.36 + h * 0.06)
jx = spots["jar"]
lathe("jar", [(0, 0.05), (0.62, 0.05), (0.66, 0.1), (0.66, 1.5), (0.6, 1.5), (0.6, 0.14), (0, 0.14)], chrome).location = (jx, -1.7, SHELF)
brush(jx - 0.2, -1.7, 0.16, 1.2, black)
brush(jx + 0.22, -1.6, 0.2, -1.4, rosy, 2.9)
brush(jx, -1.9, 0.12, 2.9, cream, 2.4)


# scissors, lying flat
def scissors(x, y, turn):
    parts = []
    for f in (-1, 1):
        a = f * 0.16
        v = [(0.0, -0.09 * f, 0), (2.3, 0.0, 0), (0.0, 0.1 * f, 0), (-1.1, 0.16 * f, 0), (-1.1, 0.02 * f, 0)]
        b = mesh("blade", [(p[0], p[1], 0) for p in v] + [(p[0], p[1], 0.06) for p in v], [(4, 3, 2, 1, 0), (5, 6, 7, 8, 9)] + [(i, (i + 1) % 5, (i + 1) % 5 + 5, i + 5) for i in range(5)], chrome, smooth=False)
        r = torus("ring", 0.3, 0.055, (0, 0, 0), chrome)
        for q in (b, r):
            q.location = (x, y, SHELF + 0.03 + (f + 1) * 0.03)
            q.rotation_euler = (0, 0, turn + a)
        off = Vector((-1.38, 0.12 * f, 0))
        off.rotate(b.rotation_euler)
        r.location = Vector(r.location) + off + Vector((0, 0, 0.04))
        parts += [b, r]
    cyl("screw", 0.07, 0.16, (x, y, SHELF + 0.08), brass, bevel=0.01)


scissors((side - 1.6) if not tall else 0.9, -3.3, 0.35)


# a red telephone with its receiver, since the salon answers by voice
def phone(x, y, k=1.0):
    red = mat("red", "#a30f1d", rough=0.16, coat=1.0)
    body = lathe("body", [(0, 0), (0.98, 0), (1.02, 0.08), (0.98, 0.18), (0.62, 0.72), (0.52, 0.9), (0, 0.92)], red, 4)
    body.rotation_euler = (0, 0, math.pi / 4)
    body.scale = (1.15 * k, 0.95 * k, k)
    body.location = (x, y, SHELF)
    sub = body.modifiers.new("b", "BEVEL")
    sub.width, sub.segments, sub.limit_method = 0.12, 6, "NONE"
    dial = cyl("dial", 0.44 * k, 0.08 * k, (x, y - 0.56 * k, SHELF + 0.5 * k), brass, (math.radians(58), 0, 0), 0.02)
    cyl("mid", 0.2 * k, 0.1 * k, (x, y - 0.58 * k, SHELF + 0.51 * k), cream, (math.radians(58), 0, 0), 0.02)
    ax = Vector((0, -math.sin(math.radians(58)), math.cos(math.radians(58))))
    up = Vector((0, math.cos(math.radians(58)), math.sin(math.radians(58))))
    for i in range(10):
        a = math.radians(-40 + i * 28)
        p = Vector((x, y - 0.56 * k, SHELF + 0.5 * k)) + (Vector((1, 0, 0)) * math.cos(a) + up * math.sin(a)) * 0.32 * k + ax * 0.045 * k
        cyl("hole", 0.055 * k, 0.02 * k, p, black, (math.radians(58), 0, 0))
    top = SHELF + 1.12 * k
    n, m2 = 60, 24
    vs, fs = [], []
    for i in range(n + 1):
        t = i / n * 2 - 1
        px = t * 1.22 * k
        pz = top + (0.16 - 0.16 * t * t) * k
        r = (0.13 + 0.05 * abs(t)) * k
        for j in range(m2):
            b = j / m2 * 2 * math.pi
            vs.append((x + px, y + math.cos(b) * r, pz + math.sin(b) * r))
    for i in range(n):
        for j in range(m2):
            fs.append((i * m2 + j, i * m2 + (j + 1) % m2, (i + 1) * m2 + (j + 1) % m2, (i + 1) * m2 + j))
    mesh("grip", vs, fs, red)
    for sd in (-1, 1):
        lathe("cup", [(0, 0.12), (0.24, 0.1), (0.34, -0.1), (0.36, -0.3), (0.3, -0.36), (0, -0.36)], red).location = (x + sd * 1.18 * k, y, top - 0.02 * k)
        cyl("fork", 0.06 * k, 0.4 * k, (x + sd * 0.45 * k, y, SHELF + 0.95 * k), brass, bevel=0.01)


phone(spots["phone"], -2.5 if not tall else -3.0, 1.0 if not tall else 0.95)

# what the mirror sees: a dim room with a few soft shapes far behind the camera
room = mat("room", "#5a3a2c", rough=0.9)
box("back", (120, 0.5, 60), (0, -46, 8), room, 0)
import random
random.seed(3)
for i in range(46):  # small warm lamps far behind, out of focus
    e = mat("glow", "#000", emit=random.choice(["#ff9a4a", "#ffc27a", "#ff7a5a", "#ffd9a8"]), power=0)
    e["room"] = random.uniform(1.2, 5.0)
    ball("lamp", random.uniform(0.25, 0.6), (random.uniform(-26, 26), random.uniform(-42, -34), random.uniform(-3, 17)), e, 16)

# lights of the room itself: blue evening from a window on the left, and a little fill
window = area((-22, -16, 13), (0, 0, -1), 9, 5200, "#7fa6e8", 14)
fill = area((10, -22, 16), (0, 0, 0), 14, 2600, "#ffcf9e")

cam_at = (0, -30, 0.35) if not tall else (0, -34, -0.6)
c = camera(cam_at, (0, 0, -0.55 if not tall else -0.9), 51 if not tall else 76, fstop=0.07, focus=30.0 if not tall else 34.0)
c.visible_glossy = False

corners = project([(-MW / 2, -0.13, MH / 2), (MW / 2, -0.13, -MH / 2)])
print("MIRROR", [round(v, 4) for p in corners for v in p[:2]], flush=True)


def only(name):
    """Turns on one group of lights."""
    is_room = name in ("room", "all")
    window.hide_render = fill.hide_render = not is_room
    for m in bpy.data.materials:
        if "room" in m:
            bsdf(m).inputs["Emission Strength"].default_value = m["room"] if is_room else 0
    for row, ms in enumerate(bulbs):
        for g in ms:
            bsdf(g).inputs["Emission Strength"].default_value = 26.0 if name in ("all", f"b{row}") else 0


tag = "salon-tall" if tall else "salon"
if ARGS.get("all"):
    only("all")
    render(f"{tag}-all.png")
for name in ARGS.get("layers", "").split(","):
    if not name:
        continue
    only(name)
    s.view_settings.view_transform = "Raw"
    s.view_settings.look = "None"
    s.render.image_settings.file_format = "OPEN_EXR"
    s.render.image_settings.color_depth = "16"
    render(f"{tag}-{name}.exr")
