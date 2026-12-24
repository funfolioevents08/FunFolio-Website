"""rig.py – jointed, animation-ready hero walkers (original Funfolio artwork).

Run:  python tools/rig.py
Writes: assets/characters/rig/<name>.svg   (standalone, with data-rig JSON)
        walkers-test.html                  (standalone review page, step 1 of Phase 1.6)

Every limb is its own <g data-part="…" data-j="x y"> authored in LOCAL coordinates (pivot at 0,0),
nested like a skeleton (thigh → shin → foot, upper arm → forearm, tail seg → seg → seg).
js/walker-rig.js sets `transform="translate(j) rotate(a)"` on them each frame (two-bone IK for
legs, so planted feet stay locked to the ground). Art style: see plan-addendum-hero-walkers.md.
"""
import json
import math
import os

from brush import INK, brush, dot, fill, heart
from characters import (CORAL, LIME, PAPER, PINK, PURPLE, SKIN_DEEP, SKIN_WARM, TINT, YELLOW, board, circ,
                        hand, motion_marks, outlined, solid, tube)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


# ------------------------------------------------------------------------------------------
# helpers
# ------------------------------------------------------------------------------------------
def P(name, body, j=(0, 0), rest=0.0, attrs=''):
    """A rig part. Content is in local coords; pivot (0,0) sits at j in the parent's space."""
    t = f'translate({j[0]:g} {j[1]:g})' + (f' rotate({rest:.2f})' if rest else '')
    r = f' data-rest="{rest:.2f}"' if rest else ''
    return f'<g data-part="{name}" data-j="{j[0]:g} {j[1]:g}"{r} transform="{t}"{attrs}>{body}</g>'


def shift(body, j):
    """Move absolute-coordinate artwork so that point j becomes the local origin."""
    return f'<g transform="translate({-j[0]:g} {-j[1]:g})">{body}</g>'


def ang(v):
    """SVG rotation (deg) that turns a downward-pointing limb onto vector v."""
    return math.degrees(math.atan2(-v[0], v[1]))


def sub(a, b):
    return (a[0] - b[0], a[1] - b[1])


# ------------------------------------------------------------------------------------------
# people: shared leg + arm builders
# ------------------------------------------------------------------------------------------
T_P, S_P = 92, 90            # thigh / shin length
GROUND_P = 584               # ground line (viewBox 0 0 350 600 → 16 units of room for the shadow)
ANKLE_P = GROUND_P - 24      # ankle height when the shoe sole is flat on the ground
HIP_NEAR, HIP_FAR = 152, 198
HMID, BOB = 178, 3           # mean hip height above ankle line; bob amplitude (knees stay slightly bent)


def person_leg(side, hx, color, seed):
    thigh = [(-18, -8), (0, -13), (18, -8), (16, T_P - 8), (13, T_P + 6), (0, T_P + 14), (-13, T_P + 6), (-16, T_P - 8)]
    shin = [(-15, -6), (0, -12), (15, -6), (12, S_P - 10), (10, S_P), (-10, S_P), (-12, S_P - 10)]
    shoe_pts = [(-14, -10), (8, -13), (26, -7), (44, 4), (49, 16), (45, 24), (-16, 24), (-19, 6)]
    foot = fill(shoe_pts, INK, 0, 0) + brush(shoe_pts, w=4, closed=True, seed=seed + 2) + brush([(-10, 16), (40, 17)], w=2.5, color='#8a8a8a', wmin=0.5) \
        + '<circle data-ankle="1" r="0.6" fill="none"/>'
    shin_g = solid(shin, color, w=6, seed=seed + 1) + P(f'foot-{side}', foot, j=(0, S_P))
    thigh_g = solid(thigh, color, w=6, seed=seed) + P(f'shin-{side}', shin_g, j=(0, T_P))
    return P(f'thigh-{side}', thigh_g, j=(hx, ANKLE_P - HMID))


def free_arm(sleeve, skin, shoulder, rest, seed):
    """Far-side arm that swings opposite to the legs (upper arm + forearm + hand)."""
    U, F = 54, 48
    up = [(-13, -8), (0, -13), (13, -8), (11, U - 4), (0, U + 8), (-11, U - 4)]
    fo = [(-11, -6), (0, -10), (11, -6), (9, F - 6), (0, F + 2), (-9, F - 6)]
    h = circ(0, F + 8, 11, 10, n=8)
    hand_g = fill(h, skin, 0, 0) + brush(h, w=4.5, closed=True, seed=seed + 2) + brush([(-4, F + 6), (5, F + 3)], w=3)
    fore = P('arm-far-fore', solid(fo, sleeve, w=5, seed=seed + 1) + hand_g, j=(0, U), rest=-14)
    return P('arm-far-upper', solid(up, sleeve, w=5, seed=seed) + fore, j=shoulder, rest=rest)


def card_arm(sleeve, skin, S, E, W, card_svg, seed):
    """Near arm that holds the card. The card is a child of the forearm, so the hand never leaves it."""
    U = math.dist(S, E)
    F = math.dist(E, W)
    th_u, th_f = ang(sub(E, S)), ang(sub(W, E))
    up = [(-13, -8), (0, -13), (13, -8), (11, U - 4), (0, U + 8), (-11, U - 4)]
    fo = [(-12, -8), (0, -12), (12, -8), (10, F - 4), (0, F + 6), (-10, F - 4)]
    h = circ(0, F + 4, 12, 11, n=8)
    hand_g = fill(h, skin, 0, 0) + brush(h, w=4.5, closed=True, seed=seed + 3) + brush([(-5, F + 2), (5, F - 1)], w=3)
    # the card is authored in torso coordinates; map it into forearm-local space
    card_local = f'<g transform="rotate({-th_f:.2f}) translate({-E[0]:g} {-E[1]:g})">{card_svg}</g>'
    fore = P('arm-near-fore', card_local + solid(fo, sleeve, w=5, seed=seed + 2) + hand_g, j=(0, U), rest=th_f - th_u)
    return P('arm-near-upper', solid(up, sleeve, w=5, seed=seed) + fore, j=S, rest=th_u)


def shadow(cx, g, rx):
    return P('shadow', f'<ellipse rx="{rx * 1.18:g}" ry="11" fill="{INK}" opacity=".07"/><ellipse rx="{rx:g}" ry="7" fill="{INK}" opacity=".13"/>', j=(cx, g))


# ------------------------------------------------------------------------------------------
# 1 · The Caricaturist
# ------------------------------------------------------------------------------------------
def caricaturist():
    sk = SKIN_DEEP
    H = [(100, 92), (140, 62), (190, 56), (236, 72), (262, 112), (266, 162), (250, 206), (214, 238), (168, 248), (126, 236), (98, 206), (88, 160)]
    mouth = [(138, 200), (170, 208), (206, 206), (238, 194), (232, 214), (206, 234), (172, 238), (148, 226)]
    NECK = (172, 250)

    curls = fill([(84, 100), (64, 140), (68, 192), (92, 216), (112, 200), (104, 150), (118, 108)], INK, 0, 0) \
        + brush([(70, 196), (60, 206), (66, 218), (80, 214)], w=5, seed=3) + brush([(62, 160), (52, 170), (58, 182)], w=5, seed=4)
    face = ''.join([
        fill(H, sk, 5, 4), dot(122, 196, 11, PINK, rx=16), dot(254, 186, 8, PINK, rx=10),
        brush(H, w=7, closed=True, seed=1),
        brush([(100, 150), (84, 146), (80, 166), (92, 184), (102, 180)], w=5, seed=2),
        outlined([(76, 96), (98, 56), (150, 34), (214, 30), (262, 46), (280, 70), (254, 88), (200, 84), (140, 90), (96, 102)], PURPLE, w=6, dx=4, dy=3, seed=5),
        brush([(186, 32), (190, 16), (199, 11)], w=6, seed=6),
        brush(circ(156, 146, 31, n=10), w=5.5, closed=True, seed=7), brush(circ(228, 142, 27, n=10), w=5, closed=True, seed=8),
        brush([(187, 147), (194, 140), (201, 143)], w=4), brush([(126, 142), (104, 140)], w=4),
        brush([(126, 106), (150, 96), (178, 101)], w=9, seed=9), brush([(206, 101), (228, 93), (250, 102)], w=8, seed=10),
        brush([(196, 158), (216, 182), (207, 195), (193, 192)], w=6, seed=11),
        fill(mouth, INK, 0, 0),
        fill([(146, 203), (206, 209), (234, 198), (231, 207), (206, 217), (150, 213)], PAPER, 0, 0),
        fill([(168, 228), (194, 222), (206, 229), (184, 237)], CORAL, 0, 0),
        brush(mouth, w=6, closed=True, seed=12),
    ])
    eyes_open = dot(161, 150, 9, INK, rx=7) + dot(231, 146, 8, INK, rx=6) + dot(164, 145, 2.4, PAPER) + dot(233, 141, 2.2, PAPER)
    eyes_closed = brush([(134, 150), (156, 162), (180, 150)], w=6, seed=13) + brush([(206, 147), (228, 158), (250, 146)], w=6, seed=14)
    head = shift(curls_g := P('curls', shift(curls, (96, 130)), j=(96, 130)) + face
                 + P('eyes-open', eyes_open) + P('eyes-closed', eyes_closed, attrs=' opacity="0"'), NECK)

    apron = ''.join([
        outlined([(124, 292), (212, 292), (222, 412), (118, 414)], LIME, w=5, dx=6, dy=5, seed=14),
        brush([(138, 292), (150, 268)], w=4), brush([(200, 292), (188, 268)], w=4),
        brush([(150, 354), (158, 318)], w=10, color=YELLOW, taper=(0, 0), wmin=1, shade=0), brush([(150, 354), (158, 318)], w=3.5),
        brush([(156, 320), (160, 306)], w=5, seed=15), brush([(132, 350), (168, 350), (168, 382), (132, 382)], w=4.5, closed=True, seed=16),
    ])
    body = solid([(156, 240), (190, 240), (192, 272), (158, 272)], sk, w=4) \
        + solid([(128, 268), (214, 266), (236, 300), (240, 410), (112, 412), (108, 300)], PAPER, w=6, seed=13)

    card_pts = board([(176, 262), (334, 256), (338, 416), (180, 420)])
    card = ''.join([
        fill(card_pts, CORAL, 9, 8), solid(card_pts, PAPER, w=7, seed=22),
        fill(circ(258, 314, 34, 31, n=10), PINK, 4, 3), brush(circ(258, 314, 34, 31, n=10), w=5, closed=True, seed=23),
        dot(247, 306, 4.5), dot(270, 305, 4.5), brush([(240, 322), (258, 336), (278, 321)], w=5.5, seed=24),
        brush([(258, 346), (258, 372)], w=4.5), brush([(258, 372), (248, 388)], w=4), brush([(258, 372), (268, 388)], w=4),
        brush([(258, 352), (244, 344)], w=4), brush([(258, 352), (272, 342)], w=4),
        '<text x="257" y="408" text-anchor="middle" font-family="Anton, Impact, sans-serif" font-size="15" fill="#2E2E2E" transform="rotate(-1.5 257 408)">YOU, BUT FUNNIER</text>',
        fill(circ(326, 262, 11, 10, n=8), sk, 0, 0), brush(circ(326, 262, 11, 10, n=8), w=4.5, closed=True),
    ])
    hearts = heart(302, 232, 1.2, CORAL, -12) + heart(326, 206, 0.8, PINK, 10)

    torso_inner = ''.join([
        free_arm(PAPER, sk, (122, 292), 9, 40),
        body,
        P('apron', shift(apron, (168, 292)), j=(168, 292)),
        P('head', head, j=NECK),
        card_arm(PAPER, sk, (128, 286), (146, 338), (184, 352), card, 50),
        P('hearts', shift(hearts, (314, 220)), j=(314, 220)),
    ])
    torso = P('torso', f'<g transform="translate(-175 -404)">{torso_inner}</g>', j=(175, 388))
    parts = ''.join([
        shadow(172, GROUND_P, 104),
        P('marks', motion_marks(96, 500, 27)),
        person_leg('far', HIP_FAR, TINT, 60), person_leg('near', HIP_NEAR, PAPER, 70),
        torso,
    ])
    rig = dict(type='person', Tc=0.96, phase=0.0, stride=96, lift=34, heel=12, stance=0.6, T=T_P, S=S_P,
               ankle0=ANKLE_P, hmid=HMID, A=BOB, hips=[HIP_NEAR, HIP_FAR], pivot=[175, 388], tilt=2.2, armAmp=24,
               blink=[2.2, 4.6], scale=1)
    return 'caricaturist', '0 -34 350 634', parts, rig


# ------------------------------------------------------------------------------------------
# 2 · The Calligrapher
# ------------------------------------------------------------------------------------------
def calligrapher():
    sk = SKIN_WARM
    script = json.load(open(os.path.join(ROOT, 'tools', 'script-lettering.json'), encoding='utf-8'))
    H = [(116, 100), (160, 78), (212, 82), (248, 112), (256, 160), (244, 208), (210, 242), (170, 250), (136, 234), (116, 196), (110, 150)]
    mouth = [(178, 204), (208, 205), (232, 196), (225, 218), (202, 230), (184, 224)]
    NECK = (176, 250)

    hair = fill([(96, 96), (130, 52), (190, 40), (244, 58), (262, 96), (250, 110), (206, 86), (150, 92), (116, 120), (104, 180), (112, 240), (98, 292), (70, 272), (62, 200), (72, 140)], INK, 0, 0)
    face = ''.join([
        fill(H, sk, 5, 4), dot(150, 198, 10, PINK, rx=14), dot(244, 186, 8, PINK, rx=10), brush(H, w=7, closed=True, seed=31),
        fill([(128, 98), (176, 72), (232, 82), (258, 112), (228, 104), (200, 120), (184, 102), (150, 120)], INK, 0, 0),
        brush([(104, 178), (150, 122)], w=11, color=PURPLE, taper=(0.05, 0.05), wmin=0.8, shade=0), brush([(150, 122), (160, 110)], w=6),
        brush([(104, 178), (150, 122)], w=3, seed=32),
        brush([(154, 128), (172, 118), (190, 125)], w=5, seed=35), brush([(210, 121), (228, 113), (246, 122)], w=5, seed=36),
        brush([(204, 160), (213, 184), (202, 189)], w=5, seed=37),
        fill(mouth, INK, 0, 0), fill([(184, 207), (208, 208), (230, 199), (227, 206), (206, 215), (187, 213)], PAPER, 0, 0),
        brush(mouth, w=5.5, closed=True, seed=38),
        dot(126, 224, 6, LIME), brush(circ(126, 224, 6, n=8), w=3, closed=True),
    ])
    eo = lambda cx, cy: fill(circ(cx, cy, 13, 15, n=10), PAPER, 0, 0) + brush(circ(cx, cy, 13, 15, n=10), w=4, closed=True) + dot(cx + 3, cy + 1, 7, INK, rx=6) + dot(cx + 5, cy - 3, 2, PAPER)
    eyes_open = eo(171, 148) + eo(225, 144) + brush([(155, 138), (160, 132)], w=3) + brush([(240, 133), (246, 130)], w=3)
    eyes_closed = brush([(158, 154), (171, 144), (185, 153)], w=6, seed=33) + brush([(212, 150), (225, 140), (239, 149)], w=6, seed=34) \
        + brush([(185, 153), (192, 150)], w=3) + brush([(239, 149), (246, 146)], w=3)
    head = shift(P('hair', shift(hair, (150, 120)), j=(150, 120)) + face + P('eyes-open', eyes_open) + P('eyes-closed', eyes_closed, attrs=' opacity="0"'), NECK)

    scarf = outlined([(132, 262), (214, 260), (216, 282), (170, 292), (128, 284), (92, 302), (44, 336), (22, 326), (58, 294), (100, 272)], CORAL, w=5.5, dx=5, dy=4, seed=39)
    body = solid([(158, 240), (192, 240), (194, 268), (160, 268)], sk, w=4) \
        + outlined([(130, 266), (212, 264), (234, 300), (240, 412), (106, 414), (110, 300)], PINK, w=6, dx=6, dy=5, seed=40) \
        + brush([(170, 300), (172, 404)], w=3.5, seed=41) + dot(176, 318, 3) + dot(177, 340, 3) + dot(178, 362, 3)

    card_pts = board([(170, 272), (338, 278), (334, 432), (166, 428)])
    s1 = 0.4
    card = ''.join([
        fill(card_pts, LIME, 9, 8), solid(card_pts, PAPER, w=7, seed=47),
        f'<path d="{script["Funfolio"]["d"]}" fill="{INK}" transform="translate(192 344) rotate(2) scale({s1})"/>',
        f'<path d="{script["Events"]["d"]}" fill="{INK}" transform="translate(208 390) rotate(2) scale({s1})"/>',
        brush([(194, 408), (230, 414), (266, 410), (300, 402), (318, 390)], w=4.5, color=PURPLE, seed=48),
        heart(196, 302, 0.75, CORAL, -14),
        fill(circ(330, 282, 11, 10, n=8), sk, 0, 0), brush(circ(330, 282, 11, 10, n=8), w=4.5, closed=True),
    ])
    hearts = heart(62, 250, 0.9, PINK, -10)

    torso_inner = ''.join([
        free_arm(PINK, sk, (124, 292), 9, 80),
        P('scarf', shift(scarf, (130, 276)), j=(130, 276)),
        body,
        P('head', head, j=NECK),
        card_arm(PINK, sk, (124, 288), (142, 338), (178, 358), card, 90),
        P('hearts', shift(hearts, (62, 250)), j=(62, 250)),
    ])
    torso = P('torso', f'<g transform="translate(-175 -404)">{torso_inner}</g>', j=(175, 388))
    parts = ''.join([
        shadow(172, GROUND_P, 100),
        P('marks', motion_marks(92, 500, 51)),
        person_leg('far', HIP_FAR, TINT, 100), person_leg('near', HIP_NEAR, PAPER, 110),
        torso,
    ])
    rig = dict(type='person', Tc=1.0, phase=0.37, stride=74, lift=26, heel=12, stance=0.6, T=T_P, S=S_P,
               ankle0=ANKLE_P, hmid=HMID, A=BOB, hips=[HIP_NEAR, HIP_FAR], pivot=[175, 388], tilt=1.0, armAmp=20,
               blink=[2.8, 5.4], scale=1)
    return 'calligrapher', '0 -34 350 634', parts, rig


# ------------------------------------------------------------------------------------------
# cats – real four-legged gait (lateral sequence: hind-near, fore-near, hind-far, fore-far)
# ------------------------------------------------------------------------------------------
CAT_SCALE = 1.3
CAT_PAD = 16 / CAT_SCALE            # same on-screen room under the feet as the people
G_C = 200
ANKLE_C = G_C - 12
T_C, S_C = 30, 32
CAT_VB = f'-80 -30 410 {G_C + CAT_PAD + 30:.1f}'


def cat_leg(side, x, color, seed, back):
    th = [(-10, -6), (0, -10), (10, -6), (9, T_C - 4), (7, T_C + 4), (0, T_C + 8), (-7, T_C + 4), (-9, T_C - 4)]
    sh = [(-8, -4), (0, -8), (8, -4), (7, S_C - 6), (6, S_C), (-6, S_C), (-7, S_C - 6)]
    paw = [(-9, -6), (8, -8), (18, -2), (21, 6), (17, 12), (-8, 12), (-11, 4)]
    paw_g = solid(paw, color, w=4.5, seed=seed + 2) + brush([(10, 4), (11, 11)], w=2.2) + brush([(15, 3), (16, 10)], w=2.2) + '<circle data-ankle="1" r="0.6" fill="none"/>'
    shin_g = solid(sh, color, w=5, seed=seed + 1) + P(f'foot-{side}', paw_g, j=(0, S_C))
    thigh_g = solid(th, color, w=5, seed=seed) + P(f'shin-{side}', shin_g, j=(0, T_C))
    return P(f'thigh-{side}', thigh_g, j=(x, ANKLE_C - 55))


def cat_head_parts(cx, cy, sleepy, seed):
    ears = [[(cx - 40, cy - 22), (cx - 34, cy - 64), (cx - 8, cy - 38)], [(cx + 10, cy - 40), (cx + 34, cy - 70), (cx + 44, cy - 20)]]
    if sleepy:
        ears = [[(cx - 42, cy - 18), (cx - 50, cy - 52), (cx - 12, cy - 38)], [(cx + 12, cy - 40), (cx + 50, cy - 56), (cx + 44, cy - 16)]]
    col = TINT if sleepy else PAPER
    H = circ(cx, cy, 50, 43, n=12)
    out = []
    for i, e in enumerate(ears):
        inner = [(e[0][0] * 0.6 + e[1][0] * 0.4 + 2, e[0][1] * 0.6 + e[1][1] * 0.4 + 6), e[1], (e[2][0] * 0.6 + e[1][0] * 0.4, e[2][1] * 0.6 + e[1][1] * 0.4 + 6)]
        out += [solid(e, col, w=6, seed=seed + i), fill(inner, PINK, 1, 3)]
    out += [fill(H, col, 0, 0), dot(cx - 26, cy + 14, 8, PINK, rx=11), dot(cx + 30, cy + 12, 7, PINK, rx=9), brush(H, w=7, closed=True, seed=seed + 3)]
    nose = [(cx - 6, cy + 12), (cx + 6, cy + 12), (cx, cy + 19)]
    out += [fill(nose, PINK, 0, 0), brush(nose, w=3, closed=True), brush([(cx - 10, cy + 25), (cx - 5, cy + 30), (cx, cy + 24), (cx + 5, cy + 30), (cx + 10, cy + 25)], w=3.5, seed=seed + 6)]
    for sgn in (-1, 1):
        out += [brush([(cx + sgn * 34, cy + 16), (cx + sgn * 62, cy + 10)], w=2.6, seed=seed + 7), brush([(cx + sgn * 34, cy + 24), (cx + sgn * 60, cy + 28)], w=2.6, seed=seed + 8)]
    if sleepy:   # drowsy half-lidded eyes; blink = lids shut
        eyes_open = ''.join(fill(circ(x, cy, 8, 7, n=8), PAPER, 0, 0) + dot(x + 1, cy + 2, 4, INK, rx=3.6)
                            + fill([(x - 10, cy - 9), (x + 10, cy - 9), (x + 10, cy - 1), (x - 10, cy - 1)], col, 0, 0)
                            + brush([(x - 10, cy - 1), (x, cy + 2), (x + 10, cy - 1)], w=4.5, seed=seed + 4) for x in (cx - 18, cx + 20))
    else:
        eyes_open = ''.join(fill(circ(x, cy - 2, 8.5, 10.5, n=8), PAPER, 0, 0) + brush(circ(x, cy - 2, 8.5, 10.5, n=8), w=3.6, closed=True, seed=seed + 4)
                            + dot(x + 2, cy, 5, INK, rx=4.2) + dot(x + 3.5, cy - 3, 1.6, PAPER) for x in (cx - 19, cx + 19))
    eyes_closed = brush([(cx - 30, cy + 2), (cx - 19, cy - 8), (cx - 8, cy + 2)], w=5.5, seed=seed + 4) + brush([(cx + 8, cy + 0), (cx + 19, cy - 10), (cx + 30, cy + 0)], w=5.5, seed=seed + 5) \
        if not sleepy else brush([(cx - 30, cy - 2), (cx - 18, cy + 3), (cx - 6, cy - 1)], w=5.5, seed=seed + 4) + brush([(cx + 8, cy - 3), (cx + 20, cy + 2), (cx + 32, cy - 2)], w=5.5, seed=seed + 5)
    return ''.join(out), eyes_open, eyes_closed


def tail_chain(pts, w, color, seed, tip=''):
    """Split a tail polyline into 3 nested segments; each is authored relative to its own joint."""
    a, b, c, d = pts[0], pts[2], pts[4], pts[-1]
    rel = lambda seg, o: [(x - o[0], y - o[1]) for x, y in seg]
    s1 = tube(rel(pts[0:3], a), w, w * 0.45, color, seed)
    s2 = tube(rel(pts[2:5], b), w * 0.96, w * 0.42, color, seed + 1)
    s3 = tube(rel(pts[4:], c), w * 0.9, w * 0.4, color, seed + 2) + tip
    seg3 = P('tail-3', s3, j=(c[0] - b[0], c[1] - b[1]))
    seg2 = P('tail-2', s2 + seg3, j=(b[0] - a[0], b[1] - a[1]))
    return P('tail-1', s1 + seg2, j=a)


def cat_common(name, sleepy):
    col = TINT if sleepy else PAPER
    if sleepy:
        body_pts = [(72, 108), (112, 92), (172, 90), (212, 106), (220, 136), (204, 160), (150, 166), (94, 160), (64, 138)]
        torso = fill(body_pts, TINT, 4, 3) + brush(body_pts, w=7, closed=True, seed=81) \
            + brush([(118, 96), (124, 112)], w=4.5) + brush([(140, 92), (144, 110)], w=4.5) + brush([(162, 92), (164, 110)], w=4.5)
        tail_pts = [(68, 126), (52, 134), (34, 140), (18, 140), (6, 134), (0, 126)]
        tail_tip = ''
        head_xy = (234, 98)
    else:
        body_pts = [(70, 100), (110, 84), (170, 82), (214, 100), (222, 130), (206, 156), (150, 162), (92, 156), (62, 132)]
        torso = fill(body_pts, PAPER, 0, 0) + fill([(98, 92), (140, 88), (152, 110), (124, 124), (94, 112)], CORAL, 3, 3) \
            + fill([(70, 112), (84, 104), (92, 128), (74, 136)], CORAL, 2, 2) + brush(body_pts, w=7, closed=True, seed=61)
        tail_pts = [(70, 112), (48, 100), (36, 80), (32, 60), (40, 38), (54, 24), (66, 20)]
        tail_tip = brush([(0, 0), (30, -20)], w=10, taper=(0, 0), wmin=1, shade=0) + brush([(0, 0), (30, -20)], w=5, color=YELLOW, taper=(0, 0), wmin=1, shade=0) \
            + fill([(28, -24), (42, -32), (50, -28), (38, -16)], PURPLE, 0, 0) + brush([(28, -24), (42, -32), (50, -28), (38, -16)], w=3, closed=True) \
            + dot(52, -8, 4, PURPLE) + dot(58, 6, 2.6, PURPLE)
        head_xy = (236, 88)
    hb, eo, ec = cat_head_parts(*head_xy, sleepy, 90 if sleepy else 70)
    neck = (214, 112)
    head = P('head', shift(hb + P('eyes-open', eo) + P('eyes-closed', ec, attrs=' opacity="0"'), neck), j=neck)
    tail = tail_chain(tail_pts, 15, col, 62 if not sleepy else 82, tail_tip)
    return torso, tail, head


def cat(name, sleepy):
    torso_g, tail, head = cat_common(name, sleepy)
    body = P('body', f'<g transform="translate(-140 -128)">{tail + torso_g + head}</g>', j=(140, 128))
    extra = ''
    if sleepy:
        def sparkle(x, y, s, c):
            p = [(x, y - 9 * s), (x + 2.4 * s, y - 2.4 * s), (x + 9 * s, y), (x + 2.4 * s, y + 2.4 * s), (x, y + 9 * s), (x - 2.4 * s, y + 2.4 * s), (x - 9 * s, y), (x - 2.4 * s, y - 2.4 * s)]
            return fill(p, c, 0, 0) + brush(p, w=2.2, closed=True)
        trail = ''.join([sparkle(-12, 160, 1.1, LIME), dot(-30, 140, 4, PINK), dot(-44, 172, 3.2, PURPLE), sparkle(-52, 128, 0.8, PINK), dot(-20, 186, 3, LIME),
                         dot(-62, 156, 2.6, CORAL), sparkle(-34, 196, 0.7, PURPLE), dot(6, 182, 2.6, PURPLE), dot(-4, 116, 2.4, LIME)])
        zzz = brush([(250, 18), (264, 18), (250, 32), (266, 32)], w=4, color=PURPLE, wmin=0.6) + brush([(274, -2), (284, -2), (274, 8), (286, 8)], w=3.2, color=PURPLE, wmin=0.6)
        extra = P('trail', trail) + P('zzz', zzz, j=(0, 0))
    legs = ''.join([
        cat_leg('far-back', 86, TINT, 120, True), cat_leg('far-front', 182, TINT, 130, False),
        body,
        cat_leg('near-back', 104, PAPER, 140, True), cat_leg('near-front', 200, PAPER, 150, False),
    ])
    parts = ''.join([shadow(142, G_C, 92), P('marks', motion_marks(36, 160, 63)) if not sleepy else '', extra, legs])
    # legs: [hip x, phase offset, knee dir (+1 knee forward, -1 elbow back)]
    rig = dict(type='cat', Tc=1.1 if sleepy else 0.9, phase=0.62 if sleepy else 0.18, stride=34 if sleepy else 42, lift=13 if sleepy else 16, heel=4, stance=0.64,
               T=T_C, S=S_C, ankle0=ANKLE_C, hmid=55, A=3, body=[140, 128],
               legs={'near-back': [104, 0.0, 1], 'near-front': [200, 0.25, -1], 'far-back': [86, 0.5, 1], 'far-front': [182, 0.75, -1]},
               blink=[3.0, 6.0] if not sleepy else [1.6, 3.4], scale=CAT_SCALE, sleepy=sleepy)
    return ('cat-sleepy' if sleepy else 'cat-brush'), CAT_VB, parts, rig


# ------------------------------------------------------------------------------------------
# Funfolio blob – the logo with legs; hops with squash and stretch
# ------------------------------------------------------------------------------------------
BLOB_SCALE = 1.5
BLOB_PAD = 16 / BLOB_SCALE
G_B = 218
ANKLE_B = G_B - 12
T_B = S_B = 22
BLOB_HIP_Y = 170
BLOB_VB = f'-20 -10 240 {G_B + BLOB_PAD + 10:.1f}'


def blob_leg(side, hx, seed):
    seg = lambda L, w, sd: brush([(0, -4), (1, L / 2), (0, L)], w=w, seed=sd, taper=(0.05, 0.05), wmin=0.9, shade=0)
    foot = fill(circ(4, 5, 14, 7, n=10), INK, 0, 0) + '<circle data-ankle="1" r="0.6" fill="none"/>'
    shin = seg(S_B, 9, seed + 1) + P(f'foot-{side}', foot, j=(0, S_B))
    thigh = seg(T_B, 9, seed) + P(f'shin-{side}', shin, j=(0, T_B))
    return P(f'thigh-{side}', thigh, j=(hx, BLOB_HIP_Y))


def blob():
    arm = lambda pts, sd: brush(pts, w=8, seed=sd, taper=(0.05, 0.1), wmin=0.8, shade=0) + dot(pts[-1][0], pts[-1][1], 6.5, INK)
    body = '<use href="#ff-logo" x="10" y="0" width="180" height="180"/>' \
        + brush([(78, 122), (100, 134), (124, 121)], w=6, seed=9)
    arm_far = P('arm-far', arm([(0, 0), (-12, 22), (-16, 44)], 3), j=(28, 108), rest=8)
    arm_near = P('arm-near', arm([(0, 0), (12, 22), (16, 44)], 4), j=(172, 108), rest=-8)
    torso = P('torso', f'<g transform="translate(-100 -178)">{arm_far}{body}{arm_near}</g>', j=(100, 178))
    parts = shadow(100, G_B, 78) + blob_leg('far', 80, 5) + blob_leg('near', 118, 15) + torso
    rig = dict(type='blob', Tc=1.0, phase=0.5, stride=34, lift=11, heel=4, stance=0.6, T=T_B, S=S_B, ankle0=ANKLE_B,
               hmid=36, A=2.5, hips=[118, 80], blink=[3, 5], scale=BLOB_SCALE)
    return 'blob', BLOB_VB, parts, rig


CHARACTERS = [lambda: cat('cat-sleepy', True), calligrapher, blob, lambda: cat('cat-brush', False)]


# ------------------------------------------------------------------------------------------
# output
# ------------------------------------------------------------------------------------------
def svg_doc(name, vb, parts, rig, standalone=True):
    ns = ' xmlns="http://www.w3.org/2000/svg"' if standalone else ''
    data = json.dumps(rig, separators=(',', ':'))
    return (f'<svg{ns} class="walker walker--{name}" data-walker="{name}" viewBox="{vb}" preserveAspectRatio="xMidYMax meet" '
            f"data-rig='{data}' aria-hidden=\"true\">{parts}</svg>")


def build():
    out = os.path.join(ROOT, 'assets', 'characters', 'rig')
    os.makedirs(out, exist_ok=True)
    built = []
    for make in CHARACTERS:
        name, vb, parts, rig = make()
        doc = svg_doc(name, vb, parts, rig)
        open(os.path.join(out, f'{name}.svg'), 'w', encoding='utf-8', newline='\n').write(doc + '\n')
        built.append((name, vb, parts, rig, doc))
        print(f'{name:14s} {len(doc.encode()) / 1024:5.1f} KB   parts: {doc.count("data-part=")}')
    write_test_page(built)
    inject_hero(built)
    return built


TEST_PAGE = '''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Funfolio walkers – animation test (Phase 1.6, step 1)</title>
<meta name="robots" content="noindex">
<style>
  @font-face { font-family: 'Anton'; src: url('assets/fonts/anton-latin-400.woff2') format('woff2'); }
  :root { --person-h: min(68vh, 600px, calc((100vw - 48px) / 1900 * 600)); --u: calc(var(--person-h) / 600); }
  * { box-sizing: border-box; margin: 0; }
  body { min-height: 100vh; background: #FBF7F0; color: #2E2E2E; font: 15px/1.4 system-ui, sans-serif; display: flex; flex-direction: column; }
  header { padding: 18px 24px 0; display: flex; gap: 16px; align-items: baseline; flex-wrap: wrap; }
  h1 { font: 400 26px Anton, Impact, sans-serif; letter-spacing: .02em; }
  header p { opacity: .65; }
  header button { font: inherit; padding: 6px 14px; border: 2px solid #2E2E2E; border-radius: 99px; background: #C1FF72; cursor: pointer; }
  .stage { position: relative; flex: 1; display: flex; align-items: flex-end; justify-content: center; gap: calc(var(--u) * 14); padding: 0 24px; min-height: calc(var(--person-h) + 40px); }
  .ground { position: absolute; left: 0; right: 0; bottom: calc(var(--u) * 16 - 7px); height: 0; border-top: 3px solid #2E2E2E; }
  .walker { display: block; flex: none; overflow: visible; height: calc(var(--u) * 634); width: calc(var(--u) * 350); position: relative; z-index: 1; }
  .walker--cat-sleepy, .walker--cat-brush { height: calc(var(--u) * 314.99); width: calc(var(--u) * 533); }
  .walker--blob { height: calc(var(--u) * 358); width: calc(var(--u) * 360); }
  .walker--cat-sleepy { margin-right: calc(var(--u) * -40); }
</style>
</head>
<body>
<header>
  <h1>Walkers – walk cycle test</h1>
  <p>Walking in place. Ground line is the black rule. <code>walkerTest.setPhase(0..1)</code> freezes a pose.</p>
  <button id="toggle" type="button">Pause</button>
</header>
__SPRITE__
<main class="stage">
  <div class="ground"></div>
__SVGS__
</main>
<script type="module">
  import { initWalkerRig } from './js/walker-rig.js';
  const rig = initWalkerRig(document);
  window.walkerTest = { rig, setPhase(p) { rig.pause(); rig.walkers.forEach(w => w.setPhase(p)); }, ankles() { return rig.walkers.map(w => [...w.svg.querySelectorAll('[data-ankle]')].map(a => { const r = a.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })); } };
  let paused = false;
  document.getElementById('toggle').onclick = (e) => { paused = !paused; paused ? rig.pause() : rig.play(); e.target.textContent = paused ? 'Play' : 'Pause'; };
</script>
</body>
</html>
'''


def sprite():
    src = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
    a = src.index('<path id="ff-shape"')
    b = src.index('</symbol>', src.index('<symbol id="ff-logo"')) + len('</symbol>')
    return '<svg width="0" height="0" aria-hidden="true" style="position:absolute"><defs>' + src[a:b] + '</defs></svg>'


def inject_hero(built):
    ip = os.path.join(ROOT, 'index.html')
    page = open(ip, encoding='utf-8').read()
    i0, i1 = page.find('<!-- walkers:start'), page.find('<!-- walkers:end -->')
    if i0 == -1 or i1 == -1:
        print('index.html: walkers markers not found')
        return
    svgs = '\n'.join('        ' + svg_doc(n, vb, parts, rig, standalone=False) for n, vb, parts, rig, _ in built)
    block = ('<!-- walkers:start (generated by tools/rig.py – edit the art there, not here) -->\n'
             '      <div class="hero__walkers" data-walkers aria-hidden="true">\n' + svgs + '\n      </div>\n'
             '      <!-- walkers:end -->')
    page = page[:i0] + block + page[i1 + len('<!-- walkers:end -->'):]
    open(ip, 'w', encoding='utf-8', newline='\n').write(page)
    print('index.html hero walkers updated')


def write_test_page(built):
    svgs = '\n'.join('  ' + svg_doc(n, vb, parts, rig, standalone=False) for n, vb, parts, rig, _ in built)
    open(os.path.join(ROOT, 'walkers-test.html'), 'w', encoding='utf-8', newline='\n').write(TEST_PAGE.replace('__SVGS__', svgs).replace('__SPRITE__', sprite()))
    print('walkers-test.html written')


if __name__ == '__main__':
    build()
