# "Reserve for January" → "Book now"

Untouched: home hero image, prices, layout and design, the founding offer (locked rate, 25 per ZIP, "Founding rates end January 10"), founding numbers and counters, internal status names (reserved / invited / converted), page addresses such as /founding and /reserve/confirm.

## What I confirmed today

- Launch config already holds January 11 2027 for cleaning and lawn and January 16 for car care. Cleaning/lawn are already marked "not public"; car care is marked public.
- The January 11 sentence is hard-coded in 20 files plus 4 places in the email gallery and 1 live message template (the 7-day follow-up). No scheduled social post currently names it.
- The booking form already saves a preferred day and morning/afternoon. Today it offers every day Monday to Saturday with no coverage check.
- No service day is switched on for any ZIP and no Pro has claimed a day. A strict "only covered days" rule would offer zero days today (see "Needs Justin").
- Payment today charges the first month the moment the customer confirms. Admin "convert" sends the checkout link immediately.
- Bookings on file: 4 reserved, 3 canceled.

## A. Public start date off

- Jan 11 stays in launch config as the earliest day the admin can confirm; nothing reads it for customers.
- The shared start-line helper (both copies) returns the new line for every service:
  - EN "Now booking. Tidy Customer Care confirms your first visit day."
  - ES "Ya estamos reservando. Tidy Customer Care confirma el día de tu primera visita."
- Replace the hard-coded sentence in: founding trust copy, Spanish dictionary, Terms, member-facing orientation copy, email gallery, the 7-day follow-up template, booking emails, phone-lead texts, chat assistant facts, referral previews, social caption files and social scripts.
- Social rules (both rule sets + tests): no visit date may be named at all. The founding deadline "January 10" stays allowed only inside the founding-rates sentence.

## B. Wording

- Customer-visible "Reserve / reservation / Reserve my spot / Reserve free / You're reserved" become "Book my Tidy" (ES "Reserva mi Tidy"), "You're booked", "booking". Visible text only; no renamed fields or addresses.
- Under the price: EN "Now booking in Pinecrest, Kendall and Kendall West. $0 today, no card." / ES "Ya estamos reservando en Pinecrest, Kendall y Kendall West. $0 hoy, sin tarjeta."
- "About a week before your first visit" lines (price note, FAQ, Terms, done screen, booking email) are rewritten to the new timing: confirm 48 hours before, nothing charged until after the visit.

## C. Booking step

- Last step of /founding and the dashboard booking step: preferred first-visit day + arrival window, with the approved EN/ES sentence. Still no card.
- Days offered = days switched on for that ZIP for every chosen service (existing service-day table, read through a small public read-only lookup that returns weekdays only, no Pro details). Car care keeps Saturday only.
- Windows offered per service from the existing window definitions (cleaning 8–10, 11–1, 2–4; lawn "done by 6 PM"; car care its existing windows).
- Saved on the booking in the existing preferred-day field plus one added field for the window. The server rechecks the day against coverage.

## D. Confirmation

- Text: the approved wording, signed "Tidy Home Concierge Customer Service", from the Tidy number, held to Mon–Sat 8 AM–6 PM. Spanish version in Miami Spanish (tú).
- Email subject "You're booked with Tidy." / "Ya estás reservado con Tidy."; heading and body follow the new line. Same approved design.
- Still one sender only (the booking function); no duplicate template.

## E. Card timing

```text
booked ──> admin confirms date + window ──> T-48h: checkout text + email
        ──> card saved (no charge) ──> visit dispatched to Pro
        ──> visit completed ──> first charge ──> monthly on that date
T-24h and no card: one reminder ──> still none: urgent admin alert, visit held
```

- Admin "convert" becomes "Confirm first visit": stores date, window and Pro, sends nothing yet. Date cannot be before the internal earliest date.
- The existing member job sends the checkout link 48 hours before the visit with the approved text (pulled earlier if that moment falls on Sunday or outside hours), one reminder at 24 hours, then an urgent admin alert. Each is sent once, tracked in the existing send ledger.
- Payment: both checkout paths start the membership as a no-charge trial with the card saved; the first-month charge is taken when the first visit is marked complete. Founding $50 off and the referral $50 still apply to that first charge. Prepaid Year follows the same rule.
- Dispatch guard in the database: a first visit cannot be assigned or sent to a Pro until the card is saved. Enforced server-side, not on the screen.
- Member policy text that says "first month is charged when you confirm" is updated in both languages, with the Member Guide version stepped so acknowledgments stay valid.

## F. Tracking

- Admin funnel cards, forecasts and owner digests say "Booked" and add a "Card confirmed" count. Founding counters unchanged.

## Technical details

- One migration: booking window field, card-confirmed timestamp, public coverage lookup, dispatch guard trigger, ledger keys for the 48h/24h sends, template copy updates, journey regression extended.
- Functions: reservation-submit, reservation-admin, member-ops-tick, both Stripe checkout builders, stripe-webhook (trial start, card saved, end trial on first visit complete), jobber-sync (first-visit complete hook), booking email builders, phone-lead policy, chat assistant, referral previews, email gallery.
- Front end: launch helper (both copies), founding trust/reserve copy, Spanish dictionary, Founding page, booking step, done page, Terms, service landing page line, trust marquee, admin funnel/forecast/reservations labels.
- Social: both rule files, caption JSON, social scripts.
- Parity rules respected: launch helper mirror, both Stripe builders + webhook changed together, Member Guide revision gate.

## Needs Justin

1. Coverage: no service day is on for any ZIP. Before launch, switch on the real days in Admin → Calendar. Until a ZIP has a covered day, I plan to show "Tidy Customer Care will confirm your day" with the arrival window only, rather than block booking. Say if you want it blocked instead.
2. Car care: the public "car visits begin Saturday, January 16" line. I plan to remove it too (same "now booking" line). Say if it should stay.
3. First charge moment: I plan to charge when the visit is marked complete, and hold the charge for your review if the member rates it 3 stars or lower or asks for a redo within 24 hours. Confirm, or name a different wait.
4. The 4 people already reserved were told January 11 and "a week before". I plan to send them nothing now; they get the new text when you confirm their date.
5. Social memory says car care is "coming soon" and the caption checker bans that phrase. Car care is open now, so I plan to leave the ban and drop the old rule.
6. Stripe: nothing to change in Stripe by hand; products and prices stay frozen.

## Test plan

- Unit tests: start line returns the new sentence in EN/ES for every service mix; no "January 11" / "11 de enero" anywhere customer-facing (repo-wide check); social rules reject any named visit date and accept the January 10 founding sentence; day picker offers only covered days and Saturday-only for car care; 48h/24h/alert timing including Sunday and after-hours shifts; exact approved SMS and subject strings.
- Database: rolled-back journey run — book → confirm date → 48h send → card saved → dispatch allowed; no card → reminder → alert → dispatch refused; old bookings untouched; test contacts receive nothing.
- Stripe test mode with an agent-test address through both checkout paths: card saved with $0 charged, first charge only after visit complete, founding lock and discount intact.
- Browser at phone size, EN and ES: /founding to "You're booked", home and service pages, Terms; admin funnel shows "Booked" and "Card confirmed".
- No real person is texted or emailed.
