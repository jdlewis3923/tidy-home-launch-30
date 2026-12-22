# Book now pivot — Dec 21 (approved plan: .lovable/plan/reserve-for-january-book-now-2026-12-21.md)
- [x] A–D. No public start date, "Book my Tidy" wording, preferred day + window from service days, approved booking text and subject.
- [x] Tests updated to the approved wording; full suite and both build checks pass.
- [x] Day picker reads service_days through booking_days; server recheck in the booking saver; phone sign-ups fall back to no preference.
- [x] E. Card saved at confirm in both payment paths; first charge 24 h after the first completed visit, held for a rating of 3 or lower or a redo within 24 h; admin release.
- [x] E. Admin "Confirm first visit" (stores, sends nothing); hourly card link at 48 h, reminder at 24 h, owner alert at 12 h.
- [x] F. "Booked" and "Card confirmed" in admin screens and owner digests.
- [x] Member Guide billing wording + revision 2026-12-21 (gate accepts 2026-12-04 too until the site is republished).
- [ ] NOT DEPLOYED, NOT PUBLISHED (owner instruction). Deploy with the publish: reservation-submit, reservation-admin, assisted-reservation, create-stripe-payment-intent, stripe-create-checkout, stripe-webhook, record-consent, admin-alert-dispatch, plus every function that imports the changed shared files.
- [ ] NOT EXERCISED: card-saved checkout, the first charge and the 48 h / 24 h / 12 h run have unit tests only; no Stripe test-mode run and no dry run of the hourly job, because the functions are not deployed.
- [ ] Waiting on Justin: confirm the new Member Guide billing sentence, the reminder wording and the Spanish texts; confirm 24 h charge wait and 12 h alert; four old Brevo prelaunch emails (#1, #2, #5, #46) still name January 11 in Brevo itself.
- [ ] After publish: narrow the Member Guide gate to 2026-12-21 only.

# Customer messaging go-live — Dec 21
- [x] Pause contractor bonus job; cancel all old lifecycle messages.
- [x] Add per-event go-live timestamps and Zapier holds; prepare eligible rules.
- [x] Retire duplicate lifecycle senders; add shared email buttons, personal /r/ pages, EN/ES copy and final send guards.
- [x] Meta lead intake deployed; 3 handler tests and rollback-only atomic dedupe/no-message check passed.
- [x] 214 bilingual no-send previews, 49-event rollback regression, 1,474 tests and browser checks passed; review code-format finding fixed.
- [x] Publication requested for jointidy.co; Files collection holds the complete touchpoint / exact Zapier list and 214 bilingual previews.
- [ ] Waiting on Justin: confirm matching Zaps OFF before held events go live.

# Social v4 rebuild + email fixes — Dec 11
- [x] Instagram/Facebook and LinkedIn held; 22 drafts (Dec 14–27) stored as drafts; /admin/social-previews; rule tests; 1,343 tests pass.
- [x] Payment email photo replaced with the brand-free home photo (code, stored templates #15/#43/#59, storage files); "within 24 hours" → "within 48 hours" in #40 and #42.
- [x] Call button follows Mon–Sat 8 AM–6 PM ET; LinkedIn Dec 16 opener reworded; Kitchen slide clears the stamp by 56px.
- [x] Instagram/Facebook images redone: no logo, people photos, five rotating layouts; LinkedIn logo sits on the navy with no box; drafts refreshed.
- [x] Approved Dec 11: 22 posts scheduled Dec 14–27; carousels publish to Instagram and Facebook (no-publish check passed on the Dec 14 carousel); these channels accept only v4 posts.
- [x] Dec 15 and Dec 22 LinkedIn documents converted to text posts (owner decision); both scheduled through the Zap.
- [ ] Waiting on Justin: LinkedIn company-page access (Community Management API) for a real poll; until then the Dec 17 poll goes out as text. LinkedIn Zap is not sending confirmations back.
- [ ] Waiting on owner approval: 7 Nextdoor + 4 Google v4 drafts (Dec 14–27). On approval: schedule them in the same daily queue, hold every old Nextdoor/Google post dated Dec 14–27, and keep the top-up from refilling those dates.
- [ ] Next week: v4 posts for Dec 28 onward.
- [ ] Open: three older stored emails (#5, #7, #16) still use an older card-and-receipt image from before the real-photo rule; owner digest photo shows device marks.

# MAP phone leads — Dec 11
- [x] RESERVE call type, one follow-up text with YES reply, out-of-area waitlist, admin text previews; 1,255 tests pass; replies still off.
- [ ] Waiting on Justin: approve the texts, ask MAP to text every message to the Tidy number, save MAP's sender number in the MAP inbox, then turn on Automatic replies.

# Selected member email photo — Dec 11
- [x] Apply the credited living-room photo and English brand header in EN/ES; fix production icon paths only.
- [x] 106 email/referral tests pass; live no-send EN/ES previews show the selected photo, header and working icons; affected functions deployed.

# Brand system + wordmark — Dec 9
- [x] Montserrat wordmark component (founding header; checkout and loader taglines).
- [x] Tokens in index.css + Tailwind; motion 120/180/320/600.
- [x] Component kit (brand-system.css): buttons, selectable cards, inputs with floating labels, chips, accordions, stepper, surfaces; applied to /founding, home, /refer, confirmation.
- [ ] Not done in this pass: full hand audit of every remaining hard-coded colour and shadow in route-surfaces.css; price skeleton shimmer (prices are computed in the page, no loading state); per-section "eyebrow + heading + visual" rebuild of the older home sections.

# Welcome slide only — Dec 9
- [x] Save the supplied real house photo to brand assets; add it beneath the navy fade and show the matching car icon on Welcome only.
- [x] Verify signed-in desktop/phone Welcome and 30 orientation tests; regenerate and inspect all v19 pages (43 cleaning / 35 lawn / 51 all); request publication.

# Brand-consistent real photo editing
- [x] Apply restrained matching photo grades, preserve original moving home hero, document all edited sources/licenses and placements.
- [x] Inspect final branded-object edits at full resolution; discard the uniform trials.
- [x] Mark edited imagery; verify 375/390/desktop EN/ES and no-send email previews; run tests; no messages to customers or Pros.
- [ ] Uniform branding blocked: waiting for Justin's front/back real vest photographs.
- [ ] Fresh individual source-page license readback blocked by Unsplash's automated-access challenge; source URLs and standard modification license recorded.

# Combined batch — Dec 7 (call follow-ups)
- [x] A1 Per-line price display "$82/mo · Every 2 weeks · about $38 per visit" on price step + summary; total "$221/mo".
- [x] A4 Prefill links: cad/cs/ls params land on the price step.
- [x] A3 Address-first auto sizing from Miami-Dade Property Appraiser; estimate + source stored on reservation.
- [x] A2 /admin/quote calculator with Send quote link (logged on lead).
- [x] B Car Care off: disabled card + car_waitlist on / and /founding; CAR_BOOKING_ENABLED admin toggle.
- [x] C FAQ: 10-question accordion + schema on /; drawer on /founding with faq_open / faq_question.
- [x] D1 Assisted phone reservation (pending_confirm, src=phone), confirm link, +24h reminder, 7-day expiry.
- [ ] D2 One-tap Call back bridge built, admin-gated, dry-run path only; first real call must be tapped by Justin (no live test call placed).
- [x] E1 GSM-7 customer SMS templates.
- [ ] E2 Real-photos audit written (/mnt/documents/photo-audit-dec7.md); replacements NOT done — needs a dedicated pass and Justin's pick of replacement order.
- [ ] E3 Full test suite run this turn; Connecteam runs ct-d8-* fire 00:05–00:20 UTC Dec 8 (not yet run) — confirm results and fixture cleanup after.
- [x] Verify 375/390/desktop EN/ES, commit, publish.

# Current batch — Dec 7
- [x] Verify 100 bilingual checklist items, admin editor/scope coverage, member profiles, form mapping, shift-task limitation and cleaning/lawn provider-readback samples.
- [ ] Connecteam car-wash EN/ES provider readback and final QA sweep: scheduled Dec 8 after the daily API reset (ct-d8-car, ct-d8-sweep2).
- [x] Confirm source fixes for lawn snapshots/no legacy visits, automatic pause shift retirement/resume state, Jobber-aware feed/moves; strengthen acceptance to forbid test-side shift mutations and assert exact price/pay/state (42 focused tests).
- [ ] Fresh provider acceptance: lawn size run e54048ae waits for Connecteam's Dec 8 reset; cleaning pause/resume/reschedule queued for 01:00 UTC; worker must finish and clean fixtures.
- [x] Configure and deploy MAP forwarding (+18002536492, 25 seconds, caller ID), bilingual voicemail fallback, no weekend message; 6 tests and live inbound TwiML pass, no test alert/call.
- [x] Record both hanger drops; allow the 33156 cost to remain blank for Justin.
- [ ] Run focused/full checks, commit and publish; report open provider items.

# Founding Reserve and neighborhood tailoring — Dec 7
- [x] Audit accessible consent, optional attribution/day, neighborhood copy, and all 15 partner mappings.
- [x] Correct remaining Spanish/tú and fbg-* attribution details; 28 focused tests pass.
- [x] Verify every Founding step at 375/390px and desktop in EN/ES; review home and consent screenshots.
- [x] Approved test reservation 4a47aa72: thank-you rendered, both emails sent, owner event logged, no founding number; SMS 52da6fed queued for 8 AM ET under Sunday quiet hours.
- [ ] Confirm Twilio acceptance for SMS 52da6fed after 8 AM ET; blocked by Sunday quiet hours.
- [x] Commit and request publication.

# Connecteam checklists and member profiles — Dec 6
- [x] Store 100 bilingual checklists and verify the admin editor with scope-gap flags.
- [x] Build private service profiles, change/24-hour refresh triggers, secure open shifts, and report-note writeback.
- [x] Verify isolated cleaning + oven gift and lawn notes in EN/ES; deliver samples and form questions.
- [ ] Car-wash EN/ES provider readback remains scheduled after Connecteam's Dec 8 daily reset. Shift tasks unsupported by the Scheduler API.

# Updated stacked Founding mockup — Dec 6
- [x] Compact branded header on steps 2–5; stacked Home/Lawn/Car size sections and live inclusions.
- [x] Preserve canonical pricing, custom quotes, sticky bar, exit sheet and analytics.
- [x] Verify 375/390px and desktop in EN/ES, commit and request publication.

# Approved Founding size-step mockup — Dec 6
- [x] Generate and optimize 13 consistent size illustrations.
- [x] Apply the shared single-service editor, cards, bathrooms and cadence controls without changing catalog values.
- [x] Verify service progression, custom-quote gates, analytics and EN/ES at 375/390px and desktop.
- [x] Commit and request publication.

# Founding service controls and typography — Dec 6
- [x] Start every step-two service unselected and make grey-off/yellow-on states obvious.
- [x] Use the sharper step-two service-name font for non-heading text, keeping Poppins only for suitable headings/titles.
- [x] Review service, size, and price steps in English and Spanish at 375px and desktop; test every switch.
- [x] Commit the verified control and typography updates.

# Founding ZIP typography revision — Dec 6
- [x] Replace both rejected label fonts and make ZIPs larger, bold, and less cramped.
- [x] Give city names a sophisticated, slightly extended treatment.
- [x] Review English and Spanish at 375px and desktop and run focused checks.
- [x] Commit the verified typography revision.

# Founding visual refinements — Dec 6
- [x] Double the hero headlight-flash frequency without changing the hero composition.
- [x] Refine the city/ZIP typography within the existing ZIP-card design.
- [x] Replace step 3 with a photorealistic crisp clean home and a family relaxing.
- [x] Review all three changes on phone and desktop and run focused checks.
- [x] Commit the verified visual changes.

# /founding conversion fixes — Dec 6
- [x] Keep Reserve reachable with a running-total bar after the first price.
- [x] Preserve multi-service context with editable chips, bundle gift line, and combined-price Back.
- [x] Add the once-per-session exit price-text sheet using the existing consented flow.
- [x] Make ZIP choices full-width and separate the other-ZIP link.
- [x] Store bot signals, backfill burst bots, and default admin counts to real visitors with an include-bots toggle.
- [x] Test rules and review EN/ES at 375px and desktop; confirm prices and owner alerts are unchanged.
- [x] Commit and publish the verified changes.

# Priority — live hanger response and phone intake (Dec 4)
- [x] Calls skip the optional 25-second dial by default (`RING_FIRST=false`), play EN then ES, record voicemail, preserve signed callbacks/alert/one-owner-email behavior; deployed twilio-voice and simulated POST returned no Dial with signed Record callbacks.
- [x] One shared admin_hanger_funnel report powers 9 AM/9 PM digests, KPI rollup and the actual AdminToday Command route: last 12h + campaign-to-date unique sessions, corrected placement labels, ZIP/price/reservation funnel and attributed real reservations; test/admin sessions excluded.
- [x] Both digest previews and KPI dry-run passed with three temporary scans (duplicate collapsed, test/admin scan excluded), correct 33156/33183 funnel and zero attributed reservations; fixtures deleted (0 remain), final real previews are zero, Command shows every column with no browser errors. Full suite 933/933 across 132 files and build pass. Commit e451607a; live bundle index-C-zeN1-_.js verified. Provider acceptance remains queued below.

# Dec 4 — six remaining acceptance flows
- [x] Dec 5: cron 401 entry fixed; expired leases recover safely; four full runs 7081b18f/8477bd5e/7faed148/4db6209d and six-shift cleanup d9624fca completed with state.pass=true after provider readbacks and cleanup. Queue drained and worker self-unscheduled; test alerts/emails, remaining fixture subscriptions/visits all zero. Evidence: docs/provider-acceptance-dec5.md.
- [x] Dec 4 14:07 queue continuation completed Dec 5 02:07 UTC: cleaning/lawn/car size, pause/resume, failed-payment hold/release and reschedule verified across Jobber/Stripe/Connecteam; no proration, charges, legacy visits or duplicate IDs. Older deferred schedule run 10d6afec remains pass=false intentionally; full verified schedule run 4db6209d supersedes it.
- [x] Google account/location/media read-only verified; admin consent/privacy-gated sanitized dry-run preview and opaque photo readback pass; correct review URL; zero public posts.
- [x] Closed the sibling payment paths: final failed-payment webhook, paid-invoice recovery and new-card recovery now share the same provider hold/release transition instead of changing Stripe alone; focused tests pass.
- [x] Full suite 929/929 in 131 files; basic security checks clear. Publication completed 2026-12-04 14:09 UTC and /admin/sync-health serves live index-Bii1lurh.js. Commit 2a56e771.
- [x] Email change passes original two-link browser flow and API readback; regenerated admin email-change tokens were invalidating each other. Account USER_UPDATED no longer remounts the edit form. Dedicated confirmation route and recovery initialization preserve one-time tokens.
- [x] Connecteam on-site add-on API readback passes: c155c9dc, pi_3UisCw, visit 2425011224. $55 test charge/$22 pay; duplicate blocked; decline/expiry no charge; refunded, client archived/shifts removed. False failure was HTML-escaped ampersand, not missing notes; non-404 provider errors now propagate.
- [x] Final acceptance after Connecteam quota reset completed: three size-change shift/notes/pay readbacks, pause/resume, failed-payment hold/recovery and same-shift reschedule all passed; six retained shifts plus newly created fixtures deleted and read back absent; fixture subscriptions/visits removed.
- [x] Browser password recovery opens /reset-password, saves new password, redirects to dashboard authenticated; old rejected/new works. Expired access-token simulation silently refreshes HTTP 200, same user/address/pets retained. Same-email reservation 43dd6c6e assigned to 9a6f9e56; repeated claim 0, DB readback proves merge (customer RLS deliberately hides test reservation).
- [x] Five browser accounts plus individual auth/onsite fixtures deleted, zero isolated auth accounts; test inbox cleared, Jobber clients archived and shifts deleted; 23 focused checks pass, preview build OK, handlers deployed.

# Dec 4 continuation — retention decision + remaining audit
- [x] Permanent internal visit photos; 30-day member links, bilingual guide/privacy and server-bound Google consent at checkout/account/dashboard. Boundary/consent tests pass; six handlers deployed.
- [ ] Remaining audit: auth API signup/login/fresh client/refresh/profile/password reset and used-token denial pass (test user aa9178c7 deleted); email-change confirmation fails, real 1h/session + UI prefill/reset + same-email merge E2E still unverified. Stripe test month passed 33300 + 32200 = 65500 cents (in_1UiqwWD7AxvAjJGvBnc8bpvM / in_1UiqwuD7AxvAjJGvri870BaD), including $39 add-on/$0 gift/$50 credit/failed renewal retry; clock deleted. Pro request/approval/duplicate/decline/expiry charge/pay + Jobber line pass (4dc0314e / pi_3Uir8d); Connecteam shift note readback still fails and cannot be marked passed. Size/pause/resume/reschedule still unexercised in this pass.
- [x] Publication scheduled for jointidy.co (b09f8cfc), including Sync health. All seven prior agent-test accounts deleted (two then five), query confirms 0 agent-test accounts; four Stripe customers deleted, month clocks deleted; immutable scope acceptance audit history retained without bypassing legal locks. Publication completion not verified.

# Priority — door-hanger voicemail (Dec 4)
- [x] Replace missed-call text prompt with date-aware bilingual voicemail; signed recording/transcription callbacks, one deduplicated owner email, no SMS; inbox playback/transcript; simulated webhook proof; deploy and publish immediately.

# Ordered mobile Founding updates (Dec 4)
- [x] Dec 4 continuation: native 828×552/1170×780/1290×860 candidates plus 1536×1024 cap, matched preload, loaded Poppins, reduced-motion/offscreen checks and requested phone/Pro/relax sequence verified; live 390px comparisons saved.
- [x] After voicemail publication, serve sharp DPR-aware AVIF/WebP hero candidates (828/1170/1290), preload the correct mobile image, remove residual blur, preserve LCP.
- [x] Publish, then apply the loaded Founding hero font family/weights to header/navigation text and controls site-wide without Arial/system fallback.
- [x] Publish, then add a subtle 18–24s compositor-only hero drift after first paint, reduced-motion aware and paused offscreen.
- [x] Publish, then replace the three process images with authentic licensed photography, consistent warm grading/crop/shadow, optimized lazy sources and required credits.
- [x] Three live mobile runs and inspected 390px hero/step comparisons completed; LCP 2.02/2.05/2.06s, scores 86/77/85, CLS 0.00090/0/0; no messages or charges.
- [ ] Three consecutive >=90 scores remain unachieved: variable main-thread blocking (502/941/574ms); sharp photo/font/breeze/step changes are published and verified.

# Full data integrity and money audit (Dec 4) — partial, credits ran out
- [x] B matrix (live Jobber+Connecteam, ZZ Sync client archived): 12 jobs, all items/prices/notes/Dec 21 start/cadence pass; gift $0 + paid add-on lines, shift notes, removal, skip, cadence change, cancel pass.
- [x] A profile→Jobber (name/phone/address) + Stripe test customer pass. C photos copied to Tidy storage pass. D pay month test 92046¢ pass. E sync health + /admin/sync-health built.
- [ ] Remaining: A sign-in/reset/email change/session/merge; B Pro on-site add-on charge, size/pause/resume/reschedule live; C Google photo posting (needs connection + consent), review-request live run; D customer-charge month; cleanup of 7 agent-test accounts.
- [ ] A. Isolated agent-test account: signup/logout/login/reload/fresh browser; all profile and preference fields persist and prefill across dashboard, checkout, add-ons, rescheduling and support; profile edits read back through Stripe and Jobber; same-email reservation/account merge without duplication.
- [ ] A. Password recovery: verified notify.jointidy.co sender/display name, reset, old-password rejection, used/expired-link errors; email change and real 1h+ session refresh. No real recipient messages.
- [ ] B. Orders field-by-field through actual Jobber and Connecteam APIs: every cleaning size/cadence, lawn, Shine Complete, standalone Car Wash Add-On job, monthly gift, founding first-visit gift, later purchased add-on and Deep Clean; clients/properties/services/$0 gift lines/rate-card prices/dates/access/pets/utilities/assigned Pro. Read launch_config; verify requested Dec 21 first visits without changing launch dates.
- [ ] B. Site changes: add/remove add-on, cadence, verified size changes, pause/resume, skip/reschedule/cancel; reconcile Stripe, Jobber, Connecteam and Pro pay; no duplicate/orphan writes. Test shifts unpublished/unassigned or notification-disabled test user only; delete afterwards.
- [ ] B. Pro addon_requests: propose/token approval/test off-session payment/provider line items/40% pay; declined/expired requests do no work or billing; oversized homes follow verified size-up consent, never silently reprice.
- [ ] C. Connecteam before/after photos persist in Tidy visit storage and member dashboard/completion email; consent-based sanitized Google Business Profile publishing or approved Zapier fallback; surface owner-only connection requirements.
- [ ] C. Every member receives visit-2 review request (no satisfaction gating), collage/direct review link/Pro-name suggestion; five-star named-Pro $25 bonus exactly once per member.
- [ ] D. Full simulated test-month cent reconciliation: locked size/cadence/rate-card charges, addons/$0 gifts, founding, free redo, $50 referrals, failed retries; cleaning/lawn/addon pay, car 22/26/34 and 100/115/160, Tier 2 +10%, redo 50% once/60 days, lockout/late cancel 50%, Estate first visit 1.5x, $25 review bonus, $50 insurance/month x3 and Friday statements. Check these expectations against existing authoritative rules before changing any money logic; no live payments or statements.
- [ ] E. Inventory and fill provider-write idempotency/backoff/dead-letter gaps; nightly + on-change DB/Stripe/Jobber/Connecteam reconciliation with exact field diffs, safe repair only, emergency owner in-app alert for unsafe repair; admin Sync health panel. Preserve existing privacy and sender guards.
- [ ] Cleanup all audit/provider test records plus earlier agent-test member; retain non-sensitive checked/deleted IDs as evidence. Re-run failures, publish passing fixes; final pass/fail table, fixes and owner-only setup list. Never count unexercised paths as passed.

# Readiness continuation — Dec 3 05:23 UTC
- [x] Checkout flows (Dec 3 13:48–13:58 UTC, isolated agent-test account, Stripe test only): embedded pay → webhook → active $82 lawn plan on dashboard; hosted session cs_test created (hCaptcha blocks automated completion); pause/resume/cancel/undo each processed by webhook. Zaps suppressed, 0 notifications.
- [x] Pro journey (Dec 3 14:30 UTC): rollback-only `pro_journey_regression()` passed — unprivileged application, provisioning, unverified/lapsed COI blocked, assign, 150 m GPS, photo+12-key checklist gates, complete, pay locked $40, payout week Fri Dec 25; 0 rows retained. Found and fixed duplicate Pro number (TIDY-0003) that would have blocked the next real signing.
- [ ] Full isolated Pro/member journey with provider evidence, no real contact or payout.
- [ ] Fresh per-job terminal completion proof and deduplicated delivery/bounce reconciliation; never force live senders to manufacture proof.
- [ ] Cold mobile dashboard/checkout >=90, dashboard CLS0, returning-worker browser recovery.
- [ ] Brevo 46–48 update/replacement with merge fields retained and provider readback, no sends.
- [ ] Managed auth layouts if sender domain exists; otherwise exact owner setup instructions.
- [ ] Publish each passing change and report evidence-based area scores plus overall /100.

# Ordered publication, readiness and MAP (Dec 3 04:30 UTC)
- [x] Dec 3 live review: published and verified index-DtoNwbqu on jointidy.co as Justin. X remembers dismissal; desktop hidden; lawn-only fields; mobile AVIF hero 16.7KB and founding 8.8KB; supporting photos deferred. 844 tests pass. Home cache retirement shipped; unit activation/reload/push preservation passes, but actual old-worker browser recovery test stalled and is NOT verified.
- [ ] Live-review readiness: medians dashboard98/new-member ZIP-checkout99/founding94, but cold runs dashboard81 (CLS .000166) and checkout78 mean consistent >=90 and exact CLS0 remain open. Isolated test member reaches ZIP/service/cadence/size, not existing-plan; full five-flow webhook/member readback and Pro/provider journey still missing. Five completed cron identities, KPI partial; 1095 sent/215 failed mail rows lack delivery evidence. No sends/charges. See docs/dashboard-live-review-dec3.md.
- [x] Step 1: publication requested; live index-CqGMvk4u and authenticated jointidy.co dashboard/Complete show service-matched AVIF photos, no overflow.
- [ ] Step 2 remains open: five-flow E2E not built/passed; Pro chain and all cron/email bounce proof missing. Published tested loading/completion improvements; latest dashboard78/checkout80(existing-plan screen)/founding72, CLS0; >=90 not met. 834 unit regressions pass, not E2E. No real messages/charges.
- [ ] Step 3: MAP intake/inbox/actions implemented and tested dark; source secret/MAP sender/inventory and full real transport/AI acceptance remain blocked. Automatic receipt reconciliation remains incomplete; publication requested after 834 tests. See docs/ordered-readiness-map-dec3.md.

# Service-aware photo correction — before readiness and MAP (Dec 3)
- [x] Owner clarification respected: only newly added checkout/member dashboard photos replaced; other site imagery untouched; contact sheet inspected for a natural photographic appearance.
- [x] Thirteen service-aware photos: separate completion/dashboard shots, next-service Pro equipment, planner empty state, family picnic banner, protected real recent-photo reader and service-result fallback.
- [x] 52 AVIF/WebP pointers, eager hero/lazy supporting photos and fixed dimensions. Nine exact selection tests; signed-in owner lawn Complete/dashboard at 390/1440 show loaded photos, CLS0, no overflow or JS errors. Full suite 810/810.
- [ ] Readiness remains blocked: five-flow checkout acceptance needs isolated test-mode environment; Pro chain needs isolated account/assignment and device/provider evidence; only 3 cron identities completed plus KPI partial; 4 email/394 SMS acceptance receipts do not prove all-template delivery. Brevo 46–48 GET succeeds but PUT still 404; managed auth has no configured email domain. No sends/charges. Fresh lab medians home81 (redirects founding), founding85, checkout78; preview dashboard62 is not published performance. Real-visitor samples below30. Exact refund rollback guard passes.
- [x] Publication requested for verified photo changes at jointidy.co; deployment completion not confirmed. Readiness gaps and fresh lab scores reported honestly; no 100/100 claim.

# Whole-site readiness acceptance (Dec 3)
- [ ] Extend publish gate with honest checkout-flow coverage and run real DB trigger regression; no live mode changes or charges.
- [ ] Verify test Pro fulfillment and provider boundaries; preserve test assignment and privacy gates.
- [ ] Audit scheduled terminal outcomes and repair missing instrumentation without triggering real sends.
- [ ] Verify once-only email/SMS receipts and migrate Brevo 46–48; brand managed auth templates.
- [ ] Measure live mobile home/founding/checkout/dashboard and publish passing changes.
- [ ] Report evidence-based per-area scores and exact remaining blockers.

# MAP answering-service automation — queued after readiness (Dec 3)
- [ ] Build POST `map-intake` with shared header secret `MAP_INTAKE_SECRET`; accept forwarded email fields from, subject, body_text, received_at, message_id and authenticated Twilio inbound SMS. Validate Twilio signatures at its existing receiver before forwarding; never trust a caller-supplied owner identity.
- [ ] Parse labeled Caller, Phone, Email, Address/ZIP, Reason, Message, Category; AI fallback stores confidence. Private `map_messages` stores raw/parsed data, category/confidence, matched contact/member/reservation, actions, new/auto_handled/needs_justin/failed status and durable message_id/content-hash deduplication. Use existing contact/lead matching and message ledgers.
- [ ] Signup/interested/pricing: merge source=map lead, personal token link `/founding?src=map&zip={zip}&svc={service}&lead={token}` with prefill; out-of-area waitlist; 24h SMS/72h email follow-up stops on reservation. A request permits the requested informational reply, not inferred ongoing marketing consent; follow-ups require appropriate stored consent. STOP remains enforced.
- [ ] Reserved/pay/convert: existing private confirm link; reschedule/skip: dashboard schedule link; billing/card: billing link; cancel: pause/cancel options plus urgent retention alert. Matching is not authentication: links still enforce existing member access and never expose another account's token.
- [ ] Complaint/redo/damage: use existing issue/redo entrypoints and protections; caller acknowledgement “We're on it, Justin will call you within 1 hour” plus urgent owner alert. Pro/applicant: apply email only, NEVER automatic candidate SMS; owner gets a drafted text. Vendor/sales/spam: log only. Urgent/unknown/confidence <0.8/no contact: urgent owner SMS with authenticated admin action links.
- [ ] Reuse v2 email rendering, send-time email/SMS ledgers, existing safe_send_time/quiet-hour/STOP guards and owner channel. Cancel/complaint/urgent/low-confidence owner alerts; other items daily digest. Every logical action has a stable MAP-message/template key, including retries.
- [ ] `/admin/map-inbox`: filters, status/actions, send signup link/mark handled, retries; alert after >15 minutes new/failed; dead-letter definite rejection retry, ambiguous acceptance awaits receipts. Nightly source-email count vs persisted rows requires independently readable Zapier/Outlook intake inventory; report unavailable reconciliation as blocked, never fabricate counts.
- [ ] Fixture tests: every category, duplicate/concurrent/retry, missing labels/contact, Spanish, unsupported ZIP, unknown caller, confidence threshold, STOP/quiet hours, prefill, reservation cancellation of follow-ups, exact actions and once-only sends. Test rows only; no real sends or charges.
- [ ] Deploy endpoint before asking Justin to save the same shared secret in sender settings and Project Settings → Secrets; do not generate a hidden shared secret. Publish only after acceptance. Report real endpoint URL, secret name and MAP email format: `Caller:`, `Phone:`, `Email:`, `Address:`, `ZIP:`, `Reason:`, `Message:`, `Category:`; forward original stable message_id and received_at separately.

# Live payment trigger hotfix (Dec 3, urgent)
- [x] Recorded idempotent is_sample / credited_at hotfixes; audited all 7 shared trigger functions and fixed route-table sample/assigned-Pro access in pipeline guard.
- [x] Actual admin-run database gate passed: 16 subscription triggers, insert/update/pause/resume/cancel and duplicate invoice.paid + subscription.created/updated; rollback-only refund cleanup passed; zero retained fixtures. 795/795 unit tests; CI fails closed if test credentials are missing.
- [ ] Remote GitHub database CI needs TIDY_TEST_BACKEND_URL / TIDY_TEST_PUBLISHABLE_KEY / short-lived TIDY_TEST_ADMIN_TOKEN secrets (not available to configure here).
- [x] Deployed retry-safe paid-invoice persistence and quiet exact owner refund handler; stale April no-Stripe $159 row canceled/test. Quarantined current test without changing paid status.
- [ ] Full charge.refunded callback not yet received: exact invoice-verified handler will release test grant #1 and retain audit/history; Stripe subscription renewal cancellation itself was not requested or performed.
- [ ] Web publication confirmation pending (webhook already deployed).

# Attached checkout/member mockups (Dec 3)
- [x] Plan/Complete and dashboard top/scrolled mockups implemented with live data and EN/ES; 390/1440 screenshots pass without overflow or JS errors; 789/789 tests pass.
- [x] Responsive AVIF/WebP dog/home/skyline assets added; publish requested.
- [ ] Confirm the newly published mockup bundle on jointidy.co and remeasure its mobile checkout: current live checks still served previous index-BGomh7rE.js (75 checkout / 96 completion, CLS <.003); mockup build deployment completion is not yet verified.

# Duplicate SMS verification, mobile speed and publication (Dec 3)
- [x] Closed SMS update/token, day-based payment/welcome and concurrent-send gaps with permanent atomic send-time claims; seeded 393 accepted SMS records plus stable Convert email receipts. Brevo/queue/send paths deployed; success envelope retains carrier SID for outbox callers. No sends/charges.
- [x] Fresh 34 signed-in phone/desktop page checks and 26 public checks plus six ZIP quotes/EN-ES toggle and repeated checkout Back pass without overflow or JS exceptions. Removed 58 unused retired-page loading instructions and eager styled-tooltip dependency; existing motion/design and active routes unchanged.
- [x] Published and verified live index-BGomh7rE.js: 166,722 bytes gzip (<170KB). Three fresh mobile root/Founding-redirect scores 87/96/93, median 93, CLS0. Contextual chat opens/closes at both sizes with no send/errors.
- [x] Final suite 786/786 in 105 files, including 24 focused email/SMS dedupe tests and carrier-envelope regression; final sender deployed, build OK.
- [ ] Operational score remains 70/100 (judgment, not test pass rate): home80/reserve80/checkout67/chat80/member70/apply80/admin89. Actual paid-member/provider delivery, active plan mutation, real Pro work/pay and all scheduled completions require acceptance evidence outside permitted no-charge/no-send checks. Reviews cron now completed; external KPI fetch partial, other completion proof still missing.

# Complete readiness corrections (Dec 3)
- [x] Owner approved Publish now at 02:56 UTC; published corrected pages and verified live EN/ES guide/payment returns; 46 signed-in preview screen checks have no overflow or JS exceptions.
- [x] Repaired public guide/payment-return reachability, annual/monthly charge presentation and three mobile admin overflows; member account/billing/help remain auth-protected. Alerts grouping gets alert_type and resolved-today rows.
- [x] Logged owner RPC updates: cleaning/lawn conversion Dec 7, first visits Dec 14 unchanged, car still closed.
- [x] Saved/deployed STRIPE_LIVE_WEBHOOK_SECRET; real live customer.updated evt_1UiP3aD7AxvAjJGvxrPlJNbq processed at 02:39:43; resolved signing alert after proof. Unconfirmed PI resend was refused because endpoint isn't subscribed to that event; no endpoint edits/charges/messages.
- [x] Replaced misleading auth-derived cron success with private terminal-response ledger/view; deployed wrappers to 8 receivers. No fabricated backfill or reactivation. Platform refused cron-internal inspection/change; existing schedules unchanged. Fresh basic security scan no findings.
- [x] Final suite 776/776 (104 files), build OK; live three-run mobile medians root91/founding92/checkout95, all CLS0; whole-site score70/100 across ten categories, revised report in Files.
- [ ] Full 100/100 blocked on externally verified paid-member transaction/notification and plan-mutation acceptance, eligible Pro paperwork + real-device assigned work/pay chain, actual next scheduled completions/SQL history, referral/provider receipt evidence, and comprehensive current security evidence. Do not fabricate records or charge/message real people to close these.

# Checkout email deduplication and whole-site functionality (Dec 3)
- [x] Fixed unconditional reservation/Convert repeat-send risk with private atomic transactional_email_deliveries claims; seeded existing production receipts; shared provider retry UUID, account/subscription/invoice/visit event identities, safe definite-rejection retry and ambiguous-send reconciliation. Provider history separated approved design samples from production confirmations. Four functions deployed; no new customer/Pro messages or charges.
- [x] Verified claim Review → Back → Details → Review twice at 390/1440; four deployed no-send probes reused original provider receipt. 767/767 tests (101 files), 14 new delivery tests, build OK; 26 published public + 46 signed-in preview screen checks, no JS errors; admin lawn-verification/health/alerts overflow at 390. Whole-site assessment 59/100 covers ten process groups; paid lifecycle/external work remains unverified, not implied by page rendering. Report saved in Files.

# Mobile performance (Dec 3)
- [x] Live signing corrected: secret saved and real live customer.updated processed at 02:39:43. Paid invoice/member completion remains externally unverified, not certified by this callback.
- [x] Follow-up audit: deployed idle/pixel/toast loading and batched motion reads; signed-in checkout now reuses only a verified same-email account (4 regression tests). 753/753 tests pass. Verified 26 live route/viewport checks, EN/ES switching, 3 ZIP lawn quotes, contextual chat, and live-mode Stripe card fields without payment.
- [x] Preserved design/motion, split checkout steps and pure Stripe loading, LazyMotion/domAnimation and Spanish dictionary; chat listener remains immediate, widget/third parties deferred with queued tracking.
- [x] AVIF/WebP responsive hero/posters, self-hosted swap fonts/one WOFF2 preload, inline hero layout, admin-only CSS split, cached scroll geometry and visualizer/budget artifacts verified.
- [x] Full suite 749/749; EN/ES, 390/1440px and reduced-motion checks pass. Published live entry index-DyadGl1J.js verified. Final three-run medians: root 68 (67/68/71), founding 89 (89/95/72), checkout 94 (72/95/94); all nine CLS=0. Initial entry gzip 180.4KiB, public Founding closure 240KiB with no admin/payment routes.
- [x] Fresh live medians root91/founding92/checkout95, all CLS0; prior 90/87/93 retained as historical variability, not a future guarantee. No design/motion/tracking removed.
- [ ] Remaining launch proof: guide/date/signing errors corrected; all scheduled work now truthfully distinguishes authorization from completion, and full paid-member/Pro fulfillment awaits externally verified acceptance. No real payment/send performed.

# Hanger response forecast (Dec 3)
- [x] Audited owner-confirmed Label 1/2 artwork, live phone QR/legacy entries and settled $45 quote, pricing, service gates and comparable campaign evidence. Exact PDF QR decoding unverified; official Census APIs unavailable, demographic figures use labeled ACS-derived secondary sources.
- [x] Calculated initial 1.2% scan / .48% reservation / .15% paid planning estimates; illustrative seven-drop 37,500-piece model through August yields 107 as-is / 165 plan-following active homes, before staffing constraints. Assumptions, source counts, churn and service mix explicitly separated from actuals/targets.
- [x] Used owner’s requested single 7,500-hanger initial campaign without a weekend split; subsequent six 5,000-piece drops remain illustrative, not approved or scheduled changes.

# Customer-source explanation (Dec 3)
- [x] Compared live monthly member targets with records: no non-owner reservations or qualifying paid invoices, no logged hanger drops; explain channels and net growth targets separately, with no invented per-channel forecast.

# August target question (Dec 3)
- [x] Confirmed approved month-end targets and $10K May–July profit gate; no approved response percentage exists, and May forecast is $400 below quit gate. Answered with explicitly conditional per-door examples.

# Site-wide design and motion (Dec 3)
- [x] Audited 45 registered non-admin route entries at both sizes and all token/alias routes in source; docs/design-audit.md records protected/retired/loading limits.
- [x] Shared motion, reveal adapters, card/button feedback, floating labels, validation, stars, full-color compressed photos, and step-progress transforms; no business logic changed.
- [x] Full suite 748/748, responsive owner/public checks and screenshots; published and verified live JS/CSS plus full-color photos at 390/1440.
- [ ] Actual reservation Payment/Complete screenshots: blocked by real password/payment state; no credential or confirmation fabricated. Review preview and chat passed.
- [ ] Lighthouse ≥90 mobile remains unmet: live root 42, founding 47, checkout entry 56, CLS 0. Existing Google/Meta tracking, app startup and Stripe contribute blocking time; broad tracking/payment changes intentionally not made in this design-only pass.

# Gmail Android v2 email repair (Dec 2)
# Live payment confirmation blockers (Dec 3)
- [x] Populate paid confirmation phone from reservation/profile in E.164; retain per-subscription idempotency.
- [x] Admin-only digest holds; Justin's member transactions are immediate, ordinary customer/Pro windows preserved. Mocked email/text routing tests pass with no sends.
- [x] Accept test/primary/optional live signing secrets; missing/bad signatures log sanitized reasons and create a deduplicated dashboard admin alert. Existing primary/test secrets configured; exact live endpoint secret match cannot be proven without a signed callback.
- [x] Full suite 740/740; 66 dependent sender functions deployed. No payment or notification execution during verification.

- [x] Fluid reservation/Convert cards share full-width edges; totals have separate cells and 12px spacing, five 11px-label icons stay in one row, includes heading 16px/2px, Convert 34px desktop/30px inline mobile. EN/ES 360px/640px with/without styles: no overflow/broken images. Both live entry points deployed; 14 tests/build pass. Exactly two [v2 test] samples accepted by Brevo only for Justin (reservation 91262969965, Convert 41146550566). Actual Gmail app confirmation still requires inbox/device review.
- [x] Rule audit: reservation-submit founding mail, reservation-admin previews/test sends/real Convert and shared bilingual renderer all use the repaired frame; sender appearance exemptions preserve it. Non-founding legacy reservation mail and static gallery/other email types read and left outside the requested v2 reservation/Convert scope; no database sender/layout exists for these v2 cards. Existing sent records, billing, settings and recipients unchanged.

# Inbox bug fixes (Dec 2)
- [x] Card-expiry app sends now require active non-test saved card facts, derive expiry/last4 tokens, and skip cardless requests (live owner proof: recipients 0). Brevo #59 v2 template updated/read back with original subject, first-name and unsubscribe fields retained.
- [ ] Original 4:01 AM card-warning source: Brevo receipt is an external noreply send with missing expiry; no Tidy queue/log entry, no matching Brevo automation (only unrelated paused waitlist flow). Exact external sender/trigger needs its run history; do not claim its guard is fixed.
- [x] Webhook KPI false alarm: 3 embedded subscription API calls (1 retry/idempotency error) were counted with 1 successful Stripe callback. Actual callback-only calculation verified 100%, old alert auto-resolved; current window No traffic/unknown, not critical. Scoped recompute notify:false sent no alerts.
- [x] Reservation heading 36px; actual Montserrat desktop render is one 38.88px line, phone wraps safely. 29 focused tests/build pass; no emails/texts/charges created.

# Payment timing copy (Dec 2)
- [x] Corrected EN/ES reservation, conversion email/SMS, next steps, founding confirmation, guide, FAQ and active chatbot knowledge; deployed affected functions. 16 focused tests pass; intercepted EN/ES phone confirmation verified without records or sends. Billing unchanged. Broader launch-parity historical-date test has 8 pre-existing unrelated hits; left untouched.

# Approved six-step checkout design (Dec 2)
- [x] Build navy animated loader and shared Plan → Add-ons → Details → Review → Payment → Complete shell, preserving pricing and consent gates.
- [x] Real claim tested at 390px and desktop, EN/ES, no overflow or runtime errors; 74 focused tests pass. No charges or messages; publishing approved design.
- [x] Real Stripe form for e49d88b6 opens with Pay $45.00 after Justin's actual 2,500 sq ft verification. Fixed changing timestamp/snapshot idempotency collision; reuses the existing unpaid subscription, no charge.

# Android checkout repair (Dec 2)
- [x] Payment form verified on actual claim at 390px: lawn verified by Justin during follow-up; obsolete guide and Stripe retry collision repaired; real Stripe card form shows $45. No measurement fabricated, payment confirmed, or messages sent.
- [x] Five active lawn add-ons load via customer-only projection, private permissions unchanged; hidden when empty. Fixed first-visit extras incorrectly recurring in display/embedded Stripe; exact 45/55/65/85/150 tests.
- [x] Sharp 600px logo, navy glow/breathing/sparkles/shimmer/fade with reduced-motion support and no artificial delay; spacious bilingual step label/progress and sticky total/action. 390px real claim → details → add-ons → review → payment rejection verified, no overflow/page errors; final publication requested.

# Reservation text repairs (Dec 2)
- [x] Verified exact owner-phone digest hold (HTTP 200 held_for_digest); ordinary customers bypass it by logic/test. Outbox no longer retries digest holds as carrier failures. Confirmation SMS/email timing now falls back to Dec 7, never Nov 30; 11 tests pass. Two approved texts accepted by Twilio with SIDs and outbox readback; checkout collects at payment confirmation, not after the visit (unchanged). Publish requested.

# Funnel audit fixes (Dec 2)
- [x] Off-page sign-up CTAs → /founding with query; footer hides off pages, TikTok "Coming soon" removed; Member Guide link hidden while off.
- [x] /neighbor monthly price wording EN/ES; Google reviews 14 at 5.0.
- [x] Convert link was blocked by the site gate (fixed); dry run claim → prefilled plan passed. Live-mode checkout not run (Stripe mode is global).
- [x] Signed-in users reach /dashboard/*, /checkout/success and /welcome while the site is off.

# Marketing cleanup (Nov 23)
- [x] Meta: five evergreen reslots, Nov 24/26/28/30 and Dec 6; retained Dec 2/4/7. Refreshed actual Meta history; no matching scheduled captions/images. EN/ES sizing, monthly pricing and first-visit captions corrected.
- [ ] LinkedIn external blocker: all 22 unconfirmed posts are photos/banners accepted by Zap HTTP 200 with no publication ID/receipt. Photo Zap must return callback receipts; no accessible Zap/LinkedIn connection to repair or verify live posts. Future unattempted photos held; 22 uncertain and four missed preserved.
- [x] Five manual Nextdoor posts: Nov 26, Dec 10/24, Jan 7/21 at 6 PM Miami; existing 9 AM digest includes exact copy-ready captions. No digest sent during this work.
- [x] Hanger dates cleared; admin says TBC (distributor). Legacy/main launch Dec 7; founding first visits Dec 14; direct soft start Nov 23 unchanged.
- [x] Six required EN/ES answers in founding/reserve/checkout, subscription persistence and prefill, admin channel/QR ZIP reporting; four confirmed QA plans excluded. Fake Facebook-Instagram reservation saved/read back in admin then removed; both checkout endpoints reject missing source. Spanish phone/desktop verified; 71 focused tests pass. No texts/emails or site publication.

# Roadmap

## Required consent design and service-scope alignment (Nov 23)
- [x] Branded required agreements, default-off consent, 44px clickable labels, inline attempted-continue errors and accessible utility segments.
- [x] Audit and align customer/Pro descriptions and knowledge/templates to service_scope; preserve prices and signed history.
- [x] Save an unsent English Car Care ICA draft with confirmed pay and scope-generated Schedule B.
- [x] Test real EN/ES phone/desktop consent flow, scope parity and saved draft; no texts, emails or publication.

## Water and electricity booking condition (Nov 23)
- [x] Update shared EN/ES scope acknowledgments, factual utility questions, member details, guide/terms/FAQ/chat knowledge and Pro job notes.
- [x] Verify EN/ES phone booking choices and guide/terms, 68 focused tests, current scope/knowledge readback; no texts, emails or publication.

## Phone paperwork review and alert cleanup (Nov 21)
- [x] Build /admin/paperwork with private photo previews, Connecteam status/timestamps, honest fallbacks and per-document Tidy approvals; link the Command card.
- [x] Audit the 87 open alerts, resolve duplicates/recovered/stale notices without deleting history, and make admin counts show only current actionable items.
- [x] Test approvals, 390px layout and real Susan/Aleksandar readback; no Pro texts or emails.

## Connecteam-only applications and Aleksandar (Nov 7)
- [x] One approved branded email sent to Aleksandar; no SMS sent or queued under the standing owner rule.
- [x] Src preserved through bilingual service selection and careers/onboarding aliases; legacy public collection returns 410 and legacy senders return retired; Connecteam paperwork remains active.
- [x] Thirty focused tests pass; phone/computer EN/ES routes and seven retired endpoints verified; hiring crons already paused, candidate_sms off, site_live false; publication requested.

## Approved paperwork email and intake requirement (Nov 7)
- [x] Intake 829250 discovered; signed intake required by shared rules and database readiness gate; site signatures retained; 21 focused tests pass and function deployed.
- [x] One approved email each sent: Susan 08fe2abc-5403-4090-8826-d1514d389943, Jenifer b2fbbf5b-4356-4c93-8bc4-d5dcffc74129; approved button order verified, no texts.

## Two remaining audit items (Nov 6)
- [x] Hide returning-member prompt with race-safe session state; signed-in/out 1280px and 390px verified, 22 focused tests pass; publication requested.
- [x] One isolated Connecteam run: earlier user absent; created 31164833 with activation disabled; House Cleaning Pro read back; shared registration created test pay profile; welcome 43555bfc-55fd-4644-947d-54a16179c70a sent only to jdlewis3923@gmail.com (send log 27974c3d-6390-4ac8-acd7-d3b344fb9bef). User archived, profile removed, pending mail cancelled; one fresh health check and cached green tile verified. No texts or real-Pro emails.

## System-wide reliability pass (Nov 3) — test records only, no real texts/emails
- [x] 1 (Documenso sending stays OFF until app_settings.documenso_signing is enabled with matching templates) Signing via Documenso (secrets present) + in-app fallback alert + nightly signing self-test (cleaning/lawn/Spanish)
- [x] 2 Owner-sent agreement satisfies interview gate; fix Susan
- [x] 3 Every candidate-facing failure → logged + urgent named alert
- [x] 4 Inbound reply urgency rules + 24h escalation; list unread (do not resolve)
- [x] 5 Applicant dedup on email/phone, E.164, merge existing dupes
- [x] 6 Auto-decline/nudge protections; review 21f2c982; 30-day protected report
- [x] 7 SMS status write-back, Twilio backfill, missing-SID audit, urgent on failure
- [x] 8 /admin/health shows all of the above and turns red


## Deep Clean and Before you book (Oct 30)
- [ ] Catalog/scope, size prices/pay/minutes, Estate/quarterly/gift/discount/capacity rules and Stripe test prices.
- [ ] Mandatory bilingual live-scope review in both checkout paths and service adds, server acknowledgments, account/admin history and nonblocking change notice.
- [ ] Customer cleaning/pricing/FAQ/add-on/account/Walkaround and excluded-item redo offers.
- [ ] Booking/welcome/previsit/reminder messages, Pro checklist/photos/pay/help/orientation/onboarding and new cleaning agreement version.
- [ ] Admin editable Deep Clean scope/minutes/history and KPI/Monday metrics.
- [ ] Eight requested test cases, EN/ES desktop/phone evidence, Stripe test-only invoice and payout evidence; report failures honestly, no publication.
  - Verified Oct 30: all five Stripe test prices; paid Size 2 test invoice $179; 94 focused tests; EN/ES review scroll gate and phone fit; catalog/photo/team-pay/capacity/duplicate guards applied. No live prices or publication.
  - Still incomplete: operational first-visit booking/payment/dispatch/pay readback, durable paid-order retry, full admin acknowledgment history, three-day/Monday messaging, Spanish agreement and all orientation screenshots. Walkaround Deep Clean approval is safely held until it uses the shared booking ledger; existing member visit attachment is available.

## Susan equipment approval and emails (Oct 30)
- [x] Repair equipment approval readback, expose missing evidence/errors and retain required evidence gates.
- [x] Susan intake and insurance emails accepted; email-only sends recorded without new texts. Fifteen focused tests pass, build OK; no publication.
- [ ] Susan’s agreement and Checkr notice: no submitted proof photos/videos/reference or saved approval exists; Checkr invitation date is also absent. Requires proof evidence and actual Checkr invitation, not fabricated approval.

## Final six-part alignment (Oct 30)
- [ ] Verify onboarding packs, quiet hours, restoration and isolated send tests.
- [ ] Verify redo guardrail, all bilingual copy, one combined 2026-10-29b agreement version and test cleanup.
- [ ] Estate regular-price checkout, optional home profiles, three visit check-ins, capacity and KPI costs/counts; deferred roadmap notes.
- [ ] Live service-scope orientation, additions and unchanged-design bilingual fit checks/screenshots.
- [ ] Public service lists/add-ons from scope and removal of unsupported claims; phone EN/ES checks.
- [ ] Optional vest-only kits/intake/vendor orders/contracts/messages and legacy preservation.
- [x] Focused regression tests: 86 pass; 78 named bilingual slide screenshots and phone public-page captures created; no frontend publication.
- [ ] Remaining verification: insurance slide overflow; Spanish agreement still uses the legacy uploaded ICA rather than combined template; full signing/check-in/home-profile save-readback and payout acceptance not yet verified.

## Onboarding pack and redo guardrail (Oct 29)
- [x] Send Susan approved tomorrow 3:30 PM link-coming confirmation; provider accepted.
- [x] Signing day pack, item copy/resend, immediate email, dated status, Checkr invite checkbox and 8 AM–6 PM Mon–Sat SMS window.
- [x] Public bilingual noindex insurance guide; restoration hook for responsive/completed unresponsive archives and owner alert.
- [x] Completion-time member redo pay guardrail and current immutable agreement version 2026-10-29b; shared bilingual copy and reconciliation checks.
- [x] Test pack accepted; two isolated redo decisions $13/$0, unpaid alert verified, both current contract clauses checked, 45 regression tests passed; redo fixtures removed. No publication.
- [ ] Carrier delivery of the owner test SMS remains unverified (no delivery callback); sent-message audit history retained.
- [ ] Live Friday transfer acceptance remains unavailable without an operational connected payout account; test decisions intentionally did not transfer money.

## Digital agreements by service (Oct 28)
- [x] Exact cleaning/lawn English templates v2026-10-29, preserved Spanish ICA, admin read/download; both generated PDFs match every source word after whitespace normalization.
- [x] Phone HTML signing, placeholders, full PDFs, owner countersigning and 24-hour digest section. Both signature flows passed; eight signed/final copy emails accepted, inbox delivery receipts unavailable.
- [x] Removed W-9 from signing/readiness/messages/documents and old artifact upload action. No taxpayer identifiers stored.
- [x] Six ordered Signing day steps, inline equipment approval, send/copy agreement, automatic Pro account/number handoff, agreement-stage advance without W-9, menu priority through Nov 30; 18 focused tests pass.
- [x] Cleaning/lawn isolated approval → intake → phone signature → countersign → account/readiness checks; screenshots retained and both test applicants/accounts/PDFs deleted. No frontend publication.
- [ ] Stripe payout/1099 acceptance: live Connect creation rejected until owner completes Stripe platform profile; onboarding requests taxpayer-reporting capability and eventual/future requirements, but connected-account tax collection and 1099 filing settings remain unverified.
- [ ] Physical-phone OTP → insurance → payout → Active acceptance: hosted phone provider limitation and Stripe platform profile block the full activation journey; no compliant facts fabricated.

## Pro signing day (Oct 29)
- [x] Reused intake with emergency contact, equipment/ZIP availability, autosave and insurance-gated kit readiness. Authenticated phone test: autosave reload and submission readback pass; orders server-blocked pending verified insurance.
- [x] Added /admin/signing-day and candidate open/send-link/signing controls in pipeline and legacy record; retained isolated Signing Day Test (TEST-A111) with completed intake and signed phone account, no candidate messages sent.
- [ ] Phone-code login and full Getting Started → certificate → approval → Active test: blocked by hosted Phone provider returning “Unsupported phone provider”. Justin must enable Phone in More → Users → Auth settings → Phone; test uses his approved phone. Native code UI, private upload and atomic readiness activation implemented, but not verified end-to-end.
- [ ] Full activation/payment/device acceptance still requires real phone OTP, Stripe payout completion and existing approved proof/training; none were fabricated. Preview changes not published.

## Pro mockup screen-by-screen (Oct 28)
- [x] Status (screen 5): outlined tier panel, overlapping badge, milestone fills and 300ms badge-to-QR flip. Signed-in owner EN/ES, QR flip and reduced motion verified; no overflow, page errors or owner insurance; five existing visit-rule tests pass. Real criteria/data retained, not published; visual styling aligned but pixel-identical reproduction is not established.
- [ ] Continue remaining respective mockup screens after Status; preserve real assignments and contractor workflows.

## Pro schedule visibility (Oct 28)
- [x] Today’s jobs opens first with persistent jobs/route/calendar tabs; every month shows its year. Signed-in 411px phone navigation verified in EN/ES, no overflow/page errors, eight focused tests pass and build OK. Published site remains unchanged until publication is authorized; assigned-job completion remains separately unverified.

## Full system audit → autonomous operations (Oct 28)
- [x] Applied approved route timing: 5:45 PM Monday–Saturday, Monday route on Saturday; owner alerts 8 AM–9 PM separately. Central sender rechecks non-owner windows, outbox closure retains queued state. Existing schedule readback confirmed and affected functions deployed; 448 tests pass. No live test messages sent.
- [ ] Part A: evidence-backed PASS / FAIL / NOT BUILT inventory for hiring, website, Stripe, messaging, social, roadmap and entire Pro loop; fix verified failures before Part B.
  - Initial audit in docs/tidy-ops-part-a-audit.md; latest 448 tests pass. Fixed dynamic launch-date test tokens, false all-agents-running claim and approved route timing; authenticated owner + three phone ZIP links verified. Remaining: Spanish approvals (85 templates), four unconfirmed LinkedIn posts, full operational billing/Pro coverage and real-device GPS.
- [ ] Physical-device GPS acceptance: self-serve GPS test card now live on /pro/schedule (empty-schedule state) → pro-gps-test → pro_gps_tests; verified end-to-end with simulated location (within/outside 150 m and no-target all record correctly). Still requires Justin's real iPhone Safari/Android Chrome runs at the test address — simulated coordinates are not real-device proof.
- [ ] Part B, gated on Part A: thirteen autonomous agents reuse existing protected senders, gates and ledgers; /admin/agents controls, logged runs/exceptions, held-pay approval and combined 9 AM/9 PM digests.
- [ ] Isolated is_test execution of every agent with a retained run log and sample exception; no production charges, publishing or unapproved test messages.

## Pro closed loop (Oct 28)
- [x] Audited and listed existing Pro screens, assignments, notifications, visit actions, access and pay in docs/pro-closed-loop-audit.md.
- [x] Complete requested schedule/visit-card gaps: Today/week, bilingual scope/details, maps, rotation/team zones, timed access and approved 5:45 PM SMS+app reminder; retain existing home-screen support and check-in/pay flows.
- [ ] Operational authenticated assigned-Pro journey through payday: blocked by no Pro-role accounts or isolated assignment/payout test environment. Synthetic UI evidence is separate, not a live workflow claim.
  - Completed in this pass: Today/week summaries without street addresses, sizes/Lead badges, Google/Apple/Waze links, home notes/existing add-on request link, global language/nav/install controls, timed server access including vehicle privacy, required per-Pro service/exit/add-on checks, 150 m GPS exception evidence, individual team locations, 6 PM Miami SMS+app route producer including partners. New work/GPS enforcement is visit-gated off by default to preserve the published legacy flow until rollout.
  - Final verification: 37 focused tests, healthy preview, authenticated owner schedule and unassigned visit denial; synthetic EN/ES Estate team fixture on phone/computer confirms scope/maps/rotation/zones without overflow/errors. Reminder excludes both test flags/archived records and validates carrier acceptance. Evidence: /tmp/browser/pro-finish. No new relay/pay/weather rules added: these were broader audit ideas, not the visible requested scope. No publication, real SMS or payouts.

## Founding visual reference (Oct 28)
- [x] Matched exterior-photo opening, centered quote summary, image-led service switches, two-column photographic add-ons and gold continuation using recreated photography (not exact source photos). Preserved catalog prices, gates, bilingual names, real counts and motion. Phone/computer quote-to-reservation verified without submitting, no overflow or runtime errors; 77 pricing/add-on tests passed. Not published.

## Rebecca’s remaining application (Oct 28 UTC)
- [x] Rebecca Ramirez (phone ending 2616) saved 11 answers in v6’s shorter eight-step form, last saved Oct 27 10:33 AM Miami; incomplete employer/work history prevented moving beyond section 2. Rebecca Paz is a separate archived, submitted v5 record and was untouched.
- [x] Configured only Ramirez’s existing record for remaining-required-only presentation, retained all 36 validation/scoring questions and 11 saved answers; optional blank second job hidden without deleting data. Phone/computer verified, missing employer still blocks progression, 25 focused tests pass. No submission or candidate messages; document progression remains gated. Frontend is preview-only until publication is explicitly approved.

## Cleaning expansion (Oct 27) — build in order
- [ ] Part 1 by Thu Oct 29 8 AM Miami: square-foot/bath sizes, Estate prices, lookup-key catalog live/test, reservation persistence, website/founding/member/yearly parity, phone/desktop evidence and deleted test reservations.
  - Completed: five-band quotes, live/test additive catalog, reservation readback, phone/desktop quote checks; admin-created walkthrough slots, shared hosted/embedded verification gates, atomic size approval/decline page and admin copy-link control, verified quote hydration. Oct 27: live catalog check rebuilt for five bands (45/45 keys pass, $393 bundle and $1,396 Estate carts exact, no archived prices) and test-mode charge/refund/cancel proven on clean_2_biweekly ($348) and clean_estate_weekly ($1,396) with cleanup. Still open: yearly billing lifecycle, notification delivery and full bilingual cross-surface review; prepaid collection is blocked in both payment paths rather than billed monthly.
  - Oct 27 approval checks: 70 focused tests pass; signed-in test setup and public accept/decline reload verified on desktop/phone. Accepted $189 → $425 saved at v1; decline retained $189 and billing hold. Test reservation removed; no messages, charges or publication.
- [ ] Part 2 before Nov 16: Estate scheduling, checked teams/helper, lead/zones, capacity, Pro pay/statements, add-ons, Needs team digest.
  - Added protected verified-team records, owner team registration/selection, reservation staffing gate, team subscription/visit linkage, both-window overlap checks, team capacity, Lead inspection/zones, per-Pro GPS/shared photo access and private split pay statements. Corrected gift-pay preservation and atomic cleaning completion/payout; 9 AM digest lists Needs team homes. Still open: backup UI, assigned/together add-on completion, review/redo responsibility, route home counts and full real-flow evidence. No active eligible cleaning Pros currently exist, so an operational paired-team journey cannot yet be verified.
- [ ] Part 3 before Nov 16: exact EN/ES Member Guide, checkout acknowledgement, policy gates and linked messages. Guide supplied Oct 27; integrate verbatim.
  - Exact bilingual guide page and mirrored wording, required persisted checkout acknowledgement, dashboard/Billing links and full-guide welcome email added; guide parity passes. FAQ answers now use exact guide sections and public/support assistants prioritize the same guide with section links. Policy enforcement/messages remain open.
- [ ] Part 4 before Nov 16: cleaning verification, customer-confirmed increases, encrypted visit-day access, first-visit/exit/photo/claim workflows, rotating standard.
  - Added saved bilingual cleaning-standard checks, member-specific five-task rotation and server-required secure exit; paired Pro check-in/out evidence and shared team photo access. Owner-page permission warning corrected. Oct 27: entry codes/access notes now unreadable through the app's data access and removed from night-before Pro texts; Pros see them only on visit day. Encryption at rest, seal delivery, member photo consent/30-day deletion and claim lifecycle remain open.
- [ ] Part 5 before Nov 16: Stripe policy changes/credits/pauses/refunds, founding locks, isolated policy journeys and test-mode financial evidence.
  - Annual collection remains blocked. Corrected started-month refund math at anniversary times/month ends and kept pause state intact when undoing cancellation. Refund ledger, annual renewal/45-day notice, credit/skip/weather/lockout/payment journeys and Stripe test evidence remain open.
- [ ] Cross-surface bilingual update and complete changed-page/message/document/price inventory.
  - Latest Oct 27 verification: 90 focused tests pass and preview build OK. Full guide renders English/Spanish on desktop and 390px phone without overflow; signed-in Reservations walkthrough permission warning is gone, team options load and absent-team gate refuses conversion. No messages, charges or publication. Team completion/pay remains unverified end-to-end: no active eligible cleaning Pros; annual Stripe collection remains blocked until the financial lifecycle is complete.

## Oct 22 reminder check + 9 AM text reporting (Oct 25)
- [x] Check actual Oct 22 initial SMS recipients by send logs, reconcile duplicate candidates against submitted records: Alden, Daniela and Stanley submitted; Kerric received finish reminders Oct 23 and 24. No duplicate Monday reminders requested unless not already handled.
- [x] Added named candidate text outcomes through current digest cutoff (including morning sends), separate sent/queued/failed sections and recipient summary in 9 AM SMS; deployed dispatcher and live preview verified 22 historical sends + three Monday queues with names/time. Existing hourly owner schedule and 15-minute SMS release active; 16 tests passed, build OK. No duplicate Oct 22 reminders queued because already handled.

## Selected new invitations (Oct 25)
- [x] Added only Jenifer Whitney (Cleaning), Merice Copeland (Cleaning), Brandon Brown (Lawn), retaining supplied Indeed summaries separately from original résumés; no existing phone/name matches.
- [x] Three initial invitations queued for Mon Oct 26 8:15 AM ET (Sunday hold); link deadlines Tue Oct 27 8:15 AM ET, one unfinished reminder Tue 8 AM ET. No older candidates changed; no Indeed messages sent by the app.
- [ ] Actual carrier acceptance and delivery — invitations remain queued until Monday's send window.

## Candidate appointments and Indeed résumés (Oct 24 evening)
- [x] Booking and time changes now create urgent, night-enabled owner alerts transactionally from hiring_slots; removed competing frontend-function alert producer. Rollback SQL checks passed for booking/reschedule/dedup; labeled owner test SMS + email accepted within five seconds and test alert resolved. Carrier delivery remains unconfirmed.
- [x] Pipeline cards and candidate views show booked times in Miami time, all appointments and honest past-booking labels; original Indeed source text displays on pipeline/results/legacy records, future pasted imports retain originals. Signed-in real Daniela record and results verified; 27 tests passed, build OK.
- [ ] Populate missing historical full Indeed résumés — original résumés were not provided; existing imported summaries remain visible and distinctly labeled. Requires original Indeed text from Justin; no direct Indeed connection available.

## Indeed vs Tidy website + finish texts (Oct 24)
- [x] Gold INDEED / blue TIDY WEBSITE badge on every applicant; ✓ FINISHED / ✗ NOT finished link status; Waiting on me / Waiting on them moved to top of Command, grouped by source; texted-link list collapsed below. 20 rule tests pass; build OK; signed-in desktop verified.
- [x] Reopened 12 closed no-finish applicants and moved 7 open deadlines to Sun Oct 25 8 PM ET; sent 20 "you're so close" texts (Daniela in Spanish) at 8:49–8:50 AM ET, all accepted by carrier. Yurina skipped (no phone). Delivery receipts not yet confirmed.


## Daily new-applicant reminders (Oct 24, rule clarified by Justin Oct 25)
- [x] Rule confirmed live in DB: only applicants whose FIRST invite text went out the previous Eastern day get one finish reminder at 8 AM ET the next morning. Verified trigger (new_application_morning_reminder) and hiring_tick gate: fires only at 8 AM ET on the exact next-morning date — never 2+ days later, never older applicants, one reminder per person ever.
- [x] Oct 25 check: ZERO new applicants were invited on Oct 24 (only one blank nameless record), so no reminder texts go out today. All 20 Oct 24 texts were "you're so close" finish texts to older applicants sent at Justin's explicit request.
- [ ] Fresh application invitations wait for Justin's supplied candidate list; no automatic sourcing or Claude integration. Justin messages the same new names on Indeed himself.

## Candidate text organizer (Oct 23)
- [x] Added Hiring → Candidate texts: searchable candidate/message history, reply/reminder/failure/submitted/waiting filters, separate Indeed date/Tidy progress, deadline and existing reminder schedule, manual reply and reminder draft controls.
- [x] Deployed existing SMS sender with protected exact-body logging for hiring invites, pipeline notifications, hire-ready dispatch and personal candidate texts. Older missing wording is explicitly unavailable, never reconstructed. No messages sent and no new automatic reminder process.
- [x] 27 tests pass; signed-in real Daniela apology and reply (including archived duplicate phone history), Needs your reply filter, Spanish reminder draft without sending, Lesley send history, desktop/411px phone and zero overflow/page errors verified; build OK. Manual sending uses the existing verified candidate sender; no test text sent this turn.

## Candidate apology and new invitations (Oct 23)
- [x] Sent Daniela a personal Spanish apology with a verified direct rebooking link; active record can book without repeating unfinished questions. Corrected booking labels to Eastern Time; verified Friday 6–8 PM ET and no Saturday labels. Build OK.
- [x] Imported Lesley Knox, Julianne Hillers, Clayton Knowles, Aleksandar Ljustina, Jhon Correa and Evelyn Brown, preserving supplied details/concerns; no existing phone/name matches. All six application SMS invitations accepted Oct 23 11:53 AM ET; existing sprint 24-hour deadline retained. No email sent.
- [x] Verified seven send-log records; carrier delivery receipts not yet received. Recorded Justin's confirmation that he called Andy as a timeline note, without inventing call time or interview results.
- [ ] Existing urgent booking-alert code is present; real rebooking-to-owner delivery remains unverified until a candidate books. No appointment created on Daniela's behalf.

## Exact application designs and v6 (Oct 22)
- [x] Rebuilt owner results with navy navigation, light panels, progress ring, score bars, answer tabs and sidebar; applicant screens use the eight-step white/gold reference and navy confirmation. Actual answers and explicit Indeed/text-link statuses retained; reference content is not fabricated as candidate data.
- [x] Versioned question sets preserve drafts; eight bilingual steps and server-side scoring/flags/talking points, 24-hour admin-only close-out and post-phone work reference validation implemented; invite/proof gates retained.
- [x] Three phone applications completed (automated entry: cleaning EN 20 seconds, lawn EN 19 seconds, cleaning ES 22 seconds); each score 93/100/100, one flag and five talking points, owner readback 36 answers, zero phone overflow, no page errors, 39 tests and build OK. Human completion time is not measured.
- [x] Three designated temporary test candidates removed (0 remain); publication requested for jointidy.co.

## Applicant results clarity (Oct 22)
- [x] Replace score-first Fit Report with complete grouped questions and saved answers, meaningful choice labels, explicit unanswered items and submission status; retain older saved answers separately from current application count.
- [x] Verified Orestes's real saved answers in signed-in desktop/phone results, all/answered/unanswered filters and zero phone overflow; 18 focused tests pass, build OK. No messages sent or publication.

## Five hire-ready invites (Oct 22)
- [x] Phone/email duplicates checked; only the five supplied records created, Susan and other records untouched.
- [x] Email + four SMS invites scheduled for 8 AM ET Oct 22; language/role links, 24-hour finish deadline, zero-answer 20-hour nudge held until 8 AM, 48-hour no-submission archive; uses existing 15-minute hiring job.
- [x] Real signed-in Daniela record and logged-out Spanish link verified; early dispatch returns skipped/200 and sends nothing; 33 tests pass, build OK. Failure alerts are digest-tier and jobs do not auto-retry claimed sends.
- [ ] Delivery results after 8 AM ET — future scheduled send, not yet sent; carrier/email results cannot be confirmed early.
- [x] Publication of updated submission/30-minute booking labels requested with the v6 release.

## Latest LinkedIn posting failure (Oct 21)
- [x] Diagnosed photo attempt: Zap returned HTTP 200 (run 01a15bf1-5b04-799f-e3a4-06f6b6efba3a), but no photo receipt arrived; public 1200×1200 JPEG matches its locked hash, callback is reachable and rejects unauthorized writes, text receipt is confirmed.
- [ ] Repair photo Zap outcome and enable the calendar only after both live checks confirm — blocked on Zap run's LinkedIn/photo-step error or genuine receipt; no Zap management access is connected, and accepted photo must not be resent blindly.

## Mobile admin tabs (Oct 21)
- [x] Fix the covering canvas, wrap mobile tabs and long SMS links; phone inbox switches between list and thread with a back control.
- [x] Signed-in 411px phone: SMS menu tap, Today/Yesterday/Last 7 days, actual message/read/reply box and calendar weekday scrolling verified; light/dark and 1280px desktop visible, build OK. No messages sent, schedules changed or publication.

## Report truth and Workday sources (Oct 21)
- [x] Reset analytics baseline without deleting reservations, applications, payments or historical records; website visits no longer labeled QR scans.
- [x] Remove May launch loss/forecast; November conversion/first visits drive prelaunch zeros and estimated-profit labeling; refreshed all KPI and capacity reports.
- [x] Workday shows recruitment source and verified Tidy submission time; excludes archived/test/blank records; corrected historical import events and future capture trigger.
- [x] Signed-in report and owner preview verified: no old loss, no test-member capacity warning, two real submitted candidates; 23 reporting/capacity tests pass, build OK. Launch-parity test exposes pre-existing date literals in lifecycle simulator/tick, outside this change.

## LinkedIn Zap contract and live checks (Oct 21 UTC)
- [x] Exact Zap fields, token-authenticated atomic callback, URN resend protection, bounded ten-minute watchdog; 28 tests pass.
- [x] Sent photo and text once: both Zap HTTP 200; text confirmed at https://www.linkedin.com/feed/update/urn:li:share:7518474104555945984; photo timed out and urgent alert written. Verified signed-in admin and public JPEG.
- [ ] Enable full calendar — blocked by missing photo callback; publishing remains OFF, no retries because the accepted photo may already exist on LinkedIn.

## LinkedIn-only photo edits (Oct 20)
- [x] Applied 32 original-photo/overlay cards; all JPEGs 1200×1200 with locked hashes; other 88 originals, all banners and other platforms unchanged.
- [x] Deleted old Dec 4 12:30 PM row and created replacement; 32 photo credits visible in admin.
- [x] Authenticated 14-day preview and Dec 4 verified; 26 tests passed. LinkedIn connected but still held after HTTP 404; no confirmed live URL, no posts sent.

## LinkedIn 60-day calendar (Oct 20)
- [x] Imported 120 exact CSV rows; 37 unchanged banners, 23 1200×1200 JPEGs, 60 text-only posts; all 60 image downloads verified.
- [x] Separate 27 Meta extras, replacing three repeated images; 84 unique images, one publisher, delivery-response recording; 23 tests passed.
- [x] Authenticated 14-day LinkedIn preview: 42 cards with captions and images, plus HTTP receipts and hold banner.
- [ ] Enable future LinkedIn slots — requires photo callback confirmation; text succeeded Oct 21 UTC, photo accepted HTTP 200 but timed out.
- [x] First confirmed live company-page URL: https://www.linkedin.com/feed/update/urn:li:share:7518474104555945984 (text). Previous attempts remain untouched.

## Growth roadmap (Oct 20)
- [x] /admin/roadmap: 6 initiatives, switches (all OFF), gates, checklists, build prompts, 24-month timeline; Launch now / Pause.
- [x] Hourly roadmap check: 8 AM launch-day switch, kickoff text, URGENT overdue alerts; 9 AM digest kickoff + "Coming up" + milestones. Test kickoff text and digest sent.
- [x] Visit-count answer recorded (biweekly 26 delivered / 24 billed; weekly 52 / 48).
- [x] Prepaid Year pricing + refund math rules (tested: $189 → $2,041.20; cancel at 3 → refund $1,474.20; 45-day notice).
- [ ] Prepaid Year build: annual Stripe prices (live+test), hidden Monthly/Yearly toggle, prepaid flag, 45-day renewal email, Terms/FAQ EN+ES, Stripe test purchase+cancel — next.
- [ ] Bundle Push build (hidden) — after Prepaid Year; seasonal drafts need approval.
- [ ] Pressure Washing build (hidden) — Stripe tiers + booking; drafts need approval.

## Owner Daily Signal and alert cleanup (Oct 20)
- [x] Rebuilt owner email as navy Daily Signal matching reference exactly (sharp photos, colored panels); test digest sent.
- [x] Separate owner Daily Signal layout with reference photos, white surfaces, live numbers and compact gold actions; desktop/phone rendering has no overflow or broken images.
- [x] Clear 46 verified recovered/test/duplicate alerts; resolved rows stay out of Alerts and deduplicated digests. Genuine failures retained; zero open watchdog/test-document alerts.
- [x] Deploy owner renderer and sender dependencies; 35 tests passed; authenticated live preview and one refreshed email accepted.
- [ ] Actual Outlook dark-mode appearance — Justin must check the freshly sent email; app chrome is outside sender control.

## Evening notifications repair (Oct 20)
- [x] Restore watchdog refresh, deduplicate failures, and clear recovered alerts without deleting history.
- [x] Include real completed applications in digests; exclude test notifications.
- [x] Verify live watchdog and digest preview; 15 regression tests passed. Remaining genuine failures retained.

## Social calendar + service booking (Oct 19) — do not publish
- [x] Deliver before-change publisher/history report and both full row inventories; external Zapier/Planner history unavailable.
- [x] Single app publishing path, image-byte hashes, per-platform immutable confirmations, strict slots and 90-day repeat blocks; confirmed history imported. Nextdoor/LinkedIn held without direct connections.
- [x] Exact 14-day preview with image replacement and rescheduling; browser dry-run published three isolated snapshots and blocked duplicate fourth. PNG Instagram cards remain visibly blocked until JPEG replacements.
- [x] All-service selection enabled; nine service/ZIP quotes and three admin-authorized test reservations verified through UI, test reservations deleted (0 remain).
- [ ] External social history and disable social Zaps / clear Meta Planner — requires Justin's connected accounts or exports.
- [x] LINKEDIN_ZAP_WEBHOOK_URL set; real Oct 20 attempts and responses recorded. Current Zap repair blocker is tracked above.
- [ ] Social post #2 (Oct 16, "What a founding home gets") is missed — Justin reschedules explicitly on /admin/social.

## Lifecycle event triggers + simulator (Oct 18) — shadow only, unpublished
- [x] Lead/reservation/invoice/visit/rating/move/add-on/referral table events and checkout expiry hooks; daily planner reuses the existing tick; all 50 rules remain shadow.
- [x] Admin-only simulator, isolated is_test clones, 24-step journey and message timeline; browser verified 61 messages, 0 simulated orphans, replay protection PASS.
- [x] All 50 registered events queued in database audit; 15 targeted tests passed; preview build OK.
- [ ] Live SMS delivery and inbound signature checks — blocked by inactive Twilio account; no messages sent during tests.
- [ ] Full end-to-end producer verification (real Stripe events, completed Pro visits, automatic referral credit) — provider/test-job flows not exercised; simulator checks dispatch, not external producers.
- [ ] Reconcile legacy senders and rare change-reason mappings before cutting over; existing Zaps/senders remain unchanged in shadow.

## Email phone appearance and intent artwork (Oct 18)
- [x] White raster-backed surfaces and website-gold buttons; no grey surfaces. Phone-sized dark browser and stripped-style preview verified.
- [x] Reviewed all 13 existing banners; corrected team/support/equipment/billing/review/lawn/account intent routing and upgraded all 36 registered hosted templates without changing copy or merge fields.
- [x] Sender/artwork tests passed; 53 affected senders deployed; live hosted audit repeated with zero changes/failures.
- [ ] Actual Outlook Android dark-mode confirmation — needs a fresh email screenshot from Justin; browser checks cannot guarantee all email apps.

## Hiring system v5 (Oct 17) — CORE BUILT, do not publish
Replaces v3/v4 hiring prompts and the 13 Oct stage order. Keeps: proof page, spend lock, override audit, probation, hiring documents panel.
- [x] Stages 0–10 server-enforced (0169); legacy mapped (screened→phone_screened, ins_quote→background/agreement); archived/is_test untouched
- [x] /apply rebuild: 12 sections, EN/ES, autosave + resume token, unset sliders, knockouts archive "knockout_apply", question_bank + application_answers
- [x] Fit Report /admin/hiring/fit/:id — gauges, F1–F10, split talking points, live (0173 fix)
- [x] Scorecards /admin/hiring/phone|ref|interview/:id with PASS rules (interview needs Intent ≥ 60)
- [x] Slots /admin/hiring/slots + candidate self-book /pro/book/:token; one reschedule per kind
- [x] candidate_faq seeded (pay-timing row flagged needs_justin)
- [x] 15-min hiring_tick scheduler (0171): nudges, auto-archive with reason, slot reminders, weekly check-ins + URGENT
- [x] Messages: nudge/book_phone/slot_reminder/weekly_checkin/close_out EN+ES in pipeline-notify
- [x] Dashboard /admin/hiring: seats, funnel, Intent-sorted table, ghost report
- [ ] YES-revival of archived candidates (inbound SMS handling) — not built
- [ ] Today list + banner on dashboard — partial
- [ ] Full 13 DONE-WHEN verification with is_test candidates — not run
- [ ] In-person location setting UI (app_settings.hiring_inperson_location) — DB ready, no UI

## Confirmed Car Care pay (Oct 11)
- [x] Aligned scheduler and future Car Care jobs with wash 16/20/26 and full detail 78/88/115; verified all 18 size/cadence/kind combinations. Only canceled Car Care jobs existed; historical pay retained.
- [x] Audited 125 live and 51 test Stripe prices: fixed four wash monthly totals per mode, removed ten unmappable archived pay fields live; repeat audits found no changes. Corrected Car Care rows in hosted templates 61/62 preserving Partner uplift; app/orientation/Indeed stored copy already correct. 56 tests passed; not published. External already-posted Indeed ads were not accessible.

## QR page phone recoloring
- [x] Protect the founding page against browser automatic darkening; verified white quote surfaces and ZIP/service selection in light/dark modes with forced-dark Chromium enabled; no horizontal overflow. Not published; the specific phone browser remains unverified.

## Orientation language review (Oct 10)
- [ ] Review all English and Latin American Spanish slide copy, comparison directions and controls without changing business rules.
- [ ] Verify the signed-in preview and regenerated PDF for readable, correctly rendered bilingual text.

## Exact orientation reference corrections (Oct 10)
- [x] Add reference angular backgrounds, insurance card/document composition and two photo-led designs while retaining approved bilingual content; visual reproduction is not pixel-identical to the supplied montage.
- [x] Correct short or flattened photographs in viewer and PDF; verify 41 signed-in slides, download and inspect all 41 PDF pages.

## Phone screenshots and orientation reference (Oct 9)
- [x] Repair founding QR page phone readability, service cards and quote spacing in EN/ES.
- [x] Add reference-style role tiles, circular steps, service kits and photo-led endings; retain the existing bilingual content and gates rather than substitute reference slogans.
- [x] Verify phone/desktop rendering and regenerate the signed-in downloadable PDF; all 41 PDF pages inspected.

## Service landing pages (requested 2026-10-04)
- [x] Rebuild the three service heroes and the Refer/Bundle hero experiences to match the approved visual references without changing pricing or flows.
- [x] Category headlines with “&”, Shine Complete as car subtitle, and reservation buttons/date line across cleaning, lawn, and car pages.
- [x] Shared lighter service-photo scrim with measured readable headlines; solid navy bundle hero.
- [x] Set the canonical first-visit date to November 16 in both mirrors; check phone/desktop and parity tests.
- [x] Replace each service page with its matching worker photo in dedicated phone and desktop crops.
- [x] Place the two-home exterior on Refer and the house-with-car exterior on Bundle, using their dedicated phone and desktop crops.

## Homepage cadence pricing (requested 2026-10-04)
- [x] Show catalog monthly totals for all three cleaning and lawn cadences with visible visit counts; keep Shine Complete fixed.
- [x] Place the bilingual cadence answer first in FAQ and in the chatbot's winning knowledge entry.
- [x] Verify all three table states, quote/checkout parity and screenshots.

## Pro onboarding (one email, three links)
- [x] 30-day tokens for insurance + intake links, admin regeneration, intake expiry guard
- [x] /coi token upload endpoint writing to /admin/insurance + /admin/coi
- [ ] /coi/:token page (bilingual, requirement + $50/mo reimbursement copy)
- [ ] Welcome email (Brevo template 64) rewritten, sent on stage → offer
- [ ] Daily 9:15 AM ET reminder (day 2, day 5, then admin alert)
- [ ] Admin status chips + resend / copy link
- [ ] End-to-end test with a throwaway Pro, then delete it

## Blocked on Justin
- [ ] Checkr API key / package slug / webhook secret — approval still pending on Checkr's side.
      Until then the welcome email says the background check is coming and Justin sends the
      Checkr invitation manually; no dead button is shown.

## Pro onboarding — status 2026-09-22
- Done: token pages (/coi/:token, /intake/:token), onboarding email (Brevo 64), reminders job scheduled 9:15 AM ET, admin status chips with resend/copy-link/new-links, end-to-end test passed and test record deleted.
- Blocked: Checkr secrets (API key, package slug, webhook secret) — background check invite is sent manually until then.
- Open question: street address for the CAN-SPAM footer.

## Admin operations rebuild — requested 2026-09-22
- [x] Repair the Brevo credential path and link the verified Brevo connection
- [x] Consolidate transactional Brevo sends, replace admin recipient with hello@jointidy.co, preserve detailed send logs, and verify a two-email application send
- [x] Stop repeated Google Sheets 403 alerts by disabling the master sync with a quiet logged skip; Zapier remains untouched
- [x] Repair and verify the daily insurance expiry job
- [x] Add Workday activity feed, counters, filters, direct actions, and new-applicant alert/digest coverage
- [x] Replace the flat admin rail with six persisted groups and a mobile drawer
- [x] Fix the admin shell so content starts at the viewport top beside a fixed rail
- [x] Apply one tokenized Tidy design language across the five priority admin pages in light and dark modes
- [x] Run browser acceptance checks, capture requested screenshots and measurements, then delete test records

## Pro kit standard (new, 2026-09)
- Cleaning/car: 2 navy vests + photo ID badge. Lawn: 2 hi-vis vests + badge. Vests optional over own clothing; S–3XL; legacy apparel records retained.
- Magnets optional on all three services, $15/month advertising credit with the Friday deposit, signed vehicle advertising agreement first, household magnet test before ordering.
- Intake submission now auto-builds the vendor order, emails the owner and the Pro (badge photo link). No manual send step.
- Open: legal review of the vehicle advertising agreement + ICA before the 10th signed Pro (tracked in /admin/documents).

## Email design standardization (requested 2026-09-23)
- [x] Inventory every customer, Pro, applicant, owner/admin, alert, digest, and account email
- [x] Create one reusable Tidy email shell matching the customer design language
- [x] Move every inline email onto the shared shell without changing its business copy or trigger
- [x] Read and update every registered live Brevo template, preserving IDs and merge fields
- [ ] Brand account/auth emails with the same logo, banner, typography, and footer — blocked until a sending domain is configured
- [x] Add regression coverage so new unbranded email HTML cannot be introduced
- [x] Send representative tests and verify rendering on desktop and mobile — 16/16 generated tests delivered; all 36 live templates pass the markup audit

- [x] Light-mode-only email design with a relevant hero icon focal point in every email (36/36 live templates re-branded, 16/16 test emails sent)
- [x] Replace the favicon “T” with the official full TIDY wordmark and add fail-closed branding preflight to every hosted-template send

## Growth + quality pass (requested 2026-10-03)
- [ ] 48-hour guarantee copy: quote screen, checkout, hero trust line (+ remove Cancel Anytime chip), home section, welcome email, post-visit text/email; replace "First visit perfect" everywhere
- [ ] Redo system: member button (visit record + email), admin Redo task in Workday with 48h clock, free redo visit, Pro paid 50%, >2 redos/60d alert, redo-rate KPI
- [ ] Pro Partner = 50 visits · 4.8 avg · 60 days (replaces $1M insurance rule); progress strip; auto-apply + notify; weekly pay summary count
- [ ] Same-day praise forward to Pro by text (5★ or positive comment), logged; negative → admin only
- [ ] Review ask after visit 2 (+ once after visit 5); referral ask evening after visit 3; never same week
- [ ] Test member redo flow, screenshots (quote, checkout, hero), test Pro past 50 visits
- Texts queue until Twilio billing is fixed (user choice)

## Door-hanger claims audit (requested 2026-10-03)
- [ ] Change Terms service-issue notice from 24 to 48 hours and log it as wording already changed for legal review
- [ ] Verify completion requires before/after photos and expose the real photos on each member visit record
- [ ] Verify initial multi-service checkout and add-service billing produce one subscription, one monthly charge and one invoice; repair any split path
- [ ] Replace every cross-service “one Pro” claim in site, account, email sources and chatbot knowledge with service-specific consistency wording
- [ ] Add regression coverage and verify the member photo record and billing invariants

## /founding door-hanger page (requested 2026-10-05)
- [x] Keep the language toggle white in every state and verify complete Spanish text across the founding page and quote steps; retain real Google reviews verbatim.
- [x] Apply the 10-item founding conversion pass and replace the hero with the supplied mobile/desktop curtain-and-birds video pair
- [x] /founding page: price-first quote, live counter, reservation, confirmation, EN/ES, SEO/OG
- [x] Per-page on/off switches with dead-link and /founding-off guards
- [x] Scan/step/tap-to-call logging; Command reservations panel first
- [x] Write-first reservations, honeypot, duplicate update, founding flag past 25 (no waitlist)
- [x] Prices read from Stripe by lookup_key with cached fallback
- [x] Correct supplied How It Works screens, persist the selected-ZIP live counter, remove mobile clipping, and add restrained page motion
- [ ] Switch on the five extra add-on prices in Stripe (needs your go-ahead: changes live Stripe)

## Pro orientation (Oct 9)
- [x] Final spacing pass: separate Spanish subtitles and paragraphs; browser checked all 41 slides without clipping, visually reviewed all PDF pages and regenerated v6.
- [x] Replace slide four’s circles with larger raster artwork; delay entrances until photos load and add one visible ongoing slide accent.
- [x] Replace low-resolution crops with reconstructed 3840px masters; verify 49 unique deck photographs and high-resolution hub imagery.
- [x] Ensure every slide visibly animates when entered or scrolled into view, with replay and reduced-motion support; browser verified 41/41.
- [x] Add bilingual accepted-result and rework directions to all 15 comparisons; regenerate and inspect the 41-page v4 PDF.
- [x] Align the entire deck to supplied reference cadence, include all 44 contact-sheet images once and photographic welcome, preserve designed badge.
- [x] Build visibly distinct tile, timeline, quote, scenario and comparison compositions with staged motion; verify signed-in viewer, PDF download and all 41 rendered pages.
- [x] Rotate bright semantic slide palettes and layouts; keep the current font and signed-in gates.
- [x] Add orientation-only motion, swipe/click navigation and comparison controls with reduced-motion support.
- [x] Add diverse casting and a complete branded kit visual; regenerate and visually review every PDF page.
- [x] Add signed-in browser deck preview, PDF open/download, and prominent admin/Pro links.
- [x] Restyle orientation with heavier Tidy typography and image-led layouts; verify access, gating and progress.
- [x] /pro/orientation hub + 4 sections, stage-gated, bilingual, "I've read this" progress
- [x] 36 orientation images in public/orientation/
- [x] Admin: orientation progress on pipeline record; deck download on /admin/orientations + record
- [x] 12-point verification

## Lawn follow-ups (Oct 9)
- [x] Remove old $30 lawn surcharge everywhere
- [x] Flat Pro pay across cadences (lawn 18/26/40, cleaning 56/76/112) in code, DB and Stripe metadata
- [x] Adding lawn from an account waits for aerial verification (no visits until verified)
- [x] Stripe price swap for paid members after a size correction (confirm on increase)

## Scheduling system v3 (Oct 10)
- [x] Service days (admin grid + seed), Pro claims (5 states, catch-up day, 14-day drop rule), customer day picker, capacity, call-offs/holidays/weather moves, day loss, pivot ladder, waitlist, notifications, 20-point verification

- [x] Master prompt Part C — launch dates in launch_config, car care 30 Nov, server gates.
- [x] Part D screens: service scope admin, size review, evidence pack, Pro job card, terms
- [x] Part E — alert tiers, urgent on insert, 9 AM / 9 PM digests, /admin/alerts tiers
- [x] Part F — one post one row, duplicate + double-publish guards, archive, rebuild to 31 Dec, /admin/social
- [ ] Part G — launch scheduling (next).

## Launch date change (Oct 13)
- [x] Cleaning/lawn 23 Nov, conversion 16 Nov, ready-by 20 Nov, late week 30 Nov; car dates empty
- [x] Car care opens on demand: threshold alert, digest line, proposal + Approve, server gates, customer/Pro copy
- [x] Thanksgiving Thursday first visit line; waitlist hold counted from conversion
- [ ] Car line added to an existing bill when car opens is an admin step (alert lists it), not automatic

## Social calendar (Oct 13)
- [ ] Load 39 posts (34 FB+IG, 5 Nextdoor), images/cards, IG "Link in bio", checks S-1..S-7 — not started; re-plan around 23 Nov + no car date needed

## Hiring v5 — 4 gaps (DONE, unpublished)
- [x] Inbound SMS keyword handler (C/CONFIRM, R, 1, 2, YES, STOP/START, unread→digest, unknown→unmatched list)
- [x] SMS dry-run toggle + Outbox page + Simulate reply box
- [x] Today list on hiring dashboard
- [x] Meeting location editor + booking block when empty
- [x] Scheduler timing: 15-min 8AM–9PM ET, hourly overnight
- [x] 13 v5 checks run in dry-run — all pass
- [x] Twilio reactivated 19 Oct: dry-run OFF, readiness probe all-pass (10DLC VERIFIED), real test text accepted (SM3b8f0ecb…), 13 Indeed invites sent live
- [x] Invite page /admin/hiring/invite (hiring-invite fn): paste rows → create/resend/reopen-by-phone, tokenized /apply link, EN/ES, sprint-aware deadline
- [x] Sprint mode: hiring_sprint_set RPC + dashboard toggle; 48h→24h deadlines, 12h nudge, auto-off Thu 29 Oct 11:59 PM ET
- [x] Andrew booked Thu 22 Oct 12:00 PM ET phone (staff Justin), note "Call agreed by text. Application due before the call."
- [x] Slots: Sat 24 Oct phone+in-person and future Saturday in-person deleted; seed now phone Mon–Fri only + in-person Wed 28/Thu 29 Oct
- [x] Candidate texts de-Saturday'd (book_phone, ProBook, inCallWindow); FAQ uses live launch placeholders
- [ ] Rebecca was NOT already on file — created fresh (no resend needed); confirm her Indeed phone matches

## Lifecycle messaging (replaces Zapier) — in progress, shadow mode ON
- [x] Engine: contacts, lifecycle_sequences, lifecycle_templates, message_queue; quiet hours; stage-change stop rule; orphans RPC
- [x] lifecycle-tick sender (15-min cron): consent gates, 1 marketing/day cap, 3x retry, SMS→email fallback, shadow/live stages
- [x] lifecycle-event stage-transition endpoint; STOP/START/HELP on inbound texts
- [x] /admin/messages page: stages, copy EN/ES review, toggles, counts, orphans, test mode
- [x] Seeded: PRICE_SEEN, RES_STARTED, POPUP, RESERVED, CONVERTING, CHECKOUT_ABANDONED, OUT_OF_AREA, FOUNDING_FULL, CUSTOM_QUOTE
- [ ] Capture wiring: text-me-my-price, reservation field-save, popup stage, src tags, retargeting audience
- [ ] Section 3 stages: WELCOME, EVERY VISIT, CHANGES BY TIDY, PAYMENT FAILED, REVIEW, REFERRAL, CROSS-SELL, BUNDLE GIFT, MONTHLY EMAIL, CARD EXPIRING, PAUSE, CANCEL REQUEST
- [ ] Section 4: CANCELLED, COLD
- [ ] lifecycle-unsubscribe endpoint; orphan check in 9 AM digest
- [ ] Zapier cutover map + shadow comparison report (needs Zap names from Justin)
- [ ] Run the 10 DONE-WHEN checks with is_test contacts

## Zapier → app cutover (Oct 18) — shadow mode, nothing live
- [x] zap_cutover checklist table: all 44 Zaps seeded with state + app replacement; 357856538 blocked pending Justin's name check
- [x] New stages/templates: COLD, WELCOME, EVERY_VISIT, REVIEW, REFERRAL, PAYMENT_FAILED/RECOVERED, CARD_EXPIRING, CANCEL_REQUEST, PAUSE, CANCELLED, RETENTION_3M/6M, SKIP_PATTERN, OVERFLOW, MONTHLY_RECEIPT, CONVERTING objections 48h
- [x] /admin/messages: cutover checklist (status per Zap, live-since date), 7-day shadow report, "Zap replaced" tags on stages
- [ ] Event wiring: visit/payment/skip/retention triggers must call lifecycle-event (EVERY_VISIT steps are single event sends, not stage-entry blasts)
- [ ] Spanish drafts need review (es_reviewed=false on all new templates)
- [ ] SMS rows wait for Twilio reactivation; Brevo Zaps stay ON until one real signup proves app sender
- [ ] Cut each Zap off one at a time after 7-day shadow comparison

## Oct 22 requests
- [x] Hire-ready invites sent (fixed blocked sender)
- [x] Customer login screen → night-photo reference design
- [x] Customer "Book a Service" selection screen
- [x] Customer day & time picker restyled
- [ ] Applicant screens re-check against collage
- [x] Speed: founding page photos 9MB → 0.8MB; new photos compressed

## Oct 23: LinkedIn publishing unblock
- [x] /admin/social manual confirm: owner pastes the LinkedIn post link per unconfirmed post (linkedin_manual_confirm, admin-only, URN-validated); "Never posted — reschedule" releases a held post for a new time (linkedin_manual_release deletes the rejected attempt and notes it)
- [x] "Turn LinkedIn publishing on" button wired to linkedin_enable (requires photo + text test posts confirmed)
- [x] Tests: src/test/linkedin-manual-confirm.test.ts (5 passed); typecheck clean; UI verified signed-in as Justin
- [ ] Justin: check the Tidy LinkedIn company page — did the Oct 20 banner, Oct 20 text and Oct 21 "Founding Homes" posts go live? Confirm live ones on /admin/social, release the rest
- [ ] Justin: fix the Zapier photo step to POST the receipt callback (post_id, linkedin_urn, linkedin_url) to the callback_url it receives — same step the text path already has

## LinkedIn restart (Oct 25)
- [x] Founding Homes photo marked owner-verified live; Oct 20 banner + text released (never posted); calendar turned on — 138 posts queued, next 9:30 AM ET Oct 25
- [x] Fixed release button failing on delivery-token link
- [ ] Optional (Justin): Zap photo step should POST the receipt callback so photo posts self-confirm

## New invites + reminders (Oct 26)
- Sent apply invites to Aida Sosa (es), Winnie Galeano (es), Tynia Strong (en) — all cleaning, from Indeed; 24h sprint deadlines, auto-reminder Tue 8 AM ET.
- Jenifer/Merice/Brandon invites went out 8:15 AM ET (released from Sunday hold); auto-reminder Tue 8 AM ET.
- Sunday-held texts all released and sent this morning (3 invites + 2 support replies); nothing still queued.
- Oct 24 cohort (20) auto-archived as no_apply after Sunday 8 PM ET deadline passed; links expired, no further reminders without Justin's say-so.
- Verified /apply is fully bilingual: auto-detects browser language + stored preferred_language, Español/English toggle on every step.

## Pro dispatch + owner tracker (Oct 28)
- [x] Pro side: "Today" tab is the default daily jobs list; each visit card now has a full-width "Go now" button opening Google Maps directions (Apple/Waze kept as alternates). While a visit is on the way or in progress, the phone pings its location every 3 minutes (pro-location-ping → pro_location_pings; server refuses unassigned/inactive visits).
- [x] Owner side: /admin/pro-tracker (Today menu) shows per visit: Pro → customer, window, late flag (15 min past start, not checked in), on-the-way time, arrival time + GPS distance at check-in, live time on site, finish time + total duration, and latest live ping distance/age. Auto-refreshes every 60 s. Verified: build OK, RPC returns rows as admin, page renders signed in. Live pings verified only with simulated location — real-device evidence pending Justin's phone tests.

## Waiting screen photo + Susan Zoom (Oct 29)
- [x] Waiting-screen photo swapped to a Pinecrest backyard (no skyline/water view): src/assets/coming-soon-pinecrest.jpg
- [x] Waiting-screen photo re-shot as the same house from the FRONT with driveway + parked SUV: src/assets/coming-soon-frontyard.jpg
- [x] Gentle breeze added: top canopy layer masked and swayed (7.5 s loop), house/car static, off under reduced motion
- [x] Told Susan Zoom works and the link is coming (Twilio SMd1516cedff9266163ee26acf0e4e579a, sent)
- [x] Forward Justin's Zoom link to Susan when he pastes it (Twilio SM... sent, logged on her record)

## Rebecca Zoom invite (Oct 29)
- [x] Sent Rebecca Ramirez the approved Zoom link for 3:30 PM today (Oct 29); candidate-text returned ok:true, queued:false, SID SM42659699f2cf97d065056cf6e9903dda; saved on her candidate timeline.

- [x] Pro orientation content update (Oct 29) — copy only, 10 slides added
- [x] Susan Zoom link for 3:30 PM Oct 30 sent
- [x] Canon sync: living /admin/documents pages (EN/ES, print-to-PDF), static docs archived, new chatbot knowledge row, drift test (canon-docs.test.ts), morning "Documents updated" line, memory notes corrected.
- [ ] Spanish 2026-10-29b agreement (needs approved Spanish text).
- [ ] Living-doc PDF is the browser's Save-as-PDF, not a generated file.

## Jobber schedule of record + Connecteam (Nov 5)
- [x] Member → Jobber recurring jobs; website engine stops; visits → Connecteam shifts; Visit Report loop; payout lines; ZZ Sync Test passed; webhooks registered
- [x] Pro app retired to Connecteam (signing link kept for Susan); /admin/pro-pay, pay rules tested, Friday statements
- [x] Jobber gaps: customer reads from Jobber mirror, several Pros per service, simulated Visit Report passed, car-wash 1/2-wash mapping verified

## Jobber four-item completion verification (Nov 5, 18:55 UTC)
- [x] Verify customer feed/reminders/skip/photo/capacity ownership guards; atomic multi-Pro overlap assignment deployed and 19 tests pass.
- [ ] Full-year car-wash generated visit count: Jobber token now rejected; requires Justin's Reconnect Jobber → Allow access. Both catalog mappings and saved monthly recurrence verified; all temporary clients/jobs/shifts/pay cleaned up. Owner-only report passed.
- [ ] Publish checked changes and report test IDs and remaining blockers.
- Verified owner-only report: Jobber job 162293908 / visit 2390627359, Connecteam shift cc7d5416-f375-43fa-87ae-b53c983be811, $76 pay; client archived, job closed, shift/pay removed. Wash catalog and saved monthly recurrence pass; full-year generated visit count awaits Jobber reconnect after refresh token rejected during testing. No real-Pro messages.

## Connecteam paperwork retirement (Nov 5, 19:07 UTC)
- [x] Position on protected hire/create; Susan/Jenifer cleaning Position saved and read back.
- [x] 15-minute document status/COI expiration sync, paperwork/pay gate, expired insurance assignment guard; live sync reads both Pros as waiting.
- [x] Retired vendor sending/webhook/config/secrets and per-signature alerts; Susan document loads unsigned; historical signed records retained.
- [x] Paperwork line previewed in both owner digests; 33 tests pass; live deployment complete.
- [x] Publishing requested for paperwork page updates.

## Connecteam paperwork email (Nov 5, 19:23 UTC)
- [x] Branded bilingual document email with exact links; one owner-only test accepted by sender and recorded sent; phone preview uses a placeholder, real sends use Connecteam mobile number.
- [x] Durable hire-triggered send, 48-hour/5-day remaining reminders, completion email; Susan/Jenifer held and verified unsent. Checkr hidden by default, requires checkr_live plus per-Pro invite link when enabled.
- [ ] Live smart-group membership readback: implemented via smartGroupsIds and digest missing assignments; Connecteam calls repeatedly timed out during verification. Existing 15-minute reconciliation retries.
- [x] 28 focused tests passed; desktop/mobile email rendering and real logo verified; build OK; backend deployed and publishing requested.

## Connecteam Hired trigger (Nov 5, 19:40 UTC)
- [ ] Hiring stage polling and Hired onboarding: blocked by absence of documented Connecteam Hiring applicant/stage endpoints; workforce-user API is not a substitute.
- [ ] QuickBooks vendor creation: blocked by missing QuickBooks connection; existing integration is CSV export only.
- [ ] Automatic Checkr: existing sender refuses pipeline applicants; do not enable spending until supported hire authority and Checkr-live setup are available.
- [x] Approved paperwork appends newly eligible Pros after existing service priority; test Pros excluded, existing Susan/Jenifer entries untouched.
- [ ] Rejected 24-hour email, new/hired digest counts and fake Hiring applicant end-to-end test: blocked by Hiring API access/documentation. No fake user substituted for a Hiring applicant.
- [x] Approved test Pro 9900000001 produced zero assignment rows; test profile removed. Approval change live; publishing requested.

## Member details → Jobber and Connecteam (Nov 5, 19:42 UTC)
- [x] Labeled cleaning/home, car, lawn and preferred-Pro notes; service-only encrypted gate reader, assigned shift only; 12 tests pass.
- [x] Save triggers deployed for profile/home/car/plan, existing property edits and upcoming-shift refresh implemented.
- [x] Signed-in Home/Plan/Visits/Billing reachable; phone screenshot verified; Visits uses member_visit_feed. Car fields support detailing as well as wash add-ons.
- [ ] Full test-member save → Jobber → Connecteam readback and under-one-minute timing remain unverified: provider test timed out at 150 seconds. Cleaning Jobber job 162301554 notes read back; job closed/client 158550258 archived, no test mirror/shift rows remain. No real member modified or emails/texts sent.

## Admin cleanup (Nov 5, 19:59 UTC)
- [x] Six-group menu: 16px items/13px labels, roomier icons/rows and external launchers; duplicate URLs show branded handoffs, no data/functions/crons deleted.
- [x] Today reads non-test mirror visits/open shifts, paperwork/pay and alerts; connection probes plus permanent Jobber reconnect. Jobber/Stripe/Brevo verified; Connecteam rate-limited (429); QuickBooks absent, settings link shown.
- [x] Removed visit returns HTTP 200 with removed:true for archived test; 11 tests pass. All 27 unique menu destinations and 4 handoffs render; Reviews hook error fixed; browser reports zero errors and phone width 390.
- [x] Basic security scan found no issues (not deep analysis); latest preview build OK; publish requested in closing step.

## Exact reservation emails (Dec 2)
- [x] Build approved reservation/convert layout and untouched sender exemption.
- [x] Generate/upload icons; verify scope and bilingual phone rendering.
- [x] Send exactly two owner-only tests and deploy; publication requested after final checks.

## All-email v2 migration (Dec 2)
- [x] Migrated shared code/owner visuals and 55 hosted templates; paperwork untouched and auth-message rendering is minimal.
- [ ] Brevo Automation templates #46/#47/#48: update returns 404 document_not_found despite successful reads; proposed V2 designs in gallery.
- [ ] Managed auth provider templates: not exposed by the audited Brevo template inventory; live provider-side reset/magic-link design remains unverified.
- [x] Added /admin/email-gallery with 291 sample previews, desktop and 390px; admin flow verified.
- [x] Four owner-only samples accepted by Brevo, 50 tests passed, 60 dependent functions deployed; publication requested after final checks.

## Dec 7 hanger boost / Connecteam follow-ups
- [ ] Dec 8 00:05–00:20 UTC: auto-run cleanup of leftover QA shifts, lawn (ES) and car-wash readbacks (Connecteam daily limit hit Dec 7). Verify connecteam_readback rows after.

# /founding "Building your membership" concept — Dec 8 (supersedes the funnel recolour)
- [x] Live Founding Member card (sticky right column on desktop; collapsed bar under progress on phones), chips snap in, lines fill, total counts up, back face statement, name + number at Reserve/confirmation.
- [x] Step 2 photo-led service panels with light sweep and gold "Better together" ribbon.
- [x] Step 3 home scale of real photos, bath pill stepper, 8-week visit calendar with savings chips, aerial lawn with growing green overlay.
- [x] Step 4 card back as statement, founding seal, guarantee, perk chips. Step 5 form beside finished card, number reveal.
- [x] Verify 375/390/desktop EN/ES, phone screenshots of each step, tests, publish.

# Curated twice-daily social (replaces the cancelled Dec 13 request) — Dec 13
- [x] Removed the 195 cancelled drafts, their images and preview files.
- [x] Dec 14–15: 14 new curated drafts (Nextdoor, Instagram, Facebook, LinkedIn, Google) beside the 6 approved v4 posts; every photo hand-picked (Black people; Hispanic people on Spanish posts; photo matches the message).
- [x] Contact sheet + image list, /admin/social-approval, publisher handles Facebook-only and Instagram-only posts, publish.
- [ ] Waiting on Justin: approve the 14 drafts at /admin/social-approval; LinkedIn Zap still sends no confirmation back; Nextdoor has no posting connection.
- [ ] After approval: same pipeline for Dec 16 → Jan 11. Reels need real footage and video publishing (not built).

# Weekly social queue + brand check — Dec 16
- [x] Removed "car care is coming soon" from Google Dec 22 and Nextdoor Dec 26 (data + scripts/social-v4/content.json).
- [x] Filled Dec 17–30 from the reserve: Google Business Profile 8 days, Nextdoor 6 days (10:23 AM ET, rule checks clean).
- [ ] Waiting on Justin: LinkedIn (7 empty days) and Facebook + Instagram (5 empty days) — the only reserve is the set he put on hold Dec 11; release it or approve new v4 posts.
- [ ] Waiting on Justin: the post checks still require "coming soon" whenever car care is named; changing them is a code change.

## Car-care follow-ups — Dec 21
- [x] Exact car start line on selection, price and reservation messages EN/ES.
- [x] Ricky Saturday/ZIP pool entry with assignment blockers; admin display and rollback-only verification.
- [x] All 1,450 tests pass; affected functions deployed; publication requested after final checks.
