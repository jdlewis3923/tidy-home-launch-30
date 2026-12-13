"""Renders the conversion-post images (same v4 design system as scripts/social-v4/render.py: navy/yellow, Montserrat, real photos only,
NO logo or wordmark on any image) and writes the manifest the seed function reads.
Run: python3 scripts/social-conv/build.py <fonts dir> <work dir>
Work dir holds plan.json (plan.py), cand.json (photo candidates: Pexels id -> base url + description), order.json + picks.json
(the photos a person chose after looking at them, per pool). Photos are downloaded from Pexels at 1600px and never altered beyond crop."""
import hashlib, json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw, ImageFont
FONTS, WORK = sys.argv[1:3]
W, H, M = 1080, 1350, 84
NAVY = (11, 31, 58); YELLOW = (245, 197, 24); WHITE = (255, 255, 255)
font = lambda w, s: ImageFont.truetype(os.path.join(FONTS, f'Montserrat-{w}.ttf'), s)
L = lambda f: json.load(open(os.path.join(WORK, f)))
plan, cand, order, picks = L('plan.json'), L('cand.json'), L('order.json'), L('picks.json')
os.makedirs(f'{WORK}/photos', exist_ok=True); os.makedirs(f'{WORK}/out', exist_ok=True)
def aspect(pid):
    im = Image.open(f'{WORK}/thumbs/{pid}.jpg'); return im.width / im.height
pools = {k: sorted([order[i][1] for i in v], key=aspect) for k, v in picks.items()}  # tallest first
# Instagram/Facebook is portrait: it takes the tallest photos of a pool; the other channels take the widest.
fallback = {'grass': ['people_grass', 'miami'], 'people_grass': [], 'people_home': [], 'clean': ['people_home'], 'miami': ['clean'], 'holiday': ['holiday_people'], 'holiday_people': []}
taken = set()
def take(pool, tall):
    for name in [pool] + fallback[pool]:
        free = [p for p in pools[name] if p not in taken]
        if free: p = free[0] if tall else free[-1]; taken.add(p); return p, name
    raise SystemExit(f'no photo left for {pool}')
for p in sorted(plan, key=lambda p: (p['channel'] != 'meta_combined', p['date'], p['slot'])):
    p['photo'], src = take(p['pool'], p['channel'] == 'meta_combined')
    p['people'] = src in ('people_home', 'people_grass', 'holiday_people')
    if p['grass'] and src not in ('grass', 'people_grass'): raise SystemExit(f"{p['id']}: lawn copy without a grass photo")
def dl(pid):
    f = f'{WORK}/photos/{pid}.jpg'
    if not os.path.exists(f): subprocess.run(['curl', '-sL', '-m', '60', '-o', f, cand[pid]['base'] + '?auto=compress&cs=tinysrgb&w=1600'], check=True)
with ThreadPoolExecutor(12) as ex: list(ex.map(dl, [p['photo'] for p in plan]))

def wrap(text, f, maxw):
    out = []; line = ''
    for w in text.split(' '):
        t = (line + ' ' + w).strip()
        if f.getlength(t) <= maxw or not line: line = t
        else: out.append(line); line = w
    out.append(line); return out
def cover(pid, w, h, focus=.5, vfocus=.4):
    im = Image.open(f'{WORK}/photos/{pid}.jpg').convert('RGB'); s = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * s) + 1, round(im.height * s) + 1), Image.LANCZOS)
    x = int((im.width - w) * focus); y = int((im.height - h) * vfocus); return im.crop((x, y, x + w, y + h))
def corner(pid, line):  # photo with one short line on a small navy label, bottom-left
    im = cover(pid, W, H); f = font('SemiBold', 40); pad = 30; lines = wrap(line, f, 560); tw = max(f.getlength(l) for l in lines); lh = 52
    w, h = int(tw) + 2 * pad, pad + 22 + lh * len(lines) + pad - 8; x, y = M, H - M - h; d = ImageDraw.Draw(im)
    d.rounded_rectangle([x, y, x + w, y + h], radius=20, fill=NAVY); d.rounded_rectangle([x + pad, y + pad, x + pad + 48, y + pad + 5], radius=3, fill=YELLOW)
    for i, l in enumerate(lines): d.text((x + pad, y + pad + 22 + i * lh), l, font=f, fill=WHITE)
    return im
def split(pid, line):  # photo on the top two thirds, navy band with one line
    im = Image.new('RGB', (W, H), NAVY); ph = 900; im.paste(cover(pid, W, ph), (0, 0)); d = ImageDraw.Draw(im); size = 68
    while size > 40 and len(wrap(line, font('Bold', size), W - 2 * M)) > 3: size -= 4
    f = font('Bold', size); lines = wrap(line, f, W - 2 * M); lh = int(size * 1.14); y = ph + (H - ph - lh * len(lines)) // 2 - 6
    d.rounded_rectangle([M, y - 30, M + 72, y - 24], radius=3, fill=YELLOW)
    for l in lines: d.text((M, y), l, font=f, fill=WHITE); y += lh
    return im
manifest = []; n = {}
for p in plan:
    k = n.get(p['channel'], 0); n[p['channel']] = k + 1; pid = p['photo']; words = None
    if p['channel'] == 'meta_combined': kind = ('corner', 'bleed', 'split')[k % 3]
    elif p['channel'] == 'linkedin': kind = ('split', 'plain')[k % 2]
    else: kind = 'plain'
    if kind == 'corner': im = corner(pid, p['line']); words = p['line']
    elif kind == 'split': im = split(pid, p['line']); words = p['line']
    elif kind == 'bleed': im = cover(pid, W, H)
    else: im = cover(pid, 1200, 900)
    name = f"tidy-conv-{p['id']}.jpg"; path = f'{WORK}/out/{name}'; im.save(path, quality=90, optimize=True)
    desc = (cand[pid].get('alt') or 'Photo').replace('Free ', '', 1).replace(' Stock Photo', '').strip().rstrip('.')
    manifest.append({**{k2: p[k2] for k2 in ('id', 'channel', 'date', 'slot', 'time', 'lang', 'angle', 'caption', 'grass', 'people')}, 'photo': pid, 'file': name, 'kind': kind,
                     'image_hash': hashlib.sha256(open(path, 'rb').read()).hexdigest(), 'alt': desc + (f', with the words: {words}' if words else ''), 'slideText': words or '', **({'cta': p['cta']} if p['cta'] else {})})
json.dump(manifest, open(f'{WORK}/out/manifest.json', 'w'), indent=1, ensure_ascii=False)
print(len(manifest), 'images', n, 'unique photos', len({m['photo'] for m in manifest}), 'unique hashes', len({m['image_hash'] for m in manifest}))
