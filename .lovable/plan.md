# Live funnel audit (jointidy.co, Dec 2) and the fixes it calls for

Read-only. Nothing was submitted, created or changed. I checked 390px and 1280px.

## Problems found

1. HIGH. /neighbor (where /dashboard/plan?src=doorhanger_en ends up). The cleaning and lawn cards say "$139 per visit, size 1" and "$45 per visit, size 1". The rate card has those as monthly prices. The page header also says "One flat price per visit." Fix: in src/pages/Neighbor.tsx, show "per month, size 1" for every card and change the header line to "One monthly price", in EN and ES.
2. HIGH. Links to pages that are switched off. A signed-out visitor who taps them gets the ComingSoon screen:
   - /founding: "Member guide"
   - /refer and /neighbor: "/signup?src=…" (the main sign-up button), plus footer links to /house-cleaning, /lawn-care, /car-detailing and /bundle
   Fix: switch /signup and /member-guide on in page_visibility, or point those buttons at /founding?src=<same src>. Remove the four service links from the footer while their pages are off.
3. HIGH. The review count says "5.0 · 10 Google reviews" on /founding and /refer. You have 14. The number comes from the stored Google listing (total_count), not from the code. Fix: refresh the Google reviews sync, or correct total_count on the listing row.
4. LOW. Every page with the full footer (/refer, /neighbor) shows "Coming soon" under "Miami, Florida". Fix: remove that footer line.
5. LOW. /neighbor and /refer have mailto:hello@jointidy.co, and /privacy and /terms do too. They work, but they open an email app on a phone. Keep them, or add the tel: link next to them.
6. HIGH, not proven live. The step from reservation to paid plan has never run on live data: the reservations table has 0 rows and founding_grants has 0. Here is how it works now. An admin sends a Convert invite from the admin reservations page. That gives the customer a personal link (reservation-claim, token-protected) to the quoted checkout. The paid subscription then marks the reservation converted by matching the email (stripe-webhook). Nothing converts automatically. Fix: run one is_test reservation end to end (reserve → admin invite → claim link → test-mode checkout → converted_at set), then flag or delete it.
7. LOW. The founding counter says "25 founding homes per ZIP". That matches the cap, and the DB has 0 grants. The counter is correct for today.

## Not yet checked (needs build mode or a test submission)
- I didn't step through the price screen for every ZIP × service × size × cadence. I did confirm the rate card in the database:
  - cleaning $139/$189/$279 monthly
  - lawn $45/$65/$99 monthly
  - car $149 shown on /neighbor
  I didn't confirm the car $179/$239 rows.
- No confirmation email or SMS was sent, because no reservation was submitted. Twilio was inactive at last check.
- The src tag survives every redirect. I didn't confirm it gets saved on a reservation, because there are none yet.

## Security finding (the 1 critical)
Table `_paused_social_20261130` has no access rules. It's a backup copy of paused social posts made on Nov 30. Anyone with the app's public key could read or change it. It holds social post captions and schedules, not customer data. Fix: turn on row level security with no policies, or drop the table once you no longer need the backup.

## Verified working
- QR links, all returning 200 and rendering on phone and desktop:
  - /founding?src=hanger-front and ?src=hanger-foot keep their src
  - /refer?src=hanger-ref keeps its src and passes it to its links
  - /dashboard/plan?src=doorhanger_en → /neighbor?src=doorhanger_en
  - / → /founding
- No broken images and no failed requests on /founding, /refer, /neighbor, /apply, /privacy or /terms.
- /apply, /apply/cleaning, /apply/lawn, /apply/car and /login all load.
- The phone number is (786) 829-1141 everywhere (tel:+17868291141). The ZIPs are 33156 Pinecrest, 33183 Kendall and 33186 Kendall West.
- No "from $90", "launching" or "opening soon" text. The only "coming soon" is the footer line in item 4.
- The rate card in the database is active, and each price has both live and test Stripe IDs. The Car Wash Add-On rows wash_1..3_x1/x2 ($39–$129) are active and have lookup keys. Retired rows are inactive and nothing in checkout uses them.
