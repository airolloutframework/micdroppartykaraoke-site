# MicDrop Party Karaoke site: make the 1200x630 share image, public/og-image.png.
#   python tools/make-share-image.py C:\micdropparty [output.png] [song label]
# Needs Pillow, and the icon and hero poster from the app repo. Fonts come from tools/fonts/.
# Apps and search engines keep share images for a long time: when the picture changes, raise the number in
# content/site.json "shareImage" (/og-image.png?v=3), then run node build.mjs.
import sys, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

app = sys.argv[1] if len(sys.argv) > 1 else r"C:\micdropparty"
here = os.path.dirname(os.path.abspath(__file__))
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, "..", "public", "og-image.png")
songs = sys.argv[3] if len(sys.argv) > 3 else "500+ songs"
NAVY = (15, 23, 42)
icon = Image.open(os.path.join(app, "assets", "app-icon-1.jpeg")).convert("RGB")
poster = Image.open(os.path.join(app, "video", "out", "website", "hero-poster.jpg")).convert("RGB")

W, H = 1200, 630
og = Image.new("RGB", (W, H), NAVY)
ph = poster.resize((round(H * poster.width / poster.height), H), Image.LANCZOS)
og.paste(ph, (W - ph.width + 160, 0))
fade = Image.new("L", (W, H), 0)
d = ImageDraw.Draw(fade)
for x in range(W):
    a = 255 if x < 420 else max(0, int(255 - (x - 420) * 255 / 520))
    d.line([(x, 0), (x, H)], fill=max(a, 70))
og = Image.composite(Image.new("RGB", (W, H), NAVY), og, fade)
glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse((52, 132, 352, 432), fill=(34, 228, 255, 110))
glow = glow.filter(ImageFilter.GaussianBlur(28))
og.paste(glow, (0, 0), glow)
ic = icon.resize((280, 280), Image.LANCZOS)
mask = Image.new("L", (280, 280), 0); ImageDraw.Draw(mask).ellipse((0, 0, 279, 279), fill=255)
og.paste(ic, (62, 142), mask)
fonts = os.path.join(here, "fonts")
def font(name, size, wght):
    f = ImageFont.truetype(os.path.join(fonts, name), size)
    try: f.set_variation_by_axes([wght] if name.startswith("Unbounded") else [14, wght])
    except Exception: pass
    return f
D = ImageDraw.Draw(og)
D.text((380, 150), "MicDrop", font=font("Unbounded.ttf", 84, 900), fill=(255, 210, 122))
D.text((384, 250), "Party Karaoke", font=font("Unbounded.ttf", 52, 800), fill=(255, 255, 255))
D.text((386, 336), "The karaoke party app for any room", font=font("Inter.ttf", 34, 600), fill=(201, 210, 227))
chips = [songs, "Roulette", "Showdown", "Party Rooms"]
x = 386
for i, c in enumerate(chips):
    fnt = font("Inter.ttf", 24, 700)
    tw = D.textlength(c, font=fnt)
    col = [(217, 155, 38), (255, 43, 214), (34, 228, 255), (139, 92, 246)][i]
    D.rounded_rectangle((x, 410, x + tw + 32, 456), 23, outline=col, width=3, fill=(15, 23, 42))
    D.text((x + 16, 419), c, font=fnt, fill=(255, 255, 255))
    x += tw + 46
D.text((386, 520), "micdroppartykaraoke.com", font=font("Inter.ttf", 26, 600), fill=(255, 210, 122))
og.save(out, optimize=True)
print(f"share image written: {os.path.abspath(out)}, {os.path.getsize(out):,} bytes")
