# Tidy daily social — playbook (owner rules, Dec 28–29 2026)

Three posts a day, 9 AM / 3 PM / 7 PM ET, each on Instagram @jointidy + the Tidy Home Concierge
Facebook Page + the Nextdoor business page, same image everywhere. The slot tasks post ONLY
entries in `public/social/daily/queue.json` with `"approved": true`.

## Built the day before
The builder task runs every day at 12:23 PM ET and builds TOMORROW's three posts:
ChatGPT plans → we build exactly that → ChatGPT checks the finished images → Justin approves
in chat → `approved: true`. Nothing posts without his yes.

## The scroll must be cohesive and never repeat a pattern
- Same design language every time (navy #0E2346 / Tidy blue #1E6FD3 / sky #CFE8FA / yellow #FFC61A,
  one bold diagonal, heavy all-caps Montserrat Black headline, small caps eyebrow, one body line,
  optional pill, one 4-point sparkle, 1080x1440 portrait). Consistency is the point; sameness is not.
- Each day mixes formats. Never two of the same format in a row across days (check the last 6 in
  the queue): real-photo with people · Pro at work (navy uniform) · product/object on a colour field ·
  pure typography · offer/number graphic · full-bleed emotional photo with gradient.
- Rotate the dominant colour field so the 3-across grid alternates (no two neighbours the same colour).
- People in at least one post a day. Real photos only (free sources; `library/` holds what we have;
  a photo already used in the feed may not be reused). AI may only edit a real photo for uniform/brand.
- Topics: the day's three are all different and differ from yesterday's three. Rotate: house cleaning,
  lawn, car care, trust & safety, how it works, founding offer (until it ends), 48-hour promise,
  bundle gift, lifestyle/more life, Spanish post (Miami Spanish, tú, "grama", "carro") about 2×/week.
- Be relevant to the calendar: holidays and moments that matter to Miami homeowners (New Year,
  MLK Day, Super Bowl weekend, Valentine's, spring break, Easter, Mother's Day, Memorial Day, summer
  rain/hurricane season prep, back to school, Thanksgiving, holidays). Tie them to home life, never
  gimmicky, no fireworks/party clip-art.
- Logo (real TIDY® + HOME CONCIERGE lockup, never boxed) on at most 1 post a day.
- No pink or red anywhere (run `pink_red_check`, must be < 0.5%). Blue sky must show real clouds.
- Banned words: new, launching, first (except "first month/visit"), best, easy, #1, cheaper, vetted,
  maid, laundry, employee, staff, reserve, reservation. Never promise timing or "same Pro".
- Captions: caption_meta (2–4 sentences, https://jointidy.co, 3–5 local hashtags) and
  caption_nextdoor (neighbourly, no hashtags, includes https://jointidy.co).

## Reels (owner rule Dec 29 2026, from the Jan 1 posts on)
Some posts must be REELS, not all images: at least 1 reel every day (2 on strong days), never all 3.
Reels are 1080x1920, 8–14 s, 30 fps, built with `tidy_reel.py` in the same design language
(colour-field scenes + real library photos with slow zoom, headline words animating in, end card
with pill + jointidy.co). Fast and energetic, first words on screen within 0.5 s, no audio needed.
Queue entry for a reel: `"format": "reel"`, `"video": "<id-slug>.mp4"`, `"image": "<id-slug>_cover.jpg"`
(the cover frame). ChatGPT checks a contact sheet of 6 frames from the reel.
Posting a reel: Instagram → New → Post, upload the mp4 (Instagram makes it a Reel), cover = the cover
frame, caption_meta; Facebook Page → Business Suite composer with the video, caption_meta (URL line
dropped only if the link limit blocks); Nextdoor → Post with the video attached, caption_nextdoor.

## Build
`tidy_post.py` (images) and `tidy_reel.py` (reels) hold the helpers; write a day script in `days/` and run it
(`python3 days/<file>.py /home/claude/daily/<batch>`), copy the jpgs to `public/social/daily/`,
add queue entries with `"approved": false` and `chatgpt_checked`.
