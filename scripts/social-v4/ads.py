"""Renders the Meta image set from ads.json: one owner-set layout (1080x1350) for every image.
Full-bleed real photo, the real TIDY lockup top-left with no box behind it (a soft shadow keeps it readable),
a dark gradient over the bottom 40%, headline in Montserrat ExtraBold (white / yellow), a short yellow bar, one subline.
Photos are credited Pexels files named <pexels id>.jpg (src/assets/PHOTO-CREDITS.md); nothing is generated.
Three images carry an owner-approved composite on the real photo: key tags, note handwriting, calendar handwriting.
Run: python3 scripts/social-v4/ads.py <fonts dir> <photos dir> <lockup png> <out dir>
Fonts dir holds Montserrat-{ExtraBold,Medium}.ttf, PermanentMarker.ttf and Caveat.ttf."""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy.ndimage import median_filter
FONTS, PHOTOS, LOCKUP, OUT = sys.argv[1:5]
W, H, M = 1080, 1350, 72
YELLOW = (245, 197, 24); WHITE = (255, 255, 255); DARK = (6, 14, 28); INK = (24, 32, 58)
TAGS = [((11, 31, 58), 'house'), ((38, 140, 78), 'leaf'), ((104, 184, 238), 'car')]
font = lambda w, s: ImageFont.truetype(os.path.join(FONTS, f'Montserrat-{w}.ttf'), s)

def cover(pid, focus=.5, vfocus=.5, w=W, h=H, zoom=1.0):
    im = Image.open(os.path.join(PHOTOS, f'{pid}.jpg')).convert('RGB'); s = max(w / im.width, h / im.height) * zoom
    im = im.resize((round(im.width * s) + 1, round(im.height * s) + 1), Image.LANCZOS)
    x = int((im.width - w) * focus); y = int((im.height - h) * vfocus); return im.crop((x, y, x + w, y + h))
def shade(im, vig):
    """Bottom 40% gradient for the words, and a soft top-left shadow so the lockup needs no box."""
    yy, xx = np.mgrid[0:H, 0:W].astype('float32')
    a = np.clip((yy - H * 0.60) / (H * 0.40), 0, 1) ** 0.75 * 0.90
    a = np.maximum(a, np.clip(1 - np.hypot(xx / 640, yy / 520), 0, 1) ** 1.1 * vig)
    px = np.asarray(im).astype('float32'); a = a[..., None]
    return Image.fromarray((px * (1 - a) + np.array(DARK, 'float32') * a).astype('uint8'))
_lock = None
def lockup(im, y=M - 14):
    global _lock
    if _lock is None:
        l = Image.open(LOCKUP).convert('RGBA'); l = l.crop(l.getbbox()); lw = round(W * 0.22)
        _lock = l.resize((lw, round(l.height * lw / l.width)), Image.LANCZOS)
    im.paste(_lock, (M - 8, y), _lock)
def words(im, c):
    d = ImageDraw.Draw(im); lines = c['lines']; size = 96; maxw = W - 2 * M
    width = lambda f, line: sum(f.getlength(t) for t, _ in line)
    while size > 44 and max(width(font('ExtraBold', size), l) for l in lines) > maxw: size -= 2
    f = font('ExtraBold', size); lh = round(size * 1.12); fs = font('Medium', 38)
    block = lh * len(lines) + 30 + 9 + ((34 + 46) if c.get('sub') else 0); y = H - 84 - block
    for line in lines:
        x = M
        for t, col in line:
            d.text((x, y), t, font=f, fill=YELLOW if col == 'y' else WHITE); x += f.getlength(t)
        y += lh
    y += 30; d.rounded_rectangle([M, y, M + 112, y + 9], radius=4, fill=YELLOW); y += 9 + 34
    if c.get('sub'): d.text((M, y), c['sub'], font=fs, fill=WHITE)

# ---- composites on the real photo ----
def icon(d, kind, cx, cy, r, col):
    P = lambda x, y: (cx + x * r, cy + y * r)
    if kind == 'house':
        d.polygon([P(-.56, -.04), P(0, -.54), P(.56, -.04)], fill=WHITE)
        d.rectangle([P(-.38, -.06), P(.38, .44)], fill=WHITE); d.rectangle([P(-.11, .12), P(.11, .44)], fill=col)
    elif kind == 'leaf':
        b, t = (-.40, .44), (.44, -.46); n = (t[1] - b[1], -(t[0] - b[0])); L = math.hypot(*n); n = (n[0] / L, n[1] / L)
        side = lambda s: [P(b[0] + (t[0] - b[0]) * k / 30 + s * n[0] * .34 * math.sin(math.pi * k / 30) ** .8,
                            b[1] + (t[1] - b[1]) * k / 30 + s * n[1] * .34 * math.sin(math.pi * k / 30) ** .8) for k in range(31)]
        d.polygon(side(1) + side(-1)[::-1], fill=WHITE); d.line([P(-.52, .56), P(.30, -.32)], fill=col, width=max(2, int(r * .06)))
        d.line([P(-.52, .56), P(-.38, .42)], fill=WHITE, width=max(3, int(r * .09)))
    else:
        d.polygon([P(-.36, -.02), P(-.22, -.34), P(.20, -.34), P(.40, -.02)], fill=WHITE)
        d.rounded_rectangle([P(-.60, -.06), P(.60, .26)], radius=r * .12, fill=WHITE)
        d.polygon([P(-.24, -.06), P(-.15, -.26), P(-.03, -.26), P(-.03, -.06)], fill=col); d.polygon([P(.04, -.06), P(.04, -.26), P(.16, -.26), P(.28, -.06)], fill=col)
        for wx in (-.33, .33):
            d.ellipse([P(wx - .19, .09), P(wx + .19, .47)], fill=col); d.ellipse([P(wx - .12, .16), P(wx + .12, .40)], fill=WHITE)
def tags(im, spots):
    """Three small round enamel tags hung from the key ring. spots: (attach x, y, tag centre x, y, radius)."""
    S = 4; lay = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0)); sh = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay); ds = ImageDraw.Draw(sh)
    for (ax, ay, cx, cy, r), (col, kind) in zip(spots, TAGS):
        ax, ay, cx, cy, r = [v * S for v in (ax, ay, cx, cy, r)]; ang = math.atan2(cy - ay, cx - ax)
        hx, hy = cx - math.cos(ang) * r * .74, cy - math.sin(ang) * r * .74  # the hole near the rim, toward the ring
        ds.ellipse([cx - r + 5 * S, cy - r + 9 * S, cx + r + 5 * S, cy + r + 9 * S], fill=(0, 0, 0, 120))
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(198, 202, 208)); d.ellipse([cx - r + 2 * S, cy - r + 2 * S, cx + r - 2 * S, cy + r - 2 * S], fill=(236, 238, 242))
        e = r - 5 * S; d.ellipse([cx - e, cy - e, cx + e, cy + e], fill=col); icon(d, kind, cx, cy + r * .08, e * .80, col)
        d.ellipse([hx - 5 * S, hy - 5 * S, hx + 5 * S, hy + 5 * S], fill=(60, 60, 64))
        mx, my = (ax + hx) / 2, (ay + hy) / 2; L = math.hypot(hx - ax, hy - ay) / 2 + 6 * S  # the small split ring
        ring = Image.new('RGBA', (int(L * 2 + 8 * S), int(18 * S)), (0, 0, 0, 0)); ImageDraw.Draw(ring).ellipse([2 * S, 2 * S, ring.width - 2 * S, ring.height - 2 * S], outline=(214, 216, 220), width=int(2.6 * S))
        ring = ring.rotate(-math.degrees(ang), expand=True, resample=Image.BICUBIC); lay.alpha_composite(ring, (int(mx - ring.width / 2), int(my - ring.height / 2)))
    glow = Image.new('RGBA', lay.size, (0, 0, 0, 0)); dg = ImageDraw.Draw(glow)  # enamel sheen, upper left of each tag
    for (ax, ay, cx, cy, r) in spots: dg.ellipse([(cx - r * .62) * S, (cy - r * .70) * S, (cx + r * .18) * S, (cy - r * .08) * S], fill=(255, 255, 255, 46))
    lay.alpha_composite(glow.filter(ImageFilter.GaussianBlur(7 * S)))
    out = im.convert('RGBA'); out.alpha_composite(sh.filter(ImageFilter.GaussianBlur(8 * S)).resize((W, H), Image.LANCZOS)); out.alpha_composite(lay.resize((W, H), Image.LANCZOS))
    return out.convert('RGB')
def ink(im, layer, angle, centre, alpha=.9, blur=0.0):
    layer = layer.rotate(angle, expand=True, resample=Image.BICUBIC)
    if blur: layer = layer.filter(ImageFilter.GaussianBlur(blur))
    a = layer.getchannel('A').point(lambda v: int(v * alpha)); layer.putalpha(a)
    out = im.convert('RGBA'); out.alpha_composite(layer, (int(centre[0] - layer.width / 2), int(centre[1] - layer.height / 2))); return out.convert('RGB')
def tick(d, x, y, s, col, wd):
    d.line([(x, y + s * .50), (x + s * .36, y + s * .88), (x + s * 1.02, y - s * .10)], fill=col, width=wd, joint='curve')
def note(im, lines, poly, angle):
    """Clears the pencil line already on the real note (median of the paper around it), warms the paper to sticky-note yellow, writes the list."""
    xs = [p[0] for p in poly]; ys = [p[1] for p in poly]; box = (min(xs), min(ys), max(xs), max(ys))
    px = np.asarray(im.crop(box)).astype('float32'); med = np.stack([median_filter(px[..., c], size=41) for c in range(3)], -1)
    mask = Image.new('L', im.size, 0); ImageDraw.Draw(mask).polygon(poly, fill=255); mask = mask.filter(ImageFilter.MinFilter(15)).filter(ImageFilter.GaussianBlur(4)).crop(box)
    m = np.asarray(mask).astype('float32')[..., None] / 255
    paper = med * np.array([1.02, .975, .70], 'float32'); im.paste(Image.fromarray(np.clip(px * (1 - m) + paper * m, 0, 255).astype('uint8')), box[:2])
    f = ImageFont.truetype(os.path.join(FONTS, 'PermanentMarker.ttf'), 60); lh = 104; bw = 46
    w = int(max(f.getlength(l) for l in lines)) + bw + 60; lay = Image.new('RGBA', (w, lh * len(lines) + 20), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    for i, l in enumerate(lines):
        y = 10 + i * lh; j = (i * 3) % 5 - 2
        d.line([(6, y + 16 + j), (6 + bw, y + 14), (8 + bw, y + 14 + bw), (4, y + 18 + bw), (6, y + 16 + j)], fill=INK, width=5, joint='curve')
        tick(d, 12, y + 14, bw * .9, INK, 7); d.text((bw + 30, y), l, font=f, fill=INK)
    cx = sum(xs) / 4; cy = sum(ys) / 4; return ink(im, lay, angle, (cx, cy - 20), .92, .5)
def calendar(im, lines, cells, angle):
    f = ImageFont.truetype(os.path.join(FONTS, 'Caveat.ttf'), 74); f.set_variation_by_name('Bold'); pen = (28, 52, 128)
    for l, (cx, cy, blur) in zip(lines, cells):
        tw = int(f.getlength(l)); lay = Image.new('RGBA', (tw + 80, 110), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
        d.text((4, 8), l, font=f, fill=pen); tick(d, tw + 20, 34, 40, pen, 6); im = ink(im, lay, angle, (cx, cy), .9, blur)
    return im

def build(a, lang):
    c = a[lang]; k = a['kind']
    if k == 'strips':
        im = Image.new('RGB', (W, H), WHITE); g = 16; sw = (W - 2 * g) // 3
        for i, (pid, fo, vf, zoom) in enumerate(a['strips']): im.paste(cover(pid, fo, vf, sw if i < 2 else W - 2 * (sw + g), H, zoom), (i * (sw + g), 0))
    else: im = cover(a['photo'], a.get('focus', .5), a.get('vfocus', .5))
    if k == 'keys': im = tags(im, [(538, 598, 448, 690, 60), (578, 618, 579, 716, 68), (624, 598, 712, 690, 60)])
    if k == 'note': im = note(im, c['hand'], [(273, 555), (814, 268), (976, 802), (515, 1118)], 27.9)
    if k == 'calendar': im = calendar(im, c['hand'], [(322, 520, .6), (322, 742, .7), (322, 940, .8)], -2.0)
    im = shade(im, a.get('vig', .5)); lockup(im, a.get('lock_y', M - 14)); words(im, c); return im

os.makedirs(OUT, exist_ok=True); data = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ads.json')))
for a in data['ads']:
    for lang in ('en', 'es'):
        name = f"tidy-m{a['id']}-{lang}.jpg"; build(a, lang).save(os.path.join(OUT, name), quality=92, optimize=True); print(name)
