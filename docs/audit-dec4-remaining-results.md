# Dec 4 remaining-flow audit

No real messages or live charges. Tests used reserved example.com accounts and Stripe test mode.

| Requested flow | Result | Evidence |
| --- | --- | --- |
| Email change | PASS | Actual Account form initiated two original confirmation links; both consumed; auth getUser showed changed email. Separate API run 703d664e confirmed two original links. |
| Pro on-site add-on | PASS | Request c155c9dc-ff77-485c-91ce-95c65f5ad5f0; pi_3UisCwD7AxvAjJGv19aww2Wm: 5500 cents; Pro pay 2200 cents; Jobber visit 2425011224; Connecteam notes contained Patio, Lanai &amp; Furniture. Duplicate 409, decline/expiry uncharged. Test payment refunded. |
| Size change | NOT PASSED | Not exercised this turn. Inspection found lawn Stripe metadata only updates sizes_json, leaving services/plan snapshot susceptible to webhook overwrite. |
| Pause/resume | NOT PASSED | Not exercised this turn. Jobber close path does not synchronously remove mirrored shifts. |
| Reschedule | NOT PASSED | Not exercised this turn. Current move RPC reads legacy visits only; Jobber member feed does not expose booking_id needed by the existing move control. |
| Same-email reservation merge | PASS | Reservation 43dd6c6e-0c80-4894-82e3-8906158577d5 linked to account 9a6f9e56-dde7-4465-8026-95f601a960ac; second claim returned 0. Customer test-row RLS prevents direct browser readback, so independent privileged DB readback confirmed ownership. |
| Browser password reset | PASS | Real admin-generated recovery URL returned /reset-password; browser submitted password, navigated /dashboard authenticated. Old password rejected; new password accepted. Used token rejection also passed API regression. |
| Expired session | PASS | Expired stored access token forced refresh endpoint HTTP 200; account remained signed in with same ID, address and pets. |

## Fixes
- Preserve recovery authorization before the lazy screen mounts and the auth SDK removes its URL hash.
- Consume token-hash/PKCE confirmations once, including development remounts; clear token-bearing URLs.
- Account email form uses a same-origin dedicated confirmation redirect; USER_UPDATED no longer clears/remounts the form.
- Provider readback compares HTML-escaped add-on text; Connecteam non-404 errors are no longer silently treated as absent shifts.
- Service-only temporary auth inbox captures original isolated test links without sending email. Regenerating email-change links is not valid evidence of the original customer flow.

## Cleanup and checks
- Five browser test accounts deleted; separate API and on-site accounts deleted in finally handlers.
- Independent count: zero agent-test accounts; browser reservations deleted; test inbox emptied.
- Test Jobber clients archived, shifts deleted; test Stripe customer deleted and payment refunded.
- 23 focused tests passed across six files; preview build OK.
- No owner setup is required for the three unfinished member-action repairs; they remain implementation and acceptance work.