# Ordered readiness and MAP status — December 3, 2026

## Publication and photo verification
Published photo/mockup bundle index-CqGMvk4u was verified on jointidy.co using the owner's authenticated account. Lawn dashboard and Complete AVIF images loaded, planner empty state and family leisure image loaded, no phone overflow. Readiness improvements were subsequently published as index-C3P7X5kG.

## Readiness remains incomplete
- Focused checkout/Pro/receipt regression: 84 tests passed. Full final suite: 834 tests in 110 files passed.
- The automated five-flow founding/confirm/convert/upgrade/add-on acceptance is NOT built or passed. Existing helper tests are not an E2E substitute. Isolated provider/test-account orchestration remains required; no charge was made.
- Full Pro application-to-payout journey is NOT verified; isolated account/assignment, real device and provider evidence remain missing. No candidate or Pro message sent.
- Completion instrumentation expanded; actual fresh terminal responses now exist for reviews, lifecycle, operations, Pro-photo retry and SMS backfill. KPI external fetch is partial; all other scheduled completion proof is still incomplete. Existing schedules and disabled hiring jobs unchanged; no forced real-send cron runs.
- Existing SMS callbacks: 347 distinct delivered, 199 sent and 12 undelivered across status groups (these overlap by SID and are not additive totals). Full email delivery/bounce reconciliation remains incomplete; provider acceptance is not delivery.
- Brevo 46–48 reads succeed but prepared v2 PUT updates return 404; no template changes or emails. Managed auth still lacks an email domain.
- Fresh authenticated published lab medians after readiness changes: dashboard78, checkout80, founding72, all CLS0. Checkout is the owner's existing-plan screen, NOT full purchase acceptance; scores varied from prior dashboard84/checkout80/founding79. >=90 target NOT met. No new operational per-area score is justified.

## MAP implemented and tested, not fully operational
- Deployed map-intake, map-admin, map-prefill; protected raw call/message, action, issue and independent source-inventory ledgers.
- Raw intake persisted before AI, labeled EN/ES parsing + supported SDK extraction fallback, confidence and unique ID/hash handling.
- Category plans, existing reservation/account links, service/ZIP lead links, branded v2 replies, candidate email-only, owner alerts/digest and issue records.
- Existing sender enforces quiet hours and permanent send claims; MAP STOP and reservation cancellation rechecked on queued sends.
- Existing 15-minute operations tick processes MAP due/retry/stale checks; no new polling job added. Stale alert maximum additional wait is one existing tick (up to 15 minutes after the 15-minute threshold).
- Reminders at 24h SMS/72h email require existing permission, stop on reservation; a request does not create blanket marketing consent.
- Uncertain sends are held for receipts; definite failures retry boundedly. Full automatic provider-receipt reconciliation for MAP uncertain/queued actions remains incomplete.
- Independent source reconciliation accepts a daily Zapier/Outlook message-ID inventory through map-admin; no source inventory connected yet, so nightly proof cannot be claimed.
- 23 category rules tested locally; 14 isolated saved fixture calls tested with no real sends, including concurrent duplicates, Spanish, out-of-area and missing contacts. Actions simulate once; candidate SMS forbidden. Real transport execution and free-text model extraction not tested.
- Admin inbox 390px verified: no overflow, candidate signup send disabled, email-only action history. Intake without secret returns 503 safely.
- Real MAP replies remain OFF. No real call rows, messages or charges created.

## Required setup
1. Backend functions: select map-intake and copy its deployed endpoint URL into Zapier/Outlook. It accepts POST JSON and header X-MAP-Secret. No fabricated site-domain endpoint is provided.
2. Create a strong random shared secret in a password manager; save the same value in Project Settings → Secrets as MAP_INTAKE_SECRET and in the sender header.
3. Set MAP_SMS_SENDER to MAP's exact E.164 sending number; Twilio's existing signed inbound handler forwards only that sender.
4. Connect an independent daily email message-ID inventory to map-admin with trusted authorization. It must represent source inbox receipts, not derive counts from map_messages.
5. Review /admin/map-inbox and enable replies only after source/provider acceptance.

Ask MAP to use this exact email body (no HTML required):

Caller: Full name
Phone: +1XXXXXXXXXX
Email: caller@example.com
Address: Street address
ZIP: 33156
Reason: Short reason for calling
Message: Exact caller request
Category: SIGNUP / RESERVED / RESCHEDULE / BILLING / CANCEL / COMPLAINT / PRO / VENDOR / URGENT / UNKNOWN
Service: cleaning / lawn / detailing

Forward original from, subject, body_text, received_at (ISO UTC), and stable message_id separately. Retries must retain message_id and original received_at. Do not substitute MAP's own phone for the caller phone.
