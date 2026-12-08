import ServiceLandingPage, { ServiceLandingConfig } from "@/components/landing/ServiceLandingPage";
import heroDesktopAsset from "@/assets/brand/car-driveway-desktop-1600.jpg.asset.json";
import heroDesktopWebp from "@/assets/brand/car-driveway-desktop-1920.webp.asset.json";
import heroMobileAsset from "@/assets/brand/car-driveway-mobile-1080.webp.asset.json";


export const carDetailingConfig: ServiceLandingConfig = {
  serviceSlug: "car-detailing",
  signupServiceParam: "detailing",
  eyebrow: "Car Care",
  h1: "Car Care in Pinecrest & Kendall",
  subhead: "Shine Complete — 3 maintenance washes a month plus 2 full details a year.",
  intentConfirm: "The same Pro for each service, every visit. Locked monthly price. Cancel anytime.",
  systemBridge: "Tidy isn't just detailing — it's a system for your entire home.",
  ctaPrimaryLabel: "Reserve your spot",
  ctaPlanLabel: "Reserve your spot",
  priceAnchor: "From $149/mo",
  stickyLabel: "Car Care · from $149/mo",
  savingsCallout:
    "A good mobile detail runs **$120–$180 per appointment**. Car Care is **$149/mo** for 3 maintenance washes a month plus 2 full details a year — in your driveway.",
  heroImage: heroDesktopAsset.url,
  heroImageWebp: heroDesktopWebp.url,
  heroImageMobile: heroMobileAsset.url,
  heroDimensions: [1600, 900],
  heroMobileDimensions: [1080, 1350],
  heroAlt: "A white car in the driveway of a palm-lined Florida home",
  plans: [
    // Each card is one vehicle size, so the price is exact — no "From" here.
    {
      name: "Car Care · Size 1",
      price: "$149",
      cadence: "/mo",
      planSlug: "monthly",
      description: "Sedans and coupes. 3 washes a month plus 2 full details a year.",
      visitNote: "3 maintenance washes a month · 2 full details a year",
      sizeNote: "sedans and coupes",
      priceValue: 149,
      size: 1,
      cadenceKey: "monthly",
    },
    {
      name: "Car Care · Size 2",
      price: "$179",
      cadence: "/mo",
      planSlug: "monthly",
      description: "Crossovers and 2-row SUVs. Same flat monthly price.",
      highlighted: true,
      visitNote: "3 maintenance washes a month · 2 full details a year",
      sizeNote: "crossovers and 2-row SUVs",
      priceValue: 179,
      size: 2,
      cadenceKey: "monthly",
    },
    {
      name: "Car Care · Size 3",
      price: "$239",
      cadence: "/mo",
      planSlug: "monthly",
      description: "Trucks, 3-row SUVs and vans.",
      visitNote: "3 maintenance washes a month · 2 full details a year",
      sizeNote: "trucks, 3-row SUVs and vans",
      priceValue: 239,
      size: 3,
      cadenceKey: "monthly",
    },

  ],
  included: [], // Active service_scope supplies included rows and add-ons.
  surchargeNote:
    "Lifted trucks, commercial vans and oversized vehicles are quoted individually.",

  trustCards: [
    {
      title: "Consistent specialist",
      body: "The same Pro for each service, every visit.",
    },
    {
      title: "Photo-Verified",
      body: "Before-and-after photos from every visit, sent to your phone.",
    },
    {
      title: "Background-Checked",
      body: "Every pro is background-checked through Checkr before their first visit.",
    },
  ],

  faqs: [
    {
      q: "What's the price and what's it based on?",
      a: "Car Care is one flat monthly price set by what you drive: $149, $179 or $239. Every plan is 3 maintenance washes a month plus 2 full details a year.",
    },
    {
      q: "Can I cancel anytime?",
      a: "Yes. No contracts, no cancellation fees. Pause, skip, or cancel from your dashboard anytime.",
    },
    {
      q: "What's your service area?",
      a: "We serve Pinecrest and Kendall only. We are not currently serving other areas.",
    },
    {
      q: "What's actually included?",
      a: "", // Filled from active service_scope in the shared page.
    },
    {
      q: "Who does the detailing?",
      a: "Background-checked detailers. The same Pro for each service, every visit.",
    },
    {
      q: "What about oversized or commercial vehicles?",
      a: "3-row SUVs, full-size trucks and vans are size 3 at $239/mo — a size, never a surcharge. Commercial vans and lifted trucks we price by hand.",
    },
    {
      q: "What if I'm not satisfied?",
      a: "If anything about your visit isn't right, tell us within 48 hours and we'll send your pro back to fix it at no charge. No forms, no argument.",
    },
  ],
  bundleCta: {
    title: "Already on Car Care? Add cleaning from $139 a month.",
    body: "Add a 2nd service and you pick one free premium add-on every month — and you never coordinate two providers again.",
    targetServices: "detailing,cleaning",
  },
  seo: {
    title: "Car Care in Pinecrest + Kendall | Tidy Home Concierge",
    description:
      "Car care at your home in Pinecrest and Kendall (33156, 33183, 33186). 3 washes a month plus 2 full details a year, from $149/mo. Book in about 2 minutes.",
    canonical: "https://jointidy.co/car-detailing",
    priceRange: "$149–$239",
    service: {
      name: "Car Care",
      serviceType: "Car Care",
      description:
        "Car care at your home in Pinecrest and Kendall. One flat monthly price set by vehicle size.",
      offers: [
        { name: "Size 1 vehicle (sedans, coupes)", price: 149, unit: "month" },
        { name: "Size 2 vehicle (crossovers, 2-row SUVs)", price: 179, unit: "month" },
        { name: "Size 3 vehicle (trucks, 3-row SUVs, vans)", price: 239, unit: "month" },
      ],
    },
  },
};

const CarDetailingPage = () => <ServiceLandingPage config={carDetailingConfig} />;
export default CarDetailingPage;
