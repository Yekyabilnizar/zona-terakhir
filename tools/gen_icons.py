# Icons, Android launcher/splash images and Play Store graphics for Zona Terakhir (original art, drawn with PIL).
# python3 tools/gen_icons.py  -> icons/*, .github/android/res/*, store/*
import os, math
from PIL import Image, ImageDraw, ImageFilter, ImageFont
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GOLD, CYAN = (242, 196, 78), (90, 200, 240)

def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

def scene(W, H, safe=1.0, ox=0.5):
    """Sunset sky, sun, two mountain ridges, the island, a shrinking zone ring and a crosshair."""
    S = 4  # supersample
    w, h = W * S, H * S
    im = Image.new('RGB', (w, h))
    d = ImageDraw.Draw(im)
    for y in range(h):
        t = y / h
        c = lerp((18, 40, 44), (64, 70, 60), t / 0.45) if t < 0.45 else lerp((64, 70, 60), (226, 120, 44), (t - 0.45) / 0.55)
        d.line([(0, y), (w, y)], fill=c)
    m = min(w, h) * safe
    cx, cy = w * ox, h / 2
    # sun glow
    glow = Image.new('L', (w, h), 0); gd = ImageDraw.Draw(glow)
    gd.ellipse([cx - m * 0.30, cy + m * 0.02 - m * 0.30, cx + m * 0.30, cy + m * 0.02 + m * 0.30], fill=255)
    glow = glow.filter(ImageFilter.GaussianBlur(m * 0.12))
    im.paste(Image.new('RGB', (w, h), (255, 190, 90)), (0, 0), glow.point(lambda v: int(v * 0.55)))
    d = ImageDraw.Draw(im)
    d.ellipse([cx - m * 0.13, cy + m * 0.1 - m * 0.13, cx + m * 0.13, cy + m * 0.1 + m * 0.13], fill=(255, 214, 130))
    # ridges
    def ridge(base, amp, col, ph):
        pts = [(0, h)]
        for i in range(0, 101):
            x = w * i / 100
            yy = base - amp * (0.55 * math.sin(i / 100 * 6.3 * 1.3 + ph) + 0.45 * abs(math.sin(i / 100 * 6.3 * 0.7 + ph * 2)))
            pts.append((x, yy))
        pts.append((w, h)); d.polygon(pts, fill=col)
    ridge(cy + m * 0.22, m * 0.16, (52, 52, 44), 0.6)
    ridge(cy + m * 0.30, m * 0.10, (22, 30, 24), 2.1)
    # zone ring (outer blue glow + crisp ring) and crosshair
    ring = Image.new('L', (w, h), 0); rd = ImageDraw.Draw(ring)
    R = m * 0.31
    rd.ellipse([cx - R, cy - R, cx + R, cy + R], outline=255, width=int(m * 0.035))
    im.paste(Image.new('RGB', (w, h), CYAN), (0, 0), ring.filter(ImageFilter.GaussianBlur(m * 0.02)))
    d = ImageDraw.Draw(im)
    d.ellipse([cx - R, cy - R, cx + R, cy + R], outline=GOLD, width=int(m * 0.026))
    L, g, tk = m * 0.17, m * 0.05, int(m * 0.022)
    for (x0, y0, x1, y1) in [(cx - L, cy, cx - g, cy), (cx + g, cy, cx + L, cy), (cx, cy - L, cx, cy - g), (cx, cy + g, cx, cy + L)]:
        d.line([(x0, y0), (x1, y1)], fill=(250, 250, 245), width=tk)
    d.ellipse([cx - tk * 0.9, cy - tk * 0.9, cx + tk * 0.9, cy + tk * 0.9], fill=(255, 80, 60))
    return im.resize((W, H), Image.LANCZOS)

def font(sz):
    for f in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf']:
        if os.path.exists(f): return ImageFont.truetype(f, sz)
    return ImageFont.load_default()

def rounded(im, r):
    mask = Image.new('L', im.size, 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, im.size[0] - 1, im.size[1] - 1], r, fill=255)
    out = Image.new('RGBA', im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), mask); return out

def circle(im):
    mask = Image.new('L', im.size, 0); ImageDraw.Draw(mask).ellipse([0, 0, im.size[0] - 1, im.size[1] - 1], fill=255)
    out = Image.new('RGBA', im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), mask); return out

def save(im, *p):
    path = os.path.join(ROOT, *p); os.makedirs(os.path.dirname(path), exist_ok=True); im.save(path); print(path, im.size)

base = scene(1024, 1024)
# web / PWA icons (full bleed square; maskable keeps the art inside the 80 % safe zone)
save(base.resize((512, 512), Image.LANCZOS), 'icons', 'icon-512.png')
save(base.resize((192, 192), Image.LANCZOS), 'icons', 'icon-192.png')
save(base.resize((180, 180), Image.LANCZOS), 'icons', 'apple-touch-icon.png')
save(scene(512, 512, 0.8), 'icons', 'maskable-512.png')
# Android launcher icons
for name, px in [('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)]:
    sq = base.resize((px, px), Image.LANCZOS)
    save(rounded(sq, px * 0.18), '.github', 'android', 'res', 'mipmap-' + name, 'ic_launcher.png')
    save(circle(sq), '.github', 'android', 'res', 'mipmap-' + name, 'ic_launcher_round.png')
    fg = px * 108 // 48   # adaptive icon layer: 108 dp, art inside the middle 66 dp
    save(scene(fg, fg, 0.66), '.github', 'android', 'res', 'mipmap-' + name, 'ic_launcher_foreground.png')
# splash: dark field, logo and title in the middle (any crop of it works)
sp = Image.new('RGB', (2732, 2732), (20, 26, 22))
logo = circle(scene(560, 560)); sp.paste(logo, (1366 - 280, 1366 - 380), logo)
d = ImageDraw.Draw(sp); f = font(120)
t = 'ZONA TERAKHIR'; tw = d.textlength(t, font=f); d.text((1366 - tw / 2, 1366 + 230), t, font=f, fill=GOLD)
save(sp, '.github', 'android', 'splash.png')
# Play Store: 512 icon (no transparency) and the 1024x500 feature graphic
save(base.resize((512, 512), Image.LANCZOS), 'store', 'icon-512.png')
fgph = scene(1024, 500, 1.0, 0.74); fd = ImageDraw.Draw(fgph)
f1, f2 = font(78), font(30)
fd.text((60, 150), 'ZONA', font=f1, fill=(250, 248, 240)); fd.text((60, 235), 'TERAKHIR', font=f1, fill=GOLD)
fd.text((62, 335), 'Battle royale 3D offline', font=f2, fill=(240, 236, 226))
save(fgph, 'store', 'feature-1024x500.png')
