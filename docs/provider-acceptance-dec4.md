# Provider acceptance queue — Dec 4, 2026

## Rule reviewed everywhere

A member's size, pause/resume and reschedule must have the same result in Stripe, Jobber, Connecteam and Pro pay, without duplicate visits or shifts.

Reviewed entry points:
- Member Billing pause/resume: `src/pages/Billing.tsx` → `customer-subscription-manage` → shared resync.
- Member move control: `src/components/dashboard/MoveVisit.tsx` → `customer-move-visit` → provider-aware Jobber move.
- Admin move control: `src/pages/AdminReschedules.tsx` → the same provider-aware move, with a required logged reason.
- Member cleaning/car size consent: `src/components/dashboard/MemberSizeChanges.tsx` → `member-size-change` → no-proration Stripe swap and shared resync.
- Admin/member lawn verification and consent: `src/pages/AdminLawnVerification.tsx`, `src/pages/LawnSizeConfirm.tsx`, `src/pages/DashboardServices.tsx` → `lawn-plan-change`.
- Legacy member/admin database moves: `public.customer_move_visit` and `public.admin_move_visit` route Jobber-owned visits to `jobber-sync`; only non-Jobber legacy visits use the legacy scheduler.
- Daily failed-payment job: `member-ops-tick` → `payment_pause_tick` → `set_payment_schedule_hold` and shared resync.
- Stripe final failed-payment webhook, paid-invoice recovery and new-card recovery: all now use `transitionPaymentSchedule`; none can pause or resume billing alone without synchronizing providers.
- Nightly reconciliation: `jobber-sync` / `sync_health`; test-only ZZ Sync clients remain runner-owned and are not recreated by webhooks.

No settled invoice, payment, sent message or closed historical record was rewritten.

## Short-step queue

`provider_acceptance_runs` is private/service-only. Each invocation performs one queue step; each Jobber visit or Connecteam shift readback is a separate step. Jobber and Connecteam honor Retry-After and exponential backoff. Waits beyond the short request budget return to the durable queue instead of holding an edge request open. The temporary worker wakes on enqueue, polls once per minute and self-unschedules after drain.

Connecteam returned `connecteam_daily_limit_exceeded; reset 2026-12-05T00:00:00.000Z`. Full-provider runs are persisted and waiting for that reset; no Connecteam pass is claimed before API readback.

## Evidence so far

| Flow | Result | Evidence |
| --- | --- | --- |
| Cleaning size | Jobber + Stripe PASS; Connecteam WAITING | Earlier visit `Z2lkOi8vSm9iYmVyL1Zpc2l0LzI0MjUwOTY4NTQ=`: Size 2, $189 next bill, $76 Pro pay, zero proration. Full run `7081b18f-012e-44c8-af2e-b9ed82ce3f8a`. |
| Lawn size | Jobber + Stripe PASS; Connecteam WAITING | Earlier visit `Z2lkOi8vSm9iYmVyL1Zpc2l0LzI0MjUwOTcyMjU=`: Size 2, $65 next bill, $26 Pro pay, zero proration. Full run `8477bd5e-81d2-4787-9325-4eceaf88040f`. |
| Car size | Jobber + Stripe PASS; Connecteam WAITING | Earlier four visit IDs retained; Shine $179/$26 pay and Full Detail $0 member line/$115 Pro pay. Full run `7faed148-dd23-4b73-8ace-8730f742fc25`. |
| Pause | Jobber + Stripe PASS; Connecteam WAITING | Deferred run `10d6afec-7009-49d0-a530-cdff240eeb0a`: zero future Jobber visits; Stripe `pause_collection=void`; full run `4db6209d-3cf8-419f-a0b1-cd09651f4b5e`. |
| Resume | Jobber + Stripe PASS; Connecteam WAITING | Same deferred run: future Jobber visit restored; Stripe collection resumed. |
| Failed-payment hold/release | Jobber + Stripe PASS; Connecteam WAITING | Same deferred run: hold removed future visits and paused Stripe; release restored both. |
| Reschedule | Jobber + Stripe PASS; Connecteam WAITING | Visit `Z2lkOi8vSm9iYmVyL1Zpc2l0LzI0MjUxMTU2OTk=` moved to 2026-12-22; Pro pay stayed 5,600 cents; Stripe items unchanged; zero legacy visits/duplicates; zero charges. |
| Google dry run/admin preview | PASS | Consent/privacy blocks, two sanitized requests for `locations/16355841415349531484`, opaque photo readback, invalid token 403, real review URL, zero public writes. |
| Leftover fixture cleanup | WAITING FOR RESET | Cleanup run `d9624fca-5701-4f2f-a57f-f43b2dab6e64` contains exactly six test shifts and the canceled fixture `32c038fe-c7e9-496a-b26d-33981295a182`. |

The deferred schedule run cleaned its own user, Stripe customer/subscription, Jobber client/jobs and local rows. Four full runs plus the old canceled fixture remain deliberately retained for their queued Connecteam steps. No real messages or live charges occurred.

## Automated tests

All **929/929 tests in 131 files passed**. The completed basic security checks found no issues. Publication completed at 2026-12-04 14:09 UTC; `https://jointidy.co/admin/sync-health` returned the live `index-Bii1lurh.js` bundle.
