"""Renders the v4 Instagram/Facebook and LinkedIn images from content.json (one design system:
same margins, type scale and stamp position on every slide). Real photos only; nothing is generated.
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
_lock = None
def stamp(im):
    """The one brand mark: real TIDY logo with (R) and HOME CONCIERGE, on a navy tile, bottom-left on every slide."""
    global _lock
    if _lock is None:
        l = Image.open(LOCKUP).convert('RGBA'); l = l.crop(l.getbbox()); sw = 190
        _lock = l.resize((sw, round(l.height * sw / l.width)), Image.LANCZOS)
    tw, th = _lock.width + 48, _lock.height + 40
    tile = Image.new('RGBA', (tw, th), (0, 0, 0, 0)); d = ImageDraw.Draw(tile)
    d.rounded_rectangle([0, 0, tw - 1, th - 1], radius=22, fill=NAVY + (255,), outline=(52, 84, 134, 255), width=2)
    tile.alpha_composite(_lock, (24, 20)); im.paste(tile, (M, H - M - th), tile); return th
def eyebrow(d, x, y, text, size=26): tracked(d, (x, y), text.upper(), font('SemiBold', size), YELLOW, size * 0.22)
def rule(d, x, y): d.rounded_rectangle([x, y, x + 72, y + 6], radius=3, fill=YELLOW)
def check(d, x, y, size=44):
    d.rounded_rectangle([x, y, x + size, y + size], radius=12, fill=BLUE)
    d.line([(x + 11, y + 23), (x + 19, y + 31), (x + 33, y + 14)], fill=WHITE, width=5, joint='curve')
def limit(name, y, sh):
    if y > H - M - sh - CLEAR: warnings.append(f'{name}: text reaches {y}, stamp starts {H - M - sh}')

def t_photo(s, name):
    im = shade(cover(s['photo'], s.get('focus', .5)), 0.42); d = ImageDraw.Draw(im); sh = stamp(im)
    f, size = fit(s['line'], 'Bold', 92, W - 2 * M, 3); lines = wrap(s['line'], f, W - 2 * M); lh = int(size * 1.16)
    y = H - M - sh - 52 - lh * len(lines); rule(d, M, y - 34)
    for l in lines: d.text((M, y), l, font=f, fill=WHITE); y += lh
    return im
def t_hook(s, name):
    im = shade(cover(s['photo'], s.get('focus', .5)), 0.16); d = ImageDraw.Draw(im); sh = stamp(im)
    f, size = fit(s['title'], 'ExtraBold', 96, W - 2 * M, 4); lines = wrap(s['title'], f, W - 2 * M); lh = int(size * 1.1)
    y = H - M - sh - 56 - lh * len(lines); eyebrow(d, M, y - 58, s['eyebrow'])
    for l in lines: d.text((M, y), l, font=f, fill=WHITE); y += lh
    if s.get('swipe'):
        f2 = font('SemiBold', 26); w2 = tracked_w(s['swipe'], f2, 5.5); tracked(d, (W - M - w2, H - M - 44), s['swipe'], f2, WHITE, 5.5)
    return im
def centered(draw, top, sh, name):
    """Draws a text block vertically centred between `top` and the stamp."""
    probe = ImageDraw.Draw(Image.new('RGB', (W, H))); h = draw(probe, 0); room = H - M - sh - 40 - top
    if h > room: warnings.append(f'{name}: text block {h}px, room {room}px')
    return max(top, top + int((room - h) * 0.42))
def t_value(s, name):
    im = Image.new('RGB', (W, H), NAVY); d = ImageDraw.Draw(im); big = not s.get('photo'); sh = stamp(im)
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
    eyebrow(d, M, top, s['count']); top += 70; sh = stamp(im)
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
def t_type(s, name):
    im = Image.new('RGB', (W, H), NAVY); d = ImageDraw.Draw(im); lines = s['line'].split('\n'); size = 124
    while size > 56 and max(font('ExtraBold', size).getlength(l) for l in lines) > W - 2 * M: size -= 4
    f = font('ExtraBold', size); lh = int(size * 1.1); y = (H - lh * len(lines)) // 2 - 70
    if s.get('eyebrow'): eyebrow(d, M, M + 8, s['eyebrow'])
    rule(d, M, y - 52)
    for i, l in enumerate(lines): d.text((M, y), l, font=f, fill=YELLOW if i == s.get('accent', -1) else WHITE); y += lh
    if s.get('sub'): y = block(d, M, y + 30, s['sub'], font('Medium', 36), SOFT, W - 2 * M, 50)
    limit(name, y, stamp(im)); return im
def t_plain(s, name):  # an unbranded real photo, the way a person posts one
    return cover(s['photo'], s.get('focus', .5), s.get('w', 1200), s.get('h', 900))
TEMPLATES = {'photo': t_photo, 'hook': t_hook, 'value': t_value, 'close': t_close, 'type': t_type, 'plain': t_plain}

os.makedirs(OUT, exist_ok=True)
posts = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'content.json')))['posts']
manifest = {}
for p in posts:
    if ONLY and p['id'] not in ONLY: continue
    slides = p.get('slides') or []; total = len(slides); files = []; ims = []
    for i, s in enumerate(slides):
        s = dict(s); s.setdefault('count', f'{i + 1:02d} / {total:02d}')
        name = f"{p['id']}-{i + 1:02d}.jpg"; im = TEMPLATES[s['t']](s, name)
        im.save(os.path.join(OUT, name), quality=90, optimize=True); files.append(name); ims.append(im)
    doc = None
    if p.get('format') == 'document' and ims:
        doc = f"{p['id']}.pdf"; ims[0].save(os.path.join(OUT, doc), save_all=True, append_images=ims[1:], resolution=150.0)
    manifest[p['id']] = {'files': files, 'document': doc}
if not ONLY: json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)
print(len(posts), 'posts,', sum(len(m['files']) for m in manifest.values()), 'images'); print('\n'.join(warnings) or 'no layout warnings')
