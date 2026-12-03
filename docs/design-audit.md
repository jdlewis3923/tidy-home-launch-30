# Design audit — December 3, 2026

## Method and limits
Read-only browser sweep of 45 non-admin route entries at 390 × 844 and 1440 × 1000, signed in as the owner, plus source review of every registered non-admin route. No payment, reservation, chat, email or text submission. Initial navigation captures include loading states; these are not proof of final content. Protected/token routes require valid assignments or tokens; no fake production identity or operational state was created. Pro portal routes currently render the retired/Connecteam handoff, not the unused legacy Pro screens.

## Shared defects found before implementation
- Three competing reveal components: 360/500/700ms timing, different offsets, persistent will-change, incomplete live reduced-motion support.
- Global/button/card transitions animate box-shadow and filter; cards rotate, buttons vary between 75/80ms and 180/200ms presses.
- Founding pointer spotlight/glare, magnetic controls and 3D tilt conflict with consistent card hover.
- Founding How It Works explicitly applies saturate(.55…1) depending on scroll. Original scan/calendar assets are 1.34MB each; full-color responsive compression is needed.
- Founding headline entrance animates blur; trust background moves radial lighting; several looping glow effects animate box-shadow.
- Checkout step line animates width; selected option changes border width/padding, risking shifts.
- Checkout cards/modal/CTAs use inconsistent 8/12/16/999px radii. Branded consent yellow check is overridden to white.
- Shared page wrapper has no route fade or page-wide progress indicator; menu/content loading lacks a common skeleton.
- Form labels remain static; error/check states lack a consistent treatment. Chat appears without a deliberate delay and uses a separate scale/slide animation.

## Page inventory

| Route | Browser evidence / access | Issues before pass |
|---|---|---|
| `*` | Source review only; token/alias/retired route | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/` | 390 + 1440; no horizontal overflow; initial capture sometimes loading, final state requires follow-up | Section motion varies or is absent; CTA styles/press timing vary; card shadows/radii differ; no shared progress/header shrink; How It Works connector static. |
| `/account` | 390 + 1440; no horizontal overflow; initial capture sometimes loading, final state requires follow-up | Member cards use rotate/shadow hover and warm surfaces; controls have inconsistent feedback; no route fade/shared loading treatment. |
| `/add/:token` | Source review only; token/alias/retired route | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/addon/:token` | Source review only; token/alias/retired route | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/apply` | 390 + 1440; no horizontal overflow | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/apply/:service/*` | Source review only; token/alias/retired route | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/apply/finish` | 390 + 1440; no horizontal overflow; initial capture sometimes loading, final state requires follow-up | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/badge/:token` | Source review only; token/alias/retired route | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/billing` | 390 + 1440; no horizontal overflow; initial capture sometimes loading, final state requires follow-up | Member cards use rotate/shadow hover and warm surfaces; controls have inconsistent feedback; no route fade/shared loading treatment. |
| `/bundle` | 390 + 1440; no horizontal overflow; initial capture sometimes loading, final state requires follow-up | Section motion varies or is absent; CTA styles/press timing vary; card shadows/radii differ; no shared progress/header shrink; How It Works connector static. |
| `/car-care` | 390 + 1440; no horizontal overflow; initial capture sometimes loading, final state requires follow-up | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/car-detailing` | 390 + 1440; no horizontal overflow; initial capture sometimes loading, final state requires follow-up | Section motion varies or is absent; CTA styles/press timing vary; card shadows/radii differ; no shared progress/header shrink; How It Works connector static. |
| `/careers` | 390 + 1440; no horizontal overflow | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/checkout/canceled` | 390 + 1440; no horizontal overflow | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/checkout/success` | 390 + 1440; no horizontal overflow | Multiple independent success animations; checkout uses 24-piece confetti; loading lacks consistent skeleton; success must remain tied to actual state. |
| `/cleaning` | 390 + 1440; no horizontal overflow; initial capture sometimes loading, final state requires follow-up | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/cleaning-size/:token` | Source review only; token/alias/retired route | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/coi/:token` | Source review only; token/alias/retired route | Retired handoff uses shared controls; legacy Pro pages are not reachable and must not be presented as tested. |
| `/coming-soon` | 390 + 1440; no horizontal overflow | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/contract/:token` | Source review only; token/alias/retired route | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/dashboard` | 390 + 1440; no horizontal overflow; initial capture sometimes loading, final state requires follow-up | Member cards use rotate/shadow hover and warm surfaces; controls have inconsistent feedback; no route fade/shared loading treatment. |
| `/dashboard/confirmation` | 390 + 1440; no horizontal overflow | Member cards use rotate/shadow hover and warm surfaces; controls have inconsistent feedback; no route fade/shared loading treatment. |
| `/dashboard/how-it-works` | 390 + 1440; no horizontal overflow | Member cards use rotate/shadow hover and warm surfaces; controls have inconsistent feedback; no route fade/shared loading treatment. |
| `/dashboard/notifications` | 390 + 1440; no horizontal overflow | Member cards use rotate/shadow hover and warm surfaces; controls have inconsistent feedback; no route fade/shared loading treatment. |
| `/dashboard/plan` | 390 + 1440; no horizontal overflow | Shared checkout cards and step transitions; width-animated step line; static labels; loading/success effects independent of common timing. |
| `/dashboard/schedule` | 390 + 1440; no horizontal overflow | Member cards use rotate/shadow hover and warm surfaces; controls have inconsistent feedback; no route fade/shared loading treatment. |
| `/dashboard/services` | 390 + 1440; no horizontal overflow; initial capture sometimes loading, final state requires follow-up | Member cards use rotate/shadow hover and warm surfaces; controls have inconsistent feedback; no route fade/shared loading treatment. |
| `/dashboard/visit/:id` | Source review only; token/alias/retired route | Member cards use rotate/shadow hover and warm surfaces; controls have inconsistent feedback; no route fade/shared loading treatment. |
| `/detail` | 390 + 1440; no horizontal overflow | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/forgot-password` | 390 + 1440; no horizontal overflow | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/founding` | 390 + 1440; no horizontal overflow | Desaturated step photos; pointer spotlight/tilt; oversized image bytes; competing reveals/price/card effects; no capacity progress; static form labels. |
| `/go/:id` | Source review only; token/alias/retired route | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/help` | 390 + 1440; no horizontal overflow | Member cards use rotate/shadow hover and warm surfaces; controls have inconsistent feedback; no route fade/shared loading treatment. |
| `/house-cleaning` | 390 + 1440; no horizontal overflow | Section motion varies or is absent; CTA styles/press timing vary; card shadows/radii differ; no shared progress/header shrink; How It Works connector static. |
| `/intake/:token` | Source review only; token/alias/retired route | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/lawn` | 390 + 1440; no horizontal overflow | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/lawn-care` | 390 + 1440; no horizontal overflow | Section motion varies or is absent; CTA styles/press timing vary; card shadows/radii differ; no shared progress/header shrink; How It Works connector static. |
| `/lawn-size/:token` | Source review only; token/alias/retired route | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/login` | 390 + 1440; no horizontal overflow | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/member-guide` | 390 + 1440; no horizontal overflow | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/neighbor` | 390 + 1440; no horizontal overflow | Section motion varies or is absent; CTA styles/press timing vary; card shadows/radii differ; no shared progress/header shrink; How It Works connector static. |
| `/onboarding/*` | Source review only; token/alias/retired route | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/photo/:token` | Source review only; token/alias/retired route | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/privacy` | 390 + 1440; no horizontal overflow | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/pro` | 390 + 1440; no horizontal overflow | Retired handoff uses shared controls; legacy Pro pages are not reachable and must not be presented as tested. |
| `/pro/*` | Source review only; token/alias/retired route | Retired handoff uses shared controls; legacy Pro pages are not reachable and must not be presented as tested. |
| `/pro/insurance` | 390 + 1440; no horizontal overflow | Retired handoff uses shared controls; legacy Pro pages are not reachable and must not be presented as tested. |
| `/q` | 390 + 1440; no horizontal overflow | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/q/:code` | Source review only; token/alias/retired route | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/rate` | 390 + 1440; no horizontal overflow | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/redo` | 390 + 1440; no horizontal overflow | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/refer` | 390 + 1440; no horizontal overflow | Section motion varies or is absent; CTA styles/press timing vary; card shadows/radii differ; no shared progress/header shrink; How It Works connector static. |
| `/referral` | 390 + 1440; no horizontal overflow; initial capture sometimes loading, final state requires follow-up | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/reserve/confirm/:token` | Source review only; token/alias/retired route | Shared checkout cards and step transitions; width-animated step line; static labels; loading/success effects independent of common timing. |
| `/reserved` | 390 + 1440; no horizontal overflow | Multiple independent success animations; checkout uses 24-piece confetti; loading lacks consistent skeleton; success must remain tied to actual state. |
| `/reset-password` | 390 + 1440; no horizontal overflow | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/shine-complete` | 390 + 1440; no horizontal overflow | Section motion varies or is absent; CTA styles/press timing vary; card shadows/radii differ; no shared progress/header shrink; How It Works connector static. |
| `/signup` | 390 + 1440; no horizontal overflow | Shared checkout cards and step transitions; width-animated step line; static labels; loading/success effects independent of common timing. |
| `/terms` | 390 + 1440; no horizontal overflow | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/thank-you` | 390 + 1440; no horizontal overflow | Multiple independent success animations; checkout uses 24-piece confetti; loading lacks consistent skeleton; success must remain tied to actual state. |
| `/verify/:token` | Source review only; token/alias/retired route | Shared controls/reveals lack unified timing, focus, tap feedback and route fade. Token pages cannot be exercised without valid token; action logic must remain untouched. |
| `/welcome` | 390 + 1440; no horizontal overflow | Multiple independent success animations; checkout uses 24-piece confetti; loading lacks consistent skeleton; success must remain tied to actual state. |

## Image evidence
No missing eager image was established: initial zero naturalWidth on below-fold lazy images is not a broken-image finding. The concrete desaturation defect is the CSS filter on `.founding-step-image img`. Existing photos are retained and optimized rather than replaced with unrelated stock imagery.

## Acceptance boundaries
No copy, pricing, launch dates, page visibility, Stripe, auth or delivery logic changes. Root remains redirected to founding for signed-out visitors when off. Before/after comparisons include the owner-visible homepage and the live signed-out destination. Lighthouse checkout measurement covers the initial checkout shell, not a card-confirmation transaction.
