"""Plans the twice-daily conversion posts (13 Dec 2026 – 11 Jan 2027): fills every open morning/evening slot per channel
around the already-approved posts, giving each slot one body from bodies.json (never repeated inside a channel).
Run: python3 scripts/social-conv/plan.py <existing.json> <out plan.json>   (existing.json: rows {channel,d,t} of scheduled posts)"""
import json, os, re, sys
from datetime import date, timedelta
HERE = os.path.dirname(os.path.abspath(__file__)); B = json.load(open(os.path.join(HERE, 'bodies.json')))
existing = json.load(open(sys.argv[1])); OUT = sys.argv[2]
CH = ['linkedin', 'meta_combined', 'nextdoor', 'google_business']
SLOTS = {'linkedin': ('11:20', '18:20'), 'meta_combined': ('11:35', '18:35'), 'nextdoor': ('11:50', '18:50'), 'google_business': ('12:05', '19:05')}
SRC = {'meta_combined': 'fb', 'linkedin': 'li', 'nextdoor': 'nd', 'google_business': 'gbp'}
OFFSET = {'linkedin': 0, 'meta_combined': 14, 'nextdoor': 28, 'google_business': 42}
PFX = {'linkedin': 'li', 'meta_combined': 'ig', 'nextdoor': 'nd', 'google_business': 'gb'}
CTA = {'en': 'Reserve your founding spot — no card needed:', 'es': 'Reserva tu lugar de fundador — sin tarjeta:'}
TAGS = [['#Pinecrest', '#Kendall', '#KendallWest', '#HouseCleaning'], ['#Pinecrest', '#Kendall', '#LawnCare', '#MiamiHomes'], ['#KendallWest', '#Pinecrest', '#HomeCare', '#Miami'], ['#Kendall', '#Pinecrest', '#HouseCleaning', '#LawnCare', '#Miami']]
LI_TAGS = ['#HomeServices #Miami', '#Pinecrest #Kendall', '#HomeServices', '#Miami #CustomerExperience']
PLACES = ['Pinecrest', 'Kendall', 'Kendall West']
AREA = {'en': 'Serving Pinecrest, Kendall and Kendall West (33156, 33183, 33186).', 'es': 'Servimos Pinecrest, Kendall y Kendall West (33156, 33183, 33186).'}
ND_OPEN = {'en': '{p} neighbors,', 'es': 'Vecinos de {p}:'}
_L = 0
LAWN = re.compile(r'\b(lawn|grass|curb appeal|mow\w*|edging|grama)\b', re.I)
START, END = date(2026, 12, 13), date(2027, 1, 11)

def caption(ch, b, slot, n):
    link = f"jointidy.co/founding?src={SRC[ch]}-{slot}"; l = b['l']
    if ch == 'meta_combined': return f"{b['hook']}\n\n{b['text']}\n\n{CTA[l]}\n{link}\n\n{' '.join(TAGS[n % len(TAGS)])}"
    if ch == 'linkedin': return f"{b['hook']}\n\n{b['text']}\n\n{CTA[l]} {link}\n\n{LI_TAGS[n % len(LI_TAGS)]}"
    if ch == 'nextdoor':
        q = B['questions'][l]; ask = q[n % len(q)]
        if b['img'] == 'holiday' and LAWN.search(ask): ask = next(x for x in q if not LAWN.search(x))  # a holiday photo has no lawn in it
        return f"{ND_OPEN[l].format(p=PLACES[n % 3])}\n\n{b['hook']} {b['text']}\n\n{ask}\n\n{CTA[l]} {link}"
    return f"{b['hook']}\n\n{b['text']}\n\n{AREA[l]}\n\n{CTA[l]} {'tap the button below.' if l == 'en' else 'toca el botón de abajo.'}"

posts = []
for ch in CH:
    taken = {}
    for r in existing:
        if r['channel'] == ch: taken.setdefault(r['d'], set()).add('am' if r['t'] < '15:00' else 'pm')
    order = B['bodies'][OFFSET[ch]:] + B['bodies'][:OFFSET[ch]]; n = 0; d = START; hol = set()
    while d <= END:
        ds = d.isoformat()
        for i, slot in enumerate(('am', 'pm')):
            if d == START and slot == 'am': continue
            if slot in taken.get(ds, set()): continue
            if ds in B['holiday'] and ds not in hol: b = {**B['holiday'][ds], 'a': 'holiday'}; hol.add(ds)
            else:
                if n >= len(order): raise SystemExit(f'{ch}: bodies exhausted at {ds}')
                b = order[n]; n += 1
            k = len([p for p in posts if p['channel'] == ch]); cap = caption(ch, b, slot, k)
            grass = bool(LAWN.search(cap + '\n' + b['line']))
            if ch == 'meta_combined': pool = 'holiday_people' if b['img'] == 'holiday' else ('people_grass' if grass else 'people_home')
            elif b['img'] == 'holiday': pool = 'holiday'
            elif grass: pool = 'grass'
            else: pool = {'people_home': 'people_home', 'people_lawn': 'people_home', 'clean': 'clean', 'miami': 'miami', 'lawn': 'miami', 'car': 'clean'}[b['img']]
            posts.append({'id': f"{PFX[ch]}{ds[5:7]}{ds[8:]}{slot}", 'channel': ch, 'date': ds, 'slot': slot, 'time': SLOTS[ch][i], 'lang': b['l'], 'angle': b['a'], 'caption': cap, 'line': b['line'], 'pool': pool, 'grass': grass,
                          'place': PLACES[k % 3] if ch == 'nextdoor' else None,
                          'cta': {'type': 'LEARN_MORE' if slot == 'am' else 'BOOK', 'url': f"https://jointidy.co/founding?src=gbp-{slot}"} if ch == 'google_business' else None})
        d += timedelta(days=1)
json.dump(posts, open(OUT, 'w'), indent=1, ensure_ascii=False)
from collections import Counter
print(len(posts), Counter(p['channel'] for p in posts)); print(Counter(p['pool'] for p in posts)); print('gbp max len', max(len(p['caption']) for p in posts if p['channel'] == 'google_business'))
