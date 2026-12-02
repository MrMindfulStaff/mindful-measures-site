"""Animated Mindful Measures M mark for Reginald's email signature (2 Dec 2026).

Geometry is the official mm-font.svg (viewBox 1269.33 x 938.23), all straight lines, drawn with PIL:
the teal M outline draws itself, the three ribbons rise left to right like a chart line, the end dots land,
it holds, fades, and loops. Output: a white-background GIF, supersampled for clean edges.
"""
import math
import sys
from PIL import Image, ImageDraw

OUT = sys.argv[1]
SIZE = int(sys.argv[2]) if len(sys.argv) > 2 else 200  # output pixels (square)
SS = 4  # supersampling
FPS = 25

TEAL, MAGENTA, VIOLET = (16, 175, 152), (224, 0, 242), (108, 48, 252)
W = 24  # stroke width in SVG units

# Crop to the mark with a margin, keep it square.
X0, Y0, X1, Y1 = 170, 20, 1120, 890
side = max(X1 - X0, Y1 - Y0)
cx, cy = (X0 + X1) / 2, (Y0 + Y1) / 2
X0, Y0 = cx - side / 2, cy - side / 2
scale = SIZE * SS / side

def P(x, y):
    return ((x - X0) * scale, (y - Y0) * scale)

teal_a = [(381.45, 306.69), (381.45, 837.35), (243.42, 837.35), (243.42, 153.2), (381.45, 306.69)]
teal_b = [(1035.89, 203.55), (802.71, 204.55), (565.89, 492.78), (431.42, 346.68)][::-1]  # draw left to right
teal_c = [(678.92, 837.35), (821.71, 837.35), (821.71, 413.1), (678.92, 580.23), (678.92, 837.35)]
magenta = [(251.83, 76.46), (632.94, 486.78), (910.73, 149.38), (1041.63, 150.6)]
violet = [(431.42, 420.21), (595.54, 598.27), (879.64, 259.52), (1035.89, 259.52)]
dots = [((1050.55, 150.77), MAGENTA), ((1051.04, 203.55), TEAL), ((1051.04, 257.52), VIOLET)]

def length(pts):
    return sum(math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1))

def partial(pts, t):
    """The first fraction t (0..1) of a polyline."""
    if t <= 0:
        return []
    if t >= 1:
        return pts
    goal, out = length(pts) * t, [pts[0]]
    for a, b in zip(pts, pts[1:]):
        d = math.dist(a, b)
        if goal <= d:
            f = goal / d if d else 0
            out.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f))
            return out
        out.append(b)
        goal -= d
    return out

def stroke(draw, pts, color):
    if len(pts) < 2:
        return
    w = round(W * scale)
    q = [P(*p) for p in pts]
    draw.line(q, fill=color, width=w, joint="curve")
    r = w / 2
    for x, y in (q[0], q[-1]):  # round caps
        draw.ellipse((x - r, y - r, x + r, y + r), fill=color)

def ease(t):
    t = max(0.0, min(1.0, t))
    return 1 - (1 - t) ** 3

def window(t, start, end):
    return ease((t - start) / (end - start))

# Timeline in seconds.
TOTAL, FADE = 5.6, 0.35
frames = []
n = round(TOTAL * FPS)
for i in range(n):
    t = i / FPS
    img = Image.new("RGB", (SIZE * SS, SIZE * SS), (255, 255, 255))
    d = ImageDraw.Draw(img)
    stroke(d, partial(teal_a, window(t, 0.00, 0.55)), TEAL)
    stroke(d, partial(teal_c, window(t, 0.15, 0.70)), TEAL)
    stroke(d, partial(magenta, window(t, 0.45, 1.25)), MAGENTA)
    stroke(d, partial(teal_b, window(t, 0.60, 1.40)), TEAL)
    stroke(d, partial(violet, window(t, 0.75, 1.55)), VIOLET)
    for k, ((x, y), color) in enumerate(dots):
        s = window(t, 1.20 + k * 0.08, 1.45 + k * 0.08)
        if s > 0:
            r = 19.12 * scale * (s + 0.35 * math.sin(math.pi * s))  # a small overshoot as it lands
            px, py = P(x, y)
            d.ellipse((px - r, py - r, px + r, py + r), fill=color)
    small = img.resize((SIZE, SIZE), Image.LANCZOS)
    fade_t = (t - (TOTAL - FADE)) / FADE
    if fade_t > 0:
        small = Image.blend(small, Image.new("RGB", small.size, (255, 255, 255)), min(1.0, fade_t))
    frames.append(small)

# One shared palette keeps the colours steady and the file small.
ref = frames[int(2.5 * FPS)].copy(); ref.paste((255, 255, 255), (0, 0, 8, 8)); pal = ref.quantize(colors=96, method=Image.Quantize.MAXCOVERAGE)
q = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in frames]
durations = [round(1000 / FPS)] * n
hold = int(1.6 * FPS)  # collapse the long still hold into one frame
q2 = q[:hold] + [q[hold]] + q[int((TOTAL - FADE) * FPS):]
d2 = durations[:hold] + [round((TOTAL - FADE - hold / FPS) * 1000)] + durations[int((TOTAL - FADE) * FPS):]
q2[0].save(OUT, save_all=True, append_images=q2[1:], duration=d2, loop=0, optimize=True, disposal=1)
print(OUT, len(q2), "frames")
