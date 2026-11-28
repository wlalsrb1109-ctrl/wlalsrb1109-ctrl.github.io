"""Make the 1200x630 Open Graph image for the Pro pack page from the 1280x720 cover."""
from PIL import Image

src = Image.open("pro-bundle/listing/product-cover-1280x720.png").convert("RGB")
W, H = 1200, 630
# scale to cover 1200x630 then centre-crop
scale = max(W / src.width, H / src.height)
img = src.resize((round(src.width * scale), round(src.height * scale)), Image.LANCZOS)
left = (img.width - W) // 2
top = (img.height - H) // 2
img = img.crop((left, top, left + W, top + H))
img.save("assets/img/pro-og.png", quality=92)
print("wrote assets/img/pro-og.png", img.size)
