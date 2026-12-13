"""Renders the curated twice-daily post images (v4 design language: navy/yellow, Montserrat, real photos only, NO logo on any image)
and writes the manifest the seed function reads. Every photo is chosen by a person after looking at it: it must fit what the post
says, people shown are Black (Hispanic on a Spanish post), and no third-party brand may be visible.
Run: python3 scripts/social-conv/build.py <fonts dir> <work dir> [LEFT_33156=24 LEFT_33183=25 LEFT_33186=25]
Work dir holds photos/<pexels id>.jpg (1600px downloads, never altered beyond crop) and cand.json (id -> source page)."""
import hashlib, json, os, sys
from PIL import Image, ImageDraw, ImageFont
FONTS, WORK = sys.argv[1:3]; FILL = dict(a.split('=') for a in sys.argv[3:])
HERE = os.path.dirname(os.path.abspath(__file__))
NAVY = (11, 31, 58); YELLOW = (245, 197, 24); WHITE = (255, 255, 255); SOFT = (203, 213, 225)
SLOTS = {'linkedin': ('11:20', '18:20'), 'facebook': ('11:30', '18:30'), 'instagram': ('11:45', '18:45'), 'nextdoor': ('11:55', '18:55'), 'google_business': ('12:05', '19:05')}
SRC = {'nextdoor': 'nd', 'instagram': 'ig', 'facebook': 'fb', 'linkedin': 'li', 'google_business': 'gbp'}
font = lambda w, s: ImageFont.truetype(os.path.join(FONTS, f'Montserrat-{w}.ttf'), s)
posts = json.load(open(os.path.join(HERE, 'content.json'))); cand = json.load(open(f'{WORK}/cand.json')); os.makedirs(f'{WORK}/out', exist_ok=True)
def wrap(text, f, maxw):
    out = []; line = ''
    for w in text.split(' '):
        t = (line + ' ' + w).strip()
        if f.getlength(t) <= maxw or not line: line = t
        else: out.append(line); line = w
    out.append(line); return out
def cover(pid, w, h, vfocus=.4, focus=.5):
    im = Image.open(f'{WORK}/photos/{pid}.jpg').convert('RGB'); s = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * s) + 1, round(im.height * s) + 1), Image.LANCZOS)
    x = int((im.width - w) * focus); y = int((im.height - h) * vfocus); return im.crop((x, y, x + w, y + h))
def fit(text, weight, maxw, maxh, top, low, lead):
    size = top
    while size > low and len(wrap(text, font(weight, size), maxw)) * int(size * lead) > maxh: size -= 2
    f = font(weight, size); return f, wrap(text, f, maxw), int(size * lead)
def headline(i, W, H):  # photo above, navy band with one line
    M = 72; ph = int(H * .68); im = Image.new('RGB', (W, H), NAVY); im.paste(cover(i['photo'], W, ph, vfocus=i.get('vfocus', .4)), (0, 0)); d = ImageDraw.Draw(im)
    f, lines, lh = fit(i['text'], 'Bold', W - 2 * M, H - ph - 110, 66, 38, 1.16); y = ph + (H - ph - lh * len(lines)) // 2 + 8
    d.rounded_rectangle([M, y - 30, M + 72, y - 24], radius=3, fill=YELLOW)
    for l in lines: d.text((M, y), l, font=f, fill=WHITE); y += lh
    return im
def quote(i, W, H):  # the review, word for word, beside or below its photo
    im = Image.new('RGB', (W, H), NAVY); d = ImageDraw.Draw(im); M = 64
    if W > H: pw = int(W * .46); im.paste(cover(i['photo'], pw, H, i.get('vfocus', .5), i.get('focus', .5)), (0, 0)); x0, y0, bw, bh = pw + M, M, W - pw - 2 * M, H - 2 * M
    else: ph = int(H * .46); im.paste(cover(i['photo'], W, ph, vfocus=i.get('vfocus', .35)), (0, 0)); x0, y0, bw, bh = M, ph + 56, W - 2 * M, H - ph - 112
    d.text((x0, y0), '★ ★ ★ ★ ★', font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 38), fill=YELLOW)
    f, lines, lh = fit('“' + i['quote'] + '”', 'SemiBold', bw, bh - 150, 58 if H > W else 46, 26, 1.32); y = y0 + 78
    for l in lines: d.text((x0, y), l, font=f, fill=WHITE); y += lh
    d.text((x0, y + 22), i['by'], font=font('Medium', 28), fill=SOFT); return im
def labeled(i, W, H):  # carousel slide: the photo with one word
    im = cover(i['photo'], W, H, vfocus=i.get('vfocus', .5)); f = font('Bold', 64); pad = 30; tw = int(f.getlength(i['label'])); x, y = 72, H - 72 - 64 - 2 * pad; d = ImageDraw.Draw(im)
    d.rounded_rectangle([x, y, x + tw + 2 * pad, y + 64 + 2 * pad + 8], radius=18, fill=NAVY); d.rounded_rectangle([x + pad, y + pad - 8, x + pad + 48, y + pad - 3], radius=3, fill=YELLOW)
    d.text((x + pad, y + pad + 2), i['label'], font=f, fill=WHITE); return im
manifest = []
for p in posts:
    tall = p['channel'] in ('instagram', 'facebook'); W, H = (1080, 1350) if tall else (1200, 900); imgs = []
    for n, i in enumerate(p['images']):
        if p['layout'] == 'headline': im = headline(i, W, H)
        elif p['layout'] == 'quote': im = quote(i, W, H)
        elif p['layout'] == 'carousel': im = labeled(i, W, H)
        else: im = cover(i['photo'], W, H, vfocus=i.get('vfocus', .4))
        name = f"tidy-cur-{p['id']}" + (f'-{n + 1}' if len(p['images']) > 1 else '') + '.jpg'; path = f'{WORK}/out/{name}'; im.save(path, quality=90, optimize=True)
        imgs.append({'file': name, 'hash': hashlib.sha256(open(path, 'rb').read()).hexdigest(), 'alt': i['alt'], 'photo': cand[i['photo']]['page'], 'people': i['people'],
                     'text': i.get('text') or i.get('label') or (f"{i['quote']} {i['by']}" if i.get('quote') else '')})
    cap = p['caption']
    for k, v in FILL.items(): cap = cap.replace('{' + k + '}', 'all 25' if v == '25' else v)
    link = f"https://jointidy.co/founding?src={SRC[p['channel']]}-{p['slot']}"
    manifest.append({**{k: p[k] for k in ('id', 'channel', 'date', 'slot', 'lang', 'angle', 'layout')}, 'time': SLOTS[p['channel']][p['slot'] == 'pm'], 'caption': cap, 'images': imgs,
                     **({'cta': {'type': p['cta'], 'url': link}} if p.get('cta') else {})})
json.dump(manifest, open(f'{WORK}/out/manifest.json', 'w'), indent=1, ensure_ascii=False)
print(len(manifest), 'posts,', sum(len(m['images']) for m in manifest), 'images')
