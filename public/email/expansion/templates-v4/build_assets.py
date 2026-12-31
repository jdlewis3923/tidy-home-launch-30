"""Tidy email V4 artwork (ChatGPT spec, Dec 31 2026). Renders 2x PNGs with real Montserrat via Playwright."""
import os, sys, json, asyncio, base64, mimetypes
def uri(path):
    m=mimetypes.guess_type(path)[0] or 'image/png'
    return f'data:{m};base64,'+base64.b64encode(open(path,'rb').read()).decode()
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.abspath(os.path.join(HERE, '..', 'pkg', 'assets'))
LIB = os.path.abspath(os.path.join(HERE, '..', '..', 'tidy-home-launch-30', 'tools', 'social', 'library'))
OUT = os.path.join(HERE, 'out')
NAVY, NAVY2, BLUE, SKY, YEL, YEL2, OFF = '#0E2346', '#173459', '#1E6FD3', '#CFE8FA', '#FFC61A', '#F0B400', '#F4F7FC'

CSS = """*{margin:0;padding:0;box-sizing:border-box}html,body{font-family:Montserrat,sans-serif;-webkit-font-smoothing:antialiased}
.t{position:relative;overflow:hidden}.a{position:absolute}.full{position:absolute;inset:0}
.H{font-weight:900;text-transform:uppercase;letter-spacing:-.01em;line-height:1.0}
.K{font-weight:700;text-transform:uppercase;letter-spacing:.12em}"""

def star(x, y, c, s):
    return f'<svg class=a style="left:{x}px;top:{y}px" width={s} height={s} viewBox="0 0 100 100"><path d="M50 0 C54 36 64 46 100 50 C64 54 54 64 50 100 C46 64 36 54 0 50 C36 46 46 36 50 0Z" fill="{c}"/></svg>'

def diag(c, x1, x2):
    return f'<div class=full style="background:{c};clip-path:polygon({x1}% 0,100% 0,100% 100%,{x2}% 100%)"></div>'

def page(w, h, bg, body):
    return f'<html><head><meta charset=utf-8><style>{CSS}</style></head><body><div class=t style="width:{w}px;height:{h}px;background:{bg}">{body}</div></body></html>'

def header():
    body = (f'<img class=a src="{uri(ASSETS+'/tidy-logo.png')}" style="left:64px;top:22px;height:100px">'
            f'<div class=a style="left:192px;top:20px;font-size:13px;font-weight:700;color:{OFF}">®</div>'
            f'<div class=a style="left:216px;top:56px;font-size:26px;font-weight:600;letter-spacing:.42em;color:{OFF}">HOME CONCIERGE</div>')
    return page(1200, 144, NAVY, body)

def hero(eyebrow, lines, accent_idx, accent=YEL, bg=NAVY, panel=NAVY2, h=540, size=92, star_c=YEL, eye_c='#7CC4F5', txt=OFF):
    spans = ''.join(f'<div style="color:{accent if i in accent_idx else txt}">{l}</div>' for i, l in enumerate(lines))
    body = (diag(panel, 74, 56) + star(1050, 52, star_c, 70) +
            f'<div class="a K" style="left:64px;top:60px;font-size:24px;color:{eye_c}">{eyebrow}</div>'
            f'<div class="a H" style="left:64px;right:160px;top:118px;font-size:{size}px">{spans}</div>')
    return page(1200, h, bg, body)

def photo(img, h=640, bar=YEL):
    body = (f'<div class=full style="background:url({uri(img)}) center/cover"></div>'
            f'<div class=a style="left:0;right:0;bottom:0;height:8px;background:{bar}"></div>')
    return page(1200, h, NAVY, body)

def banner(text, h=160, bg=YEL, panel=YEL2, txt=NAVY, size=40):
    body = (diag(panel, 82, 70) + f'<div class="a H" style="left:64px;right:64px;top:0;bottom:0;display:flex;align-items:center;font-size:{size}px;color:{txt}">{text}</div>')
    return page(1200, h, bg, body)

def cta(text, w=1040, h=112, bg=NAVY, pill=YEL, txt=NAVY):
    body = (f'<div class=a style="left:0;top:0;width:{w}px;height:{h}px;border-radius:{h//2}px;background:{pill};display:flex;align-items:center;justify-content:center;'
            f'font-weight:800;font-size:34px;color:{txt}">{text}&nbsp;&nbsp;→</div>')
    return page(w, h, bg, body)

async def render(jobs):
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page()
        for name, html, w, h in jobs:
            await pg.set_viewport_size({'width': w, 'height': h})
            await pg.set_content(html, wait_until='load')
            await pg.wait_for_timeout(150)
            await pg.screenshot(path=os.path.join(OUT, name + '.png'), clip={'x': 0, 'y': 0, 'width': w, 'height': h})
        await b.close()

if __name__ == '__main__':
    fam = os.path.join(ASSETS, 'family-time.jpg')
    jobs = [
        ('hdr', header(), 1200, 144),
        ('hero-04-en', hero('MORE LIFE. LESS CHORES.', ['YOU LIVE HERE.', "YOU DON'T", 'WORK HERE.'], {2}), 1200, 540),
        ('hero-04-es', hero('MÁS VIDA. MENOS TAREAS.', ['TU CASA ES', 'PARA VIVIRLA.', 'NO PARA', 'TRABAJARLA.'], {2, 3}, size=84), 1200, 540),
        ('photo-family', photo(fam), 1200, 640),
        ('bn-extra1-en', banner('+ 1 FREE PREMIUM EXTRA EVERY MONTH.', size=38), 1200, 160),
        ('bn-extra1-es', banner('+ 1 EXTRA PREMIUM SIN COSTO CADA MES.', size=38), 1200, 160),
        ('cta-04-en', cta('Expand my home team'), 1040, 112),
        ('cta-04-es', cta('Ampliar el equipo de mi hogar'), 1040, 112),
        ('cta-price-en', cta('See my exact price'), 1040, 112),
        ('cta-price-es', cta('Ver mi precio exacto'), 1040, 112),
    ]
    asyncio.run(render(jobs))
    print('ok', len(jobs))
