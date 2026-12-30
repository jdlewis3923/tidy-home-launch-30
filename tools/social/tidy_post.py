"""Tidy daily social post builder (Instagram + Facebook Page + Nextdoor share one image).

Design language = the live Instagram feed (build_v2): 1080x1440 portrait tiles, navy/blue/sky/yellow
colour fields split by one bold diagonal, heavy all-caps Montserrat headline, small caps eyebrow,
one body line, optional pill, one 4-point sparkle, real photos from ./library (free sources only).
No pink or red anywhere. Logo only via lockup() and never in a box.

Usage (from a day script):
    from tidy_post import *
    render({'b2-01-slug': page(f"...")}, out_dir)
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
LIB = 'file://' + os.path.join(HERE, 'library') + '/'
W, H = 1080, 1440

CSS = f"""
*{{margin:0;padding:0;box-sizing:border-box}}
:root{{--navy:#0E2346;--navy2:#16335F;--blue:#1E6FD3;--lb:#7CC4F5;--sky:#CFE8FA;--sky2:#EAF5FD;--band:#8FCDF5;--yel:#FFC61A;--yel2:#F0B400}}
html,body{{width:{W}px;height:{H}px;overflow:hidden;font-family:Montserrat,sans-serif;-webkit-font-smoothing:antialiased}}
.t{{position:relative;width:{W}px;height:{H}px;overflow:hidden}}
.a{{position:absolute}} .full{{position:absolute;inset:0}}
.ph{{position:absolute;background-size:cover;background-position:center}}
.H{{font-weight:900;text-transform:uppercase;letter-spacing:-.01em;line-height:.98}}
.K{{font-weight:700;text-transform:uppercase;font-size:28px;letter-spacing:.04em}}
.B{{font-weight:600;font-size:36px;line-height:1.3}}
.F{{font-weight:500;font-size:22px}}
.pill{{display:inline-block;font-weight:700;font-size:30px;padding:16px 34px;border-radius:999px}}
.w{{color:#fff}}.y{{color:var(--yel)}}.n{{color:var(--navy)}}.b{{color:var(--blue)}}.l{{color:var(--lb)}}
.L{{left:66px;right:66px}}
.lock{{display:flex;flex-direction:column;align-items:flex-start}}
.reg{{position:relative;display:inline-block}}
.reg:after{{content:'®';position:absolute;right:-22px;top:10px;font-size:20px;font-weight:700;color:#fff}}
.hc{{margin-top:10px;font-weight:600;letter-spacing:.42em;font-size:17px;color:#fff}}
"""

def star(x, y, c, s=80):
    return f'<svg class=a style="left:{x}px;top:{y}px" width={s} height={s} viewBox="0 0 100 100"><path d="M50 0 C54 36 64 46 100 50 C64 54 54 64 50 100 C46 64 36 54 0 50 C36 46 46 36 50 0Z" fill="{c}"/></svg>'

def diag(c, x1=72, x2=46, extra=''):
    return f'<div class=full style="background:{c};clip-path:polygon({x1}% 0,100% 0,100% 100%,{x2}% 100%);{extra}"></div>'

def panel(c, poly, extra=''):
    return f'<div class=full style="background:{c};clip-path:polygon({poly});{extra}"></div>'

def photo(img, top=0, h=H, pos='center', left=0, right=0):
    return f'<div class=ph style="left:{left}px;right:{right}px;top:{top}px;height:{h}px;background-image:url({LIB}{img});background-position:{pos}"></div>'

def obj(img, left, top, w):
    return f'<img class=a src="{LIB}{img}" style="left:{left}px;top:{top}px;width:{w}px">'

def shade(start=40, mid=.55, mid_at=62):
    return f'<div class=full style="background:linear-gradient(180deg,rgba(14,35,70,0) {start}%,rgba(14,35,70,{mid}) {mid_at}%,rgba(14,35,70,.96) 100%)"></div>'

def lockup(x, y, w=150):
    """Real TIDY logo + HOME CONCIERGE (wide-tracked Montserrat SemiBold). Never boxed."""
    return f'<div class="a lock" style="left:{x}px;top:{y}px"><span class=reg><img src="{LIB}logo.png" style="width:{w}px"></span><div class=hc>HOME CONCIERGE</div></div>'

def txt(top, html, cls='', extra=''):
    return f'<div class="a L {cls}" style="top:{top}px;{extra}">{html}</div>'

def page(body):
    return f"<!doctype html><html><head><meta charset=utf-8><style>{CSS}</style></head><body><div class=t>{body}</div></body></html>"

def render(tiles, out_dir):
    """tiles: {name: html}. Writes out_dir/<name>.jpg (1080x1440, q92) and returns the paths."""
    from playwright.sync_api import sync_playwright
    from PIL import Image
    os.makedirs(out_dir, exist_ok=True)
    paths = []
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': W, 'height': H})
        for k, v in tiles.items():
            hp = os.path.join(out_dir, k + '.html'); open(hp, 'w').write(v)
            pg.goto('file://' + hp); pg.wait_for_timeout(500)
            png = os.path.join(out_dir, k + '.png'); pg.screenshot(path=png)
            jp = os.path.join(out_dir, k + '.jpg'); Image.open(png).convert('RGB').save(jp, quality=92)
            os.remove(png); os.remove(hp); paths.append(jp)
        b.close()
    return paths

def pink_red_check(path):
    """Share of clearly pink/red pixels (hue <15 or >330, sat >.35, val >.35). Must be ~0."""
    from PIL import Image
    import colorsys
    im = Image.open(path).convert('RGB').resize((270, 360))
    bad = 0
    for r, g, b in im.getdata():
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if s > .35 and v > .35 and (h * 360 < 15 or h * 360 > 330): bad += 1
    return bad / (270 * 360)
