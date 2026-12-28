# MicDrop Party Karaoke site: make icons, share image and posters from the app repo's assets.
# Run once when the icon or posters change:  python tools/make-assets.py C:\micdropparty
# Needs Pillow. Writes into public/ (committed).
import sys, os, runpy
from PIL import Image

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

# Share image 1200x630: its own script, so it can be remade without touching the icons
sys.argv = ["make-share-image.py", app]
runpy.run_path(os.path.join(here, "make-share-image.py"))
print("assets written")
