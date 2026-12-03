import type { Config } from "tailwindcss";
import base from "./tailwind.config";

// Utilities used only by member dashboard and checkout screens. They build into
// src/styles/member-utilities.css, imported by those routes, so public pages never ship them.
// Keep in sync with MEMBER_EXCLUDE in tailwind.config.ts (checked by tailwind-split.test.ts).
export const MEMBER_CONTENT = [
  "./src/pages/Dashboard*.tsx",
  "./src/pages/Billing.tsx",
  "./src/pages/Account.tsx",
  "./src/pages/CustomerNotifications.tsx",
  "./src/components/dashboard/AddToNextVisitPanel.tsx",
  "./src/components/dashboard/AddonCelebration.tsx",
  "./src/components/dashboard/AddonsYearStat.tsx",
  "./src/components/dashboard/BundleNudge.tsx",
  "./src/components/dashboard/CalmModal.tsx",
  "./src/components/dashboard/CarWashDetails.tsx",
  "./src/components/dashboard/CheckoutPlanOverview.tsx",
  "./src/components/dashboard/CustomQuoteModal.tsx",
  "./src/components/dashboard/DamageClaim.tsx",
  "./src/components/dashboard/DashboardNavbar.tsx",
  "./src/components/dashboard/DayPicker.tsx",
  "./src/components/dashboard/EmbeddedPaymentForm.tsx",
  "./src/components/dashboard/ExistingAccountInline.tsx",
  "./src/components/dashboard/FoundingBadge.tsx",
  "./src/components/dashboard/FreeAddonPicker.tsx",
  "./src/components/dashboard/HomeAppHead.tsx",
  "./src/components/dashboard/HomeInstallPrompt.tsx",
  "./src/components/dashboard/HomeProfile.tsx",
  "./src/components/dashboard/MemberOverview.tsx",
  "./src/components/dashboard/MoveVisit.tsx",
  "./src/components/dashboard/ScheduleCalendar.tsx",
  "./src/components/dashboard/StepZipGate.tsx",
  "./src/components/dashboard/StickyPriceBar.tsx",
  "./src/components/dashboard/TrustStrip.tsx",
  "./src/components/dashboard/steps/StepAddOns.tsx",
  "./src/components/dashboard/steps/StepDetails.tsx",
  "./src/components/dashboard/steps/StepFrequency.tsx",
  "./src/components/dashboard/steps/StepPayment.tsx",
  "./src/components/dashboard/steps/StepProperty.tsx",
  "./src/components/dashboard/steps/StepReview.tsx",
  "./src/components/dashboard/steps/StepServices.tsx",
];

export default { ...base, content: MEMBER_CONTENT } satisfies Config;
