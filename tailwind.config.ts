import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  // Admin and Pro screens build their own utilities (tailwind.area.config.ts).
  content: [
    "./src/**/*.{ts,tsx}",
    "!./src/pages/Admin*.tsx",
    "!./src/pages/admin/**",
    "!./src/pages/Pro*.tsx",
    "!./src/pages/pro/**",
    "!./src/components/admin/**",
    "!./src/components/pro/**",
    // Member dashboard/checkout utilities: tailwind.member.config.ts
    "!./src/pages/Dashboard*.tsx",
    "!./src/pages/Billing.tsx",
    "!./src/pages/Account.tsx",
    "!./src/pages/CustomerNotifications.tsx",
    "!./src/components/dashboard/AddToNextVisitPanel.tsx",
    "!./src/components/dashboard/AddonCelebration.tsx",
    "!./src/components/dashboard/AddonsYearStat.tsx",
    "!./src/components/dashboard/BundleNudge.tsx",
    "!./src/components/dashboard/CalmModal.tsx",
    "!./src/components/dashboard/CarWashDetails.tsx",
    "!./src/components/dashboard/CheckoutPlanOverview.tsx",
    "!./src/components/dashboard/CustomQuoteModal.tsx",
    "!./src/components/dashboard/DamageClaim.tsx",
    "!./src/components/dashboard/DashboardNavbar.tsx",
    "!./src/components/dashboard/DayPicker.tsx",
    "!./src/components/dashboard/EmbeddedPaymentForm.tsx",
    "!./src/components/dashboard/ExistingAccountInline.tsx",
    "!./src/components/dashboard/FoundingBadge.tsx",
    "!./src/components/dashboard/FreeAddonPicker.tsx",
    "!./src/components/dashboard/HomeAppHead.tsx",
    "!./src/components/dashboard/HomeInstallPrompt.tsx",
    "!./src/components/dashboard/HomeProfile.tsx",
    "!./src/components/dashboard/MemberOverview.tsx",
    "!./src/components/dashboard/MoveVisit.tsx",
    "!./src/components/dashboard/ScheduleCalendar.tsx",
    "!./src/components/dashboard/StepZipGate.tsx",
    "!./src/components/dashboard/StickyPriceBar.tsx",
    "!./src/components/dashboard/TrustStrip.tsx",
    "!./src/components/dashboard/steps/StepAddOns.tsx",
    "!./src/components/dashboard/steps/StepDetails.tsx",
    "!./src/components/dashboard/steps/StepFrequency.tsx",
    "!./src/components/dashboard/steps/StepPayment.tsx",
    "!./src/components/dashboard/steps/StepProperty.tsx",
    "!./src/components/dashboard/steps/StepReview.tsx",
    "!./src/components/dashboard/steps/StepServices.tsx",
  ],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        sans: ["Inter", "Arial", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["Poppins", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        body: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        wordmark: ["Montserrat", "Poppins", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      // Brand tokens (src/index.css): 4/8 spacing, type, elevation. Use these on customer pages instead of raw px.
      spacing: { "ts-1": "var(--space-1)", "ts-2": "var(--space-2)", "ts-3": "var(--space-3)", "ts-4": "var(--space-4)", "ts-6": "var(--space-6)", "ts-8": "var(--space-8)", "ts-12": "var(--space-12)", "ts-16": "var(--space-16)", "ts-24": "var(--space-24)", "section-y": "var(--section-y)", gutter: "var(--gutter)", "card-pad": "var(--card-pad)" },
      maxWidth: { copy: "var(--measure-copy)", cards: "var(--measure-cards)" },
      boxShadow: { "elev-1": "var(--elev-1)", "elev-2": "var(--elev-2)", "elev-3": "var(--elev-3)" },
      fontSize: {
        h1: ["var(--fs-h1)", { lineHeight: "var(--lh-h1)", letterSpacing: "-.025em", fontWeight: "800" }],
        h2: ["var(--fs-h2)", { lineHeight: "var(--lh-h2)", letterSpacing: "-.02em", fontWeight: "800" }],
        h3: ["var(--fs-h3)", { lineHeight: "var(--lh-h3)", letterSpacing: "-.01em", fontWeight: "700" }],
        h4: ["var(--fs-h4)", { lineHeight: "var(--lh-h4)", fontWeight: "700" }],
        eyebrow: ["var(--fs-eyebrow)", { lineHeight: "var(--lh-eyebrow)", letterSpacing: "var(--track-eyebrow)", fontWeight: "700" }],
        "body-brand": ["var(--fs-body)", { lineHeight: "var(--lh-body)" }],
        "small-brand": ["var(--fs-small)", { lineHeight: "var(--lh-small)" }],
        price: ["var(--fs-price)", { lineHeight: "var(--lh-price)", letterSpacing: "-.02em", fontWeight: "800" }],
      },
      transitionTimingFunction: { enter: "var(--motion-enter)", state: "var(--motion-state)", brand: "var(--ease-brand)" },
      transitionDuration: { press: "var(--motion-press)", hover: "var(--motion-hover)", ui: "var(--motion-ui)", reveal: "var(--motion-reveal)" },
      colors: {
        "action-yellow": "hsl(var(--motion-yellow))",
        "action-hover": "hsl(var(--motion-yellow-hover))",
        "action-focus": "hsl(var(--motion-focus))",
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
          deep: "hsl(var(--primary-deep))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        navy: {
          DEFAULT: "hsl(var(--navy))",
          deep: "hsl(var(--navy-deep))",
        },
        review: {
          navy: "hsl(var(--review-navy))",
          yellow: "hsl(var(--review-yellow))",
        },
        gold: {
          DEFAULT: "hsl(var(--gold))",
          foreground: "hsl(var(--gold-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
        },
        "text-mid": "hsl(var(--text-mid))",
        "text-light": "hsl(var(--text-light))",
        "section-alt": "hsl(var(--section-alt))",
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        "brand-sm": "var(--radius-sm)", "brand-md": "var(--radius-md)", "brand-lg": "var(--radius-lg)", pill: "var(--radius-pill)",
      },
      keyframes: {
        // /neighbor scarcity marquee — the track holds two duplicate halves,
        // so translating -50% loops seamlessly.
        marquee: {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(-50%)" },
        },
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "pulse-gold": {
          "0%, 100%": {
            opacity: "1",
          },
          "50%": {
            opacity: ".88",
          },
        },
        shimmer: {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(200%)" },
        },
        "fade-in": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "billing-bounce": {
          "0%, 80%, 100%": { transform: "translateY(0)", opacity: "0.5" },
          "40%": { transform: "translateY(-6px)", opacity: "1" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "pulse-gold": "pulse-gold 3.6s ease-in-out infinite",
        shimmer: "shimmer 1.8s ease-in-out infinite",
        "fade-in": "fade-in 0.4s ease-out",
        "billing-bounce": "billing-bounce 1.2s ease-in-out infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
