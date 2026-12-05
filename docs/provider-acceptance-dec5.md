# Connecteam acceptance — completed December 5, 2026

## Worker repair

The scheduled worker was invoked but returned HTTP 401: the cron dispatcher sends its authenticated credential in `x-cron-key`, while `jobber-sync` accepted only an administrative/service Bearer token. Only the isolated acceptance-worker action now accepts the existing authenticated cron path. Forged credentials remain HTTP 401; unrelated actions retain their existing authorization.

The waiting rows had null leases and an eligible `next_run_at` of midnight UTC. These were not the cause. The selector now also finds expired running leases, and recovery compares the old token and expiration before releasing a lease. Test-function calls have a 140-second bounded deadline with a 300-second lease. Provider Retry-After/backoff remains in force; successful steps wait at least five seconds before becoming eligible again.

A detailing size request exceeded the former 25-second caller deadline but finished on the receiving side. Its proposal was read back as applied, its test Stripe/local snapshot was Size 2, and the retry returned safely without applying another price change. The original timeout remains recorded; a later successful same-step result and full downstream readbacks were required before passing.

## Results

| Flow | Final result | Provider evidence |
|---|---|---|
| Cleaning size | PASS — run `7081b18f-012e-44c8-af2e-b9ed82ce3f8a` | Two Size 2 shifts read back with exact start times and service notes; base Pro pay 7,600 cents; zero pending prorations, charges, duplicate IDs or legacy visits. Completed 01:57:22 UTC. |
| Lawn size | PASS — run `8477bd5e-81d2-4787-9325-4eceaf88040f` | Two Size 2 shifts; notes include measured turf 6,000 sq ft; base Pro pay 2,600 cents; zero pending prorations, charges, duplicate IDs or legacy visits. Completed 01:57:14 UTC. |
| Detailing size | PASS — run `7faed148-dd23-4b73-8ace-8730f742fc25` | Five Size 2 shifts: one Full Detail at 11,500 cents base pay and four maintenance-wash visits at 2,600 cents each. Exact dates and service notes read back; zero pending prorations, charges, duplicate IDs or legacy visits. Completed 02:04:55 UTC. |
| Pause/resume | PASS — schedule run `4db6209d-3cf8-419f-a0b1-cd09651f4b5e` | Paused shifts returned absent; future Jobber visits removed; Stripe pause collection = void. Resume restored the visit and Connecteam shift with matching notes/date and 5,600 cents base Pro pay; Stripe collection resumed. |
| Failed-payment hold/recovery | PASS — same schedule run | Held shifts returned absent; future Jobber visits removed and Stripe collection paused. Release restored the visit/shift; direct Connecteam readback confirmed its date, Size 1 service notes and 5,600 cents base pay; Stripe collection resumed. |
| Reschedule | PASS — same schedule run | Jobber visit moved to December 22 at 14:00 UTC; Connecteam readback confirmed the exact start and the same shift ID, ending `ed3f3dd1-ce23-461d-8cda-42a713614dfc`. Base pay remained 5,600 cents and Stripe items were unchanged; one active visit/shift and zero legacy visits. Schedule run completed 02:07:02 UTC. |
| Six old fixture shifts | PASS — cleanup run `d9624fca-5701-4f2f-a57f-f43b2dab6e64` | All six shifts individually deleted and then read back as absent in separate calls. Remaining provider/local fixture cleanup completed 01:54:22 UTC. |

Connecteam provides shift dates/service notes; the Pro-pay amounts above were reconciled from the corresponding Tidy visit ledger and authoritative service/size pay rules, not from a nonexistent Connecteam pay field. Service/add-on notes matched the booked line items. No optional add-ons were booked in these size/schedule fixtures; this run does not represent a new paid add-on acceptance test.

All four full acceptance runs and the fixture cleanup have `status=complete`, `state.pass=true`, `state.cleaned=true`, and cleared lease fields. The older deferred schedule run `10d6afec-7009-49d0-a530-cdff240eeb0a` intentionally remains `pass=false`; it skipped Connecteam and is not rewritten as a verified run.

## Cleanup and silence

- Every newly created test shift was also deleted and individually read back as absent before cleanup completed.
- Final database readback: zero subscriptions and zero Jobber visit mirrors for all five fixture subscription IDs.
- Final database readback: zero test-related admin alerts and zero isolated-account email log entries since verification began at 01:32 UTC.
- Connecteam create/update/delete calls use `notifyUsers=false`. No SMS or push sender is invoked by the queue; isolated lawn notices and sync-error owner alerts are suppressed.
- Every money-bearing acceptance run verified zero Stripe charges. No statements or payouts were executed.
- The queue drained; `provider-acceptance-worker` no longer appears in the schedule inventory, proving automatic unscheduling after completion.

## Tests and deployment

The full suite passed 946 tests in 134 files. Subsequent targeted lease/timeout/readback tests passed 23 checks, including the additional same-step timeout-recovery regression. Preview build checks passed. The repaired `jobber-sync` and test-alert guard in `lawn-plan-change` were deployed before acceptance finished.