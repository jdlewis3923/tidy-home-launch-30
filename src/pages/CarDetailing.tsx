import ServiceLandingPage, { ServiceLandingConfig } from "@/components/landing/ServiceLandingPage";
import carDesktop from "@/assets/service-heroes/car-desktop.webp";
import heroVideoMobile from "@/assets/service-heroes/m-car.mp4";
import heroVideoPosterMobile from "@/assets/service-heroes/m-car-poster.webp";
import heroVideoDesktop from "@/assets/service-heroes/d-car.mp4";
import heroVideoPosterDesktop from "@/assets/service-heroes/d-car-poster.webp";
import heroMobileAsset from "@/assets/brand/car-driveway-mobile-1080.webp.asset.json";


export const carDetailingConfig: ServiceLandingConfig = {
  serviceSlug: "car-detailing",
  signupServiceParam: "detailing",
  eyebrow: "Car Care",
  h1: "Car Care in Pinecrest, Kendall & Kendall West",
  subhead: "Shine Wash — 2 maintenance hand washes a month, inside and out.",
  intentConfirm: "A regular Tidy Pro for each service, visit after visit. Locked monthly price. Cancel anytime.",
  systemBridge: "Tidy isn't just car care — it's a system for your entire home.",
  ctaPrimaryLabel: "Book my Tidy",
  ctaPlanLabel: "Book my Tidy",
  priceAnchor: "From $89/mo",
  stickyLabel: "Car Care · from $89/mo",
  savingsCallout:
    "A drive-through wash means leaving home and waiting in line. Shine Wash is **$89/mo** for 2 hand washes a month, inside and out — in your driveway.",
  heroImage: carDesktop,
  heroImageMobile: heroMobileAsset.url,
  heroDimensions: [1672, 941],
  heroMobileDimensions: [1080, 1350],
  heroVideoMobile,
  heroVideoPosterMobile,
  heroVideoDesktop,
  heroVideoPosterDesktop,
  heroAlt: "A dark SUV in the driveway of a palm-lined Florida home",
  plans: [
    // Each card is one vehicle size, so the price is exact — no "From" here.
    {
      name: "Shine Wash · Sedan / coupe",
      price: "$89",
      cadence: "/mo",
      planSlug: "monthly",
      description: "Sedans and coupes. 2 washes a month, inside and out.",
      visitNote: "2 maintenance washes a month · inside and out",
      sizeNote: "sedans and coupes",
      priceValue: 89,
      size: 1,
      cadenceKey: "monthly",
    },
    {
      name: "Shine Wash · SUV / crossover",
      price: "$105",
      cadence: "/mo",
      planSlug: "monthly",
      description: "SUVs and crossovers. Same two washes, one flat monthly price.",
      highlighted: true,
      visitNote: "2 maintenance washes a month · inside and out",
      sizeNote: "SUVs and crossovers",
      priceValue: 105,
      size: 2,
      cadenceKey: "monthly",
    },
    {
      name: "Shine Wash · Truck / 3-row / van",
      price: "$135",
      cadence: "/mo",
      planSlug: "monthly",
      description: "Trucks, 3-row SUVs and vans.",
      visitNote: "2 maintenance washes a month · inside and out",
      sizeNote: "trucks, 3-row SUVs and vans",
      priceValue: 135,
      size: 3,
      cadenceKey: "monthly",
    },

  ],
  included: [], // Active service_scope supplies included rows and add-ons.
  surchargeNote:
    "Lifted trucks, commercial vans and oversized vehicles are quoted individually.",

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
      a: "Shine Wash is one flat monthly price set by what you drive: $89, $105 or $135. Every plan is 2 maintenance hand washes a month, inside and out.",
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
      q: "What's actually included?",
      a: "", // Filled from active service_scope in the shared page.
    },
    {
      q: "Can I get a full detail?",
      a: "Yes. Members can add a Full Detail anytime as a one-time service: $199 for a sedan or coupe, $229 for an SUV or crossover, $319 for a truck, 3-row SUV or van. It covers everything in the wash plus carpets and mats shampooed and extracted, seats cleaned, vents and trim, wheel wells and spray wax.",
    },
    {
      q: "Who washes my car?",
      a: "Background-checked Tidy Pros. A regular Pro for each service, visit after visit.",
    },
    {
      q: "What about oversized or commercial vehicles?",
      a: "3-row SUVs, full-size trucks and vans are $135/mo — a size, never a surcharge. Commercial vans and lifted trucks we price by hand.",
    },
    {
      q: "What if I'm not satisfied?",
      a: "If anything about your visit isn't right, tell us within 48 hours and we'll send your Pro back to fix it at no charge. No forms, no argument.",
    },
  ],
  bundleCta: {
    title: "Already on Shine Wash? Add cleaning from $139 a month.",
    body: "Add a 2nd service and you pick one free premium add-on every month — and you never coordinate two providers again.",
    targetServices: "detailing,cleaning",
  },
  seo: {
    title: "Car Care in Pinecrest, Kendall & Kendall West | Tidy Home Concierge",
    description:
      "Car care at your home in Pinecrest and Kendall (33156, 33183, 33186). Shine Wash: 2 hand washes a month, inside and out, from $89/mo. Book in about 2 minutes.",
    canonical: "https://jointidy.co/car-detailing",
    priceRange: "$89–$135",
    service: {
      name: "Car Care",
      serviceType: "Car Care",
      description:
        "Car care at your home in Pinecrest and Kendall. One flat monthly price set by vehicle size.",
      offers: [
        { name: "Shine Wash — sedan or coupe", price: 89, unit: "month" },
        { name: "Shine Wash — SUV or crossover", price: 105, unit: "month" },
        { name: "Shine Wash — truck, 3-row SUV or van", price: 135, unit: "month" },
      ],
    },
  },
};

const CarDetailingPage = () => <ServiceLandingPage config={carDetailingConfig} />;
export default CarDetailingPage;
