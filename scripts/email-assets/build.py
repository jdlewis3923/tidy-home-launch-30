"""Builds the raster pieces member emails use so phone dark mode cannot recolor them:
yellow CTA buttons (one per label in labels.json), the tagline and the footer contact links.
Run: python3 scripts/email-assets/build.py <fonts dir with Montserrat-Black/Bold.ttf> <out dir>
Then upload <out dir>/* to storage social-images/brand/email/ and list new labels in _shared/email-buttons.ts."""
import json, os, re, sys, unicodedata
from PIL import Image, ImageDraw, ImageFont
FONTS, OUT = sys.argv[1], sys.argv[2]
Y = (245, 197, 24, 255); NAVY = (6, 18, 42, 255); WHITE = (255, 255, 255, 255)
font = lambda w, s: ImageFont.truetype(os.path.join(FONTS, f'Montserrat-{w}.ttf'), s)
def slug(s):
    s = unicodedata.normalize('NFD', s); s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
def button(label):
    W, H = 1050, 180
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, W - 1, H - 1], radius=30, fill=Y)
    t = label.upper() + ' \u2192'; size = 56
    while font('Black', size).getlength(t) > W - 100 and size > 34: size -= 2
    f = font('Black', size); bb = d.textbbox((0, 0), t, font=f); cap = d.textbbox((0, 0), 'H', font=f)
    d.text(((W - (bb[2] - bb[0])) / 2 - bb[0], (H - (cap[3] - cap[1])) / 2 - cap[1]), t, font=f, fill=NAVY)
    im.save(os.path.join(OUT, f'btn-x-{slug(label)}.png'))
def words(parts, weight, size, name, pad=6):
    f = font(weight, size); d = ImageDraw.Draw(Image.new('RGBA', (1, 1)))
    asc, desc = f.getmetrics(); x = pad; pos = []
    for text, color in parts:
        pos.append((x, text, color)); x += f.getlength(text)
    im = Image.new('RGBA', (int(x + pad), asc + desc + 2 * pad), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for px, text, color in pos: d.text((px, pad), text, font=f, fill=color)
    box = im.getbbox(); im = im.crop((0, box[1] - 2, im.size[0], box[3] + 2))
    im.save(os.path.join(OUT, name)); print(name, im.size)
labels = json.load(open(os.path.join(os.path.dirname(__file__), 'labels.json')))
for l in labels['en'] + labels['es']: button(l)
words([('MORE LIFE. ', WHITE), ('LESS CHORES.', Y)], 'Black', 66, 'tagline-en-20261211.png')
words([('MÁS VIDA. ', WHITE), ('MENOS TAREAS.', Y)], 'Black', 66, 'tagline-es-20261211.png')
words([('(786) 829-1141', Y)], 'Bold', 42, 'footer-phone-20261211.png')
words([('jointidy.co', Y)], 'Bold', 42, 'footer-site-20261211.png')
print(json.dumps(sorted(slug(l) for l in labels['en'] + labels['es'])))
