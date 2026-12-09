"""Places the rendered bank on the calendar: holiday posts on their dates, the rest on empty days in list order,
never the same template two days running and never more than twice in any 7 days. Leftovers become the reserve.
Usage: python3 plan.py <bank.json> <existing.json> <pointers_dir> <out_manifest.json>"""
import sys, json, os, datetime as dt
bank = json.load(open(sys.argv[1])); existing = json.load(open(sys.argv[2])); ptr = sys.argv[3]
TIME = {"linkedin": "13:45:00Z", "meta_combined": "17:30:00Z"}  # 8:45 AM / 12:30 PM Eastern (standard time)
END = dt.date(2027, 1, 31)
def ok(cal, day, tpl):
    for n in (-1, 1):
        if cal.get(day + dt.timedelta(n)) == tpl: return False
    for start in range(-6, 1):
        if sum(1 for i in range(7) if cal.get(day + dt.timedelta(start + i)) == tpl) + 1 > 2: return False
    return True
out = []
for ch in ("linkedin", "meta_combined"):
    cal = {dt.date.fromisoformat(k): v for k, v in existing[ch].items()}
    posts = [p for p in bank if p["channel"] == ch]; used = set()
    for p in posts:
        if p["date"]:
            d = dt.date.fromisoformat(p["date"]); assert d not in cal, (ch, d); cal[d] = p["template"]; p["day"] = d; used.add(p["n"])
    for p in posts:
        if p["date"]: assert ok({k: v for k, v in cal.items() if k != p["day"]}, p["day"], p["template"]), (ch, p["date"], p["template"])
    day = dt.date(2026, 12, 10)
    while day <= END:
        if day not in cal:
            pick = next((p for p in posts if p["n"] not in used and ok(cal, day, p["template"])), None)
            assert pick, (ch, day)
            cal[day] = pick["template"]; pick["day"] = day; used.add(pick["n"])
        day += dt.timedelta(1)
    for p in posts:
        url = "https://jointidy.co" + json.load(open(os.path.join(ptr, p["file"] + ".asset.json")))["url"]
        out.append(dict(channel=ch, scheduled_for=f'{p["day"].isoformat()}T{TIME[ch]}' if p.get("day") else None, template=p["template"],
                        caption=p["caption"], alt=p["alt"], image_hash=p["image_hash"], image_url=url))
    sched = sorted(p["day"] for p in posts if p.get("day"))
    print(ch, "scheduled", len(sched), "reserve", len(posts) - len(sched), "| missing through Jan 31:",
          [d.isoformat() for d in (dt.date(2026, 12, 10) + dt.timedelta(i) for i in range(53)) if d not in cal])
out.sort(key=lambda p: (p["channel"], p["scheduled_for"] or "9"))
json.dump(out, open(sys.argv[4], "w"), ensure_ascii=False, indent=1)
