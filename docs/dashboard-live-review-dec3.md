# Dashboard live review — December 3, 2026

## Shipped and verified
- Published bundle `index-DtoNwbqu.js` verified on jointidy.co as Justin's actual lawn-only member account.
- X is above the obstructing content and both dismiss controls persist the choice. Storage failure still closes the popup. Desktop is excluded. Phone/desktop browser checks show no overflow or JavaScript errors.
- Home profile shows gate/access, pets, sprinklers, areas to avoid for lawn; parking/water/power for car; existing fields for cleaning. Bundles combine only their services. Saved hidden answers are retained.
- Existing photos, not new generated imagery: 480px phone AVIF/WebP; lawn hero AVIF 16,747 bytes; founding AVIF 8,824 bytes. Supporting pictures, including leisure, mount only near the viewport with fixed container dimensions.
- Customer installation is manifest-only. A same-path `/home-sw.js` cleanup uses immediate activation, claims clients, deletes only dashboard-owned caches, navigates open clients once and unregisters. No version polling/reload loops; manifest identity stays unchanged, messaging/Pro caches retained.
- 844 tests / 112 files passed. Dedicated worker execution tests prove immediate activation, one navigation, scoped cache cleanup and finally-unregister. A real old-worker browser simulation on an isolated test origin stalled; real returning-installation recovery is not verified. Published worker text matches cleanup source.

## Mobile lab results — three runs each
| Area | Scores | Median | CLS |
|---|---|---|---|
| Justin's published lawn dashboard | 81, 98, 100 | 98 | .0001657, 0, 0 |
| Isolated new member's actual checkout ZIP gate | 78, 99, 99 | 99 | 0, 0, 0 |
| Founding | 94, 98, 93 | 94 | 0, 0, 0 |

The average of page medians is 97/100, a descriptive mobile-performance aggregate, NOT an overall readiness score. Cold dashboard/checkout runs still miss 90 and dashboard has a tiny nonzero cold shift. Consistent >=90 and exact zero CLS are not complete. New-checkout score covers ZIP entry, not payment steps. Real-visitor data is too sparse to rank: dashboard LCP p75 4.204s (1), FCP 1.688s (1), INP 1144ms (1), CLS .001299 (3); founding LCP 5.509s (2), FCP 2.787s (2), INP 6060ms (2), CLS .000122 (6). Counts are below the 30-reading minimum.

## Continued readiness — incomplete
- Created a temporary isolated auth test member; verified new checkout ZIP → services → lawn cadence → size controls. No existing-plan blocker. No payment, reservation or message submitted. Full founding/confirm/convert/upgrade/add-on webhook → dashboard acceptance is still not implemented or passed.
- Full Pro application → agreement/W-9/COI → equipment → assigned Jobber/Connecteam visit → pay remains unverified. Existing pure validation/pay tests passed, not end-to-end evidence.
- Read fresh scheduled evidence without forcing production jobs: reviews, lifecycle, ops, Pro-photo retry and SMS backfill have completed terminal evidence; external KPI is partial. Many active jobs still lack terminal evidence. Schedules unchanged.
- Email ledger: 1095 `sent`, 215 `failed`, zero populated delivery timestamps. SMS callback status groups: 347 delivered, 199 sent, 12 undelivered, overlapping by message ID. These are historical aggregate facts, not comprehensive once-only delivery/bounce reconciliation.
- No real messages, provider payments or charges were made. Existing managed email domain and Brevo update issues remain unresolved. Overall readiness is not 100/100 and no new evidence-based numeric readiness score is justified.