"""Renders the v4 Instagram/Facebook and LinkedIn images from content.json (one design system:
same margins, type and colours; five rotating Instagram layouts). Real photos only; nothing is generated.
Instagram/Facebook images carry NO logo or wordmark (the profile is the brand). LinkedIn slides carry the
real lockup placed straight on the navy field: never inside a box, tile or rounded square.
Run: python3 scripts/social-v4/render.py <fonts dir> <photos dir> <lockup png> <out dir> [post id ...]
Photos are the credited Pexels files named <pexels id>.jpg (see src/assets/PHOTO-CREDITS.md)."""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont
FONTS, PHOTOS, LOCKUP, OUT = sys.argv[1:5]; ONLY = sys.argv[5:]  # optional post ids: re-render just those, manifest untouched
W, H, M = 1080, 1350, 84
CLEAR = 56  # least gap between the last line of text and the brand stamp
NAVY = (11, 31, 58); BLUE = (30, 107, 240); YELLOW = (245, 197, 24); WHITE = (255, 255, 255); SOFT = (222, 230, 243)
font = lambda w, s: ImageFont.truetype(os.path.join(FONTS, f'Montserrat-{w}.ttf'), s)
warnings = []

def tracked(d, xy, text, f, fill, track):
    x, y = xy
    for ch in text:
        d.text((x, y), ch, font=f, fill=fill); x += f.getlength(ch) + track
def tracked_w(text, f, track): return sum(f.getlength(c) + track for c in text) - track
def wrap(text, f, maxw):
    out = []
    for para in text.split('\n'):
        line = ''
        for w in para.split(' '):
            t = (line + ' ' + w).strip()
            if f.getlength(t) <= maxw or not line: line = t
            else: out.append(line); line = w
        out.append(line)
    return out
def block(d, x, y, text, f, fill, maxw, lh):
    for l in wrap(text, f, maxw):
        d.text((x, y), l, font=f, fill=fill); y += lh
    return y
def fit(text, weight, size, maxw, maxlines, minsize=40):
    while size > minsize and len(wrap(text, font(weight, size), maxw)) > maxlines: size -= 4
    return font(weight, size), size
def cover(pid, focus=0.5, w=W, h=H, vfocus=0.5):
    im = Image.open(os.path.join(PHOTOS, f'{pid}.jpg')).convert('RGB')
    s = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * s) + 1, round(im.height * s) + 1), Image.LANCZOS)
    x = int((im.width - w) * focus); y = int((im.height - h) * vfocus)
    return im.crop((x, y, x + w, y + h))
def shade(im, start, strength=0.94):
    g = Image.new('L', (1, im.height))
    for y in range(im.height):
        t = max(0.0, (y / im.height - start) / (1 - start)); g.putpixel((0, y), int(255 * strength * min(1.0, t ** 0.8)))
    im.paste(Image.new('RGB', im.size, NAVY), (0, 0), g.resize(im.size)); return im
_lock = None; BRAND = False  # BRAND is set per post: True for LinkedIn only
def stamp(im, name=''):
    """The brand mark: real TIDY logo with (R) and HOME CONCIERGE, placed directly on the artwork, bottom-left.
    No box behind it, so it only goes where the field is dark enough. Returns the height it takes (0 when unbranded)."""
    global _lock
    if not BRAND: return 0
    if _lock is None:
        l = Image.open(LOCKUP).convert('RGBA'); l = l.crop(l.getbbox()); sw = 200
        _lock = l.resize((sw, round(l.height * sw / l.width)), Image.LANCZOS)
    x, y = M, H - M - _lock.height
    under = im.crop((x, y, x + _lock.width, y + _lock.height)).convert('L').resize((1, 1)).getpixel((0, 0))
    if under > 70: warnings.append(f'{name}: field under the logo is too light ({under}) for a logo with no background')
    im.paste(_lock, (x, y), _lock); return _lock.height
def eyebrow(d, x, y, text, size=26): tracked(d, (x, y), text.upper(), font('SemiBold', size), YELLOW, size * 0.22)
def rule(d, x, y): d.rounded_rectangle([x, y, x + 72, y + 6], radius=3, fill=YELLOW)
def check(d, x, y, size=44):
    d.rounded_rectangle([x, y, x + size, y + size], radius=12, fill=BLUE)
    d.line([(x + 11, y + 23), (x + 19, y + 31), (x + 33, y + 14)], fill=WHITE, width=5, joint='curve')
def limit(name, y, sh):
    if y > H - M - sh - CLEAR: warnings.append(f'{name}: text reaches {y}, stamp starts {H - M - sh}')

def panel(im, x, y, w, h, r=26):
    ImageDraw.Draw(im).rounded_rectangle([x, y, x + w, y + h], radius=r, fill=NAVY)
def swipe(d, s, x_right, y):
    if s.get('swipe'):
        f2 = font('SemiBold', 24); w2 = tracked_w(s['swipe'], f2, 5); tracked(d, (x_right - w2, y), s['swipe'], f2, SOFT, 5)
def t_bleed(s, name):  # a) the photo alone; the caption carries the words
    return cover(s['photo'], s.get('focus', .5), vfocus=s.get('vfocus', .5))
def t_corner(s, name):  # b) photo with one short line on a small navy label in a corner (no gradient band)
    im = cover(s['photo'], s.get('focus', .5), vfocus=s.get('vfocus', .5)); f = font('SemiBold', 40); pad = 30
    lines = wrap(s['line'], f, s.get('maxw', 520)); tw = max(f.getlength(l) for l in lines); lh = 52
    w, h = int(tw) + 2 * pad, pad + 22 + lh * len(lines) + pad - 8; pos = s.get('pos', 'bl')
    x = M if 'l' in pos else W - M - w; y = M if 't' in pos else H - M - h
    panel(im, x, y, w, h, 20); d = ImageDraw.Draw(im); d.rounded_rectangle([x + pad, y + pad, x + pad + 48, y + pad + 5], radius=3, fill=YELLOW)
    for i, l in enumerate(lines): d.text((x + pad, y + pad + 22 + i * lh), l, font=f, fill=WHITE)
    return im
def t_split(s, name):  # c) photo on the top two thirds, navy band with one line
    im = Image.new('RGB', (W, H), NAVY); ph = 900; im.paste(cover(s['photo'], s.get('focus', .5), W, ph, s.get('vfocus', .5)), (0, 0)); d = ImageDraw.Draw(im)
    f, size = fit(s['title'], 'Bold', 68, W - 2 * M, 3); lines = wrap(s['title'], f, W - 2 * M); lh = int(size * 1.14)
    block_h = (44 if s.get('eyebrow') else 0) + lh * len(lines); y = ph + (H - ph - block_h) // 2 - 6
    if s.get('eyebrow'): eyebrow(d, M, y, s['eyebrow'], 24); y += 44
    for l in lines: d.text((M, y), l, font=f, fill=WHITE); y += lh
    swipe(d, s, W - M, H - 62); return im
def t_cover(s, name):  # e) carousel cover: photo with a big number or a question on a navy panel
    im = cover(s['photo'], s.get('focus', .5), vfocus=s.get('vfocus', .5)); pad = 40; top = s.get('pos', 'b') == 't'
    if s.get('num'):
        fn = font('ExtraBold', 230); nb = ImageDraw.Draw(im).textbbox((0, 0), s['num'], font=fn); nw = nb[2] - nb[0]; nh = nb[3] - nb[1]
        f = font('Bold', 50); lines = wrap(s['title'], f, 470); lh = 60; tw = max(f.getlength(l) for l in lines)
        w = pad + nw + 34 + int(tw) + pad; h = pad + max(nh, lh * len(lines)) + pad + (40 if s.get('swipe') else 0)
        x, y = M, (M if top else H - M - h); panel(im, x, y, w, h); d = ImageDraw.Draw(im)
        d.text((x + pad - nb[0], y + pad - nb[1]), s['num'], font=fn, fill=YELLOW)
        ty = y + pad + (max(nh, lh * len(lines)) - lh * len(lines)) // 2
        for i, l in enumerate(lines): d.text((x + pad + nw + 34, ty + i * lh), l, font=f, fill=WHITE)
        swipe(d, s, x + w - pad, y + h - pad - 22)
    else:
        f, size = fit(s['title'], 'Bold', 68, W - 2 * M - 2 * pad, 3); lines = wrap(s['title'], f, W - 2 * M - 2 * pad); lh = int(size * 1.14)
        w = W - 2 * M; h = pad + (44 if s.get('eyebrow') else 0) + lh * len(lines) + pad + (36 if s.get('swipe') else 0)
        x, y = M, (M if top else H - M - h); panel(im, x, y, w, h); d = ImageDraw.Draw(im); ty = y + pad
        if s.get('eyebrow'): eyebrow(d, x + pad, ty, s['eyebrow'], 24); ty += 44
        for l in lines: d.text((x + pad, ty), l, font=f, fill=WHITE); ty += lh
        swipe(d, s, x + w - pad, y + h - pad - 20)
    return im
def centered(draw, top, sh, name):
    """Draws a text block vertically centred between `top` and the stamp."""
    probe = ImageDraw.Draw(Image.new('RGB', (W, H))); h = draw(probe, 0); room = H - M - sh - 40 - top
    if h > room: warnings.append(f'{name}: text block {h}px, room {room}px')
    return max(top, top + int((room - h) * 0.42))
def t_value(s, name):
    im = Image.new('RGB', (W, H), NAVY); d = ImageDraw.Draw(im); big = not s.get('photo'); sh = stamp(im, name)
    ts, bs, lh, gap = (78, 46, 60, 34) if big else (66, 39, 51, 22)
    def draw(dd, y):
        f, size = fit(s['title'], 'Bold', ts, W - 2 * M, 3)
        for l in wrap(s['title'], f, W - 2 * M): dd.text((M, y), l, font=f, fill=WHITE); y += int(size * 1.14)
        y += 40 if big else 26; fb = font('Medium', bs)
        for line in s['lines']:
            check(dd, M, y + (bs - 36) // 2 + 1); y = block(dd, M + 70, y, line, fb, SOFT, W - 2 * M - 70, lh) + gap
        return y - gap
    if big:
        top = M + 8; eyebrow(d, M, top, s['count']); draw(d, centered(draw, top + 70, sh, name)); return im
    # Photo slides: a long list shortens the photo so the text always ends CLEAR px above the stamp.
    probe = ImageDraw.Draw(Image.new('RGB', (W, H))); ph = 430
    while ph > 300 and draw(probe, ph + 118) > H - M - sh - CLEAR: ph -= 6
    im.paste(cover(s['photo'], s.get('focus', .5), W, ph, s.get('vfocus', .5)), (0, 0))
    eyebrow(d, M, ph + 48, s['count']); limit(name, draw(d, ph + 118), sh)
    return im
def t_close(s, name):
    im = Image.new('RGB', (W, H), NAVY); d = ImageDraw.Draw(im); top = M + 8
    eyebrow(d, M, top, s['count']); top += 70; sh = stamp(im, name)
    def draw(dd, y):
        rule(dd, M, y); y += 50
        f, size = fit(s['title'], 'ExtraBold', 92, W - 2 * M, 4)
        for l in wrap(s['title'], f, W - 2 * M): dd.text((M, y), l, font=f, fill=WHITE); y += int(size * 1.1)
        if s.get('sub'): y = block(dd, M, y + 30, s['sub'], font('Medium', 42), SOFT, W - 2 * M, 58)
        if s.get('cta'):
            y += 56; f2 = font('Bold', 36); tw = tracked_w(s['cta'], f2, 4); bw, bh = int(tw) + 112, 104
            dd.rounded_rectangle([M, y, M + bw, y + bh], radius=52, fill=YELLOW)
            cap = dd.textbbox((0, 0), 'H', font=f2); tracked(dd, (M + 56, y + (bh - (cap[3] - cap[1])) / 2 - cap[1]), s['cta'], f2, NAVY, 4); y += bh + 24
            if s.get('cta_note'): dd.text((M, y), s['cta_note'], font=font('Medium', 32), fill=SOFT); y += 42
        return y
    draw(d, centered(draw, top, sh, name))
    if s.get('foot'):
        f3 = font('SemiBold', 22); w3 = tracked_w(s['foot'].upper(), f3, 4.5)
        tracked(d, (W - M - w3, H - M - 40), s['foot'].upper(), f3, SOFT, 4.5)
    return im
def t_type(s, name):  # d) one statement on a navy or white field, one accent line in yellow
    light = s.get('field') == 'white'; im = Image.new('RGB', (W, H), WHITE if light else NAVY); d = ImageDraw.Draw(im); lines = s['line'].split('\n'); size = 124
    while size > 56 and max(font('ExtraBold', size).getlength(l) for l in lines) > W - 2 * M - (24 if light else 0): size -= 4
    f = font('ExtraBold', size); lh = int(size * 1.16 if light else size * 1.1); y = (H - lh * len(lines)) // 2 - (20 if not BRAND else 70)
    if s.get('eyebrow'): tracked(d, (M, M + 8), s['eyebrow'].upper(), font('SemiBold', 26), BLUE if light else YELLOW, 26 * 0.22)
    rule(d, M, y - 52)
    for i, l in enumerate(lines):
        hit = i == s.get('accent', -1)
        if light and hit:  # on white the accent is a yellow marker stroke behind navy type
            bb = d.textbbox((M, y), l, font=f); d.rounded_rectangle([bb[0] - 14, bb[1] - 10, bb[2] + 14, bb[3] + 12], radius=14, fill=YELLOW)
        d.text((M, y), l, font=f, fill=NAVY if light else (YELLOW if hit else WHITE)); y += lh
    if s.get('sub'): y = block(d, M, y + 30, s['sub'], font('Medium', 36), (71, 85, 105) if light else SOFT, W - 2 * M, 50)
    limit(name, y, stamp(im, name)); return im
def t_plain(s, name):  # an unbranded real photo, the way a person posts one
    return cover(s['photo'], s.get('focus', .5), s.get('w', 1200), s.get('h', 900), s.get('vfocus', .5))
TEMPLATES = {'bleed': t_bleed, 'corner': t_corner, 'split': t_split, 'cover': t_cover, 'value': t_value, 'close': t_close, 'type': t_type, 'plain': t_plain}

os.makedirs(OUT, exist_ok=True)
posts = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'content.json')))['posts']
manifest = {}
for p in posts:
    if ONLY and p['id'] not in ONLY: continue
    BRAND = p['channel'] == 'linkedin'; slides = p.get('slides') or []; total = len(slides); files = []; ims = []
    for i, s in enumerate(slides):
        s = dict(s); s.setdefault('count', f'{i + 1:02d} / {total:02d}')
        name = f"{p['id']}-{i + 1:02d}.jpg"; im = TEMPLATES[s['t']](s, name)
        im.save(os.path.join(OUT, name), quality=90, optimize=True); files.append(name); ims.append(im)
    doc = None
    if p.get('format') == 'document' and ims:
        doc = f"{p['id']}.pdf"; ims[0].save(os.path.join(OUT, doc), save_all=True, append_images=ims[1:], resolution=150.0)
    manifest[p['id']] = {'files': files, 'document': doc}
mf = os.path.join(OUT, 'manifest.json')
if ONLY and os.path.exists(mf): manifest = {**json.load(open(mf)), **manifest}  # a partial run adds to the manifest
json.dump(manifest, open(mf, 'w'), indent=1)
print(len(posts), 'posts,', sum(len(m['files']) for m in manifest.values()), 'images'); print('\n'.join(warnings) or 'no layout warnings')
