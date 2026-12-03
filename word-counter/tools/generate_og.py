"""Generate the 1200x630 OpenGraph image for Text Studio.

    python3 word-counter/tools/generate_og.py

Needs Pillow and the Liberation fonts (the same set the other kits use).
"""
import os

from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
PAPER = (247, 246, 242)
INK = (17, 24, 39)
INK2 = (55, 65, 81)
INK3 = (107, 114, 128)
LINE = (228, 224, 214)
EMERALD = (5, 150, 105)
EMERALD_SOFT = (230, 244, 236)
CARD = (255, 255, 255)

BOLD = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
REG = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
MONO = "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf"

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                   "assets", "img", "og-text-studio.png")


def font(path, size):
    return ImageFont.truetype(path, size)


img = Image.new("RGB", (W, H), PAPER)
d = ImageDraw.Draw(img)

# a soft band of paper tone on the left, an emerald wash behind the card
glow = Image.new("RGB", (W, H), PAPER)
gd = ImageDraw.Draw(glow)
gd.ellipse((690, 300, 1330, 860), fill=(224, 243, 234))
img = Image.blend(img, glow, 0.55)
d = ImageDraw.Draw(img)

x = 76
d.text((x, 92), "FREE  ·  NO SIGN-UP  ·  NOTHING UPLOADED", font=font(BOLD, 20), fill=EMERALD)

d.text((x, 148), "Count the words.", font=font(BOLD, 64), fill=INK)
d.text((x, 220), "Check the reading.", font=font(BOLD, 64), fill=INK)
d.text((x, 292), "Match the job ad.", font=font(BOLD, 64), fill=INK)

d.text((x, 408), "Word and character count, reading level, platform limits", font=font(REG, 22), fill=INK2)
d.text((x, 440), "and the keywords a posting repeats — all in your browser.", font=font(REG, 22), fill=INK2)

# brand mark
d.rounded_rectangle((x, 524, x + 40, 564), radius=10, fill=INK)
d.text((x + 12, 533), "TS", font=font(BOLD, 16), fill=CARD)
d.text((x + 54, 532), "Text Studio", font=font(BOLD, 24), fill=INK)
d.text((x + 54, 563), "wlalsrb1109-ctrl.github.io/word-counter", font=font(REG, 15), fill=INK3)

# ---- the mock counter card ----
cx, cy, cw, ch = 726, 92, 404, 452
d.rounded_rectangle((cx + 14, cy + 16, cx + cw + 14, cy + ch + 16), radius=18, fill=(230, 227, 219))
d.rounded_rectangle((cx, cy, cx + cw, cy + ch), radius=18, fill=CARD, outline=LINE, width=2)

px, py = cx + 30, cy + 28
d.text((px, py), "YOUR TEXT", font=font(BOLD, 11), fill=INK3)
d.text((px, py + 26), "1,284", font=font(BOLD, 58), fill=INK)
d.text((px + 150, py + 58), "words", font=font(REG, 20), fill=INK3)

rows = [
    ("Characters", "6,502"),
    ("Characters, no spaces", "5,431"),
    ("Sentences", "74"),
    ("Paragraphs", "9"),
    ("Reading time", "5 min 42 sec"),
]
ry = py + 112
for label, value in rows:
    d.text((px, ry), label, font=font(REG, 17), fill=INK2)
    tw = d.textlength(value, font=font(BOLD, 17))
    d.text((cx + cw - 30 - tw, ry), value, font=font(BOLD, 17), fill=INK)
    d.line((px, ry + 30, cx + cw - 30, ry + 30), fill=(240, 237, 229), width=1)
    ry += 44

# reading-level strip
d.rounded_rectangle((px, ry + 4, cx + cw - 30, ry + 78), radius=10, fill=(252, 251, 248), outline=LINE, width=1)
d.text((px + 14, ry + 16), "READING LEVEL", font=font(BOLD, 9), fill=INK3)
d.text((px + 14, ry + 34), "Plain English", font=font(BOLD, 21), fill=INK)
d.text((px + 14, ry + 60), "Flesch 62 · 8th–9th grade", font=font(REG, 13), fill=INK3)
d.rounded_rectangle((cx + cw - 88, ry + 24, cx + cw - 44, ry + 64), radius=8, fill=EMERALD_SOFT)
d.text((cx + cw - 78, ry + 33), "62", font=font(BOLD, 22), fill=(4, 120, 87))

img.save(OUT)
print("wrote", OUT, img.size)
