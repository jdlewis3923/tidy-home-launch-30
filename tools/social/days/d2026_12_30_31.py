import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from tidy_post import *

T = {}
# Wed Dec 30 9 AM — Lawn, Miami Spanish (ChatGPT spec 03). Real photo: kids playing on a cut lawn.
T['b1-03-tu-grama'] = page(f"""<div class=full style="background:var(--blue)"></div>
{photo('kids_161411.jpg', 0, 800, 'center 40%')}
{panel('var(--blue)', '0 52%,100% 47%,100% 100%,0 100%')}
{panel('var(--navy)', '78% 47%,100% 47%,100% 100%,60% 100%', 'opacity:.85')}
{star(940, 720, 'var(--yel)', 70)}
{txt(770, 'Grama / Tidy', 'K l')}
{txt(840, 'Tu grama.<br>Sin el<br><span class=y>trabajo.</span>', 'H w', 'font-size:112px')}
{txt(1190, 'Nosotros la cuidamos. Tú la disfrutas.', 'B w', 'font-size:34px')}
{txt(1290, '<span class=pill style="background:var(--yel);color:var(--navy)">Ver mi precio</span>')}""")

# Wed Dec 30 3 PM — Trust and safety (spec 04). Real photo: a Pro in the navy Tidy uniform at work.
T['b1-04-in-good-hands'] = page(f"""<div class=full style="background:var(--navy)"></div>
{photo('pro_clean_new.jpg', 0, 760, '42% center')}
{panel('var(--navy)', '0 50%,100% 46%,100% 100%,0 100%')}
{panel('var(--navy2)', '70% 46%,100% 46%,100% 100%,52% 100%')}
{star(930, 700, 'var(--yel)', 70)}
{txt(740, 'The people behind Tidy', 'K l')}
{txt(810, 'Your home.<br>In good<br><span class=y>hands.</span>', 'H w', 'font-size:112px')}
{txt(1160, 'Background-checked. Insured. Photo reports after every visit.', 'B w', 'font-size:32px')}
{txt(1270, '<span class=pill style="background:var(--yel);color:var(--navy)">Meet your Pro</span>')}""")

# Wed Dec 30 7 PM — At-home car care (spec 05). Product-object tile on sky.
T['b1-05-minus-the-trip'] = page(f"""<div class=full style="background:var(--sky)"></div>
{panel('var(--sky2)', '62% 0,100% 0,100% 58%,40% 100%,0 100%,0 92%')}
{star(940, 90, 'var(--navy)', 70)}
{txt(90, 'Car / At-home care', 'K b')}
{txt(160, 'The car wash.<br>Minus<br><span class=b>the trip.</span>', 'H n', 'font-size:110px')}
{obj('cut_car02.png', 60, 560, 960)}
<div class=a style="left:200px;right:200px;top:1060px;height:26px;border-radius:50%;background:rgba(14,35,70,.18);filter:blur(10px)"></div>
{txt(1140, 'Car care, right in your driveway.', 'B n', 'font-size:36px')}
{txt(1240, '<span class=pill style="background:var(--navy);color:#fff">Explore car care</span>')}""")

# Thu Dec 31 9 AM — 48-hour promise (spec 06). Typography tile, navy.
T['b1-06-we-make-it-right'] = page(f"""<div class=full style="background:var(--navy)"></div>
{diag('var(--navy2)', 66, 40)}
{star(930, 90, 'var(--yel)', 74)}
{txt(100, 'The Tidy promise', 'K l')}
{txt(180, 'We make<br><span class=y>it right.</span>', 'H w', 'font-size:132px')}
<div class=a style="left:66px;right:66px;top:520px;height:5px;background:var(--lb)"></div>
{txt(560, '48', 'H l', 'font-size:420px;letter-spacing:-.04em;line-height:.9')}
{txt(960, 'Hours', 'H w', 'font-size:84px')}
{txt(1080, 'Not right? Tell us within 48 hours and we come back and fix it, free.', 'B w', 'font-size:34px')}
{txt(1260, '<span class=pill style="background:var(--yel);color:var(--navy)">See our promise</span>')}""")

# Thu Dec 31 3 PM — Bundle gift (spec 07). Yellow field, navy equation band.
T['b1-07-more-perks'] = page(f"""<div class=full style="background:var(--yel)"></div>
{diag('var(--yel2)', 70, 50)}
{star(930, 90, 'var(--navy)', 74)}
{txt(100, 'The Tidy bundle benefit', 'K n')}
{txt(180, 'More care.<br><span class=b>More perks.</span>', 'H n', 'font-size:120px')}
<div class=a style="left:0;right:0;top:520px;height:520px;background:var(--navy)"></div>
{txt(580, '2 services', 'H w', 'font-size:120px')}
{txt(720, '=', 'H y', 'font-size:110px')}
{txt(850, '1 free<br>premium extra', 'H y', 'font-size:72px;line-height:1.02')}
{txt(1090, 'Every month. Included with your bundle.', 'B n', 'font-size:36px')}
{txt(1250, '<span class=pill style="background:var(--navy);color:#fff">Build my Tidy</span>')}""")

# Thu Dec 31 7 PM — New Year lifestyle (spec 08). Full-bleed real photo, navy gradient, logo.
T['b1-08-make-time-for-life'] = page(f"""{photo('dad_156415.jpg', 0, 1440, '58% center')}
{shade(30, .6, 58)}
{panel('rgba(30,111,211,.22)', '74% 0,100% 0,100% 100%,56% 100%')}
{lockup(66, 70, 150)}
{star(940, 80, 'var(--yel)', 70)}
{txt(900, '2027 / More life', 'K l')}
{txt(970, 'Make time<br><span class=y>for life.</span>', 'H w', 'font-size:124px')}
{txt(1230, 'More memories. Less chores.', 'B w', 'font-size:36px')}
{txt(1310, 'Happy 2027, Miami.', 'F w', 'font-size:26px;font-weight:700;letter-spacing:.04em')}""")

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/social_out'
    for p in render(T, out):
        print(p, round(pink_red_check(p) * 100, 2), '% pink/red')
