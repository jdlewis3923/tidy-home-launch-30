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