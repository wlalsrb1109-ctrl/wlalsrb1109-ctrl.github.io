"""Build assets/img/og-image.png (1200x630) for the Contract & NDA Kit."""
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
W, H = 1200, 630

img = Image.new("RGB", (W, H), PAPER)
d = ImageDraw.Draw(img)
d.rectangle((0, 0, W, 10), fill=INDIGO)
d.rectangle((760, 0, W, H), fill=INDIGO_SOFT)

d.text((64, 66), "CONTRACT & NDA KIT  ·  FREE TOOL", font=ImageFont.truetype(FONT_B, 15), fill=INDIGO_MID)
d.text((62, 104), "Freelance", font=ImageFont.truetype(FONT_B, 66), fill=INK)
d.text((62, 178), "Contract & NDA", font=ImageFont.truetype(FONT_B, 66), fill=INDIGO)
d.text((64, 268), "Fourteen clauses, a deposit that adds up,", font=ImageFont.truetype(FONT, 22), fill=INK2)
d.text((64, 300), "and a matching NDA — printed as a clean PDF.", font=ImageFont.truetype(FONT, 22), fill=INK2)

for i, line in enumerate(("Services agreement with 14 numbered clauses",
                          "Mutual or one-way NDA from the same parties",
                          "Print to A4 or US Letter · nothing uploaded")):
    y = 372 + i * 34
    d.ellipse((66, y + 8, 76, y + 18), fill=INDIGO_MID)
    d.text((90, y), line, font=ImageFont.truetype(FONT, 17), fill=INK2)

# document mock
x, y, w, h = 800, 120, 320, 400
d.rounded_rectangle((x, y, x + w, y + h), radius=10, fill=CARD, outline=LINE, width=2)
d.rectangle((x, y, x + w, y + 54), fill=INDIGO)
d.text((x + 20, y + 16), "FREELANCE SERVICES", font=ImageFont.truetype(FONT_B, 13), fill=(255, 255, 255))
d.text((x + 20, y + 34), "AGREEMENT", font=ImageFont.truetype(FONT_B, 13), fill=(215, 214, 255))
lines = [(0.55, True), (0.82, False), (0.74, False), (0.6, False), (0.9, False), (0.5, False),
         (0.86, False), (0.7, False), (0.44, False)]
yy = y + 74
for width, bold in lines:
    if bold:
        d.rounded_rectangle((x + 20, yy, x + 20 + int(w * 0.3), yy + 8), radius=4, fill=(199, 205, 225))
        yy += 16
    d.rounded_rectangle((x + 20, yy, x + 20 + int((w - 40) * width), yy + 5), radius=2, fill=(226, 229, 236))
    yy += 16
d.line((x + 20, y + h - 54, x + w - 20, y + h - 54), fill=LINE, width=1)
d.text((x + 20, y + h - 44), "Name ______   Signature ______", font=ImageFont.truetype(FONT, 11), fill=INK3)
d.text((x + 20, y + h - 26), "Template · not legal advice", font=ImageFont.truetype(FONT, 10), fill=(156, 163, 175))

# badge
d.rounded_rectangle((64, 500, 300, 556), radius=12, fill=INDIGO)
d.text((86, 517), "Free · no account", font=ImageFont.truetype(FONT_B, 18), fill=(255, 255, 255))

d.line((62, H - 44, W - 62, H - 44), fill=LINE, width=1)
d.text((64, H - 34), "wlalsrb1109-ctrl.github.io/freelance-contract-kit", font=ImageFont.truetype(FONT, 12), fill=INK3)

os.makedirs("assets/img", exist_ok=True)
img.save("assets/img/og-image.png", quality=93)
print("wrote assets/img/og-image.png", img.size)
