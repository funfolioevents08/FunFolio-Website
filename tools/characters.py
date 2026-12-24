"""characters.py – first-draft hero walkers (original Funfolio artwork).

Run:  python tools/characters.py
Writes: assets/characters/<name>.svg (one file per character, named layer groups)
        character-sheet.html          (temporary review page)

Every character faces right (they walk left → right). Each viewBox ends exactly at the
feet, so all walkers share one ground line when bottom-aligned (preserveAspectRatio xMidYMax). Layers are <g data-part="…">
with a data-pivot ("x y" in viewBox units) that the walk cycle rotates around.
"""
import json
import math
import os

from brush import INK, brush, dot, fill, group, heart

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

PAPER = '#FFFFFF'
LIME = '#C1FF72'
YELLOW = '#FFD84D'   # warm marker yellow
CORAL = '#FF6B5B'
PINK = '#FF8FC7'
PURPLE = '#5813F8'
TINT = '#EDE6FF'
SKIN_DEEP = '#8A5A3C'
SKIN_WARM = '#E2A77E'


def circ(cx, cy, rx, ry=None, n=12, start=0):
    ry = ry or rx
    return [(cx + rx * math.cos(start + i * 2 * math.pi / n), cy + ry * math.sin(start + i * 2 * math.pi / n)) for i in range(n)]


def board(corners, inset=0.07):
    """Card outline: extra points near each corner keep corners tight after smoothing."""
    out = []
    n = len(corners)
    for i in range(n):
        a, b = corners[i], corners[(i + 1) % n]
        out.append(a)
        out.append((a[0] + (b[0] - a[0]) * inset, a[1] + (b[1] - a[1]) * inset))
        out.append((a[0] + (b[0] - a[0]) * 0.5 + (1.5 if i % 2 else -1.5), a[1] + (b[1] - a[1]) * 0.5 + (1.5 if i % 2 else -1.5)))
        out.append((a[0] + (b[0] - a[0]) * (1 - inset), a[1] + (b[1] - a[1]) * (1 - inset)))
    return out


def outlined(pts, color, w=6, dx=5, dy=4, seed=0):
    """Flat colour (offset, marker style) + brush outline on top."""
    return fill(pts, color, dx, dy) + brush(pts, w=w, closed=True, seed=seed)


def solid(pts, color, w=6, seed=0):
    """Opaque shape (no offset) – used where the shape must hide what's behind it."""
    return fill(pts, color, 0, 0) + brush(pts, w=w, closed=True, seed=seed)


def shoe(x, y, seed=0):
    s = [(x - 4, y), (x + 28, y - 2), (x + 50, y + 12), (x + 47, y + 27), (x - 6, y + 27)]
    return fill(s, INK, 0, 0) + brush(s, w=4, closed=True, seed=seed)


def hand(x, y, skin, s=1.0, seed=0):
    h = circ(x, y, 12 * s, 11 * s, n=8)
    return fill(h, skin, 0, 0) + brush(h, w=4.5, closed=True, seed=seed) + brush([(x - 4 * s, y - 2 * s), (x + 5 * s, y - 5 * s)], w=3)


def motion_marks(x, y, seed=0):
    return ''.join(brush([(x - i * 6, y + i * 24), (x - 34 - i * 6, y + i * 24 + 2)], w=4.5, seed=seed + i) for i in range(3))


# ---------------------------------------------------------------------------
# 1 · The Caricaturist – beret, huge round glasses, giant grin, lime apron.
# ---------------------------------------------------------------------------
def caricaturist():
    sk = SKIN_DEEP
    H = [(100, 92), (140, 62), (190, 56), (236, 72), (262, 112), (266, 162), (250, 206), (214, 238), (168, 248), (126, 236), (98, 206), (88, 160)]
    mouth = [(138, 200), (170, 208), (206, 206), (238, 194), (232, 214), (206, 234), (172, 238), (148, 226)]
    head = ''.join([
        fill([(84, 100), (64, 140), (68, 192), (92, 216), (112, 200), (104, 150), (118, 108)], INK, 0, 0),   # curls at the back
        brush([(70, 196), (60, 206), (66, 218), (80, 214)], w=5, seed=3),
        brush([(62, 160), (52, 170), (58, 182)], w=5, seed=4),
        fill(H, sk, 5, 4),
        dot(122, 196, 11, PINK, rx=16), dot(254, 186, 8, PINK, rx=10),
        brush(H, w=7, closed=True, seed=1),
        brush([(100, 150), (84, 146), (80, 166), (92, 184), (102, 180)], w=5, seed=2),               # ear
        outlined([(76, 96), (98, 56), (150, 34), (214, 30), (262, 46), (280, 70), (254, 88), (200, 84), (140, 90), (96, 102)], PURPLE, w=6, dx=4, dy=3, seed=5),
        brush([(186, 32), (190, 16), (199, 11)], w=6, seed=6),                                       # beret stalk
        brush(circ(156, 146, 31, n=10), w=5.5, closed=True, seed=7),                                 # glasses
        brush(circ(228, 142, 27, n=10), w=5, closed=True, seed=8),
        brush([(187, 147), (194, 140), (201, 143)], w=4),
        brush([(126, 142), (104, 140)], w=4),
        dot(161, 150, 9, INK, rx=7), dot(231, 146, 8, INK, rx=6),
        dot(164, 145, 2.4, PAPER), dot(233, 141, 2.2, PAPER),
        brush([(126, 106), (150, 96), (178, 101)], w=9, seed=9),                                     # eyebrows, way up
        brush([(206, 101), (228, 93), (250, 102)], w=8, seed=10),
        brush([(196, 158), (216, 182), (207, 195), (193, 192)], w=6, seed=11),                       # big nose
        fill(mouth, INK, 0, 0),
        fill([(146, 203), (206, 209), (234, 198), (231, 207), (206, 217), (150, 213)], PAPER, 0, 0), # teeth
        fill([(168, 228), (194, 222), (206, 229), (184, 237)], CORAL, 0, 0),                         # tongue
        brush(mouth, w=6, closed=True, seed=12),
    ])
    torso = ''.join([
        solid([(156, 240), (190, 240), (192, 272), (158, 272)], sk, w=4),
        solid([(128, 268), (214, 266), (236, 300), (240, 410), (112, 412), (108, 300)], PAPER, w=6, seed=13),
        outlined([(124, 292), (212, 292), (222, 412), (118, 414)], LIME, w=5, dx=6, dy=5, seed=14),  # apron
        brush([(138, 292), (150, 268)], w=4), brush([(200, 292), (188, 268)], w=4),
        brush([(150, 354), (158, 318)], w=10, color=YELLOW, taper=(0, 0), wmin=1, shade=0),          # pencil in pocket
        brush([(150, 354), (158, 318)], w=3.5),
        brush([(156, 320), (160, 306)], w=5, seed=15),
        brush([(132, 350), (168, 350), (168, 382), (132, 382)], w=4.5, closed=True, seed=16),        # pocket
    ])
    leg_back = solid([(178, 402), (214, 402), (212, 540), (186, 540)], TINT, w=6, seed=17) + shoe(184, 538, 18)
    leg_front = solid([(132, 402), (170, 402), (166, 540), (138, 540)], PAPER, w=6, seed=19) + shoe(136, 538, 20)
    arm_back = solid([(212, 276), (240, 284), (264, 306), (252, 322), (226, 306), (206, 298)], PAPER, w=5, seed=21)
    card_pts = board([(176, 262), (334, 256), (338, 416), (180, 420)])
    card = ''.join([
        fill(card_pts, CORAL, 9, 8),
        solid(card_pts, PAPER, w=7, seed=22),
        # the tiny caricature on the card: huge head, tiny body, huge smile
        fill(circ(258, 314, 34, 31, n=10), PINK, 4, 3),
        brush(circ(258, 314, 34, 31, n=10), w=5, closed=True, seed=23),
        dot(247, 306, 4.5), dot(270, 305, 4.5),
        brush([(240, 322), (258, 336), (278, 321)], w=5.5, seed=24),
        brush([(258, 346), (258, 372)], w=4.5), brush([(258, 372), (248, 388)], w=4), brush([(258, 372), (268, 388)], w=4),
        brush([(258, 352), (244, 344)], w=4), brush([(258, 352), (272, 342)], w=4),
        '<text x="257" y="408" text-anchor="middle" font-family="Anton, Impact, sans-serif" font-size="15" fill="#2E2E2E" transform="rotate(-1.5 257 408)">YOU, BUT FUNNIER</text>',
        fill(circ(326, 262, 11, 10, n=8), sk, 0, 0), brush(circ(326, 262, 11, 10, n=8), w=4.5, closed=True),  # back-hand fingers over the edge
    ])
    arm_front = solid([(118, 280), (140, 282), (174, 332), (186, 344), (176, 360), (156, 348), (116, 304)], PAPER, w=6, seed=25) + hand(186, 354, sk, seed=26)
    extras = heart(302, 232, 1.2, CORAL, -12) + heart(326, 206, 0.8, PINK, 10) + motion_marks(96, 470, 27)
    parts = [
        group('marks', extras),
        group('leg-back', leg_back, (196, 405)),
        group('leg-front', leg_front, (151, 405)),
        group('torso', torso, (175, 340)),
        group('head', head, (172, 250)),
        group('arm-back', arm_back, (214, 282)),
        group('card', group('card-inner', card, (256, 340)), (256, 340), cls='js-hover'),
        group('arm-front', arm_front, (128, 286)),
    ]
    return 'caricaturist', '0 0 350 571', parts, 'The Caricaturist'


# ---------------------------------------------------------------------------
# 2 · The Calligrapher – side-swept hair, purple pen behind the ear, coral scarf, pink sleeves.
# ---------------------------------------------------------------------------
def calligrapher():
    sk = SKIN_WARM
    script = json.load(open(os.path.join(ROOT, 'tools', 'script-lettering.json'), encoding='utf-8'))
    H = [(116, 100), (160, 78), (212, 82), (248, 112), (256, 160), (244, 208), (210, 242), (170, 250), (136, 234), (116, 196), (110, 150)]
    mouth = [(178, 204), (208, 205), (232, 196), (225, 218), (202, 230), (184, 224)]
    head = ''.join([
        fill([(96, 96), (130, 52), (190, 40), (244, 58), (262, 96), (250, 110), (206, 86), (150, 92), (116, 120), (104, 180), (112, 240), (98, 292), (70, 272), (62, 200), (72, 140)], INK, 0, 0),
        fill(H, sk, 5, 4),
        dot(150, 198, 10, PINK, rx=14), dot(244, 186, 8, PINK, rx=10),
        brush(H, w=7, closed=True, seed=31),
        fill([(128, 98), (176, 72), (232, 82), (258, 112), (228, 104), (200, 120), (184, 102), (150, 120)], INK, 0, 0),  # fringe
        brush([(104, 178), (150, 122)], w=11, color=PURPLE, taper=(0.05, 0.05), wmin=0.8, shade=0),  # pen behind ear
        brush([(150, 122), (160, 110)], w=6),
        brush([(104, 178), (150, 122)], w=3, seed=32),
        brush([(158, 154), (171, 144), (185, 153)], w=6, seed=33),                                     # happy closed eyes
        brush([(212, 150), (225, 140), (239, 149)], w=6, seed=34),
        brush([(185, 153), (192, 150)], w=3), brush([(239, 149), (246, 146)], w=3),                    # lashes
        brush([(154, 128), (172, 118), (190, 125)], w=5, seed=35),
        brush([(210, 121), (228, 113), (246, 122)], w=5, seed=36),
        brush([(204, 160), (213, 184), (202, 189)], w=5, seed=37),
        fill(mouth, INK, 0, 0),
        fill([(184, 207), (208, 208), (230, 199), (227, 206), (206, 215), (187, 213)], PAPER, 0, 0),
        brush(mouth, w=5.5, closed=True, seed=38),
        dot(126, 224, 6, LIME), brush(circ(126, 224, 6, n=8), w=3, closed=True),                        # earring peeking out
    ])
    scarf = outlined([(132, 262), (214, 260), (216, 282), (170, 292), (128, 284), (92, 302), (44, 336), (22, 326), (58, 294), (100, 272)], CORAL, w=5.5, dx=5, dy=4, seed=39)
    torso = ''.join([
        solid([(158, 240), (192, 240), (194, 268), (160, 268)], sk, w=4),
        outlined([(130, 266), (212, 264), (234, 300), (242, 432), (104, 434), (110, 300)], PINK, w=6, dx=6, dy=5, seed=40),
        brush([(170, 300), (172, 420)], w=3.5, seed=41),                                                 # kurta placket
        dot(176, 318, 3), dot(177, 340, 3), dot(178, 362, 3),
    ])
    leg_back = solid([(180, 428), (216, 428), (220, 545), (184, 545)], TINT, w=6, seed=42) + shoe(184, 543, 43)
    leg_front = solid([(128, 428), (170, 428), (168, 545), (130, 545)], PAPER, w=6, seed=44) + shoe(132, 543, 45)
    arm_back = solid([(210, 282), (238, 290), (262, 314), (248, 328), (222, 312), (204, 302)], PINK, w=5, seed=46)
    card_pts = board([(170, 272), (338, 278), (334, 432), (166, 428)])
    s1 = 0.4
    card = ''.join([
        fill(card_pts, LIME, 9, 8),
        solid(card_pts, PAPER, w=7, seed=47),
        # "Funfolio Events" in script, centred on the sheet (card centre x ≈ 252)
        f'<path d="{script["Funfolio"]["d"]}" fill="{INK}" transform="translate(192 344) rotate(2) scale({s1})"/>',
        f'<path d="{script["Events"]["d"]}" fill="{INK}" transform="translate(208 390) rotate(2) scale({s1})"/>',
        brush([(194, 408), (230, 414), (266, 410), (300, 402), (318, 390)], w=4.5, color=PURPLE, seed=48),
        heart(196, 302, 0.75, CORAL, -14),
        fill(circ(330, 282, 11, 10, n=8), sk, 0, 0), brush(circ(330, 282, 11, 10, n=8), w=4.5, closed=True),
    ])
    arm_front = outlined([(116, 284), (142, 288), (172, 330), (186, 348), (172, 366), (146, 352), (106, 314)], PINK, w=6, dx=4, dy=3, seed=49) + hand(182, 358, sk, seed=50)
    extras = motion_marks(92, 480, 51) + heart(62, 250, 0.9, PINK, -10)
    parts = [
        group('marks', extras),
        group('scarf', scarf, (130, 276)),
        group('leg-back', leg_back, (198, 430)),
        group('leg-front', leg_front, (149, 430)),
        group('torso', torso, (175, 350)),
        group('head', head, (176, 250)),
        group('arm-back', arm_back, (212, 288)),
        group('card', group('card-inner', card, (252, 352)), (252, 352), cls='js-hover'),
        group('arm-front', arm_front, (126, 290)),
    ]
    return 'calligrapher', '0 0 350 571', parts, 'The Calligrapher'


# ---------------------------------------------------------------------------
# Cats share a body plan: 4 stubby legs, round head, separate tail.
# ---------------------------------------------------------------------------
def cat_leg(x, y0, y1, color, seed):
    leg = [(x - 10, y0), (x + 10, y0), (x + 11, y1 - 6), (x + 8, y1), (x - 10, y1), (x - 11, y1 - 6)]
    return solid(leg, color, w=5, seed=seed) + brush([(x - 2, y1 - 1), (x - 1, y1 - 7)], w=2.5)


def cat_head(cx, cy, sleepy=False, seed=0):
    ears = [[(cx - 40, cy - 22), (cx - 34, cy - 64), (cx - 8, cy - 38)], [(cx + 10, cy - 40), (cx + 34, cy - 70), (cx + 44, cy - 20)]]
    if sleepy:  # droopy ears
        ears = [[(cx - 42, cy - 18), (cx - 50, cy - 52), (cx - 12, cy - 38)], [(cx + 12, cy - 40), (cx + 50, cy - 56), (cx + 44, cy - 16)]]
    H = circ(cx, cy, 50, 43, n=12)
    out = []
    for i, e in enumerate(ears):
        inner = [(e[0][0] * 0.6 + e[1][0] * 0.4 + 2, e[0][1] * 0.6 + e[1][1] * 0.4 + 6), e[1], (e[2][0] * 0.6 + e[1][0] * 0.4, e[2][1] * 0.6 + e[1][1] * 0.4 + 6)]
        out.append(solid(e, PAPER if not sleepy else TINT, w=6, seed=seed + i))
        out.append(fill(inner, PINK, 1, 3))
    out.append(fill(H, PAPER if not sleepy else TINT, 0, 0))
    out.append(dot(cx - 26, cy + 14, 8, PINK, rx=11))
    out.append(dot(cx + 30, cy + 12, 7, PINK, rx=9))
    out.append(brush(H, w=7, closed=True, seed=seed + 3))
    if sleepy:
        out += [brush([(cx - 30, cy - 2), (cx - 18, cy + 3), (cx - 6, cy - 1)], w=5.5, seed=seed + 4),
                brush([(cx + 8, cy - 3), (cx + 20, cy + 2), (cx + 32, cy - 2)], w=5.5, seed=seed + 5),
                brush([(cx - 26, cy + 2), (cx - 28, cy + 8)], w=2.5), brush([(cx + 12, cy + 2), (cx + 10, cy + 8)], w=2.5)]
    else:
        out += [brush([(cx - 30, cy + 2), (cx - 20, cy - 8), (cx - 10, cy + 2)], w=5.5, seed=seed + 4),
                brush([(cx + 8, cy + 0), (cx + 18, cy - 10), (cx + 28, cy + 0)], w=5.5, seed=seed + 5)]
    nose = [(cx - 6, cy + 12), (cx + 6, cy + 12), (cx, cy + 19)]
    out += [fill(nose, PINK, 0, 0), brush(nose, w=3, closed=True),
            brush([(cx - 10, cy + 25), (cx - 5, cy + 30), (cx, cy + 24), (cx + 5, cy + 30), (cx + 10, cy + 25)], w=3.5, seed=seed + 6)]
    for sgn in (-1, 1):  # whiskers
        out.append(brush([(cx + sgn * 34, cy + 16), (cx + sgn * 62, cy + 10)], w=2.6, seed=seed + 7))
        out.append(brush([(cx + sgn * 34, cy + 24), (cx + sgn * 60, cy + 28)], w=2.6, seed=seed + 8))
    return ''.join(out)


def tube(pts, w_out, w_in, color, seed=0):
    """Thick outlined tube (tails): ink brush with a colour core."""
    return brush(pts, w=w_out, seed=seed, taper=(0.04, 0.3), wmin=0.45) + brush(pts, w=w_in, color=color, taper=(0.06, 0.4), wmin=0.3, shade=0)


# ---------------------------------------------------------------------------
# 3 · Cat A – trots in front, tail up, holding a tiny paintbrush in its tail curl.
# ---------------------------------------------------------------------------
def cat_brush():
    body = [(70, 100), (110, 84), (170, 82), (214, 100), (222, 130), (206, 156), (150, 162), (92, 156), (62, 132)]
    torso = ''.join([
        fill(body, PAPER, 0, 0),
        fill([(98, 92), (140, 88), (152, 110), (124, 124), (94, 112)], CORAL, 3, 3),
        fill([(70, 112), (84, 104), (92, 128), (74, 136)], CORAL, 2, 2),
        brush(body, w=7, closed=True, seed=61),
    ])
    tail = tube([(70, 112), (46, 98), (32, 62), (42, 30), (62, 22)], 15, 7, PAPER, 62)
    paintbrush = ''.join([
        brush([(58, 26), (92, 6)], w=10, taper=(0, 0), wmin=1, shade=0),
        brush([(58, 26), (92, 6)], w=5, color=YELLOW, taper=(0, 0), wmin=1, shade=0),
        fill([(90, 2), (104, -6), (112, -2), (100, 10)], PURPLE, 0, 0),
        brush([(90, 2), (104, -6), (112, -2), (100, 10)], w=3, closed=True),
        dot(114, 14, 4, PURPLE), dot(120, 28, 2.6, PURPLE),
    ])
    parts = [
        group('marks', motion_marks(40, 150, 63)),
        group('tail', tail + paintbrush, (68, 112)),
        group('leg-back-far', cat_leg(82, 140, 194, TINT, 64), (82, 140)),
        group('leg-front-far', cat_leg(178, 140, 194, TINT, 65), (178, 140)),
        group('torso', torso, (140, 120)),
        group('leg-back', cat_leg(102, 146, 196, PAPER, 66), (102, 146)),
        group('leg-front', cat_leg(198, 146, 196, PAPER, 67), (198, 146)),
        group('head', cat_head(236, 88, False, 70), (214, 112), cls='js-hover'),
    ]
    return 'cat-brush', '0 -20 300 217', parts, 'Cat A · Tiny Brush'


# ---------------------------------------------------------------------------
# 4 · Cat B – sleepy, trailing behind, leaves a glitter dot trail.
# ---------------------------------------------------------------------------
def sparkle(x, y, s, color):
    p = [(x, y - 9 * s), (x + 2.4 * s, y - 2.4 * s), (x + 9 * s, y), (x + 2.4 * s, y + 2.4 * s), (x, y + 9 * s), (x - 2.4 * s, y + 2.4 * s), (x - 9 * s, y), (x - 2.4 * s, y - 2.4 * s)]
    return fill(p, color, 0, 0) + brush(p, w=2.2, closed=True)


def cat_sleepy():
    body = [(72, 108), (112, 92), (172, 90), (212, 106), (220, 136), (204, 160), (150, 166), (94, 160), (64, 138)]
    torso = ''.join([
        fill(body, TINT, 4, 3),
        brush(body, w=7, closed=True, seed=81),
        brush([(118, 96), (124, 112)], w=4.5), brush([(140, 92), (144, 110)], w=4.5), brush([(162, 92), (164, 110)], w=4.5),  # tabby stripes
    ])
    tail = tube([(68, 126), (40, 140), (14, 138), (0, 126)], 15, 7, TINT, 82)
    trail = ''.join([
        sparkle(-12, 160, 1.1, LIME), dot(-30, 140, 4, PINK), dot(-44, 172, 3.2, PURPLE),
        sparkle(-52, 128, 0.8, PINK), dot(-20, 186, 3, LIME), dot(-62, 156, 2.6, CORAL), sparkle(-34, 196, 0.7, PURPLE),
        dot(6, 182, 2.6, PURPLE), dot(-4, 116, 2.4, LIME),
    ])
    zzz = brush([(250, 18), (264, 18), (250, 32), (266, 32)], w=4, color=PURPLE, wmin=0.6) + brush([(274, -2), (284, -2), (274, 8), (286, 8)], w=3.2, color=PURPLE, wmin=0.6)
    parts = [
        group('trail', trail),
        group('tail', tail, (68, 126)),
        group('leg-back-far', cat_leg(84, 146, 198, TINT, 84), (84, 146)),
        group('leg-front-far', cat_leg(176, 146, 198, TINT, 85), (176, 146)),
        group('torso', torso, (140, 126)),
        group('leg-back', cat_leg(104, 150, 200, PAPER, 86), (104, 150)),
        group('leg-front', cat_leg(196, 150, 200, PAPER, 87), (196, 150)),
        group('head', cat_head(234, 98, True, 90) + zzz, (212, 120), cls='js-hover'),
    ]
    return 'cat-sleepy', '-75 -20 375 221', parts, 'Cat B · Sleepy Glitter'


# ---------------------------------------------------------------------------
# 5 · Funfolio blob (optional) – the logo with tiny legs and arms.
# ---------------------------------------------------------------------------
def blob():
    leg = lambda x: brush([(x, 178), (x + 2, 214)], w=9, seed=x) + fill(circ(x + 8, 218, 13, 7, n=8), INK, 0, 0)
    arm = lambda pts: brush(pts, w=8, seed=len(pts))
    body = '<use href="#ff-logo" x="10" y="0" width="180" height="180"/>'
    parts = [
        group('leg-back', leg(80), (80, 178)),
        group('leg-front', leg(118), (118, 178)),
        group('arm-back', arm([(26, 104), (8, 84), (2, 62)]), (26, 104)),
        group('torso', body, (100, 90)),
        group('arm-front', arm([(172, 104), (192, 86), (200, 64)]), (172, 104)),
    ]
    return 'blob', '-10 -10 220 235', parts, 'Funfolio Blob (optional)'


CHARACTERS = [calligrapher, cat_sleepy, blob, cat_brush]  # caricaturist removed (client decision)


# ---------------------------------------------------------------------------
# Output
# ---------------------------------------------------------------------------
def logo_defs():
    """Symbols the blob needs (same geometry as index.html's sprite)."""
    import re
    src = open(os.path.join(ROOT, 'assets', 'doodles', 'scallop-lime.svg'), encoding='utf-8').read()
    d = re.search(r' d="([^"]+)"', src).group(1)
    return (f'<path id="ff-shape" d="{d}"/>'
            '<symbol id="ff-face" viewBox="0 0 425 425"><circle cx="132.5" cy="166.95" r="76.2" fill="#C1FF72"/>'
            '<circle cx="290.05" cy="166.95" r="76.2" fill="#C1FF72"/>'
            '<ellipse cx="178.86" cy="150.01" rx="22.4" ry="40.7" transform="rotate(-19 178.86 150.01)" fill="#2E2E2E"/>'
            '<ellipse cx="336.62" cy="150.01" rx="22.4" ry="40.7" transform="rotate(-19 336.62 150.01)" fill="#2E2E2E"/></symbol>'
            '<symbol id="ff-logo" viewBox="0 0 425 425"><use href="#ff-shape" fill="#5813F8"/><use href="#ff-face"/></symbol>')


def svg_doc(name, vb, parts, standalone):
    defs = f'<defs>{logo_defs()}</defs>' if standalone and name == 'blob' else ''
    ns = ' xmlns="http://www.w3.org/2000/svg"' if standalone else ''
    return f'<svg{ns} viewBox="{vb}" preserveAspectRatio="xMidYMax meet" class="walker walker--{name}" data-walker="{name}" aria-hidden="true">{defs}{"".join(parts)}</svg>'


def main():
    out_dir = os.path.join(ROOT, 'assets', 'characters')
    os.makedirs(out_dir, exist_ok=True)
    cards = []
    for make in CHARACTERS:
        name, vb, parts, title = make()
        doc = svg_doc(name, vb, parts, True)
        open(os.path.join(out_dir, f'{name}.svg'), 'w', encoding='utf-8', newline='\n').write(doc + '\n')
        layers = ', '.join(p.split('data-part="')[1].split('"')[0] for p in parts)
        cards.append((name, title, svg_doc(name, vb, parts, False), len(doc.encode()), layers, round(float(vb.split()[3]))))
        print(f'{name:14s} {len(doc.encode()) / 1024:5.1f} KB  layers: {layers}')

    tpl = open(os.path.join(ROOT, 'tools', 'character-sheet.template.html'), encoding='utf-8').read()
    grid = '\n'.join(
        f'<figure class="cs-card"><div class="cs-art">{svg}</div><figcaption><b>{title}</b>'
        f'<small>{kb / 1024:.1f} KB · layers: {layers}</small></figcaption></figure>'
        for name, title, svg, kb, layers, _ in cards)
    by = {c[0]: c[2] for c in cards}
    parade = ''.join(f'<div class="cs-walker cs-walker--{n}">{by[n]}</div>' for n in ['cat-sleepy', 'calligrapher', 'blob', 'cat-brush'])
    html = tpl.replace('__DEFS__', logo_defs()).replace('__GRID__', grid).replace('__PARADE__', parade)
    open(os.path.join(ROOT, 'character-sheet.html'), 'w', encoding='utf-8', newline='\n').write(html)
    print('wrote character-sheet.html')
    # Hero injection retired in Phase 1.6: the hero uses the rigged walkers from tools/rig.py.


if __name__ == '__main__':
    main()
