"""Tidy email V4 — all 70 variants (5 types x EN/ES). ChatGPT-approved system from type 04 (Dec 31 2026).
Artwork: 2x PNG with real Montserrat. Live copy: Arial on colour-locked navy. Copy comes verbatim from the V3 templates."""
import os, re, json, asyncio, base64, mimetypes
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.abspath(os.path.join(HERE, '..', 'pkg', 'assets'))
OUT = os.path.join(HERE, 'all'); IMG = os.path.join(OUT, 'v4'); TPL = os.path.join(OUT, 'templates-v4')
NAVY, NAVY2, BLUE, SKY, YEL, YEL2, OFF, LB = '#0E2346', '#173459', '#1E6FD3', '#CFE8FA', '#FFC61A', '#F0B400', '#F4F7FC', '#7CC4F5'
V3 = json.load(open(os.path.join(HERE, 'v3text.json')))

def uri(p):
    return f'data:{mimetypes.guess_type(p)[0] or "image/png"};base64,' + base64.b64encode(open(p, 'rb').read()).decode()
_U = {}
def A(name):
    if name not in _U: _U[name] = uri(os.path.join(ASSETS, name))
    return _U[name]

CSS = """*{margin:0;padding:0;box-sizing:border-box}html,body{font-family:Montserrat,sans-serif;-webkit-font-smoothing:antialiased}
.t{position:relative;overflow:hidden}.a{position:absolute}.full{position:absolute;inset:0}
.H{font-weight:900;text-transform:uppercase;letter-spacing:-.01em;line-height:1.02}.H div{white-space:nowrap}
.K{font-weight:700;text-transform:uppercase;letter-spacing:.12em}"""
FIT = """<script>document.fonts.ready.then(()=>{document.querySelectorAll('[data-fit]').forEach(el=>{let s=parseFloat(el.dataset.fit);
const max=el.clientWidth;el.style.fontSize=s+'px';while(s>20&&[...el.children].some(c=>c.scrollWidth>max)){s-=2;el.style.fontSize=s+'px'}});document.body.dataset.ready=1})</script>"""

def star(x, y, c, s):
    return f'<svg class=a style="left:{x}px;top:{y}px" width={s} height={s} viewBox="0 0 100 100"><path d="M50 0 C54 36 64 46 100 50 C64 54 54 64 50 100 C46 64 36 54 0 50 C36 46 46 36 50 0Z" fill="{c}"/></svg>'
def poly(c, pts):
    return f'<div class=full style="background:{c};clip-path:polygon({pts})"></div>'
def page(w, h, bg, body):
    return f'<html><head><meta charset=utf-8><style>{CSS}</style></head><body><div class=t style="width:{w}px;height:{h}px;background:{bg}">{body}</div>{FIT}</body></html>'
def hl(lines, accent, color, acc_color, x, y, w, size):
    rows = ''.join(f'<div style="color:{acc_color if i in accent else color}">{l}</div>' for i, l in enumerate(lines))
    return f'<div class="a H" data-fit="{size}" style="left:{x}px;top:{y}px;width:{w}px;font-size:{size}px">{rows}</div>'
def eyebrow(t, x, y, c):
    return f'<div class="a K" style="left:{x}px;top:{y}px;font-size:24px;color:{c}">{t}</div>'
def up(s): return s.upper()

JOBS = []  # (name, html, w, h)
def job(name, w, h, bg, body):
    JOBS.append((name, page(w, h, bg, body), w, h)); return name

# ---------- shared ----------
def header():
    return job('hdr', 1200, 144, NAVY, f'<img class=a src="{A("tidy-logo.png")}" style="left:64px;top:22px;height:100px">'
               f'<div class=a style="left:192px;top:20px;font-size:13px;font-weight:700;color:{OFF}">®</div>'
               f'<div class=a style="left:216px;top:56px;font-size:26px;font-weight:600;letter-spacing:.42em;color:{OFF}">HOME CONCIERGE</div>')
def photo(name, src, h, bar=YEL):
    return job(name, 1200, h, NAVY, f'<div class=full style="background:url({A(src)}) center/cover"></div><div class=a style="left:0;right:0;bottom:0;height:8px;background:{bar}"></div>')
def cta(name, text):
    return job(name, 1040, 112, NAVY, f'<div class=a style="inset:0;border-radius:56px;background:{YEL};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:34px;color:{NAVY}">{text}&nbsp;&nbsp;→</div>')
def banner(name, text, h=160, bg=YEL, panel=YEL2, txt=NAVY, size=38, sub=None, subc=None):
    inner = f'<div class="H" data-fit="{size}" style="width:1072px;font-size:{size}px;color:{txt}">' + ''.join(f'<div>{t}</div>' for t in text) + '</div>'
    if sub: inner += f'<div style="margin-top:14px;font-weight:600;font-size:28px;color:{subc or txt}">{sub}</div>'
    return job(name, 1200, h, bg, poly(panel, '82% 0,100% 0,100% 100%,70% 100%') + f'<div class=a style="left:64px;right:64px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center">{inner}</div>')
def rating(n):
    return job(f'rate-{n}', 192, 112, NAVY, f'<div class=a style="inset:6px;border-radius:20px;background:{SKY};display:flex;align-items:center;justify-content:center;gap:10px;font-weight:800;font-size:40px;color:{NAVY}"><span style="color:{BLUE}">★</span>{n}</div>')

OBJ = {'home': 'brand-house.png', 'lawn': 'brand-lawn.png', 'car': 'brand-car.png'}
def objects(name, labels, files, bg=SKY, txt=NAVY, h=400):
    n = len(files); cw = 1072 // n
    cells = ''
    for i, (l, f) in enumerate(zip(labels, files)):
        x = 64 + i * cw
        cells += (f'<img class=a src="{A(f)}" style="left:{x + 10}px;top:36px;width:{cw - 20}px;height:{h - 150}px;object-fit:contain">'
                  f'<div class="a H" style="left:{x}px;width:{cw}px;top:{h - 96}px;text-align:center;font-size:40px;color:{txt}">{l}</div>')
        if i: cells += f'<div class="a H" style="left:{x - 20}px;top:{(h - 150) // 2 + 6}px;font-size:56px;color:{BLUE}">+</div>'
    return job(name, 1200, h, bg, cells)

# ---------- copy extraction ----------
def content(key):
    L = V3[key]['lines']
    end = max(i for i, x in enumerate(L) if x in ('More life. Less chores.', 'Más vida. Menos tareas.'))
    return L[1:end]
def disc_of(c): return c[-1]
def clean(s): return s.replace('  →', '').replace(' →', '').strip()

# ---------- email shell ----------
SW = {NAVY: 'sw-0e2346', NAVY2: 'sw-173459'}
F = 'font-family:Arial,Helvetica,sans-serif'
B = '{{ params.asset_base_url }}/v4'
def cell(inner, pad='0', bg=NAVY):
    return f'<tr><td bgcolor="{bg}" style="background:{bg};background-image:url({B}/{SW[bg]}.png);background-repeat:repeat;padding:{pad}">{inner}</td></tr>'
def img(name, w, h, alt, href=None):
    t = f'<img src="{B}/{name}.png" width="{w}" height="{h}" alt="{alt}" style="display:block;width:100%;max-width:{w}px;height:auto;border:0;outline:none">'
    return f'<a href="{href}" style="text-decoration:none">{t}</a>' if href else t
def p(text, size=16, lh=24, weight=400, color=OFF, top=0):
    return f'<div style="{F};font-size:{size}px;line-height:{lh}px;font-weight:{weight};color:{color};padding-top:{top}px">{text}</div>'
def h2(text, top=0): return p(text, 24, 30, 700, top=top)
def legal(text): return cell(p(text, 12, 18, color='#B8C9DF'), '0 32px 28px')
def footer(es):
    T = (('Más vida. Menos tareas.', 'Atención al cliente de Tidy', 'Preferencias de correo', 'Dejar de recibir correos', 'Privacidad') if es else
         ('More life. Less chores.', 'Tidy Customer Care', 'Email preferences', 'Unsubscribe', 'Privacy'))
    M = '#B8C9DF'
    inner = (p(T[0], 22, 28, 700) + p(f'{T[1]} · <a href="https://jointidy.co" style="color:{OFF};text-decoration:underline">jointidy.co</a>', 14, 22, top=8) +
             p(f'<a href="{{{{ params.preferences_url }}}}" style="color:{M}">{T[2]}</a> · <a href="{{{{ params.unsubscribe_url }}}}" style="color:{M}">{T[3]}</a> · <a href="{{{{ params.privacy_url }}}}" style="color:{M}">{T[4]}</a>', 12, 20, color=M, top=8) +
             p('Tidy Home Concierge LLC · 2121 Biscayne Blvd #1532, Miami, FL 33137', 12, 18, color=M, top=8))
    return cell(inner, '28px 32px 32px', NAVY2)
def ctacell(name, alt, href): return cell(img(name, 520, 56, alt, href), '4px 40px 16px')
def shell(lang, title, pre, rows):
    return (f'<!DOCTYPE html><html lang="{lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>{title}</title>'
            f'<style>body{{margin:0;padding:0;background:{NAVY}}}a{{color:inherit}}</style></head><body style="margin:0;padding:0;background:{NAVY}">'
            f'<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">{pre}</div>'
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{NAVY}" style="background:{NAVY};background-image:url({B}/sw-0e2346.png)"><tr><td align="center">'
            f'<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">'
            + cell(img('hdr', 600, 72, 'Tidy Home Concierge')) + ''.join(rows) + footer(lang == 'es') +
            '</table></td></tr></table></body></html>')

# ---------- types ----------
def t01(key, lang, svc):
    c = content(key); es = lang == 'es'
    hero = f'hero-01-{lang}'
    if hero not in [j[0] for j in JOBS]:
        job(hero, 1200, 440, BLUE, poly(NAVY, '70% 0,100% 0,100% 100%,52% 100%') + star(1060, 56, YEL, 70) +
            eyebrow(c[0], 64, 64, SKY) + hl([up(x) for x in c[1:3]], {1}, OFF, YEL, 64, 124, 900, 104))
        cta(f'cta-01-{lang}', clean(c[-1]))
    ph = f'photo-visit-{svc}'
    if ph not in [j[0] for j in JOBS]: photo(ph, f'visit-{svc}.jpg', 600)
    rates = ''.join(f'<td align="center" style="padding:0 4px"><a href="{{{{ params.rating_{n}_url }}}}" style="text-decoration:none">'
                    f'<img src="{B}/rate-{n}.png" width="96" height="56" alt="{n} / 5" style="display:block;width:96px;height:56px;border:0"></a></td>' for n in range(1, 6))
    rows = [cell(img(hero, 600, 220, ' '.join(c[1:3]))), cell(img(ph, 600, 300, '')),
            cell(h2(c[3]) + p(c[4], top=12) + p(c[5], top=12), '28px 32px 8px'),
            cell(h2(c[6], 12) + p(c[7], top=8), '12px 32px 16px'),
            cell(f'<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr>{rates}</tr></table>', '4px 20px 28px'),
            ctacell(f'cta-01-{lang}', clean(c[-1]), '{{ params.membership_url }}'), cell('', '0 0 20px')]
    return shell(lang, V3[key]['title'], V3[key]['pre'], rows)

SVC_NAME = {'home': ('HOME.', 'CASA.'), 'lawn': ('LAWN.', 'GRAMA.'), 'car': ('CAR.', 'AUTO.')}
def gift_banner(lang, n):
    name = f'bn-extra{n}-{lang}'
    if name not in [j[0] for j in JOBS]:
        t = {('en', 1): '+ 1 FREE PREMIUM EXTRA EVERY MONTH.', ('es', 1): '+ 1 EXTRA PREMIUM SIN COSTO CADA MES.',
             ('en', 2): '+ 2 FREE PREMIUM EXTRAS EVERY MONTH.', ('es', 2): '+ 2 EXTRAS PREMIUM SIN COSTO CADA MES.'}[(lang, n)]
        banner(name, [t])
    return name

def t02(key, lang, cur, rec, third):
    c = content(key); es = lang == 'es'
    hero = f'hero-02-{rec}-{lang}'
    if hero not in [j[0] for j in JOBS]:
        job(hero, 1200, 720, SKY, poly('#FFFFFF', '64% 0,100% 0,100% 100%,44% 100%') + star(1070, 50, YEL, 66) +
            eyebrow(c[3], 64, 60, BLUE) + hl([up(x) for x in c[0:2]], {1}, NAVY, BLUE, 64, 118, 860, 88) +
            f'<div class=a style="left:64px;top:340px;font-weight:600;font-size:30px;color:{NAVY}">{c[2]}</div>'
            f'<div class="a H" style="left:64px;top:470px;font-size:84px;color:{BLUE}">{c[4]}</div>'
            f'<div class=a style="left:66px;top:566px;width:440px;font-weight:600;font-size:28px;line-height:1.3;color:{NAVY}">{c[5]}</div>'
            f'<img class=a src="{A(OBJ[rec])}" style="right:36px;bottom:60px;width:500px">')
    bn = f'bn-02-{"third" if third else "second"}-{lang}'
    if bn not in [j[0] for j in JOBS]:
        two = {'en': ['3 SERVICES. 2 FREE PREMIUM EXTRAS.' if third else '2 SERVICES. 1 FREE PREMIUM EXTRA.'],
               'es': ['3 SERVICIOS. 2 EXTRAS PREMIUM SIN COSTO.' if third else '2 SERVICIOS. 1 EXTRA PREMIUM SIN COSTO.']}[lang]
        banner(bn, two, 320, size=56, sub=c[8])
    ct = f'cta-02-{lang}'
    if ct not in [j[0] for j in JOBS]: cta(ct, 'Ver mi precio' if es else 'See my price')
    rows = [cell(img(hero, 600, 360, f'{" ".join(c[0:2])} {c[4]} {c[5]}')), cell(img(bn, 600, 160, f'{c[6]} {c[7]} {c[8]}')),
            cell(p(c[9], 17, 26), '28px 32px 20px'), ctacell(ct, 'Ver mi precio' if es else 'See my price', '{{ params.recommendation_url }}'), legal(disc_of(c))]
    return shell(lang, V3[key]['title'], V3[key]['pre'], rows)

def t03(key, lang, cur, rec, third):
    c = content(key); es = lang == 'es'
    m = next(i for i, x in enumerate(c) if x in ('ONE MEMBERSHIP.', 'UNA MEMBRESÍA.'))
    labels = [x for x in c[2:m] if x != '+']
    hero = f'hero-03-{lang}'
    if hero not in [j[0] for j in JOBS]:
        job(hero, 1200, 510, NAVY, poly(BLUE, '0 62%,0 100%,58% 100%') + star(1060, 60, YEL, 70) +
            eyebrow('EL EQUIPO DE TU HOGAR' if es else 'YOUR HOME TEAM', 64, 64, YEL) + hl([up(x) for x in c[0:2]], {1}, OFF, LB, 64, 124, 1000, 88))
        banner(f'bn-03-{lang}', [f'{c[m]} {c[m + 1]}'], 240, bg=BLUE, panel='#1A62BC', txt=OFF, size=56)
        cta(f'cta-03-{lang}', clean(c[m + 6]))
    order = cur + [rec]
    ob = f'obj-03-{"-".join(order)}-{lang}'
    if ob not in [j[0] for j in JOBS]: objects(ob, labels, [OBJ[s] for s in order])
    rows = [cell(img(hero, 600, 255, ' '.join(c[0:2]))), cell(img(ob, 600, 200, ' + '.join(labels))),
            cell(img(f'bn-03-{lang}', 600, 120, f'{c[m]} {c[m + 1]}')),
            cell(p(c[m + 2], 17, 26) + h2(c[m + 3], 18) + p(c[m + 4], top=8), '28px 32px 24px'),
            cell(img(gift_banner(lang, 2 if third else 1), 600, 80, c[m + 5])),
            cell('', '20px 0 0'), ctacell(f'cta-03-{lang}', clean(c[m + 6]), '{{ params.recommendation_url }}'), legal(disc_of(c))]
    return shell(lang, V3[key]['title'], V3[key]['pre'], rows)

def t04(key, lang, cur, rec, third):
    c = content(key); es = lang == 'es'
    hero = f'hero-04-{lang}'
    if hero not in [j[0] for j in JOBS]:
        job(hero, 1200, 540, NAVY, poly(NAVY2, '74% 0,100% 0,100% 100%,56% 100%') + star(1050, 52, YEL, 70) +
            eyebrow('MÁS VIDA. MENOS TAREAS.' if es else 'MORE LIFE. LESS CHORES.', 64, 60, LB) +
            hl(['TU CASA ES', 'PARA VIVIRLA.', 'NO PARA', 'TRABAJARLA.'] if es else ['YOU LIVE HERE.', 'YOU DON’T', 'WORK HERE.'],
               {2, 3} if es else {2}, OFF, YEL, 64, 118, 980, 84 if es else 92))
        if 'photo-family' not in [j[0] for j in JOBS]: photo('photo-family', 'family-time.jpg', 640)
        cta(f'cta-04-{lang}', 'Ampliar el equipo de mi hogar' if es else 'Expand my home team')
        cta(f'cta-price-{lang}', 'Ver mi precio exacto' if es else 'See my exact price')
    i0 = c.index('{% if params.price_verified %}'); i1 = c.index('{% else %}')
    items = c[i0 + 1:i1]; pairs = list(zip(items[0::2], items[1::2]))
    noprice = c[i1 + 1]
    def row(label, val, big=False):
        vs = f'font-size:30px;line-height:36px;font-weight:700;color:#8FCDF5' if big else f'font-size:16px;line-height:24px;font-weight:700;color:{OFF}'
        ls = f'font-size:{18 if big else 16}px;line-height:24px;font-weight:{700 if big else 400};color:{OFF}'
        bt = '' if big else 'border-bottom:1px solid #34506C;'
        return f'<tr><td style="{F};{ls};padding:12px 0;{bt}">{label}</td><td align="right" style="{F};{vs};padding:12px 0;{bt}white-space:nowrap">{val}</td></tr>'
    trs = ''.join(row(l, v) for l, v in pairs[:-1]) + row('Total mensual' if es else 'Monthly total', pairs[-1][1], True)
    live = (h2(c[3]) + p(c[4], 12, 18, 700, '#8FCDF5', 14).replace('font-size:12px', 'font-size:12px;letter-spacing:2px') +
            '{% if params.price_verified %}' + f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:6px">{trs}</table>' +
            '{% else %}' + p(noprice, top=10) + '{% endif %}')
    gift_line = c[c.index('{% endif %}') + 1]; close = c[c.index('{% endif %}') + 2]
    ctas = ('{% if params.price_verified %}' + img(f'cta-04-{lang}', 520, 56, 'Ampliar el equipo de mi hogar' if es else 'Expand my home team', '{{ params.recommendation_url }}') +
            '{% else %}' + img(f'cta-price-{lang}', 520, 56, 'Ver mi precio exacto' if es else 'See my exact price', '{{ params.recommendation_url }}') + '{% endif %}')
    rows = [cell(img(hero, 600, 270, 'Tu casa es para vivirla. No para trabajarla.' if es else 'You live here. You don’t work here.')),
            cell(img('photo-family', 600, 320, '')), cell(live, '28px 32px 8px'),
            cell(img(gift_banner(lang, 2 if third else 1), 600, 80, gift_line)), cell(p(close), '28px 32px 20px'),
            cell(ctas, '0 40px 16px'), legal(disc_of(c))]
    return shell(lang, V3[key]['title'], V3[key]['pre'], rows)

def t05(key, lang, n, svcs):
    c = content(key); es = lang == 'es'
    hero = f'hero-05-{n}-{lang}'
    if hero not in [j[0] for j in JOBS]:
        job(hero, 1200, 730, YEL, poly(YEL2, '66% 0,100% 0,100% 100%,46% 100%') + star(1070, 50, NAVY, 60) +
            eyebrow('EL BENEFICIO DE TU MEMBRESÍA' if es else 'THE TIDY BUNDLE BENEFIT', 64, 60, NAVY) +
            hl([up(x) for x in c[0:2]], {1}, NAVY, BLUE, 64, 118, 980, 92) +
            f'<div class="a H" style="left:56px;top:330px;font-size:330px;line-height:1;color:{NAVY}">{c[2]}</div>'
            f'<div class="a H" style="left:{300 if n == 1 else 330}px;top:420px;font-size:64px;color:{NAVY}">{c[3]}</div>'
            f'<div class=a style="left:{304 if n == 1 else 334}px;top:500px;font-weight:600;font-size:34px;color:{NAVY}">{c[4]}</div>'
            f'<img class=a src="{A("gift-mark.png")}" style="right:60px;bottom:50px;width:190px">')
        cta(f'cta-05-{n}-{lang}', clean(c[-2]))
    ex = c[6:-3]; pairs = list(zip(ex[0::2], ex[1::2]))
    ob = f'obj-05-{"-".join(svcs)}-{lang}'
    if ob not in [j[0] for j in JOBS]:
        k = len(svcs); cw = 1072 // k; cells = f'<div class="a K" style="left:64px;top:40px;font-size:22px;color:{LB}">{c[5]}</div>'
        for i, ((lab, e), s) in enumerate(zip(pairs, svcs)):
            x = 64 + i * cw
            cells += (f'<img class=a src="{A(OBJ[s])}" style="left:{x + 10}px;top:92px;width:{cw - 20}px;height:150px;object-fit:contain">'
                      f'<div class="a H" style="left:{x}px;width:{cw}px;top:262px;text-align:center;font-size:36px;color:{OFF}">{lab}</div>'
                      f'<div class=a style="left:{x + 10}px;width:{cw - 20}px;top:310px;text-align:center;font-weight:600;font-size:24px;color:{SKY}">{e}</div>')
        job(ob, 1200, 380, NAVY2, cells)
    rows = [cell(img(hero, 600, 365, f'{" ".join(c[0:2])} {c[2]} {c[3]}. {c[4]}')),
            cell(img(ob, 600, 190, '; '.join(f'{a} {b}' for a, b in pairs))),
            cell(p(c[-3], 17, 26), '28px 32px 20px'), ctacell(f'cta-05-{n}-{lang}', clean(c[-2]), '{{ params.gift_url }}'), legal(disc_of(c))]
    return shell(lang, V3[key]['title'], V3[key]['pre'], rows)

# ---------- run ----------
def build():
    header(); [rating(n) for n in range(1, 6)]
    html = {}
    for key in sorted(V3):
        lang, rest = key[:2], key[3:]
        if rest.startswith('01-'): html[key] = t01(key, lang, rest.split('-')[-1])
        elif rest.startswith('05-'):
            parts = rest.split('-'); html[key] = t05(key, lang, int(parts[2]), parts[3:])
        else:
            m = re.match(r'(0[234])-(second|third)-(.+)-to-(\w+)$', rest)
            step, kind, cur, rec = m.groups()
            fn = {'02': t02, '03': t03, '04': t04}[step]
            html[key] = fn(key, lang, cur.split('-'), rec, kind == 'third')
    os.makedirs(IMG, exist_ok=True); os.makedirs(TPL, exist_ok=True)
    for k, h in html.items(): open(os.path.join(TPL, k + '.html'), 'w').write(h)
    from PIL import Image
    for h in ('0e2346', '173459'): Image.new('RGB', (8, 8), '#' + h).save(os.path.join(IMG, f'sw-{h}.png'))
    return html

async def render():
    async with async_playwright() as p_:
        b = await p_.chromium.launch(); pg = await b.new_page()
        for name, h, w, hh in JOBS:
            await pg.set_viewport_size({'width': w, 'height': hh})
            await pg.set_content(h, wait_until='load')
            await pg.wait_for_function('document.body.dataset.ready==1')
            await pg.screenshot(path=os.path.join(IMG, name + '.png'), clip={'x': 0, 'y': 0, 'width': w, 'height': hh})
        await b.close()

if __name__ == '__main__':
    h = build(); asyncio.run(render()); print(len(h), 'templates,', len(JOBS), 'images')
