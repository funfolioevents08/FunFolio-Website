"""brush.py – turn centre-lines into brush-pen shaped SVG fills.

Build-time helper for the hero characters (not shipped to the browser).
A stroke is a list of points; it is smoothed (Catmull-Rom), then given a variable
width: tapered ends, thicker where the line runs horizontally (the "underside"),
thinner on verticals, plus a little wobble so it never looks machine-perfect.
"""
import math

INK = '#2E2E2E'
LIGHT = (0.42, 0.91)  # strokes whose normal points this way (down, a bit right) get thicker


def _cr(pts, per=6, closed=False):
    """Uniform Catmull-Rom sampling → dense polyline."""
    if closed:
        pts = pts + pts[:3]
    out = []
    n = len(pts)
    rng = range(n - 1) if not closed else range(1, n - 2)
    for i in rng:
        p0 = pts[max(i - 1, 0)]
        p1, p2 = pts[i], pts[i + 1]
        p3 = pts[min(i + 2, n - 1)]
        for k in range(per):
            t = k / per
            t2, t3 = t * t, t * t * t
            out.append(tuple(
                0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2
                       + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3) for j in (0, 1)))
    if not closed:
        out.append(tuple(pts[-1]))
    return out


def _smooth_closed(poly, nd=0):
    """Closed polyline → smooth path using quadratic curves through mid points."""
    f = (lambda v: f'{round(v)}') if nd == 0 else (lambda v: f'{v:.{nd}f}'.rstrip('0').rstrip('.'))
    n = len(poly)
    mid = lambda a, b: ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    m0 = mid(poly[-1], poly[0])
    d = [f'M{f(m0[0])} {f(m0[1])}']
    for i in range(n):
        p, m = poly[i], mid(poly[i], poly[(i + 1) % n])
        d.append(f'Q{f(p[0])} {f(p[1])} {f(m[0])} {f(m[1])}')
    return ''.join(d) + 'Z'


def _smoothstep(e0, e1, x):
    if e1 <= e0:
        return 1.0
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def brush(pts, w=7, closed=False, taper=(0.18, 0.22), wmin=0.18, shade=0.9, seed=0, per=2, color=INK, extra=''):
    """Variable-width brush stroke as a filled <path>."""
    if closed:
        # Brush "closed" shapes overlap a little past the start, like a real pen lift.
        pts = list(pts) + [pts[0], ((pts[0][0] * 2 + pts[1][0]) / 3, (pts[0][1] * 2 + pts[1][1]) / 3)]
    c = _cr(list(pts), per=per)
    seg = [math.dist(c[i], c[i + 1]) for i in range(len(c) - 1)]
    L = sum(seg) or 1
    s = [0.0]
    for v in seg:
        s.append(s[-1] + v)
    left, right = [], []
    for i, p in enumerate(c):
        a, b = c[max(i - 1, 0)], c[min(i + 1, len(c) - 1)]
        tx, ty = b[0] - a[0], b[1] - a[1]
        tl = math.hypot(tx, ty) or 1
        tx, ty = tx / tl, ty / tl
        nx, ny = -ty, tx
        t = s[i] / L
        f = wmin + (1 - wmin) * min(_smoothstep(0, taper[0], t), _smoothstep(0, taper[1], 1 - t))
        dotl = nx * LIGHT[0] + ny * LIGHT[1]
        sh = abs(dotl)
        wob = 1 + 0.09 * math.sin(s[i] * 0.06 + seed * 1.7) + 0.05 * math.sin(s[i] * 0.17 + seed)
        half = w / 2 * f * (0.6 + shade * sh) * wob
        # Push the extra weight to the underside.
        sg = 1 if dotl > 0 else -1
        cx, cy = p[0] + nx * sg * 0.3 * half * sh, p[1] + ny * sg * 0.3 * half * sh
        left.append((cx + nx * half, cy + ny * half))
        right.append((cx - nx * half, cy - ny * half))
    poly = left + right[::-1]
    return f'<path d="{_smooth_closed(poly)}" fill="{color}"{extra}/>'


def fill(pts, color, dx=5, dy=4, per=3, extra=''):
    """Loose flat colour shape, offset from the outline like a marker fill."""
    c = _cr([(x + dx, y + dy) for x, y in pts], per=per, closed=True)
    return f'<path d="{_smooth_closed(c)}" fill="{color}"{extra}/>'


def dot(x, y, r, color=INK, rx=None, rot=0):
    rx = rx or r
    tr = f' transform="rotate({rot} {x} {y})"' if rot else ''
    return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{r}" fill="{color}"{tr}/>'


def heart(x, y, s=1.0, color='#FF6B5B', rot=0):
    """Small hand-drawn heart, ink outline + offset fill."""
    p = [(0, 6), (-8, -2), (-9, -9), (-4, -13), (0, -9), (4, -13), (9, -9), (8, -2)]
    P = [(x + px * s, y + py * s) for px, py in p]
    g = fill(P, color, dx=2 * s, dy=1.5 * s) + brush(P, w=3.2 * s, closed=True, seed=x)
    return f'<g transform="rotate({rot} {x} {y})">{g}</g>' if rot else g


def group(name, body, pivot=None, cls=None):
    pv = f' data-pivot="{pivot[0]} {pivot[1]}"' if pivot else ''
    c = f' class="{cls}"' if cls else ''
    return f'<g data-part="{name}"{pv}{c}>{body}</g>'
