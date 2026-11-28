"""Product cover images for the Quote & SOW Pro Pack.

    pro-bundle/listing/product-cover-1280x720.png   (Gumroad, social)
    pro-bundle/listing/product-cover-600x600.png    (square thumbnail)
"""
from PIL import Image, ImageDraw, ImageFont
import os

INK = (17, 24, 39)
INK2 = (55, 65, 81)
INK3 = (107, 114, 128)
PAPER = (247, 246, 242)
CARD = (255, 255, 255)
LINE = (228, 224, 214)
INDIGO = (55, 48, 163)
INDIGO_MID = (79, 70, 229)
INDIGO_SOFT = (238, 242, 255)

FONT = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
FONT_B = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"


def f(size, bold=False):
    return ImageFont.truetype(FONT_B if bold else FONT, size)


def rounded(draw, box, r, fill, outline=None, width=1):
    draw.rounded_rectangle(box, radius=r, fill=fill, outline=outline, width=width)


def sheet_mock(draw, x, y, w, h, scale=1.0):
    """A small white document with an indigo header band and grey text lines."""
    rounded(draw, (x, y, x + w, y + h), int(8 * scale), CARD, LINE, max(1, int(1 * scale)))
    draw.rectangle((x, y, x + w, y + int(34 * scale)), fill=INDIGO)
    draw.text((x + int(14 * scale), y + int(11 * scale)), "QUOTE", font=f(int(13 * scale), True),
              fill=(255, 255, 255))
    draw.text((x + w - int(72 * scale), y + int(12 * scale)), "QT-2026-001", font=f(int(7 * scale)),
              fill=(200, 200, 255))
    yy = y + int(46 * scale)
    for i, wfrac in enumerate((0.52, 0.72, 0.64, 0.4)):
        right = min(x + w - int(14 * scale), x + int(14 * scale + w * wfrac))
        draw.rounded_rectangle((x + int(14 * scale), yy, right, yy + int(4 * scale)),
                               radius=int(2 * scale), fill=(215, 219, 230))
        yy += int(10 * scale)
    yy += int(4 * scale)
    # table
    for row in range(4):
        top = yy + row * int(15 * scale)
        draw.line((x + int(12 * scale), top, x + w - int(12 * scale), top), fill=LINE, width=max(1, int(scale)))
        for c, wf in enumerate((0.5, 0.22, 0.18)):
            draw.rounded_rectangle((x + int(14 * scale) + int(w * [0, 0.56, 0.8][c]), top + int(5 * scale),
                                    x + int(14 * scale) + int(w * ([0, 0.56, 0.8][c] + wf)), top + int(8 * scale)),
                                   radius=int(1.5 * scale), fill=(226, 229, 236) if row else (200, 205, 220))
    # total block
    ty = y + h - int(46 * scale)
    draw.line((x + int(12 * scale), ty, x + w - int(12 * scale), ty), fill=INDIGO, width=max(1, int(1.5 * scale)))
    draw.text((x + int(14 * scale), ty + int(8 * scale)), "TOTAL", font=f(int(8 * scale), True), fill=INK)
    draw.text((x + w - int(60 * scale), ty + int(7 * scale)), "USD 12,400", font=f(int(10 * scale), True),
              fill=INDIGO)


def sheet_mock2(draw, x, y, w, h, scale=1.0):
    """A second document mock: a scope / change order sheet."""
    rounded(draw, (x, y, x + w, y + h), int(8 * scale), CARD, LINE, max(1, int(1 * scale)))
    draw.text((x + int(16 * scale), y + int(14 * scale)), "CHANGE ORDER", font=f(int(12 * scale), True), fill=INDIGO)
    draw.text((x + int(16 * scale), y + int(30 * scale)), "CR-004 · careers page", font=f(int(7 * scale)), fill=INK3)
    yy = y + int(50 * scale)
    for label, value in (("Additional fee", "USD 900"), ("Schedule", "+3 days"), ("Approved", "signed")):
        draw.text((x + int(16 * scale), yy), label, font=f(int(7 * scale)), fill=INK3)
        draw.text((x + w - int(64 * scale), yy), value, font=f(int(7 * scale), True), fill=INK)
        yy += int(16 * scale)
    draw.line((x + int(16 * scale), yy, x + w - int(16 * scale), yy), fill=LINE, width=max(1, int(scale)))
    # signature
    draw.text((x + int(16 * scale), yy + int(12 * scale)), "Signed", font=f(int(7 * scale)), fill=INK3)
    draw.text((x + int(60 * scale), yy + int(26 * scale)), "A. Morgan", font=f(int(12 * scale)), fill=INK)


def cover(width=1280, height=720, out="pro-bundle/listing/product-cover-1280x720.png"):
    img = Image.new("RGB", (width, height), PAPER)
    d = ImageDraw.Draw(img)
    s = width / 1280.0

    # background furniture
    d.rectangle((0, 0, width, int(10 * s)), fill=INDIGO)
    # soft indigo panel on the right
    d.rectangle((int(690 * s), 0, width, height), fill=INDIGO_SOFT)

    # eyebrow
    d.text((int(64 * s), int(64 * s)), "QUOTE & SOW KIT  ·  PRO PACK  ·  2026", font=f(int(15 * s), True), fill=INDIGO_MID)
    # title
    d.text((int(62 * s), int(100 * s)), "Quote & SOW", font=f(int(76 * s), True), fill=INK)
    d.text((int(62 * s), int(184 * s)), "Pro Pack", font=f(int(76 * s), True), fill=INDIGO)
    # subtitle
    d.text((int(64 * s), int(290 * s)), "Quote, statement of work, change order and payment", font=f(int(21 * s)), fill=INK2)
    d.text((int(64 * s), int(320 * s)), "terms — the paperwork that gets you paid on time.", font=f(int(21 * s)), fill=INK2)

    # bullets
    by = int(392 * s)
    for line in ("Excel workbook: quote, scope register, change log, payment schedule",
                 "Word templates: quote letter, 12-section SOW, change order",
                 "26-page playbook with a 14-clause library and email scripts"):
        d.ellipse((int(66 * s), by + int(4 * s), int(76 * s), by + int(14 * s)), fill=INDIGO_MID)
        d.text((int(88 * s), by), line, font=f(int(16 * s)), fill=INK2)
        by += int(30 * s)

    # format chips
    cy = int(522 * s)
    cx = int(64 * s)
    for chip in ("EXCEL", "WORD", "PDF", "NOTION"):
        tw = d.textlength(chip, font=f(int(12 * s), True))
        rounded(d, (cx, cy, cx + tw + int(24 * s), cy + int(28 * s)), int(14 * s), CARD, (203, 199, 227))
        d.text((cx + int(12 * s), cy + int(7 * s)), chip, font=f(int(12 * s), True), fill=INDIGO)
        cx += tw + int(36 * s)

    # price
    rounded(d, (int(64 * s), int(580 * s), int(246 * s), int(652 * s)), int(12 * s), INDIGO)
    d.text((int(84 * s), int(594 * s)), "$14", font=f(int(32 * s), True), fill=(255, 255, 255))
    d.text((int(146 * s), int(612 * s)), "one-time", font=f(int(13 * s)), fill=(224, 224, 255))

    # document mocks on the right
    sheet_mock(d, int(742 * s), int(150 * s), int(300 * s), int(360 * s), scale=s)
    sheet_mock2(d, int(960 * s), int(352 * s), int(250 * s), int(230 * s), scale=s)
    # small badge
    rounded(d, (int(742 * s), int(552 * s), int(1010 * s), int(612 * s)), int(10 * s), CARD, (203, 199, 227))
    d.text((int(758 * s), int(566 * s)), "Personal licence · lifetime updates", font=f(int(13 * s)), fill=INK2)

    # footer
    d.line((int(64 * s), int(height - 48 * s), int(width - 64 * s), int(height - 48 * s)), fill=LINE, width=1)
    d.text((int(64 * s), int(height - 38 * s)), "wlalsrb1109-ctrl.github.io/quote-sow-kit", font=f(int(12 * s)), fill=INK3)

    os.makedirs(os.path.dirname(out), exist_ok=True)
    img.save(out, quality=95)
    print("wrote", out, img.size)


def square(size=600, out="pro-bundle/listing/product-cover-600x600.png"):
    img = Image.new("RGB", (size, size), PAPER)
    d = ImageDraw.Draw(img)
    s = size / 600.0
    d.rectangle((0, 0, size, int(8 * s)), fill=INDIGO)
    d.text((int(38 * s), int(44 * s)), "QUOTE & SOW KIT", font=f(int(11 * s), True), fill=INDIGO_MID)
    d.text((int(36 * s), int(66 * s)), "Pro Pack", font=f(int(46 * s), True), fill=INK)
    d.text((int(38 * s), int(120 * s)), "Quote · SOW · Change orders", font=f(int(14 * s)), fill=INK2)
    d.text((int(38 * s), int(140 * s)), "Payment terms · Playbook", font=f(int(14 * s)), fill=INK2)
    by = int(178 * s)
    for line in ("Excel quote, scope, change log,", "payments and clause library",
                 "3 Word templates", "26-page playbook"):
        d.ellipse((int(40 * s), by + int(5 * s), int(48 * s), by + int(13 * s)), fill=INDIGO_MID)
        d.text((int(58 * s), by), line, font=f(int(12 * s)), fill=INK2)
        by += int(24 * s)
    sheet_mock(d, int(330 * s), int(190 * s), int(230 * s), int(290 * s), scale=s * 0.86)
    rounded(d, (int(38 * s), int(486 * s), int(180 * s), int(536 * s)), int(10 * s), INDIGO)
    d.text((int(56 * s), int(497 * s)), "$14", font=f(int(24 * s), True), fill=(255, 255, 255))
    d.text((int(104 * s), int(505 * s)), "one-time", font=f(int(10 * s)), fill=(224, 224, 255))
    d.text((int(196 * s), int(500 * s)), "Excel · Word · PDF", font=f(int(11 * s)), fill=INK3)
    img.save(out, quality=95)
    print("wrote", out, img.size)


if __name__ == "__main__":
    cover()
    square()
