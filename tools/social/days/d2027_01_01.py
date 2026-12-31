"""Fri Jan 1 2027 (New Year's Day) — ChatGPT plan 'Plan social posts' chat, Dec 31 12:30 PM ET.
9 AM reel (house cleaning, morning after) · 3 PM image (how it works) · 7 PM reel (founding countdown)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import tidy_post as P
import tidy_reel as R
from tidy_reel import T, bgd, star, pill, reel, render_reel, phtop, LIB

NB = bgd('var(--navy)', 'var(--blue)', 80, 58)   # navy field, Tidy blue diagonal on the right


def lower_diag(top, c):   # darker diagonal inside a lower colour panel
    return f'<div style="position:absolute;left:0;right:0;top:{top}px;bottom:0;background:{c};clip-path:polygon(78% 0,100% 0,100% 100%,56% 100%)"></div>'


# ---------- 9 AM reel: THE PARTY IS OVER. THE MESS ISN'T. (12 s) ----------
s1 = (phtop('couch_171020_g.jpg', 1000, '50% 60%', 'var(--sky)') + lower_diag(1000, 'var(--band)')
      + star(900, 1040, 'var(--navy)', 70)
      + T(1040, 'Home / The morning after', 'k b', '', .05)
      + T(1110, 'The party', 'h n', 'font-size:118px', .10)
      + T(1228, 'is over.', 'h n', 'font-size:118px', .55, 'pop')
      + T(1370, 'The mess', 'h b', 'font-size:118px', 1.25, 'left')
      + T(1488, "isn't.", 'h b', 'font-size:118px', 1.35, 'left'))
s2 = (NB + star(860, 330, 'var(--yel)', 90)
      + T(640, 'Spend the day', 'h w', 'font-size:100px', .10)
      + T(760, '<span class=strike>cleaning.<i data-in=1.1 data-m=strike style="height:16px;background:var(--blue);top:44%"></i></span>', 'h w', 'font-size:100px;display:inline-block', .30)
      + T(930, "Or don't.", 'h y', 'font-size:150px', 1.5, 'pop'))
s3 = (phtop('kitchen_164908.jpg', 1060, '45% center', 'var(--sky)') + lower_diag(1060, 'var(--band)')
      + T(1110, 'A fresh start.', 'h n', 'font-size:96px', .10)
      + T(1220, 'On repeat.', 'h b', 'font-size:96px', .45)
      + T(1360, 'Recurring house cleaning.', 'p n', 'font-size:44px', .8))
s4 = (NB + star(860, 360, 'var(--yel)', 100)
      + T(640, 'Less mess.<br><span class=y>More life.</span>', 'h w', 'font-size:128px', .10)
      + T(1000, pill('Explore home care', 'var(--yel)', 'var(--navy)'), '', '', .4)
      + T(1170, 'jointidy.co', 'k l', '', .55))
REEL1 = reel([(3.0, s1), (2.5, s2), (3.0, s3), (3.5, s4)])

# ---------- 7 PM reel: 9 DAYS LEFT. (13 s) ----------
r1 = (R.YEL + star(860, 300, 'var(--navy)', 90)
      + T(330, 'Tidy / Founding homes', 'k n', '', .02)
      + T(420, '<span data-in=0 data-dur=.65 data-m=count data-from=1 data-to=9>9</span>', 'h n', 'font-size:620px;line-height:.85;letter-spacing:-.04em', 0, 'pop')
      + T(980, 'Days', 'h n', 'font-size:170px', .05)
      + T(1150, 'left.', 'h b', 'font-size:170px', .12)
      + T(1420, 'Founding rates end January 10.', 'p n', 'font-size:44px', .5))
r2 = (NB + star(860, 330, 'var(--yel)', 90)
      + T(480, 'Up to', 'h w', 'font-size:110px', .05)
      + T(590, '$50', 'h y', 'font-size:400px;letter-spacing:-.03em;line-height:.95', .3, 'pop')
      + T(1000, 'off your<br>first month.', 'h w', 'font-size:110px', .7))
r3 = (R.SKY + star(860, 330, 'var(--navy)', 90)
      + T(470, '$0', 'h b', 'font-size:420px;letter-spacing:-.03em;line-height:.9', .02, 'pop')
      + T(870, 'to book.', 'h n', 'font-size:130px', .15)
      + '<div class=box style="top:1060px"><div data-in=.5 data-m=strike style="height:8px;background:var(--navy);border-radius:4px;width:0"></div></div>'
      + T(1120, 'No card<br>required.', 'h n', 'font-size:130px', .8))
r4 = (NB + star(880, 300, 'var(--yel)', 90)
      + f'<div class=box style="top:300px"><div class=lock style="align-items:flex-start" data-in=.05 data-m=pop><span class=reg><img src="{LIB}logo.png" style="width:240px"></span><div class=hc style="font-size:24px;padding-left:0">HOME CONCIERGE</div></div></div>'
      + T(700, 'Founding<br><span class=y>homes.</span>', 'h w', 'font-size:150px', .2)
      + T(1080, pill('See your price', 'var(--yel)', 'var(--navy)'), '', '', .45)
      + T(1250, 'jointidy.co', 'k l', '', .55)
      + T(1330, 'Ends Jan 10 or earlier if your ZIP fills.<br>Terms apply.', 'p w', 'font-size:41px;line-height:1.35;opacity:.85;font-weight:500', .6))
REEL3 = reel([(3.0, r1), (3.0, r2), (3.0, r3), (4.0, r4)])

# ---------- 3 PM image: TELL US ONCE. WE TAKE IT FROM THERE. ----------
IMG2 = P.page(f"""<div class=full style="background:var(--blue)"></div>
{P.photo('coffee_175852.jpg', 0, 662, '50% 45%')}
{P.panel('var(--navy)', '80% 46%,100% 46%,100% 100%,62% 100%')}
{P.star(920, 716, 'var(--yel)', 70)}
{P.txt(730, 'Tidy / How it works', 'K l')}
{P.txt(800, 'Tell us <span class=y>once.</span><br>We take it<br>from there.', 'H w', 'font-size:106px')}
{P.txt(1160, 'Your preferences. Your recurring schedule.', 'B w', 'font-size:36px')}""")

REELS = {'b2-01-the-party-is-over': (REEL1, 2.0), 'b2-03-nine-days-left': (REEL3, 1.5)}
IMAGES = {'b2-02-tell-us-once': IMG2}

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/social_out'
    only = sys.argv[2:] or None
    for p in P.render({k: v for k, v in IMAGES.items() if not only or k in only}, out):
        print(p, round(P.pink_red_check(p) * 100, 2), '% pink/red')
    for k, ((html, secs), ct) in REELS.items():
        if only and k not in only: continue
        mp4, cov = render_reel(k, html, secs, out, cover_t=ct)
        print(mp4, secs, 's; cover', round(P.pink_red_check(cov) * 100, 2), '% pink/red')
