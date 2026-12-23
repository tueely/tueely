#!/usr/bin/env python3
"""Makes packages/tueely/fonts/bayon-accents.woff2.

Bayon, the typeface of signs and headlines, only has plain letters: no É, no
Ñ, no curly quotes. This adds them, each from Bayon's own letter and a mark
drawn to go with it, so CAFÉ reads as one word. Bayon is under the SIL Open
Font License and reserves no name, and so is the file this makes.

Nothing else needs it: run it only to change a mark or add a letter.

    python3 -m venv .venv && .venv/bin/pip install fonttools brotli
    .venv/bin/python scripts/bayon-accents.py

It prints the characters it made, for `unicode-range` in fonts.css.
"""
import unicodedata
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

FONTS = Path(__file__).resolve().parent.parent / "packages/tueely/fonts"

CAP = 1425  # The height of Bayon's letters, in units of 2048 to the em.
GAP = 88  # Between a letter and a mark over it.
CURVE = 0.5523  # How far a cubic's handles reach to draw a quarter circle.

font = TTFont(FONTS / "bayon-latin.woff2")
glyphs = font.getGlyphSet()
names = font.getBestCmap()
glyf = font["glyf"]
hmtx = font["hmtx"]


def bounds(name):
    pen = BoundsPen(font.getGlyphSet())
    font.getGlyphSet()[name].draw(pen)
    return pen.bounds


# Marks. Each is drawn around x = 0, standing on y = 0.


def polygon(pen, points):
    pen.moveTo(points[0])
    for point in points[1:]:
        pen.lineTo(point)
    pen.closePath()


def box(pen, left, bottom, right, top):
    polygon(pen, [(left, bottom), (left, top), (right, top), (right, bottom)])


def circle(pen, x, y, r, inside=False):
    k = r * CURVE
    # Clockwise is solid. The other way round cuts a hole.
    if inside:
        pen.moveTo((x, y + r))
        pen.curveTo((x - k, y + r), (x - r, y + k), (x - r, y))
        pen.curveTo((x - r, y - k), (x - k, y - r), (x, y - r))
        pen.curveTo((x + k, y - r), (x + r, y - k), (x + r, y))
        pen.curveTo((x + r, y + k), (x + k, y + r), (x, y + r))
    else:
        pen.moveTo((x, y + r))
        pen.curveTo((x + k, y + r), (x + r, y + k), (x + r, y))
        pen.curveTo((x + r, y - k), (x + k, y - r), (x, y - r))
        pen.curveTo((x - k, y - r), (x - r, y - k), (x - r, y))
        pen.curveTo((x - r, y + k), (x - k, y + r), (x, y + r))
    pen.closePath()


def acute(pen):
    polygon(pen, [(-112, 0), (-10, 250), (222, 250), (48, 0)])


def grave(pen):
    polygon(pen, [(112, 0), (-48, 0), (-222, 250), (10, 250)])


def circumflex(pen):
    polygon(pen, [(-278, 0), (-104, 250), (104, 250), (278, 0), (90, 0), (0, 128), (-90, 0)])


def caron(pen):
    polygon(pen, [(-278, 250), (-90, 250), (0, 122), (90, 250), (278, 250), (104, 0), (-104, 0)])


def diaeresis(pen):
    box(pen, -262, 0, -52, 210)
    box(pen, 52, 0, 262, 210)


def dot(pen):
    box(pen, -112, 0, 112, 224)


def macron(pen):
    box(pen, -250, 20, 250, 170)


def ring(pen):
    circle(pen, 0, 158, 158)
    circle(pen, 0, 158, 68, inside=True)


def breve(pen):
    # A shallow cup, cut level at the top.
    pen.moveTo((-262, 236))
    pen.lineTo((-112, 236))
    pen.curveTo((-104, 160), (-66, 126), (0, 126))
    pen.curveTo((66, 126), (104, 160), (112, 236))
    pen.lineTo((262, 236))
    pen.curveTo((250, 84), (150, 0), (0, 0))
    pen.curveTo((-150, 0), (-250, 84), (-262, 236))
    pen.closePath()


def tilde(pen):
    pen.moveTo((-280, 12))
    pen.curveTo((-272, 142), (-216, 214), (-128, 214))
    pen.curveTo((-40, 214), (28, 138), (98, 138))
    pen.curveTo((132, 138), (150, 162), (156, 206))
    pen.lineTo((280, 206))
    pen.curveTo((272, 74), (212, 0), (124, 0))
    pen.curveTo((34, 0), (-34, 76), (-102, 76))
    pen.curveTo((-134, 76), (-150, 54), (-156, 12))
    pen.closePath()


def double_acute(pen):
    polygon(pen, [(-262, 0), (-190, 250), (-6, 250), (-130, 0)])
    polygon(pen, [(24, 0), (96, 250), (280, 250), (156, 0)])


def hook(pen):
    # A question mark without its dot.
    pen.moveTo((-60, 0))
    pen.lineTo((-60, 118))
    pen.curveTo((30, 118), (62, 132), (62, 164))
    pen.curveTo((62, 192), (38, 206), (-6, 206))
    pen.curveTo((-52, 206), (-86, 194), (-128, 168))
    pen.lineTo((-128, 278))
    pen.curveTo((-84, 300), (-36, 312), (14, 312))
    pen.curveTo((126, 312), (190, 258), (190, 172))
    pen.curveTo((190, 96), (140, 56), (56, 46))
    pen.lineTo((56, 0))
    pen.closePath()


# Below the line: y = 0 is the letter's foot.


def cedilla(pen):
    pen.moveTo((-62, 14))
    pen.lineTo((60, 14))
    pen.lineTo((44, -62))
    pen.curveTo((138, -70), (196, -118), (196, -196))
    pen.curveTo((196, -292), (116, -346), (-14, -346))
    pen.curveTo((-74, -346), (-126, -338), (-170, -322))
    pen.lineTo((-170, -228))
    pen.curveTo((-126, -242), (-84, -250), (-42, -250))
    pen.curveTo((14, -250), (44, -232), (44, -200))
    pen.curveTo((44, -166), (10, -150), (-50, -150))
    pen.lineTo((-96, -150))
    pen.closePath()


def ogonek(pen):
    pen.moveTo((60, 10))
    pen.curveTo((-10, -48), (-46, -98), (-46, -142))
    pen.curveTo((-46, -186), (-12, -210), (52, -210))
    pen.curveTo((84, -210), (112, -206), (140, -196))
    pen.lineTo((140, -306))
    pen.curveTo((100, -320), (52, -328), (0, -328))
    pen.curveTo((-122, -328), (-190, -272), (-190, -178))
    pen.curveTo((-190, -108), (-146, -42), (-70, 10))
    pen.closePath()


def dot_below(pen):
    box(pen, -112, -320, 112, -96)


def comma_below(pen):
    polygon(pen, [(-104, -84), (112, -84), (112, -190), (20, -366), (-104, -366), (-50, -190), (-104, -190)])


def horn(pen):
    # On the letter's shoulder: x = 0 is its right edge, y = 0 the top.
    pen.moveTo((-150, -250))
    pen.lineTo((-40, -140))
    pen.curveTo((44, -120), (86, -64), (86, 78))
    pen.lineTo((246, 78))
    pen.curveTo((246, -120), (150, -262), (-60, -330))
    pen.closePath()


ABOVE = {
    "\u0300": grave,
    "\u0301": acute,
    "\u0302": circumflex,
    "\u0303": tilde,
    "\u0304": macron,
    "\u0306": breve,
    "\u0307": dot,
    "\u0308": diaeresis,
    "\u0309": hook,
    "\u030a": ring,
    "\u030b": double_acute,
    "\u030c": caron,
}
BELOW = {"\u0323": dot_below, "\u0326": comma_below, "\u0327": cedilla, "\u0328": ogonek}
HORN = "\u031b"
# Romanian Ș and Ț have a comma; Unicode calls the one on Ģ, Ķ, Ļ, Ņ and Ŗ a cedilla, but it's drawn as one too.
COMMA_FOR = set("GKLNRgklnr")
# Marks over an I are narrower, to keep clear of the letters beside it.
NARROW = {"I": 0.74}
# Where an ogonek hangs, from the letter's left edge to its right.
OGONEK_AT = {"A": 0.86, "E": 0.74, "I": 0.5, "U": 0.62, "O": 0.5}


def add(name, draw, advance):
    pen = TTGlyphPen(font.getGlyphSet())
    draw(pen)
    glyph = pen.glyph()
    font.setGlyphOrder([*font.getGlyphOrder(), name]) if name not in font.getGlyphOrder() else None
    glyf.glyphs[name] = glyph
    glyph.recalcBounds(glyf)
    hmtx[name] = (advance, glyph.xMin if glyph.numberOfContours else 0)


def outline(draw):
    """A drawing with cubic curves, as the quadratic ones TrueType has."""

    def into(pen):
        draw(Cu2QuPen(pen, 1.0))

    return into


marks = {}


def mark(draw):
    """The mark as a glyph of its own, once, for letters to point at."""
    name = f"mark.{draw.__name__}"
    if name not in marks:
        add(name, outline(draw), 0)
        marks[name] = bounds(name)
    return name


def compose(char):
    """The glyph for a character that is a letter with marks, or None when Bayon hasn't got the letter."""
    parts = unicodedata.normalize("NFD", char)
    letter, over = parts[0], parts[1:]
    base = names.get(ord(letter))
    if not base or not over:
        return None
    upper = letter.upper()
    left, _, right, _ = bounds(base)
    middle = (left + right) / 2
    advance = hmtx[base][0]
    pieces = [(base, 1, 1, 0, 0)]
    above = [ABOVE[m] for m in over if m in ABOVE]
    rest = [m for m in over if m not in ABOVE]
    if any(m not in BELOW and m != HORN for m in rest):
        return None

    # The tall Ľ, and nothing else in capitals, wears its caron as an apostrophe.
    if upper == "L" and above == [caron]:
        pieces.append((names[ord("'")], 0.9, 0.9, 420, CAP - 1425 * 0.9))
        above = []

    width = NARROW.get(upper, 1)
    size = 1 if len(above) < 2 else 0.7
    at = CAP + (GAP if len(above) < 2 else 62)
    if len(above) == 2 and above[0] is circumflex and above[1] in (acute, grave, hook):
        # Vietnamese: the tone sits on the shoulder of the roof, not on top of it.
        side = -1 if above[1] is grave else 1
        pieces.append((mark(circumflex), 0.86, 0.8, middle - side * 88, at))
        pieces.append((mark(above[1]), 0.72, 0.8, middle + side * 268, at + 96))
    else:
        for draw in above:
            name = mark(draw)
            pieces.append((name, width * (size + 0.12 if size < 1 else 1), size, middle, at))
            at += marks[name][3] * size + 44

    for m in rest:
        if m == HORN:
            pieces.append((mark(horn), 1, 1, right - (0 if upper == "O" else 20), CAP))
            advance += 150
        elif m == "\u0328":
            pieces.append((mark(ogonek), 1, 1, left + (right - left) * OGONEK_AT.get(upper, 0.6), 0))
        elif m == "\u0327" and letter in COMMA_FOR:
            pieces.append((mark(comma_below), 1, 1, middle, 0))
        else:
            pieces.append((mark(BELOW[m]), 1, 1, middle, 0))

    def draw(pen):
        for name, sx, sy, x, y in pieces:
            pen.addComponent(name, (sx, 0, 0, sy, round(x), round(y)))

    return draw, advance


made = {}


def give(char, draw, advance):
    name = f"uni{ord(char):04X}"
    add(name, draw, advance)
    made[ord(char)] = name


# Letters with marks: French, Spanish, Portuguese, German, the Nordic and Baltic languages, Polish,
# Czech, Slovak, Hungarian, Romanian, Turkish, Welsh and Vietnamese.
for code in [*range(0x00C0, 0x0180), 0x01A0, 0x01A1, 0x01AF, 0x01B0, *range(0x0218, 0x021C), *range(0x1E80, 0x1E86), *range(0x1EA0, 0x1EFA)]:
    if made_of := compose(chr(code)):
        give(chr(code), *made_of)


def placed(*pieces):
    def draw(pen):
        for char, x, y, *scale in pieces:
            sx, sy = scale if scale else (1, 1)
            pen.addComponent(names[ord(char)], (sx, 0, 0, sy, x, y))

    return draw


def with_bar(char, points):
    """A letter with a stroke through it. The stroke is a glyph of its own: a glyph is either parts or a drawing."""
    name = f"bar.{char}"
    add(name, lambda pen: polygon(pen, points), 0)

    def draw(pen):
        pen.addComponent(names[ord(char)], (1, 0, 0, 1, 0, 0))
        pen.addComponent(name, (1, 0, 0, 1, 0, 0))

    return draw


width_of = lambda char: hmtx[names[ord(char)]][0]

for upper, lower, char, points in [
    ("Ø", "ø", "O", [(6, -42), (750, 1498), (914, 1470), (170, -70)]),
    ("Đ", "đ", "D", [(-34, 640), (-34, 794), (470, 794), (470, 640)]),
    ("Ð", "ð", "D", [(-34, 640), (-34, 794), (470, 794), (470, 640)]),
    ("Ł", "ł", "L", [(-44, 520), (-44, 696), (470, 926), (470, 750)]),
]:
    draw = with_bar(char, points)
    give(upper, draw, width_of(char))
    give(lower, draw, width_of(char))

# Two letters that share a stem. The corner between the A and the E is filled in.
add("bar.AE", lambda pen: box(pen, 420, 1178, 560, CAP), 0)


def ae(pen):
    placed(("A", 0, 0), ("E", 450, 0))(pen)
    pen.addComponent("bar.AE", (1, 0, 0, 1, 0, 0))


for char in "Ææ":
    give(char, ae, 450 + width_of("E"))
for char in "Œœ":
    give(char, placed(("O", 0, 0), ("E", 540, 0)), 540 + width_of("E"))
# A dotless i is an I.
give("ı", placed(("I", 0, 0)), width_of("I"))

# Spanish questions open with the mark turned round, on the same line as the capitals.
for char, mirrored in (("¡", "!"), ("¿", "?")):
    left, bottom, right, top = bounds(names[ord(mirrored)])
    give(char, placed((mirrored, left + right, bottom + top, -1, -1)), width_of(mirrored))

# Punctuation: a comma lifted to the top of the letters, turned round for the opening ones.
up = 1179
left, bottom, right, top = bounds(names[ord(",")])
turn_x, turn_y = left + right, bottom + top + up
comma = width_of(",")
step = 320
give("’", placed((",", 0, up)), comma)
give("‘", placed((",", turn_x, turn_y, -1, -1)), comma)
give("”", placed((",", 0, up), (",", step, up)), comma + step)
give("“", placed((",", turn_x, turn_y, -1, -1), (",", turn_x + step, turn_y, -1, -1)), comma + step)
give("‚", placed((",", 0, 0)), comma)
give("„", placed((",", 0, 0), (",", step, 0)), comma + step)
give("…", placed((".", 0, 0), (".", 415, 0), (".", 830, 0)), 415 * 3)
add("dash.en", lambda pen: box(pen, 88, 592, 860, 831), 0)
add("dash.em", lambda pen: box(pen, 88, 592, 1500, 831), 0)
give("–", lambda pen: pen.addComponent("dash.en", (1, 0, 0, 1, 0, 0)), 948)
give("—", lambda pen: pen.addComponent("dash.em", (1, 0, 0, 1, 0, 0)), 1588)

for table in font["cmap"].tables:
    if table.isUnicode():
        table.cmap.update(made)

options = Options()
options.hinting = False
options.layout_features = []
options.name_IDs = ["*"]
options.notdef_outline = True
subsetter = Subsetter(options)
subsetter.populate(unicodes=list(made))
subsetter.subset(font)
for record in font["name"].names:
    if record.nameID in (1, 4):
        record.string = "Bayon Accents"
    elif record.nameID in (3, 6):
        record.string = "BayonAccents-Regular"
    elif record.nameID == 0:
        record.string = "Copyright 2019 The Bayon Project Authors (https://github.com/danhhong/Bayon). Accented letters added by Tueely."
font.flavor = "woff2"
out = FONTS / "bayon-accents.woff2"
font.save(out)


def ranges(codes):
    found = []
    for code in sorted(codes):
        if found and found[-1][1] == code - 1:
            found[-1][1] = code
        else:
            found.append([code, code])
    return ", ".join(f"U+{a:04X}" if a == b else f"U+{a:04X}-{b:04X}" for a, b in found)


print(f"{out.name}: {len(made)} characters, {out.stat().st_size / 1024:.1f} KB")
print(ranges(made))
