# Final acceptance — December 3

## Passed
- Full suite: 99 files, 748 tests. Final build log: build OK.
- Live JS `/assets/index-C-y9Y7JU.js` and CSS `/assets/index-Cm2ynFbX.css` return 200 and contain shared motion markers.
- Live root redirects signed-out visitors to founding as before. 390 × 844 and 1440 × 1000: motion wrapper present, no overflow or console/page errors; all three process photos loaded with filter:none.
- Signed-in owner dashboard/services/billing/account, founding ZIP → services, real reservation Plan → Add-ons → Details → Review preview, chat opening checked. Review Continue to Payment enabled after existing consents.
- Keyboard focus: rgb(30,111,232) 2px ring. Press: transform matrix(.97,0,0,.97,0,0). Reduced-motion press: none; process photos transform/filter:none. Spanish founding phone checked.
- Existing scope, prices, copy, visibility, payment and sending logic unchanged. No charge, reservation submission, customer email, text or chat message.

## Performance — FAIL against requested ≥90
Mobile Lighthouse default simulated throttling, production URLs:

| URL | Performance | CLS | LCP |
|---|---:|---:|---:|
| / (redirects /founding) | 42 | 0 | 7.59s |
| /founding | 47 | 0 | 7.02s |
| /dashboard/plan?src=doorhanger_en&offer=seen (entry shell) | 56 | 0 | 3.60s |

All satisfy CLS <.05; none satisfy performance ≥90. Google Analytics, Ads, Tag Manager and Meta scripts contribute substantial CPU; checkout also loads Stripe. App startup remains significant. Image compression removed two 1.34MB process-photo downloads and reduced logo 233KB →44KB. Motion enhancement no longer rescans the route on animated text changes. Performance cannot be represented as passed. Tracking scripts were not disabled or changed to manufacture a score.

## Unverified / partial
- Actual reservation Payment step and Complete: real credential unavailable; no account provisioning or payment was invoked. Isolated card-field probe did not establish rendering, so it is not proof.
- Legacy Pro screens are retired; reachable Pro handoff checked, no fake operational assignments.
- Token pages source-audited, not every valid token flow executed. Before screenshots sometimes capture loading/entrance states, not exact same-state comparisons.
- Loading/status API now supports fixed status width, but legacy caller-specific loading labels were not exhaustively migrated. Shared reduced-motion CSS covers reachable routes; 60fps on physical devices is not proven.
- Decorative link hover currently uses a yellow underline rather than a verified draw on every link. Header mark shrinks after 24px with blur; fixed header layout height stays stable. Numbers already using shared number component animate; not every textual number on every page is counted up.

Audit: `docs/design-audit.md`. Screenshots: this directory.
