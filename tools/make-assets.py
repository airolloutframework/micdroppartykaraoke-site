# MicDrop Party Karaoke site: make icons, share image and posters from the app repo's assets.
# Run once when the icon or posters change:  python tools/make-assets.py C:\micdropparty
# Needs Pillow. Writes into public/ (committed). Fonts for the share image come from tools/fonts/.
import sys, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

app = sys.argv[1] if len(sys.argv) > 1 else r"C:\micdropparty"
here = os.path.dirname(os.path.abspath(__file__))
pub = os.path.join(here, "..", "public")
img = os.path.join(pub, "img")
os.makedirs(img, exist_ok=True)
NAVY = (15, 23, 42)

icon = Image.open(os.path.join(app, "assets", "app-icon-1.jpeg")).convert("RGB")

# Favicons and app icons
icon.save(os.path.join(pub, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)])
for size, name in [(180, "apple-touch-icon.png"), (192, "icon-192.png"), (512, "icon-512.png")]:
    icon.resize((size, size), Image.LANCZOS).save(os.path.join(pub, name), optimize=True)
# Maskable: the round icon sits inside the 80% safe zone on navy
m = Image.new("RGB", (512, 512), NAVY)
inner = icon.resize((400, 400), Image.LANCZOS)
m.paste(inner, (56, 56))
m.save(os.path.join(pub, "icon-maskable-512.png"), optimize=True)
# Logo for the header and schema, plus the press kit downloads
for size in (80, 160, 320, 560):
    icon.resize((size, size), Image.LANCZOS).save(os.path.join(img, f"icon-{size}.webp"), quality=86)
icon.resize((1024, 1024), Image.LANCZOS).save(os.path.join(pub, "press", "micdrop-party-karaoke-icon-1024.png") if os.path.isdir(os.path.join(pub, "press")) else os.path.join(img, "micdrop-party-karaoke-icon-1024.png"), optimize=True)
icon.resize((512, 512), Image.LANCZOS).save(os.path.join(img, "logo-512.png"), optimize=True)

# Hero poster (local copy for a fast first paint; the video itself streams from Azure)
poster = Image.open(os.path.join(app, "video", "out", "website", "hero-poster.jpg")).convert("RGB")
for w in (720, 1280, 1920):
    poster.resize((w, round(w * poster.height / poster.width)), Image.LANCZOS).save(os.path.join(img, f"hero-poster-{w}.webp"), quality=72)

# Guide posters
gdir = os.path.join(app, "src", "assets", "guides")
for f in sorted(os.listdir(gdir)):
    if not f.endswith(".jpg"): continue
    base = f[:-4].replace("MicDrop-Party-Karaoke-", "guide-").lower()
    p = Image.open(os.path.join(gdir, f)).convert("RGB")
    p.resize((960, round(960 * p.height / p.width)), Image.LANCZOS).save(os.path.join(img, base + ".webp"), quality=74)
    p.save(os.path.join(img, base + ".jpg"), quality=82, optimize=True)

# Share image 1200x630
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
chips = ["300+ songs", "Roulette", "Showdown", "Party Rooms"]
x = 386
for i, c in enumerate(chips):
    fnt = font("Inter.ttf", 24, 700)
    tw = D.textlength(c, font=fnt)
    col = [(217, 155, 38), (255, 43, 214), (34, 228, 255), (139, 92, 246)][i]
    D.rounded_rectangle((x, 410, x + tw + 32, 456), 23, outline=col, width=3, fill=(15, 23, 42))
    D.text((x + 16, 419), c, font=fnt, fill=(255, 255, 255))
    x += tw + 46
D.text((386, 520), "micdroppartykaraoke.com", font=font("Inter.ttf", 26, 600), fill=(255, 210, 122))
og.save(os.path.join(pub, "og-image.png"), optimize=True)
print("assets written")
