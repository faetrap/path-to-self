"""Build the link-preview image (1200x630) and favicons from the site's own
figure art and Day Roman. Usage:
python3 -I og-image.py <figure.webp> <DayRoman.ttf> <public_dir>"""
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

fig_path, font_path, out = sys.argv[1:4]
BG = (243, 232, 218)
INK = (59, 44, 34)
GOLD = (100, 74, 27)

# --- 1200x630 preview: figure on the right, title on the left ---
W, H = 1200, 630
card = Image.new('RGB', (W, H), BG)
fig = Image.open(fig_path).convert('RGBA')
fh = 700
fw = round(fig.width * fh / fig.height)
fig = fig.resize((fw, fh), Image.LANCZOS)
card.paste(fig, (W - fw // 2 - 330, (H - fh) // 2 + 20), fig)
# soft paper wash behind the text so it reads over the aura's edge
wash = Image.new('L', (W, H), 0)
ImageDraw.Draw(wash).rectangle([0, 0, 520, H], fill=235)
wash = wash.filter(ImageFilter.GaussianBlur(70))
card = Image.composite(Image.new('RGB', (W, H), BG), card, wash)
d = ImageDraw.Draw(card)
big = ImageFont.truetype(font_path, 132)
small_it = ImageFont.truetype(font_path, 74)
d.text((72, 150), 'Path', font=big, fill=INK)
d.text((76, 318), 'to', font=small_it, fill=GOLD)
d.text((170, 278), 'Self', font=big, fill=INK)
body = ImageFont.truetype(font_path, 30)
d.text((76, 460), 'An interactive journey through the chakras', font=body, fill=(84, 68, 58))
card.save(f'{out}/og-image.jpg', quality=88, optimize=True)

# --- favicon: a glowing orb on parchment, readable at 16px ---
def icon(size):
    s = size * 4
    # Paint on solid parchment (blurring colour into transparency turns the
    # glow grey), then cut the circle out with an alpha mask.
    im = Image.new('RGB', (s, s), BG)
    glow = Image.new('L', (s, s), 0)
    ImageDraw.Draw(glow).ellipse([s * .2, s * .2, s * .8, s * .8], fill=255)
    glow = glow.filter(ImageFilter.GaussianBlur(s * .09))
    im = Image.composite(Image.new('RGB', (s, s), (226, 164, 84)), im, glow)
    dr = ImageDraw.Draw(im)
    dr.ellipse([s * .37, s * .37, s * .63, s * .63], fill=(255, 249, 236))
    dr.ellipse([s * .03, s * .03, s * .97, s * .97], outline=GOLD, width=max(2, s // 32))
    mask = Image.new('L', (s, s), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, s - 1, s - 1], fill=255)
    im = im.convert('RGBA')
    im.putalpha(mask)
    return im.resize((size, size), Image.LANCZOS)

icon(180).convert('RGB').save(f'{out}/apple-touch-icon.png')
icon(64).save(f'{out}/favicon.png')
print('ok')
