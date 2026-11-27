"""Generate the 1200x630 OpenGraph image for Quote & SOW Kit."""
import os

from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
PAPER = (247, 246, 242)
INK = (17, 24, 39)
INK2 = (75, 85, 99)
INK3 = (107, 114, 128)
LINE = (228, 224, 214)
EMERALD = (5, 150, 105)
EMERALD_DARK = (4, 120, 87)
CARD = (255, 255, 255)

BOLD = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
REG = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"


def font(path, size):
    return ImageFont.truetype(path, size)


img = Image.new("RGB", (W, H), PAPER)
glow = Image.new("RGB", (W, H), PAPER)
gd = ImageDraw.Draw(glow)
gd.ellipse((700, 260, 1320, 800), fill=(226, 244, 236))
img = Image.blend(img, glow, 0.6)
d = ImageDraw.Draw(img)

x = 78
d.text((x, 108), "FREE TOOL  ·  NO SIGN-UP  ·  NOTHING UPLOADED", font=font(BOLD, 21), fill=EMERALD)
d.text((x, 158), "Quote and", font=font(BOLD, 84), fill=INK)
d.text((x, 250), "scope of work.", font=font(BOLD, 84), fill=INK)
d.text((x, 366), "One project, two documents:", font=font(REG, 29), fill=INK2)
d.text((x, 406), "a priced quote with a milestone schedule", font=font(REG, 29), fill=INK2)
d.text((x, 446), "and a SOW that stops scope creep.", font=font(REG, 29), fill=INK2)

# brand mark
d.rounded_rectangle((x, 512, x + 40, 552), radius=10, fill=INK)
d.text((x + 11, 520), "QS", font=font(BOLD, 17), fill=CARD)
d.text((x + 54, 520), "Quote & SOW Kit", font=font(BOLD, 24), fill=INK)

# ---- SOW document mock on the right ----
cx, cy, cw, ch = 742, 74, 396, 492
d.rounded_rectangle((cx + 12, cy + 14, cx + cw + 12, cy + ch + 14), radius=20, fill=(232, 229, 221))
d.rounded_rectangle((cx, cy, cx + cw, cy + ch), radius=20, fill=CARD, outline=LINE, width=2)

px = cx + 32
py = cy + 30
d.text((px, py), "STATEMENT OF WORK", font=font(BOLD, 12), fill=EMERALD_DARK)
d.text((px, py + 20), "Website redesign", font=font(BOLD, 21), fill=INK)
d.text((cx + cw - 32 - d.textlength("SOW-2026-014", font=font(REG, 13)), py + 2), "SOW-2026-014", font=font(REG, 13), fill=INK3)

d.line((px, py + 58, cx + cw - 32, py + 58), fill=LINE, width=2)

# parties
d.text((px, py + 72), "CLIENT", font=font(BOLD, 9), fill=INK3)
d.text((px, py + 86), "Northwind Digital Ltd.", font=font(BOLD, 13), fill=INK)
d.text((px + 190, py + 72), "PROVIDER", font=font(BOLD, 9), fill=INK3)
d.text((px + 190, py + 86), "Studio Nova", font=font(BOLD, 13), fill=INK)

# section label + bullet lines
sy = py + 124
def section(y, label, rows):
    d.text((px, y), label, font=font(BOLD, 9), fill=EMERALD_DARK)
    yy = y + 16
    for w in rows:
        d.ellipse((px + 1, yy + 4, px + 5, yy + 8), fill=INK3)
        d.rounded_rectangle((px + 12, yy + 2, px + 12 + w, yy + 8), radius=3, fill=(226, 232, 240))
        yy += 15
    return yy

sy = section(sy, "2.  SCOPE OF WORK", [300, 260, 284])
sy = section(sy + 8, "3.  NOT INCLUDED", [246, 208])

# milestone table
ty = sy + 12
d.text((px, ty), "6.  TIMELINE & MILESTONES", font=font(BOLD, 9), fill=EMERALD_DARK)
ty += 16
d.line((px, ty, cx + cw - 32, ty), fill=INK, width=1)
ty += 8
for name, when, pct, amt in (
    ("Deposit", "On signing", "30 %", "$1,260.00"),
    ("Midpoint", "Design approved", "40 %", "$1,680.00"),
    ("Final delivery", "On handover", "30 %", "$1,260.00"),
):
    d.text((px, ty), name, font=font(BOLD, 12), fill=INK)
    d.text((px, ty + 14), when, font=font(REG, 11), fill=INK3)
    d.text((px + 208, ty + 1), pct, font=font(REG, 12), fill=INK2)
    d.text((cx + cw - 32 - d.textlength(amt, font=font(BOLD, 12)), ty + 1), amt, font=font(BOLD, 12), fill=INK)
    ty += 36
    d.line((px, ty - 6, cx + cw - 32, ty - 6), fill=(238, 240, 243), width=1)

d.line((px, ty + 4, cx + cw - 32, ty + 4), fill=INK, width=2)
d.text((px, ty + 12), "PROJECT TOTAL", font=font(BOLD, 11), fill=INK)
d.text((cx + cw - 32 - d.textlength("$4,200.00", font=font(BOLD, 16)), ty + 9), "$4,200.00", font=font(BOLD, 16), fill=EMERALD_DARK)

# signature rule
d.line((px, cy + ch - 44, px + 140, cy + ch - 44), fill=INK3, width=1)
d.line((cx + cw - 172, cy + ch - 44, cx + cw - 32, cy + ch - 44), fill=INK3, width=1)
d.text((px, cy + ch - 38), "Client signature", font=font(REG, 10), fill=INK3)
d.text((cx + cw - 172, cy + ch - 38), "Provider signature", font=font(REG, 10), fill=INK3)

# emerald rule under the headline, as a quiet accent
d.rounded_rectangle((x + 2, 344, x + 300, 350), radius=3, fill=EMERALD)

out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "img", "og-image.png")
img.save(out, optimize=True)
print("wrote", out, os.path.getsize(out), "bytes")
