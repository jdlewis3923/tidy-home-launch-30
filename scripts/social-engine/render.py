"""Renders the social content bank as 1080x1350 PNG cards (Pillow).
Real, credited photos only (src/assets/PHOTO-CREDITS.md); the only logo is the real circle badge,
and only on hiring and pricing cards. Usage: python3 render.py <photo_index.json> <fonts_dir> <out_dir>"""
import sys, os, json, hashlib, re
from PIL import Image, ImageDraw, ImageFont, ImageFilter
sys.path.insert(0, os.path.dirname(__file__))
import content_linkedin, content_meta

W, H, M = 1080, 1350, 76
NAVY, BLUE, YEL, IVORY, WHITE = (15, 23, 42), (37, 99, 235), (245, 197, 24), (247, 244, 236), (255, 255, 255)
SLATE, MUTED, MIST, SKY, LINE = (71, 85, 105), (203, 213, 225), (232, 236, 243), (219, 234, 254), (226, 232, 240)
PHOTO = {"sunset-mobile": "neighbor-hero-sunset-mobile", "login-dusk": "login-miami-dusk-hd", "founding-exterior": "founding-exterior-mobile",
         "sunset-desktop": "neighbor-hero-sunset-desktop", "service-cleaning": "service-cleaning-desktop", "svc-cleaning": "svc-cleaning-hd",
         "family-clean-home": "founding-step-family-clean-home", "cleaning-kitchen": "cleaning-kitchen-mobile"}
FOCUS = {"service-cleaning": (.55, .6), "arrival-cleaning": (.5, .5), "planner": (.45, .5), "family-clean-home": (.45, .55), "login-dusk": (.5, .7),
         "founding-exterior": (.42, .5), "sunset-mobile": (.5, .45), "hero-miami-home": (.5, .45), "leisure": (.55, .6)}

INDEX, FONTS, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
PH = json.load(open(INDEX))
_f = {}
def F(weight, size):
    k = (weight, size)
    if k not in _f: _f[k] = ImageFont.truetype(os.path.join(FONTS, f"Poppins-{weight}.ttf"), size)
    return _f[k]

def wrap(d, text, font, maxw):
    lines = []
    for para in text.split("\n"):
        cur = ""
        for w in para.split():
            t = (cur + " " + w).strip()
            if d.textlength(t, font=font) <= maxw or not cur: cur = t
            else: lines.append(cur); cur = w
        lines.append(cur)
    return lines

def block(d, x, y, text, font, fill, maxw, lh=1.16, align="left"):
    step = int(font.size * lh)
    for ln in wrap(d, text, font, maxw):
        tx = x if align == "left" else x + (maxw - d.textlength(ln, font=font)) / 2
        d.text((tx, y), ln, font=font, fill=fill); y += step
    return y

def fit(d, text, weight, maxw, maxh, hi, lo=38, lh=1.16):
    for size in range(hi, lo - 1, -2):
        f = F(weight, size)
        if len(wrap(d, text, f, maxw)) * int(size * lh) <= maxh: return f
    return F(weight, lo)

def pill(d, x, y, text, bg, fg, size=25):
    f = F("Bold", size); t = text.upper(); tw = sum(d.textlength(c, font=f) + 2.2 for c in t)
    h = size + 26; d.rounded_rectangle((x, y, x + tw + 44, y + h), h // 2, fill=bg)
    cx = x + 22
    for c in t: d.text((cx, y + 11), c, font=f, fill=fg); cx += d.textlength(c, font=f) + 2.2
    return y + h

def check(d, x, y, s, bg, fg):
    d.rounded_rectangle((x, y, x + s, y + s), s // 4, fill=bg)
    d.line([(x + s * .25, y + s * .52), (x + s * .43, y + s * .7), (x + s * .76, y + s * .3)], fill=fg, width=max(5, s // 9), joint="curve")

def cover(key, w, h):
    src = PH[PHOTO.get(key, key)][2]
    im = Image.open(src).convert("RGB"); fx, fy = FOCUS.get(key, (.5, .5))
    sc = max(w / im.width, h / im.height); nw, nh = round(im.width * sc), round(im.height * sc)
    im = im.resize((nw, nh), Image.LANCZOS)
    x = min(max(round(nw * fx - w / 2), 0), nw - w); y = min(max(round(nh * fy - h / 2), 0), nh - h)
    return im.crop((x, y, x + w, y + h))

def fade(im, box, color, a0, a1, horizontal=False):
    x0, y0, x1, y1 = box; w, h = x1 - x0, y1 - y0
    n = w if horizontal else h
    g = Image.linear_gradient("L").resize((1, n)).point(lambda v: round(a0 + (a1 - a0) * v / 255))
    mask = g.rotate(90, expand=True).resize((w, h)) if horizontal else g.resize((w, h))
    im.paste(Image.new("RGB", (w, h), color), (x0, y0), mask)

def badge(im, x, y, s=112):
    logo = Image.open(os.path.join(os.path.dirname(__file__), "..", "..", "tidy-logo-circle.png")).convert("RGBA").resize((s, s), Image.LANCZOS)
    im.paste(logo, (x, y), logo)

def rows(d, x, y, items, font, fill, gap, mark, maxw):
    for it in items:
        ms = int(font.size * 1.15)
        mark(d, x, y + 2, ms)
        y2 = block(d, x + ms + 26, y, it, font, fill, maxw - ms - 26, 1.2)
        y = y2 + gap
    return y

def t_quote(p, v):
    bg, fg, sub, q, bar = [(NAVY, WHITE, MUTED, YEL, YEL), (IVORY, NAVY, SLATE, BLUE, BLUE), (BLUE, WHITE, (219, 234, 254), YEL, YEL)][v % 3]
    im = Image.new("RGB", (W, H), bg); d = ImageDraw.Draw(im)
    d.text((M - 10, 110), "\u201C", font=F("ExtraBold", 330), fill=q)
    f = fit(d, p["h"], "Bold", W - 2 * M, 480, 96, 56)
    y = block(d, M, 440, p["h"], f, fg, W - 2 * M, 1.14)
    block(d, M, y + 34, p["s"], F("Medium", 36), sub, W - 2 * M)
    d.rounded_rectangle((M, H - 170, M + 120, H - 158), 6, fill=bar)
    return im

def t_stat(p, v):
    bg, num, fg, sub = [(NAVY, YEL, WHITE, MUTED), (IVORY, BLUE, NAVY, SLATE)][v % 2]
    im = Image.new("RGB", (W, H), bg); d = ImageDraw.Draw(im)
    size = 430
    while d.textlength(p["big"], font=F("ExtraBold", size)) > W - 2 * M: size -= 10
    d.text((M - 8, 250), p["big"], font=F("ExtraBold", size), fill=num)
    y = 250 + int(size * 1.22)
    y = block(d, M, y, p["label"], F("Bold", 66), fg, W - 2 * M, 1.12)
    d.rounded_rectangle((M, y + 26, M + 120, y + 36), 5, fill=num)
    block(d, M, y + 72, p["s"], F("Medium", 38), sub, W - 2 * M, 1.3)
    return im

def t_checklist(p, v):
    head = [NAVY, BLUE][v % 2]; body = [WHITE, IVORY][(v // 2) % 2]
    im = Image.new("RGB", (W, H), body); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W, 330), fill=head)
    f = fit(d, p["h"], "Bold", W - 2 * M, 190, 70, 48)
    lines = wrap(d, p["h"], f, W - 2 * M); block(d, M, 165 - len(lines) * int(f.size * 1.16) // 2 + 10, p["h"], f, WHITE, W - 2 * M)
    n = len(p["items"]); gap = (H - 330 - 150) // n; y = 330 + 90
    for it in p["items"]:
        check(d, M, y, 62, YEL, NAVY)
        fi = fit(d, it, "SemiBold", W - 2 * M - 96, gap - 30, 46, 34)
        block(d, M + 96, y + (62 - fi.size) // 2 - 6, it, fi, NAVY, W - 2 * M - 96, 1.2)
        y += gap
        if it is not p["items"][-1]: d.line((M, y - gap // 2 + 44, W - M, y - gap // 2 + 44), fill=LINE, width=2)
    return im

def t_split(p, v):
    im = Image.new("RGB", (W, H), MIST); d = ImageDraw.Draw(im); half = W // 2; pad = 54
    d.rectangle((half, 0, W, H), fill=NAVY)
    for x, hd, items, hc, tc, dot in ((0, p["lh"], p["li"], NAVY, SLATE, (148, 163, 184)), (half, p["rh"], p["ri"], YEL, WHITE, YEL)):
        f = fit(d, hd, "Bold", half - 2 * pad, 200, 54, 38)
        y = block(d, x + pad, 250, hd, f, hc, half - 2 * pad, 1.14)
        y = max(y + 50, 500)
        for it in items:
            d.ellipse((x + pad, y + 16, x + pad + 16, y + 32), fill=dot)
            y = block(d, x + pad + 38, y, it, F("SemiBold" if x else "Medium", 37), tc, half - 2 * pad - 38, 1.22) + 46
    return im

def t_tip(p, v):
    bg = [IVORY, SKY][v % 2]
    im = Image.new("RGB", (W, H), bg); d = ImageDraw.Draw(im)
    pill(d, M, 170, p["k"], BLUE, WHITE)
    f = fit(d, p["h"], "Bold", W - 2 * M, 420, 88, 54)
    y = block(d, M, 300, p["h"], f, NAVY, W - 2 * M, 1.12)
    d.rounded_rectangle((M, y + 40, M + 120, y + 50), 5, fill=YEL if v % 2 == 0 else BLUE)
    block(d, M, y + 100, p["s"], F("Regular", 42), SLATE, W - 2 * M, 1.36)
    return im

def t_faq(p, v):
    bg = [SKY, NAVY][v % 2]
    im = Image.new("RGB", (W, H), bg); d = ImageDraw.Draw(im)
    d.rounded_rectangle((56, 130, W - 56, H - 130), 48, fill=WHITE); x = 56 + 62; mw = W - 2 * x
    d.text((x - 6, 170), "Q", font=F("ExtraBold", 130), fill=BLUE)
    f = fit(d, p["q"], "Bold", mw, 300, 62, 44)
    y = block(d, x, 350, p["q"], f, NAVY, mw, 1.16)
    d.text((x - 6, y + 34), "A", font=F("ExtraBold", 130), fill=YEL)
    block(d, x, y + 214, p["a"], fit(d, p["a"], "Regular", mw, H - 130 - 60 - (y + 214), 42, 32, 1.34), SLATE, mw, 1.34)
    return im

def t_myth(p, v):
    im = Image.new("RGB", (W, H), MIST); d = ImageDraw.Draw(im); cut = 600
    d.rectangle((0, cut, W, H), fill=NAVY if v % 2 == 0 else BLUE)
    pill(d, M, 130, "Myth", (148, 163, 184), WHITE, 28)
    block(d, M, 240, p["m"], fit(d, p["m"], "SemiBold", W - 2 * M, 300, 60, 42), SLATE, W - 2 * M, 1.18)
    pill(d, M, cut + 96, "Fact", YEL, NAVY, 28)
    block(d, M, cut + 206, p["f"], fit(d, p["f"], "Bold", W - 2 * M, 440, 66, 44), WHITE, W - 2 * M, 1.18)
    return im

def t_steps(p, v):
    bg, fg, cb, cf, ln = [(IVORY, NAVY, BLUE, WHITE, (203, 213, 225)), (NAVY, WHITE, YEL, NAVY, (51, 65, 85))][v % 2]
    im = Image.new("RGB", (W, H), bg); d = ImageDraw.Draw(im)
    y = block(d, M, 150, p["h"], fit(d, p["h"], "Bold", W - 2 * M, 200, 72, 50), fg, W - 2 * M, 1.12)
    n = len(p["items"]); top = max(y + 90, 400); gap = (H - top - 130) // n; r = 46
    d.line((M + r, top + r, M + r, top + gap * (n - 1) + r), fill=ln, width=4)
    for i, it in enumerate(p["items"]):
        cy = top + gap * i
        d.ellipse((M, cy, M + 2 * r, cy + 2 * r), fill=cb)
        s = str(i + 1); fn = F("Bold", 44); d.text((M + r - d.textlength(s, font=fn) / 2, cy + r - 31), s, font=fn, fill=cf)
        fi = fit(d, it, "SemiBold", W - 2 * M - 2 * r - 36, gap - 20, 44, 34)
        lines = wrap(d, it, fi, W - 2 * M - 2 * r - 36)
        block(d, M + 2 * r + 36, cy + r - len(lines) * int(fi.size * 1.2) // 2 - 4, it, fi, fg, W - 2 * M - 2 * r - 36, 1.2)
    return im

def t_pricing(p, v):
    im = Image.new("RGB", (W, H), WHITE); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W, 320), fill=BLUE if v % 2 == 0 else NAVY)
    f = fit(d, p["h"], "Bold", W - 2 * M, 190, 68, 48); lines = wrap(d, p["h"], f, W - 2 * M)
    block(d, M, 160 - len(lines) * int(f.size * 1.16) // 2 + 8, p["h"], f, WHITE, W - 2 * M)
    y = 400
    for name, price in p["rows"]:
        d.rounded_rectangle((M - 8, y, W - M + 8, y + 150), 28, fill=(241, 245, 249))
        d.text((M + 30, y + 47), name, font=F("SemiBold", 40), fill=NAVY)
        fp = F("Bold", 40); d.text((W - M - 30 - d.textlength(price, font=fp), y + 47), price, font=fp, fill=BLUE)
        y += 182
    block(d, M, y + 30, p["s"], F("Regular", 34), SLATE, W - 2 * M - 150, 1.34)
    badge(im, W - M - 112, H - 190)
    return im

def t_hiring(p, v):
    im = Image.new("RGB", (W, H), NAVY); d = ImageDraw.Draw(im)
    pill(d, M, 150, "Pro opportunities", BLUE, WHITE); badge(im, W - M - 112, 120)
    y = block(d, M, 290, p["h"], fit(d, p["h"], "Bold", W - 2 * M, 320, 78, 54), WHITE, W - 2 * M, 1.12)
    y = max(y + 70, 620)
    for it in p["items"]:
        check(d, M, y, 54, YEL, NAVY)
        y = block(d, M + 84, y - 2, it, F("SemiBold", 40), WHITE, W - 2 * M - 84, 1.24) + 44
    fs = F("Bold", 40); tw = d.textlength(p["s"], font=fs)
    d.rounded_rectangle((M, H - 240, M + tw + 80, H - 140), 50, fill=YEL); d.text((M + 40, H - 218), p["s"], font=fs, fill=NAVY)
    return im

def t_lifestyle(p, v):
    if p.get("full"): return t_full(p, v, centered=True)
    panel, fg, sub, pb, pf = [(NAVY, WHITE, MUTED, YEL, NAVY), (IVORY, NAVY, SLATE, BLUE, WHITE)][v % 2]
    im = Image.new("RGB", (W, H), panel); ph = 830
    im.paste(cover(p["p"], W, ph), (0, 0)); fade(im, (0, ph - 240, W, ph), panel, 0, 255)
    d = ImageDraw.Draw(im)
    pill(d, M, ph - 60, p["k"], pb, pf)
    y = block(d, M, ph + 40, p["h"], fit(d, p["h"], "Bold", W - 2 * M, 300, 70, 46), fg, W - 2 * M, 1.13)
    block(d, M, y + 26, p["s"], F("Medium", 36), sub, W - 2 * M, 1.3)
    return im

def t_full(p, v, centered=False):
    im = cover(p["p"], W, H)
    if centered:
        fade(im, (0, H - 900, W, H), NAVY, 0, 235); fade(im, (0, 0, W, 300), NAVY, 120, 0)
        d = ImageDraw.Draw(im); mw = W - 2 * M
        f = fit(d, p["h"], "Bold", mw, 330, 84, 54); lines = wrap(d, p["h"], f, mw); y = H - 330 - len(lines) * int(f.size * 1.13)
        kf = F("Bold", 28); kt = "  ".join(p["k"].upper()) if False else p["k"].upper()
        d.text(((W - d.textlength(kt, font=kf)) / 2, y - 78), kt, font=kf, fill=YEL)
        y = block(d, M, y, p["h"], f, WHITE, mw, 1.13, "center")
        d.rounded_rectangle((W / 2 - 60, y + 22, W / 2 + 60, y + 32), 5, fill=YEL)
        block(d, M, y + 66, p["s"], F("Medium", 38), (226, 232, 240), mw, 1.3, "center")
    else:
        fade(im, (0, 0, 900, H), NAVY, 242, 0, horizontal=True); fade(im, (0, H - 500, W, H), NAVY, 0, 150)
        d = ImageDraw.Draw(im); mw = 720
        f = fit(d, p["h"], "Bold", mw, 520, 88, 54); lines = wrap(d, p["h"], f, mw); y = H - 360 - len(lines) * int(f.size * 1.13)
        d.text((M, y - 80), p["k"].upper(), font=F("Bold", 28), fill=YEL)
        y = block(d, M, y, p["h"], f, WHITE, mw, 1.13)
        d.rounded_rectangle((M, y + 24, M + 120, y + 34), 5, fill=YEL)
        block(d, M, y + 70, p["s"], F("Medium", 38), (226, 232, 240), mw, 1.3)
    return im

def t_seasonal(p, v): return t_full(p, v, centered=False)

def t_bts(p, v):
    bg = [IVORY, MIST][v % 2]
    im = Image.new("RGB", (W, H), bg); pw, ph = W - 80, 840
    photo = cover(p["p"], pw, ph); mask = Image.new("L", (pw, ph), 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, pw, ph), 44, fill=255)
    im.paste(photo, (40, 40), mask); d = ImageDraw.Draw(im)
    d.rounded_rectangle((40, 800, W - 40, H - 40), 44, fill=WHITE)
    pill(d, 96, 856, p["k"], BLUE, WHITE)
    block(d, 96, 950, p["h"], fit(d, p["h"], "Bold", W - 192, 300, 64, 44), NAVY, W - 192, 1.15)
    return im

def t_pro(p, v):
    bg, fg, ck, cf = [(NAVY, WHITE, YEL, NAVY), (IVORY, NAVY, YEL, NAVY)][v % 2]
    im = Image.new("RGB", (W, H), bg); ph = 610
    im.paste(cover(p["p"], W, ph), (0, 0)); d = ImageDraw.Draw(im)
    d.rectangle((0, ph, W, ph + 12), fill=YEL)
    y = block(d, M, ph + 80, p["h"], fit(d, p["h"], "Bold", W - 2 * M, 170, 64, 46), fg, W - 2 * M, 1.14)
    y = max(y + 54, ph + 290)
    for it in p["items"]:
        check(d, M, y, 54, ck, cf)
        y = block(d, M + 84, y - 2, it, fit(d, it, "SemiBold", W - 2 * M - 84, 110, 40, 32), fg, W - 2 * M - 84, 1.24) + 42
    return im

TEMPLATES = dict(quote=t_quote, stat=t_stat, checklist=t_checklist, split=t_split, tip=t_tip, faq=t_faq, myth=t_myth, steps=t_steps,
                 pricing=t_pricing, hiring=t_hiring, lifestyle=t_lifestyle, seasonal=t_seasonal, bts=t_bts, pro=t_pro)

def headline(p): return p.get("h") or p.get("q") or p.get("m") or f'{p.get("big")} {p.get("label")}' or p.get("lh")
def alt(p):
    kind = {"faq": "Question and answer card", "myth": "Myth and fact card", "stat": "Number card", "split": "Comparison card", "seasonal": "Photo of a Miami home at dusk with greeting",
            "lifestyle": "Photo card", "bts": "Photo card", "pro": "Photo card with checklist"}.get(p["t"], "Text card")
    text = f'{p["lh"]} / {p["rh"]}' if p["t"] == "split" else headline(p)
    return f"{kind}: {text}"

def caption(p):
    c = p["c"] if "jointidy.co/" in p["c"] else p["c"].rstrip() + " More at jointidy.co/founding"
    return f'{c}\n\n{p["g"]}'

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True); bank = []
    for channel, posts, off in (("linkedin", content_linkedin.POSTS, 0), ("meta_combined", content_meta.POSTS, 1)):
        seen = {}
        for i, p in enumerate(posts):
            v = seen.get(p["t"], off); seen[p["t"]] = v + 1
            im = TEMPLATES[p["t"]](p, v)
            slug = re.sub(r"[^a-z0-9]+", "-", headline(p).lower()).strip("-")[:38].strip("-")
            name = f"engine3_{channel}-{i:02d}-{p['t']}-{slug}.png"; path = os.path.join(OUT, name)
            im.save(path, optimize=True)
            bank.append(dict(channel=channel, n=i, template=p["t"], date=p.get("d"), caption=caption(p), alt=alt(p), file=name, photo=p.get("p"),
                             image_hash=hashlib.sha256(open(path, "rb").read()).hexdigest()))
    json.dump(bank, open(os.path.join(OUT, "bank.json"), "w"), indent=1, ensure_ascii=False)
    print(len(bank), "rendered")
