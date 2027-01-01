"""Sat Jan 2 2027 — ChatGPT plan 'Plan social posts' chat, Jan 1 12:25 PM ET.
9 AM image (lawn, yellow) · 3 PM reel (car care, navy) · 7 PM image (neighbourhood, sky).
pro_lawn_g.jpg = pro_lawn.jpg with only its red hues shifted to orange (no-pink/red rule)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import tidy_post as P
from tidy_reel import T, bgd, star, pill, reel, render_reel, phtop, phfull, LIB
import tidy_reel as R

NB = bgd('var(--navy)', 'var(--blue)', 80, 58)

# ---------- 9 AM image: THE GRASS CAN WAIT. YOU CAN'T. ----------
IMG1 = P.page(f"""<div class=full style="background:var(--yel)"></div>
{P.photo('pro_lawn_g.jpg', 0, 662, '45% 40%')}
{P.panel('var(--yel2)', '78% 46%,100% 46%,100% 100%,58% 100%')}
{P.star(930, 712, 'var(--navy)', 64)}
{P.txt(720, 'Lawn / Your weekend', 'K n')}
{P.txt(790, 'The grass<br>can wait.<br><span class=b>You can\u2019t.</span>', 'H n', 'font-size:112px')}
{P.txt(1150, 'Recurring lawn care for your home.', 'B n', 'font-size:36px')}
{P.txt(1250, '<span class=pill style="background:var(--navy);color:#fff">See your lawn price</span>', '')}""")

# ---------- 7 PM image: RIGHT HERE. IN YOUR NEIGHBORHOOD. ----------
IMG3 = P.page(f"""<div class=full style="background:var(--sky)"></div>
{P.photo('fl03.jpg', 0, 691, '50% 14%')}
{P.panel('var(--blue)', '93% 48%,100% 48%,100% 100%,84% 100%')}
{P.star(880, 744, 'var(--navy)', 56)}
{P.txt(750, 'Tidy / Close to home', 'K n')}
{P.txt(820, 'Right here.<br>In your<br><span class=b>neighborhood.</span>', 'H n', 'font-size:84px;letter-spacing:-.02em')}
{P.txt(1110, 'Pinecrest. Kendall. Kendall West.', 'B n', 'font-size:36px')}
{P.txt(1210, '<span class=pill style="background:var(--navy);color:#fff">Check your ZIP</span>', '')}""")

# ---------- 3 PM reel: NOT JUST A WASH. CAR CARE. (12 s) ----------
TRANS_DIAG = '<div style="position:absolute;inset:0;background:rgba(30,111,211,.28);clip-path:polygon(82% 0,100% 0,100% 100%,60% 100%)"></div>'
c1 = (phfull('car_detail.jpg', '21% center') + TRANS_DIAG + star(860, 1000, 'var(--yel)', 90)
      + T(1080, 'Car / The finer details', 'k l', '', .05)
      + T(1150, 'Not just', 'h w', 'font-size:128px', .10)
      + T(1278, 'a wash.', 'h w', 'font-size:128px', .45)
      + T(1420, 'Car care.', 'h y', 'font-size:128px', 1.0, 'left'))
c2 = (R.SKY
      + T(640, 'Inside.', 'h n', 'font-size:150px', .05, 'left')
      + T(800, 'Outside.', 'h n', 'font-size:150px', .40, 'left')
      + T(960, 'The details.', 'h b', 'font-size:150px', .75, 'left'))
c3 = (phtop('pro_car.jpg', 1056, '38% center', 'var(--blue)')
      + '<div style="position:absolute;left:0;right:0;top:1056px;bottom:0;background:var(--navy);clip-path:polygon(80% 0,100% 0,100% 100%,58% 100%)"></div>'
      + star(880, 1100, 'var(--yel)', 70)
      + T(1120, 'Your car.', 'h w', 'font-size:96px', .10)
      + T(1225, 'Your driveway.', 'h y', 'font-size:96px', .50)
      + T(1370, 'At-home car care.', 'p w', 'font-size:46px', .85))
c4 = (NB + star(880, 300, 'var(--yel)', 90)
      + f'<div class=box style="top:300px"><div class=lock style="align-items:flex-start" data-in=.05 data-m=pop><span class=reg><img src="{LIB}logo.png" style="width:240px"></span><div class=hc style="font-size:24px;padding-left:0">HOME CONCIERGE</div></div></div>'
      + T(700, 'Car care.<br><span class=y>At home.</span>', 'h w', 'font-size:150px', .15)
      + T(1080, pill('Explore car care', 'var(--yel)', 'var(--navy)'), '', '', .35)
      + T(1250, 'jointidy.co', 'k l', '', .45))
REEL2 = reel([(3.2, c1), (2.6, c2), (3.0, c3), (3.2, c4)])

REELS = {'b3-02-not-just-a-wash': (REEL2, 2.2)}
IMAGES = {'b3-01-the-grass-can-wait': IMG1, 'b3-03-right-here': IMG3}

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/social_out'
    only = sys.argv[2:] or None
    for p in P.render({k: v for k, v in IMAGES.items() if not only or k in only}, out):
        print(p, round(P.pink_red_check(p) * 100, 2), '% pink/red')
    for k, ((html, secs), ct) in REELS.items():
        if only and k not in only: continue
        mp4, cov = render_reel(k, html, secs, out, cover_t=ct)
        print(mp4, secs, 's; cover', round(P.pink_red_check(cov) * 100, 2), '% pink/red')
