"""Renders the Meta image set from ads.json: one owner-set layout (1080x1350) for every image.
Full-bleed real photo, the real TIDY lockup top-left with no box behind it (a soft shadow keeps it readable),
a dark gradient over the bottom 40%, headline in Montserrat ExtraBold (white / yellow), a short yellow bar, one subline.
Photos are credited Pexels files named <pexels id>.jpg (src/assets/PHOTO-CREDITS.md), or an owner-supplied file given as a repo path in "file" (run from the repo root); nothing is generated here.
Two images carry an owner-approved composite on the real photo: note handwriting, calendar handwriting.
Run: python3 scripts/social-v4/ads.py <fonts dir> <photos dir> <lockup png> <out dir> [image id ...]
Fonts dir holds Montserrat-{ExtraBold,Medium}.ttf, PermanentMarker.ttf and Caveat.ttf."""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy.ndimage import median_filter
FONTS, PHOTOS, LOCKUP, OUT = sys.argv[1:5]; ONLY = sys.argv[5:]
W, H, M = 1080, 1350, 72
YELLOW = (245, 197, 24); WHITE = (255, 255, 255); DARK = (6, 14, 28); INK = (24, 32, 58)
font = lambda w, s: ImageFont.truetype(os.path.join(FONTS, f'Montserrat-{w}.ttf'), s)

def cover(pid, focus=.5, vfocus=.5, w=W, h=H, zoom=1.0, warm=0.0):
    """warm: a small white-balance shift (red up, blue down) so the three strips share one light."""
    im = Image.open(pid if os.sep in pid else os.path.join(PHOTOS, f'{pid}.jpg')).convert('RGB'); s = max(w / im.width, h / im.height) * zoom  # a repo path in pid = an owner-supplied photo
    if warm: im = Image.fromarray(np.clip(np.asarray(im).astype('float32') * np.array([1 + warm, 1 + warm * .35, 1 - warm], 'float32'), 0, 255).astype('uint8'))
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
        for i, (pid, fo, vf, zoom, *warm) in enumerate(a['strips']): im.paste(cover(pid, fo, vf, sw if i < 2 else W - 2 * (sw + g), H, zoom, *warm), (i * (sw + g), 0))
    else: im = cover(a.get('file') or a['photo'], a.get('focus', .5), a.get('vfocus', .5))
    if k == 'note': im = note(im, c['hand'], [(273, 555), (814, 268), (976, 802), (515, 1118)], 27.9)
    if k == 'calendar': im = calendar(im, c['hand'], [(322, 520, .6), (322, 742, .7), (322, 940, .8)], -2.0)
    im = shade(im, a.get('vig', .5)); lockup(im, a.get('lock_y', M - 14)); words(im, c); return im

os.makedirs(OUT, exist_ok=True); data = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ads.json')))
for a in data['ads']:
    if ONLY and a['id'] not in ONLY: continue
    for lang in ('en', 'es'):
        name = f"tidy-m{a['id']}-{lang}.jpg"; build(a, lang).save(os.path.join(OUT, name), quality=92, optimize=True); print(name)
