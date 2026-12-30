"""Tidy reel builder (1080x1920, 30 fps, H.264). Same design language as tidy_post.py.

Scenes are (seconds, html) pairs; elements animate in with data-in=<delay> data-m=up|pop|left|strike|count.
Helpers: NAVY/YEL/BLUE/SKY backgrounds, phtop(img,h,pos,panel), phfull(img,pos), T(top,html,cls,style,delay,mode),
end(line1,line2,...), star, pill, logo. Images come from ./library (pass the file name WITH extension).

    from tidy_reel import *
    html, secs = reel([(2.5, NAVY + T(700, 'Hello', 'h w', 'font-size:150px')), (3, end('A', 'B'))])
    render_reel('b2-02-slug', html, secs, out_dir)   # -> out_dir/b2-02-slug.mp4 + cover .jpg
"""
import os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
LIB = 'file://' + os.path.join(HERE, 'library') + '/'
CSS = """
*{margin:0;padding:0;box-sizing:border-box}
:root{--navy:#0E2346;--navy2:#16335F;--blue:#1E6FD3;--lb:#7CC4F5;--sky:#CFE8FA;--sky2:#EAF5FD;--band:#8FCDF5;--yel:#FFC61A;--yel2:#F0B400;--edge:#3D9BE9}
html,body{width:1080px;height:1920px;overflow:hidden;font-family:Montserrat,sans-serif;background:#12244A}
.sc{position:absolute;inset:0;overflow:hidden;opacity:0}
.bg{position:absolute;inset:-2%;background-size:cover;background-position:center}
.sh{position:absolute;inset:0;background:linear-gradient(180deg,rgba(11,26,56,.15) 0%,rgba(11,26,56,0) 30%,rgba(11,26,56,.6) 60%,rgba(11,26,56,.95) 100%)}
.h{font-weight:800;text-transform:uppercase;letter-spacing:-.005em;line-height:1}.l{color:var(--lb)}
.k{font-weight:700;letter-spacing:.02em;text-transform:uppercase;font-size:34px}
.p{font-weight:600;font-size:46px;line-height:1.3}
.w{color:#fff}.y{color:var(--yel)}.n{color:var(--navy)}.b{color:var(--blue)}
.bar{width:140px;height:14px;background:var(--yel);border-radius:7px}
.cta{display:inline-block;background:var(--yel);color:var(--navy);font-weight:700;font-size:42px;padding:24px 50px;border-radius:999px}
.box{position:absolute;left:90px;right:90px}
.lock{display:flex;flex-direction:column;align-items:center}
.lock .hc{margin-top:22px;font-weight:600;letter-spacing:.42em;font-size:30px;color:#fff;padding-left:.42em}
.reg{position:relative}.reg:after{content:'®';position:absolute;right:-30px;top:26px;font-size:30px;font-weight:700;color:#fff}
.strike{position:relative}
.strike i{position:absolute;left:0;top:52%;height:8px;background:var(--blue);border-radius:4px;width:0}
"""
JS = """
const ease=p=>1-Math.pow(1-p,3), cl=x=>Math.max(0,Math.min(1,x));
const scenes=[...document.querySelectorAll('.sc')];
window.setT=function(t){
 scenes.forEach(s=>{const a=+s.dataset.s, d=+s.dataset.d, f=s.dataset.last?0:.35;
  let o=cl((t-a)/.35)*(s.dataset.first?1:1); if(s.dataset.first&&t<.35) o=1;
  o=Math.min(o, s.dataset.last?1:cl((a+d+f-t)/f)); s.style.opacity=o; s.style.visibility=o>0?'visible':'hidden';
  const lt=t-a;
  const bg=s.querySelector('.bg'); if(bg){const z=+(bg.dataset.z||0.08); bg.style.transform=`scale(${1+z*cl(lt/d)})`;}
  s.querySelectorAll('[data-in]').forEach(e=>{const p=ease(cl((lt-(+e.dataset.in))/(+e.dataset.dur||.55)));
    const m=e.dataset.m||'up';
    if(m==='up'){e.style.opacity=p;e.style.transform=`translateY(${(1-p)*70}px)`;}
    else if(m==='pop'){e.style.opacity=p;e.style.transform=`scale(${.6+.4*p})`;}
    else if(m==='left'){e.style.opacity=p;e.style.transform=`translateX(${(1-p)*-120}px)`;}
    else if(m==='strike'){e.style.width=(p*100)+'%';}
    else if(m==='count'){const v=Math.round(+e.dataset.from+(+e.dataset.to-(+e.dataset.from))*p);e.textContent=(e.dataset.pre||'')+v;}
  });
 });
};
setT(0);
"""
def reel(scenes):
    t=0; out=''
    for i,(d,html) in enumerate(scenes):
        flags=(' data-first=1' if i==0 else '')+(' data-last=1' if i==len(scenes)-1 else '')
        out+=f'<div class=sc data-s={t} data-d={d}{flags}>{html}</div>'
        t+=d
    return f"<!doctype html><html><head><meta charset=utf-8><style>{CSS}</style></head><body>{out}<script>{JS}</script></body></html>", t

def ph(img,pos='center',z=.08): return f'<div class=bg data-z={z} style="background-image:url({LIB}{img});background-position:{pos}"></div><div class=sh></div>'
def big(txt,top=1180,size=150,cls='w',d=.15): return f'<div class=box style="top:{top}px"><div class="h {cls}" style="font-size:{size}px" data-in={d}>{txt}</div></div>'
def endcard(line1,line2,logo=False,bg='var(--navy)',fs=104):
    lg=f'<div class=lock data-in=.1 data-m=pop style="margin-bottom:80px"><span class=reg><img src="{LIB}logo.png" style="width:320px"></span><div class=hc>HOME CONCIERGE</div></div>' if logo else ''
    return f'''<div style="position:absolute;inset:0;background:{bg}"></div>
<div style="position:absolute;left:90px;right:90px;top:{430 if logo else 620}px;text-align:center">{lg}
<div class="h w" style="font-size:{fs}px" data-in=.3>{line1}</div><div class="h y" style="font-size:{fs}px;margin-top:10px" data-in=.45>{line2}</div>
<div style="margin-top:90px" data-in=.7><span class=cta>Book my Tidy</span></div>
<div class="k w" style="margin-top:50px;opacity:.75" data-in=.85>jointidy.co</div></div>'''

def star(x,y,c,s=110): return f'<svg style="position:absolute;left:{x}px;top:{y}px" width={s} height={s} viewBox="0 0 100 100"><path d="M50 0 C54 36 64 46 100 50 C64 54 54 64 50 100 C46 64 36 54 0 50 C36 46 46 36 50 0Z" fill="{c}"/></svg>'
def bgd(c1,c2,x1=78,x2=45): return f'<div style="position:absolute;inset:0;background:{c1}"></div><div style="position:absolute;inset:0;background:{c2};clip-path:polygon({x1}% 0,100% 0,100% 100%,{x2}% 100%)"></div>'
NAVY=bgd('var(--navy)','var(--navy2)'); YEL=bgd('var(--yel)','var(--yel2)',72,50); BLUE=bgd('var(--blue)','var(--navy2)',76,52); SKY=bgd('var(--sky)','var(--band)',76,56)
def logo(x,y,w): return f'<img src="{LIB}logo.png" style="position:absolute;left:{x}px;top:{y}px;width:{w}px" data-in=.05 data-m=pop>'
def pill(t,bg,fg): return f'<span style="display:inline-block;background:{bg};color:{fg};font-weight:700;font-size:42px;padding:24px 50px;border-radius:999px">{t}</span>'
def phtop(img,h,pos,panel): return f'<div style="position:absolute;inset:0;background:{panel}"></div><div style="position:absolute;left:0;right:0;top:0;height:{h}px;overflow:hidden"><div class=bg data-z=.06 style="background-image:url({LIB}{img});background-position:{pos}"></div></div>'
def phfull(img,pos): return f'<div class=bg data-z=.07 style="background-image:url({LIB}{img});background-position:{pos}"></div><div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,35,70,0) 40%,rgba(14,35,70,.6) 62%,rgba(14,35,70,.95) 100%)"></div>'
def T(top,html,cls,style='',d=.15,m='up'): return f'<div class=box style="top:{top}px"><div class="{cls}" style="{style}" data-in={d} data-m={m}>{html}</div></div>'
def end(l1,l2,bg=NAVY,c2='y',btn='Book my Tidy',sub='jointidy.co',lg=False):
    return bg+(logo(90,300,300) if lg else '')+star(860,300,'var(--lb)')+T(700,l1+f'<br><span class={c2}>'+l2+'</span>','h w','font-size:112px',.2)+T(1160,pill(btn,'var(--yel)','var(--navy)'),'','',.6)+T(1340,sub,'k l','',.8)


def render_reel(name, html, secs, out_dir, cover_t=None):
    """Renders frames with Playwright, encodes with ffmpeg (veryfast, crf 18). Returns (mp4, cover_jpg)."""
    from playwright.sync_api import sync_playwright
    os.makedirs(out_dir, exist_ok=True)
    fd = os.path.join(out_dir, name + '_frames'); os.makedirs(fd, exist_ok=True)
    hp = os.path.join(out_dir, name + '.html'); open(hp, 'w').write(html)
    cover = os.path.join(out_dir, name + '_cover.jpg')
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1080, 'height': 1920})
        pg.goto('file://' + hp); pg.wait_for_timeout(500)
        for i in range(int(secs * 30)):
            pg.evaluate(f'setT({i/30})'); pg.screenshot(path=f'{fd}/{i:04d}.jpg', type='jpeg', quality=92)
        pg.evaluate(f'setT({cover_t if cover_t is not None else secs*0.3})'); pg.screenshot(path=cover, type='jpeg', quality=92)
        b.close()
    mp4 = os.path.join(out_dir, name + '.mp4')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '30', '-i', f'{fd}/%04d.jpg', '-c:v', 'libx264',
                    '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4], check=True)
    subprocess.run(['rm', '-rf', fd, hp])
    return mp4, cover
