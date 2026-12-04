# Member provider audit — Dec 4 continuation

## Fixes implemented and deployed

- Lawn swaps now persist the complete Stripe plan-line snapshot and services metadata, use no proration, and synchronize Jobber instead of generating/updating legacy visits.
- Cleaning/car proposals resolve the member's rate-card lookup key. Only that member can approve a proposal; the approved change updates the Stripe item/snapshot and waits for schedule synchronization.
- Jobber size updates edit job and future visit line items in place, retaining visit IDs, add-ons and reschedules. Mirrored shifts refresh and future base Pro pay derives from the current canon. Completed pay is not rewritten.
- Closing a job synchronously retires its future mirrored Connecteam shifts. Member pause/resume waits for the schedule push. Resume starts no earlier than the service's configured first-visit date.
- Failed-payment transitions use a protected shared state setter, suspend/restore Jobber scheduling and Stripe collection, and exclude isolated tests from scheduled notices.
- Member feed already exposes Jobber visit IDs; the move control now accepts those visits. A provider-aware edge action moves Jobber and the existing shift in place. Legacy customer/admin RPCs share the same policy and explicitly report queued provider work as pending.
- Miami policy tests cover exact 48-hour/24-hour boundaries, ±7-day and same-week restrictions, and less-than-24-hour used visits.
- Subscription synchronization lease serializes overlapping member/webhook pushes.

## Actual provider acceptance — not passed

The real-provider audit created notification-disabled ZZ Sync Jobber clients and isolated Stripe test trials (no charges), then attempted provider readbacks. The first attempt failed with Jobber GraphQL throttling. Pagination/query cost was reduced and the audit split into smaller service runs. A subsequent cleaning-size run still exceeded the provider request's 150-second idle timeout. The pending batch was stopped; no unexercised flow is marked passed.

| Requested flow | Acceptance result |
| --- | --- |
| Cleaning/lawn/car size change | Not passed: full provider readback did not complete |
| Pause/resume and failed-payment auto-pause | Not passed: repaired, complete acceptance not obtained |
| Reschedule | Not passed: repaired, complete acceptance not obtained |

## Cleanup

- First failed fixture: test user `15b04fa2-e445-4fac-ba2f-f3718c1b6f7c`, Stripe customer `cus_VkQhxi5yxkq50H`, trial `sub_1UivplD7AxvAjJGv9lTIt4sl`; user/customer deleted, trial canceled, Jobber client archived and jobs closed.
- Interrupted later fixture: user `afe56855-3ef1-46f0-82be-74153a640879`, trial `sub_1UivxcD7AxvAjJGvJqXp8THx`; guarded cleanup returned success, jobs closed, client archived, records/user/customer removed.
- Fixture subscription `32c038fe-c7e9-496a-b26d-33981295a182`: cleanup initially failed because Connecteam returned HTTP 429 on shift deletion. It must not be called clean until a subsequent successful cleanup and database readback confirm it.

## Google read-only verification

Justin's Google Business Profile returned account **Tidy Admin**, verified location **Tidy Home Concierge**, location resource `locations/16355841415349531484`, Place ID `ChIJnbnfZCB-_kgR3v4jPoehurM`. Complete media response contained **2** items (cover/profile), with no pagination token. Google's returned direct review URL is now used by member review requests:

`https://search.google.com/local/writereview?placeid=ChIJnbnfZCB-_kgR3v4jPoehurM`

No Google writes occurred. The new consent-gated sanitized posting-payload/admin preview requested in this turn is **not implemented or verified**; the existing consent guard remains unchanged.

## Tests

24 focused scheduling/pay tests passed before final cleanup edits. This is regression evidence, not provider acceptance.

## Remaining work

Complete provider acceptance after Jobber/Connecteam throttling clears, confirm cleanup, and implement/verify Google dry-run photo preview. These are agent tasks, not owner setup. No real messages or live charges were requested or made.

## Continuation results — 13:40 UTC

- **Cleaning size — Jobber/Stripe PASS, full flow NOT PASSED.** Member consent was required (HTTP 409 before consent); approved Size 2 updated Stripe lookup price to $189.00 with zero pending prorations, retained Jobber visit `Z2lkOi8vSm9iYmVyL1Zpc2l0LzI0MjUwOTY4NTQ=`, updated its line to House Cleaning — Size 2 / $189, set Pro pay to $76.00, created no legacy visits and passed a second idempotent sync. Snapshot `1ac3ad91-26e2-4008-9be8-ce56cf94cd24`; test user/client/job deleted, canceled or archived.
- **Lawn size — Jobber/Stripe PASS, full flow NOT PASSED.** 6,000 sq ft required customer consent at $65 instead of $45; acceptance updated Stripe to $65 with zero pending prorations, Jobber visit `Z2lkOi8vSm9iYmVyL1Zpc2l0LzI0MjUwOTcyMjU=` to Lawn Care — Size 2 / $65 and Pro pay to $26.00. Snapshot `e9f37825-d9ab-4b40-a5e7-6e2f021cc86b`; email suppressed, no legacy visits, idempotency and cleanup passed.
- **Car size — Jobber/Stripe PASS, full flow NOT PASSED.** Consent was required; approved Size 2 updated Stripe to $179 with zero proration. Four future Jobber visits retained their IDs: three Shine Complete visits at $179 / $26 Pro pay and the six-month Full Detail at $0 / $115 Pro pay. Snapshot `79a73233-1067-427d-a802-6a66e7c72797`; idempotency and cleanup passed.
- The first car attempt exposed the internal 25-second timeout while two jobs were updated. Explicit sync budgets now reach 140 seconds while individual vendor requests retain their existing limits; regression tests pass.
- **Connecteam is not marked passed for any of these size flows.** Its API returned `x-ratelimit-day-remaining: 0`; reset is 2026-12-05 00:00 UTC. Daily exhaustion now fails fast instead of producing a 150-second gateway timeout.
- **Pause/resume, failed-payment pause and reschedule remain unexercised in this continuation.** Their member, admin, shared database-policy and failed-payment paths were read; no pass is claimed.
- Cleanup no longer stops at the first failed shift deletion. It closes Jobber jobs, archives the client and cancels/deletes Stripe test billing, then retains only a canceled fixture for failed shift deletions. The earlier fixture `32c038fe-c7e9-496a-b26d-33981295a182` is canceled with six pending test shift deletions; no active test subscription from these runs remains.

## Google photo dry run — PASS

`google-photo-preview` is admin-only for previews and service-only for its isolated self-test. It requires a completed visit, internal before/after photos, current member consent and explicit admin privacy review. It builds two allowlisted Google media requests for verified location `locations/16355841415349531484`, with no member fields and expiring opaque photo URLs. There is no publish action.

The deployed self-test proved missing consent is blocked, missing privacy review is blocked, both requests target the correct location, opaque photo readback returns the private image, an invalid token returns 403, and all test records/photos are deleted. The admin Sync health page displays the photo pair and exact sanitized request bodies. No Google write, public post, message or charge occurred. The review link remains `https://search.google.com/local/writereview?placeid=ChIJnbnfZCB-_kgR3v4jPoehurM`.