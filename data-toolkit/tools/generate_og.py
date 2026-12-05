"""Generate the 1200x630 OpenGraph image for Data Bench.

    python3 data-toolkit/tools/generate_og.py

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
CODE_BG = (252, 251, 248)

BOLD = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
REG = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
MONO = "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf"
MONO_BOLD = "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf"

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                   "assets", "img", "og-data-bench.png")


def font(path, size):
    return ImageFont.truetype(path, size)


img = Image.new("RGB", (W, H), PAPER)
d = ImageDraw.Draw(img)

glow = Image.new("RGB", (W, H), PAPER)
gd = ImageDraw.Draw(glow)
gd.ellipse((690, 300, 1330, 860), fill=(224, 243, 234))
img = Image.blend(img, glow, 0.55)
d = ImageDraw.Draw(img)

x = 76
d.text((x, 92), "FREE  ·  NO SIGN-UP  ·  NOTHING UPLOADED", font=font(BOLD, 20), fill=EMERALD)

d.text((x, 150), "JSON in. CSV out.", font=font(BOLD, 62), fill=INK)
d.text((x, 220), "CSV in. JSON out.", font=font(BOLD, 62), fill=INK)
d.text((x, 290), "Correctly quoted.", font=font(BOLD, 62), fill=INK)

d.text((x, 404), "Nested objects become dotted columns, types are decided", font=font(REG, 22), fill=INK2)
d.text((x, 436), "per column, and an error names its line — in your browser.", font=font(REG, 22), fill=INK2)

# brand mark
d.rounded_rectangle((x, 524, x + 40, 564), radius=10, fill=INK)
d.text((x + 12, 533), "DB", font=font(BOLD, 16), fill=CARD)
d.text((x + 54, 532), "Data Bench", font=font(BOLD, 24), fill=INK)
d.text((x + 54, 563), "wlalsrb1109-ctrl.github.io/data-toolkit", font=font(REG, 15), fill=INK3)

# ---- the mock converter card ----
cx, cy, cw, ch = 716, 92, 414, 460
d.rounded_rectangle((cx + 14, cy + 16, cx + cw + 14, cy + ch + 16), radius=18, fill=(230, 227, 219))
d.rounded_rectangle((cx, cy, cx + cw, cy + ch), radius=18, fill=CARD, outline=LINE, width=2)

px = cx + 26

# input block
d.text((px, cy + 26), "JSON", font=font(BOLD, 11), fill=INK3)
d.rounded_rectangle((px, cy + 46, cx + cw - 26, cy + 150), radius=10, fill=CODE_BG, outline=LINE, width=1)
code_lines = [
    '{"id": 1, "name": "Ada",',
    '  "address": {"city": "Seoul"}},',
]
ly = cy + 58
for line in code_lines:
    d.text((px + 12, ly), line, font=font(MONO, 13), fill=INK2)
    ly += 22

# arrow
d.line((px + 6, cy + 178, cx + cw - 34, cy + 178), fill=(211, 206, 192), width=2)
d.polygon([(cx + cw - 30, cy + 178), (cx + cw - 40, cy + 173), (cx + cw - 40, cy + 183)], fill=EMERALD)
d.text((px + 14, cy + 158), "converted", font=font(REG, 12), fill=INK3)
d.text((cx + cw - 130, cy + 158), "as you type", font=font(REG, 12), fill=EMERALD)

# output block
d.rounded_rectangle((px, cy + 200, cx + cw - 26, cy + 304), radius=10, fill=CODE_BG, outline=LINE, width=1)
out_lines = [
    "id,name,address.city",
    "1,Ada,Seoul",
]
ly = cy + 212
for line in out_lines:
    d.text((px + 12, ly), line, font=font(MONO, 13), fill=INK2)
    ly += 22

# four numbers
cells = [("ROWS", "24"), ("COLUMNS", "9"), ("OUTPUT", "3.1 KB"), ("LINES", "25")]
cwid = (cw - 52 - 3 * 8) // 4
cx0 = px
for i, (label, value) in enumerate(cells):
    left = cx0 + i * (cwid + 8)
    d.rounded_rectangle((left, cy + 330, left + cwid, cy + 408), radius=9, fill=CODE_BG, outline=LINE, width=1)
    d.text((left + 9, cy + 340), label, font=font(BOLD, 8), fill=INK3)
    d.text((left + 9, cy + 360), value, font=font(BOLD, 20), fill=INK)

# notes strip
d.rounded_rectangle((px, cy + 428, cx + cw - 26, cy + 432), radius=2, fill=EMERALD_SOFT)
d.text((px, cy + 424), "Nested objects flattened into 2 dotted columns.", font=font(REG, 11), fill=INK3)

img.save(OUT)
print("wrote", OUT, img.size)
