import ServiceLandingPage, { ServiceLandingConfig } from "@/components/landing/ServiceLandingPage";
import heroVideoMobile from "@/assets/service-heroes/m-cleaning.mp4";
import heroVideoPosterMobile from "@/assets/service-heroes/m-cleaning-poster.webp";
import heroVideoDesktop from "@/assets/service-heroes/d-cleaning.mp4";
import heroVideoPosterDesktop from "@/assets/service-heroes/d-cleaning-poster.webp";
import heroDesktopAsset from "@/assets/brand/cleaning-kitchen-desktop-1600.jpg.asset.json";
import heroDesktopWebp from "@/assets/brand/cleaning-kitchen-desktop-1920.webp.asset.json";
import heroMobileAsset from "@/assets/brand/cleaning-kitchen-mobile-1080.webp.asset.json";

// Every card price below is the SIZE-1 price, which is why each card says
// "From" and carries the size qualifier. Size 2 is $189 and size 3 is $279 a
// visit — see the FAQ and the pricing table.
const SIZE_NOTE = "Size 1 · up to 1,400 sq ft. Larger homes have their own price.";

const config: ServiceLandingConfig = {
  serviceSlug: "house-cleaning",
  signupServiceParam: "cleaning",
  eyebrow: "House Cleaning",
  h1: "House Cleaning in Pinecrest, Kendall & Kendall West",
  subhead:
    "Professional house cleaning, handled for you. Weekly, biweekly, or monthly.",
  intentConfirm:
    "A regular Tidy Pro for each service, visit after visit. Locked monthly price. Cancel anytime.",
  systemBridge:
    "Tidy isn't just cleaning — it's a system for your entire home.",
  ctaPrimaryLabel: "Book my Tidy",
  ctaPlanLabel: "Book my Tidy",
  priceAnchor: "From $139 a month",
  stickyLabel: "House Cleaning · from $139 a month",
  savingsCallout:
    "One-off cleanings in Pinecrest average **$180–$260**. Our plans start at **$139 a month** — with a regular Tidy Pro for each service, visit after visit.",
  heroImage: heroDesktopAsset.url,
  heroImageWebp: heroDesktopWebp.url,
  heroImageMobile: heroMobileAsset.url,
  heroDimensions: [1600, 900],
  heroMobileDimensions: [1080, 1350],
  heroVideoMobile,
  heroVideoPosterMobile,
  heroVideoDesktop,
  heroVideoPosterDesktop,
  heroAlt: "A bright white kitchen with clear counters",
  plans: [
    {
      name: "Monthly",
      price: "$139",
      cadence: "/mo",
      planSlug: "monthly",
      description: "One visit per month, with a regular Tidy Pro for each service, visit after visit.",
      isFromPrice: true,
      visitNote: "1 visit a month · $139 a visit",
      sizeNote: SIZE_NOTE,
      priceValue: 139,
      size: 1,
      cadenceKey: "monthly",
    },
    {
      name: "Biweekly",
      price: "$256",
      cadence: "/mo",
      planSlug: "biweekly",
      description: "A visit every 2 weeks, all year, at one flat monthly price.",
      highlighted: true,
      isFromPrice: true,
      visitNote: "Every 2 weeks · 26 visits a year · about $118 a visit",
      sizeNote: SIZE_NOTE,
      priceValue: 256,
      size: 1,
      cadenceKey: "biweekly",
    },
    {
      name: "Weekly",
      price: "$456",
      cadence: "/mo",
      planSlug: "weekly",
      description: "A visit every week, all year, with a quarterly deep-clean upgrade.",
      isFromPrice: true,
      visitNote: "Every week · 52 visits a year · about $105 a visit",
      sizeNote: SIZE_NOTE,
      priceValue: 456,
      size: 1,
      cadenceKey: "weekly",
    },
  ],
  included: [], // Active service_scope supplies included rows and add-ons.
  surchargeNote:
    "Size 1 up to 1,400 sq ft; Size 2 up to 2,200; Size 3 up to 3,200; Estate up to 4,800; Estate Plus up to 7,000. Above 7,000: walkthrough quote.",
  trustCards: [
    {
      title: "Your regular Tidy Pro",
      body: "A regular Tidy Pro for each service, visit after visit.",
    },
    {
      title: "Photo-Verified",
      body: "Before-and-after photos from every visit, sent to your phone.",
    },
    {
      title: "Background-Checked",
      body: "Every Tidy Pro is background-checked before a first visit.",
    },
  ],

  faqs: [
    {
      q: "What's the price and what's it based on?",
      a: "Square footage sets your cleaning size: Size 1 $139, Size 2 $189, Size 3 $279, Estate $425, Estate Plus $595 on the monthly plan. Every 2 weeks and weekly plans are one flat monthly price that covers every visit, all year. Prepay a year and save 10%. More bathrooms than your band's limit moves the home up one size. Above 7,000 sq ft needs a walkthrough quote.",
    },
    {
      q: "Can I cancel anytime?",
      a: "Yes. No contracts, no cancellation fees. Pause, skip, or cancel from your dashboard anytime.",
    },
    {
      q: "What's your service area?",
      a: "We serve Pinecrest (33156), Kendall (33183) and Kendall West (33186).",
    },
    {
      q: "What's actually included in a visit?",
      a: "", // Filled from active service_scope in the shared page.
    },
    {
      q: "Does Tidy clean my entire home?",
      a: "Yes. Your regular visit covers every included room and accessible area of your home: kitchen, bathrooms, bedrooms, living areas, floors, dusting and the finishing details. Intensive cleaning and specialty work, like inside the oven or fridge, are a Full Deep Clean or an add-on.",
    },
    {
      q: "Is my first cleaning a deep cleaning?",
      a: "Your first visit is a complete whole-home cleaning within your plan. If your home needs more intensive attention, add a Full Deep Clean to your first visit at checkout, or Tidy Customer Care can help you arrange it before your appointment.",
    },
    {
      q: "What's the difference between regular cleaning and deep cleaning?",
      a: "Both leave your home clean and cared for. Your regular cleaning handles everyday dirt, dust and finishing details on every visit. Weekly members get a free Quarterly Deep-Clean Upgrade each quarter: baseboards hand-wiped, doors and frames wiped, vents and returns dusted, and behind and under furniture you can safely reach. The Full Deep Clean, booked as an add-on, includes hand-scrubbed baseboards, slat-by-slat blinds, light fixtures inside and out, a full wall and door wipe, and inside the oven and fridge.",
    },
    {
      q: "Who does the cleaning?",
      a: "Background-checked Tidy Pros. A regular Pro for each service, visit after visit.",
    },
    {
      q: "How is scheduling handled?",
      a: "After signup, we lock in a recurring day and time window. You'll get an ETA reminder before every visit. Reschedule anytime from your dashboard.",
    },
    {
      q: "What if I'm not satisfied?",
      a: "If anything about your visit isn't right, tell us within 48 hours and we'll send your Pro back to fix it at no charge. No forms, no argument.",
    },
  ],
  bundleCta: {
    title: "Already booking cleaning? Add lawn care from $45 a month.",
    body: "Add a 2nd service and you pick one free premium add-on every month — and you never coordinate two providers again.",
    targetServices: "cleaning,lawn",
  },
  seo: {
    title: "House Cleaning + Deep Clean Add-On | Pinecrest, Kendall & Kendall West | Tidy",
    description:
      "Recurring house cleaning in Pinecrest and Kendall with a size-priced deep clean add-on for members. Weekly plans include a quarterly deep clean. No one-time cleans without a plan.",
    canonical: "https://jointidy.co/house-cleaning",
    priceRange: "$139–$595",
    service: {
      name: "House Cleaning",
      serviceType: "House Cleaning",
      description:
        "Recurring house cleaning in Pinecrest and Kendall. One flat price per visit set by the size of your home.",
      offers: [
        { name: "Size 1 home (up to 1,400 sq ft)", price: 139, unit: "visit" },
        { name: "Size 2 home (1,400–2,200 sq ft)", price: 189, unit: "visit" },
        { name: "Size 3 home (2,200–3,200 sq ft)", price: 279, unit: "visit" },
        { name: "Estate (3,200–4,800 sq ft)", price: 425, unit: "visit" },
        { name: "Estate Plus (4,800–7,000 sq ft)", price: 595, unit: "visit" },
      ],
    },
  },
};

const HouseCleaningPage = () => <ServiceLandingPage config={config} />;
export default HouseCleaningPage;
