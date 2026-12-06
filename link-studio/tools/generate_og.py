"""Generate the 1200x630 OpenGraph image for Link Studio.

    python3 link-studio/tools/generate_og.py

Needs Pillow and the Liberation fonts. The QR code in the card is a real one:
if the `qrcode` package is installed it is generated from the tool's own
address, so the shared image can be scanned. Without it, a deterministic
placeholder pattern is drawn instead.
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

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                   "assets", "img", "og-link-studio.png")

TARGET = ("https://wlalsrb1109-ctrl.github.io/link-studio/"
          "?utm_source=share_card&utm_medium=og&utm_campaign=launch")


def font(path, size):
    return ImageFont.truetype(path, size)


def qr_image(size, border=2):
    """A real QR code if the library is available, else a fixed pattern."""
    try:
        import qrcode  # noqa: PLC0415 - optional at build time
    except ImportError:
        qr = Image.new("RGB", (size, size), CARD)
        draw = ImageDraw.Draw(qr)
        draw.rectangle((0, 0, size - 1, size - 1), outline=INK, width=2)
        return qr

    code = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M,
                         box_size=1, border=border)
    code.add_data(TARGET)
    code.make(fit=True)
    matrix = code.get_matrix()
    modules = len(matrix)
    scale = max(1, size // modules)
    image = Image.new("RGB", (modules * scale, modules * scale), CARD)
    draw = ImageDraw.Draw(image)
    for r, row in enumerate(matrix):
        for c, dark in enumerate(row):
            if dark:
                draw.rectangle((c * scale, r * scale, (c + 1) * scale - 1, (r + 1) * scale - 1),
                               fill=INK)
    return image.resize((modules * scale, modules * scale), Image.NEAREST)


img = Image.new("RGB", (W, H), PAPER)
draw = ImageDraw.Draw(img)

glow = Image.new("RGB", (W, H), PAPER)
gdraw = ImageDraw.Draw(glow)
gdraw.ellipse((700, 320, 1360, 900), fill=(226, 244, 235))
img = Image.blend(img, glow, 0.5)
draw = ImageDraw.Draw(img)

x = 76
draw.text((x, 88), "FREE  ·  NO SIGN-UP  ·  NOTHING UPLOADED", font=font(BOLD, 20), fill=EMERALD)

HEAD_LINES = ["Campaign links", "GA4 reads, and", "the QR to carry it."]
HEAD_MAX = 600
head_size = 58
while head_size > 40:
    probe = font(BOLD, head_size)
    if max(draw.textlength(line, font=probe) for line in HEAD_LINES) <= HEAD_MAX:
        break
    head_size -= 2
head_font = font(BOLD, head_size)
head_y = 138
line_h = int(head_size * 1.12)
for i, line in enumerate(HEAD_LINES):
    line_y = head_y + i * line_h
    width = draw.textlength(line, font=head_font)
    if i == len(HEAD_LINES) - 1:
        # a rule under the last line, the way the page underlines the point
        draw.rectangle((x, line_y + head_size * 1.06, x + width, line_y + head_size * 1.06 + 4),
                       fill=EMERALD)
    draw.text((x, line_y), line, font=head_font, fill=INK)

draw.text((x, 400), "Six UTM fields, a check for the mistakes that hide", font=font(REG, 22), fill=INK2)
draw.text((x, 432), "traffic, and a printable QR code — all in the tab.", font=font(REG, 22), fill=INK2)

draw.rounded_rectangle((x, 508, x + 44, 552), radius=11, fill=INK)
draw.text((x + 13, 519), "LS", font=font(BOLD, 17), fill=CARD)
draw.text((x + 58, 516), "Link Studio", font=font(BOLD, 25), fill=INK)
draw.text((x + 58, 548), "wlalsrb1109-ctrl.github.io/link-studio", font=font(REG, 15), fill=INK3)

# ---- the specimen card ----
cx, cy, cw, ch = 704, 84, 420, 470
draw.rounded_rectangle((cx + 14, cy + 16, cx + cw + 14, cy + ch + 16), radius=18, fill=(230, 227, 219))
draw.rounded_rectangle((cx, cy, cx + cw, cy + ch), radius=18, fill=CARD, outline=LINE, width=2)

px = cx + 26
draw.text((px, cy + 24), "THE FINISHED LINK", font=font(BOLD, 11), fill=INK3)
draw.rounded_rectangle((px, cy + 46, cx + cw - 26, cy + 150), radius=10, fill=CODE_BG, outline=LINE, width=1)
url_lines = [
    "northline.studio/winter?",
    "utm_source=instagram",
    "&utm_medium=paid_social",
    "&utm_campaign=winter_sale_2026",
]
ly = cy + 57
for i, line in enumerate(url_lines):
    draw.text((px + 12, ly), line, font=font(MONO, 13), fill=EMERALD if i else INK2)
    ly += 22

# arrow between the link and the code
draw.line((px + 8, cy + 176, cx + cw - 44, cy + 176), fill=(211, 206, 192), width=2)
draw.polygon([(cx + cw - 38, cy + 176), (cx + cw - 48, cy + 171), (cx + cw - 48, cy + 181)], fill=EMERALD)
draw.text((px + 12, cy + 156), "encoded in the tab", font=font(REG, 12), fill=INK3)

qr = qr_image(238, border=2)
img.paste(qr, (cx + (cw - qr.width) // 2, cy + 196))
draw.text((cx + cw // 2 - 21, cy + 436), "scan it", font=font(REG, 13), fill=INK3)

img.save(OUT)
print("wrote", OUT, img.size)
