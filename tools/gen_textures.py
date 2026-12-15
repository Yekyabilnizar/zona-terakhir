# Generates the HD surface textures in assets/tex/ (tileable, procedural).
# Run: python3 tools/gen_textures.py   (needs numpy + Pillow)
# Layouts match the small canvas textures in js/core.js (scaled x8), so UVs and repeats stay the same.
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SC = int(os.environ.get('TEX_SCALE', '1'))   # 1 = 1024 px set (phones), 2 = 2048 px set (PC / Ultra) in assets/tex/hd
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'tex', 'hd' if SC > 1 else '')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(9)


def fnoise(n, beta=2.0, seed=None):
    """Tileable 1/f^beta noise in [0,1]."""
    r = np.random.default_rng(seed) if seed is not None else rng
    w = r.standard_normal((n, n))
    f = np.fft.fft2(w)
    ky = np.fft.fftfreq(n)[:, None]
    kx = np.fft.fftfreq(n)[None, :]
    k = np.sqrt(kx * kx + ky * ky)
    k[0, 0] = 1
    f /= k ** (beta / 2)
    f[0, 0] = 0
    out = np.real(np.fft.ifft2(f))
    out -= out.min()
    out /= out.max()
    return out


def save(name, rgb, q=88):
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(os.path.join(OUT, name + '.jpg'), quality=q, optimize=True, progressive=True)


def normal_from_height(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    nz = np.ones_like(h)
    l = np.sqrt(dx * dx + dy * dy + nz * nz)
    return np.stack([(-dx / l) * 0.5 + 0.5, (dy / l) * 0.5 + 0.5, nz / l * 0.5 + 0.5], -1) * 255


def wrap_lines(draw, n, segs, fill, width):
    for (x0, y0, x1, y1) in segs:
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                draw.line((x0 + ox, y0 + oy, x1 + ox, y1 + oy), fill=fill, width=width)


# ---------- grass / ground ----------
def grass():
    n = 1024 * SC
    big = fnoise(n, 2.6, 1)
    mid = fnoise(n, 1.6, 2)
    fine = fnoise(n, 0.6, 3)
    c1 = np.array([92, 122, 68.0]); c2 = np.array([118, 140, 80.0]); c3 = np.array([132, 128, 86.0])
    t = big[..., None]
    col = c1 * (1 - t) + c2 * t
    dry = np.clip((mid - 0.62) * 4, 0, 1)[..., None]
    col = col * (1 - dry * 0.5) + c3 * dry * 0.5
    col *= (0.82 + fine[..., None] * 0.36)
    img = Image.fromarray(np.clip(col, 0, 255).astype(np.uint8))
    hmap = Image.new('L', (n, n), 0)
    d = ImageDraw.Draw(img, 'RGBA'); dh = ImageDraw.Draw(hmap)
    r = np.random.default_rng(4)
    for _ in range(52000 * SC * SC):
        x, y = r.uniform(0, n, 2)
        l = r.uniform(6, 18) * SC; a = r.uniform(-0.55, 0.55) - np.pi / 2
        x1, y1 = x + np.cos(a) * l, y + np.sin(a) * l
        shade = r.choice([0, 1, 2, 3])
        c = [(58, 86, 40, 120), (124, 156, 88, 110), (150, 160, 102, 80), (84, 116, 56, 120)][shade]
        wrap_lines(d, n, [(x, y, x1, y1)], c, 2 * SC)
        wrap_lines(dh, n, [(x, y, x1, y1)], int(80 + shade * 40), 2 * SC)
    # small stones / dirt specks
    for _ in range(1600 * SC * SC):
        x, y = r.uniform(0, n, 2); s = r.uniform(1.5, 3.5) * SC; v = int(r.uniform(95, 140))
        d.ellipse((x - s, y - s * 0.7, x + s, y + s * 0.7), fill=(v, v - 8, v - 20, 150))
    g = np.asarray(img).astype(float)
    g *= (np.array([102, 128, 76.0]) / g.reshape(-1, 3).mean(0))[None, None, :] * 1.02   # keep the old mean tone (ground vertex colours multiply it)
    save('grass', g)
    h = np.asarray(hmap.filter(ImageFilter.GaussianBlur(1.2))).astype(float) / 255
    save('grass_n', normal_from_height(h + fine * 0.4, 2.2))


# ---------- asphalt ----------
def asphalt():
    n = 1024 * SC
    base = fnoise(n, 1.8, 5)
    fine = rng.random((n, n))
    v = 70 + base * 18 + (fine - 0.5) * 22
    agg = rng.random((n, n))
    v = np.where(agg > 0.985, v + 38, v)          # light aggregate
    v = np.where(agg < 0.02, v - 22, v)           # dark pits
    img = Image.fromarray(np.clip(np.stack([v, v + 1, v + 4], -1), 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
    d = ImageDraw.Draw(img, 'RGBA')
    r = np.random.default_rng(6)
    for _ in range(14):    # tar patches
        x, y = r.uniform(0, n, 2); w, h = r.uniform(30, 120, 2)
        d.ellipse((x, y, x + w, y + h), fill=(40, 40, 42, 16))
    for _ in range(10):    # hairline cracks
        x, y = r.uniform(0, n, 2); pts = [(x, y)]
        for _ in range(int(r.uniform(6, 14))):
            x += r.uniform(-14, 14); y += r.uniform(4, 16); pts.append((x, y))
        d.line(pts, fill=(28, 28, 30, 140), width=1)
    a = np.asarray(img).astype(float)
    # scale to the old mean (#4a4c50 with dark/light specks) so the road materials keep their tone
    a *= 74.0 / a.mean()
    save('asphalt', a)
    h = (base * 0.5 + fine * 0.5)
    save('asphalt_n', normal_from_height(h, 1.6))


# ---------- concrete-like panel noise helper ----------
def panel(n, base_rgb, var, seed):
    nz = fnoise(n, 1.4, seed)
    fine = np.random.default_rng(seed + 50).random((n, n))
    rgb = np.array(base_rgb, float)[None, None, :] * (1 + (nz[..., None] - 0.5) * var + (fine[..., None] - 0.5) * var * 0.5)
    return rgb


def wall():
    n = 1024 * SC; s = n / 128
    a = panel(n, (223, 226, 227), 0.08, 7)
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(img, 'RGBA')
    d.rectangle((0, 62 * s, n, 64 * s), fill=(90, 100, 110, 70)); d.rectangle((62 * s, 0, 64 * s, n), fill=(90, 100, 110, 70))
    d.rectangle((0, 63 * s - 1, n, 63 * s), fill=(255, 255, 255, 60))
    for y0 in range(0, n, n // 2):    # faint vertical streaks of weathering under seams
        for x in np.random.default_rng(8).uniform(0, n, 40):
            d.line((x, y0 + 64 * s, x + 1, y0 + 64 * s + 60), fill=(140, 140, 135, 6), width=6)
    d.rectangle((0, n - 12 * s, n, n), fill=(142, 150, 157, 255))
    d.rectangle((0, n - 12 * s, n, n - 12 * s + 3), fill=(110, 118, 125, 255))
    save('wall', np.asarray(img))


def brick():
    n = 1024 * SC; s = n / 128
    a = panel(n, (92, 100, 108), 0.12, 9)
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(img, 'RGBA')
    for x in range(0, 128, 32):
        d.rectangle((x * s, 0, x * s + 2 * s, n), fill=(25, 28, 32, 128))
        d.rectangle((x * s + 2 * s, 0, x * s + 2 * s + 2, n), fill=(150, 160, 170, 60))
    d.rectangle((0, 18 * s, n, 20 * s), fill=(160, 215, 235, 150))
    d.rectangle((0, n - 12 * s, n, n), fill=(62, 68, 74, 255))
    save('brick', np.asarray(img))


def floor():
    n = 1024 * SC; s = n / 128
    a = panel(n, (179, 175, 167), 0.1, 11)
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(img, 'RGBA')
    for x in range(0, 128, 32):
        d.rectangle((x * s, 0, x * s + s * 0.8, n), fill=(0, 0, 0, 34)); d.rectangle((0, x * s, n, x * s + s * 0.8), fill=(0, 0, 0, 34))
    save('floor', np.asarray(img))


def roof():
    n = 1024 * SC; s = n / 128
    a = panel(n, (139, 143, 147), 0.1, 12)
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(img, 'RGBA')
    for y in range(6, 128 - 6, 20):
        for x in range(6, 128 - 6, 29):
            X, Y, W, H = x * s, y * s, 26 * s, 17 * s
            d.rectangle((X - 2, Y - 2, X + W + 2, Y + H + 2), fill=(190, 194, 198, 255))   # aluminium frame
            d.rectangle((X, Y, X + W, Y + H), fill=(40, 56, 74, 255))
            for cy in range(6):
                for cx in range(10):
                    cxp, cyp = X + cx * W / 10, Y + cy * H / 6
                    d.rectangle((cxp + 1.5, cyp + 1.5, cxp + W / 10 - 1.5, cyp + H / 6 - 1.5), fill=(36, 52, 72 + (cx + cy) % 3 * 4, 255))
            d.line((X, Y, X + W, Y + H * 0.4), fill=(160, 195, 225, 40), width=6)          # sky glint
    save('roof', np.asarray(img))


def crate():
    n = 512 * SC; s = n / 128
    grain = fnoise(n, 1.2, 13)
    a = np.array([141, 100, 54.0])[None, None, :] * (0.85 + grain[..., None] * 0.3)
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(img, 'RGBA')
    r = np.random.default_rng(14)
    for _ in range(500):
        y = r.uniform(0, n); d.line((0, y, n, y + r.uniform(-3, 3)), fill=(90, 60, 30, 30), width=1)
    for y in range(0, 128, 21): d.rectangle((0, y * s, n, y * s + 3 * s), fill=(110, 74, 36, 200))
    d.rectangle((5 * s - 5 * s, 0, 10 * s, n), fill=(90, 58, 26, 255)); d.rectangle((n - 10 * s, 0, n, n), fill=(90, 58, 26, 255))
    d.rectangle((0, 0, n, 10 * s), fill=(90, 58, 26, 255)); d.rectangle((0, n - 10 * s, n, n), fill=(90, 58, 26, 255))
    d.line((5 * s, 5 * s, n - 5 * s, n - 5 * s), fill=(90, 58, 26, 255), width=int(10 * s))
    for (x, y) in [(7, 7), (121, 7), (7, 121), (121, 121)]: d.ellipse((x * s - 6, y * s - 6, x * s + 6, y * s + 6), fill=(60, 60, 62, 255))
    save('crate', np.asarray(img))


def leaves():
    n = 512 * SC
    img = Image.new('RGB', (n, n), (236, 236, 236)); d = ImageDraw.Draw(img, 'RGBA')
    r = np.random.default_rng(15)
    for _ in range(9000 * SC * SC):
        x, y = r.uniform(0, n, 2); rr = r.uniform(3, 9) * SC; a = r.uniform(0, 3.14)
        l = int(r.uniform(225, 255)) if r.random() < 0.55 else int(r.uniform(150, 200))
        pts = [(x + np.cos(a + t) * rr * (1 if k % 2 == 0 else 0.45), y + np.sin(a + t) * rr * (1 if k % 2 == 0 else 0.45)) for k, t in enumerate(np.linspace(0, 6.28, 8, endpoint=False))]
        d.polygon(pts, fill=(l, l, l, 110))
    save('leaves', np.asarray(img.filter(ImageFilter.GaussianBlur(0.4))))


for f in (grass, asphalt, wall, brick, floor, roof, crate, leaves):
    f()
    print('ok', f.__name__)
